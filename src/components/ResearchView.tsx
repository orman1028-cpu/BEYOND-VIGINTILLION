import { useMemo, useState } from 'react';
import {
  BrainCircuit,
  Check,
  Cpu,
  Factory,
  FlaskConical,
  Landmark,
  Lock,
  Orbit,
  Package,
  Plus,
  Truck,
  Zap,
} from 'lucide-react';
import { formatBN, gte, mulScalar } from '../engine/bigNum';
import {
  RESEARCH_BRANCHES,
  RESEARCH_FACILITIES,
  RESEARCH_MATERIALS,
  RESEARCH_NODES,
} from '../engine/data/research';
import { getCatalogInvestmentPrice } from '../engine/globalBusinessValuation';
import {
  getResearchFacilityReadiness,
  getResearchNodeProgress,
  getResearchNodeReadiness,
  getResearchOperatingCostPerSec,
  getResearchPointsPerSecond,
  isResearchCompleted,
} from '../engine/research';
import type {
  EconomicSummary,
  GameState,
  ResearchBranchId,
  ResearchFacilityId,
  ResearchMaterialId,
} from '../engine/types';
import { formatMoney } from '../utils/format';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';
import { InfoPopover, Tooltip } from './ui/Tooltip';
import { ModuleBanner } from './visuals/ModuleBanner';
import { ResearchTreeDiagram } from './visuals/ResearchTreeDiagram';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type ResearchWorkspaceTab = 'tree' | 'labs' | 'materials';

interface ResearchViewProps {
  state: GameState;
  economy: EconomicSummary;
  onBuildFacility: (facilityId: ResearchFacilityId) => void;
  onOrderMaterial: (materialId: ResearchMaterialId, quantity: number) => void;
  onStartResearch: (nodeId: string) => void;
  activeBranchId?: ResearchBranchId;
  onActiveBranchChange?: (branchId: ResearchBranchId) => void;
}

const BRANCH_ICONS: Record<ResearchBranchId, typeof Zap> = {
  core: Cpu,
  ai: BrainCircuit,
  industrial: Factory,
  energy: Zap,
  logistics: Truck,
  finance: Landmark,
  cosmic: Orbit,
};

const BRANCH_SHORT_LABELS: Record<ResearchBranchId, string> = {
  core: 'Core',
  ai: 'AI',
  industrial: 'Industry',
  energy: 'Energy',
  logistics: 'Fleet',
  finance: 'Finance',
  cosmic: 'Cosmic',
};

const money = (value: GameState['cash'], state: GameState): string => formatMoney(value, state.settings);
const resourceNumber = (value: GameState['research']['points']): string =>
  formatBN(value, 'standard', { decimals: 1, compact: true });

export function ResearchView({
  state,
  economy,
  onBuildFacility,
  onOrderMaterial,
  onStartResearch,
  activeBranchId,
  onActiveBranchChange,
}: ResearchViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<ResearchWorkspaceTab>('tree');
  const [internalActiveBranch, setInternalActiveBranch] = useState<ResearchBranchId>('core');
  const activeBranch = activeBranchId ?? internalActiveBranch;
  const setActiveBranch = (branchId: ResearchBranchId) => {
    setInternalActiveBranch(branchId);
    onActiveBranchChange?.(branchId);
  };

  const [selectedNodeByBranch, setSelectedNodeByBranch] = useState<Partial<Record<ResearchBranchId, string>>>({});
  const [selectedFacilityId, setSelectedFacilityId] = useState<ResearchFacilityId>('basicLab');
  const [materialFilter, setMaterialFilter] = useState<'all' | 'active'>('all');

  const pointsPerSecond = getResearchPointsPerSecond(state, economy);
  const researchUpkeep = getResearchOperatingCostPerSec(state);
  const activeNode = state.research.activeResearch
    ? RESEARCH_NODES.find((node) => node.id === state.research.activeResearch?.nodeId)
    : undefined;
  const selectedBranch = RESEARCH_BRANCHES.find((branch) => branch.id === activeBranch);

  const branchNodes = useMemo(
    () => RESEARCH_NODES.filter((node) => node.branch === activeBranch).sort((a, b) => a.tier - b.tier),
    [activeBranch]
  );

  const selectedNode = useMemo(() => {
    const chosenId = selectedNodeByBranch[activeBranch];
    if (chosenId) {
      const found = branchNodes.find((node) => node.id === chosenId);
      if (found) return found;
    }
    const activeInBranch = branchNodes.find((node) => node.id === state.research.activeResearch?.nodeId);
    if (activeInBranch) return activeInBranch;
    const firstIncomplete = branchNodes.find((node) => !isResearchCompleted(state, node.id));
    return firstIncomplete ?? branchNodes[0];
  }, [activeBranch, branchNodes, selectedNodeByBranch, state]);

  const completedCount = RESEARCH_NODES.filter((node) => isResearchCompleted(state, node.id)).length;
  const totalFacilitiesOwned =
    state.research.facilities.basicLab +
    state.research.facilities.advancedLab +
    state.research.facilities.quantumLab;

  const utilityStatus = [
    {
      id: 'electricity' as const,
      label: 'Electricity',
      coverage: economy.essentialServices.enabled ? economy.essentialServices.services.electricity.coveragePct : 0,
    },
    {
      id: 'clean_water' as const,
      label: 'Water',
      coverage: economy.essentialServices.enabled ? economy.essentialServices.services.clean_water.coveragePct : 0,
    },
    {
      id: 'communications' as const,
      label: 'Network',
      coverage: economy.essentialServices.enabled ? economy.essentialServices.services.communications.coveragePct : 0,
    },
  ];

  const filteredMaterials = useMemo(() => {
    if (materialFilter === 'all') return RESEARCH_MATERIALS;
    return RESEARCH_MATERIALS.filter((mat) => economy.sectors[mat.supplierSector].ownedCompanies > 0);
  }, [economy.sectors, materialFilter]);

  const selectedReadiness = selectedNode
    ? getResearchNodeReadiness(state, selectedNode.id, economy)
    : null;
  const selectedCompleted = selectedNode ? isResearchCompleted(state, selectedNode.id) : false;
  const selectedActive = selectedNode ? state.research.activeResearch?.nodeId === selectedNode.id : false;

  const causalActionId = workspaceTab === 'labs' ? 'build_research_facility' : 'start_research';
  const causalPayload = useMemo(
    () =>
      workspaceTab === 'labs'
        ? { facilityId: selectedFacilityId }
        : { nodeId: selectedNode?.id ?? '' },
    [workspaceTab, selectedFacilityId, selectedNode?.id]
  );
  const {
    readiness: causalReadiness,
    isStale: causalStale,
    staleReason: causalStaleReason,
    revalidate: revalidateCausal,
  } = useCausalReadiness(state, causalActionId, causalPayload);

  return (
    <div className="mx-auto w-full min-w-0 max-w-6xl space-y-2 sm:space-y-2.5">
      {/* Compact Laboratory Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[60px] sm:min-h-[68px]"
        imageSrc={VISUAL_ASSETS.researchQuantum}
        imageAlt="Suspended brushed-gold quantum cryogenic dilution chandelier inside a dark obsidian research hall"
        kicker="Technology Division · R&D"
        title="Research & Development"
        rightSlot={
          <div className="border border-[#D4AF37]/30 bg-black/55 px-2.5 py-1 text-left sm:text-right font-mono tabular-nums backdrop-blur-sm">
            <div className="text-[9px] font-sans uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              Tech Progress
            </div>
            <div className="text-xs font-semibold text-[var(--accent-champagne)]">
              {completedCount} / {RESEARCH_NODES.length} completed
            </div>
          </div>
        }
      />

      {/* Compact 4-Metric KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px border border-[var(--border-subtle)] bg-white/[0.08] min-w-0">
        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <BrainCircuit className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">RP Balance</span>
          </div>
          <div className="font-mono text-xs sm:text-base font-semibold tabular-nums text-[var(--accent-champagne)] shrink-0">
            {resourceNumber(state.research.points)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Zap className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">RP Output</span>
          </div>
          <div className="flex items-baseline justify-between gap-2 shrink-0">
            <span className="font-mono text-xs sm:text-base font-semibold tabular-nums text-[var(--accent-gold)]">
              {resourceNumber(pointsPerSecond)} /s
            </span>
            <span className="hidden sm:inline text-[9px] font-mono text-[var(--text-muted)] truncate">
              -{formatMoney(researchUpkeep, state.settings)}/s
            </span>
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Factory className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Facilities</span>
          </div>
          <div className="font-mono text-xs sm:text-base font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
            {totalFacilitiesOwned} / 6
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0 flex sm:block items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-secondary)] min-w-0">
            <Orbit className="w-3 h-3 text-[var(--accent-gold)] shrink-0 sm:order-last sm:ml-auto" aria-hidden="true" />
            <span className="truncate">Lifetime RP</span>
          </div>
          <div className="font-mono text-xs sm:text-base font-semibold tabular-nums text-[var(--text-primary)] shrink-0">
            {resourceNumber(state.research.lifetimePoints)}
          </div>
        </div>
      </section>

      {/* Active Research Project Telemetry (shown only when a node is actively running) */}
      {activeNode && state.research.activeResearch && (
        <section className="border border-[#D4AF37]/40 bg-[#D4AF37]/[0.05] px-3 py-1.5 space-y-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical className="w-3.5 h-3.5 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)] shrink-0">
                Active
              </span>
              <span className="text-xs font-semibold text-[var(--accent-champagne)] truncate">
                {activeNode.name}
              </span>
            </div>
            <div className="font-mono text-[11px] tabular-nums text-[var(--accent-gold)] shrink-0">
              {resourceNumber(state.research.activeResearch.progress)} / {resourceNumber(activeNode.rpCost)} RP
            </div>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className="h-full bg-[#D4AF37] transition-[width]"
              style={{ width: `${Math.min(100, getResearchNodeProgress(state, activeNode.id) * 100)}%` }}
            />
          </div>
        </section>
      )}

      {/* 3-Tab Workspace Selector */}
      <div
        role="tablist"
        aria-label="Research and development workspaces"
        className="grid grid-cols-3 gap-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 min-w-0"
      >
        {(
          [
            {
              id: 'tree' as const,
              mobileLabel: `Tree (${completedCount}/${RESEARCH_NODES.length})`,
              desktopLabel: `Technology Tree (${completedCount}/${RESEARCH_NODES.length})`,
              icon: BrainCircuit,
            },
            {
              id: 'labs' as const,
              mobileLabel: `Labs (${totalFacilitiesOwned}/6)`,
              desktopLabel: `Labs & Utilities (${totalFacilitiesOwned}/6)`,
              icon: Factory,
            },
            {
              id: 'materials' as const,
              mobileLabel: `Materials (${RESEARCH_MATERIALS.length})`,
              desktopLabel: `Material Inventory (${RESEARCH_MATERIALS.length})`,
              icon: Package,
            },
          ] as const
        ).map((tab) => {
          const active = workspaceTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-research-tab={tab.id}
              onClick={() => setWorkspaceTab(tab.id)}
              className={`min-w-0 inline-flex min-h-[36px] items-center justify-center gap-1.5 px-2 py-1 text-xs font-medium transition-colors cursor-pointer border ${
                active
                  ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.03]'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}`}
                aria-hidden="true"
              />
              <span className="sm:hidden truncate">{tab.mobileLabel}</span>
              <span className="hidden sm:inline truncate">{tab.desktopLabel}</span>
            </button>
          );
        })}
      </div>

      {/* WORKSPACE 1: TECHNOLOGY TREE (7 BRANCHES + INTERACTIVE DIAGRAM + INSPECTOR) */}
      {workspaceTab === 'tree' && (
        <div role="tabpanel" aria-label="Technology research tree" className="space-y-2 min-w-0">
          {/* 7 Scientific Branches Bar */}
          <div className="flex sm:flex-wrap lg:grid lg:grid-cols-7 gap-1.5 overflow-x-auto pb-0.5 sm:overflow-visible sm:pb-0 min-w-0">
            {RESEARCH_BRANCHES.map((branch) => {
              const Icon = BRANCH_ICONS[branch.id];
              const selected = branch.id === activeBranch;
              const branchCompleted = RESEARCH_NODES.filter(
                (node) => node.branch === branch.id && isResearchCompleted(state, node.id)
              ).length;
              const branchTotal = RESEARCH_NODES.filter((node) => node.branch === branch.id).length;
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => setActiveBranch(branch.id)}
                  aria-pressed={selected}
                  data-research-branch={branch.id}
                  className={`shrink-0 lg:shrink lg:min-w-0 flex items-center justify-between gap-1.5 border px-2.5 lg:px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-1 min-w-0">
                    <Icon
                      className={`h-3 w-3 shrink-0 ${selected ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium">{BRANCH_SHORT_LABELS[branch.id]}</span>
                  </span>
                  <span className="font-mono text-[10px] opacity-75 shrink-0">
                    {branchCompleted}/{branchTotal}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Progression Diagram (desktop/tablet interactive SVG) */}
          {selectedBranch && (
            <div className="hidden sm:block min-w-0">
              <ResearchTreeDiagram
                state={state}
                branchName={selectedBranch.name}
                nodes={branchNodes}
                selectedNodeId={selectedNode?.id}
                onSelectNode={(nodeId) =>
                  setSelectedNodeByBranch((current) => ({ ...current, [activeBranch]: nodeId }))
                }
              />
            </div>
          )}

          {/* Master-Detail Inspector Grid */}
          <div className="grid gap-2 sm:gap-2.5 md:grid-cols-12 items-start min-w-0">
            {/* Mobile Single-Row Compact Tier Strip (<768px) */}
            <div className="flex gap-1 md:hidden min-w-0 overflow-x-auto">
              {branchNodes.map((node) => {
                const isSelected = selectedNode?.id === node.id;
                const completed = isResearchCompleted(state, node.id);
                const active = state.research.activeResearch?.nodeId === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() =>
                      setSelectedNodeByBranch((current) => ({ ...current, [activeBranch]: node.id }))
                    }
                    className={`flex-1 min-w-[54px] inline-flex items-center justify-center gap-1 border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[#D4AF37]/65 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                        : completed
                          ? 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#D4AF37]'
                          : active
                            ? 'border-[#D4AF37]/40 bg-[#D4AF37]/08 text-[var(--accent-gold)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {completed ? (
                      <Check className="w-3 h-3 text-[#D4AF37] shrink-0" aria-hidden="true" />
                    ) : active ? (
                      <FlaskConical className="w-3 h-3 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3 h-3 opacity-60 shrink-0" aria-hidden="true" />
                    )}
                    <span>T{node.tier}</span>
                  </button>
                );
              })}
            </div>

            {/* Desktop/Tablet Node Pipeline List */}
            <div className="hidden md:flex md:col-span-5 flex-col gap-1.5 min-w-0">
              {selectedBranch && (
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                  <div className="text-xs font-semibold text-[var(--accent-champagne)]">
                    {selectedBranch.name}
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)] truncate">
                    {selectedBranch.description}
                  </p>
                </div>
              )}
              <div className="divide-y divide-white/[0.06] border border-[var(--border-subtle)] bg-[var(--bg-surface)] max-h-[176px] xl:max-h-[212px] overflow-y-auto">
                {branchNodes.map((node, index) => {
                  const completed = isResearchCompleted(state, node.id);
                  const active = state.research.activeResearch?.nodeId === node.id;
                  const readiness = getResearchNodeReadiness(state, node.id, economy);
                  const isSelected = selectedNode?.id === node.id;
                  const Icon = completed ? Check : active ? FlaskConical : Lock;
                  return (
                    <button
                      key={node.id}
                      type="button"
                      data-research-node={node.id}
                      onClick={() =>
                        setSelectedNodeByBranch((current) => ({ ...current, [activeBranch]: node.id }))
                      }
                      className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                          : 'hover:bg-white/[0.03] text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
                            completed
                              ? 'border-[#D4AF37]/50 text-[#D4AF37]'
                              : active
                                ? 'border-[#D4AF37]/50 text-[var(--accent-gold)]'
                                : readiness.ready
                                  ? 'border-[#D4AF37]/30 text-[var(--accent-gold)]'
                                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[9px] font-mono text-[var(--text-muted)]">
                            Tier {node.tier} · Node {index + 1}
                          </div>
                          <div className="text-xs font-medium truncate">{node.name}</div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          completed
                            ? 'text-[#D4AF37]'
                            : active
                              ? 'text-[var(--accent-gold)]'
                              : readiness.ready
                                ? 'text-[var(--accent-champagne)]'
                                : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {completed
                          ? 'DONE'
                          : active
                            ? 'ACTIVE'
                            : readiness.ready
                              ? 'READY'
                              : `${resourceNumber(node.rpCost)} RP`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Node Blueprint Inspector */}
            {selectedNode && selectedReadiness && (
              <article
                id={`research-node-${selectedNode.id}`}
                className={`md:col-span-7 min-w-0 overflow-hidden border bg-[var(--bg-surface)] p-2.5 sm:p-3 space-y-1.5 sm:space-y-2 ${
                  selectedCompleted
                    ? 'border-[#D4AF37]/50'
                    : selectedActive
                      ? 'border-[#D4AF37]/55'
                      : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 border-b border-white/[0.06] pb-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em]">
                      <span className="text-[var(--text-muted)]">Tier {selectedNode.tier}</span>
                      {selectedCompleted && <span className="text-[#D4AF37] font-semibold">· COMPLETED</span>}
                      {selectedActive && <span className="text-[var(--accent-gold)] font-semibold">· RESEARCHING</span>}
                    </div>
                    <h3 className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)] leading-snug">
                      {selectedNode.name}
                    </h3>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {money(selectedReadiness.cashCost, state)}
                    </div>
                    <div className="text-[10px] text-[var(--accent-gold)]">
                      {resourceNumber(selectedNode.rpCost)} RP
                    </div>
                  </div>
                </div>

                <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-snug line-clamp-2">
                  {selectedNode.description}
                </p>

                <div className="border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-gold-bright)]">
                  Effect: {selectedNode.effectSummary}
                </div>

                {!selectedCompleted && (
                  <>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                        <span>Prerequisites</span>
                        <span>
                          {selectedReadiness.missing.length === 0
                            ? 'All fulfilled'
                            : `${selectedReadiness.missing.length} unmet`}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-[64px] xl:max-h-[88px] overflow-y-auto pr-1">
                        {selectedReadiness.checks.map((item) => (
                          <div
                            key={item.label}
                            className={`flex items-center gap-1.5 border px-2 py-1 text-[10px] min-w-0 ${
                              item.met
                                ? 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#D4AF37]'
                                : 'border-[#735D24]/60 bg-[#1C1C1E] text-[#E8C875]'
                            }`}
                          >
                            {item.met ? (
                              <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="min-w-0 truncate">
                              {item.label}: {item.actual} / {item.target}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <CausalReadinessNotice
                      readiness={causalReadiness}
                      isStale={causalStale}
                      staleReason={causalStaleReason}
                      onRevalidate={revalidateCausal}
                      compact
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
                      <span className="text-[10px] sm:text-[11px] text-[var(--text-muted)]">
                        One active project at a time
                      </span>
                      <button
                        type="button"
                        disabled={!selectedReadiness.ready || Boolean(state.research.activeResearch)}
                        onClick={() => onStartResearch(selectedNode.id)}
                        className="min-h-[34px] border border-[#D4AF37]/50 bg-[#D4AF37]/12 px-3.5 py-1 text-xs font-semibold text-[var(--accent-champagne)] transition-colors enabled:hover:bg-[#D4AF37]/22 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                      >
                        {selectedActive
                          ? 'Researching'
                          : selectedReadiness.ready
                            ? 'Start research'
                            : 'Prerequisites incomplete'}
                      </button>
                    </div>
                  </>
                )}
              </article>
            )}
          </div>
        </div>
      )}

      {/* WORKSPACE 2: RESEARCH FACILITIES & UTILITY READINESS */}
      {workspaceTab === 'labs' && (
        <div role="tabpanel" aria-label="Research facilities and infrastructure readiness" className="space-y-2 min-w-0">
          {/* Compact Infrastructure Readiness Bar */}
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                  Grid Utility Readiness
                </h2>
                <InfoPopover
                  title="R&D Utility & Supplier Requirements"
                  description="Research labs require active Essential Infrastructure utilities (Electricity, Clean Water, Connectivity) and industrial material stock."
                  bullets={[
                    'Build utilities in Essential Infrastructure if any bar below is 0%.',
                    'Only one research technology project can run at a time.',
                  ]}
                  align="left"
                  buttonLabel="Explain R&D infrastructure"
                />
              </div>
              <span
                className={`text-[10px] font-semibold uppercase tracking-[0.1em] ${
                  economy.essentialServices.enabled ? 'text-[#D4AF37]' : 'text-[#E8C875]'
                }`}
              >
                {economy.essentialServices.enabled ? 'Infrastructure Active' : 'Infrastructure Inactive'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 min-w-0">
              {utilityStatus.map((item) => (
                <div key={item.id} className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px]">
                    <span className="text-[var(--text-secondary)] truncate">{item.label}</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                      {item.coverage.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className="h-full bg-[#D4AF37]"
                      style={{ width: `${Math.max(0, Math.min(100, item.coverage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <CausalReadinessNotice
            readiness={causalReadiness}
            isStale={causalStale}
            staleReason={causalStaleReason}
            onRevalidate={revalidateCausal}
            compact
          />

          {/* Mobile Facility Selector (<768px) */}
          <div className="grid grid-cols-3 gap-1.5 md:hidden min-w-0">
            {RESEARCH_FACILITIES.map((facility) => {
              const owned = state.research.facilities[facility.id];
              const max = facility.id === 'basicLab' ? 3 : facility.id === 'advancedLab' ? 2 : 1;
              const shortLabel =
                facility.id === 'basicLab' ? 'Basic' : facility.id === 'advancedLab' ? 'Advanced' : 'Quantum';
              const active = selectedFacilityId === facility.id;
              return (
                <button
                  key={facility.id}
                  type="button"
                  onClick={() => setSelectedFacilityId(facility.id)}
                  className={`min-h-[34px] border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors truncate ${
                    active
                      ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {shortLabel} ({owned}/{max})
                </button>
              );
            })}
          </div>

          {/* 3-Column Facility Grid on md+, single selected card on < md */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 min-w-0">
            {RESEARCH_FACILITIES.map((facility) => {
              const readiness = getResearchFacilityReadiness(state, facility.id, economy);
              const owned = state.research.facilities[facility.id];
              const maximum = facility.id === 'basicLab' ? 3 : facility.id === 'advancedLab' ? 2 : 1;
              const visibleOnMobile = selectedFacilityId === facility.id;
              return (
                <article
                  key={facility.id}
                  className={`${
                    visibleOnMobile ? 'flex' : 'hidden'
                  } md:flex flex-col justify-between gap-2 min-w-0 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-snug">
                        {facility.name}
                      </h3>
                      <span className="shrink-0 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--text-secondary)]">
                        {owned}/{maximum}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-[var(--text-muted)] line-clamp-2">
                      {facility.description}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                      <span className="text-[var(--text-secondary)]">Construction</span>
                      <span className="font-mono font-semibold text-[var(--accent-champagne)]">
                        {money(readiness.cashCost, state)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                      {readiness.missing.length === 0
                        ? 'All construction requirements met'
                        : `${readiness.missing.length} requirements remaining`}
                    </div>
                    {readiness.missing.length > 0 && (
                      <div className="max-h-[56px] sm:max-h-[72px] overflow-y-auto space-y-1 pr-1 border border-white/[0.05] bg-[var(--bg-inset)] p-2">
                        {readiness.missing.map((item) => (
                          <div key={item.label} className="flex items-start gap-1.5 text-[10px] text-[#E8C875]">
                            <Lock className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">
                              {item.label}: {item.target}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!readiness.ready}
                      onClick={() => onBuildFacility(facility.id)}
                      className="w-full min-h-[36px] border border-[#D4AF37]/40 px-3 py-1.5 text-xs font-semibold text-[var(--accent-champagne)] transition-colors enabled:bg-[#D4AF37]/10 enabled:hover:bg-[#D4AF37]/20 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      {owned >= maximum
                        ? 'Capacity reached'
                        : readiness.ready
                          ? 'Construct facility'
                          : 'Requirements not met'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* WORKSPACE 3: RESEARCH MATERIAL INVENTORY */}
      {workspaceTab === 'materials' && (
        <div role="tabpanel" aria-label="Research material inventory" className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                Research Material Inventory
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Procured from active suppliers when projects or labs launch.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setMaterialFilter('all')}
                className={`min-h-[30px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  materialFilter === 'all'
                    ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                All ({RESEARCH_MATERIALS.length})
              </button>
              <button
                type="button"
                onClick={() => setMaterialFilter('active')}
                className={`min-h-[30px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  materialFilter === 'active'
                    ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Active Suppliers
              </button>
            </div>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-muted)]">
              No material suppliers active yet. Acquire companies in Manufacturing, Tech, Energy, or Aerospace first.
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 min-w-0 max-h-[236px] sm:max-h-none overflow-y-auto pr-0.5 sm:overflow-visible sm:pr-0">
              {filteredMaterials.map((material) => {
                const amount = state.research.materials[material.id];
                const supplierActive = economy.sectors[material.supplierSector].ownedCompanies > 0;
                const materialOrderCost = mulScalar(
                  getCatalogInvestmentPrice('RESEARCH_MATERIAL', material.id, material.unitPrice),
                  10
                );
                const orderCost = formatMoney(materialOrderCost, state.settings);
                const affordable = gte(state.cash, materialOrderCost);
                return (
                  <article
                    key={material.id}
                    className="min-w-0 overflow-hidden flex flex-col justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3"
                  >
                    <div className="flex items-start justify-between gap-1.5 min-w-0">
                      <div className="min-w-0">
                        <h3 className="text-[11px] sm:text-xs font-semibold text-[var(--text-primary)] leading-snug">
                          {material.name}
                        </h3>
                        <p className="mt-0.5 hidden sm:block text-[10px] leading-snug text-[var(--text-muted)] line-clamp-2">
                          {material.description}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] sm:text-xs font-semibold text-[var(--accent-gold)]">
                        {resourceNumber(amount)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/[0.05]">
                      <span className="text-[10px] text-[var(--text-muted)] capitalize truncate">
                        {material.supplierSector}
                      </span>
                      <Tooltip
                        content={
                          supplierActive
                            ? `Order 10 units for ${orderCost}`
                            : `Requires an active company in ${material.supplierSector}`
                        }
                        align="right"
                      >
                        <button
                          type="button"
                          disabled={!supplierActive || !affordable}
                          onClick={() => onOrderMaterial(material.id, 10)}
                          className="inline-flex min-h-[28px] items-center gap-1 border border-white/[0.14] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)] transition-colors enabled:hover:border-[#D4AF37]/55 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer shrink-0"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>Order 10</span>
                        </button>
                      </Tooltip>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
