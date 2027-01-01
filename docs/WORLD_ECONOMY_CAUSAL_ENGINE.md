# World Economy Causal Engine

**Implementation:** 2026-12-28  
**Save schema:** 28  
**Status:** Aggregate NPC macroeconomy and baseline infrastructure integrated into the existing economy, workforce, supply-chain, fiscal, and save systems.

## Purpose

The world must continue to function independently of the player's career level, company ownership, or personal savings. NPC population, output, labor absorption, household demand, public revenue, and baseline infrastructure are represented separately from player-owned entities.

This implementation combines:
- An aggregate agent-based macroeconomic approach: households, firms, government, infrastructure, and the labor market are represented as interacting sectors.
- Stock-flow accounting identities for household income, consumption, savings, business surplus, taxation, and public infrastructure funding.
- Price- and income-responsive demand in the existing physical supply chains.
- A conservative global demographic model using annual crude birth/death rates converted to simulation-day rates.

The existing business, workforce, banking, corporate accounting, and player personal-finance engines remain authoritative for player-owned entities.

## 1. NPC world infrastructure

The saved `EssentialServicesState.baselineFacilities` field stores NPC-owned capacity separately from facilities acquired by the player.

- A positive population receives one NPC baseline facility per approximately 11,000 residents in each of the 12 essential-service categories.
- The initial 10,000-resident world therefore receives one baseline facility per service.
- NPC baseline facilities contribute production, capacity, household coverage, upstream dependency load, reliability, and welfare.
- Player facilities remain separately counted in `playerFacilities`, retain their existing purchase costs and capital-asset records, and remain funded by player cash or the public treasury according to the existing service definition.
- NPC baseline assets are not added to player service-asset book value.
- NPC baseline private-provider costs are not charged to player Corp Cash. They are represented inside the aggregate NPC output/surplus sector.
- NPC baseline public-service operating, personnel, and maintenance costs are charged to the NPC public budget.

The first activation initializes a 60-day public operating reserve for the baseline publicly funded facilities and administration. It is an NPC government opening balance, not a transfer from player cash or personal savings. Taxes thereafter replenish the same public budget.

## 2. Aggregate NPC economy

The macro model is in `src/engine/worldEconomy.ts`.

All monetary flows use simulated CRD-equivalent units. The values are game calibration parameters, not USD observations or a claim about an actual settlement's nominal GDP.

### Output and income distribution

`GDP/day = Population × OutputPerCapitaPerDay × WelfareProductivityFactor`

The default output anchor is 30 CRD-equivalent per resident per simulation day. The welfare productivity factor moves smoothly from 0.55 under severe stress to 1.00 at full welfare.

GDP is distributed between:
- Household gross income: 66% of GDP.
- Business operating surplus: 34% of GDP.

### Household flow identities

`DisposableIncome = GrossIncome − DirectHouseholdTax`

`GrossConsumption = DisposableIncome × PropensityToConsume`

`HouseholdSaving = DisposableIncome − GrossConsumption`

Gross consumption is split into net merchant receipts and indirect consumption tax:

`GrossConsumption = NetConsumption + IndirectTax`

The baseline propensity to consume is 94%, a game tuning assumption. Household income responsiveness uses 0.78 as an initial coefficient informed by the USDA low-income-country food income-elasticity estimate. It is a single aggregate response coefficient, not a claim that every income group or product has the same elasticity.

### Business flow identities

`NetBusinessSurplus = GrossBusinessSurplus − BusinessTax`

This flow is NPC-only. It does not credit player Corp Cash, player-company revenue, player assets, lifetime earnings, or Personal Savings.

### Public revenue calibration

The aggregate world tax-to-GDP calibration is 11.8%, split into:
- 3.5% household direct tax.
- 3.0% business tax.
- 5.3% indirect/other consumption tax.

The aggregate 11.8% anchor is informed by Indonesia's 2024 tax-to-GDP ratio reported in OECD Asia-Pacific tax statistics. It is not a statutory tax schedule or a rate applied to an individual player's sales. The player's own tax remains governed by the existing player jurisdiction/tax setting and is exposed separately as `playerTaxRevenuePerSec`.

`taxRevenuePerSec` reports NPC plus player tax inflow to the public treasury. `playerTaxRevenuePerSec` reports only the tax expense attributable to the player's own taxable activity. Only the latter is included in player corporate expenses.

## 3. Labor-market clearing

NPC employment is estimated as a share of the aggregate working-age labor force:
- 82% employment in the low-welfare calibration.
- 95% employment in the high-welfare calibration.
- A smooth interpolation between these endpoints.

Before evaluating new player hiring, the engine reserves NPC employment from the labor pool. Existing player business employees and infrastructure staff are excluded from this NPC reservation because the workforce engine already accounts for them. This preserves the total labor-force metric while reducing available hiring capacity to the modeled unemployed pool.

The employment calibration is a game assumption, not an observed unemployment forecast for a particular country. Skills are still allocated using the existing basic, vocational, tertiary, and advanced education pools.

## 4. Demand, price, and income response

The existing supply-chain engine continues to own physical inventory, production, logistics, sales, and cost recognition.

Household demand is now affected by:
- Population demand scale.
- Aggregate household income/welfare response.
- Business-environment market demand.
- Marketing demand.
- The output reference price relative to the chain's canonical simulation anchor.

For a supply chain:

`PriceDemandMultiplier = clamp((ReferencePrice / AnchorPrice)^(-Elasticity), 0.2, 2.5)`

Empire-scale unit multipliers are deliberately excluded from the reference-price ratio so prestige or scale effects do not masquerade as consumer inflation.

Price-elasticity parameters live beside each supply-chain definition. Food staples use 0.60, inside the broad food-price-elasticity range reported by Andreyeva et al. The other chain values are initial simulation assumptions pending product- and jurisdiction-specific calibration. These are not empirical point estimates for every sector.

## 5. Demographic calibration

The global crude birth-rate and death-rate anchors are:
- Births: 16.27188 per 1,000 residents per year.
- Deaths: 7.55 per 1,000 residents per year.

They are converted from annual to daily rates before being applied to BigNum population. Welfare applies smooth modifiers rather than switching between the prior extreme fixed daily regimes:
- Birth-rate multiplier moves from 0.90 under severe stress to 1.00 at full welfare.
- Death-rate multiplier moves from 2.00 under severe stress to 1.00 at full welfare.

Global internal migration is net zero. The model does not interpret movement between regions as a gain or loss of world population.

A Preston-shaped health-outcome indicator is also exposed. It uses a logarithmic, diminishing-return relationship between normalized per-capita output and modeled life expectancy. Its baseline (73.3 years) and income scale are game calibration parameters; CRD-equivalent output is not PPP income, so the metric is an explanatory simulation indicator, not an epidemiological forecast.

The education and population cohort shares remain the existing game parameters. The implementation does not yet simulate individual household ages, fertility histories, mortality by age, or region-by-region Harris-Todaro migration. Those require a regional/household-agent state layer and are intentionally not fabricated by the aggregate engine.

## 6. Stock-flow consistency and ownership boundaries

The integrated model maintains these identities:

- Household disposable income equals gross consumption plus household saving.
- Gross consumption equals net merchant receipts plus indirect tax.
- Gross business surplus equals net business surplus plus business tax.
- Government tax inflows are distinct from player business revenue.
- NPC employment reduces the available hiring pool but does not create player payroll entries.
- Corporate cash buffer days are calculated from current cash divided by estimated daily cash operating outflows; non-cash depreciation is excluded. This is a liquidity diagnostic, not a bankruptcy probability.
- NPC baseline service assets are not player capital assets.
- The NPC public reserve is not player cash or personal savings.

The player financial boundaries are unchanged:
- `GameState.cash` remains corporate cash.
- `CareerState.personalSavings` / Personal Finance remains player personal money.
- Government budget is held in `EssentialServicesState.governmentBudget`.
- NPC macro income, consumption, and surplus are aggregate diagnostics, not spendable player balances.

## 7. Existing-save migration

Save schema advances from 27 to 28.

For an active pre-v28 save without `baselineFacilities`:
- NPC baseline facilities are initialized from the save's existing population.
- The public budget is raised to the 60-day opening reserve only when it is below that reserve.
- Existing player facility counts, condition, reserves, businesses, cash, journals, career, and personal financial balances are preserved.
- The migration does not debit Corp Cash or Personal Savings.

Inactive legacy saves remain inactive and do not receive automatic infrastructure operating costs. Activating the simulation later initializes the NPC baseline.

## 8. Regression and acceptance coverage

The test suite now includes coverage for:
- Annual birth/death rate conversion and zero net global migration.
- Household disposable-income, consumption, saving, and tax identities.
- Business surplus and tax identity.
- NPC baseline facility coverage after activation.
- Initial public reserve and tax inflow versus baseline public operating/maintenance costs.
- No NPC baseline asset value being attributed to player facilities.
- NPC tax flows not being charged to player corporate expenses.
- NPC employment reducing available player hiring capacity.
- Reference-price changes reducing quantity demand through price elasticity.
- Active schema-v27 migration while preserving player cash and personal savings.
- Existing physical dependency, supply-chain, facility construction, public funding, and save round-trip tests.

Run the repository CI gates before production acceptance:
- `npm run lint`
- `npm test`
- `npm run build`
- `npm run verify:pwa`
- Browser acceptance and visual audit.

## 9. Deliberate limits and next calibration boundary

This is an aggregate NPC macroeconomic engine integrated with the existing player business/financial systems. It is not yet a fully individualized Lengnick-style ABM or a full SFC balance-sheet matrix for every NPC household and firm.

Not yet modeled at individual-agent level:
- Persistent household deposits, debt, wealth distributions, and heterogeneous consumption baskets.
- NPC company-by-company hiring, pricing, inventories, insolvency, entry/exit, and bank credit.
- Regional labor markets and expected-wage migration.
- A full government bond/central-bank/foreign-sector matrix.
- Product-level pass-through, cross-price elasticities, and endogenous player pricing.
- Asset-level outages, stochastic disaster risk, and maintenance decisions for NPC baseline infrastructure.

Those features should be added through explicit agent/accounting contracts and data calibration, not approximated by silently changing player balances or applying arbitrary global multipliers.
