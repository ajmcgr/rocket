import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import SiteHeader from "./SiteHeader";

const auth = vi.hoisted(() => ({ user: null as null | { email: string } }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: auth.user, loading: false, signOut: vi.fn() }),
}));
vi.mock("./LanguageSelector", () => ({ default: () => null }));
vi.mock("./ThemeToggle", () => ({ default: () => null }));
vi.mock("./WorkspaceSwitcher", () => ({
  default: () => <button>Personal workspace</button>,
}));
vi.mock("./NotificationsBell", () => ({
  default: () => <button aria-label="Notifications">Notifications</button>,
}));
vi.mock("./ShareExportModal", () => ({ default: () => null }));
vi.mock("./Logo", () => ({ default: () => null }));
vi.mock("@/hooks/useMyProfileHref", () => ({
  useMyProfileHref: () => "/settings/profile",
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Sidebar destinations", () => {
  it("shows Inbox in the signed-in header and account menu", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: vi.fn() });
    auth.user = { email: "owner@example.com" };
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    expect(within(await screen.findByRole("banner")).getByRole("link", { name: "Inbox" }).getAttribute("href")).toBe("/inbox");
    fireEvent.keyDown(screen.getByRole("button", { name: "Account menu" }), { key: "ArrowDown" });
    expect((await screen.findByRole("menuitem", { name: "Inbox" })).getAttribute("href")).toBe("/inbox");
  });

  it("shows Submit, Buy, Sell and Advertise links in the header pointing at their pages", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: vi.fn() });
    auth.user = null;
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    const banner = await screen.findByRole("banner");
    expect(within(banner).getByRole("link", { name: "Submit" }).getAttribute("href")).toBe("/submit");
    const buy = within(banner).getByRole("link", { name: "Buy" });
    const sell = within(banner).getByRole("link", { name: "Sell" });
    expect(buy.getAttribute("href")).toBe("/marketplace");
    expect(
      sell.getAttribute("href"),
    ).toBe("/sell");
    expect(
      within(banner).getByRole("link", { name: "Advertise" }).getAttribute("href"),
    ).toBe("/advertise");
    expect(
      buy.compareDocumentPosition(sell) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens a mobile menu with Submit, Buy, Sell and Advertise links", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: vi.fn() });
    auth.user = null;
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    await screen.findByRole("banner");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = await screen.findByRole("dialog");
    const promo = within(dialog).getByRole("navigation", {
      name: "Mobile submit buy sell advertise",
    });
    expect(within(promo).getByRole("link", { name: "Submit" }).getAttribute("href")).toBe("/submit");
    expect(
      within(promo).getByRole("link", { name: "Buy" }).getAttribute("href"),
    ).toBe("/marketplace");
    expect(
      within(promo).getByRole("link", { name: "Sell" }).getAttribute("href"),
    ).toBe("/sell");
    expect(
      within(promo).getByRole("link", { name: "Advertise" }).getAttribute("href"),
    ).toBe("/advertise");
    const discover = within(dialog).getByRole("navigation", {
      name: "Mobile Discover",
    });
    expect(
      within(discover).getByRole("link", { name: "Rankings" }).getAttribute("href"),
    ).toBe("/discover?view=rankings");
  });

  it("opens a mobile menu with the signed-in account links", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: vi.fn() });
    auth.user = { email: "owner@example.com" };
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    await screen.findByRole("banner");
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByRole("link", { name: "My Profile" }).getAttribute("href"),
    ).toBe("/settings/profile");
    expect(
      within(dialog).getByRole("link", { name: "Inbox" }).getAttribute("href"),
    ).toBe("/inbox");
    expect(
      within(dialog).getByRole("link", { name: "Settings" }).getAttribute("href"),
    ).toBe("/settings");
    expect(
      within(dialog)
        .getByRole("link", { name: "Billing & credits" })
        .getAttribute("href"),
    ).toBe("/settings/billing");
    expect(
      within(
        within(dialog).getByRole("navigation", { name: "Mobile grow" }),
      )
        .getByRole("link", { name: "Launch" })
        .getAttribute("href"),
    ).toBe("https://trylaunch.ai");
    expect(
      within(
        within(dialog).getByRole("navigation", { name: "Mobile community" }),
      )
        .getByRole("link", { name: "Discord" })
        .getAttribute("href"),
    ).toBe("https://discord.gg/aSkXPHhTjJ");
    expect(within(dialog).getByRole("button", { name: "Sign out" })).toBeTruthy();
  });

  it("hides Inbox from the signed-out header", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", { getItem: vi.fn(() => null), setItem: vi.fn() });
    auth.user = null;
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    expect(within(await screen.findByRole("banner")).queryByRole("link", { name: "Inbox" })).toBeNull();
  });

  it("places the collapse control in the logo row and keeps expansion available", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal("localStorage", {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
    });
    auth.user = null;
    render(
      <MemoryRouter initialEntries={["/"]}>
        <SiteHeader />
      </MemoryRouter>,
    );
    const collapse = await screen.findByRole("button", {
      name: "Collapse sidebar",
    });
    expect(collapse.parentElement?.className).toContain("h-[65px]");
    expect(collapse.closest("nav")).toBeNull();
    fireEvent.click(collapse);
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }).className,
    ).toContain("left-full");
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(
      screen.getByRole("button", { name: "Collapse sidebar" }),
    ).toBeTruthy();
  });
  for (const signedIn of [false, true]) {
    for (const path of ["/", "/discover", "/pricing", "/submit"]) {
      it(`shows the right sidebar sections on ${path} when ${signedIn ? "signed in" : "signed out"}`, async () => {
        vi.stubGlobal("scrollTo", vi.fn());
        vi.stubGlobal("localStorage", {
          getItem: vi.fn(() => null),
          setItem: vi.fn(),
        });
        auth.user = signedIn ? { email: "owner@example.com" } : null;
        render(
          <MemoryRouter initialEntries={[path]}>
            <SiteHeader />
          </MemoryRouter>,
        );
        const appsHeading = await screen.findByText("Apps");
        const sidebar = within(appsHeading.closest("aside")!);
        expect(sidebar.queryByRole("link", { name: "Docs" })).toBeNull();
        expect(sidebar.queryByText("Resources")).toBeNull();
        expect(sidebar.queryByRole("link", { name: "My Profile" })).toBeNull();
        const discoveryLinks = sidebar.getAllByRole("link").slice(0, 6).map((link) => link.textContent);
        expect(discoveryLinks).toEqual(["Discover", "Rankings", "New", "Rising", "Categories", "Collections"]);
        if (signedIn) {
          expect(sidebar.getByText("Grow")).toBeTruthy();
          const launch = sidebar.getByRole("link", { name: "Launch" });
          const post = sidebar.getByRole("link", { name: "Post" });
          const media = sidebar.getByRole("link", { name: "Media" });
          expect(launch.getAttribute("href")).toBe("https://trylaunch.ai");
          expect(post.getAttribute("href")).toBe("https://trypost.ai");
          expect(media.getAttribute("href")).toBe("https://trymedia.ai");
          expect(launch.compareDocumentPosition(post) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          expect(post.compareDocumentPosition(media) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          const apps = sidebar.getByRole("link", { name: "My Apps" });
          const purchases = sidebar.getByRole("link", { name: "My Purchases" });
          expect(sidebar.getByRole("link", { name: "Saved" })).toBeTruthy();
          expect(sidebar.queryByRole("link", { name: "Inbox" })).toBeNull();
          expect(sidebar.queryByRole("link", { name: "Rocket Recap" })).toBeNull();
          expect(purchases.getAttribute("href")).toBe("/library");
          expect(
            apps.compareDocumentPosition(purchases) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ).toBeTruthy();
          expect(
            (
              await sidebar.findByRole("link", { name: "Brand Studio" })
            ).getAttribute("href"),
          ).toBe("/create");
          expect(sidebar.getByText("Monetize")).toBeTruthy();
          expect(sidebar.getByRole("link", { name: "Advertise" }).getAttribute("href")).toBe("/advertise");
          const sell = sidebar.getByRole("link", { name: "Sell my app" });
          const advertise = sidebar.getByRole("link", { name: "Advertise" });
          expect(sell.getAttribute("href")).toBe("/sell");
          expect(sell.compareDocumentPosition(advertise) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          expect(sidebar.getByText("Create")).toBeTruthy();
        } else {
          expect(sidebar.queryByText("Grow")).toBeNull();
          for (const label of ["Launch", "Post", "Media"]) {
            expect(sidebar.queryByRole("link", { name: label })).toBeNull();
          }
          for (const label of ["My Apps", "My Purchases", "Saved"]) {
            expect(sidebar.queryByRole("link", { name: label })).toBeNull();
          }
          expect(sidebar.getByRole("link", { name: "Submit my app" })).toBeTruthy();
          expect(
            sidebar.queryByRole("link", { name: "Brand Studio" }),
          ).toBeNull();
          expect(
            sidebar.queryByRole("link", { name: "Buy with Rocket" }),
          ).toBeNull();
          expect(sidebar.queryByRole("link", { name: "Rocket ID" })).toBeNull();
          expect(sidebar.getByText("Monetize")).toBeTruthy();
          expect(sidebar.getByRole("link", { name: "Advertise" }).getAttribute("href")).toBe("/advertise");
          const sell = sidebar.getByRole("link", { name: "Sell my app" });
          const advertise = sidebar.getByRole("link", { name: "Advertise" });
          expect(sell.getAttribute("href")).toBe("/sell");
          expect(sell.compareDocumentPosition(advertise) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
          expect(sidebar.queryByText("Create")).toBeNull();
        }
        expect(
          sidebar.queryByRole("link", { name: "Saved Designs" }),
        ).toBeNull();
        expect(sidebar.queryByText("Logos/Icons")).toBeNull();
        expect(sidebar.queryByRole("link", { name: "Library" })).toBeNull();
      });
    }
  }
});
