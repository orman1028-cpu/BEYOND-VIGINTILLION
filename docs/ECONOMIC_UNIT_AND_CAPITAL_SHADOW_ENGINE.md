# Economic Unit & Capital Investment Engines — Shadow Mode

> **Implementation update (2026-12-25):** The Global Business Valuation & Asset Intelligence Engine is now integrated into the live pricing paths. The initial Shadow Mode design below remains historical context for the Economic Unit and Capital Investment engines. Current catalogue coverage, confidence policy, currency guards, live integrations, and validation are documented in [GLOBAL_BUSINESS_VALUATION_AND_ASSET_INTELLIGENCE.md](./GLOBAL_BUSINESS_VALUATION_AND_ASSET_INTELLIGENCE.md).

## Status and compatibility boundary

This delivery introduces two independent calculation engines and a read-only adapter over the current game economy. Every new component reports \`SHADOW_ONLY\`. It does not deduct cash, change business ownership or levels, alter production/sales, write accounting journals, or modify the save schema. Existing economy calculations remain authoritative until later reconciliation and staged cutover.

The current eight supply chains are registered from their existing configuration as **simulated reference baselines** in the native in-game currency (\`CRD\`). These are not external market observations, verified prices, legal wage schedules, or FX-converted values. Their activity classifications are explicitly internal supply-chain identifiers; no new external ISIC/KBLI mappings are asserted.

## 1. Economic Unit & Price Registry

### Archetypes

The registry supports five cost-behaviour archetypes:

- \`COMMODITY_UTILITY\`: input, energy, logistics, yield and scarcity exposure.
- \`CAPACITY_BOUND\`: plant/facility capacity, uptime, utilization, yield and input availability.
- \`LABOR_EXPERTISE\`: loaded labor cost, qualification coverage and billable utilization.
- \`FINANCIAL_INTERMEDIATION\`: funding cost, period operating cost and expected credit loss.
- \`DIGITAL_LOW_MARGINAL_COST\`: compute/delivery marginal cost separated from fixed platform, IP and infrastructure cost.

The current supply-chain catalogue exercises four archetypes. Financial intermediation is supported by the model contract but is not populated with a synthetic product price because the existing supply-chain catalogue has no comparable unit quote.

### Price dimensions

Each quote is keyed by economic unit, price kind, price basis, region, currency and effective date. \`REFERENCE\`, \`MARKET\`, \`CONTRACT\`, \`TRANSACTION\` and \`BILLING\` are distinct kinds; \`OUTPUT\`, \`INPUT\` and \`SERVICE_RATE\` are distinct bases. A reference quote cannot silently become a market quote, and the resolver does not perform FX conversion.

Resolution prefers an exact regional quote over a \`GLOBAL\` fallback, then the newest effective date and quote date. The caller must provide the intended currency and as-of date. The tax treatment is explicit rather than silently embedded in the price.

### Cost model

For one period:

\`effectiveOutput = min(demand, nominalCapacity × uptime × utilization × yield × inputCoverage × workforceCoverage)\`

The percentages are applied as fractions in the range 0–100. The full unit cost is:

\`variable inputs per unit + loaded labor per unit + fixed operating cost per unit + depreciation per unit + financing cost per unit + expected risk loss per unit\`

Period costs are allocated over realized output, not theoretical capacity. Zero output returns \`NO_OUTPUT\`; no division by zero is attempted. Currency mismatches are rejected until a separately sourced FX layer is introduced.

Expected credit loss is available as a separate helper:

\`ECL = PD × LGD × EAD\`

PD and LGD are fractions from 0 to 1. ECL is not blended into generic shrinkage or routine operating expenses.

## 2. Capital Investment & Asset Lifecycle Engine

### Cost estimate

Investment line items are separated into acquisition, land, construction, material, equipment, engineering, loaded labor, installation, permits, training, commissioning, logistics and other direct costs.

\`directCapex = sum(direct cost items)\`

\`contingency = directCapex × contingencyPct\`

\`totalCapex = directCapex + contingency\`

\`totalFundingRequired = totalCapex + initialWorkingCapital\`

Initial working capital is deliberately not capitalized into fixed assets. No costs are inferred from an upgrade's revenue multiplier.

### Readiness and lifecycle

An investment is assessed across eight evidence dimensions: financial, technical, workforce, resources, infrastructure, market, regulatory and operational. Missing evidence returns \`REVIEW_REQUIRED\`; failed evidence returns \`NOT_READY\`; partial evidence returns \`CONDITIONAL\`. Only eight \`PASS\` assessments produce \`INVESTMENT_READY\`.

Lifecycle transitions are guarded through discovery, feasibility, readiness, approval/funding, construction, commissioning, operational maturity and retirement states. Invalid jumps are rejected.

### Appraisal

The appraisal consumes explicit period cash flows:

\`FCF = incremental revenue − operating cost − maintenance − taxes − change in working capital + other cash flow\`

It returns NPV, undiscounted ROI, payback periods, bounded IRR and probability-weighted NPV. The initial investment should be the full funding requirement, including initial working capital. Residual value and working-capital recovery are recognized only in the final period.

IRR is deliberately withheld when the cash-flow series has multiple sign changes; a single IRR would be misleading. The numeric IRR search is bounded from −99% to 1,000%. Probability-weighted NPV uses the explicit failure-recovery value supplied by the caller; it is not a full stochastic simulation.

### Asset lifecycle

The first release supports straight-line depreciation, residual-value floor, carrying value after impairment, condition, availability, cumulative maintenance spend and disposal gain/loss. It does not yet post journals or update the existing accounting subledger. Asset entries remain in-memory engine records until a dedicated persistence and accounting integration phase is approved.

## 3. Controlled integration status

### Supply chain and price registry

The eight supply chains now read base production, logistics and output reference rates through the Economic Unit Price Registry. The seeded quotes mirror the previous constants exactly, so the default simulation rate remains unchanged. Existing procurement-tier, scale, logistics-presence and input-cost multipliers remain in place. Quote kind, currency and effective-date validation remain explicit; no implicit FX conversion is introduced.

### Workforce and payroll

The existing revenue-derived workforce payroll pool is allocated diagnostically across filled business roles using role headcount and wage weights. The engine exposes allocated and unallocated portions in the economic summary. It does not infer gross wage rates, minimum wages, statutory employer contributions or jurisdiction-specific payroll taxes. Payroll is now separated into its own operating journal account and cash-payment line, avoiding its prior bundling into general operating expense. The old total payroll expense is retained; no additional payroll charge is layered on top.

### Capital transactions and accounting

New acquisitions of business units, business-level upgrades, branch expansions, technical upgrades, global/facility expansions, warehouse storage, subsidiary acquisitions, and merger/goodwill transactions use a single CAPEX posting path. Each accepted transaction creates a balanced journal and a capital-asset subledger record in the same immutable state transition. The asset record stores historical capitalized cost; fair market value is UNASSESSED and useful life is unconfigured until supported data is supplied.

Research-material procurement is booked to inventory. When material is consumed in a research project or installed in a research facility, it is credited out of inventory and included in the associated capitalized asset. Public-budget transfers are booked from corporate cash to public treasury; publicly funded facilities consume that treasury balance rather than corporate cash a second time.

The asset register is serialized within the existing corporate registry, and the save schema advances to version 15. Older saves without the new field migrate to an empty asset subledger. Historical asset entries are intentionally not reconstructed from game state: prior branch/upgrade transactions were not fully journaled, and fabricating historical transactions would produce a misleading ledger. Existing cash, ownership, costs, inventory, and game progression remain unchanged on migration.

The asset register is a subledger mirror and diagnostic; its totals are not added a second time to the existing totalAssets calculation. Depreciation is not recognized for newly registered assets until useful-life evidence is configured. Historical payroll and cost totals remain authoritative during this compatibility phase.

### Routing and presentation

This phase changes engine, accounting, persistence, and test modules only. It does not add or remove navigation routes, menu items, or UI views; existing routes and UI behavior remain untouched.

## 4. Legacy Shadow adapter

\`buildEconomicShadowSnapshot(gameState)\` takes a read-only snapshot of current business acquisition, level-up and branch prices, plus unowned upgrade and expansion prices. It wraps each legacy amount in a transparent cost breakdown and marks it \`NOT_APPRAISED\`.

This adapter intentionally does not:
- bypass or replicate unlock checks;
- infer project benefits from global multipliers;
- assume operating cost reductions are cash savings;
- invent ROI, payback, NPV or IRR;
- sum all catalogue prices as though they were a funded portfolio.

The aggregate indicative funding number is a catalogue total for diagnostics only, not a recommended capital budget.

## 5. Remaining integration sequence

1. Calibrate non-legacy reference quotes from verified sources and dates; do not replace simulated baselines with unverified market prices.
2. Add activity-level classifications only from verified mappings; do not force one-to-one mapping between the 15 game sectors and external activity categories.
3. Add wage schedules and employer on-costs by jurisdiction only where a dated, sourced rule set exists. Unknown labor rules remain unknown, not zero.
4. Reconcile actual wage rates, executive payroll, tax, and statutory employer contributions before replacing the revenue-derived legacy payroll pool.
5. Configure asset useful lives, residual values and depreciation methods only from explicit asset-class policy, then post depreciation, impairment and disposal journals idempotently.
6. Compare old and new economic outcomes in Shadow Mode over representative saves before any broader controlled cutover.

## 6. Validation scenarios

The focused tests cover baseline quote resolution, price-kind separation, region precedence, currency rejection, supply-chain registry consumption, role-weighted payroll allocation, unit-cost allocation under staffing/capacity constraints, zero output, ECL, CAPEX contingency, working-capital separation, readiness completeness, lifecycle transition guards, NPV/ROI/payback/IRR, multiple IRR sign changes, asset depreciation, maintenance, disposal, duplicate CAPEX rejection, balanced journal posting and asset-register save round-trips.

The full TypeScript, repository tests, production build and PWA verification must pass in CI before this integration is considered release-verified. Existing save migrations preserve all previous state and initialize the new capital-asset register empty rather than fabricating unrecorded historical transactions.
