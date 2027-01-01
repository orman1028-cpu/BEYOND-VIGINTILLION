/**
 * BEYOND VIGINTILLION — OFFLINE-FIRST AI REASONING LAYER & GEMINI FREE-TIER FAIL-SAFE (Phase 6)
 *
 * Strictly separates optional probabilistic AI reasoning from deterministic
 * economic execution:
 *   1. Every AI response is explicitly `authoritative: false` and `canMutateBalances: false`.
 *   2. Enforces conservative Gemini Free Tier RPM & RPD caps persisted locally
 *      so page reloads never accidentally exhaust daily API quota.
 *   3. Caches responses by world `contextHash` to avoid duplicate API requests.
 *   4. Automatically falls back to deterministic local civilization reasoning
 *      when offline, rate-limited (429 / RESOURCE_EXHAUSTED), out of daily quota,
 *      timed out, or when no remote AI adapter is configured.
 */

import type { GameState } from '../types';
import { evaluateReplenishmentTriggers } from '../inventory';
import { synthesizeEmergentWorldEvents } from './civilizationBridge';
import type { CausalStorageLike } from './offlineCausalStore';
import {
  createInitialOnlineFailSafeState,
  runWithOnlineFailSafe,
  type OnlineFailSafeRegistryState,
} from './onlineFailSafe';
import { extractWorldInfrastructureContext } from './worldContext';

export const AI_QUOTA_STORAGE_KEY = 'bv_ai_quota_v1';

export interface GeminiQuotaConfig {
  maxRequestsPerMinute: number;
  maxRequestsPerDay: number;
  cacheTtlMs: number;
  maxCacheEntries: number;
}

export const DEFAULT_GEMINI_FREE_TIER_QUOTA: GeminiQuotaConfig = {
  maxRequestsPerMinute: 5,
  maxRequestsPerDay: 20,
  cacheTtlMs: 10 * 60_000,
  maxCacheEntries: 25,
};

export interface AiReasoningBrief {
  source: 'local_deterministic' | 'cache' | 'remote_gemini';
  authoritative: false;
  canMutateBalances: false;
  canMutateInventory: false;
  headline: string;
  summary: string;
  recommendations: string[];
  contextHash: string;
  generatedAt: number;
  fallbackReason?: string;
}

interface CachedBriefEntry {
  contextHash: string;
  expiresAt: number;
  brief: AiReasoningBrief;
}

export interface AiQuotaState {
  version: 1;
  dayKey: string;
  dailyCount: number;
  minuteTimestamps: number[];
  exhaustedUntil: number;
  cache: CachedBriefEntry[];
}

function getUtcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function resolveDefaultStorage(): CausalStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function createInitialAiQuotaState(nowMs = Date.now()): AiQuotaState {
  return {
    version: 1,
    dayKey: getUtcDayKey(nowMs),
    dailyCount: 0,
    minuteTimestamps: [],
    exhaustedUntil: 0,
    cache: [],
  };
}

export function loadAiQuotaState(
  storage: CausalStorageLike | null = resolveDefaultStorage(),
  nowMs = Date.now()
): AiQuotaState {
  if (!storage) return createInitialAiQuotaState(nowMs);
  try {
    const raw = storage.getItem(AI_QUOTA_STORAGE_KEY);
    if (!raw) return createInitialAiQuotaState(nowMs);
    const parsed = JSON.parse(raw) as Partial<AiQuotaState>;
    if (!parsed || parsed.version !== 1) return createInitialAiQuotaState(nowMs);
    const today = getUtcDayKey(nowMs);
    const sameDay = parsed.dayKey === today;
    return {
      version: 1,
      dayKey: today,
      dailyCount: sameDay && typeof parsed.dailyCount === 'number' && Number.isFinite(parsed.dailyCount)
        ? Math.max(0, Math.floor(parsed.dailyCount))
        : 0,
      minuteTimestamps: Array.isArray(parsed.minuteTimestamps)
        ? parsed.minuteTimestamps.filter((t) => typeof t === 'number' && nowMs - t < 60_000)
        : [],
      exhaustedUntil:
        typeof parsed.exhaustedUntil === 'number' && Number.isFinite(parsed.exhaustedUntil)
          ? parsed.exhaustedUntil
          : 0,
      cache: Array.isArray(parsed.cache)
        ? parsed.cache.filter((c) => c && typeof c.contextHash === 'string' && typeof c.expiresAt === 'number' && c.expiresAt > nowMs)
        : [],
    };
  } catch {
    return createInitialAiQuotaState(nowMs);
  }
}

export function saveAiQuotaState(
  quota: AiQuotaState,
  storage: CausalStorageLike | null = resolveDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(AI_QUOTA_STORAGE_KEY, JSON.stringify(quota));
    return true;
  } catch {
    return false;
  }
}

export function evaluateGeminiQuota(
  quota: AiQuotaState,
  nowMs = Date.now(),
  config: GeminiQuotaConfig = DEFAULT_GEMINI_FREE_TIER_QUOTA
): {
  allowed: boolean;
  reason?: 'DAILY_QUOTA_EXHAUSTED' | 'MINUTE_RATE_LIMITED' | 'QUOTA_COOLDOWN';
  remainingToday: number;
  remainingThisMinute: number;
  normalizedQuota: AiQuotaState;
} {
  const today = getUtcDayKey(nowMs);
  const dailyCount = quota.dayKey === today ? quota.dailyCount : 0;
  const minuteTimestamps = quota.minuteTimestamps.filter((t) => nowMs - t < 60_000);
  const normalizedQuota: AiQuotaState = {
    ...quota,
    dayKey: today,
    dailyCount,
    minuteTimestamps,
    cache: quota.cache.filter((c) => c.expiresAt > nowMs).slice(-config.maxCacheEntries),
  };

  const remainingToday = Math.max(0, config.maxRequestsPerDay - dailyCount);
  const remainingThisMinute = Math.max(0, config.maxRequestsPerMinute - minuteTimestamps.length);

  if (nowMs < normalizedQuota.exhaustedUntil) {
    return { allowed: false, reason: 'QUOTA_COOLDOWN', remainingToday, remainingThisMinute, normalizedQuota };
  }
  if (dailyCount >= config.maxRequestsPerDay) {
    return { allowed: false, reason: 'DAILY_QUOTA_EXHAUSTED', remainingToday: 0, remainingThisMinute, normalizedQuota };
  }
  if (minuteTimestamps.length >= config.maxRequestsPerMinute) {
    return { allowed: false, reason: 'MINUTE_RATE_LIMITED', remainingToday, remainingThisMinute: 0, normalizedQuota };
  }
  return { allowed: true, remainingToday, remainingThisMinute, normalizedQuota };
}

/**
 * Deterministic, zero-API, offline-first strategic civilization brief built
 * solely from verified world state telemetry.
 */
export function buildLocalCivilizationBrief(
  state: GameState,
  options: { nowMs?: number; fallbackReason?: string } = {}
): AiReasoningBrief {
  const ctx = extractWorldInfrastructureContext(state);
  const nowMs = options.nowMs ?? ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const { signals } = synthesizeEmergentWorldEvents(state);
  const autonomous = state.causalEngine?.autonomousWorld;
  const stressedAgents = autonomous
    ? autonomous.agents.filter((a) => a.posture === 'STRESSED' || a.posture === 'CONSERVE_LIQUIDITY').length
    : 0;

  const recommendations: string[] = [];
  if (ctx.essentialServicesEnabled) {
    if (!ctx.electricityAvailable) {
      recommendations.push('Restore Electricity first to unblock digital banking, logistics, and research labs.');
    }
    if (!ctx.communicationsAvailable) {
      recommendations.push('Restore Communications to resume interbank transfers and autonomous citizen settlements.');
    }
    if (!ctx.cleanWaterAvailable) {
      recommendations.push('Expand Clean Water capacity to stabilize household welfare and workforce availability.');
    }
  } else {
    recommendations.push('Build startup capital and activate Essential Infrastructure once cashflow supports utility upkeep.');
  }

  for (const sig of signals.slice(0, 2)) {
    recommendations.push(sig.recoveryCondition);
  }

  if (stressedAgents > 0) {
    recommendations.push(`${stressedAgents} local citizen/firm agent(s) are conserving liquidity; stabilize core utilities to restore growth.`);
  }
  if (state.universalInventory) {
    const replenishAlerts = evaluateReplenishmentTriggers(state.universalInventory);
    if (replenishAlerts.length > 0) {
      recommendations.push(
        `${replenishAlerts.length} storage location(s) fell below minimum stock threshold (top: ${replenishAlerts[0].itemId}).`
      );
    }
    const quarantined = Object.values(state.universalInventory.lots).filter((l) => l.quantity > 0 && l.quarantined).length;
    if (quarantined > 0) {
      recommendations.push(`${quarantined} expired or damaged lot(s) are quarantined and awaiting authorized disposal.`);
    }
  }
  if (recommendations.length === 0) {
    recommendations.push('All core causal dependencies are nominal; consider scaling productive units or R&D capacity.');
  }

  const headline =
    signals.length > 0
      ? `${signals[0].eventType.replace(/_/g, ' ')} Detected`
      : stressedAgents > 0
        ? 'Local Market Shifting Defensive'
        : 'Civilization Equilibrium Nominal';

  const summary =
    signals.length > 0
      ? signals[0].rationale
      : autonomous
        ? `${autonomous.agents.length} autonomous citizens & firms active (${autonomous.totalTransactions} settled local tx, zero-sum pool preserved).`
        : 'Local infrastructure and deterministic economic ledgers are operating within normal bounds.';

  return {
    source: 'local_deterministic',
    authoritative: false,
    canMutateBalances: false,
    canMutateInventory: false,
    headline,
    summary,
    recommendations: [...new Set(recommendations)].slice(0, 4),
    contextHash: ctx.contextHash ?? `local-${nowMs}`,
    generatedAt: nowMs,
    fallbackReason: options.fallbackReason,
  };
}

/**
 * Requests a non-authoritative civilization reasoning brief with full
 * Gemini Free Tier quota guard, contextHash caching, circuit breaker, and
 * guaranteed offline-first deterministic fallback.
 */
export async function requestCivilizationBriefWithFailSafe(params: {
  state: GameState;
  quota: AiQuotaState;
  failSafe?: OnlineFailSafeRegistryState;
  remoteReasoner?: (contextSummary: string) => Promise<{ headline: string; summary: string; recommendations: string[] }>;
  config?: GeminiQuotaConfig;
  nowMs?: number;
  offlineOverride?: boolean;
}): Promise<{
  brief: AiReasoningBrief;
  quota: AiQuotaState;
  failSafe: OnlineFailSafeRegistryState;
}> {
  const nowMs = params.nowMs ?? Date.now();
  const config = params.config ?? DEFAULT_GEMINI_FREE_TIER_QUOTA;
  const failSafe = params.failSafe ?? createInitialOnlineFailSafeState();
  const ctx = extractWorldInfrastructureContext(params.state);
  const contextHash = ctx.contextHash ?? `ctx-${nowMs}`;

  const quotaCheck = evaluateGeminiQuota(params.quota, nowMs, config);
  let nextQuota = quotaCheck.normalizedQuota;

  // 1. Check fresh contextHash cache before spending any API quota
  const cached = nextQuota.cache.find((c) => c.contextHash === contextHash && c.expiresAt > nowMs);
  if (cached) {
    return {
      brief: { ...cached.brief, source: 'cache' },
      quota: nextQuota,
      failSafe,
    };
  }

  // 2. If no remote adapter is configured, return local deterministic brief immediately
  if (!params.remoteReasoner) {
    return {
      brief: buildLocalCivilizationBrief(params.state, { nowMs, fallbackReason: 'OFFLINE_LOCAL_MODE' }),
      quota: nextQuota,
      failSafe,
    };
  }

  // 3. Enforce Free Tier RPM/RPD quota guard before hitting the network
  if (!quotaCheck.allowed) {
    return {
      brief: buildLocalCivilizationBrief(params.state, { nowMs, fallbackReason: quotaCheck.reason }),
      quota: nextQuota,
      failSafe,
    };
  }

  // 4. Consume one quota slot optimistically & invoke through global circuit breaker
  const reservedQuota: AiQuotaState = {
    ...nextQuota,
    dailyCount: nextQuota.dailyCount + 1,
    minuteTimestamps: [...nextQuota.minuteTimestamps, nowMs],
  };

  const contextSummary = JSON.stringify({
    worldDay: ctx.worldDay,
    elec: ctx.electricityAvailable,
    comms: ctx.communicationsAvailable,
    water: ctx.cleanWaterAvailable,
    logistics: ctx.logisticsAvailable,
    workforcePct: ctx.workforceAvailabilityPct,
  });

  const outcome = await runWithOnlineFailSafe({
    registry: failSafe,
    serviceId: 'gemini_ai',
    nowMs,
    offlineOverride: params.offlineOverride,
    remoteCall: () => params.remoteReasoner!(contextSummary),
    localFallback: (reason) => buildLocalCivilizationBrief(params.state, { nowMs, fallbackReason: reason }),
  });

  if (outcome.source === 'remote') {
    const remoteBrief: AiReasoningBrief = {
      source: 'remote_gemini',
      authoritative: false,
      canMutateBalances: false,
      canMutateInventory: false,
      headline: outcome.value.headline,
      summary: outcome.value.summary,
      recommendations: outcome.value.recommendations.slice(0, 4),
      contextHash,
      generatedAt: nowMs,
    };
    nextQuota = {
      ...reservedQuota,
      cache: [
        ...reservedQuota.cache,
        { contextHash, expiresAt: nowMs + config.cacheTtlMs, brief: remoteBrief },
      ].slice(-config.maxCacheEntries),
    };
    return { brief: remoteBrief, quota: nextQuota, failSafe: outcome.registry };
  }

  // On 429/quota hit, put Gemini into a safe 30-min cooldown locally
  const cooldownMs = outcome.fallbackReason === 'QUOTA_EXHAUSTED' ? 30 * 60_000 : 0;
  nextQuota = {
    ...reservedQuota,
    exhaustedUntil: cooldownMs > 0 ? Math.max(reservedQuota.exhaustedUntil, nowMs + cooldownMs) : reservedQuota.exhaustedUntil,
  };
  return {
    brief: outcome.value as AiReasoningBrief,
    quota: nextQuota,
    failSafe: outcome.registry,
  };
}
