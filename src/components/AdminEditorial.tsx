import { useCallback, useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";

type Selection = {
  placement: string;
  enabled: boolean;
  pinned_app_id: string | null;
  app_id: string | null;
  name: string | null;
  slug: string | null;
  selected_at: string | null;
};
type Exclusion = { app_id: string; reason: string };
type Preview = { selections: Selection[]; exclusions: Exclusion[] };
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;
const title = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());

export default function AdminEditorial() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [appId, setAppId] = useState("");
  const load = useCallback(async () => {
    const result = await rpc("rocket_admin_editorial_preview");
    if (result.error) throw new Error(result.error.message);
    setPreview(result.data as Preview);
  }, []);
  useEffect(() => {
    void load().catch((cause) => setError(String(cause)));
  }, [load]);
  async function act(action: string, placement?: string, targetId?: string) {
    setBusy(true);
    setError("");
    try {
      const result = await rpc("rocket_admin_editorial_control", {
        p_action: action,
        p_placement: placement || null,
        p_app_id: targetId || null,
        p_reason: "Admin editorial control",
      });
      if (result.error) throw new Error(result.error.message);
      await load();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-950"
      aria-labelledby="admin-editorial-title"
    >
      <h2 id="admin-editorial-title" className="text-xl font-bold">
        Automated editorial
      </h2>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
        Daily selections refresh at 00:10 UTC. Controls are optional and refresh
        today’s preview immediately. Sponsored slots remain managed in Featured
        App advertising.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {!preview && !error && <p className="mt-4">Loading preview…</p>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {preview?.selections.map((row) => (
          <article
            key={row.placement}
            className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-700"
          >
            <h3 className="font-semibold">
              {title(row.placement)}{" "}
              <span className="text-xs font-normal text-neutral-500">
                {row.enabled ? "Enabled" : "Disabled"}
              </span>
            </h3>
            <p className="mt-2 text-sm">
              {row.app_id ? (
                <Link
                  to={`/apps/${row.slug || row.app_id}`}
                  className="text-sky-700 hover:underline dark:text-sky-300"
                >
                  {row.name || row.app_id}
                </Link>
              ) : (
                "No eligible app today"
              )}
            </p>
            {row.pinned_app_id && (
              <p className="mt-1 text-xs text-neutral-500">
                Pinned: {row.pinned_app_id}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void act(row.enabled ? "disable" : "enable", row.placement)
                }
                className="rounded-lg border px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                {row.enabled ? "Disable" : "Enable"}
              </button>
              <button
                type="button"
                disabled={busy || !appId.trim()}
                onClick={() => void act("pin", row.placement, appId.trim())}
                className="rounded-lg border px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                Pin app ID
              </button>
              {row.pinned_app_id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act("unpin", row.placement)}
                  className="rounded-lg border px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Unpin
                </button>
              )}
              {row.app_id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act("exclude", undefined, row.app_id!)}
                  className="rounded-lg border px-3 py-2 text-sm hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  Exclude app
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <label
        className="mt-4 block text-sm font-medium"
        htmlFor="editorial-app-id"
      >
        App ID for pinning or exclusion
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="editorial-app-id"
          value={appId}
          onChange={(event) => setAppId(event.target.value)}
          placeholder="App UUID"
          className="min-w-0 flex-1 rounded-lg border bg-transparent px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || !appId.trim()}
          onClick={() => void act("exclude", undefined, appId.trim())}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          Exclude
        </button>
      </div>
      {Boolean(preview?.exclusions.length) && (
        <div className="mt-4">
          <h3 className="text-sm font-semibold">Excluded apps</h3>
          <ul className="mt-2 space-y-2">
            {preview?.exclusions.map((row) => (
              <li
                key={row.app_id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <code>{row.app_id}</code>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act("include", undefined, row.app_id)}
                  className="rounded-lg border px-3 py-1"
                >
                  Include
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
