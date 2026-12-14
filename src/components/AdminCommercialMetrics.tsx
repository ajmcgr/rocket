import { useState } from "react";

type Values = Record<string, unknown>;
const object = (value: unknown): Values => value && typeof value === "object" && !Array.isArray(value) ? value as Values : {};
const specs: { group: string; key: string; label: string; money?: boolean; note?: string }[] = [
  { group: "Revenue", key: "platform_revenue_cents", label: "Total platform revenue", money: true },
  { group: "Revenue", key: "pro_revenue_cents", label: "Rocket Pro revenue", money: true },
  { group: "Revenue", key: "advertising_revenue_cents", label: "Advertising revenue", money: true },
  { group: "Revenue", key: "buy_with_rocket_fees_cents", label: "Buy with Rocket fees", money: true },
  { group: "Revenue", key: "acquisition_commissions_cents", label: "Acquisition commissions collected", money: true },
  { group: "Revenue", key: "platform_commissions_cents", label: "Platform commissions", money: true },
  { group: "Revenue", key: "mrr_cents", label: "Monthly recurring revenue", money: true },
  { group: "Revenue", key: "paying_customers", label: "Paying customers" },
  { group: "Checkout", key: "checkout_starts", label: "Checkout attempts" },
  { group: "Checkout", key: "completed_payments", label: "Completed Rocket payments" },
  { group: "Checkout", key: "checkout_conversion_rate", label: "Checkout cohort conversion", note: "No reliable shared checkout cohort across payment channels." },
  { group: "Acquisitions", key: "marketplace_gmv_cents", label: "Tracked marketplace GMV", money: true },
  { group: "Acquisitions", key: "acquisition_gmv_cents", label: "Acquisition GMV", money: true },
  { group: "Acquisitions", key: "buy_with_rocket_gmv_cents", label: "Buy with Rocket GMV", money: true },
  { group: "Acquisitions", key: "active_sale_listings", label: "Active sale listings" },
  { group: "Acquisitions", key: "published_sale_listings", label: "Listings published" },
  { group: "Acquisitions", key: "buyer_enquiries", label: "Buyer enquiries" },
  { group: "Acquisitions", key: "offers_submitted", label: "Offers submitted" },
  { group: "Acquisitions", key: "completed_acquisitions", label: "Completed acquisitions" },
  { group: "Acquisitions", key: "buy_with_rocket_transactions", label: "Buy with Rocket transactions" },
  { group: "Seller funnel", key: "valuation_visits", label: "Valuation calculator visits" },
  { group: "Seller funnel", key: "valuation_completions", label: "Completed valuations" },
  { group: "Seller funnel", key: "sale_listing_cta_clicks", label: "Sale listing CTA clicks" },
  { group: "Seller funnel", key: "sale_form_starts", label: "Sale forms focused" },
  { group: "Seller funnel", key: "sale_form_completions", label: "Sale forms completed" },
  { group: "Seller funnel", key: "valuation_to_listing_rate", label: "Valuation to listing conversion" },
  { group: "Developer activation", key: "claiming_founders", label: "Unique claiming founders" },
  { group: "Developer activation", key: "claimed_apps", label: "Claimed apps" },
  { group: "Developer activation", key: "activated_developers", label: "Activated developers" },
  { group: "Developer activation", key: "traffic_connections_synced", label: "Traffic connections synced" },
  { group: "Developer activation", key: "revenue_connections_synced", label: "Revenue connections synced" },
];

function format(value: unknown, money?: boolean) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Unavailable";
  return money ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value / 100)
    : value.toLocaleString();
}
function change(current: unknown, previous: unknown) {
  if (typeof current !== "number" || typeof previous !== "number" || previous === 0) return "—";
  return `${((current - previous) / previous * 100).toFixed(1)}%`;
}

export default function AdminCommercialMetrics({ data }: { data: Values | null }) {
  const [days, setDays] = useState<"7d" | "30d" | "90d">("30d");
  if (!data) return <section className="rocket-admin-panel"><h2>Commercial metrics</h2><p>Reporting unavailable.</p></section>;
  const selected = object(object(data.windows)[days]);
  const current = object(selected.current);
  const previous = object(selected.previous);
  const snapshot: Values = {
    active_sale_listings: data.current_active_sale_listings,
    claiming_founders: data.current_claiming_founders,
    claimed_apps: data.current_claimed_apps,
    activated_developers: data.current_activated_developers,
    mrr_cents: data.mrr_cents,
    sale_listing_cta_clicks: data.sale_listing_cta_clicks,
    checkout_conversion_rate: data.checkout_conversion_rate,
  };
  const valuationCount = current.valuation_completions;
  const previousValuationCount = previous.valuation_completions;
  const values: Values = { ...current, ...snapshot,
    valuation_to_listing_rate: typeof valuationCount === "number" && valuationCount > 0
      ? Number(current.valuation_to_listing_sessions || 0) / valuationCount * 100 : null };
  const previousValues: Values = { ...previous,
    valuation_to_listing_rate: typeof previousValuationCount === "number" && previousValuationCount > 0
      ? Number(previous.valuation_to_listing_sessions || 0) / previousValuationCount * 100 : null };
  return <section className="rocket-admin-panel" aria-labelledby="commercial-metrics-title">
    <h2 id="commercial-metrics-title">Commercial metrics</h2>
    <p className="rocket-admin-muted">Rolling UTC windows ending {String(data.as_of || "now")}. Each comparison uses the preceding equal length window. Current stock counts have no historical comparison.</p>
    <label className="block mt-3">Window <select value={days} onChange={(event) => setDays(event.target.value as typeof days)}>
      <option value="7d">7 days</option><option value="30d">30 days</option><option value="90d">90 days</option>
    </select></label>
    {!data.revenue_reconciled && <p className="rocket-admin-error" role="status">Revenue reconciliation is incomplete. Revenue and completed payment figures are unavailable.</p>}
    {["Revenue", "Checkout", "Acquisitions", "Seller funnel", "Developer activation"].map((group) =>
      <div key={group} className="mt-5"><h3 className="font-semibold">{group}</h3>
        <div className="rocket-admin-stats mt-3">{specs.filter((spec) => spec.group === group).map((spec) => {
          const isRate = spec.key === "valuation_to_listing_rate";
          const value = values[spec.key];
          const isStock = spec.key in snapshot && !["mrr_cents", "sale_listing_cta_clicks", "checkout_conversion_rate"].includes(spec.key);
          return <div className="rocket-admin-stat" key={spec.key}>
            <div className="rocket-admin-stat-header"><span>{spec.label}</span></div>
            <div className="rocket-admin-stat-figure"><strong>{isRate && typeof value === "number" ? `${value.toFixed(1)}%` : format(value, spec.money)}</strong></div>
            <p className="rocket-admin-muted">{isStock ? "Current stock · earlier snapshot unavailable" : `Previous: ${isRate && typeof previousValues[spec.key] === "number" ? `${(previousValues[spec.key] as number).toFixed(1)}%` : format(previousValues[spec.key], spec.money)} · Change: ${change(value, previousValues[spec.key])}`}</p>
            {spec.note && <p className="rocket-admin-muted">{spec.note}</p>}
          </div>;
        })}</div>
      </div>)}
    <p className="rocket-admin-muted mt-4">{String(data.limitations || "")}</p>
  </section>;
}
