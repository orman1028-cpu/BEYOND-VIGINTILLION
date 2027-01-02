import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import { cmp, fromNumber, ZERO } from './bigNum';
import { loadGameFromStorage, saveGameToStorage, type StorageLike } from './saveManager';
import {
  advanceOrganizationSimulation,
  appointCandidate,
  calculateOrganizationEffects,
  createInitialOrganizationState,
  createInitialPlayerProfile,
  dismissExecutive,
  generateCandidatesForRole,
  getExecutiveKpi,
  getAvailablePlayerTitles,
  getPlayerCareerProfilePresentation,
  getPlayerSystemVerifiedTitle,
  hasPlayerCompanyOwnership,
  getOrganizationRole,
  getRoleEligibility,
  getOrganizationRoles,
  normalizeOrganizationState,
  normalizePlayerProfile,
  resetOrganizationForAscension,
  setExecutiveAutonomy,
  setSuccessionPlan,
  transferExecutive,
  updateExecutiveGovernance,
  updatePlayerProfile,
} from './organization';
import type { ExecutiveAppointment } from './types';
import { TALENT_TIER_REGISTRY, getTalentTierForSeed, isTalentTierId } from './talent';

test('talent tier registry is deterministic, shared and weighted across all eight ranks', () => {
  assert.equal(TALENT_TIER_REGISTRY.length, 8);
  assert.equal(TALENT_TIER_REGISTRY.reduce((total, tier) => total + tier.rarityWeight, 0), 10_000);
  const tiers = Array.from({ length: 10_000 }, (_, seed) => getTalentTierForSeed(seed));
  for (const tier of TALENT_TIER_REGISTRY) {
    assert.equal(tiers.filter((value) => value === tier.id).length, tier.rarityWeight);
  }
  assert.equal(getTalentTierForSeed(512), getTalentTierForSeed(512));
  assert.equal(isTalentTierId('platinum'), true);
  assert.equal(isTalentTierId('legendary'), false);
});

test('new saves initialize a stable player identity and an empty governed organization', () => {
  const profile = createInitialPlayerProfile(1234);
  const organization = createInitialOrganizationState();

  assert.equal(profile.displayName, 'Founder');
  assert.equal(profile.title, 'Employment Offer Pending');
  assert.equal(profile.createdAt, 1234);
  assert.equal(organization.appointments.length, 0);
  assert.deepEqual(organization.successionPlans, {});
  assert.equal(organization.governance.riskAppetite, 'balanced');
  assert.equal(organization.governance.maximumPayrollSharePct, 2.5);
});

test('legacy or malformed player identity is normalized without trusting invalid values', () => {
  const profile = normalizePlayerProfile({
    displayName: '  Sovereign Founder  ',
    title: 'Untrusted title',
    biography: 'A controlled biography',
    emblem: 'not-a-real-emblem',
    createdAt: -1,
  }, 5000);

  assert.equal(profile.displayName, 'Sovereign Founder');
  assert.equal(profile.title, 'Employment Offer Pending');
  assert.equal(profile.emblem, 'crown');
  assert.equal(profile.createdAt, 5000);
});

test('organization role catalogue includes board, C-suite and sector-to-supervisor layers', () => {
  const roles = getOrganizationRoles();
  const ids = new Set(roles.map((role) => role.id));

  assert.ok(ids.has('independent_director'));
  assert.ok(ids.has('group_ceo'));
  assert.ok(ids.has('cfo'));
  assert.ok(ids.has('sector_president_food'));
  assert.ok(ids.has('subsidiary_ceo_food'));
  assert.ok(ids.has('division_director_food'));
  assert.ok(ids.has('general_manager_food'));
  assert.ok(ids.has('operations_manager_food'));
  assert.ok(ids.has('supervisor_food'));
  assert.equal(ids.size, roles.length);
});

test('executive appointment is deployed in Autonomous mode after eligibility and signing checks', () => {
  const initial = createInitialState(1000);
  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1000);
  const candidate = generated.candidatePool[0];
  const state = { ...initial, cash: fromNumber(1_000_000), organization: generated };
  const economy = {
    totalBusinessesOwned: 1,
    netIncomePerSec: fromNumber(100),
    finance: { totalRevenuePerSec: fromNumber(10) },
  } as unknown as import('./types').EconomicSummary;

  const result = appointCandidate(state, economy, 'group_ceo', candidate.id, 2000);
  assert.equal(result.ok, true);
  const appointment = result.state.organization?.appointments[0];
  assert.equal(appointment?.autonomy, 'autonomous');
  assert.equal(appointment?.deploymentStatus, 'active');
  assert.equal(appointment?.deployedAt, 2000);
  assert.ok(appointment?.tierId);
  assert.ok(cmp(result.state.cash, state.cash) < 0);
});

test('executive appointment is rejected when recurring payroll would consume operating surplus', () => {
  const initial = createInitialState(1000);
  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1000);
  const candidate = generated.candidatePool[0];
  const state = { ...initial, cash: fromNumber(1_000_000), organization: generated };
  const economy = {
    totalBusinessesOwned: 1,
    netIncomePerSec: fromNumber(0.000001),
    finance: { totalRevenuePerSec: fromNumber(10) },
  } as unknown as import('./types').EconomicSummary;

  const result = appointCandidate(state, economy, 'group_ceo', candidate.id, 2000);
  assert.equal(result.ok, false);
  assert.match(result.message, /recurring payroll/i);
  assert.deepEqual(result.state.cash, state.cash);
  assert.equal(result.state.organization?.appointments.length, 0);
});

test('candidate generation is deterministic and refreshes one role without duplicating its shortlist', () => {
  const initial = createInitialOrganizationState();
  const first = generateCandidatesForRole(initial, 'group_ceo', 1000);
  const second = generateCandidatesForRole(first, 'group_ceo', 1000);
  const candidates = second.candidatePool.filter((candidate) => candidate.roleId === 'group_ceo');

  assert.equal(candidates.length, 3);
  assert.equal(new Set(candidates.map((candidate) => candidate.id)).size, 3);
  assert.equal(second.candidateGenerations.group_ceo, 2);
  assert.notEqual(candidates[0].id, first.candidatePool[0].id);
  assert.ok(candidates.every((candidate) => candidate.traits.competence >= 48 && candidate.traits.competence <= 96));
});

test('organization effects are neutral when no AI executive is appointed', () => {
  const effects = calculateOrganizationEffects(createInitialOrganizationState());

  assert.equal(effects.revenueMultiplier, 1);
  assert.equal(effects.expenseMultiplier, 1);
  assert.equal(effects.payrollRatio, 0);
  assert.equal(effects.appointedCount, 0);
});

test('autonomous executive appointments create bounded performance bonuses and recurring payroll', () => {
  const state = createInitialState(1000);
  const baseOrganization = createInitialOrganizationState();
  const ceoCandidate = generateCandidatesForRole(baseOrganization, 'group_ceo', 1000).candidatePool[0];
  const cooCandidate = generateCandidatesForRole(baseOrganization, 'coo', 1000).candidatePool[0];
  const appointments: ExecutiveAppointment[] = [ceoCandidate, cooCandidate].map((candidate) => ({
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  }));
  const organization = {
    ...baseOrganization,
    appointments,
  };
  const effects = calculateOrganizationEffects(organization);
  const economy = computeEconomy({ ...state, organization });

  assert.ok(effects.revenueMultiplier > 1);
  assert.ok(effects.expenseMultiplier < 1);
  assert.ok(effects.payrollRatio > 0);
  assert.ok(economy.globalRevenueMult > 1);
  assert.equal(effects.appointedCount, 2);
});

test('manual delegation reduces execution contribution while preserving appointment data', () => {
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const organization = { ...createInitialOrganizationState(), appointments: [appointment] };
  const autonomous = calculateOrganizationEffects(organization);
  const manualState = setExecutiveAutonomy(organization, appointment.id, 'manual', 2000);
  const manual = calculateOrganizationEffects(manualState);

  assert.ok(manual.revenueMultiplier < autonomous.revenueMultiplier);
  assert.equal(manualState.appointments[0].autonomy, 'manual');
  assert.equal(manualState.appointments[0].id, appointment.id);
});

test('governance policy clamps payroll and delegated capital authority to safe bounds', () => {
  const next = updateExecutiveGovernance(createInitialOrganizationState(), {
    maximumPayrollSharePct: 99,
    delegatedCapitalLimitPct: -10,
    riskAppetite: 'aggressive',
  }, 2000);

  assert.equal(next.governance.maximumPayrollSharePct, 5);
  assert.equal(next.governance.delegatedCapitalLimitPct, 0);
  assert.equal(next.governance.riskAppetite, 'aggressive');
});

test('role eligibility explains why the first executive cannot be hired before the first viable business', () => {
  const state = createInitialState(1000);
  const economy = computeEconomy(state);
  const eligibility = getOrganizationRole('group_ceo');

  assert.ok(eligibility);
  const result = import('./organization').then((module) => module.getRoleEligibility(state, economy, 'group_ceo'));
  return result.then((value) => {
    assert.equal(value.available, false);
    assert.match(value.reason, /active business/i);
  });
});

test('executive KPI score stays within the 0–100 range', () => {
  const state = createInitialState(1000);
  const economy = computeEconomy(state);
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'assisted',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const kpi = getExecutiveKpi(appointment, state, economy);

  assert.ok(kpi.score >= 0 && kpi.score <= 100);
  assert.equal(kpi.label, 'Group CEO');
});

test('organization save normalization removes unknown roles and clamps persisted executive traits', () => {
  const safe = normalizeOrganizationState({
    appointments: [{
      id: 'malformed',
      name: 'Candidate',
      roleId: 'unknown_role',
      autonomy: 'autonomous',
      traits: { competence: 999 },
    }],
    candidatePool: [{
      id: 'candidate',
      name: 'Valid Candidate',
      roleId: 'group_ceo',
      traits: { competence: 999, leadership: -1, integrity: 70, loyalty: 70, adaptability: 70, riskTolerance: 50, strategicIntelligence: 80 },
    }],
  });

  assert.equal(safe.appointments.length, 0);
  assert.equal(safe.candidatePool.length, 1);
  assert.equal(safe.candidatePool[0].traits.competence, 100);
  assert.equal(safe.candidatePool[0].traits.leadership, 0);
});

test('COO autonomous review hires qualified staff through the canonical workforce ledger', () => {
  const state = createInitialState(1000);
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'coo', 1000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const organization = {
    ...createInitialOrganizationState(),
    appointments: [appointment],
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
  };
  const businessState = { owned: 1, level: 1, branches: 1 };
  const testState = {
    ...state,
    businesses: { restaurant: businessState },
    workforce: { assignments: { restaurant: {} } },
    organization,
  };
  const summary = {
    netIncomePerSec: fromNumber(100),
    finance: { debtToAssetRatioPct: 0, totalExpensesPerSec: ZERO },
    workforce: {
      availableByEducation: {
        basic: fromNumber(100_000),
        vocational: fromNumber(100_000),
        tertiary: fromNumber(100_000),
        advanced: fromNumber(100_000),
      },
    },
  } as unknown as import('./types').EconomicSummary;

  const result = advanceOrganizationSimulation(testState, summary, 1);
  const assignments = result.workforce.assignments.restaurant ?? {};

  assert.ok(Object.values(assignments).some((value) => value.m > 0));
  assert.ok(result.organization.decisionLog.some((entry) => entry.category === 'Autonomous operations'));
  assert.ok(result.organization.nextDecisionAtSeconds > result.organization.simulatedSeconds);
});

test('deployment reconciliation resolves reporting chains independent of appointment order', () => {
  const initial = createInitialState(1_000);
  const base = createInitialOrganizationState();
  const ceoCandidate = generateCandidatesForRole(base, 'group_ceo', 1_000).candidatePool[0];
  const cfoCandidate = generateCandidatesForRole(base, 'cfo', 1_000).candidatePool[0];
  const ceo: ExecutiveAppointment = {
    ...ceoCandidate,
    autonomy: 'autonomous',
    deploymentStatus: 'suspended',
    deploymentReason: 'Legacy reporting state awaiting reconciliation.',
    appointedAt: 1_000,
    deployedAt: 1_000,
    lastReviewedAt: 1_000,
  };
  const cfo: ExecutiveAppointment = {
    ...cfoCandidate,
    autonomy: 'autonomous',
    deploymentStatus: 'active',
    appointedAt: 1_000,
    deployedAt: 1_000,
    lastReviewedAt: 1_000,
  };
  const organization = {
    ...base,
    appointments: [cfo, ceo], // child intentionally precedes its parent
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
  };
  const summary = {
    totalBusinessesOwned: 2,
    netIncomePerSec: fromNumber(100),
    finance: {
      debtToAssetRatioPct: 0,
      totalExpensesPerSec: ZERO,
    },
    workforce: {
      availableByEducation: {
        basic: ZERO, vocational: ZERO, tertiary: ZERO, advanced: ZERO,
      },
    },
    sectors: {},
  } as unknown as import('./types').EconomicSummary;

  const result = advanceOrganizationSimulation({ ...initial, organization }, summary, 1);
  assert.equal(result.organization.appointments.find((item) => item.roleId === 'group_ceo')?.deploymentStatus, 'active');
  assert.equal(result.organization.appointments.find((item) => item.roleId === 'cfo')?.deploymentStatus, 'active');
  assert.ok(result.organization.decisionLog.some((entry) =>
    entry.category === 'Deployment restored' && entry.appointmentId === ceo.id
  ));
});

test('CFO autonomous capital authority repays expensive debt without breaching one-day cash reserve', () => {
  const state = createInitialState(1000);
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'cfo', 1000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const organization = {
    ...createInitialOrganizationState(),
    appointments: [appointment],
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
    governance: {
      ...createInitialOrganizationState().governance,
      delegatedCapitalLimitPct: 5,
      requireBoardApprovalForMajorDecisions: false,
    },
  };
  const testState = {
    ...state,
    cash: fromNumber(1_000),
    corporate: {
      ...state.corporate,
      debt: { ...state.corporate.debt, revolving_credit: fromNumber(800) },
    },
    organization,
  };
  const summary = {
    netIncomePerSec: fromNumber(100),
    finance: { debtToAssetRatioPct: 60, totalExpensesPerSec: ZERO },
    workforce: { availableByEducation: { basic: ZERO, vocational: ZERO, tertiary: ZERO, advanced: ZERO } },
  } as unknown as import('./types').EconomicSummary;

  const result = advanceOrganizationSimulation(testState, summary, 1);

  assert.ok(Math.abs(result.cash.m - 9.5) < 1e-12);
  assert.equal(result.cash.e, 2);
  assert.equal(result.corporate.debt.revolving_credit.m, 7.5);
  assert.equal(result.corporate.debt.revolving_credit.e, 2);
  const repaymentJournal = result.corporateRegistry.journalEntries.find((entry) =>
    entry.transactionId.startsWith('autonomous-debt-repayment:')
  );
  assert.ok(repaymentJournal);
  assert.equal(repaymentJournal?.sourceType, 'debt');
  assert.equal(repaymentJournal?.lines.length, 2);
  assert.equal(cmp(repaymentJournal!.lines[0].debit, repaymentJournal!.lines[1].credit), 0);
  assert.ok(result.organization.decisionLog.some((entry) =>
    entry.category === 'Capital allocation' && entry.executionStatus === 'executed' &&
    entry.transactionRefs?.includes(repaymentJournal!.transactionId)
  ));
  const replay = advanceOrganizationSimulation({
    ...testState,
    corporateRegistry: result.corporateRegistry,
  }, summary, 1);
  assert.deepEqual(replay.cash, testState.cash);
  assert.deepEqual(replay.corporate.debt.revolving_credit, testState.corporate.debt.revolving_credit);
  assert.equal(
    replay.corporateRegistry.journalEntries.filter((entry) => entry.transactionId === repaymentJournal!.transactionId).length,
    1
  );
});

test('autonomous executive settings cannot override a disabled group autonomy policy', () => {
  const state = createInitialState(1000);
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'cfo', 1000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const base = createInitialOrganizationState();
  const organization = {
    ...base,
    appointments: [appointment],
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
    governance: { ...base.governance, autonomyEnabled: false },
  };
  const testState = {
    ...state,
    cash: fromNumber(1_000),
    corporate: {
      ...state.corporate,
      debt: { ...state.corporate.debt, revolving_credit: fromNumber(800) },
    },
    organization,
  };
  const summary = {
    netIncomePerSec: fromNumber(100),
    finance: { debtToAssetRatioPct: 60, totalExpensesPerSec: ZERO },
    workforce: { availableByEducation: { basic: ZERO, vocational: ZERO, tertiary: ZERO, advanced: ZERO } },
  } as unknown as import('./types').EconomicSummary;

  const result = advanceOrganizationSimulation(testState, summary, 1);

  assert.deepEqual(result.cash, testState.cash);
  assert.deepEqual(result.corporate.debt.revolving_credit, fromNumber(800));
  assert.equal(result.organization.decisionLog.length, 0);
});

test('candidate catalog retains a complete shortlist for every board, executive and operational role', () => {
  const roles = getOrganizationRoles();
  const generated = roles.reduce(
    (current, role) => generateCandidatesForRole(current, role.id, 5000),
    createInitialOrganizationState()
  );
  const normalized = normalizeOrganizationState(generated);

  assert.equal(roles.length, 107);
  assert.equal(normalized.candidatePool.length, roles.length * 3);
  assert.equal(new Set(normalized.candidatePool.map((candidate) => candidate.id)).size, roles.length * 3);
});

test('executive titles unlock only after verified business ownership and cannot be forged by profile edits', () => {
  const initial = createInitialState(2000);
  assert.deepEqual(getAvailablePlayerTitles(initial), []);
  assert.equal(initial.playerProfile?.title, 'Employment Offer Pending');
  const owner = {
    ...initial,
    businesses: { ...initial.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  assert.deepEqual(getAvailablePlayerTitles(owner), ['Founder & Chairperson']);

  const ascended = { ...owner, prestigeCount: 1 };
  assert.ok(getAvailablePlayerTitles(ascended).includes('Sovereign Founder'));
  const profile = updatePlayerProfile(
    { ...ascended, playerProfile: createInitialPlayerProfile(2000) },
    { title: 'Sovereign Founder' },
    3000
  );
  assert.equal(profile.playerProfile?.title, 'Sovereign Founder');

  const forged = updatePlayerProfile(profile, { title: 'Galactic Emperor' as never }, 4000);
  assert.equal(forged.playerProfile?.title, 'Founder & Chairperson');
});

test('non-owners cannot persist company identity or forged executive titles', () => {
  const initial = createInitialState(1_500);
  const attempted = updatePlayerProfile(initial, {
    companyPublicName: 'Premature Holdings',
    title: 'Founder & Chairperson',
  }, 2_000);
  assert.equal(attempted.playerProfile?.companyPublicName, '');
  assert.equal(attempted.playerProfile?.title, 'Employment Offer Pending');
});

test('career identity presentation follows offer, active employee, resignation, and ownership phases', () => {
  const initial = createInitialState(2_000);
  assert.equal(getPlayerCareerProfilePresentation(initial).value, 'Employment Offer Pending');
  assert.equal(hasPlayerCompanyOwnership(initial), false);
  assert.equal(getPlayerSystemVerifiedTitle(initial), 'Employment Offer Pending');

  const active = {
    ...initial,
    career: { ...initial.career!, status: 'ACTIVE' as const, level: 1 },
  };
  assert.equal(getPlayerCareerProfilePresentation(active).value, 'Junior Employee');
  assert.equal(getPlayerSystemVerifiedTitle(active), 'Junior Employee');

  const dualRole = {
    ...active,
    businesses: { ...active.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  assert.equal(hasPlayerCompanyOwnership(dualRole), true);
  assert.equal(getPlayerCareerProfilePresentation(dualRole).value, 'Junior Employee');
  assert.match(getPlayerCareerProfilePresentation(dualRole).detail, /Independent business owner/);
  assert.equal(getPlayerSystemVerifiedTitle(dualRole), 'Founder & Chairperson');

  const resignedOwner = {
    ...dualRole,
    career: { ...dualRole.career!, status: 'RESIGNED' as const },
  };
  assert.equal(getPlayerCareerProfilePresentation(resignedOwner).value, 'Former TWENTY 8 Employee');
  assert.equal(getPlayerSystemVerifiedTitle(resignedOwner), 'Founder & Chairperson');
});

test('ascension archives executives, clears active appointments and preserves governance policy', () => {
  const candidate = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 5000).candidatePool[0];
  const appointment: ExecutiveAppointment = {
    ...candidate,
    autonomy: 'autonomous',
    appointedAt: 5000,
    lastReviewedAt: 5000,
  };
  const base = createInitialOrganizationState();
  const organization = {
    ...base,
    appointments: [appointment],
    governance: { ...base.governance, riskAppetite: 'conservative' as const, delegatedCapitalLimitPct: 12 },
  };

  const reset = resetOrganizationForAscension(organization, 9000);

  assert.equal(reset.appointments.length, 0);
  assert.equal(reset.formerExecutives.length, 1);
  assert.equal(reset.formerExecutives[0].name, appointment.name);
  assert.equal(reset.formerExecutives[0].departedAt, 9000);
  assert.equal(reset.formerExecutives[0].reason, 'Archived after Ascension');
  assert.equal(reset.governance.riskAppetite, 'conservative');
  assert.equal(reset.governance.delegatedCapitalLimitPct, 12);
  assert.ok(reset.decisionLog.some((entry) => entry.category === 'Ascension'));
});

test('CFO capital authority waits for qualifying board approval when required', () => {
  const state = createInitialState(1000);
  const cfo = generateCandidatesForRole(createInitialOrganizationState(), 'cfo', 1000).candidatePool[0];
  const cfoAppointment: ExecutiveAppointment = {
    ...cfo,
    autonomy: 'autonomous',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const base = createInitialOrganizationState();
  const organization = {
    ...base,
    appointments: [cfoAppointment],
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
    governance: {
      ...base.governance,
      delegatedCapitalLimitPct: 12,
      requireBoardApprovalForMajorDecisions: true,
    },
  };
  const testState = {
    ...state,
    cash: fromNumber(1_000),
    corporate: {
      ...state.corporate,
      debt: { ...state.corporate.debt, revolving_credit: fromNumber(800) },
    },
    organization,
  };
  const summary = {
    netIncomePerSec: fromNumber(100),
    finance: { debtToAssetRatioPct: 60, totalExpensesPerSec: ZERO },
    workforce: { availableByEducation: { basic: ZERO, vocational: ZERO, tertiary: ZERO, advanced: ZERO } },
  } as unknown as import('./types').EconomicSummary;

  const pending = advanceOrganizationSimulation(testState, summary, 1);
  assert.deepEqual(pending.cash, testState.cash);
  assert.deepEqual(pending.corporate.debt.revolving_credit, fromNumber(800));
  assert.ok(pending.organization.decisionLog.some((entry) => entry.category === 'Board review'));

  const directorCandidate = generateCandidatesForRole(base, 'independent_director', 1000).candidatePool[0];
  const director: ExecutiveAppointment = {
    ...directorCandidate,
    traits: { ...directorCandidate.traits, integrity: 100, competence: 100 },
    autonomy: 'assisted',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const riskDirectorCandidate = generateCandidatesForRole(base, 'risk_director', 1000).candidatePool[0];
  const unqualifiedDirector: ExecutiveAppointment = {
    ...riskDirectorCandidate,
    traits: { ...riskDirectorCandidate.traits, integrity: 50, competence: 50 },
    autonomy: 'assisted',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const oneOfTwoApproved = advanceOrganizationSimulation({
    ...testState,
    organization: {
      ...pending.organization,
      appointments: [...pending.organization.appointments, director, unqualifiedDirector],
      simulatedSeconds: 21_599,
      nextDecisionAtSeconds: 21_600,
    },
  }, summary, 1);
  assert.deepEqual(oneOfTwoApproved.cash, testState.cash);
  assert.ok(oneOfTwoApproved.organization.decisionLog.some((entry) => entry.category === 'Board review'));

  const approvedOrganization = {
    ...oneOfTwoApproved.organization,
    appointments: oneOfTwoApproved.organization.appointments.map((item) =>
      item.id === unqualifiedDirector.id
        ? { ...item, traits: { ...item.traits, integrity: 100, competence: 100 } }
        : item
    ),
    simulatedSeconds: 21_599,
    nextDecisionAtSeconds: 21_600,
  };
  const approved = advanceOrganizationSimulation({
    ...testState,
    organization: approvedOrganization,
  }, summary, 1);

  assert.ok(cmp(approved.cash, testState.cash) < 0);
  assert.ok(approved.organization.decisionLog.some(
    (entry) => entry.category === 'Capital allocation' && entry.executionStatus === 'executed' &&
      entry.transactionRefs?.length === 1
  ));
  assert.ok(approved.corporateRegistry.journalEntries.some((entry) =>
    entry.transactionId.startsWith('autonomous-debt-repayment:')
  ));
});

test('succession planning preserves a reserved candidate through vacancy and appoints them end to end', () => {
  const base = createInitialOrganizationState();
  const firstShortlist = generateCandidatesForRole(base, 'group_ceo', 1000);
  const incumbentCandidate = firstShortlist.candidatePool[0];
  const incumbent: ExecutiveAppointment = {
    ...incumbentCandidate,
    autonomy: 'assisted',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const occupied = {
    ...firstShortlist,
    appointments: [incumbent],
    candidatePool: firstShortlist.candidatePool.slice(1),
  };

  const successorShortlist = generateCandidatesForRole(occupied, 'group_ceo', 2000, true);
  const successor = successorShortlist.candidatePool[0];
  const planned = setSuccessionPlan(successorShortlist, 'group_ceo', successor.id, 2500);
  assert.equal(planned.successionPlans.group_ceo, successor.id);

  const refreshed = generateCandidatesForRole(planned, 'group_ceo', 3000, true);
  assert.ok(refreshed.candidatePool.some((candidate) => candidate.id === successor.id));

  const dismissed = dismissExecutive(refreshed, incumbent.id, 'Planned leadership transition', 3500);
  assert.equal(dismissed.appointments.length, 0);
  assert.equal(dismissed.successionPlans.group_ceo, successor.id);

  const state = {
    ...createInitialState(1000),
    cash: fromNumber(1_000),
    organization: dismissed,
  };
  const economy = {
    totalBusinessesOwned: 1,
    netIncomePerSec: fromNumber(100),
    finance: { totalRevenuePerSec: fromNumber(10) },
  } as unknown as import('./types').EconomicSummary;
  const result = appointCandidate(state, economy, 'group_ceo', successor.id, 4000);

  assert.equal(result.ok, true);
  assert.equal(result.state.organization?.appointments[0].id, successor.id);
  assert.equal(result.state.organization?.successionPlans.group_ceo, undefined);
  assert.equal(result.state.organization?.formerExecutives[0].id, incumbent.id);
});

test('organization normalization prevents duplicate incumbents and re-hiring active executives', () => {
  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1000);
  const incumbent: ExecutiveAppointment = {
    ...generated.candidatePool[0],
    autonomy: 'assisted',
    appointedAt: 1000,
    lastReviewedAt: 1000,
  };
  const safe = normalizeOrganizationState({
    ...generated,
    appointments: [incumbent, { ...incumbent, id: 'duplicate-incumbent' }],
    candidatePool: [
      generated.candidatePool[0],
      { ...generated.candidatePool[1], id: generated.candidatePool[0].id },
      generated.candidatePool[2],
    ],
  });

  assert.equal(safe.appointments.length, 1);
  assert.equal(safe.appointments[0].id, incumbent.id);
  assert.equal(safe.candidatePool.length, 1);
  assert.equal(safe.candidatePool[0].id, generated.candidatePool[2].id);
});

test('explicit executive profile save survives reload when autosave is disabled', () => {
  const values = new Map<string, string>();
  const storage: StorageLike = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
    removeItem: (key) => { values.delete(key); },
  };
  const initial = createInitialState(10_000);
  const noAutosave = { ...initial, settings: { ...initial.settings, autoSaveEnabled: false } };
  const updated = updatePlayerProfile(noAutosave, {
    displayName: 'Omega Executive', biography: 'Profile persistence regression fixture.', emblem: 'globe',
  });
  assert.equal(saveGameToStorage(updated, storage).ok, true);
  const restored = loadGameFromStorage(storage);
  assert.ok(restored.state);
  const restoredProfile = restored.state.playerProfile;
  assert.ok(restoredProfile);
  assert.equal(restoredProfile.displayName, 'Omega Executive');
  assert.equal(restoredProfile.biography, 'Profile persistence regression fixture.');
  assert.equal(restoredProfile.emblem, 'globe');
});

test('player biography can be intentionally cleared and remains empty after save normalization', () => {
  const initial = createInitialState(12_000);
  const updated = updatePlayerProfile(initial, { biography: '' });
  assert.equal(updated.playerProfile?.biography, '');

  const normalized = normalizePlayerProfile(updated.playerProfile, initial.createdAt);
  assert.equal(normalized.biography, '');

  const legacyProfile = normalizePlayerProfile({ displayName: 'Legacy Founder' }, initial.createdAt);
  assert.equal(legacyProfile.biography, 'Building a career through disciplined work, continuous learning, and responsible financial decisions.');
});

test('achievement title tiers require both breadth and portfolio depth', () => {
  const base = createInitialState(5_000);
  const strategist = {
    ...base,
    businesses: { ...base.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
    achievements: [
      'ach_first_click',
      'ach_first_business',
      'ach_three_sectors',
      'ach_millionaire',
      'ach_first_ascension',
      'ach_first_research',
    ],
  };
  const strategistTitles = getAvailablePlayerTitles(strategist);
  assert.ok(strategistTitles.includes('Achievement Strategist'));
  assert.equal(strategistTitles.includes('Empire Laureate'), false);

  const laureate = {
    ...strategist,
    achievements: [
      ...strategist.achievements,
      'ach_hundred_clicks',
      'ach_five_sectors',
      'ach_research_portfolio',
      'ach_first_supply_chain',
      'ach_public_service_foundation',
      'ach_executive_bench',
    ],
  };
  assert.ok(getAvailablePlayerTitles(laureate).includes('Empire Laureate'));

  const omega = {
    ...laureate,
    achievements: [
      ...laureate.achievements,
      'ach_three_lvl_10',
      'ach_supply_network',
      'ach_public_service_network',
      'ach_institutional_leadership',
      'ach_market_participant',
      'ach_global_settlements',
      'ach_ten_sectors',
      'ach_vigintillion',
    ],
  };
  assert.ok(getAvailablePlayerTitles(omega).includes('Omega Achievement Architect'));
});

test('transferExecutive enforces governance payroll share cap on promotion', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(1_000_000_000);
  state.businesses.restaurant = { owned: 10, level: 5, branches: 3 };
  state.businesses.farm = { owned: 10, level: 5, branches: 3 };
  state.supplyChain.food_staples.retailInventory = fromNumber(10_000);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(10_000);

  const base = createInitialOrganizationState();
  const cfoCandidate = generateCandidatesForRole(base, 'cfo', 2000).candidatePool[0];
  const ceoRole = getOrganizationRole('group_ceo');
  assert.ok(ceoRole);
  const cfoAppointment: ExecutiveAppointment = {
    ...cfoCandidate,
    autonomy: 'assisted',
    appointedAt: 2000,
    lastReviewedAt: 2000,
  };
  const tightCapOrg = {
    ...base,
    appointments: [cfoAppointment],
    governance: { ...base.governance, maximumPayrollSharePct: 0.5 },
  };
  const testState = { ...state, organization: tightCapOrg };
  const economy = computeEconomy(testState);
  const res = transferExecutive(tightCapOrg, cfoAppointment.id, 'group_ceo', testState, economy, 3000);
  // Group CEO salary ratio is higher than tight 0.5% cap when competence multiplier pushes it over
  const projectedCeoRatio = ceoRole.salaryRatio * (0.82 + (cfoAppointment.traits.competence / 100) * 0.36);
  if (projectedCeoRatio > 0.005 + 1e-9) {
    assert.equal(res.ok, false);
    assert.match(res.message, /payroll share cap/i);
  }
});

test('appointCandidate evaluates payroll cap using role salaryRatio consistently with calculateOrganizationEffects', () => {
  const state = createInitialState(10_000);
  state.cash = fromNumber(1_000_000_000);
  state.businesses.restaurant = { owned: 10, level: 5, branches: 3 };
  state.businesses.farm = { owned: 10, level: 5, branches: 3 };
  state.supplyChain.food_staples.retailInventory = fromNumber(10_000);
  state.supplyChain.food_staples.warehouseInventory = fromNumber(10_000);

  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 7777);
  const candidate = generated.candidatePool[0];
  const ceoRole = getOrganizationRole('group_ceo')!;
  const expectedPayrollRatio = ceoRole.salaryRatio * (0.82 + (candidate.traits.competence / 100) * 0.36);
  const exactCapPct = Math.ceil((expectedPayrollRatio + 0.0002) * 1000) / 10;

  const org = {
    ...generated,
    governance: { ...generated.governance, maximumPayrollSharePct: Math.min(5, Math.max(0.5, exactCapPct)) },
  };
  const candidateState = { ...state, organization: org };
  const economy = computeEconomy(candidateState);
  const appointed = appointCandidate(candidateState, economy, 'group_ceo', candidate.id, 8888);
  assert.equal(appointed.ok, true, appointed.message);
  if (appointed.ok) {
    const effects = calculateOrganizationEffects(appointed.state.organization);
    assert.ok(effects.payrollRatio <= org.governance.maximumPayrollSharePct / 100 + 1e-6);
  }
});

