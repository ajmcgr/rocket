import { createFileRoute, redirect } from "@tanstack/react-router";
import RocketMcpSetup from "@/pages/RocketMcpSetup";
import { ROCKET_MCP_SETUP_URL } from "@/lib/mcp/setup";
import { serve } from "./mcp";

export const Route = createFileRoute("/mcp/")({
  beforeLoad: ({ location }) => {
    if (location.pathname === "/mcp")
      throw redirect({
        href: `/mcp/${location.searchStr || ""}${location.hash ? `#${location.hash}` : ""}`,
        statusCode: 301,
        replace: true,
      });
  },
  head: () => ({
    meta: [
      { title: "Rocket MCP — Submit your app to Rocket via MCP" },
      {
        name: "description",
        content:
          "Discover Rocket apps, create submission drafts and submit an app for review from your AI client.",
      },
    ],
    links: [{ rel: "canonical", href: ROCKET_MCP_SETUP_URL }],
  }),
  component: RocketMcpSetup,
  server: {
    handlers: {
      POST: ({ request }) => serve(request),
      DELETE: ({ request }) => serve(request),
      OPTIONS: ({ request }) => serve(request),
    },
  },
});
