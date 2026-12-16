import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), success: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: mocks.rpc },
}));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: mocks.success },
}));
import AdminAppDeletion from "./AdminAppDeletion";

const app = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Example App",
  slug: "example-app",
  website_url: "https://example.com",
  is_public: true,
  claim_state: "unclaimed",
  source_count: 1,
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

async function findApp() {
  fireEvent.change(screen.getByLabelText("Find app"), {
    target: { value: "Example" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  return screen.findByRole("button", {
    name: "Delete Example App permanently",
  });
}

it("deletes the selected app with one click and refreshes the list", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name === "rocket_admin_find_apps" ? [app] : { ok: true },
    error: null,
  }));
  const onDeleted = vi.fn().mockResolvedValue(undefined);
  render(<AdminAppDeletion onDeleted={onDeleted} />);
  const deleteButton = await findApp();
  expect(screen.queryByText(/Review deletion:/)).toBeNull();
  fireEvent.click(deleteButton);
  await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  expect(mocks.rpc).toHaveBeenLastCalledWith("rocket_admin_delete_app", {
    p_app_id: app.id,
    p_confirm_name: app.name,
    p_reason: "Deleted by admin from the app catalogue",
  });
  expect(
    screen.queryByRole("button", { name: "Delete Example App permanently" }),
  ).toBeNull();
});

it("keeps a protected app visible when the server blocks deletion", async () => {
  mocks.rpc.mockImplementation(async (name: string) =>
    name === "rocket_admin_find_apps"
      ? { data: [app], error: null }
      : {
          data: null,
          error: {
            message:
              "App has protected records and cannot be deleted: public.rocket_deals",
          },
        },
  );
  render(<AdminAppDeletion onDeleted={vi.fn()} />);
  fireEvent.click(await findApp());
  await screen.findByRole("alert");
  expect(screen.getByText(/public\.rocket_deals/)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Delete Example App permanently" }),
  ).toBeTruthy();
});
