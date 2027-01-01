import type { EvidenceClass } from './contracts/businessContracts';
import { BUSINESS_MAP } from './data/industries';
import type { EducationWorkforceLevel, SectorId } from './types';

export interface SpecialistRoleDefV2 {
  roleId: string;
  name: string;
  education: EducationWorkforceLevel;
  wageWeight: number;
  /** 1.0 = normal supply; >1.0 = scarcer specialist pool requiring higher lead/cost. */
  scarcityMultiplier: number;
  /** Fraction [0, 1] of routine tasks automatable over time. */
  automationExposure: number;
  family:
    | 'freight_forwarding'
    | 'investment_banking'
    | 'food_processing_qa'
    | 'frontier_biotech'
    | 'orbital_lab_space_med'
    | 'general';
  evidenceClass: EvidenceClass;
}

export interface WorkforceRoleRequirementV2 {
  roleId: string;
  perUnit: number;
  perBranch?: number;
  perFacility?: number;
  scheduleMultiplier?: number;
  critical: boolean;
}

export interface WorkforceProfileV2 {
  businessId: string;
  source: 'business_archetype' | 'sector_fallback';
  roles: ReadonlyArray<WorkforceRoleRequirementV2>;
  minimumCriticalCoveragePct: number;
  automationExposure: number;
  evidenceClass: EvidenceClass;
}

export const SPECIALIST_ROLES_V2: Readonly<Record<string, SpecialistRoleDefV2>> = {
  // Freight Forwarding & Customs (ADR-001)
  forwarding_manager: {
    roleId: 'forwarding_manager',
    name: 'Forwarding Manager',
    education: 'advanced',
    wageWeight: 2.0,
    scarcityMultiplier: 1.25,
    automationExposure: 0.25,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  multimodal_planner: {
    roleId: 'multimodal_planner',
    name: 'Multimodal Transport Planner',
    education: 'tertiary',
    wageWeight: 1.5,
    scarcityMultiplier: 1.2,
    automationExposure: 0.4,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  freight_documentation_specialist: {
    roleId: 'freight_documentation_specialist',
    name: 'Freight Documentation Specialist',
    education: 'vocational',
    wageWeight: 1.1,
    scarcityMultiplier: 1.0,
    automationExposure: 0.6,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  customs_compliance_officer: {
    roleId: 'customs_compliance_officer',
    name: 'Customs Compliance Officer',
    education: 'tertiary',
    wageWeight: 1.45,
    scarcityMultiplier: 1.35,
    automationExposure: 0.35,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  claims_officer: {
    roleId: 'claims_officer',
    name: 'Cargo Claims Officer',
    education: 'tertiary',
    wageWeight: 1.25,
    scarcityMultiplier: 1.1,
    automationExposure: 0.45,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  logistics_data_specialist: {
    roleId: 'logistics_data_specialist',
    name: 'Logistics Data Specialist',
    education: 'tertiary',
    wageWeight: 1.55,
    scarcityMultiplier: 1.3,
    automationExposure: 0.5,
    family: 'freight_forwarding',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  // Investment Banking & Underwriting (ADR-002)
  investment_banking_director: {
    roleId: 'investment_banking_director',
    name: 'Investment Banking Director',
    education: 'advanced',
    wageWeight: 3.1,
    scarcityMultiplier: 1.8,
    automationExposure: 0.15,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  corporate_finance_advisor: {
    roleId: 'corporate_finance_advisor',
    name: 'Corporate Finance Advisor',
    education: 'advanced',
    wageWeight: 2.5,
    scarcityMultiplier: 1.5,
    automationExposure: 0.25,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  underwriting_specialist: {
    roleId: 'underwriting_specialist',
    name: 'Securities Underwriting Specialist',
    education: 'advanced',
    wageWeight: 2.4,
    scarcityMultiplier: 1.6,
    automationExposure: 0.3,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  dcm_specialist: {
    roleId: 'dcm_specialist',
    name: 'Debt Capital Markets Specialist',
    education: 'advanced',
    wageWeight: 2.3,
    scarcityMultiplier: 1.55,
    automationExposure: 0.3,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  ecm_specialist: {
    roleId: 'ecm_specialist',
    name: 'Equity Capital Markets Specialist',
    education: 'advanced',
    wageWeight: 2.35,
    scarcityMultiplier: 1.55,
    automationExposure: 0.3,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  ma_analyst: {
    roleId: 'ma_analyst',
    name: 'M&A Analyst',
    education: 'tertiary',
    wageWeight: 1.8,
    scarcityMultiplier: 1.25,
    automationExposure: 0.45,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  risk_manager: {
    roleId: 'risk_manager',
    name: 'Risk Manager',
    education: 'advanced',
    wageWeight: 2.1,
    scarcityMultiplier: 1.4,
    automationExposure: 0.35,
    family: 'investment_banking',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  // Food Processing & Packaging QA (ADR-003)
  food_process_engineer: {
    roleId: 'food_process_engineer',
    name: 'Food Process Engineer',
    education: 'tertiary',
    wageWeight: 1.65,
    scarcityMultiplier: 1.25,
    automationExposure: 0.35,
    family: 'food_processing_qa',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  packaging_qa_specialist: {
    roleId: 'packaging_qa_specialist',
    name: 'Packaging QA Specialist',
    education: 'vocational',
    wageWeight: 1.25,
    scarcityMultiplier: 1.15,
    automationExposure: 0.4,
    family: 'food_processing_qa',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  food_safety_officer: {
    roleId: 'food_safety_officer',
    name: 'Food Safety & HACCP Officer',
    education: 'tertiary',
    wageWeight: 1.4,
    scarcityMultiplier: 1.25,
    automationExposure: 0.25,
    family: 'food_processing_qa',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  commissary_baker_lead: {
    roleId: 'commissary_baker_lead',
    name: 'Commissary Master Baker',
    education: 'vocational',
    wageWeight: 1.3,
    scarcityMultiplier: 1.15,
    automationExposure: 0.2,
    family: 'food_processing_qa',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  // Frontier Biotech
  biomedical_research_scientist: {
    roleId: 'biomedical_research_scientist',
    name: 'Biomedical Research Scientist',
    education: 'advanced',
    wageWeight: 2.6,
    scarcityMultiplier: 1.85,
    automationExposure: 0.2,
    family: 'frontier_biotech',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  bioprocess_engineer: {
    roleId: 'bioprocess_engineer',
    name: 'Bioprocess Engineer',
    education: 'advanced',
    wageWeight: 2.35,
    scarcityMultiplier: 1.75,
    automationExposure: 0.25,
    family: 'frontier_biotech',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  bioinformatics_specialist: {
    roleId: 'bioinformatics_specialist',
    name: 'Bioinformatics Specialist',
    education: 'advanced',
    wageWeight: 2.25,
    scarcityMultiplier: 1.7,
    automationExposure: 0.45,
    family: 'frontier_biotech',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  biosafety_compliance_officer: {
    roleId: 'biosafety_compliance_officer',
    name: 'Biosafety Compliance Officer',
    education: 'advanced',
    wageWeight: 2.0,
    scarcityMultiplier: 1.6,
    automationExposure: 0.2,
    family: 'frontier_biotech',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  // Orbital Lab Operations & Space Medicine
  orbital_lab_ops_specialist: {
    roleId: 'orbital_lab_ops_specialist',
    name: 'Orbital Laboratory Operations Specialist',
    education: 'advanced',
    wageWeight: 2.8,
    scarcityMultiplier: 2.2,
    automationExposure: 0.2,
    family: 'orbital_lab_space_med',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  space_medicine_officer: {
    roleId: 'space_medicine_officer',
    name: 'Space Medicine Officer',
    education: 'advanced',
    wageWeight: 2.9,
    scarcityMultiplier: 2.3,
    automationExposure: 0.1,
    family: 'orbital_lab_space_med',
    evidenceClass: 'BALANCE_PARAMETER',
  },
  ml_engineer: {
    roleId: 'ml_engineer',
    name: 'Machine Learning Engineer',
    education: 'tertiary',
    wageWeight: 1.9,
    scarcityMultiplier: 1.4,
    automationExposure: 0.35,
    family: 'general',
    evidenceClass: 'BALANCE_PARAMETER',
  },
};

/**
 * Compatibility aliases ensuring legacy saved employee assignments remain counted
 * under the exact Business ID without silently removing or losing staff.
 */
export const LEGACY_ROLE_ALIASES: Readonly<Record<string, ReadonlyArray<string>>> = {
  forwarding_manager: ['logistics_manager', 'general_manager'],
  multimodal_planner: ['dispatcher'],
  customs_compliance_officer: ['compliance_officer'],
  investment_banking_director: ['finance_manager', 'general_manager'],
  underwriting_specialist: ['financial_analyst'],
  risk_manager: ['compliance_officer'],
  food_process_engineer: ['industrial_engineer'],
  packaging_qa_specialist: ['quality_controller'],
  food_safety_officer: ['safety_officer'],
  commissary_baker_lead: ['chef', 'cook'],
  biomedical_research_scientist: ['lab_technician', 'data_scientist'],
  bioprocess_engineer: ['industrial_engineer'],
  bioinformatics_specialist: ['data_scientist'],
  biosafety_compliance_officer: ['compliance_officer', 'safety_engineer'],
  orbital_lab_ops_specialist: ['mission_controller', 'aerospace_engineer'],
  space_medicine_officer: ['physician'],
};

const BUSINESS_WORKFORCE_PROFILES_V2: Readonly<Record<string, ReadonlyArray<WorkforceRoleRequirementV2>>> = {
  freight_forwarder: [
    { roleId: 'forwarding_manager', perUnit: 1, perBranch: 1, critical: true },
    { roleId: 'multimodal_planner', perUnit: 2, critical: true },
    { roleId: 'customs_compliance_officer', perUnit: 1, critical: true },
    { roleId: 'freight_documentation_specialist', perUnit: 2, critical: false },
    { roleId: 'claims_officer', perUnit: 1, critical: false },
    { roleId: 'logistics_data_specialist', perUnit: 1, critical: false },
  ],
  global_financial_corp: [
    { roleId: 'investment_banking_director', perUnit: 1, critical: true },
    { roleId: 'corporate_finance_advisor', perUnit: 2, critical: true },
    { roleId: 'underwriting_specialist', perUnit: 2, critical: true },
    { roleId: 'dcm_specialist', perUnit: 1, critical: false },
    { roleId: 'ecm_specialist', perUnit: 1, critical: false },
    { roleId: 'ma_analyst', perUnit: 2, critical: false },
    { roleId: 'risk_manager', perUnit: 1, critical: true },
  ],
  food_factory: [
    { roleId: 'food_process_engineer', perUnit: 1, perFacility: 1, critical: true },
    { roleId: 'food_safety_officer', perUnit: 1, critical: true },
    { roleId: 'packaging_qa_specialist', perUnit: 1, critical: false },
    { roleId: 'production_operator', perUnit: 4, critical: false },
  ],
  food_manufacturing: [
    { roleId: 'food_process_engineer', perUnit: 1, critical: true },
    { roleId: 'packaging_qa_specialist', perUnit: 2, critical: true },
    { roleId: 'food_safety_officer', perUnit: 1, critical: true },
    { roleId: 'production_operator', perUnit: 3, critical: false },
  ],
  bakery: [
    { roleId: 'commissary_baker_lead', perUnit: 1, perBranch: 1, critical: true },
    { roleId: 'food_safety_officer', perUnit: 1, critical: false },
    { roleId: 'packaging_qa_specialist', perUnit: 1, critical: false },
  ],
  biotechnology: [
    { roleId: 'biomedical_research_scientist', perUnit: 2, critical: true },
    { roleId: 'bioprocess_engineer', perUnit: 1, critical: true },
    { roleId: 'bioinformatics_specialist', perUnit: 1, critical: false },
    { roleId: 'biosafety_compliance_officer', perUnit: 1, critical: true },
  ],
  advanced_research_center: [
    { roleId: 'biomedical_research_scientist', perUnit: 3, critical: true },
    { roleId: 'bioinformatics_specialist', perUnit: 2, critical: true },
    { roleId: 'biosafety_compliance_officer', perUnit: 1, critical: true },
  ],
  orbital_infrastructure: [
    { roleId: 'orbital_lab_ops_specialist', perUnit: 2, perFacility: 1, critical: true },
    { roleId: 'space_medicine_officer', perUnit: 1, critical: true },
    { roleId: 'mission_controller', perUnit: 2, critical: true },
  ],
  interplanetary_infrastructure: [
    { roleId: 'orbital_lab_ops_specialist', perUnit: 3, perFacility: 1, critical: true },
    { roleId: 'space_medicine_officer', perUnit: 2, critical: true },
    { roleId: 'aerospace_engineer', perUnit: 3, critical: true },
  ],
};

const SECTOR_AUTOMATION_EXPOSURE: Readonly<Record<SectorId, number>> = {
  food: 0.25,
  retail: 0.35,
  services: 0.4,
  professional: 0.3,
  manufacturing: 0.55,
  education_media: 0.35,
  realestate: 0.15,
  logistics: 0.45,
  finance: 0.5,
  energy: 0.4,
  utilities: 0.35,
  tech: 0.6,
  healthcare: 0.25,
  aerospace: 0.35,
  frontier_biotech: 0.3,
};

export function resolveWorkforceProfileV2(businessId: string): WorkforceProfileV2 {
  const override = BUSINESS_WORKFORCE_PROFILES_V2[businessId];
  const biz = BUSINESS_MAP[businessId];
  const sectorId: SectorId = biz?.sectorId ?? 'services';

  if (override) {
    return {
      businessId,
      source: 'business_archetype',
      roles: override,
      minimumCriticalCoveragePct: 75,
      automationExposure: SECTOR_AUTOMATION_EXPOSURE[sectorId],
      evidenceClass: 'BALANCE_PARAMETER',
    };
  }

  return {
    businessId,
    source: 'sector_fallback',
    roles: [{ roleId: 'general_manager', perUnit: 1, perBranch: 1, critical: true }],
    minimumCriticalCoveragePct: 70,
    automationExposure: SECTOR_AUTOMATION_EXPOSURE[sectorId],
    evidenceClass: 'BALANCE_PARAMETER',
  };
}

export interface BusinessWorkforceOutputV2Result {
  businessId: string;
  profileSource: 'business_archetype' | 'sector_fallback';
  totalRequired: number;
  totalAssignedRecognized: number;
  totalLegacyAliasedStaff: number;
  overallCoveragePct: number;
  criticalCoveragePct: number;
  /** Canonical single-formula output multiplier; NEVER double-stacked with sector synergy. */
  outputMultiplier: number;
  synergyDoubleCounted: false;
  throttledByCriticalGap: boolean;
  missingCriticalRoleIds: string[];
  estimatedWageWeightSum: number;
  explanation: string;
}

/**
 * Canonical Phase 6 single-business workforce productivity & critical-role evaluator.
 * - Preserves all legacy assigned staff via LEGACY_ROLE_ALIASES.
 * - Throttles ONLY this businessId when critical roles are short.
 * - Uses one canonical output multiplier formula with no synergy double-counting.
 */
export function evaluateBusinessWorkforceOutputV2(
  businessId: string,
  ownedUnits: number,
  branches: number,
  assignedByRole: Readonly<Record<string, number>>,
  options?: { facilities?: number; scheduleMultiplier?: number }
): BusinessWorkforceOutputV2Result {
  const profile = resolveWorkforceProfileV2(businessId);
  const safeUnits = Math.max(0, Math.floor(ownedUnits));
  const safeBranches = Math.max(0, Math.floor(branches));
  const safeFacilities = Math.max(0, Math.floor(options?.facilities ?? (safeUnits > 0 ? 1 : 0)));
  const scheduleMult = Math.max(0.5, Math.min(2.0, options?.scheduleMultiplier ?? 1));

  if (safeUnits === 0) {
    return {
      businessId,
      profileSource: profile.source,
      totalRequired: 0,
      totalAssignedRecognized: 0,
      totalLegacyAliasedStaff: 0,
      overallCoveragePct: 100,
      criticalCoveragePct: 100,
      outputMultiplier: 0,
      synergyDoubleCounted: false,
      throttledByCriticalGap: false,
      missingCriticalRoleIds: [],
      estimatedWageWeightSum: 0,
      explanation: 'No units owned.',
    };
  }

  let totalRequired = 0;
  let totalAssignedRecognized = 0;
  let totalLegacyAliasedStaff = 0;
  let criticalRequired = 0;
  let criticalAssigned = 0;
  let estimatedWageWeightSum = 0;
  const missingCriticalRoleIds: string[] = [];
  const consumedLegacyKeys = new Set<string>();

  for (const req of profile.roles) {
    const rawNeed =
      req.perUnit * safeUnits +
      (req.perBranch ?? 0) * safeBranches +
      (req.perFacility ?? 0) * safeFacilities;
    const roleRequired = Math.max(0, Math.ceil(rawNeed * (req.scheduleMultiplier ?? scheduleMult)));
    const directAssigned = Math.max(0, Math.floor(assignedByRole[req.roleId] ?? 0));
    let aliasAssigned = 0;
    for (const alias of LEGACY_ROLE_ALIASES[req.roleId] ?? []) {
      if (consumedLegacyKeys.has(alias)) continue;
      const count = Math.max(0, Math.floor(assignedByRole[alias] ?? 0));
      if (count > 0) {
        aliasAssigned += count;
        consumedLegacyKeys.add(alias);
      }
    }

    const effectiveAssigned = directAssigned + aliasAssigned;
    totalRequired += roleRequired;
    totalAssignedRecognized += Math.min(roleRequired, effectiveAssigned);
    totalLegacyAliasedStaff += aliasAssigned;

    const wageWeight = SPECIALIST_ROLES_V2[req.roleId]?.wageWeight ?? 1.25;
    estimatedWageWeightSum += effectiveAssigned * wageWeight;

    if (req.critical) {
      criticalRequired += roleRequired;
      criticalAssigned += Math.min(roleRequired, effectiveAssigned);
      if (effectiveAssigned < roleRequired) {
        missingCriticalRoleIds.push(req.roleId);
      }
    }
  }

  const overallCoveragePct = totalRequired > 0 ? Math.min(100, (totalAssignedRecognized / totalRequired) * 100) : 100;
  const criticalCoveragePct = criticalRequired > 0 ? Math.min(100, (criticalAssigned / criticalRequired) * 100) : 100;
  const throttledByCriticalGap = criticalCoveragePct < profile.minimumCriticalCoveragePct;

  // Canonical single formula: base floor 0.35 + overall share, capped by critical-role penalty if short.
  const baseFactor = 0.35 + 0.65 * (overallCoveragePct / 100);
  const criticalPenalty = throttledByCriticalGap
    ? Math.max(0.4, criticalCoveragePct / profile.minimumCriticalCoveragePct)
    : 1.0;
  const outputMultiplier = Number((baseFactor * criticalPenalty).toFixed(4));

  const explanation = throttledByCriticalGap
    ? `Throttled (${criticalCoveragePct.toFixed(1)}% critical coverage < ${profile.minimumCriticalCoveragePct}%) due to missing: ${missingCriticalRoleIds.join(', ')}.`
    : `Normal operation (${overallCoveragePct.toFixed(1)}% staffed; ${totalLegacyAliasedStaff} legacy-aliased staff preserved).`;

  return {
    businessId,
    profileSource: profile.source,
    totalRequired,
    totalAssignedRecognized,
    totalLegacyAliasedStaff,
    overallCoveragePct,
    criticalCoveragePct,
    outputMultiplier,
    synergyDoubleCounted: false,
    throttledByCriticalGap,
    missingCriticalRoleIds,
    estimatedWageWeightSum,
    explanation,
  };
}

export function evaluateSpecialistHiringAvailability(
  roleId: string,
  educationPoolAvailable: Readonly<Record<EducationWorkforceLevel, number>>,
  requestedCount: number
): { canHire: number; scarcePoolPenaltyPct: number; educationRequired: EducationWorkforceLevel } {
  const role = SPECIALIST_ROLES_V2[roleId];
  const educationRequired: EducationWorkforceLevel = role?.education ?? 'tertiary';
  const scarcity = role?.scarcityMultiplier ?? 1.0;
  const rawPool = Math.max(0, Math.floor(educationPoolAvailable[educationRequired] ?? 0));
  const effectivePool = Math.floor(rawPool / scarcity);
  const safeRequested = Math.max(0, Math.floor(requestedCount));
  return {
    canHire: Math.min(safeRequested, effectivePool),
    scarcePoolPenaltyPct: Math.round((scarcity - 1) * 100),
    educationRequired,
  };
}
