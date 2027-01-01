import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  generateUuidV4,
  getOrCreateLeaderboardDeviceUuid,
  isValidDecimalCursor,
  isValidUuid,
  parseCommandAckResponse,
  parseCommandReceiptResponse,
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
import type { GlobalLeaderboardPage } from './globalLeaderboard';
import type { SyncCommandInput, SyncDeviceInput } from './supabaseSync';

const ACCOUNT_A = '11111111-1111-4111-8111-111111111111';
const ACCOUNT_B = '22222222-2222-4222-8222-222222222222';
const DEVICE_UUID = '33333333-3333-4333-8333-333333333333';

function makeOwnerState(now = 1_800_000_000_000, units = 2) {
  const base = createInitialState(now);
  return {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: units, level: 2, branches: 1 },
    },
    playerProfile: {
      ...base.playerProfile!,
      displayName: 'Meridian Foundry',
      title: 'Founder',
    },
  };
}

function makeGlobalReadyPage(
  category: GlobalLeaderboardPage['category'],
  seasonId: string,
  fetchedAt: number,
  score = 540.25,
  entryKey = 'srv-player-1',
  displayName = 'Apex Global'
): GlobalLeaderboardPage {
  return {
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
        entryKey,
        displayName,
        subtitle: 'Verified Operator',
        rank: 1,
        score,
        algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
        updatedAt: '2027-01-01T12:00:00.000Z',
      },
    ],
    message: 'ok',
  };
}

test('module security: zero client score writes & strictly UUID device/command contracts with dot command_type', () => {
  for (const name of Object.keys(unifiedModule)) {
    assert.doesNotMatch(
      name,
      /(submit|upload|write|push|set|upsert)(Score|Rank|Leaderboard|Entry)/i,
      `Forbidden write export detected: ${name}`
    );
  }

  assert.equal(UNIFIED_LEADERBOARD_COMMAND_TYPE, 'leaderboard.projection_checkpoint');

  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  const d1 = getOrCreateLeaderboardDeviceUuid(storage);
  const d2 = getOrCreateLeaderboardDeviceUuid(storage);
  assert.equal(isValidUuid(d1), true);
  assert.equal(d1, d2);

  const state = makeOwnerState();
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    100
  );
  const projection = buildLocalLeaderboardProjection(state, economy, league, 'season-1', 1_800_000_900_000);
  const entry = createOutboxEntryFromProjection(projection, {
    nowMs: 1_800_000_900_000,
    ownerUserId: ACCOUNT_A,
    revision: 1,
  });

  assert.equal(isValidUuid(entry.commandId), true);
  assert.equal(entry.commandType, 'leaderboard.projection_checkpoint');
  assert.equal('score' in entry.payload, false);
  assert.equal('rank' in entry.payload, false);
  assert.equal('rankings' in entry.payload, false);

  const cmd = toLeaderboardSyncCommand(DEVICE_UUID, entry);
  assert.equal(cmd.deviceId, DEVICE_UUID);
  assert.equal(cmd.commandId, entry.commandId);
  assert.equal(cmd.commandType, 'leaderboard.projection_checkpoint');
  assert.equal(cmd.schemaVersion, 2);

  assert.throws(() => toLeaderboardSyncCommand('not-a-uuid', entry));
  assert.ok(validateOutboxEntry(entry));
  assert.ok(validateProjectionRecord(projection));
});

test('memory fallback is explicitly labeled memory-volatile (never durable)', () => {
  const store = createMemoryLeaderboardBackend();
  assert.equal(store.mode, 'memory-volatile');
  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
  });
  assert.equal(controller.getSnapshot().storageMode, 'memory-volatile');
  assert.equal(controller.getSnapshot().storageDurable, false);
  controller.dispose();
});

test('all 9 categories compute identically to rivalLeague and canonical competition ranking (1, 1, 3) holds', () => {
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

  for (const category of UNIFIED_LEADERBOARD_CATEGORIES) {
    const expected = buildLeaderboardEntries(state, economy, league, category);
    const actual = p1.rankings[category];
    assert.equal(actual.length, expected.length);
    assert.deepEqual(
      actual.map((e) => ({ id: e.id, rank: e.rank, score: e.score })),
      expected.map((e) => ({ id: e.id, rank: e.rank, score: Number(e.score.toFixed(3)) }))
    );

    const tiedScore = Number(expected[0].score.toFixed(3));
    const merged = buildUnifiedLeaderboardEntries({
      localEntries: expected,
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
    const order = rankLeaderboardEntries(merged.map((e) => ({ id: e.id, score: e.score })));
    assert.deepEqual(
      merged.map((e) => ({ id: e.id, rank: e.rank })),
      order.map((e) => ({ id: e.id, rank: e.rank }))
    );
    assert.equal(merged[0].rank, 1);
    assert.equal(merged[1].rank, 1);
    assert.equal(merged[2].rank, 3);
    assert.ok(merged.some((e) => e.provenance === 'local-live'));
    assert.ok(merged.some((e) => e.provenance === 'local-ai'));
    assert.ok(merged.some((e) => e.provenance === 'global-verified'));
  }

  assert.equal(
    stableLeaderboardHash(JSON.stringify(canonicalizeForHash({ b: 2, a: 1 }))),
    stableLeaderboardHash(JSON.stringify(canonicalizeForHash({ a: 1, b: 2 })))
  );
});

test('Acceptance #1, #3, #4, #10: startup auto-flush, device registration before enqueue, received=>SUBMITTED, receipt=>CONFIRMED, offline/online & PWA restart', async () => {
  const sharedStore = createMemoryLeaderboardBackend();
  let online = false;
  let now = 1_800_000_000_000;
  const callOrder: string[] = [];
  const registeredDevices: SyncDeviceInput[] = [];
  const sentCommands: SyncCommandInput[] = [];

  const state = makeOwnerState(now);
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    150
  );

  // Acceptance #2: Opened offline => local projection updated and stored, checkpoint queued.
  const c1 = new UnifiedLeaderboardSyncController({
    store: sharedStore,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => online,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async (input) => {
        callOrder.push('registerDevice');
        registeredDevices.push(input);
        return { ok: true };
      },
      sendCheckpointCommand: async (input) => {
        callOrder.push('sendCheckpointCommand');
        sentCommands.push(input);
        return { status: 'received', accepted: true };
      },
      fetchGlobalPage: async (cat, sid, at) => makeGlobalReadyPage(cat, sid, at),
    },
  });

  await c1.start();
  await c1.recordLocalProjection(state, economy, league, { capturedAt: now });
  assert.equal(c1.getSnapshot().status, 'QUEUED_OFFLINE');
  assert.equal(c1.getSnapshot().pendingOutboxCount, 1);
  assert.equal(c1.getSnapshot().savedProjectionCount, 1);
  c1.dispose();

  // Acceptance #1 & #4: App reopened online with old queued outbox => automatic flush on start()!
  online = true;
  let receiptPolls = 0;
  const c2 = new UnifiedLeaderboardSyncController({
    store: sharedStore,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => online,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async (input) => {
        callOrder.push('registerDevice');
        registeredDevices.push(input);
        return { ok: true };
      },
      sendCheckpointCommand: async (input) => {
        callOrder.push('sendCheckpointCommand');
        sentCommands.push(input);
        // Acceptance #10: `received` MUST map to SUBMITTED, NOT CONFIRMED!
        return { status: 'received', accepted: true };
      },
      fetchGlobalPage: async (cat, sid, at) => makeGlobalReadyPage(cat, sid, at),
      fetchCommandReceipts: async (commandIds) => {
        receiptPolls += 1;
        if (receiptPolls === 1) {
          return []; // Server replay not completed yet.
        }
        return [
          {
            commandId: commandIds[0],
            processingStatus: 'confirmed',
            event_seq: '900719925474099312',
            processedAt: now + 5000,
          },
        ];
      },
    },
  });

  await c2.start();
  // Device registration MUST occur BEFORE enqueue command!
  assert.deepEqual(callOrder, ['registerDevice', 'sendCheckpointCommand']);
  assert.equal(registeredDevices[0].deviceId, DEVICE_UUID);
  assert.equal(isValidUuid(sentCommands[0].deviceId), true);
  assert.equal(isValidUuid(sentCommands[0].commandId), true);
  assert.equal(sentCommands[0].commandType, 'leaderboard.projection_checkpoint');

  // Status is SUBMITTED (NOT CONFIRMED) and lastSyncedAt is STILL null!
  assert.equal(c2.getSnapshot().submittedOutboxCount, 1);
  assert.equal(c2.getSnapshot().confirmedOutboxCount, 0);
  assert.equal(c2.getSnapshot().lastSyncedAt, null);
  assert.notEqual(c2.getSnapshot().lastSubmittedAt, null);
  assert.equal(c2.getSnapshot().status, 'SUBMITTED');

  // Next automatic resume check receives replay confirmation receipt => CONFIRMED + int8 cursor!
  now += 5000;
  await c2.requestAutoSync('pageshow', { ignoreBackoff: true });
  assert.equal(c2.getSnapshot().confirmedOutboxCount, 1);
  assert.equal(c2.getSnapshot().submittedOutboxCount, 0);
  assert.equal(c2.getSnapshot().lastCursor, '900719925474099312');
  assert.equal(isValidDecimalCursor(c2.getSnapshot().lastCursor), true);
  assert.notEqual(c2.getSnapshot().lastSyncedAt, null);
  assert.equal(c2.getSnapshot().status, 'SYNCED');
  c2.dispose();
});

test('Acceptance #5, #6: backend unavailable (RPC_MISSING) recovers automatically & transient retries preserve identical commandId/payload', async () => {
  const store = createMemoryLeaderboardBackend();
  let backendDeployed = false;
  let transientFailOnce = true;
  let now = 1_800_000_000_000;
  const attempts: SyncCommandInput[] = [];

  const state = makeOwnerState(now);
  const economy = computeEconomy(state);
  const league = advanceRivalLeague(
    createInitialRivalLeague(state.createdAt),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    100
  );

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async (input) => {
        attempts.push(JSON.parse(JSON.stringify(input)) as SyncCommandInput);
        if (!backendDeployed) {
          throw { code: 'PGRST202', message: 'Could not find the function public.bv_enqueue_command' };
        }
        if (transientFailOnce) {
          transientFailOnce = false;
          throw new Error('Failed to fetch');
        }
        return { status: 'confirmed', accepted: true, event_seq: '42' };
      },
      fetchGlobalPage: async (cat, sid, at) =>
        backendDeployed
          ? makeGlobalReadyPage(cat, sid, at)
          : {
              status: 'backend_pending',
              source: 'local-only',
              seasonId: sid,
              category: cat,
              algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
              totalEntries: 0,
              updatedAt: null,
              fetchedAt: at,
              entries: [],
              message: 'Backend pending',
            },
    },
  });

  await controller.start();
  await controller.recordLocalProjection(state, economy, league, { capturedAt: now });
  await controller.requestAutoSync('startup', { ignoreBackoff: true });

  assert.equal(controller.getSnapshot().status, 'BACKEND_PENDING');
  assert.equal(controller.getSnapshot().pendingOutboxCount, 1);

  // Backend recovers later => automatic page visibility recovery flushes cleanly with NO click.
  backendDeployed = true;
  await controller.requestAutoSync('visibilitychange', { ignoreBackoff: true });
  // Transient network failure keeps entry in FAILED with backoff.
  assert.equal(controller.getSnapshot().failedOutboxCount, 1);
  assert.equal(controller.getSnapshot().status, 'DEGRADED');

  // After backoff expires, scheduled retry sends EXACT SAME commandId and payload!
  now += computeRetryBackoffMs(1) + 50;
  await controller.requestAutoSync('scheduled_retry');
  assert.equal(controller.getSnapshot().confirmedOutboxCount, 1);
  assert.equal(controller.getSnapshot().status, 'SYNCED');
  assert.equal(attempts[0].commandId, attempts[1].commandId);
  assert.equal(attempts[1].commandId, attempts[2].commandId);
  assert.deepEqual(attempts[1].payload, attempts[2].payload);
  controller.dispose();
});

test('Acceptance #7: repeated recordLocalProjection calls inside the same 15m bucket update projection without false idempotency conflicts', async () => {
  const store = createMemoryLeaderboardBackend();
  let now = 1_800_000_900_000;
  const league = advanceRivalLeague(
    createInitialRivalLeague(now - 900_000),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    120
  );

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: false,
    isOnlineOverride: () => false,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
  });

  const s1 = makeOwnerState(now, 1);
  const s2 = makeOwnerState(now + 10_000, 3);
  const s3 = makeOwnerState(now + 20_000, 6);

  const r1 = await controller.recordLocalProjection(s1, computeEconomy(s1), league, { capturedAt: now });
  const r2 = await controller.recordLocalProjection(s2, computeEconomy(s2), league, { capturedAt: now + 10_000 });
  const r3 = await controller.recordLocalProjection(s3, computeEconomy(s3), league, { capturedAt: now + 20_000 });

  assert.equal(r1.projectionStored, true);
  assert.equal(r2.projectionStored, true);
  assert.equal(r3.projectionStored, true);
  assert.equal(r1.outboxOutcome, 'enqueued');
  assert.equal(r2.outboxOutcome, 'enqueued');
  assert.equal(r3.outboxOutcome, 'enqueued');

  // Repeating identical projection content deduplicates cleanly without conflict.
  const r3Dup = await controller.recordLocalProjection(s3, computeEconomy(s3), league, {
    capturedAt: now + 25_000,
  });
  assert.equal(r3Dup.projectionStored, true);
  assert.equal(r3Dup.outboxOutcome, 'duplicate');

  // Latest projection timestamp is saved; 3 distinct immutable revisioned checkpoints exist in outbox.
  const latest = await store.getLatestProjection();
  assert.equal(latest?.capturedAt, now + 25_000);
  const outbox = await store.listOutbox(ACCOUNT_A);
  assert.equal(outbox.length, 3);
  assert.deepEqual(
    outbox.map((e) => e.revision),
    [1, 2, 3]
  );
  assert.equal(new Set(outbox.map((e) => e.commandId)).size, 3);
  assert.equal(new Set(outbox.map((e) => e.idempotencyKey)).size, 3);
  assert.equal(controller.getSnapshot().conflictOutboxCount, 0);

  // Direct store tamper on an existing idempotency key STILL aborts atomically.
  const existing = outbox[0];
  const tamperResult = await store.commitProjectionWithOutbox(
    r1.projection,
    { ...existing, payloadHash: 'deadbeefdeadbeef' },
    {}
  );
  assert.equal(tamperResult.committed, false);
  assert.equal(tamperResult.outboxOutcome, 'conflict');
  controller.dispose();
});

test('Acceptance #8: Hard Empire Reset clears local projections ONLY and preserves outbox, global cache, device UUID, and sync metadata', async () => {
  const store = createMemoryLeaderboardBackend();
  const now = 1_800_000_900_000;
  const state = makeOwnerState(now);
  const league = advanceRivalLeague(
    createInitialRivalLeague(now - 900_000),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    120
  );

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async () => ({ status: 'received', accepted: true }),
      fetchGlobalPage: async (cat, sid, at) => makeGlobalReadyPage(cat, sid, at),
    },
  });

  await controller.start();
  await controller.recordLocalProjection(state, computeEconomy(state), league, { capturedAt: now });
  await controller.requestAutoSync('global_refresh', { forceGlobal: true });

  // Also ensure we have a pending entry in addition to submitted.
  const s2 = makeOwnerState(now + 1000, 5);
  await store.commitProjectionWithOutbox(
    buildLocalLeaderboardProjection(s2, computeEconomy(s2), league, 'season-1', now + 1000),
    createOutboxEntryFromProjection(
      buildLocalLeaderboardProjection(s2, computeEconomy(s2), league, 'season-1', now + 1000),
      { nowMs: now + 1000, ownerUserId: ACCOUNT_A, revision: 2 }
    ),
    {}
  );

  const resetRes = await controller.resetLocalProjections();
  assert.equal(resetRes.committed, true);
  assert.equal(resetRes.resetGeneration, 1);
  assert.equal(resetRes.preservedOutboxCount, 2);
  assert.equal((await store.listProjections()).length, 0);
  assert.equal((await store.listOutbox(ACCOUNT_A)).length, 2);
  assert.ok(await store.getGlobalCache('season-1:overall'));
  assert.equal((await store.getSyncState()).deviceId, DEVICE_UUID);
  controller.dispose();
});

test('Acceptance #9: strict account isolation — Account A commands never transmit under Account B or unauthenticated session', async () => {
  const store = createMemoryLeaderboardBackend();
  const sent: Array<{ activeOwner: string | null; command: SyncCommandInput }> = [];
  let currentObservedOwner: string | null = ACCOUNT_A;

  const now = 1_800_000_900_000;
  const state = makeOwnerState(now);
  const league = advanceRivalLeague(
    createInitialRivalLeague(now - 900_000),
    LEADERBOARD_HISTORY_INTERVAL_SECONDS,
    120
  );

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => false,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async (input) => {
        sent.push({ activeOwner: currentObservedOwner, command: input });
        return { status: 'confirmed', accepted: true, event_seq: '77' };
      },
      fetchGlobalPage: async (cat, sid, at) => makeGlobalReadyPage(cat, sid, at),
    },
  });

  await controller.start();
  await controller.recordLocalProjection(state, computeEconomy(state), league, { capturedAt: now });
  assert.equal(controller.getSnapshot().pendingOutboxCount, 1);

  // Switch to Account B and go online => Account A's queue MUST NOT be transmitted!
  const onlineController = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: null,
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    nowMs: () => now,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async (input) => {
        sent.push({ activeOwner: currentObservedOwner, command: input });
        return { status: 'confirmed', accepted: true, event_seq: '77' };
      },
      fetchGlobalPage: async (cat, sid, at) => makeGlobalReadyPage(cat, sid, at),
    },
  });
  controller.dispose();

  // Unauthenticated session sends nothing and keeps Account A isolated.
  currentObservedOwner = null;
  await onlineController.start();
  assert.equal(sent.length, 0);
  assert.equal(onlineController.getSnapshot().otherAccountQueuedCount, 1);

  // Sign in as Account B => still sends ZERO commands belonging to Account A.
  currentObservedOwner = ACCOUNT_B;
  await onlineController.setAuthSession({ userId: ACCOUNT_B });
  assert.equal(sent.length, 0);
  assert.equal(onlineController.getSnapshot().otherAccountQueuedCount, 1);

  // Sign back in as Account A => pending command resumes automatically!
  currentObservedOwner = ACCOUNT_A;
  await onlineController.setAuthSession({ userId: ACCOUNT_A });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].activeOwner, ACCOUNT_A);
  assert.equal(onlineController.getSnapshot().confirmedOutboxCount, 1);
  assert.equal(onlineController.getSnapshot().otherAccountQueuedCount, 0);
  onlineController.dispose();
});

test('Acceptance #11: ACK parser, receipt parser, and global cache validator fail closed on null, empty, unknown, or mismatched duplicate payloads', () => {
  // Null / non-object / empty / unknown status => MALFORMED
  assert.equal(parseCommandAckResponse(null).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse(undefined).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse('ok').outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse({}).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse({ status: 'mystery_status' }).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse({ accepted: true }).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse({ status: 'received', accepted: false }).outcome, 'MALFORMED');
  assert.equal(parseCommandAckResponse({ status: 'received', event_seq: 'not-a-number' }).outcome, 'MALFORMED');

  // received / accepted => SUBMITTED (shouldAdvanceSyncedAt = false)
  const received = parseCommandAckResponse({ status: 'received' });
  assert.equal(received.outcome, 'SUBMITTED');
  assert.equal(received.shouldAdvanceSyncedAt, false);
  const accepted = parseCommandAckResponse({ status: 'accepted', event_seq: '100' });
  assert.equal(accepted.outcome, 'SUBMITTED');
  assert.equal(accepted.shouldAdvanceSyncedAt, false);

  // duplicate requires matching payloadHash proof!
  assert.equal(parseCommandAckResponse({ status: 'duplicate' }, 'abcd1234').outcome, 'MALFORMED');
  assert.equal(
    parseCommandAckResponse({ status: 'duplicate', payloadHash: '99999999' }, 'abcd1234').outcome,
    'CONFLICT'
  );
  const dupOkPending = parseCommandAckResponse(
    { status: 'duplicate', payloadHash: 'abcd1234' },
    'abcd1234'
  );
  assert.equal(dupOkPending.outcome, 'SUBMITTED');
  assert.equal(dupOkPending.duplicateHashVerified, true);
  assert.equal(dupOkPending.shouldAdvanceSyncedAt, false);

  const dupOkConfirmed = parseCommandAckResponse(
    { status: 'duplicate', payloadHash: 'abcd1234', processingStatus: 'confirmed' },
    'abcd1234'
  );
  assert.equal(dupOkConfirmed.outcome, 'CONFIRMED');
  assert.equal(dupOkConfirmed.shouldAdvanceSyncedAt, true);

  // confirmed => CONFIRMED (shouldAdvanceSyncedAt = true)
  const confirmed = parseCommandAckResponse({ status: 'confirmed', event_seq: '12345678901234567890' });
  assert.equal(confirmed.outcome, 'CONFIRMED');
  assert.equal(confirmed.shouldAdvanceSyncedAt, true);
  assert.equal(confirmed.eventSeq, '12345678901234567890');

  // Receipt parser fail-closed
  assert.equal(parseCommandReceiptResponse(null), null);
  assert.equal(parseCommandReceiptResponse({ commandId: 'bad-id', status: 'confirmed' }), null);
  assert.equal(parseCommandReceiptResponse({ commandId: generateUuidV4(), status: 'bogus' }), null);
  assert.equal(
    parseCommandReceiptResponse({ commandId: generateUuidV4(), processingStatus: 'confirmed' })?.outcome,
    'CONFIRMED'
  );

  // Global cache validator rejects ENTIRE record if ANY single row is malformed!
  assert.equal(
    validateGlobalCacheRecord({
      schemaVersion: 2,
      cacheKey: 'season-1:overall',
      seasonId: 'season-1',
      category: 'overall',
      algorithmVersion: 'empire-power-v1',
      totalEntries: 2,
      updatedAt: '2027-01-01T00:00:00.000Z',
      fetchedAt: 1000,
      expiresAt: 2000,
      entries: [
        { entryKey: 'ok', displayName: 'Valid Corp', subtitle: 'Founder', rank: 1, score: 500, algorithmVersion: 'empire-power-v1', updatedAt: null },
        { entryKey: 'bad', displayName: 'Evil Corp', subtitle: 'Founder', rank: 2, score: 5000, algorithmVersion: 'empire-power-v1', updatedAt: null },
      ],
    }),
    null
  );

  assert.equal(validateProjectionRecord({ schemaVersion: 99 }), null);
  assert.equal(validateOutboxEntry({ commandType: 'evil:write_score' }), null);
  assert.equal(classifyLeaderboardSyncError({ code: 'PGRST202', message: 'Could not find the function' }).code, 'RPC_MISSING');
  assert.equal(classifyLeaderboardSyncError({ status: 401, message: 'JWT expired' }).code, 'UNAUTHENTICATED');
  assert.equal(classifyLeaderboardSyncError({ name: 'QuotaExceededError', message: 'Quota exceeded' }).code, 'STORAGE_QUOTA_EXCEEDED');
});

test('Acceptance #12: global ranking updates automatically via invalidation/refresh and preserves last valid cache on failure', async () => {
  const store = createMemoryLeaderboardBackend();
  let version = 1;
  let shouldFail = false;

  const controller = new UnifiedLeaderboardSyncController({
    store,
    deviceId: DEVICE_UUID,
    initialOwnerUserId: ACCOUNT_A,
    globalEnabledOverride: true,
    isOnlineOverride: () => true,
    attachBrowserListeners: false,
    enableBackgroundTimers: false,
    transport: {
      registerDevice: async () => ({ ok: true }),
      sendCheckpointCommand: async () => ({ status: 'confirmed', accepted: true }),
      fetchGlobalPage: async (cat, sid, at) => {
        if (shouldFail) {
          return {
            status: 'error',
            source: 'local-only',
            seasonId: sid,
            category: cat,
            algorithmVersion: LEADERBOARD_RANKING_ALGORITHM_VERSION,
            totalEntries: 0,
            updatedAt: null,
            fetchedAt: at,
            entries: [],
            message: 'Malformed global payload rejected.',
          };
        }
        return makeGlobalReadyPage(
          cat,
          sid,
          at,
          version === 1 ? 400 : 888,
          `srv-${version}`,
          version === 1 ? 'Alpha Corp' : 'Omega Corp'
        );
      },
    },
  });

  await controller.start();
  assert.equal(controller.getSnapshot().globalPage?.entries[0].displayName, 'Alpha Corp');
  assert.equal(controller.getSnapshot().globalCacheSource, 'remote');

  // Server updates rankings => invalidation triggers automatic refresh!
  version = 2;
  controller.notifyGlobalInvalidation('overall');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(controller.getSnapshot().globalPage?.entries[0].displayName, 'Omega Corp');
  assert.equal(controller.getSnapshot().globalPage?.entries[0].score, 888);

  // Subsequent malformed/failed refresh MUST preserve last valid cached page (Omega Corp)!
  shouldFail = true;
  await controller.requestAutoSync('global_refresh', { forceGlobal: true });
  assert.equal(controller.getSnapshot().globalPage?.entries[0].displayName, 'Omega Corp');
  assert.equal(controller.getSnapshot().globalCacheSource, 'durable-cache');
  controller.dispose();
});

test('Acceptance #13: LeaderboardView has zero manual Sync button, zero handleManualSync, and zero separated mode switchers', () => {
  const source = readFileSync(new URL('../components/LeaderboardView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /handleManualSync/);
  assert.doesNotMatch(source, /SCOPE_OPTIONS/);
  assert.doesNotMatch(source, /UnifiedLeaderboardScope/);
  assert.doesNotMatch(source, /setScope\(/);
  assert.doesNotMatch(source, /RefreshCw/);
  assert.doesNotMatch(source, />\s*Sync\s*</);
  assert.doesNotMatch(source, /aria-label="Leaderboard scope"/);
  assert.doesNotMatch(source, /aria-label="Scope"/);
});
