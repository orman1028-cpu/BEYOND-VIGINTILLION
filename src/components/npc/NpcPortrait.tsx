import { useState } from 'react';
import { resolveNpcPortraitUrl } from '../../engine/npc/portraitManifest';
import type { NpcMasterProfile } from '../../engine/npc/socialTypes';

interface NpcPortraitProps {
  profile: NpcMasterProfile;
  className?: string;
  sizeClassName?: string;
  eager?: boolean;
}

/**
 * Pure borderless square NPC portrait component.
 * STRICT BORDER EXCLUSION: no circular gold frames, rings, borders, badges,
 * nameplates, text overlays, or decorative ornaments around the portrait image.
 *
 * When a portrait asset is marked 'pending' (not yet generated) or fails to
 * load, renders a clean neutral dark-charcoal studio initials plate so zero
 * duplicate faces and zero broken image frames ever appear.
 */
export function NpcPortrait({
  profile,
  className = '',
  sizeClassName = 'w-full aspect-square',
  eager = false,
}: NpcPortraitProps) {
  const [failed, setFailed] = useState(false);
  const src = resolveNpcPortraitUrl(profile.portrait, import.meta.env.BASE_URL);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={`${profile.fullName} portrait pending generation`}
        className={`relative flex items-center justify-center bg-[#18181B] select-none overflow-hidden ${sizeClassName} ${className}`}
      >
        <span className="font-display text-xl sm:text-2xl tracking-wider text-[#A1A1AA]">
          {profile.initials}
        </span>
      </div>
    );
  }

  return (
    <div className={`relative bg-[#18181B] overflow-hidden ${sizeClassName} ${className}`}>
      <img
        src={src}
        alt={`Portrait of ${profile.fullName}, ${profile.occupation}`}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover object-top block"
      />
    </div>
  );
}
