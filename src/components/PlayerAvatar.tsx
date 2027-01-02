import { useEffect, useState } from 'react';
import type { PlayerAvatarRef } from '../engine/types';
import {
  PLAYER_DEFAULT_PORTRAIT_PATH,
  clampAvatarCrop,
  normalizeProfileOwnerUserId,
  resolvePlayerPortraitUrl,
} from '../lib/playerProfileSync';
import { getLeaderboardStoreBackend } from '../lib/leaderboardStore';

export interface PlayerAvatarProps {
  avatarRef?: PlayerAvatarRef | null;
  alt?: string;
  sizeClass?: string;
  className?: string;
  customDataUrlOverride?: string | null;
  activeOwnerUserId?: string | null;
}

/**
 * Square 1:1 borderless player portrait renderer.
 * - Uses `/assets/player/player-default-portrait.png` by default.
 * - Loads durable custom portrait bytes from IndexedDB `profile_media` when `kind === 'custom'`.
 * - Enforces owner isolation when `activeOwnerUserId` is supplied.
 * - NEVER falls back to any NPC portrait asset.
 * - Consistent `object-cover object-top` + crop transform at every size (36px–120px+).
 */
export function PlayerAvatar({
  avatarRef,
  alt = 'Player portrait',
  sizeClass = 'h-14 w-14 sm:h-16 sm:w-16',
  className = '',
  customDataUrlOverride,
  activeOwnerUserId,
}: PlayerAvatarProps) {
  const [loadedDataUrl, setLoadedDataUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const mediaId = avatarRef?.kind === 'custom' ? avatarRef.mediaId ?? null : null;

  useEffect(() => {
    setLoadError(false);
    if (customDataUrlOverride !== undefined) {
      setLoadedDataUrl(customDataUrlOverride);
      return;
    }
    if (!mediaId) {
      setLoadedDataUrl(null);
      return;
    }
    let cancelled = false;
    void getLeaderboardStoreBackend()
      .then((store) => store.getProfileMedia(mediaId))
      .then((record) => {
        if (cancelled) return;
        if (!record) {
          setLoadedDataUrl(null);
          return;
        }
        if (activeOwnerUserId !== undefined) {
          const safeActive = normalizeProfileOwnerUserId(activeOwnerUserId);
          const safeRecordOwner = normalizeProfileOwnerUserId(record.ownerUserId);
          if (safeRecordOwner !== null && safeRecordOwner !== safeActive) {
            setLoadedDataUrl(null);
            return;
          }
          if (safeActive === null && safeRecordOwner !== null) {
            setLoadedDataUrl(null);
            return;
          }
        }
        setLoadedDataUrl(record.dataUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedDataUrl(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mediaId, customDataUrlOverride, activeOwnerUserId]);

  const baseUrl = import.meta.env.BASE_URL || '/';
  const fallbackSrc = resolvePlayerPortraitUrl(
    { kind: 'default', assetPath: PLAYER_DEFAULT_PORTRAIT_PATH, updatedAt: 0, uploadStatus: 'local_only' },
    null,
    baseUrl
  );
  const src = loadError
    ? fallbackSrc
    : resolvePlayerPortraitUrl(avatarRef, loadedDataUrl, baseUrl);
  const crop = clampAvatarCrop(avatarRef?.crop);
  const hasCrop = crop.x !== 0 || crop.y !== 0 || crop.zoom !== 1;
  const isCustomActive = !loadError && avatarRef?.kind === 'custom' && Boolean(loadedDataUrl);

  return (
    <div
      className={`relative aspect-square shrink-0 overflow-hidden border border-[var(--border-gold)] bg-[var(--bg-inset)] ${sizeClass} ${className}`}
    >
      <img
        src={src}
        alt={alt}
        loading="eager"
        decoding="async"
        onError={() => setLoadError(true)}
        className="h-full w-full object-cover object-top select-none"
        style={
          hasCrop && (isCustomActive || avatarRef?.kind === 'default')
            ? {
                transform: `translate(${crop.x * 0.35}%, ${crop.y * 0.35}%) scale(${crop.zoom})`,
                transformOrigin: 'center 30%',
              }
            : undefined
        }
      />
    </div>
  );
}
