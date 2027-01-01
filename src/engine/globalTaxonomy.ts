import type { EconomicSummary, GameState, SectorId } from './types';

export type PopularityTier = 1 | 2 | 3 | 4;
export type ValueTier = 1 | 2 | 3 | 4;
export type HorizonKey = '2026' | '2026-2030' | '2030-2050' | 'beyond';
export type CapitalIntensity = 'asset-light' | 'moderate' | 'capital-heavy' | 'regulated' | 'non-commercial';
export type LadderStageId = 'stage0' | 'tier1' | 'tier2' | 'tier3a' | 'tier3b' | 'tier4a' | 'tier4b' | 'tier4c';

export interface IsicCategoryDef {
  code2020: string;
  code2025: string;
  kbli2025Note?: string;
  name: string;
  englishName: string;
  popularityRank: number;
  popularityTier: PopularityTier;
  valueTier: ValueTier;
  tierDelta: number; // valueTier - popularityTier
  divisions: string;
  examples: string;
  workforceSharePct?: number;
  gdpSharePct?: number;
  grossMarginBenchmarkPct?: number;
  survivalYr1Pct?: number;
  survivalYr5Pct?: number;
  survivalYr10Pct?: number;
  capitalIntensity: CapitalIntensity;
  bimodal: boolean;
  gameSectorIds: SectorId[];
  scarcityAnchor?: 'energy-matter' | 'space-biology' | 'risk-trust' | 'human-meaning' | 'meta-governance';
  horizonTiers: Record<HorizonKey, string>;
  structuralDriver: string;
  evidenceNote: string;
}

export interface TrifectaSubsectorDef {
  id: string;
  name: string;
  code2020: string;
  code2025: string;
  parentCategory: 'M' | 'J' | 'K' | 'N';
  tier: PopularityTier;
  capitalRegScore: string;
  grossMarginRange?: string;
  profitMarginLabel: string;
  scalabilityScore: 1 | 2 | 3 | 4;
  aiPressure: 'low' | 'moderate' | 'high';
  statutoryCapitalIdr?: number;
  statutoryCapitalNote?: string;
  trapWarning?: string;
  summary: string;
}

export interface ModernBusinessModelDef {
  id: string;
  rank: number;
  name: string;
  isicCodes: string;
  globalScaleUsdBn2026: string;
  primaryMetric: string;
  powerLawRisk: 'low' | 'moderate' | 'extreme';
  caveat: string;
}

export interface UnitEconomicsParams {
  label: string;
  initialCapexIdr: number; // Cap0
  arpuMonthlyIdr: number;
  grossMarginPct: number; // 0..100
  fixedOpexMonthlyIdr: number; // MUST include founder salary
  cacIdr: number;
  monthlyChurnPct: number; // 0..100
  newCustomersPerMonth: number; // g
  months: number;
}

export interface UnitEconomicsPoint {
  month: number;
  activeAccounts: number;
  monthlyRevenueIdr: number;
  monthlyGrossProfitIdr: number;
  replacementCacIdr: number;
  monthlyNetProfitIdr: number;
  cumulativeCashIdr: number;
}

export interface UnitEconomicsResult {
  grossProfitPerAccountIdr: number;
  netContributionAfterChurnCacIdr: number;
  ltvIdr: number;
  ltvToCac: number;
  cacPaybackMonths: number;
  operationalBepAccounts: number;
  steadyStateCashBepAccounts: number; // exact PDF formula
  steadyStateCashBepExact: number;
  isUnitEconomicsViable: boolean;
  peakCashValleyIdr: number;
  peakCashValleyMonth: number;
  firstMonthlyPositiveMonth: number | null;
  cumulativeBreakevenMonth: number | null;
  points: UnitEconomicsPoint[];
}

export interface HybridLadderResult {
  serviceMonthlySurplusAfterPeak: number;
  monthsUntilSaasMvpFunded: number | null;
  combinedPeakValleyIdr: number;
  combinedPeakValleyMonth: number;
  points: Array<{
    month: number;
    serviceCashIdr: number;
    saasCashIdr: number;
    combinedCashIdr: number;
    saasLaunched: boolean;
  }>;
}

export interface TierLadderStageDef {
  id: LadderStageId;
  title: string;
  subtitle: string;
  codes: string;
  capitalNote: string;
  legalOpsNote: string;
  graduationGate: string;
}

export interface FatalTrapDef {
  id: string;
  title: string;
  mechanism: string;
  empiricalWarning: string;
  mitigation: string;
}

export interface KbliAuditScenario {
  id: string;
  label: string;
  declaredCode2020: string;
  actualActivity: string;
  recommendedCode2020: string;
  recommendedCode2025: string;
  severity: 'ok' | 'warning' | 'critical';
  paidUpCapitalRequiredIdr: number;
  finding: string;
  action: string;
}

export interface ExecutionChecklistItem {
  step: number;
  title: string;
  description: string;
  completed: boolean;
  progressPct: number;
  metricLabel: string;
  targetTab: 'dashboard' | 'empire' | 'corporate' | 'operations' | 'research' | 'infrastructure' | 'markets';
}

export interface SectorCalibrationGap {
  sectorId: SectorId;
  sectorName: string;
  isicCodes: string[];
  gameAvgMarginPct: number;
  empiricalMarginLabel: string;
  empiricalGrossMarginPct: number | null;
  gapSeverity: 'aligned' | 'inflated' | 'abstracted';
  scarcityTrend2050: string;
  note: string;
}

/**
 * Canonical 21 ISIC Rev. 4 / KBLI 2020 categories mapped to KBLI 2025 (effective 16 June 2026,
 * BPS Regulation No. 7/2025: 22 categories A–V splitting old J into J content + K telecom/software).
 */
export const ISIC_CATEGORIES: ReadonlyArray<IsicCategoryDef> = [
  {
    code2020: 'G',
    code2025: 'G',
    name: 'Perdagangan Besar & Eceran',
    englishName: 'Wholesale & Retail Trade',
    popularityRank: 1,
    popularityTier: 4,
    valueTier: 2,
    tierDelta: -2,
    divisions: '45–47',
    examples: 'Dealer, grosir, minimarket, warung, penjual online (4791)',
    workforceSharePct: 15.0,
    grossMarginBenchmarkPct: 5.48,
    survivalYr1Pct: 84.5,
    capitalIntensity: 'moderate',
    bimodal: true,
    gameSectorIds: ['retail'],
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2', '2030-2050': 'T1–T2', beyond: 'T1' },
    structuralDriver: 'AI purchasing agents compress standard middleman margins over time.',
    evidenceNote: '#1 small business share (15%); aggregate USD 24–26T; UE-27 gross operating margin 5.48%.',
  },
  {
    code2020: 'C',
    code2025: 'C',
    name: 'Industri Pengolahan / Manufaktur',
    englishName: 'Manufacturing',
    popularityRank: 2,
    popularityTier: 4,
    valueTier: 3,
    tierDelta: -1,
    divisions: '10–33',
    examples: 'Makanan, garmen, farmasi, baja, elektronik, mobil, kapal/pesawat (301/303)',
    workforceSharePct: 14.0,
    grossMarginBenchmarkPct: 10.53,
    capitalIntensity: 'capital-heavy',
    bimodal: true,
    gameSectorIds: ['manufacturing', 'aerospace', 'frontier_biotech'],
    horizonTiers: { '2026': 'T3', '2026-2030': 'T3', '2030-2050': 'T2 / T4', beyond: 'T2 / T3' },
    structuralDriver: 'Commodity goods cheapen; precision robotics and industrial IP hold value.',
    evidenceNote: '~14% global workforce (UNIDO 2025); USD 15–16T output; UE-27 gross margin 10.53%.',
  },
  {
    code2020: 'I',
    code2025: 'I',
    name: 'Akomodasi & Makan Minum',
    englishName: 'Hospitality & Food Service',
    popularityRank: 3,
    popularityTier: 4,
    valueTier: 2,
    tierDelta: -2,
    divisions: '55–56',
    examples: 'Hotel, resor, vila, restoran, fast food, kafe, katering, cloud kitchen',
    workforceSharePct: 13.0,
    survivalYr1Pct: 85.3,
    survivalYr5Pct: 56.3,
    capitalIntensity: 'moderate',
    bimodal: true,
    gameSectorIds: ['food'],
    scarcityAnchor: 'human-meaning',
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2', '2030-2050': 'T2 / T3', beyond: 'T2 / T3' },
    structuralDriver: 'Functional calories commoditize while authentic hospitality becomes luxury.',
    evidenceNote: 'Fast food #2 global workforce (13.48M); Hotel #5 (10.84M); 85.3% yr-1 survival.',
  },
  {
    code2020: 'A',
    code2025: 'A',
    name: 'Pertanian, Kehutanan & Perikanan',
    englishName: 'Agriculture, Forestry & Fishing',
    popularityRank: 4,
    popularityTier: 4,
    valueTier: 1,
    tierDelta: -3,
    divisions: '01–03',
    examples: 'Sawit, kopi, padi, peternakan, HTI, tangkap ikan, tambak',
    workforceSharePct: 25.8,
    gdpSharePct: 4.04,
    survivalYr1Pct: 85.4,
    capitalIntensity: 'asset-light',
    bimodal: true,
    gameSectorIds: ['food'],
    scarcityAnchor: 'space-biology',
    horizonTiers: { '2026': 'T1', '2026-2030': 'T1–T2', '2030-2050': 'T2', beyond: 'T3' },
    structuralDriver: 'Labor share shrinks rapidly while biosphere and food security grow scarce.',
    evidenceNote: '25.8% global workforce (~26% ILO Nov 2026) vs ~4.01–4.07% global GDP; highest yr-1 survival (85.4%).',
  },
  {
    code2020: 'F',
    code2025: 'F',
    name: 'Konstruksi',
    englishName: 'Construction',
    popularityRank: 5,
    popularityTier: 4,
    valueTier: 2,
    tierDelta: -2,
    divisions: '41–43',
    examples: 'Gedung/rumah, tol/jembatan, instalasi listrik/pipa/interior',
    workforceSharePct: 8.0,
    gdpSharePct: 6.5,
    capitalIntensity: 'moderate',
    bimodal: false,
    gameSectorIds: ['realestate'],
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2', '2030-2050': 'T2–T3', beyond: 'T3' },
    structuralDriver: 'Climate adaptation and physical infrastructure maintenance sustain enduring demand.',
    evidenceNote: '~12% EU businesses (~4M entities, Eurostat 2024) but ~6% turnover & 7% value added.',
  },
  {
    code2020: 'L',
    code2025: 'M',
    kbli2025Note: 'Shifted L → M in KBLI 2025',
    name: 'Real Estat',
    englishName: 'Real Estate Activities',
    popularityRank: 6,
    popularityTier: 3,
    valueTier: 4,
    tierDelta: 1,
    divisions: '68',
    examples: 'Developer, sewa gedung/mal, property management, broker properti',
    grossMarginBenchmarkPct: 37.12,
    capitalIntensity: 'capital-heavy',
    bimodal: false,
    gameSectorIds: ['realestate'],
    scarcityAnchor: 'space-biology',
    horizonTiers: { '2026': 'T4', '2026-2030': 'T4', '2030-2050': 'T4', beyond: 'T4' },
    structuralDriver: 'Habitable space, microclimate zoning, and non-duplicable land remain absolute moats.',
    evidenceNote: '#1 formal entity count (8.68M), #1 workforce (13.93M), #2 revenue (USD 5.6T); 37.12% gross margin.',
  },
  {
    code2020: 'M',
    code2025: 'N',
    kbli2025Note: 'Shifted M → N in KBLI 2025',
    name: 'Profesional, Ilmiah & Teknis',
    englishName: 'Professional, Scientific & Technical',
    popularityRank: 7,
    popularityTier: 3,
    valueTier: 3,
    tierDelta: 0,
    divisions: '69–75',
    examples: 'Hukum/akuntansi, konsultan manajemen, arsitek/teknik, R&D, iklan, desain',
    gdpSharePct: 8.0,
    grossMarginBenchmarkPct: 35,
    survivalYr1Pct: 74.7,
    survivalYr5Pct: 44.7,
    capitalIntensity: 'asset-light',
    bimodal: true,
    gameSectorIds: ['professional', 'frontier_biotech'],
    scarcityAnchor: 'risk-trust',
    horizonTiers: { '2026': 'T3', '2026-2030': 'T2–T3', '2030-2050': 'T2 / T4', beyond: 'T1–2 / T4' },
    structuralDriver: 'Routine compliance falls while deep science and liability-bearing advisory peak.',
    evidenceNote: 'Consulting #2 (2.95M entities) & Accounting #3 (1.39M); 8.0% US GDP (BEA 2024).',
  },
  {
    code2020: 'K',
    code2025: 'L',
    kbli2025Note: 'Shifted K → L in KBLI 2025',
    name: 'Keuangan & Asuransi',
    englishName: 'Financial & Insurance Activities',
    popularityRank: 8,
    popularityTier: 3,
    valueTier: 4,
    tierDelta: 1,
    divisions: '64–66',
    examples: 'Bank, fintech, asuransi, dana pensiun, bursa, payment gateway',
    grossMarginBenchmarkPct: 25.0,
    capitalIntensity: 'regulated',
    bimodal: false,
    gameSectorIds: ['finance'],
    scarcityAnchor: 'risk-trust',
    horizonTiers: { '2026': 'T4', '2026-2030': 'T4', '2030-2050': 'T3–T4', beyond: 'T4' },
    structuralDriver: 'Risk allocation, underwriting balance sheets, and sovereign trust endure forever.',
    evidenceNote: 'Life & Health Insurance USD 6.5T across just 6,265 firms (~USD 1.04B/firm); 25% gross margin.',
  },
  {
    code2020: 'J',
    code2025: 'J / K',
    kbli2025Note: 'Split in KBLI 2025: J (Content/Broadcasting) & K (Telecom/Software/Compute)',
    name: 'Informasi & Komunikasi',
    englishName: 'Information & Communication',
    popularityRank: 9,
    popularityTier: 3,
    valueTier: 4,
    tierDelta: 1,
    divisions: '58–63',
    examples: 'Penerbit, game, film/bioskop, telko, SaaS/AI, data center, marketplace',
    survivalYr1Pct: 73.3,
    capitalIntensity: 'asset-light',
    bimodal: true,
    gameSectorIds: ['tech', 'education_media'],
    horizonTiers: { '2026': 'T4', '2026-2030': 'T4', '2030-2050': 'T2 / T4', beyond: 'T2 / T4' },
    structuralDriver: 'Extreme bimodal split: generic code/content falls to zero; frontier compute rises.',
    evidenceNote: 'Aggregate USD 5.5–6.5T; #1 equity market valuation; lowest yr-1 survival (73.3%).',
  },
  {
    code2020: 'H',
    code2025: 'H',
    name: 'Pengangkutan & Pergudangan',
    englishName: 'Transportation & Storage',
    popularityRank: 10,
    popularityTier: 3,
    valueTier: 3,
    tierDelta: 0,
    divisions: '49–53',
    examples: 'Truk/rel, kargo laut & kapal pesiar, maskapai, gudang, kurir',
    survivalYr5Pct: 44.2,
    capitalIntensity: 'capital-heavy',
    bimodal: true,
    gameSectorIds: ['logistics'],
    horizonTiers: { '2026': 'T3', '2026-2030': 'T3', '2030-2050': 'T2–T3', beyond: 'T3' },
    structuralDriver: 'Routine driving automates; strategic ports, maritime chokepoints, and terminals hold.',
    evidenceNote: 'Courier/delivery #4 workforce (11.0M) and fastest job growth (+7.0%/yr).',
  },
  {
    code2020: 'N',
    code2025: 'O',
    kbli2025Note: 'Shifted N → O in KBLI 2025',
    name: 'Penyewaan, SDM, Wisata & Penunjang',
    englishName: 'Admin & Support Services',
    popularityRank: 11,
    popularityTier: 3,
    valueTier: 2,
    tierDelta: -1,
    divisions: '77–82',
    examples: 'Rental alat, outsourcing, biro perjalanan/OTA, satpam, BPO, MICE',
    survivalYr1Pct: 75.8,
    capitalIntensity: 'moderate',
    bimodal: true,
    gameSectorIds: ['services'],
    horizonTiers: { '2026': 'T2', '2026-2030': 'T1–T2', '2030-2050': 'T1 / T2–3', beyond: 'T1' },
    structuralDriver: 'Routine BPO & staffing erode under AI; scarce physical equipment leasing persists.',
    evidenceNote: 'HR/Recruitment #6 workforce (9.74M); Tourism #9 (7.48M); payroll advance DSO risk.',
  },
  {
    code2020: 'S',
    code2025: 'T',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Aktivitas Jasa Lainnya',
    englishName: 'Other Service Activities',
    popularityRank: 12,
    popularityTier: 3,
    valueTier: 1,
    tierDelta: -2,
    divisions: '94–96',
    examples: 'Asosiasi/LSM, servis HP/elektronik, laundry, salon, barbershop, spa',
    gdpSharePct: 2.1,
    capitalIntensity: 'asset-light',
    bimodal: false,
    gameSectorIds: ['services'],
    scarcityAnchor: 'human-meaning',
    horizonTiers: { '2026': 'T1', '2026-2030': 'T1', '2030-2050': 'T1–T2', beyond: 'T2' },
    structuralDriver: 'Capped by physical hours short term, appreciates as local human craft long term.',
    evidenceNote: 'Dense micro-enterprise footprint; 2.1% US GDP (BEA 2024).',
  },
  {
    code2020: 'Q',
    code2025: 'R',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Kesehatan Manusia & Sosial',
    englishName: 'Human Health & Social Work',
    popularityRank: 13,
    popularityTier: 2,
    valueTier: 3,
    tierDelta: 1,
    divisions: '86–88',
    examples: 'RS, klinik, praktik dokter/lab, panti lansia, daycare',
    gdpSharePct: 7.5,
    capitalIntensity: 'regulated',
    bimodal: false,
    gameSectorIds: ['healthcare', 'frontier_biotech'],
    scarcityAnchor: 'space-biology',
    horizonTiers: { '2026': 'T3', '2026-2030': 'T3–T4', '2030-2050': 'T4', beyond: 'T4' },
    structuralDriver: 'Aging demographics and biotech push healthy lifespan into peak economic value.',
    evidenceNote: '7.5% US GDP; gated by medical licensing and public/non-profit dominance.',
  },
  {
    code2020: 'P',
    code2025: 'Q',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Pendidikan',
    englishName: 'Education',
    popularityRank: 14,
    popularityTier: 2,
    valueTier: 2,
    tierDelta: 0,
    divisions: '85',
    examples: 'Sekolah, universitas, kursus/bimbel, vokasi, edtech',
    capitalIntensity: 'regulated',
    bimodal: false,
    gameSectorIds: ['education_media'],
    scarcityAnchor: 'human-meaning',
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2', '2030-2050': 'T2', beyond: 'T2–T3' },
    structuralDriver: 'Static information becomes free; value migrates to research, character & mentoring.',
    evidenceNote: 'Majority public, foundation, or non-profit; commercial upside sits in specialized cohorts.',
  },
  {
    code2020: 'R',
    code2025: 'S',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Kesenian, Hiburan & Rekreasi',
    englishName: 'Arts, Entertainment & Recreation',
    popularityRank: 15,
    popularityTier: 2,
    valueTier: 2,
    tierDelta: 0,
    divisions: '90–93',
    examples: 'Konser/teater, museum, kebun binatang, taman hiburan, gym',
    gdpSharePct: 1.1,
    capitalIntensity: 'moderate',
    bimodal: true,
    gameSectorIds: ['education_media'],
    scarcityAnchor: 'human-meaning',
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2', '2030-2050': 'T1 / T3–4', beyond: 'T3–T4' },
    structuralDriver: 'Synthetic media crashes while live authentic human performance becomes scarce luxury.',
    evidenceNote: 'High cultural visibility; 1.1% US GDP (BEA 2024); strong hit-driven skew.',
  },
  {
    code2020: 'B',
    code2025: 'B',
    name: 'Pertambangan & Penggalian',
    englishName: 'Mining & Quarrying',
    popularityRank: 16,
    popularityTier: 2,
    valueTier: 4,
    tierDelta: 2,
    divisions: '05–09',
    examples: 'Batu bara, migas, nikel/emas/tembaga, pasir/garam, jasa bor',
    capitalIntensity: 'capital-heavy',
    bimodal: false,
    gameSectorIds: ['energy'],
    scarcityAnchor: 'energy-matter',
    horizonTiers: { '2026': 'T4', '2026-2030': 'T4', '2030-2050': 'T3–T4', beyond: 'T4' },
    structuralDriver: 'Critical mineral transition anchors physical element supply permanently.',
    evidenceNote: 'Upstream Oil & Gas #6 revenue (USD 4.0T) across oligopolistic operators.',
  },
  {
    code2020: 'D',
    code2025: 'D',
    name: 'Listrik, Gas, Uap & Udara Dingin',
    englishName: 'Electricity, Gas & Steam',
    popularityRank: 17,
    popularityTier: 2,
    valueTier: 4,
    tierDelta: 2,
    divisions: '35',
    examples: 'Pembangkit listrik, transmisi, pipa gas, pendingin sentral',
    capitalIntensity: 'capital-heavy',
    bimodal: false,
    gameSectorIds: ['energy'],
    scarcityAnchor: 'energy-matter',
    horizonTiers: { '2026': 'T4', '2026-2030': 'T4', '2030-2050': 'T4', beyond: 'T4' },
    structuralDriver: 'Absolute winner: watts become the base reserve currency of AI & robotics.',
    evidenceNote: 'Regulated utility monopolies (e.g. State Grid #3 globally at USD 555.4B).',
  },
  {
    code2020: 'E',
    code2025: 'E',
    name: 'Air, Limbah & Remediasi',
    englishName: 'Water Supply, Waste & Remediation',
    popularityRank: 18,
    popularityTier: 1,
    valueTier: 2,
    tierDelta: 1,
    divisions: '36–39',
    examples: 'Air bersih/PDAM, IPAL, sampah & daur ulang, remediasi lahan',
    capitalIntensity: 'regulated',
    bimodal: false,
    gameSectorIds: ['utilities'],
    scarcityAnchor: 'energy-matter',
    horizonTiers: { '2026': 'T2', '2026-2030': 'T2–T3', '2030-2050': 'T3–T4', beyond: 'T4' },
    structuralDriver: 'Largest long-horizon riser: entropy management, water purity & circular atoms.',
    evidenceNote: 'Strict environmental compliance & public tariffs today, rising to Tier 4 by Beyond/∞.',
  },
  {
    code2020: 'O',
    code2025: 'P',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Administrasi Pemerintahan & Pertahanan',
    englishName: 'Public Admin & Defense',
    popularityRank: 19,
    popularityTier: 1,
    valueTier: 1,
    tierDelta: 0,
    divisions: '84',
    examples: 'Kementerian, pemda, militer, polisi, pengadilan, BPJS',
    gdpSharePct: 7.6,
    capitalIntensity: 'non-commercial',
    bimodal: false,
    gameSectorIds: [],
    scarcityAnchor: 'meta-governance',
    horizonTiers: { '2026': 'T1*', '2026-2030': 'Non-kom', '2030-2050': 'Non-kom', beyond: 'Meta-Tier' },
    structuralDriver: 'Sets permits, automation/energy taxation & sovereign value redistribution.',
    evidenceNote: '7.6% US GDP budget weight, non-commercial public/sovereign domain.',
  },
  {
    code2020: 'T',
    code2025: 'U',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Rumah Tangga Pemberi Kerja',
    englishName: 'Households as Employers',
    popularityRank: 20,
    popularityTier: 1,
    valueTier: 1,
    tierDelta: 0,
    divisions: '97–98',
    examples: 'ART, sopir pribadi, tukang kebun, produksi subsisten',
    capitalIntensity: 'non-commercial',
    bimodal: false,
    gameSectorIds: [],
    horizonTiers: { '2026': 'T1*', '2026-2030': 'Non-kom', '2030-2050': 'Non-kom', beyond: 'Non-kom' },
    structuralDriver: 'Final consumption and household autonomy unit.',
    evidenceNote: 'Non-commercial domestic employment category.',
  },
  {
    code2020: 'U',
    code2025: 'V',
    kbli2025Note: 'Shifted under KBLI 2025 renumbering',
    name: 'Badan Internasional',
    englishName: 'Extraterritorial Organizations',
    popularityRank: 21,
    popularityTier: 1,
    valueTier: 1,
    tierDelta: 0,
    divisions: '99',
    examples: 'PBB, Bank Dunia, IMF, WHO, kedutaan besar/konsulat',
    capitalIntensity: 'non-commercial',
    bimodal: false,
    gameSectorIds: [],
    scarcityAnchor: 'meta-governance',
    horizonTiers: { '2026': 'T1*', '2026-2030': 'Non-kom', '2030-2050': 'Non-kom', beyond: 'Meta-Tier' },
    structuralDriver: 'Multilateral treaty architecture, global standards & diplomatic clearing.',
    evidenceNote: 'Non-commercial diplomatic and multilateral organizations.',
  },
];

export const TRIFECTA_SUBSECTORS: ReadonlyArray<TrifectaSubsectorDef> = [
  {
    id: 'saas',
    name: 'SaaS / Software',
    code2020: 'J — 58200',
    code2025: 'K — 58200',
    parentCategory: 'J',
    tier: 4,
    capitalRegScore: '1–2',
    grossMarginRange: '72%',
    profitMarginLabel: 'EBITDA public 35.9% (private median 6%)',
    scalabilityScore: 4,
    aiPressure: 'moderate',
    summary: 'Near-zero marginal cost when truly multi-tenant; protect against upfront CAC and AI compute erosion.',
  },
  {
    id: 'marketplace',
    name: 'Vertical Marketplace',
    code2020: 'J — 63122',
    code2025: 'K — 63122',
    parentCategory: 'J',
    tier: 4,
    capitalRegScore: '2',
    grossMarginRange: '60–75%',
    profitMarginLabel: 'Peak OTA EBITDA 34.89%',
    scalabilityScore: 4,
    aiPressure: 'moderate',
    trapWarning: 'Must register platform under 63122, NOT retail trading 4791.',
    summary: 'Compounding two-sided network effects once both supply and demand liquidity are solved.',
  },
  {
    id: 'accounting-cas',
    name: 'Accounting & CAS',
    code2020: 'M — 69201',
    code2025: 'N — 69201',
    parentCategory: 'M',
    tier: 3,
    capitalRegScore: '1–2',
    grossMarginRange: '50–65%',
    profitMarginLabel: 'Avg 20–30% EBITDA (top 30–40%)',
    scalabilityScore: 3,
    aiPressure: 'moderate',
    summary: 'Strong recurring retainer stickiness; shift from compliance bookkeeping to advisory packages.',
  },
  {
    id: 'boutique-consulting',
    name: 'Boutique Consulting',
    code2020: 'M — 70209',
    code2025: 'N — 70209',
    parentCategory: 'M',
    tier: 3,
    capitalRegScore: '1',
    grossMarginRange: '20–40%+',
    profitMarginLabel: 'Healthy net >20%',
    scalabilityScore: 3,
    aiPressure: 'moderate',
    summary: 'Fastest debt-free cash engine for building Tier 3A reserves before funding Tier 4A SaaS.',
  },
  {
    id: 'digital-agency',
    name: 'Digital Agency (Retainer)',
    code2020: 'M — 73100',
    code2025: 'N — 73100',
    parentCategory: 'M',
    tier: 3,
    capitalRegScore: '1',
    grossMarginRange: '50–60%',
    profitMarginLabel: 'Net 18–25% (USD 7–8 fig)',
    scalabilityScore: 2,
    aiPressure: 'high',
    summary: 'Low entry barrier invites rapid AI content commoditization unless anchored to outcomes.',
  },
  {
    id: 'executive-search',
    name: 'Executive Search',
    code2020: 'N — 78101',
    code2025: 'O — 78101',
    parentCategory: 'N',
    tier: 3,
    capitalRegScore: '1',
    profitMarginLabel: 'Operating 6.58–13.05%',
    scalabilityScore: 2,
    aiPressure: 'low',
    summary: 'Far higher margin than blue-collar staffing, though sensitive to hiring cycles.',
  },
  {
    id: 'custom-dev',
    name: 'Custom Dev / IT Services',
    code2020: 'J — 62019',
    code2025: 'K — 62019',
    parentCategory: 'J',
    tier: 2,
    capitalRegScore: '1',
    profitMarginLabel: 'Avg 9.9% EBITDA (top 20%: 14.5%)',
    scalabilityScore: 2,
    aiPressure: 'high',
    trapWarning: 'Frequently misclassified as SaaS (58200) despite linear engineering-hour billing.',
    summary: 'Project-based engineering hours; do not value or staff it like a multi-tenant software product.',
  },
  {
    id: 'insurance-agent',
    name: 'Insurance Agent',
    code2020: 'K — 66221',
    code2025: 'L — 66221',
    parentCategory: 'K',
    tier: 2,
    capitalRegScore: '1–2',
    profitMarginLabel: 'Commission without underwriting risk',
    scalabilityScore: 3,
    aiPressure: 'low',
    summary: 'Only legal asset-light entry path into financial/insurance distribution (tied to principals).',
  },
  {
    id: 'insurance-broker',
    name: 'Insurance Broker / PAJK',
    code2020: 'K — 66222',
    code2025: 'L — 66222',
    parentCategory: 'K',
    tier: 2,
    capitalRegScore: '3–4',
    profitMarginLabel: 'Global 27–35% EBITDA',
    scalabilityScore: 4,
    aiPressure: 'low',
    statutoryCapitalIdr: 5_000_000_000,
    statutoryCapitalNote: 'Indonesia requires paid-up capital Rp 5B (broker) / Rp 500M (PAJK).',
    trapWarning: 'Cannot launch asset-light in Indonesia without statutory paid-up capital & OJK licensing.',
    summary: 'High-margin institutional brokerage shielded by paid-up capital and strict regulatory walls.',
  },
  {
    id: 'bpo-call-center',
    name: 'BPO / Call Center',
    code2020: 'N — 82200',
    code2025: 'O — 82200',
    parentCategory: 'N',
    tier: 2,
    capitalRegScore: '2',
    profitMarginLabel: 'EBITA 13.6% (AI incremental −8.10%)',
    scalabilityScore: 2,
    aiPressure: 'high',
    summary: 'Headcount-heavy outsourcing facing direct margin compression from automated voice & support AI.',
  },
  {
    id: 'staffing-agency',
    name: 'Staffing & Travel Agency',
    code2020: 'N — 78200 / 79',
    code2025: 'O — 78200 / 79',
    parentCategory: 'N',
    tier: 1,
    capitalRegScore: '1–2',
    profitMarginLabel: 'Operating 0.52–5.51% (often negative)',
    scalabilityScore: 1,
    aiPressure: 'moderate',
    trapWarning: 'Anti-talangan rule: advancing payroll under long client DSO destroys cash liquidity.',
    summary: 'Thinnest Trifecta margins; requires upfront retainers or credit lines to survive payroll float.',
  },
];

export const MODERN_BUSINESS_MODELS: ReadonlyArray<ModernBusinessModelDef> = [
  {
    id: 'ecommerce',
    rank: 1,
    name: 'E-Commerce & Marketplace',
    isicCodes: 'J / G',
    globalScaleUsdBn2026: 'USD 6.96 T',
    primaryMetric: '20.8% of global retail; 55.7% weekly online shoppers',
    powerLawRisk: 'moderate',
    caveat: 'Classify platform separately (63122) from merchant storefront (4791).',
  },
  {
    id: 'franchise',
    rank: 2,
    name: 'Franchise Systems',
    isicCodes: 'I / G / S',
    globalScaleUsdBn2026: 'USD 3.39 T',
    primaryMetric: 'US USD 921.4B across 845,000 outlets (IFA 2026)',
    powerLawRisk: 'low',
    caveat: 'Proven operating playbook compresses early-stage execution variance.',
  },
  {
    id: 'subscription',
    rank: 3,
    name: 'Subscription Economy',
    isicCodes: 'J / K',
    globalScaleUsdBn2026: 'USD 565.2 B',
    primaryMetric: '78% of adults subscribe; B2B 55.2%; 41% report fatigue',
    powerLawRisk: 'moderate',
    caveat: 'Watch churn spikes driven by subscription fatigue when calculating steady-state BEP.',
  },
  {
    id: 'dropshipping',
    rank: 4,
    name: 'Dropshipping',
    isicCodes: 'G / J',
    globalScaleUsdBn2026: 'USD 492–583 B GMV',
    primaryMetric: 'Narrow platform/commission rev USD 107.2B (Mordor)',
    powerLawRisk: 'moderate',
    caveat: 'Thin fulfillment moat and supplier-reliability risk; avoid confusing GMV with revenue.',
  },
  {
    id: 'saas-model',
    rank: 5,
    name: 'SaaS',
    isicCodes: 'J (KBLI 2025: K)',
    globalScaleUsdBn2026: 'USD 465–488 B',
    primaryMetric: 'Gartner narrow estimate USD 232B (+18% YoY)',
    powerLawRisk: 'moderate',
    caveat: 'AI compute costs can cut gross margin from 75% to 58%, lifting cash BEP by +40%.',
  },
  {
    id: 'creator',
    rank: 6,
    name: 'Creator Economy',
    isicCodes: 'J / M',
    globalScaleUsdBn2026: 'USD 310–323 B',
    primaryMetric: '~50M active creators; TikTok Shop GMV USD 112.2B',
    powerLawRisk: 'extreme',
    caveat: 'Extreme power law: 48.7% earn <USD 10k/yr; median US ~USD 3,000 vs mean USD 44,293; top 10% take 62%.',
  },
];

export const DEFAULT_SERVICE_MODEL: UnitEconomicsParams = {
  label: 'Model A: Jasa Retainer (M-70209/69201)',
  initialCapexIdr: 50_000_000,
  arpuMonthlyIdr: 15_000_000,
  grossMarginPct: 60,
  fixedOpexMonthlyIdr: 36_000_000, // Includes founder salary
  cacIdr: 18_000_000,
  monthlyChurnPct: 4.0,
  newCustomersPerMonth: 1,
  months: 72,
};

export const DEFAULT_SAAS_MODEL: UnitEconomicsParams = {
  label: 'Model B: SaaS B2B (J-58200 / KBLI 2025 K)',
  initialCapexIdr: 600_000_000,
  arpuMonthlyIdr: 1_500_000,
  grossMarginPct: 75,
  fixedOpexMonthlyIdr: 135_000_000,
  cacIdr: 9_000_000,
  monthlyChurnPct: 2.5,
  newCustomersPerMonth: 15,
  months: 72,
};

/**
 * Pure deterministic unit economics & steady-state cash BEP simulator matching PDF 1 Section 9.
 * Exact formula: BEP Kas Steady-State = Fixed OpEx ÷ [ Gross Profit/Akun − (Monthly Churn × CAC) ]
 */
export function simulateUnitEconomics(params: UnitEconomicsParams): UnitEconomicsResult {
  const gm = Math.max(0, Math.min(1, params.grossMarginPct / 100));
  const churn = Math.max(0.0001, Math.min(0.99, params.monthlyChurnPct / 100));
  const gpPerAccount = params.arpuMonthlyIdr * gm;
  const replacementCacPerAccount = churn * params.cacIdr;
  const netContribution = gpPerAccount - replacementCacPerAccount;
  const ltv = gpPerAccount / churn;
  const ltvToCac = params.cacIdr > 0 ? ltv / params.cacIdr : Infinity;
  const cacPaybackMonths = gpPerAccount > 0 ? params.cacIdr / gpPerAccount : Infinity;

  const operationalBep = gpPerAccount > 0 ? Math.ceil(params.fixedOpexMonthlyIdr / gpPerAccount) : Infinity;
  const isViable = netContribution > 0;
  const steadyStateExact = isViable ? params.fixedOpexMonthlyIdr / netContribution : Infinity;
  const steadyStateBep = isViable ? Math.ceil(steadyStateExact) : Infinity;

  const points: UnitEconomicsPoint[] = [];
  let active = 0;
  let cumulativeCash = -params.initialCapexIdr;
  let peakValley = cumulativeCash;
  let peakValleyMonth = 0;
  let firstMonthlyPositive: number | null = null;
  let cumulativeBreakeven: number | null = null;

  points.push({
    month: 0,
    activeAccounts: 0,
    monthlyRevenueIdr: 0,
    monthlyGrossProfitIdr: 0,
    replacementCacIdr: 0,
    monthlyNetProfitIdr: -params.initialCapexIdr,
    cumulativeCashIdr: cumulativeCash,
  });

  const horizon = Math.max(12, Math.min(120, Math.round(params.months)));
  for (let month = 1; month <= horizon; month++) {
    // End-of-month cohort: existing retained + newly acquired
    active = active * (1 - churn) + params.newCustomersPerMonth;
    const rev = active * params.arpuMonthlyIdr;
    const gp = rev * gm;
    const acqCost = params.newCustomersPerMonth * params.cacIdr;
    const netProfit = gp - params.fixedOpexMonthlyIdr - acqCost;
    cumulativeCash += netProfit;

    if (cumulativeCash < peakValley) {
      peakValley = cumulativeCash;
      peakValleyMonth = month;
    }
    if (firstMonthlyPositive === null && netProfit > 0) {
      firstMonthlyPositive = month;
    }
    if (cumulativeBreakeven === null && cumulativeCash >= 0) {
      cumulativeBreakeven = month;
    }

    points.push({
      month,
      activeAccounts: Math.round(active * 10) / 10,
      monthlyRevenueIdr: rev,
      monthlyGrossProfitIdr: gp,
      replacementCacIdr: acqCost,
      monthlyNetProfitIdr: netProfit,
      cumulativeCashIdr: cumulativeCash,
    });
  }

  return {
    grossProfitPerAccountIdr: gpPerAccount,
    netContributionAfterChurnCacIdr: netContribution,
    ltvIdr: ltv,
    ltvToCac: Math.round(ltvToCac * 10) / 10,
    cacPaybackMonths: Math.round(cacPaybackMonths * 10) / 10,
    operationalBepAccounts: operationalBep,
    steadyStateCashBepAccounts: steadyStateBep,
    steadyStateCashBepExact: isViable ? Math.round(steadyStateExact * 100) / 100 : Infinity,
    isUnitEconomicsViable: isViable,
    peakCashValleyIdr: peakValley,
    peakCashValleyMonth: peakValleyMonth,
    firstMonthlyPositiveMonth: firstMonthlyPositive,
    cumulativeBreakevenMonth: cumulativeBreakeven,
    points,
  };
}

export function findCrossoverMonth(
  seriesA: readonly UnitEconomicsPoint[],
  seriesB: readonly UnitEconomicsPoint[],
  metric: 'monthlyNetProfitIdr' | 'cumulativeCashIdr'
): number | null {
  const len = Math.min(seriesA.length, seriesB.length);
  for (let m = 1; m < len; m++) {
    if (seriesB[m][metric] > seriesA[m][metric]) {
      return seriesB[m].month;
    }
  }
  return null;
}

/**
 * Simulates the recommended Hybrid Ladder (M -> J): funding SaaS MVP from surplus monthly
 * cash generated by a Tier 3A retainer service instead of burning outside capital from month 0.
 */
export function runHybridLadderSimulation(
  serviceParams: UnitEconomicsParams,
  saasParams: UnitEconomicsParams,
  allocationPct = 65
): HybridLadderResult {
  const serviceSim = simulateUnitEconomics(serviceParams);
  const ratio = Math.max(0.1, Math.min(1, allocationPct / 100));
  const saasSimFull = simulateUnitEconomics(saasParams);
  const targetSeed = saasParams.initialCapexIdr;

  let serviceBank = -serviceParams.initialCapexIdr;
  let mvpReserve = 0;
  let saasLaunchMonth: number | null = null;
  let peakValley = serviceBank;
  let peakValleyMonth = 0;
  const points: HybridLadderResult['points'] = [];

  for (let m = 0; m < serviceSim.points.length; m++) {
    const sp = serviceSim.points[m];
    if (m === 0) {
      points.push({ month: 0, serviceCashIdr: serviceBank, saasCashIdr: 0, combinedCashIdr: serviceBank, saasLaunched: false });
      continue;
    }

    if (saasLaunchMonth === null) {
      const surplus = Math.max(0, sp.monthlyNetProfitIdr);
      const diverted = surplus * ratio;
      mvpReserve += diverted;
      serviceBank += sp.monthlyNetProfitIdr - diverted;
      if (mvpReserve >= targetSeed && serviceBank > 0) {
        saasLaunchMonth = m;
        mvpReserve -= targetSeed;
      }
      const total = serviceBank + mvpReserve;
      if (total < peakValley) {
        peakValley = total;
        peakValleyMonth = m;
      }
      points.push({ month: m, serviceCashIdr: serviceBank, saasCashIdr: mvpReserve, combinedCashIdr: total, saasLaunched: false });
    } else {
      const saasAge = m - saasLaunchMonth;
      const saasNet = saasAge < saasSimFull.points.length ? saasSimFull.points[saasAge].monthlyNetProfitIdr : 0;
      serviceBank += sp.monthlyNetProfitIdr;
      mvpReserve += saasNet;
      const total = serviceBank + mvpReserve;
      if (total < peakValley) {
        peakValley = total;
        peakValleyMonth = m;
      }
      points.push({ month: m, serviceCashIdr: serviceBank, saasCashIdr: mvpReserve, combinedCashIdr: total, saasLaunched: true });
    }
  }

  const lastPoint = serviceSim.points[serviceSim.points.length - 1];
  return {
    serviceMonthlySurplusAfterPeak: Math.max(0, lastPoint?.monthlyNetProfitIdr ?? 0),
    monthsUntilSaasMvpFunded: saasLaunchMonth,
    combinedPeakValleyIdr: peakValley,
    combinedPeakValleyMonth: peakValleyMonth,
    points,
  };
}

export const TIER_ENTRY_LADDER: ReadonlyArray<TierLadderStageDef> = [
  {
    id: 'stage0',
    title: 'Tahap 0 — Pra-Tier 1 (Proof of Work)',
    subtitle: 'Personal Survival Runway & First Paying Validation',
    codes: 'Informal / Pre-entity',
    capitalNote: 'Rp 0 – minimal (zero consumer debt)',
    legalOpsNote: 'No PT needed yet; separate ledger & 1 cashable skill.',
    graduationGate: '1–3 repeat paying clients + positive gross margin + safe living reserve.',
  },
  {
    id: 'tier1',
    title: 'Tier 1 — Real Economy Entry',
    subtitle: 'Low-Barrier Execution & Cost Discipline',
    codes: 'A, S, N-78200 (staffing), travel agents',
    capitalNote: 'Micro working capital; watch payroll advance float in N-78200.',
    legalOpsNote: 'Track full COGS + own labor hours; basic micro registration.',
    graduationGate: 'Positive routine cash flow & SOPs not capped solely by founder hours.',
  },
  {
    id: 'tier2',
    title: 'Tier 2 — Formalization & Volume Systems',
    subtitle: 'KBLI 2025 Legal Compliance & Process Scale',
    codes: 'G, F, I, N, E, R, P + J-62019, K-66221/66222, N-82200',
    capitalNote: 'Moderate (RI alert: PAJK Rp 500M, Broker Rp 5B paid-up capital).',
    legalOpsNote: 'Legal entity + OSS KBLI 2025 (16 Jun 2026); written contracts, DSO control.',
    graduationGate: 'Stable repeat orders/retainers, healthy gross margin, low routine AI exposure.',
  },
  {
    id: 'tier3a',
    title: 'Tier 3A — Asset-Light Cash Engine',
    subtitle: 'High-Margin Advisory, CAS & Retainers',
    codes: 'M-69201, 70209, 73100, N-78101 (KBLI 2025: N/O)',
    capitalNote: 'Cap₀ Rp 50M + ~Rp 197.1M Peak Cash Valley buffer (Mo 6).',
    legalOpsNote: 'Certifications, retainer pricing, AI automation for routine production.',
    graduationGate: '≥ 5 active retainer clients (cash BEP), GM ≥ 50–60%, surplus funds Tier 4A.',
  },
  {
    id: 'tier3b',
    title: 'Tier 3B — Asset-Heavy Regulated',
    subtitle: 'Industrial Plants, Logistics Fleets & Clinics',
    codes: 'C (Manufacturing), H (Logistics), Q (Health)',
    capitalNote: 'High capex (plants, fleets, medical facilities) or leasing JVs.',
    legalOpsNote: 'Safety/route/medical licenses, capacity utilization & energy discipline.',
    graduationGate: 'Stable utilization, positive ROIC after depreciation & supply-chain buffer.',
  },
  {
    id: 'tier4a',
    title: 'Tier 4A — Software / SaaS & Vertical Platforms',
    subtitle: 'Multi-Tenant IP & Two-Sided Network Effects',
    codes: 'J-58200 (SaaS), J-63122 (Marketplace) → KBLI 2025 K',
    capitalNote: 'Cap₀ Rp 600M + ~Rp 2.96B Peak Cash Valley buffer (prefer M → J bootstrap).',
    legalOpsNote: 'Reusable IP, clear supply/demand CAC payback ~8 mo, multi-vendor AI stack.',
    graduationGate: 'GM ≥ 72–75% (resilient to AI compute squeeze), LTV:CAC ≥ 5×, churn ≤ 2.5%.',
  },
  {
    id: 'tier4b',
    title: 'Tier 4B — Capital & License Oligopolies',
    subtitle: 'Institutional Balance Sheets & Concessions',
    codes: 'K (Finance/Insurance), L (Real Estate), B (Mining), D (Utilities)',
    capitalNote: 'Institutional equity/debt (e.g. Life Insurance ~USD 1.04B/entity avg).',
    legalOpsNote: 'State/OJK concessions, independent audit, risk underwriting governance.',
    graduationGate: 'Multi-cycle solvency, license moat, and satellite ecosystem funnel.',
  },
  {
    id: 'tier4c',
    title: 'Tier 4C — Scarcity Anchors (2030 → ∞)',
    subtitle: 'Thermodynamic, Biological & Trust Moats',
    codes: 'D/B/E (Energy-Atoms), L/Q/A (Space-Bio), K/M (Trust), R/I/P (Human)',
    capitalNote: 'Resilient modular reserves across physical energy, water & local food.',
    legalOpsNote: 'Zero single-vendor dependency; direct distribution & proprietary data.',
    graduationGate: 'Endures even if centralized software/digital intermediation hits zero margin.',
  },
];

export const FOUR_FATAL_TRAPS: ReadonlyArray<FatalTrapDef> = [
  {
    id: 'skip-tier3a',
    title: 'Jumping straight to Tier 4A (SaaS) without Tier 3A cash',
    mechanism: 'Pure bootstrapped SaaS eats ~Rp 2.96B Peak Cash Valley (Mo 20) before cumulative recovery at Mo 47.',
    empiricalWarning: 'Private SaaS median EBITDA is 6% — NOT the 35.9% public-company headline.',
    mitigation: 'Fund MVP via the Hybrid M → J Ladder using recurring retainer surplus.',
  },
  {
    id: 'fake-bep',
    title: 'Computing BEP without founder salary & replacement CAC',
    mechanism: 'Ignoring churn replacement makes 120 SaaS users look profitable when real cash BEP is 150 (or 210 under AI compute squeeze).',
    empiricalWarning: 'Service Cap₀ Rp 50M understates real peak funding requirement of ~Rp 197.1M by nearly 4×.',
    mitigation: 'Always use Steady-State Cash BEP = Fixed OpEx ÷ [ GP/Akun − (Churn × CAC) ].',
  },
  {
    id: 'kbli-misclass',
    title: 'KBLI 2025 misclassification & capital blind spot',
    mechanism: 'Labeling custom dev (62019) as SaaS (58200), marketplace (63122) as retail (4791), or overlooking broker capital rules.',
    empiricalWarning: 'Indonesia K-66222 (L-66222) requires Rp 5B broker / Rp 500M PAJK paid-up capital.',
    mitigation: 'Match legal license code directly to revenue model under KBLI 2025 (16 Jun 2026).',
  },
  {
    id: 'power-law',
    title: 'Entering zero-barrier Power Law markets chasing the mean',
    mechanism: 'Creator Economy & viral niches skew extreme rewards to the top decile while the median participant stalls.',
    empiricalWarning: '48.7% of creators earn <USD 10k/yr; US median ~$3,000 vs mean $44,293; top 10% take 62%.',
    mitigation: 'Anchor early income on cashable B2B skills or durable local demand (A/I/G/M) with repeat orders.',
  },
];

export const KBLI_AUDIT_SCENARIOS: ReadonlyArray<KbliAuditScenario> = [
  {
    id: 'audit-saas-ok',
    label: 'Multi-tenant B2B SaaS Subscription',
    declaredCode2020: '58200',
    actualActivity: 'Reusable cloud software sold on recurring subscriptions',
    recommendedCode2020: '58200',
    recommendedCode2025: 'K — 58200',
    severity: 'ok',
    paidUpCapitalRequiredIdr: 0,
    finding: 'Classification aligned with ISIC/KBLI 2025 software publishing category (split from J into K).',
    action: 'Ensure KBLI 2025 transition mapping in OSS and track AI compute cost inside COGS.',
  },
  {
    id: 'audit-custom-dev-trap',
    label: 'Custom Software House Billed as SaaS',
    declaredCode2020: '58200',
    actualActivity: 'Client-specific projects billed by engineer hours',
    recommendedCode2020: '62019',
    recommendedCode2025: 'K — 62019',
    severity: 'warning',
    paidUpCapitalRequiredIdr: 0,
    finding: 'Misclassification trap: custom dev averages 9.9% EBITDA (linear hours), NOT multi-tenant SaaS economics.',
    action: 'Update code to 62019 and manage utilization/milestone billing instead of SaaS CAC multiples.',
  },
  {
    id: 'audit-marketplace-trap',
    label: 'Two-Sided Marketplace Registered as Retail',
    declaredCode2020: '4791',
    actualActivity: 'Transaction platform connecting third-party sellers & buyers',
    recommendedCode2020: '63122',
    recommendedCode2025: 'K — 63122',
    severity: 'warning',
    paidUpCapitalRequiredIdr: 0,
    finding: '4791 is for direct online retail inventory; platform operators belong in 63122 (web portal/marketplace).',
    action: 'Separate marketplace licensing (63122) from own-brand merchant storefronts (4791).',
  },
  {
    id: 'audit-broker-capital',
    label: 'Insurance Broker (Pialang Asuransi) Entry',
    declaredCode2020: '66222',
    actualActivity: 'Independent risk brokerage across multiple insurers',
    recommendedCode2020: '66222',
    recommendedCode2025: 'L — 66222',
    severity: 'critical',
    paidUpCapitalRequiredIdr: 5_000_000_000,
    finding: 'Regulatory capital wall: Indonesia requires minimum paid-up capital Rp 5B (broker) / Rp 500M (PAJK).',
    action: 'Start as licensed agent (66221) if asset-light, or raise statutory capital & OJK approval first.',
  },
  {
    id: 'audit-staffing-dso',
    label: 'Outsourcing / Labor Supply Agency',
    declaredCode2020: '78200',
    actualActivity: 'Monthly payroll workers deployed on client net-60 terms',
    recommendedCode2020: '78200',
    recommendedCode2025: 'O — 78200',
    severity: 'critical',
    paidUpCapitalRequiredIdr: 0,
    finding: 'Extreme cash-cycle danger: operating margin 0.52–5.51% cannot absorb unbacked payroll advances.',
    action: 'Enforce upfront deposit/escrow or shorten DSO before scaling headcount.',
  },
];

export const EMPIRICAL_SECTOR_GAP_MATRIX: ReadonlyArray<SectorCalibrationGap> = [
  {
    sectorId: 'food',
    sectorName: 'Food & Beverage',
    isicCodes: ['I (55–56)', 'A (01–03)'],
    gameAvgMarginPct: 70,
    empiricalMarginLabel: 'F&B ~10–18% net; Agri 4.0% GDP / 25.8% labor',
    empiricalGrossMarginPct: 15,
    gapSeverity: 'inflated',
    scarcityTrend2050: 'T2 → T3 (Food Security Anchor)',
    note: 'Early-game Restaurant margin (70%) accelerates onboarding; consider separating high-survival F&B from thin-margin Agri.',
  },
  {
    sectorId: 'retail',
    sectorName: 'Retail & Commerce',
    isicCodes: ['G (45–47)'],
    gameAvgMarginPct: 55,
    empiricalMarginLabel: '5.48% UE-27 gross operating margin',
    empiricalGrossMarginPct: 5.48,
    gapSeverity: 'inflated',
    scarcityTrend2050: 'T2 → T1 (AI Buying Agent Compression)',
    note: 'Real retail is ultra-thin volume business; separate direct retail (4791) from marketplace (63122).',
  },
  {
    sectorId: 'manufacturing',
    sectorName: 'Manufacturing & Industrial',
    isicCodes: ['C (10–33)'],
    gameAvgMarginPct: 50,
    empiricalMarginLabel: '10.53% UE-27 gross operating margin',
    empiricalGrossMarginPct: 10.53,
    gapSeverity: 'inflated',
    scarcityTrend2050: 'T3 → T2/T4 (Robotics Bifurcation)',
    note: 'High capex barrier; precision robotics keeps value while generic assembly commoditizes.',
  },
  {
    sectorId: 'logistics',
    sectorName: 'Logistics & Transportation',
    isicCodes: ['H (49–53)'],
    gameAvgMarginPct: 48,
    empiricalMarginLabel: 'Courier +7.0%/yr job growth; thin fleet margins',
    empiricalGrossMarginPct: 12,
    gapSeverity: 'abstracted',
    scarcityTrend2050: 'T3 → T3 (Vital Terminals & Ports)',
    note: 'Splits across land/sea/air/cruise/warehouse; missing explicit intermodal port monopoly moat.',
  },
  {
    sectorId: 'realestate',
    sectorName: 'Real Estate & Construction',
    isicCodes: ['L (68)', 'F (41–43)'],
    gameAvgMarginPct: 60,
    empiricalMarginLabel: 'Real Estate 37.12% gross; Constr. ~6–7% VA',
    empiricalGrossMarginPct: 37.12,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T4 → T4 (Perennial Physical Moat)',
    note: 'Closest structural alignment in the game; Construction (F) and Property SPVs (L) could be distinct sub-tiers.',
  },
  {
    sectorId: 'energy',
    sectorName: 'Energy & Resources',
    isicCodes: ['D (35)', 'B (05–09)', 'Missing E (36–39)'],
    gameAvgMarginPct: 58,
    empiricalMarginLabel: 'O&G #6 rev USD 4.0T; Utilities State Grid USD 555B',
    empiricalGrossMarginPct: 28,
    gapSeverity: 'abstracted',
    scarcityTrend2050: 'T4 → T4 (E rises T2 → T4)',
    note: 'High blind spot: Water, Waste & Remediation (E) is the #1 scarcity riser to 2050+ yet lacks a commercial track.',
  },
  {
    sectorId: 'finance',
    sectorName: 'Finance & Investment',
    isicCodes: ['K (64–66)'],
    gameAvgMarginPct: 65,
    empiricalMarginLabel: '25.0% UE-27 gross; Life Ins. USD 1.04B/firm',
    empiricalGrossMarginPct: 25.0,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T4 → T4 (Trust & Underwriting)',
    note: 'Strong Capital Markets expansion exists; add Agent (66221) vs Broker (66222 Rp 5B capital gate) nuance.',
  },
  {
    sectorId: 'tech',
    sectorName: 'Technology & AI',
    isicCodes: ['J (58–63) → KBLI 2025 J/K'],
    gameAvgMarginPct: 68,
    empiricalMarginLabel: 'SaaS 72% GM / 35.9% public EBITDA (6% private)',
    empiricalGrossMarginPct: 72,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T4 → T2/T4 (Extreme Bimodal Split)',
    note: 'Missing explicit AI compute margin-squeeze mechanic (75% → 58% GM) and Custom Dev (62019) contrast.',
  },
  {
    sectorId: 'healthcare',
    sectorName: 'Healthcare & Medical Services',
    isicCodes: ['Q (86–88)'],
    gameAvgMarginPct: 62,
    empiricalMarginLabel: '7.5% US GDP; heavily licensed/regulated',
    empiricalGrossMarginPct: 22,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T3 → T4 (Aging & Longevity Peak)',
    note: 'Clinical care and licensed service delivery remain distinct from the new Frontier Biotechnology & Space Medicine sector.',
  },
  {
    sectorId: 'aerospace',
    sectorName: 'Aerospace & Space',
    isicCodes: ['C (301/303)'],
    gameAvgMarginPct: 66,
    empiricalMarginLabel: 'Global duopoly/oligopoly extreme R&D capex',
    empiricalGrossMarginPct: 18,
    gapSeverity: 'abstracted',
    scarcityTrend2050: 'T3 → T4 (Off-World Frontier)',
    note: 'Properly gated in orbital endgame; mirrors extreme capital & defense regulatory moats.',
  },
  {
    sectorId: 'professional',
    sectorName: 'Professional & Advisory',
    isicCodes: ['M (69–75) → KBLI 2025 N'],
    gameAvgMarginPct: 70,
    empiricalMarginLabel: 'Consulting 20–40%+ gross; CAS 20–30% EBITDA',
    empiricalGrossMarginPct: 35,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T3 → T2/T4 (Liability Advisory Moat)',
    note: 'Now playable as Tier 3A cash engine covering #2 Consulting, #3 Accounting & #4 Engineering.',
  },
  {
    sectorId: 'services',
    sectorName: 'Admin, BPO & Services',
    isicCodes: ['N (77–82), S (94–96) → O/T'],
    gameAvgMarginPct: 59,
    empiricalMarginLabel: 'Staffing 0.5–5.5% op; BPO 13.6% EBITA (−8.1% AI)',
    empiricalGrossMarginPct: 14,
    gapSeverity: 'abstracted',
    scarcityTrend2050: 'T2 → T1/T2 (AI Compression vs Craft)',
    note: 'Now covers N-78200 DSO trap, N-82200 BPO, N-79 Travel/OTA, N-78101 Search & S-96 Craft.',
  },
  {
    sectorId: 'utilities',
    sectorName: 'Water, Waste & Circularity',
    isicCodes: ['E (36–39)'],
    gameAvgMarginPct: 77,
    empiricalMarginLabel: 'Regulated utility monopoly & circular recovery',
    empiricalGrossMarginPct: 32,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T2 → T4 (#1 Scarcity Riser)',
    note: 'Blind spot closed: ISIC E now playable with Clean Water, IPAL, Recycling & Land Remediation.',
  },
  {
    sectorId: 'education_media',
    sectorName: 'Education, Media & Culture',
    isicCodes: ['P (85), R (90–93), J-59'],
    gameAvgMarginPct: 71,
    empiricalMarginLabel: 'Creator median $3k vs mean $44k; live events durable',
    empiricalGrossMarginPct: 28,
    gapSeverity: 'aligned',
    scarcityTrend2050: 'T2 → T3 (Authentic Human Premium)',
    note: 'Separates high-skew Creator Studio from durable Live Events/MICE, Academies & Research Universities.',
  },
  {
    sectorId: 'frontier_biotech',
    sectorName: 'Frontier Biotechnology & Space Medicine',
    isicCodes: ['C-21', 'M-72', 'Q-86'],
    gameAvgMarginPct: 86,
    empiricalMarginLabel: 'Not comparable: pipeline-stage R&D, licensing and milestone economics',
    empiricalGrossMarginPct: null,
    gapSeverity: 'abstracted',
    scarcityTrend2050: 'T4 (Biological Engineering & Mission Health Frontier)',
    note: '86% is an internal simulation input derived from legacy business parameters, not an observed gross margin. Empirical gross-margin comparison is intentionally omitted.',
  },
]; 

/**
 * Evaluates the 7-Step Practical Execution Checklist against the player's live GameState.
 */
export function evaluateExecutionChecklist(
  state: GameState,
  economy: EconomicSummary
): ExecutionChecklistItem[] {
  const activeEntities = state.corporateRegistry.entities.filter((e) => e.isActive && e.status === 'active').length;
  const totalBusinesses = economy.totalBusinessesOwned;
  const cashPositive = economy.netIncomePerSec.m > 0;
  const hasUpgrades = state.upgrades.length > 0;
  const hasResearchOrInfra = state.research.completedResearch.length > 0 || state.essentialServices.enabled;
  const hasTechOrFinance =
    economy.sectors.finance.ownedCompanies > 0 ||
    economy.sectors.tech.ownedCompanies > 0 ||
    economy.sectors.realestate.ownedCompanies > 0;
  const hasMarketOrGlobal =
    state.corporateRegistry.entities.length > 1 ||
    state.expansions.length > 0 ||
    economy.finance.totalInvestmentsValue.m > 0;

  return [
    {
      step: 1,
      title: 'Amankan Survival Runway & Pisahkan Kas',
      description: 'Bangun cadangan kas likuid & pisahkan pembukuan sebelum ekspansi agresif.',
      completed: economy.cash.m > 0 && economy.finance.cashFlowPerSec.m >= 0,
      progressPct: economy.cash.m > 0 ? 100 : 25,
      metricLabel: economy.cash.m > 0 ? 'Cash buffer active' : 'Generate seed cash',
      targetTab: 'dashboard',
    },
    {
      step: 2,
      title: 'Validasi 1–3 Usaha Berbayar (Tahap 0 → T1/T2)',
      description: 'Miliki unit bisnis pertama dengan arus kas positif menutup biaya operasi.',
      completed: totalBusinesses >= 3 && cashPositive,
      progressPct: Math.min(100, Math.round((totalBusinesses / 3) * 100)),
      metricLabel: `${totalBusinesses} / 3 companies`,
      targetTab: 'empire',
    },
    {
      step: 3,
      title: 'Formalisasi Badan Hukum & KBLI 2025',
      description: 'Pastikan entitas hukum aktif dan kode izin usaha sesuai model bisnis.',
      completed: activeEntities >= 1,
      progressPct: activeEntities >= 1 ? 100 : 0,
      metricLabel: `${activeEntities} active entity`,
      targetTab: 'corporate',
    },
    {
      step: 4,
      title: 'Kunci SOP, Rantai Pasok & Margin Stabil',
      description: 'Terapkan upgrade operasional dan kontrol stok agar tidak macet saat ditinggal.',
      completed: hasUpgrades,
      progressPct: Math.min(100, state.upgrades.length * 50),
      metricLabel: `${state.upgrades.length} upgrades active`,
      targetTab: 'operations',
    },
    {
      step: 5,
      title: 'Naik ke Tier 3A / Otomasi AI (R&D)',
      description: 'Aktifkan riset atau infrastruktur esensial untuk menjaga gross margin ≥ 50–60%.',
      completed: hasResearchOrInfra,
      progressPct: hasResearchOrInfra ? 100 : 0,
      metricLabel: `${state.research.completedResearch.length} R&D done`,
      targetTab: 'research',
    },
    {
      step: 6,
      title: 'Tangga Hibrida M → J (Danai Skala Digital/Modal)',
      description: 'Salurkan surplus arus kas ke Finance, Real Estate, atau Tech & AI.',
      completed: hasTechOrFinance,
      progressPct: hasTechOrFinance ? 100 : 0,
      metricLabel: hasTechOrFinance ? 'Tier 3/4 pillar active' : 'Unlock Finance / Tech',
      targetTab: 'empire',
    },
    {
      step: 7,
      title: 'Bangun Moat 2030+ (Diversifikasi & Global)',
      description: 'Perluas entitas lintas negara, portofolio pasar modal, dan ekspansi skala besar.',
      completed: hasMarketOrGlobal,
      progressPct: hasMarketOrGlobal ? 100 : 0,
      metricLabel: `${state.expansions.length} expansions · ${state.corporateRegistry.entities.length} entities`,
      targetTab: 'markets',
    },
  ];
}
