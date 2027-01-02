import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { eq, fromNumber, ZERO } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import {
  activateEssentialServices,
  advanceTick,
  createInitialState,
} from '../gameEngine';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import { postPersonalCredit } from '../finance/core';
import { openBankAccount } from '../finance/banking';
import { issueDebitCard, setSimulatedCardPin } from '../finance/digitalBanking';
import type { EssentialServiceId, GameState } from '../types';
import {
  acquireCausalExecutionLock,
  advanceCausalWorldSimulation,
  auditEcosystemCausality,
  BUILTIN_CAUSAL_MANIFESTS,
  CAUSAL_CORE_VERSION,
  causalRegistry,
  createCausalRegistry,
  detectWorldConditionEvents,
  evaluateGenericFacilityLifecycle,
  evaluateUiActionReadiness,
  executeCausalAction,
  extractWorldInfrastructureContext,
  isWorldContextStale,
  propagateCausalEvents,
  registerBuiltInCausalModules,
  releaseCausalExecutionLock,
  replayCausalEvents,
  validateLifecycleTransition,
  type CausalModuleManifest,
} from './index';

function makeInfraState(overrides: Partial<Record<EssentialServiceId, number>> = {}): GameState {
  const base = createInitialState(1_700_000_000_000);
  const activated = activateEssentialServices(base).state;
  const facilities = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [
      svc.id,
      { facilities: overrides[svc.id] ?? 10, condition: 1, reserves: 0 },
    ])
  ) as GameState['essentialServices']['facilities'];
  const zeroBaseline = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [svc.id, 0])
  ) as Record<EssentialServiceId, number>;

  return {
    ...activated,
    cash: fromNumber(10_000_000),
    essentialServices: {
      ...activated.essentialServices,
      enabled: true,
      population: fromNumber(10_000),
      governmentBudget: fromNumber(10_000_000),
      facilities,
      baselineFacilities: zeroBaseline,
    },
  };
}

function createPopulatedRegistry() {
  const reg = createCausalRegistry<GameState>();
  registerBuiltInCausalModules(reg);
  return reg;
}

function createFutureMaritimePortManifest(): CausalModuleManifest<GameState> {
  return {
    moduleId: 'future.maritime_ports',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'maritime_logistics',
    label: 'Deep-Water Maritime Ports & Container Cranes',
    description: 'Extensible future maritime port module added cleanly via manifest.',
    requiresModules: ['bv.world_foundation', 'bv.business_workforce'],
    nodes: [
      {
        id: 'maritime.port_terminal',
        domain: 'maritime_logistics',
        label: 'Deep-Water Container Terminal',
        description: 'Requires shore power, marine transport corridor, logistics clearance, and port permits.',
        resources: ['ENERGY', 'TRANSPORTATION', 'LOGISTICS', 'PERMITS'],
      },
    ],
    edges: [
      {
        from: 'essential.electricity_grid',
        to: 'maritime.port_terminal',
        kind: 'infrastructure',
        rationale: 'Shore cranes require grid electricity.',
      },
      {
        from: 'essential.transport_and_logistics',
        to: 'maritime.port_terminal',
        kind: 'infrastructure',
        rationale: 'Container berth dispatch relies on port rail/road logistics corridors.',
      },
      {
        from: 'supply_chain.procurement_and_retail',
        to: 'maritime.port_terminal',
        kind: 'operational',
        rationale: 'Port cargo links downstream to industrial supply chains.',
      },
    ],
    facilityAdapters: [
      {
        facilityType: 'maritime_port',
        domain: 'maritime_logistics',
        description: 'Future custom maritime container terminal adapter',
        enumerateFacilities: (state, context) => {
          const isOwned = Boolean(context.capabilities?.['custom:port_owned']);
          const isBuilt = Boolean(context.capabilities?.['custom:port_built'] ?? isOwned);
          const isInstalled = Boolean(context.capabilities?.['custom:port_cranes_installed'] ?? isBuilt);
          const isDecomm = Boolean(context.capabilities?.['custom:port_decommissioned']);
          return [
            {
              facilityId: 'port:bv-harbor-01',
              facilityType: 'maritime_port',
              domain: 'maritime_logistics',
              label: 'BV Deepwater Berth #1',
              owned: isOwned || state.expansions.includes('maritime_port_1'),
              built: isBuilt || state.expansions.includes('maritime_port_1'),
              installed: isInstalled || state.expansions.includes('maritime_port_1'),
              decommissioned: isDecomm,
              requirements: [
                {
                  id: 'port.power',
                  kind: 'ENERGY',
                  label: 'Shore crane electrical supply',
                  capabilityKey: 'ENERGY',
                  criticalForConnection: true,
                  remediation: 'Restore electrical grid power to port berth.',
                },
                {
                  id: 'port.logistics',
                  kind: 'LOGISTICS',
                  label: 'Port rail & logistics network',
                  capabilityKey: 'LOGISTICS',
                  criticalForConnection: false,
                  remediation: 'Restore logistics corridor.',
                },
              ],
            },
          ];
        },
      },
    ],
    actions: [
      {
        actionId: 'dispatch_container_vessel',
        domain: 'maritime_logistics',
        label: 'Dispatch Container Vessel',
        description: 'Custom maritime freight dispatch action registered dynamically.',
        dependencyNodeId: 'maritime.port_terminal',
        requiresCompliance: true,
        mutatesFinances: false,
        requiredInfraKeys: ['electricityAvailable', 'logisticsAvailable'],
        evaluatePreconditions: ({ state }) => ({
          checks: [
            {
              id: 'maritime.berth_owned',
              label: 'Port berth constructed & commissioned',
              kind: 'required',
              resource: 'BUILDING',
              met: state.expansions.includes('maritime_port_1'),
              actual: state.expansions.includes('maritime_port_1') ? 'Built' : 'Not built',
              required: 'Owned port berth',
              remediation: 'Construct Maritime Port #1 first.',
            },
          ],
          failureCode: 'PORT_NOT_READY',
          recoveryStrategies: ['Construct Maritime Port #1 and verify grid + logistics online.'],
        }),
        execute: ({ state }) => ({
          ok: true,
          nextState: {
            ...state,
            totalClicks: state.totalClicks + 1,
          },
          code: 'VESSEL_DISPATCHED',
          message: 'Container vessel cleared harbor berth.',
          downstreamEffects: ['Maritime Freight Throughput'],
          emittedEvents: [
            {
              idempotencyKey: `vessel-dispatch:${state.totalClicks + 1}`,
              sourceEntity: 'port:bv-harbor-01',
              eventType: 'VESSEL_DISPATCHED',
              timestamp: state.lastSavedTimestamp,
              previousState: {},
              newState: { dispatched: true },
              causalOrigin: 'future.maritime_ports',
              affectedDependencies: ['maritime.port_terminal'],
              severity: 'LOW',
              propagationPolicy: 'TICK_BOUNDED',
            },
          ],
        }),
      },
    ],
  };
}

test('A. CausalRegistry dynamically accepts future modules and enforces schema, version, cycle, and lifecycle invariants', () => {
  const reg = createPopulatedRegistry();
  const baseAudit = reg.verifyIntegrity();
  assert.equal(baseAudit.ok, true, JSON.stringify(baseAudit.issues));
  assert.equal(baseAudit.snapshot.moduleCount, BUILTIN_CAUSAL_MANIFESTS.length);

  // 1. Register future module dynamically without editing core
  const portReg = reg.registerModule(createFutureMaritimePortManifest());
  assert.equal(portReg.ok, true, portReg.message);
  assert.ok(reg.listActionIds().includes('dispatch_container_vessel'));
  assert.equal(reg.verifyIntegrity().ok, true);

  // 2. Reject duplicate module registration
  const dupReg = reg.registerModule(createFutureMaritimePortManifest());
  assert.equal(dupReg.ok, false);
  assert.equal(dupReg.code, 'DUPLICATE_MODULE_REGISTRATION');

  // 3. Reject incompatible core version range
  const badVerReg = reg.registerModule({
    ...createFutureMaritimePortManifest(),
    moduleId: 'future.incompatible',
    compatibleCoreRange: '^99.0.0',
    nodes: [],
    edges: [],
    actions: [],
    facilityAdapters: [],
  });
  assert.equal(badVerReg.ok, false);

  // 4. Reject broken edge reference
  const brokenEdgeReg = reg.registerModule({
    moduleId: 'future.broken_edge',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'custom_test',
    label: 'Broken Edge Module',
    description: 'Should be rejected.',
    nodes: [
      { id: 'custom.orphan', domain: 'custom_test', label: 'Orphan', description: 'Orphan', resources: [] },
    ],
    edges: [
      { from: 'nonexistent.upstream', to: 'custom.orphan', kind: 'required', rationale: 'Broken reference' },
    ],
  });
  assert.equal(brokenEdgeReg.ok, false);
  assert.equal(brokenEdgeReg.code, 'BROKEN_DEPENDENCY_REJECTED');

  // 5. Reject circular dependency
  const cycleReg = reg.registerModule({
    moduleId: 'future.cyclic',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'custom_cycle',
    label: 'Cycle Module',
    description: 'Cycle check',
    nodes: [
      { id: 'cycle.a', domain: 'custom_cycle', label: 'A', description: 'A', resources: [] },
      { id: 'cycle.b', domain: 'custom_cycle', label: 'B', description: 'B', resources: [] },
    ],
    edges: [
      { from: 'essential.electricity_grid', to: 'cycle.a', kind: 'required', rationale: 'Entry' },
      { from: 'cycle.a', to: 'cycle.b', kind: 'required', rationale: 'Forward' },
      { from: 'cycle.b', to: 'cycle.a', kind: 'required', rationale: 'Cycle back' },
    ],
  });
  assert.equal(cycleReg.ok, false);
  assert.equal(cycleReg.code, 'CIRCULAR_DEPENDENCY_REJECTED');

  // 6. Module deactivation blocked if downstream active module requires it; leaf deactivates & reactivates cleanly
  assert.equal(reg.deactivateModule('bv.world_foundation').ok, false);
  assert.equal(reg.deactivateModule('future.maritime_ports').ok, true);
  assert.equal(reg.isModuleActive('future.maritime_ports'), false);
  assert.equal(reg.getActionDefinition('dispatch_container_vessel'), undefined);
  assert.equal(reg.activateModule('future.maritime_ports').ok, true);
  assert.ok(reg.getActionDefinition('dispatch_container_vessel'));
});

test('B. 18-stage Execution Gateway handles authorization, idempotency, concurrency locks, AI boundaries, rollback, and stale context', () => {
  const reg = createPopulatedRegistry();
  reg.registerModule(createFutureMaritimePortManifest());

  const initialState: GameState = {
    ...makeInfraState(),
    expansions: ['maritime_port_1'],
  };

  // 1. Unregistered action fails cleanly
  const unreg = executeCausalAction(initialState, { actionId: 'unknown.future_action', payload: {} }, reg);
  assert.equal(unreg.ok, false);
  assert.equal(unreg.code, 'UNREGISTERED_ACTION');

  // 2. Valid execution commits atomically and generates trace + audit + event
  const okExec = executeCausalAction(
    initialState,
    {
      actionId: 'dispatch_container_vessel',
      payload: { vessel: 'MV-VIGINTILLION' },
      idempotencyKey: 'port-dispatch-1',
    },
    reg
  );
  assert.equal(okExec.ok, true, okExec.message);
  assert.equal(okExec.executionStatus, 'COMMITTED');
  assert.equal(okExec.trace.decisionResult, 'AUTHORIZED');
  assert.equal(okExec.trace.executionResult, 'COMMITTED');
  assert.equal(okExec.publishedEvents.length, 1);
  assert.equal(okExec.state.totalClicks, initialState.totalClicks + 1);

  // 3. Exact duplicate idempotency replay is suppressed without re-running handler
  const replay = executeCausalAction(
    okExec.state,
    {
      actionId: 'dispatch_container_vessel',
      payload: { vessel: 'MV-VIGINTILLION' },
      idempotencyKey: 'port-dispatch-1',
    },
    reg
  );
  assert.equal(replay.duplicate, true);
  assert.equal(replay.executionStatus, 'DUPLICATE_REPLAY');
  assert.equal(replay.state.totalClicks, okExec.state.totalClicks);

  // 4. Same idempotency key with mutated payload returns IDEMPOTENCY_CONFLICT
  const conflict = executeCausalAction(
    okExec.state,
    {
      actionId: 'dispatch_container_vessel',
      payload: { vessel: 'MV-ALTERED' },
      idempotencyKey: 'port-dispatch-1',
    },
    reg
  );
  assert.equal(conflict.ok, false);
  assert.equal(conflict.failureCategory, 'IDEMPOTENCY_CONFLICT');

  // 5. Autonomous AI actor blocked from direct financial mutation
  const aiBlocked = executeCausalAction(
    initialState,
    {
      actionId: 'buy_business',
      payload: { businessId: 'restaurant', qty: 1 },
      actor: { id: 'agent:cfo', type: 'NPC', isAiAutonomous: true, allowDirectFinancialMutation: false },
    },
    reg
  );
  assert.equal(aiBlocked.ok, false);
  assert.equal(aiBlocked.code, 'AI_DIRECT_MUTATION_FORBIDDEN');

  // 6. Stale snapshot version check rejects cleanly
  const staleRes = executeCausalAction(
    okExec.state,
    {
      actionId: 'dispatch_container_vessel',
      payload: { vessel: 'MV-2' },
      expectedContextVersion: (initialState.causalEngine?.contextVersion ?? 1) - 1,
    },
    reg
  );
  assert.equal(staleRes.ok, false);
  assert.equal(staleRes.code, 'STALE_CONTEXT');

  // 7. Concurrent lock protection blocks re-entrant transaction cleanly
  assert.equal(acquireCausalExecutionLock('dispatch_container_vessel:player-parent-entity'), true);
  try {
    const lockedRes = executeCausalAction(
      initialState,
      { actionId: 'dispatch_container_vessel', payload: { vessel: 'MV-LOCK' } },
      reg
    );
    assert.equal(lockedRes.ok, false);
    assert.equal(lockedRes.code, 'CONCURRENT_EXECUTION_CONFLICT');
  } finally {
    releaseCausalExecutionLock('dispatch_container_vessel:player-parent-entity');
  }

  // 8. Mid-execution throw & postcondition failure roll back state atomically
  reg.registerModule({
    moduleId: 'future.test_rollback',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'rollback_test',
    label: 'Rollback Test Module',
    description: 'Verifies atomic rollback on exceptions and postcondition violations.',
    actions: [
      {
        actionId: 'throw_mid_action',
        domain: 'rollback_test',
        label: 'Throw Mid Action',
        description: 'Throws inside execute',
        evaluatePreconditions: () => ({ checks: [] }),
        execute: () => {
          throw new Error('Simulated crash');
        },
      },
      {
        actionId: 'corrupt_cash_invariant',
        domain: 'rollback_test',
        label: 'Corrupt Cash Action',
        description: 'Attempts negative cash invariant violation',
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state }) => ({
          ok: true,
          nextState: { ...state, cash: { m: -1, e: 0 } },
          code: 'SHOULD_ROLL_BACK',
          message: 'Bad mutation',
        }),
      },
    ],
  });

  const cashBefore = initialState.cash;
  const thrown = executeCausalAction(initialState, { actionId: 'throw_mid_action', payload: {} }, reg);
  assert.equal(thrown.executionStatus, 'ROLLED_BACK');
  assert.equal(eq(thrown.state.cash, cashBefore), true);

  const invariantFail = executeCausalAction(initialState, { actionId: 'corrupt_cash_invariant', payload: {} }, reg);
  assert.equal(invariantFail.executionStatus, 'ROLLED_BACK');
  assert.equal(invariantFail.code, 'FINANCIAL_INVARIANT_ROLLED_BACK');
  assert.equal(eq(invariantFail.state.cash, cashBefore), true);
});

test('C. Generic Facility Lifecycle evaluates arbitrary future facility types and enforces terminal DECOMMISSIONED state', () => {
  const reg = createPopulatedRegistry();
  reg.registerModule(createFutureMaritimePortManifest());

  const infraOnline = makeInfraState();
  const baseContext = extractWorldInfrastructureContext(infraOnline);

  // Owned but not built -> OWNED stage
  const ownedPort = evaluateGenericFacilityLifecycle(
    {
      facilityId: 'hospital:01',
      facilityType: 'regional_hospital',
      domain: 'healthcare_future',
      label: 'Apex General Hospital',
      owned: true,
      built: false,
      installed: false,
      decommissioned: false,
      requirements: [
        { id: 'hosp.power', kind: 'ENERGY', label: 'Hospital Grid', capabilityKey: 'ENERGY', criticalForConnection: true, remediation: 'Power needed' },
        { id: 'hosp.water', kind: 'WATER', label: 'Water Supply', capabilityKey: 'WATER', criticalForConnection: false, remediation: 'Water needed' },
      ],
    },
    baseContext
  );
  assert.equal(ownedPort.stage, 'OWNED');

  // Registered custom maritime port in ONLINE vs POWER OUTAGE vs DECOMMISSIONED
  const activePortState: GameState = { ...infraOnline, expansions: ['maritime_port_1'] };
  const onlineEvals = reg.evaluateAllRegisteredFacilities(activePortState, baseContext);
  const onlinePort = onlineEvals.find((f) => f.facilityId === 'port:bv-harbor-01');
  assert.equal(onlinePort?.stage, 'AVAILABLE');
  assert.equal(onlinePort?.available, true);

  const blackoutContext = extractWorldInfrastructureContext(makeInfraState({ electricity: 0 }));
  const blackoutEvals = reg.evaluateAllRegisteredFacilities(activePortState, blackoutContext);
  const blackoutPort = blackoutEvals.find((f) => f.facilityId === 'port:bv-harbor-01');
  assert.equal(blackoutPort?.stage, 'INSTALLED'); // criticalForConnection: true -> disconnected
  assert.equal(blackoutPort?.available, false);

  const logOutContext = extractWorldInfrastructureContext(makeInfraState({ logistics: 0 }));
  const logOutPort = reg.evaluateAllRegisteredFacilities(activePortState, logOutContext).find((f) => f.facilityId === 'port:bv-harbor-01');
  assert.equal(logOutPort?.stage, 'TEMPORARILY_UNAVAILABLE');
  assert.equal(logOutPort?.owned, true);

  // Decommissioned check & transition validation
  assert.equal(validateLifecycleTransition('DECOMMISSIONED', 'AVAILABLE').valid, false);
  assert.equal(validateLifecycleTransition('OWNED', 'AVAILABLE').valid, false);
  assert.equal(validateLifecycleTransition('TEMPORARILY_UNAVAILABLE', 'AVAILABLE').valid, true);
});

test('D. Living World Event Propagation handles outage detection, deduplication, retry/dead-letter isolation, bounded depth, and NPC cooldowns', () => {
  const reg = createPopulatedRegistry();
  const onlineState = makeInfraState();
  const baselineWithCausal = advanceCausalWorldSimulation(onlineState, onlineState, reg);
  const blackoutState = makeInfraState({ electricity: 0 });

  // 1. Detect outage event when electricity drops from online -> 0
  const events = detectWorldConditionEvents(baselineWithCausal, blackoutState);
  assert.ok(events.some((e) => e.eventType === 'POWER_OUTAGE'));

  // 2. Propagate blackout -> ATM terminals go OFFLINE via subscription & ATM Officer Nolan reacts with cooldown
  const prop1 = propagateCausalEvents(baselineWithCausal, events, reg);
  assert.ok(prop1.processedEvents.some((e) => e.eventType === 'POWER_OUTAGE'));
  assert.ok(prop1.state.digitalBanking!.terminals.every((t) => t.status === 'OUT_OF_SERVICE'));
  assert.ok(prop1.reactions.some((r) => r.actorId === 'npc-nolan-parker' && r.costAppliedUsd === 0));

  // 3. Replaying identical event idempotency keys causes ZERO duplicate processing (idempotent)
  const propReplay = replayCausalEvents(prop1.state, events, reg);
  assert.equal(propReplay.processedEvents.length, 0);

  // 4. Cooldown blocks second immediate NPC spam even for a new outage event inside cooldown window
  const secondPowerEvent = {
    ...events[0],
    idempotencyKey: 'POWER_OUTAGE:second-test',
  };
  const propCooldown = propagateCausalEvents(prop1.state, [secondPowerEvent], reg);
  assert.equal(propCooldown.reactions.filter((r) => r.actorId === 'npc-nolan-parker').length, 0);

  // 5. Subscriber throwing errors enters Dead-Letter Queue safely & recursive loop stops at maxDepth
  reg.registerModule({
    moduleId: 'future.event_stress',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'event_stress',
    label: 'Event Stress Tester',
    description: 'Verifies dead-letter isolation and bounded cascading depth.',
    eventSubscriptions: [
      {
        subscriptionId: 'stress.always_fail',
        eventTypes: ['TEST_FAULT'],
        priority: 10,
        handler: () => {
          throw new Error('Transient handler fault');
        },
      },
      {
        subscriptionId: 'stress.recursive_loop',
        eventTypes: ['TEST_CASCADE'],
        priority: 10,
        handler: (_s, evt) => ({
          nextState: _s,
          emittedEvents: [
            {
              idempotencyKey: `cascade:${evt.sequence}`,
              sourceEntity: 'stress',
              eventType: 'TEST_CASCADE',
              timestamp: evt.timestamp + 1,
              previousState: {},
              newState: {},
              causalOrigin: 'stress',
              affectedDependencies: [],
              severity: 'LOW',
              propagationPolicy: 'TICK_BOUNDED',
            },
          ],
        }),
      },
    ],
  });

  const faultResult = propagateCausalEvents(
    baselineWithCausal,
    [
      {
        idempotencyKey: 'fault-1',
        sourceEntity: 'test',
        eventType: 'TEST_FAULT',
        timestamp: 2_000_000,
        previousState: {},
        newState: {},
        causalOrigin: 'test',
        affectedDependencies: [],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
      },
      {
        idempotencyKey: 'cascade-0',
        sourceEntity: 'test',
        eventType: 'TEST_CASCADE',
        timestamp: 2_000_000,
        previousState: {},
        newState: {},
        causalOrigin: 'test',
        affectedDependencies: [],
        severity: 'LOW',
        propagationPolicy: 'TICK_BOUNDED',
      },
    ],
    reg,
    { maxDepth: 2, maxEventsPerTick: 10 }
  );

  assert.equal(faultResult.deadLetters.length, 1);
  assert.equal(faultResult.deadLetters[0].subscriberId, 'stress.always_fail');
  const cascadeCount = faultResult.processedEvents.filter((e) => e.eventType === 'TEST_CASCADE').length;
  assert.equal(cascadeCount, 3); // depth 0, depth 1, depth 2 -> capped strictly!
});

test('E. UI Causal Readiness Contract, Stale Snapshot Guard, and Backward-Compatible Save Roundtrip', () => {
  registerBuiltInCausalModules();
  const base = createInitialState(1_700_000_000_000);
  const bank1 = openBankAccount(base.personalFinance, base.banking!, {
    idempotencyKey: 'ui-bank-1',
    institutionId: 'bca',
    productId: 'bca.transaction',
    postedAt: 1_700_000_000_001,
    consentAccepted: true,
  });
  assert.equal(bank1.ok, true, bank1.message);
  const seeded = postPersonalCredit(bank1.personalFinance, {
    idempotencyKey: 'ui-seed',
    sourceType: 'txt-payroll',
    sourceReference: 'ui-seed',
    personalAccountCode: bank1.account!.ledgerAccountCode,
    amount: fromNumber(10_000),
    postedAt: 1_700_000_000_002,
    description: 'Salary',
  });
  assert.equal(seeded.ok, true, seeded.message);
  const card = issueDebitCard(seeded.state, bank1.banking, base.digitalBanking!, {
    idempotencyKey: 'ui-card',
    accountId: bank1.account!.id,
    scheme: 'GPN_SIM',
    type: 'PHYSICAL_SIM',
    issuedAt: 1_700_000_000_003,
  });
  const pin = setSimulatedCardPin(card.personalFinance, card.state, card.card!.id, '123456', 1_700_000_000_004);
  const withAtm: GameState = {
    ...makeInfraState(),
    personalFinance: pin.personalFinance,
    banking: bank1.banking,
    digitalBanking: pin.state,
  };

  // Online readiness passes and captures snapshot metadata
  const ready = evaluateUiActionReadiness(withAtm, 'atm_withdraw', {
    terminalId: 'atm-bv-central-001',
    cardId: pin.card!.id,
    amountUsd: 100,
  });
  assert.equal(ready.status, 'AVAILABLE');
  assert.equal(ready.allowed, true);
  assert.equal(ready.whyBlocked, null);

  // Communications outage while modal was open -> stale snapshot detected + alternative filtered if comms down!
  const outageState = {
    ...withAtm,
    essentialServices: makeInfraState({ communications: 0 }).essentialServices,
  };
  const staleCheck = isWorldContextStale(
    { snapshotVersion: ready.contextVersion, contextHash: ready.contextHash },
    outageState
  );
  assert.equal(staleCheck.stale, true);

  const blockedReadiness = evaluateUiActionReadiness(outageState, 'atm_withdraw', {
    terminalId: 'atm-bv-central-001',
    cardId: pin.card!.id,
    amountUsd: 100,
  });
  assert.equal(blockedReadiness.status, 'TEMPORARILY_UNAVAILABLE');
  assert.equal(blockedReadiness.allowed, false);
  assert.ok(blockedReadiness.recoveryPath.length > 0);
  // Alternative 'interbank_transfer' also requires communicationsAvailable, so UI contract filters it out!
  assert.equal(blockedReadiness.alternativeActions.length, 0);

  // Save serialization roundtrip preserves causalEngine AND handles legacy saves without causalEngine
  const ticked = advanceTick(withAtm, 2);
  const serialized = serializeState(ticked);
  assert.ok(serialized.causalEngine);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored?.causalEngine);

  const legacySerialized = { ...serialized };
  delete legacySerialized.causalEngine;
  const legacyRestored = deserializeAndMigrateState(legacySerialized);
  assert.ok(legacyRestored);
  assert.equal(auditEcosystemCausality(legacyRestored!).graphAudit.valid, true);
});

test('F. Architectural Audit: zero circular imports across causal engine and zero static switch dispatch in core files', () => {
  const causalDir = path.resolve('src/engine/causal');
  const coreFiles = [
    'types.ts',
    'compliance.ts',
    'worldContext.ts',
    'dependencyGraph.ts',
    'facilityLifecycle.ts',
    'causalRegistry.ts',
    'eventPropagation.ts',
    'executionGateway.ts',
    'uiReadiness.ts',
    'causalValidator.ts',
  ];

  // 1. Ensure none of the causal core files import gameEngine.ts or static switch dispatch on action IDs
  for (const file of coreFiles) {
    const content = fs.readFileSync(path.join(causalDir, file), 'utf8');
    assert.equal(
      /from ['"]\.\.\/gameEngine['"]/.test(content),
      false,
      `${file} must not import ../gameEngine directly (circular dependency guard).`
    );
  }

  for (const dynamicOnlyFile of ['causalRegistry.ts', 'executionGateway.ts', 'uiReadiness.ts', 'causalValidator.ts']) {
    const content = fs.readFileSync(path.join(causalDir, dynamicOnlyFile), 'utf8');
    assert.equal(
      /switch\s*\(\s*action(\.type|Id)?\s*\)/.test(content),
      false,
      `${dynamicOnlyFile} must dispatch dynamically via CausalRegistry without static action switch statements.`
    );
  }

  // 2. Verify dependency DAG across internal src/engine/causal files + gameEngine.ts
  const moduleFiles = [...coreFiles, 'builtinModules.ts', 'index.ts'];
  const deps = new Map<string, string[]>();
  for (const file of moduleFiles) {
    const content = fs.readFileSync(path.join(causalDir, file), 'utf8');
    const imports: string[] = [];
    const regex = /import\s+(?!type\b)[\s\S]*?from\s+['"]\.\/([a-zA-Z0-9_]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(content)) !== null) {
      imports.push(`${m[1]}.ts`);
    }
    deps.set(file, imports);
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const detectCycle = (node: string): string | null => {
    visiting.add(node);
    for (const next of deps.get(node) ?? []) {
      if (visiting.has(next)) return `${node} -> ${next}`;
      if (!visited.has(next)) {
        const found = detectCycle(next);
        if (found) return found;
      }
    }
    visiting.delete(node);
    visited.add(node);
    return null;
  };
  for (const f of moduleFiles) {
    assert.equal(detectCycle(f), null, `Circular import detected inside src/engine/causal involving ${f}`);
  }
});
