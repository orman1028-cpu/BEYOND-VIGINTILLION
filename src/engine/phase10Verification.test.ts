import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromNumber, gt, pow10, toNumberClamped, ZERO } from './bigNum';
import { evaluateArchetypeValuationV2 } from './archetypeValuationV2';
import {
  deriveBusinessDecisionMetrics,
  deriveCorporateReportingSummary,
} from './businessCardMetrics';
import {
  BUSINESS_ARCHITECTURE_REGISTRY,
  validateBusinessArchitectureRegistry,
} from './businessArchitectureRegistry';
import {
  BUSINESS_ARCHITECTURE_RECORDS,
  validateBusinessContracts,
} from './contracts/businessContractRegistry';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';
import {
  LEGACY_FOOD_BUCKET_ID,
  LEGACY_HEALTHCARE_BUCKET_ID,
  migrateV29PayloadToV30,
  restoreV30Candidate,
  serializeV30Candidate,
} from './migrations/migrateV29ToV30';
import {
  evaluateBoundedSynergyStack,
  evaluateFrontierSectorUnlockV2,
  evaluateLifeSciencesLegacyEntitlement,
  validateProgressionDagV2,
} from './progressionV2';
import {
  consolidateGroupStatements,
  evaluateArchetypeUnitEconomics,
} from './regulatory/unitEconomicsConsolidation';
import { SAVE_SCHEMA_VERSION, deserializeAndMigrateState, serializeState } from './saveManager';
import {
  evaluateLogisticsCapacityBreakdown,
  stepMultiStageFoodFlowV30,
  validateSupplyChainMemberships,
} from './supplyChainProductFlow';
import { evaluateBusinessWorkforceOutputV2 } from './workforceProfilesV2';

test('Phase 10 Layer 1-2: Global registry, contracts, memberships, and progression DAG pass zero-error invariants', () => {
  const archValidation = validateBusinessArchitectureRegistry();
  assert.equal(archValidation.ok, true, archValidation.errors.join('; '));
  assert.equal(archValidation.sectorCount, 15);
  assert.equal(BUSINESS_ARCHITECTURE_REGISTRY.length, 92);

  const contractValidation = validateBusinessContracts();
  assert.equal(contractValidation.ok, true, contractValidation.errors.join('; '));
  assert.equal(BUSINESS_ARCHITECTURE_RECORDS.length, 92);

  const flowReport = validateSupplyChainMemberships();
  assert.equal(flowReport.ok, true, flowReport.canonicalErrors.map((e) => e.message).join('; '));

  const dagValidation = validateProgressionDagV2();
  assert.equal(dagValidation.ok, true, dagValidation.errors.join('; '));
});

test('Phase 10 Layer 3-5: Full cross-phase food + forwarder + investment bank + consolidation integration preserves conservation & isolation', () => {
  assert.ok(SAVE_SCHEMA_VERSION >= 29);

  const base = createInitialState(1735430400000);
  const legacyV29 = {
    ...base,
    cash: pow10(15),
    businesses: {
      agri_plantation: { owned: 4, level: 2, branches: 1 },
      food_factory: { owned: 2, level: 1, branches: 1 },
      food_manufacturing: { owned: 2, level: 1, branches: 1 },
      bakery: { owned: 1, level: 1, branches: 1 },
      freight_forwarder: { owned: 3, level: 2, branches: 1 },
      global_financial_corp: { owned: 1, level: 1, branches: 1 },
      biotechnology: { owned: 1, level: 1, branches: 1 },
    },
    supplyChain: {
      ...base.supplyChain,
      food_staples: {
        ...base.supplyChain.food_staples,
        warehouseInventory: fromNumber(250),
        retailInventory: fromNumber(80),
        warehousePaidUnits: fromNumber(200),
        retailPaidUnits: fromNumber(80),
        warehousePrepaidCostBasis: fromNumber(1000),
        retailPrepaidCostBasis: fromNumber(400),
        storageTier: 2,
        cumulativeProduced: fromNumber(500),
        cumulativeSold: fromNumber(170),
      },
      healthcare_pharma: {
        ...base.supplyChain.healthcare_pharma,
        warehouseInventory: fromNumber(90),
        retailInventory: fromNumber(20),
        warehousePaidUnits: fromNumber(90),
        retailPaidUnits: fromNumber(20),
        warehousePrepaidCostBasis: fromNumber(900),
        retailPrepaidCostBasis: fromNumber(200),
        storageTier: 1,
        cumulativeProduced: fromNumber(120),
        cumulativeSold: fromNumber(30),
      },
    },
  };

  // 1. Migrate genuine v29 -> v30, round-trip v30 serialization & verify rollback envelope to v29
  const rawV29 = JSON.stringify({ ...serializeState(legacyV29), schemaVersion: 29 });
  const migResult = migrateV29PayloadToV30(rawV29, { timestampMs: 1735430400000 });
  assert.equal(migResult.ok, true);
  if (!migResult.ok) return;

  const v30Json = serializeV30Candidate(migResult.candidate);
  const restoredV30 = restoreV30Candidate(v30Json);
  assert.ok(restoredV30 !== null);
  assert.equal(restoredV30.schemaVersion, 30);

  const rawRecovery = JSON.parse(migResult.recoveryPayloadV29) as { schemaVersion?: number };
  assert.equal(rawRecovery.schemaVersion, 29);
  const rolledBack = deserializeAndMigrateState(rawRecovery);
  assert.ok(rolledBack !== null);
  assert.equal(rolledBack.schemaVersion, SAVE_SCHEMA_VERSION);

  // 2. Step multi-stage food flow across 3 ticks; legacy buckets untouched & frontier inventory stays zero
  let flowState = migResult.candidate.supplyFlowV30;
  for (let t = 0; t < 3; t += 1) {
    const step = stepMultiStageFoodFlowV30(legacyV29, flowState, 1);
    assert.equal(step.legacyFoodUntouched, true);
    assert.equal(step.legacyHealthcareUntouched, true);
    assert.equal(step.frontierRemainsZeroInventory, true);
    assert.equal(gt(flowState.products[LEGACY_FOOD_BUCKET_ID].warehouseUnits, ZERO), true);
    assert.equal(gt(flowState.products[LEGACY_HEALTHCARE_BUCKET_ID].warehouseUnits, ZERO), true);
    assert.equal(toNumberClamped(step.nextFlowState.products.frontier_biomedical.warehouseUnits), 0);
    flowState = step.nextFlowState;
  }
  assert.equal(gt(flowState.products.raw_agri_commodities.cumulativeProduced, ZERO), true);

  // 3. Forwarder coordination without owned/contracted physical carriers adds 0 physical dispatch lift
  const carrierBreakdown = evaluateLogisticsCapacityBreakdown(
    legacyV29,
    'test_forwarder_only',
    ['trucking_company'],
    ['freight_forwarder'],
    0
  );
  assert.equal(carrierBreakdown.ownedCarrierCapacityPerSec, 0);
  assert.equal(carrierBreakdown.effectiveDispatchCapacityPerSec, 0);
  assert.equal(carrierBreakdown.coordinationWithoutCarrierLift, true);

  // 4. ADR-001 & ADR-002 Revenue segregation
  const ffEcon = evaluateArchetypeUnitEconomics({
    businessId: 'freight_forwarder',
    freightPassThrough: 5_000_000,
    takeOrFeeRatePct: 3.5,
  });
  assert.ok(Math.abs(ffEcon.recognizedRevenue - 175_000) < 1e-6);
  assert.equal(ffEcon.freightPassThrough, 5_000_000);

  const ibNoMandate = evaluateArchetypeUnitEconomics({
    businessId: 'global_financial_corp',
    capitalMarketsPrincipal: 100_000_000,
    takeOrFeeRatePct: 2,
    hasExplicitCapitalMandate: false,
  });
  assert.equal(ibNoMandate.recognizedRevenue, 0);

  const ibMandate = evaluateArchetypeUnitEconomics({
    businessId: 'global_financial_corp',
    capitalMarketsPrincipal: 100_000_000,
    takeOrFeeRatePct: 2,
    hasExplicitCapitalMandate: true,
  });
  assert.equal(ibMandate.recognizedRevenue, 2_000_000);

  // 5. IFRS-10 consolidation eliminates internal transfer revenue & unrealized ending inventory profit
  const consolidated = consolidateGroupStatements(
    [
      {
        entityId: 'parent-farm',
        businessId: 'agri_plantation',
        externalRevenue: 500,
        externalCogs: 200,
        externalOperatingExpense: 50,
        externalReceivables: 10,
        externalPayables: 5,
        externalOperatingCashFlow: 240,
      },
      {
        entityId: 'sub-plant',
        businessId: 'food_manufacturing',
        externalRevenue: 900,
        externalCogs: 300,
        externalOperatingExpense: 100,
        externalReceivables: 20,
        externalPayables: 10,
        externalOperatingCashFlow: 480,
      },
    ],
    [
      {
        id: 'ic-1',
        sellerEntityId: 'parent-farm',
        buyerEntityId: 'sub-plant',
        productId: 'raw_agri_commodities',
        transferPriceTotal: 400,
        sellerCostBasis: 250,
        unsoldInventoryFraction: 0.5,
        settledInCash: false,
      },
    ]
  );
  assert.equal(consolidated.externalRevenueReconciles, true);
  assert.equal(consolidated.internalMarginEliminated, true);
  assert.equal(consolidated.consolidatedRevenue, 1400);
  assert.equal(consolidated.eliminations.eliminatedUnrealizedInventoryProfit, 75);

  // 6. Workforce isolation, Valuation assetBook preservation, Synergy bounds & UI reconciliation
  const wfOut = evaluateBusinessWorkforceOutputV2('freight_forwarder', 3, 1, {
    freight_coordinator: 10,
    customs_broker: 10,
  });
  assert.ok(wfOut.outputMultiplier > 0);
  assert.equal(wfOut.synergyDoubleCounted, false);

  const ibVal = evaluateArchetypeValuationV2({
    businessId: 'global_financial_corp',
    revenue: 2_000_000,
    ebitda: 900_000,
    assetBookValue: 5_000_000,
  });
  assert.ok(ibVal.values.enterpriseValue > 0);
  assert.equal(ibVal.values.assetBookValue, 5_000_000);
  assert.equal(ibVal.bookValuePreserved, true);

  const syn = evaluateBoundedSynergyStack([
    { sourceSectorId: 'healthcare', targetSectorId: 'frontier_biotech', mechanism: 'productivity', rawBonus: 0.25, label: 'Health A' },
    { sourceSectorId: 'healthcare', targetSectorId: 'frontier_biotech', mechanism: 'productivity', rawBonus: 0.25, label: 'Health B' },
  ]);
  assert.equal(syn.deduplicatedCount, 1);

  const economy = computeEconomy(legacyV29);
  const cardMetrics = deriveBusinessDecisionMetrics(legacyV29, economy, 'freight_forwarder', 1);
  assert.ok(cardMetrics);
  assert.equal(cardMetrics.hasVolumeExclusion, true);

  const corpReporting = deriveCorporateReportingSummary(legacyV29, economy);
  const reconTotal = toNumberClamped(
    add(corpReporting.standardOperatingRevenuePerSec, corpReporting.feeAndSpreadRevenuePerSec)
  );
  const expectedTotal = toNumberClamped(corpReporting.recognizedOperatingRevenuePerSec);
  assert.ok(Math.abs(reconTotal - expectedTotal) / Math.max(1, expectedTotal) < 1e-12);
});

test('Phase 10 Layer 4-5: Extreme BigNum & progression invariants stay finite and legacy-safe', () => {
  const mega = createInitialState();
  mega.cash = pow10(50);
  mega.lifetimeEarned = pow10(55);
  mega.businesses = {
    biotechnology: { owned: 100, level: 20, branches: 5 },
    global_financial_corp: { owned: 50, level: 10, branches: 2 },
  };
  const econ = computeEconomy(mega);
  assert.equal(Number.isFinite(econ.revenuePerSec.m), true);
  assert.equal(Number.isFinite(econ.revenuePerSec.e), true);
  assert.equal(gt(econ.revenuePerSec, ZERO), true);

  const lifeSci = evaluateLifeSciencesLegacyEntitlement({
    ...mega,
    businesses: { clinic: { owned: 1, level: 2, branches: 1 }, biotechnology: { owned: 1, level: 3, branches: 1 } },
    upgrades: ['corp_health_genomics'],
    management: { ...mega.management, mergedSectors: ['healthcare'] },
    essentialServices: { ...mega.essentialServices, enabled: true },
  });
  assert.equal(lifeSci.lifeSciencesCombinedLevel, 5);
  assert.equal(lifeSci.hasGenomicsUpgrade, true);
  assert.equal(lifeSci.legacyHealthcareMerged, true);
  assert.equal(lifeSci.publicEssentialHealthcareIntact, true);
  assert.equal(lifeSci.appliedOnceAcrossBothSectors, true);

  const frontierLocked = evaluateFrontierSectorUnlockV2({
    ...mega,
    businesses: { clinic: { owned: 1, level: 2, branches: 1 } },
  });
  assert.equal(frontierLocked.unlocked, false);
});
