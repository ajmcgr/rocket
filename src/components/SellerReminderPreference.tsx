import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as any;

export default function SellerReminderPreference() {
  const { user } = useAuth();
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (!user) { setLoading(false); return; }
    void db.from("seller_reminder_preferences").select("enabled").eq("user_id", user.id).maybeSingle()
      .then(({ data, error: loadError }: any) => {
        if (!active) return;
        if (loadError) setError("Couldn't load seller email preference. Refresh to try again.");
        else setEnabled(data?.enabled ?? true);
        setLoading(false);
      }).catch(() => {
        if (active) { setError("Couldn't load seller email preference. Refresh to try again."); setLoading(false); }
      });
    return () => { active = false; };
  }, [user?.id]);
  const toggle = async () => {
    if (!user || loading || saving || error) return;
    setSaving(true);
    const next = !enabled;
    try {
      const { error: saveError } = await db.from("seller_reminder_preferences")
        .upsert({ user_id: user.id, enabled: next }, { onConflict: "user_id" });
      if (saveError) setError("Couldn't save seller email preference. Refresh to try again.");
      else setEnabled(next);
    } catch { setError("Couldn't save seller email preference. Refresh to try again."); }
    finally { setSaving(false); }
  };
  return <div className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-700">
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id="seller-email-label" className="text-sm text-neutral-700 dark:text-neutral-200">Seller and ownership reminders</p>
        <p id="seller-email-description" className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">At most one reminder for an unfinished sale draft and one for an unfinished ownership verification.</p>
      </div>
      <button type="button" role="switch" aria-checked={enabled} aria-labelledby="seller-email-label"
        aria-describedby="seller-email-description" disabled={!user || loading || saving || !!error}
        onClick={() => void toggle()}
        className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${enabled ? "bg-brand" : "bg-neutral-300 dark:bg-neutral-600"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
  </div>;
}
