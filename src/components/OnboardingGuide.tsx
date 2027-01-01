import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Compass, X } from 'lucide-react';
import type { NavTab } from '../engine/types';
import type { OnboardingStepStatus } from '../utils/uiLogic';
import {
  clampSpotlightRect,
  pickVisibleTourTarget,
  resolveTourCardPlacement,
  type TourRect,
} from '../utils/onboarding';
import { isEditableTarget } from './ui/overlayA11y';
import { OverlayPortal } from './ui/OverlayPortal';
import { useOverlayFocus } from './ui/useOverlayFocus';

interface OnboardingChecklistProps {
  steps: readonly OnboardingStepStatus[];
  onNavigate: (tab: NavTab) => void;
  onFocusCore?: () => void;
  onStartTour: () => void;
  onDismiss: () => void;
}

export function OnboardingChecklistCard({
  steps,
  onNavigate,
  onFocusCore,
  onStartTour,
  onDismiss,
}: OnboardingChecklistProps) {
  const completedCount = steps.filter((s) => s.done).length;
  const progressRatio = steps.length > 0 ? completedCount / steps.length : 0;
  const nextStepIndex = steps.findIndex((s) => !s.done);

  return (
    <section
      aria-label="Executive onboarding checklist"
      data-testid="executive-onboarding"
      className="border border-[var(--border-gold)] bg-[var(--bg-surface)]/95 p-4 sm:p-5 space-y-4 backdrop-blur-md"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[var(--accent-gold)]">
            <span>Executive Onboarding</span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
            <span>
              {completedCount} / {steps.length} complete
            </span>
          </div>
          <h2
            className="text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Establish Your Sovereign Foundation
          </h2>
          <div
            role="progressbar"
            aria-label="Onboarding progress"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={completedCount}
            className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-[var(--border-default)]"
          >
            <div
              className="h-full origin-left bg-gradient-to-r from-[#A88932] via-[#D4AF37] to-[#E8C875] transition-transform duration-300"
              style={{ transform: `scaleX(${Math.max(0, progressRatio)})` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="start-product-tour"
            onClick={onStartTour}
            className="inline-flex min-h-[36px] items-center gap-2 rounded-sm bg-[var(--accent-gold)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Start Interactive Tour</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss onboarding checklist"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-sm border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Dismiss</span>
          </button>
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 list-none p-0 m-0">
        {steps.map((step, index) => {
          const isNext = index === nextStepIndex;
          const isDashboardFocusAction = step.targetTab === 'dashboard';
          const canShowPrimaryCta = !step.done && (!isDashboardFocusAction || Boolean(onFocusCore));

          return (
            <li
              key={step.id}
              data-onboarding-step={step.id}
              data-step-state={step.done ? 'done' : isNext ? 'next' : 'pending'}
              className={`border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                step.done
                  ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/[0.08]'
                  : isNext
                    ? 'border-[var(--border-gold-strong)] bg-[var(--bg-inset)]'
                    : 'border-[var(--border-default)] bg-[var(--bg-inset)]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {step.done ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-gold)]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Done</span>
                    </span>
                  ) : isNext ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-gold)]">
                      <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Next</span>
                    </span>
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                </div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {step.title}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  {step.description}
                </p>
              </div>

              {(canShowPrimaryCta || (!step.done && step.secondaryTargetTab && step.secondaryCtaLabel)) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
                  {canShowPrimaryCta && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isDashboardFocusAction && onFocusCore) {
                          onFocusCore();
                        } else {
                          onNavigate(step.targetTab);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-gold)] hover:text-[var(--accent-gold-hover)] hover:underline self-start cursor-pointer"
                    >
                      <span>{step.ctaLabel}</span>
                      <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </button>
                  )}

                  {!step.done && step.secondaryTargetTab && step.secondaryCtaLabel && (
                    <button
                      type="button"
                      onClick={() => onNavigate(step.secondaryTargetTab!)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-gold)] hover:underline self-start cursor-pointer"
                    >
                      <span>{step.secondaryCtaLabel}</span>
                      <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export interface TourStep {
  targets: readonly string[];
  title: string;
  description: string;
  tip: string;
  mobileTip?: string;
}

function buildTourSteps(availableViewsCount: number, sectorCount: number): TourStep[] {
  return [
    {
      targets: ['wealth-core'],
      title: '1. Wealth Core',
      description:
        'Generate liquid capital immediately by clicking the medallion or pressing Space. Upgrades and R&D eventually unlock autonomous Auto Core minting.',
      tip: 'Use seed capital to acquire your first Food & Beverage business.',
      mobileTip: 'Tap the Wealth Core medallion to mint seed capital.',
    },
    {
      targets: ['strategic-advisor'],
      title: '2. Active Directive Advisor',
      description:
        'Audits deficits, DRIP traps, over-capacity branches, supply chain bottlenecks, and ready upgrades in priority order.',
      tip: 'Follow Urgent directives before buying additional units blindly.',
    },
    {
      targets: ['workspace-bar', 'workspace-bar-mobile'],
      title: '3. Quick Jump, Mail, Gifts & Alerts',
      description: `Jump instantly between all ${availableViewsCount} views or ${sectorCount} sectors via Quick Jump (Ctrl/⌘ + K), inspect notifications, or open the Field Manual anytime.`,
      tip: 'Number keys 1–9 also switch main views rapidly on desktop.',
      mobileTip: 'Tap Search for Quick Jump, or tap Deck in the bottom dock for all modules.',
    },
    {
      targets: ['main-nav'],
      title: '4. Primary Command Dock',
      description:
        'Switch between HQ, Empire, Capital, R&D, Legacy, and the full Deck to manage supply chains, treasury, utilities, and expansion.',
      tip: 'Supply chains need Producer, Logistics, and Retail to convert goods into cash.',
    },
    {
      targets: ['wealth-milestone'],
      title: '5. Scaling Beyond Vigintillion (10⁶³)',
      description:
        'Track your logarithmic ascent from Thousands to Vigintillion and Googol (10¹⁰⁰). When ready, Prestige converts run assets into permanent multipliers.',
      tip: 'Your save advances deterministically both in background tabs and while offline.',
    },
  ];
}

interface ProductTourOverlayProps {
  open: boolean;
  onClose: () => void;
  availableViewsCount?: number;
  sectorCount?: number;
}

export function ProductTourOverlay({
  open,
  onClose,
  availableViewsCount = 28,
  sectorCount = 15,
}: ProductTourOverlayProps) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<TourRect | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const tourSteps = useMemo(
    () => buildTourSteps(Math.max(1, availableViewsCount), Math.max(1, sectorCount)),
    [availableViewsCount, sectorCount]
  );

  useOverlayFocus({ open, containerRef: dialogRef, onClose, trapFocus: true, restoreFocus: true });

  useEffect(() => {
    if (!open) return;
    setStepIdx(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      setIsMobileViewport(window.innerWidth < 1024);
      setViewportHeight(window.innerHeight);
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const step = tourSteps[stepIdx];
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let mutationObserver: MutationObserver | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;

    const findAndMeasure = (shouldScroll: boolean) => {
      if (disposed) return false;
      const found = pickVisibleTourTarget<HTMLElement>(step.targets, (target) => {
        const el = document.querySelector(`[data-tour-target="${target}"]`) as HTMLElement | null;
        if (!el) return null;
        const box = el.getBoundingClientRect();
        return {
          element: el,
          rect: { top: box.top, left: box.left, width: box.width, height: box.height },
        };
      });

      if (!found) {
        setRect(null);
        return false;
      }

      if (shouldScroll) {
        const box = found.element.getBoundingClientRect();
        const isFullyInView = box.top >= 0 && box.bottom <= window.innerHeight;
        if (!isFullyInView) {
          found.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }

      const freshBox = found.element.getBoundingClientRect();
      setRect(
        clampSpotlightRect(
          { top: freshBox.top, left: freshBox.left, width: freshBox.width, height: freshBox.height },
          window.innerWidth,
          window.innerHeight,
          4
        )
      );

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver?.disconnect();
        resizeObserver = new ResizeObserver(() => {
          const updated = found.element.getBoundingClientRect();
          if (updated.width > 0 && updated.height > 0) {
            setRect(
              clampSpotlightRect(
                { top: updated.top, left: updated.left, width: updated.width, height: updated.height },
                window.innerWidth,
                window.innerHeight,
                4
              )
            );
          }
        });
        resizeObserver.observe(found.element);
      }

      return true;
    };

    const handleReposition = () => {
      findAndMeasure(false);
    };

    const scheduleRetry = () => {
      if (disposed || retryCount >= 18) return;
      retryCount += 1;
      retryTimer = window.setTimeout(() => {
        if (!findAndMeasure(true)) {
          scheduleRetry();
        }
      }, 100);
    };

    const initialTimer = window.setTimeout(() => {
      if (!findAndMeasure(true)) {
        scheduleRetry();
      }
    }, 40);

    // Re-measure after smooth scrolling settles so spotlight never lags behind.
    const settleTimerA = window.setTimeout(() => findAndMeasure(false), 280);
    const settleTimerB = window.setTimeout(() => findAndMeasure(false), 600);

    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        if (!disposed) findAndMeasure(false);
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      disposed = true;
      window.clearTimeout(initialTimer);
      window.clearTimeout(settleTimerA);
      window.clearTimeout(settleTimerB);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, stepIdx, tourSteps]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setStepIdx((prev) => Math.min(tourSteps.length - 1, prev + 1));
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setStepIdx((prev) => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, tourSteps.length]);

  if (!open) return null;

  const step = tourSteps[stepIdx];
  const isLast = stepIdx === tourSteps.length - 1;
  const cardPlacement = resolveTourCardPlacement(rect, viewportHeight);
  const tipText = isMobileViewport && step.mobileTip ? step.mobileTip : step.tip;

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[95]" role="presentation">
        <div
          className={`absolute inset-0 transition-colors ${rect ? 'bg-transparent' : 'bg-black/68'}`}
          onClick={onClose}
        />

        {/* Coach Mark Spotlight Ring */}
        {rect && (
          <div
            aria-hidden="true"
            data-testid="tour-spotlight-ring"
            className="pointer-events-none fixed z-[96] border-2 border-[#E8C875] transition-[opacity,border-color] duration-150"
            style={{
              top: `${rect.top}px`,
              left: `${rect.left}px`,
              width: `${rect.width}px`,
              height: `${rect.height}px`,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
            }}
          />
        )}

        {/* Guided Tour Card — automatically positioned clear of spotlight */}
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-tour-title"
          data-tour-placement={cardPlacement}
          className={`fixed right-4 left-4 sm:left-auto sm:right-6 z-[97] w-auto sm:w-[400px] border border-[var(--border-gold-strong)] bg-[var(--bg-overlay)] text-[var(--text-primary)] p-5 shadow-2xl space-y-4 ${
            cardPlacement === 'top'
              ? 'top-[max(1rem,env(safe-area-inset-top,0px))] sm:top-6'
              : 'bottom-[max(1rem,env(safe-area-inset-bottom,0px))] sm:bottom-6'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                Guided Tour · Step {stepIdx + 1} of {tourSteps.length}
              </div>
              <h3
                id="product-tour-title"
                className="mt-1 text-base font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {step.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Skip product tour"
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1 -mr-1 -mt-1 cursor-pointer transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-1.5" role="group" aria-label="Tour steps">
            {tourSteps.map((candidate, idx) => (
              <button
                key={candidate.title}
                type="button"
                aria-label={`Go to step ${idx + 1}: ${candidate.title}`}
                aria-current={idx === stepIdx ? 'step' : undefined}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                  idx === stepIdx
                    ? 'bg-[var(--accent-gold)]'
                    : idx < stepIdx
                      ? 'bg-[var(--accent-gold)]/45 hover:bg-[var(--accent-gold)]/75'
                      : 'bg-[var(--border-default)] hover:bg-[var(--border-strong)]'
                }`}
              />
            ))}
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{step.description}</p>
          <div className="border border-[var(--border-gold)] bg-[var(--bg-inset)] p-2.5 text-[11px] font-medium text-[var(--accent-gold)]">
            {tipText}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              Skip tour
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center gap-1 border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                <span>Back</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isLast) onClose();
                  else setStepIdx((prev) => prev + 1);
                }}
                className="inline-flex items-center gap-1 bg-[var(--accent-gold)] px-4 py-1.5 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-hover)] cursor-pointer transition-colors"
              >
                <span>{isLast ? 'Finish Tour' : 'Next'}</span>
                {!isLast && <ArrowRight className="h-3 w-3" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
