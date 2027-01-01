import { gte, log10, pow10, type BigNum } from '../bigNum';
import type { AchievementDef, WealthMilestoneDef } from '../types';
import { SECTORS } from './industries';

/**
 * Full Short-Scale Wealth Milestones from Thousand (10^3) through
 * Vigintillion (10^63), Googol (10^100), and static Omega Horizons to 10^200.
 * Beyond 10^200, dynamic Omega Horizon milestones generate deterministically.
 */
const COMPLETE_ECOSYSTEM_SECTOR_REQUIREMENT = Math.min(10, SECTORS.length);

export const WEALTH_MILESTONES: ReadonlyArray<WealthMilestoneDef> = [
  { id: 'ms_thousand', name: 'Thousand', target: pow10(3), scaleLabel: '10³', description: 'First four-figure capital foundation.', rewardClickMult: 1.1, visualTier: 'obsidian' },
  { id: 'ms_million', name: 'Million', target: pow10(6), scaleLabel: '10⁶', description: 'Crossed into institutional solvency.', rewardGlobalRevMult: 1.15, visualTier: 'brass' },
  { id: 'ms_billion', name: 'Billion', target: pow10(9), scaleLabel: '10⁹', description: 'Commanding multinational influence.', rewardGlobalRevMult: 1.2, visualTier: 'brass' },
  { id: 'ms_trillion', name: 'Trillion', target: pow10(12), scaleLabel: '10¹²', description: 'Sovereign-scale wealth unlocked Ascension.', rewardGlobalRevMult: 1.25, visualTier: 'gold' },
  { id: 'ms_quadrillion', name: 'Quadrillion', target: pow10(15), scaleLabel: '10¹⁵', description: 'Surpassing planetary annual GDP.', rewardGlobalRevMult: 1.3, visualTier: 'gold' },
  { id: 'ms_quintillion', name: 'Quintillion', target: pow10(18), scaleLabel: '10¹⁸', description: 'Ten-sector economic integration.', rewardGlobalRevMult: 1.35, visualTier: 'gold' },
  { id: 'ms_sextillion', name: 'Sextillion', target: pow10(21), scaleLabel: '10²¹', description: 'Cosmic Tokens now resonate on Ascension.', rewardGlobalRevMult: 1.4, visualTier: 'solar' },
  { id: 'ms_septillion', name: 'Septillion', target: pow10(24), scaleLabel: '10²⁴', description: 'Orbital manufacturing dominance.', rewardGlobalRevMult: 1.4, visualTier: 'solar' },
  { id: 'ms_octillion', name: 'Octillion', target: pow10(27), scaleLabel: '10²⁷', description: 'Quantum industrial orchestration.', rewardGlobalRevMult: 1.5, visualTier: 'solar' },
  { id: 'ms_nonillion', name: 'Nonillion', target: pow10(30), scaleLabel: '10³⁰', description: 'Crossed thirty orders of magnitude.', rewardGlobalRevMult: 1.5, visualTier: 'cosmic' },
  { id: 'ms_decillion', name: 'Decillion', target: pow10(33), scaleLabel: '10³³', description: 'Deep-space energy network maturity.', rewardGlobalRevMult: 1.6, visualTier: 'cosmic' },
  { id: 'ms_undecillion', name: 'Undecillion', target: pow10(36), scaleLabel: '10³⁶', description: 'Self-replicating industrial frontiers.', rewardGlobalRevMult: 1.6, visualTier: 'cosmic' },
  { id: 'ms_duodecillion', name: 'Duodecillion', target: pow10(39), scaleLabel: '10³⁹', description: 'Autonomous interplanetary corridors.', rewardGlobalRevMult: 1.7, visualTier: 'cosmic' },
  { id: 'ms_tredecillion', name: 'Tredecillion', target: pow10(42), scaleLabel: '10⁴²', description: 'Stellar extraction equilibrium.', rewardGlobalRevMult: 1.7, visualTier: 'cosmic' },
  { id: 'ms_quattuordecillion', name: 'Quattuordecillion', target: pow10(45), scaleLabel: '10⁴⁵', description: 'Forty-five orders of sovereign scale.', rewardGlobalRevMult: 1.8, visualTier: 'cosmic' },
  { id: 'ms_quindecillion', name: 'Quindecillion', target: pow10(48), scaleLabel: '10⁴⁸', description: 'Capital velocity beyond comprehension.', rewardGlobalRevMult: 1.8, visualTier: 'cosmic' },
  { id: 'ms_sexdecillion', name: 'Sexdecillion', target: pow10(51), scaleLabel: '10⁵¹', description: 'Multi-star supply networks active.', rewardGlobalRevMult: 1.9, visualTier: 'cosmic' },
  { id: 'ms_septendecillion', name: 'Septendecillion', target: pow10(54), scaleLabel: '10⁵⁴', description: 'Approaching the Vigintillion threshold.', rewardGlobalRevMult: 2, visualTier: 'cosmic' },
  { id: 'ms_octodecillion', name: 'Octodecillion', target: pow10(57), scaleLabel: '10⁵⁷', description: 'Outer horizon of classical economics.', rewardGlobalRevMult: 2, visualTier: 'infinity' },
  { id: 'ms_novemdecillion', name: 'Novemdecillion', target: pow10(60), scaleLabel: '10⁶⁰', description: 'Final stride before Vigintillion.', rewardGlobalRevMult: 2.2, visualTier: 'infinity' },
  { id: 'ms_vigintillion', name: 'Vigintillion', target: pow10(63), scaleLabel: '10⁶³', description: 'Titular summit reached. Infinity Shards unlocked.', rewardGlobalRevMult: 3, visualTier: 'infinity' },
  { id: 'ms_googol', name: 'Googol', target: pow10(100), scaleLabel: '10¹⁰⁰', description: 'Transcendence Energy unlocked. Still not the end.', rewardGlobalRevMult: 5, visualTier: 'infinity' },
  { id: 'ms_beyond_googol_1', name: 'Omega Horizon I', target: pow10(130), scaleLabel: '10¹³⁰', description: 'Sustained exponential growth past Googol.', rewardGlobalRevMult: 5, visualTier: 'infinity' },
  { id: 'ms_beyond_googol_2', name: 'Omega Horizon II', target: pow10(160), scaleLabel: '10¹⁶⁰', description: 'Unbounded economic dominion.', rewardGlobalRevMult: 10, visualTier: 'infinity' },
  { id: 'ms_beyond_googol_3', name: 'Omega Horizon III', target: pow10(200), scaleLabel: '10²⁰⁰', description: 'Googol squared sovereign ledger.', rewardGlobalRevMult: 20, visualTier: 'infinity' },
];

export const DYNAMIC_MILESTONE_BASE_EXP = 200;
export const DYNAMIC_MILESTONE_STEP_EXP = 30;

/**
 * Generates deterministic Omega Horizon milestone for index k >= 1 (10^230, 10^260, ...).
 * Preserves stable IDs (`ms_omega_${k}`) so player saves remain permanently consistent.
 */
export function getDynamicMilestone(k: number): WealthMilestoneDef {
  const safeK = Math.max(1, Math.trunc(k));
  const exp = DYNAMIC_MILESTONE_BASE_EXP + safeK * DYNAMIC_MILESTONE_STEP_EXP;
  const romanNum = safeK + 3; // continues after Omega Horizon III
  return {
    id: `ms_omega_${safeK}`,
    name: `Omega Horizon ${romanNum}`,
    target: pow10(exp),
    scaleLabel: `1e${exp}`,
    description: `Dynamic continuation milestone at 10^${exp} sovereign wealth.`,
    rewardGlobalRevMult: 2.5,
    visualTier: 'infinity',
    dynamicIndex: safeK,
  };
}

/**
 * Always returns the true NEXT unreached milestone — seamlessly rolling into dynamic
 * Omega Horizon tiers after 10^200 without stalling on Omega Horizon III.
 */
export function getNextWealthMilestone(lifetimeEarned: BigNum): WealthMilestoneDef {
  for (const ms of WEALTH_MILESTONES) {
    if (!gte(lifetimeEarned, ms.target)) {
      return ms;
    }
  }
  const exp = Math.max(DYNAMIC_MILESTONE_BASE_EXP, Math.floor(log10(lifetimeEarned)));
  const k = Math.max(1, Math.floor((exp - DYNAMIC_MILESTONE_BASE_EXP) / DYNAMIC_MILESTONE_STEP_EXP) + 1);
  return getDynamicMilestone(k);
}

/**
 * Resolves any static or dynamic milestone definition by ID (for safe bonus stacking).
 */
export function resolveMilestoneById(id: string): WealthMilestoneDef | undefined {
  const staticMatch = WEALTH_MILESTONES.find((m) => m.id === id);
  if (staticMatch) return staticMatch;
  const dynMatch = id.match(/^ms_omega_(\d+)$/);
  if (dynMatch) {
    return getDynamicMilestone(Number(dynMatch[1]));
  }
  return undefined;
}

/**
 * Returns the exact highest dynamic milestone index k >= 0 reached by lifetimeEarned.
 * Runs in O(1) time and O(1) memory with NO arbitrary cap at 50 milestones.
 */
export function getMaxReachedDynamicMilestoneIndex(lifetimeEarned: BigNum): number {
  const firstThreshold = pow10(DYNAMIC_MILESTONE_BASE_EXP + DYNAMIC_MILESTONE_STEP_EXP);
  if (!gte(lifetimeEarned, firstThreshold)) {
    return 0;
  }
  const maxExp = Math.floor(log10(lifetimeEarned));
  return Math.max(0, Math.floor((maxExp - DYNAMIC_MILESTONE_BASE_EXP) / DYNAMIC_MILESTONE_STEP_EXP));
}

/**
 * Parses the highest `ms_omega_${k}` index present in a legacy `claimedMilestones` array.
 */
export function getMaxOmegaIndexFromIds(claimedIds: ReadonlyArray<string>): number {
  let maxK = 0;
  for (const id of claimedIds) {
    const m = id.match(/^ms_omega_(\d+)$/);
    if (m) {
      const k = Number(m[1]);
      if (Number.isFinite(k) && k > maxK) maxK = Math.trunc(k);
    }
  }
  return maxK;
}

/** Resolves the dynamic Omega frontier from the economy, persisted progress, and legacy IDs. */
export function getDynamicMilestoneProgressIndex(
  lifetimeEarned: BigNum,
  persistedHighestIndex = 0,
  claimedIds: ReadonlyArray<string> = []
): number {
  const persisted = Number.isFinite(persistedHighestIndex)
    ? Math.max(0, Math.trunc(persistedHighestIndex))
    : 0;
  return Math.max(persisted, getMaxReachedDynamicMilestoneIndex(lifetimeEarned), getMaxOmegaIndexFromIds(claimedIds));
}

/** Returns the latest 200 dynamic tiers reached plus the next tier; rendering stays bounded. */
export function getWealthMilestoneTimeline(
  lifetimeEarned: BigNum,
  persistedHighestIndex = 0,
  claimedIds: ReadonlyArray<string> = [],
  historyLimit = 200
): WealthMilestoneDef[] {
  const highestDynamicIndex = getDynamicMilestoneProgressIndex(lifetimeEarned, persistedHighestIndex, claimedIds);
  const staticHorizon = WEALTH_MILESTONES[WEALTH_MILESTONES.length - 1];
  const dynamicHorizonReached = Boolean(staticHorizon && gte(lifetimeEarned, staticHorizon.target));
  if (!dynamicHorizonReached && highestDynamicIndex === 0) return [...WEALTH_MILESTONES];

  const safeHistoryLimit = Number.isFinite(historyLimit) ? Math.max(1, Math.min(200, Math.trunc(historyLimit))) : 200;
  const firstDynamicIndex = Math.max(1, highestDynamicIndex - safeHistoryLimit + 1);
  const dynamicMilestones: WealthMilestoneDef[] = [];
  for (let offset = 0; offset <= safeHistoryLimit; offset += 1) {
    const index = firstDynamicIndex + offset;
    if (index > highestDynamicIndex + 1) break;
    dynamicMilestones.push(getDynamicMilestone(index));
  }
  return [...WEALTH_MILESTONES, ...dynamicMilestones];
}

/** Determines whether a static or generated dynamic milestone is reached by this save. */
export function isWealthMilestoneReached(
  milestone: WealthMilestoneDef,
  lifetimeEarned: BigNum,
  persistedHighestIndex = 0,
  claimedIds: ReadonlyArray<string> = []
): boolean {
  if (claimedIds.includes(milestone.id) || gte(lifetimeEarned, milestone.target)) return true;
  return milestone.dynamicIndex !== undefined &&
    milestone.dynamicIndex <= getDynamicMilestoneProgressIndex(lifetimeEarned, persistedHighestIndex, claimedIds);
}

/**
 * Returns dynamic milestone IDs between (prevIndex, maxIndex].
 * For huge jumps (> 200 tiers at once), returns only the latest frontier IDs while callers
 * should rely on `getMaxReachedDynamicMilestoneIndex()` for unbounded O(1) state tracking.
 */
export function getReachedDynamicMilestoneIds(lifetimeEarned: BigNum): string[] {
  const maxK = getMaxReachedDynamicMilestoneIndex(lifetimeEarned);
  if (maxK <= 0) return [];
  const startK = Math.max(1, maxK - 199);
  const out: string[] = [];
  for (let k = startK; k <= maxK; k += 1) {
    out.push(`ms_omega_${k}`);
  }
  return out;
}

export const ACHIEVEMENTS: ReadonlyArray<AchievementDef> = [
  {
    id: 'ach_first_click',
    progressionTier: 'foundation',
    progressionOrder: 1,
    name: 'First Mint',
    description: 'Generate your first unit of capital from the Wealth Core.',
    category: 'clicks',
    requirements: [{ type: 'total_clicks', value: 1 }],
    rewardSummary: '+5% Click Income',
    rewardClickMult: 1.05,
  },
  {
    id: 'ach_hundred_clicks',
    progressionTier: 'growth',
    progressionOrder: 8,
    name: 'Steady Discipline',
    description: 'Execute 100 manual Wealth Core activations.',
    category: 'clicks',
    requirements: [{ type: 'total_clicks', value: 100 }],
    rewardSummary: '+15% Click Income',
    rewardClickMult: 1.15,
  },
  {
    id: 'ach_first_business',
    progressionTier: 'foundation',
    progressionOrder: 2,
    name: 'Founder',
    description: 'Acquire your first operating business.',
    category: 'empire',
    requirements: [{ type: 'business_owned', targetId: 'restaurant', value: 1 }],
    rewardSummary: '+10% Global Revenue',
    rewardGlobalRevMult: 1.1,
  },
  {
    id: 'ach_three_sectors',
    progressionTier: 'growth',
    progressionOrder: 9,
    name: 'Diversified Holding',
    description: 'Establish active businesses across 3 industry sectors.',
    category: 'synergy',
    requirements: [{ type: 'sector_count', value: 3 }],
    rewardSummary: '+15% Global Revenue',
    rewardGlobalRevMult: 1.15,
  },
  {
    id: 'ach_five_sectors',
    progressionTier: 'advanced',
    progressionOrder: 14,
    name: 'Conglomerate Architect',
    description: 'Operate active businesses across 5 interconnected sectors.',
    category: 'synergy',
    requirements: [{ type: 'sector_count', value: 5 }],
    rewardSummary: '+25% Global Revenue',
    rewardGlobalRevMult: 1.25,
  },
  {
    id: 'ach_ten_sectors',
    progressionTier: 'institutional',
    progressionOrder: 22,
    name: 'Complete Ecosystem',
    description: `Operate active businesses across at least ${COMPLETE_ECOSYSTEM_SECTOR_REQUIREMENT} of the ${SECTORS.length} industry sectors.`,
    category: 'synergy',
    requirements: [{ type: 'sector_count', value: COMPLETE_ECOSYSTEM_SECTOR_REQUIREMENT }],
    rewardSummary: '+50% Global Revenue',
    rewardGlobalRevMult: 1.5,
  },
  {
    id: 'ach_three_lvl_10',
    progressionTier: 'advanced',
    progressionOrder: 15,
    name: 'Operational Mastery',
    description: 'Raise 3 distinct companies to Level 10 or higher.',
    category: 'empire',
    requirements: [{ type: 'company_count_at_level', targetId: '10', value: 3 }],
    rewardSummary: '+25% Global Revenue',
    rewardGlobalRevMult: 1.25,
  },
  {
    id: 'ach_millionaire',
    progressionTier: 'foundation',
    progressionOrder: 3,
    name: 'Seven Figures',
    description: 'Accumulate 1 Million lifetime earnings.',
    category: 'wealth',
    requirements: [{ type: 'lifetime_earned', value: pow10(6) }],
    rewardSummary: '+10% Global Revenue',
    rewardGlobalRevMult: 1.1,
  },
  {
    id: 'ach_trillionaire',
    progressionTier: 'advanced',
    progressionOrder: 21,
    name: 'Trillion-Scale House',
    description: 'Accumulate 1 Trillion lifetime earnings.',
    category: 'wealth',
    requirements: [{ type: 'lifetime_earned', value: pow10(12) }],
    rewardSummary: '+20% Global Revenue',
    rewardGlobalRevMult: 1.2,
  },
  {
    id: 'ach_first_ascension',
    progressionTier: 'foundation',
    progressionOrder: 6,
    name: 'Eternal Compounder',
    description: 'Complete your first Ascension reset to claim Legacy Points.',
    category: 'prestige',
    requirements: [{ type: 'prestige_count', value: 1 }],
    rewardSummary: '+25% Global Revenue',
    rewardGlobalRevMult: 1.25,
  },
  {
    id: 'ach_vigintillion',
    progressionTier: 'sovereign',
    progressionOrder: 23,
    name: 'Vigintillion Sovereign',
    description: 'Cross 10^63 lifetime wealth.',
    category: 'wealth',
    requirements: [{ type: 'lifetime_earned', value: pow10(63) }],
    rewardSummary: '+100% Global Revenue',
    rewardGlobalRevMult: 2,
  },
  {
    id: 'ach_googol',
    progressionTier: 'omega',
    progressionOrder: 24,
    name: 'Beyond Googol',
    description: 'Cross 10^100 lifetime wealth and continue expanding.',
    category: 'wealth',
    requirements: [{ type: 'lifetime_earned', value: pow10(100) }],
    rewardSummary: '+200% Global Revenue',
    rewardGlobalRevMult: 3,
  },
  {
    id: 'ach_first_research',
    progressionTier: 'foundation',
    progressionOrder: 4,
    name: 'Research Pioneer',
    description: 'Complete the first research project in the R&D program.',
    category: 'innovation',
    requirements: [{ type: 'research_completed', value: 1 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_research_portfolio',
    progressionTier: 'growth',
    progressionOrder: 13,
    name: 'Research Portfolio',
    description: 'Complete five distinct research projects across the R&D program.',
    category: 'innovation',
    requirements: [{ type: 'research_completed', value: 5 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_first_supply_chain',
    progressionTier: 'foundation',
    progressionOrder: 5,
    name: 'First Commercial Flow',
    description: 'Record sales through at least one operating supply chain.',
    category: 'supply_chain',
    requirements: [{ type: 'active_supply_chains', value: 1 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_supply_network',
    progressionTier: 'advanced',
    progressionOrder: 16,
    name: 'Integrated Supply Network',
    description: 'Record sales through at least four distinct supply chains.',
    category: 'supply_chain',
    requirements: [{ type: 'active_supply_chains', value: 4 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_public_service_foundation',
    progressionTier: 'foundation',
    progressionOrder: 7,
    name: 'Public Service Foundation',
    description: 'Install operating facilities in at least three essential-service categories.',
    category: 'infrastructure',
    requirements: [{ type: 'essential_service_facilities', value: 3 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_public_service_network',
    progressionTier: 'advanced',
    progressionOrder: 17,
    name: 'Essential Infrastructure Network',
    description: 'Install facilities in at least eight essential-service categories.',
    category: 'infrastructure',
    requirements: [{ type: 'essential_service_facilities', value: 8 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_executive_bench',
    progressionTier: 'growth',
    progressionOrder: 10,
    name: 'Executive Bench',
    description: 'Appoint at least three executives to the group organization.',
    category: 'governance',
    requirements: [{ type: 'executive_appointments', value: 3 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_institutional_leadership',
    progressionTier: 'advanced',
    progressionOrder: 18,
    name: 'Institutional Leadership',
    description: 'Appoint at least eight executives across the organization hierarchy.',
    category: 'governance',
    requirements: [{ type: 'executive_appointments', value: 8 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_public_market_entry',
    progressionTier: 'growth',
    progressionOrder: 11,
    name: 'Public Market Debut',
    description: 'List an owned operating business on a public exchange through an IPO.',
    category: 'markets',
    requirements: [{ type: 'player_market_listings', value: 1 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_market_participant',
    progressionTier: 'advanced',
    progressionOrder: 19,
    name: 'Active Market Participant',
    description: 'Complete 25 buy or sell transactions through the capital market.',
    category: 'markets',
    requirements: [{ type: 'market_trades', value: 25 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_cross_border_operator',
    progressionTier: 'growth',
    progressionOrder: 12,
    name: 'Cross-Border Operator',
    description: 'Issue a valid trade invoice between entities in different jurisdictions.',
    category: 'international_trade',
    requirements: [{ type: 'cross_border_invoices', value: 1 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_global_settlements',
    progressionTier: 'advanced',
    progressionOrder: 20,
    name: 'Global Settlement Network',
    description: 'Record five settlements against cross-border trade invoices.',
    category: 'international_trade',
    requirements: [{ type: 'cross_border_settlements', value: 5 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_wf_first_100',
    progressionTier: 'foundation',
    progressionOrder: 25,
    name: 'First 100 Employees',
    description: 'Reach 100 assigned employees across your operating companies.',
    category: 'workforce',
    requirements: [{ type: 'workforce_headcount', value: 100 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_wf_employer_choice',
    progressionTier: 'growth',
    progressionOrder: 26,
    name: 'Employer of Choice',
    description: 'Achieve at least 85% employee retention with strong compliance.',
    category: 'workforce',
    requirements: [
      { type: 'workforce_retention_pct', value: 85 },
      { type: 'workforce_compliance_score', value: 90 },
    ],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_wf_zero_payroll_default',
    progressionTier: 'growth',
    progressionOrder: 27,
    name: 'Zero Payroll Default',
    description: 'Complete and fully settle a monthly payroll run including PPh 21 and BPJS.',
    category: 'workforce',
    requirements: [{ type: 'workforce_payroll_settled_runs', value: 1 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_wf_excellence',
    progressionTier: 'advanced',
    progressionOrder: 28,
    name: 'Workforce Excellence',
    description: 'Achieve a composite Workforce Excellence score of 88/100 or higher.',
    category: 'workforce',
    requirements: [{ type: 'workforce_excellence_score', value: 88 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_wf_talent_champion',
    progressionTier: 'growth',
    progressionOrder: 29,
    name: 'Talent Development Champion',
    description: 'Complete at least three corporate training or certification programs.',
    category: 'workforce',
    requirements: [{ type: 'workforce_training_programs', value: 3 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_wf_zero_incident',
    progressionTier: 'advanced',
    progressionOrder: 30,
    name: 'Zero Preventable Workplace Incident',
    description: 'Maintain 30 consecutive days without a recorded workplace safety incident.',
    category: 'workforce',
    requirements: [{ type: 'workforce_zero_incidents_days', value: 30 }],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_wf_global_talent',
    progressionTier: 'institutional',
    progressionOrder: 31,
    name: 'Global Talent Network',
    description: 'Activate the Global Talent workforce strategy with cross-border reach.',
    category: 'workforce',
    requirements: [{ type: 'workforce_global_talent', value: 1 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_wf_high_retention',
    progressionTier: 'institutional',
    progressionOrder: 32,
    name: 'High Retention Organization',
    description: 'Sustain 92% or higher employee retention across active operations.',
    category: 'workforce',
    requirements: [{ type: 'workforce_retention_pct', value: 92 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_wf_compliance_excellence',
    progressionTier: 'institutional',
    progressionOrder: 33,
    name: 'Labor Compliance Excellence',
    description: 'Maintain a 98/100 or higher labor compliance score.',
    category: 'workforce',
    requirements: [{ type: 'workforce_compliance_score', value: 98 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_wf_autonomous_empire',
    progressionTier: 'sovereign',
    progressionOrder: 34,
    name: 'Autonomous Workforce Empire',
    description: 'Reach HR Maturity Tier 6 (AUTONOMOUS) or higher.',
    category: 'workforce',
    requirements: [{ type: 'workforce_maturity_tier', value: 6 }],
    rewardSummary: '+5% Global Revenue',
    rewardGlobalRevMult: 1.05,
  },
  {
    id: 'ach_universal_basic_access',
    progressionTier: 'growth',
    progressionOrder: 35,
    name: 'Universal Basic Access',
    description: 'Activate Essential Services with at least one player facility and reach 95%+ household welfare.',
    category: 'infrastructure',
    requirements: [
      { type: 'essential_service_facilities', value: 1 },
      { type: 'essential_welfare_pct', value: 95 },
    ],
    rewardSummary: '+2% Global Revenue',
    rewardGlobalRevMult: 1.02,
  },
  {
    id: 'ach_grid_steward',
    progressionTier: 'advanced',
    progressionOrder: 36,
    name: 'Resilient Grid Steward',
    description: 'Sustain all 12 essential-service categories at 95%+ coverage while operating player facilities.',
    category: 'infrastructure',
    requirements: [
      { type: 'essential_service_facilities', value: 3 },
      { type: 'essential_healthy_services', value: 12 },
    ],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
  {
    id: 'ach_institutional_state',
    progressionTier: 'institutional',
    progressionOrder: 37,
    name: 'Institutional State',
    description: 'Expand Tier 6 public administration centers and achieve 100% administration efficiency.',
    category: 'infrastructure',
    requirements: [{ type: 'essential_admin_efficiency_pct', value: 100 }],
    rewardSummary: '+3% Global Revenue',
    rewardGlobalRevMult: 1.03,
  },
];
