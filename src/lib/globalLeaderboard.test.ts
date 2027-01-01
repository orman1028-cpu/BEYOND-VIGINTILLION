import assert from 'node:assert/strict';
import test from 'node:test';
import { rankLeaderboardEntries } from '../engine/rivalLeague';
import { resetOnlineFailSafeState } from './onlineRuntime';
import * as globalLeaderboardModule from './globalLeaderboard';
import {
  DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME,
  GLOBAL_LEADERBOARD_MAX_PAGE_SIZE,
  clampLeaderboardLimit,
  clampLeaderboardOffset,
  clearGlobalLeaderboardCache,
  fetchGlobalLeaderboardPage,
  parseGlobalLeaderboardRpcPayload,
  resolveGlobalLeaderboardConfig,
  sortAndRankGlobalEntries,
} from './globalLeaderboard';

test('globalLeaderboard module is strictly read-only and exposes zero client score-submission functions', () => {
  const exportedNames = Object.keys(globalLeaderboardModule);
  for (const name of exportedNames) {
    assert.doesNotMatch(
      name,
      /(submit|upload|write|push|set|upsert)(Score|Rank|Leaderboard|Entry)/i,
      `Forbidden client write export detected: ${name}`
    );
  }
});

test('resolveGlobalLeaderboardConfig defaults to disabled and sanitizes unsafe RPC/season identifiers', () => {
  const defaults = resolveGlobalLeaderboardConfig();
  assert.equal(defaults.enabled, false);
  assert.equal(defaults.rpcName, DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME);

  const sanitized = resolveGlobalLeaderboardConfig({
    enabled: true,
    rpcName: 'bad name; drop table',
    seasonId: '../etc/passwd',
    cacheTtlMs: -10,
  });
  assert.equal(sanitized.enabled, true);
  assert.equal(sanitized.rpcName, DEFAULT_GLOBAL_LEADERBOARD_RPC_NAME);
  assert.equal(sanitized.seasonId, 'season-1');
  assert.ok(sanitized.cacheTtlMs > 0);
});

test('pagination bounds prevent unbounded egress queries', () => {
  assert.equal(clampLeaderboardLimit(0), 1);
  assert.equal(clampLeaderboardLimit(-50), 1);
  assert.equal(clampLeaderboardLimit(5000), GLOBAL_LEADERBOARD_MAX_PAGE_SIZE);
  assert.equal(clampLeaderboardLimit(12.9), 12);
  assert.equal(clampLeaderboardOffset(-10), 0);
  assert.equal(clampLeaderboardOffset(999999), 10_000);
});

test('parseGlobalLeaderboardRpcPayload rejects malformed payloads, invalid categories, and out-of-range scores', () => {
  assert.equal(parseGlobalLeaderboardRpcPayload(null, 'overall'), null);
  assert.equal(parseGlobalLeaderboardRpcPayload({ seasonId: 'season-1', category: 'wealth', algorithmVersion: 'v1', totalEntries: 0, entries: [] }, 'overall'), null);
  assert.equal(parseGlobalLeaderboardRpcPayload({ seasonId: 'season-1', category: 'overall', algorithmVersion: 'v1', totalEntries: -1, entries: [] }, 'overall'), null);

  // Any malformed, out-of-range, duplicate, or invalid-date row MUST reject the entire payload (fail closed).
  assert.equal(
    parseGlobalLeaderboardRpcPayload(
      {
        seasonId: 'season-1',
        category: 'overall',
        algorithmVersion: 'empire-power-v1',
        totalEntries: 2,
        updatedAt: '2027-01-01T00:00:00.000Z',
        entries: [
          { entryKey: 'abc123', displayName: 'Atlas Corp', subtitle: 'Founder', rank: 1, score: 612.34, algorithmVersion: 'empire-power-v1', updatedAt: '2027-01-01T00:00:00Z' },
          { entryKey: 'bad-score', displayName: 'Cheater', subtitle: 'Founder', rank: 2, score: 9999, algorithmVersion: 'empire-power-v1', updatedAt: null },
        ],
      },
      'overall',
      1000
    ),
    null
  );
  assert.equal(
    parseGlobalLeaderboardRpcPayload(
      {
        seasonId: 'season-1',
        category: 'overall',
        algorithmVersion: 'empire-power-v1',
        totalEntries: 2,
        updatedAt: '2027-01-01T00:00:00.000Z',
        entries: [
          { entryKey: 'abc123', displayName: 'Atlas Corp', subtitle: 'Founder', rank: 1, score: 612.34, algorithmVersion: 'empire-power-v1', updatedAt: null },
          { entryKey: 'abc123', displayName: 'Duplicate Key', subtitle: 'Founder', rank: 2, score: 500, algorithmVersion: 'empire-power-v1', updatedAt: null },
        ],
      },
      'overall',
      1000
    ),
    null
  );
  assert.equal(
    parseGlobalLeaderboardRpcPayload(
      {
        seasonId: 'season-1',
        category: 'overall',
        algorithmVersion: 'empire-power-v1',
        totalEntries: 1,
        updatedAt: '2027-01-01T00:00:00.000Z',
        entries: [
          { entryKey: 'def456', displayName: 'Meridian Holdings', subtitle: 'Operator', rank: 1, score: 420.5, algorithmVersion: 'empire-power-v1', updatedAt: 'invalid-date' },
        ],
      },
      'overall',
      1000
    ),
    null
  );

  const parsed = parseGlobalLeaderboardRpcPayload(
    {
      seasonId: 'season-1',
      category: 'overall',
      algorithmVersion: 'empire-power-v1',
      totalEntries: 2,
      updatedAt: '2027-01-01T00:00:00.000Z',
      entries: [
        { entryKey: 'abc123', displayName: 'Atlas Corp\u0000', subtitle: 'Founder', rank: 1, score: 612.3456, algorithmVersion: 'empire-power-v1', updatedAt: '2027-01-01T00:00:00Z' },
        { entryKey: 'def456', displayName: 'Meridian Holdings', subtitle: 'Operator', rank: 2, score: 420.5, algorithmVersion: 'empire-power-v1', updatedAt: null },
      ],
    },
    'overall',
    1000
  );

  assert.ok(parsed);
  assert.equal(parsed.status, 'ready');
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].displayName, 'Atlas Corp');
  assert.equal(parsed.entries[0].score, 612.346);
  assert.equal(parsed.entries[1].entryKey, 'def456');
  assert.equal(parsed.entries[1].updatedAt, null);
});

test('sortAndRankGlobalEntries matches canonical competition ranking (1, 1, 3) deterministically', () => {
  const input = [
    { entryKey: 'z-corp', displayName: 'Z Corp', subtitle: 'AI', rank: 0, score: 500, algorithmVersion: 'empire-power-v1', updatedAt: null },
    { entryKey: 'a-corp', displayName: 'A Corp', subtitle: 'AI', rank: 0, score: 500, algorithmVersion: 'empire-power-v1', updatedAt: null },
    { entryKey: 'm-corp', displayName: 'M Corp', subtitle: 'AI', rank: 0, score: 300, algorithmVersion: 'empire-power-v1', updatedAt: null },
  ];
  const globalRanked = sortAndRankGlobalEntries(input);
  const localRanked = rankLeaderboardEntries(input.map((e) => ({ id: e.entryKey, score: e.score })));

  assert.deepEqual(
    globalRanked.map((e) => ({ id: e.entryKey, rank: e.rank })),
    localRanked.map((e) => ({ id: e.id, rank: e.rank }))
  );
  assert.deepEqual(globalRanked.map((e) => e.rank), [1, 1, 3]);
});

test('fetchGlobalLeaderboardPage stays local-only when disabled or offline, caches remote pages, and handles missing RPC cleanly', async () => {
  clearGlobalLeaderboardCache();
  resetOnlineFailSafeState();
  let calls = 0;

  const disabled = await fetchGlobalLeaderboardPage({
    category: 'overall',
    config: { enabled: false },
    rpcCaller: async () => {
      calls += 1;
      return { data: null, error: null };
    },
  });
  assert.equal(disabled.status, 'disabled_local_only');
  assert.equal(calls, 0);

  const offline = await fetchGlobalLeaderboardPage({
    category: 'overall',
    config: { enabled: true },
    offlineOverride: true,
    rpcCaller: async () => {
      calls += 1;
      return { data: null, error: null };
    },
  });
  assert.equal(offline.status, 'offline');
  assert.equal(calls, 0);

  const first = await fetchGlobalLeaderboardPage({
    category: 'overall',
    config: { enabled: true, cacheTtlMs: 60_000 },
    offlineOverride: false,
    nowMs: 1_000,
    rpcCaller: async () => {
      calls += 1;
      return {
        data: {
          seasonId: 'season-1',
          category: 'overall',
          algorithmVersion: 'empire-power-v1',
          totalEntries: 1,
          updatedAt: '2027-01-01T00:00:00.000Z',
          entries: [
            { entryKey: 'player-a', displayName: 'Atlas', subtitle: 'Founder', rank: 1, score: 450, algorithmVersion: 'empire-power-v1', updatedAt: '2027-01-01T00:00:00.000Z' },
          ],
        },
        error: null,
      };
    },
  });
  assert.equal(first.status, 'ready');
  assert.equal(first.source, 'remote');
  assert.equal(calls, 1);

  const cached = await fetchGlobalLeaderboardPage({
    category: 'overall',
    config: { enabled: true, cacheTtlMs: 60_000 },
    offlineOverride: false,
    nowMs: 10_000,
    rpcCaller: async () => {
      calls += 1;
      return { data: null, error: null };
    },
  });
  assert.equal(cached.source, 'cache');
  assert.equal(calls, 1);

  clearGlobalLeaderboardCache();
  const missingRpc = await fetchGlobalLeaderboardPage({
    category: 'wealth',
    config: { enabled: true, cacheTtlMs: 60_000 },
    offlineOverride: false,
    nowMs: 20_000,
    rpcCaller: async () => {
      calls += 1;
      return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.bv_get_global_leaderboard' } };
    },
  });
  assert.equal(missingRpc.status, 'backend_pending');
  assert.equal(calls, 2);
});
