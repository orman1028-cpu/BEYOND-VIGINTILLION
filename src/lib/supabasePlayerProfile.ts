import type { Json } from './database.types';
import type {
  PlayerAvatarMediaRecord,
  PlayerAvatarUploadTransport,
  PlayerProfileSyncQueueEntry,
  PlayerProfileSyncTransport,
  PublicProfileSyncPayload,
} from './playerProfileSync';
import { validateAvatarFileMeta } from './playerProfileSync';
import { getSupabaseClient } from './supabaseClient';
import { reportSupabaseBackendError } from './serverStatus';
import { runStrictRuntimeOnlineCall } from './onlineRuntime';

export const PLAYER_PROFILE_AVATAR_BUCKET = 'bv-private-profile-avatars';
const PROFILE_SYNC_SERVICE_ID = 'supabase_sync';

export type RemotePlayerProfile =
  | {
      status: 'empty';
      remoteRevision: 0;
      profileSnapshot: null;
    }
  | {
      status: 'found';
      remoteRevision: number;
      profileSnapshot: PublicProfileSyncPayload;
    };

function normalizeOwnerId(ownerUserId: string): string {
  return ownerUserId.trim().toLowerCase();
}

async function assertActiveSessionOwner(
  ownerUserId: string
): Promise<{ client: ReturnType<typeof getSupabaseClient>; userId: string }> {
  const expectedUserId = normalizeOwnerId(ownerUserId);
  if (!expectedUserId) {
    throw new Error('A signed-in account is required for cloud profile sync.');
  }

  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;

  const activeUserId = data.session?.user.id?.trim().toLowerCase() ?? '';
  if (!activeUserId) {
    throw new Error('Sign in before synchronizing the player profile.');
  }
  if (activeUserId !== expectedUserId) {
    throw new Error('Profile sync owner does not match the active signed-in account.');
  }

  return { client, userId: activeUserId };
}

function parseServerRevision(value: unknown): number {
  const raw =
    typeof value === 'string' && /^[0-9]+$/.test(value)
      ? Number(value)
      : typeof value === 'number'
        ? value
        : Number.NaN;
  if (!Number.isSafeInteger(raw) || raw < 0) {
    throw new Error('Supabase returned an invalid or unsafe profile revision.');
  }
  return raw;
}

export function buildPrivateProfileAvatarObjectPath(
  ownerUserId: string,
  mediaId: string,
  mimeType: string
): string {
  const owner = normalizeOwnerId(ownerUserId);
  const safeMediaId = mediaId.trim();
  const extension =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/jpeg'
        ? 'jpg'
        : mimeType === 'image/webp'
          ? 'webp'
          : null;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(owner)) {
    throw new Error('Invalid profile avatar owner ID.');
  }
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(safeMediaId) || !extension) {
    throw new Error('Invalid profile avatar media reference.');
  }

  return owner + '/' + safeMediaId + '.' + extension;
}

export function isProfileAvatarByteSignatureValid(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === 'image/png') {
    return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e &&
      bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  }
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 &&
      bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  }
  return false;
}

function decodeAvatarDataUrl(record: PlayerAvatarMediaRecord): Blob {
  const validation = validateAvatarFileMeta({
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
  });
  if (!validation.ok) throw new Error(validation.message);

  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]*={0,2})$/i.exec(
    record.dataUrl
  );
  if (!match || match[1].toLowerCase() !== validation.mimeType) {
    throw new Error('Profile avatar data URL does not match its declared image type.');
  }

  let binary: string;
  try {
    binary = atob(match[2]);
  } catch {
    throw new Error('Profile avatar data is not valid base64.');
  }
  if (binary.length !== record.sizeBytes || binary.length > 2 * 1024 * 1024) {
    throw new Error('Profile avatar byte length does not match the validated file size.');
  }

  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  if (!isProfileAvatarByteSignatureValid(bytes, validation.mimeType)) {
    throw new Error('Profile avatar bytes do not match the declared PNG, JPEG, or WebP format.');
  }
  return new Blob([buffer], { type: validation.mimeType });
}

function isProfileSnapshot(value: unknown): value is PublicProfileSyncPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  const crop = p.avatarCrop;
  if (!crop || typeof crop !== 'object' || Array.isArray(crop)) return false;
  const c = crop as Record<string, unknown>;

  return (
    typeof p.displayName === 'string' &&
    typeof p.customHeadline === 'string' &&
    typeof p.motto === 'string' &&
    typeof p.location === 'string' &&
    typeof p.biography === 'string' &&
    Array.isArray(p.expertiseTags) &&
    p.expertiseTags.every((tag) => typeof tag === 'string') &&
    typeof p.emblem === 'string' &&
    (p.profileVisibility === 'private' || p.profileVisibility === 'public') &&
    typeof p.leaderboardOptIn === 'boolean' &&
    typeof p.companyPublicName === 'string' &&
    (p.avatarKind === 'default' || p.avatarKind === 'custom') &&
    (p.avatarMediaId === null || typeof p.avatarMediaId === 'string') &&
    typeof c.x === 'number' &&
    typeof c.y === 'number' &&
    typeof c.zoom === 'number' &&
    Number.isSafeInteger(p.profileVersion) &&
    (p.profileVersion as number) >= 1
  );
}

function asJson(value: PublicProfileSyncPayload): Json {
  return {
    displayName: value.displayName,
    customHeadline: value.customHeadline,
    motto: value.motto,
    location: value.location,
    biography: value.biography,
    expertiseTags: [...value.expertiseTags],
    emblem: value.emblem,
    profileVisibility: value.profileVisibility,
    leaderboardOptIn: value.leaderboardOptIn,
    companyPublicName: value.companyPublicName,
    avatarKind: value.avatarKind,
    avatarMediaId: value.avatarMediaId,
    avatarCrop: {
      x: value.avatarCrop.x,
      y: value.avatarCrop.y,
      zoom: value.avatarCrop.zoom,
    },
    profileVersion: value.profileVersion,
  };
}

function parseUpsertResponse(
  raw: unknown
):
  | { outcome: 'synced'; remoteRevision: number }
  | { outcome: 'conflict'; remoteRevision: number; remoteSnapshot?: Partial<PublicProfileSyncPayload> }
  | { outcome: 'rejected'; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { outcome: 'rejected', message: 'Supabase returned an empty profile sync response.' };
  }

  const value = raw as Record<string, unknown>;
  let remoteRevision: number;
  try {
    remoteRevision = parseServerRevision(value.remoteRevisionText ?? value.remoteRevision);
  } catch (error) {
    return {
      outcome: 'rejected',
      message: error instanceof Error ? error.message : 'Invalid profile revision returned by Supabase.',
    };
  }

  if (value.status === 'synced') {
    return { outcome: 'synced', remoteRevision };
  }

  if (value.status === 'conflict') {
    const remoteSnapshot = isProfileSnapshot(value.remoteSnapshot)
      ? value.remoteSnapshot
      : undefined;
    return {
      outcome: 'conflict',
      remoteRevision,
      ...(remoteSnapshot ? { remoteSnapshot } : {}),
    };
  }

  return {
    outcome: 'rejected',
    message:
      typeof value.message === 'string'
        ? value.message.slice(0, 240)
        : 'Supabase rejected the player profile revision.',
  };
}

export function createSupabasePlayerProfileSyncTransport(): PlayerProfileSyncTransport {
  return {
    async upsertProfileRevision(
      entry: PlayerProfileSyncQueueEntry,
      ownerUserId: string
    ) {
      const expectedOwner = normalizeOwnerId(ownerUserId);
      if (!entry.ownerUserId || normalizeOwnerId(entry.ownerUserId) !== expectedOwner) {
        return {
          outcome: 'rejected',
          message: 'Queued profile revision is not owned by the active account.',
        };
      }
      if (
        !Number.isSafeInteger(entry.baseSyncedRevision) ||
        entry.baseSyncedRevision < 0 ||
        !Number.isSafeInteger(entry.profileVersion) ||
        entry.profileVersion < 1 ||
        entry.snapshot.profileVersion !== entry.profileVersion
      ) {
        return {
          outcome: 'rejected',
          message: 'Queued profile revision metadata is inconsistent.',
        };
      }

      const result = await runStrictRuntimeOnlineCall({
        serviceId: PROFILE_SYNC_SERVICE_ID,
        onRemoteError: (error) => reportSupabaseBackendError(error),
        remoteCall: async () => {
          const { client } = await assertActiveSessionOwner(expectedOwner);
          const { data, error } = await client.rpc('bv_upsert_player_profile', {
            p_revision_id: entry.revisionId,
            p_expected_revision: entry.baseSyncedRevision,
            p_snapshot: asJson(entry.snapshot),
          });
          if (error) throw error;
          return data;
        },
      });

      return parseUpsertResponse(result);
    },
  };
}

export function createSupabasePlayerAvatarUploadTransport(): PlayerAvatarUploadTransport {
  return {
    async uploadAvatarMedia(
      record: PlayerAvatarMediaRecord,
      ownerUserId: string
    ) {
      try {
        const expectedOwner = normalizeOwnerId(ownerUserId);
        if (!record.ownerUserId || normalizeOwnerId(record.ownerUserId) !== expectedOwner) {
          return {
            ok: false as const,
            message: 'Custom portrait is not owned by the active signed-in account.',
          };
        }

        const objectPath = buildPrivateProfileAvatarObjectPath(
          expectedOwner,
          record.mediaId,
          record.mimeType
        );
        const blob = decodeAvatarDataUrl(record);

        await runStrictRuntimeOnlineCall({
          serviceId: PROFILE_SYNC_SERVICE_ID,
          onRemoteError: (error) => reportSupabaseBackendError(error),
          remoteCall: async () => {
            const { client } = await assertActiveSessionOwner(expectedOwner);
            const { error } = await client.storage
              .from(PLAYER_PROFILE_AVATAR_BUCKET)
              .upload(objectPath, blob, {
                cacheControl: '3600',
                contentType: record.mimeType,
                upsert: true,
              });
            if (error) throw error;
          },
        });

        return { ok: true as const, remoteStoragePath: objectPath };
      } catch (error) {
        return {
          ok: false as const,
          message: error instanceof Error ? error.message.slice(0, 240) : 'Avatar upload failed.',
        };
      }
    },
  };
}

export async function fetchRemotePlayerProfile(
  ownerUserId: string
): Promise<RemotePlayerProfile> {
  return runStrictRuntimeOnlineCall({
    serviceId: PROFILE_SYNC_SERVICE_ID,
    onRemoteError: (error) => reportSupabaseBackendError(error),
    remoteCall: async () => {
      const { client } = await assertActiveSessionOwner(ownerUserId);
      const { data, error } = await client.rpc('bv_get_player_profile');
      if (error) throw error;

      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Supabase returned an invalid player profile response.');
      }
      const value = data as Record<string, unknown>;
      const remoteRevision = parseServerRevision(
        value.remoteRevisionText ?? value.remoteRevision
      );

      if (value.status === 'empty' && remoteRevision === 0) {
        return { status: 'empty' as const, remoteRevision: 0 as const, profileSnapshot: null };
      }
      if (value.status === 'found' && isProfileSnapshot(value.profileSnapshot)) {
        return {
          status: 'found' as const,
          remoteRevision,
          profileSnapshot: value.profileSnapshot,
        };
      }
      throw new Error('Supabase returned a malformed stored player profile.');
    },
  });
}

/**
 * Downloads a private avatar only after the caller verifies it belongs to the
 * active account. The returned Blob can be persisted into IndexedDB profile_media.
 */
export async function downloadPrivatePlayerAvatar(
  mediaId: string,
  ownerUserId: string
): Promise<{
  blob: Blob;
  mimeType: PlayerAvatarMediaRecord['mimeType'];
  remoteStoragePath: string;
}> {
  return runStrictRuntimeOnlineCall({
    serviceId: PROFILE_SYNC_SERVICE_ID,
    onRemoteError: (error) => reportSupabaseBackendError(error),
    remoteCall: async () => {
      const owner = normalizeOwnerId(ownerUserId);
      const { client } = await assertActiveSessionOwner(owner);

      const candidates = [
        { extension: 'png', mimeType: 'image/png' },
        { extension: 'jpg', mimeType: 'image/jpeg' },
        { extension: 'webp', mimeType: 'image/webp' },
      ] as const;
      let lastError: Error | null = null;
      for (const candidate of candidates) {
        const remoteStoragePath = buildPrivateProfileAvatarObjectPath(
          owner,
          mediaId,
          candidate.mimeType
        );
        const { data, error } = await client.storage
          .from(PLAYER_PROFILE_AVATAR_BUCKET)
          .download(remoteStoragePath);
        if (error) {
          lastError = error;
          continue;
        }
        if (data.size <= 0 || data.size > 2 * 1024 * 1024) {
          throw new Error('Downloaded profile avatar failed its size validation.');
        }

        const bytes = new Uint8Array(await data.arrayBuffer());
        const isPng =
          bytes.length >= 8 &&
          bytes[0] === 0x89 &&
          bytes[1] === 0x50 &&
          bytes[2] === 0x4e &&
          bytes[3] === 0x47 &&
          bytes[4] === 0x0d &&
          bytes[5] === 0x0a &&
          bytes[6] === 0x1a &&
          bytes[7] === 0x0a;
        const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        const isWebp =
          bytes.length >= 12 &&
          bytes[0] === 0x52 &&
          bytes[1] === 0x49 &&
          bytes[2] === 0x46 &&
          bytes[3] === 0x46 &&
          bytes[8] === 0x57 &&
          bytes[9] === 0x45 &&
          bytes[10] === 0x42 &&
          bytes[11] === 0x50;
        const verifiedMimeType = isPng ? 'image/png' : isJpeg ? 'image/jpeg' : isWebp ? 'image/webp' : null;
        if (verifiedMimeType !== candidate.mimeType) {
          throw new Error('Downloaded profile avatar MIME does not match its private object extension.');
        }
        return {
          blob: new Blob([bytes], { type: verifiedMimeType }),
          mimeType: verifiedMimeType,
          remoteStoragePath,
        };
      }
      throw lastError ?? new Error('Private profile avatar was not found for the active account.');
    },
  });
}

/** Exposed for strict protocol tests without requiring a live Supabase session. */
export function parseSupabasePlayerProfileRevision(value: unknown): number {
  return parseServerRevision(value);
}
