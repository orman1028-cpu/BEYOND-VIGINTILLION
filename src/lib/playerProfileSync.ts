/**
 * BEYOND VIGINTILLION — PLAYER PROFILE, AVATAR MEDIA & PUBLIC PROJECTION (v2)
 *
 * Pure domain helpers & typed transport adapter seams for:
 *   1. Single authoritative `PlayerProfile` identity (shared by Personal & Executive views)
 *   2. Separate Personal Profile vs Public Player Profile vs Company Profile vs Global Leaderboard identity
 *   3. Dedicated Player Default Portrait (`/assets/player/player-default-portrait.png`) —
 *      strictly isolated from `public/assets/npc-portraits/*`
 *   4. Custom avatar validation, square crop normalization, and IndexedDB media metadata
 *      (NEVER uploads image blobs into domain command RPC payloads!)
 *   5. Local-first profile revision tracking & conflict detection
 *   6. Typed transport seams for future backend endpoints (ZERO invented RPC names!)
 */

import type { PlayerAvatarCrop, PlayerAvatarRef, PlayerProfile } from '../engine/types';

export const PLAYER_DEFAULT_PORTRAIT_PATH = '/assets/player/player-default-portrait.png';
export const PLAYER_PLACEHOLDER_DISPLAY_NAME = 'Player';
export const PLAYER_DEFAULT_COMPANY_PUBLIC_NAME = 'Independent Enterprise';
export const PLAYER_PROFILE_AVATAR_BUCKET = 'bv-private-profile-avatars';

export const PLAYER_PROFILE_LIMITS = {
  displayNameMin: 2,
  displayNameMax: 48,
  customHeadlineMax: 100,
  mottoMax: 120,
  locationMax: 80,
  biographyMax: 1200,
  companyPublicNameMax: 48,
  expertiseTagsMax: 6,
  expertiseTagLengthMax: 28,
} as const;

export const PLAYER_AVATAR_LIMITS = {
  maxBytes: 2 * 1024 * 1024, // 2 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'] as const,
  minZoom: 1,
  maxZoom: 3,
} as const;

export type PlayerAvatarMimeType = (typeof PLAYER_AVATAR_LIMITS.allowedMimeTypes)[number];

/**
 * Durable local avatar media record persisted in IndexedDB `profile_media`.
 * Kept strictly separate from domain command outbox payloads.
 */
export interface PlayerAvatarMediaRecord {
  mediaId: string;
  ownerUserId: string | null;
  mimeType: PlayerAvatarMimeType;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  crop: PlayerAvatarCrop;
  uploadStatus: 'local_only' | 'pending_upload' | 'uploaded' | 'error';
  remoteStoragePath: string | null;
  createdAt: number;
  updatedAt: number;
}

export type PlayerProfileSyncStatus =
  | 'PENDING_LOCAL'
  | 'SUBMITTED'
  | 'SYNCED'
  | 'CONFLICT'
  | 'FAILED';

/**
 * Local-first profile revision entry queued in IndexedDB `profile_outbox`.
 * Contains ONLY structured text/privacy/reference metadata — NEVER image blobs.
 */
export interface PlayerProfileSyncQueueEntry {
  revisionId: string;
  ownerUserId: string | null;
  profileVersion: number;
  baseSyncedRevision: number;
  status: PlayerProfileSyncStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  lastError: string | null;
  lastErrorCode?: string | null;
  remoteRevision?: number | null;
  remoteSnapshot?: Partial<PublicProfileSyncPayload> | null;
  snapshot: PublicProfileSyncPayload;
}

export interface PublicProfileSyncPayload {
  displayName: string;
  customHeadline: string;
  motto: string;
  location: string;
  biography: string;
  expertiseTags: string[];
  emblem: string;
  profileVisibility: 'private' | 'public';
  leaderboardOptIn: boolean;
  companyPublicName: string;
  avatarKind: 'default' | 'custom';
  avatarMediaId: string | null;
  avatarStoragePath?: string | null;
  avatarCrop: PlayerAvatarCrop;
  profileVersion: number;
}

export interface RemotePlayerProfileRecord {
  ownerUserId: string;
  remoteRevision: number;
  updatedAt: number;
  snapshot: Partial<PublicProfileSyncPayload>;
}

export type PlayerProfileUpsertResult =
  | { outcome: 'synced'; remoteRevision: number }
  | { outcome: 'conflict'; remoteRevision: number; remoteSnapshot?: Partial<PublicProfileSyncPayload> }
  | { outcome: 'rejected'; message: string; code?: string };

export type PlayerProfileFetchResult =
  | { ok: true; record: RemotePlayerProfileRecord | null }
  | { ok: false; message: string; code?: string };

/**
 * Privacy-safe public player projection.
 * NEVER includes email, auth UUID, local metadata, or private fields.
 */
export interface PublicPlayerProfileProjection {
  displayName: string;
  earnedTitle: string;
  customHeadline: string;
  motto: string;
  location: string;
  biography: string;
  expertiseTags: string[];
  emblem: string;
  avatarUrl: string;
  avatarCrop: PlayerAvatarCrop;
  companyPublicName: string;
  profileVisibility: 'private' | 'public';
  leaderboardOptIn: boolean;
}

/**
 * Typed transport seam for authenticated profile sync backend adapter.
 */
export interface PlayerProfileSyncTransport {
  upsertProfileRevision(
    entry: PlayerProfileSyncQueueEntry,
    ownerUserId: string
  ): Promise<PlayerProfileUpsertResult>;
  fetchRemoteProfile?(ownerUserId: string): Promise<PlayerProfileFetchResult>;
}

/**
 * Typed transport seam for private Object Storage avatar upload & download.
 * Strictly isolated from domain command RPC payloads.
 */
export interface PlayerAvatarUploadTransport {
  uploadAvatarMedia(
    record: PlayerAvatarMediaRecord,
    ownerUserId: string
  ): Promise<{ ok: true; remoteStoragePath: string } | { ok: false; message: string; code?: string }>;
  downloadAvatarMedia?(
    remoteStoragePath: string,
    ownerUserId: string
  ): Promise<
    | { ok: true; bytes: Uint8Array; contentType?: string | null }
    | { ok: false; message: string; code?: string }
  >;
}

export function clampAvatarCrop(input?: Partial<PlayerAvatarCrop> | null): PlayerAvatarCrop {
  const rawX = Number(input?.x);
  const rawY = Number(input?.y);
  const rawZoom = Number(input?.zoom);
  return {
    x: Number.isFinite(rawX) ? Math.max(-100, Math.min(100, Math.round(rawX))) : 0,
    y: Number.isFinite(rawY) ? Math.max(-100, Math.min(100, Math.round(rawY))) : 0,
    zoom: Number.isFinite(rawZoom)
      ? Math.max(PLAYER_AVATAR_LIMITS.minZoom, Math.min(PLAYER_AVATAR_LIMITS.maxZoom, Number(rawZoom.toFixed(2))))
      : 1,
  };
}

export function createDefaultPlayerAvatarRef(now = Date.now()): PlayerAvatarRef {
  return {
    kind: 'default',
    assetPath: PLAYER_DEFAULT_PORTRAIT_PATH,
    mediaId: null,
    crop: { x: 0, y: 0, zoom: 1 },
    mimeType: 'image/png',
    updatedAt: Math.floor(now),
    uploadStatus: 'local_only',
  };
}

export function isNpcPortraitPath(path: string | null | undefined): boolean {
  if (!path) return false;
  return /npc-portraits\/NPC-/i.test(path);
}

/**
 * Resolves the runtime portrait URL for a player avatar.
 * Guarantees player NEVER falls back to an NPC portrait asset.
 */
export function resolvePlayerPortraitUrl(
  avatarRef?: PlayerAvatarRef | null,
  customDataUrl?: string | null,
  baseUrl = '/'
): string {
  if (
    avatarRef?.kind === 'custom' &&
    typeof customDataUrl === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,/i.test(customDataUrl)
  ) {
    return customDataUrl;
  }
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const candidate =
    avatarRef?.kind === 'default' && avatarRef.assetPath && !isNpcPortraitPath(avatarRef.assetPath)
      ? avatarRef.assetPath
      : PLAYER_DEFAULT_PORTRAIT_PATH;
  return `${normalizedBase}${candidate.replace(/^\/+/, '')}`;
}

/**
 * Single UI label helper: returns `'Player'` placeholder until user sets a personal name
 * (never leaks `'Founder'` or `'Your Company'` as an uncustomized personal default).
 */
export function resolvePlayerUiDisplayName(profile?: PlayerProfile | null): string {
  if (!profile) return PLAYER_PLACEHOLDER_DISPLAY_NAME;
  const trimmed = profile.displayName?.trim() ?? '';
  const isUntouchedLegacyDefault =
    trimmed === 'Founder' && (profile.updatedAt ?? 0) <= (profile.createdAt ?? 0);
  if (!trimmed || isUntouchedLegacyDefault) {
    return PLAYER_PLACEHOLDER_DISPLAY_NAME;
  }
  return trimmed;
}

/**
 * Separates Company / Leaderboard display identity from the owner's personal name.
 * Never automatically mirrors `profile.displayName` onto global company standings.
 */
export function resolvePlayerCompanyDisplayName(
  profile?: PlayerProfile | null,
  hasCompanyOwnership = false
): string {
  if (!hasCompanyOwnership) return '';
  const companyName = profile?.companyPublicName?.trim() ?? '';
  return companyName.length > 0 ? companyName : PLAYER_DEFAULT_COMPANY_PUBLIC_NAME;
}

export function sanitizeExpertiseTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().replace(/\s+/g, ' ').slice(0, PLAYER_PROFILE_LIMITS.expertiseTagLengthMax);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= PLAYER_PROFILE_LIMITS.expertiseTagsMax) break;
  }
  return out;
}

export function validateAvatarFileMeta(input: {
  mimeType: string;
  sizeBytes: number;
}): { ok: true; mimeType: PlayerAvatarMimeType } | { ok: false; message: string } {
  const normalizedMime = input.mimeType.trim().toLowerCase();
  if (
    normalizedMime !== 'image/png' &&
    normalizedMime !== 'image/jpeg' &&
    normalizedMime !== 'image/webp'
  ) {
    return {
      ok: false,
      message: 'Unsupported image format. Select a PNG, JPEG, or WebP portrait.',
    };
  }
  if (!Number.isFinite(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, message: 'Selected image file is empty.' };
  }
  if (input.sizeBytes > PLAYER_AVATAR_LIMITS.maxBytes) {
    return { ok: false, message: 'Portrait image must be 2 MB or smaller.' };
  }
  return { ok: true, mimeType: normalizedMime };
}

export function buildProfileSyncPayload(
  profile: PlayerProfile,
  options: { hasCompanyOwnership?: boolean; avatarStoragePath?: string | null } = {}
): PublicProfileSyncPayload {
  const avatarRef = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
  const safePath =
    avatarRef.kind === 'custom' && typeof options.avatarStoragePath === 'string' && options.avatarStoragePath.trim()
      ? options.avatarStoragePath.trim()
      : null;
  return {
    displayName: resolvePlayerUiDisplayName(profile),
    customHeadline: (profile.customHeadline ?? '').trim().slice(0, PLAYER_PROFILE_LIMITS.customHeadlineMax),
    motto: (profile.motto ?? '').trim().slice(0, PLAYER_PROFILE_LIMITS.mottoMax),
    location: (profile.location ?? '').trim().slice(0, PLAYER_PROFILE_LIMITS.locationMax),
    biography: (profile.biography ?? '').trim().slice(0, PLAYER_PROFILE_LIMITS.biographyMax),
    expertiseTags: sanitizeExpertiseTags(profile.expertiseTags),
    emblem: profile.emblem,
    profileVisibility: profile.profileVisibility === 'public' ? 'public' : 'private',
    leaderboardOptIn: profile.leaderboardOptIn === true,
    companyPublicName: resolvePlayerCompanyDisplayName(profile, options.hasCompanyOwnership === true).slice(0, PLAYER_PROFILE_LIMITS.companyPublicNameMax),
    avatarKind: avatarRef.kind,
    avatarMediaId: avatarRef.kind === 'custom' ? avatarRef.mediaId ?? null : null,
    avatarStoragePath: safePath,
    avatarCrop: clampAvatarCrop(avatarRef.crop),
    profileVersion: Math.max(1, Math.floor(profile.profileVersion ?? 1)),
  };
}

/**
 * Projects a privacy-safe public profile view strictly respecting `profileVisibility`.
 * Returns `null` when profile is private (unless `allowPrivatePreview` is true for self-preview).
 * NEVER leaks email, auth UUID, local metadata, or private flags.
 */
export function projectPublicPlayerProfile(
  profile: PlayerProfile,
  options: { customAvatarDataUrl?: string | null; baseUrl?: string; allowPrivatePreview?: boolean; hasCompanyOwnership?: boolean; earnedTitle?: string } = {}
): PublicPlayerProfileProjection | null {
  const visibility = profile.profileVisibility === 'public' ? 'public' : 'private';
  if (visibility !== 'public' && !options.allowPrivatePreview) {
    return null;
  }
  const avatarRef = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
  return {
    displayName: resolvePlayerUiDisplayName(profile),
    earnedTitle: options.earnedTitle ?? (options.hasCompanyOwnership === true ? profile.title : 'Independent Player'),
    customHeadline: (profile.customHeadline ?? '').trim(),
    motto: (profile.motto ?? '').trim(),
    location: (profile.location ?? '').trim(),
    biography: (profile.biography ?? '').trim(),
    expertiseTags: sanitizeExpertiseTags(profile.expertiseTags),
    emblem: profile.emblem,
    avatarUrl: resolvePlayerPortraitUrl(avatarRef, options.customAvatarDataUrl, options.baseUrl),
    avatarCrop: clampAvatarCrop(avatarRef.crop),
    companyPublicName: resolvePlayerCompanyDisplayName(profile, options.hasCompanyOwnership === true),
    profileVisibility: visibility,
    leaderboardOptIn: profile.leaderboardOptIn === true,
  };
}

/**
 * Detects revision conflicts between local offline edits and a remote profile revision.
 */
export function detectProfileRevisionConflict(
  local: Pick<PlayerProfile, 'profileVersion' | 'lastSyncedRevision' | 'profileUpdatedOffline'>,
  remoteRevision: number
): { hasConflict: boolean; resolutionHint: 'none' | 'fast_forward_remote' | 'push_local' | 'merge_required' } {
  const localRev = Math.max(1, Math.floor(local.profileVersion ?? 1));
  const baseRev = Math.max(0, Math.floor(local.lastSyncedRevision ?? 0));
  const safeRemote = Math.max(0, Math.floor(remoteRevision));
  const dirtyOffline = Boolean(local.profileUpdatedOffline) || localRev > baseRev;

  if (dirtyOffline && safeRemote > baseRev && safeRemote !== localRev) {
    return { hasConflict: true, resolutionHint: 'merge_required' };
  }
  if (!dirtyOffline && safeRemote > localRev) {
    return { hasConflict: false, resolutionHint: 'fast_forward_remote' };
  }
  if (dirtyOffline && safeRemote <= baseRev) {
    return { hasConflict: false, resolutionHint: 'push_local' };
  }
  return { hasConflict: false, resolutionHint: 'none' };
}

const SAFE_OWNER_ID_RE = /^[a-z0-9][a-z0-9_-]{1,127}$/;
const SAFE_MEDIA_ID_RE = /^[a-z0-9][a-z0-9_-]{3,127}$/;

const MIME_TO_EXT: Record<PlayerAvatarMimeType, 'png' | 'jpg' | 'webp'> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, PlayerAvatarMimeType> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const ALLOWED_EMBLEMS = new Set([
  'crown',
  'landmark',
  'shield',
  'globe',
  'star',
  'briefcase',
  'signature_crest',
]);

export function normalizeProfileOwnerUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || !SAFE_OWNER_ID_RE.test(trimmed)) return null;
  return trimmed;
}

export function buildAvatarStoragePath(
  ownerUserId: string,
  mediaId: string,
  mimeType: PlayerAvatarMimeType
): string {
  const safeOwner = normalizeProfileOwnerUserId(ownerUserId);
  if (!safeOwner) {
    throw new Error('Invalid owner user ID for avatar storage path.');
  }
  const safeMedia = mediaId.trim().toLowerCase();
  if (!SAFE_MEDIA_ID_RE.test(safeMedia)) {
    throw new Error('Invalid media ID for avatar storage path.');
  }
  const ext = MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new Error('Unsupported avatar MIME type for storage path.');
  }
  return `${safeOwner}/${safeMedia}.${ext}`;
}

export function isOwnerScopedAvatarPath(
  storagePath: string | null | undefined,
  ownerUserId: string
): boolean {
  if (typeof storagePath !== 'string') return false;
  const safeOwner = normalizeProfileOwnerUserId(ownerUserId);
  if (!safeOwner) return false;
  const raw = storagePath.trim();
  if (!raw || raw.startsWith('/') || raw.includes('\\') || raw.includes('..') || raw.includes('?') || raw.includes('#')) {
    return false;
  }
  const parts = raw.split('/');
  if (parts.length !== 2) return false;
  const [ownerSeg, fileSeg] = parts;
  if (ownerSeg.toLowerCase() !== safeOwner) return false;
  const dotIdx = fileSeg.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === fileSeg.length - 1) return false;
  const baseName = fileSeg.slice(0, dotIdx).toLowerCase();
  const ext = fileSeg.slice(dotIdx + 1).toLowerCase();
  return SAFE_MEDIA_ID_RE.test(baseName) && Boolean(EXT_TO_MIME[ext]);
}

export function resolveAvatarMimeFromPathOrMetadata(
  storagePath: string | null | undefined,
  contentType?: string | null
): PlayerAvatarMimeType | null {
  if (typeof contentType === 'string' && contentType.trim()) {
    const base = contentType.split(';')[0].trim().toLowerCase();
    if (base === 'image/png' || base === 'image/jpeg' || base === 'image/webp') {
      return base;
    }
    // Reject explicitly dangerous/unsupported metadata (e.g. image/svg+xml, text/html).
    if (base !== 'application/octet-stream') {
      return null;
    }
  }
  if (typeof storagePath === 'string') {
    const raw = storagePath.trim().toLowerCase();
    const dotIdx = raw.lastIndexOf('.');
    if (dotIdx > 0 && dotIdx < raw.length - 1) {
      return EXT_TO_MIME[raw.slice(dotIdx + 1)] ?? null;
    }
  }
  return null;
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  return Buffer.from(bytes).toString('base64');
}

export function dataUrlToAvatarBytes(
  dataUrl: string
): { ok: true; mimeType: PlayerAvatarMimeType; bytes: Uint8Array } | { ok: false; message: string } {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, message: 'Invalid avatar data URL format.' };
  }
  const mimeType = match[1].toLowerCase() as PlayerAvatarMimeType;
  try {
    const bytes = base64ToBytes(match[2].replace(/\s+/g, ''));
    const validation = validateAvatarFileMeta({ mimeType, sizeBytes: bytes.byteLength });
    if (!validation.ok) return validation;
    return { ok: true, mimeType: validation.mimeType, bytes };
  } catch {
    return { ok: false, message: 'Could not decode avatar image bytes.' };
  }
}

export function avatarBytesToDataUrl(
  bytes: Uint8Array,
  mimeType: PlayerAvatarMimeType
): { ok: true; dataUrl: string } | { ok: false; message: string } {
  const validation = validateAvatarFileMeta({ mimeType, sizeBytes: bytes.byteLength });
  if (!validation.ok) return validation;
  return {
    ok: true,
    dataUrl: `data:${validation.mimeType};base64,${bytesToBase64(bytes)}`,
  };
}

/**
 * Sanitizes a partial or full `PublicProfileSyncPayload` snapshot from remote RPCs
 * or queue entries. Strictly strips any unexpected fields, data URLs, or binary data.
 */
export function sanitizePublicProfileSnapshot(
  raw: unknown
): Partial<PublicProfileSyncPayload> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const out: Partial<PublicProfileSyncPayload> = {};

  if (typeof obj.displayName === 'string') {
    out.displayName = obj.displayName.trim().slice(0, PLAYER_PROFILE_LIMITS.displayNameMax);
  }
  if (typeof obj.customHeadline === 'string') {
    out.customHeadline = obj.customHeadline.trim().slice(0, PLAYER_PROFILE_LIMITS.customHeadlineMax);
  }
  if (typeof obj.motto === 'string') {
    out.motto = obj.motto.trim().slice(0, PLAYER_PROFILE_LIMITS.mottoMax);
  }
  if (typeof obj.location === 'string') {
    out.location = obj.location.trim().slice(0, PLAYER_PROFILE_LIMITS.locationMax);
  }
  if (typeof obj.biography === 'string') {
    out.biography = obj.biography.trim().slice(0, PLAYER_PROFILE_LIMITS.biographyMax);
  }
  if (Array.isArray(obj.expertiseTags)) {
    out.expertiseTags = sanitizeExpertiseTags(obj.expertiseTags);
  }
  if (typeof obj.emblem === 'string' && ALLOWED_EMBLEMS.has(obj.emblem.trim())) {
    out.emblem = obj.emblem.trim();
  }
  if (obj.profileVisibility === 'public' || obj.profileVisibility === 'private') {
    out.profileVisibility = obj.profileVisibility;
  }
  if (typeof obj.leaderboardOptIn === 'boolean') {
    out.leaderboardOptIn = obj.leaderboardOptIn;
  }
  if (typeof obj.companyPublicName === 'string') {
    out.companyPublicName = obj.companyPublicName.trim().slice(0, PLAYER_PROFILE_LIMITS.companyPublicNameMax);
  }
  if (obj.avatarKind === 'default' || obj.avatarKind === 'custom') {
    out.avatarKind = obj.avatarKind;
  }
  if (obj.avatarMediaId === null) {
    out.avatarMediaId = null;
  } else if (typeof obj.avatarMediaId === 'string' && SAFE_MEDIA_ID_RE.test(obj.avatarMediaId.trim().toLowerCase())) {
    out.avatarMediaId = obj.avatarMediaId.trim();
  }
  if (obj.avatarStoragePath === null) {
    out.avatarStoragePath = null;
  } else if (typeof obj.avatarStoragePath === 'string' && !obj.avatarStoragePath.startsWith('data:') && obj.avatarStoragePath.length <= 256) {
    out.avatarStoragePath = obj.avatarStoragePath.trim();
  }
  if (obj.avatarCrop && typeof obj.avatarCrop === 'object') {
    out.avatarCrop = clampAvatarCrop(obj.avatarCrop as Partial<PlayerAvatarCrop>);
  }
  if (typeof obj.profileVersion === 'number' && Number.isFinite(obj.profileVersion) && obj.profileVersion >= 1) {
    out.profileVersion = Math.floor(obj.profileVersion);
  }

  return out;
}

export function validateProfileSnapshotNoBytes(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false;
  const serialized = JSON.stringify(snapshot);
  if (/data:image\//i.test(serialized)) return false;
  return true;
}

export function extractRemoteProfileRevisionResult(raw: unknown): PlayerProfileUpsertResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { outcome: 'rejected', code: 'MALFORMED_RESPONSE', message: 'Malformed profile sync response.' };
  }
  const obj = raw as Record<string, unknown>;
  const status = typeof obj.outcome === 'string'
    ? obj.outcome.trim().toLowerCase()
    : typeof obj.status === 'string'
      ? obj.status.trim().toLowerCase()
      : '';
  const rawRev = obj.remoteRevision ?? obj.remote_revision ?? obj.serverRevision ?? obj.server_revision ?? obj.revision;
  const parsedRev = typeof rawRev === 'number' && Number.isInteger(rawRev) ? rawRev : null;

  if (status === 'synced') {
    if (parsedRev === null || parsedRev < 1) {
      return { outcome: 'rejected', code: 'MISSING_REMOTE_REVISION', message: 'Server ACK did not return a valid revision number.' };
    }
    return { outcome: 'synced', remoteRevision: parsedRev };
  }
  if (status === 'accepted' || status === 'ok') {
    // Fail-closed: only explicit 'synced' ACK may advance lastSyncedRevision.
    return { outcome: 'rejected', code: 'UNCONFIRMED_ACK', message: 'Profile revision was not yet acknowledged as synced.' };
  }

  if (status === 'conflict' || status === 'stale_revision') {
    const safeRev = parsedRev !== null && parsedRev >= 0 ? parsedRev : 0;
    const rawSnapshot = obj.remoteSnapshot ?? obj.remote_snapshot ?? obj.snapshot;
    const sanitized = rawSnapshot ? sanitizePublicProfileSnapshot(rawSnapshot) ?? undefined : undefined;
    return {
      outcome: 'conflict',
      remoteRevision: safeRev,
      ...(sanitized ? { remoteSnapshot: sanitized } : {}),
    };
  }

  const msg = typeof obj.message === 'string' && obj.message.trim()
    ? obj.message.trim().slice(0, 240)
    : typeof obj.error === 'string' && obj.error.trim()
      ? obj.error.trim().slice(0, 240)
      : 'Profile revision rejected by server.';
  const code = typeof obj.code === 'string' && obj.code.trim() ? obj.code.trim().slice(0, 64) : 'REJECTED';
  return { outcome: 'rejected', code, message: msg };
}

export function extractRemoteProfileRecord(
  raw: unknown,
  expectedOwnerUserId: string
): PlayerProfileFetchResult {
  const safeOwner = normalizeProfileOwnerUserId(expectedOwnerUserId);
  if (!safeOwner) {
    return { ok: false, code: 'INVALID_OWNER', message: 'Invalid active account owner.' };
  }
  if (raw === null || raw === undefined) {
    return { ok: true, record: null };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'MALFORMED_RESPONSE', message: 'Malformed remote profile payload.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.found === false || obj.profile === null) {
    return { ok: true, record: null };
  }
  const source = obj.profile && typeof obj.profile === 'object' ? (obj.profile as Record<string, unknown>) : obj;
  const remoteOwnerRaw = source.ownerUserId ?? source.owner_user_id ?? source.user_id ?? source.userId;
  if (typeof remoteOwnerRaw === 'string') {
    const remoteOwner = normalizeProfileOwnerUserId(remoteOwnerRaw);
    if (!remoteOwner || remoteOwner !== safeOwner) {
      return { ok: false, code: 'OWNER_MISMATCH', message: 'Remote profile owner does not match active session.' };
    }
  }
  const rawRev = source.remoteRevision ?? source.remote_revision ?? source.serverRevision ?? source.server_revision ?? source.revision;
  if (typeof rawRev !== 'number' || !Number.isInteger(rawRev) || rawRev < 0) {
    return { ok: false, code: 'MISSING_REMOTE_REVISION', message: 'Remote profile is missing a valid revision number.' };
  }
  if (rawRev === 0) {
    return { ok: true, record: null };
  }
  const rawSnapshot = source.snapshot ?? source.profile_snapshot ?? source;
  const snapshot = sanitizePublicProfileSnapshot(rawSnapshot);
  if (!snapshot) {
    return { ok: false, code: 'INVALID_SNAPSHOT', message: 'Remote profile snapshot failed validation.' };
  }
  const rawUpdated = source.updatedAt ?? source.updated_at;
  const updatedAt =
    typeof rawUpdated === 'number' && Number.isFinite(rawUpdated)
      ? Math.floor(rawUpdated)
      : typeof rawUpdated === 'string' && Number.isFinite(Date.parse(rawUpdated))
        ? Date.parse(rawUpdated)
        : Date.now();
  return {
    ok: true,
    record: {
      ownerUserId: safeOwner,
      remoteRevision: rawRev,
      updatedAt,
      snapshot,
    },
  };
}

/**
 * Applies a server-ACKed revision number strictly without inventing revisions from local `profileVersion`.
 * Clears `profileUpdatedOffline` only if local profile has no newer unsynced edits beyond `ackedProfileVersion`.
 */
export function markProfileSyncedAfterAck(
  profile: PlayerProfile,
  remoteRevision: number,
  ackedProfileVersion: number,
  now = Date.now()
): PlayerProfile {
  const safeRemote = Math.max(profile.lastSyncedRevision ?? 0, Math.floor(remoteRevision));
  const localVersion = Math.max(1, Math.floor(profile.profileVersion ?? 1));
  const stillDirty = localVersion > Math.max(1, Math.floor(ackedProfileVersion));
  return {
    ...profile,
    lastSyncedRevision: safeRemote,
    profileUpdatedOffline: stillDirty,
    updatedAt: Math.max(profile.updatedAt, Math.floor(now)),
  };
}

/**
 * Merges ONLY allowed `PublicProfileSyncPayload` fields from a verified remote profile
 * into the local `PlayerProfile`, preserving engine-authoritative `title`, `createdAt`,
 * career, ownership, and account identity. Never overwrites dirty local edits unless
 * `forceRemote` is explicitly true (user-initiated conflict resolution).
 */
export function mergeRemoteProfileFields(
  local: PlayerProfile,
  remote: RemotePlayerProfileRecord,
  options: {
    hasCompanyOwnership: boolean;
    hasPendingOutbox?: boolean;
    forceRemote?: boolean;
    hydratedAvatarRef?: PlayerAvatarRef | null;
    now?: number;
  }
): {
  applied: boolean;
  conflict: boolean;
  profile: PlayerProfile;
} {
  const isDirty = Boolean(local.profileUpdatedOffline) || Boolean(options.hasPendingOutbox);
  const check = detectProfileRevisionConflict(
    {
      profileVersion: local.profileVersion ?? 1,
      lastSyncedRevision: local.lastSyncedRevision ?? 0,
      profileUpdatedOffline: isDirty,
    },
    remote.remoteRevision
  );

  if (!options.forceRemote && isDirty) {
    return {
      applied: false,
      conflict: check.hasConflict,
      profile: local,
    };
  }

  if (!options.forceRemote && remote.remoteRevision <= (local.lastSyncedRevision ?? 0)) {
    return {
      applied: false,
      conflict: false,
      profile: local,
    };
  }

  const snap = remote.snapshot;
  const currentAvatar = local.avatarRef ?? createDefaultPlayerAvatarRef(local.updatedAt);
  const nextAvatarRef: PlayerAvatarRef =
    options.hydratedAvatarRef !== undefined && options.hydratedAvatarRef !== null
      ? options.hydratedAvatarRef
      : snap.avatarKind === 'default'
        ? {
            ...createDefaultPlayerAvatarRef(options.now ?? remote.updatedAt),
            crop: snap.avatarCrop ? clampAvatarCrop(snap.avatarCrop) : clampAvatarCrop(currentAvatar.crop),
          }
        : {
            ...currentAvatar,
            crop: snap.avatarCrop ? clampAvatarCrop(snap.avatarCrop) : clampAvatarCrop(currentAvatar.crop),
          };

  // Strict allowlist: NEVER overwrite engine-owned `title`, `createdAt`, or ownership flags.
  const merged: PlayerProfile = {
    ...local,
    ...(typeof snap.displayName === 'string' && snap.displayName.length >= PLAYER_PROFILE_LIMITS.displayNameMin
      ? { displayName: snap.displayName }
      : {}),
    ...(typeof snap.customHeadline === 'string' ? { customHeadline: snap.customHeadline } : {}),
    ...(typeof snap.motto === 'string' ? { motto: snap.motto } : {}),
    ...(typeof snap.location === 'string' ? { location: snap.location } : {}),
    ...(typeof snap.biography === 'string' ? { biography: snap.biography } : {}),
    ...(Array.isArray(snap.expertiseTags) ? { expertiseTags: sanitizeExpertiseTags(snap.expertiseTags) } : {}),
    ...(typeof snap.emblem === 'string' ? { emblem: snap.emblem } : {}),
    ...(snap.profileVisibility === 'public' || snap.profileVisibility === 'private'
      ? { profileVisibility: snap.profileVisibility }
      : {}),
    ...(typeof snap.leaderboardOptIn === 'boolean' ? { leaderboardOptIn: snap.leaderboardOptIn } : {}),
    ...(options.hasCompanyOwnership && typeof snap.companyPublicName === 'string'
      ? { companyPublicName: snap.companyPublicName }
      : {}),
    avatarRef: nextAvatarRef,
    lastSyncedRevision: Math.max(local.lastSyncedRevision ?? 0, remote.remoteRevision),
    profileUpdatedOffline: false,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };

  return {
    applied: true,
    conflict: false,
    profile: merged,
  };
}

export interface ProfileSyncStoreAdapter {
  putProfileMedia(record: PlayerAvatarMediaRecord): Promise<boolean>;
  getProfileMedia(mediaId: string): Promise<PlayerAvatarMediaRecord | null>;
  putProfileOutboxEntry(entry: PlayerProfileSyncQueueEntry): Promise<void>;
  listProfileOutbox(ownerFilter?: string | null): Promise<PlayerProfileSyncQueueEntry[]>;
}

export interface ProfileSyncFlushResult {
  status:
    | 'synced'
    | 'pending'
    | 'conflict'
    | 'failed'
    | 'anonymous_local_only'
    | 'owner_mismatch'
    | 'idle';
  syncedCount: number;
  failedCount: number;
  lastSyncedRevision: number | null;
  ackedProfileVersion: number | null;
  conflictEntry: PlayerProfileSyncQueueEntry | null;
  lastError: string | null;
  lastErrorCode: string | null;
}

export interface ProfileHydrationResult {
  status: 'hydrated' | 'up_to_date' | 'skipped_dirty' | 'conflict' | 'not_found' | 'failed' | 'anonymous';
  remoteRecord: RemotePlayerProfileRecord | null;
  hydratedAvatarRef: PlayerAvatarRef | null;
  message: string | null;
  code: string | null;
}

export interface PlayerProfileSyncCoordinator {
  flushForOwner(params: {
    ownerUserId: string | null;
    getCurrentOwnerUserId: () => string | null;
    initialLastSyncedRevision?: number;
    nowMs?: number;
  }): Promise<ProfileSyncFlushResult>;
  hydrateForOwner(params: {
    ownerUserId: string | null;
    getCurrentOwnerUserId: () => string | null;
    localProfile: PlayerProfile;
    hasCompanyOwnership: boolean;
    nowMs?: number;
  }): Promise<ProfileHydrationResult>;
  resolveConflictKeepRemote(params: {
    ownerUserId: string;
    revisionId: string;
    nowMs?: number;
  }): Promise<PlayerProfileSyncQueueEntry | null>;
  resolveConflictRebaseLocal(params: {
    ownerUserId: string;
    revisionId: string;
    nowMs?: number;
  }): Promise<PlayerProfileSyncQueueEntry | null>;
}

/**
 * Deterministic, single-flight, owner-isolated profile sync coordinator.
 *
 * Guarantees:
 * - Processes `profile_outbox` strictly one revision at a time (`profileVersion ASC, createdAt ASC`).
 * - NEVER claims or sends anonymous entries (`ownerUserId === null`).
 * - NEVER reads or flushes entries belonging to another owner.
 * - Uploads custom avatar media to private storage and persists `uploadStatus: 'uploaded'`
 *   BEFORE invoking the profile upsert RPC. If upload fails, the RPC is NOT called.
 * - Marks `SYNCED` and advances `lastSyncedRevision` ONLY on explicit `outcome: 'synced'` ACK.
 * - Halts subsequent revisions on `outcome: 'conflict'` (persisting `remoteRevision` & `remoteSnapshot`).
 * - Preserves `revisionId` UUID and payload on every retry for idempotency.
 */
export function createPlayerProfileSyncCoordinator(deps: {
  store: ProfileSyncStoreAdapter;
  syncTransport: PlayerProfileSyncTransport;
  avatarTransport?: PlayerAvatarUploadTransport | null;
  nowFn?: () => number;
}): PlayerProfileSyncCoordinator {
  const inFlightOwners = new Map<string, Promise<ProfileSyncFlushResult>>();
  const getNow = deps.nowFn ?? (() => Date.now());

  const runFlush = async (params: {
    ownerUserId: string | null;
    getCurrentOwnerUserId: () => string | null;
    initialLastSyncedRevision?: number;
    nowMs?: number;
  }): Promise<ProfileSyncFlushResult> => {
    const owner = normalizeProfileOwnerUserId(params.ownerUserId);
    if (!owner) {
      return {
        status: 'anonymous_local_only',
        syncedCount: 0,
        failedCount: 0,
        lastSyncedRevision: null,
        ackedProfileVersion: null,
        conflictEntry: null,
        lastError: null,
        lastErrorCode: null,
      };
    }

    const activeNow = normalizeProfileOwnerUserId(params.getCurrentOwnerUserId());
    if (activeNow !== owner) {
      return {
        status: 'owner_mismatch',
        syncedCount: 0,
        failedCount: 0,
        lastSyncedRevision: null,
        ackedProfileVersion: null,
        conflictEntry: null,
        lastError: 'Active account changed before profile sync started.',
        lastErrorCode: 'OWNER_MISMATCH',
      };
    }

    const entries = await deps.store.listProfileOutbox(owner);
    // Strict double-check owner isolation on returned entries.
    const ownerEntries = entries
      .filter((entry) => entry.ownerUserId === owner)
      .sort((a, b) => a.profileVersion - b.profileVersion || a.createdAt - b.createdAt);

    // Halt immediately if an unresolved conflict already exists for this owner.
    const existingConflict = ownerEntries.find((entry) => entry.status === 'CONFLICT') ?? null;
    if (existingConflict) {
      return {
        status: 'conflict',
        syncedCount: 0,
        failedCount: 0,
        lastSyncedRevision: existingConflict.remoteRevision ?? null,
        ackedProfileVersion: null,
        conflictEntry: existingConflict,
        lastError: existingConflict.lastError ?? 'Profile conflict requires reconciliation.',
        lastErrorCode: 'CONFLICT',
      };
    }

    const actionable = ownerEntries.filter((entry) => entry.status !== 'SYNCED');
    if (actionable.length === 0) {
      return {
        status: 'idle',
        syncedCount: 0,
        failedCount: 0,
        lastSyncedRevision: null,
        ackedProfileVersion: null,
        conflictEntry: null,
        lastError: null,
        lastErrorCode: null,
      };
    }

    let syncedCount = 0;
    let lastSyncedRevision: number | null =
      typeof params.initialLastSyncedRevision === 'number' && params.initialLastSyncedRevision > 0
        ? Math.floor(params.initialLastSyncedRevision)
        : null;
    let ackedProfileVersion: number | null = null;
    const now = params.nowMs ?? getNow();

    for (const entry of actionable) {
      // Re-verify owner before every async step to protect account switching.
      if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
        return {
          status: 'owner_mismatch',
          syncedCount,
          failedCount: 0,
          lastSyncedRevision,
          ackedProfileVersion,
          conflictEntry: null,
          lastError: 'Active account changed during profile sync.',
          lastErrorCode: 'OWNER_MISMATCH',
        };
      }

      if (!validateProfileSnapshotNoBytes(entry.snapshot)) {
        const badEntry: PlayerProfileSyncQueueEntry = {
          ...entry,
          status: 'FAILED',
          attempts: entry.attempts + 1,
          updatedAt: now,
          lastError: 'Profile payload cannot contain raw image bytes.',
          lastErrorCode: 'BYTES_FORBIDDEN',
        };
        await deps.store.putProfileOutboxEntry(badEntry);
        return {
          status: 'failed',
          syncedCount,
          failedCount: 1,
          lastSyncedRevision,
          ackedProfileVersion,
          conflictEntry: null,
          lastError: badEntry.lastError,
          lastErrorCode: badEntry.lastErrorCode ?? null,
        };
      }

      let preparedSnapshot: PublicProfileSyncPayload = { ...entry.snapshot };

      // Avatar upload gate: custom avatar MUST upload & persist as `uploaded` BEFORE RPC.
      if (preparedSnapshot.avatarKind === 'custom' && preparedSnapshot.avatarMediaId) {
        const mediaRecord = await deps.store.getProfileMedia(preparedSnapshot.avatarMediaId);
        if (!mediaRecord) {
          const failedEntry: PlayerProfileSyncQueueEntry = {
            ...entry,
            status: 'FAILED',
            attempts: entry.attempts + 1,
            updatedAt: now,
            lastError: 'Local avatar media record is missing.',
            lastErrorCode: 'AVATAR_MEDIA_MISSING',
          };
          await deps.store.putProfileOutboxEntry(failedEntry);
          return {
            status: 'failed',
            syncedCount,
            failedCount: 1,
            lastSyncedRevision,
            ackedProfileVersion,
            conflictEntry: null,
            lastError: failedEntry.lastError,
            lastErrorCode: 'AVATAR_MEDIA_MISSING',
          };
        }

        if (normalizeProfileOwnerUserId(mediaRecord.ownerUserId) !== owner) {
          const failedEntry: PlayerProfileSyncQueueEntry = {
            ...entry,
            status: 'FAILED',
            attempts: entry.attempts + 1,
            updatedAt: now,
            lastError: 'Avatar media belongs to a different account.',
            lastErrorCode: 'AVATAR_OWNER_MISMATCH',
          };
          await deps.store.putProfileOutboxEntry(failedEntry);
          return {
            status: 'failed',
            syncedCount,
            failedCount: 1,
            lastSyncedRevision,
            ackedProfileVersion,
            conflictEntry: null,
            lastError: failedEntry.lastError,
            lastErrorCode: 'AVATAR_OWNER_MISMATCH',
          };
        }

        const alreadyUploadedValid =
          mediaRecord.uploadStatus === 'uploaded' &&
          isOwnerScopedAvatarPath(mediaRecord.remoteStoragePath, owner);

        if (alreadyUploadedValid) {
          preparedSnapshot = {
            ...preparedSnapshot,
            avatarStoragePath: mediaRecord.remoteStoragePath,
          };
        } else {
          if (!deps.avatarTransport) {
            const pendingEntry: PlayerProfileSyncQueueEntry = {
              ...entry,
              status: 'FAILED',
              attempts: entry.attempts + 1,
              updatedAt: now,
              lastError: 'Private avatar upload transport is not configured.',
              lastErrorCode: 'AVATAR_TRANSPORT_UNAVAILABLE',
            };
            await deps.store.putProfileOutboxEntry(pendingEntry);
            return {
              status: 'failed',
              syncedCount,
              failedCount: 1,
              lastSyncedRevision,
              ackedProfileVersion,
              conflictEntry: null,
              lastError: pendingEntry.lastError,
              lastErrorCode: 'AVATAR_TRANSPORT_UNAVAILABLE',
            };
          }

          let uploadOutcome: { ok: true; remoteStoragePath: string } | { ok: false; message: string; code?: string };
          try {
            uploadOutcome = await deps.avatarTransport.uploadAvatarMedia(mediaRecord, owner);
          } catch (err) {
            uploadOutcome = {
              ok: false,
              code: 'AVATAR_UPLOAD_ERROR',
              message: err instanceof Error ? err.message : 'Avatar upload failed.',
            };
          }

          if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
            return {
              status: 'owner_mismatch',
              syncedCount,
              failedCount: 0,
              lastSyncedRevision,
              ackedProfileVersion,
              conflictEntry: null,
              lastError: 'Active account changed during avatar upload.',
              lastErrorCode: 'OWNER_MISMATCH',
            };
          }

          if (!uploadOutcome.ok || !isOwnerScopedAvatarPath(uploadOutcome.remoteStoragePath, owner)) {
            const msg = !uploadOutcome.ok
              ? uploadOutcome.message
              : 'Avatar upload returned an invalid storage path.';
            const code = !uploadOutcome.ok ? (uploadOutcome.code ?? 'AVATAR_UPLOAD_FAILED') : 'INVALID_AVATAR_PATH';
            await deps.store.putProfileMedia({
              ...mediaRecord,
              uploadStatus: 'error',
              updatedAt: now,
            });
            const failedEntry: PlayerProfileSyncQueueEntry = {
              ...entry,
              status: 'FAILED',
              attempts: entry.attempts + 1,
              updatedAt: now,
              lastError: msg.slice(0, 240),
              lastErrorCode: code,
            };
            await deps.store.putProfileOutboxEntry(failedEntry);
            return {
              status: 'failed',
              syncedCount,
              failedCount: 1,
              lastSyncedRevision,
              ackedProfileVersion,
              conflictEntry: null,
              lastError: failedEntry.lastError,
              lastErrorCode: code,
            };
          }

          // Persist uploaded path BEFORE invoking the profile upsert RPC.
          await deps.store.putProfileMedia({
            ...mediaRecord,
            uploadStatus: 'uploaded',
            remoteStoragePath: uploadOutcome.remoteStoragePath,
            updatedAt: now,
          });
          preparedSnapshot = {
            ...preparedSnapshot,
            avatarStoragePath: uploadOutcome.remoteStoragePath,
          };
        }
      }

      // Use the latest server-ACKed revision as the base revision for chained queued edits.
      const effectiveBaseRevision =
        lastSyncedRevision !== null && lastSyncedRevision > entry.baseSyncedRevision
          ? lastSyncedRevision
          : entry.baseSyncedRevision;

      const submittingEntry: PlayerProfileSyncQueueEntry = {
        ...entry,
        baseSyncedRevision: effectiveBaseRevision,
        snapshot: preparedSnapshot,
        status: 'SUBMITTED',
        attempts: entry.attempts + 1,
        updatedAt: now,
        lastError: null,
        lastErrorCode: null,
      };
      await deps.store.putProfileOutboxEntry(submittingEntry);

      let result: PlayerProfileUpsertResult;
      try {
        result = await deps.syncTransport.upsertProfileRevision(submittingEntry, owner);
      } catch (err) {
        result = {
          outcome: 'rejected',
          code: 'NETWORK_ERROR',
          message: err instanceof Error ? err.message : 'Network error while syncing profile.',
        };
      }

      // If account switched while RPC was in flight, never mutate state for the old owner.
      if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
        return {
          status: 'owner_mismatch',
          syncedCount,
          failedCount: 0,
          lastSyncedRevision,
          ackedProfileVersion,
          conflictEntry: null,
          lastError: 'Active account changed while waiting for server ACK.',
          lastErrorCode: 'OWNER_MISMATCH',
        };
      }

      if (result.outcome === 'synced') {
        const syncedEntry: PlayerProfileSyncQueueEntry = {
          ...submittingEntry,
          status: 'SYNCED',
          remoteRevision: result.remoteRevision,
          remoteSnapshot: null,
          lastError: null,
          lastErrorCode: null,
          updatedAt: getNow(),
        };
        await deps.store.putProfileOutboxEntry(syncedEntry);
        syncedCount += 1;
        lastSyncedRevision = result.remoteRevision;
        ackedProfileVersion = entry.profileVersion;
        continue;
      }

      if (result.outcome === 'conflict') {
        const conflictEntry: PlayerProfileSyncQueueEntry = {
          ...submittingEntry,
          status: 'CONFLICT',
          remoteRevision: result.remoteRevision,
          remoteSnapshot: result.remoteSnapshot ? sanitizePublicProfileSnapshot(result.remoteSnapshot) : null,
          lastError: `Remote profile changed (server rev ${result.remoteRevision}). Reconciliation required.`,
          lastErrorCode: 'CONFLICT',
          updatedAt: getNow(),
        };
        await deps.store.putProfileOutboxEntry(conflictEntry);
        return {
          status: 'conflict',
          syncedCount,
          failedCount: 0,
          lastSyncedRevision: result.remoteRevision,
          ackedProfileVersion,
          conflictEntry,
          lastError: conflictEntry.lastError,
          lastErrorCode: 'CONFLICT',
        };
      }

      const failedEntry: PlayerProfileSyncQueueEntry = {
        ...submittingEntry,
        status: 'FAILED',
        lastError: result.message.slice(0, 240),
        lastErrorCode: result.code ?? 'REJECTED',
        updatedAt: getNow(),
      };
      await deps.store.putProfileOutboxEntry(failedEntry);
      return {
        status: 'failed',
        syncedCount,
        failedCount: 1,
        lastSyncedRevision,
        ackedProfileVersion,
        conflictEntry: null,
        lastError: failedEntry.lastError,
        lastErrorCode: failedEntry.lastErrorCode ?? null,
      };
    }

    return {
      status: 'synced',
      syncedCount,
      failedCount: 0,
      lastSyncedRevision,
      ackedProfileVersion,
      conflictEntry: null,
      lastError: null,
      lastErrorCode: null,
    };
  };

  return {
    flushForOwner(params) {
      const owner = normalizeProfileOwnerUserId(params.ownerUserId);
      if (!owner) return runFlush(params);
      const existing = inFlightOwners.get(owner);
      if (existing) {
        return existing;
      }
      const promise = runFlush(params).finally(() => {
        if (inFlightOwners.get(owner) === promise) {
          inFlightOwners.delete(owner);
        }
      });
      inFlightOwners.set(owner, promise);
      return promise;
    },

    async hydrateForOwner(params) {
      const owner = normalizeProfileOwnerUserId(params.ownerUserId);
      if (!owner) {
        return { status: 'anonymous', remoteRecord: null, hydratedAvatarRef: null, message: null, code: null };
      }
      if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
        return { status: 'failed', remoteRecord: null, hydratedAvatarRef: null, message: 'Active account mismatch.', code: 'OWNER_MISMATCH' };
      }
      if (!deps.syncTransport.fetchRemoteProfile) {
        return { status: 'failed', remoteRecord: null, hydratedAvatarRef: null, message: 'Remote profile read endpoint is not configured.', code: 'FETCH_UNAVAILABLE' };
      }

      let fetched: PlayerProfileFetchResult;
      try {
        fetched = await deps.syncTransport.fetchRemoteProfile(owner);
      } catch (err) {
        return {
          status: 'failed',
          remoteRecord: null,
          hydratedAvatarRef: null,
          message: err instanceof Error ? err.message : 'Failed to load remote profile.',
          code: 'NETWORK_ERROR',
        };
      }

      if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
        return { status: 'failed', remoteRecord: null, hydratedAvatarRef: null, message: 'Active account changed during hydration.', code: 'OWNER_MISMATCH' };
      }

      if (!fetched.ok) {
        return {
          status: 'failed',
          remoteRecord: null,
          hydratedAvatarRef: null,
          message: fetched.message,
          code: fetched.code ?? 'FETCH_FAILED',
        };
      }

      if (!fetched.record) {
        return { status: 'not_found', remoteRecord: null, hydratedAvatarRef: null, message: null, code: null };
      }

      const ownerOutbox = await deps.store.listProfileOutbox(owner);
      const hasPendingOutbox = ownerOutbox.some(
        (item) => item.ownerUserId === owner && item.status !== 'SYNCED'
      );
      const isLocalDirty = Boolean(params.localProfile.profileUpdatedOffline) || hasPendingOutbox;
      const conflictCheck = detectProfileRevisionConflict(
        {
          profileVersion: params.localProfile.profileVersion ?? 1,
          lastSyncedRevision: params.localProfile.lastSyncedRevision ?? 0,
          profileUpdatedOffline: isLocalDirty,
        },
        fetched.record.remoteRevision
      );

      if (isLocalDirty) {
        return {
          status: conflictCheck.hasConflict ? 'conflict' : 'skipped_dirty',
          remoteRecord: fetched.record,
          hydratedAvatarRef: null,
          message: conflictCheck.hasConflict
            ? `Remote profile rev ${fetched.record.remoteRevision} differs from unsynced local changes.`
            : 'Unsynced local edits preserved.',
          code: conflictCheck.hasConflict ? 'CONFLICT' : null,
        };
      }

      if (fetched.record.remoteRevision <= (params.localProfile.lastSyncedRevision ?? 0)) {
        return { status: 'up_to_date', remoteRecord: fetched.record, hydratedAvatarRef: null, message: null, code: null };
      }

      let hydratedAvatarRef: PlayerAvatarRef | null = null;
      const snap = fetched.record.snapshot;
      if (snap.avatarKind === 'default') {
        hydratedAvatarRef = {
          ...createDefaultPlayerAvatarRef(params.nowMs ?? getNow()),
          crop: clampAvatarCrop(snap.avatarCrop),
        };
      } else if (
        snap.avatarKind === 'custom' &&
        snap.avatarMediaId &&
        snap.avatarStoragePath
      ) {
        if (!isOwnerScopedAvatarPath(snap.avatarStoragePath, owner)) {
          return {
            status: 'failed',
            remoteRecord: fetched.record,
            hydratedAvatarRef: null,
            message: 'Rejected non-owner-scoped remote avatar path.',
            code: 'AVATAR_OWNER_MISMATCH',
          };
        }
        const existingMedia = await deps.store.getProfileMedia(snap.avatarMediaId);
        if (
          existingMedia &&
          normalizeProfileOwnerUserId(existingMedia.ownerUserId) === owner &&
          existingMedia.remoteStoragePath === snap.avatarStoragePath &&
          existingMedia.uploadStatus === 'uploaded'
        ) {
          hydratedAvatarRef = {
            kind: 'custom',
            assetPath: PLAYER_DEFAULT_PORTRAIT_PATH,
            mediaId: existingMedia.mediaId,
            crop: clampAvatarCrop(snap.avatarCrop),
            mimeType: existingMedia.mimeType,
            width: existingMedia.width,
            height: existingMedia.height,
            sizeBytes: existingMedia.sizeBytes,
            updatedAt: existingMedia.updatedAt,
            uploadStatus: 'uploaded',
          };
        } else if (deps.avatarTransport?.downloadAvatarMedia) {
          const dl = await deps.avatarTransport.downloadAvatarMedia(snap.avatarStoragePath, owner);
          if (normalizeProfileOwnerUserId(params.getCurrentOwnerUserId()) !== owner) {
            return { status: 'failed', remoteRecord: null, hydratedAvatarRef: null, message: 'Active account changed during avatar download.', code: 'OWNER_MISMATCH' };
          }
          if (!dl.ok) {
            return {
              status: 'failed',
              remoteRecord: fetched.record,
              hydratedAvatarRef: null,
              message: dl.message,
              code: dl.code ?? 'AVATAR_DOWNLOAD_FAILED',
            };
          }
          const safeMime = resolveAvatarMimeFromPathOrMetadata(snap.avatarStoragePath, dl.contentType);
          if (!safeMime) {
            return {
              status: 'failed',
              remoteRecord: fetched.record,
              hydratedAvatarRef: null,
              message: 'Remote avatar MIME type or extension is invalid.',
              code: 'INVALID_AVATAR_MIME',
            };
          }
          const encoded = avatarBytesToDataUrl(dl.bytes, safeMime);
          if (!encoded.ok) {
            return {
              status: 'failed',
              remoteRecord: fetched.record,
              hydratedAvatarRef: null,
              message: encoded.message,
              code: 'INVALID_AVATAR_BYTES',
            };
          }
          const now = params.nowMs ?? getNow();
          const stored = await deps.store.putProfileMedia({
            mediaId: snap.avatarMediaId,
            ownerUserId: owner,
            mimeType: safeMime,
            dataUrl: encoded.dataUrl,
            width: 512,
            height: 512,
            sizeBytes: dl.bytes.byteLength,
            crop: clampAvatarCrop(snap.avatarCrop),
            uploadStatus: 'uploaded',
            remoteStoragePath: snap.avatarStoragePath,
            createdAt: now,
            updatedAt: now,
          });
          if (!stored) {
            return {
              status: 'failed',
              remoteRecord: fetched.record,
              hydratedAvatarRef: null,
              message: 'Could not persist downloaded avatar to local storage.',
              code: 'AVATAR_STORE_FAILED',
            };
          }
          hydratedAvatarRef = {
            kind: 'custom',
            assetPath: PLAYER_DEFAULT_PORTRAIT_PATH,
            mediaId: snap.avatarMediaId,
            crop: clampAvatarCrop(snap.avatarCrop),
            mimeType: safeMime,
            sizeBytes: dl.bytes.byteLength,
            updatedAt: now,
            uploadStatus: 'uploaded',
          };
        }
      }

      return {
        status: 'hydrated',
        remoteRecord: fetched.record,
        hydratedAvatarRef,
        message: null,
        code: null,
      };
    },

    async resolveConflictKeepRemote(params) {
      const owner = normalizeProfileOwnerUserId(params.ownerUserId);
      if (!owner) return null;
      const entries = await deps.store.listProfileOutbox(owner);
      const target = entries.find((item) => item.ownerUserId === owner && item.revisionId === params.revisionId && item.status === 'CONFLICT');
      if (!target) return null;
      const updated: PlayerProfileSyncQueueEntry = {
        ...target,
        status: 'SYNCED',
        lastError: null,
        lastErrorCode: null,
        updatedAt: params.nowMs ?? getNow(),
      };
      await deps.store.putProfileOutboxEntry(updated);
      return updated;
    },

    async resolveConflictRebaseLocal(params) {
      const owner = normalizeProfileOwnerUserId(params.ownerUserId);
      if (!owner) return null;
      const entries = await deps.store.listProfileOutbox(owner);
      const target = entries.find((item) => item.ownerUserId === owner && item.revisionId === params.revisionId && item.status === 'CONFLICT');
      if (!target) return null;
      const nextBase = Math.max(target.baseSyncedRevision, target.remoteRevision ?? 0);
      const updated: PlayerProfileSyncQueueEntry = {
        ...target,
        baseSyncedRevision: nextBase,
        status: 'PENDING_LOCAL',
        lastError: null,
        lastErrorCode: null,
        updatedAt: params.nowMs ?? getNow(),
      };
      await deps.store.putProfileOutboxEntry(updated);
      return updated;
    },
  };
}

export function validateAvatarMediaRecord(value: unknown): PlayerAvatarMediaRecord | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.mediaId !== 'string' || raw.mediaId.trim().length < 4) return null;
  if (
    raw.mimeType !== 'image/png' &&
    raw.mimeType !== 'image/jpeg' &&
    raw.mimeType !== 'image/webp'
  ) {
    return null;
  }
  if (
    typeof raw.dataUrl !== 'string' ||
    !/^data:image\/(png|jpeg|webp);base64,/i.test(raw.dataUrl)
  ) {
    return null;
  }
  if (typeof raw.sizeBytes !== 'number' || raw.sizeBytes <= 0 || raw.sizeBytes > PLAYER_AVATAR_LIMITS.maxBytes * 1.5) {
    return null;
  }
  const uploadStatus =
    raw.uploadStatus === 'local_only' ||
    raw.uploadStatus === 'pending_upload' ||
    raw.uploadStatus === 'uploaded' ||
    raw.uploadStatus === 'error'
      ? raw.uploadStatus
      : 'local_only';
  return {
    mediaId: raw.mediaId.trim().slice(0, 128),
    ownerUserId: normalizeProfileOwnerUserId(raw.ownerUserId),
    mimeType: raw.mimeType,
    dataUrl: raw.dataUrl,
    width: typeof raw.width === 'number' && Number.isFinite(raw.width) ? Math.max(1, Math.floor(raw.width)) : 512,
    height: typeof raw.height === 'number' && Number.isFinite(raw.height) ? Math.max(1, Math.floor(raw.height)) : 512,
    sizeBytes: Math.floor(raw.sizeBytes),
    crop: clampAvatarCrop(raw.crop as Partial<PlayerAvatarCrop>),
    uploadStatus,
    remoteStoragePath: typeof raw.remoteStoragePath === 'string' ? raw.remoteStoragePath : null,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? Math.floor(raw.createdAt) : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? Math.floor(raw.updatedAt) : Date.now(),
  };
}

export function validateProfileSyncQueueEntry(value: unknown): PlayerProfileSyncQueueEntry | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.revisionId !== 'string' || raw.revisionId.trim().length < 4) return null;
  if (typeof raw.profileVersion !== 'number' || !Number.isFinite(raw.profileVersion) || raw.profileVersion < 1) return null;
  if (!raw.snapshot || typeof raw.snapshot !== 'object') return null;
  if (!validateProfileSnapshotNoBytes(raw.snapshot)) return null;
  const status =
    raw.status === 'PENDING_LOCAL' ||
    raw.status === 'SUBMITTED' ||
    raw.status === 'SYNCED' ||
    raw.status === 'CONFLICT' ||
    raw.status === 'FAILED'
      ? raw.status
      : 'PENDING_LOCAL';
  const remoteRevision =
    typeof raw.remoteRevision === 'number' && Number.isInteger(raw.remoteRevision) && raw.remoteRevision >= 0
      ? raw.remoteRevision
      : null;
  const remoteSnapshot =
    raw.remoteSnapshot && typeof raw.remoteSnapshot === 'object' && validateProfileSnapshotNoBytes(raw.remoteSnapshot)
      ? sanitizePublicProfileSnapshot(raw.remoteSnapshot)
      : null;
  return {
    revisionId: raw.revisionId.trim().slice(0, 128),
    ownerUserId: normalizeProfileOwnerUserId(raw.ownerUserId),
    profileVersion: Math.floor(raw.profileVersion),
    baseSyncedRevision: typeof raw.baseSyncedRevision === 'number' && Number.isFinite(raw.baseSyncedRevision) ? Math.max(0, Math.floor(raw.baseSyncedRevision)) : 0,
    status,
    attempts: typeof raw.attempts === 'number' && Number.isFinite(raw.attempts) ? Math.max(0, Math.floor(raw.attempts)) : 0,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? Math.floor(raw.createdAt) : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? Math.floor(raw.updatedAt) : Date.now(),
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 240) : null,
    lastErrorCode: typeof raw.lastErrorCode === 'string' ? raw.lastErrorCode.slice(0, 64) : null,
    remoteRevision,
    remoteSnapshot,
    snapshot: raw.snapshot as PublicProfileSyncPayload,
  };
}
