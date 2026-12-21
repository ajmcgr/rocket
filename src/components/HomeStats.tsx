import { Eye, LayoutGrid, Rocket, Search, Users } from "lucide-react";
import type { HomeStats as Stats } from "@/lib/homeStats";

export default function HomeStats({ stats }: { stats: Stats }) {
  const items = [
    { label: "Apps to discover", value: stats.discoverable_apps, period: "Current catalog", Icon: LayoutGrid },
    { label: "App profile views", value: stats.app_page_views, period: "Last 30 days", Icon: Eye },
    { label: "App searches", value: stats.searches, period: "Last 30 days", Icon: Search },
    { label: "New to Rocket", value: stats.new_apps, period: "Last 30 days", Icon: Rocket },
    { label: "New members", value: stats.new_members, period: "Last 30 days", Icon: Users },
  ];

  return (
    <section aria-labelledby="home-stats-heading" className="mt-6 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-5 sm:mt-8 sm:p-6 dark:border-white/10 dark:bg-neutral-900/60">
      <h2 id="home-stats-heading" className="text-lg font-bold tracking-tight text-neutral-950 dark:text-white">Rocket at a glance</h2>
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(({ label, value, period, Icon }) => (
          <div key={label} className="min-w-0">
            <div className="flex items-center gap-2 text-sm text-neutral-600 dark:text-neutral-300">
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </div>
            <strong className="mt-2 block text-2xl font-bold tabular-nums tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
              {value.toLocaleString("en-US")}
            </strong>
            <span className="mt-1 block text-xs text-neutral-500 dark:text-neutral-400">{period}</span>
          </div>
        ))}
      </div>
      <p className="mt-5 border-t border-neutral-200 pt-4 text-xs text-neutral-500 dark:border-white/10 dark:text-neutral-400">
        Based on Rocket app listings and activity recorded on Rocket.
      </p>
    </section>
  );
}
