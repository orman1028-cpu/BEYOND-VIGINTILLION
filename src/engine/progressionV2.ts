import { SECTORS } from './data/industries';
import { ESSENTIAL_SERVICES } from './data/essentialServices';
import { getLifeSciencesIndustryLevel, getSectorIndustryLevel, hasCompletedResearchNode } from './requirements';
import type { GameState, SectorId } from './types';

export type SynergyMechanism =
  | 'cost'
  | 'capacity'
  | 'reliability'
  | 'yield'
  | 'productivity'
  | 'demand_reach';

/**
 * Explicit hard stacking caps per operational synergy mechanism (Phase 8).
 * Values are explicit BALANCE_PARAMETER bounds preventing runaway global bonuses.
 */
export const MAX_SYNERGY_STACK_CAPS: Readonly<Record<SynergyMechanism, number>> = {
  cost: 0.35, // max 35% cost reduction
  capacity: 0.5, // max +50% throughput/capacity
  reliability: 0.3, // max +30% uptime/reliability
  yield: 0.25, // max +25% conversion yield
  productivity: 0.4, // max +40% operational productivity
  demand_reach: 0.45, // max +45% addressable demand reach
};

export interface SynergyBonusEntry {
  sourceSectorId: SectorId | 'life_sciences_combined';
  targetSectorId: SectorId | 'all';
  mechanism: SynergyMechanism;
  rawBonus: number;
  label: string;
}

export interface BoundedSynergyEvaluation {
  appliedEntries: SynergyBonusEntry[];
  deduplicatedCount: number;
  totalsByMechanism: Record<SynergyMechanism, number>;
  cappedMechanisms: SynergyMechanism[];
}

export function mapSynergyStatToMechanism(stat: string): SynergyMechanism {
  const s = stat.toLowerCase();
  if (s.includes('cost') || s.includes('expense') || s.includes('cogs')) return 'cost';
  if (s.includes('capacity') || s.includes('throughput') || s.includes('logistics')) return 'capacity';
  if (s.includes('reliability') || s.includes('uptime') || s.includes('stability')) return 'reliability';
  if (s.includes('yield') || s.includes('efficiency') || s.includes('quality')) return 'yield';
  if (s.includes('demand') || s.includes('reach') || s.includes('market') || s.includes('revenue')) return 'demand_reach';
  return 'productivity';
}

/**
 * Applies each synergy at most once per (source, target, mechanism) key and caps
 * cumulative stacking strictly within MAX_SYNERGY_STACK_CAPS.
 */
export function evaluateBoundedSynergyStack(
  entries: ReadonlyArray<SynergyBonusEntry>
): BoundedSynergyEvaluation {
  const seenKeys = new Set<string>();
  const appliedEntries: SynergyBonusEntry[] = [];
  let deduplicatedCount = 0;

  const totalsByMechanism: Record<SynergyMechanism, number> = {
    cost: 0,
    capacity: 0,
    reliability: 0,
    yield: 0,
    productivity: 0,
    demand_reach: 0,
  };

  for (const entry of entries) {
    const key = `${entry.sourceSectorId}:${entry.targetSectorId}:${entry.mechanism}`;
    if (seenKeys.has(key)) {
      deduplicatedCount += 1;
      continue;
    }
    seenKeys.add(key);
    const safeBonus = Number.isFinite(entry.rawBonus) ? Math.max(0, entry.rawBonus) : 0;
    appliedEntries.push({ ...entry, rawBonus: safeBonus });
    totalsByMechanism[entry.mechanism] += safeBonus;
  }

  const cappedMechanisms: SynergyMechanism[] = [];
  for (const mech of Object.keys(MAX_SYNERGY_STACK_CAPS) as SynergyMechanism[]) {
    const cap = MAX_SYNERGY_STACK_CAPS[mech];
    if (totalsByMechanism[mech] > cap) {
      totalsByMechanism[mech] = cap;
      cappedMechanisms.push(mech);
    }
  }

  return {
    appliedEntries,
    deduplicatedCount,
    totalsByMechanism,
    cappedMechanisms,
  };
}

export interface LifeSciencesLegacyEntitlement {
  lifeSciencesCombinedLevel: number;
  appliedOnceAcrossBothSectors: true;
  hasGenomicsUpgrade: boolean;
  legacyHealthcareMerged: boolean;
  publicEssentialHealthcareIntact: boolean;
  synergyEntries: SynergyBonusEntry[];
}

/**
 * Preserves legacy Healthcare synergy, corp_health_genomics upgrade, mergedSectors: healthcare,
 * and public EssentialServiceId 'healthcare' without duplicating bonuses across healthcare + frontier_biotech.
 */
export function evaluateLifeSciencesLegacyEntitlement(
  state: GameState
): LifeSciencesLegacyEntitlement {
  const lifeSciencesCombinedLevel = getLifeSciencesIndustryLevel(state);
  const hasGenomicsUpgrade = state.upgrades.includes('corp_health_genomics');
  const legacyHealthcareMerged = state.corporate.mergers.includes('merger_interstellar_house') ||
    state.management.mergedSectors.includes('healthcare');

  const publicEssentialHealthcareIntact = ESSENTIAL_SERVICES.some(
    (def) => def.id === 'healthcare'
  );

  // Applied ONCE under sourceSectorId 'life_sciences_combined', never once per split sector!
  const productivityBonus = Math.min(0.25, lifeSciencesCombinedLevel * 0.015);
  const reliabilityBonus = hasGenomicsUpgrade ? 0.08 : 0;

  const synergyEntries: SynergyBonusEntry[] = [];
  if (productivityBonus > 0) {
    synergyEntries.push({
      sourceSectorId: 'life_sciences_combined',
      targetSectorId: 'all',
      mechanism: 'productivity',
      rawBonus: productivityBonus,
      label: 'Combined Life Sciences workforce vitality (applied once)',
    });
  }
  if (reliabilityBonus > 0) {
    synergyEntries.push({
      sourceSectorId: 'life_sciences_combined',
      targetSectorId: 'healthcare',
      mechanism: 'reliability',
      rawBonus: reliabilityBonus,
      label: 'Legacy corp_health_genomics entitlement preserved',
    });
  }

  return {
    lifeSciencesCombinedLevel,
    appliedOnceAcrossBothSectors: true,
    hasGenomicsUpgrade,
    legacyHealthcareMerged,
    publicEssentialHealthcareIntact,
    synergyEntries,
  };
}

export const FRONTIER_REQUIRED_RESEARCH_NODE_ID = 'cosmic_orbital_manufacturing';

export interface FrontierUnlockEvaluationV2 {
  unlocked: boolean;
  grandfathered: boolean;
  healthcareReady: boolean;
  aerospaceReady: boolean;
  techOrEnergyReady: boolean;
  researchMilestoneMet: boolean;
  requiredResearchNodeId: string;
  missingReasons: string[];
}

/**
 * Late-game Frontier Biotech unlock evaluator (Phase 8).
 * - Requires Healthcare + Aerospace + (Tech or Energy) readiness AND named research node
 *   'cosmic_orbital_manufacturing' (never a generic completed-research count!).
 * - Legacy players who already own biotechnology or advanced_research_center remain grandfathered.
 */
export function evaluateFrontierSectorUnlockV2(state: GameState): FrontierUnlockEvaluationV2 {
  const grandfathered =
    (state.businesses.biotechnology?.owned ?? 0) > 0 ||
    (state.businesses.advanced_research_center?.owned ?? 0) > 0;

  const healthcareReady = getSectorIndustryLevel(state, 'healthcare') >= 4;
  const aerospaceReady = getSectorIndustryLevel(state, 'aerospace') >= 2;
  const techOrEnergyReady =
    getSectorIndustryLevel(state, 'tech') >= 4 || getSectorIndustryLevel(state, 'energy') >= 4;
  const researchMilestoneMet = hasCompletedResearchNode(state, FRONTIER_REQUIRED_RESEARCH_NODE_ID);

  const missingReasons: string[] = [];
  if (!healthcareReady) missingReasons.push('Requires Healthcare industry level >= 4');
  if (!aerospaceReady) missingReasons.push('Requires Aerospace industry level >= 2');
  if (!techOrEnergyReady) missingReasons.push('Requires Tech or Energy industry level >= 4');
  if (!researchMilestoneMet) {
    missingReasons.push(`Requires research node completed: ${FRONTIER_REQUIRED_RESEARCH_NODE_ID}`);
  }

  return {
    unlocked: grandfathered || missingReasons.length === 0,
    grandfathered,
    healthcareReady,
    aerospaceReady,
    techOrEnergyReady,
    researchMilestoneMet,
    requiredResearchNodeId: FRONTIER_REQUIRED_RESEARCH_NODE_ID,
    missingReasons: grandfathered ? [] : missingReasons,
  };
}

export function validateProgressionDagV2(): {
  ok: boolean;
  sectorCount: number;
  displayOrder: SectorId[];
  topologicalOrder: SectorId[];
  hasCycle: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const validIds = new Set(SECTORS.map((s) => s.id));
  const inDegree = new Map<SectorId, number>();
  const adjacency = new Map<SectorId, SectorId[]>();

  for (const sector of SECTORS) {
    inDegree.set(sector.id, 0);
    adjacency.set(sector.id, []);
  }

  for (const sector of SECTORS) {
    for (const req of sector.unlockRequirements ?? []) {
      if (req.type === 'sector_unlocked' && req.targetId) {
        const dep = req.targetId as SectorId;
        if (!validIds.has(dep)) {
          errors.push(`Sector ${sector.id} depends on unknown sector ${dep}`);
          continue;
        }
        adjacency.get(dep)!.push(sector.id);
        inDegree.set(sector.id, (inDegree.get(sector.id) ?? 0) + 1);
      }
    }
  }

  const queue: SectorId[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const topologicalOrder: SectorId[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topologicalOrder.push(curr);
    for (const next of adjacency.get(curr) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  const hasCycle = topologicalOrder.length !== SECTORS.length;
  if (hasCycle) {
    errors.push('Cycle detected in sector unlock dependency graph');
  }

  return {
    ok: !hasCycle && errors.length === 0,
    sectorCount: SECTORS.length,
    displayOrder: SECTORS.map((s) => s.id),
    topologicalOrder,
    hasCycle,
    errors,
  };
}
