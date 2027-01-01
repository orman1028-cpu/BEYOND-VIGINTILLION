import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Crown,
  Gauge,
  Gift,
  Globe2,
  Landmark,
  Lock,
  LogOut,
  Mail,
  Network,
  RefreshCw,
  Shield,
  ShieldCheck,
  Search,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  UserMinus,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import type {
  EconomicSummary,
  ExecutiveAppointment,
  ExecutiveAutonomy,
  ExecutiveGovernance,
  GameState,
  NavTab,
  OrganizationState,
  SectorId,
} from '../engine/types';
import {
  appointCandidate,
  calculateOrganizationEffects,
  createInitialOrganizationState,
  dismissExecutive,
  generateCandidatesForRole,
  getExecutiveHiringCost,
  getExecutiveKpi,
  getAvailablePlayerTitles,
  getOrganizationRole,
  isExecutiveDeployed,
  getOrganizationRoles,
  getRoleEligibility,
  normalizeOrganizationState,
  normalizePlayerProfile,
  transferExecutive,
  setExecutiveAutonomy,
  setSuccessionPlan,
  updateExecutiveGovernance,
  updatePlayerProfile,
} from '../engine/organization';
import { ACHIEVEMENTS, getWealthMilestoneTimeline, isWealthMilestoneReached } from '../engine/data/milestones';
import { getAchievementProfileMastery } from '../engine/AchievementIntelligence';
import { getPlayerEmpireScore } from '../engine/rivalLeague';
import { getTxtCareerAnalytics, getTxtCareerLevel, normalizeCareerState } from '../engine/career';
import { getPersonalFundsBalance } from '../engine/finance/core';
import { getAvailableFounderGifts, getAvailableFounderGiftValue } from '../engine/founderGifts';
import { getUnreadExecutiveMessageCount } from '../engine/executiveInbox';
import { getPlayerProfileNavigationLabels } from '../navigation/registry';
import type { OrganizationRouteSection, ProfileRouteSection } from '../navigation/routes';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import { getTalentTierDefinition } from '../engine/talent';
import { formatDuration, formatMoney, formatUsd } from '../utils/format';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  executiveProfileSchema,
  personalProfileSchema,
  type ExecutiveProfileFormValues,
  type PersonalProfileFormValues,
} from '../engine/validation/profileSchemas';
import { StatusLED } from './ui/StatusLED';
import { LuxuryButton } from './ui/LuxuryButton';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';

const DEFAULT_FOUNDER_BIOGRAPHY = 'Founder and strategic owner of the Beyond Vigintillion enterprise.';

interface WorkspaceProps {
  state: GameState;
  economy: EconomicSummary;
  onSaveState: (state: GameState) => boolean;
  onNavigate?: (tab: NavTab) => void;
  onNavigateSector?: (sectorId: SectorId) => void;
  activeSection?: OrganizationTab;
  onSectionChange?: (section: OrganizationTab) => void;
  activeProfileSection?: ProfileRouteSection;
  onProfileSectionChange?: (section: ProfileRouteSection) => void;
  onAcceptTxtOffer?: () => void;
  onJoinLegacyTxt?: () => void;
  onClockInTxt?: () => void;
  onResignAndBuyRestaurant?: () => void;
  onResignTxtEmployment?: () => void;
  onOpenResignFlow?: () => void;
  onNavigateOrganizationSection?: (section: OrganizationRouteSection) => void;
}

const panelClass = 'bv-panel border border-[var(--border-subtle)] bg-[var(--bg-surface)]';
const goldText = 'text-[var(--accent-gold)]';
const subdued = 'text-[var(--text-muted)]';
const numberClass = 'font-mono tabular-nums font-normal text-[var(--text-primary)]';


type PremiumOptionStatus = 'available' | 'locked' | 'filled' | 'neutral';

interface PremiumSelectOption {
  value: string;
  label: string;
  detail?: string;
  group?: string;
  status?: PremiumOptionStatus;
}

function PremiumSelect({
  id,
  value,
  onChange,
  options,
  title,
  subtitle,
  placeholder = 'Choose an option',
  ariaLabel,
  searchable = false,
  disabled = false,
  compact = false,
  className = 'w-full',
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: PremiumSelectOption[];
  title: string;
  subtitle?: string;
  placeholder?: string;
  ariaLabel: string;
  searchable?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const selected = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) => {
    const searchText = [option.label, option.detail, option.group, option.status]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase();
    return searchText.includes(query.trim().toLocaleLowerCase());
  });
  const groupedOptions = filteredOptions.reduce<Array<{ label: string; items: PremiumSelectOption[] }>>((groups, option) => {
    const groupLabel = option.group ?? 'Options';
    const existing = groups.find((group) => group.label === groupLabel);
    if (existing) existing.items.push(option);
    else groups.push({ label: groupLabel, items: [option] });
    return groups;
  }, []);
  const hasGroups = options.some((option) => Boolean(option.group));

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  useEffect(() => {
    if (!open || !searchable) return;
    searchRef.current?.focus();
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const statusLabel = (status?: PremiumOptionStatus) => {
    if (status === 'available') return 'Available';
    if (status === 'locked') return 'Locked';
    if (status === 'filled') return 'Filled';
    return '';
  };
  const statusClass = (status?: PremiumOptionStatus) => {
    if (status === 'available') return 'border-[#D4AF37]/30 bg-[#D4AF37]/[0.08] text-[var(--accent-gold-bright)]';
    if (status === 'locked') return 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]';
    if (status === 'filled') return 'border-[#735D24] bg-[#1C1C1E] text-[#A1A1AA]';
    return 'border-[var(--border-subtle)] bg-white/[0.03] text-[var(--text-muted)]';
  };

  return (
    <div ref={rootRef} className={'relative ' + (open ? 'z-[90] ' : '') + className}>
      <button
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={
          'group flex w-full items-center justify-between gap-3 border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]/50 disabled:cursor-not-allowed disabled:opacity-40 ' +
          (compact
            ? 'min-h-9 min-w-[132px] border-white/[0.12] bg-[var(--bg-inset)] px-2.5 text-[10px] text-[var(--text-primary)] hover:border-[#D4AF37]/40'
            : 'min-h-11 border-[#D4AF37]/25 bg-[var(--bg-inset)] px-3.5 text-xs text-[var(--text-primary)] shadow-[inset_0_1px_0_rgba(255,255,255,0.035)] hover:border-[#D4AF37]/55')
        }
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? placeholder}</span>
        <span className="flex shrink-0 items-center gap-2">
          {selected?.status && selected.status !== 'neutral' && (
            <span className={'hidden rounded-full border px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wider sm:inline-flex ' + statusClass(selected.status)}>
              {statusLabel(selected.status)}
            </span>
          )}
          <ChevronDown className={'h-4 w-4 text-[var(--accent-gold)] transition-transform duration-200 ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 p-3 backdrop-blur-[3px] sm:absolute sm:inset-auto sm:left-0 sm:top-[calc(100%+0.5rem)] sm:z-[80] sm:block sm:w-full sm:bg-transparent sm:p-0 sm:backdrop-blur-none"
          onClick={close}
        >
          <section
            className="flex max-h-[min(82vh,44rem)] w-full flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[var(--bg-inset)] shadow-[0_24px_80px_rgba(0,0,0,0.72)] sm:max-h-[min(72vh,38rem)] sm:rounded-xl sm:shadow-[0_24px_70px_rgba(0,0,0,0.72)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="h-[2px] shrink-0 bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5 sm:px-3.5 sm:py-3">
              <div className="min-w-0">
                <div className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)]">Beyond Vigintillion</div>
                <h3 className="mt-1 text-sm font-semibold text-[var(--accent-champagne)]">{title}</h3>
                {subtitle && <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">{subtitle}</p>}
              </div>
              <button
                type="button"
                aria-label="Close selection"
                onClick={close}
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[#D4AF37]/35 hover:text-[var(--accent-gold-bright)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {searchable && (
              <div className="border-b border-white/[0.07] p-3 sm:p-2.5">
                <div className="flex min-h-10 items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 focus-within:border-[#D4AF37]/50">
                  <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search positions..."
                    aria-label={'Search ' + title.toLowerCase()}
                    className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                  <span className="font-mono text-[9px] text-[var(--text-muted)]">{filteredOptions.length}</span>
                </div>
              </div>
            )}

            <div
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-1.5"
            >
              {groupedOptions.length > 0 ? groupedOptions.map((group) => (
                <div key={group.label}>
                  {hasGroups && (
                    <div className="sticky top-0 z-[1] border-b border-white/[0.06] bg-[var(--bg-inset)]/95 px-2.5 py-2 text-[8px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)] backdrop-blur">
                      {group.label}
                    </div>
                  )}
                  <div className="space-y-1 py-1">
                    {group.items.map((option) => {
                      const active = option.value === value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          aria-disabled={Boolean(option.status === 'neutral' && disabled)}
                          onClick={() => {
                            onChange(option.value);
                            close();
                          }}
                          className={
                            'flex min-h-12 w-full items-center gap-3 border px-3 py-2.5 text-left transition-colors ' +
                            (active
                              ? 'border-[#D4AF37]/35 bg-[#D4AF37]/[0.09]'
                              : 'border-transparent bg-white/[0.015] hover:border-[var(--border-subtle)] hover:bg-white/[0.045]')
                          }
                        >
                          <span className="min-w-0 flex-1">
                            <span className={'block truncate text-xs font-medium ' + (active ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-primary)]')}>
                              {option.label}
                            </span>
                            {option.detail && <span className="mt-0.5 block truncate text-[9px] text-[var(--text-muted)]">{option.detail}</span>}
                          </span>
                          {option.status && option.status !== 'neutral' && (
                            <span className={'shrink-0 rounded-full border px-2 py-1 text-[8px] font-semibold uppercase tracking-wider ' + statusClass(option.status)}>
                              {statusLabel(option.status)}
                            </span>
                          )}
                          <span className={'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ' + (active ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-gold-bright)]' : 'border-neutral-600 text-transparent')}>
                            {active && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )) : (
                <div className="px-4 py-10 text-center">
                  <Search className="mx-auto h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">No matching options</p>
                  <p className="mt-1 text-[9px] text-[var(--text-muted)]">Try another search term.</p>
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between border-t border-white/[0.07] px-4 py-2.5 text-[9px] text-[var(--text-muted)] sm:px-3.5">
              <span>{filteredOptions.length} options</span>
              <span className="uppercase tracking-[0.14em] text-[var(--accent-gold-active)]">Secure local selection</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}



const EMBLEMS = [
  { id: 'crown', label: 'Crown', icon: Crown },
  { id: 'landmark', label: 'Landmark', icon: Landmark },
  { id: 'shield', label: 'Shield', icon: Shield },
  { id: 'globe', label: 'Globe', icon: Globe2 },
  { id: 'star', label: 'Star', icon: Star },
  { id: 'briefcase', label: 'Briefcase', icon: BriefcaseBusiness },
  { id: 'signature_crest', label: 'Signature Crest', icon: Award },
] as const;

function MetricCard({ label, value, detail, icon: Icon, valueFont = 'numeric' }: {
  label: string;
  value: string;
  detail?: string;
  icon: typeof Wallet;
  valueFont?: 'numeric' | 'display';
}) {
  const valueClass = valueFont === 'display'
    ? 'font-sans font-light text-[1.02rem] sm:text-[1.15rem] leading-[1.35] tracking-[0.01em] text-[var(--text-primary)]'
    : 'font-mono tabular-nums font-normal text-lg sm:text-xl text-[var(--text-primary)]';

  return (
    <div className={panelClass + ' p-3 sm:p-4'}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-normal uppercase tracking-[0.16em] text-[var(--text-muted)]">{label}</span>
        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold-soft)]" strokeWidth={1.5} aria-hidden="true" />
      </div>
      <div className={'mt-2 sm:mt-3 ' + valueClass}>{value}</div>
      {detail && <p className="mt-1 text-[11px] font-normal leading-relaxed text-[var(--text-muted)]">{detail}</p>}
    </div>
  );
}


export function PersonalProfileView({
  state,
  onSaveState,
  onNavigate,
  activeProfileSection,
  onProfileSectionChange,
  onAcceptTxtOffer,
  onJoinLegacyTxt,
  onClockInTxt,
  onResignAndBuyRestaurant,
}: WorkspaceProps) {
  const profile = normalizePlayerProfile(state.playerProfile, state.createdAt);
  const analytics = useMemo(() => getTxtCareerAnalytics(state), [state]);
  const clock = useMemo(() => getWorldTimeSnapshot(state.worldTime), [state.worldTime]);
  const {
    career,
    level: position,
    progression,
    salaryMultiplier,
    meritRating,
    shiftSlot,
    jurisdiction,
    shiftProgress,
    attendance,
    missions,
    rewards,
    capital,
    nextBestAction,
  } = analytics;

  const [localSection, setLocalSection] = useState<ProfileRouteSection>('overview');
  const activeTab = activeProfileSection ?? localSection;
  const setActiveTab = (section: ProfileRouteSection) => {
    setLocalSection(section);
    onProfileSectionChange?.(section);
  };

  const profileNavigationLabel = getPlayerProfileNavigationLabels(false, career).label;
  const personalFunds = capital.personalSavings;
  const availableGiftsCount = getAvailableFounderGifts(state.founderGifts).length;
  const availableGiftValueUsd = getAvailableFounderGiftValue(state.founderGifts);
  const unreadMailCount = getUnreadExecutiveMessageCount(state.executiveInbox);
  const achievementMastery = getAchievementProfileMastery(state.achievements);
  const bankAccountCount = state.banking?.accounts.length ?? 0;

  const untouchedFounderName = profile.displayName === 'Founder' && profile.updatedAt <= profile.createdAt;
  const defaultDisplayName = untouchedFounderName ? 'Player' : profile.displayName;
  const defaultBiography = profile.biography === DEFAULT_FOUNDER_BIOGRAPHY && profile.updatedAt <= profile.createdAt
    ? ''
    : profile.biography;
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  const safeDefaultEmblem = (EMBLEMS.some((item) => item.id === profile.emblem)
    ? profile.emblem
    : 'crown') as ExecutiveProfileFormValues['emblem'];
  const [selectedEmblem, setSelectedEmblem] = useState<ExecutiveProfileFormValues['emblem']>(safeDefaultEmblem);

  const {
    register: registerPersonal,
    handleSubmit: handlePersonalSubmit,
    reset: resetPersonal,
    watch: watchPersonal,
    formState: { errors: personalErrors, isDirty: isPersonalDirty, isSubmitting: isPersonalSubmitting },
  } = useForm<PersonalProfileFormValues>({
    resolver: zodResolver(personalProfileSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      displayName: defaultDisplayName,
      biography: defaultBiography,
    },
  });

  const watchedPersonalName = watchPersonal('displayName');
  const watchedPersonalBio = watchPersonal('biography') ?? '';
  const isEmblemDirty = selectedEmblem !== safeDefaultEmblem;
  const hasUnsavedIdentityChanges = isPersonalDirty || isEmblemDirty;

  // Guard reset so 1Hz world ticks or background updates never discard unsaved user typing.
  useEffect(() => {
    if (!isPersonalDirty) {
      resetPersonal({
        displayName: defaultDisplayName,
        biography: defaultBiography,
      });
    }
  }, [defaultDisplayName, defaultBiography, isPersonalDirty, resetPersonal]);

  useEffect(() => {
    setSelectedEmblem(safeDefaultEmblem);
  }, [safeDefaultEmblem]);

  const EmblemIcon = EMBLEMS.find((item) => item.id === selectedEmblem)?.icon ?? UserRound;

  const isAscendedAlumni = career.status === 'RESIGNED' && !capital.hasAnyBusiness && state.prestigeCount > 0;
  const statusLabel = career.status === 'ACTIVE'
    ? 'Active employee'
    : career.status === 'OFFER_PENDING'
      ? 'Offer pending'
      : isAscendedAlumni
        ? `Ascended founder · Cycle ${state.prestigeCount + 1}`
        : career.status === 'RESIGNED'
          ? 'TXT alumni'
          : 'Independent profile';

  const statusTone = career.status === 'ACTIVE'
    ? 'operational'
    : career.status === 'OFFER_PENDING'
      ? 'warning'
      : 'neutral';

  const saveIdentity = handlePersonalSubmit((values) => {
    const trimmedName = values.displayName.trim();
    const resolvedDisplayName =
      untouchedFounderName && trimmedName === 'Player'
        ? profile.displayName
        : trimmedName;
    const saved = onSaveState(updatePlayerProfile(state, {
      displayName: resolvedDisplayName,
      biography: values.biography,
      title: profile.title,
      emblem: selectedEmblem,
    }));
    if (saved) {
      resetPersonal({
        displayName: resolvedDisplayName === 'Founder' && untouchedFounderName ? 'Player' : resolvedDisplayName,
        biography: values.biography,
      });
      setSaveStatus('saved');
    } else {
      setSaveStatus('failed');
    }
  });

  const performanceIndexPct = meritRating.ratedShifts > 0
    ? Math.max(0, Math.min(100, (meritRating.avgPointsPerShift / 80) * 100))
    : 0;

  const competencyPillars = [
    {
      label: 'Attendance punctuality',
      value: `${attendance.attendanceRatePct.toFixed(0)}%`,
      pct: attendance.attendanceRatePct,
      detail: attendance.shiftsRecorded > 0
        ? `${attendance.onTimeShifts} on-time · ${attendance.lateShifts} late`
        : 'Starts after first completed shift',
    },
    {
      label: 'Daily assignments mastery',
      value: `${missions.missionClaimRatePct.toFixed(0)}%`,
      pct: missions.missionClaimRatePct,
      detail: `${missions.reportsClaimedCount} reports · ${missions.skillsClaimedCount} checkpoints`,
    },
    {
      label: 'Merit performance index',
      value: meritRating.ratedShifts > 0 ? `${meritRating.avgPointsPerShift.toFixed(1)} / 80` : '—',
      pct: performanceIndexPct,
      detail: `${meritRating.label} (+${(meritRating.meritBonusRate * 100).toFixed(0)}% shift bonus)`,
    },
    {
      label: career.status === 'RESIGNED' ? 'Contributed founder capital' : 'Business capital readiness',
      value: career.status === 'RESIGNED'
        ? formatUsd(career.contributedCapital, state.settings)
        : `${capital.capitalReadinessPct.toFixed(1)}%`,
      pct: career.status === 'RESIGNED' ? 100 : capital.capitalReadinessPct,
      detail: career.status === 'RESIGNED'
        ? 'Completed TWENTY 8 founder capital milestone'
        : `${formatUsd(capital.capitalGap, state.settings)} remaining to Restaurant`,
    },
  ];

  const unlockedAwards = [...new Set(state.achievements)]
    .map((achievementId) => ACHIEVEMENTS.find((item) => item.id === achievementId))
    .filter((item): item is (typeof ACHIEVEMENTS)[number] => Boolean(item))
    .slice(-4)
    .reverse();

  const shiftCompletedToday = Math.max(
    career.lastShiftCompletedCalendarDay || 0,
    career.lastShiftDay || 0
  ) >= clock.dayNumber;
  const canClockInDirectly = career.status === 'ACTIVE' && !shiftProgress.active && !shiftCompletedToday && Boolean(onClockInTxt);

  const handlePrimaryDossierAction = () => {
    if (nextBestAction.id === 'accept-offer' && onAcceptTxtOffer) {
      onAcceptTxtOffer();
      return;
    }
    if (nextBestAction.id === 'enroll' && onJoinLegacyTxt) {
      onJoinLegacyTxt();
      return;
    }
    if (nextBestAction.id === 'resign-and-buy' && onResignAndBuyRestaurant) {
      onResignAndBuyRestaurant();
      return;
    }
    if (nextBestAction.id === 'clock-in' && canClockInDirectly && onClockInTxt) {
      onClockInTxt();
      return;
    }
    onNavigate?.(nextBestAction.id === 'open-empire' ? 'empire' : 'career');
  };

  const dossierTabs: Array<{ id: ProfileRouteSection; label: string; shortLabel: string; icon: typeof UserRound }> = [
    { id: 'overview', label: 'Dossier', shortLabel: 'Dossier', icon: UserRound },
    { id: 'progression', label: 'Career & Skills', shortLabel: 'Career', icon: TrendingUp },
    { id: 'identity', label: 'Identity & Honors', shortLabel: 'Identity', icon: Award },
  ];

  const transitionBorderClass =
    nextBestAction.tone === 'emerald'
      ? 'border-[var(--led-operational-border)]'
      : nextBestAction.tone === 'amber'
        ? 'border-[var(--led-warning-border)]'
        : nextBestAction.tone === 'gold'
          ? 'border-[var(--border-gold)]'
          : 'border-[var(--border-subtle)]';

  return (
    <div className="mx-auto max-w-6xl space-y-3.5 pb-4">
      {/* Compact Character Dossier Header */}
      <LuxuryGlassCard as="header" variant="obsidian" className="relative overflow-hidden border-[var(--border-gold)]" contentClassName="p-3.5 sm:p-5">
        <img
          src={VISUAL_ASSETS.careerPenthouse}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[70%_48%] opacity-48"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.78) 54%, rgba(0,0,0,0.44) 100%), linear-gradient(180deg, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.76) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#D4AF37]/55 via-[#E8C875]/22 to-transparent"
        />
        <div className="relative flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
          <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-[var(--border-gold)] bg-[var(--bg-inset)] text-[var(--accent-gold-soft)] sm:h-16 sm:w-16">
              <EmblemIcon className="h-6 w-6 sm:h-8 sm:w-8" strokeWidth={1.35} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                <span>{profileNavigationLabel}</span>
                <span className="hidden sm:inline" aria-hidden="true">·</span>
                <StatusLED tone={statusTone} label={statusLabel} size="sm" />
                {career.status === 'ACTIVE' && (
                  <>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">Slot {shiftSlot.windowLabel}</span>
                  </>
                )}
              </div>
              <h1
                className="mt-1 truncate text-xl font-light tracking-[0.03em] text-[var(--accent-champagne)] sm:text-2xl"
                style={{ fontFamily: 'var(--font-sans)', fontWeight: 300 }}
              >
                {watchedPersonalName || defaultDisplayName}
              </h1>
              <p className="mt-0.5 text-xs leading-snug text-[var(--text-secondary)] sm:truncate">
                {career.status === 'ACTIVE'
                  ? `${position.title} · Grade ${career.level} · ${position.department} at TWENTY 8${career.employeeId ? ` · ID ${career.employeeId}` : ''}`
                  : isAscendedAlumni
                    ? `TXT Alumni (${position.title}) · Prestige Cycle ${state.prestigeCount + 1}`
                    : career.status === 'OFFER_PENDING'
                      ? 'TWENTY 8 employment appointment ready for signature'
                      : `Independent personal dossier · Banking, Freelance & Wealth accumulation${career.employeeId ? ` · Former ID ${career.employeeId}` : ''}`}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center lg:border-t-0 lg:pt-0">
            <div className="flex items-baseline justify-between gap-2 sm:block sm:min-w-[116px] sm:pr-2 lg:text-right">
              <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Personal funds</div>
              <div className="font-mono text-base font-medium tabular-nums text-[var(--accent-gold-bright)] sm:text-lg">
                {formatUsd(personalFunds, state.settings)}
              </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <LuxuryButton
                type="button"
                variant={nextBestAction.id === 'resign-and-buy' || nextBestAction.id === 'accept-offer' || canClockInDirectly ? 'gold' : 'obsidian'}
                size="sm"
                onClick={handlePrimaryDossierAction}
                data-testid="personal-profile-primary-cta"
                className="min-h-10 w-full justify-center sm:min-h-11 sm:w-auto sm:px-4.5 sm:text-sm"
              >
                <span>{nextBestAction.ctaLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </LuxuryButton>
              {onNavigate && (
                <LuxuryButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate(career.status === 'RESIGNED' ? 'empire' : 'career')}
                  className="min-h-10 w-full justify-center sm:min-h-11 sm:w-auto sm:px-4.5 sm:text-sm"
                >
                  {career.status === 'RESIGNED' ? 'Empire' : 'TXT Career'}
                </LuxuryButton>
              )}
            </div>
          </div>
        </div>
      </LuxuryGlassCard>

      {/* Compact Section Switcher */}
      <nav aria-label="Profile sections" className="grid grid-cols-3 gap-1.5 border-b border-[var(--border-subtle)] pb-2 sm:flex sm:flex-wrap">
        {dossierTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={
                'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap border px-2 py-1.5 text-[11px] transition-colors sm:justify-start sm:gap-2 sm:px-3.5 sm:text-xs ' +
                (active
                  ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-gold-bright)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]')
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.id === 'identity' && hasUnsavedIdentityChanges && (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--led-warning)]" aria-label="Unsaved changes" />
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: DOSSIER OVERVIEW (No Vertical SaaS Sprawl) */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {/* 4-Vital Telemetry Strip */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label="Current role"
              value={career.status === 'ACTIVE' ? position.title : statusLabel}
              detail={career.status === 'ACTIVE' ? `Level ${career.level} · ${salaryMultiplier.toFixed(2)}× pay` : 'TWENTY 8 status'}
              icon={BriefcaseBusiness}
              valueFont="display"
            />
            <MetricCard
              label="Shifts & streak"
              value={career.completedShifts.toLocaleString('en-US')}
              detail={attendance.shiftsRecorded > 0 ? `${attendance.attendanceRatePct.toFixed(0)}% on-time · ${attendance.onTimeStreak} streak` : attendance.windowStatusLabel}
              icon={CalendarClock}
            />
            <MetricCard
              label="Merit & XP"
              value={meritRating.label}
              detail={`${career.experiencePoints.toLocaleString('en-US')} XP · +${(meritRating.meritBonusRate * 100).toFixed(0)}% bonus`}
              icon={Award}
              valueFont="display"
            />
            <MetricCard
              label="First company target"
              value={
                capital.alreadyOwnsRestaurant
                  ? 'Owned'
                  : career.status === 'RESIGNED'
                    ? 'Unlocked'
                    : capital.canResignAndBuy
                      ? 'Ready now'
                      : capital.canAffordRestaurant
                        ? 'Blocked'
                        : capital.estimatedShiftsToRestaurant === null
                          ? '—'
                          : `~${capital.estimatedShiftsToRestaurant} shifts`
              }
              detail={
                capital.alreadyOwnsRestaurant
                  ? 'Active dual-role ownership'
                  : career.status === 'RESIGNED'
                    ? `Contributed ${formatUsd(career.contributedCapital, state.settings)}`
                    : `${capital.capitalReadinessPct.toFixed(1)}% under ${jurisdiction.label}`
              }
              icon={Target}
            />
          </section>

          {/* Unified Transition & Mission Console */}
          <section className={`${panelClass} ${transitionBorderClass} p-3.5 sm:p-5`}>
            <div className="grid gap-4 lg:grid-cols-[1.25fr_0.95fr] lg:items-center lg:gap-5">
              <div className="min-w-0 space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
                      {career.status === 'RESIGNED' ? 'Entrepreneurial transition complete' : 'Founder transition track'}
                    </div>
                    <h2 className="mt-1 text-base font-medium text-[var(--accent-champagne)]">{nextBestAction.title}</h2>
                  </div>
                  {career.status !== 'RESIGNED' && (
                    <span className="font-mono text-sm font-medium tabular-nums text-[var(--led-operational)]">
                      {capital.capitalReadinessPct.toFixed(1)}%
                    </span>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{nextBestAction.description}</p>

                {career.status !== 'RESIGNED' && (
                  <>
                    <div
                      className="h-2 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                      role="progressbar"
                      aria-label="Founder startup capital readiness"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(capital.capitalReadinessPct)}
                    >
                      <div
                        className="h-full bg-gradient-to-r from-[var(--accent-gold)] to-[var(--led-operational)] transition-[width]"
                        style={{ width: capital.capitalReadinessPct + '%' }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>
                        Liquid funds: <strong className="font-mono text-[var(--text-primary)]">{formatUsd(personalFunds, state.settings)}</strong>
                      </span>
                      <span>
                        Restaurant price: <strong className="font-mono text-[var(--text-primary)]">{formatUsd(capital.restaurantPrice, state.settings)}</strong>
                        {capital.capitalGap.m > 0 ? ` · Gap ${formatUsd(capital.capitalGap, state.settings)}` : ' · Covered'}
                      </span>
                    </div>
                  </>
                )}

                {career.status === 'ACTIVE' && !capital.alreadyOwnsRestaurant && !capital.workforceReadyForFirstRestaurant && capital.workforceBlockerMessage && (
                  <div className="flex items-start gap-2 border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-3 py-2 text-xs text-[var(--led-warning)]">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--led-warning)]" aria-hidden="true" />
                    <span>{capital.workforceBlockerMessage}</span>
                  </div>
                )}

                {career.status === 'ACTIVE' && capital.canAffordRestaurant && !capital.alreadyOwnsRestaurant && career.currentShift && (
                  <div className="flex items-start gap-2 border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-3 py-2 text-xs text-[var(--led-warning)]">
                    <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--led-warning)]" aria-hidden="true" />
                    <span>Startup capital is covered. Finish and clock out of your active shift before triggering resignation.</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Cumulative TXT earnings</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">{formatUsd(career.lifetimeCareerEarnings, state.settings)}</span>
                  </div>
                  {career.status !== 'RESIGNED' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">Est. max net (pending shift &amp; payroll)</span>
                      <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">{formatUsd(rewards.netMax, state.settings)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Payroll policy</span>
                    <span className="text-[var(--text-primary)]">{jurisdiction.label}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Workforce pool (13 needed)</span>
                    <span className={capital.workforceReadyForFirstRestaurant ? 'text-[var(--led-operational)]' : 'text-[var(--led-warning)]'}>
                      {capital.workforceReadyForFirstRestaurant ? 'Qualified pool ready' : 'Shortage detected'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {capital.canResignAndBuy && onResignAndBuyRestaurant ? (
                    <LuxuryButton
                      type="button"
                      variant="obsidian"
                      size="sm"
                      onClick={onResignAndBuyRestaurant}
                      className="min-h-10 w-full justify-center border-[var(--border-gold)] text-[var(--accent-gold-bright)]"
                    >
                      <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Resign &amp; Acquire Restaurant</span>
                    </LuxuryButton>
                  ) : (
                    <LuxuryButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigate?.(career.status === 'RESIGNED' ? 'empire' : 'career')}
                      className="min-h-10 w-full justify-center"
                    >
                      <span>{career.status === 'RESIGNED' ? 'Open Corporate Empire' : 'Open Operations Floor'}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </LuxuryButton>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Compact Personal Ecosystem Quick-Access Row */}
          <section aria-label="Personal ecosystem" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              {
                tab: 'banking' as NavTab,
                label: 'Banking & Payments',
                shortLabel: 'Banking',
                value: bankAccountCount > 0 ? `${bankAccountCount} account${bankAccountCount > 1 ? 's' : ''}` : 'Open account',
                detail: `${formatUsd(personalFunds, state.settings)} personal`,
                icon: Landmark,
              },
              {
                tab: 'freelance' as NavTab,
                label: 'Freelance Market',
                shortLabel: 'Freelance',
                value: 'Side income',
                detail: 'Independent contracts',
                icon: BriefcaseBusiness,
              },
              {
                tab: 'gifts' as NavTab,
                label: 'Gift Vault',
                shortLabel: 'Gift Vault',
                value: availableGiftsCount > 0 ? `${availableGiftsCount} ready` : 'Clear',
                detail: availableGiftsCount > 0 ? `$${availableGiftValueUsd.toLocaleString('en-US')} waiting` : 'Every 5 min cycle',
                icon: Gift,
              },
              {
                tab: 'inbox' as NavTab,
                label: 'Executive Mail',
                shortLabel: 'Exec Mail',
                value: unreadMailCount > 0 ? `${unreadMailCount} unread` : 'Caught up',
                detail: 'Notices & dispatches',
                icon: Mail,
              },
            ].map((item) => {
              const ItemIcon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  disabled={!onNavigate}
                  onClick={() => onNavigate?.(item.tab)}
                  className={`${panelClass} group flex min-h-[76px] cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:border-[var(--border-gold)] disabled:cursor-default sm:gap-3 sm:px-3.5 sm:py-3`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      <ItemIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold-soft)]" aria-hidden="true" />
                      <span className="truncate sm:hidden">{item.shortLabel}</span>
                      <span className="hidden truncate sm:inline">{item.label}</span>
                    </div>
                    <div className="mt-1 truncate font-mono text-sm tabular-nums text-[var(--accent-champagne)]">{item.value}</div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{item.detail}</div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                </button>
              );
            })}
          </section>
        </div>
      )}

      {/* TAB 2: CAREER & SKILLS */}
      {activeTab === 'progression' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Professional development</div>
                <h2 className="mt-1 text-base font-semibold text-[var(--accent-champagne)]">{position.title}</h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">{position.department} · Employee grade {career.level}</p>
              </div>
              <div className="font-mono text-sm tabular-nums text-[var(--accent-gold-bright)]">{career.experiencePoints.toLocaleString('en-US')} XP</div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {progression.nextPosition ? `Next rank · ${progression.nextPosition.title}` : 'Highest employee grade reached'}
                </span>
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                  {progression.nextThreshold === null ? 'MAX' : `${progression.remainingXp.toLocaleString('en-US')} XP left`}
                </span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
                role="progressbar"
                aria-label="Professional development progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progression.progressPct)}
              >
                <div
                  className="h-full"
                  style={{
                    width: progression.progressPct + '%',
                    background: 'linear-gradient(90deg, var(--accent-gold), var(--accent-gold-bright))',
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-[var(--text-muted)]">
                <span>{progression.currentThreshold.toLocaleString('en-US')} XP</span>
                <span>{progression.nextThreshold === null ? 'General Manager' : `${progression.nextThreshold.toLocaleString('en-US')} XP target`}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--border-subtle)] pt-3.5">
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Joined TXT</div>
                <div className="mt-1 text-xs text-[var(--text-primary)]">{career.joinedAt ? new Date(career.joinedAt).toLocaleDateString() : 'Not recorded'}</div>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Shift roster</div>
                <div className="mt-1 text-xs text-[var(--text-primary)]">{shiftSlot.label}</div>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Payroll preset</div>
                <div className="mt-1 truncate text-xs text-[var(--text-primary)]">{jurisdiction.label}</div>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Performance pts</div>
                <div className="mt-1 font-mono text-xs tabular-nums text-[var(--accent-gold-bright)]">{career.performancePoints.toLocaleString('en-US')} pts</div>
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Promotions &amp; milestones</div>
              <div className="mt-2 space-y-2">
                {career.promotionHistory.length === 0 ? (
                  <div className="border border-dashed border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
                    {progression.nextPosition
                      ? `First promotion (${progression.nextPosition.title}) unlocks at ${progression.nextThreshold?.toLocaleString('en-US')} XP.`
                      : 'No promotion record has been added yet.'}
                  </div>
                ) : (
                  career.promotionHistory.slice(-4).reverse().map((promotion) => (
                    <div
                      key={promotion.level + '-' + promotion.timestamp}
                      className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2 last:border-0"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs text-[var(--text-primary)]">{promotion.title}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">Grade {promotion.level} · World Day {promotion.dayNumber}</div>
                      </div>
                      <div className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {promotion.timestamp ? new Date(promotion.timestamp).toLocaleDateString() : '—'}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Employee competency pillars</h2>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('career')}
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 px-1.5 text-[11px] font-medium text-[var(--accent-gold)] hover:text-[var(--accent-champagne)]"
                >
                  Open Shifts <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="space-y-4">
              {competencyPillars.map((pillar) => (
                <div key={pillar.label}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-primary)]">{pillar.label}</span>
                    <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">{pillar.value}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                    <div className="h-full bg-[var(--accent-gold)]" style={{ width: `${Math.max(0, Math.min(100, pillar.pct))}%` }} />
                  </div>
                  <div className="mt-1 text-[10px] text-[var(--text-muted)]">{pillar.detail}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: IDENTITY & HONORS */}
      {activeTab === 'identity' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={panelClass + ' p-4 sm:p-5'}>
            <form onSubmit={saveIdentity} noValidate className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Personal identity</h2>
                </div>
                {hasUnsavedIdentityChanges && (
                  <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--led-warning)]">
                    Unsaved changes
                  </span>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-personal-name">Display name</label>
                <input
                  id="bv-personal-name"
                  maxLength={36}
                  aria-invalid={Boolean(personalErrors.displayName)}
                  aria-describedby={personalErrors.displayName ? 'bv-personal-name-err' : undefined}
                  {...registerPersonal('displayName', { onChange: () => setSaveStatus('idle') })}
                  className={`min-h-10 w-full border bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] outline-none transition-colors ${
                    personalErrors.displayName
                      ? 'border-[var(--led-critical)] focus:border-[var(--led-critical)]'
                      : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'
                  }`}
                  placeholder="Enter your name"
                />
                {personalErrors.displayName && (
                  <p id="bv-personal-name-err" role="alert" className="text-[10px] text-[var(--led-critical)]">
                    {personalErrors.displayName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-personal-bio">About me</label>
                <textarea
                  id="bv-personal-bio"
                  rows={2}
                  maxLength={180}
                  aria-invalid={Boolean(personalErrors.biography)}
                  aria-describedby={personalErrors.biography ? 'bv-personal-bio-err' : undefined}
                  {...registerPersonal('biography', { onChange: () => setSaveStatus('idle') })}
                  className={`w-full resize-y border bg-[var(--bg-inset)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] outline-none transition-colors ${
                    personalErrors.biography
                      ? 'border-[var(--led-critical)] focus:border-[var(--led-critical)]'
                      : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'
                  }`}
                  placeholder="Write a short personal description (carries into your Executive Profile)"
                />
                <div className="flex items-center justify-between gap-2">
                  {personalErrors.biography ? (
                    <p id="bv-personal-bio-err" role="alert" className="text-[10px] text-[var(--led-critical)]">
                      {personalErrors.biography.message}
                    </p>
                  ) : (
                    <span className="text-[10px] text-[var(--text-muted)]">Carries forward when you become an Executive</span>
                  )}
                  <div className="shrink-0 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{watchedPersonalBio.length}/180</div>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Personal crest emblem</div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {EMBLEMS.map((item) => {
                    const Icon = item.icon;
                    const active = selectedEmblem === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setSelectedEmblem(item.id);
                          setSaveStatus('idle');
                        }}
                        className={
                          'flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 border px-2 py-1.5 transition-colors ' +
                          (active
                            ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-gold-bright)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]')
                        }
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span className="truncate text-[10px]">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <span className="text-[10px] text-[var(--text-muted)]">Stored locally in this save.</span>
                <LuxuryButton
                  type="submit"
                  variant="gold"
                  size="md"
                  className="w-full sm:w-auto"
                  disabled={isPersonalSubmitting}
                >
                  {saveStatus === 'saved' && !hasUnsavedIdentityChanges ? 'Saved' : saveStatus === 'failed' ? 'Retry Save' : 'Save profile'}
                </LuxuryButton>
              </div>
              {saveStatus === 'saved' && !hasUnsavedIdentityChanges && (
                <p role="status" className="text-[11px] font-medium text-[var(--led-operational)]">
                  Personal profile saved.
                </p>
              )}
              {saveStatus === 'failed' && (
                <p role="alert" className="text-[11px] font-medium text-[var(--led-critical)]">
                  Could not save personal details. Check browser storage and retry.
                </p>
              )}
            </form>
          </section>

          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Honors &amp; milestones</h2>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('achievements')}
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 px-1.5 text-[11px] font-medium text-[var(--accent-gold)] hover:text-[var(--accent-champagne)]"
                >
                  View all <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Achievement mastery</span>
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">{achievementMastery.unlockedCount}/{achievementMastery.totalCount}</span>
              </div>
              <div className="mt-1 text-[10px] text-[var(--text-muted)]">Next mastery rank: {achievementMastery.nextTitle}</div>
            </div>
            {unlockedAwards.length > 0 ? (
              <div className="space-y-2">
                {unlockedAwards.map((item) => (
                  <div key={item.id} className="flex items-start gap-2.5 border border-[var(--border-gold)] bg-[var(--nav-active-bg)] p-3">
                    <Star className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{item.name}</div>
                      <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{item.rewardSummary}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
                Complete shifts, save capital, or unlock milestones to record your first distinctions here.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export function ExecutiveProfileView({
  state,
  economy,
  onSaveState,
  onNavigate,
  activeProfileSection,
  onProfileSectionChange,
  onResignTxtEmployment,
  onOpenResignFlow,
  onNavigateOrganizationSection,
}: WorkspaceProps) {
  const profile = normalizePlayerProfile(state.playerProfile, state.createdAt);
  const originCareer = useMemo(() => normalizeCareerState(state.career, state.createdAt, 'LEGACY_EXEMPT'), [state.career, state.createdAt]);
  const score = useMemo(() => getPlayerEmpireScore(state, economy), [state, economy]);
  const personalFunds = useMemo(() => getPersonalFundsBalance(state.personalFinance), [state.personalFinance]);
  const availableGiftsCount = getAvailableFounderGifts(state.founderGifts).length;
  const availableGiftValueUsd = getAvailableFounderGiftValue(state.founderGifts);
  const unreadMailCount = getUnreadExecutiveMessageCount(state.executiveInbox);
  const bankAccountCount = state.banking?.accounts.length ?? 0;
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  const [localSection, setLocalSection] = useState<ProfileRouteSection>('overview');
  const activeTab = activeProfileSection ?? localSection;
  const setActiveTab = (section: ProfileRouteSection) => {
    setLocalSection(section);
    onProfileSectionChange?.(section);
  };

  const safeDefaultEmblem = (EMBLEMS.some((item) => item.id === profile.emblem)
    ? profile.emblem
    : 'crown') as ExecutiveProfileFormValues['emblem'];

  const {
    register: registerExec,
    handleSubmit: handleExecSubmit,
    reset: resetExec,
    setValue: setExecValue,
    watch: watchExec,
    formState: { errors: execErrors, isDirty: isExecDirty, isSubmitting: isExecSubmitting },
  } = useForm<ExecutiveProfileFormValues>({
    resolver: zodResolver(executiveProfileSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      displayName: profile.displayName,
      title: profile.title,
      biography: profile.biography,
      emblem: safeDefaultEmblem,
    },
  });

  const executiveTitle = watchExec('title');
  const emblem = watchExec('emblem');
  const watchedExecBio = watchExec('biography') ?? '';
  const EmblemIcon = EMBLEMS.find((item) => item.id === emblem)?.icon ?? Crown;

  // Guard reset so simulation ticks do not wipe unsaved edits in the Identity form.
  useEffect(() => {
    if (!isExecDirty) {
      resetExec({
        displayName: profile.displayName,
        title: profile.title,
        biography: profile.biography,
        emblem: safeDefaultEmblem,
      });
    }
  }, [profile.displayName, profile.biography, profile.title, safeDefaultEmblem, isExecDirty, resetExec]);

  const achievementMastery = getAchievementProfileMastery(state.achievements);
  const unlockedAwards = [...new Set(state.achievements)]
    .map((achievementId) => ACHIEVEMENTS.find((item) => item.id === achievementId))
    .filter((item): item is (typeof ACHIEVEMENTS)[number] => Boolean(item))
    .slice(-5)
    .reverse();
  const reachedMilestones = getWealthMilestoneTimeline(
    state.lifetimeEarned,
    state.highestDynamicMilestoneIndex,
    state.claimedMilestones
  )
    .filter((item) => isWealthMilestoneReached(
      item,
      state.lifetimeEarned,
      state.highestDynamicMilestoneIndex,
      state.claimedMilestones
    ))
    .slice(-4)
    .reverse();
  const organization = normalizeOrganizationState(state.organization);
  const appointedCeo = organization.appointments.find((item) => item.roleId === 'group_ceo');
  const orgEffects = useMemo(() => calculateOrganizationEffects(organization), [organization]);
  const activeChainCount = useMemo(
    () => Object.values(economy.supplyChains).filter((chain) => chain.active).length,
    [economy.supplyChains]
  );
  const chainBottleneckCount = useMemo(
    () => Object.values(economy.supplyChains).filter((chain) => chain.active && chain.bottleneck !== 'balanced').length,
    [economy.supplyChains]
  );
  const availableTitles = getAvailablePlayerTitles(state);
  const title = profile.title;
  const executiveStatus = appointedCeo ? 'Group CEO appointed' : 'Acting as Group CEO';

  const handleSave = handleExecSubmit((values) => {
    const safeTitle = availableTitles.includes(values.title) ? values.title : 'Founder & Chairperson';
    const nextValues: ExecutiveProfileFormValues = {
      ...values,
      title: safeTitle,
    };
    const persisted = onSaveState(updatePlayerProfile(state, nextValues));
    if (persisted) {
      resetExec(nextValues);
      setSaveStatus('saved');
    } else {
      setSaveStatus('failed');
    }
  });

  const executiveTabs: Array<{ id: ProfileRouteSection; label: string; icon: typeof Crown }> = [
    { id: 'overview', label: 'Command', icon: Crown },
    { id: 'progression', label: 'Standing & Lineage', icon: BarChart3 },
    { id: 'identity', label: 'Identity & Honors', icon: Award },
  ];

  const hasTxtOrigin =
    originCareer.status === 'RESIGNED' ||
    originCareer.completedShifts > 0 ||
    originCareer.lifetimeCareerEarnings.m > 0;
  const originRank = getTxtCareerLevel(originCareer.level);

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-4">
      {/* Executive Dossier Hero */}
      <LuxuryGlassCard as="header" variant="gold" sheen tilt className="relative overflow-hidden" contentClassName="p-4 sm:p-5">
        <img
          src={VISUAL_ASSETS.executiveBoardroom}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, var(--bg-surface) 0%, color-mix(in srgb, var(--bg-surface) 92%, transparent) 60%, color-mix(in srgb, var(--bg-surface) 70%, transparent) 100%)',
          }}
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-[#D4AF37]/45 bg-[var(--bg-inset)] text-[var(--accent-gold-soft)] sm:h-16 sm:w-16">
              <EmblemIcon className="h-7 w-7 sm:h-8 sm:w-8" strokeWidth={1.3} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                <span className="font-medium text-[var(--accent-gold-bright)]">{title}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--text-secondary)]">{executiveStatus}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">Cycle {state.prestigeCount + 1}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">{formatDuration(Math.floor(state.totalPlaySeconds))}</span>
              </div>
              <h1 className="mt-1 truncate text-xl font-semibold tracking-[0.04em] text-[var(--accent-champagne)] sm:text-2xl" style={{ fontFamily: 'var(--font-display)' }}>
                {profile.displayName}
              </h1>
              {profile.biography && (
                <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">{profile.biography}</p>
              )}
            </div>
          </div>
          <div className="shrink-0 border border-[#D4AF37]/30 bg-[var(--bg-inset)] px-4 py-2.5 sm:min-w-36 sm:text-right">
            <div className="text-[9px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Empire Power Rating</div>
            <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-[var(--accent-gold-bright)]">{score.total.toFixed(1)}</div>
            <div className="text-[9px] text-[var(--text-muted)]">Composite · 0–1,000</div>
          </div>
        </div>
      </LuxuryGlassCard>

      {/* Dual-Career Guard: If player bought a business directly while still ACTIVE at TXT */}
      {originCareer.status === 'ACTIVE' && (
        <div className={`${panelClass} flex flex-wrap items-center justify-between gap-3 border-[#735D24] px-4 py-3`}>
          <div className="flex min-w-0 items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8C875]" aria-hidden="true" />
            <div className="min-w-0 text-xs">
              <div className="font-medium text-[var(--text-primary)]">
                TWENTY 8 employment is still active ({originRank.title} · Grade {originCareer.level})
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                {originCareer.currentShift
                  ? 'Finish and clock out of your active shift before resigning to full-time Executive leadership.'
                  : 'Since you already own an operating company, you can formally resign from TWENTY 8 at any time.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(onOpenResignFlow || onResignTxtEmployment) && (
              <LuxuryButton
                type="button"
                variant="gold"
                size="sm"
                onClick={onOpenResignFlow ?? onResignTxtEmployment}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> {onOpenResignFlow ? 'Resign TXT (Exit Flow)' : 'Resign TXT'}
              </LuxuryButton>
            )}
            {onNavigate && (
              <LuxuryButton type="button" variant="outline" size="sm" onClick={() => onNavigate('career')}>
                TXT Career
              </LuxuryButton>
            )}
          </div>
        </div>
      )}

      {/* Compact Section Switcher */}
      <nav aria-label="Executive profile sections" className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2">
        {executiveTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={
                'inline-flex min-h-10 cursor-pointer items-center gap-2 border px-3.5 py-1.5 text-xs transition-colors ' +
                (active
                  ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-gold-bright)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]')
              }
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.id === 'identity' && isExecDirty && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#E8C875]" aria-label="Unsaved changes" />
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: COMMAND OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard label="Total wealth" value={formatMoney(economy.totalWealth, state.settings)} detail="Cash plus recognized assets" icon={Wallet} />
            <MetricCard label="Net equity" value={formatMoney(economy.finance.netEquity, state.settings)} detail={`Lifetime ${formatMoney(state.lifetimeEarned, state.settings)}`} icon={TrendingUp} />
            <MetricCard
              label="Portfolio & staff"
              value={`${economy.totalBusinessesOwned.toLocaleString('en-US')} units`}
              detail={`${economy.activeSectorCount} sectors · ${Math.round(economy.finance.employeeCount).toLocaleString('en-US')} staff`}
              icon={Building2}
            />
            <MetricCard
              label="Personal funds"
              value={formatUsd(personalFunds, state.settings)}
              detail={bankAccountCount > 0 ? `${bankAccountCount} BPE account${bankAccountCount > 1 ? 's' : ''} · Separate from treasury` : 'Non-corporate personal savings'}
              icon={Landmark}
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Corporate Command Links */}
            <section className={panelClass + ' p-4 sm:p-5'}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Corporate command</h2>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{state.totalClicks.toLocaleString('en-US')} core clicks</span>
              </div>
              <div className="space-y-2">
                {[
                  {
                    key: 'empire',
                    label: 'Business Empire',
                    value: `${economy.totalBusinessesOwned.toLocaleString('en-US')} units`,
                    detail: `${formatMoney(economy.revenuePerSec, state.settings)}/s gross · ${economy.activeSectorCount} sectors`,
                    icon: Building2,
                    onClick: () => onNavigate?.('empire'),
                  },
                  {
                    key: 'operations',
                    label: 'Supply Chain & Operations',
                    value: activeChainCount > 0 ? `${activeChainCount} active chain${activeChainCount === 1 ? '' : 's'}` : 'Standby',
                    detail: chainBottleneckCount > 0 ? `${chainBottleneckCount} bottleneck${chainBottleneckCount === 1 ? '' : 's'} flagged` : 'Pipeline balanced',
                    icon: Network,
                    onClick: () => onNavigate?.('operations'),
                  },
                  {
                    key: 'organization',
                    label: 'Organization & Leadership',
                    value: `${organization.appointments.length} executive${organization.appointments.length === 1 ? '' : 's'}`,
                    detail: `Leadership ${orgEffects.leadershipScore.toFixed(1)} · ${executiveStatus}`,
                    icon: BriefcaseBusiness,
                    onClick: () => (onNavigateOrganizationSection ? onNavigateOrganizationSection('overview') : onNavigate?.('organization')),
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={!onNavigate && !onNavigateOrganizationSection}
                      onClick={item.onClick}
                      className="group flex w-full cursor-pointer items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-left transition-colors hover:border-[#D4AF37]/45"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold-soft)]" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)]">{item.label}</div>
                          <div className="truncate text-[10px] text-[var(--text-muted)]">{item.detail}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-[var(--accent-champagne)]">{item.value}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Personal Vaults (Strictly Separate from Corporate Cash) */}
            <section className={panelClass + ' p-4 sm:p-5'}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">Personal vaults · Non-corporate</h2>
                <span className="text-[10px] text-[var(--text-muted)]">Separate accounting</span>
              </div>
              <div className="space-y-2">
                {[
                  {
                    tab: 'banking' as NavTab,
                    label: 'Banking & Payments',
                    value: formatUsd(personalFunds, state.settings),
                    detail: bankAccountCount > 0 ? `${bankAccountCount} BPE account${bankAccountCount > 1 ? 's' : ''} active` : 'Open a personal bank account',
                    icon: Landmark,
                  },
                  {
                    tab: 'gifts' as NavTab,
                    label: 'Founder Gift Vault',
                    value: availableGiftsCount > 0 ? `${availableGiftsCount} ready · $${availableGiftValueUsd.toLocaleString('en-US')}` : 'Vault clear',
                    detail: `${state.founderGifts?.totalRedeemedCount ?? 0} redeemed ($${(state.founderGifts?.totalRedeemedUsd ?? 0).toLocaleString('en-US')})`,
                    icon: Gift,
                  },
                  {
                    tab: 'inbox' as NavTab,
                    label: 'Executive Mail',
                    value: unreadMailCount > 0 ? `${unreadMailCount} unread` : 'All caught up',
                    detail: 'Principal dispatches & executive correspondence',
                    icon: Mail,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.tab}
                      type="button"
                      disabled={!onNavigate}
                      onClick={() => onNavigate?.(item.tab)}
                      className="group flex w-full cursor-pointer items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-left transition-colors hover:border-[#D4AF37]/45"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold-soft)]" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)]">{item.label}</div>
                          <div className="truncate text-[10px] text-[var(--text-muted)]">{item.detail}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-xs tabular-nums text-[var(--accent-champagne)]">{item.value}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: STANDING & LINEAGE */}
      {activeTab === 'progression' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Executive standing</h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-[var(--accent-gold-bright)]">{score.total.toFixed(1)} / 1,000</span>
            </div>
            <div className="grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
              {[
                { label: 'Financial strength', value: score.financial },
                { label: 'Profitability', value: score.profitability },
                { label: 'Operational excellence', value: score.operations },
                { label: 'Empire scale', value: score.scale },
                { label: 'Population capacity', value: score.population },
                { label: 'Innovation', value: score.innovation },
                { label: 'Prestige & legacy', value: score.prestige },
                { label: 'Achievement mastery', value: score.mastery },
              ].map((item) => (
                <div key={item.label}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px]">
                    <span className="text-[var(--text-secondary)]">{item.label}</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">{item.value.toFixed(1)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                    <div className="h-full bg-[#D4AF37]" style={{ width: Math.max(0, Math.min(100, item.value / 10)) + '%' }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2.5 border-t border-[var(--border-subtle)] pt-3">
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Simulation valuation</div>
                <div className="mt-1 truncate font-mono text-xs text-[var(--text-primary)]">{formatMoney(economy.totalValuation, state.settings)}</div>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Operating margin</div>
                <div className="mt-1 font-mono text-xs text-[var(--text-primary)]">{economy.finance.operatingMarginPct.toFixed(2)}%</div>
              </div>
            </div>
          </section>

          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Career &amp; legacy lineage</h2>
              </div>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">{state.prestigeCount} ascension{state.prestigeCount === 1 ? '' : 's'}</span>
            </div>
            <div className="space-y-2.5">
              {hasTxtOrigin && (
                <div className="flex items-start gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      {originCareer.status === 'RESIGNED' ? 'TXT Alumni' : 'Active TXT Record'} · {originRank.title} (Lv {originCareer.level})
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                      {originCareer.completedShifts} shifts · {formatMoney(originCareer.lifetimeCareerEarnings, state.settings)} gross · {formatMoney(originCareer.contributedCapital, state.settings)} founder capital
                      {originCareer.resignedAt ? ` · ${new Date(originCareer.resignedAt).toLocaleDateString()}` : ''}
                    </div>
                  </div>
                </div>
              )}
              {state.prestigeHistory.slice(-4).reverse().map((entry) => (
                <div key={entry.index} className="flex items-start gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">Ascension cycle {entry.index}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{formatMoney(entry.lifetimeWealthAtAscension, state.settings)} lifetime wealth · {new Date(entry.timestamp).toLocaleDateString()}</div>
                  </div>
                </div>
              ))}
              {reachedMilestones.map((item) => (
                <div key={item.id} className="flex items-start gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)]">{item.name}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{item.scaleLabel} · wealth milestone</div>
                  </div>
                </div>
              ))}
              {!hasTxtOrigin && state.prestigeHistory.length === 0 && reachedMilestones.length === 0 && (
                <p className="border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">Your career timeline will grow with ascensions and wealth milestones.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: IDENTITY & HONORS */}
      {activeTab === 'identity' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.05fr_0.95fr]">
          <section className={panelClass + ' p-4 sm:p-5'}>
            <form onSubmit={handleSave} noValidate className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Executive identity</h2>
                </div>
                {isExecDirty && (
                  <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#E8C875]">
                    Unsaved changes
                  </span>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-player-name">Display name</label>
                  <input
                    id="bv-player-name"
                    maxLength={36}
                    aria-invalid={Boolean(execErrors.displayName)}
                    aria-describedby={execErrors.displayName ? 'bv-player-name-err' : undefined}
                    {...registerExec('displayName', { onChange: () => setSaveStatus('idle') })}
                    className={`min-h-11 w-full border bg-[var(--bg-inset)] px-3 text-sm text-[var(--text-primary)] outline-none transition-colors ${
                      execErrors.displayName ? 'border-[#FFFFFF]/80 focus:border-[#FFFFFF]' : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'
                    }`}
                    placeholder="Enter your executive name"
                  />
                  {execErrors.displayName && (
                    <p id="bv-player-name-err" role="alert" className="text-[10px] text-[#FFFFFF]">
                      {execErrors.displayName.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-player-title">Executive title</label>
                  <PremiumSelect
                    id="bv-player-title"
                    value={executiveTitle}
                    onChange={(nextValue) => {
                      setExecValue('title', nextValue, { shouldDirty: true, shouldValidate: true });
                      setSaveStatus('idle');
                    }}
                    options={availableTitles.map((item) => ({ value: item, label: item }))}
                    title="Executive title"
                    ariaLabel="Executive title"
                  />
                  {execErrors.title && (
                    <p role="alert" className="text-[10px] text-[#FFFFFF]">{execErrors.title.message}</p>
                  )}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]" htmlFor="bv-player-bio">Biography</label>
                <textarea
                  id="bv-player-bio"
                  rows={2}
                  maxLength={180}
                  aria-invalid={Boolean(execErrors.biography)}
                  aria-describedby={execErrors.biography ? 'bv-player-bio-err' : undefined}
                  {...registerExec('biography', { onChange: () => setSaveStatus('idle') })}
                  className={`w-full resize-y border bg-[var(--bg-inset)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] outline-none transition-colors ${
                    execErrors.biography ? 'border-[#FFFFFF]/80 focus:border-[#FFFFFF]' : 'border-[var(--border-default)] focus:border-[var(--border-gold)]'
                  }`}
                  placeholder="Describe your leadership vision"
                />
                <div className="flex items-center justify-between gap-2">
                  {execErrors.biography ? (
                    <p id="bv-player-bio-err" role="alert" className="text-[10px] text-[#FFFFFF]">
                      {execErrors.biography.message}
                    </p>
                  ) : (
                    <span className="text-[10px] text-[var(--text-muted)]">Titles unlock via Prestige cycles, Omega milestones, and Achievements.</span>
                  )}
                  <div className="text-right font-mono text-[9px] tabular-nums text-[var(--text-muted)]">{watchedExecBio.length}/180</div>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Executive emblem</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {EMBLEMS.map((item) => {
                    const Icon = item.icon;
                    const active = emblem === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setExecValue('emblem', item.id, { shouldDirty: true, shouldValidate: true });
                          setSaveStatus('idle');
                        }}
                        className={'flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 border px-2 py-1.5 transition-colors ' + (active ? 'border-[var(--border-gold)] bg-[#D4AF37]/15 text-[var(--accent-gold-bright)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]')}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                        <span className="text-[10px]">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[10px] text-[var(--text-muted)]">Identity is stored in the game save.</span>
                <LuxuryButton
                  type="submit"
                  variant="gold"
                  size="md"
                  disabled={isExecSubmitting}
                >
                  {saveStatus === 'saved' && !isExecDirty ? 'Saved' : saveStatus === 'failed' ? 'Retry Save' : 'Save identity'}
                </LuxuryButton>
              </div>
              {saveStatus === 'saved' && !isExecDirty && <p role="status" className="text-[10px] text-[#E8C875]">Executive identity saved to this game.</p>}
              {saveStatus === 'failed' && <p role="alert" className="text-[10px] text-[#FFFFFF]">The identity is active in this session but could not be saved. Retry after checking browser storage.</p>}
            </form>
          </section>

          <section className={panelClass + ' space-y-4 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Distinctions &amp; honors</h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{achievementMastery.unlockedCount}/{achievementMastery.totalCount}</span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('achievements')}
                    className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-medium text-[var(--accent-gold)] hover:text-[var(--accent-champagne)]"
                  >
                    View all <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            {unlockedAwards.length > 0 ? (
              <div className="space-y-2">
                {unlockedAwards.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 border border-[#D4AF37]/20 bg-[#D4AF37]/[0.04] p-3">
                    <Star className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[var(--text-primary)]">{item.name}</div>
                      <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{item.rewardSummary}</div>
                    </div>
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">Your first distinction will appear here when an achievement is unlocked.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

type OrganizationTab = 'overview' | 'leadership' | 'recruitment' | 'succession' | 'governance' | 'performance';

const ORGANIZATION_TABS: Array<{ id: OrganizationTab; label: string; icon: typeof Network }> = [
  { id: 'overview', label: 'Hierarchy', icon: Network },
  { id: 'leadership', label: 'Leadership', icon: BriefcaseBusiness },
  { id: 'recruitment', label: 'Recruitment', icon: UserPlus },
  { id: 'succession', label: 'Succession', icon: Shield },
  { id: 'governance', label: 'Governance', icon: ShieldCheck },
  { id: 'performance', label: 'Performance', icon: Gauge },
];

function TraitBar({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[9px]">
        <span className="text-[var(--text-muted)]">{label}</span>
        <span className="font-mono tabular-nums text-[var(--text-secondary)]">{Math.round(value)}</span>
      </div>
      <div className="h-1 overflow-hidden bg-[var(--bg-inset)] border border-[var(--border-subtle)]/50">
        <div className="h-full bg-[#A88932]" style={{ width: clampPct(value) + '%' }} />
      </div>
    </div>
  );
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function ExecutiveCard({
  appointment,
  state,
  economy,
  organization,
  onAutonomyChange,
  onDismiss,
  onPromote,
}: {
  appointment: ExecutiveAppointment;
  state: GameState;
  economy: EconomicSummary;
  organization: OrganizationState;
  onAutonomyChange: (id: string, autonomy: ExecutiveAutonomy) => void;
  onDismiss: (appointment: ExecutiveAppointment) => void;
  onPromote: (id: string, roleId: string) => void;
}) {
  const role = getOrganizationRole(appointment.roleId);
  const tier = getTalentTierDefinition(appointment.tierId);
  const deploymentStatus = appointment.deploymentStatus ?? 'active';
  const kpi = getExecutiveKpi(appointment, state, economy);
  const eligibleTargets = useMemo(() => getOrganizationRoles().filter((item) =>
    item.id !== appointment.roleId &&
    item.requiresRoleId !== appointment.roleId &&
    !organization.appointments.some((existing) => existing.roleId === item.id) &&
    getRoleEligibility(state, economy, item.id, organization).available
  ), [appointment.roleId, economy, organization, state]);
  const eligibleTargetKey = eligibleTargets.map((item) => item.id).join('|');
  const [targetRole, setTargetRole] = useState(eligibleTargets[0]?.id ?? '');
  const [confirmingDismiss, setConfirmingDismiss] = useState(false);

  useEffect(() => {
    if (!eligibleTargets.some((item) => item.id === targetRole)) {
      setTargetRole(eligibleTargets[0]?.id ?? '');
    }
  }, [eligibleTargetKey, eligibleTargets, targetRole]);

  return (
    <article className={panelClass + ' rounded-lg space-y-2 p-3'}>
      <div className="flex items-start gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] text-[var(--accent-gold)]">
          <UserRound className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{appointment.name}</h3>
            <span className="rounded border px-1.5 py-0.5 text-[8px] uppercase tracking-wider" style={{ borderColor: tier.color, color: tier.color }}>{tier.label}</span>
            <span className="rounded border border-[#D4AF37]/25 px-1.5 py-0.5 text-[8px] uppercase tracking-wider text-[var(--accent-gold)]">{appointment.autonomy}</span>
            <span className={'rounded border px-1.5 py-0.5 text-[8px] uppercase tracking-wider ' + (deploymentStatus === 'active' ? 'border-[#D4AF37]/45 text-[#E8C875]' : 'border-[#735D24] text-[#A88932]')}>{deploymentStatus}</span>
          </div>
          <p className="mt-0.5 text-[10px] text-[var(--text-muted)] truncate">{role?.title ?? appointment.title} · {appointment.experienceYears} yrs</p>
          <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)] line-clamp-1" title={appointment.background}>{appointment.background}</p>
          {appointment.deploymentReason && <p className="mt-0.5 text-[9px] leading-snug text-[#A88932]">{appointment.deploymentReason}</p>}
        </div>
        <div className="text-right shrink-0">
          <div className="font-mono text-lg font-semibold leading-none tabular-nums text-[var(--accent-gold-bright)]">{kpi.score}</div>
          <div className="mt-0.5 text-[8px] uppercase tracking-wider text-[var(--text-muted)]">KPI / 100</div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
        <TraitBar label="Competence" value={appointment.traits.competence} />
        <TraitBar label="Leadership" value={appointment.traits.leadership} />
        <TraitBar label="Integrity" value={appointment.traits.integrity} />
        <TraitBar label="Loyalty" value={appointment.traits.loyalty} />
        <TraitBar label="Adaptability" value={appointment.traits.adaptability} />
        <TraitBar label="Risk tolerance" value={appointment.traits.riskTolerance} />
        <TraitBar label="Strategic IQ" value={appointment.traits.strategicIntelligence} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
        <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)] shrink-0">
          <span className="shrink-0">Delegation</span>
          <PremiumSelect
            id={'bv-delegation-' + appointment.id}
            value={appointment.autonomy}
            onChange={(nextValue) => onAutonomyChange(appointment.id, nextValue as ExecutiveAutonomy)}
            options={[
              { value: 'manual', label: 'Manual', detail: 'Owner-led execution' },
              { value: 'assisted', label: 'Assisted', detail: 'Executive recommends actions' },
              { value: 'autonomous', label: 'Autonomous', detail: 'Executive executes within policy' },
            ]}
            title="Delegation mode"
            ariaLabel={'Delegation mode for ' + appointment.name}
            compact
            className="min-w-[116px]"
          />
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
          {eligibleTargets.length > 0 && (
            <>
              <PremiumSelect
                id={'bv-promotion-target-' + appointment.id}
                value={targetRole}
                onChange={setTargetRole}
                options={eligibleTargets.map((item) => ({ value: item.id, label: item.shortTitle, group: getOrganizationRole(item.id)?.department ?? 'Leadership' }))}
                title="Promotion target"
                ariaLabel={'Promotion target for ' + appointment.name}
                compact
                className="w-36 min-w-0"
              />
              <button type="button" onClick={() => targetRole && onPromote(appointment.id, targetRole)} className="min-h-8 shrink-0 rounded border border-[#D4AF37]/35 px-2.5 text-[10px] font-medium text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap">Promote</button>
            </>
          )}
          {!confirmingDismiss ? (
            <button type="button" onClick={() => setConfirmingDismiss(true)} className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded border border-[#3F3F46] bg-[#1C1C1E] px-2 text-[10px] text-[#A1A1AA] hover:border-[#FFFFFF]/60 hover:text-[#FFFFFF] cursor-pointer whitespace-nowrap">
              <UserMinus className="h-3 w-3 shrink-0" aria-hidden="true" /> Remove
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setConfirmingDismiss(false)} className="min-h-8 rounded border border-[var(--border-subtle)] px-2 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">Keep</button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingDismiss(false);
                  onDismiss(appointment);
                }}
                className="min-h-8 rounded border border-[#FFFFFF]/70 bg-[#27272A] px-2 text-[10px] font-semibold text-[#FFFFFF] hover:bg-[#3F3F46] cursor-pointer"
              >
                Confirm remove
              </button>
            </div>
          )}
        </div>
      </div>
      <p className="text-[9px] leading-snug text-[var(--text-muted)] truncate" title={kpi.metric}>KPI focus: {kpi.metric}</p>
    </article>
  );
}

export function OrganizationView({
  state,
  economy,
  onSaveState,
  onNavigate,
  onNavigateSector,
  activeSection,
  onSectionChange,
}: WorkspaceProps) {
  const organization = useMemo(() => normalizeOrganizationState(state.organization), [state.organization]);
  const roles = useMemo(() => getOrganizationRoles(), []);
  const effects = useMemo(() => calculateOrganizationEffects(organization), [organization]);
  const [localTab, setLocalTab] = useState<OrganizationTab>('overview');
  const activeTab = activeSection ?? localTab;
  const setActiveTab = (tab: OrganizationTab) => {
    setLocalTab(tab);
    onSectionChange?.(tab);
  };
  const [selectedRole, setSelectedRole] = useState('group_ceo');
  const [successionLayer, setSuccessionLayer] = useState<'all' | 'board' | 'executive' | 'other'>('all');
  const [feedback, setFeedback] = useState('');
  const [showFormer, setShowFormer] = useState(false);

  const appointmentsByLayer = useMemo(() => ({
    board: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'board'),
    executive: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'executive'),
    sector: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'sector'),
    subsidiary: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'subsidiary'),
    director: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'director'),
    management: organization.appointments.filter((item) => getOrganizationRole(item.roleId)?.layer === 'management'),
  }), [organization.appointments]);

  const ceo = organization.appointments.find((item) => item.roleId === 'group_ceo');
  const cSuiteRoles = roles.filter((item) => item.layer === 'executive' && item.id !== 'group_ceo');
  const sectorRoles = roles.filter((item) => item.layer === 'sector');
  const subsidiaryRoles = roles.filter((item) => item.layer === 'subsidiary');
  const directorRoles = roles.filter((item) => item.layer === 'director');
  const managementRoles = roles.filter((item) => item.layer === 'management');
  const selectedRoleDefinition = getOrganizationRole(selectedRole);
  const selectedEligibility = getRoleEligibility(state, economy, selectedRole, organization);
  const candidates = organization.candidatePool.filter((item) => item.roleId === selectedRole);
  const currentPayroll = economy.finance.totalRevenuePerSec.m > 0
    ? (effects.payrollRatio * 100).toFixed(3) + '% rev'
    : 'No revenue';

  const saveFailureMessage = 'Changes are active in this session but could not be saved. Use Save Now to retry.';
  const saveOrganization = (next: OrganizationState, successMessage: string): boolean => {
    const persisted = onSaveState({ ...state, organization: next });
    setFeedback(persisted ? successMessage : saveFailureMessage);
    return persisted;
  };

  const handleGenerate = () => {
    saveOrganization(
      generateCandidatesForRole(organization, selectedRole),
      'Candidate shortlist generated for ' + (selectedRoleDefinition?.title ?? selectedRole) + '.'
    );
  };

  const handleAppoint = (candidateId: string) => {
    const result = appointCandidate(state, economy, selectedRole, candidateId);
    if (!result.ok) {
      setFeedback(result.message);
      return;
    }
    setFeedback(onSaveState(result.state) ? result.message : saveFailureMessage);
  };

  const handleDismiss = (appointment: ExecutiveAppointment) => {
    saveOrganization(
      dismissExecutive(organization, appointment.id),
      appointment.name + ' removed from the active leadership team. Appointment preserved in leadership history.'
    );
  };

  const handlePromote = (executiveId: string, roleId: string) => {
    const result = transferExecutive(organization, executiveId, roleId, state, economy);
    if (!result.ok) {
      setFeedback(result.message);
      return;
    }
    saveOrganization(result.organization, result.message);
  };

  const handleAutonomy = (executiveId: string, autonomy: ExecutiveAutonomy) => {
    saveOrganization(
      setExecutiveAutonomy(organization, executiveId, autonomy),
      'Executive delegation policy updated.'
    );
  };

  const handleSuccessionPlan = (roleId: string, candidateId: string) => {
    saveOrganization(
      setSuccessionPlan(organization, roleId, candidateId || null),
      candidateId
        ? 'Successor reserved for ' + (getOrganizationRole(roleId)?.shortTitle ?? roleId) + '.'
        : 'Succession reserve cleared.'
    );
  };

  const handleGenerateSuccessorShortlist = (roleId: string) => {
    saveOrganization(
      generateCandidatesForRole(organization, roleId, Date.now(), true),
      'Successor shortlist generated for ' + (getOrganizationRole(roleId)?.title ?? roleId) + '.'
    );
  };

  const handleAppointSuccessor = (roleId: string, candidateId: string) => {
    const result = appointCandidate(state, economy, roleId, candidateId);
    if (!result.ok) {
      setFeedback(result.message);
      return;
    }
    setFeedback(onSaveState(result.state) ? result.message : saveFailureMessage);
  };

  const handleGovernance = (patch: Partial<ExecutiveGovernance>) => {
    saveOrganization(
      updateExecutiveGovernance(organization, patch),
      'Corporate governance policy saved.'
    );
  };

  const boardRoles = roles.filter((item) => item.layer === 'board');
  const filledSectors = sectorRoles.filter((item) => organization.appointments.some((appointment) => appointment.roleId === item.id));
  const eligibleRoleCount = roles.filter((item) => getRoleEligibility(state, economy, item.id, organization).available).length;
  const successionBaseRoles = roles.filter((role) =>
    (role.layer !== 'sector' && role.layer !== 'subsidiary' && role.layer !== 'director' && role.layer !== 'management') ||
    organization.appointments.some((appointment) => appointment.roleId === role.id) ||
    Boolean(organization.successionPlans[role.id])
  );
  const visibleSuccessionRoles = successionBaseRoles.filter((role) => {
    if (successionLayer === 'board') return role.layer === 'board';
    if (successionLayer === 'executive') return role.layer === 'executive';
    if (successionLayer === 'other') return role.layer !== 'board' && role.layer !== 'executive';
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 pb-4">
      <header className="relative overflow-hidden rounded-lg border border-[#D4AF37]/30 bg-[var(--bg-surface)] px-3.5 py-2.5 sm:px-5 sm:py-3.5">
        <img
          src={VISUAL_ASSETS.executiveBoardroom}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.74) 55%, rgba(0,0,0,0.58) 100%)',
          }}
        />
        <div className="relative flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.16em] text-[#E8C875]">Corporate governance</span>
              <span className="hidden sm:inline text-[9px] uppercase tracking-[0.14em] text-[#A1A1AA]">Local autonomous management</span>
            </div>
            <h1 className="mt-1 text-lg sm:text-2xl font-semibold tracking-[0.04em] text-[#E8C875] leading-tight" style={{ fontFamily: 'var(--font-display)' }}>Organization & Leadership</h1>
            <p className="mt-0.5 max-w-2xl text-[11px] leading-snug text-[#A1A1AA] line-clamp-1">Layered corporate hierarchy, autonomous AI executives, succession, and owner governance controls.</p>
          </div>
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            <div className="rounded-md border border-[#D4AF37]/25 bg-black/50 px-2.5 py-1.5 min-w-[74px]">
              <div className="text-[8px] uppercase tracking-wider text-[#71717A]">Execs</div>
              <div className="font-mono text-sm sm:text-base font-semibold leading-tight text-[#E8C875]">{organization.appointments.length}</div>
            </div>
            <div className="rounded-md border border-[#D4AF37]/25 bg-black/50 px-2.5 py-1.5 min-w-[74px]">
              <div className="text-[8px] uppercase tracking-wider text-[#71717A]">Open</div>
              <div className="font-mono text-sm sm:text-base font-semibold leading-tight text-[#E8C875]">{eligibleRoleCount}</div>
            </div>
            <div className="rounded-md border border-[#D4AF37]/25 bg-black/50 px-2.5 py-1.5 min-w-[74px]">
              <div className="text-[8px] uppercase tracking-wider text-[#71717A]">EPR</div>
              <div className="font-mono text-sm sm:text-base font-semibold leading-tight text-[#E8C875]">+{((effects.revenueMultiplier - 1) * 100).toFixed(1)}%</div>
            </div>
          </div>
        </div>
      </header>

      <nav aria-label="Organization sections" className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center">
        {ORGANIZATION_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={'inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-md border px-2 py-1.5 sm:px-2.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ' + (active ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[var(--accent-champagne)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--text-primary)]')}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {feedback && (
        <div role="status" aria-live="polite" className="flex items-center justify-between gap-3 rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
          <span className="truncate">{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer" aria-label="Dismiss message">×</button>
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-2.5">
          {/* Unified Executive Summary Strip */}
          <section className="grid grid-cols-1 gap-2 lg:grid-cols-[1fr_1.15fr_1fr]">
            <div className="flex items-center gap-3 rounded-lg border border-[#D4AF37]/35 bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[var(--accent-gold-bright)]">
                <Crown className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-[0.14em] text-[var(--accent-gold)]">Owner · Board Chair</div>
                <div className="truncate text-sm font-semibold text-[var(--accent-champagne)]">{normalizePlayerProfile(state.playerProfile, state.createdAt).displayName}</div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">Founder &amp; final strategic authority</div>
              </div>
            </div>

            <div className={panelClass + ' flex items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 min-w-0'}>
              <div className="min-w-0">
                <div className="text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">Group executive office</div>
                <div className="truncate text-sm font-semibold text-[var(--text-primary)]">{ceo?.name ?? 'Player acting as CEO'}</div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">{ceo ? 'Appointed Group CEO' : 'Delegate daily execution when eligible'}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="rounded bg-[var(--bg-inset)] px-2.5 py-1 text-right">
                  <div className="text-[8px] uppercase text-[var(--text-muted)]">Score</div>
                  <div className="font-mono text-sm font-semibold text-[var(--accent-gold-bright)]">{effects.leadershipScore.toFixed(1)}</div>
                </div>
                <div className="rounded bg-[var(--bg-inset)] px-2.5 py-1 text-right">
                  <div className="text-[8px] uppercase text-[var(--text-muted)]">Payroll</div>
                  <div className="font-mono text-sm text-[var(--text-primary)]">{(effects.payrollRatio * 100).toFixed(3)}%</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[8px] uppercase text-[var(--text-muted)] truncate">Rev Mult</div>
                <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold text-[var(--accent-gold-bright)] truncate">+{((effects.revenueMultiplier - 1) * 100).toFixed(2)}%</div>
                <div className="text-[9px] text-[var(--text-muted)] truncate">Execution</div>
              </div>
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[8px] uppercase text-[var(--text-muted)] truncate">Exp Eff</div>
                <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">+{((1 - effects.expenseMultiplier) * 100).toFixed(2)}%</div>
                <div className="text-[9px] text-[var(--text-muted)] truncate">Discipline</div>
              </div>
              <div className="bg-[var(--bg-surface)] px-2.5 py-2 min-w-0">
                <div className="text-[8px] uppercase text-[var(--text-muted)] truncate">Payroll</div>
                <div className="mt-0.5 font-mono text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">{currentPayroll}</div>
                <div className="text-[9px] text-[var(--text-muted)] truncate">Policy cap</div>
              </div>
            </div>
          </section>

          {/* Compact Multi-Column Corporate Hierarchy */}
          <section className={panelClass + ' rounded-lg p-3 sm:p-3.5 space-y-2'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Network className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-champagne)]">Corporate hierarchy</h2>
              </div>
              <span className="hidden sm:inline text-[9px] text-[var(--text-muted)]">Connected to workforce ledger · no duplicate HR database</span>
            </div>

            {/* Tier 1: Board & Group CEO */}
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <HierarchyLayer icon={Landmark} title="BOARD OF DIRECTORS" subtitle="Oversight · Finance · Risk committees" count={appointmentsByLayer.board.length + '/' + boardRoles.length} compact />
              <HierarchyLayer icon={BriefcaseBusiness} title="GROUP CEO" subtitle={ceo ? ceo.name + ' · Operational authority' : 'Acting CEO: Player · Open when eligible'} count={ceo ? '1 / 1' : '0 / 1'} highlight compact />
            </div>

            {/* Tier 2: C-Suite in compact multi-column grid (5-col on xl eliminates single-card orphan row) */}
            <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {cSuiteRoles.map((role) => {
                const appointed = organization.appointments.find((item) => item.roleId === role.id);
                const eligibility = getRoleEligibility(state, economy, role.id, organization);
                return (
                  <div key={role.id} className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 min-w-0">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--accent-gold)]">
                      <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10px] font-semibold text-[var(--text-primary)]">{role.shortTitle}</div>
                      <div className="truncate text-[9px] text-[var(--text-muted)]" title={appointed?.name ?? eligibility.reason}>
                        {appointed?.name ?? (eligibility.available ? 'Vacant · Open' : 'Locked')}
                      </div>
                    </div>
                    {appointed ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-label="Appointed" /> : <Lock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>

            {/* Tier 3: Sector Presidents */}
            <div className="rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.04] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[10px] font-semibold tracking-wide text-[var(--accent-gold-bright)]">
                  SECTOR PRESIDENTS
                  <span className="ml-2 hidden sm:inline font-normal text-[9px] text-[var(--text-muted)]">Click an active sector to inspect</span>
                </div>
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {filledSectors.length} / {sectorRoles.filter((role) => economy.sectors[role.sectorId!]?.unlocked && economy.sectors[role.sectorId!]?.ownedCompanies > 0).length} eligible
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-5">
                {sectorRoles.map((role) => {
                  const sectorId = role.sectorId!;
                  const sector = economy.sectors[sectorId];
                  const appointed = organization.appointments.some((item) => item.roleId === role.id);
                  const active = Boolean(sector?.unlocked && sector.ownedCompanies > 0);
                  const label = role.shortTitle.replace('President · ', '');
                  if (active && onNavigateSector) {
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => onNavigateSector(sectorId)}
                        className={'flex items-center justify-between gap-1 rounded border px-2 py-1 text-left text-[9px] transition-colors cursor-pointer hover:border-[#D4AF37]/60 min-w-0 ' + (appointed ? 'border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[var(--accent-gold-bright)]' : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]')}
                      >
                        <span className="truncate font-medium">{label}</span>
                        <span className="shrink-0 text-[8px] opacity-80">{appointed ? 'On' : 'Open'}</span>
                      </button>
                    );
                  }
                  return (
                    <div
                      key={role.id}
                      className={'flex items-center justify-between gap-1 rounded border px-2 py-1 text-left text-[9px] min-w-0 ' + (appointed ? 'border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[var(--accent-gold-bright)]' : active ? 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)] opacity-70')}
                    >
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 text-[8px]">{appointed ? 'On' : active ? 'Open' : '—'}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tier 4: Subsidiary, Directors & Managers side-by-side */}
            <div className="grid grid-cols-1 gap-1.5 md:grid-cols-3">
              <HierarchyLayer icon={Building2} title="SUBSIDIARY CEOs" subtitle="Sector-scale subsidiaries" count={appointmentsByLayer.subsidiary.length + ' / ' + (appointmentsByLayer.subsidiary.length + subsidiaryRoles.filter((role) => getRoleEligibility(state, economy, role.id, organization).available).length)} compact />
              <HierarchyLayer icon={BriefcaseBusiness} title="DIRECTORS & GMs" subtitle="Divisions & business units" count={appointmentsByLayer.director.length + ' / ' + (appointmentsByLayer.director.length + directorRoles.filter((role) => getRoleEligibility(state, economy, role.id, organization).available).length)} compact />
              <HierarchyLayer icon={Users} title="MANAGERS & SUP." subtitle="Frontline workforce leads" count={appointmentsByLayer.management.length + ' / ' + (appointmentsByLayer.management.length + managementRoles.filter((role) => getRoleEligibility(state, economy, role.id, organization).available).length)} compact />
            </div>
          </section>

          {onNavigate && (
            <section aria-label="Connected corporate modules" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                { tab: 'workforce' as NavTab, label: 'Workforce & HR', detail: 'Frontline staffing ledger', icon: Users },
                { tab: 'operations' as NavTab, label: 'Supply Chain', detail: 'Pipelines & procurement', icon: Network },
                { tab: 'inbox' as NavTab, label: 'Executive Mail', detail: 'Board correspondence', icon: Mail },
                { tab: 'achievements' as NavTab, label: 'Achievements', detail: 'Governance honors', icon: Award },
              ]).map((link) => {
                const LinkIcon = link.icon;
                return (
                  <button
                    key={link.tab}
                    type="button"
                    onClick={() => onNavigate(link.tab)}
                    className={`${panelClass} group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:border-[#D4AF37]/40 cursor-pointer`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-champagne)]">
                        <LinkIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                        <span className="truncate">{link.label}</span>
                      </div>
                      <div className="truncate text-[9px] text-[var(--text-muted)]">{link.detail}</div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                  </button>
                );
              })}
            </section>
          )}
        </div>
      )}

      {activeTab === 'leadership' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Leadership team</h2>
              <p className="text-[10px] text-[var(--text-muted)]">Deployed executives run their assigned domains within governance policy.</p>
            </div>
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{organization.appointments.filter(isExecutiveDeployed).length} deployed · {organization.appointments.length} appointed</span>
          </div>
          {organization.appointments.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
              {organization.appointments.map((appointment) => (
                <ExecutiveCard key={appointment.id} appointment={appointment} state={state} economy={economy} organization={organization} onAutonomyChange={handleAutonomy} onDismiss={handleDismiss} onPromote={handlePromote} />
              ))}
            </div>
          ) : (
            <div className={panelClass + ' rounded-lg p-6 text-center'}>
              <Users className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
              <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">No AI executives appointed</h3>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">The player currently acts as Founder, Board Chair and operational CEO. Build a positive operating income, then recruit the first Group CEO.</p>
              <button type="button" onClick={() => setActiveTab('recruitment')} className="mt-3 min-h-9 rounded-md bg-[#D4AF37] px-4 text-xs font-semibold text-[#000000] cursor-pointer">Open recruitment</button>
            </div>
          )}
          {organization.formerExecutives.length > 0 && (
            <section className={panelClass + ' rounded-lg p-3'}>
              <button type="button" aria-expanded={showFormer} onClick={() => setShowFormer((value) => !value)} className="flex w-full items-center justify-between text-left cursor-pointer">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Former executives · {organization.formerExecutives.length}</span>
                <ChevronDown className={'h-4 w-4 text-[var(--text-muted)] transition-transform ' + (showFormer ? 'rotate-180' : '')} aria-hidden="true" />
              </button>
              {showFormer && (
                <div className="mt-2 max-h-60 overflow-y-auto space-y-1.5 pr-1">
                  {organization.formerExecutives.slice(-10).reverse().map((item) => (
                    <div key={item.id + '-' + item.departedAt} className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-1.5">
                      <div className="min-w-0">
                        <div className="truncate text-[10px] text-[var(--text-primary)]">{item.name}</div>
                        <div className="truncate text-[9px] text-[var(--text-muted)]">{getOrganizationRole(item.roleId)?.shortTitle ?? item.roleId} · {item.reason}</div>
                      </div>
                      <div className="shrink-0 text-[9px] text-[var(--text-muted)]">{new Date(item.departedAt).toLocaleDateString()}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === 'recruitment' && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[0.72fr_1.28fr]">
          <section className={panelClass + ' h-fit rounded-lg space-y-2.5 p-3.5'}>
            <div className="flex items-center gap-2"><UserPlus className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Recruitment center</h2></div>
            <div className="space-y-1">
              <label htmlFor="bv-org-role" className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Select position</label>
              <PremiumSelect
                id="bv-org-role"
                value={selectedRole}
                onChange={setSelectedRole}
                title="Select leadership position"
                subtitle="Search all levels of the corporate hierarchy. Locked roles remain visible with their current status."
                ariaLabel="Select leadership position"
                searchable
                options={roles.map((role) => {
                  const eligibility = getRoleEligibility(state, economy, role.id, organization);
                  const filled = organization.appointments.some((item) => item.roleId === role.id);
                  const group = role.layer === 'board' ? 'Board of directors'
                    : role.layer === 'executive' ? 'Group executives'
                    : role.layer === 'sector' ? 'Sector leadership'
                    : role.layer === 'subsidiary' ? 'Subsidiary leadership'
                    : role.layer === 'director' ? 'Division leadership'
                    : 'Operations management';
                  return {
                    value: role.id,
                    label: role.shortTitle,
                    group,
                    status: filled ? 'filled' as const : eligibility.available ? 'available' as const : 'locked' as const,
                  };
                })}
              />
            </div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">{selectedRoleDefinition?.title}</div>
              <div className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)]">{selectedRoleDefinition?.description}</div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                {selectedEligibility.available ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
                <span className={selectedEligibility.available ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}>{selectedEligibility.reason}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
              <div className="bg-[var(--bg-inset)] px-2.5 py-2"><div className="text-[9px] uppercase text-[var(--text-muted)]">Operating income</div><div className="mt-0.5 font-mono text-xs text-[var(--text-primary)]">{formatMoney(economy.netIncomePerSec, state.settings)}/s</div></div>
              <div className="bg-[var(--bg-inset)] px-2.5 py-2"><div className="text-[9px] uppercase text-[var(--text-muted)]">Signing fee</div><div className="mt-0.5 font-mono text-xs text-[var(--text-primary)] truncate">{candidates[0] ? formatMoney(getExecutiveHiringCost(economy, candidates[0]), state.settings) : 'Varies'}</div></div>
            </div>
            <button type="button" disabled={!selectedEligibility.available} onClick={handleGenerate} className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-md bg-[#D4AF37] px-3 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Generate candidate shortlist</button>
            <p className="text-[9px] leading-snug text-[var(--text-muted)]">Deterministic candidates saved locally. Hiring charges a one-day signing fee; payroll runs via the simulation.</p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-3 px-0.5">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Available candidates</h2>
              <span className="text-[10px] text-[var(--text-muted)]">{candidates.length} candidates</span>
            </div>
            {candidates.length > 0 ? (
              <div className="space-y-2 xl:max-h-[620px] xl:overflow-y-auto xl:pr-1">
                {candidates.map((candidate) => (
                  <article key={candidate.id} className={panelClass + ' rounded-lg space-y-2 p-3'}>
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.06] text-[var(--accent-gold)]"><UserRound className="h-4 w-4" aria-hidden="true" /></div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">{candidate.name}</h3>
                          <span className="rounded border px-1.5 py-0.5 text-[8px] uppercase tracking-wider" style={{ borderColor: getTalentTierDefinition(candidate.tierId).color, color: getTalentTierDefinition(candidate.tierId).color }}>{getTalentTierDefinition(candidate.tierId).label}</span>
                        </div>
                        <p className="text-[10px] text-[var(--text-muted)] truncate">{candidate.experienceYears} yrs · {candidate.personality} · {candidate.background}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-semibold leading-none text-[var(--accent-gold-bright)]">{Math.round((candidate.traits.competence + candidate.traits.leadership + candidate.traits.integrity + candidate.traits.strategicIntelligence) / 4)}</div>
                        <div className="mt-0.5 text-[8px] uppercase text-[var(--text-muted)]">Core</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 sm:grid-cols-4">
                      <TraitBar label="Competence" value={candidate.traits.competence} />
                      <TraitBar label="Leadership" value={candidate.traits.leadership} />
                      <TraitBar label="Integrity" value={candidate.traits.integrity} />
                      <TraitBar label="Loyalty" value={candidate.traits.loyalty} />
                      <TraitBar label="Adaptability" value={candidate.traits.adaptability} />
                      <TraitBar label="Risk tolerance" value={candidate.traits.riskTolerance} />
                      <TraitBar label="Strategic IQ" value={candidate.traits.strategicIntelligence} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                          {(((getOrganizationRole(candidate.roleId)?.salaryRatio ?? candidate.salaryRatio) * (0.82 + (candidate.traits.competence / 100) * 0.36)) * 100).toFixed(3)}% rev payroll
                          <span className="ml-2 text-[9px] text-[var(--text-muted)]">· Sign {formatMoney(getExecutiveHiringCost(economy, candidate), state.settings)}</span>
                        </div>
                      </div>
                      <button type="button" disabled={!selectedEligibility.available} onClick={() => handleAppoint(candidate.id)} className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-[#D4AF37] px-3 text-[11px] font-semibold text-[#000000] hover:bg-[#E8C875] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer whitespace-nowrap"><UserPlus className="h-3.5 w-3.5" aria-hidden="true" />Appoint executive</button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className={panelClass + ' rounded-lg p-6 text-center'}>
                <Users className="mx-auto h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium text-[var(--text-secondary)]">No candidates in this shortlist</p>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Select an eligible vacant position and generate a candidate shortlist.</p>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'succession' && (
        <div className="space-y-2.5">
          <section className={panelClass + ' flex flex-col gap-2 rounded-lg px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between'}>
            <div className="min-w-0">
              <div className="flex items-center gap-2"><Shield className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Executive succession planning</h2></div>
              <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)]">Reserve qualified successors for critical roles before vacancies occur.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="flex items-center gap-1 overflow-x-auto">
                {([
                  ['all', `All (${successionBaseRoles.length})`],
                  ['board', 'Board'],
                  ['executive', 'C-Suite'],
                  ['other', 'Other'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSuccessionLayer(key)}
                    className={'rounded border px-2 py-1 text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ' + (successionLayer === key ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-champagne)]' : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/45')}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 rounded-md border border-[#D4AF37]/25 bg-[#D4AF37]/[0.05] px-2.5 py-1">
                <span className="text-[8px] uppercase tracking-wider text-[var(--text-muted)]">Reserved</span>
                <span className="font-mono text-sm font-semibold text-[var(--accent-gold-bright)]">{Object.keys(organization.successionPlans).length}</span>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {visibleSuccessionRoles.map((role) => {
              const incumbent = organization.appointments.find((item) => item.roleId === role.id);
              const roleCandidates = organization.candidatePool.filter((item) => item.roleId === role.id);
              const successorId = organization.successionPlans[role.id] ?? '';
              const successor = roleCandidates.find((item) => item.id === successorId);
              const eligibility = getRoleEligibility(state, economy, role.id, organization);
              return (
                <article key={role.id} className={panelClass + ' flex flex-col gap-2 rounded-lg p-3'}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[9px] uppercase tracking-wider text-[var(--text-muted)]">{role.layer} · {role.department}</div>
                      <h3 className="truncate text-xs font-semibold text-[var(--text-primary)]">{role.title}</h3>
                      <p className="truncate text-[9px] text-[var(--text-muted)]">{incumbent ? 'Current: ' + incumbent.name : 'Vacant position'}</p>
                    </div>
                    <span className={'shrink-0 rounded border px-1.5 py-0.5 text-[8px] uppercase tracking-wider ' + (successor ? 'border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[var(--accent-gold-bright)]' : 'border-[var(--border-subtle)] text-[var(--text-muted)]')}>
                      {successor ? 'Reserved' : 'Open'}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <PremiumSelect
                      id={'bv-successor-' + role.id}
                      value={successorId}
                      onChange={(nextValue) => handleSuccessionPlan(role.id, nextValue)}
                      disabled={roleCandidates.length === 0}
                      title="Reserve successor"
                      ariaLabel={'Reserved successor for ' + role.title}
                      compact
                      searchable={roleCandidates.length > 5}
                      options={[
                        { value: '', label: 'No successor reserved', group: 'Succession reserve' },
                        ...roleCandidates.map((candidate) => ({
                          value: candidate.id,
                          label: candidate.name,
                          detail: candidate.traits.competence + ' competence · ' + candidate.experienceYears + ' years experience',
                          group: 'Candidate shortlist',
                        })),
                      ]}
                    />
                    {successor && <p className="truncate text-[9px] text-[var(--text-muted)]" title={successor.background}>{successor.experienceYears} yrs · {(successor.salaryRatio * 100).toFixed(3)}% payroll</p>}
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                    <button type="button" onClick={() => handleGenerateSuccessorShortlist(role.id)} className="min-h-8 shrink-0 rounded border border-[var(--border-default)] px-2.5 text-[10px] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--accent-gold-bright)] cursor-pointer whitespace-nowrap">
                      {roleCandidates.length > 0 ? 'Refresh' : 'Shortlist'}
                    </button>
                    {!incumbent && successor && (
                      <button
                        type="button"
                        disabled={!eligibility.available}
                        title={eligibility.reason}
                        onClick={() => handleAppointSuccessor(role.id, successor.id)}
                        className="min-h-8 rounded bg-[#D4AF37] px-2.5 text-[10px] font-semibold text-[#000000] hover:bg-[#E8C875] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer whitespace-nowrap"
                      >
                        Appoint
                      </button>
                    )}
                    {!incumbent && !successor && (
                      <span className="truncate text-right text-[9px] text-[var(--text-muted)]" title={eligibility.reason}>{eligibility.available ? 'Ready' : eligibility.reason}</span>
                    )}
                    {incumbent && successor && <span className="text-[9px] text-[var(--accent-gold)]">Held until vacancy</span>}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <section className={panelClass + ' rounded-lg space-y-3 p-3.5 sm:p-4'}>
            <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Board policy & risk appetite</h2></div>
            <div className="space-y-1.5">
              <label htmlFor="bv-risk-appetite" className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">Enterprise risk appetite</label>
              <PremiumSelect
                id="bv-risk-appetite"
                value={organization.governance.riskAppetite}
                onChange={(nextValue) => handleGovernance({ riskAppetite: nextValue as ExecutiveGovernance['riskAppetite'] })}
                options={[
                  { value: 'conservative', label: 'Conservative', detail: 'Prioritize cost control' },
                  { value: 'balanced', label: 'Balanced', detail: 'Growth and resilience' },
                  { value: 'aggressive', label: 'Aggressive', detail: 'Prioritize growth' },
                ]}
                title="Enterprise risk appetite"
                ariaLabel="Enterprise risk appetite"
              />
              <p className="text-[9px] text-[var(--text-muted)]">Risk appetite changes the weighting of executive bonuses; it does not guarantee returns.</p>
            </div>
            <label className="flex items-start gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 cursor-pointer">
              <input type="checkbox" checked={organization.governance.autonomyEnabled} onChange={(event) => handleGovernance({ autonomyEnabled: event.target.checked })} className="mt-0.5 accent-[#D4AF37]" />
              <span>
                <span className="block text-xs font-medium text-[var(--text-primary)]">Enable autonomous management</span>
                <span className="mt-0.5 block text-[9px] leading-snug text-[var(--text-muted)]">Global kill switch for delegated executive actions. Manual and Assisted roles stay non-autonomous.</span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 cursor-pointer">
              <input type="checkbox" checked={organization.governance.requireBoardApprovalForMajorDecisions} onChange={(event) => handleGovernance({ requireBoardApprovalForMajorDecisions: event.target.checked })} className="mt-0.5 accent-[#D4AF37]" />
              <span>
                <span className="block text-xs font-medium text-[var(--text-primary)]">Require board approval for major decisions</span>
                <span className="mt-0.5 block text-[9px] leading-snug text-[var(--text-muted)]">Delegated CFO debt repayment pauses until a strict majority of directors meet 60 competence and 65 integrity.</span>
              </span>
            </label>
          </section>

          <section className={panelClass + ' flex flex-col rounded-lg space-y-3 p-3.5 sm:p-4'}>
            <div className="flex items-center gap-2"><Wallet className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Delegated financial authority</h2></div>
            <div className="space-y-1">
              <label htmlFor="bv-payroll-cap" className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Maximum executive payroll share</span>
                <strong className="font-mono text-xs text-[var(--accent-gold-bright)]">{organization.governance.maximumPayrollSharePct.toFixed(1)}%</strong>
              </label>
              <input id="bv-payroll-cap" type="range" min="0.5" max="5" step="0.1" value={organization.governance.maximumPayrollSharePct} onChange={(event) => handleGovernance({ maximumPayrollSharePct: Number(event.target.value) })} className="w-full accent-[#D4AF37]" />
              <p className="text-[9px] text-[var(--text-muted)]">Caps total executive compensation as a share of operating revenue.</p>
            </div>
            <div className="space-y-1">
              <label htmlFor="bv-capital-limit" className="flex items-center justify-between gap-2 text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                <span>Delegated capital limit</span>
                <strong className="font-mono text-xs text-[var(--accent-gold-bright)]">{organization.governance.delegatedCapitalLimitPct.toFixed(1)}%</strong>
              </label>
              <input id="bv-capital-limit" type="range" min="0" max="25" step="0.5" value={organization.governance.delegatedCapitalLimitPct} onChange={(event) => handleGovernance({ delegatedCapitalLimitPct: Number(event.target.value) })} className="w-full accent-[#D4AF37]" />
              <p className="text-[9px] text-[var(--text-muted)]">Max surplus cash share a delegated CFO may spend per 6-hour review to repay debt.</p>
            </div>
            <div className="mt-auto rounded-md border border-[#D4AF37]/20 bg-[#D4AF37]/[0.05] p-2.5">
              <div className="text-[8px] uppercase tracking-wider text-[var(--text-muted)]">Current governance state</div>
              <div className="mt-0.5 text-xs font-medium text-[var(--accent-gold-bright)]">{organization.governance.riskAppetite.toUpperCase()} · {organization.governance.autonomyEnabled ? 'AI autonomy enabled' : 'Manual control'}</div>
              <div className="mt-0.5 text-[9px] text-[var(--text-muted)]">Owner remains the final authority for ownership, appointments, and reserved strategic actions.</div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'performance' && (
        <div className="space-y-2.5">
          <section className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <MetricCard label="Leadership quality" value={effects.leadershipScore.toFixed(1) + ' / 100'} detail="Weighted appointment capability" icon={Gauge} />
            <MetricCard label="Revenue bonus" value={'+' + ((effects.revenueMultiplier - 1) * 100).toFixed(2) + '%'} detail="Applied to business and supply-chain revenue" icon={TrendingUp} />
            <MetricCard label="Operating efficiency" value={'+' + ((1 - effects.expenseMultiplier) * 100).toFixed(2) + '%'} detail="Executive management expense reduction" icon={Activity} />
          </section>
          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
            <section className={panelClass + ' overflow-hidden rounded-lg'}>
              <div className="border-b border-[var(--border-subtle)] px-3.5 py-2.5">
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Executive KPI scorecard</h2>
                <p className="text-[10px] text-[var(--text-muted)]">Capability blended with live economic &amp; risk metrics.</p>
              </div>
              {organization.appointments.length ? (
                <div className="max-h-[300px] overflow-y-auto divide-y divide-[var(--border-subtle)]">
                  {organization.appointments.map((appointment) => {
                    const kpi = getExecutiveKpi(appointment, state, economy);
                    return (
                      <div key={appointment.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-3.5 py-2.5">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{appointment.name}</div>
                          <div className="truncate text-[9px] text-[var(--text-muted)]">{kpi.label} · {appointment.autonomy} · {appointment.deploymentStatus ?? 'active'}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--bg-inset)] border border-[var(--border-subtle)]/50">
                            <div className="h-full bg-[#D4AF37]" style={{ width: kpi.score + '%' }} />
                          </div>
                          <span className="w-7 text-right font-mono text-xs text-[var(--accent-gold-bright)]">{kpi.score}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="p-6 text-center text-xs text-[var(--text-muted)]">No executive KPI records until the first appointment.</p>
              )}
            </section>

            <section className={panelClass + ' rounded-lg p-3.5'}>
              <div className="mb-2 flex items-center gap-2"><Activity className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" /><h2 className="text-sm font-semibold text-[var(--accent-champagne)]">Governance & leadership journal</h2></div>
              {organization.decisionLog.length ? (
                <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
                  {organization.decisionLog.slice(-12).reverse().map((entry) => (
                    <div key={entry.id} className="flex gap-2.5 border-l border-[#D4AF37]/25 pl-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[9px] uppercase tracking-wider text-[var(--accent-gold)]">{entry.category}</span>
                          {entry.roleId && <span className="text-[8px] text-[var(--text-muted)]">{getOrganizationRole(entry.roleId)?.shortTitle ?? entry.roleId}</span>}
                          {entry.executionStatus && <span className={'rounded border px-1 py-0.5 text-[8px] uppercase ' + (entry.executionStatus === 'executed' ? 'border-[#D4AF37]/40 text-[#E8C875]' : entry.executionStatus === 'proposed' ? 'border-[#3F3F46] text-[#A1A1AA]' : 'border-[#735D24] text-[#A88932]')}>{entry.executionStatus === 'executed' ? 'Executed' : entry.executionStatus === 'proposed' ? 'Proposal' : entry.executionStatus === 'rolled_back' ? 'Rolled back' : entry.executionStatus === 'rejected' ? 'Rejected' : 'Deferred'}</span>}
                          <span className="text-[8px] text-[var(--text-muted)]">{new Date(entry.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-secondary)]">{entry.message}</p>
                        {entry.transactionRefs?.length ? <p className="mt-0.5 text-[8px] text-[#D4AF37]">Financial journal · {entry.transactionRefs.length} ref(s)</p> : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">Appointments, promotions, delegation changes and governance updates will be recorded here.</p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

function HierarchyLayer({ icon: Icon, title, subtitle, count, highlight = false, compact = false }: {
  icon: typeof Network;
  title: string;
  subtitle: string;
  count: string | number;
  highlight?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={'flex items-center gap-2.5 rounded-md border px-2.5 py-2 ' + (highlight ? 'border-[#D4AF37]/40 bg-[#D4AF37]/[0.07]' : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]') + (compact ? ' min-w-0' : '')}>
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#D4AF37]/25 text-[var(--accent-gold)]"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></div>
      <div className="min-w-0 flex-1">
        <div className={'truncate text-[10px] font-semibold tracking-wide ' + (highlight ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-primary)]')}>{title}</div>
        <div className="truncate text-[9px] text-[var(--text-muted)]" title={subtitle}>{subtitle}</div>
      </div>
      <div className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{count}</div>
    </div>
  );
}
