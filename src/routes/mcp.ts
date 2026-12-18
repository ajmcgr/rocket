import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PublicCatalogue } from "@/lib/mcp/catalog";
import { createRocketMcpHandler } from "@/lib/mcp/server";
import { RocketMcpAccount } from "@/lib/mcp/account";

const WINDOW_MS = 60_000;
const REQUEST_LIMIT = 30;
const MAX_BODY_BYTES = 16_384;
const buckets = new Map<string, { count: number; resetsAt: number }>();

function allowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Native MCP clients generally send no Origin.
  if (
    [
      "https://tryrocket.ai",
      "https://www.tryrocket.ai",
      "https://mcp.tryrocket.ai",
    ].includes(origin)
  )
    return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function clientAddress(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function rateLimited(address: string, now = Date.now()) {
  if (buckets.size > 10_000) {
    for (const [key, bucket] of buckets)
      if (bucket.resetsAt <= now) buckets.delete(key);
  }
  const bucket = buckets.get(address);
  if (!bucket || bucket.resetsAt <= now) {
    buckets.set(address, { count: 1, resetsAt: now + WINDOW_MS });
    return false;
  }
  bucket.count++;
  return bucket.count > REQUEST_LIMIT;
}

function response(message: string, status: number) {
  return new Response(message, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

function withCors(result: Response, request: Request) {
  const origin = request.headers.get("origin");
  if (origin && allowedOrigin(request)) {
    result.headers.set("Access-Control-Allow-Origin", origin);
    result.headers.set("Vary", "Origin");
  }
  result.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  result.headers.set(
    "Access-Control-Allow-Headers",
    "authorization, content-type, accept, mcp-protocol-version, mcp-session-id",
  );
  return result;
}

function errorResponse(request: Request, message: string, status: number) {
  return withCors(response(message, status), request);
}

export async function serve(request: Request) {
  if (!allowedOrigin(request))
    return errorResponse(request, "Origin not allowed", 403);
  if (request.method === "OPTIONS")
    return withCors(new Response(null, { status: 204 }), request);
  if (rateLimited(clientAddress(request)))
    return errorResponse(request, "Rate limit exceeded", 429);
  if (
    request.method === "GET" &&
    request.headers.get("accept")?.includes("text/html")
  ) {
    return Response.redirect("https://tryrocket.ai/mcp/", 302);
  }
  const length = Number(request.headers.get("content-length") || "0");
  if (length > MAX_BODY_BYTES)
    return errorResponse(request, "Request too large", 413);
  if (request.method === "POST") {
    const reader = request.body?.getReader();
    if (!reader) return errorResponse(request, "Request body required", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return errorResponse(request, "Request too large", 413);
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    // TanStack's server Request may come from a different runtime realm.
    // Rebuild from its URL and headers rather than passing it as RequestInfo.
    request = new Request(request.url, {
      method: request.method,
      headers: request.headers,
      body,
    });
  }
  const endpoint = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!endpoint || !key)
    return errorResponse(request, "Public catalogue unavailable", 503);
  const bearer = request.headers.get("authorization") || "";
  let account: RocketMcpAccount | undefined;
  if (bearer) {
    const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
    if (!/^rocket_mcp_[A-Za-z0-9_-]{43}$/.test(token))
      return errorResponse(request, "Invalid MCP connection", 401);
    account = new RocketMcpAccount(endpoint, key, token);
    try {
      if ((await account.request("verify")).connected !== true)
        return errorResponse(request, "Invalid MCP connection", 401);
    } catch {
      return errorResponse(
        request,
        "Invalid or unavailable MCP connection",
        401,
      );
    }
  }
  const handler = createRocketMcpHandler(
    new PublicCatalogue(endpoint, key),
    account,
  );
  try {
    const result = await Promise.race([
      handler.fetch(request),
      new Promise<Response>((resolve) =>
        setTimeout(() => resolve(response("Request timed out", 504)), 10_000),
      ),
    ]);
    result.headers.set("Cache-Control", "no-store");
    return withCors(result, request);
  } catch {
    return errorResponse(request, "MCP request failed", 500);
  }
}

export const Route = createFileRoute("/mcp")({
  component: Outlet,
  server: {
    handlers: {
      GET: ({ request }) => serve(request),
      POST: ({ request }) => serve(request),
      DELETE: ({ request }) => serve(request),
      OPTIONS: ({ request }) => serve(request),
    },
  },
});
