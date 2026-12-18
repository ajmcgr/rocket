import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type Handler = (request: Request) => Promise<Response>;
let handle: Handler;
const originalFetch = globalThis.fetch;

beforeAll(async () => {
  vi.stubGlobal("Deno", {
    serve: (handler: Handler) => {
      handle = handler;
    },
  });
  await import("../../../supabase/functions/mcp/index.ts");
});

afterAll(() => {
  vi.stubGlobal("fetch", originalFetch);
  vi.unstubAllGlobals();
});

function request(body = "{}") {
  return new Request(
    "https://lcujmvdgczkjxdstzhnr.supabase.co/functions/v1/mcp",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer rocket_mcp_test",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body,
    },
  );
}

describe("branded Rocket MCP gateway", () => {
  it("forwards a scoped protocol request only to the fixed Rocket endpoint", async () => {
    const fetcher = vi.fn(async (_url: string, options: RequestInit) => {
      expect(_url).toBe("https://tryrocket.ai/mcp");
      expect(options.redirect).toBe("manual");
      expect(new Headers(options.headers).get("authorization")).toBe(
        "Bearer rocket_mcp_test",
      );
      return new Response("event: message\ndata: {}\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      });
    });
    vi.stubGlobal("fetch", fetcher);
    const response = await handle(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/event-stream");
    expect(await response.text()).toContain("event: message");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not follow a redirect with the scoped token", async () => {
    const fetcher = vi.fn(async () =>
      Response.redirect("https://example.com/steal", 307),
    );
    vi.stubGlobal("fetch", fetcher);
    const response = await handle(request());
    expect(response.status).toBe(502);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized requests before forwarding them", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const response = await handle(request("x".repeat(16_385)));
    expect(response.status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
