import type { BigNum, NumberFormatMode, SerializedBigNum } from './bigNum';
import type { PersonalFinanceState, SerializedPersonalFinanceState } from './finance/core';
import type { BankingState, SerializedBankingState } from './finance/banking';
import type { DigitalBankingState, SerializedDigitalBankingState } from './finance/digitalBanking';
import type { InterbankState, SerializedInterbankState } from './finance/interbank';
import type { WalletPaymentsState, SerializedWalletPaymentsState } from './finance/walletPayments';
import type { BpeEcosystemState, SerializedBpeEcosystemState } from './finance/bpeState';
import type { CorporateRegistryState, SerializedCorporateRegistryState, JurisdictionId, GateStatus } from './regulatory/types';
import type { WorldEconomyMetrics } from './worldEconomy';
import type { CausalWorldSimulationState } from './causal/types';
import type { NpcSocialState } from './npc/socialTypes';
import type { TalentAcquisitionState } from './talent/talentTypes';
import type { WorkforcePolicyState } from './workforcePolicy/policyTypes';
import type { CorporateCalendarState } from './calendar/types';
import type { UniversalInventoryState } from './inventory/types';
import type { ReserveManagementState } from './reserve/types';
import type { AssetEmpireDomainState } from '../assetEmpire/types';

export type SectorId =
  | 'food'
  | 'retail'
  | 'manufacturing'
  | 'logistics'
  | 'realestate'
  | 'finance'
  | 'tech'
  | 'energy'
  | 'healthcare'
  | 'aerospace'
  | 'professional'
  | 'services'
  | 'utilities'
  | 'education_media'
  | 'frontier_biotech';

export type EssentialServiceId =
  | 'food'
  | 'clean_water'
  | 'housing'
  | 'electricity'
  | 'sanitation'
  | 'transportation'
  | 'communications'
  | 'healthcare'
  | 'education'
  | 'public_safety'
  | 'financial_services'
  | 'logistics';

export type EssentialServiceTier = 1 | 2 | 3 | 4 | 5;
export interface EssentialServicePopulationPolicy {
  weights: Record<EssentialServiceId, number>;
  growthThresholdPct: number;
  declineThresholdPct: number;
  dailyGrowthRate: number;
  dailyDeclineRate: number;
}

export interface EssentialServiceDependency {
  serviceId: EssentialServiceId;
  unitsPerFacilityDay: number;
}

export interface EssentialServiceDef {
  id: EssentialServiceId;
  name: string;
  tier: EssentialServiceTier;
  priority: 1 | 2 | 3;
  unit: string;
  description: string;
  capacityPerFacilityDay: number;
  distributionLossPct: number;
  personnelPerFacility: number;
  personnelCostPerFacilityPerDay: BigNum;
  depreciationRatePerDay: number;
  populationDemandPer1000PerDay: number;
  businessDemandPerOwnedUnitPerDay: Partial<Record<SectorId, number>>;
  dependencies: EssentialServiceDependency[];
  reserveDays: number;
  baseCapex: BigNum;
  capexGrowth: number;
  operatingCostPerDay: BigNum;
  maintenanceCostPerDay: BigNum;
  serviceFeePerUnit: BigNum;
  publiclyFunded: boolean;
}

export interface EssentialServiceFacilityState {
  facilities: number;
  condition: number;
  reserves: number;
}

export interface PopulationLedgerState {
  cumulativeBirths: BigNum;
  cumulativeDeaths: BigNum;
  cumulativeImmigration: BigNum;
  cumulativeEmigration: BigNum;
}

export interface SerializedPopulationLedgerState {
  cumulativeBirths: SerializedBigNum;
  cumulativeDeaths: SerializedBigNum;
  cumulativeImmigration: SerializedBigNum;
  cumulativeEmigration: SerializedBigNum;
}

export interface EssentialServicesState {
  enabled: boolean;
  population: BigNum;
  populationLedger: PopulationLedgerState;
  facilities: Record<EssentialServiceId, EssentialServiceFacilityState>;
  /** NPC-owned baseline capacity, separate from facilities financed by the player. */
  baselineFacilities?: Record<EssentialServiceId, number>;
  governmentBudget: BigNum;
  /** Player-funded restricted portion of governmentBudget (zero for NPC opening reserve). */
  playerPublicTreasury?: BigNum;
  administrationCenters: number;
  taxRate: number;
}

export interface SerializedEssentialServicesState {
  enabled: boolean;
  population: SerializedBigNum;
  populationLedger?: SerializedPopulationLedgerState;
  facilities: Record<EssentialServiceId, EssentialServiceFacilityState>;
  /** Added in save schema v28; absent legacy saves are bootstrapped during migration. */
  baselineFacilities?: Record<EssentialServiceId, number>;
  governmentBudget: SerializedBigNum;
  playerPublicTreasury?: SerializedBigNum;
  administrationCenters: number;
  taxRate: number;
}

export interface EssentialServiceMetrics {
  def: EssentialServiceDef;
  /** Total operating facilities, including NPC-owned baseline facilities. */
  facilities: number;
  /** Facilities financed by the player and subject to player cash / public-budget controls. */
  playerFacilities: number;
  capacityPerDay: number;
  productionPerDay: number;
  /** Output attributable to player-financed facilities only. */
  playerProductionPerDay: number;
  /** Consumption allocated to player-financed facilities only. */
  playerConsumptionPerDay: number;
  supplyPerDay: number;
  distributionLossesPerDay: number;
  demandPerDay: number;
  populationDemandPerDay: number;
  businessDemandPerDay: number;
  infrastructureDemandPerDay: number;
  consumptionPerDay: number;
  unmetDemandPerDay: number;
  reserveUnits: number;
  reserveCapacity: number;
  reserveUsedPerDay: number;
  coveragePct: number;
  populationCoveragePct: number;
  businessCoveragePct: number;
  infrastructureCoveragePct: number;
  dependencyCoveragePct: number;
  qualityPct: number;
  conditionPct: number;
  reliabilityPct: number;
  downtimeSecondsPerDay: number;
  available: boolean;
  fundingPct: number;
  operatingCostPerSec: BigNum;
  personnelRequired: number;
  personnelCostPerSec: BigNum;
  maintenanceCostPerSec: BigNum;
  depreciationCostPerSec: BigNum;
  serviceRevenuePerSec: BigNum;
  nextFacilityCost: BigNum;
  assetValue: BigNum;
}

export interface EssentialServicesMetrics {
  enabled: boolean;
  population: BigNum;
  welfarePct: number;
  populationGrowthPerDay: BigNum;
  birthsPerDay: BigNum;
  deathsPerDay: BigNum;
  immigrationPerDay: BigNum;
  emigrationPerDay: BigNum;
  children: BigNum;
  workingAge: BigNum;
  elderly: BigNum;
  laborForce: BigNum;
  laborForceByEducation: Record<EducationWorkforceLevel, BigNum>;
  customerDemandMultiplier: BigNum;
  dependencyRatio: number;
  services: Record<EssentialServiceId, EssentialServiceMetrics>;
  businessContinuity: Record<SectorId, number>;
  worldEconomy: WorldEconomyMetrics;
  publicBudget: BigNum;
  /** Player-funded restricted portion of publicBudget included in player totalAssets. */
  playerPublicTreasury: BigNum;
  /** NPC pre-simulation fiscal buffer excluded from player net worth. */
  npcPublicReserve: BigNum;
  /** Multiplier reflecting how public tax policy affects institutional efficiency & demand. */
  taxPolicyFactor: number;
  /** Total NPC + player tax inflow to the public treasury. */
  taxRevenuePerSec: BigNum;
  /** Player-owned entity tax expense only; NPC taxes never reduce player Corp Cash. */
  playerTaxRevenuePerSec: BigNum;
  privateOperatingCostPerSec: BigNum;
  privateMaintenanceCostPerSec: BigNum;
  publicOperatingCostPerSec: BigNum;
  publicMaintenanceCostPerSec: BigNum;
  privateDepreciationCostPerSec: BigNum;
  publicDepreciationCostPerSec: BigNum;
  serviceRevenuePerSec: BigNum;
  infrastructureAssets: BigNum;
  administrationCenters: number;
  administrationPersonnelCount: number;
  administrationEfficiencyPct: number;
  permitCoveragePct: number;
  environmentalCompliancePct: number;
  landAdministrationPct: number;
  disasterReadinessPct: number;
}

export type ExecutiveAutonomy = 'manual' | 'assisted' | 'autonomous';
export type RiskAppetite = 'conservative' | 'balanced' | 'aggressive';

export interface PlayerAvatarCrop {
  x: number; // -100..100 horizontal offset percentage
  y: number; // -100..100 vertical offset percentage
  zoom: number; // 1..3 scale multiplier
}

export type PlayerAvatarUploadStatus = 'local_only' | 'pending_upload' | 'uploaded' | 'error';

export interface PlayerAvatarRef {
  kind: 'default' | 'custom';
  assetPath: string;
  mediaId?: string | null;
  crop?: PlayerAvatarCrop;
  mimeType?: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  updatedAt: number;
  uploadStatus: PlayerAvatarUploadStatus;
}

export interface PlayerProfile {
  displayName: string;
  title: string;
  biography: string;
  emblem: string;
  createdAt: number;
  updatedAt: number;
  // Additive v2 identity fields (backward-compatible with existing saves)
  avatarRef?: PlayerAvatarRef;
  customHeadline?: string;
  motto?: string;
  location?: string;
  expertiseTags?: string[];
  profileVisibility?: 'private' | 'public';
  leaderboardOptIn?: boolean;
  companyPublicName?: string;
  profileVersion?: number;
  lastSyncedRevision?: number;
  profileUpdatedOffline?: boolean;
}

export type CareerStatus = 'OFFER_PENDING' | 'ACTIVE' | 'RESIGNED' | 'LEGACY_EXEMPT';
export type FreelanceSkillId = 'analytics' | 'creative' | 'operations' | 'technology' | 'finance' | 'research' | 'customer' | 'logistics';
export type FreelanceDifficulty = 'quick' | 'standard' | 'specialist';
export type FreelanceContractStatus = 'active' | 'paused' | 'paid' | 'cancelled';
export type FreelanceFundingSource = 'client' | 'market-reserve';
export type FreelanceEscrowStatus = 'funded' | 'released' | 'refunded';
export type TxtCareerMissionId = 'daily-report' | 'skills-checkpoint';
export type TxtShiftSlotId = 'morning' | 'midday' | 'evening' | 'night' | 'flexible';

export interface FreelanceOpportunityState {
  id: string;
  templateId: string;
  clientId: string;
  clientName: string;
  title: string;
  category: string;
  skillId: FreelanceSkillId;
  sectorId: SectorId;
  description: string;
  difficulty: FreelanceDifficulty;
  workUnitsRequired: number;
  grossReward: BigNum;
  /** Versioned quote metadata; optional for backwards compatibility with schema-v21 saves. */
  pricingVersion?: number;
  platformFeeRate?: number;
  progressionMultiplier?: number;
  /** Legacy offers default to client funding. */
  fundingSource?: FreelanceFundingSource;
  demandIndex: number;
  competitionIndex: number;
  repeatClient: boolean;
  createdDay: number;
  expiresDay: number;
}

export interface FreelanceContractState extends Omit<FreelanceOpportunityState, 'id' | 'createdDay' | 'expiresDay'> {
  id: string;
  opportunityId: string;
  acceptedAt: number;
  acceptedDay: number;
  dueDay: number;
  workUnitsCompleted: number;
  escrowAmount: BigNum;
  escrowStatus: FreelanceEscrowStatus;
  status: FreelanceContractStatus;
  lastProgressDay?: number;
  pausedAtDay?: number;
  completedDay?: number;
}

export interface FreelancePayoutEntry {
  id: string;
  contractId: string;
  clientId: string;
  title: string;
  clientName: string;
  skillId: FreelanceSkillId;
  dayNumber: number;
  timestamp: number;
  grossAmount: BigNum;
  platformFee: BigNum;
  netAmount: BigNum;
  /** Actual commission rate locked at contract acceptance. */
  platformFeeRate?: number;
  qualityScore: number;
  reputationDelta: number;
  reviewRating: number;
  reviewText: string;
  onTime: boolean;
  /** Posted Financial Core transaction; absent on historical payouts. */
  financialTransactionId?: string;
}

export interface FreelanceClientState {
  id: string;
  availableBudget: BigNum;
  reservedEscrow: BigNum;
  trustScore: number;
  repeatBusinessCount: number;
  completedProjects: number;
  totalSpent: BigNum;
  lastReviewRating: number;
}

export interface FreelanceRivalState {
  id: string;
  reputation: number;
  completedProjects: number;
  averageQuality: number;
  skillExperience: number;
  lifetimeNet: BigNum;
  lastActiveDay: number;
  lastProjectTitle: string;
}

export interface FreelancePortfolioEntry {
  id: string;
  contractId: string;
  clientId: string;
  clientName: string;
  title: string;
  category: string;
  description: string;
  skillId: FreelanceSkillId;
  sectorId: SectorId;
  completedDay: number;
  qualityScore: number;
  reviewRating: number;
  reviewText: string;
  onTime: boolean;
  netAmount: BigNum;
}

export interface FreelanceMarketState {
  opportunities: FreelanceOpportunityState[];
  contracts: FreelanceContractState[];
  ledger: FreelancePayoutEntry[];
  clients: FreelanceClientState[];
  rivals: FreelanceRivalState[];
  portfolio: FreelancePortfolioEntry[];
  sectorDemand: Record<SectorId, number>;
  escrowBalance: BigNum;
  marketLiquidityReserve: BigNum;
  marketReserveLastRefillDay: number;
  marketInventoryVersion: number;
  reputation: number;
  totalProjectsCompleted: number;
  skillExperience: Record<FreelanceSkillId, number>;
  boardDay: number;
  nextContractSequence: number;
  lifetimeGross: BigNum;
  lifetimeFees: BigNum;
  lifetimeNet: BigNum;
}

export interface SerializedFreelanceMarketState extends Omit<FreelanceMarketState,
  'opportunities' | 'contracts' | 'ledger' | 'clients' | 'rivals' | 'portfolio' |
  'escrowBalance' | 'marketLiquidityReserve' | 'lifetimeGross' | 'lifetimeFees' | 'lifetimeNet'
> {
  opportunities: Array<Omit<FreelanceOpportunityState, 'grossReward'> & { grossReward: SerializedBigNum }>;
  contracts: Array<Omit<FreelanceContractState, 'grossReward' | 'escrowAmount'> & {
    grossReward: SerializedBigNum;
    escrowAmount: SerializedBigNum;
  }>;
  ledger: Array<Omit<FreelancePayoutEntry, 'grossAmount' | 'platformFee' | 'netAmount'> & {
    grossAmount: SerializedBigNum;
    platformFee: SerializedBigNum;
    netAmount: SerializedBigNum;
  }>;
  clients: Array<Omit<FreelanceClientState, 'availableBudget' | 'reservedEscrow' | 'totalSpent'> & {
    availableBudget: SerializedBigNum;
    reservedEscrow: SerializedBigNum;
    totalSpent: SerializedBigNum;
  }>;
  rivals: Array<Omit<FreelanceRivalState, 'lifetimeNet'> & { lifetimeNet: SerializedBigNum }>;
  portfolio: Array<Omit<FreelancePortfolioEntry, 'netAmount'> & { netAmount: SerializedBigNum }>;
  escrowBalance: SerializedBigNum;
  marketLiquidityReserve: SerializedBigNum;
  lifetimeGross: SerializedBigNum;
  lifetimeFees: SerializedBigNum;
  lifetimeNet: SerializedBigNum;
}

export type TxtShiftLifecycleState =
  | 'SCHEDULED'
  | 'CLOCK_IN_ELIGIBLE'
  | 'IN_PROGRESS'
  | 'ON_BREAK'
  | 'COMPLETED'
  | 'MISSED'
  | 'CANCELLED'
  | 'PENDING_RESCHEDULE'
  | 'AUTHORIZED_OFF_SCHEDULE';

export type TxtClockInEligibilityStatus =
  | 'NOT_EMPLOYED'
  | 'BEFORE_EFFECTIVE_DATE'
  | 'SHIFT_ACTIVE'
  | 'ALREADY_COMPLETED_TODAY'
  | 'NON_WORKING_DAY'
  | 'PUBLIC_HOLIDAY'
  | 'REST_INTERVAL_VIOLATION'
  | 'OVERLAPPING_SHIFT'
  | 'UPCOMING_SHIFT'
  | 'CLOCK_IN_ELIGIBLE'
  | 'SCHEDULED_SHIFT_CLOSED'
  | 'AUTHORIZED_OFF_SCHEDULE_ELIGIBLE';

export interface TxtEmploymentLifecycleTimestamps {
  /** UTC epoch ms when the employment offer was created. */
  offerCreatedAt: number | null;
  /** UTC epoch ms when the offer was delivered to Corporate Mail. */
  offerSentAt: number | null;
  /** UTC epoch ms when the player accepted the offer. */
  offerAcceptedAt: number | null;
  /** UTC epoch ms of the agreed employment effective date (independent of holiday/onboarding). */
  employmentEffectiveAt: number | null;
  /** UTC epoch ms of the scheduled onboarding session on an eligible working day. */
  onboardingScheduledAt: number | null;
  /** UTC epoch ms when onboarding was completed. */
  onboardingCompletedAt: number | null;
  /** UTC epoch ms of the first scheduled shift start. */
  firstShiftScheduledAt: number | null;
  /** UTC epoch ms of the employee's first actual clock-in. */
  firstClockInAt: number | null;
  /** UTC epoch ms of the employee's first completed shift. */
  firstShiftCompletedAt: number | null;
  /** Payroll period key (e.g. '2027-01') of the employee's first payroll period. */
  firstPayrollPeriod: string | null;
  /** UTC epoch ms when the first payroll was processed. */
  firstPayrollProcessedAt: number | null;
  /** UTC epoch ms when the first payroll was disbursed to Personal Savings. */
  firstPayrollDisbursedAt: number | null;
}

export interface TxtAuthorizedOffScheduleAssignment {
  assignmentId: string;
  employeeId: string;
  approvedBy: string;
  reason: string;
  scheduledStartUtc: number;
  scheduledEndUtc: number;
  approvedAtUtc: number;
  compensationClassification: 'REGULAR_BASE' | 'HOLIDAY_AUTHORIZED' | 'OVERTIME_AUTHORIZED' | 'ON_CALL';
  payrollTreatment: string;
  idempotencyKey: string;
  status: 'APPROVED' | 'CONSUMED' | 'CANCELLED' | 'EXPIRED';
  /** Optional work date YYYY-MM-DD for traceability. */
  workDate?: string;
}

export interface TxtShiftHistoryEntry {
  shiftInstanceId: string;
  employeeId: string | null;
  dayNumber: number;
  originalScheduledDate: string;
  completedDate: string | null;
  state: TxtShiftLifecycleState;
  slotId: TxtShiftSlotId;
  timeZone: string;
  actualClockInUtc: number | null;
  breakStartedUtc: number | null;
  breakEndedUtc: number | null;
  actualClockOutUtc: number | null;
  workedSeconds: number;
  breakSeconds: number;
  overtimeSeconds: number;
  onTime: boolean;
  isAuthorizedOffSchedule: boolean;
  offScheduleAssignmentId?: string;
  payrollAttributionPeriod: string;
}

export interface CareerShiftState {
  dayNumber: number;
  clockedInAtElapsedSeconds: number;
  onTime: boolean;
  overtimeStartedAtElapsedSeconds: number | null;
  /** Optional immutable policy snapshot; absent on legacy 5-minute shifts. */
  standardWorkSeconds?: number;
  breakDurationSeconds?: number;
  breakAfterWorkSeconds?: number;
  shiftDurationSeconds?: number;
  overtimeDurationSeconds?: number;
  /** Actual simulation timestamp when optional overtime ended early. */
  overtimeCancelledAtElapsedSeconds?: number | null;
  /** Stable unique identifier across the full shift lifecycle including cross-midnight. */
  shiftInstanceId?: string;
  /** Persistent shift lifecycle state. */
  lifecycleState?: TxtShiftLifecycleState;
  /** Original corporate ISO calendar date (YYYY-MM-DD) the shift belongs to. */
  originalScheduledDate?: string;
  /** Corporate IANA timezone frozen when the shift started. */
  timeZone?: string;
  /** Contracted shift slot active when this shift started. */
  slotId?: TxtShiftSlotId;
  /** Actual UTC instant when the employee clocked in. */
  actualClockInUtc?: number;
  /** Scheduled UTC instant of shift end (handles cross-midnight cleanly). */
  scheduledEndUtc?: number;
  /** Actual UTC instant when rest break started/ended if recorded. */
  breakStartedUtc?: number | null;
  breakEndedUtc?: number | null;
  /** True only when backed by a validated TxtAuthorizedOffScheduleAssignment. */
  isAuthorizedOffSchedule?: boolean;
  offScheduleAssignmentId?: string;
  /** Payroll attribution period ('YYYY-MM') preserved across midnight. */
  payrollAttributionPeriod?: string;
  /** True when local monotonic drift check flagged suspicious wall-clock jump. */
  requiresClockReconciliation?: boolean;
}

export interface CareerPayrollEntry {
  id: string;
  event: string;
  dayNumber: number;
  timestamp: number;
  /** Net amount credited to personal funds. */
  amount: BigNum;
  /** Posted Financial Core transaction; absent on historical payroll entries. */
  financialTransactionId?: string;
  description: string;
  /** Gross reward before modeled payroll deductions. */
  grossAmount?: BigNum;
  incomeTaxAmount?: BigNum;
  socialContributionAmount?: BigNum;
  livingCostAmount?: BigNum;
  attendanceStatus?: 'on-time' | 'late';
  overtime?: boolean;
}

export interface CareerPromotionEntry {
  level: number;
  title: string;
  dayNumber: number;
  timestamp: number;
}

export type TxtAppointmentState =
  | 'OFFER_DRAFT'
  | 'OFFER_PENDING_ACCEPTANCE'
  | 'ACCEPTANCE_PROCESSING'
  | 'ACTIVE_EMPLOYEE'
  | 'CANCELLED'
  | 'FAILED';

export interface CareerState {
  status: CareerStatus;
  /** Explicit employment appointment lifecycle state (optional for legacy saves). */
  appointmentState?: TxtAppointmentState;
  /** Permanent employee identifier generated strictly upon successful acceptance. */
  employeeId?: string | null;
  /** Distinct reference number for the employment offer document. */
  offerReferenceNumber?: string | null;
  /** Timestamp when the employment offer was issued. */
  offerIssuedAt?: number | null;
  /** Effective date timestamp set upon successful acceptance. */
  effectiveDate?: number | null;
  /** Timestamp when the employee acknowledged the acceptance declaration. */
  termsAcceptedAt?: number | null;
  /** Reporting manager name aligned with HR contract record. */
  reportingManagerName?: string | null;
  /** Simulation jurisdiction; absent in legacy saves defaults to GLOBAL-REF. */
  jurisdictionId?: string;
  /** Contracted shift window; absent in legacy saves defaults to 'morning' (07:00–09:00). */
  preferredShiftSlot?: TxtShiftSlotId;
  positionId: string;
  level: number;
  departmentId: string;
  joinedAt: number | null;
  resignedAt: number | null;
  personalSavings: BigNum;
  lifetimeCareerEarnings: BigNum;
  contributedCapital: BigNum;
  completedShifts: number;
  experiencePoints: number;
  performancePoints: number;
  lastShiftDay: number;
  /** Calendar day on which the most recently started shift was settled. */
  lastShiftCompletedCalendarDay: number;
  currentShift: CareerShiftState | null;
  dailyReportClaimedDay: number;
  skillsCheckpointClaimedDay: number;
  /** Version identifier for the immutable employment offer document. */
  offerVersion?: string;
  /** Separate canonical timestamps for each employment lifecycle transition. */
  lifecycleTimestamps?: TxtEmploymentLifecycleTimestamps;
  /** Corporate calendar date-only ISO strings ('YYYY-MM-DD') for HR scheduling. */
  employmentEffectiveDateIso?: string | null;
  onboardingDateIso?: string | null;
  firstShiftDateIso?: string | null;
  /** Last shift completion UTC instant for configurable minimum-rest enforcement. */
  lastShiftEndedAtUtc?: number | null;
  /** Authorized exceptional off-schedule assignments (never bypassed by UI labels). */
  authorizedOffScheduleAssignments?: TxtAuthorizedOffScheduleAssignment[];
  /** Completed/cancelled/missed shift ledger preserving cross-midnight continuity. */
  shiftHistory?: TxtShiftHistoryEntry[];
  /** Configured minimum rest interval override in minutes (defaults to technical default 660m). */
  minimumRestIntervalMinutes?: number | null;
  /** Optional flag indicating local wall-clock drift was detected offline. */
  clockIntegrityWarning?: string | null;
  payrollHistory: CareerPayrollEntry[];
  promotionHistory: CareerPromotionEntry[];
}

export interface SerializedCareerState {
  status: CareerStatus;
  appointmentState?: TxtAppointmentState;
  employeeId?: string | null;
  offerReferenceNumber?: string | null;
  offerIssuedAt?: number | null;
  effectiveDate?: number | null;
  termsAcceptedAt?: number | null;
  reportingManagerName?: string | null;
  /** Optional for backwards-compatible v16 saves. */
  jurisdictionId?: string;
  /** Optional for backwards-compatible v19 saves. */
  preferredShiftSlot?: TxtShiftSlotId;
  positionId: string;
  level: number;
  departmentId: string;
  joinedAt: number | null;
  resignedAt: number | null;
  personalSavings: SerializedBigNum;
  lifetimeCareerEarnings: SerializedBigNum;
  contributedCapital: SerializedBigNum;
  completedShifts: number;
  experiencePoints: number;
  performancePoints: number;
  lastShiftDay: number;
  /** Optional for backwards-compatible saves created before cross-midnight protection. */
  lastShiftCompletedCalendarDay?: number;
  currentShift: CareerShiftState | null;
  dailyReportClaimedDay: number;
  skillsCheckpointClaimedDay: number;
  offerVersion?: string;
  lifecycleTimestamps?: TxtEmploymentLifecycleTimestamps;
  employmentEffectiveDateIso?: string | null;
  onboardingDateIso?: string | null;
  firstShiftDateIso?: string | null;
  lastShiftEndedAtUtc?: number | null;
  authorizedOffScheduleAssignments?: TxtAuthorizedOffScheduleAssignment[];
  shiftHistory?: TxtShiftHistoryEntry[];
  minimumRestIntervalMinutes?: number | null;
  clockIntegrityWarning?: string | null;
  payrollHistory: Array<
    Omit<CareerPayrollEntry, 'amount' | 'grossAmount' | 'incomeTaxAmount' | 'socialContributionAmount' | 'livingCostAmount'> & {
      amount: SerializedBigNum;
      grossAmount?: SerializedBigNum;
      incomeTaxAmount?: SerializedBigNum;
      socialContributionAmount?: SerializedBigNum;
      livingCostAmount?: SerializedBigNum;
    }
  >;
  promotionHistory: CareerPromotionEntry[];
}

export type TalentTierId =
  | 'basic'
  | 'standard'
  | 'skilled'
  | 'professional'
  | 'senior'
  | 'elite'
  | 'mythic'
  | 'platinum';

export type ExecutiveDeploymentStatus = 'pending' | 'active' | 'suspended' | 'ended';

export interface ExecutiveTraits {
  competence: number;
  leadership: number;
  integrity: number;
  loyalty: number;
  adaptability: number;
  riskTolerance: number;
  strategicIntelligence: number;
}

export interface ExecutiveCandidate {
  id: string;
  /** Shared rarity classification. Optional only for legacy save compatibility. */
  tierId?: TalentTierId;
  name: string;
  roleId: string;
  title: string;
  specialization: string;
  background: string;
  personality: string;
  experienceYears: number;
  traits: ExecutiveTraits;
  salaryRatio: number;
}

export interface ExecutiveAppointment extends ExecutiveCandidate {
  autonomy: ExecutiveAutonomy;
  /** Deployment is distinct from appointment and delegation mode. */
  deploymentStatus?: ExecutiveDeploymentStatus;
  deploymentReason?: string;
  deployedAt?: number;
  appointedAt: number;
  lastReviewedAt: number;
}

export interface ExecutiveGovernance {
  riskAppetite: RiskAppetite;
  autonomyEnabled: boolean;
  maximumPayrollSharePct: number;
  delegatedCapitalLimitPct: number;
  requireBoardApprovalForMajorDecisions: boolean;
}

export interface ExecutiveDecisionLog {
  id: string;
  timestamp: number;
  category: string;
  message: string;
  appointmentId?: string;
  roleId?: string;
  domain?: string;
  actionType?: string;
  executionStatus?: 'proposed' | 'executed' | 'deferred' | 'rejected' | 'rolled_back';
  simulationSeconds?: number;
  idempotencyKey?: string;
  transactionRefs?: string[];
  affectedModules?: string[];
}

export interface OrganizationState {
  appointments: ExecutiveAppointment[];
  candidatePool: ExecutiveCandidate[];
  candidateGenerations: Record<string, number>;
  successionPlans: Record<string, string>;
  formerExecutives: Array<ExecutiveAppointment & { departedAt: number; reason: string }>;
  governance: ExecutiveGovernance;
  decisionLog: ExecutiveDecisionLog[];
  simulatedSeconds: number;
  nextDecisionAtSeconds: number;
}

export type NavTab =
  | 'dashboard'
  | 'career'
  | 'freelance'
  | 'creator-economy'
  | 'profile'
  | 'organization'
  | 'workforce'
  | 'empire'
  | 'operations'
  | 'inventory'
  | 'asset-empire'
  | 'corporate'
  | 'banking'
  | 'industries'
  | 'upgrades'
  | 'expansion'
  | 'prestige'
  | 'achievements'
  | 'statistics'
  | 'leaderboard'
  | 'settings'
  | 'infrastructure'
  | 'map'
  | 'markets'
  | 'global-corporate'
  | 'taxonomy'
  | 'research'
  | 'shop'
  | 'inbox'
  | 'gifts'
  | 'npc-contacts';

export type CurrencyDisplay = 'USD' | 'CRD' | 'GLD';
export type ThemeMode = 'amoled';
export type AnimationQuality = 'high' | 'reduced';

export type RequirementType =
  | 'business_owned'
  | 'business_level'
  | 'sector_unlocked'
  | 'sector_owned_count'
  | 'sector_count'
  | 'company_count_at_level'
  | 'total_assets'
  | 'net_income'
  | 'lifetime_earned'
  | 'total_clicks'
  | 'industry_level'
  | 'previous_upgrade'
  | 'expansion_owned'
  | 'prestige_count'
  | 'subsidiary_count'
  | 'credit_rating'
  | 'acquisition_owned'
  | 'total_branches'
  | 'operating_positive'
  | 'workforce_available'
  | 'research_completed'
  | 'research_node_completed'
  | 'active_supply_chains'
  | 'essential_service_facilities'
  | 'executive_appointments'
  | 'player_market_listings'
  | 'market_trades'
  | 'cross_border_invoices'
  | 'cross_border_settlements'
  | 'workforce_headcount'
  | 'workforce_maturity_tier'
  | 'workforce_training_programs'
  | 'workforce_retention_pct'
  | 'workforce_compliance_score'
  | 'workforce_zero_incidents_days'
  | 'workforce_global_talent'
  | 'workforce_payroll_settled_runs'
  | 'workforce_excellence_score'
  | 'essential_welfare_pct'
  | 'essential_admin_efficiency_pct'
  | 'essential_healthy_services';

export interface Requirement {
  type: RequirementType;
  targetId?: string;
  value: number | BigNum;
  label?: string;
}

export interface EvaluatedRequirement {
  requirement: Requirement;
  label: string;
  actualFormatted: string;
  targetFormatted: string;
  progress: number;
  met: boolean;
}

export interface RequirementEvaluation {
  met: boolean;
  items: EvaluatedRequirement[];
}

export type EducationWorkforceLevel = 'basic' | 'vocational' | 'tertiary' | 'advanced';

export interface WorkforceState {
  assignments: Record<string, Record<string, BigNum>>;
}

export interface SerializedWorkforceState {
  assignments: Record<string, Record<string, SerializedBigNum>>;
}

export type WorkforceLeaveType =
  | 'annual'
  | 'sick'
  | 'menstrual'
  | 'maternity'
  | 'extended_maternity'
  | 'miscarriage'
  | 'spousal_birth'
  | 'parental'
  | 'family'
  | 'long_service'
  | 'unpaid';
export type WorkforceLeaveStatus = 'pending' | 'approved' | 'rejected';
export type WorkforceAttendanceStatus = 'present' | 'absent';

export interface WorkforceBusinessSchedule {
  shiftsPerDay: 1 | 2 | 3;
  workDaysPerWeek: 5 | 6 | 7;
  hoursPerShift: number;
  shiftStartHour: number;
  /** Indonesia's six-day pattern uses one shorter day to remain within 40 weekly hours. */
  shortDayHours?: number;
  jurisdictionId?: string;
}

export interface WorkforceRequisition {
  id: string;
  businessId: string;
  roleId: string;
  requestedHeadcount: BigNum;
  filledHeadcount: BigNum;
  priority: 'normal' | 'high' | 'critical';
  status: 'open' | 'filled' | 'cancelled';
  createdDay: number;
  createdAt: number;
}

export interface WorkforceLeaveRequest {
  id: string;
  businessId: string;
  roleId: string;
  type: WorkforceLeaveType;
  employeeCount: BigNum;
  startDay: number;
  durationDays: number;
  status: WorkforceLeaveStatus;
  protectionLevel?: 'protected_statutory' | 'optional';
  continuousSickMonths?: number;
  payFactorPct?: number;
  evidenceReference?: string;
  rejectionReason?: string;
  createdAt: number;
  decidedAt?: number;
}

export interface WorkforceAttendanceEntry {
  id: string;
  businessId: string;
  roleId: string;
  day: number;
  employeeCount: BigNum;
  status: WorkforceAttendanceStatus;
  recordedAt: number;
}

export interface WorkforceEmploymentCohort {
  id: string;
  businessId: string;
  roleId: string;
  employeeCount: BigNum;
  startedDay: number;
  tenureVerified: boolean;
  evidenceReference?: string;
}

export interface SerializedWorkforceEmploymentCohort extends Omit<WorkforceEmploymentCohort, 'employeeCount'> {
  employeeCount: SerializedBigNum;
}

export interface WorkforceWageContract {
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
  updatedAt: number;
}

export interface SerializedWorkforceWageContract extends Omit<WorkforceWageContract, 'monthlyBaseWage' | 'monthlyFixedAllowances' | 'monthlyVariableAllowances'> {
  monthlyBaseWage: SerializedBigNum;
  monthlyFixedAllowances: SerializedBigNum;
  monthlyVariableAllowances: SerializedBigNum;
}

export interface WorkforceOvertimeEntry {
  id: string;
  businessId: string;
  roleId: string;
  day: number;
  weekIndex: number;
  employeeCount: BigNum;
  hours: number;
  employerOrderReference: string;
  employeeConsent: true;
  hourlyWageBasis: BigNum;
  grossAmount: BigNum;
  createdAt: number;
  employeeId?: string;
  monthlyPayrollRunId?: string;
  paidAt?: number;
}

export interface SerializedWorkforceOvertimeEntry extends Omit<WorkforceOvertimeEntry, 'employeeCount' | 'hourlyWageBasis' | 'grossAmount'> {
  employeeCount: SerializedBigNum;
  hourlyWageBasis: SerializedBigNum;
  grossAmount: SerializedBigNum;
}

export interface WorkforceRestBreakEntry {
  id: string;
  businessId: string;
  roleId: string;
  day: number;
  employeeCount: BigNum;
  continuousWorkMinutes: number;
  breakMinutes: number;
  recordedAt: number;
}

export interface SerializedWorkforceRestBreakEntry extends Omit<WorkforceRestBreakEntry, 'employeeCount'> {
  employeeCount: SerializedBigNum;
}

export interface WorkforcePayrollLedgerEntry {
  id: string;
  type: 'overtime_accrual' | 'overtime_payment';
  businessId: string;
  roleId: string;
  overtimeEntryIds: string[];
  amount: BigNum;
  postedAt: number;
  reference: string;
}

export interface SerializedWorkforcePayrollLedgerEntry extends Omit<WorkforcePayrollLedgerEntry, 'amount'> {
  amount: SerializedBigNum;
}

export interface WorkforceLegalComplianceState {
  employmentCohorts: WorkforceEmploymentCohort[];
  wageContracts: Record<string, WorkforceWageContract>;
  overtimeEntries: WorkforceOvertimeEntry[];
  restBreakEntries: WorkforceRestBreakEntry[];
  payrollLedger: WorkforcePayrollLedgerEntry[];
  payrollPayable: BigNum;
  nextEmploymentSequence: number;
  nextOvertimeSequence: number;
  nextBreakSequence: number;
  nextPayrollSequence: number;
  payrollPolicies?: Record<string, WorkforcePayrollBusinessPolicy>;
  payrollWageTemplates?: Record<string, WorkforcePayrollWageTemplate>;
  employees?: WorkforceEmployeeRecord[];
  employmentContracts?: WorkforceEmploymentContract[];
  timeEntries?: WorkforceTimeEntry[];
  monthlyPayrollRuns?: WorkforceMonthlyPayrollRun[];
  monthlyNetPayable?: BigNum;
  pph21Payable?: BigNum;
  bpjsPayable?: BigNum;
  nextEmployeeSequence?: number;
  nextContractSequence?: number;
  nextTimeEntrySequence?: number;
  nextMonthlyPayrollSequence?: number;
}

export interface SerializedWorkforceLegalComplianceState {
  employmentCohorts: SerializedWorkforceEmploymentCohort[];
  wageContracts: Record<string, SerializedWorkforceWageContract>;
  overtimeEntries: SerializedWorkforceOvertimeEntry[];
  restBreakEntries: SerializedWorkforceRestBreakEntry[];
  payrollLedger: SerializedWorkforcePayrollLedgerEntry[];
  payrollPayable: SerializedBigNum;
  nextEmploymentSequence: number;
  nextOvertimeSequence: number;
  nextBreakSequence: number;
  nextPayrollSequence: number;
  payrollPolicies?: Record<string, SerializedWorkforcePayrollBusinessPolicy>;
  payrollWageTemplates?: Record<string, SerializedWorkforcePayrollWageTemplate>;
  employees?: WorkforceEmployeeRecord[];
  employmentContracts?: SerializedWorkforceEmploymentContract[];
  timeEntries?: WorkforceTimeEntry[];
  monthlyPayrollRuns?: SerializedWorkforceMonthlyPayrollRun[];
  monthlyNetPayable?: SerializedBigNum;
  pph21Payable?: SerializedBigNum;
  bpjsPayable?: SerializedBigNum;
  nextEmployeeSequence?: number;
  nextContractSequence?: number;
  nextTimeEntrySequence?: number;
  nextMonthlyPayrollSequence?: number;
}

export type WorkforceEmployeeStatus = 'active' | 'terminated';
export type WorkforceEmploymentContractType = 'PKWT' | 'PKWTT';
export type WorkforceTaxCategory = 'A' | 'B' | 'C';
export type WorkforceJkkRiskClass = 'very_low' | 'low' | 'medium' | 'high' | 'very_high';
export type WorkforceTimeEntryStatus = 'open' | 'worked' | 'paid_absence' | 'unpaid_absence';
export type WorkforcePayrollSettlementKind = 'net_pay' | 'pph21' | 'bpjs';

export interface WorkforcePayrollBusinessPolicy {
  regionCode: string;
  minimumWageMonthly: BigNum;
  minimumWageYear: number;
  bpjsKesehatanWageCapMonthly: BigNum;
  bpjsPensionWageCapMonthly: BigNum;
  bpjsCapsReference: string;
  isMicroOrSmallBusiness: boolean;
  fxIdrPerFunctionalUnit: number;
  fxReference: string;
  fxEffectiveAt: number;
  jkkRiskClass: WorkforceJkkRiskClass;
  fullPayrollEnabled: boolean;
}

export interface SerializedWorkforcePayrollBusinessPolicy extends Omit<WorkforcePayrollBusinessPolicy, 'minimumWageMonthly' | 'bpjsKesehatanWageCapMonthly' | 'bpjsPensionWageCapMonthly'> {
  minimumWageMonthly: SerializedBigNum;
  bpjsKesehatanWageCapMonthly: SerializedBigNum;
  bpjsPensionWageCapMonthly: SerializedBigNum;
}

export interface WorkforcePayrollWageTemplate {
  businessId: string;
  roleId: string;
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
  taxCategory: WorkforceTaxCategory;
  ptkpAnnual: BigNum;
  updatedAt: number;
}

export interface SerializedWorkforcePayrollWageTemplate extends Omit<WorkforcePayrollWageTemplate, 'monthlyBaseWage' | 'monthlyFixedAllowances' | 'monthlyVariableAllowances' | 'ptkpAnnual'> {
  monthlyBaseWage: SerializedBigNum;
  monthlyFixedAllowances: SerializedBigNum;
  monthlyVariableAllowances: SerializedBigNum;
  ptkpAnnual: SerializedBigNum;
}

export interface WorkforceEmployeeRecord {
  id: string;
  employeeNumber: string;
  fullName: string;
  businessId: string;
  roleId: string;
  status: WorkforceEmployeeStatus;
  hireDay: number;
  terminationDay?: number;
  terminationReference?: string;
  taxCategory: WorkforceTaxCategory;
  ptkpAnnual: BigNum;
  bpjsKesehatanEnrolled: boolean;
  bpjsKetenagakerjaanEnrolled: boolean;
  createdAt: number;
}

export interface WorkforceEmploymentContract {
  id: string;
  employeeId: string;
  type: WorkforceEmploymentContractType;
  roleTitle: string;
  workplace: string;
  startDay: number;
  endDay?: number;
  pkwtReason?: 'project' | 'seasonal' | 'temporary' | 'new_product';
  probationMonths: number;
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
  writtenContractReference: string;
  employerSignatureReference: string;
  employeeSignatureReference: string;
  signedAt: number;
}

export interface SerializedWorkforceEmploymentContract extends Omit<WorkforceEmploymentContract, 'monthlyBaseWage' | 'monthlyFixedAllowances' | 'monthlyVariableAllowances'> {
  monthlyBaseWage: SerializedBigNum;
  monthlyFixedAllowances: SerializedBigNum;
  monthlyVariableAllowances: SerializedBigNum;
}

export interface WorkforceTimeEntry {
  id: string;
  employeeId: string;
  businessId: string;
  periodKey: string;
  day: number;
  status: WorkforceTimeEntryStatus;
  clockInElapsedSeconds?: number;
  clockOutElapsedSeconds?: number;
  breakMinutes: number;
  workedMinutes: number;
  absenceReference?: string;
  recordedAt: number;
}

export interface WorkforcePayrollRunLine {
  id: string;
  businessId: string;
  roleId: string;
  employeeId?: string;
  workerCount: BigNum;
  monthlyGrossPerWorker: BigNum;
  pph21PerWorker: BigNum;
  jknEmployeePerWorker: BigNum;
  jhtEmployeePerWorker: BigNum;
  jpEmployeePerWorker: BigNum;
  netPayPerWorker: BigNum;
  ptkpAnnualPerWorker: BigNum;
  jknEmployerPerWorker: BigNum;
  jhtEmployerPerWorker: BigNum;
  jpEmployerPerWorker: BigNum;
  jkkEmployerPerWorker: BigNum;
  jkmEmployerPerWorker: BigNum;
}

export interface SerializedWorkforcePayrollRunLine extends Omit<WorkforcePayrollRunLine,
  'workerCount' | 'monthlyGrossPerWorker' | 'pph21PerWorker' | 'jknEmployeePerWorker' |
  'jhtEmployeePerWorker' | 'jpEmployeePerWorker' | 'netPayPerWorker' | 'ptkpAnnualPerWorker' |
  'jknEmployerPerWorker' | 'jhtEmployerPerWorker' | 'jpEmployerPerWorker' |
  'jkkEmployerPerWorker' | 'jkmEmployerPerWorker'> {
  workerCount: SerializedBigNum;
  monthlyGrossPerWorker: SerializedBigNum;
  pph21PerWorker: SerializedBigNum;
  jknEmployeePerWorker: SerializedBigNum;
  jhtEmployeePerWorker: SerializedBigNum;
  jpEmployeePerWorker: SerializedBigNum;
  netPayPerWorker: SerializedBigNum;
  ptkpAnnualPerWorker: SerializedBigNum;
  jknEmployerPerWorker: SerializedBigNum;
  jhtEmployerPerWorker: SerializedBigNum;
  jpEmployerPerWorker: SerializedBigNum;
  jkkEmployerPerWorker: SerializedBigNum;
  jkmEmployerPerWorker: SerializedBigNum;
}

export interface WorkforceMonthlyPayrollRun {
  id: string;
  businessId: string;
  periodKey: string;
  createdAt: number;
  functionalCurrency: string;
  fxIdrPerFunctionalUnit: number;
  lines: WorkforcePayrollRunLine[];
  grossWages: BigNum;
  pph21Withheld: BigNum;
  employeeBpjsContributions: BigNum;
  netPayable: BigNum;
  employerBpjsContributions: BigNum;
  totalEmployerCost: BigNum;
  netPaidAt?: number;
  pph21RemittedAt?: number;
  bpjsRemittedAt?: number;
}

export interface SerializedWorkforceMonthlyPayrollRun extends Omit<WorkforceMonthlyPayrollRun,
  'lines' | 'grossWages' | 'pph21Withheld' | 'employeeBpjsContributions' | 'netPayable' |
  'employerBpjsContributions' | 'totalEmployerCost'> {
  lines: SerializedWorkforcePayrollRunLine[];
  grossWages: SerializedBigNum;
  pph21Withheld: SerializedBigNum;
  employeeBpjsContributions: SerializedBigNum;
  netPayable: SerializedBigNum;
  employerBpjsContributions: SerializedBigNum;
  totalEmployerCost: SerializedBigNum;
}

export type WorkforceRecruitmentStrategy =
  | 'bulk'
  | 'selective'
  | 'executive_search'
  | 'graduate'
  | 'internal_promotion'
  | 'global_talent';

export type WorkforceCandidateStage =
  | 'sourced'
  | 'assessed'
  | 'interviewed'
  | 'offered'
  | 'hired'
  | 'rejected'
  | 'poached';

export interface WorkforceCandidateAttributes {
  education: number;
  technicalSkills: number;
  experience: number;
  leadership: number;
  adaptability: number;
  productivity: number;
  loyalty: number;
  salaryExpectation: number;
  ambition: number;
}

export interface WorkforceCandidate {
  id: string;
  /** Shop source reference keeps paid workforce-scout fulfillment idempotent. */
  sourcePurchaseId?: string;
  /** Same eight-tier registry as executive and management recruitment. */
  tierId?: TalentTierId;
  fullName: string;
  businessId: string;
  roleId: string;
  strategy: WorkforceRecruitmentStrategy;
  stage: WorkforceCandidateStage;
  attributes: WorkforceCandidateAttributes;
  assessmentScore?: number;
  interviewScore?: number;
  offeredSalaryMult?: number;
  estimatedHireCost: number;
  rivalPoachRisk: number;
  createdDay: number;
}

export type WorkforceStrategyId =
  | 'lean_workforce'
  | 'talent_premium'
  | 'talent_development'
  | 'automation_first'
  | 'flexible_workforce'
  | 'employee_retention'
  | 'safety_first'
  | 'global_talent'
  | 'high_performance';

export type WorkforceTrainingProgramId =
  | 'corporate_academy'
  | 'technical_center'
  | 'leadership_dev'
  | 'research_fellowship'
  | 'certification_program'
  | 'executive_dev';

export type WorkforceBenefitsTier = 'statutory_only' | 'standard' | 'competitive' | 'executive';

export interface WorkforceTransferEntry {
  id: string;
  fromBusinessId: string;
  toBusinessId: string;
  roleId: string;
  employeeCount: BigNum;
  day: number;
  reason: string;
  createdAt: number;
}

export interface SerializedWorkforceTransferEntry extends Omit<WorkforceTransferEntry, 'employeeCount'> {
  employeeCount: SerializedBigNum;
}

export interface WorkforceTrainingRecord {
  id: string;
  programId: WorkforceTrainingProgramId;
  businessId: string;
  roleId?: string;
  /** Shop purchase reference makes a purchased training activation replay-safe. */
  sourcePurchaseId?: string;
  level: number;
  completedDay: number;
  cost: BigNum;
}

export interface SerializedWorkforceTrainingRecord extends Omit<WorkforceTrainingRecord, 'cost'> {
  cost: SerializedBigNum;
}

export interface WorkforcePerformanceReview {
  id: string;
  businessId: string;
  roleId: string;
  day: number;
  kpiScore: number;
  rating: 'needs_improvement' | 'meets' | 'exceeds' | 'outstanding';
  promotionEligible: boolean;
  notes: string;
}

export interface WorkforcePromotionRecord {
  id: string;
  businessId: string;
  fromRoleId: string;
  toRoleId: string;
  gradeLevel: number;
  day: number;
  salaryBandMult: number;
}

export interface WorkforceIncidentRecord {
  id: string;
  businessId: string;
  severity: 'minor' | 'moderate' | 'critical';
  title: string;
  day: number;
  status: 'open' | 'investigating' | 'resolved';
  resolution?: string;
}

export interface WorkforceGrievanceRecord {
  id: string;
  businessId: string;
  category: 'wage' | 'overtime' | 'leave' | 'safety' | 'promotion' | 'conduct';
  summary: string;
  day: number;
  status: 'open' | 'mediating' | 'resolved';
  resolution?: string;
}

export interface WorkforceUnionState {
  represented: boolean;
  collectiveBargainingActive: boolean;
  lastNegotiationDay: number;
  agreementSatisfactionPct: number;
  activeDispute: boolean;
  disputeTopic?: string;
}

export interface WorkforceAuditEntry {
  id: string;
  day: number;
  category:
    | 'policy'
    | 'recruitment'
    | 'leave'
    | 'transfer'
    | 'compensation'
    | 'development'
    | 'wellbeing'
    | 'relations'
    | 'strategy'
    | 'compliance';
  summary: string;
  businessId?: string;
  timestamp: number;
}

export interface WorkforceEnterpriseState {
  recruitmentStrategy: WorkforceRecruitmentStrategy;
  candidates: WorkforceCandidate[];
  transfers: WorkforceTransferEntry[];
  activeStrategies: WorkforceStrategyId[];
  benefitsTier: WorkforceBenefitsTier;
  bonusPoolPct: number;
  salaryBandMults: Record<string, number>;
  roleGrades: Record<string, number>;
  trainingPrograms: WorkforceTrainingRecord[];
  performanceReviews: WorkforcePerformanceReview[];
  promotions: WorkforcePromotionRecord[];
  incidents: WorkforceIncidentRecord[];
  grievances: WorkforceGrievanceRecord[];
  union: WorkforceUnionState;
  lastIncidentDay: number;
  companyPolicyNotes: {
    multiJurisdictionMode: 'ID_PRIMARY' | 'GLOBAL_BASELINE';
    collectiveHolidayExcludesAnnual: boolean;
    strictProtectedLeaveGuard: boolean;
    overtimeApprovalRequired: boolean;
  };
  auditLog: WorkforceAuditEntry[];
  nextCandidateSequence: number;
  nextTransferSequence: number;
  nextTrainingSequence: number;
  nextReviewSequence: number;
  nextPromotionSequence: number;
  nextIncidentSequence: number;
  nextGrievanceSequence: number;
  nextAuditSequence: number;
}

export interface SerializedWorkforceEnterpriseState extends Omit<WorkforceEnterpriseState, 'transfers' | 'trainingPrograms'> {
  transfers: SerializedWorkforceTransferEntry[];
  trainingPrograms: SerializedWorkforceTrainingRecord[];
}

export interface WorkforceManagementState {
  schedules: Record<string, WorkforceBusinessSchedule>;
  requisitions: WorkforceRequisition[];
  leaveRequests: WorkforceLeaveRequest[];
  attendanceEntries: WorkforceAttendanceEntry[];
  legalCompliance?: WorkforceLegalComplianceState;
  enterprise?: WorkforceEnterpriseState;
  nextRequisitionSequence: number;
  nextLeaveSequence: number;
}

export interface SerializedWorkforceRequisition {
  id: string;
  businessId: string;
  roleId: string;
  requestedHeadcount: SerializedBigNum;
  filledHeadcount: SerializedBigNum;
  priority: 'normal' | 'high' | 'critical';
  status: 'open' | 'filled' | 'cancelled';
  createdDay: number;
  createdAt: number;
}

export interface SerializedWorkforceLeaveRequest {
  id: string;
  businessId: string;
  roleId: string;
  type: WorkforceLeaveType;
  employeeCount: SerializedBigNum;
  startDay: number;
  durationDays: number;
  status: WorkforceLeaveStatus;
  protectionLevel?: 'protected_statutory' | 'optional';
  continuousSickMonths?: number;
  payFactorPct?: number;
  evidenceReference?: string;
  rejectionReason?: string;
  createdAt: number;
  decidedAt?: number;
}

export interface SerializedWorkforceAttendanceEntry {
  id: string;
  businessId: string;
  roleId: string;
  day: number;
  employeeCount: SerializedBigNum;
  status: WorkforceAttendanceStatus;
  recordedAt: number;
}

export interface SerializedWorkforceManagementState {
  schedules: Record<string, WorkforceBusinessSchedule>;
  requisitions: SerializedWorkforceRequisition[];
  leaveRequests: SerializedWorkforceLeaveRequest[];
  attendanceEntries: SerializedWorkforceAttendanceEntry[];
  legalCompliance?: SerializedWorkforceLegalComplianceState;
  enterprise?: SerializedWorkforceEnterpriseState;
  nextRequisitionSequence: number;
  nextLeaveSequence: number;
}

export interface WorkforceRoleMetric {
  roleId: string;
  label: string;
  education: EducationWorkforceLevel;
  required: BigNum;
  assigned: BigNum;
  effectiveAssigned: BigNum;
  onLeave: BigNum;
  absent: BigNum;
  missing: BigNum;
  wageWeight: number;
}

export interface WorkforceMetrics {
  laborForce: BigNum;
  businessEmployees: BigNum;
  infrastructureEmployees: BigNum;
  /** Aggregate NPC jobs reserved from the available hiring pool. */
  npcEmployees?: BigNum;
  totalEmployed: BigNum;
  unemployed: BigNum;
  availableWorkers: BigNum;
  availableByEducation: Record<EducationWorkforceLevel, BigNum>;
  requiredEmployees: BigNum;
  coveragePct: number;
}

export interface WorkforcePayrollRoleAllocation {
  businessId: string;
  roleId: string;
  roleName: string;
  assignedHeadcount: BigNum;
  wageWeight: number;
  loadedCostPerSec: BigNum;
}

export interface WorkforcePayrollSnapshot {
  basis: 'LEGACY_REVENUE_DERIVED_POOL';
  legacyPayrollPoolPerSec: BigNum;
  allocatedLoadedCostPerSec: BigNum;
  unallocatedPayrollPoolPerSec: BigNum;
  grossWagesPerSec: BigNum | null;
  employerOnCostPerSec: BigNum | null;
  roleAllocations: WorkforcePayrollRoleAllocation[];
  warnings: string[];
}

export interface SectorSynergy {
  targetSector: SectorId | 'all';
  kind: 'revenue_mult' | 'expense_reduction' | 'capacity_mult' | 'click_mult' | 'valuation_mult';
  perLevelBonus: number;
  description: string;
}

export interface SectorDef {
  id: SectorId;
  order: number;
  /** Stable progression order; displayOrder controls catalog presentation only. */
  displayOrder: number;
  name: string;
  shortName: string;
  tier: 'terrestrial' | 'global' | 'orbital';
  description: string;
  dependencies: SectorId[];
  unlockRequirements: Requirement[];
  synergies: SectorSynergy[];
}

export interface BusinessDef {
  id: string;
  sectorId: SectorId;
  name: string;
  description: string;
  baseCost: BigNum;
  costGrowth: number;
  baseRevenue: BigNum;
  baseExpenses: BigNum;
  baseAssetValue: BigNum;
  baseBranchCost: BigNum;
  branchCostGrowth: number;
  levelCostBase: BigNum;
  levelCostGrowth: number;
  baseCapacity: number;
  unlockRequirements: Requirement[];
}

export interface BusinessState {
  owned: number;
  level: number;
  branches: number;
}

export type UpgradeCategory = 'business' | 'corporate' | 'global' | 'cosmic';

export type UpgradeEffect =
  | { type: 'click_flat'; value: BigNum }
  | { type: 'click_mult'; value: number }
  | { type: 'business_revenue_mult'; businessId: string; value: number }
  | { type: 'business_expense_mult'; businessId: string; value: number }
  | { type: 'sector_revenue_mult'; sectorId: SectorId; value: number }
  | { type: 'sector_expense_mult'; sectorId: SectorId; value: number }
  | { type: 'global_revenue_mult'; value: number }
  | { type: 'global_expense_mult'; value: number }
  | { type: 'global_capacity_mult'; value: number }
  | { type: 'global_auto_mult'; value: number }
  | { type: 'unlock_auto_clicker'; clicksPerSecond: number }
  | { type: 'auto_clicker_speed'; clicksPerSecond: number }
  | { type: 'synergy_power_mult'; value: number };

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  category: UpgradeCategory;
  cost: BigNum;
  requirements: Requirement[];
  effect: UpgradeEffect;
  effectSummary: string;
}

export interface ExpansionDef {
  id: string;
  name: string;
  description: string;
  tier: 'facility' | 'distribution' | 'mastery' | 'global' | 'interplanetary';
  cost: BigNum;
  assetValue: BigNum;
  requirements: Requirement[];
  globalRevenueBonus: number;
  globalExpenseReduction: number;
  capacityBonus: number;
  valuationBonus: number;
  effectSummary: string;
}

export interface WealthMilestoneDef {
  id: string;
  name: string;
  target: BigNum;
  scaleLabel: string;
  description: string;
  rewardCash?: BigNum;
  rewardClickMult?: number;
  rewardGlobalRevMult?: number;
  visualTier: 'obsidian' | 'brass' | 'gold' | 'solar' | 'cosmic' | 'infinity';
  dynamicIndex?: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  category: 'wealth' | 'empire' | 'clicks' | 'synergy' | 'prestige'
    | 'innovation' | 'supply_chain' | 'infrastructure' | 'governance' | 'markets' | 'international_trade' | 'workforce';
  requirements: Requirement[];
  progressionTier: 'foundation' | 'growth' | 'advanced' | 'institutional' | 'sovereign' | 'omega';
  progressionOrder: number;
  rewardSummary: string;
  rewardGlobalRevMult?: number;
  rewardClickMult?: number;
}

export interface PrestigeCurrencies {
  legacyPoints: BigNum;
  cosmicTokens: BigNum;
  infinityShards: BigNum;
  transcendenceEnergy: BigNum;
}

export interface PrestigeHistoryEntry {
  index: number;
  timestamp: number;
  lifetimeWealthAtAscension: BigNum;
  earned: PrestigeCurrencies;
  businessesOwned: number;
  sectorsActive: number;
}

export interface GameSettings {
  numberFormat: NumberFormatMode;
  currencyDisplay: CurrencyDisplay;
  themeMode: ThemeMode;
  animationQuality: AnimationQuality;
  soundEnabled: boolean;
  sovereignAudioEnabled: boolean;
  autoSaveEnabled: boolean;
  showOfflineReport: boolean;
  compactNumbers: boolean;
  performanceMode: boolean;
  autoClickerEnabled: boolean;
  maxOfflineHours: number;
}

// ======================== SUPPLY CHAIN & OPERATIONS ========================

export type SupplyChainId =
  | 'food_staples'
  | 'hardware_retail'
  | 'energy_compute'
  | 'healthcare_pharma'
  | 'orbital_aerospace'
  | 'advisory_talent'
  | 'circular_water_waste'
  | 'knowledge_media';

export interface SupplyChainDef {
  id: SupplyChainId;
  productId: string;
  productName: string;
  unitLabel: string; // e.g., "crates", "units", "MWh", "batches", "modules"
  chainName: string;
  description: string;
  producerBusinessIds: string[];
  storageBusinessIds: string[];
  logisticsBusinessIds: string[];
  retailBusinessIds: string[];
  baseWarehouseCapacity: number; // baseline local buffer before dedicated warehouses
  baseRetailCapacity: number;
  baseDistributionRate: number; // units/sec baseline courier capacity before logistics fleet
  baseDemandRate: number; // base units/sec demanded when active
  /** Absolute price elasticity; price quote is compared with the canonical simulation anchor. */
  priceElasticity?: number;
  unitProductionCost: BigNum; // cost to produce 1 unit
  unitLogisticsCost: BigNum; // cost to transport 1 unit
  unitSellingPrice: BigNum; // retail selling price per unit
  procurementBatchUnits: number; // units acquired when ordering a raw/stock restock batch
}

export interface SupplyChainProductState {
  warehouseInventory: BigNum; // stock stored in warehouse
  retailInventory: BigNum; // stock placed at retail / destination shelves
  warehousePaidUnits: BigNum; // units in warehouse whose unit cost was already paid (e.g. procured)
  retailPaidUnits: BigNum; // units in retail whose unit cost was already paid (zero cash COGS on sale)
  warehousePrepaidCostBasis: BigNum; // historical cost of prepaid warehouse inventory
  warehouseUnpaidCostBasis: BigNum; // historical production cost recognized on sale
  retailPrepaidCostBasis: BigNum; // historical cost of prepaid retail inventory
  retailUnpaidCostBasis: BigNum; // historical production cost recognized on sale
  cumulativeProduced: BigNum;
  cumulativeSold: BigNum;
  storageTier?: number; // dedicated per-chain warehouse capacity expansion level (default 0)
}

export type BottleneckStatus =
  | 'balanced'
  | 'production_limited'
  | 'warehouse_full'
  | 'no_retail'
  | 'logistics_limited'
  | 'empty_inventory'
  | 'inactive';

export interface SupplyChainMetrics {
  def: SupplyChainDef;
  active: boolean;
  hasProducer: boolean;
  hasLogistics: boolean;
  hasRetail: boolean;
  warehouseInventory: BigNum;
  warehouseCapacity: BigNum;
  retailInventory: BigNum;
  retailCapacity: BigNum;
  productionRatePerSec: BigNum;
  distributionCapacityPerSec: BigNum;
  transportRatePerSec: BigNum;
  customerDemandPerSec: BigNum;
  /** Demand multiplier derived from the active output reference quote and its anchor. */
  priceDemandMultiplier: number;
  salesVolumePerSec: BigNum;
  retailFactor: number;
  unitProductionCost: BigNum;
  unitLogisticsCost: BigNum;
  unitSellingPrice: BigNum;
  revenuePerSec: BigNum;
  cogsPerSec: BigNum;
  grossProfitPerSec: BigNum;
  distributionCostPerSec: BigNum;
  netProfitPerSec: BigNum;
  grossMarginPct: number;
  inventoryValue: BigNum;
  /** Retail inventory as a share of retail capacity; not end-to-end demand coverage. */
  stockAvailabilityPct: number;
  procurementOrderUnits: number; // exact units that fit in remaining warehouse space (partial batch aware)
  procurementBatchCost: BigNum; // exact payable cost for procurementOrderUnits
  cashCogsPerSec: BigNum; // cash-basis COGS (excludes already-paid procured inventory)
  storageTier: number;
  nextStorageUpgradeCost: BigNum;
  storageUpgradeGainUnits: number;
  liquidatableUnits: BigNum; // warehouse stock + stranded retail stock when !hasRetail
  liquidateRefundCash: BigNum; // 75% of historical prepaid cost basis
  liquidateLoss: BigNum; // historical inventory write-off less salvage proceeds
  recommendedSectorId: SectorId | null;
  bottleneck: BottleneckStatus;
  bottleneckLabel: string;
}

// ======================== CORPORATE MANAGEMENT ========================

export type ProcurementTier = 'spot' | 'contract' | 'sovereign';
export type StaffingLevel = 'lean' | 'optimal' | 'accelerated' | 'executive';
export type MarketingTier = 'minimal' | 'growth' | 'expansion' | 'global';

export interface CorporateManagementState {
  procurementTier: ProcurementTier;
  staffingLevel: StaffingLevel;
  marketingTier: MarketingTier;
  mergedSectors: SectorId[]; // sectors merged into Parent Holding subsidiaries
  subsidiaryCount: number;
  totalInvestedCapital: BigNum;
  /** Enables automatic supplier restocking for retail chains without productive owned factories. */
  autoProduceEnabled?: boolean;
}

export type BusinessCyclePhase = 'expansion' | 'peak' | 'contraction' | 'recovery';

export interface BusinessEnvironmentMetrics {
  cyclePhase: BusinessCyclePhase;
  cycleProgressPct: number;
  marketDemandMultiplier: number;
  inputCostMultiplier: number;
  benchmarkInterestRatePct: number;
  marketConfidencePct: number;
  sectorDemandMultipliers: Record<SectorId, number>;
  sectorAssuranceCostRates: Record<SectorId, number>;
}

export interface CorporateFinanceMetrics {
  cashFlowPerSec: BigNum;
  /** Cash reserve divided by estimated daily cash operating outflows; null when no cash outflow exists. */
  cashBufferDays: number | null;
  totalRevenuePerSec: BigNum;
  totalExpensesPerSec: BigNum;
  parallelRevenuePerSec?: BigNum;
  parallelOperatingRevenuePerSec?: BigNum;
  parallelNonOperatingRevenuePerSec?: BigNum;
  parallelExpensesPerSec?: BigNum;
  parallelNetIncomePerSec?: BigNum;
  totalCogsPerSec: BigNum;
  totalGrossProfitPerSec: BigNum;
  totalPayrollPerSec: BigNum;
  totalMarketingCostPerSec: BigNum;
  totalDistributionCostPerSec: BigNum;
  assuranceCostPerSec: BigNum;
  operatingMarginPct: number;
  grossMarginPct: number;
  returnOnAssetsPct: number;
  returnOnInvestmentPct: number;
  totalInventoryValue: BigNum;
  totalProductionVolumePerSec: BigNum;
  totalDistributionCapacityPerSec: BigNum;
  totalSalesVolumePerSec: BigNum;
  employeeCount: number;
  isOperatingLoss: boolean;
  holdingTierName: string;
  // Phase 3: Advanced Corporate Economy KPIs
  totalInvestmentsValue: BigNum;
  investmentIncomePerSec: BigNum;
  reinvestedYieldPerSec: BigNum;
  totalDebt: BigNum;
  totalPayrollLiabilities?: BigNum;
  creditLimit: BigNum;
  availableCredit: BigNum;
  interestExpensePerSec: BigNum;
  debtToAssetRatioPct: number;
  creditRating: CreditRating;
  netEquity: BigNum;
  enterpriseValue: BigNum;
  acquisitionsOwned: number;
  mergersCompleted: number;
  holdingMergerEvals: Record<SectorId, RequirementEvaluation>;
  investmentEvals: Record<InvestmentId, RequirementEvaluation>;
  debtEvals: Record<DebtFacilityId, RequirementEvaluation>;
  acquisitionEvals: Record<string, RequirementEvaluation>;
  mergerEvals: Record<string, RequirementEvaluation>;
  procurementEvals: Record<ProcurementTier, RequirementEvaluation>;
  staffingEvals: Record<StaffingLevel, RequirementEvaluation>;
  marketingEvals: Record<MarketingTier, RequirementEvaluation>;
}

// ======================== PHASE 3: INVESTMENTS, FINANCING, M&A ========================

export type InvestmentId =
  | 'treasury_bills'
  | 'corporate_bonds'
  | 'industrial_etf'
  | 'sovereign_infrastructure'
  | 'orbital_trust';

export type DebtFacilityId = 'revolving_credit' | 'syndicated_loan' | 'sovereign_bond';

export type CreditRating = 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'D';

export interface InvestmentInstrumentDef {
  id: InvestmentId;
  name: string;
  category: string;
  description: string;
  yieldRatePerSec: number; // deterministic yield rate (e.g. 0.0005 = 0.05%/s)
  unitSize: BigNum; // par cost per share/bond lot
  minCompaniesOwned: number;
  unlockRequirements?: Requirement[];
}

export interface DebtFacilityDef {
  id: DebtFacilityId;
  name: string;
  description: string;
  baseInterestRatePerSec: number; // deterministic interest rate per second before credit rating multiplier
  maxLeverageRatio: number; // max fraction of Total Assets borrowable under this facility
  minActiveSectors: number;
  minCreditRating?: CreditRating;
  unlockRequirements?: Requirement[];
}

export interface AcquisitionTargetDef {
  id: string;
  name: string;
  sectorIds: SectorId[];
  description: string;
  cost: BigNum;
  assetValue: BigNum;
  revenueBonusPct: number; // applied to target sectorIds
  expenseReductionPct: number; // applied to target sectorIds
  valuationBonusPct: number; // applied globally
  globalRevenueBonusPct?: number;
  minActiveSectors: number;
  minCompaniesOwned: number;
  unlockRequirements?: Requirement[];
}

export interface CorporateMergerDef {
  id: string;
  name: string;
  description: string;
  cost: BigNum;
  requiredAcquisitionIds: string[];
  minMergedSectors: number;
  globalRevenueBonusPct: number;
  globalExpenseReductionPct: number;
  valuationBonusPct: number;
  unlockRequirements?: Requirement[];
}

export interface CorporateFinanceState {
  investments: Record<InvestmentId, BigNum>; // principal invested at par per instrument
  debt: Record<DebtFacilityId, BigNum>; // principal borrowed per facility
  acquisitions: string[]; // owned rival corporation IDs
  mergers: string[]; // completed cross-sector merger division IDs
  dividendReinvest: boolean; // holding governance toggle: reinvest Treasury yields automatically into cash/equity metrics
}

export interface SerializedCorporateFinanceState {
  investments: Record<InvestmentId, SerializedBigNum>;
  debt: Record<DebtFacilityId, SerializedBigNum>;
  acquisitions: string[];
  mergers: string[];
  dividendReinvest: boolean;
}

// ======================== RESEARCH & DEVELOPMENT ========================

export type ResearchBranchId = 'core' | 'ai' | 'industrial' | 'energy' | 'logistics' | 'finance' | 'cosmic';
export type ResearchMaterialId = 'steel' | 'silicon' | 'electronics' | 'precision_parts' | 'battery_cells' | 'cooling_units' | 'data_cores' | 'rare_alloy';
export type ResearchFacilityId = 'basicLab' | 'advancedLab' | 'quantumLab';

export interface ResearchBranch {
  id: ResearchBranchId;
  name: string;
  description: string;
  icon: string;
}

export interface ResearchMaterialDef {
  id: ResearchMaterialId;
  name: string;
  description: string;
  unit: string;
  unitPrice: BigNum;
  supplierSector: SectorId;
}

export interface ResearchRequirements {
  allOf?: string[];
  anyOf?: string[][];
  minActiveSectors?: number;
  minBusinessOwned?: Record<string, number>;
  minIndustryLevels?: Partial<Record<SectorId, number>>;
  minTotalAssets?: BigNum;
  minLifetimeEarned?: BigNum;
  minTotalClicks?: number;
  minPrestigeCount?: number;
  minEmployeeCount?: number;
  minFacilities?: Partial<Record<ResearchFacilityId, number>>;
  minServiceCoverage?: Partial<Record<EssentialServiceId, number>>;
}

export type ResearchEffect =
  | { type: 'click_mult'; value: number }
  | { type: 'auto_clicker_speed'; clicksPerSecond: number }
  | { type: 'global_revenue_mult'; value: number }
  | { type: 'global_expense_mult'; value: number }
  | { type: 'sector_revenue_mult'; sectorId: SectorId; value: number }
  | { type: 'sector_expense_mult'; sectorId: SectorId; value: number };

export interface ResearchNode {
  id: string;
  branch: ResearchBranchId;
  tier: number;
  name: string;
  description: string;
  cashCost: BigNum;
  rpCost: BigNum;
  materials: Partial<Record<ResearchMaterialId, number>>;
  requirements: ResearchRequirements;
  effect: ResearchEffect;
  effectSummary: string;
  legacyUpgradeIds?: string[];
}

export interface ResearchActiveProject {
  nodeId: string;
  progress: BigNum;
}

export interface ResearchState {
  points: BigNum;
  lifetimePoints: BigNum;
  facilities: Record<ResearchFacilityId, number>;
  materials: Record<ResearchMaterialId, BigNum>;
  completedResearch: string[];
  activeResearch: ResearchActiveProject | null;
}

export interface SerializedResearchState {
  points: SerializedBigNum;
  lifetimePoints: SerializedBigNum;
  facilities: Record<ResearchFacilityId, number>;
  materials: Record<ResearchMaterialId, SerializedBigNum>;
  completedResearch: string[];
  activeResearch: { nodeId: string; progress: SerializedBigNum } | null;
}


export type MarketExchangeId = 'nyse' | 'nasdaq' | 'lse' | 'tse' | 'idx';
export type MarketSide = 'buy' | 'sell';
export type MarketInvestorStrategy = 'value' | 'growth' | 'macro' | 'passive' | 'activist';

export interface MarketListingState {
  id: string;
  symbol: string;
  issuerName: string;
  exchangeId: MarketExchangeId;
  sectorId: SectorId;
  businessId: string | null;
  price: BigNum;
  fundamentalValue: BigNum;
  previousClose: BigNum;
  dayHigh: BigNum;
  dayLow: BigNum;
  sharesOutstanding: number;
  floatShares: number;
  playerFounderShares: number;
  averageDailyVolume: number;
  dayVolume: number;
  totalVolume: number;
  volatility: number;
  dividendYieldAnnual: number;
  orderPressure: number;
  status: 'active' | 'halted';
  haltedUntilSeconds: number;
  lastUpdatedSeconds: number;
  priceHistory: BigNum[];
}

export interface MarketPositionState {
  listingId: string;
  shares: number;
  costBasisUsd: BigNum;
  realizedPnlUsd: BigNum;
}

export interface MarketTransactionState {
  id: string;
  listingId: string;
  symbol: string;
  exchangeId: MarketExchangeId;
  side: 'buy' | 'sell' | 'ipo' | 'dividend';
  shares: number;
  executionPriceNative: BigNum;
  grossAmountUsd: BigNum;
  feeUsd: BigNum;
  realizedPnlUsd: BigNum;
  timestamp: number;
}

export interface MarketInvestorState {
  id: string;
  name: string;
  strategy: MarketInvestorStrategy;
  sectorFocus: SectorId[];
  riskTolerance: number;
  assetsUnderManagement: BigNum;
  decisionIntervalSeconds: number;
  nextDecisionInSeconds: number;
  randomSeed: number;
  ordersPlaced: number;
  lastAction: string;
}


export type MarketOrderType = 'market' | 'limit';
export type MarketParticipantKind = 'player' | 'institution';
export type MarketTimeInForce = 'IOC' | 'DAY' | 'GTC';
export type MarketSettlementStatus = 'pending' | 'held' | 'settled' | 'cancelled';

export interface MarketOrderState {
  id: string;
  listingId: string;
  participantKind: MarketParticipantKind;
  participantId: string;
  side: MarketSide;
  orderType: MarketOrderType;
  limitPrice: BigNum | null;
  originalShares: number;
  remainingShares: number;
  createdAtSeconds: number;
  expiresAtSeconds: number;
  sequence: number;
  timeInForce: MarketTimeInForce;
}

export interface MarketInstitutionPositionState {
  listingId: string;
  shares: number;
  costBasisUsd: BigNum;
  realizedPnlUsd: BigNum;
}

export interface MarketInstitutionPortfolioState {
  investorId: string;
  legalEntityId: string;
  jurisdictionId: JurisdictionId;
  functionalCurrency: string;
  cashUsd: BigNum;
  initialCapitalUsd: BigNum;
  positions: MarketInstitutionPositionState[];
  investmentHorizonDays: number;
  riskBudgetPct: number;
  targetAnnualReturnPct: number;
  rebalanceThresholdPct: number;
  nextDecisionInSeconds: number;
  decisionIntervalSeconds: number;
  randomSeed: number;
  ordersSubmitted: number;
  tradesSettled: number;
  realizedPnlUsd: BigNum;
  benchmarkValueUsd: BigNum;
  activeThesis: string;
  lastDecision: string;
  lastDecisionAtSeconds: number;
}

export interface MarketFxRateState {
  currency: string;
  spotToUsd: number;
  referenceSpotToUsd: number;
  previousSpotToUsd: number;
  dailyReturnPct: number;
  volatility: number;
  localPolicyRatePct: number;
  reservesUsd: BigNum;
  dailyTurnoverUsd: BigNum;
  lastUpdatedSeconds: number;
}

export interface MarketSettlementState {
  id: string;
  orderId: string;
  listingId: string;
  symbol: string;
  exchangeId: MarketExchangeId;
  buyerKind: MarketParticipantKind;
  buyerId: string;
  sellerKind: MarketParticipantKind;
  sellerId: string;
  shares: number;
  executionPriceNative: BigNum;
  grossAmountUsd: BigNum;
  fxToUsd: number;
  buyerFeeUsd: BigNum;
  sellerFeeUsd: BigNum;
  buyerFxFeeUsd: BigNum;
  sellerFxFeeUsd: BigNum;
  createdAtSeconds: number;
  settleAtSeconds: number;
  status: MarketSettlementStatus;
  regulatoryStatus: GateStatus;
  complianceCaseId: string | null;
}

export interface MarketComplianceCaseState {
  id: string;
  settlementId: string;
  listingId: string;
  participantId: string;
  jurisdictionId: JurisdictionId;
  severity: 'low' | 'medium' | 'high';
  status: 'open' | 'cleared' | 'blocked';
  gateStatus: GateStatus;
  reason: string;
  createdAtSeconds: number;
  resolvedAtSeconds: number | null;
}

export interface MarketMicrostructureState {
  simulationSeconds: number;
  orderBook: MarketOrderState[];
  institutionalPortfolios: MarketInstitutionPortfolioState[];
  settlements: MarketSettlementState[];
  fxRates: MarketFxRateState[];
  complianceCases: MarketComplianceCaseState[];
  playerEscrowCashUsd: BigNum;
  totalMatchedTrades: number;
  totalMatchedShares: number;
  totalSettledNotionalUsd: BigNum;
  nextOrderSequence: number;
  nextSettlementSequence: number;
  systemicStressPct: number;
  clearingStatus: 'open' | 'stressed' | 'halted';
}

export type SerializedMarketOrderState = Omit<MarketOrderState, 'limitPrice'> & {
  limitPrice: SerializedBigNum | null;
};
export type SerializedMarketInstitutionPositionState = Omit<MarketInstitutionPositionState, 'costBasisUsd' | 'realizedPnlUsd'> & {
  costBasisUsd: SerializedBigNum;
  realizedPnlUsd: SerializedBigNum;
};
export type SerializedMarketInstitutionPortfolioState = Omit<MarketInstitutionPortfolioState,
  'cashUsd' | 'initialCapitalUsd' | 'positions' | 'realizedPnlUsd' | 'benchmarkValueUsd'
> & {
  cashUsd: SerializedBigNum;
  initialCapitalUsd: SerializedBigNum;
  positions: SerializedMarketInstitutionPositionState[];
  realizedPnlUsd: SerializedBigNum;
  benchmarkValueUsd: SerializedBigNum;
};
export type SerializedMarketSettlementState = Omit<MarketSettlementState,
  'executionPriceNative' | 'grossAmountUsd' | 'buyerFeeUsd' | 'sellerFeeUsd' | 'buyerFxFeeUsd' | 'sellerFxFeeUsd'
> & {
  executionPriceNative: SerializedBigNum;
  grossAmountUsd: SerializedBigNum;
  buyerFeeUsd: SerializedBigNum;
  sellerFeeUsd: SerializedBigNum;
  buyerFxFeeUsd: SerializedBigNum;
  sellerFxFeeUsd: SerializedBigNum;
};
export type SerializedMarketFxRateState = Omit<MarketFxRateState, 'reservesUsd' | 'dailyTurnoverUsd'> & {
  reservesUsd: SerializedBigNum;
  dailyTurnoverUsd: SerializedBigNum;
};
export interface SerializedMarketMicrostructureState extends Omit<MarketMicrostructureState,
  'orderBook' | 'institutionalPortfolios' | 'settlements' | 'fxRates' | 'playerEscrowCashUsd'
> {
  orderBook: SerializedMarketOrderState[];
  institutionalPortfolios: SerializedMarketInstitutionPortfolioState[];
  settlements: SerializedMarketSettlementState[];
  fxRates: SerializedMarketFxRateState[];
  playerEscrowCashUsd: SerializedBigNum;
}

export interface CapitalMarketsState {
  simulationSeconds: number;
  marketConfidencePct: number;
  benchmarkRatePct: number;
  globalCapitalPoolUsd: BigNum;
  marketMakerCashUsd: BigNum;
  marketInfrastructureCashUsd: BigNum;
  totalFeesCollectedUsd: BigNum;
  totalIpoProceedsUsd: BigNum;
  pendingDividendsUsd: BigNum;
  totalTradesExecuted: number;
  totalSharesTraded: number;
  lastDividendPaymentDay: number;
  listings: MarketListingState[];
  positions: MarketPositionState[];
  transactions: MarketTransactionState[];
  investors: MarketInvestorState[];
  microstructure: MarketMicrostructureState;
}

export type SerializedMarketListingState = Omit<MarketListingState,
  'price' | 'fundamentalValue' | 'previousClose' | 'dayHigh' | 'dayLow' | 'priceHistory'
> & {
  price: SerializedBigNum;
  fundamentalValue: SerializedBigNum;
  previousClose: SerializedBigNum;
  dayHigh: SerializedBigNum;
  dayLow: SerializedBigNum;
  priceHistory: SerializedBigNum[];
};

export type SerializedMarketPositionState = Omit<MarketPositionState, 'costBasisUsd' | 'realizedPnlUsd'> & {
  costBasisUsd: SerializedBigNum;
  realizedPnlUsd: SerializedBigNum;
};

export type SerializedMarketTransactionState = Omit<MarketTransactionState,
  'executionPriceNative' | 'grossAmountUsd' | 'feeUsd' | 'realizedPnlUsd'
> & {
  executionPriceNative: SerializedBigNum;
  grossAmountUsd: SerializedBigNum;
  feeUsd: SerializedBigNum;
  realizedPnlUsd: SerializedBigNum;
};

export type SerializedMarketInvestorState = Omit<MarketInvestorState, 'assetsUnderManagement'> & {
  assetsUnderManagement: SerializedBigNum;
};

export interface SerializedCapitalMarketsState extends Omit<CapitalMarketsState,
  'globalCapitalPoolUsd' | 'marketMakerCashUsd' | 'marketInfrastructureCashUsd' |
  'totalFeesCollectedUsd' | 'totalIpoProceedsUsd' | 'pendingDividendsUsd' |
  'listings' | 'positions' | 'transactions' | 'investors' | 'microstructure'
> {
  globalCapitalPoolUsd: SerializedBigNum;
  marketMakerCashUsd: SerializedBigNum;
  marketInfrastructureCashUsd: SerializedBigNum;
  totalFeesCollectedUsd: SerializedBigNum;
  totalIpoProceedsUsd: SerializedBigNum;
  pendingDividendsUsd: SerializedBigNum;
  listings: SerializedMarketListingState[];
  positions: SerializedMarketPositionState[];
  transactions: SerializedMarketTransactionState[];
  investors: SerializedMarketInvestorState[];
  microstructure: SerializedMarketMicrostructureState;
}

// ======================== STRATEGY LAB & DOCTRINES ========================

export type StrategyDoctrineId =
  | 'bootstrap_cash'
  | 'trifecta_hybrid'
  | 'oligopoly_moat'
  | 'scarcity_horizon';

export type StrategyAuditId =
  | 'oss_core_alignment'
  | 'marketplace_vs_retail'
  | 'custom_dev_vs_saas'
  | 'staffing_dso_escrow'
  | 'broker_vs_agent'
  | 'circular_utility_permit';

export type StrategyMandateId =
  | 'mandate_first_doctrine'
  | 'mandate_audit_shield'
  | 'mandate_multi_sector'
  | 'mandate_trifecta_bridge'
  | 'mandate_scarcity_anchor';

export interface StrategyLabState {
  activeDoctrine: StrategyDoctrineId | null;
  certifiedAudits: StrategyAuditId[];
  claimedMandates: StrategyMandateId[];
  hybridReinvestTargetPct: number;
}

export interface SerializedStrategyLabState {
  activeDoctrine: StrategyDoctrineId | null;
  certifiedAudits: StrategyAuditId[];
  claimedMandates: StrategyMandateId[];
  hybridReinvestTargetPct: number;
}

// ======================== GAME STATE ========================

export interface WorldTimeState {
  /** Simulated seconds elapsed since this save's calendar epoch. */
  elapsedSeconds: number;
  /** UTC epoch timestamp corresponding to local game-clock creation time. */
  epochTimestamp: number;
  /** Fixed local UTC offset captured when the game clock is initialized. */
  timezoneOffsetMinutes: number;
}

export interface SerializedWorldTimeState extends WorldTimeState {}

export type CreatorPlatformId='tiktok'|'facebook'|'youtube'|'instagram'|'x';
export type CreatorActivityId='tiktok-short'|'tiktok-live'|'tiktok-brand'|'facebook-reel'|'facebook-stars'|'facebook-community'|'facebook-brand'|'youtube-short'|'youtube-video'|'youtube-fan-session'|'youtube-membership'|'youtube-sponsor'|'instagram-visual'|'instagram-gifts'|'instagram-membership'|'instagram-brand'|'x-original'|'x-community'|'x-sponsor';
export interface CreatorPlatformAccountState {
  created: boolean;
  handle: string;
  followers: number;
  totalViews: number;
  totalQualifiedViews: number;
  qualifiedViewsToday: number;
  qualifiedViewsHistory: number[];
  totalImpressions: number;
  totalEngagement: number;
  activityCount: number;
  reputation: number;
  paidSupporters: number;
  pendingPayoutUsd: number;
  lifetimeRevenueUsd: number;
  lifetimePaidUsd: number;
  dailyActionCount: number;
  lastActivityDay: number;
  lastMetricsDay: number;
  createdAtDay: number | null;
  autoPublisherEnabled: boolean;
  followerRemainder: number;
  impressionRemainder: number;
  viewRemainder: number;
  qualifiedViewRemainder: number;
  engagementRemainder: number;
  postRemainder: number;
  earningsRateUsdPerSec: number;
  viewsPerSec: number;
  impressionsPerSec: number;
  followersPerDay: number;
}
export interface CreatorActivityRecord {
  id: string;
  platformId: CreatorPlatformId;
  activityId: CreatorActivityId;
  dayNumber: number;
  reach: number;
  followersGained: number;
  revenueUsd: number;
  qualifiedViews?: number;
  source?: 'manual' | 'automatic';
}
export interface CreatorPayoutRecord {
  id: string;
  dayNumber: number;
  amountUsd: number;
  platformCount: number;
  financialTransactionId?: string;
}
export interface CreatorEconomyState {
  version: 1;
  accounts: Record<CreatorPlatformId, CreatorPlatformAccountState>;
  activityHistory: CreatorActivityRecord[];
  payoutHistory: CreatorPayoutRecord[];
  lifetimeRevenueUsd: number;
  totalPaidOutUsd: number;
}
export interface ShopReportFact { label: string; value: string; }
export interface ShopReportSnapshot {
  title: string;
  generatedAtWorldSeconds: number;
  summary: string;
  facts: ShopReportFact[];
}
export type ShopTargetType = 'ROLE' | 'WORKFORCE_ROLE' | 'SECTOR' | 'BUSINESS' | 'PROJECT' | 'COMPANY';

export interface ShopTargetReference {
  type: ShopTargetType;
  id: string;
}

export type ShopServiceRecord =
  | {
      kind: 'training';
      businessId: string;
      programId: WorkforceTrainingProgramId;
      workforceRecordId: string;
      corporateCostUsd: number;
    }
  | {
      kind: 'resilience';
      sectorId: SectorId;
      continuityBonusPct: number;
      startsAtWorldSeconds: number;
      expiresAtWorldSeconds: number;
    }
  | {
      kind: 'chrono_boost';
      simulationSeconds: number;
      activatedAtWorldSeconds?: number;
      secondsAdvanced?: number;
    }
  | {
      kind: 'research_acceleration';
      projectId: string;
      bonusLabSeconds: number;
      corporateCostUsd: number;
      activatedAtWorldSeconds?: number;
    }
  | {
      kind: 'automation_capacity';
      startsAtWorldSeconds: number;
      expiresAtWorldSeconds: number;
      reviewIntervalSeconds: number;
    }
  | {
      kind: 'workforce_sourcing';
      businessId: string;
      roleId: string;
      candidateIds: string[];
    };

export interface ShopEntitlementGrant {
  effectId: string;
  productVersion: number;
  scope: 'PLAYER';
  license: 'PERMANENT';
  grantedAtWorldSeconds: number;
}

export interface ShopInventoryEntry {
  id: string;
  purchaseId: string;
  productId: string;
  offerId: string;
  categoryId: string;
  name: string;
  description: string;
  kind: 'report' | 'personal_asset' | 'service' | 'entitlement';
  acquiredAtWorldSeconds: number;
  status: 'AVAILABLE' | 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'CANCELLED' | 'ARCHIVED' | 'OWNED';
  target?: ShopTargetReference;
  report?: ShopReportSnapshot;
  service?: ShopServiceRecord;
  cosmeticId?: string;
  entitlement?: ShopEntitlementGrant;
}
export interface ShopPurchaseReceipt {
  purchaseId: string;
  idempotencyKey: string;
  offerId: string;
  productId: string;
  productName: string;
  quantity: 1;
  amount: BigNum;
  currency: 'USD';
  payerAccountCode: string;
  paymentTransactionId: string;
  purchasedAtWorldSeconds: number;
  pricingPolicyVersion?: string;
  status: 'COMPLETED';
}
export interface SerializedShopPurchaseReceipt extends Omit<ShopPurchaseReceipt, 'amount'> {
  amount: SerializedBigNum;
}
export interface ShopState {
  version: 2;
  nextPurchaseSequence: number;
  inventory: ShopInventoryEntry[];
  receipts: ShopPurchaseReceipt[];
  favoriteOfferIds: string[];
  equippedCosmeticId?: string;
  previousEmblem?: string;
}
export interface SerializedShopState {
  version: 2;
  nextPurchaseSequence: number;
  inventory: ShopInventoryEntry[];
  receipts: SerializedShopPurchaseReceipt[];
  favoriteOfferIds: string[];
  equippedCosmeticId?: string;
  previousEmblem?: string;
}

export type ChronoSpeedMultiplier = 2 | 3;

export interface ChronoOverclockState {
  active: boolean;
  speedMultiplier: ChronoSpeedMultiplier;
  startedAtRealMs: number;
  expiresAtRealMs: number;
  durationRealSeconds: number;
  source: 'daily_quota' | 'shop_purchase';
}

export interface ChronoSettlementRecord {
  id: string;
  kind: 'overclock' | 'warp';
  label: string;
  executedAtWorldSeconds: number;
  simulationSecondsAdvanced: number;
  cashBefore: BigNum;
  cashAfter: BigNum;
  netCashDelta: BigNum;
  revenueEarned: BigNum;
  expensesPaid: BigNum;
  researchPointsDelta: BigNum;
  shiftSecondsAdvanced: number;
  topContributors: Array<{ name: string; netIncome: BigNum }>;
  warning?: string;
}

export interface SerializedChronoSettlementRecord extends Omit<
  ChronoSettlementRecord,
  'cashBefore' | 'cashAfter' | 'netCashDelta' | 'revenueEarned' | 'expensesPaid' | 'researchPointsDelta' | 'topContributors'
> {
  cashBefore: SerializedBigNum;
  cashAfter: SerializedBigNum;
  netCashDelta: SerializedBigNum;
  revenueEarned: SerializedBigNum;
  expensesPaid: SerializedBigNum;
  researchPointsDelta: SerializedBigNum;
  topContributors: Array<{ name: string; netIncome: SerializedBigNum }>;
}

export interface ChronoBoostState {
  version: 1;
  overclock: ChronoOverclockState | null;
  lastDailyChargeDateKey: string;
  dailyFreeChargesRemaining: number;
  dailyWarpsUsedDateKey: string;
  dailyWarpsUsedCount: number;
  warpCooldownUntilRealMs: number;
  nextActionSequence: number;
  lastSettlement: ChronoSettlementRecord | null;
  recentSettlements: ChronoSettlementRecord[];
  lifetimeWarpsExecuted: number;
  lifetimeSimulationSecondsWarped: number;
}

export interface SerializedChronoBoostState {
  version: 1;
  overclock: ChronoOverclockState | null;
  lastDailyChargeDateKey: string;
  dailyFreeChargesRemaining: number;
  dailyWarpsUsedDateKey: string;
  dailyWarpsUsedCount: number;
  warpCooldownUntilRealMs: number;
  nextActionSequence: number;
  lastSettlement: SerializedChronoSettlementRecord | null;
  recentSettlements: SerializedChronoSettlementRecord[];
  lifetimeWarpsExecuted: number;
  lifetimeSimulationSecondsWarped: number;
}

export type GameNotificationCategory = 'economy' | 'milestone' | 'system';
export type GameNotificationTone = 'info' | 'success' | 'warning' | 'error';
export const MAX_GAME_NOTIFICATION_HISTORY = 40;

export interface GameNotification {
  id: string;
  message: string;
  category: GameNotificationCategory;
  tone: GameNotificationTone;
  timestamp: number;
  read: boolean;
  actionLabel?: string;
  targetTab?: NavTab;
}

export type ParallelRevenueModel =
  | 'SERVICE_CONTRACT'
  | 'DISTRIBUTION_PARTNERSHIP'
  | 'ASSET_LEASING'
  | 'IP_LICENSING';

export type ParallelRevenueStreamStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
export type ParallelRevenueAccountingBucket = 'OPERATING' | 'NON_OPERATING';

export interface ParallelRevenueStream {
  id: string;
  model: ParallelRevenueModel;
  businessId: string;
  status: ParallelRevenueStreamStatus;
  groupId?: string;
  accountingBucket?: ParallelRevenueAccountingBucket;
  autonomous?: boolean;
  createdAtWorldSeconds: number;
  expiresAtWorldSeconds: number;
  launchCost: BigNum;
  cumulativeRevenue: BigNum;
  cumulativeOperatingCost: BigNum;
  cumulativeFinancialCost?: BigNum;
  cumulativeNetIncome: BigNum;
}

export interface ParallelOperationsState {
  version: 1;
  nextStreamSequence: number;
  autonomousEnabled?: boolean;
  lastScanWorldSeconds?: number;
  streams: ParallelRevenueStream[];
  totalRevenue: BigNum;
  totalOperatingRevenue?: BigNum;
  totalNonOperatingRevenue?: BigNum;
  totalOperatingCost: BigNum;
  totalFinancialCost?: BigNum;
  totalLaunchCost: BigNum;
  totalNetIncome: BigNum;
}

export interface SerializedParallelRevenueStream extends Omit<
  ParallelRevenueStream,
  'launchCost' | 'cumulativeRevenue' | 'cumulativeOperatingCost' | 'cumulativeFinancialCost' | 'cumulativeNetIncome'
> {
  launchCost: SerializedBigNum;
  cumulativeRevenue: SerializedBigNum;
  cumulativeOperatingCost: SerializedBigNum;
  cumulativeFinancialCost?: SerializedBigNum;
  cumulativeNetIncome: SerializedBigNum;
}

export interface SerializedParallelOperationsState {
  version: 1;
  nextStreamSequence: number;
  autonomousEnabled?: boolean;
  lastScanWorldSeconds?: number;
  streams: SerializedParallelRevenueStream[];
  totalRevenue: SerializedBigNum;
  totalOperatingRevenue?: SerializedBigNum;
  totalNonOperatingRevenue?: SerializedBigNum;
  totalOperatingCost: SerializedBigNum;
  totalFinancialCost?: SerializedBigNum;
  totalLaunchCost: SerializedBigNum;
  totalNetIncome: SerializedBigNum;
}

export type FounderGiftCategory = 'Luxury' | 'High-Value' | 'Antique' | 'Rare Collectible';
export type FounderGiftRarity = 'Distinguished' | 'Rare' | 'Museum' | 'Imperial';
export type FounderGiftVisualKey = 'tourbillon' | 'porcelain' | 'bullion' | 'fountain-pen' | 'diamond' | 'chronometer';
export type FounderGiftStatus = 'AVAILABLE' | 'REDEEMED';

export interface FounderGiftItem {
  id: string;
  catalogueId: string;
  accessionNumber: string;
  name: string;
  category: FounderGiftCategory;
  rarity: FounderGiftRarity;
  visualKey: FounderGiftVisualKey;
  origin: string;
  era: string;
  description: string;
  acquisitionValueUsd: number;
  originalValueUsd: number;
  deliveredAt: number;
  status: FounderGiftStatus;
  redeemedAt: number | null;
  financialTransactionId: string | null;
}

export interface FounderGiftState {
  items: FounderGiftItem[];
  nextGiftAt: number;
  lastProcessedAt: number;
  totalDelivered: number;
  totalRedeemedCount: number;
  totalRedeemedUsd: number;
  openingGiftDelivered: boolean;
}

export type ExecutiveMessageCategory =
  | 'Founder'
  | 'Executive'
  | 'Gift Dispatch'
  | 'Treasury'
  | 'Operations'
  | 'Career'
  | 'Human Resources'
  | 'HR Operations'
  | 'Finance'
  | 'Management'
  | 'Corporate Communications';

export interface ExecutiveMessageAttachment {
  id: string;
  documentId: string;
  documentType:
    | 'EMPLOYMENT_OFFER'
    | 'EMPLOYMENT_CONFIRMATION'
    | 'ONBOARDING_SCHEDULE'
    | 'FIRST_SHIFT_NOTICE'
    | 'PAYSLIP'
    | 'LEAVE_DECISION'
    | 'SHIFT_NOTICE'
    | 'PROMOTION_LETTER'
    | 'PERFORMANCE_EVALUATION'
    | 'RESIGNATION_CONFIRMATION'
    | 'CORPORATE_RECORD';
  title: string;
  version: string;
  issuedAtUtc: number;
  immutable: true;
  referenceNumber: string;
  summarySnapshot?: string;
}

export interface ExecutiveMessageReply {
  id: string;
  sender: 'player' | 'contact';
  senderName: string;
  body: string;
  sentAt: number;
}

export interface ExecutiveMessage {
  id: string;
  contactId: string;
  senderName: string;
  senderRole: string;
  senderOrg: string;
  recipientName?: string;
  subject: string;
  preview: string;
  body: string;
  category: ExecutiveMessageCategory;
  sentAt: number;
  read: boolean;
  starred: boolean;
  archived: boolean;
  folder?: 'inbox' | 'sent';
  eventKey?: string;
  entityRef?: string;
  attachments?: ExecutiveMessageAttachment[];
  actionType?: 'OPEN_EMPLOYMENT_OFFER' | 'OPEN_CAREER_FLOOR' | 'OPEN_CAREER_CONTRACT' | 'OPEN_CAREER_LEAVE';
  relatedGiftId?: string;
  replies: ExecutiveMessageReply[];
}

export interface ExecutiveMailDraft {
  id: string;
  contactId: string;
  subject: string;
  body: string;
  updatedAt: number;
}

export interface ExecutiveInboxState {
  messages: ExecutiveMessage[];
  drafts?: ExecutiveMailDraft[];
  initialized: boolean;
  lastUpdatedAt: number;
}

export interface GameState {
  schemaVersion: number;
  cash: BigNum;
  lifetimeEarned: BigNum;
  runEarned: BigNum;
  lifetimeNetProfit: BigNum;
  totalClicks: number;
  totalPlaySeconds: number;
  worldTime: WorldTimeState;
  businesses: Record<string, BusinessState>;
  upgrades: string[];
  expansions: string[];
  achievements: string[];
  claimedMilestones: string[];
  highestDynamicMilestoneIndex: number; // O(1) unbounded continuation past 10^200
  prestigeCount: number;
  prestige: PrestigeCurrencies;
  prestigeHistory: PrestigeHistoryEntry[];
  settings: GameSettings;
  supplyChain: Record<SupplyChainId, SupplyChainProductState>;
  management: CorporateManagementState;
  corporate: CorporateFinanceState;
  essentialServices: EssentialServicesState;
  workforce: WorkforceState;
  /** Optional for compatibility with legacy saves and external state fixtures. */
  workforceManagement?: WorkforceManagementState;
  research: ResearchState;
  playerProfile?: PlayerProfile;
  /** Authoritative player-personal ledger; separate from corporate treasury/accounting. */
  personalFinance: PersonalFinanceState;
  /** Central Shop inventory and receipts; money remains in Financial Core. */
  shop?: ShopState;
  /** Chrono Overclock & Tiered Time Warp state, daily charges, and settlement history. */
  chrono?: ChronoBoostState;
  /** Additive premium revenue streams; legacy business production remains independent. */
  parallelOperations?: ParallelOperationsState;
  /** Bank account identity records; posted funds remain exclusively in Financial Core. */
  banking?: BankingState;
  /** Game-only debit cards, authorization metadata and ATM inventory; funds remain in Financial Core. */
  digitalBanking?: DigitalBankingState;
  /** Interbank routing, clearing and settlement metadata; all funds remain in Financial Core. */
  interbank?: InterbankState;
  /** Wallet, QR, merchant and acquiring metadata; player funds remain in Financial Core. */
  walletPayments?: WalletPaymentsState;
  /** BPE composite extension: BV International FX, read-only PFM, and offline outbox. */
  bpe?: BpeEcosystemState;
  career?: CareerState;
  freelanceMarket?: FreelanceMarketState;
  /** Optional for backward-compatible saves from before Creator Economy. */
  creatorEconomy?: CreatorEconomyState;
  organization?: OrganizationState;
  corporateRegistry: CorporateRegistryState;
  capitalMarkets: CapitalMarketsState;
  strategyLab?: StrategyLabState;
  /** Optional Founder Gift vault; absent in legacy saves before this module. */
  founderGifts?: FounderGiftState;
  /** Optional Executive Mail / Inbox; absent in legacy saves before this module. */
  executiveInbox?: ExecutiveInboxState;
  /** Optional NPC Contacts & Social Relationship state; absent in legacy saves. */
  npcSocial?: NpcSocialState;
  /** Optional expanded 500-Talent Acquisition & Gacha state; absent in legacy saves. */
  talentAcquisition?: TalentAcquisitionState;
  /** Optional TWENTY 8 Corporate Workforce & Multiple Income Policy state; absent in legacy saves. */
  workforcePolicy?: WorkforcePolicyState;
  /** Optional TWENTY 8 Corporate Calendar Engine cache & scheduled events; absent in legacy saves. */
  corporateCalendar?: CorporateCalendarState;
  /** Optional UI history retained in the canonical save; absent in older saves. */
  notificationHistory?: GameNotification[];
  /** Persistent causal engine world snapshot, bounded audit/event logs, and NPC cooldowns. */
  causalEngine?: CausalWorldSimulationState;
  /** Universal physical inventory ledger, lots, reservations, transit, and fixed asset register. */
  universalInventory?: UniversalInventoryState;
  /** Beyond Reserve Management System (BRMS): physical, financial & energy reserves, policies, releases, AI & snapshots. */
  reserveSystem?: ReserveManagementState;
  /** Reconciled Asset Empire deeds, ownership titles, contracts, secondary listings & appraisals. */
  assetEmpire?: AssetEmpireDomainState;
  lastSavedTimestamp: number;
  highestTimestampSeen: number;
  createdAt: number;
}

export interface SerializedSupplyChainProductState {
  warehouseInventory: SerializedBigNum;
  retailInventory: SerializedBigNum;
  warehousePaidUnits?: SerializedBigNum;
  retailPaidUnits?: SerializedBigNum;
  warehousePrepaidCostBasis?: SerializedBigNum;
  warehouseUnpaidCostBasis?: SerializedBigNum;
  retailPrepaidCostBasis?: SerializedBigNum;
  retailUnpaidCostBasis?: SerializedBigNum;
  cumulativeProduced: SerializedBigNum;
  cumulativeSold: SerializedBigNum;
  storageTier?: number;
}

export interface SerializedGameState {
  schemaVersion: number;
  cash: SerializedBigNum;
  lifetimeEarned: SerializedBigNum;
  runEarned: SerializedBigNum;
  lifetimeNetProfit?: SerializedBigNum;
  totalClicks: number;
  totalPlaySeconds: number;
  worldTime?: SerializedWorldTimeState;
  businesses: Record<string, BusinessState>;
  upgrades: string[];
  expansions: string[];
  achievements: string[];
  claimedMilestones: string[];
  highestDynamicMilestoneIndex?: number;
  prestigeCount: number;
  prestige: {
    legacyPoints: SerializedBigNum;
    cosmicTokens: SerializedBigNum;
    infinityShards: SerializedBigNum;
    transcendenceEnergy: SerializedBigNum;
  };
  prestigeHistory: Array<{
    index: number;
    timestamp: number;
    lifetimeWealthAtAscension: SerializedBigNum;
    earned: {
      legacyPoints: SerializedBigNum;
      cosmicTokens: SerializedBigNum;
      infinityShards: SerializedBigNum;
      transcendenceEnergy: SerializedBigNum;
    };
    businessesOwned: number;
    sectorsActive: number;
  }>;
  settings: GameSettings;
  supplyChain?: Record<SupplyChainId, SerializedSupplyChainProductState>;
  management?: {
    procurementTier: ProcurementTier;
    staffingLevel: StaffingLevel;
    marketingTier: MarketingTier;
    mergedSectors: SectorId[];
    subsidiaryCount: number;
    totalInvestedCapital: SerializedBigNum;
    autoProduceEnabled?: boolean;
  };
  corporate?: SerializedCorporateFinanceState;
  essentialServices?: SerializedEssentialServicesState;
  research?: SerializedResearchState;
  workforce?: SerializedWorkforceState;
  workforceManagement?: SerializedWorkforceManagementState;
  playerProfile?: PlayerProfile;
  /** Absent in legacy saves before schema v23; migrated from career.personalSavings. */
  personalFinance?: SerializedPersonalFinanceState;
  shop?: SerializedShopState;
  chrono?: SerializedChronoBoostState;
  parallelOperations?: SerializedParallelOperationsState;
  banking?: SerializedBankingState;
  digitalBanking?: SerializedDigitalBankingState;
  interbank?: SerializedInterbankState;
  walletPayments?: SerializedWalletPaymentsState;
  bpe?: SerializedBpeEcosystemState;
  career?: SerializedCareerState;
  freelanceMarket?: SerializedFreelanceMarketState;
  creatorEconomy?: CreatorEconomyState;
  organization?: OrganizationState;
  corporateRegistry?: SerializedCorporateRegistryState;
  capitalMarkets?: SerializedCapitalMarketsState;
  strategyLab?: SerializedStrategyLabState;
  founderGifts?: FounderGiftState;
  executiveInbox?: ExecutiveInboxState;
  npcSocial?: NpcSocialState;
  talentAcquisition?: TalentAcquisitionState;
  workforcePolicy?: WorkforcePolicyState;
  corporateCalendar?: CorporateCalendarState;
  /** Backward-compatible optional persisted UI history. */
  notificationHistory?: GameNotification[];
  /** Optional persisted causal engine snapshot & bounded history. */
  causalEngine?: CausalWorldSimulationState;
  /** Optional persisted universal physical inventory ledger. */
  universalInventory?: UniversalInventoryState;
  /** Optional persisted Beyond Reserve Management System state. */
  reserveSystem?: ReserveManagementState;
  /** Optional persisted Asset Empire deeds, titles, contracts, listings & snapshots. */
  assetEmpire?: AssetEmpireDomainState;
  lastSavedTimestamp: number;
  highestTimestampSeen: number;
  createdAt: number;
}

export interface BusinessMetrics {
  def: BusinessDef;
  state: BusinessState;
  unlocked: boolean;
  unlockEval: RequirementEvaluation;
  capacityLimit: number;
  utilizationRatio: number;
  nextUnitCost: BigNum;
  nextLevelCost: BigNum;
  nextBranchCost: BigNum;
  revenuePerSec: BigNum;
  expensesPerSec: BigNum;
  netIncomePerSec: BigNum; // can be negative when operating loss occurs
  assetValue: BigNum;
  valuation: BigNum;
  efficiencyMult: number;
  expenseMult: number;
  isLoss: boolean;
  workforceRequired: BigNum;
  workforceAssigned: BigNum;
  workforceCoveragePct: number;
  workforceNeeds: WorkforceRoleMetric[];
  workforceEval: RequirementEvaluation;
}

export interface SectorMetrics {
  def: SectorDef;
  unlocked: boolean;
  unlockEval: RequirementEvaluation;
  industryLevel: number;
  ownedCompanies: number;
  totalUnits: number;
  totalBranches: number;
  revenuePerSec: BigNum;
  expensesPerSec: BigNum;
  netIncomePerSec: BigNum;
  assetValue: BigNum;
  valuation: BigNum;
  synergySummary: string[];
  isMerged: boolean;
}

export interface EconomicSummary {
  cash: BigNum;
  businessEnvironment: BusinessEnvironmentMetrics;
  totalAssets: BigNum;
  registeredCapitalAssetCount: number;
  registeredCapitalAssetHistoricalCost: BigNum;
  registeredCapitalAssetBookValue: BigNum;
  unassessedCapitalAssetCount: number;
  totalWealth: BigNum;
  totalValuation: BigNum;
  revenuePerSec: BigNum;
  expensesPerSec: BigNum;
  netIncomePerSec: BigNum; // genuine signed net income (can be negative!)
  researchOperatingCostPerSec: BigNum;
  researchFacilityAssets: BigNum;
  researchMaterialsValue: BigNum;
  intangibleAssets: BigNum;
  clickIncome: BigNum;
  clickMultiplier: number;
  autoClickRate: number;
  autoClickUnlocked: boolean;
  autoClickIncomePerSec: BigNum;
  totalCombinedPerSec: BigNum;
  activeSectorCount: number;
  totalBusinessesOwned: number;
  totalUnitsOwned: number;
  globalRevenueMult: number;
  globalExpenseMult: number;
  globalCapacityMult: number;
  prestigeRevenueMult: number;
  prestigeClickMult: number;
  synergyPowerMult: number;
  businesses: Record<string, BusinessMetrics>;
  sectors: Record<SectorId, SectorMetrics>;
  supplyChains: Record<SupplyChainId, SupplyChainMetrics>;
  essentialServices: EssentialServicesMetrics;
  workforce: WorkforceMetrics;
  workforcePayrollAllocation: WorkforcePayrollSnapshot;
  finance: CorporateFinanceMetrics;
  visualTier: WealthMilestoneDef['visualTier'];
  currentScaleName: string;
}

export interface OfflineAccountingClose {
  nonScRevenue: BigNum;
  supplyRevenue: BigNum;
  automationRevenue: BigNum;
  reinvestedInvestmentIncome: BigNum;
  nonScAccrualExpense: BigNum;
  nonScCashExpense: BigNum;
  supplyAccountingCogs: BigNum;
  supplyCashExpense: BigNum;
  distributionExpense: BigNum;
  prepaidCogs: BigNum;
  depreciation: BigNum;
  payrollExpense?: BigNum;
  payrollCashExpense?: BigNum;
  periodKey: string;
  postedAt: number;
  entityId: string;
  currency: string;
}

export interface OfflineReport {
  accountingClose?: OfflineAccountingClose;
  durationSeconds: number;
  capped: boolean;
  clockRollbackDetected: boolean;
  revenueEarned: BigNum;
  expensesPaid: BigNum;
  netIncomeEarned: BigNum; // cash-basis net inflow: revenueEarned - expensesPaid
  profitEarned?: BigNum; // accrual-basis operating profit, including historical inventory COGS
  autoClickEarned: BigNum;
  grossPositiveEarned: BigNum; // positive inflows added to lifetimeEarned/runEarned
  totalEarned: BigNum; // signed actual cash delta after $0 floor
  isLoss: boolean;
  unitsProduced: BigNum;
  unitsSold: BigNum;
  unitsProcured?: BigNum;
  procurementCashSpent?: BigNum;
  reinvestedDividends?: BigNum;
  marketDividendEarned?: BigNum;
  marketProfitEarned?: BigNum;
  nextCapitalMarkets?: CapitalMarketsState;
  nextCorporateRegistry?: CorporateRegistryState;
  nextManagement?: CorporateManagementState;
  nextSupplyChain: Record<SupplyChainId, SupplyChainProductState>;
  nextCorporate?: CorporateFinanceState;
  nextEssentialServices?: EssentialServicesState;
  nextWorldTime?: WorldTimeState;
  nextResearch?: ResearchState;
  nextOrganization?: OrganizationState;
  nextWorkforce?: WorkforceState;
  nextWorkforceManagement?: WorkforceManagementState;
  nextCreatorEconomy?: CreatorEconomyState;
  nextParallelOperations?: ParallelOperationsState;
  parallelNetEarned?: BigNum;
  newlyAffordableUpgrades: string[];
  topBusinesses: Array<{ name: string; netIncome: BigNum }>;
}

export interface PrestigePreview {
  eligible: boolean;
  requirements: RequirementEvaluation;
  earned: PrestigeCurrencies;
  newTotal: PrestigeCurrencies;
  currentRevMult: number;
  projectedRevMult: number;
  currentClickMult: number;
  projectedClickMult: number;
}
