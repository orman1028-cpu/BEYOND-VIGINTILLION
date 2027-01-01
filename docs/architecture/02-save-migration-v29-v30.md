# Save Migration Plan v29 → v30

**Status:** migration design only. No migration code has been written or executed.  
Current source schema inspected: v29. Target schema proposal: v30 if the new persistent product-flow model and Frontier biomedical chain are introduced.

## 1. Why a version bump is recommended

v1.1 introduces explicit product-stage identities and a new Frontier biomedical flow. Persisted inventory therefore changes from a fixed set of chain records to a versioned product inventory map. Adding a persistent chain/product identity is a save-shape change even where legacy fields can be defaulted. A formal v30 boundary makes the transformation explicit and testable.

Do not bump the schema solely to reorder sector cards or change display labels. The v30 bump is tied to the saved product-flow model and compatibility migration described here.

## 2. Non-negotiable invariants

For every successful migration:
- All 92 existing Business IDs remain present and retain `owned`, `level`, and `branches`.
- All player cash, lifetime earnings, income history, journals, transaction IDs and timestamps remain unchanged.
- Capital-asset register, depreciation, liabilities, investments, listing IDs, positions, market trades, IPOs, acquisitions and mergers remain unchanged.
- Workforce assignments remain attached to their original Business IDs; no automatic staff reassignment.
- Existing unlocks, claimed milestones, achievements, research completions, upgrades and prestige state remain unchanged except for derived access compatibility.
- Inventory units, paid/unpaid unit counts, paid/unpaid cost basis, cumulative production/sales and storage tier survive exactly.
- No inventory quantity or value may be guessed, prorated or discarded.
- Re-running the migration is idempotent.
- On any failed invariant, the original v29 save remains recoverable and is not overwritten.

## 3. Target serialized state

Proposal for the v30 supply-flow state (field names are a contract proposal; final implementation may adapt naming but must preserve semantics):

```ts
interface SerializedProductInventoryStateV30 {
  warehouseUnits: SerializedBigNum;
  channelUnits: SerializedBigNum;
  paidWarehouseUnits: SerializedBigNum;
  paidChannelUnits: SerializedBigNum;
  warehousePrepaidCostBasis: SerializedBigNum;
  warehouseUnpaidCostBasis: SerializedBigNum;
  channelPrepaidCostBasis: SerializedBigNum;
  channelUnpaidCostBasis: SerializedBigNum;
  cumulativeProduced: SerializedBigNum;
  cumulativeSold: SerializedBigNum;
  storageTier: number;
}

interface SerializedSupplyFlowStateV30 {
  stateVersion: 2;
  products: Record<ProductId, SerializedProductInventoryStateV30>;
  legacySnapshots?: Record<string, unknown>;
}
```

Field semantics:
- `warehouseUnits` and `channelUnits` are physical quantities in the declared Product ID's unit.
- Paid units are bounded by their corresponding inventory quantity.
- Prepaid/unpaid cost basis is preserved with the same paid/unpaid inventory partition.
- Cumulative produced/sold is historical per product identity, not recalculated from today's businesses.
- `legacySnapshots` is optional migration audit data. It must not be summed into current inventory/revenue.

## 4. Legacy mapping policy

### 4.1 Existing Food Staples inventory

v29 `food_staples` aggregates output from multiple businesses in one final-food pool. The old save does not reliably attribute each unit to the original producer or processing stage.

Therefore:
- Copy the entire v29 `food_staples` inventory to one legacy final-food product bucket (migration alias such as `legacy_packaged_food_v29`).
- Copy paid units, prepaid/unpaid cost basis, warehouse/channel stock, cumulative produced/sold and storage tier without splitting.
- Do **not** distribute existing stock among `raw_agri_commodities`, `food_ingredients`, `packaged_food` or `bakery_products` by guessed proportions.
- New upstream/intermediate/finished product stages start with zero inventory and begin producing only after v30.
- Historical cumulative counters are retained under the legacy product identity; do not rebase them into new stage counters.

### 4.2 Existing Healthcare Pharma inventory

v29 `healthcare_pharma` is similarly aggregated and does not preserve a reliable producer-level source for every unit.

Therefore:
- Copy the entire existing state verbatim to a legacy Healthcare pharma product/flow bucket.
- Preserve all inventory, paid/unpaid units, cost basis, counters and storage tier exactly.
- New `frontier_biomedical` is initialized with zero inventory and zero historical counters.
- Do not transfer a percentage of old healthcare stock to Biotechnology based on current ownership or producer power.

### 4.3 New product-flow buckets

Initialize at zero:
- `raw_agri_commodities`
- `food_ingredients`
- `packaged_food`
- `bakery_products`
- `frontier_biomedical`

Any further product ID must be present in a versioned product registry before it is persisted.

## 5. Sector and business compatibility

- Keep old Business IDs as storage keys. Sector changes are definition/catalog changes, not changes to save keys.
- Derive new sector ownership and industry levels from the new catalog, but add grandfathered access for saves that previously owned a business in a sector before reclassification.
- Existing `biotechnology` and `advanced_research_center` ownership now contributes to Frontier; old players must not lose access/portfolio valuation because the Healthcare catalog no longer contains those businesses.
- Existing `healthcare` ownership/unlock must remain available to legacy owners of moved businesses if that is the only source that previously opened it.
- `EssentialServiceId = 'healthcare'`, essential-service facilities, public health budgets, workforce and dependencies remain unchanged. They are not moved to Frontier.
- Existing Healthcare + Frontier effects use a compatibility aggregate `lifeSciencesCombinedLevel` for previously established effects. Apply each historic benefit once, not once per new sector.
- `corp_health_genomics` remains one legacy entitlement; its existing ownership must not become two separate bonuses or require repurchase.
- Existing `mergedSectors: ['healthcare']` effects must be preserved for migrated legacy businesses or explicitly represented by a compatibility projection. Do not silently strip the +18% revenue / -8% expense merger benefit.
- Keep existing workforce assignment records. If the new workforce profile uses roles not present in a save, apply a compatibility mapping or grandfathered role alias; never silently fire staff or create unpaid payroll.

## 6. Intercompany food accounting

The new food-stage chain creates internal sales (e.g. Food Factory sells ingredients to Food Manufacturing inside the same group). A physical transfer may be represented for inventory, COGS and operational bottleneck purposes, but consolidated group accounting must not recognize the transfer as external group revenue.

For a consolidated group, eliminate:
- intercompany revenue and matching purchase expense;
- intercompany receivable/payable;
- internal cashflow;
- unrealized profit embedded in unsold intercompany inventory.

When the finished product is sold to an external customer, consolidated revenue is recognized once at the external sale. The subsidiary/legal-entity ledger may retain the transfer price; the consolidated report must eliminate it. This is required to avoid an apparent revenue increase merely from splitting one production chain into multiple subsidiaries.

## 7. Migration algorithm

M0 — Snapshot
- Read and validate the original v29 payload.
- Write an immutable recovery copy before migration.
- Capture migration metadata: source version, target version, timestamp, migration ID and checksum.

M1 — Parse and validate
- Decode all BigNum fields with strict finite/non-negative checks.
- Confirm required root structures and IDs.
- Do not mutate the source object.

M2 — Transform on a new object
- Preserve the complete legacy business, finance, journal, workforce, research, corporate, capital-market, milestone and ownership state.
- Map `food_staples` to the legacy final-food product bucket verbatim.
- Map `healthcare_pharma` to the legacy Healthcare pharma bucket verbatim.
- Initialize new product buckets to zero.
- Apply sector/business definition version metadata without renaming saved business keys.

M3 — Compatibility projection
- Derive grandfathered sector access from prior ownership.
- Preserve legacy Healthcare + Frontier level-dependent effects through a combined life-sciences level.
- Preserve the legacy genomics upgrade and merged-sector effects exactly once.
- Resolve legacy workforce role aliases without changing existing employee assignments.

M4 — Validate post-transform invariants
- Compare all 92 Business ID state tuples `(owned, level, branches)` before/after.
- Compare all existing cash, transaction, journal and capital-market IDs/counts.
- Compare every old inventory quantity and cost-basis field exactly.
- Validate paid units ≤ inventory units.
- Validate product ID registry uniqueness and recipe references.
- Validate every sector assignment and Business ID is known.
- Validate no flow member is counted twice in the same product role.
- Validate no legacy bonus is multiplied twice.

M5 — Commit atomically
- Serialize v30 to a temporary candidate.
- Write candidate only after all checks pass.
- Retain v29 recovery point until a later successful load/save confirmation.
- On failure, keep v29 active and log a migration error; do not partially overwrite.

M6 — Round-trip
- Load v30 candidate, calculate economy without advancing time, serialize, reload and compare invariants.
- Verify offline progression and ordinary production after migration using deterministic fixtures.
- Only then mark migration complete.

## 8. Required test fixtures

| Fixture | Input | Expected result |
|---|---|---|
| M-EMPTY | Empty/default v29 | Valid v30 with all new product buckets zero |
| M-FOOD-PAID | Food Staples with warehouse/channel paid stock and prepaid cost basis | Exact legacy bucket copy |
| M-FOOD-MIXED | Food Staples with mixed paid/unpaid quantities and cost bases | Every amount retained; no invented stage allocation |
| M-HEALTH | Healthcare Pharma with non-zero stock and counters | Exact legacy healthcare bucket copy; Frontier zero |
| M-LIFE-SCIENCE | Existing biotech/research-center ownership, genomics upgrade and merged Healthcare | Access and old bonuses preserved once |
| M-WORKFORCE | Assignments using legacy roles across moved business IDs | No staff loss or reassignment |
| M-FULL-REGISTRY | 92 businesses plus journal, capital assets, acquisitions, mergers and capital-market history | All IDs and balances preserved |
| M-REPEAT | Run v29→v30 transform twice on same candidate | Idempotent; no duplicate inventory or bonuses |
| M-ROUNDTRIP | v29→v30→serialize→reload | Exact persistence of quantities, BigNum bases and identifiers |
| M-FAIL | Malformed BigNum, unknown product or checksum mismatch | Original v29 retained; no partial candidate becomes active |

## 9. Release gates

The migration cannot be enabled until:
- all fixtures pass;
- deterministic economic comparison shows no unintended income/expense jump on unchanged legacy portfolio;
- internal revenue elimination tests pass;
- old save rollback and recovery path passes;
- v30 save round-trip is lossless;
- product recipe and flow membership validators pass;
- no duplicate producer power or duplicate revenue exists;
- production save backup and rollback are verified.

No migration has been run. No player data was inspected or changed as part of this design.
