# Rocket newsletter hygiene: initial dry run

**Status:** analysis only. Automated pruning is disabled. No subscriber was changed.

Snapshot taken January 2, 2027, approximately 10:10–10:16 UTC from Rocket's connected Beehiiv publication. The last three identified regular issues were *Rocket Weekly* on December 16, 23 and 30, 2026. The January 1 sales email was excluded because it was not a regular edition. The report joined active subscriptions to per-post subscriber engagement by normalized email; Beehiiv MCP uses a different `subscriber_id` from the public subscription ID. Post results were paginated by email to avoid unstable page boundaries in the default recent-activity order. No subscriber emails or IDs are stored in this report.

| Measure | Count |
| --- | ---: |
| Active subscribers | 1,557 |
| Individually delivered all three regular issues with zero opens and clicks | 714 |
| Excluded: subscribed less than 30 days before the snapshot | 308 |
| Excluded: paid or tier unknown, among the remaining 406 | 0 |
| Excluded: internal or test address, among the remaining 406 | 1 |
| Excluded: explicitly protected, among the remaining 405 | **Not yet verifiable** |
| Provisional inactive candidates before a manual protection list exists | 405 |
| Provisional share of active list | 26.01% |
| Projected active list after all provisional removals | 1,152 |
| Actual eligible for action now | **0** |

The December 30 issue was sent at 21:00 UTC. Its 72-hour engagement window closes **January 2 at 21:00 UTC**. Counts must be recalculated after that point. The provisional 26.01% exceeds the required 10% maximum per run, so the operation would pause for approval even after the grace period. No manual protection tag or list is configured in Rocket or Beehiiv; the only existing Beehiiv subscriber tag observed was `creator`. A production run must fail closed until a protected-subscriber source is configured.

## Provider capability and release blocker

Rocket's deployed `BEEHIIV_API_KEY` currently only creates subscriptions. The documented public [subscription list API](https://developers.beehiiv.com/api-reference/subscriptions/index) provides lifetime received/open/click statistics, not the subscriber's per-edition delivery and open records. The documented [post API](https://developers.beehiiv.com/api-reference/posts/llms.txt) exposes aggregate post statistics and per-link click subscribers, but no per-post delivered/opened audience endpoint. Beehiiv's connected MCP supplied the subscriber-level engagement used above; that user-authorized OAuth connection is not a server credential for Rocket's scheduled functions. Beehiiv's native segment builder supports per-post received/opened/clicked conditions, but its [public segment creation API](https://developers.beehiiv.com/api-reference/segments/create) only accepts explicit subscriber lists or custom-field filters. It cannot rotate a native segment to the latest three regular editions through Rocket's existing API key.

The exact requested automatic process therefore cannot be released safely using the current server integration. `src/lib/beehiivHygiene.ts` implements and tests conservative eligibility and safety gates for a future authorized subscriber-level provider adapter. It makes no Beehiiv API calls and cannot unsubscribe anyone. There is no scheduled job or admin toggle in this PR, because those would imply a functioning source of per-edition evidence that Rocket does not currently have.

## Safe completion path

Obtain a documented, server-authorized Beehiiv capability that returns per-post **received, opened and clicked** rows (or a programmatically maintainable native segment with equivalent conditions). Then connect it to Rocket's existing scheduled infrastructure, add the protected list and admin controls, recheck candidates immediately before Beehiiv's inactive-status update, and keep the 10% cap and first-run approval gate. Until that capability is confirmed, do not use aggregate open rates or a days-since-open approximation to prune subscribers.
