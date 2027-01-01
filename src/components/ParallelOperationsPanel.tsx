import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Cpu,
  ExternalLink,
  Layers,
  LockKeyhole,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { gt, gte, ZERO } from '../engine/bigNum';
import {
  CORPORATE_REVENUE_GROUPS,
  evaluateCorporateRevenueGroups,
  getCorporateRevenueGroup,
  type CorporateRevenueGroupTier,
  type GroupActivationStatus,
} from '../engine/corporateRevenueCatalog';
import { BUSINESS_MAP } from '../engine/data/industries';
import {
  PARALLEL_OPERATIONS_HOLDING_BASE_SLOTS,
  PARALLEL_OPERATIONS_HOLDING_MAX_REVENUE_SHARE,
  PARALLEL_OPERATIONS_MAX_REVENUE_SHARE,
  PARALLEL_OPERATIONS_MAX_STREAMS,
  PARALLEL_OPERATIONS_MAX_STREAMS_PER_BUSINESS,
  PARALLEL_REVENUE_MODEL_TERMS,
  PLAYER_HOLDING_ENTITY_ID,
  computeParallelOperationsSummary,
  getParallelBusinessExposure,
  getParallelOperationsCapacity,
  getParallelStreamRunRate,
  getStreamBreakEvenPct,
  getStreamNetProfitInclLaunch,
  isHoldingFoundationTarget,
  previewParallelStreamLaunch,
} from '../engine/parallelOperations';
import { hasCorporateRevenueEngine } from '../engine/shop';
import type {
  EconomicSummary,
  GameState,
  NavTab,
  ParallelRevenueModel,
  ParallelRevenueStreamStatus,
} from '../engine/types';
import { formatMoney, formatMoneyAligned } from '../utils/format';

interface ParallelOperationsPanelProps {
  state: GameState;
  economy: EconomicSummary;
  onLaunch: (businessId: string, model: ParallelRevenueModel) => void;
  onSetStatus: (streamId: string, status: Exclude<ParallelRevenueStreamStatus, 'COMPLETED'>) => void;
  onBulkSetStatus?: (status: 'PAUSED' | 'ACTIVE') => void;
  onPruneClosed?: () => void;
  onToggleAutonomous?: (enabled: boolean) => void;
  onScanPortfolio?: () => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenShop?: () => void;
}

type StreamFilter = 'active' | 'paused' | 'closed' | 'all';
type GroupFilter = 'ALL' | CorporateRevenueGroupTier;

const MODEL_DETAILS: Record<ParallelRevenueModel, { label: string; summary: string }> = {
  SERVICE_CONTRACT: { label: 'Service contract', summary: 'Recurring managed-service revenue' },
  DISTRIBUTION_PARTNERSHIP: { label: 'Distribution partnership', summary: 'Partner-led market reach and distribution' },
  ASSET_LEASING: { label: 'Asset leasing', summary: 'Lease productive assets for recurring income' },
  IP_LICENSING: { label: 'IP licensing', summary: 'Monetize completed research and intellectual property' },
};

const MODEL_ORDER: ParallelRevenueModel[] = [
  'SERVICE_CONTRACT',
  'DISTRIBUTION_PARTNERSHIP',
  'ASSET_LEASING',
  'IP_LICENSING',
];

const PAGE_SIZE = 12;

const resolveBusinessName = (id: string) =>
  isHoldingFoundationTarget(id)
    ? 'Sovereign Holding Base (Pre-Company Stage)'
    : BUSINESS_MAP[id]?.name ?? id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const remainingTerm = (expiresAt: number, now: number) => {
  const seconds = Math.max(0, expiresAt - now);
  if (seconds <= 0) return 'Term ended';
  const days = Math.ceil(seconds / 86_400);
  return `${days} day${days === 1 ? '' : 's'} left`;
};

const formatDurationShort = (seconds: number | null) => {
  if (seconds === null || !Number.isFinite(seconds)) return 'N/A';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  if (seconds < 3_600) return `${(seconds / 60).toFixed(1)}m`;
  if (seconds < 86_400) return `${(seconds / 3_600).toFixed(1)}h`;
  return `${(seconds / 86_400).toFixed(1)}d`;
};

function StatusBadge({ status }: { status: ParallelRevenueStreamStatus }) {
  const styles: Record<ParallelRevenueStreamStatus, string> = {
    ACTIVE: 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875]',
    PAUSED: 'border-[#735D24] bg-[#1C1C1E] text-[#A88932]',
    COMPLETED: 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-muted)]',
    CANCELLED: 'border-[#FFFFFF]/45 bg-[#1C1C1E] text-[#FFFFFF]',
  };
  return (
    <span
      className={`inline-flex items-center border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${styles[status]}`}
    >
      {status}
    </span>
  );
}

function GroupStatusBadge({ status }: { status: GroupActivationStatus }) {
  const map: Record<GroupActivationStatus, { label: string; cls: string }> = {
    ACTIVE: { label: 'ACTIVE', cls: 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875]' },
    ELIGIBLE: { label: 'READY', cls: 'border-[#D4AF37]/35 bg-[#1C1C1E] text-[#FFFFFF]' },
    REQUIRES_BUSINESS: { label: 'SECTOR STAGE', cls: 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)]' },
    REQUIRES_RESEARCH: { label: 'NEEDS R&D', cls: 'border-[#735D24] bg-[#1C1C1E] text-[#A88932]' },
    REGULATORY_HOLD: { label: 'REGULATORY HOLD', cls: 'border-[#FFFFFF]/50 bg-[#1C1C1E] text-[#FFFFFF]' },
    CAPACITY_FULL: { label: 'AT CAPACITY', cls: 'border-[#735D24] bg-[#1C1C1E] text-[#E8C875]' },
    LOCKED: { label: 'LOCKED', cls: 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)]' },
  };
  const cfg = map[status];
  return (
    <span className={`inline-flex items-center border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}

export function ParallelOperationsPanel({
  state,
  economy,
  onLaunch,
  onSetStatus,
  onBulkSetStatus,
  onPruneClosed,
  onToggleAutonomous,
  onScanPortfolio,
  onNavigate,
  onOpenShop,
}: ParallelOperationsPanelProps) {
  const [requestedBusinessId, setRequestedBusinessId] = useState('');
  const [selectedModel, setSelectedModel] = useState<ParallelRevenueModel>('SERVICE_CONTRACT');
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('active');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  const entitled = hasCorporateRevenueEngine(state);
  const operations = state.parallelOperations;
  const streams = operations?.streams ?? [];
  const capacity = getParallelOperationsCapacity(state);
  const summary = useMemo(() => computeParallelOperationsSummary(state, economy), [state, economy]);
  const evaluatedGroups = useMemo(
    () => evaluateCorporateRevenueGroups(state, economy, entitled),
    [state, economy, entitled]
  );
  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const money = (value: Parameters<typeof formatMoney>[0]) => formatMoney(value, state.settings);
  const moneySigned = (value: Parameters<typeof formatMoneyAligned>[0]) => formatMoneyAligned(value, state.settings);

  const isAutonomous = operations?.autonomousEnabled === true;
  const lastScanAgo =
    operations?.lastScanWorldSeconds !== undefined
      ? formatDurationShort(Math.max(0, now - operations.lastScanWorldSeconds))
      : 'Pending';

  const ownedBusinesses = Object.entries(state.businesses).filter(([, b]) => b.owned > 0);
  const profitableBusinesses = ownedBusinesses
    .filter(([businessId]) => {
      const metrics = economy.businesses[businessId];
      return !!metrics && gt(metrics.revenuePerSec, ZERO) && gt(metrics.netIncomePerSec, ZERO);
    })
    .sort(([left], [right]) => resolveBusinessName(left).localeCompare(resolveBusinessName(right)));
  const launchTargetIds = [PLAYER_HOLDING_ENTITY_ID, ...profitableBusinesses.map(([id]) => id)];
  const ineligibleOwnedCount = Math.max(0, ownedBusinesses.length - profitableBusinesses.length);

  const selectedBusinessId = launchTargetIds.includes(requestedBusinessId)
    ? requestedBusinessId
    : launchTargetIds[0];
  const selectedIsHolding = isHoldingFoundationTarget(selectedBusinessId);
  const maxSlotsForTarget = selectedIsHolding
    ? PARALLEL_OPERATIONS_HOLDING_BASE_SLOTS
    : PARALLEL_OPERATIONS_MAX_STREAMS_PER_BUSINESS;
  const maxShareForTarget = selectedIsHolding
    ? PARALLEL_OPERATIONS_HOLDING_MAX_REVENUE_SHARE
    : PARALLEL_OPERATIONS_MAX_REVENUE_SHARE;

  const terms = PARALLEL_REVENUE_MODEL_TERMS[selectedModel];
  const preview = useMemo(
    () => previewParallelStreamLaunch(state, economy, selectedBusinessId, selectedModel),
    [state, economy, selectedBusinessId, selectedModel]
  );
  const exposure = selectedBusinessId ? getParallelBusinessExposure(state, selectedBusinessId) : null;

  const hasCapacity = capacity.usedSlots < capacity.maximumSlots;
  const selectedBusinessStreams = streams.filter(
    (stream) =>
      stream.businessId === selectedBusinessId &&
      (stream.status === 'ACTIVE' || stream.status === 'PAUSED')
  );
  const duplicateModel = !selectedIsHolding && selectedBusinessStreams.some((stream) => stream.model === selectedModel);
  const wouldExceedShareLimit = (exposure?.usedShare ?? 0) + terms.revenueShare > maxShareForTarget + 1e-9;
  const hasBusinessCapacity = selectedBusinessStreams.length < maxSlotsForTarget;
  const hasArchiveCapacity = streams.length < PARALLEL_OPERATIONS_MAX_STREAMS;
  const archiveNearLimit = streams.length >= Math.floor(PARALLEL_OPERATIONS_MAX_STREAMS * 0.8);
  const hasResearch = !terms.requiresCompletedResearch || (state.research.completedResearch?.length ?? 0) > 0;

  const parentEntity =
    state.corporateRegistry.entities.find((entity) => entity.id === 'player-parent-entity' && entity.isActive) ??
    state.corporateRegistry.entities.find((entity) => entity.isActive);
  const hasUsdFunctionalCurrency = parentEntity?.functionalCurrency.toUpperCase() === 'USD';
  const hasLaunchFunds = selectedIsHolding ? gte(state.cash, ZERO) : (gt(preview.launchCost, ZERO) && gte(state.cash, preview.launchCost));

  const canLaunch =
    entitled &&
    !!selectedBusinessId &&
    hasCapacity &&
    hasBusinessCapacity &&
    hasArchiveCapacity &&
    hasResearch &&
    !duplicateModel &&
    !wouldExceedShareLimit &&
    hasUsdFunctionalCurrency &&
    hasLaunchFunds;

  const filteredStreams = useMemo(() => {
    const ordered = [...streams].reverse();
    if (streamFilter === 'active') return ordered.filter((s) => s.status === 'ACTIVE');
    if (streamFilter === 'paused') return ordered.filter((s) => s.status === 'PAUSED');
    if (streamFilter === 'closed') return ordered.filter((s) => s.status === 'COMPLETED' || s.status === 'CANCELLED');
    return ordered;
  }, [streams, streamFilter]);

  const displayedGroups = useMemo(() => {
    if (groupFilter === 'ALL') return evaluatedGroups;
    return evaluatedGroups.filter((entry) => entry.group.tier === groupFilter);
  }, [evaluatedGroups, groupFilter]);

  const displayedStreams = filteredStreams.slice(0, visibleLimit);
  const shareUsedPct = ((exposure?.usedShare ?? 0) / maxShareForTarget) * 100;
  const paybackExceedsTerm = preview.paybackSeconds !== null && preview.paybackSeconds > terms.durationSeconds;

  const filterTabs: Array<{ id: StreamFilter; label: string; count: number }> = [
    { id: 'active', label: 'Active', count: summary.activeCount },
    { id: 'paused', label: 'Paused', count: summary.pausedCount },
    { id: 'closed', label: 'Closed', count: summary.closedCount },
    { id: 'all', label: 'All', count: streams.length },
  ];

  const groupTabs: Array<{ id: GroupFilter; label: string; count: number }> = [
    { id: 'ALL', label: 'All 16 Groups', count: CORPORATE_REVENUE_GROUPS.length },
    { id: 'MAIN', label: 'Main Economic', count: summary.mainGroupsCount },
    { id: 'SPECIAL', label: 'Special Sector Modules', count: summary.specialGroupsCount },
  ];

  return (
    <section
      aria-label="Parallel Business Operations"
      className="relative overflow-hidden border border-[#D4AF37]/30 bg-[var(--bg-surface)] p-4 sm:p-6"
    >
      <div className="relative space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Corporate Revenue &amp; Economics Engine · Complete Edition</span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--accent-champagne)] sm:text-2xl">
              Parallel Business Operations
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
              Works immediately upon purchase — even with 0 companies — via your Sovereign Holding Base, and expands automatically as you found companies across 16 revenue groups.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-champagne)]">
              <Layers className="h-3.5 w-3.5 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              {entitled ? `${summary.activeGroupCount}/${summary.totalGroupsCount} Active` : '16 Groups · 1 License'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                entitled
                  ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875]'
                  : 'border-[#735D24] bg-[#1C1C1E] text-[#A88932]'
              }`}
            >
              {entitled ? <ShieldCheck className="h-3.5 w-3.5" /> : <LockKeyhole className="h-3.5 w-3.5" />}
              {entitled ? '100% Integrated' : 'Purchase required'}
            </span>
          </div>
        </header>

        {!entitled ? (
          <div className="space-y-4 border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-3 min-w-0">
                <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-gold-bright)]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-[var(--accent-champagne)]">
                    Corporate Revenue &amp; Economics Engine — Complete Edition
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Unlock all 16 revenue groups (6 main + 10 special sector modules including Restaurant &amp; Entertainment/Gaming) once from the Shop via Personal Savings. Zero DLCs, zero per-group charges, and autonomous portfolio activation once purchased.
                  </p>
                </div>
              </div>
              {(onOpenShop || onNavigate) && (
                <button
                  type="button"
                  onClick={() => (onOpenShop ? onOpenShop() : onNavigate?.('shop'))}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-2 bg-[#D4AF37] px-4 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Open in Shop</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-secondary)] sm:grid-cols-4">
              <div><strong className="text-[var(--accent-champagne)]">16 Groups</strong> · 6 main + 10 sector</div>
              <div><strong className="text-[var(--accent-champagne)]">Restaurant &amp; Gaming</strong> · Included</div>
              <div><strong className="text-[var(--accent-champagne)]">Autonomous</strong> · Zero manual grind</div>
              <div><strong className="text-[var(--accent-champagne)]">4-Bucket Ledger</strong> · Offline-first</div>
            </div>
          </div>
        ) : (
          <>
            {/* Autonomous Engine Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] px-4 py-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Cpu className={`mt-0.5 h-4 w-4 shrink-0 ${isAutonomous ? 'text-[#E8C875]' : 'text-[#A88932]'}`} aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold text-[var(--accent-champagne)]">
                    Autonomous Portfolio Engine: {isAutonomous ? 'ACTIVE' : 'PAUSED'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Scans owned businesses, cash reserves (3x launch buffer), capacity &amp; regulation · Last scan: <span className="font-mono text-[var(--accent-gold-bright)]">{lastScanAgo}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onScanPortfolio && (
                  <button
                    type="button"
                    onClick={onScanPortfolio}
                    className="inline-flex h-9 items-center gap-1.5 border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/25 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan &amp; Activate</span>
                  </button>
                )}
                {onToggleAutonomous && (
                  <button
                    type="button"
                    onClick={() => onToggleAutonomous(!isAutonomous)}
                    className={`inline-flex h-9 items-center gap-1.5 border px-3 text-[11px] font-semibold cursor-pointer transition-colors ${
                      isAutonomous
                        ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875] hover:bg-[#D4AF37]/20'
                        : 'border-[#735D24] bg-[#1C1C1E] text-[#A88932] hover:bg-[#27272A]'
                    }`}
                  >
                    {isAutonomous ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isAutonomous ? 'Pause Autonomous' : 'Enable Autonomous'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Live Telemetry Strip */}
            <div className="grid grid-cols-2 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] lg:grid-cols-4">
              <div className="bg-[var(--bg-elevated)] p-3.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Active / paused slots</p>
                <p className="mt-1.5 font-mono tabular-nums text-lg font-semibold text-[var(--accent-champagne)]">
                  {capacity.usedSlots}
                  <span className="text-sm text-[var(--text-muted)]"> / {capacity.maximumSlots}</span>
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  {summary.activeCount} active · {summary.pausedCount} paused
                </p>
              </div>
              <div className="bg-[var(--bg-elevated)] p-3.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Live net run-rate</p>
                <p
                  className={`mt-1.5 truncate font-mono tabular-nums text-lg font-semibold ${
                    gt(summary.liveNetIncomePerSec, ZERO) ? 'text-[#E8C875]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {moneySigned(summary.liveNetIncomePerSec)}/s
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                  Rev {money(summary.liveRevenuePerSec)}/s · Cost {money(summary.liveOperatingCostPerSec)}/s
                </p>
              </div>
              <div className="bg-[var(--bg-elevated)] p-3.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Cumulative revenue</p>
                <p className="mt-1.5 truncate font-mono tabular-nums text-lg font-semibold text-[#E8C875]">
                  {money(operations?.totalRevenue ?? ZERO)}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                  Op {money(summary.totalOperatingRevenue)} · Non-Op {money(summary.totalNonOperatingRevenue)}
                </p>
              </div>
              <div className="bg-[var(--bg-elevated)] p-3.5">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Net result (incl. launch)</p>
                <p
                  className={`mt-1.5 truncate font-mono tabular-nums text-lg font-semibold ${
                    summary.reconciledNetProfitInclLaunch.m < 0 ? 'text-[#A88932]' : 'text-[#E8C875]'
                  }`}
                >
                  {moneySigned(summary.reconciledNetProfitInclLaunch)}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                  Launch {money(operations?.totalLaunchCost ?? ZERO)} · FinEx {money(summary.totalFinancialCost)}
                </p>
              </div>
            </div>

            {/* 4-Bucket Accounting Separation Strip */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                  Accounting Separation (4 Canonical Ledger Buckets)
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  Personal Savings &amp; Corporate Cash strictly segregated · Zero double counting
                </span>
              </div>
              <div className="grid grid-cols-2 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] lg:grid-cols-4">
                <div className="bg-[var(--bg-surface)] p-2.5">
                  <p className="text-[10px] text-[var(--text-muted)]">1. Operating Revenue</p>
                  <p className="mt-1 truncate font-mono text-sm font-semibold text-[#E8C875]">
                    {money(summary.totalOperatingRevenue)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    +{money(summary.liveOperatingRevenuePerSec)}/s · REVENUE.PARALLEL_OPERATIONS
                  </p>
                </div>
                <div className="bg-[var(--bg-surface)] p-2.5">
                  <p className="text-[10px] text-[var(--text-muted)]">2. Non-Operating Revenue</p>
                  <p className="mt-1 truncate font-mono text-sm font-semibold text-[#FFFFFF]">
                    {money(summary.totalNonOperatingRevenue)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    +{money(summary.liveNonOperatingRevenuePerSec)}/s · REVENUE.NON_OPERATING
                  </p>
                </div>
                <div className="bg-[var(--bg-surface)] p-2.5">
                  <p className="text-[10px] text-[var(--text-muted)]">3. Operating Expenses</p>
                  <p className="mt-1 truncate font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {money(summary.totalOperatingCost)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    -{money(summary.liveOperatingCostPerSec)}/s · EXPENSE.OPERATING
                  </p>
                </div>
                <div className="bg-[var(--bg-surface)] p-2.5">
                  <p className="text-[10px] text-[var(--text-muted)]">4. Financial Expenses</p>
                  <p className="mt-1 truncate font-mono text-sm font-semibold text-[#A88932]">
                    {money(summary.totalFinancialCost)}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    -{money(summary.liveFinancialCostPerSec)}/s · EXPENSE.FINANCIAL
                  </p>
                </div>
              </div>
            </div>

            {/* 16 Integrated Revenue Source Groups Matrix */}
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">
                    16 Integrated Revenue Source Groups
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    6 main economic groups + 10 special sector modules unlocked permanently under one license — no DLC or extra charges.
                  </p>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Filter revenue groups">
                  {groupTabs.map((tab) => {
                    const active = groupFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setGroupFilter(tab.id)}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[10px] opacity-75">{tab.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                {displayedGroups.map(({ group, status, activeStreamCount, matchingBusinessIds, blockedReason }) => (
                  <article
                    key={group.id}
                    className={`border p-3 space-y-2 transition-colors ${
                      status === 'ACTIVE'
                        ? 'border-[#D4AF37]/50 bg-[#D4AF37]/[0.06]'
                        : status === 'ELIGIBLE'
                          ? 'border-[#D4AF37]/35 bg-[var(--bg-surface)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono text-[var(--accent-gold-bright)]">
                          <span className="border border-[#D4AF37]/35 px-1 py-0.2">{group.code}</span>
                          <span className="truncate font-sans uppercase tracking-[0.08em] text-[var(--text-muted)]">
                            {group.category}
                          </span>
                        </div>
                        <h4 className="mt-1 text-xs font-semibold text-[var(--accent-champagne)] truncate">{group.name}</h4>
                      </div>
                      <GroupStatusBadge status={status} />
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{group.description}</p>
                    <div className="flex flex-wrap gap-1">
                      {group.subModules.map((subModule) => (
                        <span
                          key={subModule}
                          className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] text-[var(--text-secondary)]"
                        >
                          {subModule}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[10px]">
                      <span className={group.accountingBucket === 'NON_OPERATING' ? 'text-[#A1A1AA]' : 'text-[#E8C875]'}>
                        {group.accountingBucket === 'NON_OPERATING' ? 'Non-Operating Rev' : 'Operating Rev'}
                      </span>
                      <span className="text-[var(--text-muted)] truncate">
                        {status === 'ACTIVE' ? (
                          <span className="inline-flex items-center gap-1 text-[#E8C875]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {activeStreamCount} active · {matchingBusinessIds.length} match
                          </span>
                        ) : status === 'ELIGIBLE' ? (
                          `${matchingBusinessIds.length} eligible business${matchingBusinessIds.length > 1 ? 'es' : ''}`
                        ) : (
                          blockedReason ?? 'Awaiting eligibility'
                        )}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {archiveNearLimit && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border border-[#735D24] bg-[#1C1C1E] px-3.5 py-2.5 text-xs text-[#E8C875]"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Stream archive is at {summary.archiveUsed}/{summary.archiveMax}. Prune closed streams to keep launching new contracts.
                </span>
                {onPruneClosed && summary.closedCount > 0 && (
                  <button
                    type="button"
                    onClick={onPruneClosed}
                    className="border border-[#D4AF37] px-2.5 py-1 text-[11px] font-medium text-[#E8C875] hover:bg-[#D4AF37]/15 cursor-pointer"
                  >
                    Prune {summary.closedCount} closed
                  </button>
                )}
              </div>
            )}

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              {/* Launch Stream Calculator (Optional Manual Override) */}
              <div className="border border-[#D4AF37]/25 bg-[var(--bg-inset)] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">Manual agreement override</h3>
                  <span className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Optional custom launch</span>
                </div>

                <label className="block">
                  <span className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    <span>Active revenue entity</span>
                    {exposure && (
                      <span className="font-mono text-[var(--accent-gold-bright)]">
                        {exposure.usedSlots}/{maxSlotsForTarget} slots · {(exposure.usedShare * 100).toFixed(1)}%/{Math.round(maxShareForTarget * 100)}%
                      </span>
                    )}
                  </span>
                  <select
                    value={selectedBusinessId}
                    onChange={(event) => setRequestedBusinessId(event.target.value)}
                    className="w-full border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none transition focus:border-[#D4AF37]/60"
                  >
                    {launchTargetIds.map((businessId) => (
                      <option key={businessId} value={businessId}>
                        {resolveBusinessName(businessId)}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedBusinessId && exposure && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden bg-[var(--border-subtle)]">
                      <div
                        className="h-full w-full origin-left bg-gradient-to-r from-[#A88932] to-[#E8C875] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, shareUsedPct / 100))})` }}
                      />
                    </div>
                    {ineligibleOwnedCount > 0 && (
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {ineligibleOwnedCount} owned business{ineligibleOwnedCount > 1 ? 'es' : ''} excluded (zero revenue or operating loss).
                      </p>
                    )}
                  </div>
                )}

                {/* Commercial model selector cards */}
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    Commercial model
                  </span>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {MODEL_ORDER.map((model) => {
                      const t = PARALLEL_REVENUE_MODEL_TERMS[model];
                      const active = selectedModel === model;
                      const margin = Math.round((1 - t.operatingCostShare) * 100);
                      const lockedByResearch = !!t.requiresCompletedResearch && (state.research.completedResearch?.length ?? 0) < 1;
                      return (
                        <button
                          key={model}
                          type="button"
                          onClick={() => setSelectedModel(model)}
                          className={`border p-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-[#D4AF37] bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold truncate">{MODEL_DETAILS[model].label}</span>
                            {lockedByResearch && <LockKeyhole className="h-3 w-3 shrink-0 text-[#A88932]" aria-hidden="true" />}
                          </div>
                          <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                            {(t.revenueShare * 100).toFixed(0)}% rev · {margin}% margin · {Math.round(t.durationSeconds / 86_400)}d
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {MODEL_DETAILS[selectedModel].summary} · Bucket: <strong className="text-[var(--text-secondary)]">{preview.accountingBucket === 'NON_OPERATING' ? 'Non-Operating Revenue' : 'Operating Revenue'}</strong>.
                  </p>
                </div>

                {/* Projected Economics Preview */}
                <div className="grid grid-cols-3 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] text-xs">
                  <div className="bg-[var(--bg-surface)] p-2.5">
                    <p className="text-[10px] text-[var(--text-muted)]">Est. net / s</p>
                    <p className="mt-0.5 truncate font-mono font-semibold text-[#E8C875]">
                      {moneySigned(preview.estimatedNetPerSec)}
                    </p>
                  </div>
                  <div className="bg-[var(--bg-surface)] p-2.5">
                    <p className="text-[10px] text-[var(--text-muted)]">Payback</p>
                    <p
                      className={`mt-0.5 font-mono font-semibold ${
                        paybackExceedsTerm ? 'text-[#FFFFFF]' : 'text-[var(--accent-champagne)]'
                      }`}
                    >
                      {formatDurationShort(preview.paybackSeconds)}
                    </p>
                  </div>
                  <div className="bg-[var(--bg-surface)] p-2.5">
                    <p className="text-[10px] text-[var(--text-muted)]">Term net</p>
                    <p
                      className={`mt-0.5 truncate font-mono font-semibold ${
                        preview.termNetPositive ? 'text-[#E8C875]' : 'text-[#A88932]'
                      }`}
                    >
                      {moneySigned(preview.projectedTermNetInclLaunch)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Corporate launch cost</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--accent-gold-bright)]">{money(preview.launchCost)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Corporate cash</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">{money(state.cash)}</p>
                  </div>
                </div>

                {selectedBusinessId && !preview.termNetPositive && (
                  <p className="flex items-start gap-1.5 text-[11px] text-[#E8C875]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    At current business output, this contract would not recover its launch cost before expiring. Upgrade or scale the business first.
                  </p>
                )}

                {!hasCapacity && (
                  <p className="text-xs text-[#E8C875]">Portfolio capacity is full. Acquire another eligible business or cancel an existing stream.</p>
                )}
                {!!selectedBusinessId && !hasBusinessCapacity && (
                  <p className="text-xs text-[#E8C875]">This entity already uses all {maxSlotsForTarget} parallel-operation slots.</p>
                )}
                {!hasArchiveCapacity && (
                  <p className="text-xs text-[#E8C875]">Stream archive limit reached ({summary.archiveMax}). Prune closed streams to launch more.</p>
                )}
                {!!selectedBusinessId && duplicateModel && (
                  <p className="text-xs text-[#E8C875]">This business already has an active or paused stream using this model.</p>
                )}
                {!!selectedBusinessId && wouldExceedShareLimit && (
                  <p className="text-xs text-[#E8C875]">Launching this model would exceed the {Math.round(maxShareForTarget * 100)}% combined revenue-share ceiling for this entity.</p>
                )}
                {!hasResearch && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#E8C875]">
                    <span>IP licensing requires at least one completed research project.</span>
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('research')}
                        className="text-[var(--accent-gold-bright)] underline underline-offset-2 hover:text-[var(--accent-champagne)] cursor-pointer"
                      >
                        Open Research
                      </button>
                    )}
                  </div>
                )}
                {!!selectedBusinessId && !hasUsdFunctionalCurrency && (
                  <p className="text-xs text-[#E8C875]">Parallel Operations requires an active parent entity with USD functional currency.</p>
                )}
                {!!selectedBusinessId && !hasLaunchFunds && (
                  <p className="text-xs text-[#E8C875]">Corporate Cash is below the required launch cost.</p>
                )}

                <button
                  type="button"
                  disabled={!canLaunch}
                  onClick={() => onLaunch(selectedBusinessId, selectedModel)}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 bg-[#D4AF37] px-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#000000] transition hover:bg-[#E8C875] disabled:cursor-not-allowed disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-muted)] disabled:border disabled:border-[var(--border-subtle)] cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Launch stream</span>
                </button>
                <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
                  Manual launch is optional: autonomous mode continuously launches and optimizes eligible contracts without manual intervention.
                </p>
              </div>

              {/* Stream Register */}
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">Revenue stream register</h3>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Archive {summary.archiveUsed}/{summary.archiveMax} recorded
                    </p>
                  </div>
                  {streams.length > 0 && (onBulkSetStatus || onPruneClosed) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onBulkSetStatus && summary.activeCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onBulkSetStatus('PAUSED')}
                          className="inline-flex items-center gap-1 border border-[var(--border-default)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[#D4AF37]/50 hover:text-[var(--accent-champagne)] cursor-pointer"
                        >
                          <Pause className="h-3 w-3" aria-hidden="true" />
                          <span>Pause all</span>
                        </button>
                      )}
                      {onBulkSetStatus && summary.pausedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onBulkSetStatus('ACTIVE')}
                          className="inline-flex items-center gap-1 border border-[var(--border-default)] px-2.5 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[#D4AF37]/50 hover:text-[var(--accent-champagne)] cursor-pointer"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>Resume eligible</span>
                        </button>
                      )}
                      {onPruneClosed && summary.closedCount > 0 && (
                        <button
                          type="button"
                          onClick={onPruneClosed}
                          className="inline-flex items-center gap-1 border border-[#735D24] px-2.5 py-1 text-[10px] font-medium text-[#E8C875] hover:bg-[#D4AF37]/10 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Prune closed ({summary.closedCount})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Filter tabs covering every stream without silent truncation */}
                <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] pb-2" role="tablist" aria-label="Filter revenue streams">
                  {filterTabs.map((tab) => {
                    const active = streamFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setStreamFilter(tab.id);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                            : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span className="font-mono text-[10px] opacity-75">{tab.count}</span>
                      </button>
                    );
                  })}
                </div>

                {displayedStreams.length === 0 ? (
                  <div className="flex min-h-40 flex-col items-center justify-center border border-dashed border-[var(--border-default)] px-5 text-center">
                    <Activity className="h-6 w-6 text-[var(--text-muted)]" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
                      {streams.length === 0 ? 'No revenue streams yet' : `No ${streamFilter} streams`}
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                      {streams.length === 0
                        ? 'Own at least one profitable business with 3x launch reserve for autonomous activation, or launch manually.'
                        : 'Switch filter tabs above to inspect other revenue agreements.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {displayedStreams.map((stream) => {
                      const canManage = stream.status === 'ACTIVE' || stream.status === 'PAUSED';
                      const runRate = getParallelStreamRunRate(state, economy, stream);
                      const netInclLaunch = getStreamNetProfitInclLaunch(stream);
                      const breakEvenPct = getStreamBreakEvenPct(stream);
                      const confirmingCancel = confirmCancelId === stream.id;
                      const groupDef = getCorporateRevenueGroup(stream.groupId);
                      const bucket = stream.accountingBucket ?? groupDef?.accountingBucket ?? 'OPERATING';
                      return (
                        <article
                          key={stream.id}
                          className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-semibold text-[var(--accent-champagne)]">
                                  {groupDef ? groupDef.name : MODEL_DETAILS[stream.model].label}
                                </p>
                                {stream.autonomous && (
                                  <span className="border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-gold-bright)]">
                                    Auto
                                  </span>
                                )}
                                <span
                                  className={`border px-1.5 py-0.5 text-[9px] uppercase tracking-wider ${
                                    bucket === 'NON_OPERATING'
                                      ? 'border-[#3F3F46] bg-[#1C1C1E] text-[#A1A1AA]'
                                      : 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E8C875]'
                                  }`}
                                >
                                  {bucket === 'NON_OPERATING' ? 'Non-Op' : 'Operating'}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                                {resolveBusinessName(stream.businessId)} · {MODEL_DETAILS[stream.model].label}
                                {stream.status === 'ACTIVE' && (
                                  <span className="ml-2 font-mono normal-case text-[#E8C875]">
                                    {moneySigned(runRate.netIncomePerSec)}/s
                                  </span>
                                )}
                              </p>
                            </div>
                            <StatusBadge status={stream.status} />
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div>
                              <p className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Revenue</p>
                              <p className="mt-0.5 truncate font-mono font-semibold text-[#E8C875]">
                                {money(stream.cumulativeRevenue)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">OpEx / FinEx</p>
                              <p className="mt-0.5 truncate font-mono text-[var(--text-primary)]">
                                {money(stream.cumulativeOperatingCost)}
                                {gt(stream.cumulativeFinancialCost ?? ZERO, ZERO) && (
                                  <span className="text-[#A88932]"> / {money(stream.cumulativeFinancialCost ?? ZERO)}</span>
                                )}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Launch</p>
                              <p className="mt-0.5 truncate font-mono text-[var(--text-secondary)]">
                                {money(stream.launchCost)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Net (incl. launch)</p>
                              <p
                                className={`mt-0.5 truncate font-mono font-semibold ${
                                  netInclLaunch.m >= 0 ? 'text-[#E8C875]' : 'text-[#A88932]'
                                }`}
                              >
                                {moneySigned(netInclLaunch)}
                              </p>
                            </div>
                          </div>

                          {/* Launch recovery / break-even progress */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                              <span>Launch recovery</span>
                              <span className="font-mono text-[var(--text-secondary)]">
                                {breakEvenPct >= 100 ? 'Break-even reached' : `${breakEvenPct.toFixed(1)}%`}
                              </span>
                            </div>
                            <div className="h-1 w-full overflow-hidden bg-[var(--border-subtle)]">
                              <div
                                className={`h-full w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                  breakEvenPct >= 100 ? 'bg-[#E8C875]' : 'bg-[#D4AF37]'
                                }`}
                                style={{ transform: `scaleX(${Math.max(0, Math.min(1, breakEvenPct / 100))})` }}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                            <span className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                              <Clock3 className="h-3 w-3" aria-hidden="true" />
                              {remainingTerm(stream.expiresAtWorldSeconds, now)}
                            </span>
                            {canManage && (
                              <div className="flex items-center gap-1.5">
                                {!confirmingCancel ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSetStatus(stream.id, stream.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')
                                      }
                                      className="inline-flex items-center gap-1 border border-[var(--border-default)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-[#D4AF37]/50 hover:text-[var(--accent-champagne)] cursor-pointer"
                                      aria-label={stream.status === 'ACTIVE' ? 'Pause stream' : 'Resume stream'}
                                    >
                                      {stream.status === 'ACTIVE' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                                      {stream.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(stream.id)}
                                      className="inline-flex items-center gap-1 border border-[#3F3F46] bg-[#1C1C1E] px-2.5 py-1 text-[10px] font-semibold text-[#A1A1AA] transition hover:border-[#FFFFFF]/60 hover:text-[#FFFFFF] cursor-pointer"
                                      aria-label="Cancel stream"
                                    >
                                      <XCircle className="h-3 w-3" />
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(null)}
                                      className="border border-[var(--border-default)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                    >
                                      Keep
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmCancelId(null);
                                        onSetStatus(stream.id, 'CANCELLED');
                                      }}
                                      className="border border-[#FFFFFF]/70 bg-[#27272A] px-2 py-1 text-[10px] font-semibold text-[#FFFFFF] hover:bg-[#3F3F46] cursor-pointer"
                                    >
                                      Confirm cancel
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {filteredStreams.length > displayedStreams.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                    className="w-full border border-[var(--border-default)] py-2 text-[11px] font-medium text-[var(--accent-gold-bright)] hover:border-[#D4AF37]/40 hover:bg-[var(--bg-surface)] cursor-pointer"
                  >
                    Show more ({filteredStreams.length - displayedStreams.length} remaining)
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border-subtle)] pt-3 text-[10px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3 w-3 text-[var(--accent-gold)]" />
            4-bucket corporate ledger
          </span>
          <span>16 groups in 1 license</span>
          <span>4 streams / business max</span>
          <span>40 portfolio slots max</span>
          <span>15% revenue-share ceiling</span>
          <span className="inline-flex items-center gap-1">
            <ArrowUpRight className="h-3 w-3" />
            Offline-first deterministic parity
          </span>
        </footer>
      </div>
    </section>
  );
}
