import { fromNumber, mulScalar, toNumberClamped, type BigNum } from './bigNum';
import { getBusinessAcquisitionReferencePrice } from './globalBusinessValuation';

export const SHOP_PRICING_POLICY_VERSION = '1.1.0';

export type ShopPriceScope = 'ROLE' | 'SECTOR' | 'BUSINESS' | 'PLAYER' | 'GROUP' | 'PLAYER_WIDE';
export type ShopPriceDuration = 'SNAPSHOT' | 'ONE_USE' | 'THREE_DAYS' | 'SEVEN_DAYS' | 'PERMANENT';
export type ShopPriceRepeatability = 'ONE_SHOT' | 'REPEATABLE' | 'REUSABLE';

export interface ShopPriceProfile {
  productId: string;
  basePriceUsd: number;
  necessityScore: number;
  benefitScore: number;
  urgencyScore: number;
  scope: ShopPriceScope;
  duration: ShopPriceDuration;
  repeatability: ShopPriceRepeatability;
  roundingStepUsd: number;
  minimumPriceUsd: number;
  maximumPriceUsd: number;
}

export interface ShopPriceCalculation {
  priceUsd: number;
  rawPriceUsd: number;
  factors: {
    necessity: number;
    benefit: number;
    urgency: number;
    scope: number;
    duration: number;
    repeatability: number;
  };
  policyVersion: string;
}

const SCOPE_FACTORS: Readonly<Record<ShopPriceScope, number>> = {
  ROLE: 0.90,
  SECTOR: 0.95,
  BUSINESS: 1.00,
  PLAYER: 1.05,
  GROUP: 1.10,
  PLAYER_WIDE: 1.25,
};

const DURATION_FACTORS: Readonly<Record<ShopPriceDuration, number>> = {
  SNAPSHOT: 0.80,
  ONE_USE: 0.95,
  THREE_DAYS: 1.00,
  SEVEN_DAYS: 1.20,
  PERMANENT: 1.50,
};

const REPEATABILITY_FACTORS: Readonly<Record<ShopPriceRepeatability, number>> = {
  ONE_SHOT: 0.90,
  REPEATABLE: 1.00,
  REUSABLE: 1.10,
};

/**
 * Canonical game-economy price profiles. Scores are product design metadata,
 * never derived from a player's wallet, wealth, identity, or momentary state.
 */
export const SHOP_PRICE_PROFILES: Readonly<Record<string, ShopPriceProfile>> = {
  'executive-readiness-brief': {
    productId: 'executive-readiness-brief', basePriceUsd: 24.4,
    necessityScore: 3, benefitScore: 3, urgencyScore: 3,
    scope: 'GROUP', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 1, minimumPriceUsd: 5, maximumPriceUsd: 100,
  },
  'workforce-operations-brief': {
    productId: 'workforce-operations-brief', basePriceUsd: 20.2,
    necessityScore: 2, benefitScore: 2, urgencyScore: 2,
    scope: 'GROUP', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 1, minimumPriceUsd: 5, maximumPriceUsd: 100,
  },
  'governance-activity-brief': {
    productId: 'governance-activity-brief', basePriceUsd: 21.9,
    necessityScore: 3, benefitScore: 3, urgencyScore: 3,
    scope: 'GROUP', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 1, minimumPriceUsd: 5, maximumPriceUsd: 100,
  },
  'portfolio-intelligence-report': {
    productId: 'portfolio-intelligence-report', basePriceUsd: 32.2,
    necessityScore: 4, benefitScore: 4, urgencyScore: 3,
    scope: 'PLAYER', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 5, maximumPriceUsd: 250,
  },
  'research-progress-brief': {
    productId: 'research-progress-brief', basePriceUsd: 20.5,
    necessityScore: 2, benefitScore: 2, urgencyScore: 1,
    scope: 'GROUP', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 1, minimumPriceUsd: 5, maximumPriceUsd: 100,
  },
  'operations-resilience-report': {
    productId: 'operations-resilience-report', basePriceUsd: 27,
    necessityScore: 4, benefitScore: 4, urgencyScore: 5,
    scope: 'GROUP', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 5, maximumPriceUsd: 250,
  },
  'executive-candidate-dossier': {
    productId: 'executive-candidate-dossier', basePriceUsd: 37,
    necessityScore: 4, benefitScore: 4, urgencyScore: 4,
    scope: 'ROLE', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 5, maximumPriceUsd: 250,
  },
  'sector-outlook-report': {
    productId: 'sector-outlook-report', basePriceUsd: 35,
    necessityScore: 4, benefitScore: 4, urgencyScore: 3,
    scope: 'SECTOR', duration: 'SNAPSHOT', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 5, maximumPriceUsd: 250,
  },
  'workforce-skill-program': {
    productId: 'workforce-skill-program', basePriceUsd: 41,
    necessityScore: 4, benefitScore: 4, urgencyScore: 4,
    scope: 'BUSINESS', duration: 'ONE_USE', repeatability: 'REUSABLE',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
  'resilience-protocol': {
    productId: 'resilience-protocol', basePriceUsd: 92,
    necessityScore: 5, benefitScore: 5, urgencyScore: 4,
    scope: 'SECTOR', duration: 'THREE_DAYS', repeatability: 'REUSABLE',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
  'founder-signature-asset': {
    productId: 'founder-signature-asset', basePriceUsd: 31,
    necessityScore: 1, benefitScore: 1, urgencyScore: 1,
    scope: 'PLAYER', duration: 'PERMANENT', repeatability: 'REUSABLE',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
  'chrono-boost': {
    productId: 'chrono-boost', basePriceUsd: 35.7,
    necessityScore: 3, benefitScore: 4, urgencyScore: 3,
    scope: 'PLAYER', duration: 'ONE_USE', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
  'research-acceleration': {
    productId: 'research-acceleration', basePriceUsd: 75.1,
    necessityScore: 4, benefitScore: 4, urgencyScore: 4,
    scope: 'BUSINESS', duration: 'ONE_USE', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
  'automation-capacity-license': {
    productId: 'automation-capacity-license', basePriceUsd: 99.5,
    necessityScore: 5, benefitScore: 5, urgencyScore: 4,
    scope: 'GROUP', duration: 'SEVEN_DAYS', repeatability: 'REUSABLE',
    roundingStepUsd: 5, minimumPriceUsd: 25, maximumPriceUsd: 1_000,
  },
  'workforce-scout-service': {
    productId: 'workforce-scout-service', basePriceUsd: 86.5,
    necessityScore: 5, benefitScore: 4, urgencyScore: 4,
    scope: 'BUSINESS', duration: 'ONE_USE', repeatability: 'ONE_SHOT',
    roundingStepUsd: 5, minimumPriceUsd: 10, maximumPriceUsd: 500,
  },
};

export interface CorporateRevenueEnginePriceProfile {
  productId: string;
  approvedPriceShareOfRestaurantAnchor: number;
  roundingStepUsd: number;
}

export const CORPORATE_REVENUE_ENGINE_PRICE_PROFILE: CorporateRevenueEnginePriceProfile = {
  productId: 'corporate-revenue-economics-engine',
  approvedPriceShareOfRestaurantAnchor: 0.1,
  roundingStepUsd: 500,
};

export function calculateShopPrice(profile: ShopPriceProfile): ShopPriceCalculation | null {
  if (!profile || typeof profile.productId !== 'string' || !profile.productId.trim()) return null;
  const scores = [profile.necessityScore, profile.benefitScore, profile.urgencyScore];
  if (scores.some((value) => !Number.isInteger(value) || value < 1 || value > 5)) return null;
  if (!Number.isFinite(profile.basePriceUsd) || profile.basePriceUsd <= 0 ||
      !Number.isFinite(profile.roundingStepUsd) || profile.roundingStepUsd <= 0 ||
      !Number.isFinite(profile.minimumPriceUsd) || profile.minimumPriceUsd <= 0 ||
      !Number.isFinite(profile.maximumPriceUsd) || profile.maximumPriceUsd < profile.minimumPriceUsd ||
      !SCOPE_FACTORS[profile.scope] || !DURATION_FACTORS[profile.duration] ||
      !REPEATABILITY_FACTORS[profile.repeatability]) return null;

  const factors = {
    necessity: 0.90 + 0.04 * profile.necessityScore,
    benefit: 0.85 + 0.05 * profile.benefitScore,
    // Urgency is a bounded product-design premium, never a dynamic crisis surcharge.
    urgency: 0.98 + 0.015 * profile.urgencyScore,
    scope: SCOPE_FACTORS[profile.scope],
    duration: DURATION_FACTORS[profile.duration],
    repeatability: REPEATABILITY_FACTORS[profile.repeatability],
  };
  const rawPriceUsd = profile.basePriceUsd *
    factors.necessity * factors.benefit * factors.urgency *
    factors.scope * factors.duration * factors.repeatability;
  if (!Number.isFinite(rawPriceUsd) || rawPriceUsd <= 0) return null;
  const rounded = Math.round(rawPriceUsd / profile.roundingStepUsd) * profile.roundingStepUsd;
  const priceUsd = Math.min(profile.maximumPriceUsd, Math.max(profile.minimumPriceUsd, rounded));
  if (!Number.isSafeInteger(priceUsd) || priceUsd <= 0) return null;
  return { priceUsd, rawPriceUsd, factors, policyVersion: SHOP_PRICING_POLICY_VERSION };
}

export function getShopPriceCalculation(productId: string): ShopPriceCalculation | null {
  const profile = SHOP_PRICE_PROFILES[productId];
  return profile ? calculateShopPrice(profile) : null;
}

export function getCorporateRevenueEnginePriceUsd(): number | null {
  const anchor: BigNum = getBusinessAcquisitionReferencePrice('restaurant');
  const anchorUsd = toNumberClamped(anchor);
  if (!Number.isFinite(anchorUsd) || anchorUsd <= 0) return null;
  const rawPrice = anchorUsd * CORPORATE_REVENUE_ENGINE_PRICE_PROFILE.approvedPriceShareOfRestaurantAnchor;
  const roundedPrice = Math.round(rawPrice / CORPORATE_REVENUE_ENGINE_PRICE_PROFILE.roundingStepUsd) *
    CORPORATE_REVENUE_ENGINE_PRICE_PROFILE.roundingStepUsd;
  return Number.isSafeInteger(roundedPrice) && roundedPrice > 0 ? roundedPrice : null;
}

/** Backward-compatible alias retained for older Shop presentation call sites. */
export function getCorporateRevenueEngineIndicativePrice(): number | null {
  return getCorporateRevenueEnginePriceUsd();
}

export function getShopOfferPriceUsd(productId: string): number | null {
  if (productId === CORPORATE_REVENUE_ENGINE_PRICE_PROFILE.productId) {
    return getCorporateRevenueEnginePriceUsd();
  }
  return getShopPriceCalculation(productId)?.priceUsd ?? null;
}

/** Exposed for deterministic balance tests; never receives GameState or wallet data. */
export function getShopPriceBaseAnchor(productId: string): number | null {
  return SHOP_PRICE_PROFILES[productId]?.basePriceUsd ?? null;
}

export function getShopPriceBaseAnchorBigNum(productId: string): BigNum | null {
  const value = getShopPriceBaseAnchor(productId);
  return value === null ? null : fromNumber(value);
}

export function scalePriceAnchor(anchor: BigNum, factor: number): BigNum {
  return mulScalar(anchor, factor);
}
