/**
 * TimezoneResolver — Canonical IANA timezone & date-only math wrapper.
 * Wraps date-fns v4 and @date-fns/tz (TZDate) so third-party types never leak into domain contracts.
 * Never assumes the player's device timezone is the corporate timezone.
 */

import { TZDate } from '@date-fns/tz';
import { addDays, differenceInCalendarDays, isLeapYear as dfIsLeapYear } from 'date-fns';
import type {
  CorporateCalendarConfig,
  IsoCalendarDate,
  LocalScheduledTime,
  UtcInstantMs,
  Weekday,
} from './types';

export const DEFAULT_CORPORATE_TIMEZONE = 'UTC' as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the authoritative IANA timezone for a calendar configuration.
 * Priority: explicit override -> branchTimeZone -> companyTimeZone -> UTC.
 * Never reads the player's device timezone.
 */
export function resolveCorporateTimeZone(
  config: Pick<CorporateCalendarConfig, 'companyTimeZone' | 'branchTimeZone'>,
  overrideTimeZone?: string
): string {
  if (overrideTimeZone && isValidTimeZone(overrideTimeZone)) return overrideTimeZone;
  if (config.branchTimeZone && isValidTimeZone(config.branchTimeZone)) return config.branchTimeZone;
  if (isValidTimeZone(config.companyTimeZone)) return config.companyTimeZone;
  return DEFAULT_CORPORATE_TIMEZONE;
}

export function isValidIsoDate(value: string): value is IsoCalendarDate {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function parseIsoDateParts(date: IsoCalendarDate): { year: number; month: number; day: number } {
  if (!isValidIsoDate(date)) {
    throw new RangeError(`Invalid ISO calendar date: "${date}"`);
  }
  const [y, m, d] = date.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function formatIsoDateParts(year: number, month: number, day: number): IsoCalendarDate {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isLeapYear(year: number): boolean {
  return dfIsLeapYear(new Date(Date.UTC(year, 0, 1)));
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function compareIsoDates(a: IsoCalendarDate, b: IsoCalendarDate): number {
  parseIsoDateParts(a);
  parseIsoDateParts(b);
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function addCalendarDays(date: IsoCalendarDate, days: number): IsoCalendarDate {
  const { year, month, day } = parseIsoDateParts(date);
  const shifted = addDays(new Date(Date.UTC(year, month - 1, day)), Math.trunc(days));
  return formatIsoDateParts(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
}

export function diffCalendarDays(startDate: IsoCalendarDate, endDate: IsoCalendarDate): number {
  const s = parseIsoDateParts(startDate);
  const e = parseIsoDateParts(endDate);
  return differenceInCalendarDays(
    new Date(Date.UTC(e.year, e.month - 1, e.day)),
    new Date(Date.UTC(s.year, s.month - 1, s.day))
  );
}

export function getIsoWeekday(date: IsoCalendarDate): Weekday {
  const { year, month, day } = parseIsoDateParts(date);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() as Weekday;
}

/** Converts a UTC instant (epoch ms) into a local date/time in an explicit IANA timezone. */
export function utcInstantToLocalTime(
  utcInstantMs: UtcInstantMs,
  timeZone: string
): LocalScheduledTime {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : DEFAULT_CORPORATE_TIMEZONE;
  const tzDate = new TZDate(utcInstantMs, safeTz);
  return {
    date: formatIsoDateParts(tzDate.getFullYear(), tzDate.getMonth() + 1, tzDate.getDate()),
    hour: tzDate.getHours(),
    minute: tzDate.getMinutes(),
    second: tzDate.getSeconds(),
    timeZone: safeTz,
  };
}

/**
 * Converts a local scheduled wall-clock date/time in an explicit IANA timezone into a UTC instant.
 * Safely handles DST transitions through @date-fns/tz TZDate.
 */
export function localTimeToUtcInstant(local: LocalScheduledTime): UtcInstantMs {
  const { year, month, day } = parseIsoDateParts(local.date);
  const safeTz = isValidTimeZone(local.timeZone) ? local.timeZone : DEFAULT_CORPORATE_TIMEZONE;
  const tzDate = new TZDate(
    year,
    month - 1,
    day,
    Math.max(0, Math.min(23, Math.floor(local.hour))),
    Math.max(0, Math.min(59, Math.floor(local.minute))),
    Math.max(0, Math.min(59, Math.floor(local.second ?? 0))),
    0,
    safeTz
  );
  return tzDate.getTime();
}

/** Returns UTC date-only YYYY-MM-DD for an epoch instant. */
export function utcInstantToUtcDate(utcInstantMs: UtcInstantMs): IsoCalendarDate {
  const d = new Date(utcInstantMs);
  return formatIsoDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Formats minutes offset from local midnight as HH:MM. */
export function formatMinuteAsHHMM(minuteOfDay: number): string {
  const wrapped = ((Math.round(minuteOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
