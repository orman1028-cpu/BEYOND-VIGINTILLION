import { fromNumber, pow10 } from '../bigNum';
import type { ExpansionDef } from '../types';

/**
 * Corporate Expansion Projects:
 * Strategic facilities, distribution networks, sector mastery charters,
 * global corporations, and interplanetary consortia.
 */
export const EXPANSIONS: ReadonlyArray<ExpansionDef> = [
  {
    id: 'exp_regional_hq',
    name: 'Regional Headquarters',
    description: 'Establish a central treasury and executive floor uniting initial holdings.',
    tier: 'facility',
    cost: fromNumber(15000),
    assetValue: fromNumber(25000),
    requirements: [
      { type: 'sector_owned_count', targetId: 'food', value: 2, label: 'Own 2 Food companies' },
      { type: 'total_assets', value: fromNumber(10000), label: 'Total assets' },
    ],
    globalRevenueBonus: 1.35,
    globalExpenseReduction: 0.04,
    capacityBonus: 1.15,
    valuationBonus: 1.1,
    effectSummary: '1.35x Rev · -4% Exp · +15% Cap',
  },
  {
    id: 'exp_distribution_corridor',
    name: 'Continental Distribution Grid',
    description: 'Dedicated warehousing and cold-chain corridors spanning core markets.',
    tier: 'distribution',
    cost: fromNumber(450000),
    assetValue: fromNumber(750000),
    requirements: [
      { type: 'sector_count', value: 3, label: 'Active sectors' },
      { type: 'expansion_owned', targetId: 'exp_regional_hq', value: 1 },
    ],
    globalRevenueBonus: 1.6,
    globalExpenseReduction: 0.07,
    capacityBonus: 1.25,
    valuationBonus: 1.18,
    effectSummary: '1.6x Rev · -7% Exp · +25% Cap',
  },
  {
    id: 'exp_sovereign_campus',
    name: 'Sovereign Corporate Campus',
    description: 'Integrated industrial, commercial, and R&D campus anchoring five sectors.',
    tier: 'facility',
    cost: pow10(8),
    assetValue: { m: 1.6, e: 8 },
    requirements: [
      { type: 'sector_count', value: 5, label: 'Active sectors' },
      { type: 'expansion_owned', targetId: 'exp_distribution_corridor', value: 1 },
    ],
    globalRevenueBonus: 2.2,
    globalExpenseReduction: 0.08,
    capacityBonus: 1.4,
    valuationBonus: 1.25,
    effectSummary: '2.2x Rev · -8% Exp · +40% Cap',
  },
  {
    id: 'exp_global_trade_hub',
    name: 'Global Free-Trade Hub',
    description: 'Maritime and aviation super-port harmonizing customs and liquidity worldwide.',
    tier: 'global',
    cost: pow10(11),
    assetValue: { m: 1.8, e: 11 },
    requirements: [
      { type: 'sector_unlocked', targetId: 'finance', value: 1 },
      { type: 'sector_unlocked', targetId: 'energy', value: 1 },
      { type: 'expansion_owned', targetId: 'exp_sovereign_campus', value: 1 },
    ],
    globalRevenueBonus: 3.5,
    globalExpenseReduction: 0.1,
    capacityBonus: 1.5,
    valuationBonus: 1.35,
    effectSummary: '3.5x Rev · -10% Exp · +50% Cap',
  },
  {
    id: 'exp_sector_mastery_charter',
    name: 'Multisector Mastery Charter',
    description: 'Cross-conglomerate governance uniting terrestrial, advisory, utility, and orbital divisions.',
    tier: 'mastery',
    cost: pow10(18),
    assetValue: { m: 2.5, e: 18 },
    requirements: [
      { type: 'sector_count', value: 10, label: '10 active sectors' },
      { type: 'expansion_owned', targetId: 'exp_global_trade_hub', value: 1 },
    ],
    globalRevenueBonus: 12,
    globalExpenseReduction: 0.12,
    capacityBonus: 2,
    valuationBonus: 1.5,
    effectSummary: '12x Rev · -12% Exp · 2x Cap',
  },
  {
    id: 'exp_orbital_elevator',
    name: 'Equatorial Orbital Tether',
    description: 'Direct surface-to-orbit cargo backbone eliminating launch bottlenecks.',
    tier: 'interplanetary',
    cost: pow10(26),
    assetValue: { m: 5, e: 26 },
    requirements: [
      { type: 'expansion_owned', targetId: 'exp_sector_mastery_charter', value: 1 },
      { type: 'business_owned', targetId: 'space_launch_company', value: 5 },
    ],
    globalRevenueBonus: 60,
    globalExpenseReduction: 0.15,
    capacityBonus: 2.5,
    valuationBonus: 2,
    effectSummary: '60x Rev · -15% Exp · 2.5x Cap',
  },
  {
    id: 'exp_lunar_industrial_ring',
    name: 'Lunar Industrial Ring',
    description: 'Automated regolith smelters and sovereign vaults encircling the Moon.',
    tier: 'interplanetary',
    cost: pow10(42),
    assetValue: { m: 1, e: 43 },
    requirements: [
      { type: 'expansion_owned', targetId: 'exp_orbital_elevator', value: 1 },
      { type: 'lifetime_earned', value: pow10(40), label: 'Lifetime earned' },
    ],
    globalRevenueBonus: 400,
    globalExpenseReduction: 0.15,
    capacityBonus: 3,
    valuationBonus: 2.5,
    effectSummary: '400x Rev · -15% Exp · 3x Cap',
  },
  {
    id: 'exp_dyson_consortium',
    name: 'Dyson Energy Consortium',
    description: 'Stellar-scale industrial swarm expanding capacity far beyond planetary bounds.',
    tier: 'interplanetary',
    cost: pow10(66),
    assetValue: { m: 1, e: 67 },
    requirements: [
      { type: 'expansion_owned', targetId: 'exp_lunar_industrial_ring', value: 1 },
      { type: 'lifetime_earned', value: pow10(63), label: 'Reached Vigintillion' },
    ],
    globalRevenueBonus: 10000,
    globalExpenseReduction: 0.18,
    capacityBonus: 5,
    valuationBonus: 4,
    effectSummary: '10,000x Rev · -18% Exp · 5x Cap',
  },
];

export const EXPANSION_MAP: Record<string, ExpansionDef> = EXPANSIONS.reduce(
  (acc, e) => {
    acc[e.id] = e;
    return acc;
  },
  {} as Record<string, ExpansionDef>
);
