export type ServerStatusLabelId =
  | 'experimental_build'
  | 'server_full'
  | 'egress_full';

export type ServerBuildStage = 'experimental' | 'production';

export type ServerStatusSource =
  | 'supabase-rpc'
  | 'supabase-error'
  | 'config-default'
  | 'offline';

export interface ServerStatusConfig {
  /** Development stage before transitioning to production at userThreshold. */
  buildStage: ServerBuildStage;
  /** User threshold where Experimental Build automatically gives way to Server Full. */
  userLimit: number;
  /** Monthly egress quota in bytes (default: 5 GiB on Supabase Free plan). */
  egressLimitBytes: number;
  /** Ratio (0..1) of egress usage at which Egress Full activates (default: 0.95). */
  egressFullRatio: number;
  /** Whether optional backend telemetry RPC polling is enabled. */
  statusRpcEnabled: boolean;
  /** Optional Supabase RPC name exposing aggregate non-PII server health counters. */
  statusRpcName: string;
}

export interface ServerTelemetrySnapshot {
  /** Active/registered user count reported by Supabase backend, or null if not yet wired. */
  activeUsers: number | null;
  /** Effective user capacity limit reported by backend (optional override). */
  userLimit: number | null;
  /** Monthly egress bytes consumed reported by backend, or null if unavailable. */
  egressBytesUsed: number | null;
  /** Monthly egress quota bytes reported by backend (optional override). */
  egressLimitBytes: number | null;
  /** Explicit backend capacity flag from RPC or real-time error detection. */
  serverFullFlag: boolean;
  /** Explicit backend egress-exhausted flag from RPC or real-time error detection. */
  egressFullFlag: boolean;
  /** Optional backend-declared build stage override. */
  buildStageOverride: ServerBuildStage | null;
  /** True once backend confirms total milestone users reached >= 50,000. */
  milestoneReached: boolean;
  /** Where this status snapshot originated. */
  source: ServerStatusSource;
  /** Epoch milliseconds when telemetry was last evaluated. */
  lastCheckedAt: number | null;
  /** Honest, concise user-facing message explaining the current source/condition. */
  detailMessage: string;
}

export interface ServerStatusLabelDescriptor {
  id: ServerStatusLabelId;
  text: string;
  shortText: string;
  tone: 'gold' | 'critical' | 'warning';
  ariaDescription: string;
  reason: string;
}

export interface EvaluatedServerStatus {
  labels: ServerStatusLabelDescriptor[];
  activeUsers: number | null;
  userLimit: number;
  egressBytesUsed: number | null;
  egressLimitBytes: number;
  egressUsageRatio: number | null;
  isExperimentalBuild: boolean;
  isServerFull: boolean;
  isEgressFull: boolean;
  source: ServerStatusSource;
  lastCheckedAt: number | null;
  detailMessage: string;
}

export interface SupabaseBackendSignal {
  type: 'server_full' | 'egress_full' | 'healthy';
  message: string;
  timestamp: number;
}

export const SERVER_FULL_USER_THRESHOLD = 50_000;
export const DEFAULT_EGRESS_LIMIT_BYTES = 5 * 1024 * 1024 * 1024; // 5 GiB (Supabase Free tier)
export const DEFAULT_EGRESS_FULL_RATIO = 0.95;
export const DEFAULT_STATUS_RPC_NAME = 'bv_get_server_status';
export const STATUS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes to protect Supabase egress quota

const EGRESS_ERROR_PATTERNS = [
  /\begress\b/i,
  /\bexceed_egress_quota\b/i,
  /\bbandwidth\b.*\b(limit|quota|exceed)/i,
  /\btransfer\b.*\b(limit|quota|exceed)/i,
  /\bquota exceeded\b/i,
  /\bpayment required\b/i,
  /\binsufficient storage\b/i,
];

const SERVER_FULL_ERROR_PATTERNS = [
  /\bserver[_\s-]?full\b/i,
  /\bmax[_\s-]?users?\b/i,
  /\buser[_\s-]?limit\b/i,
  /\bsignups?[_\s-]?(disabled|limit|full)\b/i,
  /\bcapacity\b.*\b(full|reached|exceed)/i,
  /\btoo many connections\b/i,
  /\bremaining connection slots are reserved\b/i,
  /\bmau\b.*\b(limit|exceed)/i,
];

function readEnvString(key: string): string {
  try {
    const viteEnv = (import.meta as { env?: Record<string, unknown> } | undefined)?.env;
    const raw = viteEnv?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

function parsePositiveInt(raw: string, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

export function readServerStatusConfig(): ServerStatusConfig {
  const stageRaw = readEnvString('VITE_APP_BUILD_STAGE').toLowerCase();
  const buildStage: ServerBuildStage =
    stageRaw === 'production' ? 'production' : 'experimental';

  const userLimit = parsePositiveInt(
    readEnvString('VITE_SERVER_USER_LIMIT'),
    SERVER_FULL_USER_THRESHOLD
  );

  const egressLimitBytes = parsePositiveInt(
    readEnvString('VITE_EGRESS_LIMIT_BYTES'),
    DEFAULT_EGRESS_LIMIT_BYTES
  );

  const rpcFlag = readEnvString('VITE_SUPABASE_STATUS_RPC_ENABLED').toLowerCase();
  const statusRpcEnabled = rpcFlag === 'true' || rpcFlag === '1';

  const statusRpcName =
    readEnvString('VITE_SUPABASE_STATUS_RPC_NAME') || DEFAULT_STATUS_RPC_NAME;

  return {
    buildStage,
    userLimit,
    egressLimitBytes,
    egressFullRatio: DEFAULT_EGRESS_FULL_RATIO,
    statusRpcEnabled,
    statusRpcName,
  };
}

export function createDefaultTelemetrySnapshot(
  source: ServerStatusSource = 'config-default',
  detailMessage?: string
): ServerTelemetrySnapshot {
  return {
    activeUsers: null,
    userLimit: null,
    egressBytesUsed: null,
    egressLimitBytes: null,
    serverFullFlag: false,
    egressFullFlag: false,
    buildStageOverride: null,
    milestoneReached: false,
    source,
    lastCheckedAt: null,
    detailMessage:
      detailMessage ??
      (source === 'offline'
        ? 'Playing offline. Your progress is saved on this device.'
        : 'Early access edition.'),
  };
}

function asFiniteNonNegative(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return null;
}

/**
 * Parses an optional Supabase status RPC JSON payload without trusting invalid fields.
 * Expected non-PII aggregate shape:
 * {
 *   active_users?: number,
 *   user_limit?: number,
 *   egress_bytes_used?: number,
 *   egress_limit_bytes?: number,
 *   server_full?: boolean,
 *   egress_full?: boolean,
 *   build_stage?: "experimental" | "production"
 * }
 */
export function parseSupabaseStatusRpcPayload(
  payload: unknown,
  now: number = Date.now()
): ServerTelemetrySnapshot | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const activeUsers =
    asFiniteNonNegative(record.active_users) ?? asFiniteNonNegative(record.activeUsers);
  const userLimit =
    asFiniteNonNegative(record.user_limit) ?? asFiniteNonNegative(record.userLimit);
  const egressBytesUsed =
    asFiniteNonNegative(record.egress_bytes_used) ??
    asFiniteNonNegative(record.egressBytesUsed);
  const egressLimitBytes =
    asFiniteNonNegative(record.egress_limit_bytes) ??
    asFiniteNonNegative(record.egressLimitBytes);

  const serverFullFlag =
    record.server_full === true || record.serverFull === true;
  const egressFullFlag =
    record.egress_full === true || record.egressFull === true;

  const rawStage = record.build_stage ?? record.buildStage;
  const buildStageOverride: ServerBuildStage | null =
    rawStage === 'production'
      ? 'production'
      : rawStage === 'experimental'
        ? 'experimental'
        : null;

  const milestoneReached =
    activeUsers !== null && activeUsers >= SERVER_FULL_USER_THRESHOLD;

  return {
    activeUsers,
    userLimit: userLimit && userLimit > 0 ? userLimit : null,
    egressBytesUsed,
    egressLimitBytes: egressLimitBytes && egressLimitBytes > 0 ? egressLimitBytes : null,
    serverFullFlag,
    egressFullFlag,
    buildStageOverride,
    milestoneReached,
    source: 'supabase-rpc',
    lastCheckedAt: now,
    detailMessage: 'Status synced from Supabase backend telemetry.',
  };
}

/**
 * Pure status resolver implementing Beyond Vigintillion's backend-driven corner labels:
 * - Experimental Build: active while in development and users < 50,000.
 *   Automatically turns OFF once user milestone 50,000 is reached or server is full.
 * - Server Full: active when activeUsers >= userLimit (default 50,000) or backend flags full.
 * - Egress Full: active when egressBytesUsed >= ratio * egressLimitBytes or backend flags full.
 */
export function evaluateServerStatus(
  snapshot: ServerTelemetrySnapshot,
  config: ServerStatusConfig
): EvaluatedServerStatus {
  const userLimit =
    snapshot.userLimit && snapshot.userLimit > 0
      ? snapshot.userLimit
      : config.userLimit;
  const egressLimitBytes =
    snapshot.egressLimitBytes && snapshot.egressLimitBytes > 0
      ? snapshot.egressLimitBytes
      : config.egressLimitBytes;

  const effectiveStage: ServerBuildStage =
    snapshot.buildStageOverride ?? config.buildStage;

  const reachedUserThreshold =
    snapshot.activeUsers !== null && snapshot.activeUsers >= userLimit;
  const isServerFull = snapshot.serverFullFlag || reachedUserThreshold;

  const egressUsageRatio =
    snapshot.egressBytesUsed !== null && egressLimitBytes > 0
      ? snapshot.egressBytesUsed / egressLimitBytes
      : null;
  const reachedEgressThreshold =
    egressUsageRatio !== null && egressUsageRatio >= config.egressFullRatio;
  const isEgressFull = snapshot.egressFullFlag || reachedEgressThreshold;

  // Automatically retire Experimental Build once milestone 50,000 users is reached,
  // or when the backend signals Server Full / production build stage.
  const milestonePassed =
    snapshot.milestoneReached ||
    (snapshot.activeUsers !== null &&
      snapshot.activeUsers >= SERVER_FULL_USER_THRESHOLD);
  const isExperimentalBuild =
    effectiveStage === 'experimental' && !milestonePassed && !isServerFull;

  const labels: ServerStatusLabelDescriptor[] = [];

  if (isServerFull) {
    const userReason =
      'Server capacity is currently full. Cloud access will resume once space opens up.';
    labels.push({
      id: 'server_full',
      text: 'Server Full',
      shortText: 'Server Full',
      tone: 'critical',
      ariaDescription: `Server Full: ${userReason}`,
      reason: userReason,
    });
  }

  if (isEgressFull) {
    const egressReason =
      'Cloud services are temporarily paused. Your progress remains safe on this device.';
    labels.push({
      id: 'egress_full',
      text: 'Egress Full',
      shortText: 'Egress Full',
      tone: 'warning',
      ariaDescription: `Egress Full: ${egressReason}`,
      reason: egressReason,
    });
  }

  if (isExperimentalBuild) {
    const devReason =
      'Early access edition. New features and refinements are actively rolling out.';
    labels.push({
      id: 'experimental_build',
      text: 'Experimental Build',
      shortText: 'Experimental',
      tone: 'gold',
      ariaDescription: `Experimental Build: ${devReason}`,
      reason: devReason,
    });
  }

  return {
    labels,
    activeUsers: snapshot.activeUsers,
    userLimit,
    egressBytesUsed: snapshot.egressBytesUsed,
    egressLimitBytes,
    egressUsageRatio,
    isExperimentalBuild,
    isServerFull,
    isEgressFull,
    source: snapshot.source,
    lastCheckedAt: snapshot.lastCheckedAt,
    detailMessage: snapshot.detailMessage,
  };
}

/**
 * Inspects a real Supabase error object (Auth, PostgREST, or RPC) and returns
 * a structured signal when the backend genuinely indicates egress or capacity limits.
 */
export function detectSupabaseErrorSignal(
  error: unknown,
  now: number = Date.now()
): SupabaseBackendSignal | null {
  if (!error) return null;

  let statusCode: number | null = null;
  let errorCode = '';
  let message = '';

  if (typeof error === 'string') {
    message = error;
  } else if (typeof error === 'object') {
    const record = error as Record<string, unknown>;
    if (typeof record.status === 'number') statusCode = record.status;
    if (typeof record.statusCode === 'number') statusCode = record.statusCode;
    if (typeof record.code === 'string') errorCode = record.code;
    if (typeof record.message === 'string') message = record.message;
    if (!message && typeof record.error_description === 'string') {
      message = record.error_description;
    }
  }

  const combined = `${errorCode} ${message}`.trim();

  if (
    statusCode === 402 ||
    statusCode === 507 ||
    EGRESS_ERROR_PATTERNS.some((pattern) => pattern.test(combined))
  ) {
    return {
      type: 'egress_full',
      message: 'Supabase backend reported that the egress/bandwidth quota has been reached.',
      timestamp: now,
    };
  }

  if (
    statusCode === 503 &&
    /capacity|full|connection|limit/i.test(combined)
  ) {
    return {
      type: 'server_full',
      message: 'Supabase backend has reached its service capacity limit.',
      timestamp: now,
    };
  }

  if (SERVER_FULL_ERROR_PATTERNS.some((pattern) => pattern.test(combined))) {
    return {
      type: 'server_full',
      message: 'Supabase backend reported that user or connection capacity is full.',
      timestamp: now,
    };
  }

  return null;
}

export function formatCompactUserCount(value: number): string {
  const safe = Math.max(0, Math.floor(value));
  return new Intl.NumberFormat('en-US').format(safe);
}

export function formatBytesCompact(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe >= 1024 ** 3) {
    return `${(safe / 1024 ** 3).toFixed(safe >= 10 * 1024 ** 3 ? 0 : 2)} GB`;
  }
  if (safe >= 1024 ** 2) {
    return `${(safe / 1024 ** 2).toFixed(0)} MB`;
  }
  if (safe >= 1024) {
    return `${(safe / 1024).toFixed(0)} KB`;
  }
  return `${Math.round(safe)} B`;
}

// ---------------------------------------------------------------------------
// Lightweight in-memory signal bus (zero polling overhead, egress-friendly)
// ---------------------------------------------------------------------------

type SignalListener = (signal: SupabaseBackendSignal) => void;
const signalListeners = new Set<SignalListener>();
let lastSignal: SupabaseBackendSignal | null = null;
let cachedSnapshot: ServerTelemetrySnapshot | null = null;
let cachedAt = 0;

export function subscribeSupabaseBackendSignals(
  listener: SignalListener
): () => void {
  signalListeners.add(listener);
  return () => {
    signalListeners.delete(listener);
  };
}

export function getLatestSupabaseBackendSignal(): SupabaseBackendSignal | null {
  return lastSignal;
}

export function reportSupabaseBackendError(error: unknown): SupabaseBackendSignal | null {
  const signal = detectSupabaseErrorSignal(error);
  if (!signal) return null;
  lastSignal = signal;
  for (const listener of signalListeners) {
    listener(signal);
  }
  return signal;
}

export function applyBackendSignalToSnapshot(
  snapshot: ServerTelemetrySnapshot,
  signal: SupabaseBackendSignal | null
): ServerTelemetrySnapshot {
  if (!signal || signal.type === 'healthy') return snapshot;
  return {
    ...snapshot,
    serverFullFlag: snapshot.serverFullFlag || signal.type === 'server_full',
    egressFullFlag: snapshot.egressFullFlag || signal.type === 'egress_full',
    source: 'supabase-error',
    lastCheckedAt: signal.timestamp,
    detailMessage: signal.message,
  };
}

export function getCachedServerTelemetrySnapshot(
  now: number = Date.now(),
  ttlMs: number = STATUS_CACHE_TTL_MS
): ServerTelemetrySnapshot | null {
  if (!cachedSnapshot) return null;
  if (now - cachedAt > ttlMs) return null;
  return cachedSnapshot;
}

export function setCachedServerTelemetrySnapshot(
  snapshot: ServerTelemetrySnapshot,
  now: number = Date.now()
): void {
  cachedSnapshot = snapshot;
  cachedAt = now;
}

export function resetServerStatusRuntimeState(): void {
  lastSignal = null;
  cachedSnapshot = null;
  cachedAt = 0;
  signalListeners.clear();
}
