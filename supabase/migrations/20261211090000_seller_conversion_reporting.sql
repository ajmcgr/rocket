-- Keep the existing admin-only funnel RPC, but count valuation-to-listing
-- transitions in event order and expose the current marketplace pipeline.
-- Browser events do not carry an authenticated user ID, so unique people and
-- verification-stage sale listings cannot be inferred from this data.
create or replace function public.rocket_admin_valuation_funnel(p_period text default '30d') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cutoff timestamptz;
begin
  if not public.is_rocket_admin() then raise exception 'Admin access denied'; end if;
  if p_period is null or p_period not in ('today','7d','30d','all') then raise exception 'Invalid period'; end if;
  cutoff := case p_period when 'today' then pg_catalog.date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
    when '7d' then now()-interval '7 days' when '30d' then now()-interval '30 days' else null end;
  return (with events as (select session_id,event_kind,source,campaign,created_at from app_graph.valuation_funnel_events
      where cutoff is null or created_at >= cutoff),
    stages as (select event_kind, count(distinct session_id) as sessions from events group by event_kind),
    sources as (select coalesce(source,'unattributed') as source, count(distinct session_id) as sessions
      from events where event_kind = 'valuation_page_viewed' group by coalesce(source,'unattributed')),
    campaigns as (select coalesce(campaign,'unattributed') as campaign, count(distinct session_id) as sessions
      from events where event_kind = 'valuation_page_viewed' group by coalesce(campaign,'unattributed')),
    completed as (select session_id, min(created_at) as completed_at from events
      where event_kind='valuation_completed' group by session_id),
    started_after as (select distinct c.session_id from completed c join events e on e.session_id=c.session_id
      where e.event_kind='valuation_listing_started' and e.created_at > c.completed_at),
    completed_count as (select count(*) as n from completed),
    transition_count as (select count(*) as n from started_after)
    select pg_catalog.jsonb_build_object(
      'stages', coalesce((select pg_catalog.jsonb_object_agg(event_kind, sessions) from stages), '{}'::jsonb),
      'sources', coalesce((select pg_catalog.jsonb_object_agg(source, sessions) from sources), '{}'::jsonb),
      'campaigns', coalesce((select pg_catalog.jsonb_object_agg(campaign, sessions) from campaigns), '{}'::jsonb),
      'completed_to_listing_started', (select n from transition_count),
      'completion_to_listing_rate', case when (select n from completed_count)=0 then null
        else pg_catalog.round((select n from transition_count)::numeric * 100 / (select n from completed_count),1) end,
      'current_pipeline', pg_catalog.jsonb_build_object(
        'unique_valuation_users', null,
        'saved_drafts', (select count(*) from public.rocket_sell_listing_drafts),
        'substantive_saved_drafts', (select count(*) from public.rocket_sell_listing_drafts d
          where nullif(pg_catalog.btrim(coalesce(d.draft->>'appName','')), '') is not null
            or nullif(pg_catalog.btrim(coalesce(d.draft->>'appUrl','')), '') is not null
            or nullif(pg_catalog.btrim(coalesce(d.draft->>'description','')), '') is not null),
        'listings_awaiting_verification', null,
        'listings_awaiting_approval', (select count(*) from public.rocket_acquisition_listings
          where status <> 'not_for_sale' and review_status='pending'),
        'published_acquisition_listings', (select count(*) from public.rocket_acquisition_listings
          where status <> 'not_for_sale' and review_status='approved'),
        'rejected_listings', (select count(*) from public.rocket_acquisition_listings where review_status='rejected'),
        'buyer_enquiries', (select count(*) from public.rocket_conversations where type='acquisition'),
        'offers', (select count(*) from public.rocket_deal_offers),
        'completed_acquisitions', (select count(*) from public.rocket_deals where status='completed')
      )));
end;
$$;
