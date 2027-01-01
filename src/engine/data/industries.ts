import { fromNumber, pow10 } from '../bigNum';
import type { BusinessDef, SectorDef, SectorId } from '../types';

/**
 * 15 strategic sectors forming a strict Directed Acyclic Graph (DAG).
 * Expanded from the 2026 ISIC Rev. 4 / KBLI 2025 Global Taxonomy reports.
 * Every sector provides measurable cross-sector economic synergies per industry level.
 */
export const SECTORS: ReadonlyArray<SectorDef> = [
{
    id: 'food',
    order: 1,
    displayOrder: 1,
    name: 'Food & Beverage',
    shortName: 'Food',
    tier: 'terrestrial',
    description: 'Foundational consumer hospitality generating early liquid cash flow.',
    dependencies: [],
    unlockRequirements: [],
    synergies: [
      {
        targetSector: 'retail',
        kind: 'revenue_mult',
        perLevelBonus: 0.04,
        description: '+4% Retail revenue per Food industry level',
      },
    ],
  },
{
    id: 'retail',
    order: 2,
    displayOrder: 2,
    name: 'Retail & Commerce',
    shortName: 'Retail',
    tier: 'terrestrial',
    description: 'Distribution storefronts scaling demand across consumer goods.',
    dependencies: ['food'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'food', value: 2, label: 'Own 2 Food companies' },
      { type: 'industry_level', targetId: 'food', value: 4, label: 'Food industry level' },
      { type: 'lifetime_earned', value: fromNumber(50000), label: 'Lifetime earned' },
    ],
    synergies: [
      {
        targetSector: 'manufacturing',
        kind: 'revenue_mult',
        perLevelBonus: 0.04,
        description: '+4% Manufacturing demand per Retail level',
      },
      {
        targetSector: 'food',
        kind: 'revenue_mult',
        perLevelBonus: 0.03,
        description: '+3% Food distribution reach per Retail level',
      },
    ],
  },
{
    id: 'services',
    order: 3,
    displayOrder: 3,
    name: 'Admin, BPO & Services',
    shortName: 'Services',
    tier: 'terrestrial',
    description: 'ISIC N & S (KBLI 2025 O/T) personal care, travel/OTA, staffing, BPO, and executive search operations.',
    dependencies: ['food'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'food', value: 2, label: 'Own 2 Food companies' },
      { type: 'lifetime_earned', value: fromNumber(25000), label: 'Lifetime earned' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'capacity_mult',
        perLevelBonus: 0.025,
        description: '+2.5% workforce staffing capacity per Services level',
      },
      {
        targetSector: 'professional',
        kind: 'revenue_mult',
        perLevelBonus: 0.04,
        description: '+4% Advisory talent pipeline yield per Services level',
      },
    ],
  },
{
    id: 'professional',
    order: 4,
    displayOrder: 4,
    name: 'Professional & Advisory',
    shortName: 'Advisory',
    tier: 'global',
    description: 'Asset-light ISIC M (KBLI 2025 N) consulting, accounting, engineering, and R&D firms driving Tier 3A cash engines.',
    dependencies: ['retail'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'retail', value: 1, label: 'Own 1 Retail company' },
      { type: 'lifetime_earned', value: fromNumber(75000), label: 'Lifetime earned' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'expense_reduction',
        perLevelBonus: 0.008,
        description: '-0.8% global operating expenses per Advisory level',
      },
      {
        targetSector: 'finance',
        kind: 'revenue_mult',
        perLevelBonus: 0.05,
        description: '+5% Finance advisory & trust yield per Advisory level',
      },
    ],
  },
{
    id: 'manufacturing',
    order: 5,
    displayOrder: 5,
    name: 'Manufacturing & Industrial',
    shortName: 'Industry',
    tier: 'terrestrial',
    description: 'High-volume production plants transforming raw inputs into assets.',
    dependencies: ['retail'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'retail', value: 2, label: 'Own 2 Retail companies' },
      { type: 'industry_level', targetId: 'retail', value: 4, label: 'Retail industry level' },
      { type: 'total_assets', value: fromNumber(500000), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'retail',
        kind: 'expense_reduction',
        perLevelBonus: 0.012,
        description: '-1.2% Retail operating expenses per Manufacturing level',
      },
      {
        targetSector: 'logistics',
        kind: 'revenue_mult',
        perLevelBonus: 0.05,
        description: '+5% Logistics volume per Manufacturing level',
      },
    ],
  },
{
    id: 'education_media',
    order: 6,
    displayOrder: 6,
    name: 'Education, Media & Culture',
    shortName: 'Edu & Media',
    tier: 'global',
    description: 'ISIC P, R & KBLI 2025 J-content: creator studios, live events, vocational cohorts, and research universities.',
    dependencies: ['services', 'professional'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'services', value: 1, label: 'Own 1 Services company' },
      { type: 'sector_owned_count', targetId: 'professional', value: 1, label: 'Own 1 Advisory company' },
      { type: 'lifetime_earned', value: fromNumber(100000), label: 'Lifetime earned' },
    ],
    synergies: [
      {
        targetSector: 'tech',
        kind: 'revenue_mult',
        perLevelBonus: 0.05,
        description: '+5% Tech content & platform reach per Edu & Media level',
      },
      {
        targetSector: 'all',
        kind: 'click_mult',
        perLevelBonus: 0.08,
        description: '+8% brand & executive influence click power per Edu & Media level',
      },
    ],
  },
{
    id: 'realestate',
    order: 7,
    displayOrder: 7,
    name: 'Real Estate & Construction',
    shortName: 'Real Estate',
    tier: 'global',
    description: 'Sovereign infrastructure and holdings multiplying operating capacity.',
    dependencies: ['retail'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'retail', value: 2, label: 'Own 2 Retail companies' },
      { type: 'total_assets', value: fromNumber(180000), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'capacity_mult',
        perLevelBonus: 0.05,
        description: '+5% operating capacity per Real Estate level',
      },
      {
        targetSector: 'all',
        kind: 'valuation_mult',
        perLevelBonus: 0.06,
        description: '+6% asset valuation per Real Estate level',
      },
    ],
  },
{
    id: 'logistics',
    order: 8,
    displayOrder: 8,
    name: 'Logistics & Transportation',
    shortName: 'Logistics',
    tier: 'global',
    description: 'Freight networks lowering distribution costs and unlocking global scale.',
    dependencies: ['manufacturing'],
    unlockRequirements: [
      {
        type: 'sector_owned_count',
        targetId: 'manufacturing',
        value: 2,
        label: 'Own 2 Manufacturing companies',
      },
      { type: 'net_income', value: fromNumber(12000), label: 'Net income / sec' },
    ],
    synergies: [
      {
        targetSector: 'manufacturing',
        kind: 'expense_reduction',
        perLevelBonus: 0.015,
        description: '-1.5% Manufacturing distribution cost per Logistics level',
      },
      {
        targetSector: 'retail',
        kind: 'expense_reduction',
        perLevelBonus: 0.015,
        description: '-1.5% Retail supply cost per Logistics level',
      },
      {
        targetSector: 'all',
        kind: 'revenue_mult',
        perLevelBonus: 0.02,
        description: '+2% global commerce reach per Logistics level',
      },
    ],
  },
{
    id: 'finance',
    order: 9,
    displayOrder: 9,
    name: 'Finance & Investment',
    shortName: 'Finance',
    tier: 'global',
    description: 'Institutional capital management compounding click yield and valuations.',
    dependencies: ['realestate', 'logistics'],
    unlockRequirements: [
      {
        type: 'sector_owned_count',
        targetId: 'realestate',
        value: 1,
        label: 'Own 1 Real Estate company',
      },
      {
        type: 'sector_owned_count',
        targetId: 'logistics',
        value: 1,
        label: 'Own 1 Logistics company',
      },
      { type: 'total_assets', value: pow10(7), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'click_mult',
        perLevelBonus: 0.12,
        description: '+12% click income power per Finance level',
      },
      {
        targetSector: 'all',
        kind: 'valuation_mult',
        perLevelBonus: 0.08,
        description: '+8% corporate valuation per Finance level',
      },
    ],
  },
{
    id: 'energy',
    order: 10,
    displayOrder: 10,
    name: 'Energy & Resources',
    shortName: 'Energy',
    tier: 'global',
    description: 'Grid-scale generation reducing overhead and powering heavy computation.',
    dependencies: ['manufacturing'],
    unlockRequirements: [
      {
        type: 'sector_owned_count',
        targetId: 'manufacturing',
        value: 2,
        label: 'Own 2 Manufacturing companies',
      },
      { type: 'net_income', value: fromNumber(250000), label: 'Net income / sec' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'expense_reduction',
        perLevelBonus: 0.012,
        description: '-1.2% global operating expenses per Energy level',
      },
      {
        targetSector: 'manufacturing',
        kind: 'capacity_mult',
        perLevelBonus: 0.06,
        description: '+6% Manufacturing capacity per Energy level',
      },
    ],
  },
{
    id: 'utilities',
    order: 11,
    displayOrder: 11,
    name: 'Water, Waste & Circularity',
    shortName: 'Water & Waste',
    tier: 'global',
    description: 'ISIC E (Div. 36–39) clean water, IPAL wastewater, recycling, and land remediation — the #1 scarcity riser to 2050+.',
    dependencies: ['energy', 'manufacturing'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'energy', value: 1, label: 'Own 1 Energy company' },
      { type: 'sector_owned_count', targetId: 'manufacturing', value: 2, label: 'Own 2 Manufacturing companies' },
      { type: 'total_assets', value: fromNumber(6000000), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'expense_reduction',
        perLevelBonus: 0.015,
        description: '-1.5% circularity & waste compliance cost per Water & Waste level',
      },
      {
        targetSector: 'healthcare',
        kind: 'revenue_mult',
        perLevelBonus: 0.05,
        description: '+5% Healthcare sanitation resilience per Water & Waste level',
      },
      {
        targetSector: 'food',
        kind: 'capacity_mult',
        perLevelBonus: 0.05,
        description: '+5% Food & Agri biosphere capacity per Water & Waste level',
      },
    ],
  },
{
    id: 'tech',
    order: 12,
    displayOrder: 12,
    name: 'Technology & AI',
    shortName: 'Tech & AI',
    tier: 'global',
    description: 'Software, cloud, and quantum intelligence multiplying every industry.',
    dependencies: ['finance', 'energy'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'finance', value: 2, label: 'Own 2 Finance companies' },
      { type: 'sector_owned_count', targetId: 'energy', value: 2, label: 'Own 2 Energy companies' },
      { type: 'net_income', value: pow10(9), label: 'Net income / sec' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'revenue_mult',
        perLevelBonus: 0.06,
        description: '+6% efficiency across all industries per Tech level',
      },
    ],
  },
{
    id: 'healthcare',
    order: 13,
    displayOrder: 13,
    name: 'Healthcare & Medical Services',
    shortName: 'Healthcare',
    tier: 'global',
    description: 'Hospitals, clinical care, diagnostics and licensed healthcare delivery.',
    dependencies: ['tech', 'energy'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'tech', value: 2, label: 'Own 2 Tech companies' },
      { type: 'sector_owned_count', targetId: 'energy', value: 2, label: 'Own 2 Energy companies' },
      { type: 'total_assets', value: pow10(13), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'revenue_mult',
        perLevelBonus: 0.045,
        description: '+4.5% global workforce yield per Healthcare level',
      },
      {
        targetSector: 'tech',
        kind: 'revenue_mult',
        perLevelBonus: 0.06,
        description: '+6% Tech research output per Healthcare level',
      },
    ],
  },
{
    id: 'aerospace',
    order: 14,
    displayOrder: 14,
    name: 'Aerospace & Space',
    shortName: 'Aerospace',
    tier: 'orbital',
    description: 'Orbital manufacturing and interplanetary networks beyond planetary scale.',
    dependencies: ['tech', 'logistics', 'finance'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'tech', value: 2, label: 'Own 2 Tech companies' },
      {
        type: 'sector_owned_count',
        targetId: 'logistics',
        value: 2,
        label: 'Own 2 Logistics companies',
      },
      { type: 'sector_owned_count', targetId: 'finance', value: 2, label: 'Own 2 Finance companies' },
      { type: 'total_assets', value: pow10(16), label: 'Total assets' },
    ],
    synergies: [
      {
        targetSector: 'all',
        kind: 'revenue_mult',
        perLevelBonus: 0.12,
        description: '+12% cosmic empire yield per Aerospace level',
      },
      {
        targetSector: 'all',
        kind: 'valuation_mult',
        perLevelBonus: 0.15,
        description: '+15% sovereign valuation per Aerospace level',
      },
    ],
  },
{
    id: 'frontier_biotech',
    order: 15,
    displayOrder: 15,
    name: 'Frontier Biotechnology & Space Medicine',
    shortName: 'Frontier Biotech',
    tier: 'orbital',
    description: 'Late-game biological engineering, bioprocess research and mission-health capabilities.',
    dependencies: ['healthcare', 'aerospace'],
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'healthcare', value: 1, label: 'Own 1 Healthcare company' },
      { type: 'sector_owned_count', targetId: 'aerospace', value: 1, label: 'Own 1 Aerospace company' },
      { type: 'sector_owned_count', targetId: 'tech', value: 2, label: 'Own 2 Tech companies' },
      { type: 'sector_owned_count', targetId: 'energy', value: 2, label: 'Own 2 Energy companies' },
      { type: 'total_assets', value: pow10(18), label: 'Total assets' },
    ],
    // A named Frontier research-node gate is deliberately deferred to the research progression phase.
    synergies: [],
  }
];

export const SECTOR_MAP: Record<SectorId, SectorDef> = SECTORS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<SectorId, SectorDef>
);

interface RawBizSpec {
  id: string;
  sectorId: SectorId;
  name: string;
  description: string;
  costExp: number;
  costMant: number;
  revMant: number;
  revExp: number;
  margin: number; // fraction kept as net profit (expenses = rev * (1 - margin))
  growth?: number;
  baseCapacity?: number;
  unlockPrev?: string;
  unlockPrevLevel?: number;
  /** Preserve legacy tier progression when a business is reassigned to a new strategic sector. */
  progressionSectorId?: SectorId;
}

const RAW_BUSINESSES: RawBizSpec[] = [
  // A. Food & Beverage (6)
  {
    id: 'restaurant',
    sectorId: 'food',
    name: 'Restaurant',
    description: 'Signature neighborhood dining generating steady immediate cash flow.',
    costMant: 1.5, costExp: 1, revMant: 3, revExp: 0, margin: 0.7, baseCapacity: 15,
  },
  {
    id: 'coffee_shop',
    sectorId: 'food',
    name: 'Coffee Shop',
    description: 'High-margin specialty roastery with rapid daily customer turnover.',
    costMant: 1.2, costExp: 2, revMant: 1.8, revExp: 1, margin: 0.72, baseCapacity: 15,
    unlockPrev: 'restaurant', unlockPrevLevel: 1,
  },
  {
    id: 'fast_food_chain',
    sectorId: 'food',
    name: 'Fast Food Chain',
    description: 'Standardized franchise kitchens engineered for repeatable unit economics.',
    costMant: 9, costExp: 2, revMant: 1.2, revExp: 2, margin: 0.7, baseCapacity: 20,
    unlockPrev: 'coffee_shop', unlockPrevLevel: 1,
  },
  {
    id: 'bakery',
    sectorId: 'food',
    name: 'Bakery',
    description: 'Artisanal commissary supplying fresh goods across urban districts.',
    costMant: 6, costExp: 3, revMant: 7.5, revExp: 2, margin: 0.73, baseCapacity: 20,
    unlockPrev: 'fast_food_chain', unlockPrevLevel: 1,
  },
  {
    id: 'food_manufacturing',
    sectorId: 'manufacturing',
    progressionSectorId: 'food',
    name: 'Packaged & Value-Added Food Manufacturing',
    description: 'Finished branded and packaged goods using converted ingredients, packaging and cold-chain distribution.',
    costMant: 4.5, costExp: 4, revMant: 4.8, revExp: 3, margin: 0.74, baseCapacity: 25,
    unlockPrev: 'bakery', unlockPrevLevel: 1,
  },
  {
    id: 'hotel_restaurant',
    sectorId: 'food',
    name: 'Hotel Restaurant',
    description: 'Flagship luxury hospitality suites commanding premium dining margins.',
    costMant: 3.5, costExp: 5, revMant: 3.2, revExp: 4, margin: 0.76, baseCapacity: 25,
    unlockPrev: 'food_manufacturing', unlockPrevLevel: 1,
  },

  // B. Retail & Commerce (5)
  {
    id: 'convenience_store',
    sectorId: 'retail',
    name: 'Convenience Store',
    description: 'High-density corner storefronts converting foot traffic every hour.',
    costMant: 2.5, costExp: 3, revMant: 3.5, revExp: 2, margin: 0.7, baseCapacity: 20,
  },
  {
    id: 'supermarket',
    sectorId: 'retail',
    name: 'Supermarket',
    description: 'Full-line grocery anchor powering predictable household revenue.',
    costMant: 3, costExp: 4, revMant: 4.5, revExp: 3, margin: 0.7, baseCapacity: 20,
    unlockPrev: 'convenience_store', unlockPrevLevel: 1,
  },
  {
    id: 'department_store',
    sectorId: 'retail',
    name: 'Department Store',
    description: 'Multi-floor luxury emporium integrating apparel, goods, and prestige.',
    costMant: 4, costExp: 5, revMant: 5.5, revExp: 4, margin: 0.72, baseCapacity: 20,
    unlockPrev: 'supermarket', unlockPrevLevel: 1,
  },
  {
    id: 'ecommerce',
    sectorId: 'retail',
    name: 'E-Commerce',
    description: 'Direct-to-consumer digital storefronts operating without geographic limits.',
    costMant: 5, costExp: 6, revMant: 6.8, revExp: 5, margin: 0.75, baseCapacity: 25,
    unlockPrev: 'department_store', unlockPrevLevel: 1,
  },
  {
    id: 'global_marketplace',
    sectorId: 'tech',
    progressionSectorId: 'retail',
    name: 'Global Marketplace',
    description: 'International two-sided commerce platform collecting network fees.',
    costMant: 7.5, costExp: 7, revMant: 9, revExp: 6, margin: 0.78, baseCapacity: 25,
    unlockPrev: 'ecommerce', unlockPrevLevel: 1,
  },

  // C. Manufacturing & Industrial (6)
  {
    id: 'food_factory',
    sectorId: 'manufacturing',
    name: 'Bulk Food Processing & Ingredients',
    description: 'Industrial bulk processing converting agricultural commodities into standardized B2B food ingredients.',
    costMant: 3.2, costExp: 4, revMant: 1.8, revExp: 3, margin: 0.75, baseCapacity: 20,
  },
  {
    id: 'textile_factory',
    sectorId: 'manufacturing',
    name: 'Textile Factory',
    description: 'Precision weaving and garment mills fulfilling global apparel contracts.',
    costMant: 4.5, costExp: 5, revMant: 6, revExp: 4, margin: 0.73, baseCapacity: 20,
    unlockPrev: 'food_factory', unlockPrevLevel: 1,
  },
  {
    id: 'electronics_factory',
    sectorId: 'manufacturing',
    name: 'Electronics Factory',
    description: 'Cleanroom assembly lines producing semiconductors and consumer hardware.',
    costMant: 7, costExp: 6, revMant: 8.5, revExp: 5, margin: 0.74, baseCapacity: 20,
    unlockPrev: 'textile_factory', unlockPrevLevel: 1,
  },
  {
    id: 'automotive_manufacturing',
    sectorId: 'manufacturing',
    name: 'Automotive Manufacturing',
    description: 'Robotic vehicle assembly plants producing electric and luxury fleets.',
    costMant: 1.1, costExp: 8, revMant: 1.4, revExp: 7, margin: 0.74, baseCapacity: 20,
    unlockPrev: 'electronics_factory', unlockPrevLevel: 1,
  },
  {
    id: 'heavy_industry',
    sectorId: 'manufacturing',
    name: 'Heavy Industry',
    description: 'Steel foundries and turbine fabrication supplying mega-projects.',
    costMant: 2.2, costExp: 9, revMant: 2.8, revExp: 8, margin: 0.75, baseCapacity: 20,
    unlockPrev: 'automotive_manufacturing', unlockPrevLevel: 1,
  },
  {
    id: 'industrial_automation',
    sectorId: 'manufacturing',
    name: 'Industrial Automation',
    description: 'Lights-out robotic complexes operating continuously at peak precision.',
    costMant: 5, costExp: 10, revMant: 6.4, revExp: 9, margin: 0.79, baseCapacity: 25,
    unlockPrev: 'heavy_industry', unlockPrevLevel: 1,
  },

  // D. Logistics & Transportation (6)
  {
    id: 'delivery_company',
    sectorId: 'logistics',
    name: 'Delivery Company',
    description: 'Last-mile parcel couriers connecting retail orders to every doorstep.',
    costMant: 6, costExp: 5, revMant: 1.2, revExp: 5, margin: 0.72, baseCapacity: 20,
  },
  {
    id: 'warehouse',
    sectorId: 'logistics',
    name: 'Warehouse',
    description: 'Automated fulfillment hubs compressing regional inventory cycles.',
    costMant: 8, costExp: 6, revMant: 1.3, revExp: 6, margin: 0.74, baseCapacity: 20,
    unlockPrev: 'delivery_company', unlockPrevLevel: 1,
  },
  {
    id: 'trucking_company',
    sectorId: 'logistics',
    name: 'Trucking Company',
    description: 'Continental freight fleets moving industrial cargo between plants.',
    costMant: 1.6, costExp: 8, revMant: 2.4, revExp: 7, margin: 0.73, baseCapacity: 20,
    unlockPrev: 'warehouse', unlockPrevLevel: 1,
  },
  {
    id: 'shipping_company',
    sectorId: 'logistics',
    name: 'Shipping Company',
    description: 'Container vessels linking sovereign trade ports across every ocean.',
    costMant: 3.5, costExp: 9, revMant: 5.2, revExp: 8, margin: 0.75, baseCapacity: 20,
    unlockPrev: 'trucking_company', unlockPrevLevel: 1,
  },
  {
    id: 'airline',
    sectorId: 'logistics',
    name: 'Airline',
    description: 'Intercontinental cargo and executive passenger aviation fleet.',
    costMant: 8, costExp: 10, revMant: 1.2, revExp: 10, margin: 0.75, baseCapacity: 20,
    unlockPrev: 'shipping_company', unlockPrevLevel: 1,
  },
  {
    id: 'global_logistics_network',
    sectorId: 'logistics',
    name: 'Global Logistics Network',
    description: 'Synchronized multi-modal trade backbone spanning every continent.',
    costMant: 2, costExp: 12, revMant: 3, revExp: 11, margin: 0.8, baseCapacity: 25,
    unlockPrev: 'airline', unlockPrevLevel: 1,
  },

  // E. Real Estate & Construction (6)
  {
    id: 'residential_property',
    sectorId: 'realestate',
    name: 'Residential Property',
    description: 'Prime urban residences anchoring stable long-term rental assets.',
    costMant: 1.4, costExp: 5, revMant: 2.6, revExp: 4, margin: 0.76, baseCapacity: 20,
  },
  {
    id: 'apartment_complex',
    sectorId: 'realestate',
    name: 'Apartment Complex',
    description: 'High-occupancy residential towers delivering predictable lease income.',
    costMant: 2.8, costExp: 6, revMant: 4.8, revExp: 5, margin: 0.77, baseCapacity: 20,
    unlockPrev: 'residential_property', unlockPrevLevel: 1,
  },
  {
    id: 'commercial_building',
    sectorId: 'realestate',
    name: 'Commercial Building',
    description: 'Grade-A corporate headquarters housing multinational tenants.',
    costMant: 6, costExp: 7, revMant: 9.5, revExp: 6, margin: 0.78, baseCapacity: 20,
    unlockPrev: 'apartment_complex', unlockPrevLevel: 1,
  },
  {
    id: 'shopping_mall',
    sectorId: 'realestate',
    name: 'Shopping Mall',
    description: 'Destination retail precincts combining anchor leases and hospitality.',
    costMant: 1.5, costExp: 9, revMant: 2.2, revExp: 8, margin: 0.78, baseCapacity: 20,
    unlockPrev: 'commercial_building', unlockPrevLevel: 1,
  },
  {
    id: 'industrial_estate',
    sectorId: 'realestate',
    name: 'Industrial Estate',
    description: 'Master-planned manufacturing parks equipped with rail and power.',
    costMant: 4, costExp: 10, revMant: 5.8, revExp: 9, margin: 0.79, baseCapacity: 20,
    unlockPrev: 'shopping_mall', unlockPrevLevel: 1,
  },
  {
    id: 'mega_infrastructure',
    sectorId: 'realestate',
    name: 'Mega Infrastructure',
    description: 'Bridges, arcologies, and sovereign cities engineered for centuries.',
    costMant: 1.2, costExp: 12, revMant: 1.8, revExp: 11, margin: 0.81, baseCapacity: 25,
    unlockPrev: 'industrial_estate', unlockPrevLevel: 1,
  },

  // H. Energy & Resources (6)
  {
    id: 'power_plant',
    sectorId: 'energy',
    name: 'Power Plant',
    description: 'Baseload thermal generation feeding industrial growth reliably.',
    costMant: 4, costExp: 6, revMant: 7.5, revExp: 5, margin: 0.74, baseCapacity: 20,
  },
  {
    id: 'solar_energy',
    sectorId: 'energy',
    name: 'Solar Energy',
    description: 'Utility-scale photovoltaic arrays harvesting near-zero marginal fuel.',
    costMant: 9, costExp: 7, revMant: 1.6, revExp: 7, margin: 0.8, baseCapacity: 20,
    unlockPrev: 'power_plant', unlockPrevLevel: 1,
  },
  {
    id: 'wind_energy',
    sectorId: 'energy',
    name: 'Wind Energy',
    description: 'Offshore turbine corridors generating high-capacity clean output.',
    costMant: 2.5, costExp: 9, revMant: 4.2, revExp: 8, margin: 0.81, baseCapacity: 20,
    unlockPrev: 'solar_energy', unlockPrevLevel: 1,
  },
  {
    id: 'energy_distribution',
    sectorId: 'energy',
    name: 'Energy Distribution',
    description: 'High-voltage smart grids eliminating transmission loss nationwide.',
    costMant: 7.5, costExp: 10, revMant: 1.2, revExp: 10, margin: 0.79, baseCapacity: 20,
    unlockPrev: 'wind_energy', unlockPrevLevel: 1,
  },
  {
    id: 'mining',
    sectorId: 'energy',
    name: 'Mining',
    description: 'Deep-crust rare mineral extraction supplying batteries and aerospace.',
    costMant: 2.2, costExp: 12, revMant: 3.6, revExp: 11, margin: 0.77, baseCapacity: 20,
    unlockPrev: 'energy_distribution', unlockPrevLevel: 1,
  },
  {
    id: 'advanced_energy_infra',
    sectorId: 'energy',
    name: 'Advanced Energy Infrastructure',
    description: 'Fusion reactors and planetary energy storage eliminating scarcity.',
    costMant: 8, costExp: 13, revMant: 1.4, revExp: 13, margin: 0.85, baseCapacity: 25,
    unlockPrev: 'mining', unlockPrevLevel: 1,
  },

  // F. Finance & Investment (5)
  {
    id: 'banking',
    sectorId: 'finance',
    name: 'Banking',
    description: 'Commercial reserve banking monetizing deposits and sovereign credit.',
    costMant: 5, costExp: 7, revMant: 9, revExp: 6, margin: 0.8, baseCapacity: 20,
  },
  {
    id: 'insurance',
    sectorId: 'finance',
    name: 'Insurance',
    description: 'Actuarial underwriting generating durable float capital.',
    costMant: 2, costExp: 9, revMant: 3.4, revExp: 8, margin: 0.81, baseCapacity: 20,
    unlockPrev: 'banking', unlockPrevLevel: 1,
  },
  {
    id: 'investment_management',
    sectorId: 'finance',
    name: 'Investment Management',
    description: 'Institutional capital allocation across sovereign equities and debt.',
    costMant: 8, costExp: 10, revMant: 1.3, revExp: 10, margin: 0.82, baseCapacity: 20,
    unlockPrev: 'insurance', unlockPrevLevel: 1,
  },
  {
    id: 'asset_management',
    sectorId: 'finance',
    name: 'Asset Management',
    description: 'Global treasury custody compounding trillions in real holdings.',
    costMant: 3.2, costExp: 12, revMant: 5.5, revExp: 11, margin: 0.83, baseCapacity: 25,
    unlockPrev: 'investment_management', unlockPrevLevel: 1,
  },
  {
    id: 'global_financial_corp',
    sectorId: 'finance',
    name: 'Global Investment Bank & Capital Advisory',
    description: 'Investment banking mandates covering underwriting, issuance arrangement, debt syndication, M&A and corporate capital advisory.',
    costMant: 1.4, costExp: 14, revMant: 2.5, revExp: 13, margin: 0.85, baseCapacity: 25,
    unlockPrev: 'asset_management', unlockPrevLevel: 1,
  },

  // G. Technology & AI (6)
  {
    id: 'software_company',
    sectorId: 'tech',
    name: 'Software Company',
    description: 'Enterprise systems replicated globally with near-zero unit cost.',
    costMant: 2.5, costExp: 10, revMant: 4.5, revExp: 9, margin: 0.82, baseCapacity: 20,
  },
  {
    id: 'saas_platform',
    sectorId: 'tech',
    name: 'SaaS Platform',
    description: 'Recurring global subscriptions anchoring compounding digital revenue.',
    costMant: 1.1, costExp: 12, revMant: 2, revExp: 11, margin: 0.84, baseCapacity: 20,
    unlockPrev: 'software_company', unlockPrevLevel: 1,
  },
  {
    id: 'cloud_computing',
    sectorId: 'tech',
    name: 'Cloud Computing',
    description: 'Hyperscale compute fabric hosting mission-critical world infrastructure.',
    costMant: 4.8, costExp: 13, revMant: 8.8, revExp: 12, margin: 0.84, baseCapacity: 20,
    unlockPrev: 'saas_platform', unlockPrevLevel: 1,
  },
  {
    id: 'data_center',
    sectorId: 'tech',
    name: 'Data Center',
    description: 'Cryogenically cooled compute campuses executing exaflop workloads.',
    costMant: 2.2, costExp: 15, revMant: 4, revExp: 14, margin: 0.83, baseCapacity: 25,
    unlockPrev: 'cloud_computing', unlockPrevLevel: 1,
  },
  {
    id: 'artificial_intelligence',
    sectorId: 'tech',
    name: 'Artificial Intelligence',
    description: 'Autonomous optimization networks redesigning every corporate process.',
    costMant: 1, costExp: 17, revMant: 2, revExp: 16, margin: 0.86, baseCapacity: 25,
    unlockPrev: 'data_center', unlockPrevLevel: 1,
  },
  {
    id: 'quantum_computing',
    sectorId: 'tech',
    name: 'Quantum Computing',
    description: 'Fault-tolerant logical qubit clusters unlocking exponential synthesis.',
    costMant: 5, costExp: 18, revMant: 1.1, revExp: 18, margin: 0.88, baseCapacity: 25,
    unlockPrev: 'artificial_intelligence', unlockPrevLevel: 1,
  },

  // I. Healthcare & Biotechnology (6)
  {
    id: 'clinic',
    sectorId: 'healthcare',
    name: 'Clinic',
    description: 'Precision diagnostic networks elevating community longevity.',
    costMant: 1.2, costExp: 13, revMant: 2.4, revExp: 12, margin: 0.78, baseCapacity: 20,
  },
  {
    id: 'hospital',
    sectorId: 'healthcare',
    name: 'Hospital',
    description: 'Tertiary surgical centers combining robotics and specialist care.',
    costMant: 6, costExp: 14, revMant: 1.2, revExp: 14, margin: 0.79, baseCapacity: 20,
    unlockPrev: 'clinic', unlockPrevLevel: 1,
  },
  {
    id: 'pharmaceutical_company',
    sectorId: 'healthcare',
    name: 'Pharmaceutical Company',
    description: 'Global therapeutic pipelines licensed across sovereign health systems.',
    costMant: 3.2, costExp: 16, revMant: 6.4, revExp: 15, margin: 0.82, baseCapacity: 20,
    unlockPrev: 'hospital', unlockPrevLevel: 1,
  },
  {
    id: 'medical_laboratory',
    sectorId: 'healthcare',
    name: 'Medical Laboratory',
    description: 'Automated pathology and molecular sequencing complexes.',
    costMant: 1.8, costExp: 18, revMant: 3.6, revExp: 17, margin: 0.83, baseCapacity: 25,
    unlockPrev: 'pharmaceutical_company', unlockPrevLevel: 1,
  },
  {
    id: 'biotechnology',
    sectorId: 'frontier_biotech',
    progressionSectorId: 'healthcare',
    name: 'Biotechnology',
    description: 'Cellular engineering and longevity therapies redefining human output.',
    costMant: 9, costExp: 19, revMant: 1.9, revExp: 19, margin: 0.85, baseCapacity: 25,
    unlockPrev: 'medical_laboratory', unlockPrevLevel: 1,
  },
  {
    id: 'advanced_research_center',
    sectorId: 'frontier_biotech',
    progressionSectorId: 'healthcare',
    name: 'Advanced Research Center',
    description: 'Bioscience institutes pioneering programmable biological resilience.',
    costMant: 5, costExp: 21, revMant: 1.2, revExp: 21, margin: 0.87, baseCapacity: 25,
    unlockPrev: 'biotechnology', unlockPrevLevel: 1,
  },

  // J. Aerospace & Space Industry (6)
  {
    id: 'aerospace_manufacturing',
    sectorId: 'aerospace',
    name: 'Aerospace Manufacturing',
    description: 'Hypersonic airframes and reusable orbital boosters built at scale.',
    costMant: 2.5, costExp: 16, revMant: 6, revExp: 15, margin: 0.81, baseCapacity: 20,
  },
  {
    id: 'satellite_company',
    sectorId: 'aerospace',
    name: 'Satellite Company',
    description: 'Constellations providing global telemetry, timing, and comms.',
    costMant: 1.5, costExp: 18, revMant: 3.8, revExp: 17, margin: 0.84, baseCapacity: 20,
    unlockPrev: 'aerospace_manufacturing', unlockPrevLevel: 1,
  },
  {
    id: 'space_launch_company',
    sectorId: 'aerospace',
    name: 'Space Launch Company',
    description: 'Heavy-lift spaceports turning orbital transit into scheduled freight.',
    costMant: 9, costExp: 19, revMant: 2.5, revExp: 19, margin: 0.84, baseCapacity: 20,
    unlockPrev: 'satellite_company', unlockPrevLevel: 1,
  },
  {
    id: 'orbital_infrastructure',
    sectorId: 'aerospace',
    name: 'Orbital Infrastructure',
    description: 'Zero-gravity foundries and solar collector rings above Earth.',
    costMant: 6, costExp: 21, revMant: 1.8, revExp: 21, margin: 0.86, baseCapacity: 25,
    unlockPrev: 'space_launch_company', unlockPrevLevel: 1,
  },
  {
    id: 'space_logistics',
    sectorId: 'aerospace',
    name: 'Space Logistics',
    description: 'Cislunar tug fleets routing asteroid minerals to orbital docks.',
    costMant: 4.5, costExp: 23, revMant: 1.6, revExp: 23, margin: 0.88, baseCapacity: 25,
    unlockPrev: 'orbital_infrastructure', unlockPrevLevel: 1,
  },
  {
    id: 'interplanetary_infrastructure',
    sectorId: 'aerospace',
    name: 'Interplanetary Infrastructure',
    description: 'Solar-system scale extraction and dyson-swarm economic corridors.',
    costMant: 4, costExp: 25, revMant: 2, revExp: 25, margin: 0.9, baseCapacity: 30,
    unlockPrev: 'space_logistics', unlockPrevLevel: 1,
  },

  // === PDF-EXPANSION SUB-SECTORS ACROSS CORE 10 SECTORS ===

  // Food & Agriculture (ISIC A-01 & I-56)
  {
    id: 'agri_plantation',
    sectorId: 'food',
    name: 'Agri-Food Plantation (A-01)',
    description: 'High-survival primary agriculture & food security estates (85.4% yr-1 survival benchmark, thin raw commodity margin).',
    costMant: 2.2, costExp: 3, revMant: 3.1, revExp: 2, margin: 0.48, baseCapacity: 25,
    unlockPrev: 'bakery', unlockPrevLevel: 1,
  },
  {
    id: 'cloud_kitchen',
    sectorId: 'food',
    name: 'Cloud Kitchen Network (I-56)',
    description: 'Delivery-only virtual dining kitchens scaling multiple culinary brands from shared urban hubs.',
    costMant: 5.5, costExp: 3, revMant: 6.8, revExp: 2, margin: 0.68, baseCapacity: 25,
    unlockPrev: 'fast_food_chain', unlockPrevLevel: 1,
  },

  // Retail & Commerce (ISIC G-45 Vehicle Sales #3 Global Revenue & Franchise USD 3.39T)
  {
    id: 'auto_dealership',
    sectorId: 'retail',
    name: 'Automotive Dealership (G-45)',
    description: 'High-ticket vehicle retail & servicing — #3 largest global revenue sub-industry (USD 5.3T).',
    costMant: 3.5, costExp: 5, revMant: 4.9, revExp: 4, margin: 0.56, baseCapacity: 20,
    unlockPrev: 'department_store', unlockPrevLevel: 1,
  },
  {
    id: 'franchise_network',
    sectorId: 'retail',
    name: 'Franchise System (USD 3.39T)',
    description: 'Repeatable licensing playbook scaling standardized outlets with lower execution variance.',
    costMant: 4.2, costExp: 6, revMant: 6.2, revExp: 5, margin: 0.72, baseCapacity: 25,
    unlockPrev: 'ecommerce', unlockPrevLevel: 1,
  },

  // Manufacturing (ISIC C-21 Pharma Plant & C-301 Shipyard)
  {
    id: 'pharma_plant',
    sectorId: 'manufacturing',
    name: 'Pharmaceutical Plant (C-21)',
    description: 'Dedicated GMP drug fabrication separated from clinical delivery (Q-86) per ISIC methodology.',
    costMant: 3.8, costExp: 7, revMant: 5.4, revExp: 6, margin: 0.68, baseCapacity: 20,
    unlockPrev: 'electronics_factory', unlockPrevLevel: 1,
  },
  {
    id: 'shipyard_maritime',
    sectorId: 'manufacturing',
    name: 'Shipyard & Marine Mfg (C-301)',
    description: 'Heavy maritime vessel fabrication anchoring oligopolistic naval and cargo fleets.',
    costMant: 4.0, costExp: 9, revMant: 5.6, revExp: 8, margin: 0.71, baseCapacity: 20,
    unlockPrev: 'heavy_industry', unlockPrevLevel: 1,
  },

  // Logistics (ISIC H-5011 Cruise & H-52 Intermodal Port Terminal)
  {
    id: 'freight_forwarder',
    sectorId: 'logistics',
    name: 'Freight Forwarding & Multimodal Logistics',
    description: 'Shipment coordination, carrier procurement, consolidation, documentation and multimodal forwarding without owning carrier capacity.',
    costMant: 2.8, costExp: 8, revMant: 4.4, revExp: 7, margin: 0.74, baseCapacity: 25,
    unlockPrev: 'trucking_company', unlockPrevLevel: 1,
  },
  {
    id: 'cruise_line',
    sectorId: 'logistics',
    name: 'Cruise Line Fleet (H-5011)',
    description: 'Capital-intensive passenger maritime resorts operating under concentrated global oligopoly.',
    costMant: 5.4, costExp: 9, revMant: 7.2, revExp: 8, margin: 0.7, baseCapacity: 20,
    unlockPrev: 'shipping_company', unlockPrevLevel: 1,
  },

  // Real Estate & Construction (ISIC F-41-43 vs L-68 split)
  {
    id: 'construction_contractor',
    sectorId: 'realestate',
    name: 'Civil Construction (F-41–43)',
    description: 'Core engineering & building contracting (~12% EU firms, climate adaptation & maintenance anchor).',
    costMant: 2.0, costExp: 5, revMant: 3.1, revExp: 4, margin: 0.58, baseCapacity: 25,
    unlockPrev: 'residential_property', unlockPrevLevel: 1,
  },
  {
    id: 'property_brokerage',
    sectorId: 'realestate',
    name: 'Property Mgmt SPV (L-68)',
    description: 'Commercial real estate holdings & leasing — #1 global formal entities (8.68M) at 37.12% EU gross margin.',
    costMant: 3.4, costExp: 7, revMant: 6.2, revExp: 6, margin: 0.79, baseCapacity: 25,
    unlockPrev: 'commercial_building', unlockPrevLevel: 1,
  },

  // Finance (ISIC K-66221 Agent, K-66222 Broker/PAJK Rp 5B wall, K-65 Pension Funds)
  {
    id: 'insurance_agent',
    sectorId: 'finance',
    name: 'Insurance Agent (K-66221)',
    description: 'Only legal asset-light distribution path into insurance commissions without underwriting risk.',
    costMant: 1.8, costExp: 6, revMant: 3.0, revExp: 5, margin: 0.76, baseCapacity: 25,
    unlockPrev: 'banking', unlockPrevLevel: 1,
  },
  {
    id: 'insurance_broker',
    sectorId: 'finance',
    name: 'Insurance Broker / PAJK (K-66222)',
    description: 'Regulated brokerage (RI paid-up capital Rp 5B broker / Rp 500M PAJK; 27–35% global EBITDA).',
    costMant: 3.6, costExp: 8, revMant: 6.5, revExp: 7, margin: 0.8, baseCapacity: 25,
    unlockPrev: 'insurance_agent', unlockPrevLevel: 1,
  },
  {
    id: 'pension_fund',
    sectorId: 'finance',
    name: 'Pension Fund Trust (K-65)',
    description: 'Long-horizon institutional retirement pools — #4 largest global revenue category (USD 5.2T).',
    costMant: 4.5, costExp: 11, revMant: 8.6, revExp: 10, margin: 0.84, baseCapacity: 25,
    unlockPrev: 'investment_management', unlockPrevLevel: 1,
  },

  // Tech & AI (KBLI 2025 J/K split: 62019 Custom Dev, 63122 Marketplace, J-59 Streaming)
  {
    id: 'custom_dev_studio',
    sectorId: 'tech',
    name: 'Custom Dev Studio (K-62019)',
    description: 'Client-specific IT projects billed by engineer hours (~9.9% EBITDA — avoid misclassifying as SaaS 58200).',
    costMant: 1.8, costExp: 9, revMant: 2.8, revExp: 8, margin: 0.62, baseCapacity: 25,
    unlockPrev: 'software_company', unlockPrevLevel: 1,
  },
  {
    id: 'vertical_marketplace',
    sectorId: 'tech',
    name: 'Vertical Marketplace (K-63122)',
    description: 'Two-sided transaction platform collecting network fees (peak OTA EBITDA 34.89%, distinct from retail 4791).',
    costMant: 3.2, costExp: 12, revMant: 6.8, revExp: 11, margin: 0.84, baseCapacity: 25,
    unlockPrev: 'saas_platform', unlockPrevLevel: 1,
  },
  {
    id: 'subscription_media',
    sectorId: 'education_media',
    progressionSectorId: 'tech',
    name: 'Digital Streaming & IP (J-59)',
    description: 'KBLI 2025 Category J content & subscription broadcasting reaching 78% of connected adults.',
    costMant: 4.2, costExp: 14, revMant: 8.1, revExp: 13, margin: 0.81, baseCapacity: 25,
    unlockPrev: 'cloud_computing', unlockPrevLevel: 1,
  },

  // === NEW SECTOR 11: PROFESSIONAL & ADVISORY (ISIC M -> KBLI 2025 N) ===
  {
    id: 'management_consulting',
    sectorId: 'professional',
    name: 'Boutique Consulting (M-70209)',
    description: '#2 global formal entities (2.95M) — Tier 3A asset-light retainer engine funding SaaS without debt.',
    costMant: 2.4, costExp: 3, revMant: 4.2, revExp: 2, margin: 0.66, baseCapacity: 25,
  },
  {
    id: 'accounting_cas',
    sectorId: 'professional',
    name: 'Accounting & CAS (M-69201)',
    description: '#3 global formal entities (1.39M) — sticky recurring compliance & advisory (20–30% EBITDA).',
    costMant: 4.8, costExp: 3, revMant: 8.4, revExp: 2, margin: 0.72, baseCapacity: 25,
    unlockPrev: 'management_consulting', unlockPrevLevel: 1,
  },
  {
    id: 'digital_agency',
    sectorId: 'professional',
    name: 'Digital Retainer Agency (M-73100)',
    description: 'Outcome-based performance marketing retainers (50–60% gross margin, requires AI workflow automation).',
    costMant: 1.6, costExp: 4, revMant: 2.9, revExp: 3, margin: 0.64, baseCapacity: 25,
    unlockPrev: 'accounting_cas', unlockPrevLevel: 1,
  },
  {
    id: 'engineering_services',
    sectorId: 'professional',
    name: 'Engineering & Arch (M-71)',
    description: '#4 global formal entities (1.09M) — technical design & industrial liability sign-off.',
    costMant: 4.2, costExp: 5, revMant: 7.4, revExp: 4, margin: 0.71, baseCapacity: 25,
    unlockPrev: 'digital_agency', unlockPrevLevel: 1,
  },
  {
    id: 'scientific_rd_lab',
    sectorId: 'professional',
    name: 'Deep Science Advisory (M-72)',
    description: 'Liability-bearing scientific R&D & frontier compliance anchoring long-horizon Tier 4 trust.',
    costMant: 8.5, costExp: 6, revMant: 1.6, revExp: 6, margin: 0.78, baseCapacity: 25,
    unlockPrev: 'engineering_services', unlockPrevLevel: 1,
  },

  // === NEW SECTOR 12: ADMIN, BPO & SERVICES (ISIC N / S -> KBLI 2025 O / T) ===
  {
    id: 'personal_care_services',
    sectorId: 'services',
    name: 'Wellness & Local Craft (S-96)',
    description: 'Salons, laundry, repair & personal care — low-barrier micro-enterprise cash flow with human craft durability.',
    costMant: 1.2, costExp: 2, revMant: 2.2, revExp: 1, margin: 0.58, baseCapacity: 25,
  },
  {
    id: 'travel_agency_ota',
    sectorId: 'services',
    name: 'Travel Agency & OTA (N-79)',
    description: '#9 global formal entities (481k) — booking & tourism orchestration distinct from transport H.',
    costMant: 3.5, costExp: 3, revMant: 5.8, revExp: 2, margin: 0.62, baseCapacity: 25,
    unlockPrev: 'personal_care_services', unlockPrevLevel: 1,
  },
  {
    id: 'staffing_outsourcing',
    sectorId: 'services',
    name: 'Staffing & Payroll (N-78200)',
    description: 'High-volume labor supply (#6 global workforce, 9.74M) — beware thin 0.5–5.5% margin & payroll DSO trap.',
    costMant: 8.0, costExp: 3, revMant: 1.2, revExp: 3, margin: 0.48, baseCapacity: 30,
    unlockPrev: 'travel_agency_ota', unlockPrevLevel: 1,
  },
  {
    id: 'bpo_call_center',
    sectorId: 'services',
    name: 'BPO & Contact Center (N-82200)',
    description: 'Managed customer operations under AI compression (−8.10% incremental EBITA) demanding automation pivots.',
    costMant: 2.4, costExp: 4, revMant: 3.8, revExp: 3, margin: 0.56, baseCapacity: 25,
    unlockPrev: 'staffing_outsourcing', unlockPrevLevel: 1,
  },
  {
    id: 'executive_search',
    sectorId: 'services',
    name: 'Executive Search (N-78101)',
    description: 'Specialized C-suite recruiting delivering far stronger margins (6.6–13.1%) than volume staffing.',
    costMant: 5.5, costExp: 5, revMant: 9.8, revExp: 4, margin: 0.72, baseCapacity: 25,
    unlockPrev: 'bpo_call_center', unlockPrevLevel: 1,
  },

  // === NEW SECTOR 13: WATER, WASTE & CIRCULARITY (ISIC E, Div 36-39) ===
  {
    id: 'clean_water_utility',
    sectorId: 'utilities',
    name: 'Clean Water Utility (E-36)',
    description: 'Municipal potable water treatment & distribution — essential biological monopoly.',
    costMant: 3.6, costExp: 6, revMant: 6.4, revExp: 5, margin: 0.72, baseCapacity: 25,
  },
  {
    id: 'wastewater_ipal',
    sectorId: 'utilities',
    name: 'Wastewater & IPAL (E-37)',
    description: 'Industrial effluent processing & sanitation infrastructure ensuring regulatory continuity.',
    costMant: 8.2, costExp: 7, revMant: 1.5, revExp: 7, margin: 0.75, baseCapacity: 25,
    unlockPrev: 'clean_water_utility', unlockPrevLevel: 1,
  },
  {
    id: 'waste_recycling',
    sectorId: 'utilities',
    name: 'Circular Recycling Hub (E-38)',
    description: 'Critical mineral recovery & circular atom management rising from Tier 2 toward Tier 4.',
    costMant: 2.6, costExp: 9, revMant: 4.8, revExp: 8, margin: 0.79, baseCapacity: 25,
    unlockPrev: 'wastewater_ipal', unlockPrevLevel: 1,
  },
  {
    id: 'land_remediation',
    sectorId: 'utilities',
    name: 'Land & Air Remediation (E-39)',
    description: 'Environmental entropy reversal & biosphere restoration — #1 scarcity riser into 2050+.',
    costMant: 7.4, costExp: 10, revMant: 1.4, revExp: 10, margin: 0.82, baseCapacity: 25,
    unlockPrev: 'waste_recycling', unlockPrevLevel: 1,
  },

  // === NEW SECTOR 14: EDUCATION, MEDIA & CULTURE (ISIC P / R) ===
  {
    id: 'creator_studio',
    sectorId: 'education_media',
    name: 'Creator Media Studio (R/J)',
    description: 'Content production & digital commerce (USD 310–323B market; extreme Power Law skew for solo entrants).',
    costMant: 1.8, costExp: 3, revMant: 3.1, revExp: 2, margin: 0.65, baseCapacity: 25,
  },
  {
    id: 'live_events_mice',
    sectorId: 'education_media',
    name: 'Live Events & MICE (R-90/N-82)',
    description: 'Authentic in-person concerts, summits & cultural venues appreciating as synthetic media commoditizes.',
    costMant: 4.5, costExp: 4, revMant: 7.6, revExp: 3, margin: 0.7, baseCapacity: 25,
    unlockPrev: 'creator_studio', unlockPrevLevel: 1,
  },
  {
    id: 'vocational_academy',
    sectorId: 'education_media',
    name: 'Vocational Cohort Academy (P-85)',
    description: 'Applied skill training & mentoring cohorts converting static knowledge into verifiable capability.',
    costMant: 2.2, costExp: 5, revMant: 4.1, revExp: 4, margin: 0.72, baseCapacity: 25,
    unlockPrev: 'live_events_mice', unlockPrevLevel: 1,
  },
  {
    id: 'university_research',
    sectorId: 'education_media',
    name: 'Research University (P-854)',
    description: 'Endowed higher-education & science campuses fueling elite talent pipelines across the empire.',
    costMant: 6.0, costExp: 6, revMant: 1.2, revExp: 6, margin: 0.77, baseCapacity: 25,
    unlockPrev: 'vocational_academy', unlockPrevLevel: 1,
  },
];

const sectorTierCounters = new Map<SectorId, number>();

export const BUSINESSES: ReadonlyArray<BusinessDef> = RAW_BUSINESSES.map((spec) => {
  const progressionSectorId = spec.progressionSectorId ?? spec.sectorId;
  const tierIdx = sectorTierCounters.get(progressionSectorId) ?? 0;
  sectorTierCounters.set(progressionSectorId, tierIdx + 1);

  const baseCost = { m: spec.costMant, e: spec.costExp };
  const baseRevenue = { m: spec.revMant, e: spec.revExp };
  const expenseFraction = Math.max(0.05, 1 - spec.margin);
  const baseExpenses = { m: spec.revMant * expenseFraction, e: spec.revExp };
  const baseAssetValue = { m: spec.costMant * 1.15, e: spec.costExp };
  const baseBranchCost = { m: spec.costMant * 8, e: spec.costExp };
  const levelCostBase = { m: spec.costMant * 4, e: spec.costExp };

  const progressionReqTarget =
    spec.sectorId === 'frontier_biotech' ? 'life_sciences' : progressionSectorId;

  // Meaningful tiered progression inside each sector (eliminates blind "buy 1 to unlock everything")
  const unlockRequirements = spec.unlockPrev
    ? tierIdx === 1
      ? [
          { type: 'business_owned' as const, targetId: spec.unlockPrev, value: 3 },
          { type: 'business_level' as const, targetId: spec.unlockPrev, value: 2 },
        ]
      : tierIdx === 2
        ? [
            { type: 'business_owned' as const, targetId: spec.unlockPrev, value: 4 },
            { type: 'business_level' as const, targetId: spec.unlockPrev, value: 2 },
          ]
        : tierIdx === 3
          ? [
              { type: 'business_owned' as const, targetId: spec.unlockPrev, value: 5 },
              { type: 'business_level' as const, targetId: spec.unlockPrev, value: 3 },
            ]
          : tierIdx === 4
            ? [
                { type: 'business_owned' as const, targetId: spec.unlockPrev, value: 5 },
                { type: 'business_level' as const, targetId: spec.unlockPrev, value: 3 },
                { type: 'sector_owned_count' as const, targetId: progressionReqTarget, value: 4 },
              ]
            : [
                { type: 'business_owned' as const, targetId: spec.unlockPrev, value: 5 },
                { type: 'business_level' as const, targetId: spec.unlockPrev, value: 4 },
                { type: 'industry_level' as const, targetId: progressionReqTarget, value: 15 },
              ]
    : [];

  return {
    id: spec.id,
    sectorId: spec.sectorId,
    name: spec.name,
    description: spec.description,
    baseCost,
    costGrowth: spec.growth ?? 1.15,
    baseRevenue,
    baseExpenses,
    baseAssetValue,
    baseBranchCost,
    branchCostGrowth: 2.35,
    levelCostBase,
    levelCostGrowth: 1.9,
    baseCapacity: spec.baseCapacity ?? 20,
    unlockRequirements,
  };
});

export const BUSINESS_MAP: Record<string, BusinessDef> = BUSINESSES.reduce(
  (acc, b) => {
    acc[b.id] = b;
    return acc;
  },
  {} as Record<string, BusinessDef>
);

export function getBusinessesBySector(sectorId: SectorId): BusinessDef[] {
  return BUSINESSES.filter((b) => b.sectorId === sectorId);
}
