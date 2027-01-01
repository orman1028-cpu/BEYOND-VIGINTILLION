# Global Enterprise & World Asset Master Inventory

## Purpose

This directory establishes the canonical data contract for Beyond Vigintillion's prebuilt deterministic world. It turns the KBLI activity classification into a future measurable inventory of enterprises, business units, operating sites, facilities, buildings, floors, physical asset instances, components, capacity, historical cost, valuation, operating cost and ownership.

**This phase establishes schemas and rules only. It does not claim or fabricate a count of companies, facilities, buildings, floors or machines.** Physical inventory rows will be populated in later phases only when they have traceable evidence or an explicitly documented deterministic model.

## Source-of-truth boundaries

| Existing source | Owns | Must not be mistaken for |
|---|---|---|
| `docs/reference-data/global_sector_master_inventory_kbli_2025.csv` | KBLI 2025 activity classification mapped to the existing game sectors | A count of companies, facilities or physical assets |
| `src/engine/types.ts` and `src/engine/data/industries.ts` | The canonical 15 `SectorId` values and the game's existing sector/business archetypes | A newly invented sector taxonomy |
| `src/engine/businessArchitectureRegistry.ts` | Business archetype, activity classification, workforce and supply-chain relationships | An enterprise legal-entity or physical-asset instance registry |
| `src/engine/globalCorporateUniverse.ts` | A generated fictional corporate competition / market simulation | An audited physical enterprise census or the initial zero-revenue corporate ledger |
| `src/engine/globalBusinessValuation.ts` | Business valuation profiles, reference quotes and acquisition/investment scenario catalog | An inventory of individual physical assets or independent appraisals |

### Important existing integration gap

`globalCorporateUniverse.ts` currently seeds company profiles with `baseRevenueUsdBn` and computes positive simulated revenue at the initial elapsed-time boundary. That behavior is not evidence of an opening cash balance or recognized revenue ledger, and it does not satisfy the new **company opening cash = 0 and company opening revenue = 0** rule. Do not reuse that module's generated revenue as the authoritative opening state. A later integration phase must reconcile or replace that baseline before the game is represented as fully compliant with Start from ZERO.

Likewise, values tagged `SIMULATED_BASELINE` or `REFERENCE_ONLY` in existing valuation data must remain modeled/reference values, not be relabeled as verified market prices or historical costs.

## Canonical registries

The JSON Schema defines one versioned snapshot envelope containing these independently keyed registries:

| Registry | Record granularity |
|---|---|
| `enterprises` | One legal/economic enterprise per stable ID |
| `businessUnits` | One operating business unit, linked to an enterprise and one or more KBLI activities |
| `operatingSites` | One physical operating location |
| `facilities` | One functional facility at a site |
| `buildings` | One individual building, with its actual above-ground and below-ground floor counts |
| `buildingFloors` | One physical floor per record; above-ground floor numbers are positive, basements negative |
| `assetTypes` | Reusable specifications for a kind of equipment or physical asset |
| `assetInstances` | One individually tracked physical unit |
| `assetComponentBoms` | A parent asset's bill of materials and installed components |
| `capacities` | A dated capacity or output measurement for a referenced subject |
| `costHistory` | A dated construction, acquisition, installation or capital-improvement cost |
| `valuationHistory` | A dated value under an explicit valuation basis |
| `operatingCostModels` | A recurring cost model with an explicit period and driver |
| `ownershipHistory` | A time-bounded title, beneficial ownership, operation, lease or encumbrance interest |

Counts are derived from unique records and validated relationships. Do not manually type aggregate company/building/machine counts into source registries. A physical machine count is a count of unique `assetInstances`, not the number of asset types or a free-form quantity estimate.

## Invariants

1. **Prebuilt world:** a world asset exists in the registry before player access. Unlocking changes access eligibility; it does not create a physical asset.
2. **Stable identity:** every enterprise, unit, site, facility, building, floor and individually tracked asset has a stable ID. Transfers change ownership records, not asset identity.
3. **Fifteen sectors remain canonical:** every primary activity mapping uses one of the existing 15 `SectorId` values. Secondary sector tags are relationships, not duplicate activity records.
4. **Actual building geometry:** every building stores its actual floor counts. Every physical floor is represented once in `buildingFloors`; floor records must reconcile with the building's floor counts.
5. **Physical BOM:** components reference a component type and, when individually tracked, the installed component instance. The same component must not be double-counted as both a bundled asset and an independently valued asset without an explicit consolidation rule.
6. **Money precision:** all monetary amounts are canonical non-negative decimal strings plus an ISO 4217 currency code. Do not use JavaScript `number` for money, high-scale investment totals or other values that may exceed safe integer precision.
7. **Four values stay separate:** historical cost, replacement cost, net book value and market value are separate dated records. A reference price is not automatically a historical cost or an appraisal.
8. **Evidence classification:** every record is `verified`, `modeled`, `estimated` or `unassessed`. Verified/modeled/estimated records require at least one source or model reference.
9. **Initial economic state:** player personal cash, aggregate company cash, aggregate company recognized revenue and free company endowment are all exactly zero. No company receives a 1 Vigintillion opening grant.
10. **Opening asset funding:** prebuilt assets may have positive value while company cash and revenue are zero, but opening title, contributed equity, liabilities, transfers and historical funding provenance must reconcile. An asset must not appear as an unexplained free cash gift.
11. **Endgame cash zero:** company cash must reach zero through posted settlement, operating, investment, tax, debt-service or distribution transactions. Balance deletion or hidden write-off is prohibited. Zero closing cash is not by itself proof of insolvency.
12. **1 Vigintillion target:** the progression target is a cumulative productive-investment flow generated and allocated during gameplay, not opening cash, a company balance or a starting endowment. Operating throughput and player personal receipts are tracked separately.

## Money and measurement conventions

- `money.amountDecimal` is a decimal string; `currencyCode` is an ISO 4217 code.
- `measurement.valueDecimal` is a decimal string; `unitCode` must identify the unit (for example `m`, `m2`, `m3`, `kg`, `kW`, `MW`, `MWh`, `unit`, `bed` or `seat`).
- Keep native source currency on source transactions and valuations. Convert to the reporting currency only through a separately versioned FX quote with an effective date; never overwrite the source amount.
- Costs use an explicit scope and capitalization flag. Operating costs use categories, period and cost driver; do not collapse depreciation, debt principal, taxes or owner distributions into OPEX.
- Capacity distinguishes `installed`, `rated`, `effective` and `actual_output`. Every measured value has a timestamp and unit.

## Evidence and provenance

Allowed evidence states:

- `verified`: direct source evidence (for example official registry, signed contract, manufacturer specification, observed site record or qualified appraisal).
- `modeled`: deterministic model with documented formulas, parameters, assumptions and source inputs.
- `estimated`: an estimate with its basis and uncertainty documented.
- `unassessed`: not yet supported by sufficient evidence.

Evidence source types are enumerated in the schema. A source URI alone is not enough where a document locator, page, row, record ID or model version is needed to reproduce the claim.

## Cross-record integrity rules

JSON Schema validates record shape. The inventory loader must additionally enforce referential and temporal integrity:

- Every referenced enterprise, business unit, site, facility, building, floor, asset type and asset instance exists.
- IDs are unique within their canonical registry; asset tags are unique at their registered scope.
- A business unit's primary sector agrees with its primary activity mapping. Each KBLI code exists in the pinned KBLI 2025 CSV.
- A facility belongs to one operating site; a building belongs to one facility; a floor belongs to one building.
- Each building has exactly `floorCountAboveGround` positive-numbered floor records and exactly `floorCountBelowGround` negative-numbered basement records. Floor numbers are unique within a building.
- Every asset instance references an existing asset type and at least one valid host location unless its type explicitly permits mobile/unhosted assets.
- BOM quantity is positive; installed child instances cannot be active under two parents at the same time.
- Capacity, cost and valuation records reference an existing subject. Effective intervals cannot overlap for the same unique measurement or ownership interest unless explicitly modeled as concurrent interests.
- Ownership percentages and interest types must reconcile with legal title, beneficial ownership and operating control. Co-owners are allowed; duplicated ownership is not.
- Asset valuation consolidation must avoid counting a component twice when it is already included in the parent asset's value.

## Snapshot completeness

- `schema_only`: schema and rules exist; no physical inventory population is claimed.
- `partial`: some records are populated, and omissions are explicitly tracked.
- `complete`: all defined inventory scopes have passed completeness and reconciliation checks. It does not mean every value is verified; each record still carries its own evidence status.

The example file is an intentionally empty **schema-only** envelope. It is not an assertion that the world's actual enterprise or asset count is zero.

## Next implementation steps

1. Populate enterprise and business-unit master records with evidence-backed or explicitly modeled source classifications.
2. Expand operating sites and facilities, then create individual building and floor records.
3. Populate asset types and asset instances, including machinery, equipment and infrastructure BOMs.
4. Add dated capacity, historical cost, valuation and operating-cost layers.
5. Add ownership history and reconciliation checks.
6. Integrate with the economic engine only after the opening zero-cash/zero-revenue and ledger settlement rules pass deterministic tests.

No physical count, building floor count, historical cost, market value or OPEX figure should be invented to make the dataset appear complete.


## Phase 2 — Global Enterprise & Business Unit Population

**Snapshot:** `docs/world-inventory/global-enterprise-business-unit-inventory.json`  
**Snapshot ID:** `BV-WORLD-INVENTORY-PHASE2-2026-12-31`  
**Coverage:** `partial` — enterprise and business-unit registries populated; the 12 physical-site/asset/cost registries remain empty for later phases.

### What is counted

- **500 modeled enterprise instances**: 42 named fictional core seeds plus 458 deterministically generated fictional companies already defined by `GLOBAL_CORPORATE_COMPANIES` in `src/engine/globalCorporateUniverse.ts`.
- **500 modeled business-unit instances**: exactly one primary operating unit is assigned to each enterprise for this baseline snapshot.
- **92 existing business archetypes** remain the archetype catalog; they are definitions, not additional enterprise or business-unit instances.
- This is a **fictional game-world population**, not a census of real companies, registered legal entities, or world GDP. No real company name, real reported revenue or real legal record is asserted.

### Enterprise distribution

| Existing SectorId | Enterprises | Publicly traded (modeled) | Privately held (modeled) | Primary units | Archetypes used |
|---|---:|---:|---:|---:|---:|
| `food` | 36 | 6 | 30 | 36 | 6 |
| `retail` | 36 | 6 | 30 | 36 | 5 |
| `manufacturing` | 36 | 9 | 27 | 36 | 6 |
| `logistics` | 36 | 9 | 27 | 36 | 7 |
| `realestate` | 36 | 8 | 28 | 36 | 6 |
| `finance` | 36 | 8 | 28 | 36 | 7 |
| `tech` | 35 | 8 | 27 | 35 | 6 |
| `energy` | 36 | 8 | 28 | 36 | 3 |
| `healthcare` | 24 | 5 | 19 | 24 | 2 |
| `aerospace` | 35 | 6 | 29 | 35 | 1 |
| `professional` | 36 | 6 | 30 | 36 | 5 |
| `services` | 36 | 7 | 29 | 36 | 5 |
| `utilities` | 35 | 6 | 29 | 35 | 4 |
| `education_media` | 36 | 7 | 29 | 36 | 4 |
| `frontier_biotech` | 11 | 1 | 10 | 11 | 1 |
| **TOTAL** | **500** | **100** | **400** | **500** | **67** |

Public/private classification is derived only from whether the fictional seed has the three listing identifiers (ticker, exchange ID and listing ID). It is a modeled ownership class, not a claim about a real market listing. Generated identities retain the current 80-public / 458-total generated universe rule; the 42 core identities retain their explicit seed metadata.

### Business-unit activity mapping

Each unit has:
- a stable enterprise-linked `BU-...` identifier;
- one primary `SectorId` from the existing 15-sector registry;
- one five-digit KBLI 2025 activity code from the pinned 1,559-row CSV;
- one existing `businessArchetypeId` that is actually linked from that KBLI row;
- any secondary sector links available from the KBLI row;
- `operatingStatus: active` and `playerAccessState: locked`.

Activity mapping is deterministic and marked `modeled`. For core companies, sub-industry descriptors select an aligned linked archetype when an explicit mapping rule matches; otherwise the model rotates through valid archetypes in that sector. KBLI activity rows rotate within the selected archetype's valid linked rows. The KBLI title and code are source classification; the assignment of a fictional company to that activity is a game model, not verified company filing.

### Ownership, hierarchy and precision

- `ownershipClass` explicitly records `publicly_traded` or `privately_held`; current enterprise types are `public_company` or `private_company`.
- The source universe does not provide holding-company parent relationships, subsidiaries or legal group charts. Therefore `parentEnterpriseId` is `null` rather than inventing corporate-control relationships.
- Headquarters are modeled at city/country precision only. Street addresses and legal-form details are not synthesized.
- `foundingYear` preserves the year precision available in the source; no artificial month/day is generated.
- Each enterprise has a unique stable `ENT-...` ID. Each primary unit has a unique `BU-...` ID linked by `enterpriseId`.

### Start from ZERO integrity

The populated snapshot still declares:
- player personal cash = **0**;
- aggregate company cash = **0**;
- aggregate company recognized revenue = **0**;
- free company endowment = **0**.

The corporate universe's existing baseline revenue fields are intentionally excluded from this inventory. They are simulation reference inputs and are **not** imported as opening cash or recognized revenue. The existing positive-at-time-zero revenue behavior in `globalCorporateUniverse.ts` remains an integration gap to be corrected before connecting this registry to the authoritative economic ledger.

All 500 enterprise records and all 500 business-unit records carry `evidence.status = modeled` with source provenance. No historical cost, replacement cost, market value, capacity, facility count, building floor count, machine count, OPEX or asset ownership has been fabricated in this phase.


## Phase 3 — Global Operating Site, Facility & Building Population

**Manifest:** `docs/world-inventory/global-enterprise-world-asset-inventory-manifest.json`  
**Snapshot ID:** `BV-WORLD-INVENTORY-PHASE3-2026-12-31`  
**Coverage:** `partial` — enterprise, business-unit, primary operating-site, facility, building and floor registries populated. Physical equipment, BOM, capacity, cost, valuation, operating-cost and ownership registries remain unpopulated.

### Phase 3 modeled baseline

- **500 primary operating sites**: one modeled HQ/primary operations location per enterprise, linked to its primary business unit.
- **1000 facilities** selected from the activity's existing KBLI facility archetype candidates; one or two modeled facility instances per business unit.
- **1000 individual buildings**: one modeled building per facility, each with a distinct building ID and a building archetype from its linked KBLI activity row.
- **11115 individual floor records**: each building has a separate row for each above-ground floor; the aggregate row count reconciles to the sum of building floor counts.
- **58,947,378 m² modeled GFA**: deterministic game-world aggregate, not a surveyed global building-area statistic.
- All records carry `evidence_status: modeled`; the manifest records source references and the deterministic model policies.

### Location and physical geometry boundaries

- Phase 2 only supplies headquarters city/country. Therefore sites use `location_precision: city_country`; no street addresses, land parcels, coordinates or satellite positions are invented.
- One primary operating site per enterprise is a baseline abstraction, not a complete branch, campus, mine, power station, port, data-center or subsidiary-network census.
- Facility and building archetypes are selected from the KBLI CSV's curated `facility_archetypes` and `building_archetypes` fields. Up to two facilities are selected per business unit; one building archetype is assigned per facility.
- Floor counts, floor plates, GFA and floor-by-floor rows are deterministic fictional specifications, not observed building facts or architectural surveys. The model can represent landmark structures of 35, 127, 389, 627, 800 or 1,000 floors where vertical building archetypes support them.
- Construction years are omitted because source evidence is unavailable. Building and floor conditions remain `unknown`.
- The canonical schema links sites to their enterprise and primary business unit, and facilities/buildings to the business unit and source KBLI activity.

### Reconciliation and limits

- One primary site is linked to each of the 500 enterprises and business units.
- Every facility links to one site and one business unit; every facility has exactly one building.
- Every building has exactly `floorCountAboveGround` floor rows numbered 1..N; basements are not modeled in this phase.
- Facility GFA equals building GFA. Building GFA = modeled floor plate × modeled above-ground floor count. Facility land area = disclosed 2.0 × building footprint; not a land survey.
- No machines, installed systems, historical CAPEX, replacement cost, market value, depreciation, annual OPEX or legal asset title has been inferred.

### Phase 4 — Global Physical Asset, Machinery & Component BOM Population

**Manifest:** `docs/world-inventory/global-enterprise-world-asset-inventory-manifest.json`  
**Snapshot ID:** `BV-WORLD-INVENTORY-PHASE4-2026-12-31`  
**Coverage:** `partial` — physical asset types, modeled individual asset instances and type-level engineering BOMs are populated. Installed capacity, cost, valuation, operating cost and ownership registries remain deferred.

#### Phase 4 modeled baseline

- **122 asset types**: 102 KBLI-derived physical archetypes and 20 generic engineering component types for BOM references.
- **91 physical archetypes used** across the Phase 3 facility population; all **1,000 facilities** map to an existing five-digit KBLI activity and receive physical asset instances.
- **8,440 modeled individual asset instances** linked to Phase 3 facilities and buildings. These deterministic unit counts are game-world model outputs, not an observed global machinery census.
- **29,376 modeled BOM lines**. Each row links a parent asset instance to a component type, with exact decimal-string quantity. Components are type-level specifications, not separately serialized asset instances.
- Every record is `modeled`; manufacturer, model, serial number, commissioning date, installed capacity and financial value are not fabricated.

#### Archetype and unit model

- Archetypes come from the pinned KBLI 2025 `physical_asset_archetypes` field. Source activity codes and source record IDs are retained in the asset-instance provenance columns.
- Deterministic unit-count bands: production machinery, vehicles and digital infrastructure 1–3 units per facility/archetype; furniture 1–4; other equipment and systems 1–2; biological stock 3–8 heads.
- Asset instances link to `hostFacilityId` and `hostBuildingId`; no floor location is invented. Condition remains `unknown`, operational status follows the modeled Phase 3 facility status, and player access remains `locked`.
- The component catalog contains 20 generic types (motors, drives, pumps, controllers, sensors, frames and similar parts). BOM component quantities are not independently counted as physical instances.

#### Scope exclusions and accounting boundary

- Buildings and institutional facilities remain in their dedicated registries; inventory/consumables are excluded from fixed assets.
- Financial portfolios, capital instruments, land/lease rights, content rights, software and intellectual property are excluded from the physical-asset register.
- `acquisitionOrigin=prebuilt_world_stock` means the game-world asset pre-exists player entry; it does **not** assign legal ownership or recognize a free company endowment. Ownership history remains deferred.
- No installed capacity, acquisition/construction cost, replacement cost, market value, depreciation, OPEX, company cash, company revenue or player wealth is derived. Opening economic balances remain exactly zero.

#### Validation

The generator validates facility-to-KBLI mapping and coverage, unique IDs, asset-type/host/building/BOM references, decimal quantity formats, modeled evidence status and locked access. Inventory coverage remains partial until capacity, cost, valuation, OPEX and ownership registries are populated and reconciled.
