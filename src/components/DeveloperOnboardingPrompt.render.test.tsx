import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import DeveloperOnboardingPrompt from "./DeveloperOnboardingPrompt";

const mocks = vi.hoisted(() => ({ loadMyApps: vi.fn() }));
vi.mock("@/lib/myApps", () => ({ loadMyApps: mocks.loadMyApps }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
afterEach(() => { cleanup(); mocks.loadMyApps.mockReset(); });

describe("signed-in developer prompt", () => {
  it("hides the previous account's app while loading a new account", async () => {
    window.scrollTo = vi.fn();
    let resolveSecond: (value: unknown[]) => void = () => {};
    mocks.loadMyApps
      .mockResolvedValueOnce([{ id: "claim-1", app_id: "app-1", status: "submitted", owned: true, owner_verification_level: "domain_verified", app: { name: "First account app" } }])
      .mockImplementationOnce(() => new Promise((resolve) => { resolveSecond = resolve; }));
    function Harness() {
      const [userId, setUserId] = useState("member-1");
      return <><button onClick={() => setUserId("member-2")}>Switch account</button><DeveloperOnboardingPrompt userId={userId} /></>;
    }
    render(<MemoryRouter><Harness /></MemoryRouter>);
    const heading = await screen.findByRole("heading", { name: "Grow First account app on Rocket" });
    expect(heading.querySelector("strong")?.textContent).toBe("First account app");
    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    expect(screen.queryByText(/First account app/)).toBeNull();
    resolveSecond([]);
    expect(await screen.findByText("Show what you build on Rocket")).toBeTruthy();
  });
});
