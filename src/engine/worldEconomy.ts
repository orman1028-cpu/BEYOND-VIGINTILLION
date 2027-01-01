import { add, div, fromNumber, mulScalar, subFloorZero, toNumberClamped, ZERO, type BigNum } from './bigNum';
import { ESSENTIAL_SERVICES, PUBLIC_ADMINISTRATION_CONFIG } from './data/essentialServices';
import type { EssentialServiceId } from './types';

const DAY_SECONDS = 86_400;

/**
 * Aggregate NPC economy calibration.
 *
 * Monetary values are simulated CRD-equivalent units, not USD observations.
 * The 11.8% fiscal ratio is an initial jurisdiction calibration anchored to
 * Indonesia's 2024 tax-to-GDP ratio; it is not a universal statutory tax rate.
 * Household income elasticity (0.78) follows the USDA low-income-country
 * estimate as a conservative demand-response starting point.
 */
export const WORLD_ECONOMY_POLICY = Object.freeze({
  baselinePopulation: 10_000,
  outputPerCapitaPerDay: 30,
  lowWelfareProductivityFloor: 0.55,
  householdIncomeShare: 0.66,
  businessSurplusShare: 0.34,
  householdDirectTaxShareOfGdp: 0.035,
  businessTaxShareOfGdp: 0.03,
  otherTaxShareOfGdp: 0.053,
  householdPropensityToConsume: 0.94,
  householdIncomeElasticity: 0.78,
  workingAgeShare: 0.67,
  laborParticipationRate: 0.68,
  lowWelfareEmploymentRatePct: 82,
  highWelfareEmploymentRatePct: 95,
  baselineFacilityPopulation: 11_000,
  maximumBaselineFacilitiesPerService: 100_000,
  publicOpeningReserveDays: 60,
  // Stylized Preston-shaped health outcome curve; CRD-equivalent income is normalized,
  // so this is a game indicator rather than an epidemiological forecast.
  prestonCurveFloorYears: 46,
  prestonCurveBaselineYears: 73.3,
  prestonCurveIncomeScalePerDay: 10,
} as const);

export interface WorldEconomyMetrics {
  /** Aggregate nominal GDP/value-added flow per simulation day. */
  gdpPerDay: BigNum;
  annualizedGdp: BigNum;
  householdGrossIncomePerDay: BigNum;
  householdDirectTaxPerDay: BigNum;
  householdDisposableIncomePerDay: BigNum;
  /** Gross household purchase outflow, including indirect consumption tax. */
  householdConsumptionPerDay: BigNum;
  /** Merchant-side consumption receipts after indirect tax. */
  householdConsumptionNetOfTaxPerDay: BigNum;
  householdSavingsPerDay: BigNum;
  businessOperatingSurplusPerDay: BigNum;
  businessDisposableSurplusPerDay: BigNum;
  businessTaxPerDay: BigNum;
  indirectTaxPerDay: BigNum;
  taxRevenuePerSec: BigNum;
  householdDemandIndex: BigNum;
  employedPopulation: BigNum;
  unemployedPopulation: BigNum;
  laborForce: BigNum;
  employmentRatePct: number;
  unemploymentRatePct: number;
  taxToGdpPct: number;
  householdSavingRatePct: number;
  /** Stylized diminishing-return life-expectancy indicator inspired by the Preston curve. */
  lifeExpectancyYears: number;
}

/**
 * Representative-sector macro model. It is deliberately aggregate: the
 * existing player firm, workforce, supply-chain and financial engines remain
 * authoritative for player-owned entities. NPC output is a separate world
 * sector and never enters player cash, player revenue, or personal savings.
 */
export function computeWorldEconomyMetrics(
  population: BigNum,
  welfarePct: number
): WorldEconomyMetrics {
  const safePopulation = population.m < 0 ? ZERO : population;
  const welfare = Math.max(0, Math.min(100, Number.isFinite(welfarePct) ? welfarePct : 100));
  const welfareFactor = WORLD_ECONOMY_POLICY.lowWelfareProductivityFloor
    + (1 - WORLD_ECONOMY_POLICY.lowWelfareProductivityFloor) * (welfare / 100);

  const gdpPerDay = mulScalar(
    safePopulation,
    WORLD_ECONOMY_POLICY.outputPerCapitaPerDay * welfareFactor
  );
  const householdGrossIncomePerDay = mulScalar(gdpPerDay, WORLD_ECONOMY_POLICY.householdIncomeShare);
  const householdDirectTaxPerDay = mulScalar(gdpPerDay, WORLD_ECONOMY_POLICY.householdDirectTaxShareOfGdp);
  const householdDisposableIncomePerDay = subFloorZero(householdGrossIncomePerDay, householdDirectTaxPerDay);
  const householdConsumptionPerDay = mulScalar(
    householdDisposableIncomePerDay,
    WORLD_ECONOMY_POLICY.householdPropensityToConsume
  );
  const householdSavingsPerDay = subFloorZero(householdDisposableIncomePerDay, householdConsumptionPerDay);
  const businessOperatingSurplusPerDay = mulScalar(gdpPerDay, WORLD_ECONOMY_POLICY.businessSurplusShare);
  const businessTaxPerDay = mulScalar(gdpPerDay, WORLD_ECONOMY_POLICY.businessTaxShareOfGdp);
  const businessDisposableSurplusPerDay = subFloorZero(businessOperatingSurplusPerDay, businessTaxPerDay);
  const indirectTaxPerDay = mulScalar(gdpPerDay, WORLD_ECONOMY_POLICY.otherTaxShareOfGdp);
  const householdConsumptionNetOfTaxPerDay = subFloorZero(householdConsumptionPerDay, indirectTaxPerDay);
  const totalTaxPerDay = add(add(householdDirectTaxPerDay, businessTaxPerDay), indirectTaxPerDay);

  const workingAge = mulScalar(safePopulation, WORLD_ECONOMY_POLICY.workingAgeShare);
  const laborForce = mulScalar(workingAge, WORLD_ECONOMY_POLICY.laborParticipationRate);
  const employmentRatePct = WORLD_ECONOMY_POLICY.lowWelfareEmploymentRatePct
    + (WORLD_ECONOMY_POLICY.highWelfareEmploymentRatePct - WORLD_ECONOMY_POLICY.lowWelfareEmploymentRatePct) * welfare / 100;
  const employedPopulation = mulScalar(laborForce, employmentRatePct / 100);
  const unemployedPopulation = subFloorZero(laborForce, employedPopulation);

  // USDA's 0.78 income elasticity is used as a response coefficient, not as
  // a claim that every product or every income group has identical demand.
  const householdIncomeIndex = Math.max(0, welfareFactor);
  const householdDemandIndex = fromNumber(
    Math.pow(householdIncomeIndex, WORLD_ECONOMY_POLICY.householdIncomeElasticity)
  );
  const savingRatePct = gtPositive(householdDisposableIncomePerDay)
    ? Math.max(0, Math.min(100, (1 - toNumberClamped(div(householdConsumptionPerDay, householdDisposableIncomePerDay))) * 100))
    : 0;

  return {
    gdpPerDay,
    annualizedGdp: mulScalar(gdpPerDay, 365),
    householdGrossIncomePerDay,
    householdDirectTaxPerDay,
    householdDisposableIncomePerDay,
    householdConsumptionPerDay,
    householdConsumptionNetOfTaxPerDay,
    householdSavingsPerDay,
    businessOperatingSurplusPerDay,
    businessDisposableSurplusPerDay,
    businessTaxPerDay,
    indirectTaxPerDay,
    taxRevenuePerSec: div(totalTaxPerDay, fromNumber(DAY_SECONDS)),
    householdDemandIndex,
    employedPopulation,
    unemployedPopulation,
    laborForce,
    employmentRatePct,
    unemploymentRatePct: 100 - employmentRatePct,
    taxToGdpPct: WORLD_ECONOMY_POLICY.householdDirectTaxShareOfGdp
      + WORLD_ECONOMY_POLICY.businessTaxShareOfGdp
      + WORLD_ECONOMY_POLICY.otherTaxShareOfGdp,
    householdSavingRatePct: savingRatePct,
    lifeExpectancyYears: safePopulation.m > 0
      ? WORLD_ECONOMY_POLICY.prestonCurveFloorYears
        + (WORLD_ECONOMY_POLICY.prestonCurveBaselineYears - WORLD_ECONOMY_POLICY.prestonCurveFloorYears)
          * (Math.log1p(
              toNumberClamped(div(gdpPerDay, safePopulation))
              / WORLD_ECONOMY_POLICY.prestonCurveIncomeScalePerDay
            ) / Math.log1p(
              WORLD_ECONOMY_POLICY.outputPerCapitaPerDay
              / WORLD_ECONOMY_POLICY.prestonCurveIncomeScalePerDay
            ))
      : 0,
  };
}

function gtPositive(value: BigNum): boolean {
  return value.m > 0;
}

/** Baseline NPC infrastructure is calibrated as one service unit per approximately 11,000 residents. */
export function getWorldBaselineFacilityCount(population: BigNum): number {
  if (population.m <= 0) return 0;
  const residents = Math.max(0, toNumberClamped(population));
  const units = Math.ceil(residents / WORLD_ECONOMY_POLICY.baselineFacilityPopulation);
  return Math.max(1, Math.min(
    WORLD_ECONOMY_POLICY.maximumBaselineFacilitiesPerService,
    Number.isFinite(units) ? units : WORLD_ECONOMY_POLICY.maximumBaselineFacilitiesPerService
  ));
}

export function createWorldBaselineFacilities(
  population: BigNum
): Record<EssentialServiceId, number> {
  const count = getWorldBaselineFacilityCount(population);
  return Object.fromEntries(ESSENTIAL_SERVICES.map((service) => [service.id, count])) as Record<EssentialServiceId, number>;
}

/**
 * Opening public reserve is the NPC government's pre-simulation fiscal buffer.
 * It is not player cash and is not credited to player income or personal wealth.
 */
export function getWorldOpeningPublicReserve(
  baselineFacilities: Record<EssentialServiceId, number>,
  administrationCenters = 1,
  playerFacilities: Partial<Record<EssentialServiceId, number | { facilities: number }>> = {}
): BigNum {
  const publicDailyCommitment = ESSENTIAL_SERVICES.reduce((total, service) => {
    if (!service.publiclyFunded) return total;
    const playerFacilityValue = playerFacilities[service.id];
    const playerFacilityCount = typeof playerFacilityValue === 'number'
      ? playerFacilityValue
      : playerFacilityValue?.facilities ?? 0;
    const count = Math.max(0, Math.floor(baselineFacilities[service.id] ?? 0))
      + Math.max(0, Math.floor(playerFacilityCount));
    const daily = toNumberClamped(add(
      add(service.operatingCostPerDay, service.maintenanceCostPerDay),
      service.personnelCostPerFacilityPerDay
    ));
    return total + daily * count;
  }, (
    PUBLIC_ADMINISTRATION_CONFIG.operatingCostPerCenterPerDay
    + PUBLIC_ADMINISTRATION_CONFIG.maintenanceCostPerCenterPerDay
    + PUBLIC_ADMINISTRATION_CONFIG.personnelCostPerCenterPerDay
  ) * Math.max(1, Math.floor(administrationCenters)));

  return fromNumber(
    publicDailyCommitment * WORLD_ECONOMY_POLICY.publicOpeningReserveDays
  );
}
