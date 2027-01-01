# Corporate Revenue & Economics Engine — Premium Gameplay Module

**Decision:** Approved product architecture
**Shop status:** AVAILABLE · Approved price USD 23,500 · Purchasable in the central Shop
**Product ID:** `corporate-revenue-economics-engine`
**Entitlement effect:** `corporate.revenue_engine`

## 1. Product definition

**Corporate Revenue & Economics Engine** is the parent premium gameplay module for **Parallel Business Operations**.

It is a one-time, permanent unlock owned by the player profile. After purchase it is available across all eligible companies owned by the same player. It is not attached to the company that happened to be active at checkout.

The module grants capabilities, not money. It does not credit Corporate Cash, Personal Savings, revenue, assets, employees, facilities, contracts, permits, or production capacity.

## 2. Capability scope

- Parallel production and business operations.
- Multiple supplementary revenue streams.
- Concurrent business development.
- Autonomous operations scheduling.
- Revenue portfolio management.
- Economic coupling and optimization.

Each operation remains subject to its own capital requirements, working capital, assets, workforce, payroll, supply chain, contracts, permits, regulation, operating costs, and market demand. The entitlement must never fabricate revenue or make an activity profitable by itself.

## 3. Purchase and ownership policy

| Attribute | Rule |
|---|---|
| Distribution | Central Shop only |
| Payment method | Personal Savings |
| Payer domain | `GameState.personalFinance` through Financial Core |
| Forbidden payer sources | Corporate Cash and Cash on Hand |
| License | Permanent, one-time purchase |
| Ownership scope | Player profile/save, not a company |
| Beneficiary | Player |
| Purchase duplication | Reject when the entitlement already exists |
| Receipt | One canonical Shop receipt and one Financial Core debit |
| Restore | Shop inventory and receipt are restored by canonical save/backup/import |
| New database | None |

The product declares `PERSONAL_SAVINGS` payer policy. Shop account selection for this policy excludes Cash on Hand. The quote and purchase command revalidate the selected account; `purchaseShopOffer` debits only `state.personalFinance`. No Corporate Cash fallback exists.

## 4. Approved price and release status

The Corporate Revenue & Economics Engine is an active Shop offer at a fixed approved in-game price of **USD 23,500** under Shop Pricing Policy v1.1.0.

The price equals 10% of the Restaurant acquisition reference (currently USD 235,000), rounded to the nearest USD 500. The underlying reference is explicitly tagged `USER_PROVIDED_UNVERIFIED`; this is an internal game-balance anchor, not an independently verified market valuation. The approved catalogue price is identical for all players and is not derived from an individual player's wallet.

The offer `offer-corporate-revenue-economics-engine` is registered in `SHOP_OFFERS` and is purchasable through the canonical Shop checkout. The product retains its one-time permanent license, player-wide scope, and Personal Savings-only payer restriction. Cash on Hand and Corporate Cash are not eligible payment sources.

The player-facing Parallel Operations management surface is implemented in `src/components/ParallelOperationsPanel.tsx` and integrated into `CorporateView`. It supports eligible business selection, operating-model selection, launch-cost disclosure, capacity and eligibility checks, revenue-stream registration, pause/resume/cancel controls, and live portfolio totals. Broader cohort-level commerce analytics remain a balancing enhancement, not a purchase blocker.

## 5. Technical entitlement contract

Shop nested state advances from version 1 to version 2. Version 1 is still accepted by the deserializer and normalized to version 2 without deleting existing reports, services, cosmetics, receipts, or favorites. The main save schema is not bumped for this nested Shop migration.

A completed purchase creates a Shop inventory record with:
- `kind: entitlement`;
- `status: OWNED`;
- `effectId: corporate.revenue_engine`;
- `productVersion: 1`;
- `scope: PLAYER`;
- `license: PERMANENT`;
- simulation-time grant timestamp;
- the existing Shop purchase ID and Financial Core payment reference.

The Shop entitlement inventory is the player-level source of truth. `hasCorporateRevenueEngine`, `hasCorporateRevenueEngineCapability`, and `requireParallelBusinessOperations` are canonical guards for future Parallel Operations domain commands. They must be checked by domain commands, not only by UI visibility.

## 6. Legacy gameplay preservation

The entitlement must not guard or disable:
- core production and sales of existing owned businesses;
- normal business acquisition and development paths already available;
- basic corporate accounting, tax, payroll, treasury, and journal integrity;
- existing standalone research, workforce, freelance, creator, or career gameplay;
- previously released autonomous capabilities that are part of the base game.

Only additive premium Parallel Operations features may call the new gate. Do not gate the existing economy tick, base business-production loop, or old `autoProduceEnabled` path under this product.

## 7. Runtime engine implementation and current boundary

The runtime engine is implemented in `src/engine/parallelOperations.ts`. It is additive and does not gate or alter the legacy business production loop.

### Supported v1 operating models

| Model | Share of source-business revenue | Operating cost / stream revenue | Launch cost | Contract term |
|---|---:|---:|---:|---:|
| Service Contract | 3% | 65% | 1% of business reference | 30 simulation days |
| Distribution Partnership | 5% | 80% | 2% of business reference | 30 simulation days |
| Asset Leasing | 2% | 25% | 1% of business reference | 90 simulation days |
| IP Licensing | 4% | 30% | 1.5% of business reference | 60 simulation days |

### Hard economic controls

- Each stream requires the permanent player-wide entitlement and an owned business.
- The source business must currently produce positive revenue and positive operating net income.
- Combined revenue share across active and paused streams for one business is capped at 15%.
- One stream per model/business pair; at most four streams per business.
- Portfolio capacity is four streams per owned business, capped at 40.
- Launch costs debit Corporate Cash and post as operating expenses to the canonical corporate journal. Personal Savings are never debited.
- Revenue and operating costs derive from the source business's existing `revenuePerSec`; the module does not mint fixed payouts or create an independent money faucet.
- A stream auto-pauses when its source business becomes unowned or unprofitable. Expiry uses persisted simulation time.
- Pausing stops accrual. Cancellation releases capacity without refunding the launch cost. Completed/cancelled streams cannot restart.
- IP Licensing requires at least one completed research project.
- v1 requires an active parent entity with USD functional currency; non-USD entities are rejected rather than silently converted.

Every launch and daily accrual is posted through the canonical accounting journal using source type `parallel_operations`. Stream-level and aggregate totals are persisted. Save schema advances to v31; older saves migrate to an empty Parallel Operations state without changing existing balances, businesses, Shop inventory, receipts, or achievements.

### Explicit v1 limitations

This is a bounded revenue-share simulation adapter, not a full external market simulator. v1 does not model independent customer demand, contract counterparties, asset registries, staff rosters, permits, jurisdiction-specific taxes, or detailed IP royalty terms. Those require separate domain systems and regulatory integration before richer operation types are released. Current models are capped abstractions based on already-realized business revenue.

The engine exposes domain commands for stream creation and status changes, and the player-facing management screen is wired through Corporate View. Its live portfolio totals expose cumulative revenue, operating cost, net result, stream capacity, and stream status. The product is available in Shop; broader cohort-level pricing and utilization telemetry can be expanded without blocking the current release.


## 8. Acceptance tests

- An unowned player is denied Parallel Business Operations by the domain gate.
- A player-owned `corporate.revenue_engine` entitlement passes the gate.
- Entitlement survives save/restore and Shop v1 migration.
- Entitlement remains valid when the player changes company ownership/active company.
- Duplicate purchase is rejected once an active offer exists.
- Personal Savings payment policy excludes Cash on Hand and does not touch Corporate Cash.
- The published offer must quote USD 23,500, debit Personal Savings only, create one permanent player-wide entitlement, and reject duplicate ownership.
- Legacy business production and existing gameplay remain available without the entitlement.
- Financial Core and Shop reconciliation both pass for an owned entitlement fixture.