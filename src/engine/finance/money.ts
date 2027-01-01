/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Exact BigInt Minor-Units Money Engine.
 *
 * All authoritative BPE balances, fees, limits, FX conversions, and PFM metrics
 * execute in integer BigInt minor units (no IEEE-754 floating-point math).
 * Over JSON / save snapshots / network payloads, amounts travel strictly as strings.
 * For PostgreSQL storage, pair with NUMERIC columns and currency_code TEXT/CHAR(3).
 */

import { fromString, toNumberClamped, type BigNum } from '../bigNum';

export type CurrencyCode = 'USD' | 'EUR' | 'SGD' | 'JPY';
export type MinorUnits = bigint;

export interface CurrencyMetadata {
  readonly code: CurrencyCode;
  readonly symbol: string;
  readonly name: string;
  readonly decimals: number;
  readonly minorScale: bigint;
}

export interface SerializedMoney {
  amountMinor: string;
  currencyCode: CurrencyCode;
}

export interface Money {
  readonly amountMinor: MinorUnits;
  readonly currencyCode: CurrencyCode;
}

export const BPS_DENOMINATOR = 10_000n;
export const FX_RATE_SCALE = 1_000_000n; // 6 decimal places of precision

export const SUPPORTED_CURRENCIES: readonly CurrencyCode[] = ['USD', 'EUR', 'SGD', 'JPY'] as const;

export const CURRENCY_METADATA: Readonly<Record<CurrencyCode, CurrencyMetadata>> = {
  USD: { code: 'USD', symbol: '$', name: 'BV Dollar', decimals: 2, minorScale: 100n },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro Corridor', decimals: 2, minorScale: 100n },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Corridor', decimals: 2, minorScale: 100n },
  JPY: { code: 'JPY', symbol: '¥', name: 'Yen Corridor', decimals: 0, minorScale: 1n },
};

const INTEGER_STRING_RE = /^-?\d+$/;

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && value in CURRENCY_METADATA;
}

export function getCurrencyMeta(currencyCode: CurrencyCode = 'USD'): CurrencyMetadata {
  return CURRENCY_METADATA[currencyCode];
}

export function parseMinorUnits(raw: string | bigint | number): MinorUnits | null {
  if (typeof raw === 'bigint') return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!INTEGER_STRING_RE.test(trimmed)) return null;
    try {
      return BigInt(trimmed);
    } catch {
      return null;
    }
  }
  if (typeof raw === 'number' && Number.isSafeInteger(raw)) {
    return BigInt(raw);
  }
  return null;
}

export function serializeMoney(amountMinor: MinorUnits, currencyCode: CurrencyCode = 'USD'): SerializedMoney {
  return {
    amountMinor: amountMinor.toString(10),
    currencyCode,
  };
}

export function deserializeMoney(raw: unknown): Money | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isCurrencyCode(obj.currencyCode)) return null;
  const amountMinor = parseMinorUnits(obj.amountMinor as string | bigint | number);
  if (amountMinor === null) return null;
  return { amountMinor, currencyCode: obj.currencyCode };
}

/**
 * Exact decimal string (e.g. "235000.50", "100000000000000000000.01") -> BigInt minor units.
 * Rounds half-even only if more fractional digits than currency decimals are provided.
 */
export function decimalStringToMinorUnits(
  input: string,
  currencyCode: CurrencyCode = 'USD'
): MinorUnits | null {
  const trimmed = input.trim().replace(/,/g, '');
  const match = trimmed.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!match) return null;

  const meta = CURRENCY_METADATA[currencyCode];
  const negative = match[1] === '-';
  const intPart = match[2];
  const fracRaw = match[3] ?? '';

  if (meta.decimals === 0) {
    let val = BigInt(intPart);
    if (fracRaw.length > 0) {
      const first = fracRaw[0];
      const restNonZero = /[1-9]/.test(fracRaw.slice(1));
      if (first > '5' || (first === '5' && (restNonZero || (val & 1n) === 1n))) {
        val += 1n;
      }
    }
    return negative ? -val : val;
  }

  const paddedFrac = fracRaw.slice(0, meta.decimals).padEnd(meta.decimals, '0');
  let val = BigInt(intPart + paddedFrac);
  if (fracRaw.length > meta.decimals) {
    const first = fracRaw[meta.decimals];
    const restNonZero = /[1-9]/.test(fracRaw.slice(meta.decimals + 1));
    if (first > '5' || (first === '5' && (restNonZero || (val & 1n) === 1n))) {
      val += 1n;
    }
  }
  return negative ? -val : val;
}

/**
 * Converts a legacy engine BigNum ({ m, e }) into exact BigInt minor units without
 * touching IEEE-754 integer overflow thresholds (works beyond 10^63 Vigintillion).
 */
export function bigNumToMinorUnits(
  value: BigNum,
  currencyCode: CurrencyCode = 'USD'
): MinorUnits {
  if (!value || !Number.isFinite(value.m) || !Number.isFinite(value.e) || value.m === 0) {
    return 0n;
  }
  const meta = CURRENCY_METADATA[currencyCode];
  const negative = value.m < 0;
  const absM = Math.abs(value.m);
  const exp = Math.trunc(value.e) + meta.decimals;

  // Format mantissa to significant digits cleanly without scientific overflow
  const mantissaStr = absM.toPrecision(12).replace(/\.?0+$/, '');
  const dotIdx = mantissaStr.indexOf('.');
  const digits = dotIdx >= 0 ? mantissaStr.slice(0, dotIdx) + mantissaStr.slice(dotIdx + 1) : mantissaStr;
  const fracLen = dotIdx >= 0 ? mantissaStr.length - dotIdx - 1 : 0;
  const shift = exp - fracLen;

  let result: bigint;
  if (shift >= 0) {
    result = BigInt(digits) * (10n ** BigInt(shift));
  } else {
    const cut = -shift;
    if (cut >= digits.length + 1) return 0n;
    const divisor = 10n ** BigInt(cut);
    const num = BigInt(digits);
    const quotient = num / divisor;
    const remainder = num % divisor;
    const half = divisor / 2n;
    result = remainder > half || (remainder === half && (quotient & 1n) === 1n)
      ? quotient + 1n
      : quotient;
  }
  return negative ? -result : result;
}

/**
 * One-way display adapter for legacy charts/formatters that expect BigNum.
 * Never feed the returned BigNum back into authoritative ledger postings.
 */
export function minorUnitsToBigNumDisplay(
  amountMinor: MinorUnits,
  currencyCode: CurrencyCode = 'USD'
): BigNum {
  if (amountMinor === 0n) return { m: 0, e: 0 };
  const meta = CURRENCY_METADATA[currencyCode];
  const negative = amountMinor < 0n;
  const absStr = (negative ? -amountMinor : amountMinor).toString(10);
  const sigDigits = absStr.slice(0, 15);
  const mantissa = Number(sigDigits) / Math.pow(10, sigDigits.length - 1);
  const exp = absStr.length - 1 - meta.decimals;
  return fromString(`${negative ? '-' : ''}${mantissa}e${exp}`);
}

/** Formats exact BigInt minor units into a readable currency string. */
export function formatMinorUnits(
  amountMinor: MinorUnits,
  currencyCode: CurrencyCode = 'USD',
  options?: { compact?: boolean; includeCode?: boolean }
): string {
  const meta = CURRENCY_METADATA[currencyCode];
  const negative = amountMinor < 0n;
  const absVal = negative ? -amountMinor : amountMinor;
  const sign = negative ? '-' : '';
  const suffix = options?.includeCode ? ` ${meta.code}` : '';

  if (options?.compact && absVal >= meta.minorScale * 1_000n) {
    const bn = minorUnitsToBigNumDisplay(absVal, currencyCode);
    const tiers: ReadonlyArray<{ exp: number; abbr: string }> = [
      { exp: 63, abbr: 'Vg' },
      { exp: 60, abbr: 'Nod' },
      { exp: 57, abbr: 'Ocd' },
      { exp: 54, abbr: 'Spd' },
      { exp: 51, abbr: 'Sxd' },
      { exp: 48, abbr: 'Qid' },
      { exp: 45, abbr: 'Qad' },
      { exp: 42, abbr: 'Td' },
      { exp: 39, abbr: 'Dd' },
      { exp: 36, abbr: 'Ud' },
      { exp: 33, abbr: 'Dc' },
      { exp: 30, abbr: 'No' },
      { exp: 27, abbr: 'Oc' },
      { exp: 24, abbr: 'Sp' },
      { exp: 21, abbr: 'Sx' },
      { exp: 18, abbr: 'Qi' },
      { exp: 15, abbr: 'Qa' },
      { exp: 12, abbr: 'T' },
      { exp: 9, abbr: 'B' },
      { exp: 6, abbr: 'M' },
      { exp: 3, abbr: 'K' },
    ];
    for (const tier of tiers) {
      if (bn.e >= tier.exp) {
        const scaled = bn.m * Math.pow(10, bn.e - tier.exp);
        if (bn.e > 65) {
          return `${sign}${meta.symbol}${bn.m.toFixed(2)}e${bn.e}${suffix}`;
        }
        return `${sign}${meta.symbol}${scaled.toFixed(scaled >= 100 ? 1 : 2)}${tier.abbr}${suffix}`;
      }
    }
  }

  if (meta.decimals === 0) {
    const grouped = absVal.toString(10).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${sign}${meta.symbol}${grouped}${suffix}`;
  }

  const whole = absVal / meta.minorScale;
  const frac = (absVal % meta.minorScale).toString(10).padStart(meta.decimals, '0');
  const grouped = whole.toString(10).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${meta.symbol}${grouped}.${frac}${suffix}`;
}

export function addMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a + b;
}

export function subMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a - b;
}

export function maxMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a >= b ? a : b;
}

export function minMinor(a: MinorUnits, b: MinorUnits): MinorUnits {
  return a <= b ? a : b;
}

export function cmpMinor(a: MinorUnits, b: MinorUnits): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Exact integer basis-points multiplication: round half-up for positive amounts. */
export function applyBps(amountMinor: MinorUnits, bps: bigint): MinorUnits {
  if (amountMinor === 0n || bps === 0n) return 0n;
  const negative = (amountMinor < 0n) !== (bps < 0n);
  const absNum = (amountMinor < 0n ? -amountMinor : amountMinor) * (bps < 0n ? -bps : bps);
  const quotient = absNum / BPS_DENOMINATOR;
  const remainder = absNum % BPS_DENOMINATOR;
  const rounded = remainder * 2n >= BPS_DENOMINATOR ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}

/**
 * Exact BigInt FX conversion using scaled rate (FX_RATE_SCALE = 1_000_000n)
 * and explicit spreadBps deducted transparently.
 */
export function convertCurrencyMinorUnits(params: {
  sourceAmountMinor: MinorUnits;
  sourceCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  rateScaled: bigint; // Target major units per 1 source major unit * FX_RATE_SCALE
  spreadBps: bigint;
}): { grossTargetMinor: MinorUnits; spreadTargetMinor: MinorUnits; netTargetMinor: MinorUnits } {
  if (params.sourceAmountMinor <= 0n || params.rateScaled <= 0n) {
    return { grossTargetMinor: 0n, spreadTargetMinor: 0n, netTargetMinor: 0n };
  }
  const srcMeta = CURRENCY_METADATA[params.sourceCurrency];
  const tgtMeta = CURRENCY_METADATA[params.targetCurrency];
  const clampedSpread = params.spreadBps < 0n ? 0n : params.spreadBps > 5_000n ? 5_000n : params.spreadBps;

  // targetMinor = sourceMinor * tgtMinorScale * rateScaled / (srcMinorScale * FX_RATE_SCALE)
  const numerator = params.sourceAmountMinor * tgtMeta.minorScale * params.rateScaled;
  const denominator = srcMeta.minorScale * FX_RATE_SCALE;
  const grossTargetMinor = numerator / denominator;
  const spreadTargetMinor = applyBps(grossTargetMinor, clampedSpread);
  const netTargetMinor = maxMinor(0n, grossTargetMinor - spreadTargetMinor);
  return { grossTargetMinor, spreadTargetMinor, netTargetMinor };
}

/** Safe utility for legacy numeric fields in Economy Engine input only. */
export function numberToMinorUnitsSafe(amount: number, currencyCode: CurrencyCode = 'USD'): MinorUnits {
  if (!Number.isFinite(amount) || amount === 0) return 0n;
  const meta = CURRENCY_METADATA[currencyCode];
  return BigInt(Math.round(amount * Number(meta.minorScale)));
}

/** Display-only conversion when a legacy UI helper expects a clamped number. */
export function minorUnitsToNumberDisplay(amountMinor: MinorUnits, currencyCode: CurrencyCode = 'USD'): number {
  return toNumberClamped(minorUnitsToBigNumDisplay(amountMinor, currencyCode));
}
