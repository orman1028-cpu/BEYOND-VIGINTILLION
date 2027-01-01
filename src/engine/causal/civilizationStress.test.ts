import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { activateEssentialServices, createInitialState } from '../gameEngine';
import { advanceRivalLeague, createInitialRivalLeague } from '../rivalLeague';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import type { EssentialServiceId, GameState } from '../types';
import {
  advanceCivilizationCausality,
  causalRegistry,
  createInitialAutonomousCivilization,
  recordCausalDomainAudit,
  stepAutonomousCivilization,
  verifyAutonomousConservation,
} from './index';

function makeStressState(overrides: Partial<Record<EssentialServiceId, number>> = {}): GameState {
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

test('Stress 1: Autonomous micro-civilization preserves exact zero-sum integer-cent conservation across 500 batched ticks', () => {
  const healthy = makeStressState();
  const initial = createInitialAutonomousCivilization();
  const initialPool = initial.totalPoolCents;
  let current = initial;
  let totalTx = 0;

  const startedAt = performance.now();
  for (let i = 0; i < 500; i += 1) {
    const stepped = stepAutonomousCivilization(healthy, current, { maxAgentsPerTick: 4 });
    current = stepped.snapshot;
    totalTx += stepped.transactionsExecuted;
    const conservation = verifyAutonomousConservation(current);
    assert.equal(conservation.ok, true, `Tick ${i}: ${conservation.reason}`);
    assert.equal(conservation.actualTotalCents, initialPool);
  }
  const elapsedMs = performance.now() - startedAt;

  assert.ok(totalTx > 100, `Expected active autonomous economy, got only ${totalTx} tx`);
  assert.ok(current.totalVolumeCents > 0);
  assert.ok(elapsedMs < 2_500, `500 autonomous ticks took ${elapsedMs.toFixed(1)}ms (budget 2500ms)`);
});

test('Stress 2: Infrastructure outages cause rational defensive posture shifts and comms outage halts transfers', () => {
  const outageState = makeStressState({
    electricity: 0,
    clean_water: 0,
    communications: 0,
  });
  let snapshot = createInitialAutonomousCivilization();
  let defensiveShifts = 0;
  let txDuringOutage = 0;

  for (let i = 0; i < 12; i += 1) {
    const res = stepAutonomousCivilization(outageState, snapshot, { maxAgentsPerTick: 4 });
    snapshot = res.snapshot;
    defensiveShifts += res.postureShifts;
    txDuringOutage += res.transactionsExecuted;
    assert.equal(verifyAutonomousConservation(snapshot).ok, true);
  }

  assert.equal(txDuringOutage, 0, 'Offline communications must defer autonomous transfers');
  assert.ok(defensiveShifts >= 4, `Expected agents to shift defensively during outage, got ${defensiveShifts}`);
  assert.ok(
    snapshot.agents.some((a) => a.posture === 'CONSERVE_LIQUIDITY' || a.posture === 'STRESSED'),
    'At least some agents must enter CONSERVE_LIQUIDITY or STRESSED posture during multi-utility outage'
  );
});

test('Stress 3: Autonomous micro-civilization is strictly deterministic across identical replays', () => {
  const runScenario = () => {
    const healthy = makeStressState();
    let snap = createInitialAutonomousCivilization();
    for (let i = 0; i < 40; i += 1) {
      snap = stepAutonomousCivilization(healthy, snap, { maxAgentsPerTick: 3 }).snapshot;
    }
    return JSON.stringify(snap);
  };

  assert.equal(runScenario(), runScenario());
});

test('Stress 4: Secondary domain audit helper records traceable history and never mutates player cash', () => {
  const state = makeStressState();
  const cashBefore = { ...state.cash };
  let next = recordCausalDomainAudit(state, {
    domain: 'career',
    moduleId: 'bv.personal_career',
    actionId: 'career:action',
    ok: true,
    code: 'CAREER_ACTION_COMMITTED',
    reason: 'Shift clocked out.',
  });
  next = recordCausalDomainAudit(next, {
    domain: 'banking',
    moduleId: 'bv.banking_core',
    actionId: 'bpe:fx_open_vault',
    ok: true,
    code: 'FX_VAULT_OPENED',
    reason: 'EUR vault opened.',
    transactionRef: 'fx-01',
  });
  next = recordCausalDomainAudit(next, {
    domain: 'personal_finance',
    moduleId: 'bv.personal_career',
    actionId: 'pfm:preset',
    ok: true,
    code: 'PFM_PRESET_UPDATED',
    reason: 'Balanced budget applied.',
  });
  assert.equal(eq(next.cash, cashBefore), true);
  assert.equal(next.causalEngine?.auditLog.length, 3);
  assert.equal(next.causalEngine?.auditLog[1].transactionRef, 'fx-01');
});

test('Stress 5: advanceCivilizationCausality persists autonomousWorld through full save/load round-trip with zero player wealth mutation', () => {
  const state = makeStressState();
  const cashBefore = { ...state.cash };
  const prevLeague = createInitialRivalLeague(1_700_000_000_000);
  const nextLeague = advanceRivalLeague(prevLeague, 3600, 100);

  const stepped = advanceCivilizationCausality(state, prevLeague, nextLeague, causalRegistry);
  assert.equal(eq(stepped.state.cash, cashBefore), true);
  assert.ok(stepped.state.causalEngine?.autonomousWorld);
  assert.equal(
    verifyAutonomousConservation(stepped.state.causalEngine!.autonomousWorld!).ok,
    true
  );

  const reloaded = deserializeAndMigrateState(serializeState(stepped.state));
  assert.ok(reloaded);
  if (!reloaded) return;
  assert.equal(
    reloaded.causalEngine?.autonomousWorld?.totalPoolCents,
    stepped.state.causalEngine?.autonomousWorld?.totalPoolCents
  );
  assert.equal(
    reloaded.causalEngine?.autonomousWorld?.agents.length,
    stepped.state.causalEngine?.autonomousWorld?.agents.length
  );
});
