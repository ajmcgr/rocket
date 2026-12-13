import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import type { MyApp } from "./AppJourney";

type Status = {
  traffic: "verified" | "attention" | "not_started";
  revenue: "verified" | "attention" | "not_started";
  offers: "enabled" | "pending" | "off";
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
    { label: "App profile on Rocket", state: "Complete", done: true, href: "", action: "" },
    { label: "Ownership claim", state: claimDone ? "Complete" : claimReview ? "In review" : "Needs action", done: claimDone,
      href: `/apps/add?app=${item.app_id}`, action: "Claim app" },
    { label: "Domain verification", state: domainVerified ? "Verified" : claimReview ? "Waiting for claim review" : "Needs action", done: domainVerified,
      href: `/apps/add?app=${item.app_id}`, action: "Verify domain" },
    { label: "Traffic verification", state: !domainVerified ? "After domain verification" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.traffic === "verified" ? "Verified" : status.traffic === "attention" ? "Check connection" : "Not started", done: status?.traffic === "verified",
      href: `/my-apps/${item.app_id}/analytics`, action: "Verify traffic" },
    { label: "Revenue verification", state: !domainVerified ? "After domain verification" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.revenue === "verified" ? "Verified" : status.revenue === "attention" ? "Check connection" : "Not started", done: status?.revenue === "verified",
      href: `/my-apps/${item.app_id}/revenue`, action: "Verify revenue" },
    { label: "Acquisition offers", state: !domainVerified ? "After domain verification" : unavailable ? "Status unavailable" : !status ? "Checking…" : status.offers === "enabled" ? "Enabled" : status.offers === "pending" ? "Listing under review" : "Not enabled", done: status?.offers === "enabled",
      href: `/my-apps/${item.app_id}#acquisition`, action: "Enable offers" },
  ];
  const complete = steps.filter((step) => step.done).length;
  const next = !claimDone || !domainVerified ? steps[!claimDone ? 1 : 2]
    : status?.offers === "off" ? steps[5]
    : status?.traffic !== "verified" ? steps[3]
    : status?.revenue !== "verified" ? steps[4] : null;

  return <section aria-label="Founder activation progress" className="rounded-2xl border border-sky-200 bg-sky-50 p-5 dark:border-sky-900 dark:bg-sky-950/30 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-semibold">Get {item.app?.name || "your app"} acquisition-ready</h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{complete} of 6 steps complete. Traffic and revenue verification build buyer trust; you can enable offers after domain verification.</p></div>
      {next && !claimReview && (!domainVerified || status) && <Link to={next.href} className="inline-flex min-h-11 items-center rounded-xl bg-[#167ac6] px-4 text-sm font-semibold text-white hover:bg-[#1268aa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700">{next.action} →</Link>}
    </div>
    <ol className="mt-5 grid gap-2 sm:grid-cols-2">
      {steps.map((step, index) => <li key={step.label} className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm dark:border-neutral-700 dark:bg-neutral-900">
        <span className="font-medium"><span aria-hidden="true" className="mr-2 text-sky-700">{step.done ? "✓" : index + 1}</span>{step.label}</span>
        <span className={step.done ? "text-green-700 dark:text-green-300" : "text-neutral-500 dark:text-neutral-300"}>{step.state}</span>
      </li>)}
    </ol>
  </section>;
}
