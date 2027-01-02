import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, ZERO } from '../bigNum';
import {
  createInitialPersonalFinanceState,
  capturePersonalAuthorizationHold,
  capturePersonalAuthorizationTransferHold,
  getPersonalAccountAvailableBalance,
  getPersonalAccountBalance,
  releasePersonalAuthorizationHold,
  reservePersonalAuthorizationHold,
  transferPersonalFunds,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  deserializePersonalFinanceState,
  getPersonalAvailableBalance,
  getPersonalFundsBalance,
  migrateLegacyPersonalSavings,
  postPersonalCredit,
  postPersonalDebit,
  reconcilePersonalFinance,
  reversePersonalTransaction,
  serializePersonalFinanceState,
} from './core';
import { createInitialState } from '../gameEngine';
import { deserializeAndMigrateState, serializeState, SAVE_SCHEMA_VERSION } from '../saveManager';

const TEST_BANK_ACCOUNT_CODE = 'PLAYER.DEPOSIT.000001';

const creditInput = {
  personalAccountCode: TEST_BANK_ACCOUNT_CODE,
  idempotencyKey: 'test:txt:payroll:day-1',
  sourceType: 'txt-payroll' as const,
  sourceReference: 'txt:base-shift:1',
  amount: fromNumber(125.75),
  postedAt: 1_000,
  description: 'TWENTY 8 test payroll',
};

test('personal financial postings fail closed without a real deposit-account code', () => {
  const initial = createInitialPersonalFinanceState();
  const noAccountCredit = postPersonalCredit(initial, { ...creditInput, personalAccountCode: undefined });
  assert.equal(noAccountCredit.ok, false);
  assert.equal(noAccountCredit.state, initial);
  const aggregateCredit = postPersonalCredit(initial, {
    ...creditInput,
    personalAccountCode: 'PLAYER.PERSONAL_FUNDS',
  });
  assert.equal(aggregateCredit.ok, false);
  assert.equal(aggregateCredit.state, initial);
  const noAccountDebit = postPersonalDebit(initial, {
    ...creditInput,
    personalAccountCode: undefined,
    sourceType: 'founder-capital',
  });
  assert.equal(noAccountDebit.ok, false);
  assert.equal(noAccountDebit.state, initial);
});

test('personal income credit posts one balanced journal and updates the authoritative balance', () => {
  const initial = createInitialPersonalFinanceState();
  const result = postPersonalCredit(initial, creditInput);
  assert.equal(result.ok, true, result.message);
  assert.equal(result.duplicate, false);
  assert.ok(result.transaction);
  assert.equal(eq(getPersonalFundsBalance(result.state), fromNumber(125.75)), true);
  assert.equal(eq(getPersonalAvailableBalance(result.state), fromNumber(125.75)), true);
  assert.equal(result.state.transactions.length, 1);
  assert.equal(result.state.journals.length, 1);
  assert.equal(reconcilePersonalFinance(result.state).ok, true);
});

test('idempotency returns the original posting and rejects a changed payload', () => {
  const initial = createInitialPersonalFinanceState();
  const first = postPersonalCredit(initial, creditInput);
  const replay = postPersonalCredit(first.state, creditInput);
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.transaction?.transactionId, first.transaction?.transactionId);
  assert.equal(replay.state.transactions.length, 1);

  const conflict = postPersonalCredit(first.state, {
    ...creditInput,
    amount: fromNumber(126),
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.state, first.state);
  assert.equal(conflict.state.transactions.length, 1);

  const timestampConflict = postPersonalCredit(first.state, {
    ...creditInput,
    postedAt: creditInput.postedAt + 1,
  });
  assert.equal(timestampConflict.ok, false);
});

test('debits reject insufficient funds and conserve value when posted', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const rejected = postPersonalDebit(credited.state, {
    idempotencyKey: 'test:founder-capital:too-large',
    sourceType: 'founder-capital',
    sourceReference: 'test:founder-capital:too-large',
    personalAccountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(200),
    postedAt: 1_100,
    description: 'Rejected founder capital transfer',
    counterAccountCode: 'CLEARING.COMPANY_CAPITAL',
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.state, credited.state);

  const debit = postPersonalDebit(credited.state, {
    idempotencyKey: 'test:founder-capital:valid',
    sourceType: 'founder-capital',
    sourceReference: 'test:founder-capital:valid',
    personalAccountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(25.75),
    postedAt: 1_200,
    description: 'Founder capital transfer',
    counterAccountCode: 'CLEARING.COMPANY_CAPITAL',
  });
  assert.equal(debit.ok, true, debit.message);
  assert.equal(eq(getPersonalFundsBalance(debit.state), fromNumber(100)), true);
  assert.equal(reconcilePersonalFinance(debit.state).ok, true);
});

test('reversal is immutable, linked to the original and idempotent', () => {
  const credit = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const reversed = reversePersonalTransaction(credit.state, {
    idempotencyKey: 'test:reversal:payroll-day-1',
    originalTransactionId: credit.transaction!.transactionId,
    postedAt: 2_000,
    reason: 'Test correction',
  });
  assert.equal(reversed.ok, true, reversed.message);
  assert.equal(reversed.transaction?.reversalOf, credit.transaction?.transactionId);
  assert.equal(eq(getPersonalFundsBalance(reversed.state), ZERO), true);
  assert.equal(reversed.state.transactions.length, 2);
  assert.equal(reversed.state.journals.length, 2);

  const replay = reversePersonalTransaction(reversed.state, {
    idempotencyKey: 'test:reversal:payroll-day-1',
    originalTransactionId: credit.transaction!.transactionId,
    postedAt: 2_000,
    reason: 'Test correction',
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.transactions.length, 2);
  assert.equal(reconcilePersonalFinance(reversed.state).ok, true);

  const conflictingReplay = reversePersonalTransaction(reversed.state, {
    idempotencyKey: 'test:reversal:payroll-day-1',
    originalTransactionId: credit.transaction!.transactionId,
    postedAt: 2_001,
    reason: 'Different correction payload',
  });
  assert.equal(conflictingReplay.ok, false);
});

test('legacy v22 personal savings migrate once into an opening-balance journal', () => {
  const initial = createInitialPersonalFinanceState();
  const migrated = migrateLegacyPersonalSavings(initial, fromNumber(987.65), 22, 3_000);
  assert.equal(migrated.ok, true, migrated.message);
  assert.equal(eq(getPersonalFundsBalance(migrated.state), fromNumber(987.65)), true);
  assert.equal(migrated.state.migration.legacyPersonalSavingsV22.status, 'applied');
  assert.equal(migrated.state.transactions[0]?.sourceType, 'legacy-opening-balance');
  assert.equal(migrated.state.transactions[0]?.idempotencyKey, 'migration:legacy-personal-savings:v22');

  const repeated = migrateLegacyPersonalSavings(migrated.state, fromNumber(987.65), 22, 4_000);
  assert.equal(repeated.ok, true);
  assert.equal(repeated.duplicate, true);
  assert.equal(repeated.state.transactions.length, 1);
});

test('zero legacy savings records migration without creating fictitious income', () => {
  const result = migrateLegacyPersonalSavings(createInitialPersonalFinanceState(), ZERO, 22, 3_000);
  assert.equal(result.ok, true);
  assert.equal(result.state.transactions.length, 0);
  assert.equal(result.state.journals.length, 0);
  assert.equal(result.state.migration.legacyPersonalSavingsV22.status, 'applied');
  assert.equal(eq(getPersonalFundsBalance(result.state), ZERO), true);
});

test('save schema v23 migrates a v22 career balance, preserves the projection and does not repeat it', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const legacy = {
    ...serializeState({
      ...initial,
      career: { ...initial.career!, personalSavings: fromNumber(1_234.56) },
    }),
    schemaVersion: 22,
  } as Record<string, unknown>;
  delete legacy.personalFinance;

  const restored = deserializeAndMigrateState(legacy);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), fromNumber(1_234.56)), true);
  assert.equal(eq(restored.career!.personalSavings, fromNumber(1_234.56)), true);
  assert.equal(restored.personalFinance.migration.legacyPersonalSavingsV22.status, 'applied');
  assert.equal(restored.personalFinance.transactions.length, 1);

  const roundTrip = deserializeAndMigrateState(serializeState(restored));
  assert.ok(roundTrip);
  assert.equal(roundTrip.personalFinance.transactions.length, 1);
  assert.equal(eq(getPersonalFundsBalance(roundTrip.personalFinance), fromNumber(1_234.56)), true);
});

test('schema v24 refuses a missing personal ledger instead of re-migrating a projection', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const saved = { ...serializeState(initial) } as Record<string, unknown>;
  delete saved.personalFinance;
  assert.equal(deserializeAndMigrateState(saved), null);
});

test('reconciliation and deserialization reject tampered transaction amount, journal direction and migration marker', () => {
  const posted = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const tamperedAmount = serializePersonalFinanceState(posted.state);
  tamperedAmount.transactions[0].amount = { m: 999, e: 0 };
  assert.equal(deserializePersonalFinanceState(tamperedAmount), null);

  const tamperedDirection = serializePersonalFinanceState(posted.state);
  tamperedDirection.journals[0].lines[0].debit = { m: 0, e: 0 };
  tamperedDirection.journals[0].lines[0].credit = { m: 125.75, e: 0 };
  tamperedDirection.journals[0].lines[1].debit = { m: 125.75, e: 0 };
  tamperedDirection.journals[0].lines[1].credit = { m: 0, e: 0 };
  assert.equal(deserializePersonalFinanceState(tamperedDirection), null);

  const tamperedMarker = serializePersonalFinanceState(posted.state);
  tamperedMarker.migration.legacyPersonalSavingsV22.status = 'applied';
  tamperedMarker.migration.legacyPersonalSavingsV22.sourceSchemaVersion = 22;
  tamperedMarker.migration.legacyPersonalSavingsV22.sourceAmount = { m: 500, e: 0 };
  tamperedMarker.migration.legacyPersonalSavingsV22.transactionId = posted.state.transactions[0].transactionId;
  tamperedMarker.migration.legacyPersonalSavingsV22.appliedAt = 1_000;
  assert.equal(deserializePersonalFinanceState(tamperedMarker), null);
});


test('materialized personal balance is rebuilt from journals and mismatches fail reconciliation', () => {
  let state = createInitialPersonalFinanceState();
  for (let index = 0; index < 250; index += 1) {
    const posting = postPersonalCredit(state, {
      ...creditInput,
      idempotencyKey: 'scale:payroll:' + index,
      sourceReference: 'scale:payroll:' + index,
    });
    assert.equal(posting.ok, true, posting.message);
    state = posting.state;
  }
  assert.equal(reconcilePersonalFinance(state).ok, true);
  assert.equal(eq(state.postedBalance, fromNumber(125.75 * 250)), true);

  const corruptedProjection = { ...state, postedBalance: fromNumber(1) };
  const diagnostic = reconcilePersonalFinance(corruptedProjection);
  assert.equal(diagnostic.ok, false);
  assert.equal(diagnostic.balanceProjectionMismatch, true);
  assert.equal(eq(diagnostic.personalBalance, fromNumber(125.75 * 250)), true);

  const serialized = serializePersonalFinanceState(state);
  const restored = deserializePersonalFinanceState(serialized);
  assert.ok(restored);
  assert.equal(eq(restored.postedBalance, state.postedBalance), true);
  assert.equal(reconcilePersonalFinance(restored).ok, true);
});


test('legacy migration replay rejects a changed amount or source schema version', () => {
  const first = migrateLegacyPersonalSavings(
    createInitialPersonalFinanceState(),
    fromNumber(987.65),
    22,
    3_000
  );
  assert.equal(first.ok, true, first.message);

  const exactReplay = migrateLegacyPersonalSavings(first.state, fromNumber(987.65), 22, 4_000);
  assert.equal(exactReplay.ok, true);
  assert.equal(exactReplay.duplicate, true);

  const amountConflict = migrateLegacyPersonalSavings(first.state, fromNumber(987.66), 22, 4_000);
  assert.equal(amountConflict.ok, false);
  assert.equal(amountConflict.state, first.state);

  const versionConflict = migrateLegacyPersonalSavings(first.state, fromNumber(987.65), 21, 4_000);
  assert.equal(versionConflict.ok, false);
  assert.equal(versionConflict.state, first.state);

  const zero = migrateLegacyPersonalSavings(createInitialPersonalFinanceState(), ZERO, 22, 3_000);
  assert.equal(zero.ok, true);
  const zeroReplay = migrateLegacyPersonalSavings(zero.state, ZERO, 22, 4_000);
  assert.equal(zeroReplay.ok, true);
  assert.equal(zeroReplay.duplicate, true);
  const zeroConflict = migrateLegacyPersonalSavings(zero.state, fromNumber(1), 22, 4_000);
  assert.equal(zeroConflict.ok, false);
});


test('authorization holds reserve availability without changing posted wealth and are idempotent', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const reserved = reservePersonalAuthorizationHold(credited.state, {
    idempotencyKey: 'card-auth:hold-001',
    sourceReference: 'card-auth-001',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(80),
    reservedAt: 2_000,
    expiresAt: 302_000,
  });
  assert.equal(reserved.ok, true, reserved.message);
  assert.equal(eq(getPersonalFundsBalance(reserved.state), fromNumber(125.75)), true);
  assert.equal(eq(getPersonalAvailableBalance(reserved.state), fromNumber(45.75)), true);
  assert.equal(eq(getPersonalAccountAvailableBalance(reserved.state, TEST_BANK_ACCOUNT_CODE), fromNumber(45.75)), true);
  assert.equal(reconcilePersonalFinance(reserved.state).ok, true);

  const replay = reservePersonalAuthorizationHold(reserved.state, {
    idempotencyKey: 'card-auth:hold-001',
    sourceReference: 'card-auth-001',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(80),
    reservedAt: 2_000,
    expiresAt: 302_000,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);

  const conflict = reservePersonalAuthorizationHold(reserved.state, {
    idempotencyKey: 'card-auth:hold-001',
    sourceReference: 'card-auth-001',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(81),
    reservedAt: 2_000,
    expiresAt: 302_000,
  });
  assert.equal(conflict.ok, false);

  const blockedDebit = postPersonalDebit(reserved.state, {
    idempotencyKey: 'test:debit:spend-held-funds',
    sourceType: 'founder-capital',
    sourceReference: 'test:debit:spend-held-funds',
    personalAccountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(50),
    postedAt: 2_100,
    description: 'Must not spend reserved funds',
  });
  assert.equal(blockedDebit.ok, false);
  assert.equal(blockedDebit.state, reserved.state);
});

test('authorization capture posts once, releases any unused hold, and preserves reconciliation', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const reserved = reservePersonalAuthorizationHold(credited.state, {
    idempotencyKey: 'card-auth:hold-002',
    sourceReference: 'card-auth-002',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(80),
    reservedAt: 2_000,
    expiresAt: 302_000,
  });
  assert.equal(reserved.ok, true);
  const captured = capturePersonalAuthorizationHold(reserved.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'card-capture:002',
    amount: fromNumber(75),
    postedAt: 3_000,
    description: 'Simulated debit-card purchase',
    counterAccountCode: 'CLEARING.CARD_MERCHANT',
  });
  assert.equal(captured.ok, true, captured.message);
  assert.equal(captured.duplicate, false);
  assert.equal(eq(getPersonalFundsBalance(captured.state), fromNumber(50.75)), true);
  assert.equal(eq(getPersonalAvailableBalance(captured.state), fromNumber(50.75)), true);
  assert.equal(captured.state.authorizationHolds[0].status, 'CAPTURED');
  assert.equal(captured.state.authorizationHolds[0].capturedTransactionId, captured.transaction?.transactionId);
  assert.equal(reconcilePersonalFinance(captured.state).ok, true);

  const replay = capturePersonalAuthorizationHold(captured.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'card-capture:002',
    amount: fromNumber(75),
    postedAt: 3_000,
    description: 'Simulated debit-card purchase',
    counterAccountCode: 'CLEARING.CARD_MERCHANT',
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.transactions.length, captured.state.transactions.length);
});

test('authorization release is idempotent and restores availability without a ledger posting', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const reserved = reservePersonalAuthorizationHold(credited.state, {
    idempotencyKey: 'card-auth:hold-003',
    sourceReference: 'card-auth-003',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(100),
    reservedAt: 2_000,
    expiresAt: 302_000,
  });
  const released = releasePersonalAuthorizationHold(reserved.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'card-reversal:003',
    resolvedAt: 3_000,
    status: 'RELEASED',
  });
  assert.equal(released.ok, true, released.message);
  assert.equal(eq(getPersonalAvailableBalance(released.state), fromNumber(125.75)), true);
  assert.equal(released.state.transactions.length, credited.state.transactions.length);
  const replay = releasePersonalAuthorizationHold(released.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'card-reversal:003',
    resolvedAt: 3_000,
    status: 'RELEASED',
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(reconcilePersonalFinance(released.state).ok, true);
});

test('personal cash-on-hand is a ledger account and does not create a second wealth balance', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const moved = transferPersonalFunds(credited.state, {
    idempotencyKey: 'atm-test:cash-on-hand',
    sourceType: 'atm-withdrawal',
    sourceReference: 'atm-test-001',
    fromAccountCode: TEST_BANK_ACCOUNT_CODE,
    toAccountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
    amount: fromNumber(25),
    postedAt: 2_000,
    description: 'Simulated ATM cash withdrawal',
  });
  assert.equal(moved.ok, true, moved.message);
  assert.equal(eq(getPersonalFundsBalance(moved.state), fromNumber(125.75)), true);
  assert.equal(eq(getPersonalAccountBalance(moved.state, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(25)), true);
  assert.equal(eq(getPersonalAccountAvailableBalance(moved.state, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(25)), true);
  assert.equal(reconcilePersonalFinance(moved.state).ok, true);
});

test('personal finance v1 saves migrate to v2 with no active authorization holds', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const raw = serializePersonalFinanceState(credited.state) as unknown as Record<string, unknown>;
  raw.version = 1;
  delete raw.authorizationHolds;
  const restored = deserializePersonalFinanceState(raw);
  assert.ok(restored);
  assert.equal(restored.version, 2);
  assert.equal(restored.authorizationHolds.length, 0);
  assert.equal(eq(getPersonalFundsBalance(restored), fromNumber(125.75)), true);
  assert.equal(reconcilePersonalFinance(restored).ok, true);
});

test('personal finance v2 save rejects a missing authorization-hold collection', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), creditInput);
  const raw = serializePersonalFinanceState(credited.state) as unknown as Record<string, unknown>;
  delete raw.authorizationHolds;
  assert.equal(deserializePersonalFinanceState(raw), null);
});

test('ATM authorization capture transfers reserved funds between personal ledger accounts exactly once', () => {
  const credited = postPersonalCredit(createInitialPersonalFinanceState(), {
    ...creditInput,
    amount: fromNumber(100),
    idempotencyKey: 'test:atm:hold-credit',
    sourceReference: 'test:atm:hold-credit',
  });
  const reserved = reservePersonalAuthorizationHold(credited.state, {
    idempotencyKey: 'test:atm:hold-reserve',
    sourceReference: 'atm:test:001',
    accountCode: TEST_BANK_ACCOUNT_CODE,
    amount: fromNumber(75),
    reservedAt: 2_000,
    expiresAt: 62_000,
  });
  assert.equal(reserved.ok, true);
  const captured = capturePersonalAuthorizationTransferHold(reserved.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'test:atm:hold-capture',
    amount: fromNumber(70),
    postedAt: 3_000,
    description: 'ATM cash transfer test',
    destinationAccountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
    sourceType: 'atm-withdrawal',
  });
  assert.equal(captured.ok, true, captured.message);
  assert.equal(eq(getPersonalFundsBalance(captured.state), fromNumber(100)), true);
  assert.equal(eq(getPersonalAccountBalance(captured.state, TEST_BANK_ACCOUNT_CODE), fromNumber(30)), true);
  assert.equal(eq(getPersonalAccountBalance(captured.state, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(70)), true);
  assert.equal(eq(getPersonalAvailableBalance(captured.state), fromNumber(100)), true);
  assert.equal(captured.state.authorizationHolds[0].status, 'CAPTURED');
  assert.equal(captured.state.authorizationHolds[0].capturedTransactionId, captured.transaction?.transactionId);
  assert.equal(reconcilePersonalFinance(captured.state).ok, true);

  const replay = capturePersonalAuthorizationTransferHold(captured.state, {
    holdId: reserved.hold!.id,
    idempotencyKey: 'test:atm:hold-capture',
    amount: fromNumber(70),
    postedAt: 3_000,
    description: 'ATM cash transfer test',
    destinationAccountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
    sourceType: 'atm-withdrawal',
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.transactions.length, captured.state.transactions.length);
});
