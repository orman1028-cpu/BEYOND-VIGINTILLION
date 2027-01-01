import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateShopPrice, getCorporateRevenueEnginePriceUsd, getShopOfferPriceUsd, SHOP_PRICE_PROFILES, SHOP_PRICING_POLICY_VERSION } from './shopPricingEngine';

const EXPECTED_PRICES: Readonly<Record<string, number>> = {
  'executive-readiness-brief': 20, 'workforce-operations-brief': 15, 'governance-activity-brief': 18,
  'portfolio-intelligence-report': 30, 'research-progress-brief': 15, 'operations-resilience-report': 25,
  'executive-candidate-dossier': 30, 'sector-outlook-report': 25, 'workforce-skill-program': 50,
  'resilience-protocol': 120, 'founder-signature-asset': 45, 'chrono-boost': 35,
  'research-acceleration': 75, 'automation-capacity-license': 180, 'workforce-scout-service': 90,
};

test('the canonical 15-item Shop catalogue uses the versioned price ladder', () => {
  assert.equal(SHOP_PRICING_POLICY_VERSION, '1.1.0');
  assert.deepEqual(Object.keys(SHOP_PRICE_PROFILES).sort(), Object.keys(EXPECTED_PRICES).sort());
  for (const [id, expected] of Object.entries(EXPECTED_PRICES)) {
    const result = calculateShopPrice(SHOP_PRICE_PROFILES[id]);
    assert.ok(result, id + ' has a valid price profile');
    assert.equal(result.priceUsd, expected, id);
    assert.equal(result.policyVersion, SHOP_PRICING_POLICY_VERSION);
  }
});

test('urgency is a narrow static factor, not surge pricing', () => {
  const profile = SHOP_PRICE_PROFILES['resilience-protocol'];
  const low = calculateShopPrice({ ...profile, urgencyScore: 1 });
  const high = calculateShopPrice({ ...profile, urgencyScore: 5 });
  assert.ok(low && high);
  const ratio = high.rawPriceUsd / low.rawPriceUsd;
  assert.ok(ratio > 1.05 && ratio < 1.07);
});

test('invalid price metadata fails closed', () => {
  const profile = SHOP_PRICE_PROFILES['chrono-boost'];
  assert.equal(calculateShopPrice({ ...profile, urgencyScore: 6 }), null);
  assert.equal(calculateShopPrice({ ...profile, basePriceUsd: Number.NaN }), null);
  assert.equal(calculateShopPrice({ ...profile, roundingStepUsd: 0 }), null);
});

test('Corporate Revenue Engine has an approved fixed catalogue price equal to 10% of the Restaurant reference', () => {
  assert.equal(getCorporateRevenueEnginePriceUsd(), 23_500);
  assert.equal(getShopOfferPriceUsd('corporate-revenue-economics-engine'), 23_500);
});
