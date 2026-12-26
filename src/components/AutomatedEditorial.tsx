import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/router-compat";
import { track } from "@/lib/analytics";
import { optimizedMediaUrl, type PublicAppMedia } from "@/lib/appMedia";
import type { AutomatedFeature } from "@/lib/homeMerchandising";
import AppLogo from "./AppLogo";

const labels: Record<string, { title: string; description: string }> = {
  app_of_day: {
    title: "App of the Day",
    description: "A standout app to explore today.",
  },
  trending_now: {
    title: "Trending Now",
    description: "Getting attention on Rocket this week.",
  },
  new_noteworthy: {
    title: "New & Noteworthy",
    description: "Recently discovered on Rocket.",
  },
  rising_developers: {
    title: "Rising Developers",
    description: "From a verified app owner.",
  },
  built_with_ai: {
    title: "Built with AI",
    description: "Explore this AI app.",
  },
  apps_for_sale: {
    title: "Apps for Sale",
    description: "Available in Rocket's acquisition marketplace.",
  },
};

function fallbackHue(id: string) {
  let hash = 0;
  for (const char of id)
    hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

function EditorialCard({
  feature,
  media,
  priority,
}: {
  feature: AutomatedFeature;
  media: PublicAppMedia[];
  priority: boolean;
}) {
  const { app, placement } = feature;
  const label = labels[placement];
  const ref = useRef<HTMLElement>(null);
  const [hue, setHue] = useState(() => fallbackHue(app.id));
  const screenshot = media.find((row) => row.media_type === "screenshot");
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => {
    if (!app.logo_url || typeof window === "undefined") return;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d");
        if (!context) return;
        context.drawImage(image, 0, 0, 1, 1);
        const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
        const max = Math.max(r, g, b),
          min = Math.min(r, g, b),
          delta = max - min;
        if (delta < 16) return;
        const raw =
          max === r
            ? ((g - b) / delta) % 6
            : max === g
              ? (b - r) / delta + 2
              : (r - g) / delta + 4;
        setHue((raw * 60 + 360) % 360);
      } catch {
        /* Cross-origin logos use a deterministic colour fallback. */
      }
    };
    image.src = app.logo_url;
  }, [app.logo_url]);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          track("editorial_impression", { placement, app_id: app.id });
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [app.id, placement]);
  const href = `/apps/${app.slug || app.id}?editorial=${placement}`;
  return (
    <article
      ref={ref}
      className="group relative isolate min-h-80 overflow-hidden rounded-3xl border border-neutral-200 bg-neutral-900 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-xl focus-within:ring-2 focus-within:ring-sky-500 dark:border-neutral-700 sm:min-h-96"
      style={{ backgroundColor: `hsl(${hue} 55% 30%)` }}
    >
      {screenshot && !imageFailed && (
        <img
          src={optimizedMediaUrl(screenshot.source_url, 960, 600, "cover")}
          alt={`${app.name} app screenshot`}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          onError={() => setImageFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
        />
      )}
      <div
        className="absolute inset-0 bg-gradient-to-t from-black via-black/75 to-black/20"
        aria-hidden="true"
      />
      <div className="relative flex min-h-80 flex-col justify-end p-6 sm:min-h-96 sm:p-8">
        <span className="mb-auto w-fit rounded-full border border-white/40 bg-black/60 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
          {label.title}
        </span>
        <div className="flex items-center gap-3">
          <AppLogo
            name={app.name}
            src={app.logo_url}
            className="h-14 w-14 rounded-xl bg-white"
          />
          <div className="min-w-0">
            <h3 className="truncate text-2xl font-bold sm:text-3xl">
              {app.name}
            </h3>
            <p className="text-sm text-white/85">{label.description}</p>
          </div>
        </div>
        <p className="mt-4 line-clamp-2 max-w-xl text-sm leading-relaxed text-white/95 sm:text-base">
          {app.tagline || app.description}
        </p>
        <Link
          to={href}
          onClick={() =>
            track("editorial_click", { placement, app_id: app.id })
          }
          className="mt-5 inline-flex min-h-11 w-fit items-center rounded-full bg-white px-5 text-sm font-bold text-neutral-950 transition hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          {placement === "apps_for_sale" ? "View sale listing" : "Explore app"}{" "}
          <span className="ml-2" aria-hidden="true">
            →
          </span>
        </Link>
      </div>
    </article>
  );
}

export default function AutomatedEditorial({
  features,
  media,
}: {
  features: AutomatedFeature[];
  media: Record<string, PublicAppMedia[]>;
}) {
  const ordered = [
    "app_of_day",
    "trending_now",
    "new_noteworthy",
    "rising_developers",
    "built_with_ai",
    "apps_for_sale",
  ].flatMap((placement) =>
    features.filter((row) => row.placement === placement),
  );
  if (!ordered.length) return null;
  return (
    <section
      aria-labelledby="automated-editorial-title"
      className="mt-8 sm:mt-12"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-300">
            Discover on Rocket
          </p>
          <h2
            id="automated-editorial-title"
            className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
          >
            Featured today
          </h2>
        </div>
        <Link
          to="/discover"
          className="text-sm font-semibold text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-sky-500 dark:text-sky-300"
        >
          Explore all apps →
        </Link>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {ordered.map((feature, index) => (
          <div
            key={feature.placement}
            className={index === 0 ? "lg:col-span-2 xl:col-span-2" : ""}
          >
            <EditorialCard
              feature={feature}
              media={media[feature.app.id] || []}
              priority={index === 0}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
