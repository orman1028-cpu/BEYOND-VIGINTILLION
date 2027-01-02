import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../engine/gameEngine';
import {
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  createInitialRivalLeague,
} from '../engine/rivalLeague';
import { ASSET_EMPIRE_PAGES, ASSET_EMPIRE_SUBSYSTEMS } from './types';
import {
  ASSET_EMPIRE_LEADERBOARD_CATEGORIES,
  ASSET_EMPIRE_LEADERBOARD_PERIODS,
  ASSET_EMPIRE_SCORING_INDICATORS,
  buildVerifiedAssetEmpireLeaderboardFeed,
  computeEconomicOwnershipFraction,
  deduplicateVerifiedAssetContributions,
  projectAssetEmpireLeaderboardView,
  type AssetEmpireLeaderboardFeed,
} from './leaderboard';

test('ASSET EMPIRE Leaderboard declares 7 categories, 6 periods, 6 indicators, 9 subsystems, and stays hosted in Legacy Leaderboard (12 Asset Empire pages)', () => {
  assert.equal(ASSET_EMPIRE_LEADERBOARD_CATEGORIES.length, 7);
  assert.equal(new Set(ASSET_EMPIRE_LEADERBOARD_CATEGORIES.map((c) => c.id)).size, 7);
  assert.equal(ASSET_EMPIRE_LEADERBOARD_PERIODS.length, 6);
  assert.equal(new Set(ASSET_EMPIRE_LEADERBOARD_PERIODS.map((p) => p.id)).size, 6);
  assert.equal(ASSET_EMPIRE_SCORING_INDICATORS.length, 6);
  assert.equal(ASSET_EMPIRE_SUBSYSTEMS.length, 9);
  assert.ok(ASSET_EMPIRE_SUBSYSTEMS.some((s) => s.id === 'asset-empire-leaderboard'));
  assert.equal(ASSET_EMPIRE_PAGES.length, 12);
  assert.equal(ASSET_EMPIRE_PAGES.some((p) => (p.id as string) === 'leaderboard'), false);
});

test('economic ownership fraction validates fractional shares and excludes leases & encumbrances', () => {
  assert.equal(computeEconomicOwnershipFraction('FULL_OWNERSHIP', null), 1);
  assert.equal(computeEconomicOwnershipFraction('FULL_OWNERSHIP', 100), 1);
  assert.equal(computeEconomicOwnershipFraction('FRACTIONAL_OWNERSHIP', 25), 0.25);
  assert.equal(computeEconomicOwnershipFraction('BENEFICIAL_OWNERSHIP', 40), 0.4);
  assert.equal(computeEconomicOwnershipFraction('FRACTIONAL_OWNERSHIP', 0), 0);
  assert.equal(computeEconomicOwnershipFraction('FRACTIONAL_OWNERSHIP', 120), 0);
  assert.equal(computeEconomicOwnershipFraction('LEASE', 100), 0);
  assert.equal(computeEconomicOwnershipFraction('ENCUMBRANCE', 50), 0);
});

test('deduplication prevents double counting, rejects historical cost as market value, and deducts liabilities', () => {
  const result = deduplicateVerifiedAssetContributions([
    {
      assetId: 'prop-tower-1',
      ownerId: 'corp-a',
      ownerScope: 'CORPORATE_ENTITY',
      category: 'real-estate-titans',
      interestKind: 'FRACTIONAL_OWNERSHIP',
      ownershipPercent: 60,
      valuationBasis: 'APPRAISED_MARKET_VALUE',
      marketValueUsd: 1_000_000,
      associatedLiabilitiesUsd: 250_000,
      verifiedEvidenceRef: 'deed-001',
    },
    // Duplicate of same asset for same owner => must be rejected!
    {
      assetId: 'prop-tower-1',
      ownerId: 'corp-a',
      ownerScope: 'CORPORATE_ENTITY',
      category: 'real-estate-titans',
      interestKind: 'FRACTIONAL_OWNERSHIP',
      ownershipPercent: 60,
      valuationBasis: 'APPRAISED_MARKET_VALUE',
      marketValueUsd: 1_000_000,
      associatedLiabilitiesUsd: 250_000,
      verifiedEvidenceRef: 'deed-001-dup',
    },
    // Historical cost masquerading as market value => rejected!
    {
      assetId: 'factory-1',
      ownerId: 'corp-a',
      ownerScope: 'CORPORATE_ENTITY',
      category: 'industrial-asset-giants',
      interestKind: 'FULL_OWNERSHIP',
      ownershipPercent: 100,
      valuationBasis: 'HISTORICAL_COST',
      marketValueUsd: 500_000,
      associatedLiabilitiesUsd: 0,
      verifiedEvidenceRef: 'inv-002',
    },
    // Lease => not tenant ownership!
    {
      assetId: 'jet-1',
      ownerId: 'corp-a',
      ownerScope: 'CORPORATE_ENTITY',
      category: 'mobility-transportation-leaders',
      interestKind: 'LEASE',
      ownershipPercent: 100,
      valuationBasis: 'APPRAISED_MARKET_VALUE',
      marketValueUsd: 800_000,
      associatedLiabilitiesUsd: 0,
      verifiedEvidenceRef: 'lease-003',
    },
  ]);

  assert.equal(result.accepted.length, 1);
  assert.equal(result.accepted[0].attributedAssetValueUsd, 600_000);
  assert.equal(result.accepted[0].attributedLiabilitiesUsd, 150_000);
  assert.equal(result.accepted[0].netAssetEquityUsd, 450_000);
  assert.equal(result.rejected.length, 3);
  assert.deepEqual(
    result.rejected.map((r) => r.reason),
    ['DUPLICATE_ASSET_FOR_OWNER', 'NON_MARKET_VALUATION_BASIS', 'LEASE_NOT_OWNED']
  );
});

test('missing verified feed produces honest empty state without fabricating competitors or scores', () => {
  const state = createInitialState();
  const league = createInitialRivalLeague(1_800_000_000_000);
  const projection = projectAssetEmpireLeaderboardView({
    state,
    league,
    feed: null,
    category: 'global-asset-owners',
    period: 'all-time',
    entityScope: 'CORPORATE_ENTITY',
  });

  assert.equal(projection.status, 'AWAITING_VERIFIED_FEED');
  assert.equal(projection.podium.length, 0);
  assert.equal(projection.standings.length, 0);
  assert.equal(projection.myPosition, null);
  assert.equal(projection.canonicalBridge.algorithmVersion, LEADERBOARD_RANKING_ALGORITHM_VERSION);
  assert.equal(projection.canonicalBridge.hasPlayerCompanyOwnership, false);
  assert.equal(projection.playerEligibleForScope, false);
});

test('personal and corporate rankings stay isolated, employee excluded from corporate scope, and movement uses snapshots only', () => {
  const employeeState = {
    ...createInitialState(),
    career: {
      ...createInitialState().career!,
      status: 'ACTIVE' as const,
    },
  };
  const ownerState = {
    ...employeeState,
    businesses: {
      ...employeeState.businesses,
      'street-cafe': {
        ...employeeState.businesses['street-cafe'],
        owned: 1,
      },
    },
  };

  const feed: AssetEmpireLeaderboardFeed = {
    sourceName: 'Verified Canonical Snapshot',
    algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
    snapshotId: 'snap-2027-01',
    capturedAt: '2027-01-02T00:00:00.000Z',
    entries: [
      {
        ownerId: 'player-corp',
        displayName: 'Player Holdings',
        entityScope: 'CORPORATE_ENTITY',
        category: 'global-asset-owners',
        period: 'monthly',
        isCurrentPlayer: true,
        totalAssetValueUsd: 900_000,
        netAssetEquityUsd: 700_000,
        assetIncomeUsd: 25_000,
        portfolioGrowthPct: 12.5,
        assetProductivityScore: 84,
        ownershipStrengthPct: 100,
        primaryCategoryLabel: 'Real Estate',
        previousSnapshotRank: 3,
        snapshotId: 'snap-2027-01',
        verifiedAt: '2027-01-02T00:00:00.000Z',
      },
      {
        ownerId: 'corp-titan',
        displayName: 'Atlas Industrial Corp',
        entityScope: 'CORPORATE_ENTITY',
        category: 'global-asset-owners',
        period: 'monthly',
        totalAssetValueUsd: 1_500_000,
        netAssetEquityUsd: 1_200_000,
        assetIncomeUsd: 55_000,
        portfolioGrowthPct: 8.2,
        assetProductivityScore: 91,
        ownershipStrengthPct: 100,
        primaryCategoryLabel: 'Industrial',
        previousSnapshotRank: 1,
        snapshotId: 'snap-2027-01',
        verifiedAt: '2027-01-02T00:00:00.000Z',
      },
      {
        ownerId: 'person-01',
        displayName: 'Private Collector',
        entityScope: 'PERSONAL',
        category: 'global-asset-owners',
        period: 'monthly',
        isCurrentPlayer: true,
        totalAssetValueUsd: 200_000,
        netAssetEquityUsd: 200_000,
        assetIncomeUsd: null,
        portfolioGrowthPct: null,
        assetProductivityScore: null,
        ownershipStrengthPct: 100,
        primaryCategoryLabel: 'Collectibles',
        previousSnapshotRank: null,
        snapshotId: 'snap-2027-01',
        verifiedAt: '2027-01-02T00:00:00.000Z',
      },
    ],
  };

  // Employee cannot appear in CORPORATE_ENTITY standings
  const empCorpView = projectAssetEmpireLeaderboardView({
    state: employeeState,
    feed,
    category: 'global-asset-owners',
    period: 'monthly',
    entityScope: 'CORPORATE_ENTITY',
  });
  assert.equal(empCorpView.playerEligibleForScope, false);
  assert.equal(empCorpView.standings.length, 1);
  assert.equal(empCorpView.standings[0].ownerId, 'corp-titan');
  assert.equal(empCorpView.myPosition, null);

  // Employee IS eligible in PERSONAL standings and never sees corporate entities mixed in
  const empPersonalView = projectAssetEmpireLeaderboardView({
    state: employeeState,
    feed,
    category: 'global-asset-owners',
    period: 'monthly',
    entityScope: 'PERSONAL',
  });
  assert.equal(empPersonalView.playerEligibleForScope, true);
  assert.equal(empPersonalView.standings.length, 1);
  assert.equal(empPersonalView.standings[0].ownerId, 'person-01');
  assert.equal(empPersonalView.standings[0].rankMovement, null); // no prior snapshot => null, never simulated

  // Owner enters corporate rankings with verified rank movement (3 -> 2 => +1)
  const ownerCorpView = projectAssetEmpireLeaderboardView({
    state: ownerState,
    feed,
    category: 'global-asset-owners',
    period: 'monthly',
    entityScope: 'CORPORATE_ENTITY',
  });
  assert.equal(ownerCorpView.playerEligibleForScope, true);
  assert.equal(ownerCorpView.standings.length, 2);
  assert.equal(ownerCorpView.myPosition?.rank, 2);
  assert.equal(ownerCorpView.myPosition?.rankMovement, 1);

  // Different period slice remains empty (consistent filtering across periods)
  const weeklyView = projectAssetEmpireLeaderboardView({
    state: ownerState,
    feed,
    category: 'global-asset-owners',
    period: 'weekly',
    entityScope: 'CORPORATE_ENTITY',
  });
  assert.equal(weeklyView.status, 'AWAITING_VERIFIED_FEED');
  assert.equal(weeklyView.standings.length, 0);
});

test('buildVerifiedAssetEmpireLeaderboardFeed preserves fractional deed equity without double-halving and isolates scopes', () => {
  const base = createInitialState(1_800_000_000_000);
  const stateWithDeeds = {
    ...base,
    businesses: {
      ...base.businesses,
      'street-cafe': { ...base.businesses['street-cafe'], owned: 1 },
    },
    assetEmpire: {
      version: 1,
      nextSequence: 3,
      deeds: {
        'deed-pers-frac': {
          globalAssetId: 'deed-pers-frac',
          catalogId: 'auto-executive-sedan',
          title: 'Executive Obsidian Sedan (50%)',
          wing: 'automotive-mobility' as const,
          ownerScope: 'PERSONAL' as const,
          ownerId: 'player:personal',
          ownerLabel: 'Alex',
          currency: 'USD' as const,
          sourceSystem: 'ASSET_EMPIRE_BACKEND' as const,
          sourceTransactionId: 'tx-1',
          acquisitionCostUsd: 9_000,
          accumulatedDepreciationUsd: 0,
          bookValueUsd: 9_000,
          replacementCostUsd: 9_000,
          appraisedMarketValueUsd: 9_000,
          valuationConfidence: 'INDEPENDENTLY_APPRAISED' as const,
          lastAppraisedAt: 1_800_000_000_000,
          usefulLifeDays: 2_190,
          lastDepreciatedDay: 1,
          conditionPct: 100,
          lifecycleStatus: 'IN_SERVICE' as const,
          acquiredAt: 1_800_000_000_000,
          maintenanceCostUsd: 250,
          defaultMonthlyContractUsd: 225,
          defaultContractKind: 'RENTAL' as const,
          counterpartyName: 'Fleet Pool',
          encumbranceUsd: 1_000,
          ownershipTitle: {
            titleId: 't1',
            assetId: 'deed-pers-frac',
            registeredOwnerId: 'player:personal',
            registeredOwnerType: 'PERSON' as const,
            interestKind: 'FRACTIONAL_OWNERSHIP' as const,
            interestPercent: 50,
            effectiveFrom: '2027-01-01T00:00:00.000Z',
            effectiveTo: null,
            evidenceReference: 'tx-1',
            verificationStatus: 'VERIFIED' as const,
          },
        },
      },
      contracts: {},
      listings: {},
      transactions: [],
      snapshots: [],
      lastProcessedDay: 1,
      processedIdempotencyKeys: {},
    },
  };

  const feed = buildVerifiedAssetEmpireLeaderboardFeed(stateWithDeeds);
  assert.ok(feed);
  const personalProj = projectAssetEmpireLeaderboardView({
    state: stateWithDeeds,
    feed,
    category: 'global-asset-owners',
    period: 'all-time',
    entityScope: 'PERSONAL',
  });
  assert.equal(personalProj.status, 'LIVE_VERIFIED');
  assert.equal(personalProj.myPosition?.totalAssetValueUsd, 9_000);
  assert.equal(personalProj.myPosition?.netAssetEquityUsd, 8_000);
});

