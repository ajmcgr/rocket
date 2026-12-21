import type { HomeStats as Stats } from "@/lib/homeStats";

export default function HomeStats({ stats }: { stats: Stats }) {
  const items = [
    { label: "Apps to discover", value: stats.discoverable_apps },
    { label: "App profile views", value: stats.app_page_views },
    { label: "App searches", value: stats.searches },
    { label: "New to Rocket", value: stats.new_apps },
    { label: "New members", value: stats.new_members },
  ];

  return (
    <section aria-labelledby="home-stats-heading" className="mt-6 border-y border-neutral-200/80 py-4 sm:mt-8 dark:border-white/10">
      <div className="lg:flex lg:items-center lg:gap-8">
        <div className="shrink-0 lg:w-40">
          <h2 id="home-stats-heading" className="text-sm font-semibold tracking-tight text-neutral-950 dark:text-white">Rocket at a glance</h2>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Catalog and 30-day activity</p>
        </div>
        <dl className="mt-4 grid flex-1 grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3 lg:mt-0 lg:grid-cols-5">
          {items.map(({ label, value }) => (
            <div key={label} className="flex min-w-0 flex-col">
              <dt className="order-2 mt-1 truncate text-xs text-neutral-500 dark:text-neutral-400">{label}</dt>
              <dd className="order-1 text-xl font-semibold tabular-nums tracking-tight text-neutral-950 sm:text-2xl dark:text-white">
                {value.toLocaleString("en-US")}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
