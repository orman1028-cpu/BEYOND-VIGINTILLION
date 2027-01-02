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
  | 'RESOLVED'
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
  snapshot: PublicProfileSyncPayload;
  remoteRevision?: number | null;
  remoteSnapshot?: Partial<PublicProfileSyncPayload> | null;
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
  avatarCrop: PlayerAvatarCrop;
  profileVersion: number;
}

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
 * Typed transport seam for future profile sync backend adapter.
 * Intentionally does NOT bind to any undeployed Supabase RPC name.
 */
export interface PlayerProfileSyncTransport {
  upsertProfileRevision(
    entry: PlayerProfileSyncQueueEntry,
    ownerUserId: string
  ): Promise<
    | { outcome: 'synced'; remoteRevision: number }
    | { outcome: 'conflict'; remoteRevision: number; remoteSnapshot?: Partial<PublicProfileSyncPayload> }
    | { outcome: 'rejected'; message: string }
  >;
}

/**
 * Typed transport seam for future Object Storage avatar upload adapter.
 * Intentionally does NOT upload image bytes through domain command RPCs.
 */
export interface PlayerAvatarUploadTransport {
  uploadAvatarMedia(
    record: PlayerAvatarMediaRecord,
    ownerUserId: string
  ): Promise<{ ok: true; remoteStoragePath: string } | { ok: false; message: string }>;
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
  options: { hasCompanyOwnership?: boolean } = {}
): PublicProfileSyncPayload {
  const avatarRef = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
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
    ownerUserId: typeof raw.ownerUserId === 'string' && raw.ownerUserId.trim() ? raw.ownerUserId.trim().toLowerCase() : null,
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
  const status =
    raw.status === 'PENDING_LOCAL' ||
    raw.status === 'SUBMITTED' ||
    raw.status === 'SYNCED' ||
    raw.status === 'CONFLICT' ||
    raw.status === 'RESOLVED' ||
    raw.status === 'FAILED'
      ? raw.status
      : 'PENDING_LOCAL';
  return {
    revisionId: raw.revisionId.trim().slice(0, 128),
    ownerUserId: typeof raw.ownerUserId === 'string' && raw.ownerUserId.trim() ? raw.ownerUserId.trim().toLowerCase() : null,
    profileVersion: Math.floor(raw.profileVersion),
    baseSyncedRevision: typeof raw.baseSyncedRevision === 'number' && Number.isFinite(raw.baseSyncedRevision) ? Math.max(0, Math.floor(raw.baseSyncedRevision)) : 0,
    status,
    attempts: typeof raw.attempts === 'number' && Number.isFinite(raw.attempts) ? Math.max(0, Math.floor(raw.attempts)) : 0,
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? Math.floor(raw.createdAt) : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? Math.floor(raw.updatedAt) : Date.now(),
    lastError: typeof raw.lastError === 'string' ? raw.lastError.slice(0, 240) : null,
    snapshot: raw.snapshot as PublicProfileSyncPayload,
    remoteRevision:
      typeof raw.remoteRevision === 'number' && Number.isSafeInteger(raw.remoteRevision) && raw.remoteRevision >= 0
        ? raw.remoteRevision
        : null,
    remoteSnapshot:
      raw.remoteSnapshot && typeof raw.remoteSnapshot === 'object' && !Array.isArray(raw.remoteSnapshot)
        ? raw.remoteSnapshot as Partial<PublicProfileSyncPayload>
        : null,
  };
}
