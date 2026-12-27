type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};
type Layout = (data: {
  title: string; preheader?: string; bodyHtml: string; ctaLabel: string; ctaUrl: string; footer: string;
}) => string;
type Reminder = {
  id: string;
  kind: "seller_draft" | "domain_verification" | "no_claimed_app" | "unverified_domain" |
    "no_revenue" | "no_traffic" | "valuation_no_listing";
  recipient: string;
  app_id: string | null;
  app_name?: string | null;
  lifecycle_stage?: 0 | 3 | 7;
  unsubscribe_token: string;
};

const lifecycleKinds = new Set(["no_claimed_app", "unverified_domain", "no_revenue", "no_traffic", "valuation_no_listing"]);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] || char);

export function sellerReminderContent(job: Reminder) {
  if (!/^[0-9a-f]{64}$/.test(job.unsubscribe_token)) throw new Error("Invalid unsubscribe token");
  const unsubscribeUrl = `https://tryrocket.ai/email/unsubscribe?kind=seller&token=${job.unsubscribe_token}`;
  const footer = `You received this because you started selling or verifying an app on Rocket. <a href="${unsubscribeUrl}">Stop seller and verification reminders</a>. Account and transaction emails are unaffected.`;
  if (job.kind === "seller_draft") {
    const ctaUrl = "https://tryrocket.ai/sell?utm_source=rocket&utm_medium=email&utm_campaign=seller_draft_reminder";
    return {
      title: "Ready to sell your app?",
      preheader: "Complete your saved Rocket listing.",
      bodyHtml: "<p>You’ve already taken the first step towards selling your app on Rocket.</p><p>Complete your listing to help potential buyers discover what you’ve built.</p>",
      text: `You’ve already taken the first step towards selling your app on Rocket.\n\nComplete your listing to help potential buyers discover what you’ve built.\n\nComplete my listing: ${ctaUrl}\n\nStop seller reminders: ${unsubscribeUrl}`,
      ctaLabel: "Complete my listing",
      ctaUrl,
      footer,
      unsubscribeUrl,
    };
  }
  if (job.kind === "domain_verification" && job.app_id && /^[0-9a-f-]{36}$/i.test(job.app_id)) {
    const ctaUrl = `https://tryrocket.ai/apps/add?app=${encodeURIComponent(job.app_id)}&utm_source=rocket&utm_medium=email&utm_campaign=domain_verification_reminder`;
    return {
      title: "Verify your app on Rocket",
      preheader: "Continue your app ownership verification.",
      bodyHtml: "<p>Verify ownership of your app to unlock Rocket’s verified owner features and manage your app profile.</p>",
      text: `Verify ownership of your app to unlock Rocket’s verified owner features and manage your app profile.\n\nVerify my app: ${ctaUrl}\n\nStop seller and verification reminders: ${unsubscribeUrl}`,
      ctaLabel: "Verify my app",
      ctaUrl,
      footer,
      unsubscribeUrl,
    };
  }
  if (lifecycleKinds.has(job.kind)) {
    const stage = job.lifecycle_stage ?? 0;
    if (![0, 3, 7].includes(stage)) throw new Error("Invalid lifecycle stage");
    const validApp = job.app_id && /^[0-9a-f-]{36}$/i.test(job.app_id);
    const appName = job.app_name?.replace(/[\r\n\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120) || "your app";
    const safeName = escapeHtml(appName);
    const campaign = `founder_${job.kind}`;
    const path = job.kind === "no_claimed_app" ? "/submit"
      : job.kind === "valuation_no_listing" ? "/sell"
      : job.kind === "unverified_domain" && validApp ? `/apps/add?app=${encodeURIComponent(job.app_id!)}`
      : job.kind === "no_revenue" && validApp ? `/my-apps/${encodeURIComponent(job.app_id!)}/revenue`
      : job.kind === "no_traffic" && validApp ? `/my-apps/${encodeURIComponent(job.app_id!)}/analytics`
      : null;
    if (!path) throw new Error("Invalid lifecycle reminder app");
    const ctaUrl = new URL(path, "https://tryrocket.ai");
    ctaUrl.searchParams.set("utm_source", "rocket");
    ctaUrl.searchParams.set("utm_medium", "email");
    ctaUrl.searchParams.set("utm_campaign", campaign);
    ctaUrl.searchParams.set("utm_content", `day_${stage}`);
    const unsubscribeUrl = `https://tryrocket.ai/email/unsubscribe?kind=lifecycle&token=${job.unsubscribe_token}`;
    const content = job.kind === "no_claimed_app"
      ? { title: "Put your app on Rocket", bodyHtml: "<p>Your Rocket account is ready. Add an app so people can discover what you’ve built and you can manage its profile.</p>",
          plain: "Your Rocket account is ready. Add an app so people can discover what you’ve built and you can manage its profile.", label: "Submit my app" }
      : job.kind === "unverified_domain"
      ? { title: "Verify your app on Rocket", bodyHtml: `<p>You’ve claimed ${safeName}. Verify its domain to unlock owner features and manage its profile.</p>`,
          plain: `You’ve claimed ${appName}. Verify its domain to unlock owner features and manage its profile.`, label: "Verify my app" }
      : job.kind === "no_revenue"
      ? { title: "Connect your app’s revenue", bodyHtml: `<p>Connect a supported revenue source for ${safeName} to show verified business performance where you choose.</p>`,
          plain: `Connect a supported revenue source for ${appName} to show verified business performance where you choose.`, label: "Connect revenue" }
      : job.kind === "no_traffic"
      ? { title: "Connect your app’s traffic", bodyHtml: `<p>Connect a supported analytics source for ${safeName} to verify its traffic and build trust in its profile.</p>`,
          plain: `Connect a supported analytics source for ${appName} to verify its traffic and build trust in its profile.`, label: "Connect analytics" }
      : { title: "Ready to list your app for sale?", bodyHtml: `<p>You explored what ${safeName} could be worth. If selling is right for you, you can start a private sale draft and review it before publishing.</p>`,
          plain: `You explored what ${appName} could be worth. If selling is right for you, you can start a private sale draft and review it before publishing.`, label: "Start my sale listing" };
    const followup = stage === 0 ? null : job.kind === "no_claimed_app"
      ? { title: stage === 3 ? "Show people what you've built" : "Your app belongs on Rocket",
          html: "<p>Add your app to Rocket so people can discover it and you can manage its profile.</p>",
          plain: "Add your app to Rocket so people can discover it and you can manage its profile." }
      : job.kind === "unverified_domain"
      ? { title: stage === 3 ? `Finish verifying ${appName}` : `Manage ${appName} as its verified owner`,
          html: `<p>Verify the domain for ${safeName} to unlock owner features and manage its profile.</p>`,
          plain: `Verify the domain for ${appName} to unlock owner features and manage its profile.` }
      : job.kind === "no_revenue"
      ? { title: stage === 3 ? `Show verified revenue for ${appName}` : `Connect revenue for ${appName}`,
          html: `<p>Connect a supported revenue source for ${safeName}. You choose whether verified metrics appear publicly.</p>`,
          plain: `Connect a supported revenue source for ${appName}. You choose whether verified metrics appear publicly.` }
      : job.kind === "no_traffic"
      ? { title: stage === 3 ? `Verify traffic for ${appName}` : `Connect analytics for ${appName}`,
          html: `<p>Connect analytics for ${safeName} to verify its traffic. Your metrics stay private until you choose to share them.</p>`,
          plain: `Connect analytics for ${appName} to verify its traffic. Your metrics stay private until you choose to share them.` }
      : { title: stage === 3 ? `Take the next step with ${appName}` : `Ready to list ${appName} for sale?`,
          html: `<p>If you decide to sell ${safeName}, you can start a private draft and review it before publishing.</p>`,
          plain: `If you decide to sell ${appName}, you can start a private draft and review it before publishing.` };
    const footer = `You opted in to Rocket founder progress emails. <a href="${unsubscribeUrl}">Stop founder progress emails</a>. Account and transaction emails are unaffected.`;
    return { title: followup?.title || content.title, preheader: "Continue your Rocket founder journey.",
      bodyHtml: followup?.html || content.bodyHtml,
      text: `${followup?.plain || content.plain}\n\n${content.label}: ${ctaUrl.toString()}\n\nStop founder progress emails: ${unsubscribeUrl}`,
      ctaLabel: content.label, ctaUrl: ctaUrl.toString(), footer, unsubscribeUrl };
  }
  throw new Error("Invalid seller reminder kind or app");
}

export async function deliverSellerReminderEmail(
  db: RpcClient,
  input: { event_id?: string; dispatch_token?: string },
  key: string,
  from: string,
  layout: Layout,
) {
  if (!/^[0-9a-f-]{36}$/i.test(input.event_id || "") || !/^[0-9a-f]{64}$/.test(input.dispatch_token || ""))
    return { status: 401, body: { error: "Unauthorized" } };
  const args = { p_id: input.event_id, p_token: input.dispatch_token };
  const lease = await db.rpc("lease_seller_reminder", args);
  if (lease.error) return { status: 503, body: { error: "Queue unavailable" } };
  if (!lease.data) return { status: 401, body: { error: "Unauthorized or no longer eligible" } };
  const job = lease.data as Reminder;
  try {
    const content = sellerReminderContent(job);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `rocket-seller-reminder/${job.id}`,
      },
      body: JSON.stringify({
        from, to: [job.recipient], subject: content.title,
        html: layout(content), text: content.text,
        headers: { "List-Unsubscribe": `<${content.unsubscribeUrl}>` },
        tags: [{ name: "category", value: "rocket_seller_reminder" }, { name: "kind", value: job.kind }],
      }),
    });
    const result = await response.json();
    if (!response.ok || !result.id) throw new Error(`Resend HTTP ${response.status}`);
    const ack = await db.rpc("finish_seller_reminder", { ...args, p_resend_id: result.id, p_error: null });
    if (ack.error) throw new Error("Queue acknowledgement failed");
    return { status: 200, body: { ok: true } };
  } catch {
    await db.rpc("finish_seller_reminder", { ...args, p_resend_id: null, p_error: "Delivery failed; scheduled retry" });
    return { status: 503, body: { error: "Delivery queued for retry" } };
  }
}
