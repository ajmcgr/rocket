import { createClient } from "npm:@supabase/supabase-js@2.101.1";
import { emptySubmission, submissionWebsite, validateSubmission } from "../_shared/appSubmission.ts";

const origin = Deno.env.get("SUPABASE_URL") || "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = createClient(origin, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const auth = createClient(origin, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const tokenPrefix = "rocket_mcp_";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const buckets = new Map<string, { count: number; reset: number }>();
const fields: Record<string, number> = {
  name: 120, tagline: 200, description: 2000, slug: 80, developer_handle: 31,
  developer_website_url: 2048, pricing_display: 60, coupon_code: 50,
  coupon_description: 200, logo_url: 2048, hero_url: 2048, video_url: 2048,
};
const lists: Record<string, number> = {
  categories: 3, platforms: 7, tags: 5, stack: 10, languages: 5, screenshots: 6,
};

function cors(request: Request) {
  const source = request.headers.get("origin") || "";
  const allowed = !source || ["https://tryrocket.ai", "https://www.tryrocket.ai", "https://mcp.tryrocket.ai"].includes(source) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(source);
  return { allowed, headers: {
    "Access-Control-Allow-Origin": source && allowed ? source : "https://tryrocket.ai",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Vary": "Origin", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  } };
}
function reply(request: Request, data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...cors(request).headers, "Content-Type": "application/json" } });
}
function fail(request: Request, message: string, status = 400) { return reply(request, { error: message }, status); }
function limited(request: Request) {
  const address = (request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim().slice(0, 100);
  const now = Date.now();
  const slot = buckets.get(address);
  if (!slot || slot.reset < now) { buckets.set(address, { count: 1, reset: now + 60_000 }); return false; }
  slot.count++;
  return slot.count > 60;
}
async function readBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 16_384) throw new Error("Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Request body required");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16_384) { await reader.cancel(); throw new Error("Request too large"); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
}
async function sha256(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return Array.from(bytes, (part) => part.toString(16).padStart(2, "0")).join("");
}
function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return tokenPrefix + btoa(value).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function bearer(request: Request) {
  const header = request.headers.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}
async function ownerForToken(token: string) {
  if (!/^rocket_mcp_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const { data, error } = await admin.from("rocket_mcp_connections")
    .select("id,user_id,expires_at,revoked_at")
    .eq("token_hash", await sha256(token)).maybeSingle();
  if (error || !data || data.revoked_at || Date.parse(data.expires_at) <= Date.now()) return null;
  const account = await admin.auth.admin.getUserById(data.user_id);
  if (account.error || !account.data.user || account.data.user.is_anonymous ||
    (account.data.user.banned_until && Date.parse(account.data.user.banned_until) > Date.now())) return null;
  return data.user_id as string;
}
async function normalUser(token: string) {
  if (!token || token.startsWith(tokenPrefix)) return null;
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous ||
    (data.user.banned_until && Date.parse(data.user.banned_until) > Date.now())) return null;
  let payload: { session_id?: string };
  try {
    payload = JSON.parse(atob(token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/")));
  } catch { return null; }
  if (!payload.session_id || !uuid.test(payload.session_id)) return null;
  const active = await admin.rpc("rocket_mcp_session_active", { p_session_id: payload.session_id, p_user_id: data.user.id });
  return !active.error && active.data === true ? data.user.id : null;
}
function text(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) throw new Error("Invalid draft field");
  return value.trim();
}
function detailsPatch(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("App details must be an object");
  const patch: Record<string, string | string[]> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (key in fields) patch[key] = text(raw, fields[key]);
    else if (key in lists) {
      if (!Array.isArray(raw) || raw.length > lists[key] || raw.some((part) => typeof part !== "string" || part.length > (key === "screenshots" ? 2048 : 80)))
        throw new Error(`Invalid ${key}`);
      patch[key] = [...new Set(raw.map((part) => text(part, key === "screenshots" ? 2048 : 80)))];
    } else throw new Error(`Unknown draft field: ${key}`);
  }
  return patch;
}
function safeWebsite(value: unknown) {
  const url = submissionWebsite(text(value, 2048));
  if (!url.startsWith("https://")) throw new Error("Use an HTTPS app website");
  return url;
}
function draftView(row: Record<string, unknown>) {
  return { id: row.id, website_url: row.website_url, details: row.details, revision: row.revision,
    status: row.status, published_app_id: row.published_app_id, updated_at: row.updated_at };
}
async function management(request: Request, body: Record<string, unknown>, userId: string) {
  switch (body.action) {
    case "list_connections": {
      const result = await admin.from("rocket_mcp_connections").select("id,name,created_at,expires_at,revoked_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(30);
      if (result.error) throw result.error;
      return reply(request, { connections: result.data });
    }
    case "create_connection": {
      if (body.consent !== true) throw new Error("Explicit connection consent is required");
      const name = text(body.name, 80);
      if (!name) throw new Error("Name your AI client");
      const active = await admin.from("rocket_mcp_connections").select("id", { count: "exact", head: true })
        .eq("user_id", userId).is("revoked_at", null).gt("expires_at", new Date().toISOString());
      if (active.error) throw active.error;
      if ((active.count || 0) >= 10) throw new Error("Revoke an existing connection before adding another");
      const token = newToken();
      const result = await admin.from("rocket_mcp_connections").insert({ user_id: userId, name,
        token_hash: await sha256(token), expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString() })
        .select("id,name,created_at,expires_at,revoked_at").single();
      if (result.error) throw result.error;
      return reply(request, { connection: result.data, token });
    }
    case "revoke_connection": {
      if (typeof body.id !== "string" || !uuid.test(body.id)) throw new Error("Invalid connection");
      const result = await admin.from("rocket_mcp_connections").update({ revoked_at: new Date().toISOString() })
        .eq("id", body.id).eq("user_id", userId).is("revoked_at", null).select("id").maybeSingle();
      if (result.error) throw result.error;
      return reply(request, { revoked: Boolean(result.data) });
    }
    case "mark_published": {
      if (typeof body.draft_id !== "string" || !uuid.test(body.draft_id) ||
        typeof body.app_id !== "string" || !uuid.test(body.app_id)) throw new Error("Invalid publication reference");
      const draft = await admin.from("rocket_mcp_drafts").select("website_url,status")
        .eq("id", body.draft_id).eq("user_id", userId).maybeSingle();
      if (draft.error || !draft.data || draft.data.status !== "ready_for_browser_review")
        throw new Error("Draft is not ready for browser review");
      const proof = await admin.from("app_submission_details").select("app_id")
        .eq("app_id", body.app_id).eq("submitted_by", userId).maybeSingle();
      if (proof.error || !proof.data) throw new Error("This account did not publish that app");
      const app = await admin.from("public_apps").select("canonical_host")
        .eq("id", body.app_id).limit(1).maybeSingle();
      if (app.error || !app.data ||
        app.data.canonical_host?.toLowerCase().replace(/^www\./, "") !==
          new URL(draft.data.website_url).hostname.toLowerCase().replace(/^www\./, ""))
        throw new Error("Published app does not match the draft website");
      const saved = await admin.from("rocket_mcp_drafts").update({ status: "published", published_app_id: body.app_id, updated_at: new Date().toISOString() })
        .eq("id", body.draft_id).eq("user_id", userId).eq("status", "ready_for_browser_review").select("id").maybeSingle();
      if (saved.error) throw saved.error;
      return reply(request, { marked: Boolean(saved.data) });
    }
    default: return fail(request, "Unknown account action", 400);
  }
}
async function scopedAction(request: Request, body: Record<string, unknown>, userId: string) {
  const draftId = body.draft_id;
  if (body.action === "verify") return reply(request, { connected: true });
  if (body.action === "list_my_drafts") {
    const result = await admin.from("rocket_mcp_drafts").select("id,website_url,details,revision,status,published_app_id,updated_at")
      .eq("user_id", userId).order("updated_at", { ascending: false }).limit(50);
    if (result.error) throw result.error;
    return reply(request, { drafts: result.data.map(draftView) });
  }
  if (body.action === "create_draft") {
    if (typeof body.request_id !== "string" || !uuid.test(body.request_id)) throw new Error("A stable UUID request_id is required");
    const website = safeWebsite(body.website_url);
    const details = detailsPatch(body.details || {});
    const prior = await admin.from("rocket_mcp_drafts").select("*").eq("user_id", userId).eq("request_id", body.request_id).maybeSingle();
    if (prior.error) throw prior.error;
    if (prior.data) return reply(request, { draft: draftView(prior.data), created: false });
    const result = await admin.from("rocket_mcp_drafts").insert({ user_id: userId, request_id: body.request_id, website_url: website, details })
      .select("*").single();
    if (result.error?.code === "23505") {
      const retried = await admin.from("rocket_mcp_drafts").select("*").eq("user_id", userId).eq("request_id", body.request_id).single();
      if (retried.error) throw retried.error;
      return reply(request, { draft: draftView(retried.data), created: false });
    }
    if (result.error) throw result.error;
    return reply(request, { draft: draftView(result.data), created: true });
  }
  if (typeof draftId !== "string" || !uuid.test(draftId)) throw new Error("Invalid draft ID");
  const found = await admin.from("rocket_mcp_drafts").select("*").eq("id", draftId).eq("user_id", userId).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return fail(request, "Draft not found", 404);
  if (body.action === "get_my_draft") return reply(request, { draft: draftView(found.data) });
  if (found.data.status === "published") return fail(request, "Published drafts cannot be changed", 409);
  if (body.action === "update_draft") {
    if (!Number.isInteger(body.expected_revision) || body.expected_revision !== found.data.revision) return fail(request, "Stale draft revision", 409);
    const patch = detailsPatch(body.details || {});
    const website = body.website_url === undefined ? found.data.website_url : safeWebsite(body.website_url);
    const result = await admin.from("rocket_mcp_drafts").update({ website_url: website, details: { ...found.data.details, ...patch },
      revision: found.data.revision + 1, status: "draft", updated_at: new Date().toISOString() })
      .eq("id", draftId).eq("user_id", userId).eq("revision", found.data.revision).neq("status", "published").select("*").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return fail(request, "Stale draft revision", 409);
    return reply(request, { draft: draftView(result.data) });
  }
  if (body.action === "submit_app") {
    if (body.confirm !== true) throw new Error("Explicit submission confirmation is required");
    if (!Number.isInteger(body.expected_revision) || body.expected_revision !== found.data.revision) return fail(request, "Stale draft revision", 409);
    validateSubmission({ ...emptySubmission(), ...found.data.details });
    const result = await admin.from("rocket_mcp_drafts").update({ status: "ready_for_browser_review", updated_at: new Date().toISOString() })
      .eq("id", draftId).eq("user_id", userId).eq("revision", found.data.revision).neq("status", "published").select("*").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) return fail(request, "Draft changed while preparing review", 409);
    return reply(request, { status: "ready_for_browser_review", published: false,
      review_url: `https://tryrocket.ai/submit?mcp_draft=${encodeURIComponent(draftId)}`,
      message: "Open the review URL, sign in, inspect the app and click Publish app. This tool does not publish or verify ownership." });
  }
  return fail(request, "Unknown submission action", 400);
}

Deno.serve(async (request) => {
  const access = cors(request);
  if (!access.allowed) return fail(request, "Origin not allowed", 403);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: access.headers });
  if (request.method !== "POST") return fail(request, "POST required", 405);
  if (!origin || !anonKey || !serviceKey) return fail(request, "MCP account service unavailable", 503);
  if (limited(request)) return fail(request, "Too many requests", 429);
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return fail(request, "JSON required", 415);
  try {
    const body = await readBody(request);
    if (!body || typeof body.action !== "string") return fail(request, "Action required");
    const token = bearer(request);
    if (token.startsWith(tokenPrefix)) {
      const userId = await ownerForToken(token);
      return userId ? await scopedAction(request, body, userId) : fail(request, "Invalid or expired MCP connection", 401);
    }
    const userId = await normalUser(token);
    return userId ? await management(request, body, userId) : fail(request, "Sign in to manage MCP connections", 401);
  } catch (error) {
    const message = error instanceof Error ? error.message : "MCP account request failed";
    const expected = error instanceof SyntaxError || /^(Invalid|Unknown|App details|A stable|Explicit|Use an HTTPS|Name your|Revoke an existing|Check |Choose |Enter |URL slug|Add |Draft|Request body|Request too large|Published app|This account)/.test(message);
    return fail(request, expected ? message : "MCP account request failed", expected ? 400 : 500);
  }
});
