/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Composite optional extension state for FX (Phase 5), PFM (Phase 6), and Offline Outbox.
 * Stored as a backward-compatible optional property on GameState so legacy saves load cleanly.
 */

import {
  createInitialFxState,
  deserializeFxState,
  serializeFxState,
  type FxState,
  type SerializedFxState,
} from './fx';
import {
  createInitialOutboxState,
  deserializeOutboxState,
  serializeOutboxState,
  type BpeOutboxState,
  type SerializedBpeOutboxState,
} from './offlineOutbox';
import {
  createInitialPfmState,
  deserializePfmState,
  serializePfmState,
  type PfmState,
  type SerializedPfmState,
} from './pfm';

export interface BpeEcosystemState {
  version: 1;
  fx: FxState;
  pfm: PfmState;
  outbox: BpeOutboxState;
}

export interface SerializedBpeEcosystemState {
  version: 1;
  fx: SerializedFxState;
  pfm: SerializedPfmState;
  outbox: SerializedBpeOutboxState;
}

export function createInitialBpeState(): BpeEcosystemState {
  return {
    version: 1,
    fx: createInitialFxState(),
    pfm: createInitialPfmState(),
    outbox: createInitialOutboxState(),
  };
}

export function serializeBpeState(state: BpeEcosystemState): SerializedBpeEcosystemState {
  return {
    version: 1,
    fx: serializeFxState(state.fx),
    pfm: serializePfmState(state.pfm),
    outbox: serializeOutboxState(state.outbox),
  };
}

export function deserializeBpeState(raw: unknown): BpeEcosystemState {
  if (!raw || typeof raw !== 'object') return createInitialBpeState();
  const obj = raw as Record<string, unknown>;
  return {
    version: 1,
    fx: deserializeFxState(obj.fx),
    pfm: deserializePfmState(obj.pfm),
    outbox: deserializeOutboxState(obj.outbox),
  };
}
