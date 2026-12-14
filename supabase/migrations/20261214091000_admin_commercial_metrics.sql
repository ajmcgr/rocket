-- Operational commercial reporting. Counts are based on authoritative records;
-- financial totals fail closed while revenue reconciliation is incomplete.
create function public.rocket_admin_commercial_metrics() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  as_of timestamptz := now();
  days integer;
  start_at timestamptz;
  end_at timestamptz;
  window_name text;
  period_values jsonb;
  period_pair jsonb;
  result jsonb := '{}'::jsonb;
  reconciled boolean;
  i integer;
begin
  if auth.uid() is null or not public.is_rocket_admin() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;
  select coalesce((select status='COMPLETE' and completed_at>as_of-interval '36 hours'
    from investor_private.revenue_sync_runs order by completed_at desc limit 1),false)
    and not exists (
      select 1 from public.rocket_sponsorships s
      where s.stripe_livemode and s.stripe_payment_status='paid' and s.paid_amount_cents>0
        and not exists (select 1 from investor_private.rocket_revenue_receipts r
          where r.source_record_id=s.id::text and r.source in ('FEATURED_APP','CATEGORY_SPONSOR')))
    and not exists (
      select 1 from investor_private.marketplace_payments p
      where p.livemode and p.application_fee_cents>0
        and not exists (select 1 from investor_private.rocket_revenue_receipts r
          where r.source='MARKETPLACE_FEE' and r.source_record_id=p.id::text))
    into reconciled;

  foreach days in array array[7,30,90] loop
    period_pair := '{}'::jsonb;
    for i in 0..1 loop
      end_at := as_of - make_interval(days => days*i);
      start_at := end_at - make_interval(days => days);
      select jsonb_build_object(
        'checkout_starts',
          (select count(*) from public.stripe_checkout_attempts where created_at>=start_at and created_at<end_at)
          + (select count(*) from public.connect_checkout_attempts where created_at>=start_at and created_at<end_at)
          + (select count(*) from public.rocket_sponsorships where stripe_checkout_session_id is not null and created_at>=start_at and created_at<end_at),
        'completed_payments', case when reconciled then
          (select count(*) from investor_private.rocket_revenue_receipts where source<>'MARKETPLACE_FEE' and currency='usd' and paid_at>=start_at and paid_at<end_at)
          + (select count(*) from investor_private.marketplace_payments where livemode and currency='usd' and paid_at>=start_at and paid_at<end_at)
          else null end,
        'paying_customers', case when reconciled then
          (select count(distinct user_id) from (
            select s.purchaser_user_id as user_id from investor_private.rocket_revenue_receipts r
              join public.rocket_sponsorships s on s.id::text=r.source_record_id
              where r.source in ('FEATURED_APP','CATEGORY_SPONSOR') and r.currency='usd'
                and r.paid_at>=start_at and r.paid_at<end_at
            union all
            select m.user_id from investor_private.rocket_revenue_receipts r
              join public.rocket_developer_memberships m on m.stripe_subscription_id=r.source_record_id
              where r.source='DEVELOPER' and r.currency='usd' and r.paid_at>=start_at and r.paid_at<end_at
            union all
            select p.buyer_user_id from investor_private.marketplace_payments p
              where p.livemode and p.currency='usd' and p.paid_at>=start_at and p.paid_at<end_at
          ) payers where user_id is not null) else null end,
        'platform_revenue_cents', case when reconciled then
          (select coalesce(sum(amount_cents-processing_cost_cents),0) from investor_private.rocket_revenue_receipts
            where currency='usd' and paid_at>=start_at and paid_at<end_at)
          + (select coalesce(sum(fee_collected_minor-fee_refunded_minor),0) from public.rocket_deal_financials
            where currency='USD' and fee_status='collected' and closed_at>=start_at and closed_at<end_at)
          else null end,
        'pro_revenue_cents', case when reconciled then
          (select coalesce(sum(amount_cents-processing_cost_cents),0) from investor_private.rocket_revenue_receipts
            where source='DEVELOPER' and currency='usd' and paid_at>=start_at and paid_at<end_at) else null end,
        'advertising_revenue_cents', case when reconciled then
          (select coalesce(sum(amount_cents-processing_cost_cents),0) from investor_private.rocket_revenue_receipts
            where source in ('FEATURED_APP','CATEGORY_SPONSOR') and currency='usd' and paid_at>=start_at and paid_at<end_at) else null end,
        'buy_with_rocket_fees_cents', case when reconciled then
          (select coalesce(sum(amount_cents-processing_cost_cents),0) from investor_private.rocket_revenue_receipts
            where source='MARKETPLACE_FEE' and currency='usd' and paid_at>=start_at and paid_at<end_at) else null end,
        'acquisition_commissions_cents',
          (select coalesce(sum(fee_collected_minor-fee_refunded_minor),0) from public.rocket_deal_financials
            where currency='USD' and fee_status='collected' and closed_at>=start_at and closed_at<end_at),
        'platform_commissions_cents', case when reconciled then
          (select coalesce(sum(amount_cents-processing_cost_cents),0) from investor_private.rocket_revenue_receipts
            where source='MARKETPLACE_FEE' and currency='usd' and paid_at>=start_at and paid_at<end_at)
          + (select coalesce(sum(fee_collected_minor-fee_refunded_minor),0) from public.rocket_deal_financials
            where currency='USD' and fee_status='collected' and closed_at>=start_at and closed_at<end_at)
          else null end,
        'valuation_visits', (select count(distinct session_id) from app_graph.valuation_funnel_events
          where event_kind='valuation_page_viewed' and created_at>=start_at and created_at<end_at),
        'valuation_completions', (select count(distinct session_id) from app_graph.valuation_funnel_events
          where event_kind='valuation_completed' and created_at>=start_at and created_at<end_at),
        'sale_form_starts', (select count(distinct session_id) from app_graph.valuation_funnel_events
          where event_kind='valuation_listing_started' and created_at>=start_at and created_at<end_at),
        'sale_form_completions', (select count(distinct session_id) from app_graph.valuation_funnel_events
          where event_kind='valuation_listing_completed' and created_at>=start_at and created_at<end_at),
        'valuation_to_listing_sessions', (select count(distinct session_id) from app_graph.valuation_funnel_events
          where event_kind='valuation_listing_published' and created_at>=start_at and created_at<end_at
            and session_id in (select session_id from app_graph.valuation_funnel_events
              where event_kind='valuation_completed' and created_at>=start_at and created_at<end_at)),
        'published_sale_listings', (select count(*) from public.rocket_acquisition_listings
          where approved_at>=start_at and approved_at<end_at),
        'buyer_enquiries', (select count(*) from public.rocket_conversations
          where type='acquisition' and created_at>=start_at and created_at<end_at),
        'offers_submitted', (select count(*) from public.rocket_deal_offers
          where created_at>=start_at and created_at<end_at),
        'completed_acquisitions', (select count(*) from public.rocket_deal_financials
          where transaction_status='completed' and closed_at>=start_at and closed_at<end_at),
        'acquisition_gmv_cents', (select coalesce(sum(acquisition_price_minor),0) from public.rocket_deal_financials
          where transaction_status='completed' and currency='USD' and closed_at>=start_at and closed_at<end_at),
        'marketplace_gmv_cents',
          (select coalesce(sum(acquisition_price_minor),0) from public.rocket_deal_financials
            where transaction_status='completed' and currency='USD' and closed_at>=start_at and closed_at<end_at)
          + (select coalesce(sum(amount_cents),0) from investor_private.marketplace_payments
            where livemode and origin='ROCKET_MARKETPLACE' and currency='usd' and paid_at>=start_at and paid_at<end_at),
        'buy_with_rocket_gmv_cents', (select coalesce(sum(amount_cents),0) from investor_private.marketplace_payments
          where livemode and origin='ROCKET_MARKETPLACE' and currency='usd' and paid_at>=start_at and paid_at<end_at),
        'buy_with_rocket_transactions', (select count(*) from investor_private.marketplace_payments
          where livemode and origin='ROCKET_MARKETPLACE' and paid_at>=start_at and paid_at<end_at),
        'traffic_connections_synced', (select count(distinct id) from public.app_data_connections
          where status='active' and last_successful_sync>=start_at and last_successful_sync<end_at),
        'revenue_connections_synced', (select count(distinct id) from public.app_revenue_connections
          where status='active' and last_successful_sync>=start_at and last_successful_sync<end_at)
          + (select count(distinct id) from public.app_verified_revenue_connections
            where status='active' and last_successful_sync>=start_at and last_successful_sync<end_at)
      ) into period_values;
      period_pair := period_pair || jsonb_build_object(case when i=0 then 'current' else 'previous' end,period_values);
    end loop;
    window_name := days::text || 'd';
    result := result || jsonb_build_object(window_name,period_pair);
  end loop;
  return jsonb_build_object(
    'as_of',as_of,'windows',result,'revenue_reconciled',reconciled,
    'current_claimed_apps',(select count(distinct app_id) from public.app_owners where revoked_at is null),
    'current_claiming_founders',(select count(distinct user_id) from public.app_owners where revoked_at is null),
    'current_active_sale_listings',(select count(*) from public.public_rocket_acquisition_listings),
    'current_activated_developers',(public.rocket_admin_growth('all')->>'activated_developers')::integer,
    'current_pro_members',(select count(distinct user_id) from public.rocket_developer_memberships where status in ('active','trialing')),
    'mrr_cents',null,'sale_listing_cta_clicks',null,
    'checkout_conversion_rate',null,
    'limitations','Financial revenue is unavailable unless the latest reconciliation succeeds. USD only; refund and dispute reconciliation remains partial. Completed payments exclude Create billing. Paying customers counts identified Rocket accounts with a reconciled charge; anonymous ad buyers are excluded. MRR, checkout cohort conversion, and listing CTA clicks lack reliable historical data. Buy with Rocket origin is incomplete for earlier payments. Sync counts are connections with a successful sync in the window, not newly verified founders.');
end;
$$;
revoke all on function public.rocket_admin_commercial_metrics() from public,anon;
grant execute on function public.rocket_admin_commercial_metrics() to authenticated;
