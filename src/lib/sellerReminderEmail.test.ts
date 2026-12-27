import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverSellerReminderEmail, sellerReminderContent } from "../../supabase/functions/send-email/seller-reminder-email";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const appId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const token = "c".repeat(64);
const unsubscribe = "d".repeat(64);
const job = { id, kind: "seller_draft" as const, recipient: "internal@example.com", app_id: null, unsubscribe_token: unsubscribe };
const layout = ({ title, ctaUrl }: { title: string; ctaUrl: string }) => `${title} ${ctaUrl}`;

afterEach(() => vi.unstubAllGlobals());

describe("seller reminder email", () => {
  it("links a saved draft to the existing sell page without private data", () => {
    const content = sellerReminderContent(job);
    expect(content.title).toBe("Ready to sell your app?");
    expect(content.ctaLabel).toBe("Complete my listing");
    expect(content.ctaUrl).toBe("https://tryrocket.ai/sell?utm_source=rocket&utm_medium=email&utm_campaign=seller_draft_reminder");
    expect(content.text).toContain("\n\nComplete my listing:");
    expect(content.text).not.toContain("internal@example.com");
  });

  it("returns to the verification flow without exposing an expired challenge", () => {
    const content = sellerReminderContent({ ...job, kind: "domain_verification", app_id: appId });
    expect(content.title).toBe("Verify your app on Rocket");
    expect(content.ctaUrl).toContain(`/apps/add?app=${appId}`);
    expect(content.ctaUrl).not.toContain("token=");
    expect(content.bodyHtml).toContain("manage your app profile");
    expect(content.bodyHtml).not.toMatch(/sell|sale|listing/i);
  });

  it.each([
    ["no_claimed_app", "/submit", "Submit my app"],
    ["unverified_domain", `/apps/add?app=${appId}`, "Verify my app"],
    ["no_revenue", `/my-apps/${appId}/revenue`, "Connect revenue"],
    ["no_traffic", `/my-apps/${appId}/analytics`, "Connect analytics"],
    ["valuation_no_listing", "/sell", "Start my sale listing"],
  ] as const)("links %s to the next action with a separate unsubscribe", (kind, path, label) => {
    const content = sellerReminderContent({ ...job, kind, app_id: appId, app_name: "My <App>" });
    expect(content.ctaUrl).toContain(path);
    expect(content.ctaUrl).toContain(`utm_campaign=founder_${kind}`);
    expect(content.ctaLabel).toBe(label);
    expect(content.unsubscribeUrl).toContain("kind=lifecycle");
    expect(content.bodyHtml).not.toContain("<App>");
    expect(content.text).not.toMatch(/revenue amount|valuation amount|\$\d+/i);
  });

  it("requires an app for app-specific journeys", () => {
    expect(() => sellerReminderContent({ ...job, kind: "no_revenue", app_id: null })).toThrow();
  });

  it.each([0, 3, 7] as const)("previews a distinct consent-gated day %s email", (stage) => {
    const content = sellerReminderContent({ ...job, kind: "no_traffic", app_id: appId,
      app_name: "Sample <App>", lifecycle_stage: stage });
    expect(content.ctaUrl).toContain(`utm_content=day_${stage}`);
    expect(content.ctaUrl).toContain(`/my-apps/${appId}/analytics`);
    expect(content.unsubscribeUrl).toContain("kind=lifecycle");
    expect(content.bodyHtml).toContain("Sample &lt;App&gt;");
    expect(content.bodyHtml).not.toContain("Sample <App>");
  });

  it("rejects unexpected journey stages before sending", () => {
    expect(() => sellerReminderContent({ ...job, kind: "no_traffic", app_id: appId,
      lifecycle_stage: 2 as 0 })).toThrow("Invalid lifecycle stage");
  });

  it("does not send when the queue lease is cancelled or unauthorized", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await deliverSellerReminderEmail({ rpc }, { event_id: id, dispatch_token: token }, "key", "Rocket <hello@tryrocket.ai>", layout)).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect((await deliverSellerReminderEmail({ rpc }, { event_id: id, dispatch_token: "bad" }, "key", "from", layout)).status).toBe(401);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("uses native Resend idempotency and records one sent result", async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: job, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: "resend-1" }) });
    vi.stubGlobal("fetch", fetchMock);
    const result = await deliverSellerReminderEmail({ rpc }, { event_id: id, dispatch_token: token }, "key", "Rocket <hello@tryrocket.ai>", layout);
    expect(result.status).toBe(200);
    const request = fetchMock.mock.calls[0][1] as RequestInit;
    expect((request.headers as Record<string, string>)["Idempotency-Key"]).toBe(`rocket-seller-reminder/${id}`);
    const body = JSON.parse(request.body as string);
    expect(body.to).toEqual(["internal@example.com"]);
    expect(body.headers["List-Unsubscribe"]).toContain("kind=seller");
    expect(rpc).toHaveBeenLastCalledWith("finish_seller_reminder", expect.objectContaining({ p_resend_id: "resend-1" }));
  });
});
