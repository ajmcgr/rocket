import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { outboundWebsiteUrl } from "@/lib/outboundLinks";
import AppLogo from "./AppLogo";
import SponsoredAdSkeleton from "./SponsoredAdSkeleton";

type Placement = {
  sponsorship_id: string;
  sponsorship_type: "featured_app" | "category_sponsor";
  category: string | null;
  destination_url: string | null;
  app: { id: string | null; name: string; slug: string | null; tagline: string | null; logo_url: string | null };
};

function recordPlacementMetric(placement: Placement, eventType: "view" | "click") {
  void supabase.functions.invoke("rocket-advertising", {
    body: { action: "metric", sponsorship_id: placement.sponsorship_id,
      app_id: placement.app.id, event_type: eventType,
      placement_type: placement.sponsorship_type === "category_sponsor" ? "category" : "homepage" },
  });
}

/** Separate paid inventory; never mixed into editorial or ranked app arrays. */
export default function SponsoredPlacement({ category }: { category?: string }) {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [loading, setLoading] = useState(true);
  const element = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let current = true;
    setPlacement(null);
    setLoading(true);
    void supabase.functions.invoke("rocket-advertising", {
      body: { action: "active", category: category || null },
    }).then(({ data, error }) => {
      if (!current) return;
      setLoading(false);
      if (error) return;
      const targetType = category ? "category_sponsor" : "featured_app";
      setPlacement((data?.placements || []).find((item: Placement) => item.sponsorship_type === targetType) || null);
    }).catch(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [category]);
  useEffect(() => {
    if (!placement || !element.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting) return;
      track("sponsored_impression", { sponsorship_id: placement.sponsorship_id, app_id: placement.app.id,
        slot_id: category ? `category:${category}` : "homepage_featured_1",
        placement_type: category ? "category" : "homepage", occurred_at: new Date().toISOString() });
      recordPlacementMetric(placement, "view");
      observer.disconnect();
    }, { threshold: 0.5 });
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [placement]);
  if (loading) return <SponsoredAdSkeleton category />;
  if (!placement) return null;
  const href = placement.app.id
    ? `/apps/${placement.app.slug || placement.app.id}?sponsor=${placement.sponsorship_id}`
    : null;
  const website = placement.destination_url?.startsWith("https://")
    ? outboundWebsiteUrl(placement.destination_url, {
      campaign: placement.sponsorship_type, content: category ? "category" : "homepage",
    }) : null;
  const recordClick = () => {
    track("sponsored_click", { sponsorship_id: placement.sponsorship_id, app_id: placement.app.id,
      slot_id: category ? `category:${category}` : "homepage_featured_1",
      placement_type: category ? "category" : "homepage", occurred_at: new Date().toISOString() });
    recordPlacementMetric(placement, "click");
  };
  return <section ref={element} className="mt-8 rounded-2xl border border-sky-200 bg-white p-5 sm:p-6" aria-label={category ? `Sponsored in ${category}` : "Sponsored app"}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="rocket-sponsored-label rounded-full bg-sky-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-sky-800">Sponsored</span>
      <span className="text-xs text-neutral-500">Paid placement · organic rankings are separate</span>
    </div>
    <div className="mt-4 flex items-center gap-4">
      {website
        ? <a href={website} target="_blank" rel="sponsored noopener noreferrer" onClick={recordClick}
            aria-label={`Visit ${placement.app.name} website`} className="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-sky-500">
            <AppLogo name={placement.app.name} src={placement.app.logo_url} className="h-14 w-14" />
          </a>
        : href ? <Link to={href} onClick={recordClick} aria-label={`View ${placement.app.name}`} className="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-sky-500">
            <AppLogo name={placement.app.name} src={placement.app.logo_url} className="h-14 w-14" />
          </Link> : null}
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-bold">{placement.app.name}</h2>
        {placement.app.tagline && <p className="mt-1 line-clamp-2 text-sm text-neutral-600">{placement.app.tagline}</p>}
        {category && <p className="mt-1 text-xs text-neutral-500">{category}</p>}
      </div>
      {website
        ? <a href={website} target="_blank" rel="sponsored noopener noreferrer" onClick={recordClick}
            className="rocket-sponsored-action inline-flex min-h-11 shrink-0 items-center rounded-xl border border-sky-600 px-4 text-sm font-semibold text-sky-700 hover:bg-sky-50">Visit website</a>
        : href ? <Link to={href} onClick={recordClick}
            className="rocket-sponsored-action inline-flex min-h-11 shrink-0 items-center rounded-xl border border-sky-600 px-4 text-sm font-semibold text-sky-700 hover:bg-sky-50">View app</Link> : null}
    </div>
  </section>;
}
