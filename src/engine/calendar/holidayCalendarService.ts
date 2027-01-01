/**
 * HolidayCalendarService — Versioned, offline-first holiday authority.
 *
 * Authority rules:
 *  - Official government calendars remain authoritative.
 *  - Company-approved corporate holiday overrides are supported.
 *  - Regional differences (GLOBAL-REF, ID-JKT, US) are strictly preserved.
 *  - Tentative religious holidays have confirmed = false and are NEVER treated as
 *    final public holidays without an explicit official/corporate confirmation.
 *  - Holiday packs are versioned by calendar year so updates never rewrite history.
 */

import { compareIsoDates } from './timezoneResolver';
import type { HolidayRecord, HolidayVersionPack, IsoCalendarDate } from './types';

export interface HolidayReferenceProvider {
  readonly providerId: string;
  getYearPack(region: string, year: number): HolidayVersionPack | null;
}

export const DEFAULT_HOLIDAY_PACKS: ReadonlyArray<HolidayVersionPack> = [
  {
    region: 'GLOBAL-REF',
    year: 2026,
    version: 'GLOBAL-REF-2026.1',
    publishedAt: '2026-01-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'glob-2026-01-01', date: '2026-01-01', name: "New Year's Day", region: 'GLOBAL-REF', year: 2026, version: 'GLOBAL-REF-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2026' },
      { id: 'glob-2026-05-01', date: '2026-05-01', name: 'International Workers Day', region: 'GLOBAL-REF', year: 2026, version: 'GLOBAL-REF-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2026' },
      { id: 'glob-2026-12-25', date: '2026-12-25', name: 'Global Year-End Holiday', region: 'GLOBAL-REF', year: 2026, version: 'GLOBAL-REF-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2026' },
    ],
  },
  {
    region: 'GLOBAL-REF',
    year: 2027,
    version: 'GLOBAL-REF-2027.1',
    publishedAt: '2027-01-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'glob-2027-01-01', date: '2027-01-01', name: "New Year's Day", region: 'GLOBAL-REF', year: 2027, version: 'GLOBAL-REF-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2027' },
      { id: 'glob-2027-05-01', date: '2027-05-01', name: 'International Workers Day', region: 'GLOBAL-REF', year: 2027, version: 'GLOBAL-REF-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2027' },
      { id: 'glob-2027-12-25', date: '2027-12-25', name: 'Global Year-End Holiday', region: 'GLOBAL-REF', year: 2027, version: 'GLOBAL-REF-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'TXT Global Reference Calendar 2027' },
    ],
  },
  {
    region: 'ID-JKT',
    year: 2026,
    version: 'ID-SKB-2026.1',
    publishedAt: '2025-11-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'id-2026-01-01', date: '2026-01-01', name: 'Tahun Baru Masehi', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2026' },
      { id: 'id-2026-03-20', date: '2026-03-20', name: 'Hari Raya Idul Fitri (Tentative)', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'RELIGIOUS', authority: 'TENTATIVE', confirmed: false, sourceRef: 'Astronomical estimate — pending Sidang Isbat' },
      { id: 'id-2026-05-01', date: '2026-05-01', name: 'Hari Buruh Internasional', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2026' },
      { id: 'id-2026-06-01', date: '2026-06-01', name: 'Hari Lahir Pancasila', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2026' },
      { id: 'id-2026-08-17', date: '2026-08-17', name: 'Hari Kemerdekaan RI', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2026' },
      { id: 'id-2026-12-25', date: '2026-12-25', name: 'Hari Raya Natal', region: 'ID-JKT', year: 2026, version: 'ID-SKB-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2026' },
    ],
  },
  {
    region: 'ID-JKT',
    year: 2027,
    version: 'ID-SKB-2027.1',
    publishedAt: '2026-11-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'id-2027-01-01', date: '2027-01-01', name: 'Tahun Baru Masehi', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2027' },
      { id: 'id-2027-03-09', date: '2027-03-09', name: 'Hari Raya Idul Fitri (Tentative)', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'RELIGIOUS', authority: 'TENTATIVE', confirmed: false, sourceRef: 'Astronomical estimate — pending Sidang Isbat' },
      { id: 'id-2027-05-01', date: '2027-05-01', name: 'Hari Buruh Internasional', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2027' },
      { id: 'id-2027-06-01', date: '2027-06-01', name: 'Hari Lahir Pancasila', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2027' },
      { id: 'id-2027-08-17', date: '2027-08-17', name: 'Hari Kemerdekaan RI', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2027' },
      { id: 'id-2027-12-25', date: '2027-12-25', name: 'Hari Raya Natal', region: 'ID-JKT', year: 2027, version: 'ID-SKB-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'ID Reference 2027' },
    ],
  },
  {
    region: 'US',
    year: 2026,
    version: 'US-FED-2026.1',
    publishedAt: '2026-01-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'us-2026-01-01', date: '2026-01-01', name: "New Year's Day", region: 'US', year: 2026, version: 'US-FED-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2026' },
      { id: 'us-2026-07-04', date: '2026-07-04', name: 'Independence Day', region: 'US', year: 2026, version: 'US-FED-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2026' },
      { id: 'us-2026-11-26', date: '2026-11-26', name: 'Thanksgiving Day', region: 'US', year: 2026, version: 'US-FED-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2026' },
      { id: 'us-2026-12-25', date: '2026-12-25', name: 'Christmas Day', region: 'US', year: 2026, version: 'US-FED-2026.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2026' },
    ],
  },
  {
    region: 'US',
    year: 2027,
    version: 'US-FED-2027.1',
    publishedAt: '2027-01-01',
    authority: 'OFFICIAL',
    holidays: [
      { id: 'us-2027-01-01', date: '2027-01-01', name: "New Year's Day", region: 'US', year: 2027, version: 'US-FED-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2027' },
      { id: 'us-2027-07-04', date: '2027-07-04', name: 'Independence Day', region: 'US', year: 2027, version: 'US-FED-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2027' },
      { id: 'us-2027-11-25', date: '2027-11-25', name: 'Thanksgiving Day', region: 'US', year: 2027, version: 'US-FED-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2027' },
      { id: 'us-2027-12-25', date: '2027-12-25', name: 'Christmas Day', region: 'US', year: 2027, version: 'US-FED-2027.1', category: 'PUBLIC', authority: 'OFFICIAL', confirmed: true, sourceRef: 'US OPM Federal Reference 2027' },
    ],
  },
];

export interface HolidayLookupOptions {
  /** Include unconfirmed tentative religious holidays (default: false). */
  readonly includeTentative?: boolean;
  /** Custom versioned holiday packs overriding defaults for matching region+year. */
  readonly packs?: ReadonlyArray<HolidayVersionPack>;
  /** Optional external reference provider (e.g. build-time date-holidays adapter). */
  readonly referenceProvider?: HolidayReferenceProvider;
}

export function getHolidayPackForRegionYear(
  region: string,
  year: number,
  options: HolidayLookupOptions = {}
): HolidayVersionPack | null {
  const custom = options.packs?.find((p) => p.region === region && p.year === year);
  if (custom) return custom;
  const builtin = DEFAULT_HOLIDAY_PACKS.find((p) => p.region === region && p.year === year);
  if (builtin) return builtin;
  return options.referenceProvider?.getYearPack(region, year) ?? null;
}

export function getPublicHolidaysForDate(
  date: IsoCalendarDate,
  region: string,
  options: HolidayLookupOptions = {}
): ReadonlyArray<HolidayRecord> {
  const year = Number(date.slice(0, 4));
  const pack = getHolidayPackForRegionYear(region, year, options);
  if (!pack) return [];
  const includeTentative = options.includeTentative === true;
  return pack.holidays.filter(
    (h) => h.date === date && (includeTentative || h.confirmed)
  );
}

/**
 * Checks whether a date is a confirmed public holiday in the given region.
 * Tentative religious holidays return false unless includeTentative is explicitly true.
 */
export function isPublicHoliday(
  date: IsoCalendarDate,
  region: string,
  options: HolidayLookupOptions = {}
): boolean {
  return getPublicHolidaysForDate(date, region, options).length > 0;
}

export function getHolidaysInPeriod(
  startDate: IsoCalendarDate,
  endDate: IsoCalendarDate,
  region: string,
  corporateHolidays: ReadonlyArray<HolidayRecord> = [],
  options: HolidayLookupOptions = {}
): ReadonlyArray<HolidayRecord> {
  if (compareIsoDates(startDate, endDate) > 0) return [];
  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  const includeTentative = options.includeTentative === true;
  const results: HolidayRecord[] = [];
  for (let year = startYear; year <= endYear; year += 1) {
    const pack = getHolidayPackForRegionYear(region, year, options);
    if (!pack) continue;
    for (const h of pack.holidays) {
      if (
        (includeTentative || h.confirmed) &&
        compareIsoDates(h.date, startDate) >= 0 &&
        compareIsoDates(h.date, endDate) <= 0
      ) {
        results.push(h);
      }
    }
  }
  for (const ch of corporateHolidays) {
    if (
      (includeTentative || ch.confirmed) &&
      compareIsoDates(ch.date, startDate) >= 0 &&
      compareIsoDates(ch.date, endDate) <= 0
    ) {
      results.push(ch);
    }
  }
  return results.sort((a, b) => compareIsoDates(a.date, b.date));
}

/**
 * Pure immutable update: registers or replaces a year-versioned holiday pack without
 * rewriting historical attendance or payroll records.
 */
export function upsertHolidayVersionPack(
  existingPacks: ReadonlyArray<HolidayVersionPack>,
  nextPack: HolidayVersionPack
): ReadonlyArray<HolidayVersionPack> {
  const filtered = existingPacks.filter(
    (p) => !(p.region === nextPack.region && p.year === nextPack.year)
  );
  return [...filtered, nextPack].sort((a, b) =>
    a.region === b.region ? a.year - b.year : a.region.localeCompare(b.region)
  );
}
