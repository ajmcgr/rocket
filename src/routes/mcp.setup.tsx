import { createFileRoute } from "@tanstack/react-router";
import RocketMcpSetup from "@/pages/RocketMcpSetup";
import { ROCKET_MCP_SETUP_URL } from "@/lib/mcp/setup";

export const Route = createFileRoute("/mcp/setup")({
  head: () => ({
    meta: [
      { title: "Rocket MCP — Connect Rocket to your AI workspace" },
      {
        name: "description",
        content:
          "Search Rocket apps and prepare your own app submission drafts from an MCP-compatible AI client.",
      },
    ],
    links: [{ rel: "canonical", href: ROCKET_MCP_SETUP_URL }],
  }),
  component: RocketMcpSetup,
});
