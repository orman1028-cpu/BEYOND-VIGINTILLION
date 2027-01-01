/**
 * BEYOND VIGINTILLION — UNIFIED ONLINE FAIL-SAFE & CIRCUIT BREAKER
 *
 * Guarantees that every optional online capability (Gemini AI reasoning,
 * Supabase sync, cloud auth, remote assets) fails closed into deterministic
 * offline-first operation on offline status, timeouts, 429/quota exhaustion,
 * or transient server errors without ever blocking gameplay or mutating balances.
 */

export type OnlineServiceId = 'gemini_ai' | 'supabase_sync' | 'cloud_auth' | 'remote_assets' | (string & {});

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export type OnlineServiceStatus = 'ONLINE' | 'OFFLINE' | 'DEGRADED' | 'QUOTA_EXHAUSTED';

export interface OnlineServicePolicy {
  failureThreshold: number;
  baseCooldownMs: number;
  maxCooldownMs: number;
  timeoutMs: number;
}

export interface OnlineServiceHealth {
  serviceId: OnlineServiceId;
  status: OnlineServiceStatus;
  circuit: CircuitState;
  consecutiveFailures: number;
  totalFailures: number;
  totalFallbacks: number;
  lastError: string | null;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  cooldownUntil: number;
}

export interface OnlineFailSafeRegistryState {
  services: Record<string, OnlineServiceHealth>;
}

export const DEFAULT_ONLINE_SERVICE_POLICIES: Record<string, OnlineServicePolicy> = {
  gemini_ai: {
    failureThreshold: 2,
    baseCooldownMs: 60_000,
    maxCooldownMs: 30 * 60_000,
    timeoutMs: 8_000,
  },
  supabase_sync: {
    failureThreshold: 3,
    baseCooldownMs: 15_000,
    maxCooldownMs: 5 * 60_000,
    timeoutMs: 8_000,
  },
  cloud_auth: {
    failureThreshold: 2,
    baseCooldownMs: 30_000,
    maxCooldownMs: 5 * 60_000,
    timeoutMs: 10_000,
  },
  remote_assets: {
    failureThreshold: 3,
    baseCooldownMs: 20_000,
    maxCooldownMs: 2 * 60_000,
    timeoutMs: 6_000,
  },
};

const FALLBACK_POLICY: OnlineServicePolicy = {
  failureThreshold: 3,
  baseCooldownMs: 30_000,
  maxCooldownMs: 10 * 60_000,
  timeoutMs: 8_000,
};

export function createInitialOnlineServiceHealth(serviceId: OnlineServiceId): OnlineServiceHealth {
  return {
    serviceId,
    status: 'ONLINE',
    circuit: 'CLOSED',
    consecutiveFailures: 0,
    totalFailures: 0,
    totalFallbacks: 0,
    lastError: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    cooldownUntil: 0,
  };
}

export function createInitialOnlineFailSafeState(): OnlineFailSafeRegistryState {
  return {
    services: {
      gemini_ai: createInitialOnlineServiceHealth('gemini_ai'),
      supabase_sync: createInitialOnlineServiceHealth('supabase_sync'),
      cloud_auth: createInitialOnlineServiceHealth('cloud_auth'),
      remote_assets: createInitialOnlineServiceHealth('remote_assets'),
    },
  };
}

export function isBrowserOffline(): boolean {
  try {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  } catch {
    return false;
  }
}

export function isQuotaOrRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /\b(429|RESOURCE_EXHAUSTED|quota|rate[\s_-]*limit|too many requests)\b/i.test(msg);
}

function getPolicy(serviceId: OnlineServiceId): OnlineServicePolicy {
  return DEFAULT_ONLINE_SERVICE_POLICIES[serviceId] ?? FALLBACK_POLICY;
}

export function canAttemptOnlineCall(
  registry: OnlineFailSafeRegistryState,
  serviceId: OnlineServiceId,
  nowMs = Date.now(),
  offlineOverride?: boolean
): { allowed: boolean; reason?: OnlineServiceStatus; nextRegistry: OnlineFailSafeRegistryState } {
  const prev = registry.services[serviceId] ?? createInitialOnlineServiceHealth(serviceId);
  const offline = offlineOverride ?? isBrowserOffline();
  if (offline) {
    return {
      allowed: false,
      reason: 'OFFLINE',
      nextRegistry: {
        services: {
          ...registry.services,
          [serviceId]: { ...prev, status: 'OFFLINE' },
        },
      },
    };
  }

  if (prev.circuit === 'OPEN') {
    if (nowMs >= prev.cooldownUntil) {
      return {
        allowed: true,
        nextRegistry: {
          services: {
            ...registry.services,
            [serviceId]: { ...prev, circuit: 'HALF_OPEN', status: 'DEGRADED' },
          },
        },
      };
    }
    return {
      allowed: false,
      reason: prev.status === 'QUOTA_EXHAUSTED' ? 'QUOTA_EXHAUSTED' : 'DEGRADED',
      nextRegistry: registry,
    };
  }

  return { allowed: true, nextRegistry: registry };
}

export function recordOnlineSuccess(
  registry: OnlineFailSafeRegistryState,
  serviceId: OnlineServiceId,
  nowMs = Date.now()
): OnlineFailSafeRegistryState {
  const prev = registry.services[serviceId] ?? createInitialOnlineServiceHealth(serviceId);
  return {
    services: {
      ...registry.services,
      [serviceId]: {
        ...prev,
        status: 'ONLINE',
        circuit: 'CLOSED',
        consecutiveFailures: 0,
        lastError: null,
        lastSuccessAt: nowMs,
        cooldownUntil: 0,
      },
    },
  };
}

export function recordOnlineFailure(
  registry: OnlineFailSafeRegistryState,
  serviceId: OnlineServiceId,
  err: unknown,
  nowMs = Date.now()
): OnlineFailSafeRegistryState {
  const prev = registry.services[serviceId] ?? createInitialOnlineServiceHealth(serviceId);
  const policy = getPolicy(serviceId);
  const quotaHit = isQuotaOrRateLimitError(err);
  const consecutiveFailures = prev.consecutiveFailures + 1;
  const shouldOpen = quotaHit || consecutiveFailures >= policy.failureThreshold || prev.circuit === 'HALF_OPEN';

  const backoffExp = Math.max(0, consecutiveFailures - policy.failureThreshold);
  const cooldownMs = quotaHit
    ? policy.maxCooldownMs
    : Math.min(policy.maxCooldownMs, policy.baseCooldownMs * Math.pow(2, backoffExp));

  const message = err instanceof Error ? err.message : String(err ?? 'Unknown online error');
  return {
    services: {
      ...registry.services,
      [serviceId]: {
        ...prev,
        status: quotaHit ? 'QUOTA_EXHAUSTED' : shouldOpen ? 'DEGRADED' : prev.status,
        circuit: shouldOpen ? 'OPEN' : prev.circuit,
        consecutiveFailures,
        totalFailures: prev.totalFailures + 1,
        lastError: message.slice(0, 180),
        lastFailureAt: nowMs,
        cooldownUntil: shouldOpen ? nowMs + cooldownMs : prev.cooldownUntil,
      },
    },
  };
}

export function recordFallbackUsed(
  registry: OnlineFailSafeRegistryState,
  serviceId: OnlineServiceId
): OnlineFailSafeRegistryState {
  const prev = registry.services[serviceId] ?? createInitialOnlineServiceHealth(serviceId);
  return {
    services: {
      ...registry.services,
      [serviceId]: {
        ...prev,
        totalFallbacks: prev.totalFallbacks + 1,
      },
    },
  };
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Online call timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export interface OnlineFailSafeResult<T> {
  ok: true;
  source: 'remote' | 'fallback';
  value: T;
  registry: OnlineFailSafeRegistryState;
  fallbackReason?: string;
}

/**
 * Runs an optional online operation with offline check, circuit breaker,
 * timeout, quota/429 detection, and guaranteed deterministic local fallback.
 * Never throws unhandled rejections.
 */
export async function runWithOnlineFailSafe<T>(params: {
  registry: OnlineFailSafeRegistryState;
  serviceId: OnlineServiceId;
  remoteCall: () => Promise<T>;
  localFallback: (reason: string) => T;
  nowMs?: number;
  offlineOverride?: boolean;
  timeoutMs?: number;
}): Promise<OnlineFailSafeResult<T>> {
  const nowMs = params.nowMs ?? Date.now();
  const gate = canAttemptOnlineCall(params.registry, params.serviceId, nowMs, params.offlineOverride);
  if (!gate.allowed) {
    const reason = gate.reason ?? 'OFFLINE';
    return {
      ok: true,
      source: 'fallback',
      value: params.localFallback(reason),
      registry: recordFallbackUsed(gate.nextRegistry, params.serviceId),
      fallbackReason: reason,
    };
  }

  const timeoutMs = params.timeoutMs ?? getPolicy(params.serviceId).timeoutMs;
  try {
    const value = await withTimeout(params.remoteCall(), timeoutMs);
    return {
      ok: true,
      source: 'remote',
      value,
      registry: recordOnlineSuccess(gate.nextRegistry, params.serviceId, nowMs),
    };
  } catch (err) {
    const failedRegistry = recordOnlineFailure(gate.nextRegistry, params.serviceId, err, nowMs);
    const reason = isQuotaOrRateLimitError(err) ? 'QUOTA_EXHAUSTED' : err instanceof Error ? err.message : 'REMOTE_ERROR';
    return {
      ok: true,
      source: 'fallback',
      value: params.localFallback(reason),
      registry: recordFallbackUsed(failedRegistry, params.serviceId),
      fallbackReason: reason,
    };
  }
}
