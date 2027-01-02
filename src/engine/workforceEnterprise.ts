import { BPE_NPC_REGISTRY, ENGLISH_FIRST_NAMES, ENGLISH_LAST_NAMES } from './npc/registry';
import {
  add,
  deserializeBN,
  fromNumber,
  gt,
  gte,
  min,
  serializeBN,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  ONE,
  type BigNum,
} from './bigNum';
import { BUSINESSES, BUSINESS_MAP, SECTORS } from './data/industries';
import { ESSENTIAL_SERVICES } from './data/essentialServices';
import { computeEssentialServicesMetrics } from './essentialServices';
import { JOB_ROLES, computeWorkforceMetrics, getBusinessAssignedWorkers, getBusinessWorkforceMetrics, getRoleEducation } from './workforce';
import { addWorkforceEmploymentCohort } from './workforceLegal';
import { syncWorkforceDailyAttendanceForDay } from './workforcePayroll';
import { getTalentTierDefinition, getTalentTierForKey, getTalentTierForSeed, isTalentTierId } from './talent';
import { TALENT_CATALOG } from './talent/talentCatalog';
import {
  createInitialWorkforceManagementState,
  getCurrentWorkforceDay,
  getWorkforceActiveLeaveCount,
  getWorkforceAbsentCount,
  normalizeWorkforceLegalComplianceState,
} from './workforceManagement';
import type {
  EconomicSummary,
  EducationWorkforceLevel,
  GameState,
  SerializedWorkforceEnterpriseState,
  WorkforceAuditEntry,
  WorkforceBenefitsTier,
  WorkforceCandidate,
  WorkforceEmploymentCohort,
  WorkforceEnterpriseState,
  WorkforceGrievanceRecord,
  WorkforceIncidentRecord,
  WorkforceLeaveType,
  WorkforceRecruitmentStrategy,
  WorkforceStrategyId,
  WorkforceTrainingProgramId,
} from './types';

export interface WorkforceEnterpriseActionResult {
  state: GameState;
  ok: boolean;
  message: string;
}

export interface WorkforceLeaveMeta {
  id: WorkforceLeaveType;
  label: string;
  protectionLevel: 'protected_statutory' | 'optional';
  statutoryRef: string;
  maxDaysLabel: string;
  payRuleLabel: string;
  defaultDays: number;
  requiresEvidence: boolean;
}

/** Statutory leave catalog grounded in Indonesian Law UU 27/2026 (Pasal 118, 120–124, 149). */
export const WORKFORCE_LEAVE_CATALOG: Readonly<Record<WorkforceLeaveType, WorkforceLeaveMeta>> = {
  annual: {
    id: 'annual',
    label: 'Annual Leave',
    protectionLevel: 'optional',
    statutoryRef: 'UU 27/2026 Pasal 118',
    maxDaysLabel: 'Min. 12 workdays / year',
    payRuleLabel: '100% regular wage',
    defaultDays: 1,
    requiresEvidence: false,
  },
  sick: {
    id: 'sick',
    label: 'Sick Leave',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 120 / 149',
    maxDaysLabel: 'Medical duration',
    payRuleLabel: '100% (M1–4) · 75% (M5–8) · 50% (M9–12) · 25% (M13+)',
    defaultDays: 2,
    requiresEvidence: true,
  },
  menstrual: {
    id: 'menstrual',
    label: 'Menstrual Leave',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 120',
    maxDaysLabel: 'Max 2 days / cycle',
    payRuleLabel: '100% regular wage on notification',
    defaultDays: 2,
    requiresEvidence: false,
  },
  maternity: {
    id: 'maternity',
    label: 'Maternity Leave',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 121',
    maxDaysLabel: 'Min. 3 months (90 days)',
    payRuleLabel: '100% regular wage',
    defaultDays: 90,
    requiresEvidence: true,
  },
  extended_maternity: {
    id: 'extended_maternity',
    label: 'Extended Maternity',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 121',
    maxDaysLabel: 'Max +3 months (90 days)',
    payRuleLabel: 'Special medical condition w/ doctor note',
    defaultDays: 90,
    requiresEvidence: true,
  },
  miscarriage: {
    id: 'miscarriage',
    label: 'Miscarriage Rest',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 122',
    maxDaysLabel: '1.5 months (45 days)',
    payRuleLabel: '100% regular wage per medical note',
    defaultDays: 45,
    requiresEvidence: true,
  },
  spousal_birth: {
    id: 'spousal_birth',
    label: 'Spousal Birth Leave',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 123',
    maxDaysLabel: '2 days (+ up to 3 agreed)',
    payRuleLabel: '100% regular wage',
    defaultDays: 2,
    requiresEvidence: true,
  },
  parental: {
    id: 'parental',
    label: 'Parental / Family Care',
    protectionLevel: 'optional',
    statutoryRef: 'Company policy / agreement',
    maxDaysLabel: 'Per agreement',
    payRuleLabel: 'Paid per policy',
    defaultDays: 3,
    requiresEvidence: false,
  },
  family: {
    id: 'family',
    label: 'Family Event / Bereavement',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 124',
    maxDaysLabel: '1–3 days per event',
    payRuleLabel: '100% regular wage',
    defaultDays: 2,
    requiresEvidence: true,
  },
  long_service: {
    id: 'long_service',
    label: 'Long-Service Rest',
    protectionLevel: 'protected_statutory',
    statutoryRef: 'UU 27/2026 Pasal 118',
    maxDaysLabel: '30 calendar days / 5 yrs',
    payRuleLabel: '100% (replaces annual leave that cycle)',
    defaultDays: 30,
    requiresEvidence: false,
  },
  unpaid: {
    id: 'unpaid',
    label: 'Unpaid Leave',
    protectionLevel: 'optional',
    statutoryRef: 'Mutual written agreement',
    maxDaysLabel: 'Per agreement',
    payRuleLabel: '0% regular wage',
    defaultDays: 1,
    requiresEvidence: false,
  },
};

export const WORKFORCE_LEAVE_TYPES = Object.keys(WORKFORCE_LEAVE_CATALOG) as WorkforceLeaveType[];

export function isProtectedStatutoryLeave(type: WorkforceLeaveType): boolean {
  return WORKFORCE_LEAVE_CATALOG[type]?.protectionLevel === 'protected_statutory';
}

/** Progressive Indonesian sick-leave wage continuation schedule. */
export function getSickLeavePayFactorPct(continuousMonths: number): number {
  const m = Math.max(1, Math.floor(Number.isFinite(continuousMonths) ? continuousMonths : 1));
  if (m <= 4) return 100;
  if (m <= 8) return 75;
  if (m <= 12) return 50;
  return 25;
}

export const LONG_SERVICE_QUALIFYING_DAYS = 1_825; // 5 consecutive years

export function getWorkforceLongServiceEligibleCount(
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
      asOfDay - cohort.startedDay < LONG_SERVICE_QUALIFYING_DAYS
    ) return total;
    return add(total, cohort.employeeCount);
  }, ZERO);
  const assigned = state.workforce.assignments[businessId]?.[roleId] ?? ZERO;
  return toNumberClamped(eligible) <= toNumberClamped(assigned) ? eligible : assigned;
}

export function hasLongServiceLeaveInCycle(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string,
  roleId: string,
  day: number
): boolean {
  const cycle = Math.floor(Math.max(0, day) / 365);
  return (state.workforceManagement?.leaveRequests ?? []).some((req) =>
    req.status === 'approved' &&
    req.type === 'long_service' &&
    req.businessId === businessId &&
    req.roleId === roleId &&
    Math.floor(req.startDay / 365) === cycle
  );
}

export interface RecruitmentStrategyDef {
  id: WorkforceRecruitmentStrategy;
  label: string;
  costMult: number;
  speedLabel: string;
  qualityBonus: number;
  loyaltyBonus: number;
  poachRiskDelta: number;
  description: string;
}

export const WORKFORCE_RECRUITMENT_STRATEGIES: Readonly<Record<WorkforceRecruitmentStrategy, RecruitmentStrategyDef>> = {
  bulk: {
    id: 'bulk',
    label: 'Bulk Recruitment',
    costMult: 0.7,
    speedLabel: 'Fast',
    qualityBonus: -8,
    loyaltyBonus: -6,
    poachRiskDelta: 0.08,
    description: 'High-volume hiring at low acquisition cost; lower initial skill filter.',
  },
  selective: {
    id: 'selective',
    label: 'Selective Hiring',
    costMult: 1.15,
    speedLabel: 'Balanced',
    qualityBonus: 8,
    loyaltyBonus: 6,
    poachRiskDelta: -0.04,
    description: 'Structured screening for core operational and supervisory positions.',
  },
  executive_search: {
    id: 'executive_search',
    label: 'Executive Search',
    costMult: 2.1,
    speedLabel: 'Deliberate',
    qualityBonus: 18,
    loyaltyBonus: 4,
    poachRiskDelta: 0.05,
    description: 'Headhunting senior specialists with high leadership and ambition scores.',
  },
  graduate: {
    id: 'graduate',
    label: 'Graduate Recruitment',
    costMult: 0.85,
    speedLabel: 'Seasonal',
    qualityBonus: 2,
    loyaltyBonus: 12,
    poachRiskDelta: -0.06,
    description: 'Early-career hires with strong adaptability and long-term loyalty upside.',
  },
  internal_promotion: {
    id: 'internal_promotion',
    label: 'Internal Promotion',
    costMult: 0.5,
    speedLabel: 'Immediate',
    qualityBonus: 10,
    loyaltyBonus: 16,
    poachRiskDelta: -0.1,
    description: 'Fill openings from proven staff to boost morale, retention, and role fit.',
  },
  global_talent: {
    id: 'global_talent',
    label: 'Global Talent Acquisition',
    costMult: 2.6,
    speedLabel: 'Extended',
    qualityBonus: 24,
    loyaltyBonus: 2,
    poachRiskDelta: 0.09,
    description: 'Cross-border specialists with top-tier skills; carries relocation and visa complexity.',
  },
};

export interface WorkforceStrategyDef {
  id: WorkforceStrategyId;
  label: string;
  productivityDelta: number;
  payrollCostDelta: number;
  moraleDelta: number;
  safetyDelta: number;
  retentionDelta: number;
  fatigueDelta: number;
  skillDelta: number;
  riskSummary: string;
  description: string;
}

export const WORKFORCE_STRATEGIES: readonly WorkforceStrategyDef[] = [
  {
    id: 'lean_workforce',
    label: 'Lean Workforce',
    productivityDelta: 0.05,
    payrollCostDelta: -0.08,
    moraleDelta: -7,
    safetyDelta: -4,
    retentionDelta: -5,
    fatigueDelta: 10,
    skillDelta: 0,
    riskSummary: 'Shortage risk, burnout, and key-person dependency',
    description: 'Prioritize headcount discipline, waste reduction, and tight payroll control.',
  },
  {
    id: 'talent_premium',
    label: 'Talent Premium',
    productivityDelta: 0.09,
    payrollCostDelta: 0.14,
    moraleDelta: 8,
    safetyDelta: 2,
    retentionDelta: 10,
    fatigueDelta: -2,
    skillDelta: 8,
    riskSummary: 'Higher fixed payroll and benefits commitment',
    description: 'Top-quartile compensation to win scarce talent and reduce rival poaching.',
  },
  {
    id: 'talent_development',
    label: 'Talent Development',
    productivityDelta: 0.06,
    payrollCostDelta: 0.05,
    moraleDelta: 7,
    safetyDelta: 3,
    retentionDelta: 8,
    fatigueDelta: -1,
    skillDelta: 12,
    riskSummary: 'Ongoing academy budgets and ramp-up lead time',
    description: 'Build capabilities internally through structured training, certifications, and promotions.',
  },
  {
    id: 'automation_first',
    label: 'Automation-First',
    productivityDelta: 0.12,
    payrollCostDelta: 0.04,
    moraleDelta: -4,
    safetyDelta: 6,
    retentionDelta: -3,
    fatigueDelta: -6,
    skillDelta: 6,
    riskSummary: 'Maintenance overhead and specialized tech talent demand',
    description: 'Pair digital tooling, AI workflows, and robotics with skilled operators.',
  },
  {
    id: 'flexible_workforce',
    label: 'Flexible Workforce',
    productivityDelta: 0.04,
    payrollCostDelta: 0.02,
    moraleDelta: 5,
    safetyDelta: 1,
    retentionDelta: 4,
    fatigueDelta: -7,
    skillDelta: 1,
    riskSummary: 'Higher shift coordination and supervisor planning overhead',
    description: 'Balance shift rotations and cross-coverage to absorb peak demand and leave.',
  },
  {
    id: 'employee_retention',
    label: 'Employee Retention',
    productivityDelta: 0.03,
    payrollCostDelta: 0.06,
    moraleDelta: 10,
    safetyDelta: 4,
    retentionDelta: 12,
    fatigueDelta: -5,
    skillDelta: 2,
    riskSummary: 'Recurring welfare and culture expenditure',
    description: 'Invest heavily in engagement, fair scheduling, benefits, and loyalty.',
  },
  {
    id: 'safety_first',
    label: 'Safety-First',
    productivityDelta: 0.01,
    payrollCostDelta: 0.04,
    moraleDelta: 6,
    safetyDelta: 16,
    retentionDelta: 6,
    fatigueDelta: -6,
    skillDelta: 3,
    riskSummary: 'Facility upgrades and continuous HSE audit costs',
    description: 'Prevent workplace incidents and absenteeism through strict safety controls.',
  },
  {
    id: 'global_talent',
    label: 'Global Talent',
    productivityDelta: 0.1,
    payrollCostDelta: 0.11,
    moraleDelta: 3,
    safetyDelta: 2,
    retentionDelta: 2,
    fatigueDelta: 2,
    skillDelta: 14,
    riskSummary: 'Licensing, relocation, and multi-jurisdiction complexity',
    description: 'Deploy international specialists across research hubs and flagship operations.',
  },
  {
    id: 'high_performance',
    label: 'High-Performance Org',
    productivityDelta: 0.14,
    payrollCostDelta: 0.1,
    moraleDelta: 2,
    safetyDelta: 0,
    retentionDelta: 3,
    fatigueDelta: 8,
    skillDelta: 10,
    riskSummary: 'Management intensity and elevated burnout if unbuffered',
    description: 'Combine top competency standards, KPI-linked incentives, and aggressive output targets.',
  },
];

export interface TrainingProgramDef {
  id: WorkforceTrainingProgramId;
  label: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  competencies: {
    technical: number;
    leadership: number;
    problemSolving: number;
    adaptability: number;
    operationalEfficiency: number;
  };
  description: string;
}

export const WORKFORCE_TRAINING_PROGRAMS: readonly TrainingProgramDef[] = [
  {
    id: 'corporate_academy',
    label: 'Internal Corporate Academy',
    baseCost: 15_000,
    costGrowth: 2.1,
    maxLevel: 5,
    competencies: { technical: 3, leadership: 3, problemSolving: 4, adaptability: 4, operationalEfficiency: 4 },
    description: 'Enterprise-wide onboarding, SOP mastery, and foundational management tracks.',
  },
  {
    id: 'technical_center',
    label: 'Technical Training Center',
    baseCost: 22_000,
    costGrowth: 2.2,
    maxLevel: 5,
    competencies: { technical: 8, leadership: 1, problemSolving: 5, adaptability: 3, operationalEfficiency: 6 },
    description: 'Hands-on machinery, engineering, quality control, and diagnostics labs.',
  },
  {
    id: 'leadership_dev',
    label: 'Leadership Development Program',
    baseCost: 30_000,
    costGrowth: 2.25,
    maxLevel: 5,
    competencies: { technical: 1, leadership: 9, problemSolving: 6, adaptability: 5, operationalEfficiency: 3 },
    description: 'Prepare supervisors, branch managers, and regional leads for larger spans of control.',
  },
  {
    id: 'research_fellowship',
    label: 'Research Fellowship',
    baseCost: 55_000,
    costGrowth: 2.4,
    maxLevel: 5,
    competencies: { technical: 7, leadership: 2, problemSolving: 9, adaptability: 8, operationalEfficiency: 2 },
    description: 'Applied R&D fellowships linking specialists to innovation and automation programs.',
  },
  {
    id: 'certification_program',
    label: 'Professional Certification',
    baseCost: 18_000,
    costGrowth: 2.0,
    maxLevel: 5,
    competencies: { technical: 6, leadership: 2, problemSolving: 4, adaptability: 3, operationalEfficiency: 5 },
    description: 'Accredited HSE, finance, clinical, aviation, and technical licenses.',
  },
  {
    id: 'executive_dev',
    label: 'Executive Development Program',
    baseCost: 85_000,
    costGrowth: 2.5,
    maxLevel: 5,
    competencies: { technical: 2, leadership: 10, problemSolving: 7, adaptability: 6, operationalEfficiency: 5 },
    description: 'Strategic governance and cross-sector transformation for senior leaders.',
  },
];

export const WORKFORCE_BENEFITS_TIERS: Readonly<Record<WorkforceBenefitsTier, {
  label: string;
  payrollDelta: number;
  moraleDelta: number;
  retentionDelta: number;
  description: string;
}>> = {
  statutory_only: {
    label: 'Statutory Only',
    payrollDelta: 0,
    moraleDelta: -4,
    retentionDelta: -6,
    description: 'Mandatory BPJS and legal minimums only.',
  },
  standard: {
    label: 'Standard Package',
    payrollDelta: 0.04,
    moraleDelta: 4,
    retentionDelta: 4,
    description: 'Meal/transport stipends, supplementary clinic access, and annual health checks.',
  },
  competitive: {
    label: 'Competitive Benefits',
    payrollDelta: 0.09,
    moraleDelta: 9,
    retentionDelta: 10,
    description: 'Private family healthcare, wellness stipends, education grants, and flexible perks.',
  },
  executive: {
    label: 'Executive / Global',
    payrollDelta: 0.16,
    moraleDelta: 13,
    retentionDelta: 15,
    description: 'Comprehensive global coverage, housing/relocation allowances, and equity-linked perks.',
  },
};

export const WORKFORCE_JOB_GRADES: ReadonlyArray<{
  grade: number;
  code: string;
  title: string;
  bandMin: number;
  bandMid: number;
  bandMax: number;
}> = [
  { grade: 1, code: 'G1', title: 'Operator / Entry', bandMin: 0.85, bandMid: 1.0, bandMax: 1.15 },
  { grade: 2, code: 'G2', title: 'Associate / Technician', bandMin: 0.95, bandMid: 1.15, bandMax: 1.35 },
  { grade: 3, code: 'G3', title: 'Specialist / Senior Staff', bandMin: 1.15, bandMid: 1.4, bandMax: 1.65 },
  { grade: 4, code: 'G4', title: 'Supervisor / Team Lead', bandMin: 1.35, bandMid: 1.65, bandMax: 1.95 },
  { grade: 5, code: 'G5', title: 'Operations / Dept Manager', bandMin: 1.7, bandMid: 2.1, bandMax: 2.5 },
  { grade: 6, code: 'G6', title: 'Regional / Senior Manager', bandMin: 2.1, bandMid: 2.6, bandMax: 3.1 },
  { grade: 7, code: 'G7', title: 'Director / Principal', bandMin: 2.6, bandMid: 3.25, bandMax: 4.0 },
];

export interface WorkforceMaturityTierDef {
  tier: number;
  name: string;
  description: string;
  features: string;
}

export const WORKFORCE_MATURITY_TIERS: readonly WorkforceMaturityTierDef[] = [
  { tier: 1, name: 'FOUNDATION', description: 'Recruitment, employee roster, basic attendance & statutory rights.', features: 'Core HR & compliance' },
  { tier: 2, name: 'PROFESSIONAL', description: 'Multi-shift scheduling, structured payroll & full leave workflows.', features: 'Schedules, Payroll & Leave' },
  { tier: 3, name: 'CORPORATE', description: 'Performance reviews, training academies & compensation bands.', features: 'Performance & Development' },
  { tier: 4, name: 'INSTITUTIONAL', description: 'Union relations, executive succession & rigorous audit controls.', features: 'Relations & Audits' },
  { tier: 5, name: 'GLOBAL', description: 'Multinational talent acquisition & cross-border hubs.', features: 'Global Talent Network' },
  { tier: 6, name: 'AUTONOMOUS', description: 'Predictive analytics, scenario modeling & AI-assisted workflows.', features: 'Predictive HR Intelligence' },
  { tier: 7, name: 'TRANSCENDENT', description: 'Hyper-scale automation and enterprise human-machine orchestration.', features: 'Post-scale Workforce' },
];

export interface WorkforceRivalProfile {
  id: 'cost_leadership' | 'talent_magnet' | 'innovation_employer';
  name: string;
  archetype: string;
  wageAggression: number;
  poachPressure: number;
  trainingFocus: number;
  automationFocus: number;
  tactic: string;
}

export const WORKFORCE_RIVAL_ARCHETYPES: readonly WorkforceRivalProfile[] = [
  {
    id: 'cost_leadership',
    name: 'Apex Cost Holdings',
    archetype: 'Cost Leadership Rival',
    wageAggression: 0.92,
    poachPressure: 0.25,
    trainingFocus: 0.45,
    automationFocus: 0.88,
    tactic: 'Aggressive payroll efficiency and rapid automation of routine roles.',
  },
  {
    id: 'talent_magnet',
    name: 'Aurelia Talent Group',
    archetype: 'Talent Magnet Rival',
    wageAggression: 1.22,
    poachPressure: 0.72,
    trainingFocus: 0.7,
    automationFocus: 0.45,
    tactic: 'Top-market compensation packages and active poaching of skilled managers.',
  },
  {
    id: 'innovation_employer',
    name: 'Helix Frontier Labs',
    archetype: 'Innovation Employer Rival',
    wageAggression: 1.15,
    poachPressure: 0.6,
    trainingFocus: 0.92,
    automationFocus: 0.82,
    tactic: 'R&D fellowships, elite certifications, and specialist talent pipelines.',
  },
];

export function createInitialWorkforceEnterpriseState(): WorkforceEnterpriseState {
  return {
    recruitmentStrategy: 'selective',
    candidates: [],
    transfers: [],
    activeStrategies: [],
    benefitsTier: 'standard',
    bonusPoolPct: 0,
    salaryBandMults: {},
    roleGrades: {},
    trainingPrograms: [],
    performanceReviews: [],
    promotions: [],
    incidents: [],
    grievances: [],
    union: {
      represented: false,
      collectiveBargainingActive: false,
      lastNegotiationDay: 0,
      agreementSatisfactionPct: 74,
      activeDispute: false,
    },
    lastIncidentDay: 0,
    companyPolicyNotes: {
      multiJurisdictionMode: 'ID_PRIMARY',
      collectiveHolidayExcludesAnnual: true,
      strictProtectedLeaveGuard: true,
      overtimeApprovalRequired: true,
    },
    auditLog: [],
    nextCandidateSequence: 1,
    nextTransferSequence: 1,
    nextTrainingSequence: 1,
    nextReviewSequence: 1,
    nextPromotionSequence: 1,
    nextIncidentSequence: 1,
    nextGrievanceSequence: 1,
    nextAuditSequence: 1,
  };
}

function finiteNum(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function finiteInt(value: unknown, fallback: number, min: number, max: number): number {
  return Math.floor(finiteNum(value, fallback, min, max));
}

export function normalizeWorkforceEnterpriseState(raw: unknown): WorkforceEnterpriseState {
  const defaults = createInitialWorkforceEnterpriseState();
  if (typeof raw !== 'object' || raw === null) return defaults;
  const v = raw as Record<string, unknown>;

  const validRecruitment = new Set<WorkforceRecruitmentStrategy>(Object.keys(WORKFORCE_RECRUITMENT_STRATEGIES) as WorkforceRecruitmentStrategy[]);
  const validStrategies = new Set<WorkforceStrategyId>(WORKFORCE_STRATEGIES.map((s) => s.id));
  const validBenefits = new Set<WorkforceBenefitsTier>(Object.keys(WORKFORCE_BENEFITS_TIERS) as WorkforceBenefitsTier[]);
  const validPrograms = new Set<WorkforceTrainingProgramId>(WORKFORCE_TRAINING_PROGRAMS.map((p) => p.id));
  const validStages = new Set<WorkforceCandidate['stage']>(['sourced', 'assessed', 'interviewed', 'offered', 'hired', 'rejected', 'poached']);

  const candidates: WorkforceCandidate[] = Array.isArray(v.candidates)
    ? v.candidates.filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null)
      .slice(-200).flatMap((c) => {
        if (typeof c.id !== 'string' || typeof c.fullName !== 'string' || typeof c.businessId !== 'string' || typeof c.roleId !== 'string') return [];
        const rawAttr = (c.attributes ?? {}) as Record<string, unknown>;
        return [{
          id: c.id.slice(0, 80),
          ...(typeof c.sourcePurchaseId === 'string' && c.sourcePurchaseId.length <= 160
            ? { sourcePurchaseId: c.sourcePurchaseId }
            : {}),
          tierId: isTalentTierId(c.tierId) ? c.tierId : getTalentTierForKey(c.id),
          fullName: c.fullName.slice(0, 80),
          businessId: c.businessId.slice(0, 80),
          roleId: c.roleId.slice(0, 80),
          strategy: validRecruitment.has(c.strategy as WorkforceRecruitmentStrategy) ? (c.strategy as WorkforceRecruitmentStrategy) : 'selective',
          stage: validStages.has(c.stage as WorkforceCandidate['stage']) ? (c.stage as WorkforceCandidate['stage']) : 'sourced',
          attributes: {
            education: finiteInt(rawAttr.education, 60, 0, 100),
            technicalSkills: finiteInt(rawAttr.technicalSkills, 60, 0, 100),
            experience: finiteInt(rawAttr.experience, 50, 0, 100),
            leadership: finiteInt(rawAttr.leadership, 50, 0, 100),
            adaptability: finiteInt(rawAttr.adaptability, 60, 0, 100),
            productivity: finiteInt(rawAttr.productivity, 60, 0, 100),
            loyalty: finiteInt(rawAttr.loyalty, 65, 0, 100),
            salaryExpectation: finiteNum(rawAttr.salaryExpectation, 1, 0.7, 2.5),
            ambition: finiteInt(rawAttr.ambition, 60, 0, 100),
          },
          ...(typeof c.assessmentScore === 'number' && Number.isFinite(c.assessmentScore) ? { assessmentScore: finiteInt(c.assessmentScore, 0, 0, 100) } : {}),
          ...(typeof c.interviewScore === 'number' && Number.isFinite(c.interviewScore) ? { interviewScore: finiteInt(c.interviewScore, 0, 0, 100) } : {}),
          ...(typeof c.offeredSalaryMult === 'number' && Number.isFinite(c.offeredSalaryMult) ? { offeredSalaryMult: finiteNum(c.offeredSalaryMult, 1, 0.7, 3) } : {}),
          estimatedHireCost: finiteNum(c.estimatedHireCost, 500, 0, 1e12),
          rivalPoachRisk: finiteNum(c.rivalPoachRisk, 0.2, 0, 1),
          createdDay: finiteInt(c.createdDay, 0, 0, 8_000_000_000),
        }];
      })
    : [];

  const transfers = Array.isArray(v.transfers)
    ? v.transfers.filter((t): t is Record<string, unknown> => typeof t === 'object' && t !== null)
      .slice(-500).flatMap((t) => {
        if (typeof t.id !== 'string' || typeof t.fromBusinessId !== 'string' || typeof t.toBusinessId !== 'string' || typeof t.roleId !== 'string') return [];
        const employeeCount = deserializeBN(t.employeeCount, ZERO);
        if (!gt(employeeCount, ZERO)) return [];
        return [{
          id: t.id.slice(0, 80),
          fromBusinessId: t.fromBusinessId.slice(0, 80),
          toBusinessId: t.toBusinessId.slice(0, 80),
          roleId: t.roleId.slice(0, 80),
          employeeCount,
          day: finiteInt(t.day, 0, 0, 8_000_000_000),
          reason: typeof t.reason === 'string' ? t.reason.slice(0, 160) : 'Operational rebalancing',
          createdAt: finiteInt(t.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  const trainingPrograms = Array.isArray(v.trainingPrograms)
    ? v.trainingPrograms.filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
      .slice(-200).flatMap((p) => {
        if (typeof p.id !== 'string' || !validPrograms.has(p.programId as WorkforceTrainingProgramId) || typeof p.businessId !== 'string') return [];
        return [{
          id: p.id.slice(0, 80),
          programId: p.programId as WorkforceTrainingProgramId,
          businessId: p.businessId.slice(0, 80),
          ...(typeof p.roleId === 'string' ? { roleId: p.roleId.slice(0, 80) } : {}),
          ...(typeof p.sourcePurchaseId === 'string' && p.sourcePurchaseId.length <= 160
            ? { sourcePurchaseId: p.sourcePurchaseId }
            : {}),
          level: finiteInt(p.level, 1, 1, 5),
          completedDay: finiteInt(p.completedDay, 0, 0, 8_000_000_000),
          cost: deserializeBN(p.cost, ZERO),
        }];
      })
    : [];

  const activeStrategies = Array.isArray(v.activeStrategies)
    ? Array.from(new Set(v.activeStrategies.filter((s): s is WorkforceStrategyId => validStrategies.has(s as WorkforceStrategyId))))
    : [];

  const salaryBandMults: Record<string, number> = {};
  if (typeof v.salaryBandMults === 'object' && v.salaryBandMults !== null) {
    for (const [k, val] of Object.entries(v.salaryBandMults as Record<string, unknown>)) {
      if (k && k.length <= 80) salaryBandMults[k] = finiteNum(val, 1, 0.85, 2.5);
    }
  }
  const roleGrades: Record<string, number> = {};
  if (typeof v.roleGrades === 'object' && v.roleGrades !== null) {
    for (const [k, val] of Object.entries(v.roleGrades as Record<string, unknown>)) {
      if (k && k.length <= 80) roleGrades[k] = finiteInt(val, 1, 1, 7);
    }
  }

  const rawUnion = (v.union ?? {}) as Record<string, unknown>;
  const rawPolicies = (v.companyPolicyNotes ?? {}) as Record<string, unknown>;

  const performanceReviews = Array.isArray(v.performanceReviews)
    ? v.performanceReviews.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null)
      .slice(-300).flatMap((r) => {
        if (typeof r.id !== 'string' || typeof r.businessId !== 'string' || typeof r.roleId !== 'string') return [];
        const rating: 'needs_improvement' | 'meets' | 'exceeds' | 'outstanding' =
          r.rating === 'needs_improvement' || r.rating === 'meets' || r.rating === 'exceeds' || r.rating === 'outstanding'
            ? r.rating
            : 'meets';
        return [{
          id: r.id.slice(0, 80),
          businessId: r.businessId.slice(0, 80),
          roleId: r.roleId.slice(0, 80),
          day: finiteInt(r.day, 0, 0, 8_000_000_000),
          kpiScore: finiteInt(r.kpiScore, 70, 0, 100),
          rating,
          promotionEligible: r.promotionEligible === true,
          notes: typeof r.notes === 'string' ? r.notes.slice(0, 180) : '',
        }];
      })
    : [];

  const promotions = Array.isArray(v.promotions)
    ? v.promotions.filter((p): p is Record<string, unknown> => typeof p === 'object' && p !== null)
      .slice(-300).flatMap((p) => {
        if (typeof p.id !== 'string' || typeof p.businessId !== 'string' || typeof p.fromRoleId !== 'string' || typeof p.toRoleId !== 'string') return [];
        return [{
          id: p.id.slice(0, 80),
          businessId: p.businessId.slice(0, 80),
          fromRoleId: p.fromRoleId.slice(0, 80),
          toRoleId: p.toRoleId.slice(0, 80),
          gradeLevel: finiteInt(p.gradeLevel, 2, 1, 7),
          day: finiteInt(p.day, 0, 0, 8_000_000_000),
          salaryBandMult: finiteNum(p.salaryBandMult, 1.15, 0.85, 2.5),
        }];
      })
    : [];

  const incidents: WorkforceIncidentRecord[] = Array.isArray(v.incidents)
    ? v.incidents.filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null)
      .slice(-300).flatMap((i) => {
        if (typeof i.id !== 'string' || typeof i.businessId !== 'string' || typeof i.title !== 'string') return [];
        return [{
          id: i.id.slice(0, 80),
          businessId: i.businessId.slice(0, 80),
          severity: i.severity === 'moderate' || i.severity === 'critical' ? i.severity : 'minor',
          title: i.title.slice(0, 160),
          day: finiteInt(i.day, 0, 0, 8_000_000_000),
          status: i.status === 'investigating' || i.status === 'resolved' ? i.status : 'open',
          ...(typeof i.resolution === 'string' ? { resolution: i.resolution.slice(0, 180) } : {}),
        }];
      })
    : [];

  const grievances: WorkforceGrievanceRecord[] = Array.isArray(v.grievances)
    ? v.grievances.filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null)
      .slice(-300).flatMap((g) => {
        if (typeof g.id !== 'string' || typeof g.businessId !== 'string' || typeof g.summary !== 'string') return [];
        const category = g.category === 'wage' || g.category === 'overtime' || g.category === 'leave' ||
          g.category === 'safety' || g.category === 'promotion' || g.category === 'conduct'
          ? g.category
          : 'conduct';
        return [{
          id: g.id.slice(0, 80),
          businessId: g.businessId.slice(0, 80),
          category,
          summary: g.summary.slice(0, 180),
          day: finiteInt(g.day, 0, 0, 8_000_000_000),
          status: g.status === 'mediating' || g.status === 'resolved' ? g.status : 'open',
          ...(typeof g.resolution === 'string' ? { resolution: g.resolution.slice(0, 180) } : {}),
        }];
      })
    : [];

  const auditLog: WorkforceAuditEntry[] = Array.isArray(v.auditLog)
    ? v.auditLog.filter((a): a is Record<string, unknown> => typeof a === 'object' && a !== null)
      .slice(-500).flatMap((a) => {
        if (typeof a.id !== 'string' || typeof a.summary !== 'string') return [];
        const validCats = new Set<WorkforceAuditEntry['category']>([
          'policy', 'recruitment', 'leave', 'transfer', 'compensation',
          'development', 'wellbeing', 'relations', 'strategy', 'compliance',
        ]);
        return [{
          id: a.id.slice(0, 80),
          day: finiteInt(a.day, 0, 0, 8_000_000_000),
          category: validCats.has(a.category as WorkforceAuditEntry['category']) ? (a.category as WorkforceAuditEntry['category']) : 'policy',
          summary: a.summary.slice(0, 220),
          ...(typeof a.businessId === 'string' ? { businessId: a.businessId.slice(0, 80) } : {}),
          timestamp: finiteInt(a.timestamp, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  return {
    recruitmentStrategy: validRecruitment.has(v.recruitmentStrategy as WorkforceRecruitmentStrategy)
      ? (v.recruitmentStrategy as WorkforceRecruitmentStrategy)
      : 'selective',
    candidates,
    transfers,
    activeStrategies,
    benefitsTier: validBenefits.has(v.benefitsTier as WorkforceBenefitsTier)
      ? (v.benefitsTier as WorkforceBenefitsTier)
      : 'standard',
    bonusPoolPct: finiteNum(v.bonusPoolPct, 0, 0, 25),
    salaryBandMults,
    roleGrades,
    trainingPrograms,
    performanceReviews,
    promotions,
    incidents,
    grievances,
    union: {
      represented: rawUnion.represented === true,
      collectiveBargainingActive: rawUnion.collectiveBargainingActive === true,
      lastNegotiationDay: finiteInt(rawUnion.lastNegotiationDay, 0, 0, 8_000_000_000),
      agreementSatisfactionPct: finiteNum(rawUnion.agreementSatisfactionPct, 74, 0, 100),
      activeDispute: rawUnion.activeDispute === true,
      ...(typeof rawUnion.disputeTopic === 'string' ? { disputeTopic: rawUnion.disputeTopic.slice(0, 160) } : {}),
    },
    lastIncidentDay: finiteInt(v.lastIncidentDay, 0, 0, 8_000_000_000),
    companyPolicyNotes: {
      multiJurisdictionMode: rawPolicies.multiJurisdictionMode === 'GLOBAL_BASELINE' ? 'GLOBAL_BASELINE' : 'ID_PRIMARY',
      collectiveHolidayExcludesAnnual: rawPolicies.collectiveHolidayExcludesAnnual !== false,
      strictProtectedLeaveGuard: rawPolicies.strictProtectedLeaveGuard !== false,
      overtimeApprovalRequired: rawPolicies.overtimeApprovalRequired !== false,
    },
    auditLog,
    nextCandidateSequence: finiteInt(v.nextCandidateSequence, candidates.length + 1, 1, 1_000_000_000),
    nextTransferSequence: finiteInt(v.nextTransferSequence, transfers.length + 1, 1, 1_000_000_000),
    nextTrainingSequence: finiteInt(v.nextTrainingSequence, trainingPrograms.length + 1, 1, 1_000_000_000),
    nextReviewSequence: finiteInt(v.nextReviewSequence, performanceReviews.length + 1, 1, 1_000_000_000),
    nextPromotionSequence: finiteInt(v.nextPromotionSequence, promotions.length + 1, 1, 1_000_000_000),
    nextIncidentSequence: finiteInt(v.nextIncidentSequence, incidents.length + 1, 1, 1_000_000_000),
    nextGrievanceSequence: finiteInt(v.nextGrievanceSequence, grievances.length + 1, 1, 1_000_000_000),
    nextAuditSequence: finiteInt(v.nextAuditSequence, auditLog.length + 1, 1, 1_000_000_000),
  };
}

export function serializeWorkforceEnterpriseState(
  raw: WorkforceEnterpriseState | undefined
): SerializedWorkforceEnterpriseState {
  const ent = normalizeWorkforceEnterpriseState(raw);
  return {
    ...ent,
    transfers: ent.transfers.map((t) => ({ ...t, employeeCount: serializeBN(t.employeeCount) })),
    trainingPrograms: ent.trainingPrograms.map((p) => ({ ...p, cost: serializeBN(p.cost) })),
  };
}

export function getEnterprise(state: Pick<GameState, 'workforceManagement'>): WorkforceEnterpriseState {
  return normalizeWorkforceEnterpriseState(state.workforceManagement?.enterprise);
}

function appendAudit(
  ent: WorkforceEnterpriseState,
  state: GameState,
  category: WorkforceAuditEntry['category'],
  summary: string,
  businessId?: string
): WorkforceEnterpriseState {
  const seq = ent.nextAuditSequence;
  const entry: WorkforceAuditEntry = {
    id: `wf-audit-${seq}`,
    day: getCurrentWorkforceDay(state),
    category,
    summary: summary.slice(0, 220),
    ...(businessId ? { businessId } : {}),
    timestamp: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
  };
  return {
    ...ent,
    auditLog: [...ent.auditLog, entry].slice(-500),
    nextAuditSequence: seq + 1,
  };
}

function withEnterprise(state: GameState, enterprise: WorkforceEnterpriseState): GameState {
  const mgmt = state.workforceManagement ?? createInitialWorkforceManagementState();
  return {
    ...state,
    workforceManagement: { ...mgmt, enterprise },
  };
}

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

export interface WorkforceCompetencyProfile {
  technical: number;
  leadership: number;
  problemSolving: number;
  adaptability: number;
  operationalEfficiency: number;
  compositeSkill: number;
}

export function computeWorkforceCompetencies(state: Pick<GameState, 'workforceManagement'>): WorkforceCompetencyProfile {
  const ent = getEnterprise(state);
  let technical = 62;
  let leadership = 58;
  let problemSolving = 60;
  let adaptability = 62;
  let operationalEfficiency = 64;

  for (const record of ent.trainingPrograms) {
    const def = WORKFORCE_TRAINING_PROGRAMS.find((p) => p.id === record.programId);
    if (!def) continue;
    technical += def.competencies.technical * 0.7;
    leadership += def.competencies.leadership * 0.7;
    problemSolving += def.competencies.problemSolving * 0.7;
    adaptability += def.competencies.adaptability * 0.7;
    operationalEfficiency += def.competencies.operationalEfficiency * 0.7;
  }

  for (const sid of ent.activeStrategies) {
    const def = WORKFORCE_STRATEGIES.find((s) => s.id === sid);
    if (!def) continue;
    technical += def.skillDelta * 0.45;
    leadership += def.skillDelta * 0.35;
    problemSolving += def.skillDelta * 0.4;
    adaptability += def.skillDelta * 0.35;
    operationalEfficiency += def.skillDelta * 0.4;
  }

  technical = Math.round(clamp(technical, 30, 100));
  leadership = Math.round(clamp(leadership, 30, 100));
  problemSolving = Math.round(clamp(problemSolving, 30, 100));
  adaptability = Math.round(clamp(adaptability, 30, 100));
  operationalEfficiency = Math.round(clamp(operationalEfficiency, 30, 100));
  const compositeSkill = Math.round((technical + leadership + problemSolving + adaptability + operationalEfficiency) / 5);

  return { technical, leadership, problemSolving, adaptability, operationalEfficiency, compositeSkill };
}

export interface WorkforceWellbeingMetrics {
  morale: number;
  satisfaction: number;
  trustInManagement: number;
  fatigue: number;
  safety: number;
  engagement: number;
  retentionPct: number;
  turnoverPct: number;
  employerBrand: number;
}

export function computeWorkforceWellbeingMetrics(
  state: Pick<GameState, 'workforceManagement' | 'workforce' | 'worldTime' | 'management' | 'businesses'>,
  economy?: Pick<EconomicSummary, 'workforce'>
): WorkforceWellbeingMetrics {
  const ent = getEnterprise(state);
  const benefits = WORKFORCE_BENEFITS_TIERS[ent.benefitsTier];
  const openIncidents = ent.incidents.filter((i) => i.status !== 'resolved');
  const openGrievances = ent.grievances.filter((g) => g.status !== 'resolved');
  const rejectedProtectedLeaves = (state.workforceManagement?.leaveRequests ?? []).filter(
    (req) => req.status === 'rejected' && isProtectedStatutoryLeave(req.type)
  ).length;
  const recentOvertimeCount = (state.workforceManagement?.legalCompliance?.overtimeEntries ?? [])
    .filter((o) => getCurrentWorkforceDay(state) - o.day <= 7).length;

  let morale = 70 + benefits.moraleDelta + Math.min(8, ent.bonusPoolPct * 0.8);
  let safety = 80;
  let fatigue = 22 + Math.min(28, recentOvertimeCount * 3);
  let retention = 76 + benefits.retentionDelta + Math.min(8, ent.bonusPoolPct * 0.7);
  let trust = 74;

  // Existing management staffing tier nudges wellbeing honestly.
  if (state.management.staffingLevel === 'accelerated') {
    fatigue += 12;
    morale -= 4;
  } else if (state.management.staffingLevel === 'lean') {
    fatigue += 8;
    morale -= 3;
  }

  for (const sid of ent.activeStrategies) {
    const def = WORKFORCE_STRATEGIES.find((s) => s.id === sid);
    if (!def) continue;
    morale += def.moraleDelta;
    safety += def.safetyDelta;
    fatigue += def.fatigueDelta;
    retention += def.retentionDelta;
  }

  const coveragePct = economy?.workforce?.coveragePct ?? 100;
  if (coveragePct < 80) {
    const shortfallPenalty = (80 - coveragePct) * 0.28;
    fatigue += shortfallPenalty * 0.8;
    morale -= shortfallPenalty * 0.7;
    retention -= shortfallPenalty * 0.5;
  }

  morale -= openGrievances.length * 4 + rejectedProtectedLeaves * 6 + (ent.union.activeDispute ? 12 : 0);
  trust -= openGrievances.length * 5 + rejectedProtectedLeaves * 9 + (ent.union.activeDispute ? 14 : 0);
  safety -= openIncidents.reduce((sum, inc) => sum + (inc.severity === 'critical' ? 16 : inc.severity === 'moderate' ? 8 : 3), 0);
  retention -= openGrievances.length * 3 + (ent.union.activeDispute ? 10 : 0) + (fatigue > 60 ? (fatigue - 60) * 0.4 : 0);

  if (ent.union.collectiveBargainingActive && !ent.union.activeDispute) {
    trust += 6;
    morale += 4;
    retention += 4;
  }

  morale += Math.min(6, ent.promotions.length * 1.5);
  trust += Math.min(5, ent.performanceReviews.length * 0.8);

  const boundedMorale = Math.round(clamp(morale, 15, 100));
  const boundedSafety = Math.round(clamp(safety, 15, 100));
  const boundedFatigue = Math.round(clamp(fatigue, 5, 98));
  const boundedTrust = Math.round(clamp(trust, 10, 100));
  const boundedSatisfaction = Math.round(clamp((boundedMorale * 0.55) + (boundedTrust * 0.25) + ((100 - boundedFatigue) * 0.2), 15, 100));
  const boundedEngagement = Math.round(clamp((boundedMorale * 0.45) + (boundedSatisfaction * 0.35) + (Math.min(100, 50 + ent.trainingPrograms.length * 6) * 0.2), 15, 100));
  const boundedRetention = Math.round(clamp(retention, 25, 99.5) * 10) / 10;
  const turnoverPct = Math.round(clamp(100 - boundedRetention, 0.5, 75) * 10) / 10;
  const employerBrand = Math.round(clamp((boundedRetention * 0.4) + (boundedMorale * 0.3) + (boundedSafety * 0.2) + (boundedTrust * 0.1), 15, 100));

  return {
    morale: boundedMorale,
    satisfaction: boundedSatisfaction,
    trustInManagement: boundedTrust,
    fatigue: boundedFatigue,
    safety: boundedSafety,
    engagement: boundedEngagement,
    retentionPct: boundedRetention,
    turnoverPct,
    employerBrand,
  };
}

export interface WorkforceStrategyEffects {
  productivityMult: number;
  payrollCostMult: number;
  disputePenaltyMult: number;
}

/** Bounded read-only economic modifier consumed by economy.ts. Neutral (=1.0) when unused. */
export function calculateWorkforceStrategyEffects(
  state: Pick<GameState, 'workforceManagement' | 'workforce' | 'worldTime' | 'management' | 'businesses'>
): WorkforceStrategyEffects {
  const ent = getEnterprise(state);
  const hasSalaryCustomization = Object.values(ent.salaryBandMults).some((mult) => Math.abs(mult - 1) > 1e-6);
  const hasRolePromotion = Object.values(ent.roleGrades).some((grade) => grade > 1);
  const hasAnyActivePolicy =
    ent.activeStrategies.length > 0 ||
    ent.trainingPrograms.length > 0 ||
    ent.benefitsTier !== 'standard' ||
    ent.bonusPoolPct > 0 ||
    ent.union.activeDispute ||
    ent.incidents.some((i) => i.status !== 'resolved') ||
    ent.grievances.some((g) => g.status !== 'resolved') ||
    hasSalaryCustomization ||
    hasRolePromotion;

  if (!hasAnyActivePolicy) {
    return { productivityMult: 1, payrollCostMult: 1, disputePenaltyMult: 1 };
  }

  let prodDelta = 0;
  let costDelta = WORKFORCE_BENEFITS_TIERS[ent.benefitsTier].payrollDelta - 0.04; // relative to default 'standard'
  costDelta += ent.bonusPoolPct / 100;

  // Incorporate role-level salary band multipliers weighted by active assigned headcount.
  if (hasSalaryCustomization) {
    let weightedAssigned = 0;
    let weightedSalaryMultSum = 0;
    for (const [businessId, roles] of Object.entries(state.workforce.assignments)) {
      if ((state.businesses[businessId]?.owned ?? 0) <= 0) continue;
      for (const [roleId, count] of Object.entries(roles)) {
        const assigned = toNumberClamped(count);
        if (assigned <= 0) continue;
        weightedAssigned += assigned;
        weightedSalaryMultSum += assigned * (ent.salaryBandMults[roleId] ?? 1);
      }
    }
    if (weightedAssigned > 0) {
      costDelta += (weightedSalaryMultSum / weightedAssigned) - 1;
    } else {
      const bandValues = Object.values(ent.salaryBandMults);
      const avgBand = bandValues.reduce((s, m) => s + m, 0) / Math.max(1, bandValues.length);
      costDelta += avgBand - 1;
    }
  }

  for (const sid of ent.activeStrategies) {
    const def = WORKFORCE_STRATEGIES.find((s) => s.id === sid);
    if (!def) continue;
    prodDelta += def.productivityDelta;
    costDelta += def.payrollCostDelta;
  }

  // Training yields diminishing returns up to +18%, scaled by completed levels.
  const trainingBonus = Math.min(
    0.18,
    ent.trainingPrograms.reduce((sum, rec) => sum + 0.02 + Math.max(0, rec.level - 1) * 0.005, 0)
  );
  prodDelta += trainingBonus;

  // Wellbeing & safety feedback from active policies (neutral baseline at 70 morale / 80 safety).
  const wellbeing = computeWorkforceWellbeingMetrics(state);
  const wellbeingProdDelta = clamp(
    (wellbeing.morale - 70) * 0.0012 + (wellbeing.safety - 80) * 0.001 - Math.max(0, wellbeing.fatigue - 60) * 0.002,
    -0.08,
    0.10
  );
  prodDelta += wellbeingProdDelta;

  const disputePenaltyMult = ent.union.activeDispute ? 0.85 : 1;
  const openCriticalIncidents = ent.incidents.filter((i) => i.status !== 'resolved' && i.severity === 'critical').length;
  const incidentPenalty = Math.max(0.75, 1 - openCriticalIncidents * 0.08);

  return {
    productivityMult: clamp((1 + prodDelta) * disputePenaltyMult * incidentPenalty, 0.65, 1.85),
    payrollCostMult: clamp(1 + costDelta, 0.85, 1.95),
    disputePenaltyMult,
  };
}

export interface WorkforceIntelligenceSnapshot {
  totalAssigned: number;
  effectiveWorkforce: number;
  requiredWorkforce: number;
  onLeaveCount: number;
  absentCount: number;
  unfilledCount: number;
  coveragePct: number;
  competencies: WorkforceCompetencyProfile;
  wellbeing: WorkforceWellbeingMetrics;
  productivityIndex: number; // 100 = baseline
  productivityFormula: {
    skillFactor: number;
    moraleFactor: number;
    scheduleFactor: number;
    safetyFactor: number;
    roleFitFactor: number;
  };
  laborUnitCostDisplay: string;
  leaveLiabilityEstimate: BigNum;
  complianceScore: number;
  maturityTier: WorkforceMaturityTierDef;
  excellenceScore: number;
  daysWithoutIncident: number;
  rivalMarketWageIndex: number;
  poachingRiskPct: number;
  alerts: Array<{ severity: 'critical' | 'warning' | 'info'; title: string; detail: string }>;
  recommendations: string[];
  departmentShortages: Array<{ sectorId: string; name: string; assigned: number; required: number; coveragePct: number }>;
  settledPayrollRuns: number;
}

export function computeWorkforceIntelligence(
  state: GameState,
  economy?: EconomicSummary
): WorkforceIntelligenceSnapshot {
  const ent = getEnterprise(state);
  const currentDay = getCurrentWorkforceDay(state);
  const legal = normalizeWorkforceLegalComplianceState(state.workforceManagement?.legalCompliance);
  const competencies = computeWorkforceCompetencies(state);
  const wellbeing = computeWorkforceWellbeingMetrics(state, economy);

  let totalAssigned = 0;
  let requiredWorkforce = 0;
  let onLeaveCount = 0;
  let absentCount = 0;

  const sectorAgg: Record<string, { name: string; assigned: number; required: number }> = {};
  for (const s of SECTORS) {
    sectorAgg[s.id] = { name: s.shortName, assigned: 0, required: 0 };
  }

  for (const [bizId, bm] of Object.entries(economy?.businesses ?? {})) {
    if (bm.state.owned <= 0) continue;
    const assigned = toNumberClamped(bm.workforceAssigned);
    const required = toNumberClamped(bm.workforceRequired);
    totalAssigned += assigned;
    requiredWorkforce += required;
    const sec = sectorAgg[bm.def.sectorId];
    if (sec) {
      sec.assigned += assigned;
      sec.required += required;
    }
    for (const need of bm.workforceNeeds) {
      onLeaveCount += toNumberClamped(getWorkforceActiveLeaveCount(state, bizId, need.roleId, currentDay));
      absentCount += toNumberClamped(getWorkforceAbsentCount(state, bizId, need.roleId, currentDay));
    }
  }

  if (!economy) {
    for (const [bizId, roles] of Object.entries(state.workforce.assignments)) {
      const def = BUSINESS_MAP[bizId];
      for (const [roleId, count] of Object.entries(roles)) {
        const c = toNumberClamped(count);
        totalAssigned += c;
        if (def && sectorAgg[def.sectorId]) sectorAgg[def.sectorId].assigned += c;
        onLeaveCount += toNumberClamped(getWorkforceActiveLeaveCount(state, bizId, roleId, currentDay));
        absentCount += toNumberClamped(getWorkforceAbsentCount(state, bizId, roleId, currentDay));
      }
    }
    requiredWorkforce = Math.max(requiredWorkforce, totalAssigned);
  }

  const unfilledCount = Math.max(0, requiredWorkforce - totalAssigned);
  const effectiveWorkforce = Math.max(0, totalAssigned - onLeaveCount - absentCount);
  const coveragePct = requiredWorkforce > 0 ? Math.min(100, (effectiveWorkforce / requiredWorkforce) * 100) : 100;

  const skillFactor = clamp(0.75 + competencies.compositeSkill / 200, 0.75, 1.25);
  const moraleFactor = clamp(0.7 + wellbeing.morale / 200, 0.7, 1.2);
  const scheduleFactor = clamp(1 - Math.max(0, wellbeing.fatigue - 30) / 250, 0.75, 1.05);
  const safetyFactor = clamp(0.78 + wellbeing.safety / 350, 0.78, 1.08);
  const roleFitFactor = clamp(0.85 + Math.min(0.15, (ent.promotions.length + ent.performanceReviews.length * 0.5) * 0.02), 0.85, 1.08);
  const productivityIndex = Math.round(skillFactor * moraleFactor * scheduleFactor * safetyFactor * roleFitFactor * 1000) / 10;

  const payrollPerSec = economy ? toNumberClamped(economy.finance.totalPayrollPerSec) : 0;
  const outputPerSec = economy ? toNumberClamped(economy.finance.totalProductionVolumePerSec) : 0;
  const laborUnitCostDisplay = outputPerSec > 0
    ? `$${(payrollPerSec / outputPerSec).toFixed(2)} / unit`
    : payrollPerSec > 0
      ? `$${payrollPerSec.toFixed(2)} / s (no output)`
      : '$0.00 / unit';

  // Estimated leave liability across verified annual & long-service cohorts (reference USD basis)
  const verifiedDays = legal.employmentCohorts
    .filter((c) => c.tenureVerified && currentDay - c.startedDay >= 365)
    .reduce((sum, c) => sum + toNumberClamped(c.employeeCount) * 12, 0);
  const avgDailyWageRef = Math.max(18, payrollPerSec > 0 && totalAssigned > 0 ? (payrollPerSec * 86_400) / Math.max(1, totalAssigned) : 25);
  const leaveLiabilityEstimate = fromNumber(Math.round(verifiedDays * avgDailyWageRef * 0.5));

  // Compliance scorecard (0–100)
  const rejectedProtected = (state.workforceManagement?.leaveRequests ?? []).filter(
    (r) => r.status === 'rejected' && isProtectedStatutoryLeave(r.type)
  ).length;
  const openIncidents = ent.incidents.filter((i) => i.status !== 'resolved').length;
  const openGrievances = ent.grievances.filter((g) => g.status !== 'resolved').length;
  const unsettledPayrollRuns = (legal.monthlyPayrollRuns ?? []).filter(
    (r) => r.netPaidAt === undefined || r.pph21RemittedAt === undefined || r.bpjsRemittedAt === undefined
  ).length;
  const settledPayrollRuns = (legal.monthlyPayrollRuns ?? []).filter(
    (r) => r.netPaidAt !== undefined && r.pph21RemittedAt !== undefined && r.bpjsRemittedAt !== undefined
  ).length;

  let complianceScore = 100;
  complianceScore -= rejectedProtected * 18;
  complianceScore -= openIncidents * 7;
  complianceScore -= openGrievances * 5;
  complianceScore -= unsettledPayrollRuns * 6;
  if (ent.union.activeDispute) complianceScore -= 15;
  if (!ent.companyPolicyNotes.strictProtectedLeaveGuard) complianceScore -= 10;
  complianceScore = Math.round(clamp(complianceScore, 0, 100));

  // HR Maturity Tier (1..7)
  let tierNum = 1;
  if (totalAssigned >= 10 || Object.keys(state.workforceManagement?.schedules ?? {}).length > 0) tierNum = 2;
  if (ent.trainingPrograms.length >= 1 || ent.performanceReviews.length >= 1) tierNum = 3;
  if (ent.union.represented || settledPayrollRuns >= 1 || ent.auditLog.length >= 10) tierNum = 4;
  if (ent.activeStrategies.includes('global_talent') || totalAssigned >= 250) tierNum = 5;
  if (ent.activeStrategies.includes('automation_first') && ent.trainingPrograms.length >= 3 && complianceScore >= 85) tierNum = 6;
  if (tierNum === 6 && totalAssigned >= 1_000 && productivityIndex >= 115 && wellbeing.retentionPct >= 88) tierNum = 7;
  const maturityTier = WORKFORCE_MATURITY_TIERS[tierNum - 1];

  const daysWithoutIncident = Math.max(0, currentDay - ent.lastIncidentDay);
  const excellenceScore = Math.round(
    (Math.min(100, coveragePct) * 0.25) +
    (wellbeing.retentionPct * 0.25) +
    (complianceScore * 0.25) +
    (Math.min(100, productivityIndex) * 0.25)
  );

  // Rival talent intelligence (deterministic pressure based on market competition & player brand)
  const rivalMarketWageIndex = Math.round((1 + Math.max(0, 0.14 - (ent.benefitsTier === 'executive' ? 0.1 : ent.benefitsTier === 'competitive' ? 0.06 : 0))) * 100) / 100;
  const avgRivalPoach = WORKFORCE_RIVAL_ARCHETYPES.reduce((s, r) => s + r.poachPressure, 0) / WORKFORCE_RIVAL_ARCHETYPES.length;
  const poachingRiskPct = Math.round(clamp((avgRivalPoach * 65) - (wellbeing.employerBrand * 0.42), 4, 78));

  const alerts: WorkforceIntelligenceSnapshot['alerts'] = [];
  if (unfilledCount > 0 && coveragePct < 90) {
    alerts.push({
      severity: coveragePct < 70 ? 'critical' : 'warning',
      title: 'Staffing Shortage',
      detail: `${Math.round(unfilledCount).toLocaleString('en-US')} open positions across active operations (${coveragePct.toFixed(1)}% effective coverage).`,
    });
  }
  if (ent.union.activeDispute) {
    alerts.push({
      severity: 'critical',
      title: 'Active Industrial Dispute',
      detail: `${ent.union.disputeTopic ?? 'Labor dispute'} is reducing operational productivity by 15%.`,
    });
  }
  if (wellbeing.fatigue >= 60) {
    alerts.push({
      severity: 'warning',
      title: 'Elevated Workforce Fatigue',
      detail: `Fatigue at ${wellbeing.fatigue}/100 raises incident and turnover risk.`,
    });
  }
  if (openGrievances > 0) {
    alerts.push({
      severity: 'warning',
      title: 'Open Employee Grievances',
      detail: `${openGrievances} unresolved grievance(s) impacting trust and morale.`,
    });
  }
  if (poachingRiskPct >= 30) {
    alerts.push({
      severity: 'info',
      title: 'Rival Poaching Pressure',
      detail: `Competitors exert ~${poachingRiskPct}% poaching pressure against your current Employer Brand (${wellbeing.employerBrand}/100).`,
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      severity: 'info',
      title: 'Workforce Nominal',
      detail: 'No critical staffing, safety, or industrial-relations alerts detected.',
    });
  }

  const recommendations: string[] = [];
  if (unfilledCount > 0) recommendations.push(`Fill ${Math.round(unfilledCount)} open role(s) via Planning or Talent Acquisition to restore full output capacity.`);
  if (ent.trainingPrograms.length === 0) recommendations.push('Launch the Internal Corporate Academy to raise composite skills and unlock Corporate maturity.');
  if (wellbeing.fatigue >= 50) recommendations.push('Enable Flexible Workforce or add a shift rotation to lower fatigue and prevent workplace incidents.');
  if (poachingRiskPct >= 30) recommendations.push('Upgrade benefits or activate Talent Premium / Employee Retention to defend scarce specialists.');
  if (complianceScore < 90) recommendations.push('Resolve open grievances, incidents, and pending payroll settlements to restore compliance ≥ 90%.');
  if (recommendations.length === 0) recommendations.push('Advance to the next HR maturity tier by expanding training certifications and global talent strategy.');

  const departmentShortages = Object.entries(sectorAgg)
    .filter(([, val]) => val.required > 0 || val.assigned > 0)
    .map(([sectorId, val]) => ({
      sectorId,
      name: val.name,
      assigned: val.assigned,
      required: val.required,
      coveragePct: val.required > 0 ? Math.min(100, (val.assigned / val.required) * 100) : 100,
    }))
    .sort((a, b) => a.coveragePct - b.coveragePct);

  return {
    totalAssigned,
    effectiveWorkforce,
    requiredWorkforce,
    onLeaveCount,
    absentCount,
    unfilledCount,
    coveragePct,
    competencies,
    wellbeing,
    productivityIndex,
    productivityFormula: {
      skillFactor: Math.round(skillFactor * 100) / 100,
      moraleFactor: Math.round(moraleFactor * 100) / 100,
      scheduleFactor: Math.round(scheduleFactor * 100) / 100,
      safetyFactor: Math.round(safetyFactor * 100) / 100,
      roleFitFactor: Math.round(roleFitFactor * 100) / 100,
    },
    laborUnitCostDisplay,
    leaveLiabilityEstimate,
    complianceScore,
    maturityTier,
    excellenceScore,
    daysWithoutIncident,
    rivalMarketWageIndex,
    poachingRiskPct,
    alerts,
    recommendations,
    departmentShortages,
    settledPayrollRuns,
  };
}

export interface ScenarioSimulationInput {
  headcountDeltaPct: number; // -30..+50
  salaryMult: number; // 0.85..1.5
  shiftCount: 1 | 2 | 3;
  trainingBoost: number; // 0..25
  automationPct: number; // 0..50
}

export interface ScenarioSimulationResult {
  projectedCoveragePct: number;
  projectedOutputDeltaPct: number;
  projectedPayrollDeltaPct: number;
  projectedFatigue: number;
  projectedRetentionPct: number;
  projectedLucDeltaPct: number;
  verdict: string;
}

export function simulateWorkforceScenario(
  base: WorkforceIntelligenceSnapshot,
  input: ScenarioSimulationInput
): ScenarioSimulationResult {
  const hcFactor = clamp(1 + input.headcountDeltaPct / 100, 0.5, 2.0);
  const effectiveAfter = base.effectiveWorkforce * hcFactor;
  const effectiveRequired = Math.max(1, base.requiredWorkforce * (1 - input.automationPct / 150));
  const projectedCoveragePct = Math.round(clamp((effectiveAfter / effectiveRequired) * 100, 10, 100) * 10) / 10;

  const shiftRelief = input.shiftCount === 3 ? -14 : input.shiftCount === 2 ? -7 : 0;
  const understaffFatigue = Math.max(0, 90 - projectedCoveragePct) * 0.4;
  const projectedFatigue = Math.round(clamp(base.wellbeing.fatigue + shiftRelief + understaffFatigue - input.automationPct * 0.15, 5, 98));

  const salaryRetention = (input.salaryMult - 1) * 35;
  const projectedRetentionPct = Math.round(clamp(base.wellbeing.retentionPct + salaryRetention + input.trainingBoost * 0.25 - Math.max(0, projectedFatigue - 55) * 0.3, 25, 99.5) * 10) / 10;

  const outputRatio = (projectedCoveragePct / Math.max(1, base.coveragePct)) * (1 + input.trainingBoost * 0.006 + input.automationPct * 0.005);
  const projectedOutputDeltaPct = Math.round((outputRatio - 1) * 1000) / 10;

  const payrollRatio = hcFactor * input.salaryMult * (1 + (input.shiftCount - 1) * 0.06 + input.automationPct * 0.003);
  const projectedPayrollDeltaPct = Math.round((payrollRatio - 1) * 1000) / 10;

  const lucRatio = outputRatio > 0 ? payrollRatio / outputRatio : 1;
  const projectedLucDeltaPct = Math.round((lucRatio - 1) * 1000) / 10;

  const verdict =
    projectedOutputDeltaPct >= 8 && projectedLucDeltaPct <= 5
      ? 'High-leverage efficiency gain — strong output growth relative to labor cost.'
      : projectedPayrollDeltaPct > projectedOutputDeltaPct + 12
        ? 'Margin-dilutive scenario — payroll expands faster than output.'
        : projectedFatigue >= 65
          ? 'Burnout risk elevated — consider adding a shift or reducing load.'
          : 'Balanced trade-off suitable for steady expansion.';

  return {
    projectedCoveragePct,
    projectedOutputDeltaPct,
    projectedPayrollDeltaPct,
    projectedFatigue,
    projectedRetentionPct,
    projectedLucDeltaPct,
    verdict,
  };
}

// =============================================================================
// ENTERPRISE ACTION REDUCERS (deterministic, immutable, audit-logged)
// =============================================================================

export function setWorkforceRecruitmentStrategy(
  state: GameState,
  strategy: WorkforceRecruitmentStrategy
): WorkforceEnterpriseActionResult {
  if (!(strategy in WORKFORCE_RECRUITMENT_STRATEGIES)) {
    return { state, ok: false, message: 'Unknown recruitment strategy.' };
  }
  const ent = appendAudit(
    { ...getEnterprise(state), recruitmentStrategy: strategy },
    state,
    'recruitment',
    `Recruitment strategy switched to ${WORKFORCE_RECRUITMENT_STRATEGIES[strategy].label}.`
  );
  return { state: withEnterprise(state, ent), ok: true, message: `Recruitment strategy set to ${WORKFORCE_RECRUITMENT_STRATEGIES[strategy].label}.` };
}

const CANDIDATE_FIRST = ENGLISH_FIRST_NAMES;
const CANDIDATE_LAST = ENGLISH_LAST_NAMES;

function deterministicHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

export function sourceWorkforceCandidates(
  state: GameState,
  businessId: string,
  roleId: string,
  count = 3,
  sourcePurchaseId?: string
): WorkforceEnterpriseActionResult {
  if (!BUSINESS_MAP[businessId] || !state.businesses[businessId]?.owned || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Select an owned business and valid job role to source candidates.' };
  }
  const ent = getEnterprise(state);
  if (sourcePurchaseId) {
    const existing = ent.candidates.filter((candidate) => candidate.sourcePurchaseId === sourcePurchaseId);
    if (existing.length > 0) {
      return { state, ok: true, message: 'This Shop workforce-sourcing purchase was already fulfilled.' };
    }
  }
  const strat = WORKFORCE_RECRUITMENT_STRATEGIES[ent.recruitmentStrategy];
  const roleDef = JOB_ROLES[roleId];
  const eduBase = roleDef.education === 'advanced' ? 84 : roleDef.education === 'tertiary' ? 74 : roleDef.education === 'vocational' ? 62 : 50;
  const qty = clamp(Math.floor(count), 1, 5);
  const day = getCurrentWorkforceDay(state);

  const usedNames = new Set<string>([
    ...ent.candidates.map((candidate) => candidate.fullName.trim().toLowerCase()),
    ...TALENT_CATALOG.map((talent) => talent.fullName.trim().toLowerCase()),
    ...BPE_NPC_REGISTRY.map((npc) => npc.name.trim().toLowerCase()),
  ]);

  let seq = ent.nextCandidateSequence;
  const generated: WorkforceCandidate[] = [];
  const totalNameCombinations = CANDIDATE_FIRST.length * CANDIDATE_LAST.length;

  for (let i = 0; i < qty; i += 1) {
    const h = (offset: number) => deterministicHash(seq * 97 + day * 31 + offset * 13);
    const startFirst = Math.floor(h(1) * CANDIDATE_FIRST.length);
    const startLast = Math.floor(h(2) * CANDIDATE_LAST.length);
    let fullName = `${CANDIDATE_FIRST[startFirst]} ${CANDIDATE_LAST[startLast]}`;

    for (let attempt = 0; attempt < totalNameCombinations; attempt += 1) {
      const fIdx = (startFirst + Math.floor(attempt / CANDIDATE_LAST.length)) % CANDIDATE_FIRST.length;
      const lIdx = (startLast + attempt * 7) % CANDIDATE_LAST.length;
      const candidateName = `${CANDIDATE_FIRST[fIdx]} ${CANDIDATE_LAST[lIdx]}`;
      if (!usedNames.has(candidateName.toLowerCase())) {
        fullName = candidateName;
        break;
      }
    }
    usedNames.add(fullName.toLowerCase());

    const tierId = getTalentTierForSeed(Math.floor(h(14) * 4_294_967_295));
    const tier = getTalentTierDefinition(tierId);
    const mkAttr = (base: number, spread: number, off: number) => Math.round(clamp((base + (h(off) - 0.5) * spread + strat.qualityBonus * 0.55) * tier.potentialFactor, 25, 99));
    const estimatedHireCost = Math.round(250 * roleDef.wageWeight * strat.costMult * (1 + h(11) * 0.25) * tier.compensationFactor);
    const salaryExpectation = Math.round(clamp((0.92 + (strat.qualityBonus / 100) + h(12) * 0.28) * tier.compensationFactor, 0.85, 2.5) * 100) / 100;
    const rivalPoachRisk = Math.round(clamp(0.18 + strat.poachRiskDelta + (h(13) * 0.25), 0.05, 0.9) * 100) / 100;

    generated.push({
      id: `wf-cand-${seq}`,
      ...(sourcePurchaseId ? { sourcePurchaseId } : {}),
      tierId,
      fullName,
      businessId,
      roleId,
      strategy: ent.recruitmentStrategy,
      stage: 'sourced',
      attributes: {
        education: mkAttr(eduBase, 18, 3),
        technicalSkills: mkAttr(58 + roleDef.wageWeight * 8, 28, 4),
        experience: mkAttr(ent.recruitmentStrategy === 'graduate' ? 35 : 58, 30, 5),
        leadership: mkAttr(52 + roleDef.wageWeight * 9, 26, 6),
        adaptability: mkAttr(ent.recruitmentStrategy === 'graduate' ? 78 : 64, 24, 7),
        productivity: mkAttr(62, 26, 8),
        loyalty: Math.round(clamp(62 + strat.loyaltyBonus + (h(9) - 0.5) * 24, 25, 98)),
        salaryExpectation,
        ambition: mkAttr(60, 30, 10),
      },
      estimatedHireCost,
      rivalPoachRisk,
      createdDay: day,
    });
    seq += 1;
  }

  const nextEnt = appendAudit(
    {
      ...ent,
      candidates: [...ent.candidates, ...generated].slice(-200),
      nextCandidateSequence: seq,
    },
    state,
    'recruitment',
    `Sourced ${qty} candidate(s) for ${roleDef.name} via ${strat.label}.`,
    businessId
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Sourced ${qty} candidate(s) for ${roleDef.name}.` };
}

function getAvailableLaborByEducation(state: GameState): Record<EducationWorkforceLevel, BigNum> {
  const essentialServicesPre = computeEssentialServicesMetrics(state);
  const infrastructureEmployeeCount = essentialServicesPre.enabled
    ? ESSENTIAL_SERVICES.reduce(
        (sum, service) => sum + essentialServicesPre.services[service.id].personnelRequired,
        essentialServicesPre.administrationPersonnelCount
      )
    : 0;
  const playerAssignedEmployees = BUSINESSES.reduce((total, business) => {
    const businessState = state.businesses[business.id];
    if (!businessState || businessState.owned <= 0) return total;
    return add(total, getBusinessWorkforceMetrics(state, business.id, businessState).assignedEmployees);
  }, ZERO);
  const knownPlayerAndInfrastructureEmployees = add(
    playerAssignedEmployees,
    fromNumber(infrastructureEmployeeCount)
  );
  const npcEmploymentToReserve = essentialServicesPre.enabled
    ? subFloorZero(essentialServicesPre.worldEconomy.employedPopulation, knownPlayerAndInfrastructureEmployees)
    : ZERO;
  return computeWorkforceMetrics(
    state,
    essentialServicesPre.laborForceByEducation,
    fromNumber(infrastructureEmployeeCount),
    npcEmploymentToReserve
  ).availableByEducation;
}

export function advanceWorkforceCandidate(
  state: GameState,
  candidateId: string,
  action: 'assess' | 'interview' | 'offer' | 'hire' | 'reject',
  offeredSalaryMult?: number
): WorkforceEnterpriseActionResult {
  const ent = getEnterprise(state);
  const idx = ent.candidates.findIndex((c) => c.id === candidateId);
  if (idx < 0) return { state, ok: false, message: 'Candidate not found.' };
  const cand = ent.candidates[idx];

  if (cand.stage === 'hired' || cand.stage === 'rejected' || cand.stage === 'poached') {
    return { state, ok: false, message: 'This candidate pipeline entry is already closed.' };
  }

  const avgSkill = Math.round(
    (cand.attributes.education + cand.attributes.technicalSkills + cand.attributes.experience + cand.attributes.productivity) / 4
  );

  let nextCand: WorkforceCandidate = { ...cand };
  let nextCash = state.cash;
  let nextAssignments = state.workforce.assignments;
  let hiredTarget: { businessId: string; roleId: string } | null = null;
  let summary = '';

  if (action === 'reject') {
    nextCand.stage = 'rejected';
    summary = `Rejected candidate ${cand.fullName}.`;
  } else if (action === 'assess') {
    if (cand.stage !== 'sourced') return { state, ok: false, message: 'Only sourced candidates can be assessed.' };
    nextCand.stage = 'assessed';
    nextCand.assessmentScore = Math.round(clamp(avgSkill + (cand.attributes.adaptability - 60) * 0.2, 20, 99));
    summary = `Assessed ${cand.fullName} (score ${nextCand.assessmentScore}/100).`;
  } else if (action === 'interview') {
    if (cand.stage !== 'assessed' && cand.stage !== 'sourced') {
      return { state, ok: false, message: 'Candidate must be sourced or assessed before interview.' };
    }
    nextCand.stage = 'interviewed';
    nextCand.interviewScore = Math.round(clamp((avgSkill * 0.55) + (cand.attributes.leadership * 0.25) + (cand.attributes.loyalty * 0.2), 25, 99));
    summary = `Interviewed ${cand.fullName} (score ${nextCand.interviewScore}/100).`;
  } else if (action === 'offer') {
    if (cand.stage !== 'interviewed') return { state, ok: false, message: 'Complete interview before extending an offer.' };
    const offerMult = clamp(offeredSalaryMult ?? cand.attributes.salaryExpectation, 0.85, 2.5);
    nextCand.offeredSalaryMult = Math.round(offerMult * 100) / 100;
    if (offerMult < cand.attributes.salaryExpectation - 0.1) {
      nextCand.stage = 'poached';
      summary = `${cand.fullName} declined below-market offer and joined a rival employer.`;
    } else {
      nextCand.stage = 'offered';
      summary = `Extended compensation offer (${nextCand.offeredSalaryMult}x band) to ${cand.fullName}.`;
    }
  } else if (action === 'hire') {
    if (cand.stage !== 'offered') return { state, ok: false, message: 'Extend an accepted offer before hiring.' };
    const roleEdu = getRoleEducation(cand.roleId);
    if (roleEdu) {
      const available = getAvailableLaborByEducation(state)[roleEdu] ?? ZERO;
      if (!gte(available, ONE)) {
        return {
          state,
          ok: false,
          message: `Insufficient qualified ${roleEdu} labor in the regional pool to onboard ${cand.fullName}. Expand education infrastructure first.`,
        };
      }
    }
    const hireCost = fromNumber(cand.estimatedHireCost);
    if (!gte(state.cash, hireCost)) {
      return { state, ok: false, message: `Insufficient cash to onboard ${cand.fullName} (requires $${cand.estimatedHireCost.toLocaleString('en-US')}).` };
    }
    nextCash = sub(state.cash, hireCost);
    nextCand.stage = 'hired';
    hiredTarget = { businessId: cand.businessId, roleId: cand.roleId };
    const currentBizAssign = state.workforce.assignments[cand.businessId] ?? {};
    const currentRoleCount = currentBizAssign[cand.roleId] ?? ZERO;
    nextAssignments = {
      ...state.workforce.assignments,
      [cand.businessId]: {
        ...currentBizAssign,
        [cand.roleId]: add(currentRoleCount, ONE),
      },
    };
    summary = `Hired & onboarded ${cand.fullName} into ${JOB_ROLES[cand.roleId]?.name ?? cand.roleId}.`;
  }

  const nextCandidates = [...ent.candidates];
  nextCandidates[idx] = nextCand;
  const nextEnt = appendAudit({ ...ent, candidates: nextCandidates }, state, 'recruitment', summary, cand.businessId);
  let nextState = withEnterprise({ ...state, cash: nextCash, workforce: { ...state.workforce, assignments: nextAssignments } }, nextEnt);

  if (hiredTarget) {
    nextState = addWorkforceEmploymentCohort(nextState, hiredTarget.businessId, hiredTarget.roleId, ONE);
    const currentMgmt = nextState.workforceManagement ?? createInitialWorkforceManagementState();
    let matchedOpenReq = false;
    const nextRequisitions = currentMgmt.requisitions.map((req) => {
      if (!matchedOpenReq && req.status === 'open' && req.businessId === hiredTarget!.businessId && req.roleId === hiredTarget!.roleId) {
        matchedOpenReq = true;
        const filledHeadcount = min(req.requestedHeadcount, add(req.filledHeadcount, ONE));
        return {
          ...req,
          filledHeadcount,
          status: gte(filledHeadcount, req.requestedHeadcount) ? ('filled' as const) : ('open' as const),
        };
      }
      return req;
    });
    if (matchedOpenReq) {
      nextState = {
        ...nextState,
        workforceManagement: {
          ...currentMgmt,
          requisitions: nextRequisitions,
        },
      };
    }
  }

  return {
    state: nextState,
    ok: true,
    message: summary,
  };
}

export function transferWorkforceEmployees(
  state: GameState,
  fromBusinessId: string,
  toBusinessId: string,
  roleId: string,
  employeeCount: BigNum,
  reason = 'Operational rebalancing'
): WorkforceEnterpriseActionResult {
  if (fromBusinessId === toBusinessId) {
    return { state, ok: false, message: 'Choose two different owned businesses for a transfer.' };
  }
  if (!state.businesses[fromBusinessId]?.owned || !state.businesses[toBusinessId]?.owned || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Source business, target business, or role is invalid.' };
  }
  if (!gt(employeeCount, ZERO)) {
    return { state, ok: false, message: 'Transfer headcount must be greater than zero.' };
  }
  const sourceAssigned = getBusinessAssignedWorkers(state, fromBusinessId)[roleId] ?? ZERO;
  if (!gte(sourceAssigned, employeeCount)) {
    return { state, ok: false, message: 'Transfer headcount exceeds employees assigned at the source business.' };
  }

  // Respect full-payroll named-employee guard at the source worksite.
  const fullPayroll = state.workforceManagement?.legalCompliance?.payrollPolicies?.[fromBusinessId]?.fullPayrollEnabled === true;
  if (fullPayroll) {
    const activeNamed = (state.workforceManagement?.legalCompliance?.employees ?? []).filter(
      (e) => e.businessId === fromBusinessId && e.roleId === roleId && e.status === 'active'
    ).length;
    if (!gte(subFloorZero(sourceAssigned, employeeCount), fromNumber(activeNamed))) {
      return { state, ok: false, message: 'Cannot transfer named full-payroll employees out of this worksite directly.' };
    }
  }

  const destAssigned = getBusinessAssignedWorkers(state, toBusinessId)[roleId] ?? ZERO;
  const nextAssignments = {
    ...state.workforce.assignments,
    [fromBusinessId]: {
      ...(state.workforce.assignments[fromBusinessId] ?? {}),
      [roleId]: subFloorZero(sourceAssigned, employeeCount),
    },
    [toBusinessId]: {
      ...(state.workforce.assignments[toBusinessId] ?? {}),
      [roleId]: add(destAssigned, employeeCount),
    },
  };

  // Migrate proportional employment cohorts so verified worker tenure moves cleanly with transferred staff.
  const legal = normalizeWorkforceLegalComplianceState(state.workforceManagement?.legalCompliance);
  let remainingToMigrate = employeeCount;
  let nextEmpSeq = legal.nextEmploymentSequence;
  const migratedCohorts: WorkforceEmploymentCohort[] = [];
  const transferredNewCohorts: WorkforceEmploymentCohort[] = [];

  for (const cohort of legal.employmentCohorts) {
    if (cohort.businessId === fromBusinessId && cohort.roleId === roleId && gt(remainingToMigrate, ZERO)) {
      const moved = min(remainingToMigrate, cohort.employeeCount);
      const residual = subFloorZero(cohort.employeeCount, moved);
      remainingToMigrate = subFloorZero(remainingToMigrate, moved);
      if (gt(residual, ZERO)) {
        migratedCohorts.push({ ...cohort, employeeCount: residual });
      }
      transferredNewCohorts.push({
        id: 'workforce-employment-' + nextEmpSeq,
        businessId: toBusinessId,
        roleId,
        employeeCount: moved,
        startedDay: cohort.startedDay,
        tenureVerified: cohort.tenureVerified,
        ...(cohort.evidenceReference ? { evidenceReference: cohort.evidenceReference } : {}),
      });
      nextEmpSeq += 1;
    } else {
      migratedCohorts.push(cohort);
    }
  }

  const ent = getEnterprise(state);
  const seq = ent.nextTransferSequence;
  const record = {
    id: `wf-transfer-${seq}`,
    fromBusinessId,
    toBusinessId,
    roleId,
    employeeCount,
    day: getCurrentWorkforceDay(state),
    reason: reason.trim().slice(0, 160) || 'Operational rebalancing',
    createdAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
  };
  const nextEnt = appendAudit(
    { ...ent, transfers: [...ent.transfers, record].slice(-500), nextTransferSequence: seq + 1 },
    state,
    'transfer',
    `Transferred ${toNumberClamped(employeeCount)} ${JOB_ROLES[roleId].name}(s) from ${fromBusinessId} to ${toBusinessId}.`,
    toBusinessId
  );
  const mgmt = state.workforceManagement ?? createInitialWorkforceManagementState();
  return {
    state: {
      ...state,
      workforce: { ...state.workforce, assignments: nextAssignments },
      workforceManagement: {
        ...mgmt,
        legalCompliance: {
          ...legal,
          employmentCohorts: [...migratedCohorts, ...transferredNewCohorts].slice(-5000),
          nextEmploymentSequence: nextEmpSeq,
        },
        enterprise: nextEnt,
      },
    },
    ok: true,
    message: `Transferred ${toNumberClamped(employeeCount)} employee(s) successfully.`,
  };
}

export function toggleWorkforceStrategy(
  state: GameState,
  strategyId: WorkforceStrategyId
): WorkforceEnterpriseActionResult {
  const def = WORKFORCE_STRATEGIES.find((s) => s.id === strategyId);
  if (!def) return { state, ok: false, message: 'Unknown workforce strategy.' };
  const ent = getEnterprise(state);
  const enabled = ent.activeStrategies.includes(strategyId);
  const activeStrategies = enabled
    ? ent.activeStrategies.filter((s) => s !== strategyId)
    : [...ent.activeStrategies, strategyId];
  const nextEnt = appendAudit(
    { ...ent, activeStrategies },
    state,
    'strategy',
    `${enabled ? 'Deactivated' : 'Activated'} ${def.label} strategy.`
  );
  return {
    state: withEnterprise(state, nextEnt),
    ok: true,
    message: `${def.label} ${enabled ? 'deactivated' : 'activated'}.`,
  };
}

export function setWorkforceBenefitsTier(
  state: GameState,
  tier: WorkforceBenefitsTier
): WorkforceEnterpriseActionResult {
  if (!(tier in WORKFORCE_BENEFITS_TIERS)) return { state, ok: false, message: 'Invalid benefits tier.' };
  const nextEnt = appendAudit(
    { ...getEnterprise(state), benefitsTier: tier },
    state,
    'compensation',
    `Benefits tier updated to ${WORKFORCE_BENEFITS_TIERS[tier].label}.`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Benefits set to ${WORKFORCE_BENEFITS_TIERS[tier].label}.` };
}

export function setWorkforceBonusPoolPct(
  state: GameState,
  pct: number
): WorkforceEnterpriseActionResult {
  const bounded = Math.round(clamp(Number.isFinite(pct) ? pct : 0, 0, 25));
  const nextEnt = appendAudit(
    { ...getEnterprise(state), bonusPoolPct: bounded },
    state,
    'compensation',
    `Performance bonus pool set to ${bounded}% of payroll basis.`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Bonus pool updated to ${bounded}%.` };
}

export function setWorkforceSalaryBand(
  state: GameState,
  roleId: string,
  mult: number
): WorkforceEnterpriseActionResult {
  if (!JOB_ROLES[roleId]) return { state, ok: false, message: 'Unknown role.' };
  const bounded = Math.round(clamp(Number.isFinite(mult) ? mult : 1, 0.85, 2.5) * 100) / 100;
  const ent = getEnterprise(state);
  const nextEnt = appendAudit(
    { ...ent, salaryBandMults: { ...ent.salaryBandMults, [roleId]: bounded } },
    state,
    'compensation',
    `Salary band multiplier for ${JOB_ROLES[roleId].name} set to ${bounded.toFixed(2)}×.`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Salary band saved (${bounded.toFixed(2)}×).` };
}

export function investWorkforceTraining(
  state: GameState,
  programId: WorkforceTrainingProgramId,
  businessId: string,
  sourcePurchaseId?: string
): WorkforceEnterpriseActionResult {
  const def = WORKFORCE_TRAINING_PROGRAMS.find((p) => p.id === programId);
  if (!def || !BUSINESS_MAP[businessId] || !state.businesses[businessId]?.owned) {
    return { state, ok: false, message: 'Select a valid training program and owned business.' };
  }
  const ent = getEnterprise(state);
  if (sourcePurchaseId) {
    const existing = ent.trainingPrograms.find((record) => record.sourcePurchaseId === sourcePurchaseId);
    if (existing) {
      return { state, ok: true, message: 'This Shop training purchase was already fulfilled.' };
    }
  }
  const currentLevel = ent.trainingPrograms
    .filter((p) => p.programId === programId && p.businessId === businessId)
    .reduce((maxL, p) => Math.max(maxL, p.level), 0);
  if (currentLevel >= def.maxLevel) {
    return { state, ok: false, message: `${def.label} is already at maximum level (${def.maxLevel}).` };
  }
  const costNum = Math.round(def.baseCost * Math.pow(def.costGrowth, currentLevel));
  const cost = fromNumber(costNum);
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: `Insufficient cash for ${def.label} Lv ${currentLevel + 1} (requires $${costNum.toLocaleString('en-US')}).` };
  }
  const seq = ent.nextTrainingSequence;
  const record = {
    id: `wf-train-${seq}`,
    programId,
    businessId,
    ...(sourcePurchaseId ? { sourcePurchaseId } : {}),
    level: currentLevel + 1,
    completedDay: getCurrentWorkforceDay(state),
    cost,
  };
  const nextEnt = appendAudit(
    {
      ...ent,
      trainingPrograms: [...ent.trainingPrograms, record].slice(-200),
      nextTrainingSequence: seq + 1,
    },
    state,
    'development',
    `Completed ${def.label} Lv ${currentLevel + 1} at ${BUSINESS_MAP[businessId].name}.`,
    businessId
  );
  return {
    state: withEnterprise({ ...state, cash: sub(state.cash, cost), lifetimeNetProfit: sub(state.lifetimeNetProfit, cost) }, nextEnt),
    ok: true,
    message: `${def.label} upgraded to Level ${currentLevel + 1}.`,
  };
}

export function conductWorkforcePerformanceReview(
  state: GameState,
  businessId: string,
  roleId: string
): WorkforceEnterpriseActionResult {
  if (!BUSINESS_MAP[businessId] || !state.businesses[businessId]?.owned || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Select an owned business and valid role to review.' };
  }
  const ent = getEnterprise(state);
  const comp = computeWorkforceCompetencies(state);
  const wb = computeWorkforceWellbeingMetrics(state);
  const kpiScore = Math.round(clamp(comp.compositeSkill * 0.45 + wb.morale * 0.3 + wb.safety * 0.25, 30, 100));
  const rating = kpiScore >= 88 ? 'outstanding' : kpiScore >= 76 ? 'exceeds' : kpiScore >= 60 ? 'meets' : 'needs_improvement';
  const seq = ent.nextReviewSequence;
  const review = {
    id: `wf-rev-${seq}`,
    businessId,
    roleId,
    day: getCurrentWorkforceDay(state),
    kpiScore,
    rating: rating as 'needs_improvement' | 'meets' | 'exceeds' | 'outstanding',
    promotionEligible: kpiScore >= 75,
    notes: `KPI review based on competency (${comp.compositeSkill}), morale (${wb.morale}), and safety (${wb.safety}).`,
  };
  const nextEnt = appendAudit(
    {
      ...ent,
      performanceReviews: [...ent.performanceReviews, review].slice(-300),
      nextReviewSequence: seq + 1,
    },
    state,
    'development',
    `Performance review for ${JOB_ROLES[roleId].name}: ${kpiScore}/100 (${rating}).`,
    businessId
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Review logged: ${kpiScore}/100 (${rating}).` };
}

export function promoteWorkforceRoleGrade(
  state: GameState,
  businessId: string,
  roleId: string
): WorkforceEnterpriseActionResult {
  if (!BUSINESS_MAP[businessId] || !state.businesses[businessId]?.owned || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Select an owned business and role for promotion.' };
  }
  const ent = getEnterprise(state);
  const currentGrade = ent.roleGrades[roleId] ?? 1;
  if (currentGrade >= 7) return { state, ok: false, message: 'Role is already at maximum grade (G7).' };
  const nextGrade = currentGrade + 1;
  const gradeDef = WORKFORCE_JOB_GRADES[nextGrade - 1];
  const seq = ent.nextPromotionSequence;
  const record = {
    id: `wf-promo-${seq}`,
    businessId,
    fromRoleId: roleId,
    toRoleId: roleId,
    gradeLevel: nextGrade,
    day: getCurrentWorkforceDay(state),
    salaryBandMult: gradeDef.bandMid,
  };
  const nextEnt = appendAudit(
    {
      ...ent,
      roleGrades: { ...ent.roleGrades, [roleId]: nextGrade },
      salaryBandMults: { ...ent.salaryBandMults, [roleId]: Math.max(ent.salaryBandMults[roleId] ?? 1, gradeDef.bandMid) },
      promotions: [...ent.promotions, record].slice(-300),
      nextPromotionSequence: seq + 1,
    },
    state,
    'development',
    `Promoted ${JOB_ROLES[roleId].name} to ${gradeDef.code} (${gradeDef.title}).`,
    businessId
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: `Promoted ${JOB_ROLES[roleId].name} to ${gradeDef.code}.` };
}

export function recordWorkforceIncident(
  state: GameState,
  businessId: string,
  severity: WorkforceIncidentRecord['severity'],
  title: string
): WorkforceEnterpriseActionResult {
  if (!BUSINESS_MAP[businessId] || !title.trim()) {
    return { state, ok: false, message: 'Provide a business and incident description.' };
  }
  const ent = getEnterprise(state);
  const seq = ent.nextIncidentSequence;
  const day = getCurrentWorkforceDay(state);
  const inc: WorkforceIncidentRecord = {
    id: `wf-inc-${seq}`,
    businessId,
    severity,
    title: title.trim().slice(0, 160),
    day,
    status: 'open',
  };
  const nextEnt = appendAudit(
    { ...ent, incidents: [...ent.incidents, inc].slice(-300), lastIncidentDay: day, nextIncidentSequence: seq + 1 },
    state,
    'wellbeing',
    `Logged ${severity} workplace incident: ${inc.title}`,
    businessId
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: 'Workplace incident logged for investigation.' };
}

export function resolveWorkforceIncident(
  state: GameState,
  incidentId: string,
  resolution: string
): WorkforceEnterpriseActionResult {
  const ent = getEnterprise(state);
  if (!ent.incidents.some((i) => i.id === incidentId && i.status !== 'resolved')) {
    return { state, ok: false, message: 'Open incident not found.' };
  }
  const nextEnt = appendAudit(
    {
      ...ent,
      incidents: ent.incidents.map((i) =>
        i.id === incidentId ? { ...i, status: 'resolved' as const, resolution: resolution.trim().slice(0, 180) || 'Corrective safety action verified' } : i
      ),
    },
    state,
    'wellbeing',
    `Resolved workplace incident ${incidentId}.`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: 'Workplace incident resolved.' };
}

export function fileWorkforceGrievance(
  state: GameState,
  businessId: string,
  category: WorkforceGrievanceRecord['category'],
  summary: string
): WorkforceEnterpriseActionResult {
  if (!BUSINESS_MAP[businessId] || !summary.trim()) {
    return { state, ok: false, message: 'Provide a business and grievance summary.' };
  }
  const ent = getEnterprise(state);
  const seq = ent.nextGrievanceSequence;
  const record: WorkforceGrievanceRecord = {
    id: `wf-grv-${seq}`,
    businessId,
    category,
    summary: summary.trim().slice(0, 180),
    day: getCurrentWorkforceDay(state),
    status: 'open',
  };
  const nextEnt = appendAudit(
    { ...ent, grievances: [...ent.grievances, record].slice(-300), nextGrievanceSequence: seq + 1 },
    state,
    'relations',
    `Grievance filed (${category}): ${record.summary}`,
    businessId
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: 'Employee grievance filed.' };
}

export function resolveWorkforceGrievance(
  state: GameState,
  grievanceId: string,
  resolution: string
): WorkforceEnterpriseActionResult {
  const ent = getEnterprise(state);
  if (!ent.grievances.some((g) => g.id === grievanceId && g.status !== 'resolved')) {
    return { state, ok: false, message: 'Open grievance not found.' };
  }
  const nextEnt = appendAudit(
    {
      ...ent,
      grievances: ent.grievances.map((g) =>
        g.id === grievanceId ? { ...g, status: 'resolved' as const, resolution: resolution.trim().slice(0, 180) || 'Resolved via bipartite mediation' } : g
      ),
    },
    state,
    'relations',
    `Resolved employee grievance ${grievanceId}.`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: 'Employee grievance resolved.' };
}

export function negotiateWorkforceUnion(
  state: GameState,
  action: 'recognize' | 'bargain' | 'trigger_dispute' | 'resolve_dispute',
  topic?: string
): WorkforceEnterpriseActionResult {
  const ent = getEnterprise(state);
  const day = getCurrentWorkforceDay(state);
  let union = { ...ent.union };
  let summary = '';

  if (action === 'recognize') {
    union = { ...union, represented: true, lastNegotiationDay: day };
    summary = 'Recognized employee union representation.';
  } else if (action === 'bargain') {
    union = {
      ...union,
      represented: true,
      collectiveBargainingActive: true,
      lastNegotiationDay: day,
      agreementSatisfactionPct: Math.min(100, union.agreementSatisfactionPct + 8),
      activeDispute: false,
      disputeTopic: undefined,
    };
    summary = 'Completed collective bargaining agreement (CLA) negotiation.';
  } else if (action === 'trigger_dispute') {
    union = {
      ...union,
      represented: true,
      activeDispute: true,
      disputeTopic: topic?.trim().slice(0, 140) || 'Compensation & shift terms',
    };
    summary = `Industrial dispute opened: ${union.disputeTopic}.`;
  } else {
    union = {
      ...union,
      activeDispute: false,
      disputeTopic: undefined,
      lastNegotiationDay: day,
      agreementSatisfactionPct: Math.min(100, union.agreementSatisfactionPct + 6),
    };
    summary = 'Industrial dispute resolved through bipartite mediation.';
  }

  const nextEnt = appendAudit({ ...ent, union }, state, 'relations', summary);
  return { state: withEnterprise(state, nextEnt), ok: true, message: summary };
}

export function updateWorkforceCompanyPolicy(
  state: GameState,
  patch: Partial<WorkforceEnterpriseState['companyPolicyNotes']>
): WorkforceEnterpriseActionResult {
  const ent = getEnterprise(state);
  const nextPolicies = { ...ent.companyPolicyNotes, ...patch };
  const nextEnt = appendAudit(
    { ...ent, companyPolicyNotes: nextPolicies },
    state,
    'policy',
    `Updated company labor policy (${nextPolicies.multiJurisdictionMode}, protected leave guard: ${nextPolicies.strictProtectedLeaveGuard ? 'ON' : 'OFF'}).`
  );
  return { state: withEnterprise(state, nextEnt), ok: true, message: 'Company labor policy updated.' };
}

/**
 * Deterministic daily workforce simulation engine shared 1:1 between live advanceTick
 * and offline calculateOfflineProgress. Fires only when simulation days turn over:
 * 1) Materializes daily time-clock / approved-leave entries for full-payroll sites.
 * 2) Evaluates bounded OHS incident risk under sustained high fatigue.
 * 3) Evaluates bounded employee grievance & rival candidate poaching events.
 */
export function advanceWorkforceDailyTick(
  state: GameState,
  prevElapsedSeconds: number,
  nextElapsedSeconds: number
): GameState {
  const prevDay = Math.max(0, Math.floor(prevElapsedSeconds / 86_400));
  const nextDay = Math.max(0, Math.floor(nextElapsedSeconds / 86_400));
  if (nextDay <= prevDay) return state;

  let curState = state;
  // Cap catch-up simulation to 365 days in case a legacy save jumps very far.
  const startDay = Math.max(prevDay, nextDay - 365);

  for (let day = startDay; day < nextDay; day += 1) {
    // 1. Materialize completed-day attendance records for full-payroll sites.
    curState = syncWorkforceDailyAttendanceForDay(curState, day);

    // 2. Gather staffed owned businesses deterministically.
    const staffedBusinessIds = Object.keys(curState.businesses)
      .filter((bizId) => {
        if ((curState.businesses[bizId]?.owned ?? 0) <= 0) return false;
        const assigned = getBusinessAssignedWorkers(curState, bizId);
        return Object.values(assigned).some((c) => gt(c, ZERO));
      })
      .sort();

    if (staffedBusinessIds.length === 0 && (curState.workforceManagement?.enterprise?.candidates.length ?? 0) === 0) {
      continue;
    }

    let ent = getEnterprise(curState);
    const wb = computeWorkforceWellbeingMetrics(curState);
    const openIncidents = ent.incidents.filter((i) => i.status !== 'resolved').length;
    const openGrievances = ent.grievances.filter((g) => g.status !== 'resolved').length;
    const rejectedProtected = (curState.workforceManagement?.leaveRequests ?? []).filter(
      (req) => req.status === 'rejected' && isProtectedStatutoryLeave(req.type)
    ).length;

    // 3. Fatigue-driven OHS incident (only when sustained high fatigue >= 68 and cooldown elapsed).
    if (staffedBusinessIds.length > 0 && wb.fatigue >= 68 && openIncidents < 3 && day - ent.lastIncidentDay >= 7) {
      const roll = deterministicHash(day * 197 + staffedBusinessIds.length * 37 + ent.nextIncidentSequence);
      const threshold = Math.min(0.24, (wb.fatigue - 65) * 0.008);
      if (roll < threshold) {
        const targetBizId = staffedBusinessIds[day % staffedBusinessIds.length];
        const seq = ent.nextIncidentSequence;
        const severity: WorkforceIncidentRecord['severity'] = wb.fatigue >= 82 ? 'moderate' : 'minor';
        const inc: WorkforceIncidentRecord = {
          id: `wf-inc-${seq}`,
          businessId: targetBizId,
          severity,
          title: `Fatigue-related shift safety incident (${BUSINESS_MAP[targetBizId]?.name ?? targetBizId})`,
          day,
          status: 'open',
        };
        ent = appendAudit(
          { ...ent, incidents: [...ent.incidents, inc].slice(-300), lastIncidentDay: day, nextIncidentSequence: seq + 1 },
          curState,
          'wellbeing',
          `Workplace safety alert on D${day}: ${inc.title}`,
          targetBizId
        );
      }
    }

    // 4. Grievance generation under unresolved labor strain.
    if (staffedBusinessIds.length > 0 && openGrievances < 4 && (rejectedProtected > 0 || wb.fatigue >= 74) && day % 5 === 0) {
      const roll = deterministicHash(day * 311 + ent.nextGrievanceSequence * 29 + 7);
      if (roll < 0.18) {
        const targetBizId = staffedBusinessIds[(day + ent.nextGrievanceSequence) % staffedBusinessIds.length];
        const seq = ent.nextGrievanceSequence;
        const category: WorkforceGrievanceRecord['category'] = rejectedProtected > 0 ? 'leave' : 'overtime';
        const summary = rejectedProtected > 0
          ? 'Formal employee representation regarding rejected statutory leave entitlement.'
          : 'Sustained shift fatigue exceeds normal recovery window; staff requested schedule rebalancing.';
        const record: WorkforceGrievanceRecord = {
          id: `wf-grv-${seq}`,
          businessId: targetBizId,
          category,
          summary,
          day,
          status: 'open',
        };
        ent = appendAudit(
          { ...ent, grievances: [...ent.grievances, record].slice(-300), nextGrievanceSequence: seq + 1 },
          curState,
          'relations',
          `D${day} grievance logged (${category}): ${summary}`,
          targetBizId
        );
      }
    }

    // 5. Rival poaching on stale sourced/assessed candidates (>= 2 days old).
    let poachedOne = false;
    const updatedCandidates = ent.candidates.map((cand, idx) => {
      if (poachedOne || (cand.stage !== 'sourced' && cand.stage !== 'assessed') || day - cand.createdDay < 2) {
        return cand;
      }
      const roll = deterministicHash(day * 439 + idx * 53 + ent.nextAuditSequence);
      if (roll < cand.rivalPoachRisk * 0.16) {
        poachedOne = true;
        ent = appendAudit(
          ent,
          curState,
          'recruitment',
          `${cand.fullName} withdrew from pipeline after receiving a rival employer offer.`,
          cand.businessId
        );
        return { ...cand, stage: 'poached' as const };
      }
      return cand;
    });

    if (poachedOne || ent !== getEnterprise(curState)) {
      curState = withEnterprise(curState, { ...ent, candidates: updatedCandidates });
    }
  }

  return curState;
}
