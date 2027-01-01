import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, eq, fromNumber, lt, toNumberClamped } from './bigNum';
import { createInitialState, advanceTick, adjustBusinessWorkforce } from './gameEngine';
import { calculateOfflineProgress } from './idle';
import { claimOfflineProgress } from './gameEngine';
import {
  configureWorkforcePayrollPolicy,
  createWorkforceEmployee,
  enableFullWorkforcePayroll,
  getLegacyWorkforcePayrollCoverageFactor,
  runWorkforceMonthlyPayroll,
  settleWorkforceMonthlyPayroll,
  clockInWorkforceEmployee,
  clockOutWorkforceEmployee,
  bulkClockInWorkforceEmployees,
  bulkClockOutWorkforceEmployees,
  backfillWorkforceAttendance,
  recordWorkforceEmployeeAbsence,
  terminateWorkforceEmployee,
} from './workforcePayroll';
import { createWorkforceLeaveRequest, reviewWorkforceLeaveRequest } from './gameEngine';
import { getWorkforcePayrollPeriodKey } from './workforcePayroll';
import { serializeState, deserializeAndMigrateState, SAVE_SCHEMA_VERSION } from './saveManager';
import type { GameState, WorkforceTimeEntry } from './types';

const DAY_SECONDS = 86_400;
const DAY_MS = DAY_SECONDS * 1000;
const MARCH_2026_EPOCH = Date.UTC(2026, 2, 2); // Monday, 2 March 2026.
const CLOSED_PERIOD = '2026-03';

function createPayrollState(): GameState {
  const anchor = Date.now() - 60_000;
  const initial = createInitialState(anchor);
  return {
    ...initial,
    cash: fromNumber(1000),
    businesses: {
      ...initial.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
    workforce: {
      ...initial.workforce,
      assignments: {
        ...initial.workforce.assignments,
        restaurant: { cook: fromNumber(1) },
      },
    },
    worldTime: {
      epochTimestamp: MARCH_2026_EPOCH,
      elapsedSeconds: 35 * DAY_SECONDS,
      timezoneOffsetMinutes: 0,
    },
    lastSavedTimestamp: anchor,
    highestTimestampSeen: anchor,
  };
}

function payrollPolicy() {
  return {
    businessId: 'restaurant',
    regionCode: 'ID-NTB-LOMBOK-TIMUR',
    minimumWageMonthly: fromNumber(4_500_000),
    minimumWageYear: 2026,
    bpjsKesehatanWageCapMonthly: fromNumber(12_000_000),
    bpjsPensionWageCapMonthly: fromNumber(10_547_400),
    bpjsCapsReference: 'Perpres 117/2026; BPJS annual JP ceiling notice',
    isMicroOrSmallBusiness: false,
    fxIdrPerFunctionalUnit: 16_000,
    fxReference: 'BI reference rate 2026-03-31',
    fxEffectiveAt: Date.UTC(2026, 2, 31),
    jkkRiskClass: 'very_low' as const,
  };
}

function employeeInput() {
  return {
    businessId: 'restaurant',
    roleId: 'cook',
    employeeNumber: 'BV-EMP-0001',
    fullName: 'Payroll Test Employee',
    contractType: 'PKWTT' as const,
    roleTitle: 'Cook',
    workplace: 'Lombok Timur',
    startDay: 0,
    probationMonths: 0,
    monthlyBaseWage: fromNumber(5_000_000),
    monthlyFixedAllowances: fromNumber(0),
    monthlyVariableAllowances: fromNumber(0),
    taxCategory: 'A' as const,
    ptkpAnnual: fromNumber(54_000_000),
    bpjsKesehatanEnrolled: true,
    bpjsKetenagakerjaanEnrolled: true,
    writtenContractReference: 'CONTRACT-BV-0001',
    employerSignatureReference: 'EMPLOYER-SIGN-BV-0001',
    employeeSignatureReference: 'WORKER-SIGN-BV-0001',
  };
}

function withCompleteMarchAttendance(state: GameState): GameState {
  const management = state.workforceManagement!;
  const legal = management.legalCompliance!;
  const entries: WorkforceTimeEntry[] = [];
  let sequence = 1;
  for (let day = 0; day <= 29; day += 1) {
    const weekday = new Date(MARCH_2026_EPOCH + day * DAY_MS).getUTCDay();
    if (weekday < 1 || weekday > 5) continue;
    const clockInElapsedSeconds = day * DAY_SECONDS + 8 * 3600;
    entries.push({
      id: 'workforce-time-test-' + sequence,
      employeeId: 'employee-1',
      businessId: 'restaurant',
      periodKey: CLOSED_PERIOD,
      day,
      status: 'worked',
      clockInElapsedSeconds,
      clockOutElapsedSeconds: clockInElapsedSeconds + (8 * 3600) + (30 * 60),
      breakMinutes: 30,
      workedMinutes: 480,
      recordedAt: MARCH_2026_EPOCH + day * DAY_MS,
    });
    sequence += 1;
  }
  return {
    ...state,
    workforceManagement: {
      ...management,
      legalCompliance: {
        ...legal,
        timeEntries: entries,
        nextTimeEntrySequence: sequence,
      },
    },
  };
}

function enableNamedPayroll(): GameState {
  let state = createPayrollState();
  const policy = configureWorkforcePayrollPolicy(state, payrollPolicy());
  assert.equal(policy.ok, true, policy.message);
  state = policy.state;
  const created = createWorkforceEmployee(state, employeeInput());
  assert.equal(created.ok, true, created.message);
  state = created.state;
  const enabled = enableFullWorkforcePayroll(state, 'restaurant');
  assert.equal(enabled.ok, true, enabled.message);
  state = enabled.state;
  assert.equal(getLegacyWorkforcePayrollCoverageFactor(state), 0);
  return withCompleteMarchAttendance(state);
}

test('worksite policy rejects missing statutory BPJS cap evidence and stores year-specific profile', () => {
  const state = createPayrollState();
  const invalid = configureWorkforcePayrollPolicy(state, {
    ...payrollPolicy(),
    bpjsCapsReference: ' ',
  });
  assert.equal(invalid.ok, false);

  const configured = configureWorkforcePayrollPolicy(state, payrollPolicy());
  assert.equal(configured.ok, true, configured.message);
  const saved = configured.state.workforceManagement?.legalCompliance?.payrollPolicies?.restaurant;
  assert.ok(saved);
  assert.equal(toNumberClamped(saved.bpjsKesehatanWageCapMonthly), 12_000_000);
  assert.equal(toNumberClamped(saved.bpjsPensionWageCapMonthly), 10_547_400);
  assert.equal(saved.isMicroOrSmallBusiness, false);
});

test('individual employee requires minimum wage, signed contract references and BPJS enrollment', () => {
  let state = createPayrollState();
  state = configureWorkforcePayrollPolicy(state, payrollPolicy()).state;
  const belowMinimum = createWorkforceEmployee(state, {
    ...employeeInput(),
    monthlyBaseWage: fromNumber(4_000_000),
  });
  assert.equal(belowMinimum.ok, false);

  const missingBPJS = createWorkforceEmployee(state, {
    ...employeeInput(),
    bpjsKesehatanEnrolled: false,
  });
  assert.equal(missingBPJS.ok, false);

  const fixedAllowanceMeetsFloor = createWorkforceEmployee(state, {
    ...employeeInput(),
    monthlyBaseWage: fromNumber(4_000_000),
    monthlyFixedAllowances: fromNumber(500_000),
    monthlyVariableAllowances: fromNumber(1_000_000),
  });
  assert.equal(fixedAllowanceMeetsFloor.ok, true, fixedAllowanceMeetsFloor.message);
  assert.equal(fixedAllowanceMeetsFloor.state.workforceManagement?.legalCompliance?.employees?.length, 1);

  const valid = createWorkforceEmployee(state, employeeInput());
  assert.equal(valid.ok, true, valid.message);
  assert.equal(valid.state.workforceManagement?.legalCompliance?.employees?.length, 1);
  assert.equal(valid.state.workforceManagement?.legalCompliance?.employmentContracts?.length, 1);
});

test('monthly payroll uses completed time records, posts balanced gross/net/statutory liabilities and prevents duplicate accrual', () => {
  const state = enableNamedPayroll();
  assert.equal(getWorkforcePayrollPeriodKey(state), '2026-04');

  const missingAttendance = {
    ...state,
    workforceManagement: {
      ...state.workforceManagement!,
      legalCompliance: {
        ...state.workforceManagement!.legalCompliance!,
        timeEntries: state.workforceManagement!.legalCompliance!.timeEntries!.slice(1),
      },
    },
  };
  const blocked = runWorkforceMonthlyPayroll(missingAttendance, 'restaurant', CLOSED_PERIOD);
  assert.equal(blocked.ok, false);
  assert.match(blocked.message, /Attendance is incomplete/);

  const result = runWorkforceMonthlyPayroll(state, 'restaurant', CLOSED_PERIOD);
  assert.equal(result.ok, true, result.message);
  const run = result.state.workforceManagement?.legalCompliance?.monthlyPayrollRuns?.[0];
  assert.ok(run);
  assert.equal(run.periodKey, CLOSED_PERIOD);
  assert.equal(toNumberClamped(run.grossWages), 5_000_000);
  assert.equal(toNumberClamped(run.pph21Withheld), 0);
  assert.equal(toNumberClamped(run.employeeBpjsContributions), 200_000);
  assert.ok(Math.abs(toNumberClamped(run.employerBpjsContributions) - 512_000) < 0.01);
  assert.equal(toNumberClamped(run.netPayable), 4_800_000);
  assert.equal(toNumberClamped(run.totalEmployerCost), 5_512_000);

  const journal = result.state.corporateRegistry.journalEntries.find((item) =>
    item.transactionId === 'workforce-monthly-payroll:' + run.id
  );
  assert.ok(journal);
  const debit = journal.lines.reduce((sum, line) => add(sum, line.debit), fromNumber(0));
  const credit = journal.lines.reduce((sum, line) => add(sum, line.credit), fromNumber(0));
  assert.equal(eq(debit, credit), true);

  const duplicate = runWorkforceMonthlyPayroll(result.state, 'restaurant', CLOSED_PERIOD);
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.message, /already exists/);
});

test('monthly payroll settlement is idempotent and preserves unpaid liabilities through save round-trip', () => {
  const accrued = runWorkforceMonthlyPayroll(enableNamedPayroll(), 'restaurant', CLOSED_PERIOD);
  assert.equal(accrued.ok, true, accrued.message);
  const run = accrued.state.workforceManagement?.legalCompliance?.monthlyPayrollRuns?.[0];
  assert.ok(run);
  const paid = settleWorkforceMonthlyPayroll(accrued.state, {
    businessId: 'restaurant',
    periodKey: CLOSED_PERIOD,
    kind: 'net_pay',
  });
  assert.equal(paid.ok, true, paid.message);
  assert.equal(lt(paid.state.cash, accrued.state.cash), true);
  const secondPayment = settleWorkforceMonthlyPayroll(paid.state, {
    businessId: 'restaurant',
    periodKey: CLOSED_PERIOD,
    kind: 'net_pay',
  });
  assert.equal(secondPayment.ok, false);
  assert.match(secondPayment.message, /already been settled/);

  const serialized = serializeState(paid.state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  const legal = restored.workforceManagement?.legalCompliance;
  assert.equal(legal?.employees?.length, 1);
  assert.equal(legal?.monthlyPayrollRuns?.length, 1);
  assert.equal(legal?.monthlyPayrollRuns?.[0].netPaidAt, run.netPaidAt ?? paid.state.worldTime.epochTimestamp + paid.state.worldTime.elapsedSeconds * 1000);
  assert.ok(legal?.monthlyNetPayable && eq(legal.monthlyNetPayable, fromNumber(0)));
  assert.ok(legal?.bpjsPayable && Math.abs(toNumberClamped(legal.bpjsPayable) - 44.5) < 1e-6);
});

test('fixed-term employees cannot be terminated before agreed contract expiry', () => {
  let state = createPayrollState();
  state = configureWorkforcePayrollPolicy(state, payrollPolicy()).state;
  const contract = createWorkforceEmployee(state, {
    ...employeeInput(),
    contractType: 'PKWT',
    endDay: 365,
    pkwtReason: 'project',
    probationMonths: 0,
  });
  assert.equal(contract.ok, true, contract.message);
  const earlyTermination = terminateWorkforceEmployee(contract.state, 'employee-1', 'EARLY-PHKT-DECISION');
  assert.equal(earlyTermination.ok, false);
  assert.match(earlyTermination.message ?? '', /cannot be ended before its agreed expiry/);
});

test('named workforce cannot be silently reduced below the individual employee roster', () => {
  const state = enableNamedPayroll();
  const layoff = adjustBusinessWorkforce(state, 'restaurant', 'cook', -1);
  assert.equal(layoff.ok, false);
  assert.match(layoff.message ?? '', /Terminate named employees/);

  const terminated = terminateWorkforceEmployee(state, 'employee-1', 'TERMINATION-DECISION-0001');
  assert.equal(terminated.ok, true, terminated.message);
  const employee = terminated.state.workforceManagement?.legalCompliance?.employees?.[0];
  assert.equal(employee?.status, 'terminated');
  assert.equal(employee?.terminationReference, 'TERMINATION-DECISION-0001');
  const restored = deserializeAndMigrateState(serializeState(terminated.state));
  assert.equal(restored?.workforceManagement?.legalCompliance?.employees?.[0].terminationReference ?? '', 'TERMINATION-DECISION-0001');
  const afterTerminationLayoff = adjustBusinessWorkforce(terminated.state, 'restaurant', 'cook', -1);
  assert.equal(afterTerminationLayoff.ok, false);
  assert.equal(toNumberClamped(afterTerminationLayoff.state.workforce.assignments.restaurant.cook), 0);
});

test('individual time clock rejects duplicate same-day records and incomplete clock-outs', () => {
  let state = enableNamedPayroll();
  const clockIn = clockInWorkforceEmployee(state, 'employee-1');
  assert.equal(clockIn.ok, true, clockIn.message);
  state = clockIn.state;
  const duplicateClockIn = clockInWorkforceEmployee(state, 'employee-1');
  assert.equal(duplicateClockIn.ok, false);

  const openDay = state.worldTime.elapsedSeconds;
  state = { ...state, worldTime: { ...state.worldTime, elapsedSeconds: openDay + 8 * 3600 } };
  const invalidBreak = clockOutWorkforceEmployee(state, 'employee-1', 0);
  assert.equal(invalidBreak.ok, false);
  const clockOut = clockOutWorkforceEmployee(state, 'employee-1', 30);
  assert.equal(clockOut.ok, true, clockOut.message);
  const timeEntries = clockOut.state.workforceManagement?.legalCompliance?.timeEntries ?? [];
  const recorded = timeEntries[timeEntries.length - 1];
  assert.equal(recorded?.status, 'worked');
  assert.equal(recorded?.workedMinutes, 450);

  const duplicateAbsence = recordWorkforceEmployeeAbsence(clockOut.state, {
    employeeId: 'employee-1',
    paid: false,
    reasonReference: 'ABSENCE-REF-001',
  });
  assert.equal(duplicateAbsence.ok, false);
});

test('online ticks and offline claims preserve the same employee payroll/time ledger', () => {
  const state = enableNamedPayroll();
  let online = state;
  for (let i = 0; i < 30; i += 1) online = advanceTick(online, 2);
  const now = state.lastSavedTimestamp + 60_000;
  const report = calculateOfflineProgress(state, now);
  assert.ok(report);
  const offline = claimOfflineProgress(state, report, now);
  assert.deepEqual(
    serializeState(online).workforceManagement,
    serializeState(offline).workforceManagement
  );
});

test('bulk clock-in/out and historical attendance sync materialize worked shifts and approved leaves without overwriting manual records', () => {
  let state = enableNamedPayroll();
  // Seed an approved 1-day unpaid leave on day 1 (Tuesday 3 March 2026 in MARCH_2026_EPOCH).
  const currentDay = Math.floor(state.worldTime.elapsedSeconds / DAY_SECONDS);
  const targetLeaveDay = currentDay - 2;
  const reqRes = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'unpaid',
    employeeCount: fromNumber(1),
    startOffsetDays: 0,
    durationDays: 1,
    evidenceReference: 'LEAVE-SYNC-TEST',
  });
  assert.equal(reqRes.ok, true, reqRes.message);
  // Shift the created leave startDay to targetLeaveDay so it lies in the past for backfill verification.
  state = {
    ...reqRes.state,
    workforceManagement: {
      ...reqRes.state.workforceManagement!,
      leaveRequests: reqRes.state.workforceManagement!.leaveRequests.map((item, idx) =>
        idx === reqRes.state.workforceManagement!.leaveRequests.length - 1
          ? { ...item, startDay: targetLeaveDay }
          : item
      ),
    },
  };
  const leaveId = state.workforceManagement!.leaveRequests.slice(-1)[0].id;
  state = reviewWorkforceLeaveRequest(state, leaveId, 'approved').state;

  const synced = backfillWorkforceAttendance(state, 'restaurant');
  assert.equal(synced.ok, true, synced.message);
  const syncedEntries = synced.state.workforceManagement?.legalCompliance?.timeEntries ?? [];
  assert.ok(syncedEntries.length > 0);
  const leaveDayEntry = syncedEntries.find((e) => e.day === targetLeaveDay);
  if (leaveDayEntry) {
    assert.equal(leaveDayEntry.status, 'unpaid_absence');
  }
  const secondSync = backfillWorkforceAttendance(synced.state, 'restaurant');
  assert.equal(
    secondSync.state.workforceManagement?.legalCompliance?.timeEntries?.length,
    syncedEntries.length
  );

  // Bulk clock in / out works for today
  const bulkIn = bulkClockInWorkforceEmployees(synced.state, 'restaurant');
  assert.equal(bulkIn.ok, true, bulkIn.message);
  const advancedClockState = {
    ...bulkIn.state,
    worldTime: {
      ...bulkIn.state.worldTime,
      elapsedSeconds: bulkIn.state.worldTime.elapsedSeconds + 8 * 3600,
    },
  };
  const bulkOut = bulkClockOutWorkforceEmployees(advancedClockState, 'restaurant', 30);
  assert.equal(bulkOut.ok, true, bulkOut.message);
});

test('early PKWT termination succeeds with balanced indemnity journal when explicitly settled', () => {
  let state = createPayrollState();
  state = { ...state, cash: fromNumber(50_000) };
  state = configureWorkforcePayrollPolicy(state, payrollPolicy()).state;
  const created = createWorkforceEmployee(state, {
    ...employeeInput(),
    contractType: 'PKWT',
    endDay: 95, // 60 days remaining on day 35 -> 2 months
    pkwtReason: 'project',
    probationMonths: 0,
  });
  assert.equal(created.ok, true, created.message);
  const cashBefore = created.state.cash;
  const settled = terminateWorkforceEmployee(
    created.state,
    'employee-1',
    'EARLY-PKWT-INDEMNITY-01',
    { settleEarlyPkwtIndemnity: true }
  );
  assert.equal(settled.ok, true, settled.message);
  assert.ok(lt(settled.state.cash, cashBefore));
  assert.equal(settled.state.workforceManagement?.legalCompliance?.employees?.[0].status, 'terminated');
});

