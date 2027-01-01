import type { BusinessEnvironmentMetrics, SectorId, WorldTimeState } from './types';

export const BUSINESS_CYCLE_LENGTH_SECONDS = 120 * 24 * 60 * 60;
export const BASE_BENCHMARK_INTEREST_RATE_PCT = 4.25;

interface SectorMarketProfile {
  demandSensitivity: number;
  assuranceCostRate: number;
}

// Simulation calibration parameters, not claimed empirical industry averages.
// Assurance represents recurring quality, safety, security and reporting overhead.
const SECTOR_MARKET_PROFILES: Record<SectorId, SectorMarketProfile> = {
  food: { demandSensitivity: 0.35, assuranceCostRate: 0.004 },
  retail: { demandSensitivity: 0.55, assuranceCostRate: 0.0035 },
  manufacturing: { demandSensitivity: 0.5, assuranceCostRate: 0.0075 },
  logistics: { demandSensitivity: 0.35, assuranceCostRate: 0.006 },
  realestate: { demandSensitivity: 0.65, assuranceCostRate: 0.0055 },
  finance: { demandSensitivity: 0.85, assuranceCostRate: 0.009 },
  tech: { demandSensitivity: 0.8, assuranceCostRate: 0.0065 },
  energy: { demandSensitivity: 0.45, assuranceCostRate: 0.01 },
  healthcare: { demandSensitivity: 0.55, assuranceCostRate: 0.011 },
  // Phase 1 compatibility: retain the former Healthcare operating profile until Phase 6 archetypes.
  frontier_biotech: { demandSensitivity: 0.55, assuranceCostRate: 0.011 },
  aerospace: { demandSensitivity: 1, assuranceCostRate: 0.012 },
  professional: { demandSensitivity: 0.65, assuranceCostRate: 0.0065 },
  services: { demandSensitivity: 0.6, assuranceCostRate: 0.0045 },
  utilities: { demandSensitivity: 0.25, assuranceCostRate: 0.0095 },
  education_media: { demandSensitivity: 0.7, assuranceCostRate: 0.005 },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** Derives a repeatable macroeconomic environment from the simulation calendar. */
export function computeBusinessEnvironment(
  worldTime: Pick<WorldTimeState, 'elapsedSeconds'>
): BusinessEnvironmentMetrics {
  const elapsed = Number.isFinite(worldTime?.elapsedSeconds)
    ? Math.max(0, worldTime.elapsedSeconds)
    : 0;
  const cycleProgress = (elapsed % BUSINESS_CYCLE_LENGTH_SECONDS) / BUSINESS_CYCLE_LENGTH_SECONDS;
  const angle = cycleProgress * Math.PI * 2;
  const cycleWave = Math.sin(angle);
  const cycleSlope = Math.cos(angle);

  const cyclePhase =
    cycleProgress < 0.25
      ? 'expansion'
      : cycleProgress < 0.5
        ? 'peak'
        : cycleProgress < 0.75
          ? 'contraction'
          : 'recovery';

  const sectorDemandMultipliers = {} as Record<SectorId, number>;
  const sectorAssuranceCostRates = {} as Record<SectorId, number>;
  for (const [sectorId, profile] of Object.entries(SECTOR_MARKET_PROFILES) as Array<[SectorId, SectorMarketProfile]>) {
    sectorDemandMultipliers[sectorId] = clamp(
      1 + cycleWave * profile.demandSensitivity * 0.025,
      0.96,
      1.04
    );
    sectorAssuranceCostRates[sectorId] = profile.assuranceCostRate;
  }

  return {
    cyclePhase,
    cycleProgressPct: cycleProgress * 100,
    marketDemandMultiplier: clamp(1 + cycleWave * 0.04, 0.96, 1.04),
    inputCostMultiplier: clamp(
      1 + 0.012 * ((1 - cycleSlope) / 2) + 0.012 * Math.max(0, -cycleWave),
      1,
      1.036
    ),
    benchmarkInterestRatePct: clamp(BASE_BENCHMARK_INTEREST_RATE_PCT - cycleWave * 0.85, 3.25, 5.25),
    marketConfidencePct: clamp(68 + cycleWave * 14, 54, 82),
    sectorDemandMultipliers,
    sectorAssuranceCostRates,
  };
}

export interface EmpiricalSectorCalibration {
  isicCodes: string[];
  empiricalGrossMarginPct: number;
  aiMarginCompressionRisk: 'low' | 'moderate' | 'high';
  scarcityDriftPerCycle: number;
  scarcityHorizonLabel: string;
}

// Empirical calibration references aligned to the uploaded 2026 global taxonomy reports
// (Eurostat UE-27 gross margins, IBISWorld/ILO workforce shares, and 2026->2050+ scarcity migration).
const EMPIRICAL_SECTOR_CALIBRATION: Record<SectorId, EmpiricalSectorCalibration> = {
  food: {
    isicCodes: ['I', 'A'],
    empiricalGrossMarginPct: 15,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.012,
    scarcityHorizonLabel: 'T2 → T3',
  },
  retail: {
    isicCodes: ['G'],
    empiricalGrossMarginPct: 5.48,
    aiMarginCompressionRisk: 'high',
    scarcityDriftPerCycle: -0.015,
    scarcityHorizonLabel: 'T2 → T1',
  },
  manufacturing: {
    isicCodes: ['C'],
    empiricalGrossMarginPct: 10.53,
    aiMarginCompressionRisk: 'moderate',
    scarcityDriftPerCycle: -0.005,
    scarcityHorizonLabel: 'T3 → T2/T4',
  },
  logistics: {
    isicCodes: ['H'],
    empiricalGrossMarginPct: 12,
    aiMarginCompressionRisk: 'moderate',
    scarcityDriftPerCycle: 0.004,
    scarcityHorizonLabel: 'T3 → T3',
  },
  realestate: {
    isicCodes: ['L', 'F'],
    empiricalGrossMarginPct: 37.12,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.015,
    scarcityHorizonLabel: 'T4 → T4',
  },
  finance: {
    isicCodes: ['K'],
    empiricalGrossMarginPct: 25,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.012,
    scarcityHorizonLabel: 'T4 → T4',
  },
  tech: {
    isicCodes: ['J'],
    empiricalGrossMarginPct: 72,
    aiMarginCompressionRisk: 'high',
    scarcityDriftPerCycle: 0.0,
    scarcityHorizonLabel: 'T4 → T2/T4',
  },
  energy: {
    isicCodes: ['D', 'B'],
    empiricalGrossMarginPct: 28,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.02,
    scarcityHorizonLabel: 'T4 → T4 (E: T2→T4)',
  },
  healthcare: {
    isicCodes: ['Q'],
    empiricalGrossMarginPct: 22,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.018,
    scarcityHorizonLabel: 'T3 → T4',
  },
  aerospace: {
    isicCodes: ['C-303'],
    empiricalGrossMarginPct: 18,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.016,
    scarcityHorizonLabel: 'T3 → T4',
  },
  professional: {
    isicCodes: ['M'],
    empiricalGrossMarginPct: 35,
    aiMarginCompressionRisk: 'moderate',
    scarcityDriftPerCycle: 0.005,
    scarcityHorizonLabel: 'T3 → T2/T4',
  },
  services: {
    isicCodes: ['N', 'S'],
    empiricalGrossMarginPct: 14,
    aiMarginCompressionRisk: 'high',
    scarcityDriftPerCycle: -0.01,
    scarcityHorizonLabel: 'T2 → T1/T2',
  },
  utilities: {
    isicCodes: ['E'],
    empiricalGrossMarginPct: 32,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.025,
    scarcityHorizonLabel: 'T2 → T4',
  },
  education_media: {
    isicCodes: ['P', 'R', 'J-59'],
    empiricalGrossMarginPct: 28,
    aiMarginCompressionRisk: 'moderate',
    scarcityDriftPerCycle: 0.008,
    scarcityHorizonLabel: 'T2 → T3',
  },
  frontier_biotech: {
    isicCodes: ['M-72'],
    empiricalGrossMarginPct: 42,
    aiMarginCompressionRisk: 'low',
    scarcityDriftPerCycle: 0.025,
    scarcityHorizonLabel: 'T4 → T5',
  },
};

/** Returns empirical taxonomy benchmarks for a given game sector. */
export function getEmpiricalSectorCalibration(sectorId: SectorId): EmpiricalSectorCalibration {
  return EMPIRICAL_SECTOR_CALIBRATION[sectorId];
}

/**
 * Computes a gentle, bounded long-horizon scarcity migration multiplier from elapsed simulation time.
 * Always clamped to [0.95, 1.06] so gameplay pacing remains balanced while reflecting structural shifts.
 */
export function computeScarcityEraMultiplier(
  sectorId: SectorId,
  elapsedSeconds: number
): number {
  const safeElapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const cycles = safeElapsed / BUSINESS_CYCLE_LENGTH_SECONDS;
  const drift = EMPIRICAL_SECTOR_CALIBRATION[sectorId].scarcityDriftPerCycle;
  return clamp(1 + Math.min(cycles, 3) * drift, 0.95, 1.06);
}

