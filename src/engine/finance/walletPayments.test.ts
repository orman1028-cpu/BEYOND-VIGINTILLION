import assert from 'node:assert/strict';
import test from 'node:test';
import { add, eq, fromNumber, toNumberClamped, ZERO } from '../bigNum';
import { createInitialState } from '../gameEngine';
import { deserializeAndMigrateState, serializeState, SAVE_SCHEMA_VERSION } from '../saveManager';
import {
  getPersonalAccountBalance,
  getPersonalFundsBalance,
  postPersonalCredit,
  reconcilePersonalFinance,
} from './core';
import {
  BANK_ACCOUNT_PRODUCTS,
  createInitialBankingState,
  openBankAccount,
  reconcileBanking,
} from './banking';
import {
  authorizeMerchantQrPayment,
  approveMerchantOnboarding,
  cashOutWallet,
  captureMerchantQrPayment,
  cancelMerchantQrPayment,
  createDynamicMerchantQr,
  createInitialWalletPaymentsState,
  createMerchantSettlementBatch,
  getMerchantSettlementSummary,
  getWalletBalance,
  reconcileWalletPayments,
  refundMerchantPayment,
  settleMerchantSettlementBatch,
  settleWalletTransfer,
  submitMerchantOnboarding,
  submitWalletTransfer,
  topUpWallet,
  type WalletPaymentsState,
} from './walletPayments';

const NOW = Date.UTC(2026, 11, 27, 9, 0, 0);

function product(institutionId: string) {
  return BANK_ACCOUNT_PRODUCTS.find((item) =>
    item.id === institutionId + '.basic-savings'
  )!;
}

function fundedWalletFixture(amount = 2_000) {
  const initial = createInitialState(NOW);
  const opened = openBankAccount(initial.personalFinance, initial.banking ?? createInitialBankingState(), {
    idempotencyKey: 'phase5-fixture-bank',
    institutionId: 'bca',
    productId: product('bca').id,
    postedAt: NOW + 1,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  assert.ok(opened.account);
  const income = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'phase5-fixture-income',
    sourceType: 'txt-payroll',
    sourceReference: 'phase5-fixture-income',
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: fromNumber(amount),
    postedAt: NOW + 2,
    description: 'Phase 5 wallet test income',
  });
  assert.equal(income.ok, true, income.message);
  const walletPayments = createInitialWalletPaymentsState(NOW);
  const fixture = {
    ...initial,
    personalFinance: income.state,
    banking: opened.banking,
    walletPayments,
    bankAccount: opened.account!,
    wallet: walletPayments.walletAccounts[0]!,
  };
  assert.equal(reconcilePersonalFinance(fixture.personalFinance).ok, true);
  assert.equal(reconcileBanking(fixture.banking!, fixture.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(walletPayments, fixture.personalFinance, fixture.banking!).ok, true);
  return fixture;
}

function commandState(
  fixture: ReturnType<typeof fundedWalletFixture>,
  finance = fixture.personalFinance,
  payments: WalletPaymentsState = fixture.walletPayments,
) {
  return { finance, payments, banking: fixture.banking! };
}

test('wallet initialization creates one empty simulated wallet without creating player wealth', () => {
  const fixture = fundedWalletFixture();
  const balance = getWalletBalance(fixture.personalFinance, fixture.wallet);
  assert.equal(eq(balance, ZERO), true);
  assert.equal(SAVE_SCHEMA_VERSION, 31);
  assert.equal(eq(getPersonalFundsBalance(fixture.personalFinance), fromNumber(2_000)), true);
  assert.equal(reconcileWalletPayments(fixture.walletPayments, fixture.personalFinance, fixture.banking!).ok, true);
});

test('top-up and cash-out conserve personal wealth and are idempotent', () => {
  const fixture = fundedWalletFixture();
  const wealthBefore = getPersonalFundsBalance(fixture.personalFinance);
  const bankBefore = getPersonalAccountBalance(fixture.personalFinance, fixture.bankAccount.ledgerAccountCode);

  const topUp = topUpWallet(
    fixture.personalFinance, fixture.banking!, fixture.walletPayments,
    {
      idempotencyKey: 'phase5-topup-001',
      bankAccountId: fixture.bankAccount.id,
      walletAccountId: fixture.wallet.id,
      amount: fromNumber(250),
      postedAt: NOW + 10,
    }
  );
  assert.equal(topUp.ok, true, topUp.message);
  assert.ok(topUp.movement);
  assert.equal(topUp.movement.type, 'TOP_UP');
  assert.equal(eq(getPersonalFundsBalance(topUp.personalFinance), wealthBefore), true);
  assert.equal(eq(getPersonalAccountBalance(topUp.personalFinance, fixture.bankAccount.ledgerAccountCode), fromNumber(1_750)), true);
  assert.equal(eq(getWalletBalance(topUp.personalFinance, fixture.wallet), fromNumber(250)), true);
  assert.equal(reconcilePersonalFinance(topUp.personalFinance).ok, true);
  assert.equal(reconcileBanking(fixture.banking!, topUp.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(topUp.state, topUp.personalFinance, fixture.banking!).ok, true);

  const duplicateTopUp = topUpWallet(
    topUp.personalFinance, fixture.banking!, topUp.state,
    {
      idempotencyKey: 'phase5-topup-001',
      bankAccountId: fixture.bankAccount.id,
      walletAccountId: fixture.wallet.id,
      amount: fromNumber(250),
      postedAt: NOW + 10,
    }
  );
  assert.equal(duplicateTopUp.ok, true);
  assert.equal(duplicateTopUp.duplicate, true);
  assert.equal(duplicateTopUp.state.movements.length, 1);

  const cashOut = cashOutWallet(
    topUp.personalFinance, fixture.banking!, topUp.state,
    {
      idempotencyKey: 'phase5-cashout-001',
      walletAccountId: fixture.wallet.id,
      bankAccountId: fixture.bankAccount.id,
      amount: fromNumber(75),
      postedAt: NOW + 20,
    }
  );
  assert.equal(cashOut.ok, true, cashOut.message);
  assert.equal(cashOut.movement?.type, 'CASH_OUT');
  assert.equal(eq(getPersonalFundsBalance(cashOut.personalFinance), wealthBefore), true);
  assert.equal(eq(getWalletBalance(cashOut.personalFinance, fixture.wallet), fromNumber(175)), true);
  assert.equal(eq(getPersonalAccountBalance(cashOut.personalFinance, fixture.bankAccount.ledgerAccountCode), fromNumber(1_825)), true);
  assert.equal(reconcilePersonalFinance(cashOut.personalFinance).ok, true);
  assert.equal(reconcileBanking(fixture.banking!, cashOut.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(cashOut.state, cashOut.personalFinance, fixture.banking!).ok, true);

  const replay = cashOutWallet(
    cashOut.personalFinance, fixture.banking!, cashOut.state,
    {
      idempotencyKey: 'phase5-cashout-001',
      walletAccountId: fixture.wallet.id,
      bankAccountId: fixture.bankAccount.id,
      amount: fromNumber(75),
      postedAt: NOW + 20,
    }
  );
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.movements.length, 2);
  assert.equal(eq(getPersonalFundsBalance(replay.personalFinance), wealthBefore), true);
  assert.equal(eq(bankBefore, fromNumber(2_000)), true);
});

test('wallet-to-contact transfer reserves principal plus fee, captures once and posts fee separately', () => {
  const fixture = fundedWalletFixture();
  const topUp = topUpWallet(fixture.personalFinance, fixture.banking!, fixture.walletPayments, {
    idempotencyKey: 'phase5-contact-topup',
    bankAccountId: fixture.bankAccount.id,
    walletAccountId: fixture.wallet.id,
    amount: fromNumber(300),
    postedAt: NOW + 5,
  });
  assert.equal(topUp.ok, true, topUp.message);
  const wealthBeforeTransfer = getPersonalFundsBalance(topUp.personalFinance);

  const submitted = submitWalletTransfer(
    topUp.personalFinance, fixture.banking!, topUp.state,
    {
      idempotencyKey: 'phase5-contact-transfer-001',
      walletAccountId: fixture.wallet.id,
      contactId: 'contact-alba',
      amount: fromNumber(100),
      submittedAt: NOW + 10,
    }
  );
  assert.equal(submitted.ok, true, submitted.message);
  assert.ok(submitted.walletTransfer);
  assert.equal(submitted.walletTransfer.status, 'SUBMITTED');
  assert.equal(eq(getPersonalFundsBalance(submitted.personalFinance), wealthBeforeTransfer), true);
  assert.equal(eq(
    getPersonalAccountBalance(submitted.personalFinance, fixture.wallet.ledgerAccountCode),
    fromNumber(300)
  ), true);
  const hold = submitted.personalFinance.authorizationHolds.find((item) =>
    item.id === submitted.walletTransfer!.holdId
  );
  assert.equal(hold?.status, 'ACTIVE');
  assert.equal(eq(hold!.amount, fromNumber(100.10)), true);

  const settled = settleWalletTransfer(
    submitted.personalFinance, fixture.banking!, submitted.state,
    submitted.walletTransfer.id, NOW + 11
  );
  assert.equal(settled.ok, true, settled.message);
  assert.equal(settled.walletTransfer?.status, 'SETTLED');
  assert.equal(eq(getPersonalAccountBalance(settled.personalFinance, fixture.wallet.ledgerAccountCode), fromNumber(199.90)), true);
  assert.ok(Math.abs(toNumberClamped(getPersonalFundsBalance(settled.personalFinance)) - 1_899.90) < 1e-9);
  assert.equal(settled.personalFinance.transactions.filter((item) => item.sourceType === 'wallet-transfer').length, 1);
  assert.equal(settled.personalFinance.transactions.filter((item) => item.sourceType === 'wallet-fee').length, 1);
  assert.equal(reconcilePersonalFinance(settled.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(settled.state, settled.personalFinance, fixture.banking!).ok, true);

  const duplicate = settleWalletTransfer(
    settled.personalFinance, fixture.banking!, settled.state,
    submitted.walletTransfer.id, NOW + 12
  );
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.personalFinance.transactions.length, settled.personalFinance.transactions.length);
});

test('QR bank payment authorizes, captures and settles merchant net exactly once; refund stays bounded', () => {
  const fixture = fundedWalletFixture();
  const qr = fixture.walletPayments.qrCodes.find((item) => item.merchantId === 'bv-market')!;
  const wealthBefore = getPersonalFundsBalance(fixture.personalFinance);
  const authorized = authorizeMerchantQrPayment(
    fixture.personalFinance, fixture.banking!, fixture.walletPayments,
    {
      idempotencyKey: 'phase5-qr-bank-pay-001',
      qrCodeId: qr.id,
      sourceKind: 'BANK',
      sourceId: fixture.bankAccount.id,
      amount: fromNumber(100),
      initiatedAt: NOW + 10,
    }
  );
  assert.equal(authorized.ok, true, authorized.message);
  assert.ok(authorized.payment);
  assert.equal(authorized.payment.status, 'AUTHORIZED');
  assert.equal(eq(getPersonalFundsBalance(authorized.personalFinance), wealthBefore), true);
  assert.equal(eq(getPersonalAccountBalance(authorized.personalFinance, fixture.bankAccount.ledgerAccountCode), wealthBefore), true);

  const captured = captureMerchantQrPayment(
    authorized.personalFinance, fixture.banking!, authorized.state,
    authorized.payment.id, NOW + 11
  );
  assert.equal(captured.ok, true, captured.message);
  assert.equal(captured.payment?.status, 'CAPTURED');
  assert.equal(eq(getPersonalFundsBalance(captured.personalFinance), fromNumber(1_900)), true);
  assert.equal(captured.personalFinance.transactions.filter((item) => item.sourceType === 'merchant-payment').length, 1);
  assert.equal(reconcilePersonalFinance(captured.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(captured.state, captured.personalFinance, fixture.banking!).ok, true);

  const duplicateCapture = captureMerchantQrPayment(
    captured.personalFinance, fixture.banking!, captured.state,
    authorized.payment.id, NOW + 12
  );
  assert.equal(duplicateCapture.ok, true);
  assert.equal(duplicateCapture.duplicate, true);
  assert.equal(duplicateCapture.personalFinance.transactions.length, captured.personalFinance.transactions.length);

  const batch = createMerchantSettlementBatch(
    captured.personalFinance, fixture.banking!, captured.state,
    { idempotencyKey: 'phase5-merchant-batch-001', merchantId: 'bv-market', createdAt: NOW + 12 }
  );
  assert.equal(batch.ok, true, batch.message);
  assert.ok(batch.batch);
  assert.equal(eq(batch.batch.grossAmount, fromNumber(100)), true);
  assert.equal(eq(add(batch.batch.merchantNetAmount, batch.batch.merchantFeeAmount), batch.batch.grossAmount), true);
  assert.equal(reconcileWalletPayments(batch.state, captured.personalFinance, fixture.banking!).ok, true);

  const settledBatch = settleMerchantSettlementBatch(
    captured.personalFinance, fixture.banking!, batch.state,
    batch.batch.id, NOW + 13
  );
  assert.equal(settledBatch.ok, true, settledBatch.message);
  assert.equal(settledBatch.batch?.status, 'SETTLED');
  const payment = settledBatch.state.paymentInstructions.find((item) => item.id === authorized.payment!.id)!;
  assert.equal(payment.status, 'SETTLED');
  assert.equal(eq(batch.batch.grossAmount, fromNumber(100)), true);
  assert.equal(eq(batch.batch.merchantFeeAmount, fromNumber(1.55)), true);
  assert.equal(eq(batch.batch.merchantNetAmount, fromNumber(98.45)), true);
  const summary = getMerchantSettlementSummary(settledBatch.state, 'bv-market');
  assert.equal(eq(summary.gross, batch.batch.grossAmount), true);
  assert.equal(eq(add(summary.net, summary.fees), summary.gross), true);
  assert.equal(reconcileWalletPayments(settledBatch.state, captured.personalFinance, fixture.banking!).ok, true);

  const refund = refundMerchantPayment(
    captured.personalFinance, fixture.banking!, settledBatch.state,
    {
      idempotencyKey: 'phase5-merchant-refund-001',
      paymentInstructionId: authorized.payment.id,
      amount: fromNumber(40),
      refundedAt: NOW + 14,
    }
  );
  assert.equal(refund.ok, true, refund.message);
  assert.ok(refund.refund);
  assert.ok(refund.state.paymentInstructions.find((item) => item.id === authorized.payment!.id));
  assert.equal(eq(refund.state.paymentInstructions.find((item) => item.id === authorized.payment!.id)!.refundedAmount, fromNumber(40)), true);
  assert.equal(eq(getPersonalAccountBalance(refund.personalFinance, fixture.bankAccount.ledgerAccountCode), fromNumber(1_940)), true);
  assert.equal(reconcilePersonalFinance(refund.personalFinance).ok, true);
  assert.equal(reconcileWalletPayments(refund.state, refund.personalFinance, fixture.banking!).ok, true);
  const refundedSummary = getMerchantSettlementSummary(refund.state, 'bv-market');
  assert.equal(eq(refundedSummary.refunded, fromNumber(40)), true);
  assert.equal(eq(refundedSummary.net, fromNumber(58.45)), true);

  const persistedState = {
    ...createInitialState(NOW),
    personalFinance: refund.personalFinance,
    banking: fixture.banking,
    walletPayments: refund.state,
  };
  const restored = deserializeAndMigrateState(serializeState(persistedState));
  assert.ok(restored);
  assert.equal(restored.walletPayments?.refunds.length, 1);
  assert.equal(restored.walletPayments?.settlementBatches[0]?.status, 'SETTLED');
  assert.equal(reconcileWalletPayments(
    restored.walletPayments!,
    restored.personalFinance,
    restored.banking!
  ).ok, true);
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), fromNumber(1_940)), true);

  const overRefund = refundMerchantPayment(
    refund.personalFinance, fixture.banking!, refund.state,
    {
      idempotencyKey: 'phase5-merchant-refund-too-much',
      paymentInstructionId: authorized.payment.id,
      amount: fromNumber(61),
      refundedAt: NOW + 15,
    }
  );
  assert.equal(overRefund.ok, false);
  assert.equal(overRefund.reasonCode, 'REFUND_EXCEEDS_CAPTURE');
});

test('dynamic MPM QR locks amount, is single-use and returns to active only after cancellation', () => {
  const fixture = fundedWalletFixture();
  const funded = topUpWallet(
    fixture.personalFinance, fixture.banking!, fixture.walletPayments,
    {
      idempotencyKey: 'phase5-dynamic-qr-wallet-topup',
      bankAccountId: fixture.bankAccount.id,
      walletAccountId: fixture.wallet.id,
      amount: fromNumber(100),
      postedAt: NOW + 5,
    }
  );
  assert.equal(funded.ok, true, funded.message);
  const dynamic = createDynamicMerchantQr(
    funded.personalFinance, fixture.banking!, funded.state,
    {
      idempotencyKey: 'phase5-dynamic-qr-001',
      merchantId: 'sambelia-cafe',
      amount: fromNumber(35),
      createdAt: NOW + 10,
    }
  );
  assert.equal(dynamic.ok, true, dynamic.message);
  assert.equal(dynamic.qrCode?.mode, 'MPM_DYNAMIC');
  assert.ok(dynamic.qrCode);

  const authorized = authorizeMerchantQrPayment(
    funded.personalFinance, fixture.banking!, dynamic.state,
    {
      idempotencyKey: 'phase5-dynamic-payment-001',
      qrCodeId: dynamic.qrCode.id,
      sourceKind: 'WALLET',
      sourceId: fixture.wallet.id,
      initiatedAt: NOW + 11,
    }
  );
  assert.equal(authorized.ok, true, authorized.message);
  assert.equal(authorized.state.qrCodes.find((item) => item.id === dynamic.qrCode!.id)?.status, 'RESERVED');

  const conflict = authorizeMerchantQrPayment(
    authorized.personalFinance, fixture.banking!, authorized.state,
    {
      idempotencyKey: 'phase5-dynamic-payment-conflict',
      qrCodeId: dynamic.qrCode.id,
      sourceKind: 'BANK',
      sourceId: fixture.bankAccount.id,
      initiatedAt: NOW + 12,
    }
  );
  assert.equal(conflict.ok, false);
  assert.equal(conflict.reasonCode, 'QR_PAYMENT_NOT_ALLOWED');

  const cancelled = cancelMerchantQrPayment(
    authorized.personalFinance, fixture.banking!, authorized.state,
    authorized.payment!.id, NOW + 13
  );
  assert.equal(cancelled.ok, true, cancelled.message);
  assert.equal(cancelled.state.qrCodes.find((item) => item.id === dynamic.qrCode!.id)?.status, 'ACTIVE');
  assert.equal(reconcileWalletPayments(cancelled.state, cancelled.personalFinance, fixture.banking!).ok, true);
});

test('merchant onboarding and v26 to v27 save migration preserve all existing personal wealth', () => {
  const fixture = fundedWalletFixture();
  const wealthBefore = getPersonalFundsBalance(fixture.personalFinance);
  const submitted = submitMerchantOnboarding(
    fixture.personalFinance, fixture.banking!, fixture.walletPayments,
    {
      idempotencyKey: 'phase5-new-merchant-001',
      displayName: 'Orman Digital Store',
      category: 'Electronics',
      submittedAt: NOW + 10,
    }
  );
  assert.equal(submitted.ok, true, submitted.message);
  const approved = approveMerchantOnboarding(
    submitted.personalFinance, fixture.banking!, submitted.state,
    submitted.merchant!.id, NOW + 11
  );
  assert.equal(approved.ok, true, approved.message);
  assert.equal(approved.merchant?.status, 'ACTIVE');
  assert.equal(reconcileWalletPayments(approved.state, approved.personalFinance, fixture.banking!).ok, true);
  assert.equal(eq(getPersonalFundsBalance(approved.personalFinance), wealthBefore), true);

  const oldState = {
    ...fixture,
    walletPayments: undefined,
  };
  const raw = serializeState(oldState as never) as unknown as Record<string, unknown>;
  raw.schemaVersion = 26;
  delete raw.walletPayments;
  const restored = deserializeAndMigrateState(raw);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.walletPayments?.walletAccounts.length, 1);
  assert.equal(restored.walletPayments?.merchants.length, 3);
  assert.equal(eq(getPersonalFundsBalance(restored.personalFinance), wealthBefore), true);
  assert.equal(reconcileWalletPayments(
    restored.walletPayments!,
    restored.personalFinance,
    restored.banking!
  ).ok, true);

  const full = {
    ...restored,
    walletPayments: approved.state,
    personalFinance: approved.personalFinance,
  };
  const roundTrip = deserializeAndMigrateState(serializeState(full));
  assert.ok(roundTrip);
  assert.equal(roundTrip.walletPayments?.merchants.length, approved.state.merchants.length);
  assert.equal(reconcileWalletPayments(
    roundTrip.walletPayments!,
    roundTrip.personalFinance,
    roundTrip.banking!
  ).ok, true);
});
