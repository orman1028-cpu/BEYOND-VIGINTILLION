/**
 * BEYOND VIGINTILLION — AUTONOMOUS MICRO-CIVILIZATION ENGINE (Phase 4)
 *
 * Implements deterministic, economically constrained individual NPC citizens
 * and local enterprises with real integer-cent wallets, zero-sum conservation
 * transfers, infrastructure-coupled needs, trust scores, and bounded batched
 * scheduling. Never mutates player balances, debt, or ownership.
 */

import type { GameState } from '../types';
import type {
  AutonomousAgentSnapshot,
  AutonomousCivilizationSnapshot,
  CausalDomainEvent,
} from './types';
import { extractWorldInfrastructureContext } from './worldContext';

const DEFAULT_MAX_AGENTS_PER_TICK = 4;

interface AgentSeed {
  id: string;
  name: string;
  role: AutonomousAgentSnapshot['role'];
  initialCents: number;
}

const CANONICAL_AGENT_SEEDS: readonly AgentSeed[] = [
  { id: 'cit-maya', name: 'Maya Lin', role: 'citizen', initialCents: 250_000 },
  { id: 'cit-arjun', name: 'Arjun Patel', role: 'citizen', initialCents: 180_000 },
  { id: 'cit-elena', name: 'Elena Novak', role: 'citizen', initialCents: 320_000 },
  { id: 'cit-darius', name: 'Darius Okafor', role: 'citizen', initialCents: 145_000 },
  { id: 'cit-hana', name: 'Hana Sato', role: 'citizen', initialCents: 290_000 },
  { id: 'cit-mateo', name: 'Mateo Silva', role: 'citizen', initialCents: 215_000 },
  { id: 'ent-harbor-grocer', name: 'Harbor Grocer Co.', role: 'merchant', initialCents: 1_200_000 },
  { id: 'ent-civic-transit', name: 'Civic Freight Guild', role: 'merchant', initialCents: 950_000 },
  { id: 'ent-metro-grid', name: 'Metro Grid Ops', role: 'utility_operator', initialCents: 1_600_000 },
  { id: 'ent-apex-staffing', name: 'Apex Staffing Desk', role: 'employer', initialCents: 1_400_000 },
  { id: 'ent-meridian-coop', name: 'Meridian Credit Co-op', role: 'financier', initialCents: 2_500_000 },
  { id: 'inst-civic-board', name: 'Civic Standards Board', role: 'regulator', initialCents: 800_000 },
];

export function createInitialAutonomousCivilization(): AutonomousCivilizationSnapshot {
  const agents: AutonomousAgentSnapshot[] = CANONICAL_AGENT_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    role: seed.role,
    walletCents: seed.initialCents,
    posture: 'STABLE',
    needs: {
      energy: 92,
      water: 95,
      liquidity: 85,
      stability: 90,
    },
    trustScore: 78,
    lastDecision: 'Monitoring local market equilibrium',
    lastDecisionTick: 0,
    completedTransactions: 0,
  }));
  const totalPoolCents = agents.reduce((sum, a) => sum + a.walletCents, 0);
  return {
    version: 1,
    tickCount: 0,
    cursor: 0,
    totalPoolCents,
    totalVolumeCents: 0,
    totalTransactions: 0,
    agents,
  };
}

/**
 * Verifies strict zero-sum integer-cent monetary conservation across all
 * autonomous agents. Returns false if any wallet is negative, non-integer, or
 * if the total money supply drifted from `totalPoolCents`.
 */
export function verifyAutonomousConservation(snapshot: AutonomousCivilizationSnapshot): {
  ok: boolean;
  actualTotalCents: number;
  expectedTotalCents: number;
  reason?: string;
} {
  let actualTotalCents = 0;
  for (const agent of snapshot.agents) {
    if (!Number.isSafeInteger(agent.walletCents) || agent.walletCents < 0) {
      return {
        ok: false,
        actualTotalCents: -1,
        expectedTotalCents: snapshot.totalPoolCents,
        reason: `Agent '${agent.id}' wallet became invalid (${agent.walletCents}).`,
      };
    }
    actualTotalCents += agent.walletCents;
  }
  if (actualTotalCents !== snapshot.totalPoolCents) {
    return {
      ok: false,
      actualTotalCents,
      expectedTotalCents: snapshot.totalPoolCents,
      reason: `Money conservation drift: expected ${snapshot.totalPoolCents}, actual ${actualTotalCents}.`,
    };
  }
  return {
    ok: true,
    actualTotalCents,
    expectedTotalCents: snapshot.totalPoolCents,
  };
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function pickCounterparty(
  agents: AutonomousAgentSnapshot[],
  actor: AutonomousAgentSnapshot,
  tick: number
): AutonomousAgentSnapshot | null {
  const candidates = agents.filter((a) => {
    if (a.id === actor.id) return false;
    if (actor.role === 'citizen') return a.role === 'merchant' || a.role === 'utility_operator';
    if (actor.role === 'merchant') return a.role === 'employer' || a.role === 'utility_operator';
    if (actor.role === 'employer') return a.role === 'citizen';
    if (actor.role === 'utility_operator') return a.role === 'merchant' || a.role === 'financier';
    if (actor.role === 'financier') return a.role === 'employer' || a.role === 'merchant';
    return a.role === 'utility_operator' || a.role === 'merchant';
  });
  if (candidates.length === 0) return null;
  const idx = Math.abs(tick + actor.id.charCodeAt(actor.id.length - 1)) % candidates.length;
  return candidates[idx];
}

function computeTransferCents(
  actor: AutonomousAgentSnapshot,
  stressed: boolean
): number {
  const maxAllowed = Math.floor(actor.walletCents * (stressed ? 0.04 : 0.08));
  if (maxAllowed <= 0) return 0;
  const target =
    actor.role === 'citizen'
      ? stressed
        ? 4_500
        : 8_000
      : actor.role === 'employer'
        ? 35_000
        : actor.role === 'financier'
          ? 45_000
          : 18_000;
  return Math.min(maxAllowed, target);
}

/**
 * Advances a bounded deterministic batch of autonomous NPC citizens and local
 * enterprises by one causal decision cycle. Enforces strict zero-sum integer
 * transfers and emits traceable events without ever modifying player wealth.
 */
export function stepAutonomousCivilization(
  state: GameState,
  existing?: AutonomousCivilizationSnapshot,
  options: { maxAgentsPerTick?: number } = {}
): {
  snapshot: AutonomousCivilizationSnapshot;
  emittedEvents: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
  transactionsExecuted: number;
  postureShifts: number;
} {
  const prev =
    existing && Array.isArray(existing.agents) && existing.agents.length > 0
      ? existing
      : createInitialAutonomousCivilization();

  const ctx = extractWorldInfrastructureContext(state);
  const timestamp = ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const tickCount = prev.tickCount + 1;
  const batchSize = Math.max(
    1,
    Math.min(prev.agents.length, options.maxAgentsPerTick ?? DEFAULT_MAX_AGENTS_PER_TICK)
  );

  const infraOnline = !ctx.essentialServicesEnabled || (
    ctx.electricityAvailable &&
    ctx.cleanWaterAvailable &&
    ctx.communicationsAvailable &&
    ctx.logisticsAvailable
  );
  const powerOk = !ctx.essentialServicesEnabled || ctx.electricityAvailable;
  const waterOk = !ctx.essentialServicesEnabled || ctx.cleanWaterAvailable;
  const commsOk = !ctx.essentialServicesEnabled || ctx.communicationsAvailable;
  const marketStressed =
    (ctx.marketCondition?.liquidityStress ?? 0) >= 60 ||
    (ctx.marketCondition?.volatilityPct ?? 0) >= 55;

  const agents: AutonomousAgentSnapshot[] = prev.agents.map((a) => ({
    ...a,
    needs: { ...a.needs },
  }));
  const byIndex = (i: number) => agents[i % agents.length];

  const emittedEvents: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> = [];
  let totalVolumeCents = prev.totalVolumeCents;
  let totalTransactions = prev.totalTransactions;
  let transactionsExecuted = 0;
  let postureShifts = 0;

  for (let offset = 0; offset < batchSize; offset += 1) {
    const actor = byIndex(prev.cursor + offset);
    const oldPosture = actor.posture;

    // Update needs deterministically from live world infrastructure
    actor.needs.energy = clampPct(actor.needs.energy + (powerOk ? 4 : -14));
    actor.needs.water = clampPct(actor.needs.water + (waterOk ? 4 : -12));
    const avgBase = (actor.needs.energy + actor.needs.water) / 2;
    actor.needs.liquidity = clampPct(
      actor.walletCents >= 100_000 ? 85 : actor.walletCents >= 30_000 ? 60 : 30
    );
    actor.needs.stability = clampPct(
      avgBase * 0.6 + actor.needs.liquidity * 0.4 - (marketStressed ? 12 : 0)
    );

    const isStressed = !infraOnline || actor.needs.stability < 50 || marketStressed;
    const newPosture: AutonomousAgentSnapshot['posture'] =
      actor.needs.stability < 35
        ? 'STRESSED'
        : isStressed
          ? 'CONSERVE_LIQUIDITY'
          : actor.needs.liquidity >= 75 && commsOk && actor.needs.stability >= 75
            ? 'EXPANDING'
            : 'STABLE';

    actor.posture = newPosture;
    actor.lastDecisionTick = tickCount;

    if (newPosture !== oldPosture) {
      postureShifts += 1;
      if (newPosture === 'STRESSED' || newPosture === 'CONSERVE_LIQUIDITY') {
        emittedEvents.push({
          idempotencyKey: `agent:${actor.id}:posture:${tickCount}:${newPosture}`,
          sourceEntity: `agent:${actor.id}`,
          eventType: 'AGENT_DEFENSIVE_SHIFT',
          timestamp,
          previousState: { posture: oldPosture },
          newState: {
            posture: newPosture,
            agentName: actor.name,
            stability: actor.needs.stability,
          },
          causalOrigin: 'autonomousAgents',
          affectedDependencies: ['workforce.hiring_and_payroll', 'business.sector_expansion'],
          severity: newPosture === 'STRESSED' ? 'MEDIUM' : 'LOW',
          propagationPolicy: 'COOLDOWN_DEBOUNCED',
          depth: 0,
        });
      }
    }

    // Attempt one economically constrained zero-sum transfer if counterparty exists
    const counterparty = pickCounterparty(agents, actor, tickCount);
    const amountCents = computeTransferCents(actor, isStressed);

    if (counterparty && amountCents > 0 && commsOk) {
      actor.walletCents -= amountCents;
      counterparty.walletCents += amountCents;
      actor.completedTransactions += 1;
      counterparty.completedTransactions += 1;
      actor.trustScore = clampPct(actor.trustScore + 1);
      counterparty.trustScore = clampPct(counterparty.trustScore + 1);
      totalVolumeCents += amountCents;
      totalTransactions += 1;
      transactionsExecuted += 1;
      actor.lastDecision = isStressed
        ? `Essential settlement $${(amountCents / 100).toFixed(2)} to ${counterparty.name}`
        : `Paid $${(amountCents / 100).toFixed(2)} to ${counterparty.name}`;
    } else if (!commsOk) {
      actor.trustScore = clampPct(actor.trustScore - 1);
      actor.lastDecision = 'Deferred payment (communications offline)';
    } else {
      actor.lastDecision = isStressed
        ? 'Preserving liquid reserves'
        : 'Holding balanced reserves';
    }
  }

  const nextSnapshot: AutonomousCivilizationSnapshot = {
    version: 1,
    tickCount,
    cursor: (prev.cursor + batchSize) % agents.length,
    totalPoolCents: prev.totalPoolCents,
    totalVolumeCents,
    totalTransactions,
    agents,
  };

  // Hard invariant safety net: revert to previous snapshot if conservation fails
  const check = verifyAutonomousConservation(nextSnapshot);
  if (!check.ok) {
    return {
      snapshot: prev,
      emittedEvents: [],
      transactionsExecuted: 0,
      postureShifts: 0,
    };
  }

  return {
    snapshot: nextSnapshot,
    emittedEvents,
    transactionsExecuted,
    postureShifts,
  };
}
