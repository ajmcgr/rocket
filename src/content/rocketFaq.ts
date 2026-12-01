export type FaqSection = {
  id: string;
  title: string;
  questions: { q: string; a: string }[];
};

export const faqSections: FaqSection[] = [
  {
    id: "about",
    title: "About Rocket",
    questions: [
      {
        q: "What is Rocket?",
        a: "Rocket is an open app platform for discovering software, presenting apps, and connecting buyers with owners who choose to sell. You can browse public listings without an account.",
      },
      {
        q: "Who is Rocket for?",
        a: "People looking for useful software, founders growing an app, and buyers or sellers exploring software acquisitions.",
      },
      {
        q: "Is Rocket free to use?",
        a: "Browsing, app submission, claiming, a basic app profile, and the [valuation calculator](/sell) are free. Optional developer, advertising, creative, app-payment and completed-acquisition services have separate charges; see [Pricing](/pricing).",
      },
      {
        q: "How does Rocket make money?",
        a: "Rocket sells a $99/year Developer membership, paid advertising and creative plans. It also charges 5% on eligible Buy with Rocket app payments and a closing fee when a Rocket acquisition successfully closes. These are different products and fees.",
      },
      {
        q: "What types of software can I list?",
        a: "Rocket lists public software products including SaaS, web and mobile apps. The app must meet the submission requirements; a listing is not an endorsement or a guarantee that the business is saleable.",
      },
      {
        q: "Can I list software built with AI or a vibe-coded app?",
        a: "Yes, if it meets the same listing and ownership requirements. Be clear about what works, the code and third-party dependencies, and what a buyer would actually receive.",
      },
      {
        q: "How is Rocket different from an acquisition-only marketplace?",
        a: "Rocket combines free software discovery and developer profiles with an optional [Marketplace](/marketplace), [Sell my app](/sell) flow, valuation estimate, and private Deal Rooms. Availability of a feature does not verify a seller's claims or guarantee a transaction.",
      },
      {
        q: "Are all apps on Rocket reviewed or recommended?",
        a: "No. An indexed app is one Rocket knows about; Rocket Picks are explicit editorial selections. A claim, domain check or connected metric provides specific evidence, not an overall quality guarantee.",
      },
    ],
  },
  {
    id: "selling",
    title: "Selling your app",
    questions: [
      {
        q: "How do I sell my app on Rocket?",
        a: "Start at [Sell my app](/sell). Enter app and sale details, then sign in or create an account. Claim an existing app or submit a new one, verify its domain, review the listing, and explicitly choose Publish listing. A valuation is optional.",
      },
      {
        q: "Is it free to list an app for sale? Are there upfront fees?",
        a: "The basic app submission and Marketplace listing flow has no upfront Rocket listing fee. A Rocket closing fee applies only if a deal successfully closes; optional paid services are separate.",
      },
      {
        q: "What commission does Rocket charge sellers?",
        a: "For a USD acquisition, Rocket's combined closing fee is 3% of the agreed price, with a $99 combined minimum. Buyer and seller split it equally, so the seller normally pays 1.5%, or $49.50 when the minimum applies. Third-party charges are separate.",
      },
      {
        q: "Can I sell a pre-revenue app, SaaS business or mobile app?",
        a: "Yes, eligible software can be listed even without revenue. Describe its users, assets, costs and operating history honestly. Buyers decide whether it fits their criteria.",
      },
      {
        q: "Do I need verified revenue to list?",
        a: "No. Revenue verification is optional. Self-reported figures remain the seller's claims; buyers should request evidence and do their own due diligence.",
      },
      {
        q: "Do I need to verify ownership?",
        a: "Yes, publishing a Marketplace listing requires domain verification for the app. This check does not establish legal ownership of the business, its code, brand or other assets.",
      },
      {
        q: "Can I list without an asking price?",
        a: "Yes. The asking price is optional. You can mark the app For sale or Open to offers and discuss pricing with buyers.",
      },
      {
        q: "How do buyers contact me?",
        a: "Interested buyers can contact the owner from an eligible [Marketplace](/marketplace) listing. Signed-in parties can continue in Rocket Inbox and, where available, a private Deal Room.",
      },
      {
        q: "Can I negotiate offers?",
        a: "Yes. A Deal Room supports offers and counteroffers. Review the current price, terms and fee quote before accepting. Neither an enquiry nor an offer guarantees a sale.",
      },
      {
        q: "Can I change my asking price or remove my listing?",
        a: "An eligible verified owner can edit sale settings in My Apps or choose Not for sale to stop showing the listing. Existing private conversations are not automatically erased.",
      },
      {
        q: "How long will it take to sell? What if it does not sell?",
        a: "There is no promised timeline, buyer or outcome. Keep the listing accurate, respond to serious enquiries, or remove it whenever you no longer want it advertised.",
      },
      {
        q: "Can I list on another marketplace too?",
        a: "Rocket's basic listing does not claim exclusivity. Check any separate agreement you sign with a buyer, broker or other marketplace before making conflicting commitments.",
      },
      {
        q: "How can I improve my chance of selling?",
        a: "Give buyers a precise product description, realistic price, clear asset inventory, recent financial and traffic evidence where available, and honest answers about risks. [Verified traction](/docs) can add context but does not guarantee a sale.",
      },
    ],
  },
  {
    id: "valuation",
    title: "App valuations",
    questions: [
      {
        q: "How much is my app worth?",
        a: "Use the free [valuation calculator](/sell) for an illustrative range. A buyer's final price can differ after negotiations and due diligence.",
      },
      {
        q: "How does Rocket calculate the estimate?",
        a: "The calculator uses the revenue, growth, traffic, profit and operating history supplied or imported by you, then applies its current model to show a central estimate and range. It is a starting point, not an independent appraisal.",
      },
      {
        q: "Is the calculator free? Do I need an account?",
        a: "It is free and can be used without signing in. You need an account and an eligible, domain-verified app to publish a sale listing.",
      },
      {
        q: "How are SaaS and pre-revenue apps valued?",
        a: "Rocket uses positive monthly profit as the primary basis, or recurring revenue for eligible subscription businesses without positive profit. A pre-revenue app can be listed, but the calculator does not produce a dollar estimate without positive profit or eligible recurring revenue; traffic alone cannot justify one.",
      },
      {
        q: "What affects the valuation?",
        a: "Profit or recurring revenue supplies the financial basis. Growth, age, churn, customer concentration, platform dependence, operational complexity and organic traffic share can adjust the multiple. Traffic volume alone adds no dollar value. Buyers may also consider code quality, transferability and liabilities.",
      },
      {
        q: "How accurate is the estimate? Is it a guaranteed sale price?",
        a: "No. It depends on the supplied inputs and model assumptions; it is not an offer, appraisal or guarantee. Verify claims and get independent advice for a significant transaction.",
      },
      {
        q: "Can I share my valuation?",
        a: "Yes. The [Sell my app](/sell) share card can display the app's name, public icon and estimated value. Review the preview before downloading or sharing; your entered revenue and traffic figures are not printed on the card.",
      },
      {
        q: "Is my financial information private?",
        a: "Manual valuation inputs stay in your browser unless you choose an account-based flow. Connected provider metrics are private by default except for the specific badge, range or exact figure you elect to show. The public share card can reveal the estimate if you share it; see [Privacy](/privacy).",
      },
      {
        q: "Can I list after getting a valuation?",
        a: "Yes. You may use the estimate as a starting asking price, edit it or leave price blank. Publication still requires account ownership, domain verification and your explicit confirmation.",
      },
    ],
  },
  {
    id: "buying",
    title: "Buying an app",
    questions: [
      {
        q: "How do I find apps for acquisition?",
        a: "Browse [Marketplace](/marketplace) and filter by category, availability and asking price. A seller-supplied asking price may be absent.",
      },
      {
        q: "How do I buy an app on Rocket?",
        a: "Open a listing, contact the seller, review evidence, make or negotiate an offer in a Deal Room where available, agree on the asset and inspection terms, and complete any provider-led escrow steps. Rocket does not promise every listing will reach a transaction.",
      },
      {
        q: "How do I contact a seller or make an offer?",
        a: "Use Contact Founder on an eligible listing and sign in when prompted. Private discussion starts in Rocket; a Deal Room supports formal offers, counters and acceptance.",
      },
      {
        q: "Can I negotiate or withdraw an offer?",
        a: "The Deal Room supports counteroffers and withdrawal while the offer is still eligible to change. Once terms advance, read the deal and Escrow.com terms before taking action; do not assume you can cancel unilaterally.",
      },
      {
        q: "What fees does a buyer pay?",
        a: "For a USD acquisition, the buyer pays half of Rocket's 3% combined closing fee, or $49.50 when the $99 minimum applies. Escrow.com and any other external charges are additional and depend on the actual transaction terms.",
      },
      {
        q: "What information should I ask the seller for?",
        a: "Ask for a clear asset list, revenue and expense records, traffic sources, customer concentration, code and infrastructure access, intellectual-property rights, liabilities and transfer steps. Use a private channel for sensitive documents.",
      },
      {
        q: "How should I verify financial claims?",
        a: "Connected Rocket badges describe only the supported metric and period. Compare source records, bank or provider statements, refunds, costs and customer data with independent professional advice as appropriate. A badge is not a full audit.",
      },
      {
        q: "What is included in the purchase?",
        a: "Only assets and obligations the parties expressly agree to transfer. Define code, domains, accounts, customer data, licenses, brand rights, support, and exclusions in the signed agreement; a Rocket listing alone does not transfer them.",
      },
      {
        q: "What happens after an offer is accepted?",
        a: "The parties review a versioned deal summary and asset checklist, arrange an appropriate signed agreement, and follow the Escrow.com flow if available for the deal. Accepted offer and Rocket agreement approvals do not move funds or transfer assets.",
      },
    ],
  },
  {
    id: "deals",
    title: "Deal Rooms, escrow and closing",
    questions: [
      {
        q: "What is Rocket Deals?",
        a: "Rocket Deals is the private workspace for an acquisition conversation: offers, counteroffers, a deal summary, asset checklist, messages, document upload and Escrow.com status when configured. It is not a substitute for legal, tax or financial advice.",
      },
      {
        q: "What is Escrow.com and does Rocket hold funds?",
        a: "Escrow.com is the third-party transaction provider used for supported acquisitions. Rocket does not hold acquisition funds; Escrow.com handles its own payment, identity, inspection, release, refund and dispute processes under its terms.",
      },
      {
        q: "Is live acquisition escrow available for every deal?",
        a: "No. Escrow initiation is conditional on eligible USD terms, the parties' approvals and provider availability. A read-only production Escrow.com authentication check succeeded on 21 November 2026, but an end-to-end real-money transaction and closing-fee settlement have not been verified. Treat a transaction as active only after Escrow.com confirms it.",
      },
      {
        q: "How are buyers and sellers verified?",
        a: "Rocket accounts and seller domain verification establish limited platform identity and domain control. Escrow.com may require separate customer identity and payment checks. Neither check proves every business or asset claim.",
      },
      {
        q: "How are acquisition agreements handled?",
        a: "The Rocket deal summary and asset checklist are versioned and can be approved by both parties. They are not signed purchase agreements. Parties may upload a signed PDF privately and should obtain suitable legal advice.",
      },
      {
        q: "Does Rocket create NDAs, letters of intent or asset purchase agreements?",
        a: "Rocket does not currently generate these legal documents in the Deal Room. Parties should arrange any NDA, LOI or asset purchase agreement they need with counsel and upload the final signed agreement where appropriate.",
      },
      {
        q: "How does the buyer fund a transaction?",
        a: "When an eligible Escrow.com transaction has actually been created, both parties follow the provider's instructions. Rocket shows funding only after a verified provider status; a Rocket page or checkout return is not proof of secured funds.",
      },
      {
        q: "How are software assets transferred?",
        a: "The parties agree the exact assets and handover steps. The Deal Room tracks an asset checklist; transfer occurs outside Rocket through the agreed accounts, repositories, domains and contracts. Begin handover only after Escrow.com confirms funds secured.",
      },
      {
        q: "What is the inspection period?",
        a: "A negotiated period for the buyer to inspect the transferred assets under the Escrow.com transaction. The Deal Room accepts a whole 1–30 day period. The provider's actual terms and deadlines control.",
      },
      {
        q: "When does the seller receive payment?",
        a: "Escrow.com controls release after its conditions are met. A Rocket status or checklist approval by itself does not release money. Check the provider transaction for the actual amount and timing.",
      },
      {
        q: "Who pays Escrow.com fees?",
        a: "Escrow.com fees are separate from Rocket's closing fee. Their amount and allocation depend on the provider quote and transaction agreement; confirm both before proceeding.",
      },
      {
        q: "What happens if a transaction is cancelled, refunded or disputed?",
        a: "The provider's transaction status and terms determine next steps. Rocket reconciles supported status changes, but does not independently guarantee a refund or override Escrow.com. Stop handover and contact the provider and Rocket support if statuses conflict.",
      },
      {
        q: "What if a seller does not transfer the agreed assets?",
        a: "Use the provider's inspection or dispute process promptly, preserve evidence, and get legal advice where needed. Rocket can show the deal history and facilitate communication, but cannot compel transfer or decide ownership.",
      },
      {
        q: "What does Rocket verify and what remains my responsibility?",
        a: "Rocket checks domain control and supported provider evidence, enforces Deal Room permissions and displays provider status. The parties remain responsible for due diligence, legal agreements, taxes, transferability and following Escrow.com requirements. Rocket does not guarantee an acquisition outcome.",
      },
      {
        q: "Which currencies can Rocket Deals take to Escrow.com?",
        a: "New escrow-bound offers are restricted to USD. An older non-USD deal may remain viewable, but it cannot proceed to Escrow.com without a new eligible USD offer.",
      },
    ],
  },
  {
    id: "fees",
    title: "Pricing and acquisition fees",
    questions: [
      {
        q: "What is Rocket's acquisition closing fee?",
        a: "The combined fee is 3% of the agreed USD acquisition price, split equally between buyer and seller, with a $99 combined minimum. The fee is payable only on a successfully closed transaction. The accepted offer locks the price and fee quote.",
      },
      {
        q: "What do the closing fees look like at different prices?",
        a: "At $1,000: Rocket fee $99 total, $49.50 per party; buyer total $1,049.50; seller receives $950.50 before external costs.\nAt $10,000: Rocket fee $300 total, $150 per party; buyer total $10,150; seller receives $9,850 before external costs.\nAt $50,000: Rocket fee $1,500 total, $750 per party; buyer total $50,750; seller receives $49,250 before external costs.\nAt $100,000: Rocket fee $3,000 total, $1,500 per party; buyer total $101,500; seller receives $98,500 before external costs.",
      },
      {
        q: "Are Escrow.com and payment processing fees included?",
        a: "No. Rocket's acquisition closing fee is separate from Escrow.com fees, processing charges, taxes and any professional costs. Review the provider quote and transaction terms for actual charges.",
      },
      {
        q: "Is the 5% Buy with Rocket fee the same as an acquisition fee?",
        a: "No. Buy with Rocket charges 5% on eligible app-product payments through Stripe Checkout, plus Stripe processing costs. A software-business acquisition uses the separate 3% combined closing-fee model.",
      },
      {
        q: "What does Rocket Developer cost?",
        a: "Rocket Developer is $99/year per developer account, separate from app submission and acquisition fees. It brings together eligible verified traction, Rocket ID and Buy with Rocket; some advanced tools are in beta. Membership alone does not activate an integration.",
      },
      {
        q: "How much does advertising cost?",
        a: "The listed offers are Featured App at $49 for 7 days and Category Sponsor at $299 for 30 days, subject to inventory and eligibility. Sponsored placement does not change organic rankings or Rocket Picks. See [Advertise](/advertise).",
      },
      {
        q: "What do Brand Studio and Create credits cost?",
        a: "The free creative plan includes 500 one-time credits. Current annual plans listed on [Pricing](/pricing) are Starter $99/year with 500 monthly credits, Pro $166/year with 3,000, and Business $415/year with 15,000. Check the checkout for current billing terms and any separate credit packs.",
      },
    ],
  },
  {
    id: "verification",
    title: "Revenue, traffic and verification",
    questions: [
      {
        q: "What is verified revenue?",
        a: "A supported payment-provider metric fetched and checked through Rocket's connection and sync process. It is evidence about a specific account or mapped products and period, not an audit of the business or guarantee of profit.",
      },
      {
        q: "How does Rocket verify revenue? Which providers are supported?",
        a: "The current verified revenue connection uses Stripe. Owners connect the relevant account, choose total-account or specific-product scope, and run a live sync. Unsupported configurations and sandbox data are not published as verified revenue.",
      },
      {
        q: "What provider permissions are needed for verified metrics?",
        a: "Rocket requests the provider access needed to read the selected revenue or analytics data. Review the provider's authorization screen before connecting. Revenue verification is separate from payment processing, and you can disconnect or revoke a connection.",
      },
      {
        q: "What is verified traffic? Which providers are supported?",
        a: "Verified traffic comes from supported connected analytics. Rocket's app analytics flow supports Google Analytics 4 and PostHog where available; the valuation calculator can import verified GA4 traffic for an eligible app. Availability depends on the particular integration.",
      },
      {
        q: "Can Rocket withdraw my money or access my customers through a read-only metric connection?",
        a: "The separate Stripe revenue verification connection is read-only and cannot withdraw or move funds. Rocket reads subscription data needed to calculate the supported metric, so it may process limited customer-related records; customer-level data is not displayed on the public app profile. Buy with Rocket is a different payment integration. See [Privacy](/privacy).",
      },
      {
        q: "Can I hide revenue or traffic?",
        a: "Yes. Connected metrics are private by default. Supported visibility controls let you hide a badge, show verification only, a range or an exact figure. Check the preview before making a number public.",
      },
      {
        q: "Can I choose which revenue and traffic source appears?",
        a: "An app can select one supported revenue and one supported analytics provider at a time. A provider appears publicly only when its evidence is eligible and you choose supported visibility; connecting alone does not verify the metric.",
      },
      {
        q: "What is the difference between Verified Purchases and Verified Revenue?",
        a: "Verified Purchases are eligible paid Buy with Rocket purchases used in Top Ranked. Verified Revenue is a separate metric from a supported connected payment provider. A purchase does not automatically become a public revenue claim.",
      },
      {
        q: "Can I disconnect a provider?",
        a: "Yes, use the relevant app's connection settings in My Apps. Disconnecting removes public verification; historical private points may be retained as described in [Privacy](/privacy). Revoke access at the provider too if you want to end its authorization.",
      },
      {
        q: "How often are metrics updated, and why might they differ from a provider dashboard?",
        a: "Metrics reflect the last successful sync and the scope and period displayed, not a real-time account balance. Differences can come from product mapping, subscription status, refunds, currency, timezone or unsupported configurations. Inspect the source dashboard before relying on a figure.",
      },
      {
        q: "Does verification prove the seller is legitimate?",
        a: "No. Domain control, connected metrics and Escrow.com identity checks each answer a limited question. Buyers must independently assess ownership, liabilities, financial records and the assets for sale.",
      },
      {
        q: "What is the difference between verified and self-reported figures?",
        a: "Verified figures come from a supported provider connection for a defined scope and period. Asking prices, descriptions, unconnected revenue, costs and valuation inputs can be seller-reported. Look for each label and its provenance.",
      },
      {
        q: "What are Rocket's privacy and security controls for app evidence?",
        a: "Provider data stays private unless the owner chooses a supported public display. Rocket's [Privacy policy](/privacy) explains collection and retention. Do not send API keys, card details or sensitive deal documents through a public listing.",
      },
    ],
  },
  {
    id: "metrics",
    title: "Understanding financial metrics",
    questions: [
      {
        q: "What are MRR and ARR?",
        a: "MRR is monthly recurring subscription revenue for the defined scope. ARR is an annualized recurring-revenue measure, generally 12 times MRR, not necessarily cash collected in a year. Check the metric label and calculation basis.",
      },
      {
        q: "Does MRR include one-time payments or profit?",
        a: "No. Subscription MRR differs from one-time receipts and from profit. Profit subtracts operating costs and other expenses; a high revenue figure alone says little about margins.",
      },
      {
        q: "How are refunds, growth and currencies handled?",
        a: "The displayed provider metric depends on its eligible subscription events, scope, currency and comparison period. Refunds, disputes, exchange rates and reporting cutoffs can change a comparison. Check the source records and metric definition before comparing businesses.",
      },
      {
        q: "What financial records should a buyer review?",
        a: "Review revenue by product and currency, refunds, churn, costs, margin, payment processor and bank records, tax obligations, customer concentration and forward commitments. Ask for evidence for the exact assets and period being sold.",
      },
    ],
  },
  {
    id: "listings",
    title: "App listings and discovery",
    questions: [
      {
        q: "How do I add my app?",
        a: "Open Submit my app with its public URL. If Rocket already has a canonical listing, claim it instead of making a duplicate. A claim starts ownership verification; it does not prove ownership by itself.",
      },
      {
        q: "Does claiming my app verify that I own it?",
        a: "No. A claim starts the ownership process. Domain verification uses a DNS or website challenge to show control of the app's domain, but it does not prove legal ownership of the business or its assets.",
      },
      {
        q: "How does domain verification work?",
        a: "An owner completes a DNS or website challenge for the app's domain. Rocket verifies the challenge before marking domain control as verified. This is required before publishing a sale listing, but is not proof of legal title.",
      },
      {
        q: "Can I edit or manage several app listings?",
        a: "Verified owners can edit supported presentation and sale details for their apps in My Apps. Owner changes do not rewrite third-party reviews, evidence provenance or verification history.",
      },
      {
        q: "Can I remove an app from Rocket?",
        a: "You can disable a sale listing in My Apps. For a correction or removal request about a public app profile, use [Contact](/contact) and provide the app URL and reason; Rocket reviews such requests.",
      },
      {
        q: "How do Rankings work?",
        a: "Top Ranked combines published reviews, current bookmarks and verified purchases with equal weight. Rising reflects the most viewed app pages on Rocket; category rankings need enough eligible apps. Rankings are not a quality guarantee or paid placement.",
      },
      {
        q: "How can I promote my app?",
        a: "Improve its public profile, share it, and consider clearly labelled sponsored placements on [Advertise](/advertise). Paid placement does not buy an organic ranking or editorial Rocket Pick.",
      },
      {
        q: "How do I find apps with MCP servers?",
        a: "In Discover, use the MCP Available filter. It shows apps whose domain-verified owners have declared a public MCP server URL; Rocket does not certify that the server works with every client.",
      },
      {
        q: "Can I share an app or developer profile?",
        a: "Yes. Public app and developer profiles have share links and downloadable cards. You decide where to post them; Rocket does not post to your social accounts for you.",
      },
      {
        q: "What are Rocket 100 and Rocket Recap?",
        a: "Rocket 100 ranks up to 100 eligible builders by public verified MRR; it is not paid placement. Rocket Recap gives signed-in owners a private view of eligible completed-month activity and optional share controls. Missing public figures are not zero activity.",
      },
    ],
  },
  {
    id: "products",
    title: "Other Rocket products and account help",
    questions: [
      {
        q: "What is Rocket ID?",
        a: "Rocket ID is an optional identity integration for eligible developer apps. An indexed app does not automatically support Continue with Rocket; it must be configured by its owner. See [Developer docs](/docs).",
      },
      {
        q: "What is Buy with Rocket?",
        a: "An eligible app can configure a Stripe Checkout offer and verify entitlements server-side. Only individually ready offers show live checkout; the developer's Stripe merchant handles payouts. Rocket charges 5% plus separate Stripe fees.",
      },
      {
        q: "Can I buy every app through Rocket?",
        a: "No. Buy with Rocket checkout appears only on individually configured, ready app-product offers. Business acquisitions are a separate Marketplace and Deals process.",
      },
      {
        q: "What are Rocket MCP and AI agent integrations?",
        a: "A domain-verified owner can declare a public MCP server URL and related API or deployment links. Rocket displays these under Works with AI Agents but does not run or certify the server. See [Docs](/docs).",
      },
      {
        q: "What are Brand Studio and Brand Kits?",
        a: "Rocket's separate creative tools generate brand assets with credits. Download features depend on the plan. See [Pricing](/pricing) for current credits and subscriptions.",
      },
      {
        q: "Do I need an account to browse, save or manage apps?",
        a: "Public discovery does not require an account. Saving apps, claiming a listing, managing integrations or sale settings, and using a Deal Room require signing in.",
      },
      {
        q: "How do I save an app?",
        a: "Select Save on its card or profile and sign in if prompted. Your saved list belongs to your Rocket account.",
      },
      {
        q: "Where do I manage billing, connections and privacy?",
        a: "Use [Settings](/settings) for Rocket billing and account options; manage app-specific connections in My Apps. An independent app's billing is separate unless it uses Buy with Rocket.",
      },
      {
        q: "How do I get help or report an inaccurate listing?",
        a: "Use [Contact Rocket](/contact), include the relevant URL and a short explanation, and do not send passwords, API keys or card details. Review [Terms](/terms) and [Privacy](/privacy) for platform policies.",
      },
    ],
  },
];
