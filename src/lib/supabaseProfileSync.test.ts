import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialState } from '../engine/gameEngine';
import { normalizePlayerProfile, updatePlayerProfile } from '../engine/organization';
import type { PlayerProfile } from '../engine/types';
import { createMemoryLeaderboardBackend } from './leaderboardStore';
import {
  PLAYER_PROFILE_AVATAR_BUCKET,
  buildAvatarStoragePath,
  buildProfileSyncPayload,
  createPlayerProfileSyncCoordinator,
  extractRemoteProfileRevisionResult,
  isOwnerScopedAvatarPath,
  markProfileSyncedAfterAck,
  mergeRemoteProfileFields,
  resolveAvatarMimeFromPathOrMetadata,
  validateProfileSyncQueueEntry,
  type PlayerAvatarMediaRecord,
  type PlayerProfileSyncQueueEntry,
} from './playerProfileSync';
import {
  createSupabasePlayerProfileSyncTransport,
  type SupabaseProfileStorageBucket,
} from './supabaseProfileSyncTransport';
import { resetOnlineFailSafeState } from './onlineRuntime';

const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const TINY_PNG_DATA_URL = `data:image/png;base64,${Buffer.from(TINY_PNG_BYTES).toString('base64')}`;

const USER_ALPHA = '11111111-1111-4111-8111-111111111111';
const USER_BETA = '22222222-2222-4222-8222-222222222222';
const REV_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REV_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const REV_3 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MEDIA_1 = 'avatar-11111111-1111-4111-8111-111111111111';

function makeAvatarRecord(ownerUserId: string | null, mediaId = MEDIA_1): PlayerAvatarMediaRecord {
  return {
    mediaId,
    ownerUserId,
    mimeType: 'image/png',
    dataUrl: TINY_PNG_DATA_URL,
    width: 512,
    height: 512,
    sizeBytes: TINY_PNG_BYTES.byteLength,
    crop: { x: 0, y: 0, zoom: 1 },
    uploadStatus: 'pending_upload',
    remoteStoragePath: null,
    createdAt: 1000,
    updatedAt: 1000,
  };
}

function makeQueueEntry(params: {
  revisionId: string;
  ownerUserId: string | null;
  profileVersion: number;
  baseSyncedRevision?: number;
  displayName?: string;
  avatarKind?: 'default' | 'custom';
  avatarMediaId?: string | null;
  createdAt?: number;
}): PlayerProfileSyncQueueEntry {
  const baseState = createInitialState(1000);
  const updated = updatePlayerProfile(
    baseState,
    {
      displayName: params.displayName ?? 'Ari Pratama',
      customHeadline: 'Civilization Architect',
      motto: 'Precision over hype',
      location: 'Jakarta',
      biography: 'Deterministic accounting specialist.',
      expertiseTags: ['Accounting', 'Macro'],
      profileVisibility: 'private',
      leaderboardOptIn: false,
      avatarRef: params.avatarKind === 'custom'
        ? {
            kind: 'custom',
            assetPath: '/assets/player/player-default-portrait.png',
            mediaId: params.avatarMediaId ?? MEDIA_1,
            crop: { x: 0, y: 0, zoom: 1.2 },
            mimeType: 'image/png',
            width: 512,
            height: 512,
            sizeBytes: TINY_PNG_BYTES.byteLength,
            updatedAt: 1000,
            uploadStatus: 'pending_upload',
          }
        : undefined,
    },
    1000 + params.profileVersion
  );
  const profile = updated.playerProfile!;
  return {
    revisionId: params.revisionId,
    ownerUserId: params.ownerUserId,
    profileVersion: params.profileVersion,
    baseSyncedRevision: params.baseSyncedRevision ?? 0,
    status: 'PENDING_LOCAL',
    attempts: 0,
    createdAt: params.createdAt ?? 1000 + params.profileVersion,
    updatedAt: params.createdAt ?? 1000 + params.profileVersion,
    lastError: null,
    lastErrorCode: null,
    remoteRevision: null,
    remoteSnapshot: null,
    snapshot: buildProfileSyncPayload(profile, { hasCompanyOwnership: false }),
  };
}

function makeFakeStorageBucket(
  uploads: Array<{ path: string; contentType?: string }>,
  options: { failUpload?: boolean; downloadedBytes?: Uint8Array; downloadedType?: string } = {}
): SupabaseProfileStorageBucket {
  return {
    async upload(path, _body, uploadOpts) {
      if (options.failUpload) {
        return { data: null, error: { message: 'Storage unavailable', statusCode: 503 } };
      }
      uploads.push({ path, contentType: uploadOpts?.contentType });
      return { data: { path }, error: null };
    },
    async download() {
      if (!options.downloadedBytes) {
        return { data: null, error: { message: 'Not found', statusCode: 404 } };
      }
      return {
        data: new Blob([options.downloadedBytes.slice().buffer as ArrayBuffer], {
          type: options.downloadedType ?? 'image/png',
        }),
        error: null,
      };
    },
  };
}

test('1. Offline save persists profile_outbox entry across reload simulation', async () => {
  const store = createMemoryLeaderboardBackend();
  const entry = makeQueueEntry({
    revisionId: REV_1,
    ownerUserId: USER_ALPHA,
    profileVersion: 2,
    displayName: 'Offline Player',
  });
  await store.putProfileOutboxEntry(entry);

  // Simulated reload reads directly from durable store without losing queued metadata.
  const reloaded = await store.listProfileOutbox(USER_ALPHA);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].revisionId, REV_1);
  assert.equal(reloaded[0].status, 'PENDING_LOCAL');
  assert.equal(reloaded[0].snapshot.displayName, 'Offline Player');
  assert.equal(reloaded[0].baseSyncedRevision, 0);
});

test('2. Authenticated save receives first server revision and advances lastSyncedRevision ONLY on synced ACK', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  const entry = makeQueueEntry({ revisionId: REV_1, ownerUserId: USER_ALPHA, profileVersion: 2 });
  await store.putProfileOutboxEntry(entry);

  // Non-synced ACK ('accepted' / 'ok') MUST fail closed and never mark SYNCED.
  assert.equal(extractRemoteProfileRevisionResult({ status: 'accepted', remote_revision: 1 }).outcome, 'rejected');
  assert.equal(extractRemoteProfileRevisionResult({ status: 'ok', remote_revision: 1 }).outcome, 'rejected');
  assert.equal(extractRemoteProfileRevisionResult({ status: 'synced' }).outcome, 'rejected');

  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async () => ({ data: { status: 'synced', remote_revision: 1 }, error: null }),
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });
  const res = await coordinator.flushForOwner({
    ownerUserId: USER_ALPHA,
    getCurrentOwnerUserId: () => USER_ALPHA,
  });

  assert.equal(res.status, 'synced');
  assert.equal(res.syncedCount, 1);
  assert.equal(res.lastSyncedRevision, 1);
  const outboxAfter = await store.listProfileOutbox(USER_ALPHA);
  assert.equal(outboxAfter[0].status, 'SYNCED');
  assert.equal(outboxAfter[0].remoteRevision, 1);

  const localProfile = normalizePlayerProfile(createInitialState(1000).playerProfile, 1000);
  const dirtyProfile = { ...localProfile, profileVersion: 2, lastSyncedRevision: 0, profileUpdatedOffline: true };
  const acked = markProfileSyncedAfterAck(dirtyProfile, res.lastSyncedRevision!, res.ackedProfileVersion!, 2000);
  assert.equal(acked.lastSyncedRevision, 1);
  assert.equal(acked.profileUpdatedOffline, false);
});

test('3. Retry uses exact same revisionId UUID and payload for idempotency', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  const entry = makeQueueEntry({ revisionId: REV_1, ownerUserId: USER_ALPHA, profileVersion: 2, displayName: 'Idempotent User' });
  await store.putProfileOutboxEntry(entry);

  const seenCalls: Array<{ revisionId: unknown; baseRev: unknown; displayName: unknown }> = [];
  let attempt = 0;
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async (_fn, params) => {
      attempt += 1;
      const snap = params.p_snapshot as { displayName?: string };
      seenCalls.push({
        revisionId: params.p_revision_id,
        baseRev: params.p_base_synced_revision,
        displayName: snap.displayName,
      });
      if (attempt === 1) return { data: null, error: { message: 'Temporary timeout' } };
      return { data: { status: 'synced', remote_revision: 1 }, error: null };
    },
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });

  const first = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(first.status, 'failed');

  const second = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(second.status, 'synced');
  assert.equal(seenCalls.length, 2);
  assert.equal(seenCalls[0].revisionId, REV_1);
  assert.equal(seenCalls[1].revisionId, REV_1);
  assert.equal(seenCalls[0].baseRev, 0);
  assert.equal(seenCalls[1].baseRev, 0);
  assert.equal(seenCalls[0].displayName, 'Idempotent User');
  assert.equal(seenCalls[1].displayName, 'Idempotent User');
});

test('4. Stale revision returns conflict without overwriting remote profile and halts subsequent revisions', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_1, ownerUserId: USER_ALPHA, profileVersion: 2, baseSyncedRevision: 1, displayName: 'Local V2' }));
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_2, ownerUserId: USER_ALPHA, profileVersion: 3, baseSyncedRevision: 1, displayName: 'Local V3' }));

  const rpcCalls: string[] = [];
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async (_fn, params) => {
      rpcCalls.push(String(params.p_revision_id));
      return {
        data: {
          status: 'conflict',
          remote_revision: 4,
          remote_snapshot: { displayName: 'Server Device B', customHeadline: 'Remote Headline' },
        },
        error: null,
      };
    },
  });

  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });
  const res = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });

  assert.equal(res.status, 'conflict');
  assert.deepEqual(rpcCalls, [REV_1]); // REV_2 MUST NOT be sent!
  assert.equal(res.conflictEntry?.remoteRevision, 4);
  assert.equal(res.conflictEntry?.remoteSnapshot?.displayName, 'Server Device B');

  const stored = await store.listProfileOutbox(USER_ALPHA);
  assert.equal(stored.find((e) => e.revisionId === REV_1)?.status, 'CONFLICT');
  assert.equal(stored.find((e) => e.revisionId === REV_2)?.status, 'PENDING_LOCAL');

  // Subsequent flush remains halted until conflict is reconciled.
  const resAgain = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(resAgain.status, 'conflict');
  assert.deepEqual(rpcCalls, [REV_1]);
});

test('5. Two accounts cannot read, flush, or mutate each other profiles or avatar objects', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_1, ownerUserId: USER_ALPHA, profileVersion: 2 }));
  await store.putProfileMedia(makeAvatarRecord(USER_ALPHA, MEDIA_1));

  let rpcCalls = 0;
  const uploads: Array<{ path: string; contentType?: string }> = [];
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_BETA,
    rpcCaller: async () => {
      rpcCalls += 1;
      return { data: { status: 'synced', remote_revision: 1 }, error: null };
    },
    storageBucket: makeFakeStorageBucket(uploads),
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport, avatarTransport: transport });

  // Beta sees zero entries belonging to Alpha.
  assert.equal((await store.listProfileOutbox(USER_BETA)).length, 0);
  const crossFlush = await coordinator.flushForOwner({
    ownerUserId: USER_ALPHA,
    getCurrentOwnerUserId: () => USER_BETA,
  });
  assert.equal(crossFlush.status, 'owner_mismatch');
  assert.equal(rpcCalls, 0);

  // Direct transport call with mismatched owner is rejected before RPC/Storage.
  const crossUpload = await transport.uploadAvatarMedia(makeAvatarRecord(USER_ALPHA, MEDIA_1), USER_BETA);
  assert.equal(crossUpload.ok, false);
  assert.equal(uploads.length, 0);

  const crossDownload = await transport.downloadAvatarMedia!(`${USER_ALPHA}/${MEDIA_1}.png`, USER_BETA);
  assert.equal(crossDownload.ok, false);
  assert.equal(isOwnerScopedAvatarPath(`${USER_ALPHA}/${MEDIA_1}.png`, USER_BETA), false);
  assert.equal(isOwnerScopedAvatarPath(`../${USER_BETA}/${MEDIA_1}.png`, USER_BETA), false);
});

test('6. Anonymous queue entries are NEVER claimed or sent automatically', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_1, ownerUserId: null, profileVersion: 2 }));

  let rpcCalls = 0;
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async () => {
      rpcCalls += 1;
      return { data: { status: 'synced', remote_revision: 1 }, error: null };
    },
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });

  const anonFlush = await coordinator.flushForOwner({ ownerUserId: null, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(anonFlush.status, 'anonymous_local_only');

  const alphaFlush = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(alphaFlush.status, 'idle');
  assert.equal(rpcCalls, 0);

  const stillAnon = await store.listProfileOutbox(null);
  assert.equal(stillAnon.length, 1);
  assert.equal(stillAnon[0].ownerUserId, null);
  assert.equal(stillAnon[0].status, 'PENDING_LOCAL');
});

test('7. Avatar upload uses owner-scoped private path and persists uploaded status BEFORE RPC', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileMedia(makeAvatarRecord(USER_ALPHA, MEDIA_1));
  await store.putProfileOutboxEntry(
    makeQueueEntry({
      revisionId: REV_1,
      ownerUserId: USER_ALPHA,
      profileVersion: 2,
      avatarKind: 'custom',
      avatarMediaId: MEDIA_1,
    })
  );

  const callOrder: string[] = [];
  const uploads: Array<{ path: string; contentType?: string }> = [];
  const expectedPath = buildAvatarStoragePath(USER_ALPHA, MEDIA_1, 'image/png');
  assert.equal(expectedPath, `${USER_ALPHA}/${MEDIA_1}.png`);

  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    storageBucket: {
      async upload(path, _body, opts) {
        callOrder.push(`upload:${path}`);
        uploads.push({ path, contentType: opts?.contentType });
        return { data: { path }, error: null };
      },
      async download() {
        return { data: null, error: { message: 'unused' } };
      },
    },
    rpcCaller: async (_fn, params) => {
      const mediaNow = await store.getProfileMedia(MEDIA_1);
      assert.equal(mediaNow?.uploadStatus, 'uploaded');
      assert.equal(mediaNow?.remoteStoragePath, expectedPath);
      const serialized = JSON.stringify(params);
      assert.equal(/data:image\//i.test(serialized), false); // NEVER send bytes to RPC!
      callOrder.push(`rpc:${String((params.p_snapshot as { avatarStoragePath?: string }).avatarStoragePath)}`);
      return { data: { status: 'synced', remote_revision: 1 }, error: null };
    },
  });

  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport, avatarTransport: transport });
  const res = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });

  assert.equal(res.status, 'synced');
  assert.deepEqual(callOrder, [`upload:${expectedPath}`, `rpc:${expectedPath}`]);
  assert.equal(uploads[0].contentType, 'image/png');
});

test('8. Failed avatar upload prevents sending profile snapshot referencing that avatar', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileMedia(makeAvatarRecord(USER_ALPHA, MEDIA_1));
  await store.putProfileOutboxEntry(
    makeQueueEntry({
      revisionId: REV_1,
      ownerUserId: USER_ALPHA,
      profileVersion: 2,
      avatarKind: 'custom',
      avatarMediaId: MEDIA_1,
    })
  );

  let rpcCalls = 0;
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    storageBucket: makeFakeStorageBucket([], { failUpload: true }),
    rpcCaller: async () => {
      rpcCalls += 1;
      return { data: { status: 'synced', remote_revision: 1 }, error: null };
    },
  });

  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport, avatarTransport: transport });
  const res = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });

  assert.equal(res.status, 'failed');
  assert.equal(rpcCalls, 0);
  const media = await store.getProfileMedia(MEDIA_1);
  assert.equal(media?.uploadStatus, 'error');
  assert.equal(media?.remoteStoragePath, null);
  const queued = await store.listProfileOutbox(USER_ALPHA);
  assert.equal(queued[0].status, 'FAILED');
});

test('9. New local profile edit made while older revision is in flight is NEVER lost', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_1, ownerUserId: USER_ALPHA, profileVersion: 2, displayName: 'Edit V2' }));

  let localProfile: PlayerProfile = {
    ...normalizePlayerProfile(createInitialState(1000).playerProfile, 1000),
    displayName: 'Edit V2',
    profileVersion: 2,
    lastSyncedRevision: 0,
    profileUpdatedOffline: true,
  };

  const baseRevsSeen: number[] = [];
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async (_fn, params) => {
      baseRevsSeen.push(Number(params.p_base_synced_revision));
      if (params.p_revision_id === REV_1) {
        // Simulate player editing profile to V3 while REV_1 RPC is in flight!
        localProfile = { ...localProfile, displayName: 'Edit V3', profileVersion: 3, profileUpdatedOffline: true };
        await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_2, ownerUserId: USER_ALPHA, profileVersion: 3, baseSyncedRevision: 0, displayName: 'Edit V3' }));
        return { data: { status: 'synced', remote_revision: 1 }, error: null };
      }
      return { data: { status: 'synced', remote_revision: 2 }, error: null };
    },
  });

  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });
  const firstFlush = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });
  assert.equal(firstFlush.status, 'synced');
  assert.equal(firstFlush.ackedProfileVersion, 2);

  // Applying ACK from V2 MUST keep profileUpdatedOffline = true because local is already V3!
  localProfile = markProfileSyncedAfterAck(localProfile, firstFlush.lastSyncedRevision!, firstFlush.ackedProfileVersion!, 2000);
  assert.equal(localProfile.lastSyncedRevision, 1);
  assert.equal(localProfile.profileUpdatedOffline, true);

  // Next flush chains REV_2 onto server rev 1.
  const secondFlush = await coordinator.flushForOwner({
    ownerUserId: USER_ALPHA,
    getCurrentOwnerUserId: () => USER_ALPHA,
    initialLastSyncedRevision: localProfile.lastSyncedRevision,
  });
  assert.equal(secondFlush.status, 'synced');
  assert.equal(secondFlush.lastSyncedRevision, 2);
  assert.deepEqual(baseRevsSeen, [0, 1]);
});

test('10. Remote hydration protects dirty edits and engine-authoritative fields while persisting private avatar', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  const remoteAvatarPath = `${USER_ALPHA}/${MEDIA_1}.png`;
  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    storageBucket: makeFakeStorageBucket([], { downloadedBytes: TINY_PNG_BYTES, downloadedType: 'image/png' }),
    rpcCaller: async () => ({
      data: {
        owner_user_id: USER_ALPHA,
        remote_revision: 5,
        updated_at: 5000,
        snapshot: {
          displayName: 'Cross Device Name',
          customHeadline: 'Global Builder',
          title: 'FAKE HACKED TITLE', // MUST be stripped/ignored!
          avatarKind: 'custom',
          avatarMediaId: MEDIA_1,
          avatarStoragePath: remoteAvatarPath,
          avatarCrop: { x: 10, y: -10, zoom: 1.5 },
        },
      },
      error: null,
    }),
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport, avatarTransport: transport });

  const baseProfile = {
    ...normalizePlayerProfile(createInitialState(1000).playerProfile, 1000),
    title: 'Senior Employee',
    createdAt: 1000,
    profileVersion: 1,
    lastSyncedRevision: 1,
    profileUpdatedOffline: false,
  };

  // Dirty local profile MUST NOT be overwritten by remote hydration.
  const skipped = await coordinator.hydrateForOwner({
    ownerUserId: USER_ALPHA,
    getCurrentOwnerUserId: () => USER_ALPHA,
    localProfile: { ...baseProfile, profileVersion: 2, profileUpdatedOffline: true },
    hasCompanyOwnership: false,
  });
  assert.equal(skipped.status, 'conflict');

  // Clean local profile hydrates allowed fields & downloads private avatar into profile_media BEFORE returning!
  const hydrated = await coordinator.hydrateForOwner({
    ownerUserId: USER_ALPHA,
    getCurrentOwnerUserId: () => USER_ALPHA,
    localProfile: baseProfile,
    hasCompanyOwnership: false,
  });
  assert.equal(hydrated.status, 'hydrated');
  assert.ok(hydrated.remoteRecord);
  const storedMedia = await store.getProfileMedia(MEDIA_1);
  assert.equal(storedMedia?.ownerUserId, USER_ALPHA);
  assert.equal(storedMedia?.uploadStatus, 'uploaded');
  assert.equal(storedMedia?.remoteStoragePath, remoteAvatarPath);

  const merged = mergeRemoteProfileFields(baseProfile, hydrated.remoteRecord!, {
    hasCompanyOwnership: false,
    hydratedAvatarRef: hydrated.hydratedAvatarRef,
  });
  assert.equal(merged.applied, true);
  assert.equal(merged.profile.displayName, 'Cross Device Name');
  assert.equal(merged.profile.customHeadline, 'Global Builder');
  assert.equal(merged.profile.title, 'Senior Employee'); // Engine-owned title untouched!
  assert.equal(merged.profile.createdAt, 1000); // Engine-owned timestamp untouched!
  assert.equal(merged.profile.lastSyncedRevision, 5);
  assert.equal(merged.profile.avatarRef?.kind, 'custom');
  assert.equal(merged.profile.avatarRef?.mediaId, MEDIA_1);

  // Verify safe MIME validation rejects SVG/HTML.
  assert.equal(resolveAvatarMimeFromPathOrMetadata(`${USER_ALPHA}/${MEDIA_1}.svg`, 'image/svg+xml'), null);
  assert.equal(resolveAvatarMimeFromPathOrMetadata(`${USER_ALPHA}/${MEDIA_1}.png`, 'application/octet-stream'), 'image/png');
});

test('11. Network loss after local commit retains queue entry and rejects raw image bytes in snapshot', async () => {
  resetOnlineFailSafeState();
  const store = createMemoryLeaderboardBackend();
  await store.putProfileOutboxEntry(makeQueueEntry({ revisionId: REV_3, ownerUserId: USER_ALPHA, profileVersion: 2 }));

  const transport = createSupabasePlayerProfileSyncTransport({
    config: { enabled: true, upsertRpcName: 'test_upsert_profile', readRpcName: 'test_read_profile', avatarBucket: PLAYER_PROFILE_AVATAR_BUCKET },
    getAuthenticatedUserId: async () => USER_ALPHA,
    rpcCaller: async () => {
      throw new Error('Failed to fetch');
    },
  });
  const coordinator = createPlayerProfileSyncCoordinator({ store, syncTransport: transport });
  const res = await coordinator.flushForOwner({ ownerUserId: USER_ALPHA, getCurrentOwnerUserId: () => USER_ALPHA });

  assert.equal(res.status, 'failed');
  const retained = await store.listProfileOutbox(USER_ALPHA);
  assert.equal(retained.length, 1);
  assert.equal(retained[0].revisionId, REV_3);
  assert.equal(retained[0].status, 'FAILED');
  assert.equal(retained[0].attempts, 1);

  // Snapshot validator strictly rejects raw base64 image data inside profile_outbox.
  assert.equal(
    validateProfileSyncQueueEntry({
      ...retained[0],
      snapshot: { ...retained[0].snapshot, biography: TINY_PNG_DATA_URL },
    }),
    null
  );

  // Confirm App.tsx wires activeOwnerUserId to every PersonalProfileView & ExecutiveProfileView.
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  const matches = appSrc.match(/activeOwnerUserId=\{activeAuthUserId\}/g) ?? [];
  assert.equal(matches.length, 4);
});
