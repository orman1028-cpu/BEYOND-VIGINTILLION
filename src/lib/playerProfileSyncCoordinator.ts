import type { PlayerProfile } from '../engine/types';
import type { LeaderboardStoreBackend } from './leaderboardStore';
import type {
  PlayerAvatarUploadTransport,
  PlayerAvatarMediaRecord,
  PlayerProfileSyncQueueEntry,
  PlayerProfileSyncTransport,
  PublicProfileSyncPayload,
} from './playerProfileSync';

type ProfileSyncStore = Pick<
  LeaderboardStoreBackend,
  'getProfileMedia' | 'listProfileOutbox' | 'putProfileMedia' | 'putProfileOutboxEntry'
>;

export interface PlayerProfileSyncCoordinatorDependencies {
  store: ProfileSyncStore;
  profileTransport: PlayerProfileSyncTransport;
  avatarTransport: PlayerAvatarUploadTransport;
  getActiveOwnerUserId: () => string | null;
  onAcknowledged: (entry: PlayerProfileSyncQueueEntry, remoteRevision: number) => void | Promise<void>;
}

export type PlayerProfileSyncRunResult =
  | { outcome: 'idle' | 'synced' | 'owner-changed' }
  | { outcome: 'conflict'; entry: PlayerProfileSyncQueueEntry }
  | { outcome: 'failed'; entry: PlayerProfileSyncQueueEntry };

const ownerSyncs = new Map<string, Promise<PlayerProfileSyncRunResult>>();
const ownerHydrations = new Map<string, Promise<'hydrated' | 'empty' | 'local-dirty' | 'owner-changed'>>();

function normalizeOwnerId(ownerUserId: string | null | undefined): string {
  return ownerUserId?.trim().toLowerCase() ?? '';
}

function isLocalProfileDirtyForOwner(profile: PlayerProfile, ownerUserId: string): boolean {
  const profileOwnerId = normalizeOwnerId(profile.profileSyncOwnerUserId);
  return profile.profileUpdatedOffline === true && (!profileOwnerId || profileOwnerId === ownerUserId);
}

function getErrorMessage(error: unknown): string {
  return (error instanceof Error ? error.message : 'Profile synchronization failed.').slice(0, 240);
}

function hasOwnerScopedPath(
  path: string | null,
  ownerUserId: string,
  mediaId: string,
  mimeType: PlayerAvatarMediaRecord['mimeType']
): boolean {
  const extension = mimeType === 'image/png' ? 'png' : mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : null;
  return path !== null &&
    /^[A-Za-z0-9_-]{4,128}$/.test(mediaId) &&
    extension !== null &&
    path === `${ownerUserId}/${mediaId}.${extension}`;
}

async function saveQueueEntry(
  store: ProfileSyncStore,
  entry: PlayerProfileSyncQueueEntry
): Promise<PlayerProfileSyncQueueEntry> {
  const updated = { ...entry, updatedAt: Date.now() };
  await store.putProfileOutboxEntry(updated);
  return updated;
}

async function prepareAvatarReference(
  dependencies: PlayerProfileSyncCoordinatorDependencies,
  entry: PlayerProfileSyncQueueEntry,
  ownerUserId: string
): Promise<void> {
  const mediaId = entry.snapshot.avatarMediaId;
  if (entry.snapshot.avatarKind !== 'custom') return;
  if (!mediaId) throw new Error('Custom avatar revision is missing its media reference.');

  const record = await dependencies.store.getProfileMedia(mediaId, ownerUserId);
  if (!record || normalizeOwnerId(record.ownerUserId) !== ownerUserId || record.mediaId !== mediaId) {
    throw new Error('Custom avatar media is unavailable for this signed-in account.');
  }
  if (record.sizeBytes <= 0 || record.sizeBytes > 2 * 1024 * 1024) {
    throw new Error('Custom avatar metadata failed its size validation.');
  }

  if (record.uploadStatus === 'uploaded') {
    if (!hasOwnerScopedPath(record.remoteStoragePath, ownerUserId, mediaId, record.mimeType)) {
      throw new Error('Uploaded avatar path does not belong to the active account.');
    }
    return;
  }

  const uploaded = await dependencies.avatarTransport.uploadAvatarMedia(record, ownerUserId);
  if (!uploaded.ok) {
    const persisted = await dependencies.store.putProfileMedia({
      ...record,
      uploadStatus: 'error',
      updatedAt: Date.now(),
    });
    if (!persisted) throw new Error('Avatar upload failed and its error state could not be saved.');
    throw new Error(uploaded.message);
  }
  if (!hasOwnerScopedPath(uploaded.remoteStoragePath, ownerUserId, mediaId, record.mimeType)) {
    throw new Error('Supabase returned an invalid owner-scoped avatar path.');
  }

  const persisted = await dependencies.store.putProfileMedia({
    ...record,
    uploadStatus: 'uploaded',
    remoteStoragePath: uploaded.remoteStoragePath,
    updatedAt: Date.now(),
  });
  if (!persisted) {
    throw new Error('Uploaded avatar could not be durably recorded in profile_media.');
  }
}

async function runOwnerQueue(
  dependencies: PlayerProfileSyncCoordinatorDependencies,
  ownerUserId: string,
  initialBaseRevision: number
): Promise<PlayerProfileSyncRunResult> {
  const ownerId = normalizeOwnerId(ownerUserId);
  if (!ownerId || normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) {
    return { outcome: 'owner-changed' };
  }

  const entries = await dependencies.store.listProfileOutbox(ownerId);
  let latestAckRevision = Math.max(0, Math.floor(initialBaseRevision));
  let didSync = false;

  for (const queued of entries) {
    if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) {
      return { outcome: 'owner-changed' };
    }
    if (normalizeOwnerId(queued.ownerUserId) !== ownerId) continue;
    if (queued.status === 'SYNCED' || queued.status === 'RESOLVED') {
      latestAckRevision = Math.max(latestAckRevision, queued.remoteRevision ?? 0);
      continue;
    }
    if (queued.status === 'CONFLICT') return { outcome: 'conflict', entry: queued };

    // Once a revision has been submitted, its expected server base is immutable.
    // This preserves idempotent retry semantics after a network loss or account switch.
    const submissionBaseRevision = queued.attempts > 0
      ? queued.baseSyncedRevision
      : latestAckRevision;
    const entry: PlayerProfileSyncQueueEntry = {
      ...queued,
      baseSyncedRevision: submissionBaseRevision,
      status: 'SUBMITTED',
      attempts: queued.attempts + 1,
      updatedAt: Date.now(),
      lastError: null,
    };
    await dependencies.store.putProfileOutboxEntry(entry);

    try {
      await prepareAvatarReference(dependencies, entry, ownerId);
      if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) {
        return { outcome: 'owner-changed' };
      }

      const response = await dependencies.profileTransport.upsertProfileRevision(entry, ownerId);
      if (response.outcome === 'conflict') {
        const conflictEntry = await saveQueueEntry(dependencies.store, {
          ...entry,
          status: 'CONFLICT',
          remoteRevision: response.remoteRevision,
          remoteSnapshot: response.remoteSnapshot ?? null,
          lastError: `Server profile changed at revision ${response.remoteRevision}. Reconcile before retrying.`,
        });
        return normalizeOwnerId(dependencies.getActiveOwnerUserId()) === ownerId
          ? { outcome: 'conflict', entry: conflictEntry }
          : { outcome: 'owner-changed' };
      }
      if (response.outcome === 'rejected') {
        if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) {
          return { outcome: 'owner-changed' };
        }
        throw new Error(response.message);
      }
      if (!Number.isSafeInteger(response.remoteRevision) || response.remoteRevision <= entry.baseSyncedRevision) {
        throw new Error('Server acknowledgement did not advance the profile revision.');
      }

      // A request already accepted by Supabase remains acknowledged for its original
      // owner even if the user changed accounts while the response was in flight.
      const ownerStillActive = normalizeOwnerId(dependencies.getActiveOwnerUserId()) === ownerId;
      if (ownerStillActive) await dependencies.onAcknowledged(entry, response.remoteRevision);
      await saveQueueEntry(dependencies.store, {
        ...entry,
        status: 'SYNCED',
        remoteRevision: response.remoteRevision,
        remoteSnapshot: null,
        lastError: null,
      });
      latestAckRevision = response.remoteRevision;
      didSync = true;
      if (!ownerStillActive) return { outcome: 'owner-changed' };
    } catch (error) {
      const failedEntry = await saveQueueEntry(dependencies.store, {
        ...entry,
        status: 'FAILED',
        lastError: getErrorMessage(error),
      });
      return { outcome: 'failed', entry: failedEntry };
    }
  }

  return { outcome: didSync ? 'synced' : 'idle' };
}

export function syncPlayerProfileOutbox(
  dependencies: PlayerProfileSyncCoordinatorDependencies,
  ownerUserId: string,
  initialBaseRevision = 0
): Promise<PlayerProfileSyncRunResult> {
  const ownerId = normalizeOwnerId(ownerUserId);
  if (!ownerId) return Promise.resolve({ outcome: 'owner-changed' });
  const current = ownerSyncs.get(ownerId);
  if (current) return current;

  const run = runOwnerQueue(dependencies, ownerId, initialBaseRevision).finally(() => {
    if (ownerSyncs.get(ownerId) === run) ownerSyncs.delete(ownerId);
  });
  ownerSyncs.set(ownerId, run);
  return run;
}

export function mergeRemoteProfilePayload(
  current: PlayerProfile,
  remote: PublicProfileSyncPayload,
  remoteRevision: number,
  avatarRef?: PlayerProfile['avatarRef'],
  hasCompanyOwnership = false,
  ownerUserId?: string | null
): PlayerProfile {
  return {
    ...current,
    displayName: remote.displayName,
    customHeadline: remote.customHeadline,
    motto: remote.motto,
    location: remote.location,
    biography: remote.biography,
    expertiseTags: [...remote.expertiseTags],
    emblem: remote.emblem,
    profileVisibility: remote.profileVisibility,
    leaderboardOptIn: remote.leaderboardOptIn,
    companyPublicName: hasCompanyOwnership ? remote.companyPublicName : current.companyPublicName,
    ...(avatarRef ? { avatarRef } : {}),
    profileVersion: remote.profileVersion,
    profileSyncOwnerUserId: normalizeOwnerId(ownerUserId) || current.profileSyncOwnerUserId || null,
    lastSyncedRevision: remoteRevision,
    profileUpdatedOffline: false,
  };
}

export interface PlayerProfileOwnerIsolationDependencies {
  store: ProfileSyncStore;
  getActiveOwnerUserId: () => string | null;
  getCurrentProfile: () => PlayerProfile;
  hasCompanyOwnership: () => boolean;
  onProfileChanged: (profile: PlayerProfile) => void | Promise<void>;
}

/**
 * Prevents one signed-in account from displaying another account's local identity.
 * Restores only that owner's latest IndexedDB outbox snapshot/media; anonymous entries
 * are never read, claimed, or sent as part of an authenticated account switch.
 */
export async function isolatePlayerProfileForOwner(
  dependencies: PlayerProfileOwnerIsolationDependencies,
  ownerUserId: string | null
): Promise<'unchanged' | 'restored' | 'reset' | 'owner-changed'> {
  const ownerId = normalizeOwnerId(ownerUserId);
  if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';

  const current = dependencies.getCurrentProfile();
  const currentOwnerId = normalizeOwnerId(current.profileSyncOwnerUserId);
  if (currentOwnerId === ownerId) return 'unchanged';

  let entries: PlayerProfileSyncQueueEntry[] = [];
  if (ownerId) {
    entries = (await dependencies.store.listProfileOutbox(ownerId))
      .filter((entry) => normalizeOwnerId(entry.ownerUserId) === ownerId)
      .sort((a, b) => a.profileVersion - b.profileVersion || a.createdAt - b.createdAt || a.revisionId.localeCompare(b.revisionId));
    if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
  }

  const latest = entries.at(-1);
  let nextProfile: PlayerProfile;
  if (latest) {
    const avatarUpdatedAt = Date.now();
    let avatarRef: PlayerProfile['avatarRef'] = {
      kind: 'default',
      assetPath: '/assets/player/player-default-portrait.png',
      mediaId: null,
      crop: latest.snapshot.avatarCrop,
      mimeType: 'image/png',
      updatedAt: avatarUpdatedAt,
      uploadStatus: 'local_only',
    };
    if (latest.snapshot.avatarKind === 'custom' && latest.snapshot.avatarMediaId) {
      const media = await dependencies.store.getProfileMedia(latest.snapshot.avatarMediaId, ownerId);
      if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
      if (media && normalizeOwnerId(media.ownerUserId) === ownerId && media.mediaId === latest.snapshot.avatarMediaId) {
        avatarRef = {
          kind: 'custom',
          assetPath: '/assets/player/player-default-portrait.png',
          mediaId: media.mediaId,
          crop: latest.snapshot.avatarCrop,
          mimeType: media.mimeType,
          width: media.width,
          height: media.height,
          sizeBytes: media.sizeBytes,
          updatedAt: media.updatedAt,
          uploadStatus: media.uploadStatus,
        };
      }
    }

    const latestAcknowledgedRevision = entries.reduce((revision, entry) =>
      entry.status === 'SYNCED' || entry.status === 'RESOLVED'
        ? Math.max(revision, entry.remoteRevision ?? 0)
        : revision, 0);
    nextProfile = mergeRemoteProfilePayload(
      current,
      latest.snapshot,
      latestAcknowledgedRevision,
      avatarRef,
      dependencies.hasCompanyOwnership(),
      ownerId
    );
    nextProfile = {
      ...nextProfile,
      lastSyncedRevision: latest.status === 'SYNCED' || latest.status === 'RESOLVED'
        ? latest.remoteRevision ?? latestAcknowledgedRevision
        : latest.attempts > 0
          ? latest.baseSyncedRevision
          : latestAcknowledgedRevision,
      profileUpdatedOffline: latest.status !== 'SYNCED' && latest.status !== 'RESOLVED',
    };
  } else {
    const now = Date.now();
    nextProfile = {
      ...current,
      displayName: 'Founder',
      biography: 'Building a career through disciplined work, continuous learning, and responsible financial decisions.',
      emblem: 'briefcase',
      avatarRef: {
        kind: 'default',
        assetPath: '/assets/player/player-default-portrait.png',
        mediaId: null,
        crop: { x: 0, y: 0, zoom: 1 },
        mimeType: 'image/png',
        updatedAt: now,
        uploadStatus: 'local_only',
      },
      customHeadline: '',
      motto: '',
      location: '',
      expertiseTags: [],
      profileVisibility: 'private',
      leaderboardOptIn: false,
      companyPublicName: '',
      profileVersion: 1,
      profileSyncOwnerUserId: ownerId || null,
      lastSyncedRevision: 0,
      profileUpdatedOffline: false,
    };
  }

  if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
  await dependencies.onProfileChanged(nextProfile);
  return latest ? 'restored' : 'reset';
}

export function markProfileRevisionAcknowledged(
  current: PlayerProfile,
  entry: PlayerProfileSyncQueueEntry,
  remoteRevision: number
): PlayerProfile {
  const entryOwnerId = normalizeOwnerId(entry.ownerUserId);
  const currentOwnerId = normalizeOwnerId(current.profileSyncOwnerUserId);
  if (entryOwnerId && currentOwnerId && entryOwnerId !== currentOwnerId) return current;

  const currentVersion = current.profileVersion ?? 1;
  return {
    ...current,
    profileSyncOwnerUserId: entryOwnerId || current.profileSyncOwnerUserId || null,
    lastSyncedRevision: remoteRevision,
    profileUpdatedOffline: currentVersion > entry.profileVersion,
  };
}

function blobToDataUrl(blob: Blob, mimeType: string): Promise<string> {
  return blob.arrayBuffer().then((buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
    }
    return `data:${mimeType};base64,${btoa(binary)}`;
  });
}

export interface PlayerProfileHydrationDependencies {
  store: ProfileSyncStore;
  getActiveOwnerUserId: () => string | null;
  getCurrentProfile: () => PlayerProfile;
  hasCompanyOwnership: () => boolean;
  fetchRemoteProfile: (ownerUserId: string) => Promise<
    | { status: 'empty'; remoteRevision: 0; profileSnapshot: null }
    | { status: 'found'; remoteRevision: number; profileSnapshot: PublicProfileSyncPayload }
  >;
  downloadAvatar: (mediaId: string, ownerUserId: string) => Promise<{
    blob: Blob;
    mimeType: PlayerAvatarMediaRecord['mimeType'];
    remoteStoragePath: string;
  }>;
  onHydrated: (profile: PlayerProfile) => void | Promise<void>;
}

async function runProfileHydration(
  dependencies: PlayerProfileHydrationDependencies,
  ownerUserId: string
): Promise<'hydrated' | 'empty' | 'local-dirty' | 'owner-changed'> {
  const ownerId = normalizeOwnerId(ownerUserId);
  if (!ownerId || normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) {
    return 'owner-changed';
  }
  const initialProfile = dependencies.getCurrentProfile();
  const localProfileOwnerId = normalizeOwnerId(initialProfile.profileSyncOwnerUserId);
  if (isLocalProfileDirtyForOwner(initialProfile, ownerId)) return 'local-dirty';
  const queued = await dependencies.store.listProfileOutbox(ownerId);
  if (queued.some((entry) => entry.status !== 'SYNCED' && entry.status !== 'RESOLVED')) {
    return 'local-dirty';
  }

  const remote = await dependencies.fetchRemoteProfile(ownerId);
  if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
  if (remote.status === 'empty') {
    // A previously hydrated account must not leave its private identity visible
    // when a different account has no remote profile yet. Keep engine-owned fields.
    if (localProfileOwnerId && localProfileOwnerId !== ownerId) {
      const latestBeforeEmpty = dependencies.getCurrentProfile();
      if (
        normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId
      ) return 'owner-changed';
      if (
        isLocalProfileDirtyForOwner(latestBeforeEmpty, ownerId) ||
        latestBeforeEmpty.profileVersion !== initialProfile.profileVersion ||
        latestBeforeEmpty.updatedAt !== initialProfile.updatedAt ||
        normalizeOwnerId(latestBeforeEmpty.profileSyncOwnerUserId) !== localProfileOwnerId
      ) return 'local-dirty';
      const resetAt = Date.now();
      await dependencies.onHydrated({
        ...latestBeforeEmpty,
        displayName: 'Founder',
        biography: 'Building a career through disciplined work, continuous learning, and responsible financial decisions.',
        emblem: 'briefcase',
        avatarRef: {
          kind: 'default',
          assetPath: '/assets/player/player-default-portrait.png',
          mediaId: null,
          crop: { x: 0, y: 0, zoom: 1 },
          mimeType: 'image/png',
          updatedAt: resetAt,
          uploadStatus: 'local_only',
        },
        customHeadline: '',
        motto: '',
        location: '',
        expertiseTags: [],
        profileVisibility: 'private',
        leaderboardOptIn: false,
        companyPublicName: '',
        profileVersion: 1,
        profileSyncOwnerUserId: ownerId,
        lastSyncedRevision: 0,
        profileUpdatedOffline: false,
      });
      return 'hydrated';
    }
    return 'empty';
  }

  const currentProfile = dependencies.getCurrentProfile();
  if (
    isLocalProfileDirtyForOwner(currentProfile, ownerId) ||
    currentProfile.profileVersion !== initialProfile.profileVersion ||
    currentProfile.updatedAt !== initialProfile.updatedAt ||
    normalizeOwnerId(currentProfile.profileSyncOwnerUserId) !== localProfileOwnerId
  ) {
    return 'local-dirty';
  }

  let avatarRef: PlayerProfile['avatarRef'];
  if (remote.profileSnapshot.avatarKind === 'custom') {
    const mediaId = remote.profileSnapshot.avatarMediaId;
    if (!mediaId) throw new Error('Remote custom avatar is missing its media ID.');
    const avatar = await dependencies.downloadAvatar(mediaId, ownerId);
    if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
    const dataUrl = await blobToDataUrl(avatar.blob, avatar.mimeType);
    const now = Date.now();
    const mediaRecord: PlayerAvatarMediaRecord = {
      mediaId,
      ownerUserId: ownerId,
      mimeType: avatar.mimeType,
      dataUrl,
      width: 512,
      height: 512,
      sizeBytes: avatar.blob.size,
      crop: remote.profileSnapshot.avatarCrop,
      uploadStatus: 'uploaded',
      remoteStoragePath: avatar.remoteStoragePath,
      createdAt: now,
      updatedAt: now,
    };
    const stored = await dependencies.store.putProfileMedia(mediaRecord);
    if (!stored) throw new Error('Downloaded avatar could not be durably saved to profile_media.');
    avatarRef = {
      kind: 'custom',
      assetPath: '/assets/player/player-default-portrait.png',
      mediaId,
      crop: remote.profileSnapshot.avatarCrop,
      mimeType: avatar.mimeType,
      width: 512,
      height: 512,
      sizeBytes: avatar.blob.size,
      updatedAt: now,
      uploadStatus: 'uploaded',
    };
  } else {
    avatarRef = {
      kind: 'default',
      assetPath: '/assets/player/player-default-portrait.png',
      mediaId: null,
      crop: remote.profileSnapshot.avatarCrop,
      mimeType: 'image/png',
      updatedAt: currentProfile.updatedAt,
      uploadStatus: 'local_only',
    };
  }

  if (normalizeOwnerId(dependencies.getActiveOwnerUserId()) !== ownerId) return 'owner-changed';
  const latestProfile = dependencies.getCurrentProfile();
  if (
    isLocalProfileDirtyForOwner(latestProfile, ownerId) ||
    latestProfile.profileVersion !== initialProfile.profileVersion ||
    latestProfile.updatedAt !== initialProfile.updatedAt ||
    normalizeOwnerId(latestProfile.profileSyncOwnerUserId) !== localProfileOwnerId
  ) {
    return 'local-dirty';
  }
  await dependencies.onHydrated(
    mergeRemoteProfilePayload(
      latestProfile,
      remote.profileSnapshot,
      remote.remoteRevision,
      avatarRef,
      dependencies.hasCompanyOwnership(),
      ownerId
    )
  );
  return 'hydrated';
}

export function hydrateRemotePlayerProfile(
  dependencies: PlayerProfileHydrationDependencies,
  ownerUserId: string
): Promise<'hydrated' | 'empty' | 'local-dirty' | 'owner-changed'> {
  const ownerId = normalizeOwnerId(ownerUserId);
  if (!ownerId) return Promise.resolve('owner-changed');
  const current = ownerHydrations.get(ownerId);
  if (current) return current;

  const run = runProfileHydration(dependencies, ownerId).finally(() => {
    if (ownerHydrations.get(ownerId) === run) ownerHydrations.delete(ownerId);
  });
  ownerHydrations.set(ownerId, run);
  return run;
}
