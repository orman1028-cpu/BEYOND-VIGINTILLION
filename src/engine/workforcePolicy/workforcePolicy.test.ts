import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptOfferToPrehire,
  activatePrehireOnStartDate,
  advancePayrollRunStatus,
  approveOvertimeOrder,
  buildDefaultContract,
  buildPlayerEconomicIncomeSummary,
  completeOffboardingAndFinalize,
  computeOvertimeCompensation,
  computeRestaurantWaterfall,
  consentToOvertimeOrder,
  createDigitalOvertimeOrder,
  createInitialWorkforcePolicyState,
  decideEarlyRelease,
  decidePlayerLeaveRequest,
  evaluateAndPromoteEmployee,
  markOutboxCommandSynced,
  modifyEmploymentContract,
  preparePayrollRun,
  recordPerformanceReview,
  reopenConflictForVendorBid,
  reversePayrollRun,
  setRestaurantOperatingMode,
  settlePayrollRun,
  submitOutsideBusinessDisclosure,
  submitPlayerLeaveRequest,
  submitResignationCase,
  validateContractRules,
  validateWorkSchedule,
  withdrawOfferBeforeStart,
  withdrawResignationRequest,
} from './policyEngine';
import { JURISDICTION_RULE_PACKS } from './policyRulePacks';
import { createInitialState, buyFirstRestaurantWhileEmployed } from '../gameEngine';
import { acceptTxtEmployment, contributeTxtSavings } from '../career';
import { fromNumber } from '../bigNum';
import { postPersonalCredit } from '../finance/core';

const T0 = Date.UTC(2027, 0, 1, 8, 0, 0);

test('Case A: Offer accepted moves to PREHIRE and activates ONLY on effective start date', () => {
  const futureStart = T0 + 7 * 86_400_000;
  const contract = { ...buildDefaultContract(futureStart, 'ID-JKT', 'PKWTT', 1), effectiveFrom: futureStart };
  const init = { ...createInitialWorkforcePolicyState(T0, 'ID-JKT', 'OFFERED'), activeContract: contract };

  const accepted = acceptOfferToPrehire(init, T0, true);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.lifecycleState, 'PREHIRE');

  // Cannot activate before effective start date
  const early = activatePrehireOnStartDate(accepted.state, T0 + 86_400_000);
  assert.equal(early.ok, false);
  assert.equal(early.state.lifecycleState, 'PREHIRE');

  // Activates cleanly on start date
  const active = activatePrehireOnStartDate(accepted.state, futureStart);
  assert.equal(active.ok, true);
  assert.equal(active.state.lifecycleState, 'ACTIVE');
});

test('Contract validation blocks PKWT probation, >3m PKWTT probation, and <75% base pay share', () => {
  const badPkwt = { ...buildDefaultContract(T0, 'ID-JKT', 'PKWT', 1), probationMonths: 1 };
  assert.equal(validateContractRules(badPkwt).ok, false);

  const badPkwtt = { ...buildDefaultContract(T0, 'ID-JKT', 'PKWTT', 1), probationMonths: 6 };
  assert.equal(validateContractRules(badPkwtt).ok, false);

  const badWageMix = {
    ...buildDefaultContract(T0, 'ID-JKT', 'PKWTT', 1),
    baseSalaryMonthlyUsd: 600,
    fixedAllowanceMonthlyUsd: 400, // base = 60% < 75%
  };
  assert.equal(validateContractRules(badWageMix).ok, false);
});

test('Leave engine reserves on submission, deducts ONLY on approval, blocks negative balance, and offsets long rest', () => {
  let state = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  const req = submitPlayerLeaveRequest(
    state,
    { idempotencyKey: 'lv-1', leaveType: 'annual', startDateIso: '2027-02-01', endDateIso: '2027-02-03', days: 3, reason: 'Family travel' },
    T0
  );
  assert.equal(req.ok, true);
  const annualAfterSubmit = req.state.leaveBalances.find((b) => b.leaveType === 'annual')!;
  assert.equal(annualAfterSubmit.usedDays, 0);
  assert.equal(annualAfterSubmit.pendingDays, 3);

  // Duplicate idempotency replay
  const dup = submitPlayerLeaveRequest(
    req.state,
    { idempotencyKey: 'lv-1', leaveType: 'annual', startDateIso: '2027-02-01', endDateIso: '2027-02-03', days: 3, reason: 'Family travel' },
    T0
  );
  assert.equal(dup.duplicate, true);

  // Approve -> deducts usedDays and clears pendingDays
  const approved = decidePlayerLeaveRequest(req.state, req.state.leaveRequests[0].requestId, 'APPROVED', 'Coverage ok', T0 + 1000);
  assert.equal(approved.ok, true);
  const annualAfterApprove = approved.state.leaveBalances.find((b) => b.leaveType === 'annual')!;
  assert.equal(annualAfterApprove.usedDays, 3);
  assert.equal(annualAfterApprove.pendingDays, 0);

  // Cannot overdraw remaining 9 days
  const overdraw = submitPlayerLeaveRequest(
    approved.state,
    { idempotencyKey: 'lv-2', leaveType: 'annual', startDateIso: '2027-03-01', endDateIso: '2027-03-15', days: 12, reason: 'Too long' },
    T0 + 2000
  );
  assert.equal(overdraw.ok, false);

  // UU 27/2026: 30-day long rest offsets current-year annual leave
  const lr = submitPlayerLeaveRequest(
    approved.state,
    { idempotencyKey: 'lv-lr', leaveType: 'long_rest', startDateIso: '2027-06-01', endDateIso: '2027-06-30', days: 30, reason: '5-year rest' },
    T0 + 3000
  );
  assert.equal(lr.ok, true);
  const lrApproved = decidePlayerLeaveRequest(lr.state, lr.state.leaveRequests[0].requestId, 'APPROVED', 'Eligible', T0 + 4000);
  assert.equal(lrApproved.ok, true);
  const annualPostLongRest = lrApproved.state.leaveBalances.find((b) => b.leaveType === 'annual')!;
  assert.equal(annualPostLongRest.usedDays, annualPostLongRest.accruedDays);
});

test('Case D & Overtime: requires written order + employee consent + manager approval + daily/weekly caps', () => {
  let state = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  const overCap = createDigitalOvertimeOrder(
    state,
    { idempotencyKey: 'ot-bad', workDateIso: '2027-01-05', hoursRequested: 6, reason: 'Too long' },
    T0
  );
  assert.equal(overCap.ok, false);

  const created = createDigitalOvertimeOrder(
    state,
    { idempotencyKey: 'ot-1', workDateIso: '2027-01-05', hoursRequested: 3, reason: 'Peak fulfillment' },
    T0
  );
  assert.equal(created.ok, true);
  const orderId = created.state.overtimeOrders[0].orderId;

  // Cannot approve without employee consent
  assert.equal(approveOvertimeOrder(created.state, orderId, T0 + 10).ok, false);

  const consented = consentToOvertimeOrder(created.state, orderId, true, T0 + 20);
  assert.equal(consented.ok, true);
  const approved = approveOvertimeOrder(consented.state, orderId, T0 + 30);
  assert.equal(approved.ok, true);

  const expected = computeOvertimeCompensation(state.activeContract!, 3);
  assert.equal(approved.state.overtimeOrders[0].calculatedOvertimePayUsd, expected.overtimePayUsd);
  assert.ok(expected.overtimePayUsd > 0);
});

test('Cases C, H, I: Payroll funding failure retains liability; funded settlement is idempotent', () => {
  let state = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  const ot = createDigitalOvertimeOrder(state, { idempotencyKey: 'ot-p', workDateIso: '2027-01-10', hoursRequested: 2, reason: 'Close' }, T0);
  const otId = ot.state.overtimeOrders[0].orderId;
  state = approveOvertimeOrder(consentToOvertimeOrder(ot.state, otId, true, T0).state, otId, T0).state;

  const calc = preparePayrollRun(state, { periodKey: '2027-01', idempotencyKey: 'pr-2027-01', bonusUsd: 200, nonCashEquityUnits: 10 }, T0);
  assert.equal(calc.ok, true);
  const runId = calc.state.payrollRuns[0].runId;

  // Duplicate period blocked idempotently
  assert.equal(
    preparePayrollRun(calc.state, { periodKey: '2027-01', idempotencyKey: 'pr-2027-01-dup' }, T0).duplicate,
    true
  );

  // Equity excluded from cash gross pay
  const run = calc.state.payrollRuns[0];
  assert.equal(run.nonCashEquityUnits, 10);
  assert.equal(run.grossCashUsd, run.baseSalaryUsd + run.fixedAllowanceUsd + run.overtimePayUsd + 200);

  state = advancePayrollRunStatus(calc.state, runId, 'REVIEWED', T0).state;
  state = advancePayrollRunStatus(state, runId, 'APPROVED', T0).state;

  // Case H: Insufficient corporate funding -> LIABILITY retained, zero cash paid
  const failed = settlePayrollRun(state, runId, 500, T0);
  assert.equal(failed.ok, false);
  assert.equal(failed.funded, false);
  assert.equal(failed.settledNetUsd, 0);
  assert.equal(failed.state.payrollRuns[0].status, 'FUNDING_FAILED');
  assert.equal(failed.state.payrollLiabilityUsd, run.netPayUsd);

  // Case C: Funded retry succeeds and clears liability
  const paid = settlePayrollRun(failed.state, runId, 10_000, T0 + 100);
  assert.equal(paid.ok, true);
  assert.equal(paid.settledNetUsd, run.netPayUsd);
  assert.equal(paid.state.payrollLiabilityUsd, 0);
  assert.equal(paid.state.payrollRuns[0].status, 'RECONCILED');
  assert.equal(paid.state.overtimeOrders[0].status, 'PAID');

  // Case I: Replay returns duplicate with zero second disbursement
  const replay = settlePayrollRun(paid.state, runId, 10_000, T0 + 200);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.settledNetUsd, 0);
});

test('Case D & B (Conflict): Employee buys Restaurant while remaining ACTIVE; vendor bid triggers RECUSAL', () => {
  const base = acceptTxtEmployment(createInitialState(T0)).state;
  const credited = postPersonalCredit(base.personalFinance, {
    idempotencyKey: 'seed-savings-test',
    sourceType: 'legacy-opening-balance',
    sourceReference: 'seed',
    amount: fromNumber(500_000),
    postedAt: T0,
    description: 'Test savings',
  });
  assert.equal(credited.ok, true);
  const funded = {
    ...base,
    personalFinance: credited.state,
    career: { ...base.career!, personalSavings: fromNumber(500_000) },
  };

  const bought = buyFirstRestaurantWhileEmployed(funded);
  assert.equal(bought.ok, true);
  // Employment MUST stay ACTIVE!
  assert.equal(bought.state.career?.status, 'ACTIVE');
  assert.equal(bought.state.businesses.restaurant?.owned, 1);
  assert.equal(bought.state.workforcePolicy?.conflictCases[0].riskTier, 'GREEN');
  assert.equal(bought.state.workforcePolicy?.restaurantConfigs.restaurant?.operatingMode, 'MANAGER_OPERATED');

  // Case B: Restaurant bids to supply TWENTY 8 with procurement authority -> RED / RECUSAL
  const conflict = reopenConflictForVendorBid(bought.state.workforcePolicy!, 'restaurant', true, T0 + 1000);
  assert.equal(conflict.ok, true);
  assert.equal(conflict.state.conflictCases[0].riskTier, 'RED');
  assert.equal(conflict.state.conflictCases[0].status, 'RECUSAL');
  assert.equal(conflict.state.conflictCases[0].recusalRequired, true);
});

test('Case E & Restaurant Waterfall: Revenue != Profit != Owner Distribution; multiple incomes stay separated', () => {
  const wf = computeRestaurantWaterfall({
    entityId: 'restaurant',
    operatingMode: 'MANAGER_OPERATED',
    salesRevenueUsd: 40_000,
    baseStaffPayrollUsd: 6_000,
    retainedEarningsReservePct: 25,
    requestedDistributionUsd: 100_000, // exceeds distributable profit!
  });
  assert.ok(wf.netProfitUsd < wf.salesRevenueUsd);
  assert.equal(wf.ownerDistributionAuthorizedUsd, wf.distributableProfitUsd);
  assert.ok(wf.ownerDistributionAuthorizedUsd < wf.netProfitUsd);

  const summary = buildPlayerEconomicIncomeSummary({
    personalSavingsUsd: 120_000,
    transactions: [
      { sourceType: 'txt-payroll', direction: 'credit', amountUsd: 5_000 },
      { sourceType: 'owner-dividend', direction: 'credit', amountUsd: 3_000 },
      { sourceType: 'freelance-payout', direction: 'credit', amountUsd: 1_500 },
      { sourceType: 'creator-payout', direction: 'credit', amountUsd: 500 },
    ],
    restaurantGrossRevenueUsd: 40_000,
    restaurantDistributableProfitUsd: wf.distributableProfitUsd,
    executiveProfileEligible: true,
  });
  // Restaurant gross revenue ($40k) MUST NOT be counted as personal income!
  assert.equal(summary.totalRecognizedPersonalIncomeUsd, 10_000);
  assert.equal(summary.ledgersSeparated, true);
});

test('Cases F, G, J & Performance/Promotion: Day-1 resign, PKWT legal flag, business continuity, outbox dedup', () => {
  // Pre-start withdrawal
  const prehire = acceptOfferToPrehire(createInitialWorkforcePolicyState(T0, 'ID-JKT', 'OFFERED'), T0).state;
  const withdrawn = withdrawOfferBeforeStart(prehire, 'Accepted another offer', T0 + 10);
  assert.equal(withdrawn.state.lifecycleState, 'WITHDRAWN');

  // Day-1 PKWT early termination flags Pasal 90 Legal Review (no auto-penalty)
  const pkwt = {
    ...createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE'),
    activeContract: buildDefaultContract(T0, 'ID-JKT', 'PKWT', 1),
  };
  const pkwtResign = submitResignationCase(pkwt, { idempotencyKey: 'rsg-pkwt', reason: 'Focus on business' }, T0);
  assert.equal(pkwtResign.ok, true);
  assert.equal(pkwtResign.state.resignationCases[0].legalReviewRequired, true);
  assert.equal(pkwtResign.state.resignationCases[0].preservesPrivateAssets, true);

  // PKWTT immediate early release workflow -> Offboarding -> Resigned (assets preserved)
  let pkwtt = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  pkwtt = setRestaurantOperatingMode(pkwtt, 'restaurant', 'AUTONOMOUS', 20, T0).state;
  const rsg = submitResignationCase(pkwtt, { idempotencyKey: 'rsg-1', reason: 'Entrepreneurship', requestEarlyRelease: true }, T0);
  assert.equal(rsg.state.resignationCases[0].earlyReleaseStatus, 'PENDING');
  const approved = decideEarlyRelease(rsg.state, rsg.state.resignationCases[0].caseId, true, 'Mutual separation signed', T0 + 100);
  const done = completeOffboardingAndFinalize(approved.state, approved.state.resignationCases[0].caseId, T0 + 200);
  assert.equal(done.state.lifecycleState, 'RESIGNED');
  // Business config remains intact after resignation!
  assert.equal(done.state.restaurantConfigs.restaurant?.operatingMode, 'AUTONOMOUS');

  // Outbox sync dedup (Case J)
  assert.ok(done.state.outbox.length >= 1);
  const key = done.state.outbox[0].idempotencyKey;
  const synced = markOutboxCommandSynced(done.state, key);
  assert.equal(synced.outbox.find((c) => c.idempotencyKey === key)?.syncStatus, 'SYNCED');

  // Promotion requires performance review & NEVER activates Executive Profile
  let perf = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  assert.equal(evaluateAndPromoteEmployee(perf, { targetLevel: 2, reason: 'Time served' }, T0).ok, false);
  perf = recordPerformanceReview(
    perf,
    {
      cadence: 'QUARTERLY',
      periodLabel: '2027-Q1',
      scores: { output_delivery: 85, quality: 88, reliability_safety: 90, collaboration: 84, competence: 82, values_conduct: 92 },
      attendanceReliabilityScore: 95,
    },
    T0
  ).state;
  const promo = evaluateAndPromoteEmployee(perf, { targetLevel: 2, reason: 'Strong Q1 scorecard' }, T0 + 1000);
  assert.equal(promo.ok, true);
  assert.equal(promo.state.promotionHistory[0].activatesExecutiveProfile, false);
  assert.equal(promo.state.activeContract?.careerLevel, 2);
});

test('Hardening: 6-day 42h cap, break, night safety, and transitional PP 35/2021 citation layer', () => {
  // Rejects mechanical 6 x 7 = 42h normal schedule
  const invalidSixDay = validateWorkSchedule({
    jurisdictionId: 'ID-JKT',
    pattern: 'SIX_DAY',
    dailyHours: [7, 7, 7, 7, 7, 7],
    weeklyRestDays: 1,
    breakMinutesAfter4Hours: 30,
  });
  assert.equal(invalidSixDay.ok, false);
  assert.equal(invalidSixDay.totalWeeklyHours, 42);

  // Accepts compliant 6-day schedule totaling 40h (5x7 + 1x5)
  const validSixDay = validateWorkSchedule({
    jurisdictionId: 'ID-JKT',
    pattern: 'SIX_DAY',
    dailyHours: [7, 7, 7, 7, 7, 5],
    weeklyRestDays: 1,
    breakMinutesAfter4Hours: 30,
  });
  assert.equal(validSixDay.ok, true);
  assert.equal(validSixDay.totalWeeklyHours, 40);

  // Rejects <30m break after >4 continuous hours
  assert.equal(
    validateWorkSchedule({
      jurisdictionId: 'ID-JKT',
      pattern: 'FIVE_DAY',
      dailyHours: [8, 8, 8, 8, 8],
      weeklyRestDays: 2,
      breakMinutesAfter4Hours: 15,
    }).ok,
    false
  );

  // Rejects night shift (23:00-07:00) without safety verification
  assert.equal(
    validateWorkSchedule({
      jurisdictionId: 'ID-JKT',
      pattern: 'FIVE_DAY',
      dailyHours: [8, 8, 8, 8, 8],
      weeklyRestDays: 2,
      breakMinutesAfter4Hours: 30,
      includesNightWindow23to07: true,
      nightSafetyControlsVerified: false,
    }).ok,
    false
  );

  // Divisor 173 explicitly tagged as TRANSITIONAL_IMPLEMENTING_REG
  assert.equal(JURISDICTION_RULE_PACKS['ID-JKT'].overtime.citation.layer, 'TRANSITIONAL_IMPLEMENTING_REG');
});

test('Hardening: Leave/OT collision, SoD self-approval block, effective-dated contract edits, and resignation withdrawal', () => {
  let state = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');

  // Effective-dated contract modification preserves prior record in contractHistory
  const mod = modifyEmploymentContract(state, { baseSalaryMonthlyUsd: 2800 }, T0 + 86_400_000, T0);
  assert.equal(mod.ok, true);
  assert.equal(mod.state.contractHistory.length, 1);
  assert.equal(mod.state.contractHistory[0].baseSalaryMonthlyUsd, 2400);
  assert.equal(mod.state.activeContract?.baseSalaryMonthlyUsd, 2800);
  state = mod.state;

  // Rejects modification violating 75% base pay share
  const badMod = modifyEmploymentContract(state, { baseSalaryMonthlyUsd: 500, fixedAllowanceMonthlyUsd: 500 }, T0, T0);
  assert.equal(badMod.ok, false);

  // Leave + Overtime date collision guard
  const lv = submitPlayerLeaveRequest(
    state,
    { idempotencyKey: 'lv-col', leaveType: 'annual', startDateIso: '2027-02-10', endDateIso: '2027-02-12', days: 3, reason: 'Trip' },
    T0
  );
  const lvId = lv.state.leaveRequests[0].requestId;
  // Segregation of duties blocks self-approval
  const withMaker = {
    ...lv.state,
    leaveRequests: lv.state.leaveRequests.map((r) => (r.requestId === lvId ? { ...r, makerId: 'emp-1' } : r)),
  };
  assert.equal(decidePlayerLeaveRequest(withMaker, lvId, 'APPROVED', 'Self', T0, 'HR', 'emp-1').ok, false);
  const lvApproved = decidePlayerLeaveRequest(withMaker, lvId, 'APPROVED', 'OK', T0, 'HR', 'mgr-1');
  assert.equal(lvApproved.ok, true);

  // Overtime overlapping approved leave date MUST be blocked
  const otCollision = createDigitalOvertimeOrder(
    lvApproved.state,
    { idempotencyKey: 'ot-col', workDateIso: '2027-02-11', hoursRequested: 2, reason: 'Conflict test' },
    T0
  );
  assert.equal(otCollision.ok, false);

  // Resignation withdrawal restores ACTIVE while keeping audit record
  const rsg = submitResignationCase(lvApproved.state, { idempotencyKey: 'rsg-w', reason: 'Changed mind' }, T0);
  assert.equal(rsg.state.lifecycleState, 'NOTICE_PERIOD');
  const withdrawn = withdrawResignationRequest(rsg.state, rsg.state.resignationCases[0].caseId, 'Staying on team', T0 + 100);
  assert.equal(withdrawn.ok, true);
  assert.equal(withdrawn.state.lifecycleState, 'ACTIVE');
  assert.equal(withdrawn.state.resignationCases[0].status, 'WITHDRAWN');
});

test('Hardening: Immutable payroll reversal, no duplicate FUNDING_FAILED liability, and restaurant liquidity/loss caps', () => {
  let state = createInitialWorkforcePolicyState(T0, 'ID-JKT', 'ACTIVE');
  const calc = preparePayrollRun(state, { periodKey: '2027-03', idempotencyKey: 'pr-2027-03' }, T0);
  const runId = calc.state.payrollRuns[0].runId;
  const netPay = calc.state.payrollRuns[0].netPayUsd;

  // SoD blocks self-approval on payroll
  const withMaker = {
    ...calc.state,
    payrollRuns: calc.state.payrollRuns.map((r) => (r.runId === runId ? { ...r, makerId: 'fin-1' } : r)),
  };
  assert.equal(advancePayrollRunStatus(withMaker, runId, 'APPROVED', T0, 'fin-1').ok, false);

  state = advancePayrollRunStatus(withMaker, runId, 'REVIEWED', T0, 'fin-2').state;
  state = advancePayrollRunStatus(state, runId, 'APPROVED', T0, 'fin-2').state;

  // Two consecutive FUNDING_FAILED retries must NOT double-count liability
  const fail1 = settlePayrollRun(state, runId, 0, T0);
  assert.equal(fail1.state.payrollLiabilityUsd, netPay);
  const fail2 = settlePayrollRun(fail1.state, runId, 0, T0 + 10);
  assert.equal(fail2.state.payrollLiabilityUsd, netPay);

  // Funded settlement succeeds, then immutable reversal preserves original run
  const settled = settlePayrollRun(fail2.state, runId, 20_000, T0 + 20);
  assert.equal(settled.ok, true);
  assert.equal(settled.state.payrollLiabilityUsd, 0);

  const reversed = reversePayrollRun(settled.state, runId, 'Correction cycle', T0 + 30);
  assert.equal(reversed.ok, true);
  assert.equal(reversed.reversedNetUsd, netPay);
  assert.equal(reversed.state.payrollRuns.length, 2); // original + immutable adjustment entry
  assert.equal(reversed.state.payrollRuns.find((r) => r.runId === `REV-${runId}`)?.reversalOfRunId, runId);
  assert.equal(reversePayrollRun(reversed.state, runId, 'Duplicate', T0 + 40).duplicate, true);

  // Restaurant waterfall: operating loss => 0 tax, 0 retained, 0 distribution
  const lossWf = computeRestaurantWaterfall({
    entityId: 'restaurant',
    operatingMode: 'AUTONOMOUS',
    salesRevenueUsd: 10_000,
    baseStaffPayrollUsd: 6_000,
    requestedDistributionUsd: 5_000,
  });
  assert.equal(lossWf.operatingLoss, true);
  assert.equal(lossWf.taxesAndObligationsUsd, 0);
  assert.equal(lossWf.ownerDistributionAuthorizedUsd, 0);

  // Restaurant waterfall: available cash liquidity caps distribution below paper profit
  const cashCappedWf = computeRestaurantWaterfall({
    entityId: 'restaurant',
    operatingMode: 'OWNER_OPERATED',
    salesRevenueUsd: 50_000,
    baseStaffPayrollUsd: 6_000,
    retainedEarningsReservePct: 20,
    requestedDistributionUsd: 50_000,
    availableRestaurantCashUsd: 1_500,
  });
  assert.ok(cashCappedWf.distributableProfitUsd > 1_500);
  assert.equal(cashCappedWf.ownerDistributionAuthorizedUsd, 1_500);
});
