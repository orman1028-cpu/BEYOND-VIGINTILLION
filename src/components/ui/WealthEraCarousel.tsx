import { useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { progressRatio } from '../../engine/bigNum';
import { getDynamicMilestoneProgressIndex, getWealthMilestoneTimeline, isWealthMilestoneReached } from '../../engine/data/milestones';
import type { GameState, WealthMilestoneDef } from '../../engine/types';
import { formatMoney } from '../../utils/format';

interface WealthEraCarouselProps {
  state: GameState;
  compact?: boolean;
}

interface EraSlide {
  tier: WealthMilestoneDef['visualTier'];
  name: string;
  rangeLabel: string;
  summary: string;
  milestones: WealthMilestoneDef[];
}

const ERA_METADATA: Record<
  WealthMilestoneDef['visualTier'],
  { name: string; rangeLabel: string; summary: string }
> = {
  obsidian: {
    name: 'Obsidian Seed Era',
    rangeLabel: '10³ – 10¹² (Thousand to Trillion)',
    summary: 'Early capital accumulation, domestic enterprises, and initial prestige eligibility.',
  },
  brass: {
    name: 'Brass Commerce Era',
    rangeLabel: '10¹⁵ – 10²⁴ (Quadrillion to Septillion)',
    summary: 'Multi-sector industrial chains, supply logistics, and corporate debt leverage.',
  },
  gold: {
    name: 'Sovereign Gold Era',
    rangeLabel: '10²⁷ – 10³⁶ (Octillion to Undecillion)',
    summary: 'Holding consolidation, sovereign treasury bonds, and cross-sector monopolies.',
  },
  solar: {
    name: 'Solar Conglomerate Era',
    rangeLabel: '10³⁹ – 10⁵⁴ (Duodecillion to Septendecillion)',
    summary: 'Planetary-scale infrastructure, advanced R&D labs, and high-tier cosmic investments.',
  },
  cosmic: {
    name: 'Cosmic Horizon Era',
    rangeLabel: '10⁵⁷ – 10⁶³ (Octodecillion to Vigintillion)',
    summary: 'Approaching and surpassing the 10⁶³ Vigintillion threshold across orbital frontiers.',
  },
  infinity: {
    name: 'Beyond Vigintillion & Googol',
    rangeLabel: '10⁶⁶ – Unbounded Omega Horizons',
    summary: 'Transcendence Energy compounding and unbounded exponential wealth past 10¹⁰⁰.',
  },
};

const TIER_ORDER: WealthMilestoneDef['visualTier'][] = [
  'obsidian',
  'brass',
  'gold',
  'solar',
  'cosmic',
  'infinity',
];

export function WealthEraCarousel({ state, compact = false }: WealthEraCarouselProps) {
  const timeline = getWealthMilestoneTimeline(state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones);
  const dynamicProgressIndex = getDynamicMilestoneProgressIndex(state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones);
  const slides: EraSlide[] = TIER_ORDER.map((tier) => ({
    tier,
    ...ERA_METADATA[tier],
    milestones: timeline.filter((milestone) => milestone.visualTier === tier),
  }));
  const currentEraIdx = slides.findIndex((slide) => slide.milestones.some((milestone) =>
    !isWealthMilestoneReached(milestone, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones)
  ));
  const [activeIndex, setActiveIndex] = useState(() => currentEraIdx >= 0 ? currentEraIdx : slides.length - 1);
  const slide = slides[activeIndex];
  const staticMilestones = slide.milestones.filter((milestone) => milestone.dynamicIndex === undefined);
  const reachedStaticCount = staticMilestones.filter((milestone) =>
    isWealthMilestoneReached(milestone, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones)
  ).length;
  const reachedCount = slide.tier === 'infinity' ? reachedStaticCount + dynamicProgressIndex : slide.milestones.filter((milestone) =>
    isWealthMilestoneReached(milestone, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones)
  ).length;
  const milestoneCount = slide.tier === 'infinity' ? staticMilestones.length + dynamicProgressIndex : slide.milestones.length;
  const lastMilestone = slide.milestones[slide.milestones.length - 1];
  const eraRatio = lastMilestone ? progressRatio(state.lifetimeEarned, lastMilestone.target, false) : 1;
  const hasDynamicMilestones = slide.milestones.some((milestone) => milestone.dynamicIndex !== undefined);
  const visibleMilestones = hasDynamicMilestones ? slide.milestones.slice(-4) : slide.milestones.slice(0, 4);

  return (
    <section
      aria-label="Wealth era progression explorer"
      className={`rounded-lg border border-white/[0.08] bg-[var(--bg-surface)] ${
        compact ? 'p-3 sm:p-4 space-y-2.5' : 'p-5 space-y-4'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10.5px] text-[#D4AF37] truncate">
            Era {activeIndex + 1} of {slides.length} · {slide.rangeLabel}
          </div>
          <h2
            className={`${compact ? 'text-base' : 'mt-0.5 text-lg'} font-semibold text-[#E8C875]`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {slide.name}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            aria-label="Previous wealth era"
            onClick={() => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length)}
            className={`inline-flex items-center justify-center rounded border border-white/[0.12] text-neutral-300 hover:border-[#D4AF37]/60 hover:text-white cursor-pointer ${
              compact ? 'h-8 w-8' : 'h-9 w-9'
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1 px-1" role="tablist" aria-label="Select wealth era">
            {slides.map((item, idx) => (
              <button
                key={item.tier}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={item.name}
                onClick={() => setActiveIndex(idx)}
                className="py-2 px-0.5 inline-flex items-center cursor-pointer"
              >
                <span
                  className={`block h-1.5 rounded-full transition-[background-color,width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    idx === activeIndex ? 'w-5 bg-[#D4AF37]' : 'w-1.5 bg-white/[0.20] hover:bg-white/[0.40]'
                  }`}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Next wealth era"
            onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
            className={`inline-flex items-center justify-center rounded border border-white/[0.12] text-neutral-300 hover:border-[#D4AF37]/60 hover:text-white cursor-pointer ${
              compact ? 'h-8 w-8' : 'h-9 w-9'
            }`}
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className={`${compact ? 'text-[11px] leading-snug' : 'text-xs leading-relaxed'} text-neutral-400`}>
        {slide.summary}
      </p>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-400">
          <span>
            {reachedCount} / {milestoneCount} milestones reached in era
          </span>
          <span className="text-[#E8C875]">{(eraRatio * 100).toFixed(1)}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
          <div
            className="h-full bg-[#D4AF37] origin-left transition-transform duration-300"
            style={{ transform: `scaleX(${Math.max(0.01, eraRatio)})` }}
          />
        </div>
      </div>

      <div className={`grid grid-cols-2 lg:grid-cols-4 ${compact ? 'gap-2 pt-0.5' : 'gap-2.5 pt-1'}`}>
        {visibleMilestones.map((m) => {
          const reached = isWealthMilestoneReached(m, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones);
          return (
            <div
              key={m.id}
              className={`min-w-0 rounded-md border ${compact ? 'p-2.5' : 'p-3'} text-xs ${
                reached ? 'border-[#D4AF37]/40 bg-[#D4AF37]/[0.05]' : 'border-white/[0.07] bg-[#1C1C1E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] text-[#D4AF37]">{m.scaleLabel}</span>
                {reached && <Check className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" aria-hidden="true" />}
              </div>
              <div className="mt-0.5 font-medium text-neutral-100 truncate">{m.name}</div>
              <div className="mt-0.5 font-mono text-[10.5px] text-neutral-400 tabular-nums">
                {formatMoney(m.target, state.settings)}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
