import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/components/ui/sonner";

type AppResult = {
  id: string;
  name: string;
  slug: string;
  website_url: string;
  is_public: boolean;
  claim_state: string;
  source_count: number;
};
const adminRpc = supabase.rpc.bind(supabase) as unknown as (
  name: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message: string } | null }>;

export default function AdminAppDeletion({
  onDeleted,
}: {
  onDeleted: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AppResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const searchApps = async (event: FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setBusy(true);
    setError("");
    setSearched(false);
    try {
      const result = await adminRpc("rocket_admin_find_apps", {
        p_query: query.trim(),
      });
      if (result.error) throw new Error(result.error.message);
      setResults(
        Array.isArray(result.data) ? (result.data as AppResult[]) : [],
      );
      setSearched(true);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const deleteApp = async (app: AppResult) => {
    setBusy(true);
    setError("");
    try {
      const result = await adminRpc("rocket_admin_delete_app", {
        p_app_id: app.id,
        p_confirm_name: app.name,
        p_reason: "Deleted by admin from the app catalogue",
      });
      if (result.error) throw new Error(result.error.message);
      setResults((current) => current.filter((item) => item.id !== app.id));
      setSearched(false);
      toast.success("App deleted from Rocket.");
      await onDeleted();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rocket-admin-panel">
      <h2>Delete an app</h2>
      <p className="rocket-admin-muted">
        Search by name, domain, slug or app ID, then click Delete. Deletion is
        immediate and permanent. Apps with protected ownership, user or
        commercial records cannot be deleted.
      </p>
      <form
        className="rocket-admin-app-search"
        onSubmit={(event) => void searchApps(event)}
      >
        <label htmlFor="admin-app-delete-search">Find app</label>
        <input
          id="admin-app-delete-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          minLength={2}
          maxLength={120}
          placeholder="App name or domain"
        />
        <button type="submit" disabled={busy || query.trim().length < 2}>
          Search
        </button>
      </form>
      {error && (
        <p role="alert" className="rocket-admin-error">
          {error}
        </p>
      )}
      {searched && !results.length && (
        <p className="rocket-admin-muted">No matching apps found.</p>
      )}
      {!!results.length && (
        <div className="rocket-admin-list">
          {results.map((app) => (
            <article key={app.id}>
              <strong>
                <a
                  href={`/apps/${encodeURIComponent(app.slug || app.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {app.name}
                </a>{" "}
                · {app.is_public ? "Public" : "Hidden"}
              </strong>
              <p>
                {app.website_url} · {app.claim_state} · {app.source_count}{" "}
                sources
              </p>
              <p className="rocket-admin-muted">ID: {app.id}</p>
              <button
                type="button"
                className="rocket-admin-danger"
                aria-label={`Delete ${app.name} permanently`}
                disabled={busy}
                onClick={() => void deleteApp(app)}
              >
                Delete app
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
