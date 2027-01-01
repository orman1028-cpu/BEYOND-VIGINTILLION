import type { GameState } from '../../engine/types';
import { clampUnit, safeBigNumLog10 } from './visualMath';

interface PrestigeConstellationDiagramProps {
  state: GameState;
  compact?: boolean;
}

const ORBIT_TIERS = [
  { id: 'legacy', label: 'Legacy Points', exp: 12, scale: '10¹²', radius: 52, color: '#E8C875' },
  { id: 'cosmic', label: 'Cosmic Tokens', exp: 21, scale: '10²¹', radius: 80, color: '#E8C875' },
  { id: 'infinity', label: 'Infinity Shards', exp: 63, scale: '10⁶³', radius: 108, color: '#D4AF37' },
  { id: 'transcend', label: 'Transcendence', exp: 100, scale: '10¹⁰⁰', radius: 136, color: '#A88932' },
] as const;

export function PrestigeConstellationDiagram({ state, compact = false }: PrestigeConstellationDiagramProps) {
  const currentLog = safeBigNumLog10(state.lifetimeEarned.m, state.lifetimeEarned.e);
  const cx = 164;
  const cy = 160;

  return (
    <section
      aria-label="Celestial ascension orrery diagram"
      className={
        compact
          ? 'rounded-lg border border-white/[0.08] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5'
          : 'border border-white/[0.08] bg-[var(--bg-surface)] p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center'
      }
    >
      {compact && (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2
              className="text-sm font-semibold text-[#E8C875] leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ascension Magnitude Orrery
            </h2>
            <p className="mt-0.5 text-[10px] text-neutral-400">
              Lifetime wealth exponent mapped to sovereign thresholds.
            </p>
          </div>
          <span className="shrink-0 rounded border border-[#D4AF37]/30 px-1.5 py-0.5 font-mono text-[10px] text-[#E8C875]">
            10^{Math.floor(currentLog)}
          </span>
        </div>
      )}

      <svg
        viewBox="0 0 328 320"
        className={compact ? 'mx-auto h-auto w-full max-w-[196px]' : 'mx-auto h-auto w-full max-w-[320px]'}
        role="img"
        aria-label="Concentric celestial orrery showing progress toward Legacy Points, Cosmic Tokens, Infinity Shards, and Transcendence Energy"
      >
        {/* Crosshair meridian guides */}
        <line x1={cx} y1="12" x2={cx} y2="308" stroke="rgba(255,255,255,0.06)" />
        <line x1="16" y1={cy} x2="312" y2={cy} stroke="rgba(255,255,255,0.06)" />

        {ORBIT_TIERS.map((tier, idx) => {
          const ratio = clampUnit(currentLog / tier.exp);
          const circumference = 2 * Math.PI * tier.radius;
          const dashOffset = circumference * (1 - ratio);
          const angle = -Math.PI / 2 + ratio * Math.PI * 2;
          const markerX = cx + Math.cos(angle) * tier.radius;
          const markerY = cy + Math.sin(angle) * tier.radius;

          return (
            <g key={tier.id}>
              <circle
                cx={cx}
                cy={cy}
                r={tier.radius}
                fill="none"
                stroke="rgba(255,255,255,0.09)"
                strokeWidth={idx === 2 ? '3' : '2'}
              />
              <circle
                cx={cx}
                cy={cy}
                r={tier.radius}
                fill="none"
                stroke={tier.color}
                strokeWidth={idx === 2 ? '3' : '2'}
                strokeDasharray={`${circumference.toFixed(1)}`}
                strokeDashoffset={`${dashOffset.toFixed(1)}`}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
              <circle cx={markerX} cy={markerY} r="4.5" fill={tier.color} stroke="#000000" strokeWidth="1.5" />
            </g>
          );
        })}

        {/* Central Eclipse Core */}
        <circle cx={cx} cy={cy} r="26" fill="#1C1C1E" stroke="#D4AF37" strokeWidth="1.5" />
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          fill="#E8C875"
          fontSize="11"
          fontWeight="600"
          fontFamily="var(--font-mono)"
        >
          10^{Math.floor(currentLog)}
        </text>
        <text
          x={cx}
          y={cy + 12}
          textAnchor="middle"
          fill="#D4AF37"
          fontSize="8"
          fontFamily="var(--font-sans)"
        >
          CURRENT
        </text>
      </svg>

      <div className={compact ? 'space-y-2' : 'space-y-4'}>
        {!compact && (
          <div>
            <h2
              className="text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ascension Magnitude Orrery
            </h2>
            <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
              Each concentric ring maps your lifetime wealth exponent against the four sovereign prestige thresholds.
            </p>
          </div>
        )}

        <div className={compact ? 'grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-2' : 'space-y-3'}>
          {ORBIT_TIERS.map((tier) => {
            const pct = clampUnit(currentLog / tier.exp) * 100;
            return (
              <div key={tier.id} className="space-y-1 min-w-0">
                <div className={compact ? 'flex items-center justify-between gap-1 text-[10px]' : 'flex items-center justify-between text-xs'}>
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-neutral-200">
                    <span className="h-2 w-2 shrink-0" style={{ backgroundColor: tier.color }} aria-hidden="true" />
                    <span className="truncate">{compact ? tier.label.split(' ')[0] : tier.label}</span>
                  </span>
                  <span className="shrink-0 font-mono tabular-nums text-neutral-400">
                    {tier.scale} · <span className="text-[#E8C875]">{pct.toFixed(0)}%</span>
                  </span>
                </div>
                <div className={compact ? 'h-1 w-full overflow-hidden bg-white/[0.06]' : 'h-1.5 w-full overflow-hidden bg-white/[0.06]'}>
                  <div
                    className="h-full w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})`, backgroundColor: tier.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
