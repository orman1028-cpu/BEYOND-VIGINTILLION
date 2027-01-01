import { BPE_NPC_REGISTRY } from '../npc/registry';
import {
  advanceUniversalInventoryTick,
  evaluateReplenishmentTriggers,
  syncLegacyStateToUniversalInventory,
} from '../inventory';
import type { GameState } from '../types';
import type { CausalRegistry } from './causalRegistry';
import { causalRuleRegistry, type CausalRuleRegistry } from './causalRules';
import { executeCausalAction } from './executionGateway';
import { extractWorldInfrastructureContext } from './worldContext';
import type {
  CausalDomainEvent,
  CausalEventDeadLetter,
  CausalGatewayRequest,
  CausalNpcEntityReaction,
  CausalRuleTraceEntry,
  CausalWorldSimulationState,
  ScheduledCausalConsequence,
  WorldInfrastructureContext,
} from './types';

export const MAX_PROPAGATION_DEPTH = 4;
export const MAX_EVENTS_PER_TICK = 24;
export const MAX_EVENT_LOG_SIZE = 200;
export const MAX_PROCESSED_KEYS_SIZE = 400;
export const MAX_PENDING_EVENTS_SIZE = 100;
export const MAX_SCHEDULED_CONSEQUENCES_SIZE = 100;
export const MAX_RULE_TRACE_LOG_SIZE = 200;
export const MAX_DEAD_LETTERS_SIZE = 100;
export const MAX_RECENT_REACTIONS_SIZE = 80;
export const MAX_SUBSCRIBER_RETRIES = 2;

const SEVERITY_PRIORITY: Record<CausalDomainEvent['severity'], number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function createInitialCausalWorldSimulationState(
  state?: GameState,
  contextOverride?: WorldInfrastructureContext
): CausalWorldSimulationState {
  const context = contextOverride ?? (state ? extractWorldInfrastructureContext(state) : undefined);
  return {
    version: 1,
    contextVersion: context?.snapshotVersion ?? 1,
    lastContextHash: context?.contextHash ?? '',
    nextEventSequence: 1,
    lastProcessedWorldDay: context?.worldDay ?? 1,
    lastSnapshots: {
      electricityAvailable: context?.electricityAvailable ?? true,
      communicationsAvailable: context?.communicationsAvailable ?? true,
      cleanWaterAvailable: context?.cleanWaterAvailable ?? true,
      transportationAvailable: context?.transportationAvailable ?? true,
      logisticsAvailable: context?.logisticsAvailable ?? true,
      financialServicesAvailable: context?.financialServicesAvailable ?? true,
      parentCompliant: context?.regulatoryStatus?.parentCompliant ?? true,
      suspendedInstitutionsKey: (context?.suspendedInstitutionIds ?? []).join(','),
      workforceHealthy: (context?.workforceAvailabilityPct ?? 100) >= 50,
      marketStressElevated:
        (context?.marketCondition?.liquidityStress ?? 0) >= 50 ||
        (context?.marketCondition?.volatilityPct ?? 0) >= 60,
      quarantinedLotCount: state?.universalInventory
        ? Object.values(state.universalInventory.lots).filter((l) => l.quantity > 0 && l.quarantined).length
        : 0,
      lowReplenishmentPolicyIds: state?.universalInventory
        ? evaluateReplenishmentTriggers(state.universalInventory).map((a) => a.policyId)
        : [],
    },
    eventLog: [],
    processedEventKeys: [],
    processedIdempotencyRefs: {},
    pendingEvents: [],
    scheduledConsequences: [],
    ruleTraceLog: [],
    ruleCooldowns: {},
    deadLetters: [],
    auditLog: [],
    npcCooldowns: {},
    npcMemory: {},
    recentReactions: [],
  };
}

export function serializeCausalWorldSimulationState(
  causal: CausalWorldSimulationState | undefined
): CausalWorldSimulationState | undefined {
  if (!causal) return undefined;
  return {
    version: 1,
    contextVersion: Math.max(1, Math.floor(causal.contextVersion || 1)),
    lastContextHash: causal.lastContextHash || '',
    nextEventSequence: Math.max(1, Math.floor(causal.nextEventSequence || 1)),
    lastProcessedWorldDay: Math.max(1, Math.floor(causal.lastProcessedWorldDay || 1)),
    lastSnapshots: { ...causal.lastSnapshots },
    eventLog: causal.eventLog.slice(-MAX_EVENT_LOG_SIZE),
    processedEventKeys: causal.processedEventKeys.slice(-MAX_PROCESSED_KEYS_SIZE),
    processedIdempotencyRefs: causal.processedIdempotencyRefs
      ? { ...causal.processedIdempotencyRefs }
      : {},
    pendingEvents: (causal.pendingEvents ?? []).slice(-MAX_PENDING_EVENTS_SIZE),
    ...(causal.scheduledConsequences && causal.scheduledConsequences.length > 0
      ? { scheduledConsequences: causal.scheduledConsequences.slice(-MAX_SCHEDULED_CONSEQUENCES_SIZE) }
      : {}),
    ...(causal.ruleTraceLog && causal.ruleTraceLog.length > 0
      ? { ruleTraceLog: causal.ruleTraceLog.slice(-MAX_RULE_TRACE_LOG_SIZE) }
      : {}),
    ...(causal.ruleCooldowns && Object.keys(causal.ruleCooldowns).length > 0
      ? { ruleCooldowns: { ...causal.ruleCooldowns } }
      : {}),
    deadLetters: causal.deadLetters.slice(-MAX_DEAD_LETTERS_SIZE),
    auditLog: causal.auditLog.slice(-200),
    npcCooldowns: { ...causal.npcCooldowns },
    npcMemory: causal.npcMemory ? { ...causal.npcMemory } : {},
    recentReactions: causal.recentReactions.slice(-MAX_RECENT_REACTIONS_SIZE),
    ...(causal.autonomousWorld ? { autonomousWorld: causal.autonomousWorld } : {}),
  };
}

export function deserializeCausalWorldSimulationState(raw: unknown): CausalWorldSimulationState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const defaults = createInitialCausalWorldSimulationState();
  const rawSnap = (typeof obj.lastSnapshots === 'object' && obj.lastSnapshots !== null
    ? obj.lastSnapshots
    : {}) as Record<string, unknown>;

  return {
    version: 1,
    contextVersion: Math.max(1, Math.floor(Number(obj.contextVersion) || 1)),
    lastContextHash: typeof obj.lastContextHash === 'string' ? obj.lastContextHash : '',
    nextEventSequence: Math.max(1, Math.floor(Number(obj.nextEventSequence) || 1)),
    lastProcessedWorldDay: Math.max(1, Math.floor(Number(obj.lastProcessedWorldDay) || 1)),
    lastSnapshots: {
      electricityAvailable:
        typeof rawSnap.electricityAvailable === 'boolean'
          ? rawSnap.electricityAvailable
          : defaults.lastSnapshots.electricityAvailable,
      communicationsAvailable:
        typeof rawSnap.communicationsAvailable === 'boolean'
          ? rawSnap.communicationsAvailable
          : defaults.lastSnapshots.communicationsAvailable,
      cleanWaterAvailable:
        typeof rawSnap.cleanWaterAvailable === 'boolean'
          ? rawSnap.cleanWaterAvailable
          : defaults.lastSnapshots.cleanWaterAvailable,
      transportationAvailable:
        typeof rawSnap.transportationAvailable === 'boolean'
          ? rawSnap.transportationAvailable
          : defaults.lastSnapshots.transportationAvailable,
      logisticsAvailable:
        typeof rawSnap.logisticsAvailable === 'boolean'
          ? rawSnap.logisticsAvailable
          : defaults.lastSnapshots.logisticsAvailable,
      financialServicesAvailable:
        typeof rawSnap.financialServicesAvailable === 'boolean'
          ? rawSnap.financialServicesAvailable
          : defaults.lastSnapshots.financialServicesAvailable,
      parentCompliant:
        typeof rawSnap.parentCompliant === 'boolean'
          ? rawSnap.parentCompliant
          : defaults.lastSnapshots.parentCompliant,
      suspendedInstitutionsKey:
        typeof rawSnap.suspendedInstitutionsKey === 'string'
          ? rawSnap.suspendedInstitutionsKey
          : '',
      workforceHealthy:
        typeof rawSnap.workforceHealthy === 'boolean'
          ? rawSnap.workforceHealthy
          : defaults.lastSnapshots.workforceHealthy,
      marketStressElevated:
        typeof rawSnap.marketStressElevated === 'boolean'
          ? rawSnap.marketStressElevated
          : defaults.lastSnapshots.marketStressElevated,
      quarantinedLotCount:
        typeof rawSnap.quarantinedLotCount === 'number' && Number.isFinite(rawSnap.quarantinedLotCount)
          ? Math.max(0, Math.floor(rawSnap.quarantinedLotCount))
          : 0,
      lowReplenishmentPolicyIds: Array.isArray(rawSnap.lowReplenishmentPolicyIds)
        ? rawSnap.lowReplenishmentPolicyIds.filter((id): id is string => typeof id === 'string')
        : [],
    },
    eventLog: Array.isArray(obj.eventLog)
      ? (obj.eventLog as CausalDomainEvent[]).slice(-MAX_EVENT_LOG_SIZE)
      : [],
    processedEventKeys: Array.isArray(obj.processedEventKeys)
      ? obj.processedEventKeys.filter((k): k is string => typeof k === 'string').slice(-MAX_PROCESSED_KEYS_SIZE)
      : [],
    processedIdempotencyRefs:
      typeof obj.processedIdempotencyRefs === 'object' && obj.processedIdempotencyRefs !== null
        ? (obj.processedIdempotencyRefs as Record<string, string>)
        : {},
    pendingEvents: Array.isArray(obj.pendingEvents)
      ? (obj.pendingEvents as CausalDomainEvent[]).slice(-MAX_PENDING_EVENTS_SIZE)
      : [],
    scheduledConsequences: Array.isArray(obj.scheduledConsequences)
      ? (obj.scheduledConsequences as ScheduledCausalConsequence[]).slice(-MAX_SCHEDULED_CONSEQUENCES_SIZE)
      : [],
    ruleTraceLog: Array.isArray(obj.ruleTraceLog)
      ? (obj.ruleTraceLog as CausalRuleTraceEntry[]).slice(-MAX_RULE_TRACE_LOG_SIZE)
      : [],
    ruleCooldowns:
      typeof obj.ruleCooldowns === 'object' && obj.ruleCooldowns !== null
        ? (obj.ruleCooldowns as Record<string, number>)
        : {},
    deadLetters: Array.isArray(obj.deadLetters)
      ? (obj.deadLetters as CausalEventDeadLetter[]).slice(-MAX_DEAD_LETTERS_SIZE)
      : [],
    auditLog: Array.isArray(obj.auditLog)
      ? (obj.auditLog as CausalWorldSimulationState['auditLog']).slice(-200)
      : [],
    npcCooldowns:
      typeof obj.npcCooldowns === 'object' && obj.npcCooldowns !== null
        ? (obj.npcCooldowns as Record<string, number>)
        : {},
    npcMemory:
      typeof obj.npcMemory === 'object' && obj.npcMemory !== null
        ? (obj.npcMemory as CausalWorldSimulationState['npcMemory'])
        : {},
    recentReactions: Array.isArray(obj.recentReactions)
      ? (obj.recentReactions as CausalNpcEntityReaction[]).slice(-MAX_RECENT_REACTIONS_SIZE)
      : [],
    ...(typeof obj.autonomousWorld === 'object' &&
    obj.autonomousWorld !== null &&
    (obj.autonomousWorld as { version?: unknown }).version === 1 &&
    Array.isArray((obj.autonomousWorld as { agents?: unknown }).agents) &&
    typeof (obj.autonomousWorld as { totalPoolCents?: unknown }).totalPoolCents === 'number'
      ? { autonomousWorld: obj.autonomousWorld as CausalWorldSimulationState['autonomousWorld'] }
      : {}),
  };
}

/**
 * Evaluates localized, role-scoped NPC and operational reactions without omniscient data
 * or direct LLM financial balance mutation (§8).
 */
export function evaluateContextualEntityResponses(
  state: GameState,
  event: CausalDomainEvent,
  context: WorldInfrastructureContext
): CausalNpcEntityReaction[] {
  const reactions: CausalNpcEntityReaction[] = [];
  const cooldowns = state.causalEngine?.npcCooldowns ?? {};
  const nowTs = Math.floor(event.timestamp);
  const cooldownWindowMs = 60_000;

  for (const npc of BPE_NPC_REGISTRY) {
    const nextReadyAt = cooldowns[npc.id] ?? 0;
    if (nowTs < nextReadyAt) continue;

    // Information visibility boundaries: NPCs only observe events inside their operational domain
    let reactionSummary: string | null = null;
    if (npc.stationId === 'atm') {
      if (event.eventType === 'POWER_OUTAGE' || event.eventType === 'COMMS_DISRUPTION') {
        reactionSummary = `${npc.name} placed regional ATM cash dispensing into safe fallback mode until ${event.eventType.toLowerCase()} clears.`;
      } else if (event.eventType === 'POWER_RESTORED' || event.eventType === 'COMMS_RESTORED') {
        reactionSummary = `${npc.name} verified ATM telemetry handshake and restored online availability.`;
      }
    } else if (npc.stationId === 'interbank' || npc.institutionId === 'bv-merchant') {
      if (event.eventType === 'INSTITUTION_SUSPENDED') {
        reactionSummary = `${npc.name} flagged suspended clearing counterparty and paused queued routing.`;
      } else if (event.eventType === 'REGULATORY_SANCTION') {
        reactionSummary = `${npc.name} suspended corporate treasury settlements pending legal compliance restoration.`;
      } else if (event.eventType === 'BANKING_INFRASTRUCTURE_OFFLINE') {
        reactionSummary = `${npc.name} switched interbank clearing desks to offline queue-hold safety mode.`;
      } else if (event.eventType === 'BANKING_INFRASTRUCTURE_RESTORED' || event.eventType === 'INSTITUTION_REINSTATED') {
        reactionSummary = `${npc.name} resumed real-time clearing desk synchronization.`;
      }
    } else if (npc.institutionId === 'bv-wallet') {
      if (event.eventType === 'COMMS_DISRUPTION' || event.eventType === 'BANKING_INFRASTRUCTURE_OFFLINE') {
        reactionSummary = `${npc.name} paused live BV-QR merchant authorization while network links stabilize.`;
      } else if (event.eventType === 'COMMS_RESTORED' || event.eventType === 'BANKING_INFRASTRUCTURE_RESTORED') {
        reactionSummary = `${npc.name} reopened BV-QR merchant acquiring corridors.`;
      }
    } else if (npc.institutionId === 'bv-national' && event.eventType === 'REGULATORY_COMPLIANCE_RESTORED') {
      reactionSummary = `${npc.name} confirmed parent entity regulatory clearance with banking compliance.`;
    }

    if (reactionSummary) {
      reactions.push({
        id: `react-${npc.id}-${event.sequence}-${stableHash(event.eventId)}`,
        actorId: npc.id,
        actorRole: npc.role,
        eventType: event.eventType,
        timestamp: nowTs,
        visibleToActor: true,
        actionSummary: reactionSummary,
        cooldownUntil: nowTs + cooldownWindowMs,
        // Entities never autonomously spend or mint player/corporate cash here (§8 invariant)
        costAppliedUsd: 0,
      });
    }
  }

  // Operational logistics/supply chain, workforce, power grid, and market desk reactions
  const npcMemory = state.causalEngine?.npcMemory ?? {};
  const activeSectorCount = Object.values(state.businesses ?? {}).filter((b) => (b?.owned ?? 0) > 0).length;

  const pushOpsReaction = (
    actorId: string,
    actorRole: string,
    actionSummary: string
  ) => {
    if (nowTs < (cooldowns[actorId] ?? 0)) return;
    reactions.push({
      id: `react-${actorId}-${event.sequence}-${stableHash(event.eventId)}`,
      actorId,
      actorRole,
      eventType: event.eventType,
      timestamp: nowTs,
      visibleToActor: true,
      actionSummary,
      cooldownUntil: nowTs + cooldownWindowMs,
      costAppliedUsd: 0,
    });
  };

  if (activeSectorCount > 0) {
    if (event.eventType === 'TRANSPORT_DISRUPTION' || event.eventType === 'LOGISTICS_DISRUPTION') {
      pushOpsReaction(
        'ops:dispatch',
        'Logistics Dispatch Coordinator',
        `Procurement routes held across ${activeSectorCount} active business line(s) until ${context.transportationAvailable ? 'logistics' : 'transport'} link recovers.`
      );
    } else if (event.eventType === 'TRANSPORT_RESTORED' || event.eventType === 'LOGISTICS_RESTORED') {
      const prevEvt = npcMemory['ops:dispatch']?.lastEventType;
      pushOpsReaction(
        'ops:dispatch',
        'Logistics Dispatch Coordinator',
        prevEvt
          ? `Supply freight resumed across ${activeSectorCount} business line(s) after recovering from ${prevEvt.toLowerCase()}.`
          : `Supply freight corridors reopened across ${activeSectorCount} active business line(s).`
      );
    }
  }

  if (event.eventType === 'WORKFORCE_SHORTAGE') {
    pushOpsReaction(
      'hr:coordinator',
      'Workforce Operations Lead',
      `Available labor fell to ${context.workforceAvailabilityPct ?? 0}%; shift scheduling and hiring priorities flagged across ${Math.max(1, activeSectorCount)} unit(s).`
    );
  } else if (event.eventType === 'WORKFORCE_RECOVERED') {
    pushOpsReaction(
      'hr:coordinator',
      'Workforce Operations Lead',
      `Labor availability stabilized at ${context.workforceAvailabilityPct ?? 100}%; normal shift capacity restored.`
    );
  }

  if (event.eventType === 'POWER_OUTAGE') {
    pushOpsReaction(
      'power:grid-ops',
      'Grid Control Coordinator',
      'Grid outage detected; high-load R&D labs, ATMs, and non-essential facilities shifted into protective standby.'
    );
  } else if (event.eventType === 'POWER_RESTORED') {
    const prior = npcMemory['power:grid-ops']?.lastEventType;
    pushOpsReaction(
      'power:grid-ops',
      'Grid Control Coordinator',
      prior === 'POWER_OUTAGE'
        ? 'Grid power restored following outage; sequential facility reconnection underway.'
        : 'Grid power stabilized at operational voltage.'
    );
  }

  if (event.eventType === 'MARKET_STRESS_ELEVATED') {
    pushOpsReaction(
      'market:desk',
      'Institutional Risk Desk',
      `Macro liquidity stress elevated (volatility ${Math.round(context.marketCondition?.volatilityPct ?? 0)}%); treasury reserves prioritized.`
    );
  } else if (event.eventType === 'MARKET_STRESS_NORMALIZED') {
    pushOpsReaction(
      'market:desk',
      'Institutional Risk Desk',
      'Capital market volatility and liquidity stress normalized; regular trading posture restored.'
    );
  }

  return reactions;
}

/**
 * Compares previous world snapshot against current authoritative state to emit
 * canonical causal domain events only on genuine state transitions (§7).
 */
export function detectWorldConditionEvents(
  prevState: GameState,
  nextState: GameState,
  prevContextOverride?: WorldInfrastructureContext,
  nextContextOverride?: WorldInfrastructureContext
): Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> {
  const nextCtx = nextContextOverride ?? extractWorldInfrastructureContext(nextState);
  const existingEngine = nextState.causalEngine ?? prevState.causalEngine;
  const prevSnapshots = existingEngine?.lastSnapshots ?? (
    prevContextOverride
      ? {
          electricityAvailable: prevContextOverride.electricityAvailable,
          communicationsAvailable: prevContextOverride.communicationsAvailable,
          cleanWaterAvailable: prevContextOverride.cleanWaterAvailable,
          transportationAvailable: prevContextOverride.transportationAvailable,
          logisticsAvailable: prevContextOverride.logisticsAvailable,
          financialServicesAvailable: prevContextOverride.financialServicesAvailable,
          parentCompliant: prevContextOverride.regulatoryStatus?.parentCompliant ?? true,
          suspendedInstitutionsKey: prevContextOverride.suspendedInstitutionIds.join(','),
        }
      : {
          electricityAvailable: nextCtx.electricityAvailable,
          communicationsAvailable: nextCtx.communicationsAvailable,
          cleanWaterAvailable: nextCtx.cleanWaterAvailable,
          transportationAvailable: nextCtx.transportationAvailable,
          logisticsAvailable: nextCtx.logisticsAvailable,
          financialServicesAvailable: nextCtx.financialServicesAvailable,
          parentCompliant: nextCtx.regulatoryStatus?.parentCompliant ?? true,
          suspendedInstitutionsKey: nextCtx.suspendedInstitutionIds.join(','),
        }
  );

  const timestamp = nextCtx.simulationTimestamp ?? nextState.lastSavedTimestamp;
  const events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> = [];
  const versionStamp = `${nextCtx.snapshotVersion ?? 1}:${nextCtx.worldDay ?? 1}`;

  const checkToggle = (
    wasUp: boolean,
    isUp: boolean,
    downType: string,
    upType: string,
    sourceEntity: string,
    deps: string[],
    severityDown: CausalDomainEvent['severity']
  ) => {
    if (wasUp && !isUp) {
      events.push({
        idempotencyKey: `${downType}:${sourceEntity}:${versionStamp}`,
        sourceEntity,
        eventType: downType,
        timestamp,
        previousState: { available: true },
        newState: { available: false },
        causalOrigin: 'essentialServices',
        affectedDependencies: deps,
        severity: severityDown,
        propagationPolicy: 'IMMEDIATE',
        recoveryCondition: `Restore ${sourceEntity} operational coverage above 0%.`,
        depth: 0,
      });
    } else if (!wasUp && isUp) {
      events.push({
        idempotencyKey: `${upType}:${sourceEntity}:${versionStamp}`,
        sourceEntity,
        eventType: upType,
        timestamp,
        previousState: { available: false },
        newState: { available: true },
        causalOrigin: 'essentialServices',
        affectedDependencies: deps,
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      });
    }
  };

  checkToggle(
    prevSnapshots.electricityAvailable,
    nextCtx.electricityAvailable,
    'POWER_OUTAGE',
    'POWER_RESTORED',
    'essential.electricity_grid',
    ['digital_banking.atm_terminal', 'research.materials_and_labs', 'business.sector_expansion'],
    'CRITICAL'
  );
  checkToggle(
    prevSnapshots.communicationsAvailable,
    nextCtx.communicationsAvailable,
    'COMMS_DISRUPTION',
    'COMMS_RESTORED',
    'essential.communications_net',
    ['digital_banking.atm_terminal', 'interbank.clearing_rail', 'wallet_payments.qr_network'],
    'HIGH'
  );
  checkToggle(
    prevSnapshots.cleanWaterAvailable,
    nextCtx.cleanWaterAvailable,
    'WATER_DISRUPTION',
    'WATER_RESTORED',
    'essential.clean_water',
    ['workforce.labor_pool', 'business.sector_expansion'],
    'HIGH'
  );
  checkToggle(
    prevSnapshots.transportationAvailable,
    nextCtx.transportationAvailable,
    'TRANSPORT_DISRUPTION',
    'TRANSPORT_RESTORED',
    'essential.transportation',
    ['supply_chain.logistics_delivery', 'workforce.labor_pool'],
    'HIGH'
  );
  checkToggle(
    prevSnapshots.logisticsAvailable,
    nextCtx.logisticsAvailable,
    'LOGISTICS_DISRUPTION',
    'LOGISTICS_RESTORED',
    'essential.logistics',
    ['supply_chain.logistics_delivery'],
    'HIGH'
  );
  checkToggle(
    prevSnapshots.financialServicesAvailable,
    nextCtx.financialServicesAvailable,
    'BANKING_INFRASTRUCTURE_OFFLINE',
    'BANKING_INFRASTRUCTURE_RESTORED',
    'essential.financial_services',
    ['banking.deposit_account', 'interbank.clearing_rail', 'wallet_payments.qr_network'],
    'CRITICAL'
  );

  const nowCompliant = nextCtx.regulatoryStatus?.parentCompliant ?? true;
  if (prevSnapshots.parentCompliant && !nowCompliant) {
    events.push({
      idempotencyKey: `REGULATORY_SANCTION:parent:${versionStamp}`,
      sourceEntity: 'player-parent-entity',
      eventType: 'REGULATORY_SANCTION',
      timestamp,
      previousState: { compliant: true },
      newState: { compliant: false, code: nextCtx.regulatoryStatus?.complianceCode ?? 'BLOCKED' },
      causalOrigin: 'corporateRegistry',
      affectedDependencies: ['business.sector_expansion', 'capital_markets.trading'],
      severity: 'CRITICAL',
      propagationPolicy: 'IMMEDIATE',
      recoveryCondition: 'Resolve parent entity compliance & sanctions clearance.',
      depth: 0,
    });
  } else if (!prevSnapshots.parentCompliant && nowCompliant) {
    events.push({
      idempotencyKey: `REGULATORY_COMPLIANCE_RESTORED:parent:${versionStamp}`,
      sourceEntity: 'player-parent-entity',
      eventType: 'REGULATORY_COMPLIANCE_RESTORED',
      timestamp,
      previousState: { compliant: false },
      newState: { compliant: true },
      causalOrigin: 'corporateRegistry',
      affectedDependencies: ['business.sector_expansion', 'capital_markets.trading'],
      severity: 'MEDIUM',
      propagationPolicy: 'IMMEDIATE',
      depth: 0,
    });
  }

  const prevSuspended = new Set(
    prevSnapshots.suspendedInstitutionsKey
      ? prevSnapshots.suspendedInstitutionsKey.split(',').filter(Boolean)
      : []
  );
  const nextSuspended = new Set(nextCtx.suspendedInstitutionIds);
  for (const instId of nextSuspended) {
    if (!prevSuspended.has(instId)) {
      events.push({
        idempotencyKey: `INSTITUTION_SUSPENDED:${instId}:${versionStamp}`,
        sourceEntity: instId,
        eventType: 'INSTITUTION_SUSPENDED',
        timestamp,
        previousState: { status: 'ACTIVE' },
        newState: { status: 'SUSPENDED' },
        causalOrigin: 'interbank',
        affectedDependencies: ['interbank.clearing_rail'],
        severity: 'HIGH',
        propagationPolicy: 'IMMEDIATE',
        recoveryCondition: `Reinstate interbank participant '${instId}'.`,
        depth: 0,
      });
    }
  }
  for (const instId of prevSuspended) {
    if (!nextSuspended.has(instId)) {
      events.push({
        idempotencyKey: `INSTITUTION_REINSTATED:${instId}:${versionStamp}`,
        sourceEntity: instId,
        eventType: 'INSTITUTION_REINSTATED',
        timestamp,
        previousState: { status: 'SUSPENDED' },
        newState: { status: 'ACTIVE' },
        causalOrigin: 'interbank',
        affectedDependencies: ['interbank.clearing_rail'],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      });
    }
  }

  const workforceHealthyNow = (nextCtx.workforceAvailabilityPct ?? 100) >= 50;
  const workforceWasHealthy = existingEngine?.lastSnapshots.workforceHealthy ?? workforceHealthyNow;
  checkToggle(
    workforceWasHealthy,
    workforceHealthyNow,
    'WORKFORCE_SHORTAGE',
    'WORKFORCE_RECOVERED',
    'workforce.labor_pool',
    ['workforce.hiring_and_payroll', 'business.sector_expansion'],
    'HIGH'
  );

  const marketStressNow =
    (nextCtx.marketCondition?.liquidityStress ?? 0) >= 50 ||
    (nextCtx.marketCondition?.volatilityPct ?? 0) >= 60;
  const marketStressWas = existingEngine?.lastSnapshots.marketStressElevated ?? marketStressNow;
  checkToggle(
    !marketStressWas,
    !marketStressNow,
    'MARKET_STRESS_ELEVATED',
    'MARKET_STRESS_NORMALIZED',
    'capital_markets.macro_stress',
    ['corporate.capital_and_mergers'],
    'HIGH'
  );

  const lastDay = existingEngine?.lastProcessedWorldDay ?? (nextCtx.worldDay ?? 1);
  if ((nextCtx.worldDay ?? 1) > lastDay) {
    events.push({
      idempotencyKey: `WORLD_DAY_ADVANCED:${nextCtx.worldDay}`,
      sourceEntity: 'worldTime',
      eventType: 'WORLD_DAY_ADVANCED',
      timestamp,
      previousState: { worldDay: lastDay },
      newState: { worldDay: nextCtx.worldDay },
      causalOrigin: 'worldTime',
      affectedDependencies: ['world.population_health'],
      severity: 'LOW',
      propagationPolicy: 'TICK_BOUNDED',
      depth: 0,
    });
  }

  // Detect inventory quarantine / replenishment state transitions deterministically
  if (nextState.universalInventory) {
    const quarantinedNow = Object.values(nextState.universalInventory.lots).filter(
      (l) => l.quantity > 0 && l.quarantined
    ).length;
    const prevQuarantined = existingEngine?.lastSnapshots.quarantinedLotCount ?? quarantinedNow;
    if (quarantinedNow > prevQuarantined) {
      events.push({
        idempotencyKey: `LOT_QUARANTINED:${quarantinedNow}:${versionStamp}`,
        correlationId: `corr-quarantine-${versionStamp}`,
        sourceEntity: 'inventory.universal_ledger',
        eventType: 'LOT_QUARANTINED',
        timestamp,
        previousState: { quarantinedLotCount: prevQuarantined },
        newState: { quarantinedLotCount: quarantinedNow },
        causalOrigin: 'universalInventory',
        affectedDependencies: ['inventory.universal_ledger', 'supply_chain.procurement_and_retail'],
        severity: 'HIGH',
        propagationPolicy: 'IMMEDIATE',
        recoveryCondition: 'Dispose quarantined lots and reinforce cold-chain storage.',
        depth: 0,
      });
    }

    const lowPoliciesNow = evaluateReplenishmentTriggers(nextState.universalInventory).map((a) => a.policyId);
    const prevLowSet = new Set(existingEngine?.lastSnapshots.lowReplenishmentPolicyIds ?? lowPoliciesNow);
    const newlyLow = lowPoliciesNow.filter((id) => !prevLowSet.has(id));
    if (newlyLow.length > 0) {
      events.push({
        idempotencyKey: `INVENTORY_LOW_STOCK:${newlyLow.join(',')}:${versionStamp}`,
        correlationId: `corr-low-stock-${versionStamp}`,
        sourceEntity: 'inventory.universal_ledger',
        eventType: 'INVENTORY_REPLENISHMENT_CHECK',
        timestamp,
        previousState: { lowCount: prevLowSet.size },
        newState: { newlyTriggeredPolicies: newlyLow },
        causalOrigin: 'universalInventory',
        affectedDependencies: ['inventory.universal_ledger', 'supply_chain.procurement_and_retail'],
        severity: 'MEDIUM',
        propagationPolicy: 'IMMEDIATE',
        depth: 0,
      });
    }
  }

  return events;
}

/**
 * Bounded, idempotent, priority-ordered Causal Event Propagation Pipeline (§7).
 * Includes deduplication, max propagation depth, dead-letter queue isolation,
 * and contextual NPC/operational responses.
 */
export function propagateCausalEvents(
  state: GameState,
  incomingEvents: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>,
  registry: CausalRegistry<GameState>,
  options: {
    maxEventsPerTick?: number;
    maxDepth?: number;
    ruleRegistry?: CausalRuleRegistry<GameState>;
  } = {}
): {
  state: GameState;
  processedEvents: CausalDomainEvent[];
  reactions: CausalNpcEntityReaction[];
  deadLetters: CausalEventDeadLetter[];
  scheduledConsequences: ScheduledCausalConsequence[];
  ruleTraces: CausalRuleTraceEntry[];
} {
  const worldContext = extractWorldInfrastructureContext(state);
  const ruleRegistry = options.ruleRegistry ?? causalRuleRegistry;
  const engine = state.causalEngine
    ? {
        ...state.causalEngine,
        eventLog: [...state.causalEngine.eventLog],
        processedEventKeys: [...state.causalEngine.processedEventKeys],
        processedIdempotencyRefs: state.causalEngine.processedIdempotencyRefs
          ? { ...state.causalEngine.processedIdempotencyRefs }
          : {},
        pendingEvents: [...(state.causalEngine.pendingEvents ?? [])],
        scheduledConsequences: [...(state.causalEngine.scheduledConsequences ?? [])],
        ruleTraceLog: [...(state.causalEngine.ruleTraceLog ?? [])],
        ruleCooldowns: state.causalEngine.ruleCooldowns ? { ...state.causalEngine.ruleCooldowns } : {},
        deadLetters: [...state.causalEngine.deadLetters],
        npcCooldowns: { ...state.causalEngine.npcCooldowns },
        npcMemory: state.causalEngine.npcMemory ? { ...state.causalEngine.npcMemory } : {},
        recentReactions: [...state.causalEngine.recentReactions],
      }
    : createInitialCausalWorldSimulationState(state, worldContext);

  const maxPerTick = options.maxEventsPerTick ?? MAX_EVENTS_PER_TICK;
  const maxDepth = options.maxDepth ?? MAX_PROPAGATION_DEPTH;

  const processedSet = new Set(engine.processedEventKeys);
  const queue: CausalDomainEvent[] = [...(engine.pendingEvents ?? [])];
  const queuedKeys = new Set(queue.map((e) => e.idempotencyKey));
  engine.pendingEvents = [];

  for (const raw of incomingEvents) {
    if (processedSet.has(raw.idempotencyKey) || queuedKeys.has(raw.idempotencyKey)) continue;
    const seq = engine.nextEventSequence;
    engine.nextEventSequence += 1;
    const eventId = `cevt-${seq}-${stableHash(raw.idempotencyKey)}`;
    const correlationId = raw.correlationId ?? `corr-${stableHash(raw.idempotencyKey)}`;
    queue.push({
      ...raw,
      eventId,
      sequence: seq,
      correlationId,
      depth: raw.depth ?? 0,
    });
    queuedKeys.add(raw.idempotencyKey);
  }

  const recordNpcMemory = (r: CausalNpcEntityReaction) => {
    if (!engine.npcMemory) engine.npcMemory = {};
    const prev = engine.npcMemory[r.actorId];
    engine.npcMemory[r.actorId] = {
      lastEventType: r.eventType,
      lastEventAt: r.timestamp,
      streakCount: prev && prev.lastEventType === r.eventType ? prev.streakCount + 1 : 1,
      adaptationSummary: r.actionSummary,
    };
  };

  // Feedback-loop protection per correlation lineage
  const executedRuleCorrelations = new Set<string>(
    (engine.ruleTraceLog ?? [])
      .filter((t) => t.outcome === 'EXECUTED_IMMEDIATE' || t.outcome === 'MATERIALIZED_DELAYED')
      .map((t) => `${t.correlationId}:${t.ruleId}`)
  );

  let currentState: GameState = { ...state, causalEngine: engine };
  const processedEvents: CausalDomainEvent[] = [];
  const allReactions: CausalNpcEntityReaction[] = [];
  const newDeadLetters: CausalEventDeadLetter[] = [];
  const scheduledThisPass: ScheduledCausalConsequence[] = [];
  const ruleTracesThisPass: CausalRuleTraceEntry[] = [];

  let processedCount = 0;
  while (queue.length > 0 && processedCount < maxPerTick) {
    queue.sort((a, b) => {
      const prioDiff = SEVERITY_PRIORITY[b.severity] - SEVERITY_PRIORITY[a.severity];
      return prioDiff !== 0 ? prioDiff : a.sequence - b.sequence;
    });

    const event = queue.shift()!;
    if (processedSet.has(event.idempotencyKey)) continue;
    processedSet.add(event.idempotencyKey);
    processedCount += 1;

    const eventCorrelationId = event.correlationId ?? `corr-${event.eventId}`;
    event.correlationId = eventCorrelationId;

    engine.eventLog.push(event);
    processedEvents.push(event);

    const liveContext = extractWorldInfrastructureContext(currentState);
    const subscriptions = registry.getSubscriptionsForEvent(event.eventType);

    for (const { subscription } of subscriptions) {
      const subCooldownKey = `sub:${subscription.subscriptionId}`;
      const subCooldownUntil = engine.npcCooldowns[subCooldownKey] ?? 0;
      if (event.timestamp < subCooldownUntil) continue;

      let succeeded = false;
      let lastErr = '';
      for (let attempt = 1; attempt <= MAX_SUBSCRIBER_RETRIES; attempt += 1) {
        try {
          const outcome = subscription.handler(currentState, event, liveContext);
          currentState = outcome.nextState;
          if (subscription.cooldownSeconds && subscription.cooldownSeconds > 0) {
            engine.npcCooldowns[subCooldownKey] =
              Math.floor(event.timestamp) + subscription.cooldownSeconds * 1000;
          }

          const nextDepth = (event.depth ?? 0) + 1;
          if (nextDepth <= maxDepth && outcome.emittedEvents && outcome.emittedEvents.length > 0) {
            for (const childRaw of outcome.emittedEvents) {
              if (processedSet.has(childRaw.idempotencyKey) || queuedKeys.has(childRaw.idempotencyKey)) continue;
              const childSeq = engine.nextEventSequence;
              engine.nextEventSequence += 1;
              queue.push({
                ...childRaw,
                eventId: `cevt-${childSeq}-${stableHash(childRaw.idempotencyKey)}`,
                sequence: childSeq,
                correlationId: childRaw.correlationId ?? eventCorrelationId,
                parentEventId: childRaw.parentEventId ?? event.eventId,
                depth: nextDepth,
              });
              queuedKeys.add(childRaw.idempotencyKey);
            }
          }

          if (outcome.reactions && outcome.reactions.length > 0) {
            for (const r of outcome.reactions) {
              allReactions.push(r);
              engine.recentReactions.push(r);
              engine.npcCooldowns[r.actorId] = Math.max(engine.npcCooldowns[r.actorId] ?? 0, r.cooldownUntil);
              recordNpcMemory(r);
            }
          }
          succeeded = true;
          break;
        } catch (err) {
          lastErr = err instanceof Error ? err.message : 'Subscriber handler failure';
        }
      }

      if (!succeeded) {
        const dl: CausalEventDeadLetter = {
          eventId: event.eventId,
          eventType: event.eventType,
          subscriberId: subscription.subscriptionId,
          attempts: MAX_SUBSCRIBER_RETRIES,
          lastError: lastErr,
          failedAt: Math.floor(event.timestamp),
        };
        newDeadLetters.push(dl);
        engine.deadLetters.push(dl);
      }
    }

    // Evaluate priority-ordered deterministic CausalRuleRegistry rules with cycle & cooldown protection
    const matchingRules = ruleRegistry.getMatchingRules(event.eventType);
    for (const rule of matchingRules) {
      const cycleKey = `${eventCorrelationId}:${rule.ruleId}`;
      if (executedRuleCorrelations.has(cycleKey)) {
        const traceEntry: CausalRuleTraceEntry = {
          traceId: `rtrace-${stableHash(`${cycleKey}:${event.eventId}`)}`,
          ruleId: rule.ruleId,
          ruleVersion: rule.ruleVersion,
          triggerEventId: event.eventId,
          triggerEventType: event.eventType,
          correlationId: eventCorrelationId,
          timestamp: Math.floor(event.timestamp),
          outcome: 'SKIPPED_CYCLE_GUARD',
          affectedSystems: [...rule.affectedSystems],
          emittedEventTypes: [],
          notes: 'Feedback-loop guard blocked duplicate rule execution in same causal correlation.',
        };
        engine.ruleTraceLog!.push(traceEntry);
        ruleTracesThisPass.push(traceEntry);
        continue;
      }

      const ruleCooldownUntil = engine.ruleCooldowns![rule.ruleId] ?? 0;
      if (event.timestamp < ruleCooldownUntil) {
        const traceEntry: CausalRuleTraceEntry = {
          traceId: `rtrace-${stableHash(`${rule.ruleId}:${event.eventId}:cd`)}`,
          ruleId: rule.ruleId,
          ruleVersion: rule.ruleVersion,
          triggerEventId: event.eventId,
          triggerEventType: event.eventType,
          correlationId: eventCorrelationId,
          timestamp: Math.floor(event.timestamp),
          outcome: 'SKIPPED_COOLDOWN',
          affectedSystems: [...rule.affectedSystems],
          emittedEventTypes: [],
        };
        engine.ruleTraceLog!.push(traceEntry);
        ruleTracesThisPass.push(traceEntry);
        continue;
      }

      const liveForRule = extractWorldInfrastructureContext(currentState);
      if (!rule.preconditions(currentState, event, liveForRule)) {
        continue;
      }

      if (rule.timing.mode === 'DELAYED') {
        const scheduleId = `sched-${rule.ruleId}-${eventCorrelationId}`;
        const alreadyScheduled = (engine.scheduledConsequences ?? []).some((s) => s.scheduleId === scheduleId);
        if (!alreadyScheduled) {
          const outcome = rule.consequences(currentState, event, liveForRule);
          const firstEvent = outcome.emittedEvents?.[0];
          if (firstEvent) {
            const dueTimestamp = Math.floor(event.timestamp + Math.max(0, rule.timing.delayMs));
            const scheduled: ScheduledCausalConsequence = {
              scheduleId,
              ruleId: rule.ruleId,
              ruleVersion: rule.ruleVersion,
              correlationId: eventCorrelationId,
              parentEventId: event.eventId,
              triggerEventType: event.eventType,
              dueTimestamp,
              createdAt: Math.floor(event.timestamp),
              affectedSystems: [...rule.affectedSystems],
              event: {
                ...firstEvent,
                correlationId: eventCorrelationId,
                parentEventId: event.eventId,
                ruleId: rule.ruleId,
                ruleVersion: rule.ruleVersion,
                timestamp: dueTimestamp,
              },
            };
            engine.scheduledConsequences!.push(scheduled);
            scheduledThisPass.push(scheduled);
            if (rule.cooldownMs && rule.cooldownMs > 0) {
              engine.ruleCooldowns![rule.ruleId] = Math.floor(event.timestamp) + rule.cooldownMs;
            }
            const traceEntry: CausalRuleTraceEntry = {
              traceId: `rtrace-${stableHash(scheduleId)}`,
              ruleId: rule.ruleId,
              ruleVersion: rule.ruleVersion,
              triggerEventId: event.eventId,
              triggerEventType: event.eventType,
              correlationId: eventCorrelationId,
              timestamp: Math.floor(event.timestamp),
              outcome: 'SCHEDULED_DELAYED',
              affectedSystems: [...rule.affectedSystems],
              emittedEventTypes: [firstEvent.eventType],
              notes: outcome.notes,
            };
            engine.ruleTraceLog!.push(traceEntry);
            ruleTracesThisPass.push(traceEntry);
          }
        }
        continue;
      }

      // IMMEDIATE rule execution
      const outcome = rule.consequences(currentState, event, liveForRule);
      if (outcome.nextState) {
        currentState = outcome.nextState;
      }
      executedRuleCorrelations.add(cycleKey);
      if (rule.cooldownMs && rule.cooldownMs > 0) {
        engine.ruleCooldowns![rule.ruleId] = Math.floor(event.timestamp) + rule.cooldownMs;
      }

      const nextDepth = (event.depth ?? 0) + 1;
      const emittedTypes: string[] = [];
      if (nextDepth <= maxDepth && outcome.emittedEvents && outcome.emittedEvents.length > 0) {
        for (const childRaw of outcome.emittedEvents) {
          emittedTypes.push(childRaw.eventType);
          if (processedSet.has(childRaw.idempotencyKey) || queuedKeys.has(childRaw.idempotencyKey)) continue;
          const childSeq = engine.nextEventSequence;
          engine.nextEventSequence += 1;
          queue.push({
            ...childRaw,
            eventId: `cevt-${childSeq}-${stableHash(childRaw.idempotencyKey)}`,
            sequence: childSeq,
            correlationId: childRaw.correlationId ?? eventCorrelationId,
            parentEventId: childRaw.parentEventId ?? event.eventId,
            ruleId: childRaw.ruleId ?? rule.ruleId,
            ruleVersion: childRaw.ruleVersion ?? rule.ruleVersion,
            depth: nextDepth,
          });
          queuedKeys.add(childRaw.idempotencyKey);
        }
      }

      const traceEntry: CausalRuleTraceEntry = {
        traceId: `rtrace-${stableHash(`${cycleKey}:${event.eventId}`)}`,
        ruleId: rule.ruleId,
        ruleVersion: rule.ruleVersion,
        triggerEventId: event.eventId,
        triggerEventType: event.eventType,
        correlationId: eventCorrelationId,
        timestamp: Math.floor(event.timestamp),
        outcome: 'EXECUTED_IMMEDIATE',
        affectedSystems: [...rule.affectedSystems],
        emittedEventTypes: emittedTypes,
        notes: outcome.notes,
      };
      engine.ruleTraceLog!.push(traceEntry);
      ruleTracesThisPass.push(traceEntry);
    }

    // Contextual NPC & operations reactions (with persistent npcMemory)
    const npcReactions = evaluateContextualEntityResponses(
      { ...currentState, causalEngine: engine },
      event,
      liveContext
    );
    for (const r of npcReactions) {
      allReactions.push(r);
      engine.recentReactions.push(r);
      engine.npcCooldowns[r.actorId] = Math.max(engine.npcCooldowns[r.actorId] ?? 0, r.cooldownUntil);
      recordNpcMemory(r);
    }
  }

  // Persist overflow events into bounded deferred queue instead of silently dropping them
  if (queue.length > 0) {
    engine.pendingEvents = queue
      .filter((e) => !processedSet.has(e.idempotencyKey))
      .slice(0, MAX_PENDING_EVENTS_SIZE);
  }

  engine.eventLog = engine.eventLog.slice(-MAX_EVENT_LOG_SIZE);
  engine.processedEventKeys = [...processedSet].slice(-MAX_PROCESSED_KEYS_SIZE);
  engine.scheduledConsequences = (engine.scheduledConsequences ?? []).slice(-MAX_SCHEDULED_CONSEQUENCES_SIZE);
  engine.ruleTraceLog = (engine.ruleTraceLog ?? []).slice(-MAX_RULE_TRACE_LOG_SIZE);
  engine.deadLetters = engine.deadLetters.slice(-MAX_DEAD_LETTERS_SIZE);
  engine.recentReactions = engine.recentReactions.slice(-MAX_RECENT_REACTIONS_SIZE);

  return {
    state: {
      ...currentState,
      causalEngine: {
        ...engine,
        auditLog: currentState.causalEngine?.auditLog ?? engine.auditLog,
        processedIdempotencyRefs:
          currentState.causalEngine?.processedIdempotencyRefs ?? engine.processedIdempotencyRefs,
      },
    },
    processedEvents,
    reactions: allReactions,
    deadLetters: newDeadLetters,
    scheduledConsequences: scheduledThisPass,
    ruleTraces: ruleTracesThisPass,
  };
}

/**
 * Materializes time-delayed causal consequences once `nowMs >= dueTimestamp`,
 * re-checking the originating rule preconditions so cleared conditions don't misfire.
 */
export function materializeDueScheduledConsequences(
  state: GameState,
  nowMs: number,
  registry: CausalRegistry<GameState>,
  ruleRegistry: CausalRuleRegistry<GameState> = causalRuleRegistry
): { state: GameState; materializedCount: number } {
  const existing = state.causalEngine;
  const scheduled = existing?.scheduledConsequences ?? [];
  if (!existing || scheduled.length === 0) {
    return { state, materializedCount: 0 };
  }

  const ts = Math.floor(nowMs);
  const due: ScheduledCausalConsequence[] = [];
  const future: ScheduledCausalConsequence[] = [];
  for (const item of scheduled) {
    if (item.dueTimestamp <= ts) {
      due.push(item);
    } else {
      future.push(item);
    }
  }
  if (due.length === 0) {
    return { state, materializedCount: 0 };
  }

  due.sort((a, b) => a.dueTimestamp - b.dueTimestamp || a.scheduleId.localeCompare(b.scheduleId));
  const ctx = extractWorldInfrastructureContext(state);
  const eventsToEmit: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>> = [];
  const addedTraces: CausalRuleTraceEntry[] = [];

  for (const item of due) {
    const rule = ruleRegistry.getRule(item.ruleId);
    if (rule && !rule.preconditions(state, null, ctx)) {
      continue;
    }
    eventsToEmit.push({
      ...item.event,
      timestamp: ts,
      correlationId: item.correlationId,
      parentEventId: item.parentEventId,
      ruleId: item.ruleId,
      ruleVersion: item.ruleVersion,
    });
    addedTraces.push({
      traceId: `rtrace-mat-${stableHash(item.scheduleId)}`,
      ruleId: item.ruleId,
      ruleVersion: item.ruleVersion,
      triggerEventId: item.parentEventId,
      triggerEventType: item.triggerEventType,
      correlationId: item.correlationId,
      timestamp: ts,
      outcome: 'MATERIALIZED_DELAYED',
      affectedSystems: [...item.affectedSystems],
      emittedEventTypes: [item.event.eventType],
    });
  }

  let updatedState: GameState = {
    ...state,
    causalEngine: {
      ...existing,
      scheduledConsequences: future,
      ruleTraceLog: [...(existing.ruleTraceLog ?? []), ...addedTraces].slice(-MAX_RULE_TRACE_LOG_SIZE),
    },
  };

  if (eventsToEmit.length > 0) {
    updatedState = propagateCausalEvents(updatedState, eventsToEmit, registry, { ruleRegistry }).state;
  }

  return { state: updatedState, materializedCount: eventsToEmit.length };
}

/**
 * Deterministic Dead-Letter Queue recovery helper: retries failed subscriber deliveries
 * from deadLetters using the archived eventLog and clears entries that succeed.
 */
export function retryDeadLetterEvents(
  state: GameState,
  registry: CausalRegistry<GameState>
): { state: GameState; recovered: number; remaining: number } {
  const engine = state.causalEngine;
  if (!engine || engine.deadLetters.length === 0) {
    return { state, recovered: 0, remaining: 0 };
  }

  let currentState = state;
  const remaining: CausalEventDeadLetter[] = [];
  let recovered = 0;
  const worldContext = extractWorldInfrastructureContext(state);

  for (const dl of engine.deadLetters) {
    const sourceEvent = engine.eventLog.find((e) => e.eventId === dl.eventId);
    const matchingSub = registry
      .getSubscriptionsForEvent(dl.eventType)
      .find((item) => item.subscription.subscriptionId === dl.subscriberId);

    if (!sourceEvent || !matchingSub) {
      remaining.push(dl);
      continue;
    }

    try {
      const outcome = matchingSub.subscription.handler(currentState, sourceEvent, worldContext);
      currentState = outcome.nextState;
      recovered += 1;
    } catch (err) {
      remaining.push({
        ...dl,
        attempts: dl.attempts + 1,
        lastError: err instanceof Error ? err.message : 'Retry failed',
      });
    }
  }

  return {
    state: {
      ...currentState,
      causalEngine: {
        ...(currentState.causalEngine ?? engine),
        deadLetters: remaining.slice(-MAX_DEAD_LETTERS_SIZE),
      },
    },
    recovered,
    remaining: remaining.length,
  };
}

/**
 * Deterministic event replay from an explicit historical list (idempotent for already processed events).
 */
export function replayCausalEvents(
  state: GameState,
  events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>,
  registry: CausalRegistry<GameState>
) {
  return propagateCausalEvents(state, events, registry);
}

/**
 * Deterministic Living World causal tick advance (§7 & §8).
 * Called safely from gameEngine.advanceTick without circular dependencies.
 */
export function advanceCausalWorldSimulation(
  prevState: GameState,
  nextState: GameState,
  registry: CausalRegistry<GameState>,
  ruleRegistry: CausalRuleRegistry<GameState> = causalRuleRegistry
): GameState {
  const nextContext = extractWorldInfrastructureContext(nextState);
  const existing = nextState.causalEngine ?? prevState.causalEngine;

  if (!existing) {
    return {
      ...nextState,
      causalEngine: createInitialCausalWorldSimulationState(nextState, nextContext),
    };
  }

  const simNowMs = nextContext.simulationTimestamp ?? nextState.lastSavedTimestamp;
  const dueResult = materializeDueScheduledConsequences(nextState, simNowMs, registry, ruleRegistry);
  const workingNextState = dueResult.state;
  const workingExisting = workingNextState.causalEngine ?? existing;

  const prevContext = extractWorldInfrastructureContext(prevState);
  const detectedEvents = detectWorldConditionEvents(prevState, workingNextState, prevContext, nextContext);

  const hashChanged = Boolean(nextContext.contextHash && nextContext.contextHash !== workingExisting.lastContextHash);
  const dayChanged = (nextContext.worldDay ?? 1) > workingExisting.lastProcessedWorldDay;
  const hasPendingEvents = (workingExisting.pendingEvents?.length ?? 0) > 0;

  const quarantinedNow = workingNextState.universalInventory
    ? Object.values(workingNextState.universalInventory.lots).filter((l) => l.quantity > 0 && l.quarantined).length
    : 0;
  const lowPoliciesNow = workingNextState.universalInventory
    ? evaluateReplenishmentTriggers(workingNextState.universalInventory).map((a) => a.policyId)
    : [];

  if (detectedEvents.length === 0 && !hashChanged && !dayChanged && !hasPendingEvents && dueResult.materializedCount === 0) {
    return workingNextState;
  }

  let updatedState: GameState = {
    ...workingNextState,
    causalEngine: {
      ...workingExisting,
      contextVersion: hashChanged ? workingExisting.contextVersion + 1 : workingExisting.contextVersion,
      lastContextHash: nextContext.contextHash ?? workingExisting.lastContextHash,
      lastProcessedWorldDay: Math.max(workingExisting.lastProcessedWorldDay, nextContext.worldDay ?? 1),
      lastSnapshots: {
        electricityAvailable: nextContext.electricityAvailable,
        communicationsAvailable: nextContext.communicationsAvailable,
        cleanWaterAvailable: nextContext.cleanWaterAvailable,
        transportationAvailable: nextContext.transportationAvailable,
        logisticsAvailable: nextContext.logisticsAvailable,
        financialServicesAvailable: nextContext.financialServicesAvailable,
        parentCompliant: nextContext.regulatoryStatus?.parentCompliant ?? true,
        suspendedInstitutionsKey: nextContext.suspendedInstitutionIds.join(','),
        workforceHealthy: (nextContext.workforceAvailabilityPct ?? 100) >= 50,
        marketStressElevated:
          (nextContext.marketCondition?.liquidityStress ?? 0) >= 50 ||
          (nextContext.marketCondition?.volatilityPct ?? 0) >= 60,
        quarantinedLotCount: quarantinedNow,
        lowReplenishmentPolicyIds: lowPoliciesNow,
      },
    },
  };

  if (detectedEvents.length > 0 || hasPendingEvents) {
    updatedState = propagateCausalEvents(updatedState, detectedEvents, registry, { ruleRegistry }).state;
  }

  return updatedState;
}

export type ReplayStep =
  | {
      kind: 'ACTION';
      request: CausalGatewayRequest;
    }
  | {
      kind: 'EVENTS';
      events: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
    }
  | {
      kind: 'ADVANCE_TIME';
      deltaMs: number;
    };

export function computeCausalStateDigest(state: GameState): string {
  const payload = JSON.stringify({
    cash: state.cash,
    worldTime: state.worldTime,
    universalInventory: state.universalInventory
      ? {
          nextSequence: state.universalInventory.nextSequence,
          totalCumulativeReceivedUnits: state.universalInventory.totalCumulativeReceivedUnits,
          totalCumulativeConsumedUnits: state.universalInventory.totalCumulativeConsumedUnits,
          totalCumulativeSpoiledUnits: state.universalInventory.totalCumulativeSpoiledUnits,
          lots: Object.entries(state.universalInventory.lots)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([id, l]) => [id, l.itemId, l.locationId, l.quantity, l.reservedQuantity, l.condition, l.quarantined]),
        }
      : null,
    causalEngine: state.causalEngine
      ? {
          nextEventSequence: state.causalEngine.nextEventSequence,
          eventIds: state.causalEngine.eventLog.map((e) => `${e.eventId}:${e.eventType}:${e.correlationId ?? ''}`),
          scheduledIds: (state.causalEngine.scheduledConsequences ?? []).map((s) => s.scheduleId),
          ruleTraceOutcomes: (state.causalEngine.ruleTraceLog ?? []).map((r) => `${r.ruleId}:${r.outcome}`),
        }
      : null,
  });
  return stableHash(payload);
}

/**
 * Deterministic end-to-end replay S(t+1) = F(S(t), A(t), R(v)) verifying bit-for-bit
 * identical state digests across independent runs.
 */
export function replayCausalSimulation(params: {
  initialState: GameState;
  steps: readonly ReplayStep[];
  registry: CausalRegistry<GameState>;
  ruleRegistry?: CausalRuleRegistry<GameState>;
}): {
  finalState: GameState;
  stateHash: string;
  stepDigests: string[];
} {
  let state: GameState = structuredClone(params.initialState);
  const ruleReg = params.ruleRegistry ?? causalRuleRegistry;
  const stepDigests: string[] = [];

  for (const step of params.steps) {
    if (step.kind === 'ACTION') {
      const res = executeCausalAction(state, step.request, params.registry);
      state = res.state;
    } else if (step.kind === 'EVENTS') {
      state = propagateCausalEvents(state, step.events, params.registry, { ruleRegistry: ruleReg }).state;
    } else if (step.kind === 'ADVANCE_TIME') {
      const nextElapsed = state.worldTime.elapsedSeconds + Math.max(0, step.deltaMs) / 1000;
      const prev = state;
      const nowMs = state.worldTime.epochTimestamp + nextElapsed * 1000;
      const ctx = extractWorldInfrastructureContext(state);
      let nextInv = state.universalInventory;
      if (nextInv) {
        nextInv = advanceUniversalInventoryTick(nextInv, nowMs, {
          powerAvailable: ctx.electricityAvailable,
          logisticsAvailable: ctx.logisticsAvailable,
        });
      }
      const nextStateBase: GameState = {
        ...state,
        worldTime: {
          ...state.worldTime,
          elapsedSeconds: nextElapsed,
        },
        ...(nextInv ? { universalInventory: nextInv } : {}),
        lastSavedTimestamp: Math.floor(nowMs),
      };
      if (nextStateBase.universalInventory) {
        nextStateBase.universalInventory = syncLegacyStateToUniversalInventory(nextStateBase, nowMs);
      }
      state = advanceCausalWorldSimulation(prev, nextStateBase, params.registry, ruleReg);
    }
    stepDigests.push(computeCausalStateDigest(state));
  }

  return {
    finalState: state,
    stateHash: computeCausalStateDigest(state),
    stepDigests,
  };
}
