import type { NpcCategoryId, NpcPortraitAssetRef } from '../npc/socialTypes';

export type CanonicalTalentTierId =
  | 'emerging'
  | 'skilled'
  | 'professional'
  | 'senior'
  | 'expert'
  | 'distinguished'
  | 'elite'
  | 'luminary';

export interface CanonicalTalentTierDef {
  readonly id: CanonicalTalentTierId;
  readonly rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly numeral: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI' | 'VII' | 'VIII';
  readonly name: string;
  readonly targetCount: number;
  readonly baseProbabilityPct: number;
  readonly recruitmentFeeUsd: number;
  readonly salaryBaseAnnualUsd: number;
  readonly color: string;
  readonly summary: string;
}

export type CapabilityKey =
  | 'technicalExpertise'
  | 'professionalKnowledge'
  | 'intelligence'
  | 'strategicThinking'
  | 'leadership'
  | 'management'
  | 'innovation'
  | 'execution'
  | 'negotiation'
  | 'communication'
  | 'reliability'
  | 'adaptability'
  | 'analyticalAbility'
  | 'financialIntelligence'
  | 'networking'
  | 'riskManagement';

export type CapabilityProfile = Record<CapabilityKey, number>;

export type SpecializationTrack =
  | 'finance'
  | 'technical'
  | 'executive'
  | 'sales'
  | 'operations'
  | 'strategy'
  | 'legal'
  | 'creative';

export type TraitCategory = 'personality' | 'professional';
export type TraitRarity = 'common' | 'uncommon' | 'rare' | 'signature';

export interface TraitModifiers {
  readonly productivityPct: number;
  readonly executionPct: number;
  readonly moraleDelta: number;
  readonly retentionPct: number;
  readonly negotiationPct: number;
  readonly riskVariancePct: number;
  readonly innovationPct: number;
}

export interface TraitDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: TraitCategory;
  readonly rarity: TraitRarity;
  readonly description: string;
  readonly positiveEffects: readonly string[];
  readonly tradeoffs: readonly string[];
  readonly compatibleCapabilities: readonly CapabilityKey[];
  readonly incompatibleWith: readonly string[];
  readonly developmentPotential: string;
  readonly modifiers: TraitModifiers;
}

export interface ReputationProfile {
  readonly industryReputation: number;
  readonly professionalRecognition: number;
  readonly trustworthiness: number;
  readonly publicReputation: number;
  readonly businessNetworkInfluence: number;
  readonly leadershipReputation: number;
  readonly employerReputation: number;
  readonly historicalTrackRecord: number;
}

export interface DevelopmentPotentialProfile {
  readonly ceilingScore: number;
  readonly growthVelocity: 'Steady' | 'Strong' | 'Accelerated' | 'Exceptional';
  readonly focusAreas: readonly CapabilityKey[];
  readonly mentorshipValue: number;
}

export interface TalentMasterProfile {
  readonly talentId: string;
  readonly npcId: string;
  readonly fullName: string;
  readonly occupation: string;
  readonly currentOrganization: string;
  readonly industry: string;
  readonly npcCategory: NpcCategoryId;
  readonly region: string;
  readonly biography: string;
  readonly portrait: NpcPortraitAssetRef;
  readonly tierId: CanonicalTalentTierId;
  readonly tierRank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  readonly recruitmentFeeUsd: number;
  readonly expectedAnnualSalaryUsd: number;
  readonly recommendedRoleLabel: string;
  readonly experienceYears: number;
  readonly specialization: SpecializationTrack;
  readonly professionalSpecialty: string;
  readonly coreCapabilities: readonly CapabilityKey[];
  readonly specialistSkills: readonly string[];
  readonly capabilities: CapabilityProfile;
  readonly personalityTraitIds: readonly string[];
  readonly professionalTraitIds: readonly string[];
  readonly careerAmbition: string;
  readonly developmentPotential: DevelopmentPotentialProfile;
  readonly reputation: ReputationProfile;
  readonly previousEmployers: readonly string[];
}

export type TalentBannerId = 'standard' | 'professional' | 'executive';

export interface TalentBannerDefinition {
  readonly id: TalentBannerId;
  readonly name: string;
  readonly description: string;
  readonly eligibleTiers: readonly CanonicalTalentTierId[];
  readonly minExecutiveScore?: number;
  readonly preferredTracks?: readonly SpecializationTrack[];
}

export interface TalentBannerPityState {
  readonly pullsSinceLuminary: number;
  readonly totalPulls: number;
  readonly luminaryPulls: number;
}

export interface TalentDrawRecord {
  readonly drawId: string;
  readonly idempotencyKey: string;
  readonly bannerId: TalentBannerId;
  readonly count: 1 | 10;
  readonly searchFeeUsd: number;
  readonly timestamp: number;
  readonly rngVersion: string;
  readonly seedHex: string;
  readonly pityBefore: number;
  readonly pityAfter: number;
  readonly fallbackApplied: boolean;
  readonly fallbackNote: string | null;
  readonly results: ReadonlyArray<{
    readonly talentId: string;
    readonly npcId: string;
    readonly tierId: CanonicalTalentTierId;
    readonly wasSoftPity: boolean;
    readonly wasHardPity: boolean;
    readonly softPityProbabilityPct: number;
  }>;
  readonly journalEntryId: string | null;
}

export type TalentOfferStatus = 'accepted' | 'declined' | 'withdrawn' | 'hired';
export type BenefitsTier = 'standard' | 'competitive' | 'executive';
export type WorkConditionsTier = 'onsite' | 'hybrid' | 'flexible';

export interface TalentRecruitmentOffer {
  readonly offerId: string;
  readonly talentId: string;
  readonly npcId: string;
  readonly businessId: string;
  readonly roleId: string;
  readonly roleLabel: string;
  readonly offeredAnnualSalaryUsd: number;
  readonly contractMonths: 12 | 24 | 36 | 48;
  readonly benefitsTier: BenefitsTier;
  readonly benefitsCostAnnualUsd: number;
  readonly workConditions: WorkConditionsTier;
  readonly performanceBonusPct: number;
  readonly companyReputationScore: number;
  readonly relationshipStage: string;
  readonly acceptanceProbabilityPct: number;
  readonly status: TalentOfferStatus;
  readonly decisionReason: string;
  readonly recruitmentFeeUsd: number;
  readonly createdAt: number;
  readonly resolvedAt: number | null;
}

export interface TalentEmploymentContract {
  readonly contractId: string;
  readonly offerId: string;
  readonly talentId: string;
  readonly npcId: string;
  readonly businessId: string;
  readonly roleId: string;
  readonly roleLabel: string;
  readonly hiredAt: number;
  readonly contractMonths: number;
  readonly annualSalaryUsd: number;
  readonly benefitsTier: BenefitsTier;
  readonly benefitsCostAnnualUsd: number;
  readonly performanceBonusPct: number;
  readonly recruitmentFeePaidUsd: number;
  readonly workConditions: WorkConditionsTier;
  readonly status: 'active' | 'terminated';
  readonly terminatedAt: number | null;
  readonly terminationCostUsd: number;
  readonly terminationReason: string | null;
  readonly trainingInvestedUsd: number;
  readonly trainingSessions: number;
  readonly journalEntryId: string | null;
  readonly linkedEmployeeId: string | null;
}

export interface TalentTransactionRecord {
  readonly id: string;
  readonly kind: 'search_fee' | 'recruitment_fee' | 'training_cost' | 'termination_cost';
  readonly amountUsd: number;
  readonly talentId: string | null;
  readonly businessId: string | null;
  readonly summary: string;
  readonly timestamp: number;
  readonly journalEntryId: string | null;
  readonly idempotencyKey: string | null;
}

export interface TalentDevelopmentRecord {
  readonly id: string;
  readonly talentId: string;
  readonly capabilityKey: CapabilityKey;
  readonly delta: number;
  readonly costUsd: number;
  readonly timestamp: number;
}

export interface TalentTrainingBonusMap {
  readonly [talentId: string]: Partial<CapabilityProfile>;
}

export interface TalentOutboxEntry {
  readonly id: string;
  readonly kind: 'draw' | 'offer' | 'hire' | 'train' | 'terminate';
  readonly idempotencyKey: string;
  readonly createdAt: number;
  readonly synced: boolean;
}

export interface TalentAcquisitionState {
  readonly version: 1;
  readonly discoveredTalentIds: readonly string[];
  readonly shortlistedTalentIds: readonly string[];
  readonly pityByBanner: Record<TalentBannerId, TalentBannerPityState>;
  readonly drawHistory: readonly TalentDrawRecord[];
  readonly offers: readonly TalentRecruitmentOffer[];
  readonly contracts: readonly TalentEmploymentContract[];
  readonly transactions: readonly TalentTransactionRecord[];
  readonly developmentHistory: readonly TalentDevelopmentRecord[];
  readonly capabilityBonuses: TalentTrainingBonusMap;
  readonly outbox: readonly TalentOutboxEntry[];
  readonly lastUpdatedAt: number;
}

export interface TalentFilterCriteria {
  readonly search?: string;
  readonly tierId?: CanonicalTalentTierId | 'all';
  readonly industry?: string | 'all';
  readonly specialization?: SpecializationTrack | 'all';
  readonly traitId?: string | 'all';
  readonly capabilityKey?: CapabilityKey | 'all';
  readonly minReputation?: number;
  readonly maxPriceUsd?: number | null;
  readonly availability?: 'all' | 'available' | 'discovered' | 'hired' | 'shortlisted';
  readonly sortBy?:
    | 'tier_desc'
    | 'tier_asc'
    | 'price_asc'
    | 'price_desc'
    | 'reputation_desc'
    | 'capability_desc'
    | 'name_asc';
}
