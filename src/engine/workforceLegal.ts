import {
  add,
  div,
  eq,
  fromNumber,
  gt,
  gte,
  min,
  mul,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  ONE,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP } from './data/industries';
import { JOB_ROLES, getBusinessAssignedWorkers } from './workforce';
import {
  createInitialWorkforceManagementState,
  getCurrentWorkforceDay,
  getWorkforceActiveLeaveCount,
  getWorkforceAbsentCount,
  normalizeWorkforceLegalComplianceState,
} from './workforceManagement';
import { postSimpleJournal } from './regulatory/accounting';
import type {
  GameState,
  WorkforceBusinessSchedule,
  WorkforceLegalComplianceState,
  WorkforceWageContract,
} from './types';

export const INDONESIA_LABOR_RULES = {
  jurisdictionId: 'ID',
  reference: 'UU 27/2026 Pasal 115, 116, 118; PP 35/2021 sepanjang tidak bertentangan',
  weeklyHours: 40,
  fiveDayDailyHours: 8,
  sixDayDailyHours: 7,
  overtimeDailyLimitHours: 4,
  overtimeWeeklyLimitHours: 18,
  restAfterContinuousMinutes: 240,
  minimumRestMinutes: 30,
  annualLeaveDays: 12,
  annualLeaveQualifyingDays: 365,
  overtimeHourlyDivisor: 173,
  firstOvertimeHourMultiplier: 1.5,
  subsequentOvertimeHourMultiplier: 2,
} as const;

export interface WorkforceLegalActionResult {
  state: GameState;
  ok: boolean;
  message: string;
}

export interface WorkforceWageContractInput {
  businessId: string;
  roleId: string;
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
}

export interface WorkforceOvertimeOrderInput {
  businessId: string;
  roleId: string;
  employeeCount: BigNum;
  hours: number;
  employerOrderReference: string;
  employeeConsent: boolean;
  employeeId?: string;
}

export interface WorkforceRestBreakInput {
  businessId: string;
  roleId: string;
  employeeCount: BigNum;
  continuousWorkMinutes: number;
  breakMinutes: number;
}

const legalKey = (businessId: string, roleId: string) => businessId + '::' + roleId;
const timestampFor = (state: GameState) =>
  state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;

function currentLegalState(state: GameState): WorkforceLegalComplianceState {
  return normalizeWorkforceLegalComplianceState(
    state.workforceManagement?.legalCompliance
  );
}

function withLegalState(
  state: GameState,
  legalCompliance: WorkforceLegalComplianceState
): GameState {
  const workforceManagement = state.workforceManagement ?? createInitialWorkforceManagementState();
  return {
    ...state,
    workforceManagement: { ...workforceManagement, legalCompliance },
  };
}

export function getWorkforceScheduledWeeklyHours(schedule: WorkforceBusinessSchedule): number {
  if (schedule.workDaysPerWeek === 6) {
    return (schedule.hoursPerShift * 5) + (schedule.shortDayHours ?? Math.max(1, Math.min(schedule.hoursPerShift, 40 - schedule.hoursPerShift * 5)));
  }
  return schedule.hoursPerShift * schedule.workDaysPerWeek;
}

/** Returns a user-facing validation reason. Indonesia uses the statutory 5- or 6-day pattern. */
export function validateWorkforceBusinessSchedule(schedule: WorkforceBusinessSchedule): string | null {
  if (![1, 2, 3].includes(schedule.shiftsPerDay)) return 'Shifts per day must be between one and three.';
  if (![5, 6, 7].includes(schedule.workDaysPerWeek)) return 'Work days per week must be between five and seven.';
  if (!Number.isFinite(schedule.hoursPerShift) || schedule.hoursPerShift < 1 || schedule.hoursPerShift > 12) {
    return 'Hours per shift must be a finite value between one and twelve.';
  }
  if (!Number.isFinite(schedule.shiftStartHour) || schedule.shiftStartHour < 0 || schedule.shiftStartHour > 23) {
    return 'Shift start hour must be between 00:00 and 23:00.';
  }
  if (schedule.shiftsPerDay * schedule.hoursPerShift > 24) {
    return 'Combined daily shift coverage cannot exceed 24 hours.';
  }

  const jurisdictionId = schedule.jurisdictionId ?? INDONESIA_LABOR_RULES.jurisdictionId;
  if (jurisdictionId === INDONESIA_LABOR_RULES.jurisdictionId) {
    if (schedule.workDaysPerWeek === 5 && schedule.hoursPerShift > INDONESIA_LABOR_RULES.fiveDayDailyHours) {
      return 'Indonesia: the normal five-day schedule cannot exceed eight hours per day.';
    }
    if (schedule.workDaysPerWeek === 6 && schedule.hoursPerShift > INDONESIA_LABOR_RULES.sixDayDailyHours) {
      return 'Indonesia: the normal six-day schedule cannot exceed seven hours per day.';
    }
    if (schedule.workDaysPerWeek === 7) {
      return 'Indonesia: the standard workweek must use five or six workdays.';
    }
    const weeklyHours = getWorkforceScheduledWeeklyHours(schedule);
    if (weeklyHours > INDONESIA_LABOR_RULES.weeklyHours) {
      return 'Indonesia: normal scheduled working time cannot exceed 40 hours per week.';
    }
    if (schedule.workDaysPerWeek === 6) {
      const shortDayHours = schedule.shortDayHours ?? 5;
      if (!Number.isFinite(shortDayHours) || shortDayHours < 1 || shortDayHours > schedule.hoursPerShift) {
        return 'The six-day pattern requires one shorter working day.';
      }
    }
  }
  return null;
}

export function getWorkforceWageContract(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string,
  roleId: string
): WorkforceWageContract | null {
  const legal = normalizeWorkforceLegalComplianceState(state.workforceManagement?.legalCompliance);
  return legal.wageContracts[legalKey(businessId, roleId)] ?? null;
}

/**
 * PP 35/2021 Pasal 32: hourly overtime base is 1/173 of monthly wage.
 * Where non-fixed allowance exists and base + fixed allowances are below 75%
 * of total monthly wage, use 75% of total monthly wage as the overtime base.
 */
export function getWorkforceOvertimeHourlyWage(contract: WorkforceWageContract): BigNum {
  const fixedComponent = add(contract.monthlyBaseWage, contract.monthlyFixedAllowances);
  const totalWage = add(fixedComponent, contract.monthlyVariableAllowances);
  const variableComponentExists = gt(contract.monthlyVariableAllowances, ZERO);
  const fixedRatioBelow75 = variableComponentExists &&
    toFiniteRatio(fixedComponent, totalWage) < 0.75;
  const overtimeMonthlyBasis = fixedRatioBelow75 ? mulScalar(totalWage, 0.75) : fixedComponent;
  return div(overtimeMonthlyBasis, fromNumber(INDONESIA_LABOR_RULES.overtimeHourlyDivisor));
}

function toFiniteRatio(numerator: BigNum, denominator: BigNum): number {
  if (!gt(denominator, ZERO)) return 0;
  const ratio = div(numerator, denominator);
  return toNumberClamped(ratio);
}

/** Weekday overtime: first hour 1.5x; each following hour 2x. */
export function calculateWorkforceOvertimePay(
  hourlyWage: BigNum,
  hours: number,
  employeeCount: BigNum
): BigNum {
  if (!gt(hourlyWage, ZERO) || !gt(employeeCount, ZERO) || !Number.isFinite(hours) || hours <= 0 || hours > 4) {
    return ZERO;
  }
  const firstHour = Math.min(1, hours) * INDONESIA_LABOR_RULES.firstOvertimeHourMultiplier;
  const followingHours = Math.max(0, hours - 1) * INDONESIA_LABOR_RULES.subsequentOvertimeHourMultiplier;
  return mul(mulScalar(hourlyWage, firstHour + followingHours), employeeCount);
}

/** New hires receive a verified start date; historical cohorts must be verified with evidence. */
export function addWorkforceEmploymentCohort(
  state: GameState,
  businessId: string,
  roleId: string,
  employeeCount: BigNum,
  startedDay = getCurrentWorkforceDay(state)
): GameState {
  if (!gt(employeeCount, ZERO)) return state;
  const legal = currentLegalState(state);
  const sequence = legal.nextEmploymentSequence;
  const cohort = {
    id: 'workforce-employment-' + sequence,
    businessId,
    roleId,
    employeeCount,
    startedDay: Math.max(0, Math.floor(startedDay)),
    tenureVerified: true,
  };
  return withLegalState(state, {
    ...legal,
    employmentCohorts: [...legal.employmentCohorts, cohort].slice(-5000),
    nextEmploymentSequence: sequence + 1,
  });
}

/**
 * Headcount reductions are not tied to named employees in the current cohort model.
 * Rather than guessing which individuals remained employed, invalidate tenure proof
 * for the affected role so an administrator must re-attest the surviving cohort.
 */
export function invalidateWorkforceEmploymentTenure(
  state: GameState,
  businessId: string,
  roleId: string
): GameState {
  const legal = currentLegalState(state);
  if (!legal.employmentCohorts.some((item) =>
    item.businessId === businessId && item.roleId === roleId && item.tenureVerified
  )) return state;
  return withLegalState(state, {
    ...legal,
    employmentCohorts: legal.employmentCohorts.map((item) =>
      item.businessId === businessId && item.roleId === roleId
        ? { ...item, tenureVerified: false, evidenceReference: undefined }
        : item
    ),
  });
}

export function getWorkforceAnnualLeaveEligibleCount(
  state: Pick<GameState, 'workforceManagement' | 'workforce'>,
  businessId: string,
  roleId: string,
  asOfDay: number
): BigNum {
  const legal = normalizeWorkforceLegalComplianceState(state.workforceManagement?.legalCompliance);
  const eligible = legal.employmentCohorts.reduce((total, cohort) => {
    if (
      cohort.businessId !== businessId ||
      cohort.roleId !== roleId ||
      !cohort.tenureVerified ||
      asOfDay - cohort.startedDay < INDONESIA_LABOR_RULES.annualLeaveQualifyingDays
    ) return total;
    return add(total, cohort.employeeCount);
  }, ZERO);
  const assigned = state.workforce.assignments[businessId]?.[roleId] ?? ZERO;
  return min(eligible, assigned);
}

/** Attests a prior employment start date for legacy cohorts; an evidence reference is mandatory. */
export function verifyWorkforceEmploymentTenure(
  state: GameState,
  businessId: string,
  roleId: string,
  employeeCount: BigNum,
  employmentStartDay: number,
  evidenceReference: string
): WorkforceLegalActionResult {
  const business = state.businesses[businessId];
  const assigned = getBusinessAssignedWorkers(state, businessId)[roleId] ?? ZERO;
  if (!business || business.owned <= 0 || !JOB_ROLES[roleId] || !gt(employeeCount, ZERO) || !gte(assigned, employeeCount)) {
    return { state, ok: false, message: 'The business, role or employee headcount is invalid.' };
  }
  const currentDay = getCurrentWorkforceDay(state);
  const startDay = Math.floor(employmentStartDay);
  const reference = evidenceReference.trim();
  if (!Number.isFinite(startDay) || startDay < 0 || startDay > currentDay || reference.length < 3) {
    return { state, ok: false, message: 'Enter a valid employment start day and an evidence reference.' };
  }

  const legal = currentLegalState(state);
  const covered = legal.employmentCohorts
    .filter((item) => item.businessId === businessId && item.roleId === roleId)
    .reduce((total, item) => add(total, item.employeeCount), ZERO);
  const untracked = subFloorZero(assigned, covered);
  const unverified = legal.employmentCohorts
    .filter((item) => item.businessId === businessId && item.roleId === roleId && !item.tenureVerified)
    .reduce((total, item) => add(total, item.employeeCount), ZERO);
  const available = add(untracked, unverified);
  if (!gte(available, employeeCount)) {
    return { state, ok: false, message: 'The requested headcount exceeds unverified or unrecorded employees in this role.' };
  }

  let remaining = employeeCount;
  const nextCohorts = legal.employmentCohorts.flatMap((cohort) => {
    if (cohort.businessId !== businessId || cohort.roleId !== roleId || cohort.tenureVerified || !gt(remaining, ZERO)) {
      return [cohort];
    }
    const verifiedCount = min(remaining, cohort.employeeCount);
    remaining = subFloorZero(remaining, verifiedCount);
    const residual = subFloorZero(cohort.employeeCount, verifiedCount);
    return [
      ...(gt(residual, ZERO) ? [{ ...cohort, employeeCount: residual }] : []),
      {
        ...cohort,
        id: cohort.id + '-verified-' + startDay,
        employeeCount: verifiedCount,
        startedDay: startDay,
        tenureVerified: true,
        evidenceReference: reference.slice(0, 160),
      },
    ];
  });

  const sequence = legal.nextEmploymentSequence;
  const cohortsWithUntracked = gt(remaining, ZERO)
    ? [...nextCohorts, {
        id: 'workforce-employment-' + sequence,
        businessId,
        roleId,
        employeeCount: remaining,
        startedDay: startDay,
        tenureVerified: true,
        evidenceReference: reference.slice(0, 160),
      }]
    : nextCohorts;
  return {
    state: withLegalState(state, {
      ...legal,
      employmentCohorts: cohortsWithUntracked.slice(-5000),
      nextEmploymentSequence: sequence + (gt(remaining, ZERO) ? 1 : 0),
    }),
    ok: true,
    message: 'Employment tenure verified and recorded with its evidence reference.',
  };
}

export function setWorkforceWageContract(
  state: GameState,
  input: WorkforceWageContractInput
): WorkforceLegalActionResult {
  const business = state.businesses[input.businessId];
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  if (!business || business.owned <= 0 || !JOB_ROLES[input.roleId] || !gt(assigned, ZERO)) {
    return { state, ok: false, message: 'Configure wages only for an active employee cohort.' };
  }
  const amounts = [input.monthlyBaseWage, input.monthlyFixedAllowances, input.monthlyVariableAllowances];
  if (amounts.some((amount) => amount.m < 0) ||
    !gt(add(add(amounts[0], amounts[1]), amounts[2]), ZERO)) {
    return { state, ok: false, message: 'Monthly wage components must be non-negative and total more than zero.' };
  }
  const legal = currentLegalState(state);
  const wageContracts = {
    ...legal.wageContracts,
    [legalKey(input.businessId, input.roleId)]: {
      monthlyBaseWage: input.monthlyBaseWage,
      monthlyFixedAllowances: input.monthlyFixedAllowances,
      monthlyVariableAllowances: input.monthlyVariableAllowances,
      updatedAt: timestampFor(state),
    },
  };
  return {
    state: withLegalState(state, { ...legal, wageContracts }),
    ok: true,
    message: 'Monthly wage components saved. These amounts establish the statutory overtime calculation basis.',
  };
}

export function createWorkforceOvertimeOrder(
  state: GameState,
  input: WorkforceOvertimeOrderInput
): WorkforceLegalActionResult {
  const business = state.businesses[input.businessId];
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  const employeeCount = input.employeeCount;
  const instruction = input.employerOrderReference.trim();
  if (!business || business.owned <= 0 || !JOB_ROLES[input.roleId] ||
    !gt(employeeCount, ZERO) || !gte(assigned, employeeCount)) {
    return { state, ok: false, message: 'The business, role or overtime headcount is invalid.' };
  }
  if (!input.employeeConsent || instruction.length < 3) {
    return { state, ok: false, message: 'Overtime requires an employer order reference and recorded employee consent.' };
  }
  if (!Number.isFinite(input.hours) || input.hours <= 0 || input.hours > INDONESIA_LABOR_RULES.overtimeDailyLimitHours) {
    return { state, ok: false, message: 'Daily overtime must be greater than zero and no more than four hours.' };
  }

  const schedule = state.workforceManagement?.schedules?.[input.businessId];
  if ((schedule?.jurisdictionId ?? INDONESIA_LABOR_RULES.jurisdictionId) !== INDONESIA_LABOR_RULES.jurisdictionId) {
    return { state, ok: false, message: 'No statutory overtime rule profile is configured for this jurisdiction.' };
  }

  const day = getCurrentWorkforceDay(state);
  const weekIndex = Math.floor(day / 7);
  const legal = currentLegalState(state);
  const payrollEnabled = legal.payrollPolicies?.[input.businessId]?.fullPayrollEnabled === true;
  let contract: WorkforceWageContract | null = null;
  if (payrollEnabled) {
    if (!input.employeeId || !eq(employeeCount, ONE)) {
      return { state, ok: false, message: 'Full payroll requires overtime to be assigned to one named employee, not an anonymous cohort.' };
    }
    const employee = (legal.employees ?? []).find((item) =>
      item.id === input.employeeId && item.status === 'active' &&
      item.businessId === input.businessId && item.roleId === input.roleId
    );
    if (!employee) return { state, ok: false, message: 'The selected active employee does not match this business role.' };
    const employeeContract = (legal.employmentContracts ?? []).find((item) =>
      item.employeeId === employee.id &&
      item.startDay <= day &&
      (item.endDay === undefined || item.endDay >= day)
    );
    if (!employeeContract) return { state, ok: false, message: 'A signed employment contract covering today is required for individual overtime.' };
    const todayTimeEntry = (legal.timeEntries ?? []).find((item) =>
      item.employeeId === employee.id && item.day === day
    );
    if (!todayTimeEntry || todayTimeEntry.status !== 'worked' || todayTimeEntry.clockOutElapsedSeconds === undefined) {
      return { state, ok: false, message: 'Individual overtime can only be recorded after a completed time-clock entry for today.' };
    }
    const localEpoch = state.worldTime.epochTimestamp - state.worldTime.timezoneOffsetMinutes * 60_000;
    const weekday = new Date(localEpoch + day * 86_400_000).getUTCDay();
    const scheduleForOvertime = state.workforceManagement?.schedules?.[input.businessId];
    const scheduledWeekdays = scheduleForOvertime?.workDaysPerWeek === 6 ? 6 : 5;
    if (weekday === 0 || (scheduledWeekdays === 5 && weekday === 6)) {
      return { state, ok: false, message: 'Rest-day overtime rates are not enabled for this worksite yet; this record is blocked to avoid applying an ordinary-day rate incorrectly.' };
    }
    const ordinaryHours = scheduleForOvertime?.hoursPerShift ?? 8;
    const actualOvertimeMinutes = Math.max(0, todayTimeEntry.workedMinutes - Math.round(ordinaryHours * 60));
    if (input.hours * 60 > actualOvertimeMinutes + 1e-9) {
      return { state, ok: false, message: 'Ordered overtime hours exceed the employee time-clock duration beyond normal scheduled work.' };
    }
    contract = {
      monthlyBaseWage: employeeContract.monthlyBaseWage,
      monthlyFixedAllowances: employeeContract.monthlyFixedAllowances,
      monthlyVariableAllowances: employeeContract.monthlyVariableAllowances,
      updatedAt: employeeContract.signedAt,
    };
  } else {
    contract = getWorkforceWageContract(state, input.businessId, input.roleId);
    if (!contract) return { state, ok: false, message: 'Set the monthly wage components before recording payable overtime.' };
  }

  if (legal.overtimeEntries.some((item) =>
    item.businessId === input.businessId &&
    item.roleId === input.roleId &&
    item.employerOrderReference === instruction
  )) {
    return { state, ok: false, message: 'This employer overtime order reference has already been recorded for this role.' };
  }

  // Full payroll applies daily and weekly caps per identified employee.
  // Legacy aggregate records retain the conservative role-cohort cap.
  const priorEntries = legal.overtimeEntries.filter((item) =>
    item.businessId === input.businessId &&
    item.roleId === input.roleId &&
    item.day === day &&
    (payrollEnabled ? item.employeeId === input.employeeId : item.employeeId === undefined)
  );
  const dailyHours = priorEntries.reduce((total, item) => total + item.hours, 0);
  const weeklyHours = legal.overtimeEntries
    .filter((item) => item.businessId === input.businessId && item.roleId === input.roleId &&
      item.weekIndex === weekIndex &&
      (payrollEnabled ? item.employeeId === input.employeeId : item.employeeId === undefined))
    .reduce((total, item) => total + item.hours, 0);
  if (dailyHours + input.hours > INDONESIA_LABOR_RULES.overtimeDailyLimitHours + 1e-9) {
    return { state, ok: false, message: 'The four-hour daily overtime limit would be exceeded for this employee/cohort.' };
  }
  if (weeklyHours + input.hours > INDONESIA_LABOR_RULES.overtimeWeeklyLimitHours + 1e-9) {
    return { state, ok: false, message: 'The 18-hour weekly overtime limit would be exceeded for this employee/cohort.' };
  }

  if (!payrollEnabled) {
    const onLeave = getWorkforceActiveLeaveCount({ workforceManagement: state.workforceManagement }, input.businessId, input.roleId, day);
    const absent = getWorkforceAbsentCount({ workforceManagement: state.workforceManagement }, input.businessId, input.roleId, day);
    const available = subFloorZero(subFloorZero(assigned, onLeave), absent);
    if (!gte(available, employeeCount)) {
      return { state, ok: false, message: 'Employees on leave or recorded absent cannot be assigned overtime.' };
    }
  }

  const hourlyWageBasis = getWorkforceOvertimeHourlyWage(contract);
  const grossAmount = calculateWorkforceOvertimePay(hourlyWageBasis, input.hours, employeeCount);
  if (!gt(grossAmount, ZERO)) {
    return { state, ok: false, message: 'The overtime amount could not be calculated from the configured wage components.' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { state, ok: false, message: 'An active legal entity is required to record overtime payroll.' };
  if (!payrollEnabled && entity.functionalCurrency.toUpperCase() !== 'USD') {
    return { state, ok: false, message: 'Legacy cohort overtime accrual requires an explicit FX conversion for a non-USD legal entity. Enable individual monthly payroll to use the worksite FX policy.' };
  }

  const sequence = legal.nextOvertimeSequence;
  const overtimeEntry = {
    id: 'workforce-overtime-' + sequence,
    businessId: input.businessId,
    roleId: input.roleId,
    day,
    weekIndex,
    employeeCount,
    hours: input.hours,
    employerOrderReference: instruction.slice(0, 160),
    employeeConsent: true as const,
    hourlyWageBasis,
    grossAmount,
    createdAt: timestampFor(state),
    ...(payrollEnabled && input.employeeId ? { employeeId: input.employeeId } : {}),
  };

  if (payrollEnabled) {
    return {
      state: withLegalState(state, {
        ...legal,
        overtimeEntries: [...legal.overtimeEntries, overtimeEntry],
        nextOvertimeSequence: sequence + 1,
      }),
      ok: true,
      message: 'Individual overtime recorded. It will be included in the employee’s closed-month payroll and statutory deductions.',
    };
  }

  const payrollSequence = legal.nextPayrollSequence;
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: 'workforce-overtime-accrual:' + overtimeEntry.id,
    entityId: entity.id,
    description: 'Accrued statutory overtime wages — ' + input.businessId + ' / ' + input.roleId,
    postedAt: timestampFor(state),
    sourceType: 'adjustment',
    debitAccount: 'EXPENSE.PAYROLL',
    creditAccount: 'LIABILITY.PAYROLL_PAYABLE',
    amount: grossAmount,
    currency: entity.functionalCurrency,
    reference: instruction.slice(0, 160),
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };

  const payrollLedgerEntry = {
    id: 'workforce-payroll-' + payrollSequence,
    type: 'overtime_accrual' as const,
    businessId: input.businessId,
    roleId: input.roleId,
    overtimeEntryIds: [overtimeEntry.id],
    amount: grossAmount,
    postedAt: timestampFor(state),
    reference: instruction.slice(0, 160),
  };
  const unpaidExisting = legal.overtimeEntries.filter((item) => item.paidAt === undefined && item.monthlyPayrollRunId === undefined);
  const integratedHistory = legal.overtimeEntries.filter((item) => item.monthlyPayrollRunId !== undefined).slice(-5000);
  const paidHistory = legal.overtimeEntries.filter((item) => item.paidAt !== undefined).slice(-5000);
  const nextLegal: WorkforceLegalComplianceState = {
    ...legal,
    overtimeEntries: [...paidHistory, ...integratedHistory, ...unpaidExisting, overtimeEntry],
    payrollLedger: [...legal.payrollLedger, payrollLedgerEntry].slice(-5000),
    payrollPayable: add(legal.payrollPayable, grossAmount),
    nextOvertimeSequence: sequence + 1,
    nextPayrollSequence: payrollSequence + 1,
  };
  return {
    state: withLegalState({
      ...state,
      corporateRegistry: journal.registry,
      lifetimeNetProfit: sub(state.lifetimeNetProfit, grossAmount),
    }, nextLegal),
    ok: true,
    message: 'Overtime consent and written order recorded. Gross overtime wages accrued to payroll payable.',
  };
}

export function recordWorkforceRestBreak(
  state: GameState,
  input: WorkforceRestBreakInput
): WorkforceLegalActionResult {
  const business = state.businesses[input.businessId];
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  if (!business || business.owned <= 0 || !JOB_ROLES[input.roleId] ||
    !gt(input.employeeCount, ZERO) || !gte(assigned, input.employeeCount)) {
    return { state, ok: false, message: 'The business, role or break headcount is invalid.' };
  }
  const schedule = state.workforceManagement?.schedules?.[input.businessId];
  if ((schedule?.jurisdictionId ?? INDONESIA_LABOR_RULES.jurisdictionId) !== INDONESIA_LABOR_RULES.jurisdictionId) {
    return { state, ok: false, message: 'No statutory rest-break rule profile is configured for this jurisdiction.' };
  }
  if (!Number.isFinite(input.continuousWorkMinutes) ||
    input.continuousWorkMinutes < INDONESIA_LABOR_RULES.restAfterContinuousMinutes ||
    !Number.isFinite(input.breakMinutes) ||
    input.breakMinutes < INDONESIA_LABOR_RULES.minimumRestMinutes) {
    return { state, ok: false, message: 'Record at least a 30-minute break after four continuous working hours.' };
  }
  const day = getCurrentWorkforceDay(state);
  const currentManagement = state.workforceManagement;
  const onLeave = getWorkforceActiveLeaveCount({ workforceManagement: currentManagement }, input.businessId, input.roleId, day);
  const absent = getWorkforceAbsentCount({ workforceManagement: currentManagement }, input.businessId, input.roleId, day);
  const available = subFloorZero(subFloorZero(assigned, onLeave), absent);
  if (!gte(available, input.employeeCount)) {
    return { state, ok: false, message: 'Workers on leave or marked absent cannot be recorded as completing a rest break.' };
  }
  const legal = currentLegalState(state);
  const sequence = legal.nextBreakSequence;
  const entry = {
    id: 'workforce-break-' + sequence,
    businessId: input.businessId,
    roleId: input.roleId,
    day,
    employeeCount: input.employeeCount,
    continuousWorkMinutes: Math.floor(input.continuousWorkMinutes),
    breakMinutes: Math.floor(input.breakMinutes),
    recordedAt: timestampFor(state),
  };
  return {
    state: withLegalState(state, {
      ...legal,
      restBreakEntries: [...legal.restBreakEntries, entry].slice(-5000),
      nextBreakSequence: sequence + 1,
    }),
    ok: true,
    message: 'Statutory rest break recorded.',
  };
}

export function settleWorkforceOvertimePayroll(state: GameState): WorkforceLegalActionResult {
  const legal = currentLegalState(state);
  const unpaidEntries = legal.overtimeEntries.filter((item) => item.paidAt === undefined && item.monthlyPayrollRunId === undefined);
  const amount = unpaidEntries.reduce((total, item) => add(total, item.grossAmount), ZERO);
  if (!gt(amount, ZERO)) {
    return { state, ok: false, message: 'There is no unpaid overtime payroll to settle.' };
  }
  if (!gte(state.cash, amount)) {
    return { state, ok: false, message: 'Available company cash is insufficient to settle accrued overtime payroll.' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { state, ok: false, message: 'An active legal entity is required to settle payroll.' };
  if (entity.functionalCurrency.toUpperCase() !== 'USD') {
    return { state, ok: false, message: 'Payroll settlement requires an explicit FX conversion for a non-USD legal entity.' };
  }

  const sequence = legal.nextPayrollSequence;
  const timestamp = timestampFor(state);
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: 'workforce-overtime-payment:' + sequence,
    entityId: entity.id,
    description: 'Settlement of accrued statutory overtime payroll',
    postedAt: timestamp,
    sourceType: 'adjustment',
    debitAccount: 'LIABILITY.PAYROLL_PAYABLE',
    creditAccount: 'ASSET.CASH',
    amount,
    currency: entity.functionalCurrency,
    reference: 'Workforce overtime settlement',
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };

  const paymentEntry = {
    id: 'workforce-payroll-' + sequence,
    type: 'overtime_payment' as const,
    businessId: 'multiple',
    roleId: 'multiple',
    overtimeEntryIds: unpaidEntries.map((item) => item.id),
    amount,
    postedAt: timestamp,
    reference: 'Workforce overtime settlement',
  };
  const nextLegal: WorkforceLegalComplianceState = {
    ...legal,
    overtimeEntries: legal.overtimeEntries.map((item) =>
      item.paidAt === undefined && item.monthlyPayrollRunId === undefined ? { ...item, paidAt: timestamp } : item
    ).slice(-5000),
    payrollLedger: [...legal.payrollLedger, paymentEntry].slice(-5000),
    payrollPayable: subFloorZero(legal.payrollPayable, amount),
    nextPayrollSequence: sequence + 1,
  };
  return {
    state: withLegalState({
      ...state,
      cash: sub(state.cash, amount),
      corporateRegistry: journal.registry,
    }, nextLegal),
    ok: true,
    message: 'Accrued overtime payroll paid and payroll payable reduced.',
  };
}
