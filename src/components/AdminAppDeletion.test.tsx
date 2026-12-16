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

async function findAndReview() {
  fireEvent.change(screen.getByLabelText("Find app"), {
    target: { value: "Example" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await screen.findByRole("button", { name: "Review deletion" });
  fireEvent.click(screen.getByRole("button", { name: "Review deletion" }));
  await screen.findByText("Review deletion: Example App");
}

it("shows protected dependencies without offering a delete action", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "rocket_admin_find_apps"
        ? [app]
        : {
            ...app,
            can_delete: false,
            blocked_by: ["public.rocket_deals"],
          },
    error: null,
  }));
  render(<AdminAppDeletion onDeleted={vi.fn()} />);
  await findAndReview();
  expect(screen.getByText(/public\.rocket_deals/)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Delete app permanently" }),
  ).toBeNull();
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
});

it("requires the exact name and reason before requesting deletion", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({
    data:
      name === "rocket_admin_find_apps"
        ? [app]
        : name === "rocket_admin_delete_app"
          ? {
              ...app,
              can_delete: true,
              blocked_by: [],
              submission_job_count: 1,
              submission_detail_count: 1,
            }
          : null,
    error: null,
  }));
  const deleted = vi.fn().mockResolvedValue(undefined);
  render(<AdminAppDeletion onDeleted={deleted} />);
  await findAndReview();
  expect(screen.getByText(/removes 1 public submission detail record/)).toBeTruthy();
  expect(screen.getByText(/detaches 1 completed submission job/)).toBeTruthy();
  const deleteButton = screen.getByRole("button", {
    name: "Delete app permanently",
  });
  expect(deleteButton.hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByLabelText(/Type Example App to confirm/), {
    target: { value: "Example App" },
  });
  fireEvent.change(screen.getByLabelText(/Reason for deletion/), {
    target: { value: "Duplicate imported listing" },
  });
  expect(deleteButton.hasAttribute("disabled")).toBe(false);
  fireEvent.click(deleteButton);
  await waitFor(() => expect(deleted).toHaveBeenCalledOnce());
  expect(mocks.rpc).toHaveBeenLastCalledWith("rocket_admin_delete_app", {
    p_app_id: app.id,
    p_confirm_name: app.name,
    p_reason: "Duplicate imported listing",
  });
});
