-- Daily, factual editorial selections. Paid inventory remains owned by the
-- existing rocket-advertising service and its eight contracted homepage slots.
create schema if not exists editorial_private;

create table public.rocket_editorial_placements (
  placement text primary key check (placement in
    ('app_of_day','trending_now','new_noteworthy','rising_developers','built_with_ai','apps_for_sale')),
  enabled boolean not null default true,
  pinned_app_id uuid references app_graph.apps(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.rocket_editorial_placements (placement) values
  ('app_of_day'),('trending_now'),('new_noteworthy'),
  ('rising_developers'),('built_with_ai'),('apps_for_sale');
alter table public.rocket_editorial_placements enable row level security;
revoke all on public.rocket_editorial_placements from public, anon, authenticated;
grant all on public.rocket_editorial_placements to service_role;

create table public.rocket_editorial_exclusions (
  app_id uuid primary key references app_graph.apps(id) on delete cascade,
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.rocket_editorial_exclusions enable row level security;
revoke all on public.rocket_editorial_exclusions from public, anon, authenticated;
grant all on public.rocket_editorial_exclusions to service_role;

create table public.rocket_editorial_daily (
  feature_day date not null,
  placement text not null references public.rocket_editorial_placements(placement),
  app_id uuid not null references app_graph.apps(id) on delete cascade,
  selected_at timestamptz not null default now(),
  primary key (feature_day, placement),
  unique (feature_day, app_id)
);
create index rocket_editorial_daily_rotation_idx
  on public.rocket_editorial_daily (app_id, feature_day desc);
alter table public.rocket_editorial_daily enable row level security;
revoke all on public.rocket_editorial_daily from public, anon, authenticated;
grant all on public.rocket_editorial_daily to service_role;
grant select (feature_day, placement, app_id) on public.rocket_editorial_daily to anon, authenticated;
create policy "Read current editorial selections" on public.rocket_editorial_daily
  for select to anon, authenticated using (feature_day = current_date);

-- A security-invoker projection rechecks public discoverability at read time.
-- Hiding an app or excluding it removes it immediately, even before refresh.
create view public.public_rocket_editorial_daily with (security_invoker = true) as
select d.feature_day, d.placement, d.app_id
from public.rocket_editorial_daily d
join public.public_discoverable_apps a on a.id = d.app_id
where d.feature_day = current_date
  and not exists (select 1 from public.rocket_editorial_exclusions x where x.app_id = d.app_id);
-- The view's exclusion check needs this narrow read grant; row contents are not
-- exposed through the Data API because no table-level select is granted.
grant select (app_id) on public.rocket_editorial_exclusions to anon, authenticated;
create policy "Check editorial exclusions" on public.rocket_editorial_exclusions
  for select to anon, authenticated using (true);
revoke all on public.public_rocket_editorial_daily from public, anon, authenticated;
grant select on public.public_rocket_editorial_daily to anon, authenticated;

create function editorial_private.refresh_daily() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_placement text;
  v_pin uuid;
  v_app uuid;
  v_count integer := 0;
begin
  -- One advisory lock prevents overlapping cron and admin refreshes.
  if not pg_catalog.pg_try_advisory_xact_lock(84112626) then return 0; end if;
  delete from public.rocket_editorial_daily where feature_day = current_date;
  for v_placement, v_pin in
    select placement, pinned_app_id from public.rocket_editorial_placements
    where enabled order by case placement
      when 'apps_for_sale' then 1 when 'rising_developers' then 2
      when 'built_with_ai' then 3 when 'new_noteworthy' then 4
      when 'trending_now' then 5 else 6 end
  loop
    with recent_views as (
      select app_id, count(*)::integer as n
      from app_graph.app_profile_view_events
      where created_at >= now() - interval '7 days'
      group by app_id
    ), candidates as (
      select a.id, a.discovered_at, a.logo_url, a.tagline,
        coalesce(v.n, 0) as views_7d,
        coalesce(r.rocket_view_count, 0) as all_views,
        sale.app_id is not null as for_sale,
        owner.app_id is not null as verified_owner,
        (exists (select 1 from pg_catalog.unnest(a.categories || a.tags) t
          where t ~* '(^|[^a-z])ai([^a-z]|$)|artificial intelligence|machine learning')) as ai_app
      from public.public_discoverable_apps a
      join lateral (
        select 1 from app_graph.app_media m
        where m.app_id = a.id and m.media_type = 'screenshot'
          and m.source_url ~ '^https://'
        limit 1
      ) screenshot on true
      left join recent_views v on v.app_id = a.id
      left join public.public_app_rankings r on r.app_id = a.id
      left join public.public_rocket_acquisition_listings sale on sale.app_id = a.id
      left join lateral (
        select o.app_id from public.app_owners o
        where o.app_id = a.id and o.revoked_at is null
          and o.verification_level = 'domain_verified' limit 1
      ) owner on true
      where a.logo_url ~ '^https://' and length(btrim(coalesce(a.tagline,''))) >= 24
        and not exists (select 1 from public.rocket_editorial_exclusions x where x.app_id = a.id)
        and not exists (select 1 from public.rocket_editorial_daily d
          where d.feature_day = current_date and d.app_id = a.id)
    )
    select c.id into v_app from candidates c
    where case v_placement
      when 'trending_now' then c.views_7d >= 3
      when 'new_noteworthy' then c.discovered_at >= now() - interval '30 days'
      when 'rising_developers' then c.verified_owner and c.views_7d >= 3
      when 'built_with_ai' then c.ai_app
      when 'apps_for_sale' then c.for_sale
      else true end
    order by
      case when c.id = v_pin then 0 else 1 end,
      case when exists (select 1 from public.rocket_editorial_daily old
        where old.app_id = c.id and old.feature_day >= current_date - 7)
        then 1 else 0 end,
      case when v_placement = 'new_noteworthy'
        then extract(epoch from c.discovered_at)::bigint else 0 end desc,
      c.views_7d desc, c.all_views desc,
      pg_catalog.md5(c.id::text || current_date::text)
    limit 1;
    if v_app is not null then
      insert into public.rocket_editorial_daily(feature_day, placement, app_id)
      values(current_date, v_placement, v_app);
      v_count := v_count + 1;
    end if;
    v_app := null;
  end loop;
  delete from public.rocket_editorial_daily where feature_day < current_date - 30;
  return v_count;
end;
$$;
revoke all on function editorial_private.refresh_daily() from public, anon, authenticated;
grant usage on schema editorial_private to service_role;
grant execute on function editorial_private.refresh_daily() to service_role;

create function public.rocket_admin_editorial_preview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_rocket_admin() then pg_catalog.jsonb_build_object(
    'selections', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'placement', p.placement, 'enabled', p.enabled, 'pinned_app_id', p.pinned_app_id,
      'app_id', d.app_id, 'name', a.name, 'slug', a.slug,
      'selected_at', d.selected_at) order by p.placement), '[]'::jsonb)
      from public.rocket_editorial_placements p
      left join public.rocket_editorial_daily d on d.placement=p.placement and d.feature_day=current_date
      left join public.public_discoverable_apps a on a.id=d.app_id),
    'exclusions', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'app_id', x.app_id, 'reason', x.reason)), '[]'::jsonb)
      from public.rocket_editorial_exclusions x)
  ) else null end;
$$;
revoke all on function public.rocket_admin_editorial_preview() from public, anon;
grant execute on function public.rocket_admin_editorial_preview() to authenticated, service_role;

create function public.rocket_admin_editorial_control(
  p_action text, p_placement text default null, p_app_id uuid default null, p_reason text default ''
) returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not public.is_rocket_admin() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_action = 'exclude' and p_app_id is not null then
    insert into public.rocket_editorial_exclusions(app_id, reason)
      values(p_app_id, left(coalesce(p_reason,''), 240)) on conflict (app_id)
      do update set reason=excluded.reason;
  elsif p_action = 'include' and p_app_id is not null then
    delete from public.rocket_editorial_exclusions where app_id=p_app_id;
  elsif p_action in ('enable','disable','pin','unpin') and p_placement is not null then
    if p_action = 'pin' and (p_app_id is null or not exists (
      select 1 from public.public_discoverable_apps where id=p_app_id)) then
      raise exception 'Choose a discoverable app' using errcode='22023';
    end if;
    update public.rocket_editorial_placements set
      enabled = case when p_action='enable' then true when p_action='disable' then false else enabled end,
      pinned_app_id = case when p_action='pin' then p_app_id
        when p_action='unpin' then null else pinned_app_id end,
      updated_at = now() where placement=p_placement;
    if not found then raise exception 'Unknown placement' using errcode='22023'; end if;
  else raise exception 'Invalid editorial control' using errcode='22023'; end if;
  insert into public.rocket_admin_audit(admin_user_id, action, target_type, target_id, context)
    values((select auth.uid()), 'editorial_' || p_action, 'editorial',
      coalesce(p_placement,p_app_id::text), pg_catalog.jsonb_build_object('reason',left(coalesce(p_reason,''),240)));
  select editorial_private.refresh_daily() into v_count;
  return v_count;
end;
$$;
revoke all on function public.rocket_admin_editorial_control(text,text,uuid,text) from public, anon;
grant execute on function public.rocket_admin_editorial_control(text,text,uuid,text) to authenticated, service_role;

select editorial_private.refresh_daily();
select cron.schedule('rocket-editorial-daily', '10 0 * * *',
  'select editorial_private.refresh_daily()');
notify pgrst, 'reload schema';
