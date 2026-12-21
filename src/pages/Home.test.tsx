import { act } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import { emptyMerchandising } from "@/lib/homeMerchandising";
import Home from "./Home";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mocks.user }),
}));
vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/HomeMerchandising", () => ({ default: () => null }));
vi.mock("@/components/HomeStory", () => ({ default: () => null }));
vi.mock("@/components/FeaturedAdRows", () => ({ default: () => null }));
vi.mock("@/lib/discoveryTracking", () => ({
  recordDiscoverySearch: vi.fn(),
  recordDiscoverySurfaceView: vi.fn(),
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/sellerAttribution", () => ({ sellerAttribution: vi.fn() }));

const stats = {
  period_days: 30 as const,
  discoverable_apps: 120,
  app_page_views: 450,
  searches: 80,
  new_apps: 12,
  new_members: 34,
};

async function renderHome() {
  const statsPromise = Promise.resolve(stats);
  render(
    <MemoryRouter>
      <Home data={Promise.resolve(emptyMerchandising)} stats={statsPromise} />
    </MemoryRouter>,
  );
  await act(async () => {
    await statsPromise;
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.scrollTo = vi.fn();
  mocks.user = null;
});

afterEach(cleanup);

describe("homepage stats visibility", () => {
  it("shows stats to signed-out visitors", async () => {
    await renderHome();
    expect(await screen.findByRole("region", { name: "Last 30 Days" })).not.toBeNull();
  });

  it("hides stats from signed-in users", async () => {
    mocks.user = { id: "member-1" };
    await renderHome();
    expect(screen.queryByRole("region", { name: "Last 30 Days" })).toBeNull();
  });
});
