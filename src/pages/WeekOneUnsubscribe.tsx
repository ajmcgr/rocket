import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import SiteHeader from "@/components/SiteHeader";

export default function WeekOneUnsubscribe() {
  const [message, setMessage] = useState("Processing your request…");
  const [confirm, setConfirm] = useState<{ token: string; kind: "weekly" | "seller" | "lifecycle" } | null>(null);
  const started = useRef(false);
  const unsubscribe = (token: string, kind: "weekly" | "seller" | "week_one" | "lifecycle") => {
    setMessage("Processing your request…");
    const rpc = kind === "weekly" ? "unsubscribe_weekly_email" : kind === "seller" ? "unsubscribe_seller_reminders" : kind === "lifecycle" ? "unsubscribe_founder_lifecycle_emails" : "unsubscribe_week_one_email";
    void Promise.resolve(supabase.rpc(rpc as never, { p_token: token } as never))
      .then(({ data, error }) => {
        if (!error && data) setConfirm(null);
        setMessage(error || !data
          ? "We couldn't process your request right now. Please try again."
          : `You won't receive Rocket's ${kind === "weekly" ? "weekly emails" : kind === "seller" ? "seller and ownership reminders" : kind === "lifecycle" ? "founder progress emails" : "one-week follow-up email"}. Account, security, and purchase messages are unaffected.`);
      })
      .catch(() => setMessage("We couldn't process your request right now. Please try again."));
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token") || "";
    const kind = url.searchParams.get("kind");
    window.history.replaceState(window.history.state, "", url.pathname);
    if (!/^[0-9a-f]{64}$/.test(token)) {
      setMessage("This unsubscribe link is incomplete. Contact Rocket if you need help.");
      return;
    }
    if (kind === "weekly" || kind === "seller" || kind === "lifecycle") {
      setConfirm({ token, kind });
      setMessage(`Confirm that you want to stop receiving ${kind === "seller" ? "seller and ownership reminders" : kind === "lifecycle" ? "founder progress emails" : "weekly Rocket emails"}.`);
      return;
    }
    unsubscribe(token, "week_one");
  }, []);
  return <div className="flex min-h-screen flex-col bg-white text-neutral-900 dark:bg-[#0f0f0f] dark:text-white">
    <SiteHeader />
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <h1 className="text-4xl font-bold tracking-tight">Email preferences</h1>
      <p className="mt-6 rounded-xl border border-neutral-200 p-4 text-sm dark:border-neutral-700" role="status">{message}</p>
      {confirm && <button type="button" onClick={() => unsubscribe(confirm.token, confirm.kind)} className="mt-4 rounded-lg bg-neutral-900 px-5 py-3 text-sm font-semibold text-white dark:bg-white dark:text-neutral-900">Unsubscribe from {confirm.kind === "seller" ? "seller and ownership reminders" : confirm.kind === "lifecycle" ? "founder progress emails" : "weekly emails"}</button>}
    </main>
  </div>;
}
