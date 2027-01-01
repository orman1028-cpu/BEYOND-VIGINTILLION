import test from 'node:test';
import assert from 'node:assert/strict';
import { add, fromNumber, fromString, eq, gt, gte, lt, mul, toNumberClamped, ZERO } from './bigNum';
import { ESSENTIAL_SERVICES } from './data/essentialServices';
import { SECTORS } from './data/industries';
import { computeEconomy } from './economy';
import {
  activateEssentialServices,
  buildAdministrationCenter,
  buildEssentialFacility,
  createInitialState,
  fundGovernmentBudget,
  performAscension,
  rehabilitateEssentialFacility,
  setEssentialServicesTaxRate,
  setEssentialServicesPopulation,
} from './gameEngine';
import {
  advanceEssentialServicesState,
  computeEssentialServicesMetrics,
  createInitialEssentialServicesState,
  getEssentialFacilityRehabilitationCost,
  getTaxPolicyEffects,
  validateEssentialServiceGraph,
  getEssentialSupplyChainFactors,
} from './essentialServices';
import { deserializeAndMigrateState, serializeState } from './saveManager';
import { advanceSupplyChains, evaluateSupplyChainMetrics } from './supplyChain';
import { computePopulationDynamics } from './population';
import { DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY } from './economicUnitPriceRegistry';
import { computeWorldEconomyMetrics, getWorldOpeningPublicReserve, WORLD_ECONOMY_POLICY } from './worldEconomy';
import { evaluateWorkforceHiring } from './workforce';
import type { EssentialServiceId, EssentialServicesState, GameState } from './types';

function makeState(
  overrides: Partial<EssentialServicesState> = {},
  facilityOverrides: Partial<Record<EssentialServiceId, number>> = {}
): GameState {
  const base = createInitialState(1_000);
  const facilities = Object.fromEntries(
    ESSENTIAL_SERVICES.map((service) => [
      service.id,
      {
        facilities: facilityOverrides[service.id] ?? 10,
        condition: 1,
        reserves: 0,
      },
    ])
  ) as EssentialServicesState['facilities'];

  return {
    ...base,
    cash: fromNumber(1_000_000_000),
    essentialServices: {
      ...createInitialEssentialServicesState(true),
      enabled: true,
      population: fromNumber(10_000),
      governmentBudget: fromNumber(1_000_000_000),
      administrationCenters: 3,
      taxRate: 0.02,
      ...overrides,
      facilities: { ...facilities, ...(overrides.facilities ?? {}) },
    },
  };
}

test('essential service dependency graph is valid and acyclic', () => {
  const graph = validateEssentialServiceGraph();
  assert.equal(graph.valid, true, [...graph.cycles, ...graph.invalidRefs].join('; '));
  assert.equal(graph.topologicalOrder.length, 12);
});

test('unbuilt services show zero reliability and full daily downtime', () => {
  const state = makeState({}, { electricity: 0 });
  const electricity = computeEssentialServicesMetrics(state).services.electricity;
  assert.equal(electricity.available, false);
  assert.equal(electricity.qualityPct, 0);
  assert.equal(electricity.reliabilityPct, 0);
  assert.equal(electricity.downtimeSecondsPerDay, 86_400);
});

test('business continuity metrics cover every catalog sector with finite bounded values', () => {
  const disabled = computeEssentialServicesMetrics(createInitialState(1_000));
  const enabled = computeEssentialServicesMetrics(makeState());

  for (const sector of SECTORS) {
    const disabledFactor = disabled.businessContinuity[sector.id];
    const enabledFactor = enabled.businessContinuity[sector.id];
    assert.equal(Number.isFinite(disabledFactor), true, sector.id + ' disabled continuity must be finite');
    assert.equal(disabledFactor, 1, sector.id + ' must remain neutral while infrastructure is disabled');
    assert.equal(Number.isFinite(enabledFactor), true, sector.id + ' enabled continuity must be finite');
    assert.ok(enabledFactor >= 0 && enabledFactor <= 1, sector.id + ' continuity must be bounded to [0, 1]');
  }
  assert.equal(Object.keys(enabled.businessContinuity).length, SECTORS.length);
});

test('settlement without electricity loses dependent water, sanitation and food output', () => {
  const state = makeState({}, { electricity: 0 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.electricity.productionPerDay, 0);
  assert.equal(metrics.services.clean_water.productionPerDay, 0);
  assert.equal(metrics.services.sanitation.productionPerDay, 0);
  assert.equal(metrics.services.food.productionPerDay, 0);
  assert.equal(metrics.services.healthcare.productionPerDay, 0);
});

test('insufficient clean water constrains downstream food production', () => {
  const state = makeState({ population: fromNumber(100_000) }, { clean_water: 1 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.ok(metrics.services.clean_water.coveragePct < 100);
  assert.equal(metrics.services.food.productionPerDay, 0);
  assert.ok(metrics.services.clean_water.unmetDemandPerDay > 0);
});

test('population demand above food capacity produces a measurable shortage and lowers growth toward decline', () => {
  const baseline = computeEssentialServicesMetrics(makeState({ population: fromNumber(100_000) }));
  const foodShortage = computeEssentialServicesMetrics(makeState({ population: fromNumber(100_000) }, { food: 1 }));
  const severeCollapse = computeEssentialServicesMetrics(
    makeState({ population: fromNumber(100_000) }, { electricity: 0, clean_water: 0, food: 0, housing: 0, healthcare: 0 })
  );
  assert.ok(foodShortage.services.food.unmetDemandPerDay > 0);
  assert.ok(foodShortage.services.food.populationCoveragePct < 100);
  assert.ok(lt(foodShortage.populationGrowthPerDay, baseline.populationGrowthPerDay));
  assert.ok(lt(severeCollapse.populationGrowthPerDay, ZERO));
});

test('housing capacity below population demand is reported as unmet shelter demand', () => {
  const state = makeState({ population: fromNumber(50_000) }, { housing: 1 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.ok(metrics.services.housing.unmetDemandPerDay > 0);
  assert.ok(metrics.services.housing.coveragePct < 100);
});

test('inadequate healthcare and education facilities report unmet public-service demand', () => {
  const state = makeState({ population: fromNumber(100_000) }, { healthcare: 1, education: 1 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.ok(metrics.services.healthcare.unmetDemandPerDay > 0);
  assert.ok(metrics.services.education.unmetDemandPerDay > 0);
});

test('transport failure disrupts logistics through its declared dependency', () => {
  const state = makeState({}, { transportation: 0 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.transportation.productionPerDay, 0);
  assert.equal(metrics.services.logistics.productionPerDay, 0);
});

test('telecommunications interruption constrains finance and emergency response', () => {
  const state = makeState({}, { communications: 0 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.financial_services.productionPerDay, 0);
  assert.equal(metrics.services.public_safety.productionPerDay, 0);
});

test('sanitation shortage constrains housing availability', () => {
  const state = makeState({}, { sanitation: 0 });
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.housing.productionPerDay, 0);
});

test('critical facilities receive upstream utility inputs before lower-priority services', () => {
  const state = makeState(
    { population: fromNumber(0) },
    { electricity: 1, healthcare: 20, housing: 80, education: 80, financial_services: 80 }
  );
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.healthcare.def.priority, 1);
  assert.equal(metrics.services.housing.def.priority, 2);
  assert.equal(metrics.services.financial_services.def.priority, 3);
  assert.ok(
    metrics.services.healthcare.dependencyCoveragePct >
    metrics.services.housing.dependencyCoveragePct
  );
  assert.ok(
    metrics.services.housing.dependencyCoveragePct >=
    metrics.services.financial_services.dependencyCoveragePct
  );
});

test('public services are restricted when the public budget cannot fund operations', () => {
  const state = makeState({ governmentBudget: ZERO });
  const metrics = computeEssentialServicesMetrics(state);
  assert.equal(metrics.services.clean_water.fundingPct, 0);
  assert.equal(metrics.services.healthcare.productionPerDay, 0);
  assert.equal(metrics.services.education.productionPerDay, 0);
  assert.ok(metrics.publicOperatingCostPerSec.m > 0);
  const afterOneDay = advanceEssentialServicesState(state, metrics, 86_400);
  assert.ok(afterOneDay.facilities.clean_water.condition < state.essentialServices.facilities.clean_water.condition);
  assert.equal(toNumberClamped(afterOneDay.governmentBudget), 0);
});

test('production is reduced by explicit distribution losses before household supply', () => {
  const state = makeState({ population: fromNumber(1_000) });
  const metrics = computeEssentialServicesMetrics(state);
  const electricity = metrics.services.electricity;
  assert.ok(electricity.distributionLossesPerDay > 0);
  assert.ok(electricity.supplyPerDay < electricity.productionPerDay);
  assert.equal(electricity.distributionLossesPerDay, electricity.productionPerDay * (electricity.def.distributionLossPct / 100));
});

test('surplus food production accumulates a bounded reserve deterministically', () => {
  const state = makeState({ population: fromNumber(1_000) });
  const metrics = computeEssentialServicesMetrics(state);
  assert.ok(metrics.services.food.productionPerDay > metrics.services.food.consumptionPerDay);
  const next = advanceEssentialServicesState(state, metrics, 86_400);
  assert.ok(next.facilities.food.reserves > 0);
  assert.ok(next.facilities.food.reserves <= metrics.services.food.reserveCapacity);
});

test('simultaneous infrastructure disruptions are deterministic and proportional', () => {
  const state = makeState(
    { population: fromNumber(60_000), governmentBudget: fromNumber(20_000) },
    { electricity: 0, clean_water: 1, transportation: 0, communications: 0, sanitation: 0 }
  );
  const first = computeEssentialServicesMetrics(state);
  const second = computeEssentialServicesMetrics(state);
  assert.deepEqual(first.services, second.services);
  assert.equal(first.welfarePct, second.welfarePct);
  assert.ok(first.services.food.coveragePct <= first.services.electricity.coveragePct);
  assert.ok(first.services.healthcare.productionPerDay <= first.services.healthcare.capacityPerDay);
});

test('business continuity is throttled by actual sector service coverage', () => {
  const state = {
    ...makeState({}, { electricity: 0 }),
    businesses: { food_factory: { owned: 2, level: 1, branches: 1 } },
  };
  const metrics = computeEssentialServicesMetrics(state);
  const economy = computeEconomy(state);
  assert.equal(metrics.businessContinuity.food, 0);
  assert.equal(economy.businesses.food_factory.revenuePerSec.m, 0);
});

test('public opening reserve covers both NPC baseline and previously built public facilities', () => {
  const initial = createInitialState(1_000);
  const prebuilt = {
    ...initial,
    essentialServices: {
      ...initial.essentialServices,
      facilities: {
        ...initial.essentialServices.facilities,
        clean_water: { facilities: 3, condition: 1, reserves: 0 },
      },
    },
  };
  const activated = activateEssentialServices(prebuilt);
  assert.equal(activated.ok, true);
  const expectedReserve = getWorldOpeningPublicReserve(
    activated.state.essentialServices.baselineFacilities!,
    activated.state.essentialServices.administrationCenters,
    activated.state.essentialServices.facilities
  );
  assert.equal(eq(activated.state.essentialServices.governmentBudget, expectedReserve), true);
});

test('NPC macro flows reconcile household income, savings and fiscal receipts', () => {
  const metrics = computeWorldEconomyMetrics(fromNumber(10_000), 100);
  assert.ok(gt(metrics.gdpPerDay, ZERO));
  assert.equal(
    eq(
      metrics.householdGrossIncomePerDay,
      add(metrics.householdDisposableIncomePerDay, metrics.householdDirectTaxPerDay)
    ),
    true
  );
  assert.equal(
    eq(
      metrics.householdDisposableIncomePerDay,
      add(metrics.householdConsumptionPerDay, metrics.householdSavingsPerDay)
    ),
    true
  );
  assert.equal(
    eq(
      metrics.householdConsumptionPerDay,
      add(metrics.householdConsumptionNetOfTaxPerDay, metrics.indirectTaxPerDay)
    ),
    true
  );
  assert.equal(
    eq(
      metrics.businessOperatingSurplusPerDay,
      add(metrics.businessDisposableSurplusPerDay, metrics.businessTaxPerDay)
    ),
    true
  );
  assert.equal(
    Math.round(metrics.taxToGdpPct * 1000) / 1000,
    Math.round((WORLD_ECONOMY_POLICY.householdDirectTaxShareOfGdp
      + WORLD_ECONOMY_POLICY.businessTaxShareOfGdp
      + WORLD_ECONOMY_POLICY.otherTaxShareOfGdp) * 1000) / 1000
  );
  const severeStress = computeWorldEconomyMetrics(fromNumber(10_000), 0);
  assert.ok(gt(severeStress.gdpPerDay, ZERO));
  assert.ok(gt(severeStress.householdDemandIndex, ZERO));
  assert.ok(lt(severeStress.householdDemandIndex, metrics.householdDemandIndex));
  assert.ok(metrics.lifeExpectancyYears > 70);
  assert.ok(severeStress.lifeExpectancyYears > WORLD_ECONOMY_POLICY.prestonCurveFloorYears);
  assert.ok(severeStress.lifeExpectancyYears < metrics.lifeExpectancyYears);
});

test('activation bootstraps NPC infrastructure and a self-funding public reserve', () => {
  const initial = createInitialState(1_000);
  const activated = activateEssentialServices(initial);
  assert.equal(activated.ok, true);
  const metrics = computeEssentialServicesMetrics(activated.state);

  for (const service of ESSENTIAL_SERVICES) {
    assert.ok(metrics.services[service.id].facilities >= 1, service.id + ' has no NPC baseline capacity');
    assert.equal(metrics.services[service.id].playerFacilities, 0);
  }
  assert.ok(metrics.welfarePct > 95);
  assert.ok(metrics.services.housing.populationCoveragePct >= 99);
  assert.ok(gt(metrics.taxRevenuePerSec, metrics.publicOperatingCostPerSec));
  assert.ok(gt(metrics.taxRevenuePerSec, metrics.publicMaintenanceCostPerSec));
  assert.ok(gt(metrics.publicBudget, ZERO));
  assert.equal(metrics.privateOperatingCostPerSec.m, 0);
  assert.equal(metrics.playerTaxRevenuePerSec.m, 0);
  const playerEconomy = computeEconomy(activated.state);
  assert.equal(playerEconomy.essentialServices.playerTaxRevenuePerSec.m, 0);
  assert.equal(playerEconomy.finance.totalExpensesPerSec.m, 0);
  assert.ok(gt(playerEconomy.workforce.npcEmployees ?? ZERO, ZERO));
  assert.ok(gt(playerEconomy.workforce.availableWorkers, ZERO));
  assert.ok(lt(playerEconomy.workforce.availableWorkers, playerEconomy.workforce.laborForce));
  assert.equal(eq(playerEconomy.workforce.unemployed, playerEconomy.workforce.availableWorkers), true);
  for (const service of ESSENTIAL_SERVICES) {
    assert.equal(metrics.services[service.id].assetValue.m, 0, 'NPC baseline assets must not enter player facilities');
  }
  assert.ok(gt(metrics.worldEconomy.gdpPerDay, ZERO));

  const afterOneDay = advanceEssentialServicesState(activated.state, metrics, 86_400);
  assert.ok(gte(afterOneDay.governmentBudget, activated.state.essentialServices.governmentBudget));
  assert.ok(gt(afterOneDay.population, activated.state.essentialServices.population));
});

test('public funding, construction, governance and tax controls update the existing game state', () => {
  const inactive = createInitialState(1_000);
  const activated = activateEssentialServices(inactive);
  assert.equal(activated.ok, true);
  assert.equal(activated.state.essentialServices.enabled, true);

  const initialBudget = toNumberClamped(activated.state.essentialServices.governmentBudget);
  const fundedState = {
    ...activated.state,
    cash: fromNumber(5_000_000),
  };
  const transfer = fundGovernmentBudget(fundedState, 0.5);
  assert.equal(transfer.ok, true);
  assert.equal(toNumberClamped(transfer.state.essentialServices.governmentBudget), initialBudget + 2_500_000);
  const water = buildEssentialFacility(transfer.state, 'clean_water');
  assert.equal(water.ok, true);
  assert.equal(water.state.essentialServices.facilities.clean_water.facilities, 1);

  const tax = setEssentialServicesTaxRate(water.state, 0.05);
  assert.equal(tax.ok, true);
  assert.equal(tax.state.essentialServices.taxRate, 0.05);

  const beforeAdministrationWealth = computeEconomy(tax.state).totalWealth;
  const administration = buildAdministrationCenter(tax.state);
  assert.equal(administration.ok, true);
  assert.equal(administration.state.essentialServices.administrationCenters, 2);
  const constructedWealth = computeEconomy(administration.state).totalWealth;
  assert.equal(eq(constructedWealth, beforeAdministrationWealth), true);
});

test('essential service outages constrain the existing production and distribution supply chain', () => {
  const state = {
    ...makeState({}, { electricity: 0 }),
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
    },
  };
  const services = computeEssentialServicesMetrics(state);
  const chains = evaluateSupplyChainMetrics(state, 1, getEssentialSupplyChainFactors(services));
  assert.equal(chains.food_staples.productionRatePerSec.m, 0);
  assert.equal(chains.food_staples.distributionCapacityPerSec.m, 0);
  assert.equal(chains.food_staples.salesVolumePerSec.m, 0);
});

test('disabled essential services preserve existing business economics exactly', () => {
  const state = {
    ...createInitialState(1_000),
    cash: fromNumber(500_000),
    businesses: {
      restaurant: { owned: 4, level: 2, branches: 1 },
      convenience_store: { owned: 3, level: 1, branches: 1 },
    },
  };
  const economy = computeEconomy(state);
  assert.equal(economy.essentialServices.enabled, false);
  assert.equal(economy.essentialServices.privateOperatingCostPerSec.m, 0);
  assert.equal(economy.essentialServices.publicOperatingCostPerSec.m, 0);
  assert.equal(economy.essentialServices.businessContinuity.food, 1);
  assert.equal(economy.essentialServices.businessContinuity.retail, 1);
  assert.equal(economy.finance.totalExpensesPerSec.m >= 0, true);
});

test('facility personnel are counted and their payroll enters operating expenses', () => {
  const state = makeState({}, { healthcare: 2 });
  const metrics = computeEssentialServicesMetrics(state);
  const healthcare = metrics.services.healthcare;
  assert.equal(healthcare.personnelRequired, 160);
  assert.ok(healthcare.personnelCostPerSec.m > 0);
  assert.ok(healthcare.depreciationCostPerSec.m > 0);
  assert.equal(metrics.administrationPersonnelCount, 36);
  assert.ok(metrics.publicOperatingCostPerSec.m > 0);
  const economy = computeEconomy(state);
  const expectedPersonnel = ESSENTIAL_SERVICES.reduce(
    (sum, service) => sum + metrics.services[service.id].personnelRequired,
    metrics.administrationPersonnelCount
  );
  assert.equal(economy.finance.employeeCount, expectedPersonnel);
});

test('population controls and public transfers preserve total wealth accounting', () => {
  const activated = activateEssentialServices(createInitialState(1_000)).state;
  const funded = { ...activated, cash: fromNumber(5_000_000) };
  const beforeWealth = computeEconomy(funded).totalWealth;
  const transfer = fundGovernmentBudget(funded, 0.5);
  assert.equal(transfer.ok, true);
  const afterWealth = computeEconomy(transfer.state).totalWealth;
  assert.equal(eq(beforeWealth, afterWealth), true);

  const attemptedIncrease = setEssentialServicesPopulation(transfer.state, 25_000);
  assert.equal(attemptedIncrease.ok, false);
  assert.equal(
    eq(attemptedIncrease.state.essentialServices.population, transfer.state.essentialServices.population),
    true
  );
  const zeroPopulation = setEssentialServicesPopulation(transfer.state, 0);
  assert.equal(eq(zeroPopulation.state.essentialServices.population, ZERO), true);
  const roundTrip = deserializeAndMigrateState(serializeState(zeroPopulation.state));
  assert.ok(roundTrip);
  assert.equal(eq(roundTrip.essentialServices.population, ZERO), true);
});


test('global population uses annual demographic rates and zero net world migration', () => {
  const population = fromNumber(10_000);
  const stable = computePopulationDynamics(population, 100);
  const stressed = computePopulationDynamics(population, 0);

  assert.ok(Math.abs(toNumberClamped(stable.birthsPerDay) - 0.4458) < 0.002);
  assert.ok(Math.abs(toNumberClamped(stable.deathsPerDay) - 0.207) < 0.002);
  assert.ok(gt(stable.populationGrowthPerDay, ZERO));
  assert.ok(stressed.birthsPerDay.m > 0);
  assert.ok(gt(stressed.deathsPerDay, stable.deathsPerDay));
  assert.ok(Math.abs(toNumberClamped(stressed.populationGrowthPerDay)) < 0.02);
  assert.equal(eq(stable.immigrationPerDay, ZERO), true);
  assert.equal(eq(stable.emigrationPerDay, ZERO), true);
});

test('population grows automatically in world time without fictitious global migration', () => {
  const state = createInitialState(1_000);
  const metrics = computeEssentialServicesMetrics(state);
  const next = advanceEssentialServicesState(state, metrics, 86_400);
  assert.equal(next.enabled, false);
  assert.ok(gt(next.population, state.essentialServices.population));
  assert.ok(gt(next.populationLedger.cumulativeBirths, ZERO));
  assert.equal(eq(next.populationLedger.cumulativeImmigration, ZERO), true);
  assert.equal(eq(next.populationLedger.cumulativeEmigration, ZERO), true);
});

test('population supports magnitudes beyond the previous 1e12 ceiling and scales market demand', () => {
  const base = makeState({ population: fromNumber(10_000) });
  const hugePopulation = fromString('1e1000');
  // The world model remains BigNum/unbounded; only the manual population editor is restricted.
  const changed = {
    ...base,
    essentialServices: { ...base.essentialServices, population: hugePopulation },
  };
  const metrics = computeEssentialServicesMetrics(changed);
  assert.ok(gt(metrics.customerDemandMultiplier, fromString('1e995')));
  assert.ok(gt(metrics.children, fromString('1e999')));
  assert.ok(gt(metrics.laborForce, fromString('1e999')));

  const roundTrip = deserializeAndMigrateState(serializeState(changed));
  assert.ok(roundTrip);
  assert.equal(eq(roundTrip.essentialServices.population, hugePopulation), true);
});

test('facility and administration asset values use the actual geometric construction costs', () => {
  const initial = {
    ...createInitialState(1_000),
    cash: fromNumber(1_000_000_000),
  };
  const def = ESSENTIAL_SERVICES.find((service) => service.id === 'food');
  assert.ok(def);
  const first = buildEssentialFacility(initial, 'food');
  assert.equal(first.ok, true);
  const second = buildEssentialFacility(first.state, 'food');
  assert.equal(second.ok, true);
  const expectedFacilities = add(def.baseCapex, mul(def.baseCapex, fromNumber(def.capexGrowth)));
  const actualFacilities = computeEssentialServicesMetrics(second.state).services.food.assetValue;
  assert.equal(eq(actualFacilities, expectedFacilities), true);

  const funded = {
    ...initial,
    essentialServices: {
      ...initial.essentialServices,
      governmentBudget: fromNumber(10_000_000),
      playerPublicTreasury: fromNumber(10_000_000),
    },
  };
  const beforeAdministration = computeEconomy(funded).totalWealth;
  const firstCenter = buildAdministrationCenter(funded);
  assert.equal(firstCenter.ok, true);
  const secondCenter = buildAdministrationCenter(firstCenter.state);
  assert.equal(secondCenter.ok, true);
  assert.equal(eq(computeEconomy(firstCenter.state).totalWealth, beforeAdministration), true);
  assert.equal(eq(computeEconomy(secondCenter.state).totalWealth, beforeAdministration), true);
});

test('inactive services can be funded and prebuilt without activating new operating costs', () => {
  const state = {
    ...createInitialState(1_000),
    cash: fromNumber(1_000_000),
  };
  const transfer = fundGovernmentBudget(state, 0.5);
  assert.equal(transfer.ok, true);
  const built = buildEssentialFacility(transfer.state, 'clean_water');
  assert.equal(built.ok, true);
  assert.equal(built.state.essentialServices.enabled, false);
  assert.equal(built.state.essentialServices.facilities.clean_water.facilities, 1);
  const metrics = computeEssentialServicesMetrics(built.state);
  assert.equal(metrics.services.clean_water.personnelRequired, 8);
  assert.equal(metrics.publicOperatingCostPerSec.m, 0);
});

test('corporate cash buffer days use cash expenses and exclude non-cash depreciation', () => {
  const inactive = createInitialState(1_000);
  assert.equal(computeEconomy(inactive).finance.cashBufferDays, null);

  const operating = {
    ...inactive,
    cash: fromNumber(100_000),
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
    },
  };
  const finance = computeEconomy(operating).finance;
  assert.ok(finance.cashBufferDays !== null);
  assert.ok(finance.cashBufferDays > 0);
});

test('active pre-v28 saves receive NPC infrastructure without changing player balances', () => {
  const initial = createInitialState(1_000);
  const legacyActive = {
    ...initial,
    cash: fromNumber(123_456),
    essentialServices: {
      ...initial.essentialServices,
      enabled: true,
      facilities: {
        ...initial.essentialServices.facilities,
        clean_water: { facilities: 2, condition: 1, reserves: 0 },
      },
    },
  };
  const raw = JSON.parse(JSON.stringify(serializeState(legacyActive))) as Record<string, any>;
  raw.schemaVersion = 27;
  delete raw.essentialServices.baselineFacilities;
  delete raw.essentialServices.governmentBudget;

  const migrated = deserializeAndMigrateState(raw);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 31);
  assert.equal(eq(migrated.cash, legacyActive.cash), true);
  assert.equal(migrated.essentialServices.enabled, true);
  assert.ok(gt(migrated.essentialServices.governmentBudget, ZERO));
  const expectedReserve = getWorldOpeningPublicReserve(
    migrated.essentialServices.baselineFacilities!,
    migrated.essentialServices.administrationCenters,
    migrated.essentialServices.facilities
  );
  assert.equal(eq(migrated.essentialServices.governmentBudget, expectedReserve), true);
  for (const service of ESSENTIAL_SERVICES) {
    assert.ok((migrated.essentialServices.baselineFacilities?.[service.id] ?? 0) >= 1);
  }
  assert.equal(migrated.career?.personalSavings?.m, legacyActive.career?.personalSavings?.m);
});

test('legacy v4 saves migrate with essential services disabled and preserve financial history', () => {
  const legacyState = {
    ...createInitialState(1_000),
    cash: fromNumber(12_345),
    lifetimeEarned: fromNumber(98_765),
  };
  const raw = JSON.parse(JSON.stringify(serializeState(legacyState))) as Record<string, unknown>;
  delete raw.essentialServices;
  raw.schemaVersion = 4;

  const migrated = deserializeAndMigrateState(raw);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 31);
  assert.equal(migrated.essentialServices.enabled, false);
  assert.equal(eq(migrated.cash, legacyState.cash), true);
  assert.equal(eq(migrated.lifetimeEarned, legacyState.lifetimeEarned), true);
  assert.equal(migrated.essentialServices.facilities.food.facilities, 0);
});


test('education coverage increases vocational labor supply without increasing total labor supply', () => {
  const population = fromNumber(10_000);
  const uneducated = computePopulationDynamics(population, 100, 0);
  const fullyEducated = computePopulationDynamics(population, 100, 100);

  assert.equal(eq(fullyEducated.laborForce, uneducated.laborForce), true);
  assert.ok(gt(fullyEducated.laborForceByEducation.vocational, uneducated.laborForceByEducation.vocational));
  assert.ok(gt(uneducated.laborForceByEducation.tertiary, fullyEducated.laborForceByEducation.tertiary));
  assert.equal(eq(uneducated.laborForceByEducation.basic, fullyEducated.laborForceByEducation.basic), true);
  assert.equal(eq(uneducated.laborForceByEducation.advanced, fullyEducated.laborForceByEducation.advanced), true);
});

test('education coverage lifts the restaurant hiring ceiling through vocational training', () => {
  const population = fromNumber(10_000);
  const baseline = computePopulationDynamics(population, 100, 0);
  const educated = computePopulationDynamics(population, 100, 100);
  const state = createInitialState(1_000);

  const canStaffRestaurants = (
    owned: number,
    availableByEducation: ReturnType<typeof computePopulationDynamics>['laborForceByEducation']
  ) => evaluateWorkforceHiring(
    state,
    'restaurant',
    { owned, level: 1, branches: 1 },
    availableByEducation
  ).met;

  assert.equal(canStaffRestaurants(287, baseline.laborForceByEducation), true);
  assert.equal(canStaffRestaurants(288, baseline.laborForceByEducation), false);
  assert.equal(canStaffRestaurants(334, educated.laborForceByEducation), true);
  assert.equal(canStaffRestaurants(335, educated.laborForceByEducation), false);
});

test('online supply-chain sales honor the population demand multiplier', () => {
  const initial = createInitialState(1_000);
  const state = {
    ...initial,
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
    supplyChain: {
      ...initial.supplyChain,
      food_staples: {
        ...initial.supplyChain.food_staples,
        warehouseInventory: fromNumber(100),
        retailInventory: fromNumber(100),
      },
    },
  };
  const baseline = advanceSupplyChains(state, 1, 1, {}, fromNumber(1));
  const tripledDemand = advanceSupplyChains(state, 1, 1, {}, fromNumber(3));
  assert.ok(gt(tripledDemand.soldDelta, baseline.soldDelta));

  const baselineForecast = evaluateSupplyChainMetrics(state).food_staples.salesVolumePerSec;
  const tripledForecast = evaluateSupplyChainMetrics(state, 1, {}, fromNumber(3)).food_staples.salesVolumePerSec;
  assert.ok(gt(tripledForecast, baselineForecast));
});

test('supply-chain demand responds to reference price through configured elasticity', () => {
  const state = {
    ...createInitialState(1_000),
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
  };
  const base = evaluateSupplyChainMetrics(
    state, 1, {}, fromNumber(1), 1, DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY
  );
  const higherPriceRegistry = {
    ...DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY,
    quotes: DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY.quotes.map((quote) =>
      quote.economicUnitId === 'packaged_food' && quote.kind === 'REFERENCE' && quote.basis === 'OUTPUT'
        ? { ...quote, amount: mul(quote.amount, fromNumber(1.2)) }
        : quote
    ),
  };
  const higherPrice = evaluateSupplyChainMetrics(
    state, 1, {}, fromNumber(1), 1, higherPriceRegistry
  );
  assert.ok(higherPrice.food_staples.priceDemandMultiplier < base.food_staples.priceDemandMultiplier);
  assert.ok(lt(higherPrice.food_staples.customerDemandPerSec, base.food_staples.customerDemandPerSec));
  assert.equal(base.food_staples.priceDemandMultiplier, 1);
});

test('supply-chain forecast includes product made and moved within the current simulation step', () => {
  const state = {
    ...createInitialState(1_000),
    businesses: {
      food_factory: { owned: 2, level: 1, branches: 1 },
      delivery_company: { owned: 2, level: 1, branches: 1 },
      supermarket: { owned: 2, level: 1, branches: 1 },
    },
  };
  const forecast = evaluateSupplyChainMetrics(state);
  const advanced = advanceSupplyChains(state, 1);
  assert.ok(gt(forecast.food_staples.salesVolumePerSec, ZERO));
  assert.ok(gt(forecast.food_staples.cogsPerSec, ZERO));
  assert.ok(gt(forecast.food_staples.distributionCostPerSec, ZERO));
  assert.equal(gt(advanced.soldDelta, ZERO), true);
});

test('activating essential services keeps NPC opening reserve out of player totalAssets and totalWealth', () => {
  const initial = createInitialState(1_000);
  const before = computeEconomy(initial);
  assert.equal(eq(before.totalAssets, ZERO), true);
  assert.equal(eq(before.totalWealth, ZERO), true);

  const activated = activateEssentialServices(initial);
  assert.equal(activated.ok, true);

  const after = computeEconomy(activated.state);
  assert.equal(eq(after.totalAssets, ZERO), true);
  assert.equal(eq(after.totalWealth, ZERO), true);
  assert.equal(eq(after.essentialServices.playerPublicTreasury, ZERO), true);
  assert.ok(gt(after.essentialServices.npcPublicReserve, ZERO));
});

test('prestige resets essential services state cleanly back to disabled zero-origin state', () => {
  const initial = {
    ...createInitialState(1_000),
    cash: fromNumber(10_000_000),
    lifetimeEarned: fromString('1e18'),
    businesses: {
      restaurant: { owned: 1, level: 1, branches: 1 },
      supermarket: { owned: 1, level: 1, branches: 1 },
      delivery_company: { owned: 1, level: 1, branches: 1 },
    },
  };
  const activated = activateEssentialServices(initial);
  assert.equal(activated.ok, true);
  const funded = fundGovernmentBudget(activated.state, 0.5);
  assert.equal(funded.ok, true);
  const built = buildEssentialFacility(funded.state, 'electricity');
  assert.equal(built.ok, true);

  const prestiged = performAscension(built.state, true, 2_000);
  assert.equal(prestiged.ok, true, prestiged.message);
  assert.equal(prestiged.state.essentialServices.enabled, false);
  assert.equal(prestiged.state.essentialServices.facilities.electricity.facilities, 0);
  assert.equal(eq(prestiged.state.essentialServices.governmentBudget, ZERO), true);
  assert.equal(eq(prestiged.state.essentialServices.playerPublicTreasury ?? ZERO, ZERO), true);
});

test('all 15 industry sectors have direct business utility demand configured', () => {
  const coveredSectors = new Set<string>();
  for (const service of ESSENTIAL_SERVICES) {
    for (const sectorId of Object.keys(service.businessDemandPerOwnedUnitPerDay)) {
      coveredSectors.add(sectorId);
    }
  }
  for (const sector of SECTORS) {
    assert.ok(
      coveredSectors.has(sector.id),
      `Expected sector "${sector.id}" to have at least one direct essential-service demand`
    );
  }
});

test('prioritized private funding favors priority-1 electricity over priority-3 financial services under tight cash', () => {
  const state = makeState({
    governmentBudget: ZERO,
    playerPublicTreasury: ZERO,
    taxRate: 0,
  });
  state.cash = fromNumber(1);
  state.businesses = {
    bank: { owned: 10, level: 1, branches: 1 },
  };
  const metrics = computeEssentialServicesMetrics(state);
  assert.ok(
    metrics.services.electricity.coveragePct >= metrics.services.financial_services.coveragePct,
    `Expected electricity coverage (${metrics.services.electricity.coveragePct}) >= financial_services coverage (${metrics.services.financial_services.coveragePct})`
  );
});

test('tax policy trade-offs penalize ultra-low rates and high rates while keeping 1-10% neutral', () => {
  const zeroTax = getTaxPolicyEffects(0);
  assert.ok(zeroTax.adminEfficiencyFactor < 1);
  assert.equal(zeroTax.demandFactor, 1);

  const balanced = getTaxPolicyEffects(0.05);
  assert.equal(balanced.adminEfficiencyFactor, 1);
  assert.equal(balanced.demandFactor, 1);

  const highTax = getTaxPolicyEffects(0.25);
  assert.equal(highTax.adminEfficiencyFactor, 1);
  assert.ok(highTax.demandFactor < 1);
  assert.ok(Math.abs(highTax.demandFactor - 0.85) < 0.001);
});

test('rehabilitateEssentialFacility restores condition to 100%, deducts the right funding source, and records balanced ledger entry', () => {
  const base = makeState(
    {
      governmentBudget: fromNumber(50_000_000),
      playerPublicTreasury: fromNumber(50_000_000),
    },
    { electricity: 2, clean_water: 2 }
  );
  base.essentialServices.facilities.electricity.condition = 0.5;
  base.essentialServices.facilities.clean_water.condition = 0.5;

  const electricCost = getEssentialFacilityRehabilitationCost(base, 'electricity');
  assert.ok(gt(electricCost, ZERO));
  const journalBefore = base.corporateRegistry.journalEntries.length;
  const electricResult = rehabilitateEssentialFacility(base, 'electricity');
  assert.equal(electricResult.ok, true);
  assert.equal(electricResult.state.essentialServices.facilities.electricity.condition, 1);
  assert.ok(lt(electricResult.state.cash, base.cash));
  assert.equal(eq(electricResult.state.essentialServices.governmentBudget, base.essentialServices.governmentBudget), true);
  assert.equal(electricResult.state.corporateRegistry.journalEntries.length > journalBefore, true);

  const waterCost = getEssentialFacilityRehabilitationCost(electricResult.state, 'clean_water');
  assert.ok(gt(waterCost, ZERO));
  const waterResult = rehabilitateEssentialFacility(electricResult.state, 'clean_water');
  assert.equal(waterResult.ok, true);
  assert.equal(waterResult.state.essentialServices.facilities.clean_water.condition, 1);
  assert.ok(lt(waterResult.state.essentialServices.governmentBudget, electricResult.state.essentialServices.governmentBudget));
  assert.ok(lt(waterResult.state.essentialServices.playerPublicTreasury ?? ZERO, electricResult.state.essentialServices.playerPublicTreasury ?? ZERO));
  assert.equal(
    waterResult.state.corporateRegistry.journalEntries.length > electricResult.state.corporateRegistry.journalEntries.length,
    true
  );
});


