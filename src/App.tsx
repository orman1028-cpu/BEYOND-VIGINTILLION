import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Toaster, toast as sonnerToast } from 'sonner';
import {
  ArrowUp,
  Bell,
  BookOpen,
  ChevronRight,
  Compass,
  Gift,
  HelpCircle,
  Mail,
  Save,
  Search,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getSovereignAudio } from './audio/BeyondVigintillionAudioV2';
import { getThemeChromeColor, resolveEffectiveTheme } from './utils/theme';
import { ModuleEnvironmentBackdrop } from './components/visuals/ModuleEnvironmentBackdrop';
import { gameAudio } from './engine/audio';
import { SECTORS, SECTOR_MAP } from './engine/data/industries';
import { ACHIEVEMENTS, WEALTH_MILESTONES } from './engine/data/milestones';
import { RESEARCH_BRANCHES, RESEARCH_NODES } from './engine/data/research';
import { computeEconomy } from './engine/economy';
import { hasPlayerCompanyOwnership } from './engine/organization';
import { div, fromNumber, sub, toNumberClamped, ZERO } from './engine/bigNum';
import { getPersonalFundsBalance, postPersonalCredit, reconcilePersonalFinance } from './engine/finance/core';
import {
  closeBankAccount,
  createInitialBankingState,
  openBankAccount,
  reconcileBanking,
  setBankAccountStatus,
  setPrimaryReceivingAccount,
  transferBankAccountFunds,
} from './engine/finance/banking';
import { createInitialDigitalBankingState, reconcileDigitalBanking } from './engine/finance/digitalBanking';
import type { DigitalBankingCommandResult } from './engine/finance/digitalBanking';
import {
  createInitialInterbankState,
  reconcileInterbankState,
  type InterbankCommandResult,
} from './engine/finance/interbank';
import {
  reconcileWalletPayments,
  type WalletPaymentCommandResult,
} from './engine/finance/walletPayments';
import { createInitialBpeState } from './engine/finance/bpeState';
import { convertFxToUsd, convertUsdToFx, openFxVault, sendGlobalRemittance } from './engine/finance/fx';
import { buildMacroSignalFromGame, deriveMonetaryPolicy } from './engine/finance/monetaryAuthority';
import { executeOwnerPayoutToPersonal, type OwnerPayoutKind } from './engine/finance/ownerCompensation';
import { addSavingsGoalEnvelope, computePfmSnapshot, setBudgetPreset, setCustomBudget, updateVirtualEnvelopeAllocation } from './engine/finance/pfm';
import type { MinorUnits } from './engine/finance/money';
import type { BpeFxActionPayload, BpePfmActionPayload } from './components/BankingView';

import { getWorldTimeSnapshot } from './engine/worldTime';
import {
  advancePayrollRunStatus,
  approveOvertimeOrder,
  completeOffboardingAndFinalize,
  consentToOvertimeOrder,
  createDigitalOvertimeOrder,
  decideEarlyRelease,
  decidePlayerLeaveRequest,
  markOutboxCommandSynced,
  normalizeWorkforcePolicyState,
  preparePayrollRun,
  reopenConflictForVendorBid,
  setRestaurantOperatingMode,
  settlePayrollRun,
  submitOutsideBusinessDisclosure,
  submitPlayerLeaveRequest,
  submitResignationCase,
} from './engine/workforcePolicy/policyEngine';
import type { WorkforcePolicyHandlers } from './components/career/PolicyWorkspacePanels';
import {
  setEssentialServicesTaxRate,
  advanceTick,
  claimOfflineProgress,
  acceptTxtEmployment,
  startTxtCareerFromLegacy,
  clockInTxtShift,
  startTxtOvertime,
  cancelTxtOvertime,
  clockOutTxtShift,
  claimTxtDailyMission,
  setTxtCareerJurisdiction,
  setTxtShiftSlot,
  resignTxtEmployment,
  buyFirstRestaurantWhileEmployed,
  acceptFreelanceOpportunity,
  acceptFreelanceCatalogueProject,
  advanceFreelanceContract,
  pauseFreelanceContract,
  resumeFreelanceContract,
  submitFreelanceContract,
  cancelFreelanceContract,
  refreshFreelanceOpportunityBoard,
  createInitialState,
  performAscension,
  performClickBatch,
  setAutoProduceEnabled,
  toggleDividendReinvest,
  updateSettings,
  setStrategyDoctrine,
  certifyStrategyAudit,
  claimStrategyMandate,
  setHybridReinvestTarget,
} from './engine/gameEngine';
import {
  advanceCivilizationCausality,
  buildDomainCommandEnvelope,
  causalRegistry,
  enqueueCommittedCausalResult,
  enqueueDomainCommandEnvelope,
  executeCausalActionAsResult,
  executeGuardedBankingMutation,
  generateCausalUuidV4,
  loadCausalSyncOutbox,
  recordCausalDomainAudit,
  retryDeadLetterEvents,
  saveCausalSyncOutbox,
  type StructuredCausalExecutionResult,
} from './engine/causal';
import {
  cancelChronoOverclock,
  getActiveChronoOverclock,
  reconcileChronoOverclockExpiry,
  type ChronoTierId,
} from './engine/chronoBoost';
import { runChronoAction } from './engine/gameEngine';
import { AUDIT_MAP, MANDATE_MAP } from './engine/strategyLab';
import { activateShopInventoryItem, archiveCompletedShopServices, cancelShopService, equipShopCosmetic, getShopProduct, getShopTargetOptions, purchaseShopOffer, toggleShopFavorite, type ShopContext } from './engine/shop';
import {
  reconcileAutonomousCorporateRevenue,
  setAutonomousRevenueMode,
} from './engine/parallelOperations';
import { calculateOfflineProgress } from './engine/idle';
import { activateCreatorEconomyForBankAccount, claimCreatorPayout, createCreatorAccount, runCreatorActivity } from './engine/creatorEconomy';
import {
  archiveExecutiveMessage,
  buildLeaveDecisionEmail,
  buildPayrollProcessedEmail,
  buildResignationConfirmedEmail,
  composeExecutiveMessage,
  deleteExecutiveDraft,
  deleteExecutiveMessage,
  dispatchCorporateLifecycleEmail,
  getUnreadExecutiveMessageCount,
  markAllExecutiveMessagesRead,
  markExecutiveMessageRead,
  processIntegratedGiftAndInboxUpdates,
  replyToExecutiveMessage,
  saveExecutiveDraft,
  sendExecutiveDraft,
  toggleExecutiveMessageStar,
} from './engine/executiveInbox';
import {
  discoverNpc,
  normalizeNpcSocialState,
  performNpcInteraction,
  removeNpcContact,
  respondToNpcAgencyPrompt,
  runNpcSocialAgencyTick,
  saveNpcContact,
  saveNpcSocialCache,
  setNpcContactCategory,
  toggleNpcFavorite,
  updateNpcPlayerNote,
} from './engine/npc/socialEngine';
import type { NpcContactCategory, NpcInteractionKind, NpcSocialState } from './engine/npc/socialTypes';
import {
  confirmTalentHire,
  executeTalentGachaDraw,
  normalizeTalentAcquisitionState,
  saveTalentOfflineCache,
  submitRecruitmentOffer,
  terminateTalentContract,
  toggleTalentShortlist,
  trainTalentCapability,
} from './engine/talent/talentEngine';
import { getTalentById } from './engine/talent/talentCatalog';
import { postSimpleJournal } from './engine/regulatory/accounting';
import type {
  BenefitsTier,
  CapabilityKey,
  TalentBannerId,
  TalentDrawRecord,
  WorkConditionsTier,
} from './engine/talent/talentTypes';
import type { CreatorPlatformId, CreatorActivityId } from './engine/types';
import { WorldClockView } from './components/WorldClockView';
import { ChronoConsoleModal, ChronoHudButton } from './components/ChronoConsoleModal';
import { CareerView } from './components/CareerView';
import { DualRoleProfileShell, type DualRoleHandlers } from './components/career/DualRoleProfilePanels';
import {
  activateManagerAppointment,
  grantExecutiveAppointment,
  requestManagerAppointment,
  revokeOrResignManagerAppointment,
  terminateExecutiveAppointment,
  transitionBusinessOperatingMode,
} from './engine/workforcePolicy/dualRoleEngine';
import {
  buildTxtEmploymentOfferSummary,
  isEmploymentOnboardingGateLocked,
  resolveEntryScreenMode,
  resolveTxtPlayerDisplayName,
  type EntryScreenMode,
} from './engine/career';
import {
  AppointmentConfirmationModal,
  EmploymentLetterModal,
  type AppointmentConfirmationDetails,
  type EmploymentLetterAcceptPayload,
} from './components/EmploymentLetterModal';
import { WidgetErrorBoundary } from './components/AppErrorBoundary';
import { HudCommandDock, TacticalCommandHub } from './components/HudCommandDock';
import { getPlayerNavigationItems } from './navigation/registry';
import { ASSET_EMPIRE_PAGES, type AssetEmpirePageId } from './assetEmpire/types';
import { getBreadcrumbItems } from './navigation/engine';
import {
  createNavigationHash,
  parseNavigationHash,
  resolveAccessibleNavigationRoute,
  type InfrastructureRouteSection,
  type LeaderboardRouteSection,
  type OrganizationRouteSection,
  type ProfileRouteSection,
  type WorkforceRouteSection,
} from './navigation/routes';
import {
  clearSaveHistory,
  exportBackupCode,
  loadGameFromStorage,
  parseEnvelopeBundle,
  PRIMARY_SAVE_KEY,
  saveGameToStorage,
  getBrowserSaveStorage,
  type LoadedSaveState,
} from './engine/saveManager';
import { flushIndexedDbSaveQueue, getSaveStorageAccess, requestSaveStorageRetry, type SaveStorageAccess } from './engine/indexedDbSave';
import type {
  DebtFacilityId,
  EssentialServiceId,
  GameSettings,
  GameState,
  InvestmentId,
  MarketingTier,
  NavTab,
  ResearchBranchId,
  OfflineReport,
  ParallelRevenueModel,
  ParallelRevenueStreamStatus,
  ProcurementTier,
  SectorId,
  StaffingLevel,
  SupplyChainId,
  ResearchFacilityId,
  ResearchMaterialId,
  MarketExchangeId,
  MarketSide,
  MarketOrderType,
  StrategyDoctrineId,
  StrategyAuditId,
  StrategyMandateId,
  WorkforceBusinessSchedule,
  WorkforceAttendanceStatus,
  WorkforceLeaveStatus,
} from './engine/types';
import type {
  WorkforceWageContractInput,
  WorkforceOvertimeOrderInput,
  WorkforceRestBreakInput,
} from './engine/workforceLegal';
import type {
  WorkforcePayrollPolicyInput,
  WorkforcePayrollWageTemplateInput,
  CreateWorkforceEmployeeInput,
  WorkforceAbsenceInput,
  WorkforcePayrollSettlementInput,
} from './engine/workforcePayroll';
import type { WorkforceEnterpriseHandlers } from './components/WorkforceEnterprisePanels';
import type { InventoryActionDispatcher } from './components/InventoryView';
import type { AssetEmpireActionDispatcher } from './components/AssetEmpireView';
import type { ActionResult, CreateWorkforceLeaveRequestInput, IssueInternationalInvoiceActionInput, SettleInternationalInvoiceActionInput } from './engine/gameEngine';
import type { BigNum } from './engine/bigNum';
import type { JurisdictionId } from './engine/regulatory/types';
import { formatDuration, formatMoney } from './utils/format';
import { TitleScreen } from './components/TitleScreen';
import { PwaControls } from './components/PwaControls';
import { CommandPalette } from './components/CommandPalette';
import { NotificationCenter } from './components/NotificationCenter';
import { ContextualHelpDrawer } from './components/ContextualHelpDrawer';
import { ProductTourOverlay } from './components/OnboardingGuide';
import {
  BvModuleFrame,
  DropdownMenu,
  ModuleSkeleton,
  OverlayPortal,
  getPlaystageContentClass,
  getPlaystagePaddingClass,
  isEditableTarget,
  useBlockingOverlayOpen,
  useOverlayFocus,
} from './components/ui';
import {
  FeedbackFxOverlay,
  type ActiveAura,
  type ActiveBurst,
} from './components/fx/FeedbackFxOverlay';
import {
  clampViewportPoint,
  classifyTransactionFx,
  classifyUnlockMessage,
  diffAddedIds,
  diffUnlockedKeys,
  type FxAudioCue,
  type FxCalloutEvent,
  type FxCelebrationEvent,
  type FxIntensity,
} from './utils/feedbackFx';
import { collectProgressionEvents } from './utils/progressionEvents';
import { appendUniqueQueueItem, removeQueueHead } from './utils/celebrationQueue';
import {
  clearOnboardingDismissed,
  readOnboardingDismissed,
  writeOnboardingDismissed,
} from './utils/onboarding';
import {
  appendNotification,
  evaluateOnboardingSteps,
  inferNotificationCategory,
  markAllNotificationsRead,
  markNotificationRead,
  type CommandItem,
  type NotificationCategory,
  type NotificationItem,
  type NotificationTone,
} from './utils/uiLogic';
import {
  advanceRivalLeague,
  captureLeaderboardHistoryIfDue,
  clearLocalRivalLeague,
  createInitialRivalLeague,
  getPlayerEmpireScore,
  loadLocalRivalLeague,
  saveLocalRivalLeague,
  type LocalRivalLeagueState,
} from './engine/rivalLeague';
import { getUnifiedLeaderboardController } from './lib/unifiedLeaderboard';
import { getCurrentSession, subscribeToAuthChanges } from './lib/supabaseAuth';
import { isSupabaseConfigured } from './lib/supabaseClient';
import { getLeaderboardStoreBackend } from './lib/leaderboardStore';
import {
  createPlayerProfileSyncCoordinator,
  markProfileSyncedAfterAck,
  mergeRemoteProfileFields,
  normalizeProfileOwnerUserId,
} from './lib/playerProfileSync';
import { createSupabasePlayerProfileSyncTransport } from './lib/supabaseProfileSyncTransport';

const AchievementsView = lazy(async () => ({ default: (await import('./components/AchievementsView')).AchievementsView }));
const LeaderboardView = lazy(async () => ({ default: (await import('./components/LeaderboardView')).LeaderboardView }));
const CorporateView = lazy(async () => ({ default: (await import('./components/CorporateView')).CorporateView }));
const BankingView = lazy(async () => ({ default: (await import('./components/BankingView')).BankingView }));
const CapitalMarketsView = lazy(async () => ({ default: (await import('./components/CapitalMarketsView')).CapitalMarketsView }));
const DashboardView = lazy(async () => ({ default: (await import('./components/DashboardView')).DashboardView }));
const EmpireView = lazy(async () => ({ default: (await import('./components/EmpireView')).EmpireView }));
const ExpansionView = lazy(async () => ({ default: (await import('./components/ExpansionView')).ExpansionView }));
const EssentialServicesView = lazy(async () => ({ default: (await import('./components/EssentialServicesView')).EssentialServicesView }));
const IndustriesView = lazy(async () => ({ default: (await import('./components/IndustriesView')).IndustriesView }));
const OfflineReportModal = lazy(async () => ({ default: (await import('./components/OfflineReportModal')).OfflineReportModal }));
const OperationsView = lazy(async () => ({ default: (await import('./components/OperationsView')).OperationsView }));
const InventoryView = lazy(async () => ({ default: (await import('./components/InventoryView')).InventoryView }));
const AssetEmpireView = lazy(async () => ({ default: (await import('./components/AssetEmpireView')).AssetEmpireView }));
const WorkforceManagementView = lazy(async () => ({ default: (await import('./components/WorkforceManagementView')).WorkforceManagementView }));
const FreelanceMarketplaceView = lazy(async () => ({ default: (await import('./components/FreelanceMarketplaceView')).FreelanceMarketplaceView }));
const CreatorEconomyView = lazy(async () => ({ default: (await import('./components/CreatorEconomyView')).CreatorEconomyView }));
const ExecutiveInboxView = lazy(async () => ({ default: (await import('./components/ExecutiveInboxView')).ExecutiveInboxView }));
const NpcContactsView = lazy(async () => ({ default: (await import('./components/npc/NpcContactsView')).NpcContactsView }));
const FounderGiftsView = lazy(async () => ({ default: (await import('./components/FounderGiftsView')).FounderGiftsView }));
const PrestigeView = lazy(async () => ({ default: (await import('./components/PrestigeView')).PrestigeView }));
const SettingsView = lazy(async () => ({ default: (await import('./components/SettingsView')).SettingsView }));
const StatisticsView = lazy(async () => ({ default: (await import('./components/StatisticsView')).StatisticsView }));
const UpgradesView = lazy(async () => ({ default: (await import('./components/UpgradesView')).UpgradesView }));
const ResearchView = lazy(async () => ({ default: (await import('./components/ResearchView')).ResearchView }));
const ExecutiveProfileView = lazy(async () => ({ default: (await import('./components/ExecutiveWorkspace')).ExecutiveProfileView }));
const PersonalProfileView = lazy(async () => ({ default: (await import('./components/ExecutiveWorkspace')).PersonalProfileView }));
const OrganizationView = lazy(async () => ({ default: (await import('./components/ExecutiveWorkspace')).OrganizationView }));
const WorldMapView = lazy(async () => ({ default: (await import('./components/WorldMapView')).WorldMapView }));
const GlobalCorporateUniverseView = lazy(async () => ({ default: (await import('./components/GlobalCorporateUniverseView')).GlobalCorporateUniverseView }));
const GlobalTaxonomyView = lazy(async () => ({ default: (await import('./components/GlobalTaxonomyView')).GlobalTaxonomyView }));
const ShopView = lazy(async () => ({ default: (await import('./components/ShopView')).ShopView }));

type PendingTransaction = {
  commandId: string;
  title: string;
  execute: (state: GameState) => ActionResult & { causalResult?: StructuredCausalExecutionResult<GameState> };
  sound?: 'purchase' | 'upgrade';
};

type ContextualShopEntry = {
  offerId: string;
  categoryId: string;
  label: string;
  targetType?: ShopContext['targetType'];
  targetId?: string;
};

function getContextualShopEntry(tab: NavTab, state: GameState, selectedSector: SectorId): ContextualShopEntry | undefined {
  const entry = (offerId: string, categoryId: string, label: string, targetType?: ShopContext['targetType'], targetId?: string): ContextualShopEntry => ({
    offerId, categoryId, label, ...(targetType ? { targetType } : {}), ...(targetId ? { targetId } : {}),
  });
  const targetsFor = (productId: string) => {
    const product = getShopProduct(productId);
    return product ? getShopTargetOptions(state, product) : [];
  };

  switch (tab) {
    case 'organization': {
      const target = targetsFor('executive-candidate-dossier')[0];
      return target
        ? entry('offer-executive-candidate-dossier', 'talent_acquisition', 'Executive candidate dossier', 'ROLE', target.id)
        : entry('offer-executive-readiness-brief', 'talent_acquisition', 'Executive readiness brief');
    }
    case 'workforce': {
      const target = targetsFor('workforce-scout-service')[0];
      return target
        ? entry('offer-workforce-scout-service', 'talent_acquisition', 'Workforce Scout service', 'WORKFORCE_ROLE', target.id)
        : entry('offer-workforce-operations-brief', 'talent_acquisition', 'Workforce operations brief');
    }
    case 'research': {
      const target = targetsFor('research-acceleration')[0];
      return target
        ? entry('offer-research-acceleration', 'intelligence_strategy', 'R&D Acceleration', 'PROJECT', target.id)
        : entry('offer-research-progress-brief', 'intelligence_strategy', 'Research progress brief');
    }
    case 'taxonomy':
      return entry('offer-sector-outlook-report', 'intelligence_strategy', 'Sector outlook report', 'SECTOR', targetsFor('sector-outlook-report')[0]?.id);
    case 'empire':
      return entry('offer-sector-outlook-report', 'intelligence_strategy', 'Sector outlook report', 'SECTOR', selectedSector);
    case 'operations': {
      const target = targetsFor('resilience-protocol')[0];
      return target
        ? entry('offer-resilience-protocol', 'protection_resilience', 'Operational Resilience Protocol', 'SECTOR', target.id)
        : entry('offer-operations-resilience-report', 'protection_resilience', 'Operations resilience review');
    }
    case 'profile':
      return entry('offer-founder-signature-asset', 'founder_assets', 'Founder signature asset', 'PLAYER');
    case 'industries':
    case 'global-corporate':
      return entry('offer-portfolio-intelligence-report', 'intelligence_strategy', 'Portfolio intelligence report');
    default:
      return undefined;
  }
}

const formatSignedMoney = (value: ReturnType<typeof sub>, settings: GameSettings): string =>
  `${value.m < 0 ? '' : '+'}${formatMoney(value, settings)}`;

interface AppProps {
  initialLoadOverride?: LoadedSaveState;
}

export default function App({ initialLoadOverride }: AppProps) {
  const initialLoad = useMemo(() => initialLoadOverride ?? loadGameFromStorage(), [initialLoadOverride]);
  const [saveAccess, setSaveAccess] = useState<SaveStorageAccess>(() => getSaveStorageAccess());

  // Settle offline progress atomically during boot. The optional report is informational only:
  // autosave can no longer advance the timestamp while earnings remain unclaimed.
  const bootOffline = useMemo(() => {
    if (!initialLoad.state) return { state: createInitialState(), modal: null as OfflineReport | null, silentToast: null as string | null, persistOnMount: false };
    const report = calculateOfflineProgress(initialLoad.state, Date.now());
    if (!report) {
      return { state: initialLoad.state, modal: null, silentToast: null, persistOnMount: false };
    }

    const credited = claimOfflineProgress(initialLoad.state, report, Date.now());
    const hasOfflineActivity = report.totalEarned.m !== 0 ||
      report.unitsProduced.m > 0 ||
      report.unitsSold.m > 0 ||
      (report.unitsProcured?.m ?? 0) > 0 ||
      (report.procurementCashSpent?.m ?? 0) > 0 ||
      report.expensesPaid.m > 0;
    const shouldAnnounce = report.clockRollbackDetected || hasOfflineActivity;
    const showReport = credited.settings.showOfflineReport && shouldAnnounce;
    return {
      state: credited,
      persistOnMount: true,
      modal: showReport ? report : null,
      silentToast: !shouldAnnounce || showReport
        ? null
        : report.clockRollbackDetected
          ? 'System clock changed; save time was safely reset'
          : report.isLoss
            ? `Offline operating loss: ${formatMoney(report.totalEarned, credited.settings)}`
            : `Claimed +${formatMoney(report.totalEarned, credited.settings)} offline earnings`,
    };
  }, [initialLoad.state]);

  const hasAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);
  const forceWelcomeScreen = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('welcome') === '1';
  }, []);
  const initialRoute = useMemo(
    () => (typeof window === 'undefined' ? null : parseNavigationHash(window.location.hash)),
    []
  );
  const initialHasCompanyOwnership = Object.values(bootOffline.state.businesses)
    .some((business) => business.owned > 0);
  const accessibleInitialRoute = initialRoute
    ? resolveAccessibleNavigationRoute(initialRoute, initialHasCompanyOwnership)
    : null;

  const [mode, setMode] = useState<EntryScreenMode>(() =>
    resolveEntryScreenMode({
      isWriter: saveAccess.isWriter,
      hasSavedState: Boolean(initialLoad.state),
      state: bootOffline.state,
      hasAutostart,
      forceWelcomeScreen,
    })
  );
  const [state, setState] = useState<GameState>(() => bootOffline.state);
  const [activeAuthUserId, setActiveAuthUserId] = useState<string | null>(null);
  const activeAuthUserIdRef = useRef<string | null>(null);
  activeAuthUserIdRef.current = activeAuthUserId;
  const employmentGateLocked = isEmploymentOnboardingGateLocked(state);
  const effectiveTheme = resolveEffectiveTheme(state.settings.themeMode);
  const [rivalLeague, setRivalLeague] = useState<LocalRivalLeagueState>(() =>
    initialLoad.rivalLeague ?? loadLocalRivalLeague()
  );
  const [activeTab, setActiveTab] = useState<NavTab>(accessibleInitialRoute?.tab ?? 'dashboard');
  const [appointmentConfirmation, setAppointmentConfirmation] =
    useState<AppointmentConfirmationDetails | null>(null);
  const [appointmentError, setAppointmentError] = useState<string | null>(null);
  const acceptingEmploymentRef = useRef(false);
  const [shopContext, setShopContext] = useState<ShopContext | null>(null);
  const [focusedGiftId, setFocusedGiftId] = useState<string | null>(accessibleInitialRoute?.giftId ?? null);
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(accessibleInitialRoute?.messageId ?? null);
  const [focusedNpcId, setFocusedNpcId] = useState<string | null>(accessibleInitialRoute?.npcId ?? null);
  const [empireSector, setEmpireSector] = useState<SectorId>(accessibleInitialRoute?.sectorId ?? 'food');
  const [activeResearchBranch, setActiveResearchBranch] = useState<ResearchBranchId>(
    accessibleInitialRoute?.researchBranchId ?? 'core'
  );
  const [operationsFocusRequest, setOperationsFocusRequest] = useState<{ chainId: SupplyChainId; requestId: number } | null>(() =>
    accessibleInitialRoute?.chainId ? { chainId: accessibleInitialRoute.chainId as SupplyChainId, requestId: 1 } : null
  );
  const [operationsFocusSectionRequest, setOperationsFocusSectionRequest] = useState<{
    section: 'workforce' | 'overhead' | 'procurement' | 'merger';
    requestId: number;
  } | null>(null);
  const [organizationSection, setOrganizationSection] = useState<OrganizationRouteSection>(
    accessibleInitialRoute?.organizationSection ?? 'overview'
  );
  const [profileSection, setProfileSection] = useState<ProfileRouteSection>(
    accessibleInitialRoute?.profileSection ?? 'overview'
  );
  const [assetEmpirePage, setAssetEmpirePage] = useState<AssetEmpirePageId>(
    accessibleInitialRoute?.assetEmpireSection ?? 'overview'
  );
  const [leaderboardSection, setLeaderboardSection] = useState<LeaderboardRouteSection>(
    accessibleInitialRoute?.leaderboardSection ?? 'company'
  );
  const [careerTabRequest, setCareerTabRequest] = useState<{
    tab: 'floor' | 'contract' | 'leave-overtime' | 'business-income' | 'exit';
    nonce: number;
  } | null>(null);
  const [infrastructureSection, setInfrastructureSection] = useState<InfrastructureRouteSection | null>(
    accessibleInitialRoute?.infrastructureSection ?? null
  );
  const [workforceSection, setWorkforceSection] = useState<WorkforceRouteSection>(
    accessibleInitialRoute?.workforceSection ?? 'overview'
  );
  const [empireFocusBusinessRequest, setEmpireFocusBusinessRequest] = useState<{ businessId: string; requestId: number } | null>(() =>
    accessibleInitialRoute?.businessId ? { businessId: accessibleInitialRoute.businessId, requestId: 1 } : null
  );
  const [empireSectorRouteActive, setEmpireSectorRouteActive] = useState(Boolean(accessibleInitialRoute?.sectorId));
  const [researchBranchRouteActive, setResearchBranchRouteActive] = useState(Boolean(accessibleInitialRoute?.researchBranchId));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number>(
    () => bootOffline.state.lastSavedTimestamp ?? Date.now()
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    () => bootOffline.state.notificationHistory ?? []
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [chronoModalOpen, setChronoModalOpen] = useState(false);
  const [chronoModalTab, setChronoModalTab] = useState<'command' | 'settlement'>('command');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [worldEvidenceOpen, setWorldEvidenceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [scrolledDown, setScrolledDown] = useState(false);
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(() =>
    readOnboardingDismissed()
  );
  const [offlineReport, setOfflineReport] = useState<OfflineReport | null>(() => bootOffline.modal);
  const [pendingTransaction, setPendingTransaction] = useState<PendingTransaction | null>(null);
  const [fxBursts] = useState<ActiveBurst[]>([]);
  const [fxCallouts, setFxCallouts] = useState<FxCalloutEvent[]>([]);
  const [fxAura] = useState<ActiveAura | null>(null);
  const [fxCelebrationQueue, setFxCelebrationQueue] = useState<FxCelebrationEvent[]>([]);
  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === 'undefined' || !document.hidden
  );
  const [newlyUnlockedSectors, setNewlyUnlockedSectors] = useState<Set<SectorId>>(() => new Set());
  const managedBlockingOverlayOpen = useBlockingOverlayOpen();

  const pendingTxRef = useRef<HTMLElement | null>(null);
  const closePendingTx = useCallback(() => setPendingTransaction(null), []);

  useOverlayFocus({
    open: Boolean(pendingTransaction),
    containerRef: pendingTxRef,
    onClose: closePendingTx,
  });

  const stateRef = useRef(state);
  const notificationsRef = useRef<NotificationItem[]>(bootOffline.state.notificationHistory ?? []);
  const lastTickAtRef = useRef(0);
  const wasBackgroundedRef = useRef(false);
  const saveFailureNotifiedRef = useRef(false);
  stateRef.current = state;
  notificationsRef.current = notifications;
  const pendingCoreClickCountRef = useRef(0);
  const coreClickFlushTimerRef = useRef<number | null>(null);
  const pendingCoreUnlockItemsRef = useRef<string[]>([]);
  const takePendingCoreClicks = useCallback(() => {
    const count = pendingCoreClickCountRef.current;
    pendingCoreClickCountRef.current = 0;
    if (coreClickFlushTimerRef.current !== null) {
      window.clearTimeout(coreClickFlushTimerRef.current);
      coreClickFlushTimerRef.current = null;
    }
    return count;
  }, []);
  const flushCoreClickQueue = useCallback(() => {
    const clickCount = takePendingCoreClicks();
    if (clickCount <= 0) return;

    // Advance the synchronous checkpoint ref immediately so background/unload saves
    // cannot miss a batch while React is still rendering its queued state update.
    const baseState = stateRef.current;
    const immediateResult = performClickBatch(baseState, clickCount);
    stateRef.current = immediateResult.state;
    if (immediateResult.unlockedItems?.length) {
      pendingCoreUnlockItemsRef.current = [
        ...new Set([...pendingCoreUnlockItemsRef.current, ...immediateResult.unlockedItems]),
      ];
    }

    setState((previous) => {
      // If another game-state update was queued ahead of this batch (for example a
      // simulation tick), rebase the clicks on that newer state instead of replacing it.
      if (previous === baseState) return immediateResult.state;
      const rebasedResult = performClickBatch(previous, clickCount);
      stateRef.current = rebasedResult.state;
      if (rebasedResult.unlockedItems?.length) {
        pendingCoreUnlockItemsRef.current = [
          ...new Set([...pendingCoreUnlockItemsRef.current, ...rebasedResult.unlockedItems]),
        ];
      }
      return rebasedResult.state;
    });

    // Enqueue replayable core click batch (intent args ONLY — zero client cashDelta).
    try {
      const clickState = stateRef.current;
      const clickCtxVer = clickState.causalEngine?.contextVersion ?? 0;
      const clickTs = getWorldTimeSnapshot(clickState.worldTime).calendarTimestamp;
      const commandId = generateCausalUuidV4();
      const envelope = buildDomainCommandEnvelope({
        commandId,
        actionId: 'core_click_batch',
        moduleId: 'bv.core',
        actorId: 'player',
        idempotencyKey: `core-click:${commandId}`,
        contextVersion: clickCtxVer,
        txSequence: clickCtxVer,
        createdAt: clickTs,
        args: { clickCount },
      });
      const enq = enqueueDomainCommandEnvelope(loadCausalSyncOutbox(), envelope);
      if (enq.ok && !enq.duplicate && enq.entry) {
        saveCausalSyncOutbox(enq.outbox);
        void getUnifiedLeaderboardController().enqueueDomainCommand(enq.entry);
      }
    } catch {
      // Non-fatal: click state is already committed locally.
    }

    // Audio is intentionally outside the React updater so Strict Mode cannot replay it.
    if (baseState.settings.soundEnabled) {
      if (baseState.settings.sovereignAudioEnabled) {
        getSovereignAudio().playTileNav(587.33);
      } else {
        gameAudio.playClick(true);
      }
    }
  }, [takePendingCoreClicks]);
  const rivalLeagueRef = useRef(rivalLeague);
  rivalLeagueRef.current = rivalLeague;
  const saveCurrentGameToStorage = useCallback(
    (currentState: GameState) =>
      saveGameToStorage(currentState, getBrowserSaveStorage(), rivalLeagueRef.current),
    []
  );

  const hasCompanyOwnership = hasPlayerCompanyOwnership(state);

  useEffect(() => {
    if (activeTab === 'workforce' && !hasCompanyOwnership) setActiveTab('dashboard');
  }, [activeTab, hasCompanyOwnership]);
  const notifSeqRef = useRef(0);
  const fxSeqRef = useRef(0);
  const seenCelebrationIdsRef = useRef(new Set<string>());
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fxBaselineReadyRef = useRef(false);
  const prevSectorUnlockedRef = useRef<Partial<Record<SectorId, boolean>>>({});
  const prevCompletedResearchRef = useRef<string[]>(state.research.completedResearch);
  const prevClaimedMilestonesRef = useRef<string[]>(state.claimedMilestones);
  const prevAchievementsRef = useRef<string[]>(state.achievements);

  useEffect(() => {
    const syncDocumentVisibility = () => setDocumentVisible(!document.hidden);
    document.addEventListener('visibilitychange', syncDocumentVisibility);
    syncDocumentVisibility();
    return () => document.removeEventListener('visibilitychange', syncDocumentVisibility);
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown, { capture: true });
  }, []);

  useEffect(() => {
    getSovereignAudio().setEnabled(
      state.settings.soundEnabled && state.settings.sovereignAudioEnabled
    );
  }, [state.settings.soundEnabled, state.settings.sovereignAudioEnabled]);

  const playFxCue = useCallback((cue: FxAudioCue, soundEnabled: boolean) => {
    if (!soundEnabled) return;
    if (stateRef.current.settings.sovereignAudioEnabled) {
      const audio = getSovereignAudio();
      if (cue === 'purchase') audio.playTileNav(587.33);
      else if (cue === 'upgrade') audio.playTileNav(659.25);
      else if (cue === 'sell' || cue === 'unlock' || cue === 'milestone' || cue === 'ascend') {
        audio.playSovereignLock();
      } else if (cue === 'error') {
        gameAudio.playError(true);
      }
      return;
    }
    if (cue === 'purchase') gameAudio.playPurchase(soundEnabled);
    else if (cue === 'sell') gameAudio.playSell(soundEnabled);
    else if (cue === 'upgrade') gameAudio.playUpgrade(soundEnabled);
    else if (cue === 'unlock') gameAudio.playUnlock(soundEnabled);
    else if (cue === 'milestone') gameAudio.playMilestone(soundEnabled);
    else if (cue === 'ascend') gameAudio.playAscend(soundEnabled);
    else if (cue === 'error') gameAudio.playError(soundEnabled);
  }, []);

  const triggerFx = useCallback(
    (opts: {
      text?: string;
      subText?: string;
      tone?: FxCalloutEvent['tone'];
      intensity?: FxIntensity;
      audio?: FxAudioCue;
      point?: { x: number; y: number };
      pulseCash?: boolean;
      aura?: boolean;
      skipCallout?: boolean;
    }) => {
      const settings = stateRef.current.settings;
      const intensity = opts.intensity ?? 'subtle';
      const tone = opts.tone ?? 'gold';
      if (opts.audio && opts.audio !== 'none') {
        playFxCue(opts.audio, settings.soundEnabled);
      }

      if (typeof window === 'undefined') return;
      const rawPoint =
        opts.point ??
        (lastPointerRef.current.x > 0 || lastPointerRef.current.y > 0
          ? lastPointerRef.current
          : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.42 });
      const pt = clampViewportPoint(rawPoint.x, rawPoint.y, window.innerWidth, window.innerHeight);

      const osReducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      );
      const allowFxMotion = !settings.performanceMode && !osReducedMotion;

      if (allowFxMotion && !opts.skipCallout && opts.text) {
        const id = `fx-${Date.now()}-${++fxSeqRef.current}`;
        const callout: FxCalloutEvent = {
          id,
          text: opts.text,
          subText: opts.subText,
          x: pt.x,
          y: pt.y - 12,
          tone,
          intensity,
        };
        setFxCallouts((prev) => [...prev.slice(-5), callout]);
        window.setTimeout(() => {
          setFxCallouts((prev) => prev.filter((c) => c.id !== id));
        }, 1200);
      }
    },
    [playFxCue]
  );

  const showCelebration = useCallback((
    event: Omit<FxCelebrationEvent, 'id'>,
    eventId?: string
  ) => {
    const id = eventId ?? `cel-${Date.now()}-${++fxSeqRef.current}`;
    if (seenCelebrationIdsRef.current.has(id)) return;
    seenCelebrationIdsRef.current.add(id);
    setFxCelebrationQueue((previous) =>
      appendUniqueQueueItem(previous, { ...event, id })
    );
  }, []);

  const dismissCelebration = useCallback(() => {
    setFxCelebrationQueue((previous) => removeQueueHead(previous));
  }, []);

  const activeCelebration = fxCelebrationQueue[0] ?? null;
  const blockingOverlayOpen = Boolean(
    managedBlockingOverlayOpen ||
    offlineReport ||
    pendingTransaction ||
    chronoModalOpen ||
    commandOpen ||
    notificationsOpen ||
    helpOpen ||
    tourOpen ||
    mobileMenuOpen
  );

  useEffect(() => {
    if (!activeCelebration || mode !== 'playing' || blockingOverlayOpen || !documentVisible) return;
    const activeId = activeCelebration.id;
    const timer = window.setTimeout(() => {
      setFxCelebrationQueue((previous) =>
        previous[0]?.id === activeId ? removeQueueHead(previous) : previous
      );
    }, 4300);
    return () => window.clearTimeout(timer);
  }, [activeCelebration?.id, mode, blockingOverlayOpen, documentVisible]);

  const handleNavigateTab = useCallback((requestedTab: NavTab) => {
    if (isEmploymentOnboardingGateLocked(stateRef.current)) {
      setMode('employment_gate');
      return;
    }
    if (requestedTab !== 'shop') setShopContext(null);
    if (requestedTab !== 'gifts') setFocusedGiftId(null);
    if (requestedTab !== 'inbox') setFocusedMessageId(null);
    if (requestedTab !== 'npc-contacts') setFocusedNpcId(null);
    setOperationsFocusRequest(null);
    setOperationsFocusSectionRequest(null);
    setEmpireFocusBusinessRequest(null);
    const tab = resolveAccessibleNavigationRoute({ tab: requestedTab }, hasCompanyOwnership).tab;
    setActiveTab(tab);
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    if (tab === 'empire') setEmpireSector('food');
    if (tab === 'research') setActiveResearchBranch('core');
    if (tab === 'organization') setOrganizationSection('overview');
    if (tab === 'profile') setProfileSection('overview');
    if (tab === 'workforce') setWorkforceSection('overview');
    if (tab === 'asset-empire') setAssetEmpirePage('overview');
    if (tab === 'leaderboard') setLeaderboardSection('company');
  }, [hasCompanyOwnership]);

  useEffect(() => {
    setWorldEvidenceOpen(false);
  }, [activeTab]);

  const handleOpenContextualShop = useCallback((entry: ContextualShopEntry) => {
    setShopContext({
      offerId: entry.offerId,
      categoryId: entry.categoryId,
      ...(entry.targetType ? { targetType: entry.targetType } : {}),
      ...(entry.targetId ? { targetId: entry.targetId } : {}),
      returnTo: activeTab,
    });
    handleNavigateTab('shop');
  }, [activeTab, handleNavigateTab]);

  useEffect(() => {
    if (hasCompanyOwnership) return;
    if (activeTab === 'organization') {
      setActiveTab('profile');
      setProfileSection('overview');
    } else if (activeTab === 'workforce') setActiveTab('dashboard');
  }, [hasCompanyOwnership, activeTab]);

  const applyNotificationHistoryUpdate = useCallback(
    (updater: (prev: readonly NotificationItem[]) => NotificationItem[], persistNow = false) => {
      const next = updater(notificationsRef.current);
      notificationsRef.current = next;
      const nextState: GameState = {
        ...stateRef.current,
        notificationHistory: next,
      };
      stateRef.current = nextState;
      setNotifications(next);
      setState((prev) => ({
        ...prev,
        notificationHistory: next,
      }));
      if (persistNow) {
        const res = saveCurrentGameToStorage(nextState);
        if (res.ok) setLastSavedAt(res.savedAt);
      }
    },
    [saveCurrentGameToStorage]
  );

  const notify = useCallback(
    (
      message: string,
      options?: {
        tone?: NotificationTone;
        category?: NotificationCategory;
        actionLabel?: string;
        targetTab?: NavTab;
        id?: string;
        showToast?: boolean;
      }
    ) => {
      const tone = options?.tone ?? 'info';
      const category = options?.category ?? inferNotificationCategory(message);
      const id = options?.id ?? `notif-${Date.now()}-${++notifSeqRef.current}`;
      applyNotificationHistoryUpdate((prev) =>
        appendNotification(prev, {
          id,
          message,
          category,
          tone,
          timestamp: Date.now(),
          read: false,
          actionLabel: options?.actionLabel,
          targetTab: options?.targetTab,
        })
      );

      if (options?.showToast === false) return;
      const actionConfig = options?.targetTab
        ? {
            label: options.actionLabel ?? 'View',
            onClick: () => handleNavigateTab(options.targetTab!),
          }
        : undefined;
      if (tone === 'error') {
        sonnerToast.error(message, { action: actionConfig, duration: 4200 });
      } else if (tone === 'warning') {
        sonnerToast.warning(message, { action: actionConfig, duration: 3800 });
      } else if (tone === 'success') {
        sonnerToast.success(message, { action: actionConfig, duration: 3200 });
      } else {
        sonnerToast(message, { action: actionConfig, duration: 3200 });
      }
    },
    [applyNotificationHistoryUpdate, handleNavigateTab]
  );

  useEffect(() => {
    const syncSaveAccess = () => {
      const next = getSaveStorageAccess();
      setSaveAccess(next);
      if (!next.isWriter) setMode('title');
    };
    const onSaveError = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      notify(
        'IndexedDB gagal menyimpan checkpoint. Salinan localStorage tetap dipertahankan; jangan hapus data browser. ' + (detail?.message ?? ''),
        { tone: 'error', category: 'system' }
      );
    };
    window.addEventListener('bv:save-access-changed', syncSaveAccess);
    window.addEventListener('bv:indexeddb-save-error', onSaveError);
    syncSaveAccess();
    return () => {
      window.removeEventListener('bv:save-access-changed', syncSaveAccess);
      window.removeEventListener('bv:indexeddb-save-error', onSaveError);
    };
  }, [notify]);

  /**
   * Commit a durable checkpoint before returning control to the UI.
   * Critical changes must not wait for the five-second background autosave window.
   */
  const persistStateCheckpoint = useCallback((
    nextState: GameState,
    failureMessage = 'Could not write the latest empire checkpoint to local storage'
  ): boolean => {
    const pendingClicks = takePendingCoreClicks();
    let checkpointSource = nextState;
    if (pendingClicks > 0) {
      const clickResult = performClickBatch(checkpointSource, pendingClicks);
      checkpointSource = clickResult.state;
      if (clickResult.unlockedItems?.length) {
        pendingCoreUnlockItemsRef.current = [
          ...new Set([...pendingCoreUnlockItemsRef.current, ...clickResult.unlockedItems]),
        ];
      }
    }
    const now = Date.now();
    const checkpoint: GameState = {
      ...checkpointSource,
      lastSavedTimestamp: now,
      highestTimestampSeen: Math.max(checkpointSource.highestTimestampSeen, now),
    };
    stateRef.current = checkpoint;
    setState(checkpoint);
    const result = saveCurrentGameToStorage(checkpoint);
    if (result.ok) {
      saveFailureNotifiedRef.current = false;
      setLastSavedAt(result.savedAt);
    } else {
      notify(failureMessage, { tone: 'error', category: 'system' });
    }
    return result.ok;
  }, [notify, takePendingCoreClicks, saveCurrentGameToStorage]);

  const bootPersistDoneRef = useRef(false);
  useEffect(() => {
    if (bootPersistDoneRef.current) return;
    if (bootOffline.persistOnMount || initialLoad.recoveredFromBackup) {
      bootPersistDoneRef.current = true;
      persistStateCheckpoint(bootOffline.state, 'Recovered progress could not be written to the primary local save');
    } else {
      bootPersistDoneRef.current = true;
    }
  }, [bootOffline, initialLoad.recoveredFromBackup, persistStateCheckpoint]);

  useEffect(() => {
    if (bootOffline.silentToast) {
      notify(bootOffline.silentToast, { category: 'system', tone: 'info' });
    } else if (initialLoad.recoveredFromBackup) {
      notify('Recovered empire safely from backup snapshot', { category: 'system', tone: 'warning' });
    } else if (initialLoad.corrupted) {
      notify('Previous save data was unreadable — started a clean empire', {
        category: 'system',
        tone: 'error',
      });
    }
  }, [bootOffline.silentToast, initialLoad.recoveredFromBackup, initialLoad.corrupted, notify]);

  useEffect(() => {
    const storageManager = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    if (!storageManager?.persist) return;
    try {
      void storageManager.persist().catch(() => false);
    } catch {
      // Persistent-storage requests are best-effort and must never block game startup.
    }
  }, []);

  // Keep open tabs on the same latest local save. This is same-origin synchronization,
  // independent of network connectivity; it does not imply cross-device cloud storage.
  useEffect(() => {
    const onExternalSave = (event: StorageEvent) => {
      if (event.key !== PRIMARY_SAVE_KEY || !event.newValue) return;
      const bundle = parseEnvelopeBundle(event.newValue);
      if (!bundle) return;

      const incoming = bundle.state;
      const current = stateRef.current;
      if (incoming.lastSavedTimestamp <= current.lastSavedTimestamp) return;

      stateRef.current = incoming;
      const incomingNotifications = incoming.notificationHistory ?? [];
      notificationsRef.current = incomingNotifications;
      setNotifications(incomingNotifications);
      setState(incoming);
      setLastSavedAt(incoming.lastSavedTimestamp);
      if (bundle.rivalLeague) {
        rivalLeagueRef.current = bundle.rivalLeague;
        setRivalLeague(bundle.rivalLeague);
      }
      if (!document.hidden) {
        notify('Empire progress synchronized from another open tab', {
          category: 'system',
          tone: 'info',
        });
      }
    };

    window.addEventListener('storage', onExternalSave);
    return () => window.removeEventListener('storage', onExternalSave);
  }, [notify]);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const onScroll = () => setScrolledDown(el.scrollTop > 360);
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [mode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktopViewport(event.matches);
    setIsDesktopViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const el = mainScrollRef.current;
    if (el) {
      el.scrollTop = 0;
    }
    setScrolledDown(false);
  }, [activeTab]);

  useEffect(() => {
    document.body.dataset.state = mode;
  }, [mode]);

  // Safety invariant: never permit active primary gameplay while the mandatory offer is pending.
  useEffect(() => {
    if (mode === 'playing' && employmentGateLocked) {
      setMode('employment_gate');
    }
  }, [mode, employmentGateLocked]);

  // Keep navigable state addressable by URL and restore it through browser Back/Forward.
  useEffect(() => {
    if (mode !== 'playing') return;

    // Canonicalize inaccessible direct links without adding a new history entry.
    const addressedRoute = parseNavigationHash(window.location.hash);
    if (addressedRoute) {
      const accessibleRoute = resolveAccessibleNavigationRoute(addressedRoute, hasCompanyOwnership);
      if (accessibleRoute.tab !== addressedRoute.tab) {
        const safeHash = createNavigationHash(accessibleRoute);
        window.history.replaceState(
          window.history.state,
          '',
          window.location.pathname + window.location.search + safeHash
        );
      }
    }

    const nextHash = createNavigationHash({
      tab: activeTab,
      sectorId: activeTab === 'empire' && empireSectorRouteActive ? empireSector : undefined,
      businessId: activeTab === 'empire' && empireSectorRouteActive ? empireFocusBusinessRequest?.businessId : undefined,
      chainId: activeTab === 'operations' ? operationsFocusRequest?.chainId : undefined,
      researchBranchId: activeTab === 'research' && researchBranchRouteActive ? activeResearchBranch : undefined,
      organizationSection: activeTab === 'organization' ? organizationSection : undefined,
      profileSection: activeTab === 'profile' ? profileSection : undefined,
      infrastructureSection: activeTab === 'infrastructure' && infrastructureSection ? infrastructureSection : undefined,
      workforceSection: activeTab === 'workforce' ? workforceSection : undefined,
      assetEmpireSection: activeTab === 'asset-empire' ? assetEmpirePage : undefined,
      leaderboardSection: activeTab === 'leaderboard' ? leaderboardSection : undefined,
      giftId: activeTab === 'gifts' && focusedGiftId ? focusedGiftId : undefined,
      messageId: activeTab === 'inbox' && focusedMessageId ? focusedMessageId : undefined,
      npcId: activeTab === 'npc-contacts' && focusedNpcId ? focusedNpcId : undefined,
    });
    if (window.location.hash !== nextHash) {
      window.history.pushState(
        { beyondVigintillionRoute: true },
        '',
        window.location.pathname + window.location.search + nextHash
      );
    }
  }, [
    mode,
    activeTab,
    empireSector,
    activeResearchBranch,
    organizationSection,
    profileSection,
    infrastructureSection,
    workforceSection,
    assetEmpirePage,
    leaderboardSection,
    empireSectorRouteActive,
    researchBranchRouteActive,
    empireFocusBusinessRequest?.businessId,
    operationsFocusRequest?.chainId,
    focusedGiftId,
    focusedMessageId,
    focusedNpcId,
    hasCompanyOwnership,
  ]);

  useEffect(() => {
    const restoreRouteFromLocation = () => {
      if (isEmploymentOnboardingGateLocked(stateRef.current)) {
        if (window.location.hash !== '#/employment-onboarding') {
          window.history.replaceState(
            window.history.state,
            '',
            window.location.pathname + window.location.search + '#/employment-onboarding'
          );
        }
        setMode('employment_gate');
        return;
      }
      const route = parseNavigationHash(window.location.hash);
      if (!route) return;
      const hasCompany = Object.values(stateRef.current.businesses)
        .some((business) => business.owned > 0);
      const accessibleRoute = resolveAccessibleNavigationRoute(route, hasCompany);

      if (accessibleRoute.tab !== route.tab) {
        const safeHash = createNavigationHash(accessibleRoute);
        window.history.replaceState(
          window.history.state,
          '',
          window.location.pathname + window.location.search + safeHash
        );
      }

      setActiveTab(accessibleRoute.tab);
      setEmpireSectorRouteActive(Boolean(accessibleRoute.sectorId));
      setResearchBranchRouteActive(Boolean(accessibleRoute.researchBranchId));
      setFocusedGiftId(accessibleRoute.tab === 'gifts' ? (accessibleRoute.giftId ?? null) : null);
      setFocusedMessageId(accessibleRoute.tab === 'inbox' ? (accessibleRoute.messageId ?? null) : null);
      setFocusedNpcId(accessibleRoute.tab === 'npc-contacts' ? (accessibleRoute.npcId ?? null) : null);
      setOperationsFocusRequest(
        accessibleRoute.tab === 'operations' && accessibleRoute.chainId
          ? { chainId: accessibleRoute.chainId as SupplyChainId, requestId: Date.now() }
          : null
      );
      setEmpireFocusBusinessRequest(
        accessibleRoute.tab === 'empire' && accessibleRoute.businessId
          ? { businessId: accessibleRoute.businessId, requestId: Date.now() }
          : null
      );
      if (accessibleRoute.tab === 'empire') setEmpireSector(accessibleRoute.sectorId ?? 'food');
      if (accessibleRoute.tab === 'research') setActiveResearchBranch(accessibleRoute.researchBranchId ?? 'core');
      if (accessibleRoute.tab === 'organization') setOrganizationSection(accessibleRoute.organizationSection ?? 'overview');
      if (accessibleRoute.tab === 'profile') setProfileSection(accessibleRoute.profileSection ?? 'overview');
      if (accessibleRoute.tab === 'infrastructure') setInfrastructureSection(accessibleRoute.infrastructureSection ?? null);
      if (accessibleRoute.tab === 'workforce') setWorkforceSection(accessibleRoute.workforceSection ?? 'overview');
      if (accessibleRoute.tab === 'asset-empire') setAssetEmpirePage(accessibleRoute.assetEmpireSection ?? 'overview');
      if (accessibleRoute.tab === 'leaderboard') setLeaderboardSection(accessibleRoute.leaderboardSection ?? 'company');
      setOperationsFocusSectionRequest(null);
    };
    window.addEventListener('popstate', restoreRouteFromLocation);
    window.addEventListener('hashchange', restoreRouteFromLocation);
    return () => {
      window.removeEventListener('popstate', restoreRouteFromLocation);
      window.removeEventListener('hashchange', restoreRouteFromLocation);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const chromeColor = getThemeChromeColor(effectiveTheme);

    root.classList.add('dark');
    root.classList.remove('theme-charcoal', 'theme-light', 'theme-porcelain');
    root.dataset.theme = effectiveTheme;
    root.style.colorScheme = 'dark';

    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', chromeColor);
    document.querySelector('meta[name="msapplication-TileColor"]')?.setAttribute('content', chromeColor);
    document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute(
      'content',
      'black-translucent'
    );
  }, [effectiveTheme]);

  useEffect(() => {
    const syncHighContrast = () => {
      try {
        const enabled = window.localStorage.getItem('bv_high_contrast_v1') === '1';
        document.documentElement.classList.toggle('theme-high-contrast', enabled);
      } catch {
        // Ignore storage errors in restricted browsing contexts.
      }
    };
    syncHighContrast();
    window.addEventListener('bv:high-contrast-changed', syncHighContrast);
    window.addEventListener('storage', syncHighContrast);
    return () => {
      window.removeEventListener('bv:high-contrast-changed', syncHighContrast);
      window.removeEventListener('storage', syncHighContrast);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'playing') return;
    lastTickAtRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const elapsed = Math.max(0, (now - lastTickAtRef.current) / 1000);
      lastTickAtRef.current = now;
      if (document.hidden || elapsed <= 0) return;

      setState((prev) => {
        const nowMs = Date.now();
        const reconciled = reconcileChronoOverclockExpiry(prev, nowMs);
        let next = reconciled.state;
        const activeOverclock = getActiveChronoOverclock(next, nowMs);
        const speedMultiplier = activeOverclock ? activeOverclock.speedMultiplier : 1;
        let remaining = elapsed * speedMultiplier;
        while (remaining > 0) {
          const step = Math.min(2, remaining);
          next = advanceTick(next, step);
          remaining -= step;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [mode]);

  const activeOverclockExpiryMs = state.chrono?.overclock?.active ? state.chrono.overclock.expiresAtRealMs : 0;
  useEffect(() => {
    if (mode !== 'playing' || !activeOverclockExpiryMs) return;
    const delayMs = Math.max(50, activeOverclockExpiryMs - Date.now() + 50);
    const id = window.setTimeout(() => {
      const result = reconcileChronoOverclockExpiry(stateRef.current, Date.now());
      if (result.expired) {
        persistStateCheckpoint(result.state);
        notify(`${result.expiredLabel ?? 'Chrono Overclock'} completed. Simulation returned to 1.0× speed.`, {
          tone: 'info',
          category: 'system',
        });
      }
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [mode, activeOverclockExpiryMs, notify, persistStateCheckpoint]);

  // Treat background time as offline progression instead of dropping throttled timer intervals.
  // A hidden checkpoint is persisted once; background autosaves are skipped so elapsed time remains recoverable.
  useEffect(() => {
    if (mode !== 'playing') return;

    const persistBackgroundCheckpoint = () => {
      if (wasBackgroundedRef.current) return;
      wasBackgroundedRef.current = true;
      lastTickAtRef.current = performance.now();
      const now = Date.now();
      const current = stateRef.current;
      const pendingClicks = takePendingCoreClicks();
      const clickResult = pendingClicks > 0 ? performClickBatch(current, pendingClicks) : null;
      const latest = clickResult?.state ?? current;
      if (clickResult?.unlockedItems?.length) {
        pendingCoreUnlockItemsRef.current = [
          ...new Set([...pendingCoreUnlockItemsRef.current, ...clickResult.unlockedItems]),
        ];
      }
      const checkpoint: GameState = {
        ...latest,
        lastSavedTimestamp: now,
        highestTimestampSeen: Math.max(latest.highestTimestampSeen, now),
      };
      stateRef.current = checkpoint;
      setState(checkpoint);
      const saved = saveCurrentGameToStorage(checkpoint);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
      } else if (!saveFailureNotifiedRef.current) {
        saveFailureNotifiedRef.current = true;
        notify('Background checkpoint could not be saved. Retry Save before closing the game.', {
          tone: 'error',
          category: 'system',
        });
      }
    };

    const reconcileAfterResume = () => {
      if (document.hidden || !wasBackgroundedRef.current) return;
      wasBackgroundedRef.current = false;
      lastTickAtRef.current = performance.now();
      const now = Date.now();
      const current = stateRef.current;
      const report = calculateOfflineProgress(current, now);
      let next: GameState;
      if (report) {
        next = claimOfflineProgress(current, report, now);
      } else {
        const elapsed = current.lastSavedTimestamp > 0
          ? Math.max(0, (now - current.lastSavedTimestamp) / 1000)
          : 0;
        next = current;
        if (elapsed > 0 && elapsed < 15) {
          let remaining = elapsed;
          while (remaining > 0) {
            const step = Math.min(2, remaining);
            next = advanceTick(next, step);
            remaining -= step;
          }
        }
        next = {
          ...next,
          lastSavedTimestamp: now,
          highestTimestampSeen: Math.max(next.highestTimestampSeen, now),
        };
      }

      stateRef.current = next;
      setState(next);
      const saved = saveCurrentGameToStorage(next);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
      } else if (!saveFailureNotifiedRef.current) {
        saveFailureNotifiedRef.current = true;
        notify('Resume progress could not be saved. Retry Save before leaving the game.', {
          tone: 'error',
          category: 'system',
        });
      }

      if (report?.clockRollbackDetected) {
        notify('System clock changed; save time was safely reset');
      } else if (report && next.settings.showOfflineReport) {
        setOfflineReport((currentReport) => currentReport ?? report);
      } else if (report && report.totalEarned.m !== 0) {
        notify(report.isLoss
          ? `Offline operating loss: ${formatMoney(report.totalEarned, next.settings)}`
          : `Offline earnings credited: +${formatMoney(report.totalEarned, next.settings)}`);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        persistBackgroundCheckpoint();
      } else {
        reconcileAfterResume();
      }
    };

    // Some mobile browsers restore a PWA without a new visibilitychange event.
    // Resume hooks share one idempotent reconciliation path to avoid double crediting.
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', reconcileAfterResume);
    window.addEventListener('pageshow', reconcileAfterResume);
    window.addEventListener('pagehide', persistBackgroundCheckpoint);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', reconcileAfterResume);
      window.removeEventListener('pageshow', reconcileAfterResume);
      window.removeEventListener('pagehide', persistBackgroundCheckpoint);
    };
  }, [mode, notify, takePendingCoreClicks, saveCurrentGameToStorage]);

  // Automatic Sync Coordinator: initialized once at app lifecycle level (never gated on LeaderboardView).
  useEffect(() => {
    const controller = getUnifiedLeaderboardController();
    let cancelled = false;
    let unsubscribeAuth: (() => void) | null = null;

    const applySessionUser = async (rawUserId: string | null) => {
      const normalizedUserId = normalizeProfileOwnerUserId(rawUserId);
      activeAuthUserIdRef.current = normalizedUserId;
      if (!cancelled) {
        setActiveAuthUserId(normalizedUserId);
      }
      await controller.setAuthSession(
        normalizedUserId ? { userId: normalizedUserId } : null
      );
    };

    const bootstrapCoordinator = async () => {
      if (isSupabaseConfigured()) {
        try {
          const session = await getCurrentSession();
          if (!cancelled) {
            await applySessionUser(session?.user?.id ?? null);
          }
        } catch {
          if (!cancelled) {
            await applySessionUser(null);
          }
        }
        if (!cancelled) {
          try {
            unsubscribeAuth = subscribeToAuthChanges((_event, nextSession) => {
              void applySessionUser(nextSession?.user?.id ?? null);
            });
          } catch {
            // Offline/unconfigured auth never interrupts local leaderboard operation.
          }
        }
      }
      if (!cancelled) {
        await controller.start();
      }
    };

    void bootstrapCoordinator();
    return () => {
      cancelled = true;
      unsubscribeAuth?.();
    };
  }, []);

  // Automatic owner-isolated profile sync & safe cross-device hydration on auth recovery / reconnect.
  useEffect(() => {
    const owner = normalizeProfileOwnerUserId(activeAuthUserId);
    if (!owner || !isSupabaseConfigured()) return;
    let cancelled = false;

    const runProfileSyncCycle = async () => {
      if (cancelled || activeAuthUserIdRef.current !== owner) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const store = await getLeaderboardStoreBackend();
        if (cancelled || activeAuthUserIdRef.current !== owner || store.mode !== 'indexeddb') return;
        const transport = createSupabasePlayerProfileSyncTransport();
        const coordinator = createPlayerProfileSyncCoordinator({
          store,
          syncTransport: transport,
          avatarTransport: transport,
        });

        const flushResult = await coordinator.flushForOwner({
          ownerUserId: owner,
          getCurrentOwnerUserId: () => activeAuthUserIdRef.current,
          initialLastSyncedRevision: stateRef.current.playerProfile?.lastSyncedRevision ?? 0,
        });
        if (cancelled || activeAuthUserIdRef.current !== owner) return;

        if (
          flushResult.status === 'synced' &&
          flushResult.lastSyncedRevision !== null &&
          flushResult.ackedProfileVersion !== null
        ) {
          const current = stateRef.current;
          if (current.playerProfile) {
            const syncedProfile = markProfileSyncedAfterAck(
              current.playerProfile,
              flushResult.lastSyncedRevision,
              flushResult.ackedProfileVersion,
              Date.now()
            );
            persistStateCheckpoint(
              { ...current, playerProfile: syncedProfile },
              'Profile sync state could not be saved locally.'
            );
          }
        }

        // Only hydrate remote profile when local profile has no pending/conflicted edits.
        if (flushResult.status === 'idle' || flushResult.status === 'synced') {
          const current = stateRef.current;
          const localProfile = current.playerProfile;
          if (!localProfile) return;
          const hasCompany = Object.values(current.businesses).some((b) => b.owned > 0);
          const hydrated = await coordinator.hydrateForOwner({
            ownerUserId: owner,
            getCurrentOwnerUserId: () => activeAuthUserIdRef.current,
            localProfile,
            hasCompanyOwnership: hasCompany,
          });
          if (
            !cancelled &&
            activeAuthUserIdRef.current === owner &&
            hydrated.status === 'hydrated' &&
            hydrated.remoteRecord
          ) {
            const latest = stateRef.current;
            if (!latest.playerProfile) return;
            const merged = mergeRemoteProfileFields(latest.playerProfile, hydrated.remoteRecord, {
              hasCompanyOwnership: Object.values(latest.businesses).some((b) => b.owned > 0),
              hydratedAvatarRef: hydrated.hydratedAvatarRef,
            });
            if (merged.applied) {
              persistStateCheckpoint(
                { ...latest, playerProfile: merged.profile },
                'Remote profile could not be saved locally.'
              );
            }
          }
        }
      } catch {
        // Offline-first: profile sync failures never interrupt local gameplay.
      }
    };

    void runProfileSyncCycle();
    window.addEventListener('online', runProfileSyncCycle);
    return () => {
      cancelled = true;
      window.removeEventListener('online', runProfileSyncCycle);
    };
  }, [activeAuthUserId, persistStateCheckpoint]);

  useEffect(() => {
    if (mode !== 'playing' || offlineReport !== null) return;
    const synchronizeRivals = () => {
      const now = Date.now();
      const previous = rivalLeagueRef.current;
      const highestSeen = previous.highestTimestampSeen ?? previous.lastUpdatedAt;
      if (now < highestSeen - 5000) {
        return;
      }
      const currentState = stateRef.current;
      const maxCatchUpSeconds = Math.max(
        3600,
        Math.min(72 * 3600, (currentState.settings.maxOfflineHours || 24) * 3600)
      );
      const elapsedSeconds = Math.min(
        maxCatchUpSeconds,
        Math.max(0, (now - previous.lastUpdatedAt) / 1000)
      );
      if (elapsedSeconds <= 0) return;

      const currentEconomy = computeEconomy(currentState);
      const playerScore = getPlayerEmpireScore(currentState, currentEconomy).total;
      const competitiveMetrics = {
        sectors: currentEconomy.activeSectorCount,
        companies: currentEconomy.totalUnitsOwned,
        serviceFacilities: Object.values(currentState.essentialServices.facilities).reduce((sum, facility) => sum + Math.max(0, facility.facilities), 0),
        researchCompleted: currentState.research.completedResearch.length,
        prestigeCount: currentState.prestigeCount,
      };
      const advanced = advanceRivalLeague(previous, elapsedSeconds, playerScore, maxCatchUpSeconds, competitiveMetrics);
      const nextBase: LocalRivalLeagueState = {
        ...advanced,
        lastUpdatedAt: Math.max(previous.lastUpdatedAt, now),
        highestTimestampSeen: Math.max(highestSeen, now),
      };
      const next = captureLeaderboardHistoryIfDue(
        currentState,
        currentEconomy,
        nextBase,
        now
      );
      rivalLeagueRef.current = next;
      setRivalLeague(next);
      if (currentState.settings.autoSaveEnabled) {
        saveLocalRivalLeague(next);
        void getUnifiedLeaderboardController().recordLocalProjection(
          currentState,
          currentEconomy,
          next,
          { capturedAt: now }
        );
      }

      // Advance autonomous living civilization causality without mutating player balances.
      const civResult = advanceCivilizationCausality(currentState, previous, next, causalRegistry);
      let nextCivState = civResult.state;
      let civChanged =
        civResult.processedEvents.length > 0 ||
        civResult.reactions.length > 0 ||
        nextCivState.causalEngine !== currentState.causalEngine;
      if ((nextCivState.causalEngine?.deadLetters?.length ?? 0) > 0) {
        const retried = retryDeadLetterEvents(nextCivState, causalRegistry);
        if (retried.recovered > 0) {
          nextCivState = retried.state;
          civChanged = true;
        }
      }
      if (civChanged) {
        stateRef.current = nextCivState;
        setState(nextCivState);
      }
    };

    synchronizeRivals();
    const intervalId = window.setInterval(synchronizeRivals, 5000);
    return () => window.clearInterval(intervalId);
  }, [mode, offlineReport]);

  useEffect(() => {
    if (mode !== 'playing' || !state.settings.autoSaveEnabled) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const current = stateRef.current;
      const pendingClicks = takePendingCoreClicks();
      const clickResult = pendingClicks > 0 ? performClickBatch(current, pendingClicks) : null;
      const latest = clickResult?.state ?? current;
      if (clickResult?.unlockedItems?.length) {
        pendingCoreUnlockItemsRef.current = [
          ...new Set([...pendingCoreUnlockItemsRef.current, ...clickResult.unlockedItems]),
        ];
      }
      const now = Date.now();
      const checkpoint: GameState = {
        ...latest,
        lastSavedTimestamp: now,
        highestTimestampSeen: Math.max(latest.highestTimestampSeen, now),
      };
      stateRef.current = checkpoint;
      setState(checkpoint);
      const res = saveCurrentGameToStorage(checkpoint);
      if (res.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(res.savedAt);
      } else if (!saveFailureNotifiedRef.current) {
        saveFailureNotifiedRef.current = true;
        notify('Automatic save failed. Your latest progress is not yet safe on this device.', {
          tone: 'error',
          category: 'system',
        });
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [mode, state.settings.autoSaveEnabled, takePendingCoreClicks, notify, saveCurrentGameToStorage]);

  // Closing the app must still attempt a synchronous checkpoint when periodic Auto Save is disabled.
  useEffect(() => {
    if (mode !== 'playing') return;
    const onBeforeUnload = () => {
      // A hidden checkpoint was already persisted on visibilitychange; do not erase elapsed background time.
      if (document.hidden) return;
      const current = stateRef.current;
      const pendingClicks = takePendingCoreClicks();
      const clickResult = pendingClicks > 0 ? performClickBatch(current, pendingClicks) : null;
      const latest = clickResult?.state ?? current;
      if (clickResult?.unlockedItems?.length) {
        pendingCoreUnlockItemsRef.current = [
          ...new Set([...pendingCoreUnlockItemsRef.current, ...clickResult.unlockedItems]),
        ];
      }
      const now = Date.now();
      saveCurrentGameToStorage({
        ...latest,
        lastSavedTimestamp: now,
        highestTimestampSeen: Math.max(latest.highestTimestampSeen, now),
      });
      saveLocalRivalLeague(rivalLeagueRef.current);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [mode, takePendingCoreClicks, saveCurrentGameToStorage]);

  const handleCoreClick = useCallback(() => {
    if (isEmploymentOnboardingGateLocked(stateRef.current)) return;
    pendingCoreClickCountRef.current += 1;
    if (coreClickFlushTimerRef.current === null) {
      coreClickFlushTimerRef.current = window.setTimeout(flushCoreClickQueue, 32);
    }
  }, [flushCoreClickQueue]);

  useEffect(() => {
    if (mode !== 'playing') return;
    const anyOverlayOpen = Boolean(
      managedBlockingOverlayOpen ||
      offlineReport ||
      pendingTransaction ||
      commandOpen ||
      notificationsOpen ||
      helpOpen ||
      tourOpen ||
      mobileMenuOpen
    );
    const onKeyDown = (e: KeyboardEvent) => {
      if (managedBlockingOverlayOpen) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (isEditableTarget(e.target)) return;
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (anyOverlayOpen && !helpOpen) return;
        e.preventDefault();
        setHelpOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setPendingTransaction(null);
        setCommandOpen(false);
        setNotificationsOpen(false);
        setHelpOpen(false);
        setTourOpen(false);
        return;
      }
      if (anyOverlayOpen) return;
      if (e.code === 'Space' && activeTab === 'dashboard') {
        e.preventDefault();
        handleCoreClick();
      } else if (e.key >= '1' && e.key <= '9' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const idx = Number(e.key) - 1;
        const shortcutItems = getPlayerNavigationItems(hasCompanyOwnership, stateRef.current.career);
        if (shortcutItems[idx]) handleNavigateTab(shortcutItems[idx].id);
      } else if (e.key === '0' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        handleNavigateTab('settings');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    activeTab,
    offlineReport,
    pendingTransaction,
    commandOpen,
    notificationsOpen,
    helpOpen,
    tourOpen,
    mobileMenuOpen,
    managedBlockingOverlayOpen,
    handleCoreClick,
    handleNavigateTab,
    hasCompanyOwnership,
  ]);

  const economy = useMemo(() => computeEconomy(state), [state]);
  const contextualShopEntry = getContextualShopEntry(activeTab, state, empireSector);

  // Convert every progression delta into deterministic events before presenting any feedback.
  useEffect(() => {
    const currentUnlocked: Partial<Record<SectorId, boolean>> = {};
    for (const sector of SECTORS) {
      currentUnlocked[sector.id] = economy.sectors[sector.id].unlocked;
    }

    if (!fxBaselineReadyRef.current) {
      prevSectorUnlockedRef.current = currentUnlocked;
      prevCompletedResearchRef.current = state.research.completedResearch;
      prevClaimedMilestonesRef.current = state.claimedMilestones;
      prevAchievementsRef.current = state.achievements;
      fxBaselineReadyRef.current = true;
      return;
    }

    if (mode !== 'playing') {
      prevSectorUnlockedRef.current = currentUnlocked;
      prevCompletedResearchRef.current = state.research.completedResearch;
      prevClaimedMilestonesRef.current = state.claimedMilestones;
      prevAchievementsRef.current = state.achievements;
      return;
    }

    const unlockedSectors = diffUnlockedKeys(prevSectorUnlockedRef.current, currentUnlocked) as SectorId[];
    const completedResearch = diffAddedIds(prevCompletedResearchRef.current, state.research.completedResearch);
    const addedMilestones = diffAddedIds(prevClaimedMilestonesRef.current, state.claimedMilestones);
    const addedAchievements = diffAddedIds(prevAchievementsRef.current, state.achievements);

    // Advance all comparison baselines exactly once, before dispatching the complete delta.
    prevSectorUnlockedRef.current = currentUnlocked;
    prevCompletedResearchRef.current = state.research.completedResearch;
    prevClaimedMilestonesRef.current = state.claimedMilestones;
    prevAchievementsRef.current = state.achievements;

    const clickUnlockNotices = pendingCoreUnlockItemsRef.current;
    if (clickUnlockNotices.length > 0) {
      pendingCoreUnlockItemsRef.current = [];
      for (const message of clickUnlockNotices) {
        notify(message, {
          id: `core-unlock:${message}`,
          tone: 'success',
          showToast: false,
        });
      }
    }

    const events = collectProgressionEvents({
      unlockedSectors,
      completedResearch,
      addedAchievements,
      addedMilestones,
    });

    if (unlockedSectors.length > 0) {
      setNewlyUnlockedSectors((previous) => new Set([...previous, ...unlockedSectors]));
    }

    for (const event of events) {
      if (event.type === 'sector_unlocked') {
        const sector = SECTOR_MAP[event.entityId as SectorId];
        if (!sector) continue;
        notify(`Sector unlocked: ${sector.name}`, {
          id: event.id,
          category: 'milestone',
          tone: 'success',
          actionLabel: 'Open',
          targetTab: 'empire',
          showToast: false,
        });
        showCelebration({
          kicker: 'New Sector Unlocked',
          title: sector.name,
          subtitle: sector.description,
          tone: 'gold',
          intensity: 'legendary',
          actionLabel: 'Open Sector',
          targetTab: 'empire',
          targetSectorId: sector.id,
        }, event.id);
        continue;
      }

      if (event.type === 'research_completed') {
        const node = RESEARCH_NODES.find((item) => item.id === event.entityId);
        const title = node?.name ?? event.entityId;
        notify(`Research completed: ${title}`, {
          id: event.id,
          category: 'milestone',
          tone: 'success',
          actionLabel: 'View R&D',
          targetTab: 'research',
          showToast: false,
        });
        showCelebration({
          kicker: 'Research Completed',
          title: node?.name ?? 'Technology Breakthrough',
          subtitle: node?.effectSummary ?? 'Permanent multiplier applied across your empire.',
          tone: 'champagne',
          intensity: 'major',
          actionLabel: 'View R&D',
          targetTab: 'research',
        }, event.id);
        continue;
      }

      if (event.type === 'achievement_unlocked') {
        const achievement = ACHIEVEMENTS.find((item) => item.id === event.entityId);
        const title = achievement?.name ?? event.entityId;
        notify(`Achievement unlocked: ${title}`, {
          id: event.id,
          category: 'milestone',
          tone: 'success',
          actionLabel: 'View Log',
          targetTab: 'achievements',
          showToast: false,
        });
        showCelebration({
          kicker: 'Achievement Unlocked',
          title: achievement?.name ?? 'New Empire Achievement',
          subtitle: achievement?.description ?? 'Permanent achievement logged.',
          tone: 'gold',
          intensity: 'major',
          actionLabel: 'View Log',
          targetTab: 'achievements',
        }, event.id);
        continue;
      }

      const milestone = WEALTH_MILESTONES.find((item) => item.id === event.entityId);
      const title = milestone?.name ?? event.entityId;
      notify(`Wealth milestone reached: ${title}`, {
        id: event.id,
        category: 'milestone',
        tone: 'success',
        actionLabel: 'View Log',
        targetTab: 'achievements',
        showToast: false,
      });
      showCelebration({
        kicker: 'Wealth Milestone Reached',
        title: milestone?.name ?? 'New Wealth Horizon',
        subtitle: milestone?.description ?? 'New wealth horizon recorded.',
        tone: 'gold',
        intensity: 'major',
        actionLabel: 'View Log',
        targetTab: 'achievements',
      }, event.id);
    }

    // One representative FX cue per state transition avoids stacking identical particle bursts.
    const firstEvent = events[0];
    if (firstEvent) {
      const isSector = firstEvent.type === 'sector_unlocked';
      const isResearch = firstEvent.type === 'research_completed';
      triggerFx({
        text: isSector ? 'SECTOR UNLOCKED' : isResearch ? 'RESEARCH COMPLETE' : 'PROGRESSION UNLOCKED',
        tone: 'champagne',
        intensity: isSector ? 'legendary' : 'major',
        audio: isSector ? 'unlock' : 'milestone',
        point: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.28 },
        aura: true,
        pulseCash: false,
        skipCallout: true,
      });
    }
  }, [
    mode,
    economy.sectors,
    state.research.completedResearch,
    state.claimedMilestones,
    state.achievements,
    triggerFx,
    showCelebration,
    notify,
  ]);

  const enqueueReplayableAction = useCallback((
    nextState: GameState,
    params: {
      actionId: string;
      moduleId?: string;
      args?: Record<string, unknown>;
      commandId?: string;
      idempotencyKey?: string;
      timestamp?: number;
    }
  ) => {
    try {
      const ctxVer = nextState.causalEngine?.contextVersion ?? 0;
      const commandId = params.commandId ?? generateCausalUuidV4();
      const timestamp = params.timestamp ?? getWorldTimeSnapshot(nextState.worldTime).calendarTimestamp;
      const idempotencyKey = params.idempotencyKey ?? `${params.actionId}:${commandId}`;
      const envelope = buildDomainCommandEnvelope({
        commandId,
        actionId: params.actionId,
        moduleId: params.moduleId ?? 'bv.core',
        actorId: 'player',
        idempotencyKey,
        contextVersion: ctxVer,
        txSequence: ctxVer,
        createdAt: timestamp,
        args: params.args ?? {},
      });
      const enq = enqueueDomainCommandEnvelope(loadCausalSyncOutbox(), envelope);
      if (enq.ok && !enq.duplicate && enq.entry) {
        saveCausalSyncOutbox(enq.outbox);
        void getUnifiedLeaderboardController().enqueueDomainCommand(enq.entry);
      }
    } catch {
      // Keep local game action non-blocking; invalid/oversized actions are rejected fail-closed.
    }
  }, []);

  const requestTransaction = useCallback((
    title: string,
    execute: (current: GameState) => ActionResult & { causalResult?: StructuredCausalExecutionResult<GameState> },
    sound?: 'purchase' | 'upgrade'
  ) => {
    if (isEmploymentOnboardingGateLocked(stateRef.current)) {
      notify('Accept your official TWENTY 8 employment offer before entering gameplay.', { tone: 'warning' });
      return;
    }
    const validation = execute(state);
    if (!validation.ok) {
      triggerFx({
        text: 'REQUIREMENTS NOT MET',
        tone: 'crimson',
        intensity: 'subtle',
        audio: 'error',
        pulseCash: false,
      });
      if (validation.message) notify(validation.message, { tone: 'warning' });
      return;
    }
    setPendingTransaction({ commandId: generateCausalUuidV4(), title, execute, sound });
  }, [state, notify, triggerFx]);

  const pendingPreview = useMemo(() => {
    if (!pendingTransaction) return null;
    const result = pendingTransaction.execute(state);
    if (!result.ok) return { result, after: null, cashDelta: ZERO, assetsDelta: ZERO, wealthDelta: ZERO, netIncomeDelta: ZERO, expensesDelta: ZERO, cashFlowDelta: ZERO, payback: null as number | null };
    const after = computeEconomy(result.state);
    const cashDelta = sub(after.cash, economy.cash);
    const assetsDelta = sub(after.totalAssets, economy.totalAssets);
    const wealthDelta = sub(after.totalWealth, economy.totalWealth);
    const netIncomeDelta = sub(after.netIncomePerSec, economy.netIncomePerSec);
    const expensesDelta = sub(after.expensesPerSec, economy.expensesPerSec);
    const cashFlowDelta = sub(after.finance.cashFlowPerSec, economy.finance.cashFlowPerSec);
    const payback = cashDelta.m < 0 && netIncomeDelta.m > 0
      ? toNumberClamped(div(sub(ZERO, cashDelta), netIncomeDelta))
      : null;
    return { result, after, cashDelta, assetsDelta, wealthDelta, netIncomeDelta, expensesDelta, cashFlowDelta, payback };
  }, [pendingTransaction, state, economy]);

  const handleConfirmTransaction = useCallback(() => {
    if (!pendingTransaction) return;
    const currentState = stateRef.current;
    if (isEmploymentOnboardingGateLocked(currentState)) {
      setPendingTransaction(null);
      notify('Accept your official TWENTY 8 employment offer before entering gameplay.', { tone: 'warning' });
      return;
    }
    const beforeEcon = computeEconomy(currentState);
    const result = pendingTransaction.execute(currentState);
    if (!result.ok) {
      setPendingTransaction(null);
      triggerFx({
        text: 'INVALID ACTION',
        tone: 'crimson',
        intensity: 'subtle',
        audio: 'error',
        pulseCash: false,
      });
      notify(result.message ?? 'Transaction is no longer valid', { tone: 'error' });
      return;
    }
    const afterEcon = computeEconomy(result.state);
    const cashDelta = sub(afterEcon.cash, beforeEcon.cash);
    const incomeDelta = sub(afterEcon.netIncomePerSec, beforeEcon.netIncomePerSec);
    const fx = classifyTransactionFx(pendingTransaction.title);

    const persisted = persistStateCheckpoint(result.state);
    setPendingTransaction(null);
    if (!persisted) {
      notify('Transaction is active in this session, but the local save failed. Use Save Now before closing.', {
        tone: 'error',
        category: 'system',
      });
      return;
    }

    // Record committed replayable domain command envelope from original player intent args ONLY.
    // Never enqueue derived outcomes (`title`, `cashDelta`, `wealth`, `score`, `rank`) as authoritative facts.
    const causalResult = result.causalResult;
    if (causalResult?.ok && causalResult.executionStatus === 'COMMITTED') {
      const outbox = loadCausalSyncOutbox();
      const enq = enqueueCommittedCausalResult(
        outbox,
        causalResult,
        causalResult.replayIntent?.args,
        causalResult.replayIntent?.timestamp ?? causalResult.trace.timestamp,
        {
          commandId: pendingTransaction.commandId,
          idempotencyKey: causalResult.replayIntent?.idempotencyKey,
          actionVersion: causalResult.replayIntent?.actionVersion,
          rulesetVersion: causalResult.replayIntent?.rulesetVersion,
        }
      );
      if (enq.ok && !enq.duplicate && enq.entry) {
        saveCausalSyncOutbox(enq.outbox);
        void getUnifiedLeaderboardController().enqueueDomainCommand(enq.entry);
      }
    }

    const cashText =
      cashDelta.m !== 0
        ? `${cashDelta.m > 0 ? '+' : ''}${formatMoney(cashDelta, currentState.settings)}`
        : fx.badge;
    const subText =
      incomeDelta.m > 0
        ? `+${formatMoney(incomeDelta, currentState.settings)}/s`
        : cashDelta.m !== 0
          ? fx.badge
          : undefined;

    triggerFx({
      text: cashText,
      subText,
      tone: cashDelta.m > 0 && fx.kind !== 'borrow' ? 'emerald' : fx.tone,
      intensity: fx.intensity,
      audio: fx.audio === 'none' ? (pendingTransaction.sound ?? 'purchase') : fx.audio,
      aura: fx.intensity !== 'subtle',
      pulseCash: true,
    });

    if (fx.intensity === 'legendary' || fx.kind === 'acquire') {
      showCelebration({
        kicker: fx.badge,
        title: pendingTransaction.title,
        subtitle: subText ? `Net impact: ${subText}` : result.message,
        tone: fx.tone === 'emerald' ? 'emerald' : 'champagne',
        intensity: fx.intensity === 'legendary' ? 'legendary' : 'major',
      });
    }

    if (result.message) notify(result.message, { tone: 'success' });
    else notify(`${pendingTransaction.title} confirmed`, { tone: 'success' });

    for (const unlockMessage of result.unlockedItems ?? []) {
      const unlockInfo = classifyUnlockMessage(unlockMessage);
      const normalizedTitle = unlockInfo.title.toLocaleLowerCase();
      const achievement = unlockInfo.kind === 'achievement'
        ? ACHIEVEMENTS.find((item) => item.name.toLocaleLowerCase() === normalizedTitle)
        : undefined;
      const milestone = unlockInfo.kind === 'milestone'
        ? WEALTH_MILESTONES.find((item) => item.name.toLocaleLowerCase() === normalizedTitle)
        : undefined;
      const eventId = achievement
        ? `achievement-unlocked:${achievement.id}`
        : milestone
          ? `wealth-milestone:${milestone.id}`
          : undefined;

      notify(unlockMessage, {
        ...(eventId ? { id: eventId } : {}),
        tone: 'success',
        category: 'milestone',
        showToast: false,
      });
      showCelebration({
        kicker: unlockInfo.kicker,
        title: unlockInfo.title,
        tone: 'gold',
        intensity: 'major',
        actionLabel: 'View',
        targetTab: unlockInfo.kind === 'achievement' || unlockInfo.kind === 'milestone' ? 'achievements' : undefined,
      }, eventId);
    }
  }, [pendingTransaction, notify, triggerFx, showCelebration, persistStateCheckpoint]);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (!persistStateCheckpoint(stateRef.current, 'The game could not create its initial local save. Check storage availability and retry.')) {
      return;
    }
    if (isEmploymentOnboardingGateLocked(stateRef.current)) {
      setMode('employment_gate');
      document.body.dataset.state = 'employment_gate';
      return;
    }
    setMode('playing');
    document.body.dataset.state = 'playing';
  }, [persistStateCheckpoint]);

  const handleBuyBusiness = useCallback(
    (businessId: string, qty: number | 'max') =>
      requestTransaction('Buy business', (prev) => executeCausalActionAsResult(prev, 'buy_business', { businessId, qty }), 'purchase'),
    [requestTransaction]
  );

  const handleLevelUp = useCallback(
    (businessId: string) =>
      requestTransaction('Upgrade business level', (prev) => executeCausalActionAsResult(prev, 'upgrade_business', { businessId }), 'purchase'),
    [requestTransaction]
  );

  const handleOpenBranch = useCallback(
    (businessId: string) =>
      requestTransaction('Open business branch', (prev) => executeCausalActionAsResult(prev, 'open_branch', { businessId }), 'purchase'),
    [requestTransaction]
  );

  const handleAdjustWorkforce = useCallback(
    (businessId: string, roleId: string, delta: number) =>
      requestTransaction(
        delta > 0 ? 'Recruit business workforce' : 'Lay off business workforce',
        (prev) => executeCausalActionAsResult(prev, 'adjust_business_workforce', { businessId, roleId, delta }),
        delta > 0 ? 'purchase' : 'upgrade'
      ),
    [requestTransaction]
  );

  const handleSetWorkforceSchedule = useCallback(
    (businessId: string, schedule: WorkforceBusinessSchedule) =>
      requestTransaction('Update business work schedule', (prev) => executeCausalActionAsResult(prev, 'set_workforce_schedule', { businessId, schedule }), 'upgrade'),
    [requestTransaction]
  );

  const handleCreateWorkforceRequisition = useCallback(
    (businessId: string, roleId: string, headcount: BigNum, priority: 'normal' | 'high' | 'critical') =>
      requestTransaction('Open workforce requisition', (prev) => executeCausalActionAsResult(prev, 'create_workforce_requisition', { businessId, roleId, headcount, priority })),
    [requestTransaction]
  );

  const handleFillWorkforceRequisition = useCallback(
    (requisitionId: string, headcount: BigNum) =>
      requestTransaction('Fill workforce requisition', (prev) => executeCausalActionAsResult(prev, 'fill_workforce_requisition', { requisitionId, headcount }), 'purchase'),
    [requestTransaction]
  );

  const handleCreateWorkforceLeaveRequest = useCallback(
    (input: CreateWorkforceLeaveRequestInput) =>
      requestTransaction('Submit employee leave request', (prev) => executeCausalActionAsResult(prev, 'create_workforce_leave_request', { input })),
    [requestTransaction]
  );

  const handleReviewWorkforceLeaveRequest = useCallback(
    (requestId: string, decision: Extract<WorkforceLeaveStatus, 'approved' | 'rejected'>) =>
      requestTransaction(decision === 'approved' ? 'Approve employee leave' : 'Reject employee leave', (prev) => executeCausalActionAsResult(prev, 'review_workforce_leave_request', { requestId, decision })),
    [requestTransaction]
  );

  const handleRecordWorkforceAttendance = useCallback(
    (businessId: string, roleId: string, headcount: BigNum, status: WorkforceAttendanceStatus) =>
      requestTransaction('Record employee attendance', (prev) => executeCausalActionAsResult(prev, 'record_workforce_attendance', { businessId, roleId, headcount, status })),
    [requestTransaction]
  );

  const handleSetWorkforceWageContract = useCallback(
    (input: WorkforceWageContractInput) =>
      requestTransaction('Configure statutory wage basis', (prev) => executeCausalActionAsResult(prev, 'set_workforce_wage_contract', { input })),
    [requestTransaction]
  );

  const handleCreateWorkforceOvertimeOrder = useCallback(
    (input: WorkforceOvertimeOrderInput) =>
      requestTransaction('Approve and accrue employee overtime', (prev) => executeCausalActionAsResult(prev, 'create_workforce_overtime_order', { input })),
    [requestTransaction]
  );

  const handleRecordWorkforceRestBreak = useCallback(
    (input: WorkforceRestBreakInput) =>
      requestTransaction('Record statutory employee rest break', (prev) => executeCausalActionAsResult(prev, 'record_workforce_rest_break', { input })),
    [requestTransaction]
  );

  const handleVerifyWorkforceTenure = useCallback(
    (businessId: string, roleId: string, headcount: BigNum, startDay: number, evidenceReference: string) =>
      requestTransaction('Verify employee service tenure', (prev) =>
        executeCausalActionAsResult(prev, 'verify_workforce_tenure', { businessId, roleId, headcount, startDay, evidenceReference })
      ),
    [requestTransaction]
  );

  const handleSettleWorkforcePayroll = useCallback(
    () => requestTransaction('Settle accrued overtime payroll', (prev) => executeCausalActionAsResult(prev, 'settle_workforce_overtime_payroll', {})),
    [requestTransaction]
  );

  const handleConfigurePayrollPolicy = useCallback(
    (input: WorkforcePayrollPolicyInput) => requestTransaction('Configure worksite payroll policy', (prev) => executeCausalActionAsResult(prev, 'configure_payroll_policy', { input })),
    [requestTransaction]
  );

  const handleSetPayrollWageTemplate = useCallback(
    (input: WorkforcePayrollWageTemplateInput) => requestTransaction('Set role payroll wage template', (prev) => executeCausalActionAsResult(prev, 'set_payroll_wage_template', { input })),
    [requestTransaction]
  );

  const handleCreateWorkforceEmployee = useCallback(
    (input: CreateWorkforceEmployeeInput) => requestTransaction('Create employee and signed contract', (prev) => executeCausalActionAsResult(prev, 'create_workforce_employee', { input })),
    [requestTransaction]
  );

  const handleTerminateWorkforceEmployee = useCallback(
    (employeeId: string, reference: string, settleEarlyPkwtIndemnity = false) =>
      requestTransaction('Terminate employee contract', (prev) =>
        executeCausalActionAsResult(prev, 'terminate_workforce_employee', { employeeId, reference, settleEarlyPkwtIndemnity })
      ),
    [requestTransaction]
  );

  const handleClockInWorkforceEmployee = useCallback(
    (employeeId: string) => requestTransaction('Record employee clock-in', (prev) => executeCausalActionAsResult(prev, 'clock_in_workforce_employee', { employeeId })),
    [requestTransaction]
  );

  const handleClockOutWorkforceEmployee = useCallback(
    (employeeId: string, breakMinutes: number) => requestTransaction('Record employee clock-out', (prev) => executeCausalActionAsResult(prev, 'clock_out_workforce_employee', { employeeId, breakMinutes })),
    [requestTransaction]
  );

  const handleBulkClockInWorkforceEmployees = useCallback(
    (businessId: string) => requestTransaction('Clock in active worksite employees', (prev) => executeCausalActionAsResult(prev, 'bulk_clock_in_employees', { businessId })),
    [requestTransaction]
  );

  const handleBulkClockOutWorkforceEmployees = useCallback(
    (businessId: string, breakMinutes: number) => requestTransaction('Clock out worksite employees', (prev) => executeCausalActionAsResult(prev, 'bulk_clock_out_employees', { businessId, breakMinutes })),
    [requestTransaction]
  );

  const handleBackfillWorkforceAttendance = useCallback(
    (businessId: string) => requestTransaction('Synchronize historical attendance', (prev) => executeCausalActionAsResult(prev, 'backfill_workforce_attendance', { businessId })),
    [requestTransaction]
  );

  const handleRecordWorkforceEmployeeAbsence = useCallback(
    (input: WorkforceAbsenceInput) => requestTransaction('Record employee absence', (prev) => executeCausalActionAsResult(prev, 'record_workforce_employee_absence', { input })),
    [requestTransaction]
  );

  const handleEnableFullWorkforcePayroll = useCallback(
    (businessId: string) => requestTransaction('Validate and enable monthly payroll', (prev) => executeCausalActionAsResult(prev, 'enable_full_workforce_payroll', { businessId })),
    [requestTransaction]
  );

  const handleRunWorkforceMonthlyPayroll = useCallback(
    (businessId: string, periodKey: string) => requestTransaction('Accrue monthly payroll', (prev) => executeCausalActionAsResult(prev, 'run_workforce_monthly_payroll', { businessId, periodKey })),
    [requestTransaction]
  );

  const handleSettleWorkforceMonthlyPayroll = useCallback(
    (input: WorkforcePayrollSettlementInput) => requestTransaction('Settle monthly payroll liability', (prev) => executeCausalActionAsResult(prev, 'settle_workforce_monthly_payroll', { input })),
    [requestTransaction]
  );

  const workforceEnterpriseHandlers = useMemo<WorkforceEnterpriseHandlers>(() => ({
    onSetRecruitmentStrategy: (strategy) =>
      requestTransaction('Update recruitment strategy', (prev) => executeCausalActionAsResult(prev, 'set_workforce_recruitment_strategy', { strategy })),
    onSourceCandidates: (businessId, roleId, count) =>
      requestTransaction('Source talent candidates', (prev) => executeCausalActionAsResult(prev, 'source_workforce_candidates', { businessId, roleId, count })),
    onAdvanceCandidate: (candidateId, action, offerMult) =>
      requestTransaction(
        action === 'hire' ? 'Hire candidate' : 'Advance candidate stage',
        (prev) => executeCausalActionAsResult(prev, 'advance_workforce_candidate', { candidateId, action, offerMult }),
        action === 'hire' ? 'purchase' : undefined
      ),
    onTransferEmployees: (fromBusinessId, toBusinessId, roleId, count, reason) =>
      requestTransaction('Transfer employees between business units', (prev) =>
        executeCausalActionAsResult(prev, 'transfer_workforce_employees', { fromBusinessId, toBusinessId, roleId, count, reason })
      ),
    onToggleStrategy: (strategyId) =>
      requestTransaction('Toggle workforce strategy', (prev) => executeCausalActionAsResult(prev, 'toggle_workforce_strategy', { strategyId }), 'upgrade'),
    onSetBenefitsTier: (tier) =>
      requestTransaction('Update benefits package tier', (prev) => executeCausalActionAsResult(prev, 'set_workforce_benefits_tier', { tier }), 'upgrade'),
    onSetBonusPoolPct: (pct) =>
      requestTransaction('Update profit-sharing bonus pool', (prev) => executeCausalActionAsResult(prev, 'set_workforce_bonus_pool_pct', { pct })),
    onSetSalaryBand: (roleId, mult) =>
      requestTransaction('Update role salary band', (prev) => executeCausalActionAsResult(prev, 'set_workforce_salary_band', { roleId, mult })),
    onInvestTraining: (programId, businessId) =>
      requestTransaction('Invest in workforce training program', (prev) => executeCausalActionAsResult(prev, 'invest_workforce_training', { programId, businessId }), 'upgrade'),
    onConductReview: (businessId, roleId) =>
      requestTransaction('Conduct workforce performance review', (prev) => executeCausalActionAsResult(prev, 'conduct_workforce_review', { businessId, roleId })),
    onPromoteGrade: (businessId, roleId) =>
      requestTransaction('Promote role job grade', (prev) => executeCausalActionAsResult(prev, 'promote_workforce_grade', { businessId, roleId }), 'upgrade'),
    onRecordIncident: (businessId, severity, title) =>
      requestTransaction('Record workplace safety incident', (prev) => executeCausalActionAsResult(prev, 'record_workforce_incident', { businessId, severity, title })),
    onResolveIncident: (incidentId, resolution) =>
      requestTransaction('Resolve workplace safety incident', (prev) => executeCausalActionAsResult(prev, 'resolve_workforce_incident', { incidentId, resolution })),
    onFileGrievance: (businessId, category, summary) =>
      requestTransaction('Log employee grievance', (prev) => executeCausalActionAsResult(prev, 'file_workforce_grievance', { businessId, category, summary })),
    onResolveGrievance: (grievanceId, resolution) =>
      requestTransaction('Resolve employee grievance', (prev) => executeCausalActionAsResult(prev, 'resolve_workforce_grievance', { grievanceId, resolution })),
    onUnionAction: (action, topic) =>
      requestTransaction('Update labor union relations', (prev) => executeCausalActionAsResult(prev, 'negotiate_workforce_union', { action, topic })),
    onUpdatePolicy: (patch) =>
      requestTransaction('Update workforce governance policy', (prev) => executeCausalActionAsResult(prev, 'update_workforce_policy', { patch })),
    onNavigateTab: handleNavigateTab,
  }), [requestTransaction, handleNavigateTab]);

  const handleBuyUpgrade = useCallback(
    (upgradeId: string) =>
      requestTransaction('Purchase upgrade', (prev) => executeCausalActionAsResult(prev, 'buy_upgrade', { upgradeId }), 'upgrade'),
    [requestTransaction]
  );

  const handleBuildResearchFacility = useCallback(
    (facilityId: ResearchFacilityId) =>
      requestTransaction('Build research facility', (prev) => executeCausalActionAsResult(prev, 'build_research_facility', { facilityId }), 'upgrade'),
    [requestTransaction]
  );

  const handleOrderResearchMaterial = useCallback(
    (materialId: ResearchMaterialId, quantity: number) =>
      requestTransaction('Procure research materials', (prev) => executeCausalActionAsResult(prev, 'order_research_materials', { materialId, quantity }), 'purchase'),
    [requestTransaction]
  );

  const handleStartResearch = useCallback(
    (nodeId: string) =>
      requestTransaction('Start research project', (prev) => executeCausalActionAsResult(prev, 'start_research', { nodeId }), 'upgrade'),
    [requestTransaction]
  );

  const handleBuyExpansion = useCallback(
    (expansionId: string) =>
      requestTransaction('Purchase expansion', (prev) => executeCausalActionAsResult(prev, 'buy_expansion', { expansionId }), 'upgrade'),
    [requestTransaction]
  );

  const handleOrderBatch = useCallback(
    (chainId: SupplyChainId) =>
      requestTransaction('Procure supply-chain inventory', (prev) => executeCausalActionAsResult(prev, 'order_procurement', { chainId }), 'purchase'),
    [requestTransaction]
  );

  const handleLiquidateChain = useCallback(
    (chainId: SupplyChainId) =>
      requestTransaction('Liquidate supply-chain inventory', (prev) => executeCausalActionAsResult(prev, 'liquidate_inventory', { chainId }), 'purchase'),
    [requestTransaction]
  );

  const handleExpandChainStorage = useCallback(
    (chainId: SupplyChainId) =>
      requestTransaction('Expand warehouse capacity', (prev) => executeCausalActionAsResult(prev, 'expand_storage', { chainId }), 'upgrade'),
    [requestTransaction]
  );

  const inventoryActions = useMemo<InventoryActionDispatcher>(
    () => ({
      onProcureStock: (input) =>
        requestTransaction(
          'Procure inventory stock',
          (prev) => executeCausalActionAsResult(prev, 'inventory_procure_stock', input),
          'purchase'
        ),
      onTransferStock: (input) =>
        requestTransaction('Transfer inventory stock', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_transfer_stock', input)
        ),
      onReserveStock: (input) =>
        requestTransaction('Reserve inventory stock', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_reserve_stock', input)
        ),
      onReleaseReservation: (reservationId) =>
        requestTransaction('Release stock reservation', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_release_reservation', { reservationId })
        ),
      onCommitReservation: (reservationId) =>
        requestTransaction('Commit stock reservation', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_commit_reservation', { reservationId })
        ),
      onDispatchShipment: (input) =>
        requestTransaction('Dispatch in-transit shipment', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_dispatch_shipment', input)
        ),
      onReceiveShipment: (shipmentId, damagedOrLostQuantity = 0) =>
        requestTransaction('Receive in-transit shipment', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_receive_shipment', {
            shipmentId,
            damagedOrLostQuantity,
          })
        ),
      onExecuteProductionBatch: (input) =>
        requestTransaction('Execute production batch', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_production_batch', input)
        ),
      onConsumeStock: (input) =>
        requestTransaction('Consume inventory stock', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_consume_stock', input)
        ),
      onDisposeQuarantined: (lotId, reason) =>
        requestTransaction('Dispose quarantined lot', (prev) =>
          executeCausalActionAsResult(prev, 'inventory_dispose_quarantined', { lotId, reason })
        ),
      onCapitalizeFixedAsset: (input) =>
        requestTransaction(
          'Capitalize fixed asset',
          (prev) => executeCausalActionAsResult(prev, 'inventory_capitalize_fixed_asset', input),
          'upgrade'
        ),
    }),
    [requestTransaction]
  );

  const assetEmpireActions = useMemo<AssetEmpireActionDispatcher>(
    () => ({
      onAcquire: (input) =>
        requestTransaction(
          input.listingId ? 'Acquire secondary asset deed' : 'Acquire institutional asset deed',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_acquire', input),
          'purchase'
        ),
      onReconcileLegacy: (input) =>
        requestTransaction(
          'Reconcile legacy asset into verified deed',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_reconcile_legacy', input)
        ),
      onAppraise: (assetId) =>
        requestTransaction(
          'Run formal asset appraisal',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_appraise', { assetId })
        ),
      onMaintain: (assetId) =>
        requestTransaction(
          'Settle asset maintenance restoration',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_maintain', { assetId }),
          'upgrade'
        ),
      onRegisterContract: (input) =>
        requestTransaction(
          'Execute asset income contract',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_register_contract', input)
        ),
      onTerminateContract: (contractId) =>
        requestTransaction(
          'Terminate asset income contract',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_terminate_contract', { contractId })
        ),
      onCreateListing: (input) =>
        requestTransaction(
          'List asset deed on secondary salon',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_create_listing', input)
        ),
      onCancelListing: (listingId) =>
        requestTransaction(
          'Withdraw secondary marketplace listing',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_cancel_listing', { listingId })
        ),
      onRegisterTitle: (input) =>
        requestTransaction(
          'Record asset title interest or encumbrance',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_register_title', input)
        ),
      onDispose: (assetId) =>
        requestTransaction(
          'Liquidate and dispose asset deed',
          (prev) => executeCausalActionAsResult(prev, 'asset_empire_dispose', { assetId }),
          'purchase'
        ),
    }),
    [requestTransaction]
  );

  const handleNavigateEmpireSector = useCallback((sectorId: SectorId) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setOperationsFocusRequest(null);
    setEmpireFocusBusinessRequest(null);
    setEmpireSector(sectorId);
    setEmpireSectorRouteActive(true);
    setResearchBranchRouteActive(false);
    setActiveTab('empire');
    setNewlyUnlockedSectors((prev) => {
      if (!prev.has(sectorId)) return prev;
      const next = new Set(prev);
      next.delete(sectorId);
      return next;
    });
  }, []);

  const handleNavigateEmpireBusiness = useCallback((sectorId: SectorId, businessId: string) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setOperationsFocusRequest(null);
    setEmpireSector(sectorId);
    setEmpireSectorRouteActive(true);
    setResearchBranchRouteActive(false);
    setEmpireFocusBusinessRequest((previous) => ({ businessId, requestId: (previous?.requestId ?? 0) + 1 }));
    setActiveTab('empire');
    setNewlyUnlockedSectors((prev) => {
      if (!prev.has(sectorId)) return prev;
      const next = new Set(prev);
      next.delete(sectorId);
      return next;
    });
  }, []);

  const handleNavigateResearchBranch = useCallback((branchId: ResearchBranchId) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setOperationsFocusRequest(null);
    setEmpireFocusBusinessRequest(null);
    setActiveResearchBranch(branchId);
    setResearchBranchRouteActive(true);
    setEmpireSectorRouteActive(false);
    setActiveTab('research');
  }, []);

  const handleNavigateOperationsChain = useCallback((chainId: SupplyChainId) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setEmpireFocusBusinessRequest(null);
    setOperationsFocusSectionRequest(null);
    setOperationsFocusRequest((previous) => ({ chainId, requestId: (previous?.requestId ?? 0) + 1 }));
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    setActiveTab('operations');
  }, []);

  const handleSelectOperationsChain = useCallback((chainId: SupplyChainId | null) => {
    setOperationsFocusSectionRequest(null);
    setOperationsFocusRequest((previous) =>
      chainId ? { chainId, requestId: (previous?.requestId ?? 0) + 1 } : null
    );
  }, []);

  const handleNavigateOperationsSection = useCallback((section: 'workforce' | 'overhead' | 'procurement' | 'merger') => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setEmpireFocusBusinessRequest(null);
    setOperationsFocusRequest(null);
    setOperationsFocusSectionRequest((previous) => ({ section, requestId: (previous?.requestId ?? 0) + 1 }));
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    setActiveTab('operations');
  }, []);

  const handleNavigateOrganizationSection = useCallback((section: OrganizationRouteSection) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setOperationsFocusRequest(null);
    setOperationsFocusSectionRequest(null);
    setEmpireFocusBusinessRequest(null);
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    const tab = resolveAccessibleNavigationRoute({ tab: 'organization', organizationSection: section }, hasCompanyOwnership).tab;
    setActiveTab(tab);
    if (tab === 'organization') setOrganizationSection(section);
  }, [hasCompanyOwnership]);

  const handleNavigateInfrastructureSection = useCallback((section: string) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setOperationsFocusRequest(null);
    setOperationsFocusSectionRequest(null);
    setEmpireFocusBusinessRequest(null);
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    setInfrastructureSection(section as InfrastructureRouteSection);
    setActiveTab('infrastructure');
  }, []);

  const handleNavigateWorkforceSection = useCallback((section: WorkforceRouteSection) => {
    setShopContext(null);
    setFocusedGiftId(null);
    setFocusedMessageId(null);
    setOperationsFocusRequest(null);
    setOperationsFocusSectionRequest(null);
    setEmpireFocusBusinessRequest(null);
    setEmpireSectorRouteActive(false);
    setResearchBranchRouteActive(false);
    const tab = resolveAccessibleNavigationRoute({ tab: 'workforce', workforceSection: section }, hasCompanyOwnership).tab;
    setActiveTab(tab);
    if (tab === 'workforce') setWorkforceSection(section);
  }, [hasCompanyOwnership]);

  const handleSetProcurement = useCallback(
    (tier: ProcurementTier) =>
      requestTransaction('Change procurement strategy', (prev) => executeCausalActionAsResult(prev, 'set_procurement_tier', { tier })),
    [requestTransaction]
  );

  const handleSetStaffing = useCallback(
    (level: StaffingLevel) =>
      requestTransaction('Change workforce staffing', (prev) => executeCausalActionAsResult(prev, 'set_staffing_level', { level })),
    [requestTransaction]
  );

  const handleSetMarketing = useCallback(
    (tier: MarketingTier) =>
      requestTransaction('Change marketing strategy', (prev) => executeCausalActionAsResult(prev, 'set_marketing_tier', { tier })),
    [requestTransaction]
  );

  const handleToggleAutoProduce = useCallback(
    (enabled: boolean) => {
      const result = setAutoProduceEnabled(stateRef.current, enabled);
      if (!result.ok) {
        notify(result.message ?? 'Auto Produce could not be changed', { tone: 'error' });
        return;
      }
      const persisted = persistStateCheckpoint(result.state);
      if (!persisted) return;
      notify(enabled ? 'Auto Produce enabled and saved' : 'Auto Produce disabled and saved', {
        tone: 'success',
        category: 'system',
      });
    },
    [notify, persistStateCheckpoint]
  );

  const handleMergeSector = useCallback(
    (sectorId: SectorId) =>
      requestTransaction('Merge sector into holding', (prev) => executeCausalActionAsResult(prev, 'merge_sector', { sectorId }), 'upgrade'),
    [requestTransaction]
  );

  const handleBuyInvestment = useCallback(
    (id: InvestmentId) =>
      requestTransaction('Buy treasury investment', (prev) => executeCausalActionAsResult(prev, 'buy_investment', { id, units: 1 }), 'purchase'),
    [requestTransaction]
  );

  const handleCapitalMarketTrade = useCallback(
    (listingId: string, side: MarketSide, shares: number, orderType: MarketOrderType, limitPrice?: ReturnType<typeof fromNumber>) =>
      requestTransaction(side === 'buy' ? 'Submit equity buy order' : 'Submit equity sell order',
        (prev) => executeCausalActionAsResult(prev, 'submit_market_order', {
          listingId, side, shares, orderType, limitPrice,
        }), 'purchase'),
    [requestTransaction]
  );

  const handleCancelMarketOrder = useCallback(
    (orderId: string) => requestTransaction('Cancel open market order',
      (prev) => executeCausalActionAsResult(prev, 'cancel_market_order', { orderId }), 'purchase'),
    [requestTransaction]
  );

  const handleClearMarketCompliance = useCallback(
    (caseId: string) => requestTransaction('Acknowledge market compliance review',
      (prev) => executeCausalActionAsResult(prev, 'clear_market_compliance_case', { caseId })),
    [requestTransaction]
  );

  const handleCapitalMarketIpo = useCallback(
    (businessId: string, exchangeId: MarketExchangeId) =>
      requestTransaction('Launch company initial public offering',
        (prev) => executeCausalActionAsResult(prev, 'launch_capital_market_ipo', { businessId, exchangeId }), 'upgrade'),
    [requestTransaction]
  );

  const handleSellInvestment = useCallback(
    (id: InvestmentId, sellAll = false) =>
      requestTransaction(sellAll ? 'Sell all investment holdings' : 'Sell investment lot', (prev) => executeCausalActionAsResult(prev, 'sell_investment', { id, sellAll }), 'purchase'),
    [requestTransaction]
  );

  const handleToggleDrip = useCallback(() => {
    setState((prev) => {
      const next = toggleDividendReinvest(prev);
      notify(
        next.corporate.dividendReinvest
          ? 'Auto-reinvest enabled: Treasury yields compound into holdings'
          : 'Auto-reinvest disabled: Treasury yields pay out to cash'
      );
      return next;
    });
  }, [notify]);

  const handleBorrow = useCallback(
    (id: DebtFacilityId) =>
      requestTransaction('Borrow from credit facility', (prev) => executeCausalActionAsResult(prev, 'borrow_from_facility', { id })),
    [requestTransaction]
  );

  const handleRepay = useCallback(
    (id: DebtFacilityId, repayAll = false) =>
      requestTransaction(repayAll ? 'Repay all debt principal' : 'Repay debt principal', (prev) => executeCausalActionAsResult(prev, 'repay_to_facility', { id, repayAll })),
    [requestTransaction]
  );

  const handleAcquire = useCallback(
    (id: string) =>
      requestTransaction('Acquire company', (prev) => executeCausalActionAsResult(prev, 'acquire_company', { acquisitionId: id }), 'upgrade'),
    [requestTransaction]
  );

  const handleCreateSubsidiary = useCallback(
    (legalName: string, jurisdictionId: JurisdictionId) =>
      requestTransaction('Register international subsidiary', (prev) =>
        executeCausalActionAsResult(prev, 'create_international_subsidiary', { legalName, jurisdictionId })
      ),
    [requestTransaction]
  );

  const handleCreateInternationalInvoice = useCallback(
    (input: IssueInternationalInvoiceActionInput) =>
      requestTransaction('Issue international trade invoice', (prev) => executeCausalActionAsResult(prev, 'create_international_invoice', { input })),
    [requestTransaction]
  );

  const handleSettleInternationalInvoice = useCallback(
    (input: SettleInternationalInvoiceActionInput) =>
      requestTransaction('Settle international trade invoice', (prev) => executeCausalActionAsResult(prev, 'settle_international_invoice', { input })),
    [requestTransaction]
  );

  const handleLaunchParallelStream = useCallback(
    (businessId: string, model: ParallelRevenueModel) =>
      requestTransaction(
        'Launch parallel revenue stream',
        (prev) => executeCausalActionAsResult(prev, 'create_parallel_revenue_stream', { businessId, model }),
        'purchase'
      ),
    [requestTransaction]
  );

  const handleSetParallelStreamStatus = useCallback(
    (streamId: string, status: Exclude<ParallelRevenueStreamStatus, 'COMPLETED'>) => {
      const actionTitle =
        status === 'CANCELLED'
          ? 'Cancel parallel revenue stream'
          : status === 'PAUSED'
            ? 'Pause parallel revenue stream'
            : 'Resume parallel revenue stream';
      requestTransaction(actionTitle, (prev) => executeCausalActionAsResult(prev, 'set_parallel_stream_status', { streamId, status }));
    },
    [requestTransaction]
  );

  const handleBulkSetParallelStreamStatus = useCallback(
    (status: 'PAUSED' | 'ACTIVE') => {
      const actionTitle =
        status === 'PAUSED'
          ? 'Pause all active parallel streams'
          : 'Resume eligible parallel streams';
      requestTransaction(actionTitle, (prev) => executeCausalActionAsResult(prev, 'bulk_set_parallel_stream_status', { status }));
    },
    [requestTransaction]
  );

  const handlePruneClosedParallelStreams = useCallback(() => {
    requestTransaction('Prune closed parallel streams', (prev) => executeCausalActionAsResult(prev, 'prune_closed_parallel_streams', {}));
  }, [requestTransaction]);

  const handleToggleAutonomousRevenue = useCallback(
    (enabled: boolean) => {
      const result = setAutonomousRevenueMode(stateRef.current, enabled);
      if (!result.ok) {
        notify(result.message, { tone: 'warning' });
        return;
      }
      persistStateCheckpoint(result.state);
      notify(result.message, { tone: enabled ? 'success' : 'info' });
    },
    [notify, persistStateCheckpoint]
  );

  const handleScanAutonomousRevenue = useCallback(() => {
    const current = stateRef.current;
    const result = reconcileAutonomousCorporateRevenue(current, computeEconomy(current), {
      maxLaunches: 40,
      forceScan: true,
    });
    persistStateCheckpoint(result.state);
    notify(
      result.launchedCount > 0
        ? `Portfolio scan activated ${result.launchedCount} eligible revenue stream${result.launchedCount > 1 ? 's' : ''} across the 16-group engine.`
        : 'Portfolio scan complete across all 16 groups. Eligible opportunities are already active or awaiting profitable business/capital reserves.',
      { tone: result.launchedCount > 0 ? 'success' : 'info' }
    );
  }, [notify, persistStateCheckpoint]);

  const handleOpenCorporateEngineInShop = useCallback(() => {
    handleOpenContextualShop({
      offerId: 'offer-corporate-revenue-economics-engine',
      categoryId: 'corporate_capabilities',
      label: 'Corporate Revenue & Economics Engine',
    });
  }, [handleOpenContextualShop]);

  // Automatic 5-minute Founder Gift dispatch synchronized with Executive Mail
  useEffect(() => {
    if (mode === 'title') return;
    const runDispatchCheck = () => {
      const current = stateRef.current;
      const update = processIntegratedGiftAndInboxUpdates(current, Date.now());
      if (update.state === current) return;
      persistStateCheckpoint(update.state);
      if (update.deliveredGifts.length > 0) {
        const latest = update.deliveredGifts[0];
        notify(
          update.deliveredGifts.length === 1
            ? `New Founder Gift delivered: ${latest.name}`
            : `${update.deliveredGifts.length} new Founder Gifts delivered to your vault`,
          { tone: 'success', category: 'system', targetTab: 'gifts', actionLabel: 'Open Vault' }
        );
      }
    };
    runDispatchCheck();
    const interval = window.setInterval(runDispatchCheck, 5000);
    return () => window.clearInterval(interval);
  }, [mode, notify, persistStateCheckpoint]);

  const handleOpenGiftInVault = useCallback((giftId: string) => {
    setFocusedGiftId(giftId);
    handleNavigateTab('gifts');
  }, [handleNavigateTab]);

  const handleOpenMessageInInbox = useCallback((messageId: string) => {
    setFocusedMessageId(messageId);
    handleNavigateTab('inbox');
  }, [handleNavigateTab]);

  // Persistent NPC social layer — strictly zero economic/cash side effects
  const applyNpcSocialUpdate = useCallback(
    (updater: (current: NpcSocialState, now: number) => NpcSocialState, persistNow = true) => {
      const now = Date.now();
      const base = stateRef.current;
      const currentSocial = base.npcSocial ?? normalizeNpcSocialState(undefined, now);
      const nextSocial = updater(currentSocial, now);
      if (nextSocial === currentSocial) return;
      saveNpcSocialCache(nextSocial);
      const nextState: GameState = { ...base, npcSocial: nextSocial };
      if (persistNow) {
        persistStateCheckpoint(nextState);
      } else {
        stateRef.current = nextState;
        setState(nextState);
      }
    },
    [persistStateCheckpoint]
  );

  useEffect(() => {
    if (mode === 'title') return;
    const runAgency = () => {
      applyNpcSocialUpdate((current, now) => runNpcSocialAgencyTick(current, now), false);
    };
    const interval = window.setInterval(runAgency, 60_000);
    return () => window.clearInterval(interval);
  }, [mode, applyNpcSocialUpdate]);

  const handleDiscoverNpc = useCallback(
    (npcId: string) => applyNpcSocialUpdate((current, now) => discoverNpc(current, npcId, now), false),
    [applyNpcSocialUpdate]
  );

  const handleSaveNpcContact = useCallback(
    (npcId: string) => {
      applyNpcSocialUpdate((current, now) => saveNpcContact(current, npcId, now));
      notify('Saved to My Contacts. Build trust through real interactions to form a friendship.', {
        tone: 'success',
        category: 'system',
      });
    },
    [applyNpcSocialUpdate, notify]
  );

  const handleRemoveNpcContact = useCallback(
    (npcId: string) => {
      applyNpcSocialUpdate((current, now) => removeNpcContact(current, npcId, now));
      notify('Removed from My Contacts. Profile history and memory remain preserved.', {
        tone: 'info',
        category: 'system',
      });
    },
    [applyNpcSocialUpdate, notify]
  );

  const handleToggleNpcFavorite = useCallback(
    (npcId: string) => applyNpcSocialUpdate((current, now) => toggleNpcFavorite(current, npcId, now)),
    [applyNpcSocialUpdate]
  );

  const handleChangeNpcContactCategory = useCallback(
    (npcId: string, category: Exclude<NpcContactCategory, 'all'>) =>
      applyNpcSocialUpdate((current, now) => setNpcContactCategory(current, npcId, category, now)),
    [applyNpcSocialUpdate]
  );

  const handleNpcInteract = useCallback(
    (npcId: string, kind: NpcInteractionKind, customMessage?: string) => {
      const now = Date.now();
      const base = stateRef.current;
      const currentSocial = base.npcSocial ?? normalizeNpcSocialState(undefined, now);
      const prevStage = currentSocial.relationships[npcId]?.stage ?? 'UNKNOWN';
      const worldHour = getWorldTimeSnapshot(base.worldTime).hour;
      const result = performNpcInteraction(currentSocial, npcId, kind, {
        now,
        customMessage,
        worldHour,
      });
      if (result.error || !result.event) {
        notify(result.error ?? 'Could not complete interaction.', { tone: 'error', category: 'system' });
        return;
      }
      saveNpcSocialCache(result.nextState);
      persistStateCheckpoint({ ...base, npcSocial: result.nextState });
      const nextStage = result.nextState.relationships[npcId]?.stage ?? prevStage;
      if (result.event.outcome === 'deferred') {
        notify(result.event.summary, { tone: 'warning', category: 'system' });
      } else if (result.event.outcome === 'declined') {
        notify(result.event.summary, { tone: 'warning', category: 'system' });
      } else if (nextStage === 'CLOSE_FRIEND' && prevStage !== 'CLOSE_FRIEND') {
        notify('Relationship reached Close Friend.', { tone: 'success', category: 'system' });
      } else if (nextStage === 'FRIEND' && prevStage !== 'FRIEND') {
        notify('Relationship reached Friend.', { tone: 'success', category: 'system' });
      }
    },
    [notify, persistStateCheckpoint]
  );

  const handleRespondNpcAgency = useCallback(
    (npcId: string, decision: 'accepted' | 'deferred' | 'declined') => {
      applyNpcSocialUpdate((current, now) => respondToNpcAgencyPrompt(current, npcId, decision, now));
      notify(
        decision === 'accepted'
          ? 'Accepted outreach — conversation updated.'
          : decision === 'deferred'
          ? 'Asked to revisit outreach later.'
          : 'Politely declined outreach.',
        { tone: decision === 'accepted' ? 'success' : 'info', category: 'system' }
      );
    },
    [applyNpcSocialUpdate, notify]
  );

  const handleUpdateNpcNote = useCallback(
    (npcId: string, note: string) =>
      applyNpcSocialUpdate((current) => updateNpcPlayerNote(current, npcId, note), true),
    [applyNpcSocialUpdate]
  );

  const postTalentJournal = useCallback(
    (base: GameState, txId: string, description: string, amountUsd: number, now: number) => {
      const entity = base.corporateRegistry?.entities?.[0];
      if (!entity || amountUsd <= 0) {
        return { registry: base.corporateRegistry, journalEntryId: null as string | null };
      }
      const res = postSimpleJournal(base.corporateRegistry, {
        transactionId: txId,
        entityId: entity.id,
        description,
        postedAt: now,
        sourceType: 'workforce_payroll',
        debitAccount: '6120',
        creditAccount: '1010',
        amount: fromNumber(Math.round(amountUsd)),
        currency: 'USD',
        reference: txId,
      });
      const entryId = res.ok
        ? res.registry.journalEntries[res.registry.journalEntries.length - 1]?.id ?? null
        : null;
      return { registry: res.ok ? res.registry : base.corporateRegistry, journalEntryId: entryId };
    },
    []
  );

  const talentAcquisitionHandlers = useMemo(
    () => ({
      onExecuteDraw: (bannerId: TalentBannerId, count: 1 | 10): TalentDrawRecord | null => {
        const now = Date.now();
        const base = stateRef.current;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const availableCashUsd = Math.floor(toNumberClamped(base.cash));
        const idempotencyKey = `gacha-${bannerId}-${count}-${currentTalent.pityByBanner[bannerId].totalPulls}-${now}`;
        const result = executeTalentGachaDraw(currentTalent, {
          bannerId,
          count,
          idempotencyKey,
          availableCashUsd,
          now,
        });
        if (!result.ok || !result.record) {
          notify(result.message, { tone: 'error', category: 'system' });
          return null;
        }
        const nextCash = result.chargeUsd > 0 ? sub(base.cash, fromNumber(result.chargeUsd)) : base.cash;
        const { registry, journalEntryId } = postTalentJournal(
          base,
          `TAL-SEARCH-${result.record.drawId}`,
          `Talent Acquisition ${count}x search (${bannerId})`,
          result.chargeUsd,
          now
        );
        const finalTalent = journalEntryId
          ? {
              ...result.state,
              drawHistory: result.state.drawHistory.map((d) =>
                d.drawId === result.record!.drawId ? { ...d, journalEntryId } : d
              ),
            }
          : result.state;
        saveTalentOfflineCache(finalTalent);
        persistStateCheckpoint({ ...base, cash: nextCash, corporateRegistry: registry, talentAcquisition: finalTalent });
        notify(result.message, { tone: 'success', category: 'system' });
        return result.record;
      },
      onToggleShortlist: (talentId: string) => {
        const now = Date.now();
        const base = stateRef.current;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const nextTalent = toggleTalentShortlist(currentTalent, talentId, now);
        saveTalentOfflineCache(nextTalent);
        persistStateCheckpoint({ ...base, talentAcquisition: nextTalent });
      },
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
      }) => {
        const now = Date.now();
        const base = stateRef.current;
        const talent = getTalentById(input.talentId);
        if (!talent) return;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const currentSocial = base.npcSocial ?? normalizeNpcSocialState(undefined, now);
        const relationshipStage = currentSocial.relationships[talent.npcId]?.stage ?? 'STRANGER';
        const companyRep = Math.min(100, Math.max(25, Math.round(60 + Math.min(35, Object.keys(base.businesses).filter((k) => (base.businesses[k]?.owned ?? 0) > 0).length * 4))));
        const res = submitRecruitmentOffer(currentTalent, {
          talent,
          businessId: input.businessId,
          roleId: input.roleId,
          roleLabel: input.roleLabel,
          offeredAnnualSalaryUsd: input.offeredAnnualSalaryUsd,
          contractMonths: input.contractMonths,
          benefitsTier: input.benefitsTier,
          workConditions: input.workConditions,
          performanceBonusPct: input.performanceBonusPct,
          companyReputationScore: companyRep,
          relationshipStage,
          idempotencyKey: `offer-${input.talentId}-${now}`,
          now,
        });
        if (!res.ok) {
          notify(res.message, { tone: 'error', category: 'system' });
          return;
        }
        saveTalentOfflineCache(res.state);
        persistStateCheckpoint({ ...base, talentAcquisition: res.state });
        notify(res.message, { tone: res.offer?.status === 'accepted' ? 'success' : 'warning', category: 'system' });
      },
      onConfirmHire: (offerId: string) => {
        const now = Date.now();
        const base = stateRef.current;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const availableCashUsd = Math.floor(toNumberClamped(base.cash));
        const res = confirmTalentHire(currentTalent, offerId, availableCashUsd, now);
        if (!res.ok || !res.contract) {
          notify(res.message, { tone: 'error', category: 'system' });
          return;
        }
        const nextCash = sub(base.cash, fromNumber(res.chargeUsd));
        const { registry, journalEntryId } = postTalentJournal(
          base,
          `TAL-HIRE-${res.contract.contractId}`,
          `Recruitment signing fee for ${res.contract.talentId}`,
          res.chargeUsd,
          now
        );
        const finalTalent = journalEntryId
          ? {
              ...res.state,
              contracts: res.state.contracts.map((c) =>
                c.contractId === res.contract!.contractId ? { ...c, journalEntryId } : c
              ),
            }
          : res.state;
        saveTalentOfflineCache(finalTalent);
        persistStateCheckpoint({ ...base, cash: nextCash, corporateRegistry: registry, talentAcquisition: finalTalent });
        notify(res.message, { tone: 'success', category: 'system' });
      },
      onTrain: (talentId: string, capabilityKey: CapabilityKey) => {
        const now = Date.now();
        const base = stateRef.current;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const availableCashUsd = Math.floor(toNumberClamped(base.cash));
        const res = trainTalentCapability(currentTalent, talentId, capabilityKey, availableCashUsd, now);
        if (!res.ok) {
          notify(res.message, { tone: 'error', category: 'system' });
          return;
        }
        const nextCash = sub(base.cash, fromNumber(res.chargeUsd));
        const { registry } = postTalentJournal(
          base,
          `TAL-TRAIN-${talentId}-${now}`,
          `Talent capability training (${capabilityKey}) for ${talentId}`,
          res.chargeUsd,
          now
        );
        saveTalentOfflineCache(res.state);
        persistStateCheckpoint({ ...base, cash: nextCash, corporateRegistry: registry, talentAcquisition: res.state });
        notify(res.message, { tone: 'success', category: 'system' });
      },
      onTerminate: (contractId: string, reason: string) => {
        const now = Date.now();
        const base = stateRef.current;
        const currentTalent = base.talentAcquisition ?? normalizeTalentAcquisitionState(undefined, now);
        const availableCashUsd = Math.floor(toNumberClamped(base.cash));
        const res = terminateTalentContract(currentTalent, contractId, reason, availableCashUsd, now);
        if (!res.ok) {
          notify(res.message, { tone: 'error', category: 'system' });
          return;
        }
        const nextCash = sub(base.cash, fromNumber(res.chargeUsd));
        const { registry } = postTalentJournal(
          base,
          `TAL-TERM-${contractId}`,
          `Severance settlement for contract ${contractId}`,
          res.chargeUsd,
          now
        );
        saveTalentOfflineCache(res.state);
        persistStateCheckpoint({ ...base, cash: nextCash, corporateRegistry: registry, talentAcquisition: res.state });
        notify(res.message, { tone: 'info', category: 'system' });
      },
    }),
    [notify, persistStateCheckpoint, postTalentJournal]
  );

  const handleRedeemFounderGift = useCallback(
    (giftId: string) =>
      requestTransaction('Redeem Founder Gift', (prev) => executeCausalActionAsResult(prev, 'redeem_founder_gift', { giftId }), 'upgrade'),
    [requestTransaction]
  );

  const handleRedeemAllFounderGifts = useCallback(
    () => requestTransaction('Redeem all Founder Gifts', (prev) => executeCausalActionAsResult(prev, 'redeem_all_founder_gifts', {}), 'upgrade'),
    [requestTransaction]
  );

  const handleExecutiveInboxAction = useCallback(
    (action: (current: GameState) => { ok: boolean; message: string; state: GameState }, silent = false) => {
      const result = action(stateRef.current);
      if (!result.ok) {
        if (!silent) notify(result.message, { tone: 'error', category: 'system' });
        return;
      }
      if (!persistStateCheckpoint(result.state)) return;
      if (!silent) notify(result.message, { tone: 'success', category: 'system' });
    },
    [notify, persistStateCheckpoint]
  );

  const handleMarkExecutiveRead = useCallback(
    (messageId: string, read: boolean) =>
      handleExecutiveInboxAction((prev) => markExecutiveMessageRead(prev, messageId, read), true),
    [handleExecutiveInboxAction]
  );

  const handleMarkAllExecutiveRead = useCallback(
    () => handleExecutiveInboxAction((prev) => markAllExecutiveMessagesRead(prev)),
    [handleExecutiveInboxAction]
  );

  const handleToggleExecutiveStar = useCallback(
    (messageId: string) =>
      handleExecutiveInboxAction((prev) => toggleExecutiveMessageStar(prev, messageId), true),
    [handleExecutiveInboxAction]
  );

  const handleArchiveExecutiveMessage = useCallback(
    (messageId: string, archived: boolean) =>
      handleExecutiveInboxAction((prev) => archiveExecutiveMessage(prev, messageId, archived)),
    [handleExecutiveInboxAction]
  );

  const handleDeleteExecutiveMessage = useCallback(
    (messageId: string) =>
      handleExecutiveInboxAction((prev) => deleteExecutiveMessage(prev, messageId)),
    [handleExecutiveInboxAction]
  );

  const handleReplyExecutiveMessage = useCallback(
    (messageId: string, body: string) =>
      handleExecutiveInboxAction((prev) => replyToExecutiveMessage(prev, messageId, body)),
    [handleExecutiveInboxAction]
  );

  const handleComposeExecutiveMessage = useCallback(
    (contactId: string, subject: string, body: string) =>
      handleExecutiveInboxAction((prev) => composeExecutiveMessage(prev, contactId, subject, body)),
    [handleExecutiveInboxAction]
  );

  const handleSaveExecutiveDraft = useCallback(
    (draft: { id?: string; contactId: string; subject: string; body: string }) =>
      handleExecutiveInboxAction((prev) => saveExecutiveDraft(prev, draft)),
    [handleExecutiveInboxAction]
  );

  const handleDeleteExecutiveDraft = useCallback(
    (draftId: string) =>
      handleExecutiveInboxAction((prev) => deleteExecutiveDraft(prev, draftId)),
    [handleExecutiveInboxAction]
  );

  const handleSendExecutiveDraft = useCallback(
    (draftId: string) =>
      handleExecutiveInboxAction((prev) => sendExecutiveDraft(prev, draftId)),
    [handleExecutiveInboxAction]
  );

  const handleExecuteMerger = useCallback(
    (id: string) =>
      requestTransaction('Execute corporate merger', (prev) => executeCausalActionAsResult(prev, 'execute_merger', { mergerId: id }), 'upgrade'),
    [requestTransaction]
  );

  const handleActivateEssentialServices = useCallback(
    () => requestTransaction('Activate essential services', (prev) => executeCausalActionAsResult(prev, 'activate_essential_services', {})),
    [requestTransaction]
  );

  const handleBuildEssentialFacility = useCallback(
    (id: EssentialServiceId) =>
      requestTransaction('Build essential-service facility', (prev) => executeCausalActionAsResult(prev, 'build_essential_facility', { serviceId: id }), 'upgrade'),
    [requestTransaction]
  );

  const handleFundGovernmentBudget = useCallback(
    (fraction: number) =>
      requestTransaction('Transfer funds to public budget', (prev) => executeCausalActionAsResult(prev, 'fund_government_budget', { fraction })),
    [requestTransaction]
  );

  const handleRehabilitateEssentialFacility = useCallback(
    (id: EssentialServiceId) =>
      requestTransaction('Rehabilitate essential-service facility', (prev) => executeCausalActionAsResult(prev, 'rehabilitate_essential_facility', { serviceId: id }), 'upgrade'),
    [requestTransaction]
  );

  const handleBuildAdministrationCenter = useCallback(
    () => requestTransaction('Build public administration center', (prev) => executeCausalActionAsResult(prev, 'build_admin_center', {}), 'upgrade'),
    [requestTransaction]
  );

  const handleEssentialTaxRateChange = useCallback((rate: number) => {
    setState((prev) => {
      const res = setEssentialServicesTaxRate(prev, rate);
      if (res.message) notify(res.message);
      return res.state;
    });
  }, [notify]);

  const handleSetStrategyDoctrine = useCallback(
    (doctrineId: StrategyDoctrineId) => {
      const current = stateRef.current;
      const res = setStrategyDoctrine(current, doctrineId);
      if (!res.ok) {
        triggerFx({
          text: 'LOCKED DOCTRINE',
          tone: 'crimson',
          intensity: 'subtle',
          audio: 'error',
          pulseCash: false,
        });
        if (res.message) notify(res.message, { tone: 'warning' });
        return;
      }
      setState(res.state);
      const saved = saveCurrentGameToStorage(res.state);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
        if (res.message) notify(res.message, { tone: 'success' });
      } else {
        notify('Strategy action applied in this session, but local save failed. Use Save Now before closing.', {
          tone: 'error',
          category: 'system',
        });
      }
      triggerFx({
        text: 'DOCTRINE ACTIVE',
        subText: res.message,
        tone: 'gold',
        intensity: 'major',
        audio: 'upgrade',
        aura: true,
        pulseCash: false,
      });
    },
    [notify, triggerFx]
  );

  const handleCertifyStrategyAudit = useCallback(
    (auditId: StrategyAuditId) => {
      const auditDef = AUDIT_MAP[auditId];
      if (auditDef && auditDef.fee.m > 0) {
        requestTransaction(
          `Certify KBLI Audit: ${auditDef.title}`,
          (prev) => executeCausalActionAsResult(prev, 'certify_strategy_audit', { auditId }),
          'upgrade'
        );
        return;
      }
      const current = stateRef.current;
      const res = certifyStrategyAudit(current, auditId);
      if (!res.ok) {
        triggerFx({
          text: 'AUDIT LOCKED',
          tone: 'crimson',
          intensity: 'subtle',
          audio: 'error',
          pulseCash: false,
        });
        if (res.message) notify(res.message, { tone: 'warning' });
        return;
      }
      setState(res.state);
      const saved = saveCurrentGameToStorage(res.state);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
        if (res.message) notify(res.message, { tone: 'success' });
      } else {
        notify('Strategy action applied in this session, but local save failed. Use Save Now before closing.', {
          tone: 'error',
          category: 'system',
        });
      }
      triggerFx({
        text: 'AUDIT CERTIFIED',
        subText: '−8% Assurance Drag · +3% Valuation',
        tone: 'emerald',
        intensity: 'major',
        audio: 'upgrade',
        aura: true,
        pulseCash: false,
      });
    },
    [requestTransaction, notify, triggerFx]
  );

  const handleClaimStrategyMandate = useCallback(
    (mandateId: StrategyMandateId) => {
      const current = stateRef.current;
      const res = claimStrategyMandate(current, mandateId);
      if (!res.ok) {
        triggerFx({
          text: 'MANDATE INCOMPLETE',
          tone: 'crimson',
          intensity: 'subtle',
          audio: 'error',
          pulseCash: false,
        });
        if (res.message) notify(res.message, { tone: 'warning' });
        return;
      }
      const def = MANDATE_MAP[mandateId];
      setState(res.state);
      const saved = saveCurrentGameToStorage(res.state);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
        if (res.message) notify(res.message, { tone: 'success' });
      } else {
        notify('Strategy action applied in this session, but local save failed. Use Save Now before closing.', {
          tone: 'error',
          category: 'system',
        });
      }
      triggerFx({
        text: def ? `+${formatMoney(def.rewardCash, current.settings)}` : 'MANDATE CLAIMED',
        subText: `+${def?.rewardGlobalRevPct ?? 2}% Global Revenue`,
        tone: 'emerald',
        intensity: 'major',
        audio: 'milestone',
        aura: true,
        pulseCash: true,
      });
      showCelebration({
        kicker: 'Strategic Mandate Complete',
        title: def?.title ?? 'Mandate Claimed',
        subtitle: res.message,
        tone: 'emerald',
        intensity: 'major',
      });
    },
    [notify, triggerFx, showCelebration]
  );

  const handleSaveHybridTarget = useCallback(
    (targetPct: number) => {
      const current = stateRef.current;
      const res = setHybridReinvestTarget(current, targetPct);
      setState(res.state);
      const saved = saveCurrentGameToStorage(res.state);
      if (saved.ok) {
        saveFailureNotifiedRef.current = false;
        setLastSavedAt(saved.savedAt);
        if (res.message) notify(res.message, { tone: 'success' });
      } else {
        notify('Strategy action applied in this session, but local save failed. Use Save Now before closing.', {
          tone: 'error',
          category: 'system',
        });
      }
      triggerFx({
        text: `M→J TARGET ${targetPct}%`,
        subText: 'Hybrid reinvestment saved',
        tone: 'gold',
        intensity: 'subtle',
        audio: 'upgrade',
        pulseCash: false,
      });
    },
    [notify, triggerFx]
  );

  const handleAscend = useCallback(
    (confirmed: boolean) => {
      setState((prev) => {
        const res = performAscension(prev, confirmed);
        if (res.ok) {
          const saved = saveCurrentGameToStorage(res.state);
          if (saved.ok) {
            saveFailureNotifiedRef.current = false;
            setLastSavedAt(saved.savedAt);
            enqueueReplayableAction(res.state, {
              actionId: 'perform_ascension',
              moduleId: 'bv.prestige',
              args: { confirmed: true },
            });
            notify(res.message ?? 'Ascension complete', { tone: 'success' });
          } else {
            notify('Ascension completed in this session, but its save failed. Do not close the game until Save Now succeeds.', {
              tone: 'error',
              category: 'system',
            });
          }
          triggerFx({
            text: 'ASCENSION COMPLETE',
            subText: 'Permanent sovereign multipliers granted',
            tone: 'champagne',
            intensity: 'legendary',
            audio: 'ascend',
            point: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.42 },
            aura: true,
            skipCallout: true,
          });
          showCelebration({
            kicker: 'Sovereign Ascension',
            title: 'A New Era Begins',
            subtitle: res.message ?? 'Your legacy multipliers compound permanently.',
            tone: 'champagne',
            intensity: 'legendary',
          });
        }
        return res.state;
      });
    },
    [enqueueReplayableAction, notify, triggerFx, showCelebration]
  );

  const handleShopPurchase = useCallback((offerId: string, accountCode: string, targetId?: string) => {
    const result = purchaseShopOffer(stateRef.current, offerId, accountCode, targetId);
    if (!result.ok) {
      notify(result.message, { tone: 'warning' });
      return { ok: false, message: result.message };
    }
    if (!persistStateCheckpoint(result.state)) {
      const message = 'The purchase is active in this session, but the local save failed. Save the game before closing.';
      notify(message, { tone: 'error', category: 'system' });
      return { ok: false, message };
    }
    enqueueReplayableAction(result.state, {
      actionId: 'purchase_shop_offer',
      moduleId: 'bv.shop',
      args: { offerId, accountCode, targetId: targetId ?? null },
    });
    triggerFx({
      text: 'SHOP PURCHASE',
      tone: 'gold',
      intensity: 'subtle',
      audio: 'purchase',
      pulseCash: false,
    });
    notify(result.message, { tone: 'success', category: 'system' });
    return { ok: true, message: result.message };
  }, [enqueueReplayableAction, notify, persistStateCheckpoint, triggerFx]);

  const handleOpenChronoConsole = useCallback((tab: 'command' | 'settlement' = 'command') => {
    setChronoModalTab(tab);
    setChronoModalOpen(true);
  }, []);

  const handleExecuteChronoAction = useCallback((tierId: ChronoTierId, accountCode?: string) => {
    const result = runChronoAction(stateRef.current, tierId, accountCode, Date.now());
    if (!result.ok) {
      notify(result.message, { tone: 'warning', category: 'system' });
      return { ok: false, message: result.message };
    }
    if (!persistStateCheckpoint(result.state)) {
      const message = 'Chrono action completed in this session, but the local save failed. Retry Save Now before closing.';
      notify(message, { tone: 'error', category: 'system' });
      return { ok: false, message, settlement: result.settlement };
    }
    enqueueReplayableAction(result.state, {
      actionId: 'run_chrono_action',
      moduleId: 'bv.chrono',
      args: { tierId, accountCode: accountCode ?? null },
    });
    triggerFx({
      text: result.settlement ? 'CHRONO WARP' : 'CHRONO OVERCLOCK',
      tone: 'gold',
      intensity: 'subtle',
      audio: 'upgrade',
      pulseCash: false,
    });
    notify(result.message, { tone: 'success', category: 'system' });
    return { ok: true, message: result.message, settlement: result.settlement };
  }, [enqueueReplayableAction, notify, persistStateCheckpoint, triggerFx]);

  const handleCancelChronoOverclock = useCallback(() => {
    const result = cancelChronoOverclock(stateRef.current, Date.now());
    if (!result.ok) return { ok: false, message: result.message };
    persistStateCheckpoint(result.state);
    enqueueReplayableAction(result.state, {
      actionId: 'cancel_chrono_overclock',
      moduleId: 'bv.chrono',
      args: {},
    });
    notify(result.message, { tone: 'info', category: 'system' });
    return { ok: true, message: result.message };
  }, [enqueueReplayableAction, notify, persistStateCheckpoint]);

  const handleShopInventoryActivation = useCallback((itemId: string) => {
    const result = activateShopInventoryItem(stateRef.current, itemId, advanceTick);
    if (!result.ok) {
      notify(result.message, { tone: 'warning', category: 'system' });
      return { ok: false, message: result.message };
    }
    if (!persistStateCheckpoint(result.state)) {
      const message = 'The service ran in this session, but its completion could not be saved. Save the game before closing.';
      notify(message, { tone: 'error', category: 'system' });
      return { ok: false, message, settlement: result.settlement };
    }
    notify(result.message, { tone: 'success', category: 'system' });
    if (result.settlement) {
      setChronoModalTab('settlement');
      setChronoModalOpen(true);
    }
    return { ok: true, message: result.message, settlement: result.settlement };
  }, [notify, persistStateCheckpoint]);

  const handleBuyAndActivateShopOffer = useCallback((offerId: string, accountCode: string, targetId?: string) => {
    const purchase = purchaseShopOffer(stateRef.current, offerId, accountCode, targetId);
    if (!purchase.ok) {
      notify(purchase.message, { tone: 'warning' });
      return { ok: false, message: purchase.message };
    }
    const createdItem = purchase.state.shop?.inventory[purchase.state.shop.inventory.length - 1];
    if (!createdItem || createdItem.status !== 'AVAILABLE') {
      persistStateCheckpoint(purchase.state);
      notify(purchase.message, { tone: 'success', category: 'system' });
      return { ok: true, message: purchase.message };
    }
    const activated = activateShopInventoryItem(purchase.state, createdItem.id, advanceTick);
    if (!activated.ok) {
      persistStateCheckpoint(purchase.state);
      notify(activated.message, { tone: 'warning', category: 'system' });
      return { ok: false, message: activated.message };
    }
    if (!persistStateCheckpoint(activated.state)) {
      const message = 'Chrono Boost completed in this session, but the local save failed. Save the game before closing.';
      notify(message, { tone: 'error', category: 'system' });
      return { ok: false, message, settlement: activated.settlement };
    }
    triggerFx({
      text: 'CHRONO WARP',
      tone: 'gold',
      intensity: 'subtle',
      audio: 'upgrade',
      pulseCash: false,
    });
    notify(activated.message, { tone: 'success', category: 'system' });
    if (activated.settlement) {
      setChronoModalTab('settlement');
      setChronoModalOpen(true);
    }
    return { ok: true, message: activated.message, settlement: activated.settlement };
  }, [notify, persistStateCheckpoint, triggerFx]);

  const handleArchiveCompletedShopServices = useCallback(() => {
    const result = archiveCompletedShopServices(stateRef.current);
    if (!result.ok) return { ok: false, message: result.message };
    persistStateCheckpoint(result.state);
    notify(result.message, { tone: 'info', category: 'system' });
    return { ok: true, message: result.message };
  }, [notify, persistStateCheckpoint]);

  const handleShopServiceCancellation = useCallback((itemId: string) => {
    const result = cancelShopService(stateRef.current, itemId);
    if (!result.ok) {
      notify(result.message, { tone: 'warning', category: 'system' });
      return { ok: false, message: result.message };
    }
    if (!persistStateCheckpoint(result.state)) {
      const message = 'The service was stopped in this session, but the status could not be saved. Use Save Now before closing.';
      notify(message, { tone: 'error', category: 'system' });
      return { ok: false, message };
    }
    notify(result.message, { tone: 'success', category: 'system' });
    return { ok: true, message: result.message };
  }, [notify, persistStateCheckpoint]);

  const handleToggleShopFavorite = useCallback((offerId: string) => {
    const current = stateRef.current;
    const next = toggleShopFavorite(current, offerId);
    if (next !== current) persistStateCheckpoint(next);
  }, [persistStateCheckpoint]);

  const handleEquipShopCosmetic = useCallback((itemId: string | null) => {
    const current = stateRef.current;
    const next = equipShopCosmetic(current, itemId);
    if (next === current) return;
    if (!persistStateCheckpoint(next)) {
      notify('Cosmetic selection could not be saved. Retry Save Now before closing.', { tone: 'error', category: 'system' });
      return;
    }
    notify(itemId ? 'Founder cosmetic equipped.' : 'Founder cosmetic unequipped.', { tone: 'success', category: 'system' });
  }, [notify, persistStateCheckpoint]);

  const executeCareerAction = useCallback((
    action: (current: GameState) => ActionResult,
    replaySpec?: { actionId: string; args?: Record<string, unknown> }
  ) => {
    const current = stateRef.current;
    if (isEmploymentOnboardingGateLocked(current)) {
      setMode('employment_gate');
      notify('Accept your official TWENTY 8 employment offer first.', { tone: 'warning' });
      return;
    }
    const result = action(current);
    if (!result.ok) {
      const audited = recordCausalDomainAudit(current, {
        domain: 'career',
        moduleId: 'bv.personal_career',
        actionId: replaySpec?.actionId ?? 'career:action',
        ok: false,
        code: 'CAREER_ACTION_DENIED',
        failureCategory: 'PRECONDITION_UNMET',
        reason: result.message || 'TXT career action could not be completed.',
      });
      stateRef.current = audited;
      setState(audited);
      notify(result.message || 'TXT career action could not be completed.', { tone: 'warning' });
      return;
    }
    const audited = recordCausalDomainAudit(result.state, {
      domain: 'career',
      moduleId: 'bv.personal_career',
      actionId: replaySpec?.actionId ?? 'career:action',
      ok: true,
      code: 'CAREER_ACTION_COMMITTED',
      reason: result.message || 'TXT career action completed.',
    });
    if (!persistStateCheckpoint(audited)) return;
    if (replaySpec) {
      enqueueReplayableAction(audited, {
        actionId: replaySpec.actionId,
        moduleId: 'bv.personal_career',
        args: replaySpec.args ?? {},
      });
    }
    notify(result.message || 'TXT career action completed.', { tone: 'success', category: 'system' });
  }, [enqueueReplayableAction, notify, persistStateCheckpoint]);

  const executeDigitalBankingAction = useCallback((
    action: (current: GameState) => DigitalBankingCommandResult
  ): boolean => {
    const current = stateRef.current;
    let lastReasonCode: string | undefined;
    const outcome = executeGuardedBankingMutation({
      state: current,
      channel: 'digital_banking',
      actionLabel: 'command',
      mutate: (prev) => {
        const result = action(prev);
        if (!result.ok) {
          return { ok: false, message: result.message || 'Operasi kartu atau ATM tidak dapat diselesaikan.' };
        }
        lastReasonCode = result.reasonCode;
        const banking = prev.banking ?? createInitialBankingState();
        const financeCheck = reconcilePersonalFinance(result.personalFinance);
        const bankingCheck = reconcileBanking(banking, result.personalFinance);
        const digitalCheck = reconcileDigitalBanking(result.state, banking, result.personalFinance);
        const errors = [
          !financeCheck.ok ? 'PersonalFinance' : '',
          !bankingCheck.ok ? 'Banking' : '',
          !digitalCheck.ok ? 'DigitalBanking' : '',
        ].filter(Boolean);
        if (errors.length > 0) {
          return {
            ok: false,
            message: 'Operasi dibatalkan karena rekonsiliasi Financial Core atau Digital Banking gagal.',
            reconciliationErrors: errors,
          };
        }
        const next: GameState = {
          ...prev,
          personalFinance: result.personalFinance,
          digitalBanking: result.state,
          ...(prev.career
            ? { career: { ...prev.career, personalSavings: getPersonalFundsBalance(result.personalFinance) } }
            : {}),
        };
        return { ok: true, nextState: next, message: result.message, reasonCode: result.reasonCode };
      },
    });
    if (!outcome.ok) {
      stateRef.current = outcome.state;
      setState(outcome.state);
      notify(outcome.message, { tone: outcome.rolledBack ? 'error' : 'warning', category: 'system' });
      return false;
    }
    stateRef.current = outcome.state;
    setState(outcome.state);
    const saved = saveCurrentGameToStorage(outcome.state);
    if (saved.ok) {
      setLastSavedAt(saved.savedAt);
      notify(outcome.message || 'Operasi kartu atau ATM disimpan.', {
        tone: lastReasonCode ? 'warning' : 'success',
        category: 'system',
      });
    } else {
      notify('Operasi diterapkan pada sesi ini, tetapi penyimpanan lokal gagal. Simpan ulang sebelum menutup game.', {
        tone: 'error',
        category: 'system',
      });
    }
    return true;
  }, [notify]);

  const executeInterbankAction = useCallback((
    action: (current: GameState) => InterbankCommandResult
  ): boolean => {
    const current = stateRef.current;
    let lastReasonCode: string | undefined;
    const outcome = executeGuardedBankingMutation({
      state: current,
      channel: 'interbank',
      actionLabel: 'command',
      mutate: (prev) => {
        const result = action(prev);
        if (!result.ok) {
          return { ok: false, message: result.message || 'Instruksi jaringan antarbank tidak dapat diproses.' };
        }
        lastReasonCode = result.reasonCode;
        const banking = result.banking ?? prev.banking ?? createInitialBankingState();
        const financeCheck = reconcilePersonalFinance(result.personalFinance);
        const bankingCheck = reconcileBanking(banking, result.personalFinance);
        const digitalCheck = reconcileDigitalBanking(
          prev.digitalBanking ?? createInitialDigitalBankingState(),
          banking,
          result.personalFinance
        );
        const interbankCheck = reconcileInterbankState(
          result.state,
          banking,
          result.personalFinance
        );
        const errors = [
          !financeCheck.ok ? 'PersonalFinance' : '',
          !bankingCheck.ok ? 'Banking' : '',
          !digitalCheck.ok ? 'DigitalBanking' : '',
          !interbankCheck.ok ? 'Interbank' : '',
        ].filter(Boolean);
        if (errors.length > 0) {
          return {
            ok: false,
            message: 'Instruksi dibatalkan karena rekonsiliasi Financial Core, rekening, kartu, atau jaringan gagal.',
            reconciliationErrors: errors,
          };
        }
        const next: GameState = {
          ...prev,
          personalFinance: result.personalFinance,
          banking,
          interbank: result.state,
          ...(prev.career
            ? { career: { ...prev.career, personalSavings: getPersonalFundsBalance(result.personalFinance) } }
            : {}),
        };
        return { ok: true, nextState: next, message: result.message, reasonCode: result.reasonCode };
      },
    });
    if (!outcome.ok) {
      stateRef.current = outcome.state;
      setState(outcome.state);
      notify(outcome.message, { tone: outcome.rolledBack ? 'error' : 'warning', category: 'system' });
      return false;
    }
    stateRef.current = outcome.state;
    setState(outcome.state);
    const saved = saveCurrentGameToStorage(outcome.state);
    if (saved.ok) {
      setLastSavedAt(saved.savedAt);
      notify(outcome.message || 'Transaksi jaringan antarbank disimpan.', {
        tone: lastReasonCode ? 'warning' : 'success',
        category: 'system',
      });
    } else {
      notify('Transaksi diterapkan pada sesi ini, tetapi penyimpanan lokal gagal. Simpan ulang sebelum menutup game.', {
        tone: 'error',
        category: 'system',
      });
    }
    return true;
  }, [notify]);

  const executeWalletPaymentsAction = useCallback((
    action: (current: GameState) => WalletPaymentCommandResult
  ): boolean => {
    const current = stateRef.current;
    let lastReasonCode: string | undefined;
    const outcome = executeGuardedBankingMutation({
      state: current,
      channel: 'wallet_payments',
      actionLabel: 'command',
      mutate: (prev) => {
        const result = action(prev);
        if (!result.ok) {
          return { ok: false, message: result.message || 'Operasi wallet atau merchant tidak dapat diselesaikan.' };
        }
        lastReasonCode = result.reasonCode;
        const banking = result.banking ?? prev.banking ?? createInitialBankingState();
        const financeCheck = reconcilePersonalFinance(result.personalFinance);
        const bankingCheck = reconcileBanking(banking, result.personalFinance);
        const digitalCheck = reconcileDigitalBanking(
          prev.digitalBanking ?? createInitialDigitalBankingState(),
          banking,
          result.personalFinance
        );
        const interbankCheck = reconcileInterbankState(
          prev.interbank ?? createInitialInterbankState(),
          banking,
          result.personalFinance
        );
        const walletCheck = reconcileWalletPayments(result.state, result.personalFinance, banking);
        if (!financeCheck.ok || !bankingCheck.ok || !digitalCheck.ok ||
            !interbankCheck.ok || !walletCheck.ok) {
          const failedChecks = [
            !financeCheck.ok ? 'Finance: ' + [
              ...financeCheck.invalidTransactions,
              ...financeCheck.unbalancedJournals,
              ...financeCheck.missingJournalTransactions,
              ...financeCheck.orphanJournals,
              ...financeCheck.duplicateIdempotencyKeys,
              ...financeCheck.negativeAccountBalances,
              ...(financeCheck.balanceProjectionMismatch ? ['balance-projection-mismatch'] : []),
            ].join(', ') : '',
            !bankingCheck.ok ? 'Banking: ' + bankingCheck.errors.join(', ') : '',
            !digitalCheck.ok ? 'Digital Banking: ' + digitalCheck.errors.join(', ') : '',
            !interbankCheck.ok ? 'Interbank: ' + interbankCheck.errors.join(', ') : '',
            !walletCheck.ok ? 'Wallet: ' + walletCheck.errors.join(', ') : '',
          ].filter(Boolean);
          return {
            ok: false,
            message: 'Operasi dibatalkan karena rekonsiliasi gagal. ' + failedChecks.join(' | '),
            reconciliationErrors: failedChecks,
          };
        }
        const next: GameState = {
          ...prev,
          personalFinance: result.personalFinance,
          banking,
          walletPayments: result.state,
          ...(prev.career
            ? { career: { ...prev.career, personalSavings: getPersonalFundsBalance(result.personalFinance) } }
            : {}),
        };
        return { ok: true, nextState: next, message: result.message, reasonCode: result.reasonCode };
      },
    });
    if (!outcome.ok) {
      stateRef.current = outcome.state;
      setState(outcome.state);
      notify(outcome.message, { tone: outcome.rolledBack ? 'error' : 'warning', category: 'system' });
      return false;
    }
    stateRef.current = outcome.state;
    setState(outcome.state);
    const saved = saveCurrentGameToStorage(outcome.state);
    if (saved.ok) {
      setLastSavedAt(saved.savedAt);
      notify(outcome.message || 'Operasi wallet dan merchant disimpan.', {
        tone: lastReasonCode ? 'warning' : 'success',
        category: 'system',
      });
    } else {
      notify('Operasi diterapkan pada sesi ini, tetapi penyimpanan lokal gagal. Simpan ulang sebelum menutup game.', {
        tone: 'error',
        category: 'system',
      });
    }
    return true;
  }, [notify]);

  const executeBankingAction = useCallback((
    action: (current: GameState) => ReturnType<typeof openBankAccount>,
    replaySpec?: { actionId: string; idempotencyKey?: string; args?: Record<string, unknown> }
  ): boolean => {
    const current = stateRef.current;
    const outcome = executeGuardedBankingMutation({
      state: current,
      channel: 'banking',
      actionLabel: 'account_lifecycle',
      skipInfrastructureGate: true,
      mutate: (prev) => {
        const result = action(prev);
        if (!result.ok) {
          return { ok: false, message: result.message || 'Operasi rekening tidak dapat diselesaikan.' };
        }
        const digitalState = prev.digitalBanking;
        if (digitalState && !reconcileDigitalBanking(digitalState, result.banking, result.personalFinance).ok) {
          return {
            ok: false,
            message: 'Operasi rekening dibatalkan karena terdapat kartu atau otorisasi yang masih terhubung ke rekening ini.',
            reconciliationErrors: ['DigitalBankingLinksActive'],
          };
        }
        const next: GameState = {
          ...prev,
          personalFinance: result.personalFinance,
          banking: result.banking,
          ...(prev.career
            ? { career: { ...prev.career, personalSavings: getPersonalFundsBalance(result.personalFinance) } }
            : {}),
        };
        const withCreatorOnboarding = activateCreatorEconomyForBankAccount(next);
        return {
          ok: true,
          nextState: withCreatorOnboarding,
          message: result.message,
        };
      },
    });
    if (!outcome.ok) {
      stateRef.current = outcome.state;
      setState(outcome.state);
      notify(outcome.message, { tone: outcome.rolledBack ? 'error' : 'warning', category: 'system' });
      return false;
    }
    stateRef.current = outcome.state;
    setState(outcome.state);
    const saved = saveCurrentGameToStorage(outcome.state);
    if (saved.ok) {
      setLastSavedAt(saved.savedAt);
      if (replaySpec) {
        enqueueReplayableAction(outcome.state, {
          actionId: replaySpec.actionId,
          moduleId: 'bv.banking_core',
          idempotencyKey: replaySpec.idempotencyKey,
          args: replaySpec.args,
        });
      }
      notify(outcome.message || 'Perubahan rekening berhasil disimpan.', {
        tone: 'success',
        category: 'system',
      });
    } else {
      notify('Perubahan rekening diterapkan pada sesi ini, tetapi penyimpanan lokal gagal. Simpan ulang sebelum menutup game.', {
        tone: 'error',
        category: 'system',
      });
    }
    return true;
  }, [enqueueReplayableAction, notify]);

  const handleOpenBankAccount = useCallback((
    requestKey: string,
    institutionId: string,
    productId: string,
    consentAccepted: boolean
  ) => executeBankingAction(
    (current) => openBankAccount(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      {
        idempotencyKey: requestKey,
        institutionId,
        productId,
        postedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
        consentAccepted,
      }
    ),
    {
      actionId: 'open_bank_account',
      idempotencyKey: requestKey,
      args: { institutionId, productId, consentAccepted },
    }
  ), [executeBankingAction]);

  const handleSetPrimaryBankAccount = useCallback((accountId: string) =>
    executeBankingAction(
      (current) => setPrimaryReceivingAccount(
        current.personalFinance,
        current.banking ?? createInitialBankingState(),
        accountId
      ),
      { actionId: 'set_primary_bank_account', args: { accountId } }
    ), [executeBankingAction]);

  const handleSetBankAccountStatus = useCallback((
    accountId: string,
    status: 'ACTIVE' | 'FROZEN'
  ) => executeBankingAction(
    (current) => setBankAccountStatus(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      accountId,
      status
    ),
    { actionId: 'set_bank_account_status', args: { accountId, status } }
  ), [executeBankingAction]);

  const handleCloseBankAccount = useCallback((accountId: string) =>
    executeBankingAction(
      (current) => closeBankAccount(
        current.personalFinance,
        current.banking ?? createInitialBankingState(),
        accountId,
        getWorldTimeSnapshot(current.worldTime).calendarTimestamp
      ),
      { actionId: 'close_bank_account', args: { accountId } }
    ), [executeBankingAction]);

  const handleFxAction = useCallback((payload: BpeFxActionPayload) => {
    const current = stateRef.current;
    const bpe = current.bpe ?? createInitialBpeState();
    const nowMs = getWorldTimeSnapshot(current.worldTime).calendarTimestamp;
    const hasCompanyOwnership = hasPlayerCompanyOwnership(current);
    const activeSectorCount = computeEconomy(current).activeSectorCount;
    const policy = deriveMonetaryPolicy(buildMacroSignalFromGame({
      activeSectorCount,
      hasCompanyOwnership,
      reputationScore: 75,
    }));
    const idempotencyKey = `bpe-fx:${payload.kind.toLowerCase()}:${nowMs}:${Math.random().toString(36).slice(2, 8)}`;

    if (payload.kind === 'OPEN_VAULT') {
      const res = openFxVault(bpe.fx, payload.currency, nowMs);
      if (!res.ok) {
        notify(res.message, { tone: 'warning', category: 'system' });
        return;
      }
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, fx: res.state } },
        {
          domain: 'banking',
          moduleId: 'bv.banking_core',
          actionId: 'bpe:fx_open_vault',
          ok: true,
          code: 'FX_VAULT_OPENED',
          reason: res.message,
          transactionRef: idempotencyKey,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      if (!res.duplicate) {
        enqueueReplayableAction(next, {
          actionId: 'bpe:fx_open_vault',
          moduleId: 'bv.banking_core',
          idempotencyKey,
          timestamp: nowMs,
          args: { currency: payload.currency },
        });
      }
      notify(res.message, { tone: res.duplicate ? 'info' : 'success', category: 'system' });
      return;
    }

    if (payload.kind === 'CONVERT' && payload.bankAccountCode && payload.amountMinor && payload.amountMinor > 0n) {
      const res = payload.direction === 'FX_TO_USD'
        ? convertFxToUsd({
            fxState: bpe.fx,
            personalFinance: current.personalFinance,
            bankAccountCode: payload.bankAccountCode,
            sourceCurrency: payload.currency,
            fxAmountMinor: payload.amountMinor,
            policy,
            idempotencyKey,
            nowMs,
          })
        : convertUsdToFx({
            fxState: bpe.fx,
            personalFinance: current.personalFinance,
            bankAccountCode: payload.bankAccountCode,
            targetCurrency: payload.currency,
            usdAmountMinor: payload.amountMinor,
            policy,
            idempotencyKey,
            nowMs,
          });
      if (!res.ok) {
        notify(res.message, { tone: 'warning', category: 'system' });
        return;
      }
      const next: GameState = recordCausalDomainAudit(
        {
          ...current,
          personalFinance: res.personalFinance,
          bpe: { ...bpe, fx: res.fxState },
          ...(current.career
            ? { career: { ...current.career, personalSavings: getPersonalFundsBalance(res.personalFinance) } }
            : {}),
        },
        {
          domain: 'banking',
          moduleId: 'bv.banking_core',
          actionId: `bpe:fx_convert_${(payload.direction ?? 'USD_TO_FX').toLowerCase()}`,
          ok: true,
          code: 'FX_CONVERTED',
          reason: res.message,
          transactionRef: idempotencyKey,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: `fx_convert_${(payload.direction ?? 'USD_TO_FX').toLowerCase()}`,
        moduleId: 'bv.banking_core',
        idempotencyKey,
        timestamp: nowMs,
        args: {
          direction: payload.direction ?? 'USD_TO_FX',
          currency: payload.currency,
          bankAccountCode: payload.bankAccountCode,
          amountMinor: payload.amountMinor.toString(),
        },
      });
      notify(res.message, { tone: 'success', category: 'system' });
      return;
    }

    if (payload.kind === 'REMIT' && payload.amountMinor && payload.amountMinor > 0n) {
      const res = sendGlobalRemittance({
        fxState: bpe.fx,
        currencyCode: payload.currency,
        recipientLabel: payload.recipientLabel ?? 'Global Beneficiary',
        corridorRegion: payload.corridorRegion ?? 'Global Corridor',
        amountMinor: payload.amountMinor,
        policy,
        idempotencyKey,
        nowMs,
      });
      if (!res.ok) {
        notify(res.message, { tone: 'warning', category: 'system' });
        return;
      }
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, fx: res.fxState } },
        {
          domain: 'banking',
          moduleId: 'bv.banking_core',
          actionId: 'bpe:fx_remit',
          ok: true,
          code: 'FX_REMITTED',
          reason: res.message,
          transactionRef: idempotencyKey,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: 'bpe:fx_remit',
        moduleId: 'bv.banking_core',
        idempotencyKey,
        timestamp: nowMs,
        args: {
          currency: payload.currency,
          corridorRegion: payload.corridorRegion ?? 'Global Corridor',
          amountMinor: payload.amountMinor.toString(),
        },
      });
      notify(res.message, { tone: 'success', category: 'system' });
    }
  }, [enqueueReplayableAction, notify]);

  const handlePfmAction = useCallback((payload: BpePfmActionPayload) => {
    const current = stateRef.current;
    const bpe = current.bpe ?? createInitialBpeState();
    const banking = current.banking ?? createInitialBankingState();
    const nowMs = getWorldTimeSnapshot(current.worldTime).calendarTimestamp;

    if (payload.kind === 'PRESET' && payload.preset) {
      const nextPfm = setBudgetPreset(bpe.pfm, payload.preset);
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, pfm: nextPfm } },
        {
          domain: 'personal_finance',
          moduleId: 'bv.personal_career',
          actionId: 'pfm:preset',
          ok: true,
          code: 'PFM_PRESET_UPDATED',
          reason: `Budget plan updated to ${payload.preset.toLowerCase()}.`,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: 'pfm:preset',
        moduleId: 'bv.personal_career',
        timestamp: nowMs,
        args: { preset: payload.preset },
      });
      notify(`Budget plan updated to ${payload.preset.toLowerCase()}.`, { tone: 'success', category: 'system' });
      return;
    }
    if (payload.kind === 'CUSTOM_BUDGET') {
      const nextPfm = setCustomBudget(bpe.pfm, payload.needsPct ?? 50, payload.wantsPct ?? 30, payload.savingsPct ?? 20);
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, pfm: nextPfm } },
        {
          domain: 'personal_finance',
          moduleId: 'bv.personal_career',
          actionId: 'pfm:custom_budget',
          ok: true,
          code: 'PFM_CUSTOM_BUDGET_UPDATED',
          reason: 'Custom budget rule applied.',
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: 'pfm:custom_budget',
        moduleId: 'bv.personal_career',
        timestamp: nowMs,
        args: {
          needsPct: payload.needsPct ?? 50,
          wantsPct: payload.wantsPct ?? 30,
          savingsPct: payload.savingsPct ?? 20,
        },
      });
      notify('Custom budget rule applied.', { tone: 'success', category: 'system' });
      return;
    }
    if (payload.kind === 'UPDATE_ENVELOPE' && payload.envelopeId && payload.allocatedMinor !== undefined) {
      const snap = computePfmSnapshot({ pfm: bpe.pfm, personalFinance: current.personalFinance, banking, fxState: bpe.fx });
      const totalLiquid = snap.liquidBankUsdMinor + snap.walletUsdMinor + snap.cashOnHandUsdMinor;
      const res = updateVirtualEnvelopeAllocation({
        pfm: bpe.pfm,
        envelopeId: payload.envelopeId,
        newAllocatedMinor: payload.allocatedMinor,
        totalLiquidUsdMinor: totalLiquid,
      });
      if (!res.ok) {
        notify(res.message, { tone: 'warning', category: 'system' });
        return;
      }
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, pfm: res.pfm } },
        {
          domain: 'personal_finance',
          moduleId: 'bv.personal_career',
          actionId: 'pfm:update_envelope',
          ok: true,
          code: 'PFM_ENVELOPE_UPDATED',
          reason: res.message,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: 'pfm:update_envelope',
        moduleId: 'bv.personal_career',
        timestamp: nowMs,
        args: {
          envelopeId: payload.envelopeId,
          allocatedMinor: payload.allocatedMinor.toString(),
        },
      });
      notify(res.message, { tone: 'success', category: 'system' });
      return;
    }
    if (payload.kind === 'ADD_GOAL' && payload.goalName && payload.targetMinor && payload.targetMinor > 0n) {
      const nextPfm = addSavingsGoalEnvelope({
        pfm: bpe.pfm,
        name: payload.goalName,
        targetMinor: payload.targetMinor,
        nowMs,
      });
      const next: GameState = recordCausalDomainAudit(
        { ...current, bpe: { ...bpe, pfm: nextPfm } },
        {
          domain: 'personal_finance',
          moduleId: 'bv.personal_career',
          actionId: 'pfm:add_goal',
          ok: true,
          code: 'PFM_GOAL_ADDED',
          reason: `Savings goal "${payload.goalName}" added.`,
        }
      );
      stateRef.current = next;
      setState(next);
      saveCurrentGameToStorage(next);
      enqueueReplayableAction(next, {
        actionId: 'pfm:add_goal',
        moduleId: 'bv.personal_career',
        timestamp: nowMs,
        args: {
          goalName: payload.goalName,
          targetMinor: payload.targetMinor.toString(),
        },
      });
      notify(`Savings goal "${payload.goalName}" added.`, { tone: 'success', category: 'system' });
    }
  }, [enqueueReplayableAction, notify]);

  const handleOwnerPayout = useCallback((kind: OwnerPayoutKind, amountMinor: MinorUnits) => {
    const current = stateRef.current;
    const nowMs = getWorldTimeSnapshot(current.worldTime).calendarTimestamp;
    const idempotencyKey = `owner:${kind.toLowerCase()}:${nowMs}:${Math.random().toString(36).slice(2, 8)}`;
    const res = executeOwnerPayoutToPersonal({
      state: current,
      kind,
      amountMinor,
      idempotencyKey,
      nowMs,
    });
    if (!res.ok) {
      const audited = recordCausalDomainAudit(current, {
        domain: 'personal_finance',
        moduleId: 'bv.personal_career',
        actionId: `owner_payout:${kind.toLowerCase()}`,
        ok: false,
        code: 'OWNER_PAYOUT_DENIED',
        failureCategory: 'PRECONDITION_UNMET',
        reason: res.message,
        transactionRef: idempotencyKey,
      });
      stateRef.current = audited;
      setState(audited);
      notify(res.message, { tone: 'warning', category: 'system' });
      return;
    }
    const audited = recordCausalDomainAudit(res.state, {
      domain: 'personal_finance',
      moduleId: 'bv.personal_career',
      actionId: `owner_payout:${kind.toLowerCase()}`,
      ok: true,
      code: 'OWNER_PAYOUT_COMMITTED',
      reason: res.message,
      transactionRef: idempotencyKey,
    });
    stateRef.current = audited;
    setState(audited);
    saveCurrentGameToStorage(audited);
    enqueueReplayableAction(audited, {
      actionId: 'owner_payout',
      moduleId: 'bv.personal_career',
      idempotencyKey,
      timestamp: nowMs,
      args: { kind, amountMinor: amountMinor.toString() },
    });
    notify(res.message, { tone: 'success', category: 'system' });
  }, [enqueueReplayableAction, notify]);

  const handleBankAccountTransfer = useCallback((
    fromAccountId: string,
    toAccountId: string,
    amountUsd: number
  ) => {
    if (!Number.isFinite(amountUsd) || amountUsd <= 0 ||
        !Number.isSafeInteger(Math.round(amountUsd * 100))) {
      notify('Nominal transfer harus positif dan memiliki presisi maksimal dua angka desimal.', { tone: 'warning' });
      return false;
    }
    const normalizedAmount = Math.round(amountUsd * 100) / 100;
    const transferKey = 'bank-transfer:' + stateRef.current.personalFinance.transactions.length +
      ':' + fromAccountId + ':' + toAccountId;
    return executeBankingAction(
      (prev) => transferBankAccountFunds(
        prev.personalFinance,
        prev.banking ?? createInitialBankingState(),
        {
          idempotencyKey: transferKey,
          fromAccountId,
          toAccountId,
          amount: fromNumber(normalizedAmount),
          postedAt: getWorldTimeSnapshot(prev.worldTime).calendarTimestamp,
          description: 'Transfer internal antar rekening milik pemain',
        }
      ),
      {
        actionId: 'transfer_bank_funds',
        idempotencyKey: transferKey,
        args: { fromAccountId, toAccountId, amountUsd: normalizedAmount },
      }
    );
  }, [executeBankingAction, notify]);

  const handleAcceptTxtEmployment = useCallback(
    (payload?: EmploymentLetterAcceptPayload): { ok: boolean; message?: string } => {
      if (acceptingEmploymentRef.current) {
        return { ok: false, message: 'Employment acceptance is already processing.' };
      }
      acceptingEmploymentRef.current = true;
      try {
        const current = stateRef.current;
        const result = acceptTxtEmployment(current, payload);
        if (!result.ok) {
          // Idempotent replay: employment is already accepted and active -> unlock cleanly with zero duplicate records.
          if (result.duplicate && result.appointmentState === 'ACTIVE_EMPLOYEE') {
            setAppointmentError(null);
            setMode('playing');
            document.body.dataset.state = 'playing';
            return { ok: true, message: result.message };
          }
          const errorMsg = result.message || 'TWENTY 8 appointment could not be accepted.';
          const audited = recordCausalDomainAudit(current, {
            domain: 'career',
            moduleId: 'bv.personal_career',
            actionId: 'career:accept_offer',
            ok: false,
            code: result.duplicate ? 'CAREER_ACCEPT_DUPLICATE' : 'CAREER_ACTION_DENIED',
            failureCategory: result.duplicate ? 'IDEMPOTENCY_CONFLICT' : 'PRECONDITION_UNMET',
            reason: errorMsg,
          });
          stateRef.current = audited;
          setState(audited);
          setAppointmentError(errorMsg);
          notify(errorMsg, { tone: 'warning' });
          return { ok: false, message: errorMsg };
        }
        const now = Date.now();
        const auditedBase = recordCausalDomainAudit(result.state, {
          domain: 'career',
          moduleId: 'bv.personal_career',
          actionId: 'career:accept_offer',
          ok: true,
          code: 'CAREER_ACTION_COMMITTED',
          reason: result.message || 'TWENTY 8 appointment accepted.',
        });
        const checkpoint: GameState = {
          ...auditedBase,
          lastSavedTimestamp: now,
          highestTimestampSeen: Math.max(auditedBase.highestTimestampSeen, now),
        };
        // Durability guarantee: write accepted state to storage BEFORE committing memory state or unlocking gameplay.
        const saved = saveCurrentGameToStorage(checkpoint);
        if (!saved.ok) {
          const saveError = 'Appointment acceptance could not be saved locally. Please retry.';
          setAppointmentError(saveError);
          notify(saveError, { tone: 'error', category: 'system' });
          return { ok: false, message: saveError };
        }
        saveFailureNotifiedRef.current = false;
        stateRef.current = checkpoint;
        setState(checkpoint);
        setLastSavedAt(saved.savedAt);
        enqueueReplayableAction(checkpoint, {
          actionId: 'accept_employment_offer',
          moduleId: 'bv.personal_career',
          idempotencyKey: result.offerReferenceNumber ?? `accept-employment:${now}`,
          timestamp: now,
          args: {
            offerReferenceNumber: result.offerReferenceNumber ?? null,
            effectiveDate: result.effectiveDate ?? null,
            accepted: true,
          },
        });
        setAppointmentError(null);
        setMode('playing');
        setActiveTab('banking');
        document.body.dataset.state = 'playing';
        if (result.employeeId && result.offerReferenceNumber && result.effectiveDate) {
          setAppointmentConfirmation({
            employeeId: result.employeeId,
            offerReferenceNumber: result.offerReferenceNumber,
            effectiveDate: result.effectiveDate,
            positionTitle: 'Junior Employee',
            gradeLabel: 'Level 1',
            department: 'Operations',
            reportingManagerName: checkpoint.career?.reportingManagerName ?? 'Operations Shift Lead',
          });
        }
        notify(result.message || 'TWENTY 8 appointment accepted.', { tone: 'success', category: 'system' });
        return { ok: true, message: result.message };
      } finally {
        acceptingEmploymentRef.current = false;
      }
    },
    [enqueueReplayableAction, notify, saveCurrentGameToStorage]
  );
  const handleJoinLegacyTxtCareer = useCallback(
    () => executeCareerAction(startTxtCareerFromLegacy, { actionId: 'start_txt_career' }),
    [executeCareerAction]
  );
  const handleTxtClockIn = useCallback(
    () => executeCareerAction(clockInTxtShift, { actionId: 'clock_in_txt_shift' }),
    [executeCareerAction]
  );
  const handleTxtOvertime = useCallback(
    () => executeCareerAction(startTxtOvertime, { actionId: 'start_txt_overtime' }),
    [executeCareerAction]
  );
  const handleTxtCancelOvertime = useCallback(
    () => executeCareerAction(cancelTxtOvertime, { actionId: 'cancel_txt_overtime' }),
    [executeCareerAction]
  );
  const handleTxtClockOut = useCallback(
    () => executeCareerAction(clockOutTxtShift, { actionId: 'clock_out_txt_shift' }),
    [executeCareerAction]
  );
  const handleTxtMission = useCallback(
    (missionId: 'daily-report' | 'skills-checkpoint', answerId: string) => {
      const result = claimTxtDailyMission(stateRef.current, missionId, answerId);
      if (!result.ok) {
        notify(result.message || 'Review the assignment and try again.', { tone: 'warning' });
        return { ok: false, message: result.message, explanation: result.explanation };
      }
      if (!persistStateCheckpoint(result.state)) {
        return {
          ok: false,
          message: 'Assignment result is active in this session, but the local save failed. Use Save Now before closing.',
          explanation: result.explanation,
        };
      }
      enqueueReplayableAction(result.state, {
        actionId: 'claim_txt_daily_mission',
        moduleId: 'bv.personal_career',
        args: { missionId, answerId },
      });
      notify(result.message || 'TXT assignment settled.', { tone: 'success', category: 'system' });
      return { ok: true, message: result.message, explanation: result.explanation };
    },
    [enqueueReplayableAction, notify, persistStateCheckpoint]
  );
  const handleTxtJurisdictionChange = useCallback(
    (jurisdictionId: 'GLOBAL-REF' | 'ID-JKT' | 'US') =>
      executeCareerAction(
        (current) => setTxtCareerJurisdiction(current, jurisdictionId),
        { actionId: 'set_txt_jurisdiction', args: { jurisdictionId } }
      ),
    [executeCareerAction]
  );
  const handleTxtShiftSlotChange = useCallback(
    (slotId: 'morning' | 'midday' | 'evening' | 'night' | 'flexible') =>
      executeCareerAction(
        (current) => setTxtShiftSlot(current, slotId),
        { actionId: 'set_txt_shift_slot', args: { slotId } }
      ),
    [executeCareerAction]
  );
  const handleCreatorAccountCreate = useCallback(
    (platformId: CreatorPlatformId) =>
      executeCareerAction(
        (current) => createCreatorAccount(current, platformId),
        { actionId: 'create_creator_account', args: { platformId } }
      ),
    [executeCareerAction]
  );
  const handleCreatorActivity = useCallback(
    (platformId: CreatorPlatformId, activityId: CreatorActivityId) =>
      executeCareerAction(
        (current) => runCreatorActivity(current, platformId, activityId),
        { actionId: 'run_creator_activity', args: { platformId, activityId } }
      ),
    [executeCareerAction]
  );
  const handleCreatorPayout = useCallback(
    () => executeCareerAction(claimCreatorPayout, { actionId: 'claim_creator_payout' }),
    [executeCareerAction]
  );
  const handleFreelanceAccept = useCallback(
    (opportunityId: string) =>
      executeCareerAction(
        (current) => acceptFreelanceOpportunity(current, opportunityId),
        { actionId: 'accept_freelance_opportunity', args: { opportunityId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceCatalogueAccept = useCallback(
    (templateId: string) =>
      executeCareerAction(
        (current) => acceptFreelanceCatalogueProject(current, templateId),
        { actionId: 'accept_freelance_catalogue_project', args: { templateId } }
      ),
    [executeCareerAction]
  );
  const handleFreelancePause = useCallback(
    (contractId: string) =>
      executeCareerAction(
        (current) => pauseFreelanceContract(current, contractId),
        { actionId: 'pause_freelance_contract', args: { contractId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceResume = useCallback(
    (contractId: string) =>
      executeCareerAction(
        (current) => resumeFreelanceContract(current, contractId),
        { actionId: 'resume_freelance_contract', args: { contractId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceAdvance = useCallback(
    (contractId: string) =>
      executeCareerAction(
        (current) => advanceFreelanceContract(current, contractId),
        { actionId: 'advance_freelance_contract', args: { contractId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceSubmit = useCallback(
    (contractId: string) =>
      executeCareerAction(
        (current) => submitFreelanceContract(current, contractId),
        { actionId: 'submit_freelance_contract', args: { contractId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceCancel = useCallback(
    (contractId: string) =>
      executeCareerAction(
        (current) => cancelFreelanceContract(current, contractId),
        { actionId: 'cancel_freelance_contract', args: { contractId } }
      ),
    [executeCareerAction]
  );
  const handleFreelanceRefresh = useCallback(
    () => executeCareerAction(refreshFreelanceOpportunityBoard, { actionId: 'refresh_freelance_board' }),
    [executeCareerAction]
  );
  const handleResignAndBuyRestaurant = useCallback(
    () => requestTransaction(
      'Resign from TXT and acquire first Restaurant',
      (current) => executeCausalActionAsResult(current, 'resign_and_buy_first_restaurant', {}),
      'purchase'
    ),
    [requestTransaction]
  );
  const handleResignTxtEmployment = useCallback(
    () => executeCareerAction(resignTxtEmployment, { actionId: 'resign_txt_employment' }),
    [executeCareerAction]
  );

  const workforcePolicyHandlers = useMemo<WorkforcePolicyHandlers>(() => {
    const getPolicy = (current: GameState) => {
      const nowMs = getWorldTimeSnapshot(current.worldTime).calendarTimestamp;
      const policy = normalizeWorkforcePolicyState(
        current.workforcePolicy,
        nowMs,
        current.career?.jurisdictionId ?? 'GLOBAL-REF',
        current.career?.status
      );
      return { policy, nowMs };
    };
    const commitPolicy = (current: GameState, res: { ok: boolean; state: ReturnType<typeof normalizeWorkforcePolicyState>; message: string }) => ({
      ok: res.ok,
      state: res.ok ? { ...current, workforcePolicy: res.state } : current,
      message: res.message,
    });
    return {
      onSubmitLeave: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(
            current,
            submitPlayerLeaveRequest(policy, { ...input, idempotencyKey: `lv:${nowMs}:${input.leaveType}:${policy.leaveRequests.length}` }, nowMs)
          );
        }),
      onDecideLeave: (requestId, decision) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          const result = decidePlayerLeaveRequest(policy, requestId, decision, `${decision} via HR workflow`, nowMs);
          if (!result.ok) {
            return commitPolicy(current, result);
          }
          const req = result.state.leaveRequests.find((r) => r.requestId === requestId);
          const employeeId = current.career?.employeeId;
          let nextInbox = current.executiveInbox;
          if (req && employeeId && (decision === 'APPROVED' || decision === 'REJECTED')) {
            const mail = dispatchCorporateLifecycleEmail(
              current.executiveInbox,
              buildLeaveDecisionEmail({
                leaveRequestId: req.requestId,
                employeeId,
                recipientName: resolveTxtPlayerDisplayName(current.playerProfile),
                leaveTypeLabel: req.leaveType.replace(/_/g, ' '),
                decision,
                days: req.days,
                reason: req.decisionNote ?? undefined,
                decidedAtUtc: nowMs,
              }),
              nowMs
            );
            nextInbox = mail.inbox;
          }
          return commitPolicy(
            nextInbox ? { ...current, executiveInbox: nextInbox } : current,
            result
          );
        }),
      onCreateOvertime: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(
            current,
            createDigitalOvertimeOrder(policy, { ...input, idempotencyKey: `ot:${nowMs}:${input.hoursRequested}:${policy.overtimeOrders.length}` }, nowMs)
          );
        }),
      onConsentOvertime: (orderId, consented) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, consentToOvertimeOrder(policy, orderId, consented, nowMs));
        }),
      onApproveOvertime: (orderId) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, approveOvertimeOrder(policy, orderId, nowMs));
        }),
      onPreparePayroll: (periodKey, bonusUsd) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(
            current,
            preparePayrollRun(policy, { periodKey, idempotencyKey: `pr:${periodKey}`, bonusUsd }, nowMs)
          );
        }),
      onAdvancePayroll: (runId, target) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, advancePayrollRunStatus(policy, runId, target, nowMs));
        }),
      onSettlePayroll: (runId) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          const corpCashUsd = Math.floor(Math.max(0, toNumberClamped(current.cash)));
          const res = settlePayrollRun(policy, runId, corpCashUsd, nowMs);
          if (!res.ok || !res.funded || res.duplicate || res.settledNetUsd <= 0) {
            return { ok: res.ok, state: { ...current, workforcePolicy: res.state }, message: res.message };
          }
          const grossBN = fromNumber(res.settledGrossUsd);
          const netBN = fromNumber(res.settledNetUsd);
          const entity = current.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity' && e.isActive)
            ?? current.corporateRegistry.entities.find((e) => e.isActive);
          let nextRegistry = current.corporateRegistry;
          if (entity) {
            const jnl = postSimpleJournal(current.corporateRegistry, {
              transactionId: `txt-monthly-payroll:${runId}`,
              entityId: entity.id,
              description: `TWENTY 8 monthly payroll settlement (${runId})`,
              postedAt: nowMs,
              sourceType: 'workforce_payroll',
              debitAccount: '6110',
              creditAccount: '1010',
              amount: grossBN,
              currency: 'USD',
              reference: `PAY:${runId}`,
            });
            if (jnl.ok) nextRegistry = jnl.registry;
          }
          const credit = postPersonalCredit(current.personalFinance, {
            idempotencyKey: `txt-monthly-payroll:${runId}`,
            sourceType: 'txt-payroll',
            sourceReference: runId,
            amount: netBN,
            postedAt: nowMs,
            description: `TWENTY 8 net payroll settlement (${runId})`,
          });
          if (!credit.ok) {
            return { ok: false, state: current, message: credit.message };
          }
          const nextCash = sub(current.cash, grossBN);
          let nextInbox = current.executiveInbox;
          const employeeId = current.career?.employeeId;
          if (employeeId) {
            const deductionsUsd = Math.max(0, Math.round(res.settledGrossUsd - res.settledNetUsd));
            const mail = dispatchCorporateLifecycleEmail(
              current.executiveInbox,
              buildPayrollProcessedEmail({
                payrollEntryId: runId,
                employeeId,
                recipientName: resolveTxtPlayerDisplayName(current.playerProfile),
                periodLabel: runId,
                grossFormatted: `$${Math.round(res.settledGrossUsd).toLocaleString('en-US')}`,
                deductionsFormatted: `$${deductionsUsd.toLocaleString('en-US')}`,
                netFormatted: `$${Math.round(res.settledNetUsd).toLocaleString('en-US')}`,
                disbursedAtUtc: nowMs,
                financialTransactionId: credit.transaction?.transactionId,
              }),
              nowMs
            );
            nextInbox = mail.inbox;
          }
          return {
            ok: true,
            state: {
              ...current,
              cash: nextCash,
              corporateRegistry: nextRegistry,
              personalFinance: credit.state,
              ...(nextInbox ? { executiveInbox: nextInbox } : {}),
              career: current.career
                ? { ...current.career, personalSavings: getPersonalFundsBalance(credit.state) }
                : current.career,
              workforcePolicy: res.state,
            },
            message: res.message,
          };
        }, { actionId: 'settle_workforce_payroll', args: { runId } }),
      onBuyRestaurantKeepJob: () =>
        executeCareerAction(
          (current) => buyFirstRestaurantWhileEmployed(current),
          { actionId: 'buy_first_restaurant_while_employed' }
        ),
      onSetRestaurantMode: (mode, reservePct) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, setRestaurantOperatingMode(policy, 'restaurant', mode, reservePct, nowMs));
        }, { actionId: 'set_restaurant_operating_mode', args: { mode, reservePct } }),
      onSubmitDisclosure: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(
            current,
            submitOutsideBusinessDisclosure(
              policy,
              {
                ...input,
                entityId: `ext-${input.entityName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
                idempotencyKey: `obd:${nowMs}:${policy.disclosures.length}`,
              },
              nowMs
            )
          );
        }),
      onSimulateVendorBid: (entityId) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, reopenConflictForVendorBid(policy, entityId, true, nowMs));
        }),
      onSubmitResignation: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          const res = submitResignationCase(
            policy,
            { ...input, idempotencyKey: `rsg:${nowMs}:${policy.resignationCases.length}` },
            nowMs
          );
          return commitPolicy(current, res);
        }),
      onDecideEarlyRelease: (caseId, approved) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitPolicy(current, decideEarlyRelease(policy, caseId, approved, approved ? 'Mutual separation approved' : 'Standard notice applies', nowMs));
        }),
      onCompleteOffboarding: (caseId) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          const res = completeOffboardingAndFinalize(policy, caseId, nowMs);
          if (!res.ok) return { ok: false, state: current, message: res.message };
          let nextInbox = current.executiveInbox;
          const employeeId = current.career?.employeeId;
          if (employeeId && current.career) {
            const mail = dispatchCorporateLifecycleEmail(
              current.executiveInbox,
              buildResignationConfirmedEmail({
                employeeId,
                recipientName: resolveTxtPlayerDisplayName(current.playerProfile),
                resignedAtUtc: nowMs,
                lastPositionTitle: current.career.positionId.replace(/_/g, ' '),
                completedShifts: current.career.completedShifts,
              }),
              nowMs
            );
            nextInbox = mail.inbox;
          }
          return {
            ok: true,
            state: {
              ...current,
              workforcePolicy: res.state,
              ...(nextInbox ? { executiveInbox: nextInbox } : {}),
              career: current.career
                ? { ...current.career, status: 'RESIGNED', resignedAt: nowMs }
                : current.career,
            },
            message: res.message,
          };
        }, { actionId: 'complete_offboarding', args: { caseId } }),
      onMarkOutboxSynced: () =>
        executeCareerAction((current) => {
          const { policy } = getPolicy(current);
          let next = policy;
          for (const cmd of policy.outbox) {
            if (cmd.syncStatus === 'PENDING_SYNC') {
              next = markOutboxCommandSynced(next, cmd.idempotencyKey);
            }
          }
          return { ok: true, state: { ...current, workforcePolicy: next }, message: 'Pending offline workforce commands marked synced.' };
        }),
    };
  }, [executeCareerAction]);

  const handleOpenCareerTab = useCallback((tab: 'floor' | 'business-income' | 'exit') => {
    setCareerTabRequest((prev) => ({ tab, nonce: (prev?.nonce ?? 0) + 1 }));
    handleNavigateTab('career');
  }, [handleNavigateTab]);

  const dualRoleHandlers = useMemo<DualRoleHandlers>(() => {
    const getPolicy = (current: GameState) => {
      const nowMs = getWorldTimeSnapshot(current.worldTime).calendarTimestamp;
      const policy = normalizeWorkforcePolicyState(
        current.workforcePolicy,
        nowMs,
        current.career?.jurisdictionId ?? 'GLOBAL-REF',
        current.career?.status
      );
      return { policy, nowMs };
    };
    const commitDual = (
      current: GameState,
      res: { ok: boolean; state: ReturnType<typeof normalizeWorkforcePolicyState>; message: string }
    ) => ({
      ok: res.ok,
      state: res.ok ? { ...current, workforcePolicy: res.state } : current,
      message: res.message,
    });
    return {
      onAppointManager: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          const req = requestManagerAppointment(
            policy,
            {
              idempotencyKey: `mgr-req:${input.entityId}:${nowMs}`,
              entityId: input.entityId,
              managerId: `mgr-${input.entityId}-${(policy.managementAppointments?.length ?? 0) + 1}`,
              managerName: input.managerName,
              managerKind: input.managerKind,
              monthlyCompensationUsd: input.monthlyCompensationUsd,
              effectiveFrom: nowMs,
            },
            nowMs
          );
          if (!req.ok) return commitDual(current, req);
          const pending = req.state.managementAppointments?.find(
            (m) => m.entityId === input.entityId && m.status === 'PENDING'
          );
          if (!pending) return commitDual(current, req);
          return commitDual(current, activateManagerAppointment(req.state, pending.appointmentId, nowMs));
        }, {
          actionId: 'appoint_business_manager',
          args: {
            entityId: input.entityId,
            managerKind: input.managerKind,
            monthlyCompensationUsd: input.monthlyCompensationUsd,
          },
        }),
      onRevokeManager: (appointmentId, status) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitDual(
            current,
            revokeOrResignManagerAppointment(policy, appointmentId, status, `Manager ${status.toLowerCase()} recorded by owner`, nowMs)
          );
        }, { actionId: 'revoke_business_manager', args: { appointmentId, status } }),
      onChangeOperatingMode: (entityId, targetMode, automationLevel) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitDual(
            current,
            transitionBusinessOperatingMode(policy, entityId, targetMode, nowMs, {
              automationLevel,
              maintenanceMonthlyUsd: targetMode === 'AUTONOMOUS' ? 9_200 : undefined,
            })
          );
        }, { actionId: 'change_business_operating_mode', args: { entityId, targetMode, automationLevel } }),
      onGrantExecutiveAppointment: (input) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitDual(
            current,
            grantExecutiveAppointment(
              policy,
              {
                idempotencyKey: `exec-grant:${input.entityId}:${nowMs}`,
                ...input,
                effectiveFrom: nowMs,
              },
              nowMs
            )
          );
        }, { actionId: 'grant_executive_appointment', args: { entityId: input.entityId, executiveTitle: input.executiveTitle } }),
      onTerminateExecutiveAppointment: (appointmentId) =>
        executeCareerAction((current) => {
          const { policy, nowMs } = getPolicy(current);
          return commitDual(
            current,
            terminateExecutiveAppointment(policy, appointmentId, 'Executive appointment terminated by governance decision', nowMs)
          );
        }, { actionId: 'terminate_executive_appointment', args: { appointmentId } }),
      onOpenCareerTab: handleOpenCareerTab,
      onNavigate: handleNavigateTab,
    };
  }, [executeCareerAction, handleOpenCareerTab, handleNavigateTab]);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    persistStateCheckpoint(updateSettings(stateRef.current, partial));
  }, [persistStateCheckpoint]);

  const handleExportBackup = useCallback((): string | null => {
    const saved = persistStateCheckpoint(
      stateRef.current,
      'Could not save the latest progress before exporting the backup'
    );
    if (!saved) return null;
    return exportBackupCode(stateRef.current, rivalLeagueRef.current);
  }, [persistStateCheckpoint]);

  const handleManualSave = useCallback(() => {
    const saved = persistStateCheckpoint(stateRef.current, 'Could not write the latest checkpoint');
    if (!saved) return;
    void flushIndexedDbSaveQueue().then(() => {
      triggerFx({
        text: 'SAVED',
        tone: 'gold',
        intensity: 'subtle',
        audio: 'none',
        pulseCash: false,
      });
      notify('Empire saved and IndexedDB checkpoint committed');
    }).catch((error: unknown) => {
      const detail = error instanceof Error ? error.message : 'Unknown IndexedDB error';
      notify('Checkpoint remains in the local compatibility copy, but IndexedDB did not confirm the write. ' + detail, {
        tone: 'error',
        category: 'system',
      });
    });
  }, [notify, triggerFx, persistStateCheckpoint]);

  const handleSaveWorkspaceState = useCallback((nextState: GameState): boolean => {
    // Explicit workspace saves must persist even when background autosave is disabled.
    return persistStateCheckpoint(nextState, 'Workspace changes could not be written to local storage');
  }, [persistStateCheckpoint]);

  const handleRestoreState = useCallback((
    restored: GameState,
    restoredLeague?: LocalRivalLeagueState | null
  ): boolean => {
    if (!persistStateCheckpoint(
      stateRef.current,
      'Current progress could not be checkpointed. Restore was cancelled.'
    )) return false;

    const previousState = stateRef.current;
    const previousLeague = rivalLeagueRef.current;
    const nextLeague = restoredLeague ?? createInitialRivalLeague(
      restored.lastSavedTimestamp || Date.now()
    );

    setPendingTransaction(null);
    rivalLeagueRef.current = nextLeague;
    const persisted = persistStateCheckpoint(
      restored,
      'Restored backup could not be written to local storage. The previous empire remains active.'
    );
    if (!persisted) {
      rivalLeagueRef.current = previousLeague;
      stateRef.current = previousState;
      setState(previousState);
      return false;
    }

    const restoredNotifications = restored.notificationHistory ?? [];
    notificationsRef.current = restoredNotifications;
    setNotifications(restoredNotifications);
    setRivalLeague(nextLeague);
    saveLocalRivalLeague(nextLeague);
    return true;
  }, [persistStateCheckpoint]);

  const handleResetGame = useCallback(async (): Promise<boolean> => {
    const resetTimestamp = Math.max(
      Date.now(),
      stateRef.current.lastSavedTimestamp,
      stateRef.current.highestTimestampSeen
    ) + 1;
    const fresh = {
      ...createInitialState(resetTimestamp),
      lastSavedTimestamp: resetTimestamp,
      highestTimestampSeen: resetTimestamp,
    };
    const freshLeague = createInitialRivalLeague(resetTimestamp);
    const saved = saveGameToStorage(fresh, getBrowserSaveStorage(), freshLeague);
    if (!saved.ok) {
      notify('Reset cancelled: the new empire could not be saved. Your previous save remains intact.', {
        tone: 'error',
        category: 'system',
      });
      return false;
    }

    // Preserve recovery history unless the new primary has committed to IndexedDB.
    let primaryCommitted = false;
    try {
      await flushIndexedDbSaveQueue();
      primaryCommitted = true;
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown IndexedDB error';
      notify('New empire was written to the local compatibility copy, but IndexedDB did not confirm it. Previous recovery history is preserved. ' + detail, {
        tone: 'warning',
        category: 'system',
      });
    }

    const compatibilityPrimary = parseEnvelopeBundle(
      getBrowserSaveStorage().getItem(PRIMARY_SAVE_KEY) ?? ''
    );
    const compatibilityCommitted = compatibilityPrimary?.state.lastSavedTimestamp === saved.savedAt;
    if (!primaryCommitted && !compatibilityCommitted) {
      notify('Reset cancelled: neither IndexedDB nor the local compatibility save confirmed the new empire. Previous progress was not cleared.', {
        tone: 'error',
        category: 'system',
      });
      return false;
    }

    let historyCleared = false;
    if (primaryCommitted) {
      const localHistoryCleared = clearSaveHistory();
      try {
        await flushIndexedDbSaveQueue();
        historyCleared = localHistoryCleared;
      } catch {
        historyCleared = false;
      }
    }
    clearLocalRivalLeague();
    void getUnifiedLeaderboardController().resetLocalProjections();
    const rivalSaved = saveLocalRivalLeague(freshLeague);
    rivalLeagueRef.current = freshLeague;
    stateRef.current = fresh;

    clearOnboardingDismissed();
    setOnboardingDismissed(false);
    setPendingTransaction(null);
    setNewlyUnlockedSectors(new Set());
    fxBaselineReadyRef.current = false;
    const freshNotifications = fresh.notificationHistory ?? [];
    notificationsRef.current = freshNotifications;
    setNotifications(freshNotifications);
    setRivalLeague(freshLeague);
    setState(fresh);
    handleNavigateTab('dashboard');
    setLastSavedAt(saved.savedAt);

    if (primaryCommitted && historyCleared && rivalSaved) {
      notify('Empire reset and new progress saved');
    } else {
      notify('New empire saved locally. Previous recovery history was retained because every storage layer did not confirm reset.', {
        tone: 'warning',
        category: 'system',
      });
    }
    return true;
  }, [notify, handleNavigateTab]);

  const handleClaimOffline = useCallback(() => {
    // Offline earnings were already committed at boot/resume; celebrate claiming positive earnings.
    if (offlineReport && offlineReport.totalEarned.m > 0 && !offlineReport.isLoss) {
      triggerFx({
        tone: 'emerald',
        intensity: 'major',
        audio: 'sell',
        aura: true,
        skipCallout: true,
      });
      showCelebration({
        kicker: 'Offline Progress',
        title: `+${formatMoney(offlineReport.totalEarned, stateRef.current.settings)} Credited`,
        subtitle: 'Offline earnings successfully settled into your corporate cash reserves.',
        tone: 'emerald',
        intensity: 'major',
      });
    }
    setOfflineReport(null);
  }, [offlineReport, triggerFx, showCelebration]);

  const handleDismissOnboarding = useCallback(() => {
    setOnboardingDismissed(true);
    writeOnboardingDismissed(true);
  }, []);

  const handleRestoreOnboarding = useCallback(() => {
    clearOnboardingDismissed();
    setOnboardingDismissed(false);
    handleNavigateTab('dashboard');
  }, [handleNavigateTab]);

  const handleStartTour = useCallback(() => {
    if (isEmploymentOnboardingGateLocked(stateRef.current)) return;
    setMobileMenuOpen(false);
    setPendingTransaction(null);
    setCommandOpen(false);
    setHelpOpen(false);
    setNotificationsOpen(false);
    handleNavigateTab('dashboard');
    setTourOpen(true);
  }, [handleNavigateTab]);

  const commandItems = useMemo<CommandItem[]>(() => {
    const viewItems: CommandItem[] = getPlayerNavigationItems(hasCompanyOwnership, state.career).map((item, idx) => ({
      id: `view-${item.id}`,
      title: item.label,
      subtitle: `Navigate to ${item.label}`,
      group: 'Views',
      keywords: [item.shortLabel, item.id],
      shortcut: idx < 9 ? String(idx + 1) : item.id === 'settings' ? '0' : undefined,
      tab: item.id,
    }));
    const sectorItems: CommandItem[] = SECTORS.map((sec) => ({
      id: `sector-${sec.id}`,
      title: sec.name,
      subtitle: `Sector #${sec.order} · ${sec.tier} tier`,
      group: 'Sectors',
      keywords: [sec.shortName, sec.id, 'business', 'sector'],
      tab: 'empire',
      sectorId: sec.id,
    }));
    const researchItems: CommandItem[] = RESEARCH_BRANCHES.map((branch) => ({
      id: `research-${branch.id}`,
      title: branch.name,
      subtitle: 'Research branch · Open technology tree',
      group: 'Research',
      keywords: [branch.id, 'technology', 'science', 'research'],
      tab: 'research',
      researchBranchId: branch.id,
    }));
    const assetEmpireItems: CommandItem[] = ASSET_EMPIRE_PAGES.map((page) => ({
      id: `asset-empire-${page.id}`,
      title: `ASSET EMPIRE · ${page.label}`,
      subtitle: page.description,
      group: 'Assets',
      keywords: ['asset', 'empire', 'asset empire', page.id, page.label.toLowerCase()],
      tab: 'asset-empire',
      assetEmpirePageId: page.id,
    }));
    const actionItems: CommandItem[] = [
      {
        id: 'act-save',
        title: 'Save Empire Now',
        subtitle: 'Persist current snapshot to local storage',
        group: 'Actions',
        keywords: ['save', 'checkpoint', 'backup'],
        actionId: 'save_now',
      },
      {
        id: 'act-guide',
        title: 'Open Empire Field Manual',
        subtitle: 'Contextual mechanics reference for current module',
        group: 'Actions',
        keywords: ['help', 'guide', 'manual', 'docs'],
        shortcut: '?',
        actionId: 'open_guide',
      },
      {
        id: 'act-tour',
        title: 'Start Interactive Product Tour',
        subtitle: '5-step guided spotlight walkthrough',
        group: 'Actions',
        keywords: ['tour', 'onboarding', 'tutorial', 'walkthrough'],
        actionId: 'start_tour',
      },
      {
        id: 'act-chrono',
        title: 'Open Chrono Boost Command',
        subtitle: 'Live Overclock (2×/3×) & Deterministic Time Warps',
        group: 'Actions',
        keywords: ['chrono', 'boost', 'overclock', 'warp', 'speed', 'time'],
        actionId: 'open_chrono',
      },
      {
        id: 'act-notifications',
        title: 'Open Notification Center',
        subtitle: 'Inspect economic & system alerts',
        group: 'Actions',
        keywords: ['alerts', 'notifications', 'history', 'bell'],
        actionId: 'open_notifications',
      },
      {
        id: 'act-drip',
        title: state.corporate.dividendReinvest ? 'Turn Off DRIP Auto-Reinvest' : 'Turn On DRIP Auto-Reinvest',
        subtitle: 'Toggle Treasury yield compounding in Corporate Finance',
        group: 'Actions',
        keywords: ['drip', 'dividend', 'treasury', 'cash'],
        actionId: 'toggle_drip',
      },
      ...(economy.autoClickUnlocked
        ? [
            {
              id: 'act-autocore',
              title: state.settings.autoClickerEnabled ? 'Pause Auto Core' : 'Resume Auto Core',
              subtitle: `Toggle autonomous core clicks (${economy.autoClickRate}/s)`,
              group: 'Actions' as const,
              keywords: ['auto', 'core', 'clicker'],
              actionId: 'toggle_autoclicker' as const,
            },
          ]
        : []),
    ];
    return [...viewItems, ...sectorItems, ...researchItems, ...assetEmpireItems, ...actionItems];
  }, [state.corporate.dividendReinvest, state.settings.autoClickerEnabled, economy.autoClickUnlocked, economy.autoClickRate, hasCompanyOwnership, state.career]);

  const handleExecuteCommand = useCallback(
    (item: CommandItem) => {
      if (item.sectorId) {
        handleNavigateEmpireSector(item.sectorId);
        return;
      }
      if (item.researchBranchId) {
        handleNavigateResearchBranch(item.researchBranchId);
        return;
      }
      if (item.assetEmpirePageId) {
        handleNavigateTab('asset-empire');
        setAssetEmpirePage(item.assetEmpirePageId);
        return;
      }
      if (item.tab) {
        handleNavigateTab(item.tab);
        return;
      }
      switch (item.actionId) {
        case 'save_now':
          handleManualSave();
          break;
        case 'open_guide':
          setHelpOpen(true);
          break;
        case 'start_tour':
          handleStartTour();
          break;
        case 'open_notifications':
          setNotificationsOpen(true);
          break;
        case 'open_chrono':
          handleOpenChronoConsole('command');
          break;
        case 'toggle_drip':
          handleToggleDrip();
          break;
        case 'toggle_autoclicker':
          handleUpdateSettings({ autoClickerEnabled: !state.settings.autoClickerEnabled });
          break;
      }
    },
    [handleManualSave, handleStartTour, handleOpenChronoConsole, handleToggleDrip, handleUpdateSettings, handleNavigateTab, handleNavigateEmpireSector, handleNavigateResearchBranch, state.settings.autoClickerEnabled]
  );

  if (!saveAccess.isWriter) {
    return (
      <div className="min-h-screen bg-[#000000] text-[#FFFFFF] flex items-center justify-center px-5 py-10">
        <section className="w-full max-w-md border border-[#735D24] bg-[#101114] p-6 shadow-2xl">
          <p className="text-[10px] uppercase tracking-[0.22em] text-[#D4AF37]">Save Session Protected</p>
          <h1 className="mt-3 text-xl font-semibold text-[#FFFFFF]" style={{ fontFamily: 'var(--font-display)' }}>
            Game sedang aktif di tab lain
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#A1A1AA]">
            Tab ini berada dalam mode baca-saja. Hanya satu tab boleh menulis checkpoint agar dua sesi tidak saling menimpa.
            Tutup tab aktif sebelumnya, lalu coba sambungkan kembali.
          </p>
          <div className="mt-4 rounded border border-[#292929] bg-[#1C1C1E] p-3 text-xs text-[#A1A1AA]">
            Penyimpanan: {saveAccess.mode === 'indexeddb' ? 'IndexedDB' : 'localStorage fallback'} ·
            Status: {saveAccess.message ?? 'Writer lock dimiliki tab lain'}
          </div>
          <button
            type="button"
            onClick={requestSaveStorageRetry}
            className="mt-5 min-h-11 w-full border border-[#735D24] bg-[#D4AF37]/15 px-4 text-sm font-semibold text-[#E8C875] hover:bg-[#D4AF37]/25 cursor-pointer"
          >
            Coba Sambungkan Kembali
          </button>
        </section>
      </div>
    );
  }

  if (mode === 'title') {
    return (
      <TitleScreen
        hasSave={Boolean(initialLoad.state)}
        employmentOfferPending={employmentGateLocked}
        savedWealth={economy.totalWealth}
        settings={state.settings}
        onStart={handleStart}
      />
    );
  }

  // Mandatory Employment Onboarding Gate: block rendering of the entire primary gameplay shell
  // until the TWENTY 8 Letter of Appointment has been accepted and durably saved.
  if (mode === 'employment_gate' || employmentGateLocked) {
    return (
      <div
        data-testid="mandatory-employment-onboarding-gate"
        className="bv-app-canvas relative h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-[#000000] text-[var(--text-primary)]"
      >
        <Toaster
          position="bottom-right"
          theme="dark"
          offset={{ bottom: 68, right: 20 }}
          mobileOffset={{ bottom: 78, left: 16, right: 16 }}
          toastOptions={{
            style: {
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-gold)',
              color: 'var(--accent-champagne)',
              boxShadow: 'var(--shadow-luxury-gold)',
            },
          }}
        />
        <PwaControls />
        <EmploymentLetterModal
          playerName={resolveTxtPlayerDisplayName(state.playerProfile)}
          offer={buildTxtEmploymentOfferSummary(state)}
          onAccept={handleAcceptTxtEmployment}
          errorMessage={appointmentError}
          onClearError={() => setAppointmentError(null)}
        />
      </div>
    );
  }

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;
  const unreadInboxCount = (state.executiveInbox?.messages ?? []).filter((m) => !m.archived && !m.read).length;
  const availableGiftsCount = (state.founderGifts?.items ?? []).filter((g) => g.status === 'AVAILABLE').length;
  const playerNavItems = getPlayerNavigationItems(hasCompanyOwnership, state.career);
  const allOnboardingDone = evaluateOnboardingSteps(state, economy).every((step) => step.done);
  const savedTimeText = new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const cashFlowNegative = economy.finance.cashFlowPerSec.m < 0;
  const cashFlowText = `${cashFlowNegative ? '' : '+'}${formatMoney(economy.finance.cashFlowPerSec, state.settings)}/s`;
  const breadcrumbItems = getBreadcrumbItems({
    tab: activeTab,
    sectorId: activeTab === 'empire' && empireSectorRouteActive ? empireSector : undefined,
    researchBranchId: activeTab === 'research' && researchBranchRouteActive ? activeResearchBranch : undefined,
    profileSection: activeTab === 'profile' ? profileSection : undefined,
    assetEmpireSection: activeTab === 'asset-empire' ? assetEmpirePage : undefined,
    leaderboardSection: activeTab === 'leaderboard' ? leaderboardSection : undefined,
    hasCompany: hasCompanyOwnership,
    career: state.career,
  });

  return (
    <div className="bv-app-canvas relative h-[100dvh] max-h-[100dvh] w-full flex flex-col overflow-hidden text-[var(--text-primary)]">
      <ModuleEnvironmentBackdrop
        moduleId={activeTab}
        performanceMode={state.settings.performanceMode}
      />
      <Toaster
        position="bottom-right"
        theme="dark"
        offset={{ bottom: 68, right: 20 }}
        mobileOffset={{ bottom: 78, left: 16, right: 16 }}
        toastOptions={{
          style: {
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-gold)',
            color: 'var(--accent-champagne)',
            boxShadow: 'var(--shadow-luxury-gold)',
          },
        }}
      />
      <PwaControls />
      {appointmentConfirmation && (
        <AppointmentConfirmationModal
          details={appointmentConfirmation}
          onContinue={() => {
            setAppointmentConfirmation(null);
            handleNavigateTab('career');
          }}
        />
      )}
      {/* Full-HUD Column: Pinned Top Live Bar + Full-Width Scrollable Playstage + Floating Bottom Command Dock */}
      <div className="bv-shell-column relative z-10 w-full">
      {/* Mobile Compact Live HUD Header */}
      <header
        data-tour-target="workspace-bar-mobile"
        className="bv-mobile-header lg:hidden z-30 safe-pt flex flex-col"
      >
        <div className="min-h-[46px] px-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigateTab('dashboard')}
              aria-label="Go to HQ Dashboard"
              className="shrink-0 cursor-pointer"
            >
              <img
                src={`${import.meta.env.BASE_URL}assets/aistudio/1798801220608_08cb02c3.png`}
                alt="Beyond Vigintillion"
                className="h-8 w-8 shrink-0 object-contain"
              />
            </button>
            <div className="min-w-0">
              <div
                className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-gold-soft)] truncate origin-left leading-tight"
              >
                {formatMoney(economy.cash, state.settings)}
              </div>
              <div
                className={`font-mono tabular-nums text-[10px] truncate leading-tight ${
                  cashFlowNegative ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold)]'
                }`}
              >
                {cashFlowText}
              </div>
            </div>
          </div>

          <div className="flex items-center shrink-0">
            <ChronoHudButton state={state} onOpen={() => handleOpenChronoConsole('command')} variant="mobile" />
            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => handleNavigateTab('inbox')}
              aria-label={unreadInboxCount > 0 ? `Executive Mail (${unreadInboxCount} unread)` : 'Executive Mail'}
              className="bv-mobile-header-action relative inline-flex h-10 w-9 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer transition-colors"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              {unreadInboxCount > 0 && (
                <span className="absolute top-1 right-0.5 min-w-[14px] rounded-full bg-[var(--led-warning)] px-1 text-center font-mono text-[8px] font-bold leading-[14px] text-[#000000] tabular-nums">
                  {unreadInboxCount > 9 ? '9+' : unreadInboxCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => handleNavigateTab('gifts')}
              aria-label={availableGiftsCount > 0 ? `Founder Gifts (${availableGiftsCount} waiting)` : 'Founder Gifts'}
              className="bv-mobile-header-action relative inline-flex h-10 w-9 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer transition-colors"
            >
              <Gift className="w-4 h-4" aria-hidden="true" />
              {availableGiftsCount > 0 && (
                <span className="absolute top-1 right-0.5 min-w-[14px] rounded-full bg-[var(--accent-gold)] px-1 text-center font-mono text-[8px] font-bold leading-[14px] text-[#000000] tabular-nums">
                  {availableGiftsCount > 9 ? '9+' : availableGiftsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => setNotificationsOpen(true)}
              aria-label={unreadNotificationsCount > 0 ? `Notifications (${unreadNotificationsCount} unread)` : 'Notifications'}
              className="bv-mobile-header-action relative inline-flex h-10 w-9 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-0.5 min-w-[14px] rounded-full bg-[var(--led-warning)] px-1 text-center font-mono text-[8px] font-bold leading-[14px] text-[#000000] tabular-nums">
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => setCommandOpen(true)}
              aria-label="Quick Jump (Command Palette)"
              className="bv-mobile-header-action inline-flex h-10 w-9 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer transition-colors"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        {!isDesktopViewport && activeTab !== 'career' && (
          <div className="border-t border-[rgba(212,175,55,0.12)] bg-transparent px-2.5 py-0.5">
            <WorldClockView
              state={state}
              economy={economy}
              moduleId={activeTab}
              variant="mobile"
              evidenceOpen={worldEvidenceOpen}
              onEvidenceOpenChange={setWorldEvidenceOpen}
              onNavigate={handleNavigateTab}
            />
          </div>
        )}
      </header>

      {/* Desktop Full-Width Live HUD Header */}
      <header
        data-tour-target="workspace-bar"
        className="bv-shell-header hidden lg:flex z-20 items-center justify-between gap-3 px-5 xl:px-7"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden">
          <button
            type="button"
            onClick={() => handleNavigateTab('dashboard')}
            aria-label="Beyond Vigintillion Home"
            className="flex shrink-0 items-center gap-2 cursor-pointer"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/1798801220608_08cb02c3.png`}
              alt="Beyond Vigintillion"
              className="h-9 w-9 shrink-0 object-contain"
            />
          </button>

          <div className="flex shrink-0 items-center gap-2.5 border-r border-[var(--border-subtle)] pr-3">
            <div>
              <div
                className="font-mono tabular-nums text-xs xl:text-sm font-semibold text-[var(--accent-champagne)] leading-tight origin-left"
              >
                {formatMoney(economy.cash, state.settings)}
              </div>
              <div
                className={`font-mono tabular-nums text-[10px] leading-tight ${
                  cashFlowNegative ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold)]'
                }`}
              >
                {cashFlowText}
              </div>
            </div>
          </div>

          <nav aria-label="Breadcrumb" className="bv-breadcrumb-nav flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden text-xs text-[var(--text-secondary)]">
            {breadcrumbItems.map((crumb, index) => (
              <span key={crumb.id} className="inline-flex min-w-0 items-center gap-1.5">
                {index > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
                {crumb.kind === 'home' ? (
                  <button
                    type="button"
                    onClick={() => handleNavigateTab('dashboard')}
                    aria-current={activeTab === 'dashboard' ? 'page' : undefined}
                    className="whitespace-nowrap transition-colors hover:text-[var(--accent-gold-soft)] cursor-pointer"
                  >
                    {crumb.label}
                  </button>
                ) : crumb.kind === 'module' && crumb.tab && index < breadcrumbItems.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => handleNavigateTab(crumb.tab!)}
                    className="max-w-[9rem] truncate transition-colors hover:text-[var(--accent-gold-soft)] cursor-pointer"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span
                    aria-current={index === breadcrumbItems.length - 1 ? 'page' : undefined}
                    className={index === breadcrumbItems.length - 1 ? 'max-w-[14rem] truncate font-medium text-[var(--accent-gold-bright)]' : 'max-w-[9rem] truncate text-[var(--text-muted)]'}
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        </div>

          <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
            <ChronoHudButton state={state} onOpen={() => handleOpenChronoConsole('command')} variant="desktop" />
            {isDesktopViewport && activeTab !== 'career' && (
              <>
                <WorldClockView
                  state={state}
                  economy={economy}
                  moduleId={activeTab}
                  variant="desktop"
                  evidenceOpen={worldEvidenceOpen}
                  onEvidenceOpenChange={setWorldEvidenceOpen}
                  onNavigate={handleNavigateTab}
                />
                <span aria-hidden="true" className="h-4 w-px bg-[var(--border-subtle)]" />
              </>
            )}

            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => handleNavigateTab('inbox')}
              aria-label={unreadInboxCount > 0 ? `Executive Mail (${unreadInboxCount} unread)` : 'Executive Mail'}
              title="Executive Mail"
              className={`relative hidden lg:inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'inbox'
                  ? 'border-[var(--border-gold)] bg-[rgba(212,175,55,0.12)] text-[var(--accent-gold-bright)]'
                  : 'border-[rgba(212,175,55,0.16)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)]'
              }`}
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              {unreadInboxCount > 0 && (
                <span className="rounded-full bg-[var(--led-warning-bg)] border border-[var(--led-warning-border)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--led-warning)] tabular-nums">
                  {unreadInboxCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => handleNavigateTab('gifts')}
              aria-label={availableGiftsCount > 0 ? `Beyond Vigintillion Gift (${availableGiftsCount} available)` : 'Beyond Vigintillion Gift'}
              title="Founder Gift Vault"
              className={`relative hidden lg:inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'gifts'
                  ? 'border-[var(--border-gold)] bg-[rgba(212,175,55,0.12)] text-[var(--accent-gold-bright)]'
                  : 'border-[rgba(212,175,55,0.16)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)]'
              }`}
            >
              <Gift className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              {availableGiftsCount > 0 && (
                <span className="rounded-full bg-[var(--accent-gold)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#000000] tabular-nums">
                  {availableGiftsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-command-palette"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => setCommandOpen(true)}
              aria-label="Quick Jump (Command Palette)"
              title="Quick Jump (⌘K)"
              className="hidden lg:inline-flex min-h-[36px] items-center gap-2 rounded-[2px] border border-[rgba(212,175,55,0.16)] bg-transparent px-2.5 xl:px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="hidden xl:inline">Quick Jump</span>
              <span className="hidden xl:inline rounded-[3px] font-mono text-[10px] text-[var(--text-muted)] border border-[rgba(212,175,55,0.2)] bg-transparent px-1">
                ⌘K
              </span>
            </button>

            <button
              type="button"
              data-testid="open-notifications"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => setNotificationsOpen(true)}
              aria-label={
                unreadNotificationsCount > 0
                  ? `Open notifications (${unreadNotificationsCount} unread)`
                  : 'Open notifications'
              }
              title="Notifications"
              className="relative hidden lg:inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-[rgba(212,175,55,0.16)] bg-transparent px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              {unreadNotificationsCount > 0 && (
                <span className="rounded-full bg-[var(--led-warning-bg)] border border-[var(--led-warning-border)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--led-warning)] tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-help-manual"
              onPointerDown={() => getSovereignAudio().playTileNav()}
              onClick={() => setHelpOpen(true)}
              aria-label="Open Empire Field Manual"
              title="Guide"
              className="hidden lg:inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-[rgba(212,175,55,0.16)] bg-transparent px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span className="hidden xl:inline">Guide</span>
            </button>

            <div className="hidden sm:block">
              <DropdownMenu
                triggerLabel="Actions"
                items={[
                  {
                    id: 'dd-save',
                    label: 'Save Empire Now',
                    description: 'Write local storage checkpoint',
                    icon: <Save className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: handleManualSave,
                  },
                  {
                    id: 'dd-sound',
                    label: state.settings.soundEnabled ? 'Sound Effects: On' : 'Sound Effects: Off',
                    description: state.settings.sovereignAudioEnabled
                      ? 'Monolith Vault brass acoustics active'
                      : 'Legacy WebAudio chimes active',
                    icon: state.settings.soundEnabled
                      ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => {
                      const next = !state.settings.soundEnabled;
                      handleUpdateSettings({ soundEnabled: next });
                      if (next && state.settings.sovereignAudioEnabled) {
                        getSovereignAudio().setEnabled(true);
                        getSovereignAudio().playTileNav();
                      }
                      notify(next ? 'Sound effects enabled' : 'Sound effects muted', { category: 'system' });
                    },
                  },
                  {
                    id: 'dd-manual',
                    label: 'Empire Field Manual',
                    description: 'Contextual mechanics guide',
                    shortcut: '?',
                    icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => setHelpOpen(true),
                  },
                  {
                    id: 'dd-tour',
                    label: 'Start Interactive Tour',
                    description: '5-step spotlight walkthrough',
                    icon: <Compass className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: handleStartTour,
                  },
                  {
                    id: 'dd-settings',
                    label: 'Settings & Backups',
                    description: 'Display, telemetry & BV1 snapshots',
                    shortcut: '0',
                    icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" />,
                    onSelect: () => handleNavigateTab('settings'),
                  },
                ]}
              />
            </div>
          </div>
      </header>

      {/* Full-Width Scrollable Playstage */}
      <main
        ref={mainScrollRef}
        data-bv-scroll-container="true"
        className={`bv-playstage relative z-10 ${getPlaystagePaddingClass(activeTab)}`}
      >
        <div className={getPlaystageContentClass(activeTab)}>
        <WidgetErrorBoundary label="Active module" resetKey={activeTab}>
        <Suspense
          fallback={
            <ModuleSkeleton
              moduleId={activeTab}
              label={breadcrumbItems[breadcrumbItems.length - 1]?.label}
            />
          }
        >
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          <BvModuleFrame moduleId={activeTab}>
        {contextualShopEntry && (
          <div className="mb-2.5 flex items-center justify-between gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-[9px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">Shop</span>
              <span className="hidden sm:inline text-[var(--border-default)]" aria-hidden="true">·</span>
              <p className="truncate text-[11px] sm:text-xs text-[var(--text-secondary)]">
                Explore {contextualShopEntry.label} in the Shop catalogue.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenContextualShop(contextualShopEntry)}
              className="shrink-0 whitespace-nowrap rounded border border-[var(--border-gold)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold-soft)] transition-colors hover:bg-[var(--bg-inset)] cursor-pointer"
            >
              View Offer
            </button>
          </div>
        )}
        {activeTab === 'shop' && (
          <ShopView
            state={state}
            context={shopContext}
            onPurchase={handleShopPurchase}
            onBuyAndActivate={handleBuyAndActivateShopOffer}
            onToggleFavorite={handleToggleShopFavorite}
            onActivateItem={handleShopInventoryActivation}
            onArchiveCompleted={handleArchiveCompletedShopServices}
            onCancelService={handleShopServiceCancellation}
            onEquipCosmetic={handleEquipShopCosmetic}
            onOpenChronoConsole={() => handleOpenChronoConsole('command')}
            onReturn={() => handleNavigateTab(shopContext?.returnTo ?? 'dashboard')}
          />
        )}
        {activeTab === 'creator-economy' && (
          <CreatorEconomyView state={state} onCreateAccount={handleCreatorAccountCreate} onRunActivity={handleCreatorActivity} onClaimPayout={handleCreatorPayout}/>
        )}
        {activeTab === 'inbox' && (
          <ExecutiveInboxView
            state={state}
            focusedMessageId={focusedMessageId}
            onMarkRead={handleMarkExecutiveRead}
            onMarkAllRead={handleMarkAllExecutiveRead}
            onToggleStar={handleToggleExecutiveStar}
            onArchive={handleArchiveExecutiveMessage}
            onDelete={handleDeleteExecutiveMessage}
            onReply={handleReplyExecutiveMessage}
            onCompose={handleComposeExecutiveMessage}
            onSaveDraft={handleSaveExecutiveDraft}
            onDeleteDraft={handleDeleteExecutiveDraft}
            onSendDraft={handleSendExecutiveDraft}
            onOpenEmploymentOffer={() => {
              // Strictly reviews the pending offer modal without accepting or modifying employment state.
              if (state.career?.status === 'OFFER_PENDING') {
                handleNavigateTab('dashboard');
              } else {
                setCareerTabRequest((prev) => ({ tab: 'contract', nonce: (prev?.nonce ?? 0) + 1 }));
                handleNavigateTab('career');
              }
            }}
            onOpenCareerSection={(tab) => {
              setCareerTabRequest((prev) => ({ tab, nonce: (prev?.nonce ?? 0) + 1 }));
              handleNavigateTab('career');
            }}
            onRedeemGift={handleRedeemFounderGift}
            onOpenGiftInVault={handleOpenGiftInVault}
            onNavigate={handleNavigateTab}
          />
        )}
        {activeTab === 'npc-contacts' && (
          <NpcContactsView
            socialState={state.npcSocial ?? normalizeNpcSocialState(undefined, Date.now())}
            worldHour={getWorldTimeSnapshot(state.worldTime).hour}
            nowMs={Date.now()}
            initialNpcId={focusedNpcId}
            onDiscoverNpc={handleDiscoverNpc}
            onSaveContact={handleSaveNpcContact}
            onRemoveContact={handleRemoveNpcContact}
            onToggleFavorite={handleToggleNpcFavorite}
            onChangeContactCategory={handleChangeNpcContactCategory}
            onInteract={handleNpcInteract}
            onRespondAgency={handleRespondNpcAgency}
            onUpdateNote={handleUpdateNpcNote}
            onSelectNpcRoute={setFocusedNpcId}
          />
        )}
        {activeTab === 'gifts' && (
          <FounderGiftsView
            state={state}
            focusedGiftId={focusedGiftId}
            unreadMailCount={getUnreadExecutiveMessageCount(state.executiveInbox)}
            onOpenDispatchMail={handleOpenMessageInInbox}
            onRedeemGift={handleRedeemFounderGift}
            onRedeemAllGifts={handleRedeemAllFounderGifts}
            onNavigate={handleNavigateTab}
          />
        )}
        {activeTab === 'freelance' && (
          <FreelanceMarketplaceView
            state={state}
            onRefresh={handleFreelanceRefresh}
            onAccept={handleFreelanceAccept}
            onAcceptCatalogue={handleFreelanceCatalogueAccept}
            onAdvance={handleFreelanceAdvance}
            onPause={handleFreelancePause}
            onResume={handleFreelanceResume}
            onSubmit={handleFreelanceSubmit}
            onCancel={handleFreelanceCancel}
          />
        )}
        {activeTab === 'career' && (
          <CareerView
            state={state}
            onJoinLegacy={handleJoinLegacyTxtCareer}
            onClockIn={handleTxtClockIn}
            onClockOut={handleTxtClockOut}
            onStartOvertime={handleTxtOvertime}
            onCancelOvertime={handleTxtCancelOvertime}
            onClaimMission={handleTxtMission}
            onChangeJurisdiction={handleTxtJurisdictionChange}
            onChangeShiftSlot={handleTxtShiftSlotChange}
            onResignAndBuyRestaurant={handleResignAndBuyRestaurant}
            onNavigateEmpire={() => handleNavigateTab('empire')}
            policyHandlers={workforcePolicyHandlers}
            requestedTab={careerTabRequest}
          />
        )}
        {activeTab === 'dashboard' && (
          <DashboardView
            state={state}
            economy={economy}
            onCoreClick={handleCoreClick}
            onToggleAutoClicker={() =>
              handleUpdateSettings({ autoClickerEnabled: !state.settings.autoClickerEnabled })
            }
            onNavigate={handleNavigateTab}
            onNavigateEmpireSector={handleNavigateEmpireSector}
            onNavigateEmpireBusiness={handleNavigateEmpireBusiness}
            onNavigateResearchBranch={handleNavigateResearchBranch}
            onNavigateOperationsChain={handleNavigateOperationsChain}
            onNavigateOperationsSection={handleNavigateOperationsSection}
            onNavigateOrganizationSection={handleNavigateOrganizationSection}
            onNavigateInfrastructureSection={handleNavigateInfrastructureSection}
            onNavigateWorkforceSection={handleNavigateWorkforceSection}
            onOpenGiftInVault={handleOpenGiftInVault}
            onboardingDismissed={onboardingDismissed}
            onDismissOnboarding={handleDismissOnboarding}
            onStartTour={handleStartTour}
          />
        )}
        {activeTab === 'empire' && (
          <EmpireView
            state={state}
            economy={economy}
            selectedSector={empireSector}
            focusBusinessRequest={empireFocusBusinessRequest}
            onSelectSector={handleNavigateEmpireSector}
            onNavigate={handleNavigateTab}
            onBuyBusiness={handleBuyBusiness}
            onLevelUp={handleLevelUp}
            onOpenBranch={handleOpenBranch}
            onAdjustWorkforce={handleAdjustWorkforce}
          />
        )}
        {activeTab === 'operations' && (
          <OperationsView
            state={state}
            economy={economy}
            autoProduceEnabled={state.management.autoProduceEnabled === true}
            onToggleAutoProduce={handleToggleAutoProduce}
            onOrderBatch={handleOrderBatch}
            onLiquidateChain={handleLiquidateChain}
            onExpandStorage={handleExpandChainStorage}
            onNavigateSector={handleNavigateEmpireSector}
            onNavigate={handleNavigateTab}
            onSelectChain={handleSelectOperationsChain}
            onSetProcurement={handleSetProcurement}
            onSetStaffing={handleSetStaffing}
            onSetMarketing={handleSetMarketing}
            onMergeSector={handleMergeSector}
            focusChainRequest={operationsFocusRequest}
            focusSectionRequest={operationsFocusSectionRequest}
          />
        )}
        {activeTab === 'inventory' && (
          <InventoryView
            state={state}
            economy={economy}
            actions={inventoryActions}
            onNavigate={handleNavigateTab}
          />
        )}
        {activeTab === 'asset-empire' && (
          <AssetEmpireView
            state={state}
            activePage={assetEmpirePage}
            onSelectPage={setAssetEmpirePage}
            actions={assetEmpireActions}
            onOpenCanonicalLeaderboard={() => {
              handleNavigateTab('leaderboard');
              setLeaderboardSection('asset-empire');
            }}
          />
        )}
        {activeTab === 'workforce' && hasCompanyOwnership && (
          <WorkforceManagementView
            state={state}
            economy={economy}
            activeSection={workforceSection}
            onSelectSection={setWorkforceSection}
            onSetSchedule={handleSetWorkforceSchedule}
            onCreateRequisition={handleCreateWorkforceRequisition}
            onFillRequisition={handleFillWorkforceRequisition}
            onCreateLeaveRequest={handleCreateWorkforceLeaveRequest}
            onReviewLeaveRequest={handleReviewWorkforceLeaveRequest}
            onRecordAttendance={handleRecordWorkforceAttendance}
            onSetWageContract={handleSetWorkforceWageContract}
            onCreateOvertimeOrder={handleCreateWorkforceOvertimeOrder}
            onRecordRestBreak={handleRecordWorkforceRestBreak}
            onVerifyEmploymentTenure={handleVerifyWorkforceTenure}
            onSettlePayroll={handleSettleWorkforcePayroll}
            onConfigurePayrollPolicy={handleConfigurePayrollPolicy}
            onSetPayrollWageTemplate={handleSetPayrollWageTemplate}
            onCreateEmployee={handleCreateWorkforceEmployee}
            onTerminateEmployee={handleTerminateWorkforceEmployee}
            onClockInEmployee={handleClockInWorkforceEmployee}
            onClockOutEmployee={handleClockOutWorkforceEmployee}
            onBulkClockIn={handleBulkClockInWorkforceEmployees}
            onBulkClockOut={handleBulkClockOutWorkforceEmployees}
            onBackfillAttendance={handleBackfillWorkforceAttendance}
            onRecordEmployeeAbsence={handleRecordWorkforceEmployeeAbsence}
            onEnableFullPayroll={handleEnableFullWorkforcePayroll}
            onRunMonthlyPayroll={handleRunWorkforceMonthlyPayroll}
            onSettleMonthlyPayroll={handleSettleWorkforceMonthlyPayroll}
            enterpriseHandlers={workforceEnterpriseHandlers}
            talentHandlers={talentAcquisitionHandlers}
          />
        )}
        {activeTab === 'banking' && (
          <BankingView
            state={state}
            economy={economy}
            onOpenAccount={handleOpenBankAccount}
            onSetPrimary={handleSetPrimaryBankAccount}
            onSetAccountStatus={handleSetBankAccountStatus}
            onCloseAccount={handleCloseBankAccount}
            onTransfer={handleBankAccountTransfer}
            onDigitalCommand={executeDigitalBankingAction}
            onInterbankCommand={executeInterbankAction}
            onWalletPaymentsCommand={executeWalletPaymentsAction}
            onFxAction={handleFxAction}
            onPfmAction={handlePfmAction}
            onOwnerPayout={handleOwnerPayout}
          />
        )}
        {activeTab === 'corporate' && (
          <CorporateView
            state={state}
            economy={economy}
            onBuyInvestment={handleBuyInvestment}
            onSellInvestment={handleSellInvestment}
            onToggleDividendReinvest={handleToggleDrip}
            onBorrow={handleBorrow}
            onRepay={handleRepay}
            onAcquire={handleAcquire}
            onExecuteMerger={handleExecuteMerger}
            onCreateSubsidiary={handleCreateSubsidiary}
            onCreateInternationalInvoice={handleCreateInternationalInvoice}
            onSettleInternationalInvoice={handleSettleInternationalInvoice}
            onLaunchParallelStream={handleLaunchParallelStream}
            onSetParallelStreamStatus={handleSetParallelStreamStatus}
            onBulkSetParallelStreamStatus={handleBulkSetParallelStreamStatus}
            onPruneClosedParallelStreams={handlePruneClosedParallelStreams}
            onToggleAutonomousRevenue={handleToggleAutonomousRevenue}
            onScanAutonomousRevenue={handleScanAutonomousRevenue}
            onNavigate={handleNavigateTab}
            onOpenCorporateEngineInShop={handleOpenCorporateEngineInShop}
          />
        )}
        {activeTab === 'markets' && (
          <CapitalMarketsView state={state} economy={economy} onTrade={handleCapitalMarketTrade} onIpo={handleCapitalMarketIpo} onCancelOrder={handleCancelMarketOrder} onResolveCompliance={handleClearMarketCompliance} />
        )}
        {activeTab === 'industries' && (
          <IndustriesView
            state={state}
            economy={economy}
            onNavigateEmpire={() => handleNavigateTab('empire')}
            onNavigate={handleNavigateTab}
            onSelectSector={setEmpireSector}
          />
        )}
        {activeTab === 'global-corporate' && <GlobalCorporateUniverseView state={state} />}
        {activeTab === 'taxonomy' && (
          <GlobalTaxonomyView
            state={state}
            economy={economy}
            onNavigate={handleNavigateTab}
            onNavigateEmpireSector={handleNavigateEmpireSector}
            onSetDoctrine={handleSetStrategyDoctrine}
            onCertifyAudit={handleCertifyStrategyAudit}
            onClaimMandate={handleClaimStrategyMandate}
            onSaveHybridTarget={handleSaveHybridTarget}
          />
        )}
        {activeTab === 'infrastructure' && (
          <EssentialServicesView
            state={state}
            economy={economy}
            onActivate={handleActivateEssentialServices}
            onBuild={handleBuildEssentialFacility}
            onRehabilitate={handleRehabilitateEssentialFacility}
            onFundBudget={handleFundGovernmentBudget}
            onBuildAdministration={handleBuildAdministrationCenter}
            onTaxRateChange={handleEssentialTaxRateChange}
            onNavigate={handleNavigateTab}
            onNavigateSector={handleNavigateEmpireSector}
            focusSection={infrastructureSection}
            onSelectSection={setInfrastructureSection}
          />
        )}
        {activeTab === 'upgrades' && (
          <UpgradesView state={state} economy={economy} onBuyUpgrade={handleBuyUpgrade} />
        )}
        {activeTab === 'research' && (
          <ResearchView
            state={state}
            economy={economy}
            activeBranchId={activeResearchBranch}
            onActiveBranchChange={handleNavigateResearchBranch}
            onBuildFacility={handleBuildResearchFacility}
            onOrderMaterial={handleOrderResearchMaterial}
            onStartResearch={handleStartResearch}
          />
        )}
        {activeTab === 'map' && (
          <WorldMapView
            state={state}
            economy={economy}
            rivalLeague={rivalLeague}
            onCreateSubsidiary={handleCreateSubsidiary}
            onNavigate={handleNavigateTab}
          />
        )}
        {activeTab === 'expansion' && (
          <ExpansionView
            state={state}
            economy={economy}
            onBuyExpansion={handleBuyExpansion}
            onNavigate={handleNavigateTab}
          />
        )}
        {activeTab === 'prestige' && (
          <PrestigeView state={state} economy={economy} onAscend={handleAscend} />
        )}
        {activeTab === 'achievements' && <AchievementsView state={state} economy={economy} />}
        {activeTab === 'statistics' && <StatisticsView state={state} economy={economy} />}
        {activeTab === 'leaderboard' && (
          <LeaderboardView
            state={state}
            economy={economy}
            league={rivalLeague}
            activeBoard={leaderboardSection}
            onSelectBoard={setLeaderboardSection}
          />
        )}
        {activeTab === 'profile' && (
          hasCompanyOwnership && state.career?.status === 'ACTIVE'
            ? <DualRoleProfileShell
                state={state}
                handlers={dualRoleHandlers}
                employeeView={
                  <PersonalProfileView
                    state={state}
                    economy={economy}
                    onSaveState={handleSaveWorkspaceState}
                    onNavigate={handleNavigateTab}
                    activeProfileSection={profileSection}
                    onProfileSectionChange={setProfileSection}
                    onAcceptTxtOffer={handleAcceptTxtEmployment}
                    onJoinLegacyTxt={handleJoinLegacyTxtCareer}
                    onClockInTxt={handleTxtClockIn}
                    onResignAndBuyRestaurant={handleResignAndBuyRestaurant}
                    activeOwnerUserId={activeAuthUserId}
                  />
                }
                executiveView={
                  <ExecutiveProfileView
                    state={state}
                    economy={economy}
                    onSaveState={handleSaveWorkspaceState}
                    onNavigate={handleNavigateTab}
                    activeProfileSection={profileSection}
                    onProfileSectionChange={setProfileSection}
                    onResignTxtEmployment={handleResignTxtEmployment}
                    onOpenResignFlow={() => handleOpenCareerTab('exit')}
                    onNavigateOrganizationSection={handleNavigateOrganizationSection}
                    activeOwnerUserId={activeAuthUserId}
                  />
                }
              />
            : hasCompanyOwnership
              ? <ExecutiveProfileView
                  state={state}
                  economy={economy}
                  onSaveState={handleSaveWorkspaceState}
                  onNavigate={handleNavigateTab}
                  activeProfileSection={profileSection}
                  onProfileSectionChange={setProfileSection}
                  onResignTxtEmployment={handleResignTxtEmployment}
                  onOpenResignFlow={() => handleOpenCareerTab('exit')}
                  onNavigateOrganizationSection={handleNavigateOrganizationSection}
                  activeOwnerUserId={activeAuthUserId}
                />
              : <PersonalProfileView
                  state={state}
                  economy={economy}
                  onSaveState={handleSaveWorkspaceState}
                  onNavigate={handleNavigateTab}
                  activeProfileSection={profileSection}
                  onProfileSectionChange={setProfileSection}
                  onAcceptTxtOffer={handleAcceptTxtEmployment}
                  onJoinLegacyTxt={handleJoinLegacyTxtCareer}
                  onClockInTxt={handleTxtClockIn}
                  onResignAndBuyRestaurant={handleResignAndBuyRestaurant}
                  activeOwnerUserId={activeAuthUserId}
                />
        )}
        {activeTab === 'organization' && hasCompanyOwnership && (
          <OrganizationView
            state={state}
            economy={economy}
            onSaveState={handleSaveWorkspaceState}
            onNavigate={handleNavigateTab}
            onNavigateSector={handleNavigateEmpireSector}
            activeSection={organizationSection}
            onSectionChange={setOrganizationSection}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsView
            state={state}
            lastSavedAt={lastSavedAt}
            onUpdateSettings={handleUpdateSettings}
            onManualSave={handleManualSave}
            onExportBackup={handleExportBackup}
            onRestoreState={handleRestoreState}
            onResetGame={handleResetGame}
            onNotify={notify}
            onStartTour={handleStartTour}
            onOpenManual={() => setHelpOpen(true)}
            onRestoreOnboarding={onboardingDismissed && !allOnboardingDone ? handleRestoreOnboarding : undefined}
            saveStorageAccess={saveAccess}
          />
        )}
          </BvModuleFrame>
        </motion.div>
        </Suspense>
        </WidgetErrorBoundary>
        </div>
      </main>

      <HudCommandDock
        items={playerNavItems}
        activeTab={activeTab}
        hubOpen={mobileMenuOpen}
        netWealthText={formatMoney(economy.totalWealth, state.settings)}
        cashFlowText={cashFlowText}
        cashFlowNegative={cashFlowNegative}
        savedTimeText={savedTimeText}
        scrolledDown={scrolledDown}
        unreadInboxCount={unreadInboxCount}
        availableGiftsCount={availableGiftsCount}
        newlyUnlockedSectorsCount={newlyUnlockedSectors.size}
        onNavigate={handleNavigateTab}
        onToggleHub={() => setMobileMenuOpen((v) => !v)}
        onSave={handleManualSave}
        onScrollTop={() => mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
      />
      </div>

      <TacticalCommandHub
        open={mobileMenuOpen}
        items={playerNavItems}
        activeTab={activeTab}
        performanceMode={state.settings.performanceMode}
        unreadInboxCount={unreadInboxCount}
        availableGiftsCount={availableGiftsCount}
        newlyUnlockedSectors={newlyUnlockedSectors}
        onClose={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigateTab}
        onOpenSearch={() => setCommandOpen(true)}
        onOpenManual={() => setHelpOpen(true)}
        onStartTour={handleStartTour}
        onSave={handleManualSave}
      />

      {pendingTransaction && pendingPreview && (
        <OverlayPortal>
          <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPendingTransaction(null);
          }}
        >
          <section
            ref={pendingTxRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="transaction-preview-title"
            tabIndex={-1}
            className="hud-panel-gold hud-brackets w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl focus:outline-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--accent-gold)]">Financial impact review</p>
                <h2 id="transaction-preview-title" className="mt-1 text-lg font-semibold text-[var(--accent-gold-soft)]" style={{ fontFamily: 'var(--font-display)' }}>
                  {pendingTransaction.title}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Values below compare economic metrics before and after this transaction.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTransaction(null)}
                aria-label="Close transaction preview"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {!pendingPreview.result.ok || !pendingPreview.after ? (
              <div className="mt-5 border border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] p-3 text-sm text-[var(--led-critical)]">
                {pendingPreview.result.message ?? 'This transaction no longer meets requirements. Close the preview and review current conditions.'}
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    ['Cash movement', pendingPreview.cashDelta],
                    ['Asset movement', pendingPreview.assetsDelta],
                    ['Total wealth movement', pendingPreview.wealthDelta],
                    ['Net equity movement', sub(pendingPreview.after.finance.netEquity, economy.finance.netEquity)],
                    ['Revenue / sec', sub(pendingPreview.after.revenuePerSec, economy.revenuePerSec)],
                    ['Expenses / sec', pendingPreview.expensesDelta],
                    ['Net income / sec', pendingPreview.netIncomeDelta],
                    ['Operating cash flow / sec', pendingPreview.cashFlowDelta],
                  ].map(([label, value]) => (
                    <div key={label as string} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                      <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">{label as string}</div>
                      <div className={`mt-1 font-mono tabular-nums text-sm ${
                        label === 'Expenses / sec'
                          ? (value as ReturnType<typeof sub>).m > 0 ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold-bright)]'
                          : (value as ReturnType<typeof sub>).m < 0 ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold-bright)]'
                      }`}>
                        {formatSignedMoney(value as ReturnType<typeof sub>, state.settings)}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)]">Estimated payback</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-medium text-[var(--text-primary)]">
                    {pendingPreview.payback !== null && Number.isFinite(pendingPreview.payback)
                      ? formatDuration(Math.ceil(pendingPreview.payback))
                      : pendingPreview.cashDelta.m >= 0
                        ? 'No upfront cash outflow to recover.'
                        : 'No recurring net income gain yet to estimate payback.'}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Payback compares upfront cash outflow against recurring net income gain per second. This is a static estimate, not a guaranteed return.
                  </p>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Asset purchases reduce cash while potentially increasing owned assets; loans increase both cash and debt. Therefore, cash movement does not equal profit.
                </p>
              </>
            )}

            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingTransaction(null)}
                className="min-h-[40px] border border-[var(--border-default)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pendingPreview.result.ok || !pendingPreview.after}
                onClick={handleConfirmTransaction}
                className="min-h-[40px] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[#000000] hover:bg-[var(--accent-gold-bright)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer transition-colors"
              >
                Confirm transaction
              </button>
            </div>
          </section>
          </div>
        </OverlayPortal>
      )}

      {/* Legacy inline toast removed in favor of stacked Sonner Toaster */}

      {scrolledDown && (
        <button
          type="button"
          onClick={() => mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="bv-floating-icon-action lg:hidden fixed bottom-[4.75rem] right-4 z-30 inline-flex h-11 w-11 items-center justify-center transition-colors cursor-pointer"
        >
          <ArrowUp className="bv-icon" aria-hidden="true" />
        </button>
      )}

      <CommandPalette
        open={commandOpen}
        items={commandItems}
        onClose={() => setCommandOpen(false)}
        onExecute={handleExecuteCommand}
      />

      <ChronoConsoleModal
        open={chronoModalOpen}
        initialTab={chronoModalTab}
        state={state}
        onClose={() => setChronoModalOpen(false)}
        onExecuteTier={handleExecuteChronoAction}
        onCancelOverclock={handleCancelChronoOverclock}
        onActivateShopVoucher={handleShopInventoryActivation}
      />

      <NotificationCenter
        open={notificationsOpen}
        notifications={notifications}
        onClose={() => setNotificationsOpen(false)}
        onMarkAllRead={() => applyNotificationHistoryUpdate(markAllNotificationsRead, true)}
        onMarkRead={(id) => applyNotificationHistoryUpdate((prev) => markNotificationRead(prev, id), true)}
        onClearAll={() => applyNotificationHistoryUpdate(() => [], true)}
        onNavigate={(tab) => handleNavigateTab(tab)}
      />

      <ContextualHelpDrawer
        open={helpOpen}
        activeTab={activeTab}
        onClose={() => setHelpOpen(false)}
        onStartTour={handleStartTour}
      />

      <ProductTourOverlay
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        availableViewsCount={playerNavItems.length}
        sectorCount={SECTORS.length}
      />

      {offlineReport && (
        <Suspense fallback={null}>
          <OfflineReportModal
            report={offlineReport}
            settings={state.settings}
            onDismiss={handleClaimOffline}
          />
        </Suspense>
      )}
      <FeedbackFxOverlay
        bursts={fxBursts}
        callouts={fxCallouts}
        aura={fxAura}
        celebration={blockingOverlayOpen ? null : activeCelebration}
        onDismissCelebration={dismissCelebration}
        onNavigateCelebration={(tab, sectorId) => {
          if (tab === 'empire' && sectorId) {
            handleNavigateEmpireSector(sectorId as SectorId);
          } else {
            handleNavigateTab(tab);
          }
        }}
      />
    </div>
  );
}
