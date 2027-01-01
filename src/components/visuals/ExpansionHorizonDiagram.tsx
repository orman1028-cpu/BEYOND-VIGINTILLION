import { Check, Lock, Sparkles } from 'lucide-react';
import { EXPANSIONS } from '../../engine/data/expansions';
import type { GameState } from '../../engine/types';

export type ExpansionStageStatus = 'completed' | 'ready' | 'insufficient' | 'locked';

const STAGE_SHORT_LABELS: Record<string, string> = {
  exp_regional_hq: 'Regional HQ',
  exp_distribution_corridor: 'Distribution',
  exp_sovereign_campus: 'Campus',
  exp_global_trade_hub: 'Trade Hub',
  exp_sector_mastery_charter: 'Mastery',
  exp_orbital_elevator: 'Orbital Tether',
  exp_lunar_industrial_ring: 'Lunar Ring',
  exp_dyson_consortium: 'Dyson Swarm',
};

export function getExpansionShortLabel(id: string, fallback: string): string {
  return STAGE_SHORT_LABELS[id] ?? fallback.split(' ').slice(0, 2).join(' ');
}

interface ExpansionHorizonDiagramProps {
  state: GameState;
  statuses?: Record<string, ExpansionStageStatus>;
  selectedId?: string;
  onSelectStage?: (expansionId: string) => void;
}

export function ExpansionHorizonDiagram({
  state,
  statuses,
  selectedId,
  onSelectStage,
}: ExpansionHorizonDiagramProps) {
  const total = EXPANSIONS.length;
  const completedSet = new Set(state.expansions);
  const completedCount = state.expansions.length;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  return (
    <section
      aria-label="Corporate expansion milestone roadmap"
      className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            className="text-base sm:text-lg font-semibold text-[var(--accent-champagne)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Global-to-Interplanetary Expansion Horizon
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Select any stage to inspect prerequisites, balance-sheet value, and empire-wide multipliers.
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
          <span className="text-[var(--accent-gold-bright)]">
            {completedCount} / {total} Completed
          </span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
          <span className="text-[var(--text-secondary)]">{pct}%</span>
        </div>
      </div>

      {/* Desktop interactive connected horizon timeline */}
      <div className="hidden md:block border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-3.5">
        <div
          className="grid items-start"
          style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
          role="list"
          aria-label="Expansion stages timeline"
        >
          {EXPANSIONS.map((ex, i) => {
            const done = completedSet.has(ex.id);
            const status: ExpansionStageStatus =
              statuses?.[ex.id] ?? (done ? 'completed' : 'locked');
            const isSelected = selectedId === ex.id;
            const prevDone = i > 0 && completedSet.has(EXPANSIONS[i - 1].id);
            const shortLabel = getExpansionShortLabel(ex.id, ex.name);

            const statusLabel =
              status === 'completed'
                ? 'Completed'
                : status === 'ready'
                  ? 'Ready to build'
                  : status === 'insufficient'
                    ? 'Insufficient cash'
                    : 'Locked';

            return (
              <div key={ex.id} role="listitem" className="relative flex flex-col items-center">
                {/* Left connector segment */}
                {i > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-[34px] right-1/2 left-0 h-[2px] ${
                      prevDone ? 'bg-[var(--accent-gold)]' : 'bg-[var(--border-default)]'
                    }`}
                  />
                )}
                {/* Right connector segment */}
                {i < total - 1 && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-[34px] left-1/2 right-0 h-[2px] ${
                      done ? 'bg-[var(--accent-gold)]' : 'bg-[var(--border-default)]'
                    }`}
                  />
                )}

                <button
                  type="button"
                  onClick={() => onSelectStage?.(ex.id)}
                  aria-pressed={isSelected}
                  aria-label={`Stage ${i + 1}: ${ex.name} (${statusLabel})`}
                  title={`${ex.name} — ${statusLabel}`}
                  className="group relative z-10 flex w-full flex-col items-center gap-1.5 px-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-gold)] cursor-pointer"
                >
                  <span
                    className={`font-mono tabular-nums text-[10px] tracking-wider transition-colors ${
                      isSelected || done
                        ? 'text-[var(--accent-gold-bright)] font-semibold'
                        : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    S{String(i + 1).padStart(2, '0')}
                  </span>

                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      status === 'completed'
                        ? 'border-[var(--accent-champagne)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                        : status === 'ready'
                          ? 'border-[var(--accent-gold-bright)] bg-[var(--bg-elevated)] text-[var(--accent-gold-bright)]'
                          : isSelected
                            ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)] text-[var(--accent-champagne)]'
                            : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-muted)] group-hover:border-[var(--border-gold)]'
                    } ${isSelected ? 'ring-2 ring-[var(--border-gold-strong)] ring-offset-2 ring-offset-[var(--bg-inset)] scale-[1.06]' : ''}`}
                  >
                    {status === 'completed' ? (
                      <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                    ) : status === 'ready' ? (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    )}
                  </span>

                  <span
                    className={`mt-1 text-center text-[11px] leading-tight transition-colors ${
                      isSelected
                        ? 'font-semibold text-[var(--accent-champagne)]'
                        : done
                          ? 'font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {shortLabel}
                  </span>
                  <span className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
                    {ex.tier}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile compact 4x2 interactive milestone grid — all 8 stages visible with zero horizontal scrolling */}
      <div className="md:hidden grid grid-cols-4 gap-2" role="list" aria-label="Expansion stages selector">
        {EXPANSIONS.map((ex, i) => {
          const done = completedSet.has(ex.id);
          const status: ExpansionStageStatus =
            statuses?.[ex.id] ?? (done ? 'completed' : 'locked');
          const isSelected = selectedId === ex.id;
          const shortLabel = getExpansionShortLabel(ex.id, ex.name);

          return (
            <button
              key={ex.id}
              type="button"
              role="listitem"
              onClick={() => onSelectStage?.(ex.id)}
              aria-pressed={isSelected}
              aria-label={`Stage ${i + 1}: ${ex.name}`}
              className={`min-h-[64px] border px-1.5 py-2 flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)]'
                  : status === 'completed'
                    ? 'border-[var(--border-gold)] bg-[var(--bg-inset)]'
                    : status === 'ready'
                      ? 'border-[var(--border-gold-strong)] bg-[var(--bg-inset)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
              }`}
            >
              <div className="flex items-center gap-1">
                <span
                  className={`font-mono tabular-nums text-[10px] font-semibold ${
                    isSelected || status === 'completed' || status === 'ready'
                      ? 'text-[var(--accent-gold-bright)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  S{String(i + 1).padStart(2, '0')}
                </span>
                {status === 'completed' ? (
                  <Check className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
                ) : status === 'ready' ? (
                  <Sparkles className="h-3 w-3 text-[var(--accent-gold-bright)]" aria-hidden="true" />
                ) : (
                  <Lock className="h-2.5 w-2.5 text-[var(--text-muted)]" aria-hidden="true" />
                )}
              </div>
              <span
                className={`text-[10px] leading-tight line-clamp-2 ${
                  isSelected
                    ? 'font-semibold text-[var(--accent-champagne)]'
                    : status === 'completed'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]'
                }`}
              >
                {shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Concise legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[var(--accent-gold)]" aria-hidden="true" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-[var(--accent-gold-bright)]" aria-hidden="true" />
          Ready to build
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Lock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
          Locked / needs cash
        </span>
      </div>
    </section>
  );
}
