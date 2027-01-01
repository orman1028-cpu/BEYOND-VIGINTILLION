/**
 * Canonical types for TWENTY 8 Corporate Workforce & Multiple Income Policy (Blueprint v1.0).
 * Preserves three-layer authority tagging:
 *  - CANONICAL_ECONOMIC: immutable whole-USD monetary & ledger separation rules
 *  - BLUEPRINT_POLICY: documented TWENTY 8 organizational policy rules
 *  - CONFIGURABLE_PARAM: ratifiable numeric parameters (bands, rates, schedules)
 */

export type PolicyAuthorityLayer =
  | 'CANONICAL_ECONOMIC'
  | 'STATUTORY_JURISDICTION'
  | 'TRANSITIONAL_IMPLEMENTING_REG'
  | 'BLUEPRINT_POLICY'
  | 'CONFIGURABLE_PARAM';

export type SupportedJurisdictionId = 'GLOBAL-REF' | 'ID-JKT' | 'US';

export type EmploymentContractType =
  | 'PKWTT'
  | 'PKWT'
  | 'VENDOR'
  | 'AGENCY'
  | 'CONTRACTOR';

export type EmploymentLifecycleState =
  | 'CANDIDATE'
  | 'OFFERED'
  | 'ACCEPTED'
  | 'PREHIRE'
  | 'ACTIVE'
  | 'NOTICE_PERIOD'
  | 'OFFBOARDING'
  | 'RESIGNED'
  | 'TERMINATED'
  | 'CONTRACT_ENDED'
  | 'WITHDRAWN';

export type WorkScheduleModel =
  | 'FIXED'
  | 'FLEXIBLE'
  | 'HYBRID'
  | 'FIXED_SHIFT'
  | 'ROTATING_SHIFT'
  | 'NIGHT_SHIFT';

export type PlayerLeaveType =
  | 'annual'
  | 'sick'
  | 'emergency'
  | 'personal'
  | 'maternity'
  | 'paternity'
  | 'bereavement'
  | 'unpaid'
  | 'long_rest';

export type LeaveRequestStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'TAKEN'
  | 'CANCELLED';

export type PayrollRunStatus =
  | 'OPEN'
  | 'CALCULATED'
  | 'REVIEWED'
  | 'APPROVED'
  | 'PAID'
  | 'FUNDING_FAILED'
  | 'RECONCILED'
  | 'REVERSED';

export type PerformanceDimensionId =
  | 'output_delivery'
  | 'quality'
  | 'reliability_safety'
  | 'collaboration'
  | 'competence'
  | 'values_conduct';

export type ReviewCadence = 'WEEKLY' | 'QUARTERLY' | 'ANNUAL';

export type ConflictRiskTier = 'GREEN' | 'AMBER' | 'RED';

export type ConflictCaseStatus =
  | 'SUBMITTED'
  | 'TRIAGE'
  | 'ASSESSMENT'
  | 'CLEARED'
  | 'CLEARED_WITH_CONTROLS'
  | 'RECUSAL'
  | 'PROHIBITED'
  | 'CLOSED';

export type EmployerRelationshipKind =
  | 'NONE'
  | 'VENDOR'
  | 'CUSTOMER'
  | 'PARTNER'
  | 'COMPETITOR'
  | 'GRANT_RECIPIENT';

export type OutsideBusinessRole =
  | 'PASSIVE_INVESTOR'
  | 'ACTIVE_OWNER'
  | 'DIRECTOR'
  | 'ADVISER'
  | 'OPERATOR';

export type RestaurantOperatingMode =
  | 'OWNER_OPERATED'
  | 'MANAGER_OPERATED'
  | 'AUTONOMOUS';

export type ResignationKind =
  | 'PRE_START_WITHDRAWAL'
  | 'PKWTT_RESIGNATION'
  | 'PKWT_EARLY_TERMINATION'
  | 'MUTUAL_SEPARATION';

export type EarlyReleaseStatus = 'NOT_REQUESTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface PolicyRuleCitation {
  readonly layer: PolicyAuthorityLayer;
  readonly sourceRef: string;
  readonly effectiveDate: string;
  readonly note: string;
}

export interface JurisdictionRulePack {
  readonly id: SupportedJurisdictionId;
  readonly label: string;
  readonly effectiveDate: string;
  readonly legalBasis: string;
  readonly workingHours: {
    readonly maxWeeklyHours: number;
    readonly fiveDayDailyHours: number;
    readonly fiveDayWeeklyRestDays: number;
    readonly sixDayDailyHours: number;
    readonly sixDayWeeklyRestDays: number;
    readonly breakMinutesAfter4Hours: number;
    readonly nightShiftWindowStartHour: number;
    readonly nightShiftWindowEndHour: number;
    readonly citation: PolicyRuleCitation;
  };
  readonly overtime: {
    readonly maxDailyHours: number;
    readonly maxWeeklyHours: number;
    readonly firstHourMultiplier: number;
    readonly subsequentHourMultiplier: number;
    readonly hourlyDivisor: number;
    readonly requiresWrittenOrder: boolean;
    readonly requiresEmployeeConsent: boolean;
    readonly citation: PolicyRuleCitation;
  };
  readonly contracts: {
    readonly maxPkwttProbationMonths: number;
    readonly allowPkwtProbation: boolean;
    readonly defaultNoticeDays: number;
    readonly pkwtEarlyExitLegalReviewRequired: boolean;
    readonly citation: PolicyRuleCitation;
  };
  readonly wages: {
    readonly minBaseShareOfBasePlusFixedPct: number;
    readonly defaultPayrollFrequency: 'MONTHLY';
    readonly incomeTaxRate: number;
    readonly socialContributionRate: number;
    readonly citation: PolicyRuleCitation;
  };
  readonly leave: {
    readonly annualLeaveDaysAfter12Months: number;
    readonly longRestDaysAfter5Years: number;
    readonly longRestOffsetsCurrentYearAnnualLeave: boolean;
    readonly allowNegativeBalance: boolean;
    readonly citation: PolicyRuleCitation;
  };
}

export interface EmploymentContractRecord {
  contractId: string;
  employerOfRecord: string;
  workerClass: 'DIRECT_EMPLOYEE' | 'EXTENDED_WORKFORCE';
  contractType: EmploymentContractType;
  positionTitle: string;
  jobFamily: string;
  careerLevel: number;
  departmentId: string;
  reportingManagerName: string;
  workLocation: string;
  jurisdictionId: SupportedJurisdictionId;
  scheduleModel: WorkScheduleModel;
  weeklyHours: number;
  effectiveFrom: number;
  effectiveTo: number | null;
  probationMonths: number;
  baseSalaryMonthlyUsd: number;
  fixedAllowanceMonthlyUsd: number;
  noticeDays: number;
  serviceBondActive: boolean;
  offerAcceptedAt: number | null;
  activatedAt: number | null;
  checklistVerified: {
    employerIdentified: boolean;
    contractTermsRead: boolean;
    compensationDisclosed: boolean;
    conflictPolicyAccepted: boolean;
    noticePolicyAccepted: boolean;
  };
}

export interface PlayerLeaveBalance {
  leaveType: PlayerLeaveType;
  accruedDays: number;
  usedDays: number;
  pendingDays: number;
}

export interface PlayerLeaveRequest {
  requestId: string;
  idempotencyKey: string;
  leaveType: PlayerLeaveType;
  startDateIso: string;
  endDateIso: string;
  days: number;
  reason: string;
  status: LeaveRequestStatus;
  submittedAt: number;
  decidedAt: number | null;
  approverRole: string | null;
  makerId?: string | null;
  approverId?: string | null;
  decisionNote: string;
  auditTrail: Array<{ at: number; actor: string; action: string; note: string }>;
}

export interface DigitalOvertimeOrder {
  orderId: string;
  idempotencyKey: string;
  workDateIso: string;
  hoursRequested: number;
  reason: string;
  issuedByManager: boolean;
  employeeConsented: boolean;
  managerApproved: boolean;
  calculatedHourlyWageUsd: number;
  calculatedOvertimePayUsd: number;
  status: 'DRAFT' | 'PENDING_CONSENT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'PAID';
  payrollRunId: string | null;
  createdAt: number;
  updatedAt: number;
  makerId?: string | null;
  approverId?: string | null;
  ruleCitation: string;
}

export interface PayrollRunRecord {
  runId: string;
  periodKey: string;
  idempotencyKey: string;
  jurisdictionId: SupportedJurisdictionId;
  status: PayrollRunStatus;
  baseSalaryUsd: number;
  fixedAllowanceUsd: number;
  variableAllowanceUsd: number;
  overtimePayUsd: number;
  bonusUsd: number;
  grossCashUsd: number;
  statutoryDeductionsUsd: number;
  authorizedDeductionsUsd: number;
  netPayUsd: number;
  nonCashEquityUnits: number;
  unpaidLiabilityUsd: number;
  fundingSource: 'CORPORATE_TREASURY';
  paymentReference: string | null;
  journalTransactionId: string | null;
  includedOvertimeOrderIds: string[];
  createdAt: number;
  updatedAt: number;
  makerId?: string | null;
  approverId?: string | null;
  reversalOfRunId?: string | null;
  reversedAt?: number | null;
  reversalReason?: string | null;
  note: string;
}

export interface PerformanceReviewRecord {
  reviewId: string;
  cadence: ReviewCadence;
  periodLabel: string;
  scores: Record<PerformanceDimensionId, number>;
  attendanceReliabilityScore: number;
  weightedScore: number;
  performancePointsAwarded: number;
  reviewerName: string;
  notes: string;
  createdAt: number;
}

export interface PromotionDecisionRecord {
  promotionId: string;
  fromLevel: number;
  toLevel: number;
  fromTitle: string;
  toTitle: string;
  newBaseSalaryMonthlyUsd: number;
  effectiveAt: number;
  reason: string;
  approverRole: string;
  activatesExecutiveProfile: false;
}

export interface OutsideBusinessDisclosure {
  disclosureId: string;
  idempotencyKey: string;
  entityId: string;
  entityName: string;
  industry: string;
  ownershipPct: number;
  role: OutsideBusinessRole;
  weeklyHours: number;
  employerRelation: EmployerRelationshipKind;
  hasProcurementInfluence: boolean;
  usesEmployerAssets: boolean;
  competesWithEmployer: boolean;
  proposedMitigation: string;
  submittedAt: number;
  updatedAt: number;
}

export interface ConflictCaseRecord {
  caseId: string;
  disclosureId: string;
  entityName: string;
  riskTier: ConflictRiskTier;
  status: ConflictCaseStatus;
  reasons: string[];
  recusalRequired: boolean;
  mitigationNotes: string;
  reviewerRole: string;
  reviewedAt: number | null;
  nextReviewDateIso: string;
  history: Array<{ at: number; status: ConflictCaseStatus; note: string }>;
}

export interface RestaurantOperatingConfig {
  entityId: string;
  operatingMode: RestaurantOperatingMode;
  managerMonthlyCostUsd: number;
  retainedEarningsReservePct: number;
  ownerWeeklyHours: number;
  staffingHeadcount: number;
  updatedAt: number;
}

export interface RestaurantWaterfallSnapshot {
  entityId: string;
  operatingMode: RestaurantOperatingMode;
  salesRevenueUsd: number;
  cogsUsd: number;
  staffPayrollUsd: number;
  operatingExpenseUsd: number;
  taxesAndObligationsUsd: number;
  netProfitUsd: number;
  retainedEarningsUsd: number;
  distributableProfitUsd: number;
  availableCashCapUsd?: number;
  operatingLoss?: boolean;
  ownerDistributionAuthorizedUsd: number;
}

export interface ResignationCaseRecord {
  caseId: string;
  idempotencyKey: string;
  kind: ResignationKind;
  contractType: EmploymentContractType;
  reason: string;
  submittedAt: number;
  requestedExitAt: number;
  effectiveExitAt: number;
  noticeDaysRequired: number;
  serviceBondActive: boolean;
  legalReviewRequired: boolean;
  legalReviewNote: string | null;
  earlyReleaseStatus: EarlyReleaseStatus;
  earlyReleaseDecisionNote: string | null;
  checklist: {
    handoverCompleted: boolean;
    assetsReturned: boolean;
    accessRevoked: boolean;
    finalSettlementPrepared: boolean;
  };
  finalSettlementUsd: number;
  status: 'SUBMITTED' | 'NOTICE_PERIOD' | 'LEGAL_REVIEW' | 'OFFBOARDING' | 'COMPLETED' | 'WITHDRAWN';
  preservesPrivateAssets: true;
  updatedAt: number;
}

export interface PolicyOutboxCommand {
  commandId: string;
  idempotencyKey: string;
  commandType:
    | 'WORKFORCE_OFFER_ACCEPTED'
    | 'WORKFORCE_LEAVE_REQUEST'
    | 'WORKFORCE_OVERTIME_CONSENT'
    | 'WORKFORCE_OUTSIDE_BUSINESS_DISCLOSURE'
    | 'WORKFORCE_RESIGNATION_SUBMITTED';
  payloadSummary: string;
  createdAt: number;
  syncStatus: 'PENDING_SYNC' | 'SYNCED' | 'CONFLICT';
}

export interface WorkforcePolicyState {
  version: 1;
  rulePackVersion: 'WORKFORCE-POLICY-V1';
  lifecycleState: EmploymentLifecycleState;
  activeContract: EmploymentContractRecord | null;
  contractHistory: EmploymentContractRecord[];
  leaveBalances: PlayerLeaveBalance[];
  leaveRequests: PlayerLeaveRequest[];
  overtimeOrders: DigitalOvertimeOrder[];
  payrollRuns: PayrollRunRecord[];
  payrollLiabilityUsd: number;
  performanceReviews: PerformanceReviewRecord[];
  promotionHistory: PromotionDecisionRecord[];
  disclosures: OutsideBusinessDisclosure[];
  conflictCases: ConflictCaseRecord[];
  restaurantConfigs: Record<string, RestaurantOperatingConfig>;
  resignationCases: ResignationCaseRecord[];
  outbox: PolicyOutboxCommand[];
  ownershipInterests?: import('./dualRoleTypes').BusinessOwnershipRecord[];
  managementAppointments?: import('./dualRoleTypes').ManagementAppointmentRecord[];
  executiveAppointments?: import('./dualRoleTypes').ExecutiveAppointmentRecord[];
  operatingModeRecords?: Record<string, import('./dualRoleTypes').OperatingModeStateRecord>;
  dualRoleAuditLog?: import('./dualRoleTypes').DualRoleCausalEventRecord[];
  revision?: number;
  lastUpdatedAt: number;
}

export interface PlayerEconomicIncomeSummary {
  personalSavingsUsd: number;
  employmentSalaryReceivedUsd: number;
  ownerSalaryReceivedUsd: number;
  ownerDividendReceivedUsd: number;
  ownerDrawReceivedUsd: number;
  freelanceIncomeReceivedUsd: number;
  creatorIncomeReceivedUsd: number;
  restaurantGrossRevenueUsd: number;
  restaurantDistributableProfitUsd: number;
  totalRecognizedPersonalIncomeUsd: number;
  ledgersSeparated: true;
  executiveProfileEligible: boolean;
}
