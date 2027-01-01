import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Eye, Factory, Megaphone, Package, Plus, Trash2, Truck, TriangleAlert, Users } from 'lucide-react';
import { gt, gte, progressRatio, toNumberClamped, ZERO } from '../engine/bigNum';
import { SECTOR_MAP, SECTORS } from '../engine/data/industries';
import {
  MARKETING_TIERS,
  PROCUREMENT_TIERS,
  STAFFING_LEVELS,
  SUPPLY_CHAINS,
} from '../engine/data/supplyChain';
import { getHoldingMergerCost } from '../engine/economy';
import { getCatalogInvestmentPrice } from '../engine/globalBusinessValuation';
import { getSupplyChainPortfolioRatios } from '../engine/supplyChain';
import type {
  EconomicSummary,
  GameState,
  MarketingTier,
  NavTab,
  ProcurementTier,
  SectorId,
  StaffingLevel,
  SupplyChainId,
} from '../engine/types';
import {
  buildOperationsSnapshot,
  getIvxAsset,
  resolveIvxAiContext,
  resolveIvxCapabilities,
  type IvxStageNode,
  type IvxStatusTone,
  type IvxViewMode,
} from '../ivx';
import { formatCount, formatMoney } from '../utils/format';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';
import { RequirementList } from './RequirementList';
import { InfoPopover, StatusLED } from './ui';
import { IvxAiContextPanel, IvxContextInspector, IvxSceneFrame } from './ivx';
import { ModuleBanner } from './visuals/ModuleBanner';
import { SupplyChainPipelineDiagram } from './visuals/SupplyChainPipelineDiagram';
import { VISUAL_ASSETS } from './visuals/visualAssets';

const STAGE_TONE_LABELS: Record<IvxStatusTone, string> = {
  neutral: 'Standby',
  operational: 'Active',
  warning: 'Limited',
  critical: 'Alert',
  info: 'Buffered',
};

interface OperationsViewProps {
  state: GameState;
  economy: EconomicSummary;
  autoProduceEnabled: boolean;
  onToggleAutoProduce: (enabled: boolean) => void;
  onOrderBatch: (chainId: SupplyChainId) => void;
  onLiquidateChain: (chainId: SupplyChainId) => void;
  onExpandStorage: (chainId: SupplyChainId) => void;
  onNavigateSector: (sectorId: SectorId) => void;
  onNavigate?: (tab: NavTab) => void;
  onSelectChain?: (chainId: SupplyChainId | null) => void;
  onSetProcurement: (tier: ProcurementTier) => void;
  onSetStaffing: (level: StaffingLevel) => void;
  onSetMarketing: (tier: MarketingTier) => void;
  onMergeSector: (sectorId: SectorId) => void;
  focusChainRequest?: { chainId: SupplyChainId; requestId: number } | null;
  focusSectionRequest?: { section: 'workforce' | 'overhead' | 'procurement' | 'merger'; requestId: number } | null;
}

export function OperationsView({
  state,
  economy,
  autoProduceEnabled,
  onToggleAutoProduce,
  onOrderBatch,
  onLiquidateChain,
  onExpandStorage,
  onNavigateSector,
  onNavigate,
  onSelectChain,
  onSetProcurement,
  onSetStaffing,
  onSetMarketing,
  onMergeSector,
  focusChainRequest,
  focusSectionRequest,
}: OperationsViewProps) {
  const f = economy.finance;
  const workforce = economy.workforce;
  const portfolioRatios = getSupplyChainPortfolioRatios(economy.supplyChains);
  const hasCompanyOwnership = economy.totalBusinessesOwned > 0;
  const [chainFilter, setChainFilter] = useState<'all' | 'active' | 'alerts'>('all');
  const [opsTab, setOpsTab] = useState<'pipelines' | 'flow' | 'levers' | 'holdings'>('pipelines');
  const [selectedStageId, setSelectedStageId] = useState<IvxStageNode['id'] | null>('logistics');
  const [selectedChainId, setSelectedChainId] = useState<SupplyChainId | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [viewModeOverride, setViewModeOverride] = useState<IvxViewMode | null>(null);

  useEffect(() => {
    if (!focusChainRequest) {
      setSelectedChainId(null);
      return;
    }
    setOpsTab('flow');
    setChainFilter('all');
    setSelectedStageId(null);
    setSelectedChainId(focusChainRequest.chainId);
    setViewModeOverride('interactive');
  }, [focusChainRequest]);

  useEffect(() => {
    if (!focusSectionRequest) return;
    setOpsTab(focusSectionRequest.section === 'merger' ? 'holdings' : 'levers');
    const targetId = `ops-${focusSectionRequest.section}`;
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusSectionRequest]);

  const capabilities = useMemo(
    () =>
      resolveIvxCapabilities(
        state.settings,
        typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ),
    [state.settings]
  );

  const viewMode: IvxViewMode = viewModeOverride ?? capabilities.effectiveMode;

  const opsSnapshot = useMemo(
    () => buildOperationsSnapshot(state, economy, selectedChainId, selectedStageId),
    [state, economy, selectedChainId, selectedStageId]
  );
  const aiContext = useMemo(
    () => resolveIvxAiContext(state, economy, opsSnapshot),
    [state, economy, opsSnapshot]
  );
  const terminalAsset = getIvxAsset('operationsLogistics');

  const selectedStage = selectedChainId
    ? null
    : opsSnapshot.stages?.find((st) => st.id === selectedStageId) ?? null;
  const selectedChain = selectedChainId
    ? opsSnapshot.chains?.find((ch) => ch.id === selectedChainId) ?? null
    : null;

  const hasRevenue = gt(f.totalRevenuePerSec, ZERO);
  const activeChainCount = SUPPLY_CHAINS.filter((d) => economy.supplyChains[d.id].active).length;
  const alertChainCount = SUPPLY_CHAINS.filter((d) => {
    const b = economy.supplyChains[d.id].bottleneck;
    return b !== 'inactive' && b !== 'balanced';
  }).length;
  const visibleChains = SUPPLY_CHAINS.filter((d) => {
    const sc = economy.supplyChains[d.id];
    if (chainFilter === 'active') return sc.active;
    if (chainFilter === 'alerts') return sc.bottleneck !== 'inactive' && sc.bottleneck !== 'balanced';
    return true;
  });

  const activeCausalChainId = selectedChainId ?? SUPPLY_CHAINS[0].id;
  const causalPayload = useMemo(
    () => ({ chainId: activeCausalChainId }),
    [activeCausalChainId]
  );
  const {
    readiness: procurementReadiness,
    isStale: procurementStale,
    staleReason: procurementStaleReason,
    revalidate: revalidateProcurement,
  } = useCausalReadiness(state, 'order_procurement', causalPayload);
  const showProcurementNotice =
    Boolean(selectedChainId) ||
    procurementStale ||
    procurementReadiness.status === 'TEMPORARILY_UNAVAILABLE' ||
    procurementReadiness.status === 'REQUIRES_APPROVAL';

  return (
    <div className="space-y-3 max-w-7xl mx-auto">
      <ModuleBanner
        compact
        imageSrc={VISUAL_ASSETS.operationsLogistics}
        imageAlt="Automated maritime container port and rail logistics terminal illuminated at twilight"
        kicker={`Supply Chain & Logistics · ${f.holdingTierName}`}
        title="Supply Chain & Operations"
        description={`${SUPPLY_CHAINS.length} operational pipelines linking all ${SECTORS.length} sectors: Producer → Storage → Logistics → Retail/Client → Demand.`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            {f.isOperatingLoss && (
              <div
                role="alert"
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 border border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] text-[11px] text-[var(--text-primary)] whitespace-nowrap"
              >
                <TriangleAlert className="w-3.5 h-3.5 shrink-0 text-[var(--led-critical)]" aria-hidden="true" />
                <span>Operating Deficit</span>
              </div>
            )}
            <button
              type="button"
              data-testid="auto-produce-toggle"
              aria-pressed={autoProduceEnabled}
              title="Uses corporate cash to restock retail chains when owned factory output cannot cover demand and combined inventory falls below 25%. Orders are limited by warehouse capacity and available cash."
              onClick={() => onToggleAutoProduce(!autoProduceEnabled)}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                autoProduceEnabled
                  ? 'border-[#D4AF37] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                  : 'border-[var(--border-gold)] bg-black/55 text-[var(--accent-champagne)] hover:bg-[var(--bg-inset)]'
              }`}
            >
              <Factory className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Auto Produce</span>
              <span className={`font-mono text-[10px] ${autoProduceEnabled ? 'opacity-80' : 'text-[var(--text-muted)]'}`}>
                {autoProduceEnabled ? 'ON' : 'OFF'}
              </span>
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Package className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Inventory Ledger</span>
              </button>
            )}
          </div>
        }
      />

      {/* Compact Corporate Finance Executive Strip */}
      <section
        aria-label="Corporate Finance Summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]"
      >
        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Inventory Value</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-soft)] truncate">
            {formatMoney(f.totalInventoryValue, state.settings)}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            Sales {formatCount(f.totalSalesVolumePerSec, state.settings)}/s
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Production / Dispatch</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {formatCount(f.totalProductionVolumePerSec, state.settings)}/s
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            Cap {formatCount(f.totalDistributionCapacityPerSec, state.settings)}/s
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Margins (Gross / Op)</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)] truncate">
            {f.grossMarginPct.toFixed(1)}% /{' '}
            <span className={f.operatingMarginPct < 0 ? 'text-[var(--led-critical)]' : 'text-[var(--text-primary)]'}>
              {f.operatingMarginPct.toFixed(1)}%
            </span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            {hasRevenue
              ? `ROA ${Math.round(f.returnOnAssetsPct).toLocaleString('en-US')}% · ROI ${Math.round(f.returnOnInvestmentPct).toLocaleString('en-US')}%`
              : 'Awaiting sales'}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Workforce & Overhead</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {f.employeeCount.toLocaleString('en-US')} staff
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            Pay {formatMoney(f.totalPayrollPerSec, state.settings)} · Mkt {formatMoney(f.totalMarketingCostPerSec, state.settings)}
          </div>
        </div>
      </section>

      {/* Primary Operations Command Tabs */}
      <div
        role="tablist"
        aria-label="Operations sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        {(
          [
            { id: 'pipelines', label: `Pipelines (${SUPPLY_CHAINS.length})`, badge: alertChainCount > 0 ? `${alertChainCount} alert` : undefined },
            { id: 'flow', label: 'Flow & Telemetry' },
            { id: 'levers', label: 'Workforce & Levers' },
            { id: 'holdings', label: `Holdings (${state.management.subsidiaryCount}/10)` },
          ] as Array<{ id: 'pipelines' | 'flow' | 'levers' | 'holdings'; label: string; badge?: string }>
        ).map((tab) => {
          const active = opsTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setOpsTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="font-mono text-[10px] text-[#E8C875]">{tab.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 2: IVX Flow Pipeline & Telemetry */}
      {opsTab === 'flow' && (
      <IvxSceneFrame
        snapshot={opsSnapshot}
        capabilities={capabilities}
        viewMode={viewMode}
        onViewModeChange={setViewModeOverride}
        onOpenEvidence={() => setEvidenceOpen(true)}
        honestyLabel={terminalAsset?.honestyLabel}
        inspector={
          viewMode === 'interactive' ? (
            <IvxContextInspector
              selectedStage={selectedStage}
              selectedChain={selectedChain}
              onClose={() => {
                setSelectedChainId(null);
                setSelectedStageId(null);
                onSelectChain?.(null);
              }}
              onOrderChain={onOrderBatch}
              onExpandChainStorage={onExpandStorage}
              onLiquidateChain={onLiquidateChain}
              onNavigateSector={onNavigateSector}
            />
          ) : undefined
        }
      >
        {viewMode === 'schematic' ? (
          <SupplyChainPipelineDiagram state={state} economy={economy} />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
              {(opsSnapshot.stages ?? []).map((stage) => {
                const isSelected = !selectedChainId && selectedStageId === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedChainId(null);
                      setSelectedStageId(stage.id);
                      onSelectChain?.(null);
                    }}
                    className={`flex flex-col text-left border p-3 gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-[var(--accent-gold)]">
                        {stage.index}
                      </span>
                      <StatusLED tone={stage.tone} label={STAGE_TONE_LABELS[stage.tone]} size="xs" boxed={false} showIcon={false} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--accent-gold-soft)] truncate">
                        {stage.title}
                      </div>
                      <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)] truncate">
                        {stage.metric}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {stage.subtitle}
                      </div>
                    </div>
                    <div className="mt-auto h-1 bg-[var(--bg-surface)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-gold)] origin-left"
                        style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, stage.utilizationRatio))})` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs">
              <div className="text-[var(--text-secondary)]">
                Select any stage above or click <span className="text-[var(--accent-gold-soft)]">Inspect</span> on a pipeline below to review throughput evidence and execute targeted actions.
              </div>
              <div className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                Avg. demand fulfillment{' '}
                {(portfolioRatios.demandFulfillmentRatio * 100).toFixed(0)}%
              </div>
            </div>
          </div>
        )}
      </IvxSceneFrame>
      )}

      {/* TAB 3: Population-backed Labor Market & Strategy Levers */}
      {opsTab === 'levers' && (
      <section id="ops-workforce" className="space-y-2.5 scroll-mt-4" aria-label="Labor market">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1.5">
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">Labor Market &amp; Workforce</h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Recruitment is limited by population, participation, and qualification.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <span>Coverage {workforce.coveragePct.toFixed(1)}%</span>
            {onNavigate && hasCompanyOwnership && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('workforce')}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-gold-bright)] hover:underline cursor-pointer"
                >
                  <span>Open HR</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('organization')}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-gold-bright)] hover:underline cursor-pointer"
                >
                  <span>Leadership</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]">
          {[
            ['Labor force', workforce.laborForce],
            ['Employed', workforce.totalEmployed],
            ['Available workers', workforce.availableWorkers],
            ['Unemployed', workforce.unemployed],
          ].map(([label, value]) => (
            <div key={label as string} className="bg-[var(--bg-surface)] px-3 py-2.5">
              <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{label as string}</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">
                {formatCount(value as import('../engine/bigNum').BigNum, state.settings)}
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-lg bg-[var(--bg-surface)] bv-panel border border-[var(--border-subtle)] px-3 py-2.5 grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {(['basic', 'vocational', 'tertiary', 'advanced'] as const).map((level) => (
            <div key={level} className="min-w-0">
              <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">{level} qualified</div>
              <div className="mt-0.5 font-mono tabular-nums text-xs sm:text-sm text-[var(--text-primary)]">
                {formatCount(workforce.availableByEducation[level], state.settings)}
              </div>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* TAB 1: Active Operational Supply Chains */}
      {opsTab === 'pipelines' && (
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2
              className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Operational Supply Chains
            </h2>
            <InfoPopover
              title="4-Stage Supply Chain Flow"
              description="Every unit moves deterministically from Producer companies to Storage/Warehouse, through Logistics fleets, onto Retail/Client shelves, and into cash sales."
              bullets={[
                'The business catalogue spans 15 strategic sectors; these eight chains model the core four-stage product flows.',
                'Procured batches pre-pay COGS so retail sales generate full cash inflow.',
                'Use Clear Surplus if warehouse storage becomes full without active retail.',
              ]}
              align="left"
              buttonLabel="Explain supply chain pipeline"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter supply chains">
            {(
              [
                ['all', `All ${SUPPLY_CHAINS.length}`],
                ['active', `Active ${activeChainCount}`],
                ['alerts', `Alerts ${alertChainCount}`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={chainFilter === id}
                onClick={() => setChainFilter(id)}
                className={`px-2.5 py-1 text-xs font-mono border cursor-pointer transition-colors ${
                  chainFilter === id
                    ? 'border-[#D4AF37] bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {showProcurementNotice && (
          <CausalReadinessNotice
            readiness={procurementReadiness}
            isStale={procurementStale}
            staleReason={procurementStaleReason}
            onRevalidate={revalidateProcurement}
            compact
          />
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
          {visibleChains.map((def) => {
            const sc = economy.supplyChains[def.id];
            const canOrder =
              sc.active && sc.hasRetail && sc.procurementOrderUnits > 0 && gte(state.cash, sc.procurementBatchCost);
            const canLiquidate = sc.active && gt(sc.liquidatableUnits, ZERO);
            const canExpandStorage = sc.active && gte(state.cash, sc.nextStorageUpgradeCost);
            const clearUnitsNum = Math.floor(toNumberClamped(sc.liquidatableUnits));
            const whRatio = progressRatio(sc.warehouseInventory, sc.warehouseCapacity);
            const rtRatio = Math.max(0, Math.min(1, sc.stockAvailabilityPct / 100));
            const bottleneckColor =
              sc.bottleneck === 'balanced'
                ? 'text-[var(--accent-gold-bright)]'
                : sc.bottleneck === 'empty_inventory' ||
                    sc.bottleneck === 'logistics_limited' ||
                    sc.bottleneck === 'warehouse_full' ||
                    sc.bottleneck === 'no_retail'
                  ? 'text-[#E8C875]'
                  : 'text-[var(--text-secondary)]';

            const recSector = sc.recommendedSectorId ? SECTOR_MAP[sc.recommendedSectorId] : null;
            const fixLabel =
              sc.bottleneck === 'no_retail'
                ? 'Build Retail'
                : sc.bottleneck === 'logistics_limited'
                  ? 'Add Logistics'
                  : sc.bottleneck === 'production_limited'
                    ? 'Add Producer'
                    : sc.bottleneck === 'empty_inventory'
                      ? sc.hasProducer
                        ? 'Add Logistics'
                        : 'Add Producer'
                      : sc.bottleneck === 'warehouse_full'
                        ? 'Warehouse Sector'
                        : null;

            return (
              <article
                id={`supply-chain-${def.id}`}
                key={def.id}
                className={`rounded-lg bg-[var(--bg-surface)]/92 border p-3.5 space-y-2.5 flex flex-col justify-between ${
                  sc.active ? 'border-[#D4AF37]/30' : 'border-[var(--border-subtle)] opacity-85'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                      <span className="font-medium text-[var(--text-primary)]">{sc.def.productName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={bottleneckColor}>{sc.bottleneckLabel}</span>
                      {sc.storageTier > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                            Storage Lv {sc.storageTier}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm sm:text-[15px] font-semibold text-[var(--accent-champagne)] truncate">{sc.def.chainName}</h3>
                    <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">{sc.def.description}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid={`inspect-chain-${def.id}`}
                      onClick={() => {
                        setSelectedChainId(def.id);
                        setViewModeOverride('interactive');
                        setOpsTab('flow');
                        onSelectChain?.(def.id);
                        const scroller = document.querySelector<HTMLElement>('[data-bv-scroll-container="true"]');
                        if (scroller) {
                          scroller.scrollTo({ top: 0, behavior: 'smooth' });
                        } else {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 border text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        selectedChainId === def.id
                          ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)] text-[var(--accent-gold-bright)]'
                          : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-gold-soft)]'
                      }`}
                    >
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>Inspect</span>
                    </button>
                    <button
                      type="button"
                      data-testid={`procure-${def.id}`}
                      disabled={!canOrder}
                      title={
                        !sc.active
                          ? 'Activate a producer or retail outlet before procurement.'
                          : !sc.hasRetail
                            ? 'Open a retail outlet before placing wholesale procurement orders.'
                            : sc.procurementOrderUnits < 1
                            ? 'Warehouse capacity is full. Expand storage or clear surplus stock.'
                            : !gte(state.cash, sc.procurementBatchCost)
                              ? `Insufficient cash. Required: ${formatMoney(sc.procurementBatchCost, state.settings)}.`
                              : undefined
                      }
                      onClick={() => onOrderBatch(def.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        canOrder
                          ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                          : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                      }`}
                    >
                      <Package className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {sc.procurementOrderUnits > 0
                          ? `Procure ${sc.procurementOrderUnits} · ${formatMoney(sc.procurementBatchCost, state.settings)}`
                          : 'Warehouse Full'}
                      </span>
                    </button>

                    {sc.active && (
                      <>
                        <button
                          type="button"
                          data-testid={`expand-storage-${def.id}`}
                          disabled={!canExpandStorage}
                          onClick={() => onExpandStorage(def.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-medium whitespace-nowrap transition-colors ${
                            canExpandStorage
                              ? 'border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer'
                              : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            Storage +{sc.storageUpgradeGainUnits} ·{' '}
                            {formatMoney(sc.nextStorageUpgradeCost, state.settings)}
                          </span>
                        </button>

                        {canLiquidate && (
                          <button
                            type="button"
                            data-testid={`liquidate-${def.id}`}
                            onClick={() => onLiquidateChain(def.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#735D24] text-xs font-medium text-[#E8C875] hover:bg-[#D4AF37]/10 whitespace-nowrap transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              Clear {clearUnitsNum.toLocaleString('en-US')}
                              {gt(sc.liquidateRefundCash, ZERO)
                                ? ` · Recover ${formatMoney(sc.liquidateRefundCash, state.settings)}`
                                : ''}
                            </span>
                          </button>
                        )}

                        {recSector && fixLabel && (
                          <button
                            type="button"
                            data-testid={`fix-sector-${def.id}`}
                            onClick={() => onNavigateSector(recSector.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--border-default)] text-xs font-medium text-[var(--text-primary)] hover:border-[#D4AF37]/50 whitespace-nowrap transition-colors cursor-pointer"
                          >
                            <span>
                              {fixLabel} ({recSector.shortName})
                            </span>
                            <ArrowRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Deterministic Stage Pipeline */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] font-mono tabular-nums">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-sans text-[10px] text-[var(--text-muted)] flex items-center gap-1 truncate">
                      <span>1. Prod</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="text-[var(--text-primary)] truncate">
                      {formatCount(sc.productionRatePerSec, state.settings)} {def.unitLabel}/s
                    </div>
                    <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">
                      {formatMoney(sc.unitProductionCost, state.settings)}/u
                    </div>
                  </div>

                  <div className="space-y-0.5 min-w-0">
                    <div className="font-sans text-[10px] text-[var(--text-muted)] flex items-center gap-1 truncate">
                      <span>2. Warehouse</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="text-[var(--text-primary)] truncate">
                      {formatCount(sc.warehouseInventory, state.settings)} / {formatCount(sc.warehouseCapacity, state.settings)}
                    </div>
                    <div className="h-1 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#D4AF37]/80 origin-left"
                        style={{ transform: `scaleX(${whRatio})` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5 min-w-0">
                    <div className="font-sans text-[10px] text-[var(--text-muted)] flex items-center gap-1 truncate">
                      <Truck className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span>3. Logistics</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="text-[var(--text-primary)] truncate">
                      {formatCount(sc.transportRatePerSec, state.settings)} / {formatCount(sc.distributionCapacityPerSec, state.settings)}/s
                    </div>
                    <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">
                      Fee {formatMoney(sc.unitLogisticsCost, state.settings)}/u
                    </div>
                  </div>

                  <div className="space-y-0.5 min-w-0">
                    <div className="font-sans text-[10px] text-[var(--text-muted)] truncate">
                      4. Retail
                    </div>
                    <div className="text-[var(--text-primary)] truncate">
                      {formatCount(sc.retailInventory, state.settings)} / {formatCount(sc.retailCapacity, state.settings)}
                    </div>
                    <div className="h-1 bg-[var(--bg-inset)] rounded-full overflow-hidden">
                      <div
                        className={`h-full origin-left ${rtRatio < 0.05 && sc.hasRetail ? 'bg-[#A88932]' : 'bg-[#D4AF37]'}`}
                        style={{ transform: `scaleX(${rtRatio})` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Deterministic Profit Accounting Row */}
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 pt-2 border-t border-[var(--border-subtle)] text-[10px] sm:text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Demand / Sales</div>
                    <div className="text-[var(--text-primary)]">
                      {formatCount(sc.customerDemandPerSec, state.settings)} /{' '}
                      <span className="text-[var(--accent-gold-bright)]">
                        {formatCount(sc.salesVolumePerSec, state.settings)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Revenue / s</div>
                    <div className="text-[var(--text-primary)]">
                      {formatMoney(sc.revenuePerSec, state.settings)}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">COGS / s</div>
                    <div className="text-[var(--text-secondary)]">
                      {formatMoney(sc.cogsPerSec, state.settings)}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Gross Profit / Margin</div>
                    <div className="text-[var(--text-primary)]">
                      {formatMoney(sc.grossProfitPerSec, state.settings)} ({sc.grossMarginPct.toFixed(0)}%)
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Net Chain Profit / s</div>
                    <div className={sc.netProfitPerSec.m < 0 ? 'text-[#A1A1AA] font-semibold' : 'text-[var(--accent-gold-bright)] font-semibold'}>
                      {formatMoney(sc.netProfitPerSec, state.settings)}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      )}

      {/* TAB 3: Corporate Management Levers: Procurement, Workforce, Marketing */}
      {opsTab === 'levers' && (
      <section id="ops-overhead" className="grid grid-cols-1 lg:grid-cols-3 gap-3 scroll-mt-4">
        {/* Procurement Tier */}
        <div id="ops-procurement" className="rounded-lg bg-[var(--bg-surface)] bv-panel border border-[var(--border-subtle)] p-3.5 space-y-2.5 scroll-mt-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
            <Package className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Procurement Strategy</span>
          </div>
          <div className="space-y-2">
            {(Object.keys(PROCUREMENT_TIERS) as ProcurementTier[]).map((tier) => {
              const cfg = PROCUREMENT_TIERS[tier];
              const active = state.management.procurementTier === tier;
              const ev = f.procurementEvals[tier];
              const unlocked = ev ? ev.met : true;
              return (
                <button
                  key={tier}
                  type="button"
                  data-testid={`proc-tier-${tier}`}
                  disabled={!unlocked}
                  onClick={() => onSetProcurement(tier)}
                  className={`w-full text-left p-3 border text-xs transition-colors space-y-2 ${
                    active
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[var(--accent-champagne)] cursor-pointer'
                      : unlocked
                        ? 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] cursor-pointer'
                        : 'border-[var(--border-subtle)] opacity-70 text-[var(--text-muted)] cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between font-medium">
                      <span>{cfg.label}</span>
                      {!unlocked && <span className="text-[11px] text-[var(--text-muted)]">Locked</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{cfg.description}</p>
                  </div>
                  {!unlocked && ev && (
                    <div className="pt-2 border-t border-[var(--border-subtle)]">
                      <RequirementList evaluation={ev} compact />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Workforce Staffing */}
        <div className="bg-[var(--bg-surface)] bv-panel border border-[var(--border-subtle)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
            <Users className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Workforce Allocation</span>
          </div>
          <div className="space-y-2">
            {(Object.keys(STAFFING_LEVELS) as StaffingLevel[]).map((lvl) => {
              const cfg = STAFFING_LEVELS[lvl];
              const active = state.management.staffingLevel === lvl;
              const ev = f.staffingEvals[lvl];
              const unlocked = ev ? ev.met : true;
              return (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`staff-level-${lvl}`}
                  disabled={!unlocked}
                  onClick={() => onSetStaffing(lvl)}
                  className={`w-full text-left p-3 border text-xs transition-colors space-y-2 ${
                    active
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[var(--accent-champagne)] cursor-pointer'
                      : unlocked
                        ? 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] cursor-pointer'
                        : 'border-[var(--border-subtle)] opacity-70 text-[var(--text-muted)] cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between font-medium">
                      <span>{cfg.label}</span>
                      {!unlocked && <span className="text-[11px] text-[var(--text-muted)]">Locked</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{cfg.description}</p>
                  </div>
                  {!unlocked && ev && (
                    <div className="pt-2 border-t border-[var(--border-subtle)]">
                      <RequirementList evaluation={ev} compact />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Marketing Budget */}
        <div className="bg-[var(--bg-surface)] bv-panel border border-[var(--border-subtle)] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
            <Megaphone className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Marketing & Demand</span>
          </div>
          <div className="space-y-2">
            {(Object.keys(MARKETING_TIERS) as MarketingTier[]).map((tier) => {
              const cfg = MARKETING_TIERS[tier];
              const active = state.management.marketingTier === tier;
              const ev = f.marketingEvals[tier];
              const unlocked = ev ? ev.met : true;
              return (
                <button
                  key={tier}
                  type="button"
                  data-testid={`mkt-tier-${tier}`}
                  disabled={!unlocked}
                  onClick={() => onSetMarketing(tier)}
                  className={`w-full text-left p-3 border text-xs transition-colors space-y-2 ${
                    active
                      ? 'border-[#D4AF37] bg-[#D4AF37]/10 text-[var(--accent-champagne)] cursor-pointer'
                      : unlocked
                        ? 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] cursor-pointer'
                        : 'border-[var(--border-subtle)] opacity-70 text-[var(--text-muted)] cursor-not-allowed'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between font-medium">
                      <span>{cfg.label}</span>
                      {!unlocked && <span className="text-[11px] text-[var(--text-muted)]">Locked</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{cfg.description}</p>
                  </div>
                  {!unlocked && ev && (
                    <div className="pt-2 border-t border-[var(--border-subtle)]">
                      <RequirementList evaluation={ev} compact />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* TAB 4: Corporate Holding Consolidation & Mergers */}
      {opsTab === 'holdings' && (
      <section id="ops-merger" className="rounded-lg bg-[var(--bg-surface)] bv-panel border border-[var(--border-subtle)] p-4 space-y-3 scroll-mt-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2
              className="text-lg font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Holding Structure & Sector Mergers
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Consolidate any sector meeting holding criteria (2+ distinct companies, industry Lv 5+,
              profitable operations) into a subsidiary (+18% Revenue, -8% Expenses).
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-[var(--accent-gold-bright)]">
            {state.management.subsidiaryCount} / 10 consolidated
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SECTORS.map((sec) => {
            const sm = economy.sectors[sec.id];
            const cost = getCatalogInvestmentPrice('HOLDING_SECTOR_MERGER', sec.id, getHoldingMergerCost(sec.id, state.management.mergedSectors.length));
            const ev = f.holdingMergerEvals[sec.id];
            const reqsMet = ev ? ev.met : true;
            const canMerge = !sm.isMerged && reqsMet && gte(state.cash, cost);
            return (
              <div
                key={sec.id}
                className={`p-3.5 border text-xs flex flex-col justify-between gap-3 ${
                  sm.isMerged ? 'border-[#D4AF37]/40 bg-[#D4AF37]/5' : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-[var(--text-primary)] truncate">{sec.shortName}</div>
                    <div className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums shrink-0">
                      {sm.ownedCompanies} cos · Lv {sm.industryLevel}
                    </div>
                  </div>
                  {!sm.isMerged && !reqsMet && ev && (
                    <div className="pt-2 border-t border-[var(--border-subtle)]">
                      <RequirementList evaluation={ev} compact />
                    </div>
                  )}
                </div>
                {sm.isMerged ? (
                  <span className="inline-flex items-center gap-1 text-[var(--accent-gold)] font-medium">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Subsidiary
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid={`merge-holding-${sec.id}`}
                    disabled={!canMerge}
                    onClick={() => onMergeSector(sec.id)}
                    className={`w-full py-1.5 text-[11px] font-semibold font-mono tabular-nums transition-colors ${
                      canMerge
                        ? 'bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] cursor-pointer'
                        : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                    }`}
                  >
                    {reqsMet ? `Merge ${formatMoney(cost, state.settings)}` : 'Prerequisites Locked'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
      )}

      <IvxAiContextPanel
        open={evidenceOpen}
        context={aiContext}
        onClose={() => setEvidenceOpen(false)}
        onNavigate={onNavigate}
      />
    </div>
  );
}
