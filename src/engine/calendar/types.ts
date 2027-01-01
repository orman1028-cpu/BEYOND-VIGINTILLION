/**
 * Canonical types for the TWENTY 8 (TXT) Corporate Calendar Engine.
 *
 * Strict temporal representation separation:
 *  1. IsoCalendarDate      — date-only 'YYYY-MM-DD' (never carries time or timezone offset)
 *  2. LocalScheduledTime   — local wall-clock date + hour/minute + explicit IANA timezone
 *  3. UtcInstantMs         — UTC epoch milliseconds for actual event timestamps
 *  4. SimulationTimeState  — adapted from existing worldTime.ts GameClockProvider
 *
 * UI Requirement: NONE (logic-only domain module).
 */

/** Date-only ISO-8601 calendar date string in YYYY-MM-DD format. */
export type IsoCalendarDate = string;

/** Actual event instant stored strictly as UTC epoch milliseconds. */
export type UtcInstantMs = number;

/** 0 = Sunday, 1 = Monday, ..., 6 = Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Local wall-clock scheduled time bound to an explicit IANA timezone. */
export interface LocalScheduledTime {
  readonly date: IsoCalendarDate;
  readonly hour: number;
  readonly minute: number;
  readonly second?: number;
  readonly timeZone: string;
}

/** Simulation clock snapshot bridged from worldTime.ts. */
export interface SimulationTimeSnapshot {
  readonly utcInstantMs: UtcInstantMs;
  readonly simulationDayNumber: number;
  readonly elapsedSeconds: number;
  readonly localCorporate: LocalScheduledTime;
}

export type HolidayAuthority =
  | 'OFFICIAL'
  | 'REFERENCE_PROVIDER'
  | 'TENTATIVE'
  | 'CORPORATE_OVERRIDE';

export type HolidayCategory =
  | 'PUBLIC'
  | 'RELIGIOUS'
  | 'REGIONAL'
  | 'CORPORATE'
  | 'SPECIAL_CLOSURE';

export interface HolidayRecord {
  readonly id: string;
  readonly date: IsoCalendarDate;
  readonly name: string;
  readonly region: string;
  readonly year: number;
  readonly version: string;
  readonly category: HolidayCategory;
  readonly authority: HolidayAuthority;
  /** Tentative religious holidays remain false until explicitly confirmed by official/corporate override. */
  readonly confirmed: boolean;
  readonly sourceRef: string;
  readonly effectiveFrom?: IsoCalendarDate;
}

export interface HolidayVersionPack {
  readonly region: string;
  readonly year: number;
  readonly version: string;
  readonly publishedAt: IsoCalendarDate;
  readonly authority: HolidayAuthority;
  readonly holidays: ReadonlyArray<HolidayRecord>;
}

export interface SpecialOperatingDay {
  readonly date: IsoCalendarDate;
  readonly isWorkingDay: boolean;
  readonly reason: string;
  readonly approvedBy?: string;
}

export type RecurrenceFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurrenceOverride {
  readonly originalDate: IsoCalendarDate;
  readonly replacementDate?: IsoCalendarDate | null;
  readonly cancelled?: boolean;
  readonly startTimeHHMM?: string;
  readonly note?: string;
}

/** RFC 5545-compatible domain recurrence specification (no third-party types leaked). */
export interface RecurrenceRuleSpec {
  readonly id: string;
  readonly frequency: RecurrenceFrequency;
  readonly interval?: number;
  readonly startDate: IsoCalendarDate;
  readonly endDate?: IsoCalendarDate | null;
  readonly count?: number | null;
  readonly byWeekdays?: ReadonlyArray<Weekday>;
  readonly byMonthDays?: ReadonlyArray<number>;
  readonly byMonths?: ReadonlyArray<number>;
  readonly rdates?: ReadonlyArray<IsoCalendarDate>;
  readonly exdates?: ReadonlyArray<IsoCalendarDate>;
  readonly overrides?: ReadonlyArray<RecurrenceOverride>;
  readonly timeZone: string;
}

export type BusinessDayAdjustment =
  | 'NONE'
  | 'PRECEDING'
  | 'FOLLOWING'
  | 'MODIFIED_FOLLOWING';

export type PayrollFrequency = 'WEEKLY' | 'BIWEEKLY' | 'SEMI_MONTHLY' | 'MONTHLY';

export interface PayrollCalendarConfig {
  readonly frequency: PayrollFrequency;
  /** Cutoff day-of-month for MONTHLY payroll (1–31); null if not yet ratified. */
  readonly cutoffDayOfMonth: number | null;
  /** Processing lead days after period close; null if not yet ratified. */
  readonly processingLeadBusinessDays: number | null;
  /** Scheduled payment day-of-month; null if not yet ratified (never fabricate). */
  readonly scheduledPaymentDayOfMonth: number | null;
  readonly businessDayAdjustment: BusinessDayAdjustment;
  readonly effectiveFrom: IsoCalendarDate;
}

export interface ScheduleChangeRecord {
  readonly id: string;
  readonly effectiveFrom: IsoCalendarDate;
  readonly workingWeekdays: ReadonlyArray<Weekday>;
  readonly weekendDays: ReadonlyArray<Weekday>;
  readonly standardWorkMinutes: number;
  readonly breakMinutes: number;
  readonly weeklyHoursCap: number;
  readonly reason: string;
}

export interface CorporateCalendarConfig {
  readonly calendarId: string;
  readonly label: string;
  readonly companyTimeZone: string;
  readonly branchTimeZone?: string;
  readonly firstDayOfWeek: Weekday;
  readonly workingWeekdays: ReadonlyArray<Weekday>;
  readonly weekendDays: ReadonlyArray<Weekday>;
  readonly holidayRegion: string;
  readonly regionalHolidayCode?: string;
  readonly corporateHolidays: ReadonlyArray<HolidayRecord>;
  readonly specialOperatingDays: ReadonlyArray<SpecialOperatingDay>;
  readonly recurringEventRules: ReadonlyArray<RecurrenceRuleSpec>;
  readonly scheduleChanges?: ReadonlyArray<ScheduleChangeRecord>;
  readonly fiscalYearStartMonth: number;
  readonly payrollConfig: PayrollCalendarConfig;
  readonly effectiveFrom: IsoCalendarDate;
  readonly effectiveTo?: IsoCalendarDate | null;
  readonly version: string;
}

export interface ShiftTemplate {
  readonly shiftId: string;
  readonly label: string;
  readonly scheduledStartMinute: number;
  readonly clockInWindowStartMinute: number;
  readonly clockInWindowEndMinute: number;
  readonly standardWorkMinutes: number;
  readonly breakMinutes: number;
  readonly breakAfterWorkMinutes: number;
  readonly maxOvertimeMinutes: number;
  readonly isFlexible?: boolean;
  readonly crossesMidnight?: boolean;
}

export interface ScheduledShiftOccurrence {
  readonly occurrenceId: string;
  readonly calendarId: string;
  readonly shiftId: string;
  readonly workDate: IsoCalendarDate;
  readonly timeZone: string;
  readonly scheduledStartUtc: UtcInstantMs;
  readonly scheduledEndUtc: UtcInstantMs;
  readonly clockInWindowStartUtc: UtcInstantMs;
  readonly clockInWindowEndUtc: UtcInstantMs;
  readonly scheduledStartLocal: LocalScheduledTime;
  readonly scheduledEndLocal: LocalScheduledTime;
  readonly crossesMidnight: boolean;
  readonly isWorkingDay: boolean;
  readonly isAuthorizedOffSchedule: boolean;
  readonly offScheduleReason?: string;
}

export interface ShiftOverlapPair {
  readonly firstOccurrenceId: string;
  readonly secondOccurrenceId: string;
  readonly overlapMinutes: number;
}

export interface RestIntervalValidation {
  readonly ok: boolean;
  readonly restMinutes: number;
  readonly minimumRequiredMinutes: number;
  readonly deficitMinutes: number;
}

export interface PayrollPeriodSchedule {
  readonly periodKey: string;
  readonly calendarId: string;
  readonly frequency: PayrollFrequency;
  readonly periodStart: IsoCalendarDate;
  readonly periodEnd: IsoCalendarDate;
  readonly closingDate: IsoCalendarDate | null;
  readonly processingDate: IsoCalendarDate | null;
  readonly scheduledPaymentDate: IsoCalendarDate | null;
  readonly adjustedPaymentDate: IsoCalendarDate | null;
  readonly businessDayAdjusted: boolean;
  readonly workingDaysCount: number;
  readonly paymentDateConfigured: boolean;
  readonly note: string;
}

export interface LeaveIntervalInput {
  readonly requestId: string;
  readonly leaveType: string;
  readonly startDate: IsoCalendarDate;
  readonly endDate: IsoCalendarDate;
  readonly status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'TAKEN' | 'CANCELLED';
}

export interface LeaveScheduleResolution {
  readonly requestId: string;
  readonly startDate: IsoCalendarDate;
  readonly endDate: IsoCalendarDate;
  readonly totalCalendarDays: number;
  readonly workingDaysCount: number;
  readonly excludedWeekendDays: number;
  readonly excludedHolidayDates: ReadonlyArray<IsoCalendarDate>;
  readonly excludedDates: ReadonlyArray<IsoCalendarDate>;
  readonly overlappingRequestIds: ReadonlyArray<string>;
}

export type CorporateCalendarEventType =
  | 'EMPLOYMENT_ONBOARDING'
  | 'UPCOMING_FIRST_SHIFT'
  | 'SHIFT_REMINDER'
  | 'PAYROLL_SCHEDULE_REMINDER'
  | 'APPROVED_LEAVE'
  | 'PERFORMANCE_EVALUATION'
  | 'PROMOTION_REVIEW'
  | 'CONTRACT_EXPIRATION'
  | 'CUSTOM_CORPORATE_EVENT';

export interface CorporateCalendarEvent {
  readonly eventId: string;
  readonly idempotencyKey: string;
  readonly type: CorporateCalendarEventType;
  readonly calendarId: string;
  readonly title: string;
  readonly summary: string;
  readonly effectiveDate: IsoCalendarDate;
  readonly scheduledAtUtc: UtcInstantMs;
  readonly timeZone: string;
  readonly contactId: string;
  readonly senderName: string;
  readonly senderRole: string;
  readonly senderOrg: string;
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
  readonly syncStatus: 'LOCAL_ONLY' | 'PENDING_SYNC' | 'SYNCED';
  readonly dispatchedToInbox: boolean;
}

/** Offline-first cached state for the Corporate Calendar Engine. */
export interface CorporateCalendarState {
  readonly version: number;
  readonly activeCalendarId: string;
  readonly configs: Readonly<Record<string, CorporateCalendarConfig>>;
  readonly holidayPacks: ReadonlyArray<HolidayVersionPack>;
  readonly scheduledEvents: ReadonlyArray<CorporateCalendarEvent>;
  readonly processedEventKeys: ReadonlyArray<string>;
  readonly lastUpdatedAtUtc: UtcInstantMs;
}
