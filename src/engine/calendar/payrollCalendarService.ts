/**
 * PayrollCalendarService — Pure calendar facts for payroll periods & dates.
 *
 * Canonical constraints:
 *  - NEVER creates money or initiates payroll transactions.
 *  - NEVER bypasses corporate accounting or monetary authorization.
 *  - NEVER fabricates unratified cutoff or scheduled payment dates (returns null when unconfigured).
 */

import {
  countWorkingDays,
  getNextWorkingDay,
  getPreviousWorkingDay,
  isWorkingDay,
  resolveCalendarConfig,
  type CalendarLookupContext,
} from './businessCalendarService';
import {
  addCalendarDays,
  formatIsoDateParts,
  getDaysInMonth,
} from './timezoneResolver';
import type {
  BusinessDayAdjustment,
  IsoCalendarDate,
  PayrollPeriodSchedule,
} from './types';

function adjustForBusinessDay(
  date: IsoCalendarDate,
  adjustment: BusinessDayAdjustment,
  calendarId: string,
  ctx: CalendarLookupContext
): { adjusted: IsoCalendarDate; changed: boolean } {
  if (adjustment === 'NONE' || isWorkingDay(date, calendarId, ctx)) {
    return { adjusted: date, changed: false };
  }
  if (adjustment === 'PRECEDING') {
    const prev = getPreviousWorkingDay(date, calendarId, ctx, false);
    return { adjusted: prev, changed: prev !== date };
  }
  if (adjustment === 'FOLLOWING') {
    const next = getNextWorkingDay(date, calendarId, ctx, false);
    return { adjusted: next, changed: next !== date };
  }
  // MODIFIED_FOLLOWING: move forward unless it crosses into next month, then move back
  const next = getNextWorkingDay(date, calendarId, ctx, false);
  if (next.slice(0, 7) === date.slice(0, 7)) {
    return { adjusted: next, changed: true };
  }
  const prev = getPreviousWorkingDay(date, calendarId, ctx, false);
  return { adjusted: prev, changed: true };
}

function subtractWorkingDays(
  date: IsoCalendarDate,
  businessDays: number,
  calendarId: string,
  ctx: CalendarLookupContext
): IsoCalendarDate {
  let cursor = date;
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    cursor = getPreviousWorkingDay(cursor, calendarId, ctx, false);
    remaining -= 1;
  }
  return cursor;
}

function addWorkingDays(
  date: IsoCalendarDate,
  businessDays: number,
  calendarId: string,
  ctx: CalendarLookupContext
): IsoCalendarDate {
  let cursor = date;
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    cursor = getNextWorkingDay(cursor, calendarId, ctx, false);
    remaining -= 1;
  }
  return cursor;
}

/** Calculates a monthly payroll period schedule without fabricating unconfigured dates. */
export function getMonthlyPayrollPeriodSchedule(
  year: number,
  month: number,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): PayrollPeriodSchedule {
  const safeMonth = Math.max(1, Math.min(12, Math.floor(month)));
  const lastDay = getDaysInMonth(year, safeMonth);
  const periodStart = formatIsoDateParts(year, safeMonth, 1);
  const periodEnd = formatIsoDateParts(year, safeMonth, lastDay);
  const periodKey = `${year}-${String(safeMonth).padStart(2, '0')}`;

  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const pc = config.payrollConfig;

  const closingDate =
    pc.cutoffDayOfMonth !== null && pc.cutoffDayOfMonth >= 1
      ? formatIsoDateParts(year, safeMonth, Math.min(lastDay, Math.floor(pc.cutoffDayOfMonth)))
      : null;

  const processingDate =
    closingDate !== null && pc.processingLeadBusinessDays !== null
      ? addWorkingDays(closingDate, pc.processingLeadBusinessDays, calendarId, ctx)
      : null;

  const scheduledPaymentDate =
    pc.scheduledPaymentDayOfMonth !== null && pc.scheduledPaymentDayOfMonth >= 1
      ? formatIsoDateParts(year, safeMonth, Math.min(lastDay, Math.floor(pc.scheduledPaymentDayOfMonth)))
      : null;

  let adjustedPaymentDate: IsoCalendarDate | null = null;
  let businessDayAdjusted = false;
  if (scheduledPaymentDate) {
    const res = adjustForBusinessDay(scheduledPaymentDate, pc.businessDayAdjustment, calendarId, ctx);
    adjustedPaymentDate = res.adjusted;
    businessDayAdjusted = res.changed;
  }

  const workingDaysCount = countWorkingDays(periodStart, periodEnd, calendarId, ctx);

  return {
    periodKey,
    calendarId: config.calendarId,
    frequency: pc.frequency,
    periodStart,
    periodEnd,
    closingDate,
    processingDate,
    scheduledPaymentDate,
    adjustedPaymentDate,
    businessDayAdjusted,
    workingDaysCount,
    paymentDateConfigured: scheduledPaymentDate !== null,
    note: scheduledPaymentDate
      ? businessDayAdjusted
        ? `Scheduled payment adjusted from ${scheduledPaymentDate} to ${adjustedPaymentDate} (${pc.businessDayAdjustment}).`
        : `Scheduled payment date: ${scheduledPaymentDate}.`
      : 'Scheduled payment date is not configured in the current rule pack (pending HR ratification).',
  };
}

/** Generates recurring monthly compensation schedule dates across a year range. */
export function getAnnualPayrollSchedules(
  year: number,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): PayrollPeriodSchedule[] {
  const schedules: PayrollPeriodSchedule[] = [];
  for (let month = 1; month <= 12; month += 1) {
    schedules.push(getMonthlyPayrollPeriodSchedule(year, month, calendarId, ctx));
  }
  return schedules;
}

/** Computes a biweekly or weekly payroll period starting on the specified anchor date. */
export function getRollingPayrollPeriodSchedule(
  anchorStartDate: IsoCalendarDate,
  periodIndex: number,
  periodLengthDays: 7 | 14,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): PayrollPeriodSchedule {
  const start = addCalendarDays(anchorStartDate, Math.max(0, Math.floor(periodIndex)) * periodLengthDays);
  const end = addCalendarDays(start, periodLengthDays - 1);
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const pc = config.payrollConfig;

  const processingDate =
    pc.processingLeadBusinessDays !== null
      ? addWorkingDays(end, pc.processingLeadBusinessDays, calendarId, ctx)
      : null;

  return {
    periodKey: `${periodLengthDays === 7 ? 'W' : 'BW'}:${start}`,
    calendarId: config.calendarId,
    frequency: periodLengthDays === 7 ? 'WEEKLY' : 'BIWEEKLY',
    periodStart: start,
    periodEnd: end,
    closingDate: end,
    processingDate,
    scheduledPaymentDate: null,
    adjustedPaymentDate: null,
    businessDayAdjusted: false,
    workingDaysCount: countWorkingDays(start, end, calendarId, ctx),
    paymentDateConfigured: false,
    note: 'Rolling period boundaries calculated from anchor date; payment date requires explicit HR configuration.',
  };
}

/** Computes the reminder date N business days before a target date (e.g. closing or payday). */
export function getBusinessDayReminderDate(
  targetDate: IsoCalendarDate,
  leadBusinessDays: number,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): IsoCalendarDate {
  return subtractWorkingDays(targetDate, leadBusinessDays, calendarId, ctx);
}
