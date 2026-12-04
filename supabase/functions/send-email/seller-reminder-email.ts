type RpcClient = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};
type Layout = (data: {
  title: string; preheader?: string; bodyHtml: string; ctaLabel: string; ctaUrl: string; footer: string;
}) => string;
type Reminder = {
  id: string;
  kind: "seller_draft" | "domain_verification";
  recipient: string;
  app_id: string | null;
  unsubscribe_token: string;
};

export function sellerReminderContent(job: Reminder) {
  if (!/^[0-9a-f]{64}$/.test(job.unsubscribe_token)) throw new Error("Invalid unsubscribe token");
  const unsubscribeUrl = `https://tryrocket.ai/email/unsubscribe?kind=seller&token=${job.unsubscribe_token}`;
  const footer = `You received this because you started selling or verifying an app on Rocket. <a href="${unsubscribeUrl}">Stop seller reminders</a>. Account and transaction emails are unaffected.`;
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
      bodyHtml: "<p>Verify ownership of your app to unlock Rocket’s verified owner features and take the next step towards listing your software for sale.</p>",
      text: `Verify ownership of your app to unlock Rocket’s verified owner features and take the next step towards listing your software for sale.\n\nVerify my app: ${ctaUrl}\n\nStop seller reminders: ${unsubscribeUrl}`,
      ctaLabel: "Verify my app",
      ctaUrl,
      footer,
      unsubscribeUrl,
    };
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
