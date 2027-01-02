import { useMemo, useState, type ReactNode } from 'react';
import { Award, BookOpen, Briefcase, ChevronLeft, ChevronRight, Layers, Search, Sparkles, Users } from 'lucide-react';
import { NpcPortrait } from '../npc/NpcPortrait';
import { getNpcProfileById } from '../../engine/npc/population';
import {
  CANONICAL_TALENT_TIERS,
  CANONICAL_TIER_MAP,
  CAPABILITY_KEYS,
  SPECIALIZATION_LABELS,
  TALENT_CAPABILITY_LABELS,
  TALENT_CATALOG,
  getEffectiveCapabilities,
  getOverallCapabilityScore,
  getOverallReputationScore,
  getTalentById,
  getTalentTierDistribution,
} from '../../engine/talent/talentCatalog';
import {
  filterTalentCatalog,
  getActiveContractByTalentId,
  getTalentIndustries,
} from '../../engine/talent/talentEngine';
import {
  PERSONALITY_TRAITS,
  PROFESSIONAL_TRAITS,
  TALENT_TRAIT_LIBRARY,
} from '../../engine/talent/traitLibrary';
import { VERIFIED_PORTRAIT_COUNT, PENDING_PORTRAIT_COUNT } from '../../engine/npc/portraitManifest';
import type {
  BenefitsTier,
  CanonicalTalentTierId,
  CapabilityKey,
  SpecializationTrack,
  TalentAcquisitionState,
  TalentBannerId,
  TalentDrawRecord,
  TalentFilterCriteria,
  WorkConditionsTier,
} from '../../engine/talent/talentTypes';
import type { NpcSocialState } from '../../engine/npc/socialTypes';
import type { GameSettings } from '../../engine/types';
import { fromNumber } from '../../engine/bigNum';
import { formatMoney } from '../../utils/format';
import { TalentGachaPanel } from './TalentGachaPanel';
import { TalentProfileModal } from './TalentProfileModal';

export interface TalentAcquisitionHandlers {
  onExecuteDraw: (bannerId: TalentBannerId, count: 1 | 10) => TalentDrawRecord | null;
  onToggleShortlist: (talentId: string) => void;
  onSubmitOffer: (input: {
    talentId: string;
    businessId: string;
    roleId: string;
    roleLabel: string;
    offeredAnnualSalaryUsd: number;
    contractMonths: 12 | 24 | 36 | 48;
    benefitsTier: BenefitsTier;
    workConditions: WorkConditionsTier;
    performanceBonusPct: number;
  }) => void;
  onConfirmHire: (offerId: string) => void;
  onTrain: (talentId: string, capabilityKey: CapabilityKey) => void;
  onTerminate: (contractId: string, reason: string) => void;
}

interface Props {
  talentState: TalentAcquisitionState;
  npcSocial: NpcSocialState;
  availableCashUsd: number;
  ownedBusinesses: ReadonlyArray<{ id: string; name: string }>;
  companyReputationScore: number;
  settings?: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>;
  handlers: TalentAcquisitionHandlers;
  legacyContent: ReactNode;
}

type HubTab = 'pool' | 'gacha' | 'contracts' | 'reference' | 'legacy';

const DEFAULT_CURRENCY_SETTINGS: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'> = {
  numberFormat: 'standard',
  compactNumbers: false,
  currencyDisplay: 'USD',
};
const PAGE_SIZE = 18;

export function TalentAcquisitionHub({
  talentState,
  npcSocial,
  availableCashUsd,
  ownedBusinesses,
  companyReputationScore,
  settings = DEFAULT_CURRENCY_SETTINGS,
  handlers,
  legacyContent,
}: Props) {
  const fmtMoney = (n: number) => formatMoney(fromNumber(Math.round(n)), settings, 0);
  const [tab, setTab] = useState<HubTab>('pool');
  const [selectedTalentId, setSelectedTalentId] = useState<string | null>(null);
  const [lastDraw, setLastDraw] = useState<TalentDrawRecord | null>(
    talentState.drawHistory.length > 0 ? talentState.drawHistory[talentState.drawHistory.length - 1] : null
  );
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [tierId, setTierId] = useState<CanonicalTalentTierId | 'all'>('all');
  const [industry, setIndustry] = useState<string>('all');
  const [specialization, setSpecialization] = useState<SpecializationTrack | 'all'>('all');
  const [traitId, setTraitId] = useState<string>('all');
  const [capabilityKey, setCapabilityKey] = useState<CapabilityKey | 'all'>('all');
  const [minReputation, setMinReputation] = useState(0);
  const [maxPriceUsd, setMaxPriceUsd] = useState<number | null>(null);
  const [availability, setAvailability] = useState<TalentFilterCriteria['availability']>('all');
  const [sortBy, setSortBy] = useState<TalentFilterCriteria['sortBy']>('tier_desc');
  const [page, setPage] = useState(1);

  const industries = useMemo(() => getTalentIndustries(), []);
  const tierDist = useMemo(() => getTalentTierDistribution(), []);

  const results = useMemo(
    () =>
      filterTalentCatalog(talentState, {
        search,
        tierId,
        industry,
        specialization,
        traitId,
        capabilityKey,
        minReputation,
        maxPriceUsd,
        availability,
        sortBy,
      }),
    [talentState, search, tierId, industry, specialization, traitId, capabilityKey, minReputation, maxPriceUsd, availability, sortBy]
  );

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = results.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const activeContracts = talentState.contracts.filter((c) => c.status === 'active');
  const acceptedOffers = talentState.offers.filter((o) => o.status === 'accepted');
  const selectedTalent = selectedTalentId ? getTalentById(selectedTalentId) ?? null : null;

  const tabs: Array<{ id: HubTab; label: string; icon: typeof Users }> = [
    { id: 'pool', label: `Talent Pool (${TALENT_CATALOG.length})`, icon: Users },
    { id: 'gacha', label: 'Talent Gacha', icon: Sparkles },
    { id: 'contracts', label: `Contracts (${activeContracts.length})`, icon: Briefcase },
    { id: 'reference', label: 'Tiers & Traits', icon: BookOpen },
    { id: 'legacy', label: 'Requisitions', icon: Layers },
  ];

  const handleDraw = (bannerId: TalentBannerId, count: 1 | 10) => {
    const rec = handlers.onExecuteDraw(bannerId, count);
    if (rec) setLastDraw(rec);
  };

  return (
    <div className="space-y-3">
      {/* Compact metrics header */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-[#101114] px-3 py-2.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#71717A]">Talent Universe</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-white">{TALENT_CATALOG.length} Unique</div>
          <div className="text-[10px] text-[#A1A1AA]">1:1 NPC Identity Sync</div>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101114] px-3 py-2.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#71717A]">Verified Portraits</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-[#E8C875]">{VERIFIED_PORTRAIT_COUNT} / 500</div>
          <div className="text-[10px] text-[#A1A1AA]">{PENDING_PORTRAIT_COUNT} pending batches</div>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101114] px-3 py-2.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#71717A]">Active Contracts</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-white">{activeContracts.length}</div>
          <div className="text-[10px] text-[#A1A1AA]">{acceptedOffers.length} awaiting signing</div>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#101114] px-3 py-2.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[#71717A]">Trait Intelligence</div>
          <div className="mt-0.5 font-mono text-base font-semibold text-white">{TALENT_TRAIT_LIBRARY.length} Traits</div>
          <div className="text-[10px] text-[#A1A1AA]">20 Personality · 12 Prof.</div>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-medium transition cursor-pointer ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                  : 'border-white/10 bg-[#101114] text-[#A1A1AA] hover:border-white/25 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* === TAB 1: TALENT POOL === */}
      {tab === 'pool' && (
        <div className="space-y-3">
          {/* Search + toggleable filters */}
          <div className="rounded-lg border border-white/10 bg-[#101114] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#71717A]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                  placeholder="Search name, TAL/NPC ID, role, skill, region..."
                  className="h-8 w-full rounded-md border border-white/15 bg-[#09090B] pl-8 pr-3 text-xs text-white placeholder:text-[#71717A]"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value as TalentFilterCriteria['sortBy']); setPage(1); }}
                className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white"
              >
                <option value="tier_desc">Sort: Tier High→Low</option>
                <option value="tier_asc">Sort: Tier Low→High</option>
                <option value="price_asc">Sort: Fee Low→High</option>
                <option value="price_desc">Sort: Fee High→Low</option>
                <option value="reputation_desc">Sort: Reputation</option>
                <option value="capability_desc">Sort: Capability</option>
                <option value="name_asc">Sort: Name A–Z</option>
              </select>
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2.5 text-xs text-[#E8C875] hover:border-[#D4AF37]/50 cursor-pointer"
              >
                {filtersOpen ? 'Hide Filters' : 'Filters'}
              </button>
            </div>

            {filtersOpen && (
              <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 sm:grid-cols-3 lg:grid-cols-4">
                <select value={tierId} onChange={(e) => { setTierId(e.target.value as CanonicalTalentTierId | 'all'); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Talent Tiers</option>
                  {CANONICAL_TALENT_TIERS.map((t) => (
                    <option key={t.id} value={t.id}>Tier {t.numeral} · {t.name}</option>
                  ))}
                </select>
                <select value={industry} onChange={(e) => { setIndustry(e.target.value); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Industries</option>
                  {industries.map((ind) => <option key={ind} value={ind}>{ind}</option>)}
                </select>
                <select value={specialization} onChange={(e) => { setSpecialization(e.target.value as SpecializationTrack | 'all'); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Specializations</option>
                  {(Object.keys(SPECIALIZATION_LABELS) as SpecializationTrack[]).map((k) => (
                    <option key={k} value={k}>{SPECIALIZATION_LABELS[k]}</option>
                  ))}
                </select>
                <select value={traitId} onChange={(e) => { setTraitId(e.target.value); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Traits</option>
                  {TALENT_TRAIT_LIBRARY.map((tr) => <option key={tr.id} value={tr.id}>{tr.name}</option>)}
                </select>
                <select value={capabilityKey} onChange={(e) => { setCapabilityKey(e.target.value as CapabilityKey | 'all'); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Capabilities</option>
                  {CAPABILITY_KEYS.map((k) => <option key={k} value={k}>{TALENT_CAPABILITY_LABELS[k]}</option>)}
                </select>
                <select value={minReputation} onChange={(e) => { setMinReputation(Number(e.target.value)); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value={0}>Any Reputation</option>
                  <option value={50}>Reputation 50+</option>
                  <option value={65}>Reputation 65+</option>
                  <option value={75}>Reputation 75+</option>
                  <option value={85}>Reputation 85+</option>
                </select>
                <select value={maxPriceUsd ?? ''} onChange={(e) => { setMaxPriceUsd(e.target.value ? Number(e.target.value) : null); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="">Any Fee</option>
                  <option value={10000}>Up to {fmtMoney(10000)}</option>
                  <option value={60000}>Up to {fmtMoney(60000)}</option>
                  <option value={200000}>Up to {fmtMoney(200000)}</option>
                  <option value={500000}>Up to {fmtMoney(500000)}</option>
                </select>
                <select value={availability} onChange={(e) => { setAvailability(e.target.value as TalentFilterCriteria['availability']); setPage(1); }} className="h-8 rounded-md border border-white/15 bg-[#09090B] px-2 text-xs text-white">
                  <option value="all">All Status</option>
                  <option value="available">Available</option>
                  <option value="discovered">Discovered (Gacha/Offer)</option>
                  <option value="hired">Under Contract</option>
                  <option value="shortlisted">Shortlisted</option>
                </select>
              </div>
            )}

            <div className="flex items-center justify-between text-[10.5px] text-[#71717A]">
              <span>Showing {pageItems.length} of {results.length} matching talents</span>
              <span className="font-mono">Page {safePage} / {totalPages}</span>
            </div>
          </div>

          {/* Card Grid — pure borderless square portraits */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {pageItems.map((t) => {
              const tier = CANONICAL_TIER_MAP.get(t.tierId)!;
              const effective = getEffectiveCapabilities(t, talentState.capabilityBonuses[t.talentId]);
              const capScore = getOverallCapabilityScore(effective);
              const repScore = getOverallReputationScore(t.reputation);
              const hired = Boolean(getActiveContractByTalentId(talentState, t.talentId));
              return (
                <button
                  key={t.talentId}
                  type="button"
                  onClick={() => setSelectedTalentId(t.talentId)}
                  className="flex flex-col overflow-hidden rounded-md border border-white/10 bg-[#101114] text-left transition hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  <div className="aspect-square w-full overflow-hidden bg-[#18181B]">
                    {(() => {
                      const npc = getNpcProfileById(t.npcId);
                      return npc ? <NpcPortrait profile={npc} className="h-full w-full" /> : null;
                    })()}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-2.5 space-y-1">
                    <div>
                      <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono">
                        <span style={{ color: tier.color }}>T-{tier.numeral} {tier.name}</span>
                        <span className="text-[#71717A]">{hired ? 'HIRED' : t.talentId.slice(4)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-white">{t.fullName}</div>
                      <div className="truncate text-[10px] text-[#A1A1AA]">{t.occupation}</div>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[10px]">
                      <span className="text-[var(--text-secondary)]">CAP {capScore}</span>
                      <span className="text-[#E8C875]">REP {repScore}</span>
                    </div>
                    <div className="font-mono text-[10.5px] text-white">{fmtMoney(t.recruitmentFeeUsd)}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="flex h-8 items-center gap-1 rounded-md border border-white/15 bg-[#101114] px-3 text-xs text-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <span className="font-mono text-xs text-[#A1A1AA]">{safePage} / {totalPages}</span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="flex h-8 items-center gap-1 rounded-md border border-white/15 bg-[#101114] px-3 text-xs text-white disabled:opacity-40 cursor-pointer"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* === TAB 2: GACHA === */}
      {tab === 'gacha' && (
        <TalentGachaPanel
          talentState={talentState}
          availableCashUsd={availableCashUsd}
          lastDraw={lastDraw}
          settings={settings}
          onExecuteDraw={handleDraw}
          onInspectTalent={(id) => setSelectedTalentId(id)}
        />
      )}

      {/* === TAB 3: OFFERS, CONTRACTS & TRANSACTIONS === */}
      {tab === 'contracts' && (
        <div className="space-y-3">
          {acceptedOffers.length > 0 && (
            <section className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/[0.05] p-3.5 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E8C875]">
                Accepted Offers Awaiting Signing Fee ({acceptedOffers.length})
              </h3>
              <div className="space-y-2">
                {acceptedOffers.map((o) => {
                  const t = getTalentById(o.talentId);
                  return (
                    <div key={o.offerId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/10 bg-[#09090B] p-2.5 text-xs">
                      <div>
                        <div className="font-semibold text-white">{t?.fullName ?? o.talentId} — {o.roleLabel}</div>
                        <div className="font-mono text-[10.5px] text-[#A1A1AA]">
                          Salary {fmtMoney(o.offeredAnnualSalaryUsd)}/yr · Signing Fee {fmtMoney(o.recruitmentFeeUsd)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlers.onConfirmHire(o.offerId)}
                        className="h-8 rounded-md border border-[#D4AF37] bg-[#D4AF37]/20 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] cursor-pointer"
                      >
                        Sign & Pay {fmtMoney(o.recruitmentFeeUsd)}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="rounded-lg border border-white/10 bg-[#101114] p-3.5 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
              Active Contracted Talent ({activeContracts.length})
            </h3>
            {activeContracts.length === 0 ? (
              <p className="text-xs text-[#71717A]">No contracted talent yet. Submit an offer from the Talent Pool or Talent Gacha.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {activeContracts.map((c) => {
                  const t = getTalentById(c.talentId);
                  return (
                    <button
                      key={c.contractId}
                      type="button"
                      onClick={() => setSelectedTalentId(c.talentId)}
                      className="flex items-center gap-3 rounded-md border border-white/10 bg-[#09090B] p-2.5 text-left hover:border-[#D4AF37]/50 cursor-pointer"
                    >
                      {t && (() => {
                        const npc = getNpcProfileById(t.npcId);
                        return npc ? (
                          <div className="h-12 w-12 shrink-0 overflow-hidden bg-[#18181B]">
                            <NpcPortrait profile={npc} className="h-full w-full" />
                          </div>
                        ) : null;
                      })()}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-white">{t?.fullName ?? c.talentId}</div>
                        <div className="truncate text-[10.5px] text-[#A1A1AA]">{c.roleLabel} · {c.contractMonths}m</div>
                        <div className="font-mono text-[10.5px] text-[#E8C875]">{fmtMoney(c.annualSalaryUsd)}/yr · {c.trainingSessions} trainings</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-lg border border-white/10 bg-[#101114] p-3.5 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
              Recruitment & Talent Ledger ({talentState.transactions.length})
            </h3>
            {talentState.transactions.length === 0 ? (
              <p className="text-xs text-[#71717A]">No talent transactions recorded yet.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                {talentState.transactions.slice().reverse().map((tx) => (
                  <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#09090B] px-3 py-2 text-[11px]">
                    <div>
                      <span className="uppercase tracking-[0.08em] text-[#D4AF37]">{tx.kind.replace('_', ' ')}</span>
                      <span className="ml-2 text-[var(--text-secondary)]">{tx.summary}</span>
                    </div>
                    <span className="font-mono text-white">-{fmtMoney(tx.amountUsd)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* === TAB 4: TIERS & TRAIT LIBRARY === */}
      {tab === 'reference' && (
        <div className="space-y-4">
          <section className="rounded-lg border border-white/10 bg-[#101114] p-3.5 space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
              <Award className="h-3.5 w-3.5" /> Canonical 8-Tier Talent Tier Classification (500 Total)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-[0.1em] text-[#71717A]">
                  <tr>
                    <th className="py-1.5 pr-2">Talent Tier</th>
                    <th className="py-1.5 pr-2 text-right">Count</th>
                    <th className="py-1.5 pr-2 text-right">Rate</th>
                    <th className="py-1.5 pr-2 text-right">Recruitment Fee</th>
                    <th className="py-1.5">Description</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {CANONICAL_TALENT_TIERS.map((tier) => (
                    <tr key={tier.id} className="border-b border-white/[0.06]">
                      <td className="py-2 pr-2 font-sans font-semibold" style={{ color: tier.color }}>
                        Tier {tier.numeral} · {tier.name}
                      </td>
                      <td className="py-2 pr-2 text-right text-white">{tierDist[tier.id]}</td>
                      <td className="py-2 pr-2 text-right text-[#A1A1AA]">{tier.baseProbabilityPct}%</td>
                      <td className="py-2 pr-2 text-right text-[#E8C875]">{fmtMoney(tier.recruitmentFeeUsd)}</td>
                      <td className="py-2 font-sans text-[#A1A1AA]">{tier.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg border border-white/10 bg-[#101114] p-3.5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
              Personality Traits ({PERSONALITY_TRAITS.length})
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {PERSONALITY_TRAITS.map((tr) => (
                <div key={tr.id} className="rounded-md border border-white/10 bg-[#09090B] p-2.5 space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{tr.name}</span>
                    <span className="text-[9.5px] uppercase text-[#D4AF37]">{tr.rarity}</span>
                  </div>
                  <p className="text-[10.5px] text-[#A1A1AA]">{tr.description}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-white/10 bg-[#101114] p-3.5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
              Professional Traits ({PROFESSIONAL_TRAITS.length})
            </h3>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {PROFESSIONAL_TRAITS.map((tr) => (
                <div key={tr.id} className="rounded-md border border-white/10 bg-[#09090B] p-2.5 space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{tr.name}</span>
                    <span className="text-[9.5px] uppercase text-[#D4AF37]">{tr.rarity}</span>
                  </div>
                  <p className="text-[10.5px] text-[#A1A1AA]">{tr.description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* === TAB 5: LEGACY REQUISITION & MARKETPLACE PIPELINE === */}
      {tab === 'legacy' && legacyContent}

      {/* Full dossier modal */}
      {selectedTalent && (
        <TalentProfileModal
          talent={selectedTalent}
          talentState={talentState}
          npcSocial={npcSocial}
          availableCashUsd={availableCashUsd}
          ownedBusinesses={ownedBusinesses}
          companyReputationScore={companyReputationScore}
          settings={settings}
          onClose={() => setSelectedTalentId(null)}
          onToggleShortlist={handlers.onToggleShortlist}
          onSubmitOffer={handlers.onSubmitOffer}
          onConfirmHire={handlers.onConfirmHire}
          onTrain={handlers.onTrain}
          onTerminate={handlers.onTerminate}
        />
      )}
    </div>
  );
}
