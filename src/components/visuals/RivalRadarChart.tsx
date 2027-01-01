import type { EmpireScoreComponents } from '../../engine/rivalLeague';
import {
  buildRadarAxisGuides,
  buildRadarPolygonPoints,
  pointsToSvgString,
} from './visualMath';

interface RivalRadarChartProps {
  playerScores: EmpireScoreComponents;
  rivalScores?: EmpireScoreComponents;
  rivalName?: string;
  compact?: boolean;
}

const AXES: ReadonlyArray<{ key: Exclude<keyof EmpireScoreComponents, 'total'>; label: string }> = [
  { key: 'financial', label: 'Financial' },
  { key: 'profitability', label: 'Profit' },
  { key: 'operations', label: 'Ops' },
  { key: 'scale', label: 'Scale' },
  { key: 'population', label: 'Pop' },
  { key: 'innovation', label: 'R&D' },
  { key: 'prestige', label: 'Prestige' },
  { key: 'mastery', label: 'Mastery' },
];

export function RivalRadarChart({
  playerScores,
  rivalScores,
  rivalName,
  compact = false,
}: RivalRadarChartProps) {
  const cx = 190;
  const cy = 165;
  const radius = 104;
  const guides = buildRadarAxisGuides(AXES.length, cx, cy, radius, 26);
  const playerPoints = buildRadarPolygonPoints(
    AXES.map((a) => playerScores[a.key]),
    cx,
    cy,
    radius,
    1000
  );
  const rivalPoints = rivalScores
    ? buildRadarPolygonPoints(
        AXES.map((a) => rivalScores[a.key]),
        cx,
        cy,
        radius,
        1000
      )
    : [];

  return (
    <div className={compact ? 'space-y-1.5' : 'border border-white/[0.08] bg-[var(--bg-surface)] p-5 space-y-3'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            className={compact ? 'text-xs font-semibold uppercase tracking-[0.12em] text-[#E8C875]' : 'text-base font-semibold text-[#E8C875]'}
            style={compact ? undefined : { fontFamily: 'var(--font-display)' }}
          >
            8-Axis Empire Power Radar
          </h2>
          {!compact && (
            <p className="text-xs text-neutral-400">
              Log-normalized comparison across every competitive dimension.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-neutral-300">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 bg-[#D4AF37]" aria-hidden="true" />
            You
          </span>
          {rivalName && (
            <span className="inline-flex items-center gap-1 text-neutral-400 max-w-[140px] truncate">
              <span className="h-0.5 w-2.5 shrink-0 border-t border-dashed border-[#A1A1AA]" aria-hidden="true" />
              <span className="truncate">{rivalName}</span>
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox="0 0 380 326"
        className={compact ? 'mx-auto h-auto w-full max-w-[235px]' : 'mx-auto h-auto w-full max-w-[380px]'}
        role="img"
        aria-label={`Eight-axis radar chart comparing your empire rating against ${rivalName ?? 'benchmark'}`}
      >
        {/* Concentric heptagon grid rings */}
        {[0.25, 0.5, 0.75, 1].map((scale) => {
          const ringPts = buildRadarPolygonPoints(
            AXES.map(() => scale * 1000),
            cx,
            cy,
            radius,
            1000
          );
          return (
            <polygon
              key={scale}
              points={pointsToSvgString(ringPts)}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          );
        })}

        {/* Axis spokes & labels */}
        {guides.map((guide, i) => (
          <g key={AXES[i].key}>
            <line
              x1={cx}
              y1={cy}
              x2={guide.x}
              y2={guide.y}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
            <text
              x={guide.labelX}
              y={guide.labelY + 4}
              textAnchor={guide.textAnchor}
              fill="#A1A1AA"
              fontSize="10.5"
              fontFamily="var(--font-sans)"
            >
              {AXES[i].label}
            </text>
          </g>
        ))}

        {/* Strongest rival overlay */}
        {rivalPoints.length > 0 && (
          <polygon
            points={pointsToSvgString(rivalPoints)}
            fill="rgba(148,163,184,0.12)"
            stroke="rgba(203,213,225,0.75)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
        )}

        {/* Player empire polygon */}
        <polygon
          points={pointsToSvgString(playerPoints)}
          fill="rgba(212,175,55,0.22)"
          stroke="#E8C875"
          strokeWidth="2"
        />

        {playerPoints.map((pt, i) => (
          <circle key={AXES[i].key} cx={pt.x} cy={pt.y} r="3.2" fill="#E8C875" />
        ))}
      </svg>
    </div>
  );
}
