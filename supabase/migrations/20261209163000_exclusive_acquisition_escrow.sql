-- A seller must not accept or fund two acquisitions of the same app at once.
-- The app/seller lock serializes otherwise independent buyer deal rows.
create function deals_private.guard_exclusive_accepted_acquisition() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_deal public.rocket_deals;
begin
  if new.event <> 'accepted' then return new; end if;
  select * into v_deal from public.rocket_deals where id = new.deal_id;
  if v_deal.id is null then
    raise exception 'Deal not found' using errcode = 'P0002';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_deal.app_id::text || ':' || v_deal.seller_id::text, 71095)
  );
  if exists (
    select 1 from public.rocket_deal_financials f
    join public.rocket_deals d on d.id = f.deal_id
    where d.app_id = v_deal.app_id and d.seller_id = v_deal.seller_id
      and d.id <> v_deal.id
      and f.transaction_status not in ('cancelled', 'refunded')
  ) then
    raise exception 'Another acquisition of this app is already accepted'
      using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function deals_private.guard_exclusive_accepted_acquisition() from public, anon, authenticated;
create trigger rocket_deal_exclusive_accept before insert on public.rocket_deal_events
  for each row execute function deals_private.guard_exclusive_accepted_acquisition();

-- Recheck immediately before a provider transaction can be created. This also
-- protects deals accepted before this migration or through a future code path.
create function deals_private.guard_exclusive_escrow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_deal public.rocket_deals;
begin
  select * into v_deal from public.rocket_deals where id = new.deal_id;
  if v_deal.id is null then
    raise exception 'Deal not found' using errcode = 'P0002';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_deal.app_id::text || ':' || v_deal.seller_id::text, 71095)
  );
  if exists (
    select 1 from public.rocket_deal_escrow e
    join public.rocket_deals d on d.id = e.deal_id
    where d.app_id = v_deal.app_id and d.seller_id = v_deal.seller_id
      and d.id <> v_deal.id
      and e.provider_status not in ('cancelled', 'refunded')
  ) then
    raise exception 'Another acquisition of this app already has escrow'
      using errcode = '23505';
  end if;
  return new;
end $$;
revoke all on function deals_private.guard_exclusive_escrow() from public, anon, authenticated;
create trigger rocket_deal_exclusive_escrow before insert on public.rocket_deal_escrow
  for each row execute function deals_private.guard_exclusive_escrow();

-- A provider-confirmed completed sale must no longer solicit another buyer.
-- Leave ownership transfer to the normal domain-verification process.
create function deals_private.close_acquisition_listing_after_sale() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_deal public.rocket_deals;
begin
  if new.provider_status <> 'completed' or old.provider_status = 'completed' then
    return new;
  end if;
  select * into v_deal from public.rocket_deals where id = new.deal_id;
  update public.rocket_acquisition_listings
    set status = 'not_for_sale', review_status = 'pending',
      asking_price_cents = null, approved_at = null, updated_at = now()
    where app_id = v_deal.app_id and seller_user_id = v_deal.seller_id
      and status <> 'not_for_sale';
  return new;
end $$;
revoke all on function deals_private.close_acquisition_listing_after_sale() from public, anon, authenticated;
create trigger rocket_deal_close_listing_after_sale
  after update of provider_status on public.rocket_deal_escrow
  for each row execute function deals_private.close_acquisition_listing_after_sale();
