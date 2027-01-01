import { useState, type ReactNode } from 'react';
import { BANNER_HEIGHT_CLASS } from '../ui/skeletonContract';

interface ModuleBannerProps {
  imageSrc: string;
  imageAlt: string;
  kicker?: string;
  title: string;
  description?: string;
  rightSlot?: ReactNode;
  children?: ReactNode;
  minHeightClass?: string;
  objectPositionClass?: string;
  objectPosition?: string;
  compact?: boolean;
}

export function ModuleBanner({
  imageSrc,
  imageAlt,
  kicker,
  title,
  description,
  rightSlot,
  children,
  minHeightClass,
  objectPositionClass = 'object-center',
  objectPosition,
  compact = false,
}: ModuleBannerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const resolvedMinHeight =
    minHeightClass ?? (compact ? BANNER_HEIGHT_CLASS.compactDefault : BANNER_HEIGHT_CLASS.full);

  return (
    <section
      className={`bv-module-banner relative overflow-hidden rounded-[10px] border border-[var(--border-gold)] bg-[var(--bg-surface)] shadow-[0_18px_46px_-28px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(232,200,117,0.08)] ${resolvedMinHeight}`}
    >
      {!imgFailed ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => setImgLoaded(true)}
          onError={() => setImgFailed(true)}
          className={`absolute inset-0 h-full w-full object-cover ${objectPosition ? '' : objectPositionClass} ${imgLoaded ? 'opacity-84' : 'opacity-0'} transition-opacity duration-300 motion-reduce:transition-none`}
          style={objectPosition ? { objectPosition } : undefined}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 78% 26%, rgba(212,175,55,0.12), transparent 56%), linear-gradient(135deg, #101114 0%, #000000 100%)',
          }}
        />
      )}

      {/* Measured AMOLED Obsidian scrim: crisp left text contrast (>= 4.5:1) while preserving right-side focal artwork */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.93) 0%, rgba(0,0,0,0.68) 46%, rgba(0,0,0,0.22) 100%), linear-gradient(180deg, rgba(0,0,0,0.14) 0%, rgba(0,0,0,0.72) 100%)',
        }}
      />

      {/* Subtle brushed-gold atmospheric horizon hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#D4AF37]/55 via-[#E8C875]/22 to-transparent"
      />

      <div className={`relative z-10 flex h-full flex-col justify-end ${compact ? 'gap-2 px-4 py-3 sm:px-5 sm:py-3.5' : 'gap-4 p-5 sm:p-7'}`}>
        <div className={`flex flex-col ${compact ? 'gap-2 sm:flex-row sm:items-center sm:justify-between' : 'gap-4 lg:flex-row lg:items-end lg:justify-between'}`}>
          <div className={`max-w-2xl ${compact ? 'space-y-0.5' : 'space-y-1.5'}`}>
            {kicker && (
              <div className="bv-module-banner__kicker text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.14em] text-[#D4AF37]">
                {kicker}
              </div>
            )}
            <h1
              className={`bv-module-banner__title font-semibold text-[#E8C875] ${compact ? 'text-lg sm:text-2xl leading-tight' : 'text-2xl sm:text-3xl'}`}
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {title}
            </h1>
            {description && (
              <p className={`bv-module-banner__description leading-snug text-[#A1A1AA] ${compact ? 'text-[11px] sm:text-xs line-clamp-1' : 'text-xs sm:text-sm leading-relaxed'}`}>
                {description}
              </p>
            )}
          </div>

          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
        {children}
      </div>
    </section>
  );
}
