import assert from 'node:assert/strict';
import test from 'node:test';
import {
  consolidateGroupStatements,
  evaluateArchetypeUnitEconomics,
  sumArchetypeOperatingCosts,
} from './accounting';

test('Phase 5 marketplace recognizes take-rate fee, never GMV as operating revenue', () => {
  const res = evaluateArchetypeUnitEconomics({
    businessId: 'global_marketplace',
    gmv: 1_000_000,
    takeOrFeeRatePct: 8,
    costDrivers: { powerAndCooling: 5_000, payroll: 15_000, compliance: 2_000 },
  });
  assert.equal(res.revenueBasis, 'GMV_TAKE_RATE');
  assert.equal(res.gmv, 1_000_000);
  assert.equal(res.grossSales, 1_000_000);
  assert.equal(res.recognizedRevenue, 80_000);
  assert.equal(res.feeIncome, 80_000);
  assert.equal(res.recognitionGuardrailApplied, true);
});

test('Phase 5 ADR-001 freight_forwarder excludes carrier pass-through from recognized revenue', () => {
  const res = evaluateArchetypeUnitEconomics({
    businessId: 'freight_forwarder',
    freightPassThrough: 500_000,
    takeOrFeeRatePct: 10,
    costDrivers: { payroll: 12_000, compliance: 3_000 },
  });
  assert.equal(res.freightPassThrough, 500_000);
  assert.equal(res.feeIncome, 50_000);
  assert.equal(res.recognizedRevenue, 50_000);
  assert.equal(res.grossSales, 550_000);
  assert.equal(res.recognitionGuardrailApplied, true);
});

test('Phase 5 ADR-002 global_financial_corp recognizes fee only with explicit capital mandate', () => {
  const noMandate = evaluateArchetypeUnitEconomics({
    businessId: 'global_financial_corp',
    capitalMarketsPrincipal: 10_000_000,
    takeOrFeeRatePct: 2,
    hasExplicitCapitalMandate: false,
  });
  assert.equal(noMandate.recognizedRevenue, 0);
  assert.equal(noMandate.feeIncome, 0);
  assert.equal(noMandate.capitalMarketsPrincipal, 10_000_000);

  const withMandate = evaluateArchetypeUnitEconomics({
    businessId: 'global_financial_corp',
    capitalMarketsPrincipal: 10_000_000,
    takeOrFeeRatePct: 2,
    hasExplicitCapitalMandate: true,
  });
  assert.equal(withMandate.recognizedRevenue, 200_000);
  assert.equal(withMandate.feeIncome, 200_000);
  assert.equal(withMandate.capitalMarketsPrincipal, 10_000_000);
});

test('Phase 5 segregates AUM, deposits, and premiums from operating revenue', () => {
  const assetMgr = evaluateArchetypeUnitEconomics({
    businessId: 'asset_management',
    aum: 50_000_000,
    takeOrFeeRatePct: 1.5,
  });
  assert.equal(assetMgr.aum, 50_000_000);
  assert.equal(assetMgr.recognizedRevenue, 750_000);

  const bank = evaluateArchetypeUnitEconomics({
    businessId: 'banking',
    deposits: 20_000_000,
    grossSales: 800_000, // net interest margin spread income
  });
  assert.equal(bank.deposits, 20_000_000);
  assert.equal(bank.recognizedRevenue, 800_000);

  const costs = sumArchetypeOperatingCosts({
    inputCommodities: 100,
    energy: 20,
    yieldLoss: 5,
    waste: 3,
    spoilage: 7,
    fuel: 15,
    powerAndCooling: 10,
    payroll: 40,
    rent: 25,
    compliance: 12,
    financing: 8,
  });
  assert.equal(costs.variableDirectCost, 160);
  assert.equal(costs.fixedAndOverheadCost, 85);
  assert.equal(costs.totalOperatingCost, 245);
});

test('Phase 5 ADR-004 IFRS-10 consolidation eliminates intercompany revenue, cash, receivables, and unrealized profit', () => {
  const res = consolidateGroupStatements(
    [
      {
        entityId: 'ent_agri',
        businessId: 'agri_plantation',
        externalRevenue: 0,
        externalCogs: 0,
        externalOperatingExpense: 0,
        externalReceivables: 0,
        externalPayables: 0,
        externalOperatingCashFlow: 0,
      },
      {
        entityId: 'ent_food_mfg',
        businessId: 'food_manufacturing',
        externalRevenue: 200,
        externalCogs: 0,
        externalOperatingExpense: 0,
        externalReceivables: 50,
        externalPayables: 20,
        externalOperatingCashFlow: 150,
      },
    ],
    [
      {
        id: 'ic_1',
        sellerEntityId: 'ent_agri',
        buyerEntityId: 'ent_food_mfg',
        productId: 'raw_agri_commodities',
        transferPriceTotal: 150,
        sellerCostBasis: 100,
        unsoldInventoryFraction: 0.4,
        settledInCash: false,
      },
    ]
  );

  // Standalone sums are inflated by intercompany billing
  assert.equal(res.standaloneSumRevenue, 350);
  assert.equal(res.standaloneSumProfit, 160);

  // Eliminations remove internal revenue, unsettled receivables/payables, and $20 unrealized profit
  assert.equal(res.eliminations.eliminatedRevenue, 150);
  assert.equal(res.eliminations.eliminatedReceivables, 150);
  assert.equal(res.eliminations.eliminatedPayables, 150);
  assert.equal(res.eliminations.eliminatedUnrealizedInventoryProfit, 20);

  // Consolidated reflects external sales ($200) and realized cost ($60) only -> Profit = $140
  assert.equal(res.consolidatedRevenue, 200);
  assert.equal(res.consolidatedCogs, 60);
  assert.equal(res.consolidatedProfit, 140);
  assert.equal(res.consolidatedReceivables, 50);
  assert.equal(res.consolidatedPayables, 20);
  assert.equal(res.externalRevenueReconciles, true);
  assert.equal(res.internalMarginEliminated, true);
});

test('Phase 5 revenueBasis and archetypeId match businessContractRegistry across all 92 businesses', async () => {
  const { BUSINESSES } = await import('../data/industries');
  const { getUnitEconomicsProfile } = await import('../contracts/businessContractRegistry');
  for (const biz of BUSINESSES) {
    const profile = getUnitEconomicsProfile(biz.id);
    assert.ok(profile, `Missing contract profile for ${biz.id}`);
    const evaluated = evaluateArchetypeUnitEconomics({ businessId: biz.id });
    assert.equal(evaluated.revenueBasis, profile.revenueBasis, `revenueBasis drift for ${biz.id}`);
    assert.equal(evaluated.archetypeId, profile.archetypeId, `archetypeId drift for ${biz.id}`);
    assert.equal(
      evaluated.evidenceClass,
      profile.simulationCalibration.evidenceClass,
      `evidenceClass drift for ${biz.id}`
    );
  }
});
