import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber } from '../engine/bigNum';
import { computeEconomy } from '../engine/economy';
import { getSupplyChainPortfolioRatios } from '../engine/supplyChain';
import { createInitialState } from '../engine/gameEngine';
import { NAVIGATION_ITEMS } from '../navigation/registry';
import {
  IVX_ASSET_CATALOG,
  IVX_SCENE_REGISTRY,
  IVX_MODULE_EXPERIENCES,
  buildModuleSnapshot,
  buildOperationsSnapshot,
  clampVisualLevel,
  resolveIvxAiContext,
  resolveIvxCapabilities,
} from './index';

test('IVX scene registry covers all 30 canonical navigation modules', () => {
  assert.equal(NAVIGATION_ITEMS.length, 30);
  assert.ok(IVX_SCENE_REGISTRY.inventory);
  assert.ok(IVX_SCENE_REGISTRY.banking.supportedInteractions.includes('Open Simulated Account'));
  assert.equal(IVX_SCENE_REGISTRY.shop.assetKey, null);
  assert.equal(IVX_SCENE_REGISTRY.shop.title, 'Founder Marketplace & Personal Commerce');
  assert.equal(IVX_SCENE_REGISTRY.inbox.title, 'Executive Mail & Contacts');
  assert.equal(IVX_SCENE_REGISTRY.gifts.title, 'Beyond Vigintillion Gift');
  assert.equal(IVX_SCENE_REGISTRY['global-corporate'].title, 'Global Corporate Universe');
  assert.equal(IVX_MODULE_EXPERIENCES.shop.environment, 'Founder Marketplace');
  for (const item of NAVIGATION_ITEMS) {
    const contract = IVX_SCENE_REGISTRY[item.id];
    assert.ok(contract, `Missing IVX contract for module "${item.id}"`);
    assert.equal(contract.moduleId, item.id);
    assert.ok(contract.primaryVisual.length > 0);
    assert.ok(contract.fallbackVisual.length > 0);
    assert.ok(contract.domainSources.length > 0);
    assert.ok(contract.dataGaps.length > 0);
    if (contract.assetKey) {
      assert.ok(
        IVX_ASSET_CATALOG[contract.assetKey],
        `Unknown assetKey "${contract.assetKey}" referenced by "${item.id}"`
      );
    }
  }
  assert.equal(IVX_SCENE_REGISTRY.operations.pilot, true);
  assert.equal(IVX_SCENE_REGISTRY.settings.defaultLevel, 'V0');
});

test('IVX environment presentation covers every scene contract without reusing a generic office scene for Career or Freelance', () => {
  for (const moduleId of Object.keys(IVX_SCENE_REGISTRY) as Array<keyof typeof IVX_SCENE_REGISTRY>) {
    const experience = IVX_MODULE_EXPERIENCES[moduleId];
    assert.ok(experience.environment.length > 0, `Missing environment label for "${moduleId}"`);
    assert.ok(experience.description.length > 0, `Missing environment description for "${moduleId}"`);
  }
  assert.equal(IVX_SCENE_REGISTRY.career.assetKey, null);
  assert.equal(IVX_SCENE_REGISTRY.freelance.assetKey, null);
  assert.match(IVX_MODULE_EXPERIENCES.career.environment, /TWENTY 8/);
  assert.match(IVX_MODULE_EXPERIENCES.freelance.environment, /Project Studio/);
});

test('IVX capability resolver enforces safe fallbacks for performance and reduced motion', () => {
  const perfProfile = resolveIvxCapabilities({
    themeMode: 'amoled',
    animationQuality: 'high',
    performanceMode: true,
  });
  assert.equal(perfProfile.maxAllowedLevel, 'V1');
  assert.equal(perfProfile.effectiveMode, 'schematic');
  assert.equal(perfProfile.allowAmbientMotion, false);
  assert.equal(perfProfile.allowRichImagery, false);
  assert.equal(clampVisualLevel('V3', perfProfile.maxAllowedLevel), 'V1');

  const reducedProfile = resolveIvxCapabilities(
    {
      themeMode: 'amoled',
      animationQuality: 'high',
      performanceMode: false,
    },
    true
  );
  assert.equal(reducedProfile.maxAllowedLevel, 'V2');
  assert.equal(reducedProfile.effectiveMode, 'interactive');
  assert.equal(reducedProfile.allowAmbientMotion, false);
  assert.equal(reducedProfile.allowRichImagery, true);

  const stdProfile = resolveIvxCapabilities({
    themeMode: 'amoled',
    animationQuality: 'high',
    performanceMode: false,
  });
  assert.equal(stdProfile.maxAllowedLevel, 'V3');
  assert.equal(stdProfile.allowAmbientMotion, true);
});


test('Operations fulfillment and stage ratios use chain-local demand, not production totals', () => {
  const base = createInitialState(1000);
  const retailState = {
    ...base,
    businesses: {
      supermarket: { owned: 1, level: 1, branches: 1 },
    },
    supplyChain: {
      ...base.supplyChain,
      food_staples: {
        ...base.supplyChain.food_staples,
        retailInventory: fromNumber(100),
      },
    },
  };
  const retailEconomy = computeEconomy(retailState);
  const portfolio = getSupplyChainPortfolioRatios(retailEconomy.supplyChains);
  assert.equal(portfolio.activeChainCount, 1);
  assert.equal(portfolio.demandDrivenChainCount, 1);
  assert.equal(portfolio.productionCoverageRatio, 0);
  assert.equal(portfolio.dispatchCoverageRatio, 1);
  assert.equal(portfolio.demandFulfillmentRatio, 1);

  const mixedUnitMetrics = {
    ...retailEconomy.supplyChains,
    energy_compute: {
      ...retailEconomy.supplyChains.energy_compute,
      active: true,
      customerDemandPerSec: fromNumber(100),
      salesVolumePerSec: fromNumber(50),
    },
  };
  const mixedUnitPortfolio = getSupplyChainPortfolioRatios(mixedUnitMetrics);
  assert.equal(mixedUnitPortfolio.demandFulfillmentRatio, 0.75);

  const snapshot = buildOperationsSnapshot(retailState, retailEconomy);
  const productionStage = snapshot.stages?.find((stage) => stage.id === 'production');
  const retailStage = snapshot.stages?.find((stage) => stage.id === 'retail');
  assert.equal(productionStage?.tone, 'warning');
  assert.match(productionStage?.note ?? '', /production does not cover demand/i);
  assert.equal(retailStage?.utilizationRatio, 1);

  const producerOnlyState = {
    ...base,
    cash: fromNumber(100_000),
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
    },
  };
  const producerOnlyEconomy = computeEconomy(producerOnlyState);
  const producerOnlySnapshot = buildOperationsSnapshot(
    producerOnlyState,
    producerOnlyEconomy,
    'food_staples'
  );
  const foodChain = producerOnlySnapshot.chains?.find((chain) => chain.id === 'food_staples');
  assert.equal(foodChain?.canOrder, false);
});

test('IVX adapters and context resolver never mutate GameState or fabricate live tracking data', () => {
  const state = createInitialState();
  const beforeJson = JSON.stringify(state);
  const economy = computeEconomy(state);

  const opsSnap = buildOperationsSnapshot(state, economy, null, 'logistics');
  assert.equal(opsSnap.moduleId, 'operations');
  assert.equal(opsSnap.stages?.length, 6);
  assert.equal(opsSnap.stages?.[0]?.id, 'procurement');
  assert.equal(opsSnap.stages?.[0]?.index, '01');
  assert.match(opsSnap.stages?.[2]?.subtitle ?? '', /^Inventory value · \d+% full$/);
  assert.match(opsSnap.stages?.[4]?.subtitle ?? '', /^Units sold · \d+% of demand$/);
  assert.equal(opsSnap.stages?.[5]?.title, 'Gross Revenue');
  assert.ok((opsSnap.chains?.length ?? 0) >= 8);
  assert.equal(opsSnap.selectedEntity?.kind, 'stage');
  assert.equal(opsSnap.selectedEntity?.id, 'logistics');

  // Honest data gap check: must clearly declare missing container/GPS/ETA telemetry.
  const combinedGaps = opsSnap.missingData.join(' ').toLowerCase();
  assert.ok(combinedGaps.includes('container'));
  assert.ok(combinedGaps.includes('gps'));

  const aiCtx = resolveIvxAiContext(state, economy, opsSnap);
  assert.equal(aiCtx.moduleId, 'operations');
  assert.ok(aiCtx.facts.length >= 4);
  assert.ok(aiCtx.calculations.length >= 2);
  assert.ok(aiCtx.assumptions.length >= 1);
  assert.ok(aiCtx.missingData.length >= 1);
  assert.ok(aiCtx.disclaimer.toLowerCase().includes('deterministic'));

  const dashSnap = buildModuleSnapshot('dashboard', state, economy);
  assert.equal(dashSnap.moduleId, 'dashboard');
  assert.ok(dashSnap.metrics.length >= 3);
  assert.equal(dashSnap.selectedEntity, null);
  assert.match(dashSnap.worldTimeLabel, /^Day \d+ · \d{2}:\d{2}$/);

  const careerSnap = buildModuleSnapshot('career', state, economy);
  assert.equal(careerSnap.metrics[0]?.id, 'career-savings');
  assert.match(careerSnap.dataHonestyNotice, /Personal Savings/i);

  const bankingSnap = buildModuleSnapshot('banking', state, economy);
  assert.equal(bankingSnap.metrics[0]?.id, 'banking-funds');
  assert.equal(bankingSnap.metrics[1]?.id, 'banking-accounts');

  const researchSnap = buildModuleSnapshot('research', state, economy);
  assert.equal(researchSnap.metrics[0]?.id, 'rd-points');
  assert.equal(researchSnap.metrics[1]?.id, 'rd-completed');

  // Strict zero-mutation invariant
  assert.equal(JSON.stringify(state), beforeJson);
});
