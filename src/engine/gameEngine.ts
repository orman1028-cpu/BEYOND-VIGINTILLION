import { createInitialPersonalFinanceState, getPersonalFundsBalance } from './finance/core';
import { createInitialShopState } from './shop';
import {
  createInitialChronoBoostState,
  executeChronoAction,
  type ChronoActionResult,
  type ChronoTierId,
} from './chronoBoost';
import {
  advanceParallelOperations,
  createInitialParallelOperationsState,
  reconcileAutonomousCorporateRevenue,
  resetParallelOperationsForAscension,
} from './parallelOperations';
import { createInitialBankingState } from './finance/banking';
import { advanceAssetEmpireTick, createInitialAssetEmpireState } from '../assetEmpire/engine';
import { createInitialInterbankState } from './finance/interbank';
import { createInitialWalletPaymentsState } from './finance/walletPayments';
import {
  createInitialDigitalBankingState,
  expireCardAuthorizations,
  expireDebitCards,
} from './finance/digitalBanking';
import {
  add,
  formatBN,
  fromNumber,
  div,
  gt,
  gte,
  max,
  min,
  floor,
  isValidBN,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
} from './bigNum';
import { EXPANSION_MAP } from './data/expansions';
import { createInitialResearchState, RESEARCH_NODES } from './data/research';
import { advanceWorldTime, createInitialWorldTimeState } from './worldTime';
import {
  createInitialCareerState,
  contributeTxtSavings,
  DEFAULT_TXT_OFFER_VERSION,
  resolveTxtCalendarId,
  resolveTxtPlayerDisplayName,
} from './career';
import {
  BusinessCalendarService,
  createInitialCorporateCalendarState,
} from './calendar';
import { createInitialFreelanceMarketState } from './freelanceMarketplace';
import { advanceCreatorEconomy, createInitialCreatorEconomyState } from './creatorEconomy';
import { createInitialFounderGiftState } from './founderGifts';
import {
  buildOfferCreatedEmail,
  createInitialExecutiveInboxState,
  dispatchCorporateLifecycleEmail,
} from './executiveInbox';
import { createInitialNpcSocialState } from './npc/socialEngine';
import { createInitialTalentAcquisitionState } from './talent/talentEngine';
import {
  createInitialWorkforcePolicyState,
  normalizeWorkforcePolicyState,
  setRestaurantOperatingMode,
  submitOutsideBusinessDisclosure,
} from './workforcePolicy/policyEngine';
import {
  activateManagerAppointment,
  registerBusinessOwnership,
  requestManagerAppointment,
} from './workforcePolicy/dualRoleEngine';
export {
  acceptFreelanceOpportunity,
  acceptFreelanceCatalogueProject,
  advanceFreelanceContract,
  pauseFreelanceContract,
  resumeFreelanceContract,
  submitFreelanceContract,
  cancelFreelanceContract,
  refreshFreelanceOpportunityBoard,
} from './freelanceMarketplace';
export {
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
  resolveClockInEligibility,
  authorizeTxtOffScheduleAssignment,
  evaluateEmploymentOnboardingGate,
  isEmploymentOnboardingGateLocked,
  assertEmploymentOnboardingUnlocked,
  resolveEntryScreenMode,
  type EmploymentOnboardingGateStatus,
  type EmploymentOnboardingGateResult,
  type EntryScreenMode,
} from './career';
import { advanceCapitalMarkets, createInitialCapitalMarketsState, settleCapitalMarketDividends } from './capitalMarkets';
import { advanceMarketMicrostructure } from './marketMicrostructure';
export { submitMarketOrder, cancelPlayerMarketOrder, clearMarketComplianceCase } from './marketMicrostructure';
export { executeCapitalMarketTrade, launchCapitalMarketIpo } from './capitalMarkets';
import { createInitialCorporateRegistryState, createExternalCounterpartyRecord, createSubsidiaryRecord } from './regulatory/registry';
import { postCapitalInvestmentJournal, postInventoryLiquidationJournal, postOperatingPeriodJournal, postSimpleJournal } from './regulatory/accounting';
import { issueTradeInvoice, settleTradeInvoice } from './regulatory/trade';
import { evaluateRegulatoryTransaction } from './regulatory/evaluator';
import { BASE_BENCHMARK_INTEREST_RATE_PCT } from './businessReality';
import { BUSINESS_MAP, SECTOR_MAP } from './data/industries';
import {
  ACHIEVEMENTS,
  getMaxReachedDynamicMilestoneIndex,
  WEALTH_MILESTONES,
} from './data/milestones';
import {
  MARKETING_TIERS,
  PROCUREMENT_TIERS,
  STAFFING_LEVELS,
  SUPPLY_CHAIN_MAP,
  SUPPLY_CHAINS,
} from './data/supplyChain';
import { UPGRADE_MAP } from './data/upgrades';
import { getMaxPurchasableBusinessQuantity } from './businessCardMetrics';
import {
  computeEconomy,
  getBusinessBranchCost,
  getBusinessLevelCost,
  getBusinessUnitBasePrice,
  getBusinessUnitCost,
  getHoldingMergerCost,
} from './economy';
import {
  advanceEssentialServicesState,
  createInitialEssentialServicesState,
  getEssentialSupplyChainFactors,
  resetEssentialServicesForAscension,
} from './essentialServices';
export {
  activateEssentialServices,
  buildAdministrationCenter,
  buildEssentialFacility,
  fundGovernmentBudget,
  getAdministrationCenterCost,
  getEssentialFacilityRehabilitationCost,
  getTaxPolicyEffects,
  rehabilitateEssentialFacility,
  setEssentialServicesTaxRate,
  setEssentialServicesPopulation,
} from './essentialServices';
import { calculatePrestigePreview } from './prestige';
import { getBusinessReferenceCurrencyCompatible, getCatalogInvestmentPrice, isCatalogInvestmentCurrencyCompatible } from './globalBusinessValuation';
import { advanceResearch, getResearchNodeReadiness, resetResearchForAscension, startResearch } from './research';
export { buildResearchFacility, orderResearchMaterials, startResearch } from './research';
import { buildEconomyRequirementContext, evaluateRequirements } from './requirements';
import { checkParentEntityCompliance } from './causal/compliance';
import { causalRegistry } from './causal/causalRegistry';
import {
  advanceCausalWorldSimulation,
  createInitialCausalWorldSimulationState,
} from './causal/eventPropagation';
import {
  advanceUniversalInventoryTick,
  createInitialUniversalInventoryState,
  syncLegacyStateToUniversalInventory,
} from './inventory';
import {
  createInitialReserveManagementState,
  reconcileReserveSystemIntegrity,
  refreshBrmsAiRecommendations,
} from './reserve';
import { buildAchievementRequirementContext } from './AchievementProgress';
import { applyWorkforceHiring, createInitialWorkforceState, evaluateWorkforceHiring, getBusinessAssignedWorkers, getBusinessWorkforceMetrics, getRoleEducation, JOB_ROLES } from './workforce';
import {
  createInitialWorkforceManagementState,
  getCurrentWorkforceDay,
  getWorkforceAnnualLeaveUsage,
  getWorkforceActiveLeaveCount,
} from './workforceManagement';
import {
  WORKFORCE_LEAVE_CATALOG,
  advanceWorkforceDailyTick,
  getEnterprise,
  getSickLeavePayFactorPct,
  getWorkforceLongServiceEligibleCount,
  hasLongServiceLeaveInCycle,
  isProtectedStatutoryLeave,
} from './workforceEnterprise';
import {
  addWorkforceEmploymentCohort,
  getWorkforceAnnualLeaveEligibleCount,
  invalidateWorkforceEmploymentTenure,
  validateWorkforceBusinessSchedule,
} from './workforceLegal';
export {
  setWorkforceWageContract,
  createWorkforceOvertimeOrder,
  recordWorkforceRestBreak,
  verifyWorkforceEmploymentTenure,
  settleWorkforceOvertimePayroll,
} from './workforceLegal';
import { DEFAULT_SETTINGS, SAVE_SCHEMA_VERSION } from './saveManager';
import { advanceOrganizationSimulation, createInitialOrganizationState, createInitialPlayerProfile, isExecutiveDeployed, recordOrganizationDecision, resetOrganizationForAscension } from './organization';
import {
  applyCertifyStrategyAudit,
  applyClaimStrategyMandate,
  applyHybridReinvestTarget,
  applySetStrategyDoctrine,
  createInitialStrategyLabState,
  resetStrategyLabForAscension,
} from './strategyLab';
import {
  accrueUnpaidDebtInterest,
  advanceInvestmentCompounding,
  createInitialCorporateState,
  getFacilityAvailableCredit,
} from './corporate';
import {
  ACQUISITION_MAP,
  CORPORATE_MERGER_MAP,
  DEBT_FACILITY_MAP,
  INVESTMENT_MAP,
} from './data/corporate';
import {
  AUTO_PRODUCE_RESTOCK_THRESHOLD,
  advanceSupplyChains,
  createInitialManagementState,
  createInitialSupplyChainState,
} from './supplyChain';
import type {
  DebtFacilityId,
  GameSettings,
  GameState,
  InvestmentId,
  MarketingTier,
  OfflineReport,
  ProcurementTier,
  SectorId,
  StaffingLevel,
  StrategyAuditId,
  WorkforceBusinessSchedule,
  WorkforceLeaveStatus,
  WorkforceLeaveType,
  WorkforceAttendanceStatus,
  StrategyDoctrineId,
  StrategyMandateId,
  SupplyChainId,
  SupplyChainMetrics,
} from './types';
import type { JurisdictionId, RegulatoryTransactionRequest, RegulatoryTransactionResult, InvoiceDirection } from './regulatory/types';
import type { BigNum } from './bigNum';

export interface IssueInternationalInvoiceActionInput {
  entityId: string;
  direction: InvoiceDirection;
  counterpartyName: string;
  counterpartyJurisdiction: JurisdictionId;
  flowType: RegulatoryTransactionRequest['flowType'];
  netAmount: BigNum;
  currency: string;
  fxRateToFunctional: number;
  fxRateToUSD: number;
  vatTreatment: NonNullable<RegulatoryTransactionRequest['vatTreatment']>;
  vatCategory?: string;
  hsCode?: string;
  incoterm?: RegulatoryTransactionRequest['incoterm'];
  dueInDays: number;
  complianceAcknowledged: boolean;
  servicePerformedInPayerJurisdiction: boolean;
}

export interface SettleInternationalInvoiceActionInput {
  invoiceId: string;
  foreignAmount: BigNum;
  withholdingAmount: BigNum;
  fxRateToFunctional: number;
  fxRateToUSD: number;
}

export interface ActionResult {
  state: GameState;
  ok: boolean;
  message?: string;
  unlockedItems?: string[];
}

function firstUnmetMessage(
  ev: { met: boolean; items: Array<{ met: boolean; label: string; targetFormatted: string }> },
  fallback: string
): string {
  const missing = ev.items.find((i) => !i.met);
  if (!missing) return fallback;
  return `Requires: ${missing.label} (${missing.targetFormatted})`;
}

export function createInitialState(now: number = Date.now()): GameState {
  const initialFounderGifts = createInitialFounderGiftState(now);
  const initialProfile = createInitialPlayerProfile(now);
  const initialCareer = createInitialCareerState(now, 'OFFER_PENDING');
  const initialCorporateCalendar = createInitialCorporateCalendarState(now);
  const calendarConfig = BusinessCalendarService.resolveCalendarConfig(
    resolveTxtCalendarId(initialCareer.jurisdictionId),
    initialCorporateCalendar.configs
  );
  const baseInbox = createInitialExecutiveInboxState(now, initialFounderGifts.items[0]);
  const offerRef = initialCareer.offerReferenceNumber ?? `TXT-OFF-${now}`;
  const offerVersion = initialCareer.offerVersion ?? DEFAULT_TXT_OFFER_VERSION;
  const offerMail = dispatchCorporateLifecycleEmail(
    baseInbox,
    buildOfferCreatedEmail({
      employmentId: offerRef,
      offerReferenceNumber: offerRef,
      offerVersion,
      recipientName: resolveTxtPlayerDisplayName(initialProfile),
      positionTitle: 'Junior Employee, Level 1',
      departmentName: 'Operations',
      issuedAtUtc: now,
      shiftWindowLabel: '07:00–09:00',
      timeZone: calendarConfig.companyTimeZone,
    }),
    now
  );
  const careerWithOfferSent = {
    ...initialCareer,
    lifecycleTimestamps: {
      ...initialCareer.lifecycleTimestamps!,
      offerCreatedAt: now,
      offerSentAt: now,
    },
  };
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    cash: ZERO,
    lifetimeEarned: ZERO,
    runEarned: ZERO,
    lifetimeNetProfit: ZERO,
    totalClicks: 0,
    totalPlaySeconds: 0,
    worldTime: createInitialWorldTimeState(now),
    businesses: {},
    upgrades: [],
    expansions: [],
    achievements: [],
    claimedMilestones: [],
    highestDynamicMilestoneIndex: 0,
    prestigeCount: 0,
    prestige: {
      legacyPoints: ZERO,
      cosmicTokens: ZERO,
      infinityShards: ZERO,
      transcendenceEnergy: ZERO,
    },
    prestigeHistory: [],
    settings: { ...DEFAULT_SETTINGS },
    supplyChain: createInitialSupplyChainState(),
    management: createInitialManagementState(),
    corporate: createInitialCorporateState(),
    essentialServices: createInitialEssentialServicesState(false),
    workforce: createInitialWorkforceState(),
    workforceManagement: createInitialWorkforceManagementState(),
    research: createInitialResearchState(),
    playerProfile: initialProfile,
    personalFinance: createInitialPersonalFinanceState(),
    shop: createInitialShopState(),
    chrono: createInitialChronoBoostState(now),
    parallelOperations: createInitialParallelOperationsState(),
    banking: createInitialBankingState(),
    digitalBanking: createInitialDigitalBankingState(),
    interbank: createInitialInterbankState(),
    walletPayments: createInitialWalletPaymentsState(now),
    career: careerWithOfferSent,
    freelanceMarket: createInitialFreelanceMarketState(1),
    creatorEconomy: createInitialCreatorEconomyState(1),
    organization: createInitialOrganizationState(),
    corporateRegistry: createInitialCorporateRegistryState(now),
    capitalMarkets: createInitialCapitalMarketsState(),
    strategyLab: createInitialStrategyLabState(),
    founderGifts: initialFounderGifts,
    executiveInbox: offerMail.inbox,
    corporateCalendar: initialCorporateCalendar,
    npcSocial: createInitialNpcSocialState(now),
    talentAcquisition: createInitialTalentAcquisitionState(now),
    workforcePolicy: createInitialWorkforcePolicyState(now, 'GLOBAL-REF', 'OFFERED'),
    notificationHistory: [],
    universalInventory: createInitialUniversalInventoryState(now),
    reserveSystem: createInitialReserveManagementState(now),
    assetEmpire: createInitialAssetEmpireState(now),
    causalEngine: createInitialCausalWorldSimulationState(),
    lastSavedTimestamp: now,
    highestTimestampSeen: now,
    createdAt: now,
  };
}

/**
 * Evaluates static, dynamic (beyond 10^200), and achievement milestones deterministically.
 */
export function syncMilestonesAndAchievements(state: GameState): {
  state: GameState;
  unlocked: string[];
} {
  const summary = computeEconomy(state);
  const requirementContext = buildAchievementRequirementContext(state, summary);

  const unlocked: string[] = [];
  let claimedMilestones = state.claimedMilestones;
  let achievements = state.achievements;
  let cash = state.cash;

  for (const ms of WEALTH_MILESTONES) {
    if (!claimedMilestones.includes(ms.id) && gte(state.lifetimeEarned, ms.target)) {
      claimedMilestones = [...claimedMilestones, ms.id];
      if (ms.rewardCash) cash = add(cash, ms.rewardCash);
      unlocked.push(`Milestone: ${ms.name}`);
    }
  }

  let highestDynamicMilestoneIndex = state.highestDynamicMilestoneIndex;
  const maxDynamicK = getMaxReachedDynamicMilestoneIndex(state.lifetimeEarned);
  if (maxDynamicK > highestDynamicMilestoneIndex) {
    const prevK = highestDynamicMilestoneIndex;
    highestDynamicMilestoneIndex = maxDynamicK;
    if (maxDynamicK - prevK === 1) {
      unlocked.push(`Milestone: Omega Horizon ${maxDynamicK + 3}`);
    } else {
      unlocked.push(`Milestones: Omega Horizon ${prevK + 4}–${maxDynamicK + 3}`);
    }
  }

  for (const ach of ACHIEVEMENTS) {
    if (achievements.includes(ach.id)) continue;
    const ev = evaluateRequirements(ach.requirements, requirementContext);
    if (ev.met) {
      achievements = [...achievements, ach.id];
      unlocked.push(`Achievement: ${ach.name}`);
    }
  }

  if (unlocked.length === 0) return { state, unlocked };
  return {
    state: { ...state, cash, claimedMilestones, highestDynamicMilestoneIndex, achievements },
    unlocked,
  };
}

/**
 * Returns the next manual-click count at which an achievement can change click yield.
 * Batches stop at that boundary so rewards are applied on the exact click they unlock.
 * Unknown or compound requirements fall back to one-click segments for correctness.
 */
function getNextClickRewardThreshold(state: GameState, estimatedClickGain: BigNum): number | null {
  const unlocked = new Set(state.achievements);
  let nextThreshold: number | null = null;
  const gainNum = toNumberClamped(estimatedClickGain);

  for (const achievement of ACHIEVEMENTS) {
    const affectsClickYield =
      (achievement.rewardClickMult !== undefined && achievement.rewardClickMult > 1) ||
      (achievement.rewardGlobalRevMult !== undefined && achievement.rewardGlobalRevMult > 1);
    if (!affectsClickYield || unlocked.has(achievement.id)) {
      continue;
    }

    const requirements = achievement.requirements;
    if (requirements.length === 0) {
      const safeBoundary = state.totalClicks + 1;
      nextThreshold = nextThreshold === null ? safeBoundary : Math.min(nextThreshold, safeBoundary);
      continue;
    }

    let reqBoundary: number | null = 0;
    let unknownReq = false;
    for (const requirement of requirements) {
      if (
        requirement.type === 'total_clicks' &&
        typeof requirement.value === 'number' &&
        Number.isFinite(requirement.value)
      ) {
        const threshold = Math.max(0, Math.floor(requirement.value));
        const b = threshold > state.totalClicks ? threshold : state.totalClicks + 1;
        reqBoundary = Math.max(reqBoundary, b);
      } else if (requirement.type === 'lifetime_earned') {
        const target =
          typeof requirement.value === 'number' ? fromNumber(requirement.value) : requirement.value;
        if (gte(state.lifetimeEarned, target)) {
          reqBoundary = Math.max(reqBoundary, state.totalClicks + 1);
        } else if (gainNum > 0) {
          const gap = toNumberClamped(subFloorZero(target, state.lifetimeEarned));
          const clicksNeeded = Number.isFinite(gap) ? Math.max(1, Math.ceil(gap / gainNum)) : Number.MAX_SAFE_INTEGER;
          if (clicksNeeded <= 1_000_000) {
            reqBoundary = Math.max(reqBoundary, state.totalClicks + clicksNeeded);
          } else {
            reqBoundary = Math.max(reqBoundary, state.totalClicks + 1_000_000);
          }
        } else {
          unknownReq = true;
          break;
        }
      } else {
        unknownReq = true;
        break;
      }
    }

    const boundary = unknownReq ? state.totalClicks + 1 : Math.max(state.totalClicks + 1, reqBoundary);
    nextThreshold = nextThreshold === null ? boundary : Math.min(nextThreshold, boundary);
  }

  return nextThreshold;
}

/**
 * Manual clicks only change click count, lifetime earnings and liquid cash.
 * Keep click/wealth progression in this lightweight path; all other achievement
 * requirements are synchronized by the action that changes their source data.
 */
function syncClickProgress(state: GameState): { state: GameState; unlocked: string[] } {
  let cash = state.cash;
  let claimedMilestones = state.claimedMilestones;
  let highestDynamicMilestoneIndex = state.highestDynamicMilestoneIndex;
  let achievements = state.achievements;
  const unlocked: string[] = [];

  for (const milestone of WEALTH_MILESTONES) {
    if (claimedMilestones.includes(milestone.id) || !gte(state.lifetimeEarned, milestone.target)) continue;
    claimedMilestones = [...claimedMilestones, milestone.id];
    if (milestone.rewardCash) cash = add(cash, milestone.rewardCash);
    unlocked.push(`Milestone: ${milestone.name}`);
  }

  const maxDynamicK = getMaxReachedDynamicMilestoneIndex(state.lifetimeEarned);
  if (maxDynamicK > highestDynamicMilestoneIndex) {
    const previousK = highestDynamicMilestoneIndex;
    highestDynamicMilestoneIndex = maxDynamicK;
    unlocked.push(`Milestones: Omega Horizon ${previousK + 4}–${maxDynamicK + 3}`);
  }

  for (const achievement of ACHIEVEMENTS) {
    if (achievements.includes(achievement.id) || achievement.requirements.length === 0) continue;
    const requirementsAreClickDriven = achievement.requirements.every(
      (requirement) => requirement.type === 'total_clicks' || requirement.type === 'lifetime_earned'
    );
    if (!requirementsAreClickDriven) continue;

    const met = achievement.requirements.every((requirement) => {
      if (requirement.type === 'total_clicks') {
        const target = typeof requirement.value === 'number'
          ? requirement.value
          : toNumberClamped(requirement.value);
        return state.totalClicks >= target;
      }
      const target = typeof requirement.value === 'number'
        ? fromNumber(requirement.value)
        : requirement.value;
      return gte(state.lifetimeEarned, target);
    });

    if (met) {
      achievements = [...achievements, achievement.id];
      unlocked.push(`Achievement: ${achievement.name}`);
    }
  }

  if (unlocked.length === 0) return { state, unlocked };
  return {
    state: { ...state, cash, claimedMilestones, highestDynamicMilestoneIndex, achievements },
    unlocked,
  };
}

/**
 * Processes rapid Wealth Core inputs with one economy calculation per click-reward
 * segment and one accounting journal update per segment. Small progression checks
 * run in click order so milestone cash and achievement ordering remain deterministic.
 */
export function performClickBatch(state: GameState, requestedClicks: number): ActionResult {
  const clickCount = Number.isFinite(requestedClicks)
    ? Math.max(0, Math.floor(requestedClicks))
    : 0;
  if (clickCount <= 0) return { state, ok: true, unlockedItems: [] };

  let currentState = state;
  let remainingClicks = clickCount;
  const unlockedItems: string[] = [];

  while (remainingClicks > 0) {
    const summary = computeEconomy(currentState);
    const gainPerClick = summary.clickIncome;
    const nextRewardThreshold = getNextClickRewardThreshold(currentState, gainPerClick);
    const clicksToBoundary = nextRewardThreshold === null
      ? remainingClicks
      : Math.max(1, nextRewardThreshold - currentState.totalClicks);
    const segmentClicks = Math.min(remainingClicks, clicksToBoundary);
    let journalRevenue = ZERO;

    for (let click = 0; click < segmentClicks; click += 1) {
      const next: GameState = {
        ...currentState,
        cash: add(currentState.cash, gainPerClick),
        lifetimeEarned: add(currentState.lifetimeEarned, gainPerClick),
        runEarned: add(currentState.runEarned, gainPerClick),
        lifetimeNetProfit: add(currentState.lifetimeNetProfit, gainPerClick),
        totalClicks: currentState.totalClicks + 1,
      };
      journalRevenue = add(journalRevenue, gainPerClick);
      const synced = syncClickProgress(next);
      currentState = synced.state;
      unlockedItems.push(...synced.unlocked);
    }

    const parentEntity = currentState.corporateRegistry.entities.find(
      (entity) => entity.id === 'player-parent-entity'
    ) ?? currentState.corporateRegistry.entities[0];
    const clickTimestamp = currentState.worldTime.epochTimestamp + currentState.worldTime.elapsedSeconds * 1000;
    const clickPeriod = new Date(clickTimestamp).toISOString().slice(0, 10);
    const clickJournal = parentEntity ? postOperatingPeriodJournal(currentState.corporateRegistry, {
      nonScRevenue: journalRevenue, supplyRevenue: ZERO, automationRevenue: ZERO, reinvestedInvestmentIncome: ZERO,
      nonScAccrualExpense: ZERO, nonScCashExpense: ZERO, supplyAccountingCogs: ZERO,
      supplyCashExpense: ZERO, distributionExpense: ZERO, prepaidCogs: ZERO, depreciation: ZERO,
      periodKey: clickPeriod, postedAt: clickTimestamp, entityId: parentEntity.id, currency: parentEntity.functionalCurrency,
    }) : { ok: false, registry: currentState.corporateRegistry };
    if (clickJournal.ok) {
      currentState = { ...currentState, corporateRegistry: clickJournal.registry };
    }

    remainingClicks -= segmentClicks;
  }

  return { state: currentState, ok: true, unlockedItems };
}

export function performClick(state: GameState): ActionResult {
  return performClickBatch(state, 1);
}

/**
 * Advances simulation tick deterministically:
 * - Business base revenue & expenses (including payroll + marketing)
 * - Real operational Supply Chain inventory & sales flows (Manufacturing -> Warehouse -> Logistics -> Retail)
 * - Auto-core generation when unlocked & enabled
 * - Floors liquid cash at 0 while allowing genuine negative Cash Flow metrics when operating at a loss!
 */
const AUTONOMOUS_MARKETING_ORDER: readonly MarketingTier[] = ['minimal', 'growth', 'expansion', 'global'];
const AUTONOMOUS_PROCUREMENT_ORDER: readonly ProcurementTier[] = ['spot', 'contract', 'sovereign'];
const AUTONOMOUS_STAFFING_ORDER: readonly StaffingLevel[] = ['lean', 'optimal', 'accelerated', 'executive'];

function advanceAutonomousCorporateActions(state: GameState, reviewDue: boolean): GameState {
  const organization = state.organization;
  if (!reviewDue || !organization?.governance.autonomyEnabled) return state;

  let next = state;
  const simulationTimestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const reviewPeriod = Math.floor(simulationTimestamp / (21_600 * 1000));

  // CMO changes marketing intensity one tier at a time. The canonical marketing
  // evaluator validates prerequisites; existing economy/accounting code books the
  // resulting recurring cost and revenue on subsequent simulation ticks.
  const cmo = organization.appointments.find((appointment) =>
    appointment.roleId === 'cmo' && isExecutiveDeployed(appointment) && appointment.autonomy !== 'manual'
  );
  if (cmo) {
    const currentSummary = computeEconomy(next);
    const currentIndex = AUTONOMOUS_MARKETING_ORDER.indexOf(next.management.marketingTier);
    const margin = currentSummary.finance.operatingMarginPct;
    const marginTarget = organization.governance.riskAppetite === 'conservative'
      ? 20
      : organization.governance.riskAppetite === 'aggressive'
        ? 7
        : 12;
    let targetTier: MarketingTier | null = null;

    if (margin < 0 || !gt(currentSummary.netIncomePerSec, ZERO)) {
      if (currentIndex > 0) targetTier = AUTONOMOUS_MARKETING_ORDER[currentIndex - 1];
    } else if (margin >= marginTarget && currentIndex >= 0 && currentIndex < AUTONOMOUS_MARKETING_ORDER.length - 1) {
      const reserve = mulScalar(currentSummary.finance.totalExpensesPerSec, 86_400);
      const availableCash = subFloorZero(next.cash, reserve);
      const candidateTier = AUTONOMOUS_MARKETING_ORDER[currentIndex + 1];
      const tierEvaluation = currentSummary.finance.marketingEvals[candidateTier];
      if (gt(availableCash, ZERO) && tierEvaluation?.met) targetTier = candidateTier;
    }

    if (targetTier && cmo.autonomy === 'autonomous') {
      const action = setMarketingTier(next, targetTier);
      if (action.ok) {
        next = {
          ...action.state,
          organization: recordOrganizationDecision(
            action.state.organization ?? organization,
            'Autonomous commercial strategy',
            cmo.name + ' adjusted marketing intensity from ' + state.management.marketingTier +
              ' to ' + targetTier + ' based on operating margin, liquidity reserve and marketing eligibility.',
            simulationTimestamp,
            {
              appointmentId: cmo.id,
              roleId: cmo.roleId,
              domain: 'commercial',
              actionType: 'marketing_tier_rebalance',
              executionStatus: 'executed',
              simulationSeconds: organization.simulatedSeconds,
              idempotencyKey: 'marketing-tier:' + cmo.id + ':' + reviewPeriod,
              affectedModules: ['management.marketingTier', 'economy.revenue', 'economy.expenses', 'accounting'],
            }
          ),
        };
      }
    } else if (targetTier && cmo.autonomy === 'assisted') {
      next = {
        ...next,
        organization: recordOrganizationDecision(
          next.organization ?? organization,
          'Commercial proposal',
          cmo.name + ' recommended changing marketing intensity from ' + state.management.marketingTier +
            ' to ' + targetTier + '. Assisted mode did not execute the change.',
          simulationTimestamp,
          {
            appointmentId: cmo.id,
            roleId: cmo.roleId,
            domain: 'commercial',
            actionType: 'marketing_tier_rebalance',
            executionStatus: 'proposed',
            simulationSeconds: organization.simulatedSeconds,
            idempotencyKey: 'marketing-tier-proposal:' + cmo.id + ':' + reviewPeriod,
            affectedModules: ['management.marketingTier', 'economy.revenue', 'economy.expenses'],
          }
        ),
      };
    }
  }

  // COO owns group-wide sourcing and staffing intensity. Each adjustment is made
  // through existing evaluators and domain actions, never by direct state mutation.
  const coo = organization.appointments.find((appointment) =>
    appointment.roleId === 'coo' &&
    isExecutiveDeployed(appointment) &&
    appointment.autonomy !== 'manual'
  );
  if (coo) {
    let operationsSummary = computeEconomy(next);
    const reserve = mulScalar(operationsSummary.finance.totalExpensesPerSec, 86_400);
    const availableCash = subFloorZero(next.cash, reserve);
    const operatingIsHealthy = gt(operationsSummary.netIncomePerSec, ZERO) && gt(availableCash, ZERO);

    const currentProcurementIndex = AUTONOMOUS_PROCUREMENT_ORDER.indexOf(next.management.procurementTier);
    const currentProcurementEval = operationsSummary.finance.procurementEvals[next.management.procurementTier];
    let procurementTarget: ProcurementTier | null = null;
    if (currentProcurementEval && !currentProcurementEval.met && currentProcurementIndex > 0) {
      procurementTarget = AUTONOMOUS_PROCUREMENT_ORDER[currentProcurementIndex - 1];
    } else if (operatingIsHealthy && currentProcurementIndex >= 0 &&
      currentProcurementIndex < AUTONOMOUS_PROCUREMENT_ORDER.length - 1) {
      const nextTier = AUTONOMOUS_PROCUREMENT_ORDER[currentProcurementIndex + 1];
      if (operationsSummary.finance.procurementEvals[nextTier]?.met) procurementTarget = nextTier;
    }

    if (procurementTarget) {
      if (coo.autonomy === 'autonomous') {
        const action = setProcurementTier(next, procurementTarget);
        if (action.ok) {
          next = {
            ...action.state,
            organization: recordOrganizationDecision(
              action.state.organization ?? next.organization ?? organization,
              'Autonomous procurement strategy',
              coo.name + ' changed procurement from ' + state.management.procurementTier +
                ' to ' + procurementTarget + ' after validating supplier eligibility and liquidity reserve.',
              simulationTimestamp,
              {
                appointmentId: coo.id,
                roleId: coo.roleId,
                domain: 'operations',
                actionType: 'procurement_tier_rebalance',
                executionStatus: 'executed',
                simulationSeconds: organization.simulatedSeconds,
                idempotencyKey: 'procurement-tier:' + coo.id + ':' + reviewPeriod,
                affectedModules: ['management.procurementTier', 'supplyChain.procurement', 'economy.cogs'],
              }
            ),
          };
        }
      } else {
        next = {
          ...next,
          organization: recordOrganizationDecision(
            next.organization ?? organization,
            'Procurement proposal',
            coo.name + ' recommended changing procurement from ' + state.management.procurementTier +
              ' to ' + procurementTarget + '. Assisted mode did not change supplier policy.',
            simulationTimestamp,
            {
              appointmentId: coo.id,
              roleId: coo.roleId,
              domain: 'operations',
              actionType: 'procurement_tier_rebalance',
              executionStatus: 'proposed',
              simulationSeconds: organization.simulatedSeconds,
              idempotencyKey: 'procurement-proposal:' + coo.id + ':' + reviewPeriod,
              affectedModules: ['management.procurementTier', 'supplyChain.procurement'],
            }
          ),
        };
      }
    }

    operationsSummary = computeEconomy(next);
    const staffingReserve = mulScalar(operationsSummary.finance.totalExpensesPerSec, 86_400);
    const staffingLiquidity = subFloorZero(next.cash, staffingReserve);
    const staffingIsHealthy = gt(operationsSummary.netIncomePerSec, ZERO) && gt(staffingLiquidity, ZERO);
    const currentStaffingIndex = AUTONOMOUS_STAFFING_ORDER.indexOf(next.management.staffingLevel);
    const margin = operationsSummary.finance.operatingMarginPct;
    const desiredStaffingIndex = !staffingIsHealthy || margin < 10
      ? 0
      : margin >= 28
        ? 3
        : margin >= 18
          ? 2
          : 1;
    let staffingTarget: StaffingLevel | null = null;
    if (currentStaffingIndex > desiredStaffingIndex) {
      staffingTarget = AUTONOMOUS_STAFFING_ORDER[currentStaffingIndex - 1];
    } else if (currentStaffingIndex >= 0 && currentStaffingIndex < desiredStaffingIndex) {
      const nextLevel = AUTONOMOUS_STAFFING_ORDER[currentStaffingIndex + 1];
      if (operationsSummary.finance.staffingEvals[nextLevel]?.met) staffingTarget = nextLevel;
    }

    if (staffingTarget) {
      if (coo.autonomy === 'autonomous') {
        const action = setStaffingLevel(next, staffingTarget);
        if (action.ok) {
          next = {
            ...action.state,
            organization: recordOrganizationDecision(
              action.state.organization ?? next.organization ?? organization,
              'Autonomous workforce intensity',
              coo.name + ' adjusted staffing intensity from ' + state.management.staffingLevel +
                ' to ' + staffingTarget + ' based on operating margin, workforce eligibility and liquidity.',
              simulationTimestamp,
              {
                appointmentId: coo.id,
                roleId: coo.roleId,
                domain: 'workforce',
                actionType: 'staffing_level_rebalance',
                executionStatus: 'executed',
                simulationSeconds: organization.simulatedSeconds,
                idempotencyKey: 'staffing-level:' + coo.id + ':' + reviewPeriod,
                affectedModules: ['management.staffingLevel', 'economy.payroll', 'economy.production'],
              }
            ),
          };
        }
      } else {
        next = {
          ...next,
          organization: recordOrganizationDecision(
            next.organization ?? organization,
            'Staffing proposal',
            coo.name + ' recommended changing staffing from ' + state.management.staffingLevel +
              ' to ' + staffingTarget + '. Assisted mode did not change payroll intensity.',
            simulationTimestamp,
            {
              appointmentId: coo.id,
              roleId: coo.roleId,
              domain: 'workforce',
              actionType: 'staffing_level_rebalance',
              executionStatus: 'proposed',
              simulationSeconds: organization.simulatedSeconds,
              idempotencyKey: 'staffing-proposal:' + coo.id + ':' + reviewPeriod,
              affectedModules: ['management.staffingLevel', 'economy.payroll', 'economy.production'],
            }
          ),
        };
      }
    }
  }

  // CTO, CAIO and CRIO use the canonical research readiness and investment flow.
  // Research projects are never started by bypassing material, cash or journal gates.
  if (!next.research.activeResearch) {
    const leaders = next.organization?.appointments
      .filter((appointment) =>
        ['cto', 'caio', 'crio'].includes(appointment.roleId) &&
        isExecutiveDeployed(appointment) &&
        appointment.autonomy !== 'manual'
      )
      .sort((a, b) =>
        (b.traits.competence + b.traits.strategicIntelligence) -
        (a.traits.competence + a.traits.strategicIntelligence)
      ) ?? [];

    for (const leader of leaders) {
      const preferredBranches: string[] = leader.roleId === 'caio'
        ? ['ai']
        : leader.roleId === 'cto'
          ? ['industrial', 'logistics', 'energy']
          : ['industrial', 'energy', 'logistics', 'ai', 'finance', 'cosmic', 'core'];
      const projects = RESEARCH_NODES
        .filter((node) => preferredBranches.includes(node.branch))
        .slice()
        .sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id));

      let started = false;
      for (const project of projects) {
        const readiness = getResearchNodeReadiness(next, project.id);
        if (!readiness.ready) continue;
        if (leader.autonomy !== 'autonomous') {
          next = {
            ...next,
            organization: recordOrganizationDecision(
              next.organization ?? organization,
              'Research proposal',
              leader.name + ' recommended starting ' + project.name +
                '. Assisted mode requires owner approval; no cash or materials were committed.',
              simulationTimestamp,
              {
                appointmentId: leader.id,
                roleId: leader.roleId,
                domain: 'research',
                actionType: 'research_project_start',
                executionStatus: 'proposed',
                simulationSeconds: organization.simulatedSeconds,
                idempotencyKey: 'research-proposal:' + leader.id + ':' + project.id + ':' + reviewPeriod,
                affectedModules: ['research.activeResearch', 'research.materials', 'corporateRegistry.journalEntries'],
              }
            ),
          };
          started = true;
          break;
        }
        const action = startResearch(next, project.id);
        if (!action.ok) continue;
        const researchTransactionId = action.state.corporateRegistry.journalEntries.slice(-1)[0]?.transactionId;
        next = {
          ...action.state,
          organization: recordOrganizationDecision(
            action.state.organization ?? organization,
            'Autonomous research portfolio',
            leader.name + ' started ' + project.name +
              ' after all research, funding, material and accounting gates passed.',
            simulationTimestamp,
            {
              appointmentId: leader.id,
              roleId: leader.roleId,
              domain: 'research',
              actionType: 'research_project_start',
              executionStatus: 'executed',
              simulationSeconds: organization.simulatedSeconds,
              idempotencyKey: 'research-start:' + leader.id + ':' + project.id + ':' + reviewPeriod,
              transactionRefs: researchTransactionId ? [researchTransactionId] : [],
              affectedModules: ['research.activeResearch', 'research.materials', 'management.totalInvestedCapital', 'corporateRegistry.journalEntries'],
            }
          ),
        };
        started = true;
        break;
      }
      if (started) break;
    }
  }

  return next;
}

export function advanceTick(state: GameState, rawDtSeconds: number): GameState {
  const dt = Math.max(0, Math.min(rawDtSeconds, 2));
  if (dt <= 0) return state;

  const openingSummary = computeEconomy(state);
  const baseState = applyAutoProduce(state, openingSummary.supplyChains);
  const summary = baseState === state ? openingSummary : computeEconomy(baseState);
  const marketStep = advanceCapitalMarkets(baseState.capitalMarkets, dt, summary, baseState.worldTime.elapsedSeconds);
  const microstructureStep = advanceMarketMicrostructure({ ...baseState, capitalMarkets: marketStep.state }, dt, summary);
  const parentEntity = microstructureStep.corporateRegistry.entities.find((entity) => entity.id === 'player-parent-entity')
    ?? microstructureStep.corporateRegistry.entities[0];
  const accountingTimestamp = baseState.worldTime.epochTimestamp + (baseState.worldTime.elapsedSeconds + dt) * 1000;
  const accountingPeriod = new Date(accountingTimestamp).toISOString().slice(0, 10);
  const dividendJournal = gt(marketStep.dividendPayoutUsd, ZERO) && parentEntity
    ? postSimpleJournal(microstructureStep.corporateRegistry, {
      transactionId: 'market-dividend:' + marketStep.dividendPaymentDay,
      entityId: parentEntity.id,
      description: 'Daily equity portfolio dividends',
      postedAt: accountingTimestamp,
      sourceType: 'market_dividend',
      debitAccount: 'ASSET.CASH',
      creditAccount: 'REVENUE.MARKET_DIVIDENDS',
      amount: marketStep.dividendPayoutUsd,
      currency: parentEntity.functionalCurrency,
    })
    : null;
  const marketDividend = dividendJournal?.ok ? marketStep.dividendPayoutUsd : ZERO;
  const capitalMarkets = gt(marketDividend, ZERO)
    ? settleCapitalMarketDividends(microstructureStep.capitalMarkets, marketDividend, marketStep.dividendPaymentDay)
    : microstructureStep.capitalMarkets;
  const accountingRegistry = dividendJournal?.ok ? dividendJournal.registry : microstructureStep.corporateRegistry;
  const marketCashDelta = sub(microstructureStep.cash, baseState.cash);
  const marketProfitDelta = sub(microstructureStep.lifetimeNetProfit, baseState.lifetimeNetProfit);
  const scScaleFactor = Math.max(1, summary.globalRevenueMult * summary.prestigeRevenueMult);

  // Advance physical supply chain inventory & sales deterministically
  const scStep = advanceSupplyChains(
    baseState,
    dt,
    scScaleFactor,
    getEssentialSupplyChainFactors(summary.essentialServices),
    mulScalar(summary.essentialServices.customerDemandMultiplier, summary.businessEnvironment.marketDemandMultiplier),
    summary.businessEnvironment.inputCostMultiplier
  );

  // Advance DRIP compounding deterministically when dividendReinvest is enabled
  const dripStep = advanceInvestmentCompounding(baseState.corporate, dt);

  // Base business cash flow (excluding supply chain revenue/COGS which scStep already computed exactly,
  // investment yield when DRIP compounds it straight into principal, and parallel operations which
  // advanceParallelOperations executes & journals separately in 4-bucket accounting).
  const parallelRevPerSec = summary.finance.parallelRevenuePerSec ?? ZERO;
  const parallelExpPerSec = summary.finance.parallelExpensesPerSec ?? ZERO;
  const nonScRev = subFloorZero(
    summary.finance.totalRevenuePerSec,
    add(
      add(
        Object.values(summary.supplyChains).reduce((acc, s) => add(acc, s.revenuePerSec), ZERO),
        baseState.corporate.dividendReinvest ? summary.finance.investmentIncomePerSec : ZERO
      ),
      parallelRevPerSec
    )
  );
  const nonScAccrualExpIncludingPayroll = subFloorZero(
    summary.finance.totalExpensesPerSec,
    add(
      Object.values(summary.supplyChains).reduce(
        (acc, s) => add(acc, add(s.cogsPerSec, s.distributionCostPerSec)),
        ZERO
      ),
      parallelExpPerSec
    )
  );
  const payrollExpensePerSec = summary.finance.totalPayrollPerSec;
  const nonScAccrualExp = subFloorZero(nonScAccrualExpIncludingPayroll, payrollExpensePerSec);
  // Payroll is cash-paid; depreciation on the remaining cost pool remains accrual-only.
  const nonScCashExp = subFloorZero(nonScAccrualExp, summary.essentialServices.privateDepreciationCostPerSec);
  const nonScCashExpenseIncludingPayroll = add(nonScCashExp, payrollExpensePerSec);
  const nonScDelta = mulScalar(sub(nonScRev, nonScCashExpenseIncludingPayroll), dt);
  const autoDelta = mulScalar(summary.autoClickIncomePerSec, dt);

  const totalCashDelta = add(add(add(add(nonScDelta, scStep.netCashDelta), autoDelta), marketDividend), marketCashDelta);
  const interestDue = mulScalar(summary.finance.interestExpensePerSec, dt);
  const cashAvailableBeforeInterest = add(baseState.cash, add(totalCashDelta, interestDue));
  const debtAccrual = accrueUnpaidDebtInterest(
    dripStep.nextCorporate,
    summary.finance.creditRating,
    dt,
    cashAvailableBeforeInterest,
    summary.businessEnvironment.benchmarkInterestRatePct / BASE_BENCHMARK_INTEREST_RATE_PCT
  );
  const positiveEarned = add(
    add(add(mulScalar(nonScRev, dt), scStep.revenueDelta), dripStep.reinvestedDelta),
    add(autoDelta, marketDividend)
  );

  const nextCashRaw = add(baseState.cash, totalCashDelta);
  const nextCash = nextCashRaw.m < 0 ? ZERO : nextCashRaw;
  const organizationStep = advanceOrganizationSimulation({ ...baseState, cash: nextCash, corporate: debtAccrual.corporate, corporateRegistry: accountingRegistry }, summary, dt);
  const nonScRevenueDelta = mulScalar(nonScRev, dt);
  const nonScAccrualExpenseDelta = mulScalar(nonScAccrualExp, dt);
  const nonScCashExpenseDelta = mulScalar(nonScCashExp, dt);
  const payrollExpenseDelta = mulScalar(payrollExpensePerSec, dt);
  const depreciationDelta = subFloorZero(nonScAccrualExpenseDelta, nonScCashExpenseDelta);
  const prepaidCogsDelta = subFloorZero(scStep.accountingCogsDelta, scStep.cashCogsDelta);
  const operatingJournal = parentEntity ? postOperatingPeriodJournal(organizationStep.corporateRegistry, {
    nonScRevenue: nonScRevenueDelta,
    supplyRevenue: scStep.revenueDelta,
    automationRevenue: autoDelta,
    reinvestedInvestmentIncome: dripStep.reinvestedDelta,
    nonScAccrualExpense: nonScAccrualExpenseDelta,
    nonScCashExpense: nonScCashExpenseDelta,
    payrollExpense: payrollExpenseDelta,
    payrollCashExpense: payrollExpenseDelta,
    supplyAccountingCogs: scStep.accountingCogsDelta,
    supplyCashExpense: scStep.expenseDelta,
    distributionExpense: scStep.distributionCostDelta,
    prepaidCogs: prepaidCogsDelta,
    depreciation: depreciationDelta,
    periodKey: accountingPeriod,
    postedAt: accountingTimestamp,
    entityId: parentEntity.id,
    currency: parentEntity.functionalCurrency,
  }) : { ok: false, registry: baseState.corporateRegistry };

  // Do not advance simulation or cash unless all required accounting journals are posted.
  if ((dividendJournal && !dividendJournal.ok) || !operatingJournal.ok) return state;

  const next: GameState = {
    ...baseState,
    cash: organizationStep.cash,
    corporateRegistry: operatingJournal.ok ? operatingJournal.registry : organizationStep.corporateRegistry,
    capitalMarkets,
    lifetimeEarned: add(baseState.lifetimeEarned, positiveEarned),
    runEarned: add(baseState.runEarned, positiveEarned),
    lifetimeNetProfit: add(
      baseState.lifetimeNetProfit,
      add(
        sub(
          add(add(mulScalar(nonScRev, dt), scStep.revenueDelta), dripStep.reinvestedDelta),
          add(add(nonScAccrualExpenseDelta, payrollExpenseDelta), scStep.accountingExpenseDelta)
        ),
        add(add(autoDelta, marketDividend), marketProfitDelta)
      )
    ),
    totalPlaySeconds: baseState.totalPlaySeconds + dt,
    worldTime: advanceWorldTime(baseState.worldTime, dt),
    supplyChain: scStep.nextSupplyChain,
    corporate: organizationStep.corporate,
    essentialServices: advanceEssentialServicesState(baseState, summary.essentialServices, dt),
    workforce: organizationStep.workforce,
    workforceManagement: organizationStep.workforceManagement,
    organization: organizationStep.organization,
  };

  const withWorkforceDaily = advanceWorkforceDailyTick(
    next,
    baseState.worldTime.elapsedSeconds,
    next.worldTime.elapsedSeconds
  );
  const withCreators = advanceCreatorEconomy(withWorkforceDaily, dt);
  const withResearch = { ...withCreators, research: advanceResearch(withCreators, summary, dt) };
  const withExecutives = advanceAutonomousCorporateActions(withResearch, organizationStep.reviewed);
  const reconciledParallel = reconcileAutonomousCorporateRevenue(withExecutives, summary);
  const withParallelOperations = advanceParallelOperations(reconciledParallel.state, summary, dt);
  const financialTimestamp = withParallelOperations.worldTime.epochTimestamp +
    withParallelOperations.worldTime.elapsedSeconds * 1000;
  const expiry = expireCardAuthorizations(
    withParallelOperations.personalFinance,
    withParallelOperations.digitalBanking ?? createInitialDigitalBankingState(),
    financialTimestamp
  );
  const cardExpiry = expireDebitCards(expiry.state, financialTimestamp);
  const withDigitalBankingExpiry = {
    ...withParallelOperations,
    personalFinance: expiry.personalFinance,
    digitalBanking: cardExpiry.state,
  };
  const infraEnabled = summary.essentialServices.enabled;
  const powerAvailable =
    !infraEnabled || (summary.essentialServices.services.electricity?.coveragePct ?? 100) > 0;
  const logisticsAvailable =
    !infraEnabled || (summary.essentialServices.services.logistics?.coveragePct ?? 100) > 0;
  const baseInventory =
    withDigitalBankingExpiry.universalInventory ??
    createInitialUniversalInventoryState(financialTimestamp);
  const tickedInventory = advanceUniversalInventoryTick(baseInventory, financialTimestamp, {
    powerAvailable,
    logisticsAvailable,
  });
  const withInventoryTick = {
    ...withDigitalBankingExpiry,
    universalInventory: tickedInventory,
  };
  const withInventorySync = {
    ...withInventoryTick,
    universalInventory: syncLegacyStateToUniversalInventory(withInventoryTick, financialTimestamp),
  };
  const worldDayNow = Math.max(1, Math.floor((financialTimestamp - withInventorySync.worldTime.epochTimestamp) / 86_400_000) + 1);
  const reconciledBrms = reconcileReserveSystemIntegrity(withInventorySync, financialTimestamp, worldDayNow);
  const withBrmsTick = {
    ...withInventorySync,
    reserveSystem: refreshBrmsAiRecommendations(
      { ...withInventorySync, reserveSystem: reconciledBrms },
      financialTimestamp
    ),
  };
  const withAssetEmpire = advanceAssetEmpireTick(
    withBrmsTick,
    baseState.worldTime.elapsedSeconds,
    withBrmsTick.worldTime.elapsedSeconds
  );
  const synced = syncMilestonesAndAchievements(withAssetEmpire).state;
  return advanceCausalWorldSimulation(state, synced, causalRegistry);
}


export function createInternationalTradeInvoice(
  state: GameState,
  input: IssueInternationalInvoiceActionInput
): ActionResult {
  const entity = state.corporateRegistry.entities.find((item) => item.id === input.entityId && item.isActive);
  if (!entity) return { state, ok: false, message: 'An active legal entity must be selected.' };
  const now = Date.now();
  const counterpartyId = 'external-' + now.toString(36) + '-' + state.corporateRegistry.entities.length;
  const counterpartyResult = createExternalCounterpartyRecord(state.corporateRegistry, {
    id: counterpartyId,
    legalName: input.counterpartyName,
    jurisdictionId: input.counterpartyJurisdiction,
    now,
  });
  if (!counterpartyResult.ok || !counterpartyResult.entity) {
    return { state, ok: false, message: counterpartyResult.message };
  }
  const seller = input.direction === 'receivable' ? entity : counterpartyResult.entity;
  const buyer = input.direction === 'receivable' ? counterpartyResult.entity : entity;
  const transactionDate = new Date(now).toISOString().slice(0, 10);
  const regulatoryResult = evaluateRegulatoryTransaction(counterpartyResult.registry, {
    transactionId: 'proposed-trade-' + counterpartyId,
    sellerEntityId: seller.id,
    buyerEntityId: buyer.id,
    transactionDate,
    flowType: input.flowType,
    grossAmount: input.netAmount,
    currency: input.currency.toUpperCase(),
    isIntercompany: false,
    vatTreatment: input.vatTreatment,
    vatCategory: input.vatCategory,
    hsCode: input.hsCode,
    originJurisdiction: seller.taxResidencyJurisdiction,
    destinationJurisdiction: buyer.taxResidencyJurisdiction,
    withholdingJurisdictionId: buyer.taxResidencyJurisdiction,
    servicePerformedInPayerJurisdiction: input.servicePerformedInPayerJurisdiction,
    incoterm: input.incoterm,
  });
  if (regulatoryResult.status === 'BLOCK' || regulatoryResult.status === 'FREEZE_FUNDS') {
    return { state, ok: false, message: 'Regulatory gate blocked the transaction: ' + regulatoryResult.warnings.join(' ') };
  }
  if (regulatoryResult.vatAmount === null) {
    return { state, ok: false, message: 'VAT/GST cannot be calculated from the loaded rulebook. Resolve tax classification or FX currency before issuing.' };
  }
  const effectiveTaxRate = gt(input.netAmount, ZERO)
    ? toNumberClamped(div(regulatoryResult.vatAmount, input.netAmount))
    : null;
  const invoiceResult = issueTradeInvoice(counterpartyResult.registry, {
    id: 'invoice-' + counterpartyId,
    invoiceNumber: 'BV-' + now.toString(36).toUpperCase(),
    entityId: entity.id,
    counterpartyId,
    counterpartyName: input.counterpartyName,
    counterpartyJurisdiction: input.counterpartyJurisdiction,
    direction: input.direction,
    flowType: input.flowType,
    issuedAt: now,
    dueAt: now + Math.max(1, Math.min(365, Math.floor(input.dueInDays || 30))) * 86_400_000,
    currency: input.currency,
    functionalCurrency: entity.functionalCurrency,
    netAmount: input.netAmount,
    indirectTaxAmount: regulatoryResult.vatAmount,
    indirectTaxRate: effectiveTaxRate,
    withholdingRate: regulatoryResult.withholdingRate,
    fxRateToFunctional: input.fxRateToFunctional,
    fxRateToUSD: input.fxRateToUSD,
    regulatoryResult,
    complianceAcknowledged: input.complianceAcknowledged,
    isIntercompany: false,
  });
  if (!invoiceResult.ok) return { state, ok: false, message: invoiceResult.message };
  return {
    state: { ...state, corporateRegistry: invoiceResult.registry },
    ok: true,
    message: invoiceResult.message + ' Regulatory result: ' + regulatoryResult.status + '.',
  };
}

export function settleInternationalTradeInvoice(
  state: GameState,
  input: SettleInternationalInvoiceActionInput
): ActionResult {
  const result = settleTradeInvoice(state.corporateRegistry, {
    invoiceId: input.invoiceId,
    transactionId: 'settlement:' + input.invoiceId + ':' + Date.now().toString(36) + ':' + state.corporateRegistry.journalEntries.length,
    settledAt: Date.now(),
    foreignAmount: input.foreignAmount,
    withholdingAmount: input.withholdingAmount,
    fxRateToFunctional: input.fxRateToFunctional,
    fxRateToUSD: input.fxRateToUSD,
  });
  if (!result.ok) return { state, ok: false, message: result.message };
  if (result.cashDeltaUSD.m < 0 && !gte(state.cash, sub(ZERO, result.cashDeltaUSD))) {
    return { state, ok: false, message: 'Insufficient USD treasury cash to settle this payable invoice.' };
  }
  const nextCash = add(state.cash, result.cashDeltaUSD);
  if (nextCash.m < 0) return { state, ok: false, message: 'Settlement would make treasury cash negative.' };
  return {
    state: { ...state, cash: nextCash, corporateRegistry: result.registry },
    ok: true,
    message: result.message,
  };
}

/**
 * Adds a legal subsidiary record to the corporate registry.
 * The entity remains pending until local licensing and regulatory checks have been completed.
 */
export function createInternationalSubsidiary(
  state: GameState,
  legalName: string,
  jurisdictionId: JurisdictionId,
  activityCodes: string[] = []
): ActionResult {
  const registry = state.corporateRegistry ?? createInitialCorporateRegistryState();
  const parent = registry.entities.find((entity) => entity.id === 'player-parent-entity' && entity.isActive)
    ?? registry.entities.find((entity) => entity.isActive);
  if (!parent) return { state, ok: false, message: 'An active parent legal entity is required before adding a subsidiary.' };
  const now = Date.now();
  const id = `subsidiary-${jurisdictionId.toLowerCase()}-${now.toString(36)}-${registry.entities.length}`;
  const created = createSubsidiaryRecord(registry, {
    id,
    legalName,
    jurisdictionId,
    parentEntityId: parent.id,
    activityCodes,
    now,
  });
  if (!created.ok) return { state, ok: false, message: created.message };
  return {
    state: { ...state, corporateRegistry: created.registry },
    ok: true,
    message: created.message,
  };
}

/** Evaluates a proposed transaction against the versioned corporate rulebook without posting it. */
export function evaluateCorporateTransaction(
  state: GameState,
  request: RegulatoryTransactionRequest
): RegulatoryTransactionResult {
  return evaluateRegulatoryTransaction(state.corporateRegistry, request);
}

export function buyBusiness(
  state: GameState,
  businessId: string,
  qtyMode: number | 'max' = 1
): ActionResult {
  const def = BUSINESS_MAP[businessId];
  if (!def) return { state, ok: false, message: 'Business not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const summary = computeEconomy(state);
  const bm = summary.businesses[businessId];
  if (!bm || !bm.unlocked) {
    return { state, ok: false, message: 'Prerequisites not yet met' };
  }

  const current = state.businesses[businessId] ?? { owned: 0, level: 0, branches: 0 };
  const qty = qtyMode === 'max'
    ? getMaxPurchasableBusinessQuantity(state, summary, businessId, 100)
    : Math.max(1, Math.floor(qtyMode));

  if (qty <= 0) {
    const firstUnitCost = getBusinessUnitCost(businessId, current.owned, 1);
    return {
      state,
      ok: false,
      message: qtyMode === 'max' && gte(state.cash, firstUnitCost)
        ? 'Insufficient qualified workforce to staff any additional units'
        : 'Insufficient cash',
    };
  }

  const targetBusinessState = {
    owned: current.owned + qty,
    level: Math.max(1, current.level),
    branches: Math.max(1, current.branches),
  };
  const hiring = evaluateWorkforceHiring(
    state,
    businessId,
    targetBusinessState,
    summary.workforce.availableByEducation
  );
  if (!hiring.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(hiring.evaluation, 'Insufficient qualified workforce to staff this acquisition'),
    };
  }

  const totalCost = getBusinessUnitCost(businessId, current.owned, qty);
  if (!gte(state.cash, totalCost)) {
    return { state, ok: false, message: 'Insufficient cash' };
  }

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!getBusinessReferenceCurrencyCompatible(businessId, entity.functionalCurrency)) return { state, ok: false, message: 'Business reference quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const transactionId = `business-acquisition:${businessId}:${current.owned}:${current.owned + qty}:${state.corporateRegistry.nextJournalSequence}`;

  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Business acquisition — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: totalCost,
    investmentType: 'ACQUISITION',
    costCategory: 'ACQUISITION',
    assetClass: 'BUSINESS_ACQUISITION',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    capacityPerPeriod: fromNumber(def.baseCapacity * qty),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, totalCost),
    workforce: {
      ...state.workforce,
      ...applyWorkforceHiring(state.workforce, businessId, hiring.additions),
    },
    businesses: {
      ...state.businesses,
      [businessId]: targetBusinessState,
    },
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, totalCost),
    },
  };

  const trackedHiring = Object.entries(hiring.additions).reduce(
    (currentState, [roleKey, count]) => addWorkforceEmploymentCohort(currentState, businessId, roleKey, count),
    next
  );
  const synced = syncMilestonesAndAchievements(trackedHiring);
  return {
    state: synced.state,
    ok: true,
    message: `Acquired ${qty} ${def.name}`,
    unlockedItems: synced.unlocked,
  };
}

/**
 * Canonical Blueprint v1.0 acquisition flow: employee buys their first Restaurant
 * from Personal Savings while REMAINING an ACTIVE TWENTY 8 employee.
 * Automatically initializes Restaurant operating mode (MANAGER_OPERATED) and files
 * an initial GREEN Outside Business Disclosure.
 */
export function buyFirstRestaurantWhileEmployed(state: GameState): ActionResult {
  const career = state.career;
  const price = getBusinessUnitBasePrice('restaurant');
  if (!career || career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TWENTY 8 employment status is required.' };
  }
  if ((state.businesses.restaurant?.owned ?? 0) > 0) {
    return { state, ok: false, message: 'A Restaurant is already owned by this player.' };
  }
  if (!gte(getPersonalFundsBalance(state.personalFinance), price)) {
    return { state, ok: false, message: 'Personal savings do not yet cover the Restaurant reference price.' };
  }

  const contribution = contributeTxtSavings(state, price);
  if (!contribution.ok) return { state, ok: false, message: contribution.message };
  const acquisition = buyBusiness(contribution.state, 'restaurant', 1);
  if (!acquisition.ok) return { state, ok: false, message: acquisition.message };

  const nowMs = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  let policy = normalizeWorkforcePolicyState(
    acquisition.state.workforcePolicy,
    nowMs,
    career.jurisdictionId,
    career.status
  );
  policy = setRestaurantOperatingMode(policy, 'restaurant', 'MANAGER_OPERATED', 20, nowMs).state;
  policy = registerBusinessOwnership(
    policy,
    {
      idempotencyKey: `own-initial-restaurant:${state.createdAt}`,
      entityId: 'restaurant',
      businessName: 'Personal Restaurant Enterprise',
      sectorId: 'food',
      ownershipPct: 100,
      unitsOwned: acquisition.state.businesses.restaurant?.owned ?? 1,
      acquisitionValidated: true,
      effectiveFrom: nowMs,
    },
    nowMs
  ).state;
  const mgrReq = requestManagerAppointment(
    policy,
    {
      idempotencyKey: `mgr-initial-restaurant:${state.createdAt}`,
      entityId: 'restaurant',
      managerId: 'mgr-restaurant-initial',
      managerName: 'Dedicated General Manager',
      managerKind: 'HIRED_MANAGER',
      roleTitle: 'General Manager',
      monthlyCompensationUsd: 4_500,
      delegatedSpendLimitUsd: 5_000,
      effectiveFrom: nowMs,
    },
    nowMs
  );
  policy = mgrReq.state;
  const pendingMgr = policy.managementAppointments?.find(
    (m) => m.entityId === 'restaurant' && m.status === 'PENDING'
  );
  if (pendingMgr) {
    policy = activateManagerAppointment(policy, pendingMgr.appointmentId, nowMs).state;
  }
  policy = submitOutsideBusinessDisclosure(
    policy,
    {
      idempotencyKey: `obd-initial-restaurant:${state.createdAt}`,
      entityId: 'restaurant',
      entityName: 'Personal Restaurant Enterprise',
      industry: 'Food & Beverage',
      ownershipPct: 100,
      role: 'ACTIVE_OWNER',
      weeklyHours: 6,
      employerRelation: 'NONE',
      hasProcurementInfluence: false,
      usesEmployerAssets: false,
      competesWithEmployer: false,
      proposedMitigation: 'Operated by a dedicated general manager; separate Restaurant Business Ledger and non-overlapping hours.',
    },
    nowMs
  ).state;

  // Explicit Blueprint v1.0 rule: Employment remains ACTIVE simultaneously; NO automatic Executive Appointment!
  return {
    state: {
      ...acquisition.state,
      workforcePolicy: policy,
    },
    ok: true,
    message: 'Restaurant acquired! Your TWENTY 8 employment remains ACTIVE and Outside Business Disclosure (GREEN) is logged.',
    unlockedItems: acquisition.unlockedItems,
  };
}

/**
 * @deprecated Legacy combined transition retained for backward compatibility with
 * older saves and regression tests. New UI flows use `buyFirstRestaurantWhileEmployed`
 * alongside independent resignation/offboarding (`submitResignationCase`).
 */
export function resignAndBuyFirstRestaurant(state: GameState): ActionResult {
  const career = state.career;
  const price = getBusinessUnitBasePrice('restaurant');
  if (!career || career.status !== 'ACTIVE') {
    return { state, ok: false, message: 'An active TXT employment status is required.' };
  }
  if (career.currentShift) {
    return { state, ok: false, message: 'Complete the active TXT shift before resigning.' };
  }
  if ((state.businesses.restaurant?.owned ?? 0) > 0) {
    return { state, ok: false, message: 'A Restaurant is already owned by this player.' };
  }
  if (!gte(getPersonalFundsBalance(state.personalFinance), price)) {
    return { state, ok: false, message: 'Personal savings do not yet cover the Restaurant reference price.' };
  }

  const contribution = contributeTxtSavings(state, price);
  if (!contribution.ok) return { state, ok: false, message: contribution.message };
  const acquisition = buyBusiness(contribution.state, 'restaurant', 1);
  if (!acquisition.ok) return { state, ok: false, message: acquisition.message };

  const resignedCareer = {
    ...(acquisition.state.career ?? career),
    status: 'RESIGNED' as const,
    resignedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
  };
  return {
    state: { ...acquisition.state, career: resignedCareer },
    ok: true,
    message: 'You resigned from TWENTY 8 and acquired your first Restaurant. Founder capital was posted to the company ledger.',
    unlockedItems: acquisition.unlockedItems,
  };
}

export function upgradeBusinessLevel(state: GameState, businessId: string): ActionResult {
  const def = BUSINESS_MAP[businessId];
  const current = state.businesses[businessId];
  if (!def || !current || current.owned <= 0) {
    return { state, ok: false, message: 'Own this business before leveling up' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const summary = computeEconomy(state);
  const currentLevel = Math.max(1, current.level);
  const currentBranches = Math.max(1, current.branches);
  const targetBusinessState = { ...current, level: currentLevel + 1, branches: currentBranches };
  const hiring = evaluateWorkforceHiring(
    state,
    businessId,
    targetBusinessState,
    summary.workforce.availableByEducation
  );
  if (!hiring.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(hiring.evaluation, 'Insufficient qualified workforce for this level upgrade'),
    };
  }
  const cost = getBusinessLevelCost(businessId, currentLevel);
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!getBusinessReferenceCurrencyCompatible(businessId, entity.functionalCurrency)) return { state, ok: false, message: 'Business reference quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = `business-level-upgrade:${businessId}:${currentLevel}:${targetBusinessState.level}:${state.corporateRegistry.nextJournalSequence}`;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Business level capital upgrade — ' + def.name + ' to level ' + targetBusinessState.level,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'LEVEL_UPGRADE',
    costCategory: 'EQUIPMENT',
    assetClass: 'BUSINESS_LEVEL_UPGRADE',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    workforce: {
      ...state.workforce,
      ...applyWorkforceHiring(state.workforce, businessId, hiring.additions),
    },
    businesses: {
      ...state.businesses,
      [businessId]: targetBusinessState,
    },
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };
  const trackedHiring = Object.entries(hiring.additions).reduce(
    (currentState, [roleKey, count]) => addWorkforceEmploymentCohort(currentState, businessId, roleKey, count),
    next
  );
  const synced = syncMilestonesAndAchievements(trackedHiring);
  return {
    state: synced.state,
    ok: true,
    message: `${def.name} reached Level ${currentLevel + 1}`,
    unlockedItems: synced.unlocked,
  };
}

export function openBusinessBranch(state: GameState, businessId: string): ActionResult {
  const def = BUSINESS_MAP[businessId];
  const current = state.businesses[businessId];
  if (!def || !current || current.owned <= 0) {
    return { state, ok: false, message: 'Own this business before opening a branch' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const summary = computeEconomy(state);
  const currentLevel = Math.max(1, current.level);
  const currentBranches = Math.max(1, current.branches);
  const targetBusinessState = { ...current, level: currentLevel, branches: currentBranches + 1 };
  const hiring = evaluateWorkforceHiring(
    state,
    businessId,
    targetBusinessState,
    summary.workforce.availableByEducation
  );
  if (!hiring.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(hiring.evaluation, 'Insufficient qualified workforce to open this branch'),
    };
  }
  const cost = getBusinessBranchCost(businessId, currentBranches);
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!getBusinessReferenceCurrencyCompatible(businessId, entity.functionalCurrency)) return { state, ok: false, message: 'Business reference quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = `business-branch-expansion:${businessId}:${currentBranches}:${targetBusinessState.branches}:${state.corporateRegistry.nextJournalSequence}`;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Business branch construction — ' + def.name + ' branch #' + targetBusinessState.branches,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'BRANCH_EXPANSION',
    costCategory: 'CONSTRUCTION',
    assetClass: 'BUSINESS_BRANCH',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    capacityPerPeriod: fromNumber(def.baseCapacity),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    workforce: {
      ...state.workforce,
      ...applyWorkforceHiring(state.workforce, businessId, hiring.additions),
    },
    businesses: {
      ...state.businesses,
      [businessId]: targetBusinessState,
    },
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };
  const trackedHiring = Object.entries(hiring.additions).reduce(
    (currentState, [roleKey, count]) => addWorkforceEmploymentCohort(currentState, businessId, roleKey, count),
    next
  );
  const synced = syncMilestonesAndAchievements(trackedHiring);
  return {
    state: synced.state,
    ok: true,
    message: `Opened ${def.name} Branch #${current.branches + 1}`,
    unlockedItems: synced.unlocked,
  };
}

export function adjustBusinessWorkforce(
  state: GameState,
  businessId: string,
  roleId: string,
  delta: number
): ActionResult {
  const current = state.businesses[businessId];
  const education = getRoleEducation(roleId);
  if (!BUSINESS_MAP[businessId] || !current || current.owned <= 0 || !education) {
    return { state, ok: false, message: 'Business or job role not found' };
  }
  if (!Number.isFinite(delta) || delta === 0) {
    return { state, ok: false, message: 'Workforce adjustment must be a finite non-zero number' };
  }
  const amount = Math.max(1, Math.floor(Math.abs(delta)));
  const assignments = getBusinessAssignedWorkers(state, businessId);
  const currentAssigned = assignments[roleId] ?? ZERO;
  const roleNeed = getBusinessWorkforceMetrics(state, businessId, current).needs.find(
    (need) => need.roleId === roleId
  );
  if (!roleNeed) {
    return { state, ok: false, message: 'This job role is not part of this business workforce plan' };
  }

  if (delta > 0) {
    const requested = fromNumber(amount);
    const vacancy = subFloorZero(roleNeed.required, currentAssigned);
    if (!gte(vacancy, requested)) {
      return { state, ok: false, message: 'Recruitment exceeds the approved staffing requirement for this role' };
    }
    const summary = computeEconomy(state);
    const available = summary.workforce.availableByEducation[education] ?? ZERO;
    if (!gte(available, requested)) {
      return { state, ok: false, message: `Insufficient ${education}-qualified workforce` };
    }
  } else if (!gte(currentAssigned, fromNumber(amount))) {
    return { state, ok: false, message: 'Cannot lay off more workers than are assigned to this role' };
  }

  const nextAssigned = delta > 0
    ? add(currentAssigned, fromNumber(amount))
    : subFloorZero(currentAssigned, fromNumber(amount));
  const fullPayrollEnabled = state.workforceManagement?.legalCompliance?.payrollPolicies?.[businessId]?.fullPayrollEnabled === true;
  if (delta < 0 && fullPayrollEnabled) {
    const namedActiveEmployees = fromNumber(
      (state.workforceManagement?.legalCompliance?.employees ?? []).filter((employee) =>
        employee.businessId === businessId && employee.roleId === roleId && employee.status === 'active'
      ).length
    );
    if (!gte(nextAssigned, namedActiveEmployees)) {
      return {
        state,
        ok: false,
        message: 'Terminate named employees with a documented lifecycle decision before reducing this role below its active individual roster.',
      };
    }
  }
  const adjustedState: GameState = {
    ...state,
    workforce: {
      ...state.workforce,
      assignments: {
        ...state.workforce.assignments,
        [businessId]: { ...assignments, [roleId]: nextAssigned },
      },
    },
  };
  const nextState = delta > 0
    ? addWorkforceEmploymentCohort(adjustedState, businessId, roleId, fromNumber(amount))
    : invalidateWorkforceEmploymentTenure(adjustedState, businessId, roleId);
  return {
    state: nextState,
    ok: true,
    message: delta > 0
      ? `Recruited ${amount} ${JOB_ROLES[roleId]?.name ?? roleId}`
      : `Laid off ${amount} ${JOB_ROLES[roleId]?.name ?? roleId}`,
  };
}



function normalizeWorkforceCount(value: number | BigNum): BigNum {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? fromNumber(Math.floor(value)) : ZERO;
  }
  return isValidBN(value) && value.m > 0 ? floor(value) : ZERO;
}

export interface CreateWorkforceLeaveRequestInput {
  businessId: string;
  roleId: string;
  type: WorkforceLeaveType;
  employeeCount: number | BigNum;
  startOffsetDays: number;
  durationDays: number;
  continuousSickMonths?: number;
  evidenceReference?: string;
}

export function setWorkforceBusinessSchedule(
  state: GameState,
  businessId: string,
  schedule: WorkforceBusinessSchedule
): ActionResult {
  const business = state.businesses[businessId];
  if (!BUSINESS_MAP[businessId] || !business || business.owned <= 0) {
    return { state, ok: false, message: 'Owned business not found' };
  }
  const validationMessage = validateWorkforceBusinessSchedule(schedule);
  if (validationMessage) return { state, ok: false, message: validationMessage };

  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  return {
    state: {
      ...state,
      workforceManagement: {
        ...current,
        schedules: {
          ...current.schedules,
          [businessId]: {
            shiftsPerDay: schedule.shiftsPerDay,
            workDaysPerWeek: schedule.workDaysPerWeek,
            hoursPerShift: Math.floor(schedule.hoursPerShift),
            shiftStartHour: Math.floor(schedule.shiftStartHour),
            ...(schedule.workDaysPerWeek === 6
              ? { shortDayHours: Math.floor(schedule.shortDayHours ?? 5) }
              : {}),
            jurisdictionId: schedule.jurisdictionId ?? 'ID',
          },
        },
      },
    },
    ok: true,
    message: 'Work schedule updated. The 40-hour statutory weekly limit and operating capacity have been recalculated.',
  };
}

export function createWorkforceRequisition(
  state: GameState,
  businessId: string,
  roleId: string,
  requestedHeadcount: number | BigNum,
  priority: 'normal' | 'high' | 'critical' = 'normal'
): ActionResult {
  const business = state.businesses[businessId];
  if (!BUSINESS_MAP[businessId] || !business || business.owned <= 0 || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Owned business or job role not found' };
  }
  const headcount = normalizeWorkforceCount(requestedHeadcount);
  if (!gt(headcount, ZERO)) {
    return { state, ok: false, message: 'Requested headcount must be greater than zero' };
  }
  const metrics = getBusinessWorkforceMetrics(state, businessId, business);
  const need = metrics.needs.find((item) => item.roleId === roleId);
  if (!need || !gt(need.missing, ZERO)) {
    return { state, ok: false, message: 'This role has no approved vacancy' };
  }

  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  const reservedHeadcount = current.requisitions
    .filter((item) => item.businessId === businessId && item.roleId === roleId && item.status === 'open')
    .reduce((sum, item) => add(sum, subFloorZero(item.requestedHeadcount, item.filledHeadcount)), ZERO);
  if (!gte(need.missing, add(reservedHeadcount, headcount))) {
    return { state, ok: false, message: 'This vacancy is already reserved by another open requisition' };
  }
  const sequence = current.nextRequisitionSequence;
  const timestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const requisition = {
    id: 'workforce-req-' + sequence,
    businessId,
    roleId,
    requestedHeadcount: headcount,
    filledHeadcount: ZERO,
    priority,
    status: 'open' as const,
    createdDay: getCurrentWorkforceDay(state),
    createdAt: timestamp,
  };
  return {
    state: {
      ...state,
      workforceManagement: {
        ...current,
        requisitions: [...current.requisitions, requisition].slice(-1000),
        nextRequisitionSequence: sequence + 1,
      },
    },
    ok: true,
    message: 'Recruitment requisition opened for ' + formatBN(headcount, 'standard', { compact: true, decimals: 0 }) + ' ' + JOB_ROLES[roleId].name + '.',
  };
}

function hireWorkforceCohort(
  state: GameState,
  businessId: string,
  roleId: string,
  headcount: BigNum
): ActionResult {
  const business = state.businesses[businessId];
  const education = getRoleEducation(roleId);
  if (!business || business.owned <= 0 || !education) {
    return { state, ok: false, message: 'Business or workforce role not found' };
  }
  const metrics = getBusinessWorkforceMetrics(state, businessId, business);
  const roleNeed = metrics.needs.find((item) => item.roleId === roleId);
  const currentAssigned = getBusinessAssignedWorkers(state, businessId)[roleId] ?? ZERO;
  if (!roleNeed || !gte(subFloorZero(roleNeed.required, currentAssigned), headcount)) {
    return { state, ok: false, message: 'Requisition exceeds the current role vacancy' };
  }
  const available = computeEconomy(state).workforce.availableByEducation[education] ?? ZERO;
  if (!gte(available, headcount)) {
    return { state, ok: false, message: 'Not enough qualified labor is available in the labor market' };
  }
  const hiredState: GameState = {
    ...state,
    workforce: {
      ...state.workforce,
      assignments: {
        ...state.workforce.assignments,
        [businessId]: {
          ...(state.workforce.assignments[businessId] ?? {}),
          [roleId]: add(currentAssigned, headcount),
        },
      },
    },
  };
  return {
    state: addWorkforceEmploymentCohort(hiredState, businessId, roleId, headcount),
    ok: true,
    message: 'Workforce cohort hired and employment start date recorded.',
  };
}

export function fillWorkforceRequisition(
  state: GameState,
  requisitionId: string,
  requestedHeadcount?: number | BigNum
): ActionResult {
  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  const requisition = current.requisitions.find((item) => item.id === requisitionId && item.status === 'open');
  if (!requisition) return { state, ok: false, message: 'Open workforce requisition not found' };

  const remaining = subFloorZero(requisition.requestedHeadcount, requisition.filledHeadcount);
  const requested = requestedHeadcount === undefined ? remaining : normalizeWorkforceCount(requestedHeadcount);
  const headcount = min(remaining, requested);
  if (!gt(headcount, ZERO)) {
    return { state, ok: false, message: 'Requisition is already filled or has no valid headcount' };
  }

  const hiring = hireWorkforceCohort(state, requisition.businessId, requisition.roleId, headcount);
  if (!hiring.ok) return hiring;

  const filledHeadcount = add(requisition.filledHeadcount, headcount);
  const nextManagement = hiring.state.workforceManagement ?? current;
  return {
    state: {
      ...hiring.state,
      workforceManagement: {
        ...nextManagement,
        requisitions: nextManagement.requisitions.map((item) => item.id === requisitionId
          ? { ...item, filledHeadcount, status: gte(filledHeadcount, item.requestedHeadcount) ? 'filled' : 'open' }
          : item),
      },
    },
    ok: true,
    message: 'Hired ' + formatBN(headcount, 'standard', { compact: true, decimals: 0 }) + ' ' + (JOB_ROLES[requisition.roleId]?.name ?? requisition.roleId) + '.',
  };
}

export function createWorkforceLeaveRequest(
  state: GameState,
  input: CreateWorkforceLeaveRequestInput
): ActionResult {
  const business = state.businesses[input.businessId];
  if (!BUSINESS_MAP[input.businessId] || !business || business.owned <= 0 || !JOB_ROLES[input.roleId]) {
    return { state, ok: false, message: 'Owned business or job role not found' };
  }
  const employeeCount = normalizeWorkforceCount(input.employeeCount);
  const startOffsetDays = Math.floor(input.startOffsetDays);
  const durationDays = Math.floor(input.durationDays);
  if (
    !gt(employeeCount, ZERO) ||
    !Number.isFinite(startOffsetDays) || startOffsetDays < 0 || startOffsetDays > 365 ||
    !Number.isFinite(durationDays) || durationDays < 1 || durationDays > 365
  ) {
    return { state, ok: false, message: 'Leave request is outside the supported range' };
  }
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  if (!gte(assigned, employeeCount)) {
    return { state, ok: false, message: 'Leave headcount exceeds employees assigned to this role' };
  }

  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  const sequence = current.nextLeaveSequence;
  const timestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const meta = WORKFORCE_LEAVE_CATALOG[input.type];
  const protectionLevel = meta?.protectionLevel ?? 'optional';
  const sickMonths = input.type === 'sick'
    ? Math.max(1, Math.floor(input.continuousSickMonths ?? 1))
    : undefined;
  const payFactorPct = input.type === 'sick'
    ? getSickLeavePayFactorPct(sickMonths ?? 1)
    : input.type === 'unpaid'
      ? 0
      : 100;
  const evidenceReference = input.evidenceReference?.trim()
    ? input.evidenceReference.trim().slice(0, 160)
    : undefined;
  const request = {
    id: 'workforce-leave-' + sequence,
    businessId: input.businessId,
    roleId: input.roleId,
    type: input.type,
    employeeCount,
    startDay: getCurrentWorkforceDay(state) + startOffsetDays,
    durationDays,
    status: 'pending' as const,
    protectionLevel,
    ...(sickMonths !== undefined ? { continuousSickMonths: sickMonths } : {}),
    payFactorPct,
    ...(evidenceReference ? { evidenceReference } : {}),
    createdAt: timestamp,
  };
  return {
    state: {
      ...state,
      workforceManagement: {
        ...current,
        leaveRequests: [...current.leaveRequests, request].slice(-1000),
        nextLeaveSequence: sequence + 1,
      },
    },
    ok: true,
    message: protectionLevel === 'protected_statutory'
      ? `Protected statutory leave (${meta.label}) recorded for entitlement verification (${meta.statutoryRef}).`
      : 'Leave request recorded and awaits management review.',
  };
}

export function reviewWorkforceLeaveRequest(
  state: GameState,
  requestId: string,
  decision: Extract<WorkforceLeaveStatus, 'approved' | 'rejected'>
): ActionResult {
  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  const request = current.leaveRequests.find((item) => item.id === requestId && item.status === 'pending');
  if (!request) return { state, ok: false, message: 'Pending leave request not found' };

  const ent = getEnterprise(state);
  const protectedLeave = isProtectedStatutoryLeave(request.type);
  if (decision === 'rejected' && protectedLeave && ent.companyPolicyNotes.strictProtectedLeaveGuard) {
    return {
      state,
      ok: false,
      message: `${WORKFORCE_LEAVE_CATALOG[request.type].label} is a protected statutory entitlement (${WORKFORCE_LEAVE_CATALOG[request.type].statutoryRef}) and cannot be arbitrarily rejected.`,
    };
  }

  if (decision === 'approved') {
    const assigned = getBusinessAssignedWorkers(state, request.businessId)[request.roleId] ?? ZERO;
    if (!gte(assigned, request.employeeCount)) {
      return { state, ok: false, message: 'Leave headcount exceeds current assigned employees' };
    }

    const rangeEnd = request.startDay + request.durationDays - 1;
    for (let day = request.startDay; day <= rangeEnd; day += 1) {
      const alreadyAway = getWorkforceActiveLeaveCount(
        { workforceManagement: current },
        request.businessId,
        request.roleId,
        day
      );
      if (!gte(assigned, add(alreadyAway, request.employeeCount))) {
        return { state, ok: false, message: 'Approval would exceed the available headcount for this role' };
      }
    }

    if (request.type === 'long_service') {
      const lsEligible = getWorkforceLongServiceEligibleCount(
        state,
        request.businessId,
        request.roleId,
        request.startDay
      );
      if (!gte(lsEligible, request.employeeCount)) {
        return { state, ok: false, message: 'Long-service rest requires 5 consecutive years (1,825 days) of verified continuous service.' };
      }
    }

    if (request.type === 'annual') {
      if (hasLongServiceLeaveInCycle({ workforceManagement: current }, request.businessId, request.roleId, request.startDay)) {
        return { state, ok: false, message: 'UU 27/2026: Annual leave is not granted in the same cycle year that long-service rest is taken.' };
      }
      const eligibleEmployees = getWorkforceAnnualLeaveEligibleCount(
        state,
        request.businessId,
        request.roleId,
        request.startDay
      );
      if (!gte(eligibleEmployees, request.employeeCount)) {
        return { state, ok: false, message: 'Annual leave requires 12 months of verified continuous service for the requested employees.' };
      }
      const usedEmployeeDays = getWorkforceAnnualLeaveUsage(
        { workforceManagement: current },
        request.businessId,
        request.roleId,
        request.startDay
      );
      const annualAllowance = mulScalar(eligibleEmployees, 12);
      const requestedEmployeeDays = mulScalar(request.employeeCount, request.durationDays);
      if (!gte(annualAllowance, add(usedEmployeeDays, requestedEmployeeDays))) {
        return { state, ok: false, message: 'Annual leave exceeds the 12 employee-day per employee cycle allowance' };
      }
      if (Math.floor(request.startDay / 365) !== Math.floor(rangeEnd / 365)) {
        return { state, ok: false, message: 'Annual leave cannot cross a 365-day leave-cycle boundary' };
      }
    }
  }

  const timestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  return {
    state: {
      ...state,
      workforceManagement: {
        ...current,
        leaveRequests: current.leaveRequests.map((item) => item.id === requestId
          ? { ...item, status: decision, decidedAt: timestamp }
          : item),
      },
    },
    ok: true,
    message: decision === 'approved'
      ? 'Leave approved. Employees will be removed from operational availability during the approved period.'
      : 'Leave request rejected.',
  };
}

export function recordWorkforceAttendance(
  state: GameState,
  businessId: string,
  roleId: string,
  employeeCount: number | BigNum,
  status: WorkforceAttendanceStatus
): ActionResult {
  const business = state.businesses[businessId];
  if (!BUSINESS_MAP[businessId] || !business || business.owned <= 0 || !JOB_ROLES[roleId]) {
    return { state, ok: false, message: 'Owned business or job role not found' };
  }
  const count = normalizeWorkforceCount(employeeCount);
  if (!gt(count, ZERO)) {
    return { state, ok: false, message: 'Attendance headcount must be greater than zero' };
  }
  const assigned = getBusinessAssignedWorkers(state, businessId)[roleId] ?? ZERO;
  if (!gte(assigned, count)) {
    return { state, ok: false, message: 'Attendance headcount exceeds employees assigned to this role' };
  }

  const current = state.workforceManagement ?? createInitialWorkforceManagementState();
  const day = getCurrentWorkforceDay(state);
  const onLeave = getWorkforceActiveLeaveCount({ workforceManagement: current }, businessId, roleId, day);
  if (!gte(subFloorZero(assigned, onLeave), count)) {
    return {
      state,
      ok: false,
      message: status === 'absent'
        ? 'Absence exceeds employees not already on leave'
        : 'Present headcount exceeds employees available after approved leave',
    };
  }
  const timestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const entry = {
    id: 'attendance-' + businessId + '-' + roleId + '-' + day + '-' + status,
    businessId,
    roleId,
    employeeCount: count,
    day,
    status,
    recordedAt: timestamp,
  };
  return {
    state: {
      ...state,
      workforceManagement: {
        ...current,
        attendanceEntries: [
          ...current.attendanceEntries.filter((item) =>
            !(item.businessId === businessId && item.roleId === roleId && item.day === day && item.status === status) &&
            item.day >= day - 30
          ),
          entry,
        ].slice(-2000),
      },
    },
    ok: true,
    message: status === 'absent'
      ? 'Absence recorded. Effective staffing and operating capacity have been recalculated for today.'
      : 'Attendance recorded for today.',
  };
}

export function buyUpgrade(state: GameState, upgradeId: string): ActionResult {
  const def = UPGRADE_MAP[upgradeId];
  if (!def) return { state, ok: false, message: 'Upgrade not found' };
  if (state.upgrades.includes(upgradeId)) {
    return { state, ok: false, message: 'Upgrade already owned' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const summary = computeEconomy(state);
  const ev = evaluateRequirements(def.requirements, buildEconomyRequirementContext(state, summary));

  if (!ev.met) return { state, ok: false, message: 'Requirements not yet met' };
  const cost = getCatalogInvestmentPrice('UPGRADE', upgradeId, def.cost);
  if (!gte(state.cash, cost)) return { state, ok: false, message: 'Insufficient cash' };

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('UPGRADE', upgradeId, def.cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'upgrade-buy:' + upgradeId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Capitalised technical upgrade — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'TECHNICAL_UPGRADE',
    costCategory: 'EQUIPMENT',
    assetClass: 'TECHNICAL_UPGRADE',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    upgrades: [...state.upgrades, upgradeId],
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };
  const synced = syncMilestonesAndAchievements(next);
  return {
    state: synced.state,
    ok: true,
    message: `Unlocked ${def.name}`,
    unlockedItems: synced.unlocked,
  };
}

export function buyExpansion(state: GameState, expansionId: string): ActionResult {
  const def = EXPANSION_MAP[expansionId];
  if (!def) return { state, ok: false, message: 'Expansion not found' };
  if (state.expansions.includes(expansionId)) {
    return { state, ok: false, message: 'Expansion already completed' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const summary = computeEconomy(state);
  const ev = evaluateRequirements(def.requirements, buildEconomyRequirementContext(state, summary));

  if (!ev.met) return { state, ok: false, message: 'Requirements not yet met' };
  const cost = getCatalogInvestmentPrice('EXPANSION', expansionId, def.cost);
  if (!gte(state.cash, cost)) return { state, ok: false, message: 'Insufficient cash' };

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('EXPANSION', expansionId, def.cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'expansion-buy:' + expansionId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Capitalised facility expansion — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'FACILITY_EXPANSION',
    costCategory: 'CONSTRUCTION',
    assetClass: 'FACILITY_EXPANSION',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    expansions: [...state.expansions, expansionId],
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };
  const synced = syncMilestonesAndAchievements(next);
  return {
    state: synced.state,
    ok: true,
    message: `Completed ${def.name}`,
    unlockedItems: synced.unlocked,
  };
}

// ======================== SUPPLY CHAIN & CORPORATE ACTIONS ========================

export function orderProcurementBatch(
  state: GameState,
  chainId: SupplyChainId,
  metricOverride?: SupplyChainMetrics
): ActionResult {
  const def = SUPPLY_CHAIN_MAP[chainId];
  if (!def) return { state, ok: false, message: 'Supply chain not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const economy = metricOverride ? undefined : computeEconomy(state);
  const metric = metricOverride ?? economy!.supplyChains[chainId];
  if (!metric || !metric.active) {
    return { state, ok: false, message: 'Activate a producer or retailer in this chain first' };
  }
  if (!metric.hasRetail) {
    return { state, ok: false, message: 'Open a retail outlet before ordering wholesale inventory for this chain.' };
  }
  if (state.essentialServices?.enabled) {
    const infraSummary = economy?.essentialServices ?? computeEconomy(state).essentialServices;
    const logisticsOnline =
      (infraSummary.businessContinuity.logistics ?? 1) > 0 &&
      Boolean(infraSummary.services.transportation?.available) &&
      Boolean(infraSummary.services.logistics?.available);
    if (!logisticsOnline) {
      return {
        state,
        ok: false,
        message: 'Transportation and logistics infrastructure are offline; wholesale procurement cannot be delivered.',
      };
    }
  }
  // Partial-batch aware: ONLY charge for units that actually fit in warehouse!
  if (metric.procurementOrderUnits < 1) {
    return { state, ok: false, message: 'Warehouse is full' };
  }
  if (!gte(state.cash, metric.procurementBatchCost)) {
    return { state, ok: false, message: 'Insufficient cash for procurement order' };
  }

  const batchQty = fromNumber(metric.procurementOrderUnits);
  const prev = state.supplyChain[chainId];
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  const journal = entity ? postSimpleJournal(state.corporateRegistry, {
    transactionId: 'procurement:' + chainId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Prepaid supply-chain inventory — ' + def.productName,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'procurement',
    debitAccount: 'ASSET.INVENTORY',
    creditAccount: 'ASSET.CASH',
    amount: metric.procurementBatchCost,
    currency: entity.functionalCurrency,
  }) : { ok: false, registry: state.corporateRegistry };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, metric.procurementBatchCost),
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, metric.procurementBatchCost),
    },
    supplyChain: {
      ...state.supplyChain,
      [chainId]: {
        ...prev,
        warehouseInventory: add(prev.warehouseInventory, batchQty),
        // Mark units as already paid so selling them incurs ZERO duplicate cash COGS.
        warehousePaidUnits: add(prev.warehousePaidUnits ?? ZERO, batchQty),
        warehousePrepaidCostBasis: add(prev.warehousePrepaidCostBasis ?? ZERO, metric.procurementBatchCost),
      },
    },
  };
  return {
    state: next,
    ok: true,
    message: `Procured ${metric.procurementOrderUnits} ${def.unitLabel} of ${def.productName}`,
  };
}

/** Inventory share at which Auto Produce requests a supplier restock. */
export { AUTO_PRODUCE_RESTOCK_THRESHOLD };

/** Reversible configuration; purchasing is performed only by subsequent simulation ticks. */
export function setAutoProduceEnabled(state: GameState, enabled: boolean): ActionResult {
  return {
    state: {
      ...state,
      management: { ...state.management, autoProduceEnabled: enabled },
    },
    ok: true,
    message: enabled ? 'Auto Produce enabled' : 'Auto Produce disabled',
  };
}

/**
 * Automatically restocks retail-led supply chains when owned factory output cannot cover demand.
 * Purchases use the same cash validation and prepaid-inventory journal as manual procurement.
 * One batch per chain per simulation step bounds spending and tick cost.
 */
export function applyAutoProduce(
  state: GameState,
  metrics: Record<SupplyChainId, SupplyChainMetrics> = computeEconomy(state).supplyChains
): GameState {
  if (state.management.autoProduceEnabled !== true) return state;

  let next = state;
  for (const definition of SUPPLY_CHAINS) {
    const metric = metrics[definition.id];
    if (
      !metric?.active ||
      !metric.hasRetail ||
      (metric.hasProducer && gte(metric.productionRatePerSec, metric.customerDemandPerSec))
    ) {
      continue;
    }

    const totalCapacity = add(metric.warehouseCapacity, metric.retailCapacity);
    if (!gt(totalCapacity, ZERO)) continue;

    const totalInventory = add(metric.warehouseInventory, metric.retailInventory);
    const inventoryRatio = toNumberClamped(div(totalInventory, totalCapacity));
    if (!Number.isFinite(inventoryRatio) || inventoryRatio >= AUTO_PRODUCE_RESTOCK_THRESHOLD) {
      continue;
    }

    const order = orderProcurementBatch(next, definition.id, metric);
    if (order.ok) next = order.state;
  }
  return next;
}

/**
 * Unblocks warehouse_full and no_retail soft-locks deterministically with zero exploit:
 * - Always clears warehouse stock; also clears stranded retail buffer when no retail outlet exists.
 * - Refunds 75% of unitProductionCost on prepaid procured stock; clears unpaid factory stock for $0.
 */

export function liquidateChainInventory(state: GameState, chainId: SupplyChainId): ActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const def = SUPPLY_CHAIN_MAP[chainId];
  if (!def) return { state, ok: false, message: 'Supply chain not found' };

  const summary = computeEconomy(state);
  const metric = summary.supplyChains[chainId];
  if (!metric || !gt(metric.liquidatableUnits, ZERO)) {
    return { state, ok: false, message: 'No surplus inventory to clear' };
  }

  const prev = state.supplyChain[chainId];
  const clearedRetail = !metric.hasRetail;
  const refund = metric.liquidateRefundCash;
  const inventoryCarryingAmount = add(metric.liquidateRefundCash, metric.liquidateLoss);
  const clearedUnits = Math.floor(toNumberClamped(metric.liquidatableUnits));
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  const journal = gt(inventoryCarryingAmount, ZERO)
    ? entity
      ? postInventoryLiquidationJournal(state.corporateRegistry, {
          transactionId: 'inventory-liquidation:' + chainId + ':' + state.corporateRegistry.nextJournalSequence,
          entityId: entity.id,
          description: 'Inventory liquidation — ' + def.productName,
          postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
          currency: entity.functionalCurrency,
          inventoryCarryingAmount,
          salvageProceeds: refund,
          writeOffLoss: metric.liquidateLoss,
        })
      : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' }
    : { ok: true, registry: state.corporateRegistry, message: 'No inventory carrying value required a ledger entry.' };
  if (!journal.ok) return { state, ok: false, message: journal.message };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: add(state.cash, refund),
    lifetimeNetProfit: sub(state.lifetimeNetProfit, metric.liquidateLoss),
    supplyChain: {
      ...state.supplyChain,
      [chainId]: {
        ...prev,
        warehouseInventory: ZERO,
        warehousePaidUnits: ZERO,
        warehousePrepaidCostBasis: ZERO,
        warehouseUnpaidCostBasis: ZERO,
        retailInventory: clearedRetail ? ZERO : prev.retailInventory,
        retailPaidUnits: clearedRetail ? ZERO : prev.retailPaidUnits,
        retailPrepaidCostBasis: clearedRetail ? ZERO : prev.retailPrepaidCostBasis,
        retailUnpaidCostBasis: clearedRetail ? ZERO : prev.retailUnpaidCostBasis,
      },
    },
  };

  const currencySym =
    state.settings.currencyDisplay === 'CRD'
      ? '₵'
      : state.settings.currencyDisplay === 'GLD'
      ? 'Au '
      : '$';
  const refundText = gt(refund, ZERO)
    ? ` · Recovered ${formatBN(refund, state.settings.numberFormat, { currencySymbol: currencySym })}`
    : ' · Freed space';

  return {
    state: next,
    ok: true,
    message: `Cleared ${clearedUnits.toLocaleString('en-US')} ${def.unitLabel}${refundText}`,
  };
}

/**
 * Dedicated per-chain warehouse capacity expansion so players are NEVER soft-locked
 * waiting for Sector 4 (Logistics) to unlock Warehouse buildings.
 */
export function expandChainStorage(state: GameState, chainId: SupplyChainId): ActionResult {
  const def = SUPPLY_CHAIN_MAP[chainId];
  if (!def) return { state, ok: false, message: 'Supply chain not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };

  const summary = computeEconomy(state);
  const metric = summary.supplyChains[chainId];
  if (!metric || !metric.active) {
    return { state, ok: false, message: 'Activate this supply chain before expanding storage' };
  }
  const cost = metric.nextStorageUpgradeCost;
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash to expand warehouse' };
  }
  const prev = state.supplyChain[chainId];
  const nextTier = (prev.storageTier ?? 0) + 1;

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'warehouse-storage:' + chainId + ':' + nextTier + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Warehouse storage expansion — ' + def.chainName,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'FACILITY_EXPANSION',
    costCategory: 'CONSTRUCTION',
    assetClass: 'WAREHOUSE_CAPACITY',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.WAREHOUSE_CAPACITY',
    capacityPerPeriod: fromNumber(metric.storageUpgradeGainUnits),
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    supplyChain: {
      ...state.supplyChain,
      [chainId]: {
        ...prev,
        storageTier: nextTier,
      },
    },
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };

  return {
    state: next,
    ok: true,
    message: `Expanded ${def.chainName} storage (+${metric.storageUpgradeGainUnits.toLocaleString('en-US')} ${def.unitLabel})`,
  };
}

export function setProcurementTier(state: GameState, tier: ProcurementTier): ActionResult {
  const cfg = PROCUREMENT_TIERS[tier];
  const summary = computeEconomy(state);
  const ev = summary.finance.procurementEvals[tier];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met for ${cfg.label}`),
    };
  }
  return {
    state: {
      ...state,
      management: { ...state.management, procurementTier: tier },
    },
    ok: true,
    message: `Procurement set to ${cfg.label}`,
  };
}

export function setStaffingLevel(state: GameState, level: StaffingLevel): ActionResult {
  const cfg = STAFFING_LEVELS[level];
  const summary = computeEconomy(state);
  const ev = summary.finance.staffingEvals[level];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met for ${cfg.label}`),
    };
  }
  return {
    state: {
      ...state,
      management: { ...state.management, staffingLevel: level },
    },
    ok: true,
    message: `Workforce staffing updated to ${cfg.label}`,
  };
}

export function setMarketingTier(state: GameState, tier: MarketingTier): ActionResult {
  const cfg = MARKETING_TIERS[tier];
  const summary = computeEconomy(state);
  const ev = summary.finance.marketingEvals[tier];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met for ${cfg.label}`),
    };
  }
  return {
    state: {
      ...state,
      management: { ...state.management, marketingTier: tier },
    },
    ok: true,
    message: `Marketing budget updated to ${cfg.label}`,
  };
}

export function mergeSectorIntoHolding(state: GameState, sectorId: SectorId): ActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const secDef = SECTOR_MAP[sectorId];
  if (!secDef) return { state, ok: false, message: 'Sector not found' };
  const isLifeSciencesSector = sectorId === 'healthcare' || sectorId === 'frontier_biotech';
  const lifeSciencesAlreadyMerged = isLifeSciencesSector && state.management.mergedSectors.some(
    (mergedSectorId) => mergedSectorId === 'healthcare' || mergedSectorId === 'frontier_biotech'
  );
  if (state.management.mergedSectors.includes(sectorId) || lifeSciencesAlreadyMerged) {
    return { state, ok: false, message: isLifeSciencesSector ? 'Life Sciences already consolidated' : 'Sector already consolidated' };
  }
  const summary = computeEconomy(state);
  const ev = summary.finance.holdingMergerEvals[sectorId];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Requirements not yet met to merge ${secDef.name}`),
    };
  }
  const cost = getCatalogInvestmentPrice('HOLDING_SECTOR_MERGER', sectorId, getHoldingMergerCost(sectorId, state.management.mergedSectors.length));
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash for merger charter' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('HOLDING_SECTOR_MERGER', sectorId, cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'sector-merger:' + sectorId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Holding consolidation — ' + secDef.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'GOODWILL_ACQUISITION',
    costCategory: 'ACQUISITION',
    assetClass: 'HOLDING_CONSOLIDATION_GOODWILL',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.GOODWILL',
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: sub(state.cash, cost),
    management: {
      ...state.management,
      mergedSectors: [...state.management.mergedSectors, sectorId],
      subsidiaryCount: state.management.subsidiaryCount + 1,
      totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
    },
  };
  return {
    state: next,
    ok: true,
    message: `Merged ${secDef.name} into Holding (+18% Rev, -8% Exp)`,
  };
}

export function claimOfflineProgress(
  state: GameState,
  report: OfflineReport,
  now: number = Date.now()
): GameState {
  if (report.clockRollbackDetected) {
    return {
      ...state,
      lastSavedTimestamp: now,
      highestTimestampSeen: Math.max(state.highestTimestampSeen, now),
    };
  }
  const nextCashRaw = add(state.cash, report.totalEarned);
  const nextCash = nextCashRaw.m < 0 ? ZERO : nextCashRaw;
  const close = report.accountingClose;
  const marketRegistry = report.nextCorporateRegistry ?? state.corporateRegistry;
  const parentEntity = marketRegistry.entities.find((entity) => entity.id === 'player-parent-entity') ?? marketRegistry.entities[0];
  const dividendJournal = gt(report.marketDividendEarned ?? ZERO, ZERO) && parentEntity
    ? postSimpleJournal(marketRegistry, {
      transactionId: 'market-dividend-offline:' + state.lastSavedTimestamp + ':' + now,
      entityId: parentEntity.id,
      description: 'Offline portfolio dividend settlement',
      postedAt: close?.postedAt ?? now,
      sourceType: 'market_dividend',
      debitAccount: 'ASSET.CASH',
      creditAccount: 'REVENUE.MARKET_DIVIDENDS',
      amount: report.marketDividendEarned ?? ZERO,
      currency: parentEntity.functionalCurrency,
    })
    : null;
  const registryAfterDividends = dividendJournal?.ok ? dividendJournal.registry : marketRegistry;
  const operatingJournal = close ? postOperatingPeriodJournal(registryAfterDividends, close) : null;
  const next: GameState = {
    ...state,
    cash: nextCash,
    management: report.nextManagement ?? state.management,
    corporateRegistry: operatingJournal?.ok ? operatingJournal.registry : registryAfterDividends,
    capitalMarkets: report.nextCapitalMarkets ?? state.capitalMarkets,
    lifetimeEarned: add(state.lifetimeEarned, report.grossPositiveEarned),
    runEarned: add(state.runEarned, report.grossPositiveEarned),
    lifetimeNetProfit: add(
      state.lifetimeNetProfit,
      add(report.profitEarned ?? add(report.netIncomeEarned, report.autoClickEarned), report.marketProfitEarned ?? ZERO)
    ),
    supplyChain: report.nextSupplyChain ?? state.supplyChain,
    corporate: report.nextCorporate ?? state.corporate,
    essentialServices: report.nextEssentialServices ?? state.essentialServices,
    worldTime: report.nextWorldTime ?? state.worldTime,
    research: report.nextResearch ?? state.research,
    organization: report.nextOrganization ?? state.organization,
    workforce: report.nextWorkforce ?? state.workforce,
    workforceManagement: report.nextWorkforceManagement ?? state.workforceManagement,
    creatorEconomy: report.nextCreatorEconomy ?? state.creatorEconomy,
    parallelOperations: report.nextParallelOperations ?? state.parallelOperations,
    lastSavedTimestamp: now,
    highestTimestampSeen: Math.max(state.highestTimestampSeen, now),
  };
  const withAssetEmpire = advanceAssetEmpireTick(
    next,
    state.worldTime.elapsedSeconds,
    next.worldTime.elapsedSeconds
  );
  return syncMilestonesAndAchievements(withAssetEmpire).state;
}

export function applySimulatedDurationReport(
  state: GameState,
  report: OfflineReport,
  now: number = Date.now(),
  periodKeyPrefix: string = 'chrono'
): GameState | null {
  const nextCashRaw = add(state.cash, report.totalEarned);
  const nextCash = nextCashRaw.m < 0 ? ZERO : nextCashRaw;
  const close = report.accountingClose;
  const marketRegistry = report.nextCorporateRegistry ?? state.corporateRegistry;
  const parentEntity = marketRegistry.entities.find((entity) => entity.id === 'player-parent-entity') ?? marketRegistry.entities[0];
  const dividendJournal = gt(report.marketDividendEarned ?? ZERO, ZERO) && parentEntity
    ? postSimpleJournal(marketRegistry, {
      transactionId: 'market-dividend-' + periodKeyPrefix + ':' + state.worldTime.elapsedSeconds + ':' + now,
      entityId: parentEntity.id,
      description: 'Chrono Warp portfolio dividend settlement',
      postedAt: close?.postedAt ?? now,
      sourceType: 'market_dividend',
      debitAccount: 'ASSET.CASH',
      creditAccount: 'REVENUE.MARKET_DIVIDENDS',
      amount: report.marketDividendEarned ?? ZERO,
      currency: parentEntity.functionalCurrency,
    })
    : null;
  if (dividendJournal && !dividendJournal.ok) return null;
  const registryAfterDividends = dividendJournal?.ok ? dividendJournal.registry : marketRegistry;
  const operatingJournal = close ? postOperatingPeriodJournal(registryAfterDividends, close) : null;
  if (operatingJournal && !operatingJournal.ok) return null;

  const nextWorldTime = report.nextWorldTime ?? state.worldTime;
  const financialTimestamp = nextWorldTime.epochTimestamp + nextWorldTime.elapsedSeconds * 1000;
  const baseDigital = state.digitalBanking ?? createInitialDigitalBankingState();
  const expiry = expireCardAuthorizations(state.personalFinance, baseDigital, financialTimestamp);
  const cardExpiry = expireDebitCards(expiry.state, financialTimestamp);

  const next: GameState = {
    ...state,
    cash: nextCash,
    totalPlaySeconds: state.totalPlaySeconds + report.durationSeconds,
    management: report.nextManagement ?? state.management,
    corporateRegistry: operatingJournal?.ok ? operatingJournal.registry : registryAfterDividends,
    capitalMarkets: report.nextCapitalMarkets ?? state.capitalMarkets,
    lifetimeEarned: add(state.lifetimeEarned, report.grossPositiveEarned),
    runEarned: add(state.runEarned, report.grossPositiveEarned),
    lifetimeNetProfit: add(
      state.lifetimeNetProfit,
      add(report.profitEarned ?? add(report.netIncomeEarned, report.autoClickEarned), report.marketProfitEarned ?? ZERO)
    ),
    supplyChain: report.nextSupplyChain ?? state.supplyChain,
    corporate: report.nextCorporate ?? state.corporate,
    essentialServices: report.nextEssentialServices ?? state.essentialServices,
    worldTime: nextWorldTime,
    research: report.nextResearch ?? state.research,
    organization: report.nextOrganization ?? state.organization,
    workforce: report.nextWorkforce ?? state.workforce,
    workforceManagement: report.nextWorkforceManagement ?? state.workforceManagement,
    creatorEconomy: report.nextCreatorEconomy ?? state.creatorEconomy,
    parallelOperations: report.nextParallelOperations ?? state.parallelOperations,
    personalFinance: expiry.personalFinance,
    digitalBanking: cardExpiry.state,
  };
  const withAssetEmpire = advanceAssetEmpireTick(
    next,
    state.worldTime.elapsedSeconds,
    next.worldTime.elapsedSeconds
  );
  return syncMilestonesAndAchievements(withAssetEmpire).state;
}

export function runChronoAction(
  state: GameState,
  tierId: ChronoTierId,
  accountCode?: string,
  nowMs: number = Date.now()
): ChronoActionResult {
  return executeChronoAction(state, tierId, accountCode, nowMs, {
    advanceTickFn: advanceTick,
    applyDurationReportFn: applySimulatedDurationReport,
  });
}

export function performAscension(
  state: GameState,
  confirmed: boolean,
  now: number = Date.now()
): ActionResult {
  if (!confirmed) return { state, ok: false, message: 'Confirmation required' };
  const summary = computeEconomy(state);
  const preview = calculatePrestigePreview(state, summary);
  if (!preview.eligible) return { state, ok: false, message: 'Ascension requirements not met' };

  const historyEntry = {
    index: state.prestigeCount + 1,
    timestamp: now,
    lifetimeWealthAtAscension: state.lifetimeEarned,
    earned: preview.earned,
    businessesOwned: summary.totalBusinessesOwned,
    sectorsActive: summary.activeSectorCount,
  };

  const next: GameState = {
    ...state,
    cash: ZERO,
    runEarned: ZERO,
    businesses: {},
    workforce: createInitialWorkforceState(),
    workforceManagement: createInitialWorkforceManagementState(),
    upgrades: [],
    expansions: [],
    supplyChain: createInitialSupplyChainState(),
    management: createInitialManagementState(),
    corporate: createInitialCorporateState(),
    parallelOperations: resetParallelOperationsForAscension(state.parallelOperations),
    research: resetResearchForAscension(state.research),
    organization: resetOrganizationForAscension(state.organization, now),
    strategyLab: resetStrategyLabForAscension(state.strategyLab),
    essentialServices: resetEssentialServicesForAscension(),
    universalInventory: createInitialUniversalInventoryState(now),
    reserveSystem: createInitialReserveManagementState(now),
    prestigeCount: state.prestigeCount + 1,
    prestige: preview.newTotal,
    prestigeHistory: [historyEntry, ...state.prestigeHistory],
    lastSavedTimestamp: now,
    highestTimestampSeen: Math.max(state.highestTimestampSeen, now),
  };

  const synced = syncMilestonesAndAchievements(next);
  return {
    state: synced.state,
    ok: true,
    message: `Ascension #${next.prestigeCount} completed`,
    unlockedItems: synced.unlocked,
  };
}

export function updateSettings(
  state: GameState,
  partial: Partial<GameSettings>
): GameState {
  const maxOfflineHours =
    partial.maxOfflineHours !== undefined
      ? Math.max(1, Math.min(72, Math.round(partial.maxOfflineHours)))
      : state.settings.maxOfflineHours;
  return {
    ...state,
    settings: {
      ...state.settings,
      ...partial,
      themeMode: 'amoled',
      maxOfflineHours,
    },
  };
}

// ======================== PHASE 3: TREASURY, DEBT, M&A ACTIONS ========================

export function buyInvestment(
  state: GameState,
  instrumentId: InvestmentId,
  lots = 1
): ActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const def = INVESTMENT_MAP[instrumentId];
  if (!def) return { state, ok: false, message: 'Instrument not found' };
  const safeLots = Math.max(1, Math.floor(lots));
  const summary = computeEconomy(state);
  const ev = summary.finance.investmentEvals[instrumentId];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met for ${def.name}`),
    };
  }
  const lotPrice = getCatalogInvestmentPrice('FINANCIAL_INSTRUMENT', instrumentId, def.unitSize);
  const cost = mulScalar(lotPrice, safeLots);
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash' };
  }
  const prevHeld = state.corporate.investments[instrumentId] ?? ZERO;
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('FINANCIAL_INSTRUMENT', instrumentId, def.unitSize, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const journal = entity ? postSimpleJournal(state.corporateRegistry, {
    transactionId: 'investment-buy:' + instrumentId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Investment purchase — ' + def.name,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'investment',
    debitAccount: 'ASSET.INVESTMENTS',
    creditAccount: 'ASSET.CASH',
    amount: cost,
    currency: entity.functionalCurrency,
  }) : { ok: false, registry: state.corporateRegistry };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: sub(state.cash, cost),
      management: {
        ...state.management,
        totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
      },
      corporate: {
        ...state.corporate,
        investments: {
          ...state.corporate.investments,
          [instrumentId]: add(prevHeld, cost),
        },
      },
    },
    ok: true,
    message: `Allocated ${safeLots}× ${def.name}`,
  };
}

export function sellInvestment(
  state: GameState,
  instrumentId: InvestmentId,
  sellAll = false
): ActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const def = INVESTMENT_MAP[instrumentId];
  if (!def) return { state, ok: false, message: 'Instrument not found' };
  const lotPrice = getCatalogInvestmentPrice('FINANCIAL_INSTRUMENT', instrumentId, def.unitSize);
  const held = state.corporate.investments[instrumentId] ?? ZERO;
  if (!gte(held, lotPrice) && !(sellAll && held.m > 0)) {
    return { state, ok: false, message: 'No holdings to liquidate' };
  }
  const amount = sellAll ? held : lotPrice;
  const remaining = subFloorZero(held, amount);
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('FINANCIAL_INSTRUMENT', instrumentId, lotPrice, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const journal = entity ? postSimpleJournal(state.corporateRegistry, {
    transactionId: 'investment-sell:' + instrumentId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Investment liquidation — ' + def.name,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'investment',
    debitAccount: 'ASSET.CASH',
    creditAccount: 'ASSET.INVESTMENTS',
    amount: amount,
    currency: entity.functionalCurrency,
  }) : { ok: false, registry: state.corporateRegistry };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: add(state.cash, amount),
      management: {
        ...state.management,
        totalInvestedCapital: subFloorZero(state.management.totalInvestedCapital, amount),
      },
      corporate: {
        ...state.corporate,
        investments: {
          ...state.corporate.investments,
          [instrumentId]: remaining,
        },
      },
    },
    ok: true,
    message: `Liquidated ${def.name} to cash`,
  };
}

export function borrowFromFacility(
  state: GameState,
  facilityId: DebtFacilityId,
  amount = undefined as ReturnType<typeof mulScalar> | undefined
): ActionResult {
  const fac = DEBT_FACILITY_MAP[facilityId];
  if (!fac) return { state, ok: false, message: 'Credit facility not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const summary = computeEconomy(state);
  const ev = summary.finance.debtEvals[facilityId];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Underwriting requirements not met for ${fac.name}`),
    };
  }
  const unlockedFacilityIds = (Object.keys(summary.finance.debtEvals) as DebtFacilityId[]).filter(
    (id) => summary.finance.debtEvals[id]?.met
  );
  const avail = getFacilityAvailableCredit(
    facilityId,
    state.corporate,
    subFloorZero(summary.totalAssets, summary.essentialServices.playerPublicTreasury),
    summary.activeSectorCount,
    unlockedFacilityIds
  );
  if (avail.m <= 0) {
    return { state, ok: false, message: 'Credit limit reached' };
  }
  // Default draw = 25% of available facility headroom (deterministic & bounded)
  const draw = amount && amount.m > 0 ? (gte(avail, amount) ? amount : avail) : mulScalar(avail, 0.25);
  if (draw.m <= 0) return { state, ok: false, message: 'No borrowable headroom' };

  const prevDebt = state.corporate.debt[facilityId] ?? ZERO;
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  const journal = entity ? postSimpleJournal(state.corporateRegistry, {
    transactionId: 'debt-draw:' + facilityId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Credit facility draw — ' + fac.name,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'debt',
    debitAccount: 'ASSET.CASH',
    creditAccount: 'LIABILITY.DEBT.' + facilityId,
    amount: draw,
    currency: entity.functionalCurrency,
  }) : { ok: false, registry: state.corporateRegistry };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: add(state.cash, draw),
      corporate: {
        ...state.corporate,
        debt: {
          ...state.corporate.debt,
          [facilityId]: add(prevDebt, draw),
        },
      },
    },
    ok: true,
    message: `Drawn liquidity from ${fac.name}`,
  };
}

export function repayToFacility(
  state: GameState,
  facilityId: DebtFacilityId,
  repayAll = false
): ActionResult {
  const fac = DEBT_FACILITY_MAP[facilityId];
  if (!fac) return { state, ok: false, message: 'Credit facility not found' };
  const principal = state.corporate.debt[facilityId] ?? ZERO;
  if (principal.m <= 0) return { state, ok: false, message: 'No balance to repay' };
  if (state.cash.m <= 0) return { state, ok: false, message: 'Insufficient cash' };

  const target = repayAll ? principal : mulScalar(principal, 0.25);
  const payment = gte(state.cash, target) ? target : state.cash;
  const remaining = subFloorZero(principal, payment);
  const cleaned = remaining.m > 0 && principal.e - remaining.e > 6 ? ZERO : remaining;

  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  const journal = entity ? postSimpleJournal(state.corporateRegistry, {
    transactionId: 'debt-repayment:' + facilityId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Credit facility principal repayment — ' + fac.name,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'debt',
    debitAccount: 'LIABILITY.DEBT.' + facilityId,
    creditAccount: 'ASSET.CASH',
    amount: payment,
    currency: entity.functionalCurrency,
  }) : { ok: false, registry: state.corporateRegistry };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: subFloorZero(state.cash, payment),
      corporate: {
        ...state.corporate,
        debt: {
          ...state.corporate.debt,
          [facilityId]: cleaned,
        },
      },
    },
    ok: true,
    message: `Repaid ${fac.name} principal`,
  };
}

export function acquireCompany(state: GameState, acquisitionId: string): ActionResult {
  const def = ACQUISITION_MAP[acquisitionId];
  if (!def) return { state, ok: false, message: 'Acquisition target not found' };
  if (state.corporate.acquisitions.includes(acquisitionId)) {
    return { state, ok: false, message: 'Company already acquired' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const summary = computeEconomy(state);
  const cost = getCatalogInvestmentPrice('CORPORATE_ACQUISITION', acquisitionId, def.cost);
  const ev = summary.finance.acquisitionEvals[acquisitionId];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met to acquire ${def.name}`),
    };
  }
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash for acquisition' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('CORPORATE_ACQUISITION', acquisitionId, def.cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'company-acquisition:' + acquisitionId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Acquisition of subsidiary investment — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'ACQUISITION',
    costCategory: 'ACQUISITION',
    assetClass: 'SUBSIDIARY_INVESTMENT',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.INVESTMENT_IN_SUBSIDIARIES',
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: sub(state.cash, cost),
      management: {
        ...state.management,
        totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
      },
      corporate: {
        ...state.corporate,
        acquisitions: [...state.corporate.acquisitions, acquisitionId],
      },
    },
    ok: true,
    message: `Acquired ${def.name}`,
  };
}

export function executeCorporateMerger(state: GameState, mergerId: string): ActionResult {
  const def = CORPORATE_MERGER_MAP[mergerId];
  if (!def) return { state, ok: false, message: 'Merger not found' };
  if (state.corporate.mergers.includes(mergerId)) {
    return { state, ok: false, message: 'Merger already completed' };
  }
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const summary = computeEconomy(state);
  const cost = getCatalogInvestmentPrice('CORPORATE_MERGER', mergerId, def.cost);
  const ev = summary.finance.mergerEvals[mergerId];
  if (ev && !ev.met) {
    return {
      state,
      ok: false,
      message: firstUnmetMessage(ev, `Prerequisites not met for ${def.name}`),
    };
  }
  if (!gte(state.cash, cost)) {
    return { state, ok: false, message: 'Insufficient cash for merger charter' };
  }
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('CORPORATE_MERGER', mergerId, def.cost, entity.functionalCurrency)) return { state, ok: false, message: 'Investment quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const journal = entity ? postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: 'corporate-merger:' + mergerId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Corporate merger charter — ' + def.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: cost,
    investmentType: 'GOODWILL_ACQUISITION',
    costCategory: 'ACQUISITION',
    assetClass: 'CORPORATE_MERGER_GOODWILL',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.GOODWILL',
  }) : { ok: false, registry: state.corporateRegistry, message: 'Parent legal entity not found.' };
  if (!journal.ok) return { state, ok: false, message: 'Could not post financial transaction journal.' };

  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: sub(state.cash, cost),
      management: {
        ...state.management,
        totalInvestedCapital: add(state.management.totalInvestedCapital, cost),
      },
      corporate: {
        ...state.corporate,
        mergers: [...state.corporate.mergers, mergerId],
      },
    },
    ok: true,
    message: `Completed ${def.name}`,
  };
}

export function toggleDividendReinvest(state: GameState): GameState {
  return {
    ...state,
    corporate: {
      ...state.corporate,
      dividendReinvest: !state.corporate.dividendReinvest,
    },
  };
}

// ======================== STRATEGY LAB ACTIONS ========================

export function setStrategyDoctrine(
  state: GameState,
  doctrineId: StrategyDoctrineId
): ActionResult {
  const summary = computeEconomy(state);
  const res = applySetStrategyDoctrine(state, summary, doctrineId);
  if (!res.ok) return res;
  const synced = syncMilestonesAndAchievements(res.state);
  return {
    state: synced.state,
    ok: true,
    message: res.message,
    unlockedItems: synced.unlocked,
  };
}

export function certifyStrategyAudit(
  state: GameState,
  auditId: StrategyAuditId
): ActionResult {
  const summary = computeEconomy(state);
  const res = applyCertifyStrategyAudit(state, summary, auditId);
  if (!res.ok) return res;
  const synced = syncMilestonesAndAchievements(res.state);
  return {
    state: synced.state,
    ok: true,
    message: res.message,
    unlockedItems: synced.unlocked,
  };
}

export function claimStrategyMandate(
  state: GameState,
  mandateId: StrategyMandateId
): ActionResult {
  const summary = computeEconomy(state);
  const res = applyClaimStrategyMandate(state, summary, mandateId);
  if (!res.ok) return res;
  const synced = syncMilestonesAndAchievements(res.state);
  return {
    state: synced.state,
    ok: true,
    message: res.message,
    unlockedItems: synced.unlocked,
  };
}

export function setHybridReinvestTarget(
  state: GameState,
  targetPct: number
): ActionResult {
  const res = applyHybridReinvestTarget(state, targetPct);
  return {
    state: res.state,
    ok: res.ok,
    message: res.message,
  };
}
