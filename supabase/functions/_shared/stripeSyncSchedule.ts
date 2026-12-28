/** A shared Stripe account can back several apps; cooldown is per app. */
export function shouldSyncStripeBinding(status: string, lastObservedAt: string | null, now = Date.now()) {
  if (!lastObservedAt || status === "error") return true;
  const observed = Date.parse(lastObservedAt);
  return !Number.isFinite(observed) || now - observed >= 20 * 3600_000;
}
