import type { CSSProperties } from 'react';
import { Award, CheckCircle2, Sparkles, TrendingUp, Unlock, X } from 'lucide-react';
import type { NavTab } from '../../engine/types';
import type {
  FxCalloutEvent,
  FxCelebrationEvent,
  FxIntensity,
  FxParticleSpec,
} from '../../utils/feedbackFx';

export interface ActiveBurst {
  id: string;
  x: number;
  y: number;
  intensity: FxIntensity;
  tone: 'gold' | 'emerald' | 'champagne' | 'amber' | 'crimson';
  particles: FxParticleSpec[];
}

export interface ActiveAura {
  id: string;
  tone: 'gold' | 'emerald' | 'champagne';
  intensity: 'major' | 'legendary';
}

interface FeedbackFxOverlayProps {
  bursts: ActiveBurst[];
  callouts: FxCalloutEvent[];
  aura: ActiveAura | null;
  celebration: FxCelebrationEvent | null;
  onDismissCelebration: () => void;
  onNavigateCelebration?: (tab: NavTab, sectorId?: string) => void;
}

const CALLOUT_TONE_CLASS: Record<FxCalloutEvent['tone'], string> = {
  gold: 'text-[#D4AF37]',
  champagne: 'text-[#E8C875]',
  emerald: 'text-[#E8C875]',
  amber: 'text-[#E8C875]',
  crimson: 'text-[#FFFFFF]',
};

function renderCelebrationIcon(kicker: string) {
  const lower = kicker.toLowerCase();
  if (lower.includes('sector') || lower.includes('module')) {
    return <Unlock className="h-5 w-5 text-[#E8C875]" aria-hidden="true" />;
  }
  if (lower.includes('achievement') || lower.includes('milestone')) {
    return <Award className="h-5 w-5 text-[#E8C875]" aria-hidden="true" />;
  }
  if (lower.includes('merger') || lower.includes('ascension')) {
    return <Sparkles className="h-5 w-5 text-[#E8C875]" aria-hidden="true" />;
  }
  if (lower.includes('research') || lower.includes('acquired')) {
    return <TrendingUp className="h-5 w-5 text-[#E8C875]" aria-hidden="true" />;
  }
  return <CheckCircle2 className="h-5 w-5 text-[#E8C875]" aria-hidden="true" />;
}

export function FeedbackFxOverlay({
  bursts: _bursts,
  callouts,
  aura: _aura,
  celebration,
  onDismissCelebration,
  onNavigateCelebration,
}: FeedbackFxOverlayProps) {
  return (
    <>
      {/* Functional floating transaction callouts (clean ease-out, zero glowing halos or particle clutter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[85] overflow-hidden"
      >
        {callouts.map((c) => (
          <div
            key={c.id}
            data-testid="fx-callout"
            className="absolute flex flex-col items-center whitespace-nowrap animate-fx-callout"
            style={{ left: `${c.x}px`, top: `${c.y}px` } as CSSProperties}
          >
            <span
              className={`font-mono tabular-nums font-bold tracking-tight ${
                c.intensity === 'legendary'
                  ? 'text-xl'
                  : c.intensity === 'major'
                    ? 'text-base'
                    : 'text-sm'
              } ${CALLOUT_TONE_CLASS[c.tone]}`}
            >
              {c.text}
            </span>
            {c.subText && (
              <span className="mt-0.5 font-mono tabular-nums text-[10px] tracking-[0.14em] text-[#A1A1AA]">
                {c.subText}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Sovereign Unlock / Milestone Celebration Banner (non-blocking top-center, restrained ease-out) */}
      {celebration && (
        <div
          key={celebration.id}
          role="status"
          aria-live="polite"
          data-testid="fx-celebration"
          className="fixed left-4 right-4 top-[calc(env(safe-area-inset-top)+4rem)] z-[55] mx-auto w-auto max-w-md overflow-hidden border border-[#735D24] bg-[#101114] shadow-[0_18px_40px_rgba(0,0,0,0.85)] animate-fx-celebration lg:top-6"
        >
          <div
            aria-hidden="true"
            className="h-0.5 w-full bg-[#D4AF37]"
          />

          <div className="relative flex flex-row items-center gap-2.5 px-3 py-2 sm:gap-3.5 sm:px-4 sm:py-3">
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center border border-[#735D24] bg-[#1C1C1E]">
              {renderCelebrationIcon(celebration.kicker)}
            </div>

            <div className="min-w-0 flex-1">
              <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-[0.14em] text-[#D4AF37] truncate">
                {celebration.kicker}
              </div>
              <div
                className="truncate text-xs sm:text-sm font-semibold text-[#E8C875]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {celebration.title}
              </div>
              {celebration.subtitle && (
                <div className="hidden sm:block line-clamp-2 text-[11px] leading-snug text-[#A1A1AA]">
                  {celebration.subtitle}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-1.5">
              {celebration.targetTab && onNavigateCelebration && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigateCelebration(celebration.targetTab!, celebration.targetSectorId);
                    onDismissCelebration();
                  }}
                  className="border border-[#735D24] bg-[#D4AF37]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#E8C875] hover:bg-[#D4AF37] hover:text-[#000000] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {celebration.actionLabel ?? 'View'}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss celebration banner"
                onClick={onDismissCelebration}
                className="inline-flex h-11 w-11 items-center justify-center text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
