# Rocket commercial SEO audit and 90-day plan

**Prepared:** 5 December 2026 (Asia/Shanghai)
**Objective:** More qualified sellers, buyers and completed acquisitions from organic search. Index count is a diagnostic, not the goal.

## Evidence and limits

- Inspected the current production site, its public robots file and full sitemap; the Rocket codebase at `484e974`; the prior October SEO audit in the Rocket workspace; the connected Google Search Console and GA4 properties; and read-only production seller analytics.
- Search Console property: `sc-domain:tryrocket.ai`. GA4 property: `540469618`. Search Console data lags; GA4 sessions and GSC clicks are different measures and cover slightly different dates.
- No keyword volume, difficulty, competitor ranking or revenue estimate is invented here. No sitewide crawl, field Core Web Vitals sample, complete broken-link scan, or paid keyword export was available. Those remain verification tasks.
- Competitor observations are from their own public pages, not an estimate of their search traffic.

## Current baseline

| Signal | Observed baseline | Interpretation |
| --- | --- | --- |
| GSC search, 4 Sep–3 Dec | 279 clicks; 29,800 impressions; 0.9% CTR; average position 14.5 | Broad search exposure, limited clicks. |
| GSC search, 6 Nov–3 Dec | 28 clicks; 3,860 impressions; 0.7% CTR; average position 17.3 | Recent period is weaker than the three-month average; compare matched periods before calling it a trend. |
| GSC indexation, report updated 30 Nov | 1,831 indexed; 7,239 not indexed | Non-indexed includes 7,103 discovered, 16 crawled, 35 duplicates without selected canonical, 25 redirects, 50 noindex, 5 soft 404, 5 alternate canonicals. These groups require different treatment. |
| Live sitemap, 5 Dec | HTTP 200; 9,622 unique URLs; 9,418 `/apps/` URLs; `/sell`, `/marketplace`, and `/valuation-methodology` included | Sitemap is fresh and valid. GSC's 9,508 discovered count is from its own last processing, not the current live count. `/valuation` redirects to `/sell` and is correctly absent. |
| GA4 acquisition, 7 Nov–4 Dec | 61 Organic Search sessions, 45 engaged; 46,159 total sessions, 44,776 classified Direct | Organic share is about 0.13% of reported sessions. GA4 flagged anomalous direct spikes; do not treat the direct total as a clean acquisition denominator. |
| GA4 conversions | Zero *configured key events* | This is missing conversion configuration, not proof of zero seller actions. |
| Seller analytics, 7 Nov–5 Dec | One explicitly `organic_search` valuation page view and one start; no explicitly attributed completed valuation | Legacy events with null source are substantial, so organic completions cannot be inferred as zero. |
| Public acquisition supply | One approved, public `for_sale` listing | A narrow public buyer inventory limits category landing page usefulness today. |

Search Console's recent leading queries are mostly individual app names (for example Rendastic, Image2URL, Humo AI, Voice Sheet), rather than acquisition or valuation terms. Recent leading pages include `/` (5 clicks, 302 impressions) and `/pricing`, `/start`, `/compare`, `/advertise`, `/rising`, `/collections`, `/tools` (2 clicks each). `/sell` and `/marketplace` were not in the top ten; that is not evidence of zero impressions or clicks. Export their exact page and query filters next.

## Technical audit

| Area | Finding | Action |
| --- | --- | --- |
| Rendering | Production `/sell` returned HTTP 200 and a title, but no H1 in initial HTML; its server render contained only the loading state while seller copy and FAQs arrived after hydration. `/marketplace` returned an H1, but it was the generic “Marketplace.” | Fixed in this branch: useful, accurate public seller and valuation text is in `/sell` initial HTML, and the marketplace H1 names software businesses for sale. |
| Robots and sitemap | `/robots.txt` permits major search crawlers and references the sitemap. The live dynamic sitemap returns 9,622 unique URLs, with a 15-minute shared cache; source failure returns 503 instead of a partial sitemap. This preserves recent SEO recovery work. | Keep the current sitemap implementation. Audit app eligibility before reducing URLs. |
| Canonicals | `/sell`, `/marketplace`, blog and app routes set canonical URLs. UUID app URLs redirect to slug URLs. `/valuation` redirects to `/sell`. GSC reports 35 duplicate URLs without a selected canonical and five alternates with correct canonicals. | Export those 35 examples and check source links, not just canonical tags. Avoid a second calculator route. |
| Index quality | 7,103 discovered but not indexed URLs versus 9,418 app URLs in the live sitemap. The relationship is suggestive but not a proven one-to-one match. | Join a GSC URL export to public app quality signals. Keep substantial public profiles; examine thin or inaccessible profiles before changing sitemap or robots rules. |
| App pages | Public app loader supplies title, meta description, canonical, SoftwareApplication and breadcrumb JSON-LD, related apps and media. Some app description fallbacks can be generic. | Prioritize factual copy, genuine screenshots, categories and owner evidence on high-potential pages. Do not publish private seller or financial data. |
| Marketplace | SSR loader uses the public approved acquisition listing view, public app view and public trust view, capped at 100 listings. This correctly avoids private deal data. The current inventory is only one public listing. | Improve the existing marketplace page rather than launch empty SaaS/AI/mobile category routes. Check listing visibility and sold/expired handling before any new indexable category. |
| Performance | GSC Core Web Vitals says “No data” for mobile and desktop. Build warns about large JavaScript chunks, but no field failure or page-specific performance defect was demonstrated. | Run page-level Lighthouse and real-device tests for `/sell`, `/marketplace`, and app profiles; prioritize measured defects. |
| Broken links and soft 404 | Five GSC soft 404s. No full internal-link crawl completed. | Export exact URLs and run a targeted crawl before edits. |

## Commercial query map and architecture

Use one strong destination for each intent cluster. These are **hypotheses**, not volume-validated keyword targets; validate with GSC query exports and a keyword tool before prioritizing copy further.

| Intent | Representative queries | Canonical destination | Next action |
| --- | --- | --- | --- |
| Seller | sell my app, sell my SaaS, sell my software business, where to sell my app | `/sell` | One page covers the core cluster, with real workflow and trust explanation. Use articles for distinct questions such as a sale checklist. |
| Valuation | app valuation calculator, SaaS valuation calculator, how much is my app worth, SaaS revenue multiples | `/sell`; supporting `/valuation-methodology` | Keep `/valuation` as a redirect. Explain basis and uncertainty before registration; add original examples only when supportable. |
| Buyer | software businesses for sale, buy a SaaS business, apps for sale | `/marketplace`; individual `/apps/{slug}` | Build public inventory and buyer-helpful listing detail. Create narrower indexable categories only after meaningful live supply and unique content exist. |
| Comparison | Acquire.com alternatives, Flippa alternatives, best SaaS acquisition marketplaces | Editorial pages under `/blog` | Publish evidence-based comparisons with dated criteria, pricing and limitations; avoid unsupported claims. |

Avoid keyword-variant duplicates such as separate thin `/sell-saas`, `/sell-app`, `/app-valuation-calculator` and `/saas-valuation-calculator` routes. Do not index empty “AI businesses for sale” or “micro SaaS for sale” filters. A buyer-specific category can be justified later by sufficient public inventory, unique filtering, stable canonical behavior and useful editorial context.

## Competitor patterns and Rocket opportunity

| Competitor | Observed public pattern | Rocket opportunity |
| --- | --- | --- |
| [Acquire.com](https://acquire.com/home/) | Marketplace, free valuation and seller education connect discovery to a transaction journey. Its [seller guide](https://blog.acquire.com/how-to-sell-your-saas-company-the-founder-s-guide-to-a-high-value-exit/) explains pricing and process. | Build a trustworthy small-app seller journey tied to Rocket's verified app identity and real listings. Publish original guidance from Rocket workflows, not borrowed market claims. |
| [Flippa](https://flippa.com/free-valuation/saas) | SaaS valuation page directly feeds a listing journey; its [SaaS marketplace](https://flippa.com/buy/saas) exposes inventory and buyer filters. | Make `/sell` useful before signup; connect valuation, verification and listing without a second competing calculator page. |
| [Microns](https://www.microns.io/sell-your-startup) | Seller eligibility, pricing, success examples and FAQs are specific. A [public listing](https://www.microns.io/startup-listings/local-businesses-growth-seo-platform) has concrete business information. | Explain Rocket's actual eligibility and verification clearly; add seller success stories only after real outcomes. |
| [Empire Flippers](https://empireflippers.com/marketplace/saas-businesses-for-sale/) | Category-specific SaaS buyer page, live listings, process and trust content. | Defer category pages until Rocket has genuine category supply; use verified owner and public evidence as differentiation. |
| [SideProjectors](https://www.sideprojectors.com/help/what-you-can-list) | Clear guidance on which kinds of side projects can be listed and what transaction support it provides. | State Rocket's real scope and transaction boundaries precisely. |

## Work implemented in this branch

1. `/sell` now renders its seller purpose, workflow, valuation explanation, methodology link and existing expanded FAQs in the initial server HTML, without rendering guest draft fields or private valuation results server-side.
2. Updated `/sell` title and description to match seller and calculator intent while keeping the URL and canonical.
3. Changed `/marketplace` H1 and intro to describe approved public software businesses and link back to selling and valuation.
4. Added a focused SSR regression test. Existing seller flow tests still cover app selection, guest draft, signup handoff and new-app submission.

No new route, schema change, private data exposure, production deployment or major redesign is included.

## Prioritized backlog

Scores are directional judgments based on current inventory and code, **not** paid keyword-volume or difficulty data.

| Rank | Opportunity | Intent / feasibility / effort | Next proof point |
| --- | --- | --- | --- |
| 1 | Ship the `/sell` SSR and metadata fix in this PR | High seller and valuation intent; low effort; measurable quickly | GSC `/sell` impressions and organic valuation starts by landing page. |
| 2 | Configure GA4 seller milestones as key events and audit source persistence | High conversion value; low-medium effort | Organic starts → completions → signup → verification → public listing, without financial properties. |
| 3 | Export GSC's 7,103 discovered and 35 duplicate URL examples, cross-check with app quality | High crawl efficiency; medium effort; avoid blanket deindexing | Indexed share of substantial app pages, crawl and impression changes. |
| 4 | Improve public listing completeness for the current marketplace inventory | High buyer intent; supply constrained; medium effort | More approved public listings with accurate owner, business model, category, screenshots and authorized asking price. |
| 5 | Publish original seller and buyer guides linked from `/sell`, `/marketplace` and relevant app profiles | Medium-high intent; medium effort | Non-branded commercial impressions, qualified seller sessions, buyer enquiries. |
| 6 | Page-level mobile rendering and performance audit | Medium intent, medium effort | Measured field or lab issues on revenue routes. |
| 7 | Consider a SaaS buyer category page after inventory threshold is met | High intent but low current feasibility | Enough approved, differentiated public SaaS listings for a useful page. |

## Ranked 90-day editorial backlog

Each article needs a named owner, factual review, original examples or product screenshots, appropriate internal links and a clear conversion path. Publish in this order if expertise and evidence are available; do not fill a calendar with generic copy.

1. **How to sell a SaaS business:** Rocket's actual steps from draft to domain verification, public listing and buyer enquiry. Link to `/sell`.
2. **How to value a micro SaaS:** Work a transparent hypothetical example through Rocket's documented calculator and explain its uncertainty. Link to `/sell` and `/valuation-methodology`.
3. **What buyers need before making an offer on an app:** Public listing evidence, access boundaries, due diligence and offer flow. Link to `/marketplace`.
4. **Selling an app with no revenue:** Separate saleability, assets and speculative value; avoid inventing a dollar multiple.
5. **Preparing a SaaS for acquisition:** Transferability, documentation, customer concentration, code and account access.
6. **How to buy your first software business:** Budget, diligence, operational handoff and realistic risk.
7. **Revenue verification versus seller claims:** Explain what Rocket actually verifies and what remains self-reported.
8. **How software acquisition escrow works:** Only after legal/product review of Rocket's real transaction flow; avoid implied guarantees.
9. **How to sell a vibe-coded app:** IP, dependencies, security, maintenance and transferability; use authentic seller examples.
10. **AI app valuation factors:** Model costs, provider risk, retention, margins and defensibility; no unsupported benchmark.
11. **Acquire.com, Flippa and Rocket comparison:** Publish only after checking current fees/features and stating differences accurately.
12. **A real Rocket acquisition case study:** Only after a completed transaction and seller/buyer permission.

## Measurement specification

Report weekly by landing page, source and campaign, with **unavailable** shown separately from zero:

`GSC non-branded commercial impressions/clicks/CTR/position → GA4 organic landing sessions → valuation_started → valuation_completed → valuation_signup_completed → ownership_verified → public listing_published → qualified offer → completed acquisition → collected commission`.

Use existing `valuation_*` and acquisition event families, existing attribution handoff, GSC, GA4 and admin reporting. Mark the relevant existing GA4 events as key events after confirming ingestion; do not add a parallel tracker. Deduplicate by journey/session identity and do not send entered revenue, profit, valuation amount, draft text or private contact data as event properties. Current GA4 key-event configuration and null-source legacy records prevent a reliable historical organic revenue baseline. For a comparison, record counts and rates on a 28-day pre-change window, then use the same source filters and lag after deployment.

## 30 / 60 / 90 days

- **Days 1–30:** Review and deploy this focused PR after approval; verify production SSR and mobile; configure conversion key events; export exact GSC `/sell` and `/marketplace` queries, indexing examples and soft 404s; publish the first two evidence-backed guides. Baseline organic listing starts and qualified enquiries.
- **Days 31–60:** Improve completeness of approved public listings; audit crawl eligibility and canonical issues on sampled app pages; publish buyer diligence and pre-revenue sale guides; link articles to the existing routes. Compare commercial-query impressions, valuation completions and public listing creation with the pre-change period.
- **Days 61–90:** Expand original content only where GSC shows demand; test buyer category landing page only if approved inventory supports it; publish a real case study if consent exists; review offers, acquisitions and commission attribution before scaling content volume.

## Validation and remaining blockers

- Focused tests: 8 passed in two files. TypeScript: `tsc --noEmit` passed. Production build completed after clearing a stale generated Nitro cache in shared `node_modules`; no source-code change was needed for that environment error. `git diff --check` passed.
- Production has not been updated. After deployment, confirm `/sell` initial HTML has its H1 and FAQ, `/marketplace` H1 is descriptive, title/canonical are correct, and private draft data is absent.
- Full GSC URL export, exact commercial query volumes, GA4 key-event configuration, full site crawl, field performance data, organic registrations/offers/revenue attribution and a larger public acquisition inventory remain open. Do not interpret their current unavailability as zero activity.
