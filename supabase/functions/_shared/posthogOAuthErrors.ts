export const POSTHOG_RECONNECT_ERROR = "PostHog authorization expired or was revoked; reconnect";

export function posthogTokenError(status: number, code: string | null): string {
  if (code === "invalid_grant") return POSTHOG_RECONNECT_ERROR;
  if (code === "invalid_scope" || code === "insufficient_scope")
    return "PostHog read permissions were not granted; reconnect";
  if (code === "invalid_client" || code === "unauthorized_client")
    return "Rocket's PostHog OAuth configuration needs attention";
  if (status === 429 || status >= 500)
    return "PostHog is temporarily unavailable; retry later";
  return "PostHog authorization failed; reconnect";
}

export function posthogNeedsReauthorization(error: unknown): boolean {
  return error === POSTHOG_RECONNECT_ERROR
    || error === "PostHog read permissions were not granted; reconnect";
}
