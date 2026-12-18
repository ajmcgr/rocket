-- MCP credentials are separate from Rocket Auth sessions. Only the one-time
-- token's SHA-256 digest is stored; a connection cannot authenticate to other APIs.
create table public.rocket_mcp_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz
);
create index rocket_mcp_connections_user_idx on public.rocket_mcp_connections (user_id, created_at desc);
alter table public.rocket_mcp_connections enable row level security;
revoke all on public.rocket_mcp_connections from public, anon, authenticated;
grant all on public.rocket_mcp_connections to service_role;

-- Browser review reads only the owner's prepared drafts. Writes go through the
-- scoped MCP function, which checks revisions and never publishes directly.
create table public.rocket_mcp_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  website_url text not null check (char_length(website_url) between 8 and 2048),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  revision integer not null default 1 check (revision > 0),
  status text not null default 'draft' check (status in ('draft', 'ready_for_browser_review', 'published')),
  published_app_id uuid references app_graph.apps(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, request_id)
);
create index rocket_mcp_drafts_user_idx on public.rocket_mcp_drafts (user_id, updated_at desc);
alter table public.rocket_mcp_drafts enable row level security;
revoke all on public.rocket_mcp_drafts from public, anon, authenticated;
grant select on public.rocket_mcp_drafts to authenticated;
grant all on public.rocket_mcp_drafts to service_role;
create policy "Read own MCP submission drafts" on public.rocket_mcp_drafts
  for select to authenticated using (user_id = (select auth.uid()));

-- A still-valid JWT alone is insufficient to mint a scoped connection after
-- sign-out. This service-only lookup checks its live Auth session row.
create function public.rocket_mcp_session_active(p_session_id uuid, p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = p_session_id and s.user_id = p_user_id
      and (s.not_after is null or s.not_after > now())
  );
$$;
revoke all on function public.rocket_mcp_session_active(uuid, uuid) from public, anon, authenticated;
grant execute on function public.rocket_mcp_session_active(uuid, uuid) to service_role;
