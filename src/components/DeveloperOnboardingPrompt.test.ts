import { describe, expect, it } from "vitest";
import type { MyApp } from "@/components/AppJourney";
import { developerPromptFor } from "./DeveloperOnboardingPrompt";

const app = (overrides: Partial<MyApp> = {}): MyApp => ({
  id: "claim-1", app_id: "app-1", status: "submitted", verification_state: "pending",
  owned: false, owner_verification_level: null, app: { name: "Example" }, ...overrides,
});

describe("developer next-step prompts", () => {
  it("guides new members to submit or claim", () => {
    const prompt = developerPromptFor([]);
    expect(prompt.title).toBe("Show what you build on Rocket");
    expect(prompt.href).toBe("/submit");
    expect(prompt.secondary?.href).toBe("/discover?view=all");
  });
  it("routes incomplete claims and unverified owners to verification", () => {
    const pendingClaim = developerPromptFor([app()]);
    expect(pendingClaim.title).toBe("Finish setting up Example");
    expect(pendingClaim.highlightedApp?.name).toBe("Example");
    expect(pendingClaim.href).toBe("/apps/add?app=app-1");
    const unverifiedOwner = developerPromptFor([app({ owned: true })]);
    expect(unverifiedOwner.title).toBe("Finish setting up Example");
    expect(unverifiedOwner.action).toBe("Verify domain");
  });
  it("does not tell a reviewed claim to verify again", () => {
    const prompt = developerPromptFor([app({ status: "review" })]);
    expect(prompt.title).toBe("Check your app status");
    expect(prompt.href).toBe("/your-apps");
  });
  it("offers optional connections only after domain verification", () => {
    const prompt = developerPromptFor([app({ owned: true, owner_verification_level: "domain_verified" })]);
    expect(prompt.title).toBe("Grow Example on Rocket");
    expect(prompt.highlightedApp).toEqual({ before: "Grow ", name: "Example", after: " on Rocket" });
    expect(prompt.href).toBe("/my-apps/app-1");
    expect(prompt.description).toContain("optionally connect analytics or revenue");
  });
  it("uses a neutral fallback if account data cannot load", () => {
    expect(developerPromptFor(null).href).toBe("/your-apps");
  });
});
