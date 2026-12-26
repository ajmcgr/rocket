// @vitest-environment jsdom
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/test/MemoryRouter";
import AutomatedEditorial from "./AutomatedEditorial";

const analytics = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/analytics", () => ({ track: analytics.track }));
afterEach(() => {
  cleanup();
  analytics.track.mockClear();
});

const app = {
  id: "app-1",
  slug: "example-app",
  name: "Example App",
  logo_url: null,
  tagline: "A useful tool for independent builders",
  description: "A useful tool",
  categories: ["Productivity"],
} as any;

describe("automated homepage editorial", () => {
  it("renders a real screenshot and an attributable app link", async () => {
    render(
      <MemoryRouter>
        <AutomatedEditorial
          features={[{ placement: "app_of_day", app }]}
          media={{
            "app-1": [
              {
                id: "media-1",
                app_id: "app-1",
                media_type: "screenshot",
                source_type: "owner",
                source_url: "https://example.test/screenshot.png",
                sort_order: 0,
              },
            ],
          }}
        />
      </MemoryRouter>,
    );
    expect(await screen.findByText("App of the Day")).toBeTruthy();
    expect(
      screen
        .getByRole("img", { name: "Example App app screenshot" })
        .getAttribute("src"),
    ).toBe("https://example.test/screenshot.png");
    const link = screen.getByRole("link", { name: /Explore app/ });
    expect(link.getAttribute("href")).toBe(
      "/apps/example-app?editorial=app_of_day",
    );
    fireEvent.click(link);
    expect(analytics.track).toHaveBeenCalledWith("editorial_click", {
      placement: "app_of_day",
      app_id: "app-1",
    });
  });
  it("keeps a usable logo and CTA when a screenshot fails", async () => {
    render(
      <MemoryRouter>
        <AutomatedEditorial
          features={[{ placement: "apps_for_sale", app }]}
          media={{
            "app-1": [
              {
                id: "media-1",
                app_id: "app-1",
                media_type: "screenshot",
                source_type: "owner",
                source_url: "https://example.test/missing.png",
                sort_order: 0,
              },
            ],
          }}
        />
      </MemoryRouter>,
    );
    fireEvent.error(
      await screen.findByRole("img", { name: "Example App app screenshot" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("img", { name: "Example App app screenshot" }),
      ).toBeNull(),
    );
    expect(
      screen.getByRole("link", { name: /View sale listing/ }),
    ).toBeTruthy();
  });
});
