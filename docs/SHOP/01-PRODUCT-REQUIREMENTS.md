# Product Requirements — Founder Marketplace & Personal Commerce

## 1. Product vision

The Shop is the canonical in-game marketplace through which the player discovers and acquires optional services, capabilities, consumables, entitlements, and founder assets. It is designed to grow with Beyond Vigintillion without requiring each gameplay module to implement its own store.

The intended experience is **one Shop, multiple contextual entry points**. Players may open the main Shop to explore the catalogue or open a relevant offer directly from Executive Recruitment, Workforce Management, Research & Development, Global Strategy Lab, Operations, or Profile.

This is a simulated in-game economy. The Shop does not process real-money payments, sell real goods, connect to external merchants, or create real-world financial obligations.

## 2. Problem statement

The game has multiple systems that can benefit from optional services and progression tools. Placing purchase controls independently in each module would create duplicated catalogues, inconsistent prices, conflicting eligibility rules, repeated checkout logic, fragmented purchase history, and untraceable money movements.

The Shop must centralize product discovery, offers, quotes, eligibility, payment routing, fulfillment, inventory, entitlements, receipts, and purchase history while allowing contextual access from gameplay modules.

## 3. Product principles

- **One commerce domain:** all Shop entry points call the same catalog and purchase orchestration.
- **Existing systems first:** reuse candidate generation, talent registry, training, research, automation, world-time, and finance engines.
- **Financial separation:** personal funds, founder sponsorship, and corporate treasury have different payer adapters and accounting treatment.
- **Optional acceleration, not mandatory autonomy:** purchases may add capacity, insight, or convenience, but may not disable essential base gameplay.
- **Explainable value:** show exact price, payer account, beneficiary, effect, duration, restrictions, and renewal behavior before confirmation.
- **Deterministic and offline-first:** current catalogue and purchase rules must work without network access.
- **Progression-aware, not wallet-targeted:** recommendations may use progression, needs, capacity, and eligibility, but must not manipulate prices based on the player's current balance.
- **Extensible by contract:** adding an offer with an existing effect adapter is configuration work; inventing a new effect requires a new typed adapter, tests, and a code release.
- **No loss of existing state:** purchases must not overwrite historical game, finance, career, or company records.

## 4. Target users and actors

| Actor | Need |
|---|---|
| Player / Founder | Discover useful optional products and understand value, cost, beneficiary, and consequences |
| Shop UI | Present canonical catalogue and contextual product details |
| Gameplay module | Request a relevant Shop destination without owning its own checkout |
| Commerce Engine | Validate, quote, purchase, fulfill, and record the result |
| Financial Core | Authoritatively debit personal funds and maintain double-entry integrity |
| Corporate accounting adapter | Execute corporate-funded purchases only through existing company treasury rules |
| Product effect adapter | Apply a known, typed and bounded gameplay effect |
| Save manager | Persist catalogue-owned state, inventory, entitlements, contracts, and receipts safely |

## 5. Goals and measurable outcomes

### Primary goals

1. One canonical Shop catalogue and checkout.
2. One auditable purchase lifecycle used by all entry points.
3. No duplicate personal balance or corporate ledger.
4. Extensible product and offer definitions.
5. Clear inventory and entitlement lifecycle.
6. Contextual purchase entry points that return the player to the originating module.
7. Offline reload and save migration safety.
8. Product recommendations that are useful rather than balance-manipulative.

### Success metrics

- 100% of Shop purchases have one idempotent purchase ID and a matching canonical payment reference.
- 100% of completed personal purchases reconcile to the selected personal account and a balanced Financial Core journal.
- 0 unfulfilled completed purchases; 0 duplicate debits after retry or reload.
- 0 personal purchases that directly mutate corporate treasury.
- 0 corporate purchases that silently debit personal funds.
- 100% of contextual Shop launches resolve through the central catalogue and return to a valid in-game route.
- Product utilization, purchase frequency, time-to-afford, effective value, and personal wealth sink ratio are measurable.
- Existing gameplay flows remain available when the Shop is unavailable or a product is locked.

## 6. Scope

### In scope

- Main Shop destination and catalogue.
- Category/product/offer registries.
- Search, filters, sorting, product detail, comparison, recommendations, and favorites.
- Eligibility and quote generation.
- Purchase preview and confirmation.
- Personal payer through the existing Financial Core.
- Payer policy metadata for personal, corporate, and future founder-sponsorship paths.
- Inventory, permanent entitlements, timed entitlements, consumables, service contracts, receipts, and history.
- Renewal and cancellation controls for supported service contracts.
- Contextual Shop launches from gameplay modules.
- Deterministic catalog versioning and save migration.
- Bounded typed product effect adapters.
- Pricing configuration and balance analytics.

### Explicitly out of scope for the first release

- Real-money purchases, payment gateways, external checkout, cash-out, or real merchant settlement.
- Multiplayer trading, gifting, auctions, player-to-player transfers, and user-generated products.
- Remote executable catalogues, remote code, arbitrary scripts, or server-pushed effects.
- Automatic recurring debit/subscriptions until cancellation, offline billing, grace periods, and recovery are implemented and tested.
- Corporate asset purchases routed through personal funds without a formal accounting bridge.
- Products that bypass executive autonomy, recruitment eligibility, research prerequisites, workforce payroll, or core simulation rules.
- Unrestricted random loot/draw products or undisclosed odds.

## 7. Product taxonomy

### Categories

1. Talent Acquisition & Workforce Intelligence
2. Time & Simulation Acceleration
3. Automation & AI Capability
4. Intelligence & Strategy
5. Training & Productivity
6. Protection & Resilience
7. Founder Assets & Legacy

The category registry is extensible. The UI must not assume a fixed category count.

### Product types

| Type | Lifecycle | Example |
|---|---|---|
| Consumable | Purchased, stored, consumed once or by charges | Market intelligence report |
| Permanent entitlement | Owned and retained | Permanent analysis capability |
| Timed entitlement | Active until simulation-time expiry | Temporary capacity license |
| Service contract | Pending, active, paused, completed, cancelled, expired | Training program |
| Capacity upgrade | Adds a bounded slot/capacity through a supported adapter | Additional analysis capacity |
| Personal asset / cosmetic | Owned persistently; may be equipped | Founder office collectible |

Every product must declare its type, category, version, price policy, payer policy, target scope, eligibility policy, fulfillment adapter, stack policy, expiry policy, and disclosure text.

## 8. Core user journeys

### Journey A — Browse and buy from Shop

1. Open Shop from primary navigation.
2. Browse categories, search, filter, sort, or view recommendations.
3. Open product detail and compare relevant alternatives.
4. Select target if the product requires a company, role, project, or player target.
5. Select an eligible payer account where applicable.
6. Review quote, item effect, duration, restrictions, expiry, beneficiary, and total cost.
7. Confirm; engine revalidates the quote and eligibility.
8. Receive a purchase result, receipt, and inventory/entitlement update.
9. Return to the Shop or open the acquired service.

### Journey B — Contextual purchase from a module

1. Player selects an in-module Shop action.
2. Module sends a validated `ShopContext` containing the product/category/offer and target.
3. Central Shop opens the selected product with context preserved.
4. Central quote and checkout run exactly as in Journey A.
5. Result is shown and the player can return to the originating module.
6. The source module reads the resulting entitlement or effect from canonical state.

### Journey C — Use a stored item or entitlement

1. Open Shop Inventory.
2. View ownership, remaining charges, status, target, activation conditions, expiry, and effect.
3. Select use/activate/renew/cancel where permitted.
4. Engine validates state and applies the matching typed adapter.
5. Inventory and operation history update once.

### Journey D — Failed or stale purchase

1. The quote becomes stale, the item is no longer eligible, or funds are unavailable.
2. The confirmation step revalidates and rejects the stale request.
3. No debit or fulfillment occurs.
4. UI explains the specific reason and can request a fresh quote.

## 9. Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | One canonical category, product, and offer registry must power every Shop entry point. |
| FR-02 | Catalogue definitions must use stable IDs and explicit versions. |
| FR-03 | Products and offers must be independently defined; one product may have several offers and price policies. |
| FR-04 | The Shop must support catalogue search, category filtering, sorting, and product detail. |
| FR-05 | Recommendations must use progression and gameplay needs, never current wallet balance as a pricing input. |
| FR-06 | Every purchase must generate a quote containing price, currency, payer, beneficiary, target, policy version, and expiry/revalidation data. |
| FR-07 | Confirmation must revalidate eligibility, target, offer, account, price version, and available funds. |
| FR-08 | Personal payments must post through the existing Personal Finance / Financial Core interface. |
| FR-09 | Corporate payments must use a distinct corporate adapter and existing corporate journal rules. |
| FR-10 | Founder sponsorship must be explicit and must not create corporate assets without matching corporate accounting. |
| FR-11 | A successful purchase must create a receipt and the applicable inventory item, entitlement, or service contract. |
| FR-12 | Retries, double taps, reloads, and repeated commands must not duplicate a debit or fulfillment. |
| FR-13 | Product effects must be allowlisted, typed, bounded, and independently tested. |
| FR-14 | Inventory must support use, activation, expiry, charges, renewal, and cancellation according to product policy. |
| FR-15 | Product history must retain a reference to the canonical finance transaction, not become a second ledger. |
| FR-16 | Contextual Shop launches must preserve a validated origin and target, and safely return to the source module. |
| FR-17 | Shop state must serialize, migrate, recover, and reconcile without losing existing saves. |
| FR-18 | Product/offer revisions must preserve old receipts and active entitlement behavior. |
| FR-19 | Locked/unavailable products must explain missing prerequisites without implying an implementation exists. |
| FR-20 | All essential base-game systems must continue to function without optional Shop purchases. |

## 10. Non-functional requirements

- Deterministic outcomes for the same saved state, catalogue version, quote, and command.
- Offline-first operation; no network required for core purchases.
- Safe save migration with backup/recovery compatibility.
- TypeScript strictness and explicit discriminated unions for product/effect types.
- No floating-point arithmetic for posted monetary values; use existing `BigNum` utilities.
- Responsive mobile-first UI with thumb-reachable primary actions.
- Accessibility: keyboard operation, visible focus, semantic labels, screen-reader status, and reduced-motion support.
- Performance: catalogue browsing must not trigger expensive full-world simulation or per-card recomputation.
- Financial reconciliation and purchase audit must be deterministic and observable.
- No arbitrary `eval`, remote script, or untrusted executable product data.

## 11. Business rules

1. Shop prices are denominated in the existing personal-finance currency where the personal payer is used; current Financial Core personal currency is USD.
2. Product price is independent of the player's current personal balance.
3. A quote is a snapshot of offer version, price version, payer, beneficiary, target, and policy conditions.
4. An item can be purchased only once where `non_stackable` is declared.
5. Timed stacking is explicit: `highest_only`, `extend_duration`, `charges`, or `non_stackable`.
6. Base autonomy of deployed executives remains available without Shop licenses.
7. No product may bypass role prerequisites, budget limits, governance approvals, research prerequisites, or operating costs.
8. A company asset is funded by corporate treasury or by an explicit founder-capital/sponsorship operation with correct books.
9. Real-time scarcity and real-world countdown claims are not allowed in a client-only offline catalogue. Local limited offers must use deterministic game-time windows or seeded rotation.
10. The player must be able to cancel a future service renewal before the next bill; v1 should default to manual renewal.

## 12. Product acceptance summary

The Shop is acceptable for implementation only when it has a single checkout path, a canonical personal payment route, clear separation from corporate finance, typed effect contracts, save migration tests, contextual navigation, deterministic offline behavior, and a complete set of purchase/recovery tests. See [07 — Roadmap & Acceptance](./07-IMPLEMENTATION-ROADMAP-AND-ACCEPTANCE.md).

## 13. Corporate Revenue & Economics Engine — premium module decision

The Corporate Revenue & Economics Engine is a permanent, player-scoped premium gameplay entitlement. It is intended to unlock Parallel Business Operations and the additive capability bundle defined in [12 — Corporate Revenue & Economics Engine](./12-CORPORATE-REVENUE-ENGINE-PREMIUM-MODULE.md).

The module must be acquired only through the canonical Shop lifecycle. Its payer policy is Personal Savings; Corporate Cash and Cash on Hand are ineligible. Once purchased, one completed receipt creates one permanent entitlement on the player profile/save, valid across all eligible companies owned by that player. Switching companies must not require another purchase.

The product is published as an active Shop offer at the approved fixed in-game price of USD 23,500. It is acquired only through the canonical Shop quote, validation, Personal Savings payment, fulfillment, receipt, and history path. This is an in-game capability unlock, not a real-money product, and it does not grant cash, revenue, assets, staffing, permits, contracts, or free operating capacity.

Existing main production, sales, normal business ownership, base corporate accounting, and previously released gameplay remain available before and after purchase. Only additive premium Parallel Operations capabilities may use the entitlement gate.
