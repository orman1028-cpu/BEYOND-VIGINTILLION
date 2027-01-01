# Shop Pricing Engine — Policy v1.1.0

## Purpose

Centralize all purchasable Shop prices under transparent, deterministic catalogue rules. The engine prices the 15 core Shop items and the published Corporate Revenue & Economics Engine entitlement. It does not price business acquisition, upgrades, expansions, research materials, financial instruments, or other catalogs owned by their own domain engines.

## Pricing inputs

Each product profile is fixed catalog metadata: necessity and benefit scores (1–5), design urgency (1–5), scope, duration, repeatability, base reference value, rounding increment, and minimum/maximum values.

No player state is passed to the calculation. The engine cannot observe wallet balance, personal savings, company cash, player history, location, or emergency conditions. No real-money conversion is performed.

## Formula

`raw = base × (0.90 + 0.04N) × (0.85 + 0.05B) × (0.98 + 0.015U) × S × D × R`

The engine rounds to the nearest configured increment and clamps to the product's floor and ceiling. Urgency contributes only a narrow bounded factor; it is not a real-time scarcity or dynamic surcharge.

## Policy controls

- Version: `1.1.0`.
- Unknown products or invalid profiles return no price; quote validation fails closed.
- Prices remain consistent across all players.
- A policy or profile change increments the policy version.
- Quotes and completed receipts retain the pricing policy version used to calculate the amount.
- Checkout remains centralized in Shop and uses Financial Core.
- Item effects, prerequisites, payer policy, and duplicate ownership rules remain independent of price calculation.

## Price ladder

| Product | Indicative in-game price |
|---|---:|
| Executive Readiness Brief | $20 |
| Workforce Operations Brief | $15 |
| Governance Activity Brief | $18 |
| Founder Portfolio Intelligence | $30 |
| Research Progress Brief | $15 |
| Operations Resilience Report | $25 |
| Executive Candidate Dossier | $30 |
| Sector Outlook Report | $25 |
| Workforce Skill Program | $50 |
| Resilience Protocol | $120 |
| Founder Signature Asset | $45 |
| Chrono Boost | $35 |
| Research Acceleration | $75 |
| Automation Capacity License | $180 |
| Workforce Scout Service | $90 |
| Corporate Revenue & Economics Engine (permanent player-wide entitlement) | $23,500 |

The premium module's approved fixed price is 10% of the Restaurant acquisition reference, rounded to the nearest USD 500. The current reference is USD 235,000 and is marked `USER_PROVIDED_UNVERIFIED` in the valuation registry. USD 23,500 is an approved internal game-balance price, not a verified real-world benchmark. The active offer uses Personal Savings only, is one-time and permanent, and grants player-wide ownership. Price is identical across players and never depends on wallet balance.

## Balancing telemetry

Track by product and progression cohort: qualified views, quotes, purchases, conversion, time-to-afford, purchase frequency, repeat rate, activation/utilization, effect realization, duration-adjusted value, payback period, personal finance sink ratio, corporate impact, fulfillment failures, reversal, reconciliation, and save/restore failures.

Rebalance from aggregated evidence; never infer price from an individual player's wallet. Keep policy version, profile, approved price, quote, and receipt auditable.
