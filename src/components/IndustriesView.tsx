import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  GitFork,
  Globe2,
  Layers,
  Lock,
  Network,
  Sparkles,
} from 'lucide-react';
import { add, ZERO } from '../engine/bigNum';
import { SECTOR_MAP, SECTORS } from '../engine/data/industries';
import type { EconomicSummary, GameState, NavTab, SectorId } from '../engine/types';
import { formatMoney } from '../utils/format';
import { RequirementList } from './RequirementList';
import { GLOBAL_SYNERGY_RULES, IndustryDagDiagram } from './visuals/IndustryDagDiagram';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type DagWorkspaceTab = 'topology' | 'directory' | 'synergies';
type SectorFilter = 'all' | 'unlocked' | 'locked' | 'terrestrial' | 'orbital';

interface IndustriesViewProps {
  state: GameState;
  economy: EconomicSummary;
  onNavigateEmpire: () => void;
  onNavigate?: (tab: NavTab) => void;
  onSelectSector?: (sectorId: SectorId) => void;
}

const TERRESTRIAL_IMG = VISUAL_ASSETS.sectorTerrestrial;
const ORBITAL_IMG = VISUAL_ASSETS.sectorOrbital;
const NON_ORBITAL_SECTOR_COUNT = SECTORS.filter((sector) => sector.tier !== 'orbital').length;
const ORBITAL_SECTOR_COUNT = SECTORS.filter((sector) => sector.tier === 'orbital').length;

export function IndustriesView({
  state,
  economy,
  onNavigateEmpire,
  onNavigate,
  onSelectSector,
}: IndustriesViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<DagWorkspaceTab>('topology');
  const [selectedSectorId, setSelectedSectorId] = useState<SectorId>('food');
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>('all');
  const [terrErr, setTerrErr] = useState(false);
  const [orbErr, setOrbErr] = useState(false);

  const handleSelectSector = (sectorId: SectorId) => {
    setSelectedSectorId(sectorId);
    onSelectSector?.(sectorId);
  };

  const handleOpenInEmpire = (sectorId: SectorId) => {
    onSelectSector?.(sectorId);
    onNavigateEmpire();
  };

  const unlockedCount = useMemo(
    () => SECTORS.filter((sec) => economy.sectors[sec.id].unlocked).length,
    [economy.sectors]
  );

  const totalOwnedCompanies = useMemo(
    () => SECTORS.reduce((sum, sec) => sum + economy.sectors[sec.id].ownedCompanies, 0),
    [economy.sectors]
  );

  const totalIndustryNetPerSec = useMemo(
    () => SECTORS.reduce((sum, sec) => add(sum, economy.sectors[sec.id].netIncomePerSec), ZERO),
    [economy.sectors]
  );

  const filteredSectors = useMemo(() => {
    return SECTORS.filter((sec) => {
      const unlocked = economy.sectors[sec.id].unlocked;
      if (sectorFilter === 'unlocked') return unlocked;
      if (sectorFilter === 'locked') return !unlocked;
      if (sectorFilter === 'terrestrial') return sec.tier !== 'orbital';
      if (sectorFilter === 'orbital') return sec.tier === 'orbital';
      return true;
    });
  }, [economy.sectors, sectorFilter]);

  const activeDirectorySectorId = useMemo(() => {
    if (filteredSectors.some((sec) => sec.id === selectedSectorId)) {
      return selectedSectorId;
    }
    return filteredSectors[0]?.id ?? 'food';
  }, [filteredSectors, selectedSectorId]);

  const inspectedSector = SECTOR_MAP[
    workspaceTab === 'directory' ? activeDirectorySectorId : selectedSectorId
  ];
  const inspectedMetrics = economy.sectors[inspectedSector.id];
  const directedSynergyCount = inspectedSector.synergies.filter(
    (synergy) => synergy.targetSector !== 'all'
  ).length;
  const globalSynergyCount = inspectedSector.synergies.filter(
    (synergy) => synergy.targetSector === 'all'
  ).length;

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-1.5 sm:space-y-2 xl:space-y-2.5">
      {/* Compact DAG Command Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[52px] sm:min-h-[60px]"
        imageSrc={TERRESTRIAL_IMG}
        imageAlt="Terrestrial global financial districts"
        kicker="Industrial Progression · DAG"
        title="Industry Dependency Graph"
        rightSlot={
          <div className="hidden sm:flex flex-wrap items-center gap-2">
            <div className="border border-[#D4AF37]/30 bg-black/60 px-2.5 py-1 text-right font-mono tabular-nums backdrop-blur-sm">
              <div className="text-[9px] font-sans uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Synergy Power
              </div>
              <div className="text-xs font-semibold text-[var(--accent-gold-bright)]">
                {economy.synergyPowerMult.toFixed(2)}×
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('taxonomy')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] bg-black/65 hover:bg-[#D4AF37]/15 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Strategy Lab</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateEmpire}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Manage Portfolio</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        }
      />

      {/* Compact 4-Metric KPI Strip */}
      <section
        aria-label="Sector network summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px border border-[var(--border-subtle)] bg-white/[0.08] min-w-0"
      >
        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 xl:px-3 xl:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <GitFork className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Active Sectors</span>
          </div>
          <div className="flex items-baseline justify-between gap-2 shrink-0">
            <span className="font-mono text-xs sm:text-sm xl:text-base font-semibold tabular-nums text-[var(--accent-champagne)]">
              {unlockedCount} / {SECTORS.length}
            </span>
            <span className="hidden sm:inline text-[9px] font-mono text-[var(--text-muted)]">
              {NON_ORBITAL_SECTOR_COUNT}T · {ORBITAL_SECTOR_COUNT}O
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 xl:px-3 xl:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Sparkles className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Synergy Mult</span>
          </div>
          <div className="font-mono text-xs sm:text-sm xl:text-base font-semibold tabular-nums text-[var(--accent-gold-bright)] shrink-0">
            {economy.synergyPowerMult.toFixed(2)}×
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 xl:px-3 xl:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Layers className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Companies</span>
          </div>
          <div className="font-mono text-xs sm:text-sm xl:text-base font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
            {totalOwnedCompanies}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 xl:px-3 xl:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Globe2 className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Sector Net</span>
          </div>
          <div className="font-mono text-xs sm:text-sm xl:text-base font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
            {formatMoney(totalIndustryNetPerSec, state.settings)}/s
          </div>
        </div>
      </section>

      {/* 3-Tab Workspace Selector */}
      <div
        role="tablist"
        aria-label="Industry dependency workspaces"
        className="grid grid-cols-3 gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 min-w-0"
      >
        {(
          [
            {
              id: 'topology' as const,
              mobileLabel: 'Topology',
              desktopLabel: `Topology Network (${unlockedCount}/${SECTORS.length})`,
              icon: Network,
            },
            {
              id: 'directory' as const,
              mobileLabel: `Sectors (${SECTORS.length})`,
              desktopLabel: `Sector Directory (${SECTORS.length})`,
              icon: Layers,
            },
            {
              id: 'synergies' as const,
              mobileLabel: `Global (${GLOBAL_SYNERGY_RULES.length})`,
              desktopLabel: `Global Synergies & Horizons (${GLOBAL_SYNERGY_RULES.length})`,
              icon: Sparkles,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = workspaceTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setWorkspaceTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer min-w-0 ${
                active
                  ? 'bg-[#D4AF37]/15 text-[var(--accent-gold-bright)] border border-[#D4AF37]/45'
                  : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-white/[0.03]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{tab.mobileLabel}</span>
              <span className="truncate hidden sm:inline">{tab.desktopLabel}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TOPOLOGY NETWORK & INSPECTOR */}
      {workspaceTab === 'topology' && (
        <div className="space-y-1.5 sm:space-y-2 xl:space-y-2.5 min-w-0">
          <IndustryDagDiagram
            state={state}
            economy={economy}
            selectedId={selectedSectorId}
            onSelectSector={handleSelectSector}
            showInspectorBar={false}
            showGlobalBroadcast={false}
          />

          {/* Compact Selected Node Inspector */}
          <section
            aria-label={`Selected sector: ${inspectedSector.name}`}
            className="border border-white/[0.08] bg-[var(--bg-surface)] p-2 xl:p-3 space-y-1.5 xl:space-y-2 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-white/[0.06]">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0 text-xs">
                <span className="font-mono tabular-nums text-[#D4AF37]">
                  Phase {String(inspectedSector.order).padStart(2, '0')}
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <h3
                  className="text-sm xl:text-base font-semibold text-[var(--accent-champagne)] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {inspectedSector.name}
                </h3>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <span className="capitalize text-[11px] text-[var(--text-secondary)]">
                  {inspectedSector.tier}
                </span>
                <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    inspectedMetrics.unlocked ? 'text-[#E8C875]' : 'text-neutral-400'
                  }`}
                >
                  {inspectedMetrics.unlocked ? (
                    <Check className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3 h-3" aria-hidden="true" />
                  )}
                  {inspectedMetrics.unlocked ? `Lv ${inspectedMetrics.industryLevel}` : 'Locked'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 font-mono tabular-nums text-[11px] shrink-0">
                <span className="text-[var(--text-secondary)]">
                  {inspectedMetrics.ownedCompanies} co · {directedSynergyCount} dir · {globalSynergyCount} glb
                </span>
                <span className="text-[var(--accent-gold-bright)] font-semibold">
                  {formatMoney(inspectedMetrics.netIncomePerSec, state.settings)}/s
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenInEmpire(inspectedSector.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                >
                  <span>Inspect Sector</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start min-w-0">
              {/* Left: Description & Clickable Upstream Dependencies */}
              <div className="md:col-span-6 space-y-1 min-w-0">
                <p className="text-[11px] xl:text-xs text-[var(--text-secondary)] leading-snug line-clamp-1 xl:line-clamp-2">
                  {inspectedSector.description}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[var(--text-muted)]">Depends on:</span>
                  {inspectedSector.dependencies.length === 0 ? (
                    <span className="text-[var(--text-secondary)]">Root sector (available at start)</span>
                  ) : (
                    inspectedSector.dependencies.map((depId, idx) => {
                      const dep = SECTOR_MAP[depId];
                      const depUnlocked = economy.sectors[depId].unlocked;
                      return (
                        <span key={depId} className="inline-flex items-center gap-1">
                          {idx > 0 && <span className="text-[var(--text-muted)]">+</span>}
                          <button
                            type="button"
                            onClick={() => handleSelectSector(depId)}
                            className={`px-1.5 py-0.5 border text-[11px] transition-colors cursor-pointer ${
                              depUnlocked
                                ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E8C875] hover:bg-[#D4AF37]/20'
                                : 'border-white/[0.12] bg-white/[0.02] text-neutral-300 hover:border-white/25'
                            }`}
                          >
                            {dep.shortName}
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right: Unlock Requirements (if locked) or Active Synergies */}
              <div className="md:col-span-6 border-t md:border-t-0 md:border-l border-white/[0.06] pt-1.5 md:pt-0 md:pl-3 min-w-0">
                {!inspectedMetrics.unlocked ? (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Unlock Requirements
                    </div>
                    <div className="max-h-[56px] xl:max-h-[78px] overflow-y-auto pr-1">
                      <RequirementList evaluation={inspectedMetrics.unlockEval} compact />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      Cross-Sector Economic Synergies
                    </div>
                    <ul className="max-h-[56px] xl:max-h-[78px] overflow-y-auto space-y-0.5 pr-1 text-[11px] text-[var(--text-secondary)]">
                      {inspectedSector.synergies.map((sy) => (
                        <li key={sy.description} className="flex items-start gap-1.5">
                          <ArrowRight className="w-3 h-3 mt-0.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                          <span>{sy.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: SECTOR DIRECTORY (MASTER–DETAIL SPLIT) */}
      {workspaceTab === 'directory' && (
        <div className="space-y-1.5 sm:space-y-2 xl:space-y-2.5 min-w-0">
          {/* Single-Line Filter Bar */}
          <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 sm:px-2.5 sm:py-1.5 min-w-0">
            <div className="grid grid-cols-5 sm:flex sm:items-center gap-1 sm:gap-1.5 w-full sm:w-auto">
              {(
                [
                  { id: 'all' as const, mobileLabel: 'All', label: `All (${SECTORS.length})` },
                  { id: 'unlocked' as const, mobileLabel: `Open (${unlockedCount})`, label: `Unlocked (${unlockedCount})` },
                  { id: 'locked' as const, mobileLabel: `Lock (${SECTORS.length - unlockedCount})`, label: `Locked (${SECTORS.length - unlockedCount})` },
                  { id: 'terrestrial' as const, mobileLabel: `Earth (${NON_ORBITAL_SECTOR_COUNT})`, label: `Terrestrial (${NON_ORBITAL_SECTOR_COUNT})` },
                  { id: 'orbital' as const, mobileLabel: `Orbit (${ORBITAL_SECTOR_COUNT})`, label: `Orbital (${ORBITAL_SECTOR_COUNT})` },
                ] as const
              ).map((item) => {
                const active = sectorFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSectorFilter(item.id)}
                    aria-label={item.label}
                    className={`px-1 sm:px-2 py-1 text-[10px] sm:text-[11px] font-medium whitespace-nowrap truncate text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#D4AF37]/15 text-[var(--accent-gold-bright)] border border-[#D4AF37]/45'
                        : 'text-[var(--text-secondary)] border border-white/[0.08] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="sm:hidden">{item.mobileLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
              Showing {filteredSectors.length} sectors
            </span>
          </div>

          {/* Master–Detail Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2 xl:gap-2.5 items-start min-w-0">
            {/* Master List */}
            <div className="md:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-white/[0.06] max-h-[92px] md:max-h-[304px] xl:max-h-[420px] overflow-y-auto min-w-0">
              {filteredSectors.map((sec) => {
                const sm = economy.sectors[sec.id];
                const isSelected = sec.id === activeDirectorySectorId;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleSelectSector(sec.id)}
                    className={`w-full text-left px-3 py-1.5 xl:py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#D4AF37]/12 ring-1 ring-inset ring-[#D4AF37]/45'
                        : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                        <span className="font-mono tabular-nums">
                          {String(sec.order).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{sec.tier}</span>
                        <span aria-hidden="true">·</span>
                        <span className={sm.unlocked ? 'text-[#E8C875]' : 'text-neutral-500'}>
                          {sm.unlocked ? `Lv ${sm.industryLevel}` : 'Locked'}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {sec.name}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-2 font-mono tabular-nums text-[11px]">
                      {sm.unlocked ? (
                        <>
                          <span className="text-[var(--accent-gold-bright)]">
                            {formatMoney(sm.netIncomePerSec, state.settings)}/s
                          </span>
                          <Check className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <span className="text-neutral-500">{sec.synergies.length} syn</span>
                          <Lock className="w-3.5 h-3.5 text-neutral-500" aria-hidden="true" />
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Detail Inspector */}
            <article
              aria-label={inspectedSector.name}
              className="md:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 xl:p-4 space-y-1.5 xl:space-y-2.5 min-w-0"
            >
              <div className="flex items-start justify-between gap-2 pb-1.5 xl:pb-2 border-b border-white/[0.06]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span className="font-mono tabular-nums text-[#D4AF37]">
                      {String(inspectedSector.order).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{inspectedSector.tier}</span>
                    <span aria-hidden="true">·</span>
                    <span className={inspectedMetrics.unlocked ? 'text-[var(--accent-gold-bright)]' : 'text-neutral-400'}>
                      {inspectedMetrics.unlocked ? 'Unlocked' : 'Locked'}
                    </span>
                  </div>
                  <h2
                    className="mt-0.5 text-sm sm:text-base xl:text-lg font-semibold text-[var(--accent-champagne)] truncate"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {inspectedSector.name}
                  </h2>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums text-xs">
                  <div className="text-[10px] font-sans text-[var(--text-muted)]">
                    Lv {inspectedMetrics.industryLevel} · {inspectedMetrics.ownedCompanies} co
                  </div>
                  <div className="text-[var(--accent-gold-bright)] font-semibold">
                    {formatMoney(inspectedMetrics.netIncomePerSec, state.settings)}/s
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 xl:space-y-2.5 max-h-[164px] sm:max-h-none overflow-y-auto pr-0.5">
                <p className="text-[11px] xl:text-xs text-[var(--text-secondary)] leading-snug line-clamp-2">
                  {inspectedSector.description}
                </p>

                {/* Upstream Dependencies */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] xl:text-xs">
                  <span className="text-[var(--text-muted)]">Depends on:</span>
                  {inspectedSector.dependencies.length === 0 ? (
                    <span className="text-[var(--text-secondary)]">Root sector (available at start)</span>
                  ) : (
                    inspectedSector.dependencies.map((depId, i) => {
                      const dep = SECTOR_MAP[depId];
                      const depUnlocked = economy.sectors[depId].unlocked;
                      return (
                        <span key={depId} className="inline-flex items-center gap-1">
                          {i > 0 && <span className="text-[var(--text-muted)]">+</span>}
                          <button
                            type="button"
                            onClick={() => handleSelectSector(depId)}
                            className={`px-2 py-0.5 border text-[11px] transition-colors cursor-pointer ${
                              depUnlocked
                                ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E8C875] hover:bg-[#D4AF37]/20'
                                : 'border-white/[0.12] bg-white/[0.02] text-neutral-300 hover:border-white/25'
                            }`}
                          >
                            {dep.shortName}
                          </button>
                        </span>
                      );
                    })
                  )}
                </div>

                {/* Synergies & Unlock Criteria */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1.5 xl:pt-2 border-t border-white/[0.06]">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Cross-Sector Economic Synergies
                    </div>
                    <ul className="sm:max-h-[78px] xl:max-h-[108px] sm:overflow-y-auto space-y-1 pr-1 text-[11px] text-[var(--text-secondary)]">
                      {inspectedSector.synergies.map((sy) => (
                        <li key={sy.description} className="flex items-start gap-1.5">
                          <ArrowRight className="w-3 h-3 mt-0.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                          <span>{sy.description}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-white/[0.06] pt-1.5 sm:pt-0 sm:pl-3 min-w-0">
                    {inspectedMetrics.unlocked ? (
                      <div className="space-y-1 text-[11px]">
                        <div className="font-medium text-[var(--text-secondary)]">
                          Sector Telemetry
                        </div>
                        <div className="text-[var(--accent-gold-bright)] font-mono tabular-nums">
                          Unlocked &amp; Active
                        </div>
                        <p className="text-[var(--text-muted)] line-clamp-2">
                          All upstream DAG requirements satisfied. Build or upgrade holdings in Empire Management.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                          Unlock Requirements
                        </div>
                        <div className="sm:max-h-[78px] xl:max-h-[108px] sm:overflow-y-auto pr-1">
                          <RequirementList evaluation={inspectedMetrics.unlockEval} compact />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 xl:pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    handleSelectSector(inspectedSector.id);
                    setWorkspaceTab('topology');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium border border-white/[0.14] text-[var(--text-primary)] hover:border-[#D4AF37]/45 transition-colors cursor-pointer"
                >
                  <Network className="w-3 h-3 text-[#D4AF37]" aria-hidden="true" />
                  <span>Trace in Topology</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenInEmpire(inspectedSector.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                >
                  <span>Open in Empire</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </article>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL SYNERGY BROADCAST & ECONOMIC HORIZONS */}
      {workspaceTab === 'synergies' && (
        <div className="space-y-1.5 sm:space-y-2 xl:space-y-2.5 min-w-0">
          {/* Compact Dual Horizon Cards */}
          <div className="grid grid-cols-2 gap-2 xl:gap-2.5 items-stretch">
            <div className="relative h-20 xl:h-28 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {!terrErr && (
                <img
                  src={TERRESTRIAL_IMG}
                  alt="Terrestrial global financial districts"
                  referrerPolicy="no-referrer"
                  onError={() => setTerrErr(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.90) 100%)',
                }}
              />
              <div className="relative z-10 h-full p-2 sm:p-3 flex flex-col justify-end">
                <div className="text-[10px] sm:text-[11px] text-[var(--accent-gold)] truncate">
                  {NON_ORBITAL_SECTOR_COUNT} Terrestrial Sectors
                </div>
                <div
                  className="text-xs sm:text-sm xl:text-base font-semibold text-[var(--accent-champagne)] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Terrestrial Economy
                </div>
              </div>
            </div>

            <div className="relative h-20 xl:h-28 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {!orbErr && (
                <img
                  src={ORBITAL_IMG}
                  alt="Orbital titanium and gold station ring"
                  referrerPolicy="no-referrer"
                  onError={() => setOrbErr(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.90) 100%)',
                }}
              />
              <div className="relative z-10 h-full p-2 sm:p-3 flex flex-col justify-end">
                <div className="text-[10px] sm:text-[11px] text-[var(--accent-gold)] truncate">
                  {ORBITAL_SECTOR_COUNT} Orbital Frontier
                </div>
                <div
                  className="text-xs sm:text-sm xl:text-base font-semibold text-[var(--accent-champagne)] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Biotech &amp; Aerospace
                </div>
              </div>
            </div>
          </div>

          {/* Global Synergy Broadcast Grid */}
          <section
            aria-label="Global industry synergy effects"
            className="space-y-1.5 xl:space-y-2 border border-white/[0.08] bg-[var(--bg-surface)] p-2.5 xl:p-3 min-w-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3
                  className="text-xs sm:text-sm font-semibold text-[#E8C875]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Global Synergy Broadcast
                </h3>
                <p className="hidden sm:block text-[11px] text-neutral-400">
                  Cross-economy modifiers radiating across all 15 sectors. Select any rule to inspect its source sector.
                </p>
              </div>
              <span className="font-mono text-[10px] sm:text-[11px] tabular-nums text-[#E8C875] shrink-0">
                {GLOBAL_SYNERGY_RULES.length} rules · {economy.synergyPowerMult.toFixed(2)}×
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[260px] md:max-h-[205px] xl:max-h-[275px] overflow-y-auto pr-0.5">
              {GLOBAL_SYNERGY_RULES.map(({ source, synergy, key }) => {
                const level = economy.sectors[source.id].industryLevel;
                const active = level > 0;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      handleSelectSector(source.id);
                      setWorkspaceTab('directory');
                    }}
                    className={`text-left border px-3 py-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D4AF37]/35 bg-[#D4AF37]/[0.06] hover:bg-[#D4AF37]/12'
                        : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#E8C875] truncate">{source.shortName}</span>
                      <span
                        className={`font-mono text-[10px] tabular-nums shrink-0 ${
                          active ? 'text-[#E8C875]' : 'text-neutral-500'
                        }`}
                      >
                        {active ? `Active · Lv ${level}` : 'Inactive · Lv 0'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-neutral-400 line-clamp-2">
                      {synergy.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Mobile Cross-Module Action Bar */}
      <div className="grid grid-cols-2 gap-2 sm:hidden">
        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('taxonomy')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-medium border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] bg-[var(--bg-surface)] hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
          >
            <span className="truncate">Strategy Lab</span>
            <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onNavigateEmpire}
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer ${
            onNavigate ? '' : 'col-span-2'
          }`}
        >
          <span className="truncate">Manage Portfolio</span>
          <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
