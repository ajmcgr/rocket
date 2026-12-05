import { createFileRoute } from "@tanstack/react-router";
import { seoHead } from "@/lib/seoHead";
import SellMyApp from "@/pages/SellMyApp";

export const Route = createFileRoute("/sell")({
  head: () => ({
    ...seoHead("Sell Your App or SaaS Business | Free Valuation | Rocket", "Sell your app or SaaS business on Rocket. Enter listing details before signup, calculate a free illustrative valuation, and publish after domain verification.", "/sell"),
    scripts: [{ type: "application/ld+json", children: JSON.stringify({
      "@context": "https://schema.org", "@type": "WebApplication", name: "Sell My App by Rocket",
      description: "Free illustrative app valuation calculator", url: "https://tryrocket.ai/sell", applicationCategory: "FinanceApplication", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    }) }],
  }),
  component: SellMyApp,
});
