import type { EssentialServiceId, GameState, SectorId } from '../types';

export type KnownCausalDomain =
  | 'personal_finance'
  | 'banking'
  | 'digital_banking'
  | 'interbank'
  | 'wallet_payments'
  | 'career'
  | 'business'
  | 'supply_chain'
  | 'workforce'
  | 'essential_services'
  | 'research'
  | 'corporate_regulatory'
  | 'capital_markets'
  | 'parallel_operations'
  | 'freelance_creator'
  | 'shop_marketplace'
  | 'world_simulation'
  | 'npc_league';

/** Open-closed domain identifier; new modules can introduce custom domains without editing core types. */
export type CausalDomain = KnownCausalDomain | (string & {});

export type KnownDependencyKind =
  | 'required'
  | 'optional'
  | 'sequential'
  | 'infrastructure'
  | 'financial'
  | 'operational'
  | 'regulatory'
  | 'workforce'
  | 'market'
  | 'temporal'
  | 'capability';

/** Open-closed dependency classification. */
export type DependencyKind = KnownDependencyKind | (string & {});

export type FacilityLifecycleStage =
  | 'OWNED'
  | 'BUILT'
  | 'INSTALLED'
  | 'CONNECTED'
  | 'OPERATIONAL'
  | 'AVAILABLE'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'DECOMMISSIONED';

export type KnownCausalResourceKind =
  // Canonical Section 4.2 generic resource classes
  | 'ENERGY'
  | 'WATER'
  | 'CONNECTIVITY'
  | 'WORKFORCE'
  | 'CAPITAL'
  | 'MATERIALS'
  | 'LOGISTICS'
  | 'PERMITS'
  | 'SECURITY'
  | 'MAINTENANCE'
  | 'STORAGE'
  | 'CUSTOM_CAPABILITIES'
  // Backward-compatible Phase 1 resource classes
  | 'MONEY'
  | 'BUILDING'
  | 'EQUIPMENT'
  | 'INFRASTRUCTURE'
  | 'RAW_MATERIALS'
  | 'TRANSPORTATION'
  | 'BANKING_SERVICES'
  | 'CONTRACTS'
  | 'OPERATIONAL_CAPACITY';

/** Open-closed resource requirement kind supporting both canonical & future custom resources. */
export type CausalResourceKind = KnownCausalResourceKind | (string & {});

export interface CausalNode {
  id: string;
  domain: CausalDomain;
  moduleId?: string;
  label: string;
  description: string;
  isRoot?: boolean;
  isMilestoneTarget?: boolean;
  resources: CausalResourceKind[];
  fallbackNodeIds?: string[];
  critical?: boolean;
}

export interface CausalEdge {
  from: string;
  to: string;
  kind: DependencyKind;
  rationale: string;
  moduleId?: string;
  critical?: boolean;
}

export interface DependencyGraphAuditReport {
  valid: boolean;
  nodeCount: number;
  edgeCount: number;
  cycles: string[][];
  invalidEdgeRefs: string[];
  duplicateNodeIds: string[];
  unreachableFromRoot: string[];
  deadlockedNodes: string[];
  hiddenCrossModuleDependencies: string[];
  dependencyConflicts: string[];
  unrecoverableChains: string[];
  topologicalOrder: string[];
}

export interface WorldMarketCondition {
  demandMultiplier: number;
  volatilityPct: number;
  liquidityStress: number;
}

export interface WorldRegulatoryStatus {
  parentCompliant: boolean;
  complianceCode: string;
  taxRatePct: number;
  sanctionsClear: boolean;
}

export interface WorldSecurityCondition {
  scorePct: number;
  disrupted: boolean;
}

export interface WorldEnvironmentalCondition {
  compliancePct: number;
  hazardActive: boolean;
}

export interface WorldRegionalCondition {
  activeRegions: number;
  healthPct: number;
}

export interface WorldEconomicIndicators {
  inflationIndex: number;
  policyRateApr: number;
  publicTreasuryPositive: boolean;
}

/**
 * Authoritative deterministic world snapshot passed cleanly into banking,
 * payments, facilities, lifecycle adapters, NPCs, and the execution gateway.
 */
export interface WorldInfrastructureContext {
  essentialServicesEnabled: boolean;
  electricityAvailable: boolean;
  communicationsAvailable: boolean;
  internetAvailable: boolean;
  cleanWaterAvailable: boolean;
  transportationAvailable: boolean;
  logisticsAvailable: boolean;
  financialServicesAvailable: boolean;
  permitCoveragePct: number;
  suspendedInstitutionIds: string[];
  serviceCoveragePct: Partial<Record<EssentialServiceId, number>>;
  sectorContinuity: Partial<Record<SectorId, number>>;
  /** Snapshot metadata for versioned consistency & stale-context detection (§6). */
  snapshotVersion?: number;
  simulationTimestamp?: number;
  worldDay?: number;
  timePhase?: string;
  contextHash?: string;
  workforceAvailabilityPct?: number;
  marketCondition?: WorldMarketCondition;
  regulatoryStatus?: WorldRegulatoryStatus;
  securityCondition?: WorldSecurityCondition;
  environmentalCondition?: WorldEnvironmentalCondition;
  regionalCondition?: WorldRegionalCondition;
  economicIndicators?: WorldEconomicIndicators;
  /** Open capability map for declarative future resources & facility adapters. */
  capabilities?: Record<string, boolean>;
  /** Custom numeric coverage percentages (e.g. 'custom:port_cranes' -> 100). */
  customResourceCoveragePct?: Record<string, number>;
}

export interface FacilityLifecycleEvaluation {
  facilityId: string;
  facilityType?: string;
  domain: CausalDomain;
  label: string;
  stage: FacilityLifecycleStage;
  owned: boolean;
  built: boolean;
  installed: boolean;
  connected: boolean;
  operational: boolean;
  available: boolean;
  decommissioned: boolean;
  capacityMultiplier: number;
  blockers: string[];
  missingResources: CausalResourceKind[];
  remediation?: string;
}

export interface GenericFacilityRequirement {
  id: string;
  kind: CausalResourceKind;
  label: string;
  /** Optional custom capability key checked against WorldInfrastructureContext.capabilities. */
  capabilityKey?: string;
  /** Minimum coverage 0..100 for world utility/custom resource checks. */
  minCoveragePct?: number;
  /** Custom evaluator override when local facility state determines availability (e.g. cash, staff, equipment). */
  satisfied?: boolean;
  actual?: string;
  required?: string;
  /** Whether failure blocks physical/network connection (INSTALLED) vs operational availability (TEMPORARILY_UNAVAILABLE). */
  criticalForConnection?: boolean;
  remediation: string;
}

export interface GenericFacilityInstanceDescriptor {
  facilityId: string;
  facilityType: string;
  domain: CausalDomain;
  label: string;
  owned: boolean;
  built: boolean;
  installed: boolean;
  decommissioned: boolean;
  /** Optional explicit compliance/registration check. Defaults to true if omitted. */
  registered?: boolean;
  /** Optional operational readiness factor 0..1 (maintenance, wear, staffing). Defaults to 1. */
  conditionFactor?: number;
  requirements: GenericFacilityRequirement[];
  allowedTransitions?: Partial<Record<FacilityLifecycleStage, FacilityLifecycleStage[]>>;
}

export interface GenericFacilityAdapterDefinition<TState = GameState> {
  facilityType: string;
  domain: CausalDomain;
  description: string;
  enumerateFacilities: (state: TState, context: WorldInfrastructureContext) => GenericFacilityInstanceDescriptor[];
  allowedTransitions?: Partial<Record<FacilityLifecycleStage, FacilityLifecycleStage[]>>;
}

export interface CausalPreconditionCheck {
  id: string;
  label: string;
  kind: DependencyKind;
  resource?: CausalResourceKind;
  met: boolean;
  actual: string;
  required: string;
  remediation?: string;
}

export interface CausalEvaluationResult {
  ok: boolean;
  code: string;
  domain: CausalDomain;
  actionType: string;
  message: string;
  checks: CausalPreconditionCheck[];
  unmetDependencies: CausalPreconditionCheck[];
  missingResources: CausalResourceKind[];
  downstreamEffects: string[];
  remediation?: string;
}

export interface CausalAuditRecord {
  id: string;
  timestamp: number;
  domain: CausalDomain;
  actionType: string;
  actionId?: string;
  moduleId?: string;
  actorId?: string;
  ok: boolean;
  code: string;
  failureCategory?: CausalFailureCategory;
  reason: string;
  unmetCheckIds: string[];
  downstreamEffects: string[];
  transactionRef?: string;
}

export type CausalActorType = 'PLAYER' | 'CORPORATE_ENTITY' | 'NPC' | 'RIVAL' | 'SYSTEM';

export interface CausalActor {
  id: string;
  type: CausalActorType;
  entityId?: string;
  /** AI agents may recommend actions but never hold direct financial mutation authority. */
  isAiAutonomous?: boolean;
  allowDirectFinancialMutation?: boolean;
}

export type CausalFailureCategory =
  | 'VALIDATION_FAILED'
  | 'PRECONDITION_UNMET'
  | 'INFRASTRUCTURE_UNAVAILABLE'
  | 'COMPLIANCE_VIOLATION'
  | 'OWNERSHIP_DENIED'
  | 'RESOURCE_SHORTAGE'
  | 'FINANCIAL_CONSTRAINT'
  | 'DEPENDENCY_BLOCKED'
  | 'IDEMPOTENCY_CONFLICT'
  | 'TRANSACTION_CONFLICT'
  | 'POSTCONDITION_FAILED'
  | 'OFFLINE_AUTHORITY_REQUIRED'
  | 'INTERNAL_ENGINE_ERROR';

export interface CausalTraceEntry {
  traceId: string;
  correlationId?: string;
  actionId: string;
  moduleId: string;
  actorId: string;
  timestamp: number;
  contextVersion: number;
  contextHash: string;
  evaluatedPrerequisites: CausalPreconditionCheck[];
  dependencyChain: string[];
  complianceResult: { ok: boolean; code: string; message: string };
  resourceResult: { ok: boolean; missingResources: CausalResourceKind[] };
  decisionResult: 'AUTHORIZED' | 'REJECTED' | 'DUPLICATE_REPLAY' | 'DEFERRED_OFFLINE';
  executionResult: 'COMMITTED' | 'ROLLED_BACK' | 'NOT_EXECUTED';
  postconditionResult: { ok: boolean; reason?: string };
  triggeredEventIds: string[];
  downstreamEffects: string[];
}

export interface CausalAlternativeAction {
  actionId: string;
  label: string;
  rationale: string;
  availableNow: boolean;
}

export type UiReadinessStatus =
  | 'AVAILABLE'
  | 'BLOCKED'
  | 'CONDITIONALLY_AVAILABLE'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'REQUIRES_ACTION'
  | 'REQUIRES_APPROVAL';

export interface UiCausalReadiness {
  actionId: string;
  moduleId: string;
  domain: CausalDomain;
  status: UiReadinessStatus;
  allowed: boolean;
  summary: string;
  whyBlocked: string | null;
  missingPrerequisites: CausalPreconditionCheck[];
  resourceRequirements: Array<{
    resource: CausalResourceKind;
    label: string;
    available: boolean;
    actual: string;
    required: string;
  }>;
  dependencyStatus: Array<{
    nodeId: string;
    status: 'READY' | 'DEGRADED' | 'BLOCKED';
    detail: string;
  }>;
  recoveryPath: string[];
  alternativeActions: CausalAlternativeAction[];
  requiresOnlineAuthority: boolean;
  contextVersion: number;
  contextHash: string;
  staleCheckRequired: boolean;
}

export interface CausalDomainEvent {
  eventId: string;
  idempotencyKey: string;
  sequence: number;
  correlationId?: string;
  parentEventId?: string;
  ruleId?: string;
  ruleVersion?: string;
  sourceEntity: string;
  eventType: string;
  timestamp: number;
  previousState: Record<string, unknown>;
  newState: Record<string, unknown>;
  causalOrigin: string;
  affectedDependencies: string[];
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  propagationPolicy: 'IMMEDIATE' | 'TICK_BOUNDED' | 'COOLDOWN_DEBOUNCED';
  recoveryCondition?: string;
  depth?: number;
}

export type CausalRuleTiming =
  | { mode: 'IMMEDIATE' }
  | { mode: 'DELAYED'; delayMs: number };

export interface ScheduledCausalConsequence {
  scheduleId: string;
  ruleId: string;
  ruleVersion: string;
  correlationId: string;
  parentEventId: string;
  triggerEventType: string;
  dueTimestamp: number;
  createdAt: number;
  affectedSystems: CausalDomain[];
  event: Omit<CausalDomainEvent, 'eventId' | 'sequence'>;
}

export interface CausalRuleTraceEntry {
  traceId: string;
  ruleId: string;
  ruleVersion: string;
  triggerEventId: string;
  triggerEventType: string;
  correlationId: string;
  timestamp: number;
  outcome:
    | 'EXECUTED_IMMEDIATE'
    | 'SCHEDULED_DELAYED'
    | 'MATERIALIZED_DELAYED'
    | 'SKIPPED_COOLDOWN'
    | 'SKIPPED_CYCLE_GUARD';
  affectedSystems: CausalDomain[];
  emittedEventTypes: string[];
  notes?: string;
}

export interface CausalEventDeadLetter {
  eventId: string;
  eventType: string;
  subscriberId: string;
  attempts: number;
  lastError: string;
  failedAt: number;
}

export interface CausalNpcEntityReaction {
  id: string;
  actorId: string;
  actorRole: string;
  eventType: string;
  timestamp: number;
  visibleToActor: boolean;
  actionSummary: string;
  cooldownUntil: number;
  costAppliedUsd: number;
}

export interface CausalNpcMemoryEntry {
  lastEventType: string;
  lastEventAt: number;
  streakCount: number;
  adaptationSummary: string;
}

export interface CausalWorldSimulationState {
  version: 1;
  contextVersion: number;
  lastContextHash: string;
  nextEventSequence: number;
  lastProcessedWorldDay: number;
  lastSnapshots: {
    electricityAvailable: boolean;
    communicationsAvailable: boolean;
    cleanWaterAvailable: boolean;
    transportationAvailable: boolean;
    logisticsAvailable: boolean;
    financialServicesAvailable: boolean;
    parentCompliant: boolean;
    suspendedInstitutionsKey: string;
    workforceHealthy?: boolean;
    marketStressElevated?: boolean;
    quarantinedLotCount?: number;
    lowReplenishmentPolicyIds?: string[];
  };
  eventLog: CausalDomainEvent[];
  processedEventKeys: string[];
  processedIdempotencyRefs?: Record<string, string>;
  pendingEvents?: CausalDomainEvent[];
  scheduledConsequences?: ScheduledCausalConsequence[];
  ruleTraceLog?: CausalRuleTraceEntry[];
  ruleCooldowns?: Record<string, number>;
  deadLetters: CausalEventDeadLetter[];
  auditLog: CausalAuditRecord[];
  npcCooldowns: Record<string, number>;
  npcMemory?: Record<string, CausalNpcMemoryEntry>;
  recentReactions: CausalNpcEntityReaction[];
  autonomousWorld?: AutonomousCivilizationSnapshot;
}

export interface AutonomousAgentSnapshot {
  id: string;
  name: string;
  role: 'citizen' | 'merchant' | 'utility_operator' | 'employer' | 'financier' | 'regulator';
  walletCents: number;
  posture: 'EXPANDING' | 'STABLE' | 'CONSERVE_LIQUIDITY' | 'STRESSED';
  needs: {
    energy: number;
    water: number;
    liquidity: number;
    stability: number;
  };
  trustScore: number;
  lastDecision: string;
  lastDecisionTick: number;
  completedTransactions: number;
}

export interface AutonomousCivilizationSnapshot {
  version: 1;
  tickCount: number;
  cursor: number;
  totalPoolCents: number;
  totalVolumeCents: number;
  totalTransactions: number;
  agents: AutonomousAgentSnapshot[];
}

export interface CausalExecutionContext<TPayload = Record<string, unknown>, TState = GameState> {
  state: TState;
  actor: CausalActor;
  actionId: string;
  moduleId: string;
  payload: TPayload;
  worldContext: WorldInfrastructureContext;
  idempotencyKey: string;
  timestamp: number;
  isOffline?: boolean;
}

export interface CausalHandlerOutcome<TState = GameState, TResult = unknown> {
  ok: boolean;
  nextState: TState;
  result?: TResult;
  code: string;
  message: string;
  failureCategory?: CausalFailureCategory;
  transactionRef?: string;
  downstreamEffects?: string[];
  emittedEvents?: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
}

export interface CausalActionDefinition<TPayload = Record<string, unknown>, TState = GameState, TResult = unknown> {
  actionId: string;
  actionVersion?: number;
  moduleId?: string;
  domain: CausalDomain;
  label: string;
  description: string;
  dependencyNodeId?: string;
  requiresCompliance?: boolean;
  requiresOwnership?: boolean;
  requiresOnlineAuthority?: boolean;
  mutatesFinances?: boolean;
  mutatesInventory?: boolean;
  requiredInfraKeys?: Array<
    keyof Pick<
      WorldInfrastructureContext,
      | 'electricityAvailable'
      | 'communicationsAvailable'
      | 'internetAvailable'
      | 'cleanWaterAvailable'
      | 'transportationAvailable'
      | 'logisticsAvailable'
      | 'financialServicesAvailable'
    >
  >;
  requiredCapabilities?: string[];
  validateSchema?: (payload: TPayload) => { ok: boolean; error?: string };
  evaluatePreconditions: (ctx: CausalExecutionContext<TPayload, TState>) => {
    checks: CausalPreconditionCheck[];
    failureCode?: string;
    failureCategory?: CausalFailureCategory;
    downstreamEffects?: string[];
    recoveryStrategies?: string[];
  };
  validateOwnership?: (ctx: CausalExecutionContext<TPayload, TState>) => {
    ok: boolean;
    reason?: string;
  };
  execute: (ctx: CausalExecutionContext<TPayload, TState>) => CausalHandlerOutcome<TState, TResult>;
  validatePostconditions?: (
    beforeState: TState,
    afterState: TState,
    ctx: CausalExecutionContext<TPayload, TState>
  ) => { ok: boolean; reason?: string };
  alternativeActions?: (ctx: CausalExecutionContext<TPayload, TState>) => CausalAlternativeAction[];
  uiReadiness?: {
    title: string;
    category: string;
    requiresApproval?: boolean;
  };
}

export interface CausalEventSubscription<TState = GameState> {
  subscriptionId: string;
  eventTypes: string[];
  priority: number;
  cooldownSeconds?: number;
  handler: (
    state: TState,
    event: CausalDomainEvent,
    context: WorldInfrastructureContext
  ) => {
    nextState: TState;
    emittedEvents?: Array<Omit<CausalDomainEvent, 'eventId' | 'sequence'>>;
    reactions?: CausalNpcEntityReaction[];
  };
}

export interface CausalModuleManifest<TState = GameState> {
  moduleId: string;
  version: string;
  compatibleCoreRange: string;
  domain: CausalDomain;
  label: string;
  description: string;
  requiresModules?: string[];
  nodes?: CausalNode[];
  edges?: CausalEdge[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  actions?: CausalActionDefinition<any, TState, any>[];
  facilityAdapters?: GenericFacilityAdapterDefinition<TState>[];
  eventSubscriptions?: CausalEventSubscription<TState>[];
  activationValidator?: (
    state: TState,
    context: WorldInfrastructureContext
  ) => { ok: boolean; reason?: string };
}

export interface CausalReplayIntent {
  readonly commandId?: string;
  readonly idempotencyKey: string;
  readonly actionId: string;
  readonly moduleId: string;
  readonly actorId: string;
  readonly actionVersion: number;
  readonly rulesetVersion: string;
  readonly contextVersion: number;
  readonly txSequence: number;
  readonly timestamp: number;
  readonly args: Record<string, unknown> | unknown[] | string | number | boolean | null;
}

export interface CausalGatewayRequest<TPayload = Record<string, unknown>> {
  actionId: string;
  actionVersion?: number;
  commandId?: string;
  payload: TPayload;
  actor?: Partial<CausalActor>;
  idempotencyKey?: string;
  timestamp?: number;
  expectedContextVersion?: number;
  expectedContextHash?: string;
  isOffline?: boolean;
  lockKey?: string;
}

export interface StructuredCausalExecutionResult<TState = GameState, TResult = unknown> {
  ok: boolean;
  duplicate: boolean;
  actionId: string;
  moduleId: string;
  actorId: string;
  domain: CausalDomain;
  executionStatus: 'COMMITTED' | 'REJECTED' | 'DUPLICATE_REPLAY' | 'ROLLED_BACK' | 'DEFERRED_OFFLINE';
  failureCategory?: CausalFailureCategory;
  code: string;
  message: string;
  state: TState;
  result?: TResult;
  currentStateSummary: string;
  requiredStateSummary: string;
  failedPrerequisite?: CausalPreconditionCheck;
  blockingDependency?: string;
  resourceShortage: CausalResourceKind[];
  complianceViolation?: string;
  recoveryRecommendation?: string;
  transactionReference?: string;
  auditReference: string;
  trace: CausalTraceEntry;
  auditRecord: CausalAuditRecord;
  publishedEvents: CausalDomainEvent[];
  replayIntent?: CausalReplayIntent;
}

export interface CausalRegistryModuleRecord<TState = GameState> {
  manifest: CausalModuleManifest<TState>;
  active: boolean;
  registeredAt: number;
  integrityHash: string;
}

export interface CausalRegistrySnapshot {
  coreVersion: string;
  integrityHash: string;
  moduleCount: number;
  activeModuleCount: number;
  nodeCount: number;
  edgeCount: number;
  actionCount: number;
  facilityAdapterCount: number;
  subscriptionCount: number;
  modules: Array<{
    moduleId: string;
    version: string;
    domain: CausalDomain;
    active: boolean;
    actions: string[];
    facilityTypes: string[];
  }>;
  graphAudit: DependencyGraphAuditReport;
}

/**
 * Legacy Phase 1 request type kept 100% compatible with existing callers/tests.
 */
export type CausalActionRequest =
  | {
      type: 'atm_withdraw';
      terminalId: string;
      cardId: string;
      amountUsd: number;
    }
  | {
      type: 'atm_deposit';
      terminalId: string;
      cardId: string;
      amountUsd: number;
    }
  | {
      type: 'interbank_transfer';
      sourceAccountId: string;
      destinationAccountId: string;
      railId: 'BI_FAST_SIM' | 'SKNBI_SIM';
      amountUsd: number;
    }
  | {
      type: 'wallet_topup';
      bankAccountId: string;
      walletAccountId: string;
      amountUsd: number;
    }
  | {
      type: 'buy_business';
      businessId: string;
      qty?: number | 'max';
    }
  | {
      type: 'upgrade_business';
      businessId: string;
    }
  | {
      type: 'open_branch';
      businessId: string;
    }
  | {
      type: 'order_procurement';
      chainId: string;
    }
  | {
      type: 'expand_storage';
      chainId: string;
    }
  | {
      type: 'build_essential_facility';
      serviceId: EssentialServiceId;
    }
  | {
      type: 'build_admin_center';
    }
  | {
      type: 'build_research_facility';
      facilityId: string;
    }
  | {
      type: 'start_research';
      nodeId: string;
    }
  | {
      type: 'acquire_company';
      acquisitionId: string;
    }
  | {
      type: 'execute_merger';
      mergerId: string;
    };
