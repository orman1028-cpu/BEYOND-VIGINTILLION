import { gt, toNumberClamped, ZERO, formatBN, type BigNum } from '../engine/bigNum';
import type { CurrencyDisplay, GameSettings } from '../engine/types';

export function getCurrencySymbol(display: CurrencyDisplay): string {
  switch (display) {
    case 'USD':
      return '$';
    case 'CRD':
      return '₵';
    case 'GLD':
      return 'Au ';
  }
}

export function formatMoney(
  value: BigNum,
  settings: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>,
  decimals = 2
): string {
  return formatBN(value, settings.numberFormat, {
    compact: settings.compactNumbers,
    decimals,
    currencySymbol: getCurrencySymbol(settings.currencyDisplay),
  });
}

/**
 * Formats acquisition shortfalls with full dollar granularity under 1M so live cash
 * inflows visibly reduce "Short $234,274" every second instead of appearing frozen at "$234.3K".
 */
export function formatShortfall(
  value: BigNum,
  settings: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>
): string {
  if (settings.numberFormat === 'standard' && value.e < 6) {
    return formatBN(value, settings.numberFormat, {
      compact: false,
      decimals: 0,
      currencySymbol: getCurrencySymbol(settings.currencyDisplay),
    });
  }
  return formatMoney(value, settings, 2);
}

/** Returns compact time-to-afford ETA (e.g., "~14m", "~2h 18m") when cashFlowPerSec > 0. */
export function formatShortfallEta(shortfall: BigNum, cashFlowPerSec: BigNum): string | null {
  if (!gt(shortfall, ZERO) || !gt(cashFlowPerSec, ZERO)) return null;
  const s = toNumberClamped(shortfall);
  const r = toNumberClamped(cashFlowPerSec);
  if (!Number.isFinite(s) || !Number.isFinite(r) || r <= 0) return null;
  const secs = Math.ceil(s / r);
  if (!Number.isFinite(secs) || secs <= 0 || secs > 365 * 86_400) return null;
  if (secs < 60) return `~${secs}s`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `~${mins}m ${secs % 60}s`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `~${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `~${days}d ${hrs % 24}h`;
}

/** Formats fixed-USD personal income and balances without applying the game's CRD/GLD display preference. */
export function formatUsd(
  value: BigNum,
  settings: Pick<GameSettings, 'numberFormat' | 'compactNumbers'>,
  decimals = 2
): string {
  return formatBN(value, settings.numberFormat, {
    compact: settings.compactNumbers,
    decimals,
    currencySymbol: '$',
  });
}

export function formatMoneyAligned(
  value: BigNum,
  settings: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>,
  decimals = 2
): string {
  return formatBN(value, settings.numberFormat, {
    compact: settings.compactNumbers,
    decimals,
    currencySymbol: getCurrencySymbol(settings.currencyDisplay),
    keepTrailingZeros: true,
  });
}

export function formatCount(
  value: BigNum,
  settings: Pick<GameSettings, 'numberFormat' | 'compactNumbers'>,
  decimals = 2
): string {
  return formatBN(value, settings.numberFormat, {
    compact: settings.compactNumbers,
    decimals,
    currencySymbol: '',
  });
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
