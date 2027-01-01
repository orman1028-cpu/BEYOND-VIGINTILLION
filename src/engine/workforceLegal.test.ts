import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, gt, toNumberClamped, ZERO } from './bigNum';
import {
  advanceTick,
  claimOfflineProgress,
  adjustBusinessWorkforce,
  createInitialState,
  createWorkforceLeaveRequest,
  reviewWorkforceLeaveRequest,
  setWorkforceBusinessSchedule,
} from './gameEngine';
import { calculateOfflineProgress } from './idle';
import { getBusinessWorkforceDemand } from './workforce';
import {
  INDONESIA_LABOR_RULES,
  addWorkforceEmploymentCohort,
  calculateWorkforceOvertimePay,
  createWorkforceOvertimeOrder,
  getWorkforceAnnualLeaveEligibleCount,
  getWorkforceOvertimeHourlyWage,
  recordWorkforceRestBreak,
  setWorkforceWageContract,
  settleWorkforceOvertimePayroll,
  validateWorkforceBusinessSchedule,
  verifyWorkforceEmploymentTenure,
} from './workforceLegal';
import { deserializeAndMigrateState, SAVE_SCHEMA_VERSION, serializeState } from './saveManager';
import { normalizeWorkforceLegalComplianceState } from './workforceManagement';

const restaurant = { owned: 1, level: 1, branches: 1 };

function makeState() {
  const initial = createInitialState(1_000);
  const assignments = getBusinessWorkforceDemand('restaurant', restaurant);
  return {
    ...initial,
    cash: fromNumber(10_000_000),
    businesses: { ...initial.businesses, restaurant },
    workforce: {
      ...initial.workforce,
      assignments: { ...initial.workforce.assignments, restaurant: assignments },
    },
  };
}

function configuredState() {
  const initial = makeState();
  const schedule = setWorkforceBusinessSchedule(initial, 'restaurant', {
    shiftsPerDay: 1,
    workDaysPerWeek: 5,
    hoursPerShift: 8,
    shiftStartHour: 8,
    jurisdictionId: 'ID',
  });
  assert.equal(schedule.ok, true, schedule.message);
  const wage = setWorkforceWageContract(schedule.state, {
    businessId: 'restaurant',
    roleId: 'cook',
    monthlyBaseWage: fromNumber(1_730_000),
    monthlyFixedAllowances: ZERO,
    monthlyVariableAllowances: ZERO,
  });
  assert.equal(wage.ok, true, wage.message);
  return wage.state;
}

test('Indonesian normal work schedules enforce five-day or six-day patterns within 40 hours', () => {
  const fiveDay = {
    shiftsPerDay: 1 as const,
    workDaysPerWeek: 5 as const,
    hoursPerShift: 8,
    shiftStartHour: 8,
    jurisdictionId: 'ID',
  };
  assert.equal(validateWorkforceBusinessSchedule(fiveDay), null);

  const sixDay = {
    shiftsPerDay: 1 as const,
    workDaysPerWeek: 6 as const,
    hoursPerShift: 7,
    shortDayHours: 5,
    shiftStartHour: 8,
    jurisdictionId: 'ID',
  };
  assert.equal(validateWorkforceBusinessSchedule(sixDay), null);
  assert.equal(validateWorkforceBusinessSchedule({ ...sixDay, hoursPerShift: 4, shortDayHours: 4 }), null);
  assert.equal(validateWorkforceBusinessSchedule({ ...fiveDay, hoursPerShift: 9 }), 'Indonesia: the normal five-day schedule cannot exceed eight hours per day.');
  assert.ok(validateWorkforceBusinessSchedule({ ...fiveDay, workDaysPerWeek: 6, hoursPerShift: 7, shortDayHours: 7 }));
  assert.ok(validateWorkforceBusinessSchedule({ ...fiveDay, workDaysPerWeek: 7 }));
  assert.equal(INDONESIA_LABOR_RULES.weeklyHours, 40);
});

test('six-day short-day pattern produces one statutory FTE without inflating weekly hours', () => {
  const state = makeState();
  const applied = setWorkforceBusinessSchedule(state, 'restaurant', {
    shiftsPerDay: 1,
    workDaysPerWeek: 6,
    hoursPerShift: 7,
    shortDayHours: 5,
    shiftStartHour: 8,
    jurisdictionId: 'ID',
  });
  assert.equal(applied.ok, true, applied.message);
  const schedule = applied.state.workforceManagement?.schedules.restaurant;
  assert.ok(schedule);
  assert.equal(schedule.shortDayHours, 5);
  assert.equal(schedule.workDaysPerWeek, 6);
  assert.equal(schedule.hoursPerShift, 7);
});

test('overtime hourly wage uses 1/173 and the 75 percent wage floor where variable allowances apply', () => {
  const baseOnly = getWorkforceOvertimeHourlyWage({
    monthlyBaseWage: fromNumber(1_730_000),
    monthlyFixedAllowances: ZERO,
    monthlyVariableAllowances: ZERO,
    updatedAt: 0,
  });
  assert.equal(toNumberClamped(baseOnly), 10_000);

  const variable = getWorkforceOvertimeHourlyWage({
    monthlyBaseWage: fromNumber(500_000),
    monthlyFixedAllowances: ZERO,
    monthlyVariableAllowances: fromNumber(1_500_000),
    updatedAt: 0,
  });
  assert.ok(Math.abs(toNumberClamped(variable) - (1_500_000 / 173)) < 1e-8);
});

test('overtime multiplier pays first hour at 1.5x and following hours at 2x', () => {
  const hourly = fromNumber(10_000);
  assert.equal(toNumberClamped(calculateWorkforceOvertimePay(hourly, 1, fromNumber(1))), 15_000);
  assert.equal(toNumberClamped(calculateWorkforceOvertimePay(hourly, 1.5, fromNumber(1))), 25_000);
  assert.equal(toNumberClamped(calculateWorkforceOvertimePay(hourly, 4, fromNumber(2))), 150_000);
  assert.equal(gt(calculateWorkforceOvertimePay(hourly, 4.1, fromNumber(1)), ZERO), false);
});

test('overtime requires employee consent, written order reference and wage contract, then accrues payroll payable', () => {
  const state = configuredState();
  const baseInput = {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    hours: 1.5,
    employerOrderReference: 'HR-OT-0001',
    employeeConsent: true,
  };

  const noConsent = createWorkforceOvertimeOrder(state, { ...baseInput, employeeConsent: false });
  assert.equal(noConsent.ok, false);
  assert.match(noConsent.message, /consent/i);

  const noOrder = createWorkforceOvertimeOrder(state, { ...baseInput, employerOrderReference: ' ' });
  assert.equal(noOrder.ok, false);

  const result = createWorkforceOvertimeOrder(state, baseInput);
  assert.equal(result.ok, true, result.message);
  assert.equal(toNumberClamped(result.state.workforceManagement?.legalCompliance?.payrollPayable ?? ZERO), 25_000);
  assert.equal(toNumberClamped(result.state.cash), toNumberClamped(state.cash));
  const duplicateOrder = createWorkforceOvertimeOrder(result.state, baseInput);
  assert.equal(duplicateOrder.ok, false);
  assert.match(duplicateOrder.message, /already been recorded/i);

  const journal = result.state.corporateRegistry.journalEntries.find((entry) =>
    entry.transactionId.startsWith('workforce-overtime-accrual:')
  );
  assert.ok(journal);
  assert.ok(journal.lines.some((line) => line.accountCode === 'EXPENSE.PAYROLL' && gt(line.debit, ZERO)));
  assert.ok(journal.lines.some((line) => line.accountCode === 'LIABILITY.PAYROLL_PAYABLE' && gt(line.credit, ZERO)));
});

test('overtime hours are conservatively capped per role cohort at four hours daily and eighteen weekly', () => {
  let state = configuredState();
  const input = (hours: number, reference: string) => ({
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    hours,
    employerOrderReference: reference,
    employeeConsent: true,
  });

  const fourHours = createWorkforceOvertimeOrder(state, input(4, 'HR-OT-CAP-DAILY-1'));
  assert.equal(fourHours.ok, true, fourHours.message);
  const overDaily = createWorkforceOvertimeOrder(fourHours.state, input(0.25, 'HR-OT-CAP-DAILY-2'));
  assert.equal(overDaily.ok, false);
  assert.match(overDaily.message, /daily/i);

  state = configuredState();
  for (const [day, hours] of [[0, 4], [1, 4], [2, 4], [3, 4], [4, 2]] as const) {
    const dated = { ...state, worldTime: { ...state.worldTime, elapsedSeconds: day * 86_400 } };
    const result = createWorkforceOvertimeOrder(dated, input(hours, 'HR-OT-CAP-WEEK-' + day));
    assert.equal(result.ok, true, result.message);
    state = result.state;
  }
  const seventhDay = { ...state, worldTime: { ...state.worldTime, elapsedSeconds: 5 * 86_400 } };
  const overWeekly = createWorkforceOvertimeOrder(seventhDay, input(0.25, 'HR-OT-CAP-WEEK-OVER'));
  assert.equal(overWeekly.ok, false);
  assert.match(overWeekly.message, /weekly/i);
});

test('rest-break register rejects less than 30 minutes after four continuous hours', () => {
  const state = configuredState();
  const input = {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    continuousWorkMinutes: 240,
    breakMinutes: 29,
  };
  const rejected = recordWorkforceRestBreak(state, input);
  assert.equal(rejected.ok, false);

  const accepted = recordWorkforceRestBreak(state, { ...input, breakMinutes: 30 });
  assert.equal(accepted.ok, true, accepted.message);
  assert.equal(accepted.state.workforceManagement?.legalCompliance?.restBreakEntries.length, 1);

  const leaveRequest = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'sick',
    employeeCount: fromNumber(1),
    startOffsetDays: 0,
    durationDays: 1,
  });
  assert.equal(leaveRequest.ok, true);
  const leaveId = leaveRequest.state.workforceManagement?.leaveRequests[0]?.id;
  assert.ok(leaveId);
  const approvedLeave = reviewWorkforceLeaveRequest(leaveRequest.state, leaveId!, 'approved');
  assert.equal(approvedLeave.ok, true);
  const unavailable = recordWorkforceRestBreak(approvedLeave.state, { ...input, employeeCount: fromNumber(3), breakMinutes: 30 });
  assert.equal(unavailable.ok, false);
  assert.match(unavailable.message, /leave|absent/i);
});

test('new hires start tenure today and historic tenure needs a verifiable evidence reference', () => {
  const state = makeState();
  const one = fromNumber(1);
  const started = addWorkforceEmploymentCohort(state, 'restaurant', 'cook', one);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveEligibleCount(started, 'restaurant', 'cook', 365)), 1);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveEligibleCount(started, 'restaurant', 'cook', 364)), 0);

  const unverified = makeState();
  const missingEvidence = verifyWorkforceEmploymentTenure(unverified, 'restaurant', 'cook', one, 0, '');
  assert.equal(missingEvidence.ok, false);

  const verified = verifyWorkforceEmploymentTenure(unverified, 'restaurant', 'cook', one, 0, 'SERVICE-RECORD-001');
  assert.equal(verified.ok, true, verified.message);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveEligibleCount(verified.state, 'restaurant', 'cook', 365)), 1);
});

test('role-level layoffs invalidate unidentifiable employee tenure proofs until re-attested', () => {
  const initial = makeState();
  const hired = addWorkforceEmploymentCohort(initial, 'restaurant', 'cook', fromNumber(1), 0);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveEligibleCount(hired, 'restaurant', 'cook', 365)), 1);

  const laidOff = adjustBusinessWorkforce(hired, 'restaurant', 'cook', -1);
  assert.equal(laidOff.ok, true, laidOff.message);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveEligibleCount(laidOff.state, 'restaurant', 'cook', 365)), 0);
  assert.equal(laidOff.state.workforceManagement?.legalCompliance?.employmentCohorts[0]?.tenureVerified, false);
});

test('overtime payroll settlement pays the liability once and preserves its journal trail', () => {
  const state = configuredState();
  const accrued = createWorkforceOvertimeOrder(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    hours: 1.5,
    employerOrderReference: 'HR-OT-PAY-01',
    employeeConsent: true,
  });
  assert.equal(accrued.ok, true, accrued.message);
  const cashBefore = accrued.state.cash;
  const settled = settleWorkforceOvertimePayroll(accrued.state);
  assert.equal(settled.ok, true, settled.message);
  assert.equal(toNumberClamped(settled.state.cash), toNumberClamped(cashBefore) - 25_000);
  assert.equal(toNumberClamped(settled.state.workforceManagement?.legalCompliance?.payrollPayable ?? ZERO), 0);
  assert.equal(settled.state.workforceManagement?.legalCompliance?.overtimeEntries[0]?.paidAt, state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000);
  const secondSettlement = settleWorkforceOvertimePayroll(settled.state);
  assert.equal(secondSettlement.ok, false);
});

test('overtime payroll liability remains identical across online and offline simulation paths', () => {
  const t0 = 1_000_000;
  const configured = configuredState();
  const accrued = createWorkforceOvertimeOrder(configured, {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    hours: 1.5,
    employerOrderReference: 'HR-OT-OFFLINE-01',
    employeeConsent: true,
  });
  assert.equal(accrued.ok, true, accrued.message);
  const seed = {
    ...accrued.state,
    lastSavedTimestamp: t0,
    highestTimestampSeen: t0,
  };

  let online = seed;
  for (let second = 0; second < 60; second += 1) {
    online = advanceTick(online, 1);
  }

  const report = calculateOfflineProgress(seed, t0 + 60_000);
  assert.ok(report);
  const offline = claimOfflineProgress(seed, report, t0 + 60_000);
  const onlineLegal = online.workforceManagement?.legalCompliance;
  const offlineLegal = offline.workforceManagement?.legalCompliance;
  assert.ok(onlineLegal && offlineLegal);
  assert.equal(eq(onlineLegal.payrollPayable, offlineLegal.payrollPayable), true);
  assert.equal(onlineLegal.overtimeEntries.length, offlineLegal.overtimeEntries.length);
  assert.equal(onlineLegal.overtimeEntries[0].id, offlineLegal.overtimeEntries[0].id);
  assert.equal(onlineLegal.overtimeEntries[0].paidAt, undefined);
  assert.equal(offlineLegal.overtimeEntries[0].paidAt, undefined);
  assert.equal(
    online.corporateRegistry.journalEntries.filter((entry) => entry.transactionId.startsWith('workforce-overtime-accrual:')).length,
    offline.corporateRegistry.journalEntries.filter((entry) => entry.transactionId.startsWith('workforce-overtime-accrual:')).length
  );
});

test('save normalization never drops unpaid overtime or its accrual ledger after the history window', () => {
  const overtimeEntries = Array.from({ length: 5001 }, (_, index) => ({
    id: 'overtime-' + index,
    businessId: 'restaurant',
    roleId: 'cook',
    day: index,
    weekIndex: Math.floor(index / 7),
    employeeCount: fromNumber(1),
    hours: 1,
    employerOrderReference: 'ORDER-' + index,
    employeeConsent: true,
    hourlyWageBasis: fromNumber(100),
    grossAmount: fromNumber(index === 0 ? 777 : 100),
    createdAt: index,
    ...(index === 0 ? {} : { paidAt: index }),
  }));
  const payrollLedger = [
    {
      id: 'accrual-unpaid-0',
      type: 'overtime_accrual' as const,
      businessId: 'restaurant',
      roleId: 'cook',
      overtimeEntryIds: ['overtime-0'],
      amount: fromNumber(777),
      postedAt: 0,
      reference: 'ORDER-0',
    },
    ...Array.from({ length: 5000 }, (_, index) => ({
      id: 'paid-history-' + index,
      type: 'overtime_payment' as const,
      businessId: 'restaurant',
      roleId: 'cook',
      overtimeEntryIds: ['overtime-' + (index + 1)],
      amount: fromNumber(100),
      postedAt: index + 1,
      reference: 'settled',
    })),
  ];

  const normalized = normalizeWorkforceLegalComplianceState({
    overtimeEntries,
    payrollLedger,
    payrollPayable: fromNumber(1),
  });
  assert.equal(normalized.overtimeEntries.length, 5001);
  assert.equal(normalized.overtimeEntries.some((item) => item.id === 'overtime-0' && item.paidAt === undefined), true);
  assert.equal(normalized.payrollLedger.some((item) => item.id === 'accrual-unpaid-0'), true);
  assert.equal(toNumberClamped(normalized.payrollPayable), 777);
});

test('legal workforce payroll records survive schema v24 save and restore', () => {
  const state = configuredState();
  const accrued = createWorkforceOvertimeOrder(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeCount: fromNumber(1),
    hours: 2,
    employerOrderReference: 'HR-OT-SAVE-01',
    employeeConsent: true,
  });
  assert.equal(accrued.ok, true, accrued.message);
  const restored = deserializeAndMigrateState(serializeState(accrued.state));
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(toNumberClamped(restored.workforceManagement?.legalCompliance?.payrollPayable ?? ZERO), 35_000);
  assert.equal(restored.workforceManagement?.legalCompliance?.overtimeEntries[0]?.employerOrderReference, 'HR-OT-SAVE-01');
});
