# Implementation Roadmap — 15-Sector & 92-Business Architecture v1.0

**Status:** implementation plan only — no engine code or player save has been changed.  
**Target baseline:** Sector & Business Architecture Specification v1.1 + Business Data Contracts v1.0 + Save Migration Plan v29→v30.  
**Repository baseline observed:** save schema v29; 14 sectors; 92 Business IDs; 8 existing supply chains.  
**Target:** 15 sectors; preserve all 92 Business IDs; introduce explicit business archetypes, product-stage flows, business-level economics, workforce/valuation profiles and tested save compatibility.

---

## 1. Execution principles

1. Implement in dependency order, not by UI screen or by sector popularity.
2. Keep every existing Business ID stable. Sector movement and display-name correction must not rename save keys.
3. Separate display order from unlock DAG. Never use the visual list as the dependency evaluation order.
4. Add data contracts and validators before changing formulas that consume them.
5. Build economic golden fixtures from the current engine before any balancing change.
6. Migrate saves before enabling new persistent product-flow state. Migration must be deterministic, idempotent, atomic and rollback-safe.
7. One central economy, accounting and supply-flow engine remains authoritative. Do not build duplicate sector ledgers or local checkout/accounting logic.
8. Preserve old economic effects during transition. Rebalance only in a separately reviewed change.
9. Each implementation batch must be independently reviewable and have a clear stop/go gate.
10. No phase is considered complete because TypeScript compiles only; its economic and save invariants must also pass.

## 2. Target catalog movements

The 92 Business IDs remain unchanged. Five primary-sector assignments change:

| Business ID | Current sector | Target sector | Reason |
|---|---|---|---|
| `food_manufacturing` | Food | Manufacturing | Food processing / packaged product manufacturing (C-10) |
| `global_marketplace` | Retail | Tech | Two-sided platform model; align with `vertical_marketplace` archetype |
| `subscription_media` | Tech | Edu & Media | Content, distribution rights and media subscription economics |
| `biotechnology` | Healthcare | Frontier Biotech | Frontier R&D / biotechnology |
| `advanced_research_center` | Healthcare | Frontier Biotech | Frontier biological research |

The three identity decisions are fixed by ADRs:
- `freight_forwarder` → Freight Forwarding & Multimodal Logistics; coordination/contracted capacity, not owned terminal or carrier capacity.
- `global_financial_corp` → Global Investment Bank & Capital Advisory; underwriting/advisory mandates, not a duplicate holding company or CCP.
- `food_factory` → bulk ingredients / intermediate processing; `food_manufacturing` → packaged/value-added finished food.

Visual sector order:
1. Food; 2. Retail; 3. Services; 4. Advisory; 5. Industry; 6. Edu & Media; 7. Real Estate; 8. Logistics; 9. Finance; 10. Energy; 11. Water & Waste; 12. Tech & AI; 13. Healthcare; 14. Aerospace; 15. Frontier Biotech.

Do not add new business IDs in the first implementation pass.

## 3. Phased implementation

### Phase 0 — Baseline freeze, inventory and golden fixtures

**Objective:** establish a reproducible current-state reference before changing architecture.

**Scope**
- Pin the base commit and current save schema v29.
- Inventory all sector IDs, Business IDs, requirements, sector maps, workforce profiles, valuation profiles, supply-chain memberships, synergy effects and hard-coded sector counts.
- Capture deterministic economy snapshots for representative portfolios: single business, multi-sector, food chain, finance, Healthcare, Aerospace, corporate holding and full portfolio.
- Capture existing v29 saves with non-zero inventories, paid/unpaid units, cost basis, assignments, mergers, upgrades and capital-market records.
- Record current revenue, expenses, payroll, COGS, supply-chain revenue, total assets, valuation and sector unlock outputs.

**Likely source areas**
- `src/engine/data/industries.ts`
- `src/engine/types.ts`
- `src/engine/economy.ts`
- `src/engine/workforce.ts`
- `src/engine/businessReality.ts`
- `src/engine/globalBusinessValuation.ts`
- `src/engine/data/supplyChain.ts`
- `src/engine/supplyChain.ts`
- `src/engine/saveManager.ts`
- `src/engine/globalCorporateUniverse.ts`
- Tests under `src/engine/**` and `src/ivx/**`

**Acceptance gate**
- A checked-in baseline report lists 15-sector target mappings and exactly 92 unique current Business IDs.
- Golden fixtures are deterministic and reproducible.
- All legacy fields needed for migration have fixtures.
- No production behavior changes.

**Stop condition:** if source catalog, test state or saved field semantics cannot be reconciled, stop and resolve before Phase 1.

---

### Phase 1 — Sector taxonomy and stable business registry

**Objective:** introduce the 15-sector catalog without changing economic formulas.

**Scope**
- Add `frontier_biotech` as the 15th SectorId.
- Apply the five sector movements listed above.
- Correct names/metadata for Freight Forwarder and Global Investment Bank; keep their IDs.
- Introduce a canonical Business Architecture Registry (or equivalent typed catalog) that links each Business ID to exactly one primary sector, one business archetype, activity classifications and relevant profile IDs.
- Keep display order separate from the dependency DAG.
- Update every hard-coded 14-sector map/count and validation: sector maps in `economy.ts`, universe validation and tests, UI comments/text and diagrams.
- Preserve current unlock rules initially; do not opportunistically rebalance prerequisites.
- Preserve all 92 Business IDs and existing business state object keys.

**Do not do**
- No margin/revenue/cost changes.
- No new products or supply-chain logic.
- No new sector synergy bonuses.
- No changes to save schema in this phase.

**Acceptance gate**
- Exactly 15 unique sectors and 92 unique businesses.
- Every Business ID maps to exactly one valid primary sector and archetype.
- No unresolved sector reference in acquisitions, mergers, research, upgrades, capital markets, essential services or strategy.
- Display ordering tests pass; DAG topological order remains separately correct.
- Existing save v29 loads and keeps all business ownership/level/branch values.
- Golden economic snapshots remain unchanged except intentional sector labels and derived sector attribution.

**Stop condition:** any unexplained income, expense, workforce, unlock or valuation delta.

---

### Phase 2 — Archetype and profile contracts

**Objective:** build the data foundation consumed by all later systems.

**Scope**
- Add typed registries for business archetype, activity classification, unit economics, workforce, valuation and product-flow roles.
- Define the 15 sector defaults but allow Business ID overrides.
- Validate code-system/version metadata (KBLI 2025 and ISIC Rev. 5) separately from game-sector identity.
- Mark every numeric parameter as empirical calibration, simulation-balancing parameter or unverified assumption.
- Add schema validators: unknown IDs, duplicate IDs, invalid units, missing profile, incompatible metric, invalid tier and unsupported requirement.
- Add deterministic registry accessors; avoid scattering `Record<SectorId,...>` literals across the engine.
- Keep existing `BusinessDef` fields as compatibility fallback until all consumers migrate.

**Acceptance gate**
- Every one of the 92 businesses has a valid archetype and all required profile references.
- Every numeric economic benchmark has a metric type, period, geography, source/confidence or explicit simulation-only status.
- Catalog validation rejects duplicate product outputs and unresolved IDs.
- No gameplay formula changes.

**Stop condition:** any business has ambiguous revenue basis, product role or classification that cannot be represented by the contracts.

---

### Phase 3 — Save migration framework v29 → v30

**Objective:** land and test the migration before new persistent product records are enabled.

**Scope**
- Implement pure v29→v30 transformation on a new state object.
- Keep the original v29 payload untouched until v30 candidate validation passes.
- Preserve business IDs and `owned/level/branches`, workforce assignments, corporate registry, journals, transactions, capital assets, liabilities, investments, research, unlocks, mergers, achievements and market state.
- Map v29 `food_staples` stock to one legacy final-food bucket exactly; preserve paid/unpaid units, cost basis, counters and storage tier.
- Map v29 `healthcare_pharma` stock to one legacy Healthcare bucket exactly; initialize Frontier biomedical inventory to zero.
- Do not infer historical producer allocation or prorate old inventory into new production stages.
- Preserve grandfathered Healthcare access, Healthcare + Frontier legacy synergy level, `corp_health_genomics`, merged Healthcare effects and legacy role assignments.
- Preserve EssentialServiceId `healthcare` and public healthcare infrastructure unchanged.
- Implement atomic write, checksum/recovery point, migration metadata and idempotency.
- Keep a rollback path to v29 until successful v30 load/save verification.

**Acceptance gate**
- All fixtures in the Save Migration Plan pass.
- v29→v30→serialize→reload is lossless for all protected state.
- Migration can run twice without duplicating stock, bonuses or entities.
- Malformed input fails closed and keeps v29 recoverable.
- No new product stage is activated before migration validation passes.

**Stop condition:** any discrepancy in money, inventory units, cost basis, business ownership, assignment, journal, capital asset or unlock.

---

### Phase 4 — Product flow and multi-stage supply chain

**Objective:** distinguish physical production stages from logistics coordination and service contracts.

**Scope**
- Extend the existing central Supply Chain Engine using explicit Product IDs, recipes, units, quality/yield, product stage and capacity units.
- Split food into `raw_agri_commodities` → `food_ingredients` → `packaged_food`; bakery output remains distinct.
- Keep migrated v29 Food Staples stock under a legacy final-food bucket; new stage buckets begin at zero.
- Keep v29 Healthcare Pharma inventory in its legacy bucket; create a new Frontier biomedical product flow starting at zero.
- Treat forwarder coordination, contracted carrier capacity and owned carrier capacity as different capacity dimensions.
- Ensure freight forwarder does not add trucks/ships/aircraft capacity by itself.
- Treat finance, advisory, medicine missions and digital subscriptions as service/contract/usage flows, not physical inventory.
- Add producer/storage/carrier/forwarder/customer membership validators so one company is not counted twice for the same product role.
- Keep all inventory, quote, procurement, transfer, sale, paid/unpaid stock, cost basis and bottleneck processing in one shared engine.

**Acceptance gate**
- Food output is unique at each production stage and dimensional units reconcile.
- Freight Forwarder increases coordination/contracted service throughput only.
- Existing chain inventory behavior and paid/unpaid accounting remain intact.
- New Frontier flow starts at zero and never consumes legacy Healthcare stock by inference.
- No producer, storage or logistics capacity is double-counted.
- Existing v29 golden tests remain stable after migration.

**Stop condition:** duplicated production, negative stock, lost cost basis, unexplained chain revenue or physical capacity increase from a non-carrier.

---

### Phase 5 — Unit economics, revenue recognition and consolidated accounting

**Objective:** make economic calculations business-archetype aware and prevent artificial revenue inflation.

**Scope**
- Introduce per-archetype revenue basis and cost drivers, then migrate business formulas in controlled groups.
- Implement separate metrics for gross sales, recognized revenue, GMV, AUM, deposits, premiums, freight pass-through, fee income, COGS, payroll, capex and working capital.
- Marketplace revenue is take rate/fees; GMV remains volume, not revenue.
- Investment Bank recognizes mandate/underwriting/advisory fees; IPO proceeds, securities principal and exchange fees remain with central Capital Markets.
- Freight Forwarder recognizes forwarding/coordination fee; pass-through carrier cost is not automatically gross revenue.
- Food processing records intermediate inputs and finished sales with one output quantity per stage.
- Implement intercompany transfer pricing and consolidation eliminations for internal revenue/expense, receivable/payable, cash flow and unrealized inventory profit.
- Preserve existing business revenue/cost baseline until per-archetype fixtures are accepted; migrate archetype by archetype, not all 92 at once.
- Add cost drivers: input commodities, energy, utilization, yield, waste, spoilage, fuel, power/cooling, payroll, rent, compliance and financing.

**Acceptance gate**
- Revenue basis matches archetype.
- GMV/AUM/deposits/premiums/client money/principal are not mistaken for operating revenue.
- Internal transfers do not increase consolidated external group revenue or profit.
- External customer sale is recognized once.
- Per-archetype margin, COGS and expense metrics have compatible definitions and confidence labels.
- Before/after deltas are either neutral or explicitly approved balance changes.

**Stop condition:** double revenue, double COGS, missing liability, or uncontrolled group-level income jump.

---

### Phase 6 — Workforce and productivity profiles

**Objective:** move from broad sector staffing to business-specific roles and capacity requirements.

**Scope**
- Make business-archetype profiles primary and sector profiles fallback only.
- Add role families for freight forwarding/customs, investment banking/underwriting, food process/packaging QA, biomedical research, bioprocess engineering, bioinformatics, orbital laboratory operations and space medicine.
- Define staff per capacity/output, branch, facility and operating schedule; add minimum critical-role coverage.
- Keep saved role assignments by stable Business ID.
- Add compatibility aliases for legacy roles when archetype profiles change.
- Calibrate wage weights, skill scarcity, productivity and automation exposure independently.
- Ensure staffing productivity modifies output through one canonical formula; avoid applying the same role benefit in both workforce and sector synergy.

**Acceptance gate**
- No legacy assigned employee is silently removed or reassigned.
- Payroll and output deltas are deterministic and explained.
- Critical role gaps throttle only the relevant business output, not unrelated sector businesses.
- Hiring availability respects labor-market education and scarcity assumptions.
- Workforce schedule/offline simulation remains consistent.

**Stop condition:** role duplication, missing payroll, staff loss, or broad output changes caused by a business-specific role update.

---

### Phase 7 — Business-level valuation profiles

**Objective:** use valuation methods compatible with business financial statements.

**Scope**
- Make archetype-level methods primary, then Business ID overrides.
- Apply SDE/EBITDA to transferable operating businesses; ARR/revenue multiples to eligible recurring digital businesses; NOI/cap rate to income property; DCF to suitable contracted infrastructure; NAV/regulatory capital to financial institutions; risk-adjusted pipeline to biotech; project/backlog approaches to construction and mission contracts.
- Distinguish enterprise value, equity value, asset book value, replacement cost, NAV and transaction value.
- Store method, metric, currency, geography, period, source, confidence and adjustments.
- Maintain existing valuation profiles as fallback until each archetype has a validated replacement.
- Do not allow Tech, Finance, Healthcare or Real Estate sector-level multipliers to distort every business archetype indiscriminately.

**Acceptance gate**
- Every business has a compatible valuation metric.
- No NOI method is applied to contractor or marketplace.
- No biotech R&D pipeline is treated as mature recurring cash flow.
- Existing owned assets retain cost basis; valuation update does not rewrite book value.
- Valuation golden fixtures pass and material shifts are reviewed.

**Stop condition:** method/metric mismatch or unexplained change to enterprise/equity values.

---

### Phase 8 — Sector synergy, unlock and research progression

**Objective:** align progression with actual cross-sector economic dependencies while preserving legacy entitlements.

**Scope**
- Map each existing synergy to a concrete operational mechanism (cost, capacity, reliability, yield, productivity or demand reach).
- Bound and test stacking; do not add blanket global bonuses without proof of economy-wide effect.
- Preserve legacy Healthcare effects using combined `lifeSciencesCombinedLevel` and apply them once across Healthcare + Frontier.
- Preserve `corp_health_genomics` legacy upgrade entitlement and `mergedSectors: healthcare` benefits for migrated players.
- Add Frontier sector unlock after Healthcare + Aerospace + Tech/Energy readiness and an explicit orbital/frontier research milestone.
- Add a named `research_node_completed` evaluator if exact node gating is required; a count of completed research is not a substitute.
- Preserve public Essential Healthcare and never move it to Frontier.
- Do not change unrelated sector unlock requirements as part of the split.
- Keep the 15-sector display order separate from topological unlock order.

**Acceptance gate**
- Legacy player progression does not regress.
- Frontier unlock is late-game and its exact research requirement is testable.
- Every synergy is applied exactly once and remains within its cap.
- No dependency cycle.
- Essential service access and continuity are unchanged.

**Stop condition:** duplicate bonus, lost upgrade/merger, circular unlock, or early/unintended Frontier unlock.

---

### Phase 9 — UI, dashboards and player communication

**Objective:** expose the new architecture without changing underlying economics.

**Scope**
- Update sector selectors, maps, labels, diagrams, search/filter metadata and sector counts to 15.
- Update company cards to show the correct archetype and activity classification.
- Expose meaningful business metrics: Food volume/yield, Forwarder shipments coordinated, Investment Bank mandates and fee revenue, etc.
- Separate sales/GMV/AUM/fee revenue labels in dashboards.
- Explain internal vs external sales in corporate financial views.
- Show new product stages and bottlenecks without presenting service flows as inventory.
- Maintain mobile responsiveness, existing navigation semantics, accessibility and existing save UI.
- Do not expose ISIC/KBLI jargon in player-facing UI unless the screen is explicitly an industry classification view.

**Acceptance gate**
- No stale 14-sector text, wrong sector card, duplicate business listing or broken navigation.
- Business card values match engine metrics.
- User can distinguish revenue from GMV/AUM/flow volume.
- UI works in desktop, mobile and installed PWA.
- No new manual operation is required for normal autonomous business processes.

**Stop condition:** displayed metric differs from engine/accounting record, or UI implies capacity/revenue that the engine does not produce.

---

### Phase 10 — System verification, rollout and production certification

**Objective:** verify full system behavior and safely release the completed architecture.

**Verification layers**
1. Static integrity: typecheck, lint, catalog graph validation and serialization schema validation.
2. Unit: each archetype's revenue/expense/valuation/workforce/recipe calculations.
3. Integration: full multi-stage food chain, forwarder + carriers, investment bank + IPO, Healthcare/Frontier, internal consolidation.
4. Golden regression: v29 and v30 saves, unchanged portfolios, extreme BigNum values, offline progress and rollback.
5. Property/invariant tests: no negative inventory, no duplicate producer power, no double-counted intercompany profit, no missing assignments and no duplicate bonus.
6. UI smoke tests: sector navigation, business cards, supply chain diagram, corporate statements and PWA.
7. Production verification: Vercel deployment status, production URL, server/client smoke, save load and one non-destructive economic scenario.

**Release sequence**
- Create scoped implementation branch from the current approved `main`.
- Make atomic commits and reviewable PRs by implementation increment.
- Merge only a phase whose acceptance gate is green and whose migration/rollback impact is known.
- Keep CI status and deployment status separate. GitHub Actions quota/rate-limit failure is an infrastructure status; it is not proof of application-code failure and must not be confused with Vercel Production deployment status.
- After merge to `main`, verify Vercel Production deployment and actual application behavior; do not claim release based only on a successful commit or PR merge.
- If production smoke fails, use the pre-approved rollback path. Do not partially enable v30 features while the migration gate is failing.

**Final Definition of Done**
- All 15 sectors and 92 stable Business IDs validate.
- All businesses have valid archetype/profile contracts.
- Supply chains do not double-count output or capacity.
- Consolidated revenue excludes internal transactions.
- All workforce and valuation profiles are compatible and testable.
- Existing v29 saves migrate safely to v30 and round-trip.
- Legacy Healthcare/merger/upgrade/essential-service behavior is preserved.
- Progression and synergy rules are acyclic, bounded and regression-tested.
- UI reflects actual engine and ledger state.
- Vercel Production deployment is verified after merge.
- No known data-loss, accounting-integrity or save-compatibility blocker remains.

---

## 4. Recommended implementation PR grouping

Avoid one enormous PR for all sectors. Use this grouping:

| Increment | Phases | Suggested PR boundary |
|---|---|---|
| A | 0–1 | Catalog audit fixtures + 15-sector taxonomy / 92-ID registry |
| B | 2–3 | Business profile contracts + v29→v30 migration framework |
| C | 4 | Product recipes, stage flows and capacity semantics |
| D | 5 | Unit economics, revenue recognition and consolidation |
| E | 6–7 | Workforce and valuation profiles |
| F | 8 | Synergy, unlock and research progression |
| G | 9–10 | UI integration, full regression, production certification |

An increment may be split further if its test surface is too large. Do not combine unrelated changes only to reduce PR count.

## 5. Cross-phase dependency graph

```text
Phase 0 Baseline
    ↓
Phase 1 Taxonomy & Business IDs
    ↓
Phase 2 Typed Business/Profile Contracts
    ↓
Phase 3 Save Migration Framework v29→v30
    ↓
Phase 4 Product Flows & Supply Chain
    ↓
Phase 5 Unit Economics & Consolidated Accounting
    ↓
Phase 6 Workforce Profiles
    ↓
Phase 7 Valuation Profiles
    ↓
Phase 8 Synergies & Progression
    ↓
Phase 9 UI & Reporting
    ↓
Phase 10 Certification & Production Rollout
```

Implementation can overlap only where interfaces are already frozen and no phase activates unvalidated persisted state.

## 6. Decisions required during implementation review

These are not unresolved business-identity decisions; the v1.1 identities are fixed. The following details need numerical calibration and test fixtures before activation:
- Product recipe ratios, yield and units for each food stage.
- Carrier and forwarder coordination/contract capacity conversion.
- Archetype-specific wage weights, headcount-per-capacity and specialist scarcity.
- Financial mandate fee, underwriting exposure and risk capital curves.
- Sector synergy curves, caps and stacking groups.
- Frontier unlock thresholds and exact research node.
- Valuation inputs and confidence class for archetypes with limited comparable data.

All unverified numeric values must be explicit balance parameters, not represented as observed industry facts.

## 7. Current state

This roadmap is a design and execution plan only. It does not authorize implementation. At the time of writing:
- The v1.1 architecture documentation is on its dedicated documentation branch / draft PR.
- The engine remains on its current implementation and save schema v29.
- No v29→v30 migration has been executed.
- No player save, database or production deployment has been modified by this roadmap.
