# Business Reality Engine

## Purpose

The Business Reality Engine adds a deterministic external-market layer to the existing simulation. It is an internal system: it does not create navigation items or expose engine terminology in the player interface.

## Existing systems reused

The implementation extends, rather than replaces, the existing systems:

- `worldTime` is the single simulation clock.
- `computeEconomy` remains the canonical financial calculation.
- Existing business, supply-chain, workforce, treasury, debt, credit-rating and organization calculations remain authoritative.
- Corporate Finance presents a concise player-facing summary of market conditions.

## Modelled effects

The 120-day simulated market cycle derives four phases from the persisted world clock: expansion, peak, contraction and recovery.

The environment provides:

- A bounded aggregate demand multiplier.
- Sector demand sensitivity, so not every industry moves identically.
- A bounded input-cost index applied to business operating costs and supply-chain production/logistics costs.
- A reference benchmark rate that scales existing borrowing costs; credit-rating spreads remain in force.
- A market-confidence indicator.
- Sector-specific assurance allowances for recurring quality, safety, security and reporting overhead.

The assurance allowance is included in business operating expenses and the corporate finance summary. It is not an additional tax and does not assert that a company is legally compliant.

## Persistence and determinism

All market conditions are derived from `GameState.worldTime`. No additional save fields or schema migration are required. The same world-clock value always produces the same conditions.

Offline simulation advances the same world clock between settlement chunks, so the macro environment is recalculated during offline progress rather than being frozen at the login snapshot.

## Interface policy

The market engine, coefficients, sector profiles and formulas remain internal. The player sees only the current cycle, market demand, input-cost movement, benchmark financing rate, confidence and the aggregate assurance operating cost inside Corporate Finance. There is no separate technical menu.

## Scope and limitations

The cycle and sector coefficients are simulation calibration parameters, not a live feed or claims about measured global industry averages. The current business model does not assign individual companies or facilities to countries or legal jurisdictions. Therefore the engine does not yet calculate country-specific corporate taxes, VAT/GST, customs duties, labor-law obligations, sanctions, transfer pricing or licensing requirements. Those require an explicit jurisdiction and operating-location model before they can be represented accurately.

The model is designed as a globally reusable economic baseline, not a substitute for legal, tax or investment advice.
