/**
 * LeaveCalendarService — Deterministic leave working-day counting, holiday exclusion,
 * overlap detection, and accrual period boundary calculation.
 *
 * Strictly consumes existing approved leave entitlements from workforcePolicy —
 * never invents leave balances or policy values.
 */

import {
  isCorporateHoliday,
  isPublicHoliday,
  isWeekend,
  isWorkingDay,
  resolveCalendarConfig,
  type CalendarLookupContext,
} from './businessCalendarService';
import {
  addCalendarDays,
  compareIsoDates,
  diffCalendarDays,
  formatIsoDateParts,
  getDaysInMonth,
} from './timezoneResolver';
import type {
  IsoCalendarDate,
  LeaveIntervalInput,
  LeaveScheduleResolution,
} from './types';

function intervalsOverlap(
  aStart: IsoCalendarDate,
  aEnd: IsoCalendarDate,
  bStart: IsoCalendarDate,
  bEnd: IsoCalendarDate
): boolean {
  return compareIsoDates(aStart, bEnd) <= 0 && compareIsoDates(bStart, aEnd) <= 0;
}

/**
 * Resolves a leave interval into working days, excluded weekends, excluded confirmed
 * public/corporate holidays, and overlapping approved/submitted leave requests.
 */
export function resolveLeaveInterval(
  target: LeaveIntervalInput,
  calendarId: string,
  existingRequests: ReadonlyArray<LeaveIntervalInput> = [],
  ctx: CalendarLookupContext = {}
): LeaveScheduleResolution {
  if (compareIsoDates(target.startDate, target.endDate) > 0) {
    return {
      requestId: target.requestId,
      startDate: target.startDate,
      endDate: target.endDate,
      totalCalendarDays: 0,
      workingDaysCount: 0,
      excludedWeekendDays: 0,
      excludedHolidayDates: [],
      excludedDates: [],
      overlappingRequestIds: [],
    };
  }

  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const totalCalendarDays = diffCalendarDays(target.startDate, target.endDate) + 1;
  let workingDaysCount = 0;
  let excludedWeekendDays = 0;
  const excludedHolidayDates: IsoCalendarDate[] = [];
  const excludedDates: IsoCalendarDate[] = [];

  for (let i = 0; i < totalCalendarDays; i += 1) {
    const date = addCalendarDays(target.startDate, i);
    const holiday =
      isCorporateHoliday(date, calendarId, ctx) ||
      isPublicHoliday(date, config.holidayRegion, ctx.holidayOptions);
    const weekend = isWeekend(date, calendarId, ctx);

    if (isWorkingDay(date, calendarId, ctx)) {
      workingDaysCount += 1;
    } else {
      excludedDates.push(date);
      if (holiday) excludedHolidayDates.push(date);
      else if (weekend) excludedWeekendDays += 1;
    }
  }

  const overlappingRequestIds = existingRequests
    .filter(
      (req) =>
        req.requestId !== target.requestId &&
        (req.status === 'APPROVED' || req.status === 'SUBMITTED' || req.status === 'TAKEN') &&
        intervalsOverlap(target.startDate, target.endDate, req.startDate, req.endDate)
    )
    .map((req) => req.requestId);

  return {
    requestId: target.requestId,
    startDate: target.startDate,
    endDate: target.endDate,
    totalCalendarDays,
    workingDaysCount,
    excludedWeekendDays,
    excludedHolidayDates,
    excludedDates,
    overlappingRequestIds,
  };
}

/** Resolves all approved/taken leave days for an employee within a requested period. */
export function getEmployeeApprovedLeaveDatesInPeriod(
  requests: ReadonlyArray<LeaveIntervalInput>,
  periodStart: IsoCalendarDate,
  periodEnd: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): IsoCalendarDate[] {
  const dates = new Set<IsoCalendarDate>();
  for (const req of requests) {
    if (req.status !== 'APPROVED' && req.status !== 'TAKEN') continue;
    const clippedStart = compareIsoDates(req.startDate, periodStart) > 0 ? req.startDate : periodStart;
    const clippedEnd = compareIsoDates(req.endDate, periodEnd) < 0 ? req.endDate : periodEnd;
    if (compareIsoDates(clippedStart, clippedEnd) > 0) continue;
    const span = diffCalendarDays(clippedStart, clippedEnd);
    for (let i = 0; i <= span; i += 1) {
      const d = addCalendarDays(clippedStart, i);
      if (isWorkingDay(d, calendarId, ctx)) dates.add(d);
    }
  }
  return Array.from(dates).sort(compareIsoDates);
}

/** Returns standard annual/monthly accrual period boundaries aligned with fiscalYearStartMonth. */
export function getLeaveAccrualPeriodBoundaries(
  year: number,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): {
  annualStart: IsoCalendarDate;
  annualEnd: IsoCalendarDate;
  monthlyPeriods: ReadonlyArray<{ monthKey: string; startDate: IsoCalendarDate; endDate: IsoCalendarDate }>;
} {
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const startMonth = Math.max(1, Math.min(12, Math.floor(config.fiscalYearStartMonth || 1)));
  const monthlyPeriods: Array<{ monthKey: string; startDate: IsoCalendarDate; endDate: IsoCalendarDate }> = [];

  for (let offset = 0; offset < 12; offset += 1) {
    const rawMonth = startMonth + offset;
    const y = rawMonth > 12 ? year + 1 : year;
    const m = rawMonth > 12 ? rawMonth - 12 : rawMonth;
    const lastDay = getDaysInMonth(y, m);
    monthlyPeriods.push({
      monthKey: `${y}-${String(m).padStart(2, '0')}`,
      startDate: formatIsoDateParts(y, m, 1),
      endDate: formatIsoDateParts(y, m, lastDay),
    });
  }

  return {
    annualStart: monthlyPeriods[0].startDate,
    annualEnd: monthlyPeriods[11].endDate,
    monthlyPeriods,
  };
}
