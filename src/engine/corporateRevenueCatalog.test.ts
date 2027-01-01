import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber } from './bigNum';
import {
  CORPORATE_REVENUE_GROUPS,
  CORPORATE_REVENUE_GROUP_MAP,
  evaluateCorporateRevenueGroups,
  getCorporateRevenueGroup,
  resolveDefaultGroupForLaunch,
} from './corporateRevenueCatalog';
import { computeEconomy } from './economy';
import { createInitialState } from './gameEngine';

test('Corporate Revenue catalog defines exactly 16 integrated groups (6 main + 10 special)', () => {
  assert.equal(CORPORATE_REVENUE_GROUPS.length, 16);
  const mainGroups = CORPORATE_REVENUE_GROUPS.filter((g) => g.tier === 'MAIN');
  const specialGroups = CORPORATE_REVENUE_GROUPS.filter((g) => g.tier === 'SPECIAL');
  assert.equal(mainGroups.length, 6);
  assert.equal(specialGroups.length, 10);

  const uniqueIds = new Set(CORPORATE_REVENUE_GROUPS.map((g) => g.id));
  assert.equal(uniqueIds.size, 16);

  const restaurant = getCorporateRevenueGroup('restaurant_culinary');
  assert.ok(restaurant);
  assert.equal(restaurant.tier, 'SPECIAL');
  assert.deepEqual([...restaurant.subModules], [
    'Catering',
    'Delivery Logistics',
    'Franchising',
    'Brand Royalty',
    'Food Product Licensing',
    'Facility Leasing',
  ]);

  const entertainment = getCorporateRevenueGroup('entertainment_gaming');
  assert.ok(entertainment);
  assert.equal(entertainment.tier, 'SPECIAL');
  assert.deepEqual([...entertainment.subModules], [
    'Broadcast Rights',
    'Sponsorships',
    'In-Stream Advertising',
    'Content Licensing',
    'Merchandise',
    'Event Ticketing',
    'VIP Hospitality',
    'Digital Streaming',
  ]);

  assert.equal(CORPORATE_REVENUE_GROUP_MAP.restaurant_culinary.id, 'restaurant_culinary');
  assert.equal(
    resolveDefaultGroupForLaunch('restaurant', 'food', 'DISTRIBUTION_PARTNERSHIP').id,
    'restaurant_culinary'
  );
  assert.equal(
    resolveDefaultGroupForLaunch('creator_studio', 'education_media', 'DISTRIBUTION_PARTNERSHIP').id,
    'entertainment_gaming'
  );
});

test('evaluateCorporateRevenueGroups reports accurate status gates without fictional revenue', () => {
  const initial = createInitialState(1_800_000_000_000);
  const lockedEval = evaluateCorporateRevenueGroups(initial, computeEconomy(initial), false);
  assert.equal(lockedEval.length, 16);
  assert.equal(lockedEval.every((entry) => entry.status === 'LOCKED'), true);

  const unlockedNoBiz = evaluateCorporateRevenueGroups(initial, computeEconomy(initial), true);
  const mainEligibleNoBiz = unlockedNoBiz.filter(
    (entry) => entry.group.tier === 'MAIN' && entry.status === 'ELIGIBLE'
  );
  assert.equal(mainEligibleNoBiz.length, 5);
  assert.equal(
    mainEligibleNoBiz.every((entry) => entry.recommendedBusinessId === 'player-holding'),
    true
  );
  assert.equal(
    unlockedNoBiz.find((entry) => entry.group.id === 'autonomous_intelligence')?.status,
    'REQUIRES_RESEARCH'
  );
  const specialNoBiz = unlockedNoBiz.filter((entry) => entry.group.tier === 'SPECIAL');
  assert.equal(
    specialNoBiz.every(
      (entry) => entry.status === 'REQUIRES_BUSINESS' || entry.status === 'REQUIRES_RESEARCH'
    ),
    true
  );

  const withRestaurant = {
    ...initial,
    cash: fromNumber(500_000),
    businesses: { ...initial.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const evalWithRestaurant = evaluateCorporateRevenueGroups(
    withRestaurant,
    computeEconomy(withRestaurant),
    true
  );
  const restaurantGroup = evalWithRestaurant.find((g) => g.group.id === 'restaurant_culinary');
  assert.equal(restaurantGroup?.status, 'ELIGIBLE');
  assert.equal(restaurantGroup?.matchingBusinessIds.includes('restaurant'), true);

  const aiGroup = evalWithRestaurant.find((g) => g.group.id === 'autonomous_intelligence');
  assert.equal(aiGroup?.status, 'REQUIRES_RESEARCH');
});
