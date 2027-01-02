-- A sponsor may supply a separate creative without creating a public app.
-- Existing app-backed bookings and their owner checks remain unchanged.
alter table public.rocket_sponsorships
  alter column target_app_id drop not null,
  add column custom_name text,
  add column custom_tagline text,
  add column custom_logo_url text,
  add constraint rocket_sponsorship_custom_target_check check (
    (target_app_id is not null and custom_name is null and custom_tagline is null and custom_logo_url is null)
    or (target_app_id is null and custom_name is not null and custom_logo_url is not null
      and length(btrim(custom_name)) between 1 and 80
      and length(coalesce(custom_tagline,'')) <= 180
      and custom_logo_url ~ '^https://mcp[.]tryrocket[.]ai/storage/v1/object/public/rocket-sponsor-creatives/[0-9a-f-]+/[0-9a-f-]+[.]png$')
  );

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('rocket-sponsor-creatives','rocket-sponsor-creatives',true,5242880,array['image/png'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/png'];
create policy rocket_sponsor_creative_read on storage.objects for select to anon,authenticated
  using(bucket_id='rocket-sponsor-creatives');
create policy rocket_sponsor_creative_insert on storage.objects for insert to authenticated
  with check(bucket_id='rocket-sponsor-creatives'
    and (storage.foldername(name))[1]=auth.uid()::text
    and name ~ ('^'||auth.uid()::text||'/[0-9a-f-]+[.]png$'));

-- New nine-argument overload keeps the six-argument RPC available while old
-- Edge Function instances drain. All writes still use the service role.
create function public.reserve_rocket_sponsorship(
  p_user_id uuid,p_type text,p_app_id uuid,p_category text,p_livemode boolean,p_email text,
  p_custom_name text,p_custom_tagline text,p_custom_logo_url text
) returns public.rocket_sponsorships
language plpgsql security invoker set search_path='' as $$
declare v_slot text; v_start timestamptz; v_duration interval;
  v_homepage_slot text; v_outstanding integer;
  v_row public.rocket_sponsorships; v_app public.public_discoverable_apps%rowtype;
begin
  if p_type not in ('featured_app','category_sponsor','newsletter','combined') or p_user_id is null
    then raise exception 'Invalid sponsorship request'; end if;
  if p_app_id is not null then
    if p_custom_name is not null or p_custom_tagline is not null or p_custom_logo_url is not null
      then raise exception 'Invalid creative target'; end if;
    select * into v_app from public.public_discoverable_apps where id=p_app_id;
    if not found or not exists(select 1 from public.app_owners o where o.app_id=p_app_id
      and o.user_id=p_user_id and o.revoked_at is null)
      then raise exception 'Eligible owned app required' using errcode='42501'; end if;
  elsif length(btrim(coalesce(p_custom_name,''))) not between 1 and 80
    or length(coalesce(p_custom_tagline,''))>180 or p_custom_logo_url is null
    then raise exception 'Complete custom creative required'; end if;
  if p_type='category_sponsor' then
    if p_category is null or (p_app_id is not null and not p_category=any(v_app.categories))
      or (p_app_id is null and not exists(select 1 from public.public_app_categories c where c.category=p_category))
      then raise exception 'Eligible sponsored category required'; end if;
    v_slot := (case when p_livemode then 'live:' else 'test:' end)||'category:'||p_category;
    v_duration := interval '30 days';
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_slot)::bigint);
    select greatest(now(),coalesce(max(scheduled_end_at),now())) into v_start
      from public.rocket_sponsorships where slot_key=v_slot and not shared_rotation
        and status in ('pending','scheduled','active')
        and (status<>'pending' or hold_expires_at>now());
  else
    if p_category is not null then raise exception 'Unexpected category'; end if;
    v_start:=now();
    v_duration:=case when p_type='featured_app' then interval '7 days' else interval '30 days' end;
    if p_type in ('featured_app','combined') then v_homepage_slot:='homepage_featured_1'; end if;
    if p_type in ('newsletter','combined') then
      perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtext('newsletter-capacity:'||p_livemode::text)::bigint);
      select count(*) into v_outstanding from public.rocket_sponsorships
        where sponsorship_type in ('newsletter','combined') and stripe_livemode=p_livemode
          and newsletter_fulfilled_at is null
          and ((stripe_payment_status='paid' and status not in ('cancelled','refunded'))
            or (status='pending' and hold_expires_at>now()));
      if v_outstanding>=4 then raise exception 'Newsletter issues are fully booked for now'; end if;
    end if;
  end if;
  insert into public.rocket_sponsorships(
    sponsorship_type,purchaser_user_id,purchaser_email,target_app_id,target_category,
    homepage_slot_id,stripe_livemode,amount_cents,shared_rotation,
    scheduled_start_at,scheduled_end_at,hold_expires_at,custom_name,custom_tagline,
    custom_logo_url,moderation_hold
  ) values (
    p_type,p_user_id,p_email,p_app_id,p_category,v_homepage_slot,p_livemode,
    case p_type when 'featured_app' then 4900 when 'category_sponsor' then 29900
      when 'newsletter' then 14900 else 19900 end,true,
    v_start,v_start+v_duration,now()+interval '31 minutes',
    p_custom_name,p_custom_tagline,p_custom_logo_url,p_app_id is null and p_type<>'newsletter'
  ) returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.reserve_rocket_sponsorship(uuid,text,uuid,text,boolean,text,text,text,text) from public,anon,authenticated;
grant execute on function public.reserve_rocket_sponsorship(uuid,text,uuid,text,boolean,text,text,text,text) to service_role;

create or replace function public.quote_rocket_sponsorship(
  p_user_id uuid,p_type text,p_app_id uuid,p_category text,p_livemode boolean
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare v_categories text[];v_start timestamptz:=now();v_duration interval;v_outstanding integer;
begin
  if p_user_id is null then raise exception 'Authentication required'; end if;
  if p_app_id is not null then
    select a.categories into v_categories from public.public_discoverable_apps a
      join public.app_owners o on o.app_id=a.id and o.user_id=p_user_id and o.revoked_at is null
      where a.id=p_app_id;
    if not found then raise exception 'Eligible owned app required' using errcode='42501'; end if;
  end if;
  if p_type='featured_app' and p_category is null then v_duration:=interval '7 days';
  elsif p_type='category_sponsor' and p_category is not null
    and ((p_app_id is not null and p_category=any(v_categories))
      or (p_app_id is null and exists(select 1 from public.public_app_categories c where c.category=p_category))) then
    v_duration:=interval '30 days';
    select greatest(now(),coalesce(max(scheduled_end_at),now())) into v_start
      from public.rocket_sponsorships where sponsorship_type='category_sponsor'
        and target_category=p_category and stripe_livemode=p_livemode and not shared_rotation
        and status in ('pending','scheduled','active')
        and (status<>'pending' or hold_expires_at>now());
  elsif p_type in ('newsletter','combined') and p_category is null then
    v_duration:=interval '30 days';
    select count(*) into v_outstanding from public.rocket_sponsorships
      where sponsorship_type in ('newsletter','combined') and stripe_livemode=p_livemode
        and newsletter_fulfilled_at is null
        and ((stripe_payment_status='paid' and status not in ('cancelled','refunded'))
          or (status='pending' and hold_expires_at>now()));
    if v_outstanding>=4 then return pg_catalog.jsonb_build_object('available',false,
      'reason','Newsletter issues are fully booked for now'); end if;
  else raise exception 'Invalid sponsorship target'; end if;
  return pg_catalog.jsonb_build_object('available',true,'shared_rotation',true,
    'start',v_start,'end',v_start+v_duration,'amount_cents',
    case p_type when 'featured_app' then 4900 when 'category_sponsor' then 29900
      when 'newsletter' then 14900 else 19900 end,'currency','usd',
    'homepage_slot_id',case when p_type in ('featured_app','combined') then 'homepage_featured_1' end);
end;
$$;

-- Custom website campaigns remain held until an admin reviews the creative.
-- Releasing the hold starts the full purchased period; owner app ads retain
-- their original immediate activation behavior.
create or replace function public.rocket_admin_sponsorship_hold(p_id uuid,p_hold boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_row public.rocket_sponsorships;v_start timestamptz;v_duration interval;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied' using errcode='42501'; end if;
  select * into v_row from public.rocket_sponsorships where id=p_id for update;
  if not found then return false; end if;
  if not p_hold and v_row.target_app_id is null and v_row.moderation_hold then
    if v_row.stripe_payment_status<>'paid' or v_row.destination_url is null
      then raise exception 'Paid creative required before release'; end if;
    v_start:=greatest(now(),v_row.scheduled_start_at);
    v_duration:=case when v_row.sponsorship_type='featured_app' then interval '7 days' else interval '30 days' end;
    update public.rocket_sponsorships set moderation_hold=false,
      actual_start_at=v_start,actual_end_at=v_start+v_duration,
      scheduled_start_at=v_start,scheduled_end_at=v_start+v_duration,
      status=case when v_start<=now() then 'active' else 'scheduled' end
      where id=p_id;
  else
    update public.rocket_sponsorships set moderation_hold=p_hold where id=p_id;
  end if;
  insert into public.rocket_admin_audit(admin_user_id,action,target_type,target_id,context)
    values(auth.uid(),case when p_hold then 'hold_sponsorship' else 'release_sponsorship' end,
      'sponsorship',p_id::text,'{}'::jsonb);
  return true;
end;
$$;

create or replace function public.active_rocket_sponsorships(p_category text default null)
returns table(sponsorship_id uuid,sponsorship_type text,app_id uuid,category text,
  starts_at timestamptz,ends_at timestamptz)
language sql stable security definer set search_path='' as $$
  select s.id,case when s.sponsorship_type='combined' then 'featured_app' else s.sponsorship_type end,
    s.target_app_id,s.target_category,s.actual_start_at,s.actual_end_at
  from public.rocket_sponsorships s
  left join public.public_discoverable_apps a on a.id=s.target_app_id
  where s.stripe_livemode and s.stripe_payment_status='paid'
    and ((s.target_app_id is not null and a.id is not null
      and exists(select 1 from public.app_owners o where o.app_id=s.target_app_id
        and o.user_id=s.purchaser_user_id and o.revoked_at is null)
      and (s.sponsorship_type<>'category_sponsor' or s.target_category=any(a.categories)))
      or (s.target_app_id is null and s.custom_name is not null
        and s.custom_logo_url is not null and s.destination_url is not null))
    and s.status in ('scheduled','active') and not s.moderation_hold
    and s.sponsorship_type in ('featured_app','combined','category_sponsor')
    and s.actual_start_at<=now() and s.actual_end_at>now()
    and (p_category is null or s.target_category=p_category)
  order by s.actual_start_at,s.id;
$$;

create or replace function public.rocket_rotating_ad_placements(p_category text default null)
returns jsonb language sql volatile security invoker set search_path='' as $$
with eligible as materialized (
  select s.*,coalesce(a.name,s.custom_name) as ad_name,a.slug,
    coalesce(a.tagline,s.custom_tagline) as ad_tagline,
    coalesce(a.logo_url,s.custom_logo_url) as ad_logo_url
  from public.active_rocket_sponsorships(p_category) active
  join public.rocket_sponsorships s on s.id=active.sponsorship_id
  left join public.public_discoverable_apps a on a.id=s.target_app_id
),legacy as (
  select * from eligible where sponsorship_type='featured_app' and not shared_rotation
),free_slots as (
  select 'homepage_featured_'||n as slot,row_number() over(order by n) as position
  from pg_catalog.generate_series(1,8) n
  where not exists(select 1 from legacy l where l.homepage_slot_id='homepage_featured_'||n)
),drawn as materialized (
  select * from eligible where sponsorship_type in ('featured_app','combined') and shared_rotation
  order by random() limit (select count(*) from free_slots)
),numbered as (
  select d.*,row_number() over() as position from drawn d
),selected as (
  select l.id,l.homepage_slot_id as slot from legacy l
  union all select d.id,f.slot from numbered d join free_slots f using(position)
  union all (select e.id,null::text from eligible e
    where e.sponsorship_type='category_sponsor' and e.target_category=p_category
    order by e.shared_rotation,random() limit 1)
),placements as (
  select pg_catalog.jsonb_build_object(
    'sponsorship_id',e.id,'sponsorship_type',
      case when e.sponsorship_type='combined' then 'featured_app' else e.sponsorship_type end,
    'app_id',e.target_app_id,'category',e.target_category,
    'starts_at',e.actual_start_at,'ends_at',e.actual_end_at,
    'homepage_slot_id',s.slot,'destination_url',e.destination_url,
    'app',pg_catalog.jsonb_build_object('id',e.target_app_id,'name',e.ad_name,
      'slug',e.slug,'tagline',e.ad_tagline,'logo_url',e.ad_logo_url)
  ) as placement,s.slot
  from selected s join eligible e on e.id=s.id
)
select pg_catalog.jsonb_build_object(
  'placements',coalesce(pg_catalog.jsonb_agg(placement order by slot),'[]'::jsonb),
  'occupied_homepage_slots',coalesce(pg_catalog.jsonb_agg(slot order by slot)
    filter(where slot is not null),'[]'::jsonb))
from placements;
$$;

-- Null app IDs are valid only for a paid, active custom creative; metric rows
-- still key on the sponsorship, placement and daily visitor hash.
create or replace function public.record_rocket_sponsorship_metric(
  p_sponsorship_id uuid,p_app_id uuid,p_event_type text,p_visitor_hash text,p_placement_type text
) returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_event_type not in ('view','click')
    or p_placement_type not in ('homepage','footer','category')
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$'
    or not exists(select 1 from public.active_rocket_sponsorships(null) a
      where a.sponsorship_id=p_sponsorship_id and a.app_id is not distinct from p_app_id
        and ((a.sponsorship_type='category_sponsor' and p_placement_type='category')
          or (a.sponsorship_type='featured_app' and p_placement_type in ('homepage','footer'))))
    then return false; end if;
  insert into public.rocket_sponsorship_metrics
    (sponsorship_id,event_type,visitor_hash,placement_type)
    values(p_sponsorship_id,p_event_type,p_visitor_hash,p_placement_type)
    on conflict do nothing;
  return found;
end;
$$;

create or replace function public.rocket_admin_sponsorships()
returns jsonb language sql stable security definer set search_path='' as $$
  select case when public.is_rocket_admin() then coalesce(pg_catalog.jsonb_agg(
    pg_catalog.jsonb_build_object('id',s.id,'type',s.sponsorship_type,
      'app_id',s.target_app_id,'app_name',coalesce(a.name,s.custom_name),
      'custom_tagline',s.custom_tagline,'custom_logo_url',s.custom_logo_url,
      'destination_url',s.destination_url,'category',s.target_category,
      'buyer',s.purchaser_email,'amount_cents',s.amount_cents,
      'payment_status',s.stripe_payment_status,'status',
        case when s.status in ('active','scheduled') and s.actual_end_at<=now()
          then 'expired' else s.status end,
      'start',s.actual_start_at,'end',s.actual_end_at,
      'moderation_hold',s.moderation_hold,
      'newsletter_fulfilled_at',s.newsletter_fulfilled_at)
    order by s.created_at desc),'[]'::jsonb) else null end
  from public.rocket_sponsorships s
  left join app_graph.apps a on a.id=s.target_app_id;
$$;
notify pgrst,'reload schema';
