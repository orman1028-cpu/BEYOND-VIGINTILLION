import test from 'node:test';
import assert from 'node:assert/strict';
import { add, eq, fromNumber, ZERO } from '../bigNum';
import { createInitialState } from '../gameEngine';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import {
  getPersonalAccountAvailableBalance,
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
  type BankingState,
} from './banking';
import {
  cancelInterbankInstruction,
  createInitialInterbankState,
  createInterbankClearingBatch,
  deserializeInterbankState,
  processInterbankRail,
  reconcileInterbankState,
  requestInterbankReturn,
  routeInterbankInstruction,
  serializeInterbankState,
  settleInterbankBatch,
  submitInterbankTransfer,
} from './interbank';

const NOW = Date.UTC(2026, 5, 1, 8, 0, 0);

function product(institutionId: string) {
  return BANK_ACCOUNT_PRODUCTS.find((item) =>
    item.id === institutionId + '.basic-savings'
  )!;
}

function fundedTwoBankState(amount = 1_200) {
  const initial = createInitialState(NOW);
  let personalFinance = initial.personalFinance;
  let banking = createInitialBankingState();
  const first = openBankAccount(personalFinance, banking, {
    idempotencyKey: 'phase4-fixture:open-bca',
    institutionId: 'bca',
    productId: product('bca').id,
    postedAt: NOW + 1,
    consentAccepted: true,
  });
  assert.equal(first.ok, true, first.message);
  assert.ok(first.account);
  const credit = postPersonalCredit(first.personalFinance, {
    idempotencyKey: 'phase4-fixture:opening-income',
    sourceType: 'txt-payroll',
    sourceReference: 'phase4-fixture:opening-income',
    personalAccountCode: first.account!.ledgerAccountCode,
    amount: fromNumber(amount),
    postedAt: NOW + 1,
    description: 'Phase 4 test opening income',
  });
  assert.equal(credit.ok, true, credit.message);
  personalFinance = credit.state;
  banking = first.banking;

  const second = openBankAccount(personalFinance, banking, {
    idempotencyKey: 'phase4-fixture:open-bri',
    institutionId: 'bri',
    productId: product('bri').id,
    postedAt: NOW + 2,
    consentAccepted: true,
  });
  assert.equal(second.ok, true, second.message);
  assert.ok(second.account);
  personalFinance = second.personalFinance;
  banking = second.banking;

  return {
    personalFinance,
    banking,
    interbank: createInitialInterbankState(),
    source: first.account!,
    destination: second.account!,
  };
}

function submit(
  fixture: ReturnType<typeof fundedTwoBankState>,
  railId: 'BI_FAST_SIM' | 'SKNBI_SIM' = 'BI_FAST_SIM',
  amount = 100,
  key = 'phase4-transfer-001',
  submittedAt = NOW + 10
) {
  return submitInterbankTransfer(
    fixture.personalFinance,
    fixture.banking,
    fixture.interbank,
    {
      idempotencyKey: key,
      sourceAccountId: fixture.source.id,
      destinationAccountId: fixture.destination.id,
      railId,
      principalAmount: fromNumber(amount),
      submittedAt,
    }
  );
}

test('interbank transfer reserves funds, clears participant obligations and posts one net settlement', () => {
  const fixture = fundedTwoBankState();
  const wealthBefore = getPersonalFundsBalance(fixture.personalFinance);
  const sourceBefore = getPersonalAccountBalance(fixture.personalFinance, fixture.source.ledgerAccountCode);
  const transactionCountBefore = fixture.personalFinance.transactions.length;

  const submitted = submit(fixture);
  assert.equal(submitted.ok, true, submitted.message);
  assert.ok(submitted.instruction);
  assert.equal(submitted.instruction.status, 'SUBMITTED');
  assert.equal(submitted.personalFinance.transactions.length, transactionCountBefore);
  assert.equal(eq(getPersonalFundsBalance(submitted.personalFinance), wealthBefore), true);
  assert.equal(eq(
    getPersonalAccountAvailableBalance(submitted.personalFinance, fixture.source.ledgerAccountCode),
    fromNumber(1_099.75)
  ), true);
  assert.equal(eq(
    getPersonalAccountBalance(submitted.personalFinance, fixture.source.ledgerAccountCode),
    sourceBefore
  ), true);

  const duplicateSubmission = submit({
    ...fixture,
    personalFinance: submitted.personalFinance,
    interbank: submitted.state,
  }, 'BI_FAST_SIM', 100, 'phase4-transfer-001', NOW + 10);
  assert.equal(duplicateSubmission.ok, true);
  assert.equal(duplicateSubmission.duplicate, true);
  assert.equal(duplicateSubmission.personalFinance.transactions.length, transactionCountBefore);

  const routed = routeInterbankInstruction(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    submitted.instruction!.id,
    NOW + 11
  );
  assert.equal(routed.ok, true, routed.message);
  assert.equal(routed.instruction?.status, 'ROUTED');

  const cleared = createInterbankClearingBatch(
    routed.personalFinance,
    fixture.banking,
    routed.state,
    {
      idempotencyKey: 'phase4-clearing-bi-fast-001',
      railId: 'BI_FAST_SIM',
      createdAt: NOW + 12,
    }
  );
  assert.equal(cleared.ok, true, cleared.message);
  assert.ok(cleared.batch);
  assert.equal(cleared.batch.status, 'CLEARED');
  const netPosition = cleared.batch.participantPositions.reduce(
    (sum, position) => add(sum, position.netPayable),
    ZERO
  );
  assert.equal(eq(netPosition, ZERO), true);
  assert.equal(eq(cleared.batch.totalPrincipal, ZERO), false);
  assert.equal(reconcileInterbankState(cleared.state, fixture.banking, cleared.personalFinance).ok, true);

  const settled = settleInterbankBatch(
    cleared.personalFinance,
    fixture.banking,
    cleared.state,
    cleared.batch.id,
    NOW + 13
  );
  assert.equal(settled.ok, true, settled.message);
  assert.equal(settled.batch?.status, 'SETTLED');
  assert.equal(settled.personalFinance.transactions.length, transactionCountBefore + 2);
  assert.equal(eq(
    getPersonalAccountBalance(settled.personalFinance, fixture.source.ledgerAccountCode),
    fromNumber(1_099.75)
  ), true);
  assert.equal(eq(
    getPersonalAccountBalance(settled.personalFinance, fixture.destination.ledgerAccountCode),
    fromNumber(100)
  ), true);
  assert.equal(eq(
    getPersonalFundsBalance(settled.personalFinance),
    fromNumber(1_199.75)
  ), true);
  assert.equal(eq(getPersonalFundsBalance(settled.personalFinance), fromNumber(1_199.75)), true);
  assert.equal(reconcilePersonalFinance(settled.personalFinance).ok, true);
  assert.equal(reconcileBanking(fixture.banking, settled.personalFinance).ok, true);
  assert.equal(reconcileInterbankState(settled.state, fixture.banking, settled.personalFinance).ok, true);

  const fullSave = {
    ...createInitialState(NOW),
    personalFinance: settled.personalFinance,
    banking: fixture.banking,
    interbank: settled.state,
  };
  const serializedSave = serializeState(fullSave);
  const restoredSave = deserializeAndMigrateState(serializedSave);
  assert.ok(restoredSave, 'Full v26 save must deserialize after interbank settlement');
  assert.equal(restoredSave!.interbank?.instructions[0]?.status, 'SETTLED');
  assert.equal(reconcileInterbankState(
    restoredSave!.interbank!,
    restoredSave!.banking!,
    restoredSave!.personalFinance
  ).ok, true);

  const transactionCountAfter = settled.personalFinance.transactions.length;
  const duplicateSettlement = settleInterbankBatch(
    settled.personalFinance,
    fixture.banking,
    settled.state,
    cleared.batch.id,
    NOW + 14
  );
  assert.equal(duplicateSettlement.ok, true);
  assert.equal(duplicateSettlement.duplicate, true);
  assert.equal(duplicateSettlement.personalFinance.transactions.length, transactionCountAfter);

  const duplicateClearing = createInterbankClearingBatch(
    settled.personalFinance,
    fixture.banking,
    settled.state,
    {
      idempotencyKey: 'phase4-clearing-bi-fast-001',
      railId: 'BI_FAST_SIM',
      createdAt: NOW + 12,
    }
  );
  assert.equal(duplicateClearing.ok, true);
  assert.equal(duplicateClearing.duplicate, true);
});

test('zero-delay real-time rail settles at due time despite a marginally earlier processing clock', () => {
  const fixture = fundedTwoBankState();
  const submittedAt = NOW + 50;
  const submitted = submit(fixture, 'BI_FAST_SIM', 60, 'phase4-fast-clock-boundary-001', submittedAt);
  assert.equal(submitted.ok, true, submitted.message);

  const processed = processInterbankRail(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    'BI_FAST_SIM',
    submittedAt - 1
  );
  assert.equal(processed.ok, true, processed.message);
  const settledInstruction = processed.state.instructions.find((item) => item.id === submitted.instruction!.id);
  assert.equal(settledInstruction?.status, 'SETTLED');
  assert.equal(processed.batch?.status, 'SETTLED');
  assert.equal(settledInstruction?.settledAt, submittedAt);
  assert.equal(reconcileInterbankState(processed.state, fixture.banking, processed.personalFinance).ok, true);
});

test('SKNBI simulation waits for its batch settlement window and then posts exactly once', () => {
  const fixture = fundedTwoBankState();
  const submitted = submit(fixture, 'SKNBI_SIM', 125, 'phase4-sknbi-001');
  assert.equal(submitted.ok, true, submitted.message);
  const processedAt = NOW + 100;
  const cleared = processInterbankRail(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    'SKNBI_SIM',
    processedAt
  );
  assert.equal(cleared.ok, true, cleared.message);
  assert.ok(cleared.batch);
  assert.equal(cleared.batch.status, 'CLEARED');
  const countBeforeSettlement = cleared.personalFinance.transactions.length;

  const early = settleInterbankBatch(
    cleared.personalFinance,
    fixture.banking,
    cleared.state,
    cleared.batch.id,
    cleared.batch.settlementDueAt - 1
  );
  assert.equal(early.ok, true);
  assert.equal(early.reasonCode, 'SETTLEMENT_NOT_DUE');
  assert.equal(early.personalFinance.transactions.length, countBeforeSettlement);

  const settled = settleInterbankBatch(
    cleared.personalFinance,
    fixture.banking,
    cleared.state,
    cleared.batch.id,
    cleared.batch.settlementDueAt
  );
  assert.equal(settled.ok, true, settled.message);
  assert.equal(settled.batch?.status, 'SETTLED');
  assert.equal(settled.personalFinance.transactions.length, countBeforeSettlement + 2);
  assert.equal(reconcileInterbankState(settled.state, fixture.banking, settled.personalFinance).ok, true);
});

test('cancelling an un-routed instruction releases its hold without posting or losing funds', () => {
  const fixture = fundedTwoBankState();
  const before = getPersonalFundsBalance(fixture.personalFinance);
  const count = fixture.personalFinance.transactions.length;
  const submitted = submit(fixture, 'SKNBI_SIM', 75, 'phase4-cancel-001');
  assert.equal(submitted.ok, true, submitted.message);

  const cancelled = cancelInterbankInstruction(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    submitted.instruction!.id,
    NOW + 20
  );
  assert.equal(cancelled.ok, true, cancelled.message);
  assert.equal(cancelled.instruction?.status, 'CANCELLED');
  assert.equal(cancelled.personalFinance.transactions.length, count);
  assert.equal(eq(getPersonalFundsBalance(cancelled.personalFinance), before), true);
  const hold = cancelled.personalFinance.authorizationHolds.find((item) =>
    item.id === submitted.instruction!.holdId
  );
  assert.equal(hold?.status, 'RELEASED');
  assert.equal(reconcilePersonalFinance(cancelled.personalFinance).ok, true);
  assert.equal(reconcileInterbankState(cancelled.state, fixture.banking, cancelled.personalFinance).ok, true);
});

test('failed batch settlement is atomic and leaves an exception that can be retried', () => {
  const fixture = fundedTwoBankState();
  const submitted = submit(fixture, 'BI_FAST_SIM', 80, 'phase4-exception-001');
  assert.equal(submitted.ok, true, submitted.message);
  const routed = routeInterbankInstruction(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    submitted.instruction!.id,
    NOW + 21
  );
  assert.equal(routed.ok, true);
  const cleared = createInterbankClearingBatch(
    routed.personalFinance,
    fixture.banking,
    routed.state,
    { idempotencyKey: 'phase4-exception-batch-001', railId: 'BI_FAST_SIM', createdAt: NOW + 22 }
  );
  assert.equal(cleared.ok, true);
  const originalTransactionCount = cleared.personalFinance.transactions.length;
  const frozenBanking: BankingState = {
    ...fixture.banking,
    accounts: fixture.banking.accounts.map((account) => account.id === fixture.destination.id
      ? { ...account, status: 'FROZEN' as const }
      : account),
  };
  const failed = settleInterbankBatch(
    cleared.personalFinance,
    frozenBanking,
    cleared.state,
    cleared.batch!.id,
    NOW + 23
  );
  assert.equal(failed.ok, true);
  assert.equal(failed.reasonCode, 'SETTLEMENT_PRECONDITION_FAILED');
  assert.equal(failed.batch?.status, 'EXCEPTION');
  assert.equal(failed.personalFinance.transactions.length, originalTransactionCount);
  assert.equal(reconcilePersonalFinance(failed.personalFinance).ok, true);
  assert.equal(reconcileInterbankState(failed.state, frozenBanking, failed.personalFinance).ok, true);

  const activeBanking: BankingState = {
    ...frozenBanking,
    accounts: frozenBanking.accounts.map((account) => account.id === fixture.destination.id
      ? { ...account, status: 'ACTIVE' as const }
      : account),
  };
  const retried = settleInterbankBatch(
    failed.personalFinance,
    activeBanking,
    failed.state,
    failed.batch!.id,
    NOW + 24
  );
  assert.equal(retried.ok, true, retried.message);
  assert.equal(retried.batch?.status, 'SETTLED');
  assert.equal(reconcileInterbankState(retried.state, activeBanking, retried.personalFinance).ok, true);
});

test('settled transfer return is a new fee-free transfer and preserves original audit history', () => {
  const fixture = fundedTwoBankState();
  const submitted = submit(fixture, 'BI_FAST_SIM', 100, 'phase4-return-original-001');
  assert.equal(submitted.ok, true, submitted.message);
  const processed = processInterbankRail(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    'BI_FAST_SIM',
    NOW + 30
  );
  assert.equal(processed.ok, true, processed.message);
  const original = processed.state.instructions.find((item) =>
    item.id === submitted.instruction!.id
  );
  assert.equal(original?.status, 'SETTLED');
  assert.ok(original?.coreTransactionId);

  const requested = requestInterbankReturn(
    processed.personalFinance,
    fixture.banking,
    processed.state,
    original!.id,
    NOW + 31
  );
  assert.equal(requested.ok, true, requested.message);
  assert.equal(requested.instruction?.returnOf, original!.id);
  const repeatedRequest = requestInterbankReturn(
    requested.personalFinance,
    fixture.banking,
    requested.state,
    original!.id,
    NOW + 32
  );
  assert.equal(repeatedRequest.ok, true);
  assert.equal(repeatedRequest.duplicate, true);
  assert.equal(repeatedRequest.state.instructions.length, requested.state.instructions.length);

  const returnProcessed = processInterbankRail(
    requested.personalFinance,
    fixture.banking,
    requested.state,
    'BI_FAST_SIM',
    NOW + 33
  );
  assert.equal(returnProcessed.ok, true, returnProcessed.message);
  assert.equal(returnProcessed.state.instructions.find((item) => item.id === original!.id)?.status, 'RETURNED');
  const reverse = returnProcessed.state.instructions.find((item) => item.id === requested.instruction!.id);
  assert.equal(reverse?.status, 'SETTLED');
  assert.equal(eq(reverse!.feeAmount, ZERO), true);
  assert.equal(eq(
    getPersonalAccountBalance(returnProcessed.personalFinance, fixture.source.ledgerAccountCode),
    fromNumber(1_199.75)
  ), true);
  assert.equal(eq(
    getPersonalAccountBalance(returnProcessed.personalFinance, fixture.destination.ledgerAccountCode),
    ZERO
  ), true);
  assert.equal(reconcileInterbankState(returnProcessed.state, fixture.banking, returnProcessed.personalFinance).ok, true);
});

test('cancelled return releases its reservation and allows a new tracked return attempt', () => {
  const fixture = fundedTwoBankState();
  const submitted = submit(fixture, 'BI_FAST_SIM', 100, 'phase4-return-cancel-original-001');
  assert.equal(submitted.ok, true, submitted.message);
  const processed = processInterbankRail(
    submitted.personalFinance,
    fixture.banking,
    submitted.state,
    'BI_FAST_SIM',
    NOW + 40
  );
  assert.equal(processed.ok, true, processed.message);
  const originalId = submitted.instruction!.id;
  const firstReturn = requestInterbankReturn(
    processed.personalFinance,
    fixture.banking,
    processed.state,
    originalId,
    NOW + 41
  );
  assert.equal(firstReturn.ok, true, firstReturn.message);
  const returnId = firstReturn.instruction!.id;
  const cancelled = cancelInterbankInstruction(
    firstReturn.personalFinance,
    fixture.banking,
    firstReturn.state,
    returnId,
    NOW + 42
  );
  assert.equal(cancelled.ok, true, cancelled.message);
  assert.equal(cancelled.state.instructions.find((item) => item.id === originalId)?.status, 'SETTLED');
  assert.equal(cancelled.state.instructions.find((item) => item.id === originalId)?.returnInstructionId, null);
  assert.equal(cancelled.state.instructions.find((item) => item.id === returnId)?.status, 'CANCELLED');
  assert.equal(reconcileInterbankState(cancelled.state, fixture.banking, cancelled.personalFinance).ok, true);

  const retried = requestInterbankReturn(
    cancelled.personalFinance,
    fixture.banking,
    cancelled.state,
    originalId,
    NOW + 43
  );
  assert.equal(retried.ok, true, retried.message);
  assert.equal(retried.duplicate, false);
  assert.notEqual(retried.instruction!.id, returnId);
  assert.equal(retried.state.instructions.find((item) => item.id === originalId)?.status, 'RETURN_PENDING');
  assert.equal(reconcileInterbankState(retried.state, fixture.banking, retried.personalFinance).ok, true);
});

test('interbank state round-trips and reconciles with holds before settlement', () => {
  const fixture = fundedTwoBankState();
  const submitted = submit(fixture, 'SKNBI_SIM', 55, 'phase4-save-001');
  assert.equal(submitted.ok, true, submitted.message);
  const serialized = serializeInterbankState(submitted.state);
  const restored = deserializeInterbankState(serialized);
  assert.ok(restored);
  assert.equal(reconcileInterbankState(restored!, fixture.banking, submitted.personalFinance).ok, true);
  assert.equal(restored!.instructions[0]?.status, 'SUBMITTED');
  assert.equal(eq(getPersonalFundsBalance(submitted.personalFinance), fromNumber(1_200)), true);
});
