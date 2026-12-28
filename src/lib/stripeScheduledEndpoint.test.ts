// @vitest-environment node
import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { shouldSyncStripeBinding } from "../../supabase/functions/_shared/stripeSyncSchedule";

const source = readFileSync("supabase/functions/rocket-stripe-revenue/index.ts", "utf8")
  .replace(/^import[\s\S]*?from ["'][^"']+["'];\n/gm, "");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function scheduledFixture(liveEnabled: boolean) {
  const secret = "s".repeat(32);
  const env: Record<string, string> = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "service-fixture",
    SUPABASE_ANON_KEY: "anon-fixture",
    ROCKET_GA4_SYNC_SECRET: secret,
    STRIPE_REVENUE_LIVE_ENABLED: String(liveEnabled),
  };
  const from = vi.fn(() => {
    const chain = {
      select: () => chain,
      order: () => chain,
      limit: () => chain,
      then: (resolve: (result: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(resolve),
    };
    return chain;
  });
  let handler!: (request: Request) => Promise<Response>;
  const globals = {
    createClient: () => ({ from }),
    shouldSyncStripeBinding,
    Deno: { env: { get: (name: string) => env[name] }, serve: (fn: typeof handler) => { handler = fn; } },
  };
  new Function(...Object.keys(globals), compiled)(...Object.values(globals));
  const post = (credential?: string) => handler(new Request("https://example.supabase.co/functions/v1/rocket-stripe-revenue", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(credential ? { "x-rocket-sync-secret": credential } : {}) },
    body: JSON.stringify({ action: "scheduled_sync" }),
  }));
  return { post, secret, from };
}

describe("Stripe scheduled endpoint release gates", () => {
  it("rejects absent or incorrect scheduler credentials before reading bindings", async () => {
    const fixture = scheduledFixture(true);
    expect((await fixture.post()).status).toBe(401);
    expect((await fixture.post("wrong")).status).toBe(401);
    expect(fixture.from).not.toHaveBeenCalled();
  });

  it("fails closed when live verification is disabled", async () => {
    const fixture = scheduledFixture(false);
    expect((await fixture.post(fixture.secret)).status).toBe(503);
    expect(fixture.from).not.toHaveBeenCalled();
  });

  it("returns zero work without calling Stripe when no bindings qualify", async () => {
    const fixture = scheduledFixture(true);
    const response = await fixture.post(fixture.secret);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ attempted: 0, succeeded: 0, failed: 0 });
    expect(fixture.from).toHaveBeenCalledTimes(1);
  });
});
