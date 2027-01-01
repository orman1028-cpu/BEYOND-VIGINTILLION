import { isSupabaseConfigured, getSupabaseClient } from './supabaseClient';
import { runWithRuntimeFailSafe } from './onlineRuntime';
import {
  createDefaultTelemetrySnapshot,
  getCachedServerTelemetrySnapshot,
  parseSupabaseStatusRpcPayload,
  reportSupabaseBackendError,
  setCachedServerTelemetrySnapshot,
  type ServerStatusConfig,
  type ServerTelemetrySnapshot,
} from './serverStatus';

let inFlightRequest: Promise<ServerTelemetrySnapshot> | null = null;

/**
 * Fetches aggregate, non-PII Supabase backend status metrics (user count & egress)
 * only when the optional status RPC is enabled (`VITE_SUPABASE_STATUS_RPC_ENABLED=true`).
 *
 * Results are cached in memory for 5 minutes, deduplicated in-flight, and protected by
 * an isolated runtime circuit breaker (`supabase_status`) so telemetry failures never
 * block gameplay or trip `supabase_sync`.
 */
export async function fetchSupabaseServerStatus(
  config: ServerStatusConfig
): Promise<ServerTelemetrySnapshot> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return createDefaultTelemetrySnapshot('offline');
  }

  const cached = getCachedServerTelemetrySnapshot();
  if (cached) {
    return cached;
  }

  if (!isSupabaseConfigured()) {
    const fallback = createDefaultTelemetrySnapshot(
      'config-default',
      'Local mode active.'
    );
    setCachedServerTelemetrySnapshot(fallback);
    return fallback;
  }

  if (!config.statusRpcEnabled) {
    const fallback = createDefaultTelemetrySnapshot(
      'config-default',
      'Early access edition.'
    );
    setCachedServerTelemetrySnapshot(fallback);
    return fallback;
  }

  if (inFlightRequest) {
    return inFlightRequest;
  }

  inFlightRequest = (async (): Promise<ServerTelemetrySnapshot> => {
    let lastErrorSnapshot: ServerTelemetrySnapshot | null = null;

    try {
      const outcome = await runWithRuntimeFailSafe<ServerTelemetrySnapshot>({
        serviceId: 'supabase_status',
        remoteCall: async () => {
          const client = getSupabaseClient();
          // Call the configured aggregate RPC dynamically so the client bundle compiles
          // cleanly before the optional Supabase function is added to database.types.ts.
          const rpcCaller = client.rpc.bind(client) as unknown as (
            fn: string
          ) => PromiseLike<{ data: unknown; error: unknown }>;
          const { data, error } = await rpcCaller(config.statusRpcName);

          if (error) {
            const signal = reportSupabaseBackendError(error);
            const errorSnapshot = createDefaultTelemetrySnapshot(
              signal ? 'supabase-error' : 'config-default',
              signal
                ? signal.message
                : 'Unable to read Supabase status telemetry. Using default development status.'
            );
            if (signal) {
              errorSnapshot.serverFullFlag = signal.type === 'server_full';
              errorSnapshot.egressFullFlag = signal.type === 'egress_full';
              errorSnapshot.lastCheckedAt = signal.timestamp;
            }
            lastErrorSnapshot = errorSnapshot;
            throw error;
          }

          const parsed = parseSupabaseStatusRpcPayload(data);
          return (
            parsed ??
            createDefaultTelemetrySnapshot(
              'config-default',
              'Unexpected Supabase telemetry format. Using default development status.'
            )
          );
        },
        localFallback: (reason) => {
          if (lastErrorSnapshot) {
            return lastErrorSnapshot;
          }
          if (reason === 'OFFLINE') {
            return createDefaultTelemetrySnapshot('offline');
          }
          return createDefaultTelemetrySnapshot(
            'config-default',
            'Unable to reach Supabase telemetry right now. Development status remains displayed.'
          );
        },
      });

      const resolved = outcome.value;
      setCachedServerTelemetrySnapshot(resolved);
      return resolved;
    } catch (error) {
      const signal = reportSupabaseBackendError(error);
      const fallback = createDefaultTelemetrySnapshot(
        signal ? 'supabase-error' : 'config-default',
        signal
          ? signal.message
          : 'Unable to reach Supabase telemetry right now. Development status remains displayed.'
      );
      if (signal) {
        fallback.serverFullFlag = signal.type === 'server_full';
        fallback.egressFullFlag = signal.type === 'egress_full';
        fallback.lastCheckedAt = signal.timestamp;
      }
      setCachedServerTelemetrySnapshot(fallback);
      return fallback;
    } finally {
      inFlightRequest = null;
    }
  })();

  return inFlightRequest;
}
