// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/lib/router-compat", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
  useParams: () => ({ id: "app1" }),
}));
vi.mock("@/lib/appMedia", () => ({ loadAppMedia: async () => new Map() }));
vi.mock("@/components/MarketplaceDetailsEditor", () => ({ default: () => null }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const response = table === "public_apps"
        ? { id: "app1", name: "Example", description: "An example app description.",
          categories: ["Productivity"], platforms: ["web", "ios"], logo_url: null }
        : table === "app_owners" ? { verification_level: "domain_verified" }
        : { pricing_display: null, public_links: [], developer_handle: null };
      const query = { select: () => query, eq: () => query, is: () => query,
        maybeSingle: async () => ({ data: response, error: null }) };
      return query;
    },
    functions: { invoke },
  },
}));

import EditAppProfile from "./EditAppProfile";

afterEach(() => { cleanup(); invoke.mockReset(); });

it("loads the existing platforms and saves changed availability with the profile", async () => {
  invoke.mockResolvedValue({ data: { status: "saved" }, error: null });
  render(<EditAppProfile />);
  const web = await screen.findByRole("checkbox", { name: "Web" }) as HTMLInputElement;
  const ios = screen.getByRole("checkbox", { name: "iOS" }) as HTMLInputElement;
  const android = screen.getByRole("checkbox", { name: "Android" }) as HTMLInputElement;
  expect(web.checked).toBe(true);
  expect(ios.checked).toBe(true);
  expect(android.checked).toBe(false);
  fireEvent.click(ios);
  fireEvent.click(android);
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("rocket-apps", {
    body: expect.objectContaining({ action: "update_presentation", app_id: "app1", platforms: ["web", "android"] }),
  }));
});
