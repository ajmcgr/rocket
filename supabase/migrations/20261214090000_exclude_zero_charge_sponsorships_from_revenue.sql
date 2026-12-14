-- Fully discounted advertising placements have status "paid" for fulfilment,
-- but no Stripe PaymentIntent and no platform revenue. Leave their records and
-- entitlements unchanged; exclude only zero-charge rows from reconciliation.
do $repair$
declare
  definition text;
  old_predicate text := 's.stripe_livemode and s.stripe_payment_status=''paid''';
  new_predicate text := 's.stripe_livemode and s.stripe_payment_status=''paid'' and coalesce(s.paid_amount_cents,0)>0';
begin
  definition := pg_get_functiondef('investor_private.calculate_metrics(timestamptz)'::regprocedure);
  if (length(definition)-length(replace(definition,old_predicate,''))) / length(old_predicate) <> 4 then
    raise exception 'Investor metrics definition changed; inspect before patching';
  end if;
  execute replace(definition,old_predicate,new_predicate);
end;
$repair$;
