import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lock,
  Sparkles,
} from 'lucide-react';
import { ZERO, add, gte, subFloorZero } from '../engine/bigNum';
import { EXPANSIONS } from '../engine/data/expansions';
import { getCatalogInvestmentPrice } from '../engine/globalBusinessValuation';
import { buildEconomyRequirementContext, evaluateRequirements } from '../engine/requirements';
import type { EconomicSummary, GameState, NavTab } from '../engine/types';
import { formatMoney } from '../utils/format';
import { RequirementList } from './RequirementList';
import {
  ExpansionHorizonDiagram,
  getExpansionShortLabel,
  type ExpansionStageStatus,
} from './visuals/ExpansionHorizonDiagram';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface ExpansionViewProps {
  state: GameState;
  economy: EconomicSummary;
  onBuyExpansion: (expansionId: string) => void;
  onNavigate?: (tab: NavTab) => void;
}

export function ExpansionView({ state, economy, onBuyExpansion, onNavigate }: ExpansionViewProps) {
  const commandRef = useRef<HTMLElement | null>(null);
  const completedSet = useMemo(() => new Set(state.expansions), [state.expansions]);

  const reqCtx = useMemo(
    () => buildEconomyRequirementContext(state, economy),
    [state, economy]
  );

  const stageRecords = useMemo(() => {
    return EXPANSIONS.map((ex, idx) => {
      const completed = completedSet.has(ex.id);
      const ev = evaluateRequirements(ex.requirements, reqCtx);
      const cost = getCatalogInvestmentPrice('EXPANSION', ex.id, ex.cost);
      const hasCash = gte(state.cash, cost);
      const shortfall = hasCash ? ZERO : subFloorZero(cost, state.cash);
      const canBuy = !completed && ev.met && hasCash;
      const status: ExpansionStageStatus = completed
        ? 'completed'
        : canBuy
          ? 'ready'
          : ev.met && !hasCash
            ? 'insufficient'
            : 'locked';
      return { ex, idx, completed, ev, cost, hasCash, shortfall, canBuy, status };
    });
  }, [completedSet, reqCtx, state.cash]);

  const defaultSelectedId = useMemo(() => {
    const firstPending = stageRecords.find((r) => !r.completed);
    return firstPending?.ex.id ?? EXPANSIONS[EXPANSIONS.length - 1]?.id ?? '';
  }, [stageRecords]);

  const [selectedId, setSelectedId] = useState<string>(defaultSelectedId);

  const activeRecord =
    stageRecords.find((r) => r.ex.id === selectedId) ??
    stageRecords.find((r) => r.ex.id === defaultSelectedId) ??
    stageRecords[0];

  const statusesById = useMemo(() => {
    const map: Record<string, ExpansionStageStatus> = {};
    for (const r of stageRecords) map[r.ex.id] = r.status;
    return map;
  }, [stageRecords]);

  const assetValueBuilt = useMemo(() => {
    return stageRecords.reduce(
      (sum, r) => (r.completed ? add(sum, r.ex.assetValue) : sum),
      ZERO
    );
  }, [stageRecords]);

  const nextMilestone = stageRecords.find((r) => !r.completed);
  const completedCount = state.expansions.length;
  const totalCount = EXPANSIONS.length;

  const handleSelectStage = (expansionId: string, scrollIntoView = false) => {
    setSelectedId(expansionId);
    if (scrollIntoView && commandRef.current && window.innerWidth < 768) {
      commandRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const prevRecord = activeRecord && activeRecord.idx > 0 ? stageRecords[activeRecord.idx - 1] : null;
  const nextRecord =
    activeRecord && activeRecord.idx < stageRecords.length - 1
      ? stageRecords[activeRecord.idx + 1]
      : null;

  return (
    <div className="space-y-3.5 sm:space-y-4 max-w-6xl mx-auto">
      {/* Compact Cinematic Metropolis Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[96px]"
        imageSrc={VISUAL_ASSETS.metropolisCivilization}
        imageAlt="Futuristic black-and-gold metropolitan skyline glowing warmly across a night harbor"
        objectPosition="72% 46%"
        kicker="Global Growth · Horizon"
        title="Corporate Expansion Tree"
        description="Transform local holdings into global conglomerates and interplanetary consortia."
        rightSlot={
          onNavigate ? (
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="inline-flex min-h-[40px] w-fit items-center justify-center gap-2 rounded-[6px] border border-[var(--border-gold-strong)] bg-black/65 px-4 py-2 text-xs font-medium text-[var(--accent-champagne)] backdrop-blur-sm hover:border-[var(--accent-gold)] hover:bg-black/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Open World Map</span>
            </button>
          ) : undefined
        }
      />

      {/* Executive telemetry strip */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]"
        aria-label="Expansion summary"
      >
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Stages Built
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)]">
            {completedCount} / {totalCount}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Corporate Cash
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {formatMoney(state.cash, state.settings)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Asset Value Built
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)] truncate">
            {formatMoney(assetValueBuilt, state.settings)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Next Milestone
          </div>
          <div className="mt-0.5 text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {nextMilestone ? (
              <>
                <span className="sm:hidden">
                  {getExpansionShortLabel(nextMilestone.ex.id, nextMilestone.ex.name)}
                </span>
                <span className="hidden sm:inline truncate">{nextMilestone.ex.name}</span>
              </>
            ) : (
              <span className="text-[var(--accent-gold-bright)]">All Completed</span>
            )}
          </div>
        </div>
      </div>

      {/* Interactive roadmap */}
      <ExpansionHorizonDiagram
        state={state}
        statuses={statusesById}
        selectedId={activeRecord?.ex.id}
        onSelectStage={(id) => handleSelectStage(id, false)}
      />

      {/* Focused Stage Command Panel */}
      {activeRecord && (
        <article
          ref={commandRef}
          aria-label={`Selected expansion stage: ${activeRecord.ex.name}`}
          className={`bg-[var(--bg-surface)] border p-4 sm:p-5 space-y-4 ${
            activeRecord.status === 'ready'
              ? 'border-[var(--accent-gold)]'
              : activeRecord.status === 'completed'
                ? 'border-[var(--border-gold-strong)]'
                : 'border-[var(--border-subtle)]'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                  Stage {String(activeRecord.idx + 1).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="capitalize">{activeRecord.ex.tier}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-medium ${
                    activeRecord.status === 'completed'
                      ? 'text-[var(--accent-gold)]'
                      : activeRecord.status === 'ready'
                        ? 'text-[var(--accent-gold-bright)]'
                        : activeRecord.status === 'insufficient'
                          ? 'text-[var(--accent-champagne)]'
                          : 'text-[var(--text-muted)]'
                  }`}
                >
                  {activeRecord.status === 'completed' && (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Completed
                    </>
                  )}
                  {activeRecord.status === 'ready' && (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Ready to Build
                    </>
                  )}
                  {activeRecord.status === 'insufficient' && (
                    <>
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Insufficient Cash
                    </>
                  )}
                  {activeRecord.status === 'locked' && (
                    <>
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      Requirements Unmet
                    </>
                  )}
                </span>
              </div>
              <h2
                className="text-xl sm:text-2xl font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeRecord.ex.name}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
                {activeRecord.ex.description}
              </p>
            </div>

            {/* Stage stepper */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!prevRecord}
                onClick={() => prevRecord && handleSelectStage(prevRecord.ex.id)}
                className={`inline-flex min-h-[40px] items-center gap-1 border px-3 text-xs font-medium transition-colors ${
                  prevRecord
                    ? 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-[var(--border-gold)] cursor-pointer'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                }`}
                aria-label={prevRecord ? `Previous stage: ${prevRecord.ex.name}` : 'No previous stage'}
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={!nextRecord}
                onClick={() => nextRecord && handleSelectStage(nextRecord.ex.id)}
                className={`inline-flex min-h-[40px] items-center gap-1 border px-3 text-xs font-medium transition-colors ${
                  nextRecord
                    ? 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] hover:border-[var(--border-gold)] cursor-pointer'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] opacity-50 cursor-not-allowed'
                }`}
                aria-label={nextRecord ? `Next stage: ${nextRecord.ex.name}` : 'No next stage'}
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 items-start">
            {/* Economic impact matrix */}
            <div className="space-y-3">
              <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Empire-Wide Strategic Impact
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Revenue Bonus</div>
                  <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)]">
                    {activeRecord.ex.globalRevenueBonus.toLocaleString()}x
                  </div>
                </div>
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Expense Cut</div>
                  <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                    -{Math.round(activeRecord.ex.globalExpenseReduction * 100)}%
                  </div>
                </div>
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Capacity</div>
                  <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                    {activeRecord.ex.capacityBonus}x
                  </div>
                </div>
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[10.5px] text-[var(--text-muted)]">Valuation</div>
                  <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">
                    {activeRecord.ex.valuationBonus}x
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--text-secondary)]">Balance-Sheet Asset Value Added</span>
                <span className="font-mono tabular-nums font-semibold text-[var(--accent-gold-bright)]">
                  +{formatMoney(activeRecord.ex.assetValue, state.settings)}
                </span>
              </div>
            </div>

            {/* Authorization & action box */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Capital Cost
                </span>
                <span className="font-mono tabular-nums text-base font-semibold text-[var(--text-primary)]">
                  {formatMoney(activeRecord.cost, state.settings)}
                </span>
              </div>

              {!activeRecord.completed && activeRecord.ev.items.length > 0 && (
                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <RequirementList evaluation={activeRecord.ev} />
                </div>
              )}

              {activeRecord.completed ? (
                <div className="flex min-h-[42px] items-center justify-center gap-2 border border-[var(--border-gold)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--accent-gold)]">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Expansion Constructed & Active</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {activeRecord.ev.met && !activeRecord.hasCash && (
                    <p
                      role="alert"
                      className="flex items-start gap-2 text-xs text-[var(--accent-champagne)]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      <span>
                        Need{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(activeRecord.shortfall, state.settings)}
                        </span>{' '}
                        more corporate cash to authorize construction.
                      </span>
                    </p>
                  )}

                  <button
                    type="button"
                    disabled={!activeRecord.canBuy}
                    onClick={() => onBuyExpansion(activeRecord.ex.id)}
                    className={`flex min-h-[42px] w-full items-center justify-center gap-2 px-4 py-2 text-xs font-semibold transition-colors ${
                      activeRecord.canBuy
                        ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] cursor-not-allowed'
                    }`}
                  >
                    {!activeRecord.ev.met && <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    {activeRecord.ev.met && !activeRecord.hasCash && (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {activeRecord.canBuy
                        ? `Build · ${formatMoney(activeRecord.cost, state.settings)}`
                        : activeRecord.ev.met
                          ? `Insufficient Cash · ${formatMoney(activeRecord.cost, state.settings)}`
                          : `Requirements Unmet · ${formatMoney(activeRecord.cost, state.settings)}`}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </article>
      )}

      {/* Compact all-stages index grid */}
      <section aria-label="All expansion stages" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            All Stages ({totalCount})
          </h2>
          <span className="text-[11px] text-[var(--text-muted)]">
            Tap a stage to inspect
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {stageRecords.map((rec) => {
            const isSelected = activeRecord?.ex.id === rec.ex.id;
            return (
              <button
                key={rec.ex.id}
                type="button"
                onClick={() => handleSelectStage(rec.ex.id, true)}
                aria-pressed={isSelected}
                className={`text-left border p-3.5 space-y-2 transition-colors cursor-pointer min-w-0 ${
                  isSelected
                    ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)]'
                    : rec.status === 'completed'
                      ? 'border-[var(--border-gold)] bg-[var(--bg-surface)] hover:border-[var(--border-gold-strong)]'
                      : rec.status === 'ready'
                        ? 'border-[var(--border-gold-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-gold)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    S{String(rec.idx + 1).padStart(2, '0')} ·{' '}
                    <span className="capitalize">{rec.ex.tier}</span>
                  </span>
                  {rec.status === 'completed' ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  ) : rec.status === 'ready' ? (
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold-bright)]" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  )}
                </div>

                <div
                  className={`text-sm font-semibold leading-snug ${
                    isSelected ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-primary)]'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {rec.ex.name}
                </div>

                <div className="text-[11px] text-[var(--accent-gold-bright)] truncate">
                  {rec.ex.effectSummary}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] font-mono tabular-nums text-[11px]">
                  <span className="text-[var(--text-muted)]">
                    {rec.completed ? 'Built' : formatMoney(rec.cost, state.settings)}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    +{formatMoney(rec.ex.assetValue, state.settings)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
