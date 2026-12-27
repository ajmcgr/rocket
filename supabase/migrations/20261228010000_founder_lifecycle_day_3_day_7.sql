-- Consent-gated founder progress: one email when a journey first becomes eligible,
-- then at most one follow-up after 3 days and one after 7 days. The existing
-- control and all five campaign toggles remain disabled by default.
-- Prior opt-ins were for a single weekly reminder. A new affirmative opt-in
-- is required before any three-message sequence can be sent.
alter table public.founder_lifecycle_email_preferences add column sequence_consent_at timestamptz;

create or replace function public.set_founder_lifecycle_email_preference(p_enabled boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  insert into public.founder_lifecycle_email_preferences
    (user_id, enabled, enabled_at, sequence_consent_at, unsubscribed_at)
    values ((select auth.uid()), p_enabled, case when p_enabled then now() end,
      case when p_enabled then now() end, case when p_enabled then null else now() end)
    on conflict (user_id) do update set enabled = excluded.enabled,
      enabled_at = case when excluded.enabled then now() else public.founder_lifecycle_email_preferences.enabled_at end,
      sequence_consent_at = case when excluded.enabled then now() else public.founder_lifecycle_email_preferences.sequence_consent_at end,
      unsubscribed_at = case when excluded.enabled then null else now() end, updated_at = now();
  if not p_enabled then
    update seller_activation_private.reminders set status = 'skipped', last_error = 'Unsubscribed'
      where user_id = (select auth.uid()) and kind in
        ('no_claimed_app','unverified_domain','no_revenue','no_traffic','valuation_no_listing')
        and status = 'queued';
  end if;
end $$;

alter table seller_activation_private.reminders add column lifecycle_stage smallint not null default 0
  check (lifecycle_stage in (0, 3, 7));

-- Prior stages of the same journey do not count against its own frequency
-- window. Other Rocket email journeys continue to suppress the send.
create or replace function seller_activation_private.is_lifecycle_eligible(
  p_kind text, p_user_id uuid, p_app_id uuid, p_source_at timestamptz
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control; v_email text; v_optin_at timestamptz;
  v_sequence_consent_at timestamptz;
begin
  select * into c from seller_activation_private.lifecycle_control where singleton;
  if c.mode = 'disabled' or (c.mode = 'production' and c.production_approved_at is null)
    or (c.mode = 'internal' and not exists (
      select 1 from seller_activation_private.internal_recipients i where i.user_id = p_user_id))
    then return false; end if;
  if not exists (select 1 from seller_activation_private.lifecycle_campaign_control campaign
    where campaign.kind = p_kind and campaign.enabled) then return false; end if;
  select p.enabled_at, p.sequence_consent_at into v_optin_at, v_sequence_consent_at
    from public.founder_lifecycle_email_preferences p
    where p.user_id = p_user_id and p.enabled;
  if v_optin_at is null or v_sequence_consent_at is null
    or greatest(p_source_at, v_optin_at) < c.cohort_after then return false; end if;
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
      and (r.kind <> p_kind or r.app_id is distinct from p_app_id)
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

-- Durable OAuth states already exist. A consumed state can mean callback or
-- disconnect invalidation, so it must not be labeled a confirmed callback.
-- Report without
-- exposing state hashes, credentials, app IDs, or owner IDs to admins.
create function public.rocket_admin_verification_oauth_funnel(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_since timestamptz;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied' using errcode = '42501'; end if;
  if p_days not in (7, 30, 90) then raise exception 'Invalid reporting period'; end if;
  v_since := now() - make_interval(days => p_days);
  return jsonb_build_object('days', p_days, 'providers',
    (select coalesce(jsonb_object_agg(provider, jsonb_build_object(
      'authorization_starts', starts, 'states_consumed', callbacks,
      'expired_unconsumed', expired, 'active_connections_now', active_now,
      'setup_connections_now', setup_now,
      'connections_needing_attention_now', errors_now)), '{}'::jsonb)
    from (
      select p.provider,
        case when p.provider = 'stripe' then
          (select count(*) from public.app_revenue_oauth_states s where s.created_at >= v_since)
        else (select count(*) from public.app_data_oauth_states s
          where s.provider = p.provider and s.created_at >= v_since) end starts,
        case when p.provider = 'stripe' then
          (select count(*) from public.app_revenue_oauth_states s
            where s.created_at >= v_since and s.consumed_at is not null)
        else (select count(*) from public.app_data_oauth_states s
          where s.provider = p.provider and s.created_at >= v_since and s.consumed_at is not null) end callbacks,
        case when p.provider = 'stripe' then
          (select count(*) from public.app_revenue_oauth_states s
            where s.created_at >= v_since and s.consumed_at is null and s.expires_at < now())
        else (select count(*) from public.app_data_oauth_states s
          where s.provider = p.provider and s.created_at >= v_since
            and s.consumed_at is null and s.expires_at < now()) end expired,
        case when p.provider = 'stripe' then
          (select count(*) from public.app_revenue_connections c where c.status = 'active' and c.livemode)
        else (select count(*) from public.app_data_connections c
          where c.provider = p.provider and c.status = 'active') end active_now,
        case when p.provider = 'stripe' then 0
        else (select count(*) from public.app_data_connections c
          where c.provider = p.provider and c.status = 'select_property') end setup_now,
        case when p.provider = 'stripe' then
          (select count(*) from public.app_revenue_connections c where c.status = 'error' and c.livemode)
        else (select count(*) from public.app_data_connections c
          where c.provider = p.provider and c.status = 'error') end errors_now
      from (values ('ga4'), ('posthog'), ('stripe')) p(provider)
    ) counts));
end $$;
revoke all on function public.rocket_admin_verification_oauth_funnel(integer) from public, anon;
grant execute on function public.rocket_admin_verification_oauth_funnel(integer) to authenticated;

create or replace function seller_activation_private.enqueue_lifecycle_emails() returns integer
language plpgsql security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control; candidate record;
  v_token text; v_base_key text; v_key text; v_stage smallint;
  v_first seller_activation_private.reminders;
  v_day_three seller_activation_private.reminders;
  v_sequence_consent_at timestamptz;
  inserted integer := 0;
begin
  select * into c from seller_activation_private.lifecycle_control where singleton for update;
  if c.mode = 'disabled' or (c.mode = 'production' and c.production_approved_at is null) then return 0; end if;
  for candidate in
    select journeys.* from (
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
    ) journeys
    order by case journeys.kind
      when 'unverified_domain' then 1 when 'no_traffic' then 2
      when 'no_revenue' then 3 when 'valuation_no_listing' then 4 else 5 end,
      journeys.source_at, journeys.user_id
  loop
    if inserted >= c.daily_limit
      or (select count(*) from seller_activation_private.reminders where created_at >= date_trunc('day',now())) >= c.daily_limit
      or (select count(*) from seller_activation_private.reminders where created_at > now() - interval '1 hour') >= c.hourly_limit
      then exit; end if;
    v_base_key := candidate.kind || ':' || candidate.user_id::text || ':' || coalesce(candidate.app_id::text, 'account');
    select * into v_first from seller_activation_private.reminders where event_key = v_base_key;
    if v_first.id is null then
      v_stage := 0;
    else
      if v_first.sent_at is null then continue; end if;
      select sequence_consent_at into v_sequence_consent_at
        from public.founder_lifecycle_email_preferences
        where user_id = candidate.user_id and enabled;
      if v_sequence_consent_at is null or v_first.sent_at < v_sequence_consent_at then continue; end if;
      select * into v_day_three from seller_activation_private.reminders where event_key = v_base_key || ':3';
      if v_day_three.id is null then
        if v_first.sent_at > now() - interval '3 days' then continue; end if;
        v_stage := 3;
      else
        if v_day_three.sent_at is null or v_day_three.sent_at > now() - interval '3 days'
          or v_first.sent_at > now() - interval '7 days' then continue; end if;
        v_stage := 7;
      end if;
    end if;
    v_key := v_base_key || case when v_stage = 0 then '' else ':' || v_stage::text end;
    if exists (select 1 from seller_activation_private.reminders where event_key = v_key) then continue; end if;
    if not seller_activation_private.is_lifecycle_eligible(candidate.kind, candidate.user_id,
      candidate.app_id, candidate.source_at) then continue; end if;
    v_token := encode(extensions.gen_random_bytes(32), 'hex');
    insert into seller_activation_private.reminders
      (event_key, kind, user_id, app_id, source_at, lifecycle_stage, unsubscribe_token, unsubscribe_token_hash)
      values (v_key, candidate.kind, candidate.user_id, candidate.app_id, candidate.source_at, v_stage,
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
    'app_id', v_app_id, 'app_name', v_app_name, 'lifecycle_stage', r.lifecycle_stage,
    'unsubscribe_token', r.unsubscribe_token);
end $$;

-- Count only people who explicitly accepted the three-message sequence.
create or replace function public.rocket_admin_founder_lifecycle_email_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c seller_activation_private.lifecycle_control;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied' using errcode = '42501'; end if;
  select * into c from seller_activation_private.lifecycle_control where singleton;
  return jsonb_build_object('mode', c.mode, 'cohort_after', c.cohort_after,
    'campaign_controls', (select jsonb_object_agg(kind, enabled)
      from seller_activation_private.lifecycle_campaign_control),
    'opted_in', (select count(*) from public.founder_lifecycle_email_preferences where enabled and sequence_consent_at is not null),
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
