/**
 * Four-Dimensional Relationship Model & Dual-Role Types for Beyond Vigintillion.
 *
 * Strictly separates four independent relationships:
 *  1. Employment Relationship (derived from career + workforcePolicy.activeContract)
 *  2. Business Ownership Relationship (entity-specific beneficial ownership)
 *  3. Management Appointment (explicit operational management delegation)
 *  4. Executive Appointment (explicit governance/executive authority)
 *
 * Switching profile context is ALWAYS read-only; no relationship implies another.
 */

import type { ConflictRiskTier, EmploymentLifecycleState } from './policyTypes';

export type RelationshipStatus =
  | 'PENDING'
  | 'FUTURE_DATED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'TRANSFERRED'
  | 'TERMINATED';

export type DualRoleOperatingModeState =
  | 'OWNER_OPERATED'
  | 'MANAGER_APPOINTMENT_PENDING'
  | 'MANAGER_OPERATED'
  | 'MANAGER_GAP'
  | 'AUTONOMOUS';

export type ManagerKind = 'OWNER_SELF' | 'HIRED_MANAGER' | 'AI_EXECUTIVE';

export type DualRoleProfileContext = 'employee' | 'owner' | 'executive';

export type DualRoleCausalEventType =
  | 'EMPLOYMENT_ACTIVATED'
  | 'EMPLOYMENT_TERMINATED'
  | 'BUSINESS_OWNERSHIP_REGISTERED'
  | 'BUSINESS_OWNERSHIP_TRANSFERRED'
  | 'BUSINESS_OWNERSHIP_TERMINATED'
  | 'MANAGER_APPOINTMENT_REQUESTED'
  | 'MANAGER_APPOINTED'
  | 'MANAGER_APPOINTMENT_REVOKED'
  | 'EXECUTIVE_APPOINTED'
  | 'EXECUTIVE_APPOINTMENT_TERMINATED'
  | 'OPERATING_MODE_CHANGE_REQUESTED'
  | 'OPERATING_MODE_CHANGED'
  | 'COI_DISCLOSURE_SUBMITTED'
  | 'COI_ASSESSMENT_UPDATED'
  | 'COI_MITIGATION_APPLIED'
  | 'OWNER_DISTRIBUTION_APPROVED'
  | 'OWNER_DISTRIBUTION_PAID';

export interface BusinessOwnershipRecord {
  ownershipId: string;
  entityId: string;
  businessName: string;
  sectorId: string;
  beneficialOwnerId: string;
  ownershipPct: number;
  status: RelationshipStatus;
  effectiveFrom: number;
  effectiveTo: number | null;
  acquisitionValidated: boolean;
  unitsOwned: number;
  transferHistory: Array<{
    at: number;
    fromPct: number;
    toPct: number;
    note: string;
  }>;
}

export interface ManagementAppointmentRecord {
  appointmentId: string;
  entityId: string;
  managerId: string;
  managerName: string;
  managerKind: ManagerKind;
  roleTitle: string;
  authorityScope: string[];
  monthlyCompensationUsd: number;
  delegatedSpendLimitUsd: number;
  status: 'PENDING' | 'ACTIVE' | 'REVOKED' | 'RESIGNED';
  effectiveFrom: number;
  effectiveTo: number | null;
  note: string;
}

export interface ExecutiveAppointmentRecord {
  appointmentId: string;
  entityId: string;
  appointingEntityName: string;
  executiveTitle: string;
  authorityScope: string[];
  reportingTo: string;
  financialApprovalLimitUsd: number;
  status: 'FUTURE_DATED' | 'ACTIVE' | 'TERMINATED';
  effectiveFrom: number;
  effectiveTo: number | null;
  note: string;
}

export interface OperatingModeStateRecord {
  entityId: string;
  state: DualRoleOperatingModeState;
  activeManagerAppointmentId: string | null;
  pendingManagerAppointmentId: string | null;
  automationLevel: number;
  maintenanceMonthlyUsd: number;
  ownerWeeklyDirectHours: number;
  updatedAt: number;
  note: string;
}

export interface DualRoleCausalEventRecord {
  eventId: string;
  idempotencyKey: string;
  type: DualRoleCausalEventType;
  origin: 'PLAYER_ACTION' | 'POLICY_ENGINE' | 'CAUSAL_ENGINE' | 'SYNC_REPLAY';
  entityId: string | null;
  at: number;
  financialEffectUsd: 0;
  summary: string;
}

export interface ScheduleInterval {
  kind: 'EMPLOYMENT_SHIFT' | 'DIRECT_BUSINESS_LABOR' | 'GOVERNANCE_REVIEW' | 'EXECUTIVE_OVERSIGHT';
  label: string;
  entityId: string;
  startMinuteOfDay: number;
  endMinuteOfDay: number;
  dayNumber: number;
  exclusivePhysicalPresence: boolean;
}

export interface ScheduleConflictResult {
  hasConflict: boolean;
  reason: string | null;
  conflictingIntervals: Array<{ a: ScheduleInterval; b: ScheduleInterval }>;
}

export interface BusinessPortfolioEntry {
  entityId: string;
  businessName: string;
  sectorId: string;
  unitsOwned: number;
  ownershipPct: number;
  ownershipStatus: RelationshipStatus;
  effectiveFrom: number;
  operatingModeState: DualRoleOperatingModeState;
  activeManager: ManagementAppointmentRecord | null;
  pendingManager: ManagementAppointmentRecord | null;
  managerGap: boolean;
  coiTier: ConflictRiskTier | 'UNASSESSED';
  coiCaseStatus: string | null;
  coiRecusalRequired: boolean;
  monthlyRevenueEstimateUsd: number;
  distributableEstimateUsd: number;
}

export interface DualRolePermissions {
  canViewEmployeeRecords: boolean;
  canViewBusinessOwnership: boolean;
  canViewFinancialReports: boolean;
  canManageOperatingMode: boolean;
  canAppointManager: boolean;
  canRevokeManager: boolean;
  canSubmitCoiDisclosure: boolean;
  canAccessExecutiveControls: boolean;
  canAuthorizeDistribution: boolean;
  blockedByRedCoiEntityIds: string[];
}

export interface DualRoleVisibilityState {
  hasActiveEmployment: boolean;
  hasEmploymentHistory: boolean;
  employmentLifecycleState: EmploymentLifecycleState;
  hasActiveOwnership: boolean;
  hasOwnershipHistory: boolean;
  hasActiveManagementAppointment: boolean;
  hasActiveExecutiveAppointment: boolean;
  hasUnresolvedCOI: boolean;
  isDualRole: boolean;
  showEmployeeProfile: boolean;
  showOwnerProfile: boolean;
  showExecutiveProfile: boolean;
  showDualRoleSwitcher: boolean;
  defaultProfileContext: DualRoleProfileContext;
  availableContexts: DualRoleProfileContext[];
  businesses: BusinessPortfolioEntry[];
  activeExecutiveAppointments: ExecutiveAppointmentRecord[];
  permissions: DualRolePermissions;
  pendingSyncCount: number;
}
