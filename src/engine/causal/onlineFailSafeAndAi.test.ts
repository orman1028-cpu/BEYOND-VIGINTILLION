import test from 'node:test';
import assert from 'node:assert/strict';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { fromNumber } from '../bigNum';
import { activateEssentialServices, createInitialState } from '../gameEngine';
import type { EssentialServiceId, GameState } from '../types';
import {
  AI_QUOTA_STORAGE_KEY,
  buildLocalCivilizationBrief,
  canAttemptOnlineCall,
  createInitialAiQuotaState,
  createInitialOnlineFailSafeState,
  DEFAULT_GEMINI_FREE_TIER_QUOTA,
  evaluateGeminiQuota,
  isQuotaOrRateLimitError,
  loadAiQuotaState,
  recordOnlineFailure,
  recordOnlineSuccess,
  requestCivilizationBriefWithFailSafe,
  runWithOnlineFailSafe,
  saveAiQuotaState,
  type CausalStorageLike,
} from './index';

function makeMemoryStorage(): CausalStorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeHealthyState(overrides: Partial<Record<EssentialServiceId, number>> = {}): GameState {
  const base = createInitialState(1_700_000_000_000);
  const activated = activateEssentialServices(base).state;
  const facilities = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [
      svc.id,
      { facilities: overrides[svc.id] ?? 8, condition: 1, reserves: 0 },
    ])
  ) as GameState['essentialServices']['facilities'];
  const zeroBaseline = Object.fromEntries(
    ESSENTIAL_SERVICES.map((svc) => [svc.id, 0])
  ) as Record<EssentialServiceId, number>;

  return {
    ...activated,
    cash: fromNumber(1_000_000),
    essentialServices: {
      ...activated.essentialServices,
      enabled: true,
      population: fromNumber(5_000),
      governmentBudget: fromNumber(1_000_000),
      facilities,
      baselineFacilities: zeroBaseline,
    },
  };
}

test('Fail-Safe 1: Gemini Free-Tier RPM (5/min) and RPD (20/day) caps persist across reload', async () => {
  const storage = makeMemoryStorage();
  const state = makeHealthyState();
  const t0 = Date.UTC(2026, 4, 1, 10, 0, 0);
  let quota = createInitialAiQuotaState(t0);
  let remoteCalls = 0;

  // Fill the 5/min bucket across distinct context hashes (by varying simulation day via worldDay/outages isn't needed if we call evaluateGeminiQuota or tweak config)
  const tinyConfig = {
    ...DEFAULT_GEMINI_FREE_TIER_QUOTA,
    maxRequestsPerMinute: 2,
    maxRequestsPerDay: 3,
    cacheTtlMs: 0, // disable cache hit for RPM/RPD exhaustion test
  };

  for (let i = 0; i < 3; i += 1) {
    const res = await requestCivilizationBriefWithFailSafe({
      state,
      quota,
      nowMs: t0 + i * 1_000,
      offlineOverride: false,
      config: tinyConfig,
      remoteReasoner: async () => {
        remoteCalls += 1;
        return {
          headline: `Brief ${i}`,
          summary: 'Advisory only.',
          recommendations: ['Maintain cash reserves.'],
        };
      },
    });
    quota = res.quota;
    assert.equal(res.brief.authoritative, false);
    assert.equal(res.brief.canMutateBalances, false);
    if (i < 2) {
      assert.equal(res.brief.source, 'remote_gemini');
    } else {
      assert.equal(res.brief.source, 'local_deterministic');
      assert.equal(res.brief.fallbackReason, 'MINUTE_RATE_LIMITED');
    }
  }
  assert.equal(remoteCalls, 2);

  // Persist & reload storage
  assert.equal(saveAiQuotaState(quota, storage), true);
  const reloaded = loadAiQuotaState(storage, t0 + 70_000); // next minute, same UTC day
  assert.equal(reloaded.dailyCount, 2);
  assert.equal(reloaded.minuteTimestamps.length, 0);

  // Consume final daily slot
  const third = await requestCivilizationBriefWithFailSafe({
    state,
    quota: reloaded,
    nowMs: t0 + 70_000,
    offlineOverride: false,
    config: tinyConfig,
    remoteReasoner: async () => {
      remoteCalls += 1;
      return {
        headline: 'Brief 3',
        summary: 'Advisory only.',
        recommendations: ['Expand utilities.'],
      };
    },
  });
  assert.equal(third.brief.source, 'remote_gemini');
  assert.equal(third.quota.dailyCount, 3);
  assert.equal(saveAiQuotaState(third.quota, storage), true);

  // Next call same day must be blocked by DAILY_QUOTA_EXHAUSTED
  const reloadedAfterCap = loadAiQuotaState(storage, t0 + 180_000);
  const blocked = await requestCivilizationBriefWithFailSafe({
    state,
    quota: reloadedAfterCap,
    nowMs: t0 + 180_000,
    offlineOverride: false,
    config: tinyConfig,
    remoteReasoner: async () => {
      remoteCalls += 1;
      return { headline: 'Should not run', summary: '', recommendations: [] };
    },
  });
  assert.equal(blocked.brief.source, 'local_deterministic');
  assert.equal(blocked.brief.fallbackReason, 'DAILY_QUOTA_EXHAUSTED');
  assert.equal(remoteCalls, 3);

  // Next UTC day resets dailyCount cleanly
  const nextDayCheck = evaluateGeminiQuota(reloadedAfterCap, t0 + 24 * 60 * 60_000, tinyConfig);
  assert.equal(nextDayCheck.allowed, true);
  assert.equal(nextDayCheck.remainingToday, 3);
});

test('Fail-Safe 2: contextHash cache avoids burning extra Gemini quota on identical world state', async () => {
  const state = makeHealthyState();
  const t0 = Date.UTC(2026, 4, 1, 12, 0, 0);
  let remoteCalls = 0;

  const first = await requestCivilizationBriefWithFailSafe({
    state,
    quota: createInitialAiQuotaState(t0),
    nowMs: t0,
    offlineOverride: false,
    remoteReasoner: async () => {
      remoteCalls += 1;
      return {
        headline: 'Cached Brief',
        summary: 'Generated once.',
        recommendations: ['Hold course.'],
      };
    },
  });
  assert.equal(first.brief.source, 'remote_gemini');
  assert.equal(first.quota.dailyCount, 1);
  assert.equal(remoteCalls, 1);

  const second = await requestCivilizationBriefWithFailSafe({
    state,
    quota: first.quota,
    nowMs: t0 + 30_000,
    offlineOverride: false,
    remoteReasoner: async () => {
      remoteCalls += 1;
      return { headline: 'Unexpected second call', summary: '', recommendations: [] };
    },
  });
  assert.equal(second.brief.source, 'cache');
  assert.equal(second.brief.headline, 'Cached Brief');
  assert.equal(second.brief.authoritative, false);
  assert.equal(second.brief.canMutateBalances, false);
  assert.equal(second.quota.dailyCount, 1);
  assert.equal(remoteCalls, 1);
});

test('Fail-Safe 3: 429 / RESOURCE_EXHAUSTED trips circuit breaker + 30-min cooldown with seamless local fallback', async () => {
  const state = makeHealthyState({ electricity: 0 });
  const t0 = Date.UTC(2026, 4, 1, 14, 0, 0);
  assert.equal(isQuotaOrRateLimitError(new Error('429 RESOURCE_EXHAUSTED: quota exceeded')), true);
  assert.equal(isQuotaOrRateLimitError(new Error('rate limit reached')), true);
  assert.equal(isQuotaOrRateLimitError(new Error('network blip')), false);

  const failed = await requestCivilizationBriefWithFailSafe({
    state,
    quota: createInitialAiQuotaState(t0),
    nowMs: t0,
    offlineOverride: false,
    remoteReasoner: async () => {
      throw new Error('429 RESOURCE_EXHAUSTED: Free tier quota exceeded');
    },
  });

  assert.equal(failed.brief.source, 'local_deterministic');
  assert.equal(failed.brief.fallbackReason, 'QUOTA_EXHAUSTED');
  assert.equal(failed.brief.authoritative, false);
  assert.equal(failed.brief.canMutateBalances, false);
  assert.ok(failed.brief.recommendations.some((r) => /Electricity/i.test(r)));
  assert.equal(failed.failSafe.services.gemini_ai.circuit, 'OPEN');
  assert.equal(failed.failSafe.services.gemini_ai.status, 'QUOTA_EXHAUSTED');
  assert.equal(failed.quota.exhaustedUntil, t0 + 30 * 60_000);

  // Subsequent call within cooldown never invokes remoteReasoner
  let retried = false;
  const duringCooldown = await requestCivilizationBriefWithFailSafe({
    state,
    quota: failed.quota,
    failSafe: failed.failSafe,
    nowMs: t0 + 5 * 60_000,
    offlineOverride: false,
    remoteReasoner: async () => {
      retried = true;
      return { headline: 'Should skip', summary: '', recommendations: [] };
    },
  });
  assert.equal(retried, false);
  assert.equal(duringCooldown.brief.source, 'local_deterministic');
  assert.equal(duringCooldown.brief.fallbackReason, 'QUOTA_COOLDOWN');
});

test('Fail-Safe 4: Offline override, timeout, and no-adapter local mode always succeed deterministically', async () => {
  const state = makeHealthyState();
  const t0 = Date.UTC(2026, 4, 1, 15, 0, 0);

  // No remote adapter configured
  const localOnly = await requestCivilizationBriefWithFailSafe({
    state,
    quota: createInitialAiQuotaState(t0),
    nowMs: t0,
  });
  assert.equal(localOnly.brief.source, 'local_deterministic');
  assert.equal(localOnly.brief.fallbackReason, 'OFFLINE_LOCAL_MODE');
  assert.equal(localOnly.brief.authoritative, false);
  assert.equal(localOnly.brief.canMutateBalances, false);

  // Offline override skips remoteCall completely
  let calledWhileOffline = false;
  const offlineRes = await runWithOnlineFailSafe({
    registry: createInitialOnlineFailSafeState(),
    serviceId: 'remote_assets',
    nowMs: t0,
    offlineOverride: true,
    remoteCall: async () => {
      calledWhileOffline = true;
      return 'remote-asset';
    },
    localFallback: (reason) => `fallback:${reason}`,
  });
  assert.equal(calledWhileOffline, false);
  assert.equal(offlineRes.source, 'fallback');
  assert.equal(offlineRes.value, 'fallback:OFFLINE');
  assert.equal(offlineRes.registry.services.remote_assets.status, 'OFFLINE');

  // Timeout gracefully falls back without throwing
  const timeoutRes = await runWithOnlineFailSafe({
    registry: createInitialOnlineFailSafeState(),
    serviceId: 'cloud_auth',
    nowMs: t0,
    offlineOverride: false,
    timeoutMs: 25,
    remoteCall: () => new Promise<string>(() => {}),
    localFallback: (reason) => `fallback:${reason}`,
  });
  assert.equal(timeoutRes.source, 'fallback');
  assert.match(timeoutRes.fallbackReason ?? '', /timed out/i);
  assert.equal(timeoutRes.registry.services.cloud_auth.totalFailures, 1);

  // Direct local brief keeps strict non-authoritative contract
  const direct = buildLocalCivilizationBrief(state, { nowMs: t0 });
  assert.equal(direct.authoritative, false);
  assert.equal(direct.canMutateBalances, false);
  assert.ok(direct.recommendations.length >= 1);
});

test('Fail-Safe 5: Generic online service (supabase_sync) transitions CLOSED -> OPEN -> HALF_OPEN -> CLOSED', () => {
  const t0 = Date.UTC(2026, 4, 1, 16, 0, 0);
  let reg = createInitialOnlineFailSafeState();
  assert.equal(reg.services.supabase_sync.circuit, 'CLOSED');

  // supabase_sync policy failureThreshold = 3
  reg = recordOnlineFailure(reg, 'supabase_sync', new Error('503 unavailable'), t0);
  reg = recordOnlineFailure(reg, 'supabase_sync', new Error('503 unavailable'), t0 + 1_000);
  assert.equal(reg.services.supabase_sync.circuit, 'CLOSED');

  reg = recordOnlineFailure(reg, 'supabase_sync', new Error('503 unavailable'), t0 + 2_000);
  assert.equal(reg.services.supabase_sync.circuit, 'OPEN');
  assert.equal(reg.services.supabase_sync.status, 'DEGRADED');

  // Blocked while within cooldown (baseCooldownMs = 15_000)
  const blocked = canAttemptOnlineCall(reg, 'supabase_sync', t0 + 5_000, false);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'DEGRADED');

  // Allowed once cooldown expires -> transitions to HALF_OPEN
  const halfOpen = canAttemptOnlineCall(reg, 'supabase_sync', t0 + 20_000, false);
  assert.equal(halfOpen.allowed, true);
  assert.equal(halfOpen.nextRegistry.services.supabase_sync.circuit, 'HALF_OPEN');

  // Success resets circuit back to CLOSED and ONLINE
  const recovered = recordOnlineSuccess(halfOpen.nextRegistry, 'supabase_sync', t0 + 21_000);
  assert.equal(recovered.services.supabase_sync.circuit, 'CLOSED');
  assert.equal(recovered.services.supabase_sync.status, 'ONLINE');
  assert.equal(recovered.services.supabase_sync.consecutiveFailures, 0);
});

test('Fail-Safe 6: Corrupted and quota-exceeded storage recovers safely without throwing', () => {
  const corruptedStorage: CausalStorageLike = {
    getItem: (key) => (key === AI_QUOTA_STORAGE_KEY ? '{not-valid-json' : null),
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  };

  const loaded = loadAiQuotaState(corruptedStorage, Date.UTC(2026, 4, 1, 18, 0, 0));
  assert.equal(loaded.version, 1);
  assert.equal(loaded.dailyCount, 0);
  assert.deepEqual(loaded.minuteTimestamps, []);
  assert.equal(saveAiQuotaState(loaded, corruptedStorage), false);
});
