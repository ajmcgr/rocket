/** The web MCP handler only forwards a scoped token. All account authorization
 * and database writes live in the Rocket Supabase Edge Function. */
export class RocketMcpAccount {
  constructor(
    private readonly baseUrl: string,
    private readonly publishableKey: string,
    private readonly token: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  async request(action: string, fields: Record<string, unknown> = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    let response: Response;
    try {
      response = await this.fetcher(
        new URL("/functions/v1/rocket-mcp-account", this.baseUrl),
        {
          method: "POST",
          headers: {
            apikey: this.publishableKey,
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action, ...fields }),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      if (response.status === 401)
        throw new Error("MCP connection expired or revoked");
      if (response.status === 429) throw new Error("MCP request limit reached");
      if ([400, 404, 409].includes(response.status)) {
        const body = (await response.json().catch(() => null)) as {
          error?: unknown;
        } | null;
        if (typeof body?.error === "string") throw new Error(body.error);
      }
      throw new Error("MCP account request failed");
    }
    return response.json() as Promise<Record<string, unknown>>;
  }
}
