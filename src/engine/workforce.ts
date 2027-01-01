import {
  add,
  div,
  formatBN,
  fromNumber,
  gte,
  min,
  mulScalar,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP, BUSINESSES } from './data/industries';
import {
  LEGACY_ROLE_ALIASES,
  SPECIALIST_ROLES_V2,
  evaluateBusinessWorkforceOutputV2,
  evaluateSpecialistHiringAvailability,
  resolveWorkforceProfileV2,
  type BusinessWorkforceOutputV2Result,
  type SpecialistRoleDefV2,
  type WorkforceProfileV2,
  type WorkforceRoleRequirementV2,
} from './workforceProfilesV2';
import {
  getWorkforceActiveLeaveCount,
  getWorkforceAbsentCount,
  getWorkforceScheduleFactor,
} from './workforceManagement';
import type {
  BusinessState,
  EducationWorkforceLevel,
  GameState,
  SectorId,
  WorkforceMetrics,
  WorkforcePayrollSnapshot,
  WorkforceRoleMetric,
  WorkforceState,
  RequirementEvaluation,
} from './types';

export const EDUCATION_LEVEL_LABELS: Record<EducationWorkforceLevel, string> = {
  basic: 'Basic',
  vocational: 'Vocational',
  tertiary: 'Tertiary',
  advanced: 'Advanced',
};

export const JOB_ROLES: Record<
  string,
  { name: string; education: EducationWorkforceLevel; wageWeight: number }
> = {
  general_manager: { name: 'General Manager', education: 'advanced', wageWeight: 2.2 },
  branch_manager: { name: 'Branch Manager', education: 'advanced', wageWeight: 1.8 },
  operations_manager: { name: 'Operations Manager', education: 'advanced', wageWeight: 2.0 },
  kitchen_manager: { name: 'Kitchen Manager', education: 'tertiary', wageWeight: 1.5 },
  chef: { name: 'Head Chef', education: 'vocational', wageWeight: 1.3 },
  cook: { name: 'Cook', education: 'vocational', wageWeight: 1.0 },
  barista: { name: 'Barista', education: 'vocational', wageWeight: 1.0 },
  service_staff: { name: 'Service Staff', education: 'basic', wageWeight: 0.8 },
  cashier: { name: 'Cashier', education: 'basic', wageWeight: 0.85 },
  cleaner: { name: 'Cleaning Staff', education: 'basic', wageWeight: 0.7 },
  maintenance_technician: { name: 'Maintenance Technician', education: 'vocational', wageWeight: 1.15 },
  security_officer: { name: 'Security Officer', education: 'basic', wageWeight: 0.85 },
  procurement_specialist: { name: 'Procurement Specialist', education: 'tertiary', wageWeight: 1.25 },
  store_manager: { name: 'Store Manager', education: 'advanced', wageWeight: 1.8 },
  sales_associate: { name: 'Sales Associate', education: 'basic', wageWeight: 0.9 },
  stock_clerk: { name: 'Stock Clerk', education: 'basic', wageWeight: 0.8 },
  ecommerce_specialist: { name: 'E-commerce Specialist', education: 'tertiary', wageWeight: 1.35 },
  warehouse_operator: { name: 'Warehouse Operator', education: 'basic', wageWeight: 0.9 },
  logistics_manager: { name: 'Logistics Manager', education: 'advanced', wageWeight: 1.9 },
  dispatcher: { name: 'Dispatcher', education: 'vocational', wageWeight: 1.05 },
  driver: { name: 'Driver', education: 'vocational', wageWeight: 1.0 },
  fleet_technician: { name: 'Fleet Technician', education: 'vocational', wageWeight: 1.15 },
  industrial_engineer: { name: 'Industrial Engineer', education: 'tertiary', wageWeight: 1.55 },
  production_operator: { name: 'Production Operator', education: 'vocational', wageWeight: 1.0 },
  quality_controller: { name: 'Quality Controller', education: 'vocational', wageWeight: 1.15 },
  safety_officer: { name: 'Safety Officer', education: 'vocational', wageWeight: 1.2 },
  construction_worker: { name: 'Construction Worker', education: 'basic', wageWeight: 0.95 },
  architect: { name: 'Architect', education: 'tertiary', wageWeight: 1.6 },
  property_manager: { name: 'Property Manager', education: 'advanced', wageWeight: 1.75 },
  electrician: { name: 'Electrical Engineer', education: 'vocational', wageWeight: 1.25 },
  grid_operator: { name: 'Grid Operator', education: 'vocational', wageWeight: 1.15 },
  finance_manager: { name: 'Finance Manager', education: 'advanced', wageWeight: 2.0 },
  accountant: { name: 'Accountant', education: 'tertiary', wageWeight: 1.25 },
  financial_analyst: { name: 'Financial Analyst', education: 'tertiary', wageWeight: 1.45 },
  compliance_officer: { name: 'Compliance Officer', education: 'tertiary', wageWeight: 1.35 },
  customer_service: { name: 'Customer Service', education: 'basic', wageWeight: 0.9 },
  tech_lead: { name: 'Technology Lead', education: 'advanced', wageWeight: 2.2 },
  software_engineer: { name: 'Software Engineer', education: 'tertiary', wageWeight: 1.7 },
  data_scientist: { name: 'Data Scientist', education: 'advanced', wageWeight: 1.9 },
  cybersecurity_specialist: { name: 'Cybersecurity Specialist', education: 'tertiary', wageWeight: 1.7 },
  product_support: { name: 'Product Support Specialist', education: 'vocational', wageWeight: 1.0 },
  clinical_director: { name: 'Clinical Director', education: 'advanced', wageWeight: 2.3 },
  physician: { name: 'Physician', education: 'advanced', wageWeight: 2.4 },
  nurse: { name: 'Nurse', education: 'tertiary', wageWeight: 1.4 },
  pharmacist: { name: 'Pharmacist', education: 'tertiary', wageWeight: 1.5 },
  lab_technician: { name: 'Laboratory Technician', education: 'vocational', wageWeight: 1.15 },
  medical_admin: { name: 'Medical Administrator', education: 'vocational', wageWeight: 1.05 },
  aerospace_director: { name: 'Aerospace Director', education: 'advanced', wageWeight: 2.5 },
  aerospace_engineer: { name: 'Aerospace Engineer', education: 'advanced', wageWeight: 2.1 },
  pilot: { name: 'Pilot', education: 'tertiary', wageWeight: 2.0 },
  avionics_technician: { name: 'Avionics Technician', education: 'vocational', wageWeight: 1.5 },
  mission_controller: { name: 'Mission Controller', education: 'tertiary', wageWeight: 1.8 },
  safety_engineer: { name: 'Safety Engineer', education: 'tertiary', wageWeight: 1.55 },
  ...Object.fromEntries(
    Object.values(SPECIALIST_ROLES_V2).map((role) => [
      role.roleId,
      { name: role.name, education: role.education, wageWeight: role.wageWeight },
    ])
  ),
};

type RoleNeed = { roleId: string; perUnit: number; perBranch?: number };

const SECTOR_WORKFORCE_PROFILES: Record<SectorId, readonly RoleNeed[]> = {
  food: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'kitchen_manager', perUnit: 1 },
    { roleId: 'chef', perUnit: 1 },
    { roleId: 'cook', perUnit: 2 },
    { roleId: 'service_staff', perUnit: 2 },
    { roleId: 'cashier', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  retail: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'store_manager', perUnit: 1 },
    { roleId: 'sales_associate', perUnit: 2 },
    { roleId: 'cashier', perUnit: 2 },
    { roleId: 'stock_clerk', perUnit: 2 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  manufacturing: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'operations_manager', perUnit: 1 },
    { roleId: 'industrial_engineer', perUnit: 1 },
    { roleId: 'production_operator', perUnit: 4 },
    { roleId: 'quality_controller', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'safety_officer', perUnit: 1 },
    { roleId: 'procurement_specialist', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  logistics: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'logistics_manager', perUnit: 1 },
    { roleId: 'dispatcher', perUnit: 1 },
    { roleId: 'driver', perUnit: 3 },
    { roleId: 'warehouse_operator', perUnit: 2 },
    { roleId: 'fleet_technician', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  realestate: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'property_manager', perUnit: 1 },
    { roleId: 'architect', perUnit: 1 },
    { roleId: 'construction_worker', perUnit: 3 },
    { roleId: 'maintenance_technician', perUnit: 2 },
    { roleId: 'sales_associate', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  energy: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'operations_manager', perUnit: 1 },
    { roleId: 'electrician', perUnit: 2 },
    { roleId: 'grid_operator', perUnit: 2 },
    { roleId: 'safety_officer', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  finance: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'finance_manager', perUnit: 1 },
    { roleId: 'accountant', perUnit: 2 },
    { roleId: 'financial_analyst', perUnit: 2 },
    { roleId: 'compliance_officer', perUnit: 1 },
    { roleId: 'customer_service', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  tech: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'tech_lead', perUnit: 1 },
    { roleId: 'software_engineer', perUnit: 3 },
    { roleId: 'data_scientist', perUnit: 1 },
    { roleId: 'cybersecurity_specialist', perUnit: 1 },
    { roleId: 'product_support', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  healthcare: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'clinical_director', perUnit: 1 },
    { roleId: 'physician', perUnit: 2 },
    { roleId: 'nurse', perUnit: 3 },
    { roleId: 'pharmacist', perUnit: 1 },
    { roleId: 'lab_technician', perUnit: 1 },
    { roleId: 'medical_admin', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  // Phase 1 compatibility: preserves legacy Life Sciences staffing until Phase 6.
  frontier_biotech: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'clinical_director', perUnit: 1 },
    { roleId: 'physician', perUnit: 2 },
    { roleId: 'nurse', perUnit: 3 },
    { roleId: 'pharmacist', perUnit: 1 },
    { roleId: 'lab_technician', perUnit: 1 },
    { roleId: 'medical_admin', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  aerospace: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'aerospace_director', perUnit: 1 },
    { roleId: 'aerospace_engineer', perUnit: 2 },
    { roleId: 'pilot', perUnit: 1 },
    { roleId: 'avionics_technician', perUnit: 2 },
    { roleId: 'mission_controller', perUnit: 1 },
    { roleId: 'safety_engineer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  professional: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'finance_manager', perUnit: 1 },
    { roleId: 'accountant', perUnit: 2 },
    { roleId: 'financial_analyst', perUnit: 2 },
    { roleId: 'compliance_officer', perUnit: 1 },
    { roleId: 'data_scientist', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  services: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'operations_manager', perUnit: 1 },
    { roleId: 'customer_service', perUnit: 3 },
    { roleId: 'service_staff', perUnit: 2 },
    { roleId: 'sales_associate', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  utilities: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'operations_manager', perUnit: 1 },
    { roleId: 'industrial_engineer', perUnit: 1 },
    { roleId: 'grid_operator', perUnit: 2 },
    { roleId: 'maintenance_technician', perUnit: 2 },
    { roleId: 'safety_officer', perUnit: 1 },
    { roleId: 'lab_technician', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  education_media: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'tech_lead', perUnit: 1 },
    { roleId: 'ecommerce_specialist', perUnit: 1 },
    { roleId: 'product_support', perUnit: 2 },
    { roleId: 'customer_service', perUnit: 1 },
    { roleId: 'service_staff', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
};

const BUSINESS_WORKFORCE_OVERRIDES: Record<string, readonly RoleNeed[]> = {
  restaurant: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'kitchen_manager', perUnit: 1 },
    { roleId: 'chef', perUnit: 1 },
    { roleId: 'cook', perUnit: 3 },
    { roleId: 'service_staff', perUnit: 3 },
    { roleId: 'cashier', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  coffee_shop: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'barista', perUnit: 3 },
    { roleId: 'service_staff', perUnit: 1 },
    { roleId: 'cashier', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  fast_food_chain: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'kitchen_manager', perUnit: 1 },
    { roleId: 'cook', perUnit: 4 },
    { roleId: 'service_staff', perUnit: 2 },
    { roleId: 'cashier', perUnit: 2 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  bakery: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'chef', perUnit: 1 },
    { roleId: 'cook', perUnit: 3 },
    { roleId: 'production_operator', perUnit: 1 },
    { roleId: 'cashier', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  food_manufacturing: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'operations_manager', perUnit: 1 },
    { roleId: 'production_operator', perUnit: 4 },
    { roleId: 'quality_controller', perUnit: 1 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'safety_officer', perUnit: 1 },
    { roleId: 'procurement_specialist', perUnit: 1 },
    { roleId: 'warehouse_operator', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  hotel_restaurant: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'kitchen_manager', perUnit: 1 },
    { roleId: 'chef', perUnit: 2 },
    { roleId: 'cook', perUnit: 3 },
    { roleId: 'service_staff', perUnit: 4 },
    { roleId: 'cashier', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 2 },
    { roleId: 'maintenance_technician', perUnit: 1 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  convenience_store: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'store_manager', perUnit: 1 },
    { roleId: 'sales_associate', perUnit: 2 },
    { roleId: 'cashier', perUnit: 2 },
    { roleId: 'stock_clerk', perUnit: 1 },
    { roleId: 'cleaner', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  supermarket: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'store_manager', perUnit: 1 },
    { roleId: 'sales_associate', perUnit: 4 },
    { roleId: 'cashier', perUnit: 3 },
    { roleId: 'stock_clerk', perUnit: 3 },
    { roleId: 'cleaner', perUnit: 2 },
    { roleId: 'security_officer', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
  ecommerce: [
    { roleId: 'general_manager', perUnit: 1 },
    { roleId: 'ecommerce_specialist', perUnit: 2 },
    { roleId: 'warehouse_operator', perUnit: 1 },
    { roleId: 'customer_service', perUnit: 1 },
    { roleId: 'cybersecurity_specialist', perUnit: 1 },
    { roleId: 'branch_manager', perBranch: 1, perUnit: 0 },
  ],
};

const EDUCATION_ORDER: EducationWorkforceLevel[] = ['advanced', 'tertiary', 'vocational', 'basic'];

export function hasBusinessWorkforceOverride(businessId: string): boolean {
  return Boolean(BUSINESS_WORKFORCE_OVERRIDES[businessId]);
}

export function createInitialWorkforceState(): WorkforceState {
  return { assignments: {} };
}

export function getBusinessWorkforceDemand(
  businessId: string,
  businessState: BusinessState
): Record<string, BigNum> {
  const def = BUSINESS_MAP[businessId];
  if (!def || businessState.owned <= 0) return {};

  const v2Profile = resolveWorkforceProfileV2(businessId);
  const profile: ReadonlyArray<{ roleId: string; perUnit: number; perBranch?: number; perFacility?: number }> =
    v2Profile.source === 'business_archetype'
      ? v2Profile.roles
      : (BUSINESS_WORKFORCE_OVERRIDES[businessId] ?? SECTOR_WORKFORCE_PROFILES[def.sectorId]);
  const capacityFactor = Math.max(0.85, Math.min(1.5, 0.8 + def.baseCapacity / 100));
  const levelFactor = 1 + Math.max(0, businessState.level - 1) * 0.05;
  const branchCount = Math.max(1, businessState.branches);
  const facilityCount = businessState.owned > 0 ? 1 : 0;
  const demand: Record<string, BigNum> = {};

  for (const need of profile) {
    const unitRequirement = need.perUnit * businessState.owned * capacityFactor * levelFactor;
    const branchRequirement = (need.perBranch ?? 0) * Math.max(0, branchCount - 1);
    const facilityRequirement = (need.perFacility ?? 0) * facilityCount;
    const count = Math.ceil(unitRequirement) + Math.ceil(branchRequirement) + Math.ceil(facilityRequirement);
    if (count > 0) demand[need.roleId] = fromNumber(count);
  }
  return demand;
}

export function getBusinessAssignedWorkers(
  state: GameState,
  businessId: string
): Record<string, BigNum> {
  const saved = state.workforce?.assignments?.[businessId];
  if (saved) return saved;

  // Compatibility for in-memory/legacy states that predate workforce assignments.
  const existing = state.businesses[businessId];
  return existing?.owned > 0 ? getBusinessWorkforceDemand(businessId, existing) : {};
}

function sumCounts(values: ReadonlyArray<BigNum>): BigNum {
  return values.reduce((sum, value) => add(sum, value), ZERO);
}

export function getBusinessWorkforceMetrics(
  state: GameState,
  businessId: string,
  businessState?: BusinessState
): {
  requiredEmployees: BigNum;
  assignedEmployees: BigNum;
  staffingCoverage: number;
  payrollCoverage: number;
  needs: WorkforceRoleMetric[];
} {
  const targetState = businessState ?? state.businesses[businessId] ?? { owned: 0, level: 0, branches: 0 };
  const scheduleFactor = getWorkforceScheduleFactor(state, businessId);
  const baseDemand = getBusinessWorkforceDemand(businessId, targetState);
  const demand = Object.fromEntries(
    Object.entries(baseDemand).map(([roleId, required]) => [roleId, mulScalar(required, scheduleFactor)])
  );
  const assigned = getBusinessAssignedWorkers(state, businessId);
  const currentDay = Math.max(0, Math.floor((state.worldTime?.elapsedSeconds ?? 0) / 86_400));
  const consumedLegacyAliases = new Set<string>();
  const needs: WorkforceRoleMetric[] = Object.entries(demand).map(([roleId, required]) => {
    const role = JOB_ROLES[roleId];
    let assignedCount = assigned[roleId] ?? ZERO;
    for (const alias of LEGACY_ROLE_ALIASES[roleId] ?? []) {
      if (alias in demand || consumedLegacyAliases.has(alias)) continue;
      const aliasCount = assigned[alias];
      if (aliasCount && aliasCount.m > 0) {
        assignedCount = add(assignedCount, aliasCount);
        consumedLegacyAliases.add(alias);
      }
    }
    const onLeave = min(
      assignedCount,
      getWorkforceActiveLeaveCount(state, businessId, roleId, currentDay)
    );
    const availableAfterLeave = subFloorZero(assignedCount, onLeave);
    const absent = min(
      availableAfterLeave,
      getWorkforceAbsentCount(state, businessId, roleId, currentDay)
    );
    const effectiveAssigned = subFloorZero(availableAfterLeave, absent);
    return {
      roleId,
      label: role?.name ?? roleId,
      education: role?.education ?? 'basic',
      required,
      assigned: assignedCount,
      effectiveAssigned,
      onLeave,
      absent,
      missing: subFloorZero(required, assignedCount),
      wageWeight: role?.wageWeight ?? 1,
    };
  });

  const requiredEmployees = sumCounts(needs.map((need) => need.required));
  const assignedEmployees = sumCounts(needs.map((need) => need.assigned));
  const staffingCoverage = needs.length > 0
    ? Math.min(...needs.map((need) => {
        if (need.required.m <= 0) return 1;
        return Math.max(0, Math.min(1, toNumberClamped(div(need.effectiveAssigned, need.required))));
      }))
    : targetState.owned > 0 ? 0 : 1;

  const requiredWageBasis = needs.reduce(
    (sum, need) => sum + toNumberClamped(need.required) * need.wageWeight,
    0
  );
  const assignedWageBasis = needs.reduce(
    (sum, need) => sum + toNumberClamped(need.assigned) * need.wageWeight,
    0
  );
  const payrollCoverage = requiredWageBasis > 0 ? Math.max(0, assignedWageBasis / requiredWageBasis) : 0;

  return { requiredEmployees, assignedEmployees, staffingCoverage, payrollCoverage, needs };
}

export function evaluateWorkforceHiring(
  state: GameState,
  businessId: string,
  targetState: BusinessState,
  availableByEducation: Record<EducationWorkforceLevel, BigNum>
): {
  met: boolean;
  evaluation: RequirementEvaluation;
  additions: Record<string, BigNum>;
  additionalEmployees: BigNum;
} {
  const metrics = getBusinessWorkforceMetrics(state, businessId, targetState);
  const additions: Record<string, BigNum> = {};
  const requiredByEducation: Record<EducationWorkforceLevel, BigNum> = {
    basic: ZERO,
    vocational: ZERO,
    tertiary: ZERO,
    advanced: ZERO,
  };
  for (const need of metrics.needs) {
    if (need.missing.m <= 0) continue;
    additions[need.roleId] = need.missing;
    requiredByEducation[need.education] = add(requiredByEducation[need.education], need.missing);
  }

  const items = EDUCATION_ORDER.map((education) => {
    const required = requiredByEducation[education];
    const available = availableByEducation[education] ?? ZERO;
    const roleName = EDUCATION_LEVEL_LABELS[education];
    const met = gte(available, required);
    const progress = required.m <= 0
      ? 1
      : Math.max(0, Math.min(1, toNumberClamped(div(available, required))));
    return {
      requirement: { type: 'workforce_available' as const, targetId: education, value: required },
      label: `${roleName}-qualified workforce`,
      actualFormatted: formatBN(available, 'standard', { compact: true }),
      targetFormatted: formatBN(required, 'standard', { compact: true }),
      progress,
      met,
    };
  });

  return {
    met: items.every((item) => item.met),
    evaluation: { met: items.every((item) => item.met), items },
    additions,
    additionalEmployees: sumCounts(Object.values(additions)),
  };
}

export function applyWorkforceHiring(
  state: WorkforceState,
  businessId: string,
  additions: Record<string, BigNum>
): WorkforceState {
  const current = state.assignments[businessId] ?? {};
  const next = { ...current };
  for (const [roleId, count] of Object.entries(additions)) {
    if (count.m > 0) next[roleId] = add(next[roleId] ?? ZERO, count);
  }
  return { ...state, assignments: { ...state.assignments, [businessId]: next } };
}

/**
 * Attribusi terhadap payroll pool legacy, bukan upah legal. Nilai disalurkan
 * ke role berdasarkan headcount terisi dan wageWeight; upah bruto dan employer
 * on-cost tetap unknown sampai wage schedule per yurisdiksi tersedia.
 */
export function allocateLegacyWorkforcePayroll(
  state: GameState,
  payrollPoolPerSec: BigNum
): WorkforcePayrollSnapshot {
  const weightedRoles: Array<{
    businessId: string;
    roleId: string;
    roleName: string;
    assignedHeadcount: BigNum;
    wageWeight: number;
    allocationWeight: number;
  }> = [];
  let totalWeight = 0;

  for (const business of BUSINESSES) {
    const businessState = state.businesses[business.id];
    if (!businessState || businessState.owned <= 0) continue;
    const metrics = getBusinessWorkforceMetrics(state, business.id, businessState);
    for (const need of metrics.needs) {
      const activeHeadcount = gte(need.assigned, need.required) ? need.required : need.assigned;
      const count = Math.max(0, toNumberClamped(activeHeadcount));
      const wageWeight = Number.isFinite(need.wageWeight) && need.wageWeight > 0 ? need.wageWeight : 1;
      const allocationWeight = count * wageWeight;
      if (allocationWeight <= 0) continue;
      weightedRoles.push({
        businessId: business.id,
        roleId: need.roleId,
        roleName: need.label,
        assignedHeadcount: activeHeadcount,
        wageWeight,
        allocationWeight,
      });
      totalWeight += allocationWeight;
    }
  }

  let remainingPool = payrollPoolPerSec;
  let allocatedLoadedCostPerSec = ZERO;
  const roleAllocations = weightedRoles.map((role, index) => {
    const isLast = index === weightedRoles.length - 1;
    const loadedCostPerSec = isLast
      ? remainingPool
      : mulScalar(payrollPoolPerSec, role.allocationWeight / totalWeight);
    remainingPool = isLast ? ZERO : subFloorZero(remainingPool, loadedCostPerSec);
    allocatedLoadedCostPerSec = add(allocatedLoadedCostPerSec, loadedCostPerSec);
    return {
      businessId: role.businessId,
      roleId: role.roleId,
      roleName: role.roleName,
      assignedHeadcount: role.assignedHeadcount,
      wageWeight: role.wageWeight,
      loadedCostPerSec,
    };
  });

  const unallocatedPayrollPoolPerSec = weightedRoles.length ? remainingPool : payrollPoolPerSec;
  return {
    basis: 'LEGACY_REVENUE_DERIVED_POOL',
    legacyPayrollPoolPerSec: payrollPoolPerSec,
    allocatedLoadedCostPerSec,
    unallocatedPayrollPoolPerSec,
    grossWagesPerSec: null,
    employerOnCostPerSec: null,
    roleAllocations,
    warnings: [
      'Role allocations distribute the existing payroll pool; they do not assert local wage rates or statutory employer on-costs.',
      'Gross wages, employer contributions, ceilings and regional wage rules remain uncalibrated and must not be treated as zero.',
    ],
  };
}

export function computeWorkforceMetrics(
  state: GameState,
  laborForceByEducation: Record<EducationWorkforceLevel, BigNum>,
  infrastructureEmployees = ZERO,
  npcEmploymentReserve = ZERO
): WorkforceMetrics {
  const laborPools = laborForceByEducation;
  const laborForce = sumCounts(Object.values(laborPools));

  const employedByEducation: Record<EducationWorkforceLevel, BigNum> = {
    basic: ZERO,
    vocational: ZERO,
    tertiary: ZERO,
    advanced: ZERO,
  };
  let requiredEmployees = ZERO;
  let businessEmployees = ZERO;
  let coveredEmployees = ZERO;

  for (const def of BUSINESSES) {
    const businessState = state.businesses[def.id] ?? { owned: 0, level: 0, branches: 0 };
    if (businessState.owned <= 0) continue;
    const metrics = getBusinessWorkforceMetrics(state, def.id, businessState);
    requiredEmployees = add(requiredEmployees, metrics.requiredEmployees);
    businessEmployees = add(businessEmployees, metrics.assignedEmployees);
    for (const need of metrics.needs) {
      coveredEmployees = add(
        coveredEmployees,
        gte(need.effectiveAssigned, need.required) ? need.required : need.effectiveAssigned
      );
      employedByEducation[need.education] = add(
        employedByEducation[need.education],
        need.assigned
      );
    }
  }

  let infrastructureRemaining = infrastructureEmployees;
  const afterInfrastructureByEducation = {} as Record<EducationWorkforceLevel, BigNum>;
  const availableByEducation = {} as Record<EducationWorkforceLevel, BigNum>;
  let totalAfterInfrastructure = ZERO;
  for (const education of ['basic', 'vocational', 'tertiary', 'advanced'] as EducationWorkforceLevel[]) {
    const afterBusiness = subFloorZero(laborPools[education], employedByEducation[education]);
    const infrastructureUse = min(afterBusiness, infrastructureRemaining);
    const afterInfrastructure = subFloorZero(afterBusiness, infrastructureUse);
    afterInfrastructureByEducation[education] = afterInfrastructure;
    totalAfterInfrastructure = add(totalAfterInfrastructure, afterInfrastructure);
    infrastructureRemaining = subFloorZero(infrastructureRemaining, infrastructureUse);
  }

  // NPC employment is not assumed to consume only the least-qualified labor.
  // Reserve it proportionally across the remaining education pools.
  const npcEmploymentShare = totalAfterInfrastructure.m > 0
    ? Math.max(0, Math.min(1, toNumberClamped(div(npcEmploymentReserve, totalAfterInfrastructure))))
    : 0;
  let npcEmploymentUsed = ZERO;
  for (const education of ['basic', 'vocational', 'tertiary', 'advanced'] as EducationWorkforceLevel[]) {
    const afterInfrastructure = afterInfrastructureByEducation[education];
    const npcUse = mulScalar(afterInfrastructure, npcEmploymentShare);
    availableByEducation[education] = subFloorZero(afterInfrastructure, npcUse);
    npcEmploymentUsed = add(npcEmploymentUsed, npcUse);
  }

  const availableWorkers = sumCounts(Object.values(availableByEducation));
  const totalEmployed = add(add(businessEmployees, infrastructureEmployees), npcEmploymentUsed);
  const unemployed = subFloorZero(laborForce, totalEmployed);
  const coveragePct = requiredEmployees.m > 0
    ? Math.max(0, Math.min(100, toNumberClamped(div(coveredEmployees, requiredEmployees)) * 100))
    : 100;

  return {
    laborForce,
    businessEmployees,
    infrastructureEmployees,
    npcEmployees: npcEmploymentUsed,
    totalEmployed,
    unemployed,
    availableWorkers,
    availableByEducation,
    requiredEmployees,
    coveragePct,
  };
}

export function getRoleEducation(roleId: string): EducationWorkforceLevel | null {
  return JOB_ROLES[roleId]?.education ?? SPECIALIST_ROLES_V2[roleId]?.education ?? null;
}

export {
  LEGACY_ROLE_ALIASES,
  SPECIALIST_ROLES_V2,
  evaluateBusinessWorkforceOutputV2,
  evaluateSpecialistHiringAvailability,
  resolveWorkforceProfileV2,
  type BusinessWorkforceOutputV2Result,
  type SpecialistRoleDefV2,
  type WorkforceProfileV2,
  type WorkforceRoleRequirementV2,
};
