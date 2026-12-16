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
type DeletePreview = Pick<
  AppResult,
  "id" | "name" | "slug" | "is_public" | "source_count"
> & {
  can_delete: boolean;
  blocked_by: string[];
  submission_job_count: number;
  submission_detail_count: number;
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
  const [preview, setPreview] = useState<DeletePreview | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const searchApps = async (event: FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setBusy(true);
    setError("");
    setPreview(null);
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

  const reviewDeletion = async (id: string) => {
    setBusy(true);
    setError("");
    setPreview(null);
    setConfirmation("");
    setReason("");
    try {
      const result = await adminRpc("rocket_admin_delete_app", {
        p_app_id: id,
      });
      if (result.error) throw new Error(result.error.message);
      setPreview(result.data as DeletePreview);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const deleteApp = async (event: FormEvent) => {
    event.preventDefault();
    if (
      !preview?.can_delete ||
      confirmation !== preview.name ||
      reason.trim().length < 10
    )
      return;
    setBusy(true);
    setError("");
    try {
      const result = await adminRpc("rocket_admin_delete_app", {
        p_app_id: preview.id,
        p_confirm_name: confirmation,
        p_reason: reason.trim(),
      });
      if (result.error) throw new Error(result.error.message);
      setResults((current) => current.filter((app) => app.id !== preview.id));
      setPreview(null);
      setConfirmation("");
      setReason("");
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
        Search the full catalogue by name, domain, slug or app ID. Deletion is
        permanent and blocked when ownership, user activity or commercial
        records depend on the app. Completed submissions of unclaimed apps can
        be removed.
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
                disabled={busy}
                onClick={() => void reviewDeletion(app.id)}
              >
                Review deletion
              </button>
            </article>
          ))}
        </div>
      )}
      {preview && (
        <div className="rocket-admin-delete-review">
          <h3>Review deletion: {preview.name}</h3>
          <p className="rocket-admin-muted">
            This removes the app profile and its catalogue data. Its source
            identities remain unlinked so the regular import does not recreate
            it.
          </p>
          {preview.can_delete &&
            (preview.submission_job_count > 0 ||
              preview.submission_detail_count > 0) && (
              <p className="rocket-admin-muted">
                This also removes {preview.submission_detail_count} public
                submission detail record
                {preview.submission_detail_count === 1 ? "" : "s"} and detaches{" "}
                {preview.submission_job_count} completed submission job
                {preview.submission_job_count === 1 ? "" : "s"}. The job history
                remains for auditing.
              </p>
            )}
          {preview.blocked_by.length > 0 && (
            <p className="rocket-admin-warning">
              Deletion blocked by records in: {preview.blocked_by.join(", ")}.
              Resolve those records through their own workflows. Eligible
              unclaimed apps can be hidden from the Recent apps panel.
            </p>
          )}
          {preview.can_delete && (
            <form
              onSubmit={(event) => void deleteApp(event)}
              className="rocket-admin-delete-form"
            >
              <label htmlFor="admin-app-delete-confirm">
                Type <strong>{preview.name}</strong> to confirm
              </label>
              <input
                id="admin-app-delete-confirm"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
              />
              <label htmlFor="admin-app-delete-reason">
                Reason for deletion (at least 10 characters)
              </label>
              <textarea
                id="admin-app-delete-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                minLength={10}
                maxLength={1000}
                rows={3}
              />
              <div className="rocket-admin-actions">
                <button
                  type="submit"
                  className="rocket-admin-danger"
                  disabled={
                    busy ||
                    confirmation !== preview.name ||
                    reason.trim().length < 10
                  }
                >
                  Delete app permanently
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPreview(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
