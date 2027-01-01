import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

type GlassElementTag = 'div' | 'section' | 'article' | 'header' | 'aside';

export interface LuxuryGlassCardProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode;
  variant?: 'obsidian' | 'gold';
  /** Optional className applied to the inner content wrapper. */
  contentClassName?: string;
  /** Retained for API compatibility; surfaces now remain flat and static. */
  interactive?: boolean;
  /** @deprecated Specular animation is intentionally disabled in the global surface system. */
  sheen?: boolean;
  /** @deprecated 3D tilt is intentionally disabled in the global surface system. */
  tilt?: boolean;
  /** @deprecated Rotating beams are intentionally disabled in the global surface system. */
  beam?: boolean;
  /** @deprecated Precision frame brackets are disabled to keep surfaces borderless. */
  brackets?: boolean;
  as?: GlassElementTag;
}

export const LuxuryGlassCard = forwardRef<HTMLElement, LuxuryGlassCardProps>(
  function LuxuryGlassCard(
    {
      children,
      className,
      contentClassName,
      variant = 'obsidian',
      interactive = false,
      sheen = false,
      tilt = false,
      beam = false,
      brackets = false,
      as = 'div',
      ...rest
    },
    forwardedRef
  ) {
    // Legacy presentation flags remain accepted so existing call sites are compatible.
    void sheen;
    void tilt;
    void beam;
    void brackets;

    const Component = as;
    return (
      <Component
        ref={forwardedRef as never}
        data-bv-surface="true"
        data-bv-variant={variant === 'gold' ? 'feature' : 'surface'}
        data-bv-interactive={interactive ? 'true' : undefined}
        className={cn(
          'bv-surface',
          variant === 'gold' ? 'bv-surface--feature' : 'bv-surface--surface',
          'bv-surface--comfortable',
          interactive && 'bv-surface--interactive',
          className
        )}
        {...rest}
      >
        <div className={cn('bv-surface__content', contentClassName)}>{children}</div>
      </Component>
    );
  }
);

LuxuryGlassCard.displayName = 'LuxuryGlassCard';
