import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";
import { seoHead } from "@/lib/seoHead";

export const Route = createFileRoute("/faq")({
  head: () =>
    seoHead(
      "Rocket FAQ — Selling, Buying, Valuations, Fees and Escrow",
      "Clear answers about selling or buying an app, valuations, Rocket marketplace fees, verified revenue, Deal Rooms, Escrow.com and Rocket pricing.",
      "/faq",
    ),
  component: lazyRouteComponent(() => import("@/pages/FAQ")),
});
