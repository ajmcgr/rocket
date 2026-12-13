-- All five campaigns remain off until a separate, explicit production approval.
-- New campaigns require an affirmative account-level opt-in as well.
create table public.founder_lifecycle_email_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  enabled_at timestamptz,
  unsubscribed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (not enabled or enabled_at is not null)
);
alter table public.founder_lifecycle_email_preferences enable row level security;
revoke all on public.founder_lifecycle_email_preferences from public, anon, authenticated;
grant select on public.founder_lifecycle_email_preferences to authenticated;
grant all on public.founder_lifecycle_email_preferences to service_role;
create policy founder_lifecycle_preference_read on public.founder_lifecycle_email_preferences
  for select to authenticated using (user_id = (select auth.uid()));

create function public.set_founder_lifecycle_email_preference(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  insert into public.founder_lifecycle_email_preferences(user_id, enabled, enabled_at, unsubscribed_at)
    values ((select auth.uid()), p_enabled, case when p_enabled then now() end,
      case when p_enabled then null else now() end)
    on conflict (user_id) do update set enabled = excluded.enabled,
      enabled_at = case when excluded.enabled then now() else public.founder_lifecycle_email_preferences.enabled_at end,
      unsubscribed_at = case when excluded.enabled then null else now() end, updated_at = now();
  if not p_enabled then
    update seller_activation_private.reminders set status = 'skipped', last_error = 'Unsubscribed'
      where user_id = (select auth.uid()) and kind in
        ('no_claimed_app','unverified_domain','no_revenue','no_traffic','valuation_no_listing')
        and status = 'queued';
  end if;
end $$;
revoke all on function public.set_founder_lifecycle_email_preference(boolean) from public, anon;
grant execute on function public.set_founder_lifecycle_email_preference(boolean) to authenticated;

create table seller_activation_private.lifecycle_control (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'disabled' check (mode in ('disabled','internal','production')),
  cohort_after timestamptz not null default now(),
  production_approved_at timestamptz,
  daily_limit integer not null default 10 check (daily_limit between 1 and 100),
  hourly_limit integer not null default 2 check (hourly_limit between 1 and 20)
);
insert into seller_activation_private.lifecycle_control(singleton) values (true);
alter table seller_activation_private.lifecycle_control enable row level security;
revoke all on seller_activation_private.lifecycle_control from public, anon, authenticated;

create table seller_activation_private.lifecycle_campaign_control (
  kind text primary key check (kind in ('no_claimed_app','unverified_domain','no_revenue',
    'no_traffic','valuation_no_listing')),
  enabled boolean not null default false
);
insert into seller_activation_private.lifecycle_campaign_control(kind) values
  ('no_claimed_app'),('unverified_domain'),('no_revenue'),('no_traffic'),('valuation_no_listing');
alter table seller_activation_private.lifecycle_campaign_control enable row level security;
revoke all on seller_activation_private.lifecycle_campaign_control from public, anon, authenticated;

create table seller_activation_private.lifecycle_unsubscribe_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table seller_activation_private.lifecycle_unsubscribe_tokens enable row level security;
revoke all on seller_activation_private.lifecycle_unsubscribe_tokens from public, anon, authenticated;

alter table seller_activation_private.reminders add column app_id uuid references app_graph.apps(id) on delete cascade;
alter table seller_activation_private.reminders drop constraint reminders_kind_check;
alter table seller_activation_private.reminders add constraint reminders_kind_check
  check (kind in ('seller_draft','domain_verification','no_claimed_app','unverified_domain',
    'no_revenue','no_traffic','valuation_no_listing'));

-- Rechecked at both enqueue and lease. No financial values or private URLs enter the queue.
create function seller_activation_private.is_lifecycle_eligible(
  p_kind text, p_user_id uuid, p_app_id uuid, p_source_at timestamptz
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control; v_email text; v_optin_at timestamptz;
begin
  select * into c from seller_activation_private.lifecycle_control where singleton;
  if c.mode = 'disabled' or (c.mode = 'production' and c.production_approved_at is null)
    or (c.mode = 'internal' and not exists (
      select 1 from seller_activation_private.internal_recipients i where i.user_id = p_user_id))
    then return false; end if;
  if not exists (select 1 from seller_activation_private.lifecycle_campaign_control campaign
    where campaign.kind = p_kind and campaign.enabled) then return false; end if;
  select p.enabled_at into v_optin_at from public.founder_lifecycle_email_preferences p
    where p.user_id = p_user_id and p.enabled;
  if v_optin_at is null or greatest(p_source_at, v_optin_at) < c.cohort_after then return false; end if;
  select lower(email) into v_email from auth.users
    where id = p_user_id and email_confirmed_at is not null and deleted_at is null
      and not coalesce(is_anonymous, false);
  if v_email is null or exists (select 1 from public.rocket_outreach_suppressions s where s.email = v_email)
    or exists (select 1 from sharing_private.email_queue e where lower(e.recipient) = v_email
      and (e.sent_at > now() - interval '7 days'
        or (e.kind = 'week_one' and e.sent_at is null and e.created_at > now() - interval '7 days')))
    or exists (select 1 from inbox_private.email_queue e where e.recipient_id = p_user_id
      and e.sent_at > now() - interval '24 hours')
    or exists (select 1 from public.rocket_outreach_queue e where lower(e.recipient_email) = v_email
      and e.sent_at > now() - interval '7 days')
    or exists (select 1 from seller_activation_private.reminders r where r.user_id = p_user_id
      and r.event_key <> p_kind || ':' || p_user_id::text || ':' || coalesce(p_app_id::text, 'account')
      and (r.sent_at > now() - interval '7 days'
        or (r.status in ('queued','leased') and r.created_at > now() - interval '7 days')))
    then return false; end if;
  if p_kind = 'no_claimed_app' then
    return p_app_id is null and p_source_at <= now() - interval '14 days'
      and exists (select 1 from auth.users u where u.id = p_user_id and u.created_at = p_source_at)
      and not exists (select 1 from public.app_owners o where o.user_id = p_user_id and o.revoked_at is null)
      and not exists (select 1 from public.app_claims cl where cl.user_id = p_user_id
        and cl.status in ('pending','review','verified'))
      and not exists (select 1 from public.app_jobs j where j.user_id = p_user_id
        and j.status in ('queued','fetching','extracting','resolving','complete','needs_review'));
  elsif p_kind = 'unverified_domain' then
    return p_app_id is not null and p_source_at <= now() - interval '48 hours'
      and exists (select 1 from public.app_owners o where o.app_id = p_app_id and o.user_id = p_user_id
        and o.revoked_at is null and o.verification_level = 'claimed' and o.verified_at = p_source_at);
  elsif p_kind = 'no_revenue' or p_kind = 'no_traffic' then
    if p_app_id is null or p_source_at > now() - interval '7 days'
      or not exists (select 1 from public.app_owners o where o.app_id = p_app_id
        and o.user_id = p_user_id and o.revoked_at is null
        and o.verification_level = 'domain_verified' and o.verified_at = p_source_at)
      then return false; end if;
    if p_kind = 'no_revenue' then
      return not exists (select 1 from public.app_revenue_bindings b
        join public.app_revenue_connections rc on rc.id = b.connection_id
        where b.app_id = p_app_id and b.owner_user_id = p_user_id
          and rc.owner_user_id = p_user_id and rc.status = 'active')
        and not exists (select 1 from public.app_verified_revenue_sources s
          join public.app_verified_revenue_connections vc on vc.id = s.connection_id
          where s.app_id = p_app_id and s.owner_user_id = p_user_id
            and vc.owner_user_id = p_user_id and vc.status = 'active');
    end if;
    return not exists (select 1 from public.app_data_connections d where d.app_id = p_app_id
      and d.owner_user_id = p_user_id and d.status = 'active');
  elsif p_kind = 'valuation_no_listing' then
    return p_source_at <= now() - interval '24 hours'
      and exists (select 1 from public.rocket_valuations v where v.user_id = p_user_id
        and v.app_id is not distinct from p_app_id and v.calculated_at = p_source_at)
      and not exists (select 1 from public.rocket_acquisition_listings l
        where l.seller_user_id = p_user_id and l.status <> 'not_for_sale')
      and not exists (select 1 from public.rocket_sell_listing_drafts d where d.user_id = p_user_id
        and nullif(trim(d.draft->>'appName'), '') is not null);
  end if;
  return false;
end $$;
revoke all on function seller_activation_private.is_lifecycle_eligible(text,uuid,uuid,timestamptz)
  from public, anon, authenticated;

create function seller_activation_private.enqueue_lifecycle_emails() returns integer
language plpgsql security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control; candidate record; v_token text; v_key text; inserted integer := 0;
begin
  select * into c from seller_activation_private.lifecycle_control where singleton for update;
  if c.mode = 'disabled' or (c.mode = 'production' and c.production_approved_at is null) then return 0; end if;
  for candidate in
    select 'no_claimed_app'::text kind, u.id user_id, null::uuid app_id, u.created_at source_at
      from auth.users u where u.created_at <= now() - interval '14 days'
    union all
    select 'unverified_domain', o.user_id, o.app_id, o.verified_at from public.app_owners o
      where o.revoked_at is null and o.verification_level = 'claimed'
    union all
    select 'no_revenue', o.user_id, o.app_id, o.verified_at from public.app_owners o
      where o.revoked_at is null and o.verification_level = 'domain_verified'
    union all
    select 'no_traffic', o.user_id, o.app_id, o.verified_at from public.app_owners o
      where o.revoked_at is null and o.verification_level = 'domain_verified'
    union all
    select 'valuation_no_listing', latest.user_id, latest.app_id, latest.calculated_at
      from (select distinct on (v.user_id) v.user_id, v.app_id, v.calculated_at
        from public.rocket_valuations v order by v.user_id, v.calculated_at desc) latest
  loop
    if inserted >= c.daily_limit
      or (select count(*) from seller_activation_private.reminders where created_at >= date_trunc('day',now())) >= c.daily_limit
      or (select count(*) from seller_activation_private.reminders where created_at > now() - interval '1 hour') >= c.hourly_limit
      then exit; end if;
    v_key := candidate.kind || ':' || candidate.user_id::text || ':' || coalesce(candidate.app_id::text, 'account');
    if exists (select 1 from seller_activation_private.reminders where event_key = v_key) then continue; end if;
    if not seller_activation_private.is_lifecycle_eligible(candidate.kind, candidate.user_id,
      candidate.app_id, candidate.source_at) then continue; end if;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into seller_activation_private.reminders
      (event_key, kind, user_id, app_id, source_at, unsubscribe_token, unsubscribe_token_hash)
      values (v_key, candidate.kind, candidate.user_id, candidate.app_id, candidate.source_at,
        v_token, encode(extensions.digest(v_token, 'sha256'), 'hex'))
      on conflict (event_key) do nothing;
    if found then
      insert into seller_activation_private.lifecycle_unsubscribe_tokens(token_hash, user_id)
        values (encode(extensions.digest(v_token, 'sha256'), 'hex'), candidate.user_id);
      inserted := inserted + 1;
    end if;
  end loop;
  if inserted > 0 then perform seller_activation_private.dispatch_reminders(); end if;
  return inserted;
end $$;
revoke all on function seller_activation_private.enqueue_lifecycle_emails() from public, anon, authenticated;

create or replace function seller_activation_private.dispatch_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; seller_mode text; lifecycle_mode text;
begin
  select mode into seller_mode from seller_activation_private.control where singleton;
  select mode into lifecycle_mode from seller_activation_private.lifecycle_control where singleton;
  if seller_mode = 'disabled' and lifecycle_mode = 'disabled' then return; end if;
  for r in select id, dispatch_token from seller_activation_private.reminders
    where status in ('queued', 'leased') and attempts < 8 and available_at <= now()
      and (leased_until is null or leased_until < now()) and created_at > now() - interval '23 hours'
      and ((kind in ('seller_draft','domain_verification') and seller_mode <> 'disabled')
        or (kind not in ('seller_draft','domain_verification') and lifecycle_mode <> 'disabled'))
    order by created_at limit 20
  loop
    perform net.http_post(
      url := 'https://lcujmvdgczkjxdstzhnr.supabase.co/functions/v1/send-email',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('action', 'seller_reminder_email', 'event_id', r.id,
        'dispatch_token', r.dispatch_token), timeout_milliseconds := 10000);
  end loop;
end $$;

create or replace function public.lease_seller_reminder(p_id uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r seller_activation_private.reminders; recipient text; v_app_id uuid; v_app_name text; v_token text;
begin
  update seller_activation_private.reminders set status = 'leased', attempts = attempts + 1,
    leased_until = now() + interval '5 minutes',
    available_at = now() + interval '5 minutes' * power(2, least(attempts, 6))
    where id = p_id and dispatch_token = p_token and status in ('queued','leased') and attempts < 8
      and available_at <= now() and (leased_until is null or leased_until < now())
      and created_at > now() - interval '23 hours' returning * into r;
  if r.id is null then return null; end if;
  if (r.kind in ('seller_draft','domain_verification')
      and not seller_activation_private.is_eligible(r.kind, r.user_id, r.claim_id, r.source_at))
    or (r.kind not in ('seller_draft','domain_verification')
      and not seller_activation_private.is_lifecycle_eligible(r.kind, r.user_id, r.app_id, r.source_at)) then
    update seller_activation_private.reminders set status = 'skipped', leased_until = null,
      last_error = 'No longer eligible' where id = r.id;
    return null;
  end if;
  select email into recipient from auth.users where id = r.user_id;
  v_app_id := r.app_id;
  if r.kind = 'domain_verification' then
    select cl.app_id into v_app_id from public.app_claims cl where cl.id = r.claim_id;
  end if;
  if v_app_id is not null then select name into v_app_name from app_graph.apps where id = v_app_id; end if;
  if r.kind in ('seller_draft','domain_verification') then
    select token_hash into v_token from seller_activation_private.unsubscribe_tokens
      where user_id = r.user_id and token_hash = r.unsubscribe_token_hash;
  else
    select token_hash into v_token from seller_activation_private.lifecycle_unsubscribe_tokens
      where user_id = r.user_id and token_hash = r.unsubscribe_token_hash;
  end if;
  if v_token is null then
    update seller_activation_private.reminders set status = 'skipped', leased_until = null,
      last_error = 'Unsubscribe token missing' where id = r.id;
    return null;
  end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'recipient', recipient,
    'app_id', v_app_id, 'app_name', v_app_name, 'unsubscribe_token', r.unsubscribe_token);
end $$;

create function public.unsubscribe_founder_lifecycle_emails(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if p_token !~ '^[0-9a-f]{64}$' then return false; end if;
  select user_id into v_user from seller_activation_private.lifecycle_unsubscribe_tokens
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_user is null then return false; end if;
  insert into public.founder_lifecycle_email_preferences(user_id, enabled, unsubscribed_at)
    values (v_user, false, now())
    on conflict (user_id) do update set enabled = false, unsubscribed_at = now(), updated_at = now();
  update seller_activation_private.reminders set status = 'skipped', last_error = 'Unsubscribed'
    where user_id = v_user and kind in
      ('no_claimed_app','unverified_domain','no_revenue','no_traffic','valuation_no_listing')
      and status = 'queued';
  delete from seller_activation_private.lifecycle_unsubscribe_tokens where user_id = v_user;
  return true;
end $$;
revoke all on function public.unsubscribe_founder_lifecycle_emails(text) from public;
grant execute on function public.unsubscribe_founder_lifecycle_emails(text) to anon, authenticated, service_role;

-- Existing Resend webhook writes sent, delivered, clicked, bounced, and complaint fields.
create function public.rocket_admin_founder_lifecycle_email_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied' using errcode = '42501'; end if;
  select * into c from seller_activation_private.lifecycle_control where singleton;
  return jsonb_build_object('mode', c.mode, 'cohort_after', c.cohort_after,
    'campaign_controls', (select jsonb_object_agg(kind, enabled)
      from seller_activation_private.lifecycle_campaign_control),
    'opted_in', (select count(*) from public.founder_lifecycle_email_preferences where enabled),
    'queued', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and status = 'queued'),
    'sent', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and sent_at is not null),
    'delivered', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and delivered_at is not null),
    'clicked', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and clicked_at is not null),
    'bounced', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and bounced_at is not null),
    'complained', (select count(*) from seller_activation_private.reminders where kind not in
      ('seller_draft','domain_verification') and complained_at is not null),
    'unsubscribed', (select count(*) from public.founder_lifecycle_email_preferences
      where unsubscribed_at is not null),
    'by_kind', (select coalesce(jsonb_object_agg(kind, metrics), '{}'::jsonb) from (
      select r.kind, jsonb_build_object(
        'queued', count(*) filter (where r.status = 'queued'),
        'sent', count(*) filter (where r.sent_at is not null),
        'delivered', count(*) filter (where r.delivered_at is not null),
        'clicked', count(*) filter (where r.clicked_at is not null),
        'post_click_actions', count(*) filter (where r.clicked_at is not null and (
          (r.kind = 'no_claimed_app' and exists (select 1 from public.app_jobs j
            where j.user_id = r.user_id and j.created_at between r.clicked_at and r.clicked_at + interval '14 days'))
          or (r.kind = 'unverified_domain' and exists (select 1 from public.app_owners o
            where o.user_id = r.user_id and o.app_id = r.app_id and o.verification_level = 'domain_verified'
              and o.verified_at between r.clicked_at and r.clicked_at + interval '14 days'))
          or (r.kind = 'no_revenue' and (exists (select 1 from public.app_revenue_bindings b
            where b.owner_user_id = r.user_id and b.app_id = r.app_id
              and b.updated_at between r.clicked_at and r.clicked_at + interval '14 days')
            or exists (select 1 from public.app_verified_revenue_sources s
              where s.owner_user_id = r.user_id and s.app_id = r.app_id
                and s.updated_at between r.clicked_at and r.clicked_at + interval '14 days')))
          or (r.kind = 'no_traffic' and exists (select 1 from public.app_data_connections d
            where d.owner_user_id = r.user_id and d.app_id = r.app_id and d.status = 'active'
              and d.updated_at between r.clicked_at and r.clicked_at + interval '14 days'))
          or (r.kind = 'valuation_no_listing' and exists (select 1 from public.rocket_acquisition_listings l
            where l.seller_user_id = r.user_id and l.status <> 'not_for_sale'
              and l.updated_at between r.clicked_at and r.clicked_at + interval '14 days'))
        ))) as metrics
      from seller_activation_private.reminders r
      where r.kind not in ('seller_draft','domain_verification') group by r.kind
    ) by_kind));
end $$;
revoke all on function public.rocket_admin_founder_lifecycle_email_metrics() from public, anon;
grant execute on function public.rocket_admin_founder_lifecycle_email_metrics() to authenticated;

select cron.schedule('rocket-founder-lifecycle-enqueue', '25 * * * *',
  'select seller_activation_private.enqueue_lifecycle_emails()');

-- Carry the valuation reminder's campaign through the existing, consent-gated
-- seller funnel. Events still contain only a source and campaign label.
alter table app_graph.valuation_funnel_events drop constraint valuation_funnel_events_source_check;
alter table app_graph.valuation_funnel_events add constraint valuation_funnel_events_source_check
  check (source is null or source in ('direct','organic_search','x','linkedin','developer_outreach',
    'backlink_campaign','distribution_partner','reddit','other_referral','lifecycle_email'));
alter table app_graph.valuation_funnel_events drop constraint valuation_funnel_events_campaign_check;
alter table app_graph.valuation_funnel_events add constraint valuation_funnel_events_campaign_check
  check (campaign is null or campaign in ('none','seller_claim_a','seller_valuation_b','valuation_card',
    'seller_draft_reminder','domain_verification_reminder','founder_valuation_no_listing'));
create or replace function public.record_rocket_seller_event(
  p_event_id uuid, p_session_id uuid, p_visitor_hash text, p_event_kind text,
  p_source text, p_campaign text
) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.role()) <> 'service_role' then raise exception 'Access denied'; end if;
  if p_event_kind not in ('valuation_page_viewed','valuation_started','valuation_completed',
    'valuation_signup_started','valuation_signup_completed','valuation_draft_restored',
    'valuation_app_submitted','valuation_ownership_verified','valuation_app_selected',
    'valuation_stripe_connected','valuation_ga4_connected','valuation_saved','valuation_shared',
    'valuation_listing_started','valuation_listing_completed','valuation_card_generated',
    'valuation_listing_published','valuation_share_cta_clicked',
    'valuation_card_downloaded','valuation_link_copied')
    or p_source is null or p_source not in ('direct','organic_search','x','linkedin','developer_outreach',
      'backlink_campaign','distribution_partner','reddit','other_referral','lifecycle_email')
    or p_campaign is null or p_campaign not in ('none','seller_claim_a','seller_valuation_b','valuation_card',
      'seller_draft_reminder','domain_verification_reminder','founder_valuation_no_listing')
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid event'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_session_id::text, 0));
  if (select count(*) from app_graph.valuation_funnel_events
      where visitor_hash = p_visitor_hash and created_at >= now() - interval '1 day') >= 100 then return false; end if;
  if p_event_kind in ('valuation_page_viewed','valuation_started','valuation_completed',
      'valuation_signup_started','valuation_signup_completed','valuation_draft_restored',
      'valuation_app_submitted','valuation_ownership_verified','valuation_listing_started',
      'valuation_listing_completed','valuation_card_generated','valuation_listing_published','valuation_share_cta_clicked',
    'valuation_card_downloaded','valuation_link_copied')
    and exists (select 1 from app_graph.valuation_funnel_events
      where session_id = p_session_id and event_kind = p_event_kind) then return false; end if;
  insert into app_graph.valuation_funnel_events
    (event_id,session_id,visitor_hash,event_kind,source,campaign)
    values (p_event_id,p_session_id,p_visitor_hash,p_event_kind,p_source,p_campaign)
    on conflict (event_id) do nothing;
  return true;
end $$;
