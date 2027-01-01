import { fromNumber, pow10, ZERO } from '../bigNum';
import type {
  ResearchBranch,
  ResearchFacilityId,
  ResearchMaterialDef,
  ResearchNode,
  ResearchState,
} from '../types';

export const RESEARCH_BRANCHES: ReadonlyArray<ResearchBranch> = [
  { id: 'core', name: 'Core Automation', description: 'Transform manual wealth generation into autonomous, scalable capital production.', icon: 'zap' },
  { id: 'ai', name: 'Artificial Intelligence', description: 'Develop predictive intelligence and autonomous decision systems.', icon: 'brain-circuit' },
  { id: 'industrial', name: 'Industrial R&D', description: 'Improve production, robotics, precision engineering and maintenance.', icon: 'factory' },
  { id: 'energy', name: 'Energy Technology', description: 'Increase generation, storage, grid reliability and energy efficiency.', icon: 'bolt' },
  { id: 'logistics', name: 'Logistics R&D', description: 'Optimize inventory, routing, distribution and autonomous fleets.', icon: 'truck' },
  { id: 'finance', name: 'Financial Engineering', description: 'Improve treasury operations, investment intelligence and capital allocation.', icon: 'landmark' },
  { id: 'cosmic', name: 'Advanced Science & Cosmic', description: 'Unlock frontier materials, orbital production and civilization-scale technologies.', icon: 'atom' },
];

export const RESEARCH_FACILITY_OPERATING_COST_PER_DAY = {
  basicLab: 1_200,
  advancedLab: 100_000,
  quantumLab: 10_000_000,
} as const;

export const RESEARCH_MATERIALS: ReadonlyArray<ResearchMaterialDef> = [
  { id: 'steel', name: 'Industrial Steel', description: 'Structural frames, enclosures and general-purpose laboratory hardware.', unit: 't', unitPrice: fromNumber(250), supplierSector: 'manufacturing' },
  { id: 'silicon', name: 'High-Purity Silicon', description: 'Semiconductor substrates and advanced computing components.', unit: 'kg', unitPrice: fromNumber(850), supplierSector: 'tech' },
  { id: 'electronics', name: 'Electronic Components', description: 'Control boards, sensors, power electronics and instrumentation.', unit: 'units', unitPrice: fromNumber(500), supplierSector: 'manufacturing' },
  { id: 'precision_parts', name: 'Precision Components', description: 'Machined parts, actuators, bearings and high-tolerance assemblies.', unit: 'units', unitPrice: fromNumber(700), supplierSector: 'manufacturing' },
  { id: 'battery_cells', name: 'Advanced Battery Cells', description: 'High-density storage cells and power-buffer modules.', unit: 'units', unitPrice: fromNumber(600), supplierSector: 'energy' },
  { id: 'cooling_units', name: 'Thermal Management Units', description: 'Cooling loops, heat exchangers and thermal-control assemblies.', unit: 'units', unitPrice: fromNumber(950), supplierSector: 'manufacturing' },
  { id: 'data_cores', name: 'High-Density Data Cores', description: 'Specialized compute modules and accelerated data-processing hardware.', unit: 'units', unitPrice: fromNumber(12_500), supplierSector: 'tech' },
  { id: 'rare_alloy', name: 'Advanced Rare Alloy', description: 'High-performance alloy stock for frontier engineering.', unit: 'kg', unitPrice: fromNumber(25_000), supplierSector: 'aerospace' },
];

export const RESEARCH_FACILITIES: ReadonlyArray<{
  id: ResearchFacilityId;
  name: string;
  description: string;
  cost: ReturnType<typeof fromNumber>;
  requirements: {
    minActiveSectors: number;
    minTotalAssets: ReturnType<typeof fromNumber>;
    minEmployeeCount: number;
    minFacilities?: Partial<Record<ResearchFacilityId, number>>;
    minServiceCoverage: { electricity: number; communications: number; clean_water: number };
    materials: Partial<Record<ResearchMaterialDef['id'], number>>;
    minIndustryLevels?: Partial<Record<'tech' | 'manufacturing' | 'aerospace', number>>;
  };
}> = [
  {
    id: 'basicLab',
    name: 'Basic Research Laboratory',
    description: 'A foundational laboratory for applied research, testing and early-stage technology development.',
    cost: fromNumber(100_000),
    requirements: {
      minActiveSectors: 1,
      minTotalAssets: fromNumber(150_000),
      minEmployeeCount: 4,
      minServiceCoverage: { electricity: 80, communications: 70, clean_water: 60 },
      materials: { steel: 10, precision_parts: 5 },
    },
  },
  {
    id: 'advancedLab',
    name: 'Advanced Computing & Research Center',
    description: 'High-density compute, advanced instrumentation and dedicated research teams.',
    cost: fromNumber(1_000_000_000),
    requirements: {
      minActiveSectors: 4,
      minTotalAssets: pow10(9),
      minEmployeeCount: 500,
      minFacilities: { basicLab: 1 },
      minServiceCoverage: { electricity: 90, communications: 85, clean_water: 75 },
      materials: { silicon: 40, electronics: 50, cooling_units: 20, precision_parts: 30 },
      minIndustryLevels: { tech: 2, manufacturing: 2 },
    },
  },
  {
    id: 'quantumLab',
    name: 'Quantum & Frontier Science Institute',
    description: 'Specialized facilities for quantum systems, exotic materials and frontier-scale engineering.',
    cost: pow10(22),
    requirements: {
      minActiveSectors: 8,
      minTotalAssets: pow10(24),
      minEmployeeCount: 10_000,
      minFacilities: { advancedLab: 1 },
      minServiceCoverage: { electricity: 95, communications: 95, clean_water: 85 },
      materials: { data_cores: 100, rare_alloy: 100, cooling_units: 100, battery_cells: 100 },
      minIndustryLevels: { tech: 8, aerospace: 3 },
    },
  },
];

export const RESEARCH_NODES: ReadonlyArray<ResearchNode> = [
  // CORE AUTOMATION
  {
    id: 'core_diagnostics', branch: 'core', tier: 1, name: 'Core Diagnostics & Calibration',
    description: 'Calibrate the Wealth Core feedback loop and improve each manual activation.',
    cashCost: fromNumber(20_000), rpCost: fromNumber(250), materials: { electronics: 2, precision_parts: 1 },
    requirements: { minFacilities: { basicLab: 1 }, minActiveSectors: 1, minTotalAssets: fromNumber(10_000), minEmployeeCount: 4, minServiceCoverage: { electricity: 80, communications: 70 } },
    effect: { type: 'click_mult', value: 1.1 }, effectSummary: '+10% Wealth Core output',
  },
  {
    id: 'core_assisted', branch: 'core', tier: 2, name: 'Assisted Core Generation',
    description: 'Deploy the first autonomous generation controller. Existing Executive Auto-Delegation ownership is recognized.',
    cashCost: fromNumber(45_000), rpCost: fromNumber(1_200), materials: { electronics: 5, precision_parts: 3 },
    requirements: { allOf: ['core_diagnostics'], minEmployeeCount: 20, minFacilities: { basicLab: 1 }, minBusinessOwned: { restaurant: 5 }, minTotalClicks: 45, minServiceCoverage: { electricity: 85, communications: 75 } },
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 2 }, effectSummary: 'Unlock Auto Core: 2 generations/sec',
    legacyUpgradeIds: ['auto_executive_assistant'],
  },
  {
    id: 'core_algorithmic', branch: 'core', tier: 3, name: 'Algorithmic Core Desk',
    description: 'Use predictive scheduling and parallel execution to raise autonomous generation capacity.',
    cashCost: fromNumber(350_000), rpCost: fromNumber(50_000), materials: { silicon: 10, electronics: 30, cooling_units: 5 },
    requirements: { allOf: ['core_assisted'], minEmployeeCount: 500, minFacilities: { advancedLab: 1 }, minActiveSectors: 2, minIndustryLevels: { tech: 1 }, minServiceCoverage: { electricity: 90, communications: 85 } },
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 6 }, effectSummary: 'Increase Auto Core to 6 generations/sec',
    legacyUpgradeIds: ['auto_algorithmic_desk'],
  },
  {
    id: 'core_quantum', branch: 'core', tier: 4, name: 'Autonomous Quantum Holding Core',
    description: 'Synchronize autonomous generation with advanced AI and quantum-assisted scheduling.',
    cashCost: pow10(19), rpCost: pow10(9), materials: { data_cores: 50, silicon: 50, rare_alloy: 5, cooling_units: 20 },
    requirements: { allOf: ['core_algorithmic', 'ai_predictive'], minFacilities: { advancedLab: 1 }, minActiveSectors: 6, minTotalAssets: pow10(15), minServiceCoverage: { electricity: 95, communications: 90 } },
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 20 }, effectSummary: 'Increase Auto Core to 20 generations/sec',
    legacyUpgradeIds: ['auto_quantum_core'],
  },
  {
    id: 'core_distributed', branch: 'core', tier: 5, name: 'Distributed Autonomous Wealth Network',
    description: 'Coordinate multiple autonomous generation nodes across the holding.',
    cashCost: pow10(25), rpCost: pow10(13), materials: { data_cores: 500, rare_alloy: 100, electronics: 500 },
    requirements: { allOf: ['core_quantum', 'ai_autonomous'], minFacilities: { quantumLab: 1 }, minActiveSectors: 9, minPrestigeCount: 1, minServiceCoverage: { electricity: 98, communications: 98 } },
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 50 }, effectSummary: 'Increase Auto Core to 50 generations/sec',
  },

  // ARTIFICIAL INTELLIGENCE
  {
    id: 'ai_data_engineering', branch: 'ai', tier: 1, name: 'Research Data Engineering',
    description: 'Establish verified data pipelines and secure compute workflows.',
    cashCost: fromNumber(500_000), rpCost: fromNumber(5_000), materials: { electronics: 10, silicon: 5 },
    requirements: { anyOf: [['core_diagnostics', 'industrial_robotics']], minFacilities: { basicLab: 1 }, minIndustryLevels: { tech: 1 }, minServiceCoverage: { electricity: 85, communications: 85 } },
    effect: { type: 'global_revenue_mult', value: 1.1 }, effectSummary: '+10% global business revenue',
  },
  {
    id: 'ai_predictive', branch: 'ai', tier: 2, name: 'Predictive Intelligence Systems',
    description: 'Train deterministic forecasting models for demand, capacity and operational decisions.',
    cashCost: fromNumber(100_000_000), rpCost: fromNumber(2_000_000), materials: { data_cores: 15, silicon: 30, cooling_units: 20 },
    requirements: { allOf: ['ai_data_engineering'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { tech: 3 }, minActiveSectors: 5, minServiceCoverage: { electricity: 90, communications: 90 } },
    effect: { type: 'global_revenue_mult', value: 1.25 }, effectSummary: '+25% global business revenue',
  },
  {
    id: 'ai_autonomous', branch: 'ai', tier: 3, name: 'Autonomous Corporate Intelligence',
    description: 'Coordinate policy-compliant decision systems across the operating empire.',
    cashCost: pow10(18), rpCost: pow10(10), materials: { data_cores: 100, rare_alloy: 20, electronics: 200 },
    requirements: { allOf: ['ai_predictive'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { tech: 8 }, minActiveSectors: 8, minServiceCoverage: { electricity: 95, communications: 95 } },
    effect: { type: 'global_revenue_mult', value: 2 }, effectSummary: '2x global business revenue',
  },

  // INDUSTRIAL R&D
  {
    id: 'industrial_robotics', branch: 'industrial', tier: 1, name: 'Industrial Robotics',
    description: 'Automate repetitive handling and precision tasks across manufacturing facilities.',
    cashCost: fromNumber(5_000_000), rpCost: fromNumber(50_000), materials: { steel: 50, precision_parts: 30, electronics: 10 },
    requirements: { minFacilities: { basicLab: 1 }, minIndustryLevels: { manufacturing: 2 }, minServiceCoverage: { electricity: 85, clean_water: 70 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'manufacturing', value: 1.15 }, effectSummary: '+15% Manufacturing revenue',
  },
  {
    id: 'industrial_predictive_maintenance', branch: 'industrial', tier: 2, name: 'Predictive Maintenance',
    description: 'Detect equipment degradation before failures interrupt production.',
    cashCost: fromNumber(250_000_000), rpCost: fromNumber(1_000_000), materials: { electronics: 50, precision_parts: 100, data_cores: 5 },
    requirements: { allOf: ['industrial_robotics'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { tech: 2, manufacturing: 5 }, minServiceCoverage: { electricity: 90, communications: 85 } },
    effect: { type: 'sector_expense_mult', sectorId: 'manufacturing', value: 0.9 }, effectSummary: '-10% Manufacturing expenses',
  },
  {
    id: 'industrial_precision_foundry', branch: 'industrial', tier: 3, name: 'Precision Materials Foundry',
    description: 'Improve material tolerances and reduce waste in high-value production.',
    cashCost: pow10(15), rpCost: pow10(8), materials: { rare_alloy: 10, precision_parts: 500, cooling_units: 50 },
    requirements: { allOf: ['industrial_predictive_maintenance', 'energy_storage'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { manufacturing: 8, energy: 3 }, minServiceCoverage: { electricity: 95, clean_water: 85 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'manufacturing', value: 1.5 }, effectSummary: '+50% Manufacturing revenue',
  },

  // ENERGY TECHNOLOGY
  {
    id: 'energy_smart_grid', branch: 'energy', tier: 1, name: 'Smart Grid Control',
    description: 'Balance electricity supply, demand and distribution losses with predictive dispatch.',
    cashCost: fromNumber(2_000_000), rpCost: fromNumber(40_000), materials: { electronics: 30, battery_cells: 10, precision_parts: 10 },
    requirements: { minFacilities: { basicLab: 1 }, minIndustryLevels: { energy: 1 }, minServiceCoverage: { electricity: 80, communications: 75 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'energy', value: 1.15 }, effectSummary: '+15% Energy sector revenue',
  },
  {
    id: 'energy_storage', branch: 'energy', tier: 2, name: 'Advanced Grid Storage',
    description: 'Deploy higher-density storage and improve energy availability during demand peaks.',
    cashCost: fromNumber(500_000_000), rpCost: fromNumber(2_000_000), materials: { battery_cells: 100, silicon: 30, cooling_units: 20 },
    requirements: { allOf: ['energy_smart_grid'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { energy: 5, manufacturing: 2 }, minServiceCoverage: { electricity: 90 } },
    effect: { type: 'global_expense_mult', value: 0.95 }, effectSummary: '-5% global operating expenses',
  },
  {
    id: 'energy_advanced_generation', branch: 'energy', tier: 3, name: 'Advanced Generation Systems',
    description: 'Improve generation efficiency and integrate resilient high-capacity energy systems.',
    cashCost: pow10(17), rpCost: pow10(9), materials: { rare_alloy: 20, battery_cells: 500, electronics: 500 },
    requirements: { allOf: ['energy_storage', 'ai_predictive'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { energy: 8, tech: 5 }, minServiceCoverage: { electricity: 95 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'energy', value: 2 }, effectSummary: '2x Energy sector revenue',
  },

  // LOGISTICS R&D
  {
    id: 'logistics_inventory_forecast', branch: 'logistics', tier: 1, name: 'Predictive Inventory Systems',
    description: 'Forecast reorder points and reduce inventory imbalance across supply chains.',
    cashCost: fromNumber(3_000_000), rpCost: fromNumber(45_000), materials: { electronics: 20, data_cores: 2 },
    requirements: { minFacilities: { basicLab: 1 }, minIndustryLevels: { logistics: 1, tech: 1 }, minServiceCoverage: { electricity: 80, communications: 80 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'logistics', value: 1.15 }, effectSummary: '+15% Logistics revenue',
  },
  {
    id: 'logistics_smart_routing', branch: 'logistics', tier: 2, name: 'Smart Routing Network',
    description: 'Optimize routing decisions against capacity, distance and available inventory.',
    cashCost: fromNumber(750_000_000), rpCost: fromNumber(3_000_000), materials: { data_cores: 20, electronics: 100, silicon: 30 },
    requirements: { allOf: ['logistics_inventory_forecast'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { logistics: 5, tech: 3 }, minServiceCoverage: { electricity: 90, communications: 90 } },
    effect: { type: 'sector_expense_mult', sectorId: 'logistics', value: 0.85 }, effectSummary: '-15% Logistics expenses',
  },
  {
    id: 'logistics_autonomous_fleet', branch: 'logistics', tier: 3, name: 'Autonomous Distribution Fleet',
    description: 'Coordinate automated fleet dispatch and warehouse movements.',
    cashCost: pow10(17), rpCost: pow10(9), materials: { precision_parts: 500, data_cores: 50, battery_cells: 200 },
    requirements: { allOf: ['logistics_smart_routing', 'industrial_robotics'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { logistics: 8, manufacturing: 5 }, minServiceCoverage: { electricity: 95, communications: 95 } },
    effect: { type: 'sector_revenue_mult', sectorId: 'logistics', value: 1.5 }, effectSummary: '+50% Logistics revenue',
  },

  // FINANCIAL ENGINEERING
  {
    id: 'finance_treasury_ai', branch: 'finance', tier: 1, name: 'Intelligent Treasury Operations',
    description: 'Improve treasury monitoring, cash forecasts and deterministic reinvestment decisions.',
    cashCost: fromNumber(10_000_000), rpCost: fromNumber(100_000), materials: { electronics: 20, data_cores: 5 },
    requirements: { minFacilities: { basicLab: 1 }, minIndustryLevels: { finance: 1, tech: 1 }, minServiceCoverage: { electricity: 85, communications: 90 } },
    effect: { type: 'global_revenue_mult', value: 1.15 }, effectSummary: '+15% global economic yield',
  },
  {
    id: 'finance_portfolio_optimizer', branch: 'finance', tier: 2, name: 'Portfolio Optimization Engine',
    description: 'Improve portfolio analysis and risk-adjusted capital allocation.',
    cashCost: fromNumber(2_000_000_000), rpCost: fromNumber(10_000_000), materials: { data_cores: 50, silicon: 50, electronics: 100 },
    requirements: { allOf: ['finance_treasury_ai', 'ai_predictive'], minFacilities: { advancedLab: 1 }, minIndustryLevels: { finance: 5, tech: 5 }, minActiveSectors: 7 },
    effect: { type: 'global_revenue_mult', value: 1.5 }, effectSummary: '+50% global economic yield',
  },

  // ADVANCED SCIENCE & COSMIC
  {
    id: 'cosmic_quantum_materials', branch: 'cosmic', tier: 1, name: 'Quantum Materials Research',
    description: 'Develop and characterize advanced materials for extreme computing and industrial environments.',
    cashCost: pow10(27), rpCost: pow10(15), materials: { rare_alloy: 500, data_cores: 500, silicon: 1_000 },
    requirements: { allOf: ['core_quantum', 'industrial_precision_foundry'], minFacilities: { quantumLab: 1 }, minActiveSectors: 9, minIndustryLevels: { tech: 8, aerospace: 3 }, minServiceCoverage: { electricity: 98, communications: 98, clean_water: 90 } },
    effect: { type: 'global_revenue_mult', value: 3 }, effectSummary: '3x global business revenue',
  },
  {
    id: 'cosmic_orbital_manufacturing', branch: 'cosmic', tier: 2, name: 'Orbital Autonomous Manufacturing',
    description: 'Coordinate autonomous production, logistics and research across orbital facilities.',
    cashCost: pow10(45), rpCost: pow10(25), materials: { rare_alloy: 5_000, data_cores: 5_000, precision_parts: 10_000, battery_cells: 5_000 },
    requirements: { allOf: ['cosmic_quantum_materials', 'logistics_autonomous_fleet', 'ai_autonomous'], minFacilities: { quantumLab: 1 }, minActiveSectors: 10, minIndustryLevels: { aerospace: 8, tech: 10 }, minPrestigeCount: 2 },
    effect: { type: 'global_revenue_mult', value: 10 }, effectSummary: '10x global business revenue',
  },
];

export const RESEARCH_NODE_MAP = Object.fromEntries(RESEARCH_NODES.map((node) => [node.id, node])) as Record<string, ResearchNode>;

export function createInitialResearchState(): ResearchState {
  return {
    points: ZERO,
    lifetimePoints: ZERO,
    facilities: { basicLab: 0, advancedLab: 0, quantumLab: 0 },
    materials: {
      steel: ZERO, silicon: ZERO, electronics: ZERO, precision_parts: ZERO,
      battery_cells: ZERO, cooling_units: ZERO, data_cores: ZERO, rare_alloy: ZERO,
    },
    completedResearch: [],
    activeResearch: null,
  };
}
