import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Factory,
  Globe2,
  Landmark,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { GameState, SectorId } from '../engine/types';
import { SECTORS } from '../engine/data/industries';
import { computeGlobalCorporateUniverse, type GlobalCorporateCompanyMetrics } from '../engine/globalCorporateUniverse';
import { MARKET_EXCHANGE_MAP } from '../engine/capitalMarkets';
import { getMarketFxToUsd } from '../engine/marketMicrostructure';
import { mulScalar, toNumberClamped } from '../engine/bigNum';
import { formatMoney } from '../utils/format';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface GlobalCorporateUniverseViewProps {
  state: GameState;
}

type OwnershipFilter = 'all' | 'public' | 'private';
type MobilePane = 'catalogue' | 'dossier';

const usdBillions = (value: number): string =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value * 1_000_000_000);

const healthTone: Record<GlobalCorporateCompanyMetrics['financialHealth'], string> = {
  strong: 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#D4AF37]',
  stable: 'border-[#3F3F46] bg-[#1C1C1E] text-[#FFFFFF]',
  watch: 'border-[#735D24] bg-[#D4AF37]/10 text-[#E8C875]',
  distressed: 'border-[#FFFFFF]/40 bg-[#27272A] text-[#FFFFFF]',
};

const scaleLabel: Record<GlobalCorporateCompanyMetrics['profile']['scaleTier'], string> = {
  'global-leader': 'Global leader',
  'large-incumbent': 'Large incumbent',
  'sector-specialist': 'Sector specialist',
  challenger: 'Challenger',
};

const sectorName = (sectorId: SectorId): string =>
  SECTORS.find((sector) => sector.id === sectorId)?.name ?? sectorId;

export function GlobalCorporateUniverseView({ state }: GlobalCorporateUniverseViewProps) {
  const [query, setQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'all' | SectorId>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobilePane, setMobilePane] = useState<MobilePane>('catalogue');
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const [page, setPage] = useState(0);

  const snapshot = useMemo(
    () => computeGlobalCorporateUniverse(state.worldTime),
    [state.worldTime.elapsedSeconds]
  );
  const filteredCompanies = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return snapshot.companies
      .filter((company) => sectorFilter === 'all' || company.profile.sectorId === sectorFilter)
      .filter((company) => ownershipFilter === 'all' || company.profile.ownership === ownershipFilter)
      .filter((company) => !normalizedQuery || [
        company.profile.name,
        company.profile.ticker ?? '',
        company.profile.subIndustry,
        company.profile.headquarters,
        company.profile.region,
      ].some((value) => value.toLowerCase().includes(normalizedQuery)))
      .sort((a, b) => b.revenueUsdBn - a.revenueUsdBn || a.profile.name.localeCompare(b.profile.name));
  }, [snapshot.companies, query, sectorFilter, ownershipFilter]);

  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(filteredCompanies.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const displayedCompanies = filteredCompanies.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const selected = filteredCompanies.find((company) => company.profile.id === selectedId)
    ?? filteredCompanies[0];
  const selectedListing = selected?.profile.marketListingId
    ? state.capitalMarkets.listings.find((listing) => listing.id === selected.profile.marketListingId)
    : undefined;
  const selectedExchange = selectedListing ? MARKET_EXCHANGE_MAP[selectedListing.exchangeId] : undefined;
  const selectedMarketCap = selectedListing && selectedExchange
    ? mulScalar(
        selectedListing.price,
        selectedListing.sharesOutstanding * getMarketFxToUsd(state.capitalMarkets.microstructure, selectedExchange.currency)
      )
    : null;

  const handleSelectCompany = (id: string) => {
    setSelectedId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobilePane('dossier');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 pb-2">
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[96px]"
        imageSrc={VISUAL_ASSETS.metropolisCivilization}
        imageAlt="Futuristic black-and-gold metropolitan skyline spanning a calm harbor at night"
        objectPosition="72% 46%"
        kicker="World Economy · Corporate Competition"
        title="Global Corporate Universe"
        description="Living catalogue of fictional global firms calibrated to industry economics and competitive dynamics."
        rightSlot={
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D4AF37]/45 bg-[#101114]/90 px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#E8C875] whitespace-nowrap">
            <Activity className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
            {snapshot.cyclePhase} cycle
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Companies</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-base sm:text-lg font-semibold text-[var(--accent-champagne)]">{snapshot.companyCount.toLocaleString('en-US')}</span>
            <span className="hidden sm:inline truncate text-[9.5px] text-[var(--text-muted)]">Fictional entities</span>
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <Globe2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Sectors</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-base sm:text-lg font-semibold text-[var(--accent-champagne)]">{snapshot.sectorCount} / {SECTORS.length}</span>
            <span className="hidden sm:inline truncate text-[9.5px] text-[var(--text-muted)]">All modeled</span>
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Public</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="font-mono text-base sm:text-lg font-semibold text-[var(--accent-champagne)]">{snapshot.listedCompanyCount}</span>
            <span className="hidden sm:inline truncate text-[9.5px] text-[var(--text-muted)]">Simulated equities</span>
          </div>
        </div>
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
          <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            <Landmark className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Modeled revenue</span>
          </div>
          <div className="mt-0.5 flex items-baseline justify-between gap-2">
            <span className="truncate font-mono text-base sm:text-lg font-semibold text-[var(--accent-champagne)]">{usdBillions(snapshot.aggregateRevenueUsdBn)}</span>
            <span className="hidden sm:inline truncate text-[9.5px] text-[var(--text-muted)]">Aggregate output</span>
          </div>
        </div>
      </div>

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:px-3 sm:py-2.5">
        <div className="grid grid-cols-2 gap-1.5 md:grid-cols-[minmax(0,1fr)_190px_136px] md:gap-2">
          <label className="relative col-span-2 block md:col-span-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(0); }}
              placeholder="Search companies, tickers, industries or regions"
              aria-label="Search global companies"
              className="h-8 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-8 pr-2.5 text-[11px] text-[var(--text-primary)] outline-none transition focus:border-[var(--accent-gold)]"
            />
          </label>
          <select
            value={sectorFilter}
            onChange={(event) => { setSectorFilter(event.target.value as 'all' | SectorId); setPage(0); }}
            aria-label="Filter by industry"
            className="h-8 min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
          >
            <option value="all">All industries</option>
            {SECTORS.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}
          </select>
          <select
            value={ownershipFilter}
            onChange={(event) => { setOwnershipFilter(event.target.value as OwnershipFilter); setPage(0); }}
            aria-label="Filter by ownership"
            className="h-8 min-w-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
          >
            <option value="all">All ownership</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[9.5px] text-[var(--text-muted)]">
          <span>Showing {displayedCompanies.length} of {filteredCompanies.length} companies · sorted by revenue</span>
          <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3 text-[#D4AF37]" /> Fictional company identities</span>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-1 lg:hidden" role="tablist" aria-label="Global corporate view pane">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'catalogue'}
          onClick={() => setMobilePane('catalogue')}
          className={'min-h-8 rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer ' + (
            mobilePane === 'catalogue'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Catalogue ({filteredCompanies.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'dossier'}
          onClick={() => setMobilePane('dossier')}
          disabled={!selected}
          className={'min-h-8 truncate rounded-md border px-2 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 ' + (
            mobilePane === 'dossier'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Dossier{selected ? ` · ${selected.profile.name.split(' ')[0]}` : ''}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1.28fr)_minmax(320px,0.72fr)]">
        <section className={'min-w-0 flex-col rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 ' + (mobilePane === 'dossier' ? 'hidden lg:flex' : 'flex')}>
          <div className="grid max-h-[380px] sm:max-h-[430px] lg:max-h-[395px] xl:max-h-[344px] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {displayedCompanies.map((company) => {
              const active = selected?.profile.id === company.profile.id;
              return (
                <button
                  key={company.profile.id}
                  type="button"
                  onClick={() => handleSelectCompany(company.profile.id)}
                  aria-pressed={active}
                  className={'min-w-0 rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ' + (active
                    ? 'border-[#D4AF37]/60 bg-[#D4AF37]/[0.09]'
                    : 'border-white/[0.07] bg-[var(--bg-inset)] hover:border-[var(--accent-gold)]/35 hover:bg-[var(--bg-elevated)]')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold leading-tight text-[var(--text-primary)]">{company.profile.name}</div>
                      <div className="mt-0.5 truncate text-[9.5px] text-[var(--text-muted)]">{company.profile.headquarters} · {sectorName(company.profile.sectorId)}</div>
                    </div>
                    <span className={'shrink-0 rounded border px-1.5 py-0.5 text-[8.5px] uppercase tracking-wide ' + healthTone[company.financialHealth]}>{company.financialHealth}</span>
                  </div>
                  <div className="mt-1.5 flex items-end justify-between gap-2 border-t border-white/[0.06] pt-1.5">
                    <div className="flex items-baseline gap-3 min-w-0">
                      <div>
                        <span className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)] mr-1">Rev</span>
                        <span className="font-mono text-[11.5px] font-semibold text-[var(--accent-champagne)]">{usdBillions(company.revenueUsdBn)}</span>
                      </div>
                      <div>
                        <span className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)] mr-1">Mgn</span>
                        <span className={'font-mono text-[11.5px] font-semibold ' + (company.operatingMarginPct < 0 ? 'text-[#A1A1AA]' : 'text-[var(--text-primary)]')}>{company.operatingMarginPct.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[8.5px] text-[var(--text-muted)]">
                      {company.profile.ticker && (
                        <span className="rounded border border-[var(--border-subtle)] px-1 py-0.5 font-mono text-[var(--accent-gold)]">{company.profile.ticker}</span>
                      )}
                      <span className="hidden xl:inline">{scaleLabel[company.profile.scaleTier].split(' ')[0]}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredCompanies.length === 0 && (
              <div className="col-span-full rounded-md border border-dashed border-[var(--border-subtle)] px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                No companies match the selected filters.
              </div>
            )}
          </div>
          {filteredCompanies.length > 0 && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2">
              <span className="text-[9.5px] text-[var(--text-muted)]">Page {currentPage + 1} of {pageCount} · {pageSize} / page</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setPage(currentPage - 1)}
                  className="min-h-7 rounded-md border border-[var(--border-subtle)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pageCount - 1}
                  onClick={() => setPage(currentPage + 1)}
                  className="min-h-7 rounded-md border border-[var(--border-subtle)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        {selected && (
          <aside className={'min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 lg:max-h-[452px] xl:max-h-[401px] lg:overflow-y-auto space-y-2 ' + (mobilePane === 'catalogue' ? 'hidden lg:block' : 'block')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setMobilePane('catalogue')}
                  className="mb-1.5 inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[9.5px] text-[var(--text-secondary)] lg:hidden cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                  Back to catalogue
                </button>
                <div className="text-[9px] uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                  {sectorName(selected.profile.sectorId)} · {selected.profile.ownership}
                </div>
                <h2 className="mt-0.5 text-base font-semibold leading-tight text-[var(--text-primary)]">{selected.profile.name}</h2>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{selected.profile.subIndustry} · {scaleLabel[selected.profile.scaleTier]}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Building2 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <span className={'rounded border px-1.5 py-0.5 text-[8.5px] uppercase tracking-wide ' + healthTone[selected.financialHealth]}>{selected.financialHealth}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-2">
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Revenue</div>
                <div className="font-mono text-xs font-semibold text-[var(--accent-champagne)]">{usdBillions(selected.revenueUsdBn)}</div>
              </div>
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Enterprise value</div>
                <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">{usdBillions(selected.estimatedEnterpriseValueUsdBn)}</div>
              </div>
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Operating profit</div>
                <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">{usdBillions(selected.operatingProfitUsdBn)}</div>
              </div>
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Annual growth</div>
                <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">{selected.annualGrowthPct.toFixed(1)}%</div>
              </div>
            </div>

            {selectedListing && selectedExchange && selectedMarketCap && (
              <div className="rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.05] px-2.5 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Simulated equity listing</span>
                  <span className="font-mono text-[10.5px] font-semibold text-[var(--accent-gold)]">{selectedListing.symbol}</span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">{formatMoney(selectedMarketCap, state.settings)}</span>
                  <span className="text-[9.5px] text-[var(--text-muted)]">
                    {selectedExchange.id.toUpperCase()} · {selectedExchange.currency} {new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(toNumberClamped(selectedListing.price))}
                  </span>
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between text-[9.5px] text-[var(--text-muted)]">
                <span>Competitive strength</span>
                <span className="font-mono text-[var(--text-primary)]">{selected.competitiveIndex.toFixed(1)} / 100</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--bg-inset)]">
                <div className="h-full bg-[#D4AF37]" style={{ width: selected.competitiveIndex + '%' }} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-md border border-white/[0.06] bg-[var(--bg-inset)]/60 p-2.5 text-[10px]">
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Op. margin</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.operatingMarginPct.toFixed(1)}%</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Leverage</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.leverageRatio.toFixed(2)}×</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Headcount</span><span className="inline-flex items-center gap-1 font-mono font-semibold text-[var(--text-primary)]"><Users className="h-2.5 w-2.5" aria-hidden="true" />{selected.employeeCount.toLocaleString('en-US')}</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">CapEx</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.profile.capexPct.toFixed(1)}%</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">R&amp;D</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.profile.researchIntensityPct.toFixed(1)}%</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Sector rank</span><span className="font-mono font-semibold text-[var(--text-primary)]">#{selected.sectorRank}</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Rev share</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.catalogueRevenueSharePct.toFixed(2)}%</span></div>
              <div className="flex items-center justify-between gap-1"><span className="text-[var(--text-muted)]">Founded</span><span className="font-mono font-semibold text-[var(--text-primary)]">{selected.profile.foundedYear}</span></div>
            </div>

            <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
              <div>
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Competitive moat</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-primary)]">{selected.profile.moat}</p>
              </div>
              <div>
                <div className="text-[8.5px] uppercase tracking-wider text-[var(--text-muted)]">Corporate strategy</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">{selected.profile.strategy}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 border-t border-white/[0.06] pt-2 text-[9.5px] text-[var(--text-muted)]">
              <Factory className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{selected.profile.region} · {selected.profile.headquarters}</span>
            </div>
          </aside>
        )}
      </div>

      <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9.5px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-primary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              Simulation data disclosure
            </span>
            <span>Baseline: {snapshot.baselineDate}</span>
            <span>Day {Math.floor(snapshot.elapsedDays).toLocaleString('en-US')}</span>
            <span>{snapshot.privateCompanyCount} private · {snapshot.listedCompanyCount} listed</span>
          </div>
          <button
            type="button"
            aria-expanded={disclosureOpen}
            onClick={() => setDisclosureOpen((open) => !open)}
            className="inline-flex min-h-6 items-center gap-1 rounded border border-white/[0.08] px-2 text-[9.5px] font-medium text-[var(--text-secondary)] hover:border-[#D4AF37]/40 cursor-pointer"
          >
            {disclosureOpen ? 'Hide note' : 'Read note'}
            {disclosureOpen ? <ChevronUp className="h-3 w-3" aria-hidden="true" /> : <ChevronDown className="h-3 w-3" aria-hidden="true" />}
          </button>
        </div>
        {disclosureOpen && (
          <p className="mt-2 border-t border-white/[0.06] pt-2 text-[10px] leading-relaxed text-[var(--text-muted)]">
            All company identities and company-level financial profiles in this universe are fictional. Financial metrics are deterministic simulation outputs calibrated against public industry research; they are not actual company disclosures, live prices or measured market shares. Public listings use the game’s simulated capital-market engine.
          </p>
        )}
      </section>
    </div>
  );
}
