import { useMemo } from 'react';
import { toNumberClamped } from '../../engine/bigNum';
import { SECTORS } from '../../engine/data/industries';
import type { EconomicSummary, GameState } from '../../engine/types';
import { formatMoney } from '../../utils/format';
import { buildShareSegments, describeDonutArc } from './visualMath';

interface EmpirePortfolioChartProps {
  state: GameState;
  economy: EconomicSummary;
  compact?: boolean;
}

const SLICE_COLORS = [
  '#E8C875',
  '#D4AF37',
  '#A88932',
  '#FFFFFF',
  '#A1A1AA',
  '#71717A',
  '#735D24',
  '#52525B',
  '#3F3F46',
  '#27272A',
];

export function EmpirePortfolioChart({ state, economy, compact = false }: EmpirePortfolioChartProps) {
  const segments = useMemo(() => {
    const raw = SECTORS.map((sec) => ({
      id: sec.id,
      label: sec.shortName,
      value: Math.max(0, toNumberClamped(economy.sectors[sec.id].revenuePerSec)),
    }));
    return buildShareSegments(raw);
  }, [economy.sectors]);

  const unlockedCount = SECTORS.filter((s) => economy.sectors[s.id].unlocked).length;

  if (compact) {
    return (
      <div
        aria-label="Empire portfolio revenue allocation chart"
        className="flex min-w-0 items-center gap-3"
      >
        <svg
          viewBox="0 0 180 180"
          className="h-12 w-12 sm:h-14 sm:w-14 shrink-0"
          role="img"
          aria-label="Donut chart displaying revenue share across unlocked business sectors"
        >
          {segments.length === 0 ? (
            <circle
              cx="90"
              cy="90"
              r="68"
              fill="none"
              stroke="var(--border-default)"
              strokeWidth="22"
            />
          ) : (
            segments.map((seg, i) => (
              <path
                key={seg.id}
                d={describeDonutArc(90, 90, 78, 54, seg.startAngleDeg, seg.endAngleDeg)}
                fill={SLICE_COLORS[i % SLICE_COLORS.length]}
                stroke="var(--bg-surface)"
                strokeWidth="1.5"
              />
            ))
          )}
          <text
            x="90"
            y="96"
            textAnchor="middle"
            fill="var(--accent-champagne)"
            fontSize="30"
            fontWeight="600"
            fontFamily="var(--font-mono)"
          >
            {unlockedCount}/{SECTORS.length}
          </text>
        </svg>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2
              className="truncate text-xs sm:text-sm font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Portfolio Allocation
            </h2>
            <span className="shrink-0 font-mono tabular-nums text-[11px] font-medium text-[var(--accent-gold-bright)]">
              {formatMoney(economy.revenuePerSec, state.settings)}/s
            </span>
          </div>

          {segments.length === 0 ? (
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {unlockedCount}/{SECTORS.length} active · Acquire a company for telemetry
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]">
              {segments.slice(0, 4).map((seg, i) => (
                <span key={seg.id} className="inline-flex items-center gap-1 min-w-0 text-[var(--text-secondary)]">
                  <span
                    className="h-2 w-2 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: SLICE_COLORS[i % SLICE_COLORS.length] }}
                    aria-hidden="true"
                  />
                  <span className="truncate max-w-[72px]">{seg.label}</span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {seg.pct.toFixed(0)}%
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Empire portfolio revenue allocation chart"
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 grid grid-cols-1 md:grid-cols-[160px_1fr] gap-4 items-center"
    >
      <svg
        viewBox="0 0 180 180"
        className="mx-auto h-32 w-32 shrink-0"
        role="img"
        aria-label="Donut chart displaying revenue share across unlocked business sectors"
      >
        {segments.length === 0 ? (
          <circle
            cx="90"
            cy="90"
            r="68"
            fill="none"
            stroke="var(--border-default)"
            strokeWidth="20"
          />
        ) : (
          segments.map((seg, i) => (
            <path
              key={seg.id}
              d={describeDonutArc(90, 90, 78, 56, seg.startAngleDeg, seg.endAngleDeg)}
              fill={SLICE_COLORS[i % SLICE_COLORS.length]}
              stroke="var(--bg-surface)"
              strokeWidth="1.5"
            />
          ))
        )}
        <text
          x="90"
          y="87"
          textAnchor="middle"
          fill="var(--accent-champagne)"
          fontSize="16"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          {unlockedCount}/{SECTORS.length}
        </text>
        <text
          x="90"
          y="102"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize="8.5"
          fontFamily="var(--font-sans)"
        >
          ACTIVE SECTORS
        </text>
      </svg>

      <div className="space-y-2.5 min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Portfolio Revenue Allocation
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Live share of gross income generated by each operating sector.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-[var(--accent-gold-bright)]">
            {formatMoney(economy.revenuePerSec, state.settings)}/s
          </span>
        </div>

        {segments.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Acquire your first company to populate sector allocation telemetry.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1.5 text-xs">
            {segments.slice(0, 6).map((seg, i) => (
              <div key={seg.id} className="flex items-center justify-between gap-2 min-w-0">
                <span className="inline-flex items-center gap-2 truncate text-[var(--text-secondary)]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
                    style={{ backgroundColor: SLICE_COLORS[i % SLICE_COLORS.length] }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{seg.label}</span>
                </span>
                <span className="font-mono tabular-nums text-[var(--text-muted)]">
                  {seg.pct.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
