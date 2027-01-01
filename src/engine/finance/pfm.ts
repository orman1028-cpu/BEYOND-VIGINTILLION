/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Phase 6: Personal Financial Management (PFM) — Read-Only Analytics & Virtual Allocations.
 *
 * INVARIANT: PFM NEVER creates accounts, NEVER holds independent balances, and NEVER writes
 * to ledger journals. Virtual envelopes (`BV Reserve`, `BV Pocket`, Savings Goals) only
 * partition existing posted bank/wallet funds for planning clarity.
 */

import type { BankingState } from './banking';
import { getPersonalAccountBalance, type PersonalFinanceState } from './core';
import { estimateFxHoldingsUsdMinor, type FxState } from './fx';
import {
  applyBps,
  bigNumToMinorUnits,
  maxMinor,
  minMinor,
  parseMinorUnits,
  type CurrencyCode,
  type MinorUnits,
} from './money';
import type { MonetaryPolicySnapshot } from './monetaryAuthority';

export type BudgetPresetId = 'BALANCED' | 'SAVINGS' | 'LIFESTYLE' | 'CUSTOM';
export type PfmLevelId = 'Starter' | 'Organizer' | 'Planner' | 'Strategist' | 'Elite';

export interface VirtualEnvelope {
  id: string;
  name: string;
  kind: 'RESERVE' | 'POCKET' | 'GOAL';
  currencyCode: CurrencyCode;
  fundingAccountCode: string;
  targetMinor: MinorUnits;
  allocatedMinor: MinorUnits;
  locked: boolean;
  createdAt: number;
}

export interface SerializedVirtualEnvelope {
  id: string;
  name: string;
  kind: 'RESERVE' | 'POCKET' | 'GOAL';
  currencyCode: CurrencyCode;
  fundingAccountCode: string;
  targetMinor: string;
  allocatedMinor: string;
  locked: boolean;
  createdAt: number;
}

export interface BudgetPlan {
  preset: BudgetPresetId;
  needsBps: bigint;
  wantsBps: bigint;
  savingsBps: bigint;
}

export interface SerializedBudgetPlan {
  preset: BudgetPresetId;
  needsBps: string;
  wantsBps: string;
  savingsBps: string;
}

export interface RecurringSchedule {
  id: string;
  label: string;
  category: 'ESSENTIAL' | 'SAVINGS' | 'SUBSCRIPTION';
  amountMinor: MinorUnits;
  currencyCode: CurrencyCode;
  intervalDays: number;
  active: boolean;
}

export interface SerializedRecurringSchedule {
  id: string;
  label: string;
  category: 'ESSENTIAL' | 'SAVINGS' | 'SUBSCRIPTION';
  amountMinor: string;
  currencyCode: CurrencyCode;
  intervalDays: number;
  active: boolean;
}

export interface PfmState {
  version: 1;
  budget: BudgetPlan;
  envelopes: VirtualEnvelope[];
  recurring: RecurringSchedule[];
}

export interface SerializedPfmState {
  version: 1;
  budget: SerializedBudgetPlan;
  envelopes: SerializedVirtualEnvelope[];
  recurring: SerializedRecurringSchedule[];
}

export const BUDGET_PRESETS: Readonly<Record<Exclude<BudgetPresetId, 'CUSTOM'>, { label: string; needsBps: bigint; wantsBps: bigint; savingsBps: bigint; description: string }>> = {
  BALANCED: { label: 'Balanced (50/30/20)', needsBps: 5_000n, wantsBps: 3_000n, savingsBps: 2_000n, description: 'Steady balance across essentials, lifestyle, and savings.' },
  SAVINGS: { label: 'Savings Focus (45/15/40)', needsBps: 4_500n, wantsBps: 1_500n, savingsBps: 4_000n, description: 'Accelerate capital accumulation toward your first enterprise.' },
  LIFESTYLE: { label: 'Lifestyle (45/40/15)', needsBps: 4_500n, wantsBps: 4_000n, savingsBps: 1_500n, description: 'Flexible spending room while maintaining baseline reserves.' },
};

export interface PfmAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progressText: string;
}

export interface PfmCoachTip {
  id: string;
  tone: 'info' | 'positive' | 'caution';
  title: string;
  message: string;
}

export interface PfmAnalyticsSnapshot {
  liquidBankUsdMinor: MinorUnits;
  walletUsdMinor: MinorUnits;
  cashOnHandUsdMinor: MinorUnits;
  fxEstimatedUsdMinor: MinorUnits;
  totalPersonalWealthUsdMinor: MinorUnits;
  totalAllocatedVirtualMinor: MinorUnits;
  unallocatedLiquidMinor: MinorUnits;
  realIncomeMinor: MinorUnits;
  windfallIncomeMinor: MinorUnits;
  realExpenseMinor: MinorUnits;
  totalFeesMinor: MinorUnits;
  savingsRateBps: bigint;
  emergencyCoverageMonths: number;
  healthScore: number; // 0–100
  level: PfmLevelId;
  eligibleRealTransactions: number;
  excludedInternalTransfers: number;
  achievements: PfmAchievement[];
  coachTips: PfmCoachTip[];
  leaderboardDisciplineScore: number; // 0–100 (non-wealth dimension)
  leaderboardStabilityScore: number; // 0–100 (non-wealth dimension)
}

export function createInitialPfmState(): PfmState {
  return {
    version: 1,
    budget: {
      preset: 'BALANCED',
      needsBps: 5_000n,
      wantsBps: 3_000n,
      savingsBps: 2_000n,
    },
    envelopes: [
      {
        id: 'env-bv-reserve',
        name: 'BV Reserve',
        kind: 'RESERVE',
        currencyCode: 'USD',
        fundingAccountCode: '',
        targetMinor: 100_000n, // $1,000.00 default target
        allocatedMinor: 0n,
        locked: false,
        createdAt: 0,
      },
      {
        id: 'env-bv-pocket',
        name: 'BV Pocket',
        kind: 'POCKET',
        currencyCode: 'USD',
        fundingAccountCode: '',
        targetMinor: 25_000n, // $250.00 daily spending envelope
        allocatedMinor: 0n,
        locked: false,
        createdAt: 0,
      },
    ],
    recurring: [],
  };
}

export function serializePfmState(state: PfmState): SerializedPfmState {
  return {
    version: 1,
    budget: {
      preset: state.budget.preset,
      needsBps: state.budget.needsBps.toString(10),
      wantsBps: state.budget.wantsBps.toString(10),
      savingsBps: state.budget.savingsBps.toString(10),
    },
    envelopes: state.envelopes.map((e) => ({
      ...e,
      targetMinor: e.targetMinor.toString(10),
      allocatedMinor: e.allocatedMinor.toString(10),
    })),
    recurring: state.recurring.map((r) => ({
      ...r,
      amountMinor: r.amountMinor.toString(10),
    })),
  };
}

export function deserializePfmState(raw: unknown): PfmState {
  if (!raw || typeof raw !== 'object') return createInitialPfmState();
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return createInitialPfmState();

  const b = obj.budget && typeof obj.budget === 'object' ? (obj.budget as Record<string, unknown>) : {};
  const preset: BudgetPresetId =
    b.preset === 'SAVINGS' || b.preset === 'LIFESTYLE' || b.preset === 'CUSTOM' ? b.preset : 'BALANCED';
  const needsBps = parseMinorUnits((b.needsBps as string) ?? '5000') ?? 5_000n;
  const wantsBps = parseMinorUnits((b.wantsBps as string) ?? '3000') ?? 3_000n;
  const savingsBps = parseMinorUnits((b.savingsBps as string) ?? '2000') ?? 2_000n;

  const envelopes: VirtualEnvelope[] = [];
  if (Array.isArray(obj.envelopes)) {
    for (const item of obj.envelopes.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const e = item as Record<string, unknown>;
      const targetMinor = parseMinorUnits(e.targetMinor as string);
      const allocatedMinor = parseMinorUnits(e.allocatedMinor as string);
      if (targetMinor === null || allocatedMinor === null || typeof e.id !== 'string' || typeof e.name !== 'string') continue;
      envelopes.push({
        id: e.id,
        name: e.name.slice(0, 48),
        kind: e.kind === 'RESERVE' || e.kind === 'POCKET' ? e.kind : 'GOAL',
        currencyCode: e.currencyCode === 'EUR' || e.currencyCode === 'SGD' || e.currencyCode === 'JPY' ? e.currencyCode : 'USD',
        fundingAccountCode: typeof e.fundingAccountCode === 'string' ? e.fundingAccountCode : '',
        targetMinor: maxMinor(0n, targetMinor),
        allocatedMinor: maxMinor(0n, allocatedMinor),
        locked: Boolean(e.locked),
        createdAt: typeof e.createdAt === 'number' ? e.createdAt : 0,
      });
    }
  }

  const recurring: RecurringSchedule[] = [];
  if (Array.isArray(obj.recurring)) {
    for (const item of obj.recurring.slice(0, 20)) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const amountMinor = parseMinorUnits(r.amountMinor as string);
      if (amountMinor === null || typeof r.id !== 'string' || typeof r.label !== 'string') continue;
      recurring.push({
        id: r.id,
        label: r.label.slice(0, 48),
        category: r.category === 'SAVINGS' || r.category === 'SUBSCRIPTION' ? r.category : 'ESSENTIAL',
        amountMinor: maxMinor(0n, amountMinor),
        currencyCode: r.currencyCode === 'EUR' || r.currencyCode === 'SGD' || r.currencyCode === 'JPY' ? r.currencyCode : 'USD',
        intervalDays: typeof r.intervalDays === 'number' ? Math.max(1, Math.min(365, Math.floor(r.intervalDays))) : 30,
        active: Boolean(r.active),
      });
    }
  }

  return {
    version: 1,
    budget: { preset, needsBps, wantsBps, savingsBps },
    envelopes: envelopes.length > 0 ? envelopes : createInitialPfmState().envelopes,
    recurring,
  };
}

export function setBudgetPreset(state: PfmState, preset: Exclude<BudgetPresetId, 'CUSTOM'>): PfmState {
  const def = BUDGET_PRESETS[preset];
  return {
    ...state,
    budget: { preset, needsBps: def.needsBps, wantsBps: def.wantsBps, savingsBps: def.savingsBps },
  };
}

export function setCustomBudget(state: PfmState, needsPct: number, wantsPct: number, savingsPct: number): PfmState {
  const n = Math.max(0, Math.min(100, Math.round(needsPct)));
  const w = Math.max(0, Math.min(100 - n, Math.round(wantsPct)));
  const s = Math.max(0, 100 - n - w);
  void savingsPct;
  return {
    ...state,
    budget: {
      preset: 'CUSTOM',
      needsBps: BigInt(n * 100),
      wantsBps: BigInt(w * 100),
      savingsBps: BigInt(s * 100),
    },
  };
}

/** Updates a virtual allocation envelope WITHOUT changing real bank/ledger balances. */
export function updateVirtualEnvelopeAllocation(params: {
  pfm: PfmState;
  envelopeId: string;
  newAllocatedMinor: MinorUnits;
  totalLiquidUsdMinor: MinorUnits;
}): { ok: boolean; pfm: PfmState; message: string } {
  const target = params.pfm.envelopes.find((e) => e.id === params.envelopeId);
  if (!target) return { ok: false, pfm: params.pfm, message: 'Envelope not found.' };
  const clamped = maxMinor(0n, params.newAllocatedMinor);
  const otherAllocated = params.pfm.envelopes
    .filter((e) => e.id !== params.envelopeId && e.currencyCode === 'USD')
    .reduce((sum, e) => sum + e.allocatedMinor, 0n);

  if (otherAllocated + clamped > params.totalLiquidUsdMinor) {
    return {
      ok: false,
      pfm: params.pfm,
      message: 'Virtual allocations cannot exceed your actual liquid personal balance.',
    };
  }
  return {
    ok: true,
    pfm: {
      ...params.pfm,
      envelopes: params.pfm.envelopes.map((e) =>
        e.id === params.envelopeId ? { ...e, allocatedMinor: clamped } : e
      ),
    },
    message: `Updated ${target.name} virtual allocation (total wealth unchanged).`,
  };
}

export function addSavingsGoalEnvelope(params: {
  pfm: PfmState;
  name: string;
  targetMinor: MinorUnits;
  nowMs: number;
}): PfmState {
  const cleanName = params.name.trim().slice(0, 48);
  if (!cleanName || params.targetMinor <= 0n) return params.pfm;
  const env: VirtualEnvelope = {
    id: `goal-${params.nowMs}-${params.pfm.envelopes.length + 1}`,
    name: cleanName,
    kind: 'GOAL',
    currencyCode: 'USD',
    fundingAccountCode: '',
    targetMinor: params.targetMinor,
    allocatedMinor: 0n,
    locked: false,
    createdAt: params.nowMs,
  };
  return { ...params.pfm, envelopes: [...params.pfm.envelopes, env].slice(0, 20) };
}

export function resolvePfmLevel(score: number, realTxCount: number): PfmLevelId {
  if (score >= 85 && realTxCount >= 12) return 'Elite';
  if (score >= 65 && realTxCount >= 6) return 'Strategist';
  if (score >= 45 && realTxCount >= 3) return 'Planner';
  if (score >= 25 && realTxCount >= 1) return 'Organizer';
  return 'Starter';
}

/**
 * Computes full read-only PFM intelligence strictly from posted Financial Core journals.
 * Self-transfers, top-ups, cash-outs, and refunds are explicitly excluded from savings
 * and achievement counters to prevent wash-transaction exploits.
 */
export function computePfmSnapshot(params: {
  pfm: PfmState;
  personalFinance: PersonalFinanceState;
  banking: BankingState;
  fxState?: FxState;
  policy?: MonetaryPolicySnapshot;
}): PfmAnalyticsSnapshot {
  const { pfm, personalFinance, banking, fxState, policy } = params;

  const liquidBankUsdMinor = banking.accounts.reduce(
    (sum, acc) => sum + maxMinor(0n, bigNumToMinorUnits(getPersonalAccountBalance(personalFinance, acc.ledgerAccountCode), 'USD')),
    0n
  );

  // Sum wallet & cash strictly from journals
  const walletCodes = new Set<string>();
  for (const j of personalFinance.journals) {
    for (const l of j.lines) {
      if (l.accountCode.startsWith('PLAYER.WALLET.')) walletCodes.add(l.accountCode);
    }
  }
  let walletUsdMinor = 0n;
  for (const code of walletCodes) {
    walletUsdMinor += maxMinor(0n, bigNumToMinorUnits(getPersonalAccountBalance(personalFinance, code), 'USD'));
  }

  const cashOnHandUsdMinor = maxMinor(0n, bigNumToMinorUnits(getPersonalAccountBalance(personalFinance, 'PLAYER.CASH_ON_HAND'), 'USD'));
  const legacyUsdMinor = maxMinor(0n, bigNumToMinorUnits(getPersonalAccountBalance(personalFinance, 'PLAYER.PERSONAL_FUNDS'), 'USD'));
  const fxEstimatedUsdMinor = fxState && policy ? estimateFxHoldingsUsdMinor(fxState, policy) : 0n;

  const totalLiquidUsdMinor = liquidBankUsdMinor + walletUsdMinor + cashOnHandUsdMinor + legacyUsdMinor;
  const totalPersonalWealthUsdMinor = totalLiquidUsdMinor + fxEstimatedUsdMinor;

  const totalAllocatedRaw = pfm.envelopes
    .filter((e) => e.currencyCode === 'USD')
    .reduce((sum, e) => sum + e.allocatedMinor, 0n);
  const totalAllocatedVirtualMinor = minMinor(totalAllocatedRaw, totalLiquidUsdMinor);
  const unallocatedLiquidMinor = maxMinor(0n, totalLiquidUsdMinor - totalAllocatedVirtualMinor);

  let realIncomeMinor = 0n;
  let windfallIncomeMinor = 0n;
  let realExpenseMinor = 0n;
  let totalFeesMinor = 0n;
  let eligibleRealTransactions = 0;
  let excludedInternalTransfers = 0;
  let hasRealPayroll = false;
  let hasRealMerchantSpend = false;

  for (const tx of personalFinance.transactions) {
    const amt = bigNumToMinorUnits(tx.amount, 'USD');
    if (
      tx.sourceType === 'bank-transfer' ||
      tx.sourceType === 'interbank-transfer' ||
      tx.sourceType === 'wallet-topup' ||
      tx.sourceType === 'wallet-cashout' ||
      tx.sourceType === 'bank-account-migration' ||
      tx.sourceType === 'atm-withdrawal' ||
      tx.sourceType === 'atm-deposit' ||
      tx.sourceType === 'reversal'
    ) {
      excludedInternalTransfers += 1;
      continue;
    }

    if (tx.sourceType === 'founder-gift-redemption' || tx.sourceType === 'legacy-opening-balance') {
      windfallIncomeMinor += amt;
      continue;
    }

    if (tx.sourceType === 'merchant-refund') {
      realExpenseMinor = maxMinor(0n, realExpenseMinor - amt);
      continue;
    }

    if (tx.direction === 'credit') {
      realIncomeMinor += amt;
      eligibleRealTransactions += 1;
      if (tx.sourceType === 'txt-payroll') hasRealPayroll = true;
    } else if (tx.direction === 'debit') {
      if (tx.sourceType === 'atm-fee' || tx.sourceType === 'interbank-fee' || tx.sourceType === 'wallet-fee') {
        totalFeesMinor += amt;
      }
      if (tx.sourceType === 'merchant-payment' || tx.sourceType === 'card-purchase' || tx.sourceType === 'shop-purchase') {
        hasRealMerchantSpend = true;
      }
      if (tx.sourceType !== 'founder-capital') {
        realExpenseMinor += amt;
        eligibleRealTransactions += 1;
      }
    }
  }

  const netOperatingSaved = maxMinor(0n, realIncomeMinor - realExpenseMinor);
  const savingsRateBps = realIncomeMinor > 0n
    ? minMinor(10_000n, (netOperatingSaved * 10_000n) / realIncomeMinor)
    : 0n;

  const reserveEnvelope = pfm.envelopes.find((e) => e.kind === 'RESERVE');
  const reserveBase = maxMinor(reserveEnvelope?.allocatedMinor ?? 0n, totalLiquidUsdMinor);
  const baselineMonthlyNeed = realExpenseMinor > 0n ? realExpenseMinor : 50_000n;
  const emergencyCoverageMonths = Number((reserveBase * 10n) / maxMinor(1n, baselineMonthlyNeed)) / 10;

  // Weighted Financial Health Score (0–100)
  const liquidityPts = Math.min(30, Math.round((Math.min(emergencyCoverageMonths, 6) / 6) * 30));
  const savingsTargetBps = maxMinor(1_000n, pfm.budget.savingsBps);
  const savingsPts = realIncomeMinor > 0n
    ? Math.min(25, Number((savingsRateBps * 25n) / savingsTargetBps))
    : totalLiquidUsdMinor > 0n ? 12 : 0;
  const budgetPts = realIncomeMinor === 0n
    ? 10
    : realExpenseMinor <= applyBps(realIncomeMinor, pfm.budget.needsBps + pfm.budget.wantsBps)
      ? 20
      : 8;
  const feePts = totalFeesMinor === 0n
    ? 15
    : realIncomeMinor > 0n && (totalFeesMinor * 10_000n) / realIncomeMinor <= 200n
      ? 12
      : 6;
  const cashflowPts = realIncomeMinor >= realExpenseMinor ? 10 : 3;

  const healthScore = Math.max(0, Math.min(100, liquidityPts + savingsPts + budgetPts + feePts + cashflowPts));
  const level = resolvePfmLevel(healthScore, eligibleRealTransactions);

  const distinctInstitutions = new Set(banking.accounts.filter((a) => a.status !== 'CLOSED').map((a) => a.institutionId));
  const goalComplete = pfm.envelopes.some((e) => e.kind === 'GOAL' && e.targetMinor > 0n && e.allocatedMinor >= e.targetMinor);

  // Anti-exploit achievements (require real settled ledger actions, never self-transfers)
  const achievements: PfmAchievement[] = [
    {
      id: 'bpe-first-account',
      title: 'Foundation Account',
      description: 'Open your first fictional BV bank account.',
      unlocked: banking.accounts.length >= 1,
      progressText: `${Math.min(1, banking.accounts.length)} / 1`,
    },
    {
      id: 'bpe-verified-payroll',
      title: 'First Verified Payroll',
      description: 'Receive at least one settled salary or owner payroll posting.',
      unlocked: hasRealPayroll,
      progressText: hasRealPayroll ? '1 / 1' : '0 / 1',
    },
    {
      id: 'bpe-multi-bank',
      title: 'Diversified Banking',
      description: 'Maintain active accounts across 2 or more distinct BV institutions.',
      unlocked: distinctInstitutions.size >= 2,
      progressText: `${Math.min(2, distinctInstitutions.size)} / 2`,
    },
    {
      id: 'bpe-qr-commerce',
      title: 'Cashless Citizen',
      description: 'Complete a real merchant, card, or shop debit (excludes self-transfers).',
      unlocked: hasRealMerchantSpend,
      progressText: hasRealMerchantSpend ? '1 / 1' : '0 / 1',
    },
    {
      id: 'bpe-goal-funded',
      title: 'Envelope Discipline',
      description: 'Fund a custom Savings Goal envelope up to 100% of its target.',
      unlocked: goalComplete,
      progressText: goalComplete ? 'Done' : 'In progress',
    },
    {
      id: 'bpe-health-elite',
      title: 'Master of Discipline',
      description: 'Reach Financial Health Score 85+ with 12+ real settled transactions.',
      unlocked: level === 'Elite',
      progressText: `${healthScore}/85 · ${eligibleRealTransactions}/12 tx`,
    },
  ];

  // Read-only Financial Coach (never alters balances)
  const coachTips: PfmCoachTip[] = [];
  if (banking.accounts.length === 0) {
    coachTips.push({
      id: 'tip-open-bank',
      tone: 'info',
      title: 'Visit BV National Bank',
      message: 'Open your first account so payroll and freelance earnings land in an insured virtual deposit ledger.',
    });
  }
  if (distinctInstitutions.size === 1 && totalLiquidUsdMinor >= 50_000n) {
    coachTips.push({
      id: 'tip-diversify',
      tone: 'positive',
      title: 'Compare BV Digital for Yield',
      message: 'BV Digital Bank offers higher savings APY and lower admin fees if you do not need teller visits.',
    });
  }
  if (totalAllocatedVirtualMinor === 0n && totalLiquidUsdMinor > 0n) {
    coachTips.push({
      id: 'tip-allocate-reserve',
      tone: 'info',
      title: 'Tag Your BV Reserve Envelope',
      message: 'Virtual envelopes separate emergency cash from daily spending without moving money or inflating net worth.',
    });
  }
  if (windfallIncomeMinor > realIncomeMinor && windfallIncomeMinor > 0n) {
    coachTips.push({
      id: 'tip-windfall',
      tone: 'caution',
      title: 'Windfalls Are Excluded From Savings Rate',
      message: 'Gifts and opening balances help seed your business, but PFM measures earned cashflow discipline.',
    });
  }
  if (coachTips.length === 0) {
    coachTips.push({
      id: 'tip-healthy',
      tone: 'positive',
      title: 'Strong Cashflow Discipline',
      message: 'Your personal reserves and corporate cash remain cleanly separated with balanced double-entry journals.',
    });
  }

  return {
    liquidBankUsdMinor,
    walletUsdMinor,
    cashOnHandUsdMinor,
    fxEstimatedUsdMinor,
    totalPersonalWealthUsdMinor,
    totalAllocatedVirtualMinor,
    unallocatedLiquidMinor,
    realIncomeMinor,
    windfallIncomeMinor,
    realExpenseMinor,
    totalFeesMinor,
    savingsRateBps,
    emergencyCoverageMonths,
    healthScore,
    level,
    eligibleRealTransactions,
    excludedInternalTransfers,
    achievements,
    coachTips,
    leaderboardDisciplineScore: Math.min(100, Math.round(healthScore * 0.8 + (goalComplete ? 20 : 0))),
    leaderboardStabilityScore: Math.min(100, Math.round(liquidityPts * 2.5 + cashflowPts * 2.5)),
  };
}
