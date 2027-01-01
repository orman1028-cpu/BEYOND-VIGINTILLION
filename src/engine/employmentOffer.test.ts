import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptTxtEmployment,
  buildTxtEmploymentOfferSummary,
  deriveTxtEmployeeId,
  deriveTxtOfferReferenceNumber,
  normalizeCareerState,
  resolveTxtPlayerDisplayName,
  startTxtCareerFromLegacy,
} from './career';
import { createInitialState } from './gameEngine';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { getPersonalFundsBalance } from './finance/core';

const FIXED_TS = Date.UTC(2027, 0, 1, 8, 0, 0);

test('offer reference numbers and employee IDs are deterministic and strictly distinct', () => {
  const refA = deriveTxtOfferReferenceNumber(FIXED_TS, 1);
  const refB = deriveTxtOfferReferenceNumber(FIXED_TS, 1);
  assert.equal(refA, refB);
  assert.match(refA, /^TXT-OFF-\d{8}-L1-[0-9A-F]{4}$/);

  const empA = deriveTxtEmployeeId(FIXED_TS, refA);
  const empB = deriveTxtEmployeeId(FIXED_TS, refA);
  assert.equal(empA, empB);
  assert.match(empA, /^TXT-EMP-\d{4}-[0-9A-F]{6}$/);
  assert.notEqual(empA, refA);
});

test('resolveTxtPlayerDisplayName preserves valid profile names including Founder', () => {
  const state = createInitialState(FIXED_TS);
  assert.equal(resolveTxtPlayerDisplayName(state.playerProfile), 'Founder');
  assert.equal(
    resolveTxtPlayerDisplayName({ ...state.playerProfile!, displayName: 'Elena Vance' }),
    'Elena Vance'
  );
  assert.equal(
    resolveTxtPlayerDisplayName({ ...state.playerProfile!, displayName: '   ' }),
    'Candidate'
  );
  assert.equal(resolveTxtPlayerDisplayName(undefined), 'Candidate');
});

test('initial offer summary reflects authoritative config and surfaces unconfigured params', () => {
  const state = createInitialState(FIXED_TS);
  const offer = buildTxtEmploymentOfferSummary(state);

  assert.equal(offer.appointmentState, 'OFFER_PENDING_ACCEPTANCE');
  assert.equal(offer.employmentStatusLabel, 'OFFER PENDING ACCEPTANCE');
  assert.equal(offer.positionTitle, 'Junior Employee');
  assert.equal(offer.gradeLabel, 'Level 1');
  assert.equal(offer.department, 'Operations');
  assert.equal(offer.employeeId, null);
  assert.equal(offer.effectiveDate, null);

  // Schedule invariants: 08:00 scheduled start, 07:00–09:00 clock-in window, 8h work + 30m break = 8.5h
  assert.equal(offer.schedule.scheduledStartLabel, '08:00');
  assert.equal(offer.schedule.scheduledEndLabel, '16:30');
  assert.equal(offer.schedule.clockInWindowLabel, '07:00–09:00');
  assert.equal(offer.schedule.standardWorkHours, 8);
  assert.equal(offer.schedule.breakMinutes, 30);
  assert.equal(offer.schedule.breakIncludedInWorkHours, false);
  assert.equal(offer.schedule.totalShiftHours, 8.5);

  // Honest unconfigured fields (never fabricated)
  assert.equal(offer.compensation.scheduledPaymentDate, null);
  assert.equal(offer.schedule.gracePeriod, null);
  assert.equal(offer.leave.accrualSchedule, null);
  assert.equal(offer.leave.carryOverExpiryRule, null);
  assert.equal(offer.leave.allowNegativeBalance, false);
  assert.equal(offer.leave.items.length, 9);

  // Reconciled overtime discrepancy disclosure
  assert.equal(offer.overtime.liveMaxHoursPerShift, 1);
  assert.equal(offer.overtime.rulePackMaxDailyHours, 4);
  assert.match(offer.overtime.discrepancyNotice, /1h/);
  assert.match(offer.overtime.discrepancyNotice, /4h/);
});

test('acceptTxtEmployment rejects unchecked declaration and mismatched offer reference', () => {
  const state = createInitialState(FIXED_TS);
  const offerRef = state.career!.offerReferenceNumber!;

  const unchecked = acceptTxtEmployment(state, {
    termsAccepted: false,
    expectedOfferRef: offerRef,
  });
  assert.equal(unchecked.ok, false);
  assert.equal(unchecked.state.career?.status, 'OFFER_PENDING');
  assert.equal(unchecked.state.career?.employeeId, null);

  const mismatched = acceptTxtEmployment(state, {
    termsAccepted: true,
    expectedOfferRef: 'TXT-OFF-99999999-L1-DEAD',
  });
  assert.equal(mismatched.ok, false);
  assert.equal(mismatched.state.career?.status, 'OFFER_PENDING');
  assert.equal(mismatched.state.career?.employeeId, null);
});

test('acceptTxtEmployment transitions atomically with zero payout and full HR integration', () => {
  const state = createInitialState(FIXED_TS);
  const offerRef = state.career!.offerReferenceNumber!;
  const initialPersonal = getPersonalFundsBalance(state.personalFinance);

  const res = acceptTxtEmployment(state, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  assert.equal(res.ok, true);
  assert.equal(res.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.equal(res.offerReferenceNumber, offerRef);
  assert.ok(res.employeeId && res.employeeId.startsWith('TXT-EMP-'));
  assert.notEqual(res.employeeId, offerRef);

  const career = res.state.career!;
  assert.equal(career.status, 'ACTIVE');
  assert.equal(career.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.equal(career.employeeId, res.employeeId);
  assert.equal(career.effectiveDate, res.effectiveDate);
  assert.equal(career.termsAcceptedAt, res.effectiveDate);
  assert.equal(career.joinedAt, res.effectiveDate);

  // Strict accounting separation & zero immediate salary payout
  assert.equal(res.state.cash.m, 0);
  assert.equal(career.personalSavings.m, 0);
  assert.equal(career.lifetimeCareerEarnings.m, 0);
  assert.equal(career.payrollHistory.length, 0);
  assert.equal(getPersonalFundsBalance(res.state.personalFinance).m, initialPersonal.m);

  // Workforce policy & leave balances activated, idempotent outbox command recorded
  assert.equal(res.state.workforcePolicy?.lifecycleState, 'ACTIVE');
  assert.equal(res.state.workforcePolicy?.leaveBalances.length, 9);
  assert.equal(res.state.workforcePolicy?.activeContract?.checklistVerified.contractTermsRead, true);
  assert.equal(
    res.state.workforcePolicy?.outbox.filter((c) => c.commandType === 'WORKFORCE_OFFER_ACCEPTED').length,
    1
  );
});

test('acceptTxtEmployment is strictly idempotent on duplicate/retry calls', () => {
  const state = createInitialState(FIXED_TS);
  const offerRef = state.career!.offerReferenceNumber!;
  const first = acceptTxtEmployment(state, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  assert.equal(first.ok, true);

  const second = acceptTxtEmployment(first.state, {
    termsAccepted: true,
    expectedOfferRef: offerRef,
  });
  assert.equal(second.ok, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.employeeId, first.employeeId);
  assert.equal(second.state.career?.employeeId, first.state.career?.employeeId);
  assert.equal(second.state.career?.joinedAt, first.state.career?.joinedAt);
  assert.equal(second.state.cash.m, 0);
  assert.equal(second.state.career?.payrollHistory.length, 0);
  assert.equal(
    second.state.workforcePolicy?.outbox.filter((c) => c.commandType === 'WORKFORCE_OFFER_ACCEPTED').length,
    1
  );
});

test('serialization round-trip preserves appointment metadata and backfills older active saves', () => {
  const state = createInitialState(FIXED_TS);
  const accepted = acceptTxtEmployment(state, {
    termsAccepted: true,
    expectedOfferRef: state.career!.offerReferenceNumber!,
  });
  const encoded = serializeState(accepted.state);
  const decoded = deserializeAndMigrateState(encoded);
  assert.equal(decoded?.career?.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.equal(decoded?.career?.employeeId, accepted.employeeId);
  assert.equal(decoded?.career?.offerReferenceNumber, accepted.offerReferenceNumber);
  assert.equal(decoded?.career?.effectiveDate, accepted.effectiveDate);

  // Older save lacking new optional appointment fields
  const olderCareer = normalizeCareerState(
    {
      status: 'ACTIVE',
      positionId: 'employee',
      level: 2,
      departmentId: 'operations',
      joinedAt: FIXED_TS,
      completedShifts: 3,
      experiencePoints: 300,
    },
    FIXED_TS
  );
  assert.equal(olderCareer.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.equal(olderCareer.completedShifts, 3);
  assert.equal(olderCareer.level, 2);
  assert.ok(olderCareer.offerReferenceNumber?.startsWith('TXT-OFF-'));
  assert.ok(olderCareer.employeeId?.startsWith('TXT-EMP-'));
  assert.notEqual(olderCareer.employeeId, olderCareer.offerReferenceNumber);
});

test('startTxtCareerFromLegacy activates appointment metadata and workforce policy', () => {
  const state = { ...createInitialState(FIXED_TS), career: undefined };
  const joined = startTxtCareerFromLegacy(state);
  assert.equal(joined.ok, true);
  assert.equal(joined.appointmentState, 'ACTIVE_EMPLOYEE');
  assert.ok(joined.employeeId?.startsWith('TXT-EMP-'));
  assert.equal(joined.state.workforcePolicy?.lifecycleState, 'ACTIVE');
  assert.equal(joined.state.cash.m, 0);
});
