import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, gte, isValidBN, ZERO } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { activateEssentialServices, advanceTick, createInitialState } from '../gameEngine';
import { advanceRivalLeague, createInitialRivalLeague } from '../rivalLeague';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import type { EssentialServiceId, GameState } from '../types';
import {
  advanceCivilizationCausality,
  causalRegistry,
  clearCausalSyncOutbox,
  createInitialCausalSyncOutbox,
  enqueueCommittedCausalResult,
  evaluateBankingChannelInfrastructure,
  executeCausalAction,
  executeGuardedBankingMutation,
  getOutboxSummary,
  loadCausalSyncOutbox,
  saveCausalSyncOutbox,
  type CausalStorageLike,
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

function createMemoryStorage(): CausalStorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

test('Offline Hardening 1: Banking causal bridge enforces infrastructure gates and rolls back reconciliation failures cleanly', () => {
  const offlineElecState = makeInfraState({ electricity: 0 });
  const elecGate = evaluateBankingChannelInfrastructure(offlineElecState, 'digital_banking');
  assert.equal(elecGate.ok, false);
  if (!elecGate.ok) {
    assert.equal(elecGate.code, 'INFRA_ELECTRICITY_OFFLINE');
  }

  let mutateCalled = false;
  const blocked = executeGuardedBankingMutation({
    state: offlineElecState,
    channel: 'digital_banking',
    actionLabel: 'atm_withdraw',
    mutate: () => {
      mutateCalled = true;
      return { ok: true };
    },
  });
  assert.equal(blocked.ok, false);
  assert.equal(mutateCalled, false, 'Infrastructure denial must block mutation before invoking handler');
  assert.equal(blocked.code, 'INFRA_ELECTRICITY_OFFLINE');
  assert.equal(blocked.state.causalEngine?.auditLog.at(-1)?.ok, false);
  assert.equal(blocked.state.causalEngine?.auditLog.at(-1)?.failureCategory, 'INFRASTRUCTURE_UNAVAILABLE');

  // Offline comms blocks interbank & wallet channels
  const offlineCommsState = makeInfraState({ communications: 0 });
  const interbankBlocked = executeGuardedBankingMutation({
    state: offlineCommsState,
    channel: 'interbank',
    actionLabel: 'transfer',
    mutate: () => ({ ok: true }),
  });
  assert.equal(interbankBlocked.ok, false);
  assert.equal(interbankBlocked.code, 'INFRA_COMMS_OFFLINE');

  // Healthy state: reconciliation failure rolls back and records POSTCONDITION_FAILED
  const healthy = makeInfraState();
  const cashBefore = { ...healthy.cash };
  const reconciledFail = executeGuardedBankingMutation({
    state: healthy,
    channel: 'wallet_payments',
    actionLabel: 'topup',
    mutate: (prev) => ({
      ok: false,
      nextState: { ...prev, cash: fromNumber(0) },
      reconciliationErrors: ['PersonalFinance:balance-projection-mismatch'],
    }),
  });
  assert.equal(reconciledFail.ok, false);
  assert.equal(reconciledFail.rolledBack, true);
  assert.equal(reconciledFail.code, 'RECONCILIATION_ROLLED_BACK');
  assert.equal(eq(reconciledFail.state.cash, cashBefore), true, 'Rollback must preserve pre-mutation balances');
  assert.equal(reconciledFail.state.causalEngine?.auditLog.at(-1)?.failureCategory, 'POSTCONDITION_FAILED');

  // Healthy commit logs approved audit entry and bumps contextVersion
  const committed = executeGuardedBankingMutation({
    state: healthy,
    channel: 'digital_banking',
    actionLabel: 'card_settings',
    idempotencyKey: 'bank-commit-01',
    mutate: (prev) => ({ ok: true, nextState: prev, message: 'Card limit updated.' }),
  });
  assert.equal(committed.ok, true);
  assert.equal(committed.code, 'BANKING_COMMITTED');
  assert.equal(committed.auditRecord.ok, true);
  assert.equal(committed.auditRecord.transactionRef, 'bank-commit-01');
  assert.ok((committed.state.causalEngine?.contextVersion ?? 0) >= 1);
});

test('Offline Hardening 2: Thrown exception inside banking mutation rolls back atomically without corrupting balances', () => {
  const healthy = makeInfraState();
  const cashBefore = { ...healthy.cash };
  const exploded = executeGuardedBankingMutation({
    state: healthy,
    channel: 'interbank',
    actionLabel: 'transfer',
    mutate: () => {
      throw new Error('Simulated rail timeout');
    },
  });
  assert.equal(exploded.ok, false);
  assert.equal(exploded.rolledBack, true);
  assert.equal(exploded.code, 'BANKING_EXCEPTION_ROLLED_BACK');
  assert.equal(eq(exploded.state.cash, cashBefore), true);
  assert.equal(exploded.state.causalEngine?.auditLog.at(-1)?.failureCategory, 'INTERNAL_ENGINE_ERROR');
});

test('Offline Hardening 3: Offline causal outbox persists across reload, rejects corruption, and survives quota failures', () => {
  const storage = createMemoryStorage();
  const state = makeInfraState();
  const committed = executeCausalAction(state, {
    actionId: 'build_essential_facility',
    payload: { serviceId: 'electricity' },
    idempotencyKey: 'persist-elec-01',
  });
  assert.equal(committed.ok, true);

  const initial = loadCausalSyncOutbox(storage);
  assert.equal(initial.entries.length, 0);

  const enq = enqueueCommittedCausalResult(initial, committed, { serviceId: 'electricity' });
  assert.equal(enq.ok, true);
  assert.equal(saveCausalSyncOutbox(enq.outbox, storage), true);

  // Simulate full browser reload reading fresh outbox from localStorage
  const reloaded = loadCausalSyncOutbox(storage);
  const summary = getOutboxSummary(reloaded);
  assert.equal(summary.total, 1);
  assert.equal(summary.pendingOffline, 1);
  assert.equal(reloaded.deviceId, initial.deviceId);
  assert.equal(reloaded.entries[0].actionId, 'build_essential_facility');

  // Re-enqueue identical key + payload after reload -> duplicate safely ignored
  const dup = enqueueCommittedCausalResult(reloaded, committed, { serviceId: 'electricity' });
  assert.equal(dup.ok, true);
  assert.equal(dup.duplicate, true);

  // Corrupted JSON fails closed to clean outbox
  storage.setItem('bv_causal_outbox_v1', '{broken-json');
  const recovered = loadCausalSyncOutbox(storage);
  assert.equal(recovered.entries.length, 0);

  // Clear works cleanly
  clearCausalSyncOutbox(storage);
  assert.equal(storage.getItem('bv_causal_outbox_v1'), null);

  // Restricted/quota-exceeded storage returns false without throwing
  const quotaStorage: CausalStorageLike = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
  const fallback = loadCausalSyncOutbox(quotaStorage);
  assert.equal(fallback.entries.length, 0);
  assert.equal(saveCausalSyncOutbox(createInitialCausalSyncOutbox('fallback-dev'), quotaStorage), false);
});

test('Offline Hardening 4: Save/load round-trip preserves causal audit log, emergent events, and deterministic continuation', () => {
  const state = makeInfraState({ electricity: 0, communications: 0 });
  const prevLeague = createInitialRivalLeague(1_700_000_000_000);
  const nextLeague = advanceRivalLeague(prevLeague, 3600, 100);

  const stepped = advanceCivilizationCausality(state, prevLeague, nextLeague, causalRegistry);
  assert.ok(stepped.processedEvents.length >= 1);
  assert.equal(eq(stepped.state.cash, state.cash), true);

  const audited = executeGuardedBankingMutation({
    state: stepped.state,
    channel: 'banking',
    actionLabel: 'account_lifecycle',
    skipInfrastructureGate: true,
    mutate: (prev) => ({ ok: true, nextState: prev, message: 'Account saved.' }),
  }).state;

  const serialized = serializeState(audited);
  const deserialized = deserializeAndMigrateState(serialized);
  assert.ok(deserialized, 'Deserialized save must be non-null');
  if (!deserialized) return;

  assert.equal(
    deserialized.causalEngine?.auditLog.length,
    audited.causalEngine?.auditLog.length,
    'Audit log must survive save/load round-trip'
  );
  assert.equal(
    deserialized.causalEngine?.eventLog.length,
    audited.causalEngine?.eventLog.length,
    'Event log must survive save/load round-trip'
  );

  // Continuing simulation after reload preserves financial invariants
  let continued = deserialized;
  for (let i = 0; i < 30; i += 1) {
    continued = advanceTick(continued, 1);
    assert.equal(isValidBN(continued.cash) && gte(continued.cash, ZERO), true);
  }
});
