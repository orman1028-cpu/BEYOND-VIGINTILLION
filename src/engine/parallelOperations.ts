import {
  add,
  deserializeBN,
  div,
  fromNumber,
  isValidBN,
  gt,
  gte,
  mulScalar,
  sub,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import {
  CORPORATE_REVENUE_GROUPS,
  PARALLEL_REVENUE_MODEL_TERMS,
  PLAYER_HOLDING_ENTITY_ID,
  computeHoldingEconomicBasePerSec,
  evaluateCorporateRevenueGroups,
  getCorporateRevenueGroup,
  isHoldingFoundationTarget,
  resolveDefaultGroupForLaunch,
  type CorporateRevenueGroupId,
  type ParallelRevenueModelTerms,
} from './corporateRevenueCatalog';
import { getBusinessAcquisitionReferencePrice } from './globalBusinessValuation';
import { computeEconomy } from './economy';
import { appendOrMergePeriodJournal, postSimpleJournal } from './regulatory/accounting';
import type {
  EconomicSummary,
  GameState,
  ParallelOperationsState,
  ParallelRevenueAccountingBucket,
  ParallelRevenueModel,
  ParallelRevenueStream,
  ParallelRevenueStreamStatus,
} from './types';
import type { JournalEntry, JournalLine } from './regulatory/types';

export {
  PARALLEL_REVENUE_MODEL_TERMS,
  PLAYER_HOLDING_ENTITY_ID,
  isHoldingFoundationTarget,
  type ParallelRevenueModelTerms,
} from './corporateRevenueCatalog';

export const PARALLEL_OPERATIONS_VERSION = 1 as const;
export const PARALLEL_OPERATIONS_MAX_STREAMS = 500;
export const PARALLEL_OPERATIONS_MAX_REVENUE_SHARE = 0.15;
export const PARALLEL_OPERATIONS_HOLDING_MAX_REVENUE_SHARE = 0.25;
export const PARALLEL_OPERATIONS_MAX_STREAMS_PER_BUSINESS = 4;
export const PARALLEL_OPERATIONS_HOLDING_BASE_SLOTS = 6;
export const PARALLEL_OPERATIONS_SLOT_LIMIT = 40;
export const PARALLEL_OPERATIONS_AUTONOMOUS_CASH_BUFFER_MULT = 3;
const WORLD_DAY_SECONDS = 86_400;

export interface ParallelOperationActionResult {
  ok: boolean;
  state: GameState;
  message: string;
  stream?: ParallelRevenueStream;
}

export function createInitialParallelOperationsState(): ParallelOperationsState {
  return {
    version: PARALLEL_OPERATIONS_VERSION,
    nextStreamSequence: 1,
    autonomousEnabled: false,
    streams: [],
    totalRevenue: ZERO,
    totalOperatingRevenue: ZERO,
    totalNonOperatingRevenue: ZERO,
    totalOperatingCost: ZERO,
    totalFinancialCost: ZERO,
    totalLaunchCost: ZERO,
    totalNetIncome: ZERO,
  };
}

function hasPlayerWideEntitlement(state: GameState): boolean {
  return (state.shop?.inventory ?? []).some((item) =>
    item.productId === 'corporate-revenue-economics-engine' &&
    item.kind === 'entitlement' &&
    item.status === 'OWNED' &&
    item.entitlement?.effectId === 'corporate.revenue_engine' &&
    item.entitlement?.productVersion === 1 &&
    item.entitlement?.scope === 'PLAYER' &&
    item.entitlement?.license === 'PERMANENT'
  );
}

function getActiveOrPausedStreams(operations: ParallelOperationsState): ParallelRevenueStream[] {
  return operations.streams.filter((stream) => stream.status === 'ACTIVE' || stream.status === 'PAUSED');
}

export function getParallelOperationsCapacity(state: GameState): {
  ownedBusinessCount: number;
  usedSlots: number;
  maximumSlots: number;
} {
  const ownedBusinessCount = Object.values(state.businesses).filter((business) => business.owned > 0).length;
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  return {
    ownedBusinessCount,
    usedSlots: getActiveOrPausedStreams(operations).length,
    maximumSlots: Math.min(
      PARALLEL_OPERATIONS_SLOT_LIMIT,
      PARALLEL_OPERATIONS_HOLDING_BASE_SLOTS + ownedBusinessCount * PARALLEL_OPERATIONS_MAX_STREAMS_PER_BUSINESS
    ),
  };
}

function getTargetMaxSlots(businessId: string): number {
  return isHoldingFoundationTarget(businessId)
    ? PARALLEL_OPERATIONS_HOLDING_BASE_SLOTS
    : PARALLEL_OPERATIONS_MAX_STREAMS_PER_BUSINESS;
}

function getTargetMaxShare(businessId: string): number {
  return isHoldingFoundationTarget(businessId)
    ? PARALLEL_OPERATIONS_HOLDING_MAX_REVENUE_SHARE
    : PARALLEL_OPERATIONS_MAX_REVENUE_SHARE;
}

function getParentEntity(state: GameState) {
  return state.corporateRegistry.entities.find((entity) => entity.id === 'player-parent-entity' && entity.isActive)
    ?? state.corporateRegistry.entities.find((entity) => entity.isActive);
}

function isEntityCompliantForParallelOps(state: GameState): { ok: true; entity: NonNullable<ReturnType<typeof getParentEntity>> } | { ok: false; reason: string } {
  const entity = getParentEntity(state);
  if (!entity || entity.functionalCurrency.toUpperCase() !== 'USD') {
    return { ok: false, reason: 'Parallel Operations v1 currently requires an active parent entity with USD functional currency.' };
  }
  if (
    entity.sanctionsStatus === 'listed' ||
    entity.sanctionsStatus === 'potential_match' ||
    state.corporateRegistry.sanctionsScreening?.blockedPartyIds?.includes(entity.id)
  ) {
    return { ok: false, reason: 'Regulatory hold prevents operating supplementary streams on the selected parent entity.' };
  }
  return { ok: true, entity };
}

function getBusinessOperatingMetrics(summary: EconomicSummary, businessId: string) {
  const metrics = summary.businesses[businessId];
  if (!metrics || !gt(metrics.revenuePerSec, ZERO) || !gt(metrics.netIncomePerSec, ZERO)) return null;
  return metrics;
}

function getTargetRevenueBasePerSec(
  state: GameState,
  summary: EconomicSummary,
  businessId: string
): BigNum | null {
  if (isHoldingFoundationTarget(businessId)) {
    const base = computeHoldingEconomicBasePerSec(state, summary);
    return gt(base, ZERO) ? base : null;
  }
  if (!state.businesses[businessId] || state.businesses[businessId].owned < 1) return null;
  const metrics = getBusinessOperatingMetrics(summary, businessId);
  return metrics ? metrics.revenuePerSec : null;
}

function getShareForBusiness(
  operations: ParallelOperationsState,
  businessId: string,
  excludedStreamId?: string
): number {
  return getActiveOrPausedStreams(operations)
    .filter((stream) => stream.businessId === businessId && stream.id !== excludedStreamId)
    .reduce((total, stream) => total + PARALLEL_REVENUE_MODEL_TERMS[stream.model].revenueShare, 0);
}

function getOperatingSlotCount(
  operations: ParallelOperationsState,
  businessId: string
): number {
  return getActiveOrPausedStreams(operations).filter((stream) => stream.businessId === businessId).length;
}

function resolveStreamAccountingTerms(
  model: ParallelRevenueModel,
  groupId?: string,
  existingBucket?: ParallelRevenueAccountingBucket
): {
  accountingBucket: ParallelRevenueAccountingBucket;
  financialCostShare: number;
} {
  const group = getCorporateRevenueGroup(groupId);
  if (group) {
    return {
      accountingBucket: existingBucket ?? group.accountingBucket,
      financialCostShare: group.financialCostShare,
    };
  }
  const fallbackBucket: ParallelRevenueAccountingBucket =
    existingBucket ?? (model === 'ASSET_LEASING' || model === 'IP_LICENSING' ? 'NON_OPERATING' : 'OPERATING');
  return {
    accountingBucket: fallbackBucket,
    financialCostShare: 0,
  };
}

export interface CreateParallelStreamOptions {
  groupId?: CorporateRevenueGroupId;
  autonomous?: boolean;
}

export function createParallelRevenueStream(
  state: GameState,
  businessId: string,
  model: ParallelRevenueModel,
  options?: CreateParallelStreamOptions
): ParallelOperationActionResult {
  const summary = computeEconomy(state);
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const terms = PARALLEL_REVENUE_MODEL_TERMS[model];
  const isHolding = isHoldingFoundationTarget(businessId);
  if (!hasPlayerWideEntitlement(state)) {
    return { ok: false, state, message: 'Corporate Revenue & Economics Engine entitlement is required.' };
  }
  if (!terms) return { ok: false, state, message: 'Unsupported parallel revenue model.' };
  if (!isHolding && (!state.businesses[businessId] || state.businesses[businessId].owned < 1)) {
    return { ok: false, state, message: 'The selected business must be owned and active.' };
  }
  const baseRevenuePerSec = getTargetRevenueBasePerSec(state, summary, businessId);
  if (!baseRevenuePerSec) {
    return {
      ok: false,
      state,
      message: isHolding
        ? 'An active economic base is required to launch Holding-stage revenue streams.'
        : 'The selected business must have positive revenue and operating net income.',
    };
  }
  const metrics = isHolding ? null : getBusinessOperatingMetrics(summary, businessId);
  if (terms.requiresCompletedResearch && (state.research.completedResearch?.length ?? 0) < 1) {
    return { ok: false, state, message: 'IP licensing requires at least one completed research project.' };
  }
  if (operations.streams.length >= PARALLEL_OPERATIONS_MAX_STREAMS) {
    return { ok: false, state, message: 'The parallel operations archive has reached its safe stream limit.' };
  }

  const resolvedGroup =
    getCorporateRevenueGroup(options?.groupId) ??
    resolveDefaultGroupForLaunch(
      businessId,
      metrics ? metrics.def.sectorId : 'holding',
      model
    );

  const duplicateStream = operations.streams.some((stream) => {
    if (stream.businessId !== businessId || (stream.status !== 'ACTIVE' && stream.status !== 'PAUSED')) {
      return false;
    }
    return isHolding
      ? (stream.groupId ? stream.groupId === resolvedGroup.id : stream.model === model)
      : stream.model === model;
  });
  if (duplicateStream) {
    return { ok: false, state, message: 'This target already has an active or paused stream for this capability.' };
  }

  const capacity = getParallelOperationsCapacity(state);
  if (capacity.usedSlots >= capacity.maximumSlots ||
      getOperatingSlotCount(operations, businessId) >= getTargetMaxSlots(businessId)) {
    return { ok: false, state, message: 'Parallel operations capacity is full for the current portfolio.' };
  }
  const projectedShare = getShareForBusiness(operations, businessId) + terms.revenueShare;
  if (projectedShare > getTargetMaxShare(businessId) + 1e-9) {
    return {
      ok: false,
      state,
      message: `The revenue-share ceiling of ${Math.round(getTargetMaxShare(businessId) * 100)}% would be exceeded.`,
    };
  }

  let launchCost = ZERO;
  if (!isHolding) {
    const referencePrice = getBusinessAcquisitionReferencePrice(businessId);
    if (!gt(referencePrice, ZERO)) {
      return { ok: false, state, message: 'A reference acquisition price is unavailable for the selected business.' };
    }
    launchCost = mulScalar(referencePrice, terms.launchCostShare);
    if (!gt(launchCost, ZERO) || !gte(state.cash, launchCost)) {
      return { ok: false, state, message: 'Corporate Cash is insufficient for the required launch cost.' };
    }
  }

  const compliance = isEntityCompliantForParallelOps(state);
  if (!compliance.ok) {
    return { ok: false, state, message: compliance.reason };
  }
  const entity = compliance.entity;

  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const worldPostedAt = (state.worldTime?.epochTimestamp ?? state.lastSavedTimestamp) + now * 1000;
  const sequence = operations.nextStreamSequence;
  const stream: ParallelRevenueStream = {
    id: 'parallel-stream-' + sequence,
    model,
    businessId,
    status: 'ACTIVE',
    groupId: resolvedGroup.id,
    accountingBucket: resolvedGroup.accountingBucket,
    autonomous: Boolean(options?.autonomous),
    createdAtWorldSeconds: now,
    expiresAtWorldSeconds: now + terms.durationSeconds,
    launchCost,
    cumulativeRevenue: ZERO,
    cumulativeOperatingCost: ZERO,
    cumulativeFinancialCost: ZERO,
    cumulativeNetIncome: ZERO,
  };

  let nextRegistry = state.corporateRegistry;
  if (gt(launchCost, ZERO)) {
    const posted = postSimpleJournal(state.corporateRegistry, {
      transactionId: 'parallel-operations-launch:' + stream.id,
      entityId: entity.id,
      description: `Parallel Operations launch cost — ${businessId} / ${resolvedGroup.name}`,
      postedAt: worldPostedAt,
      sourceType: 'parallel_operations',
      debitAccount: 'EXPENSE.OPERATING',
      creditAccount: 'ASSET.CASH',
      amount: launchCost,
      currency: entity.functionalCurrency,
    });
    if (!posted.ok) return { ok: false, state, message: posted.message };
    nextRegistry = posted.registry;
  }

  const nextOperations: ParallelOperationsState = {
    ...operations,
    nextStreamSequence: sequence + 1,
    streams: [...operations.streams, stream],
    totalLaunchCost: add(operations.totalLaunchCost, launchCost),
    totalNetIncome: sub(operations.totalNetIncome, launchCost),
  };
  const nextState: GameState = {
    ...state,
    cash: sub(state.cash, launchCost),
    lifetimeNetProfit: sub(state.lifetimeNetProfit, launchCost),
    corporateRegistry: nextRegistry,
    parallelOperations: nextOperations,
  };
  return {
    ok: true,
    state: nextState,
    stream,
    message: isHolding
      ? `Holding-stage stream activated (${resolvedGroup.name}) under your permanent license.`
      : 'Parallel revenue stream launched. The corporate launch cost is journaled and the stream is active.',
  };
}

export function setParallelRevenueStreamStatus(
  state: GameState,
  streamId: string,
  nextStatus: Extract<ParallelRevenueStreamStatus, 'ACTIVE' | 'PAUSED' | 'CANCELLED'>
): ParallelOperationActionResult {
  const summary = computeEconomy(state);
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const index = operations.streams.findIndex((stream) => stream.id === streamId);
  if (index < 0) return { ok: false, state, message: 'Parallel revenue stream was not found.' };
  const stream = operations.streams[index];
  if (stream.status === 'COMPLETED' || stream.status === 'CANCELLED') {
    return { ok: false, state, message: 'A completed or cancelled stream cannot be restarted.' };
  }
  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  if (now >= stream.expiresAtWorldSeconds) {
    const completed = { ...stream, status: 'COMPLETED' as const };
    const streams = [...operations.streams];
    streams[index] = completed;
    const nextState = { ...state, parallelOperations: { ...operations, streams } };
    return { ok: false, state: nextState, message: 'The contract term has ended; the stream is now completed.' };
  }
  if (nextStatus === 'ACTIVE') {
    if (!hasPlayerWideEntitlement(state)) {
      return { ok: false, state, message: 'Corporate Revenue & Economics Engine entitlement is required.' };
    }
    const compliance = isEntityCompliantForParallelOps(state);
    if (!compliance.ok) {
      return { ok: false, state, message: compliance.reason };
    }
    if (!getTargetRevenueBasePerSec(state, summary, stream.businessId)) {
      return { ok: false, state, message: 'Resume requires an active operating base or profitable business.' };
    }
    const terms = PARALLEL_REVENUE_MODEL_TERMS[stream.model];
    if (getShareForBusiness(operations, stream.businessId) > getTargetMaxShare(stream.businessId) + 1e-9 ||
        getParallelOperationsCapacity(state).usedSlots > getParallelOperationsCapacity(state).maximumSlots) {
      return { ok: false, state, message: 'Current portfolio capacity or revenue-share limits prevent resuming this stream.' };
    }
    if (terms.requiresCompletedResearch && (state.research.completedResearch?.length ?? 0) < 1) {
      return { ok: false, state, message: 'IP licensing cannot resume until at least one research project is completed.' };
    }
  }
  if (stream.status === nextStatus) {
    return { ok: true, state, stream, message: 'The stream already has the requested status.' };
  }
  const updated = { ...stream, status: nextStatus };
  const streams = [...operations.streams];
  streams[index] = updated;
  const nextState = { ...state, parallelOperations: { ...operations, streams } };
  return {
    ok: true,
    state: nextState,
    stream: updated,
    message: nextStatus === 'CANCELLED'
      ? 'The stream was cancelled. The original launch cost is not refundable.'
      : nextStatus === 'PAUSED'
        ? 'The stream is paused. No revenue or operating cost will accrue while paused.'
        : 'The stream is active again and subject to the original contract expiry.',
  };
}

export function setAutonomousRevenueMode(
  state: GameState,
  enabled: boolean
): ParallelOperationActionResult {
  if (!hasPlayerWideEntitlement(state)) {
    return { ok: false, state, message: 'Corporate Revenue & Economics Engine entitlement is required.' };
  }
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const nextState: GameState = {
    ...state,
    parallelOperations: {
      ...operations,
      autonomousEnabled: enabled,
    },
  };
  if (enabled) {
    return {
      ...reconcileAutonomousCorporateRevenue(nextState, computeEconomy(nextState), { maxLaunches: PARALLEL_OPERATIONS_SLOT_LIMIT }),
      ok: true,
      message: 'Autonomous Corporate Revenue Engine enabled. Eligible opportunities are scanned and activated automatically.',
    };
  }
  return {
    ok: true,
    state: nextState,
    message: 'Autonomous scanning paused. Existing active streams continue operating normally.',
  };
}

/**
 * Autonomous Engine Scanner & Orchestrator:
 * - Evaluates all owned companies, assets, capital buffers, capacity limits, research, and regulation.
 * - Automatically prunes old closed archive entries above 450 so autonomous operations never stall.
 * - Automatically activates profitable opportunities up to capacity & 15% business rev-share ceiling
 *   while maintaining a 3x launch-cost cash safety buffer in Corporate Cash.
 */
export function reconcileAutonomousCorporateRevenue(
  state: GameState,
  summary: EconomicSummary,
  options?: { maxLaunches?: number; forceScan?: boolean }
): { state: GameState; launchedCount: number } {
  if (!hasPlayerWideEntitlement(state)) return { state, launchedCount: 0 };
  const initialOps =
    state.parallelOperations ??
    ({ ...createInitialParallelOperationsState(), autonomousEnabled: true } satisfies ParallelOperationsState);
  if (!options?.forceScan && initialOps.autonomousEnabled !== true) {
    return { state, launchedCount: 0 };
  }

  const compliance = isEntityCompliantForParallelOps(state);
  if (!compliance.ok) return { state, launchedCount: 0 };

  let currentState = state.parallelOperations ? state : { ...state, parallelOperations: initialOps };

  // Auto-prune oldest closed archive entries when approaching archive cap
  if (initialOps.streams.length >= PARALLEL_OPERATIONS_MAX_STREAMS - 50) {
    const pruned = pruneClosedParallelStreams(currentState);
    if (pruned.ok) currentState = pruned.state;
  }

  const currentOps = currentState.parallelOperations ?? createInitialParallelOperationsState();
  const now = Math.max(0, currentState.worldTime?.elapsedSeconds ?? 0);
  const maxLaunches = Math.max(1, options?.maxLaunches ?? 2);

  // Build ranked candidate list across all 16 revenue groups x profitable owned businesses
  const evaluatedGroups = evaluateCorporateRevenueGroups(currentState, summary, true);
  interface CandidateOpportunity {
    groupId: CorporateRevenueGroupId;
    businessId: string;
    model: ParallelRevenueModel;
    estimatedNetPerSec: BigNum;
    launchCost: BigNum;
    scoreWeight: number;
  }
  const candidates: CandidateOpportunity[] = [];

  for (const evalGroup of evaluatedGroups) {
    if (evalGroup.status !== 'ACTIVE' && evalGroup.status !== 'ELIGIBLE') continue;
    const model = evalGroup.group.preferredModel;
    const terms = PARALLEL_REVENUE_MODEL_TERMS[model];
    for (const businessId of evalGroup.matchingBusinessIds) {
      const preview = previewParallelStreamLaunch(
        currentState,
        summary,
        businessId,
        model,
        evalGroup.group.id
      );
      if (!preview.termNetPositive || !gt(preview.estimatedNetPerSec, ZERO)) continue;
      candidates.push({
        groupId: evalGroup.group.id,
        businessId,
        model,
        estimatedNetPerSec: preview.estimatedNetPerSec,
        launchCost: preview.launchCost,
        scoreWeight: evalGroup.group.tier === 'SPECIAL' ? 1.25 : 1.0,
      });
    }
  }

  candidates.sort((a, b) => {
    const aVal = toNumberClamped(mulScalar(a.estimatedNetPerSec, a.scoreWeight));
    const bVal = toNumberClamped(mulScalar(b.estimatedNetPerSec, b.scoreWeight));
    return bVal - aVal;
  });

  let launchedCount = 0;
  for (const candidate of candidates) {
    if (launchedCount >= maxLaunches) break;
    const opsNow = currentState.parallelOperations ?? currentOps;
    const cap = getParallelOperationsCapacity(currentState);
    const isHolding = isHoldingFoundationTarget(candidate.businessId);
    if (cap.usedSlots >= cap.maximumSlots) break;
    if (getOperatingSlotCount(opsNow, candidate.businessId) >= getTargetMaxSlots(candidate.businessId)) continue;
    if (opsNow.streams.some((s) =>
      s.businessId === candidate.businessId &&
      (isHolding ? s.groupId === candidate.groupId : s.model === candidate.model) &&
      (s.status === 'ACTIVE' || s.status === 'PAUSED')
    )) {
      continue;
    }
    const terms = PARALLEL_REVENUE_MODEL_TERMS[candidate.model];
    if (getShareForBusiness(opsNow, candidate.businessId) + terms.revenueShare > getTargetMaxShare(candidate.businessId) + 1e-9) {
      continue;
    }
    // Capital safety guard: keep >= 3x launch cost inside Corporate Cash (Holding stage has ZERO launch cost)
    const requiredReserve = gt(candidate.launchCost, ZERO)
      ? mulScalar(candidate.launchCost, PARALLEL_OPERATIONS_AUTONOMOUS_CASH_BUFFER_MULT)
      : ZERO;
    if (!gte(currentState.cash, requiredReserve)) continue;

    const launchRes = createParallelRevenueStream(
      currentState,
      candidate.businessId,
      candidate.model,
      { groupId: candidate.groupId, autonomous: true }
    );
    if (launchRes.ok) {
      currentState = launchRes.state;
      launchedCount += 1;
    }
  }

  const finalOps = currentState.parallelOperations ?? currentOps;
  if (launchedCount > 0 || finalOps.lastScanWorldSeconds !== now) {
    currentState = {
      ...currentState,
      parallelOperations: {
        ...finalOps,
        lastScanWorldSeconds: now,
      },
    };
  }
  return { state: currentState, launchedCount };
}

export function advanceParallelOperations(
  state: GameState,
  summary: EconomicSummary,
  dtSeconds: number
): GameState {
  const operations = state.parallelOperations;
  if (!operations || operations.streams.length === 0 || dtSeconds <= 0 || !hasPlayerWideEntitlement(state)) return state;
  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const intervalStart = Math.max(0, now - dtSeconds);
  const compliance = isEntityCompliantForParallelOps(state);
  if (!compliance.ok) {
    const pausedAll = operations.streams.map((stream) =>
      stream.status === 'ACTIVE'
        ? { ...stream, status: now >= stream.expiresAtWorldSeconds ? ('COMPLETED' as const) : ('PAUSED' as const) }
        : stream
    );
    const changed = pausedAll.some((s, i) => s !== operations.streams[i]);
    return changed ? { ...state, parallelOperations: { ...operations, streams: pausedAll } } : state;
  }
  const entity = compliance.entity;

  let totalOperatingRevenue = ZERO;
  let totalNonOperatingRevenue = ZERO;
  let totalOperatingCost = ZERO;
  let totalFinancialCost = ZERO;

  const streams = operations.streams.map((stream) => {
    if (stream.status !== 'ACTIVE') return stream;
    const baseRevPerSec = getTargetRevenueBasePerSec(state, summary, stream.businessId);
    if (!baseRevPerSec) {
      return now >= stream.expiresAtWorldSeconds
        ? { ...stream, status: 'COMPLETED' as const }
        : { ...stream, status: 'PAUSED' as const };
    }
    const activeStart = Math.max(intervalStart, stream.createdAtWorldSeconds);
    const activeEnd = Math.min(now, stream.expiresAtWorldSeconds);
    const activeSeconds = Math.max(0, activeEnd - activeStart);
    if (activeSeconds <= 0) {
      return now >= stream.expiresAtWorldSeconds
        ? { ...stream, status: 'COMPLETED' as const }
        : stream;
    }
    const terms = PARALLEL_REVENUE_MODEL_TERMS[stream.model];
    const accountingTerms = resolveStreamAccountingTerms(stream.model, stream.groupId, stream.accountingBucket);
    const grossRevenue = mulScalar(baseRevPerSec, activeSeconds * terms.revenueShare);
    const operatingCost = mulScalar(grossRevenue, terms.operatingCostShare);
    const financialCost = accountingTerms.financialCostShare > 0
      ? mulScalar(grossRevenue, accountingTerms.financialCostShare)
      : ZERO;
    const netIncome = sub(sub(grossRevenue, operatingCost), financialCost);

    if (accountingTerms.accountingBucket === 'NON_OPERATING') {
      totalNonOperatingRevenue = add(totalNonOperatingRevenue, grossRevenue);
    } else {
      totalOperatingRevenue = add(totalOperatingRevenue, grossRevenue);
    }
    totalOperatingCost = add(totalOperatingCost, operatingCost);
    totalFinancialCost = add(totalFinancialCost, financialCost);

    return {
      ...stream,
      accountingBucket: accountingTerms.accountingBucket,
      cumulativeRevenue: add(stream.cumulativeRevenue, grossRevenue),
      cumulativeOperatingCost: add(stream.cumulativeOperatingCost, operatingCost),
      cumulativeFinancialCost: add(stream.cumulativeFinancialCost ?? ZERO, financialCost),
      cumulativeNetIncome: add(stream.cumulativeNetIncome, netIncome),
      ...(activeEnd >= stream.expiresAtWorldSeconds ? { status: 'COMPLETED' as const } : {}),
    };
  });

  const totalRevenue = add(totalOperatingRevenue, totalNonOperatingRevenue);
  if (!gt(totalRevenue, ZERO)) {
    const changed = streams.some((stream, index) => stream !== operations.streams[index]);
    return changed ? { ...state, parallelOperations: { ...operations, streams } } : state;
  }

  const periodTimestamp = state.worldTime.epochTimestamp + now * 1000;
  const periodKey = new Date(periodTimestamp).toISOString().slice(0, 10);
  const totalExpenses = add(totalOperatingCost, totalFinancialCost);
  const nextCashDelta = sub(totalRevenue, totalExpenses);

  const lines: JournalLine[] = [];
  lines.push({
    accountCode: 'ASSET.CASH',
    description: 'Parallel operations gross receipts',
    currency: 'USD',
    debit: totalRevenue,
    credit: ZERO,
  });
  if (gt(totalOperatingRevenue, ZERO)) {
    lines.push({
      accountCode: 'REVENUE.PARALLEL_OPERATIONS',
      description: 'Supplementary operating business revenue',
      currency: 'USD',
      debit: ZERO,
      credit: totalOperatingRevenue,
    });
  }
  if (gt(totalNonOperatingRevenue, ZERO)) {
    lines.push({
      accountCode: 'REVENUE.NON_OPERATING',
      description: 'Non-operating lease, royalty & treasury yield',
      currency: 'USD',
      debit: ZERO,
      credit: totalNonOperatingRevenue,
    });
  }
  if (gt(totalOperatingCost, ZERO)) {
    lines.push({
      accountCode: 'EXPENSE.OPERATING',
      description: 'Parallel operations operating expenses',
      currency: 'USD',
      debit: totalOperatingCost,
      credit: ZERO,
    });
  }
  if (gt(totalFinancialCost, ZERO)) {
    lines.push({
      accountCode: 'EXPENSE.FINANCIAL',
      description: 'Parallel operations financing & settlement costs',
      currency: 'USD',
      debit: totalFinancialCost,
      credit: ZERO,
    });
  }
  lines.push({
    accountCode: 'ASSET.CASH',
    description: 'Parallel operations operating & financial disbursements',
    currency: 'USD',
    debit: ZERO,
    credit: totalExpenses,
  });

  const entry: JournalEntry = {
    id: 'parallel-operations-close:' + entity.id + ':' + periodKey,
    transactionId: 'parallel-operations-close:' + entity.id + ':' + periodKey,
    postedAt: periodTimestamp,
    description: 'Parallel Business Operations daily revenue and separated expenses',
    entityId: entity.id,
    sourceType: 'parallel_operations',
    periodKey,
    lines,
  };
  const posted = appendOrMergePeriodJournal(state.corporateRegistry, entry);
  if (!posted.ok) {
    const statusOnlyStreams = operations.streams.map((stream, index) => {
      const nextStream = streams[index];
      if (nextStream.status !== stream.status) {
        return { ...stream, status: nextStream.status };
      }
      return stream;
    });
    const statusChanged = statusOnlyStreams.some((s, i) => s !== operations.streams[i]);
    return statusChanged ? { ...state, parallelOperations: { ...operations, streams: statusOnlyStreams } } : state;
  }

  const nextOperations: ParallelOperationsState = {
    ...operations,
    streams,
    totalRevenue: add(operations.totalRevenue, totalRevenue),
    totalOperatingRevenue: add(operations.totalOperatingRevenue ?? operations.totalRevenue, totalOperatingRevenue),
    totalNonOperatingRevenue: add(operations.totalNonOperatingRevenue ?? ZERO, totalNonOperatingRevenue),
    totalOperatingCost: add(operations.totalOperatingCost, totalOperatingCost),
    totalFinancialCost: add(operations.totalFinancialCost ?? ZERO, totalFinancialCost),
    totalNetIncome: add(operations.totalNetIncome, nextCashDelta),
  };
  return {
    ...state,
    cash: add(state.cash, nextCashDelta),
    lifetimeEarned: add(state.lifetimeEarned, totalRevenue),
    runEarned: add(state.runEarned, totalRevenue),
    lifetimeNetProfit: add(state.lifetimeNetProfit, nextCashDelta),
    corporateRegistry: posted.registry,
    parallelOperations: nextOperations,
  };
}

export function getStreamNetProfitInclLaunch(stream: ParallelRevenueStream): BigNum {
  return sub(stream.cumulativeNetIncome, stream.launchCost);
}

export function getStreamBreakEvenPct(stream: ParallelRevenueStream): number {
  if (!gt(stream.launchCost, ZERO)) return 100;
  const ratio = toNumberClamped(div(stream.cumulativeNetIncome, stream.launchCost));
  if (!Number.isFinite(ratio) || ratio <= 0) return 0;
  return Math.min(999, Math.max(0, ratio * 100));
}

export function getParallelBusinessExposure(
  state: GameState,
  businessId: string
): {
  usedSlots: number;
  remainingSlots: number;
  usedShare: number;
  remainingShare: number;
} {
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const usedSlots = getOperatingSlotCount(operations, businessId);
  const usedShare = getShareForBusiness(operations, businessId);
  const maxSlots = getTargetMaxSlots(businessId);
  const maxShare = getTargetMaxShare(businessId);
  return {
    usedSlots,
    remainingSlots: Math.max(0, maxSlots - usedSlots),
    usedShare,
    remainingShare: Math.max(0, maxShare - usedShare),
  };
}

export function getParallelStreamRunRate(
  state: GameState,
  summary: EconomicSummary,
  stream: ParallelRevenueStream
): {
  revenuePerSec: BigNum;
  operatingRevenuePerSec: BigNum;
  nonOperatingRevenuePerSec: BigNum;
  operatingCostPerSec: BigNum;
  financialCostPerSec: BigNum;
  netIncomePerSec: BigNum;
  eligible: boolean;
} {
  if (stream.status !== 'ACTIVE' || !hasPlayerWideEntitlement(state)) {
    return {
      revenuePerSec: ZERO,
      operatingRevenuePerSec: ZERO,
      nonOperatingRevenuePerSec: ZERO,
      operatingCostPerSec: ZERO,
      financialCostPerSec: ZERO,
      netIncomePerSec: ZERO,
      eligible: false,
    };
  }
  const baseRevenuePerSec = getTargetRevenueBasePerSec(state, summary, stream.businessId);
  if (!baseRevenuePerSec) {
    return {
      revenuePerSec: ZERO,
      operatingRevenuePerSec: ZERO,
      nonOperatingRevenuePerSec: ZERO,
      operatingCostPerSec: ZERO,
      financialCostPerSec: ZERO,
      netIncomePerSec: ZERO,
      eligible: false,
    };
  }
  const terms = PARALLEL_REVENUE_MODEL_TERMS[stream.model];
  const accountingTerms = resolveStreamAccountingTerms(stream.model, stream.groupId, stream.accountingBucket);
  const revenuePerSec = mulScalar(baseRevenuePerSec, terms.revenueShare);
  const operatingCostPerSec = mulScalar(revenuePerSec, terms.operatingCostShare);
  const financialCostPerSec = accountingTerms.financialCostShare > 0
    ? mulScalar(revenuePerSec, accountingTerms.financialCostShare)
    : ZERO;
  return {
    revenuePerSec,
    operatingRevenuePerSec: accountingTerms.accountingBucket === 'OPERATING' ? revenuePerSec : ZERO,
    nonOperatingRevenuePerSec: accountingTerms.accountingBucket === 'NON_OPERATING' ? revenuePerSec : ZERO,
    operatingCostPerSec,
    financialCostPerSec,
    netIncomePerSec: sub(sub(revenuePerSec, operatingCostPerSec), financialCostPerSec),
    eligible: true,
  };
}

export function computeParallelOperationsSummary(
  state: GameState,
  summary: EconomicSummary
): {
  activeCount: number;
  pausedCount: number;
  completedCount: number;
  cancelledCount: number;
  closedCount: number;
  totalGroupsCount: number;
  mainGroupsCount: number;
  specialGroupsCount: number;
  activeGroupCount: number;
  eligibleGroupCount: number;
  liveRevenuePerSec: BigNum;
  liveOperatingRevenuePerSec: BigNum;
  liveNonOperatingRevenuePerSec: BigNum;
  liveOperatingCostPerSec: BigNum;
  liveFinancialCostPerSec: BigNum;
  liveNetIncomePerSec: BigNum;
  totalOperatingRevenue: BigNum;
  totalNonOperatingRevenue: BigNum;
  totalOperatingCost: BigNum;
  totalFinancialCost: BigNum;
  archiveUsed: number;
  archiveMax: number;
  reconciledNetProfitInclLaunch: BigNum;
} {
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const entitled = hasPlayerWideEntitlement(state);
  const evaluatedGroups = evaluateCorporateRevenueGroups(state, summary, entitled);
  const activeGroupCount = evaluatedGroups.filter((g) => g.status === 'ACTIVE').length;
  const eligibleGroupCount = evaluatedGroups.filter((g) => g.status === 'ACTIVE' || g.status === 'ELIGIBLE').length;

  let activeCount = 0;
  let pausedCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;
  let liveRevenuePerSec = ZERO;
  let liveOperatingRevenuePerSec = ZERO;
  let liveNonOperatingRevenuePerSec = ZERO;
  let liveOperatingCostPerSec = ZERO;
  let liveFinancialCostPerSec = ZERO;
  let liveNetIncomePerSec = ZERO;

  let computedOperatingRevenue = ZERO;
  let computedNonOperatingRevenue = ZERO;
  let computedFinancialCost = ZERO;

  for (const stream of operations.streams) {
    const accountingTerms = resolveStreamAccountingTerms(stream.model, stream.groupId, stream.accountingBucket);
    if (accountingTerms.accountingBucket === 'NON_OPERATING') {
      computedNonOperatingRevenue = add(computedNonOperatingRevenue, stream.cumulativeRevenue);
    } else {
      computedOperatingRevenue = add(computedOperatingRevenue, stream.cumulativeRevenue);
    }
    computedFinancialCost = add(computedFinancialCost, stream.cumulativeFinancialCost ?? ZERO);

    if (stream.status === 'ACTIVE') {
      activeCount += 1;
      const rate = getParallelStreamRunRate(state, summary, stream);
      liveRevenuePerSec = add(liveRevenuePerSec, rate.revenuePerSec);
      liveOperatingRevenuePerSec = add(liveOperatingRevenuePerSec, rate.operatingRevenuePerSec);
      liveNonOperatingRevenuePerSec = add(liveNonOperatingRevenuePerSec, rate.nonOperatingRevenuePerSec);
      liveOperatingCostPerSec = add(liveOperatingCostPerSec, rate.operatingCostPerSec);
      liveFinancialCostPerSec = add(liveFinancialCostPerSec, rate.financialCostPerSec);
      liveNetIncomePerSec = add(liveNetIncomePerSec, rate.netIncomePerSec);
    } else if (stream.status === 'PAUSED') {
      pausedCount += 1;
    } else if (stream.status === 'COMPLETED') {
      completedCount += 1;
    } else if (stream.status === 'CANCELLED') {
      cancelledCount += 1;
    }
  }

  const totalOperatingRevenue = operations.totalOperatingRevenue ?? computedOperatingRevenue;
  const totalNonOperatingRevenue = operations.totalNonOperatingRevenue ?? computedNonOperatingRevenue;
  const totalFinancialCost = operations.totalFinancialCost ?? computedFinancialCost;

  return {
    activeCount,
    pausedCount,
    completedCount,
    cancelledCount,
    closedCount: completedCount + cancelledCount,
    totalGroupsCount: CORPORATE_REVENUE_GROUPS.length,
    mainGroupsCount: CORPORATE_REVENUE_GROUPS.filter((g) => g.tier === 'MAIN').length,
    specialGroupsCount: CORPORATE_REVENUE_GROUPS.filter((g) => g.tier === 'SPECIAL').length,
    activeGroupCount,
    eligibleGroupCount,
    liveRevenuePerSec,
    liveOperatingRevenuePerSec,
    liveNonOperatingRevenuePerSec,
    liveOperatingCostPerSec,
    liveFinancialCostPerSec,
    liveNetIncomePerSec,
    totalOperatingRevenue,
    totalNonOperatingRevenue,
    totalOperatingCost: operations.totalOperatingCost,
    totalFinancialCost,
    archiveUsed: operations.streams.length,
    archiveMax: PARALLEL_OPERATIONS_MAX_STREAMS,
    reconciledNetProfitInclLaunch: sub(
      sub(operations.totalRevenue, add(operations.totalOperatingCost, totalFinancialCost)),
      operations.totalLaunchCost
    ),
  };
}

export function previewParallelStreamLaunch(
  state: GameState,
  summary: EconomicSummary,
  businessId: string,
  model: ParallelRevenueModel,
  groupId?: CorporateRevenueGroupId
): {
  launchCost: BigNum;
  estimatedRevenuePerSec: BigNum;
  estimatedOperatingCostPerSec: BigNum;
  estimatedFinancialCostPerSec: BigNum;
  estimatedNetPerSec: BigNum;
  accountingBucket: ParallelRevenueAccountingBucket;
  paybackSeconds: number | null;
  projectedTermRevenue: BigNum;
  projectedTermOperatingCost: BigNum;
  projectedTermNetInclLaunch: BigNum;
  termNetPositive: boolean;
  marginPct: number;
} {
  const terms = PARALLEL_REVENUE_MODEL_TERMS[model];
  const isHolding = isHoldingFoundationTarget(businessId);
  const referencePrice = businessId && !isHolding ? getBusinessAcquisitionReferencePrice(businessId) : ZERO;
  const launchCost = isHolding ? ZERO : mulScalar(referencePrice, terms.launchCostShare);
  const baseRevenuePerSec = businessId ? getTargetRevenueBasePerSec(state, summary, businessId) : null;
  const metrics = businessId && !isHolding ? getBusinessOperatingMetrics(summary, businessId) : null;
  const resolvedGroup = groupId
    ? getCorporateRevenueGroup(groupId)
    : isHolding
      ? resolveDefaultGroupForLaunch(businessId, 'holding', model)
      : metrics
        ? resolveDefaultGroupForLaunch(businessId, metrics.def.sectorId, model)
        : undefined;
  const accountingTerms = resolveStreamAccountingTerms(model, resolvedGroup?.id);
  const marginPct = Math.max(0, (1 - terms.operatingCostShare - accountingTerms.financialCostShare) * 100);

  if (!baseRevenuePerSec) {
    return {
      launchCost,
      estimatedRevenuePerSec: ZERO,
      estimatedOperatingCostPerSec: ZERO,
      estimatedFinancialCostPerSec: ZERO,
      estimatedNetPerSec: ZERO,
      accountingBucket: accountingTerms.accountingBucket,
      paybackSeconds: null,
      projectedTermRevenue: ZERO,
      projectedTermOperatingCost: ZERO,
      projectedTermNetInclLaunch: sub(ZERO, launchCost),
      termNetPositive: false,
      marginPct,
    };
  }

  const estimatedRevenuePerSec = mulScalar(baseRevenuePerSec, terms.revenueShare);
  const estimatedOperatingCostPerSec = mulScalar(estimatedRevenuePerSec, terms.operatingCostShare);
  const estimatedFinancialCostPerSec = accountingTerms.financialCostShare > 0
    ? mulScalar(estimatedRevenuePerSec, accountingTerms.financialCostShare)
    : ZERO;
  const estimatedNetPerSec = sub(sub(estimatedRevenuePerSec, estimatedOperatingCostPerSec), estimatedFinancialCostPerSec);
  const paybackSeconds = gt(estimatedNetPerSec, ZERO) && gt(launchCost, ZERO)
    ? Math.max(0, toNumberClamped(div(launchCost, estimatedNetPerSec)))
    : gt(estimatedNetPerSec, ZERO)
      ? 0
      : null;
  const projectedTermRevenue = mulScalar(estimatedRevenuePerSec, terms.durationSeconds);
  const projectedTermOperatingCost = mulScalar(estimatedOperatingCostPerSec, terms.durationSeconds);
  const projectedTermFinancialCost = mulScalar(estimatedFinancialCostPerSec, terms.durationSeconds);
  const projectedTermNetInclLaunch = sub(
    sub(projectedTermRevenue, add(projectedTermOperatingCost, projectedTermFinancialCost)),
    launchCost
  );

  return {
    launchCost,
    estimatedRevenuePerSec,
    estimatedOperatingCostPerSec,
    estimatedFinancialCostPerSec,
    estimatedNetPerSec,
    accountingBucket: accountingTerms.accountingBucket,
    paybackSeconds: paybackSeconds !== null && Number.isFinite(paybackSeconds) ? paybackSeconds : null,
    projectedTermRevenue,
    projectedTermOperatingCost,
    projectedTermNetInclLaunch,
    termNetPositive: gt(projectedTermNetInclLaunch, ZERO),
    marginPct,
  };
}

export function bulkSetParallelStreamStatus(
  state: GameState,
  nextStatus: 'PAUSED' | 'ACTIVE'
): ParallelOperationActionResult {
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const summary = computeEconomy(state);
  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const hasEntitlement = hasPlayerWideEntitlement(state);
  if (nextStatus === 'ACTIVE' && !hasEntitlement) {
    return { ok: false, state, message: 'Corporate Revenue & Economics Engine entitlement is required.' };
  }
  const compliance = isEntityCompliantForParallelOps(state);
  if (nextStatus === 'ACTIVE' && !compliance.ok) {
    return { ok: false, state, message: compliance.reason };
  }

  let changedCount = 0;
  let skippedCount = 0;
  const hasResearch = (state.research.completedResearch?.length ?? 0) >= 1;
  const capacity = getParallelOperationsCapacity(state);

  const streams = operations.streams.map((stream) => {
    if (stream.status === 'COMPLETED' || stream.status === 'CANCELLED') return stream;
    if (now >= stream.expiresAtWorldSeconds) {
      changedCount += 1;
      return { ...stream, status: 'COMPLETED' as const };
    }
    if (nextStatus === 'PAUSED' && stream.status === 'ACTIVE') {
      changedCount += 1;
      return { ...stream, status: 'PAUSED' as const };
    }
    if (nextStatus === 'ACTIVE' && stream.status === 'PAUSED') {
      const terms = PARALLEL_REVENUE_MODEL_TERMS[stream.model];
      const eligible =
        !!getTargetRevenueBasePerSec(state, summary, stream.businessId) &&
        (!terms.requiresCompletedResearch || hasResearch) &&
        getShareForBusiness(operations, stream.businessId) <= getTargetMaxShare(stream.businessId) + 1e-9 &&
        capacity.usedSlots <= capacity.maximumSlots;
      if (!eligible) {
        skippedCount += 1;
        return stream;
      }
      changedCount += 1;
      return { ...stream, status: 'ACTIVE' as const };
    }
    return stream;
  });

  if (changedCount === 0) {
    return {
      ok: false,
      state,
      message:
        nextStatus === 'PAUSED'
          ? 'No active streams to pause.'
          : skippedCount > 0
            ? `${skippedCount} paused stream(s) remain ineligible to resume.`
            : 'No paused streams to resume.',
    };
  }

  return {
    ok: true,
    state: { ...state, parallelOperations: { ...operations, streams } },
    message:
      nextStatus === 'PAUSED'
        ? `Paused ${changedCount} parallel revenue stream${changedCount > 1 ? 's' : ''}.`
        : `Resumed ${changedCount} stream${changedCount > 1 ? 's' : ''}${skippedCount > 0 ? ` (${skippedCount} ineligible remained paused)` : ''}.`,
  };
}

export function pruneClosedParallelStreams(state: GameState): ParallelOperationActionResult {
  const operations = state.parallelOperations ?? createInitialParallelOperationsState();
  const kept = operations.streams.filter((stream) => stream.status === 'ACTIVE' || stream.status === 'PAUSED');
  const removedCount = operations.streams.length - kept.length;
  if (removedCount === 0) {
    return { ok: false, state, message: 'No completed or cancelled streams to prune.' };
  }
  return {
    ok: true,
    state: {
      ...state,
      parallelOperations: {
        ...operations,
        streams: kept,
      },
    },
    message: `Archived and cleared ${removedCount} closed stream${removedCount > 1 ? 's' : ''}. Historical totals remain intact.`,
  };
}

export function resetParallelOperationsForAscension(
  operations?: ParallelOperationsState
): ParallelOperationsState {
  if (!operations) return createInitialParallelOperationsState();
  const streams = operations.streams.map((stream) =>
    stream.status === 'ACTIVE' || stream.status === 'PAUSED'
      ? { ...stream, status: 'CANCELLED' as const }
      : stream
  );
  return {
    ...operations,
    streams,
  };
}

const ALLOWED_MODELS = new Set<ParallelRevenueModel>([
  'SERVICE_CONTRACT', 'DISTRIBUTION_PARTNERSHIP', 'ASSET_LEASING', 'IP_LICENSING',
]);
const ALLOWED_STATUSES = new Set<ParallelRevenueStreamStatus>(['ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED']);
const ALLOWED_BUCKETS = new Set<ParallelRevenueAccountingBucket>(['OPERATING', 'NON_OPERATING']);

export function serializeParallelOperationsState(state: ParallelOperationsState) {
  return {
    version: PARALLEL_OPERATIONS_VERSION,
    nextStreamSequence: state.nextStreamSequence,
    ...(state.autonomousEnabled !== undefined ? { autonomousEnabled: state.autonomousEnabled } : {}),
    ...(state.lastScanWorldSeconds !== undefined ? { lastScanWorldSeconds: state.lastScanWorldSeconds } : {}),
    streams: state.streams.map((stream) => ({
      ...stream,
      launchCost: { m: stream.launchCost.m, e: stream.launchCost.e },
      cumulativeRevenue: { m: stream.cumulativeRevenue.m, e: stream.cumulativeRevenue.e },
      cumulativeOperatingCost: { m: stream.cumulativeOperatingCost.m, e: stream.cumulativeOperatingCost.e },
      ...(stream.cumulativeFinancialCost !== undefined
        ? { cumulativeFinancialCost: { m: stream.cumulativeFinancialCost.m, e: stream.cumulativeFinancialCost.e } }
        : {}),
      cumulativeNetIncome: { m: stream.cumulativeNetIncome.m, e: stream.cumulativeNetIncome.e },
    })),
    totalRevenue: { m: state.totalRevenue.m, e: state.totalRevenue.e },
    ...(state.totalOperatingRevenue !== undefined
      ? { totalOperatingRevenue: { m: state.totalOperatingRevenue.m, e: state.totalOperatingRevenue.e } }
      : {}),
    ...(state.totalNonOperatingRevenue !== undefined
      ? { totalNonOperatingRevenue: { m: state.totalNonOperatingRevenue.m, e: state.totalNonOperatingRevenue.e } }
      : {}),
    totalOperatingCost: { m: state.totalOperatingCost.m, e: state.totalOperatingCost.e },
    ...(state.totalFinancialCost !== undefined
      ? { totalFinancialCost: { m: state.totalFinancialCost.m, e: state.totalFinancialCost.e } }
      : {}),
    totalLaunchCost: { m: state.totalLaunchCost.m, e: state.totalLaunchCost.e },
    totalNetIncome: { m: state.totalNetIncome.m, e: state.totalNetIncome.e },
  };
}

export function deserializeParallelOperationsState(raw: unknown): ParallelOperationsState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== PARALLEL_OPERATIONS_VERSION ||
      !Number.isSafeInteger(value.nextStreamSequence) || Number(value.nextStreamSequence) < 1 ||
      !Array.isArray(value.streams) || value.streams.length > PARALLEL_OPERATIONS_MAX_STREAMS) return null;

  const totals = {
    totalRevenue: value.totalRevenue,
    totalOperatingCost: value.totalOperatingCost,
    totalLaunchCost: value.totalLaunchCost,
    totalNetIncome: value.totalNetIncome,
  };
  const parsedTotals = {} as Record<keyof typeof totals, ReturnType<typeof fromNumber>>;
  for (const [key, rawAmount] of Object.entries(totals) as Array<[keyof typeof totals, unknown]>) {
    if (!isValidBN(rawAmount)) return null;
    parsedTotals[key] = deserializeBN(rawAmount);
  }
  if (parsedTotals.totalRevenue.m < 0 || parsedTotals.totalOperatingCost.m < 0 ||
      parsedTotals.totalLaunchCost.m < 0) return null;

  const parseOptionalBN = (rawAmount: unknown): BigNum | undefined | null => {
    if (rawAmount === undefined) return undefined;
    if (!isValidBN(rawAmount)) return null;
    const bn = deserializeBN(rawAmount);
    return bn.m < 0 ? null : bn;
  };

  const totalOperatingRevenue = parseOptionalBN(value.totalOperatingRevenue);
  const totalNonOperatingRevenue = parseOptionalBN(value.totalNonOperatingRevenue);
  const totalFinancialCost = parseOptionalBN(value.totalFinancialCost);
  if (totalOperatingRevenue === null || totalNonOperatingRevenue === null || totalFinancialCost === null) {
    return null;
  }

  const streams: ParallelRevenueStream[] = [];
  const ids = new Set<string>();
  for (const rawStream of value.streams) {
    if (!rawStream || typeof rawStream !== 'object') return null;
    const item = rawStream as Record<string, unknown>;
    if (typeof item.id !== 'string' || !/^parallel-stream-[1-9][0-9]*$/.test(item.id) ||
        ids.has(item.id) || typeof item.model !== 'string' || !ALLOWED_MODELS.has(item.model as ParallelRevenueModel) ||
        typeof item.businessId !== 'string' || !item.businessId || item.businessId.length > 120 ||
        typeof item.status !== 'string' || !ALLOWED_STATUSES.has(item.status as ParallelRevenueStreamStatus) ||
        !Number.isFinite(Number(item.createdAtWorldSeconds)) || Number(item.createdAtWorldSeconds) < 0 ||
        !Number.isFinite(Number(item.expiresAtWorldSeconds)) ||
        Number(item.expiresAtWorldSeconds) <= Number(item.createdAtWorldSeconds)) return null;

    if (item.accountingBucket !== undefined &&
        (typeof item.accountingBucket !== 'string' || !ALLOWED_BUCKETS.has(item.accountingBucket as ParallelRevenueAccountingBucket))) {
      return null;
    }

    const amountFields = ['launchCost', 'cumulativeRevenue', 'cumulativeOperatingCost', 'cumulativeNetIncome'] as const;
    const amounts = {} as Record<(typeof amountFields)[number], ReturnType<typeof fromNumber>>;
    for (const key of amountFields) {
      const rawAmount = item[key];
      if (!rawAmount || typeof rawAmount !== 'object') return null;
      if (!isValidBN(rawAmount)) return null;
      amounts[key] = deserializeBN(rawAmount);
    }
    const cumulativeFinancialCost = parseOptionalBN(item.cumulativeFinancialCost);
    if (cumulativeFinancialCost === null) return null;

    const isHoldingTarget = isHoldingFoundationTarget(item.businessId);
    if ((isHoldingTarget ? amounts.launchCost.m < 0 : amounts.launchCost.m <= 0) ||
        amounts.cumulativeRevenue.m < 0 ||
        amounts.cumulativeOperatingCost.m < 0) return null;
    ids.add(item.id);
    streams.push({
      id: item.id,
      model: item.model as ParallelRevenueModel,
      businessId: item.businessId,
      status: item.status as ParallelRevenueStreamStatus,
      ...(typeof item.groupId === 'string' && item.groupId.length <= 80 ? { groupId: item.groupId } : {}),
      ...(item.accountingBucket !== undefined ? { accountingBucket: item.accountingBucket as ParallelRevenueAccountingBucket } : {}),
      ...(typeof item.autonomous === 'boolean' ? { autonomous: item.autonomous } : {}),
      createdAtWorldSeconds: Math.max(0, Number(item.createdAtWorldSeconds)),
      expiresAtWorldSeconds: Number(item.expiresAtWorldSeconds),
      launchCost: amounts.launchCost,
      cumulativeRevenue: amounts.cumulativeRevenue,
      cumulativeOperatingCost: amounts.cumulativeOperatingCost,
      ...(cumulativeFinancialCost !== undefined ? { cumulativeFinancialCost } : {}),
      cumulativeNetIncome: amounts.cumulativeNetIncome,
    });
  }

  return {
    version: PARALLEL_OPERATIONS_VERSION,
    nextStreamSequence: Number(value.nextStreamSequence),
    ...(typeof value.autonomousEnabled === 'boolean' ? { autonomousEnabled: value.autonomousEnabled } : {}),
    ...(typeof value.lastScanWorldSeconds === 'number' && Number.isFinite(value.lastScanWorldSeconds)
      ? { lastScanWorldSeconds: Math.max(0, value.lastScanWorldSeconds) }
      : {}),
    streams,
    totalRevenue: parsedTotals.totalRevenue,
    ...(totalOperatingRevenue !== undefined ? { totalOperatingRevenue } : {}),
    ...(totalNonOperatingRevenue !== undefined ? { totalNonOperatingRevenue } : {}),
    totalOperatingCost: parsedTotals.totalOperatingCost,
    ...(totalFinancialCost !== undefined ? { totalFinancialCost } : {}),
    totalLaunchCost: parsedTotals.totalLaunchCost,
    totalNetIncome: parsedTotals.totalNetIncome,
  };
}
