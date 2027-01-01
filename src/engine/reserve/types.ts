/**
 * BEYOND RESERVE MANAGEMENT SYSTEM (BRMS) — TYPES & DOMAIN CONTRACTS
 *
 * Strictly separates:
 *   1. Reserve Purpose (Operational, Safety, Strategic, Emergency, Seasonal, Household, Energy, Specialized)
 *   2. Physical Stock Status (Available, Reserved, Allocated, In Transit, Quarantined, Damaged, Expired)
 *   3. Quality Condition (Grade, usability, contamination, shelf life, storage suitability)
 *   4. Ownership (Player, Household, Business, Supplier, Distributor, Government, Other)
 *   5. Financial Reserves (Operating, Emergency, Maintenance, Expansion, Debt Service, Contingency, Institutional Liquidity)
 *
 * Zero double-counting, zero arbitrary stock generation, zero monetary issuance.
 */

import type { InventoryOwnerType, LotConditionGrade, UnitOfMeasure } from '../inventory/types';

export type ReserveCategory =
  | 'OPERATIONAL'
  | 'SAFETY_STOCK'
  | 'STRATEGIC'
  | 'EMERGENCY'
  | 'SEASONAL'
  | 'HOUSEHOLD'
  | 'ENERGY'
  | 'SPECIALIZED';

export type SpecializedReserveTag =
  | 'SPARE_PARTS'
  | 'MAINTENANCE'
  | 'AGRICULTURAL_SEED'
  | 'WATER'
  | 'CRITICAL_MINERALS'
  | 'INFRASTRUCTURE_REPAIR'
  | (string & {});

export type FinancialReserveCategory =
  | 'OPERATING_CASH'
  | 'EMERGENCY_CASH'
  | 'MAINTENANCE'
  | 'EXPANSION'
  | 'DEBT_SERVICE'
  | 'CONTINGENCY'
  | 'INSTITUTIONAL_LIQUIDITY';

export type FinancialFundingScope = 'CORPORATE' | 'PERSONAL' | 'PUBLIC_TREASURY';

export type ReserveAuthorizationLevel =
  | 'PLAYER'
  | 'HOUSEHOLD_HEAD'
  | 'OPERATIONS_MANAGER'
  | 'EXECUTIVE_AUTHORITY'
  | 'EMERGENCY_AUTHORITY'
  | 'GOVERNMENT_AUTHORITY';

export type QualifyingReleaseCondition =
  | 'ROUTINE_OPERATIONS'
  | 'STOCKOUT_BUFFER'
  | 'SUPPLIER_DISRUPTION'
  | 'DEMAND_SURGE'
  | 'SEASONAL_TRANSITION'
  | 'POWER_OUTAGE'
  | 'WATER_OUTAGE'
  | 'TRANSPORT_DISRUPTION'
  | 'MARKET_LIQUIDITY_CRISIS'
  | 'DISASTER_EMERGENCY'
  | 'NATIONAL_STRATEGIC_DIRECTIVE';

export type ReserveRecordStatus =
  | 'ACTIVE'
  | 'LOW_COVERAGE'
  | 'PARTIALLY_RELEASED'
  | 'DEPLETED'
  | 'LOCKED'
  | 'SUSPENDED';

export type ReserveOriginSource =
  | 'PURCHASE'
  | 'PRODUCTION'
  | 'AGRICULTURAL_HARVEST'
  | 'AUTHORIZED_TRANSFER'
  | 'EXISTING_STOCK_RECLASSIFICATION'
  | 'GOVERNMENT_ALLOCATION';

export type ReplenishmentUrgency = 'NONE' | 'ROUTINE' | 'ELEVATED' | 'CRITICAL';

export type ReplenishmentOrderStatus =
  | 'PROPOSED'
  | 'AUTHORIZED'
  | 'IN_TRANSIT'
  | 'RECEIVED_VERIFIED'
  | 'CANCELLED';

export type ReserveAiAgentRole =
  | 'RESERVE_INTELLIGENCE'
  | 'PROCUREMENT'
  | 'WAREHOUSE'
  | 'LOGISTICS'
  | 'GOVERNMENT_RESERVE'
  | 'FINANCIAL_RESERVE';

export interface ReserveStorageConstraints {
  requiresColdStorage: boolean;
  minSecurityLevel: number;
  maxLocationCapacitySharePct: number;
}

export interface ReserveQualityRequirements {
  minQualityScore: number;
  minCondition: LotConditionGrade;
  minRemainingShelfLifeDays: number;
}

export interface ReservePolicy {
  policyId: string;
  policyVersion: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  responsibleEntityId: string;
  category: ReserveCategory;
  specializedTag?: SpecializedReserveTag;
  label: string;
  locationId: string;
  eligibleItemIds: string[];
  unit: UnitOfMeasure;
  minimumLevel: number;
  targetLevel: number;
  maximumLevel: number;
  reorderThreshold: number;
  releaseThreshold: number;
  replenishmentTarget: number;
  averageDailyDemand: number;
  leadTimeDays: number;
  storageConstraints: ReserveStorageConstraints;
  qualityRequirements: ReserveQualityRequirements;
  authorizedReleaseConditions: QualifyingReleaseCondition[];
  requiredAuthority: ReserveAuthorizationLevel;
  reviewIntervalMs: number;
  autoReplenishAuthorized: boolean;
  active: boolean;
  lastReviewedAt: number;
}

export interface ReserveRecord {
  reserveId: string;
  policyId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  responsibleEntityId: string;
  itemId: string;
  category: ReserveCategory;
  specializedTag?: SpecializedReserveTag;
  locationId: string;
  /** Physical units locked for this reserve via Inventory StockReservation(s). */
  protectedQuantity: number;
  unit: UnitOfMeasure;
  lotIds: string[];
  reservationIds: string[];
  qualityScoreAvg: number;
  conditionSummary: LotConditionGrade;
  originSource: ReserveOriginSource;
  originReference: string;
  createdAt: number;
  updatedAt: number;
  policyVersion: string;
  authorizationLevel: ReserveAuthorizationLevel;
  status: ReserveRecordStatus;
  transactionRefs: string[];
  correlationId: string;
}

export interface ReserveReleaseRecord {
  releaseId: string;
  reserveId: string;
  itemId: string;
  category: ReserveCategory;
  reason: string;
  triggeringEvent: QualifyingReleaseCondition;
  requestedQuantity: number;
  approvedQuantity: number;
  actualReleasedQuantity: number;
  remainingProtectedQuantity: number;
  unit: UnitOfMeasure;
  requestingEntityId: string;
  authorizingAuthority: ReserveAuthorizationLevel;
  receivingEntityId: string;
  sourceLocationId: string;
  destinationLocationId: string;
  timestamp: number;
  correlationId: string;
  idempotencyKey: string;
  inventoryLedgerEntryIds: string[];
  financialTransactionRef?: string;
}

export interface ReserveReplenishmentOrder {
  orderId: string;
  policyId: string;
  reserveId?: string;
  itemId: string;
  destinationLocationId: string;
  sourceLocationId?: string;
  requestedQuantity: number;
  receivedQuantity: number;
  unit: UnitOfMeasure;
  estimatedCostUsd: number;
  urgency: ReplenishmentUrgency;
  acquisitionChannel: 'INTERNAL_TRANSFER' | 'PROCUREMENT' | 'PRODUCTION' | 'GOVERNMENT_DIRECTIVE';
  status: ReplenishmentOrderStatus;
  shipmentId?: string;
  createdAt: number;
  updatedAt: number;
  correlationId: string;
  idempotencyKey: string;
  ledgerRef?: string;
}

export interface FinancialReserveRecord {
  financialReserveId: string;
  ownerId: string;
  ownerType: InventoryOwnerType;
  responsibleEntityId: string;
  category: FinancialReserveCategory;
  fundingScope: FinancialFundingScope;
  accountCode: string;
  label: string;
  /** Whole USD (USD 1.00 = 1 whole unit), earmarked from existing legitimate funds. */
  allocatedUsd: number;
  targetUsd: number;
  minimumUsd: number;
  dailyObligationUsd: number;
  requiredAuthority: ReserveAuthorizationLevel;
  authorizedConditions: QualifyingReleaseCondition[];
  policyVersion: string;
  status: 'FUNDED' | 'BELOW_TARGET' | 'DEPLETED';
  createdAt: number;
  updatedAt: number;
  lastReconciledAt: number;
  transactionRefs: string[];
}

export interface FinancialReserveMovement {
  movementId: string;
  financialReserveId: string;
  category: FinancialReserveCategory;
  fundingScope: FinancialFundingScope;
  direction: 'ALLOCATE' | 'RELEASE';
  amountUsd: number;
  reason: string;
  triggeringEvent: QualifyingReleaseCondition;
  authorizingAuthority: ReserveAuthorizationLevel;
  timestamp: number;
  correlationId: string;
  idempotencyKey: string;
}

export interface EnergyReserveProfile {
  profileId: string;
  ownerId: string;
  locationId: string;
  label: string;
  batteryCapacityKwh: number;
  storedEnergyKwh: number;
  backupPowerKw: number;
  hourlyDemandKw: number;
  chargeEfficiencyPct: number;
  /** Linked physical fuel items stored in UniversalInventory (e.g. diesel_fuel). */
  linkedFuelItemId: string;
  linkedFuelQuantity: number;
  lastUpdatedAt: number;
}

export interface InventoryPositionBreakdown {
  itemId: string;
  locationId: string;
  unit: UnitOfMeasure;
  /** Total physical units currently on hand at this location (including reserved & quarantined). */
  physicalStock: number;
  /** On-hand units meeting quality/shelf-life/non-quarantined eligibility rules. */
  eligibleStock: number;
  /** Unrestricted eligible stock: Eligible Stock - Reserved/Protected Quantities. */
  availableStock: number;
  /** Protected reserve quantity earmarked by BRMS ReserveRecords. */
  protectedReserve: number;
  /** Other non-BRMS active inventory reservations. */
  otherReservedStock: number;
  /** Damaged, degraded-unusable, or quarantined physical stock. */
  quarantinedOrDamagedStock: number;
  /** Units currently in carrier transit destined for this location (never counted as received stock). */
  inTransitInboundStock: number;
  /** Open authorized replenishment pipeline orders awaiting physical delivery. */
  replenishmentPipelineUnits: number;
  /** Non-negative reserve deficit = max(0, targetLevel - protectedReserve). */
  reserveDeficit: number;
  /** Non-negative reserve surplus = max(0, protectedReserve - targetLevel). */
  reserveSurplus: number;
  /** Estimated days of coverage = availableOrProtected / averageDailyDemand. */
  coverageDays: number | null;
  reorderPoint: number;
}

export interface ReserveAiRecommendation {
  recommendationId: string;
  agentRole: ReserveAiAgentRole;
  severity: 'INFO' | 'ADVISORY' | 'HIGH' | 'CRITICAL';
  title: string;
  rationale: string;
  targetPolicyId?: string;
  targetReserveId?: string;
  suggestedActionId?:
    | 'brms_replenish_reserve'
    | 'brms_release_reserve'
    | 'brms_sync_energy_reserve'
    | 'brms_allocate_financial_reserve';
  suggestedPayload?: Record<string, unknown>;
  requiresExecutiveApproval: boolean;
  preAuthorized: boolean;
  createdAt: number;
}

export interface ReserveHistorySnapshot {
  snapshotId: string;
  timestamp: number;
  worldDay: number;
  correlationId: string;
  totalPhysicalReserveUnits: number;
  totalProtectedReserveValueUsd: number;
  totalFinancialReservesUsd: number;
  totalStoredEnergyKwh: number;
  reserveDeficitPolicies: number;
  conservationVerified: boolean;
  byCategoryUnits: Record<ReserveCategory, number>;
  byFinancialCategoryUsd: Record<FinancialReserveCategory, number>;
}

export interface ReserveAuditEntry {
  auditId: string;
  timestamp: number;
  action: string;
  actorId: string;
  authority: ReserveAuthorizationLevel;
  ok: boolean;
  code: string;
  message: string;
  correlationId: string;
  idempotencyKey: string;
  reserveId?: string;
  policyId?: string;
  quantity?: number;
  amountUsd?: number;
}

export interface ReserveManagementState {
  version: 1;
  nextSequence: number;
  policies: Record<string, ReservePolicy>;
  reserves: Record<string, ReserveRecord>;
  releases: ReserveReleaseRecord[];
  replenishmentOrders: Record<string, ReserveReplenishmentOrder>;
  financialReserves: Record<string, FinancialReserveRecord>;
  financialMovements: FinancialReserveMovement[];
  energyProfiles: Record<string, EnergyReserveProfile>;
  aiRecommendations: ReserveAiRecommendation[];
  historySnapshots: ReserveHistorySnapshot[];
  auditTrail: ReserveAuditEntry[];
  processedIdempotencyKeys: Record<string, string>;
  lastEvaluatedAt: number;
  lastSnapshotDay: number;
}
