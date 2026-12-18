import { describe, expect, it, vi } from "vitest";
import { RocketMcpAccount } from "./account";

describe("Rocket scoped MCP account forwarding", () => {
  it("passes the token only to Rocket's account function and preserves revision errors", async () => {
    const fetcher = vi.fn(async (input: URL, options: RequestInit) => {
      expect(input.toString()).toBe(
        "https://rocket.example/functions/v1/rocket-mcp-account",
      );
      expect(options.headers).toMatchObject({
        Authorization: "Bearer rocket_mcp_token",
      });
      expect(JSON.parse(String(options.body))).toMatchObject({
        action: "update_draft",
        expected_revision: 4,
      });
      return new Response(JSON.stringify({ error: "Stale draft revision" }), {
        status: 409,
      });
    });
    const account = new RocketMcpAccount(
      "https://rocket.example",
      "public-key",
      "rocket_mcp_token",
      fetcher as typeof fetch,
    );
    await expect(
      account.request("update_draft", { expected_revision: 4 }),
    ).rejects.toThrow("Stale draft revision");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not leak upstream server errors", async () => {
    const account = new RocketMcpAccount(
      "https://rocket.example",
      "public-key",
      "rocket_mcp_token",
      vi.fn(
        async () => new Response("sensitive detail", { status: 500 }),
      ) as typeof fetch,
    );
    await expect(account.request("list_my_drafts")).rejects.toThrow(
      "MCP account request failed",
    );
  });
});
