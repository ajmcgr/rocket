# Rocket MCP

Public setup page: `https://tryrocket.ai/mcp/setup`.

Current Streamable HTTP endpoint: `https://tryrocket.ai/mcp`. The intended
branded endpoint is `https://mcp.tryrocket.ai/functions/v1/mcp`. Do not advertise the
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
5. Deploy the `mcp` gateway Edge Function with `verify_jwt = false`; the web
   handler checks each scoped credential. Test the gateway at Rocket's existing
   Supabase project URL before connecting a custom domain. The gateway follows
   no upstream redirects, so it never forwards a scoped token elsewhere.
6. If the paid Supabase custom-domain add-on is approved, connect
   `mcp.tryrocket.ai`, configure its required DNS records at Rocket's DNS
   provider, review OAuth callback implications, wait for TLS, and test the
   branded URL. Then update `ROCKET_MCP_ENDPOINT` in `src/lib/mcp/setup.ts`
   and the public docs.

Lovable redirects secondary custom domains to the project's primary domain.
That redirect can remove an Authorization header, so a second Lovable domain
is not suitable for authenticated MCP access. Supabase's custom-domain add-on
has a recurring cost and must not be enabled without a cost decision.

## GitHub Actions deployment

`.github/workflows/deploy-rocket-mcp.yml` deploys only the two Rocket MCP Edge
Functions when their code or Supabase function configuration changes on `main`.
It can also be run manually. It does not deploy the frontend or database
migrations. Add a project-scoped Supabase personal access token as the
`ROCKET_SUPABASE_ACCESS_TOKEN` repository secret before merging the workflow.
The workflow fails clearly if the secret is absent and verifies the public MCP
handshake after deployment. Never use the project's service-role key as this
deployment credential.
