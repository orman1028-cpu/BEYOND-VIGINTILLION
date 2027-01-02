import {
  add,
  div,
  fromNumber,
  gt,
  gte,
  isValidBN,
  log10,
  mul,
  mulScalar,
  pow10,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { SECTORS } from './data/industries';
import { RESEARCH_NODES } from './data/research';
import { isResearchCompleted } from './research';
import { calculateSharedAchievementMastery, type SharedAchievementMasteryMetrics } from './AchievementIntelligence';
import type { EconomicSummary, GameState } from './types';
import { getPlayerSystemVerifiedTitle, hasPlayerCompanyOwnership } from './organization';

export interface RivalCompetitivePlayerMetrics extends SharedAchievementMasteryMetrics {
  companies?: number;
  serviceFacilities?: number;
}

export const LOCAL_RIVAL_SAVE_KEY = 'beyond_vigintillion_local_rival_league_v1';
export const LOCAL_RIVAL_SCHEMA_VERSION = 1;
export const RIVAL_BALANCE_EPOCH = 2;
export const LEADERBOARD_HISTORY_INTERVAL_SECONDS = 15 * 60;
export const LEADERBOARD_HISTORY_MAX_SNAPSHOTS = 96;
export const LEADERBOARD_RANKING_ALGORITHM_VERSION = 'empire-power-v1';
export const MAX_RIVAL_CATCH_UP_SECONDS = 24 * 60 * 60;
const MAX_SIMULATION_STEP_SECONDS = 72 * 60 * 60;
const MAX_RESEARCH_NODES = RESEARCH_NODES.length;
const MAX_RESEARCH_FACILITIES = 6;
const TARGET_COMPANY_UNITS = 5000;

export type RivalAction =
  | 'expansion'
  | 'industrial'
  | 'efficiency'
  | 'research'
  | 'infrastructure'
  | 'investment'
  | 'deleveraging'
  | 'prestige';

export type LeaderboardCategory =
  | 'overall'
  | 'wealth'
  | 'profitability'
  | 'industrial'
  | 'scale'
  | 'population'
  | 'innovation'
  | 'prestige'
  | 'mastery';

export type RivalSpecialization = 'capital' | 'industrial' | 'research' | 'expansion' | 'infrastructure' | 'efficiency' | 'balanced' | 'omega' | 'enterprise';

export interface RivalProfile {
  id: string;
  name: string;
  title: string;
  strategy: string;
  specialization: RivalSpecialization;
  isEmployer?: boolean;
  difficulty: 'Elite' | 'Grandmaster' | 'Apex';
  startingExponent: number;
  startingDebtRatio: number;
  startingMargin: number;
  growthPerMinute: number;
  costGrowthPerMinute: number;
  interestPerSecond: number;
  decisionIntervalSeconds: number;
  actionWeights: ReadonlyArray<{ action: RivalAction; weight: number }>;
}

export interface RivalEmpireState {
  id: string;
  cash: BigNum;
  assets: BigNum;
  debt: BigNum;
  lifetimeNetProfit: BigNum;
  revenuePerSecond: BigNum;
  expensesPerSecond: BigNum;
  population: BigNum;
  researchPoints: BigNum;
  prestigePower: BigNum;
  companies: number;
  branches: number;
  sectors: number;
  workforce: number;
  researchCompleted: number;
  researchFacilities: number;
  prestigeCount: number;
  serviceFacilities: number;
  efficiency: number;
  morale: number;
  totalActions: number;
  lastActionSimSeconds?: number;
  nextDecisionInSeconds: number;
  randomSeed: number;
  recentActivity: string[];
}

export interface LeaderboardHistoryEntry {
  id: string;
  name: string;
  kind: 'player' | 'ai';
  rank: number;
  score: number;
}

export interface LeaderboardHistorySnapshot {
  id: string;
  capturedAt: number;
  simulatedSeconds: number;
  algorithmVersion: string;
  rankings: Record<LeaderboardCategory, LeaderboardHistoryEntry[]>;
}

export interface LocalRivalLeagueState {
  schemaVersion: number;
  balanceEpoch?: number;
  lastUpdatedAt: number;
  highestTimestampSeen?: number;
  simulatedSeconds: number;
  rivals: RivalEmpireState[];
  /** Optional for backwards compatibility with existing local saves. */
  history?: LeaderboardHistorySnapshot[];
}

export interface EmpireScoreComponents {
  financial: number;
  profitability: number;
  operations: number;
  scale: number;
  population: number;
  innovation: number;
  prestige: number;
  mastery: number;
  total: number;
}

export interface EmpireScoreMetrics {
  netEquity: BigNum;
  totalAssets: BigNum;
  lifetimeNetProfit: BigNum;
  revenuePerSecond: BigNum;
  netIncomePerSecond: BigNum;
  operatingMarginPct: number;
  companies: number;
  branches: number;
  sectors: number;
  workforce: number;
  workforceCoveragePct: number;
  population: BigNum;
  researchCompleted: number;
  researchFacilities: number;
  researchPoints: BigNum;
  prestigeCount: number;
  prestigePower: BigNum;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  subtitle: string;
  kind: 'player' | 'ai';
  rank: number;
  score: number;
  components: EmpireScoreComponents;
  wealth: BigNum;
  netProfit: BigNum;
  netIncomePerSecond: BigNum;
  rival?: RivalEmpireState;
}

export const RIVAL_PROFILES: readonly RivalProfile[] = [
  {
    id: 'aurelius-capital',
    name: 'Aurelius Capital',
    title: 'The Sovereign Financier',
    specialization: 'capital',
    strategy: 'Capital allocation, investment discipline, and controlled leverage.',
    difficulty: 'Elite',
    startingExponent: 3,
    startingDebtRatio: 0.12,
    startingMargin: 0.2,
    growthPerMinute: 0.00018,
    costGrowthPerMinute: 0.00012,
    interestPerSecond: 0.000000025,
    decisionIntervalSeconds: 480,
    actionWeights: [
      { action: 'investment', weight: 34 },
      { action: 'deleveraging', weight: 24 },
      { action: 'expansion', weight: 18 },
      { action: 'efficiency', weight: 14 },
      { action: 'research', weight: 10 },
    ],
  },
  {
    id: 'nova-forge',
    name: 'Nova Forge Industries',
    title: 'The Industrial Architect',
    specialization: 'industrial',
    strategy: 'Production capacity, industrial depth, and workforce expansion.',
    difficulty: 'Grandmaster',
    startingExponent: 8,
    startingDebtRatio: 0.2,
    startingMargin: 0.2,
    growthPerMinute: 0.00032,
    costGrowthPerMinute: 0.0002,
    interestPerSecond: 0.000000035,
    decisionIntervalSeconds: 360,
    actionWeights: [
      { action: 'industrial', weight: 36 },
      { action: 'expansion', weight: 30 },
      { action: 'infrastructure', weight: 14 },
      { action: 'efficiency', weight: 12 },
      { action: 'investment', weight: 8 },
    ],
  },
  {
    id: 'helios-dynamics',
    name: 'Helios Dynamics',
    title: 'The Applied Scientist',
    specialization: 'research',
    strategy: 'Research, automation, and high-value technological development.',
    difficulty: 'Grandmaster',
    startingExponent: 4,
    startingDebtRatio: 0.08,
    startingMargin: 0.24,
    growthPerMinute: 0.00024,
    costGrowthPerMinute: 0.00015,
    interestPerSecond: 0.00000002,
    decisionIntervalSeconds: 420,
    actionWeights: [
      { action: 'research', weight: 38 },
      { action: 'efficiency', weight: 25 },
      { action: 'industrial', weight: 15 },
      { action: 'investment', weight: 12 },
      { action: 'expansion', weight: 10 },
    ],
  },
  {
    id: 'obsidian-holdings',
    name: 'Obsidian Holdings',
    title: 'The Relentless Conglomerate',
    specialization: 'expansion',
    strategy: 'Aggressive acquisitions, expansion, and market concentration.',
    difficulty: 'Apex',
    startingExponent: 10,
    startingDebtRatio: 0.32,
    startingMargin: 0.16,
    growthPerMinute: 0.00036,
    costGrowthPerMinute: 0.00024,
    interestPerSecond: 0.000000055,
    decisionIntervalSeconds: 320,
    actionWeights: [
      { action: 'expansion', weight: 42 },
      { action: 'industrial', weight: 22 },
      { action: 'investment', weight: 16 },
      { action: 'deleveraging', weight: 10 },
      { action: 'efficiency', weight: 10 },
    ],
  },
  {
    id: 'aetheris-group',
    name: 'Aetheris Group',
    title: 'The Civilisation Builder',
    specialization: 'infrastructure',
    strategy: 'Population growth, essential services, and infrastructure resilience.',
    difficulty: 'Grandmaster',
    startingExponent: 6,
    startingDebtRatio: 0.16,
    startingMargin: 0.21,
    growthPerMinute: 0.00028,
    costGrowthPerMinute: 0.00017,
    interestPerSecond: 0.00000003,
    decisionIntervalSeconds: 390,
    actionWeights: [
      { action: 'infrastructure', weight: 38 },
      { action: 'industrial', weight: 18 },
      { action: 'efficiency', weight: 17 },
      { action: 'expansion', weight: 15 },
      { action: 'research', weight: 12 },
    ],
  },
  {
    id: 'eclipse-industrial',
    name: 'Eclipse Industrial',
    title: 'The Operations Purist',
    specialization: 'efficiency',
    strategy: 'Margin protection, workforce productivity, and operational efficiency.',
    difficulty: 'Apex',
    startingExponent: 12,
    startingDebtRatio: 0.1,
    startingMargin: 0.31,
    growthPerMinute: 0.00038,
    costGrowthPerMinute: 0.00018,
    interestPerSecond: 0.000000022,
    decisionIntervalSeconds: 350,
    actionWeights: [
      { action: 'efficiency', weight: 37 },
      { action: 'investment', weight: 20 },
      { action: 'industrial', weight: 17 },
      { action: 'research', weight: 16 },
      { action: 'deleveraging', weight: 10 },
    ],
  },
  {
    id: 'zenith-consortium',
    name: 'Zenith Consortium',
    title: 'The Global Expansionist',
    specialization: 'balanced',
    strategy: 'Balanced diversification across markets, services, and industries.',
    difficulty: 'Apex',
    startingExponent: 14,
    startingDebtRatio: 0.24,
    startingMargin: 0.22,
    growthPerMinute: 0.00042,
    costGrowthPerMinute: 0.00024,
    interestPerSecond: 0.00000004,
    decisionIntervalSeconds: 310,
    actionWeights: [
      { action: 'expansion', weight: 24 },
      { action: 'industrial', weight: 20 },
      { action: 'infrastructure', weight: 18 },
      { action: 'research', weight: 16 },
      { action: 'investment', weight: 14 },
      { action: 'efficiency', weight: 8 },
    ],
  },
  {
    id: 'quantum-dominion',
    name: 'Quantum Dominion',
    title: 'The Omega Pioneer',
    specialization: 'omega',
    strategy: 'Long-horizon technological dominance and prestige progression.',
    difficulty: 'Apex',
    startingExponent: 17,
    startingDebtRatio: 0.14,
    startingMargin: 0.25,
    growthPerMinute: 0.00046,
    costGrowthPerMinute: 0.00026,
    interestPerSecond: 0.000000028,
    decisionIntervalSeconds: 300,
    actionWeights: [
      { action: 'research', weight: 27 },
      { action: 'prestige', weight: 23 },
      { action: 'expansion', weight: 18 },
      { action: 'industrial', weight: 14 },
      { action: 'efficiency', weight: 10 },
      { action: 'investment', weight: 8 },
    ],
  },
  {
    id: 'twenty-8-corporation',
    name: 'TWENTY 8',
    title: 'The Benchmark Enterprise',
    specialization: 'enterprise',
    isEmployer: true,
    strategy: 'The incumbent multinational employer benchmark: diversified operations, advanced research, essential services, and disciplined governance.',
    difficulty: 'Apex',
    startingExponent: 22,
    startingDebtRatio: 0.08,
    startingMargin: 0.34,
    growthPerMinute: 0.00044,
    costGrowthPerMinute: 0.0002,
    interestPerSecond: 0.000000018,
    decisionIntervalSeconds: 300,
    actionWeights: [
      { action: 'industrial', weight: 22 },
      { action: 'expansion', weight: 20 },
      { action: 'research', weight: 18 },
      { action: 'infrastructure', weight: 14 },
      { action: 'efficiency', weight: 12 },
      { action: 'investment', weight: 10 },
      { action: 'prestige', weight: 4 },
    ],
  },
] as const;

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

const safeCount = (value: number): number => Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));

const WORKFORCE_PER_COMPANY_BENCHMARK = 140;
const WORKFORCE_PER_BRANCH_BENCHMARK = 60;

/** Comparable coverage ratio shared by player and AI empires. */
export function calculateComparableWorkforceCoveragePct(
  workforce: number,
  companies: number,
  branches: number
): number {
  const required = safeCount(companies) * WORKFORCE_PER_COMPANY_BENCHMARK +
    safeCount(branches) * WORKFORCE_PER_BRANCH_BENCHMARK;
  if (required <= 0) return 0;
  return clamp((safeCount(workforce) / required) * 100, 0, 100);
}

/** Sorts deterministically and applies competition ranking (1, 1, 3) to equal scores. */
export function rankLeaderboardEntries<T extends { id: string; score: number }>(
  entries: ReadonlyArray<T>
): Array<T & { rank: number }> {
  const sorted = [...entries].sort((a, b) =>
    b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
  let previousScore: number | null = null;
  let currentRank = 0;
  return sorted.map((entry, index) => {
    if (index === 0 || entry.score !== previousScore) currentRank = index + 1;
    previousScore = entry.score;
    return { ...entry, rank: currentRank };
  });
}

function nextRandom(seed: number): { seed: number; value: number } {
  const nextSeed = (Math.imul(seed >>> 0, 1664525) + 1013904223) >>> 0;
  return { seed: nextSeed, value: nextSeed / 4294967296 };
}


export interface RivalCompetitiveIntelligence {
  specialization: string;
  targetId: string;
  targetLabel: string;
  metric: string;
  currentValue: number;
  targetValue: number;
  progressPct: number;
  preferredAction: RivalAction;
  playerAhead: boolean;
  responseLabel: string;
}

interface CompetitiveGoal {
  id: string;
  label: string;
  metric: 'sectors' | 'researchCompleted' | 'prestigeCount' | 'companies' | 'serviceFacilities' | 'efficiency' | 'debtRatio';
  target: number;
  previous: number;
  action: RivalAction;
  descending?: boolean;
}

const COMPETITIVE_GOALS: Record<RivalSpecialization, readonly CompetitiveGoal[]> = {
  capital: [
    { id: 'capital-discipline-1', label: 'Reduce leverage below 26%', metric: 'debtRatio', target: 26, previous: 45, action: 'deleveraging', descending: true },
    { id: 'capital-discipline-2', label: 'Reduce leverage below 18%', metric: 'debtRatio', target: 18, previous: 26, action: 'deleveraging', descending: true },
    { id: 'capital-discipline-3', label: 'Reduce leverage below 10%', metric: 'debtRatio', target: 10, previous: 18, action: 'deleveraging', descending: true },
  ],
  industrial: [
    { id: 'industrial-sector-3', label: 'Establish 3 active sectors', metric: 'sectors', target: 3, previous: 2, action: 'industrial' },
    { id: 'industrial-sector-5', label: 'Diversify into 5 sectors', metric: 'sectors', target: 5, previous: 3, action: 'industrial' },
    { id: 'industrial-sector-10', label: 'Build a 10-sector portfolio', metric: 'sectors', target: 10, previous: 5, action: 'industrial' },
    { id: 'industrial-company-100', label: 'Operate 100 business units', metric: 'companies', target: 100, previous: 50, action: 'expansion' },
  ],
  research: [
    { id: 'research-5', label: 'Complete 5 research programmes', metric: 'researchCompleted', target: 5, previous: 0, action: 'research' },
    { id: 'research-10', label: 'Complete 10 research programmes', metric: 'researchCompleted', target: 10, previous: 5, action: 'research' },
    { id: 'research-complete', label: 'Complete the research catalogue', metric: 'researchCompleted', target: MAX_RESEARCH_NODES, previous: 10, action: 'research' },
  ],
  expansion: [
    { id: 'expansion-75', label: 'Operate 75 business units', metric: 'companies', target: 75, previous: 40, action: 'expansion' },
    { id: 'expansion-150', label: 'Operate 150 business units', metric: 'companies', target: 150, previous: 75, action: 'expansion' },
    { id: 'expansion-300', label: 'Operate 300 business units', metric: 'companies', target: 300, previous: 150, action: 'expansion' },
  ],
  infrastructure: [
    { id: 'services-10', label: 'Deploy 10 essential-service facilities', metric: 'serviceFacilities', target: 10, previous: 2, action: 'infrastructure' },
    { id: 'services-25', label: 'Deploy 25 essential-service facilities', metric: 'serviceFacilities', target: 25, previous: 10, action: 'infrastructure' },
    { id: 'services-50', label: 'Deploy 50 essential-service facilities', metric: 'serviceFacilities', target: 50, previous: 25, action: 'infrastructure' },
  ],
  efficiency: [
    { id: 'efficiency-100', label: 'Reach 100% operating efficiency', metric: 'efficiency', target: 1, previous: 0.75, action: 'efficiency' },
    { id: 'efficiency-115', label: 'Reach 115% operating efficiency', metric: 'efficiency', target: 1.15, previous: 1, action: 'efficiency' },
    { id: 'efficiency-130', label: 'Reach 130% operating efficiency', metric: 'efficiency', target: 1.3, previous: 1.15, action: 'efficiency' },
  ],
  balanced: [
    { id: 'balanced-sector-5', label: 'Build a 5-sector portfolio', metric: 'sectors', target: 5, previous: 2, action: 'industrial' },
    { id: 'balanced-research-5', label: 'Complete 5 research programmes', metric: 'researchCompleted', target: 5, previous: 0, action: 'research' },
    { id: 'balanced-services-20', label: 'Deploy 20 essential-service facilities', metric: 'serviceFacilities', target: 20, previous: 2, action: 'infrastructure' },
    { id: 'balanced-sector-10', label: 'Expand into 10 sectors', metric: 'sectors', target: 10, previous: 5, action: 'industrial' },
  ],
  omega: [
    { id: 'omega-research-10', label: 'Complete 10 research programmes', metric: 'researchCompleted', target: 10, previous: 5, action: 'research' },
    { id: 'omega-prestige-3', label: 'Complete 3 ascension cycles', metric: 'prestigeCount', target: 3, previous: 1, action: 'prestige' },
    { id: 'omega-research-complete', label: 'Complete the research catalogue', metric: 'researchCompleted', target: MAX_RESEARCH_NODES, previous: 10, action: 'research' },
    { id: 'omega-prestige-5', label: 'Complete 5 ascension cycles', metric: 'prestigeCount', target: 5, previous: 3, action: 'prestige' },
  ],
  enterprise: [
    { id: 'enterprise-sector-10', label: 'Maintain a 10-sector portfolio', metric: 'sectors', target: 10, previous: 5, action: 'industrial' },
    { id: 'enterprise-research', label: 'Complete the research catalogue', metric: 'researchCompleted', target: MAX_RESEARCH_NODES, previous: 10, action: 'research' },
    { id: 'enterprise-services', label: 'Deploy 50 essential-service facilities', metric: 'serviceFacilities', target: 50, previous: 25, action: 'infrastructure' },
    { id: 'enterprise-prestige', label: 'Complete 5 ascension cycles', metric: 'prestigeCount', target: 5, previous: 3, action: 'prestige' },
    { id: 'enterprise-scale', label: 'Operate 300 business units', metric: 'companies', target: 300, previous: 150, action: 'expansion' },
  ],
};

const SPECIALIZATION_LABELS: Record<RivalSpecialization, string> = {
  capital: 'Capital Discipline',
  industrial: 'Industrial Depth',
  research: 'Research Leadership',
  expansion: 'Aggressive Expansion',
  infrastructure: 'Essential Infrastructure',
  efficiency: 'Operational Efficiency',
  balanced: 'Global Diversification',
  omega: 'Omega Technology & Prestige',
  enterprise: 'Full-Spectrum Corporate Leadership',
};

function competitiveMetricValue(rival: RivalEmpireState, metric: CompetitiveGoal['metric']): number {
  if (metric === 'debtRatio') {
    if (rival.assets.m <= 0) return rival.debt.m > 0 ? 100 : 0;
    return clamp(toNumberClamped(mulScalar(div(rival.debt, rival.assets), 100)), 0, 1000);
  }
  return rival[metric];
}

function playerCompetitiveMetricValue(
  metrics: RivalCompetitivePlayerMetrics | undefined,
  metric: CompetitiveGoal['metric']
): number | null {
  if (!metrics) return null;
  if (metric === 'sectors' || metric === 'researchCompleted' || metric === 'prestigeCount') {
    const value = metrics[metric];
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }
  if (metric === 'companies' && Number.isFinite(metrics.companies)) return Math.max(0, metrics.companies ?? 0);
  if (metric === 'serviceFacilities' && Number.isFinite(metrics.serviceFacilities)) return Math.max(0, metrics.serviceFacilities ?? 0);
  return null;
}

/** Derives a rival's next staged objective and player-aware competitive pressure without adding save fields. */
export function getRivalCompetitiveIntelligence(
  rival: RivalEmpireState,
  profile: RivalProfile,
  playerMetrics?: RivalCompetitivePlayerMetrics
): RivalCompetitiveIntelligence {
  const goals = COMPETITIVE_GOALS[profile.specialization];
  const goal = goals.find((item) => {
    const current = competitiveMetricValue(rival, item.metric);
    return item.descending ? current > item.target : current < item.target;
  });
  if (!goal) {
    return {
      specialization: SPECIALIZATION_LABELS[profile.specialization],
      targetId: 'specialization-complete',
      targetLabel: 'Specialization portfolio completed',
      metric: 'Specialization',
      currentValue: 100,
      targetValue: 100,
      progressPct: 100,
      preferredAction: profile.actionWeights[0]?.action ?? 'investment',
      playerAhead: false,
      responseLabel: 'Defending completed specialization',
    };
  }

  const currentValue = competitiveMetricValue(rival, goal.metric);
  const playerValue = playerCompetitiveMetricValue(playerMetrics, goal.metric);
  const playerAhead = playerValue !== null && (goal.descending ? playerValue < currentValue : playerValue > currentValue);
  const span = Math.max(0.0001, Math.abs(goal.target - goal.previous));
  const rawProgress = goal.descending
    ? (goal.previous - currentValue) / span
    : (currentValue - goal.previous) / span;
  const progressPct = clamp(rawProgress * 100, 0, 100);
  return {
    specialization: SPECIALIZATION_LABELS[profile.specialization],
    targetId: goal.id,
    targetLabel: goal.label,
    metric: goal.metric,
    currentValue,
    targetValue: goal.target,
    progressPct,
    preferredAction: goal.action,
    playerAhead,
    responseLabel: playerAhead
      ? 'Player leads this discipline · competitive acceleration engaged'
      : 'Advancing staged specialization objective',
  };
}

function pickAction(profile: RivalProfile, seed: number, catchUp: boolean, intelligence: RivalCompetitiveIntelligence): { seed: number; action: RivalAction } {
  const competitiveBoost = intelligence.targetId === 'specialization-complete'
    ? 1
    : 1.35 + (100 - intelligence.progressPct) / 100 * 0.35 + (intelligence.playerAhead ? 0.3 : 0);
  const weighted = profile.actionWeights.map((entry) => ({
    action: entry.action,
    weight: entry.weight *
      (catchUp && (entry.action === 'expansion' || entry.action === 'research') ? 1.3 : 1) *
      (entry.action === intelligence.preferredAction ? competitiveBoost : 1),
  }));
  const total = weighted.reduce((sum, item) => sum + item.weight, 0);
  const random = nextRandom(seed);
  let cursor = random.value * total;
  for (const item of weighted) {
    cursor -= item.weight;
    if (cursor <= 0) return { seed: random.seed, action: item.action };
  }
  return { seed: random.seed, action: weighted[weighted.length - 1].action };
}

function pushActivity(rival: RivalEmpireState, message: string, actionSimSeconds?: number): RivalEmpireState {
  return {
    ...rival,
    lastActionSimSeconds: actionSimSeconds ?? rival.lastActionSimSeconds ?? 0,
    recentActivity: [message, ...rival.recentActivity].slice(0, 5),
  };
}

function createRival(profile: RivalProfile, index: number): RivalEmpireState {
  const exp = profile.startingExponent;
  const assets = pow10(exp);
  const cash = mulScalar(assets, 0.14);
  const debt = mulScalar(assets, profile.startingDebtRatio);
  const revenuePerSecond = mulScalar(assets, 0.000018 + index * 0.000001);
  const expensesPerSecond = mulScalar(revenuePerSecond, 1 - profile.startingMargin);
  const population = exp >= 6 ? pow10(Math.max(2, exp - 5)) : fromNumber(Math.max(40, exp * 30));
  const prestigeCount = exp >= 20 ? 3 : exp >= 16 ? 2 : exp >= 13 ? 1 : 0;
  const prestigePower = prestigeCount > 0 ? pow10(Math.max(1, exp - 12)) : ZERO;
  const companies = Math.max(2, Math.floor(Math.pow(exp, 1.35) + (exp >= 20 ? 15 : 0)));
  const branches = Math.max(0, Math.round(companies * 1.1) - (exp <= 3 ? 2 : 0));
  const workforceCoverage = clamp(0.32 + exp * 0.032, 0.32, 1.0);
  const workforce = Math.max(80, Math.round((companies * 140 + branches * 60) * workforceCoverage));
  const sectors = profile.id === 'nova-forge'
    ? Math.min(SECTORS.length, 5)
    : Math.min(SECTORS.length, Math.max(1, Math.floor(exp / 2)));

  return {
    id: profile.id,
    cash,
    assets,
    debt,
    lifetimeNetProfit: mulScalar(assets, 0.035),
    revenuePerSecond,
    expensesPerSecond,
    population,
    researchPoints: exp >= 8 ? pow10(Math.max(1, exp - 8)) : fromNumber(Math.max(10, exp * 12)),
    prestigePower,
    companies,
    branches,
    sectors,
    workforce,
    researchCompleted: Math.min(MAX_RESEARCH_NODES, Math.max(0, exp - 4)),
    researchFacilities: Math.min(MAX_RESEARCH_FACILITIES, Math.max(0, Math.floor((exp - 3) / 3))),
    prestigeCount,
    serviceFacilities: Math.max(1, Math.floor(exp * 0.7)),
    efficiency: clamp(0.8 + profile.startingMargin * 0.45, 0.75, 1.12),
    morale: clamp(0.76 + profile.startingMargin * 0.4, 0.7, 0.98),
    totalActions: 0,
    lastActionSimSeconds: 0,
    nextDecisionInSeconds: profile.decisionIntervalSeconds,
    randomSeed: (0x9e3779b9 ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0,
    recentActivity: ['Established autonomous economic operations'],
  };
}

export function createInitialRivalLeague(now: number = Date.now()): LocalRivalLeagueState {
  const safeNow = Number.isFinite(now) ? now : Date.now();
  return {
    schemaVersion: LOCAL_RIVAL_SCHEMA_VERSION,
    balanceEpoch: RIVAL_BALANCE_EPOCH,
    lastUpdatedAt: safeNow,
    highestTimestampSeen: safeNow,
    simulatedSeconds: 0,
    rivals: RIVAL_PROFILES.map(createRival),
  };
}

/**
 * Soft-saturating logarithmic score preserves ranking separation beyond 10^150 and Omega Horizon.
 */
function safeMagnitudeScore(value: BigNum, targetExponent = 150): number {
  if (!isValidBN(value) || value.m <= 0) return 0;
  const magnitude = Math.max(0, log10(value) + 3);
  const referenceScale = Math.max(1, (targetExponent + 3) * 0.45);
  return clamp((magnitude / (magnitude + referenceScale)) * 1000, 0, 1000);
}

function countScore(value: number, target: number): number {
  const safe = safeCount(value);
  return clamp((Math.log10(1 + safe) / Math.log10(1 + target)) * 1000, 0, 1000);
}

function ratioScore(value: number): number {
  return clamp(value, 0, 100) * 10;
}

export const EMPIRE_POWER_WEIGHTS = {
  financial: 0.24,
  profitability: 0.16,
  operations: 0.14,
  scale: 0.12,
  population: 0.10,
  innovation: 0.10,
  prestige: 0.09,
  mastery: 0.05,
} as const;

export function calculateEmpirePowerRating(metrics: EmpireScoreMetrics): EmpireScoreComponents {
  const financial =
    safeMagnitudeScore(metrics.netEquity) * 0.75 +
    safeMagnitudeScore(metrics.totalAssets) * 0.25;

  const positiveIncome = metrics.netIncomePerSecond.m > 0
    ? mulScalar(metrics.netIncomePerSecond, 3600)
    : ZERO;
  // Only positive operating margins earn margin points; operating at a loss scores 0 on margin.
  const marginRating = metrics.revenuePerSecond.m > 0 && metrics.netIncomePerSecond.m > 0
    ? ratioScore(clamp(metrics.operatingMarginPct * 2, 0, 100))
    : 0;
  const profitability =
    safeMagnitudeScore(metrics.lifetimeNetProfit) * 0.3 +
    safeMagnitudeScore(positiveIncome) * 0.4 +
    marginRating * 0.3;

  const effectiveCoveragePct = metrics.companies > 0 ? metrics.workforceCoveragePct : 0;
  const operations =
    countScore(metrics.companies, TARGET_COMPANY_UNITS) * 0.2 +
    countScore(metrics.branches, 20000) * 0.15 +
    countScore(metrics.sectors, SECTORS.length) * 0.15 +
    countScore(metrics.workforce, 10000000) * 0.2 +
    ratioScore(effectiveCoveragePct) * 0.3;

  const scale =
    safeMagnitudeScore(metrics.totalAssets) * 0.45 +
    safeMagnitudeScore(metrics.population, 30) * 0.25 +
    countScore(metrics.companies, TARGET_COMPANY_UNITS) * 0.3;

  const population =
    safeMagnitudeScore(metrics.population, 30) * 0.8 +
    countScore(metrics.workforce, 10000000) * 0.2;

  const innovation =
    countScore(Math.min(metrics.researchCompleted, MAX_RESEARCH_NODES), MAX_RESEARCH_NODES) * 0.4 +
    countScore(Math.min(metrics.researchFacilities, MAX_RESEARCH_FACILITIES), MAX_RESEARCH_FACILITIES) * 0.2 +
    safeMagnitudeScore(metrics.researchPoints, 150) * 0.4;

  const prestige =
    countScore(metrics.prestigeCount, 250) * 0.35 +
    safeMagnitudeScore(metrics.prestigePower, 150) * 0.65;

  const mastery = calculateSharedAchievementMastery({
    sectors: metrics.sectors,
    researchCompleted: metrics.researchCompleted,
    prestigeCount: metrics.prestigeCount,
  }).score;

  const total =
    financial * EMPIRE_POWER_WEIGHTS.financial +
    profitability * EMPIRE_POWER_WEIGHTS.profitability +
    operations * EMPIRE_POWER_WEIGHTS.operations +
    scale * EMPIRE_POWER_WEIGHTS.scale +
    population * EMPIRE_POWER_WEIGHTS.population +
    innovation * EMPIRE_POWER_WEIGHTS.innovation +
    prestige * EMPIRE_POWER_WEIGHTS.prestige +
    mastery * EMPIRE_POWER_WEIGHTS.mastery;

  return {
    financial: clamp(financial, 0, 1000),
    profitability: clamp(profitability, 0, 1000),
    operations: clamp(operations, 0, 1000),
    scale: clamp(scale, 0, 1000),
    population: clamp(population, 0, 1000),
    innovation: clamp(innovation, 0, 1000),
    prestige: clamp(prestige, 0, 1000),
    mastery: clamp(mastery, 0, 1000),
    total: clamp(total, 0, 1000),
  };
}

export function getPlayerEmpireScore(state: GameState, economy: EconomicSummary): EmpireScoreComponents {
  const prestigePower = add(
    add(state.prestige.legacyPoints, state.prestige.cosmicTokens),
    add(state.prestige.infinityShards, state.prestige.transcendenceEnergy)
  );
  const branches = Object.values(state.businesses).reduce(
    (sum, business) => sum + (business.owned > 0 ? safeCount(business.branches) : 0),
    0
  );
  const facilities = Object.values(state.research.facilities).reduce(
    (sum, count) => sum + safeCount(count),
    0
  );
  const completedResearchCount = RESEARCH_NODES.reduce(
    (count, node) => count + (isResearchCompleted(state, node.id) ? 1 : 0),
    0
  );
  const workforce = Math.round(toNumberClamped(economy.workforce.totalEmployed));
  const workforceCoveragePct = calculateComparableWorkforceCoveragePct(
    workforce,
    economy.totalUnitsOwned,
    branches
  );

  return calculateEmpirePowerRating({
    netEquity: economy.finance.netEquity,
    totalAssets: economy.totalAssets,
    lifetimeNetProfit: state.lifetimeNetProfit,
    revenuePerSecond: economy.revenuePerSec,
    netIncomePerSecond: economy.netIncomePerSec,
    operatingMarginPct: economy.finance.operatingMarginPct,
    companies: economy.totalUnitsOwned,
    branches,
    sectors: economy.activeSectorCount,
    workforce,
    workforceCoveragePct,
    population: state.essentialServices.population,
    researchCompleted: completedResearchCount,
    researchFacilities: facilities,
    researchPoints: state.research.lifetimePoints,
    prestigeCount: state.prestigeCount,
    prestigePower,
  });
}

function getRivalMetrics(rival: RivalEmpireState): EmpireScoreMetrics {
  const totalWealth = add(rival.assets, rival.cash);
  const netEquity = sub(totalWealth, rival.debt);
  const netIncome = sub(rival.revenuePerSecond, rival.expensesPerSecond);
  const margin = rival.revenuePerSecond.m > 0
    ? clamp(toNumberClamped(mulScalar(div(netIncome, rival.revenuePerSecond), 100)), -999, 100)
    : 0;
  const workforceCoveragePct = calculateComparableWorkforceCoveragePct(
    rival.workforce,
    rival.companies,
    rival.branches
  );

  return {
    netEquity,
    totalAssets: rival.assets,
    lifetimeNetProfit: rival.lifetimeNetProfit,
    revenuePerSecond: rival.revenuePerSecond,
    netIncomePerSecond: netIncome,
    operatingMarginPct: margin,
    companies: rival.companies,
    branches: rival.branches,
    sectors: rival.sectors,
    workforce: rival.workforce,
    workforceCoveragePct,
    population: rival.population,
    researchCompleted: Math.min(rival.researchCompleted, MAX_RESEARCH_NODES),
    researchFacilities: Math.min(rival.researchFacilities, MAX_RESEARCH_FACILITIES),
    researchPoints: rival.researchPoints,
    prestigeCount: rival.prestigeCount,
    prestigePower: rival.prestigePower,
  };
}

export function getRivalEmpireScore(rival: RivalEmpireState): EmpireScoreComponents {
  return calculateEmpirePowerRating(getRivalMetrics(rival));
}

function simulateFinancialPeriod(rival: RivalEmpireState, profile: RivalProfile, seconds: number): RivalEmpireState {
  if (seconds <= 0) return rival;

  const priorInterest = mulScalar(rival.debt, profile.interestPerSecond);
  const operatingExpenses = subFloorZero(rival.expensesPerSecond, priorInterest);
  const netRate = sub(rival.revenuePerSecond, add(operatingExpenses, priorInterest));
  const profitDelta = mulScalar(netRate, seconds);
  const cashAfter = add(rival.cash, profitDelta);
  let cash = cashAfter;
  let debt = rival.debt;
  if (cashAfter.m < 0) {
    debt = add(debt, { m: -cashAfter.m, e: cashAfter.e });
    cash = ZERO;
  }

  const growthFactor = Math.pow(1 + profile.growthPerMinute, seconds / 60);
  const expenseFactor = Math.pow(1 + profile.costGrowthPerMinute, seconds / 60);
  const marketAppreciation = Math.pow(1 + profile.growthPerMinute * 0.2, seconds / 60);
  const revenuePerSecond = mulScalar(rival.revenuePerSecond, growthFactor);
  const baseExpenses = mulScalar(operatingExpenses, expenseFactor);
  const interestExpense = mulScalar(debt, profile.interestPerSecond);
  const expensesPerSecond = add(baseExpenses, interestExpense);

  return {
    ...rival,
    cash,
    debt,
    lifetimeNetProfit: add(rival.lifetimeNetProfit, profitDelta),
    revenuePerSecond,
    expensesPerSecond,
    assets: mulScalar(rival.assets, marketAppreciation),
    population: mulScalar(rival.population, Math.pow(1 + profile.growthPerMinute * 0.08, seconds / 60)),
  };
}

function applyRivalDecision(
  rival: RivalEmpireState,
  profile: RivalProfile,
  playerScore: number,
  actionOrder: number,
  playerMetrics?: RivalCompetitivePlayerMetrics
): RivalEmpireState {
  const currentScore = getRivalEmpireScore(rival).total;
  const catchUp = playerScore > currentScore + 35;
  const intelligence = getRivalCompetitiveIntelligence(rival, profile, playerMetrics);
  const selected = pickAction(profile, rival.randomSeed, catchUp, intelligence);
  let next = { ...rival, randomSeed: selected.seed, totalActions: rival.totalActions + 1 };
  const assetBase = rival.assets.m > 0 ? rival.assets : pow10(profile.startingExponent);
  let action = selected.action;

  if (action === 'deleveraging' && next.debt.m > 0) {
    const repayment = mulScalar(next.debt, 0.045);
    if (gte(next.cash, repayment)) {
      next = {
        ...next,
        cash: subFloorZero(next.cash, repayment),
        debt: subFloorZero(next.debt, repayment),
        expensesPerSecond: subFloorZero(next.expensesPerSecond, mulScalar(repayment, profile.interestPerSecond)),
      };
      return pushActivity(next, 'Reduced leverage and protected the balance sheet', actionOrder);
    }
    return pushActivity(next, 'Preserved liquidity instead of overextending debt repayment', actionOrder);
  }
  if (action === 'deleveraging') action = 'efficiency';

  if (action === 'prestige' && log10(assetBase) >= 36) {
    const earned = pow10(Math.max(1, Math.floor((log10(assetBase) - 24) * 0.22)));
    const nextPrestigeCount = next.prestigeCount + 1;
    // Ascension resets active run operations, cash, debt, and facilities like the player,
    // while retaining lifetime profit, completed research knowledge, and prestige power.
    const restartExponent = Math.min(24, Math.max(9, profile.startingExponent + nextPrestigeCount));
    const restartAssets = pow10(restartExponent);
    const restartRevenue = mulScalar(restartAssets, 0.000022 * (1 + nextPrestigeCount * 0.12));
    next = {
      ...next,
      cash: mulScalar(restartAssets, 0.12),
      assets: restartAssets,
      debt: ZERO,
      revenuePerSecond: restartRevenue,
      expensesPerSecond: mulScalar(restartRevenue, 1 - profile.startingMargin),
      companies: 12 + nextPrestigeCount * 4,
      branches: 16 + nextPrestigeCount * 6,
      sectors: Math.min(SECTORS.length, 3 + nextPrestigeCount),
      workforce: 2400 + nextPrestigeCount * 1200,
      researchFacilities: Math.min(MAX_RESEARCH_FACILITIES, 1),
      researchPoints: ZERO,
      prestigeCount: nextPrestigeCount,
      prestigePower: add(next.prestigePower, earned),
      efficiency: clamp(next.efficiency + 0.006, 0.75, 1.5),
    };
    return pushActivity(next, 'Completed an ascension cycle and restarted with permanent legacy bonuses', actionOrder);
  }
  if (action === 'prestige') action = 'research';

  const costFractions: Record<Exclude<RivalAction, 'deleveraging' | 'prestige'>, number> = {
    expansion: 0.058,
    industrial: 0.052,
    efficiency: 0.038,
    research: 0.042,
    infrastructure: 0.048,
    investment: 0.044,
  };
  const cost = mulScalar(assetBase, costFractions[action as keyof typeof costFractions]);

  if (!gte(next.cash, cost)) {
    return pushActivity(next, 'Held capital and delayed expansion to protect liquidity', actionOrder);
  }

  // Capitalize purchases at 1:1 historical cost basis (matching player balance-sheet accounting).
  next = {
    ...next,
    cash: subFloorZero(next.cash, cost),
    assets: add(next.assets, cost),
  };

  const maxYieldRate = mulScalar(next.assets, 0.00012);
  const capRevenue = (candidate: BigNum): BigNum =>
    gte(candidate, maxYieldRate) ? maxYieldRate : candidate;

  switch (action) {
    case 'expansion':
      next = {
        ...next,
        companies: next.companies + 1,
        branches: next.branches + 1,
        workforce: next.workforce + Math.max(40, Math.round(next.workforce * 0.012)),
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0065)),
        expensesPerSecond: mulScalar(next.expensesPerSecond, 1.0052),
      };
      return pushActivity(next, 'Expanded the business portfolio and opened new branches', actionOrder);
    case 'industrial':
      next = {
        ...next,
        companies: next.companies + 1,
        sectors: Math.min(SECTORS.length, next.sectors + (next.totalActions % 4 === 0 ? 1 : 0)),
        workforce: next.workforce + Math.max(80, Math.round(next.workforce * 0.018)),
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0055)),
        expensesPerSecond: mulScalar(next.expensesPerSecond, 1.0046),
      };
      return pushActivity(next, 'Added industrial capacity and expanded the production network', actionOrder);
    case 'efficiency': {
      const interest = mulScalar(next.debt, profile.interestPerSecond);
      const operatingOnly = subFloorZero(next.expensesPerSecond, interest);
      const minOperating = mulScalar(next.revenuePerSecond, 0.12);
      const reducedOperating = mulScalar(operatingOnly, 0.992);
      const clampedOperating = gte(reducedOperating, minOperating) ? reducedOperating : operatingOnly;
      next = {
        ...next,
        efficiency: clamp(next.efficiency + 0.012, 0.75, 1.5),
        morale: clamp(next.morale + 0.005, 0.65, 1),
        expensesPerSecond: add(clampedOperating, interest),
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0025)),
      };
      return pushActivity(next, 'Improved workforce productivity and reduced operating waste', actionOrder);
    }
    case 'research': {
      const nextCompleted = Math.min(MAX_RESEARCH_NODES, next.researchCompleted + 1);
      const nextFacilities = next.researchCompleted < MAX_RESEARCH_NODES && nextCompleted % 4 === 0
        ? Math.min(MAX_RESEARCH_FACILITIES, next.researchFacilities + 1)
        : Math.min(MAX_RESEARCH_FACILITIES, next.researchFacilities);
      next = {
        ...next,
        researchCompleted: nextCompleted,
        researchFacilities: nextFacilities,
        researchPoints: add(next.researchPoints, mulScalar(cost, 0.0002)),
        efficiency: clamp(next.efficiency + 0.006, 0.75, 1.5),
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0042)),
        expensesPerSecond: mulScalar(next.expensesPerSecond, 1.0028),
      };
      return pushActivity(next, 'Completed a research programme and deployed new technology', actionOrder);
    }
    case 'infrastructure':
      next = {
        ...next,
        serviceFacilities: next.serviceFacilities + 1,
        population: mulScalar(next.population, 1.032),
        workforce: next.workforce + Math.max(60, Math.round(next.workforce * 0.012)),
        morale: clamp(next.morale + 0.01, 0.65, 1),
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0036)),
        expensesPerSecond: mulScalar(next.expensesPerSecond, 1.003),
      };
      return pushActivity(next, 'Expanded essential services to support population growth', actionOrder);
    case 'investment':
      next = {
        ...next,
        revenuePerSecond: capRevenue(mulScalar(next.revenuePerSecond, 1.0034)),
        expensesPerSecond: mulScalar(next.expensesPerSecond, 1.0014),
      };
      return pushActivity(next, 'Rebalanced the treasury and allocated new investment capital', actionOrder);
    default:
      return next;
  }
}

function advanceOneRival(
  initial: RivalEmpireState,
  profile: RivalProfile,
  elapsedSeconds: number,
  playerScore: number,
  startSimSeconds: number,
  playerMetrics?: RivalCompetitivePlayerMetrics
): RivalEmpireState {
  let rival = initial;
  let remaining = elapsedSeconds;
  let decisionCount = 0;
  let currentSimSeconds = startSimSeconds;

  while (remaining > 0) {
    const segment = Math.min(remaining, Math.max(1, rival.nextDecisionInSeconds));
    rival = simulateFinancialPeriod(rival, profile, segment);
    remaining -= segment;
    currentSimSeconds += segment;
    rival = {
      ...rival,
      nextDecisionInSeconds: Math.max(0, rival.nextDecisionInSeconds - segment),
    };

    if (rival.nextDecisionInSeconds <= 0 && decisionCount < 2048) {
      rival = applyRivalDecision(rival, profile, playerScore, currentSimSeconds, playerMetrics);
      const random = nextRandom(rival.randomSeed);
      rival = {
        ...rival,
        randomSeed: random.seed,
        nextDecisionInSeconds: profile.decisionIntervalSeconds * (0.82 + random.value * 0.36),
      };
      decisionCount += 1;
    } else if (rival.nextDecisionInSeconds <= 0) {
      rival = {
        ...rival,
        nextDecisionInSeconds: profile.decisionIntervalSeconds,
      };
    }
  }

  return rival;
}

export function advanceRivalLeague(
  state: LocalRivalLeagueState,
  elapsedSeconds: number,
  playerScore: number,
  maxStepSeconds: number = MAX_RIVAL_CATCH_UP_SECONDS,
  playerMetrics?: RivalCompetitivePlayerMetrics
): LocalRivalLeagueState {
  const safeMax = clamp(maxStepSeconds, 0, MAX_SIMULATION_STEP_SECONDS);
  const safeElapsed = clamp(elapsedSeconds, 0, safeMax);
  if (safeElapsed <= 0) return state;

  const profilesById = new Map(RIVAL_PROFILES.map((profile) => [profile.id, profile]));
  const rivals = state.rivals.map((rival) => {
    const profile = profilesById.get(rival.id);
    return profile
      ? advanceOneRival(rival, profile, safeElapsed, clamp(playerScore, 0, 1000), state.simulatedSeconds, playerMetrics)
      : rival;
  });

  const nextUpdatedAt = state.lastUpdatedAt + safeElapsed * 1000;
  return {
    ...state,
    lastUpdatedAt: nextUpdatedAt,
    highestTimestampSeen: Math.max(state.highestTimestampSeen ?? state.lastUpdatedAt, nextUpdatedAt),
    simulatedSeconds: state.simulatedSeconds + safeElapsed,
    rivals,
  };
}

function scoreForCategory(components: EmpireScoreComponents, category: LeaderboardCategory): number {
  switch (category) {
    case 'wealth': return components.financial;
    case 'profitability': return components.profitability;
    case 'industrial': return components.operations;
    case 'scale': return components.scale;
    case 'population': return components.population;
    case 'innovation': return components.innovation;
    case 'prestige': return components.prestige;
    case 'mastery': return components.mastery;
    default: return components.total;
  }
}

export function buildLeaderboardEntries(
  playerState: GameState,
  economy: EconomicSummary,
  league: LocalRivalLeagueState,
  category: LeaderboardCategory = 'overall'
): LeaderboardEntry[] {
  const playerComponents = getPlayerEmpireScore(playerState, economy);
  const playerEntries: LeaderboardEntry[] = hasPlayerCompanyOwnership(playerState) ? [{
    id: 'local-player',
    name: playerState.playerProfile?.companyPublicName?.trim() || 'Independent Enterprise',
    subtitle: getPlayerSystemVerifiedTitle(playerState),
    kind: 'player' as const,
    rank: 0,
    score: scoreForCategory(playerComponents, category),
    components: playerComponents,
    wealth: economy.finance.netEquity,
    netProfit: playerState.lifetimeNetProfit,
    netIncomePerSecond: economy.netIncomePerSec,
  }] : [];


  const rivalEntries: LeaderboardEntry[] = league.rivals.map((rival) => {
    const components = getRivalEmpireScore(rival);
    const totalWealth = add(rival.assets, rival.cash);
    const equity = sub(totalWealth, rival.debt);
    return {
      id: rival.id,
      name: RIVAL_PROFILES.find((profile) => profile.id === rival.id)?.name ?? rival.id,
      subtitle: RIVAL_PROFILES.find((profile) => profile.id === rival.id)?.title ?? 'Autonomous AI rival',
      kind: 'ai',
      rank: 0,
      score: scoreForCategory(components, category),
      components,
      wealth: equity,
      netProfit: rival.lifetimeNetProfit,
      netIncomePerSecond: sub(rival.revenuePerSecond, rival.expensesPerSecond),
      rival,
    };
  });

  return rankLeaderboardEntries([...playerEntries, ...rivalEntries]);
}


const LEADERBOARD_HISTORY_CATEGORIES: readonly LeaderboardCategory[] = [
  'overall',
  'wealth',
  'profitability',
  'industrial',
  'scale',
  'population',
  'innovation',
  'prestige',
  'mastery',
];

/**
 * Creates an immutable, compact history record from the same ranking engine
 * used by the live local leaderboard. The history never becomes a financial
 * source of truth and does not contain private player fields.
 */
export function createLeaderboardHistorySnapshot(
  playerState: GameState,
  economy: EconomicSummary,
  league: LocalRivalLeagueState,
  capturedAt: number = Date.now()
): LeaderboardHistorySnapshot {
  const simulatedSeconds = Math.max(0, Math.floor(league.simulatedSeconds));
  const bucket = Math.floor(simulatedSeconds / LEADERBOARD_HISTORY_INTERVAL_SECONDS);
  const rankings = {} as Record<LeaderboardCategory, LeaderboardHistoryEntry[]>;

  for (const category of LEADERBOARD_HISTORY_CATEGORIES) {
    rankings[category] = buildLeaderboardEntries(playerState, economy, league, category).map((entry) => ({
      id: entry.id.slice(0, 128),
      name: entry.name.slice(0, 120),
      kind: entry.kind,
      rank: entry.rank,
      score: Number.isFinite(entry.score) ? Number(entry.score.toFixed(3)) : 0,
    }));
  }

  return {
    id: `leaderboard:${LEADERBOARD_RANKING_ALGORITHM_VERSION}:${bucket}`,
    capturedAt: Number.isFinite(capturedAt) && capturedAt > 0 ? capturedAt : Date.now(),
    simulatedSeconds,
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    rankings,
  };
}

/** Adds a history record once and keeps a bounded rolling 24-hour window. */
export function appendLeaderboardHistorySnapshot(
  league: LocalRivalLeagueState,
  snapshot: LeaderboardHistorySnapshot
): LocalRivalLeagueState {
  const current = league.history ?? [];
  if (current.some((item) => item.id === snapshot.id)) return league;

  const history = [...current, snapshot]
    .sort((a, b) => a.simulatedSeconds - b.simulatedSeconds || a.capturedAt - b.capturedAt)
    .slice(-LEADERBOARD_HISTORY_MAX_SNAPSHOTS);

  return { ...league, history };
}

/**
 * Captures at most one record for the current 15-minute simulation bucket.
 * Large offline catch-up produces the current checkpoint only; the engine
 * never fabricates intermediate states that were not actually simulated.
 */
export function captureLeaderboardHistoryIfDue(
  playerState: GameState,
  economy: EconomicSummary,
  league: LocalRivalLeagueState,
  capturedAt: number = Date.now()
): LocalRivalLeagueState {
  if (league.simulatedSeconds < LEADERBOARD_HISTORY_INTERVAL_SECONDS) return league;

  const snapshot = createLeaderboardHistorySnapshot(playerState, economy, league, capturedAt);
  return appendLeaderboardHistorySnapshot(league, snapshot);
}

function parseLeaderboardHistory(value: unknown): LeaderboardHistorySnapshot[] {
  if (!Array.isArray(value)) return [];

  const snapshots: LeaderboardHistorySnapshot[] = [];
  const seen = new Set<string>();

  for (const candidate of value) {
    if (typeof candidate !== 'object' || candidate === null) continue;
    const item = candidate as Record<string, unknown>;
    if (
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      item.id.length > 128 ||
      seen.has(item.id) ||
      !Number.isFinite(item.capturedAt) ||
      Number(item.capturedAt) <= 0 ||
      !Number.isFinite(item.simulatedSeconds) ||
      Number(item.simulatedSeconds) < 0 ||
      typeof item.algorithmVersion !== 'string' ||
      !item.algorithmVersion.trim() ||
      item.algorithmVersion.length > 80 ||
      typeof item.rankings !== 'object' ||
      item.rankings === null
    ) continue;

    const rawRankings = item.rankings as Record<string, unknown>;
    const rankings = {} as Record<LeaderboardCategory, LeaderboardHistoryEntry[]>;
    let valid = true;

    for (const category of LEADERBOARD_HISTORY_CATEGORIES) {
      const rawEntries = rawRankings[category];
      if (!Array.isArray(rawEntries) || rawEntries.length > 100) {
        valid = false;
        break;
      }

      const entries: LeaderboardHistoryEntry[] = [];
      for (const rawEntry of rawEntries) {
        if (typeof rawEntry !== 'object' || rawEntry === null) continue;
        const entry = rawEntry as Record<string, unknown>;
        if (
          typeof entry.id !== 'string' ||
          !entry.id.trim() ||
          entry.id.length > 128 ||
          typeof entry.name !== 'string' ||
          entry.name.length > 120 ||
          (entry.kind !== 'player' && entry.kind !== 'ai') ||
          !Number.isInteger(entry.rank) ||
          Number(entry.rank) < 1 ||
          Number(entry.rank) > 100 ||
          !Number.isFinite(entry.score) ||
          Number(entry.score) < 0 ||
          Number(entry.score) > 1000
        ) continue;

        entries.push({
          id: entry.id,
          name: entry.name,
          kind: entry.kind,
          rank: Number(entry.rank),
          score: Number(entry.score),
        });
      }
      rankings[category] = entries;
    }

    if (!valid) continue;
    seen.add(item.id);
    snapshots.push({
      id: item.id,
      capturedAt: Number(item.capturedAt),
      simulatedSeconds: Number(item.simulatedSeconds),
      algorithmVersion: item.algorithmVersion,
      rankings,
    });
  }

  return snapshots
    .sort((a, b) => a.simulatedSeconds - b.simulatedSeconds || a.capturedAt - b.capturedAt)
    .slice(-LEADERBOARD_HISTORY_MAX_SNAPSHOTS);
}

export interface RivalStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isRivalEmpireState(value: unknown): value is RivalEmpireState {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  const numericFields = [
    'companies', 'branches', 'sectors', 'workforce', 'researchCompleted',
    'researchFacilities', 'prestigeCount', 'serviceFacilities', 'efficiency',
    'morale', 'totalActions', 'nextDecisionInSeconds', 'randomSeed',
  ];
  const bigNumFields = [
    'cash', 'assets', 'debt', 'lifetimeNetProfit', 'revenuePerSecond',
    'expensesPerSecond', 'population', 'researchPoints', 'prestigePower',
  ];
  return (
    typeof item.id === 'string' &&
    numericFields.every((key) => typeof item[key] === 'number' && Number.isFinite(item[key] as number)) &&
    bigNumFields.every((key) => isValidBN(item[key])) &&
    Array.isArray(item.recentActivity) &&
    item.recentActivity.every((entry) => typeof entry === 'string')
  );
}

export function parseRivalLeagueData(raw: unknown, now: number = Date.now()): LocalRivalLeagueState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const parsed = raw as Record<string, unknown>;
  if (
    parsed.schemaVersion !== LOCAL_RIVAL_SCHEMA_VERSION ||
    !Array.isArray(parsed.rivals) ||
    !Number.isFinite(parsed.lastUpdatedAt) ||
    !Number.isFinite(parsed.simulatedSeconds)
  ) {
    return null;
  }

  const stored = parsed.rivals.filter(isRivalEmpireState);
  const storedById = new Map(stored.map((rival) => [rival.id, rival]));
  const defaults = createInitialRivalLeague(now);
  const sameBalanceEpoch = parsed.balanceEpoch === RIVAL_BALANCE_EPOCH;
  const lastUpdatedAt = Number(parsed.lastUpdatedAt);
  const highestTimestampSeen = Number.isFinite(parsed.highestTimestampSeen)
    ? Math.max(Number(parsed.highestTimestampSeen), lastUpdatedAt)
    : lastUpdatedAt;

  return {
    schemaVersion: LOCAL_RIVAL_SCHEMA_VERSION,
    balanceEpoch: RIVAL_BALANCE_EPOCH,
    lastUpdatedAt,
    highestTimestampSeen,
    simulatedSeconds: sameBalanceEpoch ? Math.max(0, Number(parsed.simulatedSeconds)) : 0,
    rivals: defaults.rivals.map((fallback, index) => {
      const match = sameBalanceEpoch ? storedById.get(fallback.id) : undefined;
      if (!match) return fallback;
      return {
        ...match,
        lastActionSimSeconds: Number.isFinite(match.lastActionSimSeconds) ? match.lastActionSimSeconds : 0,
        researchCompleted: Math.min(match.researchCompleted, MAX_RESEARCH_NODES),
        researchFacilities: Math.min(match.researchFacilities, MAX_RESEARCH_FACILITIES),
        recentActivity: match.recentActivity.length > 0 ? match.recentActivity : [RIVAL_PROFILES[index].strategy],
      };
    }),
    history: sameBalanceEpoch ? parseLeaderboardHistory(parsed.history) : [],
  };
}

export function loadLocalRivalLeague(
  storage: RivalStorageLike = window.localStorage,
  now: number = Date.now()
): LocalRivalLeagueState {
  try {
    const raw = storage.getItem(LOCAL_RIVAL_SAVE_KEY);
    if (!raw) return createInitialRivalLeague(now);
    const parsed = parseRivalLeagueData(JSON.parse(raw), now);
    return parsed ?? createInitialRivalLeague(now);
  } catch {
    return createInitialRivalLeague(now);
  }
}

export function saveLocalRivalLeague(
  league: LocalRivalLeagueState,
  storage: RivalStorageLike = window.localStorage
): boolean {
  try {
    storage.setItem(LOCAL_RIVAL_SAVE_KEY, JSON.stringify(league));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalRivalLeague(
  storage: RivalStorageLike = window.localStorage
): void {
  try {
    storage.removeItem(LOCAL_RIVAL_SAVE_KEY);
  } catch {
    // Local storage may be unavailable in restricted browser contexts.
  }
}
