import { useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Link } from "@/lib/router-compat";
import {
  checkRocketMcp,
  ROCKET_MCP_ACCOUNT_TOOLS,
  ROCKET_MCP_COMMAND,
  ROCKET_MCP_CONFIG,
  ROCKET_MCP_ENDPOINT,
  ROCKET_MCP_PUBLIC_TOOLS,
} from "@/lib/mcp/setup";

type Connection = {
  id: string;
  name: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
};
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
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 pb-20 pt-12 sm:px-8">
        <p className="text-sm font-semibold text-[#167ac6]">Rocket MCP</p>
        <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
          Rocket in your AI workspace.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted-foreground">
          Find independent apps, browse categories and prepare your own app
          submission in an MCP-compatible client.
        </p>
        <section
          className="mt-9 rounded-2xl border border-border bg-card p-5 sm:p-7"
          aria-labelledby="mcp-server-title"
        >
          <h2 id="mcp-server-title" className="text-2xl font-bold">
            Public discovery
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            No Rocket account or API key is needed. The public tools only return
            catalogue information.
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
          <p role="status" className="mt-3 text-sm text-muted-foreground">
            {status}
          </p>
          <p className="mt-5 text-sm font-semibold">Claude Code</p>
          <code className="mt-2 block select-all break-all rounded-xl bg-muted p-4 text-xs">
            {ROCKET_MCP_COMMAND}
          </code>
          <p className="mt-5 text-sm font-semibold">Other remote MCP clients</p>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-muted p-4 text-xs">
            {ROCKET_MCP_CONFIG}
          </pre>
          <ul className="mt-5 grid gap-2 text-sm sm:grid-cols-2">
            {ROCKET_MCP_PUBLIC_TOOLS.map((tool) => (
              <li
                key={tool}
                className="rounded-lg border border-border px-3 py-2"
              >
                <code>{tool}</code>
              </li>
            ))}
          </ul>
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
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {ROCKET_MCP_ACCOUNT_TOOLS.map((tool) => (
              <li
                key={tool}
                className="rounded-lg border border-border px-3 py-2"
              >
                <code>{tool}</code>
              </li>
            ))}
          </ul>
          {authLoading ? (
            <p className="mt-5">Checking your account…</p>
          ) : !user || user.is_anonymous ? (
            <p className="mt-5 text-sm">
              <Link
                to="/login"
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
      <SiteFooter />
    </div>
  );
}
