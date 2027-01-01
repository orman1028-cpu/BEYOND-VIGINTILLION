import assert from 'node:assert/strict';
import test from 'node:test';
import { add, fromNumber } from '../bigNum';
import { advanceTick, createInitialState, orderResearchMaterials } from '../gameEngine';
import {
  CANONICAL_LOCATIONS,
  dispatchInventoryShipment,
  getLocationStockSummary,
  receiveAuthorizedStock,
  upsertReplenishmentPolicy,
  verifyPhysicalConservation,
} from '../inventory';
import {
  advanceCausalWorldSimulation,
  auditCausalDependencyGraph,
  buildLocalCivilizationBrief,
  causalRegistry,
  causalRuleRegistry,
  executeCausalAction,
  propagateCausalEvents,
  replayCausalSimulation,
  type ReplayStep,
} from './index';
import './extendedModules';

const BASE_TIME = 1_750_000_000_000;

test('dependency graph and causalRegistry graph audit remain valid and acyclic after Universal Inventory integration', () => {
  const staticAudit = auditCausalDependencyGraph();
  assert.equal(staticAudit.valid, true, `Static graph errors: ${JSON.stringify(staticAudit)}`);
  assert.ok(staticAudit.nodeCount >= 27);

  const registryAudit = causalRegistry.getGraphAudit();
  assert.equal(registryAudit.valid, true, `Registry graph errors: ${JSON.stringify(registryAudit)}`);
  assert.equal(causalRegistry.hasModule('bv.universal_inventory'), true);
});

test('causal rules execute immediate multi-system cascades with correlationId lineage and conserved inventory transfer', () => {
  let state = createInitialState(BASE_TIME);

  // Stock government depot with 30 emergency ration packs; household pantry has 0 and an active policy
  const recvGov = receiveAuthorizedStock(state.universalInventory!, {
    idempotencyKey: 'gov-stock-1',
    correlationId: 'corr-init-gov',
    actorId: 'gov:civil_reserves',
    itemId: 'emergency_ration_pack',
    locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
    quantity: 30,
    originType: 'GOVERNMENT_ALLOCATION',
    originReference: 'RESERVE-ACT-01',
    timestamp: BASE_TIME,
  });
  assert.equal(recvGov.ok, true);

  let inv = upsertReplenishmentPolicy(recvGov.state, {
    policyId: 'pol:household:food',
    locationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
    ownerId: 'households:metro_collective',
    itemId: 'packaged_food',
    minThreshold: 5,
    targetParLevel: 20,
    reorderQuantity: 15,
    autoReorderEnabled: false,
  });

  state = {
    ...state,
    universalInventory: inv,
  };

  // Emit HOUSEHOLD_PROVISION_CHECK -> fires rule.household.staple_deficit_welfare -> emits HOUSEHOLD_PROVISION_DEFICIT
  // -> fires rule.government.emergency_reserve_release -> transfers 20 emergency_ration_pack to HOUSEHOLD_PANTRY
  const prop = propagateCausalEvents(
    state,
    [
      {
        idempotencyKey: 'chk-house-1',
        correlationId: 'corr-welfare-01',
        sourceEntity: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
        eventType: 'HOUSEHOLD_PROVISION_CHECK',
        timestamp: BASE_TIME + 1_000,
        previousState: {},
        newState: { packagedFoodAvailable: 0 },
        causalOrigin: 'household_monitor',
        affectedDependencies: ['household.consumption_and_welfare'],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
      },
    ],
    causalRegistry,
    { ruleRegistry: causalRuleRegistry }
  );

  const after = prop.state;
  assert.equal(
    getLocationStockSummary(after.universalInventory!, CANONICAL_LOCATIONS.GOVERNMENT_DEPOT, 'emergency_ration_pack')
      .onHand,
    10
  );
  assert.equal(
    getLocationStockSummary(after.universalInventory!, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'emergency_ration_pack')
      .onHand,
    20
  );
  assert.equal(verifyPhysicalConservation(after.universalInventory!).ok, true);

  const eventTypes = prop.processedEvents.map((e) => e.eventType);
  assert.ok(eventTypes.includes('HOUSEHOLD_PROVISION_CHECK'));
  assert.ok(eventTypes.includes('HOUSEHOLD_PROVISION_DEFICIT'));
  assert.ok(eventTypes.includes('GOVERNMENT_RESERVE_DISPATCHED'));

  // Correlation lineage preserved across cascade
  const deficitEv = prop.processedEvents.find((e) => e.eventType === 'HOUSEHOLD_PROVISION_DEFICIT')!;
  const dispatchEv = prop.processedEvents.find((e) => e.eventType === 'GOVERNMENT_RESERVE_DISPATCHED')!;
  assert.equal(deficitEv.correlationId, 'corr-welfare-01');
  assert.equal(dispatchEv.correlationId, 'corr-welfare-01');
  assert.equal(dispatchEv.parentEventId, deficitEv.eventId);

  // Replaying same correlation event triggers feedback-loop / cooldown guard without double-transferring
  const propRepeat = propagateCausalEvents(
    after,
    [
      {
        idempotencyKey: 'chk-house-repeat',
        correlationId: 'corr-welfare-01',
        sourceEntity: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
        eventType: 'HOUSEHOLD_PROVISION_CHECK',
        timestamp: BASE_TIME + 2_000,
        previousState: {},
        newState: {},
        causalOrigin: 'household_monitor',
        affectedDependencies: ['household.consumption_and_welfare'],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
      },
    ],
    causalRegistry,
    { ruleRegistry: causalRuleRegistry }
  );
  assert.equal(
    getLocationStockSummary(
      propRepeat.state.universalInventory!,
      CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
      'emergency_ration_pack'
    ).onHand,
    10
  );
  assert.ok(
    propRepeat.ruleTraces.some((t) => t.outcome === 'SKIPPED_CYCLE_GUARD' || t.outcome === 'SKIPPED_COOLDOWN')
  );
});

test('schedules time-delayed consequences and materializes them deterministically only after dueTimestamp', () => {
  let state = createInitialState(BASE_TIME);
  const recv = receiveAuthorizedStock(state.universalInventory!, {
    idempotencyKey: 'cold-food-1',
    correlationId: 'corr-cold-1',
    actorId: 'corp:restaurant_ops',
    itemId: 'household_meal_kit',
    locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
    quantity: 12,
    originType: 'PRODUCTION_OUTPUT',
    originReference: 'PREP-01',
    timestamp: BASE_TIME,
  });
  assert.equal(recv.ok, true);

  state = {
    ...state,
    essentialServices: {
      ...state.essentialServices,
      enabled: true,
      facilities: {
        ...state.essentialServices.facilities,
        electricity: {
          ...state.essentialServices.facilities.electricity,
          facilities: 0,
          condition: 0,
        },
        logistics: {
          ...state.essentialServices.facilities.logistics,
          facilities: 0,
          condition: 0,
        },
      },
    },
    universalInventory: recv.state,
  };

  // Fire POWER_OUTAGE & LOGISTICS_DISRUPTION -> both delayed rules (30s and 60s) should schedule, NOT execute immediately
  const initialProp = propagateCausalEvents(
    state,
    [
      {
        idempotencyKey: 'power-out-1',
        correlationId: 'corr-outage-99',
        sourceEntity: 'essential.electricity_grid',
        eventType: 'POWER_OUTAGE',
        timestamp: BASE_TIME + 1_000,
        previousState: { electricityAvailable: true },
        newState: { electricityAvailable: false },
        causalOrigin: 'grid_monitor',
        affectedDependencies: ['inventory.universal_ledger'],
        severity: 'CRITICAL',
        propagationPolicy: 'IMMEDIATE',
      },
      {
        idempotencyKey: 'freight-out-1',
        correlationId: 'corr-freight-99',
        sourceEntity: 'essential.transport_and_logistics',
        eventType: 'LOGISTICS_DISRUPTION',
        timestamp: BASE_TIME + 1_000,
        previousState: { logisticsAvailable: true },
        newState: { logisticsAvailable: false },
        causalOrigin: 'freight_monitor',
        affectedDependencies: ['supply_chain.procurement_and_retail'],
        severity: 'HIGH',
        propagationPolicy: 'IMMEDIATE',
      },
    ],
    causalRegistry,
    { ruleRegistry: causalRuleRegistry }
  );

  let current = initialProp.state;
  assert.equal(initialProp.scheduledConsequences.length, 2);
  assert.equal(
    current.causalEngine!.eventLog.some((e) => e.eventType === 'COLD_CHAIN_SPOILAGE_ALERT'),
    false
  );
  assert.equal(
    current.causalEngine!.eventLog.some((e) => e.eventType === 'RETAIL_STOCKOUT_PRESSURE'),
    false
  );

  // Advance +15s (before 30s due) -> still scheduled, neither materialized
  const at15s = advanceCausalWorldSimulation(
    current,
    {
      ...current,
      worldTime: { ...current.worldTime, elapsedSeconds: 16 },
      lastSavedTimestamp: BASE_TIME + 16_000,
    },
    causalRegistry,
    causalRuleRegistry
  );
  assert.equal(at15s.causalEngine!.scheduledConsequences?.length, 2);
  assert.equal(
    at15s.causalEngine!.eventLog.some((e) => e.eventType === 'COLD_CHAIN_SPOILAGE_ALERT'),
    false
  );

  // Advance +35s -> COLD_CHAIN_SPOILAGE_ALERT (30s) materializes, RETAIL_STOCKOUT_PRESSURE (60s) remains queued
  const at35s = advanceCausalWorldSimulation(
    at15s,
    {
      ...at15s,
      worldTime: { ...at15s.worldTime, elapsedSeconds: 36 },
      lastSavedTimestamp: BASE_TIME + 36_000,
    },
    causalRegistry,
    causalRuleRegistry
  );
  assert.equal(
    at35s.causalEngine!.eventLog.some((e) => e.eventType === 'COLD_CHAIN_SPOILAGE_ALERT'),
    true
  );
  assert.equal(
    at35s.causalEngine!.eventLog.some((e) => e.eventType === 'RETAIL_STOCKOUT_PRESSURE'),
    false
  );
  assert.equal(at35s.causalEngine!.scheduledConsequences?.length, 1);

  // Advance +65s -> RETAIL_STOCKOUT_PRESSURE (60s) materializes
  const at65s = advanceCausalWorldSimulation(
    at35s,
    {
      ...at35s,
      worldTime: { ...at35s.worldTime, elapsedSeconds: 66 },
      lastSavedTimestamp: BASE_TIME + 66_000,
    },
    causalRegistry,
    causalRuleRegistry
  );
  assert.equal(
    at65s.causalEngine!.eventLog.some((e) => e.eventType === 'RETAIL_STOCKOUT_PRESSURE'),
    true
  );
  assert.equal(at65s.causalEngine!.scheduledConsequences?.length ?? 0, 0);
});

test('replayCausalSimulation produces bit-for-bit identical digests across independent deterministic runs', () => {
  let base = createInitialState(BASE_TIME);
  base = {
    ...base,
    universalInventory: upsertReplenishmentPolicy(base.universalInventory!, {
      policyId: 'pol:household:replay',
      locationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
      ownerId: 'households:metro_collective',
      itemId: 'packaged_food',
      minThreshold: 5,
      targetParLevel: 25,
      reorderQuantity: 15,
      autoReorderEnabled: false,
    }),
  };

  const steps: ReplayStep[] = [
    {
      kind: 'ACTION',
      request: {
        actionId: 'inventory_receive_stock',
        idempotencyKey: 'rep-recv-gov',
        timestamp: BASE_TIME + 1_000,
        payload: {
          itemId: 'emergency_ration_pack',
          locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
          quantity: 50,
          originType: 'GOVERNMENT_ALLOCATION',
          originReference: 'GOV-SEED-1',
        },
      },
    },
    {
      kind: 'ACTION',
      request: {
        actionId: 'inventory_receive_stock',
        idempotencyKey: 'rep-recv-fac',
        timestamp: BASE_TIME + 2_000,
        payload: {
          itemId: 'raw_agri_commodities',
          locationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
          quantity: 20,
          originType: 'HARVEST_EXTRACTION',
          originReference: 'FARM-SEED-1',
        },
      },
    },
    {
      kind: 'ACTION',
      request: {
        actionId: 'inventory_dispatch_shipment',
        idempotencyKey: 'rep-ship-1',
        timestamp: BASE_TIME + 3_000,
        payload: {
          itemId: 'raw_agri_commodities',
          sourceLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
          destinationLocationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
          quantity: 8,
          transitDurationMs: 25_000,
        },
      },
    },
    {
      kind: 'EVENTS',
      events: [
        {
          idempotencyKey: 'rep-ev-house',
          correlationId: 'corr-rep-house',
          sourceEntity: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
          eventType: 'HOUSEHOLD_PROVISION_CHECK',
          timestamp: BASE_TIME + 4_000,
          previousState: {},
          newState: {},
          causalOrigin: 'replay_test',
          affectedDependencies: ['household.consumption_and_welfare'],
          severity: 'MEDIUM',
          propagationPolicy: 'IMMEDIATE',
        },
      ],
    },
    {
      kind: 'ADVANCE_TIME',
      deltaMs: 30_000,
    },
  ];

  const runA = replayCausalSimulation({
    initialState: base,
    steps,
    registry: causalRegistry,
    ruleRegistry: causalRuleRegistry,
  });
  const runB = replayCausalSimulation({
    initialState: base,
    steps,
    registry: causalRegistry,
    ruleRegistry: causalRuleRegistry,
  });

  assert.equal(runA.stateHash, runB.stateHash);
  assert.deepEqual(runA.stepDigests, runB.stepDigests);
  assert.equal(verifyPhysicalConservation(runA.finalState.universalInventory!).ok, true);
  // Shipment auto-arrived during ADVANCE_TIME (30_000ms > 25_000ms ETA)
  assert.equal(
    getLocationStockSummary(runA.finalState.universalInventory!, CANONICAL_LOCATIONS.CORP_WAREHOUSE, 'raw_agri_commodities')
      .onHand,
    8
  );
  assert.equal(
    getLocationStockSummary(runA.finalState.universalInventory!, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'emergency_ration_pack')
      .onHand,
    20
  );
});

test('strictly forbids autonomous AI agents from directly mutating physical inventory or financial balances', () => {
  const state = createInitialState(BASE_TIME);

  const aiInventoryAttempt = executeCausalAction(
    state,
    {
      actionId: 'inventory_receive_stock',
      idempotencyKey: 'ai-inv-hack-1',
      timestamp: BASE_TIME + 100,
      actor: { id: 'ai-advisor', type: 'NPC', isAiAutonomous: true },
      payload: {
        itemId: 'steel',
        locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
        quantity: 100,
      },
    },
    causalRegistry
  );
  assert.equal(aiInventoryAttempt.ok, false);
  assert.equal(aiInventoryAttempt.code, 'AI_DIRECT_MUTATION_FORBIDDEN');
  assert.equal(getLocationStockSummary(aiInventoryAttempt.state.universalInventory!, CANONICAL_LOCATIONS.CORP_WAREHOUSE, 'steel').onHand, 0);

  const brief = buildLocalCivilizationBrief(state, { fallbackReason: 'OFFLINE_LOCAL_MODE' });
  assert.equal(brief.authoritative, false);
  assert.equal(brief.canMutateBalances, false);
  assert.equal(brief.canMutateInventory, false);
});

test('advanceTick integrates research material procurement, automatic in-transit arrivals, and offline conservation', () => {
  let state = createInitialState(BASE_TIME);
  state = {
    ...state,
    cash: add(state.cash, fromNumber(500_000)),
    businesses: {
      ...state.businesses,
      food_factory: { owned: 1, level: 1, branches: 0 },
    },
  };

  // Procure steel for R&D
  const order = orderResearchMaterials(state, 'steel', 5);
  assert.equal(order.ok, true, order.message);
  state = order.state;

  // Dispatch an in-transit shipment from Govt Depot -> Household Pantry with 1.5s ETA
  const recvGov = receiveAuthorizedStock(state.universalInventory!, {
    idempotencyKey: 'tick-gov-water',
    correlationId: 'corr-tick',
    actorId: 'gov:civil_reserves',
    itemId: 'clean_water_bulk',
    locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
    quantity: 10,
    originType: 'GOVERNMENT_ALLOCATION',
    originReference: 'GOV-W-1',
    timestamp: BASE_TIME,
  });
  assert.equal(recvGov.ok, true);
  const disp = dispatchInventoryShipment(recvGov.state, {
    idempotencyKey: 'tick-ship-water',
    correlationId: 'corr-tick',
    actorId: 'logistics:carrier',
    itemId: 'clean_water_bulk',
    sourceLocationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
    destinationLocationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
    quantity: 6,
    transitDurationMs: 1_500,
    timestamp: BASE_TIME,
  });
  assert.equal(disp.ok, true);
  state = {
    ...state,
    universalInventory: disp.state,
  };

  // Advance 2 seconds (1 tick)
  const afterTick = advanceTick(state, 2);
  assert.equal(
    getLocationStockSummary(afterTick.universalInventory!, CANONICAL_LOCATIONS.RESEARCH_VAULT, 'steel').onHand,
    5
  );
  assert.equal(
    getLocationStockSummary(afterTick.universalInventory!, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'clean_water_bulk').onHand,
    6
  );
  assert.equal(verifyPhysicalConservation(afterTick.universalInventory!).ok, true);
});
