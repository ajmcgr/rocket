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
    expect(prompt.href).toBe("/submit");
    expect(prompt.secondary?.href).toBe("/discover?view=all");
  });
  it("routes incomplete claims and unverified owners to verification", () => {
    expect(developerPromptFor([app()]).href).toBe("/apps/add?app=app-1");
    expect(developerPromptFor([app({ owned: true })]).action).toBe("Verify domain");
  });
  it("does not tell a reviewed claim to verify again", () => {
    expect(developerPromptFor([app({ status: "review" })]).href).toBe("/your-apps");
  });
  it("offers optional connections only after domain verification", () => {
    const prompt = developerPromptFor([app({ owned: true, owner_verification_level: "domain_verified" })]);
    expect(prompt.href).toBe("/my-apps/app-1");
    expect(prompt.description).toContain("choose what appears publicly");
  });
  it("uses a neutral fallback if account data cannot load", () => {
    expect(developerPromptFor(null).href).toBe("/your-apps");
  });
});
