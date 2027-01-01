import test from 'node:test';
import assert from 'node:assert/strict';
import { fromNumber, toNumberClamped, ZERO } from './bigNum';
import {
  advanceAssetDepreciation,
  applyAssetMaintenance,
  calculateAssetBookValue,
  calculateAssetDepreciationPerPeriod,
  calculateInvestmentAppraisal,
  calculateInvestmentCost,
  disposeAsset,
  evaluateInvestmentReadiness,
  transitionInvestmentStatus,
  type AssetLifecycleRecord,
  type InvestmentReadinessEvidence,
} from './capitalInvestment';
import { buildEconomicShadowSnapshot } from './economicShadow';
import { postCapitalInvestmentJournal, getJournalIntegrity } from './regulatory/accounting';
import { createInitialCorporateRegistryState, deserializeCorporateRegistryState, serializeCorporateRegistryState } from './regulatory/registry';
import { createInitialState } from './gameEngine';
import { deserializeAndMigrateState, serializeState } from './saveManager';

test('investment cost breakdown separates CAPEX, contingency and initial working capital', () => {
  const result = calculateInvestmentCost({
    currency: 'CRD',
    items: [
      { id: 'land', category: 'LAND', description: 'Land', amount: fromNumber(1000) },
      { id: 'equipment', category: 'EQUIPMENT', description: 'Equipment', amount: fromNumber(2000) },
    ],
    contingencyPct: 10,
    initialWorkingCapital: fromNumber(500),
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(toNumberClamped(result.breakdown.directCapex), 3000);
  assert.equal(toNumberClamped(result.breakdown.contingencyCost), 300);
  assert.equal(toNumberClamped(result.breakdown.totalCapex), 3300);
  assert.equal(toNumberClamped(result.breakdown.initialWorkingCapital), 500);
  assert.equal(toNumberClamped(result.breakdown.totalFundingRequired), 3800);
});

test('invalid investment cost lines and contingency inputs fail closed', () => {
  const result = calculateInvestmentCost({
    currency: 'CRD',
    items: [{ id: 'bad', category: 'EQUIPMENT', description: 'Bad cost', amount: fromNumber(-10) }],
    contingencyPct: 150,
    initialWorkingCapital: ZERO,
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.ok(result.errors.length >= 2);
});

test('investment readiness requires evidence across all eight dimensions', () => {
  const allPass: InvestmentReadinessEvidence[] = [
    'FINANCIAL', 'TECHNICAL', 'WORKFORCE', 'RESOURCES',
    'INFRASTRUCTURE', 'MARKET', 'REGULATORY', 'OPERATIONAL',
  ].map((dimension) => ({
    dimension: dimension as InvestmentReadinessEvidence['dimension'],
    status: 'PASS',
    evidence: ['Verified test evidence'],
  }));
  assert.equal(evaluateInvestmentReadiness(allPass).status, 'INVESTMENT_READY');

  const incomplete = evaluateInvestmentReadiness(allPass.slice(0, 6));
  assert.equal(incomplete.status, 'REVIEW_REQUIRED');
  assert.ok(incomplete.missingEvidence.includes('REGULATORY'));
});

test('investment lifecycle rejects skipping from discovered to operational or out of retirement', () => {
  const accepted = transitionInvestmentStatus('DISCOVERED', 'FEASIBILITY_ASSESSED');
  assert.equal(accepted.ok, true);
  const skipped = transitionInvestmentStatus('DISCOVERED', 'OPERATIONAL');
  assert.equal(skipped.ok, false);
  assert.equal(skipped.status, 'DISCOVERED');
  const retired = transitionInvestmentStatus('RETIRED', 'OPERATIONAL');
  assert.equal(retired.ok, false);
});

test('investment appraisal calculates NPV, ROI, payback, IRR and probability-weighted NPV', () => {
  const result = calculateInvestmentAppraisal({
    initialInvestment: fromNumber(1000),
    periods: [
      {
        period: 1,
        incrementalRevenue: fromNumber(600),
        incrementalOperatingCost: ZERO,
        maintenanceCost: ZERO,
        taxes: ZERO,
        changeInWorkingCapital: ZERO,
        otherCashFlow: ZERO,
      },
      {
        period: 2,
        incrementalRevenue: fromNumber(600),
        incrementalOperatingCost: ZERO,
        maintenanceCost: ZERO,
        taxes: ZERO,
        changeInWorkingCapital: ZERO,
        otherCashFlow: ZERO,
      },
    ],
    residualValue: ZERO,
    workingCapitalRecovery: ZERO,
    discountRatePct: 10,
    successProbabilityPct: 50,
    failureRecoveryValue: ZERO,
  });

  assert.ok(Math.abs(toNumberClamped(result.netPresentValue) - 41.322314) < 0.001);
  assert.ok(Math.abs((result.roiPct ?? 0) - 20) < 0.001);
  assert.ok(Math.abs((result.paybackPeriods ?? 0) - (5 / 3)) < 0.001);
  assert.ok(Math.abs((result.irrPct ?? 0) - 13.066) < 0.02);
  assert.equal(result.irrStatus, 'ESTIMATED');
  assert.ok(toNumberClamped(result.riskAdjustedNpv) < 0);
});

test('multiple cash-flow sign changes do not report a misleading single IRR', () => {
  const result = calculateInvestmentAppraisal({
    initialInvestment: fromNumber(1000),
    periods: [
      {
        period: 1,
        incrementalRevenue: fromNumber(1500),
        incrementalOperatingCost: ZERO,
        maintenanceCost: ZERO,
        taxes: ZERO,
        changeInWorkingCapital: ZERO,
        otherCashFlow: ZERO,
      },
      {
        period: 2,
        incrementalRevenue: ZERO,
        incrementalOperatingCost: fromNumber(700),
        maintenanceCost: ZERO,
        taxes: ZERO,
        changeInWorkingCapital: ZERO,
        otherCashFlow: ZERO,
      },
    ],
    residualValue: ZERO,
    workingCapitalRecovery: ZERO,
    discountRatePct: 10,
  });
  assert.equal(result.irrPct, null);
  assert.equal(result.irrStatus, 'MULTIPLE_SIGN_CHANGES');
});

function createAsset(): AssetLifecycleRecord {
  return {
    id: 'asset-01',
    investmentId: 'project-01',
    ownerEntityId: 'entity-01',
    assetClass: 'production-equipment',
    currency: 'CRD',
    capitalizedCost: fromNumber(10000),
    fairMarketValue: fromNumber(8000),
    fairMarketValueStatus: 'MODEL_ESTIMATE',
    residualValue: fromNumber(1000),
    usefulLifePeriods: 9,
    elapsedUsefulLifePeriods: 0,
    accumulatedDepreciation: ZERO,
    accumulatedImpairment: ZERO,
    maintenanceCostPerPeriod: fromNumber(50),
    cumulativeMaintenanceSpend: ZERO,
    replacementCost: fromNumber(12000),
    conditionPct: 60,
    capacityPerPeriod: fromNumber(100),
    availabilityPct: 95,
    status: 'IN_SERVICE',
  };
}

test('asset lifecycle depreciates straight-line without depreciating below residual value', () => {
  const asset = createAsset();
  assert.equal(toNumberClamped(calculateAssetDepreciationPerPeriod(asset)), 1000);
  const advanced = advanceAssetDepreciation(asset, 4);
  assert.equal(advanced.ok, true);
  assert.equal(advanced.asset.elapsedUsefulLifePeriods, 4);
  assert.equal(toNumberClamped(advanced.asset.accumulatedDepreciation), 4000);
  assert.ok(Math.abs(toNumberClamped(calculateAssetBookValue(advanced.asset)) - 6000) < 1e-8);

  const fullyDepreciated = advanceAssetDepreciation(asset, 20);
  assert.equal(fullyDepreciated.asset.elapsedUsefulLifePeriods, 9);
  assert.equal(toNumberClamped(calculateAssetBookValue(fullyDepreciated.asset)), 1000);
});

test('asset maintenance is tracked and disposal calculates gain or loss against carrying value', () => {
  const maintained = applyAssetMaintenance(createAsset(), 20, fromNumber(500));
  assert.equal(maintained.ok, true);
  assert.equal(maintained.asset.conditionPct, 80);
  assert.equal(toNumberClamped(maintained.asset.cumulativeMaintenanceSpend), 500);

  const depreciated = advanceAssetDepreciation(maintained.asset, 4).asset;
  const disposed = disposeAsset(depreciated, fromNumber(5000));
  assert.equal(disposed.ok, true);
  assert.equal(disposed.asset.status, 'DISPOSED');
  assert.ok(Math.abs(toNumberClamped(disposed.bookValue) - 6000) < 1e-8);
  assert.ok(Math.abs(toNumberClamped(disposed.gainOrLoss) + 1000) < 1e-8);
});


test('CAPEX posting creates a balanced journal and persistent unassessed asset exactly once', () => {
  const registry = createInitialCorporateRegistryState(1_000);
  const input = {
    transactionId: 'capex:test:001',
    entityId: 'player-parent-entity',
    description: 'Test branch construction',
    postedAt: 2_000,
    currency: 'USD',
    amount: fromNumber(2500),
    investmentType: 'BRANCH_EXPANSION' as const,
    costCategory: 'CONSTRUCTION' as const,
    assetClass: 'BUSINESS_BRANCH',
    acquiredAtPeriod: '2026-12-25',
    capacityPerPeriod: fromNumber(40),
  };
  const posted = postCapitalInvestmentJournal(registry, input);
  assert.equal(posted.ok, true, posted.message);
  assert.equal(posted.registry.capitalAssets.length, 1);
  assert.equal(toNumberClamped(posted.registry.capitalAssets[0].capitalizedCost), 2500);
  assert.equal(posted.registry.capitalAssets[0].fairMarketValueStatus, 'UNASSESSED');
  assert.equal(posted.registry.capitalAssets[0].usefulLifePeriods, null);
  assert.equal(toNumberClamped(calculateAssetDepreciationPerPeriod(posted.registry.capitalAssets[0])), 0);
  assert.deepEqual(getJournalIntegrity(posted.registry).invalidEntries, []);

  const duplicate = postCapitalInvestmentJournal(posted.registry, input);
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.registry, posted.registry);

  const serialized = serializeCorporateRegistryState(posted.registry);
  const restored = deserializeCorporateRegistryState(serialized, 3_000);
  assert.equal(restored.capitalAssets.length, 1);
  assert.equal(restored.capitalAssets[0].sourceTransactionId, input.transactionId);
  assert.equal(toNumberClamped(restored.capitalAssets[0].capitalizedCost), 2500);

  const initial = createInitialState(1_000);
  const stateWithAsset = { ...initial, corporateRegistry: posted.registry };
  const save = serializeState(stateWithAsset);
  const roundTrip = deserializeAndMigrateState(save);
  assert.ok(roundTrip);
  assert.equal(roundTrip.corporateRegistry.capitalAssets.length, 1);
  assert.equal(toNumberClamped(roundTrip.corporateRegistry.capitalAssets[0].capitalizedCost), 2500);

  assert.ok(save.corporateRegistry);
  const legacyRegistry = { ...save.corporateRegistry };
  delete legacyRegistry.capitalAssets;
  const legacySave = { ...save, corporateRegistry: legacyRegistry };
  const restoredLegacy = deserializeAndMigrateState(legacySave);
  assert.ok(restoredLegacy);
  assert.equal(restoredLegacy.corporateRegistry.capitalAssets.length, 0);
});

test('legacy Shadow Mode builds acquisition and upgrade candidates without mutating the game save', () => {
  const state = createInitialState();
  const originalCash = state.cash;
  const snapshot = buildEconomicShadowSnapshot(state, 123456);

  assert.equal(snapshot.mode, 'SHADOW_ONLY');
  assert.equal(snapshot.doesMutateGameState, false);
  assert.equal(snapshot.generatedAt, 123456);
  assert.equal(snapshot.priceRegistry.mode, 'SHADOW_ONLY');
  assert.equal(snapshot.sourceCurrency, 'MIXED');
  assert.equal(snapshot.valuationCurrency, 'USD');
  assert.equal(snapshot.businessValuationRegistry.businessCount, 92);
  assert.equal(snapshot.assetCatalog.length, 209);
  assert.equal(snapshot.assetCatalog.filter((item) => item.category === 'BUSINESS_ACQUISITION').length, 92);
  assert.ok(snapshot.capitalCandidates.some((candidate) => candidate.id === 'acquisition:restaurant'));
  assert.equal(state.cash, originalCash);
  assert.equal(state.upgrades.length, 0);
  assert.equal(state.expansions.length, 0);
});
