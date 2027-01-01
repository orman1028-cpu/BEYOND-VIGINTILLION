import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Star,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import { SECTORS } from '../../engine/data/industries';
import {
  NPC_UNIQUE_ORGANIZATIONS,
  NPC_UNIQUE_REGIONS,
  getNpcProfileById,
} from '../../engine/npc/population';
import {
  PENDING_PORTRAIT_COUNT,
  VERIFIED_PORTRAIT_COUNT,
} from '../../engine/npc/portraitManifest';
import {
  createEmptyRelationshipRecord,
  filterNpcDirectory,
  getMyContactsList,
  getRelationshipCenterSummary,
  isNpcAvailableAtHour,
  type MyContactsSortBy,
} from '../../engine/npc/socialEngine';
import {
  NPC_CATEGORIES,
  NPC_CATEGORY_MAP,
  NPC_RELATIONSHIP_STAGES,
  NPC_RELATIONSHIP_STAGE_LABELS,
  type NpcCategoryId,
  type NpcContactCategory,
  type NpcDirectoryFilters,
  type NpcInteractionKind,
  type NpcRelationshipStage,
  type NpcSocialState,
} from '../../engine/npc/socialTypes';
import type { SectorId } from '../../engine/types';
import { NpcPortrait } from './NpcPortrait';
import { NpcProfileDetail } from './NpcProfileDetail';

export type NpcModuleTab = 'directory' | 'contacts' | 'relationships';

interface NpcContactsViewProps {
  socialState: NpcSocialState;
  worldHour: number;
  nowMs: number;
  initialNpcId?: string | null;
  onDiscoverNpc: (npcId: string) => void;
  onSaveContact: (npcId: string) => void;
  onRemoveContact: (npcId: string) => void;
  onToggleFavorite: (npcId: string) => void;
  onChangeContactCategory: (npcId: string, category: Exclude<NpcContactCategory, 'all'>) => void;
  onInteract: (npcId: string, kind: NpcInteractionKind, customMessage?: string) => void;
  onRespondAgency: (npcId: string, decision: 'accepted' | 'deferred' | 'declined') => void;
  onUpdateNote: (npcId: string, note: string) => void;
  onSelectNpcRoute?: (npcId: string | null) => void;
}

const PAGE_SIZE = 24;

export function NpcContactsView({
  socialState,
  worldHour,
  nowMs,
  initialNpcId = null,
  onDiscoverNpc,
  onSaveContact,
  onRemoveContact,
  onToggleFavorite,
  onChangeContactCategory,
  onInteract,
  onRespondAgency,
  onUpdateNote,
  onSelectNpcRoute,
}: NpcContactsViewProps) {
  const [activeTab, setActiveTab] = useState<NpcModuleTab>('directory');
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(initialNpcId);
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setSelectedNpcId(initialNpcId);
  }, [initialNpcId]);

  const [filters, setFilters] = useState<NpcDirectoryFilters>({
    search: '',
    category: 'all',
    industry: 'all',
    region: 'all',
    relationship: 'all',
    organization: 'all',
    portraitStatus: 'all',
  });

  const [contactSearch, setContactSearch] = useState('');
  const [contactCategory, setContactCategory] = useState<NpcContactCategory>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [contactSort, setContactSort] = useState<MyContactsSortBy>('name');

  const summary = useMemo(() => getRelationshipCenterSummary(socialState), [socialState]);

  const filteredDirectory = useMemo(
    () => filterNpcDirectory(socialState, filters),
    [socialState, filters]
  );

  const totalPages = Math.max(1, Math.ceil(filteredDirectory.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedDirectory = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDirectory.slice(start, start + PAGE_SIZE);
  }, [filteredDirectory, safePage]);

  const myContacts = useMemo(
    () =>
      getMyContactsList(socialState, {
        search: contactSearch,
        category: contactCategory,
        favoritesOnly,
        sortBy: contactSort,
      }),
    [socialState, contactSearch, contactCategory, favoritesOnly, contactSort]
  );

  const selectedProfile = selectedNpcId ? getNpcProfileById(selectedNpcId) : undefined;
  const selectedRecord = selectedProfile
    ? socialState.relationships[selectedProfile.id] ?? createEmptyRelationshipRecord(selectedProfile)
    : undefined;

  const openProfile = (npcId: string) => {
    onDiscoverNpc(npcId);
    setSelectedNpcId(npcId);
    onSelectNpcRoute?.(npcId);
  };

  const closeProfile = () => {
    setSelectedNpcId(null);
    onSelectNpcRoute?.(null);
  };

  const updateFilter = <K extends keyof NpcDirectoryFilters>(key: K, value: NpcDirectoryFilters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      category: 'all',
      industry: 'all',
      region: 'all',
      relationship: 'all',
      organization: 'all',
      portraitStatus: 'all',
    });
    setPage(1);
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Module header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[#292929]">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#FFFFFF] tracking-tight">
            NPC Contacts
          </h1>
          <p className="text-sm text-[#A1A1AA] max-w-2xl">
            Discover individuals across the civilization, save personal contacts, and build long-term relationships through meaningful conversation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono tabular-nums">
          <div>
            <span className="text-[#71717A] font-sans">Population </span>
            <span className="text-[#FFFFFF]">{summary.totalPopulation}</span>
          </div>
          <div>
            <span className="text-[#71717A] font-sans">Portraits </span>
            <span className="text-[#E8C875]">{VERIFIED_PORTRAIT_COUNT}</span>
            <span className="text-[#71717A]"> / {summary.totalPopulation}</span>
          </div>
          <div>
            <span className="text-[#71717A] font-sans">Contacts </span>
            <span className="text-[#FFFFFF]">{summary.totalSavedContacts}</span>
          </div>
          <div>
            <span className="text-[#71717A] font-sans">Friends </span>
            <span className="text-[#E8C875]">{summary.totalFriends}</span>
          </div>
        </div>
      </header>

      {/* Primary module tabs */}
      {!selectedProfile && (
        <nav aria-label="NPC Contacts sections" className="flex items-center gap-4 sm:gap-6 border-b border-[#292929]">
          {(
            [
              {
                id: 'directory',
                label: `NPC Directory (${summary.totalPopulation})`,
                shortLabel: `Directory (${summary.totalPopulation})`,
              },
              {
                id: 'contacts',
                label: `My Contacts (${summary.totalSavedContacts})`,
                shortLabel: `Contacts (${summary.totalSavedContacts})`,
              },
              {
                id: 'relationships',
                label:
                  summary.pendingOutreachCount > 0
                    ? `Relationship Center (${summary.pendingOutreachCount})`
                    : 'Relationship Center',
                shortLabel:
                  summary.pendingOutreachCount > 0
                    ? `Relations (${summary.pendingOutreachCount})`
                    : 'Relationships',
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#D4AF37] text-[#FFFFFF]'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#FFFFFF]'
              }`}
            >
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Selected Profile Detail view */}
      {selectedProfile && selectedRecord ? (
        <NpcProfileDetail
          profile={selectedProfile}
          record={selectedRecord}
          worldHour={worldHour}
          nowMs={nowMs}
          onBack={closeProfile}
          onSaveContact={onSaveContact}
          onRemoveContact={onRemoveContact}
          onToggleFavorite={onToggleFavorite}
          onChangeContactCategory={onChangeContactCategory}
          onInteract={onInteract}
          onRespondAgency={onRespondAgency}
          onUpdateNote={onUpdateNote}
        />
      ) : null}

      {/* TAB 1: NPC DIRECTORY */}
      {!selectedProfile && activeTab === 'directory' && (
        <div className="space-y-5">
          {/* Search & filter controls */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="flex items-center gap-2 md:col-span-2 xl:col-span-1">
                <div className="relative flex-1 min-w-0">
                  <label htmlFor="npc-directory-search" className="sr-only">
                    Search NPC directory
                  </label>
                  <Search
                    className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="npc-directory-search"
                    type="search"
                    value={filters.search}
                    onChange={(e) => updateFilter('search', e.target.value)}
                    placeholder="Search name, role, org, city..."
                    className="w-full bg-[#101114] border border-[#3F3F46] rounded-sm pl-9 pr-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  aria-expanded={mobileFiltersOpen}
                  className={`md:hidden inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-sm border whitespace-nowrap shrink-0 cursor-pointer ${
                    mobileFiltersOpen
                      ? 'border-[#735D24] bg-[#D4AF37]/15 text-[#E8C875]'
                      : 'border-[#3F3F46] bg-[#101114] text-[var(--text-secondary)]'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Filters
                </button>
              </div>

              <select
                aria-label="Filter by category"
                value={filters.category}
                onChange={(e) => updateFilter('category', e.target.value as NpcCategoryId | 'all')}
                className="bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="all">All Categories (500)</option>
                {NPC_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.targetCount})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by industry"
                value={filters.industry}
                onChange={(e) => updateFilter('industry', e.target.value as SectorId | 'all')}
                className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]`}
              >
                <option value="all">All Industries</option>
                {SECTORS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by relationship"
                value={filters.relationship}
                onChange={(e) =>
                  updateFilter('relationship', e.target.value as NpcRelationshipStage | 'all' | 'known' | 'saved')
                }
                className={`${mobileFiltersOpen ? 'block' : 'hidden'} md:block bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]`}
              >
                <option value="all">All Relationships</option>
                <option value="known">Known NPCs</option>
                <option value="saved">Saved Contacts</option>
                {NPC_RELATIONSHIP_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {NPC_RELATIONSHIP_STAGE_LABELS[stage]}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className={`${mobileFiltersOpen ? 'grid grid-cols-1 w-full' : 'hidden'} md:flex md:flex-wrap md:w-auto items-center gap-3`}>
                <select
                  aria-label="Filter by region"
                  value={filters.region}
                  onChange={(e) => updateFilter('region', e.target.value)}
                  className="w-full md:w-auto bg-[#101114] border border-[#292929] rounded-sm px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="all">All Regions</option>
                  {NPC_UNIQUE_REGIONS.map((region) => (
                    <option key={region} value={region}>
                      {region}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by organization"
                  value={filters.organization}
                  onChange={(e) => updateFilter('organization', e.target.value)}
                  className="w-full md:w-auto bg-[#101114] border border-[#292929] rounded-sm px-2.5 py-1.5 text-xs text-[var(--text-primary)] md:max-w-[220px] focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="all">All Organizations</option>
                  {NPC_UNIQUE_ORGANIZATIONS.map((org) => (
                    <option key={org} value={org}>
                      {org}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by portrait status"
                  value={filters.portraitStatus}
                  onChange={(e) =>
                    updateFilter('portraitStatus', e.target.value as 'all' | 'verified' | 'pending')
                  }
                  className="w-full md:w-auto bg-[#101114] border border-[#292929] rounded-sm px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value="all">All Portraits</option>
                  <option value="verified">Verified Portraits ({VERIFIED_PORTRAIT_COUNT})</option>
                  <option value="pending">Pending Generation ({PENDING_PORTRAIT_COUNT})</option>
                </select>
              </div>

              <div className="flex items-center gap-3 text-[#A1A1AA]">
                <span className="font-mono tabular-nums">
                  {filteredDirectory.length} matching · Page {safePage} / {totalPages}
                </span>
                {(filters.search ||
                  filters.category !== 'all' ||
                  filters.industry !== 'all' ||
                  filters.region !== 'all' ||
                  filters.organization !== 'all' ||
                  filters.relationship !== 'all' ||
                  filters.portraitStatus !== 'all') && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-[#D4AF37] hover:text-[#E8C875] underline cursor-pointer whitespace-nowrap"
                  >
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Directory grid (paginated 24 per page for smooth performance) */}
          {pagedDirectory.length === 0 ? (
            <div className="bg-[#101114] border border-[#292929] p-10 text-center space-y-3">
              <p className="text-sm text-[#FFFFFF]">No NPC profiles match the current filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              data-testid="npc-directory-grid"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4"
            >
              {pagedDirectory.map((npc) => {
                const record = socialState.relationships[npc.id];
                const stage = record?.stage ?? 'UNKNOWN';
                const saved = Boolean(record?.savedAsContact);

                return (
                  <article
                    key={npc.id}
                    className="bg-[#101114] border border-[#292929] hover:border-[#735D24] transition-colors flex flex-col overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => openProfile(npc.id)}
                      className="text-left flex-1 flex flex-col cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
                      aria-label={`Open profile for ${npc.fullName}`}
                    >
                      {/* Pure borderless square portrait */}
                      <NpcPortrait profile={npc} />
                      <div className="p-3 space-y-1 flex-1 flex flex-col">
                        <div className="text-[11px] font-mono tabular-nums text-[#71717A] flex items-center justify-between gap-1">
                          <span>{npc.id}</span>
                          <span>{NPC_RELATIONSHIP_STAGE_LABELS[stage]}</span>
                        </div>
                        <h3 className="text-sm font-medium text-[#FFFFFF] leading-snug line-clamp-1">
                          {npc.fullName}
                        </h3>
                        <p className="text-xs text-[#E8C875] line-clamp-1">{npc.occupation}</p>
                        <p className="text-[11px] text-[#A1A1AA] line-clamp-1 mt-auto pt-1">
                          {NPC_CATEGORY_MAP[npc.category].shortLabel} · {npc.city}
                        </p>
                      </div>
                    </button>

                    <div className="px-3 pb-3 pt-1 flex items-center justify-between gap-2 border-t border-[#1C1C1E]">
                      <button
                        type="button"
                        onClick={() => openProfile(npc.id)}
                        className="text-xs text-[#A1A1AA] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => (saved ? onRemoveContact(npc.id) : onSaveContact(npc.id))}
                        aria-label={saved ? `Remove ${npc.fullName} from contacts` : `Save ${npc.fullName} to contacts`}
                        className={`inline-flex items-center gap-1 text-xs transition-colors cursor-pointer ${
                          saved ? 'text-[#E8C875] hover:text-[var(--status-danger)]' : 'text-[#A1A1AA] hover:text-[#D4AF37]'
                        }`}
                      >
                        {saved ? (
                          <>
                            <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                            Saved
                          </>
                        ) : (
                          <>
                            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            Save
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#292929]">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#3F3F46] rounded-sm text-[#FFFFFF] hover:border-[#735D24] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#3F3F46] rounded-sm text-[#FFFFFF] hover:border-[#735D24] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MY CONTACTS */}
      {!selectedProfile && activeTab === 'contacts' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <label htmlFor="npc-contacts-search" className="sr-only">
                Search saved contacts
              </label>
              <Search
                className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="npc-contacts-search"
                type="search"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="Search your saved contacts..."
                className="w-full bg-[#101114] border border-[#3F3F46] rounded-sm pl-9 pr-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <select
              aria-label="Filter contact category"
              value={contactCategory}
              onChange={(e) => setContactCategory(e.target.value as NpcContactCategory)}
              className="bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="all">All Groups</option>
              <option value="personal">Personal</option>
              <option value="business">Business</option>
              <option value="finance">Finance</option>
              <option value="advisory">Advisory</option>
              <option value="operations">Operations</option>
              <option value="community">Community</option>
              <option value="rival">Rival</option>
            </select>

            <select
              aria-label="Sort contacts"
              value={contactSort}
              onChange={(e) => setContactSort(e.target.value as MyContactsSortBy)}
              className="bg-[#101114] border border-[#3F3F46] rounded-sm px-3 py-2 text-xs text-[#FFFFFF] focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="name">Sort: Name</option>
              <option value="recent">Sort: Recent Interaction</option>
              <option value="relationship">Sort: Relationship Level</option>
            </select>

            <button
              type="button"
              onClick={() => setFavoritesOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-sm border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                favoritesOnly
                  ? 'border-[#735D24] bg-[#D4AF37]/15 text-[#E8C875]'
                  : 'border-[#3F3F46] bg-[#101114] text-[#A1A1AA] hover:text-[#FFFFFF]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-[#E8C875]' : ''}`} aria-hidden="true" />
              Favorites Only
            </button>
          </div>

          {myContacts.length === 0 ? (
            <div className="bg-[#101114] border border-[#292929] p-10 text-center space-y-3">
              <p className="text-sm text-[#FFFFFF]">
                {summary.totalSavedContacts === 0
                  ? 'Your personal contact book is empty.'
                  : 'No saved contacts match your current filters.'}
              </p>
              <p className="text-xs text-[#71717A] max-w-md mx-auto">
                Saving an NPC from the directory keeps them in your contact book without automatically turning them into a friend.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('directory');
                  setFavoritesOnly(false);
                  setContactCategory('all');
                  setContactSearch('');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
              >
                Browse NPC Directory
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#292929] border-y border-[#292929]">
              {myContacts.map(({ profile, record }) => {
                const available = isNpcAvailableAtHour(profile, worldHour);
                return (
                  <div
                    key={profile.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#101114]/60 px-2 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openProfile(profile.id)}
                      className="flex items-center gap-3.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="w-12 h-12 shrink-0">
                        <NpcPortrait profile={profile} />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-[#FFFFFF] truncate">
                            {profile.fullName}
                          </span>
                          {record.favorite && (
                            <Star className="h-3 w-3 text-[#E8C875] fill-[#E8C875] shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-xs text-[#E8C875] truncate">
                          {profile.occupation} · {profile.organization}
                        </p>
                        <p className="text-[11px] text-[#71717A] truncate">
                          {NPC_RELATIONSHIP_STAGE_LABELS[record.stage]} ·{' '}
                          <span className="capitalize">{record.contactCategory}</span> ·{' '}
                          {available ? 'Reachable now' : 'Off-hours'}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(profile.id)}
                        aria-label={record.favorite ? `Unfavorite ${profile.fullName}` : `Favorite ${profile.fullName}`}
                        className="p-2 text-[#A1A1AA] hover:text-[#E8C875] transition-colors cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${record.favorite ? 'text-[#E8C875] fill-[#E8C875]' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openProfile(profile.id)}
                        className="px-3 py-1.5 text-xs border border-[#3F3F46] rounded-sm text-[#FFFFFF] hover:border-[#735D24] cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveContact(profile.id)}
                        className="px-3 py-1.5 text-xs border border-[#292929] rounded-sm text-[#A1A1AA] hover:text-[var(--status-danger)] hover:border-[var(--status-danger-border)] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RELATIONSHIP CENTER */}
      {!selectedProfile && activeTab === 'relationships' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              { label: 'Known NPCs', value: summary.totalKnown },
              { label: 'Saved Contacts', value: summary.totalSavedContacts },
              { label: 'Personal Friends', value: summary.totalFriends },
              { label: 'Close Friends', value: summary.totalCloseFriends },
              { label: 'Work Connections', value: summary.totalProfessionalConnections },
              { label: 'Pending Outreach', value: summary.pendingOutreachCount },
            ].map((stat) => (
              <div key={stat.label} className="bg-[#101114] border border-[#292929] p-4 space-y-1">
                <p className="text-xs text-[#71717A]">{stat.label}</p>
                <p className="text-2xl font-mono tabular-nums font-semibold text-[#FFFFFF]">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Inbound NPC outreach */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold text-[#FFFFFF]">Incoming NPC Outreach</h2>
              {summary.pendingOutreach.length === 0 ? (
                <p className="text-xs text-[#71717A] bg-[#101114] border border-[#292929] p-5 leading-relaxed">
                  No unanswered messages right now. As you meet people and save contacts, NPCs will periodically reach out with check-ins, invitations, and industry notes.
                </p>
              ) : (
                <div className="divide-y divide-[#292929] border-y border-[#292929]">
                  {summary.pendingOutreach.map(({ profile, prompt }) => (
                    <div key={prompt.id} className="py-4 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 shrink-0">
                          <NpcPortrait profile={profile} />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-medium text-[#FFFFFF]">{prompt.headline}</p>
                          <p className="text-xs text-[#A1A1AA] leading-relaxed">{prompt.message}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 pl-14">
                        <button
                          type="button"
                          onClick={() => onRespondAgency(profile.id, 'accepted')}
                          className="px-3 py-1.5 text-xs font-semibold rounded-sm bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] cursor-pointer"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondAgency(profile.id, 'deferred')}
                          className="px-3 py-1.5 text-xs rounded-sm border border-[#3F3F46] text-[var(--text-secondary)] hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Later
                        </button>
                        <button
                          type="button"
                          onClick={() => onRespondAgency(profile.id, 'declined')}
                          className="px-3 py-1.5 text-xs rounded-sm border border-[#3F3F46] text-[#A1A1AA] hover:text-[#FFFFFF] cursor-pointer"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={() => openProfile(profile.id)}
                          className="px-3 py-1.5 text-xs text-[#D4AF37] hover:text-[#E8C875] cursor-pointer"
                        >
                          Open Profile
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Relationships & Milestones */}
            <div className="space-y-8">
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-[#FFFFFF]">Recent Relationships</h2>
                {summary.recentRelationships.length === 0 ? (
                  <p className="text-xs text-[#71717A]">Start a conversation in the NPC Directory to build history.</p>
                ) : (
                  <div className="divide-y divide-[#292929] border-y border-[#292929]">
                    {summary.recentRelationships.slice(0, 6).map(({ profile, record }) => (
                      <button
                        key={profile.id}
                        type="button"
                        onClick={() => openProfile(profile.id)}
                        className="w-full py-3 flex items-center gap-3 text-left hover:bg-[#101114]/60 px-2 transition-colors cursor-pointer"
                      >
                        <div className="w-10 h-10 shrink-0">
                          <NpcPortrait profile={profile} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-[#FFFFFF] truncate">{profile.fullName}</p>
                          <p className="text-xs text-[#71717A] truncate">
                            {NPC_RELATIONSHIP_STAGE_LABELS[record.stage]} · {profile.occupation}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-[#E8C875]">
                          {record.trust} trust
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h2 className="text-base font-semibold text-[#FFFFFF]">Relationship Milestones</h2>
                <div className="divide-y divide-[#292929] border-y border-[#292929]">
                  {summary.milestones.map((m) => (
                    <div key={m.id} className="py-3 space-y-0.5">
                      <p className="text-sm text-[#FFFFFF]">{m.label}</p>
                      <p className="text-xs text-[#A1A1AA]">{m.description}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
