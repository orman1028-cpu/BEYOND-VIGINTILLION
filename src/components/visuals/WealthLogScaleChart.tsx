import type { GameState } from '../../engine/types';
import { getDynamicWealthChartMarkers, getWealthChartHorizon, mapExponentToRatio, safeBigNumLog10 } from './visualMath';

interface WealthLogScaleChartProps {
  state: GameState;
  compact?: boolean;
}

const ERAS = [
  { id: 'obsidian', label: 'Obsidian', start: 0, end: 12, color: '#52525B' },
  { id: 'brass', label: 'Brass', start: 12, end: 24, color: '#735D24' },
  { id: 'gold', label: 'Gold', start: 24, end: 36, color: '#A88932' },
  { id: 'solar', label: 'Solar', start: 36, end: 54, color: '#D4AF37' },
  { id: 'cosmic', label: 'Cosmic', start: 54, end: 66, color: '#E8C875' },
  { id: 'infinity', label: 'Infinity', start: 66, end: 200, color: '#FFFFFF' },
] as const;

const MARKERS = [
  { label: '1K', exp: 3 },
  { label: '1T', exp: 12 },
  { label: '1Sx', exp: 21 },
  { label: '1Vg', exp: 63 },
  { label: 'Googol', exp: 100 },
  { label: '10²⁰⁰', exp: 200 },
] as const;

export function WealthLogScaleChart({ state, compact = false }: WealthLogScaleChartProps) {
  const currentExp = safeBigNumLog10(state.lifetimeEarned.m, state.lifetimeEarned.e);
  const horizon = getWealthChartHorizon(currentExp);
  const ratio = mapExponentToRatio(currentExp, 0, horizon);
  const eras = ERAS.map((era) => era.id === 'infinity' ? { ...era, end: horizon } : era);
  const markers: Array<{ label: string; exp: number }> = [...MARKERS, ...getDynamicWealthChartMarkers(currentExp, horizon)];
  const width = 920;
  const padX = 24;
  const trackW = width - padX * 2;
  const barY = compact ? 30 : 40;
  const markerX = padX + ratio * trackW;

  return (
    <section
      aria-label="Logarithmic wealth progression timeline"
      className={`rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] ${compact ? 'p-3 sm:p-3.5 space-y-2' : 'p-5 sm:p-6 space-y-3'}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            className={`${compact ? 'text-sm' : 'text-base sm:text-lg'} font-semibold text-[var(--text-primary)]`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Logarithmic Wealth Horizon (10⁰ → 10^{horizon})
          </h2>
          {!compact && (
            <p className="text-xs text-[var(--text-secondary)]">
              Visualizes your empire&apos;s exponential position across the six wealth eras and the dynamically extending Omega Horizon.
            </p>
          )}
        </div>
        <span className="font-mono tabular-nums text-xs text-[var(--accent-gold)]">
          Order 10^{currentExp.toFixed(1)}
        </span>
      </div>

      <div className="overflow-x-auto rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] p-2">
        <svg
          viewBox={`0 0 ${width} ${compact ? 76 : 94}`}
          className="h-auto w-full min-w-[600px]"
          role="img"
          aria-label={`Logarithmic wealth timeline currently at exponent 10 to the ${currentExp.toFixed(1)}`}
        >
          {/* Era segments */}
          {eras.map((era) => {
            const x = padX + mapExponentToRatio(era.start, 0, horizon) * trackW;
            const xEnd = padX + mapExponentToRatio(era.end, 0, horizon) * trackW;
            const segW = Math.max(2, xEnd - x - 1.5);
            return (
              <g key={era.id}>
                <rect x={x} y={barY} width={segW} height="12" fill={era.color} opacity={0.28} />
                {segW > 46 && (
                  <text
                    x={x + segW / 2}
                    y={barY - 8}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="9"
                    fontFamily="var(--font-sans)"
                  >
                    {era.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Filled progress bar */}
          <rect
            x={padX}
            y={barY}
            width={Math.max(4, ratio * trackW)}
            height="12"
            fill="#D4AF37"
          />

          {/* Current pointer */}
          <line x1={markerX} y1={barY - 12} x2={markerX} y2={barY + 20} stroke="var(--accent-gold-bright)" strokeWidth="2" />
          <polygon
            points={`${markerX - 5},${barY - 14} ${markerX + 5},${barY - 14} ${markerX},${barY - 7}`}
            fill="var(--accent-gold-bright)"
          />

          {/* Scale tick marks */}
          {markers.map((m) => {
            const tx = padX + mapExponentToRatio(m.exp, 0, horizon) * trackW;
            return (
              <g key={m.label}>
                <line x1={tx} y1={barY + 12} x2={tx} y2={barY + 18} stroke="var(--border-strong)" />
                <text
                  x={tx}
                  y={barY + 32}
                  textAnchor={m.exp >= horizon - 1 ? 'end' : m.exp <= 4 ? 'start' : 'middle'}
                  fill={m.exp === 63 ? 'var(--accent-gold)' : 'var(--text-muted)'}
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
