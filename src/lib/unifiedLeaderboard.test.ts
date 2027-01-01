import assert from 'node:assert/strict';
import test from 'node:test';
import { computeEconomy } from '../engine/economy';
import { createInitialState } from '../engine/gameEngine';
import {
  LEADERBOARD_HISTORY_INTERVAL_SECONDS,
  LEADERBOARD_RANKING_ALGORITHM_VERSION,
  advanceRivalLeague,
  buildLeaderboardEntries,
  createInitialRivalLeague,
  rankLeaderboardEntries,
} from '../engine/rivalLeague';
import {
  UNIFIED_LEADERBOARD_CATEGORIES,
  UNIFIED_LEADERBOARD_COMMAND_TYPE,
  UNIFIED_LEADERBOARD_CONTRACT_VERSION,
  buildProjectionId,
  canonicalizeForHash,
  classifyLeaderboardSyncError,
  computeRetryBackoffMs,
  createOutboxEntryFromProjection,
  isValidDecimalCursor,
  parseCommandAckResponse,
  stableLeaderboardHash,
  toLeaderboardSyncCommand,
  validateGlobalCacheRecord,
  validateOutboxEntry,
  validateProjectionRecord,
} from './leaderboardContract';
import { createMemoryLeaderboardBackend } from './leaderboardStore';
import * as unifiedModule from './unifiedLeaderboard';
import {
  UnifiedLeaderboardSyncController,
  buildLocalLeaderboardProjection,
  buildUnifiedLeaderboardEntries,
} from './unifiedLeaderboard';
import type { SyncCommandInput } from './supabaseSync';

function makeOwnerState(now = 1_800_000_000_000) {
  const base = createInitialState(now);
  return {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 2, level: 2, branches: 1 },
    },
    playerProfile: {
      ...base.playerProfile!,
      displayName: 'Meridian Foundry',
      title: 'Founder',
    },
  };
}

test('unifiedLeaderboard module exports zero authoritative client score-submission functions', () => {
  for (const name of Object.keys(unifiedModule)) {
    assert.doesNotMatch(
      name,
      /(submit|upload|write|push|set|upsert)(Score|Rank|Leaderboard|Entry)/i,
      `Forbidden write export detected: ${name}`
    );
  }
});

test('local projection computes all 9 categories identically to rivalLeague and hashes deterministically', () => {
  const state = makeOwnerState(1_800_000_000_000);
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    120
  );

  const p1 = buildLocalLeaderboardProjection(state, economy, league, 'season-1', 1_800_000_900_000);
  const p2 = buildLocalLeaderboardProjection(state, economy, league, 'season-1', 1_800_000_900_000);

  assert.equal(p1.contractVersion, UNIFIED_LEADERBOARD_CONTRACT_VERSION);
  assert.equal(p1.algorithmVersion, LEADERBOARD_RANKING_ALGORITHM_VERSION);
  assert.equal(p1.id, buildProjectionId('season-1', 1, LEADERBOARD_RANKING_ALGORITHM_VERSION));
  assert.equal(p1.contentHash, p2.contentHash);
  assert.equal(p1.playerEligible, true);

  for (const category of UNIFIED_LEADERBOARD_CATEGORIES) {
    const expected = buildLeaderboardEntries(state, economy, league, category);
    const actual = p1.rankings[category];
    assert.equal(actual.length, expected.length);
    assert.deepEqual(
      actual.map((e) => ({ id: e.id, rank: e.rank, score: e.score })),
      expected.map((e) => ({ id: e.id, rank: e.rank, score: Number(e.score.toFixed(3)) }))
    );
  }

  // Canonical JSON hashing ignores object property insertion order.
  assert.equal(
    stableLeaderboardHash(JSON.stringify(canonicalizeForHash({ b: 2, a: 1 }))),
    stableLeaderboardHash(JSON.stringify(canonicalizeForHash({ a: 1, b: 2 })))
  );
});

test('outbox checkpoint envelope omits authoritative client score/rank writes and formats bv_enqueue_command', () => {
  const state = makeOwnerState();
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    100
  );
  const projection = buildLocalLeaderboardProjection(state, economy, league, 'season-1', 1_800_000_900_000);
  const entry = createOutboxEntryFromProjection(projection, 1_800_000_900_000);

  assert.equal(entry.commandType, UNIFIED_LEADERBOARD_COMMAND_TYPE);
  assert.equal('score' in entry.payload, false);
  assert.equal('rank' in entry.payload, false);
  assert.equal('rankings' in entry.payload, false);

  const cmd = toLeaderboardSyncCommand('dev-test-01', entry);
  assert.equal(cmd.deviceId, 'dev-test-01');
  assert.equal(cmd.commandId, entry.commandId);
  assert.equal(cmd.commandType, UNIFIED_LEADERBOARD_COMMAND_TYPE);
  assert.equal(cmd.schemaVersion, 1);
  assert.ok(validateOutboxEntry(entry));
  assert.ok(validateProjectionRecord(projection));
});

test('atomic store commit deduplicates matching idempotency keys and rejects conflicting payload hashes without partial writes', async () => {
  const store = createMemoryLeaderboardBackend();
  const state = makeOwnerState();
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    100
  );

  const p1 = buildLocalLeaderboardProjection(state, economy, league, 'season-1', 1_800_000_900_000);
  const e1 = createOutboxEntryFromProjection(p1, 1_800_000_900_000);

  const first = await store.commitProjectionWithOutbox(p1, e1, { deviceId: 'dev-1' });
  assert.equal(first.committed, true);
  assert.equal(first.outboxOutcome, 'enqueued');

  // Same key + same hash => idempotent duplicate, still 1 outbox row.
  const dup = await store.commitProjectionWithOutbox(p1, e1, { deviceId: 'dev-1' });
  assert.equal(dup.committed, true);
  assert.equal(dup.outboxOutcome, 'duplicate');
  assert.equal((await store.listOutbox()).length, 1);

  // Same key + different hash => atomic abort, projection & outbox remain untouched.
  const tamperedProjection = { ...p1, contentHash: 'deadbeefdeadbeef', capturedAt: 1_800_000_999_000 };
  const tamperedEntry = createOutboxEntryFromProjection(tamperedProjection, 1_800_000_999_000);
  const conflict = await store.commitProjectionWithOutbox(tamperedProjection, tamperedEntry, { deviceId: 'dev-1' });

  assert.equal(conflict.committed, false);
  assert.equal(conflict.outboxOutcome, 'conflict');
  const storedProj = await store.getLatestProjection();
  assert.equal(storedProj?.contentHash, p1.contentHash);
  assert.equal((await store.listOutbox()).length, 1);
});

test('controller survives simulated restart, flushes offline queue on reconnect with backoff, and advances int8 string cursor', async () => {
  const sharedStore = createMemoryLeaderboardBackend();
  let online = false;
  let now = 1_800_000_000_000;
  let attempts = 0;
  const sentCommands: SyncCommandInput[] = [];

  const state = makeOwnerState(now);
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    150
  );

  // Session 1: Offline — local projection saved durably and checkpoint queued.
  const c1 = new UnifiedLeaderboardSyncController({
    store: sharedStore,
    deviceId: 'dev-restart-1',
    globalEnabledOverride: true,
    isOnlineOverride: () => online,
    nowMs: () => now,
    attachBrowserListeners: false,
    transport: {
      sendCheckpointCommand: async (input) => {
        attempts += 1;
        sentCommands.push(input);
        if (attempts === 1) {
          throw new Error('Failed to fetch');
        }
        return { accepted: true, event_seq: '900719925474099312' };
      },
      fetchGlobalPage: async (category, seasonId, fetchedAt) => ({
        status: 'ready',
        source: 'remote',
        seasonId,
        category,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        totalEntries: 1,
        updatedAt: '2027-01-01T12:00:00.000Z',
        fetchedAt,
        entries: [
          {
            entryKey: 'srv-player-1',
            displayName: 'Apex Global',
            subtitle: 'Verified Operator',
            rank: 1,
            score: 540.25,
            algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
            updatedAt: '2027-01-01T12:00:00.000Z',
          },
        ],
        message: 'ok',
      }),
    },
  });

  await c1.recordLocalProjection(state, economy, league, { capturedAt: now });
  assert.equal(c1.getSnapshot().status, 'QUEUED_OFFLINE');
  assert.equal(c1.getSnapshot().pendingOutboxCount, 1);
  assert.equal(c1.getSnapshot().durableProjectionCount, 1);
  c1.dispose();

  // Session 2: Simulated browser restart reading same durable store.
  const c2 = new UnifiedLeaderboardSyncController({
    store: sharedStore,
    deviceId: 'dev-restart-1',
    globalEnabledOverride: true,
    isOnlineOverride: () => online,
    nowMs: () => now,
    attachBrowserListeners: false,
    transport: {
      sendCheckpointCommand: async (input) => {
        attempts += 1;
        sentCommands.push(input);
        if (attempts === 1) {
          throw new Error('Failed to fetch');
        }
        return { accepted: true, event_seq: '900719925474099312' };
      },
      fetchGlobalPage: async (category, seasonId, fetchedAt) => ({
        status: 'ready',
        source: 'remote',
        seasonId,
        category,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        totalEntries: 1,
        updatedAt: '2027-01-01T12:00:00.000Z',
        fetchedAt,
        entries: [
          {
            entryKey: 'srv-player-1',
            displayName: 'Apex Global',
            subtitle: 'Verified Operator',
            rank: 1,
            score: 540.25,
            algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
            updatedAt: '2027-01-01T12:00:00.000Z',
          },
        ],
        message: 'ok',
      }),
    },
  });

  await c2.init();
  assert.equal(c2.getSnapshot().pendingOutboxCount, 1);
  assert.equal(c2.getSnapshot().durableProjectionCount, 1);

  // Reconnect with transient failure => kept in outbox with backoff, NOT dropped.
  online = true;
  const firstFlush = await c2.flushOutbox();
  assert.equal(firstFlush.failed, 1);
  assert.equal(c2.getSnapshot().failedOutboxCount, 1);
  assert.equal(c2.getSnapshot().status, 'DEGRADED');

  // Immediate retry before backoff elapsed skips entry.
  const skippedFlush = await c2.flushOutbox();
  assert.equal(skippedFlush.confirmed, 0);
  assert.equal(attempts, 1);

  // After reconnect/backoff elapsed => confirms command & stores full int8 cursor string safely.
  now += computeRetryBackoffMs(1) + 100;
  await c2.handleReconnect('overall');
  assert.equal(c2.getSnapshot().confirmedOutboxCount, 1);
  assert.equal(c2.getSnapshot().failedOutboxCount, 0);
  assert.equal(c2.getSnapshot().lastCursor, '900719925474099312');
  assert.equal(isValidDecimalCursor(c2.getSnapshot().lastCursor), true);
  assert.equal(c2.getSnapshot().status, 'SYNCED');
  assert.equal(c2.getSnapshot().globalCacheSource, 'remote');
  assert.equal(c2.getSnapshot().globalPage?.entries.length, 1);

  // Go offline again => durable global cache stays readable offline!
  online = false;
  const offlineGlobal = await c2.refreshGlobal('overall');
  assert.equal(offlineGlobal?.status, 'ready');
  assert.equal(c2.getSnapshot().globalCacheSource, 'durable-cache');
  c2.dispose();
});

test('missing backend RPC (PGRST202) transitions cleanly to BACKEND_PENDING without dropping queued checkpoints', async () => {
  const store = createMemoryLeaderboardBackend();
  const state = makeOwnerState();
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    100
  );

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: 'dev-pending',
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    attachBrowserListeners: false,
    transport: {
      sendCheckpointCommand: async () => {
        throw { code: 'PGRST202', message: 'Could not find the function public.bv_enqueue_command' };
      },
      fetchGlobalPage: async (category, seasonId, fetchedAt) => ({
        status: 'backend_pending',
        source: 'local-only',
        seasonId,
        category,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        totalEntries: 0,
        updatedAt: null,
        fetchedAt,
        entries: [],
        message: 'Backend pending',
      }),
    },
  });

  await controller.recordLocalProjection(state, economy, league);
  const res = await controller.flushOutbox();
  assert.equal(res.skippedReason, 'RPC_MISSING');
  assert.equal(controller.getSnapshot().pendingOutboxCount, 1);
  assert.equal(controller.getSnapshot().status, 'BACKEND_PENDING');
  controller.dispose();
});

test('unified merge preserves provenance badges and canonical competition ranking (1, 1, 3)', () => {
  const state = makeOwnerState();
  const economy = computeEconomy(state);
  const league = createInitialRivalLeague(state.createdAt);
  const local = buildLeaderboardEntries(state, economy, league, 'overall');
  const tiedScore = Number(local[0].score.toFixed(3));

  const merged = buildUnifiedLeaderboardEntries({
    scope: 'unified',
    localEntries: local,
    globalEntries: [
      {
        entryKey: '000-tie-global',
        displayName: 'Sovereign Cloud',
        subtitle: 'Verified Global',
        rank: 1,
        score: tiedScore,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        updatedAt: '2027-01-01T12:00:00.000Z',
      },
    ],
    globalSource: 'remote',
  });

  const expectedOrder = rankLeaderboardEntries(merged.map((e) => ({ id: e.id, score: e.score })));
  assert.deepEqual(
    merged.map((e) => ({ id: e.id, rank: e.rank })),
    expectedOrder.map((e) => ({ id: e.id, rank: e.rank }))
  );
  assert.equal(merged[0].rank, 1);
  assert.equal(merged[1].rank, 1);
  assert.equal(merged[2].rank, 3);
  assert.ok(merged.some((e) => e.provenance === 'local-live'));
  assert.ok(merged.some((e) => e.provenance === 'local-ai'));
  assert.ok(merged.some((e) => e.provenance === 'global-verified'));

  const globalOnly = buildUnifiedLeaderboardEntries({
    scope: 'global',
    localEntries: local,
    globalEntries: [],
    globalSource: 'none',
  });
  assert.equal(globalOnly.length, 0);
});

test('contract parsers and error classifier handle malformed inputs and int8 cursors safely', () => {
  assert.equal(validateProjectionRecord({ schemaVersion: 99 }), null);
  assert.equal(validateOutboxEntry({ commandType: 'evil:write_score' }), null);
  assert.equal(validateGlobalCacheRecord({ schemaVersion: 1, category: 'bogus' }), null);

  assert.equal(parseCommandAckResponse({ accepted: true, event_seq: '12345678901234567890' }).eventSeq, '12345678901234567890');
  assert.equal(parseCommandAckResponse({ status: 'conflict', message: 'Hash mismatch' }).serverStatus, 'CONFLICT');

  assert.equal(classifyLeaderboardSyncError({ code: 'PGRST202', message: 'Could not find the function' }).code, 'RPC_MISSING');
  assert.equal(classifyLeaderboardSyncError({ status: 401, message: 'JWT expired' }).code, 'UNAUTHENTICATED');
  assert.equal(classifyLeaderboardSyncError({ status: 429, message: 'Too many requests' }).retryable, true);
});
