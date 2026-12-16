-- Admin-only catalogue search and guarded deletion. Keep source identities after
-- deletion so a later catalogue sync cannot silently recreate the same app.
create function app_graph.preserve_admin_deleted_source()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.public_evidence->>'admin_deleted' = 'true' and new.app_id is null then
    new.match_state := 'ambiguous';
    new.status := 'withdrawn';
    new.public_evidence := new.public_evidence || '{"admin_deleted":true}'::jsonb;
  end if;
  return new;
end;
$$;
create trigger preserve_admin_deleted_source
before update on app_graph.app_sources
for each row execute function app_graph.preserve_admin_deleted_source();

create function public.rocket_admin_find_apps(p_query text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_query text := pg_catalog.btrim(coalesce(p_query, ''));
begin
  if not public.is_rocket_admin() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;
  if pg_catalog.length(v_query) < 2 or pg_catalog.length(v_query) > 120 then
    raise exception 'Search must contain 2 to 120 characters';
  end if;
  return (
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x)), '[]'::jsonb)
    from (
      select a.id, a.name, a.slug, a.website_url, a.is_public, a.claim_state,
        (select count(*) from app_graph.app_sources s where s.app_id = a.id) as source_count
      from app_graph.apps a
      where a.id::text = v_query
        or a.name ilike '%' || v_query || '%'
        or a.slug ilike '%' || v_query || '%'
        or a.canonical_host ilike '%' || v_query || '%'
      order by case when pg_catalog.lower(a.name) = pg_catalog.lower(v_query) then 0
        when pg_catalog.lower(a.slug) = pg_catalog.lower(v_query) then 1 else 2 end,
        a.updated_at desc
      limit 30
    ) x
  );
end;
$$;

create function public.rocket_admin_delete_app(
  p_app_id uuid, p_confirm_name text default null, p_reason text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := (select auth.uid());
  v_app app_graph.apps%rowtype;
  v_ref record;
  v_has_rows boolean;
  v_blockers text[] := '{}'::text[];
  v_source_count bigint;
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
  insert into public.rocket_admin_audit(
    admin_user_id, action, target_type, target_id, context
  ) values (
    v_admin, 'delete_app', 'app', p_app_id::text,
    pg_catalog.jsonb_build_object('name', v_app.name, 'slug', v_app.slug,
      'website_url', v_app.website_url, 'reason', pg_catalog.btrim(p_reason),
      'source_count', v_source_count)
  );
  delete from app_graph.apps where id = p_app_id;
  if not found then raise exception 'App could not be deleted'; end if;
  return pg_catalog.jsonb_build_object('ok', true, 'id', p_app_id, 'name', v_app.name);
end;
$$;

revoke all on function public.rocket_admin_find_apps(text) from public, anon;
revoke all on function public.rocket_admin_delete_app(uuid,text,text) from public, anon;
grant execute on function public.rocket_admin_find_apps(text) to authenticated;
grant execute on function public.rocket_admin_delete_app(uuid,text,text) to authenticated;
