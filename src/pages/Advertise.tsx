import { useEffect, useState } from "react";
import { Link, useSearchParams } from "@/lib/router-compat";
import SiteHeader from "@/components/SiteHeader";
import StripePaymentAttribution from "@/components/StripePaymentAttribution";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import { track } from "@/lib/analytics";
import { Check } from "lucide-react";

type AdType = "featured_app" | "category_sponsor" | "newsletter" | "combined";
type OwnedApp = { id: string; name: string; categories: string[] };
type Sponsorship = {
  id: string; sponsorship_type: AdType; target_app_id: string | null; target_category: string | null; homepage_slot_id: string | null; destination_url: string | null;
  custom_name?: string | null; custom_tagline?: string | null; custom_logo_url?: string | null; moderation_hold?: boolean;
  amount_cents: number; paid_amount_cents: number | null; status: string; stripe_payment_status: string; stripe_livemode: boolean;
  scheduled_start_at: string; scheduled_end_at: string;
  actual_start_at: string | null; actual_end_at: string | null;
  newsletter_fulfilled_at?: string | null;
  views?: number | null; clicks?: number | null;
};
type Quote = { available: boolean; reason?: string; start?: string; end?: string; amount_cents?: number };
type ReservedCheckout = { url: string; sponsorship_id: string; homepage_slot_id: string | null; start: string; end: string; checkout_expires_at: string; destination: string };
const offers = {
  featured_app: {
    title: "Featured App", price: "$49", duration: "7 days", button: "Feature an app",
    description: "Rotate your app across homepage Featured App positions and eligible public Rocket pages for 7 days.",
    bullets: [
      "7 days of website placement after verified payment",
      "Homepage Featured App rotation",
      "Placement on eligible public Rocket pages",
      "Shared rotation with equal chance of selection",
      "Placement views and ad clicks in My Advertising",
    ],
    details: "Placement is shared with other advertisers, with an equal chance of selection on each rotation. Sponsorships are clearly labelled and do not affect organic rankings or Rocket Picks. Traffic and sales are not guaranteed.",
  },
  category_sponsor: {
    title: "Category Sponsor", price: "$299", duration: "30 days", button: "Sponsor a category",
    description: "Sponsor a Rocket category for 30 days and reach people actively exploring apps in your space.",
    bullets: [
      "30 days in an eligible app category",
      "Reach people browsing apps in your category",
      "Shared rotation with other category sponsors",
      "Clearly labelled sponsored placement",
      "Placement views and ad clicks in My Advertising",
    ],
    details: "Shared rotation with other sponsors in your chosen category, with an equal chance of selection. Does not affect category rankings. Traffic and sales are not guaranteed.",
  },
  newsletter: {
    title: "Newsletter Sponsorship", price: "$149", duration: "one weekly issue", button: "Sponsor a newsletter issue",
    description: "Feature your app in one Rocket newsletter issue with a link to your Rocket profile or website.",
    bullets: [
      "Featured in one Rocket newsletter issue",
      "Link to your Rocket app profile or website",
      "Issue date and creative confirmed by email",
      "Clearly labelled sponsored feature",
    ],
    details: "The issue date and creative are confirmed by email after purchase. We limit outstanding newsletter placements. Sponsored content is clearly labelled. Opens, clicks, traffic and sales are not guaranteed.",
  },
  combined: {
    title: "Combined Package", price: "$199", duration: "30 days + one issue", button: "Book the combined package",
    description: "Get 30 days of shared Featured App rotation on Rocket plus one Rocket newsletter sponsorship.",
    bullets: [
      "30 days of shared Featured App rotation",
      "Homepage and eligible public page placements",
      "One Rocket newsletter issue",
      "Link to your Rocket app profile or website",
      "Clearly labelled sponsored placements",
    ],
    details: "Website placement starts after verified payment and rotates with other advertisers. The newsletter issue date and creative are confirmed by email. Both placements are labelled as sponsored and do not affect organic rankings. Traffic and sales are not guaranteed.",
  },
} as const;
const formatDate = (date: string) => new Date(date).toLocaleString(undefined, {
  year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
function validWebsiteUrl(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && Boolean(url.hostname.includes("."))
      && !url.username && !url.password && !url.port && value.length <= 2048
      && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value)
      && !host.startsWith(".") && !host.endsWith(".")
      && !/^(localhost|.*\.(localhost|local|internal|test|invalid))$/.test(host)
      && !/^\d+(?:\.\d+){3}$/.test(host) && !host.startsWith("[");
  } catch { return false; }
}
export default function Advertise() {
  const [searchParams] = useSearchParams();
  const checkoutResult = searchParams.get("checkout");
  const { user } = useAuth();
  const [apps, setApps] = useState<OwnedApp[]>([]);
  const [history, setHistory] = useState<Sponsorship[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [ready, setReady] = useState<Record<AdType, boolean>>({ featured_app: false, category_sponsor: false, newsletter: false, combined: false });
  const [type, setType] = useState<AdType | null>(null);
  const [appId, setAppId] = useState("");
  const [creativeMode, setCreativeMode] = useState<"app" | "custom">("app");
  const [customName, setCustomName] = useState("");
  const [customTagline, setCustomTagline] = useState("");
  const [customLogoUrl, setCustomLogoUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState("");
  const [destinationMode, setDestinationMode] = useState<"app" | "website">("app");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [reservedCheckout, setReservedCheckout] = useState<ReservedCheckout | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useDocumentMeta({
    title: "Advertise on Rocket",
    description: "Put your brand in front of developers and people discovering what to use next.",
    canonical: "https://tryrocket.ai/advertise",
  });

  useEffect(() => {
    track("advertise_page_viewed");
    void supabase.functions.invoke("rocket-advertising", { body: { action: "catalog" } })
      .then(({ data, error }) => {
        if (!error && data?.products) {
          setReady(Object.fromEntries(data.products.map((product: { type: AdType; ready: boolean }) =>
            [product.type, product.ready])) as Record<AdType, boolean>);
          setCategories(data.categories || []);
        }
      });

  }, []);
  useEffect(() => {
    if (!user) { setApps([]); setHistory([]); return; }
    void supabase.functions.invoke("rocket-advertising", { body: { action: "mine" } })
      .then(({ data, error }) => {
        if (error) { setError("Advertising details are temporarily unavailable."); return; }
        setApps(data?.apps || []);
        if (!data?.apps?.length) setCreativeMode("custom");
        setHistory(data?.sponsorships || []);
      });
  }, [user]);
  useEffect(() => {
    setQuote(null);
    setReservedCheckout(null);
    if (!user || !type || (creativeMode === "app" && !appId) ||
      (type === "category_sponsor" && !category)) return;
    let active = true;
    void supabase.functions.invoke("rocket-advertising", {
      body: { action: "quote", type, app_id: creativeMode === "app" ? appId : null,
        category: type === "category_sponsor" ? category : null,
        mode: "live" },
    }).then(({ data, error }) => {
      if (active) setQuote(error ? { available: false, reason: "Availability could not be checked" } : data?.quote || null);
    });
    return () => { active = false; };
  }, [user, type, appId, category, creativeMode]);
  const selectedApp = apps.find((app) => app.id === appId);
  const selectOffer = (next: AdType) => {
    setType(next); setAppId(""); setCategory(""); setDestinationMode("app"); setWebsiteUrl("");
    setCreativeMode(apps.length ? "app" : "custom");
    setCustomName(""); setCustomTagline(""); setCustomLogoUrl("");
    setError(""); setReservedCheckout(null);
    track(({ featured_app: "featured_app_selected", category_sponsor: "category_sponsor_selected",
      newsletter: "newsletter_sponsor_selected", combined: "combined_package_selected" } as const)[next]);
  };
  const uploadCreative = async (file: File) => {
    if (!user) return;
    setUploading(true); setError(""); setCustomLogoUrl(""); setReservedCheckout(null);
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5_242_880)
        throw new Error("Choose a JPG, PNG or WebP image under 5 MB.");
      const bitmap = await createImageBitmap(file);
      if (bitmap.width !== bitmap.height || bitmap.width < 256)
        throw new Error("Use a square image at least 256 × 256 pixels.");
      const canvas = document.createElement("canvas");
      canvas.width = 512; canvas.height = 512;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing is unavailable in this browser.");
      context.drawImage(bitmap, 0, 0, 512, 512);
      bitmap.close();
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!png || png.size > 5_242_880) throw new Error("The processed image is too large.");
      const path = `${user.id}/${crypto.randomUUID()}.png`;
      const bucket = supabase.storage.from("rocket-sponsor-creatives");
      const { error: uploadError } = await bucket.upload(path, png, { contentType: "image/png", upsert: false });
      if (uploadError) throw uploadError;
      setCustomLogoUrl(bucket.getPublicUrl(path).data.publicUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image upload failed.");
    } finally { setUploading(false); }
  };
  const checkout = async () => {
    if (!type || (creativeMode === "app" && !appId) || !quote?.available || pending || uploading
      || (creativeMode === "custom" && (!customName.trim() || !customLogoUrl || !validWebsiteUrl(websiteUrl)))
      || (creativeMode === "app" && destinationMode === "website" && !validWebsiteUrl(websiteUrl))) return;
    setPending(true); setError("");
    try {
      const { data, error: requestError } = await supabase.functions.invoke("rocket-advertising", {
        body: { action: "checkout", type, app_id: creativeMode === "app" ? appId : null,
          category: type === "category_sponsor" ? category : null,
          destination_url: creativeMode === "custom" || destinationMode === "website" ? websiteUrl : null,
          custom_name: creativeMode === "custom" ? customName.trim() : null,
          custom_tagline: creativeMode === "custom" ? customTagline.trim() : null,
          custom_logo_url: creativeMode === "custom" ? customLogoUrl : null, mode: "live" },
      });
      if (requestError || !data?.url || !/^https:\/\/checkout\.stripe\.com\//.test(data.url)
        || !data.start || !data.end || !data.checkout_expires_at)
        throw new Error("Checkout is unavailable. No payment was made.");
      setReservedCheckout({ url: data.url, sponsorship_id: data.sponsorship_id,
        homepage_slot_id: data.homepage_slot_id || null, start: data.start, end: data.end,
        checkout_expires_at: data.checkout_expires_at,
        destination: creativeMode === "custom" || destinationMode === "website"
          ? websiteUrl : `Rocket app page · ${selectedApp?.name || "App"}` });
      setPending(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout is unavailable. No payment was made.");
      setPending(false);
    }
  };

  return <div className="marketplace-page min-h-screen bg-[#f6f8fb] text-neutral-950">
    <SiteHeader />
    <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Advertise on Rocket</h1>
      <p className="mt-3 max-w-2xl text-lg text-neutral-600">Put your brand in front of developers and people discovering what to use next.</p>
      {checkoutResult === "complete" && <p role="status" className="mt-6 rounded-xl border border-sky-200 bg-sky-50 p-4 text-neutral-800">Checkout is complete. Your booking will appear in My Advertising after Stripe confirms payment. If you bought a newsletter placement, we’ll confirm its issue date and creative by email.</p>}
      {checkoutResult === "cancelled" && <p role="status" className="mt-6 rounded-xl border border-neutral-200 bg-white p-4 text-neutral-700">Checkout was cancelled. No new placement was booked.</p>}
      <div className="mt-9 grid gap-5 md:grid-cols-2">
        {(Object.keys(offers) as AdType[]).map((key) => <article key={key} className="rounded-3xl border border-neutral-200 bg-white p-7 shadow-sm sm:p-9">
          <p className="text-sm font-semibold uppercase tracking-wide text-sky-700">{offers[key].duration} · one-time</p>
          <h2 className="mt-3 text-2xl font-bold">{offers[key].title}</h2>
          <p className="mt-2 text-4xl font-bold">{offers[key].price}<span className="ml-2 text-base font-medium text-neutral-500">USD</span></p>
          <p className="mt-5 text-neutral-700">{offers[key].description}</p>
          <ul className="mt-6 space-y-3" aria-label={`${offers[key].title} includes`}>
            {offers[key].bullets.map((bullet) => <li key={bullet} className="flex items-start gap-3 text-sm leading-relaxed text-neutral-700">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sky-700" />
              <span>{bullet}</span>
            </li>)}
          </ul>
          <p className="mt-6 border-t border-neutral-100 pt-4 text-xs leading-relaxed text-neutral-500">{offers[key].details}</p>
          {user ? <button className="mt-7 min-h-11 rounded-xl bg-[#167ac6] px-5 font-semibold text-white hover:bg-[#1268aa] disabled:cursor-not-allowed disabled:opacity-50"
            onClick={() => selectOffer(key)} disabled={!ready[key]}>
              {ready[key] ? offers[key].button : "Booking unavailable"}</button>
            : <Link to="/login?next=%2Fadvertise" className="mt-7 inline-flex min-h-11 items-center rounded-xl bg-[#167ac6] px-5 font-semibold text-white hover:bg-[#1268aa]">Sign in to book</Link>}
        </article>)}
      </div>
      {user && type && <section className="mt-8 rounded-3xl border border-neutral-200 bg-white p-7 sm:p-9" aria-labelledby="booking-title">
        <h2 id="booking-title" className="text-2xl font-bold">Book {offers[type].title}</h2>
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Ad type</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer gap-3 rounded-xl border border-neutral-300 p-4 text-sm">
              <input type="radio" name="creative-mode" checked={creativeMode === "app"} disabled={!apps.length}
                onChange={() => { setCreativeMode("app"); setCategory(""); setReservedCheckout(null); }} />
              <span><strong>Use an existing Rocket app</strong><span className="block text-neutral-600">Promote an app you own on Rocket</span></span>
            </label>
            <label className="flex cursor-pointer gap-3 rounded-xl border border-neutral-300 p-4 text-sm">
              <input type="radio" name="creative-mode" checked={creativeMode === "custom"}
                onChange={() => { setCreativeMode("custom"); setCategory(""); setReservedCheckout(null); }} />
              <span><strong>Create a custom ad</strong><span className="block text-neutral-600">Bring your own creative and HTTPS URL</span></span>
            </label>
          </div>
        </fieldset>
        {creativeMode === "app" && <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Your eligible app
            <select value={appId} onChange={(event) => { setAppId(event.target.value); setCategory(""); setReservedCheckout(null); }} className="mt-2 min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3">
              <option value="">Select an app</option>{apps.map((app) => <option key={app.id} value={app.id}>{app.name}</option>)}
            </select>
          </label>
          {type === "category_sponsor" && <label className="text-sm font-semibold">Category
            <select value={category} onChange={(event) => { setCategory(event.target.value); setReservedCheckout(null); }} className="mt-2 min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3">
              <option value="">Select a category</option>{(selectedApp?.categories || []).map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>}
        </div>}
        {creativeMode === "custom" && <div className="mt-5 grid gap-4">
          <label className="text-sm font-semibold">Custom icon · square JPG, PNG or WebP, at least 256 × 256
            <input type="file" accept="image/jpeg,image/png,image/webp" className="mt-2 block w-full text-sm"
              onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCreative(file); event.target.value = ""; }} />
          </label>
          {uploading && <p role="status" className="text-sm text-neutral-600">Uploading image…</p>}
          {customLogoUrl && <img src={customLogoUrl} alt="Custom ad icon preview" className="size-20 rounded-xl object-cover" />}
          <label className="text-sm font-semibold">Custom title
            <input value={customName} maxLength={80} onChange={(event) => { setCustomName(event.target.value); setReservedCheckout(null); }}
              placeholder="Your brand or product" className="mt-2 min-h-11 w-full rounded-lg border border-neutral-300 px-3" />
          </label>
          <label className="text-sm font-semibold">Custom description <span className="font-normal text-neutral-500">(optional)</span>
            <textarea value={customTagline} maxLength={180} onChange={(event) => { setCustomTagline(event.target.value); setReservedCheckout(null); }}
              placeholder="A short line about your offer" className="mt-2 min-h-24 w-full rounded-lg border border-neutral-300 p-3" />
          </label>
          {type === "category_sponsor" && <label className="text-sm font-semibold">Category
            <select value={category} onChange={(event) => { setCategory(event.target.value); setReservedCheckout(null); }}
              className="mt-2 min-h-11 w-full rounded-lg border border-neutral-300 bg-white px-3">
              <option value="">Select a category</option>{categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>}
          <p className="text-sm text-neutral-600">Custom website ads are reviewed before display. Your full placement period starts when the creative is approved. Newsletter dates and creative are confirmed by email.</p>
        </div>}
        {creativeMode === "app" && appId && <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Where should the ad link?</legend>
          <div className="mt-2 flex flex-wrap gap-5 text-sm">
            <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="ad-destination" checked={destinationMode === "app"}
              onChange={() => { setDestinationMode("app"); setReservedCheckout(null); }} />Rocket app page</label>
            <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="ad-destination" checked={destinationMode === "website"}
              onChange={() => { setDestinationMode("website"); setReservedCheckout(null); }} />Website URL</label>
          </div>
        </fieldset>}
        {(creativeMode === "custom" || (appId && destinationMode === "website")) && <label className="mt-4 block max-w-xl text-sm font-semibold">Destination URL
          <input type="url" inputMode="url" maxLength={2048} value={websiteUrl}
            onChange={(event) => { setWebsiteUrl(event.target.value); setReservedCheckout(null); }}
            placeholder="https://yoursite.com" aria-invalid={Boolean(websiteUrl && !validWebsiteUrl(websiteUrl))}
            className="mt-2 min-h-11 w-full rounded-lg border border-neutral-300 px-3" />
          <span className="mt-1 block font-normal text-neutral-500">Use a public HTTPS page you control.</span>
        </label>}
        {quote && !quote.available && <p className="mt-5 text-amber-800">{quote.reason || "This slot is temporarily unavailable."}</p>}
        {quote?.available && quote.start && quote.end && <div className="mt-6 rounded-xl bg-sky-50 p-5 text-sm text-neutral-800">
          <p><strong>Placement:</strong> {type === "featured_app" ? "Shared rotation on the homepage and eligible public pages"
            : type === "combined" ? "30-day shared Featured App rotation plus one newsletter issue"
            : type === "newsletter" ? "One Rocket newsletter issue" : `Shared sponsor rotation in ${category}`}</p>
          <p className="mt-1"><strong>Creative:</strong> {creativeMode === "custom" ? customName || "Enter a title" : selectedApp?.name}</p>
          <p className="mt-1"><strong>Ad destination:</strong> {creativeMode === "custom" || destinationMode === "website" ? websiteUrl || "Enter a website URL" : "Rocket app page"}</p>
          {type !== "newsletter" && (creativeMode === "custom"
            ? <p className="mt-1">Website placement begins after payment and creative review, for the full purchased period.</p>
            : <><p className="mt-1"><strong>Website placement starts:</strong> {formatDate(quote.start)}</p>
              <p className="mt-1"><strong>Website placement ends:</strong> {formatDate(quote.end)}</p></>)}
          {(type === "newsletter" || type === "combined") && <p className="mt-1"><strong>Newsletter:</strong> One issue; date and creative confirmed by email after purchase.</p>}
          <p className="mt-1"><strong>Due:</strong> {offers[type].price} USD, one-time</p>
          <p className="mt-3 text-neutral-600">Availability is confirmed again at checkout. Website placement starts only after verified payment{creativeMode === "custom" ? " and creative review" : ""}.</p>
          {!reservedCheckout && <div className="mt-4 flex flex-wrap items-center gap-4">
            <button onClick={checkout} disabled={pending || uploading || !ready[type] ||
            (creativeMode === "app" && !appId) || (creativeMode === "custom" && (!customName.trim() || !customLogoUrl || !validWebsiteUrl(websiteUrl))) ||
            (creativeMode === "app" && destinationMode === "website" && !validWebsiteUrl(websiteUrl))}
              className="min-h-11 rounded-xl bg-[#167ac6] px-5 font-semibold text-white disabled:opacity-50">{pending ? "Preparing payment…" : "Proceed to Payment"}</button>
            <StripePaymentAttribution />
          </div>}
        </div>}
        {reservedCheckout && <div className="mt-5 rounded-xl border border-sky-200 bg-white p-5 text-sm">
          <p className="font-semibold">Final booking review</p>
          <p className="mt-2">{creativeMode === "custom" ? customName : selectedApp?.name} · {offers[type].title}</p>
          <p className="mt-1">Ad destination: {reservedCheckout.destination}</p>
          {type !== "newsletter" && <p className="mt-1">{creativeMode === "custom"
            ? "Website placement: full purchased period after creative approval"
            : `Website placement: ${formatDate(reservedCheckout.start)} – ${formatDate(reservedCheckout.end)}`}</p>}
          {(type === "newsletter" || type === "combined") && <p className="mt-1">Newsletter issue date and creative confirmed by email after purchase.</p>}
          <p className="mt-1">{offers[type].price} USD, one-time. Stripe checkout expires {formatDate(reservedCheckout.checkout_expires_at)}.</p>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button onClick={() => { track("sponsorship_checkout_started", { sponsorship_type: type,
              sponsorship_id: reservedCheckout.sponsorship_id, slot_id: reservedCheckout.homepage_slot_id,
              placement_type: type === "category_sponsor" ? "category" : type === "newsletter" ? "newsletter" : "homepage",
              occurred_at: new Date().toISOString() }); window.location.assign(reservedCheckout.url); }}
              className="min-h-11 rounded-xl bg-[#167ac6] px-5 font-semibold text-white">Open Stripe Checkout</button>
            <StripePaymentAttribution />
          </div>
        </div>}
        {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
      </section>}
      {user && <section className="mt-10" aria-labelledby="my-advertising">
        <h2 id="my-advertising" className="text-2xl font-bold">My Advertising</h2>
        {history.length ? <div className="mt-4 grid gap-3">{history.map((item) => {
          const app = apps.find((owned) => owned.id === item.target_app_id);
          return <div key={item.id} className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{offers[item.sponsorship_type].title} · {app?.name || item.custom_name || "App"}{item.target_category ? ` · ${item.target_category}` : ""}</h3><span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold capitalize">{item.status}</span></div>
            <p className="mt-2 text-sm text-neutral-600">${((item.paid_amount_cents ?? item.amount_cents) / 100).toFixed(2)} USD · {item.stripe_payment_status}</p>
            {item.sponsorship_type !== "newsletter" && <p className="mt-1 text-sm text-neutral-600">Website placement: {item.custom_name && item.moderation_hold
              ? "Awaiting creative review" : `${formatDate(item.actual_start_at || item.scheduled_start_at)} – ${formatDate(item.actual_end_at || item.scheduled_end_at)}`}</p>}
            {(item.sponsorship_type === "newsletter" || item.sponsorship_type === "combined") && <p className="mt-1 text-sm text-neutral-600">Newsletter: {item.newsletter_fulfilled_at ? `Published ${formatDate(item.newsletter_fulfilled_at)}` : "Awaiting issue scheduling and publication"}</p>}
            <p className="mt-1 break-all text-sm text-neutral-600">Ad destination: {item.destination_url || "Rocket app page"}</p>
            {item.stripe_payment_status === "paid" && item.sponsorship_type !== "newsletter" && <div className="mt-4 flex flex-wrap gap-6 border-t border-neutral-100 pt-4" aria-label="Sponsored placement performance">
              {item.views === null || item.clicks === null
                ? <p className="text-sm text-neutral-500">Performance is temporarily unavailable.</p>
                : <><p className="text-sm text-neutral-600"><span className="block text-xl font-bold text-neutral-950">{(item.views ?? 0).toLocaleString()}</span>Placement views</p>
                  <p className="text-sm text-neutral-600"><span className="block text-xl font-bold text-neutral-950">{(item.clicks ?? 0).toLocaleString()}</span>Ad clicks</p></>}
            </div>}
            {app && <Link to={`/apps/${item.target_app_id}`} className="mt-2 inline-block text-sm font-semibold text-sky-700 hover:underline">View app</Link>}
          </div>;
        })}</div> : <p className="mt-3 text-neutral-600">No advertising purchases yet.</p>}
        {history.some((item) => item.stripe_payment_status === "paid") && <p className="mt-3 text-xs text-neutral-500">Views count when a sponsored placement is at least half visible. Totals are daily-deduplicated estimates; activity before reporting began is not included.</p>}
      </section>}
    </main>
  </div>;
}
