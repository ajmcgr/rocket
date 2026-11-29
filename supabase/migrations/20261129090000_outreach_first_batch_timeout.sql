-- Keep the admin preview's recipient deduplication while avoiding a nested
-- queue/send-attempt join for every eligible recipient. New attempts have an
-- indexed normalized email; the fallback preserves the two legacy null rows.
create or replace function public.rocket_admin_outreach_first_batch()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if not public.is_rocket_admin() and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Admin access denied' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_result from (
    select distinct on (lower(btrim(q.recipient_email)))
      q.id,q.app_id,a.name as app_name,q.recipient_email,q.launch_product_id
    from public.rocket_outreach_queue q
    join app_graph.apps a on a.id=q.app_id and a.is_public=true
    join public.rocket_outreach_recipient_reviews r
      on r.email=lower(btrim(q.recipient_email)) and r.status='eligible'
    where q.status='eligible' and q.sent_at is null
      and not exists(select 1 from public.rocket_outreach_suppressions s where s.email=r.email)
      and not exists(select 1 from public.rocket_outreach_send_attempts t
        where t.recipient_email_normalized=r.email)
      and not exists(select 1 from public.rocket_outreach_send_attempts t
        join public.rocket_outreach_queue previous on previous.id=t.queue_id
        where t.recipient_email_normalized is null
          and lower(btrim(previous.recipient_email))=r.email)
      and not exists(select 1 from public.app_owners o
        where o.app_id=q.app_id and o.revoked_at is null)
      and exists(select 1 from app_graph.app_sources s
        where s.app_id=q.app_id and s.external_id=q.launch_product_id
          and s.source_type='launch' and s.status='active' and s.match_state='attached')
    order by lower(btrim(q.recipient_email)),q.created_at,q.id
    limit 100
  ) x;
  return v_result;
end;
$$;
revoke all on function public.rocket_admin_outreach_first_batch() from public,anon;
grant execute on function public.rocket_admin_outreach_first_batch() to authenticated,service_role;
