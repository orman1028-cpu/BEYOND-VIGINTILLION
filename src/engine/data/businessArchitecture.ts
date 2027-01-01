import { BUSINESS_MAP, BUSINESSES, SECTOR_MAP, SECTORS } from './industries';
import { SUPPLY_CHAINS } from './supplyChain';
import type { SectorId } from '../types';

/**
 * Phase 2 contract registry.
 *
 * This module is metadata-only: it does not change cash flow, production,
 * workforce calculations, valuation calculations, save serialization or inventory.
 * Numeric legacy values remain classified as simulation/balance inputs until a
 * separate phase provides source-backed calibration.
 */

export type BusinessId = string;
export type ProductId = string;
export type ActivityCodeSystem = 'KBLI_2025' | 'ISIC_REV5';
export type ClassificationStatus = 'VERIFIED' | 'PENDING_SOURCE_VERIFICATION' | 'NOT_APPLICABLE';

export interface ActivityClassification {
  system: ActivityCodeSystem;
  code: string;
  label: string;
  isPrimary: boolean;
  shareOfActivityPct?: number;
  effectiveFrom: string;
  sourceRef: string;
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

export type RevenueRecognitionPolicy = 'DELIVERY' | 'SERVICE_PERFORMANCE' | 'MILESTONE' | 'TIME_ELAPSED';
export type EvidenceClass = 'EMPIRICAL_CALIBRATION' | 'BALANCE_PARAMETER' | 'UNVERIFIED';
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

export type ProductCategory = 'RAW_MATERIAL' | 'INTERMEDIATE' | 'FINISHED_GOOD' | 'DIGITAL_GOOD' | 'SERVICE_ENTITLEMENT';
export type ProductLifecycle = 'LEGACY_ACTIVE' | 'PLANNED_PHASE4';

export interface NumericParameterEvidence {
  value: number;
  evidenceClass: EvidenceClass;
  notes: string;
}

export interface UnitEconomicsProfile {
  id: string;
  archetypeId: BusinessArchetypeId;
  revenueBasis: RevenueBasis;
  quantityUnit: string;
  priceBasis: PriceBasis;
  variableCostDrivers: readonly string[];
  fixedCostDrivers: readonly string[];
  capexDrivers: readonly string[];
  workingCapitalDrivers: readonly string[];
  qualityYieldMetric?: string;
  utilizationMetric?: string;
  demandMetric?: string;
  recognitionPolicy: RevenueRecognitionPolicy;
  empiricalReference?: {
    metric: 'GROSS_MARGIN' | 'EBITDA_MARGIN' | 'EBIT_MARGIN' | 'NET_MARGIN' | 'NOI_MARGIN' | 'NIM' | 'LOSS_RATIO' | 'OPERATING_COST_PER_UNIT';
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
  schemaVersion: 1;
}

export interface WorkforceProfile {
  id: string;
  archetypeId: BusinessArchetypeId;
  roleIds: readonly string[];
  criticalRoleIds: readonly string[];
  numericAssumptions: readonly NumericParameterEvidence[];
  minimumCoveragePct?: NumericParameterEvidence;
  automationExposure?: NumericParameterEvidence;
  productivityCurveId: string;
  scarceSkills: readonly string[];
  profileVersion: 1;
  notes: string;
}

export type ValuationMethod =
  | 'SDE_MULTIPLE'
  | 'EBITDA_MULTIPLE'
  | 'REVENUE_MULTIPLE'
  | 'ARR_MULTIPLE'
  | 'NOI_CAP_RATE'
  | 'DCF'
  | 'NAV'
  | 'REPLACEMENT_COST'
  | 'RISK_ADJUSTED_PIPELINE';

export interface BusinessValuationProfileV2 {
  profileId: string;
  archetypeId: BusinessArchetypeId;
  method: ValuationMethod;
  currency: string;
  region: string;
  effectiveDate: string;
  confidence: 'OBSERVED' | 'CONTRACTUAL' | 'APPRAISED' | 'SIMULATED_BASELINE' | 'USER_PROVIDED_UNVERIFIED' | 'UNASSESSED';
  source: string;
  assumptions: readonly string[];
  riskAdjustments: readonly string[];
  schemaVersion: 1;
}

export interface ProductDefinition {
  productId: ProductId;
  name: string;
  unit: string;
  category: ProductCategory;
  qualityAttributes: readonly string[];
  lifecycle: ProductLifecycle;
  schemaVersion: 1;
}

export interface ProductFlowMembership {
  chainId: string;
  productId: ProductId;
  businessId: BusinessId;
  role: 'PRODUCER' | 'STORAGE' | 'CARRIER' | 'FORWARDER' | 'RETAILER';
  lifecycle: 'LEGACY_ACTIVE';
}

export interface PlannedProductStageContract {
  stageId: string;
  businessId: BusinessId;
  inputProductIds: readonly ProductId[];
  outputProductId: ProductId;
  role: 'PRODUCER' | 'PROCESSOR';
  activationPhase: 'PHASE_4';
  schemaVersion: 1;
}

export interface BusinessArchetypeDefinition {
  label: string;
  description: string;
  operatingModelId: string;
  unitEconomicsTemplateId: UnitEconomicsTemplateId;
  workforceTemplateId: WorkforceTemplateId;
  valuationTemplateId: ValuationTemplateId;
  flowRoles: readonly FlowRole[];
}

export interface BusinessArchitectureRecord {
  businessId: BusinessId;
  displayName: string;
  sectorId: SectorId;
  archetypeId: BusinessArchetypeId;
  classifications: readonly ActivityClassification[];
  classificationStatus: ClassificationStatus;
  classificationNotes: string;
  tier: 'terrestrial' | 'global' | 'orbital';
  inputProductIds: readonly ProductId[];
  outputProductIds: readonly ProductId[];
  operatingModelId: string;
  unitEconomicsProfileId: string;
  workforceProfileId: string;
  valuationProfileId: string;
  flowRoles: readonly FlowRole[];
  schemaVersion: 1;
}

type UnitEconomicsTemplateId =
  | 'PRODUCT_SALES'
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
  | 'PROJECT_BACKLOG'
  | 'TICKET_SALES';

type WorkforceTemplateId =
  | 'HOSPITALITY'
  | 'AGRICULTURE'
  | 'RETAIL'
  | 'ECOMMERCE'
  | 'PLATFORM'
  | 'MANUFACTURING'
  | 'PHARMACEUTICAL'
  | 'SHIPBUILDING'
  | 'LOGISTICS'
  | 'AVIATION'
  | 'CRUISE_OPERATIONS'
  | 'PROPERTY'
  | 'CONSTRUCTION'
  | 'ENERGY'
  | 'FINANCE'
  | 'TECHNOLOGY'
  | 'HEALTHCARE'
  | 'BIOMEDICAL'
  | 'AEROSPACE'
  | 'PROFESSIONAL'
  | 'BUSINESS_SERVICES'
  | 'UTILITIES'
  | 'EDUCATION_MEDIA';

type ValuationTemplateId =
  | 'OPERATING_EARNINGS'
  | 'RECURRING_REVENUE'
  | 'PROPERTY_NOI'
  | 'CONTRACTED_CASHFLOW'
  | 'FINANCIAL_BALANCE_SHEET'
  | 'ASSET_REPLACEMENT'
  | 'RISK_ADJUSTED_PIPELINE'
  | 'PROJECT_BACKLOG'
  | 'SERVICE_EARNINGS'
  | 'PLATFORM_REVENUE';

const archetype = (
  label: string,
  description: string,
  operatingModelId: string,
  unitEconomicsTemplateId: UnitEconomicsTemplateId,
  workforceTemplateId: WorkforceTemplateId,
  valuationTemplateId: ValuationTemplateId,
  flowRoles: readonly FlowRole[]
): BusinessArchetypeDefinition => ({
  label,
  description,
  operatingModelId,
  unitEconomicsTemplateId,
  workforceTemplateId,
  valuationTemplateId,
  flowRoles,
});

export const BUSINESS_ARCHETYPE_DEFINITIONS = {
  food_service_operator: archetype('Food Service Operator', 'Customer-facing prepared-food sales with throughput, cover count and average ticket drivers.', 'food_service', 'SERVICE_EPISODES', 'HOSPITALITY', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER', 'CUSTOMER']),
  bakery_commissary: archetype('Bakery & Commissary', 'Fresh bakery and commissary output with batch yield, spoilage and daily sell-through.', 'bakery_commissary', 'PRODUCT_SALES', 'HOSPITALITY', 'OPERATING_EARNINGS', ['PRODUCER', 'PROCESSOR', 'SERVICE_PROVIDER']),
  agricultural_producer: archetype('Agricultural Producer', 'Primary crop and agricultural commodity production exposed to yield, weather and seasonality.', 'agricultural_production', 'PRODUCT_SALES', 'AGRICULTURE', 'ASSET_REPLACEMENT', ['PRODUCER']),
  cloud_kitchen_operator: archetype('Cloud Kitchen Operator', 'Delivery-first food-service production using shared kitchens and digital ordering channels.', 'cloud_kitchen', 'SERVICE_EPISODES', 'HOSPITALITY', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER', 'CUSTOMER']),
  retail_merchant: archetype('Physical Retail Merchant', 'Owned retail inventory sold to end customers with shrinkage, stock-out and inventory-turn drivers.', 'retail_merchant', 'PRODUCT_SALES', 'RETAIL', 'OPERATING_EARNINGS', ['RETAILER', 'CUSTOMER']),
  ecommerce_merchant: archetype('Direct E-Commerce Merchant', 'Direct-to-consumer online sales where the merchant owns the customer sale and relevant inventory risk.', 'direct_ecommerce', 'PRODUCT_SALES', 'ECOMMERCE', 'OPERATING_EARNINGS', ['RETAILER', 'PLATFORM', 'CUSTOMER']),
  vehicle_dealership: archetype('Vehicle Dealership', 'High-ticket vehicle retail and associated servicing with unit turnover and working-capital exposure.', 'vehicle_dealership', 'PRODUCT_SALES', 'RETAIL', 'OPERATING_EARNINGS', ['RETAILER', 'CUSTOMER', 'SERVICE_PROVIDER']),
  franchise_licensor: archetype('Franchise Licensor', 'Franchise fees and royalties from licensed operators; franchisee outlet sales are not automatically licensor revenue.', 'franchise_licensing', 'ROYALTY', 'BUSINESS_SERVICES', 'SERVICE_EARNINGS', ['PLATFORM', 'SERVICE_PROVIDER']),
  marketplace_platform: archetype('Marketplace Platform', 'Two-sided platform that recognizes fees/take rate rather than gross merchandise value as revenue.', 'marketplace_platform', 'GMV_TAKE_RATE', 'PLATFORM', 'PLATFORM_REVENUE', ['PLATFORM', 'SERVICE_PROVIDER']),
  bulk_food_processor: archetype('Bulk Food Processor', 'Industrial conversion of agricultural commodities into standardized intermediate ingredients.', 'bulk_food_processing', 'PRODUCT_SALES', 'MANUFACTURING', 'OPERATING_EARNINGS', ['PROCESSOR', 'PRODUCER']),
  packaged_food_manufacturer: archetype('Packaged Food Manufacturer', 'Finished branded and packaged food manufacturing with yield, packaging, quality and cold-chain drivers.', 'packaged_food_manufacturing', 'PRODUCT_SALES', 'MANUFACTURING', 'OPERATING_EARNINGS', ['PROCESSOR', 'PRODUCER']),
  industrial_manufacturer: archetype('Industrial Manufacturer', 'Manufactured goods production with bill of materials, utilization, scrap, maintenance and quality drivers.', 'industrial_manufacturing', 'PRODUCT_SALES', 'MANUFACTURING', 'OPERATING_EARNINGS', ['PRODUCER', 'PROCESSOR']),
  industrial_automation_provider: archetype('Industrial Automation Provider', 'Automation systems and industrial-control projects with equipment delivery and integration milestones.', 'industrial_automation', 'PROJECT_BACKLOG', 'MANUFACTURING', 'PROJECT_BACKLOG', ['PRODUCER', 'SERVICE_PROVIDER']),
  pharmaceutical_manufacturer: archetype('Pharmaceutical Manufacturer', 'GMP manufacturing and batch release; separate from clinical service delivery and research pipelines.', 'pharmaceutical_manufacturing', 'PRODUCT_SALES', 'PHARMACEUTICAL', 'OPERATING_EARNINGS', ['PRODUCER', 'PROCESSOR']),
  shipbuilder: archetype('Shipbuilder', 'Vessel construction with milestone billing, work in progress and engineering backlog.', 'shipbuilding', 'PROJECT_BACKLOG', 'SHIPBUILDING', 'PROJECT_BACKLOG', ['PRODUCER', 'PROCESSOR']),
  parcel_delivery_carrier: archetype('Parcel Delivery Carrier', 'Last-mile delivery charged by parcel, route or service level; physical capacity belongs to the carrier.', 'parcel_delivery', 'FREIGHT_VOLUME', 'LOGISTICS', 'OPERATING_EARNINGS', ['CARRIER', 'SERVICE_PROVIDER']),
  warehouse_operator: archetype('Warehouse Operator', 'Storage, handling and fulfillment throughput with space utilization and handling fees.', 'warehouse_operations', 'SERVICE_EPISODES', 'LOGISTICS', 'ASSET_REPLACEMENT', ['STORAGE', 'SERVICE_PROVIDER']),
  trucking_carrier: archetype('Trucking Carrier', 'Owned or leased road-freight capacity measured by tonne-kilometres and load factor.', 'road_freight_carrier', 'FREIGHT_VOLUME', 'LOGISTICS', 'ASSET_REPLACEMENT', ['CARRIER', 'SERVICE_PROVIDER']),
  maritime_carrier: archetype('Maritime Carrier', 'Owned maritime vessel capacity and cargo movements; not a forwarding-only service.', 'maritime_freight_carrier', 'FREIGHT_VOLUME', 'LOGISTICS', 'ASSET_REPLACEMENT', ['CARRIER', 'SERVICE_PROVIDER']),
  airline_operator: archetype('Airline Operator', 'Passenger and cargo aviation services measured by transport output and load factor.', 'airline_operations', 'SERVICE_EPISODES', 'AVIATION', 'ASSET_REPLACEMENT', ['CARRIER', 'SERVICE_PROVIDER']),
  logistics_network_integrator: archetype('Logistics Network Integrator', 'Multi-modal planning and network orchestration; owned carrier capacity is accounted separately.', 'logistics_network_integration', 'FREIGHT_VOLUME', 'LOGISTICS', 'SERVICE_EARNINGS', ['FORWARDER', 'SERVICE_PROVIDER']),
  freight_forwarder: archetype('Freight Forwarder', 'Shipment coordination, consolidation, documentation and contracted carrier procurement without assumed owned fleet capacity.', 'freight_forwarding', 'FREIGHT_VOLUME', 'LOGISTICS', 'SERVICE_EARNINGS', ['FORWARDER', 'SERVICE_PROVIDER']),
  cruise_operator: archetype('Cruise Operator', 'Passenger maritime hospitality with cabin occupancy, ticket yield and vessel utilization.', 'cruise_operations', 'SERVICE_EPISODES', 'CRUISE_OPERATIONS', 'ASSET_REPLACEMENT', ['CARRIER', 'SERVICE_PROVIDER']),
  property_operator: archetype('Income Property Operator', 'Rental and occupancy operations for residential, commercial, retail and industrial property assets.', 'income_property', 'RENTAL_NOI', 'PROPERTY', 'PROPERTY_NOI', ['SERVICE_PROVIDER']),
  infrastructure_concession: archetype('Infrastructure Concession Operator', 'Long-lived infrastructure assets with contracted or concession cash flow and maintenance obligations.', 'infrastructure_concession', 'CONTRACT_MILESTONES', 'PROPERTY', 'CONTRACTED_CASHFLOW', ['SERVICE_PROVIDER']),
  construction_contractor: archetype('Construction Contractor', 'Project delivery with progress billing, backlog, work in progress and material-cost exposure.', 'construction_contracting', 'PROJECT_BACKLOG', 'CONSTRUCTION', 'PROJECT_BACKLOG', ['SERVICE_PROVIDER', 'PROCESSOR']),
  property_management_brokerage: archetype('Property Management & Brokerage', 'Property management and agency commissions; client property is not automatically owned inventory.', 'property_management_brokerage', 'CONTRACT_MILESTONES', 'PROPERTY', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  power_generator: archetype('Power Generator', 'Electricity generation measured in MWh with fuel, availability and dispatch drivers.', 'power_generation', 'ENERGY_MWH', 'ENERGY', 'CONTRACTED_CASHFLOW', ['PRODUCER']),
  renewable_power_generator: archetype('Renewable Power Generator', 'Wind and solar generation with resource variability, curtailment and PPA exposure.', 'renewable_power_generation', 'ENERGY_MWH', 'ENERGY', 'CONTRACTED_CASHFLOW', ['PRODUCER']),
  grid_operator: archetype('Energy Grid Operator', 'Energy transmission and distribution with throughput, grid losses and regulated service quality.', 'energy_grid_distribution', 'ENERGY_MWH', 'ENERGY', 'CONTRACTED_CASHFLOW', ['CARRIER', 'SERVICE_PROVIDER']),
  mining_operator: archetype('Mining Operator', 'Mineral extraction with grade, recovery, reserve depletion and reclamation drivers.', 'mining_extraction', 'PRODUCT_SALES', 'ENERGY', 'ASSET_REPLACEMENT', ['PRODUCER']),
  advanced_energy_operator: archetype('Advanced Energy Infrastructure', 'Capital-intensive energy infrastructure with project commissioning, availability and contracted delivery.', 'advanced_energy_infrastructure', 'CONTRACT_MILESTONES', 'ENERGY', 'CONTRACTED_CASHFLOW', ['PRODUCER', 'SERVICE_PROVIDER']),
  commercial_bank: archetype('Commercial Bank', 'Deposit and lending intermediary; deposits and loan principal are balance-sheet measures, not revenue.', 'commercial_banking', 'NET_INTEREST_MARGIN', 'FINANCE', 'FINANCIAL_BALANCE_SHEET', ['FINANCIAL_INTERMEDIARY']),
  insurer: archetype('Insurance Underwriter', 'Risk-pooling and underwriting with premiums, claims, reserves and solvency-capital separation.', 'insurance_underwriting', 'INSURANCE_PREMIUMS', 'FINANCE', 'FINANCIAL_BALANCE_SHEET', ['FINANCIAL_INTERMEDIARY']),
  asset_manager: archetype('Asset Manager', 'Investment and asset management recognizing management/custody fees rather than assets under management.', 'asset_management', 'AUM_FEE', 'FINANCE', 'OPERATING_EARNINGS', ['FINANCIAL_INTERMEDIARY', 'SERVICE_PROVIDER']),
  investment_bank: archetype('Investment Bank & Capital Advisory', 'Mandate-based underwriting, issuance arrangement and advisory fees; central Capital Markets owns listing and exchange mechanics.', 'investment_banking', 'UNDERWRITING_FEES', 'FINANCE', 'OPERATING_EARNINGS', ['FINANCIAL_INTERMEDIARY', 'SERVICE_PROVIDER']),
  insurance_intermediary: archetype('Insurance Intermediary', 'Agent and broker distribution commissions without assuming insurer underwriting risk.', 'insurance_distribution', 'SERVICE_EPISODES', 'FINANCE', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER', 'FINANCIAL_INTERMEDIARY']),
  pension_manager: archetype('Pension Fund Manager', 'Long-horizon retirement asset administration with fee and balance-sheet metrics separated.', 'pension_fund_management', 'AUM_FEE', 'FINANCE', 'FINANCIAL_BALANCE_SHEET', ['FINANCIAL_INTERMEDIARY']),
  software_vendor: archetype('Software Vendor', 'Licensed or delivered enterprise software with implementation, renewal and support revenue.', 'software_licensing', 'CONTRACT_MILESTONES', 'TECHNOLOGY', 'OPERATING_EARNINGS', ['PLATFORM', 'SERVICE_PROVIDER']),
  saas_platform: archetype('SaaS Platform', 'Recurring subscription software with ARR, churn, retention and customer acquisition metrics.', 'saas_subscription', 'SUBSCRIPTION_ARR', 'TECHNOLOGY', 'RECURRING_REVENUE', ['PLATFORM', 'SERVICE_PROVIDER']),
  cloud_compute_operator: archetype('Cloud Compute Operator', 'Metered compute and cloud infrastructure usage with utilization, power and cooling drivers.', 'cloud_compute_usage', 'SERVICE_EPISODES', 'TECHNOLOGY', 'ASSET_REPLACEMENT', ['SERVICE_PROVIDER', 'PLATFORM']),
  data_center_operator: archetype('Data Center Operator', 'Colocation and compute infrastructure capacity with power, cooling, occupancy and redundancy drivers.', 'data_center_colocation', 'SERVICE_EPISODES', 'TECHNOLOGY', 'ASSET_REPLACEMENT', ['SERVICE_PROVIDER']),
  ai_platform_operator: archetype('AI Platform Operator', 'AI software and inference services with compute consumption, subscription and usage revenue.', 'ai_platform', 'SUBSCRIPTION_ARR', 'TECHNOLOGY', 'RECURRING_REVENUE', ['PLATFORM', 'SERVICE_PROVIDER']),
  quantum_research_operator: archetype('Quantum Computing Research', 'Early-stage quantum systems and research contracts with milestone and technical validation risk.', 'quantum_research', 'CONTRACT_MILESTONES', 'TECHNOLOGY', 'RISK_ADJUSTED_PIPELINE', ['SERVICE_PROVIDER', 'PRODUCER']),
  it_project_services: archetype('Custom IT Project Services', 'Client-specific software development and integration billed by project milestone or professional hour.', 'it_project_services', 'BILLABLE_HOURS', 'TECHNOLOGY', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  clinical_provider: archetype('Clinical Healthcare Provider', 'Patient episodes, bed occupancy, case mix and licensed clinical service delivery.', 'clinical_care', 'SERVICE_EPISODES', 'HEALTHCARE', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  pharma_commercializer: archetype('Pharmaceutical Commercializer', 'Therapeutic product commercialization, licensing and distribution distinct from plant manufacturing.', 'pharma_commercialization', 'PRODUCT_SALES', 'PHARMACEUTICAL', 'OPERATING_EARNINGS', ['PRODUCER', 'SERVICE_PROVIDER']),
  diagnostic_lab: archetype('Medical Diagnostic Laboratory', 'Diagnostic tests and laboratory service episodes with quality, reagent and equipment drivers.', 'medical_diagnostics', 'SERVICE_EPISODES', 'HEALTHCARE', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  biotech_pipeline: archetype('Frontier Biotechnology Pipeline', 'Biotechnology research, biological platform IP and clinical or licensing milestones with explicit failure risk.', 'biotech_pipeline', 'CONTRACT_MILESTONES', 'BIOMEDICAL', 'RISK_ADJUSTED_PIPELINE', ['PRODUCER', 'SERVICE_PROVIDER']),
  biomedical_research_institute: archetype('Biomedical Research Institute', 'Advanced biological research and translational science contracts with milestone-based outputs.', 'biomedical_research', 'CONTRACT_MILESTONES', 'BIOMEDICAL', 'RISK_ADJUSTED_PIPELINE', ['SERVICE_PROVIDER', 'PRODUCER']),
  aerospace_manufacturer: archetype('Aerospace Manufacturer', 'Certified airframe, propulsion and spacecraft hardware production with long-cycle backlog and reliability gates.', 'aerospace_manufacturing', 'PROJECT_BACKLOG', 'AEROSPACE', 'PROJECT_BACKLOG', ['PRODUCER', 'PROCESSOR']),
  satellite_service_operator: archetype('Satellite Service Operator', 'Satellite communications, telemetry, timing and data-service contracts.', 'satellite_services', 'SERVICE_EPISODES', 'AEROSPACE', 'CONTRACTED_CASHFLOW', ['SERVICE_PROVIDER']),
  launch_service_operator: archetype('Launch Service Operator', 'Launch campaigns and payload delivery contracts with mission milestone and reliability risk.', 'launch_services', 'CONTRACT_MILESTONES', 'AEROSPACE', 'PROJECT_BACKLOG', ['CARRIER', 'SERVICE_PROVIDER']),
  orbital_infrastructure_operator: archetype('Orbital Infrastructure Operator', 'Orbital facility capacity, docking, power and in-space infrastructure services.', 'orbital_infrastructure', 'SERVICE_EPISODES', 'AEROSPACE', 'ASSET_REPLACEMENT', ['STORAGE', 'SERVICE_PROVIDER']),
  space_logistics_operator: archetype('Space Logistics Operator', 'Cislunar cargo routing and logistics services with mission risk and contracted capacity.', 'space_logistics', 'FREIGHT_VOLUME', 'AEROSPACE', 'PROJECT_BACKLOG', ['CARRIER', 'FORWARDER']),
  interplanetary_infrastructure_operator: archetype('Interplanetary Infrastructure Operator', 'Long-horizon interplanetary infrastructure and resource-network projects.', 'interplanetary_infrastructure', 'PROJECT_BACKLOG', 'AEROSPACE', 'PROJECT_BACKLOG', ['PRODUCER', 'SERVICE_PROVIDER']),
  management_consultancy: archetype('Management Consultancy', 'Professional advisory retainers and billable engagements with utilization and client concentration drivers.', 'management_consulting', 'BILLABLE_HOURS', 'PROFESSIONAL', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  accounting_compliance: archetype('Accounting & Compliance Services', 'Recurring accounting, tax and compliance engagements with specialist utilization and liability exposure.', 'accounting_compliance', 'BILLABLE_HOURS', 'PROFESSIONAL', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  digital_agency: archetype('Digital Marketing Agency', 'Retainer and outcome-based digital marketing services with campaign delivery and media-spend separation.', 'digital_agency', 'SERVICE_EPISODES', 'PROFESSIONAL', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  engineering_consultancy: archetype('Engineering Consultancy', 'Engineering design, technical assurance and professional sign-off services.', 'engineering_consulting', 'BILLABLE_HOURS', 'PROFESSIONAL', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  scientific_research_services: archetype('Scientific Research Services', 'Contract research, scientific advisory and specialist testing with IP and milestone risk.', 'scientific_research_services', 'CONTRACT_MILESTONES', 'BIOMEDICAL', 'PROJECT_BACKLOG', ['SERVICE_PROVIDER']),
  personal_service_operator: archetype('Personal & Local Services', 'Local personal care and repair services constrained by available labor hours and service capacity.', 'personal_services', 'SERVICE_EPISODES', 'BUSINESS_SERVICES', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  travel_agency: archetype('Travel Agency & OTA', 'Travel booking and orchestration fees; gross booking value is not automatically recognized revenue.', 'travel_agency', 'GMV_TAKE_RATE', 'BUSINESS_SERVICES', 'PLATFORM_REVENUE', ['PLATFORM', 'SERVICE_PROVIDER']),
  staffing_provider: archetype('Staffing & Outsourcing Provider', 'Labor placement and managed workforce services with payroll funding, utilization and DSO exposure.', 'staffing_services', 'BILLABLE_HOURS', 'BUSINESS_SERVICES', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  bpo_operator: archetype('Business Process Outsourcing', 'Managed service seats and contracted process output with SLA, labor and automation drivers.', 'bpo_operations', 'SERVICE_EPISODES', 'BUSINESS_SERVICES', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  executive_search_firm: archetype('Executive Search Firm', 'Specialist recruitment and placement mandates with success-fee recognition.', 'executive_search', 'CONTRACT_MILESTONES', 'BUSINESS_SERVICES', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  water_utility: archetype('Water Utility', 'Potable-water treatment and distribution measured by metered water volume and service continuity.', 'water_utility', 'PRODUCT_SALES', 'UTILITIES', 'CONTRACTED_CASHFLOW', ['PRODUCER', 'SERVICE_PROVIDER']),
  wastewater_operator: archetype('Wastewater Treatment Operator', 'Wastewater treatment and sanitation throughput with environmental compliance and treatment quality.', 'wastewater_treatment', 'SERVICE_EPISODES', 'UTILITIES', 'CONTRACTED_CASHFLOW', ['PROCESSOR', 'SERVICE_PROVIDER']),
  recycling_operator: archetype('Recycling & Circular Materials Operator', 'Recovered materials and recycling throughput with material recovery, purity and commodity-value drivers.', 'recycling_operations', 'PRODUCT_SALES', 'UTILITIES', 'OPERATING_EARNINGS', ['PROCESSOR', 'PRODUCER']),
  remediation_operator: archetype('Environmental Remediation Operator', 'Land and air remediation work recognized by verified contract milestones and regulatory release gates.', 'environmental_remediation', 'CONTRACT_MILESTONES', 'UTILITIES', 'PROJECT_BACKLOG', ['SERVICE_PROVIDER']),
  creator_media_studio: archetype('Creator Media Studio', 'Content creation and rights monetization with audience, IP licensing and hit-driven revenue.', 'creator_media', 'ROYALTY', 'EDUCATION_MEDIA', 'OPERATING_EARNINGS', ['PRODUCER', 'PLATFORM']),
  live_event_operator: archetype('Live Events & MICE Operator', 'Ticketed live experiences and events with capacity, occupancy, cancellation and venue-cost drivers.', 'live_events', 'TICKET_SALES', 'EDUCATION_MEDIA', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  vocational_training_provider: archetype('Vocational Training Provider', 'Cohort and skills-training delivery with enrollment, completion and placement outcome measures.', 'vocational_training', 'SERVICE_EPISODES', 'EDUCATION_MEDIA', 'SERVICE_EARNINGS', ['SERVICE_PROVIDER']),
  research_university: archetype('Research University', 'Research and higher-education institution with tuition, grants, endowment and contract-research streams kept distinct.', 'research_university', 'CONTRACT_MILESTONES', 'EDUCATION_MEDIA', 'CONTRACTED_CASHFLOW', ['SERVICE_PROVIDER']),
  subscription_media_publisher: archetype('Subscription Media Publisher', 'Recurring content and media access with subscriber retention, licensing and advertising kept distinct.', 'subscription_media', 'SUBSCRIPTION_ARR', 'EDUCATION_MEDIA', 'RECURRING_REVENUE', ['PLATFORM', 'SERVICE_PROVIDER']),
} as const satisfies Record<string, BusinessArchetypeDefinition>;

export type BusinessArchetypeId = keyof typeof BUSINESS_ARCHETYPE_DEFINITIONS;

const UNIT_ECONOMICS_TEMPLATES: Record<UnitEconomicsTemplateId, Omit<UnitEconomicsProfile, 'id' | 'archetypeId'>> = {
  PRODUCT_SALES: { revenueBasis: 'UNITS_SOLD', quantityUnit: 'units', priceBasis: 'PER_UNIT', variableCostDrivers: ['materials_or_inventory', 'energy', 'production_loss', 'freight'], fixedCostDrivers: ['facility', 'maintenance', 'insurance', 'administration'], capexDrivers: ['production_equipment', 'facility', 'automation'], workingCapitalDrivers: ['inventory', 'supplier_terms', 'receivables'], qualityYieldMetric: 'good_units_per_input_unit', utilizationMetric: 'capacity_utilization', demandMetric: 'units_sold', recognitionPolicy: 'DELIVERY', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Revenue basis and cost-driver contract only; no empirical margin, price or cost calibration is introduced.' }, schemaVersion: 1 },
  SERVICE_EPISODES: { revenueBasis: 'SERVICE_EPISODES', quantityUnit: 'episodes', priceBasis: 'PER_EPISODE', variableCostDrivers: ['direct_labor', 'consumables', 'service_fulfillment', 'claims_or_refunds'], fixedCostDrivers: ['facility', 'administration', 'compliance', 'maintenance'], capexDrivers: ['facility', 'specialist_equipment', 'service_technology'], workingCapitalDrivers: ['receivables', 'payroll_float', 'consumables'], utilizationMetric: 'service_capacity_utilization', demandMetric: 'completed_service_episodes', recognitionPolicy: 'SERVICE_PERFORMANCE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Service episode definition is a contract classification, not an observed price or margin.' }, schemaVersion: 1 },
  BILLABLE_HOURS: { revenueBasis: 'BILLABLE_HOURS', quantityUnit: 'hours', priceBasis: 'PER_HOUR', variableCostDrivers: ['professional_payroll', 'contractor_cost', 'delivery_overrun'], fixedCostDrivers: ['management', 'software', 'insurance', 'compliance'], capexDrivers: ['professional_tools', 'technology'], workingCapitalDrivers: ['receivables', 'unbilled_work', 'payroll_float'], utilizationMetric: 'billable_utilization', demandMetric: 'billable_hours_delivered', recognitionPolicy: 'SERVICE_PERFORMANCE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Utilization and labor-rate calibration deferred; no numeric utilization is asserted.' }, schemaVersion: 1 },
  CONTRACT_MILESTONES: { revenueBasis: 'CONTRACT_MILESTONES', quantityUnit: 'milestones', priceBasis: 'PER_CONTRACT', variableCostDrivers: ['project_labor', 'materials', 'subcontractors', 'validation'], fixedCostDrivers: ['project_management', 'compliance', 'insurance'], capexDrivers: ['specialist_equipment', 'research_facilities'], workingCapitalDrivers: ['work_in_progress', 'contract_assets', 'receivables'], qualityYieldMetric: 'accepted_milestones_per_submitted_milestone', utilizationMetric: 'contracted_capacity_utilization', demandMetric: 'milestones_accepted', recognitionPolicy: 'MILESTONE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Milestone definitions require archetype-specific acceptance evidence before revenue formulas are activated.' }, schemaVersion: 1 },
  SUBSCRIPTION_ARR: { revenueBasis: 'SUBSCRIPTION_ARR', quantityUnit: 'subscriber_periods', priceBasis: 'PER_CONTRACT', variableCostDrivers: ['hosting', 'content_rights', 'support', 'payment_fees'], fixedCostDrivers: ['product_development', 'security', 'administration'], capexDrivers: ['platform_development', 'compute_infrastructure'], workingCapitalDrivers: ['deferred_revenue', 'receivables', 'customer_acquisition'], utilizationMetric: 'subscriber_capacity_utilization', demandMetric: 'active_paid_subscribers', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'ARR is a run-rate metric; recognized revenue requires period allocation and is not identical to cash receipts.' }, schemaVersion: 1 },
  GMV_TAKE_RATE: { revenueBasis: 'GMV_TAKE_RATE', quantityUnit: 'currency_volume', priceBasis: 'PERCENT_OF_GMV', variableCostDrivers: ['payment_fees', 'trust_and_safety', 'transaction_support', 'fraud_losses'], fixedCostDrivers: ['platform_development', 'security', 'compliance'], capexDrivers: ['platform_infrastructure', 'data_and_security'], workingCapitalDrivers: ['settlement_timing', 'merchant_payables', 'receivables'], demandMetric: 'gross_merchandise_value', recognitionPolicy: 'SERVICE_PERFORMANCE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'GMV is volume, not recognized platform revenue; take rate and settlement treatment require separate fields.' }, schemaVersion: 1 },
  AUM_FEE: { revenueBasis: 'AUM_FEE', quantityUnit: 'aum_currency_balance', priceBasis: 'PERCENT_OF_AUM', variableCostDrivers: ['investment_operations', 'custody', 'distribution'], fixedCostDrivers: ['risk_management', 'compliance', 'technology'], capexDrivers: ['portfolio_systems', 'custody_platform'], workingCapitalDrivers: ['fee_receivables', 'settlement_balances'], demandMetric: 'assets_under_management', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'AUM is a fee base and balance metric, not operating revenue.' }, schemaVersion: 1 },
  NET_INTEREST_MARGIN: { revenueBasis: 'NET_INTEREST_MARGIN', quantityUnit: 'interest_bearing_balance', priceBasis: 'SPREAD', variableCostDrivers: ['funding_cost', 'credit_losses', 'liquidity_cost'], fixedCostDrivers: ['compliance', 'branch_network', 'technology'], capexDrivers: ['banking_platform', 'risk_systems'], workingCapitalDrivers: ['liquidity_reserves', 'settlement_balances'], demandMetric: 'interest_bearing_assets_and_liabilities', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Deposits and loan principal are balance-sheet amounts; NIM is not equal to deposits or gross interest income.' }, schemaVersion: 1 },
  INSURANCE_PREMIUMS: { revenueBasis: 'INSURANCE_PREMIUMS', quantityUnit: 'policy_periods', priceBasis: 'PER_CONTRACT', variableCostDrivers: ['claims_incurred', 'reinsurance', 'acquisition_commissions'], fixedCostDrivers: ['actuarial', 'compliance', 'claims_administration'], capexDrivers: ['risk_and_policy_systems'], workingCapitalDrivers: ['unearned_premium_reserve', 'claims_reserves', 'reinsurance_receivables'], demandMetric: 'in_force_policies', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Premium cash receipts, earned premiums, claims and underwriting result must remain separate metrics.' }, schemaVersion: 1 },
  UNDERWRITING_FEES: { revenueBasis: 'UNDERWRITING_FEES', quantityUnit: 'mandates', priceBasis: 'PER_CONTRACT', variableCostDrivers: ['syndication', 'legal_due_diligence', 'distribution'], fixedCostDrivers: ['banking_professionals', 'compliance', 'research'], capexDrivers: ['deal_management_systems'], workingCapitalDrivers: ['fee_receivables', 'underwriting_exposure'], demandMetric: 'completed_mandates', recognitionPolicy: 'MILESTONE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'IPO proceeds and exchange trading principal are excluded; fee recognition is tied to a mandate milestone.' }, schemaVersion: 1 },
  ROYALTY: { revenueBasis: 'ROYALTY', quantityUnit: 'licensed_sales_volume', priceBasis: 'PERCENT_OF_GMV', variableCostDrivers: ['brand_support', 'quality_audits', 'license_administration'], fixedCostDrivers: ['brand_management', 'legal', 'franchise_support'], capexDrivers: ['brand_and_training_systems'], workingCapitalDrivers: ['royalty_receivables', 'franchisee_settlement'], demandMetric: 'licensed_operator_sales_volume', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Royalty basis is distinct from franchisee outlet revenue; no royalty rate is set in this contract.' }, schemaVersion: 1 },
  RENTAL_NOI: { revenueBasis: 'RENTAL_NOI', quantityUnit: 'occupied_area_periods', priceBasis: 'PER_UNIT', variableCostDrivers: ['property_operations', 'maintenance', 'property_tax'], fixedCostDrivers: ['asset_management', 'security', 'administration'], capexDrivers: ['property_acquisition', 'tenant_improvements', 'major_maintenance'], workingCapitalDrivers: ['rent_receivables', 'tenant_deposits', 'vacancy'], utilizationMetric: 'occupied_area_ratio', demandMetric: 'leased_area', recognitionPolicy: 'TIME_ELAPSED', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'NOI is a property operating metric; asset appreciation and property sale proceeds are not rental revenue.' }, schemaVersion: 1 },
  ENERGY_MWH: { revenueBasis: 'ENERGY_MWH', quantityUnit: 'MWh', priceBasis: 'PER_MWH', variableCostDrivers: ['fuel_or_resource', 'balancing', 'grid_losses', 'curtailment'], fixedCostDrivers: ['operations', 'maintenance', 'compliance'], capexDrivers: ['generation_assets', 'grid_connections', 'storage'], workingCapitalDrivers: ['fuel_inventory', 'settlement_receivables'], qualityYieldMetric: 'net_delivered_mwh', utilizationMetric: 'availability_and_capacity_factor', demandMetric: 'metered_mwh', recognitionPolicy: 'DELIVERY', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'No tariff, generation cost, fuel price or capacity factor is calibrated in Phase 2.' }, schemaVersion: 1 },
  FREIGHT_VOLUME: { revenueBasis: 'FREIGHT_VOLUME', quantityUnit: 'tonne_kilometres', priceBasis: 'PER_TON_KM', variableCostDrivers: ['carrier_cost', 'fuel', 'handling', 'claims', 'tolls'], fixedCostDrivers: ['dispatch', 'tracking', 'compliance', 'administration'], capexDrivers: ['fleet_or_tracking_assets'], workingCapitalDrivers: ['carrier_payables', 'shipper_receivables', 'fuel_float'], utilizationMetric: 'load_factor', demandMetric: 'tonne_kilometres_or_shipments', recognitionPolicy: 'SERVICE_PERFORMANCE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Forwarder pass-through carrier costs must not be grossed up unless the modeled entity controls the transport service.' }, schemaVersion: 1 },
  PROJECT_BACKLOG: { revenueBasis: 'PROJECT_BACKLOG', quantityUnit: 'accepted_project_milestones', priceBasis: 'PER_CONTRACT', variableCostDrivers: ['project_labor', 'materials', 'subcontractors', 'warranty'], fixedCostDrivers: ['engineering', 'project_controls', 'compliance'], capexDrivers: ['specialist_plant', 'project_equipment'], workingCapitalDrivers: ['work_in_progress', 'contract_assets', 'customer_advances'], qualityYieldMetric: 'accepted_deliverables_per_submitted_deliverable', utilizationMetric: 'project_capacity_utilization', demandMetric: 'contracted_backlog', recognitionPolicy: 'MILESTONE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Backlog is a contracted-work measure; revenue is recognized only under accepted progress or milestones.' }, schemaVersion: 1 },
  TICKET_SALES: { revenueBasis: 'UNITS_SOLD', quantityUnit: 'tickets', priceBasis: 'PER_UNIT', variableCostDrivers: ['event_production', 'ticketing_fees', 'security'], fixedCostDrivers: ['venue', 'promotion', 'event_management'], capexDrivers: ['venue_and_event_equipment'], workingCapitalDrivers: ['deferred_ticket_cash', 'vendor_payables'], utilizationMetric: 'venue_occupancy', demandMetric: 'tickets_redeemed', recognitionPolicy: 'SERVICE_PERFORMANCE', simulationCalibration: { version: 'phase2-contract-v1', evidenceClass: 'UNVERIFIED', notes: 'Ticket cash receipts do not automatically equal earned revenue before the event is delivered.' }, schemaVersion: 1 },
};

const WORKFORCE_TEMPLATES: Record<WorkforceTemplateId, { roleIds: readonly string[]; criticalRoleIds: readonly string[]; productivityCurveId: string; scarceSkills: readonly string[]; notes: string }> = {
  HOSPITALITY: { roleIds: ['general_manager', 'kitchen_manager', 'chef', 'cook', 'service_staff', 'cashier', 'cleaner', 'maintenance_technician'], criticalRoleIds: ['general_manager', 'kitchen_manager'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['food_safety', 'service_quality'], notes: 'Uses existing workforce roles as a compatibility map; per-unit staffing and wage calibration remain Phase 6 work.' },
  AGRICULTURE: { roleIds: ['general_manager', 'operations_manager', 'production_operator', 'industrial_engineer', 'maintenance_technician', 'quality_controller', 'safety_officer'], criticalRoleIds: ['operations_manager', 'production_operator'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['agronomy', 'yield_management'], notes: 'Agronomy and seasonal-labor role specializations are not assigned new numeric headcount in Phase 2.' },
  RETAIL: { roleIds: ['general_manager', 'store_manager', 'sales_associate', 'cashier', 'stock_clerk', 'security_officer', 'customer_service'], criticalRoleIds: ['store_manager', 'stock_clerk'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['inventory_control', 'loss_prevention'], notes: 'Existing retail role IDs only; staffing quantities and wage factors remain unchanged.' },
  ECOMMERCE: { roleIds: ['general_manager', 'ecommerce_specialist', 'stock_clerk', 'customer_service', 'warehouse_operator', 'procurement_specialist', 'product_support'], criticalRoleIds: ['ecommerce_specialist', 'stock_clerk'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['catalog_operations', 'fulfillment', 'returns_management'], notes: 'Uses existing e-commerce and fulfillment roles; no headcount or productivity ratio is introduced.' },
  PLATFORM: { roleIds: ['general_manager', 'tech_lead', 'software_engineer', 'data_scientist', 'cybersecurity_specialist', 'product_support', 'customer_service'], criticalRoleIds: ['tech_lead', 'software_engineer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['platform_trust', 'cybersecurity', 'product_analytics'], notes: 'Role family for platforms; no transaction or user-volume staffing formula is activated.' },
  MANUFACTURING: { roleIds: ['general_manager', 'operations_manager', 'industrial_engineer', 'production_operator', 'quality_controller', 'maintenance_technician', 'safety_officer', 'procurement_specialist'], criticalRoleIds: ['operations_manager', 'production_operator', 'quality_controller'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['process_control', 'quality_release', 'maintenance'], notes: 'Legacy roles proxy production and QA; business-specific staffing ratios remain Phase 6 work.' },
  PHARMACEUTICAL: { roleIds: ['general_manager', 'operations_manager', 'production_operator', 'quality_controller', 'lab_technician', 'pharmacist', 'compliance_officer'], criticalRoleIds: ['quality_controller', 'pharmacist'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['gmp', 'batch_release', 'regulatory_quality'], notes: 'Clinical and regulated manufacturing requirements need a later role/credential expansion.' },
  SHIPBUILDING: { roleIds: ['general_manager', 'operations_manager', 'industrial_engineer', 'production_operator', 'quality_controller', 'safety_engineer', 'procurement_specialist'], criticalRoleIds: ['industrial_engineer', 'quality_controller'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['naval_architecture', 'welding_quality', 'project_controls'], notes: 'Shipyard specialist roles are represented as skill tags until Phase 6.' },
  LOGISTICS: { roleIds: ['general_manager', 'logistics_manager', 'dispatcher', 'driver', 'fleet_technician', 'warehouse_operator', 'customer_service', 'safety_officer'], criticalRoleIds: ['logistics_manager', 'dispatcher'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['route_planning', 'fleet_safety', 'customs_documentation'], notes: 'Forwarding and carrier role boundaries are distinguished in archetypes; role-specific counts remain deferred.' },
  AVIATION: { roleIds: ['general_manager', 'aerospace_director', 'pilot', 'avionics_technician', 'mission_controller', 'safety_engineer', 'customer_service'], criticalRoleIds: ['pilot', 'safety_engineer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['aviation_safety', 'dispatch_reliability'], notes: 'Existing aviation/aerospace role catalog only; no new pilot or crew staffing values are introduced.' },
  CRUISE_OPERATIONS: { roleIds: ['general_manager', 'operations_manager', 'service_staff', 'customer_service', 'maintenance_technician', 'safety_officer', 'cleaner'], criticalRoleIds: ['operations_manager', 'safety_officer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['vessel_hospitality', 'maritime_safety', 'guest_operations'], notes: 'Uses generic maritime hospitality and operations roles already present in the engine; crew specializations and staffing quantities are deferred.' },
  PROPERTY: { roleIds: ['general_manager', 'property_manager', 'operations_manager', 'maintenance_technician', 'security_officer', 'accountant'], criticalRoleIds: ['property_manager', 'maintenance_technician'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['facility_operations', 'tenant_management'], notes: 'Property roles are kept compatible with existing assignment IDs.' },
  CONSTRUCTION: { roleIds: ['general_manager', 'operations_manager', 'construction_worker', 'architect', 'industrial_engineer', 'safety_officer', 'procurement_specialist'], criticalRoleIds: ['operations_manager', 'safety_officer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['project_controls', 'site_safety', 'cost_estimation'], notes: 'Construction role families are descriptive; project staffing ratios remain uncalibrated.' },
  ENERGY: { roleIds: ['general_manager', 'operations_manager', 'electrician', 'grid_operator', 'industrial_engineer', 'production_operator', 'maintenance_technician', 'safety_officer'], criticalRoleIds: ['grid_operator', 'safety_officer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['grid_reliability', 'plant_dispatch', 'high_voltage_safety'], notes: 'Energy archetypes share the existing energy role fallback until Phase 6 separates generation, grid and extraction.' },
  FINANCE: { roleIds: ['general_manager', 'finance_manager', 'financial_analyst', 'accountant', 'compliance_officer', 'customer_service'], criticalRoleIds: ['finance_manager', 'compliance_officer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['credit_risk', 'underwriting', 'capital_advisory'], notes: 'Financial role IDs are compatible with existing profiles; regulatory-capital and risk roles remain future extensions.' },
  TECHNOLOGY: { roleIds: ['general_manager', 'tech_lead', 'software_engineer', 'data_scientist', 'cybersecurity_specialist', 'product_support'], criticalRoleIds: ['tech_lead', 'software_engineer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['compute_operations', 'cybersecurity', 'model_operations'], notes: 'Compute, data center, SaaS and software roles retain separate archetypes but share legacy role IDs for now.' },
  HEALTHCARE: { roleIds: ['general_manager', 'clinical_director', 'physician', 'nurse', 'pharmacist', 'lab_technician', 'medical_admin'], criticalRoleIds: ['clinical_director', 'physician'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['clinical_quality', 'medical_licensing', 'patient_safety'], notes: 'Existing healthcare roles remain unchanged; specialist staffing ratios are not recalibrated.' },
  BIOMEDICAL: { roleIds: ['general_manager', 'clinical_director', 'lab_technician', 'quality_controller', 'safety_engineer', 'industrial_engineer'], criticalRoleIds: ['lab_technician', 'quality_controller'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['bioprocess_engineering', 'bioinformatics', 'clinical_validation'], notes: 'Biomedical specialist roles are tracked as scarce-skill tags until Phase 6 adds stable role IDs and migration aliases.' },
  AEROSPACE: { roleIds: ['general_manager', 'aerospace_director', 'aerospace_engineer', 'pilot', 'avionics_technician', 'mission_controller', 'safety_engineer'], criticalRoleIds: ['aerospace_director', 'safety_engineer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['mission_assurance', 'orbital_operations', 'systems_engineering'], notes: 'Existing aerospace roles remain stable; orbital role expansion is deferred to Phase 6.' },
  PROFESSIONAL: { roleIds: ['general_manager', 'operations_manager', 'accountant', 'financial_analyst', 'industrial_engineer', 'customer_service', 'compliance_officer'], criticalRoleIds: ['operations_manager'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['professional_liability', 'specialist_utilization'], notes: 'Advisory role mappings do not set billable hours, wage rates or utilization.' },
  BUSINESS_SERVICES: { roleIds: ['general_manager', 'operations_manager', 'customer_service', 'accountant', 'sales_associate', 'compliance_officer'], criticalRoleIds: ['operations_manager'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['sla_management', 'labor_scheduling', 'payroll_float'], notes: 'Service-role quantities, DSO and automation impacts are not changed in Phase 2.' },
  UTILITIES: { roleIds: ['general_manager', 'operations_manager', 'grid_operator', 'electrician', 'maintenance_technician', 'safety_officer', 'quality_controller'], criticalRoleIds: ['grid_operator', 'safety_officer'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['water_quality', 'environmental_compliance', 'network_reliability'], notes: 'Water and waste role specializations remain tags; no new public healthcare or essential-service fields are touched.' },
  EDUCATION_MEDIA: { roleIds: ['general_manager', 'tech_lead', 'service_staff', 'customer_service', 'data_scientist', 'sales_associate'], criticalRoleIds: ['general_manager'], productivityCurveId: 'legacy_sector_fallback', scarceSkills: ['content_rights', 'instructional_design', 'research_supervision'], notes: 'Education/media specializations are descriptive; enrollment, content and ticket capacity metrics are deferred.' },
};

const VALUATION_TEMPLATES: Record<ValuationTemplateId, { method: ValuationMethod; assumptions: readonly string[]; riskAdjustments: readonly string[]; source: string }> = {
  OPERATING_EARNINGS: { method: 'EBITDA_MULTIPLE', assumptions: ['normalized_operating_earnings_required', 'separate_enterprise_value_and_equity_value'], riskAdjustments: ['customer_concentration', 'cyclicality', 'maintenance_capex'], source: 'Method template only; no transaction multiple or appraisal is attached.' },
  RECURRING_REVENUE: { method: 'ARR_MULTIPLE', assumptions: ['recurring_revenue_quality_required', 'retention_and_churn_required'], riskAdjustments: ['churn', 'net_revenue_retention', 'customer_concentration'], source: 'Method template only; ARR multiples are unassessed and not active in valuation calculations.' },
  PROPERTY_NOI: { method: 'NOI_CAP_RATE', assumptions: ['stabilized_property_noi_required', 'occupancy_and_lease_terms_required'], riskAdjustments: ['vacancy', 'tenant_concentration', 'maintenance_capex'], source: 'Method template only; cap rates and property comparables are not supplied.' },
  CONTRACTED_CASHFLOW: { method: 'DCF', assumptions: ['contracted_cashflow_required', 'useful_life_and_maintenance_capex_required'], riskAdjustments: ['counterparty', 'regulatory_change', 'availability_and_construction_risk'], source: 'Method template only; no discount rate or cash-flow forecast is set.' },
  FINANCIAL_BALANCE_SHEET: { method: 'NAV', assumptions: ['regulatory_capital_and_balance_sheet_reconciliation_required'], riskAdjustments: ['credit_loss', 'liquidity', 'solvency', 'counterparty'], source: 'Method template only; regulatory capital and loss data are unassessed.' },
  ASSET_REPLACEMENT: { method: 'REPLACEMENT_COST', assumptions: ['asset_condition_and_useful_life_required', 'obsolescence_adjustment_required'], riskAdjustments: ['obsolescence', 'utilization', 'decommissioning'], source: 'Method template only; replacement cost is not an appraisal or book-value adjustment.' },
  RISK_ADJUSTED_PIPELINE: { method: 'RISK_ADJUSTED_PIPELINE', assumptions: ['pipeline_stage_and_milestone_evidence_required', 'probability_of_technical_and_commercial_success_required'], riskAdjustments: ['clinical_or_validation_failure', 'time_to_commercialization', 'funding_runway', 'regulatory_approval'], source: 'Method template only; no success probability, pipeline value or clinical outcome is assumed.' },
  PROJECT_BACKLOG: { method: 'DCF', assumptions: ['contracted_backlog_and_progress_required', 'project_cost_to_complete_required'], riskAdjustments: ['cost_overrun', 'delay', 'warranty', 'counterparty'], source: 'Method template only; backlog is not recognized revenue or enterprise value.' },
  SERVICE_EARNINGS: { method: 'SDE_MULTIPLE', assumptions: ['owner_compensation_normalization_required', 'transferable_customer_relationships_required'], riskAdjustments: ['key_person', 'client_concentration', 'staff_retention'], source: 'Method template only; no SDE multiple or transferable goodwill is valued.' },
  PLATFORM_REVENUE: { method: 'REVENUE_MULTIPLE', assumptions: ['recognized_net_revenue_required', 'gross_merchandise_value_not_revenue', 'retention_and_take_rate_required'], riskAdjustments: ['platform_disintermediation', 'fraud', 'take_rate_compression', 'regulatory_risk'], source: 'Method template only; GMV, AUM and client funds are not revenue.' },
};

const PROFILE_VERSION = 'phase2-contract-v1';
export const UNIT_ECONOMICS_PROFILES: Readonly<Record<string, UnitEconomicsProfile>> = Object.fromEntries(
  Object.entries(BUSINESS_ARCHETYPE_DEFINITIONS).map(([archetypeId, definition]) => {
    const id = `ue_${archetypeId}`;
    return [id, { id, archetypeId: archetypeId as BusinessArchetypeId, ...UNIT_ECONOMICS_TEMPLATES[definition.unitEconomicsTemplateId] }];
  })
);
export const WORKFORCE_PROFILES: Readonly<Record<string, WorkforceProfile>> = Object.fromEntries(
  Object.entries(BUSINESS_ARCHETYPE_DEFINITIONS).map(([archetypeId, definition]) => {
    const id = `wf_${archetypeId}`;
    const template = WORKFORCE_TEMPLATES[definition.workforceTemplateId];
    return [id, { id, archetypeId: archetypeId as BusinessArchetypeId, ...template, numericAssumptions: [], profileVersion: 1 }];
  })
);
export const VALUATION_PROFILES: Readonly<Record<string, BusinessValuationProfileV2>> = Object.fromEntries(
  Object.entries(BUSINESS_ARCHETYPE_DEFINITIONS).map(([archetypeId, definition]) => {
    const id = `val_${archetypeId}`;
    const template = VALUATION_TEMPLATES[definition.valuationTemplateId];
    return [id, { profileId: id, archetypeId: archetypeId as BusinessArchetypeId, method: template.method, currency: 'USD', region: 'GLOBAL', effectiveDate: '2026-12-29', confidence: 'UNASSESSED', source: template.source, assumptions: template.assumptions, riskAdjustments: template.riskAdjustments, schemaVersion: 1 }];
  })
);

const BUSINESS_ARCHETYPE_GROUPS: ReadonlyArray<{ archetypeId: BusinessArchetypeId; businessIds: readonly string[] }> = [
  { archetypeId: 'food_service_operator', businessIds: ['restaurant', 'coffee_shop', 'fast_food_chain', 'hotel_restaurant'] },
  { archetypeId: 'bakery_commissary', businessIds: ['bakery'] },
  { archetypeId: 'agricultural_producer', businessIds: ['agri_plantation'] },
  { archetypeId: 'cloud_kitchen_operator', businessIds: ['cloud_kitchen'] },
  { archetypeId: 'retail_merchant', businessIds: ['convenience_store', 'supermarket', 'department_store'] },
  { archetypeId: 'ecommerce_merchant', businessIds: ['ecommerce'] },
  { archetypeId: 'vehicle_dealership', businessIds: ['auto_dealership'] },
  { archetypeId: 'franchise_licensor', businessIds: ['franchise_network'] },
  { archetypeId: 'marketplace_platform', businessIds: ['global_marketplace', 'vertical_marketplace'] },
  { archetypeId: 'bulk_food_processor', businessIds: ['food_factory'] },
  { archetypeId: 'packaged_food_manufacturer', businessIds: ['food_manufacturing'] },
  { archetypeId: 'industrial_manufacturer', businessIds: ['textile_factory', 'electronics_factory', 'automotive_manufacturing', 'heavy_industry'] },
  { archetypeId: 'industrial_automation_provider', businessIds: ['industrial_automation'] },
  { archetypeId: 'pharmaceutical_manufacturer', businessIds: ['pharma_plant'] },
  { archetypeId: 'shipbuilder', businessIds: ['shipyard_maritime'] },
  { archetypeId: 'parcel_delivery_carrier', businessIds: ['delivery_company'] },
  { archetypeId: 'warehouse_operator', businessIds: ['warehouse'] },
  { archetypeId: 'trucking_carrier', businessIds: ['trucking_company'] },
  { archetypeId: 'maritime_carrier', businessIds: ['shipping_company'] },
  { archetypeId: 'airline_operator', businessIds: ['airline'] },
  { archetypeId: 'logistics_network_integrator', businessIds: ['global_logistics_network'] },
  { archetypeId: 'freight_forwarder', businessIds: ['freight_forwarder'] },
  { archetypeId: 'cruise_operator', businessIds: ['cruise_line'] },
  { archetypeId: 'property_operator', businessIds: ['residential_property', 'apartment_complex', 'commercial_building', 'shopping_mall', 'industrial_estate'] },
  { archetypeId: 'infrastructure_concession', businessIds: ['mega_infrastructure'] },
  { archetypeId: 'construction_contractor', businessIds: ['construction_contractor'] },
  { archetypeId: 'property_management_brokerage', businessIds: ['property_brokerage'] },
  { archetypeId: 'power_generator', businessIds: ['power_plant'] },
  { archetypeId: 'renewable_power_generator', businessIds: ['solar_energy', 'wind_energy'] },
  { archetypeId: 'grid_operator', businessIds: ['energy_distribution'] },
  { archetypeId: 'mining_operator', businessIds: ['mining'] },
  { archetypeId: 'advanced_energy_operator', businessIds: ['advanced_energy_infra'] },
  { archetypeId: 'commercial_bank', businessIds: ['banking'] },
  { archetypeId: 'insurer', businessIds: ['insurance'] },
  { archetypeId: 'asset_manager', businessIds: ['investment_management', 'asset_management'] },
  { archetypeId: 'investment_bank', businessIds: ['global_financial_corp'] },
  { archetypeId: 'insurance_intermediary', businessIds: ['insurance_agent', 'insurance_broker'] },
  { archetypeId: 'pension_manager', businessIds: ['pension_fund'] },
  { archetypeId: 'software_vendor', businessIds: ['software_company'] },
  { archetypeId: 'saas_platform', businessIds: ['saas_platform'] },
  { archetypeId: 'cloud_compute_operator', businessIds: ['cloud_computing'] },
  { archetypeId: 'data_center_operator', businessIds: ['data_center'] },
  { archetypeId: 'ai_platform_operator', businessIds: ['artificial_intelligence'] },
  { archetypeId: 'quantum_research_operator', businessIds: ['quantum_computing'] },
  { archetypeId: 'it_project_services', businessIds: ['custom_dev_studio'] },
  { archetypeId: 'clinical_provider', businessIds: ['clinic', 'hospital'] },
  { archetypeId: 'pharma_commercializer', businessIds: ['pharmaceutical_company'] },
  { archetypeId: 'diagnostic_lab', businessIds: ['medical_laboratory'] },
  { archetypeId: 'biotech_pipeline', businessIds: ['biotechnology'] },
  { archetypeId: 'biomedical_research_institute', businessIds: ['advanced_research_center'] },
  { archetypeId: 'aerospace_manufacturer', businessIds: ['aerospace_manufacturing'] },
  { archetypeId: 'satellite_service_operator', businessIds: ['satellite_company'] },
  { archetypeId: 'launch_service_operator', businessIds: ['space_launch_company'] },
  { archetypeId: 'orbital_infrastructure_operator', businessIds: ['orbital_infrastructure'] },
  { archetypeId: 'space_logistics_operator', businessIds: ['space_logistics'] },
  { archetypeId: 'interplanetary_infrastructure_operator', businessIds: ['interplanetary_infrastructure'] },
  { archetypeId: 'management_consultancy', businessIds: ['management_consulting'] },
  { archetypeId: 'accounting_compliance', businessIds: ['accounting_cas'] },
  { archetypeId: 'digital_agency', businessIds: ['digital_agency'] },
  { archetypeId: 'engineering_consultancy', businessIds: ['engineering_services'] },
  { archetypeId: 'scientific_research_services', businessIds: ['scientific_rd_lab'] },
  { archetypeId: 'personal_service_operator', businessIds: ['personal_care_services'] },
  { archetypeId: 'travel_agency', businessIds: ['travel_agency_ota'] },
  { archetypeId: 'staffing_provider', businessIds: ['staffing_outsourcing'] },
  { archetypeId: 'bpo_operator', businessIds: ['bpo_call_center'] },
  { archetypeId: 'executive_search_firm', businessIds: ['executive_search'] },
  { archetypeId: 'water_utility', businessIds: ['clean_water_utility'] },
  { archetypeId: 'wastewater_operator', businessIds: ['wastewater_ipal'] },
  { archetypeId: 'recycling_operator', businessIds: ['waste_recycling'] },
  { archetypeId: 'remediation_operator', businessIds: ['land_remediation'] },
  { archetypeId: 'creator_media_studio', businessIds: ['creator_studio'] },
  { archetypeId: 'live_event_operator', businessIds: ['live_events_mice'] },
  { archetypeId: 'vocational_training_provider', businessIds: ['vocational_academy'] },
  { archetypeId: 'research_university', businessIds: ['university_research'] },
  { archetypeId: 'subscription_media_publisher', businessIds: ['subscription_media'] },
];

export const BUSINESS_ARCHETYPE_ASSIGNMENTS: Readonly<Record<string, BusinessArchetypeId>> = Object.fromEntries(
  BUSINESS_ARCHETYPE_GROUPS.flatMap(({ archetypeId, businessIds }) => businessIds.map((businessId) => [businessId, archetypeId]))
);

export const SECTOR_DEFAULT_ARCHETYPE: Readonly<Record<SectorId, BusinessArchetypeId>> = {
  food: 'food_service_operator',
  retail: 'retail_merchant',
  services: 'personal_service_operator',
  professional: 'management_consultancy',
  manufacturing: 'industrial_manufacturer',
  education_media: 'creator_media_studio',
  realestate: 'property_operator',
  logistics: 'parcel_delivery_carrier',
  finance: 'commercial_bank',
  energy: 'power_generator',
  utilities: 'water_utility',
  tech: 'software_vendor',
  healthcare: 'clinical_provider',
  aerospace: 'aerospace_manufacturer',
  frontier_biotech: 'biotech_pipeline',
};

const LEGACY_PRODUCT_CATEGORY: Readonly<Record<string, ProductCategory>> = {
  packaged_food: 'FINISHED_GOOD',
  consumer_electronics: 'FINISHED_GOOD',
  grid_power_mwh: 'INTERMEDIATE',
  medical_supplies: 'FINISHED_GOOD',
  orbital_modules: 'FINISHED_GOOD',
  advisory_retainers: 'SERVICE_ENTITLEMENT',
  reclaimed_water_tons: 'INTERMEDIATE',
  media_licenses: 'DIGITAL_GOOD',
};

const PLANNED_PRODUCTS: readonly ProductDefinition[] = [
  { productId: 'raw_agri_commodities', name: 'Raw Agricultural Commodities', unit: 'tonnes', category: 'RAW_MATERIAL', qualityAttributes: ['grade', 'moisture', 'origin'], lifecycle: 'PLANNED_PHASE4', schemaVersion: 1 },
  { productId: 'food_ingredients', name: 'Bulk Food Ingredients', unit: 'kg', category: 'INTERMEDIATE', qualityAttributes: ['grade', 'purity', 'food_safety_release'], lifecycle: 'PLANNED_PHASE4', schemaVersion: 1 },
  { productId: 'bakery_products', name: 'Bakery & Commissary Products', unit: 'crates', category: 'FINISHED_GOOD', qualityAttributes: ['freshness', 'shelf_life', 'food_safety_release'], lifecycle: 'PLANNED_PHASE4', schemaVersion: 1 },
];

export const PRODUCT_CATALOG: readonly ProductDefinition[] = [
  ...SUPPLY_CHAINS.map((chain): ProductDefinition => ({
    productId: chain.productId,
    name: chain.productName,
    unit: chain.unitLabel,
    category: LEGACY_PRODUCT_CATEGORY[chain.productId],
    qualityAttributes: [],
    lifecycle: 'LEGACY_ACTIVE',
    schemaVersion: 1,
  })),
  ...PLANNED_PRODUCTS,
];

export const PRODUCT_MAP: Readonly<Record<string, ProductDefinition>> = Object.fromEntries(
  PRODUCT_CATALOG.map((product) => [product.productId, product])
);

export const PRODUCT_FLOW_MEMBERSHIPS: readonly ProductFlowMembership[] = SUPPLY_CHAINS.flatMap((chain) => [
  ...chain.producerBusinessIds.map((businessId): ProductFlowMembership => ({ chainId: chain.id, productId: chain.productId, businessId, role: 'PRODUCER', lifecycle: 'LEGACY_ACTIVE' })),
  ...chain.storageBusinessIds.map((businessId): ProductFlowMembership => ({ chainId: chain.id, productId: chain.productId, businessId, role: 'STORAGE', lifecycle: 'LEGACY_ACTIVE' })),
  ...chain.logisticsBusinessIds.map((businessId): ProductFlowMembership => ({ chainId: chain.id, productId: chain.productId, businessId, role: businessId === 'freight_forwarder' ? 'FORWARDER' : 'CARRIER', lifecycle: 'LEGACY_ACTIVE' })),
  ...chain.retailBusinessIds.map((businessId): ProductFlowMembership => ({ chainId: chain.id, productId: chain.productId, businessId, role: 'RETAILER', lifecycle: 'LEGACY_ACTIVE' })),
]);

export const PLANNED_PRODUCT_STAGE_CONTRACTS: readonly PlannedProductStageContract[] = [
  { stageId: 'food_agriculture', businessId: 'agri_plantation', inputProductIds: [], outputProductId: 'raw_agri_commodities', role: 'PRODUCER', activationPhase: 'PHASE_4', schemaVersion: 1 },
  { stageId: 'bulk_food_processing', businessId: 'food_factory', inputProductIds: ['raw_agri_commodities'], outputProductId: 'food_ingredients', role: 'PROCESSOR', activationPhase: 'PHASE_4', schemaVersion: 1 },
  { stageId: 'packaged_food_manufacturing', businessId: 'food_manufacturing', inputProductIds: ['food_ingredients'], outputProductId: 'packaged_food', role: 'PROCESSOR', activationPhase: 'PHASE_4', schemaVersion: 1 },
  { stageId: 'bakery_commissary', businessId: 'bakery', inputProductIds: ['food_ingredients'], outputProductId: 'bakery_products', role: 'PROCESSOR', activationPhase: 'PHASE_4', schemaVersion: 1 },
];

const plannedStagesByBusiness = new Map<string, PlannedProductStageContract[]>();
for (const stage of PLANNED_PRODUCT_STAGE_CONTRACTS) {
  const existing = plannedStagesByBusiness.get(stage.businessId) ?? [];
  existing.push(stage);
  plannedStagesByBusiness.set(stage.businessId, existing);
}

const legacyMembershipsByBusiness = new Map<string, ProductFlowMembership[]>();
for (const membership of PRODUCT_FLOW_MEMBERSHIPS) {
  const existing = legacyMembershipsByBusiness.get(membership.businessId) ?? [];
  existing.push(membership);
  legacyMembershipsByBusiness.set(membership.businessId, existing);
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

export const BUSINESS_ARCHITECTURE_REGISTRY: Readonly<Record<BusinessId, BusinessArchitectureRecord>> = Object.fromEntries(
  BUSINESSES.map((business) => {
    const archetypeId = BUSINESS_ARCHETYPE_ASSIGNMENTS[business.id] ?? SECTOR_DEFAULT_ARCHETYPE[business.sectorId];
    const definition = BUSINESS_ARCHETYPE_DEFINITIONS[archetypeId];
    const activeMemberships = legacyMembershipsByBusiness.get(business.id) ?? [];
    const plannedStages = plannedStagesByBusiness.get(business.id) ?? [];
    const activeRoles = activeMemberships.map((membership) => membership.role === 'PRODUCER' ? 'PRODUCER'
      : membership.role === 'STORAGE' ? 'STORAGE'
      : membership.role === 'CARRIER' ? 'CARRIER'
      : membership.role === 'FORWARDER' ? 'FORWARDER'
      : 'RETAILER');
    const flowRoles = uniqueSorted([...definition.flowRoles, ...activeRoles]) as FlowRole[];
    const inputProductIds = uniqueSorted([
      ...activeMemberships.filter((membership) => membership.role !== 'PRODUCER').map((membership) => membership.productId),
      ...plannedStages.flatMap((stage) => stage.inputProductIds),
    ]);
    const outputProductIds = uniqueSorted([
      ...activeMemberships.filter((membership) => membership.role === 'PRODUCER' || membership.role === 'STORAGE' || membership.role === 'CARRIER' || membership.role === 'FORWARDER').map((membership) => membership.productId),
      ...plannedStages.map((stage) => stage.outputProductId),
    ]);
    const record: BusinessArchitectureRecord = {
      businessId: business.id,
      displayName: business.name,
      sectorId: business.sectorId,
      archetypeId,
      classifications: [],
      classificationStatus: 'PENDING_SOURCE_VERIFICATION',
      classificationNotes: 'No per-business official code is asserted until the exact KBLI 2025 / ISIC Rev. 5 activity, effective date and primary source are verified.',
      tier: SECTOR_MAP[business.sectorId].tier,
      inputProductIds,
      outputProductIds,
      operatingModelId: definition.operatingModelId,
      unitEconomicsProfileId: `ue_${archetypeId}`,
      workforceProfileId: `wf_${archetypeId}`,
      valuationProfileId: `val_${archetypeId}`,
      flowRoles,
      schemaVersion: 1,
    };
    return [business.id, record];
  })
);

export const LEGACY_NUMERIC_PARAMETER_PROVENANCE = {
  businessCatalog: {
    evidenceClass: 'BALANCE_PARAMETER',
    fields: ['baseCost', 'baseRevenue', 'baseExpenses', 'baseAssetValue', 'baseBranchCost', 'levelCostBase', 'costGrowth', 'branchCostGrowth', 'levelCostGrowth', 'margin', 'baseCapacity'],
    notes: 'Existing values reproduce the legacy game balance. The margin field is an expense-fraction input and is not an empirical gross-margin observation.',
  },
  workforce: {
    evidenceClass: 'BALANCE_PARAMETER',
    fields: ['employeesPerUnit', 'employeesPerBranch', 'wageWeight', 'productivity'],
    notes: 'Existing staffing ratios and wage weights are game-balance parameters. Phase 2 references role IDs without adding new staffing quantities.',
  },
  valuation: {
    evidenceClass: 'BALANCE_PARAMETER',
    fields: ['anchorPrice', 'elasticity', 'earningsMultiple', 'revenueMultiple', 'capRate'],
    notes: 'Existing valuation anchors are simulated baselines, not observed transaction comparables or appraisals.',
  },
  sectorBenchmarks: {
    evidenceClass: 'UNVERIFIED',
    fields: ['grossMarginBenchmarkPct', 'empiricalGrossMarginPct', 'workforceSharePct', 'gdpSharePct'],
    notes: 'Existing benchmark fields are not promoted into per-business empirical references until the primary source, metric definition, geography, period and effective classification are attached.',
  },
} as const;

export interface BusinessArchitectureValidationIssue {
  code: string;
  message: string;
  businessId?: string;
  profileId?: string;
}

const VALID_FLOW_ROLES = new Set<FlowRole>([
  'PRODUCER', 'PROCESSOR', 'STORAGE', 'CARRIER', 'FORWARDER', 'RETAILER',
  'CUSTOMER', 'SERVICE_PROVIDER', 'FINANCIAL_INTERMEDIARY', 'PLATFORM',
]);

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const VALID_PRODUCT_UNITS = new Set(['crates', 'units', 'MWh', 'batches', 'modules', 'engagements', 'tons', 'passes', 'tonnes', 'kg']);

const VALID_QUANTITY_UNITS = new Set([
  'units', 'episodes', 'hours', 'milestones', 'subscriber_periods', 'currency_volume',
  'aum_currency_balance', 'interest_bearing_balance', 'policy_periods', 'mandates',
  'licensed_sales_volume', 'occupied_area_periods', 'MWh', 'tonne_kilometres',
  'accepted_project_milestones', 'tickets',
]);

function validNumericEvidence(parameter: NumericParameterEvidence | undefined): boolean {
  return parameter === undefined || (
    Number.isFinite(parameter.value)
    && parameter.value >= 0
    && Boolean(parameter.evidenceClass)
    && parameter.notes.trim().length > 0
  );
}

function validClassification(classification: ActivityClassification): boolean {
  return (classification.system === 'KBLI_2025' || classification.system === 'ISIC_REV5')
    && classification.code.trim().length > 0
    && classification.label.trim().length > 0
    && isIsoDate(classification.effectiveFrom)
    && classification.sourceRef.trim().length > 0
    && (classification.shareOfActivityPct === undefined || (Number.isFinite(classification.shareOfActivityPct) && classification.shareOfActivityPct >= 0 && classification.shareOfActivityPct <= 100));
}

export function validateBusinessArchitectureRegistry(): { valid: boolean; issues: BusinessArchitectureValidationIssue[] } {
  const issues: BusinessArchitectureValidationIssue[] = [];
  const businessIds = BUSINESSES.map((business) => business.id);
  const sectorIds = new Set(SECTORS.map((sector) => sector.id));
  const productCatalogIds = PRODUCT_CATALOG.map((product) => product.productId);
  const productIds = new Set(productCatalogIds);
  const supplyChainById = new Map<string, (typeof SUPPLY_CHAINS)[number]>(
    SUPPLY_CHAINS.map((chain) => [chain.id, chain] as const)
  );

  if (SECTORS.length !== 15 || sectorIds.size !== 15) {
    issues.push({ code: 'SECTOR_CATALOG', message: `Expected 15 unique sectors; found ${SECTORS.length} entries and ${sectorIds.size} unique IDs.` });
  }
  if (BUSINESSES.length !== 92 || new Set(businessIds).size !== 92) {
    issues.push({ code: 'BUSINESS_CATALOG', message: `Expected 92 unique Business IDs; found ${BUSINESSES.length} entries and ${new Set(businessIds).size} unique IDs.` });
  }
  if (productCatalogIds.length !== productIds.size) {
    issues.push({ code: 'DUPLICATE_PRODUCT_ID', message: `Product catalog contains ${productCatalogIds.length - productIds.size} duplicate product IDs.` });
  }
  for (const product of PRODUCT_CATALOG) {
    if (!product.productId.trim() || !product.name.trim() || !VALID_PRODUCT_UNITS.has(product.unit) || product.schemaVersion !== 1) {
      issues.push({ code: 'INVALID_PRODUCT_DEFINITION', message: `Product ${product.productId || '(empty id)'} has missing identity/unit metadata or an unsupported schema version.` });
    }
  }
  for (const chain of SUPPLY_CHAINS) {
    const product = PRODUCT_CATALOG.find((candidate) => candidate.productId === chain.productId);
    if (!product || product.lifecycle !== 'LEGACY_ACTIVE') {
      issues.push({ code: 'LEGACY_CHAIN_PRODUCT_NOT_ACTIVE', message: `Existing supply chain ${chain.id} must resolve to a LEGACY_ACTIVE product.` });
    }
  }

  for (const sector of SECTORS) {
    const defaultArchetype = SECTOR_DEFAULT_ARCHETYPE[sector.id];
    if (!defaultArchetype || !BUSINESS_ARCHETYPE_DEFINITIONS[defaultArchetype]) {
      issues.push({ code: 'SECTOR_DEFAULT_ARCHETYPE', message: `Sector ${sector.id} has no valid default archetype.` });
    }
  }

  const assignedBusinessIds = Object.keys(BUSINESS_ARCHETYPE_ASSIGNMENTS);
  for (const businessId of assignedBusinessIds) {
    if (!BUSINESS_MAP[businessId]) {
      issues.push({ code: 'UNKNOWN_BUSINESS_ASSIGNMENT', message: `Archetype assignment references unknown Business ID ${businessId}.`, businessId });
    }
  }

  for (const business of BUSINESSES) {
    const record = BUSINESS_ARCHITECTURE_REGISTRY[business.id];
    if (!record) {
      issues.push({ code: 'MISSING_ARCHITECTURE_RECORD', message: 'Business is missing an architecture record.', businessId: business.id });
      continue;
    }
    if (!sectorIds.has(record.sectorId)) {
      issues.push({ code: 'UNKNOWN_SECTOR', message: `Business references unknown sector ${record.sectorId}.`, businessId: business.id });
    } else if (record.tier !== SECTOR_MAP[record.sectorId].tier) {
      issues.push({ code: 'INVALID_BUSINESS_TIER', message: `Business tier ${record.tier} does not match sector tier ${SECTOR_MAP[record.sectorId].tier}.`, businessId: business.id });
    }
    const archetypeDefinition = BUSINESS_ARCHETYPE_DEFINITIONS[record.archetypeId];
    if (!archetypeDefinition) {
      issues.push({ code: 'MISSING_ARCHETYPE', message: `Business references missing archetype ${record.archetypeId}.`, businessId: business.id });
      continue;
    }
    const unitEconomicsProfile = UNIT_ECONOMICS_PROFILES[record.unitEconomicsProfileId];
    const workforceProfile = WORKFORCE_PROFILES[record.workforceProfileId];
    const valuationProfile = VALUATION_PROFILES[record.valuationProfileId];
    if (!unitEconomicsProfile) {
      issues.push({ code: 'MISSING_UNIT_ECONOMICS_PROFILE', message: `Missing unit economics profile ${record.unitEconomicsProfileId}.`, businessId: business.id, profileId: record.unitEconomicsProfileId });
    } else if (unitEconomicsProfile.archetypeId !== record.archetypeId) {
      issues.push({ code: 'UNIT_ECONOMICS_ARCHETYPE_MISMATCH', message: `Unit economics profile ${record.unitEconomicsProfileId} belongs to another archetype.`, businessId: business.id, profileId: record.unitEconomicsProfileId });
    }
    if (!workforceProfile) {
      issues.push({ code: 'MISSING_WORKFORCE_PROFILE', message: `Missing workforce profile ${record.workforceProfileId}.`, businessId: business.id, profileId: record.workforceProfileId });
    } else if (workforceProfile.archetypeId !== record.archetypeId) {
      issues.push({ code: 'WORKFORCE_ARCHETYPE_MISMATCH', message: `Workforce profile ${record.workforceProfileId} belongs to another archetype.`, businessId: business.id, profileId: record.workforceProfileId });
    }
    if (!valuationProfile) {
      issues.push({ code: 'MISSING_VALUATION_PROFILE', message: `Missing valuation profile ${record.valuationProfileId}.`, businessId: business.id, profileId: record.valuationProfileId });
    } else if (valuationProfile.archetypeId !== record.archetypeId) {
      issues.push({ code: 'VALUATION_ARCHETYPE_MISMATCH', message: `Valuation profile ${record.valuationProfileId} belongs to another archetype.`, businessId: business.id, profileId: record.valuationProfileId });
    }
    if (record.displayName !== business.name || record.sectorId !== business.sectorId) {
      issues.push({ code: 'SOURCE_CATALOG_DRIFT', message: 'Architecture display name or sector assignment differs from the canonical business catalog.', businessId: business.id });
    }
    const primaryCount = record.classifications.filter((classification) => classification.isPrimary).length;
    const classificationKeys = record.classifications.map((classification) => `${classification.system}|${classification.code}`);
    if (new Set(classificationKeys).size !== classificationKeys.length) {
      issues.push({ code: 'DUPLICATE_ACTIVITY_CLASSIFICATION', message: 'A classification code may appear only once per business and code system.', businessId: business.id });
    }
    if (primaryCount > 1 || record.classifications.some((classification) => !validClassification(classification))) {
      issues.push({ code: 'INVALID_CLASSIFICATION', message: 'Classification must use a supported code system, valid effective date, source reference and at most one primary code.', businessId: business.id });
    }
    if (record.classificationStatus === 'VERIFIED' && primaryCount !== 1) {
      issues.push({ code: 'VERIFIED_CLASSIFICATION_MISSING_PRIMARY', message: 'Verified classifications require exactly one primary activity code.', businessId: business.id });
    }
    if (record.classifications.length === 0 && record.classificationStatus === 'VERIFIED') {
      issues.push({ code: 'VERIFIED_CLASSIFICATION_EMPTY', message: 'Classification status cannot be verified when no activity codes exist.', businessId: business.id });
    }
    if (new Set(record.flowRoles).size !== record.flowRoles.length) {
      issues.push({ code: 'DUPLICATE_FLOW_ROLE', message: 'Business flow roles must be unique.', businessId: business.id });
    }
    if (new Set(record.inputProductIds).size !== record.inputProductIds.length || new Set(record.outputProductIds).size !== record.outputProductIds.length) {
      issues.push({ code: 'DUPLICATE_PRODUCT_REFERENCE', message: 'Input and output product references must be unique within a business record.', businessId: business.id });
    }
    for (const productId of [...record.inputProductIds, ...record.outputProductIds]) {
      if (!productIds.has(productId)) {
        issues.push({ code: 'UNKNOWN_PRODUCT', message: `Business references unknown product ${productId}.`, businessId: business.id });
      }
    }
    if (record.flowRoles.some((role) => !VALID_FLOW_ROLES.has(role))) {
      issues.push({ code: 'UNKNOWN_FLOW_ROLE', message: 'Business has an unsupported product-flow role.', businessId: business.id });
    }
  }

  const membershipKeys = new Set<string>();
  for (const membership of PRODUCT_FLOW_MEMBERSHIPS) {
    const key = `${membership.chainId}|${membership.businessId}|${membership.role}`;
    if (membershipKeys.has(key)) {
      issues.push({ code: 'DUPLICATE_FLOW_MEMBERSHIP', message: `Duplicate legacy flow membership ${key}.`, businessId: membership.businessId });
    }
    membershipKeys.add(key);
    if (!BUSINESS_MAP[membership.businessId]) {
      issues.push({ code: 'UNKNOWN_FLOW_BUSINESS', message: `Legacy flow membership references unknown business ${membership.businessId}.`, businessId: membership.businessId });
    }
    const chain = supplyChainById.get(membership.chainId);
    if (!chain || chain.productId !== membership.productId) {
      issues.push({ code: 'FLOW_CHAIN_PRODUCT_MISMATCH', message: `Legacy membership ${key} does not match an existing chain/product pair.`, businessId: membership.businessId });
    } else {
      const roleMembers = membership.role === 'PRODUCER' ? chain.producerBusinessIds
        : membership.role === 'STORAGE' ? chain.storageBusinessIds
        : membership.role === 'RETAILER' ? chain.retailBusinessIds
        : chain.logisticsBusinessIds;
      if (!roleMembers.includes(membership.businessId)) {
        issues.push({ code: 'FLOW_ROLE_MEMBERSHIP_MISMATCH', message: `Business ${membership.businessId} is not listed for role ${membership.role} in ${membership.chainId}.`, businessId: membership.businessId });
      }
      if (membership.role === 'FORWARDER' && membership.businessId !== 'freight_forwarder') {
        issues.push({ code: 'INVALID_FORWARDER_ROLE', message: 'FORWARDER role is reserved for the freight_forwarder business archetype.', businessId: membership.businessId });
      }
      if (membership.role === 'CARRIER' && membership.businessId === 'freight_forwarder') {
        issues.push({ code: 'FORWARDER_AS_CARRIER', message: 'Freight forwarder must not be counted as owned physical carrier capacity.', businessId: membership.businessId });
      }
    }
    if (!productIds.has(membership.productId)) {
      issues.push({ code: 'UNKNOWN_FLOW_PRODUCT', message: `Legacy flow membership references unknown product ${membership.productId}.`, businessId: membership.businessId });
    }
  }

  const stageIds = new Set<string>();
  const plannedOutputOwners = new Map<ProductId, string>();
  const stageByOutput = new Map<ProductId, PlannedProductStageContract>();
  for (const stage of PLANNED_PRODUCT_STAGE_CONTRACTS) {
    if (stageIds.has(stage.stageId)) {
      issues.push({ code: 'DUPLICATE_STAGE_ID', message: `Duplicate planned product stage ${stage.stageId}.`, businessId: stage.businessId });
    }
    stageIds.add(stage.stageId);
    if (!BUSINESS_MAP[stage.businessId]) {
      issues.push({ code: 'UNKNOWN_STAGE_BUSINESS', message: `Planned product stage references unknown business ${stage.businessId}.`, businessId: stage.businessId });
    }
    if (stage.schemaVersion !== 1 || stage.activationPhase !== 'PHASE_4' || !stage.stageId.trim()) {
      issues.push({ code: 'INVALID_PLANNED_STAGE_CONTRACT', message: `Planned product stage ${stage.stageId} has invalid activation/schema metadata.`, businessId: stage.businessId });
    }
    if (!productIds.has(stage.outputProductId) || stage.inputProductIds.some((id) => !productIds.has(id))) {
      issues.push({ code: 'UNKNOWN_STAGE_PRODUCT', message: `Planned product stage ${stage.stageId} references an unknown product.`, businessId: stage.businessId });
    }
    if (stage.inputProductIds.includes(stage.outputProductId)) {
      issues.push({ code: 'SELF_REFERENTIAL_PRODUCT_STAGE', message: `Planned product stage ${stage.stageId} cannot consume its own output product.`, businessId: stage.businessId });
    }
    if ((stage.role === 'PRODUCER' && stage.inputProductIds.length > 0) || (stage.role === 'PROCESSOR' && stage.inputProductIds.length === 0)) {
      issues.push({ code: 'INVALID_STAGE_ROLE_INPUTS', message: `Planned product stage ${stage.stageId} has inputs inconsistent with role ${stage.role}.`, businessId: stage.businessId });
    }
    const existingOwner = plannedOutputOwners.get(stage.outputProductId);
    if (existingOwner && existingOwner !== stage.businessId) {
      issues.push({ code: 'DUPLICATE_PLANNED_PRODUCT_OUTPUT', message: `Product ${stage.outputProductId} has multiple planned stage owners: ${existingOwner} and ${stage.businessId}.`, businessId: stage.businessId });
    }
    plannedOutputOwners.set(stage.outputProductId, stage.businessId);
    stageByOutput.set(stage.outputProductId, stage);
  }

  const visitingStageIds = new Set<string>();
  const visitedStageIds = new Set<string>();
  const visitPlannedStage = (stage: PlannedProductStageContract): void => {
    if (visitingStageIds.has(stage.stageId)) {
      issues.push({ code: 'PRODUCT_FLOW_CYCLE', message: `Planned product stages contain a cycle through ${stage.stageId}.`, businessId: stage.businessId });
      return;
    }
    if (visitedStageIds.has(stage.stageId)) return;
    visitingStageIds.add(stage.stageId);
    for (const inputProductId of stage.inputProductIds) {
      const upstreamStage = stageByOutput.get(inputProductId);
      if (upstreamStage) visitPlannedStage(upstreamStage);
    }
    visitingStageIds.delete(stage.stageId);
    visitedStageIds.add(stage.stageId);
  };
  for (const stage of PLANNED_PRODUCT_STAGE_CONTRACTS) visitPlannedStage(stage);

  for (const [profileId, profile] of Object.entries(UNIT_ECONOMICS_PROFILES)) {
    const expectedBasis: Record<RevenueBasis, PriceBasis> = {
      UNITS_SOLD: 'PER_UNIT',
      SERVICE_EPISODES: 'PER_EPISODE',
      BILLABLE_HOURS: 'PER_HOUR',
      CONTRACT_MILESTONES: 'PER_CONTRACT',
      SUBSCRIPTION_ARR: 'PER_CONTRACT',
      GMV_TAKE_RATE: 'PERCENT_OF_GMV',
      AUM_FEE: 'PERCENT_OF_AUM',
      NET_INTEREST_MARGIN: 'SPREAD',
      INSURANCE_PREMIUMS: 'PER_CONTRACT',
      UNDERWRITING_FEES: 'PER_CONTRACT',
      ROYALTY: 'PERCENT_OF_GMV',
      RENTAL_NOI: 'PER_UNIT',
      ENERGY_MWH: 'PER_MWH',
      FREIGHT_VOLUME: 'PER_TON_KM',
      PROJECT_BACKLOG: 'PER_CONTRACT',
    };
    const expected = expectedBasis[profile.revenueBasis];
    if (profile.priceBasis !== expected) {
      issues.push({ code: 'INCOMPATIBLE_REVENUE_PRICE_BASIS', message: `Profile ${profileId} combines ${profile.revenueBasis} with incompatible ${profile.priceBasis}.`, profileId });
    }
    if (profile.simulationCalibration.evidenceClass !== 'EMPIRICAL_CALIBRATION' && profile.empiricalReference) {
      issues.push({ code: 'UNSUPPORTED_EMPIRICAL_REFERENCE', message: `Profile ${profileId} has empirical values without an empirical evidence class.`, profileId });
    }
    if (!VALID_QUANTITY_UNITS.has(profile.quantityUnit) || !profile.simulationCalibration.notes.trim() || !profile.simulationCalibration.version.trim()) {
      issues.push({ code: 'INCOMPLETE_UNIT_ECONOMICS', message: `Profile ${profileId} has an unsupported quantity unit or missing calibration metadata.`, profileId });
    }
  }

  for (const [profileId, profile] of Object.entries(WORKFORCE_PROFILES)) {
    if (!profile.roleIds.length || !profile.criticalRoleIds.every((roleId) => profile.roleIds.includes(roleId))) {
      issues.push({ code: 'INVALID_WORKFORCE_ROLE_SET', message: `Workforce profile ${profileId} has no roles or declares a critical role outside its role set.`, profileId });
    }
    for (const parameter of profile.numericAssumptions) {
      if (!validNumericEvidence(parameter)) {
        issues.push({ code: 'UNCLASSIFIED_WORKFORCE_PARAMETER', message: `Workforce profile ${profileId} contains an invalid or unclassified numeric parameter.`, profileId });
      }
    }
    if (!validNumericEvidence(profile.minimumCoveragePct) || !validNumericEvidence(profile.automationExposure)) {
      issues.push({ code: 'UNCLASSIFIED_WORKFORCE_CALIBRATION', message: `Workforce profile ${profileId} has an invalid numeric assumption without an evidence class.`, profileId });
    }
  }

  for (const [profileId, profile] of Object.entries(VALUATION_PROFILES)) {
    if (!profile.currency || !profile.region || !isIsoDate(profile.effectiveDate) || !profile.source.trim()) {
      issues.push({ code: 'INCOMPLETE_VALUATION_PROFILE', message: `Valuation profile ${profileId} is missing currency, region, effective date or source status.`, profileId });
    }
    if (profile.confidence !== 'UNASSESSED' && profile.source.includes('Method template only')) {
      issues.push({ code: 'UNSUPPORTED_VALUATION_CONFIDENCE', message: `Valuation profile ${profileId} claims confidence without supporting evidence.`, profileId });
    }
  }

  const expectedBusinessIds = new Set(businessIds);
  const actualRecordIds = Object.keys(BUSINESS_ARCHITECTURE_REGISTRY);
  if (actualRecordIds.length !== expectedBusinessIds.size || actualRecordIds.some((businessId) => !expectedBusinessIds.has(businessId))) {
    issues.push({ code: 'ARCHITECTURE_REGISTRY_COVERAGE', message: 'Architecture registry keys do not match the canonical Business ID set exactly.' });
  }

  return { valid: issues.length === 0, issues };
}
