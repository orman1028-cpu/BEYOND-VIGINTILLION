import type { WorldTimeState } from './types';

export type WorldTimePhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface WorldTimeSnapshot {
  calendarTimestamp: number;
  dayNumber: number;
  hour: number;
  minute: number;
  second: number;
  phase: WorldTimePhase;
}

const MAX_ELAPSED_SECONDS = 8_000_000_000_000;
const DAY_MILLISECONDS = 86_400_000;

/** Starts a deterministic game calendar using the player's local clock and fixed UTC offset. */
export function createInitialWorldTimeState(now: number = Date.now()): WorldTimeState {
  const timestamp = Number.isFinite(now) ? now : Date.now();
  return {
    elapsedSeconds: 0,
    epochTimestamp: timestamp,
    timezoneOffsetMinutes: new Date(timestamp).getTimezoneOffset(),
  };
}

/** Advances game time by the same simulated seconds used by the economic engine. */
export function advanceWorldTime(state: WorldTimeState, dtSeconds: number): WorldTimeState {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return state;
  const elapsedSeconds = Math.min(
    MAX_ELAPSED_SECONDS,
    Math.max(0, state.elapsedSeconds) + dtSeconds
  );
  if (elapsedSeconds === state.elapsedSeconds) return state;
  return { ...state, elapsedSeconds };
}

/** Derives calendar, local clock, game day and day/night phase without mutating save state. */
export function getWorldTimeSnapshot(state: WorldTimeState): WorldTimeSnapshot {
  const safeEpoch = Number.isFinite(state.epochTimestamp) ? state.epochTimestamp : 0;
  const safeElapsed = Math.max(0, Math.min(MAX_ELAPSED_SECONDS, state.elapsedSeconds || 0));
  const safeOffset = Number.isFinite(state.timezoneOffsetMinutes)
    ? Math.max(-840, Math.min(840, state.timezoneOffsetMinutes))
    : 0;
  const initialLocalTimestamp = safeEpoch - safeOffset * 60_000;
  const calendarTimestamp = initialLocalTimestamp + safeElapsed * 1000;
  const date = new Date(calendarTimestamp);
  const hour = date.getUTCHours();
  const minute = date.getUTCMinutes();
  const second = date.getUTCSeconds();
  const dayNumber = Math.max(
    1,
    Math.floor(calendarTimestamp / DAY_MILLISECONDS)
      - Math.floor(initialLocalTimestamp / DAY_MILLISECONDS)
      + 1
  );
  const phase: WorldTimePhase =
    hour >= 5 && hour < 7 ? 'dawn'
      : hour >= 7 && hour < 17 ? 'day'
        : hour >= 17 && hour < 19 ? 'dusk'
          : 'night';

  return { calendarTimestamp, dayNumber, hour, minute, second, phase };
}

/**
 * Returns a live device-local clock snapshot for display only.
 * Simulation day, career shifts and accounting continue to use getWorldTimeSnapshot.
 */
export function getDeviceWorldTimeSnapshot(
  state: WorldTimeState,
  nowTimestamp: number = Date.now()
): WorldTimeSnapshot {
  const safeNow = Number.isFinite(nowTimestamp) ? nowTimestamp : Date.now();
  const date = new Date(safeNow);
  const simulationDay = getWorldTimeSnapshot(state).dayNumber;
  const hour = date.getHours();
  const minute = date.getMinutes();
  const second = date.getSeconds();
  const phase: WorldTimePhase =
    hour >= 5 && hour < 7 ? 'dawn'
      : hour >= 7 && hour < 17 ? 'day'
        : hour >= 17 && hour < 19 ? 'dusk'
          : 'night';

  return {
    calendarTimestamp: safeNow,
    dayNumber: simulationDay,
    hour,
    minute,
    second,
    phase,
  };
}
