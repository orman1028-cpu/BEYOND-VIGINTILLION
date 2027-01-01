import {
  createInitialOnlineFailSafeState,
  createInitialOnlineServiceHealth,
  runWithOnlineFailSafe,
  type OnlineFailSafeRegistryState,
  type OnlineFailSafeResult,
  type OnlineServiceHealth,
  type OnlineServiceId,
} from '../engine/causal/onlineFailSafe';

export const CORE_RUNTIME_SERVICE_IDS: readonly OnlineServiceId[] = [
  'gemini_ai',
  'supabase_sync',
  'supabase_status',
  'cloud_auth',
  'remote_assets',
];

type Listener = (snapshot: OnlineFailSafeRegistryState) => void;

function createDefaultRuntimeState(): OnlineFailSafeRegistryState {
  const base = createInitialOnlineFailSafeState();
  return {
    services: {
      ...base.services,
      supabase_status: createInitialOnlineServiceHealth('supabase_status'),
    },
  };
}

let runtimeRegistry: OnlineFailSafeRegistryState = createDefaultRuntimeState();
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) {
    try {
      listener(runtimeRegistry);
    } catch {
      // Never allow UI listeners to disrupt runtime service execution.
    }
  }
}

export function getOnlineFailSafeSnapshot(): OnlineFailSafeRegistryState {
  return runtimeRegistry;
}

export function getOnlineServiceHealth(serviceId: OnlineServiceId): OnlineServiceHealth {
  return runtimeRegistry.services[serviceId] ?? createInitialOnlineServiceHealth(serviceId);
}

export function subscribeOnlineFailSafe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetOnlineFailSafeState(): void {
  runtimeRegistry = createDefaultRuntimeState();
  emit();
}

export function isCircuitOpenError(err: unknown): err is OnlineCircuitError {
  return err instanceof OnlineCircuitError;
}

export class OnlineCircuitError extends Error {
  readonly serviceId: OnlineServiceId;
  readonly reason: string;

  constructor(serviceId: OnlineServiceId, reason: string) {
    super(`Service "${serviceId}" temporarily unavailable (${reason}).`);
    this.name = 'OnlineCircuitError';
    this.serviceId = serviceId;
    this.reason = reason;
  }
}

/**
 * Executes an optional online operation against the shared runtime circuit breaker
 * and returns a non-throwing result with guaranteed fallback handling.
 */
export async function runWithRuntimeFailSafe<T>(params: {
  serviceId: OnlineServiceId;
  remoteCall: () => Promise<T>;
  localFallback: (reason: string) => T;
  nowMs?: number;
  offlineOverride?: boolean;
  timeoutMs?: number;
}): Promise<OnlineFailSafeResult<T>> {
  const result = await runWithOnlineFailSafe({
    registry: runtimeRegistry,
    serviceId: params.serviceId,
    remoteCall: params.remoteCall,
    localFallback: params.localFallback,
    nowMs: params.nowMs,
    offlineOverride: params.offlineOverride,
    timeoutMs: params.timeoutMs,
  });
  runtimeRegistry = result.registry;
  emit();
  return result;
}

/**
 * Executes an online RPC/auth operation through the shared runtime circuit breaker
 * while preserving strict throw semantics for callers that must NEVER treat a
 * fallback as a committed remote mutation (e.g. outbox sync, sign-out).
 */
export async function runStrictRuntimeOnlineCall<T>(params: {
  serviceId: OnlineServiceId;
  remoteCall: () => Promise<T>;
  onRemoteError?: (err: unknown) => void;
  nowMs?: number;
  offlineOverride?: boolean;
  timeoutMs?: number;
}): Promise<T> {
  let capturedError: unknown = undefined;
  let hadRemoteError = false;

  const outcome = await runWithRuntimeFailSafe<T | null>({
    serviceId: params.serviceId,
    nowMs: params.nowMs,
    offlineOverride: params.offlineOverride,
    timeoutMs: params.timeoutMs,
    remoteCall: async () => {
      try {
        return await params.remoteCall();
      } catch (err) {
        hadRemoteError = true;
        capturedError = err;
        params.onRemoteError?.(err);
        throw err;
      }
    },
    localFallback: () => null,
  });

  if (outcome.source === 'remote') {
    return outcome.value as T;
  }

  if (hadRemoteError) {
    throw capturedError;
  }

  throw new OnlineCircuitError(params.serviceId, outcome.fallbackReason ?? 'OFFLINE');
}
