import { useState } from 'react';

interface BrandMarkProps {
  size?: 'small' | 'medium' | 'large';
  withWordmark?: boolean;
}

const BRAND_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_2f67c4c1.png`;

/**
 * Sovereign BV Logo: displays the original transparent PNG directly with proportional
 * sizing and no borders, frames, shadows, or edits.
 */
export function BrandMark({ size = 'medium', withWordmark = false }: BrandMarkProps) {
  const [logoError, setLogoError] = useState(false);
  const isCompact = size === 'small';
  const isLarge = size === 'large';

  const imageSizeClass = isLarge
    ? 'h-20 w-20 sm:h-24 sm:w-24'
    : isCompact
      ? 'h-8 w-8'
      : 'h-11 w-11';

  return (
    <div className="inline-flex min-w-0 items-center gap-2.5 sm:gap-3 select-none">
      {!logoError ? (
        <img
          src={BRAND_LOGO_PATH}
          alt="Beyond Vigintillion"
          width={isLarge ? 96 : isCompact ? 32 : 44}
          height={isLarge ? 96 : isCompact ? 32 : 44}
          decoding="async"
          onError={() => setLogoError(true)}
          className={`${imageSizeClass} aspect-square shrink-0 object-contain`}
        />
      ) : (
        <span
          aria-hidden="true"
          className={`text-gold-metallic shrink-0 font-semibold leading-none ${
            isLarge ? 'text-xl tracking-[0.14em]' : isCompact ? 'text-xs tracking-[0.1em]' : 'text-sm tracking-[0.12em]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          BV
        </span>
      )}

      {withWordmark && (
        <span
          className={`whitespace-nowrap font-semibold text-[#E8C875] ${
            isCompact
              ? 'text-[13px] tracking-[0.05em]'
              : 'truncate text-sm tracking-[0.06em] sm:text-base'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Beyond Vigintillion
        </span>
      )}
    </div>
  );
}
