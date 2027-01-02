/**
 * BEYOND VIGINTILLION — Numeric Precision Engine
 * Supports arbitrary-magnitude decimal arithmetic well past 10^63 (Vigintillion),
 * 10^100 (Googol), and 10^1000+ using normalized base-10 mantissa/exponent representation.
 *
 * Invariant:
 * - Zero is strictly { m: 0, e: 0 }.
 * - Non-zero values satisfy 1 <= |m| < 10 and finite integer e.
 */

export interface BigNum {
  readonly m: number;
  readonly e: number;
}

export interface SerializedBigNum {
  m: number;
  e: number;
}

export type NumberFormatMode = 'standard' | 'scientific' | 'engineering';

export interface FormatOptions {
  compact?: boolean;
  decimals?: number;
  currencySymbol?: string;
  keepTrailingZeros?: boolean;
}

export const MAX_EXPONENT = 1e12;
export const ZERO: BigNum = Object.freeze({ m: 0, e: 0 });
export const ONE: BigNum = Object.freeze({ m: 1, e: 0 });

/**
 * Short-scale suffixes ordered by power of 1000 (index * 3 = exponent).
 * Covers Thousand (10^3) through Vigintillion (10^63) and beyond.
 */
export const SHORT_SCALE_SUFFIXES: ReadonlyArray<{ exp: number; abbr: string; name: string }> = [
  { exp: 0, abbr: '', name: '' },
  { exp: 3, abbr: 'K', name: 'Thousand' },
  { exp: 6, abbr: 'M', name: 'Million' },
  { exp: 9, abbr: 'B', name: 'Billion' },
  { exp: 12, abbr: 'T', name: 'Trillion' },
  { exp: 15, abbr: 'Qa', name: 'Quadrillion' },
  { exp: 18, abbr: 'Qi', name: 'Quintillion' },
  { exp: 21, abbr: 'Sx', name: 'Sextillion' },
  { exp: 24, abbr: 'Sp', name: 'Septillion' },
  { exp: 27, abbr: 'Oc', name: 'Octillion' },
  { exp: 30, abbr: 'No', name: 'Nonillion' },
  { exp: 33, abbr: 'Dc', name: 'Decillion' },
  { exp: 36, abbr: 'Ud', name: 'Undecillion' },
  { exp: 39, abbr: 'Dd', name: 'Duodecillion' },
  { exp: 42, abbr: 'Td', name: 'Tredecillion' },
  { exp: 45, abbr: 'Qad', name: 'Quattuordecillion' },
  { exp: 48, abbr: 'Qid', name: 'Quindecillion' },
  { exp: 51, abbr: 'Sxd', name: 'Sexdecillion' },
  { exp: 54, abbr: 'Spd', name: 'Septendecillion' },
  { exp: 57, abbr: 'Ocd', name: 'Octodecillion' },
  { exp: 60, abbr: 'Nod', name: 'Novemdecillion' },
  { exp: 63, abbr: 'Vg', name: 'Vigintillion' },
];

export function normalize(m: number, e: number): BigNum {
  if (!Number.isFinite(m) || !Number.isFinite(e) || m === 0) {
    return ZERO;
  }
  const sign = m < 0 ? -1 : 1;
  const absM = Math.abs(m);
  const shift = Math.floor(Math.log10(absM));
  let newE = Math.trunc(e) + shift;
  let newM = absM / Math.pow(10, shift);

  // Guard floating-point rounding hitting 10.0 or < 1.0
  if (newM >= 10) {
    newM /= 10;
    newE += 1;
  } else if (newM < 1) {
    newM *= 10;
    newE -= 1;
  }

  // Handle extreme exponent clamping deterministically
  if (newE > MAX_EXPONENT) {
    return { m: sign * 9.999999999, e: MAX_EXPONENT };
  }
  if (newE < -MAX_EXPONENT) {
    return ZERO;
  }

  // Guard sub-epsilon float residuals
  if (Math.abs(newM) < 1e-12) {
    return ZERO;
  }

  return { m: sign * newM, e: newE };
}

export function fromNumber(n: number): BigNum {
  if (!Number.isFinite(n) || n === 0) return ZERO;
  return normalize(n, 0);
}

export function fromParts(mantissa: number, exponent: number): BigNum {
  return normalize(mantissa, exponent);
}

export function pow10(exponent: number): BigNum {
  if (!Number.isFinite(exponent)) return ZERO;
  const floorE = Math.floor(exponent);
  const frac = exponent - floorE;
  return normalize(Math.pow(10, frac), floorE);
}

export function fromString(input: string): BigNum {
  const trimmed = input.trim();
  if (!trimmed) return ZERO;
  const match = trimmed.match(/^([+-]?\d+(?:\.\d+)?)(?:[eE]([+-]?\d+))?$/);
  if (!match) return ZERO;
  const mantissa = Number(match[1]);
  const exp = match[2] ? Number(match[2]) : 0;
  if (!Number.isFinite(mantissa) || !Number.isFinite(exp)) return ZERO;
  return normalize(mantissa, exp);
}

export function isValidBN(val: unknown): val is BigNum {
  if (typeof val !== 'object' || val === null) return false;
  const v = val as Record<string, unknown>;
  return (
    typeof v.m === 'number' &&
    typeof v.e === 'number' &&
    Number.isFinite(v.m) &&
    Number.isFinite(v.e) &&
    Math.abs(v.e) <= MAX_EXPONENT
  );
}

export function isZero(a: BigNum): boolean {
  return a.m === 0;
}

export function isNegative(a: BigNum): boolean {
  return a.m < 0;
}

export function abs(a: BigNum): BigNum {
  return a.m < 0 ? { m: -a.m, e: a.e } : a;
}

export function neg(a: BigNum): BigNum {
  return a.m === 0 ? ZERO : { m: -a.m, e: a.e };
}

export function cmp(a: BigNum, b: BigNum): -1 | 0 | 1 {
  const aZero = a.m === 0;
  const bZero = b.m === 0;
  if (aZero && bZero) return 0;
  if (aZero) return b.m > 0 ? -1 : 1;
  if (bZero) return a.m > 0 ? 1 : -1;

  const aNeg = a.m < 0;
  const bNeg = b.m < 0;
  if (aNeg && !bNeg) return -1;
  if (!aNeg && bNeg) return 1;

  const signMul = aNeg ? -1 : 1;
  if (a.e !== b.e) {
    return a.e > b.e ? (1 * signMul as 1 | -1) : (-1 * signMul as 1 | -1);
  }
  const diff = Math.abs(a.m) - Math.abs(b.m);
  if (Math.abs(diff) < 1e-11) return 0;
  return diff > 0 ? (1 * signMul as 1 | -1) : (-1 * signMul as 1 | -1);
}

export const eq = (a: BigNum, b: BigNum) => cmp(a, b) === 0;
export const gt = (a: BigNum, b: BigNum) => cmp(a, b) === 1;
export const gte = (a: BigNum, b: BigNum) => cmp(a, b) >= 0;
export const lt = (a: BigNum, b: BigNum) => cmp(a, b) === -1;
export const lte = (a: BigNum, b: BigNum) => cmp(a, b) <= 0;

export const max = (a: BigNum, b: BigNum): BigNum => (gte(a, b) ? a : b);
export const min = (a: BigNum, b: BigNum): BigNum => (lte(a, b) ? a : b);

export function add(a: BigNum, b: BigNum): BigNum {
  if (a.m === 0) return b;
  if (b.m === 0) return a;

  const diff = a.e - b.e;
  if (diff > 15) return a;
  if (diff < -15) return b;

  if (diff >= 0) {
    return normalize(a.m + b.m * Math.pow(10, -diff), a.e);
  }
  return normalize(b.m + a.m * Math.pow(10, diff), b.e);
}

export function sub(a: BigNum, b: BigNum): BigNum {
  if (b.m === 0) return a;
  return add(a, neg(b));
}

export function subFloorZero(a: BigNum, b: BigNum): BigNum {
  const res = sub(a, b);
  return res.m < 0 ? ZERO : res;
}

export function mul(a: BigNum, b: BigNum): BigNum {
  if (a.m === 0 || b.m === 0) return ZERO;
  return normalize(a.m * b.m, a.e + b.e);
}

export function mulScalar(a: BigNum, scalar: number): BigNum {
  if (a.m === 0 || scalar === 0 || !Number.isFinite(scalar)) return ZERO;
  return mul(a, fromNumber(scalar));
}

export function div(a: BigNum, b: BigNum): BigNum {
  if (b.m === 0) {
    throw new Error('Division by zero in Numeric Engine');
  }
  if (a.m === 0) return ZERO;
  return normalize(a.m / b.m, a.e - b.e);
}

export function divScalar(a: BigNum, scalar: number): BigNum {
  if (scalar === 0 || !Number.isFinite(scalar)) {
    throw new Error('Division by zero or invalid scalar in Numeric Engine');
  }
  return div(a, fromNumber(scalar));
}

export function log10(a: BigNum): number {
  if (a.m <= 0) return -Infinity;
  return a.e + Math.log10(a.m);
}

export function pow(a: BigNum, exponent: number): BigNum {
  if (!Number.isFinite(exponent)) return ZERO;
  if (exponent === 0) return ONE;
  if (a.m === 0) return ZERO;
  if (a.m < 0) {
    // Only handle integer exponents for negative base
    const intExp = Math.trunc(exponent);
    const mag = pow10(log10(abs(a)) * intExp);
    return intExp % 2 === 0 ? mag : neg(mag);
  }
  return pow10(log10(a) * exponent);
}

export function sqrt(a: BigNum): BigNum {
  if (a.m <= 0) return ZERO;
  return pow10(log10(a) * 0.5);
}

export function floor(a: BigNum): BigNum {
  if (a.m === 0) return ZERO;
  if (a.e >= 15) return a;
  if (a.e < 0) return a.m < 0 ? fromNumber(-1) : ZERO;
  const val = a.m * Math.pow(10, a.e);
  return fromNumber(Math.floor(val));
}

export function toNumberClamped(a: BigNum): number {
  if (a.m === 0) return 0;
  if (a.e > 308) return a.m > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
  if (a.e < -308) return 0;
  const value = a.m * Math.pow(10, a.e);
  if (Number.isFinite(value)) return value;
  return a.m > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
}

export function serializeBN(a: BigNum): SerializedBigNum {
  const safe = isValidBN(a) ? normalize(a.m, a.e) : ZERO;
  return { m: Number(safe.m.toPrecision(12)), e: Math.trunc(safe.e) };
}

export function deserializeBN(raw: unknown, fallback: BigNum = ZERO): BigNum {
  if (typeof raw === 'number') return fromNumber(raw);
  if (typeof raw === 'string') return fromString(raw);
  if (isValidBN(raw)) return normalize(raw.m, raw.e);
  return fallback;
}

/**
 * Computes exact ratio progress in [0, 1] on either linear (for small ranges)
 * or logarithmic scale (for huge milestone jumps like 1 -> 1e63).
 */
export function progressRatio(current: BigNum, target: BigNum, useLogScale = false): number {
  if (lte(target, ZERO)) return 1;
  if (lte(current, ZERO)) return 0;
  if (gte(current, target)) return 1;

  if (useLogScale || target.e - current.e > 3) {
    const curLog = Math.max(0, log10(current));
    const tgtLog = Math.max(1e-9, log10(target));
    return Math.max(0, Math.min(1, curLog / tgtLog));
  }
  const ratio = toNumberClamped(div(current, target));
  return Math.max(0, Math.min(1, ratio));
}

/**
 * Geometric series sum for buying `qty` items starting at `baseCost * growth^owned`.
 */
export function geometricSeriesCost(
  baseCost: BigNum,
  growth: number,
  owned: number,
  qty: number
): BigNum {
  if (qty <= 0) return ZERO;
  const firstCost = mul(baseCost, pow(fromNumber(growth), owned));
  if (qty === 1 || Math.abs(growth - 1) < 1e-9) {
    return mulScalar(firstCost, qty);
  }
  // firstCost * (growth^qty - 1) / (growth - 1)
  const gPow = pow(fromNumber(growth), qty);
  const numerator = sub(gPow, ONE);
  const factor = div(numerator, fromNumber(growth - 1));
  return mul(firstCost, factor);
}

/**
 * Deterministic maximum quantity affordable given cash, baseCost, growth, and current count.
 */
export function maxAffordableGeometric(
  cash: BigNum,
  baseCost: BigNum,
  growth: number,
  owned: number,
  cap = 1000
): number {
  if (lt(cash, ZERO) || lte(baseCost, ZERO)) return 0;
  const firstCost = mul(baseCost, pow(fromNumber(growth), owned));
  if (lt(cash, firstCost)) return 0;

  // Solve floor(log_growth(cash * (growth - 1) / firstCost + 1))
  const r = add(mul(div(cash, firstCost), fromNumber(growth - 1)), ONE);
  const rawN = Math.floor(log10(r) / Math.log10(growth));
  let n = Math.max(1, Math.min(cap, Number.isFinite(rawN) ? rawN : 1));

  // Verify exact boundary due to float precision
  while (n > 0 && gt(geometricSeriesCost(baseCost, growth, owned, n), cash)) {
    n -= 1;
  }
  while (n < cap && lte(geometricSeriesCost(baseCost, growth, owned, n + 1), cash)) {
    n += 1;
  }
  return n;
}

/**
 * Formats any BigNum into Standard (short-scale), Scientific, or Engineering notation.
 * Cleanly transitions to scientific notation beyond Vigintillion (10^65) and marks Googol (10^100).
 */
export function formatBN(
  value: BigNum,
  mode: NumberFormatMode = 'standard',
  options: FormatOptions = {}
): string {
  const { compact = true, decimals = 2, currencySymbol = '', keepTrailingZeros = false } = options;
  if (!isValidBN(value) || value.m === 0) {
    return keepTrailingZeros ? `${currencySymbol}${(0).toFixed(decimals)}` : `${currencySymbol}0`;
  }

  const sign = value.m < 0 ? '-' : '';
  const absVal = abs(value);
  const prefix = `${sign}${currencySymbol}`;

  if (mode === 'scientific') {
    if (absVal.e < 3) {
      const n = toNumberClamped(absVal);
      if (Number.isInteger(n) || Math.abs(n - Math.round(n)) < 1e-6) {
        const rounded = Math.round(n);
        if (rounded >= 1000) {
          return `${prefix}${(1).toFixed(decimals)}e3`;
        }
        return `${prefix}${rounded.toLocaleString('en-US')}`;
      }
      if (Number(n.toFixed(decimals)) >= 1000) {
        return `${prefix}${(1).toFixed(decimals)}e3`;
      }
      return `${prefix}${n.toFixed(decimals)}`;
    }
    let m = absVal.m;
    let e = absVal.e;
    if (Number(m.toFixed(decimals)) >= 10) {
      m /= 10;
      e += 1;
    }
    return `${prefix}${m.toFixed(decimals)}e${e}`;
  }

  if (mode === 'engineering') {
    if (absVal.e < 3) {
      const n = toNumberClamped(absVal);
      if (Number.isInteger(n) || Math.abs(n - Math.round(n)) < 1e-6) {
        const rounded = Math.round(n);
        if (rounded >= 1000) {
          return `${prefix}${(1).toFixed(decimals)}e3`;
        }
        return `${prefix}${rounded.toLocaleString('en-US')}`;
      }
      if (Number(n.toFixed(decimals)) >= 1000) {
        return `${prefix}${(1).toFixed(decimals)}e3`;
      }
      return `${prefix}${n.toFixed(decimals)}`;
    }
    let engExp = Math.floor(absVal.e / 3) * 3;
    const rem = absVal.e - engExp;
    let scaledM = absVal.m * Math.pow(10, rem);
    let dec = rem === 0 ? decimals : Math.max(0, decimals - 1);
    if (Number(scaledM.toFixed(dec)) >= 1000) {
      scaledM /= 1000;
      engExp += 3;
      dec = decimals;
    }
    return `${prefix}${scaledM.toFixed(dec)}e${engExp}`;
  }

  // Standard short-scale notation
  if (absVal.e < 3) {
    const n = toNumberClamped(absVal);
    if (!keepTrailingZeros && Math.abs(n - Math.round(n)) < 1e-6) {
      const rounded = Math.round(n);
      if (rounded >= 1000) {
        return compact ? `${prefix}${(1).toFixed(2)}K` : `${prefix}1,000`;
      }
      return `${prefix}${rounded.toLocaleString('en-US')}`;
    }
    const subDec = keepTrailingZeros ? decimals : n < 990 ? Math.min(2, decimals) : 1;
    if (Number(n.toFixed(subDec)) >= 1000) {
      return compact ? `${prefix}${(1).toFixed(2)}K` : `${prefix}1,000`;
    }
    return `${prefix}${n.toFixed(subDec)}`;
  }

  if (absVal.e < 6 && !compact) {
    const n = Math.round(toNumberClamped(absVal));
    return `${prefix}${n.toLocaleString('en-US')}`;
  }

  // Beyond Vigintillion (10^65+): scientific notation keeps readability exact
  if (absVal.e >= 66) {
    let m = absVal.m;
    let e = absVal.e;
    if (Number(m.toFixed(decimals)) >= 10) {
      m /= 10;
      e += 1;
    }
    return `${prefix}${m.toFixed(decimals)}e${e}`;
  }

  let tierIdx = Math.floor(absVal.e / 3);
  let tier = SHORT_SCALE_SUFFIXES[tierIdx];
  if (!tier) {
    let m = absVal.m;
    let e = absVal.e;
    if (Number(m.toFixed(decimals)) >= 10) {
      m /= 10;
      e += 1;
    }
    return `${prefix}${m.toFixed(decimals)}e${e}`;
  }

  const rem = absVal.e - tier.exp;
  let scaled = absVal.m * Math.pow(10, rem);
  let dec = compact ? (scaled >= 100 ? 1 : 2) : 2;
  if (Number(scaled.toFixed(dec)) >= 1000) {
    tierIdx += 1;
    const nextTier = SHORT_SCALE_SUFFIXES[tierIdx];
    if (!nextTier || nextTier.exp >= 66) {
      return `${prefix}${(scaled / 1000).toFixed(decimals)}e${tier.exp + 3}`;
    }
    tier = nextTier;
    scaled /= 1000;
    dec = compact ? (scaled >= 100 ? 1 : 2) : 2;
  }
  return `${prefix}${scaled.toFixed(dec)}${tier.abbr}`;
}

/**
 * Returns the full human scale label (e.g. "Million", "Vigintillion", "Googol").
 */
export function getScaleName(value: BigNum): string {
  const absVal = abs(value);
  if (absVal.m === 0 || absVal.e < 3) return 'Units';
  if (absVal.e >= 100 && absVal.e < 103) return 'Googol';
  if (absVal.e >= 103) return `10^${absVal.e} Era`;
  const idx = Math.floor(absVal.e / 3);
  return SHORT_SCALE_SUFFIXES[idx]?.name ?? `10^${absVal.e}`;
}
