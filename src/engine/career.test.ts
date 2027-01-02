import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber, gte, ZERO } from './bigNum';
import { getPersonalFundsBalance, getPersonalAccountBalance, PERSONAL_FUNDS_ACCOUNT, postPersonalCredit } from './finance/core';
import { openBankAccount, getBankAccountBalance, reconcileBanking } from './finance/banking';
import {
  acceptTxtEmployment as acceptTxtEmploymentWithoutBank,
  cancelTxtOvertime,
  claimTxtDailyMission,
  clockInTxtShift,
  clockOutTxtShift,
  getTxtActiveAssignment,
  getTxtCareerAnalytics,
  getTxtPerformanceRating,
  getTxtRestaurantReferencePrice,
  startTxtOvertime,
  startTxtCareerFromLegacy,
  setTxtCareerJurisdiction,
  setTxtShiftSlot,
  resignTxtEmployment,
} from './career';
import { createInitialState, resignAndBuyFirstRestaurant } from './gameEngine';
import { advanceWorldTime } from './worldTime';
import { serializeState, deserializeAndMigrateState } from './saveManager';

function acceptTxtEmployment(state: ReturnType<typeof createInitialState>) {
  const accepted = acceptTxtEmploymentWithoutBank(state);
  if (!accepted.ok) return accepted;
  const opened = openBankAccount(accepted.state.personalFinance, accepted.state.banking!, {
    idempotencyKey: 'career-test-first-bank-account',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: accepted.state.createdAt + 1_000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  return {
    ...accepted,
    state: { ...accepted.state, personalFinance: opened.personalFinance, banking: opened.banking },
  };
}

function withElapsed(state: ReturnType<typeof createInitialState>, seconds: number) {
  return { ...state, worldTime: advanceWorldTime(state.worldTime, seconds) };
}

test('new games receive an unaccepted TXT employment offer without initial business cash', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  assert.equal(state.career?.status, 'OFFER_PENDING');
  assert.equal(state.cash.m, 0);
  assert.equal(state.businesses.restaurant, undefined);
});

test('accepting the employment letter activates the entry-level career', () => {
  const state = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const accepted = acceptTxtEmployment(state);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.career?.status, 'ACTIVE');
  assert.equal(accepted.state.career?.positionId, 'junior_employee');
  assert.equal(accepted.state.cash.m, 0);
});

test('legacy saves can voluntarily enroll without being forced into the first-run offer', () => {
  const state = { ...createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0)), career: undefined };
  const joined = startTxtCareerFromLegacy(state);
  assert.equal(joined.ok, true);
  const encoded = { ...serializeState(createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0))) } as Record<string, unknown>;
  delete encoded.career;
  const decoded = deserializeAndMigrateState(encoded);
  assert.equal(decoded?.career?.status, 'LEGACY_EXEMPT');
  assert.equal(startTxtCareerFromLegacy(decoded!).ok, true);
});

test('clock-in is once per world day and keeps personal savings separate from business income', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const clockedIn = clockInTxtShift(accepted.state);
  assert.equal(clockedIn.ok, true);
  assert.equal(clockedIn.state.career?.currentShift?.onTime, true);
  assert.ok(clockedIn.state.career!.personalSavings.m > 0);
  assert.equal(clockedIn.state.cash.m, 0);
  assert.equal(clockedIn.state.lifetimeEarned.m, 0);
  assert.equal(clockInTxtShift(clockedIn.state).ok, false);
});

test('a standard TXT workday completes after eight working hours and an automatic 30-minute break', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  assert.equal(started.ok, true);
  const fourHours = getTxtCareerAnalytics(withElapsed(started.state, 4 * 3600)).shiftProgress;
  assert.equal(fourHours.workElapsedSeconds, 4 * 3600);
  assert.equal(fourHours.restBreakActive, true);
  assert.equal(fourHours.normalShiftComplete, false);
  const breakHalfway = getTxtCareerAnalytics(withElapsed(started.state, (4 * 3600) + (15 * 60))).shiftProgress;
  assert.equal(breakHalfway.restBreakActive, true);
  assert.equal(breakHalfway.breakElapsedSeconds, 15 * 60);
  assert.equal(breakHalfway.workElapsedSeconds, 4 * 3600);
  const afterBreak = getTxtCareerAnalytics(withElapsed(started.state, (4 * 3600) + (30 * 60))).shiftProgress;
  assert.equal(afterBreak.restBreakComplete, true);
  assert.equal(afterBreak.workElapsedSeconds, 4 * 3600);
  assert.equal(afterBreak.normalShiftComplete, false);
  const complete = getTxtCareerAnalytics(withElapsed(started.state, (8 * 3600) + (30 * 60))).shiftProgress;
  assert.equal(complete.workElapsedSeconds, 8 * 3600);
  assert.equal(complete.normalShiftComplete, true);
  assert.equal(complete.canClockOut, true);
});

test('legacy active shifts retain their original five-minute contract after the policy update', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  const legacyCareer = {
    ...started.state.career!,
    currentShift: {
      dayNumber: started.state.career!.currentShift!.dayNumber,
      clockedInAtElapsedSeconds: started.state.career!.currentShift!.clockedInAtElapsedSeconds,
      onTime: true,
      overtimeStartedAtElapsedSeconds: null,
    },
  };
  const legacyState = { ...started.state, career: legacyCareer };
  assert.equal(getTxtCareerAnalytics(withElapsed(legacyState, 299)).shiftProgress.normalShiftComplete, false);
  assert.equal(getTxtCareerAnalytics(withElapsed(legacyState, 300)).shiftProgress.normalShiftComplete, true);
});

test('shift completion settles salary once and daily assignments cannot be claimed twice', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  assert.equal(clockOutTxtShift(withElapsed(started.state, 60)).ok, false);
  const closed = clockOutTxtShift(withElapsed(started.state, (8 * 3600) + 1800));
  assert.equal(closed.ok, true);
  assert.ok(gte(closed.state.career!.personalSavings, fromNumber(1)));
  assert.equal(closed.state.cash.m, 0);
  assert.equal(closed.state.lifetimeEarned.m, 0);
  assert.equal(clockOutTxtShift(closed.state).ok, false);

  assert.equal(claimTxtDailyMission(closed.state, 'daily-report', 'pause-maintenance').ok, false);
  const report = claimTxtDailyMission(closed.state, 'daily-report', 'restore-critical-stock');
  assert.equal(report.ok, true);
  assert.equal(claimTxtDailyMission(report.state, 'daily-report', 'restore-critical-stock').ok, false);
  const training = claimTxtDailyMission(report.state, 'skills-checkpoint', 'net-operating-income');
  assert.equal(training.ok, true);
  assert.equal(claimTxtDailyMission(training.state, 'skills-checkpoint', 'net-operating-income').ok, false);
  assert.equal(training.state.career?.experiencePoints, 140);
  assert.equal(training.state.career?.performancePoints, 75);
});


test('jurisdiction payroll models apply explicit withholding and living costs without touching company cash', () => {
  // ID-JKT uses Asia/Jakarta (UTC+7): 01:00 UTC = 08:00 WIB (inside morning 07:00-09:00 window)
  const initial = createInitialState(Date.UTC(2026, 0, 5, 1, 0, 0));
  const accepted = acceptTxtEmployment(initial);
  const configured = setTxtCareerJurisdiction(accepted.state, 'ID-JKT');
  assert.equal(configured.ok, true);
  assert.equal(configured.state.career?.jurisdictionId, 'ID-JKT');

  const started = clockInTxtShift(configured.state);
  assert.equal(started.ok, true);
  const closed = clockOutTxtShift(withElapsed(started.state, (8 * 3600) + 1800));
  assert.equal(closed.ok, true);

  const basePayroll = closed.state.career!.payrollHistory.find((entry) => entry.event === 'base-shift');
  assert.ok(basePayroll);
  assert.ok(basePayroll!.grossAmount!.m > basePayroll!.amount.m);
  assert.ok((basePayroll!.incomeTaxAmount?.m ?? 0) > 0);
  assert.ok((basePayroll!.socialContributionAmount?.m ?? 0) > 0);
  assert.ok((basePayroll!.livingCostAmount?.m ?? 0) > 0);
  assert.equal(basePayroll!.attendanceStatus, 'on-time');
  assert.equal(closed.state.cash.m, 0);
  assert.equal(closed.state.lifetimeEarned.m, 0);
  assert.ok(gte(basePayroll!.grossAmount!, basePayroll!.amount));

  const encoded = serializeState(closed.state);
  const decoded = deserializeAndMigrateState(encoded);
  assert.equal(decoded?.career?.jurisdictionId, 'ID-JKT');
  const decodedBase = decoded?.career?.payrollHistory.find((entry) => entry.event === 'base-shift');
  assert.equal(decodedBase?.grossAmount?.m, basePayroll!.grossAmount!.m);
  assert.equal(decodedBase?.incomeTaxAmount?.m, basePayroll!.incomeTaxAmount!.m);
  assert.equal(decodedBase?.livingCostAmount?.m, basePayroll!.livingCostAmount!.m);
});

test('changing payroll jurisdiction is blocked during an active shift and affects future payroll only', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  const rejected = setTxtCareerJurisdiction(started.state, 'US');
  assert.equal(rejected.ok, false);
  assert.equal(rejected.state.career?.jurisdictionId, 'GLOBAL-REF');
});

test('overtime requires its full duration before payroll can be settled', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  const overtime = startTxtOvertime(withElapsed(started.state, (8 * 3600) + 1800));
  assert.equal(overtime.ok, true);
  assert.equal(clockOutTxtShift(overtime.state).ok, false);
  const finished = clockOutTxtShift(withElapsed(overtime.state, 3600));
  assert.equal(finished.ok, true);
  assert.ok(finished.state.career!.payrollHistory.some((entry) => entry.event === 'overtime'));
});

test('a shift crossing midnight cannot be followed by another shift on its settlement day', () => {
  const base = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 7, 22, 0, 0))).state;
  const nightRoster = setTxtShiftSlot(base, 'night');
  assert.equal(nightRoster.ok, true);
  const started = clockInTxtShift(nightRoster.state);
  assert.equal(started.ok, true);
  const closed = clockOutTxtShift(withElapsed(started.state, (8 * 3600) + (30 * 60)));
  assert.equal(closed.ok, true);
  assert.equal(closed.state.career?.lastShiftDay, 1);
  assert.equal(closed.state.career?.lastShiftCompletedCalendarDay, 2);
  assert.equal(clockInTxtShift(closed.state).ok, false);
});

test('TXT savings are transferred as contributed capital in the atomic first Restaurant acquisition', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const price = getTxtRestaurantReferencePrice();
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'career-test-first-bank-capital',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: initial.createdAt + 500,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const funding = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'test:txt-founder-capital-funding',
    sourceType: 'txt-payroll',
    sourceReference: 'test:txt-founder-capital-funding',
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: price,
    postedAt: initial.createdAt + 1_000,
    description: 'Test fixture funding for founder capital',
  });
  assert.equal(funding.ok, true, funding.message);
  const active = {
    ...initial,
    banking: opened.banking,
    personalFinance: funding.state,
    career: {
      ...initial.career!,
      status: 'ACTIVE' as const,
      joinedAt: initial.createdAt,
      personalSavings: getPersonalFundsBalance(funding.state),
    },
  };
  const result = resignAndBuyFirstRestaurant(active);
  assert.equal(result.ok, true);
  assert.equal(result.state.businesses.restaurant?.owned, 1);
  assert.equal(result.state.career?.status, 'RESIGNED');
  assert.equal(result.state.career?.personalSavings.m, 0);
  assert.equal(result.state.cash.m, active.cash.m);
  assert.equal(result.state.lifetimeEarned.m, active.lifetimeEarned.m);
  assert.ok(result.state.corporateRegistry.journalEntries.some((entry) =>
    entry.lines.some((line) => line.accountCode === 'EQUITY.CONTRIBUTED_CAPITAL')
  ));
});

test('save schema preserves career state and migrates pre-TXT saves as legacy exempt', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const accepted = acceptTxtEmployment(initial);
  const encoded = serializeState(accepted.state);
  const roundTrip = deserializeAndMigrateState(encoded);
  assert.equal(roundTrip?.career?.status, 'ACTIVE');
  assert.equal(roundTrip?.career?.jurisdictionId, 'GLOBAL-REF');
  assert.equal(roundTrip?.career?.preferredShiftSlot, 'morning');
  assert.equal(roundTrip?.career?.personalSavings.m, accepted.state.career?.personalSavings.m);

  const legacy = { ...serializeState(initial) } as unknown as Record<string, unknown>;
  delete legacy.career;
  const migrated = deserializeAndMigrateState(legacy);
  assert.equal(migrated?.career?.status, 'LEGACY_EXEMPT');
  assert.equal(migrated?.career?.preferredShiftSlot, 'morning');
});

test('a legacy career save without the completed-calendar marker normalizes safely', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0)));
  const encoded = serializeState(accepted.state) as unknown as Record<string, unknown>;
  const rawCareer = encoded.career as Record<string, unknown>;
  delete rawCareer.lastShiftCompletedCalendarDay;
  const decoded = deserializeAndMigrateState(encoded);
  assert.equal(decoded?.career?.lastShiftCompletedCalendarDay, decoded?.career?.lastShiftDay);
});

test('contracted shift slots prevent wall-clock late penalties and persist across saves', () => {
  // Regular Monday evening local clock (2026-01-05 19:00): default morning window (07:00-09:00) is closed.
  const eveningBase = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 19, 0, 0))).state;
  const closedMorning = clockInTxtShift(eveningBase);
  assert.equal(closedMorning.ok, false);
  assert.equal(getTxtCareerAnalytics(eveningBase).clockInEligibility.status, 'SCHEDULED_SHIFT_CLOSED');

  const switched = setTxtShiftSlot(eveningBase, 'evening');
  assert.equal(switched.ok, true);
  const onTimeEvening = clockInTxtShift(switched.state);
  assert.equal(onTimeEvening.ok, true);
  assert.equal(onTimeEvening.state.career?.currentShift?.onTime, true);

  // Blocked during active shift
  assert.equal(setTxtShiftSlot(onTimeEvening.state, 'flexible').ok, false);

  // Persists across save/load
  const decoded = deserializeAndMigrateState(serializeState(switched.state));
  assert.equal(decoded?.career?.preferredShiftSlot, 'evening');

  // Flexible slot always qualifies on a working day
  const flex = setTxtShiftSlot(eveningBase, 'flexible');
  assert.equal(flex.ok, true);
  const flexStarted = clockInTxtShift(flex.state);
  assert.equal(flexStarted.ok, true);
  assert.equal(flexStarted.state.career?.currentShift?.onTime, true);
});

test('cancelTxtOvertime cleanly unlocks clock-out and waives overtime bonus', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  const ot = startTxtOvertime(withElapsed(started.state, (8 * 3600) + 1800));
  assert.equal(ot.ok, true);
  assert.equal(clockOutTxtShift(ot.state).ok, false);

  const canceled = cancelTxtOvertime(ot.state);
  assert.equal(canceled.ok, true);
  const closed = clockOutTxtShift(canceled.state);
  assert.equal(closed.ok, true);
  assert.equal(closed.state.career!.payrollHistory.some((entry) => entry.event === 'overtime'), false);
  assert.equal(closed.state.career!.performancePoints, 60);
});

test('early-ended overtime receives proportional reward without allowing a second overtime segment', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const started = clockInTxtShift(accepted.state);
  const overtime = startTxtOvertime(withElapsed(started.state, (8 * 3600) + (30 * 60)));
  assert.equal(overtime.ok, true);
  const ended = cancelTxtOvertime(withElapsed(overtime.state, 30 * 60));
  assert.equal(ended.ok, true);
  assert.equal(startTxtOvertime(ended.state).ok, false);
  const closed = clockOutTxtShift(ended.state);
  assert.equal(closed.ok, true);
  const overtimeEntry = closed.state.career!.payrollHistory.find((entry) => entry.event === 'overtime');
  assert.ok(overtimeEntry);
  assert.ok(overtimeEntry!.grossAmount!.m > 0);
  assert.equal(overtimeEntry!.description, 'Proportional overtime reward');
  assert.equal(closed.state.career!.performancePoints, 68);
});

test('performance merit rating grants progressive shift pay bonus after shift 1', () => {
  const base = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0))).state;
  const unrated = getTxtPerformanceRating(base.career!);
  assert.equal(unrated.id, 'standard');
  assert.equal(unrated.meritBonusRate, 0);

  const high = getTxtPerformanceRating({
    ...base.career!,
    completedShifts: 2,
    performancePoints: 140, // 70 avg pts/shift -> High Performer
  });
  assert.equal(high.id, 'high_performer');
  assert.equal(high.meritBonusRate, 0.06);

  const top = getTxtPerformanceRating({
    ...base.career!,
    completedShifts: 2,
    performancePoints: 180, // 90 avg pts/shift -> Top Talent
  });
  assert.equal(top.id, 'top_talent');
  assert.equal(top.meritBonusRate, 0.1);
});

test('rotating daily assignments rotate by day and always return rationale feedback', () => {
  const day1 = getTxtActiveAssignment('daily-report', 1);
  const day2 = getTxtActiveAssignment('daily-report', 2);
  assert.equal(day1.correctAnswer, 'restore-critical-stock');
  assert.notEqual(day1.id, day2.id);

  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const closed = clockOutTxtShift(withElapsed(clockInTxtShift(accepted.state).state, 30_600));
  const wrong = claimTxtDailyMission(closed.state, 'daily-report', 'ignore-alert');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.isCorrect, false);
  assert.ok(wrong.explanation && wrong.explanation.length > 10);

  const right = claimTxtDailyMission(closed.state, 'daily-report', day1.correctAnswer);
  assert.equal(right.ok, true);
  assert.equal(right.isCorrect, true);
  assert.ok(right.explanation && right.explanation.length > 10);
});

test('getTxtCareerAnalytics reports unclaimed missions, attendance streak, and jurisdiction comparison', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0)));
  const closed = clockOutTxtShift(withElapsed(clockInTxtShift(accepted.state).state, 30_600));
  const analytics = getTxtCareerAnalytics(closed.state);

  assert.equal(analytics.attendance.shiftsRecorded, 1);
  assert.equal(analytics.attendance.onTimeShifts, 1);
  assert.equal(analytics.attendance.attendanceRatePct, 100);
  assert.equal(analytics.attendance.onTimeStreak, 1);
  assert.equal(analytics.missions.unclaimedPriorMissions.length, 2);
  assert.equal(analytics.missions.unclaimedPotentialXp, 40);
  assert.equal(analytics.nextBestAction.id, 'claim-missions');
  assert.equal(analytics.jurisdictionComparison.length, 3);
  assert.equal(analytics.capital.workforceReadyForFirstRestaurant, true);
  assert.ok(analytics.capital.estimatedShiftsToRestaurant !== null && analytics.capital.estimatedShiftsToRestaurant > 0);
  assert.equal(ZERO.m, 0);
});


test('TWENTY 8 payroll is posted to the selected bank account ledger', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 5, 8, 0));
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'career-route-open-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: Date.UTC(2026, 0, 5, 8, 1),
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const banked = { ...initial, banking: opened.banking, personalFinance: opened.personalFinance };
  const accepted = acceptTxtEmployment(banked);
  const clockedIn = clockInTxtShift(accepted.state);
  assert.equal(clockedIn.ok, true, clockedIn.message);
  const payroll = clockedIn.state.personalFinance.transactions.find((item) => item.sourceType === 'txt-payroll');
  assert.ok(payroll);
  assert.equal(payroll!.accountCode, opened.account!.ledgerAccountCode);
  assert.equal(getPersonalAccountBalance(clockedIn.state.personalFinance, PERSONAL_FUNDS_ACCOUNT).m, 0);
  assert.equal(reconcileBanking(clockedIn.state.banking!, clockedIn.state.personalFinance).ok, true);
  assert.equal(getBankAccountBalance(clockedIn.state.personalFinance, opened.account!).m > 0, true);
});

test('OFFER_PENDING recommends accept-offer and ledger-synced savings drive transition readiness', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const pendingAnalytics = getTxtCareerAnalytics(initial);
  assert.equal(pendingAnalytics.nextBestAction.id, 'accept-offer');

  const accepted = acceptTxtEmployment(initial).state;
  const price = getTxtRestaurantReferencePrice();
  const funded = postPersonalCredit(accepted.personalFinance, {
    idempotencyKey: 'test:out-of-band-personal-credit',
    sourceType: 'txt-payroll',
    sourceReference: 'test:out-of-band-personal-credit',
    personalAccountCode: accepted.banking!.accounts.find((item) => item.id === accepted.banking!.primaryReceivingAccountId)!.ledgerAccountCode,
    amount: price,
    postedAt: accepted.createdAt,
    description: 'Out-of-band personal credit',
  });
  assert.equal(funded.ok, true);

  // career.personalSavings intentionally left stale to verify canonical ledger sync
  const outOfBandState = { ...accepted, personalFinance: funded.state };
  const analytics = getTxtCareerAnalytics(outOfBandState);
  assert.equal(gte(analytics.capital.personalSavings, price), true);
  assert.equal(analytics.capital.canAffordRestaurant, true);
  assert.equal(analytics.capital.canResignAndBuy, true);
  assert.equal(analytics.nextBestAction.id, 'resign-and-buy');
});

test('post-ascension RESIGNED state without businesses displays Ascended Founder action', () => {
  const initial = createInitialState(Date.UTC(2026, 0, 1, 8, 0, 0));
  const postAscension = {
    ...initial,
    career: {
      ...initial.career!,
      status: 'RESIGNED' as const,
      resignedAt: initial.createdAt,
    },
    businesses: {},
  };
  const analytics = getTxtCareerAnalytics(postAscension);
  assert.equal(analytics.capital.hasAnyBusiness, false);
  assert.equal(analytics.nextBestAction.id, 'open-empire');
  assert.equal(analytics.nextBestAction.title, 'Ascended Founder · Ready to Launch');
});

test('resignTxtEmployment resolves dual-career state only when owning a business and not on shift', () => {
  const accepted = acceptTxtEmployment(createInitialState(Date.UTC(2026, 0, 5, 8, 0, 0))).state;
  // Cannot resign without owning at least one business
  assert.equal(resignTxtEmployment(accepted).ok, false);

  // Active shift blocks resignation even if a business was acquired
  const started = clockInTxtShift(accepted).state;
  const dualWithShift = {
    ...started,
    businesses: {
      food_stand: { owned: 1, level: 1, branches: 0 },
    },
  };
  assert.equal(resignTxtEmployment(dualWithShift).ok, false);

  // Once shift is completed/cleared and a business is owned, resignation succeeds cleanly
  const dualReady = {
    ...accepted,
    businesses: {
      food_stand: { owned: 1, level: 1, branches: 0 },
    },
  };
  const resigned = resignTxtEmployment(dualReady);
  assert.equal(resigned.ok, true);
  assert.equal(resigned.state.career?.status, 'RESIGNED');
  assert.ok(typeof resigned.state.career?.resignedAt === 'number');
});

