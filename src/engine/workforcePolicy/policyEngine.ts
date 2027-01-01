/**
 * Deterministic Policy-to-Engine Implementation for TWENTY 8 (Blueprint v1.0).
 * Implements Engines E01–E13 as pure state transitions: S(t+1) = F(S(t), A(t), R_v).
 *
 * Key invariants enforced:
 *  - Whole USD only (Math.floor / Math.round integer dollars)
 *  - Accepting an offer transitions to PREHIRE (never ACTIVE before effective start date)
 *  - Leave balance only deducts on approval; negative balances blocked by policy
 *  - Overtime requires written/digital order + employee consent + manager approval
 *  - Performance Points NEVER convert to USD
 *  - Unfunded payroll records LIABILITY (`FUNDING_FAILED`) with zero Personal Savings credit
 *  - Employee status and Business Ownership coexist independently
 *  - Restaurant Revenue ≠ Net Profit ≠ Owner Distribution
 *  - Resignation preserves Restaurant ownership, Personal Savings, Investments, and historical ledgers
 */

import { TXT_CAREER_LEVELS } from '../data/career';

const getLevelMeta = (level: number) =>
  TXT_CAREER_LEVELS.find((l) => l.level === level) ?? TXT_CAREER_LEVELS[0];
import {
  DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL,
  PERFORMANCE_DIMENSION_WEIGHTS,
  RESTAURANT_OPERATING_MODE_PRESETS,
  WORKFORCE_POLICY_RULE_PACK_VERSION,
  getRulePackForJurisdiction,
} from './policyRulePacks';
import { LeaveCalendarService } from '../calendar';
import type {
  ConflictCaseRecord,
  ConflictRiskTier,
  DigitalOvertimeOrder,
  EmployerRelationshipKind,
  EmploymentContractRecord,
  EmploymentContractType,
  EmploymentLifecycleState,
  OutsideBusinessDisclosure,
  OutsideBusinessRole,
  PayrollRunRecord,
  PerformanceDimensionId,
  PerformanceReviewRecord,
  PlayerEconomicIncomeSummary,
  PlayerLeaveBalance,
  PlayerLeaveRequest,
  PlayerLeaveType,
  PolicyOutboxCommand,
  PromotionDecisionRecord,
  ResignationCaseRecord,
  ResignationKind,
  RestaurantOperatingConfig,
  RestaurantOperatingMode,
  RestaurantWaterfallSnapshot,
  ReviewCadence,
  SupportedJurisdictionId,
  WorkScheduleModel,
  WorkforcePolicyState,
} from './policyTypes';

export interface PolicyActionResult<T = WorkforcePolicyState> {
  ok: boolean;
  duplicate?: boolean;
  state: T;
  message: string;
}

const wholeUsd = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
};

const addDaysIso = (baseMs: number, days: number): string =>
  new Date(baseMs + days * 86_400_000).toISOString().slice(0, 10);

export function buildDefaultLeaveBalances(jurisdictionId: SupportedJurisdictionId): PlayerLeaveBalance[] {
  const pack = getRulePackForJurisdiction(jurisdictionId);
  return [
    { leaveType: 'annual', accruedDays: pack.leave.annualLeaveDaysAfter12Months, usedDays: 0, pendingDays: 0 },
    { leaveType: 'sick', accruedDays: 10, usedDays: 0, pendingDays: 0 },
    { leaveType: 'emergency', accruedDays: 3, usedDays: 0, pendingDays: 0 },
    { leaveType: 'personal', accruedDays: 3, usedDays: 0, pendingDays: 0 },
    { leaveType: 'maternity', accruedDays: 90, usedDays: 0, pendingDays: 0 },
    { leaveType: 'paternity', accruedDays: 5, usedDays: 0, pendingDays: 0 },
    { leaveType: 'bereavement', accruedDays: 3, usedDays: 0, pendingDays: 0 },
    { leaveType: 'unpaid', accruedDays: 30, usedDays: 0, pendingDays: 0 },
    { leaveType: 'long_rest', accruedDays: pack.leave.longRestDaysAfter5Years, usedDays: 0, pendingDays: 0 },
  ];
}

export function buildDefaultContract(
  nowMs: number,
  jurisdictionId: SupportedJurisdictionId = 'GLOBAL-REF',
  contractType: EmploymentContractType = 'PKWTT',
  level = 1
): EmploymentContractRecord {
  const pack = getRulePackForJurisdiction(jurisdictionId);
  const levelMeta = getLevelMeta(level);
  const baseSalaryMonthlyUsd = DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL[level] ?? 2400;
  const fixedAllowanceMonthlyUsd = wholeUsd(baseSalaryMonthlyUsd * 0.15); // base = 87% of total >= 75% rule

  return {
    contractId: `TXT-CTR-${String(level).padStart(2, '0')}-${contractType}`,
    employerOfRecord: 'TWENTY 8 Global Holdings (TXT)',
    workerClass: contractType === 'VENDOR' || contractType === 'AGENCY' || contractType === 'CONTRACTOR'
      ? 'EXTENDED_WORKFORCE'
      : 'DIRECT_EMPLOYEE',
    contractType,
    positionTitle: levelMeta.title,
    jobFamily: 'Operations',
    careerLevel: level,
    departmentId: 'operations',
    reportingManagerName: 'Operations Shift Lead',
    workLocation: jurisdictionId === 'ID-JKT' ? 'Jakarta' : jurisdictionId === 'US' ? 'New York' : 'Global Hub',
    jurisdictionId,
    scheduleModel: 'FIXED_SHIFT',
    weeklyHours: pack.workingHours.maxWeeklyHours,
    effectiveFrom: nowMs,
    effectiveTo: contractType === 'PKWT' ? nowMs + 365 * 86_400_000 : null,
    probationMonths: contractType === 'PKWT' ? 0 : 3,
    baseSalaryMonthlyUsd,
    fixedAllowanceMonthlyUsd,
    noticeDays: pack.contracts.defaultNoticeDays,
    serviceBondActive: false,
    offerAcceptedAt: null,
    activatedAt: null,
    checklistVerified: {
      employerIdentified: true,
      contractTermsRead: false,
      compensationDisclosed: true,
      conflictPolicyAccepted: false,
      noticePolicyAccepted: false,
    },
  };
}

export function createInitialWorkforcePolicyState(
  nowMs = Date.now(),
  jurisdictionId: SupportedJurisdictionId = 'GLOBAL-REF',
  lifecycleState: EmploymentLifecycleState = 'OFFERED'
): WorkforcePolicyState {
  const defaultContract = buildDefaultContract(nowMs, jurisdictionId, 'PKWTT', 1);
  return {
    version: 1,
    rulePackVersion: WORKFORCE_POLICY_RULE_PACK_VERSION,
    lifecycleState,
    activeContract: defaultContract,
    contractHistory: [],
    leaveBalances: buildDefaultLeaveBalances(jurisdictionId),
    leaveRequests: [],
    overtimeOrders: [],
    payrollRuns: [],
    payrollLiabilityUsd: 0,
    performanceReviews: [],
    promotionHistory: [],
    disclosures: [],
    conflictCases: [],
    restaurantConfigs: {},
    resignationCases: [],
    outbox: [],
    lastUpdatedAt: nowMs,
  };
}

export function normalizeWorkforcePolicyState(
  raw: unknown,
  nowMs = Date.now(),
  fallbackJurisdiction: string = 'GLOBAL-REF',
  fallbackStatus?: string
): WorkforcePolicyState {
  const resolvedJurisdiction = getRulePackForJurisdiction(fallbackJurisdiction).id;
  const mappedFallbackLifecycle: EmploymentLifecycleState =
    fallbackStatus === 'ACTIVE'
      ? 'ACTIVE'
      : fallbackStatus === 'RESIGNED'
        ? 'RESIGNED'
        : fallbackStatus === 'LEGACY_EXEMPT'
          ? 'RESIGNED'
          : 'OFFERED';

  if (!raw || typeof raw !== 'object') {
    return createInitialWorkforcePolicyState(nowMs, resolvedJurisdiction, mappedFallbackLifecycle);
  }
  const obj = raw as Partial<WorkforcePolicyState>;
  const activeContract = obj.activeContract && typeof obj.activeContract === 'object'
    ? {
        ...buildDefaultContract(nowMs, resolvedJurisdiction),
        ...obj.activeContract,
        baseSalaryMonthlyUsd: wholeUsd(obj.activeContract.baseSalaryMonthlyUsd ?? 2400),
        fixedAllowanceMonthlyUsd: wholeUsd(obj.activeContract.fixedAllowanceMonthlyUsd ?? 360),
      }
    : buildDefaultContract(nowMs, resolvedJurisdiction);

  return {
    version: 1,
    rulePackVersion: WORKFORCE_POLICY_RULE_PACK_VERSION,
    lifecycleState: obj.lifecycleState ?? mappedFallbackLifecycle,
    activeContract,
    contractHistory: Array.isArray(obj.contractHistory) ? obj.contractHistory : [],
    leaveBalances: Array.isArray(obj.leaveBalances) && obj.leaveBalances.length > 0
      ? obj.leaveBalances
      : buildDefaultLeaveBalances(activeContract.jurisdictionId),
    leaveRequests: Array.isArray(obj.leaveRequests) ? obj.leaveRequests : [],
    overtimeOrders: Array.isArray(obj.overtimeOrders) ? obj.overtimeOrders : [],
    payrollRuns: Array.isArray(obj.payrollRuns) ? obj.payrollRuns : [],
    payrollLiabilityUsd: wholeUsd(obj.payrollLiabilityUsd ?? 0),
    performanceReviews: Array.isArray(obj.performanceReviews) ? obj.performanceReviews : [],
    promotionHistory: Array.isArray(obj.promotionHistory) ? obj.promotionHistory : [],
    disclosures: Array.isArray(obj.disclosures) ? obj.disclosures : [],
    conflictCases: Array.isArray(obj.conflictCases) ? obj.conflictCases : [],
    restaurantConfigs: obj.restaurantConfigs && typeof obj.restaurantConfigs === 'object' ? obj.restaurantConfigs : {},
    resignationCases: Array.isArray(obj.resignationCases) ? obj.resignationCases : [],
    outbox: Array.isArray(obj.outbox) ? obj.outbox : [],
    ownershipInterests: Array.isArray(obj.ownershipInterests) ? obj.ownershipInterests : [],
    managementAppointments: Array.isArray(obj.managementAppointments) ? obj.managementAppointments : [],
    executiveAppointments: Array.isArray(obj.executiveAppointments) ? obj.executiveAppointments : [],
    operatingModeRecords: obj.operatingModeRecords && typeof obj.operatingModeRecords === 'object' ? obj.operatingModeRecords : {},
    dualRoleAuditLog: Array.isArray(obj.dualRoleAuditLog) ? obj.dualRoleAuditLog : [],
    revision: Number.isFinite(obj.revision) ? (obj.revision as number) : 0,
    lastUpdatedAt: Number.isFinite(obj.lastUpdatedAt) ? (obj.lastUpdatedAt as number) : nowMs,
  };
}

// ---------------------------------------------------------------------------
// E01 — Employment Lifecycle & Contract Validation
// ---------------------------------------------------------------------------

export function validateContractRules(contract: EmploymentContractRecord): { ok: boolean; errors: string[] } {
  const pack = getRulePackForJurisdiction(contract.jurisdictionId);
  const errors: string[] = [];

  if (contract.contractType === 'PKWT' && contract.probationMonths > 0 && !pack.contracts.allowPkwtProbation) {
    errors.push('PKWT fixed-term contracts cannot include a probation period (UU 27/2026 Pasal 86–92).');
  }
  if (contract.contractType === 'PKWTT' && contract.probationMonths > pack.contracts.maxPkwttProbationMonths) {
    errors.push(`PKWTT probation cannot exceed ${pack.contracts.maxPkwttProbationMonths} months.`);
  }
  if (contract.weeklyHours > pack.workingHours.maxWeeklyHours) {
    errors.push(`Normal weekly hours (${contract.weeklyHours}h) exceed ${pack.workingHours.maxWeeklyHours}h baseline.`);
  }
  const fixedTotal = contract.baseSalaryMonthlyUsd + contract.fixedAllowanceMonthlyUsd;
  if (fixedTotal > 0) {
    const baseSharePct = (contract.baseSalaryMonthlyUsd / fixedTotal) * 100;
    if (baseSharePct < pack.wages.minBaseShareOfBasePlusFixedPct) {
      errors.push(
        `Base salary share (${baseSharePct.toFixed(1)}%) must be at least ${pack.wages.minBaseShareOfBasePlusFixedPct}% of Base + Fixed Allowance.`
      );
    }
  }
  if (contract.contractType === 'PKWT' && (!contract.effectiveTo || contract.effectiveTo <= contract.effectiveFrom)) {
    errors.push('PKWT fixed-term contracts must specify a valid end date after effectiveFrom.');
  }

  return { ok: errors.length === 0, errors };
}

/**
 * E03 — Validates normal working schedules per jurisdiction rule pack.
 * Prevents the mechanical 6 x 7 = 42h violation (UU 27/2026 Pasal 115 caps weekly normal hours at 40h).
 */
export function validateWorkSchedule(params: {
  jurisdictionId?: string;
  pattern: 'FIVE_DAY' | 'SIX_DAY';
  dailyHours: number[];
  weeklyRestDays: number;
  breakMinutesAfter4Hours: number;
  includesNightWindow23to07?: boolean;
  nightSafetyControlsVerified?: boolean;
}): { ok: boolean; totalWeeklyHours: number; errors: string[] } {
  const pack = getRulePackForJurisdiction(params.jurisdictionId);
  const errors: string[] = [];
  const totalWeeklyHours = params.dailyHours.reduce((sum, h) => sum + Math.max(0, h), 0);
  const maxDaily =
    params.pattern === 'FIVE_DAY' ? pack.workingHours.fiveDayDailyHours : pack.workingHours.sixDayDailyHours;
  const minRest =
    params.pattern === 'FIVE_DAY'
      ? pack.workingHours.fiveDayWeeklyRestDays
      : pack.workingHours.sixDayWeeklyRestDays;

  if (params.pattern === 'FIVE_DAY' && params.dailyHours.length > 5) {
    errors.push('Five-day pattern cannot assign more than 5 normal working days.');
  }
  if (params.pattern === 'SIX_DAY' && params.dailyHours.length > 6) {
    errors.push('Six-day pattern cannot assign more than 6 normal working days.');
  }
  if (params.dailyHours.some((h) => h > maxDaily)) {
    errors.push(`Normal daily hours exceed ${maxDaily}h cap for ${params.pattern} pattern in ${pack.id}.`);
  }
  if (totalWeeklyHours > pack.workingHours.maxWeeklyHours) {
    errors.push(
      `Total weekly hours (${totalWeeklyHours}h) exceed ${pack.workingHours.maxWeeklyHours}h cap (${params.pattern} cannot exceed 40h/week).`
    );
  }
  if (params.weeklyRestDays < minRest) {
    errors.push(`Weekly rest days (${params.weeklyRestDays}) below minimum ${minRest} day(s).`);
  }
  if (params.dailyHours.some((h) => h > 4) && params.breakMinutesAfter4Hours < pack.workingHours.breakMinutesAfter4Hours) {
    errors.push(
      `Mandatory break after 4 continuous hours must be at least ${pack.workingHours.breakMinutesAfter4Hours} minutes.`
    );
  }
  if (params.includesNightWindow23to07 && !params.nightSafetyControlsVerified) {
    errors.push('Night shift (23:00–07:00) requires verified nutrition, transport, and K3 safety controls.');
  }

  return { ok: errors.length === 0, totalWeeklyHours, errors };
}

/**
 * E01 — Effective-dated contract modification.
 * Preserves the prior contract record in `contractHistory` without overwriting historical terms.
 */
export function modifyEmploymentContract(
  state: WorkforcePolicyState,
  patch: Partial<Pick<EmploymentContractRecord, 'contractType' | 'positionTitle' | 'departmentId' | 'baseSalaryMonthlyUsd' | 'fixedAllowanceMonthlyUsd' | 'noticeDays' | 'probationMonths' | 'effectiveTo' | 'weeklyHours' | 'scheduleModel'>>,
  effectiveFromMs: number,
  nowMs: number
): PolicyActionResult {
  if (!state.activeContract) {
    return { ok: false, state, message: 'No active contract to modify.' };
  }
  const previous = state.activeContract;
  const candidate: EmploymentContractRecord = {
    ...previous,
    ...patch,
    contractId: `${previous.contractId}-R${state.contractHistory.length + 1}`,
    baseSalaryMonthlyUsd: wholeUsd(patch.baseSalaryMonthlyUsd ?? previous.baseSalaryMonthlyUsd),
    fixedAllowanceMonthlyUsd: wholeUsd(patch.fixedAllowanceMonthlyUsd ?? previous.fixedAllowanceMonthlyUsd),
    effectiveFrom: effectiveFromMs,
  };
  const check = validateContractRules(candidate);
  if (!check.ok) {
    return { ok: false, state, message: check.errors.join(' ') };
  }
  return {
    ok: true,
    state: {
      ...state,
      activeContract: candidate,
      contractHistory: [...state.contractHistory, previous],
      revision: (state.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Contract updated effective ${new Date(effectiveFromMs).toISOString().slice(0, 10)}; previous terms archived.`,
  };
}

export function issueEmploymentOffer(
  state: WorkforcePolicyState,
  contract: EmploymentContractRecord,
  nowMs: number
): PolicyActionResult {
  const validation = validateContractRules(contract);
  if (!validation.ok) {
    return { ok: false, state, message: validation.errors.join(' ') };
  }
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: 'OFFERED',
      activeContract: contract,
      lastUpdatedAt: nowMs,
    },
    message: `Offer issued for ${contract.positionTitle} (${contract.contractType}).`,
  };
}

/**
 * Accepting an offer moves employee into PREHIRE until effective start date.
 * Does NOT activate payroll or mark employee ACTIVE prematurely.
 */
export function acceptOfferToPrehire(
  state: WorkforcePolicyState,
  nowMs: number,
  checklistAccepted = true
): PolicyActionResult {
  if (!state.activeContract) {
    return { ok: false, state, message: 'No employment offer found.' };
  }
  if (state.lifecycleState !== 'OFFERED' && state.lifecycleState !== 'CANDIDATE') {
    return { ok: false, state, message: `Offer cannot be accepted from state ${state.lifecycleState}.` };
  }
  const nextContract: EmploymentContractRecord = {
    ...state.activeContract,
    offerAcceptedAt: nowMs,
    checklistVerified: {
      ...state.activeContract.checklistVerified,
      contractTermsRead: checklistAccepted,
      conflictPolicyAccepted: checklistAccepted,
      noticePolicyAccepted: checklistAccepted,
    },
  };
  const nextState = enqueuePolicyOutboxCommand(
    {
      ...state,
      lifecycleState: 'PREHIRE',
      activeContract: nextContract,
      lastUpdatedAt: nowMs,
    },
    {
      idempotencyKey: `offer-accept:${nextContract.contractId}`,
      commandType: 'WORKFORCE_OFFER_ACCEPTED',
      payloadSummary: `Accepted ${nextContract.contractType} offer (${nextContract.positionTitle})`,
      createdAt: nowMs,
    }
  );
  return {
    ok: true,
    state: nextState,
    message: 'Offer accepted. Status is PREHIRE until effective employment start date.',
  };
}

export function activatePrehireOnStartDate(state: WorkforcePolicyState, nowMs: number): PolicyActionResult {
  if (!state.activeContract) {
    return { ok: false, state, message: 'No active contract to activate.' };
  }
  if (state.lifecycleState !== 'PREHIRE' && state.lifecycleState !== 'ACCEPTED') {
    return { ok: false, state, message: `Cannot activate from state ${state.lifecycleState}.` };
  }
  if (nowMs < state.activeContract.effectiveFrom) {
    return { ok: false, state, message: 'Effective start date has not arrived yet; employee remains PREHIRE.' };
  }
  const activated: EmploymentContractRecord = {
    ...state.activeContract,
    activatedAt: nowMs,
  };
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: 'ACTIVE',
      activeContract: activated,
      contractHistory: [...state.contractHistory, activated],
      lastUpdatedAt: nowMs,
    },
    message: 'Employment activated on effective start date.',
  };
}

export function withdrawOfferBeforeStart(
  state: WorkforcePolicyState,
  reason: string,
  nowMs: number
): PolicyActionResult {
  if (state.lifecycleState !== 'OFFERED' && state.lifecycleState !== 'ACCEPTED' && state.lifecycleState !== 'PREHIRE') {
    return { ok: false, state, message: 'Pre-start withdrawal is only valid before employment begins.' };
  }
  const contractType = state.activeContract?.contractType ?? 'PKWTT';
  const withdrawalCase: ResignationCaseRecord = {
    caseId: `WDR-${state.resignationCases.length + 1}`,
    idempotencyKey: `withdraw:${state.activeContract?.contractId ?? nowMs}`,
    kind: 'PRE_START_WITHDRAWAL',
    contractType,
    reason: reason.trim() || 'Candidate withdrew prior to start date.',
    submittedAt: nowMs,
    requestedExitAt: nowMs,
    effectiveExitAt: nowMs,
    noticeDaysRequired: 0,
    serviceBondActive: false,
    legalReviewRequired: false,
    legalReviewNote: 'Offer withdrawn before employment start date.',
    earlyReleaseStatus: 'NOT_REQUESTED',
    earlyReleaseDecisionNote: null,
    checklist: {
      handoverCompleted: true,
      assetsReturned: true,
      accessRevoked: true,
      finalSettlementPrepared: true,
    },
    finalSettlementUsd: 0,
    status: 'WITHDRAWN',
    preservesPrivateAssets: true,
    updatedAt: nowMs,
  };
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: 'WITHDRAWN',
      resignationCases: [withdrawalCase, ...state.resignationCases],
      lastUpdatedAt: nowMs,
    },
    message: 'Accepted offer withdrawn prior to start date. Employment was never activated.',
  };
}

// ---------------------------------------------------------------------------
// E05 — Leave & Absence Engine
// ---------------------------------------------------------------------------

export function submitPlayerLeaveRequest(
  state: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    leaveType: PlayerLeaveType;
    startDateIso: string;
    endDateIso: string;
    days: number;
    reason: string;
  },
  nowMs: number
): PolicyActionResult {
  if (state.leaveRequests.some((r) => r.idempotencyKey === input.idempotencyKey)) {
    return { ok: true, duplicate: true, state, message: 'Duplicate leave request ignored (idempotent).' };
  }
  if (state.lifecycleState !== 'ACTIVE' && state.lifecycleState !== 'NOTICE_PERIOD') {
    return { ok: false, state, message: 'Active employment is required to submit leave requests.' };
  }
  const days = Math.max(0, Math.floor(input.days));
  if (days <= 0) {
    return { ok: false, state, message: 'Leave duration must be at least 1 day.' };
  }
  const jurisdictionId = state.activeContract?.jurisdictionId ?? 'GLOBAL-REF';
  const pack = getRulePackForJurisdiction(jurisdictionId);
  const balance = state.leaveBalances.find((b) => b.leaveType === input.leaveType);
  if (!balance) {
    return { ok: false, state, message: `Leave type ${input.leaveType} is not configured.` };
  }
  const available = balance.accruedDays - balance.usedDays - balance.pendingDays;
  if (!pack.leave.allowNegativeBalance && available < days) {
    return {
      ok: false,
      state,
      message: `Insufficient ${input.leaveType} leave balance (${available} days available, ${days} requested).`,
    };
  }
  const request: PlayerLeaveRequest = {
    requestId: `LVR-${String(state.leaveRequests.length + 1).padStart(4, '0')}`,
    idempotencyKey: input.idempotencyKey,
    leaveType: input.leaveType,
    startDateIso: input.startDateIso,
    endDateIso: input.endDateIso,
    days,
    reason: input.reason.trim() || 'Scheduled personal absence',
    status: 'SUBMITTED',
    submittedAt: nowMs,
    decidedAt: null,
    approverRole: null,
    decisionNote: '',
    auditTrail: [{ at: nowMs, actor: 'employee', action: 'SUBMITTED', note: `${days}d ${input.leaveType}` }],
  };

  // NOTE: pendingDays tracks reserved amount; usedDays only deducts on approval!
  const nextBalances = state.leaveBalances.map((b) =>
    b.leaveType === input.leaveType ? { ...b, pendingDays: b.pendingDays + days } : b
  );
  const nextState = enqueuePolicyOutboxCommand(
    {
      ...state,
      leaveBalances: nextBalances,
      leaveRequests: [request, ...state.leaveRequests],
      lastUpdatedAt: nowMs,
    },
    {
      idempotencyKey: input.idempotencyKey,
      commandType: 'WORKFORCE_LEAVE_REQUEST',
      payloadSummary: `${days}d ${input.leaveType} leave (${input.startDateIso})`,
      createdAt: nowMs,
    }
  );
  return { ok: true, state: nextState, message: `Leave request ${request.requestId} submitted for approval.` };
}

/**
 * Resolves a leave request interval against the authoritative Corporate Calendar Engine
 * (excludes weekends, confirmed public/corporate holidays, and detects overlapping requests).
 */
export function resolvePlayerLeaveCalendar(
  state: WorkforcePolicyState,
  target: Pick<PlayerLeaveRequest, 'requestId' | 'leaveType' | 'startDateIso' | 'endDateIso' | 'status'>
) {
  const jurisdictionId = state.activeContract?.jurisdictionId ?? 'GLOBAL-REF';
  const calendarId =
    jurisdictionId === 'ID-JKT' ? 'TXT-ID-JKT' : jurisdictionId === 'US' ? 'TXT-US' : 'TXT-GLOBAL';
  return LeaveCalendarService.resolveLeaveInterval(
    {
      requestId: target.requestId,
      leaveType: target.leaveType,
      startDate: target.startDateIso,
      endDate: target.endDateIso,
      status: target.status,
    },
    calendarId,
    state.leaveRequests.map((r) => ({
      requestId: r.requestId,
      leaveType: r.leaveType,
      startDate: r.startDateIso,
      endDate: r.endDateIso,
      status: r.status,
    }))
  );
}

export function decidePlayerLeaveRequest(
  state: WorkforcePolicyState,
  requestId: string,
  decision: 'APPROVED' | 'REJECTED' | 'CANCELLED',
  decisionNote: string,
  nowMs: number,
  approverRole = 'Line Manager / HR',
  approverId?: string
): PolicyActionResult {
  const target = state.leaveRequests.find((r) => r.requestId === requestId);
  if (!target) return { ok: false, state, message: 'Leave request not found.' };
  if (target.status !== 'SUBMITTED') {
    return { ok: false, state, message: `Leave request already resolved (${target.status}).` };
  }
  if (decision === 'APPROVED' && approverId && target.makerId && approverId === target.makerId) {
    return { ok: false, state, message: 'Segregation of duties violation: requester cannot self-approve leave.' };
  }

  const pack = getRulePackForJurisdiction(state.activeContract?.jurisdictionId);
  const nextBalances = state.leaveBalances.map((b) => {
    if (b.leaveType === target.leaveType) {
      const pendingDays = Math.max(0, b.pendingDays - target.days);
      const usedDays = decision === 'APPROVED' ? b.usedDays + target.days : b.usedDays;
      return { ...b, pendingDays, usedDays };
    }
    // UU 27/2026 Pasal 117-118: taking 5-year long rest offsets current-year annual leave
    if (
      decision === 'APPROVED' &&
      target.leaveType === 'long_rest' &&
      pack.leave.longRestOffsetsCurrentYearAnnualLeave &&
      b.leaveType === 'annual'
    ) {
      return { ...b, usedDays: b.accruedDays, pendingDays: 0 };
    }
    return b;
  });

  const nextRequests = state.leaveRequests.map((r) =>
    r.requestId === requestId
      ? {
          ...r,
          status: decision,
          decidedAt: nowMs,
          approverRole,
          decisionNote: decisionNote.trim(),
          auditTrail: [...r.auditTrail, { at: nowMs, actor: approverRole, action: decision, note: decisionNote.trim() }],
        }
      : r
  );

  return {
    ok: true,
    state: {
      ...state,
      leaveBalances: nextBalances,
      leaveRequests: nextRequests,
      lastUpdatedAt: nowMs,
    },
    message: `Leave request ${requestId} ${decision.toLowerCase()}.`,
  };
}

// ---------------------------------------------------------------------------
// E06 — Overtime Engine (consent + written order + jurisdictional caps)
// ---------------------------------------------------------------------------

export function computeOvertimeCompensation(
  contract: EmploymentContractRecord,
  hours: number
): { hourlyWageUsd: number; overtimePayUsd: number; citation: string } {
  const pack = getRulePackForJurisdiction(contract.jurisdictionId);
  const monthlyBasePlusFixed = contract.baseSalaryMonthlyUsd + contract.fixedAllowanceMonthlyUsd;
  const hourlyWageUsd = monthlyBasePlusFixed / pack.overtime.hourlyDivisor;
  const h = Math.max(0, hours);
  const firstHour = Math.min(1, h);
  const remaining = Math.max(0, h - 1);
  const rawPay =
    firstHour * hourlyWageUsd * pack.overtime.firstHourMultiplier +
    remaining * hourlyWageUsd * pack.overtime.subsequentHourMultiplier;
  return {
    hourlyWageUsd: wholeUsd(hourlyWageUsd),
    overtimePayUsd: wholeUsd(rawPay),
    citation: pack.overtime.citation.sourceRef,
  };
}

export function createDigitalOvertimeOrder(
  state: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    workDateIso: string;
    hoursRequested: number;
    reason: string;
  },
  nowMs: number
): PolicyActionResult {
  if (state.overtimeOrders.some((o) => o.idempotencyKey === input.idempotencyKey)) {
    return { ok: true, duplicate: true, state, message: 'Duplicate overtime order ignored (idempotent).' };
  }
  if (!state.activeContract || (state.lifecycleState !== 'ACTIVE' && state.lifecycleState !== 'NOTICE_PERIOD')) {
    return { ok: false, state, message: 'Active employment is required for overtime orders.' };
  }
  const pack = getRulePackForJurisdiction(state.activeContract.jurisdictionId);
  const collidesWithApprovedLeave = state.leaveRequests.some(
    (r) =>
      r.status === 'APPROVED' &&
      input.workDateIso >= r.startDateIso &&
      input.workDateIso <= r.endDateIso
  );
  if (collidesWithApprovedLeave) {
    return {
      ok: false,
      state,
      message: `Overtime order blocked: ${input.workDateIso} overlaps with an approved leave request.`,
    };
  }
  const hours = Math.max(0, input.hoursRequested);
  if (hours <= 0 || hours > pack.overtime.maxDailyHours) {
    return {
      ok: false,
      state,
      message: `Overtime must be between 1 and ${pack.overtime.maxDailyHours} hours per day in ${pack.id}.`,
    };
  }
  const existingWeeklyHours = state.overtimeOrders
    .filter((o) => o.status !== 'REJECTED')
    .slice(0, 7)
    .reduce((sum, o) => sum + o.hoursRequested, 0);
  if (existingWeeklyHours + hours > pack.overtime.maxWeeklyHours) {
    return {
      ok: false,
      state,
      message: `Weekly overtime cap (${pack.overtime.maxWeeklyHours}h) would be exceeded.`,
    };
  }
  const calc = computeOvertimeCompensation(state.activeContract, hours);
  const order: DigitalOvertimeOrder = {
    orderId: `OT-${String(state.overtimeOrders.length + 1).padStart(4, '0')}`,
    idempotencyKey: input.idempotencyKey,
    workDateIso: input.workDateIso,
    hoursRequested: hours,
    reason: input.reason.trim() || 'Operational peak coverage',
    issuedByManager: true,
    employeeConsented: false,
    managerApproved: false,
    calculatedHourlyWageUsd: calc.hourlyWageUsd,
    calculatedOvertimePayUsd: calc.overtimePayUsd,
    status: 'PENDING_CONSENT',
    payrollRunId: null,
    createdAt: nowMs,
    updatedAt: nowMs,
    ruleCitation: calc.citation,
  };
  return {
    ok: true,
    state: {
      ...state,
      overtimeOrders: [order, ...state.overtimeOrders],
      lastUpdatedAt: nowMs,
    },
    message: `Overtime order ${order.orderId} created; employee consent required before approval.`,
  };
}

export function consentToOvertimeOrder(
  state: WorkforcePolicyState,
  orderId: string,
  consented: boolean,
  nowMs: number
): PolicyActionResult {
  const order = state.overtimeOrders.find((o) => o.orderId === orderId);
  if (!order) return { ok: false, state, message: 'Overtime order not found.' };
  const nextOrders = state.overtimeOrders.map((o) =>
    o.orderId === orderId
      ? {
          ...o,
          employeeConsented: consented,
          status: consented ? ('PENDING_APPROVAL' as const) : ('REJECTED' as const),
          updatedAt: nowMs,
        }
      : o
  );
  const nextState = enqueuePolicyOutboxCommand(
    { ...state, overtimeOrders: nextOrders, lastUpdatedAt: nowMs },
    {
      idempotencyKey: `ot-consent:${orderId}:${consented ? 'yes' : 'no'}`,
      commandType: 'WORKFORCE_OVERTIME_CONSENT',
      payloadSummary: `Overtime ${orderId} consent=${consented}`,
      createdAt: nowMs,
    }
  );
  return {
    ok: true,
    state: nextState,
    message: consented
      ? `Employee consented to ${orderId}. Ready for manager approval.`
      : `Overtime order ${orderId} declined by employee.`,
  };
}

export function approveOvertimeOrder(
  state: WorkforcePolicyState,
  orderId: string,
  nowMs: number,
  approverId?: string
): PolicyActionResult {
  const order = state.overtimeOrders.find((o) => o.orderId === orderId);
  if (!order) return { ok: false, state, message: 'Overtime order not found.' };
  if (approverId && order.makerId && approverId === order.makerId) {
    return { ok: false, state, message: 'Segregation of duties violation: maker cannot self-approve overtime.' };
  }
  if (!order.employeeConsented) {
    return {
      ok: false,
      state,
      message: 'Overtime cannot be approved without explicit employee consent.',
    };
  }
  const nextOrders = state.overtimeOrders.map((o) =>
    o.orderId === orderId
      ? { ...o, managerApproved: true, approverId: approverId ?? o.approverId ?? null, status: 'APPROVED' as const, updatedAt: nowMs }
      : o
  );
  return {
    ok: true,
    state: { ...state, overtimeOrders: nextOrders, lastUpdatedAt: nowMs },
    message: `Overtime order ${orderId} approved ($${order.calculatedOvertimePayUsd.toLocaleString()} queued for payroll).`,
  };
}

// ---------------------------------------------------------------------------
// E07 — Total Compensation & Formal Payroll Pipeline
// ---------------------------------------------------------------------------

export function preparePayrollRun(
  state: WorkforcePolicyState,
  input: {
    periodKey: string;
    idempotencyKey: string;
    variableAllowanceUsd?: number;
    bonusUsd?: number;
    authorizedDeductionsUsd?: number;
    nonCashEquityUnits?: number;
  },
  nowMs: number
): PolicyActionResult {
  if (state.payrollRuns.some((r) => r.idempotencyKey === input.idempotencyKey || r.periodKey === input.periodKey)) {
    return { ok: true, duplicate: true, state, message: `Payroll run for ${input.periodKey} already exists (idempotent).` };
  }
  if (!state.activeContract) {
    return { ok: false, state, message: 'No active employment contract available for payroll calculation.' };
  }
  const pack = getRulePackForJurisdiction(state.activeContract.jurisdictionId);
  const eligibleOvertime = state.overtimeOrders.filter((o) => o.status === 'APPROVED' && !o.payrollRunId);
  const overtimePayUsd = eligibleOvertime.reduce((sum, o) => sum + o.calculatedOvertimePayUsd, 0);
  const baseSalaryUsd = wholeUsd(state.activeContract.baseSalaryMonthlyUsd);
  const fixedAllowanceUsd = wholeUsd(state.activeContract.fixedAllowanceMonthlyUsd);
  const variableAllowanceUsd = wholeUsd(input.variableAllowanceUsd ?? 0);
  const bonusUsd = wholeUsd(input.bonusUsd ?? 0);
  const grossCashUsd = baseSalaryUsd + fixedAllowanceUsd + variableAllowanceUsd + overtimePayUsd + bonusUsd;
  const statutoryDeductionsUsd = wholeUsd(
    grossCashUsd * (pack.wages.incomeTaxRate + pack.wages.socialContributionRate)
  );
  const authorizedDeductionsUsd = wholeUsd(input.authorizedDeductionsUsd ?? 0);
  const netPayUsd = Math.max(0, grossCashUsd - statutoryDeductionsUsd - authorizedDeductionsUsd);

  const run: PayrollRunRecord = {
    runId: `PR-${input.periodKey}-${String(state.payrollRuns.length + 1).padStart(2, '0')}`,
    periodKey: input.periodKey,
    idempotencyKey: input.idempotencyKey,
    jurisdictionId: state.activeContract.jurisdictionId,
    status: 'CALCULATED',
    baseSalaryUsd,
    fixedAllowanceUsd,
    variableAllowanceUsd,
    overtimePayUsd,
    bonusUsd,
    grossCashUsd,
    statutoryDeductionsUsd,
    authorizedDeductionsUsd,
    netPayUsd,
    nonCashEquityUnits: wholeUsd(input.nonCashEquityUnits ?? 0),
    unpaidLiabilityUsd: netPayUsd,
    fundingSource: 'CORPORATE_TREASURY',
    paymentReference: null,
    journalTransactionId: null,
    includedOvertimeOrderIds: eligibleOvertime.map((o) => o.orderId),
    createdAt: nowMs,
    updatedAt: nowMs,
    note: 'Calculated from contract + approved overtime; equity excluded from cash pay.',
  };
  return {
    ok: true,
    state: {
      ...state,
      payrollRuns: [run, ...state.payrollRuns],
      lastUpdatedAt: nowMs,
    },
    message: `Payroll ${run.runId} calculated (Net $${netPayUsd.toLocaleString()} whole USD).`,
  };
}

export function advancePayrollRunStatus(
  state: WorkforcePolicyState,
  runId: string,
  targetStatus: 'REVIEWED' | 'APPROVED',
  nowMs: number,
  approverId?: string
): PolicyActionResult {
  const run = state.payrollRuns.find((r) => r.runId === runId);
  if (!run) return { ok: false, state, message: 'Payroll run not found.' };
  if (targetStatus === 'APPROVED' && approverId && run.makerId && approverId === run.makerId) {
    return { ok: false, state, message: 'Segregation of duties violation: payroll preparer cannot self-approve.' };
  }
  if (targetStatus === 'REVIEWED' && run.status !== 'CALCULATED') {
    return { ok: false, state, message: `Cannot review payroll from status ${run.status}.` };
  }
  if (targetStatus === 'APPROVED' && run.status !== 'REVIEWED' && run.status !== 'CALCULATED') {
    return { ok: false, state, message: `Cannot approve payroll from status ${run.status}.` };
  }
  return {
    ok: true,
    state: {
      ...state,
      payrollRuns: state.payrollRuns.map((r) =>
        r.runId === runId ? { ...r, status: targetStatus, approverId: approverId ?? r.approverId ?? null, updatedAt: nowMs } : r
      ),
      lastUpdatedAt: nowMs,
    },
    message: `Payroll ${runId} moved to ${targetStatus}.`,
  };
}

/**
 * E07 — Immutable payroll reversal.
 * Never deletes or erases the posted payroll run; preserves original entry and marks reversal audit trail.
 */
export function reversePayrollRun(
  state: WorkforcePolicyState,
  runId: string,
  reason: string,
  nowMs: number
): PolicyActionResult & { reversedNetUsd: number; reversedGrossUsd: number } {
  const run = state.payrollRuns.find((r) => r.runId === runId);
  if (!run) {
    return { ok: false, state, message: 'Payroll run not found.', reversedNetUsd: 0, reversedGrossUsd: 0 };
  }
  if (run.status === 'REVERSED') {
    return { ok: true, duplicate: true, state, message: `Payroll ${runId} already reversed (idempotent).`, reversedNetUsd: 0, reversedGrossUsd: 0 };
  }
  if (run.status !== 'PAID' && run.status !== 'RECONCILED') {
    return { ok: false, state, message: `Only PAID or RECONCILED payroll runs can be reversed (current: ${run.status}).`, reversedNetUsd: 0, reversedGrossUsd: 0 };
  }
  const cleanReason = reason.trim() || 'Post-settlement correction reversal';
  const reversalEntry: PayrollRunRecord = {
    ...run,
    runId: `REV-${run.runId}`,
    idempotencyKey: `reversal:${run.runId}`,
    status: 'REVERSED',
    reversalOfRunId: run.runId,
    reversedAt: nowMs,
    reversalReason: cleanReason,
    unpaidLiabilityUsd: 0,
    note: `Immutable reversal entry for ${run.runId}: ${cleanReason}`,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
  return {
    ok: true,
    reversedNetUsd: run.netPayUsd,
    reversedGrossUsd: run.grossCashUsd,
    state: {
      ...state,
      payrollRuns: [
        reversalEntry,
        ...state.payrollRuns.map((r) =>
          r.runId === runId
            ? { ...r, status: 'REVERSED' as const, reversedAt: nowMs, reversalReason: cleanReason, updatedAt: nowMs }
            : r
        ),
      ],
      overtimeOrders: state.overtimeOrders.map((o) =>
        o.payrollRunId === runId ? { ...o, status: 'APPROVED' as const, payrollRunId: null, updatedAt: nowMs } : o
      ),
      revision: (state.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Payroll ${runId} reversed via immutable adjustment ${reversalEntry.runId}. Original record preserved.`,
  };
}

/**
 * Settles an approved payroll run ONLY if authorized corporate funding covers gross cash pay.
 * If unfunded: marks `FUNDING_FAILED`, preserves unpaid liability, and credits ZERO to Personal Savings.
 */
export function settlePayrollRun(
  state: WorkforcePolicyState,
  runId: string,
  availableCorporateFundingUsd: number,
  nowMs: number
): PolicyActionResult & { settledNetUsd: number; settledGrossUsd: number; funded: boolean } {
  const run = state.payrollRuns.find((r) => r.runId === runId);
  if (!run) {
    return { ok: false, state, message: 'Payroll run not found.', settledNetUsd: 0, settledGrossUsd: 0, funded: false };
  }
  if (run.status === 'PAID' || run.status === 'RECONCILED') {
    return {
      ok: true,
      duplicate: true,
      state,
      message: `Payroll ${runId} already paid (idempotent).`,
      settledNetUsd: 0,
      settledGrossUsd: 0,
      funded: true,
    };
  }
  if (run.status !== 'APPROVED' && run.status !== 'FUNDING_FAILED') {
    return {
      ok: false,
      state,
      message: 'Payroll must be APPROVED before payment execution.',
      settledNetUsd: 0,
      settledGrossUsd: 0,
      funded: false,
    };
  }

  const fundingUsd = wholeUsd(availableCorporateFundingUsd);
  if (fundingUsd < run.grossCashUsd) {
    const liabilityDelta = run.status === 'FUNDING_FAILED' ? 0 : run.netPayUsd;
    return {
      ok: false,
      funded: false,
      settledNetUsd: 0,
      settledGrossUsd: 0,
      state: {
        ...state,
        payrollLiabilityUsd: state.payrollLiabilityUsd + liabilityDelta,
        payrollRuns: state.payrollRuns.map((r) =>
          r.runId === runId
            ? {
                ...r,
                status: 'FUNDING_FAILED',
                note: `Insufficient corporate funding ($${fundingUsd.toLocaleString()} < $${r.grossCashUsd.toLocaleString()}). Liability preserved; zero personal credit posted.`,
                updatedAt: nowMs,
              }
            : r
        ),
        lastUpdatedAt: nowMs,
      },
      message: `Funding failed for ${runId}. Payroll liability retained; no money created.`,
    };
  }

  const paymentReference = `PAY-${run.runId}`;
  const journalTransactionId = `JNL-${run.runId}`;
  const prevLiabilityReduction = run.status === 'FUNDING_FAILED' ? run.netPayUsd : 0;

  return {
    ok: true,
    funded: true,
    settledNetUsd: run.netPayUsd,
    settledGrossUsd: run.grossCashUsd,
    state: {
      ...state,
      payrollLiabilityUsd: Math.max(0, state.payrollLiabilityUsd - prevLiabilityReduction),
      overtimeOrders: state.overtimeOrders.map((o) =>
        run.includedOvertimeOrderIds.includes(o.orderId)
          ? { ...o, status: 'PAID', payrollRunId: run.runId, updatedAt: nowMs }
          : o
      ),
      payrollRuns: state.payrollRuns.map((r) =>
        r.runId === runId
          ? {
              ...r,
              status: 'RECONCILED',
              unpaidLiabilityUsd: 0,
              paymentReference,
              journalTransactionId,
              note: 'Paid from corporate treasury and reconciled.',
              updatedAt: nowMs,
            }
          : r
      ),
      lastUpdatedAt: nowMs,
    },
    message: `Payroll ${runId} paid and reconciled ($${run.netPayUsd.toLocaleString()} net).`,
  };
}

// ---------------------------------------------------------------------------
// E08 & E09 — Performance & Competency-Based Promotion (Never USD / Exec Profile)
// ---------------------------------------------------------------------------

export function recordPerformanceReview(
  state: WorkforcePolicyState,
  input: {
    cadence: ReviewCadence;
    periodLabel: string;
    scores: Record<PerformanceDimensionId, number>;
    attendanceReliabilityScore: number;
    reviewerName?: string;
    notes?: string;
  },
  nowMs: number
): PolicyActionResult {
  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const cleanScores: Record<PerformanceDimensionId, number> = {
    output_delivery: clamp(input.scores.output_delivery),
    quality: clamp(input.scores.quality),
    // Attendance contributes to reliability_safety, never replaces full evaluation
    reliability_safety: clamp(
      input.scores.reliability_safety * 0.7 + clamp(input.attendanceReliabilityScore) * 0.3
    ),
    collaboration: clamp(input.scores.collaboration),
    competence: clamp(input.scores.competence),
    values_conduct: clamp(input.scores.values_conduct),
  };
  const weightedScore = Math.round(
    (Object.keys(PERFORMANCE_DIMENSION_WEIGHTS) as PerformanceDimensionId[]).reduce(
      (sum, key) => sum + cleanScores[key] * PERFORMANCE_DIMENSION_WEIGHTS[key],
      0
    )
  );
  // Performance points are strictly non-monetary indicators
  const performancePointsAwarded = Math.round(weightedScore * 0.5);

  const review: PerformanceReviewRecord = {
    reviewId: `REV-${String(state.performanceReviews.length + 1).padStart(4, '0')}`,
    cadence: input.cadence,
    periodLabel: input.periodLabel,
    scores: cleanScores,
    attendanceReliabilityScore: clamp(input.attendanceReliabilityScore),
    weightedScore,
    performancePointsAwarded,
    reviewerName: input.reviewerName ?? 'Operations Line Manager',
    notes: input.notes ?? '',
    createdAt: nowMs,
  };
  return {
    ok: true,
    state: {
      ...state,
      performanceReviews: [review, ...state.performanceReviews],
      lastUpdatedAt: nowMs,
    },
    message: `Performance review recorded (${weightedScore}/100, +${performancePointsAwarded} non-monetary points).`,
  };
}

export function evaluateAndPromoteEmployee(
  state: WorkforcePolicyState,
  input: {
    targetLevel: number;
    minWeightedScore?: number;
    reason: string;
    approverRole?: string;
  },
  nowMs: number
): PolicyActionResult {
  if (!state.activeContract || state.lifecycleState !== 'ACTIVE') {
    return { ok: false, state, message: 'Active employment is required for promotion.' };
  }
  const latestReview = state.performanceReviews[0];
  const minScore = input.minWeightedScore ?? 70;
  if (!latestReview || latestReview.weightedScore < minScore) {
    return {
      ok: false,
      state,
      message: `Promotion requires a performance review score ≥ ${minScore}/100 (attendance or money alone is insufficient).`,
    };
  }
  const nextLevel = Math.min(9, Math.max(state.activeContract.careerLevel + 1, input.targetLevel));
  const nextLevelMeta = getLevelMeta(nextLevel);
  const newBaseSalaryMonthlyUsd = DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL[nextLevel] ?? state.activeContract.baseSalaryMonthlyUsd;

  const promo: PromotionDecisionRecord = {
    promotionId: `PRM-${String(state.promotionHistory.length + 1).padStart(3, '0')}`,
    fromLevel: state.activeContract.careerLevel,
    toLevel: nextLevel,
    fromTitle: state.activeContract.positionTitle,
    toTitle: nextLevelMeta.title,
    newBaseSalaryMonthlyUsd,
    effectiveAt: nowMs,
    reason: input.reason.trim() || 'Competency and sustained performance review.',
    approverRole: input.approverRole ?? 'HR & Department Director',
    activatesExecutiveProfile: false,
  };
  const updatedContract: EmploymentContractRecord = {
    ...state.activeContract,
    careerLevel: nextLevel,
    positionTitle: nextLevelMeta.title,
    baseSalaryMonthlyUsd: newBaseSalaryMonthlyUsd,
    fixedAllowanceMonthlyUsd: wholeUsd(newBaseSalaryMonthlyUsd * 0.15),
    effectiveFrom: nowMs,
  };
  return {
    ok: true,
    state: {
      ...state,
      activeContract: updatedContract,
      contractHistory: [...state.contractHistory, updatedContract],
      promotionHistory: [promo, ...state.promotionHistory],
      lastUpdatedAt: nowMs,
    },
    message: `Promoted to ${promo.toTitle} (Level ${nextLevel}). Executive Profile remains gated by company creation.`,
  };
}

// ---------------------------------------------------------------------------
// E11 — Outside Business Disclosure & Conflict-of-Interest Engine (Green/Amber/Red)
// ---------------------------------------------------------------------------

export function classifyOutsideBusinessRisk(disclosure: Omit<OutsideBusinessDisclosure, 'disclosureId' | 'idempotencyKey' | 'submittedAt' | 'updatedAt'>): {
  riskTier: ConflictRiskTier;
  recusalRequired: boolean;
  reasons: string[];
  recommendedStatus: ConflictCaseRecord['status'];
} {
  const reasons: string[] = [];
  let riskTier: ConflictRiskTier = 'GREEN';
  let recusalRequired = false;

  if (disclosure.competesWithEmployer) {
    riskTier = 'RED';
    reasons.push('Business competes directly with TWENTY 8 core operations.');
  }
  if (disclosure.usesEmployerAssets) {
    riskTier = 'RED';
    reasons.push('Uses employer devices, data, software licenses, or confidential IP.');
  }
  if (disclosure.employerRelation === 'VENDOR' && disclosure.hasProcurementInfluence) {
    riskTier = 'RED';
    recusalRequired = true;
    reasons.push('Vendor relationship overlaps with employee procurement authority — mandatory recusal.');
  }
  if (riskTier !== 'RED') {
    if (disclosure.employerRelation === 'VENDOR' || disclosure.employerRelation === 'CUSTOMER' || disclosure.employerRelation === 'PARTNER') {
      riskTier = 'AMBER';
      recusalRequired = true;
      reasons.push(`Commercial link with employer (${disclosure.employerRelation}) requires documented controls.`);
    }
    if (disclosure.weeklyHours > 20 && disclosure.role !== 'PASSIVE_INVESTOR') {
      riskTier = 'AMBER';
      reasons.push(`Active management load (${disclosure.weeklyHours}h/wk) requires fatigue & schedule check.`);
    }
  }

  if (reasons.length === 0) {
    reasons.push('Non-competing outside business with no employer asset overlap or vendor conflict.');
  }

  const recommendedStatus: ConflictCaseRecord['status'] =
    riskTier === 'RED'
      ? recusalRequired
        ? 'RECUSAL'
        : 'PROHIBITED'
      : riskTier === 'AMBER'
        ? 'CLEARED_WITH_CONTROLS'
        : 'CLEARED';

  return { riskTier, recusalRequired, reasons, recommendedStatus };
}

export function submitOutsideBusinessDisclosure(
  state: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    entityId: string;
    entityName: string;
    industry: string;
    ownershipPct: number;
    role: OutsideBusinessRole;
    weeklyHours: number;
    employerRelation: EmployerRelationshipKind;
    hasProcurementInfluence: boolean;
    usesEmployerAssets: boolean;
    competesWithEmployer: boolean;
    proposedMitigation: string;
  },
  nowMs: number
): PolicyActionResult {
  if (state.disclosures.some((d) => d.idempotencyKey === input.idempotencyKey)) {
    return { ok: true, duplicate: true, state, message: 'Duplicate outside business disclosure ignored.' };
  }
  const disclosureId = `OBD-${String(state.disclosures.length + 1).padStart(4, '0')}`;
  const disclosure: OutsideBusinessDisclosure = {
    disclosureId,
    ...input,
    ownershipPct: Math.max(0, Math.min(100, input.ownershipPct)),
    weeklyHours: Math.max(0, input.weeklyHours),
    submittedAt: nowMs,
    updatedAt: nowMs,
  };
  const assessment = classifyOutsideBusinessRisk(input);
  const conflictCase: ConflictCaseRecord = {
    caseId: `COI-${String(state.conflictCases.length + 1).padStart(4, '0')}`,
    disclosureId,
    entityName: disclosure.entityName,
    riskTier: assessment.riskTier,
    status: assessment.recommendedStatus,
    reasons: assessment.reasons,
    recusalRequired: assessment.recusalRequired,
    mitigationNotes: disclosure.proposedMitigation.trim() || 'Maintain strict ledger, schedule, and asset separation.',
    reviewerRole: assessment.riskTier === 'RED' ? 'Legal / Ethics / Compliance' : 'Line Manager / HR',
    reviewedAt: nowMs,
    nextReviewDateIso: addDaysIso(nowMs, assessment.riskTier === 'GREEN' ? 365 : 90),
    history: [
      {
        at: nowMs,
        status: assessment.recommendedStatus,
        note: `${assessment.riskTier}: ${assessment.reasons[0]}`,
      },
    ],
  };

  const nextState = enqueuePolicyOutboxCommand(
    {
      ...state,
      disclosures: [disclosure, ...state.disclosures],
      conflictCases: [conflictCase, ...state.conflictCases],
      lastUpdatedAt: nowMs,
    },
    {
      idempotencyKey: input.idempotencyKey,
      commandType: 'WORKFORCE_OUTSIDE_BUSINESS_DISCLOSURE',
      payloadSummary: `${disclosure.entityName} (${assessment.riskTier} -> ${assessment.recommendedStatus})`,
      createdAt: nowMs,
    }
  );
  return {
    ok: true,
    state: nextState,
    message: `Disclosure ${disclosureId} assessed as ${assessment.riskTier} (${assessment.recommendedStatus}).`,
  };
}

/**
 * Case B: Re-opens an existing cleared business conflict case when that business
 * bids to supply TWENTY 8 while the employee holds procurement influence.
 */
export function reopenConflictForVendorBid(
  state: WorkforcePolicyState,
  entityId: string,
  hasProcurementInfluence: boolean,
  nowMs: number
): PolicyActionResult {
  const disclosure = state.disclosures.find((d) => d.entityId === entityId);
  if (!disclosure) {
    return { ok: false, state, message: 'No existing outside business disclosure found for this entity.' };
  }
  const updatedDisclosure: OutsideBusinessDisclosure = {
    ...disclosure,
    employerRelation: 'VENDOR',
    hasProcurementInfluence,
    updatedAt: nowMs,
  };
  const reassessment = classifyOutsideBusinessRisk(updatedDisclosure);

  const nextConflictCases = state.conflictCases.map((c) =>
    c.disclosureId === disclosure.disclosureId
      ? {
          ...c,
          riskTier: reassessment.riskTier,
          status: reassessment.recommendedStatus,
          reasons: reassessment.reasons,
          recusalRequired: reassessment.recusalRequired,
          reviewerRole: 'Legal / Ethics / Compliance',
          reviewedAt: nowMs,
          nextReviewDateIso: addDaysIso(nowMs, 30),
          history: [
            ...c.history,
            {
              at: nowMs,
              status: reassessment.recommendedStatus,
              note: 'Re-opened due to vendor bid to TWENTY 8; procurement recusal enforced.',
            },
          ],
        }
      : c
  );

  return {
    ok: true,
    state: {
      ...state,
      disclosures: state.disclosures.map((d) => (d.disclosureId === disclosure.disclosureId ? updatedDisclosure : d)),
      conflictCases: nextConflictCases,
      lastUpdatedAt: nowMs,
    },
    message: `Conflict case re-opened as ${reassessment.riskTier} (${reassessment.recommendedStatus}).`,
  };
}

// ---------------------------------------------------------------------------
// E12 — Restaurant Operating Modes & Accounting Waterfall
// ---------------------------------------------------------------------------

export function setRestaurantOperatingMode(
  state: WorkforcePolicyState,
  entityId: string,
  operatingMode: RestaurantOperatingMode,
  retainedEarningsReservePct = 20,
  nowMs = Date.now()
): PolicyActionResult {
  const preset = RESTAURANT_OPERATING_MODE_PRESETS[operatingMode];
  const config: RestaurantOperatingConfig = {
    entityId,
    operatingMode,
    managerMonthlyCostUsd: preset.managerMonthlyCostUsd,
    retainedEarningsReservePct: Math.max(0, Math.min(90, Math.round(retainedEarningsReservePct))),
    ownerWeeklyHours: preset.ownerWeeklyHours,
    staffingHeadcount: preset.staffingHeadcount,
    updatedAt: nowMs,
  };
  return {
    ok: true,
    state: {
      ...state,
      restaurantConfigs: {
        ...state.restaurantConfigs,
        [entityId]: config,
      },
      lastUpdatedAt: nowMs,
    },
    message: `Restaurant mode switched to ${preset.label}.`,
  };
}

export function computeRestaurantWaterfall(params: {
  entityId: string;
  operatingMode: RestaurantOperatingMode;
  salesRevenueUsd: number;
  cogsRatio?: number;
  baseStaffPayrollUsd?: number;
  otherOpexUsd?: number;
  taxRate?: number;
  retainedEarningsReservePct?: number;
  requestedDistributionUsd?: number;
  availableRestaurantCashUsd?: number;
}): RestaurantWaterfallSnapshot {
  const preset = RESTAURANT_OPERATING_MODE_PRESETS[params.operatingMode];
  const salesRevenueUsd = wholeUsd(params.salesRevenueUsd);
  const cogsUsd = wholeUsd(salesRevenueUsd * (params.cogsRatio ?? 0.32));
  const staffPayrollUsd = wholeUsd((params.baseStaffPayrollUsd ?? 6000) + preset.managerMonthlyCostUsd);
  const operatingExpenseUsd = wholeUsd(params.otherOpexUsd ?? salesRevenueUsd * 0.14);
  const preTaxProfit = salesRevenueUsd - cogsUsd - staffPayrollUsd - operatingExpenseUsd;
  const taxesAndObligationsUsd = preTaxProfit > 0 ? wholeUsd(preTaxProfit * (params.taxRate ?? 0.15)) : 0;
  const netProfitUsd = preTaxProfit - taxesAndObligationsUsd;
  const operatingLoss = netProfitUsd < 0;
  const reservePct = Math.max(0, Math.min(90, params.retainedEarningsReservePct ?? 20)) / 100;
  const retainedEarningsUsd = netProfitUsd > 0 ? wholeUsd(netProfitUsd * reservePct) : 0;
  const distributableProfitUsd = netProfitUsd > 0 ? Math.max(0, netProfitUsd - retainedEarningsUsd) : 0;
  const requested = wholeUsd(params.requestedDistributionUsd ?? 0);
  const cashCap =
    params.availableRestaurantCashUsd !== undefined
      ? wholeUsd(params.availableRestaurantCashUsd)
      : distributableProfitUsd;
  // Owner distribution can NEVER exceed distributable profit OR available restaurant cash liquidity
  const ownerDistributionAuthorizedUsd = Math.min(requested, distributableProfitUsd, cashCap);

  return {
    entityId: params.entityId,
    operatingMode: params.operatingMode,
    salesRevenueUsd,
    cogsUsd,
    staffPayrollUsd,
    operatingExpenseUsd,
    taxesAndObligationsUsd,
    netProfitUsd,
    retainedEarningsUsd,
    distributableProfitUsd,
    availableCashCapUsd: cashCap,
    operatingLoss,
    ownerDistributionAuthorizedUsd,
  };
}

// ---------------------------------------------------------------------------
// E13 — Resignation, PKWT Legal Gate & Business Continuity
// ---------------------------------------------------------------------------

export function submitResignationCase(
  state: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    reason: string;
    requestedExitAt?: number;
    requestEarlyRelease?: boolean;
  },
  nowMs: number
): PolicyActionResult {
  if (state.resignationCases.some((r) => r.idempotencyKey === input.idempotencyKey)) {
    return { ok: true, duplicate: true, state, message: 'Duplicate resignation submission ignored (idempotent).' };
  }
  if (state.lifecycleState === 'PREHIRE' || state.lifecycleState === 'OFFERED' || state.lifecycleState === 'ACCEPTED') {
    return withdrawOfferBeforeStart(state, input.reason, nowMs);
  }
  if (state.lifecycleState !== 'ACTIVE') {
    return { ok: false, state, message: `Resignation cannot be submitted from status ${state.lifecycleState}.` };
  }
  const contract = state.activeContract;
  const contractType: EmploymentContractType = contract?.contractType ?? 'PKWTT';
  const pack = getRulePackForJurisdiction(contract?.jurisdictionId);
  const noticeDaysRequired = contract?.noticeDays ?? pack.contracts.defaultNoticeDays;
  const requestedExitAt = input.requestedExitAt ?? nowMs + (input.requestEarlyRelease ? 0 : noticeDaysRequired * 86_400_000);
  const minEffectiveAt = nowMs + noticeDaysRequired * 86_400_000;

  let kind: ResignationKind = 'PKWTT_RESIGNATION';
  let legalReviewRequired = false;
  let legalReviewNote: string | null = null;

  if (contractType === 'PKWT' && pack.contracts.pkwtEarlyExitLegalReviewRequired) {
    kind = 'PKWT_EARLY_TERMINATION';
    legalReviewRequired = true;
    legalReviewNote = 'UU 27/2026 Pasal 90 requires Legal review of early PKWT termination (no auto-penalty calculated).';
  } else if (input.requestEarlyRelease || requestedExitAt < minEffectiveAt) {
    kind = 'MUTUAL_SEPARATION';
    legalReviewNote = 'Requested exit precedes standard notice window; written early-release approval required.';
  }

  const annualBalance = state.leaveBalances.find((b) => b.leaveType === 'annual');
  const unusedAnnualDays = Math.max(0, (annualBalance?.accruedDays ?? 0) - (annualBalance?.usedDays ?? 0));
  const dailyWage = (contract?.baseSalaryMonthlyUsd ?? 2400) / 22;
  const finalSettlementUsd = wholeUsd(unusedAnnualDays * dailyWage);

  const resignationCase: ResignationCaseRecord = {
    caseId: `RSG-${String(state.resignationCases.length + 1).padStart(4, '0')}`,
    idempotencyKey: input.idempotencyKey,
    kind,
    contractType,
    reason: input.reason.trim() || 'Voluntary career transition',
    submittedAt: nowMs,
    requestedExitAt,
    effectiveExitAt: input.requestEarlyRelease ? requestedExitAt : Math.max(requestedExitAt, minEffectiveAt),
    noticeDaysRequired,
    serviceBondActive: contract?.serviceBondActive ?? false,
    legalReviewRequired,
    legalReviewNote,
    earlyReleaseStatus: input.requestEarlyRelease ? 'PENDING' : 'NOT_REQUESTED',
    earlyReleaseDecisionNote: null,
    checklist: {
      handoverCompleted: false,
      assetsReturned: false,
      accessRevoked: false,
      finalSettlementPrepared: true,
    },
    finalSettlementUsd,
    status: legalReviewRequired ? 'LEGAL_REVIEW' : 'NOTICE_PERIOD',
    preservesPrivateAssets: true,
    updatedAt: nowMs,
  };

  const nextState = enqueuePolicyOutboxCommand(
    {
      ...state,
      lifecycleState: 'NOTICE_PERIOD',
      resignationCases: [resignationCase, ...state.resignationCases],
      lastUpdatedAt: nowMs,
    },
    {
      idempotencyKey: input.idempotencyKey,
      commandType: 'WORKFORCE_RESIGNATION_SUBMITTED',
      payloadSummary: `${resignationCase.kind} (${resignationCase.caseId})`,
      createdAt: nowMs,
    }
  );
  return {
    ok: true,
    state: nextState,
    message: legalReviewRequired
      ? `Resignation ${resignationCase.caseId} queued for PKWT Legal Review. Private businesses remain active.`
      : `Resignation ${resignationCase.caseId} entered NOTICE_PERIOD (${noticeDaysRequired}d). Private businesses remain active.`,
  };
}

export function decideEarlyRelease(
  state: WorkforcePolicyState,
  caseId: string,
  approved: boolean,
  decisionNote: string,
  nowMs: number
): PolicyActionResult {
  const target = state.resignationCases.find((r) => r.caseId === caseId);
  if (!target) return { ok: false, state, message: 'Resignation case not found.' };
  const nextCases = state.resignationCases.map((r) =>
    r.caseId === caseId
      ? {
          ...r,
          earlyReleaseStatus: approved ? ('APPROVED' as const) : ('REJECTED' as const),
          earlyReleaseDecisionNote: decisionNote.trim(),
          effectiveExitAt: approved ? r.requestedExitAt : r.submittedAt + r.noticeDaysRequired * 86_400_000,
          status: approved ? ('OFFBOARDING' as const) : ('NOTICE_PERIOD' as const),
          updatedAt: nowMs,
        }
      : r
  );
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: approved ? 'OFFBOARDING' : 'NOTICE_PERIOD',
      resignationCases: nextCases,
      lastUpdatedAt: nowMs,
    },
    message: approved
      ? `Early release approved for ${caseId}. Proceed to offboarding checklist.`
      : `Early release rejected for ${caseId}; standard notice period applies.`,
  };
}

export function completeOffboardingAndFinalize(
  state: WorkforcePolicyState,
  caseId: string,
  nowMs: number
): PolicyActionResult {
  const target = state.resignationCases.find((r) => r.caseId === caseId);
  if (!target) return { ok: false, state, message: 'Resignation case not found.' };
  const nextCases = state.resignationCases.map((r) =>
    r.caseId === caseId
      ? {
          ...r,
          checklist: {
            handoverCompleted: true,
            assetsReturned: true,
            accessRevoked: true,
            finalSettlementPrepared: true,
          },
          status: 'COMPLETED' as const,
          updatedAt: nowMs,
        }
      : r
  );
  // Explicit negative causal invariant: Restaurant ownership, Personal Savings,
  // Investments, and historical ledgers are NEVER modified here.
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: 'RESIGNED',
      resignationCases: nextCases,
      lastUpdatedAt: nowMs,
    },
    message: `Offboarding completed (${caseId}). Employment is RESIGNED; all private assets and businesses remain active.`,
  };
}

/**
 * E13 — Withdraws a pending resignation request during NOTICE_PERIOD or LEGAL_REVIEW
 * without deleting the historical case record.
 */
export function withdrawResignationRequest(
  state: WorkforcePolicyState,
  caseId: string,
  reason: string,
  nowMs: number
): PolicyActionResult {
  const target = state.resignationCases.find((r) => r.caseId === caseId);
  if (!target) return { ok: false, state, message: 'Resignation case not found.' };
  if (target.status === 'COMPLETED' || target.status === 'WITHDRAWN') {
    return { ok: false, state, message: `Resignation case ${caseId} cannot be withdrawn from status ${target.status}.` };
  }
  const cleanReason = reason.trim() || 'Employee withdrew resignation notice prior to effective exit date.';
  return {
    ok: true,
    state: {
      ...state,
      lifecycleState: 'ACTIVE',
      resignationCases: state.resignationCases.map((r) =>
        r.caseId === caseId
          ? {
              ...r,
              status: 'WITHDRAWN' as const,
              earlyReleaseDecisionNote: cleanReason,
              updatedAt: nowMs,
            }
          : r
      ),
      revision: (state.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Resignation ${caseId} withdrawn. Employment restored to ACTIVE; case archived for audit.`,
  };
}

// ---------------------------------------------------------------------------
// E10 — Consolidated Multiple Income Aggregator (Read-Only, Separate Ledgers)
// ---------------------------------------------------------------------------

export function buildPlayerEconomicIncomeSummary(params: {
  personalSavingsUsd: number;
  transactions: ReadonlyArray<{ sourceType: string; direction: string; amountUsd: number }>;
  restaurantGrossRevenueUsd: number;
  restaurantDistributableProfitUsd: number;
  executiveProfileEligible: boolean;
}): PlayerEconomicIncomeSummary {
  let employmentSalaryReceivedUsd = 0;
  let ownerSalaryReceivedUsd = 0;
  let ownerDividendReceivedUsd = 0;
  let ownerDrawReceivedUsd = 0;
  let freelanceIncomeReceivedUsd = 0;
  let creatorIncomeReceivedUsd = 0;

  for (const tx of params.transactions) {
    if (tx.direction !== 'credit') continue;
    const amt = wholeUsd(tx.amountUsd);
    switch (tx.sourceType) {
      case 'txt-payroll':
        employmentSalaryReceivedUsd += amt;
        break;
      case 'owner-salary':
        ownerSalaryReceivedUsd += amt;
        break;
      case 'owner-dividend':
      case 'restaurant-distribution':
        ownerDividendReceivedUsd += amt;
        break;
      case 'owner-draw':
        ownerDrawReceivedUsd += amt;
        break;
      case 'freelance-payout':
        freelanceIncomeReceivedUsd += amt;
        break;
      case 'creator-payout':
        creatorIncomeReceivedUsd += amt;
        break;
      default:
        break;
    }
  }

  return {
    personalSavingsUsd: wholeUsd(params.personalSavingsUsd),
    employmentSalaryReceivedUsd,
    ownerSalaryReceivedUsd,
    ownerDividendReceivedUsd,
    ownerDrawReceivedUsd,
    freelanceIncomeReceivedUsd,
    creatorIncomeReceivedUsd,
    restaurantGrossRevenueUsd: wholeUsd(params.restaurantGrossRevenueUsd),
    restaurantDistributableProfitUsd: wholeUsd(params.restaurantDistributableProfitUsd),
    // NOTE: Restaurant gross revenue is intentionally EXCLUDED from personal income!
    totalRecognizedPersonalIncomeUsd:
      employmentSalaryReceivedUsd +
      ownerSalaryReceivedUsd +
      ownerDividendReceivedUsd +
      ownerDrawReceivedUsd +
      freelanceIncomeReceivedUsd +
      creatorIncomeReceivedUsd,
    ledgersSeparated: true,
    executiveProfileEligible: params.executiveProfileEligible,
  };
}

// ---------------------------------------------------------------------------
// Offline-First Command Outbox (aligned to existing Supabase RPCs)
// ---------------------------------------------------------------------------

export function enqueuePolicyOutboxCommand(
  state: WorkforcePolicyState,
  input: Omit<PolicyOutboxCommand, 'commandId' | 'syncStatus'>
): WorkforcePolicyState {
  if (state.outbox.some((cmd) => cmd.idempotencyKey === input.idempotencyKey)) {
    return state;
  }
  const cmd: PolicyOutboxCommand = {
    commandId: `CMD-${String(state.outbox.length + 1).padStart(5, '0')}`,
    idempotencyKey: input.idempotencyKey,
    commandType: input.commandType,
    payloadSummary: input.payloadSummary,
    createdAt: input.createdAt,
    syncStatus: 'PENDING_SYNC',
  };
  return {
    ...state,
    outbox: [cmd, ...state.outbox].slice(0, 200),
  };
}

export function markOutboxCommandSynced(
  state: WorkforcePolicyState,
  idempotencyKey: string
): WorkforcePolicyState {
  return {
    ...state,
    outbox: state.outbox.map((cmd) =>
      cmd.idempotencyKey === idempotencyKey ? { ...cmd, syncStatus: 'SYNCED' } : cmd
    ),
  };
}
