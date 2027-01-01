# Business Data Contracts v1.0

**Status:** normative schema proposal for implementation review. This document defines contracts; it does not add TypeScript files or alter runtime data.

## 1. Contract principles

1. Separate strategic sector, official activity classification, business archetype and product/contract flow.
2. Stable IDs are persisted. Display name, sector order, archetype and classification metadata are versioned attributes.
3. Financial values use the project's BigNum convention. Rates must explicitly state their period.
4. All measures are typed: sales revenue ≠ GMV ≠ AUM ≠ deposits ≠ premiums ≠ inventory value ≠ capital raised.
5. A business participates in a product flow through one explicit role and recipe per output. No implicit membership-based production duplication.
6. Contract fields are deterministic and serializable. No runtime function, class instance, undefined, NaN or Infinity in saved definitions.

## 2. Core Business Architecture Record

```ts
type SectorId =
  | 'food' | 'retail' | 'services' | 'professional' | 'manufacturing'
  | 'education_media' | 'realestate' | 'logistics' | 'finance' | 'energy'
  | 'utilities' | 'tech' | 'healthcare' | 'aerospace' | 'frontier_biotech';

type BusinessId = string; // Existing 92 IDs remain canonical and stable.
type BusinessArchetypeId = string;
type ProductId = string;
type ActivityCodeSystem = 'KBLI_2025' | 'ISIC_REV5';

interface ActivityClassification {
  system: ActivityCodeSystem;
  code: string;
  label: string;
  isPrimary: boolean;
  shareOfActivityPct?: number; // 0..100; optional for hybrid activities.
  effectiveFrom: string;       // ISO date.
  sourceRef: string;
}

interface BusinessArchitectureRecord {
  businessId: BusinessId;
  displayName: string;
  sectorId: SectorId;
  archetypeId: BusinessArchetypeId;
  classifications: ActivityClassification[];
  tier: 'terrestrial' | 'global' | 'orbital';
  inputProductIds: ProductId[];
  outputProductIds: ProductId[];
  operatingModelId: string;
  unitEconomicsProfileId: string;
  workforceProfileId: string;
  valuationProfileId: string;
  flowRoles: Array<'PRODUCER' | 'PROCESSOR' | 'STORAGE' | 'CARRIER' |
                  'FORWARDER' | 'RETAILER' | 'CUSTOMER' | 'SERVICE_PROVIDER' |
                  'FINANCIAL_INTERMEDIARY' | 'PLATFORM'>;
  schemaVersion: 1;
}
```

A primary sector is one catalog assignment. Hybrid legal entities may have multiple activity classifications, but the game must not duplicate one business's output or revenue across them.

## 3. Unit Economics Profile

```ts
type RevenueBasis =
  | 'UNITS_SOLD' | 'SERVICE_EPISODES' | 'BILLABLE_HOURS' | 'CONTRACT_MILESTONES'
  | 'SUBSCRIPTION_ARR' | 'GMV_TAKE_RATE' | 'AUM_FEE' | 'NET_INTEREST_MARGIN'
  | 'INSURANCE_PREMIUMS' | 'UNDERWRITING_FEES' | 'ROYALTY' | 'RENTAL_NOI'
  | 'ENERGY_MWH' | 'FREIGHT_VOLUME' | 'PROJECT_BACKLOG';

interface UnitEconomicsProfile {
  id: string;
  archetypeId: BusinessArchetypeId;
  revenueBasis: RevenueBasis;
  quantityUnit: string;
  priceBasis: 'PER_UNIT' | 'PER_HOUR' | 'PER_EPISODE' | 'PER_CONTRACT' |
              'PERCENT_OF_GMV' | 'PERCENT_OF_AUM' | 'SPREAD' | 'PER_MWH' | 'PER_TON_KM';
  variableCostDrivers: string[];
  fixedCostDrivers: string[];
  capexDrivers: string[];
  workingCapitalDrivers: string[];
  qualityYieldMetric?: string;
  utilizationMetric?: string;
  demandMetric?: string;
  recognitionPolicy: 'DELIVERY' | 'SERVICE_PERFORMANCE' | 'MILESTONE' | 'TIME_ELAPSED';
  empiricalReference?: {
    metric: 'GROSS_MARGIN' | 'EBITDA_MARGIN' | 'EBIT_MARGIN' | 'NET_MARGIN' |
            'NOI_MARGIN' | 'NIM' | 'LOSS_RATIO' | 'OPERATING_COST_PER_UNIT';
    low?: number;
    median?: number;
    high?: number;
    geography: string;
    period: string;
    source: string;
    confidence: 'OBSERVED' | 'MODELLED' | 'USER_PROVIDED_UNVERIFIED';
  };
  simulationCalibration: {
    version: string;
    evidenceClass: 'EMPIRICAL_CALIBRATION' | 'BALANCE_PARAMETER' | 'UNVERIFIED';
    notes: string;
  };
}
```

The existing catalog `margin` currently determines base expense fraction; it is a simulation input only. During implementation it must be migrated or clearly renamed to avoid mistaking it for an observed gross margin.

### Revenue recognition constraints

- Retail merchant revenue: gross recognized selling amount, less refunds/returns according to accounting policy.
- Marketplace revenue: platform fee / take rate; GMV is not revenue.
- Freight forwarder: forwarding fee/commission. Carrier pass-through must be grossed up only if the modeled entity controls the transport service; otherwise recognize the net agency fee.
- Investment bank: fee per mandate / issuance. IPO proceeds and exchange trading principal are not investment-bank revenue.
- Asset manager: fee income, not AUM.
- Bank: interest income/expense and NIM must not be confused with deposits or loan principal.
- Insurance: premiums and claims/reserves are tracked separately; premium cash received is not equivalent to underwriting profit.
- Property owner: rental revenue and NOI; asset appreciation is not operating revenue.
- Internal transfer: record counterparty flow for operations, then eliminate intercompany revenue, expense and unrealized inventory profit on consolidation.

## 4. Production Recipe and Product Contracts

```ts
interface ProductDefinition {
  productId: ProductId;
  name: string;
  unit: string;
  category: 'RAW_MATERIAL' | 'INTERMEDIATE' | 'FINISHED_GOOD' |
            'DIGITAL_GOOD' | 'SERVICE_ENTITLEMENT';
  perishability?: 'NONE' | 'SHELF_LIFE' | 'COLD_CHAIN' | 'TIME_CRITICAL';
  qualityAttributes: string[];
  schemaVersion: 1;
}

interface RecipeInput {
  productId: ProductId;
  quantityPerOutputUnit: number;
  substitutionGroup?: string;
}

interface ProductionRecipe {
  recipeId: string;
  businessId: BusinessId;
  outputProductId: ProductId;
  outputUnitsPerBatch: number;
  inputs: RecipeInput[];
  processYieldPct: number;
  wasteProductIds?: ProductId[];
  capacityUnit: string;
  cycleTimeSeconds: number;
  requiredFacilityTags: string[];
  qualityReleaseGate: string[];
  costAllocation: 'WEIGHTED_AVERAGE' | 'FIFO';
  version: number;
}

interface ProductInventoryState {
  productId: ProductId;
  warehouseUnits: BigNum;
  customerChannelUnits: BigNum;
  paidUnits: BigNum;
  prepaidCostBasis: BigNum;
  unpaidCostBasis: BigNum;
  cumulativeProduced: BigNum;
  cumulativeSold: BigNum;
  storageTier: number;
}
```

All quantities in a recipe must be dimensionally consistent. The same product batch cannot be added once at the intermediate stage and again as finished output.

### Food product identifiers

| Stage | Product ID | Typical producer |
|---|---|---|
| Primary agriculture | `raw_agri_commodities` | `agri_plantation` |
| Bulk ingredients | `food_ingredients` | `food_factory` |
| Packaged finished food | `packaged_food` | `food_manufacturing` |
| Bakery/commissary products | `bakery_products` | `bakery` |

Cloud kitchens and restaurants consume ingredients/finished food through procurement and food-service operations; they are customer-facing service operators, not automatically manufacturers of packaged-food inventory.

## 5. Supply Flow Contracts

```ts
interface SupplyFlowNode {
  nodeId: string;
  businessId: BusinessId;
  role: 'SOURCE' | 'PROCESSOR' | 'STORAGE' | 'CARRIER' | 'FORWARDER' |
        'DISTRIBUTOR' | 'CUSTOMER' | 'SERVICE_PROVIDER';
}

interface SupplyFlowEdge {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  productId: ProductId;
  maxUnitsPerSecond: BigNum;
  transitLossPct: number;
  leadTimeSeconds: number;
  contractType: 'OWNED' | 'THIRD_PARTY' | 'INTERCOMPANY' | 'SPOT';
}

interface FlowTransaction {
  transactionId: string;
  productId: ProductId;
  quantity: BigNum;
  unitPrice: BigNum;
  costBasis: BigNum;
  sellerBusinessId: BusinessId;
  buyerBusinessId: BusinessId;
  sellerEntityId: string;
  buyerEntityId: string;
  transactionType: 'EXTERNAL_SALE' | 'INTERCOMPANY_TRANSFER' | 'PRODUCTION_CONSUMPTION';
  recognizedExternalRevenue: BigNum;
  recognizedExternalCogs: BigNum;
  timestamp: number;
}
```

Single shared engine owns capacity, inventory, procurement, shipment, customer demand, pricing, paid/unpaid stock, cost basis and bottleneck diagnostics. Separate chains are data definitions only, not separate ledgers.

### Freight capacity contract

- Carrier-owned physical capacity: delivery/trucking/shipping/airline.
- Forwarder coordination capacity: shipments arranged, consolidated, documented and tracked.
- Contracted capacity: external carrier capacity under a valid contract.
- Forwarder does not produce physical capacity by itself; coordination may improve utilization / reduce mismatch and fees.
- A terminal operator is a future distinct archetype with terminal throughput and concession assets.

### Financial services contract

Finance / capital services are contract- and balance-sheet flows, not physical inventory. Investment Bank mandate record must include client, mandate type, transaction reference, fee basis, fee amount, recognition milestone, risk/underwriting exposure and ledger transaction ID. IPO ledger remains centralized; no second IPO transaction may be created by the Investment Bank.

## 6. Workforce Contract

```ts
interface WorkforceRoleNeed {
  roleId: string;
  employeesPerUnit: number;
  employeesPerBranch?: number;
  employeesPerCapacityUnit?: number;
  education: 'basic' | 'vocational' | 'tertiary' | 'advanced';
  wageWeight: number;
  critical: boolean;
}

interface WorkforceProfile {
  id: string;
  archetypeId: BusinessArchetypeId;
  roles: WorkforceRoleNeed[];
  minimumCoveragePct: number;
  productivityCurveId: string;
  automationExposure: number;
  scarceSkills: string[];
  profileVersion: number;
}
```

Role IDs must be stable. Existing assignments remain keyed by Business ID and must be read before deriving new demand. Missing roles in legacy records must be handled by compatibility aliases or explicit migration; no silent firing/reallocation.

## 7. Valuation Contract

```ts
interface BusinessValuationProfileV2 {
  profileId: string;
  businessId: BusinessId;
  archetypeId: BusinessArchetypeId;
  method: 'SDE_MULTIPLE' | 'EBITDA_MULTIPLE' | 'REVENUE_MULTIPLE' |
          'ARR_MULTIPLE' | 'NOI_CAP_RATE' | 'DCF' | 'NAV' |
          'REPLACEMENT_COST' | 'RISK_ADJUSTED_PIPELINE';
  currency: string;
  region: string;
  effectiveDate: string;
  confidence: 'OBSERVED' | 'CONTRACTUAL' | 'APPRAISED' |
              'SIMULATED_BASELINE' | 'USER_PROVIDED_UNVERIFIED' | 'UNASSESSED';
  source: string;
  assumptions: string[];
  riskAdjustments: string[];
}
```

Profiles may inherit defaults by archetype, then override by Business ID. Sector alone is not a sufficient valuation key.

## 8. Sector synergy contract

A synergy record must include `sourceSectorId`, `targetSectorIds`, `effectType`, `perLevelCurve`, `maximumBonus`, `economicMechanism`, `stackingGroup`, `effectiveVersion` and tests. All current per-level bonuses must be mapped to actual mechanisms and bounded before adding new bonuses. Legacy Healthcare global / Tech / R&D effects are preserved using a combined legacy life-sciences level and applied once.

## 9. Unlock / progression contract

Every unlock record must declare prerequisite semantics (ownership, level, assets, earnings, active sectors, named research node, facility, service coverage), a deterministic evaluator and explanation label. Display ordering and DAG topological order are separate values. A named research gate requires a named-node requirement; count of completed research is not equivalent.

## 10. Validation requirements before implementation

- Exactly one primary sector / archetype per Business ID.
- All classification codes reference a valid code system and effective version.
- All recipe input units match output dimensionality.
- One product stage has one canonical output; no duplicate flow membership.
- No business can increase capacity simultaneously in mutually exclusive roles.
- Internal transfers eliminate from consolidated revenue, COGS and unrealized inventory profit.
- Revenue metric labels distinguish GMV, AUM, deposit, premiums and recognized fees.
- Valuation profile uses compatible financial metric and confidence class.
- Workforce role IDs and assignments are resolvable in current and legacy saves.
- Serialization round-trip is lossless for all BigNum inventory/cost fields.
