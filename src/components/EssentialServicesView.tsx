import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  ChevronDown,
  Landmark,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {
  BUSINESS_ESSENTIAL_DEPENDENCIES,
  ESSENTIAL_SERVICES,
} from '../engine/data/essentialServices';
import { SECTORS } from '../engine/data/industries';
import {
  getAdministrationCenterCost,
  getEssentialFacilityRehabilitationCost,
  getTaxPolicyEffects,
} from '../engine/gameEngine';
import { formatBN, gt, gte, sub, ZERO, type BigNum } from '../engine/bigNum';
import type {
  EconomicSummary,
  EssentialServiceId,
  EssentialServiceTier,
  GameState,
  NavTab,
  SectorId,
} from '../engine/types';
import type { InfrastructureRouteSection } from '../navigation/routes';
import { formatMoney, getCurrencySymbol } from '../utils/format';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';
import { CausalWorldPanel } from './CausalWorldPanel';
import { InfrastructureMapDiagram } from './visuals/InfrastructureMapDiagram';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type ServiceFilter = 'all' | 'attention' | 'public' | 'private' | 'player';
type InfraTab = 'services' | 'network' | 'gov';

interface EssentialServicesViewProps {
  state: GameState;
  economy: EconomicSummary;
  onActivate: () => void;
  onBuild: (id: EssentialServiceId) => void;
  onRehabilitate?: (id: EssentialServiceId) => void;
  onFundBudget: (fraction: number) => void;
  onBuildAdministration: () => void;
  onTaxRateChange: (rate: number) => void;
  onNavigate?: (tab: NavTab) => void;
  onNavigateSector?: (sectorId: SectorId) => void;
  focusSection?: InfrastructureRouteSection | null;
  onSelectSection?: (section: InfrastructureRouteSection | null) => void;
}

const GROUPS: ReadonlyArray<{ tier: EssentialServiceTier; short: string; title: string }> = [
  { tier: 1, short: 'T1', title: 'Survival Essentials' },
  { tier: 2, short: 'T2', title: 'Basic Utilities' },
  { tier: 3, short: 'T3', title: 'Public Infrastructure' },
  { tier: 4, short: 'T4', title: 'Social Services' },
  { tier: 5, short: 'T5', title: 'Economic Infrastructure' },
];

const GROUP_BY_TIER = Object.fromEntries(GROUPS.map((g) => [g.tier, g])) as Record<
  EssentialServiceTier,
  { tier: EssentialServiceTier; short: string; title: string }
>;

const SECTOR_LABEL_MAP = Object.fromEntries(SECTORS.map((s) => [s.id, s.shortName])) as Record<SectorId, string>;

const DEPENDENT_SECTORS_BY_SERVICE: Record<EssentialServiceId, SectorId[]> = (() => {
  const out = {} as Record<EssentialServiceId, SectorId[]>;
  for (const service of ESSENTIAL_SERVICES) out[service.id] = [];
  for (const [sectorId, deps] of Object.entries(BUSINESS_ESSENTIAL_DEPENDENCIES)) {
    for (const dep of deps) {
      if (out[dep]) out[dep].push(sectorId as SectorId);
    }
  }
  return out;
})();

const number = (value: number): string =>
  Number.isFinite(value)
    ? new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value)
    : '—';

function statusFor(coverage: number, facilities: number): { label: string; className: string } {
  if (facilities <= 0) {
    return {
      label: 'Not built',
      className: 'text-[var(--text-muted)] border-[var(--border-subtle)] bg-[var(--bg-inset)]',
    };
  }
  if (coverage < 70) {
    return {
      label: 'Shortage',
      className: 'text-[#FFFFFF] border-[#FFFFFF]/40 bg-[#27272A]',
    };
  }
  if (coverage < 95) {
    return {
      label: 'Constrained',
      className: 'text-[#E8C875] border-[#735D24] bg-[#D4AF37]/10',
    };
  }
  return {
    label: 'Stable',
    className: 'text-[#D4AF37] border-[#D4AF37]/45 bg-[#D4AF37]/12',
  };
}

export function EssentialServicesView({
  state,
  economy,
  onActivate,
  onBuild,
  onRehabilitate,
  onFundBudget,
  onBuildAdministration,
  onTaxRateChange,
  onNavigate,
  onNavigateSector,
  focusSection = null,
  onSelectSection,
}: EssentialServicesViewProps) {
  const model = economy.essentialServices;
  const essentialState = state.essentialServices;

  const [infraTab, setInfraTab] = useState<InfraTab>(() =>
    focusSection === 'public-budget' || focusSection === 'administration' ? 'gov' : 'services'
  );
  const [filter, setFilter] = useState<ServiceFilter>('all');
  const [tierFilter, setTierFilter] = useState<'all' | EssentialServiceTier>('all');
  const [pendingTransferFraction, setPendingTransferFraction] = useState<number | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<EssentialServiceId | null>(() =>
    focusSection && focusSection !== 'public-budget' && focusSection !== 'administration'
      ? focusSection
      : null
  );

  const causalActionId = infraTab === 'gov' ? 'build_admin_center' : 'build_essential_facility';
  const causalPayload = useMemo(
    () => (infraTab === 'gov' ? {} : { serviceId: selectedServiceId ?? 'electricity' }),
    [infraTab, selectedServiceId]
  );
  const {
    readiness: causalReadiness,
    isStale: causalStale,
    staleReason: causalStaleReason,
    revalidate: revalidateCausal,
  } = useCausalReadiness(state, causalActionId, causalPayload);

  useEffect(() => {
    if (!focusSection) return;
    if (focusSection === 'public-budget' || focusSection === 'administration') {
      setInfraTab('gov');
    } else {
      setInfraTab('services');
      setSelectedServiceId(focusSection);
      setFilter('all');
      setTierFilter('all');
    }
    const targetId = `infra-${focusSection}`;
    const timer = window.setTimeout(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 90);
    return () => window.clearTimeout(timer);
  }, [focusSection]);

  const filteredServices = useMemo(() => {
    return ESSENTIAL_SERVICES.filter((service) => {
      if (tierFilter !== 'all' && service.tier !== tierFilter) return false;
      const metric = model.services[service.id];
      if (filter === 'attention') return model.enabled && metric.coveragePct < 95;
      if (filter === 'public') return service.publiclyFunded;
      if (filter === 'private') return !service.publiclyFunded;
      if (filter === 'player') return metric.playerFacilities > 0;
      return true;
    });
  }, [filter, tierFilter, model.enabled, model.services]);

  const attentionCount = useMemo(
    () => (model.enabled ? ESSENTIAL_SERVICES.filter((s) => model.services[s.id].coveragePct < 95).length : 0),
    [model.enabled, model.services]
  );

  const avgCoverage = useMemo(() => {
    if (!model.enabled) return null;
    return (
      ESSENTIAL_SERVICES.reduce((sum, def) => sum + model.services[def.id].coveragePct, 0) /
      ESSENTIAL_SERVICES.length
    );
  }, [model.enabled, model.services]);

  const taxPercent = (essentialState.taxRate * 100).toFixed(1);
  const taxPolicy = getTaxPolicyEffects(essentialState.taxRate);
  const adminCost = getAdministrationCenterCost(essentialState.administrationCenters);
  const populationGrowthIsPositive = gt(model.populationGrowthPerDay, ZERO);
  const netMigration = sub(model.immigrationPerDay, model.emigrationPerDay);
  const hasCompany = economy.totalBusinessesOwned > 0;

  const formatWorldAmount = (value: BigNum): string =>
    formatBN(value, state.settings.numberFormat, {
      compact: true,
      decimals: 1,
      currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
    });

  const handleSelectMapService = (id: EssentialServiceId) => {
    setInfraTab('services');
    setSelectedServiceId(id);
    setFilter('all');
    setTierFilter('all');
    onSelectSection?.(id);
    window.setTimeout(() => {
      document.getElementById(`infra-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-3">
      <ModuleBanner
        compact
        imageSrc={VISUAL_ASSETS.essentialInfrastructure}
        imageAlt="Modern sustainable metropolis with hydroelectric dam, transit bridges, and power grid at dusk"
        kicker="World Systems · Infrastructure"
        title="Universal Basic Needs & Essential Services"
        description="Physical utilities, public institutions, and economic networks responding to funding, tax policy, and upstream dependencies."
        rightSlot={
          <div className="inline-flex items-center gap-2 rounded-md border border-white/25 bg-black/50 px-2.5 py-1.5 text-[11px] font-medium text-[#E8C875] whitespace-nowrap shrink-0">
            <Activity className="w-3.5 h-3.5 text-[#E8C875] shrink-0" aria-hidden="true" />
            <span>{model.enabled ? 'Simulation Active' : 'Inactive'}</span>
          </div>
        }
      />

      {!model.enabled && (
        <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 rounded-lg border border-[var(--accent-gold)]/45 bg-[var(--bg-surface)] px-3.5 py-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--accent-champagne)]">
                Infrastructure simulation is currently inactive
              </div>
              <p className="text-[11px] leading-snug text-[var(--text-muted)]">
                Saves cashflow while inactive. Activating bootstraps NPC baseline facilities and an isolated NPC reserve.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onActivate}
            className="inline-flex items-center justify-center rounded-md bg-[var(--accent-gold)] px-3.5 py-2 text-[11px] font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Activate essential-services simulation
          </button>
        </section>
      )}

      {/* Compact Primary KPI Strip */}
      <section
        aria-label="Infrastructure Summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]"
      >
        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Population</div>
          <div
            aria-label="Settlement population"
            className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate"
          >
            {formatBN(essentialState.population, state.settings.numberFormat, { compact: false, decimals: 2 })}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            {populationGrowthIsPositive ? '+' : ''}
            {formatBN(model.populationGrowthPerDay, state.settings.numberFormat, { compact: true })} / day
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Household welfare</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {model.welfarePct.toFixed(1)}%
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)]/50">
            <div className="h-full bg-[var(--accent-gold)]" style={{ width: `${Math.min(100, Math.max(0, model.welfarePct))}%` }} />
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Public treasury balance</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)] truncate">
            {formatMoney(model.publicBudget, state.settings)}
          </div>
          <div className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] truncate">
            Player {formatMoney(model.playerPublicTreasury, state.settings)} · NPC{' '}
            {formatMoney(model.npcPublicReserve, state.settings)}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3 py-2.5 min-w-0">
          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] truncate">Average service coverage</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            {avgCoverage !== null ? `${number(avgCoverage)}%` : '—'}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] truncate">
            {model.enabled
              ? attentionCount > 0
                ? `${attentionCount} service(s) below 95%`
                : 'All 12 services stable'
              : 'Activate to calculate'}
          </div>
        </div>
      </section>

      {/* Primary Infrastructure Command Tabs */}
      <div
        role="tablist"
        aria-label="Essential services sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        {(
          [
            {
              id: 'services',
              label: `Services (${ESSENTIAL_SERVICES.length})`,
              badge: attentionCount > 0 ? `${attentionCount} alert` : undefined,
            },
            { id: 'network', label: 'Network & World' },
            { id: 'gov', label: 'Gov & Budget' },
          ] as Array<{ id: InfraTab; label: string; badge?: string }>
        ).map((tab) => {
          const active = infraTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setInfraTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="rounded px-1.5 py-0.5 text-[9px] font-semibold bg-[#D4AF37]/15 text-[#E8C875] border border-[#735D24]">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: SERVICES CATALOG */}
      {infraTab === 'services' && (
        <div className="space-y-2.5" role="tabpanel" aria-label="Essential services catalog">
          {/* Compact Filter + Tier Bar */}
          <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                ['all', `All (${ESSENTIAL_SERVICES.length})`],
                ['attention', `Attention (${attentionCount})`],
                ['public', 'Public'],
                ['private', 'Private'],
                ['player', 'Player'],
              ] as Array<[ServiceFilter, string]>).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded border px-2 py-1 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    filter === key
                      ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/45'
                  }`}
                >
                  {label}
                </button>
              ))}
              {selectedServiceId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedServiceId(null);
                    onSelectSection?.(null);
                  }}
                  className="ml-1 text-[10px] sm:text-[11px] text-[var(--accent-gold)] hover:text-[var(--accent-champagne)] cursor-pointer whitespace-nowrap"
                >
                  Clear highlight
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
              <button
                type="button"
                onClick={() => setTierFilter('all')}
                className={`rounded border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tierFilter === 'all'
                    ? 'border-[var(--accent-gold)]/80 bg-[var(--accent-gold)]/15 text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Tiers
              </button>
              {GROUPS.map((g) => (
                <button
                  key={g.tier}
                  type="button"
                  title={`Tier ${g.tier}: ${g.title}`}
                  onClick={() => setTierFilter(g.tier)}
                  className={`rounded border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    tierFilter === g.tier
                      ? 'border-[var(--accent-gold)]/80 bg-[var(--accent-gold)]/15 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {g.short}
                </button>
              ))}
            </div>
          </section>

          {selectedServiceId && (
            <CausalReadinessNotice
              readiness={causalReadiness}
              isStale={causalStale}
              staleReason={causalStaleReason}
              onRevalidate={revalidateCausal}
              compact
            />
          )}

          {filteredServices.length === 0 ? (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-center text-xs text-[var(--text-muted)]">
              No essential services match this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredServices.map((def) => {
                const metric = model.services[def.id];
                const group = GROUP_BY_TIER[def.tier];
                const status = model.enabled
                  ? statusFor(metric.coveragePct, metric.facilities)
                  : {
                      label: 'Inactive',
                      className: 'text-[var(--text-muted)] border-[var(--border-subtle)] bg-[var(--bg-inset)]',
                    };
                const funds = def.publiclyFunded ? model.publicBudget : state.cash;
                const canBuild = gte(funds, metric.nextFacilityCost);
                const rehabCost = getEssentialFacilityRehabilitationCost(state, def.id);
                const needsRehab = metric.playerFacilities > 0 && gt(rehabCost, ZERO);
                const canRehab = needsRehab && gte(funds, rehabCost);
                const dependencyNames = def.dependencies.map(
                  (dep) => ESSENTIAL_SERVICES.find((service) => service.id === dep.serviceId)?.name ?? dep.serviceId
                );
                const dependentSectors = DEPENDENT_SECTORS_BY_SERVICE[def.id] ?? [];
                const isSelected = selectedServiceId === def.id;
                const utilizationPct =
                  model.enabled && metric.capacityPerDay > 0
                    ? `${Math.min(100, (metric.productionPerDay / metric.capacityPerDay) * 100).toFixed(0)}%`
                    : '—';

                return (
                  <article
                    id={`infra-${def.id}`}
                    key={def.id}
                    className={`flex flex-col gap-1.5 rounded-lg border bg-[var(--bg-surface)] p-2.5 transition-colors ${
                      isSelected ? 'border-[var(--accent-gold-bright)]' : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.14em] text-[var(--accent-gold)] leading-tight">
                          <span>{group.short} · P{def.priority}</span>
                          <span className="text-[var(--text-muted)]">·</span>
                          <span className="text-[var(--text-muted)] truncate">
                            {def.publiclyFunded ? 'Public' : 'Private'}
                          </span>
                        </div>
                        <h3 className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                          {def.name}
                        </h3>
                        <p
                          title={def.description}
                          className="text-[10px] leading-tight text-[var(--text-muted)] line-clamp-1"
                        >
                          {def.description}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-medium ${status.className}`}>
                        {status.label}
                      </span>
                    </div>

                    {/* Compact 3×2 Metric Matrix */}
                    <div className="grid grid-cols-3 gap-px overflow-hidden rounded-md bg-[var(--border-subtle)]/70 border border-[var(--border-subtle)]/70">
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[9px] text-[var(--text-muted)] truncate">Fac</span>
                          <span className="text-[8px] text-[var(--text-muted)] truncate">
                            {metric.facilities - metric.playerFacilities}/{metric.playerFacilities}
                          </span>
                        </div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)]">
                          {metric.facilities}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[9px] text-[var(--text-muted)] truncate">Cap/d</span>
                          <span className="text-[8px] text-[var(--text-muted)] truncate">{utilizationPct}</span>
                        </div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)] truncate">
                          {number(metric.capacityPerDay)}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[9px] text-[var(--text-muted)] truncate">Cov</span>
                          <span className="text-[8px] text-[var(--text-muted)] truncate">
                            {model.enabled ? `${metric.dependencyCoveragePct.toFixed(0)}%` : '—'}
                          </span>
                        </div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)]">
                          {model.enabled ? `${metric.coveragePct.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="text-[9px] text-[var(--text-muted)] truncate leading-tight">Reliability</div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)]">
                          {model.enabled ? `${metric.reliabilityPct.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="text-[9px] text-[var(--text-muted)] truncate leading-tight">Condition</div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)]">
                          {metric.facilities > 0 ? `${metric.conditionPct.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-[var(--bg-inset)] px-2 py-1 min-w-0">
                        <div className="text-[9px] text-[var(--text-muted)] truncate leading-tight">Funding</div>
                        <div className="font-mono text-xs tabular-nums leading-tight text-[var(--text-primary)]">
                          {model.enabled ? `${metric.fundingPct.toFixed(0)}%` : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Supply / Demand Bar */}
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] leading-tight">
                        <span className="text-[var(--text-muted)]">Supply / demand</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)] truncate">
                          {model.enabled
                            ? `${number(metric.supplyPerDay)} / ${number(metric.demandPerDay)} ${def.unit}`
                            : 'Not calculated'}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)]/50">
                        <div
                          className={`h-full ${
                            metric.coveragePct < 70
                              ? 'bg-[#A1A1AA]'
                              : metric.coveragePct < 95
                                ? 'bg-[#A88932]'
                                : 'bg-[var(--accent-gold)]'
                          }`}
                          style={{ width: `${model.enabled ? Math.min(100, metric.coveragePct) : 0}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[9px] leading-tight text-[var(--text-muted)]">
                        <span className="truncate">Loss {model.enabled ? number(metric.distributionLossesPerDay) : '—'}</span>
                        <span className="truncate">Unmet {model.enabled ? number(metric.unmetDemandPerDay) : '—'}</span>
                        <span className="truncate">
                          Res {model.enabled ? `${number(metric.reserveUnits)}/${number(metric.reserveCapacity)}` : '—'}
                        </span>
                      </div>
                    </div>

                    {/* Compact Cost & Dependencies */}
                    <div className="space-y-0.5 border-t border-[var(--border-subtle)]/70 pt-1.5 text-[9px] leading-tight">
                      <div className="grid grid-cols-2 gap-x-2">
                        <div className="truncate text-[var(--text-muted)]" title={`Operating & personnel (${number(metric.personnelRequired)} staff)`}>
                          OPEX{' '}
                          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                            {formatMoney(metric.operatingCostPerSec, state.settings)} · {formatMoney(metric.personnelCostPerSec, state.settings)}/s
                          </span>
                        </div>
                        <div className="truncate text-right text-[var(--text-muted)]" title="Maintenance & depreciation per second">
                          Mnt{' '}
                          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                            {formatMoney(metric.maintenanceCostPerSec, state.settings)} · {formatMoney(metric.depreciationCostPerSec, state.settings)}/s
                          </span>
                        </div>
                      </div>
                      <div className="text-[var(--text-muted)] truncate" title={dependencyNames.join(' · ') || 'None (root utility)'}>
                        Inputs:{' '}
                        <span className="text-[var(--text-secondary)]">
                          {dependencyNames.length ? dependencyNames.join(' · ') : 'Root utility'}
                        </span>
                      </div>
                      {dependentSectors.length > 0 && (
                        <div className="flex items-center gap-1 overflow-hidden">
                          <span className="text-[var(--text-muted)] shrink-0">Impacts:</span>
                          {dependentSectors.slice(0, 3).map((sectorId) =>
                            onNavigateSector ? (
                              <button
                                key={sectorId}
                                type="button"
                                onClick={() => onNavigateSector(sectorId)}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] leading-none text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/55 hover:text-[var(--accent-champagne)] cursor-pointer whitespace-nowrap"
                              >
                                {SECTOR_LABEL_MAP[sectorId] ?? sectorId}
                              </button>
                            ) : (
                              <span
                                key={sectorId}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-1.5 py-0.5 text-[9px] leading-none text-[var(--text-secondary)] whitespace-nowrap"
                              >
                                {SECTOR_LABEL_MAP[sectorId] ?? sectorId}
                              </span>
                            )
                          )}
                          {dependentSectors.length > 3 && (
                            <span
                              title={dependentSectors.slice(3).map((id) => SECTOR_LABEL_MAP[id] ?? id).join(', ')}
                              className="text-[9px] text-[var(--text-muted)] shrink-0"
                            >
                              +{dependentSectors.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Action Footer */}
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-1.5">
                      <div className="min-w-0">
                        <div className="text-[9px] text-[var(--text-muted)] leading-none">
                          Next · {def.publiclyFunded ? 'Treasury' : 'Cash'}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-gold-bright)] truncate">
                          {formatMoney(metric.nextFacilityCost, state.settings)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {needsRehab && onRehabilitate && (
                          <button
                            type="button"
                            disabled={!canRehab}
                            onClick={() => onRehabilitate(def.id)}
                            className="rounded border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1.5 text-[10px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/60 hover:text-[var(--accent-champagne)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            Rehabilitate ({formatMoney(rehabCost, state.settings)})
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!canBuild}
                          onClick={() => onBuild(def.id)}
                          className={`rounded px-2.5 py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                            canBuild
                              ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] opacity-60 cursor-not-allowed'
                          }`}
                        >
                          Construct facility
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Collapsible Simulation Rules */}
          <details className="group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
            <summary className="flex items-center justify-between gap-2 cursor-pointer list-none text-[var(--text-secondary)] hover:text-[var(--accent-champagne)]">
              <span className="inline-flex items-center gap-2 font-semibold">
                <Wrench className="w-3.5 h-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Simulation rules</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="mt-2 leading-relaxed border-t border-[var(--border-subtle)]/70 pt-2">
              Household demand is served first, then essential infrastructure inputs, and then business demand.
              Private cash liquidity funds Priority 1 utilities before Priority 2 and 3 facilities. Unfunded operations
              reduce reliability and degrade asset condition until rehabilitated. NPC opening reserves are strictly
              excluded from player assets and net worth.
            </p>
          </details>
        </div>
      )}

      {/* TAB 2: NETWORK & WORLD */}
      {infraTab === 'network' && (
        <div className="space-y-2.5" role="tabpanel" aria-label="Dependency network and world economy">
          {onNavigate && (
            <section className={`grid gap-2 ${hasCompany ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
              {[
                { tab: 'operations' as NavTab, title: 'Supply Chains', note: 'Utility bottlenecks & freight' },
                { tab: 'empire' as NavTab, title: 'Business Empire', note: 'Sector demand & continuity' },
                { tab: 'workforce' as NavTab, title: 'Workforce & HR', note: 'Labor pool & staffing' },
                { tab: 'research' as NavTab, title: 'Research Lab', note: 'Lab power & water loads' },
              ]
                .filter((item) => hasCompany || item.tab !== 'workforce')
                .map((item) => (
                  <button
                    key={item.tab}
                    type="button"
                    onClick={() => onNavigate(item.tab)}
                    className="group flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-left hover:border-[var(--accent-gold)]/55 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-champagne)] truncate">
                        {item.title}
                      </div>
                      <div className="truncate text-[10px] text-[var(--text-muted)]">{item.note}</div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                  </button>
                ))}
            </section>
          )}

          {/* Interactive 12-Service Dependency Graph */}
          <InfrastructureMapDiagram
            economy={economy}
            selectedServiceId={selectedServiceId}
            onSelectService={handleSelectMapService}
          />

          {/* NPC World Economy — Compact 6×2 Desktop Grid */}
          {model.enabled && (
            <section className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                  NPC World Economy · Aggregate Flows
                </div>
                <span className="hidden sm:inline text-[10px] text-[var(--text-muted)]">
                  Separated from player net worth &amp; cash
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]">
                {[
                  ['NPC GDP / day', formatWorldAmount(model.worldEconomy.gdpPerDay)],
                  ['Disposable / day', formatWorldAmount(model.worldEconomy.householdDisposableIncomePerDay)],
                  ['Consumption / day', formatWorldAmount(model.worldEconomy.householdConsumptionPerDay)],
                  ['Savings / day', formatWorldAmount(model.worldEconomy.householdSavingsPerDay)],
                  ['Employment rate', `${model.worldEconomy.employmentRatePct.toFixed(1)}%`],
                  ['Total employed', formatBN(model.worldEconomy.employedPopulation, state.settings.numberFormat, { compact: true })],
                  ['Unemployed', formatBN(model.worldEconomy.unemployedPopulation, state.settings.numberFormat, { compact: true })],
                  ['Unemployment', `${model.worldEconomy.unemploymentRatePct.toFixed(1)}%`],
                  ['Tax-to-GDP', `${(model.worldEconomy.taxToGdpPct * 100).toFixed(1)}%`],
                  ['Saving rate', `${model.worldEconomy.householdSavingRatePct.toFixed(1)}%`],
                  ['Life expectancy', `${model.worldEconomy.lifeExpectancyYears.toFixed(1)} yrs`],
                  ['Tax factor', `${(model.taxPolicyFactor * 100).toFixed(0)}%`],
                ].map(([label, value]) => (
                  <div key={label} className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                    <div className="text-[9px] text-[var(--text-muted)] truncate">{label}</div>
                    <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-primary)] truncate">{value}</div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Demographic Metrics — Compact 6×2 Desktop Grid */}
          <section className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
              Demographics &amp; Fiscal Base
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]">
              {[
                ['Children', model.children],
                ['Working age', model.workingAge],
                ['Elderly', model.elderly],
                ['Labor force', model.laborForce],
                ['Births / day', model.birthsPerDay],
                ['Deaths / day', model.deathsPerDay],
                ['Immigration / d', model.immigrationPerDay],
                ['Emigration / d', model.emigrationPerDay],
              ].map(([label, value]) => (
                <div key={label as string} className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                  <div className="text-[9px] text-[var(--text-muted)] truncate">{label as string}</div>
                  <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-primary)] truncate">
                    {formatBN(value as BigNum, state.settings.numberFormat, { compact: true })}
                  </div>
                </div>
              ))}
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[9px] text-[var(--text-muted)] truncate">Demand index</div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--accent-gold-bright)] truncate">
                  {formatBN(model.customerDemandMultiplier, state.settings.numberFormat, { compact: true })}×
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[9px] text-[var(--text-muted)] truncate">Dependency</div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-primary)] truncate">
                  {model.dependencyRatio.toFixed(2)} : 1
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[9px] text-[var(--text-muted)] truncate">Net migration / d</div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-primary)] truncate">
                  {gt(netMigration, ZERO) ? '+' : ''}
                  {formatBN(netMigration, state.settings.numberFormat, { compact: true })}
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[9px] text-[var(--text-muted)] truncate">Tax inflow / s</div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-primary)] truncate">
                  {formatMoney(model.taxRevenuePerSec, state.settings)}/s
                </div>
                <div className="text-[9px] text-[var(--text-muted)] truncate">
                  You {formatMoney(model.playerTaxRevenuePerSec, state.settings)}/s
                </div>
              </div>
            </div>
          </section>

          <CausalWorldPanel state={state} />
        </div>
      )}

      {/* TAB 3: GOV & BUDGET (Side-by-Side on Desktop) */}
      {infraTab === 'gov' && (
        <div
          role="tabpanel"
          aria-label="Government administration and public budget"
          className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch"
        >
          {/* Tier 6 Government, Law & Public Administration */}
          <section
            id="infra-administration"
            className={`flex flex-col rounded-lg border bg-[var(--bg-surface)] p-4 space-y-3 ${
              focusSection === 'administration' ? 'border-[var(--accent-gold-bright)]' : 'border-[var(--border-subtle)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
                  <Landmark className="w-4 h-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span className="truncate">Government &amp; Public Admin · T6</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  Institutional capacity for taxation, permits, law, land records, and disaster coordination.
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {model.administrationCenters} {model.administrationCenters === 1 ? 'center' : 'centers'}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  {number(model.administrationPersonnelCount)} staff
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-[var(--border-subtle)]/70 border border-[var(--border-subtle)]/70">
              {[
                ['Tax administration', model.administrationEfficiencyPct],
                ['Licensing & permits', model.permitCoveragePct],
                ['Environmental compliance', model.environmentalCompliancePct],
                ['Land & disaster readiness', (model.landAdministrationPct + model.disasterReadinessPct) / 2],
              ].map(([label, value]) => (
                <div key={String(label)} className="bg-[var(--bg-inset)] px-3 py-2">
                  <div className="text-[10px] text-[var(--text-muted)]">{label}</div>
                  <div className="mt-0.5 font-mono text-sm text-[var(--text-primary)]">{Number(value).toFixed(1)}%</div>
                </div>
              ))}
            </div>

            <CausalReadinessNotice
              readiness={causalReadiness}
              isStale={causalStale}
              staleReason={causalStaleReason}
              onRevalidate={revalidateCausal}
              compact
            />

            <div className="mt-auto flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-t border-[var(--border-subtle)]/70 pt-3">
              <div className="space-y-1 min-w-0">
                <label htmlFor="essential-tax-rate" className="block text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  Public tax rate
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    id="essential-tax-rate"
                    value={taxPercent}
                    onChange={(event) => onTaxRateChange(Number(event.target.value) / 100)}
                    className="rounded border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  >
                    {[0, 1, 2, 3, 5, 10, 15, 20, 25].map((rate) => (
                      <option key={rate} value={rate.toFixed(1)}>
                        {rate.toFixed(1)}%
                      </option>
                    ))}
                  </select>
                  <span className="text-[10px] text-[var(--text-muted)] leading-snug">
                    Eff. {(taxPolicy.adminEfficiencyFactor * 100).toFixed(0)}% · Demand{' '}
                    {(taxPolicy.demandFactor * 100).toFixed(0)}%
                    {essentialState.taxRate < 0.01
                      ? ' (underfunded)'
                      : essentialState.taxRate > 0.1
                        ? ' (fiscal drag)'
                        : ' (balanced)'}
                  </span>
                </div>
              </div>
              <div className="shrink-0 sm:text-right">
                <div className="mb-1 text-[10px] font-mono text-[var(--accent-gold-bright)]">
                  Next · {formatMoney(adminCost, state.settings)}
                </div>
                <button
                  type="button"
                  disabled={!gte(model.publicBudget, adminCost)}
                  onClick={onBuildAdministration}
                  className="rounded-md border border-[var(--accent-gold)]/55 bg-[var(--bg-inset)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/15 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap"
                >
                  Construct administration center
                </button>
              </div>
            </div>
          </section>

          {/* Public Funding & Two-Step Confirmation */}
          <section
            id="infra-public-budget"
            className={`flex flex-col rounded-lg border bg-[var(--bg-surface)] p-4 space-y-3 ${
              focusSection === 'public-budget' ? 'border-[var(--accent-gold-bright)]' : 'border-[var(--border-subtle)]'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
                <ArrowDownUp className="w-4 h-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Public Funding &amp; Sustainability</span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                Transfers from Corporate Cash to the Public Treasury are one-way restricted grants
                recorded in your accounting ledger and excluded from the NPC opening reserve.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-[var(--border-subtle)]/70 border border-[var(--border-subtle)]/70">
              <div className="bg-[var(--bg-inset)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Public OPEX</div>
                <div className="mt-0.5 font-mono text-sm text-[var(--text-primary)]">
                  {formatMoney(model.publicOperatingCostPerSec, state.settings)}/s
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Public maintenance</div>
                <div className="mt-0.5 font-mono text-sm text-[var(--text-primary)]">
                  {formatMoney(model.publicMaintenanceCostPerSec, state.settings)}/s
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Private OPEX</div>
                <div className="mt-0.5 font-mono text-sm text-[var(--text-primary)]">
                  {formatMoney(model.privateOperatingCostPerSec, state.settings)}/s
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] px-3 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Private maintenance</div>
                <div className="mt-0.5 font-mono text-sm text-[var(--text-primary)]">
                  {formatMoney(model.privateMaintenanceCostPerSec, state.settings)}/s
                </div>
              </div>
            </div>

            <div className="mt-auto space-y-2 border-t border-[var(--border-subtle)]/70 pt-3">
              <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                Corporate grant to public treasury
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[0.1, 0.25, 0.5].map((fraction) =>
                  pendingTransferFraction === fraction ? (
                    <div
                      key={fraction}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent-gold)] bg-[var(--bg-inset)] p-1"
                    >
                      <span className="px-1.5 text-[11px] text-[var(--text-secondary)]">
                        Send {Math.round(fraction * 100)}%?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onFundBudget(fraction);
                          setPendingTransferFraction(null);
                        }}
                        className="rounded bg-[var(--accent-gold)] px-2 py-1 text-[10px] font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingTransferFraction(null)}
                        className="rounded border border-[var(--border-default)] px-2 py-1 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      key={fraction}
                      type="button"
                      disabled={!gt(state.cash, ZERO)}
                      onClick={() => setPendingTransferFraction(fraction)}
                      className="rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/60 hover:text-[var(--accent-champagne)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      Transfer {Math.round(fraction * 100)}% of cash
                    </button>
                  )
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

