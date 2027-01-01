import {
  add,
  deserializeBN,
  div,
  fromNumber,
  gte,
  mulScalar,
  serializeBN,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import {
  buildDefaultLeaveBalances,
  enqueuePolicyOutboxCommand,
  normalizeWorkforcePolicyState,
} from './workforcePolicy/policyEngine';
import {
  DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL,
  getRulePackForJurisdiction,
} from './workforcePolicy/policyRulePacks';
import {
  BusinessCalendarService,
  CorporateEventScheduler,
  CorporateTimeAuthority,
  HolidayCalendarService,
  ShiftCalendarService,
  TimezoneResolver,
  normalizeCorporateCalendarState,
} from './calendar';
import {
  buildOfferAcceptedEmail,
  buildPayrollProcessedEmail,
  buildPromotionApprovedEmail,
  buildResignationConfirmedEmail,
  buildShiftNoticeEmail,
  dispatchCorporateLifecycleEmail,
} from './executiveInbox';
import {
  TXT_CAREER_LEVELS,
  TXT_CAREER_MISSION_BANK,
  TXT_CAREER_POLICY,
  TXT_CAREER_JURISDICTIONS,
  TXT_COMPANY,
  TXT_PERFORMANCE_TIERS,
  TXT_SHIFT_SLOTS,
  type TxtCareerAssignmentDefinition,
  type TxtCareerJurisdictionId,
  type TxtPerformanceTierId,
  type TxtShiftSlotKey,
} from './data/career';
import { computeEconomy, getBusinessUnitBasePrice } from './economy';
import { evaluateWorkforceHiring } from './workforce';
import { postSimpleJournal } from './regulatory/accounting';
import { getPersonalFundsBalance, postPersonalCredit, postPersonalDebit } from './finance/core';
import { resolvePrimaryReceivingAccountCode } from './finance/banking';
import { getWorldTimeSnapshot } from './worldTime';
import type {
  CareerPayrollEntry,
  CareerState,
  CareerStatus,
  GameState,
  PlayerProfile,
  SerializedCareerState,
  TxtAppointmentState,
  TxtAuthorizedOffScheduleAssignment,
  TxtCareerMissionId,
  TxtClockInEligibilityStatus,
  TxtEmploymentLifecycleTimestamps,
  TxtShiftHistoryEntry,
  TxtShiftLifecycleState,
  TxtShiftSlotId,
} from './types';

export interface TxtAcceptEmploymentOptions {
  termsAccepted?: boolean;
  expectedOfferRef?: string;
}

export interface TxtCareerActionResult {
  state: GameState;
  ok: boolean;
  duplicate?: boolean;
  message: string;
  explanation?: string;
  isCorrect?: boolean;
  missionId?: TxtCareerMissionId;
  appointmentState?: TxtAppointmentState;
  employeeId?: string | null;
  offerReferenceNumber?: string | null;
  effectiveDate?: number | null;
}

export interface TxtEmploymentOfferLeaveItem {
  leaveType: string;
  label: string;
  entitledDays: number;
  paidLabel: string;
  note: string;
}

export interface TxtEmploymentOfferSummary {
  companyName: string;
  companyAbbreviation: string;
  companyDescriptor: string;
  companyDepartment: string;
  appointmentState: TxtAppointmentState;
  employmentStatusLabel: string;
  positionTitle: string;
  gradeLabel: string;
  level: number;
  department: string;
  employmentType: string;
  offerReferenceNumber: string;
  offerIssuedAt: number;
  effectiveDate: number | null;
  employeeId: string | null;
  reportingManagerName: string;
  workLocation: string;
  jurisdictionId: string;
  jurisdictionLabel: string;
  compensation: {
    wholeUsdNotice: string;
    restaurantReferencePriceUsd: number;
    shiftBaseUsd: number;
    shiftPunctualityUsd: number;
    shiftCompletionUsd: number;
    shiftOvertimeMaxUsd: number;
    shiftDailyReportUsd: number;
    shiftSkillsCheckpointUsd: number;
    shiftGrossMaxUsd: number;
    monthlyBaseSalaryUsd: number;
    monthlyFixedAllowanceUsd: number;
    monthlyTotalFixedUsd: number;
    baseSharePct: number;
    minBaseSharePct: number;
    salaryBasis: string;
    payrollCycle: string;
    scheduledPaymentDate: string | null;
    overtimeCompensation: string;
    applicableIncentives: string;
    applicableDeductions: string;
    paymentDestination: string;
  };
  schedule: {
    slotId: TxtShiftSlotKey;
    slotLabel: string;
    assignedWorkingDays: string;
    scheduledStartLabel: string;
    scheduledEndLabel: string;
    clockInWindowLabel: string;
    clockOutRuleLabel: string;
    gracePeriod: string | null;
    lateArrivalThresholdLabel: string;
    standardWorkHours: number;
    breakMinutes: number;
    breakAfterHours: number;
    breakIncludedInWorkHours: boolean;
    totalShiftHours: number;
    maxWeeklyHours: number;
    nightShiftWindowLabel: string;
  };
  overtime: {
    liveMaxHoursPerShift: number;
    rulePackMaxDailyHours: number;
    rulePackMaxWeeklyHours: number;
    firstHourMultiplier: number;
    subsequentHourMultiplier: number;
    hourlyDivisor: number;
    requiresWrittenOrder: boolean;
    requiresEmployeeConsent: boolean;
    discrepancyNotice: string;
  };
  leave: {
    items: TxtEmploymentOfferLeaveItem[];
    allowNegativeBalance: boolean;
    deductionRule: string;
    accrualSchedule: string | null;
    carryOverExpiryRule: string | null;
  };
  performance: {
    nextLevelTitle: string | null;
    nextLevelRequiredShifts: number | null;
    xpPerShift: number;
    formalReviewPassScore: number;
    meritTiers: Array<{ label: string; minAvgPoints: number; bonusPct: number }>;
  };
  configurationNotices: string[];
}

export interface TxtPerformanceRating {
  id: TxtPerformanceTierId;
  label: string;
  avgPointsPerShift: number;
  meritBonusRate: number;
  nextTierLabel: string | null;
  nextTierMinPoints: number | null;
  progressPct: number;
  ratedShifts: number;
}

export interface TxtJurisdictionComparisonRow {
  id: TxtCareerJurisdictionId;
  label: string;
  modeled: boolean;
  incomeTaxRate: number;
  socialContributionRate: number;
  dailyLivingCostUsd: number;
  effectiveDeductionPct: number;
  grossMax: BigNum;
  incomeTax: BigNum;
  socialContribution: BigNum;
  livingCost: BigNum;
  netMax: BigNum;
  baseOnlyNet: BigNum;
  estimatedShiftsToRestaurant: number | null;
  estimatedShiftsBaseOnly: number | null;
}

export interface TxtCareerNextAction {
  id:
    | 'accept-offer'
    | 'enroll'
    | 'claim-missions'
    | 'clock-in'
    | 'finish-shift'
    | 'finish-overtime'
    | 'clock-out'
    | 'rest-break'
    | 'resign-and-buy'
    | 'resolve-blocker'
    | 'open-empire';
  title: string;
  description: string;
  ctaLabel: string;
  tone: 'gold' | 'emerald' | 'amber' | 'neutral';
  disabled?: boolean;
  secondaryCtaLabel?: string;
  secondaryActionId?: 'open-contract';
}

export interface TxtClockInEligibilityResult {
  eligible: boolean;
  status: TxtClockInEligibilityStatus;
  reason: string;
  timeZone: string;
  localDate: string;
  localTimeLabel: string;
  windowLabel: string;
  isWorkingDay: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  minutesUntilWindow: number;
  countdownLabel: string;
  minimumRestMinutes: number;
  restMinutesRemaining: number;
  activeAssignment: TxtAuthorizedOffScheduleAssignment | null;
  nextShift: {
    workDate: string;
    scheduledStartUtc: number;
    scheduledEndUtc: number;
    startTimeLabel: string;
    endTimeLabel: string;
    timeZone: string;
  };
}

export interface TxtCompensationDisclosure {
  label: string;
  wholeUsdNotice: string;
  restaurantReferencePriceUsd: number;
  shiftBaseUsd: number;
  shiftPunctualityUsd: number;
  shiftCompletionUsd: number;
  shiftOvertimeMaxUsd: number;
  shiftDailyReportUsd: number;
  shiftSkillsCheckpointUsd: number;
  shiftGrossMaxExactUsd: number;
  baseOnlyNetUsd: number;
  netMaxUsd: number;
  earnedPaidNetUsd: number;
  monthlyHrContractBaseUsd: number;
  monthlyHrContractAllowanceUsd: number;
  hasDiscrepancyNote: boolean;
  discrepancyNote: string;
}

export interface AuthorizeOffScheduleInput {
  assignmentId: string;
  employeeId: string;
  approvedBy: string;
  reason: string;
  scheduledStartUtc: number;
  scheduledEndUtc: number;
  approvedAtUtc: number;
  compensationClassification: TxtAuthorizedOffScheduleAssignment['compensationClassification'];
  payrollTreatment: string;
  idempotencyKey: string;
  workDate?: string;
}

export interface TxtCareerAnalytics {
  career: CareerState;
  level: (typeof TXT_CAREER_LEVELS)[number];
  progression: ReturnType<typeof getTxtCareerProgression>;
  salaryMultiplier: number;
  levelMultiplier: number;
  meritRating: TxtPerformanceRating;
  shiftSlot: ReturnType<typeof getTxtShiftSlotPolicy>;
  jurisdiction: ReturnType<typeof getTxtCareerJurisdictionPolicy>;
  shiftProgress: ReturnType<typeof getTxtCareerShiftProgress>;
  attendance: {
    shiftsRecorded: number;
    onTimeShifts: number;
    lateShifts: number;
    overtimeShifts: number;
    attendanceRatePct: number;
    overtimeRatePct: number;
    onTimeStreak: number;
    isWithinPunctualWindow: boolean;
    minutesUntilWindow: number;
    windowStatusLabel: string;
  };
  missions: {
    activeDayNumber: number;
    dailyReport: TxtCareerAssignmentDefinition;
    skillsCheckpoint: TxtCareerAssignmentDefinition;
    reportClaimed: boolean;
    skillsClaimed: boolean;
    locked: boolean;
    reportsClaimedCount: number;
    skillsClaimedCount: number;
    missionClaimRatePct: number;
    unclaimedPriorMissions: TxtCareerMissionId[];
    unclaimedPotentialGross: BigNum;
    unclaimedPotentialXp: number;
  };
  rewards: {
    baseShift: BigNum;
    punctuality: BigNum;
    completion: BigNum;
    overtime: BigNum;
    dailyReport: BigNum;
    skillsCheckpoint: BigNum;
    grossMax: BigNum;
    incomeTax: BigNum;
    socialContribution: BigNum;
    livingCost: BigNum;
    netMax: BigNum;
    baseOnlyNet: BigNum;
  };
  capital: {
    restaurantPrice: BigNum;
    personalSavings: BigNum;
    corporateCash: BigNum;
    capitalGap: BigNum;
    capitalReadinessPct: number;
    canAffordRestaurant: boolean;
    alreadyOwnsRestaurant: boolean;
    hasAnyBusiness: boolean;
    workforceReadyForFirstRestaurant: boolean;
    workforceBlockerMessage: string | null;
    canResignAndBuy: boolean;
    estimatedShiftsToRestaurant: number | null;
    estimatedShiftsBaseOnly: number | null;
  };
  ledger: {
    entryCount: number;
    shiftsPaid: number;
    grossTotal: BigNum;
    netTotal: BigNum;
    incomeTaxTotal: BigNum;
    socialTotal: BigNum;
    livingTotal: BigNum;
    averageNetPerShift: BigNum;
  };
  jurisdictionComparison: TxtJurisdictionComparisonRow[];
  clockInEligibility: TxtClockInEligibilityResult;
  compensationDisclosure: TxtCompensationDisclosure;
  nextBestAction: TxtCareerNextAction;
}

type CareerFallbackStatus = 'OFFER_PENDING' | 'LEGACY_EXEMPT';

const safeInteger = (value: unknown, fallback = 0): number => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : fallback;
};

const safeTimestamp = (state: GameState): number =>
  getWorldTimeSnapshot(state.worldTime).calendarTimestamp;

/** Active legacy saves retain their original short shift contract after the policy update. */
const LEGACY_TXT_SHIFT_POLICY = {
  standardWorkSeconds: 5 * 60,
  breakDurationSeconds: 0,
  breakAfterWorkSeconds: 5 * 60,
  shiftDurationSeconds: 5 * 60,
  overtimeDurationSeconds: 3 * 60,
} as const;

function safeOptionalSeconds(value: unknown, maximum = 24 * 60 * 60): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0
    ? Math.min(maximum, Math.floor(number))
    : undefined;
}

const isValidShiftSlot = (value: unknown): value is TxtShiftSlotId =>
  typeof value === 'string' && value in TXT_SHIFT_SLOTS;

/** Deterministic 32-bit FNV-1a hash (no Math.random()). */
function fnv1aHashHex(input: string, length: number): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, '0').slice(0, length);
}

function formatUtcDateCompact(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) && timestampMs > 0 ? timestampMs : 0;
  return new Date(safeMs).toISOString().slice(0, 10).replace(/-/g, '');
}

function formatUtcYear(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) && timestampMs > 0 ? timestampMs : 0;
  return String(new Date(safeMs).getUTCFullYear());
}

function formatMinutesHHMM(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates a deterministic offer document reference number.
 * Distinct from the permanent Employee ID issued only upon acceptance.
 */
export function deriveTxtOfferReferenceNumber(issuedAtMs: number, level = 1): string {
  const safeLevel = Math.max(1, Math.floor(level));
  const datePart = formatUtcDateCompact(issuedAtMs);
  const hashPart = fnv1aHashHex(`TXT-OFFER:${Math.floor(issuedAtMs)}:${safeLevel}`, 4);
  return `TXT-OFF-${datePart}-L${safeLevel}-${hashPart}`;
}

/**
 * Generates a deterministic permanent Employee ID strictly upon appointment acceptance.
 * Distinct format from the offer reference number.
 */
export function deriveTxtEmployeeId(acceptedAtMs: number, offerRef: string): string {
  const yearPart = formatUtcYear(acceptedAtMs);
  const hashPart = fnv1aHashHex(`TXT-EMPLOYEE:${offerRef}:${Math.floor(acceptedAtMs)}`, 6);
  return `TXT-EMP-${yearPart}-${hashPart}`;
}

/**
 * Resolves the authoritative player display name from the player profile.
 * Never replaces a valid profile display name (including "Founder") with generic "Player".
 */
export function resolveTxtPlayerDisplayName(playerProfile?: PlayerProfile | null): string {
  const trimmed = playerProfile?.displayName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : 'Candidate';
}

function mapCareerStatusToAppointmentState(status: CareerStatus): TxtAppointmentState {
  if (status === 'ACTIVE') return 'ACTIVE_EMPLOYEE';
  if (status === 'OFFER_PENDING') return 'OFFER_PENDING_ACCEPTANCE';
  if (status === 'RESIGNED') return 'CANCELLED';
  return 'OFFER_DRAFT';
}

export const DEFAULT_TXT_OFFER_VERSION = 'v1.0';
/** Technical default minimum rest interval (11 hours = 660 minutes); pending formal HR ratification. */
export const DEFAULT_TXT_MINIMUM_REST_MINUTES = 660;

export function resolveTxtCalendarId(jurisdictionId?: string): string {
  const id = getRulePackForJurisdiction(jurisdictionId).id;
  return id === 'ID-JKT' ? 'TXT-ID-JKT' : id === 'US' ? 'TXT-US' : 'TXT-GLOBAL';
}

export function createEmptyLifecycleTimestamps(
  seed?: Partial<TxtEmploymentLifecycleTimestamps>
): TxtEmploymentLifecycleTimestamps {
  return {
    offerCreatedAt: seed?.offerCreatedAt ?? null,
    offerSentAt: seed?.offerSentAt ?? null,
    offerAcceptedAt: seed?.offerAcceptedAt ?? null,
    employmentEffectiveAt: seed?.employmentEffectiveAt ?? null,
    onboardingScheduledAt: seed?.onboardingScheduledAt ?? null,
    onboardingCompletedAt: seed?.onboardingCompletedAt ?? null,
    firstShiftScheduledAt: seed?.firstShiftScheduledAt ?? null,
    firstClockInAt: seed?.firstClockInAt ?? null,
    firstShiftCompletedAt: seed?.firstShiftCompletedAt ?? null,
    firstPayrollPeriod: seed?.firstPayrollPeriod ?? null,
    firstPayrollProcessedAt: seed?.firstPayrollProcessedAt ?? null,
    firstPayrollDisbursedAt: seed?.firstPayrollDisbursedAt ?? null,
  };
}

function formatUsdWhole(value: BigNum | number): string {
  const n = typeof value === 'number' ? value : toNumberClamped(value);
  return Math.round(Math.max(0, n)).toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function formatCountdown(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${m}m`;
}

export function createInitialCareerState(
  now = Date.now(),
  status: CareerStatus = 'OFFER_PENDING'
): CareerState {
  const offerRef = deriveTxtOfferReferenceNumber(now, 1);
  const appointmentState = mapCareerStatusToAppointmentState(status);
  const isActive = status === 'ACTIVE';
  return {
    status,
    appointmentState,
    offerReferenceNumber: offerRef,
    offerVersion: DEFAULT_TXT_OFFER_VERSION,
    offerIssuedAt: now,
    employeeId: isActive ? deriveTxtEmployeeId(now, offerRef) : null,
    effectiveDate: isActive ? now : null,
    termsAcceptedAt: isActive ? now : null,
    reportingManagerName: 'Operations Shift Lead',
    jurisdictionId: 'GLOBAL-REF',
    preferredShiftSlot: 'morning',
    positionId: 'junior_employee',
    level: 1,
    departmentId: 'operations',
    joinedAt: isActive ? now : null,
    resignedAt: null,
    personalSavings: ZERO,
    lifetimeCareerEarnings: ZERO,
    contributedCapital: ZERO,
    completedShifts: 0,
    experiencePoints: 0,
    performancePoints: 0,
    lastShiftDay: 0,
    lastShiftCompletedCalendarDay: 0,
    currentShift: null,
    dailyReportClaimedDay: 0,
    skillsCheckpointClaimedDay: 0,
    lifecycleTimestamps: createEmptyLifecycleTimestamps({
      offerCreatedAt: now,
      offerSentAt: null,
      offerAcceptedAt: isActive ? now : null,
      employmentEffectiveAt: isActive ? now : null,
    }),
    employmentEffectiveDateIso: isActive ? new Date(now).toISOString().slice(0, 10) : null,
    onboardingDateIso: null,
    firstShiftDateIso: null,
    lastShiftEndedAtUtc: null,
    authorizedOffScheduleAssignments: [],
    shiftHistory: [],
    minimumRestIntervalMinutes: DEFAULT_TXT_MINIMUM_REST_MINUTES,
    clockIntegrityWarning: null,
    payrollHistory: [],
    promotionHistory: [],
  };
}

export function normalizeCareerState(
  value: unknown,
  fallbackCreatedAt = Date.now(),
  missingStatus: CareerFallbackStatus = 'LEGACY_EXEMPT'
): CareerState {
  const raw = typeof value === 'object' && value !== null
    ? value as Record<string, unknown>
    : null;
  if (!raw) return createInitialCareerState(fallbackCreatedAt, missingStatus);

  const allowedStatuses: CareerStatus[] = ['OFFER_PENDING', 'ACTIVE', 'RESIGNED', 'LEGACY_EXEMPT'];
  const status = allowedStatuses.includes(raw.status as CareerStatus)
    ? raw.status as CareerStatus
    : missingStatus;
  const rawShift = typeof raw.currentShift === 'object' && raw.currentShift !== null
    ? raw.currentShift as Record<string, unknown>
    : null;
  const currentShift = rawShift && Number.isFinite(Number(rawShift.dayNumber))
    ? {
        dayNumber: safeInteger(rawShift.dayNumber),
        clockedInAtElapsedSeconds: Math.max(0, Number(rawShift.clockedInAtElapsedSeconds) || 0),
        onTime: Boolean(rawShift.onTime),
        overtimeStartedAtElapsedSeconds: rawShift.overtimeStartedAtElapsedSeconds === null ||
          rawShift.overtimeStartedAtElapsedSeconds === undefined
          ? null
          : Math.max(0, Number(rawShift.overtimeStartedAtElapsedSeconds) || 0),
        ...(safeOptionalSeconds(rawShift.standardWorkSeconds) !== undefined
          ? { standardWorkSeconds: safeOptionalSeconds(rawShift.standardWorkSeconds) } : {}),
        ...(safeOptionalSeconds(rawShift.breakDurationSeconds) !== undefined
          ? { breakDurationSeconds: safeOptionalSeconds(rawShift.breakDurationSeconds) } : {}),
        ...(safeOptionalSeconds(rawShift.breakAfterWorkSeconds) !== undefined
          ? { breakAfterWorkSeconds: safeOptionalSeconds(rawShift.breakAfterWorkSeconds) } : {}),
        ...(safeOptionalSeconds(rawShift.shiftDurationSeconds) !== undefined
          ? { shiftDurationSeconds: safeOptionalSeconds(rawShift.shiftDurationSeconds) } : {}),
        ...(safeOptionalSeconds(rawShift.overtimeDurationSeconds) !== undefined
          ? { overtimeDurationSeconds: safeOptionalSeconds(rawShift.overtimeDurationSeconds) } : {}),
        overtimeCancelledAtElapsedSeconds: rawShift.overtimeCancelledAtElapsedSeconds === null ||
          rawShift.overtimeCancelledAtElapsedSeconds === undefined
          ? null
          : Math.max(0, Number(rawShift.overtimeCancelledAtElapsedSeconds) || 0),
        ...(typeof rawShift.shiftInstanceId === 'string' && rawShift.shiftInstanceId ? { shiftInstanceId: rawShift.shiftInstanceId } : {}),
        ...(typeof rawShift.lifecycleState === 'string' ? { lifecycleState: rawShift.lifecycleState as TxtShiftLifecycleState } : {}),
        ...(typeof rawShift.originalScheduledDate === 'string' ? { originalScheduledDate: rawShift.originalScheduledDate } : {}),
        ...(typeof rawShift.timeZone === 'string' ? { timeZone: rawShift.timeZone } : {}),
        ...(isValidShiftSlot(rawShift.slotId) ? { slotId: rawShift.slotId } : {}),
        ...(Number.isFinite(Number(rawShift.actualClockInUtc)) ? { actualClockInUtc: Math.floor(Number(rawShift.actualClockInUtc)) } : {}),
        ...(Number.isFinite(Number(rawShift.scheduledEndUtc)) ? { scheduledEndUtc: Math.floor(Number(rawShift.scheduledEndUtc)) } : {}),
        ...(rawShift.breakStartedUtc === null || Number.isFinite(Number(rawShift.breakStartedUtc))
          ? { breakStartedUtc: rawShift.breakStartedUtc === null ? null : Math.floor(Number(rawShift.breakStartedUtc)) } : {}),
        ...(rawShift.breakEndedUtc === null || Number.isFinite(Number(rawShift.breakEndedUtc))
          ? { breakEndedUtc: rawShift.breakEndedUtc === null ? null : Math.floor(Number(rawShift.breakEndedUtc)) } : {}),
        ...(typeof rawShift.isAuthorizedOffSchedule === 'boolean' ? { isAuthorizedOffSchedule: rawShift.isAuthorizedOffSchedule } : {}),
        ...(typeof rawShift.offScheduleAssignmentId === 'string' ? { offScheduleAssignmentId: rawShift.offScheduleAssignmentId } : {}),
        ...(typeof rawShift.payrollAttributionPeriod === 'string' ? { payrollAttributionPeriod: rawShift.payrollAttributionPeriod } : {}),
        ...(typeof rawShift.requiresClockReconciliation === 'boolean' ? { requiresClockReconciliation: rawShift.requiresClockReconciliation } : {}),
      }
    : null;

  const payrollHistory: CareerPayrollEntry[] = Array.isArray(raw.payrollHistory)
    ? raw.payrollHistory
        .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
        .slice(-TXT_CAREER_POLICY.maximumPayrollHistory)
        .map((entry) => ({
          id: typeof entry.id === 'string' ? entry.id : 'txt-payroll-legacy',
          event: typeof entry.event === 'string' ? entry.event : 'salary',
          dayNumber: safeInteger(entry.dayNumber),
          timestamp: safeInteger(entry.timestamp),
          amount: deserializeBN(entry.amount, ZERO),
          grossAmount: deserializeBN(entry.grossAmount, deserializeBN(entry.amount, ZERO)),
          incomeTaxAmount: deserializeBN(entry.incomeTaxAmount, ZERO),
          socialContributionAmount: deserializeBN(entry.socialContributionAmount, ZERO),
          livingCostAmount: deserializeBN(entry.livingCostAmount, ZERO),
          attendanceStatus: entry.attendanceStatus === 'on-time' || entry.attendanceStatus === 'late'
            ? entry.attendanceStatus
            : undefined,
          overtime: Boolean(entry.overtime),
          description: typeof entry.description === 'string' ? entry.description.slice(0, 160) : 'TXT payroll',
          ...(typeof entry.financialTransactionId === 'string' ? { financialTransactionId: entry.financialTransactionId } : {}),
        }))
    : [];

  const promotionHistory = Array.isArray(raw.promotionHistory)
    ? raw.promotionHistory
        .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
        .slice(-100)
        .map((entry) => ({
          level: Math.max(1, safeInteger(entry.level, 1)),
          title: typeof entry.title === 'string' ? entry.title.slice(0, 80) : 'Employee',
          dayNumber: safeInteger(entry.dayNumber),
          timestamp: safeInteger(entry.timestamp),
        }))
    : [];

  const level = Math.max(1, Math.min(TXT_CAREER_LEVELS.length, safeInteger(raw.level, 1)));
  const position = TXT_CAREER_LEVELS[level - 1];
  const joinedAt = Number.isFinite(Number(raw.joinedAt)) && raw.joinedAt !== null ? Number(raw.joinedAt) : null;
  const resignedAt = Number.isFinite(Number(raw.resignedAt)) && raw.resignedAt !== null ? Number(raw.resignedAt) : null;
  const offerIssuedAt =
    Number.isFinite(Number(raw.offerIssuedAt)) && raw.offerIssuedAt !== null && Number(raw.offerIssuedAt) > 0
      ? Number(raw.offerIssuedAt)
      : fallbackCreatedAt;
  const offerReferenceNumber =
    typeof raw.offerReferenceNumber === 'string' && raw.offerReferenceNumber.trim().length > 0
      ? raw.offerReferenceNumber.trim()
      : deriveTxtOfferReferenceNumber(offerIssuedAt, level);

  const allowedAppointmentStates: TxtAppointmentState[] = [
    'OFFER_DRAFT',
    'OFFER_PENDING_ACCEPTANCE',
    'ACCEPTANCE_PROCESSING',
    'ACTIVE_EMPLOYEE',
    'CANCELLED',
    'FAILED',
  ];
  const rawAppointmentState = allowedAppointmentStates.includes(raw.appointmentState as TxtAppointmentState)
    ? (raw.appointmentState as TxtAppointmentState)
    : mapCareerStatusToAppointmentState(status);

  const rawEmployeeId =
    typeof raw.employeeId === 'string' && raw.employeeId.trim().length > 0
      ? raw.employeeId.trim()
      : null;
  const employeeId =
    rawEmployeeId ??
    (status === 'ACTIVE' || status === 'RESIGNED'
      ? deriveTxtEmployeeId(joinedAt ?? fallbackCreatedAt, offerReferenceNumber)
      : null);

  const effectiveDate =
    Number.isFinite(Number(raw.effectiveDate)) && raw.effectiveDate !== null && Number(raw.effectiveDate) > 0
      ? Number(raw.effectiveDate)
      : status === 'ACTIVE' || status === 'RESIGNED'
        ? (joinedAt ?? fallbackCreatedAt)
        : null;

  const termsAcceptedAt =
    Number.isFinite(Number(raw.termsAcceptedAt)) && raw.termsAcceptedAt !== null && Number(raw.termsAcceptedAt) > 0
      ? Number(raw.termsAcceptedAt)
      : status === 'ACTIVE' || status === 'RESIGNED'
        ? (joinedAt ?? fallbackCreatedAt)
        : null;

  const reportingManagerName =
    typeof raw.reportingManagerName === 'string' && raw.reportingManagerName.trim().length > 0
      ? raw.reportingManagerName.trim()
      : 'Operations Shift Lead';

  const rawTs = typeof raw.lifecycleTimestamps === 'object' && raw.lifecycleTimestamps !== null
    ? raw.lifecycleTimestamps as Record<string, unknown>
    : {};
  const optNum = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null;
  const optStr = (v: unknown): string | null =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;

  const lifecycleTimestamps = createEmptyLifecycleTimestamps({
    offerCreatedAt: optNum(rawTs.offerCreatedAt) ?? offerIssuedAt,
    offerSentAt: optNum(rawTs.offerSentAt),
    offerAcceptedAt: optNum(rawTs.offerAcceptedAt) ?? termsAcceptedAt,
    employmentEffectiveAt: optNum(rawTs.employmentEffectiveAt) ?? effectiveDate,
    onboardingScheduledAt: optNum(rawTs.onboardingScheduledAt),
    onboardingCompletedAt: optNum(rawTs.onboardingCompletedAt),
    firstShiftScheduledAt: optNum(rawTs.firstShiftScheduledAt),
    firstClockInAt: optNum(rawTs.firstClockInAt),
    firstShiftCompletedAt: optNum(rawTs.firstShiftCompletedAt),
    firstPayrollPeriod: optStr(rawTs.firstPayrollPeriod),
    firstPayrollProcessedAt: optNum(rawTs.firstPayrollProcessedAt),
    firstPayrollDisbursedAt: optNum(rawTs.firstPayrollDisbursedAt),
  });

  const authorizedOffScheduleAssignments: TxtAuthorizedOffScheduleAssignment[] = Array.isArray(raw.authorizedOffScheduleAssignments)
    ? raw.authorizedOffScheduleAssignments
        .filter((item): item is TxtAuthorizedOffScheduleAssignment =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as TxtAuthorizedOffScheduleAssignment).assignmentId === 'string' &&
              typeof (item as TxtAuthorizedOffScheduleAssignment).employeeId === 'string' &&
              typeof (item as TxtAuthorizedOffScheduleAssignment).idempotencyKey === 'string'
          )
        )
        .slice(-100)
    : [];

  const shiftHistory: TxtShiftHistoryEntry[] = Array.isArray(raw.shiftHistory)
    ? raw.shiftHistory
        .filter((item): item is TxtShiftHistoryEntry =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof (item as TxtShiftHistoryEntry).shiftInstanceId === 'string' &&
              typeof (item as TxtShiftHistoryEntry).originalScheduledDate === 'string'
          )
        )
        .slice(-200)
    : [];

  return {
    status,
    appointmentState: rawAppointmentState,
    employeeId,
    offerReferenceNumber,
    offerVersion: optStr(raw.offerVersion) ?? DEFAULT_TXT_OFFER_VERSION,
    offerIssuedAt,
    effectiveDate,
    termsAcceptedAt,
    reportingManagerName,
    jurisdictionId: typeof raw.jurisdictionId === 'string' && raw.jurisdictionId in TXT_CAREER_JURISDICTIONS
      ? raw.jurisdictionId
      : 'GLOBAL-REF',
    preferredShiftSlot: isValidShiftSlot(raw.preferredShiftSlot)
      ? raw.preferredShiftSlot
      : 'morning',
    positionId: typeof raw.positionId === 'string' ? raw.positionId : position.id,
    level,
    departmentId: typeof raw.departmentId === 'string' ? raw.departmentId : position.department.toLowerCase(),
    joinedAt,
    resignedAt,
    personalSavings: deserializeBN(raw.personalSavings, ZERO),
    lifetimeCareerEarnings: deserializeBN(raw.lifetimeCareerEarnings, ZERO),
    contributedCapital: deserializeBN(raw.contributedCapital, ZERO),
    completedShifts: safeInteger(raw.completedShifts),
    experiencePoints: safeInteger(raw.experiencePoints),
    performancePoints: safeInteger(raw.performancePoints),
    lastShiftDay: safeInteger(raw.lastShiftDay),
    lastShiftCompletedCalendarDay: safeInteger(
      raw.lastShiftCompletedCalendarDay,
      safeInteger(raw.lastShiftDay)
    ),
    currentShift,
    dailyReportClaimedDay: safeInteger(raw.dailyReportClaimedDay),
    skillsCheckpointClaimedDay: safeInteger(raw.skillsCheckpointClaimedDay),
    lifecycleTimestamps,
    employmentEffectiveDateIso: optStr(raw.employmentEffectiveDateIso) ??
      (effectiveDate ? new Date(effectiveDate).toISOString().slice(0, 10) : null),
    onboardingDateIso: optStr(raw.onboardingDateIso),
    firstShiftDateIso: optStr(raw.firstShiftDateIso),
    lastShiftEndedAtUtc: optNum(raw.lastShiftEndedAtUtc),
    authorizedOffScheduleAssignments,
    shiftHistory,
    minimumRestIntervalMinutes:
      typeof raw.minimumRestIntervalMinutes === 'number' && Number.isFinite(raw.minimumRestIntervalMinutes) && raw.minimumRestIntervalMinutes >= 0
        ? Math.floor(raw.minimumRestIntervalMinutes)
        : DEFAULT_TXT_MINIMUM_REST_MINUTES,
    clockIntegrityWarning: optStr(raw.clockIntegrityWarning),
    payrollHistory,
    promotionHistory,
  };
}

export function serializeCareerState(
  value: CareerState | undefined,
  fallbackCreatedAt = Date.now()
): SerializedCareerState {
  const career = normalizeCareerState(value, fallbackCreatedAt);
  return {
    ...career,
    personalSavings: serializeBN(career.personalSavings),
    lifetimeCareerEarnings: serializeBN(career.lifetimeCareerEarnings),
    contributedCapital: serializeBN(career.contributedCapital),
    payrollHistory: career.payrollHistory.map((entry) => ({
      ...entry,
      amount: serializeBN(entry.amount),
      grossAmount: serializeBN(entry.grossAmount ?? entry.amount),
      incomeTaxAmount: serializeBN(entry.incomeTaxAmount ?? ZERO),
      socialContributionAmount: serializeBN(entry.socialContributionAmount ?? ZERO),
      livingCostAmount: serializeBN(entry.livingCostAmount ?? ZERO),
    })),
  };
}

export function getTxtCareerLevel(level: number) {
  const index = Math.max(0, Math.min(TXT_CAREER_LEVELS.length - 1, Math.floor(level) - 1));
  return TXT_CAREER_LEVELS[index];
}

export function getTxtShiftSlotPolicy(slotId?: string) {
  const key: TxtShiftSlotKey = isValidShiftSlot(slotId) ? slotId : 'morning';
  return TXT_SHIFT_SLOTS[key];
}

export function isMinuteWithinShiftSlot(localMinute: number, slotId?: string): boolean {
  const slot = getTxtShiftSlotPolicy(slotId);
  if (slot.id === 'flexible') return true;
  return localMinute >= slot.startMinute && localMinute < slot.endMinute;
}

export function getMinutesUntilShiftWindow(localMinute: number, slotId?: string): number {
  const slot = getTxtShiftSlotPolicy(slotId);
  if (slot.id === 'flexible') return 0;
  if (localMinute >= slot.startMinute && localMinute < slot.endMinute) return 0;
  if (localMinute < slot.startMinute) return slot.startMinute - localMinute;
  return 24 * 60 - localMinute + slot.startMinute;
}

export function getTxtActiveAssignment(
  missionId: TxtCareerMissionId,
  dayNumber: number
): TxtCareerAssignmentDefinition {
  const bank = TXT_CAREER_MISSION_BANK[missionId];
  const safeDay = Math.max(1, Math.floor(dayNumber || 1));
  return bank[(safeDay - 1) % bank.length];
}

export function getTxtRestaurantReferencePrice(): BigNum {
  return getBusinessUnitBasePrice('restaurant');
}

export function getTxtCareerSalaryMultiplier(level: number): number {
  return Math.min(
    TXT_CAREER_POLICY.maximumSalaryMultiplier,
    1 + Math.max(0, Math.floor(level) - 1) * TXT_CAREER_POLICY.salaryGrowthPerLevel
  );
}

/**
 * Evaluates cumulative Performance Points per completed shift to award a Merit Bonus
 * tier. Before completing a first shift, Merit Bonus is strictly 0%.
 */
export function getTxtPerformanceRating(career: CareerState): TxtPerformanceRating {
  const ratedShifts = Math.max(0, career.completedShifts);
  const avgPointsPerShift = ratedShifts > 0 ? career.performancePoints / ratedShifts : 0;

  let activeIndex = 0;
  for (let i = 0; i < TXT_PERFORMANCE_TIERS.length; i += 1) {
    if (ratedShifts > 0 && avgPointsPerShift >= TXT_PERFORMANCE_TIERS[i].minAvgPoints) {
      activeIndex = i;
    }
  }
  const active = TXT_PERFORMANCE_TIERS[activeIndex];
  const next = TXT_PERFORMANCE_TIERS[activeIndex + 1] ?? null;
  const span = next ? Math.max(1, next.minAvgPoints - active.minAvgPoints) : 1;
  const progressPct = !next
    ? 100
    : Math.max(0, Math.min(100, ((avgPointsPerShift - active.minAvgPoints) / span) * 100));

  return {
    id: active.id,
    label: active.label,
    avgPointsPerShift,
    meritBonusRate: ratedShifts > 0 ? active.meritBonusRate : 0,
    nextTierLabel: next?.label ?? null,
    nextTierMinPoints: next?.minAvgPoints ?? null,
    progressPct,
    ratedShifts,
  };
}

export function getTxtEffectiveSalaryMultiplier(career: CareerState): number {
  const levelMultiplier = getTxtCareerSalaryMultiplier(career.level);
  const rating = getTxtPerformanceRating(career);
  return levelMultiplier * (1 + rating.meritBonusRate);
}

export function getTxtCareerRewardPreview(career: CareerState) {
  const anchor = getTxtRestaurantReferencePrice();
  const multiplier = getTxtEffectiveSalaryMultiplier(career);
  return {
    baseShift: mulScalar(anchor, TXT_CAREER_POLICY.baseShiftSalaryShare * multiplier),
    punctuality: mulScalar(anchor, TXT_CAREER_POLICY.punctualityBonusShare * multiplier),
    completion: mulScalar(anchor, TXT_CAREER_POLICY.shiftCompletionBonusShare * multiplier),
    overtime: mulScalar(anchor, TXT_CAREER_POLICY.overtimeBonusShare * multiplier),
    dailyReport: mulScalar(anchor, TXT_CAREER_POLICY.dailyReportRewardShare * multiplier),
    skillsCheckpoint: mulScalar(anchor, TXT_CAREER_POLICY.skillsCheckpointRewardShare * multiplier),
  };
}

export function getTxtCareerProgression(career: CareerState) {
  const index = Math.max(0, Math.min(TXT_CAREER_LEVELS.length - 1, career.level - 1));
  const current = TXT_CAREER_LEVELS[index];
  const next = TXT_CAREER_LEVELS[index + 1];
  const currentThreshold = current.requiredCompletedShifts * TXT_CAREER_POLICY.experiencePointsPerShift;
  const nextThreshold = next
    ? next.requiredCompletedShifts * TXT_CAREER_POLICY.experiencePointsPerShift
    : null;
  const span = nextThreshold === null ? 0 : Math.max(1, nextThreshold - currentThreshold);
  const progressPct = nextThreshold === null
    ? 100
    : Math.max(0, Math.min(100, ((career.experiencePoints - currentThreshold) / span) * 100));
  return {
    currentThreshold,
    nextThreshold,
    remainingXp: nextThreshold === null ? 0 : Math.max(0, nextThreshold - career.experiencePoints),
    progressPct,
    nextPosition: next ?? null,
  };
}

export function getTxtCareerJurisdictionPolicy(jurisdictionId?: string) {
  const key = jurisdictionId && jurisdictionId in TXT_CAREER_JURISDICTIONS
    ? jurisdictionId as TxtCareerJurisdictionId
    : 'GLOBAL-REF';
  return { id: key, ...TXT_CAREER_JURISDICTIONS[key] };
}

function estimateNetForPolicy(
  grossMax: BigNum,
  baseShift: BigNum,
  policy: ReturnType<typeof getTxtCareerJurisdictionPolicy>,
  capitalRemaining: BigNum
) {
  const incomeTax = mulScalar(grossMax, policy.incomeTaxRate);
  const socialContribution = mulScalar(grossMax, policy.socialContributionRate);
  const livingCost = fromNumber(policy.dailyLivingCostUsd);
  const netMax = subFloorZero(
    subFloorZero(subFloorZero(grossMax, incomeTax), socialContribution),
    livingCost
  );
  const baseOnlyNet = subFloorZero(
    subFloorZero(
      subFloorZero(baseShift, mulScalar(baseShift, policy.incomeTaxRate)),
      mulScalar(baseShift, policy.socialContributionRate)
    ),
    livingCost
  );
  const estimatedShiftsToRestaurant = capitalRemaining.m <= 0
    ? 0
    : netMax.m > 0
      ? Math.ceil(Math.max(0, toNumberClamped(div(capitalRemaining, netMax))))
      : null;
  const estimatedShiftsBaseOnly = capitalRemaining.m <= 0
    ? 0
    : baseOnlyNet.m > 0
      ? Math.ceil(Math.max(0, toNumberClamped(div(capitalRemaining, baseOnlyNet))))
      : null;
  const effectiveDeductionPct = grossMax.m > 0
    ? Math.max(0, Math.min(100, toNumberClamped(div(subFloorZero(grossMax, netMax), grossMax)) * 100))
    : 0;

  return {
    incomeTax,
    socialContribution,
    livingCost,
    netMax,
    baseOnlyNet,
    effectiveDeductionPct,
    estimatedShiftsToRestaurant,
    estimatedShiftsBaseOnly,
  };
}

export function getTxtCareerShiftProgress(state: GameState) {
  const career = normalizeCareerState(state.career, state.createdAt);
  const shift = career.currentShift;
  if (!shift) {
    return {
      active: false,
      elapsedSeconds: 0,
      workElapsedSeconds: 0,
      standardWorkSeconds: TXT_CAREER_POLICY.standardWorkSeconds,
      standardWorkProgressPct: 0,
      breakDurationSeconds: TXT_CAREER_POLICY.breakDurationSeconds,
      breakElapsedSeconds: 0,
      breakProgressPct: 0,
      restBreakActive: false,
      restBreakComplete: false,
      normalShiftComplete: false,
      overtimeElapsedSeconds: 0,
      overtimeDurationSeconds: TXT_CAREER_POLICY.overtimeDurationSeconds,
      overtimeProgressPct: 0,
      overtimeComplete: false,
      overtimeCancelled: false,
      canStartOvertime: false,
      canCancelOvertime: false,
      canClockOut: false,
      normalSecondsRemaining: TXT_CAREER_POLICY.shiftDurationSeconds,
      overtimeSecondsRemaining: TXT_CAREER_POLICY.overtimeDurationSeconds,
    };
  }

  const standardWorkSeconds = shift.standardWorkSeconds ?? LEGACY_TXT_SHIFT_POLICY.standardWorkSeconds;
  const breakDurationSeconds = shift.breakDurationSeconds ?? LEGACY_TXT_SHIFT_POLICY.breakDurationSeconds;
  const breakAfterWorkSeconds = shift.breakAfterWorkSeconds ?? LEGACY_TXT_SHIFT_POLICY.breakAfterWorkSeconds;
  const shiftDurationSeconds = shift.shiftDurationSeconds ?? (standardWorkSeconds + breakDurationSeconds);
  const overtimeDurationSeconds = shift.overtimeDurationSeconds ?? LEGACY_TXT_SHIFT_POLICY.overtimeDurationSeconds;
  const elapsedSeconds = Math.max(0, state.worldTime.elapsedSeconds - shift.clockedInAtElapsedSeconds);
  const breakElapsedSeconds = breakDurationSeconds > 0
    ? Math.min(breakDurationSeconds, Math.max(0, elapsedSeconds - breakAfterWorkSeconds))
    : 0;
  const postBreakWorkSeconds = breakDurationSeconds > 0
    ? Math.max(0, elapsedSeconds - breakAfterWorkSeconds - breakDurationSeconds)
    : Math.max(0, elapsedSeconds - breakAfterWorkSeconds);
  const workElapsedSeconds = Math.min(
    standardWorkSeconds,
    Math.min(elapsedSeconds, breakAfterWorkSeconds) + postBreakWorkSeconds
  );
  const restBreakActive = breakDurationSeconds > 0 &&
    elapsedSeconds >= breakAfterWorkSeconds &&
    elapsedSeconds < breakAfterWorkSeconds + breakDurationSeconds;
  const restBreakComplete = breakDurationSeconds === 0 ||
    elapsedSeconds >= breakAfterWorkSeconds + breakDurationSeconds;
  const normalShiftComplete = elapsedSeconds >= shiftDurationSeconds;
  const overtimeActive = shift.overtimeStartedAtElapsedSeconds !== null;
  const overtimeCancelled = shift.overtimeCancelledAtElapsedSeconds !== null &&
    shift.overtimeCancelledAtElapsedSeconds !== undefined;
  const overtimeEndElapsedSeconds = overtimeCancelled
    ? shift.overtimeCancelledAtElapsedSeconds!
    : state.worldTime.elapsedSeconds;
  const overtimeElapsedSeconds = !overtimeActive
    ? 0
    : Math.min(
      overtimeDurationSeconds,
      Math.max(0, overtimeEndElapsedSeconds - shift.overtimeStartedAtElapsedSeconds!)
    );
  const overtimeComplete = overtimeActive && overtimeElapsedSeconds >= overtimeDurationSeconds;
  return {
    active: true,
    elapsedSeconds,
    workElapsedSeconds,
    standardWorkSeconds,
    standardWorkProgressPct: Math.min(100, (workElapsedSeconds / standardWorkSeconds) * 100),
    breakDurationSeconds,
    breakElapsedSeconds,
    breakProgressPct: breakDurationSeconds > 0
      ? Math.min(100, (breakElapsedSeconds / breakDurationSeconds) * 100)
      : 100,
    restBreakActive,
    restBreakComplete,
    normalShiftComplete,
    overtimeElapsedSeconds,
    overtimeDurationSeconds,
    overtimeProgressPct: overtimeDurationSeconds > 0
      ? Math.min(100, (overtimeElapsedSeconds / overtimeDurationSeconds) * 100)
      : 0,
    overtimeComplete,
    overtimeCancelled,
    canStartOvertime: normalShiftComplete && !overtimeActive,
    canCancelOvertime: overtimeActive && !overtimeComplete && !overtimeCancelled,
    canClockOut: normalShiftComplete && (!overtimeActive || overtimeComplete || overtimeCancelled),
    normalSecondsRemaining: Math.max(0, shiftDurationSeconds - elapsedSeconds),
    overtimeSecondsRemaining: Math.max(0, overtimeDurationSeconds - overtimeElapsedSeconds),
  };
}

/**
 * Computes all derived TXT Career & Junior Employee Profile analytics from real state
 * so CareerView, PersonalProfileView, and ExecutiveProfileView stay 100% consistent.
 */
export function getTxtCareerAnalytics(state: GameState): TxtCareerAnalytics {
  const career = normalizeCareerState(state.career, state.createdAt, 'LEGACY_EXEMPT');
  const clock = getWorldTimeSnapshot(state.worldTime);
  const level = getTxtCareerLevel(career.level);
  const progression = getTxtCareerProgression(career);
  const levelMultiplier = getTxtCareerSalaryMultiplier(career.level);
  const meritRating = getTxtPerformanceRating(career);
  const salaryMultiplier = levelMultiplier * (1 + meritRating.meritBonusRate);
  const shiftSlot = getTxtShiftSlotPolicy(career.preferredShiftSlot);
  const jurisdiction = getTxtCareerJurisdictionPolicy(career.jurisdictionId);
  const shiftProgress = getTxtCareerShiftProgress(state);
  const rewardPreview = getTxtCareerRewardPreview(career);

  const grossMax = [
    rewardPreview.baseShift,
    rewardPreview.punctuality,
    rewardPreview.completion,
    rewardPreview.overtime,
    rewardPreview.dailyReport,
    rewardPreview.skillsCheckpoint,
  ].reduce((sum, amount) => add(sum, amount), ZERO);

  const restaurantPrice = getTxtRestaurantReferencePrice();
  const effectivePersonalSavings = state.personalFinance
    ? getPersonalFundsBalance(state.personalFinance)
    : career.personalSavings;
  const capitalGap = subFloorZero(restaurantPrice, effectivePersonalSavings);
  const capitalReadinessPct = Math.max(
    0,
    Math.min(100, toNumberClamped(div(effectivePersonalSavings, restaurantPrice)) * 100)
  );
  const canAffordRestaurant = gte(effectivePersonalSavings, restaurantPrice);
  const alreadyOwnsRestaurant = (state.businesses.restaurant?.owned ?? 0) > 0;
  const hasAnyBusiness = Object.values(state.businesses ?? {}).some((business) => business.owned > 0);

  let workforceReadyForFirstRestaurant = true;
  let workforceBlockerMessage: string | null = null;
  if (career.status === 'ACTIVE' && !alreadyOwnsRestaurant) {
    const economy = computeEconomy(state);
    const hiring = evaluateWorkforceHiring(
      state,
      'restaurant',
      { owned: 1, level: 1, branches: 1 },
      economy.workforce.availableByEducation
    );
    workforceReadyForFirstRestaurant = hiring.met;
    if (!hiring.met) {
      const unmet = hiring.evaluation.items.find((item) => !item.met);
      workforceBlockerMessage = unmet
        ? `Requires: ${unmet.label} (${unmet.targetFormatted})`
        : 'Qualified restaurant staff pool is currently below requirement.';
    }
  }

  const canResignAndBuy =
    career.status === 'ACTIVE' &&
    !career.currentShift &&
    !alreadyOwnsRestaurant &&
    canAffordRestaurant &&
    workforceReadyForFirstRestaurant;

  const currentPolicyEstimate = estimateNetForPolicy(grossMax, rewardPreview.baseShift, jurisdiction, capitalGap);

  const jurisdictionComparison: TxtJurisdictionComparisonRow[] = (
    Object.keys(TXT_CAREER_JURISDICTIONS) as TxtCareerJurisdictionId[]
  ).map((id) => {
    const policy = getTxtCareerJurisdictionPolicy(id);
    const est = estimateNetForPolicy(grossMax, rewardPreview.baseShift, policy, capitalGap);
    return {
      id,
      label: policy.label,
      modeled: policy.modeled,
      incomeTaxRate: policy.incomeTaxRate,
      socialContributionRate: policy.socialContributionRate,
      dailyLivingCostUsd: policy.dailyLivingCostUsd,
      effectiveDeductionPct: est.effectiveDeductionPct,
      grossMax,
      incomeTax: est.incomeTax,
      socialContribution: est.socialContribution,
      livingCost: est.livingCost,
      netMax: est.netMax,
      baseOnlyNet: est.baseOnlyNet,
      estimatedShiftsToRestaurant: est.estimatedShiftsToRestaurant,
      estimatedShiftsBaseOnly: est.estimatedShiftsBaseOnly,
    };
  });

  // Ledger & attendance analytics derived strictly from recorded payroll history
  const ledgerTotals = career.payrollHistory.reduce(
    (totals, entry) => ({
      grossTotal: add(totals.grossTotal, entry.grossAmount ?? entry.amount),
      netTotal: add(totals.netTotal, entry.amount),
      incomeTaxTotal: add(totals.incomeTaxTotal, entry.incomeTaxAmount ?? ZERO),
      socialTotal: add(totals.socialTotal, entry.socialContributionAmount ?? ZERO),
      livingTotal: add(totals.livingTotal, entry.livingCostAmount ?? ZERO),
    }),
    { grossTotal: ZERO, netTotal: ZERO, incomeTaxTotal: ZERO, socialTotal: ZERO, livingTotal: ZERO }
  );

  const baseShiftEntries = career.payrollHistory
    .filter((entry) => entry.event === 'base-shift')
    .sort((a, b) => a.dayNumber - b.dayNumber);
  const shiftsPaid = new Set(baseShiftEntries.map((entry) => entry.dayNumber)).size;
  const onTimeShifts = baseShiftEntries.filter((entry) => entry.attendanceStatus === 'on-time').length;
  const lateShifts = baseShiftEntries.filter((entry) => entry.attendanceStatus === 'late').length;
  const overtimeShifts = baseShiftEntries.filter((entry) => Boolean(entry.overtime)).length;
  const shiftsRecorded = baseShiftEntries.length;
  const attendanceRatePct = shiftsRecorded > 0 ? (onTimeShifts / shiftsRecorded) * 100 : 0;
  const overtimeRatePct = shiftsRecorded > 0 ? (overtimeShifts / shiftsRecorded) * 100 : 0;

  let onTimeStreak = 0;
  for (let i = baseShiftEntries.length - 1; i >= 0; i -= 1) {
    if (baseShiftEntries[i].attendanceStatus === 'on-time') onTimeStreak += 1;
    else break;
  }

  const localMinute = clock.hour * 60 + clock.minute;
  const lastCompletedCalendarDay = Math.max(
    career.lastShiftCompletedCalendarDay || 0,
    career.lastShiftDay || 0
  );
  const clockInEligibility = resolveClockInEligibility(state);
  const isWithinPunctualWindow = clockInEligibility.eligible || clockInEligibility.status === 'CLOCK_IN_ELIGIBLE';
  const minutesUntilWindow = clockInEligibility.minutesUntilWindow;
  const windowStatusLabel = shiftProgress.active
    ? shiftProgress.restBreakActive
      ? 'Scheduled rest break · resumes automatically'
      : career.currentShift?.isAuthorizedOffSchedule
        ? 'Authorized off-schedule shift active'
        : career.currentShift?.onTime
          ? 'On-time qualified'
          : 'Off-window · recorded'
    : clockInEligibility.status === 'CLOCK_IN_ELIGIBLE'
      ? `Window open (${clockInEligibility.windowLabel} · ${clockInEligibility.timeZone})`
      : clockInEligibility.status === 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE'
        ? `Authorized off-schedule shift ready (${clockInEligibility.timeZone})`
        : clockInEligibility.status === 'UPCOMING_SHIFT'
          ? `Opens in ${clockInEligibility.countdownLabel} (${clockInEligibility.windowLabel} · ${clockInEligibility.timeZone})`
          : clockInEligibility.status === 'SCHEDULED_SHIFT_CLOSED'
            ? `Window closed (${clockInEligibility.windowLabel}) · Next: ${clockInEligibility.nextShift.workDate} ${clockInEligibility.nextShift.startTimeLabel}`
            : clockInEligibility.status === 'PUBLIC_HOLIDAY'
              ? `Public holiday${clockInEligibility.holidayName ? ` (${clockInEligibility.holidayName})` : ''} · Next: ${clockInEligibility.nextShift.workDate}`
              : clockInEligibility.status === 'NON_WORKING_DAY'
                ? `Non-working day · Next: ${clockInEligibility.nextShift.workDate}`
                : clockInEligibility.status === 'REST_INTERVAL_VIOLATION'
                  ? `Rest required (${formatCountdown(clockInEligibility.restMinutesRemaining)} remaining)`
                  : clockInEligibility.reason;

  const activeDayNumber = Math.max(1, career.lastShiftDay || clock.dayNumber);
  const dailyReport = getTxtActiveAssignment('daily-report', activeDayNumber);
  const skillsCheckpoint = getTxtActiveAssignment('skills-checkpoint', activeDayNumber);
  const reportClaimed = career.lastShiftDay > 0 && career.dailyReportClaimedDay === career.lastShiftDay;
  const skillsClaimed = career.lastShiftDay > 0 && career.skillsCheckpointClaimedDay === career.lastShiftDay;
  const missionsLocked = career.lastShiftDay <= 0 || Boolean(career.currentShift);

  const reportsClaimedCount = new Set(
    career.payrollHistory.filter((entry) => entry.event === 'daily-report').map((entry) => entry.dayNumber)
  ).size;
  const skillsClaimedCount = new Set(
    career.payrollHistory.filter((entry) => entry.event === 'skills-checkpoint').map((entry) => entry.dayNumber)
  ).size;
  const missionOpportunities = Math.max(0, shiftsRecorded * 2);
  const missionClaimRatePct = missionOpportunities > 0
    ? Math.min(100, ((reportsClaimedCount + skillsClaimedCount) / missionOpportunities) * 100)
    : 0;

  const unclaimedPriorMissions: TxtCareerMissionId[] = [];
  let unclaimedPotentialGross = ZERO;
  let unclaimedPotentialXp = 0;
  if (career.status === 'ACTIVE' && career.lastShiftDay > 0 && !career.currentShift) {
    if (!reportClaimed) {
      unclaimedPriorMissions.push('daily-report');
      unclaimedPotentialGross = add(unclaimedPotentialGross, rewardPreview.dailyReport);
      unclaimedPotentialXp += dailyReport.experiencePoints;
    }
    if (!skillsClaimed) {
      unclaimedPriorMissions.push('skills-checkpoint');
      unclaimedPotentialGross = add(unclaimedPotentialGross, rewardPreview.skillsCheckpoint);
      unclaimedPotentialXp += skillsCheckpoint.experiencePoints;
    }
  }

  let nextBestAction: TxtCareerNextAction;
  if (career.status === 'OFFER_PENDING') {
    nextBestAction = {
      id: 'accept-offer',
      title: 'Accept TWENTY 8 Appointment',
      description: 'Sign your Junior Employee appointment letter to start shifts, earn salary, and unlock startup savings.',
      ctaLabel: 'Accept Appointment',
      tone: 'gold',
    };
  } else if (career.status === 'LEGACY_EXEMPT') {
    nextBestAction = {
      id: 'enroll',
      title: 'Optional TXT Career Enrollment',
      description: 'Your legacy empire is preserved. Join TWENTY 8 voluntarily to access shifts and personal savings.',
      ctaLabel: 'Enroll in TXT Career',
      tone: 'gold',
    };
  } else if (career.status === 'RESIGNED') {
    nextBestAction = hasAnyBusiness
      ? {
          id: 'open-empire',
          title: 'Employment Completed · Business Owner',
          description: 'You transitioned from TXT into business ownership. Scale your portfolio inside Business Empire.',
          ctaLabel: 'Open Business Empire',
          tone: 'emerald',
        }
      : {
          id: 'open-empire',
          title: 'Ascended Founder · Ready to Launch',
          description: 'Your previous TXT tenure is archived. Open Business Empire to establish your next operating company.',
          ctaLabel: 'Open Business Empire',
          tone: 'gold',
        };
  } else if (canResignAndBuy) {
    nextBestAction = {
      id: 'resign-and-buy',
      title: 'Ready to Found Your First Restaurant',
      description: 'Personal savings cover the Restaurant reference price and qualified staff are available. Transition now.',
      ctaLabel: 'Acquire First Restaurant',
      tone: 'emerald',
    };
  } else if (canAffordRestaurant && !alreadyOwnsRestaurant && !career.currentShift && !workforceReadyForFirstRestaurant) {
    nextBestAction = {
      id: 'resolve-blocker',
      title: 'Capital Ready · Workforce Needed',
      description: workforceBlockerMessage ?? 'Qualified restaurant staff pool is currently below the 13-employee prerequisite.',
      ctaLabel: 'Inspect Transition Status',
      tone: 'amber',
    };
  } else if (shiftProgress.active && shiftProgress.restBreakActive) {
    nextBestAction = {
      id: 'rest-break',
      title: 'Scheduled Rest Break',
      description: 'Your 30-minute rest break is running automatically. No action is required; the standard shift resumes when it ends.',
      ctaLabel: 'View Active Shift',
      tone: 'gold',
    };
  } else if (shiftProgress.active && !shiftProgress.normalShiftComplete) {
    nextBestAction = {
      id: 'finish-shift',
      title: 'Standard Shift in Progress',
      description: 'Complete 8 working hours. A 30-minute rest break is scheduled automatically after the first 4 hours.',
      ctaLabel: 'View Active Shift',
      tone: 'gold',
    };
  } else if (shiftProgress.active &&
    career.currentShift?.overtimeStartedAtElapsedSeconds !== null &&
    !shiftProgress.overtimeComplete && !shiftProgress.overtimeCancelled) {
    nextBestAction = {
      id: 'finish-overtime',
      title: 'Optional Overtime Running',
      description: 'Complete the optional 1-hour overtime for the full bonus. You may end it early; reward is proportional to time worked.',
      ctaLabel: 'Manage Overtime',
      tone: 'amber',
    };
  } else if (shiftProgress.active && shiftProgress.canClockOut) {
    nextBestAction = {
      id: 'clock-out',
      title: 'Payroll Ready to Settle',
      description: shiftProgress.overtimeCancelled && shiftProgress.overtimeElapsedSeconds > 0
        ? 'Overtime ended early. Clock out to settle the standard salary and proportional overtime reward.'
        : shiftProgress.overtimeCancelled
          ? 'Overtime was declined. Clock out to settle the completed standard workday.'
          : 'Standard workday completed. Clock out to credit Personal Savings, XP, and Performance Points.',
      ctaLabel: 'Clock Out & Settle',
      tone: 'emerald',
    };
  } else if (unclaimedPriorMissions.length > 0) {
    nextBestAction = {
      id: 'claim-missions',
      title: `Claim ${unclaimedPriorMissions.length} Unclaimed Assignment${unclaimedPriorMissions.length > 1 ? 's' : ''}`,
      description: `Complete World Day ${career.lastShiftDay} decisions before starting a new shift so you do not forfeit +${unclaimedPotentialXp} XP.`,
      ctaLabel: 'Jump to Assignments',
      tone: 'amber',
    };
  } else if (clockInEligibility.status === 'CLOCK_IN_ELIGIBLE') {
    nextBestAction = {
      id: 'clock-in',
      title: 'AVAILABLE TO CLOCK IN',
      description: `Window open (${clockInEligibility.windowLabel} · ${clockInEligibility.timeZone}). Clock in now to start today's scheduled 8h shift.`,
      ctaLabel: 'Clock In Now',
      tone: 'gold',
      disabled: false,
    };
  } else if (clockInEligibility.status === 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE') {
    nextBestAction = {
      id: 'clock-in',
      title: 'AUTHORIZED OFF-SCHEDULE SHIFT',
      description: clockInEligibility.reason,
      ctaLabel: 'Clock In (Authorized)',
      tone: 'amber',
      disabled: false,
    };
  } else if (clockInEligibility.status === 'UPCOMING_SHIFT') {
    nextBestAction = {
      id: 'clock-in',
      title: 'UPCOMING TXT SHIFT',
      description: `Next scheduled: ${clockInEligibility.nextShift.workDate} · ${clockInEligibility.nextShift.startTimeLabel} (${clockInEligibility.nextShift.timeZone}). Window opens in ${clockInEligibility.countdownLabel}.`,
      ctaLabel: `Window Opens ${clockInEligibility.countdownLabel}`,
      tone: 'neutral',
      disabled: true,
      secondaryCtaLabel: 'Review Schedule',
      secondaryActionId: 'open-contract',
    };
  } else if (clockInEligibility.status === 'SCHEDULED_SHIFT_CLOSED') {
    nextBestAction = {
      id: 'clock-in',
      title: 'SCHEDULED SHIFT CLOSED',
      description: `Window (${clockInEligibility.windowLabel} · ${clockInEligibility.timeZone}) has closed for ${clockInEligibility.localDate}. Next valid shift: ${clockInEligibility.nextShift.workDate} at ${clockInEligibility.nextShift.startTimeLabel} (${clockInEligibility.nextShift.timeZone}).`,
      ctaLabel: 'Shift Window Closed',
      tone: 'amber',
      disabled: true,
      secondaryCtaLabel: 'Request Schedule Change',
      secondaryActionId: 'open-contract',
    };
  } else if (clockInEligibility.status === 'PUBLIC_HOLIDAY' || clockInEligibility.status === 'NON_WORKING_DAY') {
    nextBestAction = {
      id: 'clock-in',
      title: 'NEXT SHIFT BRIEFING',
      description: `${clockInEligibility.reason} Next valid scheduled shift: ${clockInEligibility.nextShift.workDate} at ${clockInEligibility.nextShift.startTimeLabel} (${clockInEligibility.nextShift.timeZone}).`,
      ctaLabel: clockInEligibility.status === 'PUBLIC_HOLIDAY' ? 'Public Holiday' : 'Rest Day',
      tone: 'neutral',
      disabled: true,
      secondaryCtaLabel: 'View Roster',
      secondaryActionId: 'open-contract',
    };
  } else if (clockInEligibility.status === 'REST_INTERVAL_VIOLATION') {
    nextBestAction = {
      id: 'clock-in',
      title: 'REST INTERVAL REQUIRED',
      description: clockInEligibility.reason,
      ctaLabel: `Rest ${formatCountdown(clockInEligibility.restMinutesRemaining)}`,
      tone: 'amber',
      disabled: true,
    };
  } else if (clockInEligibility.status === 'BEFORE_EFFECTIVE_DATE') {
    nextBestAction = {
      id: 'clock-in',
      title: 'NEXT SHIFT BRIEFING',
      description: clockInEligibility.reason,
      ctaLabel: 'Before Effective Date',
      tone: 'neutral',
      disabled: true,
    };
  } else if (lastCompletedCalendarDay < clock.dayNumber) {
    nextBestAction = {
      id: 'clock-in',
      title: 'NEXT SHIFT BRIEFING',
      description: clockInEligibility.reason,
      ctaLabel: 'Unavailable',
      tone: 'neutral',
      disabled: true,
    };
  } else {
    nextBestAction = {
      id: 'clock-in',
      title: 'Today’s Shift & Missions Complete',
      description: currentPolicyEstimate.estimatedShiftsToRestaurant !== null
        ? `Estimated ${currentPolicyEstimate.estimatedShiftsToRestaurant} ideal shift${currentPolicyEstimate.estimatedShiftsToRestaurant === 1 ? '' : 's'} remaining until Restaurant acquisition.`
        : 'All TXT tasks settled for today. Return on the next scheduled working day for your next shift.',
      ctaLabel: 'Review Career Plan',
      tone: 'neutral',
      disabled: true,
    };
  }

  const rulePackForDisclosure = getRulePackForJurisdiction(career.jurisdictionId);
  const monthlyBaseUsd = DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL[career.level] ?? 2400;
  const monthlyAllowanceUsd = Math.round(monthlyBaseUsd * 0.15);
  const compensationDisclosure: TxtCompensationDisclosure = {
    label: 'Estimated Net Compensation — Subject to Shift Completion & Payroll Approval',
    wholeUsdNotice: 'Canonical ledger unit: USD 1.00 = 1 whole unit. Estimates reflect formula projections, not earned cash or disbursed payroll.',
    restaurantReferencePriceUsd: Math.round(toNumberClamped(restaurantPrice)),
    shiftBaseUsd: Math.round(toNumberClamped(rewardPreview.baseShift) * 100) / 100,
    shiftPunctualityUsd: Math.round(toNumberClamped(rewardPreview.punctuality) * 100) / 100,
    shiftCompletionUsd: Math.round(toNumberClamped(rewardPreview.completion) * 100) / 100,
    shiftOvertimeMaxUsd: Math.round(toNumberClamped(rewardPreview.overtime) * 100) / 100,
    shiftDailyReportUsd: Math.round(toNumberClamped(rewardPreview.dailyReport) * 100) / 100,
    shiftSkillsCheckpointUsd: Math.round(toNumberClamped(rewardPreview.skillsCheckpoint) * 100) / 100,
    shiftGrossMaxExactUsd: Math.round(toNumberClamped(grossMax) * 100) / 100,
    baseOnlyNetUsd: Math.round(toNumberClamped(currentPolicyEstimate.baseOnlyNet) * 100) / 100,
    netMaxUsd: Math.round(toNumberClamped(currentPolicyEstimate.netMax) * 100) / 100,
    earnedPaidNetUsd: Math.round(toNumberClamped(ledgerTotals.netTotal)),
    monthlyHrContractBaseUsd: monthlyBaseUsd,
    monthlyHrContractAllowanceUsd: monthlyAllowanceUsd,
    hasDiscrepancyNote: true,
    discrepancyNote: `Max shift estimate combines all 6 optional components (${formatUsdWhole(grossMax)} max vs ${formatUsdWhole(currentPolicyEstimate.baseOnlyNet)} base-only net). Formal HR rule-pack benchmark (${rulePackForDisclosure.id}) lists ${formatUsdWhole(monthlyBaseUsd)}/mo base + ${formatUsdWhole(monthlyAllowanceUsd)}/mo allowance separately; reconciliation pending owner approval.`,
  };

  return {
    career,
    level,
    progression,
    salaryMultiplier,
    levelMultiplier,
    meritRating,
    shiftSlot,
    jurisdiction,
    shiftProgress,
    attendance: {
      shiftsRecorded,
      onTimeShifts,
      lateShifts,
      overtimeShifts,
      attendanceRatePct,
      overtimeRatePct,
      onTimeStreak,
      isWithinPunctualWindow,
      minutesUntilWindow,
      windowStatusLabel,
    },
    missions: {
      activeDayNumber,
      dailyReport,
      skillsCheckpoint,
      reportClaimed,
      skillsClaimed,
      locked: missionsLocked,
      reportsClaimedCount,
      skillsClaimedCount,
      missionClaimRatePct,
      unclaimedPriorMissions,
      unclaimedPotentialGross,
      unclaimedPotentialXp,
    },
    rewards: {
      ...rewardPreview,
      grossMax,
      incomeTax: currentPolicyEstimate.incomeTax,
      socialContribution: currentPolicyEstimate.socialContribution,
      livingCost: currentPolicyEstimate.livingCost,
      netMax: currentPolicyEstimate.netMax,
      baseOnlyNet: currentPolicyEstimate.baseOnlyNet,
    },
    capital: {
      restaurantPrice,
      personalSavings: effectivePersonalSavings,
      corporateCash: state.cash,
      capitalGap,
      capitalReadinessPct,
      canAffordRestaurant,
      alreadyOwnsRestaurant,
      hasAnyBusiness,
      workforceReadyForFirstRestaurant,
      workforceBlockerMessage,
      canResignAndBuy,
      estimatedShiftsToRestaurant: currentPolicyEstimate.estimatedShiftsToRestaurant,
      estimatedShiftsBaseOnly: currentPolicyEstimate.estimatedShiftsBaseOnly,
    },
    ledger: {
      entryCount: career.payrollHistory.length,
      shiftsPaid,
      grossTotal: ledgerTotals.grossTotal,
      netTotal: ledgerTotals.netTotal,
      incomeTaxTotal: ledgerTotals.incomeTaxTotal,
      socialTotal: ledgerTotals.socialTotal,
      livingTotal: ledgerTotals.livingTotal,
      averageNetPerShift: shiftsPaid > 0 ? div(ledgerTotals.netTotal, fromNumber(shiftsPaid)) : ZERO,
    },
    jurisdictionComparison,
    clockInEligibility,
    compensationDisclosure,
    nextBestAction,
  };
}

function withCareer(state: GameState, career: CareerState): GameState {
  return { ...state, career };
}

function settleNewCareerRewards(
  state: GameState,
  previousCareer: CareerState,
  nextCareer: CareerState
): { ok: boolean; state: GameState; message?: string } {
  let personalFinance = state.personalFinance;
  const previousIds = new Set(previousCareer.payrollHistory.map((entry) => entry.id));
  const payrollHistory = nextCareer.payrollHistory.map((entry) => {
    if (previousIds.has(entry.id) || entry.amount.m <= 0) return entry;
    const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
    if (!receivingAccountCode) throw new Error('The primary receiving bank account is unavailable.');
    const posting = postPersonalCredit(personalFinance, {
      personalAccountCode: receivingAccountCode,
      idempotencyKey: 'txt-payroll:' + entry.id,
      sourceType: 'txt-payroll',
      sourceReference: entry.id,
      amount: entry.amount,
      postedAt: entry.timestamp,
      description: entry.description,
    });
    if (!posting.ok || !posting.transaction) {
      throw new Error(posting.message || 'TWENTY 8 payroll posting failed.');
    }
    personalFinance = posting.state;
    return { ...entry, financialTransactionId: posting.transaction.transactionId };
  });
  const career = {
    ...nextCareer,
    payrollHistory,
    personalSavings: getPersonalFundsBalance(personalFinance),
  };
  return { ok: true, state: { ...state, personalFinance, career } };
}

interface CareerRewardMetadata {
  applyLivingCost?: boolean;
  attendanceStatus?: 'on-time' | 'late';
  overtime?: boolean;
}

function recordCareerReward(
  career: CareerState,
  event: string,
  grossAmount: BigNum,
  dayNumber: number,
  timestamp: number,
  description: string,
  metadata: CareerRewardMetadata = {}
): CareerState {
  const id = 'txt:' + event + ':' + dayNumber;
  if (career.payrollHistory.some((entry) => entry.id === id)) return career;
  const policy = getTxtCareerJurisdictionPolicy(career.jurisdictionId);
  const incomeTaxAmount = mulScalar(grossAmount, policy.incomeTaxRate);
  const socialContributionAmount = mulScalar(grossAmount, policy.socialContributionRate);
  const afterWithholding = subFloorZero(
    subFloorZero(grossAmount, incomeTaxAmount),
    socialContributionAmount
  );
  const requestedLivingCost = metadata.applyLivingCost
    ? fromNumber(policy.dailyLivingCostUsd)
    : ZERO;
  // Living cost is a capped daily deduction: it can never make personal savings negative.
  const livingCostAmount = gte(afterWithholding, requestedLivingCost)
    ? requestedLivingCost
    : afterWithholding;
  const netAmount = subFloorZero(afterWithholding, livingCostAmount);
  const entry: CareerPayrollEntry = {
    id,
    event,
    dayNumber,
    timestamp,
    amount: netAmount,
    grossAmount,
    incomeTaxAmount,
    socialContributionAmount,
    livingCostAmount,
    attendanceStatus: metadata.attendanceStatus,
    overtime: metadata.overtime ?? false,
    description,
  };
  return {
    ...career,
    lifetimeCareerEarnings: add(career.lifetimeCareerEarnings, grossAmount),
    payrollHistory: [...career.payrollHistory, entry].slice(-TXT_CAREER_POLICY.maximumPayrollHistory),
  };
}

function rewardAmount(career: CareerState, share: number): BigNum {
  return mulScalar(
    getTxtRestaurantReferencePrice(),
    share * getTxtEffectiveSalaryMultiplier(career)
  );
}

const LEAVE_METADATA: Record<string, { label: string; paidLabel: string; note: string }> = {
  annual: { label: 'Annual Leave', paidLabel: 'Paid', note: 'Baseline entitlement after 12 months in rule pack (check accrual notice).' },
  sick: { label: 'Sick Leave', paidLabel: 'Paid', note: 'Medical absence supported by company attendance logging.' },
  emergency: { label: 'Emergency Leave', paidLabel: 'Paid', note: 'Urgent unforeseen family or personal emergencies.' },
  personal: { label: 'Personal Leave', paidLabel: 'Policy-governed', note: 'Discretionary personal day subject to Operations approval.' },
  maternity: { label: 'Maternity Leave', paidLabel: 'Statutory / Policy', note: 'Configured at 90 days in default workforce policy.' },
  paternity: { label: 'Paternity Leave', paidLabel: 'Statutory / Policy', note: 'Configured at 5 days in default workforce policy.' },
  bereavement: { label: 'Bereavement Leave', paidLabel: 'Paid', note: 'Configured at 3 days for immediate family loss.' },
  unpaid: { label: 'Unpaid Leave', paidLabel: 'Unpaid', note: 'Authorized absence without wage accrual (30-day cap).' },
  long_rest: { label: 'Long Rest (5-Year)', paidLabel: 'Policy-governed', note: '30 days after 5 years (offsets current-year annual leave where active).' },
};

/**
 * Builds the authoritative, read-only Official Employment Offer summary directly from
 * live domain configuration (TXT_CAREER_POLICY, TXT_CAREER_LEVELS, TXT_SHIFT_SLOTS,
 * and workforcePolicy/policyRulePacks). Explicitly surfaces unconfigured parameters and
 * rule discrepancies instead of fabricating values.
 */
export function buildTxtEmploymentOfferSummary(state: GameState): TxtEmploymentOfferSummary {
  const career = normalizeCareerState(state.career, state.createdAt);
  const levelMeta = getTxtCareerLevel(career.level);
  const nextLevelMeta = TXT_CAREER_LEVELS[career.level] ?? null;
  const slot = getTxtShiftSlotPolicy(career.preferredShiftSlot);
  const jurisdictionId = (career.jurisdictionId && career.jurisdictionId in TXT_CAREER_JURISDICTIONS
    ? career.jurisdictionId
    : 'GLOBAL-REF') as TxtCareerJurisdictionId;
  const jurisdictionPolicy = getTxtCareerJurisdictionPolicy(jurisdictionId);
  const rulePack = getRulePackForJurisdiction(jurisdictionId);
  const policyState = normalizeWorkforcePolicyState(
    state.workforcePolicy,
    state.createdAt,
    jurisdictionId,
    career.status
  );

  const restaurantRefBN = getTxtRestaurantReferencePrice();
  const restaurantReferencePriceUsd = Math.floor(Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, toNumberClamped(restaurantRefBN))));
  const toWholeUsd = (share: number) =>
    Math.floor(Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, toNumberClamped(mulScalar(restaurantRefBN, share)))));

  const shiftBaseUsd = toWholeUsd(TXT_CAREER_POLICY.baseShiftSalaryShare);
  const shiftPunctualityUsd = toWholeUsd(TXT_CAREER_POLICY.punctualityBonusShare);
  const shiftCompletionUsd = toWholeUsd(TXT_CAREER_POLICY.shiftCompletionBonusShare);
  const shiftOvertimeMaxUsd = toWholeUsd(TXT_CAREER_POLICY.overtimeBonusShare);
  const shiftDailyReportUsd = toWholeUsd(TXT_CAREER_POLICY.dailyReportRewardShare);
  const shiftSkillsCheckpointUsd = toWholeUsd(TXT_CAREER_POLICY.skillsCheckpointRewardShare);
  const shiftGrossMaxUsd =
    shiftBaseUsd +
    shiftPunctualityUsd +
    shiftCompletionUsd +
    shiftOvertimeMaxUsd +
    shiftDailyReportUsd +
    shiftSkillsCheckpointUsd;

  const monthlyBaseSalaryUsd =
    policyState.activeContract?.baseSalaryMonthlyUsd ??
    DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL[career.level] ??
    2400;
  const monthlyFixedAllowanceUsd =
    policyState.activeContract?.fixedAllowanceMonthlyUsd ??
    Math.round(monthlyBaseSalaryUsd * 0.15);
  const monthlyTotalFixedUsd = monthlyBaseSalaryUsd + monthlyFixedAllowanceUsd;
  const baseSharePct =
    monthlyTotalFixedUsd > 0 ? Math.round((monthlyBaseSalaryUsd / monthlyTotalFixedUsd) * 1000) / 10 : 100;

  const standardWorkHours = TXT_CAREER_POLICY.standardWorkSeconds / 3600;
  const breakMinutes = TXT_CAREER_POLICY.breakDurationSeconds / 60;
  const breakAfterHours = TXT_CAREER_POLICY.breakAfterWorkSeconds / 3600;
  const totalShiftHours = TXT_CAREER_POLICY.shiftDurationSeconds / 3600;
  const scheduledStartLabel = slot.id === 'flexible' ? 'Flexible' : slot.scheduledLabel;
  const scheduledEndLabel =
    slot.id === 'flexible'
      ? 'Flexible (8h 30m shift duration)'
      : formatMinutesHHMM(slot.scheduledMinute + totalShiftHours * 60);

  const leaveBalances =
    policyState.leaveBalances.length > 0
      ? policyState.leaveBalances
      : buildDefaultLeaveBalances(rulePack.id);
  const leaveItems: TxtEmploymentOfferLeaveItem[] = leaveBalances.map((bal) => {
    const meta = LEAVE_METADATA[bal.leaveType] ?? {
      label: bal.leaveType.replace(/_/g, ' '),
      paidLabel: 'Policy-governed',
      note: 'Governed by workforce policy.',
    };
    return {
      leaveType: bal.leaveType,
      label: meta.label,
      entitledDays: bal.accruedDays,
      paidLabel: meta.paidLabel,
      note: meta.note,
    };
  });

  const liveOvertimeHours = TXT_CAREER_POLICY.overtimeDurationSeconds / 3600;
  const offerRef = career.offerReferenceNumber ?? deriveTxtOfferReferenceNumber(career.offerIssuedAt ?? state.createdAt, career.level);
  const appointmentState: TxtAppointmentState =
    career.appointmentState ?? mapCareerStatusToAppointmentState(career.status);

  const configurationNotices: string[] = [
    'Scheduled Payment Date is not configured in the current rule pack (pending HR ratification).',
    'Grace Period is not separately configured; clock-in window treats arrivals before the end of the window as on-time.',
    'Assigned weekdays (e.g., Mon–Fri) are not pinned in config; rule pack supports 5-day (8h/day, 2 rest days) or 6-day (7h/day, 1 rest day) models capped at 40h/week.',
    `Overtime daily cap differs between systems: live shift engine caps optional overtime at ${liveOvertimeHours} hour/shift, whereas the formal HR rule pack (${rulePack.id}) allows up to ${rulePack.overtime.maxDailyHours} hours/day (${rulePack.overtime.maxWeeklyHours}h/week).`,
    'Leave accrual cadence (monthly vs. upfront), carry-over, and expiration rules are not configured in the current rule pack.',
  ];

  const workLocation =
    policyState.activeContract?.workLocation ??
    (jurisdictionId === 'ID-JKT' ? 'Jakarta' : jurisdictionId === 'US' ? 'New York' : 'Global Hub');
  const reportingManagerName =
    career.reportingManagerName ??
    policyState.activeContract?.reportingManagerName ??
    'Operations Shift Lead';

  const employmentStatusLabel =
    appointmentState === 'ACTIVE_EMPLOYEE'
      ? 'ACTIVE EMPLOYEE'
      : appointmentState === 'ACCEPTANCE_PROCESSING'
        ? 'ACCEPTANCE PROCESSING'
        : appointmentState === 'CANCELLED'
          ? 'CANCELLED'
          : appointmentState === 'FAILED'
            ? 'FAILED'
            : appointmentState === 'OFFER_DRAFT'
              ? 'OFFER DRAFT'
              : 'OFFER PENDING ACCEPTANCE';

  return {
    companyName: TXT_COMPANY.name,
    companyAbbreviation: TXT_COMPANY.abbreviation,
    companyDescriptor: TXT_COMPANY.descriptor,
    companyDepartment: TXT_COMPANY.department,
    appointmentState,
    employmentStatusLabel,
    positionTitle: levelMeta.title,
    gradeLabel: `Level ${levelMeta.level}`,
    level: levelMeta.level,
    department: levelMeta.department,
    employmentType: policyState.activeContract?.contractType === 'PKWT'
      ? 'Fixed-Term (PKWT)'
      : 'Permanent Full-Time (PKWTT)',
    offerReferenceNumber: offerRef,
    offerIssuedAt: career.offerIssuedAt ?? state.createdAt,
    effectiveDate: career.effectiveDate ?? null,
    employeeId: career.employeeId ?? null,
    reportingManagerName,
    workLocation,
    jurisdictionId,
    jurisdictionLabel: jurisdictionPolicy.label,
    compensation: {
      wholeUsdNotice: 'USD 1.00 = 1 whole ledger unit (no fractional ledger units).',
      restaurantReferencePriceUsd,
      shiftBaseUsd,
      shiftPunctualityUsd,
      shiftCompletionUsd,
      shiftOvertimeMaxUsd,
      shiftDailyReportUsd,
      shiftSkillsCheckpointUsd,
      shiftGrossMaxUsd,
      monthlyBaseSalaryUsd,
      monthlyFixedAllowanceUsd,
      monthlyTotalFixedUsd,
      baseSharePct,
      minBaseSharePct: rulePack.wages.minBaseShareOfBasePlusFixedPct,
      salaryBasis: 'Dual-track: Live Accelerated Shift Pay (% of Restaurant reference price) + Formal Monthly Contract Benchmark',
      payrollCycle: `Per-shift settlement (live career floor) · ${rulePack.wages.defaultPayrollFrequency} (formal contract rule pack)`,
      scheduledPaymentDate: null,
      overtimeCompensation: `Live shift: +${(TXT_CAREER_POLICY.overtimeBonusShare * 100).toFixed(2)}% of reference price (proportional). Formal HR pack: ${rulePack.overtime.firstHourMultiplier}x first hr / ${rulePack.overtime.subsequentHourMultiplier}x subsequent (hourly divisor ${rulePack.overtime.hourlyDivisor}).`,
      applicableIncentives: 'Punctuality (+0.75%), Shift Completion (+1.25%), Daily Report (+0.65%), Skills Checkpoint (+0.50%), Merit Tier Bonus (0% to +10% based on avg Performance Points).',
      applicableDeductions:
        jurisdictionPolicy.modeled
          ? `Illustrative game model (${jurisdictionId}): ${(jurisdictionPolicy.incomeTaxRate * 100).toFixed(1)}% income tax, ${(jurisdictionPolicy.socialContributionRate * 100).toFixed(1)}% social contribution, USD ${jurisdictionPolicy.dailyLivingCostUsd}/shift daily living cost (capped).`
          : 'GLOBAL-REF preset: 0% withholding, USD 0 living cost deduction.',
      paymentDestination: 'Player Personal Savings Account (strictly separated from TWENTY 8 Corporate Treasury & Company Revenue).',
    },
    schedule: {
      slotId: slot.id as TxtShiftSlotKey,
      slotLabel: slot.label,
      assignedWorkingDays: `5-day (${rulePack.workingHours.fiveDayDailyHours}h/day, ${rulePack.workingHours.fiveDayWeeklyRestDays} rest days) or 6-day (${rulePack.workingHours.sixDayDailyHours}h/day, ${rulePack.workingHours.sixDayWeeklyRestDays} rest day) — max ${rulePack.workingHours.maxWeeklyHours}h/week`,
      scheduledStartLabel,
      scheduledEndLabel,
      clockInWindowLabel: slot.windowLabel,
      clockOutRuleLabel: 'Clock-out enabled after 8h work + 30m mandatory rest break (plus optional overtime if active).',
      gracePeriod: null,
      lateArrivalThresholdLabel: slot.id === 'flexible'
        ? 'No late threshold under Flexible schedule'
        : `At or after ${formatMinutesHHMM(slot.endMinute)}`,
      standardWorkHours,
      breakMinutes,
      breakAfterHours,
      breakIncludedInWorkHours: false,
      totalShiftHours,
      maxWeeklyHours: rulePack.workingHours.maxWeeklyHours,
      nightShiftWindowLabel: `${String(rulePack.workingHours.nightShiftWindowStartHour).padStart(2, '0')}:00–${String(rulePack.workingHours.nightShiftWindowEndHour).padStart(2, '0')}:00`,
    },
    overtime: {
      liveMaxHoursPerShift: liveOvertimeHours,
      rulePackMaxDailyHours: rulePack.overtime.maxDailyHours,
      rulePackMaxWeeklyHours: rulePack.overtime.maxWeeklyHours,
      firstHourMultiplier: rulePack.overtime.firstHourMultiplier,
      subsequentHourMultiplier: rulePack.overtime.subsequentHourMultiplier,
      hourlyDivisor: rulePack.overtime.hourlyDivisor,
      requiresWrittenOrder: rulePack.overtime.requiresWrittenOrder,
      requiresEmployeeConsent: rulePack.overtime.requiresEmployeeConsent,
      discrepancyNotice: `Live shift floor limits optional overtime to ${liveOvertimeHours}h per shift; formal HR rule pack permits up to ${rulePack.overtime.maxDailyHours}h/day (${rulePack.overtime.maxWeeklyHours}h/week).`,
    },
    leave: {
      items: leaveItems,
      allowNegativeBalance: rulePack.leave.allowNegativeBalance,
      deductionRule: 'Deducted upon manager approval only. Negative balances are strictly blocked.',
      accrualSchedule: null,
      carryOverExpiryRule: null,
    },
    performance: {
      nextLevelTitle: nextLevelMeta ? nextLevelMeta.title : null,
      nextLevelRequiredShifts: nextLevelMeta ? nextLevelMeta.requiredCompletedShifts : null,
      xpPerShift: TXT_CAREER_POLICY.experiencePointsPerShift,
      formalReviewPassScore: 70,
      meritTiers: TXT_PERFORMANCE_TIERS.map((tier) => ({
        label: tier.label,
        minAvgPoints: tier.minAvgPoints,
        bonusPct: Math.round(tier.meritBonusRate * 100),
      })),
    },
    configurationNotices,
  };
}

export type EmploymentOnboardingGateStatus =
  | 'LOCKED_PENDING_ACCEPTANCE'
  | 'UNLOCKED_ACTIVE'
  | 'UNLOCKED_RESIGNED'
  | 'UNLOCKED_LEGACY_EXEMPT';

export type EntryScreenMode = 'title' | 'employment_gate' | 'playing';

export interface EmploymentOnboardingGateResult {
  locked: boolean;
  status: EmploymentOnboardingGateStatus;
  canEnterPrimaryGameplay: boolean;
  /**
   * Always false in the current development phase: employment acceptance is mandatory.
   * Reserved as an architectural extension point for future verified inter-company
   * recruitment into player-founded enterprises (not a bare onboarding bypass).
   */
  canSkip: false;
  reason: string;
  offerReferenceNumber: string | null;
  appointmentState: NonNullable<CareerState['appointmentState']>;
}

/**
 * Single authoritative evaluator for the Mandatory Employment Onboarding Gate.
 * Reuses the canonical TWENTY 8 career lifecycle state — never a parallel onboarding flag.
 * Pre-TXT saves explicitly migrated as LEGACY_EXEMPT remain unlocked for backward compatibility.
 */
export function evaluateEmploymentOnboardingGate(
  state: Pick<GameState, 'career' | 'createdAt'>
): EmploymentOnboardingGateResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const offerReferenceNumber = career.offerReferenceNumber ?? null;
  if (career.status === 'LEGACY_EXEMPT') {
    return {
      locked: false,
      status: 'UNLOCKED_LEGACY_EXEMPT',
      canEnterPrimaryGameplay: true,
      canSkip: false,
      reason: 'Legacy save exempt from mandatory initial employment offer.',
      offerReferenceNumber,
      appointmentState: career.appointmentState ?? 'ACTIVE_EMPLOYEE',
    };
  }

  if (career.status === 'RESIGNED') {
    return {
      locked: false,
      status: 'UNLOCKED_RESIGNED',
      canEnterPrimaryGameplay: true,
      canSkip: false,
      reason: 'Initial employment journey completed; former employee unlocked.',
      offerReferenceNumber,
      appointmentState: career.appointmentState ?? 'ACTIVE_EMPLOYEE',
    };
  }

  const appointmentState =
    career.appointmentState ??
    (career.status === 'OFFER_PENDING'
      ? 'OFFER_PENDING_ACCEPTANCE'
      : 'ACTIVE_EMPLOYEE');

  if (
    career.status === 'OFFER_PENDING' ||
    appointmentState === 'OFFER_PENDING_ACCEPTANCE' ||
    appointmentState === 'ACCEPTANCE_PROCESSING'
  ) {
    return {
      locked: true,
      status: 'LOCKED_PENDING_ACCEPTANCE',
      canEnterPrimaryGameplay: false,
      canSkip: false,
      reason:
        'You must review and accept your official TWENTY 8 (TXT) Letter of Appointment before entering the game world.',
      offerReferenceNumber,
      appointmentState,
    };
  }

  return {
    locked: false,
    status: 'UNLOCKED_ACTIVE',
    canEnterPrimaryGameplay: true,
    canSkip: false,
    reason: 'Employment offer accepted and active.',
    offerReferenceNumber,
    appointmentState,
  };
}

export function isEmploymentOnboardingGateLocked(
  state: Pick<GameState, 'career' | 'createdAt'>
): boolean {
  return evaluateEmploymentOnboardingGate(state).locked;
}

export function assertEmploymentOnboardingUnlocked(
  state: Pick<GameState, 'career' | 'createdAt'>,
  actionLabel = 'this action'
): { ok: true } | { ok: false; message: string; status: EmploymentOnboardingGateStatus } {
  const gate = evaluateEmploymentOnboardingGate(state);
  if (!gate.locked) return { ok: true };
  return {
    ok: false,
    status: gate.status,
    message: `Complete your TWENTY 8 employment offer acceptance before accessing ${actionLabel}.`,
  };
}

/**
 * Pure boot-screen mode resolver enforcing the Mandatory Employment Onboarding Gate
 * across app reopen, refresh, device restart, offline launch, and autostart URLs.
 */
export function resolveEntryScreenMode(params: {
  isWriter: boolean;
  hasSavedState: boolean;
  state: Pick<GameState, 'career' | 'createdAt'>;
  hasAutostart: boolean;
  forceWelcomeScreen: boolean;
}): EntryScreenMode {
  if (!params.isWriter) return 'title';
  if (isEmploymentOnboardingGateLocked(params.state)) {
    if (params.hasSavedState || params.hasAutostart) {
      return 'employment_gate';
    }
    return 'title';
  }
  if (params.hasAutostart && !params.forceWelcomeScreen) {
    return 'playing';
  }
  return 'title';
}

export function acceptTxtEmployment(
  state: GameState,
  options?: TxtAcceptEmploymentOptions
): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);

  // Idempotent guard: already accepted -> preserve original identity & emit zero duplicate effects
  if (career.status === 'ACTIVE' || career.appointmentState === 'ACTIVE_EMPLOYEE') {
    return {
      state,
      ok: false,
      duplicate: true,
      message: 'Appointment already accepted. Existing active employee record preserved.',
      appointmentState: 'ACTIVE_EMPLOYEE',
      employeeId: career.employeeId ?? null,
      offerReferenceNumber: career.offerReferenceNumber ?? null,
      effectiveDate: career.effectiveDate ?? career.joinedAt ?? null,
    };
  }

  if (career.status !== 'OFFER_PENDING' || career.appointmentState === 'CANCELLED') {
    return {
      state,
      ok: false,
      message: 'The TWENTY 8 employment offer is no longer pending acceptance.',
      appointmentState: career.appointmentState ?? 'FAILED',
      offerReferenceNumber: career.offerReferenceNumber ?? null,
    };
  }

  const authoritativeOfferRef =
    career.offerReferenceNumber ??
    deriveTxtOfferReferenceNumber(career.offerIssuedAt ?? state.createdAt, career.level);

  if (options?.expectedOfferRef && options.expectedOfferRef.trim() !== authoritativeOfferRef) {
    return {
      state,
      ok: false,
      message: 'Offer reference mismatch. Please review the latest official offer before accepting.',
      appointmentState: 'OFFER_PENDING_ACCEPTANCE',
      offerReferenceNumber: authoritativeOfferRef,
    };
  }

  if (options?.termsAccepted === false) {
    return {
      state,
      ok: false,
      message: 'Please review and confirm the Acceptance Declaration before accepting this appointment.',
      appointmentState: 'OFFER_PENDING_ACCEPTANCE',
      offerReferenceNumber: authoritativeOfferRef,
    };
  }

  // Deterministic atomic transition: OFFER_PENDING_ACCEPTANCE -> ACCEPTANCE_PROCESSING -> ACTIVE_EMPLOYEE
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  const joinedAt = safeTimestamp(state);
  const employeeId = deriveTxtEmployeeId(joinedAt, authoritativeOfferRef);
  const reportingManagerName = career.reportingManagerName ?? 'Operations Shift Lead';
  const recipientName = resolveTxtPlayerDisplayName(state.playerProfile);
  const offerVersion = career.offerVersion ?? DEFAULT_TXT_OFFER_VERSION;
  const jurisdictionId = getRulePackForJurisdiction(career.jurisdictionId).id;
  const calendarId = resolveTxtCalendarId(jurisdictionId);

  let corporateCalendar = normalizeCorporateCalendarState(state.corporateCalendar, nowUtc);
  const calendarConfig = BusinessCalendarService.resolveCalendarConfig(
    calendarId,
    corporateCalendar.configs
  );
  const timeSnap = CorporateTimeAuthority.getCorporateTimeSnapshot(clockProvider, calendarConfig);
  const holidayOptions = { packs: corporateCalendar.holidayPacks };
  const isAcceptanceDayWorking = BusinessCalendarService.isWorkingDay(
    timeSnap.localCorporate.date,
    calendarConfig.calendarId,
    { configs: corporateCalendar.configs, holidayOptions }
  );
  const acceptanceHolidays = HolidayCalendarService.getPublicHolidaysForDate(
    timeSnap.localCorporate.date,
    calendarConfig.holidayRegion,
    holidayOptions
  );
  const acceptanceHolidayInfo = {
    isHoliday: acceptanceHolidays.length > 0,
    name: acceptanceHolidays[0]?.name ?? null,
  };

  // Separate effective date (agreed/acceptance date) from onboarding & first shift (next eligible working day).
  const employmentEffectiveDateIso = timeSnap.localCorporate.date;
  const onboardingDateIso = isAcceptanceDayWorking
    ? timeSnap.localCorporate.date
    : BusinessCalendarService.getNextWorkingDay(timeSnap.localCorporate.date, calendarConfig.calendarId, {
        configs: corporateCalendar.configs,
        holidayOptions,
      });
  const onboardingScheduledUtc = TimezoneResolver.localTimeToUtcInstant({
    date: onboardingDateIso,
    hour: 9,
    minute: 0,
    timeZone: timeSnap.localCorporate.timeZone,
  });

  const shiftTemplate = ShiftCalendarService.getShiftTemplateFromSlot(
    (career.preferredShiftSlot ?? 'morning') as TxtShiftSlotKey
  );
  const nextShift = ShiftCalendarService.getNextShiftOccurrence(
    nowUtc,
    calendarConfig.calendarId,
    shiftTemplate,
    {
      configs: corporateCalendar.configs,
      holidayOptions,
    }
  );
  const shiftStartLabel = `${String(nextShift.scheduledStartLocal.hour).padStart(2, '0')}:${String(nextShift.scheduledStartLocal.minute).padStart(2, '0')}`;
  const shiftEndLocal = TimezoneResolver.utcInstantToLocalTime(nextShift.scheduledEndUtc, nextShift.timeZone);
  const shiftEndLabel = `${String(shiftEndLocal.hour).padStart(2, '0')}:${String(shiftEndLocal.minute).padStart(2, '0')}`;
  const shiftSlotPolicy = getTxtShiftSlotPolicy(career.preferredShiftSlot ?? 'morning');

  const priorTs = career.lifecycleTimestamps ?? createEmptyLifecycleTimestamps({
    offerCreatedAt: career.offerIssuedAt ?? state.createdAt,
  });
  const nextCareer: CareerState = {
    ...career,
    status: 'ACTIVE',
    appointmentState: 'ACTIVE_EMPLOYEE',
    employeeId,
    offerReferenceNumber: authoritativeOfferRef,
    offerVersion,
    offerIssuedAt: career.offerIssuedAt ?? state.createdAt,
    effectiveDate: joinedAt,
    termsAcceptedAt: joinedAt,
    reportingManagerName,
    joinedAt,
    positionId: TXT_CAREER_LEVELS[0].id,
    level: 1,
    departmentId: 'operations',
    preferredShiftSlot: career.preferredShiftSlot ?? 'morning',
    employmentEffectiveDateIso,
    onboardingDateIso,
    firstShiftDateIso: nextShift.workDate,
    lifecycleTimestamps: createEmptyLifecycleTimestamps({
      ...priorTs,
      offerCreatedAt: priorTs.offerCreatedAt ?? career.offerIssuedAt ?? state.createdAt,
      offerAcceptedAt: nowUtc,
      employmentEffectiveAt: joinedAt,
      onboardingScheduledAt: onboardingScheduledUtc,
      firstShiftScheduledAt: nextShift.scheduledStartUtc,
    }),
  };

  const policy = normalizeWorkforcePolicyState(
    state.workforcePolicy,
    joinedAt,
    jurisdictionId,
    'ACTIVE'
  );
  const initializedLeaveBalances =
    policy.leaveBalances.length > 0
      ? policy.leaveBalances
      : buildDefaultLeaveBalances(jurisdictionId);

  const activatedPolicy = enqueuePolicyOutboxCommand(
    {
      ...policy,
      lifecycleState: 'ACTIVE' as const,
      leaveBalances: initializedLeaveBalances,
      activeContract: policy.activeContract
        ? {
            ...policy.activeContract,
            offerAcceptedAt: policy.activeContract.offerAcceptedAt ?? joinedAt,
            activatedAt: joinedAt,
            effectiveFrom: Math.min(policy.activeContract.effectiveFrom, joinedAt),
            reportingManagerName,
            checklistVerified: {
              ...policy.activeContract.checklistVerified,
              employerIdentified: true,
              contractTermsRead: true,
              compensationDisclosed: true,
              conflictPolicyAccepted: true,
              noticePolicyAccepted: true,
            },
          }
        : null,
      lastUpdatedAt: joinedAt,
    },
    {
      idempotencyKey: `txt-offer-accept:${authoritativeOfferRef}`,
      commandType: 'WORKFORCE_OFFER_ACCEPTED',
      payloadSummary: `Accepted ${authoritativeOfferRef} -> ${employeeId} (Junior Employee Lv.1, Operations)`,
      createdAt: joinedAt,
    }
  );

  // Schedule onboarding & first shift on the assigned corporate calendar (never on non-working days/holidays)
  const holidayNote = !isAcceptanceDayWorking
    ? `Offer accepted on ${acceptanceHolidayInfo.isHoliday ? `public holiday (${acceptanceHolidayInfo.name})` : 'non-working day'} ${employmentEffectiveDateIso}; onboarding scheduled on the next eligible corporate working day (${onboardingDateIso}).`
    : undefined;

  const onboardingEvt = CorporateEventScheduler.scheduleCorporateEvent(corporateCalendar, {
    idempotencyKey: `onboarding:${authoritativeOfferRef}`,
    eventKey: `txt:employment:${employeeId}:onboarding:onboarding-${authoritativeOfferRef}`,
    type: 'EMPLOYMENT_ONBOARDING',
    calendarId: calendarConfig.calendarId,
    contactId: 'txt-hr',
    senderName: 'Human Resources — TWENTY 8',
    senderRole: 'People & Talent Office',
    senderOrg: 'TWENTY 8 (TXT)',
    recipientName,
    category: 'Human Resources',
    entityRef: employeeId,
    actionType: 'OPEN_CAREER_CONTRACT',
    dispatchEvenIfFuture: true,
    title: 'Employee Onboarding Scheduled — TWENTY 8',
    summary: [
      `Dear ${recipientName}, your onboarding orientation is scheduled for ${onboardingDateIso} at 09:00–10:30 (${timeSnap.localCorporate.timeZone}).`,
      `Employee ID: ${employeeId}. Effective Date: ${employmentEffectiveDateIso}.`,
      ...(holidayNote ? [holidayNote] : []),
    ].join(' '),
    effectiveDate: onboardingDateIso,
    scheduledAtUtc: onboardingScheduledUtc,
    timeZone: timeSnap.localCorporate.timeZone,
    attachments: [
      {
        id: `att-onb-${employeeId}`,
        documentId: `ONB-${employeeId}`,
        documentType: 'ONBOARDING_SCHEDULE',
        title: 'Onboarding Session Schedule',
        version: 'v1.0',
        issuedAtUtc: nowUtc,
        immutable: true,
        referenceNumber: `ONB-${employeeId}`,
        summarySnapshot: `${onboardingDateIso} · 09:00–10:30 (${timeSnap.localCorporate.timeZone}). Effective date remains ${employmentEffectiveDateIso}.`,
      },
    ],
    metadata: { employeeId, offerReferenceNumber: authoritativeOfferRef, onboardingDateIso },
  });
  corporateCalendar = onboardingEvt.state;

  const firstShiftId = `${shiftTemplate.shiftId}-${nextShift.workDate}`;
  const firstShiftEvt = CorporateEventScheduler.scheduleCorporateEvent(corporateCalendar, {
    idempotencyKey: `first-shift:${employeeId}:${nextShift.workDate}`,
    eventKey: `txt:employment:${employeeId}:first-shift:${firstShiftId}`,
    type: 'UPCOMING_FIRST_SHIFT',
    calendarId: calendarConfig.calendarId,
    contactId: 'txt-ops',
    senderName: 'Operations — TWENTY 8',
    senderRole: 'Workforce Scheduling & Floor Control',
    senderOrg: 'TWENTY 8 (TXT)',
    recipientName,
    category: 'Operations',
    entityRef: firstShiftId,
    actionType: 'OPEN_CAREER_FLOOR',
    dispatchEvenIfFuture: true,
    title: 'First Shift Assignment — Operations',
    summary: `Dear ${recipientName}, your first scheduled ${shiftTemplate.label} is assigned for ${nextShift.workDate}. Clock-in window: ${shiftSlotPolicy.windowLabel} (scheduled start ${shiftStartLabel}, end ${shiftEndLabel}, ${nextShift.timeZone}). Supervisor: ${reportingManagerName}.`,
    effectiveDate: nextShift.workDate,
    scheduledAtUtc: nextShift.scheduledStartUtc,
    timeZone: nextShift.timeZone,
    attachments: [
      {
        id: `att-fs-${firstShiftId}`,
        documentId: firstShiftId,
        documentType: 'FIRST_SHIFT_NOTICE',
        title: 'First Shift Roster Notice',
        version: 'v1.0',
        issuedAtUtc: nowUtc,
        immutable: true,
        referenceNumber: firstShiftId,
        summarySnapshot: `${nextShift.workDate} · Window ${shiftSlotPolicy.windowLabel} · Ends ${shiftEndLabel} (${nextShift.timeZone}).`,
      },
    ],
    metadata: { employeeId, shiftId: shiftTemplate.shiftId, workDate: nextShift.workDate },
  });
  corporateCalendar = firstShiftEvt.state;

  // Dispatch idempotent HR Operations OFFER_ACCEPTED confirmation email
  const offerAcceptedDispatch = dispatchCorporateLifecycleEmail(
    state.executiveInbox,
    buildOfferAcceptedEmail({
      employmentId: employeeId,
      employeeId,
      offerReferenceNumber: authoritativeOfferRef,
      offerVersion,
      recipientName,
      positionTitle: TXT_CAREER_LEVELS[0].title,
      level: 1,
      departmentName: 'Operations',
      effectiveDateIso: employmentEffectiveDateIso,
      acceptedAtUtc: nowUtc,
    }),
    nowUtc
  );

  // Dispatch calendar-linked ONBOARDING_SCHEDULED and FIRST_SHIFT_SCHEDULED emails
  const dispatched = CorporateEventScheduler.dispatchCorporateCalendarNotificationsToInbox(
    corporateCalendar,
    offerAcceptedDispatch.inbox,
    nowUtc
  );

  // Strict accounting separation: acceptance produces ZERO immediate salary payout and never touches cash/revenue.
  return {
    state: {
      ...withCareer(state, nextCareer),
      workforcePolicy: activatedPolicy,
      corporateCalendar: dispatched.calendarState,
      executiveInbox: dispatched.inboxState,
    },
    ok: true,
    message: `Appointment accepted. Employee ID ${employeeId} assigned. Onboarding scheduled for ${onboardingDateIso}.`,
    appointmentState: 'ACTIVE_EMPLOYEE',
    employeeId,
    offerReferenceNumber: authoritativeOfferRef,
    effectiveDate: joinedAt,
  };
}

/**
 * Resolves the player's next authoritative shift occurrence using the Corporate Calendar Engine.
 * Single source of truth consumed by Career Management and Attendance.
 */
export function resolveTxtNextShiftSchedule(state: GameState) {
  const career = normalizeCareerState(state.career, state.createdAt);
  const calendarId = resolveTxtCalendarId(career.jurisdictionId);
  const calendarState = normalizeCorporateCalendarState(state.corporateCalendar, state.createdAt);
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const shiftTemplate = ShiftCalendarService.getShiftTemplateFromSlot(
    (career.preferredShiftSlot ?? 'morning') as TxtShiftSlotKey
  );
  return ShiftCalendarService.getNextShiftOccurrence(
    clockProvider.getUtcInstantMs(),
    calendarId,
    shiftTemplate,
    {
      configs: calendarState.configs,
      holidayOptions: { packs: calendarState.holidayPacks },
    }
  );
}

/**
 * Single authoritative resolver for clock-in eligibility used by BOTH UI and domain actions.
 * Enforces: active employment, effective date, active/duplicate shift protection, overlap check,
 * approved off-schedule assignments, corporate working day & holiday calendar, minimum rest interval,
 * and exact contracted clock-in window boundaries in the assigned corporate IANA timezone.
 */
export function resolveClockInEligibility(state: GameState): TxtClockInEligibilityResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const snapshot = getWorldTimeSnapshot(state.worldTime);
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  const calendarState = normalizeCorporateCalendarState(state.corporateCalendar, state.createdAt);
  const calendarId = resolveTxtCalendarId(career.jurisdictionId);
  const calendarConfig = BusinessCalendarService.resolveCalendarConfig(calendarId, calendarState.configs);
  const timeSnap = CorporateTimeAuthority.getCorporateTimeSnapshot(clockProvider, calendarConfig);
  const holidayOptions = { packs: calendarState.holidayPacks };
  const localDate = timeSnap.localCorporate.date;
  const localMinute = timeSnap.localCorporate.hour * 60 + timeSnap.localCorporate.minute;
  const localTimeLabel = `${String(timeSnap.localCorporate.hour).padStart(2, '0')}:${String(timeSnap.localCorporate.minute).padStart(2, '0')}`;
  const slot = getTxtShiftSlotPolicy(career.preferredShiftSlot);
  const shiftTemplate = ShiftCalendarService.getShiftTemplateFromSlot(slot.id as TxtShiftSlotKey);
  const dateHolidays = HolidayCalendarService.getPublicHolidaysForDate(
    localDate,
    calendarConfig.holidayRegion,
    holidayOptions
  );
  const holidayInfo = {
    isHoliday: dateHolidays.length > 0,
    name: dateHolidays[0]?.name ?? null,
  };
  const isWorkingDay = BusinessCalendarService.isWorkingDay(localDate, calendarConfig.calendarId, {
    configs: calendarState.configs,
    holidayOptions,
  });

  // Ensure nextShift never points to the current instant when window is closed or day is ineligible
  const nextShiftSearchBase =
    !isWorkingDay || (slot.id !== 'flexible' && localMinute >= slot.endMinute)
      ? TimezoneResolver.localTimeToUtcInstant({
          date: BusinessCalendarService.getNextWorkingDay(localDate, calendarConfig.calendarId, {
            configs: calendarState.configs,
            holidayOptions,
          }),
          hour: 0,
          minute: 0,
          timeZone: timeSnap.localCorporate.timeZone,
        })
      : nowUtc;

  const nextShiftOcc = ShiftCalendarService.getNextShiftOccurrence(
    nextShiftSearchBase,
    calendarConfig.calendarId,
    shiftTemplate,
    { configs: calendarState.configs, holidayOptions }
  );
  const nextShiftEndLocal = TimezoneResolver.utcInstantToLocalTime(
    nextShiftOcc.scheduledEndUtc,
    nextShiftOcc.timeZone
  );
  const nextShift = {
    workDate: nextShiftOcc.workDate,
    scheduledStartUtc: nextShiftOcc.scheduledStartUtc,
    scheduledEndUtc: nextShiftOcc.scheduledEndUtc,
    startTimeLabel: `${String(nextShiftOcc.scheduledStartLocal.hour).padStart(2, '0')}:${String(nextShiftOcc.scheduledStartLocal.minute).padStart(2, '0')}`,
    endTimeLabel: `${String(nextShiftEndLocal.hour).padStart(2, '0')}:${String(nextShiftEndLocal.minute).padStart(2, '0')}`,
    timeZone: nextShiftOcc.timeZone,
  };

  const minRestMinutes = career.minimumRestIntervalMinutes ?? DEFAULT_TXT_MINIMUM_REST_MINUTES;
  const minutesUntilWindow =
    slot.id === 'flexible'
      ? 0
      : localMinute < slot.startMinute
        ? slot.startMinute - localMinute
        : Math.max(0, Math.round((nextShift.scheduledStartUtc - nowUtc) / 60_000));

  const base = {
    timeZone: timeSnap.localCorporate.timeZone,
    localDate,
    localTimeLabel,
    windowLabel: slot.windowLabel,
    isWorkingDay,
    isHoliday: holidayInfo.isHoliday,
    holidayName: holidayInfo.isHoliday ? holidayInfo.name : null,
    minutesUntilWindow,
    countdownLabel: formatCountdown(minutesUntilWindow),
    minimumRestMinutes: minRestMinutes,
    restMinutesRemaining: 0,
    activeAssignment: null as TxtAuthorizedOffScheduleAssignment | null,
    nextShift,
  };

  if (career.status !== 'ACTIVE') {
    return {
      ...base,
      eligible: false,
      status: 'NOT_EMPLOYED',
      reason: 'An active TWENTY 8 employment status is required to clock in.',
    };
  }

  if (
    career.employmentEffectiveDateIso &&
    localDate < career.employmentEffectiveDateIso
  ) {
    return {
      ...base,
      eligible: false,
      status: 'BEFORE_EFFECTIVE_DATE',
      reason: `Employment is not effective until ${career.employmentEffectiveDateIso} (${timeSnap.localCorporate.timeZone}).`,
    };
  }

  if (career.currentShift) {
    return {
      ...base,
      eligible: false,
      status: 'SHIFT_ACTIVE',
      reason: 'A work shift is already in progress.',
    };
  }

  if (Math.max(career.lastShiftCompletedCalendarDay || 0, career.lastShiftDay || 0) >= snapshot.dayNumber) {
    return {
      ...base,
      eligible: false,
      status: 'ALREADY_COMPLETED_TODAY',
      reason: 'Today’s work shift has already been completed.',
    };
  }

  const overlapping = (career.shiftHistory ?? []).find(
    (entry) =>
      entry.actualClockInUtc !== null &&
      entry.actualClockOutUtc !== null &&
      nowUtc >= entry.actualClockInUtc &&
      nowUtc < entry.actualClockOutUtc
  );
  if (overlapping) {
    return {
      ...base,
      eligible: false,
      status: 'OVERLAPPING_SHIFT',
      reason: `Overlaps existing recorded shift ${overlapping.shiftInstanceId}.`,
    };
  }

  // Check for an explicit, valid, approved off-schedule assignment covering nowUtc
  const activeAssignment =
    (career.authorizedOffScheduleAssignments ?? []).find(
      (a) =>
        a.status === 'APPROVED' &&
        a.employeeId === career.employeeId &&
        Boolean(a.approvedBy.trim()) &&
        Boolean(a.reason.trim()) &&
        Boolean(a.payrollTreatment.trim()) &&
        nowUtc >= a.scheduledStartUtc &&
        nowUtc < a.scheduledEndUtc
    ) ?? null;

  if (activeAssignment) {
    return {
      ...base,
      eligible: true,
      status: 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE',
      activeAssignment,
      reason: `Authorized off-schedule assignment (${activeAssignment.assignmentId}) approved by ${activeAssignment.approvedBy}: ${activeAssignment.reason}.`,
    };
  }

  if (holidayInfo.isHoliday) {
    return {
      ...base,
      eligible: false,
      status: 'PUBLIC_HOLIDAY',
      reason: `Today (${localDate}) is a confirmed public holiday (${holidayInfo.name}). Regular clock-in is unavailable without an Authorized Off-Schedule Assignment.`,
    };
  }

  if (!isWorkingDay) {
    return {
      ...base,
      eligible: false,
      status: 'NON_WORKING_DAY',
      reason: `Today (${localDate}) is a non-working day on calendar ${calendarConfig.calendarId}. Regular clock-in is unavailable without an Authorized Off-Schedule Assignment.`,
    };
  }

  // Minimum rest interval check (technical default 11h = 660m pending formal HR ratification)
  if (career.lastShiftEndedAtUtc !== null && career.lastShiftEndedAtUtc !== undefined && minRestMinutes > 0) {
    const elapsedSinceEndMin = Math.floor((nowUtc - career.lastShiftEndedAtUtc) / 60_000);
    if (elapsedSinceEndMin < minRestMinutes) {
      const remaining = minRestMinutes - elapsedSinceEndMin;
      return {
        ...base,
        eligible: false,
        status: 'REST_INTERVAL_VIOLATION',
        restMinutesRemaining: remaining,
        reason: `Minimum rest interval (${Math.round((minRestMinutes / 60) * 10) / 10}h technical default pending HR ratification) not met. ${formatCountdown(remaining)} remaining.`,
      };
    }
  }

  if (slot.id !== 'flexible') {
    if (localMinute < slot.startMinute) {
      return {
        ...base,
        eligible: false,
        status: 'UPCOMING_SHIFT',
        reason: `Shift window (${slot.windowLabel}, ${timeSnap.localCorporate.timeZone}) has not opened yet. Opens in ${base.countdownLabel}.`,
      };
    }
    if (localMinute >= slot.endMinute) {
      return {
        ...base,
        eligible: false,
        status: 'SCHEDULED_SHIFT_CLOSED',
        reason: `Scheduled shift window (${slot.windowLabel}, ${timeSnap.localCorporate.timeZone}) closed at ${formatMinutesHHMM(slot.endMinute)}. Next scheduled shift: ${nextShift.workDate} at ${nextShift.startTimeLabel}.`,
      };
    }
  }

  return {
    ...base,
    eligible: true,
    status: 'CLOCK_IN_ELIGIBLE',
    reason: `Within contracted clock-in window (${slot.windowLabel}, ${timeSnap.localCorporate.timeZone}).`,
  };
}

/**
 * Registers an explicit, authorized off-schedule assignment (holiday/weekend/after-hours).
 * Never allows self-approval, missing reason, invalid intervals, or duplicate idempotency keys.
 */
export function authorizeTxtOffScheduleAssignment(
  state: GameState,
  input: AuthorizeOffScheduleInput
): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE' || !career.employeeId) {
    return { state, ok: false, message: 'Active employee required for off-schedule authorization.' };
  }
  if (!input.assignmentId.trim() || !input.idempotencyKey.trim()) {
    return { state, ok: false, message: 'Assignment ID and idempotency key are required.' };
  }
  if (input.employeeId !== career.employeeId) {
    return { state, ok: false, message: 'Employee ID does not match active employee record.' };
  }
  if (!input.approvedBy.trim() || input.approvedBy.trim() === career.employeeId) {
    return { state, ok: false, message: 'Valid authorizing manager required (self-approval rejected).' };
  }
  if (!input.reason.trim() || !input.payrollTreatment.trim()) {
    return { state, ok: false, message: 'Business reason and payroll treatment classification are required.' };
  }
  if (
    !Number.isFinite(input.scheduledStartUtc) ||
    !Number.isFinite(input.scheduledEndUtc) ||
    input.scheduledEndUtc <= input.scheduledStartUtc
  ) {
    return { state, ok: false, message: 'Valid scheduled start/end UTC timestamps are required.' };
  }

  const existing = career.authorizedOffScheduleAssignments ?? [];
  if (existing.some((a) => a.idempotencyKey === input.idempotencyKey || a.assignmentId === input.assignmentId)) {
    return {
      state,
      ok: true,
      duplicate: true,
      message: `Off-schedule assignment ${input.assignmentId} already recorded.`,
    };
  }

  const record: TxtAuthorizedOffScheduleAssignment = {
    assignmentId: input.assignmentId.trim(),
    employeeId: input.employeeId,
    approvedBy: input.approvedBy.trim(),
    reason: input.reason.trim(),
    scheduledStartUtc: Math.floor(input.scheduledStartUtc),
    scheduledEndUtc: Math.floor(input.scheduledEndUtc),
    approvedAtUtc: Math.floor(input.approvedAtUtc),
    compensationClassification: input.compensationClassification,
    payrollTreatment: input.payrollTreatment.trim(),
    idempotencyKey: input.idempotencyKey.trim(),
    status: 'APPROVED',
    workDate: input.workDate,
  };

  return {
    state: withCareer(state, {
      ...career,
      authorizedOffScheduleAssignments: [record, ...existing].slice(0, 100),
    }),
    ok: true,
    message: `Authorized off-schedule assignment ${record.assignmentId} approved.`,
  };
}

export function startTxtCareerFromLegacy(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'LEGACY_EXEMPT') {
    return {
      state,
      ok: false,
      duplicate: career.status === 'ACTIVE',
      message: 'This save already has a career status.',
      appointmentState: career.appointmentState,
      employeeId: career.employeeId ?? null,
    };
  }
  const joinedAt = safeTimestamp(state);
  const offerRef = career.offerReferenceNumber ?? deriveTxtOfferReferenceNumber(career.offerIssuedAt ?? joinedAt, 1);
  const employeeId = deriveTxtEmployeeId(joinedAt, offerRef);
  const reportingManagerName = career.reportingManagerName ?? 'Operations Shift Lead';

  const nextCareer: CareerState = {
    ...career,
    status: 'ACTIVE',
    appointmentState: 'ACTIVE_EMPLOYEE',
    employeeId,
    offerReferenceNumber: offerRef,
    offerIssuedAt: career.offerIssuedAt ?? joinedAt,
    effectiveDate: joinedAt,
    termsAcceptedAt: joinedAt,
    reportingManagerName,
    joinedAt,
    positionId: TXT_CAREER_LEVELS[0].id,
    level: 1,
    departmentId: 'operations',
    preferredShiftSlot: career.preferredShiftSlot ?? 'morning',
  };

  const jurisdictionId = getRulePackForJurisdiction(nextCareer.jurisdictionId).id;
  const policy = normalizeWorkforcePolicyState(
    state.workforcePolicy,
    joinedAt,
    jurisdictionId,
    'ACTIVE'
  );
  const activatedPolicy = enqueuePolicyOutboxCommand(
    {
      ...policy,
      lifecycleState: 'ACTIVE' as const,
      leaveBalances: policy.leaveBalances.length > 0 ? policy.leaveBalances : buildDefaultLeaveBalances(jurisdictionId),
      activeContract: policy.activeContract
        ? {
            ...policy.activeContract,
            offerAcceptedAt: policy.activeContract.offerAcceptedAt ?? joinedAt,
            activatedAt: joinedAt,
            effectiveFrom: Math.min(policy.activeContract.effectiveFrom, joinedAt),
            reportingManagerName,
            checklistVerified: {
              ...policy.activeContract.checklistVerified,
              employerIdentified: true,
              contractTermsRead: true,
              compensationDisclosed: true,
              conflictPolicyAccepted: true,
              noticePolicyAccepted: true,
            },
          }
        : null,
      lastUpdatedAt: joinedAt,
    },
    {
      idempotencyKey: `txt-legacy-enroll:${offerRef}`,
      commandType: 'WORKFORCE_OFFER_ACCEPTED',
      payloadSummary: `Legacy enrollment ${offerRef} -> ${employeeId} (Junior Employee Lv.1)`,
      createdAt: joinedAt,
    }
  );

  return {
    state: {
      ...withCareer(state, nextCareer),
      workforcePolicy: activatedPolicy,
    },
    ok: true,
    message: `You voluntarily joined TWENTY 8 as a Junior Employee (${employeeId}).`,
    appointmentState: 'ACTIVE_EMPLOYEE',
    employeeId,
    offerReferenceNumber: offerRef,
    effectiveDate: joinedAt,
  };
}

export function setTxtShiftSlot(
  state: GameState,
  slotId: TxtShiftSlotId
): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TWENTY 8 employment status is required.' };
  }
  if (career.currentShift) {
    return { state, ok: false, message: 'Finish the current shift before changing your shift schedule.' };
  }
  if (!isValidShiftSlot(slotId)) {
    return { state, ok: false, message: 'Unknown shift schedule.' };
  }
  const previousSlot = getTxtShiftSlotPolicy(career.preferredShiftSlot);
  const slot = TXT_SHIFT_SLOTS[slotId];
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  const calendarState = normalizeCorporateCalendarState(state.corporateCalendar, state.createdAt);
  const calendarConfig = BusinessCalendarService.resolveCalendarConfig(
    resolveTxtCalendarId(career.jurisdictionId),
    calendarState.configs
  );
  const timeSnap = CorporateTimeAuthority.getCorporateTimeSnapshot(clockProvider, calendarConfig);
  let nextInbox = state.executiveInbox;
  if (previousSlot.id !== slotId && career.employeeId) {
    const notice = dispatchCorporateLifecycleEmail(
      state.executiveInbox,
      buildShiftNoticeEmail({
        shiftKey: `${career.employeeId}-${timeSnap.localCorporate.date}-${slotId}`,
        action: 'RESCHEDULED',
        employeeId: career.employeeId,
        recipientName: resolveTxtPlayerDisplayName(state.playerProfile),
        previousWindow: `${previousSlot.label} (${previousSlot.windowLabel})`,
        newWindow: `${slot.label} (${slot.windowLabel})`,
        effectiveDateIso: timeSnap.localCorporate.date,
        timeZone: timeSnap.localCorporate.timeZone,
        issuedAtUtc: nowUtc,
      }),
      nowUtc
    );
    nextInbox = notice.inbox;
  }
  return {
    state: {
      ...withCareer(state, { ...career, preferredShiftSlot: slotId }),
      ...(nextInbox ? { executiveInbox: nextInbox } : {}),
    },
    ok: true,
    message: `Shift schedule updated to ${slot.label} (${slot.windowLabel}).`,
  };
}

export function clockInTxtShift(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const eligibility = resolveClockInEligibility(state);
  if (!eligibility.eligible) {
    return {
      state,
      ok: false,
      message: eligibility.reason,
    };
  }

  const snapshot = getWorldTimeSnapshot(state.worldTime);
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  const isAuthorizedOffSchedule = eligibility.status === 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE';
  const activeAssignment = eligibility.activeAssignment;
  const onTime = !isAuthorizedOffSchedule;
  const shiftInstanceId = `SHIFT-${career.employeeId ?? 'EMP'}-${eligibility.localDate}-${Math.floor(nowUtc / 1000)}`;
  const scheduledEndUtc =
    activeAssignment?.scheduledEndUtc ?? nowUtc + TXT_CAREER_POLICY.shiftDurationSeconds * 1000;
  const payrollAttributionPeriod = eligibility.localDate.slice(0, 7);

  const priorTs = career.lifecycleTimestamps ?? createEmptyLifecycleTimestamps({
    offerCreatedAt: career.offerIssuedAt ?? state.createdAt,
  });

  const nextAssignments = activeAssignment
    ? (career.authorizedOffScheduleAssignments ?? []).map((a) =>
        a.assignmentId === activeAssignment.assignmentId ? { ...a, status: 'CONSUMED' as const } : a
      )
    : career.authorizedOffScheduleAssignments;

  let nextCareer: CareerState = {
    ...career,
    authorizedOffScheduleAssignments: nextAssignments,
    lifecycleTimestamps: createEmptyLifecycleTimestamps({
      ...priorTs,
      firstClockInAt: priorTs.firstClockInAt ?? nowUtc,
    }),
    currentShift: {
      dayNumber: snapshot.dayNumber,
      clockedInAtElapsedSeconds: state.worldTime.elapsedSeconds,
      onTime,
      overtimeStartedAtElapsedSeconds: null,
      standardWorkSeconds: TXT_CAREER_POLICY.standardWorkSeconds,
      breakDurationSeconds: TXT_CAREER_POLICY.breakDurationSeconds,
      breakAfterWorkSeconds: TXT_CAREER_POLICY.breakAfterWorkSeconds,
      shiftDurationSeconds: TXT_CAREER_POLICY.shiftDurationSeconds,
      overtimeDurationSeconds: TXT_CAREER_POLICY.overtimeDurationSeconds,
      overtimeCancelledAtElapsedSeconds: null,
      shiftInstanceId,
      lifecycleState: isAuthorizedOffSchedule ? 'AUTHORIZED_OFF_SCHEDULE' : 'IN_PROGRESS',
      originalScheduledDate: eligibility.localDate,
      timeZone: eligibility.timeZone,
      slotId: career.preferredShiftSlot ?? 'morning',
      actualClockInUtc: nowUtc,
      scheduledEndUtc,
      breakStartedUtc: null,
      breakEndedUtc: null,
      isAuthorizedOffSchedule,
      ...(activeAssignment ? { offScheduleAssignmentId: activeAssignment.assignmentId } : {}),
      payrollAttributionPeriod,
      requiresClockReconciliation: Boolean(career.clockIntegrityWarning),
    },
  };
  if (onTime) {
    nextCareer = recordCareerReward(
      nextCareer,
      'punctuality',
      rewardAmount(nextCareer, TXT_CAREER_POLICY.punctualityBonusShare),
      snapshot.dayNumber,
      snapshot.calendarTimestamp,
      'On-time attendance bonus',
      { attendanceStatus: 'on-time' }
    );
  }
  let settled: ReturnType<typeof settleNewCareerRewards>;
  try {
    settled = settleNewCareerRewards(state, career, nextCareer);
  } catch (error) {
    return { state, ok: false, message: error instanceof Error ? error.message : 'Payroll settlement failed.' };
  }
  return {
    state: settled.state,
    ok: true,
    message: isAuthorizedOffSchedule
      ? `Authorized off-schedule clock-in recorded (${activeAssignment?.assignmentId}).`
      : 'Clock-in recorded. On-time attendance bonus added to personal savings.',
  };
}

export function startTxtOvertime(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const progress = getTxtCareerShiftProgress(state);
  if (career.status !== 'ACTIVE' || !career.currentShift) {
    return { state, ok: false, message: 'Clock in before starting overtime.' };
  }
  if (!progress.normalShiftComplete) {
    return { state, ok: false, message: 'Complete the standard shift before starting overtime.' };
  }
  if (career.currentShift.overtimeStartedAtElapsedSeconds !== null) {
    return { state, ok: false, message: 'Overtime has already started for this shift.' };
  }
  return {
    state: withCareer(state, {
      ...career,
      currentShift: {
        ...career.currentShift,
        overtimeStartedAtElapsedSeconds: state.worldTime.elapsedSeconds,
        overtimeCancelledAtElapsedSeconds: null,
      },
    }),
    ok: true,
    message: 'One-hour overtime accepted. You may end it early; the overtime reward will reflect the time worked.',
  };
}

export function cancelTxtOvertime(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const progress = getTxtCareerShiftProgress(state);
  if (career.status !== 'ACTIVE' || !career.currentShift) {
    return { state, ok: false, message: 'There is no active shift.' };
  }
  if (career.currentShift.overtimeStartedAtElapsedSeconds === null) {
    return { state, ok: false, message: 'Overtime is not active on this shift.' };
  }
  if (progress.overtimeComplete) {
    return { state, ok: false, message: 'Overtime is already complete — clock out to settle payroll.' };
  }
  if (progress.overtimeCancelled) {
    return { state, ok: false, message: 'Overtime has already been ended for this shift.' };
  }
  return {
    state: withCareer(state, {
      ...career,
      currentShift: {
        ...career.currentShift,
        overtimeCancelledAtElapsedSeconds: state.worldTime.elapsedSeconds,
      },
    }),
    ok: true,
    message: progress.overtimeElapsedSeconds > 0
      ? 'Overtime ended. Time worked remains eligible for a proportional reward; clock out to settle payroll.'
      : 'Overtime declined. You may clock out and settle the standard shift.',
  };
}

export function clockOutTxtShift(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  const shift = career.currentShift;
  const progress = getTxtCareerShiftProgress(state);
  if (career.status !== 'ACTIVE' || !shift) {
    return { state, ok: false, message: 'There is no active shift to close.' };
  }
  if (!progress.normalShiftComplete) {
    return {
      state,
      ok: false,
      message: 'The standard shift is not complete yet. Continue the shift before clocking out.',
    };
  }
  if (shift.overtimeStartedAtElapsedSeconds !== null &&
    !progress.overtimeComplete && !progress.overtimeCancelled) {
    return { state, ok: false, message: 'The overtime period is still active. Finish it or end it before clocking out.' };
  }

  const snapshot = getWorldTimeSnapshot(state.worldTime);
  const didOvertime = progress.overtimeElapsedSeconds > 0;
  let nextCareer = recordCareerReward(
    career,
    'base-shift',
    rewardAmount(career, TXT_CAREER_POLICY.baseShiftSalaryShare),
    shift.dayNumber,
    snapshot.calendarTimestamp,
    'Base shift salary',
    {
      applyLivingCost: true,
      attendanceStatus: shift.onTime ? 'on-time' : 'late',
      overtime: didOvertime,
    }
  );
  nextCareer = recordCareerReward(
    nextCareer,
    'shift-completion',
    rewardAmount(career, TXT_CAREER_POLICY.shiftCompletionBonusShare),
    shift.dayNumber,
    snapshot.calendarTimestamp,
    'Completed shift bonus',
    {
      attendanceStatus: shift.onTime ? 'on-time' : 'late',
      overtime: didOvertime,
    }
  );
  if (didOvertime) {
    const overtimeShare = progress.overtimeDurationSeconds > 0
      ? Math.min(1, progress.overtimeElapsedSeconds / progress.overtimeDurationSeconds)
      : 0;
    nextCareer = recordCareerReward(
      nextCareer,
      'overtime',
      mulScalar(rewardAmount(career, TXT_CAREER_POLICY.overtimeBonusShare), overtimeShare),
      shift.dayNumber,
      snapshot.calendarTimestamp,
      progress.overtimeComplete ? 'Completed overtime reward' : 'Proportional overtime reward',
      { attendanceStatus: shift.onTime ? 'on-time' : 'late', overtime: true }
    );
  }

  const completedShifts = career.completedShifts + 1;
  const experiencePoints = career.experiencePoints + TXT_CAREER_POLICY.experiencePointsPerShift;
  const overtimePerformancePoints = progress.overtimeDurationSeconds > 0
    ? Math.round(TXT_CAREER_POLICY.overtimePerformancePoints *
      Math.min(1, progress.overtimeElapsedSeconds / progress.overtimeDurationSeconds))
    : 0;
  const performancePoints =
    career.performancePoints +
    (shift.onTime ? TXT_CAREER_POLICY.onTimePerformancePoints : TXT_CAREER_POLICY.latePerformancePoints) +
    overtimePerformancePoints;

  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  const calendarState = normalizeCorporateCalendarState(state.corporateCalendar, state.createdAt);
  const calendarConfig = BusinessCalendarService.resolveCalendarConfig(
    resolveTxtCalendarId(career.jurisdictionId),
    calendarState.configs
  );
  const timeSnap = CorporateTimeAuthority.getCorporateTimeSnapshot(clockProvider, calendarConfig);
  const originalScheduledDate = shift.originalScheduledDate ?? timeSnap.localCorporate.date;
  const payrollAttributionPeriod = shift.payrollAttributionPeriod ?? originalScheduledDate.slice(0, 7);
  const shiftInstanceId = shift.shiftInstanceId ?? `SHIFT-${career.employeeId ?? 'EMP'}-${originalScheduledDate}-${shift.dayNumber}`;
  const historyEntry: TxtShiftHistoryEntry = {
    shiftInstanceId,
    employeeId: career.employeeId ?? null,
    dayNumber: shift.dayNumber,
    originalScheduledDate,
    completedDate: timeSnap.localCorporate.date,
    state: 'COMPLETED',
    slotId: shift.slotId ?? career.preferredShiftSlot ?? 'morning',
    timeZone: shift.timeZone ?? timeSnap.localCorporate.timeZone,
    actualClockInUtc: shift.actualClockInUtc ?? null,
    breakStartedUtc: shift.breakStartedUtc ?? null,
    breakEndedUtc: shift.breakEndedUtc ?? null,
    actualClockOutUtc: nowUtc,
    workedSeconds: progress.workElapsedSeconds,
    breakSeconds: Math.min(
      progress.breakDurationSeconds,
      Math.max(0, progress.elapsedSeconds - progress.workElapsedSeconds)
    ),
    overtimeSeconds: progress.overtimeElapsedSeconds,
    onTime: shift.onTime,
    isAuthorizedOffSchedule: Boolean(shift.isAuthorizedOffSchedule),
    ...(shift.offScheduleAssignmentId ? { offScheduleAssignmentId: shift.offScheduleAssignmentId } : {}),
    payrollAttributionPeriod,
  };

  const priorTs = nextCareer.lifecycleTimestamps ?? createEmptyLifecycleTimestamps({
    offerCreatedAt: career.offerIssuedAt ?? state.createdAt,
  });
  nextCareer = applyCareerProgression({
    ...nextCareer,
    status: 'ACTIVE',
    completedShifts,
    performancePoints,
    lastShiftDay: shift.dayNumber,
    lastShiftCompletedCalendarDay: snapshot.dayNumber,
    lastShiftEndedAtUtc: nowUtc,
    shiftHistory: [historyEntry, ...(career.shiftHistory ?? [])].slice(0, 200),
    lifecycleTimestamps: createEmptyLifecycleTimestamps({
      ...priorTs,
      firstShiftCompletedAt: priorTs.firstShiftCompletedAt ?? nowUtc,
      firstPayrollPeriod: priorTs.firstPayrollPeriod ?? payrollAttributionPeriod,
    }),
    currentShift: null,
  }, experiencePoints, shift.dayNumber, snapshot.calendarTimestamp);

  let settled: ReturnType<typeof settleNewCareerRewards>;
  try {
    settled = settleNewCareerRewards(state, career, nextCareer);
  } catch (error) {
    return { state, ok: false, message: error instanceof Error ? error.message : 'Payroll settlement failed.' };
  }

  // Record first payroll processed/disbursed timestamps strictly after settlement succeeded
  let finalCareer = normalizeCareerState(settled.state.career, settled.state.createdAt);
  const settledBaseEntry = finalCareer.payrollHistory.find(
    (entry) => entry.event === 'base-shift' && entry.dayNumber === shift.dayNumber && Boolean(entry.financialTransactionId)
  );
  if (settledBaseEntry) {
    const postTs = finalCareer.lifecycleTimestamps ?? createEmptyLifecycleTimestamps();
    finalCareer = {
      ...finalCareer,
      lifecycleTimestamps: createEmptyLifecycleTimestamps({
        ...postTs,
        firstPayrollPeriod: postTs.firstPayrollPeriod ?? payrollAttributionPeriod,
        firstPayrollProcessedAt: postTs.firstPayrollProcessedAt ?? nowUtc,
        firstPayrollDisbursedAt: postTs.firstPayrollDisbursedAt ?? nowUtc,
      }),
    };
  }

  // Dispatch deterministic Corporate Mail for disbursed payroll & any promotion
  let nextInbox = settled.state.executiveInbox;
  const recipientName = resolveTxtPlayerDisplayName(settled.state.playerProfile);
  if (settledBaseEntry && finalCareer.employeeId) {
    const deductions = add(
      add(settledBaseEntry.incomeTaxAmount ?? ZERO, settledBaseEntry.socialContributionAmount ?? ZERO),
      settledBaseEntry.livingCostAmount ?? ZERO
    );
    const payMail = dispatchCorporateLifecycleEmail(
      nextInbox,
      buildPayrollProcessedEmail({
        payrollEntryId: settledBaseEntry.id,
        employeeId: finalCareer.employeeId,
        recipientName,
        periodLabel: `${payrollAttributionPeriod} (Shift Day ${shift.dayNumber})`,
        grossFormatted: formatUsdWhole(settledBaseEntry.grossAmount ?? settledBaseEntry.amount),
        deductionsFormatted: formatUsdWhole(deductions),
        netFormatted: formatUsdWhole(settledBaseEntry.amount),
        disbursedAtUtc: nowUtc,
        financialTransactionId: settledBaseEntry.financialTransactionId,
      }),
      nowUtc
    );
    nextInbox = payMail.inbox;
  }

  if (finalCareer.level > career.level && finalCareer.employeeId) {
    const promoMail = dispatchCorporateLifecycleEmail(
      nextInbox,
      buildPromotionApprovedEmail({
        employeeId: finalCareer.employeeId,
        recipientName,
        newLevel: finalCareer.level,
        newTitle: getTxtCareerLevel(finalCareer.level).title,
        approvedAtUtc: nowUtc,
      }),
      nowUtc
    );
    nextInbox = promoMail.inbox;
  }

  return {
    state: {
      ...settled.state,
      career: finalCareer,
      ...(nextInbox ? { executiveInbox: nextInbox } : {}),
    },
    ok: true,
    message: finalCareer.level > career.level
      ? 'Shift completed. Salary settled and you received a promotion to ' + getTxtCareerLevel(finalCareer.level).title + '.'
      : 'Shift completed. Salary and eligible bonuses have been added to personal savings.',
  };
}

export function claimTxtDailyMission(
  state: GameState,
  missionId: TxtCareerMissionId,
  answerId?: string
): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TWENTY 8 employment status is required.' };
  }
  if (career.currentShift || career.lastShiftDay <= 0) {
    return { state, ok: false, message: 'Complete a work shift before claiming its daily assignments.' };
  }
  const timestamp = safeTimestamp(state);
  const assignment = getTxtActiveAssignment(missionId, career.lastShiftDay);
  if (!assignment) return { state, ok: false, message: 'Unknown TXT daily assignment.' };

  if (answerId !== assignment.correctAnswer) {
    return {
      state,
      ok: false,
      isCorrect: false,
      missionId,
      message: 'Review the operational rationale and select the best decision.',
      explanation: assignment.explanation,
    };
  }

  const shiftPayroll = career.payrollHistory.find((entry) =>
    entry.dayNumber === career.lastShiftDay && entry.event === 'base-shift'
  );
  const attendanceStatus = shiftPayroll?.attendanceStatus;
  const overtime = Boolean(shiftPayroll?.overtime);
  let nextCareer = career;

  if (missionId === 'daily-report') {
    if (career.dailyReportClaimedDay === career.lastShiftDay) {
      return { state, ok: false, message: 'The daily report reward for this shift has already been claimed.' };
    }
    nextCareer = recordCareerReward(
      career,
      'daily-report',
      rewardAmount(career, TXT_CAREER_POLICY.dailyReportRewardShare),
      career.lastShiftDay,
      timestamp,
      'Daily operations report',
      { attendanceStatus, overtime }
    );
    nextCareer = {
      ...nextCareer,
      dailyReportClaimedDay: career.lastShiftDay,
      experiencePoints: career.experiencePoints + assignment.experiencePoints,
      performancePoints: career.performancePoints + assignment.performancePoints,
    };
  } else if (missionId === 'skills-checkpoint') {
    if (career.skillsCheckpointClaimedDay === career.lastShiftDay) {
      return { state, ok: false, message: 'The skills checkpoint reward for this shift has already been claimed.' };
    }
    nextCareer = recordCareerReward(
      career,
      'skills-checkpoint',
      rewardAmount(career, TXT_CAREER_POLICY.skillsCheckpointRewardShare),
      career.lastShiftDay,
      timestamp,
      'Daily skills checkpoint',
      { attendanceStatus, overtime }
    );
    nextCareer = {
      ...nextCareer,
      skillsCheckpointClaimedDay: career.lastShiftDay,
      experiencePoints: career.experiencePoints + assignment.experiencePoints,
      performancePoints: career.performancePoints + assignment.performancePoints,
    };
  }

  nextCareer = applyCareerProgression(
    nextCareer,
    nextCareer.experiencePoints,
    career.lastShiftDay,
    timestamp
  );
  let settled: ReturnType<typeof settleNewCareerRewards>;
  try {
    settled = settleNewCareerRewards(state, career, nextCareer);
  } catch (error) {
    return { state, ok: false, message: error instanceof Error ? error.message : 'Career reward settlement failed.' };
  }
  return {
    state: settled.state,
    ok: true,
    isCorrect: true,
    missionId,
    explanation: assignment.explanation,
    message: missionId === 'daily-report'
      ? 'Daily report submitted. Reward credited to personal savings.'
      : 'Skills checkpoint completed. Reward and experience points credited.',
  };
}

function applyCareerProgression(
  career: CareerState,
  experiencePoints: number,
  dayNumber: number,
  timestamp: number
): CareerState {
  let level = career.level;
  const promotions = [...career.promotionHistory];
  for (const position of TXT_CAREER_LEVELS) {
    const requiredXp = position.requiredCompletedShifts * TXT_CAREER_POLICY.experiencePointsPerShift;
    if (position.level > level && experiencePoints >= requiredXp) {
      promotions.push({
        level: position.level,
        title: position.title,
        dayNumber,
        timestamp,
      });
      level = position.level;
    }
  }
  const position = getTxtCareerLevel(level);
  return {
    ...career,
    positionId: position.id,
    level,
    departmentId: position.department.toLowerCase(),
    experiencePoints,
    promotionHistory: promotions.slice(-100),
  };
}

export function setTxtCareerJurisdiction(
  state: GameState,
  jurisdictionId: TxtCareerJurisdictionId
): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TWENTY 8 employment status is required.' };
  }
  if (career.currentShift) {
    return { state, ok: false, message: 'Finish the current shift before changing payroll jurisdiction.' };
  }
  if (!(jurisdictionId in TXT_CAREER_JURISDICTIONS)) {
    return { state, ok: false, message: 'Unknown payroll jurisdiction.' };
  }
  return {
    state: withCareer(state, { ...career, jurisdictionId }),
    ok: true,
    message: 'Payroll jurisdiction updated. The new simulation policy applies to future rewards only.',
  };
}

export function contributeTxtSavings(state: GameState, amount: BigNum): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'Only an active TXT employee can contribute career savings.' };
  }
  if (career.currentShift) {
    return { state, ok: false, message: 'Close the active work shift before transferring personal savings.' };
  }
  const availablePersonalFunds = getPersonalFundsBalance(state.personalFinance);
  if (!gte(availablePersonalFunds, amount) || amount.m <= 0) {
    return { state, ok: false, message: 'Personal savings are insufficient for this contribution.' };
  }
  const entity = state.corporateRegistry.entities.find((item) =>
    item.id === 'player-parent-entity' && item.isActive
  ) ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { state, ok: false, message: 'The player holding legal entity is unavailable.' };
  if (entity.functionalCurrency.toUpperCase() !== 'USD') {
    return { state, ok: false, message: 'TXT savings are denominated in USD. Configure an explicit FX conversion before contributing to a non-USD entity.' };
  }

  const contributionTransactionId = 'txt-capital-contribution:' + state.corporateRegistry.nextJournalSequence;
  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) {
    return { state, ok: false, message: 'The primary receiving bank account is unavailable.' };
  }
  const personalDebit = postPersonalDebit(state.personalFinance, {
    personalAccountCode: receivingAccountCode,
    idempotencyKey: contributionTransactionId,
    sourceType: 'founder-capital',
    sourceReference: contributionTransactionId,
    amount,
    postedAt: safeTimestamp(state),
    description: 'TWENTY 8 employee savings contributed as founder capital',
    counterAccountCode: 'CLEARING.COMPANY_CAPITAL',
  });
  if (!personalDebit.ok) return { state, ok: false, message: personalDebit.message };

  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: contributionTransactionId,
    entityId: entity.id,
    description: 'TWENTY 8 employee savings contributed as founder capital',
    postedAt: safeTimestamp(state),
    sourceType: 'capital_investment',
    debitAccount: 'ASSET.CASH',
    creditAccount: 'EQUITY.CONTRIBUTED_CAPITAL',
    amount,
    currency: entity.functionalCurrency,
    reference: 'TWENTY 8 / TXT career transition',
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };

  return {
    state: {
      ...state,
      cash: add(state.cash, amount),
      personalFinance: personalDebit.state,
      corporateRegistry: journal.registry,
      career: {
        ...career,
        personalSavings: getPersonalFundsBalance(personalDebit.state),
        contributedCapital: add(career.contributedCapital, amount),
      },
    },
    ok: true,
    message: 'Personal savings transferred to the player company as contributed capital.',
  };
}

/**
 * Allows an employee who already acquired a business outside the Restaurant
 * resign-and-buy flow (for example via Freelance, Gifts, or Wealth Core clicks)
 * to formally conclude TWENTY 8 employment and move to RESIGNED status.
 */
export function resignTxtEmployment(state: GameState): TxtCareerActionResult {
  const career = normalizeCareerState(state.career, state.createdAt);
  if (career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TWENTY 8 employment status is required.' };
  }
  if (career.currentShift) {
    return { state, ok: false, message: 'Complete your active TWENTY 8 shift before resigning.' };
  }
  const hasAnyBusiness = Object.values(state.businesses ?? {}).some((business) => business.owned > 0);
  if (!hasAnyBusiness) {
    return {
      state,
      ok: false,
      message: 'Acquire at least one business or use the First Restaurant transition before resigning.',
    };
  }
  const resignedAt = safeTimestamp(state);
  const clockProvider = CorporateTimeAuthority.createWorldTimeClockProvider(state.worldTime);
  const nowUtc = clockProvider.getUtcInstantMs();
  let nextInbox = state.executiveInbox;
  if (career.employeeId) {
    const resignMail = dispatchCorporateLifecycleEmail(
      state.executiveInbox,
      buildResignationConfirmedEmail({
        employeeId: career.employeeId,
        recipientName: resolveTxtPlayerDisplayName(state.playerProfile),
        resignedAtUtc: nowUtc,
        lastPositionTitle: getTxtCareerLevel(career.level).title,
        completedShifts: career.completedShifts,
      }),
      nowUtc
    );
    nextInbox = resignMail.inbox;
  }
  return {
    state: {
      ...withCareer(state, {
        ...career,
        status: 'RESIGNED',
        resignedAt,
      }),
      ...(nextInbox ? { executiveInbox: nextInbox } : {}),
    },
    ok: true,
    message: 'You resigned from TWENTY 8 and transitioned to full-time Executive leadership.',
  };
}
