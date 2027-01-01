import type { TalentTierId } from './types';

export interface TalentTierDefinition {
  id: TalentTierId;
  rank: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  label: string;
  color: string;
  rarityWeight: number;
  potentialFactor: number;
  compensationFactor: number;
}

export const TALENT_TIER_REGISTRY: readonly TalentTierDefinition[] = [
  { id: 'basic', rank: 1, label: 'Basic', color: '#71717A', rarityWeight: 4_400, potentialFactor: 0.88, compensationFactor: 0.82 },
  { id: 'standard', rank: 2, label: 'Standard', color: '#A1A1AA', rarityWeight: 2_700, potentialFactor: 0.94, compensationFactor: 0.93 },
  { id: 'skilled', rank: 3, label: 'Skilled', color: '#FFFFFF', rarityWeight: 1_550, potentialFactor: 0.99, compensationFactor: 1.00 },
  { id: 'professional', rank: 4, label: 'Professional', color: '#A88932', rarityWeight: 800, potentialFactor: 1.03, compensationFactor: 1.10 },
  { id: 'senior', rank: 5, label: 'Senior', color: '#D4AF37', rarityWeight: 380, potentialFactor: 1.07, compensationFactor: 1.24 },
  { id: 'elite', rank: 6, label: 'Elite', color: '#D4AF37', rarityWeight: 130, potentialFactor: 1.11, compensationFactor: 1.42 },
  { id: 'mythic', rank: 7, label: 'Mythic', color: '#E8C875', rarityWeight: 35, potentialFactor: 1.15, compensationFactor: 1.68 },
  { id: 'platinum', rank: 8, label: 'Platinum', color: '#E8C875', rarityWeight: 5, potentialFactor: 1.18, compensationFactor: 2.00 },
] as const;

const TOTAL_RARITY_WEIGHT = TALENT_TIER_REGISTRY.reduce((total, tier) => total + tier.rarityWeight, 0);
const TALENT_TIER_IDS = new Set<string>(TALENT_TIER_REGISTRY.map((tier) => tier.id));

export function isTalentTierId(value: unknown): value is TalentTierId {
  return typeof value === 'string' && TALENT_TIER_IDS.has(value);
}

export function getTalentTierDefinition(tierId: TalentTierId | undefined): TalentTierDefinition {
  return TALENT_TIER_REGISTRY.find((tier) => tier.id === tierId)
    ?? TALENT_TIER_REGISTRY[1];
}

/** Stable FNV-1a hash used for migration and repeatable candidate generation. */
export function hashTalentKey(key: string): number {
  let result = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    result ^= key.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

/** Weighted rarity selection. The same seed always yields the same tier. */
export function getTalentTierForSeed(seed: number): TalentTierId {
  const safeSeed = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  let roll = safeSeed % TOTAL_RARITY_WEIGHT;
  for (const tier of TALENT_TIER_REGISTRY) {
    if (roll < tier.rarityWeight) return tier.id;
    roll -= tier.rarityWeight;
  }
  return 'standard';
}

export function getTalentTierForKey(key: string): TalentTierId {
  return getTalentTierForSeed(hashTalentKey(key));
}

/** Backfills old candidates once from persisted ability and experience values. */
export function deriveLegacyTalentTier(
  scores: readonly number[],
  experienceYears: number
): TalentTierId {
  const validScores = scores.filter((score) => Number.isFinite(score));
  if (validScores.length === 0) return 'standard';
  const average = validScores.reduce((total, score) => total + score, 0) / validScores.length;
  const experienceBonus = Math.min(3, Math.max(0, experienceYears) / 12);
  const adjusted = average + experienceBonus;
  if (adjusted < 58) return 'basic';
  if (adjusted < 65) return 'standard';
  if (adjusted < 72) return 'skilled';
  if (adjusted < 78) return 'professional';
  if (adjusted < 84) return 'senior';
  if (adjusted < 89) return 'elite';
  if (adjusted < 94) return 'mythic';
  return 'platinum';
}

/** Applies tier potential to skill scores without scaling salary expectation fields. */
export function applyTalentPotential<T extends object>(
  attributes: T,
  tierId: TalentTierId
): T {
  const factor = getTalentTierDefinition(tierId).potentialFactor;
  const next: Record<string, unknown> = { ...(attributes as Record<string, unknown>) };
  for (const key of Object.keys(next)) {
    const value = next[key];
    if (key === 'salaryExpectation' || typeof value !== 'number') continue;
    next[key] = Math.max(0, Math.min(100, Math.round(value * factor)));
  }
  return next as T;
}
