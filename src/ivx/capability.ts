import type { GameSettings } from '../engine/types';
import type { IvxCapabilityProfile, IvxVisualLevel } from './types';

const LEVEL_RANK: Record<IvxVisualLevel, number> = {
  V0: 0,
  V1: 1,
  V2: 2,
  V3: 3,
  V4: 4,
};

export function clampVisualLevel(
  requested: IvxVisualLevel,
  maxAllowed: IvxVisualLevel
): IvxVisualLevel {
  return LEVEL_RANK[requested] <= LEVEL_RANK[maxAllowed] ? requested : maxAllowed;
}

export function resolveIvxCapabilities(
  settings: Pick<GameSettings, 'themeMode' | 'animationQuality' | 'performanceMode'>,
  prefersReducedMotion = false
): IvxCapabilityProfile {
  const reducedMotion = prefersReducedMotion || settings.animationQuality === 'reduced';
  const performanceMode = Boolean(settings.performanceMode);

  if (performanceMode) {
    return {
      maxAllowedLevel: 'V1',
      effectiveMode: 'schematic',
      allowAmbientMotion: false,
      allowRichImagery: false,
      themeMode: settings.themeMode,
      reducedMotion,
      performanceMode: true,
      animationQuality: settings.animationQuality,
      reason: 'Performance Mode enabled: defaulting to low-overhead schematic visuals without ambient motion.',
    };
  }

  if (reducedMotion) {
    return {
      maxAllowedLevel: 'V2',
      effectiveMode: 'interactive',
      allowAmbientMotion: false,
      allowRichImagery: true,
      themeMode: settings.themeMode,
      reducedMotion: true,
      performanceMode: false,
      animationQuality: settings.animationQuality,
      reason: 'Reduced Motion active: interactive views enabled with static transitions only.',
    };
  }

  return {
    maxAllowedLevel: 'V3',
    effectiveMode: 'interactive',
    allowAmbientMotion: true,
    allowRichImagery: true,
    themeMode: settings.themeMode,
    reducedMotion: false,
    performanceMode: false,
    animationQuality: settings.animationQuality,
    reason: 'Standard visual fidelity active: interactive schematic & representative media enabled.',
  };
}
