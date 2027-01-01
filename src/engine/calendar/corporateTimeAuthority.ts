/**
 * CorporateTimeAuthority — Authoritative clock bridge over worldTime.ts GameClockProvider.
 * Prevents calendar services from calling bare new Date() independently and separates
 * simulation UTC time from corporate local timezone display/scheduling.
 */

import { getWorldTimeSnapshot } from '../worldTime';
import type { WorldTimeState } from '../types';
import { resolveCorporateTimeZone, utcInstantToLocalTime } from './timezoneResolver';
import type { CorporateCalendarConfig, SimulationTimeSnapshot, UtcInstantMs } from './types';

export interface GameClockProvider {
  getUtcInstantMs(): UtcInstantMs;
  getSimulationDayNumber(): number;
  getElapsedSeconds(): number;
}

/**
 * Adapts the existing deterministic WorldTimeState into a GameClockProvider.
 * Uses the exact simulation UTC epoch + elapsedSeconds rather than device wall clock.
 */
export function createWorldTimeClockProvider(worldTime: WorldTimeState): GameClockProvider {
  const safeEpoch = Number.isFinite(worldTime.epochTimestamp) ? worldTime.epochTimestamp : 0;
  const safeElapsed = Math.max(0, Number.isFinite(worldTime.elapsedSeconds) ? worldTime.elapsedSeconds : 0);
  const worldSnap = getWorldTimeSnapshot(worldTime);
  return {
    getUtcInstantMs: () => Math.floor(safeEpoch + safeElapsed * 1000),
    getSimulationDayNumber: () => worldSnap.dayNumber,
    getElapsedSeconds: () => safeElapsed,
  };
}

/** Fixed deterministic clock provider for unit tests, replay, and offline audits. */
export function createFixedClockProvider(
  utcInstantMs: UtcInstantMs,
  simulationDayNumber = 1,
  elapsedSeconds = 0
): GameClockProvider {
  return {
    getUtcInstantMs: () => Math.floor(utcInstantMs),
    getSimulationDayNumber: () => simulationDayNumber,
    getElapsedSeconds: () => elapsedSeconds,
  };
}

/** Resolves the authoritative SimulationTimeSnapshot bound to a corporate IANA timezone. */
export function getCorporateTimeSnapshot(
  clockProvider: GameClockProvider,
  config: Pick<CorporateCalendarConfig, 'companyTimeZone' | 'branchTimeZone'>,
  overrideTimeZone?: string
): SimulationTimeSnapshot {
  const utcInstantMs = clockProvider.getUtcInstantMs();
  const timeZone = resolveCorporateTimeZone(config, overrideTimeZone);
  return {
    utcInstantMs,
    simulationDayNumber: clockProvider.getSimulationDayNumber(),
    elapsedSeconds: clockProvider.getElapsedSeconds(),
    localCorporate: utcInstantToLocalTime(utcInstantMs, timeZone),
  };
}

export interface ClockIntegrityInput {
  readonly previousWallUtcMs: number;
  readonly currentWallUtcMs: number;
  readonly previousMonotonicMs: number;
  readonly currentMonotonicMs: number;
  /** Threshold in milliseconds before flagging a suspicious wall-clock jump (default 120s). */
  readonly maxAllowedDriftMs?: number;
}

export interface ClockIntegrityResult {
  readonly status: 'OK' | 'CLOCK_DRIFT_SUSPECTED' | 'CLOCK_REGRESSED';
  readonly wallDeltaMs: number;
  readonly monotonicDeltaMs: number;
  readonly driftMs: number;
  readonly requiresReconciliation: boolean;
  readonly note: string;
}

/**
 * Offline monotonic clock sanity check comparing wall-clock delta against active-session
 * monotonic elapsed time. Flags suspicious jumps for reconciliation when online sync resumes.
 * Note: local-only checks are heuristic safeguards, not cryptographically tamper-proof.
 */
export function evaluateMonotonicClockIntegrity(input: ClockIntegrityInput): ClockIntegrityResult {
  const maxDrift = Math.max(1_000, input.maxAllowedDriftMs ?? 120_000);
  const wallDeltaMs = Math.floor(input.currentWallUtcMs - input.previousWallUtcMs);
  const monotonicDeltaMs = Math.max(0, Math.floor(input.currentMonotonicMs - input.previousMonotonicMs));
  const driftMs = wallDeltaMs - monotonicDeltaMs;

  if (wallDeltaMs < -5_000) {
    return {
      status: 'CLOCK_REGRESSED',
      wallDeltaMs,
      monotonicDeltaMs,
      driftMs,
      requiresReconciliation: true,
      note: 'Device wall clock moved backward relative to previous sample; offline event flagged for reconciliation.',
    };
  }
  if (Math.abs(driftMs) > maxDrift) {
    return {
      status: 'CLOCK_DRIFT_SUSPECTED',
      wallDeltaMs,
      monotonicDeltaMs,
      driftMs,
      requiresReconciliation: true,
      note: `Wall-clock delta (${Math.round(wallDeltaMs / 1000)}s) diverged from monotonic elapsed time (${Math.round(monotonicDeltaMs / 1000)}s); flagged for reconciliation.`,
    };
  }
  return {
    status: 'OK',
    wallDeltaMs,
    monotonicDeltaMs,
    driftMs,
    requiresReconciliation: false,
    note: 'Wall clock aligned with active-session monotonic elapsed time.',
  };
}

