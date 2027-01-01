import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from './gameEngine';
import type { GameState } from './types';
import {
  acceptTxtEmployment,
  authorizeTxtOffScheduleAssignment,
  clockInTxtShift,
  clockOutTxtShift,
  getTxtCareerAnalytics,
  resolveClockInEligibility,
  setTxtShiftSlot,
  DEFAULT_TXT_MINIMUM_REST_MINUTES,
} from './career';
import { advanceWorldTime } from './worldTime';
import { serializeState, deserializeAndMigrateState } from './saveManager';
import { evaluateMonotonicClockIntegrity } from './calendar/corporateTimeAuthority';
import {
  buildLeaveDecisionEmail,
  buildPromotionApprovedEmail,
  buildPerformanceReviewScheduledEmail,
  composeExecutiveMessage,
  deleteExecutiveDraft,
  dispatchCorporateLifecycleEmail,
  getUnreadExecutiveMessageCount,
  markExecutiveMessageRead,
  saveExecutiveDraft,
  sendExecutiveDraft,
} from './executiveInbox';

function withElapsed(state: ReturnType<typeof createInitialState>, seconds: number) {
  return { ...state, worldTime: advanceWorldTime(state.worldTime, seconds) };
}

test('OFFER_CREATED email is delivered before acceptance and reading mail never accepts the offer', () => {
  const issuedAt = Date.UTC(2027, 0, 1, 10, 0, 0);
  const initial = createInitialState(issuedAt);

  assert.equal(initial.career?.status, 'OFFER_PENDING');
  assert.equal(initial.career?.employeeId, null);
  assert.equal(initial.cash.m, 0);
  assert.equal(initial.career?.personalSavings.m, 0);
  assert.ok(initial.corporateCalendar, 'corporateCalendar must be initialized in createInitialState');

  const offerMsg = initial.executiveInbox?.messages.find((m) =>
    m.eventKey?.startsWith('txt:employment:') && m.eventKey.includes(':offer-created:')
  );
  assert.ok(offerMsg, 'Expected deterministic OFFER_CREATED email in Corporate Mail');
  assert.equal(offerMsg.actionType, 'OPEN_EMPLOYMENT_OFFER');
  assert.equal(offerMsg.folder, 'inbox');
  assert.ok(offerMsg.attachments && offerMsg.attachments.length === 1);
  assert.equal(offerMsg.attachments[0].immutable, true);
  assert.equal(offerMsg.attachments[0].documentType, 'EMPLOYMENT_OFFER');

  // Marking the email read must NOT accept the offer, assign employeeId, or issue payout
  const readResult = markExecutiveMessageRead(initial, offerMsg.id, true);
  assert.equal(readResult.ok, true);
  assert.equal(readResult.state.career?.status, 'OFFER_PENDING');
  assert.equal(readResult.state.career?.employeeId, null);
  assert.equal(readResult.state.career?.lifecycleTimestamps?.offerAcceptedAt, null);
  assert.equal(readResult.state.career?.personalSavings.m, 0);
  assert.equal(readResult.state.cash.m, 0);
});

test('holiday offer acceptance keeps effective date separate from onboarding & first shift and issues zero payout', () => {
  // Friday, January 1, 2027 19:24 UTC (New Year's Day public holiday in GLOBAL-REF)
  const holidayAcceptMs = Date.UTC(2027, 0, 1, 19, 24, 0);
  const initial = createInitialState(holidayAcceptMs);
  const accepted = acceptTxtEmployment(initial);
  assert.equal(accepted.ok, true, accepted.message);

  const career = accepted.state.career!;
  assert.equal(career.status, 'ACTIVE');
  assert.ok(career.employeeId);
  assert.equal(career.employmentEffectiveDateIso, '2027-01-01', 'Effective date must remain acceptance date');
  assert.equal(career.onboardingDateIso, '2027-01-04', 'Onboarding must land on next working day (Mon 2027-01-04)');
  assert.equal(career.firstShiftDateIso, '2027-01-04', 'First shift must land on next working day (Mon 2027-01-04)');

  // 12 independent lifecycle timestamps strictly separated
  const ts = career.lifecycleTimestamps!;
  assert.ok(ts.offerCreatedAt !== null);
  assert.ok(ts.offerSentAt !== null);
  assert.equal(ts.offerAcceptedAt, holidayAcceptMs);
  assert.equal(ts.employmentEffectiveAt, holidayAcceptMs);
  assert.ok(ts.onboardingScheduledAt !== null && ts.onboardingScheduledAt > holidayAcceptMs);
  assert.ok(ts.firstShiftScheduledAt !== null && ts.firstShiftScheduledAt > holidayAcceptMs);
  assert.equal(ts.onboardingCompletedAt, null);
  assert.equal(ts.firstClockInAt, null);
  assert.equal(ts.firstShiftCompletedAt, null);
  assert.equal(ts.firstPayrollPeriod, null);
  assert.equal(ts.firstPayrollProcessedAt, null);
  assert.equal(ts.firstPayrollDisbursedAt, null);

  // Zero payout / zero revenue on acceptance
  assert.equal(accepted.state.cash.m, 0);
  assert.equal(accepted.state.lifetimeEarned.m, 0);
  assert.equal(career.personalSavings.m, 0);
  assert.equal(career.payrollHistory.length, 0);

  // Immediate clock-in on holiday Jan 1 19:24 must be rejected
  const eligibility = resolveClockInEligibility(accepted.state);
  assert.equal(eligibility.eligible, false);
  assert.equal(eligibility.status, 'PUBLIC_HOLIDAY');
  assert.equal(eligibility.isHoliday, true);
  assert.equal(clockInTxtShift(accepted.state).ok, false);

  // Required lifecycle emails dispatched deterministically
  const eventKeys = new Set((accepted.state.executiveInbox?.messages ?? []).map((m) => m.eventKey));
  assert.ok(eventKeys.has(`txt:employment:${career.employeeId}:offer-accepted`));
  assert.ok(
    [...eventKeys].some((k) => k?.startsWith(`txt:employment:${career.employeeId}:onboarding:`)),
    'Expected ONBOARDING_SCHEDULED email'
  );
  assert.ok(
    [...eventKeys].some((k) => k?.startsWith(`txt:employment:${career.employeeId}:first-shift:`)),
    'Expected FIRST_SHIFT_SCHEDULED email'
  );
});

test('clock-in window boundaries are exact on working day 2027-01-04 (morning 07:00-09:00)', () => {
  const mkState = (hour: number, minute: number) => {
    const ms = Date.UTC(2027, 0, 4, hour, minute, 0);
    return acceptTxtEmployment(createInitialState(ms)).state;
  };

  // 06:59 -> UPCOMING_SHIFT
  const early = mkState(6, 59);
  const earlyElig = resolveClockInEligibility(early);
  assert.equal(earlyElig.eligible, false);
  assert.equal(earlyElig.status, 'UPCOMING_SHIFT');
  assert.equal(earlyElig.minutesUntilWindow, 1);
  assert.equal(clockInTxtShift(early).ok, false);

  // 07:00 -> CLOCK_IN_ELIGIBLE
  const open = mkState(7, 0);
  const openElig = resolveClockInEligibility(open);
  assert.equal(openElig.eligible, true);
  assert.equal(openElig.status, 'CLOCK_IN_ELIGIBLE');
  assert.equal(clockInTxtShift(open).ok, true);

  // 08:59 -> CLOCK_IN_ELIGIBLE
  const lastMin = mkState(8, 59);
  const lastMinElig = resolveClockInEligibility(lastMin);
  assert.equal(lastMinElig.eligible, true);
  assert.equal(lastMinElig.status, 'CLOCK_IN_ELIGIBLE');
  assert.equal(clockInTxtShift(lastMin).ok, true);

  // 09:00 -> SCHEDULED_SHIFT_CLOSED (next shift 2027-01-05)
  const closed = mkState(9, 0);
  const closedElig = resolveClockInEligibility(closed);
  assert.equal(closedElig.eligible, false);
  assert.equal(closedElig.status, 'SCHEDULED_SHIFT_CLOSED');
  assert.equal(closedElig.nextShift.workDate, '2027-01-05');
  assert.equal(clockInTxtShift(closed).ok, false);

  // 19:24 -> SCHEDULED_SHIFT_CLOSED (next shift 2027-01-05)
  const evening = mkState(19, 24);
  const eveningElig = resolveClockInEligibility(evening);
  assert.equal(eveningElig.eligible, false);
  assert.equal(eveningElig.status, 'SCHEDULED_SHIFT_CLOSED');
  assert.equal(eveningElig.nextShift.workDate, '2027-01-05');
  assert.equal(clockInTxtShift(evening).ok, false);
});

test('public holiday and weekend clock-ins require a valid authorized off-schedule assignment', () => {
  // Saturday 2027-01-02 08:00 UTC (weekend non-working day)
  const satMs = Date.UTC(2027, 0, 2, 8, 0, 0);
  const accepted = acceptTxtEmployment(createInitialState(satMs)).state;
  const employeeId = accepted.career!.employeeId!;

  const satElig = resolveClockInEligibility(accepted);
  assert.equal(satElig.eligible, false);
  assert.equal(satElig.status, 'NON_WORKING_DAY');
  assert.equal(clockInTxtShift(accepted).ok, false);

  // Validation guards: self-approval, empty reason, invalid UTC range, wrong employeeId
  assert.equal(
    authorizeTxtOffScheduleAssignment(accepted, {
      assignmentId: 'oa-self',
      employeeId,
      approvedBy: employeeId,
      reason: 'Emergency server recovery',
      scheduledStartUtc: satMs - 10 * 60_000,
      scheduledEndUtc: satMs + 8 * 3600_000,
      approvedAtUtc: satMs - 20 * 60_000,
      compensationClassification: 'OVERTIME_AUTHORIZED',
      payrollTreatment: 'STANDARD_HOLIDAY_RATE',
      idempotencyKey: 'idem-self',
    }).ok,
    false
  );
  assert.equal(
    authorizeTxtOffScheduleAssignment(accepted, {
      assignmentId: 'oa-empty',
      employeeId,
      approvedBy: 'OPS-DIR-01',
      reason: '   ',
      scheduledStartUtc: satMs - 10 * 60_000,
      scheduledEndUtc: satMs + 8 * 3600_000,
      approvedAtUtc: satMs - 20 * 60_000,
      compensationClassification: 'OVERTIME_AUTHORIZED',
      payrollTreatment: 'STANDARD_HOLIDAY_RATE',
      idempotencyKey: 'idem-empty',
    }).ok,
    false
  );
  assert.equal(
    authorizeTxtOffScheduleAssignment(accepted, {
      assignmentId: 'oa-bad-range',
      employeeId,
      approvedBy: 'OPS-DIR-01',
      reason: 'Range inverted',
      scheduledStartUtc: satMs + 3600_000,
      scheduledEndUtc: satMs,
      approvedAtUtc: satMs - 20 * 60_000,
      compensationClassification: 'OVERTIME_AUTHORIZED',
      payrollTreatment: 'STANDARD_HOLIDAY_RATE',
      idempotencyKey: 'idem-bad-range',
    }).ok,
    false
  );
  assert.equal(
    authorizeTxtOffScheduleAssignment(accepted, {
      assignmentId: 'oa-wrong-emp',
      employeeId: 'TXT-OTHER-9999',
      approvedBy: 'OPS-DIR-01',
      reason: 'Mismatch employee',
      scheduledStartUtc: satMs - 10 * 60_000,
      scheduledEndUtc: satMs + 8 * 3600_000,
      approvedAtUtc: satMs - 20 * 60_000,
      compensationClassification: 'OVERTIME_AUTHORIZED',
      payrollTreatment: 'STANDARD_HOLIDAY_RATE',
      idempotencyKey: 'idem-wrong-emp',
    }).ok,
    false
  );

  // Valid assignment enables clock-in and deduplicates idempotencyKey
  const authInput = {
    assignmentId: 'oa-sat-001',
    employeeId,
    approvedBy: 'OPS-DIR-01',
    reason: 'Approved weekend inventory cutover',
    scheduledStartUtc: satMs - 15 * 60_000,
    scheduledEndUtc: satMs + 8 * 3600_000,
    approvedAtUtc: satMs - 60 * 60_000,
    compensationClassification: 'HOLIDAY_AUTHORIZED' as const,
    payrollTreatment: 'HOLIDAY_PREMIUM_PENDING_RATIFICATION',
    idempotencyKey: 'idem-sat-001',
  };
  const auth1 = authorizeTxtOffScheduleAssignment(accepted, authInput);
  assert.equal(auth1.ok, true);
  assert.equal(auth1.state.career?.authorizedOffScheduleAssignments?.length, 1);

  // Re-submitting same idempotencyKey must be idempotent and not duplicate
  const auth2 = authorizeTxtOffScheduleAssignment(auth1.state, authInput);
  assert.equal(auth2.ok, true);
  assert.equal(auth2.duplicate, true);
  assert.equal(auth2.state.career?.authorizedOffScheduleAssignments?.length, 1);

  const authorizedElig = resolveClockInEligibility(auth1.state);
  assert.equal(authorizedElig.eligible, true);
  assert.equal(authorizedElig.status, 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE');
  assert.equal(authorizedElig.activeAssignment?.assignmentId, 'oa-sat-001');

  const clockedIn = clockInTxtShift(auth1.state);
  assert.equal(clockedIn.ok, true);
  assert.equal(clockedIn.state.career?.currentShift?.isAuthorizedOffSchedule, true);
  const consumed = clockedIn.state.career?.authorizedOffScheduleAssignments?.find(
    (a) => a.assignmentId === 'oa-sat-001'
  );
  assert.equal(consumed?.status, 'CONSUMED');
});

test('cross-midnight night shift keeps stable shiftInstanceId, payroll period, shiftHistory, and 11h rest rule', () => {
  const startMs = Date.UTC(2027, 0, 4, 22, 0, 0); // Monday 2027-01-04 22:00 UTC
  const accepted = acceptTxtEmployment(createInitialState(startMs)).state;
  const nightState = setTxtShiftSlot(accepted, 'night').state;

  const started = clockInTxtShift(nightState);
  assert.equal(started.ok, true);
  const shiftId = started.state.career!.currentShift!.shiftInstanceId!;
  assert.ok(shiftId);
  assert.equal(started.state.career!.currentShift!.originalScheduledDate, '2027-01-04');
  assert.equal(started.state.career!.currentShift!.payrollAttributionPeriod, '2027-01');

  // Advance 8.5 hours -> Tuesday 2027-01-05 06:30 UTC
  const afterShift = withElapsed(started.state, (8 * 3600) + (30 * 60));
  assert.equal(afterShift.career!.currentShift!.shiftInstanceId, shiftId);
  const closed = clockOutTxtShift(afterShift);
  assert.equal(closed.ok, true);

  const career = closed.state.career!;
  assert.equal(career.shiftHistory?.length, 1);
  assert.equal(career.shiftHistory![0].shiftInstanceId, shiftId);
  assert.equal(career.shiftHistory![0].state, 'COMPLETED');
  assert.equal(career.shiftHistory![0].originalScheduledDate, '2027-01-04');
  assert.equal(career.shiftHistory![0].payrollAttributionPeriod, '2027-01');
  assert.equal(career.lastShiftEndedAtUtc, startMs + ((8 * 3600) + 1800) * 1000);
  assert.ok(career.lifecycleTimestamps!.firstClockInAt !== null);
  assert.ok(career.lifecycleTimestamps!.firstShiftCompletedAt !== null);
  assert.equal(career.lifecycleTimestamps!.firstPayrollPeriod, '2027-01');
  assert.ok(career.lifecycleTimestamps!.firstPayrollProcessedAt !== null);
  assert.ok(career.lifecycleTimestamps!.firstPayrollDisbursedAt !== null);

  // Same settlement day (2027-01-05 17:00 UTC) cannot be double-shifted
  const tenHalfHoursLater = withElapsed(closed.state, 10.5 * 3600);
  const switchedToFlex = setTxtShiftSlot(tenHalfHoursLater, 'flexible').state;
  const sameDayElig = resolveClockInEligibility(switchedToFlex);
  assert.equal(sameDayElig.eligible, false);
  assert.equal(sameDayElig.status, 'ALREADY_COMPLETED_TODAY');

  // Next calendar day (2027-01-06 07:30 UTC) with lastShiftEndedAtUtc = 2027-01-05 22:00 UTC (9.5h rest < 11h)
  const nextDayMs = Date.UTC(2027, 0, 6, 7, 30, 0);
  const nextDayBase = acceptTxtEmployment(createInitialState(nextDayMs)).state;
  const restedState = {
    ...nextDayBase,
    career: {
      ...nextDayBase.career!,
      lastShiftEndedAtUtc: Date.UTC(2027, 0, 5, 22, 0, 0),
    },
  };
  const restElig = resolveClockInEligibility(restedState);
  assert.equal(restElig.eligible, false);
  assert.equal(restElig.status, 'REST_INTERVAL_VIOLATION');
  assert.equal(restElig.minimumRestMinutes, DEFAULT_TXT_MINIMUM_REST_MINUTES);
  assert.equal(restElig.restMinutesRemaining, 90);
});

test('$20.91K compensation disclosure accurately breaks down $20,915 max vs $0 earned before shift', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2027, 0, 4, 8, 0, 0))).state;
  const analytics = getTxtCareerAnalytics(accepted);
  const d = analytics.compensationDisclosure;

  assert.equal(d.label, 'Estimated Net Compensation — Subject to Shift Completion & Payroll Approval');
  assert.equal(d.shiftGrossMaxExactUsd, 20915);
  assert.equal(d.earnedPaidNetUsd, 0);
  assert.equal(d.monthlyHrContractBaseUsd, 2400);
  assert.equal(d.monthlyHrContractAllowanceUsd, 360);
  assert.equal(d.hasDiscrepancyNote, true);
  assert.ok(d.discrepancyNote.length > 20);
  assert.equal(
    d.shiftBaseUsd +
      d.shiftPunctualityUsd +
      d.shiftCompletionUsd +
      d.shiftOvertimeMaxUsd +
      d.shiftDailyReportUsd +
      d.shiftSkillsCheckpointUsd,
    20915
  );
});

test('evaluateMonotonicClockIntegrity flags OK, drift, and backward regression accurately', () => {
  const ok = evaluateMonotonicClockIntegrity({
    previousWallUtcMs: 1_000_000,
    currentWallUtcMs: 1_060_000,
    previousMonotonicMs: 0,
    currentMonotonicMs: 60_000,
  });
  assert.equal(ok.status, 'OK');
  assert.equal(ok.requiresReconciliation, false);

  const drift = evaluateMonotonicClockIntegrity({
    previousWallUtcMs: 1_000_000,
    currentWallUtcMs: 5_000_000,
    previousMonotonicMs: 0,
    currentMonotonicMs: 60_000,
  });
  assert.equal(drift.status, 'CLOCK_DRIFT_SUSPECTED');
  assert.equal(drift.requiresReconciliation, true);

  const regressed = evaluateMonotonicClockIntegrity({
    previousWallUtcMs: 1_000_000,
    currentWallUtcMs: 900_000,
    previousMonotonicMs: 0,
    currentMonotonicMs: 10_000,
  });
  assert.equal(regressed.status, 'CLOCK_REGRESSED');
  assert.equal(regressed.requiresReconciliation, true);
});

test('Corporate Mail enforces idempotency, Sent/Drafts folders, unread count exclusion, and save round-trip', () => {
  const baseMs = Date.UTC(2027, 0, 4, 8, 0, 0);
  const initial = acceptTxtEmployment(createInitialState(baseMs)).state;
  const employeeId = initial.career!.employeeId!;

  // Dispatch lifecycle emails and verify replay produces zero duplicates
  const leaveInput = buildLeaveDecisionEmail({
    leaveRequestId: 'lv-001',
    employeeId,
    recipientName: 'Founder',
    leaveTypeLabel: 'Annual Leave',
    decision: 'APPROVED',
    days: 2,
    decidedAtUtc: baseMs + 10_000,
  });
  const promoInput = buildPromotionApprovedEmail({
    employeeId,
    recipientName: 'Founder',
    newLevel: 2,
    newTitle: 'Associate Specialist',
    approvedAtUtc: baseMs + 20_000,
  });
  const reviewInput = buildPerformanceReviewScheduledEmail({
    reviewId: 'rev-001',
    employeeId,
    recipientName: 'Founder',
    scheduledDateIso: '2027-02-01',
    timeZone: 'UTC',
    reviewerName: 'Director of Operations',
    issuedAtUtc: baseMs + 30_000,
  });

  const d1 = dispatchCorporateLifecycleEmail(initial.executiveInbox, leaveInput, baseMs + 10_000);
  assert.equal(d1.dispatched, true);
  const d1Replay = dispatchCorporateLifecycleEmail(d1.inbox, leaveInput, baseMs + 11_000);
  assert.equal(d1Replay.dispatched, false);
  assert.equal(d1Replay.messageId, d1.messageId);

  const d2 = dispatchCorporateLifecycleEmail(d1Replay.inbox, promoInput, baseMs + 20_000);
  const d3 = dispatchCorporateLifecycleEmail(d2.inbox, reviewInput, baseMs + 30_000);
  assert.equal(d2.dispatched, true);
  assert.equal(d3.dispatched, true);

  let state: GameState = { ...initial, executiveInbox: d3.inbox };
  const unreadBeforeSent = getUnreadExecutiveMessageCount(state.executiveInbox);

  // Compose outbound message -> lands in Sent folder and must NOT increment unread count
  const sent = composeExecutiveMessage(state, 'txt-hr', 'Question on Benefits', 'Confirming start date.', baseMs + 40_000);
  assert.equal(sent.ok, true);
  state = sent.state;
  const sentMsg = state.executiveInbox!.messages.find((m) => m.subject === 'Question on Benefits');
  assert.ok(sentMsg);
  assert.equal(sentMsg.folder, 'sent');
  assert.equal(getUnreadExecutiveMessageCount(state.executiveInbox), unreadBeforeSent);

  // Drafts CRUD: save -> update -> delete -> save -> send
  const draft1 = saveExecutiveDraft(state, { contactId: 'txt-ops', subject: 'Shift Note', body: 'Draft v1' }, baseMs + 50_000);
  assert.equal(draft1.ok, true);
  assert.ok(draft1.draftId);
  const draft1Updated = saveExecutiveDraft(draft1.state, { id: draft1.draftId, contactId: 'txt-ops', subject: 'Shift Note v2', body: 'Draft v2' }, baseMs + 51_000);
  assert.equal(draft1Updated.state.executiveInbox!.drafts?.length, 1);
  assert.equal(draft1Updated.state.executiveInbox!.drafts![0].subject, 'Shift Note v2');

  const draftDeleted = deleteExecutiveDraft(draft1Updated.state, draft1.draftId!, baseMs + 52_000);
  assert.equal(draftDeleted.ok, true);
  assert.equal(draftDeleted.state.executiveInbox!.drafts?.length, 0);

  const draft2 = saveExecutiveDraft(draftDeleted.state, { contactId: 'txt-finance', subject: 'Payroll Inquiry', body: 'Requesting statement.' }, baseMs + 53_000);
  const draftSent = sendExecutiveDraft(draft2.state, draft2.draftId!, baseMs + 54_000);
  assert.equal(draftSent.ok, true);
  assert.equal(draftSent.state.executiveInbox!.drafts?.length, 0);
  assert.ok(draftSent.state.executiveInbox!.messages.some((m) => m.subject === 'Payroll Inquiry' && m.folder === 'sent'));

  // Offline-first save/load round-trip preserves everything
  const serialized = serializeState(draftSent.state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored.career?.lifecycleTimestamps?.offerAcceptedAt, baseMs);
  assert.equal(restored.career?.employmentEffectiveDateIso, '2027-01-04');
  assert.ok(restored.corporateCalendar);
  const restoredLeave = restored.executiveInbox?.messages.find((m) => m.eventKey === `txt:leave:lv-001:approved`);
  assert.ok(restoredLeave);
  assert.equal(restoredLeave.attachments?.[0].immutable, true);
  assert.equal(
    restored.executiveInbox?.messages.some((m) => m.subject === 'Payroll Inquiry' && m.folder === 'sent'),
    true
  );
});
