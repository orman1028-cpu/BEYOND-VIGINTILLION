import { getSupabaseClient, isSupabaseConfigured } from './supabaseClient';
import { runStrictRuntimeOnlineCall } from './onlineRuntime';
import { reportSupabaseBackendError } from './serverStatus';
import {
  PLAYER_PROFILE_AVATAR_BUCKET,
  buildAvatarStoragePath,
  dataUrlToAvatarBytes,
  extractRemoteProfileRecord,
  extractRemoteProfileRevisionResult,
  isOwnerScopedAvatarPath,
  normalizeProfileOwnerUserId,
  resolveAvatarMimeFromPathOrMetadata,
  validateAvatarFileMeta,
  validateProfileSnapshotNoBytes,
  type PlayerAvatarMediaRecord,
  type PlayerAvatarUploadTransport,
  type PlayerProfileFetchResult,
  type PlayerProfileSyncQueueEntry,
  type PlayerProfileSyncTransport,
  type PlayerProfileUpsertResult,
} from './playerProfileSync';

export interface SupabaseProfileSyncConfig {
  enabled: boolean;
  upsertRpcName: string;
  readRpcName: string;
  avatarBucket: string;
}

export interface SupabaseProfileRpcCaller {
  (fn: string, params: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}

export interface SupabaseProfileStorageBucket {
  upload(
    path: string,
    body: Uint8Array | Blob,
    options?: { contentType?: string; upsert?: boolean }
  ): Promise<{ data: { path: string } | null; error: { message?: string; statusCode?: string | number } | null }>;
  download(
    path: string
  ): Promise<{ data: Blob | Uint8Array | null; error: { message?: string; statusCode?: string | number } | null }>;
}

export interface CreateSupabaseProfileTransportOptions {
  config?: Partial<SupabaseProfileSyncConfig>;
  getAuthenticatedUserId?: () => Promise<string | null>;
  rpcCaller?: SupabaseProfileRpcCaller;
  storageBucket?: SupabaseProfileStorageBucket;
}

const SAFE_RPC_NAME_RE = /^[a-z][a-z0-9_]{2,63}$/;

export function readPlayerProfileSyncConfig(
  overrides: Partial<SupabaseProfileSyncConfig> = {}
): SupabaseProfileSyncConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const enabledEnv = env.VITE_PLAYER_PROFILE_SYNC_ENABLED?.trim().toLowerCase() === 'true';
  const upsertRpcName = (overrides.upsertRpcName ?? env.VITE_PLAYER_PROFILE_UPSERT_RPC_NAME ?? '').trim();
  const readRpcName = (overrides.readRpcName ?? env.VITE_PLAYER_PROFILE_READ_RPC_NAME ?? '').trim();
  const avatarBucket = (overrides.avatarBucket ?? env.VITE_PLAYER_PROFILE_AVATAR_BUCKET ?? PLAYER_PROFILE_AVATAR_BUCKET).trim() || PLAYER_PROFILE_AVATAR_BUCKET;

  return {
    enabled: overrides.enabled ?? (enabledEnv && SAFE_RPC_NAME_RE.test(upsertRpcName)),
    upsertRpcName: SAFE_RPC_NAME_RE.test(upsertRpcName) ? upsertRpcName : '',
    readRpcName: SAFE_RPC_NAME_RE.test(readRpcName) ? readRpcName : '',
    avatarBucket,
  };
}

function isRpcMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const rec = error as { code?: unknown; message?: unknown };
  const code = typeof rec.code === 'string' ? rec.code : '';
  const msg = typeof rec.message === 'string' ? rec.message : '';
  return code === 'PGRST202' || code === '42883' || /could not find the function|does not exist/i.test(msg);
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim().slice(0, 240);
  if (error && typeof error === 'object') {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim().slice(0, 240);
  }
  return fallback;
}

async function resolveVerifiedAuthUserId(
  expectedOwnerUserId: string,
  getAuthenticatedUserId?: () => Promise<string | null>
): Promise<{ ok: true; ownerUserId: string } | { ok: false; code: string; message: string }> {
  const safeExpected = normalizeProfileOwnerUserId(expectedOwnerUserId);
  if (!safeExpected) {
    return { ok: false, code: 'INVALID_OWNER', message: 'Invalid account owner ID.' };
  }

  let authUserId: string | null = null;
  try {
    if (getAuthenticatedUserId) {
      authUserId = await getAuthenticatedUserId();
    } else if (isSupabaseConfigured()) {
      const { data, error } = await getSupabaseClient().auth.getSession();
      if (error) {
        reportSupabaseBackendError(error);
        return { ok: false, code: 'AUTH_ERROR', message: extractErrorMessage(error, 'Session verification failed.') };
      }
      authUserId = data.session?.user?.id ?? null;
    } else {
      return { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase client is not configured.' };
    }
  } catch (err) {
    return { ok: false, code: 'AUTH_ERROR', message: extractErrorMessage(err, 'Session verification failed.') };
  }

  const safeAuth = normalizeProfileOwnerUserId(authUserId);
  if (!safeAuth) {
    return { ok: false, code: 'UNAUTHENTICATED', message: 'Sign in required to sync profile.' };
  }
  if (safeAuth !== safeExpected) {
    return { ok: false, code: 'OWNER_MISMATCH', message: 'Active session does not match profile queue owner.' };
  }
  return { ok: true, ownerUserId: safeAuth };
}

/**
 * Creates the authenticated Supabase profile sync transport & private avatar storage adapter
 * using the existing singleton `getSupabaseClient()` (NEVER a second client or service-role key).
 *
 * Notice: No undeployed RPC names are invented or hardcoded. Set
 * `VITE_PLAYER_PROFILE_SYNC_ENABLED=true`, `VITE_PLAYER_PROFILE_UPSERT_RPC_NAME`, and
 * `VITE_PLAYER_PROFILE_READ_RPC_NAME` once the PR #5 backend migration is live, or pass
 * explicit `config` / `rpcCaller` / `storageBucket` adapters for integration tests.
 */
export function createSupabasePlayerProfileSyncTransport(
  options: CreateSupabaseProfileTransportOptions = {}
): PlayerProfileSyncTransport & PlayerAvatarUploadTransport {
  const config = readPlayerProfileSyncConfig(options.config);

  const getBucket = (): SupabaseProfileStorageBucket => {
    if (options.storageBucket) return options.storageBucket;
    return getSupabaseClient().storage.from(config.avatarBucket) as unknown as SupabaseProfileStorageBucket;
  };

  const getRpcCaller = (): SupabaseProfileRpcCaller => {
    if (options.rpcCaller) return options.rpcCaller;
    const client = getSupabaseClient();
    return client.rpc.bind(client) as unknown as SupabaseProfileRpcCaller;
  };

  return {
    async uploadAvatarMedia(
      record: PlayerAvatarMediaRecord,
      ownerUserId: string
    ): Promise<{ ok: true; remoteStoragePath: string } | { ok: false; message: string; code?: string }> {
      const auth = await resolveVerifiedAuthUserId(ownerUserId, options.getAuthenticatedUserId);
      if (!auth.ok) {
        return { ok: false, code: auth.code, message: auth.message };
      }
      if (normalizeProfileOwnerUserId(record.ownerUserId) !== auth.ownerUserId) {
        return { ok: false, code: 'AVATAR_OWNER_MISMATCH', message: 'Avatar record belongs to a different account.' };
      }

      const metaCheck = validateAvatarFileMeta({ mimeType: record.mimeType, sizeBytes: record.sizeBytes });
      if (!metaCheck.ok) {
        return { ok: false, code: 'INVALID_AVATAR_META', message: metaCheck.message };
      }

      const decoded = dataUrlToAvatarBytes(record.dataUrl);
      if (!decoded.ok) {
        return { ok: false, code: 'INVALID_AVATAR_BYTES', message: decoded.message };
      }

      let remoteStoragePath: string;
      try {
        remoteStoragePath = buildAvatarStoragePath(auth.ownerUserId, record.mediaId, decoded.mimeType);
      } catch (err) {
        return { ok: false, code: 'INVALID_AVATAR_PATH', message: extractErrorMessage(err, 'Invalid avatar path.') };
      }

      if (!isOwnerScopedAvatarPath(remoteStoragePath, auth.ownerUserId)) {
        return { ok: false, code: 'AVATAR_OWNER_MISMATCH', message: 'Avatar storage path failed owner check.' };
      }

      if (!options.storageBucket && !isSupabaseConfigured()) {
        return { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase storage is not configured.' };
      }

      try {
        const result = await runStrictRuntimeOnlineCall({
          serviceId: 'supabase_sync',
          onRemoteError: (err) => reportSupabaseBackendError(err),
          remoteCall: async () => {
            const bucket = getBucket();
            const uploadBody =
              typeof Blob === 'function'
                ? new Blob([decoded.bytes.slice().buffer as ArrayBuffer], { type: decoded.mimeType })
                : decoded.bytes;
            const { data, error } = await bucket.upload(remoteStoragePath, uploadBody, {
              contentType: decoded.mimeType,
              upsert: false,
            });
            if (error) {
              // Treat duplicate existing file at exact owner-scoped immutable mediaId path as already uploaded.
              const status = String(error.statusCode ?? '');
              if (status === '409' || /already exists|duplicate/i.test(error.message ?? '')) {
                return { path: remoteStoragePath };
              }
              throw error;
            }
            return { path: data?.path ?? remoteStoragePath };
          },
        });

        const returnedPath = result.path.trim();
        if (!isOwnerScopedAvatarPath(returnedPath, auth.ownerUserId)) {
          return { ok: false, code: 'INVALID_AVATAR_PATH', message: 'Storage returned an unexpected path.' };
        }
        return { ok: true, remoteStoragePath: returnedPath };
      } catch (err) {
        return {
          ok: false,
          code: 'AVATAR_UPLOAD_FAILED',
          message: extractErrorMessage(err, 'Failed to upload portrait to private storage.'),
        };
      }
    },

    async downloadAvatarMedia(
      remoteStoragePath: string,
      ownerUserId: string
    ): Promise<{ ok: true; bytes: Uint8Array; contentType?: string | null } | { ok: false; message: string; code?: string }> {
      const auth = await resolveVerifiedAuthUserId(ownerUserId, options.getAuthenticatedUserId);
      if (!auth.ok) {
        return { ok: false, code: auth.code, message: auth.message };
      }
      if (!isOwnerScopedAvatarPath(remoteStoragePath, auth.ownerUserId)) {
        return { ok: false, code: 'AVATAR_OWNER_MISMATCH', message: 'Blocked download outside active owner folder.' };
      }
      if (!options.storageBucket && !isSupabaseConfigured()) {
        return { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase storage is not configured.' };
      }

      try {
        const downloaded = await runStrictRuntimeOnlineCall({
          serviceId: 'supabase_sync',
          onRemoteError: (err) => reportSupabaseBackendError(err),
          remoteCall: async () => {
            const { data, error } = await getBucket().download(remoteStoragePath);
            if (error || !data) {
              throw error ?? new Error('Avatar object could not be downloaded.');
            }
            return data;
          },
        });

        let bytes: Uint8Array;
        let contentType: string | null = null;
        if (downloaded instanceof Uint8Array) {
          bytes = downloaded;
        } else {
          contentType = downloaded.type || null;
          bytes = new Uint8Array(await downloaded.arrayBuffer());
        }

        const safeMime = resolveAvatarMimeFromPathOrMetadata(remoteStoragePath, contentType);
        if (!safeMime) {
          return { ok: false, code: 'INVALID_AVATAR_MIME', message: 'Downloaded avatar has unsupported format.' };
        }
        const meta = validateAvatarFileMeta({ mimeType: safeMime, sizeBytes: bytes.byteLength });
        if (!meta.ok) {
          return { ok: false, code: 'INVALID_AVATAR_SIZE', message: meta.message };
        }
        return { ok: true, bytes, contentType: meta.mimeType };
      } catch (err) {
        return {
          ok: false,
          code: 'AVATAR_DOWNLOAD_FAILED',
          message: extractErrorMessage(err, 'Failed to download private avatar.'),
        };
      }
    },

    async upsertProfileRevision(
      entry: PlayerProfileSyncQueueEntry,
      ownerUserId: string
    ): Promise<PlayerProfileUpsertResult> {
      const auth = await resolveVerifiedAuthUserId(ownerUserId, options.getAuthenticatedUserId);
      if (!auth.ok) {
        return { outcome: 'rejected', code: auth.code, message: auth.message };
      }
      if (normalizeProfileOwnerUserId(entry.ownerUserId) !== auth.ownerUserId) {
        return { outcome: 'rejected', code: 'OWNER_MISMATCH', message: 'Queue entry owner does not match active session.' };
      }
      if (!validateProfileSnapshotNoBytes(entry.snapshot)) {
        return { outcome: 'rejected', code: 'BYTES_FORBIDDEN', message: 'Avatar bytes must never be sent in profile RPC payloads.' };
      }
      if (!config.enabled || !config.upsertRpcName) {
        return {
          outcome: 'rejected',
          code: 'BACKEND_NOT_CONFIGURED',
          message: 'Remote profile sync endpoint is not configured yet.',
        };
      }
      if (!options.rpcCaller && !isSupabaseConfigured()) {
        return { outcome: 'rejected', code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase client is not configured.' };
      }

      try {
        const data = await runStrictRuntimeOnlineCall({
          serviceId: 'supabase_sync',
          onRemoteError: (err) => reportSupabaseBackendError(err),
          remoteCall: async () => {
            const { data: rpcData, error } = await getRpcCaller()(config.upsertRpcName, {
              p_revision_id: entry.revisionId,
              p_base_synced_revision: entry.baseSyncedRevision,
              p_snapshot: entry.snapshot,
            });
            if (error) {
              if (isRpcMissingError(error)) {
                const missing = new Error('Profile sync RPC is not deployed on this Supabase project.');
                missing.name = 'RpcMissingError';
                throw missing;
              }
              throw error;
            }
            return rpcData;
          },
        });

        return extractRemoteProfileRevisionResult(data);
      } catch (err) {
        const isMissing = err instanceof Error && err.name === 'RpcMissingError';
        return {
          outcome: 'rejected',
          code: isMissing ? 'RPC_MISSING' : 'NETWORK_ERROR',
          message: extractErrorMessage(err, 'Unable to reach profile sync endpoint.'),
        };
      }
    },

    async fetchRemoteProfile(ownerUserId: string): Promise<PlayerProfileFetchResult> {
      const auth = await resolveVerifiedAuthUserId(ownerUserId, options.getAuthenticatedUserId);
      if (!auth.ok) {
        return { ok: false, code: auth.code, message: auth.message };
      }
      if (!config.enabled || !config.readRpcName) {
        return { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Remote profile read endpoint is not configured yet.' };
      }
      if (!options.rpcCaller && !isSupabaseConfigured()) {
        return { ok: false, code: 'BACKEND_NOT_CONFIGURED', message: 'Supabase client is not configured.' };
      }

      try {
        const data = await runStrictRuntimeOnlineCall({
          serviceId: 'supabase_sync',
          onRemoteError: (err) => reportSupabaseBackendError(err),
          remoteCall: async () => {
            const { data: rpcData, error } = await getRpcCaller()(config.readRpcName, {});
            if (error) {
              if (isRpcMissingError(error)) {
                const missing = new Error('Profile read RPC is not deployed on this Supabase project.');
                missing.name = 'RpcMissingError';
                throw missing;
              }
              throw error;
            }
            return rpcData;
          },
        });

        return extractRemoteProfileRecord(data, auth.ownerUserId);
      } catch (err) {
        const isMissing = err instanceof Error && err.name === 'RpcMissingError';
        return {
          ok: false,
          code: isMissing ? 'RPC_MISSING' : 'NETWORK_ERROR',
          message: extractErrorMessage(err, 'Unable to read remote profile.'),
        };
      }
    },
  };
}
