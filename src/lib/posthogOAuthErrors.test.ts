import { describe, expect, it } from "vitest";
import { posthogNeedsReauthorization, posthogTokenError } from "../../supabase/functions/_shared/posthogOAuthErrors";

describe("PostHog OAuth failures", () => {
  it("asks the owner to reconnect only for a revoked grant or missing read scope", () => {
    expect(posthogNeedsReauthorization(posthogTokenError(400, "invalid_grant"))).toBe(true);
    expect(posthogNeedsReauthorization(posthogTokenError(403, "insufficient_scope"))).toBe(true);
    expect(posthogNeedsReauthorization(posthogTokenError(401, "invalid_client"))).toBe(false);
  });

  it("keeps temporary provider failures retryable", () => {
    expect(posthogTokenError(429, null)).toContain("retry later");
    expect(posthogTokenError(503, null)).toContain("retry later");
    expect(posthogNeedsReauthorization(posthogTokenError(503, null))).toBe(false);
  });
});
