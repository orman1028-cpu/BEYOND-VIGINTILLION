import {
  CANONICAL_TALENT_TIERS,
  CANONICAL_TIER_MAP,
  TALENT_BANNERS,
  TALENT_CATALOG,
  TALENT_GACHA_SINGLE_FEE_USD,
  TALENT_GACHA_TEN_FEE_USD,
  TALENT_HARD_PITY_DRAW,
  TALENT_SOFT_PITY_START_DRAW,
  getEffectiveCapabilities,
  getOverallCapabilityScore,
  getOverallReputationScore,
  getTalentById,
} from './talentCatalog';
import type {
  BenefitsTier,
  CanonicalTalentTierId,
  CapabilityKey,
  TalentAcquisitionState,
  TalentBannerDefinition,
  TalentBannerId,
  TalentBannerPityState,
  TalentDrawRecord,
  TalentEmploymentContract,
  TalentFilterCriteria,
  TalentMasterProfile,
  TalentRecruitmentOffer,
  WorkConditionsTier,
} from './talentTypes';

export const TALENT_RNG_VERSION = 'TALENT-GACHA-V1';
export const TALENT_OFFLINE_CACHE_KEY = 'beyond_vigintillion_talent_v1';

const DEFAULT_PITY: TalentBannerPityState = {
  pullsSinceLuminary: 0,
  totalPulls: 0,
  luminaryPulls: 0,
};

function ensureWholeUsd(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialTalentAcquisitionState(now = Date.now()): TalentAcquisitionState {
  return {
    version: 1,
    discoveredTalentIds: [],
    shortlistedTalentIds: [],
    pityByBanner: {
      standard: { ...DEFAULT_PITY },
      professional: { ...DEFAULT_PITY },
      executive: { ...DEFAULT_PITY },
    },
    drawHistory: [],
    offers: [],
    contracts: [],
    transactions: [],
    developmentHistory: [],
    capabilityBonuses: {},
    outbox: [],
    lastUpdatedAt: now,
  };
}

export function normalizeTalentAcquisitionState(
  raw: unknown,
  now = Date.now()
): TalentAcquisitionState {
  const base = createInitialTalentAcquisitionState(now);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<TalentAcquisitionState>;
  const normalizePity = (val: unknown): TalentBannerPityState => {
    if (!val || typeof val !== 'object') return { ...DEFAULT_PITY };
    const p = val as Partial<TalentBannerPityState>;
    return {
      pullsSinceLuminary: Math.max(0, Math.floor(Number(p.pullsSinceLuminary) || 0)),
      totalPulls: Math.max(0, Math.floor(Number(p.totalPulls) || 0)),
      luminaryPulls: Math.max(0, Math.floor(Number(p.luminaryPulls) || 0)),
    };
  };
  return {
    version: 1,
    discoveredTalentIds: Array.isArray(r.discoveredTalentIds)
      ? Array.from(new Set(r.discoveredTalentIds.filter((id) => typeof id === 'string' && getTalentById(id))))
      : [],
    shortlistedTalentIds: Array.isArray(r.shortlistedTalentIds)
      ? Array.from(new Set(r.shortlistedTalentIds.filter((id) => typeof id === 'string' && getTalentById(id))))
      : [],
    pityByBanner: {
      standard: normalizePity(r.pityByBanner?.standard),
      professional: normalizePity(r.pityByBanner?.professional),
      executive: normalizePity(r.pityByBanner?.executive),
    },
    drawHistory: Array.isArray(r.drawHistory) ? r.drawHistory.slice(-150) : [],
    offers: Array.isArray(r.offers) ? r.offers.slice(-250) : [],
    contracts: Array.isArray(r.contracts) ? r.contracts : [],
    transactions: Array.isArray(r.transactions) ? r.transactions.slice(-400) : [],
    developmentHistory: Array.isArray(r.developmentHistory) ? r.developmentHistory.slice(-300) : [],
    capabilityBonuses:
      r.capabilityBonuses && typeof r.capabilityBonuses === 'object' ? r.capabilityBonuses : {},
    outbox: Array.isArray(r.outbox) ? r.outbox.slice(-120) : [],
    lastUpdatedAt: Number.isFinite(Number(r.lastUpdatedAt)) ? Number(r.lastUpdatedAt) : now,
  };
}

export function saveTalentOfflineCache(state: TalentAcquisitionState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TALENT_OFFLINE_CACHE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors cleanly in offline mode
  }
}

export function loadTalentOfflineCache(now = Date.now()): TalentAcquisitionState | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(TALENT_OFFLINE_CACHE_KEY);
      if (!raw) return null;
      return normalizeTalentAcquisitionState(JSON.parse(raw), now);
    }
  } catch {
    return null;
  }
  return null;
}

export function getActiveContractByTalentId(
  state: TalentAcquisitionState,
  talentId: string
): TalentEmploymentContract | undefined {
  return state.contracts.find((c) => c.talentId === talentId && c.status === 'active');
}

export function getActiveContractByNpcId(
  state: TalentAcquisitionState,
  npcId: string
): TalentEmploymentContract | undefined {
  return state.contracts.find((c) => c.npcId === npcId && c.status === 'active');
}

export function getBannerDefinition(bannerId: TalentBannerId): TalentBannerDefinition {
  return TALENT_BANNERS.find((b) => b.id === bannerId) ?? TALENT_BANNERS[0];
}

export function getEligibleBannerTalents(
  state: TalentAcquisitionState,
  bannerId: TalentBannerId,
  excludeIds: ReadonlySet<string> = new Set()
): TalentMasterProfile[] {
  const banner = getBannerDefinition(bannerId);
  const tierSet = new Set<CanonicalTalentTierId>(banner.eligibleTiers);
  const hiredIds = new Set(
    state.contracts.filter((c) => c.status === 'active').map((c) => c.talentId)
  );
  return TALENT_CATALOG.filter((t) => {
    if (!tierSet.has(t.tierId)) return false;
    if (hiredIds.has(t.talentId)) return false;
    if (excludeIds.has(t.talentId)) return false;
    if (banner.preferredTracks && banner.preferredTracks.length > 0 && t.tierRank <= 5) {
      // On Executive Search, Tier V candidates emphasize preferred executive tracks.
      return banner.preferredTracks.includes(t.specialization);
    }
    return true;
  });
}

export interface BannerTierOdds {
  readonly tierId: CanonicalTalentTierId;
  readonly numeral: string;
  readonly name: string;
  readonly basePct: number;
  readonly effectivePct: number;
  readonly remainingCount: number;
  readonly color: string;
}

/**
 * Returns transparent effective drop rates for a banner at a given pullsSinceLuminary count.
 * Soft pity begins at draw 76 (+1 percentage point per miss after draw 75 toward Luminary).
 * Hard pity at draw 100 guarantees Luminary (or highest remaining tier if exhausted).
 */
export function computeBannerOdds(
  state: TalentAcquisitionState,
  bannerId: TalentBannerId,
  pullsSinceLuminaryOverride?: number,
  excludeIds: ReadonlySet<string> = new Set()
): {
  readonly odds: readonly BannerTierOdds[];
  readonly drawNumber: number;
  readonly softPityActive: boolean;
  readonly hardPityActive: boolean;
  readonly totalRemaining: number;
  readonly luminaryRemaining: number;
} {
  const banner = getBannerDefinition(bannerId);
  const pityCount =
    typeof pullsSinceLuminaryOverride === 'number'
      ? Math.max(0, Math.floor(pullsSinceLuminaryOverride))
      : state.pityByBanner[bannerId].pullsSinceLuminary;
  const drawNumber = pityCount + 1;
  const softPityActive = drawNumber >= TALENT_SOFT_PITY_START_DRAW;
  const hardPityActive = drawNumber >= TALENT_HARD_PITY_DRAW;

  const eligible = getEligibleBannerTalents(state, bannerId, excludeIds);
  const counts: Record<CanonicalTalentTierId, number> = {
    emerging: 0,
    skilled: 0,
    professional: 0,
    senior: 0,
    expert: 0,
    distinguished: 0,
    elite: 0,
    luminary: 0,
  };
  for (const t of eligible) counts[t.tierId] += 1;

  const availableTiers = CANONICAL_TALENT_TIERS.filter(
    (t) => banner.eligibleTiers.includes(t.id) && counts[t.id] > 0
  );
  const totalBaseWeight = availableTiers.reduce((s, t) => s + t.baseProbabilityPct, 0);
  const luminaryDef = CANONICAL_TIER_MAP.get('luminary')!;
  const luminaryAvailable = counts.luminary > 0;
  const baseLumPct =
    totalBaseWeight > 0 && luminaryAvailable
      ? (luminaryDef.baseProbabilityPct / totalBaseWeight) * 100
      : 0;

  let targetLumPct = baseLumPct;
  if (luminaryAvailable) {
    if (hardPityActive) {
      targetLumPct = 100;
    } else if (softPityActive) {
      const stepsPast75 = drawNumber - 75; // draw 76 => +1pp, draw 77 => +2pp, ...
      targetLumPct = Math.min(100, baseLumPct + stepsPast75);
    }
  }

  const nonLumTiers = availableTiers.filter((t) => t.id !== 'luminary');
  const nonLumBaseTotal = nonLumTiers.reduce((s, t) => s + t.baseProbabilityPct, 0);
  const remainingPctShare = luminaryAvailable ? Math.max(0, 100 - targetLumPct) : 100;

  const odds: BannerTierOdds[] = CANONICAL_TALENT_TIERS.filter((t) =>
    banner.eligibleTiers.includes(t.id)
  ).map((t) => {
    const remainingCount = counts[t.id];
    let effectivePct = 0;
    if (remainingCount > 0) {
      if (t.id === 'luminary') {
        effectivePct = targetLumPct;
      } else if (nonLumBaseTotal > 0) {
        effectivePct = (t.baseProbabilityPct / nonLumBaseTotal) * remainingPctShare;
      }
    }
    return {
      tierId: t.id,
      numeral: t.numeral,
      name: t.name,
      basePct: t.baseProbabilityPct,
      effectivePct: Math.round(effectivePct * 100) / 100,
      remainingCount,
      color: t.color,
    };
  });

  // If Luminary is exhausted at hard pity, allocate 100% to highest remaining tier transparently.
  if (hardPityActive && !luminaryAvailable && availableTiers.length > 0) {
    const highest = availableTiers[availableTiers.length - 1];
    for (let i = 0; i < odds.length; i += 1) {
      if (odds[i].tierId === highest.id) {
        odds[i] = { ...odds[i], effectivePct: 100 };
      } else {
        odds[i] = { ...odds[i], effectivePct: 0 };
      }
    }
  }

  return {
    odds,
    drawNumber,
    softPityActive,
    hardPityActive,
    totalRemaining: eligible.length,
    luminaryRemaining: counts.luminary,
  };
}

export interface GachaDrawInput {
  readonly bannerId: TalentBannerId;
  readonly count: 1 | 10;
  readonly idempotencyKey: string;
  readonly availableCashUsd: number;
  readonly now: number;
  readonly journalEntryId?: string | null;
}

export interface GachaDrawResult {
  readonly ok: boolean;
  readonly state: TalentAcquisitionState;
  readonly record: TalentDrawRecord | null;
  readonly chargeUsd: number;
  readonly duplicateIdempotent: boolean;
  readonly message: string;
}

/**
 * Deterministic, auditable, idempotent Talent Acquisition Gacha draw.
 * Search fee ($5,000 single / $45,000 10×) is strictly separate from Recruitment Fee.
 * Guarantees zero duplicate NPCs within every 10-pull batch.
 */
export function executeTalentGachaDraw(
  state: TalentAcquisitionState,
  input: GachaDrawInput
): GachaDrawResult {
  const existing = state.drawHistory.find((d) => d.idempotencyKey === input.idempotencyKey);
  if (existing) {
    return {
      ok: true,
      state,
      record: existing,
      chargeUsd: 0,
      duplicateIdempotent: true,
      message: 'Draw already executed under this request ID (no extra charge).',
    };
  }

  const feeUsd = input.count === 10 ? TALENT_GACHA_TEN_FEE_USD : TALENT_GACHA_SINGLE_FEE_USD;
  const wholeCash = Math.floor(Math.max(0, input.availableCashUsd));
  if (wholeCash < feeUsd) {
    return {
      ok: false,
      state,
      record: null,
      chargeUsd: 0,
      duplicateIdempotent: false,
      message: `Insufficient corporate cash. Requires $${feeUsd.toLocaleString('en-US')} for ${input.count === 10 ? '10× Search' : 'Single Search'}.`,
    };
  }

  const eligibleInitial = getEligibleBannerTalents(state, input.bannerId);
  if (eligibleInitial.length === 0) {
    return {
      ok: false,
      state,
      record: null,
      chargeUsd: 0,
      duplicateIdempotent: false,
      message: 'No unhired eligible talents remain on this banner.',
    };
  }

  const actualCount = Math.min(input.count, eligibleInitial.length);
  const bannerPity = state.pityByBanner[input.bannerId];
  const pityBefore = bannerPity.pullsSinceLuminary;
  let runningPity = pityBefore;
  let luminaryPulls = bannerPity.luminaryPulls;

  const seedInt = hashString(
    `${TALENT_RNG_VERSION}|${input.bannerId}|${bannerPity.totalPulls}|${input.count}|${input.idempotencyKey}`
  );
  const rng = createMulberry32(seedInt);
  const drawnIds = new Set<string>();
  const results: Array<TalentDrawRecord['results'][number]> = [];
  let fallbackApplied = false;
  let fallbackNote: string | null = null;

  for (let pullIdx = 0; pullIdx < actualCount; pullIdx += 1) {
    const oddsSnapshot = computeBannerOdds(state, input.bannerId, runningPity, drawnIds);
    const eligiblePool = getEligibleBannerTalents(state, input.bannerId, drawnIds);
    if (eligiblePool.length === 0) break;

    let selectedTierId: CanonicalTalentTierId | null = null;
    if (oddsSnapshot.hardPityActive && oddsSnapshot.luminaryRemaining === 0) {
      fallbackApplied = true;
      const highestAvailable = oddsSnapshot.odds
        .filter((o) => o.remainingCount > 0)
        .sort((a, b) => CANONICAL_TIER_MAP.get(b.tierId)!.rank - CANONICAL_TIER_MAP.get(a.tierId)!.rank)[0];
      selectedTierId = highestAvailable.tierId;
      fallbackNote = `All Luminary talents are currently employed; hard pity awarded highest available tier (${highestAvailable.name}).`;
    } else if (oddsSnapshot.hardPityActive && oddsSnapshot.luminaryRemaining > 0) {
      selectedTierId = 'luminary';
    } else {
      const rollPct = rng() * 100;
      let acc = 0;
      for (const entry of oddsSnapshot.odds) {
        if (entry.remainingCount <= 0 || entry.effectivePct <= 0) continue;
        acc += entry.effectivePct;
        if (rollPct <= acc) {
          selectedTierId = entry.tierId;
          break;
        }
      }
      if (!selectedTierId) {
        const lastAvailable = oddsSnapshot.odds.filter((o) => o.remainingCount > 0);
        selectedTierId = lastAvailable[lastAvailable.length - 1].tierId;
      }
    }

    const tierCandidates = eligiblePool.filter((t) => t.tierId === selectedTierId);
    const pickedPool = tierCandidates.length > 0 ? tierCandidates : eligiblePool;
    const chosen = pickedPool[Math.floor(rng() * pickedPool.length)];
    drawnIds.add(chosen.talentId);

    const lumEntry = oddsSnapshot.odds.find((o) => o.tierId === 'luminary');
    results.push({
      talentId: chosen.talentId,
      npcId: chosen.npcId,
      tierId: chosen.tierId,
      wasSoftPity: oddsSnapshot.softPityActive && chosen.tierId === 'luminary',
      wasHardPity: oddsSnapshot.hardPityActive,
      softPityProbabilityPct: lumEntry ? lumEntry.effectivePct : 0,
    });

    if (chosen.tierId === 'luminary') {
      runningPity = 0;
      luminaryPulls += 1;
    } else {
      runningPity += 1;
    }
  }

  const drawId = `TDR-${String(state.drawHistory.length + 1).padStart(5, '0')}-${seedInt.toString(16).slice(0, 6).toUpperCase()}`;
  const record: TalentDrawRecord = {
    drawId,
    idempotencyKey: input.idempotencyKey,
    bannerId: input.bannerId,
    count: input.count,
    searchFeeUsd: feeUsd,
    timestamp: input.now,
    rngVersion: TALENT_RNG_VERSION,
    seedHex: seedInt.toString(16).padStart(8, '0'),
    pityBefore,
    pityAfter: runningPity,
    fallbackApplied,
    fallbackNote,
    results,
    journalEntryId: input.journalEntryId ?? null,
  };

  const nextDiscovered = Array.from(
    new Set([...state.discoveredTalentIds, ...results.map((r) => r.talentId)])
  );

  const nextState: TalentAcquisitionState = {
    ...state,
    discoveredTalentIds: nextDiscovered,
    pityByBanner: {
      ...state.pityByBanner,
      [input.bannerId]: {
        pullsSinceLuminary: runningPity,
        totalPulls: bannerPity.totalPulls + results.length,
        luminaryPulls,
      },
    },
    drawHistory: [...state.drawHistory, record],
    transactions: [
      ...state.transactions,
      {
        id: `TTX-S-${drawId}`,
        kind: 'search_fee',
        amountUsd: feeUsd,
        talentId: null,
        businessId: null,
        summary: `${getBannerDefinition(input.bannerId).name} (${input.count}× search)`,
        timestamp: input.now,
        journalEntryId: input.journalEntryId ?? null,
        idempotencyKey: input.idempotencyKey,
      },
    ],
    outbox: [
      ...state.outbox,
      {
        id: `OUT-${drawId}`,
        kind: 'draw',
        idempotencyKey: input.idempotencyKey,
        createdAt: input.now,
        synced: false,
      },
    ],
    lastUpdatedAt: input.now,
  };

  return {
    ok: true,
    state: nextState,
    record,
    chargeUsd: feeUsd,
    duplicateIdempotent: false,
    message: `Discovered ${results.length} unique candidate${results.length === 1 ? '' : 's'} for $${feeUsd.toLocaleString('en-US')}.`,
  };
}

export function getBenefitsAnnualCostUsd(annualSalaryUsd: number, benefitsTier: BenefitsTier): number {
  const rate = benefitsTier === 'executive' ? 0.22 : benefitsTier === 'competitive' ? 0.14 : 0.08;
  return ensureWholeUsd(annualSalaryUsd * rate);
}

export interface OfferEvaluationInput {
  readonly talent: TalentMasterProfile;
  readonly offeredAnnualSalaryUsd: number;
  readonly contractMonths: 12 | 24 | 36 | 48;
  readonly benefitsTier: BenefitsTier;
  readonly workConditions: WorkConditionsTier;
  readonly performanceBonusPct: number;
  readonly companyReputationScore: number;
  readonly relationshipStage: string;
}

/**
 * Deterministic acceptance probability engine (5%–98%).
 * Takes salary ratio, benefits, work conditions, term length, company reputation,
 * and existing NPC social relationship stage into account.
 */
export function computeOfferAcceptanceProbability(input: OfferEvaluationInput): number {
  const expected = Math.max(1000, input.talent.expectedAnnualSalaryUsd);
  const salaryRatio = ensureWholeUsd(input.offeredAnnualSalaryUsd) / expected;
  let score = 46;
  // Salary leverage
  if (salaryRatio >= 1.25) score += 28;
  else if (salaryRatio >= 1.1) score += 18;
  else if (salaryRatio >= 1.0) score += 8;
  else if (salaryRatio >= 0.9) score -= 12;
  else if (salaryRatio >= 0.8) score -= 28;
  else score -= 42;

  // Benefits & bonus
  score += input.benefitsTier === 'executive' ? 12 : input.benefitsTier === 'competitive' ? 6 : 0;
  score += Math.min(10, Math.max(0, Math.round(input.performanceBonusPct * 0.4)));

  // Work conditions
  score += input.workConditions === 'flexible' ? 7 : input.workConditions === 'hybrid' ? 4 : -2;

  // Contract term balance (high tier prefers longer stability)
  if (input.talent.tierRank >= 6) {
    score += input.contractMonths >= 24 ? 5 : -4;
  } else if (input.contractMonths === 48) {
    score -= 2;
  }

  // Employer reputation vs tier expectation
  const repGap = input.companyReputationScore - (30 + input.talent.tierRank * 6);
  score += Math.max(-14, Math.min(14, Math.round(repGap * 0.45)));

  // Social relationship stage bonus
  const stageBonus: Record<string, number> = {
    CLOSE_FRIEND: 14,
    TRUSTED_ALLY: 12,
    FRIEND: 9,
    ACQUAINTANCE: 4,
    CONTACT: 2,
    STRANGER: 0,
  };
  score += stageBonus[input.relationshipStage] ?? 0;

  return Math.max(5, Math.min(98, Math.round(score)));
}

export interface SubmitOfferInput extends OfferEvaluationInput {
  readonly businessId: string;
  readonly roleId: string;
  readonly roleLabel: string;
  readonly idempotencyKey: string;
  readonly now: number;
}

export function submitRecruitmentOffer(
  state: TalentAcquisitionState,
  input: SubmitOfferInput
): { ok: boolean; state: TalentAcquisitionState; offer: TalentRecruitmentOffer | null; message: string } {
  if (getActiveContractByNpcId(state, input.talent.npcId)) {
    return {
      ok: false,
      state,
      offer: null,
      message: `${input.talent.fullName} already holds an active employment contract in your organization.`,
    };
  }

  const wholeSalary = ensureWholeUsd(input.offeredAnnualSalaryUsd);
  const benefitsCostAnnualUsd = getBenefitsAnnualCostUsd(wholeSalary, input.benefitsTier);
  const acceptanceProbabilityPct = computeOfferAcceptanceProbability({
    ...input,
    offeredAnnualSalaryUsd: wholeSalary,
  });

  const roll = (hashString(`${input.talent.talentId}|${wholeSalary}|${input.idempotencyKey}`) % 100) + 1;
  const accepted = roll <= acceptanceProbabilityPct;

  const offerId = `TOF-${String(state.offers.length + 1).padStart(5, '0')}`;
  const offer: TalentRecruitmentOffer = {
    offerId,
    talentId: input.talent.talentId,
    npcId: input.talent.npcId,
    businessId: input.businessId,
    roleId: input.roleId,
    roleLabel: input.roleLabel,
    offeredAnnualSalaryUsd: wholeSalary,
    contractMonths: input.contractMonths,
    benefitsTier: input.benefitsTier,
    benefitsCostAnnualUsd,
    workConditions: input.workConditions,
    performanceBonusPct: Math.max(0, Math.min(40, Math.round(input.performanceBonusPct))),
    companyReputationScore: Math.round(input.companyReputationScore),
    relationshipStage: input.relationshipStage,
    acceptanceProbabilityPct,
    status: accepted ? 'accepted' : 'declined',
    decisionReason: accepted
      ? `Accepted package ($${wholeSalary.toLocaleString('en-US')}/yr, ${input.benefitsTier} benefits, ${acceptanceProbabilityPct}% fit). Ready for signing fee settlement.`
      : `Declined offer (${acceptanceProbabilityPct}% acceptance fit). Improve compensation, benefits, or relationship before re-offering.`,
    recruitmentFeeUsd: input.talent.recruitmentFeeUsd,
    createdAt: input.now,
    resolvedAt: input.now,
  };

  return {
    ok: true,
    state: {
      ...state,
      discoveredTalentIds: Array.from(new Set([...state.discoveredTalentIds, input.talent.talentId])),
      offers: [...state.offers, offer],
      outbox: [
        ...state.outbox,
        { id: `OUT-${offerId}`, kind: 'offer', idempotencyKey: input.idempotencyKey, createdAt: input.now, synced: false },
      ],
      lastUpdatedAt: input.now,
    },
    offer,
    message: accepted
      ? `${input.talent.fullName} accepted your offer. Confirm contract to pay $${input.talent.recruitmentFeeUsd.toLocaleString('en-US')} recruitment fee.`
      : `${input.talent.fullName} declined your offer (${acceptanceProbabilityPct}% odds). Candidate remains available.`,
  };
}

export function confirmTalentHire(
  state: TalentAcquisitionState,
  offerId: string,
  availableCashUsd: number,
  now: number,
  journalEntryId: string | null = null,
  linkedEmployeeId: string | null = null
): {
  ok: boolean;
  state: TalentAcquisitionState;
  contract: TalentEmploymentContract | null;
  chargeUsd: number;
  message: string;
} {
  const offer = state.offers.find((o) => o.offerId === offerId);
  if (!offer) {
    return { ok: false, state, contract: null, chargeUsd: 0, message: 'Offer not found.' };
  }
  if (offer.status !== 'accepted') {
    return { ok: false, state, contract: null, chargeUsd: 0, message: 'Only accepted offers can be signed.' };
  }
  if (getActiveContractByNpcId(state, offer.npcId)) {
    return { ok: false, state, contract: null, chargeUsd: 0, message: 'Candidate is already actively employed.' };
  }

  const feeUsd = ensureWholeUsd(offer.recruitmentFeeUsd);
  if (Math.floor(Math.max(0, availableCashUsd)) < feeUsd) {
    return {
      ok: false,
      state,
      contract: null,
      chargeUsd: 0,
      message: `Insufficient corporate cash. Signing requires $${feeUsd.toLocaleString('en-US')} one-time recruitment fee.`,
    };
  }

  const contractId = `TCT-${String(state.contracts.length + 1).padStart(5, '0')}`;
  const contract: TalentEmploymentContract = {
    contractId,
    offerId: offer.offerId,
    talentId: offer.talentId,
    npcId: offer.npcId,
    businessId: offer.businessId,
    roleId: offer.roleId,
    roleLabel: offer.roleLabel,
    hiredAt: now,
    contractMonths: offer.contractMonths,
    annualSalaryUsd: offer.offeredAnnualSalaryUsd,
    benefitsTier: offer.benefitsTier,
    benefitsCostAnnualUsd: offer.benefitsCostAnnualUsd,
    performanceBonusPct: offer.performanceBonusPct,
    recruitmentFeePaidUsd: feeUsd,
    workConditions: offer.workConditions,
    status: 'active',
    terminatedAt: null,
    terminationCostUsd: 0,
    terminationReason: null,
    trainingInvestedUsd: 0,
    trainingSessions: 0,
    journalEntryId,
    linkedEmployeeId,
  };

  return {
    ok: true,
    contract,
    chargeUsd: feeUsd,
    message: `Signed ${offer.talentId} into ${offer.roleLabel}. Recruitment fee $${feeUsd.toLocaleString('en-US')} recorded separately from payroll.`,
    state: {
      ...state,
      offers: state.offers.map((o) => (o.offerId === offerId ? { ...o, status: 'hired' as const } : o)),
      contracts: [...state.contracts, contract],
      transactions: [
        ...state.transactions,
        {
          id: `TTX-R-${contractId}`,
          kind: 'recruitment_fee',
          amountUsd: feeUsd,
          talentId: offer.talentId,
          businessId: offer.businessId,
          summary: `One-time recruitment fee for ${offer.talentId} (${offer.roleLabel})`,
          timestamp: now,
          journalEntryId,
          idempotencyKey: `hire-${offerId}`,
        },
      ],
      outbox: [
        ...state.outbox,
        { id: `OUT-${contractId}`, kind: 'hire', idempotencyKey: `hire-${offerId}`, createdAt: now, synced: false },
      ],
      lastUpdatedAt: now,
    },
  };
}

export function getTrainingCostUsd(talent: TalentMasterProfile): number {
  return ensureWholeUsd(1_500 * talent.tierRank);
}

export function trainTalentCapability(
  state: TalentAcquisitionState,
  talentId: string,
  capabilityKey: CapabilityKey,
  availableCashUsd: number,
  now: number,
  journalEntryId: string | null = null
): { ok: boolean; state: TalentAcquisitionState; chargeUsd: number; message: string } {
  const talent = getTalentById(talentId);
  if (!talent) return { ok: false, state, chargeUsd: 0, message: 'Talent not found.' };
  const activeContract = getActiveContractByTalentId(state, talentId);
  if (!activeContract) {
    return { ok: false, state, chargeUsd: 0, message: 'Only actively contracted talent can enter corporate training.' };
  }
  const costUsd = getTrainingCostUsd(talent);
  if (Math.floor(Math.max(0, availableCashUsd)) < costUsd) {
    return { ok: false, state, chargeUsd: 0, message: `Insufficient corporate cash. Training costs $${costUsd.toLocaleString('en-US')}.` };
  }

  const currentBonuses = state.capabilityBonuses[talentId] ?? {};
  const effective = getEffectiveCapabilities(talent, currentBonuses);
  if (effective[capabilityKey] >= 99) {
    return { ok: false, state, chargeUsd: 0, message: 'Capability is already at mastery ceiling (99).' };
  }
  const delta = Math.min(3, 99 - effective[capabilityKey]);
  const nextBonus = (currentBonuses[capabilityKey] ?? 0) + delta;

  const devId = `TDV-${String(state.developmentHistory.length + 1).padStart(5, '0')}`;
  return {
    ok: true,
    chargeUsd: costUsd,
    message: `Training improved ${talent.fullName}'s ${capabilityKey} by +${delta}.`,
    state: {
      ...state,
      capabilityBonuses: {
        ...state.capabilityBonuses,
        [talentId]: { ...currentBonuses, [capabilityKey]: nextBonus },
      },
      contracts: state.contracts.map((c) =>
        c.contractId === activeContract.contractId
          ? { ...c, trainingInvestedUsd: c.trainingInvestedUsd + costUsd, trainingSessions: c.trainingSessions + 1 }
          : c
      ),
      developmentHistory: [
        ...state.developmentHistory,
        { id: devId, talentId, capabilityKey, delta, costUsd, timestamp: now },
      ],
      transactions: [
        ...state.transactions,
        {
          id: `TTX-T-${devId}`,
          kind: 'training_cost',
          amountUsd: costUsd,
          talentId,
          businessId: activeContract.businessId,
          summary: `Capability training (${capabilityKey}) for ${talent.fullName}`,
          timestamp: now,
          journalEntryId,
          idempotencyKey: `train-${devId}`,
        },
      ],
      lastUpdatedAt: now,
    },
  };
}

export function getTerminationCostUsd(contract: TalentEmploymentContract): number {
  // 1 month of base salary severance in whole USD
  return ensureWholeUsd(contract.annualSalaryUsd / 12);
}

export function terminateTalentContract(
  state: TalentAcquisitionState,
  contractId: string,
  reason: string,
  availableCashUsd: number,
  now: number,
  journalEntryId: string | null = null
): { ok: boolean; state: TalentAcquisitionState; chargeUsd: number; message: string } {
  const contract = state.contracts.find((c) => c.contractId === contractId && c.status === 'active');
  if (!contract) return { ok: false, state, chargeUsd: 0, message: 'Active contract not found.' };
  const severanceUsd = getTerminationCostUsd(contract);
  if (Math.floor(Math.max(0, availableCashUsd)) < severanceUsd) {
    return {
      ok: false,
      state,
      chargeUsd: 0,
      message: `Insufficient corporate cash for severance settlement ($${severanceUsd.toLocaleString('en-US')}).`,
    };
  }
  return {
    ok: true,
    chargeUsd: severanceUsd,
    message: `Contract ended cleanly. Severance $${severanceUsd.toLocaleString('en-US')} recorded; personal NPC relationship remains intact.`,
    state: {
      ...state,
      contracts: state.contracts.map((c) =>
        c.contractId === contractId
          ? {
              ...c,
              status: 'terminated' as const,
              terminatedAt: now,
              terminationCostUsd: severanceUsd,
              terminationReason: reason.trim() || 'Mutual separation',
            }
          : c
      ),
      transactions: [
        ...state.transactions,
        {
          id: `TTX-X-${contractId}`,
          kind: 'termination_cost',
          amountUsd: severanceUsd,
          talentId: contract.talentId,
          businessId: contract.businessId,
          summary: `Severance settlement for ${contract.talentId}`,
          timestamp: now,
          journalEntryId,
          idempotencyKey: `term-${contractId}`,
        },
      ],
      lastUpdatedAt: now,
    },
  };
}

export function toggleTalentShortlist(
  state: TalentAcquisitionState,
  talentId: string,
  now = Date.now()
): TalentAcquisitionState {
  const exists = state.shortlistedTalentIds.includes(talentId);
  return {
    ...state,
    shortlistedTalentIds: exists
      ? state.shortlistedTalentIds.filter((id) => id !== talentId)
      : [...state.shortlistedTalentIds, talentId],
    lastUpdatedAt: now,
  };
}

export function filterTalentCatalog(
  state: TalentAcquisitionState,
  criteria: TalentFilterCriteria
): TalentMasterProfile[] {
  const query = (criteria.search ?? '').trim().toLowerCase();
  const hiredIds = new Set(state.contracts.filter((c) => c.status === 'active').map((c) => c.talentId));
  const discoveredIds = new Set(state.discoveredTalentIds);
  const shortlistedIds = new Set(state.shortlistedTalentIds);

  const filtered = TALENT_CATALOG.filter((t) => {
    if (criteria.tierId && criteria.tierId !== 'all' && t.tierId !== criteria.tierId) return false;
    if (criteria.industry && criteria.industry !== 'all' && t.industry !== criteria.industry) return false;
    if (criteria.specialization && criteria.specialization !== 'all' && t.specialization !== criteria.specialization) return false;
    if (criteria.traitId && criteria.traitId !== 'all') {
      if (!t.personalityTraitIds.includes(criteria.traitId) && !t.professionalTraitIds.includes(criteria.traitId)) {
        return false;
      }
    }
    if (typeof criteria.minReputation === 'number' && criteria.minReputation > 0) {
      if (getOverallReputationScore(t.reputation) < criteria.minReputation) return false;
    }
    if (typeof criteria.maxPriceUsd === 'number' && criteria.maxPriceUsd > 0) {
      if (t.recruitmentFeeUsd > criteria.maxPriceUsd) return false;
    }
    if (criteria.availability === 'available' && hiredIds.has(t.talentId)) return false;
    if (criteria.availability === 'discovered' && !discoveredIds.has(t.talentId)) return false;
    if (criteria.availability === 'hired' && !hiredIds.has(t.talentId)) return false;
    if (criteria.availability === 'shortlisted' && !shortlistedIds.has(t.talentId)) return false;

    if (query) {
      const hay = `${t.talentId} ${t.npcId} ${t.fullName} ${t.occupation} ${t.industry} ${t.professionalSpecialty} ${t.specialistSkills.join(' ')} ${t.region}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const capKey = criteria.capabilityKey && criteria.capabilityKey !== 'all' ? criteria.capabilityKey : null;
  const sortBy = criteria.sortBy ?? 'tier_desc';

  return [...filtered].sort((a, b) => {
    if (sortBy === 'tier_asc') return a.tierRank - b.tierRank || a.talentId.localeCompare(b.talentId);
    if (sortBy === 'price_asc') return a.recruitmentFeeUsd - b.recruitmentFeeUsd || a.talentId.localeCompare(b.talentId);
    if (sortBy === 'price_desc') return b.recruitmentFeeUsd - a.recruitmentFeeUsd || a.talentId.localeCompare(b.talentId);
    if (sortBy === 'reputation_desc') return getOverallReputationScore(b.reputation) - getOverallReputationScore(a.reputation);
    if (sortBy === 'capability_desc') {
      const ca = getEffectiveCapabilities(a, state.capabilityBonuses[a.talentId]);
      const cb = getEffectiveCapabilities(b, state.capabilityBonuses[b.talentId]);
      if (capKey) return cb[capKey] - ca[capKey];
      return getOverallCapabilityScore(cb) - getOverallCapabilityScore(ca);
    }
    if (sortBy === 'name_asc') return a.fullName.localeCompare(b.fullName);
    return b.tierRank - a.tierRank || getOverallCapabilityScore(b.capabilities) - getOverallCapabilityScore(a.capabilities);
  });
}

export function getTalentIndustries(): string[] {
  return Array.from(new Set(TALENT_CATALOG.map((t) => t.industry))).sort();
}
