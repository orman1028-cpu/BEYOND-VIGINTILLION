/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Phase 5: BV International Bank — Multi-Currency Vaults & Global Remittance.
 *
 * Uses exact BigInt minor units and explicit currencyCode on every balance and posting.
 * Conversions derive rates & spreads from BV Monetary Authority (no hardcoded UI rates).
 * USD funding/settlement always routes through Financial Core with balanced accounting.
 */

import { fromNumber } from '../bigNum';
import {
  getPersonalAccountAvailableBalance,
  postPersonalCredit,
  postPersonalDebit,
  type PersonalFinanceState,
} from './core';
import {
  addMinor,
  bigNumToMinorUnits,
  convertCurrencyMinorUnits,
  isCurrencyCode,
  minorUnitsToBigNumDisplay,
  parseMinorUnits,
  subMinor,
  type CurrencyCode,
  type MinorUnits,
} from './money';
import type { MonetaryPolicySnapshot } from './monetaryAuthority';

export type FxCurrencyCode = Exclude<CurrencyCode, 'USD'>;
export const FX_SUPPORTED_CURRENCIES: readonly FxCurrencyCode[] = ['EUR', 'SGD', 'JPY'] as const;

export interface FxVaultAccount {
  id: string;
  institutionId: 'bv-international';
  currencyCode: FxCurrencyCode;
  balanceMinor: MinorUnits;
  openedAt: number;
  virtualVaultNumber: string;
}

export interface FxConversionEntry {
  id: string;
  idempotencyKey: string;
  direction: 'USD_TO_FX' | 'FX_TO_USD';
  sourceCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  sourceAmountMinor: MinorUnits;
  grossTargetMinor: MinorUnits;
  spreadTargetMinor: MinorUnits;
  netTargetMinor: MinorUnits;
  rateScaled: bigint;
  spreadBps: bigint;
  bankAccountCode: string;
  coreTransactionId: string;
  postedAt: number;
  status: 'SETTLED';
}

export interface GlobalRemittanceEntry {
  id: string;
  idempotencyKey: string;
  currencyCode: FxCurrencyCode;
  recipientLabel: string;
  corridorRegion: string;
  amountMinor: MinorUnits;
  feeMinor: MinorUnits;
  status: 'SETTLED';
  sentAt: number;
}

export interface FxState {
  version: 1;
  vaults: FxVaultAccount[];
  conversions: FxConversionEntry[];
  remittances: GlobalRemittanceEntry[];
  nextSequence: number;
}

export interface SerializedFxVaultAccount {
  id: string;
  institutionId: 'bv-international';
  currencyCode: FxCurrencyCode;
  balanceMinor: string;
  openedAt: number;
  virtualVaultNumber: string;
}

export interface SerializedFxConversionEntry {
  id: string;
  idempotencyKey: string;
  direction: 'USD_TO_FX' | 'FX_TO_USD';
  sourceCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  sourceAmountMinor: string;
  grossTargetMinor: string;
  spreadTargetMinor: string;
  netTargetMinor: string;
  rateScaled: string;
  spreadBps: string;
  bankAccountCode: string;
  coreTransactionId: string;
  postedAt: number;
  status: 'SETTLED';
}

export interface SerializedGlobalRemittanceEntry {
  id: string;
  idempotencyKey: string;
  currencyCode: FxCurrencyCode;
  recipientLabel: string;
  corridorRegion: string;
  amountMinor: string;
  feeMinor: string;
  status: 'SETTLED';
  sentAt: number;
}

export interface SerializedFxState {
  version: 1;
  vaults: SerializedFxVaultAccount[];
  conversions: SerializedFxConversionEntry[];
  remittances: SerializedGlobalRemittanceEntry[];
  nextSequence: number;
}

export function createInitialFxState(): FxState {
  return {
    version: 1,
    vaults: [],
    conversions: [],
    remittances: [],
    nextSequence: 1,
  };
}

export function serializeFxState(state: FxState): SerializedFxState {
  return {
    version: 1,
    nextSequence: state.nextSequence,
    vaults: state.vaults.map((v) => ({ ...v, balanceMinor: v.balanceMinor.toString(10) })),
    conversions: state.conversions.map((c) => ({
      ...c,
      sourceAmountMinor: c.sourceAmountMinor.toString(10),
      grossTargetMinor: c.grossTargetMinor.toString(10),
      spreadTargetMinor: c.spreadTargetMinor.toString(10),
      netTargetMinor: c.netTargetMinor.toString(10),
      rateScaled: c.rateScaled.toString(10),
      spreadBps: c.spreadBps.toString(10),
    })),
    remittances: state.remittances.map((r) => ({
      ...r,
      amountMinor: r.amountMinor.toString(10),
      feeMinor: r.feeMinor.toString(10),
    })),
  };
}

export function deserializeFxState(raw: unknown): FxState {
  if (!raw || typeof raw !== 'object') return createInitialFxState();
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) return createInitialFxState();

  const vaults: FxVaultAccount[] = [];
  if (Array.isArray(obj.vaults)) {
    for (const item of obj.vaults) {
      if (!item || typeof item !== 'object') continue;
      const v = item as Record<string, unknown>;
      if (!isCurrencyCode(v.currencyCode) || v.currencyCode === 'USD') continue;
      const balanceMinor = parseMinorUnits(v.balanceMinor as string);
      if (balanceMinor === null || balanceMinor < 0n) continue;
      vaults.push({
        id: typeof v.id === 'string' ? v.id : `fx-vault-${v.currencyCode.toLowerCase()}`,
        institutionId: 'bv-international',
        currencyCode: v.currencyCode,
        balanceMinor,
        openedAt: typeof v.openedAt === 'number' && Number.isFinite(v.openedAt) ? v.openedAt : 0,
        virtualVaultNumber: typeof v.virtualVaultNumber === 'string'
          ? v.virtualVaultNumber
          : `BVFX-${v.currencyCode}-0001`,
      });
    }
  }

  const conversions: FxConversionEntry[] = [];
  if (Array.isArray(obj.conversions)) {
    for (const item of obj.conversions) {
      if (!item || typeof item !== 'object') continue;
      const c = item as Record<string, unknown>;
      if (!isCurrencyCode(c.sourceCurrency) || !isCurrencyCode(c.targetCurrency)) continue;
      const sourceAmountMinor = parseMinorUnits(c.sourceAmountMinor as string);
      const grossTargetMinor = parseMinorUnits(c.grossTargetMinor as string);
      const spreadTargetMinor = parseMinorUnits(c.spreadTargetMinor as string);
      const netTargetMinor = parseMinorUnits(c.netTargetMinor as string);
      const rateScaled = parseMinorUnits(c.rateScaled as string);
      const spreadBps = parseMinorUnits(c.spreadBps as string);
      if (
        sourceAmountMinor === null ||
        grossTargetMinor === null ||
        spreadTargetMinor === null ||
        netTargetMinor === null ||
        rateScaled === null ||
        spreadBps === null ||
        typeof c.id !== 'string' ||
        typeof c.idempotencyKey !== 'string'
      ) continue;
      conversions.push({
        id: c.id,
        idempotencyKey: c.idempotencyKey,
        direction: c.direction === 'FX_TO_USD' ? 'FX_TO_USD' : 'USD_TO_FX',
        sourceCurrency: c.sourceCurrency,
        targetCurrency: c.targetCurrency,
        sourceAmountMinor,
        grossTargetMinor,
        spreadTargetMinor,
        netTargetMinor,
        rateScaled,
        spreadBps,
        bankAccountCode: typeof c.bankAccountCode === 'string' ? c.bankAccountCode : '',
        coreTransactionId: typeof c.coreTransactionId === 'string' ? c.coreTransactionId : '',
        postedAt: typeof c.postedAt === 'number' && Number.isFinite(c.postedAt) ? c.postedAt : 0,
        status: 'SETTLED',
      });
    }
  }

  const remittances: GlobalRemittanceEntry[] = [];
  if (Array.isArray(obj.remittances)) {
    for (const item of obj.remittances) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (!isCurrencyCode(r.currencyCode) || r.currencyCode === 'USD') continue;
      const amountMinor = parseMinorUnits(r.amountMinor as string);
      const feeMinor = parseMinorUnits(r.feeMinor as string);
      if (amountMinor === null || feeMinor === null || typeof r.id !== 'string' || typeof r.idempotencyKey !== 'string') continue;
      remittances.push({
        id: r.id,
        idempotencyKey: r.idempotencyKey,
        currencyCode: r.currencyCode,
        recipientLabel: typeof r.recipientLabel === 'string' ? r.recipientLabel : 'Global Beneficiary',
        corridorRegion: typeof r.corridorRegion === 'string' ? r.corridorRegion : 'Global Corridor',
        amountMinor,
        feeMinor,
        status: 'SETTLED',
        sentAt: typeof r.sentAt === 'number' && Number.isFinite(r.sentAt) ? r.sentAt : 0,
      });
    }
  }

  const nextSequence = typeof obj.nextSequence === 'number' && Number.isInteger(obj.nextSequence) && obj.nextSequence >= 1
    ? obj.nextSequence
    : conversions.length + remittances.length + 1;

  return { version: 1, vaults, conversions, remittances, nextSequence };
}

export function openFxVault(
  state: FxState,
  currencyCode: FxCurrencyCode,
  nowMs: number
): { ok: boolean; duplicate: boolean; state: FxState; vault?: FxVaultAccount; message: string } {
  const existing = state.vaults.find((v) => v.currencyCode === currencyCode);
  if (existing) {
    return { ok: true, duplicate: true, state, vault: existing, message: `${currencyCode} vault is already open.` };
  }
  const vault: FxVaultAccount = {
    id: `fx-vault-${currencyCode.toLowerCase()}`,
    institutionId: 'bv-international',
    currencyCode,
    balanceMinor: 0n,
    openedAt: nowMs,
    virtualVaultNumber: `BVFX-${currencyCode}-${String(state.vaults.length + 1).padStart(4, '0')}`,
  };
  return {
    ok: true,
    duplicate: false,
    state: { ...state, vaults: [...state.vaults, vault] },
    vault,
    message: `Opened ${currencyCode} multi-currency vault at BV International Bank.`,
  };
}

export function convertUsdToFx(params: {
  fxState: FxState;
  personalFinance: PersonalFinanceState;
  bankAccountCode: string;
  targetCurrency: FxCurrencyCode;
  usdAmountMinor: MinorUnits;
  policy: MonetaryPolicySnapshot;
  idempotencyKey: string;
  nowMs: number;
}): { ok: boolean; duplicate: boolean; fxState: FxState; personalFinance: PersonalFinanceState; message: string } {
  const dup = params.fxState.conversions.find((c) => c.idempotencyKey === params.idempotencyKey);
  if (dup) {
    return { ok: true, duplicate: true, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Duplicate FX conversion ignored.' };
  }
  if (params.usdAmountMinor <= 0n) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Amount must be greater than zero.' };
  }
  const availableMinor = bigNumToMinorUnits(
    getPersonalAccountAvailableBalance(params.personalFinance, params.bankAccountCode),
    'USD'
  );
  if (availableMinor < params.usdAmountMinor) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Insufficient available USD balance for FX conversion.' };
  }

  const vaultOpen = openFxVault(params.fxState, params.targetCurrency, params.nowMs);
  const corridor = params.policy.fxCorridors[params.targetCurrency];
  const converted = convertCurrencyMinorUnits({
    sourceAmountMinor: params.usdAmountMinor,
    sourceCurrency: 'USD',
    targetCurrency: params.targetCurrency,
    rateScaled: corridor.rateScaled,
    spreadBps: corridor.spreadBps,
  });
  if (converted.netTargetMinor <= 0n) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Conversion amount is below the minimum settlement unit.' };
  }

  const debit = postPersonalDebit(params.personalFinance, {
    idempotencyKey: `fx-buy:${params.idempotencyKey}`,
    sourceType: 'card-purchase',
    sourceReference: `bv-global:${params.targetCurrency}`,
    personalAccountCode: params.bankAccountCode,
    counterAccountCode: `CLEARING.FX.${params.targetCurrency}`,
    amount: minorUnitsToBigNumDisplay(params.usdAmountMinor, 'USD'),
    postedAt: params.nowMs,
    description: `BV International FX convert USD → ${params.targetCurrency}`,
  });
  if (!debit.ok || !debit.transaction) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: debit.message };
  }

  const seq = vaultOpen.state.nextSequence;
  const entry: FxConversionEntry = {
    id: `fx-conv-${String(seq).padStart(6, '0')}`,
    idempotencyKey: params.idempotencyKey,
    direction: 'USD_TO_FX',
    sourceCurrency: 'USD',
    targetCurrency: params.targetCurrency,
    sourceAmountMinor: params.usdAmountMinor,
    grossTargetMinor: converted.grossTargetMinor,
    spreadTargetMinor: converted.spreadTargetMinor,
    netTargetMinor: converted.netTargetMinor,
    rateScaled: corridor.rateScaled,
    spreadBps: corridor.spreadBps,
    bankAccountCode: params.bankAccountCode,
    coreTransactionId: debit.transaction.transactionId,
    postedAt: params.nowMs,
    status: 'SETTLED',
  };

  const nextVaults = vaultOpen.state.vaults.map((v) =>
    v.currencyCode === params.targetCurrency
      ? { ...v, balanceMinor: addMinor(v.balanceMinor, converted.netTargetMinor) }
      : v
  );

  return {
    ok: true,
    duplicate: false,
    fxState: {
      ...vaultOpen.state,
      vaults: nextVaults,
      conversions: [entry, ...vaultOpen.state.conversions].slice(0, 500),
      nextSequence: seq + 1,
    },
    personalFinance: debit.state,
    message: `Converted USD into ${params.targetCurrency} vault.`,
  };
}

export function convertFxToUsd(params: {
  fxState: FxState;
  personalFinance: PersonalFinanceState;
  bankAccountCode: string;
  sourceCurrency: FxCurrencyCode;
  fxAmountMinor: MinorUnits;
  policy: MonetaryPolicySnapshot;
  idempotencyKey: string;
  nowMs: number;
}): { ok: boolean; duplicate: boolean; fxState: FxState; personalFinance: PersonalFinanceState; message: string } {
  const dup = params.fxState.conversions.find((c) => c.idempotencyKey === params.idempotencyKey);
  if (dup) {
    return { ok: true, duplicate: true, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Duplicate FX conversion ignored.' };
  }
  const vault = params.fxState.vaults.find((v) => v.currencyCode === params.sourceCurrency);
  if (!vault || params.fxAmountMinor <= 0n || vault.balanceMinor < params.fxAmountMinor) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: `Insufficient ${params.sourceCurrency} vault balance.` };
  }

  const corridor = params.policy.fxCorridors[params.sourceCurrency];
  // Inverse rate scaled by FX_RATE_SCALE^2 / quotePerUsd
  const inverseRateScaled = (1_000_000n * 1_000_000n) / corridor.rateScaled;
  const converted = convertCurrencyMinorUnits({
    sourceAmountMinor: params.fxAmountMinor,
    sourceCurrency: params.sourceCurrency,
    targetCurrency: 'USD',
    rateScaled: inverseRateScaled,
    spreadBps: corridor.spreadBps,
  });
  if (converted.netTargetMinor <= 0n) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: 'Converted USD amount is below $0.01.' };
  }

  const credit = postPersonalCredit(params.personalFinance, {
    idempotencyKey: `fx-sell:${params.idempotencyKey}`,
    sourceType: 'merchant-refund',
    sourceReference: `bv-global:${params.sourceCurrency}`,
    personalAccountCode: params.bankAccountCode,
    counterAccountCode: `CLEARING.FX.${params.sourceCurrency}`,
    amount: minorUnitsToBigNumDisplay(converted.netTargetMinor, 'USD'),
    postedAt: params.nowMs,
    description: `BV International FX convert ${params.sourceCurrency} → USD`,
  });
  if (!credit.ok || !credit.transaction) {
    return { ok: false, duplicate: false, fxState: params.fxState, personalFinance: params.personalFinance, message: credit.message };
  }

  const seq = params.fxState.nextSequence;
  const entry: FxConversionEntry = {
    id: `fx-conv-${String(seq).padStart(6, '0')}`,
    idempotencyKey: params.idempotencyKey,
    direction: 'FX_TO_USD',
    sourceCurrency: params.sourceCurrency,
    targetCurrency: 'USD',
    sourceAmountMinor: params.fxAmountMinor,
    grossTargetMinor: converted.grossTargetMinor,
    spreadTargetMinor: converted.spreadTargetMinor,
    netTargetMinor: converted.netTargetMinor,
    rateScaled: inverseRateScaled,
    spreadBps: corridor.spreadBps,
    bankAccountCode: params.bankAccountCode,
    coreTransactionId: credit.transaction.transactionId,
    postedAt: params.nowMs,
    status: 'SETTLED',
  };

  return {
    ok: true,
    duplicate: false,
    fxState: {
      ...params.fxState,
      vaults: params.fxState.vaults.map((v) =>
        v.currencyCode === params.sourceCurrency
          ? { ...v, balanceMinor: subMinor(v.balanceMinor, params.fxAmountMinor) }
          : v
      ),
      conversions: [entry, ...params.fxState.conversions].slice(0, 500),
      nextSequence: seq + 1,
    },
    personalFinance: credit.state,
    message: `Converted ${params.sourceCurrency} back to USD deposit account.`,
  };
}

export function sendGlobalRemittance(params: {
  fxState: FxState;
  currencyCode: FxCurrencyCode;
  recipientLabel: string;
  corridorRegion: string;
  amountMinor: MinorUnits;
  policy: MonetaryPolicySnapshot;
  idempotencyKey: string;
  nowMs: number;
}): { ok: boolean; duplicate: boolean; fxState: FxState; message: string } {
  const dup = params.fxState.remittances.find((r) => r.idempotencyKey === params.idempotencyKey);
  if (dup) {
    return { ok: true, duplicate: true, fxState: params.fxState, message: 'Duplicate remittance ignored.' };
  }
  const vault = params.fxState.vaults.find((v) => v.currencyCode === params.currencyCode);
  const feeMinor = params.currencyCode === 'JPY' ? 500n : 250n; // Fixed corridor settlement charge
  const totalRequired = addMinor(params.amountMinor, feeMinor);
  if (!vault || params.amountMinor <= 0n || vault.balanceMinor < totalRequired) {
    return { ok: false, duplicate: false, fxState: params.fxState, message: `Insufficient ${params.currencyCode} balance to cover remittance plus corridor fee.` };
  }
  const seq = params.fxState.nextSequence;
  const entry: GlobalRemittanceEntry = {
    id: `fx-remit-${String(seq).padStart(6, '0')}`,
    idempotencyKey: params.idempotencyKey,
    currencyCode: params.currencyCode,
    recipientLabel: params.recipientLabel.trim().slice(0, 80) || 'Global Beneficiary',
    corridorRegion: params.corridorRegion.trim().slice(0, 60) || 'International Corridor',
    amountMinor: params.amountMinor,
    feeMinor,
    status: 'SETTLED',
    sentAt: params.nowMs,
  };
  return {
    ok: true,
    duplicate: false,
    fxState: {
      ...params.fxState,
      vaults: params.fxState.vaults.map((v) =>
        v.currencyCode === params.currencyCode
          ? { ...v, balanceMinor: subMinor(v.balanceMinor, totalRequired) }
          : v
      ),
      remittances: [entry, ...params.fxState.remittances].slice(0, 500),
      nextSequence: seq + 1,
    },
    message: `Remittance dispatched via BV Global (${params.currencyCode}).`,
  };
}

/**
 * Reconciles per-currency vault balances to guarantee non-negative balances
 * and returns a USD-equivalent display estimate using current FX policy.
 */
export function estimateFxHoldingsUsdMinor(fxState: FxState, policy: MonetaryPolicySnapshot): MinorUnits {
  let totalUsdMinor = 0n;
  for (const vault of fxState.vaults) {
    if (vault.balanceMinor <= 0n) continue;
    const corridor = policy.fxCorridors[vault.currencyCode];
    const inverseRate = (1_000_000n * 1_000_000n) / corridor.rateScaled;
    const est = convertCurrencyMinorUnits({
      sourceAmountMinor: vault.balanceMinor,
      sourceCurrency: vault.currencyCode,
      targetCurrency: 'USD',
      rateScaled: inverseRate,
      spreadBps: 0n,
    });
    totalUsdMinor += est.grossTargetMinor;
  }
  return totalUsdMinor;
}

export function getFxVaultBalanceMinor(fxState: FxState, currencyCode: FxCurrencyCode): MinorUnits {
  return fxState.vaults.find((v) => v.currencyCode === currencyCode)?.balanceMinor ?? 0n;
}

/** Ensures safe compatibility helper export */
export const FX_DEFAULT_TEST_RATE = fromNumber(1);
