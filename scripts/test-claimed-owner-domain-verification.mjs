import assert from "node:assert/strict";
import { test } from "node:test";
import { isDomainVerifiedOwner } from "../supabase/functions/_shared/claimVerification.ts";

test("a claimed owner can proceed to DNS or website-file verification", () => {
  assert.equal(isDomainVerifiedOwner({ user_id: "owner", verification_level: "claimed", revoked_at: null }, "owner"), false);
});

test("an existing domain-verified owner does not create a new challenge", () => {
  assert.equal(isDomainVerifiedOwner({ user_id: "owner", verification_level: "domain_verified", revoked_at: null }, "owner"), true);
});

test("another user or a revoked owner is not treated as domain verified", () => {
  assert.equal(isDomainVerifiedOwner({ user_id: "someone-else", verification_level: "domain_verified", revoked_at: null }, "owner"), false);
  assert.equal(isDomainVerifiedOwner({ user_id: "owner", verification_level: "domain_verified", revoked_at: "2026-12-01" }, "owner"), false);
  assert.equal(isDomainVerifiedOwner(null, "owner"), false);
});
