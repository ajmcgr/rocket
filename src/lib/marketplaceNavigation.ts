import type { LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  match?: string;
};

/**
 * Shared by the desktop marketplace sidebar and the mobile header menu, so a
 * link is selected the same way wherever it appears.
 */
export const isMarketplaceSidebarItemActive = (
  label: string,
  to: string,
  pathname: string,
  search: string,
) => {
  if (
    label === "Advertise" ||
    label === "Buy with Rocket" ||
    label === "Rocket ID" ||
    label === "Sell my app"
  )
    return pathname === to;
  return (
    pathname + search === to ||
    (to === "/discover" && pathname === "/discover" && !search) ||
    (to === "/saved-apps" && pathname === "/saved-apps") ||
    (to === "/collections" && pathname.startsWith("/collections/")) ||
    (to === "/my-collections" &&
      (pathname.startsWith("/my-collections/") || pathname === "/saved-apps")) ||
    (to === "/submit" && pathname === "/submit") ||
    (to === "/create" && pathname === "/create") ||
    (to === "/docs" && pathname.startsWith("/docs/")) ||
    (label === "Developer" && pathname.startsWith("/developer"))
  );
};
