import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromNumber, gt, pow10, toNumberClamped, ZERO } from './bigNum';
import { deriveBusinessDecisionMetrics } from './businessCardMetrics';
import { ACQUISITION_TARGETS, DEBT_FACILITIES, INVESTMENT_INSTRUMENTS } from './data/corporate';
import { EXPANSIONS } from './data/expansions';
import { BUSINESS_MAP, SECTOR_MAP } from './data/industries';
import { RESEARCH_FACILITIES, RESEARCH_NODES } from './data/research';
import { UPGRADES, UPGRADE_MAP } from './data/upgrades';
import { computeEconomy, getBusinessBranchCost, getBusinessLevelCost, validateDependencyGraph } from './economy';
import {
  buyUpgrade,
  createInitialState,
  openBusinessBranch,
  upgradeBusinessLevel,
} from './gameEngine';
import {
  buildEconomyRequirementContext,
  evaluateRequirements,
  hasUpgradeOrResearchEquivalent,
} from './requirements';
import { validateResearchDependencyGraph } from './research';
import { evaluateStrategicAdvice } from './strategicAdvisor';
import { validateProgressionDagV2 } from './progressionV2';

test('Dependency graphs and Progression DAG v2 remain valid after threshold and requirement fixes', () => {
  const dep = validateDependencyGraph();
  assert.equal(dep.valid, true, `Invalid dep refs: ${dep.invalidRefs.join('; ')}`);
  assert.equal(dep.cycles.length, 0);

  const rd = validateResearchDependencyGraph();
  assert.equal(rd.valid, true, `Invalid R&D graph: ${rd.invalidReferences.join('; ')}`);

  const v2 = validateProgressionDagV2();
  assert.equal(v2.ok, true, `Progression DAG v2 issues: ${v2.errors.join('; ')}`);
});

test('Biotechnology and Advanced Research Center unlock via Life Sciences progression without Frontier Biotech deadlock', () => {
  const bioDef = BUSINESS_MAP.biotechnology;
  const arcDef = BUSINESS_MAP.advanced_research_center;
  assert.ok(bioDef && arcDef);

  // Neither should require frontier_biotech sector_owned_count >= 4 (only 2 frontier_biotech businesses exist).
  assert.equal(
    bioDef.unlockRequirements.some((r) => r.type === 'sector_owned_count' && r.targetId === 'frontier_biotech'),
    false
  );
  assert.equal(
    arcDef.unlockRequirements.some((r) => r.type === 'sector_owned_count' && r.targetId === 'frontier_biotech'),
    false
  );

  // Seed full upstream sector DAG + Life Sciences companies so Frontier Biotech unlocks cleanly.
  let state = createInitialState();
  state = {
    ...state,
    cash: pow10(19),
    lifetimeEarned: pow10(20),
    businesses: {
      ...state.businesses,
      restaurant: { owned: 2, level: 4, branches: 1 },
      coffee_shop: { owned: 1, level: 1, branches: 1 },
      convenience_store: { owned: 1, level: 3, branches: 1 },
      supermarket: { owned: 1, level: 2, branches: 1 },
      food_factory: { owned: 1, level: 2, branches: 1 },
      textile_factory: { owned: 1, level: 2, branches: 1 },
      residential_property: { owned: 1, level: 2, branches: 1 },
      delivery_company: { owned: 1, level: 2, branches: 1 },
      warehouse: { owned: 1, level: 2, branches: 1 },
      banking: { owned: 1, level: 2, branches: 1 },
      insurance: { owned: 1, level: 2, branches: 1 },
      power_plant: { owned: 1, level: 2, branches: 1 },
      solar_energy: { owned: 1, level: 2, branches: 1 },
      software_company: { owned: 1, level: 2, branches: 1 },
      saas_platform: { owned: 1, level: 2, branches: 1 },
      aerospace_manufacturing: { owned: 1, level: 2, branches: 1 },
      clinic: { owned: 3, level: 3, branches: 1 },
      hospital: { owned: 2, level: 3, branches: 1 },
      pharmaceutical_company: { owned: 2, level: 3, branches: 1 },
      medical_laboratory: { owned: 5, level: 3, branches: 1 },
      clean_water_utility: { owned: 1, level: 1, branches: 1 },
      scientific_rd_lab: { owned: 1, level: 2, branches: 1 },
    },
  };

  const econ = computeEconomy(state);
  assert.equal(econ.sectors.frontier_biotech.unlocked, true, 'Frontier Biotech sector should unlock');
  assert.equal(econ.businesses.biotechnology.unlocked, true, 'Biotechnology should be unlockable');

  // Once biotechnology is built to 5 units / Lv 4 and Life Sciences industry level >= 15, Advanced Research Center unlocks cleanly.
  const stage2State = {
    ...state,
    businesses: {
      ...state.businesses,
      biotechnology: { owned: 5, level: 4, branches: 1 },
    },
  };
  const econ2 = computeEconomy(stage2State);
  assert.equal(econ2.businesses.advanced_research_center.unlocked, true, 'Advanced Research Center should be unlockable');
});

test('Research nodes bridge legacy previous_upgrade prerequisites without deadlocking Quantum Auto Core', () => {
  let state = createInitialState();
  state = {
    ...state,
    cash: pow10(20),
    lifetimeEarned: pow10(20),
    upgrades: ['ai_automation'],
    businesses: {
      ...state.businesses,
      restaurant: { owned: 5, level: 3, branches: 1 },
      convenience_store: { owned: 3, level: 2, branches: 1 },
      software_company: { owned: 2, level: 2, branches: 1 },
      delivery_company: { owned: 1, level: 1, branches: 1 },
      residential_property: { owned: 1, level: 1, branches: 1 },
      management_consulting: { owned: 1, level: 1, branches: 1 },
      power_plant: { owned: 1, level: 1, branches: 1 },
    },
    research: {
      ...state.research,
      completedResearch: ['core_assisted', 'core_algorithmic'],
    },
  };

  assert.equal(hasUpgradeOrResearchEquivalent(state, 'auto_executive_assistant'), true);
  assert.equal(hasUpgradeOrResearchEquivalent(state, 'auto_algorithmic_desk'), true);

  const econ = computeEconomy(state);
  const ctx = buildEconomyRequirementContext(state, econ);
  const quantumAuto = UPGRADE_MAP.auto_quantum_core;
  assert.ok(quantumAuto);
  const evalQuantum = evaluateRequirements(quantumAuto.requirements, ctx);
  assert.equal(evalQuantum.met, true, `Expected auto_quantum_core requirements met: ${JSON.stringify(evalQuantum.items)}`);

  const buyRes = buyUpgrade(state, 'auto_quantum_core');
  assert.equal(buyRes.ok, true, buyRes.message);
});

test('upgradeBusinessLevel and openBusinessBranch normalize level: 0 / branches: 0 saves instead of wasting cash', () => {
  let state = createInitialState();
  state = {
    ...state,
    cash: fromNumber(50_000_000),
    businesses: {
      ...state.businesses,
      restaurant: { owned: 2, level: 0, branches: 0 },
    },
  };

  const levelRes = upgradeBusinessLevel(state, 'restaurant');
  assert.equal(levelRes.ok, true, levelRes.message);
  assert.equal(levelRes.state.businesses.restaurant.level, 2, 'Should advance normalized Lv 1 -> Lv 2');
  assert.equal(levelRes.state.businesses.restaurant.branches, 1, 'Should normalize branch floor to 1');

  const branchRes = openBusinessBranch(levelRes.state, 'restaurant');
  assert.equal(branchRes.ok, true, branchRes.message);
  assert.equal(branchRes.state.businesses.restaurant.branches, 2, 'Should advance normalized Branch 1 -> Branch 2');

  const expectedCostSum = add(getBusinessLevelCost('restaurant', 1), getBusinessBranchCost('restaurant', 1));
  const actualSpent = fromNumber(50_000_000 - toNumberClamped(branchRes.state.cash));
  assert.ok(Math.abs(toNumberClamped(expectedCostSum) - toNumberClamped(actualSpent)) < 1);
});

test('deriveBusinessDecisionMetrics computes accurate Level and Branch ROI including over-capacity relief', () => {
  const base = createInitialState();
  // Normal scale: 5 restaurants (within capacity 10)
  const normalState = {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 5, level: 1, branches: 1 },
    },
  };
  const normalEcon = computeEconomy(normalState);
  const normalDm = deriveBusinessDecisionMetrics(normalState, normalEcon, 'restaurant', 1);
  assert.ok(normalDm);
  assert.equal(normalDm.effectiveLevel, 1);
  assert.equal(normalDm.effectiveBranches, 1);
  assert.equal(gt(normalDm.nextLevelMarginalNetPerSec, ZERO), true);
  assert.ok(normalDm.nextLevelPaybackSeconds !== null && normalDm.nextLevelPaybackSeconds > 0);
  assert.equal(gt(normalDm.nextBranchMarginalNetPerSec, ZERO), true);
  assert.ok(normalDm.nextBranchPaybackSeconds !== null && normalDm.nextBranchPaybackSeconds > 0);
  assert.ok(normalDm.nextBranchCapacityGain >= 10);

  // Over-capacity: 20 restaurants on 1 branch (capacity 10 -> 10 units throttled at 40%)
  const overCapState = {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 20, level: 1, branches: 1 },
    },
  };
  const overCapEcon = computeEconomy(overCapState);
  const overCapDm = deriveBusinessDecisionMetrics(overCapState, overCapEcon, 'restaurant', 1);
  assert.ok(overCapDm);
  // Opening a branch restores 10 throttled units from 40% to 100% + adds +22% output -> massive jump!
  assert.ok(
    toNumberClamped(overCapDm.nextBranchMarginalNetPerSec) >
      toNumberClamped(normalDm.nextBranchMarginalNetPerSec) * 3,
    'Over-capacity branch payback should reflect stranded capacity restoration'
  );
  assert.ok(
    overCapDm.nextBranchPaybackSeconds !== null &&
      normalDm.nextBranchPaybackSeconds !== null &&
      overCapDm.nextBranchPaybackSeconds < normalDm.nextBranchPaybackSeconds
  );
});

test('Calibrated early thresholds match $235K Restaurant economy and eliminate stale 10-sector copy', () => {
  const numVal = (v: number | ReturnType<typeof fromNumber>) =>
    typeof v === 'number' ? v : toNumberClamped(v);

  // Check calibrated sector unlock floors
  assert.equal(numVal(SECTOR_MAP.services.unlockRequirements[1].value), 25_000);
  assert.equal(numVal(SECTOR_MAP.retail.unlockRequirements[2].value), 50_000);
  assert.equal(numVal(SECTOR_MAP.manufacturing.unlockRequirements[2].value), 500_000);

  // Check calibrated Research Lab floor vs cost ($100K basic lab must not advertise $10K assets)
  const basicLab = RESEARCH_FACILITIES.find((f) => f.id === 'basicLab');
  assert.ok(basicLab);
  assert.ok(numVal(basicLab.requirements.minTotalAssets) >= numVal(basicLab.cost));

  // Check Core Assisted Research aligns with Executive Auto-Delegation ($45K)
  const coreAssisted = RESEARCH_NODES.find((n) => n.id === 'core_assisted');
  assert.ok(coreAssisted);
  assert.equal(numVal(coreAssisted.cashCost), 45_000);
  assert.equal(numVal(UPGRADE_MAP.auto_executive_assistant.cost), 45_000);

  // Check Corporate Finance micro floors scaled cleanly
  const corpBonds = INVESTMENT_INSTRUMENTS.find((i) => i.id === 'corporate_bonds');
  const revolver = DEBT_FACILITIES.find((d) => d.id === 'revolving_credit');
  assert.ok(corpBonds && revolver);
  const corpBondsAssetReq = corpBonds.unlockRequirements?.find((r) => r.type === 'total_assets');
  const revolverAssetReq = revolver.unlockRequirements?.find((r) => r.type === 'total_assets');
  assert.ok(corpBondsAssetReq && numVal(corpBondsAssetReq.value) >= 250_000);
  assert.ok(revolverAssetReq && numVal(revolverAssetReq.value) >= 150_000);
  assert.ok(ACQUISITION_TARGETS.length > 0);

  // Check zero stale 10-sector labels across upgrades & expansions
  const allCopy = [
    ...UPGRADES.flatMap((u) => [u.name, u.description, ...u.requirements.map((r) => r.label ?? '')]),
    ...EXPANSIONS.flatMap((e) => [e.name, e.description, ...e.requirements.map((r) => r.label ?? '')]),
  ].join(' ');
  assert.equal(/all 10 sectors|ten-sector/i.test(allCopy), false, 'Stale 10-sector text found in catalog');
});

test('StrategicAdvisor uses catalog-valued investment pricing consistently with UpgradesView', () => {
  let state = createInitialState();
  state = {
    ...state,
    cash: fromNumber(10_000),
    totalClicks: 25,
    lifetimeEarned: fromNumber(10_000),
  };
  const econ = computeEconomy(state);
  const advice = evaluateStrategicAdvice(state, econ);
  const upgradeRec = [advice.primary, ...advice.queue].find((r) => r.id === 'upgrade-click_polished_ledger');
  assert.ok(upgradeRec, 'Expected Double-Entry Ledger recommendation when $10K cash & 25 clicks');
  assert.equal(upgradeRec.metrics[0].value, '$250', 'Cost chip should reflect calibrated $250 cost');
});
