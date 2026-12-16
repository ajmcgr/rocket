-- Permit guarded deletion of unclaimed, completed user submissions while retaining
-- their submission job history without a dangling app reference.
create or replace function public.rocket_admin_delete_app(
  p_app_id uuid, p_confirm_name text default null, p_reason text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := (select auth.uid());
  v_app app_graph.apps%rowtype;
  v_ref record;
  v_has_rows boolean;
  v_blockers text[] := '{}'::text[];
  v_source_count bigint;
  v_job_count bigint;
  v_eligible_job_count bigint;
  v_detail_count bigint;
  v_eligible_detail_count bigint;
  v_safe_submission boolean;
begin
  if not public.is_rocket_admin() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;
  if p_app_id is null then raise exception 'App ID is required'; end if;

  -- The final call locks the app, then checks dependencies again in this transaction.
  if p_confirm_name is null then
    select * into v_app from app_graph.apps where id = p_app_id;
  else
    select * into v_app from app_graph.apps where id = p_app_id for update;
  end if;
  if not found then raise exception 'App no longer exists'; end if;

  -- A completed new-app submission is catalogue provenance, not an active
  -- ownership or commercial relationship. Require each detail record to have
  -- a matching completed submission by the same user. Other job states and
  -- pre-existing-app submissions continue to block deletion.
  select count(*), count(*) filter (where status = 'complete'
      and result->>'outcome' = 'new' and result->>'app_id' = p_app_id::text)
    into v_job_count, v_eligible_job_count
    from public.app_jobs where app_id = p_app_id;
  select count(*), count(*) filter (where exists (
      select 1 from public.app_jobs j
      where j.app_id = p_app_id and j.user_id = d.submitted_by
        and j.status = 'complete' and j.result->>'outcome' = 'new'
        and j.result->>'app_id' = p_app_id::text
    )) into v_detail_count, v_eligible_detail_count
    from public.app_submission_details d where d.app_id = p_app_id;
  v_safe_submission := v_app.claim_state = 'unclaimed'
    and v_job_count = v_eligible_job_count
    and v_detail_count = v_eligible_detail_count;

  -- Both foreign keys and unconstrained app_id columns are checked, so future
  -- relationships fail closed. Only catalogue data and derived counts may be
  -- removed; the three append-only history tables are retained as history.
  for v_ref in
    select n.nspname as schema_name, c.relname as table_name,
      att.attname as column_name, pg_catalog.cardinality(con.conkey) as key_columns
      from pg_catalog.pg_constraint con
      join pg_catalog.pg_class c on c.oid = con.conrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_attribute att on att.attrelid = con.conrelid
        and att.attnum = con.conkey[1]
      where con.contype = 'f' and con.confrelid = 'app_graph.apps'::regclass
    union
    select n.nspname, c.relname, att.attname, 1
      from pg_catalog.pg_attribute att
      join pg_catalog.pg_class c on c.oid = att.attrelid
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where att.attname = 'app_id' and att.atttypid = 'pg_catalog.uuid'::regtype
        and c.relkind in ('r','p') and not att.attisdropped
        and n.nspname not in ('pg_catalog','information_schema')
  loop
    if v_ref.schema_name = 'public'
      and v_ref.table_name in ('app_jobs', 'app_submission_details')
      and v_safe_submission and v_ref.key_columns = 1 then
      continue;
    end if;
    if (v_ref.schema_name, v_ref.table_name) in (
      ('app_graph','app_sources'), ('app_graph','app_media'),
      ('app_graph','app_intelligence'), ('app_graph','app_website_health'),
      ('app_graph','app_profile_view_events'),
      ('app_graph','app_identity_events'), ('app_graph','discovery_journey_events'),
      ('investor_private','app_classification_history'),
      ('public','app_profile_view_counts'), ('public','app_save_counts'),
      ('public','public_app_traction'), ('public','public_app_revenue'),
      ('public','public_app_verified_revenue')
    ) then continue; end if;
    if v_ref.key_columns <> 1 then
      v_blockers := pg_catalog.array_append(v_blockers,
        v_ref.schema_name || '.' || v_ref.table_name);
      continue;
    end if;
    execute pg_catalog.format(
      'select exists(select 1 from %I.%I where %I = $1)',
      v_ref.schema_name, v_ref.table_name, v_ref.column_name
    ) into v_has_rows using p_app_id;
    if v_has_rows then
      v_blockers := pg_catalog.array_append(v_blockers,
        v_ref.schema_name || '.' || v_ref.table_name);
    end if;
  end loop;

  select count(*) into v_source_count from app_graph.app_sources where app_id = p_app_id;
  if p_confirm_name is null then
    return pg_catalog.jsonb_build_object(
      'id', v_app.id, 'name', v_app.name, 'slug', v_app.slug,
      'is_public', v_app.is_public, 'source_count', v_source_count,
      'submission_job_count', v_job_count,
      'submission_detail_count', v_detail_count,
      'can_delete', pg_catalog.cardinality(v_blockers) = 0,
      'blocked_by', pg_catalog.to_jsonb(v_blockers)
    );
  end if;

  if p_confirm_name is distinct from v_app.name then
    raise exception 'Type the exact app name to confirm deletion';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_reason, ''))) < 10
    or pg_catalog.length(p_reason) > 1000 then
    raise exception 'Provide a reason of 10 to 1000 characters';
  end if;
  if pg_catalog.cardinality(v_blockers) > 0 then
    raise exception 'App has protected records and cannot be deleted: %',
      pg_catalog.array_to_string(v_blockers, ', ');
  end if;

  -- Preserve source keys as unlinked, withdrawn identities. Launch sync sees
  -- an existing source and does not insert a replacement app; the trigger
  -- prevents that sync from reactivating the deleted source.
  update app_graph.app_sources
    set app_id = null, match_state = 'ambiguous', status = 'withdrawn',
      public_evidence = public_evidence || '{"admin_deleted":true}'::jsonb
    where app_id = p_app_id;
  -- Preserve the completed submission as history, but remove both the FK and
  -- the embedded app ID so the job never points to a deleted profile.
  if v_job_count > 0 then
    update public.app_jobs
      set app_id = null,
        result = (coalesce(result, '{}'::jsonb) - 'app_id')
          || '{"admin_deleted":true}'::jsonb,
        updated_at = pg_catalog.now()
      where app_id = p_app_id;
  end if;
  insert into public.rocket_admin_audit(
    admin_user_id, action, target_type, target_id, context
  ) values (
    v_admin, 'delete_app', 'app', p_app_id::text,
    pg_catalog.jsonb_build_object('name', v_app.name, 'slug', v_app.slug,
      'website_url', v_app.website_url, 'reason', pg_catalog.btrim(p_reason),
      'source_count', v_source_count, 'submission_job_count', v_job_count,
      'submission_detail_count', v_detail_count)
  );
  delete from app_graph.apps where id = p_app_id;
  if not found then raise exception 'App could not be deleted'; end if;
  return pg_catalog.jsonb_build_object('ok', true, 'id', p_app_id, 'name', v_app.name);
end;
$$;

