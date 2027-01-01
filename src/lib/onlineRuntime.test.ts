import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_RUNTIME_SERVICE_IDS,
  getOnlineFailSafeSnapshot,
  getOnlineServiceHealth,
  isCircuitOpenError,
  OnlineCircuitError,
  resetOnlineFailSafeState,
  runStrictRuntimeOnlineCall,
  runWithRuntimeFailSafe,
  subscribeOnlineFailSafe,
} from './onlineRuntime';
import { enqueueSyncCommand } from './supabaseSync';
import { getCurrentSession } from './supabaseAuth';

test('onlineRuntime initializes isolated circuit breakers for all core services', () => {
  resetOnlineFailSafeState();
  const snap = getOnlineFailSafeSnapshot();
  for (const id of CORE_RUNTIME_SERVICE_IDS) {
    assert.ok(snap.services[id], `Missing runtime service ${id}`);
    assert.equal(snap.services[id].circuit, 'CLOSED');
    assert.equal(snap.services[id].status, 'ONLINE');
  }
});

test('runStrictRuntimeOnlineCall preserves remote error, opens circuit on threshold, recovers via HALF_OPEN, and isolates services', async () => {
  resetOnlineFailSafeState();
  const t0 = Date.UTC(2026, 5, 1, 10, 0, 0);
  let calls = 0;
  const remoteBoom = new Error('503 backend unavailable');

  // supabase_sync policy failureThreshold = 3
  for (let i = 0; i < 3; i += 1) {
    await assert.rejects(
      () =>
        runStrictRuntimeOnlineCall({
          serviceId: 'supabase_sync',
          nowMs: t0 + i * 1_000,
          offlineOverride: false,
          remoteCall: async () => {
            calls += 1;
            throw remoteBoom;
          },
        }),
      (err) => err === remoteBoom
    );
  }
  assert.equal(calls, 3);
  assert.equal(getOnlineServiceHealth('supabase_sync').circuit, 'OPEN');
  // Telemetry and Auth must remain completely isolated and unaffected
  assert.equal(getOnlineServiceHealth('supabase_status').circuit, 'CLOSED');
  assert.equal(getOnlineServiceHealth('cloud_auth').circuit, 'CLOSED');

  // While OPEN within cooldown, remoteCall is NOT invoked and OnlineCircuitError is thrown
  await assert.rejects(
    () =>
      runStrictRuntimeOnlineCall({
        serviceId: 'supabase_sync',
        nowMs: t0 + 5_000,
        offlineOverride: false,
        remoteCall: async () => {
          calls += 1;
          return 'should-not-run';
        },
      }),
    (err) => isCircuitOpenError(err) && err instanceof OnlineCircuitError && err.serviceId === 'supabase_sync'
  );
  assert.equal(calls, 3);

  // After cooldown (baseCooldownMs = 15_000), probe succeeds -> CLOSED & ONLINE
  const okVal = await runStrictRuntimeOnlineCall({
    serviceId: 'supabase_sync',
    nowMs: t0 + 25_000,
    offlineOverride: false,
    remoteCall: async () => {
      calls += 1;
      return 'synced';
    },
  });
  assert.equal(okVal, 'synced');
  assert.equal(calls, 4);
  assert.equal(getOnlineServiceHealth('supabase_sync').circuit, 'CLOSED');
  assert.equal(getOnlineServiceHealth('supabase_sync').status, 'ONLINE');
});

test('runWithRuntimeFailSafe returns fallback offline without throwing and notifies subscribers safely', async () => {
  resetOnlineFailSafeState();
  let notifications = 0;
  const unsub = subscribeOnlineFailSafe(() => {
    notifications += 1;
    throw new Error('UI listener failure should never disrupt runtime');
  });

  try {
    let remoteInvoked = false;
    const outcome = await runWithRuntimeFailSafe({
      serviceId: 'supabase_status',
      offlineOverride: true,
      remoteCall: async () => {
        remoteInvoked = true;
        return 'live';
      },
      localFallback: (reason) => `fallback:${reason}`,
    });
    assert.equal(remoteInvoked, false);
    assert.equal(outcome.source, 'fallback');
    assert.equal(outcome.value, 'fallback:OFFLINE');
    assert.equal(getOnlineServiceHealth('supabase_status').status, 'OFFLINE');
    assert.ok(notifications >= 1);
  } finally {
    unsub();
  }
});

test('enqueueSyncCommand validates schemaVersion before touching circuit breaker and getCurrentSession never throws unconfigured', async () => {
  resetOnlineFailSafeState();
  await assert.rejects(
    () =>
      enqueueSyncCommand({
        deviceId: 'dev-1',
        commandId: 'cmd-1',
        commandType: 'tx',
        schemaVersion: 0,
        payload: {},
      }),
    /bilangan bulat positif/i
  );
  // Client validation error must NOT count as a backend failure
  assert.equal(getOnlineServiceHealth('supabase_sync').totalFailures, 0);
  assert.equal(getOnlineServiceHealth('supabase_sync').circuit, 'CLOSED');

  // Unconfigured local runtime: getCurrentSession degrades cleanly to null instead of crashing startup
  const session = await getCurrentSession();
  assert.equal(session, null);
  assert.equal(getOnlineServiceHealth('cloud_auth').totalFailures, 1);
});
