-- Keep owner-selected availability separate from imported source metadata.
alter table public.app_owner_presentations
  add column platforms text[]
  check (platforms is null or (
    cardinality(platforms) <= 7
    and platforms <@ array['web','ios','android','macos','windows','linux','hardware']::text[]
    and array_position(platforms, null) is null
  ));

grant select (platforms) on public.app_owner_presentations to anon, authenticated;

-- Existing discovery and app profile views read the effective platforms from public_apps.
create or replace view public.public_apps with (security_invoker = true) as
select a.id, coalesce(p.display_name, a.name) as name, a.tagline,
  coalesce(p.description, a.description) as description,
  a.website_url, a.canonical_host, coalesce(p.logo_url, a.logo_url) as logo_url,
  case when p.category is not null then array[p.category] ||
    array(select unnest(a.categories) except select p.category) else a.categories end as categories,
  a.tags, coalesce(p.platforms, a.platforms) as platforms, a.launched_at, a.discovered_at,
  s.source_url as launch_url, a.claim_state
from app_graph.apps a
left join public.app_owner_presentations p on p.app_id = a.id
left join app_graph.app_sources s on s.app_id = a.id
  and s.source_type = 'launch' and s.status = 'active' and s.match_state = 'attached'
where a.is_public;
