import { add, div, gt, gte, mul, mulScalar, pow10, subFloorZero, toNumberClamped, ZERO, type BigNum } from './bigNum';
import {
  CREDIT_RATING_CONFIG,
  DEBT_FACILITIES,
  INVESTMENT_INSTRUMENTS,
} from './data/corporate';
import type { CorporateFinanceState, CreditRating, DebtFacilityId, InvestmentId } from './types';

export function createInitialCorporateState(): CorporateFinanceState {
  const investments = {} as Record<InvestmentId, BigNum>;
  for (const inst of INVESTMENT_INSTRUMENTS) {
    investments[inst.id] = ZERO;
  }
  const debt = {} as Record<DebtFacilityId, BigNum>;
  for (const fac of DEBT_FACILITIES) {
    debt[fac.id] = ZERO;
  }
  return {
    investments,
    debt,
    acquisitions: [],
    mergers: [],
    dividendReinvest: false,
  };
}

export function getTotalInvestmentsValue(corp: CorporateFinanceState): BigNum {
  let total = ZERO;
  for (const inst of INVESTMENT_INSTRUMENTS) {
    total = add(total, corp.investments[inst.id] ?? ZERO);
  }
  return total;
}

export function getInvestmentIncomePerSec(corp: CorporateFinanceState): BigNum {
  let yieldPerSec = ZERO;
  for (const inst of INVESTMENT_INSTRUMENTS) {
    const held = corp.investments[inst.id] ?? ZERO;
    if (gt(held, ZERO)) {
      yieldPerSec = add(yieldPerSec, mulScalar(held, inst.yieldRatePerSec));
    }
  }
  return yieldPerSec;
}

export function getTotalDebt(corp: CorporateFinanceState): BigNum {
  let total = ZERO;
  for (const fac of DEBT_FACILITIES) {
    total = add(total, corp.debt[fac.id] ?? ZERO);
  }
  return total;
}

/**
 * Deterministic corporate credit rating based purely on Debt-to-Assets leverage ratio.
 */
export function computeCreditRating(totalDebt: BigNum, totalAssets: BigNum): {
  rating: CreditRating;
  ratioPct: number;
} {
  if (!gt(totalDebt, ZERO)) {
    return { rating: 'AAA', ratioPct: 0 };
  }
  if (!gt(totalAssets, ZERO)) {
    return { rating: 'D', ratioPct: 100 };
  }
  const ratioPct = Math.max(0, Math.min(999, toNumberClamped(mulScalar(div(totalDebt, totalAssets), 100))));
  if (ratioPct <= CREDIT_RATING_CONFIG.AAA.maxRatioPct) return { rating: 'AAA', ratioPct };
  if (ratioPct <= CREDIT_RATING_CONFIG.AA.maxRatioPct) return { rating: 'AA', ratioPct };
  if (ratioPct <= CREDIT_RATING_CONFIG.A.maxRatioPct) return { rating: 'A', ratioPct };
  if (ratioPct <= CREDIT_RATING_CONFIG.BBB.maxRatioPct) return { rating: 'BBB', ratioPct };
  if (ratioPct <= CREDIT_RATING_CONFIG.BB.maxRatioPct) return { rating: 'BB', ratioPct };
  return { rating: 'D', ratioPct };
}

/**
 * Total borrowing ceiling across unlocked debt facilities (uses highest unlocked leverage cap).
 * When unlockedFacilityIds is passed, strictly reflects underwriting-approved facilities only.
 */
export function getAggregateCreditLimit(
  totalAssets: BigNum,
  activeSectorCount: number,
  unlockedFacilityIds?: ReadonlyArray<DebtFacilityId>
): BigNum {
  let maxCap = 0;
  for (const fac of DEBT_FACILITIES) {
    const eligible = unlockedFacilityIds
      ? unlockedFacilityIds.includes(fac.id)
      : activeSectorCount >= fac.minActiveSectors;
    if (eligible) {
      maxCap = Math.max(maxCap, fac.maxLeverageRatio);
    }
  }
  return mulScalar(totalAssets, maxCap);
}

/**
 * Per-facility borrowing limit based on Total Assets and remaining aggregate headroom.
 */
export function getFacilityAvailableCredit(
  facilityId: DebtFacilityId,
  corp: CorporateFinanceState,
  totalAssets: BigNum,
  activeSectorCount: number,
  unlockedFacilityIds?: ReadonlyArray<DebtFacilityId>
): BigNum {
  const fac = DEBT_FACILITIES.find((f) => f.id === facilityId);
  if (!fac) return ZERO;
  const eligible = unlockedFacilityIds
    ? unlockedFacilityIds.includes(facilityId)
    : activeSectorCount >= fac.minActiveSectors;
  if (!eligible) return ZERO;
  const aggLimit = getAggregateCreditLimit(totalAssets, activeSectorCount, unlockedFacilityIds);
  const totalDebt = getTotalDebt(corp);
  const aggRoom = subFloorZero(aggLimit, totalDebt);
  const facLimit = mulScalar(totalAssets, fac.maxLeverageRatio);
  const facUsed = corp.debt[facilityId] ?? ZERO;
  const facRoom = subFloorZero(facLimit, facUsed);
  return gt(aggRoom, facRoom) ? facRoom : aggRoom;
}

export function getInterestExpensePerSec(
  corp: CorporateFinanceState,
  creditRating: CreditRating
): BigNum {
  const ratingMult = CREDIT_RATING_CONFIG[creditRating].interestMult;
  let total = ZERO;
  for (const fac of DEBT_FACILITIES) {
    const principal = corp.debt[fac.id] ?? ZERO;
    if (gt(principal, ZERO)) {
      total = add(total, mulScalar(principal, fac.baseInterestRatePerSec * ratingMult));
    }
  }
  return total;
}

/**
 * Charges interest from operating cash first and capitalizes only the unpaid portion.
 * The caller supplies cash available after non-interest operations but before interest.
 * Unpaid interest is allocated pro rata across active facilities.
 */
export function accrueUnpaidDebtInterest(
  corp: CorporateFinanceState,
  creditRating: CreditRating,
  dtSeconds: number,
  cashAvailableForInterest: BigNum,
  benchmarkRateMultiplier = 1
): { corporate: CorporateFinanceState; unpaidInterest: BigNum } {
  const safeDt = Math.max(0, Number.isFinite(dtSeconds) ? dtSeconds : 0);
  if (safeDt <= 0) return { corporate: corp, unpaidInterest: ZERO };

  const ratingMult = CREDIT_RATING_CONFIG[creditRating].interestMult;
  const benchmarkMult = Number.isFinite(benchmarkRateMultiplier)
    ? Math.max(0, Math.min(10, benchmarkRateMultiplier))
    : 1;
  const dueByFacility = {} as Record<DebtFacilityId, BigNum>;
  let totalDue = ZERO;

  for (const facility of DEBT_FACILITIES) {
    const principal = corp.debt[facility.id] ?? ZERO;
    const due = gt(principal, ZERO)
      ? mulScalar(principal, facility.baseInterestRatePerSec * ratingMult * benchmarkMult * safeDt)
      : ZERO;
    dueByFacility[facility.id] = due;
    totalDue = add(totalDue, due);
  }

  if (!gt(totalDue, ZERO)) return { corporate: corp, unpaidInterest: ZERO };

  const available = gt(cashAvailableForInterest, ZERO) ? cashAvailableForInterest : ZERO;
  const paid = gte(available, totalDue) ? totalDue : available;
  const unpaidInterest = subFloorZero(totalDue, paid);
  if (!gt(unpaidInterest, ZERO)) return { corporate: corp, unpaidInterest: ZERO };

  const unpaidRatio = div(unpaidInterest, totalDue);
  const debt = { ...corp.debt };
  for (const facility of DEBT_FACILITIES) {
    const interestAdded = mul(dueByFacility[facility.id] ?? ZERO, unpaidRatio);
    if (gt(interestAdded, ZERO)) {
      debt[facility.id] = add(corp.debt[facility.id] ?? ZERO, interestAdded);
    }
  }

  return {
    corporate: { ...corp, debt },
    unpaidInterest,
  };
}

/**
 * Advances investment principal deterministically when DRIP (dividendReinvest) is enabled.
 * Exact per-step rate matches `held * yieldRatePerSec * dt` so online ticks and stepped offline
 * simulation stay in 1:1 parity while compounding into par holdings.
 */
export function advanceInvestmentCompounding(
  corp: CorporateFinanceState,
  dt: number
): { nextCorporate: CorporateFinanceState; reinvestedDelta: BigNum } {
  if (!corp.dividendReinvest || dt <= 0) {
    return { nextCorporate: corp, reinvestedDelta: ZERO };
  }
  let changed = false;
  let reinvestedDelta = ZERO;
  const nextInvestments = { ...corp.investments };

  for (const inst of INVESTMENT_INSTRUMENTS) {
    const held = corp.investments[inst.id] ?? ZERO;
    if (!gt(held, ZERO)) continue;
    // Tick-rate-invariant exact compounding: (1 + r)^dt stays identical at 0.1s, 1s, and 72h offline chunks
    const factor = pow10((Math.log1p(inst.yieldRatePerSec) / Math.LN10) * dt);
    const nextHeld = mul(held, factor);
    const yieldDelta = subFloorZero(nextHeld, held);
    if (gt(yieldDelta, ZERO)) {
      nextInvestments[inst.id] = nextHeld;
      reinvestedDelta = add(reinvestedDelta, yieldDelta);
      changed = true;
    }
  }

  if (!changed) {
    return { nextCorporate: corp, reinvestedDelta: ZERO };
  }
  return {
    nextCorporate: {
      ...corp,
      investments: nextInvestments,
    },
    reinvestedDelta,
  };
}

