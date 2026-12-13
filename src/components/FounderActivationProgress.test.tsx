import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import FounderActivationProgress from "./FounderActivationProgress";
import type { MyApp } from "./AppJourney";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

const claimed: MyApp = {
  id: "claim", app_id: "app", status: "verified", verification_state: "credible",
  owned: true, owner_verification_level: "claimed", app: { name: "Example" },
};

describe("founder activation progress", () => {
  it("sends a claimed owner to domain verification before offering acquisition controls", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "not_started", revenue: "not_started", offers: "off" }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={claimed} /></MemoryRouter>);
    expect((await screen.findByRole("link", { name: /Verify domain/ })).getAttribute("href")).toBe("/apps/add?app=app");
    expect(screen.getByText(/2 of 6 steps complete/)).toBeTruthy();
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("rocket-apps", { body: { action: "activation_status", app_id: "app" } }));
  });

  it("shows verified sources independently and keeps offers an explicit action", async () => {
    invoke.mockResolvedValueOnce({ data: { traffic: "verified", revenue: "not_started", offers: "off" }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole("link", { name: /Enable offers/ }).getAttribute("href")).toBe("/my-apps/app#acquisition"));
    expect(screen.getByText(/4 of 6 steps complete/)).toBeTruthy();
    expect(screen.getByText("Not started")).toBeTruthy();
  });

  it("labels unavailable evidence as unavailable rather than incomplete", async () => {
    invoke.mockResolvedValueOnce({ data: { error: "Unavailable" }, error: null });
    render(<MemoryRouter><FounderActivationProgress item={{ ...claimed, owner_verification_level: "domain_verified" }} /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByText("Status unavailable").length).toBe(3));
  });
});
