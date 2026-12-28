import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "@/lib/router-compat";
import { supabase } from "@/integrations/supabase/client";
import "./Admin.css";
import { toast } from "@/components/ui/sonner";
import { downloadAdminOverviewCsv } from "@/lib/adminOverviewCsv";
import AdminDeveloperTesting from "@/components/AdminDeveloperTesting";
import AdminMarketplaceOps, { PickCollection } from "@/components/AdminMarketplaceOps";
import AdminSponsorships from "@/components/AdminSponsorships";
import AdminInvestorMetrics from "@/components/AdminInvestorMetrics";
import AdminCommercialMetrics from "@/components/AdminCommercialMetrics";
import AdminNewsletter from "@/components/AdminNewsletter";
import AdminRocket100 from "@/components/AdminRocket100";
import AdminAppScreenshots from "@/components/AdminAppScreenshots";
import AdminAcquisitionReview from "@/components/AdminAcquisitionReview";
import { type DealReport } from "@/components/AdminDealFees";
import AdminEscrowAuthDiagnostic from "@/components/AdminEscrowAuthDiagnostic";
import AdminAppDeletion from "@/components/AdminAppDeletion";
import { money } from "@/lib/rocketDeals";

type Section = "home" | "apps" | "metrics" | "ops" | "marketing" | "screenshots" | "outreach" | "developer-testing";
type Period = "today" | "7d" | "30d" | "all";
type Row = Record<string, unknown>;
const sections: Array<{ id: Section; label: string }> = [
  { id: "home", label: "Overview" }, { id: "apps", label: "Apps" }, { id: "metrics", label: "Metrics" },
  { id: "ops", label: "Ops" }, { id: "marketing", label: "Marketing" },
  { id: "screenshots", label: "App screenshots" },
  { id: "outreach", label: "Outreach" },
  { id: "developer-testing", label: "Developer testing" },
];
const adminRpc = supabase.rpc.bind(supabase) as unknown as (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];
const obj = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const statLabels: Record<string, string> = { indexed: "Indexed Apps", members: "Total Members", developer_members: "Paid Developer Members", revenue_verified: "Revenue Connections Active", traffic_verified: "Traffic Connections Active", profile_views: "App Page Views", claims: "App Claims", submissions: "App Submissions",
  mcp_connections_created: "MCP Connections Created", mcp_connections_active: "Active MCP Connections",
  mcp_connections_used: "MCP Connections Used", mcp_connections_used_30d: "MCP Connections Used · 30 Days",
  mcp_drafts_created: "MCP Drafts Created", mcp_drafts_published: "MCP Drafts Published",
  valuation_page_viewed: "Sell Page Viewed · Sessions", valuation_started: "Valuation Started · Sessions",
  valuation_completed: "Valuation Completed · Sessions", valuation_listing_started: "Listing Form Focused · Sessions",
  valuation_listing_completed: "Listing Form Completed · Sessions", completed_to_listing_started: "Valuation → Listing · Sessions",
  unique_valuation_users: "Unique Valuation Users", saved_drafts: "Saved Account Drafts",
  substantive_saved_drafts: "Drafts With App Details", listings_awaiting_verification: "Sale Listings Awaiting Verification",
  listings_awaiting_approval: "Listings Awaiting Approval", published_acquisition_listings: "Published Acquisition Listings",
  rejected_listings: "Rejected Listings", buyer_enquiries: "Buyer Enquiries", completed_acquisitions: "Completed Acquisitions",
  valuation_share_cta_clicked: "Share CTA Clicked · Sessions", valuation_card_downloaded: "Card Download Started · Sessions",
  valuation_link_copied: "Calculator Link Copied · Sessions", valuation_shared: "Share Intent · Sessions",
  referral_visits: "Card Referral Visits · Sessions", referred_valuations_started: "Referred Valuations Started · Sessions",
  referred_valuations_completed: "Referred Valuations Completed · Sessions",
  referred_registrations: "Referred Registrations · Sessions", referred_listings: "Referred Listings · Sessions" };
const label = (name: string) => statLabels[name] ?? name.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const count = (value: unknown) => typeof value === "number" ? value.toLocaleString() : "Not tracked";
const statEmojis: Record<string, string> = {
  mcp_connections_created: "🔗", mcp_connections_active: "🔌", mcp_connections_used: "⚡", mcp_connections_used_30d: "📅",
  mcp_drafts_created: "📝", mcp_drafts_published: "🚀",
  indexed: "🚀", discoverable: "🧭", claimed: "✅", domain_verified: "🌐",
  traffic_verified: "📈", revenue_verified: "💵", held_ambiguous: "⚠️",
  rocket_id_connected: "🪪", buy_enabled: "🛒", usage_verified: "📊",
  members: "👥", new_members: "🎉", developer_members: "🧑‍💻",
  profile_views: "👀", saves: "🔖", reviews: "⭐", searches: "🔎",
  outbound_clicks: "↗️", submissions: "🚀", claims: "🤝",
  ga4_connections: "📈", revenue_connections: "💳", claim_review: "📋",
  review_reports: "🚩", failed_imports: "⚠️", provider_failures: "🔌",
  site_failures: "🛠️", eligible: "✨", queued: "📬", sent: "📤",
  delivered: "✅", clicked: "👆", verified: "✔️", connected: "🔗",
  bounced: "↩️", suppressed: "🔕", skipped: "⏭️", failed: "⚠️",
  share_actions: "📣", referral_visits: "👣", activated_developers: "⚡",
  referral_registrations: "📝", verified_revenue_connections: "💰",
  verified_analytics_connections: "📡", referred_developers_with_claims: "🏷️",
  approved_listings: "🏷️", pending_listings: "📋",
  unique_valuation_users: "👤", saved_drafts: "💾", substantive_saved_drafts: "📝",
  listings_awaiting_verification: "🛡️", listings_awaiting_approval: "📋",
  published_acquisition_listings: "🏷️", rejected_listings: "⛔", buyer_enquiries: "💬",
  offers: "🤝", completed_acquisitions: "✅",
  valuation_page_viewed: "👀", valuation_started: "🚀", valuation_completed: "✅",
  valuation_signup_started: "👤", valuation_app_selected: "📱", valuation_stripe_connected: "💳",
  valuation_signup_completed: "✅", valuation_draft_restored: "📂", valuation_app_submitted: "🚀",
  valuation_ownership_verified: "🛡️",
  valuation_ga4_connected: "📈", valuation_saved: "💾", valuation_shared: "📣",
  valuation_listing_started: "🏷️", valuation_listing_completed: "📋", valuation_card_generated: "🖼️",
  valuation_share_cta_clicked: "👆", valuation_card_downloaded: "⬇️", valuation_link_copied: "🔗",
  referred_valuations_started: "🚀", referred_valuations_completed: "✅", referred_registrations: "📝", referred_listings: "🏷️",
  valuation_listing_published: "🤝", completed_to_listing_started: "➡️",
  organic_search: "🌱", x: "𝕏", linkedin: "🔗", developer_outreach: "✉️",
  backlink_campaign: "🔗", distribution_partner: "🤝", reddit: "👽",
  other_referral: "🧭", lifecycle_email: "✉️", direct: "🎯", unattributed: "❔",
  seller_claim_a: "🅰️", seller_valuation_b: "🅱️", valuation_card: "🖼️",
};
const acquisitionEmojis: Record<string, string> = { direct: "🎯", organic: "🌱", referral: "🔗", social: "💬" };
const discoveryEmojis: Record<string, string> = { catalogue: "🚀", categories: "🚀", collections: "🔖", homepage: "🏠", rankings: "🏆", search: "🔎" };
const when = (value: unknown) => typeof value === "string" ? new Date(value).toLocaleString() : "—";
const appUrl = (row: Row) => `/apps/${encodeURIComponent(String(row.slug || row.id))}`;
const outreachStatuses = ["eligible", "queued", "sent", "delivered", "clicked", "claimed", "verified", "connected", "bounced", "suppressed", "skipped", "failed"];

function StatGrid({ data }: { data: Row }) {
  return <div className="rocket-admin-stats">{Object.entries(data).map(([name, value]) =>
    <div className="rocket-admin-stat" key={name}>
      <div className="rocket-admin-stat-header"><span>{label(name)}</span><img src="/rocket-email-logo.png" alt="" aria-hidden="true" /></div>
      <div className={`rocket-admin-stat-figure${typeof value === "number" ? "" : " rocket-admin-stat-figure-untracked"}`}>
        <span aria-hidden="true">{statEmojis[name] || "📊"}</span>
        <strong>{count(value)}</strong>
      </div>
    </div>)}</div>;
}

function JourneyCards({ data, kind }: { data: Row[]; kind: "acquisition" | "discovery" }) {
  return <div className="rocket-admin-stats rocket-admin-journey-grid">{data.map((row, index) => {
    const name = String(kind === "acquisition" ? row.source : row.surface);
    const title = kind === "discovery" && row.section ? `${label(name)} · ${label(String(row.section))}` : label(name);
    const emoji = kind === "acquisition" ? acquisitionEmojis[name.toLowerCase()] || "🧭" : discoveryEmojis[name.toLowerCase()] || "🧭";
    const value = kind === "acquisition" ? row.sessions : row.visits;
    return <div className="rocket-admin-stat rocket-admin-journey-stat" key={`${name}-${row.section || ""}-${index}`}>
      <div className="rocket-admin-stat-header"><span>{title}</span><img src="/rocket-email-logo.png" alt="" aria-hidden="true" /></div>
      <div className={`rocket-admin-stat-figure${typeof value === "number" ? "" : " rocket-admin-stat-figure-untracked"}`}>
        <span aria-hidden="true">{emoji}</span>
        <strong>{count(value)}</strong>
      </div>
    </div>;
  })}</div>;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rocket-admin-panel"><h2>{title}</h2>{children}</section>;
}

function Empty({ children = "Nothing needs attention here." }: { children?: React.ReactNode }) {
  return <p className="rocket-admin-muted">{children}</p>;
}

export default function Admin() {
  const params = useParams() as { section?: string };
  const [search] = useSearchParams();
  const claimId = /^[0-9a-f-]{36}$/i.test(search.get("claim") || "") ? search.get("claim") : null;
  const section = (sections.some((item) => item.id === params.section) ? params.section : "home") as Section;
  const [period, setPeriod] = useState<Period>(section === "home" ? "all" : "30d");
  const [data, setData] = useState<Row | null>(null);
  const [snapshotLoadedAt, setSnapshotLoadedAt] = useState("");
  const [investor, setInvestor] = useState<Row | null>(null);
  const [commercial, setCommercial] = useState<Row | null>(null);
  const [journeys, setJourneys] = useState<Row | null>(null);
  const [acquisitionMetrics, setAcquisitionMetrics] = useState<Row | null>(null);
  const [valuationFunnel, setValuationFunnel] = useState<Row | null>(null);
  const [dealReport, setDealReport] = useState<DealReport | null>(null);
  const [sellerEmail, setSellerEmail] = useState<Row | null>(null);
  const [founderEmail, setFounderEmail] = useState<Row | null>(null);
  const [verificationFunnel, setVerificationFunnel] = useState<Row | null>(null);
  const [mcpMetrics, setMcpMetrics] = useState<Row | null>(null);
  const [today, setToday] = useState<Row[]>([]);
  const [internalTests, setInternalTests] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [batchResult, setBatchResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [claimFeedback, setClaimFeedback] = useState<{ target: string; message: string; error: boolean } | null>(null);
  const refresh = useCallback(async () => {
    setError(""); setData(null); setInvestor(null); setCommercial(null); setJourneys(null); setAcquisitionMetrics(null); setValuationFunnel(null); setDealReport(null); setSellerEmail(null); setFounderEmail(null); setVerificationFunnel(null); setMcpMetrics(null); setToday([]); setInternalTests([]);
    const [result, batch, claims, tests, investorResult, commercialResult, journeyResult, acquisitionResult, valuationResult, dealResult, sellerEmailResult, founderEmailResult, mcpResult, verificationResult] = await Promise.all([
      adminRpc("rocket_admin_snapshot", { p_section: section === "developer-testing" ? "home" : section === "screenshots" ? "marketing" : section === "apps" ? "ops" : section, p_period: period }),
      section === "outreach" ? adminRpc("rocket_admin_outreach_first_batch", {}) : Promise.resolve(null),
      section === "ops" ? adminRpc("rocket_admin_claims", { p_claim: claimId }) : Promise.resolve(null),
      section === "outreach" ? adminRpc("rocket_admin_outreach_test_candidates", {}) : Promise.resolve(null),
      section === "metrics" ? adminRpc("rocket_admin_investor_metrics", {}) : Promise.resolve(null),
      section === "home" || section === "metrics" ? adminRpc("rocket_admin_commercial_metrics", {}) : Promise.resolve(null),
      section === "home" || section === "metrics" ? adminRpc("rocket_admin_discovery_journeys", { p_period: period }) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_acquisition_metrics", {}) : Promise.resolve(null),
      section === "home" || section === "metrics" ? adminRpc("rocket_admin_valuation_funnel", { p_period: period }) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_deal_financial_report", {}) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_seller_email_metrics", {}) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_founder_lifecycle_email_metrics", {}) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_mcp_metrics", {}) : Promise.resolve(null),
      section === "home" ? adminRpc("rocket_admin_verification_oauth_funnel", { p_days: 30 }) : Promise.resolve(null),
    ]);
    if (result.error) { setError(result.error.message.includes("Admin access denied") ? "Access denied. This workspace is limited to Rocket’s confirmed admin account." : result.error.message); return; }
    if (batch?.error) { setError(batch.error.message); return; }
    if (claims?.error) { setError(claims.error.message); return; }
    if (tests?.error) { setError(tests.error.message); return; }
    if (investorResult?.error) { setError(investorResult.error.message); return; }
    setToday(rows(batch?.data));
    setInternalTests(rows(tests?.data));
    setData({ ...obj(result.data), ...(claims ? { claims: claims.data } : {}) });
    setSnapshotLoadedAt(new Date().toISOString());
    setInvestor(investorResult ? obj(investorResult.data) : null);
    setCommercial(commercialResult && !commercialResult.error && commercialResult.data ? obj(commercialResult.data) : null);
    setJourneys(journeyResult && !journeyResult.error ? obj(journeyResult.data) : null);
    setAcquisitionMetrics(acquisitionResult && !acquisitionResult.error ? obj(acquisitionResult.data) : null);
    setValuationFunnel(valuationResult && !valuationResult.error ? obj(valuationResult.data) : null);
    setDealReport(dealResult && !dealResult.error ? dealResult.data as DealReport : null);
    setSellerEmail(sellerEmailResult && !sellerEmailResult.error ? obj(sellerEmailResult.data) : null);
    setFounderEmail(founderEmailResult && !founderEmailResult.error ? obj(founderEmailResult.data) : null);
    setVerificationFunnel(verificationResult && !verificationResult.error ? obj(verificationResult.data) : null);
    setMcpMetrics(mcpResult && !mcpResult.error ? obj(mcpResult.data) : null);
  }, [section, period, claimId]);
  useEffect(() => { refresh().catch((cause) => setError((cause as Error).message)); }, [refresh]);
  useEffect(() => {
    if (data && claimId) document.getElementById(`claim-${claimId}`)?.scrollIntoView({ block: "center" });
  }, [data, claimId]);
  const act = async (action: string, target: string | null, reason: string | null = null, payload: Row = {}) => {
    setBusy(true); setError("");
    const claimAction = ["approve_claim", "reject_claim", "request_claim_correction"].includes(action);
    if (claimAction) setClaimFeedback(null);
    try {
      const result = await adminRpc("rocket_admin_action", { p_action: action, p_target: target, p_reason: reason, p_payload: payload });
      if (result.error) throw new Error(result.error.message);
      await refresh();
      if (claimAction && target) {
        const message = action === "approve_claim" ? "Claim approved." : action === "reject_claim" ? "Claim rejected." : "Correction requested.";
        setClaimFeedback({ target, message, error: false });
        toast.success(message);
      }
    } catch (cause) {
      const message = (cause as Error).message;
      setError(message);
      if (claimAction && target) {
        setClaimFeedback({ target, message, error: true });
        toast.error(message);
      }
    } finally { setBusy(false); }
  };
  const sendInternalTest = async (queueId: string) => {
    setBusy(true); setError("");
    try {
      const { error: sendError } = await supabase.functions.invoke("rocket-founder-outreach-test", {
        body: { queue_id: queueId },
      });
      if (sendError) throw sendError;
      await refresh();
    } catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  };
  const sendNextBatch = async () => {
    setBusy(true); setError(""); setBatchResult("");
    let accepted = 0;
    try {
      // The server still checks eligibility, suppression, uniqueness and rate limits for each item.
      for (const row of today.slice(0, 10)) {
        const { error: sendError } = await supabase.functions.invoke("rocket-founder-outreach-test", {
          body: { queue_id: String(row.id) },
        });
        if (sendError) throw sendError;
        accepted++;
      }
      setBatchResult(`${accepted} invitation${accepted === 1 ? "" : "s"} accepted by the email provider.`);
      await refresh();
    } catch (cause) {
      setBatchResult(`${accepted} invitation${accepted === 1 ? "" : "s"} accepted before the batch stopped.`);
      await refresh();
      setError((cause as Error).message);
    } finally { setBusy(false); }
  };
  const setOutreachPaused = async (paused: boolean) => {
    setBusy(true); setError("");
    try {
      const result = await adminRpc("rocket_admin_set_outreach_pause", { p_paused: paused });
      if (result.error) throw new Error(result.error.message);
      await refresh();
    } catch (cause) { setError((cause as Error).message); } finally { setBusy(false); }
  };
  const reasonAction = (action: string, id: string, prompt: string) => {
    const reason = window.prompt(prompt);
    if (reason !== null) void act(action, id, reason);
  };
  const picks = rows(data?.picks).filter((row) => row.status === "featured");
  const candidates = rows(data?.candidates);
  const completedDeals = dealReport?.currencies.reduce((sum, row) => sum + row.completed_acquisitions, 0) ?? 0;
  const dealCurrencies = dealReport?.currencies.filter((row) => row.completed_acquisitions > 0) || [];
  const funnelCount = (name: string) => valuationFunnel ? Number(obj(valuationFunnel.stages)[name] ?? 0) : null;

  return <main className="rocket-admin">
    <header className="rocket-admin-heading"><div><p className="rocket-admin-eyebrow">Rocket operating system</p><h1>{section === "home" ? "Admin overview" : label(section)}</h1><p>Production data, explicit decisions, and auditable changes.</p></div>
      {(section === "home" || section === "metrics") && <div className="rocket-admin-heading-actions"><label>Period <select value={period} onChange={(event) => setPeriod(event.target.value as Period)}><option value="today">Today</option><option value="7d">7 days</option><option value="30d">30 days</option><option value="all">All time</option></select></label>
        {section === "home" && <button type="button" disabled={!data || !!error || data.period !== period || !snapshotLoadedAt} onClick={() => data && downloadAdminOverviewCsv(data, period, snapshotLoadedAt, commercial)}>Export CSV</button>}
      </div>}
    </header>
    <nav className="rocket-admin-tabs" aria-label="Admin sections">{sections.map((item) => <Link key={item.id} to={item.id === "home" ? "/admin" : `/admin/${item.id}`} className={section === item.id ? "active" : ""}>{item.label}</Link>)}</nav>
    {data && section === "apps" && <AdminAppDeletion onDeleted={refresh} />}
    {data && section === "developer-testing" && <AdminDeveloperTesting />}
    {data && section === "ops" && <AdminAcquisitionReview />}
    {data && section === "ops" && <Panel title="Escrow.com authentication"><AdminEscrowAuthDiagnostic /></Panel>}
    {data && section === "screenshots" && <AdminAppScreenshots />}
    {error && <p className="rocket-admin-error" role="alert">{error}</p>}
    {!data && !error && <div className="rocket-admin-loading" role="status" aria-label="Loading admin data"><div /><div /><div /><div /></div>}
    {data && (section === "home" || section === "metrics") && <>
      {section === "metrics" && <AdminInvestorMetrics data={investor} />}
      {section === "metrics" && <AdminCommercialMetrics data={commercial} />}
      <Panel title="Catalogue"><StatGrid data={obj(data.catalogue)} /><p className="mt-3 text-sm text-neutral-500">Active provider connections are current states, not proof of a recent successful sync. See Commercial metrics for connections synced in each window.</p></Panel>
      <Panel title="People"><StatGrid data={obj(data.users)} /></Panel>
      {section === "home" && <Panel title="Rocket MCP">
        {mcpMetrics ? <><StatGrid data={mcpMetrics} /><p className="mt-3 text-sm text-neutral-500">Connection usage counts connections used at least once, not individual tool calls. Drafts published counts drafts linked to a published app.</p></> : <Empty>MCP metrics are unavailable.</Empty>}
      </Panel>}
      <Panel title="Discovery"><StatGrid data={obj(data.discovery)} /></Panel>
      <Panel title="Sell My App funnel">
        <StatGrid data={{ valuation_page_viewed: funnelCount("valuation_page_viewed"),
          valuation_listing_started: funnelCount("valuation_listing_started"),
          valuation_listing_completed: funnelCount("valuation_listing_completed"),
          valuation_started: funnelCount("valuation_started"),
          valuation_completed: funnelCount("valuation_completed"),
          valuation_card_generated: funnelCount("valuation_card_generated"),
          valuation_signup_started: funnelCount("valuation_signup_started"),
          valuation_signup_completed: funnelCount("valuation_signup_completed"),
          valuation_draft_restored: funnelCount("valuation_draft_restored"),
          valuation_app_submitted: funnelCount("valuation_app_submitted"),
          valuation_ownership_verified: funnelCount("valuation_ownership_verified"),
          valuation_app_selected: funnelCount("valuation_app_selected"),
          valuation_stripe_connected: funnelCount("valuation_stripe_connected"),
          valuation_ga4_connected: funnelCount("valuation_ga4_connected"),
          valuation_saved: funnelCount("valuation_saved"),
          valuation_share_cta_clicked: funnelCount("valuation_share_cta_clicked"),
          valuation_shared: funnelCount("valuation_shared"),
          valuation_card_downloaded: funnelCount("valuation_card_downloaded"),
          valuation_link_copied: funnelCount("valuation_link_copied"),
          valuation_listing_published: funnelCount("valuation_listing_published"),
          completed_to_listing_started: valuationFunnel ? Number(valuationFunnel.completed_to_listing_started ?? 0) : null }} />
        <p className="mt-3 text-sm text-neutral-500">Counts are distinct browser sessions within the selected period, not unique people. “Listing Form Focused” records a field focus, not entered details. “Valuation → Listing” requires the events in that order in one session{valuationFunnel && typeof valuationFunnel.completion_to_listing_rate === "number" ? ` (${valuationFunnel.completion_to_listing_rate}% of valuation sessions)` : ""}. Share intent means a compose screen or copied post, not confirmed publication. A download start means the browser was asked to save a card, not proof of a saved file. Form completion and card generation were added after earlier events.</p>
      </Panel>
      <Panel title="Valuation card referrals">
        <StatGrid data={valuationFunnel?.sharing ? obj(valuationFunnel.sharing) : { referral_data: null }} />
        <p className="mt-3 text-sm text-neutral-500">Visits and later stages carry the valuation-card campaign label when attribution survives the journey. These are sessions, can include self or internal visits, and are not proof of a published social post. Unavailable historical tracking is not zero activity.</p>
      </Panel>
      <Panel title="Seller marketplace pipeline · Current snapshot">
        <StatGrid data={valuationFunnel?.current_pipeline ? obj(valuationFunnel.current_pipeline) : { pipeline_data: null }} />
        <p className="mt-3 text-sm text-neutral-500">These are current account drafts and marketplace records across all time, independent of the period above. Empty autosaved drafts are included in “Saved Account Drafts”; “Drafts With App Details” is the more useful intent signal. Unique people cannot be calculated from anonymous browser events. An ordinary app claim is not counted as a sale listing awaiting verification.</p>
      </Panel>
      <Panel title="Sell My App acquisition sources">
        <StatGrid data={valuationFunnel ? obj(valuationFunnel.sources) : { source_data: null }} />
        <p className="mt-3 text-sm text-neutral-500">Unattributed includes visits before source tracking. Sources are campaign categories; no referrer URLs or financial inputs are stored.</p>
      </Panel>
      <Panel title="Sell My App campaigns">
        <StatGrid data={valuationFunnel ? obj(valuationFunnel.campaigns) : { campaign_data: null }} />
      </Panel>
      {section === "home" && <Panel title="Seller activation emails">
        <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">Rollout: {sellerEmail ? String(sellerEmail.mode) : "Reporting unavailable"}. Eligible counts respect the rollout controls; zero while disabled does not mean there are no historical candidates.</p>
        <StatGrid data={{ eligible_drafts: sellerEmail?.eligible_drafts, eligible_verifications: sellerEmail?.eligible_verifications,
          sent: sellerEmail?.sent, delivered: sellerEmail?.delivered, clicked: sellerEmail?.clicked,
          drafts_completed: sellerEmail?.drafts_completed, domains_verified: sellerEmail?.domains_verified,
          listings_published: sellerEmail?.listings_published, unsubscribed: sellerEmail?.unsubscribed,
          bounced: sellerEmail?.bounced, complained: sellerEmail?.complained }} />
        <p className="mt-3 text-sm text-neutral-500">Downstream actions use existing campaign attribution and may be unavailable if a session loses its campaign. Opens are not used as a success metric.</p>
      </Panel>}
      {section === "home" && <Panel title="Founder progress emails">
        <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">Rollout: {founderEmail ? String(founderEmail.mode) : "Reporting unavailable"}. Day 0, 3 and 7 follow-ups require an explicit opt-in and remain disabled until approved.</p>
        {founderEmail && <p className="mb-3 text-xs text-neutral-500">Campaigns: {Object.entries(obj(founderEmail.campaign_controls)).map(([kind, enabled]) => `${label(kind)} ${enabled ? "enabled" : "disabled"}`).join(" · ")}</p>}
        <StatGrid data={{ opted_in: founderEmail?.opted_in, queued: founderEmail?.queued,
          sent: founderEmail?.sent, delivered: founderEmail?.delivered, clicked: founderEmail?.clicked,
          unsubscribed: founderEmail?.unsubscribed, bounced: founderEmail?.bounced,
          complained: founderEmail?.complained }} />
        {Object.entries(obj(founderEmail?.by_kind)).map(([kind, metrics]) =>
          <div key={kind} className="mt-4"><h4 className="mb-2 text-sm font-semibold">{label(kind)}</h4>
            <StatGrid data={obj(metrics)} /></div>)}
        <p className="mt-3 text-sm text-neutral-500">Post-click actions occurred within 14 days after an email click. They are directional, not proof that the email caused the action. Missing click webhooks make attribution unavailable; opens are not used.</p>
      </Panel>}
      {section === "home" && <Panel title="Verification authorization funnel · 30 days">
        {verificationFunnel ? Object.entries(obj(verificationFunnel.providers)).map(([provider, metrics]) =>
          <div key={provider} className="mt-4"><h4 className="mb-2 text-sm font-semibold">{provider === "ga4" ? "Google Analytics" : provider === "posthog" ? "PostHog" : "Stripe"}</h4>
            <StatGrid data={obj(metrics)} /></div>) : <Empty>Reporting unavailable until the database migration is deployed.</Empty>}
        <p className="mt-3 text-sm text-neutral-500">OAuth state rows record starts, consumption and expiry. Consumption can include disconnect invalidation; it does not prove a successful callback. Active, setup and attention counts reflect current status. Historical CTA impressions and clicks are unavailable.</p>
      </Panel>}
      {journeys && <Panel title="Discovery journeys">
        <StatGrid data={{ visits: journeys.visits, tab_sessions: journeys.tab_sessions, total_searches: journeys.total_searches, search_sessions: journeys.search_sessions, search_result_clicks: journeys.search_result_clicks, zero_result_searches: journeys.zero_result_searches, searches_without_clicks: journeys.searches_without_clicks, search_to_profile: journeys.search_to_profile, search_to_outbound: journeys.search_to_outbound }} />
        <JourneyCards data={rows(journeys.acquisition_sessions)} kind="acquisition" />
        <JourneyCards data={rows(journeys.surfaces)} kind="discovery" />
      </Panel>}
      {section === "home" && <Panel title="Apps for Sale">
        <StatGrid data={{ approved_listings: acquisitionMetrics?.approved_listings, pending_listings: acquisitionMetrics?.pending_listings }} />
        <div className="rocket-admin-stats mt-4">
          <div className="rocket-admin-stat">
            <div className="rocket-admin-stat-header"><span>Completed deals</span><img src="/rocket-email-logo.png" alt="" aria-hidden="true" /></div>
            <div className="rocket-admin-stat-figure"><span aria-hidden="true">🤝</span><strong>{dealReport ? completedDeals.toLocaleString() : "—"}</strong></div>
          </div>
          {(dealCurrencies.length ? dealCurrencies : [{ currency: "USD", completed_volume_minor: 0, average_transaction_minor: 0 }]).flatMap((row) => [
            <div className="rocket-admin-stat" key={`${row.currency}-volume`}>
              <div className="rocket-admin-stat-header"><span>Total marketplace sales · {row.currency}</span><img src="/rocket-email-logo.png" alt="" aria-hidden="true" /></div>
              <div className="rocket-admin-stat-figure"><span aria-hidden="true">💰</span><strong>{dealReport ? money(row.completed_volume_minor, row.currency) : "—"}</strong></div>
            </div>,
            <div className="rocket-admin-stat" key={`${row.currency}-average`}>
              <div className="rocket-admin-stat-header"><span>Average deal amount · {row.currency}</span><img src="/rocket-email-logo.png" alt="" aria-hidden="true" /></div>
              <div className="rocket-admin-stat-figure"><span aria-hidden="true">📊</span><strong>{dealReport ? money(row.average_transaction_minor, row.currency) : "—"}</strong></div>
            </div>,
          ])}
        </div>
      </Panel>}
      <Panel title="Developer growth loop"><StatGrid data={obj(data.growth)} /></Panel>
      <Panel title="Developer funnel"><StatGrid data={obj(data.funnel)} /></Panel>
      <Panel title="Needs attention"><StatGrid data={obj(data.attention)} /></Panel>
      <Panel title="Outreach"><StatGrid data={obj(data.outreach)} /></Panel>
    </>}
    {data && section === "ops" && <>
      <AdminMarketplaceOps />
      <Panel title={`Claims awaiting action · ${rows(data.claims).filter(row => row.status === "review").length} need review`}>
        <p className="rocket-admin-note">Approve or reject each request below. Approval marks an app as claimed, not domain verified, and never replaces an active owner.</p>
        {claimFeedback && !claimFeedback.error && <p role="status" className="rocket-admin-note">{claimFeedback.message}</p>}
        {rows(data.claims).length ? <div className="rocket-admin-list">{rows(data.claims).map(row => <article key={String(row.id)} id={`claim-${row.id}`} className={row.id === claimId ? "rocket-admin-claim-selected" : undefined}>
          <strong>{String(row.app_name)} · {String(row.status)}</strong>
          <p><a href={/^https?:\/\//i.test(String(row.app_url)) ? String(row.app_url) : undefined} target="_blank" rel="noopener noreferrer">{String(row.app_url)}</a></p>
          <p>Requester: {String(row.requester_name || "Rocket user")} · {String(row.requester_email)} · {String(row.user_id)}</p>
          <p>{String(row.method)} · Requested {when(row.created_at)}</p>
          {!!row.owner_conflict && <p className="rocket-admin-warning">An active owner exists. Approval is blocked; investigate the conflict.</p>}
          <p className="rocket-admin-evidence">Evidence: {String(row.evidence || "No additional evidence supplied.")}</p>
          <p>Review note: {String(row.review_reason || "None")}</p>
          {rows(row.decisions).map((decision, index) => <p key={index}>Audit: {String(decision.action)} · {String(decision.admin_user_id)} · {when(decision.created_at)} · {String(decision.reason)}</p>)}
          {rows(row.emails).map((email,index) => <p key={index}>Email {String(email.kind)}: {email.sent_at ? `accepted by Resend ${when(email.sent_at)}` : email.last_error ? String(email.last_error) : "queued"} · attempts {String(email.attempts)}</p>)}
          {claimFeedback && claimFeedback.target === row.id && claimFeedback.error && <p role="alert" className="rocket-admin-error">{claimFeedback.message}</p>}
          {["pending","review"].includes(String(row.status)) && <div className="rocket-admin-actions">
            <button disabled={busy || !!row.owner_conflict || !["manual_review","existing_relationship"].includes(String(row.method))} onClick={() => void act("approve_claim", String(row.id))}>Approve as claimed</button>
            <button disabled={busy} onClick={() => reasonAction("request_claim_correction",String(row.id),"What correction is required? (At least 10 characters.)")}>Request correction</button>
            <button disabled={busy} onClick={() => void act("reject_claim", String(row.id))}>Reject</button>
          </div>}
        </article>)}</div> : <Empty />}
      </Panel>
      <Panel title="Sync runs">{rows(data.sync_jobs).length ? <div className="rocket-admin-list">{rows(data.sync_jobs).map((row) => <article key={String(row.id)}><strong>{String(row.status)} · {when(row.started_at)}</strong><p>{count(row.received_count)} / {count(row.expected_count)} received · {count(row.imported_count)} newly imported · {count(row.ambiguous_count)} ambiguous</p>{Boolean(row.error) && <p className="rocket-admin-warning">{String(row.error)}</p>}</article>)}</div> : <Empty />}</Panel>
      <Panel title="Review reports">{rows(data.reports).length ? <div className="rocket-admin-list">{rows(data.reports).map((row) => <article key={String(row.id)}><strong>{String(row.review_status)} review</strong><p>{String(row.body)}</p><p>Report: {String(row.reason)}</p><div className="rocket-admin-actions"><button disabled={busy} onClick={() => reasonAction("hide_review", String(row.review_id), "Why should this review be hidden?")}>Hide review</button><button disabled={busy} onClick={() => void act("restore_review", String(row.review_id))}>Restore review</button></div></article>)}</div> : <Empty>No review reports.</Empty>}</Panel>
      <Panel title="Provider failures">{rows(data.provider_failures).length ? <div className="rocket-admin-list">{rows(data.provider_failures).map((row) => <article key={String(row.app_id)}><strong>{String(row.provider)} · {String(row.app_id)}</strong><p>{String(row.last_error || "Provider needs attention")}</p><p>Last successful: {when(row.last_successful_sync)}</p></article>)}</div> : <Empty />}</Panel>
      <Panel title="Website health">{rows(data.website_issues).length ? <div className="rocket-admin-list">{rows(data.website_issues).map((row) => <article key={String(row.app_id)}><strong>{String(row.name)} · {String(row.status)}</strong><p>Checked {when(row.checked_at)} · {count(row.consecutive_hard_failures)} consecutive hard failures</p></article>)}</div> : <Empty />}</Panel>
      <Panel title="Recent members">{rows(data.members).length ? <div className="rocket-admin-list">{rows(data.members).map((row) => <article key={String(row.id)}><strong>{String(row.email || "No email")}</strong><p>Joined {when(row.created_at)} · {row.email_confirmed_at ? "Confirmed" : "Unconfirmed"}</p></article>)}</div> : <Empty />}</Panel>
    </>}
    {data && section === "apps" && <Panel title="Recent apps">{rows(data.apps).length ? <div className="rocket-admin-list">{rows(data.apps).map((row) => <article key={String(row.id)}><strong><Link to={appUrl(row)}>{String(row.name)}</Link> · {row.is_public ? "Public" : "Hidden"}</strong><p>{String(row.claim_state)} · {String(row.website_status || "Unchecked")} · {count(row.source_count)} sources</p><div className="rocket-admin-actions"><button disabled={busy || !row.is_public} onClick={() => reasonAction("hide_app", String(row.id), "Objective reason for hiding this unclaimed app?")}>Hide</button><button disabled={busy || !!row.is_public} onClick={() => void act("restore_app", String(row.id))}>Restore</button></div></article>)}</div> : <Empty />}</Panel>}
    {data && section === "marketing" && <>
      <AdminRocket100 />
      <AdminSponsorships />
      <Panel title="Task collections">{picks.map(row => <div key={String(row.id)} className="mb-4"><strong>{String(row.name)}</strong><PickCollection appId={String(row.app_id)} /></div>)}</Panel>
      <p className="rocket-admin-note">Signals nominate candidates; only a deliberate Feature action creates a Rocket Pick. Private metrics are not used here.</p>
      <Panel title="Our picks">{picks.length ? <div className="rocket-admin-list">{picks.map((row) => <article key={String(row.id)}><strong><Link to={appUrl(row)}>{String(row.name)}</Link> · {String(row.placement)}</strong><p>{String(row.headline || "No editorial headline")}</p><button disabled={busy} onClick={() => void act("unfeature", String(row.app_id))}>Unfeature</button></article>)}</div> : <Empty>No picks yet.</Empty>}</Panel>
      <Panel title="Candidates from public Launch activity">{candidates.length ? <div className="rocket-admin-list">{candidates.map((row) => <article key={String(row.id)}><strong><Link to={appUrl(row)}>{String(row.name)}</Link></strong><p>{String(row.tagline || "No description")} · {Array.isArray(row.categories) ? row.categories.join(", ") : "Uncategorized"}</p><p>Signal: {String(row.signal_type || "New listing")} · public Launch votes: {count(row.net_votes)}</p><div className="rocket-admin-actions"><a href={String(row.website_url)} target="_blank" rel="noopener noreferrer">External app ↗</a><button disabled={busy || picks.some((pick) => pick.app_id === row.id)} onClick={() => { const headline = window.prompt("Optional factual headline for this Rocket Pick:") || ""; void act("feature", String(row.id), null, { placement: "standard", headline }); }}>Feature</button></div></article>)}</div> : <Empty />}</Panel>
      <AdminNewsletter />
    </>}
    {data && section === "outreach" && <>
      <p className="rocket-admin-note">Campaign mode: {String(obj(data.control).send_mode || "unknown")} · {obj(data.control).paused ? "Paused" : "Running"} · production authorization {obj(data.control).production_authorized ? "enabled" : "locked"}. Imported Launch contacts require documented outreach eligibility before any external send.</p>
      <Panel title="Queue status"><StatGrid data={Object.fromEntries(outreachStatuses.map((status) => [status, Number(obj(data.counts)[status] || 0)]))} /><button disabled={busy || Boolean(obj(data.control).paused)} onClick={() => void setOutreachPaused(true)}>Pause outreach</button>{obj(data.control).send_mode === "production" && <button disabled={busy || !obj(data.control).paused || !obj(data.control).production_authorized} onClick={() => void setOutreachPaused(false)}>Resume outreach</button>}</Panel>
      <Panel title="Internal acceptance test"><p className="rocket-admin-muted">Only explicitly allowlisted internal recipients can receive a test message while production sending is locked.</p>{internalTests.length ? <div className="rocket-admin-list">{internalTests.map((row) => <article key={String(row.id)}><strong>{String(row.app_name)}</strong><p>{String(row.recipient_email)} · Launch source {String(row.launch_product_id)}</p><button disabled={busy} onClick={() => void sendInternalTest(String(row.id))}>Send internal test invitation</button></article>)}</div> : <Empty>No internal test candidate is available.</Empty>}</Panel>
      <Panel title="First eligible batch"><p className="rocket-admin-muted">Up to 100 distinct reviewed recipients are shown. Each send is checked again by the server; a batch sends at most 10 and stops on the first failure.</p><button disabled={busy || !today.length || Boolean(obj(data.control).paused) || obj(data.control).send_mode !== "production" || !obj(data.control).production_authorized} onClick={() => void sendNextBatch()}>Send next eligible batch (up to 10)</button>{batchResult && <p role="status">{batchResult}</p>}{today.length ? <div className="rocket-admin-list">{today.map((row) => <article key={String(row.id)}><strong>{String(row.app_name)}</strong><p>{String(row.recipient_email)} · Launch source {String(row.launch_product_id)}</p><button disabled={busy} onClick={() => void act("skip_outreach", String(row.id))}>Skip</button></article>)}</div> : <Empty>No recipient has documented eligibility yet.</Empty>}</Panel>
      <Panel title="Founder queue">{rows(data.queue).length ? <div className="rocket-admin-list">{rows(data.queue).map((row) => <article key={String(row.id)}><strong>{String(row.recipient_email)} · {String(row.status)}</strong><p>App {String(row.app_id)} · {when(row.created_at)}</p><button disabled={busy || !["eligible","queued"].includes(String(row.status))} onClick={() => void act("skip_outreach", String(row.id))}>Skip</button></article>)}</div> : <Empty>No founder relationships imported yet. A private, read-only Launch founder credential and test claim flow are required before this queue is populated.</Empty>}</Panel>
    </>}
  </main>;
}
