/**
 * BusinessCalendarService — Deterministic corporate working-day calculations.
 * Provides default calendars aligned with existing TWENTY 8 jurisdictions (GLOBAL-REF, ID-JKT, US)
 * and supports effective-dated schedule changes and special operating days.
 */

import { isPublicHoliday as checkPublicHoliday, type HolidayLookupOptions } from './holidayCalendarService';
import {
  addCalendarDays,
  compareIsoDates,
  diffCalendarDays,
  getIsoWeekday,
} from './timezoneResolver';
import type {
  CorporateCalendarConfig,
  IsoCalendarDate,
  ScheduleChangeRecord,
  Weekday,
} from './types';

export const DEFAULT_CORPORATE_CALENDARS: Readonly<Record<string, CorporateCalendarConfig>> = {
  'TXT-GLOBAL': {
    calendarId: 'TXT-GLOBAL',
    label: 'TWENTY 8 Global Reference Calendar',
    companyTimeZone: 'UTC',
    firstDayOfWeek: 1, // Monday
    workingWeekdays: [1, 2, 3, 4, 5],
    weekendDays: [0, 6],
    holidayRegion: 'GLOBAL-REF',
    corporateHolidays: [],
    specialOperatingDays: [],
    recurringEventRules: [],
    fiscalYearStartMonth: 1,
    payrollConfig: {
      frequency: 'MONTHLY',
      cutoffDayOfMonth: null, // Pending HR ratification — never fabricated
      processingLeadBusinessDays: null,
      scheduledPaymentDayOfMonth: null, // Pending HR ratification — never fabricated
      businessDayAdjustment: 'PRECEDING',
      effectiveFrom: '2026-01-01',
    },
    effectiveFrom: '2026-01-01',
    version: 'TXT-CAL-2026.1',
  },
  'TXT-ID-JKT': {
    calendarId: 'TXT-ID-JKT',
    label: 'TWENTY 8 Indonesia · Jakarta Calendar',
    companyTimeZone: 'Asia/Jakarta',
    branchTimeZone: 'Asia/Jakarta',
    firstDayOfWeek: 1,
    workingWeekdays: [1, 2, 3, 4, 5],
    weekendDays: [0, 6],
    holidayRegion: 'ID-JKT',
    regionalHolidayCode: 'ID-JK',
    corporateHolidays: [],
    specialOperatingDays: [],
    recurringEventRules: [],
    fiscalYearStartMonth: 1,
    payrollConfig: {
      frequency: 'MONTHLY',
      cutoffDayOfMonth: null,
      processingLeadBusinessDays: null,
      scheduledPaymentDayOfMonth: null,
      businessDayAdjustment: 'PRECEDING',
      effectiveFrom: '2026-01-01',
    },
    effectiveFrom: '2026-01-01',
    version: 'TXT-CAL-ID-2026.1',
  },
  'TXT-US': {
    calendarId: 'TXT-US',
    label: 'TWENTY 8 United States Calendar',
    companyTimeZone: 'America/New_York',
    branchTimeZone: 'America/New_York',
    firstDayOfWeek: 0, // Sunday
    workingWeekdays: [1, 2, 3, 4, 5],
    weekendDays: [0, 6],
    holidayRegion: 'US',
    corporateHolidays: [],
    specialOperatingDays: [],
    recurringEventRules: [],
    fiscalYearStartMonth: 1,
    payrollConfig: {
      frequency: 'MONTHLY',
      cutoffDayOfMonth: null,
      processingLeadBusinessDays: null,
      scheduledPaymentDayOfMonth: null,
      businessDayAdjustment: 'PRECEDING',
      effectiveFrom: '2026-01-01',
    },
    effectiveFrom: '2026-01-01',
    version: 'TXT-CAL-US-2026.1',
  },
};

export function resolveCalendarConfig(
  calendarId: string,
  customConfigs?: Readonly<Record<string, CorporateCalendarConfig>>
): CorporateCalendarConfig {
  if (customConfigs && customConfigs[calendarId]) return customConfigs[calendarId];
  if (DEFAULT_CORPORATE_CALENDARS[calendarId]) return DEFAULT_CORPORATE_CALENDARS[calendarId];
  // Allow jurisdiction IDs to map cleanly to corporate calendars
  if (calendarId === 'ID-JKT') return DEFAULT_CORPORATE_CALENDARS['TXT-ID-JKT'];
  if (calendarId === 'US') return DEFAULT_CORPORATE_CALENDARS['TXT-US'];
  return DEFAULT_CORPORATE_CALENDARS['TXT-GLOBAL'];
}

export function getEffectiveScheduleForDate(
  date: IsoCalendarDate,
  config: CorporateCalendarConfig
): { workingWeekdays: ReadonlyArray<Weekday>; weekendDays: ReadonlyArray<Weekday>; change: ScheduleChangeRecord | null } {
  const changes = config.scheduleChanges ?? [];
  const applicable = changes
    .filter((c) => compareIsoDates(c.effectiveFrom, date) <= 0)
    .sort((a, b) => compareIsoDates(b.effectiveFrom, a.effectiveFrom));
  if (applicable.length > 0) {
    return {
      workingWeekdays: applicable[0].workingWeekdays,
      weekendDays: applicable[0].weekendDays,
      change: applicable[0],
    };
  }
  return {
    workingWeekdays: config.workingWeekdays,
    weekendDays: config.weekendDays,
    change: null,
  };
}

export interface CalendarLookupContext {
  readonly configs?: Readonly<Record<string, CorporateCalendarConfig>>;
  readonly holidayOptions?: HolidayLookupOptions;
}

export function isWeekend(
  date: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): boolean {
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const { weekendDays } = getEffectiveScheduleForDate(date, config);
  const dow = getIsoWeekday(date);
  return weekendDays.includes(dow);
}

export function isPublicHoliday(
  date: IsoCalendarDate,
  region: string,
  options: HolidayLookupOptions = {}
): boolean {
  return checkPublicHoliday(date, region, options);
}

export function isCorporateHoliday(
  date: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): boolean {
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const includeTentative = ctx.holidayOptions?.includeTentative === true;
  return config.corporateHolidays.some(
    (h) => h.date === date && (includeTentative || h.confirmed)
  );
}

/**
 * Determines whether a date is an operational working day under the specified calendar.
 * Precedence:
 *  1. Special operating day override (explicit working or non-working)
 *  2. Confirmed corporate holiday -> false
 *  3. Confirmed public holiday for calendar region -> false
 *  4. Effective working weekdays vs weekend days
 */
export function isWorkingDay(
  date: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): boolean {
  const config = resolveCalendarConfig(calendarId, ctx.configs);
  const special = config.specialOperatingDays.find((d) => d.date === date);
  if (special) return special.isWorkingDay;
  if (isCorporateHoliday(date, calendarId, ctx)) return false;
  if (checkPublicHoliday(date, config.holidayRegion, ctx.holidayOptions)) return false;
  const { workingWeekdays } = getEffectiveScheduleForDate(date, config);
  return workingWeekdays.includes(getIsoWeekday(date));
}

const MAX_SEARCH_DAYS = 3660;

export function getNextWorkingDay(
  date: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {},
  includeSelf = false
): IsoCalendarDate {
  let cursor = includeSelf ? date : addCalendarDays(date, 1);
  for (let i = 0; i < MAX_SEARCH_DAYS; i += 1) {
    if (isWorkingDay(cursor, calendarId, ctx)) return cursor;
    cursor = addCalendarDays(cursor, 1);
  }
  throw new Error(`No working day found within ${MAX_SEARCH_DAYS} days after ${date} for ${calendarId}`);
}

export function getPreviousWorkingDay(
  date: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {},
  includeSelf = false
): IsoCalendarDate {
  let cursor = includeSelf ? date : addCalendarDays(date, -1);
  for (let i = 0; i < MAX_SEARCH_DAYS; i += 1) {
    if (isWorkingDay(cursor, calendarId, ctx)) return cursor;
    cursor = addCalendarDays(cursor, -1);
  }
  throw new Error(`No working day found within ${MAX_SEARCH_DAYS} days before ${date} for ${calendarId}`);
}

export function getWorkingDaysInPeriod(
  startDate: IsoCalendarDate,
  endDate: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): IsoCalendarDate[] {
  if (compareIsoDates(startDate, endDate) > 0) return [];
  const totalDays = diffCalendarDays(startDate, endDate);
  if (totalDays > MAX_SEARCH_DAYS) {
    throw new RangeError(`Period too large (${totalDays} days); max ${MAX_SEARCH_DAYS}`);
  }
  const result: IsoCalendarDate[] = [];
  for (let offset = 0; offset <= totalDays; offset += 1) {
    const candidate = addCalendarDays(startDate, offset);
    if (isWorkingDay(candidate, calendarId, ctx)) {
      result.push(candidate);
    }
  }
  return result;
}

export function countWorkingDays(
  startDate: IsoCalendarDate,
  endDate: IsoCalendarDate,
  calendarId: string,
  ctx: CalendarLookupContext = {}
): number {
  return getWorkingDaysInPeriod(startDate, endDate, calendarId, ctx).length;
}
