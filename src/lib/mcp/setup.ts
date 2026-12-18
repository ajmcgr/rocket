// Switch this single endpoint only after the branded hostname passes DNS, TLS
// and unauthenticated/authenticated protocol checks in production.
export const ROCKET_MCP_ENDPOINT = "https://tryrocket.ai/mcp";
export const ROCKET_MCP_SETUP_URL = "https://tryrocket.ai/mcp/setup";
export const ROCKET_MCP_PUBLIC_TOOLS = [
  "search_apps",
  "get_app",
  "browse_categories",
  "get_trending_apps",
] as const;
export const ROCKET_MCP_ACCOUNT_TOOLS = [
  "list_my_drafts",
  "get_my_draft",
  "create_draft",
  "update_draft",
  "submit_app",
] as const;
export const ROCKET_MCP_CONFIG = JSON.stringify(
  { mcpServers: { rocket: { url: ROCKET_MCP_ENDPOINT } } },
  null,
  2,
);
export const ROCKET_MCP_COMMAND = `claude mcp add --transport http rocket ${ROCKET_MCP_ENDPOINT}`;

async function rpc(
  id: number,
  method: string,
  params?: unknown,
  protocol?: string,
) {
  const response = await fetch(ROCKET_MCP_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(protocol ? { "MCP-Protocol-Version": protocol } : {}),
    },
    credentials: "omit",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method,
      ...(params ? { params } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok)
    throw new Error("Rocket MCP is unavailable. Try again shortly.");
  const body = await response.text();
  const message = response.headers
    .get("content-type")
    ?.includes("text/event-stream")
    ? body
        .replaceAll("\r\n", "\n")
        .split("\n\n")
        .map((frame) => {
          const data = frame
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n");
          return data ? JSON.parse(data) : null;
        })
        .find((item) => item?.id === id)
    : JSON.parse(body);
  if (message?.id !== id || message.error || !message.result)
    throw new Error("Rocket MCP returned an unexpected response.");
  return message.result as Record<string, unknown>;
}
export async function checkRocketMcp() {
  const initial = await rpc(1, "initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "rocket-setup", version: "1.0" },
  });
  if (
    (initial.serverInfo as { name?: string } | undefined)?.name !==
    "rocket-public-catalogue"
  )
    throw new Error("Unexpected MCP server.");
  const result = await rpc(
    2,
    "tools/list",
    undefined,
    String(initial.protocolVersion),
  );
  const names =
    (result.tools as Array<{ name: string }> | undefined)?.map(
      (tool) => tool.name,
    ) || [];
  if (!ROCKET_MCP_PUBLIC_TOOLS.every((name) => names.includes(name)))
    throw new Error("Rocket MCP tools are incomplete.");
  return names.length;
}
