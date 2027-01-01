import { add, div, fromNumber, mulScalar, sub, toNumberClamped, ZERO, type BigNum } from './bigNum';
import type { EducationWorkforceLevel } from './types';

export const POPULATION_MODEL = {
  baselinePopulation: 10_000,
  childShare: 0.22,
  workingAgeShare: 0.67,
  elderlyShare: 0.11,
  laborParticipationRate: 0.68,
  educationShares: { basic: 0.45, vocational: 0.30, tertiary: 0.18, advanced: 0.07 } as Record<EducationWorkforceLevel, number>,
  educationAttainmentShift: 0.06,
  // World Bank 2024 global crude rates, births/deaths per 1,000 residents per year.
  crudeBirthRatePer1000PerYear: 16.27188,
  crudeDeathRatePer1000PerYear: 7.55,
  lowWelfareBirthRateFactor: 0.90,
  lowWelfareDeathRateFactor: 2.00,
  // Global net migration is zero; regional migration is a separate future extension.
  globalImmigrationRatePerDay: 0,
  globalEmigrationRatePerDay: 0,
} as const;

export interface PopulationDynamics {
  populationGrowthPerDay: BigNum;
  birthsPerDay: BigNum;
  deathsPerDay: BigNum;
  immigrationPerDay: BigNum;
  emigrationPerDay: BigNum;
  children: BigNum;
  workingAge: BigNum;
  elderly: BigNum;
  laborForce: BigNum;
  laborForceByEducation: Record<EducationWorkforceLevel, BigNum>;
  customerDemandMultiplier: BigNum;
  dependencyRatio: number;
}

/**
 * A compact global demographic model.
 * Birth/death anchors use World Bank 2024 crude rates converted to daily rates.
 * Welfare changes these rates smoothly; internal migration nets to zero at world level.
 * Population remains BigNum and has no gameplay ceiling.
 */
export function computePopulationDynamics(
  population: BigNum,
  welfarePct: number,
  educationCoveragePct = 0
): PopulationDynamics {
  const safePopulation = population.m < 0 ? ZERO : population;
  const welfare = Math.max(0, Math.min(100, Number.isFinite(welfarePct) ? welfarePct : 100));

  const welfareFactor = welfare / 100;
  const birthRate = (
    POPULATION_MODEL.crudeBirthRatePer1000PerYear
    * (POPULATION_MODEL.lowWelfareBirthRateFactor + (1 - POPULATION_MODEL.lowWelfareBirthRateFactor) * welfareFactor)
  ) / 1000 / 365;
  const deathRate = (
    POPULATION_MODEL.crudeDeathRatePer1000PerYear
    * (POPULATION_MODEL.lowWelfareDeathRateFactor - (POPULATION_MODEL.lowWelfareDeathRateFactor - 1) * welfareFactor)
  ) / 1000 / 365;
  const immigrationRate = POPULATION_MODEL.globalImmigrationRatePerDay;
  const emigrationRate = POPULATION_MODEL.globalEmigrationRatePerDay;

  const birthsPerDay = mulScalar(safePopulation, birthRate);
  const deathsPerDay = mulScalar(safePopulation, deathRate);
  const immigrationPerDay = mulScalar(safePopulation, immigrationRate);
  const emigrationPerDay = mulScalar(safePopulation, emigrationRate);
  const populationGrowthPerDay = sub(
    add(birthsPerDay, immigrationPerDay),
    add(deathsPerDay, emigrationPerDay)
  );

  const children = mulScalar(safePopulation, POPULATION_MODEL.childShare);
  const workingAge = mulScalar(safePopulation, POPULATION_MODEL.workingAgeShare);
  const elderly = mulScalar(safePopulation, POPULATION_MODEL.elderlyShare);
  const laborForce = mulScalar(workingAge, POPULATION_MODEL.laborParticipationRate);
  // Education gradually redirects 6 percentage points from the underutilized tertiary pool
  // into vocational qualifications, the main staffing bottleneck in food-service operations.
  // Total labor supply, basic staffing, and advanced leadership supply remain unchanged.
  const educationProgress = Math.max(0, Math.min(1, Number.isFinite(educationCoveragePct) ? educationCoveragePct / 100 : 0));
  const vocationalAttainmentShift = POPULATION_MODEL.educationAttainmentShift * educationProgress;
  const laborForceByEducation = {
    basic: mulScalar(laborForce, POPULATION_MODEL.educationShares.basic),
    vocational: mulScalar(laborForce, POPULATION_MODEL.educationShares.vocational + vocationalAttainmentShift),
    tertiary: mulScalar(laborForce, POPULATION_MODEL.educationShares.tertiary - vocationalAttainmentShift),
    advanced: mulScalar(laborForce, POPULATION_MODEL.educationShares.advanced),
  };
  const customerDemandMultiplier = div(
    safePopulation,
    fromNumber(POPULATION_MODEL.baselinePopulation)
  );

  // The ratio is cohort-share based and therefore remains stable at arbitrary magnitudes.
  const dependencyRatio =
    (POPULATION_MODEL.childShare + POPULATION_MODEL.elderlyShare) /
    POPULATION_MODEL.workingAgeShare;

  return {
    populationGrowthPerDay,
    birthsPerDay,
    deathsPerDay,
    immigrationPerDay,
    emigrationPerDay,
    children,
    workingAge,
    elderly,
    laborForce,
    laborForceByEducation,
    customerDemandMultiplier,
    dependencyRatio,
  };
}

/** Existing service-capacity metrics use IEEE-754 numbers; saturate demand safely at Number.MAX_VALUE. */
export function getPopulationDemandNumber(population: BigNum, demandPer1000PerDay: number): number {
  const ratePerPerson = Math.max(0, demandPer1000PerDay) / 1000;
  if (ratePerPerson === 0 || population.m <= 0) return 0;
  const populationNumber = Math.max(0, toNumberClamped(population));
  const safePopulation = Math.min(populationNumber, Number.MAX_VALUE / ratePerPerson);
  const demand = safePopulation * ratePerPerson;
  return Number.isFinite(demand) ? demand : Number.MAX_VALUE;
}
