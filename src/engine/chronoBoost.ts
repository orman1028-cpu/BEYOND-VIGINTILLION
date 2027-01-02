import {
  add,
  cmp,
  deserializeBN,
  fromNumber,
  gt,
  isValidBN,
  mulScalar,
  serializeBN,
  sub,
  ZERO,
  type BigNum,
} from './bigNum';
import { getTxtCareerShiftProgress } from './career';
import { computeEconomy } from './economy';
import { computeEssentialServicesMetrics } from './essentialServices';
import {
  getPersonalAccountAvailableBalance,
  getPersonalFundsBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  postPersonalDebit,
} from './finance/core';
import { resolvePrimaryReceivingAccountCode } from './finance/banking';
import { simulateDurationReport } from './idle';
import { getResearchPointsPerSecond } from './research';
import { getShopOfferPriceUsd } from './shopPricingEngine';
import type {
  ChronoBoostState,
  ChronoOverclockState,
  ChronoSettlementRecord,
  ChronoSpeedMultiplier,
  GameState,
  OfflineReport,
  SerializedChronoBoostState,
  SerializedChronoSettlementRecord,
} from './types';

export const CHRONO_STATE_VERSION = 1 as const;
export const MAX_CHRONO_SETTLEMENT_HISTORY = 12;
export const MAX_DAILY_CHRONO_WARPS = 12;
export const CHRONO_HEAVY_WARP_COOLDOWN_MS = 60_000;
export const CHRONO_DAILY_FREE_CHARGE_LIMIT = 1;

export type ChronoOverclockTierId = 'overclock-2x-10m' | 'overclock-3x-15m';
export type ChronoWarpTierId = 'warp-60s' | 'warp-15m' | 'warp-1h' | 'warp-4h';
export type ChronoTierId = ChronoOverclockTierId | ChronoWarpTierId;

export interface ChronoOverclockTierDef {
  id: ChronoOverclockTierId;
  kind: 'overclock';
  name: string;
  shortLabel: string;
  description: string;
  speedMultiplier: ChronoSpeedMultiplier;
  durationRealSeconds: number;
  baseFactorOfShopAnchor: number;
  allowsDailyFreeCharge: boolean;
}

export interface ChronoWarpTierDef {
  id: ChronoWarpTierId;
  kind: 'warp';
  name: string;
  shortLabel: string;
  description: string;
  simulationSeconds: number;
  baseFactorOfShopAnchor: number;
  allowsDailyFreeCharge: boolean;
  appliesCooldown: boolean;
}

export type ChronoTierDef = ChronoOverclockTierDef | ChronoWarpTierDef;

export const CHRONO_OVERCLOCK_TIERS: readonly ChronoOverclockTierDef[] = [
  {
    id: 'overclock-2x-10m',
    kind: 'overclock',
    name: 'Chrono Overclock 2×',
    shortLabel: '2.0× · 10m',
    description: 'Doubles live simulation tick speed (2×) for 10 real-time minutes with full double-entry accounting.',
    speedMultiplier: 2,
    durationRealSeconds: 600,
    baseFactorOfShopAnchor: 1,
    allowsDailyFreeCharge: true,
  },
  {
    id: 'overclock-3x-15m',
    kind: 'overclock',
    name: 'Chrono Overclock 3×',
    shortLabel: '3.0× · 15m',
    description: 'Triples live simulation tick speed (3×) for 15 real-time minutes while markets, supply chains and payroll stay live.',
    speedMultiplier: 3,
    durationRealSeconds: 900,
    baseFactorOfShopAnchor: 3,
    allowsDailyFreeCharge: false,
  },
];

export const CHRONO_WARP_TIERS: readonly ChronoWarpTierDef[] = [
  {
    id: 'warp-60s',
    kind: 'warp',
    name: 'Micro Warp · 1m',
    shortLabel: '1m Warp',
    description: 'Runs 30 canonical two-second simulation ticks instantly (60s world time).',
    simulationSeconds: 60,
    baseFactorOfShopAnchor: 1,
    allowsDailyFreeCharge: true,
    appliesCooldown: false,
  },
  {
    id: 'warp-15m',
    kind: 'warp',
    name: 'Quarter Warp · 15m',
    shortLabel: '15m Warp',
    description: 'Deterministic 15-minute advance through supply chain, payroll, R&D, markets and corporate accounting.',
    simulationSeconds: 900,
    baseFactorOfShopAnchor: 4,
    allowsDailyFreeCharge: false,
    appliesCooldown: true,
  },
  {
    id: 'warp-1h',
    kind: 'warp',
    name: 'Hourly Warp · 1h',
    shortLabel: '1h Warp',
    description: 'Deterministic 1-hour advance across all businesses, capital markets, shifts and executive cycles.',
    simulationSeconds: 3_600,
    baseFactorOfShopAnchor: 12,
    allowsDailyFreeCharge: false,
    appliesCooldown: true,
  },
  {
    id: 'warp-4h',
    kind: 'warp',
    name: 'Executive Warp · 4h',
    shortLabel: '4h Warp',
    description: 'Deterministic 4-hour macro simulation advance with full period-close double-entry journals.',
    simulationSeconds: 14_400,
    baseFactorOfShopAnchor: 36,
    allowsDailyFreeCharge: false,
    appliesCooldown: true,
  },
];

const CHRONO_TIER_MAP = new Map<ChronoTierId, ChronoTierDef>(
  [...CHRONO_OVERCLOCK_TIERS, ...CHRONO_WARP_TIERS].map((tier) => [tier.id, tier])
);

export function getChronoTier(tierId: ChronoTierId): ChronoTierDef | undefined {
  return CHRONO_TIER_MAP.get(tierId);
}

export function getChronoUtcDateKey(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : Date.now();
  return new Date(safeMs).toISOString().slice(0, 10);
}

export function createInitialChronoBoostState(nowMs: number = Date.now()): ChronoBoostState {
  const dateKey = getChronoUtcDateKey(nowMs);
  return {
    version: CHRONO_STATE_VERSION,
    overclock: null,
    lastDailyChargeDateKey: dateKey,
    dailyFreeChargesRemaining: CHRONO_DAILY_FREE_CHARGE_LIMIT,
    dailyWarpsUsedDateKey: dateKey,
    dailyWarpsUsedCount: 0,
    warpCooldownUntilRealMs: 0,
    nextActionSequence: 1,
    lastSettlement: null,
    recentSettlements: [],
    lifetimeWarpsExecuted: 0,
    lifetimeSimulationSecondsWarped: 0,
  };
}

export function syncChronoDailyState(state: GameState, nowMs: number = Date.now()): ChronoBoostState {
  const base = state.chrono ?? createInitialChronoBoostState(nowMs);
  const dateKey = getChronoUtcDateKey(nowMs);
  const chargeReset = base.lastDailyChargeDateKey !== dateKey;
  const warpReset = base.dailyWarpsUsedDateKey !== dateKey;
  if (!chargeReset && !warpReset) return base;
  return {
    ...base,
    lastDailyChargeDateKey: dateKey,
    dailyFreeChargesRemaining: chargeReset ? CHRONO_DAILY_FREE_CHARGE_LIMIT : base.dailyFreeChargesRemaining,
    dailyWarpsUsedDateKey: dateKey,
    dailyWarpsUsedCount: warpReset ? 0 : base.dailyWarpsUsedCount,
  };
}

export function getActiveChronoOverclock(state: GameState, nowMs: number = Date.now()): ChronoOverclockState | null {
  const oc = state.chrono?.overclock;
  if (!oc || !oc.active) return null;
  if (nowMs >= oc.expiresAtRealMs) return null;
  return oc;
}

export function reconcileChronoOverclockExpiry(
  state: GameState,
  nowMs: number = Date.now()
): { state: GameState; expired: boolean; expiredLabel?: string } {
  const chrono = state.chrono;
  const oc = chrono?.overclock;
  if (!chrono || !oc || !oc.active || nowMs < oc.expiresAtRealMs) {
    return { state, expired: false };
  }
  const expiredLabel = `Chrono Overclock ${oc.speedMultiplier}×`;
  return {
    expired: true,
    expiredLabel,
    state: {
      ...state,
      chrono: {
        ...chrono,
        overclock: null,
      },
    },
  };
}

export function cancelChronoOverclock(
  state: GameState,
  nowMs: number = Date.now()
): { ok: boolean; state: GameState; message: string } {
  const active = getActiveChronoOverclock(state, nowMs);
  if (!active || !state.chrono) {
    return { ok: false, state, message: 'No active Chrono Overclock session to stop.' };
  }
  return {
    ok: true,
    state: {
      ...state,
      chrono: {
        ...state.chrono,
        overclock: null,
      },
    },
    message: `Chrono Overclock ${active.speedMultiplier}× stopped. Simulation returned to 1.0× speed.`,
  };
}

export interface ChronoBoostPreview {
  simulationSeconds: number;
  projectedRevenue: BigNum;
  projectedExpenses: BigNum;
  projectedNetCashDelta: BigNum;
  projectedResearchPoints: BigNum;
  shiftSecondsAdvanced: number;
  activeShiftCompletesDuringWarp: boolean;
  utilityDisrupted: boolean;
  riskLevel: 'positive' | 'neutral' | 'warning' | 'deficit';
  warningMessage: string | null;
}

export function previewChronoBoost(state: GameState, simulationSeconds: number): ChronoBoostPreview {
  const safeSeconds = Math.max(0, Math.floor(simulationSeconds));
  const summary = computeEconomy(state);
  const revenuePerSec = add(summary.finance.totalRevenuePerSec, summary.autoClickIncomePerSec);
  const expensesPerSec = summary.finance.totalExpensesPerSec;
  const netPerSec = summary.finance.cashFlowPerSec;

  const projectedRevenue = mulScalar(revenuePerSec, safeSeconds);
  const projectedExpenses = mulScalar(expensesPerSec, safeSeconds);
  const projectedNetCashDelta = mulScalar(netPerSec, safeSeconds);

  const researchRate = getResearchPointsPerSecond(state, summary);
  const projectedResearchPoints = state.research.activeResearch && gt(researchRate, ZERO)
    ? mulScalar(researchRate, safeSeconds)
    : ZERO;

  const shiftProgress = getTxtCareerShiftProgress(state);
  const shiftSecondsAdvanced = shiftProgress.active
    ? Math.min(safeSeconds, Math.max(0, Math.ceil(shiftProgress.normalSecondsRemaining)))
    : 0;
  const activeShiftCompletesDuringWarp = Boolean(
    shiftProgress.active && !shiftProgress.normalShiftComplete && safeSeconds >= shiftProgress.normalSecondsRemaining
  );

  let utilityDisrupted = false;
  if (state.essentialServices?.enabled) {
    const essential = computeEssentialServicesMetrics(state);
    const continuityValues = Object.values(essential.businessContinuity);
    utilityDisrupted = continuityValues.some((value) => value < 0.999);
  }

  let riskLevel: ChronoBoostPreview['riskLevel'] = 'neutral';
  let warningMessage: string | null = null;
  if (projectedNetCashDelta.m < 0) {
    riskLevel = 'deficit';
    warningMessage =
      'Businesses currently operate at a net cash deficit. Advancing simulation time will drain Corporate Cash or accrue debt interest.';
  } else if (utilityDisrupted) {
    riskLevel = 'warning';
    warningMessage =
      'Infrastructure continuity is below 100%, which reduces business revenue during the accelerated interval.';
  } else if (gt(projectedNetCashDelta, ZERO) || gt(projectedResearchPoints, ZERO) || activeShiftCompletesDuringWarp) {
    riskLevel = 'positive';
  }

  return {
    simulationSeconds: safeSeconds,
    projectedRevenue,
    projectedExpenses,
    projectedNetCashDelta,
    projectedResearchPoints,
    shiftSecondsAdvanced,
    activeShiftCompletesDuringWarp,
    utilityDisrupted,
    riskLevel,
    warningMessage,
  };
}

export interface ChronoTierPriceQuote {
  tierId: ChronoTierId;
  amount: BigNum;
  usesDailyFreeCharge: boolean;
  eraFactor: number;
  dailyEscalationFactor: number;
}

export function getChronoTierPrice(
  state: GameState,
  tierId: ChronoTierId,
  nowMs: number = Date.now()
): ChronoTierPriceQuote {
  const tier = getChronoTier(tierId);
  if (!tier) {
    return { tierId, amount: ZERO, usesDailyFreeCharge: false, eraFactor: 1, dailyEscalationFactor: 1 };
  }
  const synced = syncChronoDailyState(state, nowMs);
  if (tier.allowsDailyFreeCharge && synced.dailyFreeChargesRemaining > 0) {
    return {
      tierId,
      amount: ZERO,
      usesDailyFreeCharge: true,
      eraFactor: 1,
      dailyEscalationFactor: 1,
    };
  }

  const shopAnchor = getShopOfferPriceUsd('chrono-boost') ?? 35;
  const economy = computeEconomy(state);
  const wealthExp = economy.totalWealth.m > 0 ? Math.max(0, economy.totalWealth.e) : 0;
  // Smooth logarithmic scale across game eras (Thousand -> Vigintillion) without overflowing JS Numbers.
  const eraFactor = 1 + Math.max(0, Math.floor((wealthExp - 3) / 3));
  const dailyEscalationFactor = tier.kind === 'warp' && synced.dailyWarpsUsedCount >= 3
    ? Math.min(8, Math.pow(1.5, synced.dailyWarpsUsedCount - 2))
    : 1;

  const rawUsd = Math.round((shopAnchor * tier.baseFactorOfShopAnchor * eraFactor * dailyEscalationFactor) / 5) * 5;
  const clampedUsd = Math.max(shopAnchor, rawUsd);
  return {
    tierId,
    amount: fromNumber(clampedUsd),
    usesDailyFreeCharge: false,
    eraFactor,
    dailyEscalationFactor,
  };
}

export interface ChronoPaymentAccountOption {
  accountCode: string;
  label: string;
  availableBalance: BigNum;
  isPrimary: boolean;
}

export function getChronoPaymentAccounts(state: GameState): ChronoPaymentAccountOption[] {
  const finance = state.personalFinance;
  if (!finance) return [];
  const primaryCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!primaryCode) return [];
  const accounts: ChronoPaymentAccountOption[] = [];
  const seen = new Set<string>();

  const pushAccount = (accountCode: string, label: string) => {
    if (seen.has(accountCode)) return;
    seen.add(accountCode);
    accounts.push({
      accountCode,
      label,
      availableBalance: getPersonalAccountAvailableBalance(finance, accountCode),
      isPrimary: accountCode === primaryCode,
    });
  };

  for (const account of state.banking?.accounts ?? []) {
    if (account.status === 'ACTIVE') {
      pushAccount(account.ledgerAccountCode, `${account.institutionNameSnapshot} · ${account.productNameSnapshot}`);
    }
  }
  // Legacy aggregate is used only during the first-account migration.
  const cashBalance = getPersonalAccountAvailableBalance(finance, PLAYER_CASH_ON_HAND_ACCOUNT);
  if (cmp(cashBalance, ZERO) > 0) {
    pushAccount(PLAYER_CASH_ON_HAND_ACCOUNT, 'Cash on Hand');
  }
  accounts.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return accounts;
}

export interface ChronoQuote {
  tier: ChronoTierDef;
  amount: BigNum;
  usesDailyFreeCharge: boolean;
  accountCode: string;
  availableBalance: BigNum;
  remainingBalance: BigNum;
  preview: ChronoBoostPreview;
  cooldownRemainingMs: number;
  dailyWarpsRemaining: number;
}

export type ChronoQuoteResult =
  | { ok: true; quote: ChronoQuote }
  | { ok: false; message: string; cooldownRemainingMs?: number; dailyWarpsRemaining?: number };

export function quoteChronoAction(
  state: GameState,
  tierId: ChronoTierId,
  accountCode?: string,
  nowMs: number = Date.now()
): ChronoQuoteResult {
  const primaryReceivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!primaryReceivingAccountCode) {
    return { ok: false, message: 'Open an active personal bank account before using Chrono services.' };
  }
  const tier = getChronoTier(tierId);
  if (!tier) return { ok: false, message: 'Selected Chrono tier does not exist.' };

  const synced = syncChronoDailyState(state, nowMs);
  const dailyWarpsRemaining = Math.max(0, MAX_DAILY_CHRONO_WARPS - synced.dailyWarpsUsedCount);
  const cooldownRemainingMs = Math.max(0, synced.warpCooldownUntilRealMs - nowMs);

  if (tier.kind === 'overclock') {
    const active = getActiveChronoOverclock(state, nowMs);
    if (active && active.speedMultiplier >= tier.speedMultiplier) {
      return {
        ok: false,
        message: `Chrono Overclock ${active.speedMultiplier}× is already active.`,
      };
    }
  } else {
    if (dailyWarpsRemaining <= 0) {
      return {
        ok: false,
        message: `Daily Chrono Warp quota (${MAX_DAILY_CHRONO_WARPS}/day) reached. Resets cleanly on the next UTC day.`,
        dailyWarpsRemaining: 0,
      };
    }
    if (tier.appliesCooldown && cooldownRemainingMs > 0) {
      const secs = Math.ceil(cooldownRemainingMs / 1000);
      return {
        ok: false,
        message: `Chrono Warp cooldown active (${secs}s remaining).`,
        cooldownRemainingMs,
        dailyWarpsRemaining,
      };
    }
  }

  const price = getChronoTierPrice(state, tierId, nowMs);
  const simSeconds = tier.kind === 'warp'
    ? tier.simulationSeconds
    : tier.durationRealSeconds * tier.speedMultiplier;
  const preview = previewChronoBoost(state, simSeconds);

  if (price.usesDailyFreeCharge) {
    return {
      ok: true,
      quote: {
        tier,
        amount: ZERO,
        usesDailyFreeCharge: true,
        accountCode: accountCode || primaryReceivingAccountCode,
        availableBalance: ZERO,
        remainingBalance: ZERO,
        preview,
        cooldownRemainingMs,
        dailyWarpsRemaining,
      },
    };
  }

  const accounts = getChronoPaymentAccounts(state);
  const selected = accounts.find((item) => item.accountCode === accountCode) ?? accounts[0];
  if (!selected) {
    return { ok: false, message: 'No active personal account available to fund Chrono Boost.' };
  }
  if (cmp(selected.availableBalance, price.amount) < 0) {
    return {
      ok: false,
      message: 'Insufficient available balance in the selected personal account.',
    };
  }

  return {
    ok: true,
    quote: {
      tier,
      amount: price.amount,
      usesDailyFreeCharge: false,
      accountCode: selected.accountCode,
      availableBalance: selected.availableBalance,
      remainingBalance: sub(selected.availableBalance, price.amount),
      preview,
      cooldownRemainingMs,
      dailyWarpsRemaining,
    },
  };
}

export function buildChronoSettlementFromDelta(params: {
  id: string;
  label: string;
  before: GameState;
  after: GameState;
  simulationSecondsAdvanced: number;
  revenueEarned?: BigNum;
  expensesPaid?: BigNum;
  topContributors?: Array<{ name: string; netIncome: BigNum }>;
  warning?: string;
}): ChronoSettlementRecord {
  const { before, after, simulationSecondsAdvanced } = params;
  const cashBefore = before.cash;
  const cashAfter = after.cash;
  const netCashDelta = sub(cashAfter, cashBefore);
  const researchPointsDelta = sub(after.research.lifetimePoints, before.research.lifetimePoints);
  const shiftBefore = getTxtCareerShiftProgress(before);
  const shiftSecondsAdvanced = shiftBefore.active
    ? Math.min(simulationSecondsAdvanced, Math.max(0, Math.ceil(shiftBefore.normalSecondsRemaining)))
    : 0;
  const fallbackRevenue = sub(after.lifetimeEarned, before.lifetimeEarned);
  const derivedExpenses = params.expensesPaid ?? (netCashDelta.m < 0 ? sub(fallbackRevenue, netCashDelta) : ZERO);

  return {
    id: params.id,
    kind: 'warp',
    label: params.label,
    executedAtWorldSeconds: after.worldTime.elapsedSeconds,
    simulationSecondsAdvanced,
    cashBefore,
    cashAfter,
    netCashDelta,
    revenueEarned: params.revenueEarned ?? fallbackRevenue,
    expensesPaid: derivedExpenses.m < 0 ? ZERO : derivedExpenses,
    researchPointsDelta: researchPointsDelta.m < 0 ? ZERO : researchPointsDelta,
    shiftSecondsAdvanced,
    topContributors: params.topContributors ?? [],
    ...(params.warning ? { warning: params.warning } : {}),
  };
}

export function recordChronoSettlement(state: GameState, settlement: ChronoSettlementRecord, nowMs: number = Date.now()): GameState {
  const chrono = syncChronoDailyState(state, nowMs);
  const recentSettlements = [settlement, ...chrono.recentSettlements].slice(0, MAX_CHRONO_SETTLEMENT_HISTORY);
  return {
    ...state,
    chrono: {
      ...chrono,
      lastSettlement: settlement,
      recentSettlements,
      lifetimeWarpsExecuted: chrono.lifetimeWarpsExecuted + 1,
      lifetimeSimulationSecondsWarped: chrono.lifetimeSimulationSecondsWarped + settlement.simulationSecondsAdvanced,
    },
  };
}

export interface ChronoExecutionDrivers {
  advanceTickFn: (state: GameState, dtSeconds: number) => GameState;
  applyDurationReportFn: (state: GameState, report: OfflineReport, nowMs: number, periodKeyPrefix?: string) => GameState | null;
}

export interface ChronoActionResult {
  ok: boolean;
  state: GameState;
  message: string;
  settlement?: ChronoSettlementRecord;
}

export function executeChronoAction(
  state: GameState,
  tierId: ChronoTierId,
  accountCode: string | undefined,
  nowMs: number,
  drivers: ChronoExecutionDrivers
): ChronoActionResult {
  const quoteResult = quoteChronoAction(state, tierId, accountCode, nowMs);
  if (!quoteResult.ok) {
    return { ok: false, state, message: quoteResult.message };
  }

  const { quote } = quoteResult;
  const syncedChrono = syncChronoDailyState(state, nowMs);
  const seq = syncedChrono.nextActionSequence;
  const actionRef = `chrono:${tierId}:${seq}`;

  let workingState = state;
  if (!quote.usesDailyFreeCharge && gt(quote.amount, ZERO)) {
    const payment = postPersonalDebit(workingState.personalFinance, {
      idempotencyKey: `chrono-purchase:${actionRef}`,
      sourceType: 'shop-purchase',
      sourceReference: actionRef,
      amount: quote.amount,
      postedAt: Math.max(0, Math.floor(nowMs)),
      description: `Chrono Boost: ${quote.tier.name}`,
      personalAccountCode: quote.accountCode,
      counterAccountCode: 'EXPENSE.PERSONAL_SHOP_PURCHASES',
    });
    if (!payment.ok || !payment.transaction) {
      return { ok: false, state, message: payment.message };
    }
    workingState = {
      ...workingState,
      personalFinance: payment.state,
      career: workingState.career
        ? { ...workingState.career, personalSavings: getPersonalFundsBalance(payment.state) }
        : workingState.career,
    };
  }

  if (quote.tier.kind === 'overclock') {
    const overclock: ChronoOverclockState = {
      active: true,
      speedMultiplier: quote.tier.speedMultiplier,
      startedAtRealMs: nowMs,
      expiresAtRealMs: nowMs + quote.tier.durationRealSeconds * 1000,
      durationRealSeconds: quote.tier.durationRealSeconds,
      source: quote.usesDailyFreeCharge ? 'daily_quota' : 'shop_purchase',
    };
    const nextChrono: ChronoBoostState = {
      ...syncedChrono,
      overclock,
      nextActionSequence: seq + 1,
      dailyFreeChargesRemaining: quote.usesDailyFreeCharge
        ? Math.max(0, syncedChrono.dailyFreeChargesRemaining - 1)
        : syncedChrono.dailyFreeChargesRemaining,
    };
    return {
      ok: true,
      state: { ...workingState, chrono: nextChrono },
      message: `${quote.tier.name} engaged (${quote.tier.speedMultiplier}× speed for ${Math.round(quote.tier.durationRealSeconds / 60)}m real-time).`,
    };
  }

  // Tiered Chrono Warp execution
  const beforeSimState = workingState;
  let afterSimState = workingState;
  let reportUsed: OfflineReport | null = null;

  if (quote.tier.simulationSeconds <= 60) {
    let simulated = workingState;
    const tickSeconds = 2;
    for (let elapsed = 0; elapsed < quote.tier.simulationSeconds; elapsed += tickSeconds) {
      const beforeTick = simulated.worldTime.elapsedSeconds;
      const advanced = drivers.advanceTickFn(simulated, tickSeconds);
      const actualDelta = advanced.worldTime.elapsedSeconds - beforeTick;
      if (advanced === simulated || !Number.isFinite(actualDelta) || Math.abs(actualDelta - tickSeconds) > 1e-6) {
        return {
          ok: false,
          state,
          message: 'Chrono Warp could not complete a simulation tick cleanly. No funds were debited.',
        };
      }
      simulated = advanced;
    }
    afterSimState = simulated;
  } else {
    const periodPrefix = `chrono-${seq}`;
    const report = simulateDurationReport(workingState, quote.tier.simulationSeconds, nowMs, {
      periodKeyPrefix: periodPrefix,
      returnOnNoMovement: false,
      referenceTimestamp: Math.floor(nowMs),
    });
    if (!report) {
      return {
        ok: false,
        state,
        message: 'Chrono Warp simulation produced no valid interval.',
      };
    }
    const applied = drivers.applyDurationReportFn(workingState, report, nowMs, periodPrefix);
    if (!applied) {
      return {
        ok: false,
        state,
        message: 'Chrono Warp could not post its double-entry accounting period close. No funds were debited.',
      };
    }
    reportUsed = report;
    afterSimState = applied;
  }

  const settlement = buildChronoSettlementFromDelta({
    id: `settlement-${seq}`,
    label: quote.tier.name,
    before: beforeSimState,
    after: afterSimState,
    simulationSecondsAdvanced: quote.tier.simulationSeconds,
    revenueEarned: reportUsed?.revenueEarned,
    expensesPaid: reportUsed?.expensesPaid,
    topContributors: reportUsed?.topBusinesses,
    warning: quote.preview.warningMessage ?? undefined,
  });

  const postChronoBase = syncChronoDailyState(afterSimState, nowMs);
  const nextChrono: ChronoBoostState = {
    ...postChronoBase,
    nextActionSequence: seq + 1,
    dailyFreeChargesRemaining: quote.usesDailyFreeCharge
      ? Math.max(0, syncedChrono.dailyFreeChargesRemaining - 1)
      : syncedChrono.dailyFreeChargesRemaining,
    dailyWarpsUsedCount: syncedChrono.dailyWarpsUsedCount + 1,
    warpCooldownUntilRealMs: quote.tier.appliesCooldown
      ? nowMs + CHRONO_HEAVY_WARP_COOLDOWN_MS
      : syncedChrono.warpCooldownUntilRealMs,
    lastSettlement: settlement,
    recentSettlements: [settlement, ...postChronoBase.recentSettlements].slice(0, MAX_CHRONO_SETTLEMENT_HISTORY),
    lifetimeWarpsExecuted: postChronoBase.lifetimeWarpsExecuted + 1,
    lifetimeSimulationSecondsWarped: postChronoBase.lifetimeSimulationSecondsWarped + quote.tier.simulationSeconds,
  };

  return {
    ok: true,
    state: { ...afterSimState, chrono: nextChrono },
    settlement,
    message: `${quote.tier.name} completed (${quote.tier.simulationSeconds.toLocaleString()}s simulated).`,
  };
}

function serializeSettlement(record: ChronoSettlementRecord): SerializedChronoSettlementRecord {
  return {
    ...record,
    cashBefore: serializeBN(record.cashBefore),
    cashAfter: serializeBN(record.cashAfter),
    netCashDelta: serializeBN(record.netCashDelta),
    revenueEarned: serializeBN(record.revenueEarned),
    expensesPaid: serializeBN(record.expensesPaid),
    researchPointsDelta: serializeBN(record.researchPointsDelta),
    topContributors: record.topContributors.map((item) => ({
      name: item.name,
      netIncome: serializeBN(item.netIncome),
    })),
  };
}

function deserializeSettlement(raw: unknown): ChronoSettlementRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const val = raw as Record<string, unknown>;
  if (
    typeof val.id !== 'string' || !val.id ||
    (val.kind !== 'overclock' && val.kind !== 'warp') ||
    typeof val.label !== 'string' ||
    !Number.isFinite(Number(val.executedAtWorldSeconds)) ||
    !Number.isFinite(Number(val.simulationSecondsAdvanced)) ||
    !Number.isFinite(Number(val.shiftSecondsAdvanced))
  ) {
    return null;
  }
  const cashBefore = deserializeBN(val.cashBefore, ZERO);
  const cashAfter = deserializeBN(val.cashAfter, ZERO);
  const netCashDelta = deserializeBN(val.netCashDelta, ZERO);
  const revenueEarned = deserializeBN(val.revenueEarned, ZERO);
  const expensesPaid = deserializeBN(val.expensesPaid, ZERO);
  const researchPointsDelta = deserializeBN(val.researchPointsDelta, ZERO);
  if (
    !isValidBN(cashBefore) || !isValidBN(cashAfter) || !isValidBN(netCashDelta) ||
    !isValidBN(revenueEarned) || !isValidBN(expensesPaid) || !isValidBN(researchPointsDelta)
  ) {
    return null;
  }
  const topContributors = Array.isArray(val.topContributors)
    ? val.topContributors.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') return [];
        const obj = entry as Record<string, unknown>;
        if (typeof obj.name !== 'string') return [];
        const netIncome = deserializeBN(obj.netIncome, ZERO);
        return isValidBN(netIncome) ? [{ name: obj.name, netIncome }] : [];
      }).slice(0, 6)
    : [];

  return {
    id: val.id,
    kind: val.kind,
    label: val.label,
    executedAtWorldSeconds: Math.max(0, Number(val.executedAtWorldSeconds)),
    simulationSecondsAdvanced: Math.max(0, Math.floor(Number(val.simulationSecondsAdvanced))),
    cashBefore,
    cashAfter,
    netCashDelta,
    revenueEarned,
    expensesPaid,
    researchPointsDelta,
    shiftSecondsAdvanced: Math.max(0, Math.floor(Number(val.shiftSecondsAdvanced))),
    topContributors,
    ...(typeof val.warning === 'string' && val.warning ? { warning: val.warning } : {}),
  };
}

export function serializeChronoBoostState(state: ChronoBoostState | undefined, nowMs: number = Date.now()): SerializedChronoBoostState {
  const safe = state ?? createInitialChronoBoostState(nowMs);
  return {
    version: CHRONO_STATE_VERSION,
    overclock: safe.overclock ? { ...safe.overclock } : null,
    lastDailyChargeDateKey: safe.lastDailyChargeDateKey,
    dailyFreeChargesRemaining: Math.max(0, Math.floor(safe.dailyFreeChargesRemaining)),
    dailyWarpsUsedDateKey: safe.dailyWarpsUsedDateKey,
    dailyWarpsUsedCount: Math.max(0, Math.floor(safe.dailyWarpsUsedCount)),
    warpCooldownUntilRealMs: Math.max(0, Math.floor(safe.warpCooldownUntilRealMs)),
    nextActionSequence: Math.max(1, Math.floor(safe.nextActionSequence)),
    lastSettlement: safe.lastSettlement ? serializeSettlement(safe.lastSettlement) : null,
    recentSettlements: safe.recentSettlements.slice(0, MAX_CHRONO_SETTLEMENT_HISTORY).map(serializeSettlement),
    lifetimeWarpsExecuted: Math.max(0, Math.floor(safe.lifetimeWarpsExecuted)),
    lifetimeSimulationSecondsWarped: Math.max(0, Math.floor(safe.lifetimeSimulationSecondsWarped)),
  };
}

export function deserializeChronoBoostState(raw: unknown, nowMs: number = Date.now()): ChronoBoostState {
  const fallback = createInitialChronoBoostState(nowMs);
  if (!raw || typeof raw !== 'object') return fallback;
  const val = raw as Record<string, unknown>;
  if (val.version !== CHRONO_STATE_VERSION) return fallback;

  let overclock: ChronoOverclockState | null = null;
  if (val.overclock && typeof val.overclock === 'object') {
    const oc = val.overclock as Record<string, unknown>;
    if (
      typeof oc.active === 'boolean' &&
      (oc.speedMultiplier === 2 || oc.speedMultiplier === 3) &&
      Number.isFinite(Number(oc.startedAtRealMs)) &&
      Number.isFinite(Number(oc.expiresAtRealMs)) &&
      Number.isFinite(Number(oc.durationRealSeconds)) &&
      (oc.source === 'daily_quota' || oc.source === 'shop_purchase')
    ) {
      overclock = {
        active: oc.active,
        speedMultiplier: oc.speedMultiplier,
        startedAtRealMs: Math.max(0, Number(oc.startedAtRealMs)),
        expiresAtRealMs: Math.max(0, Number(oc.expiresAtRealMs)),
        durationRealSeconds: Math.max(1, Number(oc.durationRealSeconds)),
        source: oc.source,
      };
    }
  }

  const lastSettlement = deserializeSettlement(val.lastSettlement);
  const recentSettlements = Array.isArray(val.recentSettlements)
    ? val.recentSettlements.map(deserializeSettlement).filter((item): item is ChronoSettlementRecord => item !== null).slice(0, MAX_CHRONO_SETTLEMENT_HISTORY)
    : [];

  const dateKey = getChronoUtcDateKey(nowMs);
  return {
    version: CHRONO_STATE_VERSION,
    overclock,
    lastDailyChargeDateKey: typeof val.lastDailyChargeDateKey === 'string' ? val.lastDailyChargeDateKey : dateKey,
    dailyFreeChargesRemaining: Number.isFinite(Number(val.dailyFreeChargesRemaining))
      ? Math.max(0, Math.min(CHRONO_DAILY_FREE_CHARGE_LIMIT, Math.floor(Number(val.dailyFreeChargesRemaining))))
      : CHRONO_DAILY_FREE_CHARGE_LIMIT,
    dailyWarpsUsedDateKey: typeof val.dailyWarpsUsedDateKey === 'string' ? val.dailyWarpsUsedDateKey : dateKey,
    dailyWarpsUsedCount: Number.isFinite(Number(val.dailyWarpsUsedCount))
      ? Math.max(0, Math.floor(Number(val.dailyWarpsUsedCount)))
      : 0,
    warpCooldownUntilRealMs: Number.isFinite(Number(val.warpCooldownUntilRealMs))
      ? Math.max(0, Math.floor(Number(val.warpCooldownUntilRealMs)))
      : 0,
    nextActionSequence: Number.isFinite(Number(val.nextActionSequence))
      ? Math.max(1, Math.floor(Number(val.nextActionSequence)))
      : 1,
    lastSettlement,
    recentSettlements,
    lifetimeWarpsExecuted: Number.isFinite(Number(val.lifetimeWarpsExecuted))
      ? Math.max(0, Math.floor(Number(val.lifetimeWarpsExecuted)))
      : 0,
    lifetimeSimulationSecondsWarped: Number.isFinite(Number(val.lifetimeSimulationSecondsWarped))
      ? Math.max(0, Math.floor(Number(val.lifetimeSimulationSecondsWarped)))
      : 0,
  };
}
