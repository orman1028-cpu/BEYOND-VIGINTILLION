import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromParts, gt, lt, mulScalar, toNumberClamped } from './bigNum';
import {
  createInitialState,
  createWorkforceLeaveRequest,
  createWorkforceRequisition,
  fillWorkforceRequisition,
  recordWorkforceAttendance,
  reviewWorkforceLeaveRequest,
  setWorkforceBusinessSchedule,
} from './gameEngine';
import { computeEconomy } from './economy';
import { getBusinessWorkforceDemand, getBusinessWorkforceMetrics } from './workforce';
import {
  createInitialWorkforceManagementState,
  getWorkforceActiveLeaveCount,
  getWorkforceAnnualLeaveUsage,
  getWorkforceScheduleFactor,
  normalizeWorkforceManagementState,
} from './workforceManagement';
import { deserializeAndMigrateState, serializeState } from './saveManager';

const businessState = { owned: 1, level: 1, branches: 1 };

function makeRestaurantState() {
  const initial = createInitialState(1);
  const demand = getBusinessWorkforceDemand('restaurant', businessState);
  return {
    ...initial,
    businesses: { restaurant: businessState },
    workforce: {
      ...initial.workforce,
      assignments: { restaurant: demand },
    },
  };
}

test('work schedules scale role demand and business capacity in the same proportion', () => {
  const state = makeRestaurantState();
  const baseline = getBusinessWorkforceMetrics(state, 'restaurant', businessState);
  const scheduled = setWorkforceBusinessSchedule(state, 'restaurant', {
    shiftsPerDay: 2,
    workDaysPerWeek: 5,
    hoursPerShift: 8,
    shiftStartHour: 6,
  });

  assert.equal(scheduled.ok, true);
  assert.equal(getWorkforceScheduleFactor(scheduled.state, 'restaurant'), 2);
  const doubledShiftDemand = getBusinessWorkforceMetrics(scheduled.state, 'restaurant', businessState);
  assert.equal(
    toNumberClamped(doubledShiftDemand.requiredEmployees),
    toNumberClamped(baseline.requiredEmployees) * 2
  );
  assert.equal(doubledShiftDemand.staffingCoverage, 0.5);

  const fullyStaffedAssignments = Object.fromEntries(
    Object.entries(state.workforce.assignments.restaurant).map(([roleId, count]) => [roleId, mulScalar(count, 2)])
  );
  const fullyStaffedTwoShiftState = {
    ...scheduled.state,
    workforce: { ...state.workforce, assignments: { restaurant: fullyStaffedAssignments } },
  };
  const baselineRevenue = computeEconomy(state).businesses.restaurant.revenuePerSec;
  const expandedRevenue = computeEconomy(fullyStaffedTwoShiftState).businesses.restaurant.revenuePerSec;
  assert.ok(gt(expandedRevenue, baselineRevenue));
});

test('approved leave reduces operational availability only during its approved simulation days', () => {
  const state = makeRestaurantState();
  const submitted = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'sick',
    employeeCount: 1,
    startOffsetDays: 1,
    durationDays: 2,
  });
  assert.equal(submitted.ok, true);
  const requestId = submitted.state.workforceManagement?.leaveRequests[0]?.id;
  assert.ok(requestId);

  const approved = reviewWorkforceLeaveRequest(submitted.state, requestId!, 'approved');
  assert.equal(approved.ok, true);
  assert.equal(toNumberClamped(getWorkforceActiveLeaveCount(approved.state, 'restaurant', 'cook', 0)), 0);
  assert.equal(toNumberClamped(getWorkforceActiveLeaveCount(approved.state, 'restaurant', 'cook', 1)), 1);
  assert.equal(toNumberClamped(getWorkforceActiveLeaveCount(approved.state, 'restaurant', 'cook', 2)), 1);
  assert.equal(toNumberClamped(getWorkforceActiveLeaveCount(approved.state, 'restaurant', 'cook', 3)), 0);

  const dayOne = {
    ...approved.state,
    worldTime: { ...approved.state.worldTime, elapsedSeconds: 86_400 },
  };
  const cook = getBusinessWorkforceMetrics(dayOne, 'restaurant', businessState).needs.find((item) => item.roleId === 'cook');
  assert.ok(cook);
  assert.equal(toNumberClamped(cook.assigned), 3);
  assert.equal(toNumberClamped(cook.onLeave), 1);
  assert.equal(toNumberClamped(cook.effectiveAssigned), 2);
  assert.equal(toNumberClamped(getWorkforceAnnualLeaveUsage(dayOne, 'restaurant', 'cook', 1)), 0);
});

test('attendance absence throttles revenue and a present correction restores the cohort', () => {
  const state = makeRestaurantState();
  const baselineRevenue = computeEconomy(state).businesses.restaurant.revenuePerSec;
  const absent = recordWorkforceAttendance(state, 'restaurant', 'cook', 1, 'absent');
  assert.equal(absent.ok, true);
  const absentMetrics = getBusinessWorkforceMetrics(absent.state, 'restaurant', businessState);
  const cook = absentMetrics.needs.find((item) => item.roleId === 'cook');
  assert.ok(cook);
  assert.equal(toNumberClamped(cook.absent), 1);
  assert.equal(toNumberClamped(cook.effectiveAssigned), 2);
  const absentRevenue = computeEconomy(absent.state).businesses.restaurant.revenuePerSec;
  assert.ok(lt(absentRevenue, baselineRevenue));

  const corrected = recordWorkforceAttendance(absent.state, 'restaurant', 'cook', 1, 'present');
  assert.equal(corrected.ok, true);
  const correctedCook = getBusinessWorkforceMetrics(corrected.state, 'restaurant', businessState).needs.find((item) => item.roleId === 'cook');
  assert.ok(correctedCook);
  assert.equal(toNumberClamped(correctedCook.absent), 0);
  assert.equal(toNumberClamped(correctedCook.effectiveAssigned), 3);
});

test('annual leave approval requires verified 12-month service and is capped at 12 employee-days', () => {
  const initial = makeRestaurantState();
  const employeeCount = initial.workforce.assignments.restaurant.general_manager;
  const emptyManagement = createInitialWorkforceManagementState();
  const state = {
    ...initial,
    worldTime: { ...initial.worldTime, elapsedSeconds: 365 * 86_400 },
    workforceManagement: {
      ...emptyManagement,
      legalCompliance: {
        ...emptyManagement.legalCompliance!,
        employmentCohorts: [{
          id: 'legacy-tenure-verified',
          businessId: 'restaurant',
          roleId: 'general_manager',
          employeeCount,
          startedDay: 0,
          tenureVerified: true,
          evidenceReference: 'TEST-EVIDENCE-001',
        }],
      },
    },
  };
  const tooLong = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'general_manager',
    type: 'annual',
    employeeCount: 1,
    startOffsetDays: 0,
    durationDays: 13,
  });
  assert.equal(tooLong.ok, true);
  const requestId = tooLong.state.workforceManagement?.leaveRequests[0]?.id;
  assert.ok(requestId);
  const decision = reviewWorkforceLeaveRequest(tooLong.state, requestId!, 'approved');
  assert.equal(decision.ok, false);
  assert.match(decision.message ?? '', /12 employee-day/);
  assert.equal(decision.state.workforceManagement?.leaveRequests[0]?.status, 'pending');
});

test('requisitions reserve vacancies to prevent duplicate hiring requests', () => {
  const state = makeRestaurantState();
  const partial = {
    ...state,
    workforce: {
      ...state.workforce,
      assignments: {
        restaurant: Object.fromEntries(
          Object.entries(state.workforce.assignments.restaurant).filter(([roleId]) => roleId !== 'cook')
        ),
      },
    },
  };
  const first = createWorkforceRequisition(partial, 'restaurant', 'cook', 2, 'high');
  assert.equal(first.ok, true);
  const duplicate = createWorkforceRequisition(first.state, 'restaurant', 'cook', 2, 'normal');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.message ?? '', /already reserved/);
});

test('save migration adds an empty workforce-management layer to legacy v16 saves', () => {
  const state = makeRestaurantState();
  const serialized = serializeState(state);
  const legacy = { ...serialized, schemaVersion: 16 } as Record<string, unknown>;
  delete legacy.workforceManagement;

  const migrated = deserializeAndMigrateState(legacy);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 31);
  assert.deepEqual(migrated.workforceManagement, createInitialWorkforceManagementState());
  assert.equal(migrated.businesses.restaurant.owned, 1);
  assert.ok(migrated.workforce.assignments.restaurant.cook);
});

test('workforce-management normalization rejects malformed records and bounds retained history', () => {
  const normalized = normalizeWorkforceManagementState({
    schedules: {
      restaurant: { shiftsPerDay: 99, workDaysPerWeek: 4, hoursPerShift: 50, shiftStartHour: -2 },
    },
    leaveRequests: [{
      id: 'bad', businessId: 'restaurant', roleId: 'cook', type: 'unknown',
      employeeCount: 1, startDay: 0, durationDays: 1, status: 'approved', createdAt: 1,
    }],
    attendanceEntries: [{
      id: 'ok', businessId: 'restaurant', roleId: 'cook', day: 2,
      employeeCount: 1, status: 'absent', recordedAt: 10,
    }],
  });
  assert.deepEqual(normalized.schedules.restaurant, {
    shiftsPerDay: 3,
    workDaysPerWeek: 5,
    hoursPerShift: 8,
    shiftStartHour: 0,
    shortDayHours: undefined,
    jurisdictionId: 'GLOBAL-REF',
  });
  assert.equal(normalized.leaveRequests.length, 0);
  assert.equal(normalized.attendanceEntries.length, 1);
});


test('workforce leave cohorts retain arbitrary BigNum precision through save and restore', () => {
  const state = makeRestaurantState();
  const hugeCohort = fromParts(2.5, 48);
  const bigState = {
    ...state,
    workforce: {
      ...state.workforce,
      assignments: {
        restaurant: {
          ...state.workforce.assignments.restaurant,
          cook: hugeCohort,
        },
      },
    },
  };
  const requested = createWorkforceLeaveRequest(bigState, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'sick',
    employeeCount: hugeCohort,
    startOffsetDays: 0,
    durationDays: 1,
  });
  assert.equal(requested.ok, true);
  const id = requested.state.workforceManagement?.leaveRequests[0]?.id;
  assert.ok(id);
  const approved = reviewWorkforceLeaveRequest(requested.state, id!, 'approved');
  assert.equal(approved.ok, true);
  assert.ok(eq(
    getWorkforceActiveLeaveCount(approved.state, 'restaurant', 'cook', 0),
    hugeCohort
  ));

  const restored = deserializeAndMigrateState(serializeState(approved.state));
  assert.ok(restored);
  const restoredLeave = restored.workforceManagement?.leaveRequests[0]?.employeeCount;
  assert.ok(restoredLeave);
  assert.ok(eq(restoredLeave, hugeCohort));
  assert.equal(restoredLeave.e, 48);
});


test('recruitment pipeline hires qualified staff in partial and complete cohorts', () => {
  const state = makeRestaurantState();
  const vacant = {
    ...state,
    workforce: {
      ...state.workforce,
      assignments: {
        restaurant: Object.fromEntries(
          Object.entries(state.workforce.assignments.restaurant).filter(([roleId]) => roleId !== 'cook')
        ),
      },
    },
  };
  const requisitionResult = createWorkforceRequisition(vacant, 'restaurant', 'cook', 2, 'high');
  assert.equal(requisitionResult.ok, true);
  const requisitionId = requisitionResult.state.workforceManagement?.requisitions[0]?.id;
  assert.ok(requisitionId);

  const partialHire = fillWorkforceRequisition(requisitionResult.state, requisitionId!, 1);
  assert.equal(partialHire.ok, true);
  assert.equal(toNumberClamped(partialHire.state.workforce.assignments.restaurant.cook), 1);
  assert.equal(toNumberClamped(partialHire.state.workforceManagement!.requisitions[0].filledHeadcount), 1);
  assert.equal(partialHire.state.workforceManagement!.requisitions[0].status, 'open');

  const completedHire = fillWorkforceRequisition(partialHire.state, requisitionId!);
  assert.equal(completedHire.ok, true);
  assert.equal(toNumberClamped(completedHire.state.workforce.assignments.restaurant.cook), 2);
  assert.equal(completedHire.state.workforceManagement!.requisitions[0].status, 'filled');
});


test('shift schedule rejects more than 24 operating hours per day and save normalization repairs it', () => {
  const state = makeRestaurantState();
  const invalid = setWorkforceBusinessSchedule(state, 'restaurant', {
    shiftsPerDay: 3,
    workDaysPerWeek: 7,
    hoursPerShift: 12,
    shiftStartHour: 0,
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.state, state);

  const normalized = normalizeWorkforceManagementState({
    schedules: {
      restaurant: { shiftsPerDay: 3, workDaysPerWeek: 7, hoursPerShift: 12, shiftStartHour: 0 },
    },
  });
  assert.equal(normalized.schedules.restaurant.hoursPerShift, 8);
});
