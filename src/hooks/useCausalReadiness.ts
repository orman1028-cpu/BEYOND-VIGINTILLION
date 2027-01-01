import { useCallback, useMemo, useState } from 'react';
import { registerBuiltInCausalModules } from '../engine/causal/builtinModules';
import { causalRegistry } from '../engine/causal/causalRegistry';
import { evaluateUiActionReadiness } from '../engine/causal/uiReadiness';
import { isWorldContextStale } from '../engine/causal/worldContext';
import type { UiCausalReadiness } from '../engine/causal/types';
import type { GameState } from '../engine/types';

export interface UseCausalReadinessResult {
  readiness: UiCausalReadiness;
  isStale: boolean;
  staleReason?: string;
  revalidate: () => void;
}

export function useCausalReadiness<TPayload = Record<string, unknown>>(
  state: GameState,
  actionId: string,
  payload: TPayload,
  options: { isOffline?: boolean } = {}
): UseCausalReadinessResult {
  registerBuiltInCausalModules(causalRegistry);

  const readiness = useMemo(
    () =>
      evaluateUiActionReadiness(state, actionId, payload, {
        registry: causalRegistry,
        isOffline: options.isOffline,
      }),
    [state, actionId, payload, options.isOffline]
  );

  const [capturedSnapshot, setCapturedSnapshot] = useState<{
    actionId: string;
    snapshotVersion: number;
    contextHash: string;
  }>(() => ({
    actionId,
    snapshotVersion: readiness.contextVersion,
    contextHash: readiness.contextHash,
  }));

  const effectiveCaptured =
    capturedSnapshot.actionId === actionId
      ? capturedSnapshot
      : {
          actionId,
          snapshotVersion: readiness.contextVersion,
          contextHash: readiness.contextHash,
        };

  const staleCheck = useMemo(() => {
    return isWorldContextStale(
      {
        snapshotVersion: effectiveCaptured.snapshotVersion,
        contextHash: effectiveCaptured.contextHash,
      },
      state
    );
  }, [effectiveCaptured.snapshotVersion, effectiveCaptured.contextHash, state]);

  const revalidate = useCallback(() => {
    const fresh = evaluateUiActionReadiness(state, actionId, payload, {
      registry: causalRegistry,
      isOffline: options.isOffline,
    });
    setCapturedSnapshot({
      actionId,
      snapshotVersion: fresh.contextVersion,
      contextHash: fresh.contextHash,
    });
  }, [state, actionId, payload, options.isOffline]);

  return {
    readiness,
    isStale: staleCheck.stale,
    staleReason: staleCheck.reason,
    revalidate,
  };
}
