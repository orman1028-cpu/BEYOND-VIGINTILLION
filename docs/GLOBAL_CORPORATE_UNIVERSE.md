# Global Corporate Universe

## Product contract

The Global Corporate Universe is a fictional corporate world calibrated with real-world economic research. All in-game company names, tickers, profiles and financial outputs are fictional. Publicly known companies are research references only; their identities, reported financial statements and trademarks are not imported into the game catalogue.

The initial release contains 500 fictional companies across the 14 canonical game sectors: 100 fictional public issuers connected to the existing simulated capital-markets engine and 400 privately held companies. The catalogue combines 42 individually authored corporate profiles with 458 deterministic, sector-calibrated company profiles. Each profile receives a dynamic industry rank and a catalogue revenue share calculated against the other fictional entities in that modeled sector. All 500 company identities are generated or authored fiction. The catalogue is deterministic and derived from the canonical game world clock. It does not create a second cash ledger, player asset ledger, or independent ownership system.

## Research reference hierarchy

- Fortune Global 500 methodology: revenue scale and sector representation. A revenue ranking is not a market-capitalization ranking.
- Forbes Global 2000 methodology: sales, profits, assets and market value are different dimensions of corporate scale.
- SEC EDGAR: primary-source filing and financial-statement disclosure practices.
- GLEIF LEI: legal-entity identity and parent/subsidiary relationships.
- UN ISIC and national industry classifications: sector mapping.
- OECD Inter-Country Input-Output tables: aggregate production and inter-industry dependencies, not individual supplier contracts.
- IFRS 10: control, subsidiaries and non-controlling interests.
- OECD corporate governance principles: board oversight, disclosure and conflicts of interest.

These sources guide model structure and parameter ranges. They do not authorize the game to display real companies as game entities or to claim that synthetic financial outputs are real-world disclosures.

## Data classification

| Layer | Meaning | Player-facing treatment |
|---|---|---|
| Research reference | Public data, standards and published sector studies | Not displayed as real-company records |
| Model calibration | Synthetic baselines informed by public research | Identified as simulation assumptions |
| Simulation output | Revenue, operating profit, enterprise value, headcount, growth and financial-health state derived from world time | Identified as fictional game metrics |
| Capital-market state | Fictional stock listings and prices managed by the existing market engine | Identified as simulated equities |

Company profiles contain domicile, sector, sub-industry, scale tier, growth assumption, operating margin, leverage profile, capital expenditure intensity, R&D intensity, workforce scale, valuation multiple, competitive-strength index, competitive moat and strategy.

## Economic model

Company metrics are functions of `worldTime.elapsedSeconds`; they are deterministic and require no additional save state. Public seed-issuer fundamentals feed their own simulated equity valuation drift, while player-created IPOs retain the existing player-sector valuation path. A player's performance in a sector cannot directly overwrite a fictional global issuer's fundamentals.

- Revenue compounds synthetic baseline growth over simulated years.
- A 120-day global cycle produces bounded expansion, peak, contraction and recovery conditions.
- A deterministic company-specific oscillation differentiates firms without non-reproducible randomness.
- Operating margin varies within explicit bounds and is sensitive to company cyclicality.
- Enterprise value is a synthetic revenue-multiple estimate adjusted for modeled operating quality.
- Headcount changes gradually with modeled revenue rather than scaling one-for-one.
- Competitive strength is a bounded index, not measured market share.
- Industry rank and catalogue revenue share are calculated only against the fictional companies included in the same modeled sector. They are not estimates of actual real-world market share.
- Financial health uses sector-aware leverage thresholds. Financial institutions are not compared with industrial firms using an identical debt-to-revenue interpretation.

All metrics are simulation outputs. They are not audited financial statements, live market data, credit ratings or investment recommendations.

## Capital-markets integration

The initial fictional public issuer set contains 100 listings across the existing five simulated market venues. The 20 original authored issuer listings are retained, and 80 generated issuer profiles are assigned unique fictional tickers and listing IDs.

The market listing identifier is the stable link between the company catalogue and the Capital Markets screen. Existing market prices, portfolio positions, trades, fees, dividends and market state remain owned by the current capital-markets state. One legacy issuer display identity is normalized from the previous name and symbol to the fictional Sundara Infrastructure Group / SUND while preserving its listing ID, prices, shares, positions and historical transactions. Deserializing an older save merges newly introduced seed listings into the saved catalogue without replacing persisted listing prices or transactions. New securities on older saves enter the market without rewriting existing investment history.

The existing exchange labels and regulatory labels remain simulation venue references. No real brokerage, exchange, price feed, payment system or settlement rail is connected.

## Architecture boundaries

- `GameState.worldTime` remains the single simulation clock.
- `computeEconomy` remains the authority for player-owned business revenue, expenses, assets and income.
- `GameState.capitalMarkets` remains the authority for player securities, trades, fees, dividends and market state.
- `rivalLeague` remains the autonomous player-versus-rival empire competition system.
- `organization` remains the player holding's board and executive appointment system.
- The Global Corporate Universe is a deterministic world catalogue and analytics layer. It does not credit company revenue to player cash, profit, assets or equity.

No save schema migration is needed. New public seed listings are added through backward-compatible market-state normalization.

## Current limitations

The 500-company release catalogue is a curated simulation universe, not a census of every legal entity in the world. The 458 generated firms use deterministic sector archetypes and synthetic baseline assumptions; they are gameplay participants, not observed legal entities. Private-company financial data is uneven and often unavailable; therefore the initial private-company baselines are explicitly synthetic. Country-specific corporate tax, VAT/GST, customs, labor law, transfer pricing, licensing, export controls and sanctions require a legal-entity operating-location model and versioned jurisdiction schedules.

Supply-chain dependencies are currently modeled at the sector level. The catalogue does not invent named bilateral supplier contracts, market shares or customer concentration. Those require separate sourced datasets or explicit simulation rules.

## Acceptance criteria

- All 500 names and identities are fictional.
- The catalogue has unique IDs, names, tickers and market-listing IDs.
- All 15 canonical sectors are covered.
- One hundred public profiles map one-to-one to simulated capital-market listings; 400 companies remain privately held.
- Company metrics are deterministic for the same world-clock value.
- No global-company metric is credited to player cash, profit, assets or equity.
- Save migration retains existing market prices, positions, transactions and order history.
- The market engine accepts all 15 canonical sectors.
- UI labels disclose fictional identities and simulated financial outputs.
