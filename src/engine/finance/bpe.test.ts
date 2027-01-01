import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../gameEngine';
import { fromNumber, serializeBN, deserializeBN } from '../bigNum';
import {
  applyBps,
  bigNumToMinorUnits,
  convertCurrencyMinorUnits,
  decimalStringToMinorUnits,
  formatMinorUnits,
  FX_RATE_SCALE,
  minorUnitsToBigNumDisplay,
  parseMinorUnits,
} from './money';
import {
  BPE_INSTITUTIONS,
  mapLegacyAtmNetworkId,
  mapLegacyCardScheme,
  mapLegacyInstitutionId,
  mapLegacyRailId,
} from './bpeCatalog';
import { deriveMonetaryPolicy } from './monetaryAuthority';
import {
  convertFxToUsd,
  convertUsdToFx,
  createInitialFxState,
  deserializeFxState,
  estimateFxHoldingsUsdMinor,
  openFxVault,
  sendGlobalRemittance,
  serializeFxState,
} from './fx';
import { executeOwnerPayoutToPersonal } from './ownerCompensation';
import {
  createInitialOutboxState,
  deserializeOutboxState,
  getPendingReservedMinor,
  queueOfflineCommand,
  serializeOutboxState,
} from './offlineOutbox';
import {
  addSavingsGoalEnvelope,
  computePfmSnapshot,
  createInitialPfmState,
  setBudgetPreset,
  updateVirtualEnvelopeAllocation,
} from './pfm';
import { createInitialBankingState, openBankAccount, transferBankAccountFunds } from './banking';
import { postPersonalCredit } from './core';

test('money.ts handles exact BigInt minor units beyond Number.MAX_SAFE_INTEGER and 10^63', () => {
  const huge = decimalStringToMinorUnits('123456789012345678901234567890123456789012345678901234567890123.45', 'USD');
  assert.ok(huge !== null);
  assert.equal(parseMinorUnits(huge.toString(10)), huge);
  assert.equal(formatMinorUnits(huge, 'USD', { compact: false }), '$123,456,789,012,345,678,901,234,567,890,123,456,789,012,345,678,901,234,567,890,123.45');

  // Round-half-even on third decimal
  assert.equal(decimalStringToMinorUnits('1.005', 'USD'), 100n);
  assert.equal(decimalStringToMinorUnits('1.015', 'USD'), 102n);
  assert.equal(decimalStringToMinorUnits('500', 'JPY'), 500n);

  // BigNum adapter round-trip
  const bn = deserializeBN(serializeBN(fromNumber(12500.75)));
  const minor = bigNumToMinorUnits(bn, 'USD');
  assert.equal(minor, 1_250_075n);
  assert.equal(bigNumToMinorUnits(minorUnitsToBigNumDisplay(minor, 'USD'), 'USD'), minor);

  // Basis points & FX spread
  assert.equal(applyBps(100_000n, 250n), 2_500n);
  const conv = convertCurrencyMinorUnits({
    sourceAmountMinor: 100_00n, // $100.00
    sourceCurrency: 'USD',
    targetCurrency: 'EUR',
    rateScaled: 920_000n, // 0.92 EUR/USD
    spreadBps: 50n, // 0.50% spread
  });
  assert.equal(conv.grossTargetMinor, 9_200n);
  assert.equal(conv.spreadTargetMinor, 46n);
  assert.equal(conv.netTargetMinor, 9_154n);
  assert.equal(FX_RATE_SCALE, 1_000_000n);
});

test('bpeCatalog provides 5 fictional BV institutions and migrates legacy IDs cleanly', () => {
  assert.equal(BPE_INSTITUTIONS.length, 5);
  assert.equal(BPE_INSTITUTIONS.filter((i) => i.isBank).length, 4);
  const wallet = BPE_INSTITUTIONS.find((i) => i.id === 'bv-wallet');
  assert.ok(wallet && !wallet.isBank);

  assert.equal(mapLegacyInstitutionId('bca'), 'bv-national');
  assert.equal(mapLegacyInstitutionId('bri'), 'bv-national');
  assert.equal(mapLegacyInstitutionId('danamon'), 'bv-digital');
  assert.equal(mapLegacyInstitutionId('cimb-niaga'), 'bv-international');
  assert.equal(mapLegacyInstitutionId('dana-sim'), 'bv-wallet');
  assert.equal(mapLegacyAtmNetworkId('ATM_BERSAMA_SIM'), 'BV_LINK');
  assert.equal(mapLegacyAtmNetworkId('OWN_BANK_SIM'), 'BV_ON_US');
  assert.equal(mapLegacyRailId('BI_FAST_SIM'), 'BV_INSTANT');
  assert.equal(mapLegacyRailId('SKNBI_SIM'), 'BV_BATCH');
  assert.equal(mapLegacyCardScheme('GPN_SIM'), 'BV_PAY');
});

test('monetaryAuthority scales limits and yields dynamically from macro signals', () => {
  const starter = deriveMonetaryPolicy({
    inflationIndexBps: 10_000n,
    policyRateBps: 425n,
    activeSectors: 0,
    hasCompanyOwnership: false,
    playerReputationScore: 50,
  });
  const empire = deriveMonetaryPolicy({
    inflationIndexBps: 11_000n,
    policyRateBps: 525n,
    activeSectors: 6,
    hasCompanyOwnership: true,
    playerReputationScore: 95,
  });

  // Digital bank always pays higher savings yield than National bank
  assert.ok(starter.institutions['bv-digital'].savingsAnnualYieldBps > starter.institutions['bv-national'].savingsAnnualYieldBps);
  // Wallet services never pay bank interest
  assert.equal(starter.institutions['bv-wallet'].savingsAnnualYieldBps, 0n);
  // Merchant bank carries the highest transfer ceiling
  assert.ok(starter.institutions['bv-merchant'].maximumDailyTransferMinor > starter.institutions['bv-national'].maximumDailyTransferMinor);
  // Limits & yields respond to macro policy and empire growth
  assert.ok(empire.institutions['bv-national'].maximumSingleTransferMinor > starter.institutions['bv-national'].maximumSingleTransferMinor);
  assert.ok(empire.institutions['bv-digital'].savingsAnnualYieldBps > starter.institutions['bv-digital'].savingsAnnualYieldBps);
});

test('fx.ts opens vaults, converts USD <-> FX with spread, remits, and round-trips serialization', () => {
  const base = createInitialState();
  const opened = openBankAccount(base.personalFinance, createInitialBankingState(), {
    idempotencyKey: 'fx-test-open-bank',
    institutionId: 'cimb-niaga',
    productId: 'cimb-niaga.basic-savings',
    postedAt: 10_000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true);
  const bankCode = opened.account!.ledgerAccountCode;
  const funded = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'fx-test-fund',
    sourceType: 'txt-payroll',
    sourceReference: 'payroll-1',
    personalAccountCode: bankCode,
    counterAccountCode: 'EMPLOYER.PAYROLL',
    amount: fromNumber(1000),
    postedAt: 11_000,
    description: 'Salary',
  });
  assert.equal(funded.ok, true);

  const policy = deriveMonetaryPolicy({
    inflationIndexBps: 10_000n,
    policyRateBps: 425n,
    activeSectors: 1,
    hasCompanyOwnership: false,
  });

  const vaultOpen = openFxVault(createInitialFxState(), 'EUR', 12_000);
  assert.equal(vaultOpen.ok, true);

  const buy = convertUsdToFx({
    fxState: vaultOpen.state,
    personalFinance: funded.state,
    bankAccountCode: bankCode,
    targetCurrency: 'EUR',
    usdAmountMinor: 50_000n, // $500.00
    policy,
    idempotencyKey: 'fx-buy-1',
    nowMs: 13_000,
  });
  assert.equal(buy.ok, true);
  const eurBal = buy.fxState.vaults.find((v) => v.currencyCode === 'EUR')!.balanceMinor;
  assert.ok(eurBal > 0n);

  // Duplicate idempotency key is ignored
  const buyDup = convertUsdToFx({
    fxState: buy.fxState,
    personalFinance: buy.personalFinance,
    bankAccountCode: bankCode,
    targetCurrency: 'EUR',
    usdAmountMinor: 50_000n,
    policy,
    idempotencyKey: 'fx-buy-1',
    nowMs: 13_500,
  });
  assert.equal(buyDup.duplicate, true);
  assert.equal(buyDup.fxState.vaults[0].balanceMinor, eurBal);

  // Global remittance deducts principal + fixed fee
  const remit = sendGlobalRemittance({
    fxState: buy.fxState,
    currencyCode: 'EUR',
    recipientLabel: 'Studio Berlin',
    corridorRegion: 'EU Corridor',
    amountMinor: 10_000n,
    policy,
    idempotencyKey: 'remit-1',
    nowMs: 14_000,
  });
  assert.equal(remit.ok, true);
  const afterRemitBal = remit.fxState.vaults[0].balanceMinor;
  assert.equal(afterRemitBal, eurBal - 10_250n);

  // Convert back to USD
  const sell = convertFxToUsd({
    fxState: remit.fxState,
    personalFinance: buy.personalFinance,
    bankAccountCode: bankCode,
    sourceCurrency: 'EUR',
    fxAmountMinor: 10_000n,
    policy,
    idempotencyKey: 'fx-sell-1',
    nowMs: 15_000,
  });
  assert.equal(sell.ok, true);

  const restored = deserializeFxState(JSON.parse(JSON.stringify(serializeFxState(sell.fxState))));
  assert.equal(restored.vaults[0].balanceMinor, sell.fxState.vaults[0].balanceMinor);
  assert.ok(estimateFxHoldingsUsdMinor(restored, policy) > 0n);
});

test('ownerCompensation enforces strict Corp -> Personal separation and idempotency', () => {
  const base = createInitialState();
  const opened = openBankAccount(base.personalFinance, createInitialBankingState(), {
    idempotencyKey: 'owner-open-1',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: 10_000,
    consentAccepted: true,
  });
  const stateNoCo = { ...base, personalFinance: opened.personalFinance, banking: opened.banking, cash: fromNumber(5000) };

  // Fails without owning a company
  const deniedNoCo = executeOwnerPayoutToPersonal({
    state: stateNoCo,
    kind: 'OWNER_SALARY',
    amountMinor: 50_000n,
    idempotencyKey: 'payout-1',
    nowMs: 12_000,
  });
  assert.equal(deniedNoCo.ok, false);

  // Succeeds when owning a company with enough corporate cash
  const firstBizKey = Object.keys(stateNoCo.businesses)[0];
  const stateWithCo = {
    ...stateNoCo,
    businesses: {
      ...stateNoCo.businesses,
      [firstBizKey]: { ...stateNoCo.businesses[firstBizKey], owned: 1 },
    },
  };
  const paid = executeOwnerPayoutToPersonal({
    state: stateWithCo,
    kind: 'OWNER_DIVIDEND',
    amountMinor: 100_000n, // $1,000.00
    idempotencyKey: 'payout-div-1',
    nowMs: 13_000,
  });
  assert.equal(paid.ok, true);
  assert.equal(bigNumToMinorUnits(paid.state.cash, 'USD'), 400_000n);
  assert.equal(bigNumToMinorUnits(paid.state.personalFinance.postedBalance, 'USD'), 100_000n);

  // Replay is idempotent
  const replay = executeOwnerPayoutToPersonal({
    state: paid.state,
    kind: 'OWNER_DIVIDEND',
    amountMinor: 100_000n,
    idempotencyKey: 'payout-div-1',
    nowMs: 14_000,
  });
  assert.equal(replay.duplicate, true);
  assert.equal(bigNumToMinorUnits(replay.state.cash, 'USD'), 400_000n);
});

test('offlineOutbox prevents offline double-spend and detects idempotency hash conflicts', () => {
  const outbox0 = createInitialOutboxState();
  const q1 = queueOfflineCommand({
    outbox: outbox0,
    idempotencyKey: 'cmd-qr-1',
    commandType: 'QR_PAY',
    accountCode: 'PLAYER.BANK.1',
    reservedAmountMinor: 80_000n,
    currencyCode: 'USD',
    availableMinor: 100_000n,
    payload: { merchantId: 'm1', amount: '80000' },
    nowMs: 1_000,
  });
  assert.equal(q1.ok, true);
  assert.equal(getPendingReservedMinor(q1.outbox, 'PLAYER.BANK.1'), 80_000n);

  // Second spend exceeding remaining available balance is blocked
  const q2 = queueOfflineCommand({
    outbox: q1.outbox,
    idempotencyKey: 'cmd-qr-2',
    commandType: 'QR_PAY',
    accountCode: 'PLAYER.BANK.1',
    reservedAmountMinor: 50_000n,
    currencyCode: 'USD',
    availableMinor: 100_000n,
    payload: { merchantId: 'm2', amount: '50000' },
    nowMs: 1_100,
  });
  assert.equal(q2.ok, false);
  assert.equal(q2.reasonCode, 'OFFLINE_DOUBLE_SPEND_BLOCKED');

  // Reusing idempotency key with tampered payload triggers conflict
  const conflict = queueOfflineCommand({
    outbox: q1.outbox,
    idempotencyKey: 'cmd-qr-1',
    commandType: 'QR_PAY',
    accountCode: 'PLAYER.BANK.1',
    reservedAmountMinor: 10_000n,
    currencyCode: 'USD',
    availableMinor: 100_000n,
    payload: { merchantId: 'm1', amount: '10000' },
    nowMs: 1_200,
  });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reasonCode, 'IDEMPOTENCY_CONFLICT');

  const restored = deserializeOutboxState(JSON.parse(JSON.stringify(serializeOutboxState(q1.outbox))));
  assert.equal(restored.commands[0].reservedAmountMinor, 80_000n);
});

test('pfm.ts stays read-only, excludes self-transfers & windfalls, and tracks virtual envelopes cleanly', () => {
  const base = createInitialState();
  const a = openBankAccount(base.personalFinance, createInitialBankingState(), {
    idempotencyKey: 'pfm-acc-1',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: 10_000,
    consentAccepted: true,
  });
  const b = openBankAccount(a.personalFinance, a.banking, {
    idempotencyKey: 'pfm-acc-2',
    institutionId: 'bca',
    productId: 'bca.transaction',
    postedAt: 10_500,
    consentAccepted: true,
  });
  const gift = postPersonalCredit(b.personalFinance, {
    idempotencyKey: 'pfm-gift-1',
    sourceType: 'founder-gift-redemption',
    sourceReference: 'gift-1',
    personalAccountCode: a.account!.ledgerAccountCode,
    counterAccountCode: 'GIFT.RESERVE',
    amount: fromNumber(500),
    postedAt: 11_000,
    description: 'Gift',
  });
  const xfer = transferBankAccountFunds(gift.state, b.banking, {
    idempotencyKey: 'pfm-xfer-1',
    fromAccountId: a.account!.id,
    toAccountId: b.account!.id,
    amount: fromNumber(200),
    postedAt: 12_000,
  });
  assert.equal(xfer.ok, true);

  let pfm = setBudgetPreset(createInitialPfmState(), 'SAVINGS');
  pfm = addSavingsGoalEnvelope({ pfm, name: 'First Venture', targetMinor: 40_000n, nowMs: 12_500 });
  const alloc = updateVirtualEnvelopeAllocation({
    pfm,
    envelopeId: pfm.envelopes[0].id,
    newAllocatedMinor: 30_000n,
    totalLiquidUsdMinor: 50_000n,
  });
  assert.equal(alloc.ok, true);

  // Cannot over-allocate virtual envelopes beyond real liquid funds
  const over = updateVirtualEnvelopeAllocation({
    pfm: alloc.pfm,
    envelopeId: alloc.pfm.envelopes[1].id,
    newAllocatedMinor: 30_000n,
    totalLiquidUsdMinor: 50_000n,
  });
  assert.equal(over.ok, false);

  const snap = computePfmSnapshot({
    pfm: alloc.pfm,
    personalFinance: xfer.personalFinance,
    banking: xfer.banking,
  });
  // Total personal wealth unaffected by virtual envelope allocations
  assert.equal(snap.totalPersonalWealthUsdMinor, 50_000n);
  assert.equal(snap.totalAllocatedVirtualMinor, 30_000n);
  assert.equal(snap.unallocatedLiquidMinor, 20_000n);
  // Gift tracked as windfall, self-transfer excluded from savings & achievement counts
  assert.equal(snap.windfallIncomeMinor, 50_000n);
  assert.equal(snap.realIncomeMinor, 0n);
  assert.ok(snap.excludedInternalTransfers >= 1);
  assert.equal(snap.achievements.find((ach) => ach.id === 'bpe-qr-commerce')!.unlocked, false);
});
