import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBackendSignalToSnapshot,
  createDefaultTelemetrySnapshot,
  DEFAULT_EGRESS_LIMIT_BYTES,
  detectSupabaseErrorSignal,
  evaluateServerStatus,
  formatBytesCompact,
  formatCompactUserCount,
  parseSupabaseStatusRpcPayload,
  SERVER_FULL_USER_THRESHOLD,
  type ServerStatusConfig,
} from './serverStatus';

const BASE_CONFIG: ServerStatusConfig = {
  buildStage: 'experimental',
  userLimit: SERVER_FULL_USER_THRESHOLD,
  egressLimitBytes: DEFAULT_EGRESS_LIMIT_BYTES,
  egressFullRatio: 0.95,
  statusRpcEnabled: false,
  statusRpcName: 'bv_get_server_status',
};

test('shows only Experimental Build during development when no telemetry exists yet', () => {
  const result = evaluateServerStatus(createDefaultTelemetrySnapshot(), BASE_CONFIG);
  assert.deepEqual(
    result.labels.map((label) => label.id),
    ['experimental_build']
  );
  assert.equal(result.isExperimentalBuild, true);
  assert.equal(result.isServerFull, false);
  assert.equal(result.isEgressFull, false);
  assert.equal(result.activeUsers, null);
});

test('keeps Experimental Build below 50,000 users', () => {
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 49_999,
    egressBytesUsed: 1 * 1024 ** 3,
  };
  const result = evaluateServerStatus(snapshot, BASE_CONFIG);
  assert.deepEqual(
    result.labels.map((label) => label.id),
    ['experimental_build']
  );
  assert.equal(result.isExperimentalBuild, true);
  assert.equal(result.isServerFull, false);
  assert.equal(result.isEgressFull, false);
});

test('automatically replaces Experimental Build with Server Full at 50,000 users', () => {
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 50_000,
    egressBytesUsed: 2 * 1024 ** 3,
  };
  const result = evaluateServerStatus(snapshot, BASE_CONFIG);
  assert.deepEqual(
    result.labels.map((label) => label.id),
    ['server_full']
  );
  assert.equal(result.isExperimentalBuild, false);
  assert.equal(result.isServerFull, true);
  assert.equal(result.isEgressFull, false);
});

test('shows Egress Full automatically when egress hits threshold during development', () => {
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 12_500,
    egressBytesUsed: Math.ceil(DEFAULT_EGRESS_LIMIT_BYTES * 0.95),
  };
  const result = evaluateServerStatus(snapshot, BASE_CONFIG);
  assert.deepEqual(
    result.labels.map((label) => label.id),
    ['egress_full', 'experimental_build']
  );
  assert.equal(result.isEgressFull, true);
  assert.equal(result.isExperimentalBuild, true);
  assert.equal(result.isServerFull, false);
});

test('shows both Server Full and Egress Full without Experimental Build when both thresholds hit', () => {
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 52_340,
    egressBytesUsed: DEFAULT_EGRESS_LIMIT_BYTES + 1024,
  };
  const result = evaluateServerStatus(snapshot, BASE_CONFIG);
  assert.deepEqual(
    result.labels.map((label) => label.id),
    ['server_full', 'egress_full']
  );
  assert.equal(result.isExperimentalBuild, false);
  assert.equal(result.isServerFull, true);
  assert.equal(result.isEgressFull, true);
});

test('retires Experimental Build and clears Server Full if user limit is upgraded after 50,000 milestone', () => {
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 60_000,
    userLimit: 100_000,
    milestoneReached: true,
    egressBytesUsed: 2 * 1024 ** 3,
    egressLimitBytes: 250 * 1024 ** 3,
  };
  const result = evaluateServerStatus(snapshot, BASE_CONFIG);
  assert.deepEqual(result.labels, []);
  assert.equal(result.isExperimentalBuild, false);
  assert.equal(result.isServerFull, false);
  assert.equal(result.isEgressFull, false);
});

test('hides Experimental Build when explicitly configured as production below threshold', () => {
  const prodConfig: ServerStatusConfig = {
    ...BASE_CONFIG,
    buildStage: 'production',
  };
  const snapshot = {
    ...createDefaultTelemetrySnapshot('supabase-rpc'),
    activeUsers: 1000,
  };
  const result = evaluateServerStatus(snapshot, prodConfig);
  assert.deepEqual(result.labels, []);
});

test('parses valid Supabase RPC status payload safely and rejects invalid shapes', () => {
  assert.equal(parseSupabaseStatusRpcPayload(null), null);
  assert.equal(parseSupabaseStatusRpcPayload('invalid'), null);
  assert.equal(parseSupabaseStatusRpcPayload([]), null);

  const parsed = parseSupabaseStatusRpcPayload(
    {
      active_users: '50000',
      user_limit: 50000,
      egress_bytes_used: 4.9 * 1024 ** 3,
      egress_limit_bytes: 5 * 1024 ** 3,
      server_full: false,
      egress_full: true,
    },
    123456
  );

  assert.ok(parsed);
  assert.equal(parsed.activeUsers, 50_000);
  assert.equal(parsed.milestoneReached, true);
  assert.equal(parsed.egressFullFlag, true);
  assert.equal(parsed.lastCheckedAt, 123456);
});

test('detects real Supabase egress and capacity errors accurately', () => {
  const egress402 = detectSupabaseErrorSignal({
    status: 402,
    message: 'Payment Required',
  });
  assert.equal(egress402?.type, 'egress_full');

  const egressMsg = detectSupabaseErrorSignal({
    code: 'exceed_egress_quota',
    message: 'Project egress quota exceeded',
  });
  assert.equal(egressMsg?.type, 'egress_full');

  const serverFull = detectSupabaseErrorSignal({
    status: 503,
    message: 'remaining connection slots are reserved for non-replication superuser connections',
  });
  assert.equal(serverFull?.type, 'server_full');

  const unrelated = detectSupabaseErrorSignal({
    status: 401,
    message: 'Invalid login credentials',
  });
  assert.equal(unrelated, null);

  const merged = applyBackendSignalToSnapshot(
    createDefaultTelemetrySnapshot(),
    egress402
  );
  assert.equal(merged.egressFullFlag, true);
  assert.equal(merged.source, 'supabase-error');
});

test('formats user counts and byte sizes compactly', () => {
  assert.equal(formatCompactUserCount(50_000), '50,000');
  assert.equal(formatBytesCompact(5 * 1024 ** 3), '5.00 GB');
  assert.equal(formatBytesCompact(256 * 1024 ** 2), '256 MB');
});
