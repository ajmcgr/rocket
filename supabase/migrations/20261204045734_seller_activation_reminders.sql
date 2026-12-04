-- Seller activation is disabled until an explicitly approved cohort is configured.
-- Existing drafts and verification attempts are deliberately excluded by cohort_after.
create schema if not exists seller_activation_private;
revoke all on schema seller_activation_private from public, anon, authenticated;

create table seller_activation_private.control (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'disabled' check (mode in ('disabled', 'internal', 'production')),
  cohort_after timestamptz not null default now(),
  production_approved_at timestamptz,
  daily_limit integer not null default 10 check (daily_limit between 1 and 100),
  hourly_limit integer not null default 2 check (hourly_limit between 1 and 20)
);
insert into seller_activation_private.control(singleton) values (true);
alter table seller_activation_private.control enable row level security;
revoke all on seller_activation_private.control from public, anon, authenticated;

create table seller_activation_private.internal_recipients (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table seller_activation_private.internal_recipients enable row level security;
revoke all on seller_activation_private.internal_recipients from public, anon, authenticated;

create table public.seller_reminder_preferences (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  unsubscribed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.seller_reminder_preferences enable row level security;
revoke all on public.seller_reminder_preferences from public, anon, authenticated;
grant select, insert(user_id, enabled), update(user_id, enabled) on public.seller_reminder_preferences to authenticated;
grant all on public.seller_reminder_preferences to service_role;
create policy seller_reminder_preferences_read on public.seller_reminder_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy seller_reminder_preferences_insert on public.seller_reminder_preferences
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy seller_reminder_preferences_update on public.seller_reminder_preferences
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table seller_activation_private.unsubscribe_tokens (
  token_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table seller_activation_private.unsubscribe_tokens enable row level security;
revoke all on seller_activation_private.unsubscribe_tokens from public, anon, authenticated;

create table seller_activation_private.reminders (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  kind text not null check (kind in ('seller_draft', 'domain_verification')),
  user_id uuid not null references auth.users(id) on delete cascade,
  claim_id uuid references public.app_claims(id) on delete cascade,
  source_at timestamptz not null,
  dispatch_token text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  unsubscribe_token text not null,
  unsubscribe_token_hash text not null,
  status text not null default 'queued' check (status in ('queued', 'leased', 'sent', 'skipped')),
  created_at timestamptz not null default now(),
  available_at timestamptz not null default now(),
  leased_until timestamptz,
  attempts integer not null default 0,
  sent_at timestamptz,
  resend_id text unique,
  delivered_at timestamptz,
  clicked_at timestamptz,
  bounced_at timestamptz,
  complained_at timestamptz,
  last_error text
);
create index seller_reminders_ready on seller_activation_private.reminders(available_at)
  where status in ('queued', 'leased');
create index seller_reminders_user_sent on seller_activation_private.reminders(user_id, sent_at);
alter table seller_activation_private.reminders enable row level security;
revoke all on seller_activation_private.reminders from public, anon, authenticated;

create table seller_activation_private.provider_events (
  provider_event_id text primary key,
  reminder_id uuid not null references seller_activation_private.reminders(id) on delete cascade,
  event_type text not null,
  occurred_at timestamptz not null default now()
);
alter table seller_activation_private.provider_events enable row level security;
revoke all on seller_activation_private.provider_events from public, anon, authenticated;

-- The same predicate is used when selecting and immediately before delivery.
create function seller_activation_private.is_eligible(p_kind text, p_user_id uuid, p_claim_id uuid, p_source_at timestamptz)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.control; v_recipient text;
begin
  select * into c from seller_activation_private.control where singleton;
  if c.mode = 'disabled' or p_source_at < c.cohort_after
     or (c.mode = 'production' and c.production_approved_at is null)
     or (c.mode = 'internal' and not exists (
       select 1 from seller_activation_private.internal_recipients i where i.user_id = p_user_id))
  then return false; end if;
  select lower(u.email) into v_recipient from auth.users u
    where u.id = p_user_id and u.email is not null and u.email_confirmed_at is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous, false);
  if v_recipient is null or exists (select 1 from public.rocket_outreach_suppressions s where s.email = v_recipient)
     or exists (select 1 from public.seller_reminder_preferences p where p.user_id = p_user_id and not p.enabled)
     or exists (select 1 from sharing_private.email_queue e where lower(e.recipient) = v_recipient
                  and e.sent_at > now() - interval '24 hours')
     or exists (select 1 from inbox_private.email_queue e where e.recipient_id = p_user_id
                  and e.sent_at > now() - interval '24 hours')
     or exists (select 1 from public.rocket_outreach_queue e where lower(e.recipient_email) = v_recipient
                  and e.sent_at > now() - interval '24 hours')
     or exists (select 1 from seller_activation_private.reminders r where r.user_id = p_user_id
                  and r.sent_at > now() - interval '24 hours')
  then return false; end if;
  if p_kind = 'seller_draft' then
    return exists (
      select 1 from public.rocket_sell_listing_drafts d
      where d.user_id = p_user_id and d.updated_at = p_source_at
        and d.updated_at <= now() - interval '24 hours'
        and nullif(trim(d.draft->>'appName'), '') is not null
        and coalesce(d.draft->>'appUrl', '') ~ '^https://[^/]+\.[^/]+'
        and not exists (select 1 from public.rocket_acquisition_listings l
                        where l.seller_user_id = p_user_id and l.created_at >= d.updated_at));
  elsif p_kind = 'domain_verification' then
    return exists (
      select 1 from public.app_claims cl
      join public.app_verification_challenges ch on ch.claim_id = cl.id
      where cl.id = p_claim_id and cl.user_id = p_user_id
        and cl.status = 'pending' and cl.verification_state = 'unverified'
        and ch.created_at = p_source_at and ch.created_at <= now() - interval '48 hours'
        and not exists (select 1 from public.app_verification_challenges newer
                        where newer.claim_id = cl.id and newer.created_at > ch.created_at)
        and not exists (select 1 from public.app_owners o where o.app_id = cl.app_id
                        and o.user_id = p_user_id and o.revoked_at is null
                        and o.verification_level = 'domain_verified')
        and not exists (select 1 from public.rocket_acquisition_listings l
                        where l.app_id = cl.app_id and l.seller_user_id = p_user_id
                          and l.status in ('for_sale', 'open_to_offers')));
  end if;
  return false;
end $$;
revoke all on function seller_activation_private.is_eligible(text, uuid, uuid, timestamptz) from public, anon, authenticated;

create function seller_activation_private.enqueue_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare c seller_activation_private.control; candidate record; token text; key text; inserted integer := 0;
begin
  select * into c from seller_activation_private.control where singleton for update;
  if c.mode = 'disabled' or (c.mode = 'production' and c.production_approved_at is null) then return 0; end if;
  for candidate in
    select 'seller_draft'::text kind, d.user_id, null::uuid claim_id, d.updated_at source_at
      from public.rocket_sell_listing_drafts d where d.updated_at <= now() - interval '24 hours'
    union all
    select 'domain_verification', cl.user_id, cl.id, max(ch.created_at)
      from public.app_claims cl join public.app_verification_challenges ch on ch.claim_id = cl.id
      where cl.status = 'pending' group by cl.user_id, cl.id
  loop
    if inserted >= c.daily_limit
       or (select count(*) from seller_activation_private.reminders where created_at >= date_trunc('day', now())) >= c.daily_limit
       or (select count(*) from seller_activation_private.reminders where created_at > now() - interval '1 hour') >= c.hourly_limit
    then exit; end if;
    if not seller_activation_private.is_eligible(candidate.kind, candidate.user_id, candidate.claim_id, candidate.source_at)
    then continue; end if;
    key := candidate.kind || ':' || coalesce(candidate.claim_id::text, candidate.user_id::text);
    if exists (select 1 from seller_activation_private.reminders where event_key = key) then continue; end if;
    token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into seller_activation_private.reminders(event_key, kind, user_id, claim_id, source_at, unsubscribe_token, unsubscribe_token_hash)
      values (key, candidate.kind, candidate.user_id, candidate.claim_id, candidate.source_at, token,
              encode(extensions.digest(token, 'sha256'), 'hex')) on conflict (event_key) do nothing;
    if found then
      insert into seller_activation_private.unsubscribe_tokens(token_hash, user_id)
        values (encode(extensions.digest(token, 'sha256'), 'hex'), candidate.user_id);
      inserted := inserted + 1;
    end if;
  end loop;
  if inserted > 0 then perform seller_activation_private.dispatch_reminders(); end if;
  return inserted;
end $$;
revoke all on function seller_activation_private.enqueue_reminders() from public, anon, authenticated;

create function seller_activation_private.dispatch_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; active_mode text;
begin
  select mode into active_mode from seller_activation_private.control where singleton;
  if active_mode = 'disabled' then return; end if;
  for r in select id, dispatch_token from seller_activation_private.reminders
    where status in ('queued', 'leased') and attempts < 8 and available_at <= now()
      and (leased_until is null or leased_until < now()) and created_at > now() - interval '23 hours'
    order by created_at limit 20
  loop
    perform net.http_post(
      url := 'https://lcujmvdgczkjxdstzhnr.supabase.co/functions/v1/send-email',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('action', 'seller_reminder_email', 'event_id', r.id, 'dispatch_token', r.dispatch_token),
      timeout_milliseconds := 10000);
  end loop;
end $$;
revoke all on function seller_activation_private.dispatch_reminders() from public, anon, authenticated;

create function public.lease_seller_reminder(p_id uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r seller_activation_private.reminders; recipient text; app_id uuid; token text;
begin
  update seller_activation_private.reminders set status = 'leased', attempts = attempts + 1,
    leased_until = now() + interval '5 minutes', available_at = now() + interval '5 minutes' * power(2, least(attempts, 6))
    where id = p_id and dispatch_token = p_token and status in ('queued', 'leased') and attempts < 8
      and available_at <= now() and (leased_until is null or leased_until < now())
      and created_at > now() - interval '23 hours' returning * into r;
  if r.id is null then return null; end if;
  if not seller_activation_private.is_eligible(r.kind, r.user_id, r.claim_id, r.source_at) then
    update seller_activation_private.reminders set status = 'skipped', leased_until = null,
      last_error = 'No longer eligible' where id = r.id;
    return null;
  end if;
  select u.email into recipient from auth.users u where u.id = r.user_id;
  if r.kind = 'domain_verification' then
    select cl.app_id into app_id from public.app_claims cl where cl.id = r.claim_id;
  end if;
  select t.token_hash into token from seller_activation_private.unsubscribe_tokens t
    where t.user_id = r.user_id and t.token_hash = r.unsubscribe_token_hash;
  if token is null then
    update seller_activation_private.reminders set status = 'skipped', leased_until = null,
      last_error = 'Unsubscribe token missing' where id = r.id;
    return null;
  end if;
  return jsonb_build_object('id', r.id, 'kind', r.kind, 'recipient', recipient,
    'app_id', app_id, 'unsubscribe_token', r.unsubscribe_token);
end $$;
revoke all on function public.lease_seller_reminder(uuid, text) from public, anon, authenticated;
grant execute on function public.lease_seller_reminder(uuid, text) to service_role;

create function public.finish_seller_reminder(p_id uuid, p_token text, p_resend_id text, p_error text) returns void
language sql security definer set search_path = '' as $$
  update seller_activation_private.reminders set
    status = case when p_resend_id is not null then 'sent' else 'queued' end,
    sent_at = case when p_resend_id is not null then now() else null end,
    resend_id = p_resend_id, leased_until = null,
    last_error = case when p_resend_id is not null then null else left(p_error, 100) end
    where id = p_id and dispatch_token = p_token and status = 'leased' and sent_at is null;
$$;
revoke all on function public.finish_seller_reminder(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.finish_seller_reminder(uuid, text, text, text) to service_role;

create function public.unsubscribe_seller_reminders(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if p_token !~ '^[0-9a-f]{64}$' then return false; end if;
  select user_id into v_user from seller_activation_private.unsubscribe_tokens
    where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if v_user is null then return false; end if;
  insert into public.seller_reminder_preferences(user_id, enabled, unsubscribed_at)
    values (v_user, false, now())
    on conflict (user_id) do update set enabled = false, unsubscribed_at = now(), updated_at = now();
  update seller_activation_private.reminders set status = 'skipped', last_error = 'Unsubscribed'
    where user_id = v_user and status = 'queued';
  delete from seller_activation_private.unsubscribe_tokens where user_id = v_user;
  return true;
end $$;
revoke all on function public.unsubscribe_seller_reminders(text) from public;
grant execute on function public.unsubscribe_seller_reminders(text) to anon, authenticated, service_role;

create function public.record_seller_reminder_resend_event(p_resend_id text, p_provider_event_id text,
  p_event_type text, p_occurred_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_user uuid; v_email text; v_at timestamptz := coalesce(p_occurred_at, now());
begin
  if p_event_type not in ('email.delivered', 'email.clicked', 'email.bounced', 'email.complained') then return false; end if;
  select id, user_id into v_id, v_user from seller_activation_private.reminders where resend_id = p_resend_id;
  if v_id is null then return false; end if;
  insert into seller_activation_private.provider_events(provider_event_id, reminder_id, event_type, occurred_at)
    values (p_provider_event_id, v_id, p_event_type, v_at) on conflict (provider_event_id) do nothing;
  if not found then return true; end if;
  update seller_activation_private.reminders set
    delivered_at = case when p_event_type = 'email.delivered' then coalesce(delivered_at, v_at) else delivered_at end,
    clicked_at = case when p_event_type = 'email.clicked' then coalesce(clicked_at, v_at) else clicked_at end,
    bounced_at = case when p_event_type = 'email.bounced' then coalesce(bounced_at, v_at) else bounced_at end,
    complained_at = case when p_event_type = 'email.complained' then coalesce(complained_at, v_at) else complained_at end
    where id = v_id;
  if p_event_type in ('email.bounced', 'email.complained') then
    select lower(email) into v_email from auth.users where id = v_user;
    if v_email is not null then
      insert into public.rocket_outreach_suppressions(email, reason)
        values (v_email, p_event_type) on conflict (email) do nothing;
    end if;
  end if;
  return true;
end $$;
revoke all on function public.record_seller_reminder_resend_event(text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_seller_reminder_resend_event(text, text, text, timestamptz) to service_role;

create function public.rocket_admin_seller_email_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.control;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied' using errcode = '42501'; end if;
  select * into c from seller_activation_private.control where singleton;
  return jsonb_build_object(
    'mode', c.mode, 'cohort_after', c.cohort_after,
    'eligible_drafts', (select count(*) from public.rocket_sell_listing_drafts d
      where seller_activation_private.is_eligible('seller_draft', d.user_id, null, d.updated_at)),
    'eligible_verifications', (select count(*) from public.app_claims cl
      where cl.status = 'pending' and seller_activation_private.is_eligible('domain_verification', cl.user_id,
        cl.id, (select max(ch.created_at) from public.app_verification_challenges ch where ch.claim_id = cl.id))),
    'sent', (select count(*) from seller_activation_private.reminders where sent_at is not null),
    'delivered', (select count(*) from seller_activation_private.reminders where delivered_at is not null),
    'clicked', (select count(*) from seller_activation_private.reminders where clicked_at is not null),
    'bounced', (select count(*) from seller_activation_private.reminders where bounced_at is not null),
    'complained', (select count(*) from seller_activation_private.reminders where complained_at is not null),
    'unsubscribed', (select count(*) from public.seller_reminder_preferences where unsubscribed_at is not null),
    'drafts_completed', (select count(*) from app_graph.valuation_funnel_events
      where event_kind = 'valuation_listing_completed' and campaign = 'seller_draft_reminder'),
    'domains_verified', (select count(*) from app_graph.valuation_funnel_events
      where event_kind = 'valuation_ownership_verified' and campaign = 'domain_verification_reminder'),
    'listings_published', (select count(*) from app_graph.valuation_funnel_events
      where event_kind = 'valuation_listing_published'
        and campaign in ('seller_draft_reminder', 'domain_verification_reminder')));
end $$;
revoke all on function public.rocket_admin_seller_email_metrics() from public, anon;
grant execute on function public.rocket_admin_seller_email_metrics() to authenticated;

-- Reuse the existing consent-gated seller funnel events for campaign attribution.
alter table app_graph.valuation_funnel_events drop constraint valuation_funnel_events_campaign_check;
alter table app_graph.valuation_funnel_events add constraint valuation_funnel_events_campaign_check
  check (campaign is null or campaign in ('none', 'seller_claim_a', 'seller_valuation_b',
    'valuation_card', 'seller_draft_reminder', 'domain_verification_reminder'));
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
    'valuation_listing_published')
    or p_source is null or p_source not in ('direct','organic_search','x','linkedin','developer_outreach',
      'backlink_campaign','distribution_partner','reddit','other_referral')
    or p_campaign is null or p_campaign not in ('none','seller_claim_a','seller_valuation_b','valuation_card',
      'seller_draft_reminder','domain_verification_reminder')
    or p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid event'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_session_id::text, 0));
  if (select count(*) from app_graph.valuation_funnel_events
      where visitor_hash = p_visitor_hash and created_at >= now() - interval '1 day') >= 100 then return false; end if;
  if p_event_kind in ('valuation_page_viewed','valuation_started','valuation_completed',
      'valuation_signup_started','valuation_signup_completed','valuation_draft_restored',
      'valuation_app_submitted','valuation_ownership_verified','valuation_listing_started',
      'valuation_listing_completed','valuation_card_generated','valuation_listing_published')
    and exists (select 1 from app_graph.valuation_funnel_events
      where session_id = p_session_id and event_kind = p_event_kind) then return false; end if;
  insert into app_graph.valuation_funnel_events
    (event_id,session_id,visitor_hash,event_kind,source,campaign)
    values (p_event_id,p_session_id,p_visitor_hash,p_event_kind,p_source,p_campaign)
    on conflict (event_id) do nothing;
  return true;
end $$;
revoke all on function public.record_rocket_seller_event(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_rocket_seller_event(uuid,uuid,text,text,text,text) to service_role;

-- Both jobs are safe while control.mode is disabled (the migration default).
select cron.schedule('rocket-seller-reminder-enqueue', '15 * * * *',
  'select seller_activation_private.enqueue_reminders()');
select cron.schedule('rocket-seller-reminder-retry', '*/5 * * * *',
  'select seller_activation_private.dispatch_reminders()');
