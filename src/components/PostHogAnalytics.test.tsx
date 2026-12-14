import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostHogAnalytics } from "./PostHogAnalytics";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/lib/router-compat", () => ({ Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a> }));

beforeEach(() => invoke.mockReset());
afterEach(cleanup);

describe("PostHog owner controls", () => {
  it("offers direct reauthorization after a token failure instead of retrying the invalid token", async () => {
    invoke.mockResolvedValue({ data: {
      connection: { status: "error", project_id: "76403", project_name: "Example", region: "eu",
        verified_hostname: "example.com", last_error: "PostHog authorization failed; reconnect",
        last_successful_sync: null },
      selected: false, active_provider: null, visibility: "private", latest: null,
    }, error: null });
    render(<PostHogAnalytics appId="app-3" />);
    expect(await screen.findByRole("button", { name: "Reconnect PostHog" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull();
  });
  it("keeps stale metrics private while allowing the owner to revoke prior visibility", async () => {
    invoke.mockResolvedValue({ data: {
      connection: { status: "active", project_id: "76403", project_name: "Launch",
        verified_hostname: "trylaunch.ai", last_error: null,
        last_successful_sync: "2026-01-01T00:00:00.000Z" },
      selected: true, active_provider: "posthog", visibility: "exact",
      latest: { metric_date: "2025-12-31", metric_value: 42 },
    }, error: null });
    render(<PostHogAnalytics appId="app-1" />);
    const visibility = await screen.findByRole("combobox", { name: "What should visitors see?" });
    expect((screen.getByRole("option", { name: "Show exact pageviews" }) as HTMLOptionElement).disabled).toBe(true);
    expect((screen.getByRole("option", { name: "Keep pageviews private" }) as HTMLOptionElement).disabled).toBe(false);
    expect(screen.getByText(/stale; sync again before sharing/)).toBeTruthy();
    fireEvent.change(visibility, { target: { value: "private" } });
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("rocket-posthog", {
      body: { action: "set_visibility", app_id: "app-1", visibility: "private" },
    }));
  });
  it("explains the time period and keeps a fresh private connection private until selected", async () => {
    invoke.mockResolvedValue({ data: {
      connection: { status: "active", project_id: "project", project_name: "Example",
        verified_hostname: "example.com", last_successful_sync: new Date().toISOString() },
      selected: true, active_provider: "posthog", visibility: "private",
      latest: { metric_date: "2026-10-25", metric_value: 3 },
    }, error: null });
    render(<PostHogAnalytics appId="app-2" />);
    const select = await screen.findByRole("combobox", { name: "What should visitors see?" });
    expect((select as HTMLSelectElement).value).toBe("private");
    expect(screen.getByText(/latest completed UTC day/).textContent).toContain("not monthly visitors");
    expect(screen.getByText(/Visitors see neither/)).toBeTruthy();
    expect(invoke.mock.calls.every(([, args]) => args.body.action === "status")).toBe(true);
    fireEvent.change(select, { target: { value: "verified_only" } });
    await waitFor(() => expect(invoke).toHaveBeenCalledWith("rocket-posthog", {
      body: { action: "set_visibility", app_id: "app-2", visibility: "verified_only" },
    }));
  });
});
