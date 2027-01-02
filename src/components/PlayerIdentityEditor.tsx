import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trophy,
  UserRound,
  X,
} from 'lucide-react';
import type { GameState, PlayerAvatarCrop, PlayerAvatarRef, PlayerProfile } from '../engine/types';
import {
  getPlayerCareerProfilePresentation,
  getPlayerSystemVerifiedTitle,
  hasPlayerCompanyOwnership,
  updatePlayerProfile,
} from '../engine/organization';
import {
  PLAYER_DEFAULT_PORTRAIT_PATH,
  PLAYER_PLACEHOLDER_DISPLAY_NAME,
  PLAYER_PROFILE_LIMITS,
  buildProfileSyncPayload,
  clampAvatarCrop,
  createDefaultPlayerAvatarRef,
  resolvePlayerUiDisplayName,
  sanitizeExpertiseTags,
  validateAvatarFileMeta,
  type PlayerAvatarMediaRecord,
  type PlayerProfileSyncQueueEntry,
} from '../lib/playerProfileSync';
import { getLeaderboardStoreBackend } from '../lib/leaderboardStore';
import { generateCausalUuidV4 } from '../engine/causal/syncOutboxBridge';
import {
  createSupabasePlayerAvatarUploadTransport,
  createSupabasePlayerProfileSyncTransport,
  downloadPrivatePlayerAvatar,
  fetchRemotePlayerProfile,
} from '../lib/supabasePlayerProfile';
import {
  hydrateRemotePlayerProfile,
  markProfileRevisionAcknowledged,
  mergeRemoteProfilePayload,
  isolatePlayerProfileForOwner,
  syncPlayerProfileOutbox,
} from '../lib/playerProfileSyncCoordinator';
import { LuxuryButton } from './ui/LuxuryButton';
import { PlayerAvatar } from './PlayerAvatar';
import { personalProfileSchema, executiveProfileSchema } from '../engine/validation/profileSchemas';

interface EmblemOption {
  id: 'crown' | 'landmark' | 'shield' | 'globe' | 'star' | 'briefcase' | 'signature_crest';
  label: string;
  icon: typeof UserRound;
}

interface PlayerIdentityEditorProps {
  mode: 'personal' | 'executive';
  state: GameState;
  profile: PlayerProfile;
  emblems: ReadonlyArray<EmblemOption>;
  availableTitles?: ReadonlyArray<string>;
  onSaveState: (nextState: GameState) => boolean;
  onDirtyChange?: (dirty: boolean) => void;
  activeOwnerUserId?: string | null;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read selected image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function probeImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 512, height: img.naturalHeight || 512 });
    img.onerror = () => resolve({ width: 512, height: 512 });
    img.src = dataUrl;
  });
}

/**
 * Unified Player Identity & Photo Profile Editor shared by BOTH PersonalProfileView and
 * ExecutiveProfileView — single source of truth over `state.playerProfile`.
 *
 * - Keeps earned `title` strictly separated from editable `customHeadline`.
 * - Separates personal `displayName` from optional `companyPublicName`.
 * - Defaults `profileVisibility` to `'private'` and `leaderboardOptIn` to `false`.
 * - Persists custom portraits in IndexedDB `profile_media` (NEVER inside domain RPCs).
 * - Queues structured metadata revisions in IndexedDB `profile_outbox`.
 */
export function PlayerIdentityEditor({
  mode,
  state,
  profile,
  emblems,
  availableTitles = [],
  onSaveState,
  onDirtyChange,
  activeOwnerUserId = null,
}: PlayerIdentityEditorProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initialUiName = resolvePlayerUiDisplayName(profile);
  const careerPresentation = getPlayerCareerProfilePresentation(state);
  const hasCompanyOwnership = hasPlayerCompanyOwnership(state);
  const systemTitle = mode === 'executive' ? getPlayerSystemVerifiedTitle(state) : careerPresentation.value;
  const untouchedFounderName = profile.displayName === 'Founder' && profile.updatedAt <= profile.createdAt;
  const initialBio = profile.updatedAt <= profile.createdAt && profile.biography.startsWith('Founder and strategic owner')
    ? ''
    : profile.biography;
  const safeInitialEmblem = (emblems.some((e) => e.id === profile.emblem) ? profile.emblem : 'crown') as EmblemOption['id'];

  const [displayName, setDisplayName] = useState(initialUiName);
  const [customHeadline, setCustomHeadline] = useState(profile.customHeadline ?? '');
  const [motto, setMotto] = useState(profile.motto ?? '');
  const [location, setLocation] = useState(profile.location ?? '');
  const [biography, setBiography] = useState(initialBio);
  const [expertiseTags, setExpertiseTags] = useState<string[]>(sanitizeExpertiseTags(profile.expertiseTags));
  const [tagDraft, setTagDraft] = useState('');
  const [companyPublicName, setCompanyPublicName] = useState(profile.companyPublicName ?? '');
  const [profileVisibility, setProfileVisibility] = useState<'private' | 'public'>(
    profile.profileVisibility === 'public' ? 'public' : 'private'
  );
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(profile.leaderboardOptIn === true);
  const [selectedEmblem, setSelectedEmblem] = useState<EmblemOption['id']>(safeInitialEmblem);
  const [selectedTitle, setSelectedTitle] = useState(getPlayerSystemVerifiedTitle(state));

  // Avatar editing state
  const currentAvatarRef = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
  const [draftAvatarKind, setDraftAvatarKind] = useState<'default' | 'custom'>(currentAvatarRef.kind);
  const [draftCrop, setDraftCrop] = useState<PlayerAvatarCrop>(clampAvatarCrop(currentAvatarRef.crop));
  const [pendingUpload, setPendingUpload] = useState<{
    dataUrl: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    width: number;
    height: number;
    sizeBytes: number;
    ownerUserId: string | null;
  } | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'pending' | 'synced' | 'conflict' | 'failed'>('idle');
  const [conflictEntry, setConflictEntry] = useState<PlayerProfileSyncQueueEntry | null>(null);
  const [syncRequest, setSyncRequest] = useState(0);
  const latestStateRef = useRef(state);
  const latestSaveRef = useRef(onSaveState);
  const activeOwnerRef = useRef(activeOwnerUserId);
  const lastOwnerKeyRef = useRef(activeOwnerUserId?.trim().toLowerCase() ?? null);
  latestStateRef.current = state;
  latestSaveRef.current = onSaveState;
  activeOwnerRef.current = activeOwnerUserId;

  const avatarRefForKey = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
  const expertiseKey = (profile.expertiseTags ?? []).join('\u0000');
  const cropForKey = clampAvatarCrop(avatarRefForKey.crop);
  const profileSyncKey = [
    hasCompanyOwnership ? 'company-owner' : 'personal-only',
    systemTitle,
    profile.profileVersion ?? 1,
    profile.updatedAt,
    initialUiName,
    profile.customHeadline ?? '',
    profile.motto ?? '',
    profile.location ?? '',
    initialBio,
    expertiseKey,
    profile.companyPublicName ?? '',
    profile.profileVisibility === 'public' ? 'public' : 'private',
    profile.leaderboardOptIn === true ? '1' : '0',
    profile.title,
    safeInitialEmblem,
    avatarRefForKey.kind,
    avatarRefForKey.mediaId ?? '',
    cropForKey.x,
    cropForKey.y,
    cropForKey.zoom,
  ].join('|');
  const lastSyncedKeyRef = useRef<string>(profileSyncKey);

  useEffect(() => {
    let cancelled = false;
    const ownerKey = activeOwnerUserId?.trim().toLowerCase() ?? null;
    if (lastOwnerKeyRef.current !== ownerKey) {
      lastOwnerKeyRef.current = ownerKey;
      setConflictEntry(null);
      setSyncNotice(null);
      setSyncState('idle');
    }
    const synchronizeAndHydrate = async () => {
      let didReceiveServerAck = false;
      try {
        const store = await getLeaderboardStoreBackend();
        const isolation = await isolatePlayerProfileForOwner(
          {
            store,
            getActiveOwnerUserId: () => activeOwnerRef.current ?? null,
            getCurrentProfile: () => latestStateRef.current.playerProfile ?? profile,
            hasCompanyOwnership: () => hasPlayerCompanyOwnership(latestStateRef.current),
            onProfileChanged: (nextProfile) => {
              const latestState = latestStateRef.current;
              const nextState = { ...latestState, playerProfile: nextProfile };
              if (!latestSaveRef.current(nextState)) {
                throw new Error('The active account profile could not be restored safely from local storage.');
              }
              latestStateRef.current = nextState;
            },
          },
          activeOwnerUserId ?? null
        );
        if (cancelled || isolation === 'owner-changed') return;
        if (!activeOwnerUserId) {
          setConflictEntry(null);
          setSyncState('idle');
          setSyncNotice(null);
          return;
        }
        if (store.mode !== 'indexeddb') {
          if (!cancelled) {
            setSyncState('pending');
            setSyncNotice('Saved locally · Sync pending. IndexedDB is unavailable, so cloud sync is paused.');
          }
          return;
        }

        const syncResult = await syncPlayerProfileOutbox(
          {
            store,
            profileTransport: createSupabasePlayerProfileSyncTransport(),
            avatarTransport: createSupabasePlayerAvatarUploadTransport(),
            getActiveOwnerUserId: () => activeOwnerRef.current ?? null,
            onAcknowledged: (entry, remoteRevision) => {
              const latestState = latestStateRef.current;
              const latestProfile = latestState.playerProfile ?? profile;
              const acknowledgedState = {
                ...latestState,
                playerProfile: markProfileRevisionAcknowledged(latestProfile, entry, remoteRevision),
              };
              if (!latestSaveRef.current(acknowledgedState)) {
                throw new Error('Server acknowledged the profile, but its local sync marker could not be saved.');
              }
              latestStateRef.current = acknowledgedState;
            },
          },
          activeOwnerUserId,
          (latestStateRef.current.playerProfile ?? profile).lastSyncedRevision ?? 0
        );
        didReceiveServerAck = syncResult.outcome === 'synced';
        if (cancelled || activeOwnerRef.current?.trim().toLowerCase() !== activeOwnerUserId.trim().toLowerCase()) return;

        if (syncResult.outcome === 'conflict') {
          setConflictEntry(syncResult.entry);
          setSyncState('conflict');
          setSyncNotice(syncResult.entry.lastError ?? 'Profile conflict. Reconcile this revision before syncing newer edits.');
          return;
        }
        if (syncResult.outcome === 'failed') {
          setSyncState('failed');
          setSyncNotice(`Sync failed; your local save is safe. ${syncResult.entry.lastError ?? 'Retry when online.'}`);
          return;
        }
        if (syncResult.outcome === 'owner-changed') return;

        setConflictEntry(null);
        if (syncResult.outcome === 'synced') {
          setSyncState('synced');
          setSyncNotice('Synced');
          setSaveNotice('Synced');
        }

        const hydration = await hydrateRemotePlayerProfile(
          {
            store,
            getActiveOwnerUserId: () => activeOwnerRef.current ?? null,
            getCurrentProfile: () => latestStateRef.current.playerProfile ?? profile,
            hasCompanyOwnership: () => hasPlayerCompanyOwnership(latestStateRef.current),
            fetchRemoteProfile: fetchRemotePlayerProfile,
            downloadAvatar: downloadPrivatePlayerAvatar,
            onHydrated: (hydratedProfile) => {
              const latestState = latestStateRef.current;
              const hydratedState = { ...latestState, playerProfile: hydratedProfile };
              if (!latestSaveRef.current(hydratedState)) {
                throw new Error('Remote profile was fetched but could not be saved locally.');
              }
              latestStateRef.current = hydratedState;
            },
          },
          activeOwnerUserId
        );
        if (cancelled) return;
        if (hydration === 'hydrated') {
          setSyncState('synced');
          setSyncNotice('Synced');
          setSaveNotice('Synced');
        } else if (hydration === 'local-dirty') {
          setSyncState('pending');
          setSyncNotice('Saved locally · Sync pending. Local edits were kept; review the pending revision.');
        } else if (hydration === 'empty' && didReceiveServerAck) {
          setSyncState('synced');
          setSyncNotice('Synced');
          setSaveNotice('Synced');
        }
      } catch (error) {
        if (!cancelled && didReceiveServerAck) {
          setSyncState('synced');
          setSyncNotice('Synced · Remote profile refresh is temporarily unavailable.');
          setSaveNotice('Synced');
        } else if (!cancelled) {
          setSyncState('failed');
          setSyncNotice(`Sync unavailable; your local save is safe. ${error instanceof Error ? error.message : 'Retry when online.'}`);
        }
      }
    };

    void synchronizeAndHydrate();
    return () => {
      cancelled = true;
    };
  }, [activeOwnerUserId, profile.profileVersion, profile.lastSyncedRevision, profile.profileSyncOwnerUserId, syncRequest]);

  // Sync from profile only when form has no unsaved edits AND scalar values actually changed.
  useEffect(() => {
    if (isDirty) return;
    if (lastSyncedKeyRef.current === profileSyncKey) return;
    lastSyncedKeyRef.current = profileSyncKey;
    setDisplayName(initialUiName);
    setCustomHeadline(profile.customHeadline ?? '');
    setMotto(profile.motto ?? '');
    setLocation(profile.location ?? '');
    setBiography(initialBio);
    setExpertiseTags(sanitizeExpertiseTags(profile.expertiseTags));
    setCompanyPublicName(profile.companyPublicName ?? '');
    setProfileVisibility(profile.profileVisibility === 'public' ? 'public' : 'private');
    setLeaderboardOptIn(profile.leaderboardOptIn === true);
    setSelectedEmblem(safeInitialEmblem);
    setSelectedTitle(getPlayerSystemVerifiedTitle(state));
    const nextAvatar = profile.avatarRef ?? createDefaultPlayerAvatarRef(profile.updatedAt);
    setDraftAvatarKind(nextAvatar.kind);
    setDraftCrop(clampAvatarCrop(nextAvatar.crop));
    setPendingUpload(null);
  }, [isDirty, profileSyncKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const markDirty = () => {
    if (!isDirty) {
      setIsDirty(true);
      onDirtyChange?.(true);
    }
    setSaveStatus('idle');
    setSaveNotice(null);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setAvatarError(null);
    const validation = validateAvatarFileMeta({ mimeType: file.type, sizeBytes: file.size });
    if (!validation.ok) {
      setAvatarError(validation.message);
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await probeImageDimensions(dataUrl);
      setPendingUpload({
        dataUrl,
        mimeType: validation.mimeType,
        width: dims.width,
        height: dims.height,
        sizeBytes: file.size,
        ownerUserId: activeOwnerUserId,
      });
      setDraftAvatarKind('custom');
      setDraftCrop({ x: 0, y: 0, zoom: 1 });
      markDirty();
    } catch {
      setAvatarError('Could not load selected portrait image.');
    }
  };

  const handleResetAvatar = () => {
    setPendingUpload(null);
    setDraftAvatarKind('default');
    setDraftCrop({ x: 0, y: 0, zoom: 1 });
    setAvatarError(null);
    markDirty();
  };

  const handleAddTag = () => {
    const cleaned = tagDraft.trim().slice(0, PLAYER_PROFILE_LIMITS.expertiseTagLengthMax);
    if (!cleaned) return;
    if (expertiseTags.length >= PLAYER_PROFILE_LIMITS.expertiseTagsMax) return;
    if (expertiseTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTagDraft('');
      return;
    }
    setExpertiseTags((prev) => [...prev, cleaned]);
    setTagDraft('');
    markDirty();
  };

  const handleRemoveTag = (tag: string) => {
    setExpertiseTags((prev) => prev.filter((item) => item !== tag));
    markDirty();
  };

  const handleSubmit = async (event: FormEvent | undefined, reconcileConflict = false) => {
    event?.preventDefault();
    setFieldErrors({});
    setSaveNotice(null);

    if (conflictEntry && !reconcileConflict) {
      setSyncNotice('A server conflict is paused. Choose “Keep my edits” to submit them as a new revision.');
      setSyncState('conflict');
      return;
    }
    const conflictOwnerKey = conflictEntry?.ownerUserId?.trim().toLowerCase() ?? null;
    const currentProfileOwnerKey = latestStateRef.current.playerProfile?.profileSyncOwnerUserId?.trim().toLowerCase() ?? null;
    if (
      reconcileConflict && conflictEntry &&
      (conflictOwnerKey !== (activeOwnerUserId?.trim().toLowerCase() ?? null) ||
        currentProfileOwnerKey !== conflictOwnerKey)
    ) {
      setSyncState('pending');
      setSyncNotice('The signed-in account changed. Reopen the profile conflict under its original account before reconciling.');
      return;
    }
    if (
      pendingUpload &&
      (pendingUpload.ownerUserId?.trim().toLowerCase() ?? null) !==
        (activeOwnerUserId?.trim().toLowerCase() ?? null)
    ) {
      setSaveStatus('failed');
      setAvatarError('The signed-in account changed. Select the portrait again before saving it.');
      return;
    }

    const candidate = {
      displayName,
      biography,
      customHeadline,
      motto,
      location,
      expertiseTags,
      profileVisibility,
      leaderboardOptIn,
      ...(mode === 'executive' ? { companyPublicName, title: selectedTitle, emblem: selectedEmblem } : {}),
    };

    const parsed = mode === 'executive'
      ? executiveProfileSchema.safeParse(candidate)
      : personalProfileSchema.safeParse(candidate);

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      setSaveStatus('failed');
      setSaveNotice('Review highlighted fields before saving.');
      return;
    }

    setSaveStatus('saving');
    const now = Date.now();
    let nextAvatarRef: PlayerAvatarRef =
      draftAvatarKind === 'default'
        ? {
            ...createDefaultPlayerAvatarRef(now),
            crop: clampAvatarCrop(draftCrop),
          }
        : {
            kind: 'custom',
            assetPath: currentAvatarRef.assetPath || PLAYER_DEFAULT_PORTRAIT_PATH,
            mediaId: currentAvatarRef.mediaId ?? null,
            crop: clampAvatarCrop(draftCrop),
            mimeType: currentAvatarRef.mimeType ?? 'image/png',
            width: currentAvatarRef.width,
            height: currentAvatarRef.height,
            sizeBytes: currentAvatarRef.sizeBytes,
            updatedAt: now,
            uploadStatus: currentAvatarRef.uploadStatus ?? 'pending_upload',
          };

    try {
      const store = await getLeaderboardStoreBackend();
      if (pendingUpload) {
        const mediaId = `avatar-${generateCausalUuidV4()}`;
        const record: PlayerAvatarMediaRecord = {
          mediaId,
          ownerUserId: activeOwnerUserId,
          mimeType: pendingUpload.mimeType,
          dataUrl: pendingUpload.dataUrl,
          width: pendingUpload.width,
          height: pendingUpload.height,
          sizeBytes: pendingUpload.sizeBytes,
          crop: clampAvatarCrop(draftCrop),
          uploadStatus: 'pending_upload',
          remoteStoragePath: null,
          createdAt: now,
          updatedAt: now,
        };
        const stored = await store.putProfileMedia(record);
        if (!stored) {
          setSaveStatus('failed');
          setSaveNotice('Could not persist custom portrait image in browser storage.');
          return;
        }
        nextAvatarRef = {
          kind: 'custom',
          assetPath: PLAYER_DEFAULT_PORTRAIT_PATH,
          mediaId,
          crop: clampAvatarCrop(draftCrop),
          mimeType: pendingUpload.mimeType,
          width: pendingUpload.width,
          height: pendingUpload.height,
          sizeBytes: pendingUpload.sizeBytes,
          updatedAt: now,
          uploadStatus: 'pending_upload',
        };
      }

      const trimmedName = parsed.data.displayName.trim();
      const resolvedDisplayName =
        untouchedFounderName && trimmedName === PLAYER_PLACEHOLDER_DISPLAY_NAME
          ? profile.displayName
          : trimmedName;

      const safeTitle =
        mode === 'executive' && availableTitles.includes(selectedTitle)
          ? selectedTitle
          : getPlayerSystemVerifiedTitle(state);

      let nextState = updatePlayerProfile(
        state,
        {
          displayName: resolvedDisplayName,
          biography: parsed.data.biography,
          customHeadline: parsed.data.customHeadline ?? '',
          motto: parsed.data.motto ?? '',
          location: parsed.data.location ?? '',
          expertiseTags: sanitizeExpertiseTags(parsed.data.expertiseTags),
          profileVisibility: parsed.data.profileVisibility ?? 'private',
          leaderboardOptIn: parsed.data.leaderboardOptIn === true,
          ...(mode === 'executive' ? { companyPublicName: parsed.data.companyPublicName ?? '' } : {}),
          emblem: selectedEmblem,
          title: safeTitle,
          avatarRef: nextAvatarRef,
        },
        now
      );
      const generatedProfile = nextState.playerProfile ?? profile;
      const activeOwnerKey = activeOwnerUserId?.trim().toLowerCase() ?? null;
      const sameProfileOwner = Boolean(activeOwnerKey) &&
        (generatedProfile.profileSyncOwnerUserId?.trim().toLowerCase() ?? null) === activeOwnerKey;
      const ownerBaseRevision = reconcileConflict
        ? conflictEntry?.remoteRevision ?? (sameProfileOwner ? generatedProfile.lastSyncedRevision ?? 0 : 0)
        : sameProfileOwner ? generatedProfile.lastSyncedRevision ?? 0 : 0;
      nextState = {
        ...nextState,
        playerProfile: {
          ...generatedProfile,
          profileSyncOwnerUserId: activeOwnerKey,
          lastSyncedRevision: ownerBaseRevision,
        },
      };

      if (reconcileConflict && conflictEntry?.remoteSnapshot?.profileVersion !== undefined) {
        const newProfile = nextState.playerProfile ?? profile;
        const minimumVersion = Math.floor(conflictEntry.remoteSnapshot.profileVersion) + 1;
        if ((newProfile.profileVersion ?? 1) < minimumVersion) {
          nextState = {
            ...nextState,
            playerProfile: {
              ...newProfile,
              profileVersion: minimumVersion,
              profileUpdatedOffline: true,
            },
          };
        }
      }

      const persisted = onSaveState(nextState);
      if (!persisted) {
        setSaveStatus('failed');
        setSaveNotice('Could not save profile to local storage. Retry after checking storage space.');
        return;
      }
      latestStateRef.current = nextState;

      // Queue structured metadata only; avatar bytes remain isolated in profile_media.
      const savedProfile = nextState.playerProfile ?? profile;
      const revisionId = generateCausalUuidV4();
      const queueEntry: PlayerProfileSyncQueueEntry = {
          revisionId,
          ownerUserId: activeOwnerUserId,
          profileVersion: savedProfile.profileVersion ?? 1,
          baseSyncedRevision: savedProfile.lastSyncedRevision ?? 0,
          status: 'PENDING_LOCAL',
          attempts: 0,
          createdAt: now,
          updatedAt: now,
          lastError: null,
          snapshot: buildProfileSyncPayload(savedProfile, { hasCompanyOwnership: hasPlayerCompanyOwnership(nextState) }),
          remoteRevision: null,
          remoteSnapshot: null,
      };
      await store.putProfileOutboxEntry(queueEntry);

      if (reconcileConflict && conflictEntry) {
        await store.putProfileOutboxEntry({
          ...conflictEntry,
          status: 'RESOLVED',
          updatedAt: now,
          lastError: `Reconciled by explicit local revision ${revisionId}.`,
        });
      }

      setPendingUpload(null);
      setIsDirty(false);
      onDirtyChange?.(false);
      setSaveStatus('saved');
      setSaveNotice(store.mode === 'indexeddb'
        ? `Saved locally · Sync pending (Rev v${savedProfile.profileVersion ?? 1}).`
        : `Saved in session memory (Rev v${savedProfile.profileVersion ?? 1}) · IndexedDB unavailable.`);
      setSyncState('pending');
      setSyncNotice(activeOwnerUserId
        ? 'Saved locally · Sync pending.'
        : 'Saved locally · Sync pending. Sign in to sync; this anonymous revision will not be claimed automatically.');
      if (reconcileConflict) setConflictEntry(null);
      setSyncRequest((request) => request + 1);
    } catch (error) {
      setSaveStatus('failed');
      setSaveNotice(`Profile is saved locally, but its sync queue could not be persisted. Retry Save. ${error instanceof Error ? error.message : ''}`);
    }
  };

  const previewAvatarRef: PlayerAvatarRef =
    draftAvatarKind === 'default'
      ? { ...createDefaultPlayerAvatarRef(), crop: draftCrop }
      : {
          ...currentAvatarRef,
          kind: 'custom',
          crop: draftCrop,
          uploadStatus: pendingUpload ? 'pending_upload' : currentAvatarRef.uploadStatus,
        };

  const inputBase =
    'w-full border bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] outline-none transition-colors';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserRound className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
            {mode === 'executive' ? 'Executive & personal identity' : 'Personal identity & portrait'}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            Rev v{Math.max(1, profile.profileVersion ?? 1)}
          </span>
          {isDirty && (
            <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--led-warning)]">
              Unsaved
            </span>
          )}
        </div>
      </div>

      {/* Portrait & Crop Controls */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
        <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
          <div className="flex flex-col items-center gap-2">
            <PlayerAvatar
              avatarRef={previewAvatarRef}
              customDataUrlOverride={
                draftAvatarKind === 'default'
                  ? null
                  : pendingUpload &&
                      (pendingUpload.ownerUserId?.trim().toLowerCase() ?? null) ===
                        (activeOwnerUserId?.trim().toLowerCase() ?? null)
                    ? pendingUpload.dataUrl
                    : undefined
              }
              ownerUserId={activeOwnerUserId}
              alt={`${displayName || PLAYER_PLACEHOLDER_DISPLAY_NAME} portrait preview`}
              sizeClass="h-24 w-24 sm:h-28 sm:w-28"
            />
            <span className="text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              {draftAvatarKind === 'default'
                ? 'Default portrait'
                : pendingUpload || currentAvatarRef.uploadStatus === 'pending_upload'
                  ? 'Custom · Pending upload'
                  : 'Custom · Local'}
            </span>
          </div>
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => void handleFileChange(e)}
                aria-label="Choose custom portrait image"
              />
              <LuxuryButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Choose portrait</span>
              </LuxuryButton>
              <LuxuryButton
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetAvatar}
                disabled={draftAvatarKind === 'default' && draftCrop.x === 0 && draftCrop.y === 0 && draftCrop.zoom === 1}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset default</span>
              </LuxuryButton>
            </div>
            <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
              Square 1:1 PNG, JPEG, or WebP (max 2 MB). Stored locally in IndexedDB and excluded from domain sync RPCs.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="space-y-1 text-[10px] text-[var(--text-muted)]">
                <span className="flex justify-between">
                  <span>Zoom</span>
                  <span className="font-mono tabular-nums">{draftCrop.zoom.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={draftCrop.zoom}
                  onChange={(e) => {
                    setDraftCrop((prev) => clampAvatarCrop({ ...prev, zoom: Number(e.target.value) }));
                    markDirty();
                  }}
                  className="w-full accent-[var(--accent-gold)]"
                />
              </label>
              <label className="space-y-1 text-[10px] text-[var(--text-muted)]">
                <span className="flex justify-between">
                  <span>Horizontal</span>
                  <span className="font-mono tabular-nums">{draftCrop.x}%</span>
                </span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={draftCrop.x}
                  onChange={(e) => {
                    setDraftCrop((prev) => clampAvatarCrop({ ...prev, x: Number(e.target.value) }));
                    markDirty();
                  }}
                  className="w-full accent-[var(--accent-gold)]"
                />
              </label>
              <label className="space-y-1 text-[10px] text-[var(--text-muted)]">
                <span className="flex justify-between">
                  <span>Vertical</span>
                  <span className="font-mono tabular-nums">{draftCrop.y}%</span>
                </span>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={draftCrop.y}
                  onChange={(e) => {
                    setDraftCrop((prev) => clampAvatarCrop({ ...prev, y: Number(e.target.value) }));
                    markDirty();
                  }}
                  className="w-full accent-[var(--accent-gold)]"
                />
              </label>
            </div>
            {avatarError && (
              <p role="alert" className="text-[10px] text-[var(--led-critical)]">{avatarError}</p>
            )}
          </div>
        </div>
      </div>

      {/* Personal identity stays separate from the owned-company identity. */}
      <div className={'grid gap-3 ' + (mode === 'executive' ? 'sm:grid-cols-2' : 'grid-cols-1')}>
        <div className="space-y-1">
          <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor={'bv-id-name-' + mode}>
            <span>Display name</span>
            <span className="font-mono tabular-nums">{displayName.length}/{PLAYER_PROFILE_LIMITS.displayNameMax}</span>
          </label>
          <input
            id={'bv-id-name-' + mode}
            value={displayName}
            maxLength={PLAYER_PROFILE_LIMITS.displayNameMax}
            onChange={(e) => {
              setDisplayName(e.target.value);
              markDirty();
            }}
            placeholder={PLAYER_PLACEHOLDER_DISPLAY_NAME}
            className={inputBase + ' min-h-10 ' + (fieldErrors.displayName ? 'border-[var(--led-critical)]' : 'border-[var(--border-default)] focus:border-[var(--border-gold)]')}
          />
          {fieldErrors.displayName && <p role="alert" className="text-[10px] text-[var(--led-critical)]">{fieldErrors.displayName}</p>}
        </div>

        {mode === 'executive' && (
          <div className="space-y-1">
            <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-id-company-executive">
              <span>Public company name</span>
              <span className="font-mono tabular-nums">{companyPublicName.length}/{PLAYER_PROFILE_LIMITS.companyPublicNameMax}</span>
            </label>
            <input
              id="bv-id-company-executive"
              value={companyPublicName}
              maxLength={PLAYER_PROFILE_LIMITS.companyPublicNameMax}
              onChange={(e) => {
                setCompanyPublicName(e.target.value);
                markDirty();
              }}
              placeholder="Independent Enterprise"
              className={inputBase + ' min-h-10 border-[var(--border-default)] focus:border-[var(--border-gold)]'}
            />
          </div>
        )}
      </div>
      {mode === 'personal' && (
        <p className="border border-dashed border-[var(--border-subtle)] px-3 py-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
          {hasCompanyOwnership
            ? 'Your company identity is managed separately in the Executive Profile. Your TWENTY 8 position remains independent.'
            : 'Company identity and Executive Profile unlock only after your first business acquisition is recorded.'}
        </p>
      )}

      {/* Earned Title (domain authoritative) vs Editable Custom Headline */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            <Trophy className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>{mode === 'executive' ? 'Earned title (system-verified)' : careerPresentation.label}</span>
          </div>
          {mode === 'executive' && availableTitles.length > 0 ? (
            <select
              id="bv-player-title"
              aria-label="Earned title"
              value={selectedTitle}
              onChange={(e) => {
                setSelectedTitle(e.target.value);
                markDirty();
              }}
              className={`${inputBase} min-h-10 border-[var(--border-default)] focus:border-[var(--border-gold)]`}
            >
              {availableTitles.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex min-h-10 items-center border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--accent-gold-bright)]">
              {mode === 'executive' ? systemTitle : careerPresentation.value}
            </div>
          )}
          {mode === 'personal' && <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">{careerPresentation.detail}</p>}
        </div>

        <div className="space-y-1">
          <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor={`bv-id-headline-${mode}`}>
            <span>Custom headline</span>
            <span className="font-mono tabular-nums">{customHeadline.length}/{PLAYER_PROFILE_LIMITS.customHeadlineMax}</span>
          </label>
          <input
            id={`bv-id-headline-${mode}`}
            value={customHeadline}
            maxLength={PLAYER_PROFILE_LIMITS.customHeadlineMax}
            onChange={(e) => {
              setCustomHeadline(e.target.value);
              markDirty();
            }}
            placeholder="e.g. Industrial strategist"
            className={`${inputBase} min-h-10 ${fieldErrors.customHeadline ? 'border-[var(--led-critical)]' : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'}`}
          />
          {fieldErrors.customHeadline && <p role="alert" className="text-[10px] text-[var(--led-critical)]">{fieldErrors.customHeadline}</p>}
        </div>
      </div>

      {/* Motto & Location */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor={`bv-id-motto-${mode}`}>
            <span>Personal motto</span>
            <span className="font-mono tabular-nums">{motto.length}/{PLAYER_PROFILE_LIMITS.mottoMax}</span>
          </label>
          <input
            id={`bv-id-motto-${mode}`}
            value={motto}
            maxLength={PLAYER_PROFILE_LIMITS.mottoMax}
            onChange={(e) => {
              setMotto(e.target.value);
              markDirty();
            }}
            placeholder="Short guiding principle"
            className={`${inputBase} min-h-10 border-[var(--border-default)] focus:border-[var(--border-gold)]`}
          />
        </div>
        <div className="space-y-1">
          <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor={`bv-id-location-${mode}`}>
            <span>Location (optional)</span>
            <span className="font-mono tabular-nums">{location.length}/{PLAYER_PROFILE_LIMITS.locationMax}</span>
          </label>
          <input
            id={`bv-id-location-${mode}`}
            value={location}
            maxLength={PLAYER_PROFILE_LIMITS.locationMax}
            onChange={(e) => {
              setLocation(e.target.value);
              markDirty();
            }}
            placeholder="e.g. Singapore / Jakarta"
            className={`${inputBase} min-h-10 border-[var(--border-default)] focus:border-[var(--border-gold)]`}
          />
        </div>
      </div>

      {/* Biography */}
      <div className="space-y-1">
        <label className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor={`bv-id-bio-${mode}`}>
          <span>Biography</span>
          <span className="font-mono tabular-nums">{biography.length}/{PLAYER_PROFILE_LIMITS.biographyMax}</span>
        </label>
        <textarea
          id={`bv-id-bio-${mode}`}
          rows={3}
          value={biography}
          maxLength={PLAYER_PROFILE_LIMITS.biographyMax}
          onChange={(e) => {
            setBiography(e.target.value);
            markDirty();
          }}
          placeholder="Shared automatically between your Personal and Executive profile across career transitions."
          className={`${inputBase} resize-y py-2 text-xs leading-relaxed ${fieldErrors.biography ? 'border-[var(--led-critical)]' : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'}`}
        />
        {fieldErrors.biography && <p role="alert" className="text-[10px] text-[var(--led-critical)]">{fieldErrors.biography}</p>}
      </div>

      {/* Expertise Tags */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Tag className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
            Expertise tags
          </span>
          <span className="font-mono tabular-nums">{expertiseTags.length}/{PLAYER_PROFILE_LIMITS.expertiseTagsMax}</span>
        </div>
        <div className="flex gap-2">
          <input
            value={tagDraft}
            maxLength={PLAYER_PROFILE_LIMITS.expertiseTagLengthMax}
            onChange={(e) => setTagDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder="Add tag (e.g. Logistics, Capital Markets)"
            disabled={expertiseTags.length >= PLAYER_PROFILE_LIMITS.expertiseTagsMax}
            className={`${inputBase} min-h-9 flex-1 border-[var(--border-default)] text-xs focus:border-[var(--border-gold)]`}
          />
          <LuxuryButton
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddTag}
            disabled={!tagDraft.trim() || expertiseTags.length >= PLAYER_PROFILE_LIMITS.expertiseTagsMax}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </LuxuryButton>
        </div>
        {expertiseTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {expertiseTags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 border border-[var(--border-gold)] bg-[var(--nav-active-bg)] px-2 py-0.5 text-[10px] text-[var(--accent-champagne)]"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  aria-label={`Remove ${tag}`}
                  className="cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Privacy & Global Leaderboard Consent (Default Private) */}
      <div className="grid gap-2.5 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setProfileVisibility((prev) => (prev === 'private' ? 'public' : 'private'));
            markDirty();
          }}
          aria-pressed={profileVisibility === 'public'}
          className="flex cursor-pointer items-center justify-between gap-2 border border-[var(--border-subtle)] px-3 py-2 text-left transition-colors hover:border-[var(--border-gold)]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)]">
              {profileVisibility === 'public' ? (
                <Eye className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              )}
              Profile visibility: {profileVisibility === 'public' ? 'Public' : 'Private'}
            </div>
            <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
              Email, auth ID, and private data are never exposed.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setLeaderboardOptIn((prev) => !prev);
            markDirty();
          }}
          aria-pressed={leaderboardOptIn}
          className="flex cursor-pointer items-center justify-between gap-2 border border-[var(--border-subtle)] px-3 py-2 text-left transition-colors hover:border-[var(--border-gold)]"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)]">
              {leaderboardOptIn ? (
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              )}
              Global leaderboard: {leaderboardOptIn ? 'Opted in' : 'Private'}
            </div>
            <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
              Requires explicit consent and backend replay activation.
            </p>
          </div>
        </button>
      </div>

      {/* Emblem selector */}
      <div className="space-y-1.5">
        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Personal crest emblem</div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {emblems.map((item) => {
            const Icon = item.icon;
            const active = selectedEmblem === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSelectedEmblem(item.id);
                  markDirty();
                }}
                className={
                  'flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 border px-2 py-1.5 transition-colors ' +
                  (active
                    ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-gold-bright)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]')
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="truncate text-[10px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Save bar */}
      <div className="flex flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <span className="text-[10px] text-[var(--text-muted)]">
          Shared between Personal &amp; Executive views · Offline-first durable storage.
        </span>
        <LuxuryButton
          type="submit"
          variant="gold"
          size="md"
          className="w-full sm:w-auto"
          disabled={saveStatus === 'saving'}
        >
          {saveStatus === 'saving'
            ? 'Saving...'
            : saveStatus === 'saved' && !isDirty
              ? 'Saved'
              : saveStatus === 'failed'
                ? 'Retry Save'
                : 'Save profile'}
        </LuxuryButton>
      </div>
      {saveNotice && (
        <p
          role={saveStatus === 'failed' ? 'alert' : 'status'}
          className={`text-[11px] font-medium ${
            saveStatus === 'failed' ? 'text-[var(--led-critical)]' : 'text-[var(--led-operational)]'
          }`}
        >
          {saveNotice}
        </p>
      )}
      {syncNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            role={syncState === 'failed' || syncState === 'conflict' ? 'alert' : 'status'}
            className={`text-[11px] font-medium ${
              syncState === 'failed' || syncState === 'conflict'
                ? 'text-[var(--led-warning)]'
                : syncState === 'synced'
                  ? 'text-[var(--led-operational)]'
                  : 'text-[var(--text-secondary)]'
            }`}
          >
            {syncNotice}
          </p>
          {conflictEntry?.remoteSnapshot && (
            <p className="w-full text-[10px] text-[var(--text-muted)]">
              Server revision {conflictEntry.remoteRevision ?? 'unknown'}: {conflictEntry.remoteSnapshot.displayName ?? 'Profile'} · {conflictEntry.remoteSnapshot.customHeadline || 'No headline'}
            </p>
          )}
          {conflictEntry && (
            <LuxuryButton
              type="button"
              variant="outline"
              size="sm"
              disabled={saveStatus === 'saving'}
              onClick={() => void handleSubmit(undefined, true)}
            >
              Keep my edits
            </LuxuryButton>
          )}
          {!conflictEntry && activeOwnerUserId && (syncState === 'failed' || syncState === 'pending') && (
            <LuxuryButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSyncRequest((request) => request + 1)}
            >
              Retry sync
            </LuxuryButton>
          )}
        </div>
      )}
    </form>
  );
}
