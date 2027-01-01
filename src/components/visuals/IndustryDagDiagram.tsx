import { useMemo, useState } from 'react';
import { SECTORS, SECTOR_MAP } from '../../engine/data/industries';
import type { EconomicSummary, GameState, SectorId } from '../../engine/types';
import { formatMoney } from '../../utils/format';

interface IndustryDagDiagramProps {
  state: GameState;
  economy: EconomicSummary;
  selectedId?: SectorId;
  onSelectSector?: (sectorId: SectorId) => void;
  showInspectorBar?: boolean;
  showGlobalBroadcast?: boolean;
}

const NODE_COORDS: Record<SectorId, { x: number; y: number }> = {
  food: { x: 82, y: 102 },
  services: { x: 244, y: 214 },
  retail: { x: 244, y: 102 },
  professional: { x: 406, y: 214 },
  manufacturing: { x: 406, y: 102 },
  education_media: { x: 568, y: 256 },
  logistics: { x: 568, y: 58 },
  realestate: { x: 568, y: 156 },
  finance: { x: 730, y: 58 },
  energy: { x: 730, y: 156 },
  utilities: { x: 892, y: 230 },
  tech: { x: 892, y: 102 },
  healthcare: { x: 1052, y: 58 },
  aerospace: { x: 1052, y: 156 },
  frontier_biotech: { x: 1052, y: 256 },
};

const NODE_W = 122;
const NODE_H = 48;

export const GLOBAL_SYNERGY_RULES = SECTORS.flatMap((source) =>
  source.synergies
    .filter((synergy) => synergy.targetSector === 'all')
    .map((synergy, index) => ({ source, synergy, key: source.id + '-global-' + index }))
);

export function IndustryDagDiagram({
  state,
  economy,
  selectedId: controlledSelectedId,
  onSelectSector,
  showInspectorBar = true,
  showGlobalBroadcast = true,
}: IndustryDagDiagramProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<SectorId>('food');
  const selectedId = controlledSelectedId ?? internalSelectedId;

  const edges = useMemo(() => {
    const list: Array<{ from: SectorId; to: SectorId; kind: 'dependency' | 'synergy' }> = [];
    const seen = new Set<string>();

    for (const sector of SECTORS) {
      for (const dep of sector.dependencies) {
        const key = `d:${dep}->${sector.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ from: dep, to: sector.id, kind: 'dependency' });
        }
      }
    }

    for (const sector of SECTORS) {
      for (const syn of sector.synergies) {
        if (syn.targetSector === 'all') continue;
        const synKey = `s:${sector.id}->${syn.targetSector}`;
        if (!seen.has(synKey)) {
          seen.add(synKey);
          list.push({ from: sector.id, to: syn.targetSector, kind: 'synergy' });
        }
      }
    }

    return list;
  }, []);

  const selected = SECTOR_MAP[selectedId];
  const selectedMetrics = economy.sectors[selectedId];
  const selectedTargetSynergyCount = selected.synergies.filter((synergy) => synergy.targetSector !== 'all').length;
  const selectedGlobalSynergyCount = selected.synergies.filter((synergy) => synergy.targetSector === 'all').length;
  const unlockedCount = SECTORS.filter((s) => economy.sectors[s.id].unlocked).length;

  const isEdgeHighlighted = (from: SectorId, to: SectorId) =>
    from === selectedId || to === selectedId;

  const handleNodeClick = (id: SectorId) => {
    setInternalSelectedId(id);
    onSelectSector?.(id);
  };

  return (
    <section
      aria-label="Interactive sector dependency graph"
      className="border border-white/[0.08] bg-[var(--bg-surface)] p-2 xl:p-3 space-y-1.5 xl:space-y-2 min-w-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            className="text-xs sm:text-sm xl:text-base font-semibold text-[#E8C875] truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sector Topology &amp; Synergy Network
          </h2>
          <p className="hidden xl:block text-[11px] text-neutral-400">
            Select any sector node to trace upstream unlock requirements and downstream synergy flows.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[10px] sm:text-[11px] text-neutral-400 shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3.5 bg-[#D4AF37]" aria-hidden="true" />
            Unlock
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-3.5 border-t border-dashed border-[#E8C875]/60" aria-hidden="true" />
            Synergy
          </span>
          <span className="font-mono tabular-nums text-[#E8C875]">
            {unlockedCount} / {SECTORS.length} Active
          </span>
        </div>
      </div>

      <div className="overflow-x-auto border border-white/[0.06] bg-[#1C1C1E] p-1.5 xl:p-2 min-w-0 max-w-full">
        <svg
          viewBox="0 0 1138 300"
          className="h-[138px] sm:h-[192px] xl:h-[238px] w-full min-w-[640px]"
          role="group"
          aria-labelledby="industry-dag-title industry-dag-description"
        >
          <title id="industry-dag-title">Industry dependency and synergy network</title>
          <desc id="industry-dag-description">Select a sector node using a pointer, Enter, or Space to inspect upstream dependencies and outgoing synergies. Solid lines show unlock dependencies. Dashed lines show directed synergy relationships. Global effects are listed separately.</desc>
          <defs>
            <marker
              id="dag-arrow-gold"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#D4AF37" />
            </marker>
            <marker
              id="dag-arrow-muted"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(255,255,255,0.28)" />
            </marker>
            <marker id="dag-arrow-synergy" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#E8C875" />
            </marker>
            <pattern id="dag-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke="rgba(212,175,55,0.045)"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect x="0" y="0" width="1138" height="296" fill="url(#dag-grid)" />

          {/* Tier band labels */}
          <text x="16" y="18" fill="rgba(212,175,55,0.55)" fontSize="10" fontFamily="var(--font-mono)">
            TERRESTRIAL &amp; SERVICES
          </text>
          <line x1="486" y1="10" x2="486" y2="290" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
          <text x="500" y="18" fill="rgba(212,175,55,0.55)" fontSize="10" fontFamily="var(--font-mono)">
            GLOBAL, ADVISORY &amp; CAPITAL
          </text>
          <line x1="810" y1="10" x2="810" y2="290" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
          <text x="824" y="18" fill="rgba(212,175,55,0.55)" fontSize="10" fontFamily="var(--font-mono)">
            WATER, FRONTIER &amp; ORBITAL
          </text>

          {/* Edges */}
          {edges.map((edge) => {
            const p1 = NODE_COORDS[edge.from];
            const p2 = NODE_COORDS[edge.to];
            if (!p1 || !p2) return null;
            const highlighted = isEdgeHighlighted(edge.from, edge.to);
            // Offset parallel relationships so a dependency never hides a synergy on the same pair.
            const relationshipOffset = edge.kind === 'synergy' ? -6 : 0;
            const x1 = p1.x + NODE_W / 2;
            const y1 = p1.y + relationshipOffset;
            const x2 = p2.x - NODE_W / 2 - 2;
            const y2 = p2.y + relationshipOffset;
            const midX = (x1 + x2) / 2;

            // Back-edge synergy curves gracefully beneath or above
            const isBack = edge.to !== edge.from && p2.x <= p1.x;
            const d = isBack
              ? `M ${p1.x} ${y1 + NODE_H / 2} Q ${(p1.x + p2.x) / 2} ${Math.max(y1, y2) + 48} ${p2.x} ${y2 + NODE_H / 2}`
              : `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;

            const unlockedBoth =
              economy.sectors[edge.from].unlocked && economy.sectors[edge.to].unlocked;

            const stroke =
              edge.kind === 'synergy'
                ? highlighted
                  ? 'rgba(229,193,88,0.85)'
                  : 'rgba(229,193,88,0.16)'
                : highlighted || unlockedBoth
                  ? '#D4AF37'
                  : 'rgba(255,255,255,0.18)';

            return (
              <path
                key={`${edge.kind}-${edge.from}-${edge.to}`}
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={highlighted ? 2 : edge.kind === 'synergy' ? 1 : 1.4}
                strokeDasharray={edge.kind === 'synergy' ? '4 4' : undefined}
                markerEnd={
                  edge.kind === 'dependency'
                    ? highlighted || unlockedBoth
                      ? 'url(#dag-arrow-gold)'
                      : 'url(#dag-arrow-muted)'
                    : 'url(#dag-arrow-synergy)'
                }
              />
            );
          })}

          {/* Nodes */}
          {SECTORS.map((sec) => {
            const coord = NODE_COORDS[sec.id];
            if (!coord) return null;
            const sm = economy.sectors[sec.id];
            const isSelected = sec.id === selectedId;
            const x = coord.x - NODE_W / 2;
            const y = coord.y - NODE_H / 2;

            return (
              <g
                key={sec.id}
                role="button"
                tabIndex={0}
                aria-label={`${sec.name}, ${sm.unlocked ? 'unlocked' : 'locked'}, level ${sm.industryLevel}`}
                aria-pressed={isSelected}
                onClick={() => handleNodeClick(sec.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleNodeClick(sec.id);
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x}
                  y={y}
                  width={NODE_W}
                  height={NODE_H}
                  rx="2"
                  fill={isSelected ? '#27272A' : sm.unlocked ? '#101114' : '#000000'}
                  stroke={
                    isSelected
                      ? '#E8C875'
                      : sm.unlocked
                        ? 'rgba(212,175,55,0.52)'
                        : 'rgba(255,255,255,0.22)'
                  }
                  strokeWidth={isSelected ? 1.8 : 1}
                />
                <text
                  x={x + 9}
                  y={y + 15}
                  fill={sm.unlocked ? '#D4AF37' : '#A1A1AA'}
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                >
                  {String(sec.order).padStart(2, '0')} · {sm.unlocked ? `LV ${sm.industryLevel}` : 'LOCKED'}
                </text>
                <text
                  x={x + 9}
                  y={y + 29}
                  fill={sm.unlocked ? '#E8C875' : '#FFFFFF'}
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  {sec.shortName}
                </text>
                <text
                  x={x + 9}
                  y={y + 42}
                  fill={sm.unlocked ? 'rgba(232,200,117,0.88)' : '#71717A'}
                  fontSize="8.5"
                  fontFamily="var(--font-mono)"
                >
                  {sm.unlocked
                    ? `${formatMoney(sm.netIncomePerSec, state.settings)}/s`
                    : `${sec.synergies.length} synergy`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {showInspectorBar && (
        <div className="flex flex-col gap-3 border border-white/[0.06] bg-[#1C1C1E] p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
              <span className="font-mono text-[#D4AF37]">
                Phase {String(selected.order).padStart(2, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#E8C875]">{selected.name}</span>
              <span aria-hidden="true">·</span>
              <span className={selectedMetrics.unlocked ? 'text-[#E8C875]' : 'text-neutral-500'}>
                {selectedMetrics.unlocked ? 'Active' : 'Locked'}
              </span>
            </div>
            <p className="text-xs text-neutral-400">{selected.description}</p>
          </div>

          <div className="flex shrink-0 items-center gap-4 sm:gap-5 font-mono tabular-nums text-xs">
            <div>
              <div className="font-sans text-[10px] text-neutral-500">Companies</div>
              <div className="text-neutral-100">{selectedMetrics.ownedCompanies}</div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-neutral-500">Directed Links</div>
              <div className="text-[#E8C875]">{selectedTargetSynergyCount}</div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-neutral-500">Global Effects</div>
              <div className="text-[#E8C875]">{selectedGlobalSynergyCount}</div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-neutral-500">Net Income</div>
              <div className="text-[#E8C875]">
                {formatMoney(selectedMetrics.netIncomePerSec, state.settings)}/s
              </div>
            </div>
          </div>
        </div>
      )}
      {showGlobalBroadcast && GLOBAL_SYNERGY_RULES.length > 0 && (
        <section aria-label="Global industry synergy effects" className="space-y-3 border border-white/[0.08] bg-[#1C1C1E] p-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#E8C875]">Global Synergy Broadcast</h3>
              <p className="text-xs text-neutral-400">These effects apply across all sectors and are listed separately from directed links.</p>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#E8C875]">{GLOBAL_SYNERGY_RULES.length} global rules</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {GLOBAL_SYNERGY_RULES.map(({ source, synergy, key }) => {
              const level = economy.sectors[source.id].industryLevel;
              const active = level > 0;
              return (
                <article key={key} className="border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#E8C875]">{source.shortName}</span>
                    <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-[#E8C875]' : 'text-neutral-500'}`}>
                      {active ? `Active · Lv ${level}` : 'Inactive · Lv 0'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-neutral-400">{synergy.description}</p>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </section>
  );
}
