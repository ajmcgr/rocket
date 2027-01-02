/** Subscriber-level eligibility only. No Beehiiv write is made by this module. */
export type HygieneSubscription = {
  id: string;
  email: string;
  status: string;
  subscribedAt: string | null;
  tier: "free" | "paid" | "unknown";
  tags: string[];
};

export type HygieneEdition = {
  id: string;
  sentAt: string;
  regular: boolean;
  testSend: boolean;
};

export type HygieneEngagement = {
  email: string;
  status: "delivered" | "opened" | "clicked" | "unsubscribed";
  opens: number;
  clicks: number;
};

export type HygieneInput = {
  now: string;
  subscriptions: HygieneSubscription[];
  editions: HygieneEdition[];
  // A missing edition means incomplete provider data and blocks all action.
  engagement: Record<string, HygieneEngagement[] | undefined>;
  consecutiveEditions?: number;
  minimumAgeDays?: number;
  graceHours?: number;
  maximumRemovalPercent?: number;
  protectedEmails?: string[];
  protectedIds?: string[];
  protectedTags?: string[];
};

export type HygieneReport = {
  totalActive: number;
  selectedEditionIds: string[];
  candidateCount: number;
  inactiveBeforeProtection: number;
  excludedRecentlySubscribed: number;
  excludedPaidOrUnknown: number;
  excludedInternalOrTest: number;
  excludedProtected: number;
  projectedActive: number;
  removalPercent: number;
  maximumRemovalPercent: number;
  blockedReason: "insufficient_editions" | "incomplete_engagement" | "awaiting_grace_period" | "removal_cap_exceeded" | null;
  // Keep IDs in process memory. Never serialize this field into admin reports/logs.
  eligibleIds: string[];
};

const normalize = (email: string) => email.trim().toLowerCase();
const validDate = (value: string | null) => value ? Date.parse(value) : Number.NaN;
const internalOrTest = (email: string) => {
  const normalized = normalize(email);
  const [local, domain] = normalized.split("@");
  if (!local || !domain) return true;
  return /(^|[.+_-])(test|qa|demo|internal)([.+_-]|$)/.test(local) ||
    /^(tryrocket\.ai|trylaunch\.ai|trypost\.ai|trymedia\.ai|worksapp\.com|example\.(com|org|net)|localhost|mailinator\.com)$/.test(domain);
};

function wholeNumber(value: number | undefined, fallback: number, min: number, max: number) {
  const result = value ?? fallback;
  if (!Number.isInteger(result) || result < min || result > max) throw new Error("Invalid hygiene setting");
  return result;
}

/** Fail closed on incomplete snapshots, immature editions and the removal cap. */
export function evaluateBeehiivHygiene(input: HygieneInput): HygieneReport {
  const now = validDate(input.now);
  if (!Number.isFinite(now)) throw new Error("Invalid report time");
  const count = wholeNumber(input.consecutiveEditions, 3, 1, 12);
  const ageDays = wholeNumber(input.minimumAgeDays, 30, 30, 3650);
  const graceHours = wholeNumber(input.graceHours, 72, 72, 720);
  const cap = input.maximumRemovalPercent ?? 10;
  if (!Number.isFinite(cap) || cap <= 0 || cap > 100) throw new Error("Invalid removal cap");
  const active = input.subscriptions.filter((s) => s.status === "active");
  const editions = input.editions
    .filter((e) => e.regular && !e.testSend && Number.isFinite(validDate(e.sentAt)) && validDate(e.sentAt) <= now)
    .sort((a, b) => validDate(b.sentAt) - validDate(a.sentAt))
    .slice(0, count);
  const report: HygieneReport = {
    totalActive: active.length, selectedEditionIds: editions.map((e) => e.id),
    candidateCount: 0, inactiveBeforeProtection: 0, excludedRecentlySubscribed: 0,
    excludedPaidOrUnknown: 0, excludedInternalOrTest: 0, excludedProtected: 0,
    projectedActive: active.length, removalPercent: 0, maximumRemovalPercent: cap,
    blockedReason: null, eligibleIds: [],
  };
  if (editions.length !== count || new Set(editions.map((e) => e.id)).size !== count) {
    report.blockedReason = "insufficient_editions";
    return report;
  }
  const engagement = editions.map((edition) => input.engagement[edition.id]);
  if (engagement.some((rows) => !rows)) {
    report.blockedReason = "incomplete_engagement";
    return report;
  }
  // A duplicate row with engagement always overrides a delivered-only row.
  const perEdition = engagement.map((rows) => {
    const byEmail = new Map<string, { received: boolean; engaged: boolean }>();
    for (const row of rows!) {
      const email = normalize(row.email);
      if (!email) continue;
      const previous = byEmail.get(email);
      byEmail.set(email, {
        received: true,
        engaged: Boolean(previous?.engaged) || row.status !== "delivered" || row.opens > 0 || row.clicks > 0,
      });
    }
    return byEmail;
  });
  const protectedEmails = new Set((input.protectedEmails ?? []).map(normalize));
  const protectedIds = new Set(input.protectedIds ?? []);
  const protectedTags = new Set((input.protectedTags ?? []).map((tag) => tag.toLowerCase()));
  for (const subscription of active) {
    const email = normalize(subscription.email);
    if (!email || !perEdition.every((edition) => edition.get(email)?.received && !edition.get(email)?.engaged)) continue;
    report.inactiveBeforeProtection++;
    if (!Number.isFinite(validDate(subscription.subscribedAt)) || now - validDate(subscription.subscribedAt) < ageDays * 86_400_000) {
      report.excludedRecentlySubscribed++;
    } else if (subscription.tier !== "free") {
      report.excludedPaidOrUnknown++;
    } else if (internalOrTest(email)) {
      report.excludedInternalOrTest++;
    } else if (protectedEmails.has(email) || protectedIds.has(subscription.id) || subscription.tags.some((tag) => protectedTags.has(tag.toLowerCase()))) {
      report.excludedProtected++;
    } else {
      report.candidateCount++;
      report.eligibleIds.push(subscription.id);
    }
  }
  report.removalPercent = active.length ? report.candidateCount / active.length * 100 : 0;
  report.projectedActive = active.length - report.candidateCount;
  if (now < validDate(editions[0].sentAt) + graceHours * 3_600_000) {
    report.blockedReason = "awaiting_grace_period";
    report.eligibleIds = [];
  } else if (report.removalPercent > cap) {
    report.blockedReason = "removal_cap_exceeded";
    report.eligibleIds = [];
  }
  return report;
}
