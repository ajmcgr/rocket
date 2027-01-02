// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  user: { id: "buyer-1" } as { id: string } | null,
}));
vi.mock("@/lib/router-compat", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
  useSearchParams: () => [new URLSearchParams()],
}));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useDocumentMeta", () => ({ useDocumentMeta: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: mocks.invoke } } }));
import Advertise from "./Advertise";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("lets a signed-in app owner review the $149 newsletter checkout", async () => {
  mocks.invoke.mockImplementation(async (_name: string, { body }: { body: { action: string } }) => {
    if (body.action === "catalog") return { data: { products: [
      { type: "featured_app", ready: true }, { type: "category_sponsor", ready: true },
      { type: "newsletter", ready: true }, { type: "combined", ready: true },
    ] }, error: null };
    if (body.action === "mine") return { data: { apps: [{ id: "app-1", name: "Example App", categories: ["Productivity"] }], sponsorships: [] }, error: null };
    if (body.action === "quote") return { data: { quote: { available: true, start: "2027-01-01T00:00:00Z", end: "2027-01-31T00:00:00Z" } }, error: null };
    if (body.action === "checkout") return { data: { url: "https://checkout.stripe.com/test", start: "2027-01-01T00:00:00Z", end: "2027-01-31T00:00:00Z", checkout_expires_at: "2027-01-01T00:30:00Z" }, error: null };
    return { data: null, error: null };
  });
  render(<Advertise />);
  expect(screen.getByRole("heading", { name: "Newsletter Sponsorship" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Combined Package" })).toBeTruthy();
  expect(screen.getByText("$149")).toBeTruthy();
  expect(screen.getByText("$199")).toBeTruthy();
  await waitFor(() => expect(screen.getByRole("button", { name: "Sponsor a newsletter issue" }).hasAttribute("disabled")).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Sponsor a newsletter issue" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Your eligible app" }), { target: { value: "app-1" } });
  await screen.findByRole("button", { name: "Proceed to Payment" });
  expect(screen.getByAltText("Stripe").getAttribute("src")).toBe("/stripe-wordmark.png");
  expect(mocks.invoke).toHaveBeenCalledWith("rocket-advertising", expect.objectContaining({
    body: expect.objectContaining({ action: "quote", type: "newsletter", app_id: "app-1" }),
  }));
  expect(screen.getByText(/date and creative confirmed by email after purchase/i)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Proceed to Payment" }));
  await screen.findByText("Final booking review");
  expect(screen.getByAltText("Stripe").getAttribute("src")).toBe("/stripe-wordmark.png");
});
