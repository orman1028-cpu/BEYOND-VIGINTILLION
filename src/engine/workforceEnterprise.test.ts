import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber, gt, gte, ZERO } from './bigNum';
import type { GameState } from './types';
import {
  advanceTick,
  claimOfflineProgress,
  createInitialState,
  createWorkforceLeaveRequest,
  reviewWorkforceLeaveRequest,
  setWorkforceBusinessSchedule,
} from './gameEngine';
import { calculateOfflineProgress } from './idle';
import { JOB_ROLES, getBusinessWorkforceDemand, getRoleEducation } from './workforce';
import { computeEconomy } from './economy';
import { serializeState, deserializeAndMigrateState, SAVE_SCHEMA_VERSION } from './saveManager';
import { ACHIEVEMENTS } from './data/milestones';
import { computeAchievementRequirementProgress } from './AchievementProgress';
import {
  WORKFORCE_BENEFITS_TIERS,
  WORKFORCE_JOB_GRADES,
  WORKFORCE_LEAVE_CATALOG,
  WORKFORCE_MATURITY_TIERS,
  WORKFORCE_RECRUITMENT_STRATEGIES,
  WORKFORCE_RIVAL_ARCHETYPES,
  WORKFORCE_STRATEGIES,
  WORKFORCE_TRAINING_PROGRAMS,
  advanceWorkforceCandidate,
  advanceWorkforceDailyTick,
  calculateWorkforceStrategyEffects,
  computeWorkforceIntelligence,
  conductWorkforcePerformanceReview,
  fileWorkforceGrievance,
  getSickLeavePayFactorPct,
  investWorkforceTraining,
  isProtectedStatutoryLeave,
  negotiateWorkforceUnion,
  promoteWorkforceRoleGrade,
  recordWorkforceIncident,
  resolveWorkforceGrievance,
  resolveWorkforceIncident,
  setWorkforceBenefitsTier,
  setWorkforceBonusPoolPct,
  setWorkforceRecruitmentStrategy,
  setWorkforceSalaryBand,
  simulateWorkforceScenario,
  sourceWorkforceCandidates,
  toggleWorkforceStrategy,
  transferWorkforceEmployees,
  updateWorkforceCompanyPolicy,
} from './workforceEnterprise';
import { verifyWorkforceEmploymentTenure } from './workforceLegal';
import { TALENT_TIER_REGISTRY, isTalentTierId } from './talent';

function createSeededBusinessState(): GameState {
  const base = createInitialState(1_000_000);
  const restState = { owned: 1, level: 1, branches: 1 };
  const coffeeState = { owned: 1, level: 1, branches: 1 };
  const restDemand = getBusinessWorkforceDemand('restaurant', restState);
  const coffeeDemand = getBusinessWorkforceDemand('coffee_shop', coffeeState);
  return {
    ...base,
    cash: fromNumber(50_000_000),
    lifetimeEarned: fromNumber(50_000_000),
    runEarned: fromNumber(50_000_000),
    businesses: {
      ...base.businesses,
      restaurant: restState,
      coffee_shop: coffeeState,
    },
    workforce: {
      ...base.workforce,
      assignments: {
        restaurant: restDemand,
        coffee_shop: coffeeDemand,
      },
    },
  };
}

test('blueprint catalogs expose all 11 leave types, 6 recruitment strategies, 9 strategies, 6 training programs, 7 grades, 7 maturity tiers, and 3 rival archetypes', () => {
  assert.equal(Object.keys(WORKFORCE_LEAVE_CATALOG).length, 11);
  assert.equal(Object.keys(WORKFORCE_RECRUITMENT_STRATEGIES).length, 6);
  assert.equal(WORKFORCE_STRATEGIES.length, 9);
  assert.equal(WORKFORCE_TRAINING_PROGRAMS.length, 6);
  assert.equal(Object.keys(WORKFORCE_BENEFITS_TIERS).length, 4);
  assert.equal(WORKFORCE_JOB_GRADES.length, 7);
  assert.equal(WORKFORCE_MATURITY_TIERS.length, 7);
  assert.equal(WORKFORCE_RIVAL_ARCHETYPES.length, 3);
  assert.equal(ACHIEVEMENTS.filter((a) => a.category === 'workforce').length, 10);
});

test('progressive sick leave pay schedule follows UU 27/2026 100/75/50/25% brackets and blocks arbitrary rejection of protected leaves', () => {
  assert.equal(getSickLeavePayFactorPct(1), 100);
  assert.equal(getSickLeavePayFactorPct(4), 100);
  assert.equal(getSickLeavePayFactorPct(5), 75);
  assert.equal(getSickLeavePayFactorPct(8), 75);
  assert.equal(getSickLeavePayFactorPct(9), 50);
  assert.equal(getSickLeavePayFactorPct(12), 50);
  assert.equal(getSickLeavePayFactorPct(13), 25);

  assert.equal(isProtectedStatutoryLeave('sick'), true);
  assert.equal(isProtectedStatutoryLeave('menstrual'), true);
  assert.equal(isProtectedStatutoryLeave('maternity'), true);
  assert.equal(isProtectedStatutoryLeave('extended_maternity'), true);
  assert.equal(isProtectedStatutoryLeave('miscarriage'), true);
  assert.equal(isProtectedStatutoryLeave('spousal_birth'), true);
  assert.equal(isProtectedStatutoryLeave('long_service'), true);
  assert.equal(isProtectedStatutoryLeave('annual'), false);
  assert.equal(isProtectedStatutoryLeave('unpaid'), false);

  let state = createSeededBusinessState();
  const sickReq = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'sick',
    employeeCount: 1,
    startOffsetDays: 0,
    durationDays: 3,
    continuousSickMonths: 6,
    evidenceReference: 'MED-CERT-001',
  });
  assert.equal(sickReq.ok, true);
  state = sickReq.state;
  const reqId = state.workforceManagement!.leaveRequests[0].id;
  assert.equal(state.workforceManagement!.leaveRequests[0].payFactorPct, 75);
  assert.equal(state.workforceManagement!.leaveRequests[0].protectionLevel, 'protected_statutory');

  // Cannot arbitrarily reject protected statutory leave
  const rejected = reviewWorkforceLeaveRequest(state, reqId, 'rejected');
  assert.equal(rejected.ok, false);

  // Can verify & approve protected leave
  const approved = reviewWorkforceLeaveRequest(state, reqId, 'approved');
  assert.equal(approved.ok, true);
});

test('long-service rest requires 5 years verified tenure and precludes annual leave in the same cycle', () => {
  let state = createSeededBusinessState();
  state = {
    ...state,
    worldTime: { ...state.worldTime, elapsedSeconds: 2_000 * 86_400 },
  };
  const verified = verifyWorkforceEmploymentTenure(state, 'restaurant', 'cook', fromNumber(2), 100, 'HR-FILE-1900');
  assert.equal(verified.ok, true);
  state = verified.state;

  const lsCreate = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'long_service',
    employeeCount: 1,
    startOffsetDays: 0,
    durationDays: 30,
  });
  assert.equal(lsCreate.ok, true);
  const lsApproved = reviewWorkforceLeaveRequest(lsCreate.state, lsCreate.state.workforceManagement!.leaveRequests[0].id, 'approved');
  assert.equal(lsApproved.ok, true);
  state = lsApproved.state;

  // Annual leave in same 365-day cycle is blocked after long-service rest
  const annualCreate = createWorkforceLeaveRequest(state, {
    businessId: 'restaurant',
    roleId: 'cook',
    type: 'annual',
    employeeCount: 1,
    startOffsetDays: 5,
    durationDays: 2,
  });
  assert.equal(annualCreate.ok, true);
  const annualId = annualCreate.state.workforceManagement!.leaveRequests[1].id;
  const annualApproved = reviewWorkforceLeaveRequest(annualCreate.state, annualId, 'approved');
  assert.equal(annualApproved.ok, false);
});

test('workforce candidates use shared deterministic talent tiers and persist them through save round-trip', () => {
  const state = createSeededBusinessState();
  const first = sourceWorkforceCandidates(state, 'restaurant', 'cook', 5);
  const second = sourceWorkforceCandidates(state, 'restaurant', 'cook', 5);
  assert.equal(first.ok, true);
  const candidates = first.state.workforceManagement!.enterprise!.candidates;
  const generated = candidates.slice(-5);
  assert.equal(generated.length, 5);
  assert.ok(generated.every((candidate) => isTalentTierId(candidate.tierId)));
  assert.ok(generated.every((candidate) =>
    TALENT_TIER_REGISTRY.some((tier) => tier.id === candidate.tierId)
  ));
  assert.deepEqual(
    generated.map((candidate) => candidate.tierId),
    second.state.workforceManagement!.enterprise!.candidates.slice(-5).map((candidate) => candidate.tierId)
  );

  const tierCosts = generated.map((candidate) =>
    TALENT_TIER_REGISTRY.find((tier) => tier.id === candidate.tierId)!.compensationFactor
  );
  assert.ok(tierCosts.every((factor) => Number.isFinite(factor) && factor > 0));

  const restored = deserializeAndMigrateState(serializeState(first.state));
  assert.ok(restored, 'Sourced workforce candidates must survive save migration');
  const restoredCandidates = restored.workforceManagement!.enterprise!.candidates.slice(-5);
  assert.deepEqual(
    restoredCandidates.map((candidate) => candidate.tierId),
    generated.map((candidate) => candidate.tierId)
  );
});

test('candidate marketplace pipeline runs deterministically from sourcing through onboarding and inter-business transfer', () => {
  let state = createSeededBusinessState();
  state = setWorkforceRecruitmentStrategy(state, 'executive_search').state;
  const sourced = sourceWorkforceCandidates(state, 'restaurant', 'cook', 2);
  assert.equal(sourced.ok, true);
  state = sourced.state;
  const cand = state.workforceManagement!.enterprise!.candidates[0];
  assert.ok(cand.attributes.education >= 0 && cand.attributes.ambition >= 0);

  state = advanceWorkforceCandidate(state, cand.id, 'assess').state;
  state = advanceWorkforceCandidate(state, cand.id, 'interview').state;
  state = advanceWorkforceCandidate(state, cand.id, 'offer', cand.attributes.salaryExpectation + 0.05).state;
  const beforeCash = state.cash;
  const hired = advanceWorkforceCandidate(state, cand.id, 'hire');
  assert.equal(hired.ok, true);
  assert.ok(gt(beforeCash, hired.state.cash));
  state = hired.state;

  // Inter-business transfer preserves single source of truth
  const xfer = transferWorkforceEmployees(state, 'restaurant', 'coffee_shop', 'cook', fromNumber(1), 'Peak shift balancing');
  assert.equal(xfer.ok, true);
  assert.equal(xfer.state.workforceManagement!.enterprise!.transfers.length, 1);
});

test('strategies, training, benefits, wellbeing, incidents, grievances, union dispute, and scenario simulator integrate with economy & save round-trip', () => {
  let state = createSeededBusinessState();
  const baseEcon = computeEconomy(state);
  assert.deepEqual(calculateWorkforceStrategyEffects(state), { productivityMult: 1, payrollCostMult: 1, disputePenaltyMult: 1 });

  state = toggleWorkforceStrategy(state, 'talent_premium').state;
  state = toggleWorkforceStrategy(state, 'global_talent').state;
  state = setWorkforceBenefitsTier(state, 'competitive').state;
  state = setWorkforceBonusPoolPct(state, 5).state;
  state = setWorkforceSalaryBand(state, 'cook', 1.25).state;
  state = investWorkforceTraining(state, 'corporate_academy', 'restaurant').state;
  state = conductWorkforcePerformanceReview(state, 'restaurant', 'cook').state;
  state = promoteWorkforceRoleGrade(state, 'restaurant', 'cook').state;
  state = updateWorkforceCompanyPolicy(state, { collectiveHolidayExcludesAnnual: true }).state;

  const boostedEcon = computeEconomy(state);
  assert.ok(gt(boostedEcon.revenuePerSec, ZERO));
  assert.ok(calculateWorkforceStrategyEffects(state).productivityMult > 1);
  assert.ok(calculateWorkforceStrategyEffects(state).payrollCostMult > 1);
  assert.ok(boostedEcon.revenuePerSec.e > baseEcon.revenuePerSec.e || gt(boostedEcon.revenuePerSec, baseEcon.revenuePerSec));

  // Incidents, grievances, union dispute reduce compliance/productivity until resolved
  state = recordWorkforceIncident(state, 'restaurant', 'critical', 'Kitchen ventilation fault').state;
  state = fileWorkforceGrievance(state, 'restaurant', 'overtime', 'Unbalanced night shifts').state;
  state = negotiateWorkforceUnion(state, 'trigger_dispute', 'Shift differential').state;
  const disputeSnap = computeWorkforceIntelligence(state, computeEconomy(state));
  assert.ok(disputeSnap.complianceScore < 85);
  assert.equal(calculateWorkforceStrategyEffects(state).disputePenaltyMult, 0.85);

  const incId = state.workforceManagement!.enterprise!.incidents[0].id;
  const grvId = state.workforceManagement!.enterprise!.grievances[0].id;
  state = resolveWorkforceIncident(state, incId, 'Replaced exhaust assembly').state;
  state = resolveWorkforceGrievance(state, grvId, 'Balanced rotation approved').state;
  state = negotiateWorkforceUnion(state, 'bargain').state;
  const resolvedSnap = computeWorkforceIntelligence(state, computeEconomy(state));
  assert.ok(resolvedSnap.complianceScore > disputeSnap.complianceScore);

  // What-if scenario simulator never mutates state
  const scenario = simulateWorkforceScenario(resolvedSnap, {
    headcountDeltaPct: 15,
    salaryMult: 1.05,
    shiftCount: 2,
    trainingBoost: 10,
    automationPct: 12,
  });
  assert.ok(Number.isFinite(scenario.projectedCoveragePct));
  assert.ok(scenario.verdict.length > 5);

  // Save/restore round-trip preserves v19 schema and enterprise state
  const restored = deserializeAndMigrateState(serializeState(state));
  assert.ok(restored !== null);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.workforceManagement!.enterprise!.trainingPrograms.length, 1);
  assert.equal(restored.workforceManagement!.enterprise!.activeStrategies.length, 2);
  assert.equal(restored.workforceManagement!.enterprise!.promotions.length, 1);
  assert.equal(restored.workforceManagement!.enterprise!.union.collectiveBargainingActive, true);

  // Achievements evaluate cleanly
  const wfAchievements = ACHIEVEMENTS.filter((a) => a.category === 'workforce');
  const progress = computeAchievementRequirementProgress(restored, wfAchievements);
  assert.equal(progress.get('ach_wf_global_talent')?.met, true);
});

test('salary bands, V2 specialist role merge, multi-shift expense scaling, cohort transfers, and daily tick online/offline parity', () => {
  // V2 specialist roles are merged into JOB_ROLES and discoverable by education
  assert.ok(JOB_ROLES.ml_engineer);
  assert.equal(getRoleEducation('ml_engineer'), 'tertiary');

  let state = createSeededBusinessState();
  // Salary band adjustment scales payrollCostMult cleanly while preserving zero-baseline behavior when unset
  const bandRes = setWorkforceSalaryBand(state, 'cook', 1.5);
  assert.equal(bandRes.ok, true);
  assert.ok(calculateWorkforceStrategyEffects(bandRes.state).payrollCostMult > 1);

  // Multi-shift scales expenses proportionally (closing free revenue exploit)
  const singleShiftEcon = computeEconomy(state);
  const tripleShift = setWorkforceBusinessSchedule(state, 'restaurant', {
    shiftsPerDay: 3,
    workDaysPerWeek: 5,
    hoursPerShift: 8,
    shiftStartHour: 8,
    jurisdictionId: 'ID',
  });
  assert.equal(tripleShift.ok, true);
  const multiShiftEcon = computeEconomy(tripleShift.state);
  assert.ok(gt(multiShiftEcon.expensesPerSec, singleShiftEcon.expensesPerSec));

  // Hiring candidate creates verified tenure cohort & transfers preserve verified cohorts cleanly
  let pipeline = sourceWorkforceCandidates(state, 'restaurant', 'cook', 1).state;
  const candId = pipeline.workforceManagement!.enterprise!.candidates[0].id;
  pipeline = advanceWorkforceCandidate(pipeline, candId, 'assess').state;
  pipeline = advanceWorkforceCandidate(pipeline, candId, 'interview').state;
  pipeline = advanceWorkforceCandidate(pipeline, candId, 'offer', 1.5).state;
  pipeline = advanceWorkforceCandidate(pipeline, candId, 'hire').state;
  assert.ok((pipeline.workforceManagement?.legalCompliance?.employmentCohorts?.length ?? 0) >= 1);

  const transferred = transferWorkforceEmployees(pipeline, 'restaurant', 'coffee_shop', 'cook', fromNumber(1), 'Cross-store coverage');
  assert.equal(transferred.ok, true);
  const coffeeCohorts = (transferred.state.workforceManagement?.legalCompliance?.employmentCohorts ?? []).filter(
    (c) => c.businessId === 'coffee_shop' && c.roleId === 'cook'
  );
  assert.ok(coffeeCohorts.length >= 1 && coffeeCohorts[0].tenureVerified === true);

  // Online ticks across a full 24h day boundary produce identical workforceManagement state as offline progression
  const startState = { ...transferred.state, essentialServices: { ...transferred.state.essentialServices, enabled: false } };
  let online = startState;
  for (let i = 0; i < 60; i += 1) {
    online = advanceTick(online, 1440);
  }
  const endTs = startState.lastSavedTimestamp + 86_400_000;
  const report = calculateOfflineProgress(startState, endTs);
  assert.ok(report);
  const offline = claimOfflineProgress(startState, report, endTs);
  assert.deepEqual(
    serializeState(online).workforceManagement,
    serializeState(offline).workforceManagement
  );
  assert.ok(gte(fromNumber(1), ZERO));
});

test('candidate sourcing produces zero duplicate names across repeated large batches', () => {
  let state = createSeededBusinessState();
  for (let round = 0; round < 30; round += 1) {
    const res = sourceWorkforceCandidates(state, 'restaurant', 'cook', 5);
    assert.equal(res.ok, true);
    state = res.state;
  }
  const candidates = state.workforceManagement!.enterprise!.candidates;
  assert.equal(candidates.length, 150);
  const uniqueNames = new Set(candidates.map((c) => c.fullName.toLowerCase()));
  assert.equal(uniqueNames.size, 150);
});

