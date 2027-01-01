import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BusinessCalendarService,
  CorporateEventScheduler,
  CorporateTimeAuthority,
  HolidayCalendarService,
  LeaveCalendarService,
  PayrollCalendarService,
  RecurrenceService,
  ShiftCalendarService,
  TimezoneResolver,
  WorkScheduleService,
  createInitialCorporateCalendarState,
  normalizeCorporateCalendarState,
} from './index';
import type { CorporateCalendarConfig, HolidayRecord } from './types';
import { acceptTxtEmployment, resolveTxtNextShiftSchedule } from '../career';
import { createInitialState } from '../gameEngine';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import { resolvePlayerLeaveCalendar } from '../workforcePolicy/policyEngine';

test('BusinessCalendarService handles working days, weekends, holidays, and year transitions', () => {
  // 2027-01-01 is Friday (New Year's Day public holiday in GLOBAL-REF)
  assert.equal(BusinessCalendarService.isPublicHoliday('2027-01-01', 'GLOBAL-REF'), true);
  assert.equal(BusinessCalendarService.isWorkingDay('2027-01-01', 'TXT-GLOBAL'), false);
  // Saturday & Sunday are weekends
  assert.equal(BusinessCalendarService.isWeekend('2027-01-02', 'TXT-GLOBAL'), true);
  assert.equal(BusinessCalendarService.isWeekend('2027-01-03', 'TXT-GLOBAL'), true);
  // Next working day after 2026-12-31 (Thu) skips Fri holiday + weekend -> Mon 2027-01-04
  assert.equal(BusinessCalendarService.getNextWorkingDay('2026-12-31', 'TXT-GLOBAL'), '2027-01-04');
  // Previous working day before 2027-01-04 (Mon) -> Thu 2026-12-31
  assert.equal(BusinessCalendarService.getPreviousWorkingDay('2027-01-04', 'TXT-GLOBAL'), '2026-12-31');
  // Count working days from 2026-12-30 to 2027-01-05 -> Wed, Thu, Mon, Tue = 4
  assert.equal(BusinessCalendarService.countWorkingDays('2026-12-30', '2027-01-05', 'TXT-GLOBAL'), 4);
  assert.deepEqual(
    BusinessCalendarService.getWorkingDaysInPeriod('2026-12-30', '2027-01-05', 'TXT-GLOBAL'),
    ['2026-12-30', '2026-12-31', '2027-01-04', '2027-01-05']
  );
});

test('HolidayCalendarService protects tentative religious holidays and supports corporate overrides', () => {
  // 2027-03-09 in ID-JKT is marked TENTATIVE / confirmed: false
  assert.equal(HolidayCalendarService.isPublicHoliday('2027-03-09', 'ID-JKT'), false);
  assert.equal(
    HolidayCalendarService.isPublicHoliday('2027-03-09', 'ID-JKT', { includeTentative: true }),
    true
  );
  // Regional separation: US Independence Day is NOT a holiday in ID-JKT
  assert.equal(HolidayCalendarService.isPublicHoliday('2027-07-04', 'US'), true);
  assert.equal(HolidayCalendarService.isPublicHoliday('2027-07-04', 'ID-JKT'), false);

  // Corporate holiday + special operating day override
  const corpHoliday: HolidayRecord = {
    id: 'corp-2027-anniv',
    date: '2027-01-05',
    name: 'TWENTY 8 Founders Day',
    region: 'GLOBAL-REF',
    year: 2027,
    version: 'CORP-2027.1',
    category: 'CORPORATE',
    authority: 'CORPORATE_OVERRIDE',
    confirmed: true,
    sourceRef: 'Board Resolution #12',
  };
  const customConfig: CorporateCalendarConfig = {
    ...BusinessCalendarService.DEFAULT_CORPORATE_CALENDARS['TXT-GLOBAL'],
    corporateHolidays: [corpHoliday],
    specialOperatingDays: [
      { date: '2027-01-02', isWorkingDay: true, reason: 'Emergency launch Saturday' },
    ],
  };
  const ctx = { configs: { 'TXT-GLOBAL': customConfig } };
  assert.equal(BusinessCalendarService.isCorporateHoliday('2027-01-05', 'TXT-GLOBAL', ctx), true);
  assert.equal(BusinessCalendarService.isWorkingDay('2027-01-05', 'TXT-GLOBAL', ctx), false);
  assert.equal(BusinessCalendarService.isWorkingDay('2027-01-02', 'TXT-GLOBAL', ctx), true);
});

test('TimezoneResolver handles leap years, IANA timezones, and DST transitions deterministically', () => {
  assert.equal(TimezoneResolver.isLeapYear(2024), true);
  assert.equal(TimezoneResolver.isLeapYear(2026), false);
  assert.equal(TimezoneResolver.isLeapYear(2028), true);
  assert.equal(TimezoneResolver.getDaysInMonth(2028, 2), 29);
  assert.equal(TimezoneResolver.getDaysInMonth(2027, 2), 28);
  assert.equal(TimezoneResolver.addCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.equal(TimezoneResolver.addCalendarDays('2028-02-29', 1), '2028-03-01');

  // UTC 2027-01-01 01:00 -> Asia/Jakarta (UTC+7) is 08:00 same day; America/New_York (EST, UTC-5) is 2026-12-31 20:00
  const instant = Date.UTC(2027, 0, 1, 1, 0, 0);
  const jkt = TimezoneResolver.utcInstantToLocalTime(instant, 'Asia/Jakarta');
  assert.equal(jkt.date, '2027-01-01');
  assert.equal(jkt.hour, 8);
  const ny = TimezoneResolver.utcInstantToLocalTime(instant, 'America/New_York');
  assert.equal(ny.date, '2026-12-31');
  assert.equal(ny.hour, 20);

  // DST boundary check: America/New_York springs forward on 2027-03-14
  const beforeDstUtc = TimezoneResolver.localTimeToUtcInstant({
    date: '2027-03-13',
    hour: 9,
    minute: 0,
    timeZone: 'America/New_York',
  });
  const afterDstUtc = TimezoneResolver.localTimeToUtcInstant({
    date: '2027-03-15',
    hour: 9,
    minute: 0,
    timeZone: 'America/New_York',
  });
  // 2 calendar days across spring-forward = 47 real UTC hours (not 48)
  assert.equal((afterDstUtc - beforeDstUtc) / 3_600_000, 47);

  // Invalid timezone safely falls back to companyTimeZone / UTC, never device timezone
  assert.equal(
    TimezoneResolver.resolveCorporateTimeZone({ companyTimeZone: 'Asia/Jakarta' }, 'Mars/Olympus'),
    'Asia/Jakarta'
  );
});

test('RecurrenceService expands RFC 5545 rules with RDATE, EXDATE, overrides, monthly & annual cadence', () => {
  const weekly = RecurrenceService.expandRecurrenceDates(
    {
      id: 'ops-standup',
      frequency: 'WEEKLY',
      interval: 1,
      startDate: '2027-01-04',
      byWeekdays: [1, 3, 5], // Mon, Wed, Fri
      exdates: ['2027-01-06'],
      rdates: ['2027-01-07'],
      overrides: [{ originalDate: '2027-01-08', replacementDate: '2027-01-09', note: 'Moved to Saturday' }],
      timeZone: 'UTC',
    },
    '2027-01-01',
    '2027-01-10'
  );
  assert.deepEqual(
    weekly.map((o) => o.date),
    ['2027-01-04', '2027-01-07', '2027-01-09']
  );
  assert.match(
    RecurrenceService.toRfc5545String({
      id: 'r',
      frequency: 'WEEKLY',
      byWeekdays: [1],
      startDate: '2027-01-04',
      timeZone: 'UTC',
    }),
    /FREQ=WEEKLY/
  );

  // Monthly & annual recurrence
  const monthly = RecurrenceService.expandRecurrenceDates(
    {
      id: 'monthly-review',
      frequency: 'MONTHLY',
      byMonthDays: [15],
      startDate: '2027-01-15',
      timeZone: 'UTC',
    },
    '2027-01-01',
    '2027-04-30'
  );
  assert.deepEqual(
    monthly.map((o) => o.date),
    ['2027-01-15', '2027-02-15', '2027-03-15', '2027-04-15']
  );

  const annual = RecurrenceService.expandRecurrenceDates(
    {
      id: 'annual-audit',
      frequency: 'YEARLY',
      startDate: '2026-06-01',
      timeZone: 'UTC',
    },
    '2026-01-01',
    '2028-12-31'
  );
  assert.deepEqual(
    annual.map((o) => o.date),
    ['2026-06-01', '2027-06-01', '2028-06-01']
  );
});

test('ShiftCalendarService handles cross-midnight shifts, clock-in windows, overlaps, and rest intervals', () => {
  const nightTpl = ShiftCalendarService.getShiftTemplateFromSlot('night');
  const nightShift = ShiftCalendarService.resolveShiftOccurrence({
    calendarId: 'TXT-GLOBAL',
    workDate: '2027-01-04', // Monday
    template: nightTpl,
  });
  assert.equal(nightShift.crossesMidnight, true);
  assert.equal(nightShift.scheduledStartLocal.date, '2027-01-04');
  assert.equal(nightShift.scheduledStartLocal.hour, 22);
  assert.equal(nightShift.scheduledEndLocal.date, '2027-01-05');
  assert.equal(nightShift.scheduledEndLocal.hour, 6);
  assert.equal(nightShift.scheduledEndLocal.minute, 30);

  // Clock-in boundary check (21:00–23:00 punctual window)
  assert.equal(
    ShiftCalendarService.isClockInWithinOccurrenceWindow(nightShift.clockInWindowStartUtc, nightShift),
    true
  );
  assert.equal(
    ShiftCalendarService.isClockInWithinOccurrenceWindow(nightShift.clockInWindowEndUtc, nightShift),
    false
  );

  // Overlap detection: morning shift on 2027-01-05 (08:00–16:30) doesn't overlap night shift ending 06:30,
  // BUT rest interval is only 1h 30m (< 11h minimum!)
  const morningTpl = ShiftCalendarService.getShiftTemplateFromSlot('morning');
  const nextMorning = ShiftCalendarService.resolveShiftOccurrence({
    calendarId: 'TXT-GLOBAL',
    workDate: '2027-01-05',
    template: morningTpl,
  });
  assert.equal(ShiftCalendarService.detectShiftOverlaps([nightShift, nextMorning]).length, 0);
  const restCheck = ShiftCalendarService.validateMinimumRestInterval(nightShift, nextMorning);
  assert.equal(restCheck.ok, false);
  assert.equal(restCheck.restMinutes, 90);
  assert.equal(restCheck.deficitMinutes, 570);

  // Overlapping shifts detected
  const dupNight = ShiftCalendarService.resolveShiftOccurrence({
    calendarId: 'TXT-GLOBAL',
    workDate: '2027-01-04',
    template: morningTpl,
  });
  const overlapping = ShiftCalendarService.resolveShiftOccurrence({
    calendarId: 'TXT-GLOBAL',
    workDate: '2027-01-04',
    template: ShiftCalendarService.getShiftTemplateFromSlot('midday'),
  });
  const pairs = ShiftCalendarService.detectShiftOverlaps([dupNight, overlapping]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].overlapMinutes, 210); // 13:00–16:30 = 3h 30m

  // Authorized off-schedule weekend assignment
  const satShift = ShiftCalendarService.resolveShiftOccurrence({
    calendarId: 'TXT-GLOBAL',
    workDate: '2027-01-09',
    template: morningTpl,
    authorizedOffSchedule: true,
    offScheduleReason: 'Inventory count',
  });
  assert.equal(satShift.isWorkingDay, false);
  assert.equal(satShift.isAuthorizedOffSchedule, true);

  // Schedule change validation rejects >40h/week and retroactive dates
  const invalidChange = WorkScheduleService.validateScheduleChange(
    {
      id: 'bad-change',
      effectiveFrom: '2026-12-01',
      workingWeekdays: [1, 2, 3, 4, 5],
      weekendDays: [0, 6],
      standardWorkMinutes: 480,
      breakMinutes: 30,
      weeklyHoursCap: 48,
      reason: 'Invalid',
    },
    '2027-01-01',
    40
  );
  assert.equal(invalidChange.ok, false);
  assert.equal(invalidChange.errors.length, 2);
});

test('PayrollCalendarService calculates periods and business-day adjustments without fabricating unratified dates', () => {
  // Default TXT-GLOBAL has unratified cutoff & payment dates -> MUST stay null
  const unratified = PayrollCalendarService.getMonthlyPayrollPeriodSchedule(2027, 1, 'TXT-GLOBAL');
  assert.equal(unratified.closingDate, null);
  assert.equal(unratified.scheduledPaymentDate, null);
  assert.equal(unratified.paymentDateConfigured, false);
  assert.equal(unratified.periodStart, '2027-01-01');
  assert.equal(unratified.periodEnd, '2027-01-31');

  // Configured calendar with payment day 2 on weekend (2027-01-02 Sat) + PRECEDING skips Fri holiday -> 2026-12-31
  const configuredCal: CorporateCalendarConfig = {
    ...BusinessCalendarService.DEFAULT_CORPORATE_CALENDARS['TXT-GLOBAL'],
    payrollConfig: {
      frequency: 'MONTHLY',
      cutoffDayOfMonth: 25,
      processingLeadBusinessDays: 2,
      scheduledPaymentDayOfMonth: 2,
      businessDayAdjustment: 'PRECEDING',
      effectiveFrom: '2026-01-01',
    },
  };
  const sched = PayrollCalendarService.getMonthlyPayrollPeriodSchedule(2027, 1, 'TXT-GLOBAL', {
    configs: { 'TXT-GLOBAL': configuredCal },
  });
  assert.equal(sched.paymentDateConfigured, true);
  assert.equal(sched.scheduledPaymentDate, '2027-01-02');
  assert.equal(sched.adjustedPaymentDate, '2026-12-31');
  assert.equal(sched.businessDayAdjusted, true);
  assert.equal(sched.closingDate, '2027-01-25');
  assert.equal(sched.processingDate, '2027-01-27');

  // Rolling biweekly schedule
  const biweekly = PayrollCalendarService.getRollingPayrollPeriodSchedule('2027-01-04', 0, 14, 'TXT-GLOBAL');
  assert.equal(biweekly.periodStart, '2027-01-04');
  assert.equal(biweekly.periodEnd, '2027-01-17');
  assert.equal(biweekly.workingDaysCount, 10);
});

test('LeaveCalendarService excludes weekends & confirmed holidays and detects overlaps', () => {
  const res = LeaveCalendarService.resolveLeaveInterval(
    {
      requestId: 'LVR-1',
      leaveType: 'annual',
      startDate: '2026-12-31', // Thu
      endDate: '2027-01-05',   // Tue
      status: 'SUBMITTED',
    },
    'TXT-GLOBAL',
    [
      {
        requestId: 'LVR-0',
        leaveType: 'personal',
        startDate: '2027-01-04',
        endDate: '2027-01-04',
        status: 'APPROVED',
      },
    ]
  );
  assert.equal(res.totalCalendarDays, 6);
  assert.equal(res.workingDaysCount, 3); // Thu 31, Mon 4, Tue 5 (Fri 1 holiday + Sat 2 + Sun 3 excluded)
  assert.equal(res.excludedWeekendDays, 2);
  assert.deepEqual(res.excludedHolidayDates, ['2027-01-01']);
  assert.deepEqual(res.overlappingRequestIds, ['LVR-0']);

  const boundaries = LeaveCalendarService.getLeaveAccrualPeriodBoundaries(2027, 'TXT-GLOBAL');
  assert.equal(boundaries.annualStart, '2027-01-01');
  assert.equal(boundaries.annualEnd, '2027-12-31');
  assert.equal(boundaries.monthlyPeriods.length, 12);

  // Integrated policyEngine helper consumes LeaveCalendarService directly
  const policyRes = resolvePlayerLeaveCalendar(
    {
      version: 1,
      rulePackVersion: 'WORKFORCE-POLICY-V1',
      lifecycleState: 'ACTIVE',
      activeContract: null,
      contractHistory: [],
      leaveBalances: [],
      leaveRequests: [],
      overtimeOrders: [],
      payrollRuns: [],
      payrollLiabilityUsd: 0,
      performanceReviews: [],
      promotionHistory: [],
      disclosures: [],
      conflictCases: [],
      restaurantConfigs: {},
      resignationCases: [],
      outbox: [],
      lastUpdatedAt: 0,
    },
    {
      requestId: 'LVR-X',
      leaveType: 'annual',
      startDateIso: '2027-01-01',
      endDateIso: '2027-01-04',
      status: 'SUBMITTED',
    }
  );
  assert.equal(policyRes.workingDaysCount, 1); // Only Mon 2027-01-04
});

test('CorporateEventScheduler prevents duplicate Corporate Mail across retries and integrates with acceptTxtEmployment', () => {
  const fixedTs = Date.UTC(2027, 0, 1, 8, 0, 0); // Fri New Year's Day
  const state = createInitialState(fixedTs);
  const accepted = acceptTxtEmployment(state, {
    termsAccepted: true,
    expectedOfferRef: state.career!.offerReferenceNumber!,
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.state.corporateCalendar?.scheduledEvents.length, 2);

  // Onboarding email dispatched exactly once to Executive Inbox
  const onboardingMessages = accepted.state.executiveInbox!.messages.filter((m) =>
    m.id.startsWith('msg-cal-onboarding:')
  );
  assert.equal(onboardingMessages.length, 1);

  // Re-running dispatch is strictly idempotent (zero duplicate emails)
  const retryDispatch = CorporateEventScheduler.dispatchCorporateCalendarNotificationsToInbox(
    accepted.state.corporateCalendar!,
    accepted.state.executiveInbox,
    fixedTs
  );
  assert.equal(retryDispatch.dispatchedCount, 0);
  assert.equal(
    retryDispatch.inboxState.messages.filter((m) => m.id.startsWith('msg-cal-onboarding:')).length,
    1
  );

  // Next shift skips New Year's holiday (Fri Jan 1) + weekend (Jan 2–3) -> Mon 2027-01-04
  const nextShift = resolveTxtNextShiftSchedule(accepted.state);
  assert.equal(nextShift.workDate, '2027-01-04');

  // Offline-first save serialization round-trip preserves corporateCalendar
  const encoded = serializeState(accepted.state);
  const decoded = deserializeAndMigrateState(encoded);
  assert.equal(decoded?.corporateCalendar?.scheduledEvents.length, 2);
  assert.equal(decoded?.corporateCalendar?.activeCalendarId, 'TXT-GLOBAL');

  // Fixed clock authority consistency
  const clock = CorporateTimeAuthority.createFixedClockProvider(fixedTs, 1, 0);
  const snap = CorporateTimeAuthority.getCorporateTimeSnapshot(
    clock,
    BusinessCalendarService.DEFAULT_CORPORATE_CALENDARS['TXT-ID-JKT']
  );
  assert.equal(snap.localCorporate.timeZone, 'Asia/Jakarta');
  assert.equal(snap.localCorporate.hour, 15); // 08:00 UTC = 15:00 WIB

  // Normalizing malformed state produces safe offline cache
  const fresh = normalizeCorporateCalendarState(null, fixedTs);
  assert.equal(fresh.activeCalendarId, createInitialCorporateCalendarState(fixedTs).activeCalendarId);
});
