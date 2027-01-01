# Initial Catalogue & Balancing Policy

## 1. Catalogue model

The catalogue must grow by registering categories, products, and offers independently. UI layout, save schema, and module integrations must not assume a fixed product or category count.

A product describes the acquired value. An offer describes the availability and commercial terms. The effect adapter defines what the product actually does.

Stable IDs are required. Renaming a product must not change its ID; replacing its gameplay effect requires an explicit version change and migration policy.

## 2. Initial category registry

| Category ID | Category | Player need |
|---|---|---|
| `talent_acquisition` | Talent Acquisition & Workforce Intelligence | Better information and optional sourcing support |
| `time_acceleration` | Time & Simulation Acceleration | Bounded convenience for simulation progression |
| `automation_ai` | Automation & AI Capability | Incremental tooling and bounded operational capacity |
| `intelligence_strategy` | Intelligence & Strategy | Better visibility into markets, sectors, and risk |
| `training_productivity` | Training & Productivity | Structured skills and productivity support |
| `protection_resilience` | Protection & Resilience | Bounded risk mitigation and recovery support |
| `founder_assets` | Founder Assets & Legacy | Personal assets, identity, office, and collection |

New categories may be added without migrating existing product IDs. Categories may be hidden or retired from discovery while historical owned items remain readable.

## 3. Initial product candidates

These are product concepts for balancing and implementation planning. They are not yet purchasable offers and do not define final prices.

| Product ID | Product concept | Type | Effect adapter | Primary target |
|---|---|---|---|---|
| `talent.executive_dossier` | Candidate Dossier | Consumable | `executive.search_intelligence` | Existing role/candidate |
| `talent.workforce_scout` | Workforce Scout Service | Service contract or consumable | `workforce.scout_service` | Existing company/role |
| `time.chrono_boost` | Chrono Boost | Consumable | `time.chrono_advance` | Player/game |
| `automation.capacity_license` | Automation Capacity License | Timed entitlement | `automation.capacity_license` | Company/domain |
| `intelligence.sector_outlook` | Sector Outlook Report | Consumable | `strategy.market_report` | Sector/company |
| `training.skill_program` | Skill Development Program | Service contract | `training.program` | Employee/team |
| `protection.resilience_protocol` | Operational Resilience Protocol | Timed entitlement or consumable | `protection.resilience_protocol` | Business/company |
| `founder.signature_asset` | Founder Signature Asset | Personal asset | `founder.cosmetic_asset` | Player |

Before an item is added to a release, its effect handler, eligibility, payer policy, target policy, price policy, stack policy, expiry, disclosure, tests, and recovery behavior must be complete.

### Phase 2 shipped catalogue terms

The following offers are now registered in Shop catalogue version `1.1.0`. The personal fee always uses the selected Personal Finance account and the central Shop checkout. Corporate Cash is debited only by a canonical corporate engine command and is never topped up from the player's personal account.

| Product ID | Offer ID | Personal fee | Target / eligibility | Fulfilment and limits |
|---|---|---:|---|---|
| `executive-candidate-dossier` | `offer-executive-candidate-dossier` | $30 | Executive role with a non-empty existing candidate shortlist | Immutable report of up to three existing candidates ordered by competence. Does not generate candidates or bypass appointment checks. |
| `sector-outlook-report` | `offer-sector-outlook-report` | $25 | Any catalogued sector | Immutable snapshot of canonical ownership, operating units, industry level, revenue, expense, net income, asset value and valuation. |
| `workforce-skill-program` | `offer-workforce-skill-program` | $50 | Player-owned business | Calls canonical Corporate Academy training. Company separately pays the Workforce engine's current level cost from Corporate Cash (initial level: $15,000); quote discloses both amounts. One canonical training record per purchase ID; existing training cap and cost growth remain authoritative. |
| `resilience-protocol` | `offer-resilience-protocol` | $120 | Owned sector, essential-services simulation enabled, continuity below 100% | Adds up to 5 percentage points to canonical sector continuity for 3 simulation days, capped at 100%. One active protocol per sector; no company asset or corporate debit. |
| `founder-signature-asset` | `offer-founder-signature-asset` | $45 | Player | Permanent personal cosmetic. Equips Signature Crest as profile emblem; unequip restores the previous emblem. No revenue, productivity, valuation or leaderboard multiplier. |

These are fixed catalogue prices, not wallet-sensitive prices. Quotes revalidate target eligibility and available personal funds at confirmation. The training corporate cost is independently calculated by the existing Workforce training engine. Service time is measured with persisted simulation time, not device wall-clock time.


### Phase 3 shipped catalogue terms

The following offers are registered in Shop catalogue version `1.2.0`. All four use the selected Personal Finance account and the same central checkout, receipt, and inventory path. Corporate funds are never silently transferred from personal accounts.

| Product ID | Offer ID | Personal fee | Target / eligibility | Fulfilment and limits |
|---|---|---:|---|---|
| `chrono-boost` | `offer-chrono-boost` | $35 | Player/game; one purchase per voucher | One-use 60-second simulation advance processed as 30 normal two-second engine ticks. All ordinary revenue, expense, payroll, supply chain, interest, market, research and governance effects run. No direct world-clock mutation. |
| `research-acceleration` | `offer-research-acceleration` | $75 | The currently active R&D project, with positive research output | Processes 900 seconds of the active project through the canonical research engine. Quote shows estimated corporate laboratory operating cost; activation rechecks available Corporate Cash, functioning utilities and current research output, then journals the actual operating cost. It cannot start or replace a project or bypass project prerequisites/materials. |
| `automation-capacity-license` | `offer-automation-capacity-license` | $180 | Corporate group with at least one deployed non-manual executive and autonomy enabled | Seven simulation days. Eligible executive review interval decreases from 21,600 to 10,800 simulation seconds. Appointment, deployment, role competence, autonomy, authority, delegation, budget and governance policy are unchanged. One active license per group. |
| `workforce-scout-service` | `offer-workforce-scout-service` | $90 | Owned business role with an existing approved staffing vacancy | Adds five candidates to the canonical Workforce candidate pipeline. Each candidate retains the Shop purchase reference. No candidate is hired automatically; assessment, interview, offer, onboarding cost, role capacity and payroll rules remain unchanged. The pipeline remains capped at 200 candidates. |

The four personal fees are fixed catalogue prices and do not depend on wallet balance. R&D laboratory cost is a separate operating expense paid by the company only when the voucher is activated; the fulfilled cost is retained in the service record and corporate journal. Workforce Scout does not debit company treasury. Automation Capacity grants no new executive authority. Chrono advances simulation only through the standard tick pathway.
## 4. Category-specific design rules

### Talent Acquisition & Workforce Intelligence

The existing executive candidate pool and workforce candidate sourcing remain canonical. Optional products may add evaluation, a bounded extra sourcing request, or a candidate dossier. They must not:
- create an independent candidate registry;
- guarantee candidate acceptance;
- bypass role eligibility or appointment approval;
- bypass workforce capacity, onboarding cost, or recurring payroll;
- remove basic recruitment access behind a purchase.

Talent rarity is potential/quality metadata, not a guaranteed hiring outcome. Any randomized service must disclose exact odds and a guaranteed minimum result where applicable. The current rarity taxonomy is shared by the existing talent system; Shop must not create another tier system.

### Time & Simulation Acceleration

Chrono Boost must:
- request bounded advancement from the normal game engine;
- apply every normal revenue and cost event during the advanced interval;
- preserve payroll, maintenance, inventory, interest, market, research, and management cadence;
- respect offline progression caps and performance safeguards;
- prevent duplicate use of a consumed charge.

A Chrono item must never grant only the revenue side of the simulation or directly increment the saved world clock without simulation.

### Automation & AI Capability

Base autonomy of an eligible, validly deployed executive remains a core gameplay feature. Paid products may add bounded capabilities such as:
- additional analysis/reporting slots;
- higher but still policy-bounded task throughput;
- expanded monitoring or forecasting;
- convenience tooling or temporary workflow capacity.

Products may not:
- sell the fundamental right to autonomous management;
- bypass delegation, authority, budget, governance, or competence requirements;
- make an executive act outside its role;
- execute arbitrary AI-generated commands without deterministic validation.

### Intelligence & Strategy

Reports are snapshots derived from canonical game state. They should disclose:
- observation time in simulation;
- data coverage and confidence/uncertainty;
- sector/company scope;
- whether the report is advisory or triggers an action.

A report must not guarantee market returns or manufacture data not represented in the simulation.

### Training & Productivity

A training product calls the existing training engine. The training engine remains responsible for eligibility, employee capacity, XP, cost, and skill changes. The Shop owns the purchase/service contract and displays progress; it does not own a parallel skill database.

### Protection & Resilience

Protection effects must specify the event classes covered, reduction/mitigation bounds, duration, exclusions, and whether the protection is consumed on use. It must not erase all business risk or bypass economic consequences without an explicit game rule.

### Founder Assets & Legacy

Personal assets are owned by the player. Cosmetics should not change company valuation, productivity, or leaderboard ranking unless a separate balanced gameplay effect is declared and disclosed. A cosmetic purchase must not debit corporate cash.

## 5. Versioned pricing policy — v1.0.0

All 15 active Shop offers are priced by a deterministic, centralized engine. Each player sees the same price for a product. Prices are not calculated from personal balance, wealth, company size, purchase history, location, or momentary emergencies.

Each profile scores six design attributes: necessity (1–5), benefit (1–5), design urgency (1–5), scope (role/sector/business/player/group/player-wide), duration (snapshot/one use/three days/seven days/permanent), and repeatability (one-shot/repeatable/reusable).

Formula: `raw = base × necessity × benefit × urgency × scope × duration × repeatability`. Necessity is `0.90 + 0.04N`; benefit is `0.85 + 0.05B`; urgency is `0.98 + 0.015U`. Scope factors: ROLE 0.90, SECTOR 0.95, BUSINESS 1.00, PLAYER 1.05, GROUP 1.10, PLAYER_WIDE 1.25. Duration factors: SNAPSHOT 0.80, ONE_USE 0.95, THREE_DAYS 1.00, SEVEN_DAYS 1.20, PERMANENT 1.50. Repeatability factors: ONE_SHOT 0.90, REPEATABLE 1.00, REUSABLE 1.10. The result is rounded to the profile increment and clamped to its floor and ceiling.

### Active Shop price schedule

These are internal USD-denominated simulation prices, not real-money storefront prices. Canonical profiles are stored in `src/engine/shopPricingEngine.ts`.

| Product | Need | Benefit | Urgency | Scope / duration | Price |
|---|---:|---:|---:|---|---:|
| Executive Readiness Brief | 3 | 3 | 3 | Group / snapshot | $20 |
| Workforce Operations Brief | 2 | 2 | 2 | Group / snapshot | $15 |
| Governance Activity Brief | 3 | 3 | 3 | Group / snapshot | $18 |
| Founder Portfolio Intelligence | 4 | 4 | 3 | Player / snapshot | $30 |
| Research Progress Brief | 2 | 2 | 1 | Group / snapshot | $15 |
| Operations Resilience Report | 4 | 4 | 5 | Group / snapshot | $25 |
| Executive Candidate Dossier | 4 | 4 | 4 | Role / snapshot | $30 |
| Sector Outlook Report | 4 | 4 | 3 | Sector / snapshot | $25 |
| Workforce Skill Program | 4 | 4 | 4 | Business / one use | $50 |
| Resilience Protocol | 5 | 5 | 4 | Sector / three days | $120 |
| Founder Signature Asset | 1 | 1 | 1 | Player / permanent | $45 |
| Chrono Boost | 3 | 4 | 3 | Player / one use | $35 |
| Research Acceleration | 4 | 4 | 4 | Business / one use | $75 |
| Automation Capacity License | 5 | 5 | 4 | Group / seven days | $180 |
| Workforce Scout Service | 5 | 4 | 4 | Business / one use | $90 |

A permanent cosmetic can have a long duration but low gameplay necessity. A temporary resilience or automation service may have more urgency and business impact. Duration and utility are therefore scored separately.

### Premium permanent module reference price

Corporate Revenue & Economics Engine has an **indicative internal calibration of $12,250**. Its base value is 2% of the Restaurant acquisition reference, followed by player-wide scope, permanent duration, reusability, necessity, and benefit factors. The Restaurant reference is explicitly tagged `USER_PROVIDED_UNVERIFIED`; the result is a provisional in-game anchor, not an independently verified market value. The product remains preview-only with no active offer or checkout.

### Price governance

- All players receive the same price for the same product.
- Player wallet balance, personal savings, company cash, location, player history, and crisis state are excluded from pricing inputs.
- Urgency is static catalog metadata; no surge pricing or individualized price discrimination.
- Price-profile or formula changes require a policy-version increment. Quotes and completed receipts retain the policy version used.
- Unknown products or invalid profiles fail quote validation; no hardcoded fallback price.
- Revisions use aggregated product views, qualified quotes, conversion, time-to-afford, activation/utilization, repeat purchase, payback, finance sink ratios, fulfillment, and reconciliation data.

This schedule is a first internal balance baseline, not a universal industry tariff. Tune future revisions from aggregated gameplay telemetry rather than individual player wealth. Roblox creator analytics similarly emphasizes economy sources, sinks, wallet balances, and transaction categories as balancing signals.

## 6. Bundles, limited offers, and renewal

- Bundles must list all included products, their combined effect, any overlap, and stacking behavior.
- Duplicate permanent entitlements should be blocked or converted only by a transparent declared rule.
- Limited offers in offline v1 use deterministic game-time windows or seeded rotations. Do not claim real-world scarcity without server authority.
- Time-limited offers must not use device wall-clock time as a security boundary.
- v1 service renewal is manual.
- Future recurring contracts require a visible billing cycle, next debit, cancellation date, insufficient-funds policy, notice, grace period, and offline recovery before release.
- Favorites and wishlists must not reserve funds or imply a locked price unless a quote explicitly does so.

## 7. Randomness and premium tiers

If a future product uses random selection:
- disclose every possible result and exact probability before payment;
- show any guaranteed minimum result;
- make duplicate handling and pity rules explicit;
- persist the random seed/result and the paid purchase reference;
- apply pity only according to a versioned transparent rule after an actual successful paid draw;
- never sell unlimited refresh attempts with opaque odds;
- ensure the product cannot bypass candidate eligibility or hiring validation.

No final odds or premium price schedule is approved by this document.

## 8. Balance metrics

Track and review the following metrics by product, cohort/progression band, and category:

| Metric | Definition | What it reveals |
|---|---|---|
| Time to Afford (TTA) | Simulated time needed to reach the price from a defined starting point | Progression accessibility |
| Purchase Frequency | Purchases per player per simulated period | Repeat demand and possible overuse |
| Conversion Rate | Purchases divided by qualified product views | Product clarity/value |
| Utilization Rate | Acquired items used or activated divided by acquired items | Whether value is actually realized |
| Effective Value | Measured gameplay benefit relative to disclosed effect | Whether product delivers its promise |
| Payback Period | Simulated time for benefit to offset price | Economic balance |
| Personal Wealth Sink Ratio | Shop personal outflows divided by personal income over a window | Whether Shop drains progression income too aggressively |
| Corporate Impact | Incremental company revenue, cost, capacity, or risk attributable to product | Business economy distortion |
| Fulfillment Failure Rate | Failed/pending grants divided by completed paid intents | Reliability |
| Refund/Reversal Rate | Reversed purchases divided by paid purchases | Product/engine quality |
| Duplicate Prevention Rate | Replayed intents safely returned without a second posting | Idempotency integrity |

Use telemetry and simulation cohorts to tune prices. Do not target a fixed personal balance with adaptive prices.

## 9. Anti-inflation and anti-exploit controls

- Bounded duration, charges, quantities, and capacity.
- No stack multiplier without an explicit stack policy.
- Highest-only policy for mutually exclusive tier/capacity products where appropriate.
- Explicit extension for duration stacking; never add hidden concurrent multipliers.
- Idempotent activation, consumption, renewal, and refund.
- Validate all product effects within engine commands.
- Reconcile inventory against receipts and finance references.
- Preserve deterministic behavior across offline reload.
- Do not allow user-edited save payloads or imported product data to define executable handlers.

## 10. Catalogue growth policy

A product can be introduced in one of three ways:

1. **Existing effect adapter:** add a validated product/offer definition, tests for eligibility and pricing, and UI metadata.
2. **New typed effect:** implement an allowlisted adapter, contract tests, state/save changes if needed, balance validation, and full integration tests.
3. **New authoritative external capability:** requires a separate server/backend architecture and security review; not supported as a live update in the current offline-first client.

Every product release must update the catalogue changelog and preserve compatibility with owned items and historic receipts.

## Corporate capability module — published offer

The **Corporate Revenue & Economics Engine** is published as an active premium offer in the canonical Shop catalogue.

| Attribute | Approved value |
|---|---|
| Product ID | `corporate-revenue-economics-engine` |
| Offer ID | `offer-corporate-revenue-economics-engine` |
| Approved price | **USD 23,500** |
| Price rule | 10% of the Restaurant acquisition reference, rounded to the nearest USD 500 |
| Payer | Personal Savings only |
| License | One-time · Permanent |
| Scope | Player-wide across eligible owned companies |
| Fulfillment | One permanent `corporate.revenue_engine` entitlement and one canonical Shop receipt |

The Restaurant reference is currently USD 235,000 and remains tagged `USER_PROVIDED_UNVERIFIED` in the valuation registry. USD 23,500 is an approved in-game balancing price derived from that internal anchor, not an independently verified real-world valuation. The price is fixed by catalogue policy and never adapts to a player's wallet balance.

The offer unlocks Parallel Business Operations; it does not create cash, revenue, assets, workforce, permits, contracts, or free operating capacity. Each stream still requires a profitable owned business, Corporate Cash for its launch cost, available portfolio capacity, eligible corporate structure, and the normal operating rules. The player-facing management panel is integrated into Corporate View. Corporate Cash and Cash on Hand are not eligible Shop payers.
