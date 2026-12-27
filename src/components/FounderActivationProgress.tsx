import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import type { MyApp } from "./AppJourney";
import { trackVerificationJourney } from "@/lib/verificationAnalytics";

type Status = {
  traffic: "verified" | "attention" | "not_started";
  revenue: "verified" | "attention" | "not_started";
  offers: "enabled" | "pending" | "off";
  profile_complete?: boolean;
};

export default function FounderActivationProgress({ item }: { item: MyApp }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const domainVerified = item.owned && item.owner_verification_level === "domain_verified";
  useEffect(() => {
    if (!item.owned) return;
    let active = true;
    setStatus(null);
    setUnavailable(false);
    void supabase.functions.invoke("rocket-apps", { body: { action: "activation_status", app_id: item.app_id } })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || data?.error || !["verified", "attention", "not_started"].includes(data?.traffic)
          || !["verified", "attention", "not_started"].includes(data?.revenue)
          || !["enabled", "pending", "off"].includes(data?.offers)) setUnavailable(true);
        else setStatus(data as Status);
      }).catch(() => { if (active) setUnavailable(true); });
    return () => { active = false; };
  }, [item.app_id, item.owned]);

  const claimDone = item.owned;
  const claimReview = item.status === "review";
  const steps = [
    { label: "Claim or submit your app", detail: "Claim your app so you can manage its listing.", state: claimDone ? "Complete" : claimReview ? "In review" : "Needs action", done: claimDone,
      href: `/apps/add?app=${item.app_id}`, action: "Claim app" },
    { label: "Domain verification", detail: "Prove control of your app's website to unlock verified traction and offers.", state: domainVerified ? "Verified" : claimReview ? "Waiting for claim review" : "Needs action", done: domainVerified,
      href: `/apps/add?app=${item.app_id}`, action: "Verify domain" },
    { label: "Traffic verification", detail: "Connect analytics to verify traffic. Metrics stay private until you choose to show them.", state: !domainVerified ? "After domain verification" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.traffic === "verified" ? "Verified" : status.traffic === "attention" ? "Check connection" : "Not started", done: status?.traffic === "verified",
      href: `/my-apps/${item.app_id}/analytics`, action: "Verify traffic" },
    { label: "Revenue verification", detail: "Connect revenue to build buyer trust. Amounts stay private unless you share them.", state: !domainVerified ? "After domain verification" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.revenue === "verified" ? "Verified" : status.revenue === "attention" ? "Check connection" : "Not started", done: status?.revenue === "verified",
      href: `/my-apps/${item.app_id}/revenue`, action: "Verify revenue" },
    { label: "Developer profile", detail: "Add your name, bio and avatar so people recognize who built this app.", state: !item.owned ? "After claim" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.profile_complete === undefined ? "Status unavailable" : status.profile_complete ? "Complete" : "Needs action", done: status?.profile_complete === true,
      href: "/settings/profile", action: "Complete profile" },
  ];
  const complete = steps.filter((step) => step.done).length;
  const next = !claimDone || !domainVerified ? steps[!claimDone ? 0 : 1]
    : status?.traffic !== "verified" ? steps[2]
    : status?.revenue !== "verified" ? steps[3]
    : status?.profile_complete === false ? steps[4] : null;
  const trackStep = (href: string) => {
    const kind = href.endsWith("/analytics") ? "analytics" : href.endsWith("/revenue") ? "revenue" : null;
    if (kind) trackVerificationJourney("verification_cta_clicked", {
      appId: item.app_id, kind, provider: "all",
    }, { surface: "founder_progress" });
  };

  return <section aria-label="Founder activation progress" className="rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Set up {item.app?.name || "your app"} on Rocket</h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{complete} of 5 steps complete. Traffic, revenue and profile setup are optional; you can enable offers after domain verification.</p></div>
      {next && !claimReview && (!domainVerified || status) && <Link to={next.href} onClick={() => trackStep(next.href)} className="inline-flex min-h-11 items-center rounded-xl bg-[#167ac6] px-4 text-sm font-semibold text-white hover:bg-[#1268aa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">{next.action} →</Link>}
    </div>
    <ol className="mt-5 grid gap-2 sm:grid-cols-2">
      {steps.map((step, index) => <li key={step.label} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm dark:border-neutral-700 dark:bg-neutral-900">
        <span className="min-w-0 flex-1"><span className="font-medium"><span aria-hidden="true" className="mr-2 text-sky-700">{step.done ? "✓" : index + 1}</span>{step.label}</span><span className="mt-1 block pl-6 text-neutral-600 dark:text-neutral-300">{step.detail}</span></span>
        <span className="flex items-center gap-3"><span className={step.done ? "text-green-700 dark:text-green-300" : "text-neutral-500 dark:text-neutral-300"}>{step.state}</span>{!step.done && step.href && (index === 0 ? !claimDone && !claimReview : index === 1 ? claimDone && !domainVerified && !claimReview : domainVerified && !!status && (index !== 4 || status.profile_complete === false)) && <Link to={step.href} onClick={() => trackStep(step.href)} className="font-semibold text-sky-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">{step.action}</Link>}</span>
      </li>)}
    </ol>
    {domainVerified && status?.offers === "off" && <p className="mt-4 text-sm text-neutral-700 dark:text-neutral-200">Ready to consider offers? <Link to={`/my-apps/${item.app_id}#acquisition`} className="font-semibold text-sky-800 underline dark:text-sky-300">Enable acquisition offers</Link>. Optional integrations are not required.</p>}
    {domainVerified && status?.offers === "enabled" && <p className="mt-4 text-sm font-medium text-green-800 dark:text-green-300">Acquisition offers are enabled for this app.</p>}
  </section>;
}
