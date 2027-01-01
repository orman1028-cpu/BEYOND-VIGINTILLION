import assert from 'node:assert/strict';
import test from 'node:test';
import { fromNumber } from './bigNum';
import { createInitialState } from './gameEngine';
import {
  FRONTIER_REQUIRED_RESEARCH_NODE_ID,
  MAX_SYNERGY_STACK_CAPS,
  evaluateBoundedSynergyStack,
  evaluateFrontierSectorUnlockV2,
  evaluateLifeSciencesLegacyEntitlement,
  mapSynergyStatToMechanism,
  validateProgressionDagV2,
} from './progressionV2';
import { evaluateRequirements, hasCompletedResearchNode } from './requirements';
import type { SectorId } from './types';

function emptySectorUnlocked(): Record<SectorId, boolean> {
  return {
    food: true,
    retail: false,
    services: false,
    professional: false,
    manufacturing: false,
    education_media: false,
    realestate: false,
    logistics: false,
    finance: false,
    energy: false,
    utilities: false,
    tech: false,
    healthcare: false,
    aerospace: false,
    frontier_biotech: false,
  };
}

test('Phase 8 synergy stacking deduplicates repeated keys and enforces mechanism caps', () => {
  const res = evaluateBoundedSynergyStack([
    { sourceSectorId: 'energy', targetSectorId: 'manufacturing', mechanism: 'cost', rawBonus: 0.2, label: 'Grid' },
    // Duplicate key must be ignored (anti-double-bonus)
    { sourceSectorId: 'energy', targetSectorId: 'manufacturing', mechanism: 'cost', rawBonus: 0.2, label: 'Grid dup' },
    { sourceSectorId: 'tech', targetSectorId: 'all', mechanism: 'cost', rawBonus: 0.3, label: 'AI optimization' },
  ]);
  assert.equal(res.deduplicatedCount, 1);
  assert.equal(res.appliedEntries.length, 2);
  // 0.2 + 0.3 = 0.5 capped strictly at MAX_SYNERGY_STACK_CAPS.cost (0.35)
  assert.equal(res.totalsByMechanism.cost, MAX_SYNERGY_STACK_CAPS.cost);
  assert.ok(res.cappedMechanisms.includes('cost'));
  assert.equal(mapSynergyStatToMechanism('logistics_capacity'), 'capacity');
  assert.equal(mapSynergyStatToMechanism('operating_cost'), 'cost');
});

test('Phase 8 preserves legacy Life Sciences combined level, corp_health_genomics, and public Healthcare once', () => {
  const s = createInitialState();
  s.businesses.clinic = { owned: 1, level: 2, branches: 1 };
  s.businesses.biotechnology = { owned: 1, level: 3, branches: 1 };
  s.upgrades.push('corp_health_genomics');
  s.management.mergedSectors.push('healthcare');

  const ent = evaluateLifeSciencesLegacyEntitlement(s);
  assert.equal(ent.lifeSciencesCombinedLevel, 5);
  assert.equal(ent.appliedOnceAcrossBothSectors, true);
  assert.equal(ent.hasGenomicsUpgrade, true);
  assert.equal(ent.legacyHealthcareMerged, true);
  assert.equal(ent.publicEssentialHealthcareIntact, true);

  // Even when evaluated twice, single-source keys prevent double-bonus
  const stacked = evaluateBoundedSynergyStack([...ent.synergyEntries, ...ent.synergyEntries]);
  assert.equal(stacked.deduplicatedCount, ent.synergyEntries.length);
});

test('Phase 8 named research_node_completed evaluator gates exact node ID, never generic count', () => {
  const s = createInitialState();
  s.research.completedResearch = ['some_other_node_1', 'some_other_node_2', 'some_other_node_3'];
  assert.equal(hasCompletedResearchNode(s, FRONTIER_REQUIRED_RESEARCH_NODE_ID), false);

  const evalBefore = evaluateRequirements(
    [{ type: 'research_node_completed', targetId: FRONTIER_REQUIRED_RESEARCH_NODE_ID, value: 1 }],
    {
      state: s,
      totalAssets: fromNumber(0),
      netIncomePerSec: fromNumber(0),
      sectorUnlocked: emptySectorUnlocked(),
    }
  );
  assert.equal(evalBefore.met, false);

  s.research.completedResearch.push(FRONTIER_REQUIRED_RESEARCH_NODE_ID);
  assert.equal(hasCompletedResearchNode(s, FRONTIER_REQUIRED_RESEARCH_NODE_ID), true);
  const evalAfter = evaluateRequirements(
    [{ type: 'research_node_completed', targetId: FRONTIER_REQUIRED_RESEARCH_NODE_ID, value: 1 }],
    {
      state: s,
      totalAssets: fromNumber(0),
      netIncomePerSec: fromNumber(0),
      sectorUnlocked: emptySectorUnlocked(),
    }
  );
  assert.equal(evalAfter.met, true);
});

test('Phase 8 Frontier unlock is late-game gated by Healthcare + Aerospace + Tech/Energy + exact node, with legacy grandfathering', () => {
  const fresh = createInitialState();
  fresh.businesses.clinic = { owned: 1, level: 4, branches: 1 };
  fresh.businesses.aerospace_manufacturing = { owned: 1, level: 2, branches: 1 };
  fresh.businesses.software_company = { owned: 1, level: 4, branches: 1 };
  fresh.research.completedResearch = ['unrelated_research_1', 'unrelated_research_2'];

  const blocked = evaluateFrontierSectorUnlockV2(fresh);
  assert.equal(blocked.unlocked, false);
  assert.equal(blocked.grandfathered, false);
  assert.equal(blocked.researchMilestoneMet, false);
  assert.equal(blocked.missingReasons.length, 1);

  fresh.research.completedResearch.push(FRONTIER_REQUIRED_RESEARCH_NODE_ID);
  const open = evaluateFrontierSectorUnlockV2(fresh);
  assert.equal(open.unlocked, true);
  assert.equal(open.researchMilestoneMet, true);

  // Legacy owner with biotechnology stays grandfathered even without new node
  const legacy = createInitialState();
  legacy.businesses.biotechnology = { owned: 1, level: 1, branches: 1 };
  const gf = evaluateFrontierSectorUnlockV2(legacy);
  assert.equal(gf.unlocked, true);
  assert.equal(gf.grandfathered, true);
  assert.equal(gf.missingReasons.length, 0);
});

test('Phase 8 15-sector dependency DAG is cycle-free and decoupled from display order', () => {
  const dag = validateProgressionDagV2();
  assert.equal(dag.ok, true, dag.errors.join('; '));
  assert.equal(dag.sectorCount, 15);
  assert.equal(dag.hasCycle, false);
  assert.equal(dag.topologicalOrder.length, 15);
  assert.equal(dag.displayOrder[14], 'frontier_biotech');
});
