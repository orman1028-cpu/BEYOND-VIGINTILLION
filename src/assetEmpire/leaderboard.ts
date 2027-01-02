/**
 * ASSET EMPIRE — Leaderboard & Global Asset Ranking Contracts & Pure Selectors.
 *
 * Architectural contract:
 * - Does NOT create a new leaderboard database, account system, parallel ranking engine,
 *   or copy of the asset ledger.
 * - Integrates strictly read-only with the canonical `rivalLeague.ts` identity and snapshot
 *   contract (`hasPlayerCompanyOwnership`, `LEADERBOARD_RANKING_ALGORITHM_VERSION`, `history`).
 * - Never fabricates competitors, scores, net worth, valuations, or rank movements when
 *   an authoritative verified asset-ranking feed is unavailable.
 */

import type { GameState } from '../engine/types';
import { hasPlayerCompanyOwnership } from '../engine/organization';
import {
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  type LocalRivalLeagueState,
} from '../engine/rivalLeague';
import type { AssetOwnershipInterestKind, AssetValuationBasis } from './types';

export type AssetEmpireLeaderboardCategoryId =
  | 'global-asset-owners'
  | 'real-estate-titans'
  | 'industrial-asset-giants'
  | 'mobility-transportation-leaders'
  | 'infrastructure-energy-leaders'
  | 'collectibles-intangible-leaders'
  | 'asset-growth-champions';

export type AssetEmpireLeaderboardPeriodId =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'all-time';

export type AssetEmpireLeaderboardEntityScope = 'PERSONAL' | 'CORPORATE_ENTITY';

export interface AssetEmpireLeaderboardCategoryDef {
  id: AssetEmpireLeaderboardCategoryId;
  roman: string;
  label: string;
  shortLabel: string;
  description: string;
  primaryMetric: string;
}

export const ASSET_EMPIRE_LEADERBOARD_CATEGORIES: readonly AssetEmpireLeaderboardCategoryDef[] = [
  {
    id: 'global-asset-owners',
    roman: 'I',
    label: 'Global Asset Owners',
    shortLabel: 'Global Owners',
    description: 'Asset owners ranked by total verified net asset ownership value.',
    primaryMetric: 'Net Asset Equity',
  },
  {
    id: 'real-estate-titans',
    roman: 'II',
    label: 'Real Estate Titans',
    shortLabel: 'Real Estate',
    description: 'Rankings based on verified property and real estate portfolios.',
    primaryMetric: 'Property Portfolio Value',
  },
  {
    id: 'industrial-asset-giants',
    roman: 'III',
    label: 'Industrial Asset Giants',
    shortLabel: 'Industrial',
    description: 'Rankings based on industrial asset ownership and productive capacity.',
    primaryMetric: 'Productive Capacity Value',
  },
  {
    id: 'mobility-transportation-leaders',
    roman: 'IV',
    label: 'Mobility & Transportation Leaders',
    shortLabel: 'Mobility & Sea/Air',
    description: 'Automotive, transport, maritime, and aviation asset portfolios.',
    primaryMetric: 'Fleet & Transit Value',
  },
  {
    id: 'infrastructure-energy-leaders',
    roman: 'V',
    label: 'Infrastructure & Energy Leaders',
    shortLabel: 'Infrastructure',
    description: 'Infrastructure corridors, utilities, and energy generation holdings.',
    primaryMetric: 'Utility & Grid Value',
  },
  {
    id: 'collectibles-intangible-leaders',
    roman: 'VI',
    label: 'Collectibles & Intangible Asset Leaders',
    shortLabel: 'Collectibles & IP',
    description: 'Fine collectibles, precious metals, commodities, and intellectual property.',
    primaryMetric: 'Curated & IP Value',
  },
  {
    id: 'asset-growth-champions',
    roman: 'VII',
    label: 'Asset Growth Champions',
    shortLabel: 'Growth',
    description: 'Portfolio value appreciation across verified historical snapshots.',
    primaryMetric: 'Portfolio Growth %',
  },
];

export interface AssetEmpireLeaderboardPeriodDef {
  id: AssetEmpireLeaderboardPeriodId;
  label: string;
  shortLabel: string;
}

export const ASSET_EMPIRE_LEADERBOARD_PERIODS: readonly AssetEmpireLeaderboardPeriodDef[] = [
  { id: 'daily', label: 'Daily Ranking', shortLabel: 'Daily' },
  { id: 'weekly', label: 'Weekly Ranking', shortLabel: 'Weekly' },
  { id: 'monthly', label: 'Monthly Ranking', shortLabel: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly Ranking', shortLabel: 'Quarterly' },
  { id: 'yearly', label: 'Yearly Ranking', shortLabel: 'Yearly' },
  { id: 'all-time', label: 'All-Time Ranking', shortLabel: 'All-Time' },
];

export interface AssetEmpireScoringIndicatorDef {
  id:
    | 'total-asset-value'
    | 'net-asset-equity'
    | 'asset-income'
    | 'portfolio-growth'
    | 'asset-productivity'
    | 'ownership-strength';
  label: string;
  basis: string;
}

export const ASSET_EMPIRE_SCORING_INDICATORS: readonly AssetEmpireScoringIndicatorDef[] = [
  {
    id: 'total-asset-value',
    label: 'Total Asset Value',
    basis: 'Market value of eligible assets only (historical cost excluded).',
  },
  {
    id: 'net-asset-equity',
    label: 'Net Asset Equity',
    basis: 'Attributed market value minus secured encumbrances and liabilities.',
  },
  {
    id: 'asset-income',
    label: 'Asset Income',
    basis: 'Verified contractual income settled through existing ledgers.',
  },
  {
    id: 'portfolio-growth',
    label: 'Portfolio Growth',
    basis: 'Verified change in portfolio value between recorded snapshots.',
  },
  {
    id: 'asset-productivity',
    label: 'Asset Productivity',
    basis: 'Productive output and utilization attributable to held assets.',
  },
  {
    id: 'ownership-strength',
    label: 'Ownership Strength',
    basis: 'Economic ownership share excluding mere leases and encumbrances.',
  },
];

/**
 * Raw contribution record produced by an authoritative engine/backend source.
 * Used strictly for validation, deduplication, and contract-testing.
 */
export interface VerifiedAssetContributionInput {
  assetId: string;
  ownerId: string;
  ownerScope: AssetEmpireLeaderboardEntityScope;
  category: Exclude<AssetEmpireLeaderboardCategoryId, 'global-asset-owners' | 'asset-growth-champions'>;
  interestKind: AssetOwnershipInterestKind;
  /** Economic ownership percentage (0..100). Null only for non-equity interests. */
  ownershipPercent: number | null;
  valuationBasis: AssetValuationBasis;
  /** Whole-unit integer USD amount (bigint-safe numeric string or finite safe integer). */
  marketValueUsd: number;
  /** Secured debt/encumbrance associated with this asset (whole-unit USD >= 0). */
  associatedLiabilitiesUsd: number;
  verifiedEvidenceRef: string;
}

export interface AttributedAssetContribution {
  assetId: string;
  ownerId: string;
  ownerScope: AssetEmpireLeaderboardEntityScope;
  category: Exclude<AssetEmpireLeaderboardCategoryId, 'global-asset-owners' | 'asset-growth-champions'>;
  economicFraction: number;
  attributedAssetValueUsd: number;
  attributedLiabilitiesUsd: number;
  netAssetEquityUsd: number;
  verifiedEvidenceRef: string;
}

export interface AssetAttributionRejection {
  assetId: string;
  ownerId: string;
  reason:
    | 'DUPLICATE_ASSET_FOR_OWNER'
    | 'LEASE_NOT_OWNED'
    | 'ENCUMBRANCE_NOT_OWNERSHIP'
    | 'INVALID_OWNERSHIP_PERCENT'
    | 'NON_MARKET_VALUATION_BASIS'
    | 'MISSING_EVIDENCE_REFERENCE'
    | 'INVALID_MONETARY_AMOUNT';
}

/**
 * Computes economic ownership fraction strictly according to approved rules:
 * - FULL_OWNERSHIP => 1.0 (or explicit valid % when supplied)
 * - FRACTIONAL_OWNERSHIP / BENEFICIAL_OWNERSHIP => clamped validated % / 100
 * - LEASE / ENCUMBRANCE => 0 (never counts as tenant/lienholder asset ownership)
 */
export function computeEconomicOwnershipFraction(
  interestKind: AssetOwnershipInterestKind,
  ownershipPercent: number | null
): number {
  if (interestKind === 'LEASE' || interestKind === 'ENCUMBRANCE') return 0;

  if (interestKind === 'FULL_OWNERSHIP') {
    if (ownershipPercent === null) return 1;
    if (!Number.isFinite(ownershipPercent) || ownershipPercent <= 0 || ownershipPercent > 100) {
      return 0;
    }
    return ownershipPercent / 100;
  }

  // FRACTIONAL_OWNERSHIP | BENEFICIAL_OWNERSHIP
  if (ownershipPercent === null || !Number.isFinite(ownershipPercent)) return 0;
  if (ownershipPercent <= 0 || ownershipPercent > 100) return 0;
  return ownershipPercent / 100;
}

/**
 * Validates and deduplicates verified asset contributions so:
 * - Each asset contributes AT MOST ONCE per owner + scope.
 * - Leases and encumbrances do not grant asset ownership value.
 * - Historical cost / replacement cost / book value cannot masquerade as market value.
 * - Whole-unit USD rounding preserves integer ledger semantics.
 */
export function deduplicateVerifiedAssetContributions(
  inputs: readonly VerifiedAssetContributionInput[]
): {
  accepted: AttributedAssetContribution[];
  rejected: AssetAttributionRejection[];
} {
  const seenKey = new Set<string>();
  const accepted: AttributedAssetContribution[] = [];
  const rejected: AssetAttributionRejection[] = [];

  for (const item of inputs) {
    if (!item.verifiedEvidenceRef || !item.verifiedEvidenceRef.trim()) {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'MISSING_EVIDENCE_REFERENCE' });
      continue;
    }

    if (item.interestKind === 'LEASE') {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'LEASE_NOT_OWNED' });
      continue;
    }

    if (item.interestKind === 'ENCUMBRANCE') {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'ENCUMBRANCE_NOT_OWNERSHIP' });
      continue;
    }

    if (item.valuationBasis !== 'APPRAISED_MARKET_VALUE') {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'NON_MARKET_VALUATION_BASIS' });
      continue;
    }

    const fraction = computeEconomicOwnershipFraction(item.interestKind, item.ownershipPercent);
    if (fraction <= 0) {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'INVALID_OWNERSHIP_PERCENT' });
      continue;
    }

    if (
      !Number.isFinite(item.marketValueUsd) ||
      item.marketValueUsd < 0 ||
      !Number.isFinite(item.associatedLiabilitiesUsd) ||
      item.associatedLiabilitiesUsd < 0
    ) {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'INVALID_MONETARY_AMOUNT' });
      continue;
    }

    const dedupeKey = `${item.ownerScope}::${item.ownerId}::${item.assetId}`;
    if (seenKey.has(dedupeKey)) {
      rejected.push({ assetId: item.assetId, ownerId: item.ownerId, reason: 'DUPLICATE_ASSET_FOR_OWNER' });
      continue;
    }
    seenKey.add(dedupeKey);

    const attributedAssetValueUsd = Math.round(item.marketValueUsd * fraction);
    const attributedLiabilitiesUsd = Math.round(item.associatedLiabilitiesUsd * fraction);

    accepted.push({
      assetId: item.assetId,
      ownerId: item.ownerId,
      ownerScope: item.ownerScope,
      category: item.category,
      economicFraction: fraction,
      attributedAssetValueUsd,
      attributedLiabilitiesUsd,
      netAssetEquityUsd: attributedAssetValueUsd - attributedLiabilitiesUsd,
      verifiedEvidenceRef: item.verifiedEvidenceRef,
    });
  }

  return { accepted, rejected };
}

export interface AssetEmpireLeaderboardEntryRecord {
  ownerId: string;
  displayName: string;
  entityScope: AssetEmpireLeaderboardEntityScope;
  category: AssetEmpireLeaderboardCategoryId;
  period: AssetEmpireLeaderboardPeriodId;
  isCurrentPlayer?: boolean;
  /** Verified whole-unit USD values emitted by the authoritative ranking source. */
  totalAssetValueUsd: number;
  netAssetEquityUsd: number;
  assetIncomeUsd: number | null;
  portfolioGrowthPct: number | null;
  assetProductivityScore: number | null;
  ownershipStrengthPct: number;
  primaryCategoryLabel: string;
  /** Previous verified rank from a matching historical snapshot, or null if unavailable. */
  previousSnapshotRank: number | null;
  snapshotId: string;
  verifiedAt: string;
}

export interface AssetEmpireLeaderboardFeed {
  sourceName: string;
  algorithmVersion: string;
  snapshotId: string;
  capturedAt: string;
  entries: readonly AssetEmpireLeaderboardEntryRecord[];
}

export interface AssetEmpireRankedRow extends AssetEmpireLeaderboardEntryRecord {
  rank: number;
  /** Positive = climbed up ranks (e.g. 5 -> 2 = +3); null if no verified prior snapshot exists. */
  rankMovement: number | null;
}

export interface CanonicalLeaderboardBridgeStatus {
  algorithmVersion: string;
  hasPlayerCompanyOwnership: boolean;
  isEmployeeOnly: boolean;
  canonicalSnapshotCount: number;
  latestCanonicalSnapshotAt: number | null;
}

export interface AssetEmpireLeaderboardProjection {
  status: 'LIVE_VERIFIED' | 'AWAITING_VERIFIED_FEED';
  category: AssetEmpireLeaderboardCategoryId;
  period: AssetEmpireLeaderboardPeriodId;
  entityScope: AssetEmpireLeaderboardEntityScope;
  playerEligibleForScope: boolean;
  ineligibilityReason: string | null;
  podium: readonly AssetEmpireRankedRow[];
  standings: readonly AssetEmpireRankedRow[];
  myPosition: AssetEmpireRankedRow | null;
  snapshotId: string | null;
  sourceName: string | null;
  capturedAt: string | null;
  canonicalBridge: CanonicalLeaderboardBridgeStatus;
}

export function getCanonicalLeaderboardBridgeStatus(
  state: GameState,
  league?: LocalRivalLeagueState
): CanonicalLeaderboardBridgeStatus {
  const hasCompany = hasPlayerCompanyOwnership(state);
  const snapshots = league?.history ?? [];
  const latestSnapshot =
    snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;

  return {
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    hasPlayerCompanyOwnership: hasCompany,
    isEmployeeOnly: !hasCompany && state.career?.status === 'ACTIVE',
    canonicalSnapshotCount: snapshots.length,
    latestCanonicalSnapshotAt: latestSnapshot?.capturedAt ?? null,
  };
}

function compareRankingRows(
  a: AssetEmpireLeaderboardEntryRecord,
  b: AssetEmpireLeaderboardEntryRecord,
  category: AssetEmpireLeaderboardCategoryId
): number {
  if (category === 'asset-growth-champions') {
    const aGrowth = a.portfolioGrowthPct ?? Number.NEGATIVE_INFINITY;
    const bGrowth = b.portfolioGrowthPct ?? Number.NEGATIVE_INFINITY;
    if (bGrowth !== aGrowth) return bGrowth - aGrowth;
  }

  if (b.netAssetEquityUsd !== a.netAssetEquityUsd) {
    return b.netAssetEquityUsd - a.netAssetEquityUsd;
  }
  if (b.totalAssetValueUsd !== a.totalAssetValueUsd) {
    return b.totalAssetValueUsd - a.totalAssetValueUsd;
  }
  return a.ownerId.localeCompare(b.ownerId);
}

/**
 * Pure presentation projection for ASSET EMPIRE Leaderboard.
 * Never invents competitor rows, player scores, or rank movements when no verified
 * backend feed is provided.
 */
export function projectAssetEmpireLeaderboardView(params: {
  state: GameState;
  league?: LocalRivalLeagueState;
  feed?: AssetEmpireLeaderboardFeed | null;
  category: AssetEmpireLeaderboardCategoryId;
  period: AssetEmpireLeaderboardPeriodId;
  entityScope: AssetEmpireLeaderboardEntityScope;
}): AssetEmpireLeaderboardProjection {
  const { state, league, feed, category, period, entityScope } = params;
  const canonicalBridge = getCanonicalLeaderboardBridgeStatus(state, league);

  const playerEligibleForScope =
    entityScope === 'PERSONAL' ? true : canonicalBridge.hasPlayerCompanyOwnership;

  const ineligibilityReason =
    !playerEligibleForScope
      ? canonicalBridge.isEmployeeOnly
        ? 'Active employees are excluded from corporate asset-owner rankings until verified company ownership is recorded.'
        : 'Corporate entity rankings require verified ownership of a registered company.'
      : null;

  if (!feed || feed.entries.length === 0) {
    return {
      status: 'AWAITING_VERIFIED_FEED',
      category,
      period,
      entityScope,
      playerEligibleForScope,
      ineligibilityReason,
      podium: [],
      standings: [],
      myPosition: null,
      snapshotId: null,
      sourceName: null,
      capturedAt: null,
      canonicalBridge,
    };
  }

  // Strictly isolate category, period, and PERSONAL vs CORPORATE_ENTITY scope.
  // Also exclude player from CORPORATE_ENTITY scope unless company ownership is verified.
  const filtered = feed.entries.filter((entry) => {
    if (entry.category !== category) return false;
    if (entry.period !== period) return false;
    if (entry.entityScope !== entityScope) return false;
    if (
      entry.isCurrentPlayer &&
      entry.entityScope === 'CORPORATE_ENTITY' &&
      !canonicalBridge.hasPlayerCompanyOwnership
    ) {
      return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    return {
      status: 'AWAITING_VERIFIED_FEED',
      category,
      period,
      entityScope,
      playerEligibleForScope,
      ineligibilityReason,
      podium: [],
      standings: [],
      myPosition: null,
      snapshotId: feed.snapshotId,
      sourceName: feed.sourceName,
      capturedAt: feed.capturedAt,
      canonicalBridge,
    };
  }

  // Guard against duplicate owner entries inside the same category/period/scope slice.
  const uniqueByOwner = new Map<string, AssetEmpireLeaderboardEntryRecord>();
  for (const entry of filtered) {
    const existing = uniqueByOwner.get(entry.ownerId);
    if (!existing || compareRankingRows(entry, existing, category) < 0) {
      uniqueByOwner.set(entry.ownerId, entry);
    }
  }

  const sorted = [...uniqueByOwner.values()].sort((a, b) =>
    compareRankingRows(a, b, category)
  );

  // Competition ranking (1, 1, 3) with verified-snapshot-only movement.
  const standings: AssetEmpireRankedRow[] = [];
  for (let idx = 0; idx < sorted.length; idx += 1) {
    const current = sorted[idx];
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const isTie =
      prev !== null &&
      current.netAssetEquityUsd === prev.netAssetEquityUsd &&
      current.totalAssetValueUsd === prev.totalAssetValueUsd &&
      (category !== 'asset-growth-champions' ||
        current.portfolioGrowthPct === prev.portfolioGrowthPct);

    const rank = isTie && standings[idx - 1] ? standings[idx - 1].rank : idx + 1;
    const rankMovement =
      typeof current.previousSnapshotRank === 'number' &&
      Number.isInteger(current.previousSnapshotRank) &&
      current.previousSnapshotRank > 0
        ? current.previousSnapshotRank - rank
        : null;

    standings.push({
      ...current,
      rank,
      rankMovement,
    });
  }

  return {
    status: 'LIVE_VERIFIED',
    category,
    period,
    entityScope,
    playerEligibleForScope,
    ineligibilityReason,
    podium: standings.slice(0, 3),
    standings,
    myPosition: standings.find((row) => row.isCurrentPlayer) ?? null,
    snapshotId: feed.snapshotId,
    sourceName: feed.sourceName,
    capturedAt: feed.capturedAt,
    canonicalBridge,
  };
}
