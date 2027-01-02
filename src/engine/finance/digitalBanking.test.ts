import assert from 'node:assert/strict';
import test from 'node:test';
import { eq, fromNumber } from '../bigNum';
import { advanceTick, createInitialState } from '../gameEngine';
import {
  createInitialBankingState,
  getBankAccountBalance,
  openBankAccount,
  reconcileBanking,
} from './banking';
import {
  createInitialPersonalFinanceState,
  getPersonalAccountBalance,
  getPersonalAvailableBalance,
  getPersonalFundsBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  postPersonalCredit,
  reconcilePersonalFinance,
} from './core';
import {
  authorizeCardPayment,
  captureCardAuthorization,
  createInitialDigitalBankingState,
  depositAtm,
  deserializeDigitalBankingState,
  issueDebitCard,
  setDebitCardStatus,
  expireDebitCards,
  reconcileDigitalBanking,
  reverseCardAuthorization,
  serializeDigitalBankingState,
  selectExactCashBreakdown,
  setSimulatedCardPin,
  setAtmTerminalStatus,
  restockAtmCash,
  withdrawAtm,
} from './digitalBanking';
import { deserializeAndMigrateState, SAVE_SCHEMA_VERSION, serializeState } from '../saveManager';

const NOW = Date.UTC(2026, 11, 27, 8, 0, 0);

function setupBankedPlayer(amountUsd = 2_500) {
  const initial = createInitialState(NOW);
  const banking = openBankAccount(initial.personalFinance, initial.banking ?? createInitialBankingState(), {
    idempotencyKey: 'phase3-fixture-account',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: NOW + 1,
    consentAccepted: true,
  });
  assert.equal(banking.ok, true, banking.message);
  const credit = amountUsd > 0
    ? postPersonalCredit(banking.personalFinance, {
      idempotencyKey: 'phase3-fixture-income',
      sourceType: 'txt-payroll',
      sourceReference: 'phase3-fixture-income',
      personalAccountCode: banking.account!.ledgerAccountCode,
      amount: fromNumber(amountUsd),
      postedAt: NOW + 2,
      description: 'Phase 3 test income',
    })
    : { ok: true as const, state: banking.personalFinance, message: 'No opening funds.' };
  assert.equal(credit.ok, true, credit.message);
  const digital = createInitialDigitalBankingState();
  assert.equal(reconcileBanking(banking.banking, credit.state).ok, true);
  assert.equal(reconcileDigitalBanking(digital, banking.banking, credit.state).ok, true);
  return {
    personalFinance: credit.state,
    banking: banking.banking,
    digital,
    account: banking.account!,
  };
}

function issuePinCard(amountUsd = 2_500) {
  const fixture = setupBankedPlayer(amountUsd);
  const issued = issueDebitCard(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'phase3-issue-card',
    accountId: fixture.account.id,
    scheme: 'GPN_SIM',
    type: 'VIRTUAL',
    issuedAt: NOW + 2,
  });
  assert.equal(issued.ok, true, issued.message);
  const pin = setSimulatedCardPin(issued.personalFinance, issued.state, issued.card!.id, '4826', NOW + 3);
  assert.equal(pin.ok, true, pin.message);
  return { ...fixture, digital: pin.state, card: pin.card! };
}

test('initial digital banking registry has reconciled simulation ATMs and no player funds', () => {
  const fixture = setupBankedPlayer(0);
  assert.equal(fixture.digital.cards.length, 0);
  assert.equal(fixture.digital.terminals.length, 4);
  assert.equal(reconcileDigitalBanking(fixture.digital, fixture.banking, fixture.personalFinance).ok, true);
});

test('Phase 3 save with Digital Banking v1 migrates to shared ATM networks without changing balances', () => {
  const fixture = setupBankedPlayer(0);
  const state = {
    ...createInitialState(NOW),
    personalFinance: fixture.personalFinance,
    banking: fixture.banking,
    digitalBanking: fixture.digital,
  };
  const raw = serializeState(state) as unknown as Record<string, unknown>;
  raw.schemaVersion = 25;
  delete raw.interbank;
  const oldDigital = raw.digitalBanking as Record<string, unknown>;
  oldDigital.version = 1;
  oldDigital.terminals = (oldDigital.terminals as Record<string, unknown>[])
    .filter((terminal) => terminal.id === 'atm-bv-central-001' || terminal.id === 'atm-bv-harbour-002')
    .map((terminal) => {
      const oldTerminal = { ...terminal };
      delete oldTerminal.networkId;
      delete oldTerminal.acquirerInstitutionId;
      delete oldTerminal.sharedNetworkFeeUsd;
      return oldTerminal;
    });

  const beforeWealth = getPersonalFundsBalance(fixture.personalFinance);
  const restored = deserializeAndMigrateState(raw);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.interbank?.instructions.length, 0);
  assert.equal(restored.interbank?.participants.length, 8);
  assert.equal(restored.digitalBanking?.terminals.length, 4);
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), beforeWealth), true);
  assert.equal(reconcileDigitalBanking(
    restored.digitalBanking!,
    restored.banking!,
    restored.personalFinance
  ).ok, true);
});

test('debit card issuance and PIN configuration are idempotent and store no raw PIN', () => {
  const fixture = setupBankedPlayer();
  const issued = issueDebitCard(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'issue-card-idempotent',
    accountId: fixture.account.id,
    scheme: 'BV_SIM',
    type: 'VIRTUAL',
    issuedAt: NOW + 1,
  });
  assert.equal(issued.ok, true, issued.message);
  const replay = issueDebitCard(fixture.personalFinance, fixture.banking, issued.state, {
    idempotencyKey: 'issue-card-idempotent',
    accountId: fixture.account.id,
    scheme: 'BV_SIM',
    type: 'VIRTUAL',
    issuedAt: NOW + 1,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  const configured = setSimulatedCardPin(replay.personalFinance, replay.state, issued.card!.id, '7319', NOW + 2);
  assert.equal(configured.ok, true);
  assert.ok(configured.card?.pinVerifierHash);
  assert.equal(configured.card?.pinVerifierHash?.includes('7319'), false);
  assert.equal(reconcileDigitalBanking(configured.state, fixture.banking, configured.personalFinance).ok, true);
});

test('authorization hold reduces available funds without debiting posted balance; capture posts exactly once', () => {
  const fixture = issuePinCard(500);
  const beforePosted = getPersonalFundsBalance(fixture.personalFinance);
  const authorized = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'merchant-auth-001',
    cardId: fixture.card.id,
    merchantId: 'merchant-simulation-001',
    amount: fromNumber(120),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 10 * 60_000,
  });
  assert.equal(authorized.ok, true, authorized.message);
  assert.equal(authorized.authorization?.status, 'AUTHORIZED');
  assert.equal(eq(getPersonalFundsBalance(authorized.personalFinance), beforePosted), true);
  assert.equal(eq(getPersonalAvailableBalance(authorized.personalFinance), fromNumber(380)), true);
  assert.equal(reconcilePersonalFinance(authorized.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(authorized.state, fixture.banking, authorized.personalFinance).ok, true);

  const captured = captureCardAuthorization(authorized.personalFinance, authorized.state, {
    authorizationId: authorized.authorization!.id,
    idempotencyKey: 'merchant-capture-001',
    amount: fromNumber(110),
    capturedAt: NOW + 20,
  });
  assert.equal(captured.ok, true, captured.message);
  assert.equal(captured.authorization?.status, 'CAPTURED');
  assert.equal(eq(getPersonalFundsBalance(captured.personalFinance), fromNumber(390)), true);
  assert.equal(eq(getPersonalAvailableBalance(captured.personalFinance), fromNumber(390)), true);
  const replay = captureCardAuthorization(captured.personalFinance, captured.state, {
    authorizationId: authorized.authorization!.id,
    idempotencyKey: 'merchant-capture-001',
    amount: fromNumber(110),
    capturedAt: NOW + 20,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.personalFinance.transactions.length, captured.personalFinance.transactions.length);
  assert.equal(reconcilePersonalFinance(captured.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(captured.state, fixture.banking, captured.personalFinance).ok, true);
});

test('reversal releases an authorization hold and duplicate authorization cannot reserve twice', () => {
  const fixture = issuePinCard(250);
  const authorized = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'merchant-auth-reverse',
    cardId: fixture.card.id,
    merchantId: 'merchant-simulation-002',
    amount: fromNumber(75),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  const duplicate = authorizeCardPayment(authorized.personalFinance, fixture.banking, authorized.state, {
    idempotencyKey: 'merchant-auth-reverse',
    cardId: fixture.card.id,
    merchantId: 'merchant-simulation-002',
    amount: fromNumber(75),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  const reversed = reverseCardAuthorization(authorized.personalFinance, authorized.state, {
    authorizationId: authorized.authorization!.id,
    idempotencyKey: 'merchant-reversal-001',
    reversedAt: NOW + 20,
  });
  assert.equal(reversed.ok, true, reversed.message);
  assert.equal(reversed.authorization?.status, 'REVERSED');
  assert.equal(eq(getPersonalAvailableBalance(reversed.personalFinance), fromNumber(250)), true);
  assert.equal(reconcileDigitalBanking(reversed.state, fixture.banking, reversed.personalFinance).ok, true);
});

test('ATM withdrawal transfers bank deposit to player cash and reconciles terminal inventory', () => {
  const fixture = issuePinCard(2_500);
  const beforeWealth = getPersonalFundsBalance(fixture.personalFinance);
  const terminal = fixture.digital.terminals[0];
  const withdrawn = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-withdraw-001',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(withdrawn.ok, true, withdrawn.message);
  assert.equal(withdrawn.atmTransaction?.status, 'COMPLETED');
  assert.ok(withdrawn.atmTransaction?.authorizationHoldId);
  assert.equal(withdrawn.personalFinance.authorizationHolds.find((hold) => hold.id === withdrawn.atmTransaction?.authorizationHoldId)?.status, 'CAPTURED');
  assert.equal(eq(getBankAccountBalance(withdrawn.personalFinance, fixture.account), fromNumber(2_400)), true);
  assert.equal(eq(getPersonalAccountBalance(withdrawn.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(100)), true);
  assert.equal(eq(getPersonalFundsBalance(withdrawn.personalFinance), beforeWealth), true);
  const replay = withdrawAtm(withdrawn.personalFinance, fixture.banking, withdrawn.state, {
    idempotencyKey: 'atm-withdraw-001',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.atmTransactions.length, withdrawn.state.atmTransactions.length);
  assert.equal(reconcileBanking(fixture.banking, withdrawn.personalFinance).ok, true);
  assert.equal(reconcilePersonalFinance(withdrawn.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(withdrawn.state, fixture.banking, withdrawn.personalFinance).ok, true);

  const declined = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-own-invalid-pin',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '0000',
    amountUsd: 100,
    performedAt: NOW + 13,
  });
  assert.equal(declined.atmTransaction?.status, 'DECLINED');
  assert.equal(declined.atmTransaction?.feeUsd, 0);
  assert.equal(reconcileDigitalBanking(declined.state, fixture.banking, declined.personalFinance).ok, true);
});

test('off-us shared ATM applies one network fee through Financial Core and preserves cassette reconciliation', () => {
  const fixture = issuePinCard(2_500);
  const terminal = fixture.digital.terminals.find((item) =>
    item.id === 'atm-bersama-sim-central-001'
  );
  assert.ok(terminal);
  const withdrawn = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-bersama-off-us-001',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 12,
  });
  assert.equal(withdrawn.ok, true, withdrawn.message);
  assert.equal(withdrawn.atmTransaction?.feeUsd, 0.5);
  assert.equal(eq(getBankAccountBalance(withdrawn.personalFinance, fixture.account), fromNumber(2_399.5)), true);
  assert.equal(eq(getPersonalAccountBalance(withdrawn.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(100)), true);
  assert.equal(eq(getPersonalFundsBalance(withdrawn.personalFinance), fromNumber(2_499.5)), true);
  assert.equal(reconcilePersonalFinance(withdrawn.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(withdrawn.state, fixture.banking, withdrawn.personalFinance).ok, true);

  const declined = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-bersama-off-us-declined-001',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '0000',
    amountUsd: 100,
    performedAt: NOW + 13,
  });
  assert.equal(declined.atmTransaction?.status, 'DECLINED');
  assert.equal(declined.atmTransaction?.feeUsd, 0);
  assert.equal(reconcileDigitalBanking(declined.state, fixture.banking, declined.personalFinance).ok, true);
});

test('ATM cash deposit moves player cash into the selected bank account and restores cassette inventory', () => {
  const fixture = issuePinCard(2_500);
  const withdrawn = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-before-deposit',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(withdrawn.ok, true, withdrawn.message);
  const deposited = depositAtm(withdrawn.personalFinance, fixture.banking, withdrawn.state, {
    idempotencyKey: 'atm-deposit-001',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '4826',
    cashBreakdown: { '10000': 1 },
    performedAt: NOW + 20,
  });
  assert.equal(deposited.ok, true, deposited.message);
  assert.equal(deposited.atmTransaction?.status, 'COMPLETED');
  assert.ok(deposited.atmTransaction?.authorizationHoldId);
  assert.equal(deposited.personalFinance.authorizationHolds.find((hold) => hold.id === deposited.atmTransaction?.authorizationHoldId)?.status, 'CAPTURED');
  assert.equal(eq(getPersonalAccountBalance(deposited.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(0)), true);
  assert.equal(eq(getBankAccountBalance(deposited.personalFinance, fixture.account), fromNumber(2_500)), true);
  assert.equal(reconcileDigitalBanking(deposited.state, fixture.banking, deposited.personalFinance).ok, true);
});

test('ATM rejects invalid PIN and empty cash cassettes without changing financial balances', () => {
  const fixture = issuePinCard(6_000);
  const firstTerminal = fixture.digital.terminals[0];
  let finance = fixture.personalFinance;
  let digital = fixture.digital;
  const drainAmounts = [1_000, 1_000, 1_000, 1_000, 100];
  for (let index = 0; index < drainAmounts.length; index += 1) {
    const result = withdrawAtm(finance, fixture.banking, digital, {
      idempotencyKey: 'atm-drain-' + index,
      terminalId: firstTerminal.id,
      cardId: fixture.card.id,
      pin: '4826',
      amountUsd: drainAmounts[index],
      performedAt: NOW + 10 + index,
    });
    assert.equal(result.ok, true, result.message);
    assert.equal(result.atmTransaction?.status, 'COMPLETED');
    finance = result.personalFinance;
    digital = result.state;
  }
  const before = getPersonalFundsBalance(finance);
  const terminalBefore = digital.terminals.find((item) => item.id === firstTerminal.id)!.cashInventory;
  const declined = withdrawAtm(finance, fixture.banking, digital, {
    idempotencyKey: 'atm-empty-decline',
    terminalId: firstTerminal.id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 20,
  });
  assert.equal(declined.ok, true);
  assert.equal(declined.atmTransaction?.status, 'DECLINED');
  assert.equal(declined.reasonCode, 'ATM_INSUFFICIENT_DENOMINATIONS');
  assert.equal(eq(getPersonalFundsBalance(declined.personalFinance), before), true);
  assert.deepEqual(declined.state.terminals.find((item) => item.id === firstTerminal.id)!.cashInventory, terminalBefore);

  const badPin = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-bad-pin',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '0000',
    amountUsd: 100,
    performedAt: NOW + 100,
  });
  assert.equal(badPin.atmTransaction?.status, 'DECLINED');
  assert.equal(badPin.reasonCode, 'PIN_INVALID');
  assert.equal(eq(getPersonalFundsBalance(badPin.personalFinance), getPersonalFundsBalance(fixture.personalFinance)), true);
  assert.equal(reconcileDigitalBanking(badPin.state, fixture.banking, badPin.personalFinance).ok, true);
});

test('digital banking schema serializes cards, holds and ATM inventory', () => {
  const fixture = issuePinCard(500);
  const authorized = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'save-auth-001',
    cardId: fixture.card.id,
    merchantId: 'merchant-save-test',
    amount: fromNumber(25),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(authorized.ok, true);
  const serialized = serializeDigitalBankingState(authorized.state);
  const restored = deserializeDigitalBankingState(serialized);
  assert.ok(restored);
  assert.equal(reconcileDigitalBanking(restored, fixture.banking, authorized.personalFinance).ok, true);
  const tampered = structuredClone(serialized);
  tampered.terminals[0].cashInventory['10000'] = -1;
  assert.equal(deserializeDigitalBankingState(tampered), null);
});

test('v24 save restores a fresh empty digital banking registry without changing player wealth', () => {
  const fixture = issuePinCard(777.25);
  const beforeWealth = getPersonalFundsBalance(fixture.personalFinance);
  const raw = serializeState({
    ...createInitialState(NOW),
    personalFinance: fixture.personalFinance,
    banking: fixture.banking,
    digitalBanking: fixture.digital,
  }) as unknown as Record<string, unknown>;
  raw.schemaVersion = 24;
  delete raw.digitalBanking;
  const legacyPersonalFinance = raw.personalFinance as Record<string, unknown>;
  legacyPersonalFinance.version = 1;
  delete legacyPersonalFinance.authorizationHolds;
  const restored = deserializeAndMigrateState(raw);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.digitalBanking?.cards.length, 0);
  assert.equal(restored.digitalBanking?.terminals.length, 4);
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), beforeWealth), true);
  assert.equal(reconcileDigitalBanking(restored.digitalBanking!, restored.banking!, restored.personalFinance).ok, true);
});

test('ATM denomination selector finds an exact non-greedy note combination', () => {
  const inventory = { '10000': 0, '5000': 1, '2000': 3, '1000': 0, '500': 0, '100': 0 };
  const selected = selectExactCashBreakdown(inventory, 6_000);
  assert.deepEqual(selected, { '10000': 0, '5000': 0, '2000': 3, '1000': 0, '500': 0, '100': 0 });
  assert.equal(selectExactCashBreakdown(inventory, 11_001), null);
});

test('world ticks release expired card holds and preserve posted funds', () => {
  const fixture = issuePinCard(300);
  const authorized = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'merchant-auth-tick-expiry',
    cardId: fixture.card.id,
    merchantId: 'merchant-expiry-test',
    amount: fromNumber(90),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 1_000,
  });
  assert.equal(authorized.ok, true, authorized.message);
  assert.equal(eq(getPersonalAvailableBalance(authorized.personalFinance), fromNumber(210)), true);

  const game = {
    ...createInitialState(NOW),
    personalFinance: authorized.personalFinance,
    banking: fixture.banking,
    digitalBanking: authorized.state,
  };
  const advanced = advanceTick(game, 2);
  const expired = advanced.digitalBanking!.authorizations.find((item) =>
    item.id === authorized.authorization!.id);
  assert.equal(expired?.status, 'EXPIRED');
  assert.equal(eq(getPersonalAvailableBalance(advanced.personalFinance), fromNumber(300)), true);
  assert.equal(eq(getPersonalFundsBalance(advanced.personalFinance), fromNumber(300)), true);
  assert.equal(reconcilePersonalFinance(advanced.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(advanced.digitalBanking!, fixture.banking, advanced.personalFinance).ok, true);
});

test('v27 full save round-trips bank balances, active holds, ATM cash and card metadata', () => {
  const fixture = issuePinCard(500);
  const withdrawn = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'v27-roundtrip-atm-withdraw',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(withdrawn.ok, true, withdrawn.message);
  const authorized = authorizeCardPayment(withdrawn.personalFinance, fixture.banking, withdrawn.state, {
    idempotencyKey: 'v27-roundtrip-card-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-v25-roundtrip',
    amount: fromNumber(25),
    authorizedAt: NOW + 20,
    expiresAt: NOW + 10 * 60_000,
  });
  assert.equal(authorized.ok, true, authorized.message);

  const state = {
    ...createInitialState(NOW),
    personalFinance: authorized.personalFinance,
    banking: fixture.banking,
    digitalBanking: authorized.state,
  };
  const beforeWealth = getPersonalFundsBalance(state.personalFinance);
  const beforeAvailable = getPersonalAvailableBalance(state.personalFinance);
  const serialized = serializeState(state);
  assert.equal(serialized.schemaVersion, SAVE_SCHEMA_VERSION);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.digitalBanking?.cards.length, 1);
  assert.equal(restored.digitalBanking?.authorizations[0]?.status, 'AUTHORIZED');
  assert.equal(restored.digitalBanking?.playerCashInventory['10000'], 1);
  const restoredHolds = restored.personalFinance.authorizationHolds;
  assert.equal(restoredHolds.length, 2);
  assert.equal(restoredHolds.filter((hold) => hold.status === 'CAPTURED').length, 1);
  assert.equal(restoredHolds.filter((hold) => hold.status === 'ACTIVE').length, 1);
  assert.equal(restoredHolds.find((hold) => hold.id === restored.digitalBanking?.atmTransactions[0]?.authorizationHoldId)?.status, 'CAPTURED');
  assert.equal(restoredHolds.find((hold) => hold.id === restored.digitalBanking?.authorizations[0]?.holdId)?.status, 'ACTIVE');
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), beforeWealth), true);
  assert.equal(eq(getPersonalAvailableBalance(restored.personalFinance), beforeAvailable), true);
  assert.equal(reconcileBanking(restored.banking!, restored.personalFinance).ok, true);
  assert.equal(reconcilePersonalFinance(restored.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(restored.digitalBanking!, restored.banking!, restored.personalFinance).ok, true);

  const atmReplay = withdrawAtm(restored.personalFinance, restored.banking!, restored.digitalBanking!, {
    idempotencyKey: 'v27-roundtrip-atm-withdraw',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(atmReplay.ok, true);
  assert.equal(
    atmReplay.duplicate,
    true,
    atmReplay.message + ' / ' + (atmReplay.reasonCode ?? 'no-reason') +
      ' / saved-atm-count=' + restored.digitalBanking!.atmTransactions.length
  );
  assert.equal(atmReplay.personalFinance.transactions.length, restored.personalFinance.transactions.length);

  const authReplay = authorizeCardPayment(atmReplay.personalFinance, restored.banking!, atmReplay.state, {
    idempotencyKey: 'v27-roundtrip-card-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-v25-roundtrip',
    amount: fromNumber(25),
    authorizedAt: NOW + 20,
    expiresAt: NOW + 10 * 60_000,
  });
  assert.equal(authReplay.ok, true);
  assert.equal(authReplay.duplicate, true);
  assert.equal(authReplay.personalFinance.transactions.length, restored.personalFinance.transactions.length);
  assert.equal(reconcileDigitalBanking(authReplay.state, restored.banking!, authReplay.personalFinance).ok, true);
});

test('ATM restock is idempotent and out-of-service terminals decline without moving funds', () => {
  const fixture = issuePinCard(2_000);
  const terminalId = fixture.digital.terminals[0].id;
  const restocked = restockAtmCash(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-restock-once',
    terminalId,
    cashBreakdown: { '10000': 5 },
    performedAt: NOW + 5,
  });
  assert.equal(restocked.ok, true, restocked.message);
  const beforeInventory = restocked.state.terminals[0].cashInventory;
  const replay = restockAtmCash(restocked.personalFinance, fixture.banking, restocked.state, {
    idempotencyKey: 'atm-restock-once',
    terminalId,
    cashBreakdown: { '10000': 5 },
    performedAt: NOW + 5,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.deepEqual(replay.state.terminals[0].cashInventory, beforeInventory);

  const offlineTerminal = setAtmTerminalStatus(replay.personalFinance, fixture.banking, replay.state, terminalId, 'OUT_OF_SERVICE');
  assert.equal(offlineTerminal.ok, true);
  const declined = withdrawAtm(offlineTerminal.personalFinance, fixture.banking, offlineTerminal.state, {
    idempotencyKey: 'atm-out-of-service-decline',
    terminalId,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 100,
    performedAt: NOW + 10,
  });
  assert.equal(declined.ok, true);
  assert.equal(declined.atmTransaction?.status, 'DECLINED');
  assert.equal(declined.reasonCode, 'ATM_OUT_OF_SERVICE');
  assert.equal(eq(getPersonalFundsBalance(declined.personalFinance), fromNumber(2_000)), true);
  assert.deepEqual(declined.state.terminals[0].cashInventory, beforeInventory);
  assert.equal(reconcileDigitalBanking(declined.state, fixture.banking, declined.personalFinance).ok, true);
});

test('ATM enforces the per-card daily withdrawal limit after successful withdrawals', () => {
  const fixture = issuePinCard(10_000);
  const terminal = fixture.digital.terminals[0];
  const restocked = restockAtmCash(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'atm-daily-limit-restock',
    terminalId: terminal.id,
    cashBreakdown: { '10000': 30 },
    performedAt: NOW + 1,
  });
  assert.equal(restocked.ok, true, restocked.message);

  let finance = restocked.personalFinance;
  let digital = restocked.state;
  for (let index = 0; index < 5; index += 1) {
    const withdrawal = withdrawAtm(finance, fixture.banking, digital, {
      idempotencyKey: 'atm-daily-limit-' + index,
      terminalId: terminal.id,
      cardId: fixture.card.id,
      pin: '4826',
      amountUsd: 1_000,
      performedAt: NOW + 10 + index,
    });
    assert.equal(withdrawal.ok, true, withdrawal.message);
    assert.equal(withdrawal.atmTransaction?.status, 'COMPLETED');
    finance = withdrawal.personalFinance;
    digital = withdrawal.state;
  }
  const before = getPersonalFundsBalance(finance);
  const declined = withdrawAtm(finance, fixture.banking, digital, {
    idempotencyKey: 'atm-daily-limit-exceeded',
    terminalId: terminal.id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 1,
    performedAt: NOW + 20,
  });
  assert.equal(declined.ok, true);
  assert.equal(declined.atmTransaction?.status, 'DECLINED');
  assert.equal(declined.reasonCode, 'ATM_DAILY_WITHDRAWAL_LIMIT');
  assert.equal(eq(getPersonalFundsBalance(declined.personalFinance), before), true);
  assert.equal(reconcileDigitalBanking(declined.state, fixture.banking, declined.personalFinance).ok, true);
});

test('frozen and expired cards are declined without a personal ledger posting', () => {
  const fixture = issuePinCard(250);
  const frozen = setDebitCardStatus(
    fixture.personalFinance, fixture.banking, fixture.digital,
    fixture.card.id, 'FROZEN', NOW + 5
  );
  assert.equal(frozen.ok, true);
  const frozenAttempt = authorizeCardPayment(frozen.personalFinance, fixture.banking, frozen.state, {
    idempotencyKey: 'frozen-card-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-frozen-test',
    amount: fromNumber(25),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(frozenAttempt.ok, true);
  assert.equal(frozenAttempt.authorization?.status, 'DECLINED');
  assert.equal(frozenAttempt.reasonCode, 'CARD_FROZEN');
  assert.equal(eq(getPersonalFundsBalance(frozenAttempt.personalFinance), fromNumber(250)), true);

  const expired = expireDebitCards(fixture.digital, fixture.card.expiresAt);
  assert.equal(expired.expiredCount, 1);
  const expiredAttemptAt = fixture.card.expiresAt + 1;
  const expiredAttempt = authorizeCardPayment(fixture.personalFinance, fixture.banking, expired.state, {
    idempotencyKey: 'expired-card-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-expired-test',
    amount: fromNumber(25),
    authorizedAt: expiredAttemptAt,
    expiresAt: expiredAttemptAt + 60_000,
  });
  assert.equal(expiredAttempt.ok, true);
  assert.equal(expiredAttempt.authorization?.status, 'DECLINED');
  assert.equal(expiredAttempt.reasonCode, 'CARD_EXPIRED');
  assert.equal(eq(getPersonalFundsBalance(expiredAttempt.personalFinance), fromNumber(250)), true);
  assert.equal(reconcileDigitalBanking(expiredAttempt.state, fixture.banking, expiredAttempt.personalFinance).ok, true);
});

test('capture or reversal at the expiry boundary releases the hold as expired', () => {
  const fixture = issuePinCard(300);
  const auth = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'auth-boundary-capture',
    cardId: fixture.card.id,
    merchantId: 'merchant-expiry-boundary',
    amount: fromNumber(60),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 100,
  });
  assert.equal(auth.ok, true);
  const atBoundary = captureCardAuthorization(auth.personalFinance, auth.state, {
    authorizationId: auth.authorization!.id,
    idempotencyKey: 'capture-at-expiry',
    amount: fromNumber(60),
    capturedAt: NOW + 100,
  });
  assert.equal(atBoundary.ok, true);
  assert.equal(atBoundary.authorization?.status, 'EXPIRED');
  assert.equal(atBoundary.reasonCode, 'AUTHORIZATION_EXPIRED');
  assert.equal(eq(getPersonalFundsBalance(atBoundary.personalFinance), fromNumber(300)), true);
  assert.equal(eq(getPersonalAvailableBalance(atBoundary.personalFinance), fromNumber(300)), true);
  assert.equal(reconcileDigitalBanking(atBoundary.state, fixture.banking, atBoundary.personalFinance).ok, true);

  const auth2 = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'auth-boundary-reversal',
    cardId: fixture.card.id,
    merchantId: 'merchant-expiry-boundary',
    amount: fromNumber(60),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 100,
  });
  assert.equal(auth2.ok, true);
  const reversedLate = reverseCardAuthorization(auth2.personalFinance, auth2.state, {
    authorizationId: auth2.authorization!.id,
    idempotencyKey: 'reverse-after-expiry',
    reversedAt: NOW + 100,
  });
  assert.equal(reversedLate.ok, true);
  assert.equal(reversedLate.authorization?.status, 'EXPIRED');
  assert.equal(reversedLate.reasonCode, 'AUTHORIZATION_EXPIRED');
  assert.equal(eq(getPersonalAvailableBalance(reversedLate.personalFinance), fromNumber(300)), true);
});

test('card daily purchase limits count active holds and release capacity on reversal', () => {
  const fixture = setupBankedPlayer(500);
  const issued = issueDebitCard(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'card-daily-limit-issue',
    accountId: fixture.account.id,
    scheme: 'GPN_SIM',
    type: 'VIRTUAL',
    issuedAt: NOW + 1,
    maxSinglePurchaseUsd: 100,
    dailyPurchaseLimitUsd: 100,
  });
  assert.equal(issued.ok, true);
  const pin = setSimulatedCardPin(issued.personalFinance, issued.state, issued.card!.id, '4826', NOW + 2);
  assert.equal(pin.ok, true);

  const first = authorizeCardPayment(pin.personalFinance, fixture.banking, pin.state, {
    idempotencyKey: 'card-daily-auth-first',
    cardId: issued.card!.id,
    merchantId: 'merchant-daily-a',
    amount: fromNumber(70),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(first.authorization?.status, 'AUTHORIZED');

  const overLimit = authorizeCardPayment(first.personalFinance, fixture.banking, first.state, {
    idempotencyKey: 'card-daily-auth-over',
    cardId: issued.card!.id,
    merchantId: 'merchant-daily-b',
    amount: fromNumber(40),
    authorizedAt: NOW + 20,
    expiresAt: NOW + 60_000,
  });
  assert.equal(overLimit.authorization?.status, 'DECLINED');
  assert.equal(overLimit.reasonCode, 'DAILY_LIMIT_EXCEEDED');
  assert.equal(eq(getPersonalFundsBalance(overLimit.personalFinance), fromNumber(500)), true);
  assert.equal(eq(getPersonalAvailableBalance(overLimit.personalFinance), fromNumber(430)), true);

  const reversed = reverseCardAuthorization(overLimit.personalFinance, overLimit.state, {
    authorizationId: first.authorization!.id,
    idempotencyKey: 'card-daily-auth-release',
    reversedAt: NOW + 30,
  });
  assert.equal(reversed.ok, true);
  const afterRelease = authorizeCardPayment(reversed.personalFinance, fixture.banking, reversed.state, {
    idempotencyKey: 'card-daily-auth-after-release',
    cardId: issued.card!.id,
    merchantId: 'merchant-daily-c',
    amount: fromNumber(80),
    authorizedAt: NOW + 40,
    expiresAt: NOW + 60_000,
  });
  assert.equal(afterRelease.authorization?.status, 'AUTHORIZED');
  assert.equal(eq(getPersonalAvailableBalance(afterRelease.personalFinance), fromNumber(420)), true);
  assert.equal(reconcileDigitalBanking(afterRelease.state, fixture.banking, afterRelease.personalFinance).ok, true);
});

test('card cannot be closed while an authorization is still active', () => {
  const fixture = issuePinCard(300);
  const authorization = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'card-close-with-active-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-close-guard',
    amount: fromNumber(50),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(authorization.ok, true);
  const closed = setDebitCardStatus(
    authorization.personalFinance,
    fixture.banking,
    authorization.state,
    fixture.card.id,
    'CLOSED',
    NOW + 20
  );
  assert.equal(closed.ok, false);
  assert.equal(closed.reasonCode, 'ACTIVE_AUTHORIZATIONS_REMAIN');
  assert.equal(closed.state.cards.find((card) => card.id === fixture.card.id)?.status, 'ACTIVE');
  assert.equal(eq(getPersonalAvailableBalance(closed.personalFinance), fromNumber(250)), true);
  assert.equal(reconcileDigitalBanking(closed.state, fixture.banking, closed.personalFinance).ok, true);
});

test('digital banking rejects orphan card and ATM authorization holds during save reconciliation', () => {
  const fixture = issuePinCard(500);
  const authorized = authorizeCardPayment(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'orphan-card-auth',
    cardId: fixture.card.id,
    merchantId: 'merchant-orphan-test',
    amount: fromNumber(40),
    authorizedAt: NOW + 10,
    expiresAt: NOW + 60_000,
  });
  assert.equal(authorized.ok, true);
  const orphanCardState = {
    ...authorized.state,
    authorizations: [],
  };
  assert.equal(reconcileDigitalBanking(orphanCardState, fixture.banking, authorized.personalFinance).ok, false);

  const withdrawn = withdrawAtm(fixture.personalFinance, fixture.banking, fixture.digital, {
    idempotencyKey: 'orphan-atm-hold',
    terminalId: fixture.digital.terminals[0].id,
    cardId: fixture.card.id,
    pin: '4826',
    amountUsd: 50,
    performedAt: NOW + 20,
  });
  assert.equal(withdrawn.ok, true, withdrawn.message);
  const orphanAtmState = {
    ...withdrawn.state,
    atmTransactions: [],
  };
  assert.equal(reconcileDigitalBanking(orphanAtmState, fixture.banking, withdrawn.personalFinance).ok, false);
});
