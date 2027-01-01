import { fromNumber, pow10 } from '../bigNum';
import type { UpgradeDef } from '../types';

/**
 * Deterministic 4-Category Upgrade Tree:
 * 1. Business Upgrade   — enhances specific companies or core click output
 * 2. Corporate Upgrade  — enhances entire industry sectors
 * 3. Global Upgrade     — enhances the entire conglomerate
 * 4. Cosmic Upgrade     — unlocks ultra-late exponential & post-Vigintillion scaling
 *
 * Every prerequisite uses strict AND logic evaluated centrally by requirements.ts.
 */
export const UPGRADES: ReadonlyArray<UpgradeDef> = [
  // ======================== BUSINESS UPGRADES ========================
  {
    id: 'click_polished_ledger',
    name: 'Double-Entry Ledger',
    description: 'Eliminate cash leakage and double revenue captured per manual click.',
    category: 'business',
    cost: fromNumber(250),
    requirements: [{ type: 'total_clicks', value: 10, label: 'Manual clicks' }],
    effect: { type: 'click_mult', value: 2 },
    effectSummary: '2x Click Income',
  },
  {
    id: 'restaurant_signature_menu',
    name: 'Signature Tasting Menu',
    description: 'Refine culinary positioning to double Restaurant revenue per second.',
    category: 'business',
    cost: fromNumber(120000),
    requirements: [
      { type: 'business_owned', targetId: 'restaurant', value: 3, label: 'Restaurant units' },
    ],
    effect: { type: 'business_revenue_mult', businessId: 'restaurant', value: 2 },
    effectSummary: '2x Restaurant Revenue',
  },
  {
    id: 'click_private_capital',
    name: 'Private Syndicate Desk',
    description: 'Add +10 base capital to every manual click and unlock stronger compounding.',
    category: 'business',
    cost: fromNumber(2500),
    requirements: [
      { type: 'previous_upgrade', targetId: 'click_polished_ledger', value: 1 },
      { type: 'total_clicks', value: 30, label: 'Manual clicks' },
    ],
    effect: { type: 'click_flat', value: fromNumber(10) },
    effectSummary: '+10 Base Click Income',
  },
  {
    id: 'auto_executive_assistant',
    name: 'Executive Auto-Delegation',
    description: 'Unlock optional automated core generation running at 2 clicks per second.',
    category: 'business',
    cost: fromNumber(45000),
    requirements: [
      { type: 'business_owned', targetId: 'restaurant', value: 5, label: 'Restaurant units' },
      { type: 'total_clicks', value: 45, label: 'Manual clicks' },
    ],
    effect: { type: 'unlock_auto_clicker', clicksPerSecond: 2 },
    effectSummary: 'Auto Core: 2 clicks/sec',
  },
  {
    id: 'coffee_direct_trade',
    name: 'Direct-Trade Roasters',
    description: 'Cut Coffee Shop operating expenses by 25% through direct farm sourcing.',
    category: 'business',
    cost: fromNumber(180000),
    requirements: [
      { type: 'business_owned', targetId: 'coffee_shop', value: 3, label: 'Coffee Shop units' },
    ],
    effect: { type: 'business_expense_mult', businessId: 'coffee_shop', value: 0.75 },
    effectSummary: '-25% Coffee Shop Expenses',
  },
  {
    id: 'restaurant_michelin_standard',
    name: 'Flagship Service Protocol',
    description: 'Scale Restaurant table turns and ticket average for 3x revenue.',
    category: 'business',
    cost: fromNumber(450000),
    requirements: [
      { type: 'previous_upgrade', targetId: 'restaurant_signature_menu', value: 1 },
      { type: 'business_level', targetId: 'restaurant', value: 3, label: 'Restaurant level' },
    ],
    effect: { type: 'business_revenue_mult', businessId: 'restaurant', value: 3 },
    effectSummary: '3x Restaurant Revenue',
  },
  {
    id: 'supermarket_cold_chain',
    name: 'Integrated Cold Chain',
    description: 'Multiply Supermarket revenue by 2.5x and preserve inventory freshness.',
    category: 'business',
    cost: fromNumber(350000),
    requirements: [
      { type: 'business_owned', targetId: 'supermarket', value: 3, label: 'Supermarket units' },
    ],
    effect: { type: 'business_revenue_mult', businessId: 'supermarket', value: 2.5 },
    effectSummary: '2.5x Supermarket Revenue',
  },
  {
    id: 'auto_algorithmic_desk',
    name: 'Algorithmic Core Desk',
    description: 'Boost automated core generation speed to 6 clicks per second.',
    category: 'business',
    cost: fromNumber(350000),
    requirements: [
      { type: 'previous_upgrade', targetId: 'auto_executive_assistant', value: 1 },
      { type: 'sector_count', value: 2, label: 'Active sectors' },
    ],
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 6 },
    effectSummary: 'Auto Core: 6 clicks/sec',
  },
  {
    id: 'click_sovereign_leverage',
    name: 'Sovereign Margin Desk',
    description: 'Multiply every manual and automated core click by 8x.',
    category: 'business',
    cost: fromNumber(750000),
    requirements: [
      { type: 'previous_upgrade', targetId: 'click_private_capital', value: 1 },
      { type: 'total_assets', value: fromNumber(500000), label: 'Total assets' },
    ],
    effect: { type: 'click_mult', value: 8 },
    effectSummary: '8x Click Income',
  },
  {
    id: 'better_production',
    name: 'Better Production',
    description: 'Upgrade assembly line tolerances across Electronics Factories for 3x output.',
    category: 'business',
    cost: fromNumber(18000000),
    requirements: [
      {
        type: 'business_owned',
        targetId: 'electronics_factory',
        value: 3,
        label: 'Electronics Factory units',
      },
      { type: 'sector_unlocked', targetId: 'manufacturing', value: 1 },
    ],
    effect: { type: 'business_revenue_mult', businessId: 'electronics_factory', value: 3 },
    effectSummary: '3x Electronics Factory Revenue',
  },
  {
    id: 'data_center_cryo',
    name: 'Cryogenic Rack Architecture',
    description: 'Quadruple Data Center output with immersion-cooled high-density blades.',
    category: 'business',
    cost: pow10(16),
    requirements: [
      { type: 'business_owned', targetId: 'data_center', value: 3, label: 'Data Center units' },
      { type: 'sector_unlocked', targetId: 'energy', value: 1 },
    ],
    effect: { type: 'business_revenue_mult', businessId: 'data_center', value: 4 },
    effectSummary: '4x Data Center Revenue',
  },

  // ======================== CORPORATE UPGRADES ========================
  {
    id: 'corp_food_supply',
    name: 'Central Culinary Procurement',
    description: 'Unify vendor contracts to double revenue across all Food & Beverage companies.',
    category: 'corporate',
    cost: fromNumber(350000),
    requirements: [
      { type: 'sector_owned_count', targetId: 'food', value: 3, label: 'Food companies owned' },
      { type: 'industry_level', targetId: 'food', value: 5, label: 'Food industry level' },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'food', value: 2 },
    effectSummary: '2x Food & Beverage Revenue',
  },
  {
    id: 'corp_retail_loyalty',
    name: 'Omnichannel Loyalty Engine',
    description: 'Cross-sell shoppers across every Retail & Commerce storefront for 2.5x revenue.',
    category: 'corporate',
    cost: fromNumber(650000),
    requirements: [
      { type: 'sector_owned_count', targetId: 'retail', value: 3, label: 'Retail companies owned' },
      { type: 'industry_level', targetId: 'retail', value: 5, label: 'Retail industry level' },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'retail', value: 2.5 },
    effectSummary: '2.5x Retail Revenue',
  },
  {
    id: 'corp_manufacturing_lean',
    name: 'Lean Six-Sigma Foundries',
    description: 'Streamline tooling changeover to boost Manufacturing revenue 3x.',
    category: 'corporate',
    cost: fromNumber(12000000),
    requirements: [
      {
        type: 'sector_owned_count',
        targetId: 'manufacturing',
        value: 3,
        label: 'Manufacturing companies owned',
      },
      {
        type: 'industry_level',
        targetId: 'manufacturing',
        value: 6,
        label: 'Manufacturing industry level',
      },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'manufacturing', value: 3 },
    effectSummary: '3x Manufacturing Revenue',
  },
  {
    id: 'corp_realestate_reit',
    name: 'Sovereign Property Trust',
    description: 'Refinance building debt to slash Real Estate expenses by 30%.',
    category: 'corporate',
    cost: fromNumber(85000000),
    requirements: [
      {
        type: 'sector_owned_count',
        targetId: 'realestate',
        value: 3,
        label: 'Real Estate companies owned',
      },
      { type: 'total_assets', value: pow10(8), label: 'Total assets' },
    ],
    effect: { type: 'sector_expense_mult', sectorId: 'realestate', value: 0.7 },
    effectSummary: '-30% Real Estate Expenses',
  },
  {
    id: 'corp_energy_microgrid',
    name: 'Autonomous Smart Microgrid',
    description: 'Synchronize solar, wind, and baseload dispatch for 3.5x Energy revenue.',
    category: 'corporate',
    cost: pow10(11),
    requirements: [
      { type: 'sector_owned_count', targetId: 'energy', value: 3, label: 'Energy companies owned' },
      { type: 'industry_level', targetId: 'energy', value: 6, label: 'Energy industry level' },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'energy', value: 3.5 },
    effectSummary: '3.5x Energy Revenue',
  },
  {
    id: 'corp_finance_clearing',
    name: 'Global Clearing Protocol',
    description: 'Compress settlement latency to multiply Finance & Investment revenue by 4x.',
    category: 'corporate',
    cost: pow10(13),
    requirements: [
      {
        type: 'sector_owned_count',
        targetId: 'finance',
        value: 3,
        label: 'Finance companies owned',
      },
      { type: 'industry_level', targetId: 'finance', value: 8, label: 'Finance industry level' },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'finance', value: 4 },
    effectSummary: '4x Finance Revenue',
  },
  {
    id: 'corp_tech_hyperscale',
    name: 'Hyperscale Fabric',
    description: 'Unify cloud and AI clusters to multiply Technology & AI output by 5x.',
    category: 'corporate',
    cost: pow10(17),
    requirements: [
      { type: 'sector_owned_count', targetId: 'tech', value: 3, label: 'Tech companies owned' },
      { type: 'industry_level', targetId: 'tech', value: 8, label: 'Tech industry level' },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'tech', value: 5 },
    effectSummary: '5x Technology & AI Revenue',
  },
  {
    id: 'corp_health_genomics',
    name: 'Programmable Genomics',
    description: 'Automate clinical discovery pipelines for 5x Healthcare & Biotech revenue.',
    category: 'corporate',
    cost: pow10(20),
    requirements: [
      {
        type: 'sector_owned_count',
        targetId: 'life_sciences',
        value: 3,
        label: 'Life Sciences companies owned',
      },
      {
        type: 'industry_level',
        targetId: 'life_sciences',
        value: 8,
        label: 'Life Sciences industry level',
      },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'healthcare', value: 5 },
    effectSummary: '5x Healthcare Revenue',
  },
  {
    id: 'corp_aerospace_reusable',
    name: 'Orbital Drydock Foundry',
    description: 'Build ships in zero-G to multiply Aerospace & Space output by 8x.',
    category: 'corporate',
    cost: pow10(24),
    requirements: [
      {
        type: 'sector_owned_count',
        targetId: 'aerospace',
        value: 3,
        label: 'Aerospace companies owned',
      },
      {
        type: 'industry_level',
        targetId: 'aerospace',
        value: 10,
        label: 'Aerospace industry level',
      },
    ],
    effect: { type: 'sector_revenue_mult', sectorId: 'aerospace', value: 8 },
    effectSummary: '8x Aerospace Revenue',
  },

  // ======================== GLOBAL UPGRADES ========================
  {
    id: 'global_logistics_opt',
    name: 'Global Logistics',
    description: 'Standardize freight routing to reduce operating expenses across all companies by 18%.',
    category: 'global',
    cost: fromNumber(5000000),
    requirements: [
      { type: 'sector_unlocked', targetId: 'logistics', value: 1 },
      { type: 'business_owned', targetId: 'delivery_company', value: 1 },
      { type: 'sector_count', value: 4, label: 'Active sectors' },
    ],
    effect: { type: 'global_expense_mult', value: 0.82 },
    effectSummary: '-18% Global Operating Expenses',
  },
  {
    id: 'global_business_expansion',
    name: 'Global Business Expansion',
    description:
      'Flagship conglomerate charter uniting five sectors, logistics scale, and executive capital.',
    category: 'global',
    cost: fromNumber(25000000),
    requirements: [
      { type: 'sector_count', value: 5, label: 'Active sectors' },
      { type: 'company_count_at_level', value: 3, targetId: '10', label: 'Companies at Level 10+' },
      { type: 'business_owned', targetId: 'delivery_company', value: 1, label: 'Logistics Company' },
      { type: 'net_income', value: pow10(6), label: 'Net income / sec' },
      { type: 'total_assets', value: pow10(8), label: 'Total assets' },
    ],
    effect: { type: 'global_revenue_mult', value: 3 },
    effectSummary: '3x Global Revenue',
  },
  {
    id: 'financial_optimization',
    name: 'Financial Optimization',
    description: 'Institutional treasury routing multiplies total capital efficiency and net yield.',
    category: 'global',
    cost: pow10(10),
    requirements: [
      { type: 'previous_upgrade', targetId: 'global_business_expansion', value: 1 },
      { type: 'sector_unlocked', targetId: 'finance', value: 1 },
      { type: 'total_assets', value: pow10(10), label: 'Total assets' },
    ],
    effect: { type: 'global_revenue_mult', value: 4 },
    effectSummary: '4x Global Revenue',
  },
  {
    id: 'global_synergy_charter',
    name: 'Cross-Sector Synergy Charter',
    description: 'Double the economic impact of every DAG inter-sector synergy bonus.',
    category: 'global',
    cost: pow10(12),
    requirements: [
      { type: 'sector_count', value: 7, label: 'Active sectors' },
      { type: 'previous_upgrade', targetId: 'financial_optimization', value: 1 },
    ],
    effect: { type: 'synergy_power_mult', value: 2 },
    effectSummary: '2x All DAG Synergy Bonuses',
  },
  {
    id: 'global_capacity_directive',
    name: 'Modular Expansion Mandate',
    description: 'Raise operating capacity limits by 75% across every business and branch.',
    category: 'global',
    cost: pow10(14),
    requirements: [
      { type: 'sector_unlocked', targetId: 'realestate', value: 1 },
      { type: 'sector_unlocked', targetId: 'energy', value: 1 },
      { type: 'net_income', value: pow10(11), label: 'Net income / sec' },
    ],
    effect: { type: 'global_capacity_mult', value: 1.75 },
    effectSummary: '+75% Global Operating Capacity',
  },
  {
    id: 'ai_automation',
    name: 'AI Automation',
    description: 'Deploy autonomous corporate intelligence across all industries for 8x productivity.',
    category: 'global',
    cost: pow10(18),
    requirements: [
      { type: 'sector_unlocked', targetId: 'tech', value: 1 },
      {
        type: 'business_owned',
        targetId: 'artificial_intelligence',
        value: 1,
        label: 'Artificial Intelligence',
      },
      { type: 'net_income', value: pow10(15), label: 'Net income / sec' },
    ],
    effect: { type: 'global_revenue_mult', value: 8 },
    effectSummary: '8x Global Revenue',
  },
  {
    id: 'auto_quantum_core',
    name: 'Autonomous Holding Core',
    description: 'Accelerate automated core clicks to 20 per second.',
    category: 'global',
    cost: pow10(19),
    requirements: [
      { type: 'previous_upgrade', targetId: 'auto_algorithmic_desk', value: 1 },
      { type: 'previous_upgrade', targetId: 'ai_automation', value: 1 },
    ],
    effect: { type: 'auto_clicker_speed', clicksPerSecond: 20 },
    effectSummary: 'Auto Core: 20 clicks/sec',
  },
  {
    id: 'global_zero_overhead',
    name: 'Zero-Friction Operations',
    description: 'Automate compliance and logistics settlement to cut global expenses 25%.',
    category: 'global',
    cost: pow10(22),
    requirements: [
      { type: 'previous_upgrade', targetId: 'global_logistics_opt', value: 1 },
      { type: 'sector_count', value: 9, label: 'Active sectors' },
    ],
    effect: { type: 'global_expense_mult', value: 0.75 },
    effectSummary: '-25% Global Operating Expenses',
  },

  // ======================== COSMIC UPGRADES ========================
  {
    id: 'quantum_infrastructure',
    name: 'Quantum Infrastructure',
    description: 'Unify a broad sector portfolio under coherent quantum orchestration for 25x output.',
    category: 'cosmic',
    cost: pow10(27),
    requirements: [
      { type: 'sector_count', value: 10, label: '10 active sectors' },
      { type: 'business_owned', targetId: 'quantum_computing', value: 1 },
      { type: 'previous_upgrade', targetId: 'ai_automation', value: 1 },
    ],
    effect: { type: 'global_revenue_mult', value: 25 },
    effectSummary: '25x Global Revenue',
  },
  {
    id: 'cosmic_orbital_grid',
    name: 'Helios Orbital Power Grid',
    description: 'Channel beamed solar energy to multiply all conglomerate revenue by 100x.',
    category: 'cosmic',
    cost: pow10(34),
    requirements: [
      { type: 'previous_upgrade', targetId: 'quantum_infrastructure', value: 1 },
      { type: 'business_owned', targetId: 'orbital_infrastructure', value: 5 },
      { type: 'total_assets', value: pow10(33), label: 'Total assets (1 Dc)' },
    ],
    effect: { type: 'global_revenue_mult', value: 100 },
    effectSummary: '100x Global Revenue',
  },
  {
    id: 'cosmic_interplanetary_trade',
    name: 'Interplanetary Trade Compact',
    description: 'Link planetary economies across solar corridors for 1,000x revenue.',
    category: 'cosmic',
    cost: pow10(45),
    requirements: [
      { type: 'previous_upgrade', targetId: 'cosmic_orbital_grid', value: 1 },
      { type: 'business_owned', targetId: 'interplanetary_infrastructure', value: 5 },
      { type: 'lifetime_earned', value: pow10(45), label: 'Lifetime earned (1 Qad)' },
    ],
    effect: { type: 'global_revenue_mult', value: 1000 },
    effectSummary: '1,000x Global Revenue',
  },
  {
    id: 'cosmic_vigintillion_engine',
    name: 'Vigintillion Singularity',
    description: 'Transcend classical corporate limits to multiply empire output by 10,000x.',
    category: 'cosmic',
    cost: pow10(60),
    requirements: [
      { type: 'previous_upgrade', targetId: 'cosmic_interplanetary_trade', value: 1 },
      { type: 'total_assets', value: pow10(58), label: 'Total assets' },
    ],
    effect: { type: 'global_revenue_mult', value: 10000 },
    effectSummary: '10,000x Global Revenue',
  },
  {
    id: 'cosmic_beyond_infinity',
    name: 'Post-Vigintillion Continuum',
    description: 'Transcend corporate scale limits and multiply empire output by 1,000,000x toward Googol.',
    category: 'cosmic',
    cost: pow10(75),
    requirements: [
      { type: 'previous_upgrade', targetId: 'cosmic_vigintillion_engine', value: 1 },
      { type: 'lifetime_earned', value: pow10(63), label: 'Reached Vigintillion (1e63)' },
    ],
    effect: { type: 'global_revenue_mult', value: 1e6 },
    effectSummary: '1,000,000x Global Revenue',
  },
  {
    id: 'cosmic_googol_anchor',
    name: 'Googol Sovereign Horizon',
    description: 'Anchor infinite wealth scaling beyond 10^100 with a 10^9x multiplier.',
    category: 'cosmic',
    cost: pow10(102),
    requirements: [
      { type: 'previous_upgrade', targetId: 'cosmic_beyond_infinity', value: 1 },
      { type: 'lifetime_earned', value: pow10(100), label: 'Reached Googol (1e100)' },
    ],
    effect: { type: 'global_revenue_mult', value: 1e9 },
    effectSummary: '1e9x Global Revenue',
  },
];

export const UPGRADE_MAP: Record<string, UpgradeDef> = UPGRADES.reduce(
  (acc, u) => {
    acc[u.id] = u;
    return acc;
  },
  {} as Record<string, UpgradeDef>
);
