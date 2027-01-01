/**
 * BEYOND VIGINTILLION — LIVING CIVILIZATION & EMERGENT EVENT BRIDGE (Phase 4 & 5 Foundation)
 *
 * Bridges standalone autonomous rivals (`src/engine/rivalLeague.ts`) and multi-factor
 * world economic telemetry into traceable `CausalDomainEvent`s without directly
 * mutating player cash, debt, or ownership balances.
 */

import type { LocalRivalLeagueState, RivalAction } from '../rivalLeague';
import type { GameState } from '../types';
import type { CausalRegistry } from './causalRegistry';
import { stepAutonomousCivilization } from './autonomousAgents';
import { createInitialCausalWorldSimulationState, propagateCausalEvents } from './eventPropagation';
import type { CausalDomainEvent, CausalNpcEntityReaction } from './types';
import { extractWorldInfrastructureContext } from './worldContext';

export interface RivalEventSnapshot {
  rivalId: string;
  totalActions: number;
  lastAction?: RivalAction;
  prestigeCount: number;
}

export interface EmergentConditionSignal {
  signalId: string;
  eventType:
    | 'INFRASTRUCTURE_CASCADE_RISK'
    | 'TALENT_CRUNCH_ALERT'
    | 'MARKET_LIQUIDITY_CRISIS'
    | 'CONSOLIDATION_WAVE';
  severity: CausalDomainEvent['severity'];
  rationale: string;
  affectedDependencies: string[];
  recoveryCondition: string;
}

/**
 * Detects emergent multi-factor civilization stress conditions strictly from
 * live deterministic world context (zero fabricated or arbitrary values).
 */
export function synthesizeEmergentWorldEvents(
  state: GameState,
  options: { rivalCountActive?: number } = {}
): {
  signals: EmergentConditionSignal[];
  events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
} {
  const ctx = extractWorldInfrastructureContext(state);
  const timestamp = ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const dayKey = ctx.worldDay ?? 1;
  const signals: EmergentConditionSignal[] = [];

  // 1. Multi-utility infrastructure cascade risk
  if (ctx.essentialServicesEnabled) {
    const offlineUtilities: string[] = [];
    if (!ctx.electricityAvailable) offlineUtilities.push('electricity');
    if (!ctx.communicationsAvailable) offlineUtilities.push('communications');
    if (!ctx.cleanWaterAvailable) offlineUtilities.push('clean_water');
    if (!ctx.transportationAvailable) offlineUtilities.push('transportation');
    if (!ctx.logisticsAvailable) offlineUtilities.push('logistics');
    if (!ctx.financialServicesAvailable) offlineUtilities.push('financial_services');

    if (offlineUtilities.length >= 2) {
      signals.push({
        signalId: `infra_cascade:${dayKey}:${offlineUtilities.join('_')}`,
        eventType: 'INFRASTRUCTURE_CASCADE_RISK',
        severity: 'CRITICAL',
        rationale: `${offlineUtilities.length} essential networks offline simultaneously (${offlineUtilities.join(', ')}).`,
        affectedDependencies: [
          'digital_banking.atm_terminal',
          'supply_chain.procurement_and_retail',
          'research.materials_and_labs',
        ],
        recoveryCondition: 'Restore offline utilities until fewer than 2 core networks are down.',
      });
    }
  }

  // 2. Talent crunch combining low workforce availability with active owned units
  const activeBusinessCount = Object.values(state.businesses ?? {}).filter((b) => (b?.owned ?? 0) > 0).length;
  const workforcePct = ctx.workforceAvailabilityPct ?? 100;
  if (activeBusinessCount >= 2 && workforcePct < 40) {
    signals.push({
      signalId: `talent_crunch:${dayKey}:${Math.round(workforcePct)}`,
      eventType: 'TALENT_CRUNCH_ALERT',
      severity: 'HIGH',
      rationale: `Workforce availability fell to ${Math.round(workforcePct)}% across ${activeBusinessCount} active commercial lines.`,
      affectedDependencies: ['workforce.hiring_and_payroll', 'business.sector_expansion'],
      recoveryCondition: 'Raise workforce availability back to >= 40% via hiring or training.',
    });
  }

  // 3. Combined liquidity stress & volatility crisis
  const liquidityStress = ctx.marketCondition?.liquidityStress ?? 0;
  const volatilityPct = ctx.marketCondition?.volatilityPct ?? 0;
  if (liquidityStress >= 65 && volatilityPct >= 55) {
    signals.push({
      signalId: `liquidity_crisis:${dayKey}:${Math.round(liquidityStress)}_${Math.round(volatilityPct)}`,
      eventType: 'MARKET_LIQUIDITY_CRISIS',
      severity: 'CRITICAL',
      rationale: `Severe market regime: liquidity stress ${Math.round(liquidityStress)}, volatility ${Math.round(volatilityPct)}%.`,
      affectedDependencies: ['corporate.capital_and_mergers'],
      recoveryCondition: 'Wait for macro volatility/liquidity stress to recede below crisis thresholds.',
    });
  }

  // 4. Consolidation wave (player + rivals scaling aggressively)
  const mergedCount = state.management?.mergedSectors?.length ?? 0;
  const acquisitionCount = state.corporate?.acquisitions?.length ?? 0;
  const rivalActive = options.rivalCountActive ?? 0;
  if (mergedCount + acquisitionCount + rivalActive >= 6 && mergedCount + acquisitionCount >= 3) {
    signals.push({
      signalId: `consolidation_wave:${dayKey}:${mergedCount}_${acquisitionCount}`,
      eventType: 'CONSOLIDATION_WAVE',
      severity: 'MEDIUM',
      rationale: `High corporate concentration (${mergedCount} merged sectors, ${acquisitionCount} acquisitions).`,
      affectedDependencies: ['corporate.capital_and_mergers', 'business.sector_expansion'],
      recoveryCondition: 'Market adapts over time as smaller competitors reposition.',
    });
  }

  const events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> = signals.map((sig) => ({
    idempotencyKey: `emergent:${sig.signalId}`,
    sourceEntity: 'civilization.emergent_synthesizer',
    eventType: sig.eventType,
    timestamp,
    previousState: { active: false },
    newState: { active: true, rationale: sig.rationale },
    causalOrigin: 'emergent_synthesis',
    affectedDependencies: sig.affectedDependencies,
    severity: sig.severity,
    propagationPolicy: 'TICK_BOUNDED',
    recoveryCondition: sig.recoveryCondition,
    depth: 0,
  }));

  return { signals, events };
}

/**
 * Compares previous vs current autonomous rival league state and emits traceable
 * causal domain events for meaningful rival strategic actions and prestige leaps.
 */
export function detectRivalCausalEvents(
  prevLeague: LocalRivalLeagueState | null | undefined,
  nextLeague: LocalRivalLeagueState,
  timestamp: number
): Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> {
  if (!prevLeague) return [];
  const prevById = new Map(prevLeague.rivals.map((emp) => [emp.id, emp]));
  const events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> = [];

  for (const emp of nextLeague.rivals) {
    const prev = prevById.get(emp.id);
    if (!prev) continue;

    if (emp.totalActions > prev.totalActions) {
      const latestActivity = emp.recentActivity?.[0] ?? 'Strategic expansion';
      events.push({
        idempotencyKey: `rival:${emp.id}:act:${emp.totalActions}`,
        sourceEntity: `rival:${emp.id}`,
        eventType: 'RIVAL_STRATEGIC_ACTION',
        timestamp,
        previousState: { totalActions: prev.totalActions },
        newState: {
          totalActions: emp.totalActions,
          summary: latestActivity,
          companies: emp.companies,
          sectors: emp.sectors,
        },
        causalOrigin: 'rivalLeague',
        affectedDependencies: ['corporate.capital_and_mergers', 'business.sector_expansion'],
        severity: /prestige/i.test(latestActivity) ? 'HIGH' : 'LOW',
        propagationPolicy: 'TICK_BOUNDED',
        depth: 0,
      });
    }

    if (emp.prestigeCount > prev.prestigeCount) {
      events.push({
        idempotencyKey: `rival:${emp.id}:prestige:${emp.prestigeCount}`,
        sourceEntity: `rival:${emp.id}`,
        eventType: 'RIVAL_MILESTONE_REACHED',
        timestamp,
        previousState: { prestigeCount: prev.prestigeCount },
        newState: { prestigeCount: emp.prestigeCount },
        causalOrigin: 'rivalLeague',
        affectedDependencies: ['corporate.capital_and_mergers'],
        severity: 'HIGH',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      });
    }
  }

  return events;
}

/**
 * Propagates emergent civilization events and rival league deltas through the
 * authoritative causal event pipeline, recording bounded operational reactions
 * without ever mutating financial balances or ownership.
 */
export function advanceCivilizationCausality(
  state: GameState,
  prevLeague: LocalRivalLeagueState | null | undefined,
  nextLeague: LocalRivalLeagueState | null | undefined,
  registry: CausalRegistry<GameState>
): {
  state: GameState;
  emergentSignals: EmergentConditionSignal[];
  processedEvents: CausalDomainEvent[];
  reactions: CausalNpcEntityReaction[];
} {
  const ctx = extractWorldInfrastructureContext(state);
  const timestamp = ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const rivalEvents = nextLeague ? detectRivalCausalEvents(prevLeague, nextLeague, timestamp) : [];
  const { signals, events: emergentEvents } = synthesizeEmergentWorldEvents(state, {
    rivalCountActive: nextLeague ? nextLeague.rivals.length : 0,
  });

  const autoResult = stepAutonomousCivilization(state, state.causalEngine?.autonomousWorld);
  const combined = [...emergentEvents, ...rivalEvents, ...autoResult.emittedEvents];

  const baseEngine = state.causalEngine ?? createInitialCausalWorldSimulationState(state, ctx);
  const withAgentsState: GameState = {
    ...state,
    causalEngine: {
      ...baseEngine,
      autonomousWorld: autoResult.snapshot,
    },
  };

  if (combined.length === 0) {
    return { state: withAgentsState, emergentSignals: signals, processedEvents: [], reactions: [] };
  }

  const propagated = propagateCausalEvents(withAgentsState, combined, registry);
  return {
    state: propagated.state,
    emergentSignals: signals,
    processedEvents: propagated.processedEvents,
    reactions: propagated.reactions,
  };
}
