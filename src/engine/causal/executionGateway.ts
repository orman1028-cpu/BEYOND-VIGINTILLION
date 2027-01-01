import { eq, gte, isValidBN, ZERO } from '../bigNum';
import { getPersonalFundsBalance } from '../finance/core';
import type { GameState } from '../types';
import {
  CAUSAL_DEFAULT_ACTION_VERSION,
  CAUSAL_RULESET_VERSION,
  isValidCausalUuid,
} from './syncOutboxBridge';
import { CAUSAL_CORE_VERSION, causalRegistry, type CausalRegistry } from './causalRegistry';
import { checkParentEntityCompliance } from './compliance';
import { isWorldContextStale, extractWorldInfrastructureContext } from './worldContext';
import type {
  CausalActor,
  CausalAuditRecord,
  CausalDomain,
  CausalDomainEvent,
  CausalExecutionContext,
  CausalFailureCategory,
  CausalGatewayRequest,
  CausalPreconditionCheck,
  CausalResourceKind,
  CausalTraceEntry,
  CausalWorldSimulationState,
  StructuredCausalExecutionResult,
  WorldInfrastructureContext,
} from './types';

const MAX_AUDIT_LOG_ENTRIES = 200;
const MAX_EVENT_LOG_ENTRIES = 200;
const MAX_PROCESSED_EVENT_KEYS = 400;
const MAX_IDEMPOTENCY_REFS = 500;

/**
 * In-flight concurrency guard preventing overlapping simultaneous mutations
 * on the same action/entity lock key (§12).
 */
const activeExecutionLocks = new Set<string>();

export function acquireCausalExecutionLock(lockKey: string): boolean {
  if (activeExecutionLocks.has(lockKey)) return false;
  activeExecutionLocks.add(lockKey);
  return true;
}

export function releaseCausalExecutionLock(lockKey: string): void {
  activeExecutionLocks.delete(lockKey);
}

export function isCausalLockHeld(lockKey: string): boolean {
  return activeExecutionLocks.has(lockKey);
}

function stableHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function canonicalizeValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'number' && !Number.isFinite(value)) return null;
    return value;
  }
  if (seen.has(value as object)) return '[Circular]';
  seen.add(value as object);
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item, seen));
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  const sorted: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    sorted[k] = canonicalizeValue(v, seen);
  }
  return sorted;
}

function serializePayloadCanonical(payload: unknown): string {
  try {
    return JSON.stringify(canonicalizeValue(payload ?? {}));
  } catch {
    return '{}';
  }
}

function cloneStateSnapshot(state: GameState): GameState {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(state);
    } catch {
      // Fallback below if non-cloneable property appears in runtime test state
    }
  }
  try {
    return JSON.parse(JSON.stringify(state)) as GameState;
  } catch {
    return state;
  }
}

function ensureCausalEngineState(state: GameState, context: WorldInfrastructureContext): CausalWorldSimulationState {
  if (state.causalEngine) {
    return state.causalEngine;
  }
  return {
    version: 1,
    contextVersion: context.snapshotVersion ?? 1,
    lastContextHash: context.contextHash ?? '',
    nextEventSequence: 1,
    lastProcessedWorldDay: context.worldDay ?? 1,
    lastSnapshots: {
      electricityAvailable: context.electricityAvailable,
      communicationsAvailable: context.communicationsAvailable,
      cleanWaterAvailable: context.cleanWaterAvailable,
      transportationAvailable: context.transportationAvailable,
      logisticsAvailable: context.logisticsAvailable,
      financialServicesAvailable: context.financialServicesAvailable,
      parentCompliant: context.regulatoryStatus?.parentCompliant ?? true,
      suspendedInstitutionsKey: context.suspendedInstitutionIds.join(','),
      workforceHealthy: (context.workforceAvailabilityPct ?? 100) >= 50,
      marketStressElevated:
        (context.marketCondition?.liquidityStress ?? 0) >= 50 ||
        (context.marketCondition?.volatilityPct ?? 0) >= 60,
    },
    eventLog: [],
    processedEventKeys: [],
    processedIdempotencyRefs: {},
    pendingEvents: [],
    deadLetters: [],
    auditLog: [],
    npcCooldowns: {},
    npcMemory: {},
    recentReactions: [],
  };
}

function appendAuditAndEvents(
  state: GameState,
  worldContext: WorldInfrastructureContext,
  auditRecord: CausalAuditRecord,
  pendingEvents: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>,
  bumpVersion: boolean,
  idempotencyEntry?: { key: string; ref: string }
): { nextState: GameState; publishedEvents: CausalDomainEvent[] } {
  const prevEngine = ensureCausalEngineState(state, worldContext);
  let nextSeq = prevEngine.nextEventSequence;
  const publishedEvents: CausalDomainEvent[] = [];
  const nextEventLog = [...prevEngine.eventLog];
  const processedSet = new Set(prevEngine.processedEventKeys);

  for (const evt of pendingEvents) {
    if (processedSet.has(evt.idempotencyKey)) continue;
    const materialized: CausalDomainEvent = {
      ...evt,
      eventId: `cevt-${nextSeq}-${stableHash(evt.idempotencyKey)}`,
      sequence: nextSeq,
    };
    nextSeq += 1;
    publishedEvents.push(materialized);
    nextEventLog.push(materialized);
    processedSet.add(evt.idempotencyKey);
  }

  const trimmedEventLog = nextEventLog.slice(-MAX_EVENT_LOG_ENTRIES);
  const trimmedProcessedKeys = [...processedSet].slice(-MAX_PROCESSED_EVENT_KEYS);
  const trimmedAuditLog = [...prevEngine.auditLog, auditRecord].slice(-MAX_AUDIT_LOG_ENTRIES);

  let nextIdempotencyRefs = prevEngine.processedIdempotencyRefs
    ? { ...prevEngine.processedIdempotencyRefs }
    : {};
  if (idempotencyEntry) {
    nextIdempotencyRefs[idempotencyEntry.key] = idempotencyEntry.ref;
    const refKeys = Object.keys(nextIdempotencyRefs);
    if (refKeys.length > MAX_IDEMPOTENCY_REFS) {
      const kept: Record<string, string> = {};
      for (const k of refKeys.slice(-MAX_IDEMPOTENCY_REFS)) {
        kept[k] = nextIdempotencyRefs[k];
      }
      nextIdempotencyRefs = kept;
    }
  }

  const nextEngine: CausalWorldSimulationState = {
    ...prevEngine,
    contextVersion: bumpVersion ? prevEngine.contextVersion + 1 : prevEngine.contextVersion,
    lastContextHash: worldContext.contextHash ?? prevEngine.lastContextHash,
    nextEventSequence: nextSeq,
    eventLog: trimmedEventLog,
    processedEventKeys: trimmedProcessedKeys,
    processedIdempotencyRefs: nextIdempotencyRefs,
    auditLog: trimmedAuditLog,
  };

  return {
    nextState: {
      ...state,
      causalEngine: nextEngine,
    },
    publishedEvents,
  };
}

function verifyFinancialInvariants(
  before: GameState,
  after: GameState,
  options: { mutatesFinances?: boolean } = {}
): { ok: boolean; reason?: string } {
  if (!isValidBN(after.cash) || !gte(after.cash, ZERO)) {
    return { ok: false, reason: 'Corporate cash became invalid or negative after execution.' };
  }
  if (!isValidBN(after.lifetimeEarned) || !isValidBN(after.runEarned)) {
    return { ok: false, reason: 'Corporate earnings ledger became corrupted.' };
  }
  const personalBefore = getPersonalFundsBalance(before.personalFinance);
  const personalAfter = getPersonalFundsBalance(after.personalFinance);
  if (!isValidBN(personalAfter) || !gte(personalAfter, ZERO)) {
    return { ok: false, reason: 'Personal finance balance became invalid or negative.' };
  }
  if (!isValidBN(personalBefore)) {
    return { ok: false, reason: 'Corrupted personal finance state prior to execution.' };
  }
  if (after.corporate?.debt) {
    for (const [facilityId, principal] of Object.entries(after.corporate.debt)) {
      if (!isValidBN(principal) || !gte(principal, ZERO)) {
        return {
          ok: false,
          reason: `Corporate debt ledger for facility '${facilityId}' became invalid or negative after execution.`,
        };
      }
    }
  }
  if (options.mutatesFinances === false) {
    if (!eq(before.cash, after.cash)) {
      return { ok: false, reason: 'Non-financial action unexpectedly mutated corporate cash balance.' };
    }
    if (!eq(personalBefore, personalAfter)) {
      return { ok: false, reason: 'Non-financial action unexpectedly mutated personal cash balance.' };
    }
  }
  return { ok: true };
}

function buildFailureResult<TResult = unknown>(params: {
  state: GameState;
  worldContext: WorldInfrastructureContext;
  actionId: string;
  moduleId: string;
  actor: CausalActor;
  domain: CausalDomain;
  timestamp: number;
  executionStatus: StructuredCausalExecutionResult<GameState, TResult>['executionStatus'];
  decisionResult: CausalTraceEntry['decisionResult'];
  failureCategory: CausalFailureCategory;
  code: string;
  message: string;
  checks: CausalPreconditionCheck[];
  dependencyChain: string[];
  complianceResult: { ok: boolean; code: string; message: string };
  resourceShortage: CausalResourceKind[];
  failedPrerequisite?: CausalPreconditionCheck;
  blockingDependency?: string;
  recoveryRecommendation?: string;
  transactionReference?: string;
  persistAudit?: boolean;
}): StructuredCausalExecutionResult<GameState, TResult> {
  const traceId = `trace-${params.actionId}-${params.timestamp}-${stableHash(params.actor.id + params.code)}`;
  const auditId = `audit-${params.actionId}-${params.timestamp}-${stableHash(traceId)}`;

  const auditRecord: CausalAuditRecord = {
    id: auditId,
    timestamp: Math.floor(params.timestamp),
    domain: params.domain,
    actionType: params.actionId,
    actionId: params.actionId,
    moduleId: params.moduleId,
    actorId: params.actor.id,
    ok: false,
    code: params.code,
    failureCategory: params.failureCategory,
    reason: params.message,
    unmetCheckIds: params.checks.filter((c) => !c.met).map((c) => c.id),
    downstreamEffects: [],
    transactionRef: params.transactionReference,
  };

  let finalState = params.state;
  if (params.persistAudit) {
    finalState = appendAuditAndEvents(params.state, params.worldContext, auditRecord, [], false).nextState;
  }

  const trace: CausalTraceEntry = {
    traceId,
    correlationId: `corr-${stableHash(traceId)}`,
    actionId: params.actionId,
    moduleId: params.moduleId,
    actorId: params.actor.id,
    timestamp: Math.floor(params.timestamp),
    contextVersion: params.worldContext.snapshotVersion ?? 1,
    contextHash: params.worldContext.contextHash ?? '',
    evaluatedPrerequisites: params.checks,
    dependencyChain: params.dependencyChain,
    complianceResult: params.complianceResult,
    resourceResult: {
      ok: params.resourceShortage.length === 0,
      missingResources: params.resourceShortage,
    },
    decisionResult: params.decisionResult,
    executionResult: params.executionStatus === 'ROLLED_BACK' ? 'ROLLED_BACK' : 'NOT_EXECUTED',
    postconditionResult: {
      ok: params.failureCategory !== 'POSTCONDITION_FAILED',
      reason: params.failureCategory === 'POSTCONDITION_FAILED' ? params.message : undefined,
    },
    triggeredEventIds: [],
    downstreamEffects: [],
  };

  return {
    ok: false,
    duplicate: false,
    actionId: params.actionId,
    moduleId: params.moduleId,
    actorId: params.actor.id,
    domain: params.domain,
    executionStatus: params.executionStatus,
    failureCategory: params.failureCategory,
    code: params.code,
    message: params.message,
    state: finalState,
    currentStateSummary: params.failedPrerequisite?.actual ?? params.code,
    requiredStateSummary: params.failedPrerequisite?.required ?? 'Satisfied prerequisites',
    failedPrerequisite: params.failedPrerequisite,
    blockingDependency: params.blockingDependency,
    resourceShortage: params.resourceShortage,
    complianceViolation: params.complianceResult.ok ? undefined : params.complianceResult.message,
    recoveryRecommendation:
      params.recoveryRecommendation ?? params.failedPrerequisite?.remediation ?? 'Resolve unmet prerequisites and retry.',
    transactionReference: params.transactionReference,
    auditReference: auditId,
    trace,
    auditRecord,
    publishedEvents: [],
  };
}

/**
 * Authoritative 18-stage Causal Execution Gateway (§3.1).
 * Zero static switch statements: 100% dynamic lookup against CausalRegistry.
 */
export function executeCausalAction<TPayload = Record<string, unknown>, TResult = unknown>(
  state: GameState,
  request: CausalGatewayRequest<TPayload>,
  registry: CausalRegistry<GameState> = causalRegistry
): StructuredCausalExecutionResult<GameState, TResult> {
  const worldContext = extractWorldInfrastructureContext(state);
  const timestamp = request.timestamp ?? worldContext.simulationTimestamp ?? state.lastSavedTimestamp;

  // Stage 1: Verify actor identity and AI authority boundaries
  const actor: CausalActor = {
    id: request.actor?.id ?? 'player:primary',
    type: request.actor?.type ?? 'PLAYER',
    entityId: request.actor?.entityId ?? 'player-parent-entity',
    isAiAutonomous: request.actor?.isAiAutonomous ?? false,
    allowDirectFinancialMutation: request.actor?.allowDirectFinancialMutation ?? false,
  };

  // Stage 2: Resolve action & module from dynamic CausalRegistry
  const registered = registry.getActionDefinition(request.actionId);
  if (!registered) {
    return buildFailureResult<TResult>({
      state,
      worldContext,
      actionId: request.actionId,
      moduleId: 'unregistered',
      actor,
      domain: 'world_simulation',
      timestamp,
      executionStatus: 'REJECTED',
      decisionResult: 'REJECTED',
      failureCategory: 'VALIDATION_FAILED',
      code: 'UNREGISTERED_ACTION',
      message: `Action '${request.actionId}' is not registered in active CausalRegistry v${CAUSAL_CORE_VERSION}.`,
      checks: [],
      dependencyChain: [],
      complianceResult: { ok: true, code: 'COMPLIANT', message: 'Not evaluated' },
      resourceShortage: [],
      recoveryRecommendation: 'Register and activate the owning causal module before invoking this action.',
    });
  }

  const { moduleId, definition } = registered;
  const domain = definition.domain;
  const dependencyChain = definition.dependencyNodeId ? [definition.dependencyNodeId] : [];

  if (
    actor.isAiAutonomous &&
    (definition.mutatesFinances || definition.mutatesInventory) &&
    !actor.allowDirectFinancialMutation
  ) {
    return buildFailureResult<TResult>({
      state,
      worldContext,
      actionId: request.actionId,
      moduleId,
      actor,
      domain,
      timestamp,
      executionStatus: 'REJECTED',
      decisionResult: 'REJECTED',
      failureCategory: 'COMPLIANCE_VIOLATION',
      code: 'AI_DIRECT_MUTATION_FORBIDDEN',
      message: 'Autonomous AI agents may propose recommendations but cannot directly mutate financial balances or physical inventory.',
      checks: [],
      dependencyChain,
      complianceResult: {
        ok: false,
        code: 'AI_DIRECT_MUTATION_FORBIDDEN',
        message: 'LLM/AI financial and inventory mutation boundary enforced.',
      },
      resourceShortage: [],
      recoveryRecommendation: 'Submit this action as a player-approved command through the engine.',
      persistAudit: true,
    });
  }

  // Stage 3: Stale world context detection (§6 & §10)
  if (request.expectedContextVersion !== undefined || request.expectedContextHash !== undefined) {
    const staleCheck = isWorldContextStale(
      {
        snapshotVersion: request.expectedContextVersion,
        contextHash: request.expectedContextHash,
        simulationTimestamp: timestamp,
      },
      state
    );
    if (staleCheck.stale) {
      return buildFailureResult<TResult>({
        state,
        worldContext: staleCheck.liveContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'REJECTED',
        decisionResult: 'REJECTED',
        failureCategory: 'TRANSACTION_CONFLICT',
        code: 'STALE_CONTEXT',
        message: staleCheck.reason ?? 'World state changed while dialog was open; revalidation required.',
        checks: [],
        dependencyChain,
        complianceResult: { ok: true, code: 'COMPLIANT', message: 'Not evaluated' },
        resourceShortage: [],
        recoveryRecommendation: 'Refresh UI readiness and confirm action against live world conditions.',
      });
    }
  }

  // Stage 4: Offline authority boundary check
  if (request.isOffline && definition.requiresOnlineAuthority) {
    return buildFailureResult<TResult>({
      state,
      worldContext,
      actionId: request.actionId,
      moduleId,
      actor,
      domain,
      timestamp,
      executionStatus: 'DEFERRED_OFFLINE',
      decisionResult: 'DEFERRED_OFFLINE',
      failureCategory: 'OFFLINE_AUTHORITY_REQUIRED',
      code: 'OFFLINE_AUTHORITY_REQUIRED',
      message: `${definition.label} requires authoritative online reconciliation and cannot finalize offline.`,
      checks: [],
      dependencyChain,
      complianceResult: { ok: true, code: 'COMPLIANT', message: 'Deferred' },
      resourceShortage: [],
      recoveryRecommendation: 'Queue action or reconnect before finalizing authoritative settlement.',
      persistAudit: true,
    });
  }

  // Stage 5: Validate input payload schema
  if (definition.validateSchema) {
    const schemaCheck = definition.validateSchema(request.payload);
    if (!schemaCheck.ok) {
      return buildFailureResult<TResult>({
        state,
        worldContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'REJECTED',
        decisionResult: 'REJECTED',
        failureCategory: 'VALIDATION_FAILED',
        code: 'INVALID_ACTION_PAYLOAD',
        message: schemaCheck.error ?? 'Action payload failed schema validation.',
        checks: [],
        dependencyChain,
        complianceResult: { ok: true, code: 'COMPLIANT', message: 'Not evaluated' },
        resourceShortage: [],
        persistAudit: true,
      });
    }
  }

  // Build deterministic execution context
  const idempotencyKey =
    request.idempotencyKey?.trim() ||
    `${request.actionId}:${actor.id}:${worldContext.snapshotVersion ?? 1}:${stableHash(serializePayloadCanonical(request.payload))}`;
  const execCtx: CausalExecutionContext<TPayload, GameState> = {
    state,
    actor,
    actionId: request.actionId,
    moduleId,
    payload: request.payload,
    worldContext,
    idempotencyKey,
    timestamp,
    isOffline: request.isOffline,
  };

  // Stage 6 & 7: Evaluate infrastructure keys & custom capabilities + compliance
  const infraChecks: CausalPreconditionCheck[] = [];
  if (worldContext.essentialServicesEnabled) {
    for (const key of definition.requiredInfraKeys ?? []) {
      const available = Boolean(worldContext[key]);
      infraChecks.push({
        id: `infra.${key}`,
        label: `World infrastructure: ${key}`,
        kind: 'infrastructure',
        resource: key === 'electricityAvailable'
          ? 'ENERGY'
          : key === 'cleanWaterAvailable'
            ? 'WATER'
            : key === 'transportationAvailable' || key === 'logisticsAvailable'
              ? 'TRANSPORTATION'
              : key === 'financialServicesAvailable'
                ? 'BANKING_SERVICES'
                : 'CONNECTIVITY',
        met: available,
        actual: available ? 'Online' : 'Offline',
        required: 'Online',
        remediation: `Restore ${key.replace('Available', '')} infrastructure coverage.`,
      });
    }
  }
  for (const capKey of definition.requiredCapabilities ?? []) {
    const capOk = Boolean(worldContext.capabilities?.[capKey]);
    infraChecks.push({
      id: `capability.${capKey}`,
      label: `Required capability: ${capKey}`,
      kind: 'capability',
      resource: 'CUSTOM_CAPABILITIES',
      met: capOk,
      actual: capOk ? 'Available' : 'Unavailable',
      required: 'Available',
      remediation: `Enable ${capKey} capability before executing ${definition.label}.`,
    });
  }

  const complianceEval = definition.requiresCompliance
    ? checkParentEntityCompliance(state)
    : { ok: true, code: 'COMPLIANT' as const, message: 'Compliance not required for this action.' };

  // Stage 8: Validate ownership if required
  const ownershipEval = definition.validateOwnership
    ? definition.validateOwnership(execCtx)
    : { ok: true };

  // Stage 9, 10, 11: Evaluate registered module preconditions (prerequisites, resources, financial constraints)
  const precondEval = definition.evaluatePreconditions(execCtx);
  const allChecks: CausalPreconditionCheck[] = [...infraChecks, ...precondEval.checks];
  if (!complianceEval.ok && !allChecks.some((c) => c.kind === 'regulatory' && !c.met)) {
    allChecks.unshift({
      id: 'compliance.parent_entity',
      label: 'Legal entity compliance clearance',
      kind: 'regulatory',
      resource: 'PERMITS',
      met: false,
      actual: complianceEval.code,
      required: 'COMPLIANT',
      remediation: complianceEval.message,
    });
  }
  if (!ownershipEval.ok) {
    allChecks.unshift({
      id: 'ownership.authorization',
      label: 'Actor entity ownership authorization',
      kind: 'required',
      met: false,
      actual: 'Denied',
      required: 'Authorized owner/operator',
      remediation: ownershipEval.reason ?? 'Acquire or unlock target entity first.',
    });
  }

  // Stage 12: Verify dependency graph health on active registry
  const graphAudit = registry.getGraphAudit();
  if (!graphAudit.valid && definition.dependencyNodeId) {
    allChecks.push({
      id: 'dependency.graph_health',
      label: 'Dependency graph integrity',
      kind: 'required',
      met: false,
      actual: 'Graph anomaly detected',
      required: 'Acyclic intact dependency graph',
      remediation: 'Resolve broken or cyclic module dependencies before execution.',
    });
  }

  const unmet = allChecks.filter((c) => !c.met);
  const missingResources = [
    ...new Set(
      unmet
        .map((c) => c.resource)
        .filter((r): r is CausalResourceKind => Boolean(r))
    ),
  ];

  // Stage 13: Verify idempotency key & check duplicate replay / payload conflict
  // Check both dedicated bounded idempotency map (survives auditLog trimming) AND auditLog.
  const payloadHash = stableHash(serializePayloadCanonical(request.payload));
  const idempotencyRef = `${idempotencyKey}#${payloadHash}`;
  const storedRef = state.causalEngine?.processedIdempotencyRefs?.[idempotencyKey];
  const existingReplay = state.causalEngine?.auditLog.find(
    (entry) => entry.transactionRef?.startsWith(idempotencyKey + '#')
  );
  const priorRef = storedRef ?? existingReplay?.transactionRef;
  if (priorRef) {
    if (priorRef !== idempotencyRef) {
      return buildFailureResult<TResult>({
        state,
        worldContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'REJECTED',
        decisionResult: 'REJECTED',
        failureCategory: 'IDEMPOTENCY_CONFLICT',
        code: 'IDEMPOTENCY_CONFLICT',
        message: `Idempotency key '${idempotencyKey}' was previously committed with a different payload.`,
        checks: allChecks,
        dependencyChain,
        complianceResult: complianceEval,
        resourceShortage: [],
        recoveryRecommendation: 'Generate a fresh idempotency key for the modified command.',
      });
    }

    const replayRecord: CausalAuditRecord = existingReplay ?? {
      id: `audit-replay-${stableHash(idempotencyRef)}`,
      timestamp: Math.floor(timestamp),
      domain,
      actionType: request.actionId,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      ok: true,
      code: 'DUPLICATE_REPLAY',
      reason: 'Previously committed transaction replayed safely from idempotency registry.',
      unmetCheckIds: [],
      downstreamEffects: [],
      transactionRef: priorRef,
    };

    const replayTrace: CausalTraceEntry = {
      traceId: `trace-replay-${timestamp}`,
      correlationId: `corr-${stableHash(idempotencyKey)}`,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      timestamp: Math.floor(timestamp),
      contextVersion: worldContext.snapshotVersion ?? 1,
      contextHash: worldContext.contextHash ?? '',
      evaluatedPrerequisites: allChecks,
      dependencyChain,
      complianceResult: complianceEval,
      resourceResult: { ok: true, missingResources: [] },
      decisionResult: 'DUPLICATE_REPLAY',
      executionResult: 'NOT_EXECUTED',
      postconditionResult: { ok: true },
      triggeredEventIds: [],
      downstreamEffects: replayRecord.downstreamEffects,
    };

    return {
      ok: replayRecord.ok,
      duplicate: true,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      domain,
      executionStatus: 'DUPLICATE_REPLAY',
      code: replayRecord.code,
      message: `Idempotent replay prevented duplicate execution (${replayRecord.reason}).`,
      state,
      currentStateSummary: 'Idempotent replay',
      requiredStateSummary: 'Unique transaction',
      resourceShortage: [],
      auditReference: replayRecord.id,
      transactionReference: priorRef,
      trace: replayTrace,
      auditRecord: replayRecord,
      publishedEvents: [],
    };
  }

  // Stop before transaction if any precondition failed
  if (unmet.length > 0) {
    const first = unmet[0];
    const failureCategory: CausalFailureCategory = !ownershipEval.ok
      ? 'OWNERSHIP_DENIED'
      : !complianceEval.ok || first.kind === 'regulatory'
        ? 'COMPLIANCE_VIOLATION'
        : first.kind === 'infrastructure'
          ? 'INFRASTRUCTURE_UNAVAILABLE'
          : first.kind === 'financial'
            ? 'FINANCIAL_CONSTRAINT'
            : first.resource
              ? 'RESOURCE_SHORTAGE'
              : precondEval.failureCategory ?? 'PRECONDITION_UNMET';

    return buildFailureResult<TResult>({
      state,
      worldContext,
      actionId: request.actionId,
      moduleId,
      actor,
      domain,
      timestamp,
      executionStatus: 'REJECTED',
      decisionResult: 'REJECTED',
      failureCategory,
      code: precondEval.failureCode ?? (!complianceEval.ok ? complianceEval.code : 'CAUSAL_PRECONDITION_FAILED'),
      message: first.remediation ?? `${first.label} requirement is not satisfied.`,
      checks: allChecks,
      dependencyChain,
      complianceResult: complianceEval,
      resourceShortage: missingResources,
      failedPrerequisite: first,
      blockingDependency: first.id,
      recoveryRecommendation: precondEval.recoveryStrategies?.[0] ?? first.remediation,
      persistAudit: true,
    });
  }

  // Stage 14: Acquire concurrency protection lock
  const lockKey = request.lockKey?.trim() || `${request.actionId}:${actor.entityId ?? actor.id}`;
  if (!acquireCausalExecutionLock(lockKey)) {
    return buildFailureResult<TResult>({
      state,
      worldContext,
      actionId: request.actionId,
      moduleId,
      actor,
      domain,
      timestamp,
      executionStatus: 'REJECTED',
      decisionResult: 'REJECTED',
      failureCategory: 'TRANSACTION_CONFLICT',
      code: 'CONCURRENT_EXECUTION_CONFLICT',
      message: `Concurrent execution conflict detected on lock '${lockKey}'.`,
      checks: allChecks,
      dependencyChain,
      complianceResult: complianceEval,
      resourceShortage: [],
      recoveryRecommendation: 'Wait for the in-flight operation to finish before retrying.',
    });
  }

  try {
    // Stage 15: Deep snapshot pre-execution state for true atomic rollback guarantee
    const snapshotBeforeState = cloneStateSnapshot(state);
    let outcome;
    try {
      outcome = definition.execute(execCtx);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unexpected handler execution error.';
      return buildFailureResult<TResult>({
        state: snapshotBeforeState,
        worldContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'ROLLED_BACK',
        decisionResult: 'AUTHORIZED',
        failureCategory: 'INTERNAL_ENGINE_ERROR',
        code: 'HANDLER_EXCEPTION_ROLLED_BACK',
        message: `Execution rolled back safely: ${errorMessage}`,
        checks: allChecks,
        dependencyChain,
        complianceResult: complianceEval,
        resourceShortage: [],
        recoveryRecommendation: 'Inspect inputs and retry; no state or balance was altered.',
        persistAudit: true,
      });
    }

    if (!outcome.ok) {
      return buildFailureResult<TResult>({
        state: snapshotBeforeState,
        worldContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'ROLLED_BACK',
        decisionResult: 'AUTHORIZED',
        failureCategory: outcome.failureCategory ?? 'PRECONDITION_UNMET',
        code: outcome.code,
        message: outcome.message,
        checks: allChecks,
        dependencyChain,
        complianceResult: complianceEval,
        resourceShortage: [],
        transactionReference: outcome.transactionRef,
        persistAudit: true,
      });
    }

    // Stage 16: Verify postconditions & ledger/balance segregation invariants
    const financialInvariant = verifyFinancialInvariants(snapshotBeforeState, outcome.nextState, {
      mutatesFinances: definition.mutatesFinances,
    });
    if (!financialInvariant.ok) {
      return buildFailureResult<TResult>({
        state: snapshotBeforeState,
        worldContext,
        actionId: request.actionId,
        moduleId,
        actor,
        domain,
        timestamp,
        executionStatus: 'ROLLED_BACK',
        decisionResult: 'AUTHORIZED',
        failureCategory: 'POSTCONDITION_FAILED',
        code: 'FINANCIAL_INVARIANT_ROLLED_BACK',
        message: financialInvariant.reason ?? 'Financial invariant violation triggered atomic rollback.',
        checks: allChecks,
        dependencyChain,
        complianceResult: complianceEval,
        resourceShortage: [],
        persistAudit: true,
      });
    }

    if (definition.validatePostconditions) {
      const postCheck = definition.validatePostconditions(snapshotBeforeState, outcome.nextState, execCtx);
      if (!postCheck.ok) {
        return buildFailureResult<TResult>({
          state: snapshotBeforeState,
          worldContext,
          actionId: request.actionId,
          moduleId,
          actor,
          domain,
          timestamp,
          executionStatus: 'ROLLED_BACK',
          decisionResult: 'AUTHORIZED',
          failureCategory: 'POSTCONDITION_FAILED',
          code: 'POSTCONDITION_FAILED',
          message: postCheck.reason ?? 'Action postcondition check failed; rolled back atomically.',
          checks: allChecks,
          dependencyChain,
          complianceResult: complianceEval,
          resourceShortage: [],
          persistAudit: true,
        });
      }
    }

    // Stage 17 & 18: Commit reconciliation, bounded audit trail, trace, and domain event log
    const downstreamEffects = outcome.downstreamEffects ?? precondEval.downstreamEffects ?? [];
    const auditId = `audit-${request.actionId}-${Math.floor(timestamp)}-${stableHash(idempotencyRef)}`;
    const traceId = `trace-${request.actionId}-${Math.floor(timestamp)}-${stableHash(idempotencyRef)}`;
    const txRef = outcome.transactionRef ?? idempotencyRef;

    const auditRecord: CausalAuditRecord = {
      id: auditId,
      timestamp: Math.floor(timestamp),
      domain,
      actionType: request.actionId,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      ok: true,
      code: outcome.code,
      reason: outcome.message,
      unmetCheckIds: [],
      downstreamEffects,
      transactionRef: idempotencyRef,
    };

    const { nextState: committedState, publishedEvents } = appendAuditAndEvents(
      outcome.nextState,
      worldContext,
      auditRecord,
      outcome.emittedEvents ?? [],
      true,
      { key: idempotencyKey, ref: idempotencyRef }
    );

    const trace: CausalTraceEntry = {
      traceId,
      correlationId: `corr-${stableHash(idempotencyKey)}`,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      timestamp: Math.floor(timestamp),
      contextVersion: committedState.causalEngine?.contextVersion ?? (worldContext.snapshotVersion ?? 1) + 1,
      contextHash: worldContext.contextHash ?? '',
      evaluatedPrerequisites: allChecks,
      dependencyChain,
      complianceResult: complianceEval,
      resourceResult: { ok: true, missingResources: [] },
      decisionResult: 'AUTHORIZED',
      executionResult: 'COMMITTED',
      postconditionResult: { ok: true },
      triggeredEventIds: publishedEvents.map((e) => e.eventId),
      downstreamEffects,
    };

    const resolvedContextVersion =
      committedState.causalEngine?.contextVersion ?? (worldContext.snapshotVersion ?? 1) + 1;
    const resolvedActionVersion =
      typeof definition.actionVersion === 'number' && Number.isInteger(definition.actionVersion) && definition.actionVersion >= 1
        ? definition.actionVersion
        : typeof request.actionVersion === 'number' && Number.isInteger(request.actionVersion) && request.actionVersion >= 1
          ? request.actionVersion
          : CAUSAL_DEFAULT_ACTION_VERSION;
    const replayIntentArgs = (() => {
      try {
        return JSON.parse(JSON.stringify(request.payload ?? {})) as Record<string, unknown> | unknown[] | string | number | boolean | null;
      } catch {
        return {};
      }
    })();
    const replayIntent = Object.freeze({
      ...(isValidCausalUuid(request.commandId) ? { commandId: request.commandId.trim().toLowerCase() } : {}),
      idempotencyKey: idempotencyRef.split('#')[0] || idempotencyKey,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      actionVersion: resolvedActionVersion,
      rulesetVersion: CAUSAL_RULESET_VERSION,
      contextVersion: resolvedContextVersion,
      txSequence: resolvedContextVersion,
      timestamp: Math.floor(timestamp),
      args: replayIntentArgs,
    });

    return {
      ok: true,
      duplicate: false,
      actionId: request.actionId,
      moduleId,
      actorId: actor.id,
      domain,
      executionStatus: 'COMMITTED',
      code: outcome.code,
      message: outcome.message,
      state: committedState,
      result: outcome.result as TResult,
      currentStateSummary: outcome.message,
      requiredStateSummary: 'All prerequisites satisfied',
      resourceShortage: [],
      transactionReference: txRef,
      auditReference: auditId,
      trace,
      auditRecord,
      publishedEvents,
      replayIntent,
    };
  } finally {
    releaseCausalExecutionLock(lockKey);
  }
}

/**
 * Ergonomic adapter returning the standard game ActionResult shape so live UI
 * transactions route seamlessly through the 18-stage Causal Execution Gateway.
 */
export function executeCausalActionAsResult<TPayload = Record<string, unknown>>(
  state: GameState,
  actionId: string,
  payload: TPayload,
  options: Omit<CausalGatewayRequest<TPayload>, 'actionId' | 'payload'> = {},
  registry: CausalRegistry<GameState> = causalRegistry
): { ok: boolean; state: GameState; message: string; causalResult: StructuredCausalExecutionResult<GameState> } {
  const res = executeCausalAction(state, { actionId, payload, ...options }, registry);
  return {
    ok: res.ok,
    state: res.state,
    message: res.message,
    causalResult: res,
  };
}
