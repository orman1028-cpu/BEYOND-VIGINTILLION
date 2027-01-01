import {
  Briefcase,
  Building2,
  Cpu,
  Dna,
  Droplets,
  Factory,
  GraduationCap,
  Headphones,
  HeartPulse,
  Landmark,
  Lock,
  Rocket,
  ShoppingBag,
  Truck,
  UtensilsCrossed,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { SECTORS } from '../../engine/data/industries';
import type { EconomicSummary, GameSettings, SectorId } from '../../engine/types';
import { formatMoney } from '../../utils/format';

export const SECTOR_ICON_MAP: Record<SectorId, LucideIcon> = {
  food: UtensilsCrossed,
  retail: ShoppingBag,
  services: Headphones,
  professional: Briefcase,
  manufacturing: Factory,
  education_media: GraduationCap,
  realestate: Building2,
  logistics: Truck,
  finance: Landmark,
  energy: Zap,
  utilities: Droplets,
  tech: Cpu,
  healthcare: HeartPulse,
  aerospace: Rocket,
  frontier_biotech: Dna,
};

interface OrbitalSectorRingProps {
  economy: EconomicSummary;
  settings: GameSettings;
  selectedSectorId: SectorId | null;
  recommendedSectorId: SectorId | null;
  onSelectSector: (sectorId: SectorId) => void;
  reducedMotion?: boolean;
  children: React.ReactNode;
}

interface PositionedNode {
  id: SectorId;
  index: number;
  xPct: number;
  yPct: number;
  angleDeg: number;
  isOwned: boolean;
  isUnlocked: boolean;
  isSelected: boolean;
  isRecommended: boolean;
  isDependencyOfSelected: boolean;
  isSynergyTargetOfSelected: boolean;
}

const CENTER = 50;
// Radius in SVG / container percentage space leaves safe breathing room for touch targets
const RING_RADIUS = 41.5;

export function OrbitalSectorRing({
  economy,
  settings,
  selectedSectorId,
  recommendedSectorId,
  onSelectSector,
  reducedMotion = false,
  children,
}: OrbitalSectorRingProps) {
  const selectedDef = useMemo(
    () => (selectedSectorId ? economy.sectors[selectedSectorId]?.def ?? null : null),
    [economy.sectors, selectedSectorId]
  );

  const nodes = useMemo<PositionedNode[]>(() => {
    const depSet = new Set<SectorId>(selectedDef?.dependencies ?? []);
    const synSet = new Set<SectorId>(
      (selectedDef?.synergies ?? [])
        .map((s) => s.targetSector)
        .filter((target): target is SectorId => target !== 'all')
    );

    const count = SECTORS.length;
    return SECTORS.map((sector, index) => {
      const angleDeg = -90 + index * (360 / count);
      const rad = (angleDeg * Math.PI) / 180;
      const metrics = economy.sectors[sector.id];
      const isOwned = (metrics?.ownedCompanies ?? 0) > 0;
      const isUnlocked = Boolean(metrics?.unlocked);

      return {
        id: sector.id,
        index,
        xPct: CENTER + Math.cos(rad) * RING_RADIUS,
        yPct: CENTER + Math.sin(rad) * RING_RADIUS,
        angleDeg,
        isOwned,
        isUnlocked,
        isSelected: selectedSectorId === sector.id,
        isRecommended: recommendedSectorId === sector.id,
        isDependencyOfSelected: depSet.has(sector.id),
        isSynergyTargetOfSelected: synSet.has(sector.id),
      };
    });
  }, [economy.sectors, recommendedSectorId, selectedDef, selectedSectorId]);

  const nodeById = useMemo(() => {
    const map = new Map<SectorId, PositionedNode>();
    for (const n of nodes) map.set(n.id, n);
    return map;
  }, [nodes]);

  // Identify top-performing owned sector + next priority sector for quiet desktop floating labels
  const topOwnedSectorId = useMemo<SectorId | null>(() => {
    let bestId: SectorId | null = null;
    let bestScore = -Infinity;
    for (const s of SECTORS) {
      const m = economy.sectors[s.id];
      if (!m || m.ownedCompanies <= 0) continue;
      const score = m.netIncomePerSec.m > 0 ? m.netIncomePerSec.e + Math.log10(Math.max(1, m.netIncomePerSec.m)) : m.industryLevel - 100;
      if (score > bestScore) {
        bestScore = score;
        bestId = s.id;
      }
    }
    return bestId;
  }, [economy.sectors]);

  const calloutIds = useMemo(() => {
    const ids = new Set<SectorId>();
    if (topOwnedSectorId) ids.add(topOwnedSectorId);
    if (recommendedSectorId) ids.add(recommendedSectorId);
    if (selectedSectorId) ids.add(selectedSectorId);
    return ids;
  }, [recommendedSectorId, selectedSectorId, topOwnedSectorId]);

  const selectedNode = selectedSectorId ? nodeById.get(selectedSectorId) ?? null : null;

  return (
    <div
      className="relative mx-auto w-full max-w-[360px] sm:max-w-[440px] lg:max-w-[500px] aspect-square select-none"
      aria-label="Wealth Core and 15 interconnected industry sectors"
    >
      {/* Orbital SVG tracks, radial spokes, and DAG dependency/synergy arcs */}
      <svg
        viewBox="0 0 100 100"
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="bv-orbital-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.18" />
            <stop offset="56%" stopColor="#D4AF37" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft ambient radial wash behind the core */}
        <circle cx="50" cy="50" r="46" fill="url(#bv-orbital-glow)" />

        {/* Subtle outer horology ticks */}
        <circle
          cx="50"
          cy="50"
          r={RING_RADIUS + 4.2}
          fill="none"
          stroke="rgba(212,175,55,0.16)"
          strokeWidth="0.22"
          strokeDasharray="0.8 2.2"
        />

        {/* Primary orbital track linking all 15 sectors */}
        <circle
          cx="50"
          cy="50"
          r={RING_RADIUS}
          fill="none"
          stroke="rgba(212,175,55,0.28)"
          strokeWidth="0.28"
          strokeDasharray="1.6 1.6"
        />

        {/* Inner containment orbit */}
        <circle
          cx="50"
          cy="50"
          r="28.5"
          fill="none"
          stroke="rgba(212,175,55,0.22)"
          strokeWidth="0.22"
        />

        {/* Radial spokes from Wealth Core to every sector */}
        {nodes.map((node) => {
          const rad = (node.angleDeg * Math.PI) / 180;
          const x1 = CENTER + Math.cos(rad) * 26.5;
          const y1 = CENTER + Math.sin(rad) * 26.5;
          const x2 = CENTER + Math.cos(rad) * (RING_RADIUS - 3.6);
          const y2 = CENTER + Math.sin(rad) * (RING_RADIUS - 3.6);

          const activeStroke = node.isSelected
            ? 'rgba(245,230,196,0.92)'
            : node.isOwned
              ? 'rgba(212,175,55,0.58)'
              : node.isRecommended || node.isUnlocked
                ? 'rgba(229,193,88,0.42)'
                : 'rgba(212,175,55,0.14)';

          return (
            <line
              key={`spoke-${node.id}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={activeStroke}
              strokeWidth={node.isSelected ? '0.6' : node.isOwned ? '0.38' : '0.22'}
              strokeDasharray={node.isOwned || node.isSelected ? undefined : '1.1 1.4'}
            />
          );
        })}

        {/* Active DAG dependency & synergy chords when a node is selected */}
        {selectedNode && selectedDef && (
          <>
            {selectedDef.dependencies.map((depId) => {
              const depNode = nodeById.get(depId);
              if (!depNode) return null;
              return (
                <path
                  key={`dep-${depId}-${selectedNode.id}`}
                  d={`M ${depNode.xPct} ${depNode.yPct} Q 50 50 ${selectedNode.xPct} ${selectedNode.yPct}`}
                  fill="none"
                  stroke="rgba(229,193,88,0.72)"
                  strokeWidth="0.45"
                  strokeDasharray="1.5 1"
                />
              );
            })}
            {selectedDef.synergies
              .filter((s) => s.targetSector !== 'all')
              .map((syn, idx) => {
                const targetNode = nodeById.get(syn.targetSector as SectorId);
                if (!targetNode) return null;
                return (
                  <path
                    key={`syn-${syn.targetSector}-${idx}`}
                    d={`M ${selectedNode.xPct} ${selectedNode.yPct} Q 50 50 ${targetNode.xPct} ${targetNode.yPct}`}
                    fill="none"
                    stroke="rgba(212,175,55,0.68)"
                    strokeWidth="0.42"
                    strokeDasharray="0.9 1.2"
                  />
                );
              })}
          </>
        )}
      </svg>

      {/* Center Wealth Core */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="pointer-events-auto">{children}</div>
      </div>

      {/* 15 Interactive Sector Nodes */}
      {nodes.map((node) => {
        const metrics = economy.sectors[node.id];
        const Icon = SECTOR_ICON_MAP[node.id];
        const sectorLabel = metrics.def.shortName;
        const orderLabel = String(metrics.def.order).padStart(2, '0');
        const statusText = node.isOwned
          ? `Active · Level ${metrics.industryLevel} · ${formatMoney(metrics.netIncomePerSec, settings)}/s`
          : node.isUnlocked
            ? 'Unlocked · Ready to acquire'
            : 'Locked · Tap to view requirements';

        const nodeClasses = node.isSelected
          ? 'border-[#E8C875] bg-[#1C1C1E] text-[#E8C875] scale-[1.06] z-30'
          : node.isOwned
            ? 'border-[#D4AF37] bg-[#101114] text-[#E8C875] hover:border-[#E8C875] hover:scale-[1.03] z-20'
            : node.isRecommended
              ? `border-[#E8C875]/80 bg-[#101114] text-[#E8C875] hover:border-[#E8C875] hover:scale-[1.03] z-20 ${
                  !reducedMotion ? 'ring-1 ring-[#D4AF37]/45' : ''
                }`
              : node.isUnlocked
                ? 'border-[#735D24] bg-[#101114] text-[#D4AF37] hover:border-[#E8C875] hover:text-[#E8C875] hover:scale-[1.03] z-10'
                : node.isDependencyOfSelected
                  ? 'border-[#E8C875]/70 bg-[#1C1C1E] text-[#E8C875] hover:scale-[1.03] z-20'
                  : node.isSynergyTargetOfSelected
                    ? 'border-[#D4AF37] bg-[#1C1C1E] text-[#E8C875] hover:scale-[1.03] z-20'
                    : 'border-[#292929] bg-[#101114] text-[#71717A] hover:border-[#735D24] hover:text-[#A1A1AA] hover:scale-[1.03] z-10';

        // Place quiet callout labels strictly outside the ring on desktop/tablet only
        const showDesktopCallout = calloutIds.has(node.id);
        const onRightSide = node.xPct >= 50;

        return (
          <div
            key={node.id}
            style={{ left: `${node.xPct}%`, top: `${node.yPct}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <button
              type="button"
              data-testid={`orbital-sector-${node.id}`}
              aria-pressed={node.isSelected}
              aria-label={`Sector ${orderLabel}: ${metrics.def.name} — ${statusText}`}
              onClick={() => onSelectSector(node.id)}
              className={`group relative flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full border transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C875] ${nodeClasses}`}
            >
              {/* Expand touch hitbox on mobile to >=44px without inflating visual ring */}
              <span aria-hidden="true" className="absolute -inset-1 rounded-full" />

              {!node.isUnlocked && !node.isSelected && !node.isDependencyOfSelected ? (
                <Lock className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              ) : (
                <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" aria-hidden="true" />
              )}

              {/* Subtle tiny corner lock badge if locked while selected/highlighted */}
              {!node.isUnlocked && (node.isSelected || node.isDependencyOfSelected) && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#000000] bg-[#1C1C1E] text-[#E8C875]"
                >
                  <Lock className="h-2.5 w-2.5" />
                </span>
              )}

              {/* Crisp numeric order pip for active/selected sectors */}
              {node.isOwned && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 rounded-sm border border-[#D4AF37]/70 bg-[#1C1C1E] px-1 text-[9px] font-mono font-semibold leading-tight text-[#E8C875] tabular-nums"
                >
                  {metrics.ownedCompanies}
                </span>
              )}
            </button>

            {/* Quiet floating desktop-only label for top/next/selected sectors (never clutters mobile) */}
            {showDesktopCallout && (
              <button
                type="button"
                onClick={() => onSelectSector(node.id)}
                className={`hidden md:flex flex-col pointer-events-auto absolute top-1/2 -translate-y-1/2 whitespace-nowrap cursor-pointer text-left transition-opacity ${
                  onRightSide ? 'left-full ml-2.5 items-start' : 'right-full mr-2.5 items-end text-right'
                }`}
              >
                <span className="text-[10px] font-semibold tracking-[0.06em] uppercase text-[#E8C875]">
                  {orderLabel}. {sectorLabel}
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    node.isOwned ? 'text-[#E8C875]' : node.isUnlocked ? 'text-[#D4AF37]' : 'text-[#71717A]'
                  }`}
                >
                  {node.isOwned
                    ? `Lv ${metrics.industryLevel} · ${formatMoney(metrics.netIncomePerSec, settings)}/s`
                    : node.isUnlocked
                      ? 'Ready'
                      : 'Locked'}
                </span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
