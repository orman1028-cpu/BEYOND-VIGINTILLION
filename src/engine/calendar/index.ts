/**
 * TWENTY 8 (TXT) Corporate Calendar Engine — Public Barrel & Offline-First State Factory.
 * Logic-only domain module (UI Requirement: NONE).
 *
 * Selected Dependencies (see Dependency Audit):
 *  - date-fns v4 + @date-fns/tz: canonical IANA timezone & date-only math
 *  - rrule: RFC 5545 recurrence engine (wrapped behind recurrenceService.ts)
 *  - Temporal API: deferred (incomplete Android WebView support)
 *  - date-holidays: deferred (bundle bloat / CJS Vite issues; pluggable HolidayReferenceProvider ready)
 *  - ical.js: deferred (ICS interchange not required)
 */

import { DEFAULT_CORPORATE_CALENDARS } from './businessCalendarService';
import { DEFAULT_HOLIDAY_PACKS } from './holidayCalendarService';
import type { CorporateCalendarState, UtcInstantMs } from './types';

export * from './types';
export * as TimezoneResolver from './timezoneResolver';
export * as CorporateTimeAuthority from './corporateTimeAuthority';
export * as HolidayCalendarService from './holidayCalendarService';
export * as BusinessCalendarService from './businessCalendarService';
export * as RecurrenceService from './recurrenceService';
export * as WorkScheduleService from './workScheduleAndShiftService';
export * as ShiftCalendarService from './workScheduleAndShiftService';
export * as PayrollCalendarService from './payrollCalendarService';
export * as LeaveCalendarService from './leaveCalendarService';
export * as CorporateEventScheduler from './corporateEventScheduler';

export function createInitialCorporateCalendarState(
  nowUtcMs: UtcInstantMs = 0,
  activeCalendarId = 'TXT-GLOBAL'
): CorporateCalendarState {
  const safeId =
    activeCalendarId in DEFAULT_CORPORATE_CALENDARS ? activeCalendarId : 'TXT-GLOBAL';
  return {
    version: 1,
    activeCalendarId: safeId,
    configs: { ...DEFAULT_CORPORATE_CALENDARS },
    holidayPacks: [...DEFAULT_HOLIDAY_PACKS],
    scheduledEvents: [],
    processedEventKeys: [],
    lastUpdatedAtUtc: Math.floor(Number.isFinite(nowUtcMs) ? nowUtcMs : 0),
  };
}

/** Defensive offline-first normalizer preserving cached calendar state across save migrations. */
export function normalizeCorporateCalendarState(
  raw: unknown,
  fallbackNowUtcMs: UtcInstantMs = 0
): CorporateCalendarState {
  if (!raw || typeof raw !== 'object') {
    return createInitialCorporateCalendarState(fallbackNowUtcMs);
  }
  const obj = raw as Partial<CorporateCalendarState>;
  const activeCalendarId =
    typeof obj.activeCalendarId === 'string' && obj.activeCalendarId.trim().length > 0
      ? obj.activeCalendarId.trim()
      : 'TXT-GLOBAL';
  return {
    version: 1,
    activeCalendarId,
    configs:
      obj.configs && typeof obj.configs === 'object'
        ? { ...DEFAULT_CORPORATE_CALENDARS, ...obj.configs }
        : { ...DEFAULT_CORPORATE_CALENDARS },
    holidayPacks:
      Array.isArray(obj.holidayPacks) && obj.holidayPacks.length > 0
        ? obj.holidayPacks
        : [...DEFAULT_HOLIDAY_PACKS],
    scheduledEvents: Array.isArray(obj.scheduledEvents) ? obj.scheduledEvents : [],
    processedEventKeys: Array.isArray(obj.processedEventKeys) ? obj.processedEventKeys : [],
    lastUpdatedAtUtc:
      typeof obj.lastUpdatedAtUtc === 'number' && Number.isFinite(obj.lastUpdatedAtUtc)
        ? Math.floor(obj.lastUpdatedAtUtc)
        : Math.floor(fallbackNowUtcMs),
  };
}
