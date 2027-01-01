import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { eq, fromNumber, gte, isValidBN, ZERO } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { activateEssentialServices, advanceTick, createInitialState } from '../gameEngine';
import { advanceRivalLeague, createInitialRivalLeague } from '../rivalLeague';
import type { EssentialServiceId, GameState } from '../types';
import {
  advanceCivilizationCausality,
  causalRegistry,
  createInitialCausalSyncOutbox,
  detectRivalCausalEvents,
  enqueueCommittedCausalResult,
  executeCausalAction,
  flushCausalSyncOutbox,
  registerBuiltInCausalModules,
  registerExtendedCausalModules,
  synthesizeEmergentWorldEvents,
  toSupabaseSyncCommand,
} from './index';

function makeE2EState(overrides: Partial<Record<EssentialServiceId, number>> = {}): GameState {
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
    cash: fromNumber(5_000_000),
    essentialServices: {
      ...activated.essentialServices,
      enabled: true,
      population: fromNumber(10_000),
      governmentBudget: fromNumber(5_000_000),
      facilities,
      baselineFacilities: zeroBaseline,
    },
  };
}

function hashStateCore(state: GameState): string {
  return JSON.stringify({
    cash: state.cash,
    lifetimeEarned: state.lifetimeEarned,
    runEarned: state.runEarned,
    gov: state.essentialServices.governmentBudget,
    elec: state.essentialServices.facilities.electricity.facilities,
    ctxVer: state.causalEngine?.contextVersion ?? 0,
    auditLen: state.causalEngine?.auditLog.length ?? 0,
  });
}

test('E2E 1: 100% of executeCausalActionAsResult actionIds invoked in src/App.tsx are registered in active CausalRegistry', () => {
  registerBuiltInCausalModules(causalRegistry);
  registerExtendedCausalModules(causalRegistry);

  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  const matches = [...appSrc.matchAll(/executeCausalActionAsResult\([^,]+,\s*'([^']+)'/g)];
  assert.ok(matches.length >= 80, `Expected >= 80 gateway-routed calls in App.tsx, found ${matches.length}`);

  const missing: string[] = [];
  for (const m of matches) {
    const actionId = m[1];
    if (!causalRegistry.getActionDefinition(actionId)) {
      missing.push(actionId);
    }
  }
  assert.deepEqual(missing, [], `Unregistered causal actions in App.tsx: ${missing.join(', ')}`);

  const audit = causalRegistry.getGraphAudit();
  assert.equal(audit.valid, true, 'Full built-in + extended causal dependency graph must remain valid and acyclic');
});

test('E2E 2: Unified Causal Command Outbox enforces idempotency, rejects conflicts, and flushes to Supabase RPC contract', async () => {
  const state = makeE2EState();
  const committed = executeCausalAction(state, {
    actionId: 'build_essential_facility',
    payload: { serviceId: 'electricity' },
    idempotencyKey: 'outbox-elec-001',
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.executionStatus, 'COMMITTED');

  let outbox = createInitialCausalSyncOutbox('dev-test-01');
  const enq1 = enqueueCommittedCausalResult(outbox, committed, { serviceId: 'electricity' });
  assert.equal(enq1.ok, true);
  assert.equal(enq1.duplicate, false);
  outbox = enq1.outbox;

  // Exact duplicate replay is safely ignored
  const enqDup = enqueueCommittedCausalResult(outbox, committed, { serviceId: 'electricity' });
  assert.equal(enqDup.ok, true);
  assert.equal(enqDup.duplicate, true);
  assert.equal(enqDup.outbox.entries.length, 1);

  // Tampered payload with same idempotencyKey raises conflict
  const enqConflict = enqueueCommittedCausalResult(outbox, committed, { serviceId: 'clean_water' });
  assert.equal(enqConflict.ok, false);
  assert.equal(enqConflict.conflict, true);

  // Verify RPC payload shape matches bv_enqueue_command v2 contract
  const rpcCmd = toSupabaseSyncCommand(outbox, outbox.entries[0]);
  assert.match(rpcCmd.deviceId, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.match(rpcCmd.commandId, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(rpcCmd.commandType, 'causal.build_essential_facility');
  assert.equal(rpcCmd.schemaVersion, 2);

  // Simulate transient network failure -> remains FAILED for retry
  const failedFlush = await flushCausalSyncOutbox(outbox, async () => {
    throw new Error('Offline timeout');
  });
  assert.equal(failedFlush.confirmed, 0);
  assert.equal(failedFlush.failed, 1);
  assert.equal(failedFlush.outbox.entries[0].status, 'FAILED');
  assert.equal(failedFlush.outbox.entries[0].attempts, 1);

  // Reconnect with accepted (not yet replayed) ACK -> SUBMITTED (NOT CONFIRMED)
  const acceptedFlush = await flushCausalSyncOutbox(failedFlush.outbox, async () => ({ accepted: true }));
  assert.equal(acceptedFlush.submitted, 1);
  assert.equal(acceptedFlush.confirmed, 0);
  assert.equal(acceptedFlush.failed, 0);
  assert.equal(acceptedFlush.outbox.entries[0].status, 'SUBMITTED');
  assert.equal(acceptedFlush.outbox.entries[0].lastError, null);

  // Authoritative replay confirmation -> CONFIRMED
  const confirmedFlush = await flushCausalSyncOutbox(failedFlush.outbox, async () => ({ status: 'confirmed', event_seq: '10' }));
  assert.equal(confirmedFlush.confirmed, 1);
  assert.equal(confirmedFlush.failed, 0);
  assert.equal(confirmedFlush.outbox.entries[0].status, 'CONFIRMED');
  assert.equal(confirmedFlush.outbox.entries[0].lastError, null);
});

test('E2E 3: Living civilization bridge synthesizes emergent cascade signals and rival events with zero unauthorized balance mutation', () => {
  const crisisState = makeE2EState({ electricity: 0, communications: 0, logistics: 0 });
  const cashBefore = { ...crisisState.cash };

  const synth = synthesizeEmergentWorldEvents(crisisState, { rivalCountActive: 4 });
  assert.ok(
    synth.signals.some((s) => s.eventType === 'INFRASTRUCTURE_CASCADE_RISK'),
    'Multiple offline utilities must synthesize INFRASTRUCTURE_CASCADE_RISK'
  );

  // Create autonomous rival league and advance it to trigger real strategic actions
  const prevLeague = createInitialRivalLeague(1_700_000_000_000);
  const advancedLeague = advanceRivalLeague(prevLeague, 3600, 100);
  const rivalEvents = detectRivalCausalEvents(prevLeague, advancedLeague, 1_700_003_600_000);
  assert.ok(rivalEvents.length >= 1, 'Advancing rival league should emit traceable rival causal events');

  const stepped = advanceCivilizationCausality(crisisState, prevLeague, advancedLeague, causalRegistry);
  assert.ok(stepped.processedEvents.length >= 2);
  assert.equal(eq(stepped.state.cash, cashBefore), true, 'Civilization event propagation must never mutate player cash');
  assert.ok(
    stepped.state.causalEngine?.eventLog.some((e) => e.eventType === 'INFRASTRUCTURE_CASCADE_RISK'),
    'Emergent cascade signal must persist in causalEngine eventLog'
  );
});

test('E2E 4: Deterministic replay and multi-tick economic conservation invariants hold across repeated runs', () => {
  const runDeterministicScenario = () => {
    let state = makeE2EState();
    const commands: Array<{ actionId: string; payload: Record<string, unknown> }> = [
      { actionId: 'build_essential_facility', payload: { serviceId: 'electricity' } },
      { actionId: 'build_essential_facility', payload: { serviceId: 'clean_water' } },
      { actionId: 'set_procurement_tier', payload: { tier: 'balanced' } },
      { actionId: 'set_marketing_tier', payload: { tier: 'standard' } },
      { actionId: 'fund_government_budget', payload: { fraction: 0.1 } },
    ];
    for (const cmd of commands) {
      const res = executeCausalAction(state, cmd, causalRegistry);
      state = res.state;
      assert.equal(isValidBN(state.cash) && gte(state.cash, ZERO), true);
      assert.equal(isValidBN(state.essentialServices.governmentBudget) && gte(state.essentialServices.governmentBudget, ZERO), true);
    }
    for (let i = 0; i < 60; i += 1) {
      state = advanceTick(state, 1);
      assert.equal(isValidBN(state.cash) && gte(state.cash, ZERO), true, `Tick ${i}: cash violated conservation`);
      assert.equal(isValidBN(state.lifetimeEarned), true, `Tick ${i}: lifetimeEarned corrupted`);
      assert.equal(isValidBN(state.runEarned), true, `Tick ${i}: runEarned corrupted`);
    }
    return hashStateCore(state);
  };

  const hashA = runDeterministicScenario();
  const hashB = runDeterministicScenario();
  assert.equal(hashA, hashB, 'Deterministic replay of identical commands + ticks must produce identical state hash');
});
