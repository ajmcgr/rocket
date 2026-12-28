import { expect, it } from "vitest";
import { shouldSyncStripeBinding } from "../../supabase/functions/_shared/stripeSyncSchedule";

it("checks each app's last verified point rather than the shared Stripe connection", () => {
  const now = Date.parse("2026-12-28T06:00:00Z");
  expect(shouldSyncStripeBinding("active", "2026-12-28T05:00:00Z", now)).toBe(false);
  expect(shouldSyncStripeBinding("active", "2026-12-27T05:00:00Z", now)).toBe(true);
  expect(shouldSyncStripeBinding("active", null, now)).toBe(true);
  expect(shouldSyncStripeBinding("error", "2026-12-28T05:00:00Z", now)).toBe(true);
});
