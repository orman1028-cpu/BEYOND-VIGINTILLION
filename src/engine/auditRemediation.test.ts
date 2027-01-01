import assert from 'node:assert/strict';
import test from 'node:test';
import { toNumberClamped } from './bigNum';
import { buildLegacyV29SaveFixture } from './fixtures/phase0Baseline';
import { createInitialState } from './gameEngine';
import { computeEconomy } from './economy';
import {
  computePayloadHash,
  createInitialOutboxState,
  queueOfflineCommand,
  BPE_OUTBOX_MAX_COMMANDS,
} from './finance/offlineOutbox';
import {
  LEGACY_FOOD_BUCKET_ID,
  LEGACY_HEALTHCARE_BUCKET_ID,
  computePayloadChecksum,
  migrateV29PayloadToV30,
  restoreV30Candidate,
  serializeV30Candidate,
} from './migrations/migrateV29ToV30';
import { serializeState } from './saveManager';
import { evaluateStrategicAdvice } from './strategicAdvisor';

test('serializeV30Candidate handles live BigInt finance fields and round-trips idempotently', () => {
  const original = buildLegacyV29SaveFixture();
  const raw = JSON.stringify(serializeState(original));
  const checksum = computePayloadChecksum(raw);

  const first = migrateV29PayloadToV30(raw, { expectedChecksum: checksum });
  assert.equal(first.ok, true);
  if (!first.ok) return;

  const encodedV30 = serializeV30Candidate(first.candidate);
  assert.equal(typeof encodedV30, 'string');

  const second = migrateV29PayloadToV30(encodedV30);
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.idempotentReuse, true);
  assert.deepEqual(second.candidate.supplyFlowV30, first.candidate.supplyFlowV30);
  assert.equal(
    toNumberClamped(second.candidate.data.cash),
    toNumberClamped(first.candidate.data.cash)
  );

  const restored = restoreV30Candidate(encodedV30);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, 30);
  assert.ok(
    Math.abs(toNumberClamped(restored.supplyFlowV30.products[LEGACY_FOOD_BUCKET_ID].warehouseUnits) - 2400) < 1e-9
  );
  assert.ok(
    Math.abs(toNumberClamped(restored.supplyFlowV30.products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits) - 920) < 1e-9
  );
});

test('offline outbox computePayloadHash resists delimiter and type collisions', () => {
  const h1 = computePayloadHash({ a: '1|b:2' });
  const h2 = computePayloadHash({ a: '1', b: '2' });
  assert.notEqual(h1, h2);

  const hNum = computePayloadHash({ amount: 100 });
  const hStr = computePayloadHash({ amount: '100' });
  assert.notEqual(hNum, hStr);

  const hOrder1 = computePayloadHash({ a: 1, b: 2 });
  const hOrder2 = computePayloadHash({ b: 2, a: 1 });
  assert.equal(hOrder1, hOrder2);
});

test('offline outbox commandId remains unique when capped at max capacity within same millisecond', () => {
  let outbox = createInitialOutboxState();
  for (let i = 0; i < BPE_OUTBOX_MAX_COMMANDS; i += 1) {
    const res = queueOfflineCommand({
      outbox,
      idempotencyKey: `idem-${i}`,
      commandType: 'TRANSFER',
      accountCode: 'PERS.CHK',
      reservedAmountMinor: 1n,
      currencyCode: 'USD',
      availableMinor: 1_000_000n,
      payload: { idx: i },
      nowMs: 1_000,
    });
    assert.equal(res.ok, true);
    outbox = res.outbox;
  }
  assert.equal(outbox.commands.length, BPE_OUTBOX_MAX_COMMANDS);

  const extraA = queueOfflineCommand({
    outbox,
    idempotencyKey: 'idem-cap-a',
    commandType: 'TRANSFER',
    accountCode: 'PERS.CHK',
    reservedAmountMinor: 1n,
    currencyCode: 'USD',
    availableMinor: 1_000_000n,
    payload: { idx: 'a' },
    nowMs: 9_999,
  });
  assert.equal(extraA.ok, true);

  const extraB = queueOfflineCommand({
    outbox: extraA.outbox,
    idempotencyKey: 'idem-cap-b',
    commandType: 'TRANSFER',
    accountCode: 'PERS.CHK',
    reservedAmountMinor: 1n,
    currencyCode: 'USD',
    availableMinor: 1_000_000n,
    payload: { idx: 'b' },
    nowMs: 9_999,
  });
  assert.equal(extraB.ok, true);
  assert.notEqual(extraA.command?.commandId, extraB.command?.commandId);
});

test('strategic advisor early-game copy uses earned capital terminology rather than Mint', () => {
  const state = createInitialState(Date.UTC(2026, 11, 31, 9, 0, 0));
  const economy = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, economy);
  assert.equal(advice.primary.id, 'seed-wealth-core');
  assert.equal(/\bMint\b/i.test(advice.primary.title), false);
  assert.equal(/\bMint\b/i.test(advice.primary.description), false);
});
