import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, buyFirstRestaurantWhileEmployed } from '../gameEngine';
import { acceptTxtEmployment } from '../career';
import { fromNumber } from '../bigNum';
import { postPersonalCredit } from '../finance/core';
import {
  buildPlayerEconomicIncomeSummary,
  completeOffboardingAndFinalize,
  createInitialWorkforcePolicyState,
  enqueuePolicyOutboxCommand,
  reopenConflictForVendorBid,
  submitOutsideBusinessDisclosure,
  submitResignationCase,
} from './policyEngine';
import {
  activateManagerAppointment,
  detectDualRoleScheduleConflict,
  evaluateDualRoleProfileState,
  grantExecutiveAppointment,
  registerBusinessOwnership,
  requestManagerAppointment,
  revokeOrResignManagerAppointment,
  terminateBusinessOwnership,
  terminateExecutiveAppointment,
  transitionBusinessOperatingMode,
} from './dualRoleEngine';

const T0 = Date.UTC(2027, 0, 1, 8, 0, 0);

function makeActiveEmployeeState(savingsUsd = 500_000) {
  const base = createInitialState(T0);
  const accepted = acceptTxtEmployment(base);
  assert.equal(accepted.ok, true);
  const credited = postPersonalCredit(accepted.state.personalFinance, {
    idempotencyKey: `dr-seed-${savingsUsd}`,
    sourceType: 'legacy-opening-balance',
    sourceReference: 'seed',
    amount: fromNumber(savingsUsd),
    postedAt: T0,
    description: 'Dual-Role test savings',
  });
  assert.equal(credited.ok, true);
  return {
    ...accepted.state,
    personalFinance: credited.state,
    career: { ...accepted.state.career!, personalSavings: fromNumber(savingsUsd) },
    workforcePolicy: createInitialWorkforcePolicyState(T0, 'GLOBAL-REF', 'ACTIVE'),
  };
}

test('DR-01: Active employee without ownership has no Dual-Role or Executive profile', () => {
  const state = makeActiveEmployeeState();
  const dual = evaluateDualRoleProfileState(state, T0);
  assert.equal(dual.hasActiveEmployment, true);
  assert.equal(dual.hasActiveOwnership, false);
  assert.equal(dual.isDualRole, false);
  assert.equal(dual.showEmployeeProfile, true);
  assert.equal(dual.showOwnerProfile, false);
  assert.equal(dual.showExecutiveProfile, false);
  assert.equal(dual.showDualRoleSwitcher, false);
});

test('DR-02, DR-06 & DR-15: Acquiring ownership keeps employment ACTIVE and does NOT auto-grant Manager or Executive appointments', () => {
  const state = makeActiveEmployeeState();
  const policy0 = state.workforcePolicy!;

  // Validation guard rejects unvalidated purchase
  const unvalidated = registerBusinessOwnership(
    policy0,
    {
      idempotencyKey: 'dr02-invalid',
      entityId: 'restaurant',
      businessName: 'Pending Bistro',
      sectorId: 'food',
      ownershipPct: 100,
      unitsOwned: 1,
      acquisitionValidated: false,
    },
    T0
  );
  assert.equal(unvalidated.ok, false);

  const ownedRes = registerBusinessOwnership(
    policy0,
    {
      idempotencyKey: 'dr02-valid',
      entityId: 'restaurant',
      businessName: 'Sovereign Bistro',
      sectorId: 'food',
      ownershipPct: 100,
      unitsOwned: 1,
      acquisitionValidated: true,
    },
    T0
  );
  assert.equal(ownedRes.ok, true);

  const nextState = {
    ...state,
    businesses: {
      ...state.businesses,
      restaurant: { ...state.businesses.restaurant, owned: 1 },
    },
    workforcePolicy: ownedRes.state,
  };

  // DR-15: Reading dual-role visibility (switching context) is strictly read-only
  const snapshotBefore = JSON.stringify(nextState.workforcePolicy);
  const dual = evaluateDualRoleProfileState(nextState, T0);
  assert.equal(JSON.stringify(nextState.workforcePolicy), snapshotBefore);

  assert.equal(dual.hasActiveEmployment, true);
  assert.equal(dual.hasActiveOwnership, true);
  assert.equal(dual.isDualRole, true);
  assert.equal(dual.showEmployeeProfile, true);
  assert.equal(dual.showOwnerProfile, true);
  assert.equal(dual.showDualRoleSwitcher, true);
  assert.equal(dual.defaultProfileContext, 'employee');
  // DR-02 & DR-06: 100% ownership does NOT auto-create manager or executive appointment!
  assert.equal(dual.hasActiveManagementAppointment, false);
  assert.equal(dual.hasActiveExecutiveAppointment, false);
  assert.equal(dual.showExecutiveProfile, false);
  assert.equal(dual.businesses[0].operatingModeState, 'OWNER_OPERATED');
});

test('DR-03, DR-07, DR-08 & DR-12: Operating mode requires valid manager appointment; resignation enters MANAGER_GAP without deleting business', () => {
  const state = makeActiveEmployeeState();
  const owned = registerBusinessOwnership(
    state.workforcePolicy!,
    {
      idempotencyKey: 'dr07-own',
      entityId: 'restaurant',
      businessName: 'Sovereign Bistro',
      sectorId: 'food',
      ownershipPct: 100,
      unitsOwned: 1,
      acquisitionValidated: true,
    },
    T0
  ).state;

  // DR-12: Cannot switch to MANAGER_OPERATED without active manager appointment
  const blockedMode = transitionBusinessOperatingMode(owned, 'restaurant', 'MANAGER_OPERATED', T0);
  assert.equal(blockedMode.ok, false);

  // DR-07: Request manager appointment -> MANAGER_APPOINTMENT_PENDING
  const requested = requestManagerAppointment(
    owned,
    {
      idempotencyKey: 'dr07-mgr',
      entityId: 'restaurant',
      managerId: 'mgr-1',
      managerName: 'A. Pratama',
      managerKind: 'HIRED_MANAGER',
      monthlyCompensationUsd: 4_500,
    },
    T0
  );
  assert.equal(requested.ok, true);
  assert.equal(requested.state.operatingModeRecords?.restaurant.state, 'MANAGER_APPOINTMENT_PENDING');
  const mgrId = requested.state.managementAppointments![0].appointmentId;

  // Still cannot force MANAGER_OPERATED while appointment is only PENDING
  const stillBlocked = transitionBusinessOperatingMode(requested.state, 'restaurant', 'MANAGER_OPERATED', T0);
  assert.equal(stillBlocked.ok, false);

  // Activate appointment -> MANAGER_OPERATED
  const activated = activateManagerAppointment(requested.state, mgrId, T0 + 1000);
  assert.equal(activated.ok, true);
  assert.equal(activated.state.operatingModeRecords?.restaurant.state, 'MANAGER_OPERATED');
  assert.equal(activated.state.dualRoleAuditLog?.[0].financialEffectUsd, 0);

  // DR-08: Manager resigns -> MANAGER_GAP, ownership & restaurant preserved!
  const resigned = revokeOrResignManagerAppointment(activated.state, mgrId, 'RESIGNED', 'Relocated', T0 + 2000);
  assert.equal(resigned.ok, true);
  assert.equal(resigned.state.operatingModeRecords?.restaurant.state, 'MANAGER_GAP');
  assert.equal(resigned.state.ownershipInterests?.find((o) => o.entityId === 'restaurant')?.status, 'ACTIVE');

  // Autonomous requires automation level >= 1
  const badAuto = transitionBusinessOperatingMode(resigned.state, 'restaurant', 'AUTONOMOUS', T0 + 3000);
  assert.equal(badAuto.ok, false);
  const okAuto = transitionBusinessOperatingMode(resigned.state, 'restaurant', 'AUTONOMOUS', T0 + 3000, {
    automationLevel: 2,
    maintenanceMonthlyUsd: 9_200,
  });
  assert.equal(okAuto.ok, true);
  assert.equal(okAuto.state.operatingModeRecords?.restaurant.state, 'AUTONOMOUS');
});

test('DR-04: Exclusive physical shift conflicts with direct restaurant labor, while governance review never conflicts', () => {
  const conflict = detectDualRoleScheduleConflict([
    {
      kind: 'EMPLOYMENT_SHIFT',
      label: 'TWENTY 8 Morning Shift',
      entityId: 'twenty8',
      startMinuteOfDay: 8 * 60,
      endMinuteOfDay: 16 * 60,
      dayNumber: 1,
      exclusivePhysicalPresence: true,
    },
    {
      kind: 'DIRECT_BUSINESS_LABOR',
      label: 'Restaurant Kitchen Floor',
      entityId: 'restaurant',
      startMinuteOfDay: 12 * 60,
      endMinuteOfDay: 17 * 60,
      dayNumber: 1,
      exclusivePhysicalPresence: true,
    },
  ]);
  assert.equal(conflict.hasConflict, true);
  assert.equal(conflict.conflictingIntervals.length, 1);

  const nonExclusive = detectDualRoleScheduleConflict([
    {
      kind: 'EMPLOYMENT_SHIFT',
      label: 'TWENTY 8 Morning Shift',
      entityId: 'twenty8',
      startMinuteOfDay: 8 * 60,
      endMinuteOfDay: 16 * 60,
      dayNumber: 1,
      exclusivePhysicalPresence: true,
    },
    {
      kind: 'GOVERNANCE_REVIEW',
      label: 'Weekly Owner Financial Review',
      entityId: 'restaurant',
      startMinuteOfDay: 12 * 60,
      endMinuteOfDay: 12 * 60 + 30,
      dayNumber: 1,
      exclusivePhysicalPresence: false,
    },
  ]);
  assert.equal(nonExclusive.hasConflict, false);
});

test('DR-05: Resignation ends active employment while preserving ownership & personal assets', () => {
  const state = makeActiveEmployeeState();
  const bought = buyFirstRestaurantWhileEmployed(state);
  assert.equal(bought.ok, true);
  assert.equal(bought.state.career?.status, 'ACTIVE');
  assert.equal(bought.state.workforcePolicy?.ownershipInterests?.[0].ownershipPct, 100);
  // buyFirstRestaurantWhileEmployed does NOT auto-activate Executive Appointment!
  assert.equal(evaluateDualRoleProfileState(bought.state, T0).hasActiveExecutiveAppointment, false);

  const rsg = submitResignationCase(
    bought.state.workforcePolicy!,
    { idempotencyKey: 'dr05-rsg', reason: 'Going full-time owner', requestEarlyRelease: true },
    T0 + 5000
  );
  assert.equal(rsg.ok, true);
  const done = completeOffboardingAndFinalize(rsg.state, rsg.state.resignationCases[0].caseId, T0 + 6000);
  assert.equal(done.ok, true);

  const finalState = {
    ...bought.state,
    career: { ...bought.state.career!, status: 'RESIGNED' as const, resignedAt: T0 + 6000 },
    workforcePolicy: done.state,
  };
  const dualAfter = evaluateDualRoleProfileState(finalState, T0 + 6000);
  assert.equal(dualAfter.hasActiveEmployment, false);
  assert.equal(dualAfter.hasActiveOwnership, true);
  assert.equal(dualAfter.isDualRole, false);
  assert.equal(dualAfter.showOwnerProfile, true);
  assert.equal(finalState.businesses.restaurant?.owned, 1);
});

test('DR-09, DR-10 & DR-14: Contextual multi-business COI (GREEN on one, AMBER/RED on another) never deletes assets', () => {
  const state = makeActiveEmployeeState();
  let policy = registerBusinessOwnership(
    state.workforcePolicy!,
    {
      idempotencyKey: 'dr14-a',
      entityId: 'restaurant',
      businessName: 'Sovereign Bistro',
      sectorId: 'food',
      ownershipPct: 100,
      unitsOwned: 1,
      acquisitionValidated: true,
    },
    T0
  ).state;
  policy = registerBusinessOwnership(
    policy,
    {
      idempotencyKey: 'dr14-b',
      entityId: 'cafe',
      businessName: 'Velvet Roastery',
      sectorId: 'food',
      ownershipPct: 60,
      unitsOwned: 2,
      acquisitionValidated: true,
    },
    T0 + 100
  ).state;

  policy = submitOutsideBusinessDisclosure(
    policy,
    {
      idempotencyKey: 'coi-rest',
      entityId: 'restaurant',
      entityName: 'Sovereign Bistro',
      industry: 'Food',
      ownershipPct: 100,
      role: 'ACTIVE_OWNER',
      weeklyHours: 6,
      employerRelation: 'NONE',
      hasProcurementInfluence: false,
      usesEmployerAssets: false,
      competesWithEmployer: false,
      proposedMitigation: 'Separate ledger',
    },
    T0 + 200
  ).state;
  policy = submitOutsideBusinessDisclosure(
    policy,
    {
      idempotencyKey: 'coi-cafe',
      entityId: 'cafe',
      entityName: 'Velvet Roastery',
      industry: 'Food',
      ownershipPct: 60,
      role: 'ACTIVE_OWNER',
      weeklyHours: 8,
      employerRelation: 'VENDOR',
      hasProcurementInfluence: false,
      usesEmployerAssets: false,
      competesWithEmployer: false,
      proposedMitigation: 'Recusal on vendor bids',
    },
    T0 + 300
  ).state;
  // Escalate cafe to RED via vendor bid with procurement influence
  policy = reopenConflictForVendorBid(policy, 'cafe', true, T0 + 400).state;

  const multiState = {
    ...state,
    businesses: {
      ...state.businesses,
      restaurant: { ...state.businesses.restaurant, owned: 1 },
      cafe: { ...state.businesses.cafe, owned: 2 },
    },
    workforcePolicy: policy,
  };
  const dual = evaluateDualRoleProfileState(multiState, T0 + 500);
  assert.equal(dual.businesses.length, 2);
  const rest = dual.businesses.find((b) => b.entityId === 'restaurant')!;
  const cafe = dual.businesses.find((b) => b.entityId === 'cafe')!;
  assert.equal(rest.coiTier, 'GREEN');
  assert.equal(cafe.coiTier, 'RED');
  assert.equal(cafe.coiRecusalRequired, true);
  assert.deepEqual(dual.permissions.blockedByRedCoiEntityIds, ['cafe']);
  // Ownership preserved despite RED COI!
  assert.equal(cafe.ownershipStatus, 'ACTIVE');
  assert.equal(cafe.ownershipPct, 60);
});

test('DR-11: Multiple income sources remain strictly separated across ledgers', () => {
  const summary = buildPlayerEconomicIncomeSummary({
    personalSavingsUsd: 250_000,
    transactions: [
      { sourceType: 'txt-payroll', direction: 'credit', amountUsd: 2_816 },
      { sourceType: 'owner-dividend', direction: 'credit', amountUsd: 4_500 },
    ],
    restaurantGrossRevenueUsd: 45_000,
    restaurantDistributableProfitUsd: 9_384,
    executiveProfileEligible: true,
  });
  assert.equal(summary.employmentSalaryReceivedUsd, 2_816);
  assert.equal(summary.ownerDividendReceivedUsd, 4_500);
  assert.equal(summary.totalRecognizedPersonalIncomeUsd, 7_316);
  assert.equal(summary.ledgersSeparated, true);
});

test('DR-13: Explicit Executive Appointment unlocks Executive Profile independently of employment & ownership', () => {
  const state = makeActiveEmployeeState();
  const bought = buyFirstRestaurantWhileEmployed(state);
  assert.equal(bought.ok, true);

  const granted = grantExecutiveAppointment(
    bought.state.workforcePolicy!,
    {
      idempotencyKey: 'dr13-exec',
      entityId: 'restaurant',
      appointingEntityName: 'Personal Restaurant Enterprise',
      executiveTitle: 'Managing Director',
      financialApprovalLimitUsd: 25_000,
    },
    T0 + 1000
  );
  assert.equal(granted.ok, true);
  const withExec = { ...bought.state, workforcePolicy: granted.state };
  const dual = evaluateDualRoleProfileState(withExec, T0 + 1000);
  assert.equal(dual.hasActiveEmployment, true);
  assert.equal(dual.hasActiveOwnership, true);
  assert.equal(dual.hasActiveExecutiveAppointment, true);
  assert.equal(dual.showExecutiveProfile, true);
  assert.equal(dual.permissions.canAccessExecutiveControls, true);

  // Terminating Executive Appointment preserves ownership & employment!
  const term = terminateExecutiveAppointment(
    granted.state,
    granted.state.executiveAppointments![0].appointmentId,
    'Completed term',
    T0 + 2000
  );
  assert.equal(term.ok, true);
  const afterTerm = evaluateDualRoleProfileState({ ...bought.state, workforcePolicy: term.state }, T0 + 2000);
  assert.equal(afterTerm.hasActiveExecutiveAppointment, false);
  assert.equal(afterTerm.hasActiveOwnership, true);
  assert.equal(afterTerm.hasActiveEmployment, true);
});

test('DR-16 & Negative Constraint: Offline pending commands surfaced accurately; ending ownership keeps employment intact', () => {
  const state = makeActiveEmployeeState();
  const bought = buyFirstRestaurantWhileEmployed(state);
  let policy = enqueuePolicyOutboxCommand(bought.state.workforcePolicy!, {
    commandType: 'WORKFORCE_OUTSIDE_BUSINESS_DISCLOSURE',
    idempotencyKey: 'offline-coi-1',
    payloadSummary: 'Queued COI update while offline',
    createdAt: T0 + 100,
  });
  policy = terminateBusinessOwnership(policy, 'restaurant', 'Divested entity', T0 + 200).state;

  const afterDivest = {
    ...bought.state,
    businesses: { ...bought.state.businesses, restaurant: { ...bought.state.businesses.restaurant, owned: 0 } },
    workforcePolicy: policy,
  };
  const dual = evaluateDualRoleProfileState(afterDivest, T0 + 300);
  assert.equal(dual.pendingSyncCount >= 1, true);
  assert.equal(dual.hasActiveEmployment, true);
  assert.equal(dual.hasActiveOwnership, false);
  assert.equal(dual.hasOwnershipHistory, true);
});
