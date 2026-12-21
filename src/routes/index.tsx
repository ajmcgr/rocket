import { createFileRoute } from "@tanstack/react-router";
import Home from "@/pages/Home";
import { loadHomeMerchandising } from "@/lib/homeMerchandising";
import { loadHomeStats } from "@/lib/homeStats";

export const Route = createFileRoute("/")({
  // Stream the hero immediately; public shelves must not block the page shell.
  loader: () => ({ merchandising: loadHomeMerchandising(), stats: loadHomeStats() }),
  head: () => ({
    meta: [
      { title: "Rocket | Discover, Buy and Sell Apps" },
      {
        name: "description",
        content:
          "Discover new apps, showcase what you build, grow your developer reputation, and buy and sell software on Rocket.",
      },
    ],
    links: [{ rel: "canonical", href: "https://tryrocket.ai/" }],
  }),
  component: () => {
    const { merchandising, stats } = Route.useLoaderData();
    return <Home data={merchandising} stats={stats} />;
  },
});
