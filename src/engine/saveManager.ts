import { deserializeBN, gte, isValidBN, mul, serializeBN, subFloorZero, toNumberClamped, ZERO } from './bigNum';
import { createInitialCorporateState } from './corporate';
import { ESSENTIAL_SERVICES } from './data/essentialServices';
import { createInitialEssentialServicesState } from './essentialServices';
import { createWorldBaselineFacilities, getWorldOpeningPublicReserve } from './worldEconomy';
import { createInitialWorldTimeState, getWorldTimeSnapshot } from './worldTime';
import { createInitialWorkforceState, getBusinessWorkforceDemand, JOB_ROLES } from './workforce';
import { normalizeWorkforceManagementState, serializeWorkforceManagementState } from './workforceManagement';
import { BUSINESS_MAP } from './data/industries';
import { DEBT_FACILITIES, INVESTMENT_INSTRUMENTS } from './data/corporate';
import { getMaxOmegaIndexFromIds } from './data/milestones';
import { RESEARCH_MATERIALS, RESEARCH_NODE_MAP, createInitialResearchState } from './data/research';
import { SUPPLY_CHAINS } from './data/supplyChain';
import {
  createInitialManagementState,
  createInitialSupplyChainState,
} from './supplyChain';
import { MAX_GAME_NOTIFICATION_HISTORY } from './types';
import type {
  CorporateFinanceState,
  DebtFacilityId,
  EssentialServiceId,
  EssentialServicesState,
  GameSettings,
  GameNotification,
  GameState,
  InvestmentId,
  MarketingTier,
  ProcurementTier,
  SectorId,
  SerializedGameState,
  SerializedSupplyChainProductState,
  SerializedEssentialServicesState,
  StaffingLevel,
  SupplyChainId,
  SupplyChainProductState,
  SerializedResearchState,
  WorkforceState,
  ResearchMaterialId,
  ResearchFacilityId,
} from './types';

import type { LocalRivalLeagueState } from './rivalLeague';
import { parseRivalLeagueData } from './rivalLeague';
import { normalizeOrganizationState, normalizePlayerProfile } from './organization';
import { deserializeCorporateRegistryState, serializeCorporateRegistryState, createInitialCorporateRegistryState } from './regulatory/registry';
import { postMigrationOpeningBalance } from './regulatory/accounting';
import { createInitialCapitalMarketsState, deserializeCapitalMarketsState, serializeCapitalMarketsState } from './capitalMarkets';
import { normalizeStrategyLabState } from './strategyLab';
import { normalizeCareerState, serializeCareerState } from './career';
import { normalizeFreelanceMarketState, serializeFreelanceMarketState } from './freelanceMarketplace';
import { normalizeCreatorEconomyState } from './creatorEconomy';
import { normalizeFounderGiftState, findOpeningGift } from './founderGifts';
import { normalizeExecutiveInboxState } from './executiveInbox';
import { normalizeNpcSocialState } from './npc/socialEngine';
import { normalizeTalentAcquisitionState } from './talent/talentEngine';
import { normalizeWorkforcePolicyState } from './workforcePolicy/policyEngine';
import { normalizeCorporateCalendarState } from './calendar';
import { deserializeChronoBoostState, serializeChronoBoostState } from './chronoBoost';
import {
  createInitialBankingState,
  deserializeBankingState,
  reconcileBanking,
  serializeBankingState,
} from './finance/banking';
import {
  createInitialInterbankState,
  deserializeInterbankState,
  reconcileInterbankState,
  serializeInterbankState,
  type InterbankState,
} from './finance/interbank';
import {
  createInitialWalletPaymentsState,
  deserializeWalletPaymentsState,
  reconcileWalletPayments,
  serializeWalletPaymentsState,
  type WalletPaymentsState,
} from './finance/walletPayments';
import {
  createInitialDigitalBankingState,
  deserializeDigitalBankingState,
  reconcileDigitalBanking,
  serializeDigitalBankingState,
  type DigitalBankingState,
} from './finance/digitalBanking';
import { createInitialShopState, deserializeShopState, reconcileShopState, serializeShopState } from './shop';
import {
  createInitialParallelOperationsState,
  deserializeParallelOperationsState,
  serializeParallelOperationsState,
} from './parallelOperations';
import {
  deserializeAssetEmpireState,
  serializeAssetEmpireState,
} from '../assetEmpire/engine';
import {
  enqueueIndexedDbFullClear,
  enqueueIndexedDbHistoryClear,
  enqueueIndexedDbSave,
  getSaveStorageAccess,
  initializeIndexedDbSaveStorage,
  isSaveStorageWriter,
  type SaveStorageAccess,
} from './indexedDbSave';
import {
  createInitialPersonalFinanceState,
  deserializePersonalFinanceState,
  getPersonalFundsBalance,
  migrateLegacyPersonalSavings,
  reconcilePersonalFinance,
  serializePersonalFinanceState,
  type PersonalFinanceState,
} from './finance/core';
import {
  createInitialBpeState,
  deserializeBpeState,
  serializeBpeState,
} from './finance/bpeState';
import {
  deserializeCausalWorldSimulationState,
  serializeCausalWorldSimulationState,
} from './causal/eventPropagation';
import {
  deserializeUniversalInventoryState,
  serializeUniversalInventoryState,
} from './inventory';
import {
  deserializeReserveManagementState,
  serializeReserveManagementState,
} from './reserve';

export const SAVE_SCHEMA_VERSION = 31;
export const PRIMARY_SAVE_KEY = 'beyond_vigintillion_save_v2';
export const BACKUP_SAVE_KEY = 'beyond_vigintillion_backup_v2';
export const CORRUPT_PRIMARY_SAVE_KEY = 'beyond_vigintillion_corrupt_primary_archive_v1';
export const CORRUPT_BACKUP_SAVE_KEY = 'beyond_vigintillion_corrupt_backup_archive_v1';
export const CORRUPT_SAVE_ARCHIVE_KEY = 'beyond_vigintillion_corrupt_archive_v1';


const VALID_NOTIFICATION_TABS = new Set([
  'dashboard', 'inbox', 'gifts', 'career', 'freelance', 'creator-economy', 'profile', 'organization',
  'workforce', 'empire', 'operations', 'corporate', 'banking', 'industries',
  'upgrades', 'expansion', 'prestige', 'achievements', 'statistics', 'leaderboard',
  'settings', 'infrastructure', 'map', 'markets', 'global-corporate', 'taxonomy',
  'research', 'shop', 'npc-contacts',
]);

function normalizeNotificationHistory(raw: unknown): GameNotification[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: GameNotification[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 128 || seen.has(item.id)) continue;
    if (typeof item.message !== 'string' || !item.message.trim()) continue;
    if (!['economy', 'milestone', 'system'].includes(String(item.category))) continue;
    if (!['info', 'success', 'warning', 'error'].includes(String(item.tone))) continue;
    const timestamp = Number(item.timestamp);
    if (!Number.isFinite(timestamp) || timestamp <= 0) continue;
    const notification: GameNotification = {
      id: item.id,
      message: item.message.slice(0, 2000),
      category: item.category as GameNotification['category'],
      tone: item.tone as GameNotification['tone'],
      timestamp,
      read: item.read === true,
    };
    if (typeof item.actionLabel === 'string' && item.actionLabel.trim()) {
      notification.actionLabel = item.actionLabel.slice(0, 120);
    }
    if (typeof item.targetTab === 'string' && VALID_NOTIFICATION_TABS.has(item.targetTab)) {
      notification.targetTab = item.targetTab as GameNotification['targetTab'];
    }
    seen.add(item.id);
    result.push(notification);
    if (result.length >= MAX_GAME_NOTIFICATION_HISTORY) break;
  }
  return result;
}

export interface SaveEnvelope {
  version: number;
  /** 1 = GameState checksum; 2 = complete GameState + Rival League snapshot checksum. */
  checksumVersion?: 1 | 2;
  checksum: string;
  savedAt: number;
  data: SerializedGameState;
  rivalLeague?: LocalRivalLeagueState;
}

export const DEFAULT_SETTINGS: GameSettings = {
  numberFormat: 'standard',
  currencyDisplay: 'USD',
  themeMode: 'amoled',
  animationQuality: 'high',
  soundEnabled: true,
  sovereignAudioEnabled: true,
  autoSaveEnabled: true,
  showOfflineReport: true,
  compactNumbers: true,
  performanceMode: false,
  autoClickerEnabled: true,
  maxOfflineHours: 24,
};

/**
 * Lightweight deterministic FNV-1a checksum to detect corrupted/truncated save payloads.
 */
export function computeChecksum(payload: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function serializeState(state: GameState): SerializedGameState {
  const serializedChain = {} as Record<SupplyChainId, SerializedSupplyChainProductState>;
  for (const chain of SUPPLY_CHAINS) {
    const p = state.supplyChain[chain.id] ?? {
      warehouseInventory: ZERO,
      retailInventory: ZERO,
      warehousePaidUnits: ZERO,
      retailPaidUnits: ZERO,
      warehousePrepaidCostBasis: ZERO,
      warehouseUnpaidCostBasis: ZERO,
      retailPrepaidCostBasis: ZERO,
      retailUnpaidCostBasis: ZERO,
      cumulativeProduced: ZERO,
      cumulativeSold: ZERO,
    };
    serializedChain[chain.id] = {
      warehouseInventory: serializeBN(p.warehouseInventory),
      retailInventory: serializeBN(p.retailInventory),
      warehousePaidUnits: serializeBN(p.warehousePaidUnits ?? ZERO),
      retailPaidUnits: serializeBN(p.retailPaidUnits ?? ZERO),
      warehousePrepaidCostBasis: serializeBN(p.warehousePrepaidCostBasis ?? ZERO),
      warehouseUnpaidCostBasis: serializeBN(p.warehouseUnpaidCostBasis ?? ZERO),
      retailPrepaidCostBasis: serializeBN(p.retailPrepaidCostBasis ?? ZERO),
      retailUnpaidCostBasis: serializeBN(p.retailUnpaidCostBasis ?? ZERO),
      cumulativeProduced: serializeBN(p.cumulativeProduced),
      cumulativeSold: serializeBN(p.cumulativeSold),
      storageTier: Math.max(0, Math.floor(p.storageTier ?? 0)),
    };
  }

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    cash: serializeBN(state.cash),
    lifetimeEarned: serializeBN(state.lifetimeEarned),
    runEarned: serializeBN(state.runEarned),
    lifetimeNetProfit: serializeBN(state.lifetimeNetProfit),
    totalClicks: Math.max(0, Math.floor(state.totalClicks)),
    totalPlaySeconds: Math.max(0, state.totalPlaySeconds),
    worldTime: { ...state.worldTime },
    businesses: state.businesses,
    upgrades: [...new Set(state.upgrades)],
    expansions: [...new Set(state.expansions)],
    achievements: [...new Set(state.achievements)],
    claimedMilestones: [...new Set(state.claimedMilestones)],
    highestDynamicMilestoneIndex: Math.max(0, Math.floor(state.highestDynamicMilestoneIndex ?? 0)),
    prestigeCount: Math.max(0, Math.floor(state.prestigeCount)),
    prestige: {
      legacyPoints: serializeBN(state.prestige.legacyPoints),
      cosmicTokens: serializeBN(state.prestige.cosmicTokens),
      infinityShards: serializeBN(state.prestige.infinityShards),
      transcendenceEnergy: serializeBN(state.prestige.transcendenceEnergy),
    },
    prestigeHistory: state.prestigeHistory.map((h) => ({
      index: h.index,
      timestamp: h.timestamp,
      lifetimeWealthAtAscension: serializeBN(h.lifetimeWealthAtAscension),
      earned: {
        legacyPoints: serializeBN(h.earned.legacyPoints),
        cosmicTokens: serializeBN(h.earned.cosmicTokens),
        infinityShards: serializeBN(h.earned.infinityShards),
        transcendenceEnergy: serializeBN(h.earned.transcendenceEnergy),
      },
      businessesOwned: h.businessesOwned,
      sectorsActive: h.sectorsActive,
    })),
    settings: { ...DEFAULT_SETTINGS, ...state.settings },
    supplyChain: serializedChain,
    management: {
      procurementTier: state.management.procurementTier,
      staffingLevel: state.management.staffingLevel,
      marketingTier: state.management.marketingTier,
      mergedSectors: [...new Set(state.management.mergedSectors)],
      subsidiaryCount: state.management.subsidiaryCount,
      totalInvestedCapital: serializeBN(state.management.totalInvestedCapital),
      autoProduceEnabled: state.management.autoProduceEnabled === true,
    },
    corporate: {
      investments: Object.fromEntries(
        INVESTMENT_INSTRUMENTS.map((i) => [
          i.id,
          serializeBN(state.corporate?.investments[i.id] ?? ZERO),
        ])
      ) as Record<InvestmentId, ReturnType<typeof serializeBN>>,
      debt: Object.fromEntries(
        DEBT_FACILITIES.map((f) => [
          f.id,
          serializeBN(state.corporate?.debt[f.id] ?? ZERO),
        ])
      ) as Record<DebtFacilityId, ReturnType<typeof serializeBN>>,
      acquisitions: [...new Set(state.corporate?.acquisitions ?? [])],
      mergers: [...new Set(state.corporate?.mergers ?? [])],
      dividendReinvest: Boolean(state.corporate?.dividendReinvest),
    },
    essentialServices: {
      enabled: Boolean(state.essentialServices?.enabled),
      population: serializeBN(state.essentialServices?.population ?? ZERO),
      populationLedger: {
        cumulativeBirths: serializeBN(state.essentialServices?.populationLedger?.cumulativeBirths ?? ZERO),
        cumulativeDeaths: serializeBN(state.essentialServices?.populationLedger?.cumulativeDeaths ?? ZERO),
        cumulativeImmigration: serializeBN(state.essentialServices?.populationLedger?.cumulativeImmigration ?? ZERO),
        cumulativeEmigration: serializeBN(state.essentialServices?.populationLedger?.cumulativeEmigration ?? ZERO),
      },
      facilities: Object.fromEntries(
        ESSENTIAL_SERVICES.map((service) => {
          const facility = state.essentialServices?.facilities?.[service.id];
          return [service.id, {
            facilities: Math.max(0, Math.floor(facility?.facilities ?? 0)),
            condition: Math.max(0, Math.min(1, facility?.condition ?? 1)),
            reserves: Math.max(0, facility?.reserves ?? 0),
          }];
        })
      ) as EssentialServicesState['facilities'],
      baselineFacilities: Object.fromEntries(
        ESSENTIAL_SERVICES.map((service) => [
          service.id,
          Math.max(0, Math.floor(state.essentialServices?.baselineFacilities?.[service.id] ?? 0)),
        ])
      ) as Record<EssentialServiceId, number>,
      governmentBudget: serializeBN(state.essentialServices?.governmentBudget ?? ZERO),
      playerPublicTreasury: serializeBN(state.essentialServices?.playerPublicTreasury ?? ZERO),
      administrationCenters: Math.max(1, Math.floor(state.essentialServices?.administrationCenters ?? 1)),
      taxRate: Math.max(0, Math.min(0.25, state.essentialServices?.taxRate ?? 0.02)),
    } as SerializedEssentialServicesState,
    workforce: {
      assignments: Object.fromEntries(
        Object.entries(state.workforce?.assignments ?? {}).map(([businessId, roles]) => [
          businessId,
          Object.fromEntries(Object.entries(roles).map(([roleId, count]) => [roleId, serializeBN(count)])),
        ])
      ),
    },
    workforceManagement: serializeWorkforceManagementState(state.workforceManagement),
    research: {
      points: serializeBN(state.research.points),
      lifetimePoints: serializeBN(state.research.lifetimePoints),
      facilities: { ...state.research.facilities },
      materials: Object.fromEntries(RESEARCH_MATERIALS.map((material) => [
        material.id,
        serializeBN(state.research.materials[material.id] ?? ZERO),
      ])) as SerializedResearchState['materials'],
      completedResearch: [...new Set(state.research.completedResearch)],
      activeResearch: state.research.activeResearch
        ? { nodeId: state.research.activeResearch.nodeId, progress: serializeBN(state.research.activeResearch.progress) }
        : null,
    },
    playerProfile: normalizePlayerProfile(state.playerProfile, state.createdAt),
    career: serializeCareerState(state.career, state.createdAt),
    personalFinance: serializePersonalFinanceState(state.personalFinance),
    shop: serializeShopState(state.shop ?? createInitialShopState()),
    chrono: serializeChronoBoostState(state.chrono, state.lastSavedTimestamp),
    parallelOperations: serializeParallelOperationsState(state.parallelOperations ?? createInitialParallelOperationsState()),
    banking: serializeBankingState(state.banking ?? createInitialBankingState()),
    digitalBanking: serializeDigitalBankingState(state.digitalBanking ?? createInitialDigitalBankingState()),
    interbank: serializeInterbankState(state.interbank ?? createInitialInterbankState()),
    walletPayments: serializeWalletPaymentsState(state.walletPayments ?? createInitialWalletPaymentsState()),
    bpe: serializeBpeState(state.bpe ?? createInitialBpeState()),
    freelanceMarket: serializeFreelanceMarketState(state.freelanceMarket, getWorldTimeSnapshot(state.worldTime).dayNumber),
    creatorEconomy: normalizeCreatorEconomyState(
      state.creatorEconomy,
      getWorldTimeSnapshot(state.worldTime).dayNumber,
      toNumberClamped(state.essentialServices.population)
    ),
    organization: normalizeOrganizationState(state.organization),
    corporateRegistry: serializeCorporateRegistryState(state.corporateRegistry),
    capitalMarkets: serializeCapitalMarketsState(state.capitalMarkets ?? createInitialCapitalMarketsState()),
    strategyLab: normalizeStrategyLabState(state.strategyLab),
    founderGifts: normalizeFounderGiftState(state.founderGifts, state.lastSavedTimestamp),
    executiveInbox: normalizeExecutiveInboxState(
      state.executiveInbox,
      state.lastSavedTimestamp,
      findOpeningGift(normalizeFounderGiftState(state.founderGifts, state.lastSavedTimestamp).items)
    ),
    ...(state.npcSocial ? { npcSocial: normalizeNpcSocialState(state.npcSocial, state.lastSavedTimestamp) } : {}),
    ...(state.talentAcquisition
      ? { talentAcquisition: normalizeTalentAcquisitionState(state.talentAcquisition, state.lastSavedTimestamp) }
      : {}),
    ...(state.workforcePolicy
      ? {
          workforcePolicy: normalizeWorkforcePolicyState(
            state.workforcePolicy,
            state.lastSavedTimestamp,
            state.career?.jurisdictionId ?? 'GLOBAL-REF',
            state.career?.status
          ),
        }
      : {}),
    ...(state.corporateCalendar
      ? {
          corporateCalendar: normalizeCorporateCalendarState(
            state.corporateCalendar,
            state.lastSavedTimestamp
          ),
        }
      : {}),
    notificationHistory: normalizeNotificationHistory(state.notificationHistory),
    ...(state.causalEngine ? { causalEngine: serializeCausalWorldSimulationState(state.causalEngine) } : {}),
    ...(state.universalInventory ? { universalInventory: serializeUniversalInventoryState(state.universalInventory) } : {}),
    ...(state.reserveSystem ? { reserveSystem: serializeReserveManagementState(state.reserveSystem) } : {}),
    ...(state.assetEmpire ? { assetEmpire: serializeAssetEmpireState(state.assetEmpire) } : {}),
    lastSavedTimestamp: state.lastSavedTimestamp,
    highestTimestampSeen: Math.max(state.highestTimestampSeen, state.lastSavedTimestamp),
    createdAt: state.createdAt,
  };
}

/**
 * Safely migrates legacy saves into schema v10, adding historical inventory cost bases, unbounded population and world time without losing existing
 * cash, businesses, upgrades, achievements, milestones, or prestige data.
 */
export function deserializeAndMigrateState(raw: unknown): GameState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;

  let data: Record<string, unknown> = obj;
  if ('checksum' in obj && 'data' in obj && typeof obj.data === 'object' && obj.data !== null) {
    const checksumPayload = obj.checksumVersion === 2
      ? JSON.stringify({ data: obj.data, rivalLeague: obj.rivalLeague })
      : JSON.stringify(obj.data);
    const expected = computeChecksum(checksumPayload);
    if (obj.checksum !== expected) {
      return null;
    }
    data = obj.data as Record<string, unknown>;
  }

  const cash = deserializeBN(data.cash, ZERO);
  const lifetimeEarned = deserializeBN(data.lifetimeEarned, cash);
  const runEarned = deserializeBN(data.runEarned, lifetimeEarned);

  if (!isValidBN(cash) || !isValidBN(lifetimeEarned)) {
    return null;
  }

  const businesses: GameState['businesses'] = {};
  if (typeof data.businesses === 'object' && data.businesses !== null) {
    for (const [k, v] of Object.entries(data.businesses as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        businesses[k] = {
          owned: Math.max(0, Math.floor(v)),
          level: v > 0 ? 1 : 0,
          branches: v > 0 ? 1 : 0,
        };
      } else if (typeof v === 'object' && v !== null) {
        const bv = v as Record<string, unknown>;
        const owned = Math.max(0, Math.floor(Number(bv.owned) || 0));
        businesses[k] = {
          owned,
          level: owned > 0 ? Math.max(1, Math.floor(Number(bv.level) || 1)) : 0,
          branches: owned > 0 ? Math.max(1, Math.floor(Number(bv.branches) || 1)) : 0,
        };
      }
    }
  }

  const rawPrestige = (typeof data.prestige === 'object' && data.prestige !== null
    ? data.prestige
    : {}) as Record<string, unknown>;

  const rawHistory = Array.isArray(data.prestigeHistory) ? data.prestigeHistory : [];
  const prestigeHistory: GameState['prestigeHistory'] = rawHistory
    .filter((h): h is Record<string, unknown> => typeof h === 'object' && h !== null)
    .map((h, idx) => {
      const earnedRaw = (typeof h.earned === 'object' && h.earned !== null
        ? h.earned
        : {}) as Record<string, unknown>;
      return {
        index: Number(h.index) || idx + 1,
        timestamp: Number(h.timestamp) || Date.now(),
        lifetimeWealthAtAscension: deserializeBN(h.lifetimeWealthAtAscension, ZERO),
        earned: {
          legacyPoints: deserializeBN(earnedRaw.legacyPoints, ZERO),
          cosmicTokens: deserializeBN(earnedRaw.cosmicTokens, ZERO),
          infinityShards: deserializeBN(earnedRaw.infinityShards, ZERO),
          transcendenceEnergy: deserializeBN(earnedRaw.transcendenceEnergy, ZERO),
        },
        businessesOwned: Math.max(0, Math.floor(Number(h.businessesOwned) || 0)),
        sectorsActive: Math.max(0, Math.floor(Number(h.sectorsActive) || 0)),
      };
    });

  // Migrate supplyChain safely (defaults cleanly if loading v1 or v2)
  const supplyChain: Record<SupplyChainId, SupplyChainProductState> = createInitialSupplyChainState();
  if (typeof data.supplyChain === 'object' && data.supplyChain !== null) {
    const rawSc = data.supplyChain as Record<string, unknown>;
    for (const chain of SUPPLY_CHAINS) {
      const entry = rawSc[chain.id];
      if (typeof entry === 'object' && entry !== null) {
        const eObj = entry as Record<string, unknown>;
        const warehouseInventory = deserializeBN(eObj.warehouseInventory, ZERO);
        const retailInventory = deserializeBN(eObj.retailInventory, ZERO);
        const warehousePaidUnits = deserializeBN(eObj.warehousePaidUnits, ZERO);
        const retailPaidUnits = deserializeBN(eObj.retailPaidUnits, ZERO);
        // Legacy saves did not persist lot cost. Seed a conservative base-cost estimate once;
        // all subsequent production, procurement, transfer and sales preserve exact cost basis.
        const legacyUnitCost = chain.unitProductionCost;
        supplyChain[chain.id] = {
          warehouseInventory,
          retailInventory,
          warehousePaidUnits,
          retailPaidUnits,
          warehousePrepaidCostBasis: deserializeBN(eObj.warehousePrepaidCostBasis, mul(legacyUnitCost, warehousePaidUnits)),
          warehouseUnpaidCostBasis: deserializeBN(eObj.warehouseUnpaidCostBasis, mul(legacyUnitCost, subFloorZero(warehouseInventory, warehousePaidUnits))),
          retailPrepaidCostBasis: deserializeBN(eObj.retailPrepaidCostBasis, mul(legacyUnitCost, retailPaidUnits)),
          retailUnpaidCostBasis: deserializeBN(eObj.retailUnpaidCostBasis, mul(legacyUnitCost, subFloorZero(retailInventory, retailPaidUnits))),
          cumulativeProduced: deserializeBN(eObj.cumulativeProduced, ZERO),
          cumulativeSold: deserializeBN(eObj.cumulativeSold, ZERO),
          storageTier: Math.max(0, Math.floor(Number(eObj.storageTier) || 0)),
        };
      }
    }
  }

  // Migrate corporate management safely
  const defaultMgmt = createInitialManagementState();
  const rawMgmt =
    typeof data.management === 'object' && data.management !== null
      ? (data.management as Record<string, unknown>)
      : {};
  const validProc: ProcurementTier[] = ['spot', 'contract', 'sovereign'];
  const validStaff: StaffingLevel[] = ['lean', 'optimal', 'accelerated', 'executive'];
  const validMkt: MarketingTier[] = ['minimal', 'growth', 'expansion', 'global'];

  const management: GameState['management'] = {
    procurementTier: validProc.includes(rawMgmt.procurementTier as ProcurementTier)
      ? (rawMgmt.procurementTier as ProcurementTier)
      : defaultMgmt.procurementTier,
    staffingLevel: validStaff.includes(rawMgmt.staffingLevel as StaffingLevel)
      ? (rawMgmt.staffingLevel as StaffingLevel)
      : defaultMgmt.staffingLevel,
    marketingTier: validMkt.includes(rawMgmt.marketingTier as MarketingTier)
      ? (rawMgmt.marketingTier as MarketingTier)
      : defaultMgmt.marketingTier,
    mergedSectors: Array.isArray(rawMgmt.mergedSectors)
      ? rawMgmt.mergedSectors.filter((s): s is SectorId => typeof s === 'string')
      : [],
    subsidiaryCount: Math.max(0, Math.floor(Number(rawMgmt.subsidiaryCount) || 0)),
    totalInvestedCapital: deserializeBN(rawMgmt.totalInvestedCapital, ZERO),
    autoProduceEnabled: rawMgmt.autoProduceEnabled === true,
  };

  // Migrate Phase 3 corporate state safely (defaults cleanly for v1/v2/v3 saves)
  const defaultCorp = createInitialCorporateState();
  const rawCorp =
    typeof data.corporate === 'object' && data.corporate !== null
      ? (data.corporate as Record<string, unknown>)
      : {};
  const rawInv =
    typeof rawCorp.investments === 'object' && rawCorp.investments !== null
      ? (rawCorp.investments as Record<string, unknown>)
      : {};
  const rawDebt =
    typeof rawCorp.debt === 'object' && rawCorp.debt !== null
      ? (rawCorp.debt as Record<string, unknown>)
      : {};
  const corporate: CorporateFinanceState = {
    investments: Object.fromEntries(
      INVESTMENT_INSTRUMENTS.map((i) => [i.id, deserializeBN(rawInv[i.id], ZERO)])
    ) as Record<InvestmentId, typeof ZERO>,
    debt: Object.fromEntries(
      DEBT_FACILITIES.map((f) => [f.id, deserializeBN(rawDebt[f.id], ZERO)])
    ) as Record<DebtFacilityId, typeof ZERO>,
    acquisitions: Array.isArray(rawCorp.acquisitions)
      ? rawCorp.acquisitions.filter((a): a is string => typeof a === 'string')
      : defaultCorp.acquisitions,
    mergers: Array.isArray(rawCorp.mergers)
      ? rawCorp.mergers.filter((m): m is string => typeof m === 'string')
      : defaultCorp.mergers,
    dividendReinvest: Boolean(rawCorp.dividendReinvest),
  };

  // Migrate the additive universal essential-services layer. Saves predating v5 remain
  // disabled so the new resource layer cannot silently alter legacy cashflow or progression.
  const defaultEssential = createInitialEssentialServicesState(false);
  const rawEssential = typeof data.essentialServices === 'object' && data.essentialServices !== null
    ? (data.essentialServices as Record<string, unknown>)
    : {};
  const rawEssentialFacilities =
    typeof rawEssential.facilities === 'object' && rawEssential.facilities !== null
      ? (rawEssential.facilities as Record<string, unknown>)
      : {};
  const rawBaselineFacilities =
    typeof rawEssential.baselineFacilities === 'object' && rawEssential.baselineFacilities !== null
      ? (rawEssential.baselineFacilities as Record<string, unknown>)
      : null;
  const essentialEnabled = typeof rawEssential.enabled === 'boolean' ? rawEssential.enabled : false;
  const essentialFacilities = { ...defaultEssential.facilities };
  for (const service of ESSENTIAL_SERVICES) {
    const rawFacility = rawEssentialFacilities[service.id];
    if (typeof rawFacility !== 'object' || rawFacility === null) continue;
    const facility = rawFacility as Record<string, unknown>;
    essentialFacilities[service.id] = {
      facilities: Math.max(0, Math.floor(Number(facility.facilities) || 0)),
      condition: Math.max(0, Math.min(1, Number.isFinite(Number(facility.condition)) ? Number(facility.condition) : 1)),
      reserves: Math.max(0, Number(facility.reserves) || 0),
    };
  }
  const rawPopulationLedger = typeof rawEssential.populationLedger === 'object' && rawEssential.populationLedger !== null
    ? rawEssential.populationLedger as Record<string, unknown>
    : {};
  const migratedPopulation = deserializeBN(rawEssential.population, defaultEssential.population);
  const baselineDefaults = createWorldBaselineFacilities(migratedPopulation);
  const baselineFacilities = Object.fromEntries(ESSENTIAL_SERVICES.map((service) => {
    const legacyDefault = essentialEnabled ? baselineDefaults[service.id] : 0;
    const hasStoredCount = rawBaselineFacilities !== null
      && Object.prototype.hasOwnProperty.call(rawBaselineFacilities, service.id);
    const rawCount = hasStoredCount ? Number(rawBaselineFacilities?.[service.id]) : legacyDefault;
    const normalizedCount = Number.isFinite(rawCount) && rawCount >= 0
      ? Math.floor(rawCount)
      : legacyDefault;
    return [service.id, normalizedCount];
  })) as Record<EssentialServiceId, number>;
  const storedGovernmentBudget = deserializeBN(rawEssential.governmentBudget, ZERO);
  const openingPublicReserve = getWorldOpeningPublicReserve(
    baselineFacilities,
    Math.max(1, Math.floor(Number(rawEssential.administrationCenters) || 1)),
    essentialFacilities
  );
  // Active pre-v28 saves had no NPC baseline. Bootstrap the pre-simulation
  // public reserve without touching player cash or personal financial accounts.
  const migratedGovernmentBudget = essentialEnabled && rawBaselineFacilities === null && !gte(storedGovernmentBudget, openingPublicReserve)
    ? openingPublicReserve
    : storedGovernmentBudget;
  const essentialServices: EssentialServicesState = {
    enabled: essentialEnabled,
    population: migratedPopulation.m < 0 ? ZERO : migratedPopulation,
    populationLedger: {
      cumulativeBirths: deserializeBN(rawPopulationLedger.cumulativeBirths, ZERO),
      cumulativeDeaths: deserializeBN(rawPopulationLedger.cumulativeDeaths, ZERO),
      cumulativeImmigration: deserializeBN(rawPopulationLedger.cumulativeImmigration, ZERO),
      cumulativeEmigration: deserializeBN(rawPopulationLedger.cumulativeEmigration, ZERO),
    },
    facilities: essentialFacilities,
    baselineFacilities,
    governmentBudget: migratedGovernmentBudget,
    playerPublicTreasury: (() => {
      const parsed = deserializeBN(rawEssential.playerPublicTreasury, ZERO);
      return gte(migratedGovernmentBudget, parsed) ? parsed : migratedGovernmentBudget;
    })(),
    administrationCenters: Math.max(1, Math.floor(Number(rawEssential.administrationCenters) || 1)),
    taxRate: Math.max(0, Math.min(0.25, Number.isFinite(Number(rawEssential.taxRate)) ? Number(rawEssential.taxRate) : defaultEssential.taxRate)),
  };

  // Workforce migration preserves every existing operating business as staffed in legacy saves.
  const defaultWorkforce = createInitialWorkforceState();
  const rawWorkforce = typeof data.workforce === 'object' && data.workforce !== null
    ? data.workforce as Record<string, unknown>
    : {};
  const rawAssignments = typeof rawWorkforce.assignments === 'object' && rawWorkforce.assignments !== null
    ? rawWorkforce.assignments as Record<string, unknown>
    : {};
  const workforce: WorkforceState = { ...defaultWorkforce, assignments: {} };
  for (const [businessId, rawRoles] of Object.entries(rawAssignments)) {
    if (!BUSINESS_MAP[businessId] || typeof rawRoles !== 'object' || rawRoles === null) continue;
    const roles: Record<string, ReturnType<typeof deserializeBN>> = {};
    for (const [roleId, rawCount] of Object.entries(rawRoles as Record<string, unknown>)) {
      if (!JOB_ROLES[roleId]) continue;
      const count = deserializeBN(rawCount, ZERO);
      roles[roleId] = count.m < 0 ? ZERO : count;
    }
    workforce.assignments[businessId] = roles;
  }
  for (const [businessId, businessState] of Object.entries(businesses)) {
    if (businessState.owned <= 0 || workforce.assignments[businessId]) continue;
    workforce.assignments[businessId] = getBusinessWorkforceDemand(businessId, businessState);
  }
  const workforceManagement = normalizeWorkforceManagementState(data.workforceManagement);

  const defaultResearch = createInitialResearchState();
  const rawResearch = typeof data.research === 'object' && data.research !== null
    ? (data.research as Record<string, unknown>)
    : {};
  const rawResearchFacilities = typeof rawResearch.facilities === 'object' && rawResearch.facilities !== null
    ? (rawResearch.facilities as Record<string, unknown>)
    : {};
  const rawResearchMaterials = typeof rawResearch.materials === 'object' && rawResearch.materials !== null
    ? (rawResearch.materials as Record<string, unknown>)
    : {};
  const researchFacilities = {
    basicLab: Math.max(0, Math.min(3, Math.floor(Number(rawResearchFacilities.basicLab) || 0))),
    advancedLab: Math.max(0, Math.min(2, Math.floor(Number(rawResearchFacilities.advancedLab) || 0))),
    quantumLab: Math.max(0, Math.min(1, Math.floor(Number(rawResearchFacilities.quantumLab) || 0))),
  };
  const researchMaterials = Object.fromEntries(RESEARCH_MATERIALS.map((material) => [
    material.id,
    deserializeBN(rawResearchMaterials[material.id], ZERO),
  ])) as typeof defaultResearch.materials;
  const completedResearch = Array.isArray(rawResearch.completedResearch)
    ? [...new Set(rawResearch.completedResearch.filter((id): id is string => typeof id === 'string' && Boolean(RESEARCH_NODE_MAP[id])))]
    : [];
  const rawActiveResearch = typeof rawResearch.activeResearch === 'object' && rawResearch.activeResearch !== null
    ? (rawResearch.activeResearch as Record<string, unknown>)
    : null;
  const activeResearch = rawActiveResearch && typeof rawActiveResearch.nodeId === 'string'
    && Boolean(RESEARCH_NODE_MAP[rawActiveResearch.nodeId])
    && !completedResearch.includes(rawActiveResearch.nodeId)
    ? { nodeId: rawActiveResearch.nodeId, progress: deserializeBN(rawActiveResearch.progress, ZERO) }
    : null;
  const research = {
    points: deserializeBN(rawResearch.points, ZERO),
    lifetimePoints: deserializeBN(rawResearch.lifetimePoints, ZERO),
    facilities: researchFacilities,
    materials: researchMaterials,
    completedResearch,
    activeResearch,
  };

  const rawSettings = (typeof data.settings === 'object' && data.settings !== null
    ? data.settings
    : {}) as Partial<GameSettings>;

  const themeMode: GameSettings['themeMode'] = DEFAULT_SETTINGS.themeMode;

  const maxOfflineHours = Math.max(
    1,
    Math.min(72, Number(rawSettings.maxOfflineHours) || DEFAULT_SETTINGS.maxOfflineHours)
  );

  const now = Date.now();
  const lastSaved = Number(data.lastSavedTimestamp) || now;
  const highestSeen = Math.max(Number(data.highestTimestampSeen) || lastSaved, lastSaved);
  const createdAt = Number(data.createdAt) || now;
  const rawWorldTime = typeof data.worldTime === 'object' && data.worldTime !== null
    ? data.worldTime as Record<string, unknown>
    : {};
  const worldEpoch = Number(rawWorldTime.epochTimestamp);
  const worldOffset = Number(rawWorldTime.timezoneOffsetMinutes);
  const worldElapsed = Number(rawWorldTime.elapsedSeconds);
  const initialWorldTime = createInitialWorldTimeState(createdAt);
  const worldTime = {
    elapsedSeconds: Math.max(0, Math.min(8_000_000_000_000,
      Number.isFinite(worldElapsed) ? worldElapsed : Math.max(0, Number(data.totalPlaySeconds) || 0))),
    epochTimestamp: Number.isFinite(worldEpoch) && worldEpoch > 0 ? worldEpoch : createdAt,
    timezoneOffsetMinutes: Number.isFinite(worldOffset)
      ? Math.max(-840, Math.min(840, worldOffset))
      : initialWorldTime.timezoneOffsetMinutes,
  };

  let corporateRegistry = data.corporateRegistry === undefined
    ? createInitialCorporateRegistryState(createdAt)
    : deserializeCorporateRegistryState(data.corporateRegistry, createdAt);
  if (data.corporateRegistry === undefined) {
    const opening = postMigrationOpeningBalance(
      corporateRegistry,
      corporateRegistry.entities[0]?.id ?? 'player-parent-entity',
      cash,
      corporateRegistry.entities[0]?.functionalCurrency ?? 'USD',
      lastSaved
    );
    if (opening.ok) corporateRegistry = opening.registry;
  } else if (corporateRegistry.accountingBaseline !== 'from_migration') {
    corporateRegistry = { ...corporateRegistry, accountingBaseline: 'from_migration' };
  }

  const capitalMarkets = deserializeCapitalMarketsState(data.capitalMarkets);
  const strategyLab = normalizeStrategyLabState(data.strategyLab);
  const sourceSchemaVersion = Number.isFinite(Number(data.schemaVersion))
    ? Math.max(0, Math.floor(Number(data.schemaVersion)))
    : 0;
  const normalizedCareer = normalizeCareerState(
    data.career,
    createdAt,
    data.career === undefined ? 'LEGACY_EXEMPT' : 'OFFER_PENDING'
  );
  let shopState = createInitialShopState();
  if (data.shop === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
  } else {
    const restoredShop = deserializeShopState(data.shop);
    if (!restoredShop) return null;
    shopState = restoredShop;
  }

  let parallelOperations = createInitialParallelOperationsState();
  if (data.parallelOperations === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
  } else {
    const restoredParallelOperations = deserializeParallelOperationsState(data.parallelOperations);
    if (!restoredParallelOperations) return null;
    parallelOperations = restoredParallelOperations;
  }

  let personalFinance: PersonalFinanceState;
  if (data.personalFinance === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
    const migration = migrateLegacyPersonalSavings(
      createInitialPersonalFinanceState(),
      normalizedCareer.personalSavings,
      sourceSchemaVersion,
      lastSaved
    );
    if (!migration.ok) return null;
    personalFinance = migration.state;
  } else {
    const restoredFinance = deserializePersonalFinanceState(data.personalFinance);
    if (!restoredFinance) return null;
    personalFinance = restoredFinance;
  }
  if (!reconcilePersonalFinance(personalFinance).ok) return null;
  if (!reconcileShopState(shopState, personalFinance).ok) return null;
  let banking;
  if (data.banking === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
    banking = createInitialBankingState();
  } else {
    const restoredBanking = deserializeBankingState(data.banking);
    if (!restoredBanking) return null;
    banking = restoredBanking;
  }
  if (!reconcileBanking(banking, personalFinance).ok) return null;
  let digitalBanking: DigitalBankingState;
  if (data.digitalBanking === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
    digitalBanking = createInitialDigitalBankingState();
  } else {
    const restoredDigitalBanking = deserializeDigitalBankingState(data.digitalBanking);
    if (!restoredDigitalBanking) return null;
    digitalBanking = restoredDigitalBanking;
  }
  if (!reconcileDigitalBanking(digitalBanking, banking, personalFinance).ok) return null;
  let interbank: InterbankState;
  if (data.interbank === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
    interbank = createInitialInterbankState();
  } else {
    const restoredInterbank = deserializeInterbankState(data.interbank);
    if (!restoredInterbank) return null;
    interbank = restoredInterbank;
  }
  if (!reconcileInterbankState(interbank, banking, personalFinance).ok) return null;
  let walletPayments: WalletPaymentsState;
  if (data.walletPayments === undefined) {
    if (sourceSchemaVersion >= SAVE_SCHEMA_VERSION) return null;
    walletPayments = createInitialWalletPaymentsState();
  } else {
    const restoredWalletPayments = deserializeWalletPaymentsState(data.walletPayments);
    if (!restoredWalletPayments) return null;
    walletPayments = restoredWalletPayments;
  }
  if (!reconcileWalletPayments(walletPayments, personalFinance, banking).ok) return null;
  const career = {
    ...normalizedCareer,
    personalSavings: getPersonalFundsBalance(personalFinance),
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    cash,
    lifetimeEarned,
    runEarned,
    lifetimeNetProfit: deserializeBN(data.lifetimeNetProfit, ZERO),
    totalClicks: Math.max(0, Math.floor(Number(data.totalClicks) || 0)),
    totalPlaySeconds: Math.max(0, Number(data.totalPlaySeconds) || 0),
    worldTime,
    businesses,
    upgrades: Array.isArray(data.upgrades)
      ? data.upgrades.filter((u): u is string => typeof u === 'string')
      : [],
    expansions: Array.isArray(data.expansions)
      ? data.expansions.filter((e): e is string => typeof e === 'string')
      : [],
    achievements: Array.isArray(data.achievements)
      ? [...new Set(data.achievements.filter((a): a is string => typeof a === 'string'))]
      : [],
    claimedMilestones: Array.isArray(data.claimedMilestones)
      ? data.claimedMilestones.filter((m): m is string => typeof m === 'string')
      : [],
    highestDynamicMilestoneIndex: Math.max(
      Math.max(0, Math.floor(Number(data.highestDynamicMilestoneIndex) || 0)),
      Array.isArray(data.claimedMilestones)
        ? getMaxOmegaIndexFromIds(data.claimedMilestones.filter((m): m is string => typeof m === 'string'))
        : 0
    ),
    prestigeCount: Math.max(0, Math.floor(Number(data.prestigeCount) || 0)),
    prestige: {
      legacyPoints: deserializeBN(rawPrestige.legacyPoints, ZERO),
      cosmicTokens: deserializeBN(rawPrestige.cosmicTokens, ZERO),
      infinityShards: deserializeBN(rawPrestige.infinityShards, ZERO),
      transcendenceEnergy: deserializeBN(rawPrestige.transcendenceEnergy, ZERO),
    },
    prestigeHistory,
    settings: {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      soundEnabled:
        typeof rawSettings.soundEnabled === 'boolean'
          ? rawSettings.soundEnabled
          : DEFAULT_SETTINGS.soundEnabled,
      sovereignAudioEnabled:
        typeof rawSettings.sovereignAudioEnabled === 'boolean'
          ? rawSettings.sovereignAudioEnabled
          : DEFAULT_SETTINGS.sovereignAudioEnabled,
      themeMode,
      maxOfflineHours,
    },
    supplyChain,
    management,
    corporate,
    essentialServices,
    workforce,
    workforceManagement,
    research,
    playerProfile: normalizePlayerProfile(data.playerProfile, createdAt),
    personalFinance,
    shop: shopState,
    chrono: deserializeChronoBoostState(data.chrono, lastSaved),
    parallelOperations,
    banking,
    digitalBanking,
    interbank,
    walletPayments,
    bpe: deserializeBpeState(data.bpe),
    career,
    freelanceMarket: normalizeFreelanceMarketState(data.freelanceMarket, getWorldTimeSnapshot(worldTime).dayNumber),
    creatorEconomy: normalizeCreatorEconomyState(
      data.creatorEconomy,
      getWorldTimeSnapshot(worldTime).dayNumber,
      toNumberClamped(essentialServices.population)
    ),
    organization: normalizeOrganizationState(data.organization),
    corporateRegistry,
    capitalMarkets,
    strategyLab,
    founderGifts: normalizeFounderGiftState(data.founderGifts, lastSaved),
    executiveInbox: normalizeExecutiveInboxState(
      data.executiveInbox,
      lastSaved,
      findOpeningGift(normalizeFounderGiftState(data.founderGifts, lastSaved).items)
    ),
    npcSocial: normalizeNpcSocialState(data.npcSocial, lastSaved),
    talentAcquisition: normalizeTalentAcquisitionState(data.talentAcquisition, lastSaved),
    workforcePolicy: normalizeWorkforcePolicyState(
      data.workforcePolicy,
      lastSaved,
      career?.jurisdictionId ?? 'GLOBAL-REF',
      career?.status
    ),
    ...(data.corporateCalendar !== undefined
      ? { corporateCalendar: normalizeCorporateCalendarState(data.corporateCalendar, lastSaved) }
      : {}),
    notificationHistory: normalizeNotificationHistory(data.notificationHistory),
    ...(data.causalEngine !== undefined
      ? { causalEngine: deserializeCausalWorldSimulationState(data.causalEngine) }
      : {}),
    ...(data.universalInventory !== undefined
      ? { universalInventory: deserializeUniversalInventoryState(data.universalInventory, lastSaved) }
      : {}),
    ...(data.reserveSystem !== undefined
      ? { reserveSystem: deserializeReserveManagementState(data.reserveSystem, lastSaved) }
      : {}),
    ...(data.assetEmpire !== undefined
      ? { assetEmpire: deserializeAssetEmpireState(data.assetEmpire, lastSaved) }
      : {}),
    lastSavedTimestamp: lastSaved,
    highestTimestampSeen: highestSeen,
    createdAt,
  };
}

export function encodeEnvelope(state: GameState, rivalLeague?: LocalRivalLeagueState): string {
  const data = serializeState(state);
  const checksumVersion: 1 | 2 = rivalLeague ? 2 : 1;
  const checksumPayload = checksumVersion === 2
    ? JSON.stringify({ data, rivalLeague })
    : JSON.stringify(data);
  const checksum = computeChecksum(checksumPayload);
  const envelope: SaveEnvelope = {
    version: SAVE_SCHEMA_VERSION,
    checksumVersion,
    checksum,
    savedAt: state.lastSavedTimestamp,
    data,
    ...(rivalLeague ? { rivalLeague } : {}),
  };
  return JSON.stringify(envelope);
}

export function parseEnvelopeString(rawStr: string): GameState | null {
  try {
    const parsed = JSON.parse(rawStr);
    return deserializeAndMigrateState(parsed);
  } catch {
    return null;
  }
}

export function parseEnvelopeBundle(rawStr: string): {
  state: GameState;
  rivalLeague: LocalRivalLeagueState | null;
} | null {
  try {
    const parsed = JSON.parse(rawStr) as Record<string, unknown>;
    const state = deserializeAndMigrateState(parsed);
    if (!state) return null;
    const hasRivalLeague = Object.prototype.hasOwnProperty.call(parsed, 'rivalLeague');
    const rivalLeague = hasRivalLeague
      ? parseRivalLeagueData(parsed.rivalLeague, state.lastSavedTimestamp)
      : null;
    if (hasRivalLeague && !rivalLeague) return null;
    return { state, rivalLeague };
  } catch {
    return null;
  }
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

let cachedBrowserSaveStorage: StorageLike | null = null;

export function getBrowserSaveStorage(): StorageLike {
  if (cachedBrowserSaveStorage) return cachedBrowserSaveStorage;
  try {
    cachedBrowserSaveStorage = window.localStorage;
  } catch {
    cachedBrowserSaveStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('localStorage is unavailable; IndexedDB remains the primary save backend.'); },
      removeItem: () => { throw new Error('localStorage is unavailable.'); },
    };
  }
  return cachedBrowserSaveStorage;
}

interface CorruptSaveArchiveItem {
  id: string;
  slot: 'primary' | 'backup';
  raw: string;
  archivedAt: number;
}

const MAX_LOCAL_CORRUPT_ARCHIVES_PER_SLOT = 5;

function archiveCorruptLocalSnapshot(
  storage: StorageLike,
  slot: 'primary' | 'backup',
  raw: string
): void {
  let records: CorruptSaveArchiveItem[] = [];
  try {
    const parsed: unknown = JSON.parse(storage.getItem(CORRUPT_SAVE_ARCHIVE_KEY) ?? '[]');
    if (Array.isArray(parsed)) {
      records = parsed.flatMap((item): CorruptSaveArchiveItem[] => {
        if (!item || typeof item !== 'object') return [];
        const value = item as Record<string, unknown>;
        if (typeof value.id !== 'string' ||
            (value.slot !== 'primary' && value.slot !== 'backup') ||
            typeof value.raw !== 'string' ||
            !Number.isFinite(Number(value.archivedAt))) return [];
        return [{
          id: value.id,
          slot: value.slot,
          raw: value.raw,
          archivedAt: Math.max(0, Number(value.archivedAt)),
        }];
      });
    }
  } catch {
    records = [];
  }

  const legacyPrimary = storage.getItem(CORRUPT_PRIMARY_SAVE_KEY);
  const legacyBackup = storage.getItem(CORRUPT_BACKUP_SAVE_KEY);
  for (const [legacySlot, legacyRaw] of [
    ['primary', legacyPrimary],
    ['backup', legacyBackup],
  ] as const) {
    if (legacyRaw && !records.some((item) => item.slot === legacySlot && item.raw === legacyRaw)) {
      records.push({
        id: 'legacy-' + legacySlot + '-' + String(records.length + 1),
        slot: legacySlot,
        raw: legacyRaw,
        archivedAt: 0,
      });
    }
  }

  if (!records.some((item) => item.slot === slot && item.raw === raw)) {
    const newestForSlot = records.filter((item) => item.slot === slot).reduce((latest, item) => Math.max(latest, item.archivedAt), 0);
    const archivedAt = Math.max(Date.now(), newestForSlot + 1);
    records.push({
      id: slot + '-' + archivedAt + '-' + Math.random().toString(36).slice(2),
      slot,
      raw,
      archivedAt,
    });
  }

  const bounded = (['primary', 'backup'] as const).flatMap((archiveSlot) =>
    records
      .filter((item) => item.slot === archiveSlot)
      .sort((a, b) => b.archivedAt - a.archivedAt)
      .slice(0, MAX_LOCAL_CORRUPT_ARCHIVES_PER_SLOT)
  );
  storage.setItem(CORRUPT_SAVE_ARCHIVE_KEY, JSON.stringify(bounded));
  // Remove the legacy fixed slot only after the rotating archive has accepted its bytes.
  try {
    storage.removeItem(slot === 'primary' ? CORRUPT_PRIMARY_SAVE_KEY : CORRUPT_BACKUP_SAVE_KEY);
  } catch {
    // Keeping both copies is safer than failing the new checkpoint.
  }
}

export interface LoadedSaveState {
  state: GameState | null;
  rivalLeague: LocalRivalLeagueState | null;
  recoveredFromBackup: boolean;
  corrupted: boolean;
}

function loadFromRawSnapshots(primaryRaw: string | null, backupRaw: string | null): LoadedSaveState {
  try {
    const primary = primaryRaw ? parseEnvelopeBundle(primaryRaw) : null;
    const backup = backupRaw ? parseEnvelopeBundle(backupRaw) : null;
    if (primary && backup) {
      if (backup.state.lastSavedTimestamp > primary.state.lastSavedTimestamp) {
        return { state: backup.state, rivalLeague: backup.rivalLeague, recoveredFromBackup: true, corrupted: false };
      }
      return { state: primary.state, rivalLeague: primary.rivalLeague, recoveredFromBackup: false, corrupted: false };
    }
    if (primary) return { state: primary.state, rivalLeague: primary.rivalLeague, recoveredFromBackup: false, corrupted: false };
    if (backup) return { state: backup.state, rivalLeague: backup.rivalLeague, recoveredFromBackup: true, corrupted: false };
    return {
      state: null,
      rivalLeague: null,
      recoveredFromBackup: false,
      corrupted: Boolean(primaryRaw || backupRaw),
    };
  } catch {
    return { state: null, rivalLeague: null, recoveredFromBackup: false, corrupted: true };
  }
}

export function saveGameToStorage(
  state: GameState,
  storage: StorageLike = getBrowserSaveStorage(),
  rivalLeague?: LocalRivalLeagueState
): { ok: boolean; savedAt: number } {
  const isBrowserPrimaryStorage = typeof window !== 'undefined' && storage === getBrowserSaveStorage();
  if (isBrowserPrimaryStorage && !isSaveStorageWriter()) {
    return { ok: false, savedAt: state.lastSavedTimestamp };
  }

  const now = Date.now();
  const savedAt = Math.max(now, state.lastSavedTimestamp, state.highestTimestampSeen);
  const stamped: GameState = {
    ...state,
    lastSavedTimestamp: savedAt,
    highestTimestampSeen: savedAt,
  };

  try {
    const encoded = encodeEnvelope(stamped, rivalLeague);
    const existing = storage.getItem(PRIMARY_SAVE_KEY);
    const existingBackup = storage.getItem(BACKUP_SAVE_KEY);
    const validExisting = existing ? parseEnvelopeBundle(existing)?.state ?? null : null;
    const validBackup = existingBackup ? parseEnvelopeBundle(existingBackup)?.state ?? null : null;
    const localCorrupt = {
      primary: existing && !validExisting ? existing : null,
      backup: existingBackup && !validBackup ? existingBackup : null,
    };

    // IndexedDB receives the exact bytes before the compatibility mirror is updated.
    // Its read/write transaction archives corrupt source bytes and commits the new primary
    // plus previous valid backup atomically.
    if (isBrowserPrimaryStorage) {
      enqueueIndexedDbSave(encoded, savedAt, localCorrupt, { primary: existing, backup: existingBackup });
    }

    if (localCorrupt.primary) {
      try {
        archiveCorruptLocalSnapshot(storage, 'primary', localCorrupt.primary);
      } catch {
        if (!isBrowserPrimaryStorage || getSaveStorageAccess().mode !== 'indexeddb') throw new Error('Corrupt primary could not be archived safely.');
      }
    }
    if (localCorrupt.backup) {
      try {
        archiveCorruptLocalSnapshot(storage, 'backup', localCorrupt.backup);
      } catch {
        if (!isBrowserPrimaryStorage || getSaveStorageAccess().mode !== 'indexeddb') throw new Error('Corrupt backup could not be archived safely.');
      }
    }

    const newestPreviousSnapshot = [
      validExisting && existing ? { raw: existing, state: validExisting } : null,
      validBackup && existingBackup ? { raw: existingBackup, state: validBackup } : null,
    ].filter((snapshot): snapshot is { raw: string; state: GameState } => snapshot !== null)
      .sort((a, b) => b.state.lastSavedTimestamp - a.state.lastSavedTimestamp)[0];

    if (newestPreviousSnapshot) {
      storage.setItem(BACKUP_SAVE_KEY, newestPreviousSnapshot.raw);
    } else {
      storage.removeItem(BACKUP_SAVE_KEY);
    }
    storage.setItem(PRIMARY_SAVE_KEY, encoded);
    return { ok: true, savedAt };
  } catch {
    // A queued IndexedDB transaction may still commit the checkpoint even if the legacy
    // mirror is full. The async error event is the authoritative signal for that write.
    if (isBrowserPrimaryStorage && getSaveStorageAccess().mode === 'indexeddb') {
      return { ok: true, savedAt };
    }
    return { ok: false, savedAt: state.lastSavedTimestamp };
  }
}

export function loadGameFromStorage(
  storage: StorageLike = getBrowserSaveStorage()
): LoadedSaveState {
  try {
    return loadFromRawSnapshots(
      storage.getItem(PRIMARY_SAVE_KEY),
      storage.getItem(BACKUP_SAVE_KEY)
    );
  } catch {
    return { state: null, rivalLeague: null, recoveredFromBackup: false, corrupted: true };
  }
}

export interface BrowserSaveBootstrap {
  access: SaveStorageAccess;
  load: LoadedSaveState;
  migratedFromLocalStorage: boolean;
}

export async function initializeBrowserSaveStorage(
  storage: StorageLike = getBrowserSaveStorage(),
  databaseName?: string
): Promise<BrowserSaveBootstrap> {
  const result = await initializeIndexedDbSaveStorage({
    storage,
    ...(databaseName ? { databaseName } : {}),
    keys: {
      primary: PRIMARY_SAVE_KEY,
      backup: BACKUP_SAVE_KEY,
      corruptPrimary: CORRUPT_PRIMARY_SAVE_KEY,
      corruptBackup: CORRUPT_BACKUP_SAVE_KEY,
      archive: CORRUPT_SAVE_ARCHIVE_KEY,
      writerLease: 'beyond_vigintillion_save_writer_lease_v1',
    },
    parseSnapshot: (raw) => {
      const bundle = parseEnvelopeBundle(raw);
      return bundle ? { savedAt: bundle.state.lastSavedTimestamp } : null;
    },
  });
  const load = loadFromRawSnapshots(result.primaryRaw, result.backupRaw);
  return {
    access: result.access,
    load: {
      ...load,
      // IndexedDB promotes a valid backup into the primary slot during recovery.
      // Preserve the recovery origin after promotion so the UI and tests can report it accurately.
      recoveredFromBackup: result.recoveredFromBackup || load.recoveredFromBackup,
    },
    migratedFromLocalStorage: result.migratedFromLocalStorage,
  };
}

export function clearSaveHistory(storage: StorageLike = getBrowserSaveStorage()): boolean {
  let localStorageCleared = true;
  for (const key of [BACKUP_SAVE_KEY, CORRUPT_PRIMARY_SAVE_KEY, CORRUPT_BACKUP_SAVE_KEY, CORRUPT_SAVE_ARCHIVE_KEY]) {
    try {
      storage.removeItem(key);
    } catch {
      localStorageCleared = false;
    }
  }
  // The authoritative IndexedDB history clear must still be queued if localStorage is blocked.
  enqueueIndexedDbHistoryClear();
  return localStorageCleared;
}

export function clearSaveStorage(storage: StorageLike = getBrowserSaveStorage()): void {
  try {
    storage.removeItem(PRIMARY_SAVE_KEY);
  } catch {
    // Continue clearing the authoritative IndexedDB slot even if the compatibility mirror is blocked.
  }
  clearSaveHistory(storage);
  enqueueIndexedDbFullClear();
}

export function exportBackupCode(state: GameState, rivalLeague?: LocalRivalLeagueState): string {
  const json = encodeEnvelope(state, rivalLeague);
  if (typeof btoa === 'function') {
    return btoa(unescape(encodeURIComponent(json)));
  }
  return json;
}

export function importBackupBundle(code: string): {
  state: GameState;
  rivalLeague: LocalRivalLeagueState | null;
} | null {
  const trimmed = code.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    return parseEnvelopeBundle(trimmed);
  }
  try {
    const decoded =
      typeof atob === 'function' ? decodeURIComponent(escape(atob(trimmed))) : trimmed;
    return parseEnvelopeBundle(decoded);
  } catch {
    return null;
  }
}

export function importBackupCode(code: string): GameState | null {
  return importBackupBundle(code)?.state ?? null;
}
