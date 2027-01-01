import { useMemo, useState } from 'react';
import { Award, Check, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { progressRatio } from '../engine/bigNum';
import { computeAchievementRequirementProgress } from '../engine/AchievementProgress';
import {
  ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP,
  ACHIEVEMENT_TIER_LABELS,
  calculateAchievementRewardMultipliers,
  getAchievementProfileMastery,
  sortAchievementsByProgression,
} from '../engine/AchievementIntelligence';
import { ACHIEVEMENTS, getDynamicMilestoneProgressIndex, getWealthMilestoneTimeline, isWealthMilestoneReached, WEALTH_MILESTONES } from '../engine/data/milestones';
import type { AchievementDef, EconomicSummary, GameState } from '../engine/types';
import { formatMoney } from '../utils/format';
import { paginateItems } from '../utils/uiLogic';
import { WealthEraCarousel } from './ui/WealthEraCarousel';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import { WealthLogScaleChart } from './visuals/WealthLogScaleChart';

interface AchievementsViewProps {
  state: GameState;
  economy?: EconomicSummary;
}

type AchievementCategory = AchievementDef['category'];
type WorkspaceTab = 'achievements' | 'horizon' | 'ladder';

const ACH_CATEGORY_LABELS: Record<AchievementCategory, string> = {
  wealth: 'Wealth',
  empire: 'Empire',
  clicks: 'Clicks',
  synergy: 'Synergy',
  prestige: 'Prestige',
  innovation: 'Innovation',
  supply_chain: 'Supply Chain',
  infrastructure: 'Infrastructure',
  governance: 'Governance',
  markets: 'Capital Markets',
  international_trade: 'International Trade',
  workforce: 'Workforce',
};

const ACH_CATEGORIES: ReadonlyArray<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  ...Object.entries(ACH_CATEGORY_LABELS).map(([id, label]) => ({
    id: id as AchievementCategory,
    label,
  })),
];

export function AchievementsView({ state, economy }: AchievementsViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('achievements');
  const [achCategory, setAchCategory] = useState<'all' | AchievementCategory>('all');
  const [achStatus, setAchStatus] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [achQuery, setAchQuery] = useState('');
  const [ladderFilter, setLadderFilter] = useState<'all' | 'reached' | 'upcoming'>('all');
  const [ladderPage, setLadderPage] = useState(1);

  const validUnlockedIds = useMemo(() => {
    const catalogIds = new Set(ACHIEVEMENTS.map((a) => a.id));
    return new Set(state.achievements.filter((id) => catalogIds.has(id)));
  }, [state.achievements]);

  const mastery = useMemo(
    () => getAchievementProfileMastery([...validUnlockedIds]),
    [validUnlockedIds]
  );

  const multipliers = useMemo(
    () => calculateAchievementRewardMultipliers([...validUnlockedIds]),
    [validUnlockedIds]
  );

  const achievementProgress = useMemo(
    () => computeAchievementRequirementProgress(state, ACHIEVEMENTS, economy),
    [state, economy]
  );

  const filteredAchievements = useMemo(() => {
    const q = achQuery.trim().toLowerCase();
    return sortAchievementsByProgression(ACHIEVEMENTS.filter((ach) => {
      const unlocked = validUnlockedIds.has(ach.id);
      if (achCategory !== 'all' && ach.category !== achCategory) return false;
      if (achStatus === 'unlocked' && !unlocked) return false;
      if (achStatus === 'locked' && unlocked) return false;
      if (q) {
        const hay = `${ach.name} ${ach.description} ${ach.rewardSummary} ${ach.category} ${ach.progressionTier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }));
  }, [validUnlockedIds, achCategory, achStatus, achQuery]);

  const timeline = useMemo(
    () => getWealthMilestoneTimeline(state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones),
    [state.claimedMilestones, state.highestDynamicMilestoneIndex, state.lifetimeEarned]
  );

  const filteredMilestones = useMemo(() => {
    return timeline.filter((ms) => {
      const reached = isWealthMilestoneReached(ms, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones);
      if (ladderFilter === 'reached' && !reached) return false;
      if (ladderFilter === 'upcoming' && reached) return false;
      return true;
    });
  }, [timeline, state.claimedMilestones, state.highestDynamicMilestoneIndex, state.lifetimeEarned, ladderFilter]);

  const pagedMilestones = useMemo(
    () => paginateItems(filteredMilestones, ladderPage, 12),
    [filteredMilestones, ladderPage]
  );

  const dynamicMilestoneCount = getDynamicMilestoneProgressIndex(
    state.lifetimeEarned,
    state.highestDynamicMilestoneIndex,
    state.claimedMilestones
  );
  const reachedBaseMilestoneCount = WEALTH_MILESTONES.filter((milestone) =>
    isWealthMilestoneReached(milestone, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones)
  ).length;
  const totalReachedMilestones = reachedBaseMilestoneCount + dynamicMilestoneCount;
  const hasAchFilters = achCategory !== 'all' || achStatus !== 'all' || achQuery.trim() !== '';

  return (
    <div className="space-y-2.5 max-w-6xl mx-auto pb-2">
      <ModuleBanner
        compact
        minHeightClass="min-h-[80px] sm:min-h-[94px]"
        imageSrc={VISUAL_ASSETS.achievementMonument}
        imageAlt="Monumental obsidian basalt hall illuminated by warm golden zenithal light shafts"
        objectPosition="50% 42%"
        kicker="Sovereign Honors"
        title="Milestones & Achievements"
        description={
          dynamicMilestoneCount > 0
            ? `${totalReachedMilestones} milestones reached (${dynamicMilestoneCount} Omega Horizon) · ${validUnlockedIds.size}/${ACHIEVEMENTS.length} achievements unlocked.`
            : `${reachedBaseMilestoneCount}/${WEALTH_MILESTONES.length} base wealth tiers · ${validUnlockedIds.size}/${ACHIEVEMENTS.length} achievements unlocked.`
        }
        rightSlot={
          <div className="inline-flex items-baseline gap-2 rounded-md border border-[#D4AF37]/30 bg-black/55 px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
            <span className="text-[9.5px] font-sans uppercase tracking-wider text-[var(--text-secondary)]">Honors</span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--accent-champagne)]">
              {validUnlockedIds.size} / {ACHIEVEMENTS.length}
            </span>
          </div>
        }
      />

      {/* Mastery & Active Reward Multipliers */}
      <section
        aria-label="Achievement mastery and reward multipliers"
        className="grid grid-cols-2 lg:grid-cols-4 gap-2"
      >
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Mastery Title</div>
          <div className="truncate text-xs sm:text-sm font-semibold text-[var(--accent-champagne)]">{mastery.nextTitle}</div>
          <div className="text-[10.5px] text-[var(--text-secondary)]">{mastery.categoryCount} active categories</div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)] truncate">Revenue Bonus</span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] shrink-0">
              +{ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP * 100}% cap
            </span>
          </div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[var(--accent-gold-bright)] leading-tight">
            +{(multipliers.effectiveGlobalRevenueBonus * 100).toFixed(1)}%
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full bg-[#D4AF37]"
              style={{
                width: `${Math.min(100, (multipliers.effectiveGlobalRevenueBonus / ACHIEVEMENT_REVENUE_REWARD_SOFT_CAP) * 100)}%`,
              }}
            />
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Click Yield</div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[var(--text-primary)] leading-tight">
            {multipliers.clickIncomeMultiplier.toFixed(2)}×
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] truncate">Compounds across core taps</div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Completion</div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[#D4AF37] leading-tight">
            {mastery.totalCount > 0 ? Math.round((mastery.unlockedCount / mastery.totalCount) * 100) : 0}%
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] tabular-nums">
            {totalReachedMilestones} milestones · {mastery.unlockedCount}/{mastery.totalCount} honors
          </div>
        </div>
      </section>

      {/* Primary Workspace Switcher */}
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Milestones and achievements workspace">
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'achievements'}
          onClick={() => setWorkspaceTab('achievements')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'achievements'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Honors ({filteredAchievements.length})</span>
          <span className="hidden sm:inline">Empire Achievements ({filteredAchievements.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'horizon'}
          onClick={() => setWorkspaceTab('horizon')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'horizon'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Wealth Eras</span>
          <span className="hidden sm:inline">Wealth Horizon &amp; Eras</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'ladder'}
          onClick={() => setWorkspaceTab('ladder')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'ladder'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Ladder ({timeline.length})</span>
          <span className="hidden sm:inline">Wealth Ladder ({timeline.length})</span>
        </button>
      </div>

      {/* Tab 1: Empire Achievements Catalog */}
      {workspaceTab === 'achievements' && (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="min-w-0">
              <h2
                className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Empire Achievements
              </h2>
              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                Ordered Foundation to Omega · global revenue rewards soft-cap at +300%.
              </p>
            </div>

            <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
              <div className="relative flex-1 min-w-0 sm:w-44 sm:flex-none">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={achQuery}
                  onChange={(e) => setAchQuery(e.target.value)}
                  placeholder="Search honors…"
                  aria-label="Search achievements"
                  className="w-full min-h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                />
                {achQuery && (
                  <button
                    type="button"
                    onClick={() => setAchQuery('')}
                    aria-label="Clear achievement search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="inline-flex shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5" role="group" aria-label="Achievement unlock status">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unlocked', label: 'Unlocked' },
                    { id: 'locked', label: 'Locked' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAchStatus(item.id)}
                    aria-pressed={achStatus === item.id}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      achStatus === item.id
                        ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Achievement categories">
            {ACH_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={achCategory === c.id}
                onClick={() => setAchCategory(c.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  achCategory === c.id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {filteredAchievements.length === 0 ? (
            <div className="rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-6 text-center space-y-2.5">
              <div className="text-xs font-medium text-[var(--text-primary)]">No achievements match your filters</div>
              {hasAchFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setAchCategory('all');
                    setAchStatus('all');
                    setAchQuery('');
                  }}
                  className="rounded-md px-3.5 py-1.5 text-xs border border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-[210px] md:max-h-[395px] lg:max-h-[260px] xl:max-h-[390px] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredAchievements.map((ach) => {
                  const unlocked = validUnlockedIds.has(ach.id);
                  const evaluation = achievementProgress.get(ach.id);
                  return (
                    <article
                      key={ach.id}
                      className={`rounded-md bg-[var(--bg-inset)] border p-3 flex flex-col justify-between gap-2 ${
                        unlocked ? 'border-[#D4AF37]/45' : 'border-white/[0.07]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10px] text-[var(--text-muted)] truncate">
                              {ACH_CATEGORY_LABELS[ach.category]} · {ACHIEVEMENT_TIER_LABELS[ach.progressionTier]} ·{' '}
                              <span className="text-[var(--accent-gold-bright)]">{ach.rewardSummary}</span>
                            </div>
                            <h3 className="mt-0.5 text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                              {ach.name}
                            </h3>
                          </div>
                          {unlocked ? (
                            <Check className="w-4 h-4 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <Award className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">
                          {ach.description}
                        </p>
                      </div>

                      {!unlocked && evaluation && evaluation.items.length > 0 && (
                        <div className="border-t border-white/[0.06] pt-2 space-y-1.5">
                          {evaluation.items.map((item, index) => {
                            const percentage = Math.round(Math.max(0, Math.min(1, item.progress)) * 100);
                            return (
                              <div key={`${ach.id}-${item.requirement.type}-${item.requirement.targetId ?? index}`} className="space-y-1">
                                <div className="flex items-baseline justify-between gap-2 text-[10px]">
                                  <span className="text-[var(--text-secondary)] truncate">{item.label}</span>
                                  <span className="shrink-0 font-mono tabular-nums text-[var(--text-secondary)]">
                                    {item.actualFormatted}/{item.targetFormatted} · {item.met ? 'Done' : `${percentage}%`}
                                  </span>
                                </div>
                                <div
                                  className="h-1 overflow-hidden rounded-full bg-white/[0.07]"
                                  role="progressbar"
                                  aria-label={item.label}
                                  aria-valuemin={0}
                                  aria-valuemax={100}
                                  aria-valuenow={percentage}
                                >
                                  <div className="h-full bg-[#D4AF37]/75" style={{ width: percentage + '%' }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Logarithmic Wealth Horizon + Wealth Era Explorer */}
      {workspaceTab === 'horizon' && (
        <div className="space-y-2.5">
          <WealthLogScaleChart state={state} compact />
          <WealthEraCarousel state={state} compact />
        </div>
      )}

      {/* Tab 3: Unbounded Wealth Ladder (Thousand -> Vigintillion -> Googol -> Beyond) */}
      {workspaceTab === 'ladder' && (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Unbounded Wealth Ladder (10³ onward)
              </h2>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                Permanent wealth milestones from Thousand through Vigintillion, Googol, and dynamic Omega tiers.
              </p>
            </div>

            <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5" role="group" aria-label="Wealth ladder filter">
              {(
                [
                  { id: 'all', label: 'All Tiers' },
                  { id: 'reached', label: 'Reached' },
                  { id: 'upcoming', label: 'Upcoming' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setLadderFilter(item.id);
                    setLadderPage(1);
                  }}
                  aria-pressed={ladderFilter === item.id}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    ladderFilter === item.id
                      ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-md bg-[var(--bg-inset)] border border-white/[0.06] max-h-[210px] md:max-h-[400px] lg:max-h-[265px] xl:max-h-[385px] overflow-y-auto divide-y divide-white/[0.06]">
            {pagedMilestones.items.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  No milestones in this filter state
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLadderFilter('all');
                    setLadderPage(1);
                  }}
                  className="rounded-md px-3 py-1.5 text-xs border border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  Show All Tiers
                </button>
              </div>
            ) : (
              pagedMilestones.items.map((ms) => {
                const reached = isWealthMilestoneReached(ms, state.lifetimeEarned, state.highestDynamicMilestoneIndex, state.claimedMilestones);
                const ratio = progressRatio(state.lifetimeEarned, ms.target, false);
                const rewardText = ms.rewardGlobalRevMult
                  ? `${ms.rewardGlobalRevMult}× Revenue`
                  : ms.rewardClickMult
                    ? `${ms.rewardClickMult}× Click`
                    : 'Milestone';

                return (
                  <div
                    key={ms.id}
                    className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[11px] text-[var(--accent-gold)] w-12 shrink-0">
                          {ms.scaleLabel}
                        </span>
                        <span
                          className={`text-xs sm:text-[13px] font-medium truncate ${
                            reached ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {ms.name}
                        </span>
                        {reached && (
                          <Check className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <div className="mt-0.5 sm:pl-14 text-[11px] text-[var(--text-secondary)] truncate">
                        {ms.description}
                      </div>
                    </div>

                    <div className="sm:pl-3 flex items-center justify-between sm:justify-end gap-3 shrink-0 text-[11px] font-mono tabular-nums">
                      <span className="text-[var(--text-secondary)]">{rewardText}</span>
                      <div className="w-20">
                        <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
                          <div
                            className={`h-full origin-left ${reached ? 'bg-[#D4AF37]' : 'bg-[#D4AF37]/55'}`}
                            style={{ transform: `scaleX(${Math.max(0.01, ratio)})` }}
                          />
                        </div>
                      </div>
                      <span className="w-20 text-right text-[var(--text-secondary)]">
                        {formatMoney(ms.target, state.settings)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {pagedMilestones.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="font-mono tabular-nums">
                Showing {pagedMilestones.startIndex + 1}–{pagedMilestones.endIndex} of {pagedMilestones.totalItems} tiers
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagedMilestones.page <= 1}
                  onClick={() => setLadderPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded border border-white/[0.12] px-2.5 py-1 text-[var(--text-secondary)] hover:border-[#D4AF37]/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                  <span>Prev</span>
                </button>
                <span className="px-2 font-mono tabular-nums text-[var(--text-secondary)]">
                  {pagedMilestones.page} / {pagedMilestones.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pagedMilestones.page >= pagedMilestones.totalPages}
                  onClick={() => setLadderPage((p) => Math.min(pagedMilestones.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded border border-white/[0.12] px-2.5 py-1 text-[var(--text-secondary)] hover:border-[#D4AF37]/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
