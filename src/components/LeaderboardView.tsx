import { useEffect, useMemo, useState } from 'react';
import {
  BrainCircuit,
  CloudOff,
  Crown,
  Database,
  Factory,
  Globe,
  History,
  Landmark,
  Layers,
  Medal,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  Users,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';
import type { EconomicSummary, GameState } from '../engine/types';
import {
  buildLeaderboardEntries,
  getPlayerEmpireScore,
  getRivalEmpireScore,
  getRivalCompetitiveIntelligence,
  RIVAL_PROFILES,
  type LeaderboardCategory,
  type LocalRivalLeagueState,
} from '../engine/rivalLeague';
import { formatDuration, formatMoney } from '../utils/format';
import { RivalRadarChart } from './visuals/RivalRadarChart';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import { createInitialBankingState } from '../engine/finance/banking';
import { createInitialBpeState } from '../engine/finance/bpeState';
import { computePfmSnapshot } from '../engine/finance/pfm';
import {
  buildUnifiedLeaderboardEntries,
  getUnifiedLeaderboardController,
  type UnifiedEntryProvenance,
  type UnifiedLeaderboardSyncSnapshot,
} from '../lib/unifiedLeaderboard';
import type { LeaderboardSyncStatus } from '../lib/leaderboardContract';
import type { LeaderboardRouteSection } from '../navigation/routes';
import { buildVerifiedAssetEmpireLeaderboardFeed } from '../assetEmpire/leaderboard';
import { AssetEmpireLeaderboardPage } from './assetEmpire/LeaderboardPage';

interface LeaderboardViewProps {
  state: GameState;
  economy: EconomicSummary;
  league: LocalRivalLeagueState;
  activeBoard?: LeaderboardRouteSection;
  onSelectBoard?: (board: LeaderboardRouteSection) => void;
}

type IntelTab = 'radar' | 'activity';
type MobileTab = 'standings' | 'radar' | 'activity';

const CATEGORIES: ReadonlyArray<{
  id: LeaderboardCategory;
  label: string;
  shortLabel: string;
  icon: typeof Trophy;
  description: string;
}> = [
  { id: 'overall', label: 'Overall Company', shortLabel: 'Overall', icon: Trophy, description: 'Combined strength of each empire across all eight dimensions.' },
  { id: 'wealth', label: 'Wealth', shortLabel: 'Wealth', icon: Wallet, description: 'Net equity and financial assets.' },
  { id: 'profitability', label: 'Profitability', shortLabel: 'Profit', icon: TrendingUp, description: 'Sustainable earnings and operating margin.' },
  { id: 'industrial', label: 'Industrial Power', shortLabel: 'Industry', icon: Factory, description: 'Operating units, sectors, branches, and workforce coverage.' },
  { id: 'scale', label: 'Company Scale', shortLabel: 'Scale', icon: Layers, description: 'Capital base, population footprint, and total enterprise units.' },
  { id: 'population', label: 'Population', shortLabel: 'Pop', icon: Users, description: 'Population capacity and active workforce.' },
  { id: 'innovation', label: 'Innovation', shortLabel: 'R&D', icon: BrainCircuit, description: 'Completed R&D technologies, research labs, and lifetime RP.' },
  { id: 'prestige', label: 'Prestige & Legacy', shortLabel: 'Prestige', icon: Sparkles, description: 'Ascension cycles, legacy power, and long-term progression.' },
  { id: 'mastery', label: 'Achievement Mastery', shortLabel: 'Mastery', icon: Medal, description: 'Comparable progress in sector breadth, completed R&D, and ascension milestones.' },
];

const COMPONENTS = [
  { key: 'financial' as const, label: 'Financial' },
  { key: 'profitability' as const, label: 'Profitability' },
  { key: 'operations' as const, label: 'Operations' },
  { key: 'scale' as const, label: 'Scale' },
  { key: 'population' as const, label: 'Population' },
  { key: 'innovation' as const, label: 'Innovation' },
  { key: 'prestige' as const, label: 'Prestige' },
  { key: 'mastery' as const, label: 'Mastery' },
];

const formatScore = (score: number): string =>
  score.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const rankTone = (rank: number): string => {
  if (rank === 1) return 'text-[#E8C875] border-[#D4AF37]/55 bg-[#D4AF37]/12';
  if (rank === 2) return 'text-[#FFFFFF] border-[#A1A1AA]/35 bg-[#1C1C1E]';
  if (rank === 3) return 'text-[#A88932] border-[#735D24]/60 bg-[#D4AF37]/[0.08]';
  return 'text-[var(--text-secondary)] border-[var(--border-subtle)] bg-white/[0.025]';
};

const SYNC_STATUS_META: Record<LeaderboardSyncStatus, { label: string; tone: string }> = {
  LOCAL_LIVE: {
    label: 'Local Live',
    tone: 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success)]',
  },
  AUTH_REQUIRED: {
    label: 'Sign In to Sync',
    tone: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
  QUEUED_OFFLINE: {
    label: 'Queued Offline',
    tone: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
  SUBMITTED: {
    label: 'Submitted · Awaiting Replay',
    tone: 'border-[var(--border-gold)] bg-[var(--status-success-bg)] text-[var(--accent-champagne)]',
  },
  SYNCING: {
    label: 'Auto-Syncing',
    tone: 'border-[var(--border-gold-strong)] bg-[var(--status-success-bg)] text-[var(--accent-champagne)]',
  },
  SYNCED: {
    label: 'Verified Synced',
    tone: 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success)]',
  },
  BACKEND_PENDING: {
    label: 'Global Backend Pending',
    tone: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
  CONFLICT: {
    label: 'Conflict',
    tone: 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
  },
  DEGRADED: {
    label: 'Retrying Automatically',
    tone: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
  STORAGE_ERROR: {
    label: 'Storage Error',
    tone: 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]',
  },
};

const PROVENANCE_META: Record<UnifiedEntryProvenance, { label: string; tone: string }> = {
  'local-live': {
    label: 'Local Live',
    tone: 'border-[var(--border-gold)] bg-[var(--status-success-bg)] text-[var(--accent-gold-bright)]',
  },
  'local-ai': {
    label: 'AI',
    tone: 'border-[var(--border-subtle)] text-[var(--text-muted)]',
  },
  'global-verified': {
    label: 'Global Verified',
    tone: 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success)]',
  },
  'global-cached': {
    label: 'Global Cached',
    tone: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]',
  },
};

export function LeaderboardView({
  state,
  economy,
  league,
  activeBoard,
  onSelectBoard,
}: LeaderboardViewProps) {
  const controller = useMemo(() => getUnifiedLeaderboardController(), []);
  const [syncSnap, setSyncSnap] = useState<UnifiedLeaderboardSyncSnapshot>(() => controller.getSnapshot());
  const [internalBoard, setInternalBoard] = useState<LeaderboardRouteSection>('company');
  const [category, setCategory] = useState<LeaderboardCategory>('overall');
  const [intelTab, setIntelTab] = useState<IntelTab>('radar');
  const [mobileTab, setMobileTab] = useState<MobileTab>('standings');
  const board: LeaderboardRouteSection = activeBoard ?? internalBoard;
  const handleSelectBoard = (next: LeaderboardRouteSection) => {
    setInternalBoard(next);
    onSelectBoard?.(next);
  };

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSyncSnap);
    void controller.start().then(() => controller.recordLocalProjection(state, economy, league));
    return unsubscribe;
    // Subscribe once per controller mount; live updates flow via App synchronizeRivals tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  useEffect(() => {
    controller.setActiveCategory(category);
  }, [controller, category]);

  const assetEmpireFeed = useMemo(
    () => buildVerifiedAssetEmpireLeaderboardFeed(state, league),
    [state, league]
  );

  const localEntries = useMemo(
    () => buildLeaderboardEntries(state, economy, league, category),
    [state, economy, league, category]
  );
  const unifiedEntries = useMemo(
    () =>
      buildUnifiedLeaderboardEntries({
        localEntries,
        globalEntries: syncSnap.globalPage?.status === 'ready' ? syncSnap.globalPage.entries : [],
        globalSource: syncSnap.globalCacheSource,
      }),
    [localEntries, syncSnap.globalPage, syncSnap.globalCacheSource]
  );
  const entries = useMemo(
    () =>
      unifiedEntries
        .filter((item) => item.localEntry !== undefined)
        .map((item) => item.localEntry!),
    [unifiedEntries]
  );
  const historySnapshots = useMemo(
    () => [...(league.history ?? [])].slice(-6).reverse(),
    [league.history]
  );
  const trackedHistoryCount = Math.max(historySnapshots.length, syncSnap.savedProjectionCount);
  const globalEntriesCount = unifiedEntries.filter((e) => e.kind === 'global').length;
  const components = useMemo(() => getPlayerEmpireScore(state, economy), [state, economy]);
  const player = unifiedEntries.find((entry) => entry.kind === 'player');
  const statusMeta = SYNC_STATUS_META[syncSnap.status];
  const playerMasteryMetrics = useMemo(() => ({
    sectors: economy.activeSectorCount,
    companies: economy.totalUnitsOwned,
    serviceFacilities: Object.values(state.essentialServices.facilities).reduce((sum, facility) => sum + Math.max(0, facility.facilities), 0),
    researchCompleted: state.research.completedResearch.length,
    prestigeCount: state.prestigeCount,
  }), [economy.activeSectorCount, economy.totalUnitsOwned, state.essentialServices.facilities, state.research.completedResearch.length, state.prestigeCount]);
  const hasCompany = economy.totalBusinessesOwned > 0;
  const pfmDiscipline = useMemo(() => {
    const bpe = state.bpe ?? createInitialBpeState();
    return computePfmSnapshot({
      pfm: bpe.pfm,
      personalFinance: state.personalFinance,
      banking: state.banking ?? createInitialBankingState(),
      fxState: bpe.fx,
    });
  }, [state.bpe, state.personalFinance, state.banking]);
  const strongestRival = localEntries.find((entry) => entry.kind === 'ai');
  const strongestRivalState = useMemo(
    () => (strongestRival ? league.rivals.find((r) => r.id === strongestRival.id) : undefined),
    [strongestRival, league.rivals]
  );
  const strongestRivalScores = useMemo(
    () => (strongestRivalState ? getRivalEmpireScore(strongestRivalState) : undefined),
    [strongestRivalState]
  );
  const selectedCategory = CATEGORIES.find((item) => item.id === category) ?? CATEGORIES[0];
  const podium = entries.slice(0, 3);
  const totalAiActions = useMemo(
    () => league.rivals.reduce((sum, rival) => sum + rival.totalActions, 0),
    [league.rivals]
  );
  const latestActions = useMemo(
    () =>
      [...league.rivals]
        .filter((rival) => rival.recentActivity.length > 0)
        .sort(
          (a, b) =>
            (b.lastActionSimSeconds ?? 0) - (a.lastActionSimSeconds ?? 0) ||
            b.totalActions - a.totalActions
        )
        .map((rival) => ({
          rival,
          activity: rival.recentActivity[0],
        }))
        .slice(0, 5),
    [league.rivals]
  );

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 pb-2">
      {/* Compact Hero Header */}
      <section className="relative overflow-hidden rounded-[10px] border border-[#D4AF37]/30 bg-[#101114]/85 px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-[0_14px_38px_-26px_rgba(0,0,0,0.92)]">
        <img
          src={VISUAL_ASSETS.achievementMonument}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_40%] opacity-48"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(16,17,20,0.74) 56%, rgba(16,17,20,0.34) 100%)',
          }}
        />
        <div className="relative flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-2 py-0.5 font-semibold text-[var(--accent-gold-bright)]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                Unified Leaderboard
              </span>
              <span className={'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ' + statusMeta.tone}>
                {syncSnap.online ? (
                  <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                ) : (
                  <CloudOff className="h-2.5 w-2.5" aria-hidden="true" />
                )}
                {statusMeta.label}
              </span>
              <span className="truncate">
                {board === 'asset-empire'
                  ? '7 asset categories · Personal & Corporate isolated'
                  : '9 competing companies · including TWENTY 8'}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1
                className="text-lg sm:text-2xl font-semibold tracking-[0.06em] text-[var(--accent-champagne)] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {board === 'asset-empire' ? 'ASSET EMPIRE RANKING' : 'UNIFIED COMPANY RANKING'}
              </h1>
              <p className="hidden md:inline text-[11px] text-[var(--text-secondary)]">
                {board === 'asset-empire'
                  ? 'Asset ownership, net equity, productivity, and verified portfolio growth inside Legacy Leaderboard.'
                  : 'Single unified ranking combining local live projection, AI rivals, and verified global standings automatically.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center shrink-0">
            {board === 'asset-empire' ? (
              <>
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Categories</div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    7
                  </div>
                </div>
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Periods</div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    6
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Sim time</div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {Math.floor(league.simulatedSeconds / 3600).toLocaleString('en-US')}h
                  </div>
                </div>
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">AI actions</div>
                  <div className="font-mono text-xs sm:text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {totalAiActions.toLocaleString('en-US')}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Unified Board Switcher (Company Empire vs Asset Empire) */}
        <nav
          aria-label="Ranking board"
          className="relative mt-2.5 flex flex-nowrap items-center gap-1 overflow-x-auto border-t border-white/10 pt-2"
        >
          <button
            type="button"
            aria-pressed={board === 'company'}
            onClick={() => handleSelectBoard('company')}
            className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[11px] font-medium tracking-[0.04em] whitespace-nowrap transition-colors ${
              board === 'company'
                ? 'border border-[#D4AF37]/55 bg-[#D4AF37]/16 text-[#F5E6C4]'
                : 'border border-transparent text-[var(--text-secondary)] hover:border-white/10 hover:bg-white/[0.04] hover:text-[#E8C875]'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Company Empire
          </button>
          <button
            type="button"
            aria-pressed={board === 'asset-empire'}
            onClick={() => handleSelectBoard('asset-empire')}
            className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-[11px] font-medium tracking-[0.04em] whitespace-nowrap transition-colors ${
              board === 'asset-empire'
                ? 'border border-[#D4AF37]/55 bg-[#D4AF37]/16 text-[#F5E6C4]'
                : 'border border-transparent text-[var(--text-secondary)] hover:border-white/10 hover:bg-white/[0.04] hover:text-[#E8C875]'
            }`}
          >
            <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Asset Empire
          </button>
        </nav>
      </section>

      {board === 'asset-empire' ? (
        <section className="rounded-[10px] border border-[var(--border-subtle)] bg-[#08090B]/92 px-3.5 py-5 sm:px-5 sm:py-6">
          <AssetEmpireLeaderboardPage
            state={state}
            league={league}
            feed={assetEmpireFeed}
            onOpenCanonicalLeaderboard={() => handleSelectBoard('company')}
            switchButtonLabel="View Company Ranking"
          />
        </section>
      ) : (
      <>

      {/* Informational Automatic Sync & Storage Integrity Strip (no manual Sync button) */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            <span
              className={
                'inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium ' +
                (syncSnap.storageDurable
                  ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success)]'
                  : 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]')
              }
            >
              <Database className="h-3 w-3 shrink-0" aria-hidden="true" />
              {syncSnap.storageDurable ? 'IndexedDB Durable' : 'Volatile Memory (Not Durable)'}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[var(--text-secondary)]">
              <Globe className="h-3 w-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              {globalEntriesCount > 0
                ? `${globalEntriesCount} ${syncSnap.globalCacheSource === 'remote' ? 'Global Verified' : 'Global Cached'}`
                : syncSnap.globalFeatureEnabled
                  ? 'Awaiting Global Data'
                  : 'Local Live + AI Active'}
            </span>
            <span className="text-[9.5px] text-[var(--text-muted)]">
              Automatic sync enabled
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] text-[var(--text-muted)]">
            <span className="font-mono tabular-nums">
              Queue: {syncSnap.pendingOutboxCount + syncSnap.failedOutboxCount} cp
              {syncSnap.domainTotalCount > 0
                ? ` · ${syncSnap.domainPendingCount + syncSnap.domainFailedCount} dom`
                : ''}
              {syncSnap.submittedOutboxCount + syncSnap.domainSubmittedCount > 0
                ? ` · ${syncSnap.submittedOutboxCount + syncSnap.domainSubmittedCount} submitted`
                : ''}
              {syncSnap.conflictOutboxCount + syncSnap.domainConflictCount > 0
                ? ` · ${syncSnap.conflictOutboxCount + syncSnap.domainConflictCount} conflict`
                : ''}
              {syncSnap.otherAccountQueuedCount > 0 ? ` · ${syncSnap.otherAccountQueuedCount} isolated` : ''}
            </span>
            <span className="hidden sm:inline font-mono tabular-nums">
              Saved: {syncSnap.lastProjectionAt ? new Date(syncSnap.lastProjectionAt).toLocaleTimeString() : 'Live'}
            </span>
            {syncSnap.lastSubmittedAt && !syncSnap.lastSyncedAt && (
              <span className="hidden md:inline font-mono tabular-nums">
                Sent: {new Date(syncSnap.lastSubmittedAt).toLocaleTimeString()}
              </span>
            )}
            <span className="hidden md:inline font-mono tabular-nums">
              Verified: {syncSnap.lastSyncedAt ? new Date(syncSnap.lastSyncedAt).toLocaleTimeString() : 'Pending'}
            </span>
          </div>
        </div>
        {syncSnap.domainAnonymousCount > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px]">
            <span className="text-[var(--text-secondary)]">
              {syncSnap.domainAnonymousCount} local domain event{syncSnap.domainAnonymousCount === 1 ? '' : 's'} recorded before sign-in (kept local until claimed).
            </span>
            {syncSnap.authenticated && syncSnap.activeOwnerUserId && (
              <button
                type="button"
                onClick={() => void controller.claimAnonymousDomainEvents(syncSnap.activeOwnerUserId ?? undefined)}
                className="cursor-pointer rounded border border-[var(--border-gold)] bg-[var(--nav-active-bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-champagne)] hover:text-[var(--accent-gold-bright)]"
              >
                Link to this account
              </button>
            )}
          </div>
        )}
        {syncSnap.storageError && (
          <p className="mt-1.5 text-[9.5px] text-[var(--status-warning)]">
            Storage notice: {syncSnap.storageError.message}
          </p>
        )}
      </section>

      {/* 4-Card KPI + Personal Financial Discipline Strip (deduplicated) */}
      <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center justify-between gap-1 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="truncate">{hasCompany ? 'Your position' : 'Status'}</span>
            <Target className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--accent-champagne)]">
              {player ? `#${player.rank}` : '—'}
            </span>
            <span className="truncate text-[10px] text-[var(--text-muted)]">
              {player ? `of ${unifiedEntries.length}` : 'Employee'}
            </span>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center justify-between gap-1 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="truncate">{category === 'overall' ? 'Empire rating' : `${selectedCategory.shortLabel} rating`}</span>
            <Zap className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
            <span className="font-mono text-lg sm:text-xl font-semibold tabular-nums text-[var(--accent-gold-bright)]">
              {player ? formatScore(player.score) : '—'}
            </span>
            <span className="hidden sm:inline truncate text-[9.5px] text-[var(--text-muted)]">
              {player ? (category === 'overall' ? '0–1,000' : `EPR ${formatScore(components.total)}`) : 'Own 1+ biz'}
            </span>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center justify-between gap-1 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <span className="truncate">{hasCompany ? 'Top rival' : 'Employer'}</span>
            <Crown className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
            <span className="truncate text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              {strongestRival?.name ?? 'No rival'}
            </span>
            {strongestRival && (
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                {formatScore(strongestRival.score)}
              </span>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.05] px-3 py-2">
          <div className="flex items-center justify-between gap-1 text-[9.5px] uppercase tracking-wider text-[var(--accent-gold)]">
            <span className="truncate">PFM Discipline</span>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
            <span className="font-mono text-sm sm:text-base font-semibold text-[var(--text-primary)]">
              {pfmDiscipline.leaderboardDisciplineScore}/100
              <span className="ml-1 text-[10px] font-normal text-[var(--text-secondary)]">({pfmDiscipline.level})</span>
            </span>
            <span className="hidden xl:inline truncate text-[9.5px] text-[var(--text-muted)]">
              Stab {pfmDiscipline.leaderboardStabilityScore}
            </span>
          </div>
        </div>
      </section>

      {/* Competition Category Selector (wraps cleanly on mobile 3x3, inline on desktop) */}
      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
        <div className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1" role="group" aria-label="Competition categories">
          {CATEGORIES.map((item) => {
            const Icon = item.icon;
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                aria-pressed={active}
                title={item.label}
                className={
                  'inline-flex min-w-0 items-center justify-center sm:justify-start gap-1.5 rounded-md border px-2 py-1 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ' +
                  (active
                    ? 'border-[#D4AF37]/55 bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                    : 'border-white/[0.07] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-white/20 hover:text-[var(--text-primary)]')
                }
              >
                <Icon className={'h-3 w-3 shrink-0 ' + (active ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]')} aria-hidden="true" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
          <span className="truncate">{selectedCategory.label} — {selectedCategory.description}</span>
          <span className="hidden sm:inline shrink-0 text-[9.5px] uppercase tracking-wider">
            Top 3 &amp; unified standings live
          </span>
        </div>
      </section>

      {/* Mobile Pane Switcher (< lg) */}
      <div className="grid grid-cols-3 gap-1 lg:hidden" role="tablist" aria-label="Ranking workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'standings'}
          onClick={() => setMobileTab('standings')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobileTab === 'standings'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Standings ({unifiedEntries.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'radar'}
          onClick={() => setMobileTab('radar')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobileTab === 'radar'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          {player ? 'Radar & Score' : 'Profile Status'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'activity'}
          onClick={() => setMobileTab('activity')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobileTab === 'activity'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Rival Feed ({latestActions.length})
        </button>
      </div>

      {/* Main Master-Detail Split: Top 3 + Standings (left) | Power Radar / Rival Activity (right) */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 items-start">
        {/* Left Column: Compact Top 3 Podium + Bounded Scroll Standings */}
        <section className={'min-w-0 lg:col-span-7 flex-col gap-2 ' + (mobileTab !== 'standings' ? 'hidden lg:flex' : 'flex')}>
          {/* Compact Top 3 Podium Strip */}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {podium.map((entry) => {
              const first = entry.rank === 1;
              const Icon = first ? Crown : Medal;
              const rivalProfile = RIVAL_PROFILES.find((profile) => profile.id === entry.id);
              return (
                <article
                  key={entry.id}
                  className={
                    'min-w-0 rounded-lg border px-3 py-2 ' +
                    (entry.kind === 'player'
                      ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10'
                      : first
                        ? 'border-[#D4AF37]/35 bg-[var(--bg-surface)]'
                        : 'border-white/[0.08] bg-[var(--bg-surface)]')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className={'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border ' + rankTone(entry.rank)}>
                        <Icon className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{entry.name}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                      {formatScore(entry.score)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[9.5px] text-[var(--text-muted)]">
                    <span className="truncate">{entry.subtitle}</span>
                    <span className="shrink-0 uppercase tracking-wider">
                      {entry.kind === 'player' ? 'You' : rivalProfile?.isEmployer ? 'Employer' : `#${entry.rank}`}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Company Standings (Bounded Scroll Container) */}
          <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
              <div className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Company standings</h2>
                <p className="truncate text-[9.5px] text-[var(--text-muted)]">Sorted by {selectedCategory.label.toLowerCase()} rating.</p>
              </div>
              <span className="shrink-0 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                Unified · {unifiedEntries.length}
              </span>
            </div>
            <div className="max-h-[420px] sm:max-h-[440px] lg:max-h-[388px] overflow-y-auto divide-y divide-white/[0.06]">
              {unifiedEntries.length === 0 ? (
                <div className="px-3 py-6 text-center space-y-1.5">
                  <Globe className="mx-auto h-5 w-5 text-[var(--status-warning)]" aria-hidden="true" />
                  <p className="text-xs font-medium text-[var(--text-primary)]">
                    {syncSnap.globalFeatureEnabled
                      ? 'No verified global standings available yet'
                      : 'Global Verified Rankings — Backend Pending'}
                  </p>
                  <p className="mx-auto max-w-md text-[10.5px] leading-relaxed text-[var(--text-muted)]">
                    {syncSnap.lastErrorMessage ??
                      'Cross-account rankings require server-authoritative replay validation. Switch to Unified or Local Live to inspect real-time offline standings.'}
                  </p>
                </div>
              ) : (
                unifiedEntries.map((uEntry) => {
                  const entry = uEntry.localEntry;
                  const rivalProfile = RIVAL_PROFILES.find((profile) => profile.id === uEntry.id);
                  const isPlayer = uEntry.kind === 'player';
                  const provMeta = PROVENANCE_META[uEntry.provenance];
                  const intelligence = entry?.rival && rivalProfile
                    ? getRivalCompetitiveIntelligence(entry.rival, rivalProfile, playerMasteryMetrics)
                    : null;
                  return (
                    <article
                      key={uEntry.id}
                      className={'flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-center sm:justify-between ' + (isPlayer ? 'bg-[#D4AF37]/[0.06]' : 'hover:bg-white/[0.02]')}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <div className={'flex h-7 w-7 shrink-0 items-center justify-center rounded border font-mono text-[11px] tabular-nums ' + rankTone(uEntry.rank)}>
                          {uEntry.rank === 1 ? <Crown className="h-3.5 w-3.5" aria-hidden="true" /> : '#' + uEntry.rank}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{uEntry.name}</span>
                            {isPlayer ? (
                              <span className={'rounded border px-1 py-0.2 text-[8.5px] uppercase ' + provMeta.tone}>
                                You · {provMeta.label}
                              </span>
                            ) : uEntry.kind === 'global' ? (
                              <span className={'rounded border px-1 py-0.2 text-[8.5px] uppercase ' + provMeta.tone}>
                                {provMeta.label}
                              </span>
                            ) : (
                              <span className="rounded border border-[var(--border-subtle)] px-1 py-0.2 text-[8.5px] uppercase text-[var(--text-muted)]">
                                {rivalProfile?.isEmployer ? 'Employer' : rivalProfile?.difficulty ?? 'AI'}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[9.5px] text-[var(--text-muted)]">
                            {intelligence
                              ? `${intelligence.specialization} · ${intelligence.targetLabel} (${Math.round(intelligence.progressPct)}%)${intelligence.playerAhead ? ' · Ahead' : ''}`
                              : rivalProfile?.title ?? uEntry.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 sm:w-[250px] shrink-0 text-right">
                        <div>
                          <div className="text-[8px] uppercase tracking-wider text-[var(--text-muted)]">Rating</div>
                          <div className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-gold-bright)]">{formatScore(uEntry.score)}</div>
                        </div>
                        <div>
                          <div className="text-[8px] uppercase tracking-wider text-[var(--text-muted)]">Equity</div>
                          <div className={'truncate font-mono text-[11px] tabular-nums ' + (entry && entry.wealth.m < 0 ? 'text-[#A1A1AA]' : 'text-[var(--text-secondary)]')}>
                            {entry ? formatMoney(entry.wealth, state.settings) : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[8px] uppercase tracking-wider text-[var(--text-muted)]">Income/s</div>
                          <div className={'truncate font-mono text-[11px] tabular-nums ' + (entry && entry.netIncomePerSecond.m < 0 ? 'text-[#A1A1AA]' : 'text-[var(--text-secondary)]')}>
                            {entry ? formatMoney(entry.netIncomePerSecond, state.settings) : '—'}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Contextual Radar & Breakdown vs Rival Activity */}
        <aside className={'min-w-0 lg:col-span-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2.5 lg:max-h-[526px] lg:overflow-y-auto ' + (mobileTab === 'standings' ? 'hidden lg:block' : 'block')}>
          <div className="hidden lg:grid grid-cols-2 gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1" role="tablist" aria-label="Intelligence sub-tabs">
            <button
              type="button"
              role="tab"
              aria-selected={intelTab === 'radar'}
              onClick={() => setIntelTab('radar')}
              className={'min-h-7 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer ' + (
                intelTab === 'radar'
                  ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)] border border-[#D4AF37]/45'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              {player ? 'Power Radar & Score' : 'Profile Status'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={intelTab === 'activity'}
              onClick={() => setIntelTab('activity')}
              className={'min-h-7 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer ' + (
                intelTab === 'activity'
                  ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)] border border-[#D4AF37]/45'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              )}
            >
              Rival Activity ({latestActions.length})
            </button>
          </div>

          {/* Radar & 8-Dimension Breakdown (or Employee notice) */}
          <div className={(mobileTab === 'radar' ? 'block ' : 'hidden ') + (intelTab === 'radar' ? 'lg:block' : 'lg:hidden') + ' space-y-2.5'}>
            {player ? (
              <>
                <RivalRadarChart
                  compact
                  playerScores={components}
                  rivalScores={strongestRivalScores}
                  rivalName={strongestRival?.name}
                />
                <div className="border-t border-white/[0.06] pt-2">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      Rating Breakdown
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">EPR {formatScore(components.total)} / 1,000</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                    {COMPONENTS.map((component) => {
                      const value = components[component.key];
                      const pct = Math.min(100, Math.max(0, value / 10));
                      return (
                        <div key={component.key} className="min-w-0">
                          <div className="mb-0.5 flex items-center justify-between gap-1 text-[9.5px]">
                            <span className="truncate text-[var(--text-secondary)]">{component.label}</span>
                            <span className="shrink-0 font-mono tabular-nums text-[var(--text-secondary)]">{formatScore(value)}</span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                            <div className="h-full bg-[#D4AF37]" style={{ width: `${pct.toFixed(1)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-md border border-[#D4AF37]/20 bg-[var(--bg-inset)] p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                  <h2 className="text-xs font-semibold text-[var(--text-primary)]">Company ranking is not active for employees</h2>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                  You are currently recorded as an employee at TWENTY 8. Your name will enter the company leaderboard after you acquire your first business. Employee progress remains in the Personal Profile and TXT Career modules.
                </p>
              </div>
            )}
          </div>

          {/* Rival Intelligence Activity */}
          <div className={(mobileTab === 'activity' ? 'block ' : 'hidden ') + (intelTab === 'activity' ? 'lg:block' : 'lg:hidden') + ' space-y-2'}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                <Swords className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                Rival intelligence activity
              </span>
              <span className="text-[9.5px] text-[var(--text-muted)]">Latest decisions</span>
            </div>
            <div className="max-h-[380px] overflow-y-auto space-y-1.5 pr-1">
              {latestActions.map(({ rival, activity }) => {
                const profile = RIVAL_PROFILES.find((item) => item.id === rival.id);
                const simSec = rival.lastActionSimSeconds ?? 0;
                const intelligence = profile
                  ? getRivalCompetitiveIntelligence(rival, profile, playerMasteryMetrics)
                  : null;
                return (
                  <article key={rival.id} className="flex gap-2 rounded-md border border-white/[0.06] bg-[var(--bg-inset)] p-2">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#D4AF37]/20 bg-[#D4AF37]/[0.06]">
                      <Zap className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">{profile?.name ?? rival.id}</span>
                        <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[var(--text-muted)]">
                          {simSec > 0 ? `T+${formatDuration(Math.round(simSec))}` : 'Initial'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)] line-clamp-2">{activity}</p>
                      {intelligence && (
                        <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/[0.05] pt-1 text-[9px]">
                          <span className="truncate text-[#E8C875]">{intelligence.specialization} · {intelligence.targetLabel}</span>
                          <span className="shrink-0 font-mono text-[var(--text-muted)]">{Math.round(intelligence.progressPct)}%</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <div className="flex items-start gap-2 rounded-md border border-white/[0.07] bg-[var(--bg-inset)] px-2.5 py-2">
              <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <p className="text-[9.5px] leading-snug text-[var(--text-muted)]">
                Every rival follows a seeded strategic specialization funded by its own simulated balance sheet.
              </p>
            </div>
          </div>
        </aside>
      </div>


      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">
              Historical Ranking
            </h2>
          </div>
          <span className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
            {syncSnap.storageDurable ? 'IndexedDB durable' : 'Volatile memory'} snapshots · {trackedHistoryCount}/96 · 15m buckets
          </span>
        </div>
        {historySnapshots.length === 0 ? (
          <p className="rounded-md border border-white/[0.06] bg-[var(--bg-inset)] px-3 py-3 text-[11px] text-[var(--text-muted)]">
            Historical rankings will appear after the first 15 minutes of simulated gameplay.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {historySnapshots.map((snapshot) => {
              const historicalEntries = snapshot.rankings[category] ?? [];
              const historicalPlayer = historicalEntries.find((entry) => entry.id === 'local-player');
              return (
                <article
                  key={snapshot.id}
                  className="min-w-0 rounded-md border border-white/[0.07] bg-[var(--bg-inset)] p-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] font-semibold tabular-nums text-[var(--accent-champagne)]">
                        T+{formatDuration(Math.round(snapshot.simulatedSeconds))}
                      </div>
                      <div className="mt-0.5 text-[9px] text-[var(--text-muted)]">
                        {new Date(snapshot.capturedAt).toLocaleString()}
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[8px] uppercase tracking-wider text-[var(--accent-gold)]">
                      {snapshot.algorithmVersion}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                    <span className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Your position</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                      {historicalPlayer ? `#${historicalPlayer.rank}` : 'Not eligible'}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {historicalEntries.slice(0, 3).map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="min-w-0 truncate text-[var(--text-secondary)]">
                          <span className="mr-1 font-mono text-[var(--accent-gold)]">#{entry.rank}</span>
                          {entry.name}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-[var(--text-muted)]">
                          {formatScore(entry.score)}
                        </span>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[9.5px] leading-relaxed text-[var(--text-muted)]">
          <span>
            Local Historical Ranking is active on this device. Cross-account global rankings remain offline until server-authoritative replay validation is enabled.
          </span>
          <span className="shrink-0 rounded border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-1.5 py-0.5 text-[8.5px] uppercase tracking-wider text-[var(--status-warning)]">
            Global Backend Pending
          </span>
        </div>
      </section>

      <p className="text-center text-[9.5px] text-[var(--text-muted)]">
        Local Rival League · Rival progress is stored locally in this browser.
      </p>
      </>
      )}
    </div>
  );
}
