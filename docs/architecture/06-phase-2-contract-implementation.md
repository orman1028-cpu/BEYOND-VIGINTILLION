# Phase 2 — Business Data Contracts Implementation

**Status:** metadata-only Phase 2 contract registry; isolated integration candidate based on the latest `main`.  
**Specification:** Sector & Business Architecture v1.1; Business Data Contracts v1.0.  
**Current save schema:** v31.  
**Scope boundary:** metadata and validators only. No new economy formula, inventory state, production formula, workforce ratio, valuation output or save field is activated.

## 1. Implemented registries

The new `src/engine/data/businessArchitecture.ts` module introduces the typed contract layer.

| Registry | Coverage | Status |
|---|---:|---|
| Strategic sectors | 15 | Complete |
| Canonical Business IDs | 92 | Complete; stable IDs unchanged |
| Business archetype definitions | 75 | Complete |
| Business-to-archetype assignments | 92 / 92 | Complete; unique primary assignment |
| Unit-economics templates | 16 | Complete; no formula activation |
| Workforce profile templates | 23 | Complete; legacy role IDs only |
| Valuation-method templates | 10 | Complete; confidence remains UNASSESSED |
| Existing product definitions | 8 | Mapped from current supply chains |
| Planned Phase 4 product definitions | 3 | Contract-only, inactive |
| Planned Phase 4 food stages | 4 | Contract-only, inactive |

Business-level overrides are explicit. Sector defaults exist for all 15 sectors and are only a fallback, not a substitute for the 92 canonical assignments.

## 2. Archetype and metric rules

Each business architecture record links:
- stable Business ID and current primary Sector ID;
- one business archetype and operating-model identifier;
- unit-economics, workforce and valuation profile IDs;
- product input/output references and flow roles;
- official activity classification status and evidence metadata.

Revenue bases distinguish unit sales, service episodes, billable hours, milestones, subscription ARR, GMV take rate, AUM fee, NIM, insurance premiums, underwriting fees, royalties, rental NOI, energy MWh, freight volume and project backlog.

Price basis and quantity unit are separately typed. For example, marketplace GMV is volume and the take rate is the revenue basis; AUM and bank deposits are balance metrics, not operating revenue. Investment-bank IPO proceeds and exchange principal remain outside the investment-bank fee profile.

## 3. Evidence and classification policy

No per-business KBLI 2025 or ISIC Rev. 5 code is marked verified in this increment. All 92 business records remain `PENDING_SOURCE_VERIFICATION` with empty classifications until the exact activity, code system/version, effective date and primary source have been checked.

Legacy catalog cost/revenue/expense/capacity inputs, staffing weights and valuation anchors are explicitly classified as simulation/balance parameters. They are not relabelled as observed industry margins, wage rates, transaction multiples or appraisals. Unit-economics profiles carry UNVERIFIED calibration status; valuation templates carry UNASSESSED confidence.

## 4. Workforce and valuation compatibility

Workforce profiles reference only the existing `JOB_ROLES` IDs. The new contract layer adds no role IDs, staff counts, employee-per-unit ratios, wage multipliers, minimum coverage values or productivity curves. Specialist skills are descriptive tags until Phase 6 has capacity and wage evidence.

Valuation profiles select a method by archetype (for example EBITDA/SDE, ARR/revenue, NOI cap rate, DCF, NAV, replacement cost, project backlog or risk-adjusted pipeline). They do not replace or override the live Phase 1 valuation calculations. All templates remain unassessed and contain method assumptions and risk-adjustment labels rather than fabricated multiples.

## 5. Product-flow boundary

The eight existing supply-chain products remain the current `LEGACY_ACTIVE` definitions and their memberships are mirrored into the contract registry. The current engine's membership and inventory handling are not changed.

Three additional food products and four stage contracts are recorded for Phase 4:
`agri_plantation → raw_agri_commodities`,
`food_factory → food_ingredients`,
`food_manufacturing → packaged_food`,
and `bakery → bakery_products`.

These definitions have `PLANNED_PHASE4` lifecycle or `activationPhase: PHASE_4`. They do not add inventory, create a recipe, move existing stock, allocate v31 inventory retrospectively or activate production. Legacy inventory remains untouched until the v29→v30 migration and Phase 4 gates are completed.

Freight forwarder is represented as a `FORWARDER` coordination role, distinct from carrier-owned physical capacity. Validation rejects a forwarder being counted as a physical carrier.

## 6. Validation and tests added

`validateBusinessArchitectureRegistry()` checks:
- exact 15-sector and 92-business catalog coverage, duplicate and unknown IDs;
- sector defaults, archetype and profile resolution, archetype/profile identity matching and sector-tier compatibility;
- classification format, source/effective date and primary-code cardinality;
- duplicate/unknown product IDs, valid units, product stage references and stage ownership;
- legacy chain/product/business/role membership consistency;
- incompatible revenue-basis and price-basis combinations;
- valid workforce role IDs, critical-role membership and numeric-evidence metadata;
- valuation currency, region, effective date, source and confidence status.

A new `src/engine/businessArchitecture.test.ts` covers catalog coverage, profile linkages, workforce role IDs, active-versus-planned products, pending classification status and numeric evidence provenance. The repository `test` script now includes this test.

## 7. Compatibility statement

- `SAVE_SCHEMA_VERSION` remains 31.
- No serialized game state or player save key is added or renamed.
- No changes are made to the live `BusinessDef` formula inputs.
- No revenue, COGS, payroll, capacity, asset value, upgrade or synergy formula is switched to the new profile metadata.
- No existing inventory or product-flow state is migrated.
- No new product or stage is active in the live engine.

## 8. Verification status

Static repository audit performed against the Phase 2 branch confirms:
- 92 canonical Business IDs and 92 one-to-one archetype assignments;
- 75 archetype definitions, with all referenced unit-economics/workforce/valuation templates present;
- 15 sector defaults;
- 159 workforce role references resolving to the 53 existing engine role IDs;
- eight legacy chain product definitions and three planned Phase 4 product definitions;
- test script references the new architecture test;
- no save-schema change is included.

**Runtime verification:** pending Vercel Git preview for this integration candidate; no local runtime result is claimed. The available Vercel sandbox cannot authenticate to the private GitHub repository; the sandbox file-transfer endpoint rejected the generated archive. The repository test file is committed, but it is not reported as passing until run by an authenticated runner.

## 9. Next phase

After review/merge of Phase 2, Phase 3 is the isolated v29→v30 save migration. It must add migration fixtures and atomic/idempotent transformations before any new inventory state or Phase 4 product stage is activated. Phase 2 itself does not authorize that activation.
