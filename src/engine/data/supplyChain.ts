import { fromNumber } from '../bigNum';
import type {
  MarketingTier,
  ProcurementTier,
  Requirement,
  StaffingLevel,
  SupplyChainDef,
  SupplyChainId,
} from '../types';

/**
 * 8 Real Operational Supply Chains modeled within the 15-sector economy:
 * Producer -> Storage/Buffer -> Logistics/Delivery -> Retail/Client -> Customer Demand
 */
export const SUPPLY_CHAINS: ReadonlyArray<SupplyChainDef> = [
  {
    id: 'food_staples',
    productId: 'packaged_food',
    productName: 'Packaged Food & Staples',
    unitLabel: 'crates',
    chainName: 'Food Supply Chain',
    description:
      'Food Manufacturing & Food Factories produce crates stored in Warehouses, moved by Logistics fleets to Convenience Stores and Supermarkets.',
    producerBusinessIds: ['agri_plantation', 'food_manufacturing', 'food_factory', 'bakery'],
    storageBusinessIds: ['warehouse', 'industrial_estate'],
    logisticsBusinessIds: ['delivery_company', 'trucking_company', 'shipping_company', 'freight_forwarder', 'global_logistics_network'],
    retailBusinessIds: ['convenience_store', 'supermarket', 'restaurant', 'cloud_kitchen', 'fast_food_chain', 'hotel_restaurant'],
    baseWarehouseCapacity: 500,
    baseRetailCapacity: 250,
    baseDistributionRate: 12,
    baseDemandRate: 8,
    priceElasticity: 0.60,
    unitProductionCost: fromNumber(8),
    unitLogisticsCost: fromNumber(2.5),
    unitSellingPrice: fromNumber(24),
    procurementBatchUnits: 120,
  },
  {
    id: 'hardware_retail',
    productId: 'consumer_electronics',
    productName: 'Electronics & Commerce Goods',
    unitLabel: 'units',
    chainName: 'Industrial Commerce Chain',
    description:
      'Textile, Electronics, and Automotive Factories feed Warehouses and Distribution fleets supplying Department Stores, E-Commerce, and Global Marketplaces.',
    producerBusinessIds: ['textile_factory', 'electronics_factory', 'automotive_manufacturing', 'heavy_industry', 'shipyard_maritime', 'industrial_automation'],
    storageBusinessIds: ['warehouse', 'industrial_estate', 'construction_contractor'],
    logisticsBusinessIds: ['trucking_company', 'shipping_company', 'freight_forwarder', 'airline', 'global_logistics_network'],
    retailBusinessIds: ['department_store', 'auto_dealership', 'franchise_network', 'ecommerce', 'global_marketplace', 'vertical_marketplace'],
    baseWarehouseCapacity: 400,
    baseRetailCapacity: 200,
    baseDistributionRate: 6,
    baseDemandRate: 4,
    priceElasticity: 1.10,
    unitProductionCost: fromNumber(65),
    unitLogisticsCost: fromNumber(15),
    unitSellingPrice: fromNumber(185),
    procurementBatchUnits: 100,
  },
  {
    id: 'energy_compute',
    productId: 'grid_power_mwh',
    productName: 'Grid Energy & Compute Power',
    unitLabel: 'MWh',
    chainName: 'Energy-to-Compute Grid',
    description:
      'Power Plants, Solar, Wind, and Mining feed Energy Distribution networks powering Software, Cloud, Data Centers, AI, and Quantum Computing.',
    producerBusinessIds: ['power_plant', 'solar_energy', 'wind_energy', 'mining', 'advanced_energy_infra'],
    storageBusinessIds: ['energy_distribution', 'commercial_building'],
    logisticsBusinessIds: ['energy_distribution', 'mega_infrastructure'],
    retailBusinessIds: ['software_company', 'saas_platform', 'cloud_computing', 'data_center', 'artificial_intelligence', 'quantum_computing'],
    baseWarehouseCapacity: 600,
    baseRetailCapacity: 300,
    baseDistributionRate: 10,
    baseDemandRate: 5,
    priceElasticity: 0.40,
    unitProductionCost: fromNumber(120),
    unitLogisticsCost: fromNumber(22),
    unitSellingPrice: fromNumber(390),
    procurementBatchUnits: 100,
  },
  {
    id: 'healthcare_pharma',
    productId: 'medical_supplies',
    productName: 'Pharmaceuticals & Biotech Supply',
    unitLabel: 'batches',
    chainName: 'Healthcare Supply Network',
    description:
      'Medical Labs, Pharmaceutical Plants, and Biotech Centers distribute cold-chain therapeutics to Clinics and Hospitals worldwide.',
    producerBusinessIds: ['pharma_plant', 'pharmaceutical_company', 'medical_laboratory', 'biotechnology', 'advanced_research_center'],
    storageBusinessIds: ['warehouse', 'asset_management'],
    logisticsBusinessIds: ['airline', 'freight_forwarder', 'global_logistics_network'],
    retailBusinessIds: ['clinic', 'hospital'],
    baseWarehouseCapacity: 300,
    baseRetailCapacity: 150,
    baseDistributionRate: 5,
    baseDemandRate: 3,
    priceElasticity: 0.50,
    unitProductionCost: fromNumber(450),
    unitLogisticsCost: fromNumber(75),
    unitSellingPrice: fromNumber(1350),
    procurementBatchUnits: 80,
  },
  {
    id: 'orbital_aerospace',
    productId: 'orbital_modules',
    productName: 'Orbital Cargo & Modules',
    unitLabel: 'modules',
    chainName: 'Interplanetary Supply Chain',
    description:
      'Aerospace Manufacturing and Space Launch systems supply Satellite networks, Orbital Infrastructure, and Interplanetary Colonies via Space Logistics.',
    producerBusinessIds: ['aerospace_manufacturing', 'space_launch_company'],
    storageBusinessIds: ['orbital_infrastructure', 'mega_infrastructure'],
    logisticsBusinessIds: ['space_logistics', 'global_logistics_network'],
    retailBusinessIds: ['satellite_company', 'orbital_infrastructure', 'interplanetary_infrastructure'],
    baseWarehouseCapacity: 250,
    baseRetailCapacity: 120,
    baseDistributionRate: 4,
    baseDemandRate: 2,
    priceElasticity: 0.80,
    unitProductionCost: fromNumber(2800),
    unitLogisticsCost: fromNumber(550),
    unitSellingPrice: fromNumber(8900),
    procurementBatchUnits: 50,
  },
  {
    id: 'advisory_talent',
    productId: 'advisory_retainers',
    productName: 'Advisory Retainers & Talent',
    unitLabel: 'engagements',
    chainName: 'Trifecta Services & Talent Pipeline',
    description:
      'Staffing, Executive Search, and BPO pipelines supply skilled teams to Advisory, Accounting/CAS, Consulting, and Engineering firms serving corporate clients.',
    producerBusinessIds: ['staffing_outsourcing', 'executive_search', 'bpo_call_center', 'vocational_academy'],
    storageBusinessIds: ['property_brokerage', 'commercial_building'],
    logisticsBusinessIds: ['travel_agency_ota', 'digital_agency', 'custom_dev_studio'],
    retailBusinessIds: ['management_consulting', 'accounting_cas', 'engineering_services', 'scientific_rd_lab', 'insurance_agent', 'insurance_broker', 'personal_care_services'],
    baseWarehouseCapacity: 320,
    baseRetailCapacity: 180,
    baseDistributionRate: 9,
    baseDemandRate: 5,
    priceElasticity: 0.90,
    unitProductionCost: fromNumber(42),
    unitLogisticsCost: fromNumber(9),
    unitSellingPrice: fromNumber(145),
    procurementBatchUnits: 90,
  },
  {
    id: 'circular_water_waste',
    productId: 'reclaimed_water_tons',
    productName: 'Purified Water & Circular Atoms',
    unitLabel: 'tons',
    chainName: 'Circular Water & Remediation Grid',
    description:
      'Water Utilities, IPAL Wastewater plants, Recycling Hubs, and Land Remediation recover critical inputs for industry, cities, and agriculture.',
    producerBusinessIds: ['clean_water_utility', 'wastewater_ipal', 'waste_recycling', 'land_remediation'],
    storageBusinessIds: ['industrial_estate', 'energy_distribution', 'mega_infrastructure'],
    logisticsBusinessIds: ['trucking_company', 'freight_forwarder', 'construction_contractor'],
    retailBusinessIds: ['agri_plantation', 'food_manufacturing', 'pharma_plant', 'hospital', 'apartment_complex', 'shopping_mall'],
    baseWarehouseCapacity: 550,
    baseRetailCapacity: 280,
    baseDistributionRate: 11,
    baseDemandRate: 6,
    priceElasticity: 0.45,
    unitProductionCost: fromNumber(95),
    unitLogisticsCost: fromNumber(18),
    unitSellingPrice: fromNumber(320),
    procurementBatchUnits: 100,
  },
  {
    id: 'knowledge_media',
    productId: 'media_licenses',
    productName: 'IP, Courses & Live Experiences',
    unitLabel: 'passes',
    chainName: 'Knowledge & Creator Economy Flow',
    description:
      'Creator Studios, Academies, and Research Universities produce IP and cohorts distributed via Streaming, Marketplaces, and Live Events.',
    producerBusinessIds: ['creator_studio', 'vocational_academy', 'university_research'],
    storageBusinessIds: ['data_center', 'cloud_computing'],
    logisticsBusinessIds: ['digital_agency', 'subscription_media', 'vertical_marketplace'],
    retailBusinessIds: ['live_events_mice', 'cruise_line', 'travel_agency_ota', 'saas_platform'],
    baseWarehouseCapacity: 400,
    baseRetailCapacity: 220,
    baseDistributionRate: 10,
    baseDemandRate: 6,
    priceElasticity: 1.20,
    unitProductionCost: fromNumber(38),
    unitLogisticsCost: fromNumber(7),
    unitSellingPrice: fromNumber(132),
    procurementBatchUnits: 110,
  },
];

export const SUPPLY_CHAIN_MAP: Record<SupplyChainId, SupplyChainDef> = SUPPLY_CHAINS.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<SupplyChainId, SupplyChainDef>
);

export const PROCUREMENT_TIERS: Record<
  ProcurementTier,
  {
    label: string;
    description: string;
    costMult: number;
    unlockMinCompanies: number;
    unlockRequirements: Requirement[];
  }
> = {
  spot: {
    label: 'Spot Market',
    description: 'Standard open-market raw material pricing (100% unit cost).',
    costMult: 1,
    unlockMinCompanies: 0,
    unlockRequirements: [],
  },
  contract: {
    label: 'Bulk Supplier Contracts',
    description: 'Negotiated multi-quarter agreements reducing COGS & input costs by 18%.',
    costMult: 0.82,
    unlockMinCompanies: 4,
    unlockRequirements: [
      { type: 'sector_count', value: 2, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '2', value: 2, label: 'Companies at Lv 2+' },
    ],
  },
  sovereign: {
    label: 'Vertical Sovereign Supply',
    description: 'Direct mine-to-market control cutting COGS & input costs by 32%.',
    costMult: 0.68,
    unlockMinCompanies: 12,
    unlockRequirements: [
      { type: 'sector_count', value: 4, label: 'Active sectors' },
      { type: 'subsidiary_count', value: 1, label: 'Holding subsidiaries' },
      { type: 'company_count_at_level', targetId: '3', value: 4, label: 'Companies at Lv 3+' },
    ],
  },
};

export const STAFFING_LEVELS: Record<
  StaffingLevel,
  {
    label: string;
    productivityMult: number;
    payrollRate: number;
    description: string;
    unlockRequirements: Requirement[];
  }
> = {
  lean: {
    label: 'Lean (80%)',
    productivityMult: 0.84,
    payrollRate: 0.04,
    description: 'Lower payroll overhead (4% of rev) at 84% production throughput.',
    unlockRequirements: [],
  },
  optimal: {
    label: 'Optimal (100%)',
    productivityMult: 1.0,
    payrollRate: 0.07,
    description: 'Balanced staffing (7% of rev) at 100% baseline throughput.',
    unlockRequirements: [],
  },
  accelerated: {
    label: 'Accelerated (125%)',
    productivityMult: 1.24,
    payrollRate: 0.14,
    description: 'Overtime shifts boost production & capacity +24% at 14% payroll.',
    unlockRequirements: [
      { type: 'company_count_at_level', targetId: '2', value: 1, label: 'Company at Lv 2+' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
  executive: {
    label: 'Executive Surge (150%)',
    productivityMult: 1.48,
    payrollRate: 0.24,
    description: 'Maximum output (+48% throughput) with heavy 24% payroll cost.',
    unlockRequirements: [
      { type: 'sector_count', value: 2, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '2', value: 2, label: 'Companies at Lv 2+' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
};

export const MARKETING_TIERS: Record<
  MarketingTier,
  {
    label: string;
    demandMult: number;
    budgetRate: number;
    description: string;
    unlockRequirements: Requirement[];
  }
> = {
  minimal: {
    label: 'Minimal (0%)',
    demandMult: 1.0,
    budgetRate: 0,
    description: 'Organic customer demand with zero marketing spend.',
    unlockRequirements: [],
  },
  growth: {
    label: 'Growth (3%)',
    demandMult: 1.3,
    budgetRate: 0.03,
    description: '+30% customer demand across retail chains for 3% of revenue.',
    unlockRequirements: [
      { type: 'company_count_at_level', targetId: '2', value: 1, label: 'Company at Lv 2+' },
    ],
  },
  expansion: {
    label: 'Expansion (7%)',
    demandMult: 1.65,
    budgetRate: 0.07,
    description: '+65% customer demand for 7% of revenue (requires stocked inventory).',
    unlockRequirements: [
      { type: 'sector_count', value: 2, label: 'Active sectors' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
  global: {
    label: 'Global Blitz (14%)',
    demandMult: 2.15,
    budgetRate: 0.14,
    description: '+115% demand surge for 14% of revenue — unprofitable if inventory runs dry!',
    unlockRequirements: [
      { type: 'sector_count', value: 3, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '2', value: 3, label: 'Companies at Lv 2+' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
};
