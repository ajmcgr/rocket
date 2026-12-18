// A narrow branded gateway for Rocket's existing web MCP handler. It forwards
// protocol requests and scoped tokens only to the fixed Rocket endpoint.
const target = "https://tryrocket.ai/mcp";
const maxBodyBytes = 16_384;
const allowedHeaders = [
  "accept",
  "authorization",
  "content-type",
  "mcp-protocol-version",
  "mcp-session-id",
  "origin",
];

function allowedOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return (
    !origin ||
    [
      "https://tryrocket.ai",
      "https://www.tryrocket.ai",
      "https://mcp.tryrocket.ai",
    ].includes(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  );
}

function cors(request: Request) {
  const origin = request.headers.get("origin");
  return {
    ...(origin && allowedOrigin(request)
      ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" }
      : {}),
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "authorization, content-type, accept, mcp-protocol-version, mcp-session-id",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

function fail(request: Request, message: string, status: number) {
  return new Response(message, {
    status,
    headers: { ...cors(request), "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function boundedBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > maxBodyBytes)
    throw new Error("Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body required");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBodyBytes) {
      await reader.cancel();
      throw new Error("Request too large");
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

Deno.serve(async (request) => {
  if (!allowedOrigin(request)) return fail(request, "Origin not allowed", 403);
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors(request) });
  if (!["GET", "POST", "DELETE"].includes(request.method))
    return fail(request, "Method not allowed", 405);
  if (
    request.method === "GET" &&
    request.headers.get("accept")?.includes("text/html")
  )
    return Response.redirect("https://tryrocket.ai/mcp/setup", 302);
  const headers = new Headers();
  for (const name of allowedHeaders) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // The web handler uses this only as a rate-limit hint. Credentials are
  // validated separately on every authenticated request.
  const clientAddress =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (clientAddress) headers.set("x-real-ip", clientAddress.slice(0, 100));
  try {
    const body =
      request.method === "POST" ? await boundedBody(request) : undefined;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    let upstream: Response;
    try {
      upstream = await fetch(target, {
        method: request.method,
        headers,
        body,
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    // Never forward a scoped token to a redirect destination.
    if (upstream.status >= 300 && upstream.status < 400)
      return fail(request, "Rocket MCP upstream redirected", 502);
    const outgoing = new Headers(cors(request));
    for (const name of ["content-type", "mcp-session-id", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: outgoing,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "Request too large")
      return fail(request, error.message, 413);
    if (error instanceof Error && error.message === "Request body required")
      return fail(request, error.message, 400);
    return fail(request, "Rocket MCP upstream unavailable", 502);
  }
});
