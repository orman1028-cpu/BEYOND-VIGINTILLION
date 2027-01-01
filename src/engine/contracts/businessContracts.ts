import type { SectorId } from '../types';

export type ActivityCodeSystem = 'KBLI_2025' | 'ISIC_REV5';

export type FlowRole =
  | 'PRODUCER'
  | 'PROCESSOR'
  | 'STORAGE'
  | 'CARRIER'
  | 'FORWARDER'
  | 'RETAILER'
  | 'CUSTOMER'
  | 'SERVICE_PROVIDER'
  | 'FINANCIAL_INTERMEDIARY'
  | 'PLATFORM';

export type BusinessTierV2 = 'terrestrial' | 'global' | 'orbital';

export interface ActivityClassification {
  system: ActivityCodeSystem;
  code: string;
  label: string;
  isPrimary: boolean;
  shareOfActivityPct?: number;
  effectiveFrom: string;
  sourceRef: string;
}

export interface BusinessArchitectureRecord {
  businessId: string;
  displayName: string;
  sectorId: SectorId;
  archetypeId: string;
  classifications: ActivityClassification[];
  tier: BusinessTierV2;
  inputProductIds: string[];
  outputProductIds: string[];
  operatingModelId: string;
  unitEconomicsProfileId: string;
  workforceProfileId: string;
  valuationProfileId: string;
  flowRoles: FlowRole[];
  schemaVersion: 1;
}

export type RevenueBasis =
  | 'UNITS_SOLD'
  | 'SERVICE_EPISODES'
  | 'BILLABLE_HOURS'
  | 'CONTRACT_MILESTONES'
  | 'SUBSCRIPTION_ARR'
  | 'GMV_TAKE_RATE'
  | 'AUM_FEE'
  | 'NET_INTEREST_MARGIN'
  | 'INSURANCE_PREMIUMS'
  | 'UNDERWRITING_FEES'
  | 'ROYALTY'
  | 'RENTAL_NOI'
  | 'ENERGY_MWH'
  | 'FREIGHT_VOLUME'
  | 'PROJECT_BACKLOG';

export type PriceBasis =
  | 'PER_UNIT'
  | 'PER_HOUR'
  | 'PER_EPISODE'
  | 'PER_CONTRACT'
  | 'PERCENT_OF_GMV'
  | 'PERCENT_OF_AUM'
  | 'SPREAD'
  | 'PER_MWH'
  | 'PER_TON_KM';

export type RecognitionPolicy =
  | 'DELIVERY'
  | 'SERVICE_PERFORMANCE'
  | 'MILESTONE'
  | 'TIME_ELAPSED';

export type EmpiricalMarginMetric =
  | 'GROSS_MARGIN'
  | 'EBITDA_MARGIN'
  | 'EBIT_MARGIN'
  | 'NET_MARGIN'
  | 'NOI_MARGIN'
  | 'NIM'
  | 'LOSS_RATIO'
  | 'OPERATING_COST_PER_UNIT';

export type EvidenceClass = 'EMPIRICAL_CALIBRATION' | 'BALANCE_PARAMETER' | 'UNVERIFIED';

export interface UnitEconomicsProfile {
  id: string;
  archetypeId: string;
  revenueBasis: RevenueBasis;
  quantityUnit: string;
  priceBasis: PriceBasis;
  variableCostDrivers: string[];
  fixedCostDrivers: string[];
  capexDrivers: string[];
  workingCapitalDrivers: string[];
  qualityYieldMetric?: string;
  utilizationMetric?: string;
  demandMetric?: string;
  recognitionPolicy: RecognitionPolicy;
  empiricalReference?: {
    metric: EmpiricalMarginMetric;
    low?: number;
    median?: number;
    high?: number;
    geography: string;
    period: string;
    source: string;
    confidence: 'OBSERVED' | 'MODELLED' | 'USER_PROVIDED_UNVERIFIED';
  };
  simulationCalibration: {
    version: string;
    evidenceClass: EvidenceClass;
    notes: string;
  };
}

export interface ProductDefinitionV2 {
  productId: string;
  name: string;
  unit: string;
  category: 'RAW_MATERIAL' | 'INTERMEDIATE' | 'FINISHED_GOOD' | 'DIGITAL_GOOD' | 'SERVICE_ENTITLEMENT';
  perishability: 'NONE' | 'SHELF_LIFE' | 'COLD_CHAIN' | 'TIME_CRITICAL';
  qualityAttributes: string[];
  schemaVersion: 1;
}

export interface WorkforceRoleNeedV2 {
  roleId: string;
  employeesPerUnit: number;
  employeesPerBranch?: number;
  employeesPerCapacityUnit?: number;
  education: 'basic' | 'vocational' | 'tertiary' | 'advanced';
  wageWeight: number;
  critical: boolean;
}

export interface WorkforceProfileContract {
  id: string;
  archetypeId: string;
  roles: WorkforceRoleNeedV2[];
  minimumCoveragePct: number;
  productivityCurveId: string;
  automationExposure: number;
  scarceSkills: string[];
  profileVersion: 1;
}

export type ValuationMethodV2 =
  | 'SDE_MULTIPLE'
  | 'EBITDA_MULTIPLE'
  | 'REVENUE_MULTIPLE'
  | 'ARR_MULTIPLE'
  | 'NOI_CAP_RATE'
  | 'DCF'
  | 'NAV'
  | 'REPLACEMENT_COST'
  | 'RISK_ADJUSTED_PIPELINE';

export type ValuationConfidenceV2 =
  | 'OBSERVED'
  | 'CONTRACTUAL'
  | 'APPRAISED'
  | 'SIMULATED_BASELINE'
  | 'USER_PROVIDED_UNVERIFIED'
  | 'UNASSESSED';

export interface BusinessValuationProfileV2 {
  profileId: string;
  businessId: string;
  archetypeId: string;
  method: ValuationMethodV2;
  currency: string;
  region: string;
  effectiveDate: string;
  confidence: ValuationConfidenceV2;
  source: string;
  assumptions: string[];
  riskAdjustments: string[];
}

export interface ContractValidationResult {
  ok: boolean;
  recordCount: number;
  errors: string[];
}
