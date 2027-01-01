import assert from 'node:assert/strict';
import test from 'node:test';
import { eq, fromNumber, ZERO } from '../bigNum';
import { createInitialState } from '../gameEngine';
import {
  postPersonalCredit,
  getPersonalFundsBalance,
  getPersonalAccountBalance,
  reconcilePersonalFinance,
} from './core';
import {
  BANK_ACCOUNT_PRODUCTS,
  BANK_INSTITUTIONS,
  closeBankAccount,
  createInitialBankingState,
  deserializeBankingState,
  getBankAccountBalance,
  getBankAccountStatement,
  getTotalBankDepositBalance,
  openBankAccount,
  reconcileBanking,
  resolvePrimaryReceivingAccountCode,
  serializeBankingState,
  setBankAccountStatus,
  setPrimaryReceivingAccount,
  transferBankAccountFunds,
} from './banking';
import { deserializeAndMigrateState, serializeState, SAVE_SCHEMA_VERSION } from '../saveManager';

const NOW = Date.UTC(2026, 5, 1, 8, 0, 0);
const product = (institutionId: string, suffix: 'basic-savings' | 'transaction' = 'basic-savings') =>
  BANK_ACCOUNT_PRODUCTS.find((item) => item.id === institutionId + '.' + suffix)!;

function fundedState(amount = 987.65) {
  const initial = createInitialState(NOW);
  const posting = postPersonalCredit(initial.personalFinance, {
    idempotencyKey: 'phase2-test-income',
    sourceType: 'txt-payroll',
    sourceReference: 'phase2-test-income',
    amount: fromNumber(amount),
    postedAt: NOW,
    description: 'Test personal opening income',
  });
  assert.equal(posting.ok, true, posting.message);
  return { ...initial, personalFinance: posting.state };
}

function openFirstAccount(amount = 987.65) {
  const state = fundedState(amount);
  const result = openBankAccount(state.personalFinance, state.banking!, {
    idempotencyKey: 'open-first-bca',
    institutionId: 'bca',
    productId: product('bca').id,
    postedAt: NOW + 1000,
    consentAccepted: true,
  });
  assert.equal(result.ok, true, result.message);
  assert.ok(result.account);
  return { state: { ...state, personalFinance: result.personalFinance, banking: result.banking }, account: result.account! };
}

test('catalog exposes distinct Indonesian bank identities and simulation-only generic products', () => {
  assert.ok(BANK_INSTITUTIONS.some((item) => item.id === 'bca'));
  assert.ok(BANK_INSTITUTIONS.some((item) => item.id === 'bsi' && item.institutionType === 'ISLAMIC'));
  assert.equal(BANK_ACCOUNT_PRODUCTS.length, BANK_INSTITUTIONS.length * 2);
  assert.ok(BANK_ACCOUNT_PRODUCTS.every((item) => item.currency === 'USD' &&
    item.openingFeeUsd === 0 && item.monthlyMaintenanceFeeUsd === 0));
});

test('first bank account reclassifies the whole legacy balance without changing player wealth', () => {
  const state = fundedState(987.65);
  const wealthBefore = getPersonalFundsBalance(state.personalFinance);
  const opened = openBankAccount(state.personalFinance, state.banking!, {
    idempotencyKey: 'open-first-bca',
    institutionId: 'bca',
    productId: product('bca').id,
    postedAt: NOW + 1000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const account = opened.account!;
  assert.equal(eq(getPersonalFundsBalance(opened.personalFinance), wealthBefore), true);
  assert.equal(eq(getBankAccountBalance(opened.personalFinance, account), fromNumber(987.65)), true);
  assert.equal(eq(getPersonalAccountBalance(opened.personalFinance, 'PLAYER.PERSONAL_FUNDS'), ZERO), true);
  assert.equal(opened.banking.legacyFundsMigration.status, 'applied');
  assert.equal(reconcilePersonalFinance(opened.personalFinance).ok, true);
  assert.equal(reconcileBanking(opened.banking, opened.personalFinance).ok, true);

  const repeated = openBankAccount(opened.personalFinance, opened.banking, {
    idempotencyKey: 'open-first-bca',
    institutionId: 'bca',
    productId: product('bca').id,
    postedAt: NOW + 1000,
    consentAccepted: true,
  });
  assert.equal(repeated.ok, true, repeated.message);
  assert.equal(repeated.duplicate, true);
  assert.equal(repeated.personalFinance.transactions.length, opened.personalFinance.transactions.length);
});

test('zero legacy funds create a bank account without inventing an opening deposit', () => {
  const initial = createInitialState(NOW);
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'open-zero-bri',
    institutionId: 'bri',
    productId: product('bri').id,
    postedAt: NOW,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  assert.equal(opened.personalFinance.transactions.length, 0);
  assert.equal(opened.banking.legacyFundsMigration.transactionId, null);
  assert.equal(eq(getBankAccountBalance(opened.personalFinance, opened.account!), ZERO), true);
  assert.equal(reconcileBanking(opened.banking, opened.personalFinance).ok, true);
});

test('new accounts have no copied balance and internal transfer keeps total wealth constant', () => {
  const first = openFirstAccount(700);
  const secondResult = openBankAccount(first.state.personalFinance, first.state.banking!, {
    idempotencyKey: 'open-second-bca',
    institutionId: 'bca',
    productId: product('bca', 'transaction').id,
    postedAt: NOW + 2000,
    consentAccepted: true,
  });
  assert.equal(secondResult.ok, true, secondResult.message);
  const second = secondResult.account!;
  assert.equal(eq(getBankAccountBalance(secondResult.personalFinance, second), ZERO), true);

  const before = getPersonalFundsBalance(secondResult.personalFinance);
  const moved = transferBankAccountFunds(secondResult.personalFinance, secondResult.banking, {
    idempotencyKey: 'test-transfer-01',
    fromAccountId: first.account.id,
    toAccountId: second.id,
    amount: fromNumber(150),
    postedAt: NOW + 3000,
    description: 'Move funds to second account',
  });
  assert.equal(moved.ok, true, moved.message);
  assert.equal(eq(getPersonalFundsBalance(moved.personalFinance), before), true);
  assert.equal(eq(getBankAccountBalance(moved.personalFinance, first.account), fromNumber(550)), true);
  assert.equal(eq(getBankAccountBalance(moved.personalFinance, second), fromNumber(150)), true);
  assert.equal(reconcilePersonalFinance(moved.personalFinance).ok, true);
  assert.equal(reconcileBanking(moved.banking, moved.personalFinance).ok, true);
  assert.equal(eq(getTotalBankDepositBalance(moved.personalFinance, moved.banking), before), true);

  const replay = transferBankAccountFunds(moved.personalFinance, moved.banking, {
    idempotencyKey: 'test-transfer-01',
    fromAccountId: first.account.id,
    toAccountId: second.id,
    amount: fromNumber(150),
    postedAt: NOW + 3000,
    description: 'Move funds to second account',
  });
  assert.equal(replay.ok, true, replay.message);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.personalFinance.transactions.length, moved.personalFinance.transactions.length);
});

test('statements are derived from posted journal lines and reconcile with account balances', () => {
  const first = openFirstAccount(500);
  const primaryCode = first.account.ledgerAccountCode;
  const income = postPersonalCredit(first.state.personalFinance, {
    personalAccountCode: primaryCode,
    idempotencyKey: 'banked-txt-payroll',
    sourceType: 'txt-payroll',
    sourceReference: 'banked-txt-payroll',
    amount: fromNumber(75),
    postedAt: NOW + 10_000,
    description: 'Salary credited to selected bank account',
  });
  assert.equal(income.ok, true, income.message);
  const state = { ...first.state, personalFinance: income.state };
  const statement = getBankAccountStatement(state.personalFinance, state.banking!, first.account.id);
  assert.ok(statement);
  assert.equal(statement.lines.length, 2);
  assert.equal(eq(statement.openingBalance, ZERO), true);
  assert.equal(eq(statement.closingBalance, fromNumber(575)), true);
  assert.equal(eq(statement.closingBalance, getBankAccountBalance(state.personalFinance, first.account)), true);
  assert.equal(statement.lines[0].sourceType, 'bank-account-migration');
  assert.equal(statement.lines[1].sourceType, 'txt-payroll');
});

test('primary receiving account resolver routes income to selected active bank account', () => {
  const first = openFirstAccount(100);
  const second = openBankAccount(first.state.personalFinance, first.state.banking!, {
    idempotencyKey: 'open-second-bri',
    institutionId: 'bri',
    productId: product('bri', 'transaction').id,
    postedAt: NOW + 2000,
    consentAccepted: true,
  });
  assert.equal(second.ok, true, second.message);
  assert.equal(resolvePrimaryReceivingAccountCode(first.state.banking), first.account.ledgerAccountCode);
  const switched = setPrimaryReceivingAccount(second.personalFinance, second.banking, second.account!.id);
  assert.equal(switched.ok, true, switched.message);
  assert.equal(resolvePrimaryReceivingAccountCode(switched.banking), second.account!.ledgerAccountCode);
  assert.equal(resolvePrimaryReceivingAccountCode(undefined), 'PLAYER.PERSONAL_FUNDS');
  const frozenPrimary = setBankAccountStatus(switched.personalFinance, switched.banking, second.account!.id, 'FROZEN');
  assert.equal(frozenPrimary.ok, false);
});

test('account status and closure rules protect the receiving account and residual deposits', () => {
  const first = openFirstAccount(300);
  const second = openBankAccount(first.state.personalFinance, first.state.banking!, {
    idempotencyKey: 'open-second-bca-for-close',
    institutionId: 'bca',
    productId: product('bca', 'transaction').id,
    postedAt: NOW + 2000,
    consentAccepted: true,
  });
  assert.equal(second.ok, true, second.message);
  const switched = setPrimaryReceivingAccount(second.personalFinance, second.banking, second.account!.id);
  assert.equal(switched.ok, true);
  const frozen = setBankAccountStatus(switched.personalFinance, switched.banking, first.account.id, 'FROZEN');
  assert.equal(frozen.ok, true, frozen.message);
  const unfrozen = setBankAccountStatus(frozen.personalFinance, frozen.banking, first.account.id, 'ACTIVE');
  assert.equal(unfrozen.ok, true, unfrozen.message);
  const notEmpty = closeBankAccount(unfrozen.personalFinance, unfrozen.banking, first.account.id, NOW + 4000);
  assert.equal(notEmpty.ok, false);

  const moved = transferBankAccountFunds(unfrozen.personalFinance, unfrozen.banking, {
    idempotencyKey: 'move-before-close',
    fromAccountId: first.account.id,
    toAccountId: second.account!.id,
    amount: fromNumber(300),
    postedAt: NOW + 5000,
  });
  assert.equal(moved.ok, true, moved.message);
  const closed = closeBankAccount(moved.personalFinance, moved.banking, first.account.id, NOW + 6000);
  assert.equal(closed.ok, true, closed.message);
  assert.equal(closed.account?.status, 'CLOSED');
  assert.equal(reconcileBanking(closed.banking, closed.personalFinance).ok, true);
});

test('banking state serializes and rejects tampered account identity metadata', () => {
  const first = openFirstAccount();
  const raw = serializeBankingState(first.state.banking!);
  assert.ok(deserializeBankingState(raw));
  const tampered = structuredClone(raw);
  tampered.accounts[0].ledgerAccountCode = 'PLAYER.PERSONAL_FUNDS';
  assert.equal(deserializeBankingState(tampered), null);
});

test('v23 saves acquire an empty banking registry without altering old personal funds', () => {
  const state = fundedState(444.25);
  const save = serializeState(state);
  const legacy = { ...save, schemaVersion: 23 } as Record<string, unknown>;
  delete legacy.banking;
  const restored = deserializeAndMigrateState(legacy);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.banking?.accounts.length, 0);
  assert.equal(restored.banking?.legacyFundsMigration.status, 'pending');
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), fromNumber(444.25)), true);
  assert.equal(eq(restored.career!.personalSavings, fromNumber(444.25)), true);
  assert.equal(reconcileBanking(restored.banking!, restored.personalFinance).ok, true);
});


test('v24 save round-trips opened bank accounts, ledger balances and statements', () => {
  const first = openFirstAccount(345.67);
  const second = openBankAccount(first.state.personalFinance, first.state.banking!, {
    idempotencyKey: 'open-second-for-save-roundtrip',
    institutionId: 'bca',
    productId: product('bca', 'transaction').id,
    postedAt: NOW + 2000,
    consentAccepted: true,
  });
  assert.equal(second.ok, true, second.message);

  const transfer = transferBankAccountFunds(second.personalFinance, second.banking, {
    idempotencyKey: 'save-roundtrip-transfer',
    fromAccountId: first.account.id,
    toAccountId: second.account!.id,
    amount: fromNumber(100),
    postedAt: NOW + 3000,
    description: 'Save round-trip acceptance transfer',
  });
  assert.equal(transfer.ok, true, transfer.message);
  const beforeWealth = getPersonalFundsBalance(transfer.personalFinance);
  const beforeFirst = getBankAccountBalance(transfer.personalFinance, first.account);
  const beforeSecond = getBankAccountBalance(transfer.personalFinance, second.account!);
  const beforeStatement = getBankAccountStatement(
    transfer.personalFinance,
    transfer.banking,
    first.account.id
  );
  const beforeSerialized = serializeState({
    ...first.state,
    personalFinance: transfer.personalFinance,
    banking: transfer.banking,
  });

  const restored = deserializeAndMigrateState(beforeSerialized);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.banking?.accounts.length, 2);
  assert.equal(restored.banking?.primaryReceivingAccountId, first.account.id);
  assert.equal(restored.banking?.legacyFundsMigration.status, 'applied');
  assert.equal(
    restored.banking?.legacyFundsMigration.transactionId,
    transfer.banking.legacyFundsMigration.transactionId
  );
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), beforeWealth), true);
  assert.equal(
    eq(getBankAccountBalance(restored.personalFinance, restored.banking!.accounts[0]), beforeFirst),
    true
  );
  assert.equal(
    eq(getBankAccountBalance(restored.personalFinance, restored.banking!.accounts[1]), beforeSecond),
    true
  );
  assert.equal(reconcilePersonalFinance(restored.personalFinance).ok, true);
  assert.equal(reconcileBanking(restored.banking!, restored.personalFinance).ok, true);

  const afterStatement = getBankAccountStatement(
    restored.personalFinance,
    restored.banking!,
    first.account.id
  );
  assert.ok(beforeStatement);
  assert.ok(afterStatement);
  assert.equal(afterStatement.lines.length, beforeStatement.lines.length);
  assert.equal(eq(afterStatement.closingBalance, beforeStatement.closingBalance), true);
});
