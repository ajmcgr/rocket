import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { useAuth } from "@/contexts/AuthContext";
import { loadMyApps } from "@/lib/myApps";
import type { MyApp } from "@/components/AppJourney";
import DeveloperActivationNextSteps from "@/components/DeveloperActivationNextSteps";
import RocketShare from "@/components/RocketShare";
import AppBadgeKit from "@/components/AppBadgeKit";
import { recordGrowthShare } from "@/lib/growthTracking";
import { track } from "@/lib/analytics";
import { attributedShareUrl, shareCardUrl, shareTargets } from "@/lib/shareLinks";

export default function AppSubmissionSuccess({
  appId,
  slug,
  name,
  onViewApp,
}: {
  appId: string;
  slug?: string | null;
  name: string;
  onViewApp: () => void;
}) {
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id;
  const [access, setAccess] = useState<{
    userId: string;
    appId: string;
    item: MyApp | null;
    failed?: boolean;
  } | null>(null);
  const [shareNotice, setShareNotice] = useState("");
  const identifier = slug || appId;
  const shareUrl = attributedShareUrl("app", identifier);
  const targets = shareTargets(name, shareUrl);
  const shareAction = (destination: string) => {
    track("share_destination_clicked", { kind: "app", identifier, destination });
    void recordGrowthShare("app", identifier, "intent");
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNotice("Your Rocket listing link was copied.");
      track("share_link_copied", { kind: "app", identifier });
      void recordGrowthShare("app", identifier, "link");
    } catch {
      setShareNotice("Could not copy automatically. Use Share your app to select the link.");
    }
  };

  useEffect(() => {
    let active = true;
    setAccess(null);
    if (authLoading || !userId) return;
    // Reuse the authenticated, server-checked management list. The success
    // marker is presentation only and never establishes app ownership.
    loadMyApps().then(
      (items) => {
        if (active)
          setAccess({
            userId,
            appId,
            item: items.find((item) => item.app_id === appId) || null,
          });
      },
      () => {
        if (active) setAccess({ userId, appId, item: null, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [appId, userId, authLoading]);

  const current =
    !authLoading && access?.userId === userId && access?.appId === appId
      ? access
      : null;
  const owned =
    current?.item?.owned === true &&
    ["claimed", "domain_verified"].includes(
      current.item.owner_verification_level || "",
    );
  const ctaClass =
    "inline-flex min-h-11 items-center justify-center rounded-xl bg-[#167ac6] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1268aa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167ac6]";

  return (
    <section
      aria-label="App published"
      className="mt-5 rounded-2xl border border-sky-200 bg-white p-5 dark:border-sky-800 dark:bg-neutral-900 sm:p-6"
    >
      <h2 className="text-xl font-bold sm:text-2xl" aria-live="polite">
        Your app is live on Rocket!
      </h2>
      <p className="mt-1 text-sm text-neutral-600">
        Your app is now discoverable. Choose an optional next step.
      </p>
      <div className="mt-5 rounded-2xl border border-sky-100 bg-sky-50 p-4 dark:border-sky-900 dark:bg-sky-950/40 sm:p-5">
        <h3 className="text-lg font-semibold">Tell people where to find {name}</h3>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">Your public Rocket page is ready to share. Announcing it is optional, and you can use the share card or add a badge to your website.</p>
        <img src={shareCardUrl("app", identifier)} alt={`${name} Rocket share card preview`} width={1200} height={630} loading="lazy" className="mt-4 max-h-48 w-full rounded-xl border border-sky-100 bg-white object-contain dark:border-sky-900" />
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={targets.x} target="_blank" rel="noopener noreferrer" onClick={() => shareAction("x")} className="inline-flex min-h-11 items-center rounded-xl bg-[#167ac6] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1268aa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167ac6]">Share on X</a>
          <a href={targets.linkedin} target="_blank" rel="noopener noreferrer" onClick={() => shareAction("linkedin")} className="inline-flex min-h-11 items-center rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167ac6] dark:border-sky-700 dark:bg-neutral-900 dark:text-sky-300">Share on LinkedIn</a>
          <button type="button" onClick={() => void copyLink()} className="min-h-11 rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#167ac6] dark:border-sky-700 dark:bg-neutral-900 dark:text-sky-300">Copy listing link</button>
          <RocketShare kind="app" identifier={identifier} title={name} label="More sharing options" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-sky-300 bg-white px-4 py-2 text-sm font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-700 dark:bg-neutral-900 dark:text-sky-300" />
        </div>
        {shareNotice && <p role="status" className="mt-2 text-sm text-neutral-700 dark:text-neutral-200">{shareNotice}</p>}
        <details className="mt-4 border-t border-sky-200 pt-3 dark:border-sky-800"><summary className="cursor-pointer text-sm font-semibold text-sky-800 dark:text-sky-300">Add a Rocket badge to your website</summary><AppBadgeKit appId={appId} appName={name} appSlug={slug} /></details>
      </div>
      {current && !current.failed && <DeveloperActivationNextSteps appId={appId} item={current.item} />}
      <h3 className="mt-4 font-semibold">Sell your app with Buy with Rocket</h3>
      <p className="mt-1 max-w-2xl text-sm text-neutral-600">
        Accept payments for app access and subscriptions through Rocket or your
        own website.
      </p>
      {current && !current.failed && !owned && (
        <p className="mt-2 text-sm text-neutral-600">
          Verify your app ownership to enable monetization.
        </p>
      )}
      {current?.failed && (
        <p className="mt-2 text-sm text-neutral-600">
          We couldn’t confirm ownership right now. Check your app in My Apps to
          continue.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {owned ? (
          <Link
            to={`/buy-with-rocket?app=${encodeURIComponent(appId)}`}
            className={ctaClass}
          >
            Set up monetization
          </Link>
        ) : current && !current.failed ? (
          <Link
            to={`/apps/add?app=${encodeURIComponent(appId)}`}
            className={ctaClass}
          >
            Verify ownership
          </Link>
        ) : current?.failed ? (
          <Link to="/your-apps" className={ctaClass}>
            My Apps
          </Link>
        ) : null}
        <button
          type="button"
          className="min-h-11 rounded-xl border border-neutral-200 px-5 py-2 text-sm font-medium"
          onClick={onViewApp}
        >
          View your app
        </button>
      </div>
    </section>
  );
}
