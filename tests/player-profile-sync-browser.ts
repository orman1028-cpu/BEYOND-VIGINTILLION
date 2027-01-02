import { createInitialPlayerProfile } from '../src/engine/organization';
import type { PlayerProfile } from '../src/engine/types';
import { getLeaderboardStoreBackend } from '../src/lib/leaderboardStore';
import {
  buildProfileSyncPayload,
  type PlayerAvatarMediaRecord,
  type PlayerProfileSyncQueueEntry,
  type PublicProfileSyncPayload,
} from '../src/lib/playerProfileSync';
import {
  hydrateRemotePlayerProfile,
  markProfileRevisionAcknowledged,
  syncPlayerProfileOutbox,
} from '../src/lib/playerProfileSyncCoordinator';

type Seed = { ownerId: string; revisionId: string; mediaId: string };
type BrowserResult = { passed: boolean; details: Record<string, unknown> };

declare global {
  interface Window {
    __bvProfileSyncHarness?: {
      seedOfflineRevision: () => Promise<Seed>;
      attemptOfflineSync: (seed: Seed) => Promise<BrowserResult>;
      inspectAfterReload: (seed: Seed) => Promise<BrowserResult>;
      retryAfterReconnect: (seed: Seed) => Promise<BrowserResult>;
      verifyConflictAndHydration: (seed: Seed) => Promise<BrowserResult>;
    };
  }
}

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo=';

function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function storeOrThrow() {
  const store = await getLeaderboardStoreBackend();
  ensure(store.mode === 'indexeddb', 'Profile browser acceptance requires the durable IndexedDB backend.');
  return store;
}

function makeQueueEntry(
  ownerUserId: string,
  profileVersion: number,
  baseSyncedRevision: number,
  snapshot: PublicProfileSyncPayload
): PlayerProfileSyncQueueEntry {
  const now = Date.now();
  return {
    revisionId: crypto.randomUUID(),
    ownerUserId,
    profileVersion,
    baseSyncedRevision,
    status: 'PENDING_LOCAL',
    attempts: 0,
    createdAt: now,
    updatedAt: now,
    lastError: null,
    snapshot,
  };
}

function profileWithSnapshot(
  ownerUserId: string,
  displayName: string,
  profileVersion: number,
  avatarMediaId: string | null = null
): PlayerProfile {
  const now = Date.now();
  return {
    ...createInitialPlayerProfile(now),
    displayName,
    profileVersion,
    profileSyncOwnerUserId: ownerUserId,
    lastSyncedRevision: 0,
    profileUpdatedOffline: true,
    avatarRef: avatarMediaId
      ? {
          kind: 'custom',
          assetPath: '/assets/player/player-default-portrait.png',
          mediaId: avatarMediaId,
          crop: { x: 0, y: 0, zoom: 1 },
          mimeType: 'image/png',
          width: 2,
          height: 2,
          sizeBytes: PNG_BYTES.length,
          updatedAt: now,
          uploadStatus: 'pending_upload',
        }
      : {
          kind: 'default',
          assetPath: '/assets/player/player-default-portrait.png',
          mediaId: null,
          crop: { x: 0, y: 0, zoom: 1 },
          mimeType: 'image/png',
          updatedAt: now,
          uploadStatus: 'local_only',
        },
  };
}

async function seedOfflineRevision(): Promise<Seed> {
  const store = await storeOrThrow();
  const ownerId = crypto.randomUUID().toLowerCase();
  const mediaId = crypto.randomUUID().toLowerCase();
  const profile = profileWithSnapshot(ownerId, 'Browser Offline Profile', 2, mediaId);
  const snapshot = buildProfileSyncPayload(profile, { hasCompanyOwnership: false });
  const entry = makeQueueEntry(ownerId, profile.profileVersion ?? 2, 0, snapshot);
  const now = Date.now();
  const media: PlayerAvatarMediaRecord = {
    mediaId,
    ownerUserId: ownerId,
    mimeType: 'image/png',
    dataUrl: PNG_DATA_URL,
    width: 2,
    height: 2,
    sizeBytes: PNG_BYTES.length,
    crop: { x: 0, y: 0, zoom: 1 },
    uploadStatus: 'pending_upload',
    remoteStoragePath: null,
    createdAt: now,
    updatedAt: now,
  };
  ensure(await store.putProfileMedia(media), 'Could not commit the local avatar to IndexedDB profile_media.');
  await store.putProfileOutboxEntry(entry);
  return { ownerId, revisionId: entry.revisionId, mediaId };
}

async function attemptOfflineSync(seed: Seed): Promise<BrowserResult> {
  const store = await storeOrThrow();
  ensure(!navigator.onLine, 'The browser context must be offline for this test.');
  let profileRpcCalls = 0;
  const result = await syncPlayerProfileOutbox(
    {
      store,
      getActiveOwnerUserId: () => seed.ownerId,
      onAcknowledged: () => { throw new Error('An offline attempt must never receive an ACK.'); },
      profileTransport: {
        upsertProfileRevision: async () => {
          profileRpcCalls += 1;
          throw new Error('Profile RPC must not run before the avatar upload succeeds.');
        },
      },
      avatarTransport: {
        uploadAvatarMedia: async () => ({ ok: false, message: 'Browser is offline.' }),
      },
    },
    seed.ownerId,
    0
  );
  const entry = (await store.listProfileOutbox(seed.ownerId)).find((item) => item.revisionId === seed.revisionId);
  const media = await store.getProfileMedia(seed.mediaId, seed.ownerId);
  ensure(result.outcome === 'failed', 'Offline profile sync must fail without discarding its local revision.');
  ensure(entry?.status === 'FAILED', 'Offline retry state was not durably written.');
  ensure(media?.ownerUserId === seed.ownerId, 'Offline avatar media owner was lost.');
  ensure(profileRpcCalls === 0, 'Profile snapshot was sent while its avatar upload had failed.');
  return {
    passed: true,
    details: {
      outcome: result.outcome,
      queueStatus: entry.status,
      attempts: entry.attempts,
      avatarStatus: media.uploadStatus,
      profileRpcCalls,
      navigatorOnline: navigator.onLine,
    },
  };
}

async function inspectAfterReload(seed: Seed): Promise<BrowserResult> {
  const store = await storeOrThrow();
  const entry = (await store.listProfileOutbox(seed.ownerId)).find((item) => item.revisionId === seed.revisionId);
  const media = await store.getProfileMedia(seed.mediaId, seed.ownerId);
  ensure(entry?.status === 'FAILED', 'Profile outbox revision did not survive a page reload.');
  ensure(entry.snapshot.displayName === 'Browser Offline Profile', 'Immutable profile snapshot changed after reload.');
  ensure(media?.ownerUserId === seed.ownerId, 'Owner-scoped avatar metadata did not survive reload.');
  ensure(media.uploadStatus === 'error', 'Avatar retry state did not survive reload.');
  ensure(!JSON.stringify(entry).includes(PNG_DATA_URL), 'Avatar bytes leaked into the profile outbox.');
  return {
    passed: true,
    details: {
      queueStatus: entry.status,
      revisionId: entry.revisionId,
      ownerUserId: entry.ownerUserId,
      attempts: entry.attempts,
      avatarStatus: media.uploadStatus,
      avatarBytesInOutbox: false,
    },
  };
}

async function retryAfterReconnect(seed: Seed): Promise<BrowserResult> {
  const store = await storeOrThrow();
  ensure(navigator.onLine, 'The browser context must be online for retry acceptance.');
  const requests: Array<{ revisionId: string; base: number; snapshot: string; containsAvatarBytes: boolean }> = [];
  let uploadCalls = 0;
  let serverReceipt: { revisionId: string; base: number; snapshot: string; revision: number } | null = null;
  const ackProfile = {
    ...createInitialPlayerProfile(Date.now()),
    profileSyncOwnerUserId: seed.ownerId,
    profileVersion: 2,
    profileUpdatedOffline: true,
  };

  const dependencies = {
    store,
    getActiveOwnerUserId: () => seed.ownerId,
    avatarTransport: {
      uploadAvatarMedia: async (record: PlayerAvatarMediaRecord, ownerUserId: string) => {
        uploadCalls += 1;
        ensure(ownerUserId === seed.ownerId && record.ownerUserId === seed.ownerId, 'Avatar upload was not owner-scoped.');
        return { ok: true as const, remoteStoragePath: `${ownerUserId}/${record.mediaId}.png` };
      },
    },
    profileTransport: {
      upsertProfileRevision: async (entry: PlayerProfileSyncQueueEntry, ownerUserId: string) => {
        ensure(ownerUserId === seed.ownerId, 'Profile RPC was sent for the wrong account.');
        const media = await store.getProfileMedia(seed.mediaId, seed.ownerId);
        ensure(media?.uploadStatus === 'uploaded', 'Avatar was not marked uploaded before the profile RPC.');
        ensure(media.remoteStoragePath === `${seed.ownerId}/${seed.mediaId}.png`, 'Avatar path is not scoped to auth.uid().');
        const serialized = JSON.stringify(entry);
        const request = {
          revisionId: entry.revisionId,
          base: entry.baseSyncedRevision,
          snapshot: JSON.stringify(entry.snapshot),
          containsAvatarBytes: serialized.includes(PNG_DATA_URL),
        };
        requests.push(request);
        if (!serverReceipt) {
          serverReceipt = { ...request, revision: 1 } as { revisionId: string; base: number; snapshot: string; revision: number };
          throw new Error('Connection lost after server accepted the idempotent revision.');
        }
        ensure(
          serverReceipt.revisionId === request.revisionId &&
            serverReceipt.base === request.base &&
            serverReceipt.snapshot === request.snapshot,
          'Retry changed the revision UUID, base revision, or immutable snapshot.'
        );
        return { outcome: 'synced' as const, remoteRevision: serverReceipt.revision };
      },
    },
    onAcknowledged: (entry: PlayerProfileSyncQueueEntry, revision: number) => {
      Object.assign(ackProfile, markProfileRevisionAcknowledged(ackProfile, entry, revision));
    },
  };

  const firstAttempt = await syncPlayerProfileOutbox(dependencies, seed.ownerId, 0);
  const secondAttempt = await syncPlayerProfileOutbox(dependencies, seed.ownerId, 0);
  const persisted = (await store.listProfileOutbox(seed.ownerId)).find((item) => item.revisionId === seed.revisionId);
  const media = await store.getProfileMedia(seed.mediaId, seed.ownerId);
  ensure(firstAttempt.outcome === 'failed', 'The lost response should persist as a retryable failure.');
  ensure(secondAttempt.outcome === 'synced', 'Idempotent retry did not receive its server ACK.');
  ensure(requests.length === 2, 'Expected two attempts against the same profile revision.');
  ensure(requests[0].revisionId === requests[1].revisionId, 'Retry changed revision UUID.');
  ensure(requests[0].base === requests[1].base && requests[0].base === 0, 'Retry changed its expected server base.');
  ensure(requests[0].snapshot === requests[1].snapshot, 'Retry changed the immutable snapshot.');
  ensure(!requests[0].containsAvatarBytes && !requests[1].containsAvatarBytes, 'Avatar binary data leaked into the RPC payload.');
  ensure(persisted?.status === 'SYNCED' && persisted.remoteRevision === 1, 'Only the server ACK may mark the queue SYNCED.');
  ensure(ackProfile.lastSyncedRevision === 1 && ackProfile.profileSyncOwnerUserId === seed.ownerId, 'Server ACK did not advance the active owner revision.');
  ensure(media?.uploadStatus === 'uploaded' && media.remoteStoragePath === `${seed.ownerId}/${seed.mediaId}.png`, 'Uploaded avatar metadata was not durably recorded.');
  return {
    passed: true,
    details: {
      firstAttempt: firstAttempt.outcome,
      retry: secondAttempt.outcome,
      revisionId: requests[0].revisionId,
      baseSyncedRevision: requests[0].base,
      retryPayloadIdentical: requests[0].snapshot === requests[1].snapshot,
      uploadCalls,
      avatarCommittedBeforeRpc: true,
      avatarBytesInRpc: false,
      serverRevision: persisted.remoteRevision,
      ackRevision: ackProfile.lastSyncedRevision,
    },
  };
}

async function verifyConflictAndHydration(seed: Seed): Promise<BrowserResult> {
  const store = await storeOrThrow();
  const conflictProfile = profileWithSnapshot(seed.ownerId, 'Conflicting local edit', 3);
  const conflictSnapshot = buildProfileSyncPayload(conflictProfile);
  const laterProfile = profileWithSnapshot(seed.ownerId, 'Later local edit', 4);
  const laterSnapshot = buildProfileSyncPayload(laterProfile);
  const conflictEntry = makeQueueEntry(seed.ownerId, 3, 1, conflictSnapshot);
  const laterEntry = makeQueueEntry(seed.ownerId, 4, 1, laterSnapshot);
  await store.putProfileOutboxEntry(conflictEntry);
  await store.putProfileOutboxEntry(laterEntry);
  const conflictRemoteSnapshot = { ...conflictSnapshot, displayName: 'Remote winner', profileVersion: 12 };
  let conflictRpcCalls = 0;
  const conflict = await syncPlayerProfileOutbox(
    {
      store,
      getActiveOwnerUserId: () => seed.ownerId,
      avatarTransport: { uploadAvatarMedia: async () => ({ ok: false, message: 'No avatar expected.' }) },
      profileTransport: {
        upsertProfileRevision: async () => {
          conflictRpcCalls += 1;
          return { outcome: 'conflict' as const, remoteRevision: 2, remoteSnapshot: conflictRemoteSnapshot };
        },
      },
      onAcknowledged: () => { throw new Error('A conflict must never be acknowledged as synced.'); },
    },
    seed.ownerId,
    1
  );
  const queue = await store.listProfileOutbox(seed.ownerId);
  const storedConflict = queue.find((item) => item.revisionId === conflictEntry.revisionId);
  const storedLater = queue.find((item) => item.revisionId === laterEntry.revisionId);
  ensure(conflict.outcome === 'conflict', 'Stale revision did not produce a conflict.');
  ensure(storedConflict?.status === 'CONFLICT' && storedConflict.remoteRevision === 2, 'Remote conflict revision was not persisted.');
  ensure(storedConflict.remoteSnapshot?.displayName === 'Remote winner', 'Remote conflict snapshot was not persisted.');
  ensure(storedLater?.status === 'PENDING_LOCAL' && conflictRpcCalls === 1, 'A newer revision was sent past an unresolved conflict.');

  const remoteOwner = crypto.randomUUID().toLowerCase();
  const remoteMediaId = crypto.randomUUID().toLowerCase();
  const remoteProfile = profileWithSnapshot(remoteOwner, 'Cross-device Restored Player', 7, remoteMediaId);
  const hydrationSnapshot = buildProfileSyncPayload(remoteProfile, { hasCompanyOwnership: true });
  let hydrated: PlayerProfile = {
    ...createInitialPlayerProfile(101),
    profileSyncOwnerUserId: remoteOwner,
    lastSyncedRevision: 0,
    profileUpdatedOffline: false,
    title: 'Engine-authoritative career title',
    createdAt: 101,
    updatedAt: 202,
  };
  let mediaSavedBeforeApply = false;
  const hydration = await hydrateRemotePlayerProfile(
    {
      store,
      getActiveOwnerUserId: () => remoteOwner,
      getCurrentProfile: () => hydrated,
      hasCompanyOwnership: () => true,
      fetchRemoteProfile: async () => ({ status: 'found', remoteRevision: 7, profileSnapshot: hydrationSnapshot }),
      downloadAvatar: async (mediaId, ownerUserId) => ({
        blob: new Blob([PNG_BYTES], { type: 'image/png' }),
        mimeType: 'image/png',
        remoteStoragePath: `${ownerUserId}/${mediaId}.png`,
      }),
      onHydrated: async (nextProfile) => {
        const localMedia = await store.getProfileMedia(remoteMediaId, remoteOwner);
        mediaSavedBeforeApply = Boolean(localMedia && localMedia.ownerUserId === remoteOwner);
        hydrated = nextProfile;
      },
    },
    remoteOwner
  );
  ensure(hydration === 'hydrated', 'Cross-device remote profile did not hydrate.');
  ensure(hydrated.displayName === 'Cross-device Restored Player', 'Remote public profile fields were not restored.');
  ensure(hydrated.lastSyncedRevision === 7, 'Hydration did not persist the authoritative server revision.');
  ensure(hydrated.title === 'Engine-authoritative career title', 'Remote hydration replaced the engine career title.');
  ensure(hydrated.createdAt === 101 && hydrated.updatedAt === 202, 'Remote hydration replaced engine timestamps.');
  ensure(hydrated.avatarRef?.mediaId === remoteMediaId && mediaSavedBeforeApply, 'Avatar was rendered before its private bytes were persisted locally.');

  let dirtyFetchCalls = 0;
  const dirtyResult = await hydrateRemotePlayerProfile(
    {
      store,
      getActiveOwnerUserId: () => remoteOwner,
      getCurrentProfile: () => ({ ...hydrated, profileUpdatedOffline: true, profileVersion: 8 }),
      hasCompanyOwnership: () => true,
      fetchRemoteProfile: async () => {
        dirtyFetchCalls += 1;
        return { status: 'found', remoteRevision: 8, profileSnapshot: hydrationSnapshot };
      },
      downloadAvatar: async () => { throw new Error('A dirty local profile must not download over itself.'); },
      onHydrated: () => { throw new Error('Local dirty profile must not be overwritten.'); },
    },
    remoteOwner
  );
  ensure(dirtyResult === 'local-dirty' && dirtyFetchCalls === 0, 'Hydration overwrote or fetched across a local dirty edit.');

  return {
    passed: true,
    details: {
      conflictStoppedQueue: true,
      conflictRemoteRevision: 2,
      laterRevisionState: storedLater.status,
      hydration: 'hydrated',
      remoteRevision: hydrated.lastSyncedRevision,
      avatarPersistedBeforeApply: mediaSavedBeforeApply,
      engineTitlePreserved: true,
      engineTimestampsPreserved: true,
      dirtyEditPreserved: dirtyResult === 'local-dirty',
    },
  };
}

window.__bvProfileSyncHarness = {
  seedOfflineRevision,
  attemptOfflineSync,
  inspectAfterReload,
  retryAfterReconnect,
  verifyConflictAndHydration,
};
