/**
 * RecurrenceService — RFC 5545 recurrence adapter wrapping `rrule`.
 * No `rrule` types or objects leak outside this adapter module.
 * Expands recurrence rules as date-only IsoCalendarDate values in UTC to avoid DST drift,
 * supporting RDATE, EXDATE, single-event overrides, and effective start/end windows.
 */

import * as rruleNs from 'rrule';
import type { RRule as RRuleInstance, Weekday as RRuleWeekday } from 'rrule';
import { compareIsoDates, formatIsoDateParts, parseIsoDateParts } from './timezoneResolver';
import type { IsoCalendarDate, RecurrenceFrequency, RecurrenceRuleSpec, Weekday } from './types';

// Universal ESM/CJS interop: Vite 8 Rolldown exposes named exports on rruleNs,
// while Node 22 native ESM exposes them on rruleNs.default.
const rruleModule = (
  'RRule' in rruleNs && rruleNs.RRule
    ? rruleNs
    : (rruleNs as unknown as { default: typeof rruleNs }).default
) as typeof rruleNs;
const { RRule } = rruleModule;

const RRULE_WEEKDAYS: Readonly<Record<Weekday, RRuleWeekday>> = {
  0: RRule.SU,
  1: RRule.MO,
  2: RRule.TU,
  3: RRule.WE,
  4: RRule.TH,
  5: RRule.FR,
  6: RRule.SA,
};

const RRULE_FREQS: Readonly<Record<RecurrenceFrequency, number>> = {
  DAILY: RRule.DAILY,
  WEEKLY: RRule.WEEKLY,
  MONTHLY: RRule.MONTHLY,
  YEARLY: RRule.YEARLY,
};

function isoToUtcMidnight(date: IsoCalendarDate): Date {
  const { year, month, day } = parseIsoDateParts(date);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

function utcDateToIso(d: Date): IsoCalendarDate {
  return formatIsoDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Converts a domain RecurrenceRuleSpec into an RFC 5545 RRULE string. */
export function toRfc5545String(spec: RecurrenceRuleSpec): string {
  const rule = buildInternalRRule(spec);
  return rule.toString();
}

function buildInternalRRule(spec: RecurrenceRuleSpec): RRuleInstance {
  const interval = Math.max(1, Math.floor(spec.interval ?? 1));
  const options: ConstructorParameters<typeof RRuleInstance>[0] = {
    freq: RRULE_FREQS[spec.frequency],
    interval,
    dtstart: isoToUtcMidnight(spec.startDate),
  };
  if (spec.endDate) {
    options.until = isoToUtcMidnight(spec.endDate);
  }
  if (typeof spec.count === 'number' && spec.count > 0) {
    options.count = Math.floor(spec.count);
  }
  if (spec.byWeekdays && spec.byWeekdays.length > 0) {
    options.byweekday = spec.byWeekdays.map((d) => RRULE_WEEKDAYS[d]);
  }
  if (spec.byMonthDays && spec.byMonthDays.length > 0) {
    options.bymonthday = [...spec.byMonthDays];
  }
  if (spec.byMonths && spec.byMonths.length > 0) {
    options.bymonth = [...spec.byMonths];
  }
  return new RRule(options);
}

export interface ExpandedRecurrenceOccurrence {
  readonly date: IsoCalendarDate;
  readonly originalDate: IsoCalendarDate;
  readonly source: 'RULE' | 'RDATE' | 'OVERRIDE';
  readonly startTimeHHMM?: string;
  readonly note?: string;
}

/**
 * Expands a RecurrenceRuleSpec between [rangeStart, rangeEnd] inclusive.
 * Applies:
 *  - Base RFC 5545 recurrence rule
 *  - Explicit additional dates (rdates)
 *  - Excluded dates (exdates)
 *  - Single-event overrides (cancelled or moved to replacementDate)
 */
export function expandRecurrenceDates(
  spec: RecurrenceRuleSpec,
  rangeStart: IsoCalendarDate,
  rangeEnd: IsoCalendarDate
): ReadonlyArray<ExpandedRecurrenceOccurrence> {
  if (compareIsoDates(rangeStart, rangeEnd) > 0) return [];
  const rule = buildInternalRRule(spec);

  const exdateSet = new Set<IsoCalendarDate>(spec.exdates ?? []);
  const overrideByOriginal = new Map<IsoCalendarDate, NonNullable<RecurrenceRuleSpec['overrides']>[number]>();
  for (const ov of spec.overrides ?? []) {
    overrideByOriginal.set(ov.originalDate, ov);
  }

  // Expand slightly wider to catch overrides moving dates into [rangeStart, rangeEnd]
  const rawDates = rule.between(isoToUtcMidnight(rangeStart), isoToUtcMidnight(rangeEnd), true);
  const byDate = new Map<IsoCalendarDate, ExpandedRecurrenceOccurrence>();

  for (const dt of rawDates) {
    const iso = utcDateToIso(dt);
    if (exdateSet.has(iso)) continue;
    const ov = overrideByOriginal.get(iso);
    if (ov) {
      if (ov.cancelled) continue;
      if (ov.replacementDate && ov.replacementDate !== iso) continue;
      byDate.set(iso, {
        date: iso,
        originalDate: iso,
        source: 'OVERRIDE',
        startTimeHHMM: ov.startTimeHHMM,
        note: ov.note,
      });
    } else {
      byDate.set(iso, { date: iso, originalDate: iso, source: 'RULE' });
    }
  }

  // Apply explicit replacement overrides landing inside [rangeStart, rangeEnd]
  for (const ov of spec.overrides ?? []) {
    if (ov.cancelled || !ov.replacementDate) continue;
    if (
      compareIsoDates(ov.replacementDate, rangeStart) >= 0 &&
      compareIsoDates(ov.replacementDate, rangeEnd) <= 0
    ) {
      byDate.set(ov.replacementDate, {
        date: ov.replacementDate,
        originalDate: ov.originalDate,
        source: 'OVERRIDE',
        startTimeHHMM: ov.startTimeHHMM,
        note: ov.note,
      });
    }
  }

  // Apply explicit additional dates (RDATE)
  for (const rdate of spec.rdates ?? []) {
    if (
      !exdateSet.has(rdate) &&
      compareIsoDates(rdate, rangeStart) >= 0 &&
      compareIsoDates(rdate, rangeEnd) <= 0 &&
      !byDate.has(rdate)
    ) {
      byDate.set(rdate, { date: rdate, originalDate: rdate, source: 'RDATE' });
    }
  }

  return Array.from(byDate.values()).sort((a, b) => compareIsoDates(a.date, b.date));
}
