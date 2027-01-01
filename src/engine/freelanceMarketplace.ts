import {
  add,
  deserializeBN,
  gte,
  log10,
  mulScalar,
  serializeBN,
  subFloorZero,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import {
  FREELANCE_CLIENT_PROFILES,
  FREELANCE_MARKET_POLICY,
  FREELANCE_OPPORTUNITY_TEMPLATES,
  FREELANCE_RIVAL_PROFILES,
  type FreelanceDifficulty,
  type FreelanceSkillId,
} from './data/freelance';
import { getTxtRestaurantReferencePrice, normalizeCareerState } from './career';
import { getPersonalFundsBalance, postPersonalCredit } from './finance/core';
import { resolvePrimaryReceivingAccountCode } from './finance/banking';
import { computeEconomy } from './economy';
import { SECTORS } from './data/industries';
import { getWorldTimeSnapshot } from './worldTime';
import type {
  FreelanceClientState,
  FreelanceContractState,
  FreelanceMarketState,
  FreelanceOpportunityState,
  FreelancePayoutEntry,
  FreelancePortfolioEntry,
  FreelanceRivalState,
  GameState,
  SectorId,
  SerializedFreelanceMarketState,
} from './types';

export interface FreelanceActionResult {
  state: GameState;
  ok: boolean;
  message: string;
}

const safeInteger = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : fallback;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Raises client-facing project quotes as the player builds a verified delivery
 * record. Volume grows logarithmically and reputation adds a bounded premium.
 */
export function getFreelancePriceMultiplier(totalProjectsCompleted: number, reputation: number): number {
  const completed = safeInteger(totalProjectsCompleted);
  const normalizedReputation = clamp(safeInteger(reputation), 0, FREELANCE_MARKET_POLICY.maximumClientTrust);
  const volumeBonus = Math.min(
    FREELANCE_MARKET_POLICY.maximumProjectVolumePriceBonus,
    Math.log2(completed + 1) * FREELANCE_MARKET_POLICY.projectVolumePriceBonusPerDoubling
  );
  const reputationBonus = Math.min(
    FREELANCE_MARKET_POLICY.maximumReputationProjectPriceBonus,
    normalizedReputation * FREELANCE_MARKET_POLICY.reputationProjectPriceBonusPerPoint
  );
  return Number((1 + volumeBonus + reputationBonus).toFixed(4));
}

/** A loyalty schedule lowers the platform's marginal take as the freelancer succeeds. */
export function getFreelancePlatformFeeRate(totalProjectsCompleted: number): number {
  const completed = safeInteger(totalProjectsCompleted);
  const tier = [...FREELANCE_MARKET_POLICY.platformFeeTiers]
    .reverse()
    .find((entry) => completed >= entry.minimumCompletedProjects);
  return tier?.rate ?? FREELANCE_MARKET_POLICY.platformFeeRate;
}

export function isGoldFreelanceProject(grossReward: BigNum): boolean {
  return gte(
    grossReward,
    mulScalar(getTxtRestaurantReferencePrice(), FREELANCE_MARKET_POLICY.goldProjectMinimumRewardShare)
  );
}

const isSkill = (value: unknown): value is FreelanceSkillId =>
  typeof value === 'string' &&
  ['analytics', 'creative', 'operations', 'technology', 'finance', 'research', 'customer', 'logistics'].includes(value);

const isDifficulty = (value: unknown): value is FreelanceDifficulty =>
  value === 'quick' || value === 'standard' || value === 'specialist';

const isSector = (value: unknown): value is SectorId =>
  typeof value === 'string' && SECTORS.some((sector) => sector.id === value);

const currentDay = (state: Pick<GameState, 'worldTime'>): number =>
  Math.max(1, getWorldTimeSnapshot(state.worldTime).dayNumber);

const currentTimestamp = (state: Pick<GameState, 'worldTime'>): number =>
  state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;

const emptySkillExperience = (): Record<FreelanceSkillId, number> => ({
  analytics: 0,
  creative: 0,
  operations: 0,
  technology: 0,
  finance: 0,
  research: 0,
  customer: 0,
  logistics: 0,
});

function createInitialClientStates(): FreelanceClientState[] {
  const anchor = getTxtRestaurantReferencePrice();
  return FREELANCE_CLIENT_PROFILES.map((profile) => ({
    id: profile.id,
    availableBudget: mulScalar(anchor, profile.initialBudgetShare),
    reservedEscrow: ZERO,
    trustScore: 50,
    repeatBusinessCount: 0,
    completedProjects: 0,
    totalSpent: ZERO,
    lastReviewRating: 0,
  }));
}

function createInitialRivalStates(): FreelanceRivalState[] {
  return FREELANCE_RIVAL_PROFILES.map((profile) => ({
    id: profile.id,
    reputation: profile.startingReputation,
    completedProjects: profile.startingProjects,
    averageQuality: 76 + (profile.startingReputation % 13),
    skillExperience: profile.startingProjects * 28,
    lifetimeNet: mulScalar(getTxtRestaurantReferencePrice(), profile.startingProjects * 0.0018),
    lastActiveDay: 1,
    lastProjectTitle: 'Established professional portfolio',
  }));
}

function createInitialSectorDemand(): Record<SectorId, number> {
  return Object.fromEntries(SECTORS.map((sector) => [sector.id, 0.75])) as Record<SectorId, number>;
}

function getRecentFreelanceTemplateCooldownIds(
  contracts: FreelanceContractState[],
  portfolio: FreelancePortfolioEntry[],
  dayNumber: number
): Set<string> {
  const cooldownDays = FREELANCE_MARKET_POLICY.completedTemplateCooldownDays;
  const portfolioDayByContract = new Map(portfolio.map((entry) => [entry.contractId, entry.completedDay]));
  return new Set(
    contracts
      .filter((contract) => {
        if (contract.status === 'paid') {
          const completedDay = contract.completedDay ?? portfolioDayByContract.get(contract.id);
          return completedDay !== undefined && dayNumber - completedDay < cooldownDays;
        }
        return contract.status === 'cancelled' && dayNumber - contract.acceptedDay < cooldownDays;
      })
      .map((contract) => contract.templateId)
  );
}

interface OpportunityCandidate {
  boardScore: number;
  goldProject: boolean;
  opportunity: FreelanceOpportunityState;
}

function createOpportunityCandidate(
  template: typeof FREELANCE_OPPORTUNITY_TEMPLATES[number],
  dayNumber: number,
  clients: FreelanceClientState[],
  rivals: FreelanceRivalState[],
  sectorDemand: Record<SectorId, number>,
  totalProjectsCompleted: number,
  reputation: number,
  fundingSource: 'client' | 'market-reserve',
  allowUnfundedClientQuote = false
): OpportunityCandidate | null {
  const client = clients.find((entry) => entry.id === template.clientId);
  const clientProfile = FREELANCE_CLIENT_PROFILES.find((entry) => entry.id === template.clientId);
  if (!client || !clientProfile) return null;
  if (fundingSource === 'market-reserve' &&
      (template.difficulty !== 'quick' ||
        template.rewardShare > FREELANCE_MARKET_POLICY.marketReserveMaximumProjectShare)) return null;

  const anchor = getTxtRestaurantReferencePrice();
  const progressionMultiplier = getFreelancePriceMultiplier(totalProjectsCompleted, reputation);
  const platformFeeRate = getFreelancePlatformFeeRate(totalProjectsCompleted);
  const demandIndex = clamp(sectorDemand[template.sectorId] ?? 0.75, 0.55, 1.6);
  const matchingRivalSupply = rivals.reduce((supply, rival) => {
    const profile = FREELANCE_RIVAL_PROFILES.find((entry) => entry.id === rival.id);
    if (!profile || (profile.primarySkill !== template.skillId && !profile.focusSectors.includes(template.sectorId))) return supply;
    return supply + 0.65 + rival.reputation / 250;
  }, 0);
  const competitionIndex = clamp(matchingRivalSupply * 12 - Math.max(0, demandIndex - 1) * 12, 0, 75);
  const repeatClient = client.repeatBusinessCount > 0 ||
    client.trustScore >= FREELANCE_MARKET_POLICY.minimumClientTrustForRepeat;
  const demandMultiplier = clamp(0.88 + (demandIndex - 0.75) * 0.28 - competitionIndex * 0.00045, 0.76, 1.28);
  const relationshipMultiplier = repeatClient ? 1 + Math.min(0.045, client.trustScore / 2400) : 1;
  const grossReward = mulScalar(
    anchor,
    template.rewardShare * demandMultiplier * relationshipMultiplier * progressionMultiplier
  );
  const escrowAmount = mulScalar(grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate);
  if (fundingSource === 'client' && !allowUnfundedClientQuote && !gte(client.availableBudget, escrowAmount)) return null;

  const index = FREELANCE_OPPORTUNITY_TEMPLATES.indexOf(template);
  const rotation = ((dayNumber * 7 + index * 11) % 17) / 100;
  const goldProject = isGoldFreelanceProject(grossReward);
  const boardScore = demandIndex + client.trustScore / 500 + (repeatClient ? 0.08 : 0) -
    competitionIndex * 0.002 + rotation + (goldProject ? 0.12 : 0);
  const opportunity: FreelanceOpportunityState = {
    id: 'freelance-offer-' + dayNumber + '-' + template.id,
    templateId: template.id,
    clientId: template.clientId,
    clientName: template.clientName,
    title: template.title,
    category: template.category,
    skillId: template.skillId,
    sectorId: template.sectorId,
    description: template.description,
    difficulty: template.difficulty,
    workUnitsRequired: template.workUnitsRequired,
    grossReward,
    pricingVersion: FREELANCE_MARKET_POLICY.pricingVersion,
    platformFeeRate,
    progressionMultiplier,
    fundingSource,
    demandIndex,
    competitionIndex,
    repeatClient,
    createdDay: dayNumber,
    expiresDay: dayNumber + 1,
  };
  return { boardScore, goldProject, opportunity };
}

function buildOpportunityBoard(
  dayNumber: number,
  clients: FreelanceClientState[],
  rivals: FreelanceRivalState[],
  sectorDemand: Record<SectorId, number>,
  marketLiquidityReserve: BigNum,
  options: {
    excludeTemplateIds?: ReadonlySet<string>;
    reservedClientIds?: ReadonlySet<string>;
    limit?: number;
    totalProjectsCompleted?: number;
    reputation?: number;
    includeMarketReserveOpportunity?: boolean;
  } = {}
): FreelanceOpportunityState[] {
  const maximum = Math.max(0, Math.min(
    FREELANCE_MARKET_POLICY.opportunitiesPerBoard,
    options.limit ?? FREELANCE_MARKET_POLICY.opportunitiesPerBoard
  ));
  if (maximum === 0) return [];

  const completed = options.totalProjectsCompleted ?? 0;
  const reputation = options.reputation ?? 0;
  const ranked = FREELANCE_OPPORTUNITY_TEMPLATES
    .filter((template) =>
      !options.excludeTemplateIds?.has(template.id) &&
      !options.reservedClientIds?.has(template.clientId)
    )
    .map((template) => createOpportunityCandidate(
      template, dayNumber, clients, rivals, sectorDemand, completed, reputation, 'client'
    ))
    .filter((entry): entry is OpportunityCandidate => entry !== null)
    .sort((a, b) => b.boardScore - a.boardScore);

  const selected: OpportunityCandidate[] = [];
  const selectedClients = new Set<string>();
  const pickTier = (matches: (candidate: OpportunityCandidate) => boolean, count: number) => {
    for (const candidate of ranked) {
      if (selected.length >= maximum || count <= 0) break;
      if (!matches(candidate) || selectedClients.has(candidate.opportunity.clientId)) continue;
      selected.push(candidate);
      selectedClients.add(candidate.opportunity.clientId);
      count -= 1;
    }
  };

  pickTier((item) => item.goldProject, FREELANCE_MARKET_POLICY.boardMix.gold);
  pickTier((item) => !item.goldProject && item.opportunity.difficulty === 'quick', FREELANCE_MARKET_POLICY.boardMix.quick);
  pickTier((item) => !item.goldProject && item.opportunity.difficulty === 'standard', FREELANCE_MARKET_POLICY.boardMix.standard);
  pickTier((item) => !item.goldProject && item.opportunity.difficulty === 'specialist', FREELANCE_MARKET_POLICY.boardMix.specialist);

  for (const candidate of ranked) {
    if (selected.length >= Math.min(maximum, FREELANCE_CLIENT_PROFILES.length)) break;
    if (selectedClients.has(candidate.opportunity.clientId)) continue;
    if (candidate.goldProject && selected.some((entry) => entry.goldProject)) continue;
    selected.push(candidate);
    selectedClients.add(candidate.opportunity.clientId);
  }

  // One sponsored micro-project bridges temporary exhaustion of individual client wallets.
  if (options.includeMarketReserveOpportunity !== false && selected.length < maximum &&
      gte(marketLiquidityReserve, mulScalar(getTxtRestaurantReferencePrice(), 0.0001))) {
    const reserveCandidate = FREELANCE_OPPORTUNITY_TEMPLATES
      .filter((template) =>
        !options.excludeTemplateIds?.has(template.id) &&
        !selected.some((entry) => entry.opportunity.templateId === template.id) &&
        template.difficulty === 'quick' &&
        template.rewardShare <= FREELANCE_MARKET_POLICY.marketReserveMaximumProjectShare
      )
      .map((template) => createOpportunityCandidate(
        template, dayNumber, clients, rivals, sectorDemand, completed, reputation, 'market-reserve'
      ))
      .filter((entry): entry is OpportunityCandidate => entry !== null)
      .filter((entry) => gte(
        marketLiquidityReserve,
        mulScalar(entry.opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate)
      ))
      .sort((a, b) =>
        toNumberClamped(a.opportunity.grossReward) - toNumberClamped(b.opportunity.grossReward) ||
        b.boardScore - a.boardScore
      )[0];
    if (reserveCandidate) selected.push(reserveCandidate);
  }

  return selected
    .sort((a, b) => b.boardScore - a.boardScore)
    .slice(0, maximum)
    .map((entry) => entry.opportunity);
}

export function createInitialFreelanceMarketState(dayNumber = 1): FreelanceMarketState {
  const normalizedDay = Math.max(1, safeInteger(dayNumber, 1));
  const clients = createInitialClientStates();
  const rivals = createInitialRivalStates();
  const sectorDemand = createInitialSectorDemand();
  const marketLiquidityReserve = mulScalar(
    getTxtRestaurantReferencePrice(),
    FREELANCE_MARKET_POLICY.marketReserveInitialShare
  );
  return {
    opportunities: buildOpportunityBoard(normalizedDay, clients, rivals, sectorDemand, marketLiquidityReserve),
    contracts: [],
    ledger: [],
    clients,
    rivals,
    portfolio: [],
    sectorDemand,
    escrowBalance: ZERO,
    marketLiquidityReserve,
    marketReserveLastRefillDay: normalizedDay,
    marketInventoryVersion: FREELANCE_MARKET_POLICY.inventoryVersion,
    reputation: 0,
    totalProjectsCompleted: 0,
    skillExperience: emptySkillExperience(),
    boardDay: normalizedDay,
    nextContractSequence: 1,
    lifetimeGross: ZERO,
    lifetimeFees: ZERO,
    lifetimeNet: ZERO,
  };
}

function normalizeOpportunity(value: unknown): FreelanceOpportunityState | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.templateId !== 'string') return null;
  const template = FREELANCE_OPPORTUNITY_TEMPLATES.find((item) => item.id === value.templateId);
  if (!template) return null;
  return {
    id: value.id.slice(0, 120),
    templateId: template.id,
    clientId: template.clientId,
    clientName: typeof value.clientName === 'string' ? value.clientName.slice(0, 100) : template.clientName,
    title: typeof value.title === 'string' ? value.title.slice(0, 120) : template.title,
    category: typeof value.category === 'string' ? value.category.slice(0, 60) : template.category,
    skillId: isSkill(value.skillId) ? value.skillId : template.skillId,
    sectorId: template.sectorId,
    description: typeof value.description === 'string' ? value.description.slice(0, 400) : template.description,
    difficulty: isDifficulty(value.difficulty) ? value.difficulty : template.difficulty,
    workUnitsRequired: Math.max(1, Math.min(5, safeInteger(value.workUnitsRequired, template.workUnitsRequired))),
    grossReward: deserializeBN(value.grossReward, mulScalar(getTxtRestaurantReferencePrice(), template.rewardShare)),
    pricingVersion: safeInteger(value.pricingVersion, 1),
    platformFeeRate: clamp(Number(value.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate), 0, 0.25),
    progressionMultiplier: clamp(Number(value.progressionMultiplier ?? 1), 1, 1.5),
    fundingSource: value.fundingSource === 'market-reserve' ? 'market-reserve' : 'client',
    demandIndex: clamp(Number(value.demandIndex ?? 0.75), 0.55, 1.6),
    competitionIndex: clamp(Number(value.competitionIndex ?? 0), 0, 100),
    repeatClient: Boolean(value.repeatClient),
    createdDay: Math.max(1, safeInteger(value.createdDay, 1)),
    expiresDay: Math.max(1, safeInteger(value.expiresDay, 2)),
  };
}

function normalizeContract(value: unknown): FreelanceContractState | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.opportunityId !== 'string' ||
    typeof value.templateId !== 'string' || !isSkill(value.skillId)) return null;
  const template = FREELANCE_OPPORTUNITY_TEMPLATES.find((item) => item.id === value.templateId);
  if (!template || (value.status !== 'active' && value.status !== 'paused' &&
    value.status !== 'paid' && value.status !== 'cancelled')) return null;
  const grossReward = deserializeBN(value.grossReward, mulScalar(getTxtRestaurantReferencePrice(), template.rewardShare));
  const escrowAmount = deserializeBN(
    value.escrowAmount,
    mulScalar(grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate)
  );
  const status = value.status;
  return {
    id: value.id.slice(0, 120),
    opportunityId: value.opportunityId.slice(0, 120),
    templateId: template.id,
    clientId: template.clientId,
    clientName: typeof value.clientName === 'string' ? value.clientName.slice(0, 100) : template.clientName,
    title: typeof value.title === 'string' ? value.title.slice(0, 120) : template.title,
    category: typeof value.category === 'string' ? value.category.slice(0, 60) : template.category,
    skillId: value.skillId,
    sectorId: template.sectorId,
    description: typeof value.description === 'string' ? value.description.slice(0, 400) : template.description,
    difficulty: isDifficulty(value.difficulty) ? value.difficulty : template.difficulty,
    workUnitsRequired: Math.max(1, Math.min(5, safeInteger(value.workUnitsRequired, template.workUnitsRequired))),
    pricingVersion: safeInteger(value.pricingVersion, 1),
    platformFeeRate: clamp(Number(value.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate), 0, 0.25),
    progressionMultiplier: clamp(Number(value.progressionMultiplier ?? 1), 1, 1.5),
    fundingSource: value.fundingSource === 'market-reserve' ? 'market-reserve' : 'client',
    demandIndex: clamp(Number(value.demandIndex ?? 0.75), 0.55, 1.6),
    competitionIndex: clamp(Number(value.competitionIndex ?? 0), 0, 100),
    repeatClient: Boolean(value.repeatClient),
    acceptedAt: Math.max(0, Number(value.acceptedAt) || 0),
    acceptedDay: Math.max(1, safeInteger(value.acceptedDay, 1)),
    dueDay: Math.max(1, safeInteger(value.dueDay, 2)),
    workUnitsCompleted: Math.max(0, Math.min(5, safeInteger(value.workUnitsCompleted))),
    grossReward,
    escrowAmount,
    escrowStatus: value.escrowStatus === 'released' || value.escrowStatus === 'refunded'
      ? value.escrowStatus
      : status === 'paid' ? 'released' : status === 'cancelled' || status === 'paused' ? 'refunded' : 'funded',
    status,
    lastProgressDay: Math.max(1, safeInteger(value.lastProgressDay, safeInteger(value.acceptedDay, 1))),
    pausedAtDay: value.pausedAtDay === undefined ? undefined : Math.max(1, safeInteger(value.pausedAtDay)),
    completedDay: value.completedDay === undefined ? undefined : Math.max(1, safeInteger(value.completedDay)),
  };
}

function normalizePayout(value: unknown): FreelancePayoutEntry | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.contractId !== 'string' ||
    typeof value.templateId !== 'undefined' && typeof value.templateId !== 'string' ||
    !isSkill(value.skillId)) return null;
  const template = FREELANCE_OPPORTUNITY_TEMPLATES.find((entry) =>
    entry.id === value.templateId || entry.title === value.title || entry.clientName === value.clientName
  );
  return {
    id: value.id.slice(0, 120),
    contractId: value.contractId.slice(0, 120),
    clientId: typeof value.clientId === 'string' ? value.clientId : template?.clientId ?? 'northstar-insights',
    title: typeof value.title === 'string' ? value.title.slice(0, 120) : 'Freelance project',
    clientName: typeof value.clientName === 'string' ? value.clientName.slice(0, 100) : 'Client',
    skillId: value.skillId,
    dayNumber: Math.max(1, safeInteger(value.dayNumber, 1)),
    timestamp: Math.max(0, Number(value.timestamp) || 0),
    grossAmount: deserializeBN(value.grossAmount, ZERO),
    platformFee: deserializeBN(value.platformFee, ZERO),
    netAmount: deserializeBN(value.netAmount, ZERO),
    platformFeeRate: clamp(Number(value.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate), 0, 0.25),
    qualityScore: clamp(safeInteger(value.qualityScore), 0, 100),
    reputationDelta: clamp(safeInteger(value.reputationDelta), 0, 10),
    reviewRating: clamp(safeInteger(value.reviewRating, 4), 1, 5),
    reviewText: typeof value.reviewText === 'string' ? value.reviewText.slice(0, 240) : 'A completed project with a positive client review.',
    onTime: Boolean(value.onTime),
    ...(typeof value.financialTransactionId === 'string' ? { financialTransactionId: value.financialTransactionId } : {}),
  };
}

function normalizeClient(value: unknown, profileId: string): FreelanceClientState | null {
  if (!isRecord(value) || value.id !== profileId) return null;
  const profile = FREELANCE_CLIENT_PROFILES.find((entry) => entry.id === profileId);
  if (!profile) return null;
  return {
    id: profileId,
    availableBudget: deserializeBN(value.availableBudget, mulScalar(getTxtRestaurantReferencePrice(), profile.initialBudgetShare)),
    reservedEscrow: deserializeBN(value.reservedEscrow, ZERO),
    trustScore: clamp(safeInteger(value.trustScore, 50), 0, 100),
    repeatBusinessCount: safeInteger(value.repeatBusinessCount),
    completedProjects: safeInteger(value.completedProjects),
    totalSpent: deserializeBN(value.totalSpent, ZERO),
    lastReviewRating: clamp(safeInteger(value.lastReviewRating), 0, 5),
  };
}

function normalizeRival(value: unknown, profileId: string): FreelanceRivalState | null {
  if (!isRecord(value) || value.id !== profileId) return null;
  const profile = FREELANCE_RIVAL_PROFILES.find((entry) => entry.id === profileId);
  if (!profile) return null;
  return {
    id: profileId,
    reputation: clamp(safeInteger(value.reputation, profile.startingReputation), 0, 100),
    completedProjects: safeInteger(value.completedProjects, profile.startingProjects),
    averageQuality: clamp(safeInteger(value.averageQuality, 76), 0, 100),
    skillExperience: safeInteger(value.skillExperience, profile.startingProjects * 28),
    lifetimeNet: deserializeBN(value.lifetimeNet, mulScalar(getTxtRestaurantReferencePrice(), profile.startingProjects * 0.0018)),
    lastActiveDay: Math.max(1, safeInteger(value.lastActiveDay, 1)),
    lastProjectTitle: typeof value.lastProjectTitle === 'string' ? value.lastProjectTitle.slice(0, 120) : 'Established professional portfolio',
  };
}

function normalizePortfolio(value: unknown): FreelancePortfolioEntry | null {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.contractId !== 'string' ||
    typeof value.clientId !== 'string' || !isSkill(value.skillId) || !isSector(value.sectorId)) return null;
  return {
    id: value.id.slice(0, 120),
    contractId: value.contractId.slice(0, 120),
    clientId: value.clientId.slice(0, 100),
    clientName: typeof value.clientName === 'string' ? value.clientName.slice(0, 100) : 'Client',
    title: typeof value.title === 'string' ? value.title.slice(0, 120) : 'Freelance project',
    category: typeof value.category === 'string' ? value.category.slice(0, 60) : 'Project',
    description: typeof value.description === 'string' ? value.description.slice(0, 400) : '',
    skillId: value.skillId,
    sectorId: value.sectorId,
    completedDay: Math.max(1, safeInteger(value.completedDay, 1)),
    qualityScore: clamp(safeInteger(value.qualityScore), 0, 100),
    reviewRating: clamp(safeInteger(value.reviewRating, 4), 1, 5),
    reviewText: typeof value.reviewText === 'string' ? value.reviewText.slice(0, 240) : 'Completed and reviewed by the client.',
    onTime: Boolean(value.onTime),
    netAmount: deserializeBN(value.netAmount, ZERO),
  };
}

function calculateReservedEscrow(contracts: FreelanceContractState[], clientId?: string): BigNum {
  return contracts
    .filter((contract) => contract.status === 'active' && contract.escrowStatus === 'funded' &&
      (clientId === undefined ||
        ((contract.fundingSource ?? 'client') === 'client' && contract.clientId === clientId)))
    .reduce((total, contract) => add(total, contract.escrowAmount), ZERO);
}

export function normalizeFreelanceMarketState(value: unknown, fallbackDay = 1): FreelanceMarketState {
  const defaults = createInitialFreelanceMarketState(fallbackDay);
  if (!isRecord(value)) return defaults;

  const reputation = clamp(safeInteger(value.reputation), 0, 100);
  const totalProjectsCompleted = safeInteger(value.totalProjectsCompleted);
  const rawSkills = isRecord(value.skillExperience) ? value.skillExperience : {};
  const skillExperience = emptySkillExperience();
  for (const skill of Object.keys(skillExperience) as FreelanceSkillId[]) {
    skillExperience[skill] = safeInteger(rawSkills[skill]);
  }

  const opportunities = Array.isArray(value.opportunities)
    ? value.opportunities.map(normalizeOpportunity).filter((item): item is FreelanceOpportunityState => item !== null)
      .slice(0, FREELANCE_MARKET_POLICY.opportunitiesPerBoard)
    : defaults.opportunities;
  const contracts = Array.isArray(value.contracts)
    ? value.contracts.map(normalizeContract).filter((item): item is FreelanceContractState => item !== null)
      .slice(-FREELANCE_MARKET_POLICY.maximumContracts)
    : [];
  const ledger = Array.isArray(value.ledger)
    ? value.ledger.map(normalizePayout).filter((item): item is FreelancePayoutEntry => item !== null)
      .slice(-FREELANCE_MARKET_POLICY.maximumLedgerEntries)
    : [];
  const portfolio = Array.isArray(value.portfolio)
    ? value.portfolio.map(normalizePortfolio).filter((item): item is FreelancePortfolioEntry => item !== null)
      .slice(-FREELANCE_MARKET_POLICY.maximumPortfolioEntries)
    : [];
  const hasPersistedClients = Array.isArray(value.clients);
  const rawClients = Array.isArray(value.clients) ? value.clients : [];
  const clients = FREELANCE_CLIENT_PROFILES.map((profile) => {
    const raw = rawClients.find((entry) => isRecord(entry) && entry.id === profile.id);
    const normalized = normalizeClient(raw, profile.id) ?? defaults.clients.find((entry) => entry.id === profile.id)!;
    const reservedEscrow = calculateReservedEscrow(contracts, profile.id);
    return {
      ...normalized,
      availableBudget: hasPersistedClients
        ? normalized.availableBudget
        : subFloorZero(normalized.availableBudget, reservedEscrow),
      reservedEscrow,
    };
  });
  const rawRivals = Array.isArray(value.rivals) ? value.rivals : [];
  const rivals = FREELANCE_RIVAL_PROFILES.map((profile) => {
    const raw = rawRivals.find((entry) => isRecord(entry) && entry.id === profile.id);
    return normalizeRival(raw, profile.id) ?? defaults.rivals.find((entry) => entry.id === profile.id)!;
  });
  const defaultDemand = createInitialSectorDemand();
  const rawDemand = isRecord(value.sectorDemand) ? value.sectorDemand : {};
  const sectorDemand = Object.fromEntries(SECTORS.map((sector) => [
    sector.id,
    clamp(Number(rawDemand[sector.id] ?? defaultDemand[sector.id]), 0.55, 1.6),
  ])) as Record<SectorId, number>;
  const boardDay = Math.max(1, safeInteger(value.boardDay, defaults.boardDay));
  const marketLiquidityReserve = deserializeBN(
    value.marketLiquidityReserve,
    mulScalar(getTxtRestaurantReferencePrice(), FREELANCE_MARKET_POLICY.marketReserveInitialShare)
  );
  const marketReserveLastRefillDay = Math.max(1, safeInteger(value.marketReserveLastRefillDay, boardDay));
  const marketInventoryVersion = safeInteger(value.marketInventoryVersion, 1);
  let normalizedOpportunities = opportunities;
  const hasLegacyPricing = opportunities.some(
    (opportunity) => opportunity.pricingVersion !== FREELANCE_MARKET_POLICY.pricingVersion
  );

  // Rebuild old same-day quotes once so legacy saves receive the current price
  // and fee policy without rewriting active contracts or historical payouts.
  if (fallbackDay === boardDay &&
      (marketInventoryVersion < FREELANCE_MARKET_POLICY.inventoryVersion || hasLegacyPricing || opportunities.length === 0)) {
    const activeTemplateIds = new Set([
      ...contracts.filter((contract) => contract.status === 'active' || contract.status === 'paused')
        .map((contract) => contract.templateId),
      ...getRecentFreelanceTemplateCooldownIds(contracts, portfolio, boardDay),
    ]);
    normalizedOpportunities = buildOpportunityBoard(
      boardDay, clients, rivals, sectorDemand, marketLiquidityReserve, {
        excludeTemplateIds: activeTemplateIds,
        totalProjectsCompleted,
        reputation,
      }
    );
  }

  return {
    opportunities: normalizedOpportunities,
    contracts,
    ledger,
    clients,
    rivals,
    portfolio,
    sectorDemand,
    escrowBalance: calculateReservedEscrow(contracts),
    marketLiquidityReserve,
    marketReserveLastRefillDay,
    marketInventoryVersion: FREELANCE_MARKET_POLICY.inventoryVersion,
    reputation,
    totalProjectsCompleted,
    skillExperience,
    boardDay: Math.max(1, safeInteger(value.boardDay, defaults.boardDay)),
    nextContractSequence: Math.max(1, safeInteger(value.nextContractSequence, 1)),
    lifetimeGross: deserializeBN(value.lifetimeGross, ZERO),
    lifetimeFees: deserializeBN(value.lifetimeFees, ZERO),
    lifetimeNet: deserializeBN(value.lifetimeNet, ZERO),
  };
}

export function serializeFreelanceMarketState(
  value: FreelanceMarketState | undefined,
  fallbackDay = 1
): SerializedFreelanceMarketState {
  const market = normalizeFreelanceMarketState(value, fallbackDay);
  return {
    ...market,
    opportunities: market.opportunities.map((entry) => ({ ...entry, grossReward: serializeBN(entry.grossReward) })),
    contracts: market.contracts.map((entry) => ({
      ...entry,
      grossReward: serializeBN(entry.grossReward),
      escrowAmount: serializeBN(entry.escrowAmount),
    })),
    ledger: market.ledger.map((entry) => ({
      ...entry,
      grossAmount: serializeBN(entry.grossAmount),
      platformFee: serializeBN(entry.platformFee),
      netAmount: serializeBN(entry.netAmount),
    })),
    clients: market.clients.map((entry) => ({
      ...entry,
      availableBudget: serializeBN(entry.availableBudget),
      reservedEscrow: serializeBN(entry.reservedEscrow),
      totalSpent: serializeBN(entry.totalSpent),
    })),
    rivals: market.rivals.map((entry) => ({ ...entry, lifetimeNet: serializeBN(entry.lifetimeNet) })),
    portfolio: market.portfolio.map((entry) => ({ ...entry, netAmount: serializeBN(entry.netAmount) })),
    escrowBalance: serializeBN(market.escrowBalance),
    marketLiquidityReserve: serializeBN(market.marketLiquidityReserve),
    lifetimeGross: serializeBN(market.lifetimeGross),
    lifetimeFees: serializeBN(market.lifetimeFees),
    lifetimeNet: serializeBN(market.lifetimeNet),
  };
}

export function getFreelanceActiveContractLimit(reputation: number): number {
  if (reputation >= FREELANCE_MARKET_POLICY.reputationTierFour) return FREELANCE_MARKET_POLICY.reputationTierFourSlots;
  if (reputation >= FREELANCE_MARKET_POLICY.reputationTierThree) return FREELANCE_MARKET_POLICY.reputationTierThreeSlots;
  if (reputation >= FREELANCE_MARKET_POLICY.reputationTierTwo) return FREELANCE_MARKET_POLICY.reputationTierTwoSlots;
  return FREELANCE_MARKET_POLICY.baseActiveContractSlots;
}

export function getFreelanceSkillLevel(market: FreelanceMarketState, skillId: FreelanceSkillId): number {
  return Math.min(10, 1 + Math.floor((market.skillExperience[skillId] ?? 0) / 100));
}

export function getFreelanceQualityScore(market: FreelanceMarketState, skillId: FreelanceSkillId): number {
  const skillLevel = getFreelanceSkillLevel(market, skillId);
  const reputationFactor = Math.floor(market.reputation / 20) * 2;
  return Math.min(100, FREELANCE_MARKET_POLICY.minimumQualityScore + (skillLevel - 1) * 4 + reputationFactor);
}

export function getFreelanceOfferNetEstimate(opportunity: FreelanceOpportunityState): BigNum {
  const feeRate = opportunity.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate;
  return mulScalar(opportunity.grossReward, 1 - feeRate);
}

function deriveSectorDemand(state: GameState): Record<SectorId, number> {
  const economy = computeEconomy(state);
  return Object.fromEntries(SECTORS.map((sector) => {
    const metrics = economy.sectors[sector.id];
    const revenueSignal = metrics.revenuePerSec.m > 0
      ? clamp((log10(metrics.revenuePerSec) - 1) * 0.02, 0, 0.15)
      : 0;
    const profitSignal = metrics.netIncomePerSec.m > 0 ? 0.08 : metrics.netIncomePerSec.m < 0 ? -0.06 : 0;
    const levelSignal = clamp(metrics.industryLevel, 0, 10) * 0.035;
    const companySignal = Math.min(0.16, metrics.ownedCompanies * 0.025);
    const demand = clamp(0.72 + levelSignal + companySignal + revenueSignal + profitSignal, 0.55, 1.6);
    return [sector.id, demand];
  })) as Record<SectorId, number>;
}

function refillClientBudgets(
  clients: FreelanceClientState[],
  sectorDemand: Record<SectorId, number>,
  totalProjectsCompleted = 0,
  reputation = 0,
  daysElapsed = 1
): FreelanceClientState[] {
  const anchor = getTxtRestaurantReferencePrice();
  const progressionMultiplier = getFreelancePriceMultiplier(totalProjectsCompleted, reputation);
  const elapsed = Math.max(0, Math.min(30, safeInteger(daysElapsed)));
  return clients.map((client) => {
    const profile = FREELANCE_CLIENT_PROFILES.find((entry) => entry.id === client.id);
    if (!profile || elapsed === 0) return client;
    const demand = clamp(sectorDemand[profile.focusSector] ?? 0.75, 0.55, 1.6);
    const relationshipBoost = client.trustScore >= FREELANCE_MARKET_POLICY.minimumClientTrustForRepeat ? 1.08 : 1;
    const refill = mulScalar(anchor, profile.dailyBudgetShare * demand * relationshipBoost * progressionMultiplier * elapsed);
    const cap = mulScalar(anchor, profile.initialBudgetShare * FREELANCE_MARKET_POLICY.clientBudgetCapMultiplier * progressionMultiplier);
    const replenished = add(client.availableBudget, refill);
    const totalAvailableAndReserved = add(replenished, client.reservedEscrow);
    const availableBudgetCap = subFloorZero(cap, client.reservedEscrow);
    return {
      ...client,
      availableBudget: gte(totalAvailableAndReserved, cap) ? availableBudgetCap : replenished,
    };
  });
}

function refillMarketLiquidityReserve(
  reserve: BigNum,
  reservedMarketEscrow: BigNum,
  lastRefillDay: number,
  dayNumber: number,
  sectorDemand: Record<SectorId, number>,
  totalProjectsCompleted: number,
  reputation: number
): BigNum {
  const elapsed = Math.max(0, Math.min(30, dayNumber - lastRefillDay));
  if (elapsed <= 0) return reserve;
  const values = Object.values(sectorDemand);
  const averageDemand = clamp(values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length), 0.55, 1.6);
  const multiplier = getFreelancePriceMultiplier(totalProjectsCompleted, reputation);
  const anchor = getTxtRestaurantReferencePrice();
  const cap = mulScalar(anchor, FREELANCE_MARKET_POLICY.marketReserveCapShare * multiplier);
  const availableReserveCap = subFloorZero(cap, reservedMarketEscrow);
  const refill = mulScalar(anchor, FREELANCE_MARKET_POLICY.marketReserveDailyRefillShare * averageDemand * multiplier * elapsed);
  const replenished = add(reserve, refill);
  return gte(add(replenished, reservedMarketEscrow), cap) ? availableReserveCap : replenished;
}

function advanceFreelanceRivals(
  rivals: FreelanceRivalState[],
  dayNumber: number,
  sectorDemand: Record<SectorId, number>
): FreelanceRivalState[] {
  const anchor = getTxtRestaurantReferencePrice();
  return rivals.map((rival) => {
    const profile = FREELANCE_RIVAL_PROFILES.find((entry) => entry.id === rival.id);
    if (!profile || rival.lastActiveDay >= dayNumber) return rival;
    const averageDemand = profile.focusSectors.reduce(
      (sum, sectorId) => sum + (sectorDemand[sectorId] ?? 0.75),
      0
    ) / Math.max(1, profile.focusSectors.length);
    const deterministicPulse = (profile.seed + dayNumber * 13) % 5 === 0 ? 1 : 0;
    const dailyProjects = clamp(
      (averageDemand >= 1.18 ? 1 : 0) + deterministicPulse,
      0,
      2
    );
    const projectQuality = clamp(70 + Math.floor(rival.reputation / 8) + Math.floor(rival.skillExperience / 350), 70, 98);
    const nextReputation = Math.min(100, rival.reputation + dailyProjects * (projectQuality >= 90 ? 2 : 1));
    const lastProjectTitle = dailyProjects > 0
      ? profile.primarySkill === 'technology' ? 'Release quality review'
        : profile.primarySkill === 'creative' ? 'Campaign content package'
          : profile.primarySkill === 'finance' ? 'Financial model assessment'
            : profile.primarySkill === 'operations' ? 'Operational flow optimization'
              : profile.primarySkill === 'analytics' ? 'Market intelligence report'
                : profile.primarySkill === 'research' ? 'Sector research brief' : 'Specialist client project'
      : rival.lastProjectTitle;
    return {
      ...rival,
      reputation: nextReputation,
      completedProjects: rival.completedProjects + dailyProjects,
      averageQuality: dailyProjects > 0
        ? Math.round((rival.averageQuality * Math.max(1, rival.completedProjects) + projectQuality * dailyProjects) /
          (Math.max(1, rival.completedProjects) + dailyProjects))
        : rival.averageQuality,
      skillExperience: rival.skillExperience + dailyProjects * FREELANCE_MARKET_POLICY.skillXpPerWorkUnit,
      lifetimeNet: add(rival.lifetimeNet, mulScalar(anchor, dailyProjects * 0.0017)),
      lastActiveDay: dayNumber,
      lastProjectTitle,
    };
  });
}

export function getFreelanceMarketplaceAnalytics(state: GameState) {
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  const career = normalizeCareerState(
    state.career,
    state.createdAt,
    state.career === undefined ? 'LEGACY_EXEMPT' : 'OFFER_PENDING'
  );
  const activeContracts = market.contracts.filter((contract) => contract.status === 'active');
  const pausedContracts = market.contracts.filter((contract) => contract.status === 'paused');
  const clients = market.clients
    .map((client) => ({
      ...client,
      profile: FREELANCE_CLIENT_PROFILES.find((entry) => entry.id === client.id)!,
    }))
    .filter((client) => Boolean(client.profile));
  const rivals = market.rivals
    .map((rival) => ({
      ...rival,
      profile: FREELANCE_RIVAL_PROFILES.find((entry) => entry.id === rival.id)!,
    }))
    .filter((rival) => Boolean(rival.profile))
    .sort((a, b) => b.reputation - a.reputation || b.completedProjects - a.completedProjects);
  const activeEscrow = calculateReservedEscrow(market.contracts);
  const nextFeeTier = FREELANCE_MARKET_POLICY.platformFeeTiers.find(
    (tier) => tier.minimumCompletedProjects > market.totalProjectsCompleted
  );
  const priceMultiplier = getFreelancePriceMultiplier(market.totalProjectsCompleted, market.reputation);
  return {
    market: { ...market, escrowBalance: activeEscrow },
    career,
    dayNumber,
    activeContracts,
    pausedContracts,
    marketLiquidity: {
      reserveBalance: market.marketLiquidityReserve,
      liveOffers: market.opportunities.length,
      clientFundedOffers: market.opportunities.filter((offer) => (offer.fundingSource ?? 'client') === 'client').length,
      reserveFundedOffers: market.opportunities.filter((offer) => offer.fundingSource === 'market-reserve').length,
      reserveRefillDay: market.marketReserveLastRefillDay + 1,
      pageSize: FREELANCE_MARKET_POLICY.opportunitiesPerPage,
    },
    pricing: {
      priceMultiplier,
      priceBonusPercent: Math.round((priceMultiplier - 1) * 100),
      platformFeeRate: getFreelancePlatformFeeRate(market.totalProjectsCompleted),
      projectsUntilNextFeeTier: nextFeeTier
        ? nextFeeTier.minimumCompletedProjects - market.totalProjectsCompleted
        : 0,
      nextPlatformFeeRate: nextFeeTier?.rate ?? getFreelancePlatformFeeRate(market.totalProjectsCompleted),
    },
    clients,
    rivals,
    portfolio: [...market.portfolio].reverse(),
    availableSlots: getFreelanceActiveContractLimit(market.reputation),
    primaryShiftActive: career.status === 'ACTIVE' && career.currentShift !== null,
    boardRefreshAvailable: dayNumber > market.boardDay,
    skillLevels: Object.fromEntries(
      (Object.keys(market.skillExperience) as FreelanceSkillId[]).map((skill) => [
        skill,
        getFreelanceSkillLevel(market, skill),
      ])
    ) as Record<FreelanceSkillId, number>,
  };
}

function failure(state: GameState, message: string): FreelanceActionResult {
  return { state, ok: false, message };
}

function hasActivePrimaryShift(state: GameState): boolean {
  return state.career?.status === 'ACTIVE' && state.career.currentShift !== null;
}

export interface FreelanceProjectQuotePreview {
  opportunity: FreelanceOpportunityState | null;
  grossReward: BigNum;
  escrowAmount: BigNum;
  estimatedNet: BigNum;
  platformFeeRate: number;
  fundingSource: 'client' | 'market-reserve' | null;
  funded: boolean;
  reason: string | null;
}

/** Deterministic quote preview shared by the live board and full catalogue. */
export function getFreelanceProjectQuote(
  market: FreelanceMarketState,
  templateId: string
): FreelanceProjectQuotePreview | null {
  const template = FREELANCE_OPPORTUNITY_TEMPLATES.find((entry) => entry.id === templateId);
  if (!template) return null;
  const existingContract = market.contracts.find((entry) =>
    entry.templateId === templateId && (entry.status === 'active' || entry.status === 'paused')
  );
  const coolingDown = getRecentFreelanceTemplateCooldownIds(
    market.contracts,
    market.portfolio,
    market.boardDay
  ).has(templateId);
  const existingOffer = market.opportunities.find((entry) => entry.templateId === templateId);
  const client = market.clients.find((entry) => entry.id === template.clientId);
  if (!client) return null;

  let opportunity = existingOffer ?? null;
  let fundingSource: 'client' | 'market-reserve' | null = null;
  let funded = false;
  if (opportunity) {
    fundingSource = opportunity.fundingSource ?? 'client';
    const required = mulScalar(opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate);
    funded = !existingContract && (fundingSource === 'market-reserve'
      ? gte(market.marketLiquidityReserve, required)
      : gte(client.availableBudget, required));
  } else {
    const clientCandidate = createOpportunityCandidate(
      template, market.boardDay, market.clients, market.rivals, market.sectorDemand,
      market.totalProjectsCompleted, market.reputation, 'client', true
    );
    const clientFunded = Boolean(clientCandidate && gte(
      client.availableBudget,
      mulScalar(clientCandidate.opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate)
    ));
    const reserveCandidate = clientFunded ? null : createOpportunityCandidate(
      template, market.boardDay, market.clients, market.rivals, market.sectorDemand,
      market.totalProjectsCompleted, market.reputation, 'market-reserve'
    );
    const reserveFunded = Boolean(reserveCandidate && gte(
      market.marketLiquidityReserve,
      mulScalar(reserveCandidate.opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate)
    ));
    opportunity = clientFunded
      ? clientCandidate!.opportunity
      : reserveCandidate?.opportunity ?? clientCandidate?.opportunity ?? null;
    fundingSource = clientFunded ? 'client' : reserveFunded ? 'market-reserve' : null;
    funded = !existingContract && (clientFunded || reserveFunded);
  }

  const grossReward = opportunity?.grossReward ?? ZERO;
  const escrowAmount = opportunity
    ? mulScalar(opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate)
    : ZERO;
  const platformFeeRate = opportunity?.platformFeeRate ?? getFreelancePlatformFeeRate(market.totalProjectsCompleted);
  if (coolingDown) {
    return {
      opportunity: null,
      grossReward: ZERO,
      escrowAmount: ZERO,
      estimatedNet: ZERO,
      platformFeeRate,
      fundingSource: null,
      funded: false,
      reason: 'This project is on a short rotation cooldown after recent delivery.',
    };
  }
  return {
    opportunity,
    grossReward,
    escrowAmount,
    estimatedNet: opportunity ? getFreelanceOfferNetEstimate(opportunity) : ZERO,
    platformFeeRate,
    fundingSource: funded ? fundingSource : null,
    funded,
    reason: existingContract
      ? 'This project already has an active or paused contract.'
      : funded
        ? null
        : 'The client and sponsored micro-project reserve cannot currently fund this project.',
  };
}

/** Accepts a project from the full catalogue using the same escrow checks as the live board. */
export function acceptFreelanceCatalogueProject(state: GameState, templateId: string): FreelanceActionResult {
  if (hasActivePrimaryShift(state)) return failure(state, 'Finish your TWENTY 8 shift before starting freelance work.');
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  if (dayNumber > market.boardDay) return failure(state, 'A new opportunity board is available. Refresh the market first.');
  const preview = getFreelanceProjectQuote(market, templateId);
  if (!preview?.opportunity || !preview.funded) {
    return failure(state, preview?.reason ?? 'This catalogue project is unavailable.');
  }

  const clientId = preview.opportunity.clientId;
  const opportunities = market.opportunities.filter((entry) =>
    entry.clientId !== clientId &&
    !(preview.fundingSource === 'market-reserve' && entry.fundingSource === 'market-reserve')
  );
  const nextState: GameState = {
    ...state,
    freelanceMarket: {
      ...market,
      opportunities: [preview.opportunity, ...opportunities].slice(0, FREELANCE_MARKET_POLICY.opportunitiesPerBoard),
    },
  };
  return acceptFreelanceOpportunity(nextState, preview.opportunity.id);
}

export function acceptFreelanceOpportunity(state: GameState, opportunityId: string): FreelanceActionResult {
  if (hasActivePrimaryShift(state)) return failure(state, 'Finish your TWENTY 8 shift before starting freelance work.');
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  if (dayNumber > market.boardDay) return failure(state, 'A new opportunity board is available. Refresh the market first.');
  const opportunity = market.opportunities.find((item) => item.id === opportunityId);
  if (!opportunity) return failure(state, 'This opportunity is no longer available.');
  const activeCount = market.contracts.filter((item) => item.status === 'active').length;
  if (activeCount >= getFreelanceActiveContractLimit(market.reputation)) {
    return failure(state, 'Complete or pause an active contract before accepting another opportunity.');
  }
  const client = market.clients.find((item) => item.id === opportunity.clientId);
  if (!client) return failure(state, 'The client account is unavailable. Refresh the market and try again.');
  const escrowAmount = mulScalar(opportunity.grossReward, FREELANCE_MARKET_POLICY.escrowReserveRate);
  const fundingSource = opportunity.fundingSource ?? 'client';
  if (fundingSource === 'market-reserve' && !gte(market.marketLiquidityReserve, escrowAmount)) {
    return failure(state, 'The sponsored market reserve has already been allocated. Choose another funded project.');
  }
  if (fundingSource === 'client' && !gte(client.availableBudget, escrowAmount)) {
    return failure(state, 'The client no longer has enough available budget for this project.');
  }

  const sequence = market.nextContractSequence;
  const contract: FreelanceContractState = {
    ...opportunity,
    fundingSource,
    id: 'freelance-contract-' + String(sequence).padStart(5, '0'),
    opportunityId: opportunity.id,
    acceptedAt: currentTimestamp(state),
    acceptedDay: dayNumber,
    dueDay: dayNumber + 1,
    workUnitsCompleted: 0,
    lastProgressDay: dayNumber,
    escrowAmount,
    escrowStatus: 'funded',
    status: 'active',
  };
  const clients = fundingSource === 'client'
    ? market.clients.map((entry) => entry.id === client.id
        ? {
            ...entry,
            availableBudget: subFloorZero(entry.availableBudget, escrowAmount),
            reservedEscrow: add(entry.reservedEscrow, escrowAmount),
          }
        : entry)
    : market.clients;
  const marketLiquidityReserve = fundingSource === 'market-reserve'
    ? subFloorZero(market.marketLiquidityReserve, escrowAmount)
    : market.marketLiquidityReserve;
  const nextContracts = [...market.contracts, contract].slice(-FREELANCE_MARKET_POLICY.maximumContracts);
  const remainingOpportunities = market.opportunities.filter((item) => item.id !== opportunity.id);
  const excludedTemplateIds = new Set([
    ...nextContracts.filter((item) => item.status === 'active' || item.status === 'paused').map((item) => item.templateId),
    ...getRecentFreelanceTemplateCooldownIds(nextContracts, market.portfolio, dayNumber),
    ...remainingOpportunities.map((item) => item.templateId),
  ]);
  const reservedClientIds = new Set(
    remainingOpportunities.filter((item) => (item.fundingSource ?? 'client') === 'client').map((item) => item.clientId)
  );
  const hasReserveOffer = remainingOpportunities.some((item) => item.fundingSource === 'market-reserve');
  const replacementOffers = buildOpportunityBoard(
    dayNumber, clients, market.rivals, market.sectorDemand, marketLiquidityReserve, {
      excludeTemplateIds: excludedTemplateIds,
      reservedClientIds,
      limit: FREELANCE_MARKET_POLICY.opportunitiesPerBoard - remainingOpportunities.length,
      totalProjectsCompleted: market.totalProjectsCompleted,
      reputation: market.reputation,
      includeMarketReserveOpportunity: !hasReserveOffer,
    }
  );
  return {
    state: {
      ...state,
      freelanceMarket: {
        ...market,
        clients,
        marketLiquidityReserve,
        opportunities: [...remainingOpportunities, ...replacementOffers],
        contracts: nextContracts,
        escrowBalance: add(market.escrowBalance, escrowAmount),
        nextContractSequence: sequence + 1,
      },
    },
    ok: true,
    message: fundingSource === 'market-reserve'
      ? 'Sponsored micro-project accepted. Market reserve funds are secured in simulated escrow.'
      : 'Project accepted. Client funds are secured in simulated escrow.',
  };
}

export function advanceFreelanceContract(state: GameState, contractId: string): FreelanceActionResult {
  if (hasActivePrimaryShift(state)) return failure(state, 'Finish your TWENTY 8 shift before working on a freelance contract.');
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  const contract = market.contracts.find((item) => item.id === contractId && item.status === 'active');
  if (!contract) return failure(state, 'Active freelance contract not found.');
  if (contract.escrowStatus !== 'funded') return failure(state, 'This contract must be resumed before work can continue.');
  if (contract.workUnitsCompleted >= contract.workUnitsRequired) {
    return failure(state, 'All project stages are complete. Submit the project for client review.');
  }
  const contracts = market.contracts.map((item) => item.id === contractId
    ? {
        ...item,
        workUnitsCompleted: Math.min(item.workUnitsRequired, item.workUnitsCompleted + 1),
        lastProgressDay: dayNumber,
      }
    : item);
  return {
    state: { ...state, freelanceMarket: { ...market, contracts } },
    ok: true,
    message: 'Project progress updated.',
  };
}

function getClientReview(qualityScore: number, onTime: boolean): { rating: number; text: string } {
  const rating = clamp(Math.round(qualityScore / 25) + (onTime ? 1 : 0), 1, 5);
  const text = rating >= 5
    ? 'Exceptional delivery. The work exceeded our expectations and we would gladly work together again.'
    : rating === 4
      ? 'A reliable delivery with clear value. We are happy with the result and would consider another project.'
      : rating === 3
        ? 'The project was completed. Some details could be improved, but the core requirements were met.'
        : 'The delivery needs further refinement before we can recommend it.';
  return { rating, text };
}

export function submitFreelanceContract(state: GameState, contractId: string): FreelanceActionResult {
  if (hasActivePrimaryShift(state)) return failure(state, 'Finish your TWENTY 8 shift before submitting freelance work.');
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  const contract = market.contracts.find((item) => item.id === contractId && item.status === 'active');
  if (!contract) return failure(state, 'Active freelance contract not found.');
  if (contract.escrowStatus !== 'funded') return failure(state, 'This contract must be resumed before settlement.');
  if (contract.workUnitsCompleted < contract.workUnitsRequired) {
    return failure(state, 'Complete every project stage before submitting this contract.');
  }

  const qualityScore = getFreelanceQualityScore(market, contract.skillId);
  const onTime = dayNumber <= contract.dueDay;
  const review = getClientReview(qualityScore, onTime);
  const qualityMultiplier = 0.9 + (qualityScore / 100) * 0.1;
  const deadlineMultiplier = onTime ? 1 + FREELANCE_MARKET_POLICY.onTimeBonusRate : 1;
  const grossAmount = mulScalar(contract.grossReward, qualityMultiplier * deadlineMultiplier);
  const escrowAmount = contract.escrowAmount;
  if (!gte(escrowAmount, grossAmount)) return failure(state, 'Escrow coverage check failed. The funding account must be replenished.');
  const platformFeeRate = clamp(
    contract.platformFeeRate ?? getFreelancePlatformFeeRate(market.totalProjectsCompleted),
    0,
    0.25
  );
  const platformFee = mulScalar(grossAmount, platformFeeRate);
  const netAmount = subFloorZero(grossAmount, platformFee);
  const refundAmount = subFloorZero(escrowAmount, grossAmount);
  const fundingSource = contract.fundingSource ?? 'client';
  const reputationDelta = review.rating >= 5 ? 3 : review.rating >= 4 ? 2 : 1;
  const trustDelta = review.rating >= 5 ? 4 : review.rating >= 4 ? 2 : review.rating >= 3 ? 1 : -2;
  const skillExperience = {
    ...market.skillExperience,
    [contract.skillId]: (market.skillExperience[contract.skillId] ?? 0) +
      contract.workUnitsRequired * FREELANCE_MARKET_POLICY.skillXpPerWorkUnit,
  };
  const payout: FreelancePayoutEntry = {
    id: 'freelance-payout-' + contract.id,
    contractId: contract.id,
    clientId: contract.clientId,
    title: contract.title,
    clientName: contract.clientName,
    skillId: contract.skillId,
    dayNumber,
    timestamp: currentTimestamp(state),
    grossAmount,
    platformFee,
    netAmount,
    platformFeeRate,
    qualityScore,
    reputationDelta,
    reviewRating: review.rating,
    reviewText: review.text,
    onTime,
  };
  const portfolioEntry: FreelancePortfolioEntry = {
    id: 'portfolio-' + contract.id,
    contractId: contract.id,
    clientId: contract.clientId,
    clientName: contract.clientName,
    title: contract.title,
    category: contract.category,
    description: contract.description,
    skillId: contract.skillId,
    sectorId: contract.sectorId,
    completedDay: dayNumber,
    qualityScore,
    reviewRating: review.rating,
    reviewText: review.text,
    onTime,
    netAmount,
  };
  const career = normalizeCareerState(
    state.career,
    state.createdAt,
    state.career === undefined ? 'LEGACY_EXEMPT' : 'OFFER_PENDING'
  );
  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) return failure(state, 'Primary receiving bank account is unavailable; freelance funds remain unsettled.');
  const payoutSettlement = postPersonalCredit(state.personalFinance, {
    personalAccountCode: receivingAccountCode,
    idempotencyKey: 'freelance-payout:' + contract.id,
    sourceType: 'freelance-payout',
    sourceReference: payout.id,
    amount: netAmount,
    postedAt: payout.timestamp,
    description: 'Freelance contract payout — ' + contract.title,
  });
  if (!payoutSettlement.ok || !payoutSettlement.transaction) {
    return failure(state, payoutSettlement.message || 'Freelance payout could not be posted.');
  }
  const settledPayout: FreelancePayoutEntry = {
    ...payout,
    financialTransactionId: payoutSettlement.transaction.transactionId,
  };
  const nextCareer = {
    ...career,
    personalSavings: getPersonalFundsBalance(payoutSettlement.state),
  };
  const contracts = market.contracts.map((item) =>
    item.id === contractId
      ? { ...item, status: 'paid' as const, escrowStatus: 'released' as const, completedDay: dayNumber }
      : item
  ).slice(-FREELANCE_MARKET_POLICY.maximumContracts);
  const clients = market.clients.map((client) => {
    if (client.id !== contract.clientId) return client;
    const clientRefund = fundingSource === 'client' ? refundAmount : ZERO;
    return {
      ...client,
      availableBudget: add(client.availableBudget, clientRefund),
      reservedEscrow: fundingSource === 'client'
        ? subFloorZero(client.reservedEscrow, escrowAmount)
        : client.reservedEscrow,
      trustScore: clamp(client.trustScore + trustDelta, 0, FREELANCE_MARKET_POLICY.maximumClientTrust),
      repeatBusinessCount: client.repeatBusinessCount + 1,
      completedProjects: client.completedProjects + 1,
      totalSpent: fundingSource === 'client' ? add(client.totalSpent, grossAmount) : client.totalSpent,
      lastReviewRating: review.rating,
    };
  });
  const nextMarketReserve = fundingSource === 'market-reserve'
    ? add(market.marketLiquidityReserve, refundAmount)
    : market.marketLiquidityReserve;
  const nextReputation = clamp(market.reputation + reputationDelta, 0, 100);
  const nextTotalProjectsCompleted = market.totalProjectsCompleted + 1;
  const activeTemplateIds = new Set([
    ...contracts.filter((item) => item.status === 'active' || item.status === 'paused').map((item) => item.templateId),
    ...getRecentFreelanceTemplateCooldownIds(
      contracts,
      [...market.portfolio, portfolioEntry],
      dayNumber
    ),
  ]);
  const nextOpportunities = buildOpportunityBoard(
    dayNumber, clients, market.rivals, market.sectorDemand, nextMarketReserve, {
      excludeTemplateIds: activeTemplateIds,
      totalProjectsCompleted: nextTotalProjectsCompleted,
      reputation: nextReputation,
    }
  );
  const nextMarket: FreelanceMarketState = {
    ...market,
    opportunities: nextOpportunities,
    contracts,
    clients,
    marketLiquidityReserve: nextMarketReserve,
    ledger: [...market.ledger, settledPayout].slice(-FREELANCE_MARKET_POLICY.maximumLedgerEntries),
    portfolio: [...market.portfolio, portfolioEntry].slice(-FREELANCE_MARKET_POLICY.maximumPortfolioEntries),
    escrowBalance: subFloorZero(market.escrowBalance, escrowAmount),
    reputation: nextReputation,
    totalProjectsCompleted: nextTotalProjectsCompleted,
    skillExperience,
    lifetimeGross: add(market.lifetimeGross, grossAmount),
    lifetimeFees: add(market.lifetimeFees, platformFee),
    lifetimeNet: add(market.lifetimeNet, netAmount),
  };
  return {
    state: { ...state, personalFinance: payoutSettlement.state, career: nextCareer, freelanceMarket: nextMarket },
    ok: true,
    message: 'Client approved the project. Escrow released and net payout added to Personal Savings.',
  };
}

function refundContractEscrow(
  contract: FreelanceContractState,
  clients: FreelanceClientState[],
  marketLiquidityReserve: BigNum
): { clients: FreelanceClientState[]; marketLiquidityReserve: BigNum } {
  if ((contract.fundingSource ?? 'client') === 'market-reserve') {
    return { clients, marketLiquidityReserve: add(marketLiquidityReserve, contract.escrowAmount) };
  }
  return {
    clients: clients.map((client) => client.id === contract.clientId
      ? {
          ...client,
          availableBudget: add(client.availableBudget, contract.escrowAmount),
          reservedEscrow: subFloorZero(client.reservedEscrow, contract.escrowAmount),
        }
      : client),
    marketLiquidityReserve,
  };
}

function refillVacantOpportunityInventory(
  dayNumber: number,
  market: FreelanceMarketState,
  clients: FreelanceClientState[],
  marketLiquidityReserve: BigNum,
  contracts: FreelanceContractState[],
  existingOffers: FreelanceOpportunityState[]
): FreelanceOpportunityState[] {
  const excludedTemplateIds = new Set([
    ...contracts
      .filter((contract) => contract.status === 'active' || contract.status === 'paused')
      .map((contract) => contract.templateId),
    ...getRecentFreelanceTemplateCooldownIds(contracts, market.portfolio, dayNumber),
    ...existingOffers.map((offer) => offer.templateId),
  ]);
  const reservedClientIds = new Set(
    existingOffers
      .filter((offer) => (offer.fundingSource ?? 'client') === 'client')
      .map((offer) => offer.clientId)
  );
  const hasReserveOffer = existingOffers.some((offer) => offer.fundingSource === 'market-reserve');
  const additions = buildOpportunityBoard(
    dayNumber,
    clients,
    market.rivals,
    market.sectorDemand,
    marketLiquidityReserve,
    {
      excludeTemplateIds: excludedTemplateIds,
      reservedClientIds,
      limit: FREELANCE_MARKET_POLICY.opportunitiesPerBoard - existingOffers.length,
      totalProjectsCompleted: market.totalProjectsCompleted,
      reputation: market.reputation,
      includeMarketReserveOpportunity: !hasReserveOffer,
    }
  );
  return [...existingOffers, ...additions].slice(0, FREELANCE_MARKET_POLICY.opportunitiesPerBoard);
}

export function pauseFreelanceContract(state: GameState, contractId: string): FreelanceActionResult {
  const market = normalizeFreelanceMarketState(state.freelanceMarket, currentDay(state));
  const contract = market.contracts.find((item) => item.id === contractId && item.status === 'active');
  if (!contract || contract.escrowStatus !== 'funded') return failure(state, 'Active funded contract not found.');
  const released = refundContractEscrow(contract, market.clients, market.marketLiquidityReserve);
  const dayNumber = currentDay(state);
  const contracts = market.contracts.map((item) => item.id === contractId
    ? { ...item, status: 'paused' as const, escrowStatus: 'refunded' as const, pausedAtDay: dayNumber }
    : item);
  const opportunities = refillVacantOpportunityInventory(
    dayNumber, market, released.clients, released.marketLiquidityReserve, contracts, market.opportunities
  );
  return {
    state: {
      ...state,
      freelanceMarket: {
        ...market,
        contracts,
        opportunities,
        clients: released.clients,
        marketLiquidityReserve: released.marketLiquidityReserve,
        escrowBalance: subFloorZero(market.escrowBalance, contract.escrowAmount),
      },
    },
    ok: true,
    message: 'Project paused. Progress is preserved and escrow has returned to its funding account.',
  };
}

export function resumeFreelanceContract(state: GameState, contractId: string): FreelanceActionResult {
  if (hasActivePrimaryShift(state)) return failure(state, 'Finish your TWENTY 8 shift before resuming freelance work.');
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  const contract = market.contracts.find((item) => item.id === contractId && item.status === 'paused');
  if (!contract || contract.escrowStatus !== 'refunded') return failure(state, 'Paused contract not found.');
  const activeCount = market.contracts.filter((item) => item.status === 'active').length;
  if (activeCount >= getFreelanceActiveContractLimit(market.reputation)) {
    return failure(state, 'All active project slots are occupied. Finish or pause another project first.');
  }
  const escrowAmount = contract.escrowAmount;
  const client = market.clients.find((item) => item.id === contract.clientId);
  if (!client) return failure(state, 'The original client account is unavailable.');
  const preferredSource = contract.fundingSource ?? 'client';
  let fundingSource: 'client' | 'market-reserve' | null = null;
  if (preferredSource === 'client' && gte(client.availableBudget, escrowAmount)) fundingSource = 'client';
  else if (preferredSource === 'market-reserve' && gte(market.marketLiquidityReserve, escrowAmount)) fundingSource = 'market-reserve';
  else if (gte(client.availableBudget, escrowAmount)) fundingSource = 'client';
  else if (contract.difficulty === 'quick' && gte(market.marketLiquidityReserve, escrowAmount)) fundingSource = 'market-reserve';
  if (!fundingSource) return failure(state, 'The original project cannot currently be re-funded. Wait for client or market reserve replenishment.');

  const clients = fundingSource === 'client'
    ? market.clients.map((item) => item.id === client.id
        ? {
            ...item,
            availableBudget: subFloorZero(item.availableBudget, escrowAmount),
            reservedEscrow: add(item.reservedEscrow, escrowAmount),
          }
        : item)
    : market.clients;
  const marketLiquidityReserve = fundingSource === 'market-reserve'
    ? subFloorZero(market.marketLiquidityReserve, escrowAmount)
    : market.marketLiquidityReserve;
  const contracts = market.contracts.map((item) => item.id === contractId
    ? {
        ...item,
        status: 'active' as const,
        escrowStatus: 'funded' as const,
        fundingSource,
        lastProgressDay: dayNumber,
        pausedAtDay: undefined,
      }
    : item);
  return {
    state: {
      ...state,
      freelanceMarket: {
        ...market,
        contracts,
        clients,
        marketLiquidityReserve,
        escrowBalance: add(market.escrowBalance, escrowAmount),
      },
    },
    ok: true,
    message: 'Project resumed. Funding is secured again and saved progress is intact.',
  };
}

export function cancelFreelanceContract(state: GameState, contractId: string): FreelanceActionResult {
  const market = normalizeFreelanceMarketState(state.freelanceMarket, currentDay(state));
  const contract = market.contracts.find((item) =>
    item.id === contractId && (item.status === 'active' || item.status === 'paused')
  );
  if (!contract) return failure(state, 'Active or paused contract not found.');
  if (contract.status === 'active' && contract.escrowStatus === 'funded') {
    const released = refundContractEscrow(contract, market.clients, market.marketLiquidityReserve);
    const contracts = market.contracts.map((item) => item.id === contractId
      ? { ...item, status: 'cancelled' as const, escrowStatus: 'refunded' as const }
      : item);
    const opportunities = refillVacantOpportunityInventory(
      currentDay(state), market, released.clients, released.marketLiquidityReserve, contracts, market.opportunities
    );
    return {
      state: {
        ...state,
        freelanceMarket: {
          ...market,
          contracts,
          opportunities,
          clients: released.clients,
          marketLiquidityReserve: released.marketLiquidityReserve,
          escrowBalance: subFloorZero(market.escrowBalance, contract.escrowAmount),
        },
      },
      ok: true,
      message: 'Project cancelled. The full escrow has returned to its funding account.',
    };
  }
  const contracts = market.contracts.map((item) => item.id === contractId
    ? { ...item, status: 'cancelled' as const, escrowStatus: 'refunded' as const }
    : item);
  const opportunities = refillVacantOpportunityInventory(
    currentDay(state), market, market.clients, market.marketLiquidityReserve, contracts, market.opportunities
  );
  return {
    state: { ...state, freelanceMarket: { ...market, contracts, opportunities } },
    ok: true,
    message: 'Paused project cancelled. Saved progress is archived and no escrow remains locked.',
  };
}

export function refreshFreelanceOpportunityBoard(state: GameState): FreelanceActionResult {
  const dayNumber = currentDay(state);
  const market = normalizeFreelanceMarketState(state.freelanceMarket, dayNumber);
  if (dayNumber <= market.boardDay) {
    return failure(state, 'The next opportunity board unlocks on the next simulation day.');
  }

  let clients = market.clients;
  let marketLiquidityReserve = market.marketLiquidityReserve;
  const contracts = market.contracts.map((contract) => {
    if (contract.status !== 'active' || contract.escrowStatus !== 'funded') return contract;
    const lastProgress = Math.max(1, contract.lastProgressDay ?? contract.acceptedDay);
    if (dayNumber - lastProgress < FREELANCE_MARKET_POLICY.inactiveAutoPauseDays) return contract;
    const released = refundContractEscrow(contract, clients, marketLiquidityReserve);
    clients = released.clients;
    marketLiquidityReserve = released.marketLiquidityReserve;
    return {
      ...contract,
      status: 'paused' as const,
      escrowStatus: 'refunded' as const,
      pausedAtDay: dayNumber,
    };
  });

  const sectorDemand = deriveSectorDemand(state);
  const daysElapsed = Math.max(1, dayNumber - market.boardDay);
  clients = refillClientBudgets(
    clients, sectorDemand, market.totalProjectsCompleted, market.reputation, daysElapsed
  );
  const reservedMarketEscrow = contracts
    .filter((contract) =>
      contract.status === 'active' &&
      contract.escrowStatus === 'funded' &&
      contract.fundingSource === 'market-reserve'
    )
    .reduce((total, contract) => add(total, contract.escrowAmount), ZERO);
  marketLiquidityReserve = refillMarketLiquidityReserve(
    marketLiquidityReserve,
    reservedMarketEscrow,
    market.marketReserveLastRefillDay,
    dayNumber,
    sectorDemand,
    market.totalProjectsCompleted,
    market.reputation
  );
  const rivals = advanceFreelanceRivals(market.rivals, dayNumber, sectorDemand);
  const activeTemplateIds = new Set([
    ...contracts.filter((item) => item.status === 'active' || item.status === 'paused').map((item) => item.templateId),
    ...getRecentFreelanceTemplateCooldownIds(contracts, market.portfolio, dayNumber),
  ]);
  const opportunities = buildOpportunityBoard(
    dayNumber, clients, rivals, sectorDemand, marketLiquidityReserve, {
      excludeTemplateIds: activeTemplateIds,
      totalProjectsCompleted: market.totalProjectsCompleted,
      reputation: market.reputation,
    }
  );
  return {
    state: {
      ...state,
      freelanceMarket: {
        ...market,
        contracts,
        clients,
        escrowBalance: calculateReservedEscrow(contracts),
        marketLiquidityReserve,
        marketReserveLastRefillDay: dayNumber,
        marketInventoryVersion: FREELANCE_MARKET_POLICY.inventoryVersion,
        rivals,
        sectorDemand,
        opportunities,
        boardDay: dayNumber,
      },
    },
    ok: true,
    message: 'Market refreshed. Client budgets and the capped liquidity reserve have replenished; idle contracts were paused without losing progress.',
  };
}
