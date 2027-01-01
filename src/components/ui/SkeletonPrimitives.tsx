import { cn } from '../../lib/cn';
import { BvSurface } from './SurfaceKit';
import { BANNER_HEIGHT_CLASS } from './skeletonContract';

export interface SkeletonBlockProps {
  className?: string;
  tone?: 'default' | 'glass';
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

const ROUNDED_MAP: Record<NonNullable<SkeletonBlockProps['rounded']>, string> = {
  sm: 'rounded-[3px]',
  md: 'rounded-[4px]',
  lg: 'rounded-[8px]',
  full: 'rounded-full',
};

/**
 * Atomic decorative shimmer placeholder.
 * Always marked `aria-hidden="true"` so assistive technology never traverses empty bars.
 */
export function SkeletonBlock({
  className,
  tone = 'default',
  rounded = 'md',
}: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'skeleton-shimmer',
        tone === 'glass' && 'skeleton-shimmer--glass',
        ROUNDED_MAP[rounded],
        className
      )}
    />
  );
}

/**
 * Matches `ModuleBanner` outer border, radius, background, and shared height contract.
 */
export function SkeletonBanner({
  minHeightClass = BANNER_HEIGHT_CLASS.compactDefault,
  className,
}: {
  minHeightClass?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-banner="true"
      className={cn(
        'relative flex flex-col justify-end overflow-hidden rounded-[10px] border border-[var(--border-gold)] bg-[var(--bg-surface)] px-4 py-3 sm:px-5 sm:py-3.5',
        minHeightClass,
        className
      )}
    >
      <div className="max-w-xl space-y-2">
        <SkeletonBlock className="h-2.5 w-24 max-w-[40%]" rounded="sm" />
        <SkeletonBlock className="h-6 w-56 max-w-[72%]" />
        <SkeletonBlock className="h-3.5 w-80 max-w-full hidden sm:block" />
      </div>
    </div>
  );
}

export function SkeletonTabBar({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-tabs="true"
      className="flex items-center gap-2 overflow-hidden border-b border-[var(--border-subtle)] pb-2"
    >
      {Array.from({ length: count }, (_, idx) => (
        <SkeletonBlock
          key={idx}
          className={cn(
            'h-8 shrink-0',
            idx === 0 ? 'w-28' : 'w-24',
            idx >= 3 && 'hidden sm:block'
          )}
        />
      ))}
    </div>
  );
}

export function SkeletonToolbar() {
  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-toolbar="true"
      className="flex flex-wrap items-center justify-between gap-2"
    >
      <SkeletonBlock className="h-10 w-full sm:w-72" />
      <div className="hidden items-center gap-2 sm:flex">
        <SkeletonBlock className="h-10 w-28" />
        <SkeletonBlock className="h-10 w-28" />
      </div>
    </div>
  );
}

/**
 * Inset metric placeholders aligned with `BvSurface variant="inset"`.
 */
export function SkeletonMetricStrip({ slots = 4 }: { slots?: 2 | 4 }) {
  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-metrics="true"
      className={cn(
        'grid gap-2.5 sm:gap-3',
        slots === 2 ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'
      )}
    >
      {Array.from({ length: slots }, (_, slot) => (
        <BvSurface
          key={slot}
          variant="inset"
          density="compact"
          className="space-y-2"
        >
          <SkeletonBlock className="h-2.5 w-16 max-w-[70%]" rounded="sm" />
          <SkeletonBlock className="h-5 w-24 max-w-[85%]" />
          <SkeletonBlock className="h-2.5 w-20 max-w-[65%]" rounded="sm" />
        </BvSurface>
      ))}
    </div>
  );
}

export function SkeletonCardGrid({
  columns = 2,
  count = 4,
}: {
  columns?: 1 | 2 | 3;
  count?: number;
}) {
  const gridCols =
    columns === 1
      ? 'grid-cols-1'
      : columns === 3
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-cards="true"
      className={cn('grid gap-3', gridCols)}
    >
      {Array.from({ length: count }, (_, card) => (
        <BvSurface
          key={card}
          variant="surface"
          density="comfortable"
          className={cn('space-y-2.5', card >= 2 && 'hidden sm:block')}
        >
          <SkeletonBlock className="h-4 w-36 max-w-[65%]" />
          <SkeletonBlock className="h-3 w-full" rounded="sm" />
          <SkeletonBlock className="h-3 w-4/5" rounded="sm" />
          <SkeletonBlock className="mt-1 h-8 w-full" />
        </BvSurface>
      ))}
    </div>
  );
}

export function SkeletonTableRows({ rows = 6 }: { rows?: number }) {
  return (
    <BvSurface
      aria-hidden="true"
      data-bv-skeleton-table="true"
      variant="surface"
      density="compact"
      className="space-y-2"
    >
      <div className="grid grid-cols-12 gap-2 border-b border-[var(--border-subtle)] pb-2">
        <SkeletonBlock className="col-span-5 h-3" rounded="sm" />
        <SkeletonBlock className="col-span-3 h-3" rounded="sm" />
        <SkeletonBlock className="col-span-2 h-3 hidden sm:block" rounded="sm" />
        <SkeletonBlock className="col-span-4 sm:col-span-2 h-3" rounded="sm" />
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className={cn(
            'grid grid-cols-12 items-center gap-2 py-1.5 border-b border-[var(--border-subtle)]/50 last:border-b-0',
            row >= 4 && 'hidden sm:grid'
          )}
        >
          <SkeletonBlock className="col-span-5 h-4" />
          <SkeletonBlock className="col-span-3 h-4" />
          <SkeletonBlock className="col-span-2 h-4 hidden sm:block" />
          <SkeletonBlock className="col-span-4 sm:col-span-2 h-4" />
        </div>
      ))}
    </BvSurface>
  );
}

export function SkeletonSectionStack({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      data-bv-skeleton-sections="true"
      className="space-y-3"
    >
      {Array.from({ length: count }, (_, idx) => (
        <BvSurface
          key={idx}
          variant="surface"
          density="comfortable"
          className="space-y-3"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]/70 pb-2.5">
            <div className="space-y-1.5 flex-1">
              <SkeletonBlock className="h-4 w-44 max-w-[60%]" />
              <SkeletonBlock className="h-3 w-72 max-w-[85%]" rounded="sm" />
            </div>
            <SkeletonBlock className="h-8 w-20 shrink-0" />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <SkeletonBlock className="h-9 w-full" />
            <SkeletonBlock className="h-9 w-full" />
          </div>
        </BvSurface>
      ))}
    </div>
  );
}
