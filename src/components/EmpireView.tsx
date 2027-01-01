import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Check,
  GitBranch,
  Lock,
  Minus,
  Plus,
  SlidersHorizontal,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { add, fromNumber, gt, gte, subFloorZero, toNumberClamped, ZERO } from '../engine/bigNum';
import {
  canAffordSingleUnit,
  deriveBusinessDecisionMetrics,
  formatPaybackDuration,
  getMaxPurchasableBusinessQuantity,
  getPlayerSectorOverviewText,
} from '../engine/businessCardMetrics';
import { BUSINESS_MAP, getBusinessesBySector, SECTORS } from '../engine/data/industries';
import { getBusinessUnitCost } from '../engine/economy';
import { evaluateWorkforceHiring } from '../engine/workforce';
import type { EconomicSummary, GameState, NavTab, Requirement, SectorId } from '../engine/types';
import { formatCount, formatMoney, formatMoneyAligned, formatShortfall, formatShortfallEta } from '../utils/format';
import { BusinessAuditModal } from './BusinessAuditModal';
import { BusinessIcon } from './BusinessIcon';
import { RequirementList } from './RequirementList';
import { ContextMenu, type ContextMenuAction } from './ui/ContextMenu';
import { Tooltip } from './ui/Tooltip';
import { EmpirePortfolioChart } from './visuals/EmpirePortfolioChart';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface EmpireViewProps {
  state: GameState;
  economy: EconomicSummary;
  selectedSector?: SectorId;
  focusBusinessRequest?: { businessId: string; requestId: number } | null;
  onSelectSector?: (sectorId: SectorId) => void;
  onNavigate?: (tab: NavTab) => void;
  onBuyBusiness: (businessId: string, qty: number | 'max') => void;
  onLevelUp: (businessId: string) => void;
  onOpenBranch: (businessId: string) => void;
  onAdjustWorkforce: (businessId: string, roleId: string, delta: number) => void;
}

type BuyMode = 1 | 10 | 'max';
type CardFilter = 'all' | 'ready' | 'owned' | 'locked';

export function EmpireView({
  state,
  economy,
  selectedSector: controlledSector,
  focusBusinessRequest,
  onSelectSector,
  onNavigate,
  onBuyBusiness,
  onLevelUp,
  onOpenBranch,
  onAdjustWorkforce,
}: EmpireViewProps) {
  const [internalSector, setInternalSector] = useState<SectorId>('food');
  const [buyMode, setBuyMode] = useState<BuyMode>(1);
  const [cardFilter, setCardFilter] = useState<CardFilter>('all');
  const [auditBusinessId, setAuditBusinessId] = useState<string | null>(null);
  const [highlightedBusinessId, setHighlightedBusinessId] = useState<string | null>(null);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<string | null>(null);
  const [contextState, setContextState] = useState<{
    open: boolean;
    x: number;
    y: number;
    title: string;
    actions: ContextMenuAction[];
  }>({ open: false, x: 0, y: 0, title: '', actions: [] });

  const selectedSector = controlledSector ?? internalSector;
  const setSelectedSector = (id: SectorId) => {
    setInternalSector(id);
    onSelectSector?.(id);
  };

  useEffect(() => {
    if (!pendingScrollTarget) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-business-card="${pendingScrollTarget}"]`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedBusinessId(pendingScrollTarget);
      }
      setPendingScrollTarget(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [pendingScrollTarget, selectedSector, cardFilter]);

  useEffect(() => {
    if (!highlightedBusinessId) return;
    const timer = window.setTimeout(() => setHighlightedBusinessId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightedBusinessId]);

  const handleJumpToBusiness = (targetBusinessId: string) => {
    const targetDef = BUSINESS_MAP[targetBusinessId];
    if (!targetDef) return;
    if (targetDef.sectorId !== selectedSector) {
      setSelectedSector(targetDef.sectorId);
    }
    if (cardFilter !== 'all') {
      setCardFilter('all');
    }
    setPendingScrollTarget(targetBusinessId);
  };

  useEffect(() => {
    if (!focusBusinessRequest) return;
    const targetDef = BUSINESS_MAP[focusBusinessRequest.businessId];
    if (!targetDef) return;
    if (targetDef.sectorId !== selectedSector) {
      setInternalSector(targetDef.sectorId);
    }
    setCardFilter('all');
    setPendingScrollTarget(focusBusinessRequest.businessId);
  }, [focusBusinessRequest?.requestId, focusBusinessRequest?.businessId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleJumpRequirement = (req: Requirement) => {
    if (req.targetId && (req.type === 'business_owned' || req.type === 'business_level')) {
      handleJumpToBusiness(req.targetId);
    }
  };

  const sectorMetric = economy.sectors[selectedSector];
  const businesses = getBusinessesBySector(selectedSector);

  const filterCounts: Record<CardFilter, number> = {
    all: businesses.length,
    ready: businesses.filter((d) => canAffordSingleUnit(state, economy, d.id)).length,
    owned: businesses.filter((d) => economy.businesses[d.id].state.owned > 0).length,
    locked: businesses.filter((d) => !economy.businesses[d.id].unlocked).length,
  };

  const visibleBusinesses = businesses.filter((def) => {
    const bm = economy.businesses[def.id];
    if (cardFilter === 'ready') return canAffordSingleUnit(state, economy, def.id);
    if (cardFilter === 'owned') return bm.state.owned > 0;
    if (cardFilter === 'locked') return !bm.unlocked;
    return true;
  });

  const auditMetrics = auditBusinessId
    ? deriveBusinessDecisionMetrics(state, economy, auditBusinessId, 1)
    : null;

  return (
    <div className="space-y-3 max-w-7xl mx-auto">
      <ModuleBanner
        compact
        imageSrc={VISUAL_ASSETS.empireFlagshipDistrict}
        imageAlt="Monumental obsidian glass and brushed gold flagship towers reflected in dark granite water pools"
        kicker="Flagship Commercial Holdings"
        title="Business Empire"
        description={`${SECTORS.length} sectors · ${economy.totalBusinessesOwned} types · ${economy.totalUnitsOwned.toLocaleString('en-US')} units`}
        objectPosition="66% 48%"
        rightSlot={
          <div
            className="inline-flex items-center rounded-md p-0.5 bg-[rgba(16,17,20,0.88)] border border-[var(--border-gold)] shrink-0 backdrop-blur-sm"
            role="group"
            aria-label="Purchase quantity"
          >
            {([1, 10, 'max'] as BuyMode[]).map((mode) => (
              <button
                key={String(mode)}
                type="button"
                onClick={() => setBuyMode(mode)}
                className={`rounded px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  buyMode === mode
                    ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode === 'max' ? 'Max' : `Buy ${mode}`}
              </button>
            ))}
          </div>
        }
      />

      {/* Unified Compact Telemetry & Portfolio Allocation Band */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 px-3 py-2.5 grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_auto] gap-2.5 lg:gap-5 items-center">
        <EmpirePortfolioChart state={state} economy={economy} compact />

        <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-2 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] lg:pl-5 text-xs font-mono tabular-nums">
          <div className="min-w-0">
            <div className="flex items-center gap-1 font-sans text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <Wallet className="w-3 h-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="truncate">Liquid Cash</span>
            </div>
            <div className="mt-0.5 text-xs sm:text-sm font-semibold text-[var(--accent-champagne)] truncate">
              {formatMoney(state.cash, state.settings)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1 font-sans text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <Activity className="w-3 h-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="truncate">Net / s</span>
            </div>
            <div className="mt-0.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              {formatMoneyAligned(economy.netIncomePerSec, state.settings)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1 font-sans text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <Users className="w-3 h-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="truncate">Staff Pool</span>
            </div>
            <div className="mt-0.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              {economy.workforce.availableWorkers.e < 3
                ? Math.floor(Math.max(0, toNumberClamped(economy.workforce.availableWorkers))).toLocaleString('en-US')
                : formatCount(economy.workforce.availableWorkers, state.settings)}
            </div>
          </div>
        </div>
      </section>

      {/* 15 Sector Compact Horizontal Selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5" role="group" aria-label="Industry sectors">
        {SECTORS.map((sec) => {
          const sm = economy.sectors[sec.id];
          const sectorBusinessCount = getBusinessesBySector(sec.id).length;
          const active = selectedSector === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              aria-pressed={active}
              title={
                sm.ownedCompanies > 0
                  ? `${sec.name}: ${sm.ownedCompanies} of ${sectorBusinessCount} company types owned (${sm.totalUnits.toLocaleString('en-US')} units)`
                  : sec.name
              }
              onClick={() => setSelectedSector(sec.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/14 text-[var(--accent-champagne)]'
                  : sm.unlocked
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#D4AF37]/35'
                    : 'border-white/[0.06] bg-[var(--bg-surface)]/55 text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {!sm.unlocked && <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>{sec.shortName}</span>
              {sm.ownedCompanies > 0 && (
                <span className="font-mono tabular-nums text-[10px] text-[var(--accent-gold)]">
                  {sm.ownedCompanies}/{sectorBusinessCount} · {sm.totalUnits.toLocaleString('en-US')}u
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Sector Deck + Integrated Filter Bar */}
      <section className="rounded-lg bg-[var(--bg-surface)]/92 border border-[var(--border-subtle)] px-3 sm:px-4 py-2.5 space-y-2">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--accent-gold)]">
                {sectorMetric.def.displayOrder ?? sectorMetric.def.order}/{SECTORS.length}
              </span>
              <span className="capitalize">{sectorMetric.def.tier} Tier</span>
              <span aria-hidden="true">·</span>
              <span>
                {sectorMetric.ownedCompanies}/{businesses.length} types ({sectorMetric.totalUnits.toLocaleString('en-US')}u)
              </span>
              <span aria-hidden="true">·</span>
              <span>{sectorMetric.unlocked ? 'Unlocked' : 'Locked'}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 mt-0.5">
              <h2
                className="text-base sm:text-lg font-semibold text-[var(--accent-champagne)] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {sectorMetric.def.name}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                {getPlayerSectorOverviewText(selectedSector)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 sm:gap-4 shrink-0 font-mono tabular-nums text-xs">
            <div className="min-w-0">
              <Tooltip
                content="Industry Lv = sum of (Company Level + floor(Units / 5)) across owned company types in this sector."
                align="left"
              >
                <div className="inline-block text-[10px] text-[var(--text-muted)] font-sans border-b border-dotted border-white/20 cursor-help truncate">
                  Ind. Lv
                </div>
              </Tooltip>
              <div className="text-xs sm:text-sm font-semibold text-[var(--accent-gold-bright)]">
                {sectorMetric.industryLevel}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--text-muted)] font-sans truncate">Gross / s</div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {formatMoney(sectorMetric.revenuePerSec, state.settings)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--text-muted)] font-sans truncate">Surplus / s</div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {formatMoney(sectorMetric.netIncomePerSec, state.settings)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] text-[var(--text-muted)] font-sans truncate">Continuity</div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {economy.essentialServices.enabled
                  ? `${((economy.essentialServices.businessContinuity[selectedSector] ?? 1) * 100).toFixed(1)}%`
                  : 'Neutral'}
              </div>
            </div>
            <div className="min-w-0 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-[var(--text-muted)] font-sans truncate">Valuation</div>
              <div className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                {formatMoney(sectorMetric.valuation, state.settings)}
              </div>
            </div>
          </div>
        </div>

        {/* Filter Chips + Synergy + Quick Module Links (single compact row) */}
        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto" role="group" aria-label="Filter sector businesses">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'ready', label: 'Ready' },
                { id: 'owned', label: 'Owned' },
                { id: 'locked', label: 'Locked' },
              ] as const
            ).map((f) => {
              const active = cardFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCardFilter(f.id)}
                  className={`inline-flex items-center gap-1 rounded min-h-[30px] px-2.5 py-1 text-[11px] border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[var(--accent-champagne)] font-medium'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold)]'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="font-mono tabular-nums text-[10px] opacity-80">
                    {filterCounts[f.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {(sectorMetric.synergySummary.length > 0 || onNavigate) && (
            <div className="flex flex-wrap items-center justify-between md:justify-end gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
              {sectorMetric.synergySummary.length > 0 && (
                <span className="truncate max-w-full sm:max-w-[360px]">
                  <span className="text-[var(--accent-gold)]">Synergy: </span>
                  {sectorMetric.synergySummary.join(' · ')}
                </span>
              )}
              {onNavigate && (
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate('operations')}
                    className="text-[var(--accent-gold-bright)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Supply Chains →
                  </button>
                  {economy.totalBusinessesOwned > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigate('workforce')}
                        className="text-[var(--accent-gold-bright)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        HR →
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('organization')}
                        className="text-[var(--accent-gold-bright)] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Leadership →
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Deterministic Sector Unlock Checklist when locked */}
        {!sectorMetric.unlocked && (
          <div className="pt-2 border-t border-[var(--border-subtle)] max-w-xl">
            <div className="text-[11px] font-medium text-[var(--text-secondary)] mb-1.5">
              Required to unlock {sectorMetric.def.name}
            </div>
            <RequirementList
              evaluation={sectorMetric.unlockEval}
              showProgress
              onJumpTarget={handleJumpRequirement}
            />
          </div>
        )}
      </section>

      {/* Business Portfolio Grid — 1 col mobile / 2 col tablet / 3 col desktop */}
      {visibleBusinesses.length === 0 ? (
        <div className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 text-center space-y-2.5">
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            No businesses match the <span className="text-[var(--text-primary)] font-medium">{cardFilter}</span> filter in{' '}
            {sectorMetric.def.name}.
          </p>
          <button
            type="button"
            onClick={() => setCardFilter('all')}
            className="inline-flex items-center rounded px-3 py-1.5 text-xs border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
          >
            Show All ({businesses.length})
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 items-stretch">
          {visibleBusinesses.map((def) => {
            const bm = economy.businesses[def.id];
            const owned = bm.state.owned;
            const level = bm.state.level;
            const branches = bm.state.branches;

            const effectiveQty =
              buyMode === 'max'
                ? Math.max(1, getMaxPurchasableBusinessQuantity(state, economy, def.id, 100))
                : buyMode;

            const dm = deriveBusinessDecisionMetrics(state, economy, def.id, effectiveQty);
            if (!dm) return null;

            const purchaseTargetState = {
              owned: owned + effectiveQty,
              level: Math.max(1, level),
              branches: Math.max(1, branches),
            };
            const purchaseWorkforce = evaluateWorkforceHiring(
              state,
              def.id,
              purchaseTargetState,
              economy.workforce.availableByEducation
            );
            const oneUnitWorkforce = evaluateWorkforceHiring(
              state,
              def.id,
              {
                owned: owned + 1,
                level: Math.max(1, level),
                branches: Math.max(1, branches),
              },
              economy.workforce.availableByEducation
            );
            const tenUnitWorkforce = evaluateWorkforceHiring(
              state,
              def.id,
              {
                owned: owned + 10,
                level: Math.max(1, level),
                branches: Math.max(1, branches),
              },
              economy.workforce.availableByEducation
            );
            const effectiveLevel = dm.effectiveLevel;
            const effectiveBranches = dm.effectiveBranches;
            const levelWorkforce = evaluateWorkforceHiring(
              state,
              def.id,
              {
                owned,
                level: Math.max(1, effectiveLevel) + 1,
                branches: Math.max(1, effectiveBranches),
              },
              economy.workforce.availableByEducation
            );
            const branchWorkforce = evaluateWorkforceHiring(
              state,
              def.id,
              {
                owned,
                level: Math.max(1, effectiveLevel),
                branches: Math.max(1, effectiveBranches) + 1,
              },
              economy.workforce.availableByEducation
            );
            const buyCost = dm.buyCost;
            const canBuy = bm.unlocked && purchaseWorkforce.met && gte(state.cash, buyCost);
            const partialAffordableQty =
              bm.unlocked && buyMode === 10 && !canBuy
                ? getMaxPurchasableBusinessQuantity(state, economy, def.id, 9)
                : 0;
            const partialAffordableCost =
              partialAffordableQty > 0
                ? getBusinessUnitCost(def.id, owned, partialAffordableQty)
                : null;
            const canLevel = owned > 0 && levelWorkforce.met && gte(state.cash, bm.nextLevelCost);
            const canBranch = owned > 0 && branchWorkforce.met && gte(state.cash, bm.nextBranchCost);
            const hasLevelCash = owned > 0 && gte(state.cash, bm.nextLevelCost);
            const hasBranchCash = owned > 0 && gte(state.cash, bm.nextBranchCost);
            const overCapacity = owned > bm.capacityLimit;
            const nearCapacity =
              !overCapacity && bm.capacityLimit > 0 && owned / bm.capacityLimit >= 0.85;
            const isHighlighted = highlightedBusinessId === def.id;
            const nonPayrollOverhead = add(
              dm.estimatedAssurancePerSec,
              dm.estimatedCorpOverheadPerSec
            );
            const totalUnlockReqs = bm.unlockEval.items.length;
            const metUnlockReqs = bm.unlockEval.items.filter((item) => item.met).length;
            const formatDisplayLabel =
              dm.meta.formatTag === 'Single Unit' ? 'Standalone Site' : dm.meta.formatTag;

            return (
              <article
                key={def.id}
                data-business-card={def.id}
                onContextMenu={(event) => {
                  if (!bm.unlocked) return;
                  event.preventDefault();
                  setContextState({
                    open: true,
                    x: event.clientX,
                    y: event.clientY,
                    title: def.name,
                    actions: [
                      {
                        id: 'ctx-audit',
                        label: 'Open Economic Audit',
                        detail: `${dm.meta.formatTag} · ${dm.meta.valueTier}`,
                        icon: <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />,
                        onSelect: () => setAuditBusinessId(def.id),
                      },
                      {
                        id: 'ctx-buy-1',
                        label: 'Buy 1 Unit',
                        detail: formatMoney(bm.nextUnitCost, state.settings),
                        icon: <Plus className="h-3.5 w-3.5" aria-hidden="true" />,
                        disabled: !(oneUnitWorkforce.met && gte(state.cash, bm.nextUnitCost)),
                        onSelect: () => onBuyBusiness(def.id, 1),
                      },
                      {
                        id: 'ctx-buy-10',
                        label: 'Buy 10 Units',
                        detail: formatMoney(getBusinessUnitCost(def.id, owned, 10), state.settings),
                        icon: <Plus className="h-3.5 w-3.5" aria-hidden="true" />,
                        disabled: !(
                          tenUnitWorkforce.met &&
                          gte(state.cash, getBusinessUnitCost(def.id, owned, 10))
                        ),
                        onSelect: () => onBuyBusiness(def.id, 10),
                      },
                      {
                        id: 'ctx-level',
                        label: `Upgrade to Lv ${Math.max(1, effectiveLevel) + 1}`,
                        detail: formatMoney(bm.nextLevelCost, state.settings),
                        icon: <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />,
                        disabled: !canLevel,
                        onSelect: () => onLevelUp(def.id),
                      },
                      {
                        id: 'ctx-branch',
                        label: 'Open Branch',
                        detail: formatMoney(bm.nextBranchCost, state.settings),
                        icon: <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />,
                        disabled: !canBranch,
                        onSelect: () => onOpenBranch(def.id),
                      },
                    ],
                  });
                }}
                className={`rounded-lg bg-[var(--bg-surface)]/92 border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                  isHighlighted
                    ? 'border-[#E8C875] ring-1 ring-[#E8C875]/50'
                    : bm.unlocked
                      ? owned > 0
                        ? 'border-[#D4AF37]/30'
                        : 'border-[var(--border-subtle)]'
                      : 'border-white/[0.06] opacity-90'
                }`}
              >
                <div className="space-y-2">
                  {/* Card Header: Status/Units + Title + Audit Trigger + Unique Icon */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                        <span className="font-mono tabular-nums">
                          {dm.unitDisplayLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {bm.unlocked
                            ? owned > 0
                              ? 'Operating'
                              : 'Available'
                            : totalUnlockReqs > 0
                              ? `Locked (${metUnlockReqs}/${totalUnlockReqs})`
                              : 'Locked'}
                        </span>
                      </div>
                      <h3 className="mt-0.5 text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
                        {def.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid={`audit-${def.id}`}
                        onClick={() => setAuditBusinessId(def.id)}
                        className="inline-flex items-center rounded min-h-[28px] px-2 border border-[var(--border-subtle)] text-[10px] sm:text-[11px] text-[var(--text-secondary)] hover:border-[#D4AF37]/45 hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Audit
                      </button>
                      <BusinessIcon
                        iconKey={dm.meta.iconKey}
                        className={`w-4 h-4 shrink-0 ${
                          owned > 0 ? 'text-[var(--accent-gold)]' : bm.unlocked ? 'text-[var(--text-secondary)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Compact Single-Line Archetype & Revenue Basis */}
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[10px] text-[var(--text-secondary)] truncate" title={`${formatDisplayLabel} · ${dm.revenueMetricLabel} · ${dm.flowKindLabel} · ${dm.meta.valueTier} · ${dm.meta.assetTenure}`}>
                      <span className="text-[var(--accent-champagne)]">{formatDisplayLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{dm.revenueMetricLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{dm.flowKindLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{dm.meta.valueTier}</span>
                    </div>
                    {bm.unlocked && (
                      <div className="text-[10px] font-mono text-[var(--text-muted)] truncate" title={`${dm.jurisdictionCode} · ${dm.licenseStatusLabel} · ${dm.valuationBasisLabel} · ${dm.timeCycleNote}`}>
                        {dm.jurisdictionCode} · {dm.licenseStatusLabel} · {dm.valuationBasisLabel}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">{def.description}</p>

                  {bm.unlocked ? (
                    <>
                      {/* 3-Column Economic Breakdown */}
                      <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                        <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                          <div className="min-w-0">
                            <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">
                              {dm.hasVolumeExclusion ? 'Fee Rev / s' : 'Revenue / s'}
                            </div>
                            <div className="mt-0.5 text-[var(--text-primary)] font-medium truncate">
                              {formatMoneyAligned(dm.revenuePerSec, state.settings)}
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">OpEx / s</div>
                            <div className="mt-0.5 text-[var(--text-secondary)] truncate">
                              {formatMoneyAligned(dm.directExpensesPerSec, state.settings)}
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">Surplus / s</div>
                            <div className="mt-0.5 text-[var(--accent-gold-bright)] font-medium truncate">
                              {formatMoneyAligned(dm.operatingSurplusPerSec, state.settings)}
                            </div>
                          </div>
                        </div>

                        {/* Compact Net Estimate + Margin/Payback Summary */}
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-mono tabular-nums">
                          <span className="text-[var(--text-muted)] truncate" title={`Before payroll (${dm.staffingPayrollPct.toFixed(0)}%: −${formatMoneyAligned(dm.estimatedPayrollPerSec, state.settings)}) & overhead (−${formatMoneyAligned(nonPayrollOverhead, state.settings)})`}>
                            {dm.grossOperatingMarginPct.toFixed(0)}% gross · {formatPaybackDuration(dm.grossPaybackSeconds)} payback
                          </span>
                          <span className="text-[var(--accent-champagne)] font-medium whitespace-nowrap">
                            Net {formatMoneyAligned(dm.estimatedNetProfitPerSec, state.settings)}/s ({dm.netMarginPct.toFixed(0)}%)
                          </span>
                        </div>
                      </div>

                      {/* Operating Capacity Indicator */}
                      {owned > 0 && (
                        <div className="space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <Tooltip
                              content="Units above branch capacity only yield 40% efficiency until another branch is opened."
                              align="left"
                            >
                              <span
                                className={`border-b border-dotted border-[var(--border-default)] cursor-help ${
                                  overCapacity
                                    ? 'text-[#E8C875] font-medium'
                                    : nearCapacity
                                      ? 'text-[var(--accent-gold-bright)]'
                                      : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {overCapacity
                                  ? 'Over capacity — open a branch to restore 100% output'
                                  : nearCapacity
                                    ? 'Approaching capacity — plan next branch soon'
                                    : 'Operating capacity'}
                              </span>
                            </Tooltip>
                            <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                              {owned} / {bm.capacityLimit}
                            </span>
                          </div>
                          <div className="h-1 w-full bg-[var(--bg-inset)] overflow-hidden">
                            <div
                              className={`h-full origin-left transition-transform duration-200 ${
                                overCapacity
                                  ? 'bg-[#A88932]'
                                  : nearCapacity
                                    ? 'bg-[#E8C875]'
                                    : 'bg-[#D4AF37]/75'
                              }`}
                              style={{
                                transform: `scaleX(${Math.min(1, owned / Math.max(1, bm.capacityLimit))})`,
                              }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Workforce Plan + Shortcut CTA to Workforce / Operations */}
                      <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono tabular-nums text-[var(--text-primary)] truncate">
                            {owned > 0
                              ? `${formatCount(bm.workforceAssigned, state.settings)}/${formatCount(bm.workforceRequired, state.settings)} staff (${bm.workforceCoveragePct.toFixed(0)}%)`
                              : `${dm.requiredStaffCount} staff req · ${purchaseWorkforce.met ? 'Pool ready' : 'Short'}`}
                          </span>
                          {onNavigate && (
                            <button
                              type="button"
                              onClick={() => onNavigate(economy.totalBusinessesOwned > 0 ? 'workforce' : 'operations')}
                              className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] text-[var(--accent-gold-bright)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {owned > 0 ? 'HR →' : economy.totalBusinessesOwned > 0 ? `Recruit →` : `Staff Pool →`}
                            </button>
                          )}
                        </div>

                        {owned > 0 && (
                          <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
                            <div
                              className="h-full bg-[#D4AF37]"
                              style={{ width: `${Math.max(0, Math.min(100, bm.workforceCoveragePct))}%` }}
                            />
                          </div>
                        )}

                        {!purchaseWorkforce.met && (
                          <RequirementList evaluation={purchaseWorkforce.evaluation} compact showProgress />
                        )}

                        {owned > 0 && (
                          <details className="group">
                            <summary className="cursor-pointer select-none text-[11px] text-[var(--accent-gold-bright)]">
                              Job roles, recruitment &amp; layoffs
                            </summary>
                            <div className="mt-2 space-y-2">
                              {bm.workforceNeeds.map((need) => {
                                const canRecruit =
                                  gte(economy.workforce.availableByEducation[need.education], fromNumber(1)) &&
                                  gte(subFloorZero(need.required, need.assigned), fromNumber(1));
                                const canLayoff = gte(need.assigned, fromNumber(1));
                                return (
                                  <div
                                    key={need.roleId}
                                    className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-[11px] text-[var(--text-primary)] truncate">{need.label}</div>
                                      <div className="text-[10px] text-[var(--text-muted)]">
                                        {need.education} · {formatCount(need.assigned, state.settings)} /{' '}
                                        {formatCount(need.required, state.settings)}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={!canLayoff}
                                        aria-label={`Lay off one ${need.label}`}
                                        onClick={() => onAdjustWorkforce(def.id, need.roleId, -1)}
                                        className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-default)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!canRecruit}
                                        aria-label={`Recruit one ${need.label}`}
                                        onClick={() => onAdjustWorkforce(def.id, need.roleId, 1)}
                                        className="inline-flex h-9 w-9 items-center justify-center border border-[#D4AF37]/30 text-[var(--accent-gold-bright)] hover:border-[#D4AF37]/60 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                      >
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </details>
                        )}
                        {owned > 0 && !levelWorkforce.met && (
                          <div className="text-[10px] text-[#E8C875]">
                            Level upgrade blocked: additional qualified staff are unavailable.
                          </div>
                        )}
                        {owned > 0 && !branchWorkforce.met && (
                          <div className="text-[10px] text-[#E8C875]">
                            Branch expansion blocked: additional qualified staff are unavailable.
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    /* Locked Card: Compact Teaser Economics + Prerequisite Progress Bars & Jump Links */
                    <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                      <div className="text-[10px] sm:text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
                        {formatMoney(dm.baseUnitCost, state.settings)} · {dm.requiredStaffCount} staff ·{' '}
                        {dm.grossOperatingMarginPct.toFixed(0)}% op · ~{formatMoneyAligned(dm.revenuePerSec, state.settings)}/s
                      </div>
                      <RequirementList
                        evaluation={bm.unlockEval}
                        compact
                        showProgress
                        onJumpTarget={handleJumpRequirement}
                      />
                    </div>
                  )}
                </div>

                {/* Buy Lock Readiness Reason + Action Controls */}
                {bm.unlocked && (
                  <div className="mt-auto space-y-1.5 pt-2 border-t border-white/[0.06]">
                    {!canBuy && (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            dm.isCashMet ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {dm.isCashMet ? (
                            <Check className="w-3 h-3 text-[var(--accent-gold)]" aria-hidden="true" />
                          ) : (
                            <X className="w-3 h-3 text-[#E8C875]" aria-hidden="true" />
                          )}
                          {dm.isCashMet
                            ? 'Cash ready'
                            : (() => {
                                const eta = formatShortfallEta(dm.cashShortfall, economy.finance.cashFlowPerSec);
                                return `Short ${formatShortfall(dm.cashShortfall, state.settings)}${eta ? ` (${eta})` : ''}`;
                              })()}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            purchaseWorkforce.met ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {purchaseWorkforce.met ? (
                            <Check className="w-3 h-3 text-[var(--accent-gold)]" aria-hidden="true" />
                          ) : (
                            <X className="w-3 h-3 text-[#E8C875]" aria-hidden="true" />
                          )}
                          {purchaseWorkforce.met
                            ? `Staff ready (${dm.requiredStaffCount})`
                            : `Staff short (${dm.requiredStaffCount})`}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-testid={`buy-${def.id}`}
                        disabled={!canBuy}
                        onClick={() => onBuyBusiness(def.id, buyMode === 'max' ? effectiveQty : buyMode)}
                        className={`flex-1 min-w-[120px] inline-flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                          canBuy
                            ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                            : 'bg-white/[0.05] text-[var(--text-muted)] cursor-not-allowed'
                        }`}
                      >
                        <span>Buy {buyMode === 'max' ? effectiveQty : buyMode}</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(buyCost, state.settings)}
                        </span>
                      </button>

                      {partialAffordableQty > 0 && partialAffordableCost && (
                        <button
                          type="button"
                          onClick={() => onBuyBusiness(def.id, partialAffordableQty)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-2.5 py-2 text-[11px] font-medium text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <span>Buy {partialAffordableQty}</span>
                          <span className="font-mono tabular-nums text-[10px]">
                            {formatMoney(partialAffordableCost, state.settings)}
                          </span>
                        </button>
                      )}

                      {owned > 0 && (
                        <>
                          <button
                            type="button"
                            disabled={!canLevel}
                            onClick={() => onLevelUp(def.id)}
                            aria-label={`Upgrade ${def.name} to level ${Math.max(1, effectiveLevel) + 1}`}
                            title={
                              canLevel
                                ? `Adds +${formatMoney(dm.nextLevelMarginalNetPerSec, state.settings)}/s net (${formatPaybackDuration(dm.nextLevelPaybackSeconds)} payback)`
                                : !levelWorkforce.met
                                  ? 'Blocked: insufficient qualified workforce'
                                  : `Short ${formatShortfall(subFloorZero(bm.nextLevelCost, state.cash), state.settings)}`
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                              canLevel
                                ? 'border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lv {Math.max(1, effectiveLevel) + 1}</span>
                            <span className="font-mono tabular-nums text-[11px]">
                              {formatMoney(bm.nextLevelCost, state.settings)}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={!canBranch}
                            onClick={() => onOpenBranch(def.id)}
                            aria-label={`Open branch for ${def.name}`}
                            title={
                              canBranch
                                ? `Adds +${dm.nextBranchCapacityGain} capacity & +${formatMoney(dm.nextBranchMarginalNetPerSec, state.settings)}/s net (${formatPaybackDuration(dm.nextBranchPaybackSeconds)} payback)`
                                : !branchWorkforce.met
                                  ? 'Blocked: insufficient qualified workforce'
                                  : `Short ${formatShortfall(subFloorZero(bm.nextBranchCost, state.cash), state.settings)}`
                            }
                            className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                              canBranch
                                ? 'border-white/[0.2] text-[var(--text-primary)] hover:bg-white/[0.06] cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Branch</span>
                            <span className="font-mono tabular-nums text-[11px]">
                              {formatMoney(bm.nextBranchCost, state.settings)}
                            </span>
                          </button>
                        </>
                      )}
                    </div>

                    {owned > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[10px] font-mono tabular-nums text-[var(--text-muted)]">
                        <span>
                          Lv {Math.max(1, effectiveLevel) + 1}: {gt(dm.nextLevelMarginalNetPerSec, ZERO) ? '+' : ''}{formatMoneyAligned(dm.nextLevelMarginalNetPerSec, state.settings)}/s ({formatPaybackDuration(dm.nextLevelPaybackSeconds)})
                          {!canLevel && (
                            <span className="text-[#E8C875]/90">
                              {' '}· {!levelWorkforce.met ? 'Staff short' : `Short ${formatShortfall(subFloorZero(bm.nextLevelCost, state.cash), state.settings)}`}
                            </span>
                          )}
                        </span>
                        <span>
                          Branch (+{dm.nextBranchCapacityGain} cap): {gt(dm.nextBranchMarginalNetPerSec, ZERO) ? '+' : ''}{formatMoneyAligned(dm.nextBranchMarginalNetPerSec, state.settings)}/s ({formatPaybackDuration(dm.nextBranchPaybackSeconds)})
                          {!canBranch && (
                            <span className="text-[#E8C875]/90">
                              {' '}· {!branchWorkforce.met ? 'Staff short' : !hasBranchCash ? `Short ${formatShortfall(subFloorZero(bm.nextBranchCost, state.cash), state.settings)}` : 'Locked'}
                            </span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      <BusinessAuditModal
        open={Boolean(auditBusinessId && auditMetrics)}
        businessId={auditBusinessId}
        state={state}
        economy={economy}
        metrics={auditMetrics}
        onClose={() => setAuditBusinessId(null)}
        onNavigate={onNavigate}
        onJumpToBusiness={handleJumpToBusiness}
        onBuyOne={(id) => onBuyBusiness(id, 1)}
      />

      <ContextMenu
        open={contextState.open}
        x={contextState.x}
        y={contextState.y}
        title={contextState.title}
        actions={contextState.actions}
        onClose={() => setContextState((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
