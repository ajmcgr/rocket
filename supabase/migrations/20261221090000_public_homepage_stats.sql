-- Publish only aggregate counts already used by Rocket's admin reporting.
-- This function does not expose member identities, visitor hashes or raw events.
create or replace function public.rocket_public_homepage_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'period_days', 30,
    'discoverable_apps', (select count(*) from public.public_discoverable_apps),
    'app_page_views', (select count(*) from app_graph.app_profile_view_events
      where created_at >= now() - interval '30 days'),
    'searches', (select count(*) from app_graph.discovery_search_events
      where created_at >= now() - interval '30 days'),
    'new_apps', (select count(*) from public.public_discoverable_apps
      where discovered_at >= now() - interval '30 days'),
    'new_members', (select count(*) from auth.users
      where deleted_at is null and created_at >= now() - interval '30 days')
  );
$$;

revoke all on function public.rocket_public_homepage_stats() from public, anon, authenticated;
grant execute on function public.rocket_public_homepage_stats() to anon, authenticated;

create index if not exists app_profile_view_events_created_idx
  on app_graph.app_profile_view_events (created_at);

notify pgrst, 'reload schema';
