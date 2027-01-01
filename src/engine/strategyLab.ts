import { add, cmp, fromNumber, gt, gte, mulScalar, sub, toNumberClamped, ZERO, type BigNum } from './bigNum';
import { postSimpleJournal } from './regulatory/accounting';
import type {
  EconomicSummary,
  GameState,
  NavTab,
  SectorId,
  StrategyAuditId,
  StrategyDoctrineId,
  StrategyLabState,
  StrategyMandateId,
} from './types';

export interface StrategyDoctrineDef {
  id: StrategyDoctrineId;
  tierLabel: string;
  name: string;
  tagline: string;
  description: string;
  bestWhen: string;
  clickBonusPct: number;
  globalRevBonusPct: number;
  globalExpReductionPct: number;
  valuationBonusPct: number;
  assuranceDiscountPct: number;
  contractionProtectionPct: number;
  focusSectorIds: SectorId[];
  focusSectorRevBonusPct: number;
  focusSectorExpReductionPct: number;
}

export interface StrategyAuditDef {
  id: StrategyAuditId;
  code2020: string;
  code2025: string;
  severity: 'ok' | 'warning' | 'critical';
  title: string;
  trapSummary: string;
  resolutionSummary: string;
  fee: BigNum;
  targetTab: NavTab;
  targetSectorId?: SectorId;
}

export interface StrategyMandateDef {
  id: StrategyMandateId;
  title: string;
  description: string;
  whyItMatters: string;
  rewardCash: BigNum;
  rewardGlobalRevPct: number;
  targetTab: NavTab;
  targetSectorId?: SectorId;
}

export interface StrategyLabModifiers {
  clickMult: number;
  globalRevMult: number;
  globalExpMult: number;
  valuationMult: number;
  assuranceDiscount: number;
  contractionBuffer: number;
  sectorRevMults: Partial<Record<SectorId, number>>;
  sectorExpMults: Partial<Record<SectorId, number>>;
  compliancePct: number;
  activeDoctrineDef: StrategyDoctrineDef | null;
}

export interface StrategyDoctrineEval {
  def: StrategyDoctrineDef;
  active: boolean;
  unlocked: boolean;
  requirementText: string;
  summaryBadges: string[];
}

export interface StrategyAuditEval {
  def: StrategyAuditDef;
  certified: boolean;
  eligible: boolean;
  affordable: boolean;
  requirementText: string;
}

export interface StrategyMandateEval {
  def: StrategyMandateDef;
  claimed: boolean;
  claimable: boolean;
  progressPct: number;
  progressLabel: string;
}

export interface StrategyLabReport {
  state: StrategyLabState;
  modifiers: StrategyLabModifiers;
  doctrines: StrategyDoctrineEval[];
  audits: StrategyAuditEval[];
  mandates: StrategyMandateEval[];
  certifiedAuditCount: number;
  claimedMandateCount: number;
  claimableMandateCount: number;
  readyAuditCount: number;
  portfolioConcentration: {
    topSectorId: SectorId | null;
    topSectorName: string;
    topSharePct: number;
    singlePointRisk: boolean;
  };
}

export const STRATEGY_DOCTRINES: ReadonlyArray<StrategyDoctrineDef> = [
  {
    id: 'bootstrap_cash',
    tierLabel: 'Tahap 0 → Tier 2',
    name: 'Bootstrap Cash Engine',
    tagline: 'Validate fast with zero debt drag on Food, Retail & Core.',
    description:
      'Focuses on fast cash collection and low overhead across starter consumer sectors while boosting Wealth Core manual minting.',
    bestWhen: 'Best early on when building initial liquidity and stabilizing core margin.',
    clickBonusPct: 18,
    globalRevBonusPct: 0,
    globalExpReductionPct: 0,
    valuationBonusPct: 4,
    assuranceDiscountPct: 5,
    contractionProtectionPct: 5,
    focusSectorIds: ['food', 'retail', 'services'],
    focusSectorRevBonusPct: 10,
    focusSectorExpReductionPct: 8,
  },
  {
    id: 'trifecta_hybrid',
    tierLabel: 'Tier 3A → 4A · M → J',
    name: 'Hybrid M→J Retainer Ladder',
    tagline: 'Use high-margin Advisory/CAS surplus to compound Software & Media.',
    description:
      'Channels retainer surplus from Professional Services into high-scalability Tech & AI and Knowledge platforms without outside burn. Extra Tech scaling follows your BEP Reinvest Target.',
    bestWhen: 'Best once you operate 2+ sectors and scale into Tech, Professional, or Media.',
    clickBonusPct: 0,
    globalRevBonusPct: 8,
    globalExpReductionPct: 4,
    valuationBonusPct: 8,
    assuranceDiscountPct: 8,
    contractionProtectionPct: 10,
    focusSectorIds: ['professional', 'tech', 'education_media'],
    focusSectorRevBonusPct: 18,
    focusSectorExpReductionPct: 6,
  },
  {
    id: 'oligopoly_moat',
    tierLabel: 'Tier 3B / 4B · Heavy Moat',
    name: 'Oligopoly & License Moat',
    tagline: 'Defend capital-intensive Finance, Real Estate, Industry & Logistics.',
    description:
      'Compresses regulatory assurance overhead on balance-sheet heavy verticals while rewarding long-duration institutional assets.',
    bestWhen: 'Best when expanding capital markets, real estate, logistics fleets, or manufacturing.',
    clickBonusPct: 0,
    globalRevBonusPct: 6,
    globalExpReductionPct: 5,
    valuationBonusPct: 14,
    assuranceDiscountPct: 18,
    contractionProtectionPct: 15,
    focusSectorIds: ['finance', 'realestate', 'manufacturing', 'logistics', 'aerospace'],
    focusSectorRevBonusPct: 15,
    focusSectorExpReductionPct: 8,
  },
  {
    id: 'scarcity_horizon',
    tierLabel: 'Tier 4C · 2030 → ∞',
    name: '2050 Scarcity Horizon',
    tagline: 'Lock thermodynamic moats across Energy, Water, Health & Food.',
    description:
      'Built for late-cycle resilience: protects margins during macroeconomic Contraction and multiplies physical-scarcity leaders.',
    bestWhen: 'Best when Energy, Utilities, or Healthcare anchor your portfolio.',
    clickBonusPct: 0,
    globalRevBonusPct: 10,
    globalExpReductionPct: 6,
    valuationBonusPct: 16,
    assuranceDiscountPct: 15,
    contractionProtectionPct: 25,
    focusSectorIds: ['energy', 'utilities', 'healthcare', 'realestate', 'food'],
    focusSectorRevBonusPct: 20,
    focusSectorExpReductionPct: 10,
  },
];

export const STRATEGY_AUDITS: ReadonlyArray<StrategyAuditDef> = [
  {
    id: 'oss_core_alignment',
    code2020: 'A–U Core',
    code2025: 'A–V (16 Jun 2026)',
    severity: 'ok',
    title: 'OSS & KBLI 2025 Entity Alignment',
    trapSummary: 'Outdated KBLI 2020 filings freeze trade permits once OSS switches to 22-category A–V rules.',
    resolutionSummary: 'Verifies your active parent entity and reconciles operating licenses for −8% assurance drag & +3% valuation.',
    fee: ZERO,
    targetTab: 'corporate',
  },
  {
    id: 'marketplace_vs_retail',
    code2020: '4791 vs 63122',
    code2025: 'G-4791 / K-63122',
    severity: 'warning',
    title: 'Marketplace Platform vs Storefront Split',
    trapSummary: 'Registering a two-sided marketplace as retail (4791) mixes third-party GMV with owned inventory liability.',
    resolutionSummary: 'Separates direct merchant inventory from digital platform clearing (−8% assurance drag & +3% valuation).',
    fee: fromNumber(250),
    targetTab: 'empire',
    targetSectorId: 'retail',
  },
  {
    id: 'custom_dev_vs_saas',
    code2020: '62019 vs 58200',
    code2025: 'K-62019 / K-58200',
    severity: 'warning',
    title: 'Custom Dev Hours vs Multi-Tenant SaaS',
    trapSummary: 'Treating 9.9%-EBITDA custom engineering shops like 72%-GM SaaS burns cash on unrecoverable CAC.',
    resolutionSummary: 'Enforces SOP milestone pricing vs reusable IP accounting (−8% assurance drag & +3% valuation).',
    fee: fromNumber(1_500),
    targetTab: 'upgrades',
  },
  {
    id: 'staffing_dso_escrow',
    code2020: 'N — 78200',
    code2025: 'O — 78200',
    severity: 'critical',
    title: 'Anti-Talangan Working Capital Escrow',
    trapSummary: 'Thin 0.5–5.5% staffing & agency margins collapse when advancing payroll over 60-day client terms.',
    resolutionSummary: 'Certifies positive operating cash buffer & client deposit escrow (−8% assurance drag & +3% valuation).',
    fee: fromNumber(3_000),
    targetTab: 'operations',
  },
  {
    id: 'broker_vs_agent',
    code2020: '66221 vs 66222',
    code2025: 'L-66221 / L-66222',
    severity: 'critical',
    title: 'OJK Capital Wall: Agent vs Broker (Rp 5B)',
    trapSummary: 'Independent brokerage (66222) legally triggers Rp 5B paid-up capital; asset-light entrants must start as Agent (66221).',
    resolutionSummary: 'Locks compliant financial licensing tier & balance-sheet reserve (−8% assurance drag & +3% valuation).',
    fee: fromNumber(10_000),
    targetTab: 'empire',
    targetSectorId: 'finance',
  },
  {
    id: 'circular_utility_permit',
    code2020: 'D-35 / E-36–39',
    code2025: 'D-35 / E-36–39',
    severity: 'ok',
    title: 'Circular Water, Waste & Grid Compliance',
    trapSummary: 'Utilities and remediation (ISIC E, rising T2 → T4) fail inspections without audited environmental & reserve standards.',
    resolutionSummary: 'Certifies circular resource compliance & lowers regulatory cost (−8% assurance drag & +3% valuation).',
    fee: fromNumber(25_000),
    targetTab: 'empire',
    targetSectorId: 'utilities',
  },
];

export const STRATEGY_MANDATES: ReadonlyArray<StrategyMandateDef> = [
  {
    id: 'mandate_first_doctrine',
    title: 'Activate Your First Corporate Doctrine',
    description: 'Own at least 1 operating company and commit your empire to an active strategic posture.',
    whyItMatters: 'Turns passive operations into compounding sector bonuses.',
    rewardCash: fromNumber(150),
    rewardGlobalRevPct: 2,
    targetTab: 'taxonomy',
  },
  {
    id: 'mandate_audit_shield',
    title: 'Certify 2 KBLI 2025 Portfolio Audits',
    description: 'Resolve at least 2 regulatory classification audits in Strategy Lab.',
    whyItMatters: 'Eliminates hidden assurance overhead and unlocks clean cross-sector scaling.',
    rewardCash: fromNumber(2_500),
    rewardGlobalRevPct: 2,
    targetTab: 'taxonomy',
  },
  {
    id: 'mandate_multi_sector',
    title: 'Eliminate Single-Point-of-Failure Risk',
    description: 'Operate profitable assets across 3+ distinct industry sectors simultaneously.',
    whyItMatters: 'Protects treasury cash flow against sector-specific demand or AI disruption shocks.',
    rewardCash: fromNumber(15_000),
    rewardGlobalRevPct: 2,
    targetTab: 'industries',
  },
  {
    id: 'mandate_trifecta_bridge',
    title: 'Complete the Tier 3A → 4A M→J Bridge',
    description: 'Combine 3+ SOP Upgrades with an operating firm in Professional, Tech & AI, or Finance.',
    whyItMatters: 'Proves the Hybrid Ladder: steady cash flow funding scalable IP without dilution.',
    rewardCash: fromNumber(75_000),
    rewardGlobalRevPct: 2,
    targetTab: 'empire',
    targetSectorId: 'tech',
  },
  {
    id: 'mandate_scarcity_anchor',
    title: 'Anchor 2050 Thermodynamic Scarcity',
    description: 'Operate 5+ sectors including Energy or Water & Circularity (or complete a Global Expansion).',
    whyItMatters: 'Secures long-horizon physical bottlenecks rated Tier 4 for 2030–2050+.',
    rewardCash: fromNumber(500_000),
    rewardGlobalRevPct: 2,
    targetTab: 'empire',
    targetSectorId: 'utilities',
  },
];

const DOCTRINE_IDS = new Set<StrategyDoctrineId>(STRATEGY_DOCTRINES.map((d) => d.id));
const AUDIT_IDS = new Set<StrategyAuditId>(STRATEGY_AUDITS.map((a) => a.id));
const MANDATE_IDS = new Set<StrategyMandateId>(STRATEGY_MANDATES.map((m) => m.id));

export const DOCTRINE_MAP: Record<StrategyDoctrineId, StrategyDoctrineDef> = Object.fromEntries(
  STRATEGY_DOCTRINES.map((d) => [d.id, d])
) as Record<StrategyDoctrineId, StrategyDoctrineDef>;

export const AUDIT_MAP: Record<StrategyAuditId, StrategyAuditDef> = Object.fromEntries(
  STRATEGY_AUDITS.map((a) => [a.id, a])
) as Record<StrategyAuditId, StrategyAuditDef>;

export const MANDATE_MAP: Record<StrategyMandateId, StrategyMandateDef> = Object.fromEntries(
  STRATEGY_MANDATES.map((m) => [m.id, m])
) as Record<StrategyMandateId, StrategyMandateDef>;

export function createInitialStrategyLabState(): StrategyLabState {
  return {
    activeDoctrine: null,
    certifiedAudits: [],
    claimedMandates: [],
    hybridReinvestTargetPct: 65,
  };
}

export function normalizeStrategyLabState(raw?: unknown): StrategyLabState {
  const base = createInitialStrategyLabState();
  if (typeof raw !== 'object' || raw === null) return base;
  const obj = raw as Record<string, unknown>;

  const activeDoctrine =
    typeof obj.activeDoctrine === 'string' && DOCTRINE_IDS.has(obj.activeDoctrine as StrategyDoctrineId)
      ? (obj.activeDoctrine as StrategyDoctrineId)
      : null;

  const certifiedAudits = Array.isArray(obj.certifiedAudits)
    ? [...new Set(obj.certifiedAudits.filter((id): id is StrategyAuditId => typeof id === 'string' && AUDIT_IDS.has(id as StrategyAuditId)))]
    : [];

  const claimedMandates = Array.isArray(obj.claimedMandates)
    ? [...new Set(obj.claimedMandates.filter((id): id is StrategyMandateId => typeof id === 'string' && MANDATE_IDS.has(id as StrategyMandateId)))]
    : [];

  const rawPct = Number(obj.hybridReinvestTargetPct);
  const hybridReinvestTargetPct = Number.isFinite(rawPct)
    ? Math.max(20, Math.min(95, Math.round(rawPct / 5) * 5))
    : 65;

  return {
    activeDoctrine,
    certifiedAudits,
    claimedMandates,
    hybridReinvestTargetPct,
  };
}

export function resetStrategyLabForAscension(prev?: StrategyLabState): StrategyLabState {
  const normalized = normalizeStrategyLabState(prev);
  return {
    activeDoctrine: null,
    certifiedAudits: [],
    claimedMandates: [],
    hybridReinvestTargetPct: normalized.hybridReinvestTargetPct,
  };
}

/**
 * Pure modifier computation called by computeEconomy().
 * Guaranteed neutral (1.0 / 0) when state.strategyLab is uninitialized or unactivated,
 * preserving exact Day-0 math invariants across all legacy tests.
 */
export function getStrategyLabEffects(state: GameState): StrategyLabModifiers {
  const lab = normalizeStrategyLabState(state.strategyLab);
  let clickMult = 1;
  let globalRevMult = 1;
  let globalExpMult = 1;
  let valuationMult = 1;
  let assuranceDiscount = 0;
  let contractionBuffer = 0;
  const sectorRevMults: Partial<Record<SectorId, number>> = {};
  const sectorExpMults: Partial<Record<SectorId, number>> = {};

  const activeDoctrineDef = lab.activeDoctrine ? DOCTRINE_MAP[lab.activeDoctrine] ?? null : null;
  if (activeDoctrineDef) {
    clickMult *= 1 + activeDoctrineDef.clickBonusPct / 100;
    globalRevMult *= 1 + activeDoctrineDef.globalRevBonusPct / 100;
    globalExpMult *= 1 - activeDoctrineDef.globalExpReductionPct / 100;
    valuationMult *= 1 + activeDoctrineDef.valuationBonusPct / 100;
    assuranceDiscount += activeDoctrineDef.assuranceDiscountPct / 100;
    contractionBuffer += activeDoctrineDef.contractionProtectionPct / 100;

    // Hybrid Reinvest Target tilts Trifecta M->J focus bonus between Tech/Media vs Advisory
    const hybridTilt =
      activeDoctrineDef.id === 'trifecta_hybrid'
        ? (lab.hybridReinvestTargetPct - 50) * 0.0012 // e.g. 80% => +3.6% extra tech rev
        : 0;

    for (const sId of activeDoctrineDef.focusSectorIds) {
      const extraRev =
        activeDoctrineDef.id === 'trifecta_hybrid' && (sId === 'tech' || sId === 'education_media')
          ? hybridTilt
          : 0;
      sectorRevMults[sId] = (sectorRevMults[sId] ?? 1) * (1 + activeDoctrineDef.focusSectorRevBonusPct / 100 + extraRev);
      sectorExpMults[sId] = (sectorExpMults[sId] ?? 1) * (1 - activeDoctrineDef.focusSectorExpReductionPct / 100);
    }
  }

  // Each certified KBLI Audit lowers recurring regulatory assurance drag by 8% & lifts valuation +3%
  if (lab.certifiedAudits.length > 0) {
    assuranceDiscount += lab.certifiedAudits.length * 0.08;
    valuationMult *= 1 + lab.certifiedAudits.length * 0.03;
  }

  // Each claimed Strategic Mandate grants +2% permanent global compounding revenue
  if (lab.claimedMandates.length > 0) {
    globalRevMult *= 1 + lab.claimedMandates.length * 0.02;
  }

  const auditWeight = (lab.certifiedAudits.length / STRATEGY_AUDITS.length) * 65;
  const doctrineWeight = activeDoctrineDef ? 20 : 0;
  const mandateWeight = (lab.claimedMandates.length / STRATEGY_MANDATES.length) * 15;
  const compliancePct = Math.round(Math.min(100, auditWeight + doctrineWeight + mandateWeight));

  return {
    clickMult,
    globalRevMult,
    globalExpMult,
    valuationMult,
    assuranceDiscount: Math.min(0.65, assuranceDiscount),
    contractionBuffer: Math.min(0.3, contractionBuffer),
    sectorRevMults,
    sectorExpMults,
    compliancePct,
    activeDoctrineDef,
  };
}

function checkDoctrineUnlock(
  def: StrategyDoctrineDef,
  state: GameState,
  economy: EconomicSummary
): { unlocked: boolean; requirementText: string } {
  switch (def.id) {
    case 'bootstrap_cash': {
      const unlocked = economy.totalBusinessesOwned >= 1;
      return {
        unlocked,
        requirementText: unlocked ? 'Ready to activate (Free)' : 'Own at least 1 company to activate',
      };
    }
    case 'trifecta_hybrid': {
      const unlocked = economy.activeSectorCount >= 2 && economy.totalBusinessesOwned >= 4;
      return {
        unlocked,
        requirementText: unlocked
          ? 'Unlocked (2+ sectors · 4+ companies)'
          : `Requires 2 active sectors & 4 companies (${economy.activeSectorCount}/2 sectors, ${economy.totalBusinessesOwned}/4 co.)`,
      };
    }
    case 'oligopoly_moat': {
      const assetMin = fromNumber(100_000);
      const unlocked = economy.activeSectorCount >= 4 && gte(economy.totalAssets, assetMin);
      return {
        unlocked,
        requirementText: unlocked
          ? 'Unlocked (4+ sectors · $100K+ assets)'
          : `Requires 4 active sectors & $100K total assets (${economy.activeSectorCount}/4 sectors)`,
      };
    }
    case 'scarcity_horizon': {
      const hasScarcityPillar =
        economy.sectors.energy.ownedCompanies > 0 ||
        economy.sectors.utilities.ownedCompanies > 0 ||
        economy.sectors.healthcare.ownedCompanies > 0;
      const unlocked = economy.activeSectorCount >= 5 && hasScarcityPillar;
      return {
        unlocked,
        requirementText: unlocked
          ? 'Unlocked (5+ sectors · Physical Scarcity Anchor)'
          : `Requires 5 active sectors & ownership in Energy, Utilities, or Healthcare (${economy.activeSectorCount}/5 sectors)`,
      };
    }
  }
}

function checkAuditEligibility(
  def: StrategyAuditDef,
  state: GameState,
  economy: EconomicSummary
): { eligible: boolean; requirementText: string } {
  const activeEntities = state.corporateRegistry.entities.filter((e) => e.isActive && e.status === 'active').length;
  switch (def.id) {
    case 'oss_core_alignment': {
      const ok = activeEntities >= 1 && economy.totalBusinessesOwned >= 1;
      return {
        eligible: ok,
        requirementText: ok ? 'Entity & business portfolio verified' : 'Requires 1 active legal entity & 1 operating business',
      };
    }
    case 'marketplace_vs_retail': {
      const hasTrade = economy.sectors.retail.ownedCompanies > 0 || economy.sectors.tech.ownedCompanies > 0;
      return {
        eligible: hasTrade,
        requirementText: hasTrade
          ? 'Retail / Tech channel verified'
          : 'Requires at least 1 company in Retail or Tech & AI',
      };
    }
    case 'custom_dev_vs_saas': {
      const ok = economy.totalBusinessesOwned >= 2 && state.upgrades.length >= 1;
      return {
        eligible: ok,
        requirementText: ok
          ? 'SOP upgrade & scale verified'
          : `Requires 2+ businesses & 1+ SOP Upgrade (${economy.totalBusinessesOwned}/2 co., ${state.upgrades.length}/1 upg)`,
      };
    }
    case 'staffing_dso_escrow': {
      const ok = economy.totalBusinessesOwned >= 3 && gt(economy.netIncomePerSec, ZERO);
      return {
        eligible: ok,
        requirementText: ok
          ? 'Positive cash margin verified'
          : `Requires 3+ businesses & positive net income (${economy.totalBusinessesOwned}/3 co.)`,
      };
    }
    case 'broker_vs_agent': {
      const ok = economy.sectors.finance.unlocked || gte(economy.totalAssets, fromNumber(25_000));
      return {
        eligible: ok,
        requirementText: ok
          ? 'Finance capital reserve verified'
          : 'Unlock Finance sector or hold $25K+ total assets',
      };
    }
    case 'circular_utility_permit': {
      const hasGrid =
        economy.sectors.utilities.ownedCompanies > 0 ||
        economy.sectors.energy.ownedCompanies > 0 ||
        state.essentialServices.enabled;
      return {
        eligible: hasGrid,
        requirementText: hasGrid
          ? 'Utility / circular grid presence verified'
          : 'Operate Utilities, Energy, or activate Essential Infrastructure',
      };
    }
  }
}

function checkMandateProgress(
  def: StrategyMandateDef,
  state: GameState,
  economy: EconomicSummary,
  lab: StrategyLabState
): { claimable: boolean; progressPct: number; progressLabel: string } {
  switch (def.id) {
    case 'mandate_first_doctrine': {
      const hasBiz = economy.totalBusinessesOwned >= 1;
      const hasDoc = lab.activeDoctrine !== null;
      const claimable = hasBiz && hasDoc;
      const progressPct = (hasBiz ? 50 : 0) + (hasDoc ? 50 : 0);
      return {
        claimable,
        progressPct,
        progressLabel: claimable ? 'Ready to claim' : `${hasBiz ? 1 : 0}/1 co. · ${hasDoc ? 1 : 0}/1 doctrine`,
      };
    }
    case 'mandate_audit_shield': {
      const count = lab.certifiedAudits.length;
      const claimable = count >= 2;
      return {
        claimable,
        progressPct: Math.min(100, Math.round((count / 2) * 100)),
        progressLabel: `${Math.min(count, 2)} / 2 audits certified`,
      };
    }
    case 'mandate_multi_sector': {
      const count = economy.activeSectorCount;
      const prof = gt(economy.netIncomePerSec, ZERO);
      const claimable = count >= 3 && prof;
      return {
        claimable,
        progressPct: Math.min(100, Math.round((Math.min(count, 3) / 3) * (prof ? 100 : 80))),
        progressLabel: `${count} / 3 active sectors${prof ? '' : ' (need net +)'}`,
      };
    }
    case 'mandate_trifecta_bridge': {
      const hasBridgeSector =
        economy.sectors.professional.ownedCompanies > 0 ||
        economy.sectors.tech.ownedCompanies > 0 ||
        economy.sectors.finance.ownedCompanies > 0;
      const upgCount = state.upgrades.length;
      const claimable = hasBridgeSector && upgCount >= 3;
      const pct = Math.min(100, Math.round((Math.min(upgCount, 3) / 3) * 60 + (hasBridgeSector ? 40 : 0)));
      return {
        claimable,
        progressPct: pct,
        progressLabel: `${Math.min(upgCount, 3)}/3 upgrades · ${hasBridgeSector ? 'Tier 3/4 pillar active' : 'Need Tech/Prof/Finance'}`,
      };
    }
    case 'mandate_scarcity_anchor': {
      const secCount = economy.activeSectorCount;
      const hasPhysicalMoat =
        economy.sectors.utilities.ownedCompanies > 0 ||
        economy.sectors.energy.ownedCompanies > 0 ||
        state.expansions.length >= 1;
      const claimable = secCount >= 5 && hasPhysicalMoat;
      const pct = Math.min(100, Math.round((Math.min(secCount, 5) / 5) * 65 + (hasPhysicalMoat ? 35 : 0)));
      return {
        claimable,
        progressPct: pct,
        progressLabel: `${secCount}/5 sectors · ${hasPhysicalMoat ? 'Scarcity pillar online' : 'Need Energy/Utilities/Expansion'}`,
      };
    }
  }
}

export function evaluateStrategyLabStatus(state: GameState, economy: EconomicSummary): StrategyLabReport {
  const lab = normalizeStrategyLabState(state.strategyLab);
  const modifiers = getStrategyLabEffects(state);

  const doctrines: StrategyDoctrineEval[] = STRATEGY_DOCTRINES.map((def) => {
    const check = checkDoctrineUnlock(def, state, economy);
    const summaryBadges: string[] = [];
    if (def.focusSectorRevBonusPct > 0) summaryBadges.push(`+${def.focusSectorRevBonusPct}% Focus Rev`);
    if (def.globalRevBonusPct > 0) summaryBadges.push(`+${def.globalRevBonusPct}% Global Rev`);
    if (def.clickBonusPct > 0) summaryBadges.push(`+${def.clickBonusPct}% Core Click`);
    if (def.valuationBonusPct > 0) summaryBadges.push(`+${def.valuationBonusPct}% Valuation`);
    if (def.contractionProtectionPct >= 15) summaryBadges.push(`-${def.contractionProtectionPct}% Cycle Stress`);
    return {
      def,
      active: lab.activeDoctrine === def.id,
      unlocked: check.unlocked,
      requirementText: check.requirementText,
      summaryBadges,
    };
  });

  const audits: StrategyAuditEval[] = STRATEGY_AUDITS.map((def) => {
    const certified = lab.certifiedAudits.includes(def.id);
    const check = checkAuditEligibility(def, state, economy);
    return {
      def,
      certified,
      eligible: check.eligible,
      affordable: gte(state.cash, def.fee),
      requirementText: check.requirementText,
    };
  });

  const mandates: StrategyMandateEval[] = STRATEGY_MANDATES.map((def) => {
    const claimed = lab.claimedMandates.includes(def.id);
    const prog = checkMandateProgress(def, state, economy, lab);
    return {
      def,
      claimed,
      claimable: !claimed && prog.claimable,
      progressPct: claimed ? 100 : prog.progressPct,
      progressLabel: claimed ? 'Claimed' : prog.progressLabel,
    };
  });

  // Portfolio sector concentration analysis
  const activeSectors = Object.values(economy.sectors)
    .filter((s) => gt(s.revenuePerSec, ZERO))
    .sort((a, b) => cmp(b.revenuePerSec, a.revenuePerSec));
  const totalSectorRev = activeSectors.reduce((acc, s) => add(acc, s.revenuePerSec), ZERO);
  const topSector = activeSectors[0] ?? null;
  const topSharePct =
    topSector && gt(totalSectorRev, ZERO)
      ? Math.min(100, Math.round(toNumberClamped(mulScalar(topSector.revenuePerSec, 100)) / Math.max(1e-9, toNumberClamped(totalSectorRev))))
      : 0;

  return {
    state: lab,
    modifiers,
    doctrines,
    audits,
    mandates,
    certifiedAuditCount: lab.certifiedAudits.length,
    claimedMandateCount: lab.claimedMandates.length,
    claimableMandateCount: mandates.filter((m) => m.claimable).length,
    readyAuditCount: audits.filter((a) => !a.certified && a.eligible && a.affordable).length,
    portfolioConcentration: {
      topSectorId: topSector ? topSector.def.id : null,
      topSectorName: topSector ? topSector.def.shortName : 'None',
      topSharePct,
      singlePointRisk: economy.totalBusinessesOwned > 0 && economy.activeSectorCount <= 1,
    },
  };
}

export function applySetStrategyDoctrine(
  state: GameState,
  economy: EconomicSummary,
  doctrineId: StrategyDoctrineId
): { state: GameState; ok: boolean; message: string } {
  const def = DOCTRINE_MAP[doctrineId];
  if (!def) return { state, ok: false, message: 'Doctrine not found' };

  const current = normalizeStrategyLabState(state.strategyLab);
  if (current.activeDoctrine === doctrineId) {
    return { state, ok: false, message: `${def.name} is already active` };
  }

  const check = checkDoctrineUnlock(def, state, economy);
  if (!check.unlocked) {
    return { state, ok: false, message: check.requirementText };
  }

  return {
    state: {
      ...state,
      strategyLab: {
        ...current,
        activeDoctrine: doctrineId,
      },
    },
    ok: true,
    message: `Doctrine Activated: ${def.name}`,
  };
}

export function applyCertifyStrategyAudit(
  state: GameState,
  economy: EconomicSummary,
  auditId: StrategyAuditId
): { state: GameState; ok: boolean; message: string } {
  const def = AUDIT_MAP[auditId];
  if (!def) return { state, ok: false, message: 'Audit item not found' };

  const current = normalizeStrategyLabState(state.strategyLab);
  if (current.certifiedAudits.includes(auditId)) {
    return { state, ok: false, message: `${def.title} is already certified` };
  }

  const check = checkAuditEligibility(def, state, economy);
  if (!check.eligible) {
    return { state, ok: false, message: check.requirementText };
  }

  if (!gte(state.cash, def.fee)) {
    return { state, ok: false, message: 'Insufficient liquid cash for compliance audit filing' };
  }

  let nextRegistry = state.corporateRegistry;
  if (gt(def.fee, ZERO)) {
    const entity = nextRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? nextRegistry.entities[0];
    if (entity) {
      const journal = postSimpleJournal(nextRegistry, {
        transactionId: `strategy-audit:${auditId}:${nextRegistry.nextJournalSequence}`,
        entityId: entity.id,
        description: `KBLI 2025 compliance certification — ${def.title}`,
        postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
        sourceType: 'asset_upgrade',
        debitAccount: 'ASSET.BUSINESS_IMPROVEMENTS',
        creditAccount: 'ASSET.CASH',
        amount: def.fee,
        currency: entity.functionalCurrency,
      });
      if (!journal.ok) {
        return { state, ok: false, message: 'Could not post compliance filing journal.' };
      }
      nextRegistry = journal.registry;
    }
  }

  return {
    state: {
      ...state,
      cash: sub(state.cash, def.fee),
      corporateRegistry: nextRegistry,
      strategyLab: {
        ...current,
        certifiedAudits: [...current.certifiedAudits, auditId],
      },
    },
    ok: true,
    message: `Certified KBLI Audit: ${def.title} (−8% Assurance Drag, +3% Valuation)`,
  };
}

export function applyClaimStrategyMandate(
  state: GameState,
  economy: EconomicSummary,
  mandateId: StrategyMandateId
): { state: GameState; ok: boolean; message: string } {
  const def = MANDATE_MAP[mandateId];
  if (!def) return { state, ok: false, message: 'Strategic mandate not found' };

  const current = normalizeStrategyLabState(state.strategyLab);
  if (current.claimedMandates.includes(mandateId)) {
    return { state, ok: false, message: `${def.title} already claimed` };
  }

  const prog = checkMandateProgress(def, state, economy, current);
  if (!prog.claimable) {
    return { state, ok: false, message: `Mandate incomplete (${prog.progressLabel})` };
  }

  let nextRegistry = state.corporateRegistry;
  if (gt(def.rewardCash, ZERO)) {
    const entity = nextRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? nextRegistry.entities[0];
    if (entity) {
      const journal = postSimpleJournal(nextRegistry, {
        transactionId: `strategy-mandate:${mandateId}:${nextRegistry.nextJournalSequence}`,
        entityId: entity.id,
        description: `Strategic Mandate completion grant — ${def.title}`,
        postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
        sourceType: 'adjustment',
        debitAccount: 'ASSET.CASH',
        creditAccount: 'REVENUE.STRATEGIC_GRANT',
        amount: def.rewardCash,
        currency: entity.functionalCurrency,
      });
      if (!journal.ok) {
        return { state, ok: false, message: 'Could not post strategic grant journal.' };
      }
      nextRegistry = journal.registry;
    }
  }

  return {
    state: {
      ...state,
      cash: add(state.cash, def.rewardCash),
      lifetimeEarned: add(state.lifetimeEarned, def.rewardCash),
      runEarned: add(state.runEarned, def.rewardCash),
      lifetimeNetProfit: add(state.lifetimeNetProfit, def.rewardCash),
      corporateRegistry: nextRegistry,
      strategyLab: {
        ...current,
        claimedMandates: [...current.claimedMandates, mandateId],
      },
    },
    ok: true,
    message: `Mandate Claimed: ${def.title} (+${def.rewardGlobalRevPct}% Permanent Global Revenue)`,
  };
}

export function applyHybridReinvestTarget(
  state: GameState,
  targetPct: number
): { state: GameState; ok: boolean; message: string } {
  const current = normalizeStrategyLabState(state.strategyLab);
  const clamped = Math.max(20, Math.min(95, Math.round(targetPct / 5) * 5));
  return {
    state: {
      ...state,
      strategyLab: {
        ...current,
        hybridReinvestTargetPct: clamped,
      },
    },
    ok: true,
    message: `Hybrid M→J surplus allocation target saved at ${clamped}%`,
  };
}
