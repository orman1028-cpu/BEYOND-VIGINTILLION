/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * BV Monetary Authority — Layer 2 Policy & Dynamic Pricing Engine.
 *
 * All fees, yields, spreads, ATM charges, interbank clearing schedules, and FX rates
 * are derived deterministically from Economy Engine macro signals using BigInt minor
 * units and basis points (10_000n = 100%). No UI component may hardcode financial rates.
 */

import {
  BPE_INSTITUTIONS,
  type BpeAtmNetworkId,
  type BpeInstitutionId,
  type BpeInterbankRailId,
} from './bpeCatalog';
import {
  applyBps,
  FX_RATE_SCALE,
  maxMinor,
  type CurrencyCode,
  type MinorUnits,
} from './money';

export interface MacroEconomySignal {
  /** World price index in basis points (10_000n = 1.00x baseline). */
  inflationIndexBps: bigint;
  /** Central policy reference annual rate in basis points (e.g. 425n = 4.25% APR). */
  policyRateBps: bigint;
  /** Player active sector count or empire scale tier (0..15+). */
  activeSectors: number;
  /** Optional reputation score (0..100). */
  playerReputationScore?: number;
  /** Whether the player owns at least one operating enterprise. */
  hasCompanyOwnership: boolean;
}

export interface InstitutionPolicy {
  institutionId: BpeInstitutionId;
  openingFeeMinor: MinorUnits;
  monthlyMaintenanceFeeMinor: MinorUnits;
  internalTransferFeeMinor: MinorUnits;
  savingsAnnualYieldBps: bigint;
  maximumSingleTransferMinor: MinorUnits;
  maximumDailyTransferMinor: MinorUnits;
  onUsAtmWithdrawalFeeMinor: MinorUnits;
  sharedAtmWithdrawalFeeMinor: MinorUnits;
  walletCashbackBps: bigint;
  walletCashbackPeriodCapMinor: MinorUnits;
}

export interface RailPolicy {
  railId: BpeInterbankRailId;
  displayName: string;
  baseFeeMinor: MinorUnits;
  settlementDelayMs: number;
  maximumSingleTransferMinor: MinorUnits;
  maximumDailyTransferMinor: MinorUnits;
}

export interface FxCorridorPolicy {
  pair: `${CurrencyCode}/${CurrencyCode}`;
  baseCurrency: CurrencyCode;
  quoteCurrency: CurrencyCode;
  /** Quote major units per 1 base major unit, scaled by FX_RATE_SCALE (1_000_000n). */
  rateScaled: bigint;
  spreadBps: bigint;
}

export interface MonetaryPolicySnapshot {
  policyVersion: number;
  inflationIndexBps: bigint;
  policyRateBps: bigint;
  economicScaleBps: bigint;
  institutions: Record<BpeInstitutionId, InstitutionPolicy>;
  rails: Record<BpeInterbankRailId, RailPolicy>;
  fxCorridors: Record<CurrencyCode, FxCorridorPolicy>;
  atmNetworkFeesMinor: Record<BpeAtmNetworkId, MinorUnits>;
}

const BASE_SINGLE_TRANSFER_USD_MINOR = 1_000_000n; // $10,000.00
const BASE_DAILY_TRANSFER_USD_MINOR = 2_500_000n; // $25,000.00
const BASE_MONTHLY_ADMIN_USD_MINOR = 250n; // $2.50
const BASE_SHARED_ATM_FEE_USD_MINOR = 50n; // $0.50
const BASE_INSTANT_RAIL_FEE_USD_MINOR = 25n; // $0.25
const BASE_BATCH_RAIL_FEE_USD_MINOR = 10n; // $0.10
const BASE_PROMO_CAP_USD_MINOR = 2_500n; // $25.00 period cap

/** Base reference FX rates scaled by FX_RATE_SCALE (1_000_000n) per 1 USD */
const BASE_USD_FX_SCALED: Readonly<Record<CurrencyCode, { rate: bigint; spreadBps: bigint }>> = {
  USD: { rate: 1_000_000n, spreadBps: 0n },
  EUR: { rate: 920_000n, spreadBps: 65n },
  SGD: { rate: 1_340_000n, spreadBps: 55n },
  JPY: { rate: 152_000_000n, spreadBps: 85n },
};

export function deriveMonetaryPolicy(signal: MacroEconomySignal): MonetaryPolicySnapshot {
  const inflationIndexBps = signal.inflationIndexBps >= 5_000n ? signal.inflationIndexBps : 10_000n;
  const policyRateBps = signal.policyRateBps >= 50n && signal.policyRateBps <= 2_500n
    ? signal.policyRateBps
    : 425n;
  const sectors = Math.max(0, Math.floor(signal.activeSectors));
  const reputation = Math.max(0, Math.min(100, Math.floor(signal.playerReputationScore ?? 70)));

  // Economic scale multiplier grows deterministically with company ownership & sectors
  const sectorScaleBps = BigInt(sectors) * 5_000n;
  const ownershipBonusBps = signal.hasCompanyOwnership ? 25_000n : 0n;
  const economicScaleBps = 10_000n + sectorScaleBps + ownershipBonusBps;

  // Reputation gives up to +50% limit headroom and -20% fee discount at 100 rep
  const reputationLimitBps = 8_000n + BigInt(reputation) * 70n;

  const scaleAmount = (baseMinor: MinorUnits, multBps: bigint = 10_000n): MinorUnits =>
    maxMinor(0n, applyBps(applyBps(baseMinor, inflationIndexBps), multBps));

  const institutions = {} as Record<BpeInstitutionId, InstitutionPolicy>;
  for (const inst of BPE_INSTITUTIONS) {
    const singleLimit = applyBps(
      applyBps(applyBps(BASE_SINGLE_TRANSFER_USD_MINOR, inst.limitMultiplierBps), reputationLimitBps),
      economicScaleBps
    );
    const dailyLimit = applyBps(
      applyBps(applyBps(BASE_DAILY_TRANSFER_USD_MINOR, inst.limitMultiplierBps), reputationLimitBps),
      economicScaleBps
    );
    const yieldBps = inst.isBank ? applyBps(policyRateBps, inst.yieldSpreadBps) : 0n;

    institutions[inst.id] = {
      institutionId: inst.id,
      openingFeeMinor: 0n,
      monthlyMaintenanceFeeMinor: inst.isBank
        ? scaleAmount(BASE_MONTHLY_ADMIN_USD_MINOR, inst.feeMultiplierBps)
        : 0n,
      internalTransferFeeMinor: 0n,
      savingsAnnualYieldBps: yieldBps,
      maximumSingleTransferMinor: maxMinor(100_000n, singleLimit),
      maximumDailyTransferMinor: maxMinor(250_000n, dailyLimit),
      onUsAtmWithdrawalFeeMinor: 0n,
      sharedAtmWithdrawalFeeMinor: scaleAmount(BASE_SHARED_ATM_FEE_USD_MINOR, inst.feeMultiplierBps),
      walletCashbackBps: inst.id === 'bv-wallet' ? 50n : 0n, // 0.50% promo cashback funded by RESERVE.PROMO_POOL
      walletCashbackPeriodCapMinor: inst.id === 'bv-wallet' ? scaleAmount(BASE_PROMO_CAP_USD_MINOR, 10_000n) : 0n,
    };
  }

  const rails: Record<BpeInterbankRailId, RailPolicy> = {
    BV_INSTANT: {
      railId: 'BV_INSTANT',
      displayName: 'BV Instant Rail',
      baseFeeMinor: scaleAmount(BASE_INSTANT_RAIL_FEE_USD_MINOR, 10_000n),
      settlementDelayMs: 0,
      maximumSingleTransferMinor: maxMinor(BASE_SINGLE_TRANSFER_USD_MINOR, applyBps(BASE_SINGLE_TRANSFER_USD_MINOR, economicScaleBps)),
      maximumDailyTransferMinor: maxMinor(BASE_DAILY_TRANSFER_USD_MINOR, applyBps(BASE_DAILY_TRANSFER_USD_MINOR, economicScaleBps)),
    },
    BV_BATCH: {
      railId: 'BV_BATCH',
      displayName: 'BV Batch Clearing',
      baseFeeMinor: scaleAmount(BASE_BATCH_RAIL_FEE_USD_MINOR, 10_000n),
      settlementDelayMs: 86_400_000,
      maximumSingleTransferMinor: maxMinor(BASE_SINGLE_TRANSFER_USD_MINOR, applyBps(BASE_SINGLE_TRANSFER_USD_MINOR * 2n, economicScaleBps)),
      maximumDailyTransferMinor: maxMinor(BASE_DAILY_TRANSFER_USD_MINOR, applyBps(BASE_DAILY_TRANSFER_USD_MINOR * 2n, economicScaleBps)),
    },
  };

  // Gentle deterministic drift derived from policy rate differential vs 425 bps baseline
  const rateDelta = policyRateBps - 425n;
  const fxCorridors = {} as Record<CurrencyCode, FxCorridorPolicy>;
  (Object.keys(BASE_USD_FX_SCALED) as CurrencyCode[]).forEach((code) => {
    const base = BASE_USD_FX_SCALED[code];
    const adjBps = code === 'USD' ? 0n : rateDelta * 4n;
    const adjustedRate = code === 'USD'
      ? FX_RATE_SCALE
      : maxMinor(1n, base.rate + applyBps(base.rate, adjBps));
    fxCorridors[code] = {
      pair: `USD/${code}`,
      baseCurrency: 'USD',
      quoteCurrency: code,
      rateScaled: adjustedRate,
      spreadBps: base.spreadBps,
    };
  });

  return {
    policyVersion: 1,
    inflationIndexBps,
    policyRateBps,
    economicScaleBps,
    institutions,
    rails,
    fxCorridors,
    atmNetworkFeesMinor: {
      BV_ON_US: 0n,
      BV_LINK: scaleAmount(BASE_SHARED_ATM_FEE_USD_MINOR, 10_000n),
    },
  };
}

export function buildMacroSignalFromGame(params: {
  activeSectorCount: number;
  hasCompanyOwnership: boolean;
  inflationRate?: number;
  baseRatePct?: number;
  reputationScore?: number;
}): MacroEconomySignal {
  const infPct = Number.isFinite(params.inflationRate) ? params.inflationRate! : 0;
  const ratePct = Number.isFinite(params.baseRatePct) ? params.baseRatePct! : 4.25;
  return {
    inflationIndexBps: BigInt(Math.max(5_000, Math.round((1 + infPct) * 10_000))),
    policyRateBps: BigInt(Math.max(50, Math.min(2_500, Math.round(ratePct * 100)))),
    activeSectors: Math.max(0, Math.floor(params.activeSectorCount)),
    playerReputationScore: params.reputationScore ?? 70,
    hasCompanyOwnership: params.hasCompanyOwnership,
  };
}
