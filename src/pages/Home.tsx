import { Suspense, useEffect, useState, type FormEvent } from "react";
import { Await } from "@tanstack/react-router";
import { Link, useNavigate } from "@/lib/router-compat";
import SiteHeader from "@/components/SiteHeader";
import HomeMerchandising from "@/components/HomeMerchandising";
import HomeStats from "@/components/HomeStats";
import HomeStory from "@/components/HomeStory";
import FeaturedAdRows from "@/components/FeaturedAdRows";
import type { HomeMerchandising as HomeData } from "@/lib/homeMerchandising";
import type { HomeStats as Stats } from "@/lib/homeStats";
import { recordDiscoverySearch, recordDiscoverySurfaceView } from "@/lib/discoveryTracking";
import { track } from "@/lib/analytics";
import { sellerAttribution } from "@/lib/sellerAttribution";
import { useAuth } from "@/contexts/AuthContext";
import DeveloperOnboardingPrompt from "@/components/DeveloperOnboardingPrompt";

export default function Home({ data, stats }: { data: Promise<HomeData>; stats: Promise<Stats | null> }) {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const { user } = useAuth();
  useEffect(() => { recordDiscoverySurfaceView("homepage"); }, []);
  const search = (event: FormEvent) => {
    event.preventDefault();
    const term = query.trim();
    void recordDiscoverySearch(term, "homepage");
    navigate(term ? `/discover?q=${encodeURIComponent(term)}` : "/discover");
  };

  return (
    <div className="marketplace-page min-h-screen bg-white pb-16 text-neutral-900 lg:pb-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", "@id": "https://tryrocket.ai/#organization", name: "Rocket", url: "https://tryrocket.ai/", logo: "https://tryrocket.ai/favicon.png", slogan: "The open app platform for builders" },
          { "@type": "WebSite", "@id": "https://tryrocket.ai/#website", name: "Rocket", url: "https://tryrocket.ai/", description: "Discover new apps, showcase what you build, grow your developer reputation, and buy and sell software on Rocket.", publisher: { "@id": "https://tryrocket.ai/#organization" } },
        ],
      }) }} />
      <SiteHeader />
      <main className="mx-auto max-w-[90rem] px-4 pb-20 sm:px-8">
        {!user && (
          <section className="flex min-w-0 flex-col items-center justify-center py-5 text-center sm:py-6 lg:py-10">
            <h1 className="mx-auto max-w-2xl text-[clamp(2rem,8.4vw,2.25rem)] font-bold leading-[1.08] tracking-[-.04em] text-neutral-950 sm:text-[clamp(2.7rem,4.7vw,5.1rem)] sm:leading-[.98] sm:tracking-[-.06em]">
              Discover, buy and sell apps.
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-neutral-600 sm:mt-5 sm:text-lg">
              The open app platform for builders. Showcase your apps, grow your developer reputation and monetize what you build.
            </p>
            <p className="mx-auto mt-2 max-w-xl text-[13px] leading-relaxed text-neutral-600 sm:mt-3 sm:text-sm sm:leading-6">
              Add your app for free, or claim a listing that is already here. Verify your website to manage its profile.
            </p>
            <form
              onSubmit={search}
              role="search"
              className="mx-auto mt-5 flex w-full max-w-xl gap-2 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-[0_14px_40px_-30px_rgba(15,23,42,.4)] focus-within:border-[#167ac6] focus-within:ring-2 focus-within:ring-[#167ac6]/20 sm:mt-7"
            >
              <span className="my-auto ml-3 text-lg" aria-hidden="true">
                🔎
              </span>
              <input
                aria-label="Search apps"
                placeholder="Search apps..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-w-0 flex-1 bg-transparent px-1 text-sm outline-none sm:text-base"
              />
              <button className="min-h-11 rounded-lg bg-[#167ac6] px-4 text-sm font-semibold text-white hover:bg-[#1268aa]">
                Search
              </button>
            </form>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm font-semibold sm:mt-5 sm:gap-3">
              <Link
                to="/submit"
                onClick={() => track("homepage_submit_cta_clicked", { destination: "/submit" })}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#167ac6] px-5 text-white hover:bg-[#1268aa] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#167ac6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-950"
              >
                Submit my app <span aria-hidden="true">→</span>
              </Link>
              <Link
                to="/sell"
                onClick={() => { sellerAttribution(); track("homepage_sell_cta_clicked", { destination: "/sell" }); }}
                className="inline-flex min-h-11 items-center rounded-xl border border-neutral-200 bg-white px-5 text-neutral-800 hover:bg-neutral-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#167ac6] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-950"
              >
                Sell my app
              </Link>
            </div>
            <Link to="/discover?view=all" className="mt-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-[#167ac6] hover:underline sm:mt-4 sm:text-sm">
              Already listed? Find and claim your app →
            </Link>
          </section>
        )}
        {user && <DeveloperOnboardingPrompt userId={user.id} />}
        {!user && (
          <Suspense fallback={null}>
            <Await promise={stats}>{(resolved) => resolved && <HomeStats stats={resolved} />}</Await>
          </Suspense>
        )}
        <Suspense
          fallback={
            <div
              className="min-h-[30rem]"
              aria-busy="true"
              aria-label="Loading apps"
            />
          }
        >
          <Await promise={data}>
            {(resolved) => <HomeMerchandising data={resolved} />}
          </Await>
        </Suspense>
        <section
          className="rocket-developer-panel mt-20 overflow-hidden rounded-[2rem] border border-neutral-200 p-7 text-neutral-950 sm:mt-24 sm:p-12 dark:border-white/10 dark:text-white"
          aria-labelledby="developer-heading"
        >
          <div className="max-w-3xl">
            <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-200">
              Built for vibe coders
            </p>
            <h2
              id="developer-heading"
              className="mt-3 font-display text-3xl leading-tight sm:text-5xl"
            >
              Your app belongs on the open web.
            </h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-neutral-700 dark:text-neutral-200">
              Submit your app for free or claim an existing listing. Verify ownership,
              then choose which supported performance metrics to share.
            </p>
          </div>
          <div className="mt-9 grid gap-6 border-t border-neutral-950/15 pt-8 sm:grid-cols-2 lg:grid-cols-4 dark:border-white/20">
            {[
              {
                label: "Submit",
                emoji: "🚀",
                copy: "Publish a free app profile, or claim one already on Rocket.",
              },
              {
                label: "Verify",
                emoji: "✅",
                copy: "Verify website control to manage your app profile.",
              },
              {
                label: "Connect",
                emoji: "🔗",
                copy: "Optionally connect analytics or revenue. You choose which supported metrics appear publicly.",
              },
              {
                label: "Grow",
                emoji: "📈",
                copy: "Keep your profile current and help people discover what you build.",
              },
            ].map(({ label, emoji, copy }) => (
              <div key={label}>
                <span className="text-xl" aria-hidden="true">
                  {emoji}
                </span>
                <h3 className="mt-4 text-base font-semibold">{label}</h3>
                <p className="mt-1 text-sm leading-relaxed text-neutral-700 dark:text-neutral-200">
                  {copy}
                </p>
              </div>
            ))}
          </div>
          <Link
            to="/submit"
            className="mt-9 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#167ac6] px-5 text-sm font-semibold text-white transition hover:bg-[#1268aa] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            Submit my app <span aria-hidden="true">→</span>
          </Link>
          <Link to="/discover?view=all" className="ml-0 mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-[#167ac6] hover:underline sm:ml-5 sm:mt-9">
            Find and claim my app →
          </Link>
        </section>
        <HomeStory />
        <FeaturedAdRows slots={[7, 8]} surface="homepage" />
      </main>
    </div>
  );
}
