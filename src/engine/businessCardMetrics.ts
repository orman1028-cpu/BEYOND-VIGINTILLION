import {
  add,
  div,
  fromNumber,
  gt,
  gte,
  maxAffordableGeometric,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { computeBusinessEnvironment, getEmpiricalSectorCalibration } from './businessReality';
import { BUSINESS_MAP, BUSINESSES, SECTOR_MAP } from './data/industries';
import { MARKETING_TIERS, STAFFING_LEVELS } from './data/supplyChain';
import { getBusinessLevelCost, getBusinessUnitBasePrice, getBusinessUnitCost } from './economy';
import { getBusinessValuationProfile, type ValuationConfidence } from './globalBusinessValuation';
import { calculateOrganizationEffects } from './organization';
import { getLatestJurisdictionRule } from './regulatory/rulebook';
import type { LicenseStatus } from './regulatory/types';
import { evaluateArchetypeUnitEconomics } from './regulatory/unitEconomicsConsolidation';
import { classifyBusinessFlowKind, type ProductFlowKind } from './supplyChainProductFlow';
import { evaluateWorkforceHiring, getBusinessWorkforceMetrics } from './workforce';
import type {
  BusinessMetrics,
  EconomicSummary,
  EducationWorkforceLevel,
  GameState,
  SectorId,
} from './types';

export type AssetTenureType =
  | 'Turnkey · Leasehold'
  | 'Freehold · Capex'
  | 'Asset-Light · Retainer'
  | 'IP · Platform'
  | 'IP · Regulated'
  | 'Regulated · Concession';

export type BusinessIconKey =
  | 'restaurant'
  | 'coffee'
  | 'fast_food'
  | 'bakery'
  | 'food_mfg'
  | 'hotel'
  | 'agri'
  | 'cloud_kitchen'
  | 'convenience'
  | 'supermarket'
  | 'department'
  | 'ecommerce'
  | 'marketplace'
  | 'auto'
  | 'franchise'
  | 'factory'
  | 'textile'
  | 'electronics'
  | 'automotive_mfg'
  | 'heavy_industry'
  | 'automation'
  | 'pharma_plant'
  | 'shipyard'
  | 'delivery'
  | 'warehouse'
  | 'trucking'
  | 'shipping'
  | 'airline'
  | 'global_logistics'
  | 'port'
  | 'cruise'
  | 'residential'
  | 'apartment'
  | 'commercial'
  | 'mall'
  | 'industrial_estate'
  | 'mega_infra'
  | 'construction'
  | 'property_broker'
  | 'power_plant'
  | 'solar'
  | 'wind'
  | 'grid'
  | 'mining'
  | 'fusion'
  | 'banking'
  | 'insurance'
  | 'investment'
  | 'asset_mgmt'
  | 'global_finance'
  | 'pension'
  | 'software'
  | 'saas'
  | 'cloud'
  | 'datacenter'
  | 'ai'
  | 'quantum'
  | 'streaming'
  | 'clinic'
  | 'hospital'
  | 'pharma'
  | 'lab'
  | 'biotech'
  | 'research_center'
  | 'aerospace_mfg'
  | 'satellite'
  | 'launch'
  | 'orbital'
  | 'space_logistics'
  | 'interplanetary'
  | 'consulting'
  | 'accounting'
  | 'agency'
  | 'engineering'
  | 'science_rd'
  | 'wellness'
  | 'travel'
  | 'staffing'
  | 'bpo'
  | 'exec_search'
  | 'water'
  | 'wastewater'
  | 'recycling'
  | 'remediation'
  | 'creator'
  | 'events'
  | 'academy'
  | 'university';

export interface BusinessMetadata {
  isicCode: string;
  kbli2025Code: string;
  sectorTag: string;
  valueTier: 'Tier 1' | 'Tier 2' | 'Tier 3' | 'Tier 4' | 'Tier 5';
  intensityTag: string;
  formatTag: string;
  assetTenure: AssetTenureType;
  iconKey: BusinessIconKey;
}

const SECTOR_DEFAULTS: Record<SectorId, BusinessMetadata> = {
  food: {
    isicCode: 'I-56',
    kbli2025Code: 'I-56',
    sectorTag: 'F&B',
    valueTier: 'Tier 2',
    intensityTag: 'Labor-Intensive',
    formatTag: 'Single Unit',
    assetTenure: 'Turnkey · Leasehold',
    iconKey: 'restaurant',
  },
  retail: {
    isicCode: 'G-47',
    kbli2025Code: 'G-47',
    sectorTag: 'Retail',
    valueTier: 'Tier 2',
    intensityTag: 'Inventory-Bound',
    formatTag: 'Storefront',
    assetTenure: 'Turnkey · Leasehold',
    iconKey: 'convenience',
  },
  manufacturing: {
    isicCode: 'C-25',
    kbli2025Code: 'C-25',
    sectorTag: 'Manufacturing',
    valueTier: 'Tier 3',
    intensityTag: 'Capital-Heavy',
    formatTag: 'Plant Facility',
    assetTenure: 'Freehold · Capex',
    iconKey: 'factory',
  },
  logistics: {
    isicCode: 'H-49',
    kbli2025Code: 'H-49',
    sectorTag: 'Logistics',
    valueTier: 'Tier 3',
    intensityTag: 'Fleet-Network',
    formatTag: 'Hub & Route',
    assetTenure: 'Freehold · Capex',
    iconKey: 'delivery',
  },
  realestate: {
    isicCode: 'L-68',
    kbli2025Code: 'L-68',
    sectorTag: 'Real Estate',
    valueTier: 'Tier 4',
    intensityTag: 'Asset-Backed',
    formatTag: 'SPV Holding',
    assetTenure: 'Freehold · Capex',
    iconKey: 'commercial',
  },
  energy: {
    isicCode: 'D-35',
    kbli2025Code: 'D-35',
    sectorTag: 'Energy',
    valueTier: 'Tier 4',
    intensityTag: 'Capital-Heavy',
    formatTag: 'Utility Grid',
    assetTenure: 'Regulated · Concession',
    iconKey: 'power_plant',
  },
  finance: {
    isicCode: 'K-64',
    kbli2025Code: 'L-64',
    sectorTag: 'Finance',
    valueTier: 'Tier 4',
    intensityTag: 'Capital-Regulated',
    formatTag: 'Licensed Entity',
    assetTenure: 'Regulated · Concession',
    iconKey: 'banking',
  },
  tech: {
    isicCode: 'J-62',
    kbli2025Code: 'K-62',
    sectorTag: 'Tech & AI',
    valueTier: 'Tier 4',
    intensityTag: 'IP-Scalable',
    formatTag: 'Platform',
    assetTenure: 'IP · Platform',
    iconKey: 'software',
  },
  healthcare: {
    isicCode: 'Q-86',
    kbli2025Code: 'R-86',
    sectorTag: 'Healthcare',
    valueTier: 'Tier 3',
    intensityTag: 'Licensed Clinical',
    formatTag: 'Medical Facility',
    assetTenure: 'Regulated · Concession',
    iconKey: 'clinic',
  },
  aerospace: {
    isicCode: 'C-303',
    kbli2025Code: 'C-303',
    sectorTag: 'Aerospace',
    valueTier: 'Tier 3',
    intensityTag: 'Frontier Capex',
    formatTag: 'Oligopoly Complex',
    assetTenure: 'Freehold · Capex',
    iconKey: 'aerospace_mfg',
  },
  professional: {
    isicCode: 'M-70',
    kbli2025Code: 'N-70',
    sectorTag: 'Advisory',
    valueTier: 'Tier 3',
    intensityTag: 'Asset-Light',
    formatTag: 'Retainer Practice',
    assetTenure: 'Asset-Light · Retainer',
    iconKey: 'consulting',
  },
  services: {
    isicCode: 'N-78',
    kbli2025Code: 'O-78',
    sectorTag: 'Services',
    valueTier: 'Tier 2',
    intensityTag: 'Labor-Intensive',
    formatTag: 'Service Desk',
    assetTenure: 'Turnkey · Leasehold',
    iconKey: 'bpo',
  },
  utilities: {
    isicCode: 'E-36',
    kbli2025Code: 'E-36',
    sectorTag: 'Water & Waste',
    valueTier: 'Tier 2',
    intensityTag: 'Circular Infra',
    formatTag: 'Treatment Plant',
    assetTenure: 'Regulated · Concession',
    iconKey: 'water',
  },
  education_media: {
    isicCode: 'P-85',
    kbli2025Code: 'Q-85',
    sectorTag: 'Edu & Media',
    valueTier: 'Tier 2',
    intensityTag: 'Experience & IP',
    formatTag: 'Cohort / Studio',
    assetTenure: 'IP · Platform',
    iconKey: 'creator',
  },
  frontier_biotech: {
    isicCode: 'M-72',
    kbli2025Code: 'N-72',
    sectorTag: 'Frontier Biotech',
    valueTier: 'Tier 5',
    intensityTag: 'R&D Intensive',
    formatTag: 'Research Facility',
    assetTenure: 'IP · Regulated',
    iconKey: 'clinic',
  },
};

const BUSINESS_META_OVERRIDES: Record<string, Partial<BusinessMetadata>> = {
  restaurant: { formatTag: 'Single Unit', assetTenure: 'Turnkey · Leasehold', iconKey: 'restaurant' },
  coffee_shop: { formatTag: 'Specialty · Roastery', assetTenure: 'Turnkey · Leasehold', iconKey: 'coffee' },
  fast_food_chain: { formatTag: 'Franchise · Chain', assetTenure: 'Turnkey · Leasehold', iconKey: 'fast_food' },
  bakery: { formatTag: 'Commissary', assetTenure: 'Turnkey · Leasehold', iconKey: 'bakery' },
  food_manufacturing: { isicCode: 'C-10', kbli2025Code: 'C-10', valueTier: 'Tier 3', intensityTag: 'Capital-Heavy', formatTag: 'Packaged Foods', assetTenure: 'Freehold · Capex', iconKey: 'food_mfg' },
  hotel_restaurant: { isicCode: 'I-55', kbli2025Code: 'I-55', valueTier: 'Tier 3', formatTag: 'Flagship Hospitality', assetTenure: 'Freehold · Capex', iconKey: 'hotel' },
  agri_plantation: { isicCode: 'A-01', kbli2025Code: 'A-01', sectorTag: 'Agri', valueTier: 'Tier 1', intensityTag: 'Primary Biosphere', formatTag: 'Plantation Estate', assetTenure: 'Freehold · Capex', iconKey: 'agri' },
  cloud_kitchen: { formatTag: 'Virtual Hub', assetTenure: 'Turnkey · Leasehold', iconKey: 'cloud_kitchen' },

  convenience_store: { formatTag: 'Neighborhood Format', assetTenure: 'Turnkey · Leasehold', iconKey: 'convenience' },
  supermarket: { formatTag: 'Anchor Grocery', assetTenure: 'Turnkey · Leasehold', iconKey: 'supermarket' },
  department_store: { formatTag: 'Multi-Floor Retail', assetTenure: 'Freehold · Capex', iconKey: 'department' },
  ecommerce: { isicCode: 'G-4791', kbli2025Code: 'G-4791', valueTier: 'Tier 3', intensityTag: 'Asset-Light', formatTag: 'D2C Storefront', assetTenure: 'IP · Platform', iconKey: 'ecommerce' },
  global_marketplace: { isicCode: 'J-6312', kbli2025Code: 'K-6312', valueTier: 'Tier 4', intensityTag: 'Two-Sided Network', formatTag: 'Marketplace Platform', assetTenure: 'IP · Platform', iconKey: 'marketplace' },
  auto_dealership: { isicCode: 'G-45', kbli2025Code: 'G-45', formatTag: 'Showroom & Service', assetTenure: 'Freehold · Capex', iconKey: 'auto' },
  franchise_network: { formatTag: 'Franchise Playbook', assetTenure: 'IP · Platform', iconKey: 'franchise' },

  food_factory: { isicCode: 'C-10', kbli2025Code: 'C-10', formatTag: 'Bulk Ingredients', iconKey: 'food_mfg' },
  textile_factory: { isicCode: 'C-13', kbli2025Code: 'C-13', formatTag: 'Garment Mill', iconKey: 'textile' },
  electronics_factory: { isicCode: 'C-26', kbli2025Code: 'C-26', formatTag: 'Cleanroom Fab', iconKey: 'electronics' },
  automotive_manufacturing: { isicCode: 'C-29', kbli2025Code: 'C-29', formatTag: 'Assembly Complex', iconKey: 'automotive_mfg' },
  heavy_industry: { isicCode: 'C-24', kbli2025Code: 'C-24', formatTag: 'Steel & Turbine', iconKey: 'heavy_industry' },
  industrial_automation: { isicCode: 'C-28', kbli2025Code: 'C-28', valueTier: 'Tier 4', formatTag: 'Lights-Out Robotics', iconKey: 'automation' },
  pharma_plant: { isicCode: 'C-21', kbli2025Code: 'C-21', intensityTag: 'GMP Regulated', formatTag: 'GMP Pharma Plant', assetTenure: 'Regulated · Concession', iconKey: 'pharma_plant' },
  shipyard_maritime: { isicCode: 'C-301', kbli2025Code: 'C-301', formatTag: 'Drydock & Hull', iconKey: 'shipyard' },

  delivery_company: { isicCode: 'H-53', kbli2025Code: 'H-53', valueTier: 'Tier 2', intensityTag: 'Labor-Intensive', formatTag: 'Last-Mile Courier', assetTenure: 'Turnkey · Leasehold', iconKey: 'delivery' },
  warehouse: { isicCode: 'H-521', kbli2025Code: 'H-521', formatTag: 'Fulfillment Hub', iconKey: 'warehouse' },
  trucking_company: { isicCode: 'H-494', kbli2025Code: 'H-494', formatTag: 'Road Freight', iconKey: 'trucking' },
  shipping_company: { isicCode: 'H-5012', kbli2025Code: 'H-5012', formatTag: 'Container Fleet', iconKey: 'shipping' },
  airline: { isicCode: 'H-511', kbli2025Code: 'H-511', intensityTag: 'Regulated Oligopoly', formatTag: 'Aviation Carrier', assetTenure: 'Regulated · Concession', iconKey: 'airline' },
  global_logistics_network: { isicCode: 'H-52', kbli2025Code: 'H-52', valueTier: 'Tier 4', formatTag: 'Multi-Modal Grid', iconKey: 'global_logistics' },
  freight_forwarder: { isicCode: 'H-523', kbli2025Code: '52311', intensityTag: 'Coordination · Asset-Light', formatTag: 'Freight Forwarder', assetTenure: 'Asset-Light · Retainer', iconKey: 'global_logistics' },
  cruise_line: { isicCode: 'H-5011', kbli2025Code: 'H-5011', formatTag: 'Passenger Fleet', iconKey: 'cruise' },

  residential_property: { formatTag: 'Urban Residential', iconKey: 'residential' },
  apartment_complex: { formatTag: 'Multifamily Tower', iconKey: 'apartment' },
  commercial_building: { formatTag: 'Grade-A Office', iconKey: 'commercial' },
  shopping_mall: { formatTag: 'Retail Precinct', iconKey: 'mall' },
  industrial_estate: { formatTag: 'Industrial Park', iconKey: 'industrial_estate' },
  mega_infrastructure: { isicCode: 'F-42', kbli2025Code: 'F-42', formatTag: 'Civil Arcology', assetTenure: 'Regulated · Concession', iconKey: 'mega_infra' },
  construction_contractor: { isicCode: 'F-41', kbli2025Code: 'F-41', valueTier: 'Tier 2', intensityTag: 'Milestone-Risk', formatTag: 'EPC Contractor', assetTenure: 'Asset-Light · Retainer', iconKey: 'construction' },
  property_brokerage: { formatTag: 'Broker & Mgmt SPV', assetTenure: 'Asset-Light · Retainer', iconKey: 'property_broker' },

  power_plant: { formatTag: 'Thermal Baseload', iconKey: 'power_plant' },
  solar_energy: { formatTag: 'Solar Array', iconKey: 'solar' },
  wind_energy: { formatTag: 'Offshore Wind', iconKey: 'wind' },
  energy_distribution: { formatTag: 'Transmission Grid', iconKey: 'grid' },
  mining: { isicCode: 'B-07', kbli2025Code: 'B-07', formatTag: 'Critical Minerals', iconKey: 'mining' },
  advanced_energy_infra: { formatTag: 'Fusion & Storage', iconKey: 'fusion' },

  banking: { formatTag: 'Commercial Bank', iconKey: 'banking' },
  insurance: { isicCode: 'K-651', kbli2025Code: 'L-651', formatTag: 'Underwriter', iconKey: 'insurance' },
  investment_management: { isicCode: 'K-663', kbli2025Code: 'L-663', formatTag: 'Institutional Fund', iconKey: 'investment' },
  asset_management: { isicCode: 'K-643', kbli2025Code: 'L-643', formatTag: 'Treasury Custody', iconKey: 'asset_mgmt' },
  global_financial_corp: { isicCode: 'K-6619', kbli2025Code: '66196', intensityTag: 'Mandate Advisory', formatTag: 'Investment Bank', iconKey: 'global_finance' },
  insurance_agent: { isicCode: 'K-66221', kbli2025Code: 'L-66221', valueTier: 'Tier 2', intensityTag: 'Commission Distribution', formatTag: 'Tied Agent', assetTenure: 'Asset-Light · Retainer', iconKey: 'insurance' },
  insurance_broker: { isicCode: 'K-66222', kbli2025Code: 'L-66222', valueTier: 'Tier 2', intensityTag: 'Paid-Up Capital Wall', formatTag: 'Broker / PAJK', iconKey: 'investment' },
  pension_fund: { isicCode: 'K-653', kbli2025Code: 'L-653', formatTag: 'Pension Pool', iconKey: 'pension' },

  software_company: { isicCode: 'J-620', kbli2025Code: 'K-620', formatTag: 'Enterprise Suite', iconKey: 'software' },
  saas_platform: { isicCode: 'J-58200', kbli2025Code: 'K-58200', formatTag: 'Multi-Tenant SaaS', iconKey: 'saas' },
  cloud_computing: { isicCode: 'J-6311', kbli2025Code: 'K-6311', intensityTag: 'Bimodal Compute', formatTag: 'Hyperscale Cloud', assetTenure: 'Freehold · Capex', iconKey: 'cloud' },
  data_center: { isicCode: 'J-6311', kbli2025Code: 'K-6311', intensityTag: 'Bimodal Capex', formatTag: 'Compute Campus', assetTenure: 'Freehold · Capex', iconKey: 'datacenter' },
  artificial_intelligence: { isicCode: 'J-6201', kbli2025Code: 'K-6201', formatTag: 'AI Frontier', iconKey: 'ai' },
  quantum_computing: { isicCode: 'J-6209', kbli2025Code: 'K-6209', formatTag: 'Qubit Fabric', assetTenure: 'Freehold · Capex', iconKey: 'quantum' },
  custom_dev_studio: { isicCode: 'J-62019', kbli2025Code: 'K-62019', valueTier: 'Tier 2', intensityTag: 'Engineer-Hours', formatTag: 'Project Studio', assetTenure: 'Asset-Light · Retainer', iconKey: 'software' },
  vertical_marketplace: { isicCode: 'J-63122', kbli2025Code: 'K-63122', intensityTag: 'Two-Sided Liquidity', formatTag: 'Vertical Marketplace', iconKey: 'marketplace' },
  subscription_media: { isicCode: 'J-59', kbli2025Code: 'J-59', valueTier: 'Tier 3', formatTag: 'Content & Streaming', iconKey: 'streaming' },

  clinic: { formatTag: 'Outpatient Clinic', assetTenure: 'Turnkey · Leasehold', iconKey: 'clinic' },
  hospital: { formatTag: 'Tertiary Hospital', iconKey: 'hospital' },
  pharmaceutical_company: { isicCode: 'C-21', kbli2025Code: 'C-21', formatTag: 'Drug Pipeline', assetTenure: 'IP · Platform', iconKey: 'pharma' },
  medical_laboratory: { isicCode: 'Q-869', kbli2025Code: 'R-869', formatTag: 'Molecular Lab', iconKey: 'lab' },
  biotechnology: { isicCode: 'M-721', kbli2025Code: 'N-721', valueTier: 'Tier 4', formatTag: 'Biotech Therapy', assetTenure: 'IP · Platform', iconKey: 'biotech' },
  advanced_research_center: { isicCode: 'M-721', kbli2025Code: 'N-721', valueTier: 'Tier 4', formatTag: 'Bioscience Institute', assetTenure: 'Freehold · Capex', iconKey: 'research_center' },

  aerospace_manufacturing: { iconKey: 'aerospace_mfg' },
  satellite_company: { isicCode: 'J-613', kbli2025Code: 'K-613', valueTier: 'Tier 4', formatTag: 'Orbital Comms', iconKey: 'satellite' },
  space_launch_company: { isicCode: 'H-512', kbli2025Code: 'H-512', formatTag: 'Orbital Spaceport', iconKey: 'launch' },
  orbital_infrastructure: { isicCode: 'C-303', kbli2025Code: 'C-303', valueTier: 'Tier 4', formatTag: 'Orbital Foundry', iconKey: 'orbital' },
  space_logistics: { isicCode: 'H-512', kbli2025Code: 'H-512', valueTier: 'Tier 4', formatTag: 'Cislunar Tug', iconKey: 'space_logistics' },
  interplanetary_infrastructure: { isicCode: 'D-35', kbli2025Code: 'D-35', valueTier: 'Tier 4', formatTag: 'Solar Corridor', iconKey: 'interplanetary' },

  management_consulting: { isicCode: 'M-70209', kbli2025Code: 'N-70209', formatTag: 'Boutique Retainer', iconKey: 'consulting' },
  accounting_cas: { isicCode: 'M-69201', kbli2025Code: 'N-69201', formatTag: 'CAS Advisory', iconKey: 'accounting' },
  digital_agency: { isicCode: 'M-73100', kbli2025Code: 'N-73100', formatTag: 'Performance Retainer', iconKey: 'agency' },
  engineering_services: { isicCode: 'M-71', kbli2025Code: 'N-71', formatTag: 'Technical Design', iconKey: 'engineering' },
  scientific_rd_lab: { isicCode: 'M-72', kbli2025Code: 'N-72', valueTier: 'Tier 4', formatTag: 'Liability R&D', iconKey: 'science_rd' },

  personal_care_services: { isicCode: 'S-96', kbli2025Code: 'T-96', valueTier: 'Tier 1', intensityTag: 'Craftsmanship', formatTag: 'Micro Studio', iconKey: 'wellness' },
  travel_agency_ota: { isicCode: 'N-79', kbli2025Code: 'O-79', valueTier: 'Tier 2', formatTag: 'Booking / OTA', assetTenure: 'IP · Platform', iconKey: 'travel' },
  staffing_outsourcing: { isicCode: 'N-78200', kbli2025Code: 'O-78200', valueTier: 'Tier 1', intensityTag: 'Payroll DSO Risk', formatTag: 'Labor Supply', assetTenure: 'Asset-Light · Retainer', iconKey: 'staffing' },
  bpo_call_center: { isicCode: 'N-82200', kbli2025Code: 'O-82200', formatTag: 'Contact Operations', iconKey: 'bpo' },
  executive_search: { isicCode: 'N-78101', kbli2025Code: 'O-78101', valueTier: 'Tier 3', formatTag: 'C-Suite Search', assetTenure: 'Asset-Light · Retainer', iconKey: 'exec_search' },

  clean_water_utility: { isicCode: 'E-36', kbli2025Code: 'E-36', formatTag: 'Potable Network', iconKey: 'water' },
  wastewater_ipal: { isicCode: 'E-37', kbli2025Code: 'E-37', formatTag: 'Effluent IPAL', iconKey: 'wastewater' },
  waste_recycling: { isicCode: 'E-38', kbli2025Code: 'E-38', valueTier: 'Tier 3', formatTag: 'Resource Recovery', iconKey: 'recycling' },
  land_remediation: { isicCode: 'E-39', kbli2025Code: 'E-39', valueTier: 'Tier 4', formatTag: 'Biosphere Rehab', iconKey: 'remediation' },

  creator_studio: { isicCode: 'R-90', kbli2025Code: 'S-90', valueTier: 'Tier 1', intensityTag: 'Power-Law Skew', formatTag: 'Creator IP', assetTenure: 'IP · Platform', iconKey: 'creator' },
  live_events_mice: { isicCode: 'R-90', kbli2025Code: 'S-90', valueTier: 'Tier 3', intensityTag: 'Live Authenticity', formatTag: 'Live Venue / MICE', assetTenure: 'Turnkey · Leasehold', iconKey: 'events' },
  vocational_academy: { isicCode: 'P-85', kbli2025Code: 'Q-85', formatTag: 'Cohort Training', assetTenure: 'Asset-Light · Retainer', iconKey: 'academy' },
  university_research: { isicCode: 'P-854', kbli2025Code: 'Q-854', valueTier: 'Tier 3', formatTag: 'Endowed Campus', assetTenure: 'Freehold · Capex', iconKey: 'university' },
};

export function getBusinessMetadata(businessId: string): BusinessMetadata {
  const def = BUSINESS_MAP[businessId];
  const base = SECTOR_DEFAULTS[def?.sectorId ?? 'food'];
  const override = BUSINESS_META_OVERRIDES[businessId];
  return override ? { ...base, ...override } : base;
}

export interface RoleAuditRow {
  roleId: string;
  label: string;
  education: EducationWorkforceLevel;
  required: number;
  assigned: number;
  availablePool: BigNum;
  wageWeight: number;
  estimatedPayrollPerSec: BigNum;
}

export interface UpgradeStagePreview {
  level: number;
  revenueMult: number;
  upgradeCost: BigNum | null;
  estRevenuePerSec: BigNum;
  estOpSurplusPerSec: BigNum;
}

export interface DownstreamDependentRef {
  businessId: string;
  name: string;
  requirementSummary: string;
}

export interface BusinessDecisionMetrics {
  businessId: string;
  meta: BusinessMetadata;
  owned: number;
  level: number;
  branches: number;
  effectiveLevel: number;
  effectiveBranches: number;
  unitDisplayLabel: string;
  baseUnitCost: BigNum;
  buyQty: number;
  buyCost: BigNum;
  nextLevelCost: BigNum;
  nextLevelMarginalNetPerSec: BigNum;
  nextLevelPaybackSeconds: number | null;
  nextBranchCost: BigNum;
  nextBranchCapacityGain: number;
  nextBranchMarginalNetPerSec: BigNum;
  nextBranchPaybackSeconds: number | null;
  revenuePerSec: BigNum;
  directExpensesPerSec: BigNum;
  operatingSurplusPerSec: BigNum;
  estimatedPayrollPerSec: BigNum;
  estimatedAssurancePerSec: BigNum;
  estimatedCorpOverheadPerSec: BigNum;
  estimatedTotalOverheadPerSec: BigNum;
  estimatedNetProfitPerSec: BigNum;
  grossOperatingMarginPct: number;
  netMarginPct: number;
  grossPaybackSeconds: number | null;
  netPaybackSeconds: number | null;
  isCashMet: boolean;
  cashShortfall: BigNum;
  isStaffMet: boolean;
  requiredStaffCount: number;
  assignedStaffCount: number;
  availableStaffPoolTotal: BigNum;
  staffingTierLabel: string;
  staffingPayrollPct: number;
  jurisdictionCode: string;
  jurisdictionName: string;
  entityName: string;
  functionalCurrency: string;
  citRateLabel: string;
  indirectTaxLabel: string;
  licenseStatus: LicenseStatus;
  licenseStatusLabel: string;
  valuationBasisLabel: string;
  valuationMethodLabel: string;
  valuationConfidence: ValuationConfidence;
  valuationConfidenceLabel: string;
  valuationNotes: string[];
  timeCycleNote: string;
  scarcityTrendLabel: string;
  aiCompressionRisk: 'low' | 'moderate' | 'high';
  roleBreakdown: RoleAuditRow[];
  upgradeCurve: UpgradeStagePreview[];
  downstreamDependents: DownstreamDependentRef[];
  flowKind: ProductFlowKind;
  flowKindLabel: string;
  revenueMetricLabel: string;
  hasVolumeExclusion: boolean;
}

export interface PlayerClassificationDisplay {
  flowKind: ProductFlowKind;
  flowKindLabel: string;
  revenueMetricLabel: string;
  hasVolumeExclusion: boolean;
}

const FLOW_KIND_LABELS: Record<ProductFlowKind, string> = {
  physical_inventory: 'Physical Inventory',
  service_contract: 'Service Contract',
  usage_stream: 'Usage Stream',
};

export function getPlayerBusinessClassification(businessId: string): PlayerClassificationDisplay {
  const flowKind = classifyBusinessFlowKind(businessId);
  const flowKindLabel = FLOW_KIND_LABELS[flowKind];
  const econProfile = evaluateArchetypeUnitEconomics({ businessId });

  let revenueMetricLabel = 'Operating Sales';
  let hasVolumeExclusion = false;

  if (businessId === 'freight_forwarder') {
    revenueMetricLabel = 'Forwarding Fee (Pass-Through Excl.)';
    hasVolumeExclusion = true;
  } else if (businessId === 'global_financial_corp') {
    revenueMetricLabel = 'Mandate & Advisory Fees';
    hasVolumeExclusion = true;
  } else if (econProfile.revenueBasis === 'GMV_TAKE_RATE') {
    revenueMetricLabel = 'Take-Rate Fee (GMV Excl.)';
    hasVolumeExclusion = true;
  } else if (econProfile.revenueBasis === 'AUM_FEE') {
    revenueMetricLabel = 'AUM Fee (Principal Excl.)';
    hasVolumeExclusion = true;
  } else if (econProfile.revenueBasis === 'NET_INTEREST_MARGIN') {
    revenueMetricLabel = 'Net Interest Spread (Deposits Excl.)';
    hasVolumeExclusion = true;
  } else if (econProfile.revenueBasis === 'INSURANCE_PREMIUMS') {
    revenueMetricLabel = 'Earned Premiums (Float Excl.)';
    hasVolumeExclusion = true;
  } else if (econProfile.revenueBasis === 'CONTRACT_MILESTONES') {
    revenueMetricLabel = 'Pipeline Milestones';
  } else if (econProfile.revenueBasis === 'RENTAL_NOI') {
    revenueMetricLabel = 'Property NOI';
  } else if (econProfile.revenueBasis === 'SUBSCRIPTION_ARR') {
    revenueMetricLabel = 'Recurring ARR';
  } else if (econProfile.revenueBasis === 'BILLABLE_HOURS') {
    revenueMetricLabel = 'Advisory Retainers';
  } else if (econProfile.revenueBasis === 'PROJECT_BACKLOG') {
    revenueMetricLabel = 'Project Milestones';
  } else if (econProfile.revenueBasis === 'ENERGY_MWH') {
    revenueMetricLabel = 'Delivered MWh';
  } else if (econProfile.revenueBasis === 'UNITS_SOLD') {
    revenueMetricLabel = 'Unit Output Sales';
  } else {
    revenueMetricLabel = 'Service Volume';
  }

  return {
    flowKind,
    flowKindLabel,
    revenueMetricLabel,
    hasVolumeExclusion,
  };
}

export function getPlayerSectorOverviewText(sectorId: SectorId): string {
  const sec = SECTOR_MAP[sectorId];
  if (!sec) return '';
  return sec.description
    .replace(/ISIC\s+[A-Z0-9,\s&]+(?:\(KBLI\s+2025\s+[A-Z0-9/-]+\)\s*)?/gi, '')
    .replace(/Asset-light\s+personal/i, 'Asset-light personal')
    .replace(/^\s*[:,-]\s*/, '')
    .trim();
}

const LICENSE_LABELS: Record<LicenseStatus, string> = {
  not_assessed: 'License Req',
  not_required: 'No Permit Req',
  application: 'Permit Pending',
  pending_audit: 'Audit Pending',
  active: 'Licensed',
  suspended: 'License Suspended',
  expired: 'License Expired',
};

const CONFIDENCE_LABELS: Record<ValuationConfidence, string> = {
  USER_PROVIDED_UNVERIFIED: 'Global Benchmark · Unverified',
  SIMULATED_BASELINE: 'Simulated Baseline',
  OBSERVED: 'Observed Quote',
  CONTRACTUAL: 'Contractual',
  APPRAISED: 'Appraised',
  UNASSESSED: 'Unassessed',
};

export function formatPaybackDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds < 60) return `~${Math.max(1, Math.round(seconds))}s`;
  if (seconds < 3600) return `~${(seconds / 60).toFixed(1)}m`;
  if (seconds < 172800) return `~${(seconds / 3600).toFixed(1)}h`;
  const days = seconds / 86400;
  if (days <= 999) return `~${days.toFixed(1)}d`;
  return '>999d';
}

export function getDownstreamDependents(businessId: string): DownstreamDependentRef[] {
  const results: DownstreamDependentRef[] = [];
  for (const b of BUSINESSES) {
    const refs = b.unlockRequirements.filter(
      (r) => (r.type === 'business_owned' || r.type === 'business_level') && r.targetId === businessId
    );
    if (refs.length === 0) continue;
    const summary = refs
      .map((r) => (r.type === 'business_owned' ? `${Number(r.value)} units` : `Lv ${Number(r.value)}`))
      .join(' · ');
    results.push({ businessId: b.id, name: b.name, requirementSummary: summary });
  }
  return results;
}

export function getLicenseStatusForEntity(state: GameState, entityId: string): LicenseStatus {
  const sites = state.corporateRegistry?.sites ?? [];
  const site = sites.find((s) => s.entityId === entityId) ?? sites[0];
  return site?.licenseStatus ?? 'not_assessed';
}

export function deriveBusinessDecisionMetrics(
  state: GameState,
  economy: EconomicSummary,
  businessId: string,
  buyQty = 1
): BusinessDecisionMetrics | null {
  const def = BUSINESS_MAP[businessId];
  const bm: BusinessMetrics | undefined = economy.businesses[businessId];
  if (!def || !bm) return null;

  const meta = getBusinessMetadata(businessId);
  const owned = bm.state.owned;
  const level = bm.state.level;
  const branches = bm.state.branches;
  const effectiveLevel = owned > 0 ? Math.max(1, level) : 0;
  const effectiveBranches = owned > 0 ? Math.max(1, branches) : 0;
  const unitDisplayLabel =
    owned > 0
      ? `${owned} ${owned === 1 ? 'unit' : 'units'} · Lv ${effectiveLevel} · ${effectiveBranches} ${effectiveBranches === 1 ? 'branch' : 'branches'}`
      : '0 units · Lv 0';

  const safeBuyQty = Math.max(1, Math.floor(buyQty));
  const baseUnitCost = getBusinessUnitCost(businessId, owned, 1);
  const buyCost = getBusinessUnitCost(businessId, owned, safeBuyQty);

  const env = computeBusinessEnvironment(state.worldTime);
  const staffCfg = STAFFING_LEVELS[state.management.staffingLevel] ?? STAFFING_LEVELS.optimal;
  const mktCfg = MARKETING_TIERS[state.management.marketingTier] ?? MARKETING_TIERS.minimal;
  const orgEffects = calculateOrganizationEffects(state.organization);

  const assuranceRate = env.sectorAssuranceCostRates[def.sectorId] ?? 0.005;
  const revenuePerSec = owned > 0 ? bm.revenuePerSec : def.baseRevenue;
  const rawAssurancePerSec = mulScalar(revenuePerSec, assuranceRate);
  const directExpensesPerSec =
    owned > 0 ? subFloorZero(bm.expensesPerSec, rawAssurancePerSec) : def.baseExpenses;
  const operatingSurplusPerSec = sub(revenuePerSec, directExpensesPerSec);

  const estimatedPayrollPerSec = mulScalar(revenuePerSec, staffCfg.payrollRate);
  const estimatedAssurancePerSec = rawAssurancePerSec;
  const estimatedCorpOverheadPerSec = mulScalar(
    revenuePerSec,
    orgEffects.payrollRatio + mktCfg.budgetRate
  );
  const estimatedTotalOverheadPerSec = add(
    estimatedPayrollPerSec,
    add(estimatedAssurancePerSec, estimatedCorpOverheadPerSec)
  );
  const estimatedNetProfitPerSec = sub(operatingSurplusPerSec, estimatedTotalOverheadPerSec);

  const revNum = toNumberClamped(revenuePerSec);
  const opNum = toNumberClamped(operatingSurplusPerSec);
  const netNum = toNumberClamped(estimatedNetProfitPerSec);
  const grossOperatingMarginPct = revNum > 0 ? (opNum / revNum) * 100 : 0;
  const netMarginPct = revNum > 0 ? (netNum / revNum) * 100 : 0;

  // Payback evaluates single-unit capital outlay vs single-unit return rate
  const singleUnitOutlayNum = toNumberClamped(baseUnitCost);
  const singleUnitOpSurplusNum =
    owned > 0 ? opNum / Math.max(1, owned) : opNum;
  const singleUnitNetProfitNum =
    owned > 0 ? netNum / Math.max(1, owned) : netNum;

  const grossPaybackSeconds =
    singleUnitOutlayNum > 0 && singleUnitOpSurplusNum > 0
      ? singleUnitOutlayNum / singleUnitOpSurplusNum
      : null;
  const netPaybackSeconds =
    singleUnitOutlayNum > 0 && singleUnitNetProfitNum > 0
      ? singleUnitOutlayNum / singleUnitNetProfitNum
      : null;

  const nextLevelCost = bm.nextLevelCost;
  const nextBranchCost = bm.nextBranchCost;
  const nextBranchCapacityGain = Math.max(
    def.baseCapacity,
    Math.round(bm.capacityLimit / Math.max(1, effectiveBranches))
  );

  let nextLevelMarginalNetPerSec = ZERO;
  let nextLevelPaybackSeconds: number | null = null;
  let nextBranchMarginalNetPerSec = ZERO;
  let nextBranchPaybackSeconds: number | null = null;

  if (owned > 0) {
    const curLevelMult = 1 + (effectiveLevel - 1) * 0.35;
    const levelDeltaFraction = 0.35 / curLevelMult;
    nextLevelMarginalNetPerSec = mulScalar(estimatedNetProfitPerSec, levelDeltaFraction);
    if (gt(nextLevelMarginalNetPerSec, ZERO) && gt(nextLevelCost, ZERO)) {
      nextLevelPaybackSeconds = toNumberClamped(div(nextLevelCost, nextLevelMarginalNetPerSec));
    }

    const curCap = Math.max(1, bm.capacityLimit);
    const newCap = curCap + nextBranchCapacityGain;
    const curEffective = owned <= curCap ? owned : curCap + (owned - curCap) * 0.4;
    const newEffective = owned <= newCap ? owned : newCap + (owned - newCap) * 0.4;
    const curBranchMult = 1 + (effectiveBranches - 1) * 0.22;
    const branchStepRatio = (1 + effectiveBranches * 0.22) / curBranchMult;
    const revStepRatio = branchStepRatio * (curEffective > 0 ? newEffective / curEffective : 1);
    const newBranchRev = mulScalar(revenuePerSec, revStepRatio);
    const newBranchDirectExp = mulScalar(directExpensesPerSec, branchStepRatio);
    const newBranchOverhead = mulScalar(estimatedTotalOverheadPerSec, revStepRatio);
    const newBranchNet = sub(sub(newBranchRev, newBranchDirectExp), newBranchOverhead);
    nextBranchMarginalNetPerSec = sub(newBranchNet, estimatedNetProfitPerSec);
    if (gt(nextBranchMarginalNetPerSec, ZERO) && gt(nextBranchCost, ZERO)) {
      nextBranchPaybackSeconds = toNumberClamped(div(nextBranchCost, nextBranchMarginalNetPerSec));
    }
  }

  const purchaseTargetState = {
    owned: owned + safeBuyQty,
    level: Math.max(1, level),
    branches: Math.max(1, branches),
  };
  const purchaseWorkforce = evaluateWorkforceHiring(
    state,
    businessId,
    purchaseTargetState,
    economy.workforce.availableByEducation
  );
  const singleUnitTargetState = {
    owned: owned + 1,
    level: Math.max(1, level),
    branches: Math.max(1, branches),
  };
  const workforceMetrics = getBusinessWorkforceMetrics(
    state,
    businessId,
    owned > 0 ? bm.state : singleUnitTargetState
  );

  const isCashMet = gte(state.cash, buyCost);
  const cashShortfall = subFloorZero(buyCost, state.cash);
  const isStaffMet = purchaseWorkforce.met;
  const requiredStaffCount = Math.round(toNumberClamped(workforceMetrics.requiredEmployees));
  const assignedStaffCount = Math.round(toNumberClamped(workforceMetrics.assignedEmployees));

  const parentEntity =
    state.corporateRegistry?.entities?.find((e) => e.id === 'player-parent-entity') ??
    state.corporateRegistry?.entities?.[0];
  const jurisdictionCode = parentEntity?.taxResidencyJurisdiction ?? 'ID';
  const rule = getLatestJurisdictionRule(jurisdictionCode);
  const topCitRate =
    rule.corporateTaxBands[0]?.rate !== undefined
      ? `${(rule.corporateTaxBands[0].rate * 100).toFixed(rule.corporateTaxBands[0].rate * 100 % 1 === 0 ? 0 : 1)}%`
      : 'Var';
  const effVat =
    rule.indirectTax.statutoryRate !== null && rule.indirectTax.baseMultiplier !== null
      ? `${rule.indirectTax.systemType} ${(rule.indirectTax.statutoryRate * rule.indirectTax.baseMultiplier * 100).toFixed(0)}%`
      : rule.indirectTax.systemType === 'US_SALES_TAX'
        ? 'State Sales Tax'
        : `${rule.indirectTax.systemType} Multi-rate`;
  const licenseStatus = getLicenseStatusForEntity(state, parentEntity?.id ?? '');

  const valProfile = getBusinessValuationProfile(businessId);
  const empirical = getEmpiricalSectorCalibration(def.sectorId);

  const totalWageWeight = workforceMetrics.needs.reduce(
    (sum, n) => sum + Math.max(0, toNumberClamped(n.required)) * Math.max(0.1, n.wageWeight),
    0
  );
  const roleBreakdown: RoleAuditRow[] = workforceMetrics.needs.map((need) => {
    const reqNum = Math.round(toNumberClamped(need.required));
    const asgnNum = Math.round(toNumberClamped(need.assigned));
    const roleWeightShare =
      totalWageWeight > 0 ? (reqNum * Math.max(0.1, need.wageWeight)) / totalWageWeight : 0;
    return {
      roleId: need.roleId,
      label: need.label,
      education: need.education,
      required: reqNum,
      assigned: asgnNum,
      availablePool: economy.workforce.availableByEducation[need.education] ?? ZERO,
      wageWeight: need.wageWeight,
      estimatedPayrollPerSec: mulScalar(estimatedPayrollPerSec, roleWeightShare),
    };
  });

  const fleetUnits = Math.max(1, owned);
  const baseUnitRev = mulScalar(def.baseRevenue, fleetUnits);
  const baseUnitExp = mulScalar(def.baseExpenses, fleetUnits);
  const baseUnitSurplus = sub(baseUnitRev, baseUnitExp);
  const startCurveLevel = effectiveLevel >= 3 ? effectiveLevel : 1;
  const upgradeCurve: UpgradeStagePreview[] = [0, 1, 2].map((offset) => {
    const lvl = startCurveLevel + offset;
    const mult = 1 + (lvl - 1) * 0.35;
    return {
      level: lvl,
      revenueMult: mult,
      upgradeCost: lvl === 1 ? null : getBusinessLevelCost(businessId, lvl - 1),
      estRevenuePerSec: mulScalar(baseUnitRev, mult),
      estOpSurplusPerSec: mulScalar(baseUnitSurplus, mult),
    };
  });

  const classification = getPlayerBusinessClassification(businessId);

  return {
    businessId,
    meta,
    owned,
    level,
    branches,
    effectiveLevel,
    effectiveBranches,
    unitDisplayLabel,
    baseUnitCost,
    buyQty: safeBuyQty,
    buyCost,
    nextLevelCost,
    nextLevelMarginalNetPerSec,
    nextLevelPaybackSeconds,
    nextBranchCost,
    nextBranchCapacityGain,
    nextBranchMarginalNetPerSec,
    nextBranchPaybackSeconds,
    revenuePerSec,
    directExpensesPerSec,
    operatingSurplusPerSec,
    estimatedPayrollPerSec,
    estimatedAssurancePerSec,
    estimatedCorpOverheadPerSec,
    estimatedTotalOverheadPerSec,
    estimatedNetProfitPerSec,
    grossOperatingMarginPct,
    netMarginPct,
    grossPaybackSeconds,
    netPaybackSeconds,
    isCashMet,
    cashShortfall,
    isStaffMet,
    requiredStaffCount,
    assignedStaffCount,
    availableStaffPoolTotal: economy.workforce.availableWorkers,
    staffingTierLabel: staffCfg.label,
    staffingPayrollPct: staffCfg.payrollRate * 100,
    jurisdictionCode,
    jurisdictionName: rule.jurisdictionName,
    entityName: parentEntity?.legalName ?? 'Player Holdings',
    functionalCurrency: parentEntity?.functionalCurrency ?? 'USD',
    citRateLabel: `CIT ${topCitRate}`,
    indirectTaxLabel: effVat,
    licenseStatus,
    licenseStatusLabel: LICENSE_LABELS[licenseStatus],
    valuationBasisLabel: valProfile
      ? `${valProfile.currency} ${valProfile.regionId === 'GLOBAL' ? 'Global Ref' : valProfile.regionId}`
      : 'USD Global Ref',
    valuationMethodLabel: valProfile ? valProfile.primaryMethod.replace(/_/g, ' ') : 'UNIT BENCHMARK',
    valuationConfidence: valProfile?.confidence ?? 'USER_PROVIDED_UNVERIFIED',
    valuationConfidenceLabel: CONFIDENCE_LABELS[valProfile?.confidence ?? 'USER_PROVIDED_UNVERIFIED'],
    valuationNotes: valProfile?.notes ?? [],
    timeCycleNote: '1s tick = 1s sim clock',
    scarcityTrendLabel: empirical.scarcityHorizonLabel,
    aiCompressionRisk: empirical.aiMarginCompressionRisk,
    roleBreakdown,
    upgradeCurve,
    downstreamDependents: getDownstreamDependents(businessId),
    flowKind: classification.flowKind,
    flowKindLabel: classification.flowKindLabel,
    revenueMetricLabel: classification.revenueMetricLabel,
    hasVolumeExclusion: classification.hasVolumeExclusion,
  };
}

export function getSectorCodeLabel(sectorId: SectorId): string {
  const sec = SECTOR_MAP[sectorId];
  const cal = getEmpiricalSectorCalibration(sectorId);
  return `${cal.isicCodes.join('/')} · ${sec?.shortName ?? sectorId}`;
}

export function isBusinessTargetRequirement(reqType: string): boolean {
  return reqType === 'business_owned' || reqType === 'business_level';
}

/**
 * Returns the largest purchase quantity that is both affordable and staffable.
 * Workforce feasibility is monotonic with unit count, so a bounded binary search
 * avoids repeatedly evaluating all quantities on large cash balances.
 */
export function getMaxPurchasableBusinessQuantity(
  state: GameState,
  economy: EconomicSummary,
  businessId: string,
  cap = 100
): number {
  const def = BUSINESS_MAP[businessId];
  const bm = economy.businesses[businessId];
  const safeCap = Math.max(0, Math.min(100, Math.floor(Number.isFinite(cap) ? cap : 0)));
  if (!def || !bm?.unlocked || safeCap === 0) return 0;

  const cashLimit = maxAffordableGeometric(
    state.cash,
    getBusinessUnitBasePrice(businessId),
    def.costGrowth,
    bm.state.owned,
    safeCap
  );
  if (cashLimit <= 0) return 0;

  let low = 0;
  let high = cashLimit;
  while (low < high) {
    const candidate = Math.ceil((low + high) / 2);
    const hiring = evaluateWorkforceHiring(
      state,
      businessId,
      {
        owned: bm.state.owned + candidate,
        level: Math.max(1, bm.state.level),
        branches: Math.max(1, bm.state.branches),
      },
      economy.workforce.availableByEducation
    );
    if (hiring.met) low = candidate;
    else high = candidate - 1;
  }
  return low;
}

export function canAffordSingleUnit(
  state: GameState,
  economy: EconomicSummary,
  businessId: string
): boolean {
  const bm = economy.businesses[businessId];
  if (!bm || !bm.unlocked) return false;
  const wf = evaluateWorkforceHiring(
    state,
    businessId,
    {
      owned: bm.state.owned + 1,
      level: Math.max(1, bm.state.level),
      branches: Math.max(1, bm.state.branches),
    },
    economy.workforce.availableByEducation
  );
  return wf.met && gte(state.cash, bm.nextUnitCost) && gt(bm.nextUnitCost, ZERO);
}

export interface CorporateReportingSummary {
  recognizedOperatingRevenuePerSec: BigNum;
  standardOperatingRevenuePerSec: BigNum;
  feeAndSpreadRevenuePerSec: BigNum;
  activeVolumeExclusionBusinesses: string[];
  hasIntercompanyEliminationScope: boolean;
  consolidatedSectorCount: number;
  legalSubsidiaryCount: number;
}

export function deriveCorporateReportingSummary(
  state: GameState,
  economy: EconomicSummary
): CorporateReportingSummary {
  let standardOperatingRevenuePerSec = economy.essentialServices?.serviceRevenuePerSec ?? ZERO;
  let feeAndSpreadRevenuePerSec = economy.finance?.investmentIncomePerSec ?? ZERO;
  const activeVolumeExclusionBusinesses: string[] = [];

  for (const def of BUSINESSES) {
    const bm = economy.businesses[def.id];
    if (!bm || bm.state.owned <= 0) continue;
    const cls = getPlayerBusinessClassification(def.id);
    if (cls.hasVolumeExclusion) {
      feeAndSpreadRevenuePerSec = add(feeAndSpreadRevenuePerSec, bm.revenuePerSec);
      activeVolumeExclusionBusinesses.push(`${def.name} (${cls.revenueMetricLabel})`);
    } else {
      standardOperatingRevenuePerSec = add(standardOperatingRevenuePerSec, bm.revenuePerSec);
    }
  }

  for (const sc of Object.values(economy.supplyChains ?? {})) {
    if (gt(sc.revenuePerSec, ZERO)) {
      standardOperatingRevenuePerSec = add(standardOperatingRevenuePerSec, sc.revenuePerSec);
    }
  }

  const consolidatedSectorCount = state.management.mergedSectors.length;
  const legalSubsidiaryCount = (state.corporateRegistry?.entities ?? []).filter(
    (e) => e.id !== 'player-parent-entity'
  ).length;

  return {
    recognizedOperatingRevenuePerSec: economy.revenuePerSec,
    standardOperatingRevenuePerSec,
    feeAndSpreadRevenuePerSec,
    activeVolumeExclusionBusinesses,
    hasIntercompanyEliminationScope:
      consolidatedSectorCount > 0 || legalSubsidiaryCount > 0 || economy.totalBusinessesOwned > 1,
    consolidatedSectorCount,
    legalSubsidiaryCount,
  };
}
