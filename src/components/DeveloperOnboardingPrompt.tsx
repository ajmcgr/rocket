import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { loadMyApps } from "@/lib/myApps";
import type { MyApp } from "@/components/AppJourney";
import { track } from "@/lib/analytics";

type Prompt = {
  title: string;
  highlightedApp?: { before: string; name: string; after: string };
  description: string;
  action: string;
  href: string;
  secondary?: { label: string; href: string };
  stage: string;
};

export function developerPromptFor(apps: MyApp[] | null): Prompt {
  if (apps === null) return {
    title: "Continue with your apps",
    description: "Open My Apps to check your listings and the next available setup step.",
    action: "Open My Apps", href: "/your-apps", stage: "unavailable",
  };
  if (apps.length === 0) return {
    title: "Show what you build on Rocket",
    description: "Submit your app for free, or claim an app already listed on Rocket. Verify website ownership to manage its profile and unlock optional performance verification.",
    action: "Submit my app", href: "/submit",
    secondary: { label: "Find and claim my app", href: "/discover?view=all" },
    stage: "no_apps",
  };
  const incomplete = apps.find((app) => !["review", "rejected"].includes(app.status) && (!app.owned || app.owner_verification_level !== "domain_verified"));
  if (incomplete) {
    const name = incomplete.app?.name?.trim();
    return {
      title: `Finish setting up ${name || "your app"}`,
      highlightedApp: name ? { before: "Finish setting up ", name, after: "" } : undefined,
      description: incomplete.owned
        ? "Your claim is recorded. Verify control of the app website to access owner features."
        : "Continue your claim and verify control of the app website to manage its profile.",
      action: incomplete.owned ? "Verify domain" : "Continue claim",
      href: `/apps/add?app=${encodeURIComponent(incomplete.app_id)}`,
      stage: incomplete.owned ? "domain_unverified" : "claim_incomplete",
    };
  }
  const verified = apps.find((app) => app.owned && app.owner_verification_level === "domain_verified");
  if (verified) {
    const name = verified.app?.name?.trim();
    return {
      title: `Grow ${name || "your app"} on Rocket`,
      highlightedApp: name ? { before: "Grow ", name, after: " on Rocket" } : undefined,
      description: "Your domain is verified. You can update your profile and optionally connect analytics or revenue to show supported verified metrics. You choose what appears publicly.",
      action: "Open app dashboard", href: `/my-apps/${encodeURIComponent(verified.app_id)}`,
      stage: "domain_verified",
    };
  }
  return {
    title: "Check your app status",
    description: "Open My Apps to review your ownership status and available next steps.",
    action: "Open My Apps", href: "/your-apps", stage: "status",
  };
}

export default function DeveloperOnboardingPrompt({ userId }: { userId: string }) {
  const [result, setResult] = useState<{ userId: string; apps: MyApp[] | null } | null>(null);
  useEffect(() => {
    let active = true;
    void loadMyApps().then(
      (apps) => { if (active) setResult({ userId, apps }); },
      () => { if (active) setResult({ userId, apps: null }); },
    );
    return () => { active = false; };
  }, [userId]);
  if (!result || result.userId !== userId) return null;
  const prompt = developerPromptFor(result.apps);
  return (
    <section aria-labelledby="developer-next-step" className="mt-6 rounded-2xl border border-neutral-200 bg-neutral-50 px-5 py-6 sm:px-8 sm:py-7">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#167ac6]">For developers</p>
      <div className="mt-2 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <h1 id="developer-next-step" className={`text-2xl tracking-tight text-neutral-950 sm:text-3xl ${prompt.highlightedApp ? "font-medium" : "font-bold"}`}>
            {prompt.highlightedApp ? <>{prompt.highlightedApp.before}<strong className="font-extrabold">{prompt.highlightedApp.name}</strong>{prompt.highlightedApp.after}</> : prompt.title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-neutral-600 sm:text-base">{prompt.description}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <Link to={prompt.href} onClick={() => track("developer_onboarding_cta_clicked", { stage: prompt.stage, destination: prompt.href })} className="inline-flex min-h-11 items-center rounded-xl bg-[#167ac6] px-5 text-sm font-semibold text-white hover:bg-[#1268aa]">{prompt.action} →</Link>
          {prompt.secondary && <Link to={prompt.secondary.href} onClick={() => track("developer_onboarding_cta_clicked", { stage: prompt.stage, destination: prompt.secondary?.href })} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#167ac6] hover:underline">{prompt.secondary.label}</Link>}
        </div>
      </div>
    </section>
  );
}
