import { fromNumber, pow10 } from '../bigNum';
import type {
  AcquisitionTargetDef,
  CorporateMergerDef,
  CreditRating,
  DebtFacilityDef,
  InvestmentInstrumentDef,
} from '../types';

export const INVESTMENT_INSTRUMENTS: ReadonlyArray<InvestmentInstrumentDef> = [
  {
    id: 'treasury_bills',
    name: 'Sovereign Treasury Bills',
    category: 'Fixed Income',
    description: 'Zero-default sovereign bills producing deterministic cash yield every second.',
    yieldRatePerSec: 0.0000005,
    unitSize: fromNumber(500),
    minCompaniesOwned: 0,
    unlockRequirements: [],
  },
  {
    id: 'corporate_bonds',
    name: 'Investment-Grade Bonds',
    category: 'Corporate Debt',
    description: 'Senior corporate debt notes offering stronger steady coupon payments.',
    yieldRatePerSec: 0.0000008,
    unitSize: fromNumber(25_000),
    minCompaniesOwned: 2,
    unlockRequirements: [
      { type: 'sector_count', value: 1, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '1', value: 2, label: 'Distinct companies owned' },
      { type: 'total_assets', value: 250_000, label: 'Total assets' },
    ],
  },
  {
    id: 'industrial_etf',
    name: 'Global Industrial Index',
    category: 'Equity Index',
    description: 'Diversified equity stake across global supply chain and logistics leaders.',
    yieldRatePerSec: 0.0000012,
    unitSize: fromNumber(500_000),
    minCompaniesOwned: 4,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'manufacturing', value: 1, label: 'Manufacturing company' },
      { type: 'company_count_at_level', targetId: '2', value: 4, label: 'Companies at Lv 2+' },
      { type: 'total_assets', value: 1_500_000, label: 'Total assets' },
    ],
  },
  {
    id: 'sovereign_infrastructure',
    name: 'Infrastructure Sovereign Fund',
    category: 'Real Assets',
    description: 'Long-horizon grid, port, and rail fund yielding institutional dividends.',
    yieldRatePerSec: 0.0000018,
    unitSize: fromNumber(25_000_000),
    minCompaniesOwned: 8,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'energy', value: 1, label: 'Energy company' },
      { type: 'company_count_at_level', targetId: '2', value: 8, label: 'Companies at Lv 2+' },
      { type: 'total_assets', value: 10_000_000, label: 'Total assets' },
    ],
  },
  {
    id: 'orbital_trust',
    name: 'Interplanetary Capital Trust',
    category: 'Frontier Equity',
    description: 'Deep-space orbital asset syndicate generating extreme sovereign returns.',
    yieldRatePerSec: 0.0000025,
    unitSize: pow10(9),
    minCompaniesOwned: 15,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'aerospace', value: 1, label: 'Aerospace company' },
      { type: 'subsidiary_count', value: 3, label: 'Holding subsidiaries' },
      { type: 'total_assets', value: pow10(15), label: 'Total assets' },
    ],
  },
];

export const INVESTMENT_MAP = Object.fromEntries(
  INVESTMENT_INSTRUMENTS.map((i) => [i.id, i])
) as Record<InvestmentInstrumentDef['id'], InvestmentInstrumentDef>;

export const DEBT_FACILITIES: ReadonlyArray<DebtFacilityDef> = [
  {
    id: 'revolving_credit',
    name: 'Revolving Credit Line',
    description: 'Flexible short-term corporate liquidity capped at 25% of total assets.',
    baseInterestRatePerSec: 0.0004,
    maxLeverageRatio: 0.25,
    minActiveSectors: 1,
    minCreditRating: 'BB',
    unlockRequirements: [
      { type: 'sector_count', value: 1, label: 'Active sectors' },
      { type: 'total_assets', value: 150_000, label: 'Collateral assets' },
      { type: 'credit_rating', targetId: 'BB', value: 1, label: 'Credit rating BB+' },
    ],
  },
  {
    id: 'syndicated_loan',
    name: 'Syndicated Bank Facility',
    description: 'Multi-lender expansion credit line capped at 40% of total assets.',
    baseInterestRatePerSec: 0.0006,
    maxLeverageRatio: 0.4,
    minActiveSectors: 3,
    minCreditRating: 'BBB',
    unlockRequirements: [
      { type: 'sector_count', value: 3, label: 'Active sectors' },
      { type: 'total_assets', value: 1_000_000, label: 'Collateral assets' },
      { type: 'credit_rating', targetId: 'BBB', value: 1, label: 'Credit rating BBB+' },
    ],
  },
  {
    id: 'sovereign_bond',
    name: 'Corporate Mega-Bond Issue',
    description: 'Public institutional debt issuance up to 60% of total assets.',
    baseInterestRatePerSec: 0.0009,
    maxLeverageRatio: 0.6,
    minActiveSectors: 5,
    minCreditRating: 'A',
    unlockRequirements: [
      { type: 'sector_count', value: 5, label: 'Active sectors' },
      { type: 'total_assets', value: 5_000_000, label: 'Collateral assets' },
      { type: 'credit_rating', targetId: 'A', value: 1, label: 'Credit rating A+' },
    ],
  },
];

export const DEBT_FACILITY_MAP = Object.fromEntries(
  DEBT_FACILITIES.map((d) => [d.id, d])
) as Record<DebtFacilityDef['id'], DebtFacilityDef>;

export const CREDIT_RATING_CONFIG: Record<
  CreditRating,
  { label: string; interestMult: number; maxRatioPct: number }
> = {
  AAA: { label: 'Prime Sovereign', interestMult: 0.75, maxRatioPct: 10 },
  AA: { label: 'High Grade', interestMult: 0.85, maxRatioPct: 22 },
  A: { label: 'Upper Medium', interestMult: 1.0, maxRatioPct: 35 },
  BBB: { label: 'Investment Grade', interestMult: 1.25, maxRatioPct: 48 },
  BB: { label: 'Speculative', interestMult: 1.6, maxRatioPct: 60 },
  D: { label: 'Distressed', interestMult: 2.0, maxRatioPct: 999 },
};

export const ACQUISITION_TARGETS: ReadonlyArray<AcquisitionTargetDef> = [
  {
    id: 'acq_metro_grocers',
    name: 'Metro Grocers Group',
    sectorIds: ['food', 'retail'],
    description: 'Regional grocery chain consolidating fresh food logistics and retail shelf share.',
    cost: fromNumber(25_000),
    assetValue: fromNumber(28_000),
    revenueBonusPct: 15,
    expenseReductionPct: 5,
    valuationBonusPct: 6,
    minActiveSectors: 2,
    minCompaniesOwned: 2,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'food', value: 1, label: 'Food company owned' },
      { type: 'sector_owned_count', targetId: 'retail', value: 1, label: 'Retail company owned' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
  {
    id: 'acq_pacific_freight',
    name: 'Pacific Freight Consortium',
    sectorIds: ['manufacturing', 'logistics'],
    description: 'Integrated container fleet and assembly plants slashing freight friction.',
    cost: fromNumber(2_500_000),
    assetValue: fromNumber(2_800_000),
    revenueBonusPct: 18,
    expenseReductionPct: 6,
    valuationBonusPct: 10,
    minActiveSectors: 2,
    minCompaniesOwned: 5,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'manufacturing', value: 1, label: 'Manufacturing company owned' },
      { type: 'sector_owned_count', targetId: 'logistics', value: 1, label: 'Logistics company owned' },
      { type: 'sector_count', value: 2, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '1', value: 5, label: 'Distinct companies owned' },
      { type: 'operating_positive', value: 1, label: 'Profitable operations' },
    ],
  },
  {
    id: 'acq_atlas_properties',
    name: 'Atlas Urban Holdings',
    sectorIds: ['realestate', 'finance'],
    description: 'Premier commercial REIT and merchant bank powering capital-efficient expansion.',
    cost: fromNumber(150_000_000),
    assetValue: fromNumber(170_000_000),
    revenueBonusPct: 20,
    expenseReductionPct: 5,
    valuationBonusPct: 15,
    minActiveSectors: 4,
    minCompaniesOwned: 10,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'realestate', value: 1, label: 'Real Estate company owned' },
      { type: 'sector_owned_count', targetId: 'finance', value: 1, label: 'Finance company owned' },
      { type: 'sector_count', value: 4, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '2', value: 8, label: 'Companies at Lv 2+' },
      { type: 'total_assets', value: 50_000_000, label: 'Total assets' },
    ],
  },
  {
    id: 'acq_vanguard_silicon',
    name: 'Vanguard Silicon Labs',
    sectorIds: ['tech', 'energy'],
    description: 'Chip foundry and grid storage pioneer multiplying compute throughput.',
    cost: fromNumber(12_000_000_000),
    assetValue: fromNumber(14_000_000_000),
    revenueBonusPct: 22,
    expenseReductionPct: 7,
    valuationBonusPct: 15,
    minActiveSectors: 6,
    minCompaniesOwned: 16,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'tech', value: 1, label: 'Tech company owned' },
      { type: 'sector_owned_count', targetId: 'energy', value: 1, label: 'Energy company owned' },
      { type: 'sector_count', value: 6, label: 'Active sectors' },
      { type: 'company_count_at_level', targetId: '2', value: 12, label: 'Companies at Lv 2+' },
      { type: 'total_assets', value: 5_000_000_000, label: 'Total assets' },
    ],
  },
  {
    id: 'acq_helios_biopharma',
    name: 'Helios BioPharma AG',
    sectorIds: ['healthcare'],
    description: 'Global clinical research and pharmaceutical manufacturing house.',
    cost: pow10(12),
    assetValue: fromNumber(1.2e12),
    revenueBonusPct: 25,
    expenseReductionPct: 6,
    valuationBonusPct: 18,
    minActiveSectors: 7,
    minCompaniesOwned: 22,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'healthcare', value: 1, label: 'Healthcare company owned' },
      { type: 'sector_count', value: 7, label: 'Active sectors' },
      { type: 'subsidiary_count', value: 2, label: 'Holding subsidiaries' },
      { type: 'total_assets', value: fromNumber(5e11), label: 'Total assets' },
    ],
  },
  {
    id: 'acq_aegis_orbital',
    name: 'Aegis Orbital Dynamics',
    sectorIds: ['aerospace'],
    description: 'Deep-space launch provider and orbital habitat engineering syndicate.',
    cost: pow10(17),
    assetValue: { m: 1.2, e: 17 },
    revenueBonusPct: 30,
    expenseReductionPct: 8,
    valuationBonusPct: 25,
    globalRevenueBonusPct: 20,
    minActiveSectors: 9,
    minCompaniesOwned: 30,
    unlockRequirements: [
      { type: 'sector_owned_count', targetId: 'aerospace', value: 1, label: 'Aerospace company owned' },
      { type: 'sector_count', value: 9, label: 'Active sectors' },
      { type: 'subsidiary_count', value: 4, label: 'Holding subsidiaries' },
      { type: 'total_assets', value: { m: 5, e: 16 }, label: 'Total assets' },
    ],
  },
];

export const ACQUISITION_MAP = Object.fromEntries(
  ACQUISITION_TARGETS.map((a) => [a.id, a])
) as Record<string, AcquisitionTargetDef>;

export const CORPORATE_MERGERS: ReadonlyArray<CorporateMergerDef> = [
  {
    id: 'merger_consumer_supply',
    name: 'Consumer & Supply Mega-Corp',
    description: 'Unify Metro Grocers and Pacific Freight into an end-to-end global distribution powerhouse.',
    cost: fromNumber(5_000_000),
    requiredAcquisitionIds: ['acq_metro_grocers', 'acq_pacific_freight'],
    minMergedSectors: 1,
    globalRevenueBonusPct: 28,
    globalExpenseReductionPct: 6,
    valuationBonusPct: 15,
    unlockRequirements: [
      { type: 'acquisition_owned', targetId: 'acq_metro_grocers', value: 1, label: 'Acquire Metro Grocers' },
      { type: 'acquisition_owned', targetId: 'acq_pacific_freight', value: 1, label: 'Acquire Pacific Freight' },
      { type: 'subsidiary_count', value: 1, label: 'Holding subsidiaries' },
      { type: 'credit_rating', targetId: 'BBB', value: 1, label: 'Credit rating BBB+' },
    ],
  },
  {
    id: 'merger_capital_estate',
    name: 'Capital & Real Estate Conglomerate',
    description: 'Fuse urban real estate trusts with institutional financing for sovereign-scale leverage.',
    cost: fromNumber(500_000_000),
    requiredAcquisitionIds: ['acq_atlas_properties'],
    minMergedSectors: 2,
    globalRevenueBonusPct: 35,
    globalExpenseReductionPct: 5,
    valuationBonusPct: 25,
    unlockRequirements: [
      { type: 'acquisition_owned', targetId: 'acq_atlas_properties', value: 1, label: 'Acquire Atlas Urban' },
      { type: 'subsidiary_count', value: 2, label: 'Holding subsidiaries' },
      { type: 'credit_rating', targetId: 'BBB', value: 1, label: 'Credit rating BBB+' },
    ],
  },
  {
    id: 'merger_deep_tech_grid',
    name: 'AI & Energy Super-Holding',
    description: 'Pair silicon compute foundries with autonomous energy grids across the holding.',
    cost: fromNumber(50_000_000_000),
    requiredAcquisitionIds: ['acq_vanguard_silicon'],
    minMergedSectors: 3,
    globalRevenueBonusPct: 45,
    globalExpenseReductionPct: 8,
    valuationBonusPct: 30,
    unlockRequirements: [
      { type: 'acquisition_owned', targetId: 'acq_vanguard_silicon', value: 1, label: 'Acquire Vanguard Silicon' },
      { type: 'subsidiary_count', value: 3, label: 'Holding subsidiaries' },
      { type: 'credit_rating', targetId: 'A', value: 1, label: 'Credit rating A+' },
    ],
  },
  {
    id: 'merger_interstellar_house',
    name: 'Interstellar Sovereign Syndicate',
    description: 'Consolidate biopharma and orbital aerospace divisions into a civilization-scale house.',
    cost: pow10(18),
    requiredAcquisitionIds: ['acq_helios_biopharma', 'acq_aegis_orbital'],
    minMergedSectors: 5,
    globalRevenueBonusPct: 100,
    globalExpenseReductionPct: 10,
    valuationBonusPct: 40,
    unlockRequirements: [
      { type: 'acquisition_owned', targetId: 'acq_helios_biopharma', value: 1, label: 'Acquire Helios BioPharma' },
      { type: 'acquisition_owned', targetId: 'acq_aegis_orbital', value: 1, label: 'Acquire Aegis Orbital' },
      { type: 'subsidiary_count', value: 5, label: 'Holding subsidiaries' },
      { type: 'credit_rating', targetId: 'A', value: 1, label: 'Credit rating A+' },
    ],
  },
];

export const CORPORATE_MERGER_MAP = Object.fromEntries(
  CORPORATE_MERGERS.map((m) => [m.id, m])
) as Record<string, CorporateMergerDef>;
