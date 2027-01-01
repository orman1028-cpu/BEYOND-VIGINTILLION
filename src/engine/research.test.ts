import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, gt, ZERO } from './bigNum';
import { computeEconomy } from './economy';
import { createInitialState, advanceTick, claimOfflineProgress } from './gameEngine';
import type { GameState } from './types';
import {
  advanceResearch,
  getResearchNodeReadiness,
  getResearchPointsPerSecond,
  isResearchCompleted,
  orderResearchMaterials,
  startResearch,
  validateResearchDependencyGraph,
} from './research';
import { calculateOfflineProgress } from './idle';
import { encodeEnvelope, parseEnvelopeString, SAVE_SCHEMA_VERSION } from './saveManager';

function researchReadyState(now = 1_000_000): GameState {
  const initial = createInitialState(now);
  return {
    ...initial,
    cash: fromNumber(1_000_000_000),
    essentialServices: {
      ...initial.essentialServices,
      enabled: true,
      population: ZERO,
      governmentBudget: fromNumber(1_000_000_000),
      facilities: {
        ...initial.essentialServices.facilities,
        electricity: { facilities: 1, condition: 1, reserves: 0 },
        clean_water: { facilities: 1, condition: 1, reserves: 0 },
        communications: { facilities: 1, condition: 1, reserves: 0 },
      },
    },
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
    },
    research: {
      ...initial.research,
      facilities: { basicLab: 1, advancedLab: 0, quantumLab: 0 },
      activeResearch: { nodeId: 'core_diagnostics', progress: ZERO },
    },
  };
}

test('Research dependency graph is complete and acyclic', () => {
  const result = validateResearchDependencyGraph();
  assert.equal(result.valid, true, JSON.stringify(result));
  assert.equal(result.cycles.length, 0);
  assert.equal(result.invalidReferences.length, 0);
});

test('Research cannot start before lab, utility, material and technology prerequisites are met', () => {
  const initial = createInitialState(1_000);
  const readiness = getResearchNodeReadiness(initial, 'core_diagnostics');
  assert.equal(readiness.ready, false);
  const result = startResearch(initial, 'core_diagnostics');
  assert.equal(result.ok, false);
  assert.equal(result.state, initial);
});

test('Research material procurement requires an active industrial supplier and charges cash', () => {
  const initial = createInitialState(1_000);
  const seeded = {
    ...initial,
    cash: fromNumber(10_000),
    businesses: { food_factory: { owned: 1, level: 1, branches: 1 } },
  };
  const beforeWealth = computeEconomy(seeded).totalWealth;
  const result = orderResearchMaterials(seeded, 'steel', 10);
  assert.equal(result.ok, true, result.message);
  assert.equal(eq(result.state.research.materials.steel, fromNumber(10)), true);
  assert.equal(eq(result.state.cash, fromNumber(7_500)), true);
  // Procurement converts cash into material inventory; it must not destroy book wealth.
  assert.equal(eq(computeEconomy(result.state).totalWealth, beforeWealth), true);
  const blocked = orderResearchMaterials(initial, 'steel', 10);
  assert.equal(blocked.ok, false);
});

test('Research points are generated only with funded facilities and functioning utilities', () => {
  const state = researchReadyState();
  const economy = computeEconomy(state);
  const output = getResearchPointsPerSecond(state, economy);
  assert.equal(gt(output, ZERO), true);
  const inactive = {
    ...state,
    essentialServices: { ...state.essentialServices, enabled: false },
  };
  assert.equal(eq(getResearchPointsPerSecond(inactive, computeEconomy(inactive)), ZERO), true);
});

test('Research completion consumes generated RP and activates a permanent technology effect', () => {
  const state = researchReadyState();
  const nextResearch = advanceResearch(state, computeEconomy(state), 300);
  assert.equal(nextResearch.completedResearch.includes('core_diagnostics'), true);
  assert.equal(nextResearch.activeResearch, null);
  assert.equal(gt(nextResearch.lifetimePoints, ZERO), true);
  assert.equal(gt(nextResearch.points, ZERO), true);
  const completed = { ...state, research: nextResearch };
  assert.equal(isResearchCompleted(completed, 'core_diagnostics'), true);
  assert.equal(gt(computeEconomy(completed).clickIncome, computeEconomy(state).clickIncome), true);
});

test('Existing Auto Core upgrades are recognized by the R&D tree without losing their effects', () => {
  const initial = createInitialState(1_000);
  const legacy = { ...initial, upgrades: ['auto_executive_assistant', 'auto_algorithmic_desk', 'auto_quantum_core'] };
  assert.equal(isResearchCompleted(legacy, 'core_assisted'), true);
  assert.equal(isResearchCompleted(legacy, 'core_algorithmic'), true);
  assert.equal(isResearchCompleted(legacy, 'core_quantum'), true);
  assert.equal(computeEconomy(legacy).autoClickRate, 20);
});

test('R&D facilities, materials, active project and completed nodes survive save/load migration', () => {
  const state = researchReadyState();
  const mutated = {
    ...state,
    research: {
      ...state.research,
      points: fromNumber(125),
      lifetimePoints: fromNumber(900),
      materials: { ...state.research.materials, steel: fromNumber(42) },
      completedResearch: ['core_diagnostics'],
      activeResearch: null,
    },
  };
  const restored = parseEnvelopeString(encodeEnvelope(mutated));
  assert.ok(restored);
  assert.equal(restored.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(restored.research.facilities.basicLab, 1);
  assert.equal(eq(restored.research.points, fromNumber(125)), true);
  assert.equal(eq(restored.research.materials.steel, fromNumber(42)), true);
  assert.equal(restored.research.completedResearch.includes('core_diagnostics'), true);
});

test('Online and offline simulation accrue identical R&D progress', () => {
  const initial = researchReadyState(5_000_000);
  const duration = 60;
  let online: GameState = initial;
  for (let second = 0; second < duration; second += 1) {
    online = advanceTick(online, 1);
  }
  const report = calculateOfflineProgress(initial, initial.lastSavedTimestamp + duration * 1000);
  assert.ok(report);
  const offline = claimOfflineProgress(initial, report, initial.lastSavedTimestamp + duration * 1000);
  assert.equal(eq(online.research.points, offline.research.points), true);
  assert.equal(eq(online.research.lifetimePoints, offline.research.lifetimePoints), true);
  assert.equal(eq(online.research.activeResearch?.progress ?? ZERO, offline.research.activeResearch?.progress ?? ZERO), true);
});
