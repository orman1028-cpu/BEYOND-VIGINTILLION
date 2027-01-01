import {
  Award,
  BriefcaseBusiness,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  FileCheck2,
  Gauge,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import type {
  FreelanceContractState,
  FreelanceOpportunityState,
  GameState,
  SectorId,
} from '../engine/types';
import {
  FREELANCE_MARKET_POLICY,
  FREELANCE_OPPORTUNITY_TEMPLATES,
  FREELANCE_SKILL_LABELS,
  type FreelanceSkillId,
} from '../engine/data/freelance';
import {
  getFreelanceMarketplaceAnalytics,
  getFreelanceOfferNetEstimate,
  getFreelanceProjectQuote,
  getFreelanceQualityScore,
  isGoldFreelanceProject,
} from '../engine/freelanceMarketplace';
import { formatUsd } from '../utils/format';
import { SECTOR_MAP } from '../engine/data/industries';

interface FreelanceMarketplaceViewProps {
  state: GameState;
  onRefresh: () => void;
  onAccept: (opportunityId: string) => void;
  onAcceptCatalogue: (templateId: string) => void;
  onAdvance: (contractId: string) => void;
  onPause: (contractId: string) => void;
  onResume: (contractId: string) => void;
  onSubmit: (contractId: string) => void;
  onCancel: (contractId: string) => void;
}

type FreelanceDesk = 'market' | 'catalogue' | 'clients' | 'portfolio';

const difficultyLabel: Record<FreelanceOpportunityState['difficulty'], string> = {
  quick: 'Quick',
  standard: 'Standard',
  specialist: 'Specialist',
};

function ProgressBar({ value, max }: { value: number; max: number }) {
  const percent = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div
        className="h-full w-full origin-left rounded-full bg-[var(--accent-gold)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `scaleX(${Math.max(0, Math.min(1, percent / 100))})` }}
      />
    </div>
  );
}

function DifficultyBadge({ difficulty }: { difficulty: FreelanceOpportunityState['difficulty'] }) {
  return (
    <span className="inline-flex items-center border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
      {difficultyLabel[difficulty]}
    </span>
  );
}

function OpportunityCard({
  opportunity,
  settings,
  disabled,
  disabledLabel,
  onAccept,
}: {
  opportunity: FreelanceOpportunityState;
  settings: GameState['settings'];
  disabled: boolean;
  disabledLabel?: string;
  onAccept: (id: string) => void;
}) {
  const netEstimate = getFreelanceOfferNetEstimate(opportunity);
  const goldProject = isGoldFreelanceProject(opportunity.grossReward);

  return (
    <article
      className={`flex h-full min-w-0 flex-col border p-3.5 transition-colors ${
        goldProject
          ? 'border-[var(--border-gold-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent-gold)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-gold)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold)] truncate">
            {opportunity.category}
          </div>
          <h3 className="mt-0.5 text-sm font-semibold leading-snug text-[var(--text-primary)] line-clamp-2">
            {opportunity.title}
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">
            {opportunity.clientName}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {goldProject && (
            <span className="inline-flex items-center gap-1 border border-[var(--accent-gold)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[var(--accent-gold-bright)]">
              <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" /> GOLD
            </span>
          )}
          <DifficultyBadge difficulty={opportunity.difficulty} />
        </div>
      </div>

      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
        {opportunity.description}
      </p>

      <div className="mt-auto pt-3 space-y-2.5">
        <div className="grid grid-cols-2 gap-2 border-y border-[var(--border-subtle)] py-2">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Est. Net
            </div>
            <div className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
              {formatUsd(netEstimate, settings)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Stages
            </div>
            <div className="font-mono tabular-nums text-sm text-[var(--text-primary)]">
              {opportunity.workUnitsRequired}{' '}
              {opportunity.workUnitsRequired === 1 ? 'stage' : 'stages'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className="border border-[var(--led-info-border)] bg-[var(--led-info-bg)] px-1.5 py-0.5 text-[var(--led-info)]">
            Demand {opportunity.demandIndex.toFixed(2)}×
          </span>
          <span className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[var(--text-secondary)]">
            Fee {((opportunity.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate) * 100).toFixed(1)}%
          </span>
          {opportunity.repeatClient && (
            <span className="border border-[var(--led-operational-border)] bg-[var(--led-operational-bg)] px-1.5 py-0.5 text-[var(--led-operational)]">
              Repeat
            </span>
          )}
          {opportunity.fundingSource === 'market-reserve' && (
            <span className="border border-[var(--led-info-border)] bg-[var(--led-info-bg)] px-1.5 py-0.5 text-[var(--led-info)]">
              Sponsored
            </span>
          )}
          {(opportunity.progressionMultiplier ?? 1) > 1.001 && (
            <span className="border border-[var(--border-gold)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[var(--accent-gold-bright)]">
              +{Math.round(((opportunity.progressionMultiplier ?? 1) - 1) * 100)}%
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
          <span className="truncate">{FREELANCE_SKILL_LABELS[opportunity.skillId]}</span>
          <span className="shrink-0">Due 1d · {Math.round(opportunity.competitionIndex)}% comp</span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onAccept(opportunity.id)}
          className={`min-h-[40px] w-full border px-3 text-xs font-semibold transition-colors ${
            disabled
              ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
              : 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
          }`}
        >
          {disabled && disabledLabel ? disabledLabel : 'Accept Project'}
        </button>
      </div>
    </article>
  );
}

function ActiveContractCard({
  contract,
  quality,
  locked,
  settings,
  onAdvance,
  onPause,
  onSubmit,
  onCancel,
}: {
  contract: FreelanceContractState;
  quality: number;
  locked: boolean;
  settings: GameState['settings'];
  onAdvance: (id: string) => void;
  onPause: (id: string) => void;
  onSubmit: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const complete = contract.workUnitsCompleted >= contract.workUnitsRequired;
  const goldProject = isGoldFreelanceProject(contract.grossReward);

  return (
    <article className="border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[var(--accent-gold)]">
            {contract.clientName} · {contract.category}
          </div>
          <h3 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {contract.title}
          </h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {goldProject && (
            <span className="border border-[var(--accent-gold)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[var(--accent-gold-bright)]">
              GOLD
            </span>
          )}
          <span
            className={`border px-2 py-0.5 text-[10.5px] uppercase tracking-wider ${
              complete
                ? 'border-[var(--led-operational-border)] bg-[var(--led-operational-bg)] text-[var(--led-operational)]'
                : 'border-[var(--border-gold)] bg-[var(--bg-elevated)] text-[var(--accent-gold-bright)]'
            }`}
          >
            {complete ? 'Ready' : 'Active'}
          </span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{contract.description}</p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--text-secondary)]">
          <span>Stage progress</span>
          <span className="font-mono tabular-nums text-[var(--text-primary)]">
            {contract.workUnitsCompleted} / {contract.workUnitsRequired}
          </span>
        </div>
        <ProgressBar value={contract.workUnitsCompleted} max={contract.workUnitsRequired} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span>
            Projected quality:{' '}
            <strong className="font-mono text-[var(--accent-gold-bright)]">{quality}/100</strong>
          </span>
          <span>Due Day {contract.dueDay}</span>
        </div>
      </div>

      {locked && (
        <p className="text-[11px] text-[var(--led-warning)]">
          Complete the main TWENTY 8 shift before continuing this project.
        </p>
      )}

      <div className="space-y-2">
        {!complete && (
          <button
            type="button"
            disabled={locked}
            onClick={() => onAdvance(contract.id)}
            className="min-h-[40px] w-full border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--accent-champagne)] transition-colors hover:border-[var(--accent-gold)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <span className="inline-flex items-center justify-center gap-2">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" /> Complete Work Stage
            </span>
          </button>
        )}
        {complete && (
          <button
            type="button"
            disabled={locked}
            onClick={() => onSubmit(contract.id)}
            className="min-h-[40px] w-full border border-[var(--led-operational-border)] bg-[var(--led-operational-bg)] px-3 text-xs font-semibold text-[var(--led-operational)] transition-colors disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >
            <span className="inline-flex items-center justify-center gap-2">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Submit & Receive Payment
            </span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-muted)]">
        <span>Escrow {formatUsd(contract.escrowAmount, settings)}</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={locked}
            onClick={() => onPause(contract.id)}
            className="inline-flex items-center gap-1 text-[var(--led-warning)] hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" /> Pause
          </button>
          <button
            type="button"
            onClick={() => onCancel(contract.id)}
            className="text-[var(--led-critical)] hover:opacity-90 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </article>
  );
}

function PausedContractCard({
  contract,
  settings,
  locked,
  capacityFull,
  onResume,
  onCancel,
}: {
  contract: FreelanceContractState;
  settings: GameState['settings'];
  locked: boolean;
  capacityFull: boolean;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <article className="border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[var(--led-warning)]">
            {contract.clientName} · {contract.category}
          </div>
          <h3 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
            {contract.title}
          </h3>
        </div>
        <span className="border border-[var(--led-warning-border)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--led-warning)]">
          Paused
        </span>
      </div>
      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
        <span>Saved progress</span>
        <strong className="font-mono tabular-nums text-[var(--text-primary)]">
          {contract.workUnitsCompleted} / {contract.workUnitsRequired}
        </strong>
      </div>
      <ProgressBar value={contract.workUnitsCompleted} max={contract.workUnitsRequired} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
        <span>Quoted {formatUsd(contract.grossReward, settings)}</span>
        <span>Paused Day {contract.pausedAtDay ?? contract.lastProgressDay ?? contract.acceptedDay}</span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={locked || capacityFull}
          onClick={() => onResume(contract.id)}
          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 border border-[var(--led-operational-border)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--led-operational)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" /> Resume
        </button>
        <button
          type="button"
          onClick={() => onCancel(contract.id)}
          className="min-h-[38px] border border-[var(--led-critical-border)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--led-critical)] cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </article>
  );
}

export function FreelanceMarketplaceView({
  state,
  onRefresh,
  onAccept,
  onAcceptCatalogue,
  onAdvance,
  onPause,
  onResume,
  onSubmit,
  onCancel,
}: FreelanceMarketplaceViewProps) {
  const analytics = getFreelanceMarketplaceAnalytics(state);
  const {
    market,
    career,
    dayNumber,
    activeContracts,
    pausedContracts,
    availableSlots,
    primaryShiftActive,
    boardRefreshAvailable,
    clients,
    rivals,
    portfolio,
    pricing,
    marketLiquidity,
  } = analytics;

  const openSlots = Math.max(0, availableSlots - activeContracts.length);
  const [desk, setDesk] = useState<FreelanceDesk>('market');
  const [boardPage, setBoardPage] = useState(0);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogSkill, setCatalogSkill] = useState('all');
  const [catalogDifficulty, setCatalogDifficulty] = useState('all');
  const [catalogPage, setCatalogPage] = useState(0);

  const boardPageCount = Math.max(
    1,
    Math.ceil(market.opportunities.length / FREELANCE_MARKET_POLICY.opportunitiesPerPage)
  );
  const safeBoardPage = Math.min(boardPage, boardPageCount - 1);
  const visibleOffers = market.opportunities.slice(
    safeBoardPage * FREELANCE_MARKET_POLICY.opportunitiesPerPage,
    (safeBoardPage + 1) * FREELANCE_MARKET_POLICY.opportunitiesPerPage
  );

  const filteredCatalog = useMemo(() => {
    const query = catalogSearch.trim().toLowerCase();
    return FREELANCE_OPPORTUNITY_TEMPLATES.filter((template) => {
      const textMatch =
        !query ||
        [template.title, template.clientName, template.category, template.description].some((v) =>
          v.toLowerCase().includes(query)
        );
      const skillMatch = catalogSkill === 'all' || template.skillId === catalogSkill;
      const difficultyMatch =
        catalogDifficulty === 'all' || template.difficulty === catalogDifficulty;
      return textMatch && skillMatch && difficultyMatch;
    });
  }, [catalogSearch, catalogSkill, catalogDifficulty]);

  const catalogPageSize = 8;
  const catalogPageCount = Math.max(1, Math.ceil(filteredCatalog.length / catalogPageSize));
  const safeCatalogPage = Math.min(catalogPage, catalogPageCount - 1);
  const visibleCatalog = filteredCatalog.slice(
    safeCatalogPage * catalogPageSize,
    (safeCatalogPage + 1) * catalogPageSize
  );

  const skills = Object.keys(FREELANCE_SKILL_LABELS) as FreelanceSkillId[];
  const recentLedger = [...market.ledger].reverse().slice(0, 8);
  const leadingDemand = (Object.keys(market.sectorDemand) as SectorId[])
    .map((sectorId) => ({ sectorId, score: market.sectorDemand[sectorId] }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const acceptDisabled = primaryShiftActive || boardRefreshAvailable || activeContracts.length >= availableSlots;
  const acceptDisabledLabel = primaryShiftActive
    ? 'Main shift active'
    : boardRefreshAvailable
      ? 'Refresh board first'
      : activeContracts.length >= availableSlots
        ? 'All slots occupied'
        : undefined;

  const hasCatalogFilters =
    catalogSearch.trim().length > 0 || catalogSkill !== 'all' || catalogDifficulty !== 'all';

  const desks = [
    {
      id: 'market' as const,
      label: 'Market & Work',
      count: `${activeContracts.length}/${availableSlots}`,
      Icon: BriefcaseBusiness,
    },
    {
      id: 'catalogue' as const,
      label: 'Catalogue',
      count: FREELANCE_OPPORTUNITY_TEMPLATES.length.toLocaleString('en-US'),
      Icon: Search,
    },
    {
      id: 'clients' as const,
      label: 'Clients & League',
      count: `${clients.length}`,
      Icon: Users,
    },
    {
      id: 'portfolio' as const,
      label: 'Portfolio & Skills',
      count: `${portfolio.length}`,
      Icon: Trophy,
    },
  ];

  return (
    <section className="mx-auto max-w-6xl space-y-4">
      {/* Compact Advisory Studio Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[96px]"
        imageSrc={VISUAL_ASSETS.careerPenthouse}
        imageAlt="Executive sky-office desk with brushed brass lamp overlooking twilight city towers"
        objectPosition="64% 50%"
        kicker="Personal Income · Independent Advisory"
        title="Freelance Market"
        description={`Independent project income credited to Personal Savings · Day ${dayNumber}.`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-white/15 bg-black/55 px-3 text-[11px] text-[var(--text-secondary)] backdrop-blur-sm">
              Fee <strong className="font-mono text-[var(--accent-gold-bright)]">{(pricing.platformFeeRate * 100).toFixed(1)}%</strong>
            </span>
            <button
              type="button"
              disabled={!boardRefreshAvailable}
              onClick={onRefresh}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-[6px] border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                boardRefreshAvailable
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                  : 'border-white/15 bg-black/55 text-[var(--text-muted)] cursor-not-allowed backdrop-blur-sm'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{boardRefreshAvailable ? 'Refresh Board' : 'Board Updated'}</span>
            </button>
          </div>
        }
      />

      {/* Crisp 6-Cell Hairline Telemetry Strip (2x3 mobile, 3x2 tablet, 6x1 desktop) */}
      <div
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]"
        aria-label="Freelance summary metrics"
      >
        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Savings
            </span>
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">
            {formatUsd(career.personalSavings, state.settings)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Completed
            </span>
            <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {market.totalProjectsCompleted.toLocaleString('en-US')}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Reputation
            </span>
            <Award className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {market.reputation}/100
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Active Slots
            </span>
            <Gauge className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)]">
            {activeContracts.length} / {availableSlots}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Price Bonus
            </span>
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            +{pricing.priceBonusPercent}%
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Escrow
            </span>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {formatUsd(market.escrowBalance, state.settings)}
          </div>
        </div>
      </div>

      {/* 4-Desk Navigation */}
      <nav aria-label="Freelance Market desks" className="grid grid-cols-2 lg:grid-cols-4 gap-1.5">
        {desks.map(({ id, label, count, Icon }) => {
          const isActive = desk === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setDesk(id)}
              aria-pressed={isActive}
              className={`inline-flex min-h-[40px] items-center justify-center gap-2 border px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)] text-[var(--accent-gold-bright)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
              <span
                className={`font-mono tabular-nums text-[10.5px] ${
                  isActive ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </nav>

      {primaryShiftActive && (
        <div
          role="alert"
          className="flex items-start gap-2.5 border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-3.5 py-2.5 text-xs text-[var(--led-warning)]"
        >
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <strong className="font-semibold">Main shift is active.</strong> You can browse the
            market now; accepting, working, and submitting projects unlock after clock-out.
          </div>
        </div>
      )}

      {/* DESK 1: MARKET & WORK */}
      {desk === 'market' && (
        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr] items-start">
          <section className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Live Opportunity Board ({market.opportunities.length} funded)
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Reserve {formatUsd(marketLiquidity.reserveBalance, state.settings)} ·{' '}
                  {marketLiquidity.clientFundedOffers} client-funded ·{' '}
                  {marketLiquidity.reserveFundedOffers} sponsored
                </p>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {pricing.projectsUntilNextFeeTier > 0
                  ? `${pricing.projectsUntilNextFeeTier} to ${(pricing.nextPlatformFeeRate * 100).toFixed(1)}% fee`
                  : 'Lowest fee tier'}
              </span>
            </div>

            {market.opportunities.length > 0 ? (
              <>
                <div className="grid gap-3 md:grid-cols-2">
                  {visibleOffers.map((opportunity) => (
                    <OpportunityCard
                      key={opportunity.id}
                      opportunity={opportunity}
                      settings={state.settings}
                      disabled={acceptDisabled}
                      disabledLabel={acceptDisabledLabel}
                      onAccept={onAccept}
                    />
                  ))}
                </div>
                {boardPageCount > 1 && (
                  <div className="flex items-center justify-between border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs">
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                      {safeBoardPage * FREELANCE_MARKET_POLICY.opportunitiesPerPage + 1}–
                      {Math.min(
                        (safeBoardPage + 1) * FREELANCE_MARKET_POLICY.opportunitiesPerPage,
                        market.opportunities.length
                      )}{' '}
                      of {market.opportunities.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeBoardPage === 0}
                        onClick={() => setBoardPage((p) => Math.max(0, p - 1))}
                        aria-label="Previous board page"
                        className="inline-flex h-8 w-8 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={safeBoardPage >= boardPageCount - 1}
                        onClick={() => setBoardPage((p) => Math.min(boardPageCount - 1, p + 1))}
                        aria-label="Next board page"
                        className="inline-flex h-8 w-8 items-center justify-center border border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
                No project is funded right now. Client budgets and the market reserve replenish on
                the next simulation day.
              </div>
            )}
          </section>

          <section className="min-w-0 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Active Contracts ({activeContracts.length}/{availableSlots})
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">
                {openSlots} slot{openSlots === 1 ? '' : 's'} open
              </span>
            </div>

            {activeContracts.length > 0 ? (
              <div className="space-y-3">
                {activeContracts.map((contract) => (
                  <ActiveContractCard
                    key={contract.id}
                    contract={contract}
                    quality={getFreelanceQualityScore(market, contract.skillId)}
                    locked={primaryShiftActive}
                    settings={state.settings}
                    onAdvance={onAdvance}
                    onPause={onPause}
                    onSubmit={onSubmit}
                    onCancel={onCancel}
                  />
                ))}
              </div>
            ) : (
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2.5">
                <div className="flex h-9 w-9 items-center justify-center border border-[var(--border-gold)] bg-[var(--bg-elevated)] text-[var(--accent-gold)]">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  No active contract
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Accept a funded offer from the Opportunity Board to begin. No business ownership
                  is required, and stage progress persists offline.
                </p>
              </div>
            )}

            {pausedContracts.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <h3 className="font-semibold uppercase tracking-wider text-[var(--led-warning)]">
                    Paused · escrow released
                  </h3>
                  <span className="font-mono text-[var(--text-muted)]">
                    {pausedContracts.length}
                  </span>
                </div>
                {pausedContracts.map((contract) => (
                  <PausedContractCard
                    key={contract.id}
                    contract={contract}
                    settings={state.settings}
                    locked={primaryShiftActive}
                    capacityFull={activeContracts.length >= availableSlots}
                    onResume={onResume}
                    onCancel={onCancel}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* DESK 2: FULL CATALOGUE */}
      {desk === 'catalogue' && (
        <section className="space-y-3">
          <div className="flex flex-col lg:flex-row gap-2.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <label className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={catalogSearch}
                onChange={(event) => {
                  setCatalogSearch(event.target.value);
                  setCatalogPage(0);
                }}
                placeholder="Search project, client or deliverable..."
                className="min-h-[40px] w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-9 pr-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-gold)]"
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSearch('');
                    setCatalogPage(0);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </label>
            <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center shrink-0">
              <select
                value={catalogSkill}
                onChange={(event) => {
                  setCatalogSkill(event.target.value);
                  setCatalogPage(0);
                }}
                aria-label="Filter by skill"
                className="min-h-[40px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
              >
                <option value="all">All skills</option>
                {Object.entries(FREELANCE_SKILL_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <select
                value={catalogDifficulty}
                onChange={(event) => {
                  setCatalogDifficulty(event.target.value);
                  setCatalogPage(0);
                }}
                aria-label="Filter by difficulty"
                className="min-h-[40px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
              >
                <option value="all">All difficulty</option>
                <option value="quick">Quick</option>
                <option value="standard">Standard</option>
                <option value="specialist">Specialist</option>
              </select>
              {hasCatalogFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSearch('');
                    setCatalogSkill('all');
                    setCatalogDifficulty('all');
                    setCatalogPage(0);
                  }}
                  className="col-span-2 lg:col-span-1 min-h-[40px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>{filteredCatalog.length.toLocaleString('en-US')} matching templates</span>
            <span className="font-mono tabular-nums">
              Page {safeCatalogPage + 1} / {catalogPageCount}
            </span>
          </div>

          {visibleCatalog.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {visibleCatalog.map((template) => {
                const quote = getFreelanceProjectQuote(market, template.id);
                const capacityFull = activeContracts.length >= availableSlots;
                const canAccept = Boolean(
                  quote?.funded && !capacityFull && !primaryShiftActive && !boardRefreshAvailable
                );
                return (
                  <article
                    key={template.id}
                    className="flex h-full min-w-0 flex-col border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--accent-gold)] truncate">
                          {template.clientName}
                        </div>
                        <h3 className="mt-0.5 text-xs font-semibold leading-snug text-[var(--text-primary)] line-clamp-2">
                          {template.title}
                        </h3>
                      </div>
                      <DifficultyBadge difficulty={template.difficulty} />
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {template.description}
                    </p>
                    <div className="mt-auto pt-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px]">
                        <span className="text-[var(--text-muted)] truncate">
                          {template.workUnitsRequired} stg · {FREELANCE_SKILL_LABELS[template.skillId]}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-[var(--accent-gold-bright)] shrink-0">
                          {quote ? formatUsd(quote.estimatedNet, state.settings) : '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!canAccept}
                        onClick={() => onAcceptCatalogue(template.id)}
                        className={`min-h-[38px] w-full border px-2.5 text-[11px] font-semibold transition-colors ${
                          canAccept
                            ? 'border-[var(--border-gold)] bg-[var(--bg-elevated)] text-[var(--accent-champagne)] hover:border-[var(--accent-gold)] cursor-pointer'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                        }`}
                      >
                        {primaryShiftActive
                          ? 'Shift active'
                          : boardRefreshAvailable
                            ? 'Refresh board'
                            : capacityFull
                              ? 'Slots full'
                              : quote?.funded
                                ? 'Accept'
                                : 'Unfunded'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
              No catalogue projects match these filters.
            </div>
          )}

          {catalogPageCount > 1 && (
            <div className="flex items-center justify-between border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs">
              <button
                type="button"
                disabled={safeCatalogPage === 0}
                onClick={() => setCatalogPage((p) => Math.max(0, p - 1))}
                className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Previous
              </button>
              <span className="text-[var(--text-muted)]">8 per page</span>
              <button
                type="button"
                disabled={safeCatalogPage >= catalogPageCount - 1}
                onClick={() => setCatalogPage((p) => Math.min(catalogPageCount - 1, p + 1))}
                className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* DESK 3: CLIENTS & AI LEAGUE */}
      {desk === 'clients' && (
        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] items-start">
          <section className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Client Network & Budgets
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Trust, repeat business, and available daily budgets
                </p>
              </div>
              <Users className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {clients.slice(0, 6).map((client) => (
                <article
                  key={client.id}
                  className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {client.profile.name}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-secondary)]">
                        {client.profile.specialization}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                        {client.profile.focusSector} ·{' '}
                        {FREELANCE_SKILL_LABELS[client.profile.preferredSkill]} ·{' '}
                        {client.profile.difficultyPreference}
                      </div>
                    </div>
                    {client.repeatBusinessCount > 0 && (
                      <span className="shrink-0 text-[10.5px] font-medium text-[var(--led-operational)]">
                        Repeat
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[10.5px] text-[var(--text-muted)]">
                    <span>Budget</span>
                    <strong className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                      {formatUsd(client.availableBudget, state.settings)}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
                    <span>Trust {client.trustScore}/100</span>
                    <span>
                      {client.completedProjects} done ·{' '}
                      {client.lastReviewRating ? `${client.lastReviewRating}/5` : 'Unrated'}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Target className="h-3.5 w-3.5" aria-hidden="true" /> Sector Demand Pulse
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {leadingDemand.map(({ sectorId, score }) => (
                  <div
                    key={sectorId}
                    className="flex items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-[11px]"
                  >
                    <span className="truncate text-[var(--text-secondary)]">
                      {SECTOR_MAP[sectorId]?.name ?? sectorId}
                    </span>
                    <strong className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                      {score.toFixed(2)}×
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Freelancer AI League
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Simulated rivals shaping project supply & competition
                </p>
              </div>
              <Award className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {rivals.map((rival, index) => (
                <article
                  key={rival.id}
                  className="grid grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-3 py-2.5 first:pt-1 last:pb-1"
                >
                  <div className="flex h-6 w-6 items-center justify-center border border-[var(--border-gold)] bg-[var(--bg-inset)] font-mono text-[10.5px] text-[var(--accent-gold-bright)]">
                    {index + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {rival.profile.name}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        · {rival.profile.title}
                      </span>
                    </div>
                    <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                      {rival.profile.specialization} · {rival.completedProjects} projects · Quality{' '}
                      {rival.averageQuality}/100
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-gold-bright)]">
                      {rival.reputation}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      Rep
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* DESK 4: PORTFOLIO, SKILLS & PAYOUT LEDGER */}
      {desk === 'portfolio' && (
        <div className="space-y-4">
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Professional Portfolio ({portfolio.length})
              </h2>
              <ShieldCheck className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>
            {portfolio.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {portfolio.slice(0, 6).map((item) => (
                  <article
                    key={item.id}
                    className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </h3>
                        <p className="text-[10.5px] text-[var(--text-muted)]">
                          {item.clientName} · {FREELANCE_SKILL_LABELS[item.skillId]}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--accent-gold-bright)]">
                        <Star className="h-3 w-3" aria-hidden="true" /> {item.reviewRating}/5
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      {item.reviewText}
                    </p>
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[10.5px] text-[var(--text-muted)]">
                      <span>
                        Quality {item.qualityScore}/100 · Day {item.completedDay}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[var(--led-operational)]">
                        +{formatUsd(item.netAmount, state.settings)}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="border border-dashed border-[var(--border-default)] p-5 text-center text-xs text-[var(--text-secondary)]">
                Approved projects and client reviews will build your portfolio here.
              </p>
            )}
          </section>

          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr] items-start">
            <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Skill Development
                </h2>
                <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              </div>
              <div className="space-y-3">
                {skills.map((skill) => {
                  const xp = market.skillExperience[skill];
                  const level = analytics.skillLevels[skill];
                  const progress = xp % 100;
                  return (
                    <div key={skill} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--text-secondary)]">
                          {FREELANCE_SKILL_LABELS[skill]}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                          LV {level} · {progress}/100 XP
                        </span>
                      </div>
                      <ProgressBar value={progress} max={100} />
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="min-w-0 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Freelance Payout Ledger
                </h2>
                <FileCheck2 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              </div>
              {recentLedger.length > 0 ? (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {recentLedger.map((entry) => (
                    <article
                      key={entry.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2.5 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                          {entry.title}
                        </div>
                        <div className="text-[10.5px] text-[var(--text-muted)]">
                          {entry.clientName} · Day {entry.dayNumber} · Q{entry.qualityScore} ·{' '}
                          {entry.reviewRating}/5{entry.onTime ? ' · On time' : ''}
                        </div>
                        <div className="text-[10.5px] text-[var(--text-muted)]">
                          Gross {formatUsd(entry.grossAmount, state.settings)} · Fee{' '}
                          {formatUsd(entry.platformFee, state.settings)} (
                          {((entry.platformFeeRate ?? FREELANCE_MARKET_POLICY.platformFeeRate) * 100).toFixed(1)}
                          %)
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono tabular-nums text-xs font-semibold text-[var(--led-operational)]">
                          +{formatUsd(entry.netAmount, state.settings)}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          Net
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="border border-dashed border-[var(--border-default)] p-5 text-center text-xs text-[var(--text-secondary)]">
                  Completed project payments will appear here.
                </p>
              )}
              <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                <span>
                  Gross:{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {formatUsd(market.lifetimeGross, state.settings)}
                  </strong>
                </span>
                <span>
                  Fees:{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {formatUsd(market.lifetimeFees, state.settings)}
                  </strong>
                </span>
                <span>
                  Rate:{' '}
                  <strong className="font-mono text-[var(--accent-gold-bright)]">
                    {(pricing.platformFeeRate * 100).toFixed(1)}%
                  </strong>
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--led-operational)]" aria-hidden="true" />
        <span>
          Freelance income credits Personal Savings only — never TXT payroll or company accounts.
        </span>
        <span className="ml-auto inline-flex items-center gap-1">
          <Zap className="h-3 w-3" aria-hidden="true" /> Offline-ready
        </span>
      </footer>
    </section>
  );
}
