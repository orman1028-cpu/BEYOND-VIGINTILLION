import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { cn } from '../../lib/cn';
import {
  getPlaystageContentClass,
  resolveModuleSkeletonSpec,
  type SkeletonArchetype,
} from './skeletonContract';
import {
  SkeletonBanner,
  SkeletonBlock,
  SkeletonCardGrid,
  SkeletonMetricStrip,
  SkeletonSectionStack,
  SkeletonTabBar,
  SkeletonTableRows,
  SkeletonToolbar,
} from './SkeletonPrimitives';
import { BvSurface } from './SurfaceKit';

const DEFAULT_SLOW_LOAD_TIMEOUT_MS = 8000;

export interface ModuleSkeletonProps {
  /** Active route/module id (e.g. 'banking', 'map', 'dashboard') for pixel-aligned layout fidelity. */
  moduleId?: string;
  /** Optional visible label for the module being loaded (e.g. 'Banking'). */
  label?: string;
  /** Explicit archetype override when rendering outside the main route switch. */
  archetype?: SkeletonArchetype;
  /** Delay before revealing the inline slow-connection reload affordance. */
  slowTimeoutMs?: number;
}

export function ModuleSkeleton({
  moduleId,
  label,
  archetype,
  slowTimeoutMs = DEFAULT_SLOW_LOAD_TIMEOUT_MS,
}: ModuleSkeletonProps = {}) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    setIsSlow(false);
    const timer = window.setTimeout(() => {
      setIsSlow(true);
    }, slowTimeoutMs);
    return () => window.clearTimeout(timer);
  }, [moduleId, slowTimeoutMs]);

  const spec = resolveModuleSkeletonSpec(moduleId, archetype);
  const statusText = label
    ? isSlow
      ? `Still loading ${label}…`
      : `Loading ${label}…`
    : isSlow
      ? 'Still loading module…'
      : 'Loading module…';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label ? `Loading ${label}` : 'Loading module'}
      data-bv-skeleton-module={moduleId ?? 'default'}
      data-bv-skeleton-archetype={spec.archetype}
      className={cn(
        getPlaystageContentClass(moduleId),
        'space-y-3 sm:space-y-4',
        spec.archetype === 'hero_dashboard' && 'px-3 py-4 sm:px-6 sm:py-6'
      )}
    >
      {/* Reserved single-row status header: slow-load hint & Reload button mount inline to prevent vertical CLS */}
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-[var(--accent-gold)] motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span className="truncate text-xs font-medium tracking-[0.04em] text-[var(--accent-champagne)]">
            {statusText}
          </span>
        </div>

        {isSlow && (
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="hidden text-[11px] text-[var(--text-secondary)] md:inline">
              Slow connection — wait or reload.
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-[4px] border border-[var(--border-gold)] bg-[#D4AF37]/10 px-3 py-1 text-[11px] font-semibold text-[var(--accent-champagne)] transition-colors hover:bg-[#D4AF37]/20 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Reload</span>
            </button>
          </div>
        )}
      </div>

      {spec.archetype === 'hero_dashboard' ? (
        <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5 py-4 sm:py-8">
          <SkeletonBlock className="h-3 w-36" rounded="sm" />
          <SkeletonBlock className="h-10 w-72 max-w-[85%]" />
          <SkeletonBlock
            aria-hidden="true"
            className="h-44 w-44 sm:h-56 sm:w-56"
            rounded="full"
            tone="glass"
          />
          <div className="w-full">
            <SkeletonMetricStrip slots={4} />
          </div>
          <div className="w-full">
            <SkeletonCardGrid columns={2} count={2} />
          </div>
        </div>
      ) : (
        <>
          <SkeletonBanner minHeightClass={spec.bannerHeightClass} />

          {spec.showTabs && <SkeletonTabBar count={spec.tabCount ?? 4} />}
          {spec.showToolbar && <SkeletonToolbar />}
          {(spec.metricSlots === 2 || spec.metricSlots === 4) && (
            <SkeletonMetricStrip slots={spec.metricSlots} />
          )}

          {spec.archetype === 'map_war_room' ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <BvSurface
                aria-hidden="true"
                variant="surface"
                density="compact"
                className="lg:col-span-8 min-h-[340px] sm:min-h-[420px] flex flex-col justify-between"
              >
                <SkeletonBlock className="h-6 w-44" />
                <SkeletonBlock className="h-56 sm:h-72 w-full" rounded="lg" tone="glass" />
                <SkeletonBlock className="h-4 w-64 max-w-[80%]" rounded="sm" />
              </BvSurface>
              <div className="lg:col-span-4 space-y-3">
                <SkeletonCardGrid columns={1} count={2} />
              </div>
            </div>
          ) : spec.archetype === 'ledger_table' ? (
            <SkeletonTableRows rows={spec.tableRows ?? 6} />
          ) : spec.archetype === 'section_stack' ? (
            <SkeletonSectionStack count={spec.sectionCount ?? 3} />
          ) : (
            <SkeletonCardGrid columns={spec.cardColumns} count={spec.cardCount} />
          )}
        </>
      )}
    </div>
  );
}
