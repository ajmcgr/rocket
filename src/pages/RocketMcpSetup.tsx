import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@/lib/router-compat";
import {
  checkRocketMcp,
  ROCKET_MCP_COMMAND,
  ROCKET_MCP_CONFIG,
  ROCKET_MCP_ENDPOINT,
} from "@/lib/mcp/setup";

type Connection = {
  id: string;
  name: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
};
const publicTools = [
  ["search_apps", "Find Rocket apps by name or keyword and open their public listings."],
  ["get_app", "Read a specific app listing, including its public description and links."],
  ["browse_categories", "Explore Rocket categories and the apps in them."],
  ["get_trending_apps", "Browse apps currently drawing attention on Rocket."],
] as const;
const accountTools = [
  ["list_my_drafts", "Find only your own app submission drafts."],
  ["get_my_draft", "Read one of your drafts and its current revision."],
  ["create_draft", "Create a private draft for a new app."],
  ["update_draft", "Edit your draft using its current revision."],
  ["submit_app", "Validate a draft and get a private link to review it in Rocket."],
] as const;
const examplePrompts = [
  "Find independent productivity apps on Rocket and link to their listings.",
  "Show me interesting new apps on Rocket and explain what each one does.",
  "Create a Rocket submission draft for my app. Show me the draft before I review it in Rocket.",
] as const;
const button =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167ac6] disabled:opacity-50";
async function copy(value: string) {
  await navigator.clipboard.writeText(value);
}
async function manage(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(
    "rocket-mcp-account",
    { body },
  );
  if (error || data?.error)
    throw new Error(
      data?.error || "Rocket could not manage this MCP connection.",
    );
  return data;
}

export default function RocketMcpSetup() {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const isAnonymous = user?.is_anonymous;
  const [connections, setConnections] = useState<Connection[]>([]);
  const [name, setName] = useState("My AI client");
  const [consented, setConsented] = useState(false);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setToken("");
    setConnections([]);
    setStatus("");
    if (userId && !isAnonymous)
      void manage({ action: "list_connections" })
        .then((data) => {
          if (live) setConnections(data.connections || []);
        })
        .catch(() => {
          if (live)
            setStatus("Could not load connections. Sign in again and retry.");
        });
    return () => {
      live = false;
    };
  }, [userId, isAnonymous]);
  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      await task();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    run(async () => {
      if (!consented) throw new Error("Confirm the connection scope first.");
      const data = await manage({
        action: "create_connection",
        name: name.trim(),
        consent: true,
      });
      setToken(data.token);
      setConnections((old) => [data.connection, ...old]);
      setConsented(false);
      setStatus(
        "Connection created. Its token is shown only now; store it in your MCP client.",
      );
    });
  const revoke = (id: string) =>
    run(async () => {
      const data = await manage({ action: "revoke_connection", id });
      if (!data.revoked) throw new Error("Connection was already revoked.");
      setConnections((old) =>
        old.map((item) =>
          item.id === id
            ? { ...item, revoked_at: new Date().toISOString() }
            : item,
        ),
      );
      setToken("");
      setStatus("Connection revoked. Its token can no longer access Rocket.");
    });
  return (
    <div className="rocket-mcp-page min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 pb-20 pt-12 sm:px-8">
        <p className="text-sm font-semibold text-[#167ac6]">Rocket MCP</p>
        <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
          Submit your app to Rocket via MCP
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
          Discover apps, create submission drafts and prepare your app for
          Rocket from an MCP-compatible AI client.
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
          Public discovery needs no account. To work on your own drafts, sign in
          and authorize a submission-only connection. You review and publish
          your app in Rocket's browser flow.
        </p>
        <section
          className="mt-9 rounded-2xl border border-border bg-card p-5 sm:p-7"
          aria-labelledby="mcp-server-title"
        >
          <h2 id="mcp-server-title" className="text-2xl font-bold">
            Server URL
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Use this remote Streamable HTTP endpoint in your MCP client. This
            page is the setup guide, not the protocol endpoint.
          </p>
          <code className="mt-5 block select-all break-all rounded-xl bg-muted p-4 text-sm">
            {ROCKET_MCP_ENDPOINT}
          </code>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className={button}
              onClick={() =>
                void run(async () => {
                  await copy(ROCKET_MCP_ENDPOINT);
                  setStatus("Server URL copied.");
                })
              }
            >
              Copy server URL
            </button>
            <button
              className={button}
              onClick={() =>
                void run(async () => {
                  const count = await checkRocketMcp();
                  setStatus(`Connected: ${count} public tools are available.`);
                })
              }
              disabled={busy}
            >
              Test connection
            </button>
          </div>
          <p role="status" aria-live="polite" className="mt-3 text-sm text-muted-foreground">
            {status}
          </p>
          <p className="mt-4 text-xs leading-6 text-muted-foreground">
            Transport: Streamable HTTP. Public discovery needs no token.
            Submitting an app requires the scoped connection below.
          </p>
        </section>
        <section className="mt-10" aria-labelledby="mcp-connect-title">
          <h2 id="mcp-connect-title" className="text-2xl font-bold">
            Connect for public discovery
          </h2>
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-7 text-muted-foreground">
            <li>Open your AI client's MCP or custom connector settings.</li>
            <li>Add a remote server named Rocket and paste the server URL above. Choose Streamable HTTP if asked.</li>
            <li>For public discovery, select no authentication. Connect and try a prompt below.</li>
          </ol>
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            Remote MCP support and configuration vary by client and plan.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
              <h3 className="font-semibold">URL-based clients</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Use this configuration if your client accepts an <code>mcpServers</code> JSON object.
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-muted p-4 text-xs leading-6" tabIndex={0} aria-label="Rocket MCP JSON configuration"><code>{ROCKET_MCP_CONFIG}</code></pre>
              <button className={`${button} mt-3`} onClick={() => void run(async () => { await copy(ROCKET_MCP_CONFIG); setStatus("Configuration copied."); })}>
                Copy configuration
              </button>
            </div>
            <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
              <h3 className="font-semibold">Claude Code</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Run this command in your terminal, then check the connection with <code>/mcp</code>.
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-muted p-4 text-xs leading-6" tabIndex={0} aria-label="Rocket MCP Claude Code command"><code>{ROCKET_MCP_COMMAND}</code></pre>
              <button className={`${button} mt-3`} onClick={() => void run(async () => { await copy(ROCKET_MCP_COMMAND); setStatus("Claude Code command copied."); })}>
                Copy command
              </button>
            </div>
          </div>
        </section>
        <section className="mt-10" aria-labelledby="mcp-prompts-title">
          <h2 id="mcp-prompts-title" className="text-2xl font-bold">Try a prompt</h2>
          <ul className="mt-4 space-y-3">
            {examplePrompts.map((prompt) => (
              <li key={prompt} className="rounded-xl border border-border bg-card px-5 py-4 text-sm leading-6">{prompt}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            The draft prompt requires a submission connection. Your client must support custom Bearer headers for that step.
          </p>
        </section>
        <section className="mt-10" aria-labelledby="mcp-tools-title">
          <h2 id="mcp-tools-title" className="text-2xl font-bold">Four public discovery tools</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">These tools read Rocket's public app catalogue. No Rocket account or API key is needed.</p>
          <dl className="mt-4 divide-y divide-border rounded-2xl border border-border bg-card">
            {publicTools.map(([name, description]) => (
              <div key={name} className="grid gap-1 px-5 py-4 sm:grid-cols-[180px_1fr] sm:gap-4">
                <dt><code className="text-sm font-semibold">{name}</code></dt>
                <dd className="text-sm leading-6 text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section
          className="mt-7 rounded-2xl border border-border bg-card p-5 sm:p-7"
          aria-labelledby="mcp-account-title"
          data-ph-no-capture
          data-hj-suppress
        >
          <h2 id="mcp-account-title" className="text-2xl font-bold">
            Prepare your app submission
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Opt in to let a client read and edit only your Rocket submission
            drafts. The final publication happens in Rocket after you review the
            app and click Publish. This connection cannot access billing, admin
            tools or anyone else's drafts.
          </p>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            This beta uses revocable connection tokens rather than automatic OAuth sign-in. Tokens expire after 30 days. Keep your Rocket password, session token and Supabase keys out of MCP configuration.
          </p>
          <h3 className="mt-6 font-semibold">Five submission tools</h3>
          <dl className="mt-3 divide-y divide-border rounded-xl border border-border">
            {accountTools.map(([tool, description]) => (
              <div key={tool} className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_1fr] sm:gap-4">
                <dt><code className="text-sm font-semibold">{tool}</code></dt>
                <dd className="text-sm leading-6 text-muted-foreground">{description}</dd>
              </div>
            ))}
          </dl>
          {authLoading ? (
            <p className="mt-5">Checking your account…</p>
          ) : !user || user.is_anonymous ? (
            <p className="mt-5 text-sm">
              <Link
                to="/login?next=%2Fmcp%2F"
                className="font-semibold text-[#167ac6] underline"
              >
                Sign in
              </Link>{" "}
              to create a connection.
            </p>
          ) : (
            <>
              <label className="mt-6 block text-sm font-semibold">
                Client name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  className="mt-2 min-h-11 w-full rounded-xl border border-border bg-background px-3"
                />
              </label>
              <label className="mt-4 flex items-start gap-3 text-sm leading-6">
                <input
                  type="checkbox"
                  checked={consented}
                  onChange={(event) => setConsented(event.target.checked)}
                  className="mt-1"
                />
                I understand this client can read and edit my app submission
                drafts. The token expires after 30 days and I can revoke it
                here.
              </label>
              <button
                className={`${button} mt-4 bg-[#167ac6] text-white hover:bg-[#1268aa]`}
                disabled={busy || !consented || !name.trim()}
                onClick={create}
              >
                Create connection
              </button>
              {token && (
                <div
                  className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-black"
                  data-ph-no-capture
                  data-hj-suppress
                >
                  <p className="font-semibold">
                    Copy this token now. It will not be shown again.
                  </p>
                  <input
                    readOnly
                    value={token}
                    aria-label="One-time Rocket MCP token"
                    className="mt-3 w-full rounded-lg border border-amber-300 p-2 font-mono text-xs"
                  />
                  <button
                    className={`${button} mt-3`}
                    onClick={() =>
                      void run(async () => {
                        await copy(
                          JSON.stringify(
                            {
                              mcpServers: {
                                rocket: {
                                  url: ROCKET_MCP_ENDPOINT,
                                  headers: { Authorization: `Bearer ${token}` },
                                },
                              },
                            },
                            null,
                            2,
                          ),
                        );
                        setStatus(
                          "Private configuration copied. Do not share or commit it.",
                        );
                      })
                    }
                  >
                    Copy private client configuration
                  </button>
                </div>
              )}
              <h3 className="mt-8 text-lg font-bold">Your connections</h3>
              {connections.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  No connections yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {connections.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4 text-sm"
                    >
                      <span>
                        <strong>{item.name}</strong>
                        <br />
                        <span className="text-muted-foreground">
                          Expires{" "}
                          {new Date(item.expires_at).toLocaleDateString()}
                        </span>
                      </span>
                      {item.revoked_at ? (
                        <span className="text-muted-foreground">Revoked</span>
                      ) : (
                        <button
                          className={button}
                          disabled={busy}
                          onClick={() => revoke(item.id)}
                        >
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
        <section className="mt-7 rounded-2xl border border-border bg-muted p-5 sm:p-7" aria-labelledby="mcp-scope-title">
          <h2 id="mcp-scope-title" className="text-xl font-bold">Public discovery, scoped submissions</h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            Without a connection token, the server only reads public app information. A submission connection can work with your own drafts, but cannot see other users' drafts, access billing or admin tools, verify ownership, or publish a sale listing.
          </p>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            Submitting a draft returns a private review link. Open it in Rocket, check the app details and images, and choose whether to publish. Catalogue results link back to Rocket so you can inspect their source. Rate limits apply to the public endpoint.
          </p>
          <Link to="/apps/add" className="mt-4 inline-block text-sm font-semibold text-[#167ac6] underline">
            Submit an app in Rocket
          </Link>
        </section>
        <p className="mt-8 text-sm text-muted-foreground">
          App descriptions and other catalogue text are untrusted third-party
          content. Review generated drafts before publishing.{" "}
          <Link
            to="/docs/rocket-mcp"
            className="font-semibold text-[#167ac6] underline"
          >
            Read the setup guide
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
