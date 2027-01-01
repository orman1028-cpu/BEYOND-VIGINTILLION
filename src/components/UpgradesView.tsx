import { useMemo, useState } from 'react';
import { Check, Lock, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { gte } from '../engine/bigNum';
import { UPGRADES } from '../engine/data/upgrades';
import { RESEARCH_NODES } from '../engine/data/research';
import { buildEconomyRequirementContext, evaluateRequirements } from '../engine/requirements';
import type { EconomicSummary, GameState, UpgradeCategory } from '../engine/types';
import { formatMoney } from '../utils/format';
import { getCatalogInvestmentPrice } from '../engine/globalBusinessValuation';
import { RequirementList } from './RequirementList';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface UpgradesViewProps {
  state: GameState;
  economy: EconomicSummary;
  onBuyUpgrade: (upgradeId: string) => void;
}

type AvailabilityFilter = 'all' | 'ready' | 'locked';

const TIERS: ReadonlyArray<UpgradeCategory> = ['business', 'corporate', 'global', 'cosmic'];
const RESEARCH_MANAGED_UPGRADE_IDS = new Set(
  RESEARCH_NODES.flatMap((node) => node.legacyUpgradeIds ?? [])
);
const PAGE_STEP = 12;

export function UpgradesView({ state, economy, onBuyUpgrade }: UpgradesViewProps) {
  const [category, setCategory] = useState<'all' | UpgradeCategory>('all');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [hideOwned, setHideOwned] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const reqCtx = useMemo(
    () => buildEconomyRequirementContext(state, economy),
    [state, economy]
  );

  // New purchases of legacy Auto Core upgrades flow through R&D; already-owned ones remain visible.
  const availableUpgrades = useMemo(
    () => UPGRADES.filter((u) => !RESEARCH_MANAGED_UPGRADE_IDS.has(u.id) || state.upgrades.includes(u.id)),
    [state.upgrades]
  );

  const evaluatedAll = useMemo(() => {
    return availableUpgrades.map((up) => {
      const owned = state.upgrades.includes(up.id);
      const ev = evaluateRequirements(up.requirements, reqCtx);
      const upgradeCost = getCatalogInvestmentPrice('UPGRADE', up.id, up.cost);
      const hasCash = gte(state.cash, upgradeCost);
      const canBuy = !owned && ev.met && hasCash;
      return { up, owned, ev, hasCash, canBuy, upgradeCost };
    });
  }, [availableUpgrades, state.upgrades, state.cash, reqCtx]);

  const tierStats = useMemo(() => {
    return TIERS.map((tier) => {
      const items = evaluatedAll.filter((entry) => entry.up.category === tier);
      const done = items.filter((entry) => entry.owned).length;
      const ready = items.filter((entry) => entry.canBuy).length;
      const pct = items.length > 0 ? (done / items.length) * 100 : 0;
      return { tier, total: items.length, done, ready, pct };
    });
  }, [evaluatedAll]);

  const ownedCount = evaluatedAll.filter((e) => e.owned).length;
  const readyCount = evaluatedAll.filter((e) => e.canBuy).length;
  const lockedCount = evaluatedAll.filter((e) => !e.owned && !e.canBuy).length;
  const totalPct = availableUpgrades.length > 0 ? (ownedCount / availableUpgrades.length) * 100 : 0;

  const filteredUpgrades = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedAll.filter(({ up, owned, canBuy }) => {
      if (category !== 'all' && up.category !== category) return false;
      if (hideOwned && owned) return false;
      if (availability === 'ready' && !canBuy) return false;
      if (availability === 'locked' && (owned || canBuy)) return false;
      if (q) {
        const hay = `${up.name} ${up.description} ${up.effectSummary} ${up.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [evaluatedAll, category, hideOwned, availability, searchQuery]);

  const hasFilters = category !== 'all' || hideOwned || availability !== 'all' || searchQuery.trim() !== '';
  const shouldPaginate = !searchQuery.trim() && category === 'all';
  const displayedUpgrades = shouldPaginate ? filteredUpgrades.slice(0, visibleLimit) : filteredUpgrades;
  const remainingCount = filteredUpgrades.length - displayedUpgrades.length;

  const resetFilters = () => {
    setCategory('all');
    setAvailability('all');
    setHideOwned(false);
    setSearchQuery('');
    setVisibleLimit(PAGE_STEP);
  };

  return (
    <div className="bv-upgrades-view mx-auto max-w-6xl space-y-4">
      {/* Compact Engineering Studio Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[80px] sm:min-h-[92px]"
        imageSrc={VISUAL_ASSETS.creatorStudioAtelier}
        imageAlt="Architectural dark engineering atelier illuminated by soft champagne-gold lighting"
        objectPosition="66% 52%"
        kicker="Optimization · Systems"
        title="Deterministic Upgrades"
        description={`Strict AND logic · Zero randomness · ${ownedCount} / ${availableUpgrades.length} acquired (${totalPct.toFixed(0)}%)`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
            {readyCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAvailability('ready');
                  setCategory('all');
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[6px] border border-[var(--border-gold-strong)] bg-black/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent-gold-bright)] backdrop-blur-sm cursor-pointer"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {readyCount} ready
              </button>
            )}
            <div className="rounded-[6px] border border-white/15 bg-black/55 px-3 py-1 text-left backdrop-blur-sm sm:text-right">
              <div className="text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Corporate cash</div>
              <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--accent-champagne)]">
                {formatMoney(state.cash, state.settings)}
              </div>
            </div>
            <label className="inline-flex min-h-[38px] cursor-pointer select-none items-center gap-2 rounded-[6px] border border-white/15 bg-black/55 px-3 py-1.5 text-xs text-[var(--text-secondary)] backdrop-blur-sm">
              <input
                type="checkbox"
                checked={hideOwned}
                onChange={(e) => setHideOwned(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--accent-gold)]"
              />
              <span>Hide owned</span>
            </label>
          </div>
        }
      />

      {/* Unified Interactive Tier Progress Selector (replaces duplicate card + tab rows) */}
      <section aria-label="Upgrade tiers" className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] lg:grid-cols-4">
        {tierStats.map(({ tier, total, done, ready, pct }) => {
          const active = category === tier;
          return (
            <button
              key={tier}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCategory(active ? 'all' : tier);
                setVisibleLimit(PAGE_STEP);
              }}
              className={`min-h-[58px] space-y-2 p-3 text-left transition-colors cursor-pointer sm:px-4 ${
                active
                  ? 'bg-[var(--accent-gold)]/12 ring-1 ring-inset ring-[var(--border-gold-strong)]'
                  : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-inset)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold capitalize text-[var(--text-primary)]">{tier}</span>
                <span className="shrink-0 font-mono tabular-nums text-[var(--accent-gold-bright)]">
                  {done}/{total}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden bg-[var(--bg-inset)]">
                  <div
                    className="h-full w-full origin-left bg-[var(--accent-gold)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
                  />
                </div>
                {ready > 0 && (
                  <span className="shrink-0 font-mono text-[10px] text-[var(--accent-gold-bright)]">
                    {ready} ready
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </section>

      {/* Search & Availability Filter Bar */}
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleLimit(PAGE_STEP);
            }}
            placeholder="Search upgrades by name or effect…"
            aria-label="Search upgrades"
            className="min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] pl-8 pr-10 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear upgrade search"
              className="absolute right-0 top-1/2 inline-flex h-10 w-9 -translate-y-1/2 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="grid w-full grid-cols-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] sm:inline-flex sm:w-auto"
            role="group"
            aria-label="Availability filter"
          >
            {(
              [
                { id: 'all', label: 'All', count: evaluatedAll.length },
                { id: 'ready', label: 'Ready', count: readyCount },
                { id: 'locked', label: 'Locked', count: lockedCount },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAvailability(item.id);
                  setVisibleLimit(PAGE_STEP);
                }}
                aria-pressed={availability === item.id}
                className={`min-h-[38px] whitespace-nowrap px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  availability === item.id
                    ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}{' '}
                <span className={`font-mono text-[10px] ${availability === item.id ? 'opacity-80' : 'text-[var(--text-muted)]'}`}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Upgrade Grid */}
      {displayedUpgrades.length === 0 ? (
        <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center">
          <div className="text-sm font-medium text-[var(--text-primary)]">No matching upgrades</div>
          <p className="text-xs text-[var(--text-secondary)]">
            Adjust your search term, tier selection, or availability filter to inspect upgrades.
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[40px] border border-[var(--border-gold-strong)] px-4 py-2 text-xs font-medium text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/10 cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {displayedUpgrades.map(({ up, owned, ev, hasCash, canBuy, upgradeCost }) => (
              <article
                key={up.id}
                className={`flex flex-col justify-between gap-2.5 border bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--border-gold-strong)] sm:p-4 ${
                  owned
                    ? 'border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.04]'
                    : canBuy
                      ? 'border-[var(--border-gold-strong)]'
                      : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] capitalize text-[var(--text-secondary)]">
                        {up.category} ·{' '}
                        <span className="font-medium text-[var(--accent-gold-bright)]">{up.effectSummary}</span>
                      </div>
                      <h2 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                        {up.name}
                      </h2>
                    </div>
                    {owned ? (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                    ) : !ev.met ? (
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    ) : (
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold-bright)]" aria-hidden="true" />
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{up.description}</p>

                  {!owned && ev.items.length > 0 && (
                    <div className="border-t border-[var(--border-subtle)] pt-2.5">
                      <RequirementList evaluation={ev} compact />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-2.5">
                  <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {formatMoney(upgradeCost, state.settings)}
                  </span>

                  {owned ? (
                    <span className="text-xs font-medium text-[var(--accent-gold)]">Acquired</span>
                  ) : (
                    <button
                      type="button"
                      data-testid={`buy-upgrade-${up.id}`}
                      disabled={!canBuy}
                      onClick={() => onBuyUpgrade(up.id)}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition-colors ${
                        canBuy
                          ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:brightness-105 cursor-pointer'
                          : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                      }`}
                    >
                      {!ev.met ? 'Requirements Unmet' : !hasCash ? 'Insufficient Cash' : 'Purchase'}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {remainingCount > 0 && (
            <button
              type="button"
              onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
              className="min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold-strong)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Show {Math.min(PAGE_STEP, remainingCount)} more upgrades ({remainingCount} remaining of {filteredUpgrades.length})
            </button>
          )}
        </>
      )}
    </div>
  );
}
