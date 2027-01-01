import { getBusinessArchitecture } from '../businessArchitectureRegistry';
import { getEmpiricalSectorCalibration } from '../businessReality';
import { BUSINESSES, SECTORS, SECTOR_MAP } from '../data/industries';
import { GLOBAL_BUSINESS_VALUATION_REGISTRY } from '../globalBusinessValuation';
import type { SectorId } from '../types';
import type {
  ActivityClassification,
  BusinessArchitectureRecord,
  BusinessTierV2,
  BusinessValuationProfileV2,
  ContractValidationResult,
  FlowRole,
  PriceBasis,
  ProductDefinitionV2,
  RecognitionPolicy,
  RevenueBasis,
  UnitEconomicsProfile,
  ValuationConfidenceV2,
  ValuationMethodV2,
  WorkforceProfileContract,
} from './businessContracts';

const CONTRACT_EFFECTIVE_DATE = '2026-12-29';
const CALIBRATION_VERSION = 'v1.0-phase2';

export const PRODUCT_DEFINITIONS_V2: ReadonlyArray<ProductDefinitionV2> = [
  {
    productId: 'raw_agri_commodities',
    name: 'Raw Agricultural Commodities',
    unit: 'tonne',
    category: 'RAW_MATERIAL',
    perishability: 'SHELF_LIFE',
    qualityAttributes: ['moisture_pct', 'grade'],
    schemaVersion: 1,
  },
  {
    productId: 'food_ingredients',
    name: 'Bulk Food Ingredients',
    unit: 'tonne',
    category: 'INTERMEDIATE',
    perishability: 'SHELF_LIFE',
    qualityAttributes: ['purity_pct', 'batch_traceability'],
    schemaVersion: 1,
  },
  {
    productId: 'packaged_food',
    name: 'Packaged Finished Food',
    unit: 'case',
    category: 'FINISHED_GOOD',
    perishability: 'SHELF_LIFE',
    qualityAttributes: ['food_safety_cert', 'shelf_life_days'],
    schemaVersion: 1,
  },
  {
    productId: 'bakery_products',
    name: 'Bakery & Commissary Products',
    unit: 'tray',
    category: 'FINISHED_GOOD',
    perishability: 'COLD_CHAIN',
    qualityAttributes: ['freshness_hours'],
    schemaVersion: 1,
  },
  {
    productId: 'frontier_biomedical_pipeline',
    name: 'Frontier Biomedical R&D Output',
    unit: 'program_milestone',
    category: 'SERVICE_ENTITLEMENT',
    perishability: 'TIME_CRITICAL',
    qualityAttributes: ['clinical_phase', 'regulatory_status'],
    schemaVersion: 1,
  },
];

interface SectorContractDefault {
  revenueBasis: RevenueBasis;
  quantityUnit: string;
  priceBasis: PriceBasis;
  recognitionPolicy: RecognitionPolicy;
  defaultFlowRoles: FlowRole[];
  variableCostDrivers: string[];
  fixedCostDrivers: string[];
  capexDrivers: string[];
  workingCapitalDrivers: string[];
  defaultValuationMethod: ValuationMethodV2;
  automationExposure: number;
  scarceSkills: string[];
}

export const SECTOR_CONTRACT_DEFAULTS: Readonly<Record<SectorId, SectorContractDefault>> = {
  food: {
    revenueBasis: 'SERVICE_EPISODES',
    quantityUnit: 'guest_cover',
    priceBasis: 'PER_EPISODE',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    defaultFlowRoles: ['SERVICE_PROVIDER', 'CUSTOMER'],
    variableCostDrivers: ['food_ingredients', 'spoilage', 'packaging'],
    fixedCostDrivers: ['payroll', 'rent', 'utilities'],
    capexDrivers: ['kitchen_equipment', 'fit_out'],
    workingCapitalDrivers: ['perishable_inventory', 'supplier_terms'],
    defaultValuationMethod: 'SDE_MULTIPLE',
    automationExposure: 0.25,
    scarceSkills: ['culinary_management', 'food_safety_qa'],
  },
  retail: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'sku_unit',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    defaultFlowRoles: ['RETAILER'],
    variableCostDrivers: ['cogs_merchandise', 'shrinkage', 'fulfillment'],
    fixedCostDrivers: ['store_rent', 'payroll', 'pos_systems'],
    capexDrivers: ['store_fixtures', 'warehouse_racking'],
    workingCapitalDrivers: ['merchandise_inventory', 'payable_days'],
    defaultValuationMethod: 'EBITDA_MULTIPLE',
    automationExposure: 0.35,
    scarceSkills: ['merchandising', 'inventory_planning'],
  },
  services: {
    revenueBasis: 'SERVICE_EPISODES',
    quantityUnit: 'service_ticket',
    priceBasis: 'PER_EPISODE',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    defaultFlowRoles: ['SERVICE_PROVIDER'],
    variableCostDrivers: ['direct_labor', 'consumables'],
    fixedCostDrivers: ['branch_rent', 'admin_payroll'],
    capexDrivers: ['service_tools', 'booking_systems'],
    workingCapitalDrivers: ['accounts_receivable'],
    defaultValuationMethod: 'SDE_MULTIPLE',
    automationExposure: 0.4,
    scarceSkills: ['operations_supervision', 'client_retention'],
  },
  professional: {
    revenueBasis: 'BILLABLE_HOURS',
    quantityUnit: 'billable_hour',
    priceBasis: 'PER_HOUR',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    defaultFlowRoles: ['SERVICE_PROVIDER'],
    variableCostDrivers: ['specialist_compensation', 'subcontractors'],
    fixedCostDrivers: ['office_lease', 'professional_indemnity', 'software'],
    capexDrivers: ['research_tools', 'it_workstations'],
    workingCapitalDrivers: ['unbilled_wip', 'accounts_receivable'],
    defaultValuationMethod: 'EBITDA_MULTIPLE',
    automationExposure: 0.3,
    scarceSkills: ['licensed_advisory', 'complex_engineering'],
  },
  manufacturing: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'output_unit',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    defaultFlowRoles: ['PRODUCER'],
    variableCostDrivers: ['raw_materials', 'energy', 'yield_loss'],
    fixedCostDrivers: ['plant_payroll', 'maintenance', 'depreciation'],
    capexDrivers: ['machinery', 'plant_expansion', 'automation'],
    workingCapitalDrivers: ['raw_inventory', 'finished_goods', 'receivables'],
    defaultValuationMethod: 'EBITDA_MULTIPLE',
    automationExposure: 0.55,
    scarceSkills: ['process_engineering', 'quality_assurance'],
  },
  education_media: {
    revenueBasis: 'SUBSCRIPTION_ARR',
    quantityUnit: 'active_subscriber',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'TIME_ELAPSED',
    defaultFlowRoles: ['PRODUCER', 'PLATFORM'],
    variableCostDrivers: ['content_royalties', 'bandwidth', 'acquisition'],
    fixedCostDrivers: ['production_payroll', 'platform_ops'],
    capexDrivers: ['ip_catalog', 'studio_equipment'],
    workingCapitalDrivers: ['deferred_subscription_revenue'],
    defaultValuationMethod: 'REVENUE_MULTIPLE',
    automationExposure: 0.35,
    scarceSkills: ['ip_production', 'curriculum_design'],
  },
  realestate: {
    revenueBasis: 'RENTAL_NOI',
    quantityUnit: 'leasable_sqm',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'TIME_ELAPSED',
    defaultFlowRoles: ['STORAGE'],
    variableCostDrivers: ['property_maintenance', 'utilities', 'leasing_fees'],
    fixedCostDrivers: ['property_tax', 'insurance', 'management_fee'],
    capexDrivers: ['land_acquisition', 'structural_renovation'],
    workingCapitalDrivers: ['tenant_deposits', 'maintenance_reserves'],
    defaultValuationMethod: 'NOI_CAP_RATE',
    automationExposure: 0.15,
    scarceSkills: ['asset_management', 'lease_structuring'],
  },
  logistics: {
    revenueBasis: 'FREIGHT_VOLUME',
    quantityUnit: 'ton_km',
    priceBasis: 'PER_TON_KM',
    recognitionPolicy: 'DELIVERY',
    defaultFlowRoles: ['CARRIER'],
    variableCostDrivers: ['fuel', 'tolls_port_fees', 'linehaul_labor'],
    fixedCostDrivers: ['fleet_lease', 'maintenance', 'insurance'],
    capexDrivers: ['fleet_acquisition', 'depot_equipment'],
    workingCapitalDrivers: ['freight_receivables', 'fuel_prepayments'],
    defaultValuationMethod: 'EBITDA_MULTIPLE',
    automationExposure: 0.45,
    scarceSkills: ['fleet_dispatch', 'customs_compliance'],
  },
  finance: {
    revenueBasis: 'NET_INTEREST_MARGIN',
    quantityUnit: 'interest_earning_asset',
    priceBasis: 'SPREAD',
    recognitionPolicy: 'TIME_ELAPSED',
    defaultFlowRoles: ['FINANCIAL_INTERMEDIARY'],
    variableCostDrivers: ['funding_cost', 'credit_loss_provisions'],
    fixedCostDrivers: ['compliance', 'risk_payroll', 'core_banking_it'],
    capexDrivers: ['risk_infrastructure', 'regulatory_capital'],
    workingCapitalDrivers: ['liquid_reserves', 'settlement_float'],
    defaultValuationMethod: 'NAV',
    automationExposure: 0.5,
    scarceSkills: ['credit_underwriting', 'regulatory_compliance'],
  },
  energy: {
    revenueBasis: 'ENERGY_MWH',
    quantityUnit: 'MWh',
    priceBasis: 'PER_MWH',
    recognitionPolicy: 'DELIVERY',
    defaultFlowRoles: ['PRODUCER'],
    variableCostDrivers: ['fuel_feedstock', 'grid_losses', 'carbon_compliance'],
    fixedCostDrivers: ['plant_om', 'insurance', 'site_lease'],
    capexDrivers: ['generation_capacity', 'grid_interconnect'],
    workingCapitalDrivers: ['fuel_reserves', 'settlement_receivables'],
    defaultValuationMethod: 'DCF',
    automationExposure: 0.4,
    scarceSkills: ['power_systems_engineering', 'grid_operations'],
  },
  utilities: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'cubic_meter',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    defaultFlowRoles: ['PRODUCER', 'SERVICE_PROVIDER'],
    variableCostDrivers: ['treatment_chemicals', 'pumping_energy', 'sludge_disposal'],
    fixedCostDrivers: ['concession_maintenance', 'environmental_testing'],
    capexDrivers: ['pipeline_network', 'treatment_plants'],
    workingCapitalDrivers: ['utility_receivables', 'regulatory_escrow'],
    defaultValuationMethod: 'DCF',
    automationExposure: 0.35,
    scarceSkills: ['environmental_engineering', 'utility_compliance'],
  },
  tech: {
    revenueBasis: 'SUBSCRIPTION_ARR',
    quantityUnit: 'active_seat',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'TIME_ELAPSED',
    defaultFlowRoles: ['PLATFORM', 'SERVICE_PROVIDER'],
    variableCostDrivers: ['cloud_compute', 'inference_energy', 'support'],
    fixedCostDrivers: ['rd_engineering', 'security_compliance'],
    capexDrivers: ['data_center_hardware', 'software_rd'],
    workingCapitalDrivers: ['deferred_revenue', 'annual_prepayments'],
    defaultValuationMethod: 'ARR_MULTIPLE',
    automationExposure: 0.6,
    scarceSkills: ['systems_engineering', 'ml_research'],
  },
  healthcare: {
    revenueBasis: 'SERVICE_EPISODES',
    quantityUnit: 'patient_episode',
    priceBasis: 'PER_EPISODE',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    defaultFlowRoles: ['SERVICE_PROVIDER'],
    variableCostDrivers: ['medical_consumables', 'reagents', 'clinical_labor'],
    fixedCostDrivers: ['accreditation', 'facility_om', 'malpractice_insurance'],
    capexDrivers: ['diagnostic_equipment', 'clinical_suites'],
    workingCapitalDrivers: ['insurer_receivables', 'pharma_stock'],
    defaultValuationMethod: 'EBITDA_MULTIPLE',
    automationExposure: 0.25,
    scarceSkills: ['licensed_clinicians', 'clinical_qa'],
  },
  aerospace: {
    revenueBasis: 'CONTRACT_MILESTONES',
    quantityUnit: 'mission_milestone',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'MILESTONE',
    defaultFlowRoles: ['PRODUCER', 'CARRIER'],
    variableCostDrivers: ['propellants', 'flight_hardware', 'launch_insurance'],
    fixedCostDrivers: ['systems_engineering', 'range_operations'],
    capexDrivers: ['launch_vehicles', 'orbital_assets'],
    workingCapitalDrivers: ['milestone_billings', 'customer_deposits'],
    defaultValuationMethod: 'DCF',
    automationExposure: 0.35,
    scarceSkills: ['aerospace_systems', 'mission_assurance'],
  },
  frontier_biotech: {
    revenueBasis: 'CONTRACT_MILESTONES',
    quantityUnit: 'rd_milestone',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'MILESTONE',
    defaultFlowRoles: ['PRODUCER', 'SERVICE_PROVIDER'],
    variableCostDrivers: ['lab_reagents', 'clinical_trials', 'bioinformatics_compute'],
    fixedCostDrivers: ['principal_scientists', 'biosafety_compliance'],
    capexDrivers: ['bioreactors', 'cleanroom_facilities'],
    workingCapitalDrivers: ['grant_receivables', 'rd_burn_reserve'],
    defaultValuationMethod: 'RISK_ADJUSTED_PIPELINE',
    automationExposure: 0.3,
    scarceSkills: ['bioprocess_engineering', 'bioinformatics', 'orbital_lab_ops'],
  },
};

interface BusinessContractOverride {
  revenueBasis?: RevenueBasis;
  quantityUnit?: string;
  priceBasis?: PriceBasis;
  recognitionPolicy?: RecognitionPolicy;
  flowRoles?: FlowRole[];
  inputProductIds?: string[];
  outputProductIds?: string[];
  valuationMethod?: ValuationMethodV2;
  calibrationNotes?: string;
}

const BUSINESS_CONTRACT_OVERRIDES: Readonly<Record<string, BusinessContractOverride>> = {
  agri_plantation: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'tonne',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    flowRoles: ['PRODUCER'],
    inputProductIds: [],
    outputProductIds: ['raw_agri_commodities'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'Primary agricultural stage outputs raw_agri_commodities only.',
  },
  food_factory: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'tonne',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    flowRoles: ['PROCESSOR'],
    inputProductIds: ['raw_agri_commodities'],
    outputProductIds: ['food_ingredients'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'ADR v1.1: Bulk Food Processing & Ingredients intermediate stage.',
  },
  food_manufacturing: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'case',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    flowRoles: ['PROCESSOR'],
    inputProductIds: ['food_ingredients'],
    outputProductIds: ['packaged_food'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'ADR v1.1: Packaged & Value-Added Food Manufacturing finished stage.',
  },
  bakery: {
    revenueBasis: 'UNITS_SOLD',
    quantityUnit: 'tray',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'DELIVERY',
    flowRoles: ['PROCESSOR'],
    inputProductIds: ['food_ingredients'],
    outputProductIds: ['bakery_products'],
    valuationMethod: 'SDE_MULTIPLE',
    calibrationNotes: 'Commissary bakery output remains distinct from packaged_food.',
  },
  restaurant: {
    flowRoles: ['SERVICE_PROVIDER', 'CUSTOMER'],
    inputProductIds: ['food_ingredients', 'packaged_food'],
    outputProductIds: [],
  },
  cloud_kitchen: {
    flowRoles: ['SERVICE_PROVIDER', 'CUSTOMER'],
    inputProductIds: ['food_ingredients', 'packaged_food'],
    outputProductIds: [],
  },
  freight_forwarder: {
    revenueBasis: 'FREIGHT_VOLUME',
    quantityUnit: 'shipment_coordinated',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['FORWARDER'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'ADR v1.1: Coordination fee only; never adds owned physical carrier capacity.',
  },
  warehouse: {
    revenueBasis: 'RENTAL_NOI',
    quantityUnit: 'pallet_slot',
    priceBasis: 'PER_UNIT',
    recognitionPolicy: 'TIME_ELAPSED',
    flowRoles: ['STORAGE'],
    valuationMethod: 'NOI_CAP_RATE',
  },
  global_marketplace: {
    revenueBasis: 'GMV_TAKE_RATE',
    quantityUnit: 'gmv_usd',
    priceBasis: 'PERCENT_OF_GMV',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['PLATFORM'],
    valuationMethod: 'REVENUE_MULTIPLE',
    calibrationNotes: 'Recognizes platform take rate / fees; GMV is volume, not revenue.',
  },
  vertical_marketplace: {
    revenueBasis: 'GMV_TAKE_RATE',
    quantityUnit: 'gmv_usd',
    priceBasis: 'PERCENT_OF_GMV',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['PLATFORM'],
    valuationMethod: 'REVENUE_MULTIPLE',
    calibrationNotes: 'Recognizes platform take rate / fees; GMV is volume, not revenue.',
  },
  global_financial_corp: {
    revenueBasis: 'UNDERWRITING_FEES',
    quantityUnit: 'mandate_deal',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'MILESTONE',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'ADR v1.1: Investment banking & advisory fees only; IPO proceeds stay in central Capital Markets.',
  },
  asset_management: {
    revenueBasis: 'AUM_FEE',
    quantityUnit: 'aum_usd',
    priceBasis: 'PERCENT_OF_AUM',
    recognitionPolicy: 'TIME_ELAPSED',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'Recognizes management/performance fees, never AUM principal.',
  },
  investment_management: {
    revenueBasis: 'AUM_FEE',
    quantityUnit: 'aum_usd',
    priceBasis: 'PERCENT_OF_AUM',
    recognitionPolicy: 'TIME_ELAPSED',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'EBITDA_MULTIPLE',
  },
  pension_fund: {
    revenueBasis: 'AUM_FEE',
    quantityUnit: 'aum_usd',
    priceBasis: 'PERCENT_OF_AUM',
    recognitionPolicy: 'TIME_ELAPSED',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'NAV',
  },
  insurance: {
    revenueBasis: 'INSURANCE_PREMIUMS',
    quantityUnit: 'policy_in_force',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'TIME_ELAPSED',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'NAV',
  },
  insurance_agent: {
    revenueBasis: 'CONTRACT_MILESTONES',
    quantityUnit: 'policy_placed',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'SDE_MULTIPLE',
  },
  insurance_broker: {
    revenueBasis: 'CONTRACT_MILESTONES',
    quantityUnit: 'policy_placed',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['FINANCIAL_INTERMEDIARY'],
    valuationMethod: 'EBITDA_MULTIPLE',
  },
  construction_contractor: {
    revenueBasis: 'PROJECT_BACKLOG',
    quantityUnit: 'project_milestone',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'MILESTONE',
    flowRoles: ['SERVICE_PROVIDER'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'Project backlog contractor; must not use NOI_CAP_RATE.',
  },
  property_brokerage: {
    revenueBasis: 'CONTRACT_MILESTONES',
    quantityUnit: 'transaction_closed',
    priceBasis: 'PER_CONTRACT',
    recognitionPolicy: 'SERVICE_PERFORMANCE',
    flowRoles: ['SERVICE_PROVIDER'],
    valuationMethod: 'EBITDA_MULTIPLE',
    calibrationNotes: 'Commission brokerage; must not use NOI_CAP_RATE.',
  },
  biotechnology: {
    inputProductIds: [],
    outputProductIds: ['frontier_biomedical_pipeline'],
    valuationMethod: 'RISK_ADJUSTED_PIPELINE',
    calibrationNotes: 'Frontier R&D pipeline; not mature recurring cash flow.',
  },
  advanced_research_center: {
    inputProductIds: [],
    outputProductIds: ['frontier_biomedical_pipeline'],
    valuationMethod: 'RISK_ADJUSTED_PIPELINE',
    calibrationNotes: 'Frontier biological research center; pipeline-adjusted valuation.',
  },
};

function mapSectorTier(tier: string): BusinessTierV2 {
  if (tier === 'orbital') return 'orbital';
  if (tier === 'global') return 'global';
  return 'terrestrial';
}

function mapValuationConfidence(confidence: string): ValuationConfidenceV2 {
  switch (confidence) {
    case 'OBSERVED':
      return 'OBSERVED';
    case 'CONTRACTUAL':
      return 'CONTRACTUAL';
    case 'APPRAISED':
      return 'APPRAISED';
    case 'USER_PROVIDED_UNVERIFIED':
      return 'USER_PROVIDED_UNVERIFIED';
    case 'UNASSESSED':
      return 'UNASSESSED';
    default:
      return 'SIMULATED_BASELINE';
  }
}

export const UNIT_ECONOMICS_PROFILES: Readonly<Record<string, UnitEconomicsProfile>> =
  Object.fromEntries(
    BUSINESSES.map((biz) => {
      const def = SECTOR_CONTRACT_DEFAULTS[biz.sectorId];
      const ov = BUSINESS_CONTRACT_OVERRIDES[biz.id];
      const arch = getBusinessArchitecture(biz.id)!;
      const cal = getEmpiricalSectorCalibration(biz.sectorId);
      const profileId = `ue_${biz.id}`;

      const profile: UnitEconomicsProfile = {
        id: profileId,
        archetypeId: arch.archetype,
        revenueBasis: ov?.revenueBasis ?? def.revenueBasis,
        quantityUnit: ov?.quantityUnit ?? def.quantityUnit,
        priceBasis: ov?.priceBasis ?? def.priceBasis,
        variableCostDrivers: [...def.variableCostDrivers],
        fixedCostDrivers: [...def.fixedCostDrivers],
        capexDrivers: [...def.capexDrivers],
        workingCapitalDrivers: [...def.workingCapitalDrivers],
        recognitionPolicy: ov?.recognitionPolicy ?? def.recognitionPolicy,
        empiricalReference: {
          metric: biz.sectorId === 'finance' ? 'NIM' : biz.sectorId === 'realestate' ? 'NOI_MARGIN' : 'GROSS_MARGIN',
          median: cal.empiricalGrossMarginPct,
          geography: 'GLOBAL',
          period: '2026',
          source: 'src/engine/businessReality.ts EMPIRICAL_SECTOR_CALIBRATION',
          confidence: 'MODELLED',
        },
        simulationCalibration: {
          version: CALIBRATION_VERSION,
          evidenceClass: ov?.calibrationNotes ? 'EMPIRICAL_CALIBRATION' : 'BALANCE_PARAMETER',
          notes:
            ov?.calibrationNotes ??
            `Inherited sector default (${biz.sectorId}) pending Phase 5 archetype calibration.`,
        },
      };
      return [profileId, profile];
    })
  );

export const WORKFORCE_PROFILE_CONTRACTS: Readonly<Record<string, WorkforceProfileContract>> =
  Object.fromEntries(
    BUSINESSES.map((biz) => {
      const def = SECTOR_CONTRACT_DEFAULTS[biz.sectorId];
      const arch = getBusinessArchitecture(biz.id)!;
      const profileId = `wf_${biz.id}`;

      const contract: WorkforceProfileContract = {
        id: profileId,
        archetypeId: arch.archetype,
        roles: [
          {
            roleId: 'general_manager',
            employeesPerUnit: 1,
            employeesPerBranch: 1,
            education: 'tertiary',
            wageWeight: 2.2,
            critical: true,
          },
        ],
        minimumCoveragePct: 70,
        productivityCurveId: `curve_${biz.sectorId}`,
        automationExposure: def.automationExposure,
        scarceSkills: [...def.scarceSkills],
        profileVersion: 1,
      };
      return [profileId, contract];
    })
  );

export const VALUATION_PROFILES_V2: Readonly<Record<string, BusinessValuationProfileV2>> =
  Object.fromEntries(
    BUSINESSES.map((biz) => {
      const def = SECTOR_CONTRACT_DEFAULTS[biz.sectorId];
      const ov = BUSINESS_CONTRACT_OVERRIDES[biz.id];
      const legacyVal = GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[biz.id];
      const profileId = `val_${biz.id}`;

      const profile: BusinessValuationProfileV2 = {
        profileId,
        businessId: biz.id,
        archetypeId: legacyVal.archetype,
        method: ov?.valuationMethod ?? def.defaultValuationMethod,
        currency: legacyVal.currency,
        region: legacyVal.regionId,
        effectiveDate: CONTRACT_EFFECTIVE_DATE,
        confidence: mapValuationConfidence(legacyVal.confidence),
        source: legacyVal.source,
        assumptions: [...legacyVal.notes],
        riskAdjustments: ['legacy_sector_baseline_transition'],
      };
      return [profileId, profile];
    })
  );

export const BUSINESS_ARCHITECTURE_RECORDS: ReadonlyArray<BusinessArchitectureRecord> =
  BUSINESSES.map((biz) => {
    const sector = SECTOR_MAP[biz.sectorId];
    const def = SECTOR_CONTRACT_DEFAULTS[biz.sectorId];
    const ov = BUSINESS_CONTRACT_OVERRIDES[biz.id];
    const arch = getBusinessArchitecture(biz.id)!;

    const classifications: ActivityClassification[] = [
      {
        system: 'ISIC_REV5',
        code: arch.activityClassification.isicCode,
        label: arch.activityClassification.sectorTag,
        isPrimary: true,
        effectiveFrom: CONTRACT_EFFECTIVE_DATE,
        sourceRef: 'src/engine/businessCardMetrics.ts',
      },
      {
        system: 'KBLI_2025',
        code: arch.activityClassification.kbli2025Code,
        label: arch.activityClassification.sectorTag,
        isPrimary: false,
        effectiveFrom: CONTRACT_EFFECTIVE_DATE,
        sourceRef: 'src/engine/businessCardMetrics.ts',
      },
    ];

    return {
      businessId: biz.id,
      displayName: biz.name,
      sectorId: biz.sectorId,
      archetypeId: arch.archetype,
      classifications,
      tier: mapSectorTier(sector.tier),
      inputProductIds: ov?.inputProductIds ? [...ov.inputProductIds] : [],
      outputProductIds: ov?.outputProductIds ? [...ov.outputProductIds] : [],
      operatingModelId: `om_${biz.id}`,
      unitEconomicsProfileId: `ue_${biz.id}`,
      workforceProfileId: `wf_${biz.id}`,
      valuationProfileId: `val_${biz.id}`,
      flowRoles: ov?.flowRoles ? [...ov.flowRoles] : [...def.defaultFlowRoles],
      schemaVersion: 1,
    };
  });

const RECORD_MAP: Readonly<Record<string, BusinessArchitectureRecord>> = Object.fromEntries(
  BUSINESS_ARCHITECTURE_RECORDS.map((r) => [r.businessId, r])
);

export function getBusinessArchitectureRecord(
  businessId: string
): BusinessArchitectureRecord | undefined {
  return RECORD_MAP[businessId];
}

export function getUnitEconomicsProfile(businessId: string): UnitEconomicsProfile | undefined {
  const rec = RECORD_MAP[businessId];
  return rec ? UNIT_ECONOMICS_PROFILES[rec.unitEconomicsProfileId] : undefined;
}

export function getWorkforceProfileContract(
  businessId: string
): WorkforceProfileContract | undefined {
  const rec = RECORD_MAP[businessId];
  return rec ? WORKFORCE_PROFILE_CONTRACTS[rec.workforceProfileId] : undefined;
}

export function getValuationProfileV2(
  businessId: string
): BusinessValuationProfileV2 | undefined {
  const rec = RECORD_MAP[businessId];
  return rec ? VALUATION_PROFILES_V2[rec.valuationProfileId] : undefined;
}

export function validateBusinessContracts(
  records: ReadonlyArray<BusinessArchitectureRecord> = BUSINESS_ARCHITECTURE_RECORDS,
  products: ReadonlyArray<ProductDefinitionV2> = PRODUCT_DEFINITIONS_V2
): ContractValidationResult {
  const errors: string[] = [];
  const validSectorIds = new Set(SECTORS.map((s) => s.id));
  const productIds = new Set<string>();

  for (const prod of products) {
    if (productIds.has(prod.productId)) {
      errors.push(`Duplicate productId: ${prod.productId}`);
    }
    productIds.add(prod.productId);
  }

  const seenBizIds = new Set<string>();
  const singleStageOwners = new Map<string, string>();

  for (const rec of records) {
    if (seenBizIds.has(rec.businessId)) {
      errors.push(`Duplicate businessId in contracts: ${rec.businessId}`);
    }
    seenBizIds.add(rec.businessId);

    if (!validSectorIds.has(rec.sectorId)) {
      errors.push(`Invalid sectorId ${rec.sectorId} for ${rec.businessId}`);
    }
    if (!rec.archetypeId) {
      errors.push(`Missing archetypeId for ${rec.businessId}`);
    }
    if (rec.classifications.length === 0) {
      errors.push(`Missing activity classifications for ${rec.businessId}`);
    }
    if (rec.flowRoles.length === 0) {
      errors.push(`Missing flowRoles for ${rec.businessId}`);
    }

    const ue = UNIT_ECONOMICS_PROFILES[rec.unitEconomicsProfileId];
    if (!ue) {
      errors.push(`Missing UnitEconomicsProfile ${rec.unitEconomicsProfileId} for ${rec.businessId}`);
    }
    const wf = WORKFORCE_PROFILE_CONTRACTS[rec.workforceProfileId];
    if (!wf) {
      errors.push(`Missing WorkforceProfileContract ${rec.workforceProfileId} for ${rec.businessId}`);
    }
    const val = VALUATION_PROFILES_V2[rec.valuationProfileId];
    if (!val) {
      errors.push(`Missing BusinessValuationProfileV2 ${rec.valuationProfileId} for ${rec.businessId}`);
    }

    for (const prodId of [...rec.inputProductIds, ...rec.outputProductIds]) {
      if (!productIds.has(prodId)) {
        errors.push(`Business ${rec.businessId} references unknown productId ${prodId}`);
      }
    }

    // Food stage uniqueness: one canonical producer per physical food product
    for (const outProd of rec.outputProductIds) {
      if (outProd === 'frontier_biomedical_pipeline') continue;
      const existingOwner = singleStageOwners.get(outProd);
      if (existingOwner && existingOwner !== rec.businessId) {
        errors.push(`Duplicate canonical output producer for ${outProd}: ${existingOwner}, ${rec.businessId}`);
      }
      singleStageOwners.set(outProd, rec.businessId);
    }

    // ADR & accounting-integrity contract guardrails
    if (rec.businessId === 'freight_forwarder' && rec.flowRoles.includes('CARRIER')) {
      errors.push('freight_forwarder must use FORWARDER role, not CARRIER');
    }
    if (
      (rec.businessId === 'global_marketplace' || rec.businessId === 'vertical_marketplace') &&
      ue?.revenueBasis === 'UNITS_SOLD'
    ) {
      errors.push(`${rec.businessId} must use GMV_TAKE_RATE, not UNITS_SOLD`);
    }
    if (
      (rec.businessId === 'construction_contractor' || rec.businessId === 'property_brokerage') &&
      val?.method === 'NOI_CAP_RATE'
    ) {
      errors.push(`${rec.businessId} must not use NOI_CAP_RATE valuation`);
    }
    if (
      (rec.businessId === 'biotechnology' || rec.businessId === 'advanced_research_center') &&
      (val?.method === 'EBITDA_MULTIPLE' || val?.method === 'SDE_MULTIPLE')
    ) {
      errors.push(`${rec.businessId} must use pipeline valuation, not mature cash-flow multiple`);
    }
  }

  return {
    ok: errors.length === 0,
    recordCount: records.length,
    errors,
  };
}
