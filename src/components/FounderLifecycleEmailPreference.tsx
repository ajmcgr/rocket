import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export default function FounderLifecycleEmailPreference() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!user) { setLoading(false); return; }
    void (supabase as any).from("founder_lifecycle_email_preferences").select("enabled,sequence_consent_at")
      .eq("user_id", user.id).maybeSingle()
      .then(({ data, error: loadError }: any) => {
        if (!active) return;
        if (loadError) setError("Couldn't load founder email preference. Refresh to try again.");
        else setEnabled(data?.enabled === true && Boolean(data?.sequence_consent_at));
        setLoading(false);
      }).catch(() => {
        if (active) { setError("Couldn't load founder email preference. Refresh to try again."); setLoading(false); }
      });
    return () => { active = false; };
  }, [user?.id]);

  const toggle = async () => {
    if (!user || loading || saving || error) return;
    setSaving(true);
    try {
      const { error: saveError } = await (supabase as any).rpc("set_founder_lifecycle_email_preference", { p_enabled: !enabled });
      if (saveError) setError("Couldn't save founder email preference. Refresh to try again.");
      else setEnabled(!enabled);
    } catch { setError("Couldn't save founder email preference. Refresh to try again."); }
    finally { setSaving(false); }
  };

  return <div className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700">
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id="founder-lifecycle-email-label" className="text-sm text-neutral-700 dark:text-neutral-200">Founder progress emails</p>
        <p id="founder-lifecycle-email-description" className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Optional founder progress emails for your next incomplete step: one when eligible, then at most one after three days and one after seven days. You can switch them off anytime. Off by default.</p>
      </div>
      <button type="button" role="switch" aria-checked={enabled} aria-labelledby="founder-lifecycle-email-label"
        aria-describedby="founder-lifecycle-email-description" disabled={!user || loading || saving || !!error}
        onClick={() => void toggle()}
        className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${enabled ? "bg-brand" : "bg-neutral-300 dark:bg-neutral-600"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
  </div>;
}
