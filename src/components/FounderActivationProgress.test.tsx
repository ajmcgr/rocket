import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import FounderActivationProgress from "./FounderActivationProgress";
import type { MyApp } from "./AppJourney";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
afterEach(() => { cleanup(); invoke.mockReset(); });

const claimed: MyApp = {
  id: "claim", app_id: "app", status: "verified", verification_state: "credible",
  owned: true, owner_verification_level: "claimed", app: { name: "Example" },
};

describe("founder activation progress", () => {
  it("sends a claimed owner to domain verification before offering acquisition controls", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "not_started", revenue: "not_started", offers: "off", profile_complete: false }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={claimed} /></MemoryRouter>);
    expect((await screen.findAllByRole("link", { name: /Verify domain/ }))[0].getAttribute("href")).toBe("/apps/add?app=app");
    expect(screen.getByText(/1 of 5 steps complete/)).toBeTruthy();
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("rocket-apps", { body: { action: "activation_status", app_id: "app" } }));
  });

  it("shows verified sources independently and keeps offers an explicit action", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "verified", revenue: "not_started", offers: "off", profile_complete: false }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("link", { name: /Enable acquisition offers/ }).getAttribute("href")).toBe("/my-apps/app#acquisition"));
    expect(screen.getByText(/3 of 5 steps complete/)).toBeTruthy();
    expect(screen.getByText("Not started")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Verify revenue/ })[0].getAttribute("href")).toBe("/my-apps/app/revenue");
    expect(screen.getByRole("link", { name: "Complete profile" }).getAttribute("href")).toBe("/settings/profile");
  });

  it("labels unavailable evidence as unavailable rather than incomplete", async () => {
    invoke.mockResolvedValueOnce({ data: { error: "Unavailable" }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText("Status unavailable").length).toBe(3));
  });

  it("recommends analytics before revenue and keeps offers optional", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "not_started", revenue: "not_started", offers: "off", profile_complete: false }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("link", { name: "Verify traffic →" }).getAttribute("href")).toBe("/my-apps/app/analytics"));
    expect(screen.getByRole("link", { name: "Enable acquisition offers" })).toBeTruthy();
  });

  it("shows the profile as the next step after both verified connections", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "verified", revenue: "verified", offers: "enabled", profile_complete: false }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("link", { name: "Complete profile →" }).getAttribute("href")).toBe("/settings/profile"));
    expect(screen.getByText("Acquisition offers are enabled for this app.")).toBeTruthy();
  });
});
