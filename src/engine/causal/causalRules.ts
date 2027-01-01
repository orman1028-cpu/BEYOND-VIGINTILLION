/**
 * BEYOND VIGINTILLION — CAUSAL RULE REGISTRY & DETERMINISTIC CONSEQUENCE RULES
 *
 * Every causal rule declaratively defines:
 *   - triggers (event types or condition triggers)
 *   - preconditions
 *   - affected systems (CausalDomain[])
 *   - execution priority & timing (IMMEDIATE | DELAYED)
 *   - ruleVersion
 *   - deterministic consequence emitter with feedback-loop & cooldown guards
 */

import {
  CANONICAL_LOCATIONS,
  evaluateReplenishmentTriggers,
  getLocationStockSummary,
  transferInventoryStock,
} from '../inventory';
import {
  computeInventoryPositionBreakdown,
  evaluateAutonomousReserveIntelligence,
} from '../reserve';
import type { GameState } from '../types';
import type {
  CausalDomain,
  CausalDomainEvent,
  CausalRuleTiming,
  WorldInfrastructureContext,
} from './types';

export interface CausalRuleDefinition<TState = GameState> {
  ruleId: string;
  ruleVersion: string;
  label: string;
  domain: CausalDomain;
  triggers: readonly string[];
  affectedSystems: readonly CausalDomain[];
  executionPriority: number;
  timing: CausalRuleTiming;
  cooldownMs?: number;
  preconditions: (
    state: TState,
    event: CausalDomainEvent | null,
    context: WorldInfrastructureContext
  ) => boolean;
  consequences: (
    state: TState,
    event: CausalDomainEvent | null,
    context: WorldInfrastructureContext
  ) => {
    nextState?: TState;
    emittedEvents?: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
    notes?: string;
  };
}

export class CausalRuleRegistry<TState = GameState> {
  private readonly rules = new Map<string, CausalRuleDefinition<TState>>();

  public registerRule(rule: CausalRuleDefinition<TState>): void {
    this.rules.set(rule.ruleId, rule);
  }

  public hasRule(ruleId: string): boolean {
    return this.rules.has(ruleId);
  }

  public getRule(ruleId: string): CausalRuleDefinition<TState> | undefined {
    return this.rules.get(ruleId);
  }

  public getAllRules(): CausalRuleDefinition<TState>[] {
    return [...this.rules.values()].sort(
      (a, b) => b.executionPriority - a.executionPriority || a.ruleId.localeCompare(b.ruleId)
    );
  }

  public getMatchingRules(eventType: string): CausalRuleDefinition<TState>[] {
    return [...this.rules.values()]
      .filter((rule) => rule.triggers.includes(eventType) || rule.triggers.includes('*'))
      .sort((a, b) => b.executionPriority - a.executionPriority || a.ruleId.localeCompare(b.ruleId));
  }

  public clear(): void {
    this.rules.clear();
  }
}

export const BUILTIN_CAUSAL_RULES: readonly CausalRuleDefinition<GameState>[] = [
  {
    ruleId: 'rule.inventory.replenishment_low',
    ruleVersion: '1.0.0',
    label: 'Replenishment Policy Threshold Monitor',
    domain: 'supply_chain',
    triggers: ['WORLD_DAY_ADVANCED', 'INVENTORY_REPLENISHMENT_CHECK', 'PRODUCTION_BATCH_COMPLETED'],
    affectedSystems: ['supply_chain', 'business', 'world_simulation'],
    executionPriority: 90,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state) => {
      if (!state.universalInventory) return false;
      return evaluateReplenishmentTriggers(state.universalInventory).length > 0;
    },
    consequences: (state, event, context) => {
      const inv = state.universalInventory!;
      const alerts = evaluateReplenishmentTriggers(inv);
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-replenish-${ts}`;
      return {
        emittedEvents: alerts.slice(0, 5).map((alert) => ({
          idempotencyKey: `INVENTORY_REPLENISHMENT_DUE:${alert.policyId}:${ts}`,
          correlationId,
          parentEventId: event?.eventId,
          ruleId: 'rule.inventory.replenishment_low',
          ruleVersion: '1.0.0',
          sourceEntity: alert.locationId,
          eventType: 'INVENTORY_REPLENISHMENT_DUE',
          timestamp: ts,
          previousState: { available: alert.availableQuantity, threshold: alert.minThreshold },
          newState: {
            itemId: alert.itemId,
            recommendedOrderQuantity: alert.recommendedOrderQuantity,
            preferredSupplierLocationId: alert.preferredSupplierLocationId ?? null,
          },
          causalOrigin: 'rule.inventory.replenishment_low',
          affectedDependencies: ['inventory.universal_ledger', 'supply_chain.procurement_and_retail'],
          severity: alert.availableQuantity <= 0 ? 'HIGH' : 'MEDIUM',
          propagationPolicy: 'IMMEDIATE',
          recoveryCondition: `Procure or transfer ${alert.recommendedOrderQuantity} units of ${alert.itemId} to ${alert.locationId}.`,
        })),
        notes: `${alerts.length} replenishment threshold(s) below minimum par level.`,
      };
    },
  },
  {
    ruleId: 'rule.inventory.perishable_spoilage_risk',
    ruleVersion: '1.0.0',
    label: 'Perishable Quality Decay & Quarantine Escalation',
    domain: 'supply_chain',
    triggers: ['LOT_QUARANTINED', 'PERISHABLE_SPOILAGE_DETECTED', 'WORLD_DAY_ADVANCED'],
    affectedSystems: ['supply_chain', 'business', 'world_simulation'],
    executionPriority: 85,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state) => {
      const inv = state.universalInventory;
      if (!inv) return false;
      return Object.values(inv.lots).some(
        (lot) => lot.quantity > 0 && (lot.quarantined || lot.condition === 'DEGRADED' || lot.condition === 'EXPIRED')
      );
    },
    consequences: (state, event, context) => {
      const inv = state.universalInventory!;
      const impacted = Object.values(inv.lots).filter(
        (lot) => lot.quantity > 0 && (lot.quarantined || lot.condition === 'DEGRADED' || lot.condition === 'EXPIRED')
      );
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-spoilage-${ts}`;
      return {
        emittedEvents: [
          {
            idempotencyKey: `INVENTORY_SPOILAGE_ALERT:${impacted.length}:${ts}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.inventory.perishable_spoilage_risk',
            ruleVersion: '1.0.0',
            sourceEntity: impacted[0]?.locationId ?? CANONICAL_LOCATIONS.CORP_WAREHOUSE,
            eventType: 'INVENTORY_SPOILAGE_ALERT',
            timestamp: ts,
            previousState: {},
            newState: {
              impactedLotCount: impacted.length,
              quarantinedUnits: impacted.filter((l) => l.quarantined).reduce((s, l) => s + l.quantity, 0),
            },
            causalOrigin: 'rule.inventory.perishable_spoilage_risk',
            affectedDependencies: ['inventory.universal_ledger', 'household.consumption_and_welfare'],
            severity: impacted.some((l) => l.quarantined) ? 'HIGH' : 'MEDIUM',
            propagationPolicy: 'IMMEDIATE',
            recoveryCondition: 'Dispose quarantined lots and prioritize cold-chain stabilization.',
          },
        ],
        notes: `${impacted.length} perishable lot(s) degraded or quarantined.`,
      };
    },
  },
  {
    ruleId: 'rule.power.cold_chain_spoilage_acceleration',
    ruleVersion: '1.0.0',
    label: 'Grid Outage Cold-Chain Spoilage Pressure (Delayed)',
    domain: 'essential_services',
    triggers: ['POWER_OUTAGE'],
    affectedSystems: ['essential_services', 'supply_chain', 'business'],
    executionPriority: 95,
    timing: { mode: 'DELAYED', delayMs: 30_000 },
    cooldownMs: 30_000,
    preconditions: (state, _event, context) => {
      if (context.essentialServicesEnabled && context.electricityAvailable) {
        return false;
      }
      const inv = state.universalInventory;
      if (!inv) return true;
      return Object.values(inv.lots).some((lot) => lot.quantity > 0 && !lot.quarantined);
    },
    consequences: (state, event, context) => {
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-cold-chain-${ts}`;
      return {
        emittedEvents: [
          {
            idempotencyKey: `COLD_CHAIN_SPOILAGE_ALERT:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.power.cold_chain_spoilage_acceleration',
            ruleVersion: '1.0.0',
            sourceEntity: 'essential.electricity_grid',
            eventType: 'COLD_CHAIN_SPOILAGE_ALERT',
            timestamp: ts,
            previousState: { electricityAvailable: true },
            newState: { electricityAvailable: context.electricityAvailable, coldChainAtRisk: true },
            causalOrigin: 'rule.power.cold_chain_spoilage_acceleration',
            affectedDependencies: ['inventory.universal_ledger', 'essential.electricity_grid'],
            severity: 'HIGH',
            propagationPolicy: 'IMMEDIATE',
            recoveryCondition: 'Restore grid electricity to keep cold-chain storage operational.',
          },
        ],
        notes: 'Delayed cold-chain spoilage escalation fired due to sustained power interruption.',
      };
    },
  },
  {
    ruleId: 'rule.logistics.outage_delayed_stockout',
    ruleVersion: '1.0.0',
    label: 'Freight Disruption Retail Stockout Pressure (Delayed)',
    domain: 'supply_chain',
    triggers: ['TRANSPORT_DISRUPTION', 'LOGISTICS_DISRUPTION'],
    affectedSystems: ['supply_chain', 'world_simulation'],
    executionPriority: 88,
    timing: { mode: 'DELAYED', delayMs: 60_000 },
    cooldownMs: 60_000,
    preconditions: (_state, _event, context) => {
      if (!context.essentialServicesEnabled) return true;
      return !context.transportationAvailable || !context.logisticsAvailable;
    },
    consequences: (state, event, context) => {
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-freight-${ts}`;
      return {
        emittedEvents: [
          {
            idempotencyKey: `RETAIL_STOCKOUT_PRESSURE:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.logistics.outage_delayed_stockout',
            ruleVersion: '1.0.0',
            sourceEntity: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
            eventType: 'RETAIL_STOCKOUT_PRESSURE',
            timestamp: ts,
            previousState: { logisticsAvailable: true },
            newState: {
              transportationAvailable: context.transportationAvailable,
              logisticsAvailable: context.logisticsAvailable,
            },
            causalOrigin: 'rule.logistics.outage_delayed_stockout',
            affectedDependencies: [
              'supply_chain.procurement_and_retail',
              'inventory.universal_ledger',
              'household.consumption_and_welfare',
            ],
            severity: 'HIGH',
            propagationPolicy: 'IMMEDIATE',
            recoveryCondition: 'Restore transportation and freight logistics capacity.',
          },
        ],
        notes: 'Sustained freight interruption propagated delayed retail stockout pressure.',
      };
    },
  },
  {
    ruleId: 'rule.construction.material_shortage',
    ruleVersion: '1.0.0',
    label: 'Construction Site Critical Material Check',
    domain: 'business',
    triggers: ['CONSTRUCTION_PHASE_CHECK', 'INVENTORY_REPLENISHMENT_DUE'],
    affectedSystems: ['business', 'supply_chain'],
    executionPriority: 75,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state) => {
      const inv = state.universalInventory;
      if (!inv) return false;
      const hasConstructionPolicy = Object.values(inv.replenishmentPolicies).some(
        (p) => p.locationId === CANONICAL_LOCATIONS.CONSTRUCTION_SITE
      );
      if (!hasConstructionPolicy) return false;
      const steel = getLocationStockSummary(inv, CANONICAL_LOCATIONS.CONSTRUCTION_SITE, 'steel').available;
      const cement = getLocationStockSummary(inv, CANONICAL_LOCATIONS.CONSTRUCTION_SITE, 'cement_aggregate').available;
      return steel <= 0 || cement <= 0;
    },
    consequences: (state, event, context) => {
      const inv = state.universalInventory!;
      const steel = getLocationStockSummary(inv, CANONICAL_LOCATIONS.CONSTRUCTION_SITE, 'steel').available;
      const cement = getLocationStockSummary(inv, CANONICAL_LOCATIONS.CONSTRUCTION_SITE, 'cement_aggregate').available;
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-construct-${ts}`;
      return {
        emittedEvents: [
          {
            idempotencyKey: `CONSTRUCTION_SUPPLY_SHORTAGE:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.construction.material_shortage',
            ruleVersion: '1.0.0',
            sourceEntity: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
            eventType: 'CONSTRUCTION_SUPPLY_SHORTAGE',
            timestamp: ts,
            previousState: {},
            newState: { steelAvailable: steel, cementAvailable: cement },
            causalOrigin: 'rule.construction.material_shortage',
            affectedDependencies: ['construction.materials_and_sites', 'inventory.universal_ledger'],
            severity: 'HIGH',
            propagationPolicy: 'IMMEDIATE',
            recoveryCondition: 'Deliver structural steel and cement aggregate to construction site yard.',
          },
        ],
        notes: 'Construction site structural materials below minimum readiness.',
      };
    },
  },
  {
    ruleId: 'rule.household.staple_deficit_welfare',
    ruleVersion: '1.0.0',
    label: 'Household Staple Provision Deficit Detection',
    domain: 'world_simulation',
    triggers: ['RETAIL_STOCKOUT_PRESSURE', 'HOUSEHOLD_PROVISION_CHECK', 'WORLD_DAY_ADVANCED'],
    affectedSystems: ['world_simulation', 'essential_services', 'supply_chain'],
    executionPriority: 82,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state) => {
      const inv = state.universalInventory;
      if (!inv) return false;
      const hasHouseholdPolicy = Object.values(inv.replenishmentPolicies).some(
        (p) => p.locationId === CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY
      );
      if (!hasHouseholdPolicy) return false;
      const foodAvail = getLocationStockSummary(inv, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'packaged_food').available;
      const rationAvail = getLocationStockSummary(inv, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'emergency_ration_pack').available;
      return foodAvail + rationAvail <= 2;
    },
    consequences: (state, event, context) => {
      const inv = state.universalInventory!;
      const foodAvail = getLocationStockSummary(inv, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'packaged_food').available;
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-household-${ts}`;
      return {
        emittedEvents: [
          {
            idempotencyKey: `HOUSEHOLD_PROVISION_DEFICIT:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.household.staple_deficit_welfare',
            ruleVersion: '1.0.0',
            sourceEntity: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
            eventType: 'HOUSEHOLD_PROVISION_DEFICIT',
            timestamp: ts,
            previousState: {},
            newState: { packagedFoodAvailable: foodAvail },
            causalOrigin: 'rule.household.staple_deficit_welfare',
            affectedDependencies: ['household.consumption_and_welfare', 'government.strategic_reserves'],
            severity: 'CRITICAL',
            propagationPolicy: 'IMMEDIATE',
            recoveryCondition: 'Restock household retail channels or dispatch government emergency reserve.',
          },
        ],
        notes: 'Household staple provisions fell below critical welfare floor.',
      };
    },
  },
  {
    ruleId: 'rule.government.emergency_reserve_release',
    ruleVersion: '1.0.0',
    label: 'Government Strategic Reserve Relief Transfer',
    domain: 'essential_services',
    triggers: ['HOUSEHOLD_PROVISION_DEFICIT'],
    affectedSystems: ['essential_services', 'world_simulation', 'supply_chain'],
    executionPriority: 80,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state) => {
      const inv = state.universalInventory;
      if (!inv) return false;
      const rationAvail = getLocationStockSummary(
        inv,
        CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
        'emergency_ration_pack'
      ).available;
      const foodAvail = getLocationStockSummary(
        inv,
        CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
        'packaged_food'
      ).available;
      return rationAvail >= 1 || foodAvail >= 1;
    },
    consequences: (state, event, context) => {
      const inv = state.universalInventory!;
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-gov-relief-${ts}`;
      const rationAvail = getLocationStockSummary(
        inv,
        CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
        'emergency_ration_pack'
      ).available;
      const itemId = rationAvail >= 1 ? 'emergency_ration_pack' : 'packaged_food';
      const avail =
        itemId === 'emergency_ration_pack'
          ? rationAvail
          : getLocationStockSummary(inv, CANONICAL_LOCATIONS.GOVERNMENT_DEPOT, 'packaged_food').available;
      const transferQty = Math.min(20, Math.floor(avail));
      if (transferQty <= 0) {
        return { notes: 'Government depot had insufficient whole units to release.' };
      }

      const transferRes = transferInventoryStock(inv, {
        idempotencyKey: `gov-relief:${correlationId}:${itemId}`,
        correlationId,
        actorId: 'system:government_relief_authority',
        itemId,
        fromLocationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
        toLocationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
        quantity: transferQty,
        timestamp: ts,
        causalOrigin: 'rule.government.emergency_reserve_release',
        notes: 'Authorized strategic reserve release for household provision deficit',
      });

      if (!transferRes.ok) {
        return { notes: transferRes.message };
      }

      return {
        nextState: {
          ...state,
          universalInventory: transferRes.state,
        },
        emittedEvents: [
          {
            idempotencyKey: `GOVERNMENT_RESERVE_DISPATCHED:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.government.emergency_reserve_release',
            ruleVersion: '1.0.0',
            sourceEntity: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
            eventType: 'GOVERNMENT_RESERVE_DISPATCHED',
            timestamp: ts,
            previousState: { governmentAvailable: avail },
            newState: { itemId, transferredQuantity: transferQty },
            causalOrigin: 'rule.government.emergency_reserve_release',
            affectedDependencies: ['government.strategic_reserves', 'household.consumption_and_welfare'],
            severity: 'MEDIUM',
            propagationPolicy: 'IMMEDIATE',
          },
        ],
        notes: `Transferred ${transferQty} ${itemId} from Government Depot to Household Pantry.`,
      };
    },
  },
  {
    ruleId: 'rule.brms.reserve_deficit_detection',
    ruleVersion: '1.0.0',
    label: 'BRMS Reserve Coverage & Deficit Monitor',
    domain: 'supply_chain',
    triggers: [
      'WORLD_DAY_ADVANCED',
      'INVENTORY_REPLENISHMENT_CHECK',
      'PRODUCTION_BATCH_COMPLETED',
      'LOT_QUARANTINED',
      'SUPPLY_SHOCK',
    ],
    affectedSystems: ['supply_chain', 'business', 'world_simulation'],
    executionPriority: 89,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 30_000,
    preconditions: (state, _event, context) => {
      if (!state.reserveSystem || !state.universalInventory) return false;
      const ts = context.simulationTimestamp ?? state.lastSavedTimestamp;
      return Object.values(state.reserveSystem.policies).some((pol) => {
        if (!pol.active || !pol.eligibleItemIds[0]) return false;
        const pos = computeInventoryPositionBreakdown({
          inv: state.universalInventory!,
          brms: state.reserveSystem!,
          itemId: pol.eligibleItemIds[0],
          locationId: pol.locationId,
          policy: pol,
          nowMs: ts,
        });
        return pos.reserveDeficit - pos.replenishmentPipelineUnits > 0;
      });
    },
    consequences: (state, event, context) => {
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-brms-deficit-${ts}`;
      const intel = evaluateAutonomousReserveIntelligence(state, ts);
      const topRecs = intel.recommendations.slice(0, 3);
      return {
        emittedEvents: topRecs.map((rec) => ({
          idempotencyKey: `BRMS_RESERVE_DEFICIT:${rec.recommendationId}:${ts}`,
          correlationId,
          parentEventId: event?.eventId,
          ruleId: 'rule.brms.reserve_deficit_detection',
          ruleVersion: '1.0.0',
          sourceEntity: rec.targetPolicyId ?? 'reserve.brms_governance',
          eventType: 'BRMS_RESERVE_DEFICIT_DETECTED',
          timestamp: ts,
          previousState: {},
          newState: {
            agentRole: rec.agentRole,
            title: rec.title,
            resilienceScore: intel.overallResilienceScore,
          },
          causalOrigin: 'rule.brms.reserve_deficit_detection',
          affectedDependencies: ['reserve.brms_governance', 'inventory.universal_ledger'],
          severity: rec.severity === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
          propagationPolicy: 'COOLDOWN_DEBOUNCED',
          recoveryCondition: rec.rationale,
        })),
        notes: `BRMS detected ${topRecs.length} reserve advisory signal(s); resilience ${intel.overallResilienceScore}/100.`,
      };
    },
  },
  {
    ruleId: 'rule.brms.emergency_reserve_guard',
    ruleVersion: '1.0.0',
    label: 'BRMS Emergency & Strategic Reserve Release Guard',
    domain: 'essential_services',
    triggers: ['POWER_OUTAGE', 'WATER_OUTAGE', 'LOGISTICS_DISRUPTION', 'INFRASTRUCTURE_CASCADE_RISK'],
    affectedSystems: ['essential_services', 'supply_chain', 'world_simulation'],
    executionPriority: 96,
    timing: { mode: 'IMMEDIATE' },
    cooldownMs: 45_000,
    preconditions: (state) => Boolean(state.reserveSystem),
    consequences: (state, event, context) => {
      const ts = event?.timestamp ?? context.simulationTimestamp ?? state.lastSavedTimestamp;
      const correlationId = event?.correlationId ?? `corr-brms-guard-${ts}`;
      const brms = state.reserveSystem!;
      const storedEnergyKwh = Object.values(brms.energyProfiles).reduce(
        (sum, p) => sum + p.storedEnergyKwh,
        0
      );
      const strategicUnits = Object.values(brms.reserves)
        .filter((r) => r.category === 'STRATEGIC' || r.category === 'EMERGENCY')
        .reduce((sum, r) => sum + r.protectedQuantity, 0);

      // IMPORTANT: Never auto-release strategic or emergency reserves without policy authority
      return {
        emittedEvents: [
          {
            idempotencyKey: `BRMS_EMERGENCY_GUARD:${event?.eventType ?? 'DISRUPTION'}:${correlationId}`,
            correlationId,
            parentEventId: event?.eventId,
            ruleId: 'rule.brms.emergency_reserve_guard',
            ruleVersion: '1.0.0',
            sourceEntity: 'reserve.brms_governance',
            eventType: 'BRMS_EMERGENCY_READINESS_ALERT',
            timestamp: ts,
            previousState: {},
            newState: {
              triggerEvent: event?.eventType ?? 'DISRUPTION',
              storedEnergyKwh,
              strategicProtectedUnits: strategicUnits,
              autoReleaseBlocked: true,
            },
            causalOrigin: 'rule.brms.emergency_reserve_guard',
            affectedDependencies: ['reserve.brms_governance', 'government.strategic_reserves'],
            severity: storedEnergyKwh > 0 || strategicUnits > 0 ? 'MEDIUM' : 'HIGH',
            propagationPolicy: 'COOLDOWN_DEBOUNCED',
            recoveryCondition:
              'Authorize reserve release with valid EMERGENCY_AUTHORITY / GOVERNMENT_AUTHORITY clearance if conditions persist.',
          },
        ],
        notes: 'BRMS evaluated disruption posture; protected reserves remain locked pending explicit authorization.',
      };
    },
  },
];

export function createDefaultCausalRuleRegistry(): CausalRuleRegistry<GameState> {
  const reg = new CausalRuleRegistry<GameState>();
  for (const rule of BUILTIN_CAUSAL_RULES) {
    reg.registerRule(rule);
  }
  return reg;
}

export const causalRuleRegistry = createDefaultCausalRuleRegistry();
