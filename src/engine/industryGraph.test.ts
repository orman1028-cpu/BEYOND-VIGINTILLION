import assert from 'node:assert/strict';
import test from 'node:test';
import { BUSINESS_MAP, BUSINESSES, SECTOR_MAP, SECTORS } from './data/industries';
import { validateDependencyGraph } from './economy';
import { createInitialState } from './gameEngine';
import { getLifeSciencesIndustryLevel, getLifeSciencesOwnedCompanyCount } from './requirements';

test('industry dependency and synergy catalog is internally consistent', () => {
  const sectorIds = new Set(SECTORS.map((sector) => sector.id));
  const sectorOrders = new Set<number>();
  const topological = validateDependencyGraph();

  assert.equal(sectorIds.size, SECTORS.length, 'sector IDs must be unique');
  assert.equal(SECTORS.every((sector) => SECTOR_MAP[sector.id] === sector), true);

  for (const sector of SECTORS) {
    assert.equal(Number.isInteger(sector.order) && sector.order > 0, true, sector.id + ' must have a positive integer order');
    assert.equal(sectorOrders.has(sector.order), false, 'duplicate sector order: ' + sector.order);
    sectorOrders.add(sector.order);

    const dependencies = new Set(sector.dependencies);
    assert.equal(dependencies.size, sector.dependencies.length, sector.id + ' must not repeat dependencies');
    for (const dependencyId of sector.dependencies) {
      assert.equal(sectorIds.has(dependencyId), true, sector.id + ' has an unknown dependency: ' + dependencyId);
    }

    for (const synergy of sector.synergies) {
      assert.equal(synergy.targetSector === 'all' || sectorIds.has(synergy.targetSector), true, sector.id + ' has an unknown synergy target');
      assert.equal(Number.isFinite(synergy.perLevelBonus) && synergy.perLevelBonus >= 0, true, sector.id + ' has an invalid synergy bonus');
      assert.equal(synergy.description.trim().length > 0, true, sector.id + ' has an undocumented synergy');
    }
  }

  for (const business of BUSINESSES) {
    assert.equal(sectorIds.has(business.sectorId), true, business.id + ' maps to an unknown sector');
  }

  assert.equal(topological.valid, true, JSON.stringify({ cycles: topological.cycles, invalidRefs: topological.invalidRefs }));
  assert.equal(topological.topologicalOrder.length, SECTORS.length, 'topological order must include every sector');
  assert.equal(new Set(topological.topologicalOrder).size, SECTORS.length, 'topological order must not repeat sectors');

  const indexBySector = new Map(topological.topologicalOrder.map((sectorId, index) => [sectorId, index]));
  for (const sector of SECTORS) {
    for (const dependencyId of sector.dependencies) {
      assert.ok(indexBySector.get(dependencyId)! < indexBySector.get(sector.id)!, dependencyId + ' must precede ' + sector.id);
    }
  }
});

/**
 * Frozen Phase 0 / pre-v1.1 golden baseline.
 * The tuple fields are: Business ID, sector ID, cost mantissa/exponent,
 * revenue mantissa/exponent, gross margin, base capacity, cost growth.
 * Update only when an explicitly approved architecture phase changes the baseline.
 */
const PHASE_0_BASELINE_SECTOR_IDS = ["food","retail","manufacturing","logistics","realestate","energy","finance","tech","healthcare","aerospace","professional","services","utilities","education_media"] as const;

const PHASE_1_SECTOR_MOVES: Readonly<Record<string, string>> = {
  food_manufacturing: 'manufacturing',
  global_marketplace: 'tech',
  subscription_media: 'education_media',
  biotechnology: 'frontier_biotech',
  advanced_research_center: 'frontier_biotech',
};

const PHASE_1_DISPLAY_ORDER = [
  'food', 'retail', 'services', 'professional', 'manufacturing', 'education_media',
  'realestate', 'logistics', 'finance', 'energy', 'utilities', 'tech', 'healthcare',
  'aerospace', 'frontier_biotech',
] as const;

const PHASE_0_BASELINE_BUSINESSES = [
  ["restaurant", "food", 1.5, 1, 3, 0, 0.7, 15, 1.15],
  ["coffee_shop", "food", 1.2, 2, 1.8, 1, 0.72, 15, 1.15],
  ["fast_food_chain", "food", 9, 2, 1.2, 2, 0.7, 20, 1.15],
  ["bakery", "food", 6, 3, 7.5, 2, 0.73, 20, 1.15],
  ["food_manufacturing", "food", 4.5, 4, 4.8, 3, 0.74, 25, 1.15],
  ["hotel_restaurant", "food", 3.5, 5, 3.2, 4, 0.76, 25, 1.15],
  ["convenience_store", "retail", 2.5, 3, 3.5, 2, 0.7, 20, 1.15],
  ["supermarket", "retail", 3, 4, 4.5, 3, 0.7, 20, 1.15],
  ["department_store", "retail", 4, 5, 5.5, 4, 0.72, 20, 1.15],
  ["ecommerce", "retail", 5, 6, 6.8, 5, 0.75, 25, 1.15],
  ["global_marketplace", "retail", 7.5, 7, 9, 6, 0.78, 25, 1.15],
  ["food_factory", "manufacturing", 3.2, 4, 1.8, 3, 0.75, 20, 1.15],
  ["textile_factory", "manufacturing", 4.5, 5, 6, 4, 0.73, 20, 1.15],
  ["electronics_factory", "manufacturing", 7, 6, 8.5, 5, 0.74, 20, 1.15],
  ["automotive_manufacturing", "manufacturing", 1.1, 8, 1.4, 7, 0.74, 20, 1.15],
  ["heavy_industry", "manufacturing", 2.2, 9, 2.8, 8, 0.75, 20, 1.15],
  ["industrial_automation", "manufacturing", 5, 10, 6.4, 9, 0.79, 25, 1.15],
  ["delivery_company", "logistics", 6, 5, 1.2, 5, 0.72, 20, 1.15],
  ["warehouse", "logistics", 8, 6, 1.3, 6, 0.74, 20, 1.15],
  ["trucking_company", "logistics", 1.6, 8, 2.4, 7, 0.73, 20, 1.15],
  ["shipping_company", "logistics", 3.5, 9, 5.2, 8, 0.75, 20, 1.15],
  ["airline", "logistics", 8, 10, 1.2, 10, 0.75, 20, 1.15],
  ["global_logistics_network", "logistics", 2, 12, 3, 11, 0.8, 25, 1.15],
  ["residential_property", "realestate", 1.4, 5, 2.6, 4, 0.76, 20, 1.15],
  ["apartment_complex", "realestate", 2.8, 6, 4.8, 5, 0.77, 20, 1.15],
  ["commercial_building", "realestate", 6, 7, 9.5, 6, 0.78, 20, 1.15],
  ["shopping_mall", "realestate", 1.5, 9, 2.2, 8, 0.78, 20, 1.15],
  ["industrial_estate", "realestate", 4, 10, 5.8, 9, 0.79, 20, 1.15],
  ["mega_infrastructure", "realestate", 1.2, 12, 1.8, 11, 0.81, 25, 1.15],
  ["power_plant", "energy", 4, 6, 7.5, 5, 0.74, 20, 1.15],
  ["solar_energy", "energy", 9, 7, 1.6, 7, 0.8, 20, 1.15],
  ["wind_energy", "energy", 2.5, 9, 4.2, 8, 0.81, 20, 1.15],
  ["energy_distribution", "energy", 7.5, 10, 1.2, 10, 0.79, 20, 1.15],
  ["mining", "energy", 2.2, 12, 3.6, 11, 0.77, 20, 1.15],
  ["advanced_energy_infra", "energy", 8, 13, 1.4, 13, 0.85, 25, 1.15],
  ["banking", "finance", 5, 7, 9, 6, 0.8, 20, 1.15],
  ["insurance", "finance", 2, 9, 3.4, 8, 0.81, 20, 1.15],
  ["investment_management", "finance", 8, 10, 1.3, 10, 0.82, 20, 1.15],
  ["asset_management", "finance", 3.2, 12, 5.5, 11, 0.83, 25, 1.15],
  ["global_financial_corp", "finance", 1.4, 14, 2.5, 13, 0.85, 25, 1.15],
  ["software_company", "tech", 2.5, 10, 4.5, 9, 0.82, 20, 1.15],
  ["saas_platform", "tech", 1.1, 12, 2, 11, 0.84, 20, 1.15],
  ["cloud_computing", "tech", 4.8, 13, 8.8, 12, 0.84, 20, 1.15],
  ["data_center", "tech", 2.2, 15, 4, 14, 0.83, 25, 1.15],
  ["artificial_intelligence", "tech", 1, 17, 2, 16, 0.86, 25, 1.15],
  ["quantum_computing", "tech", 5, 18, 1.1, 18, 0.88, 25, 1.15],
  ["clinic", "healthcare", 1.2, 13, 2.4, 12, 0.78, 20, 1.15],
  ["hospital", "healthcare", 6, 14, 1.2, 14, 0.79, 20, 1.15],
  ["pharmaceutical_company", "healthcare", 3.2, 16, 6.4, 15, 0.82, 20, 1.15],
  ["medical_laboratory", "healthcare", 1.8, 18, 3.6, 17, 0.83, 25, 1.15],
  ["biotechnology", "healthcare", 9, 19, 1.9, 19, 0.85, 25, 1.15],
  ["advanced_research_center", "healthcare", 5, 21, 1.2, 21, 0.87, 25, 1.15],
  ["aerospace_manufacturing", "aerospace", 2.5, 16, 6, 15, 0.81, 20, 1.15],
  ["satellite_company", "aerospace", 1.5, 18, 3.8, 17, 0.84, 20, 1.15],
  ["space_launch_company", "aerospace", 9, 19, 2.5, 19, 0.84, 20, 1.15],
  ["orbital_infrastructure", "aerospace", 6, 21, 1.8, 21, 0.86, 25, 1.15],
  ["space_logistics", "aerospace", 4.5, 23, 1.6, 23, 0.88, 25, 1.15],
  ["interplanetary_infrastructure", "aerospace", 4, 25, 2, 25, 0.9, 30, 1.15],
  ["agri_plantation", "food", 2.2, 3, 3.1, 2, 0.48, 25, 1.15],
  ["cloud_kitchen", "food", 5.5, 3, 6.8, 2, 0.68, 25, 1.15],
  ["auto_dealership", "retail", 3.5, 5, 4.9, 4, 0.56, 20, 1.15],
  ["franchise_network", "retail", 4.2, 6, 6.2, 5, 0.72, 25, 1.15],
  ["pharma_plant", "manufacturing", 3.8, 7, 5.4, 6, 0.68, 20, 1.15],
  ["shipyard_maritime", "manufacturing", 4, 9, 5.6, 8, 0.71, 20, 1.15],
  ["freight_forwarder", "logistics", 2.8, 8, 4.4, 7, 0.74, 25, 1.15],
  ["cruise_line", "logistics", 5.4, 9, 7.2, 8, 0.7, 20, 1.15],
  ["construction_contractor", "realestate", 2, 5, 3.1, 4, 0.58, 25, 1.15],
  ["property_brokerage", "realestate", 3.4, 7, 6.2, 6, 0.79, 25, 1.15],
  ["insurance_agent", "finance", 1.8, 6, 3, 5, 0.76, 25, 1.15],
  ["insurance_broker", "finance", 3.6, 8, 6.5, 7, 0.8, 25, 1.15],
  ["pension_fund", "finance", 4.5, 11, 8.6, 10, 0.84, 25, 1.15],
  ["custom_dev_studio", "tech", 1.8, 9, 2.8, 8, 0.62, 25, 1.15],
  ["vertical_marketplace", "tech", 3.2, 12, 6.8, 11, 0.84, 25, 1.15],
  ["subscription_media", "tech", 4.2, 14, 8.1, 13, 0.81, 25, 1.15],
  ["management_consulting", "professional", 2.4, 3, 4.2, 2, 0.66, 25, 1.15],
  ["accounting_cas", "professional", 4.8, 3, 8.4, 2, 0.72, 25, 1.15],
  ["digital_agency", "professional", 1.6, 4, 2.9, 3, 0.64, 25, 1.15],
  ["engineering_services", "professional", 4.2, 5, 7.4, 4, 0.71, 25, 1.15],
  ["scientific_rd_lab", "professional", 8.5, 6, 1.6, 6, 0.78, 25, 1.15],
  ["personal_care_services", "services", 1.2, 2, 2.2, 1, 0.58, 25, 1.15],
  ["travel_agency_ota", "services", 3.5, 3, 5.8, 2, 0.62, 25, 1.15],
  ["staffing_outsourcing", "services", 8, 3, 1.2, 3, 0.48, 30, 1.15],
  ["bpo_call_center", "services", 2.4, 4, 3.8, 3, 0.56, 25, 1.15],
  ["executive_search", "services", 5.5, 5, 9.8, 4, 0.72, 25, 1.15],
  ["clean_water_utility", "utilities", 3.6, 6, 6.4, 5, 0.72, 25, 1.15],
  ["wastewater_ipal", "utilities", 8.2, 7, 1.5, 7, 0.75, 25, 1.15],
  ["waste_recycling", "utilities", 2.6, 9, 4.8, 8, 0.79, 25, 1.15],
  ["land_remediation", "utilities", 7.4, 10, 1.4, 10, 0.82, 25, 1.15],
  ["creator_studio", "education_media", 1.8, 3, 3.1, 2, 0.65, 25, 1.15],
  ["live_events_mice", "education_media", 4.5, 4, 7.6, 3, 0.7, 25, 1.15],
  ["vocational_academy", "education_media", 2.2, 5, 4.1, 4, 0.72, 25, 1.15],
  ["university_research", "education_media", 6, 6, 1.2, 6, 0.77, 25, 1.15]
] as const;

test('Phase 1 catalog applies only approved 15-sector remaps while preserving the Phase 0 economics baseline', () => {
  assert.equal(SECTORS.length, 15);
  assert.deepEqual(SECTORS.map((sector) => sector.id), [...PHASE_1_DISPLAY_ORDER]);
  assert.deepEqual(SECTORS.map((sector) => sector.displayOrder), Array.from({ length: 15 }, (_, index) => index + 1));
  assert.equal(BUSINESSES.length, 92);
  assert.equal(new Set(BUSINESSES.map((business) => business.id)).size, 92);

  const expectedSectorIds = [...PHASE_0_BASELINE_SECTOR_IDS, 'frontier_biotech'].sort();
  assert.deepEqual(SECTORS.map((sector) => sector.id).sort(), expectedSectorIds);
  const expectedIds = PHASE_0_BASELINE_BUSINESSES.map(([id]) => id).sort();
  assert.deepEqual(BUSINESSES.map((business) => business.id).sort(), expectedIds);
  assert.deepEqual(Object.keys(BUSINESS_MAP).sort(), expectedIds);

  const actualSectorCounts = Object.fromEntries(
    [...new Set(BUSINESSES.map((business) => business.sectorId))]
      .sort()
      .map((sectorId) => [
        sectorId,
        BUSINESSES.filter((business) => business.sectorId === sectorId).length,
      ])
  );
  const expectedSectorCounts = {
    food: 7,
    retail: 6,
    manufacturing: 9,
    logistics: 8,
    realestate: 8,
    energy: 6,
    finance: 8,
    tech: 9,
    healthcare: 4,
    aerospace: 6,
    professional: 5,
    services: 5,
    utilities: 4,
    education_media: 5,
    frontier_biotech: 2,
  };
  assert.deepEqual(actualSectorCounts, expectedSectorCounts);

  const actualEconomics = BUSINESSES.map((business) => ({
    id: business.id,
    sectorId: business.sectorId,
    baseCost: business.baseCost,
    baseRevenue: business.baseRevenue,
    baseExpenses: business.baseExpenses,
    baseAssetValue: business.baseAssetValue,
    baseBranchCost: business.baseBranchCost,
    levelCostBase: business.levelCostBase,
    costGrowth: business.costGrowth,
    branchCostGrowth: business.branchCostGrowth,
    levelCostGrowth: business.levelCostGrowth,
    baseCapacity: business.baseCapacity,
  })).sort((left, right) => left.id.localeCompare(right.id));

  const expectedEconomics = PHASE_0_BASELINE_BUSINESSES.map(([
    id, baselineSectorId, costMantissa, costExponent,
    revenueMantissa, revenueExponent, grossMargin, baseCapacity, costGrowth,
  ]) => ({
    id,
    sectorId: PHASE_1_SECTOR_MOVES[id] ?? baselineSectorId,
    baseCost: { m: costMantissa, e: costExponent },
    baseRevenue: { m: revenueMantissa, e: revenueExponent },
    baseExpenses: {
      m: revenueMantissa * Math.max(0.05, 1 - grossMargin),
      e: revenueExponent,
    },
    baseAssetValue: { m: costMantissa * 1.15, e: costExponent },
    baseBranchCost: { m: costMantissa * 8, e: costExponent },
    levelCostBase: { m: costMantissa * 4, e: costExponent },
    costGrowth,
    branchCostGrowth: 2.35,
    levelCostGrowth: 1.9,
    baseCapacity,
  })).sort((left, right) => left.id.localeCompare(right.id));

  assert.deepEqual(actualEconomics, expectedEconomics);
  assert.deepEqual(Object.keys(PHASE_1_SECTOR_MOVES).sort(), [
    'advanced_research_center', 'biotechnology', 'food_manufacturing',
    'global_marketplace', 'subscription_media',
  ]);
  for (const business of BUSINESSES) {
    assert.equal(BUSINESS_MAP[business.id], business, `Business map drift: ${business.id}`);
    assert.equal(SECTOR_MAP[business.sectorId]?.id, business.sectorId);
  }
});

test('legacy Life Sciences requirements aggregate Healthcare and Frontier ownership and levels', () => {
  const state = createInitialState();
  const healthcare = BUSINESSES.find((business) => business.sectorId === 'healthcare');
  const biotechnology = BUSINESSES.find((business) => business.id === 'biotechnology');
  const researchCenter = BUSINESSES.find((business) => business.id === 'advanced_research_center');
  assert.ok(healthcare && biotechnology && researchCenter);

  for (const [business, level] of [[healthcare, 2], [biotechnology, 3], [researchCenter, 4]] as const) {
    const current = state.businesses[business.id];
    state.businesses[business.id] = { ...current, owned: 1, level };
  }

  assert.equal(getLifeSciencesOwnedCompanyCount(state), 3);
  assert.equal(getLifeSciencesIndustryLevel(state), 9);
});
