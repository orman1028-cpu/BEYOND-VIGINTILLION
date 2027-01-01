import {
  add,
  div,
  fromNumber,
  gt,
  gte,
  min,
  mul,
  mulScalar,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import type { EvidenceClass, FlowRole } from './contracts/businessContracts';
import { BUSINESS_MAP } from './data/industries';
import { SUPPLY_CHAINS } from './data/supplyChain';
import {
  LEGACY_FOOD_BUCKET_ID,
  LEGACY_HEALTHCARE_BUCKET_ID,
  type ProductInventoryStateV30,
  type SupplyFlowStateV30,
} from './migrations/migrateV29ToV30';
import type { GameState, SupplyChainDef, SupplyChainId } from './types';

export type ProductFlowKind = 'physical_inventory' | 'service_contract' | 'usage_stream';

export type ProductStageKind =
  | 'raw_material'
  | 'intermediate'
  | 'finished_good'
  | 'distinct_finished_good'
  | 'legacy_isolated'
  | 'service_pipeline';

export interface ProductRecipeInput {
  productId: string;
  /** Input units required per 1 unit of output before yield loss. */
  qtyPerOutputUnit: number;
}

export interface ProductStageDefinition {
  productId: string;
  name: string;
  unit: string;
  stage: ProductStageKind;
  flowKind: ProductFlowKind;
  /** Single canonical producer/processor list for physical stages (no stage mixing). */
  producerBusinessIds: string[];
  storageBusinessIds: string[];
  ownedCarrierBusinessIds: string[];
  forwarderBusinessIds: string[];
  customerBusinessIds: string[];
  inputs: ProductRecipeInput[];
  /** Output conversion efficiency in (0, 1]. Explicit balance parameter. */
  yieldFactor: number;
  baseWarehouseCapacity: number;
  baseChannelCapacity: number;
  unitProcessingCost: number;
  evidenceClass: EvidenceClass;
  notes: string;
}

export interface LogisticsCapacityBreakdown {
  chainOrProductId: string;
  /** Physical lift from owned trucks, ships, aircraft, or orbital carriers only. */
  ownedCarrierCapacityPerSec: number;
  /** Explicitly contracted third-party carrier capacity (0 unless contracted). */
  contractedCarrierCapacityPerSec: number;
  /** Coordination, customs & multimodal scheduling throughput from forwarders. */
  forwarderCoordinationCapacityPerSec: number;
  /**
   * Authoritative physical dispatch throughput:
   * owned carriers + min(contracted carriers, forwarder coordination).
   * A freight_forwarder alone with 0 contracted capacity adds 0 physical lift.
   */
  effectiveDispatchCapacityPerSec: number;
  /** True only when forwarder power is present without physical/contracted lift. */
  coordinationWithoutCarrierLift: boolean;
}

export interface MembershipValidationIssue {
  scope: string;
  code:
    | 'duplicate_in_role'
    | 'forwarder_counted_as_carrier'
    | 'non_carrier_physical_capacity'
    | 'duplicate_stage_producer'
    | 'role_overlap'
    | 'legacy_frontier_mix'
    | 'service_as_physical_inventory';
  businessId: string;
  message: string;
}

export interface MembershipValidationReport {
  ok: boolean;
  canonicalErrors: MembershipValidationIssue[];
  legacyOverlapWarnings: MembershipValidationIssue[];
}

export const OWNED_CARRIER_BUSINESS_IDS: ReadonlySet<string> = new Set([
  'delivery_company',
  'trucking_company',
  'shipping_company',
  'airline',
  'space_logistics',
  'global_logistics_network',
]);

export const FORWARDER_BUSINESS_IDS: ReadonlySet<string> = new Set(['freight_forwarder']);

export const LEGACY_CHAIN_FLOW_KINDS: Readonly<Record<SupplyChainId, ProductFlowKind>> = {
  food_staples: 'physical_inventory',
  hardware_retail: 'physical_inventory',
  energy_compute: 'usage_stream',
  healthcare_pharma: 'service_contract',
  orbital_aerospace: 'physical_inventory',
  advisory_talent: 'service_contract',
  circular_water_waste: 'physical_inventory',
  knowledge_media: 'usage_stream',
};

/**
 * Canonical Phase 4 multi-stage product definitions.
 * All numeric ratios/yields/costs are explicit BALANCE_PARAMETER values pending Phase 5 calibration.
 */
export const CANONICAL_PRODUCT_STAGES: ReadonlyArray<ProductStageDefinition> = [
  {
    productId: 'raw_agri_commodities',
    name: 'Raw Agricultural Commodities',
    unit: 'tonne',
    stage: 'raw_material',
    flowKind: 'physical_inventory',
    producerBusinessIds: ['agri_plantation'],
    storageBusinessIds: ['warehouse'],
    ownedCarrierBusinessIds: ['trucking_company', 'shipping_company', 'delivery_company'],
    forwarderBusinessIds: ['freight_forwarder'],
    customerBusinessIds: ['food_factory'],
    inputs: [],
    yieldFactor: 1.0,
    baseWarehouseCapacity: 600,
    baseChannelCapacity: 250,
    unitProcessingCost: 120,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'ADR-003 stage 1: primary agricultural output only.',
  },
  {
    productId: 'food_ingredients',
    name: 'Bulk Food Ingredients',
    unit: 'tonne',
    stage: 'intermediate',
    flowKind: 'physical_inventory',
    producerBusinessIds: ['food_factory'],
    storageBusinessIds: ['warehouse', 'industrial_estate'],
    ownedCarrierBusinessIds: ['trucking_company', 'shipping_company', 'global_logistics_network'],
    forwarderBusinessIds: ['freight_forwarder'],
    customerBusinessIds: ['food_manufacturing', 'bakery', 'restaurant', 'cloud_kitchen'],
    inputs: [{ productId: 'raw_agri_commodities', qtyPerOutputUnit: 1.25 }],
    yieldFactor: 0.8,
    baseWarehouseCapacity: 500,
    baseChannelCapacity: 220,
    unitProcessingCost: 85,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'ADR-003 stage 2: bulk ingredient processing from raw agri commodities.',
  },
  {
    productId: 'packaged_food',
    name: 'Packaged Finished Food',
    unit: 'case',
    stage: 'finished_good',
    flowKind: 'physical_inventory',
    producerBusinessIds: ['food_manufacturing'],
    storageBusinessIds: ['warehouse'],
    ownedCarrierBusinessIds: ['delivery_company', 'trucking_company', 'global_logistics_network'],
    forwarderBusinessIds: ['freight_forwarder'],
    customerBusinessIds: ['convenience_store', 'supermarket', 'restaurant', 'cloud_kitchen', 'fast_food_chain', 'hotel_restaurant'],
    inputs: [{ productId: 'food_ingredients', qtyPerOutputUnit: 0.02 }],
    yieldFactor: 0.95,
    baseWarehouseCapacity: 500,
    baseChannelCapacity: 250,
    unitProcessingCost: 4.5,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'ADR-003 stage 3a: packaged value-added food manufactured from bulk ingredients.',
  },
  {
    productId: 'bakery_products',
    name: 'Bakery & Commissary Products',
    unit: 'tray',
    stage: 'distinct_finished_good',
    flowKind: 'physical_inventory',
    producerBusinessIds: ['bakery'],
    storageBusinessIds: ['warehouse'],
    ownedCarrierBusinessIds: ['delivery_company', 'trucking_company'],
    forwarderBusinessIds: [],
    customerBusinessIds: ['convenience_store', 'supermarket', 'restaurant', 'hotel_restaurant'],
    inputs: [{ productId: 'food_ingredients', qtyPerOutputUnit: 0.015 }],
    yieldFactor: 0.92,
    baseWarehouseCapacity: 220,
    baseChannelCapacity: 140,
    unitProcessingCost: 3.0,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'ADR-003 stage 3b: commissary bakery output remains distinct from packaged_food.',
  },
  {
    productId: LEGACY_FOOD_BUCKET_ID,
    name: 'Legacy v29 Food Staples Stock',
    unit: 'crates',
    stage: 'legacy_isolated',
    flowKind: 'physical_inventory',
    producerBusinessIds: [],
    storageBusinessIds: ['warehouse'],
    ownedCarrierBusinessIds: ['delivery_company', 'trucking_company', 'shipping_company', 'global_logistics_network'],
    forwarderBusinessIds: ['freight_forwarder'],
    customerBusinessIds: ['convenience_store', 'supermarket', 'restaurant', 'cloud_kitchen', 'fast_food_chain', 'hotel_restaurant'],
    inputs: [],
    yieldFactor: 1.0,
    baseWarehouseCapacity: 500,
    baseChannelCapacity: 250,
    unitProcessingCost: 0,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'Migrated v29 food_staples bucket. Isolated; never split or inferred into new stages.',
  },
  {
    productId: LEGACY_HEALTHCARE_BUCKET_ID,
    name: 'Legacy v29 Healthcare Pharma Stock',
    unit: 'batches',
    stage: 'legacy_isolated',
    flowKind: 'physical_inventory',
    producerBusinessIds: [],
    storageBusinessIds: ['warehouse'],
    ownedCarrierBusinessIds: ['airline', 'global_logistics_network'],
    forwarderBusinessIds: ['freight_forwarder'],
    customerBusinessIds: ['clinic', 'hospital'],
    inputs: [],
    yieldFactor: 1.0,
    baseWarehouseCapacity: 300,
    baseChannelCapacity: 150,
    unitProcessingCost: 0,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'Migrated v29 healthcare_pharma bucket. Isolated; never consumed by frontier_biomedical.',
  },
  {
    productId: 'frontier_biomedical',
    name: 'Frontier Biomedical R&D Pipeline',
    unit: 'program_milestone',
    stage: 'service_pipeline',
    flowKind: 'service_contract',
    producerBusinessIds: ['biotechnology', 'advanced_research_center'],
    storageBusinessIds: [],
    ownedCarrierBusinessIds: [],
    forwarderBusinessIds: [],
    customerBusinessIds: ['hospital', 'pharmaceutical_company'],
    inputs: [],
    yieldFactor: 1.0,
    baseWarehouseCapacity: 0,
    baseChannelCapacity: 0,
    unitProcessingCost: 0,
    evidenceClass: 'BALANCE_PARAMETER',
    notes: 'Service/milestone pipeline starting at zero. Never consumes legacy Healthcare stock.',
  },
];

export const CANONICAL_PRODUCT_STAGE_MAP: Readonly<Record<string, ProductStageDefinition>> =
  Object.fromEntries(CANONICAL_PRODUCT_STAGES.map((stage) => [stage.productId, stage]));

function sumUnitPower(state: GameState, businessIds: ReadonlyArray<string>): number {
  let score = 0;
  for (const id of businessIds) {
    const bs = state.businesses[id];
    if (bs && bs.owned > 0) {
      score +=
        bs.owned *
        (1 + (Math.max(1, bs.level) - 1) * 0.45) *
        (1 + (Math.max(1, bs.branches) - 1) * 0.35);
    }
  }
  return score;
}

/**
 * Classifies whether a business operates on physical goods, service contracts, or usage streams.
 */
export function classifyBusinessFlowKind(businessId: string): ProductFlowKind {
  const biz = BUSINESS_MAP[businessId];
  if (!biz) return 'physical_inventory';
  if (
    biz.sectorId === 'finance' ||
    biz.sectorId === 'professional' ||
    biz.sectorId === 'services' ||
    biz.sectorId === 'healthcare' ||
    biz.sectorId === 'frontier_biotech'
  ) {
    return 'service_contract';
  }
  if (biz.sectorId === 'tech' || biz.sectorId === 'education_media' || biz.sectorId === 'energy') {
    return 'usage_stream';
  }
  if (FORWARDER_BUSINESS_IDS.has(businessId)) {
    return 'service_contract';
  }
  return 'physical_inventory';
}

export function getFlowRolesForBusiness(businessId: string): ReadonlyArray<FlowRole> {
  if (FORWARDER_BUSINESS_IDS.has(businessId)) return ['FORWARDER'];
  if (OWNED_CARRIER_BUSINESS_IDS.has(businessId)) return ['CARRIER'];
  const roles = new Set<FlowRole>();
  for (const stage of CANONICAL_PRODUCT_STAGES) {
    if (stage.producerBusinessIds.includes(businessId)) {
      roles.add(stage.inputs.length > 0 ? 'PROCESSOR' : 'PRODUCER');
    }
    if (stage.storageBusinessIds.includes(businessId)) roles.add('STORAGE');
    if (stage.customerBusinessIds.includes(businessId)) roles.add('CUSTOMER');
  }
  if (roles.size > 0) return [...roles];
  const biz = BUSINESS_MAP[businessId];
  if (!biz) return [];
  if (biz.sectorId === 'finance') return ['FINANCIAL_INTERMEDIARY'];
  if (biz.sectorId === 'retail') return ['RETAILER'];
  if (biz.sectorId === 'tech') return ['PLATFORM', 'SERVICE_PROVIDER'];
  if (biz.sectorId === 'realestate') return ['STORAGE'];
  if (biz.sectorId === 'manufacturing' || biz.sectorId === 'energy') return ['PRODUCER'];
  return ['SERVICE_PROVIDER'];
}

/**
 * ADR-001: Calculates logistics throughput keeping owned physical carrier lift,
 * contracted third-party carrier lift, and forwarder coordination strictly separate.
 */
export function evaluateLogisticsCapacityBreakdown(
  state: GameState,
  chainOrProductId: string,
  ownedCarrierBusinessIds: ReadonlyArray<string>,
  forwarderBusinessIds: ReadonlyArray<string>,
  contractedCarrierCapacityPerSec = 0,
  options?: {
    perCarrierPowerRate?: number;
    perForwarderPowerRate?: number;
  }
): LogisticsCapacityBreakdown {
  const carrierRate = options?.perCarrierPowerRate ?? 4.5;
  const forwarderRate = options?.perForwarderPowerRate ?? 5.5;
  const safeContracted = Math.max(0, Number.isFinite(contractedCarrierCapacityPerSec) ? contractedCarrierCapacityPerSec : 0);

  // Strictly exclude forwarders from owned physical carrier lift even if passed in accidentally.
  const filteredOwnedCarriers = ownedCarrierBusinessIds.filter(
    (id) => OWNED_CARRIER_BUSINESS_IDS.has(id) && !FORWARDER_BUSINESS_IDS.has(id)
  );
  const ownedPower = sumUnitPower(state, filteredOwnedCarriers);
  const forwarderPower = sumUnitPower(state, forwarderBusinessIds.filter((id) => FORWARDER_BUSINESS_IDS.has(id)));

  const ownedCarrierCapacityPerSec = ownedPower * carrierRate;
  const forwarderCoordinationCapacityPerSec = forwarderPower * forwarderRate;
  const contractedDispatch = Math.min(safeContracted, forwarderCoordinationCapacityPerSec);
  const effectiveDispatchCapacityPerSec = ownedCarrierCapacityPerSec + contractedDispatch;

  return {
    chainOrProductId,
    ownedCarrierCapacityPerSec,
    contractedCarrierCapacityPerSec: safeContracted,
    forwarderCoordinationCapacityPerSec,
    effectiveDispatchCapacityPerSec,
    coordinationWithoutCarrierLift:
      forwarderCoordinationCapacityPerSec > 0 && ownedCarrierCapacityPerSec === 0 && safeContracted === 0,
  };
}

function findDuplicates(ids: ReadonlyArray<string>): string[] {
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) dups.push(id);
    seen.add(id);
  }
  return dups;
}

/**
 * Validates both canonical Phase 4 multi-stage recipes (must have zero errors)
 * and legacy v29 SUPPLY_CHAINS (surfaces known transition overlaps as warnings).
 */
export function validateSupplyChainMemberships(
  stages: ReadonlyArray<ProductStageDefinition> = CANONICAL_PRODUCT_STAGES,
  legacyChains: ReadonlyArray<SupplyChainDef> = SUPPLY_CHAINS
): MembershipValidationReport {
  const canonicalErrors: MembershipValidationIssue[] = [];
  const legacyOverlapWarnings: MembershipValidationIssue[] = [];
  const productOwnerMap = new Map<string, string>();

  for (const stage of stages) {
    const roleLists: Array<[string, ReadonlyArray<string>]> = [
      ['producer', stage.producerBusinessIds],
      ['storage', stage.storageBusinessIds],
      ['ownedCarrier', stage.ownedCarrierBusinessIds],
      ['forwarder', stage.forwarderBusinessIds],
      ['customer', stage.customerBusinessIds],
    ];

    for (const [roleName, ids] of roleLists) {
      for (const dup of findDuplicates(ids)) {
        canonicalErrors.push({
          scope: stage.productId,
          code: 'duplicate_in_role',
          businessId: dup,
          message: `Business ${dup} appears twice in ${roleName} role for ${stage.productId}`,
        });
      }
    }

    for (const carrierId of stage.ownedCarrierBusinessIds) {
      if (FORWARDER_BUSINESS_IDS.has(carrierId) || !OWNED_CARRIER_BUSINESS_IDS.has(carrierId)) {
        canonicalErrors.push({
          scope: stage.productId,
          code: 'non_carrier_physical_capacity',
          businessId: carrierId,
          message: `${carrierId} cannot contribute owned physical carrier capacity in ${stage.productId}`,
        });
      }
      if (stage.forwarderBusinessIds.includes(carrierId)) {
        canonicalErrors.push({
          scope: stage.productId,
          code: 'forwarder_counted_as_carrier',
          businessId: carrierId,
          message: `${carrierId} is listed as both carrier and forwarder in ${stage.productId}`,
        });
      }
    }

    // Physical products must have one canonical producer business across stages
    if (stage.flowKind === 'physical_inventory' && stage.stage !== 'legacy_isolated') {
      for (const prodBiz of stage.producerBusinessIds) {
        const flowKind = classifyBusinessFlowKind(prodBiz);
        if (flowKind === 'service_contract' || flowKind === 'usage_stream') {
          canonicalErrors.push({
            scope: stage.productId,
            code: 'service_as_physical_inventory',
            businessId: prodBiz,
            message: `${prodBiz} (${flowKind}) cannot be a physical inventory producer for ${stage.productId}`,
          });
        }
      }
      const prevOwner = productOwnerMap.get(stage.productId);
      if (prevOwner) {
        canonicalErrors.push({
          scope: stage.productId,
          code: 'duplicate_stage_producer',
          businessId: prevOwner,
          message: `Product ${stage.productId} defined more than once in canonical stages`,
        });
      }
      productOwnerMap.set(stage.productId, stage.producerBusinessIds.join(','));
    }

    // Frontier pipeline must never reference legacy Healthcare stock as an input
    if (stage.productId === 'frontier_biomedical') {
      for (const inp of stage.inputs) {
        if (inp.productId === LEGACY_HEALTHCARE_BUCKET_ID) {
          canonicalErrors.push({
            scope: stage.productId,
            code: 'legacy_frontier_mix',
            businessId: 'frontier_biomedical',
            message: 'frontier_biomedical must never consume legacy_healthcare_pharma_v29',
          });
        }
      }
    }

    // Ensure no business overlaps across storage, carrier, and customer inside the same stage
    const rolePairs: Array<[string, ReadonlyArray<string>, string, ReadonlyArray<string>]> = [
      ['storage', stage.storageBusinessIds, 'ownedCarrier', stage.ownedCarrierBusinessIds],
      ['storage', stage.storageBusinessIds, 'customer', stage.customerBusinessIds],
      ['ownedCarrier', stage.ownedCarrierBusinessIds, 'customer', stage.customerBusinessIds],
      ['producer', stage.producerBusinessIds, 'storage', stage.storageBusinessIds],
    ];
    for (const [rA, listA, rB, listB] of rolePairs) {
      for (const id of listA) {
        if (listB.includes(id)) {
          canonicalErrors.push({
            scope: stage.productId,
            code: 'role_overlap',
            businessId: id,
            message: `${id} overlaps between ${rA} and ${rB} in ${stage.productId}`,
          });
        }
      }
    }
  }

  // Audit legacy v29 SUPPLY_CHAINS as non-blocking warnings until Phase 5/9 cutover
  for (const chain of legacyChains) {
    for (const id of chain.logisticsBusinessIds) {
      if (FORWARDER_BUSINESS_IDS.has(id)) {
        legacyOverlapWarnings.push({
          scope: chain.id,
          code: 'forwarder_counted_as_carrier',
          businessId: id,
          message: `Legacy chain ${chain.id} still places freight_forwarder in logisticsBusinessIds`,
        });
      }
    }
    for (const id of chain.storageBusinessIds) {
      if (chain.retailBusinessIds.includes(id)) {
        legacyOverlapWarnings.push({
          scope: chain.id,
          code: 'role_overlap',
          businessId: id,
          message: `Legacy chain ${chain.id} places ${id} in both storageBusinessIds and retailBusinessIds`,
        });
      }
      if (chain.logisticsBusinessIds.includes(id)) {
        legacyOverlapWarnings.push({
          scope: chain.id,
          code: 'role_overlap',
          businessId: id,
          message: `Legacy chain ${chain.id} places ${id} in both storageBusinessIds and logisticsBusinessIds`,
        });
      }
    }
  }

  return {
    ok: canonicalErrors.length === 0,
    canonicalErrors,
    legacyOverlapWarnings,
  };
}

function transferPaidUnitsV30(available: BigNum, paidAvailable: BigNum, moved: BigNum): BigNum {
  if (!gt(available, ZERO) || !gt(paidAvailable, ZERO) || !gt(moved, ZERO)) return ZERO;
  if (gte(moved, available)) return min(paidAvailable, available);
  return min(paidAvailable, min(moved, mul(moved, div(paidAvailable, available))));
}

function proportionalBasisV30(totalCost: BigNum, moved: BigNum, available: BigNum): BigNum {
  if (!gt(totalCost, ZERO) || !gt(moved, ZERO) || !gt(available, ZERO)) return ZERO;
  if (gte(moved, available)) return totalCost;
  return mul(totalCost, div(moved, available));
}

function cloneBucket(b: ProductInventoryStateV30): ProductInventoryStateV30 {
  return {
    warehouseUnits: { m: b.warehouseUnits.m, e: b.warehouseUnits.e },
    channelUnits: { m: b.channelUnits.m, e: b.channelUnits.e },
    paidWarehouseUnits: { m: b.paidWarehouseUnits.m, e: b.paidWarehouseUnits.e },
    paidChannelUnits: { m: b.paidChannelUnits.m, e: b.paidChannelUnits.e },
    warehousePrepaidCostBasis: { m: b.warehousePrepaidCostBasis.m, e: b.warehousePrepaidCostBasis.e },
    warehouseUnpaidCostBasis: { m: b.warehouseUnpaidCostBasis.m, e: b.warehouseUnpaidCostBasis.e },
    channelPrepaidCostBasis: { m: b.channelPrepaidCostBasis.m, e: b.channelPrepaidCostBasis.e },
    channelUnpaidCostBasis: { m: b.channelUnpaidCostBasis.m, e: b.channelUnpaidCostBasis.e },
    cumulativeProduced: { m: b.cumulativeProduced.m, e: b.cumulativeProduced.e },
    cumulativeSold: { m: b.cumulativeSold.m, e: b.cumulativeSold.e },
    storageTier: b.storageTier,
  };
}

export interface ProductFlowStageStepMetrics {
  productId: string;
  producedUnits: BigNum;
  consumedInputUnits: Record<string, BigNum>;
  transferredCostBasis: BigNum;
  processingCostAdded: BigNum;
  yieldFactorApplied: number;
  bottleneck: 'none' | 'no_producer' | 'input_starved' | 'warehouse_full' | 'non_physical_pipeline';
}

export interface MultiStageFoodStepResult {
  nextFlowState: SupplyFlowStateV30;
  stageMetrics: Record<string, ProductFlowStageStepMetrics>;
  legacyFoodUntouched: boolean;
  legacyHealthcareUntouched: boolean;
  frontierRemainsZeroInventory: boolean;
}

/**
 * Pure deterministic multi-stage food stepper on SupplyFlowStateV30.
 * Order: raw_agri_commodities -> food_ingredients -> (packaged_food, bakery_products).
 * - Never writes to or splits legacy_packaged_food_v29.
 * - Never touches legacy_healthcare_pharma_v29.
 * - Preserves paid/unpaid cost basis proportionally with zero negative stock.
 * - Allocates scarce intermediate food_ingredients proportionally across packaged_food and bakery_products.
 */
export function stepMultiStageFoodFlowV30(
  state: GameState,
  flowState: SupplyFlowStateV30,
  dt: number,
  options?: { baseProductionPowerRate?: number }
): MultiStageFoodStepResult {
  const safeDt = Math.max(0, Math.min(dt, 60));
  const rateScale = options?.baseProductionPowerRate ?? 2.0;

  const products: Record<string, ProductInventoryStateV30> = {};
  for (const [k, v] of Object.entries(flowState.products)) {
    products[k] = cloneBucket(v);
  }
  const legacyFoodBefore = products[LEGACY_FOOD_BUCKET_ID]
    ? toNumberClamped(products[LEGACY_FOOD_BUCKET_ID].warehouseUnits)
    : 0;
  const legacyHealthBefore = products[LEGACY_HEALTHCARE_BUCKET_ID]
    ? toNumberClamped(products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits)
    : 0;

  const stageMetrics: Record<string, ProductFlowStageStepMetrics> = {};

  // 1. Stage 1: raw_agri_commodities (agri_plantation)
  const rawDef = CANONICAL_PRODUCT_STAGE_MAP.raw_agri_commodities;
  const rawBucket = products.raw_agri_commodities;
  if (rawDef && rawBucket) {
    const rawPower = sumUnitPower(state, rawDef.producerBusinessIds);
    const whCap = fromNumber(rawDef.baseWarehouseCapacity + rawBucket.storageTier * 300);
    const whFree = subFloorZero(whCap, rawBucket.warehouseUnits);
    const desired = fromNumber(rawPower * rateScale * safeDt);
    const produced = rawPower > 0 ? min(desired, whFree) : ZERO;
    const procCost = mulScalar(produced, rawDef.unitProcessingCost);
    rawBucket.warehouseUnits = add(rawBucket.warehouseUnits, produced);
    rawBucket.warehouseUnpaidCostBasis = add(rawBucket.warehouseUnpaidCostBasis, procCost);
    rawBucket.cumulativeProduced = add(rawBucket.cumulativeProduced, produced);
    stageMetrics.raw_agri_commodities = {
      productId: 'raw_agri_commodities',
      producedUnits: produced,
      consumedInputUnits: {},
      transferredCostBasis: ZERO,
      processingCostAdded: procCost,
      yieldFactorApplied: rawDef.yieldFactor,
      bottleneck: rawPower <= 0 ? 'no_producer' : !gt(whFree, ZERO) ? 'warehouse_full' : 'none',
    };
  }

  // 2. Stage 2: food_ingredients (food_factory consumes raw_agri_commodities)
  const ingDef = CANONICAL_PRODUCT_STAGE_MAP.food_ingredients;
  const ingBucket = products.food_ingredients;
  if (ingDef && ingBucket && rawBucket) {
    const ingPower = sumUnitPower(state, ingDef.producerBusinessIds);
    const inputRule = ingDef.inputs[0];
    const whCap = fromNumber(ingDef.baseWarehouseCapacity + ingBucket.storageTier * 250);
    const whFree = subFloorZero(whCap, ingBucket.warehouseUnits);
    const maxOutputByCapacity = ingPower > 0 ? min(fromNumber(ingPower * rateScale * safeDt), whFree) : ZERO;
    const maxOutputByInput = div(rawBucket.warehouseUnits, fromNumber(inputRule.qtyPerOutputUnit));
    const produced = min(maxOutputByCapacity, maxOutputByInput);
    const rawConsumed = min(rawBucket.warehouseUnits, mulScalar(produced, inputRule.qtyPerOutputUnit));

    const movedPaid = transferPaidUnitsV30(rawBucket.warehouseUnits, rawBucket.paidWarehouseUnits, rawConsumed);
    const movedUnpaid = subFloorZero(rawConsumed, movedPaid);
    const rawUnpaidUnits = subFloorZero(rawBucket.warehouseUnits, rawBucket.paidWarehouseUnits);
    const movedPrepaidCost = proportionalBasisV30(rawBucket.warehousePrepaidCostBasis, movedPaid, rawBucket.paidWarehouseUnits);
    const movedUnpaidCost = proportionalBasisV30(rawBucket.warehouseUnpaidCostBasis, movedUnpaid, rawUnpaidUnits);
    const totalInputCost = add(movedPrepaidCost, movedUnpaidCost);

    rawBucket.warehouseUnits = subFloorZero(rawBucket.warehouseUnits, rawConsumed);
    rawBucket.paidWarehouseUnits = subFloorZero(rawBucket.paidWarehouseUnits, movedPaid);
    rawBucket.warehousePrepaidCostBasis = subFloorZero(rawBucket.warehousePrepaidCostBasis, movedPrepaidCost);
    rawBucket.warehouseUnpaidCostBasis = subFloorZero(rawBucket.warehouseUnpaidCostBasis, movedUnpaidCost);

    const procCost = mulScalar(produced, ingDef.unitProcessingCost);
    ingBucket.warehouseUnits = add(ingBucket.warehouseUnits, produced);
    ingBucket.warehouseUnpaidCostBasis = add(ingBucket.warehouseUnpaidCostBasis, add(totalInputCost, procCost));
    ingBucket.cumulativeProduced = add(ingBucket.cumulativeProduced, produced);

    stageMetrics.food_ingredients = {
      productId: 'food_ingredients',
      producedUnits: produced,
      consumedInputUnits: { raw_agri_commodities: rawConsumed },
      transferredCostBasis: totalInputCost,
      processingCostAdded: procCost,
      yieldFactorApplied: ingDef.yieldFactor,
      bottleneck:
        ingPower <= 0
          ? 'no_producer'
          : !gt(whFree, ZERO)
            ? 'warehouse_full'
            : gt(maxOutputByCapacity, maxOutputByInput)
              ? 'input_starved'
              : 'none',
    };
  }

  // 3. Stage 3: packaged_food & bakery_products compete fairly for food_ingredients
  const finishedIds = ['packaged_food', 'bakery_products'] as const;
  if (ingBucket) {
    const requests = finishedIds.map((pid) => {
      const def = CANONICAL_PRODUCT_STAGE_MAP[pid];
      const bucket = products[pid];
      const power = def ? sumUnitPower(state, def.producerBusinessIds) : 0;
      const whCap = def && bucket ? fromNumber(def.baseWarehouseCapacity + bucket.storageTier * 200) : ZERO;
      const whFree = bucket ? subFloorZero(whCap, bucket.warehouseUnits) : ZERO;
      const desiredOut = def && power > 0 ? min(fromNumber(power * rateScale * safeDt * 12), whFree) : ZERO;
      const qtyRatio = def?.inputs[0]?.qtyPerOutputUnit ?? 0;
      const desiredIng = mulScalar(desiredOut, qtyRatio);
      return { pid, def, bucket, power, whFree, desiredOut, qtyRatio, desiredIng };
    });

    const totalDesiredIng = requests.reduce((sum, r) => add(sum, r.desiredIng), ZERO);
    const availableIng = ingBucket.warehouseUnits;
    const allocationRatio =
      gt(totalDesiredIng, ZERO) && gt(totalDesiredIng, availableIng)
        ? Math.max(0, Math.min(1, toNumberClamped(div(availableIng, totalDesiredIng))))
        : 1;

    // Capture per-unit cost snapshot before subtracting sequentially so both stages receive identical basis
    const snapshotIngUnits = { m: ingBucket.warehouseUnits.m, e: ingBucket.warehouseUnits.e };
    const snapshotIngPaid = { m: ingBucket.paidWarehouseUnits.m, e: ingBucket.paidWarehouseUnits.e };
    const snapshotIngPrepaidCost = { m: ingBucket.warehousePrepaidCostBasis.m, e: ingBucket.warehousePrepaidCostBasis.e };
    const snapshotIngUnpaidCost = { m: ingBucket.warehouseUnpaidCostBasis.m, e: ingBucket.warehouseUnpaidCostBasis.e };
    const snapshotIngUnpaidUnits = subFloorZero(snapshotIngUnits, snapshotIngPaid);

    let totalConsumedPaid = ZERO;
    let totalConsumedPrepaidCost = ZERO;
    let totalConsumedUnpaidCost = ZERO;
    let totalConsumedIng = ZERO;

    for (const r of requests) {
      if (!r.def || !r.bucket) continue;
      const produced = mulScalar(r.desiredOut, allocationRatio);
      const consumedIng = min(
        subFloorZero(availableIng, totalConsumedIng),
        mulScalar(produced, r.qtyRatio)
      );

      const movedPaid = transferPaidUnitsV30(snapshotIngUnits, snapshotIngPaid, consumedIng);
      const movedUnpaid = subFloorZero(consumedIng, movedPaid);
      const movedPrepaidCost = proportionalBasisV30(snapshotIngPrepaidCost, movedPaid, snapshotIngPaid);
      const movedUnpaidCost = proportionalBasisV30(snapshotIngUnpaidCost, movedUnpaid, snapshotIngUnpaidUnits);
      const totalInputCost = add(movedPrepaidCost, movedUnpaidCost);

      totalConsumedIng = add(totalConsumedIng, consumedIng);
      totalConsumedPaid = add(totalConsumedPaid, movedPaid);
      totalConsumedPrepaidCost = add(totalConsumedPrepaidCost, movedPrepaidCost);
      totalConsumedUnpaidCost = add(totalConsumedUnpaidCost, movedUnpaidCost);

      const procCost = mulScalar(produced, r.def.unitProcessingCost);
      r.bucket.warehouseUnits = add(r.bucket.warehouseUnits, produced);
      r.bucket.warehouseUnpaidCostBasis = add(r.bucket.warehouseUnpaidCostBasis, add(totalInputCost, procCost));
      r.bucket.cumulativeProduced = add(r.bucket.cumulativeProduced, produced);

      stageMetrics[r.pid] = {
        productId: r.pid,
        producedUnits: produced,
        consumedInputUnits: { food_ingredients: consumedIng },
        transferredCostBasis: totalInputCost,
        processingCostAdded: procCost,
        yieldFactorApplied: r.def.yieldFactor,
        bottleneck:
          r.power <= 0
            ? 'no_producer'
            : !gt(r.whFree, ZERO)
              ? 'warehouse_full'
              : allocationRatio < 1
                ? 'input_starved'
                : 'none',
      };
    }

    ingBucket.warehouseUnits = subFloorZero(ingBucket.warehouseUnits, totalConsumedIng);
    ingBucket.paidWarehouseUnits = subFloorZero(ingBucket.paidWarehouseUnits, totalConsumedPaid);
    ingBucket.warehousePrepaidCostBasis = subFloorZero(ingBucket.warehousePrepaidCostBasis, totalConsumedPrepaidCost);
    ingBucket.warehouseUnpaidCostBasis = subFloorZero(ingBucket.warehouseUnpaidCostBasis, totalConsumedUnpaidCost);
  }

  // 4. Frontier biomedical remains a non-physical service pipeline (zero warehouse stock)
  if (products.frontier_biomedical) {
    stageMetrics.frontier_biomedical = {
      productId: 'frontier_biomedical',
      producedUnits: ZERO,
      consumedInputUnits: {},
      transferredCostBasis: ZERO,
      processingCostAdded: ZERO,
      yieldFactorApplied: 1.0,
      bottleneck: 'non_physical_pipeline',
    };
  }

  const legacyFoodAfter = products[LEGACY_FOOD_BUCKET_ID]
    ? toNumberClamped(products[LEGACY_FOOD_BUCKET_ID].warehouseUnits)
    : 0;
  const legacyHealthAfter = products[LEGACY_HEALTHCARE_BUCKET_ID]
    ? toNumberClamped(products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits)
    : 0;
  const frontierWhAfter = products.frontier_biomedical
    ? toNumberClamped(products.frontier_biomedical.warehouseUnits)
    : 0;

  return {
    nextFlowState: {
      ...flowState,
      products,
    },
    stageMetrics,
    legacyFoodUntouched: Math.abs(legacyFoodAfter - legacyFoodBefore) < 1e-9,
    legacyHealthcareUntouched: Math.abs(legacyHealthAfter - legacyHealthBefore) < 1e-9,
    frontierRemainsZeroInventory: frontierWhAfter === 0,
  };
}
