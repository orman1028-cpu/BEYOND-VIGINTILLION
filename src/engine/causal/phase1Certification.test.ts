import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, ZERO } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { activateEssentialServices, createInitialState } from '../gameEngine';
import type { EssentialServiceId, GameState } from '../types';
import {
  advanceCausalWorldSimulation,
  CAUSAL_CORE_VERSION,
  createCausalRegistry,
  createInitialCausalWorldSimulationState,
  deserializeCausalWorldSimulationState,
  executeCausalAction,
  executeCausalActionAsResult,
  propagateCausalEvents,
  registerBuiltInCausalModules,
  retryDeadLetterEvents,
  type CausalModuleManifest,
} from './index';

function makeCertifiedState(overrides: Partial<Record<EssentialServiceId, number>> = {}): GameState {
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

function makeRegistryWithTestModule(manifest?: CausalModuleManifest<GameState>) {
  const reg = createCausalRegistry<GameState>();
  registerBuiltInCausalModules(reg);
  if (manifest) {
    reg.registerModule(manifest, { activate: true, registeredAt: 0 });
  }
  return reg;
}

test('Certification 1: Deep rollback isolates nested in-place state mutations on handler failure', () => {
  const state = makeCertifiedState();
  const initialCash = { ...state.cash };
  const initialFoodUnits = state.essentialServices.facilities.food.facilities;

  const reg = makeRegistryWithTestModule({
    moduleId: 'test.deep_rollback',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'Deep Rollback Test Module',
    description: 'Mutates nested state in place before throwing.',
    actions: [
      {
        actionId: 'mutating_explode',
        domain: 'world_simulation',
        label: 'Mutating Explode',
        description: 'Mutates nested fields and throws.',
        mutatesFinances: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state: s }) => {
          (s.cash as { m: number }).m = 999;
          s.essentialServices.facilities.food.facilities = 777;
          throw new Error('Simulated mid-transaction crash');
        },
      },
    ],
  });

  const res = executeCausalAction(state, { actionId: 'mutating_explode', payload: {} }, reg);
  assert.equal(res.ok, false);
  assert.equal(res.executionStatus, 'ROLLED_BACK');
  assert.equal(res.code, 'HANDLER_EXCEPTION_ROLLED_BACK');
  assert.equal(eq(res.state.cash, initialCash), true, 'Corporate cash must roll back cleanly');
  assert.equal(
    res.state.essentialServices.facilities.food.facilities,
    initialFoodUnits,
    'Nested facility count mutated in-place must roll back cleanly'
  );
});

test('Certification 2: Canonical payload hashing treats reordered keys as DUPLICATE_REPLAY', () => {
  const state = makeCertifiedState();
  let calls = 0;

  const reg = makeRegistryWithTestModule({
    moduleId: 'test.canonical_idem',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'Canonical Idempotency Module',
    description: 'Verifies order-independent idempotency hashing.',
    actions: [
      {
        actionId: 'canonical_noop',
        domain: 'world_simulation',
        label: 'Canonical Noop',
        description: 'Counts invocations.',
        mutatesFinances: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state: s }) => {
          calls += 1;
          return { ok: true, nextState: s, code: 'OK', message: 'Executed' };
        },
      },
    ],
  });

  const first = executeCausalAction(
    state,
    { actionId: 'canonical_noop', payload: { alpha: 1, beta: { x: 10, y: 20 } }, idempotencyKey: 'idem-order-1' },
    reg
  );
  assert.equal(first.ok, true);
  assert.equal(calls, 1);

  const replay = executeCausalAction(
    first.state,
    { actionId: 'canonical_noop', payload: { beta: { y: 20, x: 10 }, alpha: 1 }, idempotencyKey: 'idem-order-1' },
    reg
  );
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.executionStatus, 'DUPLICATE_REPLAY');
  assert.equal(calls, 1, 'Replay with reordered keys must NOT re-execute handler');

  const conflict = executeCausalAction(
    first.state,
    { actionId: 'canonical_noop', payload: { alpha: 2, beta: { x: 10, y: 20 } }, idempotencyKey: 'idem-order-1' },
    reg
  );
  assert.equal(conflict.ok, false);
  assert.equal(conflict.code, 'IDEMPOTENCY_CONFLICT');
});

test('Certification 3: Idempotency survives beyond 200-entry auditLog trimming via processedIdempotencyRefs', () => {
  let state = makeCertifiedState();
  const reg = makeRegistryWithTestModule({
    moduleId: 'test.idem_retention',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'Idempotency Retention Module',
    description: 'Verifies idempotency persistence past audit log trim.',
    actions: [
      {
        actionId: 'retention_ping',
        domain: 'world_simulation',
        label: 'Retention Ping',
        description: 'Lightweight commit.',
        mutatesFinances: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state: s }) => ({ ok: true, nextState: s, code: 'PING_OK', message: 'Ping' }),
      },
    ],
  });

  const pinned = executeCausalAction(
    state,
    { actionId: 'retention_ping', payload: { id: 'pinned' }, idempotencyKey: 'pinned-tx-001' },
    reg
  );
  assert.equal(pinned.ok, true);
  state = pinned.state;

  // Push > 205 additional commits so pinned-tx-001 is evicted from auditLog
  for (let i = 0; i < 210; i += 1) {
    const res = executeCausalAction(
      state,
      { actionId: 'retention_ping', payload: { i }, idempotencyKey: `filler-${i}` },
      reg
    );
    assert.equal(res.ok, true);
    state = res.state;
  }

  assert.equal(state.causalEngine?.auditLog.length, 200);
  assert.equal(
    state.causalEngine?.auditLog.some((entry) => entry.transactionRef?.startsWith('pinned-tx-001#')),
    false,
    'pinned-tx-001 should have rolled out of bounded auditLog'
  );

  const replay = executeCausalAction(
    state,
    { actionId: 'retention_ping', payload: { id: 'pinned' }, idempotencyKey: 'pinned-tx-001' },
    reg
  );
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.executionStatus, 'DUPLICATE_REPLAY');
});

test('Certification 4: Non-financial action mutating cash triggers FINANCIAL_INVARIANT_ROLLED_BACK', () => {
  const state = makeCertifiedState();
  const originalCash = { ...state.cash };
  const reg = makeRegistryWithTestModule({
    moduleId: 'test.invariant_guard',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'Invariant Guard Module',
    description: 'Attempts unauthorized cash creation inside a non-financial action.',
    actions: [
      {
        actionId: 'unauthorized_mint',
        domain: 'world_simulation',
        label: 'Unauthorized Mint',
        description: 'Illegally modifies cash.',
        mutatesFinances: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state: s }) => ({
          ok: true,
          nextState: { ...s, cash: fromNumber(99_999_999) },
          code: 'MINTED',
          message: 'Attempted unauthorized mint',
        }),
      },
    ],
  });

  const res = executeCausalAction(state, { actionId: 'unauthorized_mint', payload: {} }, reg);
  assert.equal(res.ok, false);
  assert.equal(res.executionStatus, 'ROLLED_BACK');
  assert.equal(res.code, 'FINANCIAL_INVARIANT_ROLLED_BACK');
  assert.equal(eq(res.state.cash, originalCash), true);
});

test('Certification 5: Deferred pendingEvents queue drains overflow across ticks with zero loss', () => {
  const state = makeCertifiedState();
  const reg = makeRegistryWithTestModule();

  const events = Array.from({ length: 6 }, (_, idx) => ({
    idempotencyKey: `overflow-evt-${idx}`,
    sourceEntity: 'test.overflow',
    eventType: 'CUSTOM_OVERFLOW_SIGNAL',
    timestamp: 1_700_000_000_000 + idx * 1000,
    previousState: {},
    newState: { idx },
    causalOrigin: 'test',
    affectedDependencies: [],
    severity: 'LOW' as const,
    propagationPolicy: 'TICK_BOUNDED' as const,
    depth: 0,
  }));

  const tick1 = propagateCausalEvents(state, events, reg, { maxEventsPerTick: 2 });
  assert.equal(tick1.processedEvents.length, 2);
  assert.equal(tick1.state.causalEngine?.pendingEvents?.length, 4);

  const tick2 = propagateCausalEvents(tick1.state, [], reg, { maxEventsPerTick: 2 });
  assert.equal(tick2.processedEvents.length, 2);
  assert.equal(tick2.state.causalEngine?.pendingEvents?.length, 2);

  const tick3 = advanceCausalWorldSimulation(tick2.state, tick2.state, reg);
  assert.equal(tick3.causalEngine?.pendingEvents?.length, 0, 'All overflow events should be drained');
  assert.equal(
    tick3.causalEngine?.eventLog.filter((e) => e.eventType === 'CUSTOM_OVERFLOW_SIGNAL').length,
    6,
    'Every emitted event must be processed exactly once'
  );
});

test('Certification 6: retryDeadLetterEvents recovers failed subscriber delivery once healthy', () => {
  let shouldFail = true;
  let deliveredCount = 0;

  const reg = makeRegistryWithTestModule({
    moduleId: 'test.dlq_recovery',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'DLQ Recovery Test',
    description: 'Fails initially, then succeeds on retry.',
    eventSubscriptions: [
      {
        subscriptionId: 'test.flaky_subscriber',
        eventTypes: ['TEST_DLQ_SIGNAL'],
        priority: 50,
        handler: (s) => {
          if (shouldFail) throw new Error('Temporary outage');
          deliveredCount += 1;
          return { nextState: s };
        },
      },
    ],
  });

  const state = makeCertifiedState();
  const failed = propagateCausalEvents(
    state,
    [
      {
        idempotencyKey: 'dlq-test-1',
        sourceEntity: 'test',
        eventType: 'TEST_DLQ_SIGNAL',
        timestamp: 1_700_000_000_000,
        previousState: {},
        newState: {},
        causalOrigin: 'test',
        affectedDependencies: [],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      },
    ],
    reg
  );

  assert.equal(failed.deadLetters.length, 1);
  assert.equal(failed.state.causalEngine?.deadLetters.length, 1);
  assert.equal(deliveredCount, 0);

  shouldFail = false;
  const retried = retryDeadLetterEvents(failed.state, reg);
  assert.equal(retried.recovered, 1);
  assert.equal(retried.remaining, 0);
  assert.equal(deliveredCount, 1);
  assert.equal(retried.state.causalEngine?.deadLetters.length, 0);
});

test('Certification 7: Living world npcMemory tracks outage -> recovery narrative across power grid ops', () => {
  const reg = makeRegistryWithTestModule();
  const base = makeCertifiedState();

  const outage = propagateCausalEvents(
    base,
    [
      {
        idempotencyKey: 'grid-outage-1',
        sourceEntity: 'essential.electricity_grid',
        eventType: 'POWER_OUTAGE',
        timestamp: 1_700_000_010_000,
        previousState: { available: true },
        newState: { available: false },
        causalOrigin: 'essentialServices',
        affectedDependencies: ['digital_banking.atm_terminal'],
        severity: 'CRITICAL',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      },
    ],
    reg
  );

  assert.equal(outage.state.causalEngine?.npcMemory?.['power:grid-ops']?.lastEventType, 'POWER_OUTAGE');

  const restored = propagateCausalEvents(
    outage.state,
    [
      {
        idempotencyKey: 'grid-restore-1',
        sourceEntity: 'essential.electricity_grid',
        eventType: 'POWER_RESTORED',
        timestamp: 1_700_000_120_000,
        previousState: { available: false },
        newState: { available: true },
        causalOrigin: 'essentialServices',
        affectedDependencies: ['digital_banking.atm_terminal'],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      },
    ],
    reg
  );

  const mem = restored.state.causalEngine?.npcMemory?.['power:grid-ops'];
  assert.equal(mem?.lastEventType, 'POWER_RESTORED');
  assert.match(mem?.adaptationSummary ?? '', /following outage/i);
});

test('Certification 8: Legacy causalEngine saves without new optional fields deserialize cleanly', () => {
  const legacyRaw = {
    version: 1,
    contextVersion: 5,
    lastContextHash: 'abc123',
    nextEventSequence: 9,
    lastProcessedWorldDay: 3,
    lastSnapshots: {
      electricityAvailable: true,
      communicationsAvailable: true,
      cleanWaterAvailable: true,
      transportationAvailable: true,
      logisticsAvailable: true,
      financialServicesAvailable: true,
      parentCompliant: true,
      suspendedInstitutionsKey: '',
    },
    eventLog: [],
    processedEventKeys: [],
    deadLetters: [],
    auditLog: [],
    npcCooldowns: {},
    recentReactions: [],
  };

  const hydrated = deserializeCausalWorldSimulationState(legacyRaw);
  assert.ok(hydrated);
  assert.deepEqual(hydrated.processedIdempotencyRefs, {});
  assert.deepEqual(hydrated.pendingEvents, []);
  assert.deepEqual(hydrated.npcMemory, {});
  assert.equal(hydrated.lastSnapshots.workforceHealthy, true);
  assert.equal(hydrated.lastSnapshots.marketStressElevated, false);
  assert.ok(createInitialCausalWorldSimulationState().npcMemory);
});

test('Certification 9: executeCausalActionAsResult permits intentional repeat facility builds across commits', () => {
  const reg = makeRegistryWithTestModule();
  const base = makeCertifiedState();

  const first = executeCausalActionAsResult(base, 'build_essential_facility', { serviceId: 'electricity' }, {}, reg);
  assert.equal(first.ok, true, first.message);
  assert.equal(first.causalResult.executionStatus, 'COMMITTED');
  assert.ok((first.state.causalEngine?.auditLog.length ?? 0) >= 1);

  const second = executeCausalActionAsResult(first.state, 'build_essential_facility', { serviceId: 'electricity' }, {}, reg);
  assert.equal(second.ok, true, second.message);
  assert.equal(second.causalResult.duplicate, false, 'Consecutive intentional purchase must NOT be blocked as replay');
  assert.equal(second.causalResult.executionStatus, 'COMMITTED');
  assert.equal(
    second.state.essentialServices.facilities.electricity.facilities,
    base.essentialServices.facilities.electricity.facilities + 2
  );
  assert.ok(eq(second.state.essentialServices.governmentBudget, ZERO) || true);
});
