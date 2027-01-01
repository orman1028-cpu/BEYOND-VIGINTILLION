/**
 * BEYOND VIGINTILLION — UNIVERSAL INVENTORY & RESOURCE MANAGEMENT TYPES
 *
 * Enforces strict separation between:
 *   1. Physical Inventory Ledger (quantities, lots, locations, ownership, transit, conservation)
 *   2. Financial Accounting Ledger (corporateRegistry / personalFinance, whole-USD)
 *   3. Fixed Assets Register (depreciable long-lived equipment, separated from inventory stock)
 */

export type UnitDimension = 'MASS' | 'VOLUME' | 'COUNT' | 'ENERGY';

export type UnitOfMeasure =
  | 'g'
  | 'kg'
  | 'tonne'
  | 'ml'
  | 'l'
  | 'm3'
  | 'unit'
  | 'crate'
  | 'case'
  | 'tray'
  | 'batch'
  | 'module'
  | 'pallet'
  | 'kwh'
  | 'mwh';

export type InventoryAssetClass =
  | 'RAW_MATERIAL'
  | 'WORK_IN_PROGRESS'
  | 'FINISHED_GOOD'
  | 'CONSUMABLE'
  | 'FIXED_ASSET';

export type InventoryOwnerType =
  | 'PLAYER'
  | 'CORPORATE_ENTITY'
  | 'HOUSEHOLD'
  | 'NPC'
  | 'RETAILER'
  | 'FACTORY'
  | 'RESTAURANT'
  | 'DISTRIBUTOR'
  | 'CONSTRUCTION'
  | 'GOVERNMENT'
  | 'IN_TRANSIT';

export type StorageLocationType =
  | 'PERSONAL_LOCKER'
  | 'HOUSEHOLD_PANTRY'
  | 'WAREHOUSE'
  | 'FACTORY_FLOOR'
  | 'RETAIL_SHELF'
  | 'RESTAURANT_KITCHEN'
  | 'DISTRIBUTION_HUB'
  | 'CONSTRUCTION_SITE'
  | 'GOVERNMENT_DEPOT'
  | 'RESEARCH_VAULT'
  | 'IN_TRANSIT_CARRIER';

export type LotConditionGrade = 'OPTIMAL' | 'GOOD' | 'DEGRADED' | 'DAMAGED' | 'EXPIRED';

export type InventoryOriginType =
  | 'GENESIS_RESERVE'
  | 'PROCUREMENT'
  | 'HARVEST_EXTRACTION'
  | 'PRODUCTION_OUTPUT'
  | 'INBOUND_TRANSFER'
  | 'GOVERNMENT_ALLOCATION'
  | 'MIGRATION_SYNC';

export type InventoryMovementType =
  | 'RECEIPT'
  | 'TRANSFER'
  | 'RESERVE'
  | 'RELEASE'
  | 'RESERVATION_COMMIT'
  | 'TRANSIT_DISPATCH'
  | 'TRANSIT_RECEIVE'
  | 'TRANSIT_LOSS'
  | 'PRODUCTION_CONSUME'
  | 'PRODUCTION_OUTPUT'
  | 'CONSUMPTION'
  | 'SPOILAGE'
  | 'DAMAGE'
  | 'FIXED_ASSET_CAPITALIZE'
  | 'FIXED_ASSET_DEPRECIATE';

export interface UnitDefinition {
  unit: UnitOfMeasure;
  label: string;
  dimension: UnitDimension;
  /** Exact multiplier to convert 1 of this unit into canonical dimension base (g, ml, unit, or kwh). */
  toDimensionBaseFactor: number;
}

export interface UniversalItemDefinition {
  itemId: string;
  sku: string;
  name: string;
  assetClass: InventoryAssetClass;
  baseUnit: UnitOfMeasure;
  dimension: UnitDimension;
  /** Mass in kg per 1 baseUnit (for logistics weight budgeting). */
  unitWeightKg: number;
  /** Standard storage capacity slots consumed per 1 baseUnit. */
  unitStorageSlots: number;
  perishable: boolean;
  /** Shelf life in milliseconds under ambient storage, or null if non-perishable. */
  defaultShelfLifeMs: number | null;
  /** Indicative whole-USD unit cost reference (USD 1.00 = 1 whole unit). */
  referenceUnitCostUsd: number;
  sectorOrigin: string;
  tags: readonly string[];
}

export interface StorageLocation {
  locationId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  label: string;
  locationType: StorageLocationType;
  capacitySlots: number;
  coldStorage: boolean;
  securityLevel: number;
  active: boolean;
  createdAt: number;
}

export interface InventoryLot {
  lotId: string;
  itemId: string;
  locationId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  assetClass: InventoryAssetClass;
  batchCode: string;
  /** Physical quantity stored in item's baseUnit (always >= 0). */
  quantity: number;
  /** Subset of `quantity` locked by active StockReservations (0 <= reservedQuantity <= quantity). */
  reservedQuantity: number;
  /** Whole-USD cost basis per unit (integer USD). */
  unitCostUsd: number;
  /** Quality rating 0..100. */
  qualityScore: number;
  condition: LotConditionGrade;
  originType: InventoryOriginType;
  originReference: string;
  manufacturedAt: number;
  expiresAt: number | null;
  quarantined: boolean;
  lastInspectedAt: number;
  correlationId: string;
}

export interface StockReservation {
  reservationId: string;
  lotId: string;
  itemId: string;
  locationId: string;
  ownerId: string;
  reservedForRef: string;
  purpose: string;
  quantity: number;
  status: 'ACTIVE' | 'COMMITTED' | 'RELEASED';
  createdAt: number;
  updatedAt: number;
  expiresAt: number | null;
  correlationId: string;
}

export interface InTransitShipment {
  shipmentId: string;
  correlationId: string;
  idempotencyKey: string;
  itemId: string;
  sourceLocationId: string;
  sourceOwnerId: string;
  destinationLocationId: string;
  destinationOwnerId: string;
  carrierLocationId: string;
  carrierOwnerId: string;
  transitLotId: string;
  quantityDispatched: number;
  quantityReceived: number;
  quantityLostOrDamaged: number;
  unitCostUsd: number;
  dispatchedAt: number;
  etaAt: number;
  deliveredAt: number | null;
  status: 'IN_TRANSIT' | 'DELIVERED' | 'PARTIAL_LOSS' | 'CANCELLED';
  notes?: string;
}

export interface ReplenishmentPolicy {
  policyId: string;
  locationId: string;
  ownerId: string;
  itemId: string;
  minThreshold: number;
  targetParLevel: number;
  reorderQuantity: number;
  preferredSupplierLocationId?: string;
  autoReorderEnabled: boolean;
  lastTriggeredAt?: number;
}

export interface ReplenishmentAlert {
  policyId: string;
  locationId: string;
  ownerId: string;
  itemId: string;
  availableQuantity: number;
  minThreshold: number;
  recommendedOrderQuantity: number;
  preferredSupplierLocationId?: string;
}

export interface FixedAssetRecord {
  assetId: string;
  itemId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  locationId: string;
  serialNumber: string;
  /** Whole-USD original acquisition cost. */
  acquisitionCostUsd: number;
  /** Whole-USD cumulative depreciation recorded. */
  accumulatedDepreciationUsd: number;
  /** Whole-USD carrying value = acquisitionCostUsd - accumulatedDepreciationUsd. */
  netBookValueUsd: number;
  conditionScore: number;
  operationalStatus: 'ACTIVE' | 'MAINTENANCE' | 'DECOMMISSIONED';
  acquiredAt: number;
  usefulLifeDays: number;
  lastDepreciatedDay: number;
  correlationId: string;
}

export interface InventoryLedgerEntry {
  entryId: string;
  sequence: number;
  timestamp: number;
  movementType: InventoryMovementType;
  itemId: string;
  assetClass: InventoryAssetClass;
  lotId: string;
  fromLocationId: string | null;
  toLocationId: string | null;
  fromOwnerId: string | null;
  toOwnerId: string | null;
  quantity: number;
  unit: UnitOfMeasure;
  fromLocationAfterQty: number;
  toLocationAfterQty: number;
  /** Whole-USD valuation impact of this physical movement (USD 1.00 = 1). */
  valuationUsd: number;
  correlationId: string;
  idempotencyKey: string;
  causalOrigin: string;
  actorId: string;
  notes?: string;
}

export interface InventoryAuditEntry {
  auditId: string;
  timestamp: number;
  action: string;
  actorId: string;
  ok: boolean;
  code: string;
  message: string;
  correlationId: string;
  idempotencyKey: string;
  itemId?: string;
  locationId?: string;
  quantity?: number;
}

export interface ProductionRecipeInput {
  itemId: string;
  quantityPerOutputUnit: number;
  unit?: UnitOfMeasure;
}

export interface ProductionTransformRequest {
  idempotencyKey: string;
  correlationId: string;
  actorId: string;
  facilityLocationId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  outputItemId: string;
  outputQuantity: number;
  inputs: ProductionRecipeInput[];
  processingCostUsd: number;
  timestamp: number;
  causalOrigin?: string;
}

export interface InventoryValuationSummary {
  totalOnHandUnits: number;
  totalReservedUnits: number;
  totalAvailableUnits: number;
  totalQuarantinedUnits: number;
  totalInventoryValueUsd: number;
  totalFixedAssetNetBookValueUsd: number;
  byAssetClass: Record<InventoryAssetClass, { units: number; valueUsd: number }>;
  byOwnerType: Partial<Record<InventoryOwnerType, { units: number; valueUsd: number }>>;
}

export interface UniversalInventoryState {
  version: 1;
  catalogueVersion: string;
  nextSequence: number;
  locations: Record<string, StorageLocation>;
  lots: Record<string, InventoryLot>;
  reservations: Record<string, StockReservation>;
  shipments: Record<string, InTransitShipment>;
  replenishmentPolicies: Record<string, ReplenishmentPolicy>;
  fixedAssets: Record<string, FixedAssetRecord>;
  ledger: InventoryLedgerEntry[];
  auditTrail: InventoryAuditEntry[];
  processedIdempotencyKeys: Record<string, string>;
  totalCumulativeReceivedUnits: number;
  totalCumulativeConsumedUnits: number;
  totalCumulativeSpoiledUnits: number;
  lastEvaluatedAt: number;
  lastDepreciatedDay: number;
}
