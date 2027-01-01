# Global Market Microstructure & Institutional Intelligence

## Scope

This phase extends the existing Global Capital Markets subsystem. It does not replace the economic engine, corporate registry, regulatory evaluator, accounting journal, world clock, save manager, or rival league.

All companies, institutions, orders, quotes, FX marks, capital values, and regulatory outcomes in this module are simulation entities. Exchange/regulator names are reference labels. The application is not connected to real exchanges, brokerages, market data, sanctions feeds, or payment systems.

## Order book and matching

- Each listed security has a central limit order book with independent bid and ask queues.
- Orders are ranked by price first and sequence/time priority second.
- A market order consumes the best available opposite-side limit orders and uses immediate-or-cancel behavior.
- A limit order executes only at its limit price or better. Unfilled GTC quantity remains in the book until filled, expired, or cancelled.
- Self-trading is rejected. Filled quantities are removed from the resting order; partially filled orders retain only their unfilled quantity.
- Open buy orders create buying-power commitments. Open sell orders and pending delivery reservations reduce shares available for additional sell orders.
- Market depth aggregates live resting liquidity by price level. Trading volume increases only from executed matches.

## Clearing and settlement

- Every matched fill creates a settlement record with a simulated T+1 due time (86,400 simulation seconds).
- Buyer funds are debited/reserved at execution. Player cash is reflected as clearing escrow; institutional cash is held in the institution portfolio.
- Equity title and seller proceeds transfer only when the settlement becomes eligible and is processed.
- Player purchases post a balanced receivable journal at execution and reclassify the receivable to market securities at delivery.
- Player sales post cash, disposal of carrying value, fees, and realized gain/loss at settlement.
- Institutional cash and securities positions are updated through their own portfolio subledgers.
- Pending, held, settled, and cancelled states are persisted with the save.

## FX and cross-border cost

- USD, GBP, JPY, IDR, SGD, EUR, and AED begin from explicit gameplay reference rates.
- FX marks evolve deterministically from relative policy-rate assumptions, market confidence, volatility, and mean reversion.
- Market capitalization and portfolio NAV are converted using the current simulated FX mark.
- A settlement stores its execution FX mark so later currency movement does not rewrite historical trade consideration.
- Cross-currency conversions incur a modeled conversion fee based on venue and participant-currency volatility.

## Institutional capital allocation

Five autonomous institutions maintain separate cash balances, equity positions, cost basis, realized P/L, benchmark NAV, risk budgets, investment horizons, and deterministic decision seeds.

Their mandates differ (value, growth, macro, passive, and activist). On periodic review, each agent scores available issuers using fundamental discount, price momentum, sector mandate, macro conditions, target allocation, and portfolio concentration. Agents submit limit orders through the same matching engine as the player. Their target return compounds as a benchmark, while their investment horizon rolls down with simulation time.

## Regulatory controls

- Each institutional participant maps to a legal entity and domicile in the existing Corporate Registry.
- Securities deliveries are passed through the existing regulatory transaction evaluator.
- Sanctions blocks and frozen entities block execution. Screening gaps, regulatory REVIEW, and cross-border conditions can place a fill into a compliance hold.
- Held deliveries remain in escrow/reservation until the associated case is acknowledged. Acknowledgement is an in-game control action, not evidence of real-world legal clearance.
- The UI identifies open cases, jurisdiction, severity, gate status, and related settlement.

## Persistence and offline continuity

Microstructure state is stored inside CapitalMarketsState: resting orders, portfolios, settlements, FX marks, compliance cases, escrow, matching counters, and systemic-stress state. Save schema 14 migrates older saves by initializing this additional layer while preserving existing businesses, cash, journals, and market history.

Online ticks and offline progression both advance the same deterministic microstructure engine. Offline changes are applied only when the offline report is claimed, including settlement journals, market cash changes, realized P/L, and the updated legal registry.

## Core invariants

1. A fill cannot exceed available buyer cash or seller shares after existing reservations.
2. A participant cannot match against its own orders.
3. Market orders do not rest; limit orders may rest only after their remaining quantity passes buying-power/share checks.
4. Settlement does not transfer securities or seller proceeds before the due time and compliance release.
5. Player-facing accounting entries are balanced before state is accepted.
6. FX changes affect current valuation, not historical settlement amounts.
7. Orders, settlements, compliance reviews, and institutional portfolios survive serialization.
