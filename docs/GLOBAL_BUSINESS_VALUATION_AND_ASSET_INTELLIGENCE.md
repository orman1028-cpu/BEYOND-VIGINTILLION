# Global Business Valuation & Asset Intelligence Engine

## Delivery status

Integrated into the game engine as a deterministic reference and appraisal layer. It covers the canonical 92-business catalogue across 15 sectors and 117 additional investment/asset pathways, for 209 catalog entries in total.

The registry is not a live broker feed and does not claim that unverified estimates are observed market transactions. Every quote carries a confidence state and provenance string. Missing market evidence remains explicitly unappraised.

## Catalogue coverage

| Category | Entries | Treatment |
|---|---:|---|
| Business acquisitions | 92 | One profile and USD global reference quote for every canonical business |
| Corporate acquisitions | 6 | Existing strategic scenario price, not independently appraised |
| Corporate mergers | 4 | Strategic integration scenario costs, not goodwill valuation |
| Holding-sector mergers | 14 | Existing holding-governance progression prices |
| Financial instruments | 5 | Existing nominal lot sizes, not live security prices |
| Strategic expansions | 8 | Existing scenario costs, project estimates not appraised |
| Technical upgrades | 34 | Existing scenario prices, not asset appraisal |
| Essential services | 12 | Existing facility CAPEX baselines |
| Public administration center | 1 | Existing public-facility scenario cost |
| Research facilities | 3 | Existing facility scenario costs |
| Research projects | 21 | Existing R&D scenario costs |
| Research materials | 8 | Existing unit-price baselines, not supplier quotes |
| **Total** | **209** | **92 business profiles + 117 additional catalog paths** |

The 14-sector business catalogue is validated at initialization and in the test suite. Registry validation rejects missing profiles, duplicate quote IDs, invalid reference values, unknown businesses and unsupported quote currencies.

## Currency and regional policy

- Business and asset-intelligence reference quotes currently use USD and the GLOBAL region.
- Restaurant's $235,000 reference is based on the user-provided 2026 median benchmark. Its confidence is `USER_PROVIDED_UNVERIFIED`; it is not represented as an independently verified Q3 2026 transaction.
- Other sector anchors and every derived tier price are marked `SIMULATED_BASELINE`. These are explicit internal calibration assumptions, not researched market medians.
- The eight legacy supply-chain quotes remain on their existing CRD baseline. The Shadow snapshot therefore reports a mixed-currency source set.
- No implicit FX conversion is performed. Business, corporate, finance, infrastructure and research transactions reject a quote if the legal entity's functional currency differs from the quote currency. A future FX layer must use dated, sourced rates and explicit transaction currency conversion.
- The legacy display setting changes presentation only; it is not an FX engine.


## Regional quote ingestion

The engine exposes `upsertBusinessReferenceQuote(registry, quote)` for dated regional evidence. It validates the canonical business ID, positive amount, three-letter currency code, region code, provenance, quote kind, confidence and valid ISO calendar dates. It upserts by stable quote ID, preserving independent source records. Resolution prefers the most recent exact-region evidence and falls back to GLOBAL. A local quote in IDR can therefore coexist with the global USD quote for the same business. The transaction guard checks the selected quote currency against the legal entity functional currency; no currency is converted implicitly.

This upsert API is an in-memory registry operation. This delivery does not yet add an administrative quote-import screen or persistent market-data feed; imported evidence must be passed to the registry by a trusted caller. The default catalogue remains deterministic and self-contained.

## Business price calibration

Every business receives one reference profile. The first business in each sector acts as the relative legacy tier anchor. The price engine compresses the old catalogue's tier spacing using a sector-specific elasticity:

`Reference enterprise value = sector anchor × (legacy base cost ÷ first business legacy base cost) ^ elasticity`

Sector anchors and elasticities are internal simulation calibration parameters. The only user-provided benchmark anchor is Restaurant at $235,000; its low-confidence status is retained. Other Food & Beverage businesses are derived estimates and carry `SIMULATED_BASELINE`, not the Restaurant benchmark's confidence.

The purchase progression is intentionally deterministic:
- First unit: resolved business reference price.
- Additional units: the reference price follows the business's existing 15% geometric acquisition growth.
- Business level upgrade: 4× the reference first-unit price, then the existing level growth curve.
- Branch expansion: 8× the reference first-unit price, then the existing branch growth curve.


The profile's `primaryMethod` identifies the appropriate appraisal method for future evidenced inputs; it does not generate the reference quote. The reference quote is a separate deterministic catalogue calibration so the game can price a new acquisition even while its full financial statements remain unavailable.

This replaces the $15 Restaurant base acquisition price without removing business progression. Existing legacy cost fields remain available through explicitly named legacy cost functions for old-save valuation fallback only.

## Supported valuation methods

`calculateBusinessValuation` accepts explicit inputs and supports:

- SDE multiple for owner-operated small businesses.
- EBITDA multiple for operating companies.
- Revenue multiple where revenue is a suitable proxy and a multiple is supplied.
- Net asset value for financial or asset-heavy institutions.
- Stabilized NOI divided by capitalization rate for income-producing property.
- Discounted cash flow with signed period cash flows, terminal value and an explicit discount rate.
- Replacement cost for assets where market comparables are unavailable.

The function does not fabricate SDE, EBITDA, NOI, net debt, asset fair value, cash-flow forecasts or terminal value. Missing evidence returns an unsuccessful appraisal with explicit errors. An estimate based on a simulated sector profile carries a warning.

Enterprise value and equity value are kept separate:
`Equity value = enterprise value − net debt`

The DCF method permits negative projected cash flows, so start-up and turnaround cases can be assessed without coercing losses to zero.

## Asset intelligence and transaction support

The module also provides:

1. Purchase price allocation: identifiable fair-value assets and assumed liabilities are separated from consideration; goodwill or bargain-purchase gain is the residual. Inputs must be supplied; current acquisition-target data does not include sufficient fair-value breakdowns, so legacy targets remain `NOT_APPRAISED`.
2. Replacement cost: equipment, quantity, installation, engineering, permits, logistics, contingency, physical condition and obsolescence are explicit.
3. Catalog quote facade: all additional investment pathways resolve through one catalogue record for category, provenance, confidence and currency. Dynamic nth-unit / nth-facility costs retain their runtime progression amount; the catalog provides their controlled baseline and provenance rather than silently flattening their growth.
4. Asset carrying value: new purchases with a capital-register transaction ID use their historical capitalized cost and asset book value. Existing saves with no matching transaction continue using their legacy basis. No fair value or depreciation is invented.

## Live engine integration points

| Engine surface | Registry path |
|---|---|
| Business acquisition, max-buy affordability, level and branch | Business valuation profile and reference quote |
| Corporate target acquisition and corporate merger | Catalog investment quote |
| Holding-sector consolidation | Holding merger catalog quote |
| Treasury investment lot buy and sale | Financial instrument quote |
| Expansion and technical upgrade | Catalog investment quote |
| Essential-service facility and public administration center | Infrastructure catalog quote |
| Research material procurement | Research material quote |
| Research facility construction | Facility quote with existing facility-count growth |
| Research project funding | Research project quote |
| Empire card | Same buy/next-unit price as the action handler; surplus label is not called net profit |
| Corporate, expansion, upgrades and research views | Same registry-backed quote used for affordability and execution |

The Essential Services metrics surface also resolves the next construction cost from the catalogue and uses the capital asset register for newly registered facilities. Historical facilities retain the previous model basis.

## Accounting and save compatibility

- Transaction journal amounts, cash deductions and purchase-button affordability use the same quote amount.
- Functional-currency mismatch is rejected until an explicit FX converter is introduced.
- New business, infrastructure, research and other capital transactions continue to post through the existing capital journal and asset register.
- Registered M&A subsidiary assets are carried at their recorded acquisition amount until an evidenced purchase-price allocation exists. The former static 12–20% asset-value premium is not treated as an appraised fair value for new acquisitions.
- Legacy acquisitions without an asset-register record retain their previous asset valuation basis.
- The save schema remains version 15. No new save field is introduced by this delivery.

## Shadow Mode

The read-only economic snapshot now includes:
- 92 business valuation profiles and quotes.
- The complete 208-entry asset intelligence catalogue.
- The eight supply-chain economic-unit quotes in their existing CRD basis.
- An explicit `MIXED` source-currency marker and USD valuation basis.
- Warnings that simulated reference values are not independently appraised.

The snapshot does not post journals, spend cash, acquire businesses, unlock sectors or mutate saved state.

## Validation

The dedicated test suite covers:
- Exact coverage of 92 businesses and 15 sectors.
- Exact catalogue coverage of 208 entries and each category count.
- Restaurant benchmark provenance and confidence.
- Positive quote resolution, currency matching and region fallback.
- Acquisition, level and branch price progression.
- SDE/EBITDA/revenue/NAV/DCF valuation behaviour and missing-evidence errors.
- Signed forecast cash flows.
- Goodwill / bargain-purchase calculation.
- Replacement-cost calculations.
- Legacy holding book-basis preservation versus new asset-register carrying value.
- Shadow snapshot immutability and mixed-currency metadata.

Repository CI additionally runs the full unit suite, TypeScript typecheck, production build and PWA verification.

## Separation from the legacy gameplay valuation index

The existing `BusinessMetrics.valuation`, sector valuation, and portfolio `totalValuation` remain gameplay simulation indices because the current per-second business cash-flow scale has not yet been calibrated to evidenced annual statutory financial statements, depreciation schedules, tax bases and jurisdiction-specific working capital. Their UI labels are now explicitly marked as simulation valuation. They must not be interpreted as an independently appraised fair value, and they are not used as a substitute for `calculateBusinessValuation`. That appraisal function requires explicit SDE/EBITDA/NOI/asset/DCF evidence; missing information is returned as unassessed rather than fabricated.
