import { describe, expect, it } from "vitest";
import { evaluateBeehiivHygiene, type HygieneInput } from "./beehiivHygiene";

const editions = [1, 2, 3].map((n) => ({
  id: `weekly-${n}`, sentAt: `2026-12-${String(28 - n * 7).padStart(2, "0")}T12:00:00Z`,
  regular: true, testSend: false,
}));
const subscriber = (email: string, overrides: Partial<HygieneInput["subscriptions"][number]> = {}) => ({
  id: email, email, status: "active", subscribedAt: "2026-10-01T00:00:00Z",
  tier: "free" as const, tags: [], ...overrides,
});
const input = (): HygieneInput => ({
  now: "2027-01-01T00:00:00Z", subscriptions: [subscriber("reader@site.com")],
  editions,
  engagement: Object.fromEntries(editions.map((e) => [e.id, [{
    email: "reader@site.com", status: "delivered", opens: 0, clicks: 0,
  }]])),
});

describe("Beehiiv subscriber hygiene eligibility", () => {
  it("requires three individually received regular editions with no opens or clicks", () => {
    const data = input();
    data.maximumRemovalPercent = 100;
    expect(evaluateBeehiivHygiene(data).eligibleIds).toEqual(["reader@site.com"]);
    data.engagement[editions[0].id] = [];
    expect(evaluateBeehiivHygiene(data).candidateCount).toBe(0);
  });

  it("protects clickers even without recorded opens and conservatively resolves duplicate rows", () => {
    const data = input();
    data.engagement[editions[0].id]!.push({ email: "READER@site.com", status: "clicked", opens: 0, clicks: 1 });
    expect(evaluateBeehiivHygiene(data).candidateCount).toBe(0);
  });

  it("excludes young, paid, test, and manually protected subscribers", () => {
    const data = input();
    data.subscriptions = [
      subscriber("young@site.com", { subscribedAt: "2026-12-20T00:00:00Z" }),
      subscriber("paid@site.com", { tier: "paid" }),
      subscriber("qa+test@site.com"),
      subscriber("protected@site.com", { tags: ["hygiene-protected"] }),
    ];
    data.engagement = Object.fromEntries(editions.map((e) => [e.id, data.subscriptions.map((s) => ({
      email: s.email, status: "delivered", opens: 0, clicks: 0,
    }))]));
    data.protectedTags = ["hygiene-protected"];
    const result = evaluateBeehiivHygiene(data);
    expect([result.excludedRecentlySubscribed, result.excludedPaidOrUnknown,
      result.excludedInternalOrTest, result.excludedProtected]).toEqual([1, 1, 1, 1]);
    expect(result.candidateCount).toBe(0);
  });

  it("ignores welcome, transactional, specials, and test editions", () => {
    const data = input();
    data.editions.push({ id: "special", sentAt: "2026-12-31T12:00:00Z", regular: false, testSend: false });
    data.editions.push({ id: "test", sentAt: "2026-12-30T12:00:00Z", regular: true, testSend: true });
    data.maximumRemovalPercent = 100;
    expect(evaluateBeehiivHygiene(data).selectedEditionIds).toEqual(["weekly-1", "weekly-2", "weekly-3"]);
  });

  it("blocks incomplete data, immature editions, and removal above the cap", () => {
    const data = input();
    delete data.engagement[editions[0].id];
    expect(evaluateBeehiivHygiene(data).blockedReason).toBe("incomplete_engagement");
    data.engagement = input().engagement;
    data.now = "2026-12-21T13:00:00Z";
    expect(evaluateBeehiivHygiene(data).blockedReason).toBe("awaiting_grace_period");
    data.now = "2027-01-01T00:00:00Z";
    expect(evaluateBeehiivHygiene(data).blockedReason).toBe("removal_cap_exceeded");
    expect(evaluateBeehiivHygiene(data).eligibleIds).toEqual([]);
    data.minimumAgeDays = 29;
    expect(() => evaluateBeehiivHygiene(data)).toThrow("Invalid hygiene setting");
  });
});
