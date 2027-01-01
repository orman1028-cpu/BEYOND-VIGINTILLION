import test from 'node:test';
import assert from 'node:assert/strict';
import { computeEconomy } from '../engine/economy';
import { buyBusiness, createInitialState } from '../engine/gameEngine';
import { fromNumber } from '../engine/bigNum';
import {
  clampSpotlightRect,
  clearOnboardingDismissed,
  ONBOARDING_DISMISSED_STORAGE_KEY,
  pickVisibleTourTarget,
  readOnboardingDismissed,
  resolveTourCardPlacement,
  writeOnboardingDismissed,
  type StorageLike,
} from './onboarding';
import { evaluateOnboardingSteps } from './uiLogic';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('Blocked storage');
    },
    setItem: () => {
      throw new Error('Quota exceeded');
    },
    removeItem: () => {
      throw new Error('Blocked storage');
    },
  };
}

test('onboarding persistence helpers safely read, write, clear, and survive restricted storage', () => {
  const storage = createMemoryStorage();
  assert.equal(readOnboardingDismissed(storage), false);

  assert.equal(writeOnboardingDismissed(true, storage), true);
  assert.equal(storage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY), '1');
  assert.equal(readOnboardingDismissed(storage), true);

  assert.equal(clearOnboardingDismissed(storage), true);
  assert.equal(storage.getItem(ONBOARDING_DISMISSED_STORAGE_KEY), null);
  assert.equal(readOnboardingDismissed(storage), false);

  const blocked = createThrowingStorage();
  assert.equal(readOnboardingDismissed(blocked), false);
  assert.equal(writeOnboardingDismissed(true, blocked), false);
  assert.equal(clearOnboardingDismissed(blocked), false);
});

test('resolveTourCardPlacement keeps dialog clear of the spotlight target', () => {
  // Bottom command dock -> move dialog to top
  assert.equal(
    resolveTourCardPlacement({ top: 820, left: 0, width: 1440, height: 64 }, 900),
    'top'
  );
  // Top header / milestone bar -> keep dialog at bottom
  assert.equal(
    resolveTourCardPlacement({ top: 0, left: 0, width: 1440, height: 56 }, 900),
    'bottom'
  );
  // Missing rect -> default safely to bottom
  assert.equal(resolveTourCardPlacement(null, 900), 'bottom');
});

test('clampSpotlightRect prevents edge overflow and negative coordinates', () => {
  const clamped = clampSpotlightRect(
    { top: 1, left: -10, width: 1500, height: 48 },
    1440,
    900,
    4
  );
  assert.equal(clamped.top, 4);
  assert.equal(clamped.left, 4);
  assert.equal(clamped.width, 1432);
  assert.equal(clamped.height, 49);
});

test('pickVisibleTourTarget skips hidden zero-size desktop header and resolves mobile fallback', () => {
  const found = pickVisibleTourTarget(
    ['workspace-bar', 'workspace-bar-mobile'],
    (target) =>
      target === 'workspace-bar'
        ? { element: 'desktop', rect: { top: 0, left: 0, width: 0, height: 0 } }
        : { element: 'mobile', rect: { top: 0, left: 0, width: 390, height: 54 } }
  );
  assert.deepEqual(found, {
    target: 'workspace-bar-mobile',
    element: 'mobile',
    rect: { top: 0, left: 0, width: 390, height: 54 },
  });
});

test('evaluateOnboardingSteps recognizes advanced/quantum labs, career earnings, and secondary R&D route', () => {
  const base = createInitialState();
  const careerEarned = {
    ...base,
    lifetimeEarned: fromNumber(100),
    research: {
      ...base.research,
      facilities: { ...base.research.facilities, advancedLab: 1 },
    },
  };
  const steps = evaluateOnboardingSteps(careerEarned, computeEconomy(careerEarned));
  const mint = steps.find((s) => s.id === 'mint_capital');
  const infraRd = steps.find((s) => s.id === 'infrastructure_rd');

  assert.equal(mint?.done, true);
  assert.equal(infraRd?.done, true);
  assert.equal(infraRd?.targetTab, 'infrastructure');
  assert.equal(infraRd?.secondaryTargetTab, 'research');
  assert.equal(infraRd?.secondaryCtaLabel, 'Open R&D');
});

test('evaluateOnboardingSteps recognizes quantumLab directly without basicLab', () => {
  const base = createInitialState();
  const quantumOnly = {
    ...base,
    research: {
      ...base.research,
      facilities: { ...base.research.facilities, quantumLab: 1 },
    },
  };
  const steps = evaluateOnboardingSteps(quantumOnly, computeEconomy(quantumOnly));
  assert.equal(steps.find((s) => s.id === 'infrastructure_rd')?.done, true);
});

test('evaluateOnboardingSteps keeps scale_operations incomplete after first $235K Restaurant purchase', () => {
  const funded = { ...createInitialState(), cash: fromNumber(500_000) };
  const buyRes = buyBusiness(funded, 'restaurant', 1);
  assert.equal(buyRes.ok, true);

  const afterFirst = evaluateOnboardingSteps(buyRes.state, computeEconomy(buyRes.state));
  assert.equal(afterFirst.find((s) => s.id === 'acquire_business')?.done, true);
  assert.equal(afterFirst.find((s) => s.id === 'scale_operations')?.done, false);

  const withUpgrade = {
    ...buyRes.state,
    upgrades: ['click_polished_ledger'],
  };
  const afterUpgrade = evaluateOnboardingSteps(withUpgrade, computeEconomy(withUpgrade));
  assert.equal(afterUpgrade.find((s) => s.id === 'scale_operations')?.done, true);

  const withBranch = {
    ...buyRes.state,
    businesses: {
      ...buyRes.state.businesses,
      restaurant: {
        ...buyRes.state.businesses.restaurant!,
        branches: 2,
      },
    },
  };
  const afterBranch = evaluateOnboardingSteps(withBranch, computeEconomy(withBranch));
  assert.equal(afterBranch.find((s) => s.id === 'scale_operations')?.done, true);
});
