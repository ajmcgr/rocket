import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/mcp/setup")({
  beforeLoad: ({ location }) => {
    throw redirect({
      href: `/mcp/${location.searchStr || ""}${location.hash ? `#${location.hash}` : ""}`,
      statusCode: 301,
      replace: true,
    });
  },
});
