/**
 * BEYOND RESERVE MANAGEMENT SYSTEM (BRMS) — RESERVE POLICY ENGINE
 *
 * Defines archetype-differentiated reserve policies across:
 *   - Households (food, drinking water, cooking fuel, meal kits)
 *   - Restaurants & Retailers (operational & safety stocks)
 *   - Manufacturing & Construction (industrial materials, spare parts, precast)
 *   - Energy Continuity (diesel fuel & backup power profiles)
 *   - Government & National Strategic Institutions (staples, medical kits, emergency rations, fuel)
 *
 * NOTE: Policies define governance targets ONLY — they never create free stock or free money.
 */

import { CANONICAL_LOCATIONS } from '../inventory/inventoryEngine';
import type { ReserveManagementState, ReservePolicy } from './types';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function createCanonicalReservePolicies(createdAt = 0): Record<string, ReservePolicy> {
  const policies: ReservePolicy[] = [
    {
      policyId: 'pol:household:staple_food',
      policyVersion: '1.0.0',
      ownerId: 'households:metro_collective',
      ownerType: 'HOUSEHOLD',
      responsibleEntityId: 'households:metro_collective',
      category: 'HOUSEHOLD',
      label: 'Household Essential Food Reserve',
      locationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
      eligibleItemIds: ['packaged_food', 'household_meal_kit'],
      unit: 'case',
      minimumLevel: 4,
      targetLevel: 12,
      maximumLevel: 40,
      reorderThreshold: 6,
      releaseThreshold: 2,
      replenishmentTarget: 12,
      averageDailyDemand: 1.5,
      leadTimeDays: 2,
      storageConstraints: {
        requiresColdStorage: false,
        minSecurityLevel: 50,
        maxLocationCapacitySharePct: 40,
      },
      qualityRequirements: {
        minQualityScore: 60,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 2,
      },
      authorizedReleaseConditions: ['ROUTINE_OPERATIONS', 'STOCKOUT_BUFFER', 'DISASTER_EMERGENCY'],
      requiredAuthority: 'HOUSEHOLD_HEAD',
      reviewIntervalMs: 12 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:household:water_and_fuel',
      policyVersion: '1.0.0',
      ownerId: 'households:metro_collective',
      ownerType: 'HOUSEHOLD',
      responsibleEntityId: 'households:metro_collective',
      category: 'HOUSEHOLD',
      specializedTag: 'WATER',
      label: 'Household Potable Water Reserve',
      locationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
      eligibleItemIds: ['potable_water_bulk'],
      unit: 'm3',
      minimumLevel: 2,
      targetLevel: 6,
      maximumLevel: 20,
      reorderThreshold: 3,
      releaseThreshold: 1,
      replenishmentTarget: 6,
      averageDailyDemand: 0.5,
      leadTimeDays: 1,
      storageConstraints: {
        requiresColdStorage: false,
        minSecurityLevel: 50,
        maxLocationCapacitySharePct: 25,
      },
      qualityRequirements: {
        minQualityScore: 80,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 0,
      },
      authorizedReleaseConditions: ['WATER_OUTAGE', 'DISASTER_EMERGENCY', 'STOCKOUT_BUFFER'],
      requiredAuthority: 'HOUSEHOLD_HEAD',
      reviewIntervalMs: 12 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:restaurant:operational_kitchen',
      policyVersion: '1.0.0',
      ownerId: 'corp:restaurant_ops',
      ownerType: 'RESTAURANT',
      responsibleEntityId: 'corp:restaurant_ops',
      category: 'OPERATIONAL',
      label: 'Restaurant Kitchen Daily Operational Buffer',
      locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
      eligibleItemIds: ['packaged_food', 'household_meal_kit'],
      unit: 'case',
      minimumLevel: 8,
      targetLevel: 20,
      maximumLevel: 60,
      reorderThreshold: 12,
      releaseThreshold: 4,
      replenishmentTarget: 20,
      averageDailyDemand: 4,
      leadTimeDays: 1,
      storageConstraints: {
        requiresColdStorage: true,
        minSecurityLevel: 60,
        maxLocationCapacitySharePct: 50,
      },
      qualityRequirements: {
        minQualityScore: 75,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 1,
      },
      authorizedReleaseConditions: ['ROUTINE_OPERATIONS', 'DEMAND_SURGE', 'SUPPLIER_DISRUPTION'],
      requiredAuthority: 'OPERATIONS_MANAGER',
      reviewIntervalMs: 6 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:retail:safety_stock',
      policyVersion: '1.0.0',
      ownerId: 'corp:retail_ops',
      ownerType: 'RETAILER',
      responsibleEntityId: 'corp:retail_ops',
      category: 'SAFETY_STOCK',
      label: 'Retail Storefront Safety Stock Buffer',
      locationId: CANONICAL_LOCATIONS.RETAILER_STOREFRONT,
      eligibleItemIds: ['packaged_food'],
      unit: 'case',
      minimumLevel: 15,
      targetLevel: 35,
      maximumLevel: 120,
      reorderThreshold: 20,
      releaseThreshold: 10,
      replenishmentTarget: 35,
      averageDailyDemand: 5,
      leadTimeDays: 2,
      storageConstraints: {
        requiresColdStorage: false,
        minSecurityLevel: 65,
        maxLocationCapacitySharePct: 45,
      },
      qualityRequirements: {
        minQualityScore: 70,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 3,
      },
      authorizedReleaseConditions: ['STOCKOUT_BUFFER', 'DEMAND_SURGE', 'SUPPLIER_DISRUPTION', 'TRANSPORT_DISRUPTION'],
      requiredAuthority: 'OPERATIONS_MANAGER',
      reviewIntervalMs: 6 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:factory:seasonal_agri',
      policyVersion: '1.0.0',
      ownerId: 'corp:manufacturing_ops',
      ownerType: 'FACTORY',
      responsibleEntityId: 'corp:manufacturing_ops',
      category: 'SEASONAL',
      label: 'Factory Seasonal Agricultural Input Reserve',
      locationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
      eligibleItemIds: ['raw_agri_commodities'],
      unit: 'tonne',
      minimumLevel: 5,
      targetLevel: 18,
      maximumLevel: 50,
      reorderThreshold: 8,
      releaseThreshold: 4,
      replenishmentTarget: 18,
      averageDailyDemand: 2,
      leadTimeDays: 3,
      storageConstraints: {
        requiresColdStorage: false,
        minSecurityLevel: 70,
        maxLocationCapacitySharePct: 35,
      },
      qualityRequirements: {
        minQualityScore: 65,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 5,
      },
      authorizedReleaseConditions: ['SEASONAL_TRANSITION', 'SUPPLIER_DISRUPTION', 'ROUTINE_OPERATIONS'],
      requiredAuthority: 'OPERATIONS_MANAGER',
      reviewIntervalMs: DAY_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:corp:energy_diesel',
      policyVersion: '1.0.0',
      ownerId: 'player-parent-entity',
      ownerType: 'CORPORATE_ENTITY',
      responsibleEntityId: 'player-parent-entity',
      category: 'ENERGY',
      label: 'Corporate Backup Generator Fuel Reserve',
      locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
      eligibleItemIds: ['diesel_fuel'],
      unit: 'l',
      minimumLevel: 500,
      targetLevel: 2_000,
      maximumLevel: 10_000,
      reorderThreshold: 800,
      releaseThreshold: 250,
      replenishmentTarget: 2_000,
      averageDailyDemand: 100,
      leadTimeDays: 2,
      storageConstraints: {
        requiresColdStorage: false,
        minSecurityLevel: 75,
        maxLocationCapacitySharePct: 25,
      },
      qualityRequirements: {
        minQualityScore: 70,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 0,
      },
      authorizedReleaseConditions: ['POWER_OUTAGE', 'DISASTER_EMERGENCY', 'TRANSPORT_DISRUPTION'],
      requiredAuthority: 'EXECUTIVE_AUTHORITY',
      reviewIntervalMs: 6 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:government:strategic_rations',
      policyVersion: '1.0.0',
      ownerId: 'gov:civil_reserves',
      ownerType: 'GOVERNMENT',
      responsibleEntityId: 'gov:civil_reserves',
      category: 'STRATEGIC',
      label: 'National Strategic Emergency Rations Reserve',
      locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
      eligibleItemIds: ['emergency_ration_pack', 'packaged_food'],
      unit: 'crate',
      minimumLevel: 50,
      targetLevel: 200,
      maximumLevel: 1_000,
      reorderThreshold: 80,
      releaseThreshold: 25,
      replenishmentTarget: 200,
      averageDailyDemand: 5,
      leadTimeDays: 5,
      storageConstraints: {
        requiresColdStorage: true,
        minSecurityLevel: 90,
        maxLocationCapacitySharePct: 50,
      },
      qualityRequirements: {
        minQualityScore: 80,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 30,
      },
      authorizedReleaseConditions: [
        'DISASTER_EMERGENCY',
        'NATIONAL_STRATEGIC_DIRECTIVE',
        'SUPPLIER_DISRUPTION',
      ],
      requiredAuthority: 'GOVERNMENT_AUTHORITY',
      reviewIntervalMs: DAY_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
    {
      policyId: 'pol:government:emergency_medical',
      policyVersion: '1.0.0',
      ownerId: 'gov:civil_reserves',
      ownerType: 'GOVERNMENT',
      responsibleEntityId: 'gov:civil_reserves',
      category: 'EMERGENCY',
      label: 'National Cold-Chain Clinical Medical Reserve',
      locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
      eligibleItemIds: ['medical_supplies'],
      unit: 'batch',
      minimumLevel: 10,
      targetLevel: 40,
      maximumLevel: 200,
      reorderThreshold: 15,
      releaseThreshold: 5,
      replenishmentTarget: 40,
      averageDailyDemand: 1,
      leadTimeDays: 4,
      storageConstraints: {
        requiresColdStorage: true,
        minSecurityLevel: 90,
        maxLocationCapacitySharePct: 25,
      },
      qualityRequirements: {
        minQualityScore: 85,
        minCondition: 'GOOD',
        minRemainingShelfLifeDays: 14,
      },
      authorizedReleaseConditions: ['DISASTER_EMERGENCY', 'NATIONAL_STRATEGIC_DIRECTIVE'],
      requiredAuthority: 'EMERGENCY_AUTHORITY',
      reviewIntervalMs: 12 * HOUR_MS,
      autoReplenishAuthorized: false,
      active: true,
      lastReviewedAt: createdAt,
    },
  ];

  return Object.fromEntries(policies.map((p) => [p.policyId, p]));
}

export function validateReservePolicyInput(policy: ReservePolicy): { ok: boolean; reason?: string } {
  if (!policy.policyId || !policy.ownerId || !policy.locationId) {
    return { ok: false, reason: 'Policy ID, owner ID, and location ID are required.' };
  }
  if (!Array.isArray(policy.eligibleItemIds) || policy.eligibleItemIds.length === 0) {
    return { ok: false, reason: 'At least one eligible item ID must be specified.' };
  }
  if (policy.minimumLevel < 0 || policy.targetLevel < policy.minimumLevel || policy.maximumLevel < policy.targetLevel) {
    return {
      ok: false,
      reason: 'Reserve bounds must satisfy 0 <= minimumLevel <= targetLevel <= maximumLevel.',
    };
  }
  if (policy.reviewIntervalMs < 60_000) {
    return { ok: false, reason: 'Minimum review interval must be at least 60,000ms to prevent loop oscillation.' };
  }
  return { ok: true };
}

export function upsertReservePolicy(
  brms: ReserveManagementState,
  policy: ReservePolicy
): { ok: boolean; brms: ReserveManagementState; message: string } {
  const valid = validateReservePolicyInput(policy);
  if (!valid.ok) {
    return { ok: false, brms, message: valid.reason ?? 'Invalid reserve policy.' };
  }
  return {
    ok: true,
    brms: {
      ...brms,
      policies: {
        ...brms.policies,
        [policy.policyId]: {
          ...policy,
          eligibleItemIds: [...policy.eligibleItemIds],
          authorizedReleaseConditions: [...policy.authorizedReleaseConditions],
        },
      },
    },
    message: `Saved reserve policy '${policy.label}' (${policy.category}).`,
  };
}
