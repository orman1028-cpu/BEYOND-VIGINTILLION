import { useMemo } from 'react';
import { toNumberClamped } from '../../engine/bigNum';
import { ESSENTIAL_SERVICES } from '../../engine/data/essentialServices';
import type { EconomicSummary, EssentialServiceId } from '../../engine/types';

interface InfrastructureMapDiagramProps {
  economy: EconomicSummary;
  selectedServiceId?: EssentialServiceId | null;
  onSelectService?: (id: EssentialServiceId) => void;
}

const SERVICE_POSITIONS: Record<EssentialServiceId, { x: number; y: number; short: string }> = {
  electricity: { x: 95, y: 120, short: 'Power Grid' },
  clean_water: { x: 280, y: 50, short: 'Water' },
  transportation: { x: 280, y: 120, short: 'Transit' },
  communications: { x: 280, y: 190, short: 'Comms' },
  sanitation: { x: 470, y: 50, short: 'Sanitation' },
  food: { x: 470, y: 120, short: 'Food' },
  housing: { x: 470, y: 190, short: 'Housing' },
  healthcare: { x: 660, y: 50, short: 'Health' },
  education: { x: 660, y: 120, short: 'Education' },
  public_safety: { x: 660, y: 190, short: 'Safety' },
  financial_services: { x: 845, y: 86, short: 'Finance' },
  logistics: { x: 845, y: 158, short: 'Logistics' },
};

function nodeStroke(enabled: boolean, facilities: number, coverage: number): string {
  if (!enabled || facilities <= 0) return 'var(--border-default)';
  if (coverage < 70) return '#FFFFFF';
  if (coverage < 95) return '#A88932';
  return 'var(--accent-gold)';
}

export function InfrastructureMapDiagram({
  economy,
  selectedServiceId = null,
  onSelectService,
}: InfrastructureMapDiagramProps) {
  const model = economy.essentialServices;

  const edges = useMemo(() => {
    const out: Array<{ from: EssentialServiceId; to: EssentialServiceId }> = [];
    for (const def of ESSENTIAL_SERVICES) {
      for (const dep of def.dependencies) {
        out.push({ from: dep.serviceId, to: def.id });
      }
    }
    return out;
  }, []);

  const children = Math.max(0, toNumberClamped(model.children));
  const working = Math.max(0, toNumberClamped(model.workingAge));
  const elderly = Math.max(0, toNumberClamped(model.elderly));
  const popTotal = Math.max(1, children + working + elderly);

  const cohorts = [
    { label: 'Children', pct: (children / popTotal) * 100, color: '#A88932' },
    { label: 'Working Age', pct: (working / popTotal) * 100, color: '#D4AF37' },
    { label: 'Elderly', pct: (elderly / popTotal) * 100, color: '#71717A' },
  ];

  return (
    <section
      aria-label="Infrastructure dependency network and demographic pyramid"
      className="grid grid-cols-1 gap-4 xl:grid-cols-12"
    >
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 xl:col-span-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-base font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Essential Service Dependency Network
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Click any node to inspect its service card, upstream inputs, and dependent sectors.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-gold)]" aria-hidden="true" /> Stable
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#A88932]" aria-hidden="true" /> Constrained
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full border border-[#FFFFFF] bg-[#1C1C1E]" aria-hidden="true" /> Shortage
            </span>
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2">
          <svg
            viewBox="0 0 940 240"
            className="h-auto w-full min-w-[680px]"
            role="img"
            aria-label="Interactive network diagram of 12 essential services showing utility dependencies and live coverage status"
          >
            {edges.map((edge) => {
              const p1 = SERVICE_POSITIONS[edge.from];
              const p2 = SERVICE_POSITIONS[edge.to];
              if (!p1 || !p2) return null;
              const upstream = model.services[edge.from];
              const isHighlighted =
                selectedServiceId !== null && (edge.from === selectedServiceId || edge.to === selectedServiceId);
              const isDimmed = selectedServiceId !== null && !isHighlighted;
              const stroke =
                model.enabled && upstream?.coveragePct < 70
                  ? '#FFFFFF'
                  : model.enabled && upstream?.coveragePct >= 95
                    ? 'var(--accent-gold)'
                    : 'var(--border-default)';
              const midX = (p1.x + p2.x) / 2;
              return (
                <path
                  key={`${edge.from}-${edge.to}`}
                  d={`M ${p1.x + 56} ${p1.y} C ${midX} ${p1.y}, ${midX} ${p2.y}, ${p2.x - 56} ${p2.y}`}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isHighlighted ? 2.1 : 1.2}
                  strokeDasharray={model.enabled && upstream?.coveragePct < 70 ? '4 3' : undefined}
                  strokeOpacity={isDimmed ? 0.2 : isHighlighted ? 0.95 : 0.5}
                />
              );
            })}

            {ESSENTIAL_SERVICES.map((def) => {
              const pos = SERVICE_POSITIONS[def.id];
              if (!pos) return null;
              const m = model.services[def.id];
              const stroke = nodeStroke(model.enabled, m.facilities, m.coveragePct);
              const isSelected = selectedServiceId === def.id;
              return (
                <g
                  key={def.id}
                  role={onSelectService ? 'button' : undefined}
                  tabIndex={onSelectService ? 0 : undefined}
                  aria-label={`${def.name}: ${model.enabled ? `${m.coveragePct.toFixed(0)}% coverage, ${m.facilities} facilities` : 'Inactive'}`}
                  onClick={onSelectService ? () => onSelectService(def.id) : undefined}
                  onKeyDown={
                    onSelectService
                      ? (event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            onSelectService(def.id);
                          }
                        }
                      : undefined
                  }
                  style={{ cursor: onSelectService ? 'pointer' : 'default' }}
                >
                  <rect
                    x={pos.x - 56}
                    y={pos.y - 22}
                    width="112"
                    height="44"
                    rx="2"
                    fill="var(--bg-surface)"
                    stroke={isSelected ? 'var(--accent-gold-bright)' : stroke}
                    strokeWidth={isSelected ? 2.2 : 1.2}
                  />
                  <text
                    x={pos.x}
                    y={pos.y - 3}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {pos.short}
                  </text>
                  <text
                    x={pos.x}
                    y={pos.y + 12}
                    textAnchor="middle"
                    fill={model.enabled ? stroke : 'var(--text-muted)'}
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {model.enabled ? `${m.coveragePct.toFixed(0)}% · ${m.facilities} fac` : 'Inactive'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Population Age Cohort Breakdown */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 xl:col-span-4 flex flex-col justify-between space-y-4">
        <div>
          <h2
            className="text-base font-semibold text-[var(--accent-champagne)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Demographic Profile
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Population age structure &amp; welfare index.
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex h-5 w-full overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
            {cohorts.map((c) => (
              <div
                key={c.label}
                style={{ width: `${c.pct}%`, backgroundColor: c.color }}
                title={`${c.label}: ${c.pct.toFixed(1)}%`}
              />
            ))}
          </div>

          <div className="space-y-2.5">
            {cohorts.map((c) => (
              <div key={c.label} className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                  <span className="h-2.5 w-2.5" style={{ backgroundColor: c.color }} aria-hidden="true" />
                  {c.label}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">{c.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3">
          <div>
            <div className="text-[10px] text-[var(--text-muted)]">Dependency Ratio</div>
            <div className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
              {model.dependencyRatio.toFixed(2)} : 1
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[var(--text-muted)]">Welfare Index</div>
            <div className="font-mono text-base font-semibold tabular-nums text-[var(--accent-gold-bright)]">
              {model.welfarePct.toFixed(1)}%
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
