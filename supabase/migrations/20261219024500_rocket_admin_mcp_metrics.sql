-- Aggregate existing MCP connection and submission records for Rocket admins.
-- This function returns counts only; it never exposes token hashes or draft details.
create or replace function public.rocket_admin_mcp_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.is_rocket_admin() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'mcp_connections_created', (select count(*) from public.rocket_mcp_connections),
    'mcp_connections_active', (select count(*) from public.rocket_mcp_connections
      where revoked_at is null and expires_at > now()),
    'mcp_connections_used', (select count(*) from public.rocket_mcp_connections
      where last_used_at is not null),
    'mcp_connections_used_30d', (select count(*) from public.rocket_mcp_connections
      where last_used_at >= now() - interval '30 days'),
    'mcp_drafts_created', (select count(*) from public.rocket_mcp_drafts),
    'mcp_drafts_published', (select count(*) from public.rocket_mcp_drafts
      where published_app_id is not null)
  );
end;
$function$;

revoke all on function public.rocket_admin_mcp_metrics() from public, anon;
grant execute on function public.rocket_admin_mcp_metrics() to authenticated;
