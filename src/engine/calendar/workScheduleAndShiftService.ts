/**
 * WorkScheduleService & ShiftCalendarService
 *
 * Calculates deterministic shift occurrences, clock-in windows, scheduled end times,
 * cross-midnight/overnight shifts, overlaps, and minimum rest intervals.
 *
 * Boundary rule: Calendar calculates calendar/time facts; Workforce Management retains
 * ownership of employment rules, approval policies, and shift eligibility.
 */

import { TXT_CAREER_POLICY, TXT_SHIFT_SLOTS, type TxtShiftSlotKey } from '../data/career';
import {
  getEffectiveScheduleForDate,
  getNextWorkingDay,
  isWorkingDay,
  resolveCalendarConfig,
  type CalendarLookupContext,
} from './businessCalendarService';
import {
  addCalendarDays,
  compareIsoDates,
  diffCalendarDays,
  localTimeToUtcInstant,
  resolveCorporateTimeZone,
  utcInstantToLocalTime,
} from './timezoneResolver';
import type {
  IsoCalendarDate,
  RestIntervalValidation,
  ScheduledShiftOccurrence,
  ScheduleChangeRecord,
  ShiftOverlapPair,
  ShiftTemplate,
  UtcInstantMs,
} from './types';

export const DEFAULT_MINIMUM_REST_INTERVAL_MINUTES = 11 * 60; // 11h default rest interval

/** Builds a ShiftTemplate directly from the authoritative TXT_SHIFT_SLOTS & TXT_CAREER_POLICY. */
export function getShiftTemplateFromSlot(slotId: TxtShiftSlotKey): ShiftTemplate {
  const slot = TXT_SHIFT_SLOTS[slotId] ?? TXT_SHIFT_SLOTS.morning;
  const standardWorkMinutes = Math.floor(TXT_CAREER_POLICY.standardWorkSeconds / 60);
  const breakMinutes = Math.floor(TXT_CAREER_POLICY.breakDurationSeconds / 60);
  const breakAfterWorkMinutes = Math.floor(TXT_CAREER_POLICY.breakAfterWorkSeconds / 60);
  const maxOvertimeMinutes = Math.floor(TXT_CAREER_POLICY.overtimeDurationSeconds / 60);
  const totalMinutes = standardWorkMinutes + breakMinutes;
  const crossesMidnight =
    slot.id !== 'flexible' && slot.scheduledMinute + totalMinutes >= 1440;

  return {
    shiftId: slot.id,
    label: slot.label,
    scheduledStartMinute: slot.scheduledMinute,
    clockInWindowStartMinute: slot.startMinute,
    clockInWindowEndMinute: slot.endMinute,
    standardWorkMinutes,
    breakMinutes,
    breakAfterWorkMinutes,
    maxOvertimeMinutes,
    isFlexible: slot.id === 'flexible',
    crossesMidnight,
  };
}

// ---------------------------------------------------------------------------
// WorkScheduleService
// ---------------------------------------------------------------------------

export interface ScheduleChangeValidationResult {
  readonly ok: boolean;
  readonly errors: ReadonlyArray<string>;
}

/** Validates an effective-dated corporate schedule change without mutating state. */
export function validateScheduleChange(
  change: ScheduleChangeRecord,
  referenceDate: IsoCalendarDate,
  maxAllowedWeeklyHours = 40
): ScheduleChangeValidationResult {
  const errors: string[] = [];
  if (!change.workingWeekdays.length) {
    errors.push('At least one working weekday is required.');
  }
  const overlapDays = change.workingWeekdays.filter((d) => change.weekendDays.includes(d));
  if (overlapDays.length > 0) {
    errors.push(`Weekdays cannot be both working and weekend days: ${overlapDays.join(', ')}.`);
  }
  if (change.standardWorkMinutes <= 0 || change.standardWorkMinutes > 12 * 60) {
    errors.push('Standard daily work duration must be between 1 and 720 minutes.');
  }
  if (change.breakMinutes < 0) {
    errors.push('Break duration cannot be negative.');
  }
  if (change.weeklyHoursCap > maxAllowedWeeklyHours) {
    errors.push(
      `Weekly hours cap (${change.weeklyHoursCap}h) exceeds policy maximum (${maxAllowedWeeklyHours}h).`
    );
  }
  if (compareIsoDates(change.effectiveFrom, referenceDate) < 0) {
    errors.push('Schedule change effectiveFrom date cannot retroactively precede the reference date.');
  }
  return { ok: errors.length === 0, errors };
}

export { getEffectiveScheduleForDate };

// ---------------------------------------------------------------------------
// ShiftCalendarService
// ---------------------------------------------------------------------------

export interface ResolveShiftOccurrenceOptions {
  readonly calendarId: string;
  readonly workDate: IsoCalendarDate;
  readonly template: ShiftTemplate;
  readonly ctx?: CalendarLookupContext;
  readonly overrideTimeZone?: string;
  readonly authorizedOffSchedule?: boolean;
  readonly offScheduleReason?: string;
}

/**
 * Resolves a single shift occurrence in exact UTC instants and corporate local time.
 * Correctly handles overnight / cross-midnight shifts (e.g., 22:00 -> next day 06:30).
 */
export function resolveShiftOccurrence(
  opts: ResolveShiftOccurrenceOptions
): ScheduledShiftOccurrence {
  const config = resolveCalendarConfig(opts.calendarId, opts.ctx?.configs);
  const timeZone = resolveCorporateTimeZone(config, opts.overrideTimeZone);
  const workingDay = isWorkingDay(opts.workDate, opts.calendarId, opts.ctx);

  const startMinute = opts.template.isFlexible ? 0 : opts.template.scheduledStartMinute;
  const totalDurationMinutes = opts.template.standardWorkMinutes + opts.template.breakMinutes;

  const scheduledStartUtc = localTimeToUtcInstant({
    date: opts.workDate,
    hour: Math.floor(startMinute / 60),
    minute: startMinute % 60,
    timeZone,
  });

  const scheduledEndUtc = scheduledStartUtc + totalDurationMinutes * 60_000;

  const clockInStartMin = opts.template.isFlexible ? 0 : opts.template.clockInWindowStartMinute;
  const clockInEndMin = opts.template.isFlexible ? 1439 : opts.template.clockInWindowEndMinute;

  const clockInWindowStartUtc = localTimeToUtcInstant({
    date: opts.workDate,
    hour: Math.floor(clockInStartMin / 60),
    minute: clockInStartMin % 60,
    timeZone,
  });

  const endWindowDayOffset = clockInEndMin >= 1440 ? Math.floor(clockInEndMin / 1440) : 0;
  const endWindowMinWrapped = clockInEndMin % 1440;
  const clockInWindowEndUtc = localTimeToUtcInstant({
    date: addCalendarDays(opts.workDate, endWindowDayOffset),
    hour: Math.floor(endWindowMinWrapped / 60),
    minute: endWindowMinWrapped % 60,
    timeZone,
  });

  const scheduledStartLocal = utcInstantToLocalTime(scheduledStartUtc, timeZone);
  const scheduledEndLocal = utcInstantToLocalTime(scheduledEndUtc, timeZone);
  const crossesMidnight = scheduledEndLocal.date !== scheduledStartLocal.date;

  return {
    occurrenceId: `SHIFT:${opts.calendarId}:${opts.template.shiftId}:${opts.workDate}`,
    calendarId: opts.calendarId,
    shiftId: opts.template.shiftId,
    workDate: opts.workDate,
    timeZone,
    scheduledStartUtc,
    scheduledEndUtc,
    clockInWindowStartUtc,
    clockInWindowEndUtc,
    scheduledStartLocal,
    scheduledEndLocal,
    crossesMidnight,
    isWorkingDay: workingDay,
    isAuthorizedOffSchedule: !workingDay && opts.authorizedOffSchedule === true,
    ...(opts.offScheduleReason ? { offScheduleReason: opts.offScheduleReason } : {}),
  };
}

/** Checks whether an actual clock-in UTC instant is within the resolved punctual clock-in window. */
export function isClockInWithinOccurrenceWindow(
  clockInUtcMs: UtcInstantMs,
  occurrence: ScheduledShiftOccurrence,
  isFlexible = false
): boolean {
  if (isFlexible) return true;
  return (
    clockInUtcMs >= occurrence.clockInWindowStartUtc &&
    clockInUtcMs < occurrence.clockInWindowEndUtc
  );
}

/** Generates scheduled shift occurrences across [startDate, endDate] inclusive. */
export function generateShiftOccurrences(
  calendarId: string,
  template: ShiftTemplate,
  startDate: IsoCalendarDate,
  endDate: IsoCalendarDate,
  ctx: CalendarLookupContext = {},
  includeOffScheduleDates: ReadonlySet<IsoCalendarDate> = new Set()
): ScheduledShiftOccurrence[] {
  if (compareIsoDates(startDate, endDate) > 0) return [];
  const totalDays = diffCalendarDays(startDate, endDate);
  const results: ScheduledShiftOccurrence[] = [];
  for (let i = 0; i <= totalDays; i += 1) {
    const workDate = addCalendarDays(startDate, i);
    const working = isWorkingDay(workDate, calendarId, ctx);
    const offSchedule = includeOffScheduleDates.has(workDate);
    if (!working && !offSchedule) continue;
    results.push(
      resolveShiftOccurrence({
        calendarId,
        workDate,
        template,
        ctx,
        authorizedOffSchedule: offSchedule,
        offScheduleReason: offSchedule ? 'Authorized off-schedule assignment' : undefined,
      })
    );
  }
  return results;
}

/** Finds the next scheduled shift occurrence starting strictly after the given UTC instant. */
export function getNextShiftOccurrence(
  afterUtcMs: UtcInstantMs,
  calendarId: string,
  template: ShiftTemplate,
  ctx: CalendarLookupContext = {}
): ScheduledShiftOccurrence {
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const timeZone = resolveCorporateTimeZone(config);
  const localNow = utcInstantToLocalTime(afterUtcMs, timeZone);

  const todayCandidate = resolveShiftOccurrence({
    calendarId,
    workDate: localNow.date,
    template,
    ctx,
  });
  if (todayCandidate.isWorkingDay && todayCandidate.scheduledStartUtc > afterUtcMs) {
    return todayCandidate;
  }
  const nextWorkDate = getNextWorkingDay(localNow.date, calendarId, ctx, false);
  return resolveShiftOccurrence({
    calendarId,
    workDate: nextWorkDate,
    template,
    ctx,
  });
}

/** Detects overlapping shift occurrences using authoritative UTC timestamps. */
export function detectShiftOverlaps(
  occurrences: ReadonlyArray<ScheduledShiftOccurrence>
): ShiftOverlapPair[] {
  const sorted = [...occurrences].sort((a, b) => a.scheduledStartUtc - b.scheduledStartUtc);
  const overlaps: ShiftOverlapPair[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.scheduledStartUtc >= a.scheduledEndUtc) break;
      const overlapMs = Math.min(a.scheduledEndUtc, b.scheduledEndUtc) - b.scheduledStartUtc;
      if (overlapMs > 0) {
        overlaps.push({
          firstOccurrenceId: a.occurrenceId,
          secondOccurrenceId: b.occurrenceId,
          overlapMinutes: Math.round(overlapMs / 60_000),
        });
      }
    }
  }
  return overlaps;
}

/** Validates minimum rest interval between the end of one shift and start of the next. */
export function validateMinimumRestInterval(
  previousShift: Pick<ScheduledShiftOccurrence, 'scheduledEndUtc'>,
  nextShift: Pick<ScheduledShiftOccurrence, 'scheduledStartUtc'>,
  minimumRequiredMinutes = DEFAULT_MINIMUM_REST_INTERVAL_MINUTES
): RestIntervalValidation {
  const restMinutes = Math.floor(
    (nextShift.scheduledStartUtc - previousShift.scheduledEndUtc) / 60_000
  );
  const deficitMinutes = Math.max(0, minimumRequiredMinutes - restMinutes);
  return {
    ok: restMinutes >= minimumRequiredMinutes,
    restMinutes,
    minimumRequiredMinutes,
    deficitMinutes,
  };
}
