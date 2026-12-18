# Rocket MCP

Public setup page: `https://tryrocket.ai/mcp/setup`.

Current Streamable HTTP endpoint: `https://tryrocket.ai/mcp`. The intended
branded endpoint is `https://mcp.tryrocket.ai/mcp`. Do not advertise the
branded URL until DNS, TLS, public tools and scoped tools pass live checks.

## Capabilities

The four public catalogue tools are `search_apps`, `get_app`,
`browse_categories` and `get_trending_apps`. They read Rocket's existing
public views and do not require a token.

An owner can sign in on the setup page, consent, create a 30-day connection
and copy its one-time token into an MCP client that supports custom Bearer
headers. The five additional tools are `list_my_drafts`, `get_my_draft`,
`create_draft`, `update_draft` and `submit_app`. The last tool validates the
owner's draft and returns a browser review URL. It does not publish. The
owner still clicks **Publish app** in Rocket's existing submission flow.
Ownership verification, sale listings, payments and private metrics are not
available to MCP clients.

Connection tokens contain 32 random bytes. Only their SHA-256 hashes are
stored. Connection issuance requires a live Rocket Auth session; every scoped
request checks revocation, expiry and account status. Drafts are owner scoped,
created with a stable UUID request ID, and updated with a revision check.

## Deployment order

1. Apply `20261217080934_rocket_mcp_submission_connections.sql` to Rocket's
   existing Supabase project.
2. Deploy `rocket-mcp-account` with `verify_jwt = false`. The function checks
   both normal Auth JWTs and scoped connection tokens itself. Its existing
   Supabase URL, anon key and service-role key environment variables suffice.
3. Deploy the frontend with `/mcp/setup`, the updated `/mcp` route and the
   browser submission handoff.
4. Verify four anonymous tools, nine connected tools, draft ownership,
   idempotent creation, stale revision rejection, revocation and browser
   publication using a controlled account. Do not publish a test app publicly.
5. Add `mcp.tryrocket.ai` to Rocket's existing web hosting, configure the DNS
   record requested by that host, wait for TLS, and test
   `https://mcp.tryrocket.ai/mcp`. Then update `ROCKET_MCP_ENDPOINT` in
   `src/lib/mcp/setup.ts` and the public docs. This avoids changing Rocket's
   main Supabase Auth domain or callbacks.

Do not add a paid Supabase custom-domain add-on solely for this endpoint
without an explicit cost decision. The web-hosting domain is sufficient when
it supports the existing `/mcp` route.
