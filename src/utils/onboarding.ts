export const ONBOARDING_DISMISSED_STORAGE_KEY = 'bv_onboarding_dismissed_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export type TourCardPlacement = 'top' | 'bottom';

function resolveDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readOnboardingDismissed(storage?: StorageLike | null): boolean {
  const store = storage === undefined ? resolveDefaultStorage() : storage;
  if (!store) return false;
  try {
    return store.getItem(ONBOARDING_DISMISSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeOnboardingDismissed(
  dismissed: boolean,
  storage?: StorageLike | null
): boolean {
  const store = storage === undefined ? resolveDefaultStorage() : storage;
  if (!store) return false;
  try {
    if (dismissed) {
      store.setItem(ONBOARDING_DISMISSED_STORAGE_KEY, '1');
    } else {
      store.removeItem(ONBOARDING_DISMISSED_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export function clearOnboardingDismissed(storage?: StorageLike | null): boolean {
  return writeOnboardingDismissed(false, storage);
}

/**
 * Resolves whether the guided tour dialog card should dock to the top or bottom
 * so it never covers the currently spotlighted element.
 */
export function resolveTourCardPlacement(
  rect: TourRect | null,
  viewportHeight: number
): TourCardPlacement {
  if (!rect || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
    return 'bottom';
  }
  const centerY = rect.top + rect.height / 2;
  // Place card at the top whenever the target occupies the lower half of the viewport
  // (e.g., bottom command dock or mobile wealth core) so the spotlight stays visible.
  return centerY >= viewportHeight * 0.5 ? 'top' : 'bottom';
}

/**
 * Clamps the spotlight ring strictly inside the viewport so edges never clip or overflow.
 */
export function clampSpotlightRect(
  rect: TourRect,
  viewportWidth: number,
  viewportHeight: number,
  pad = 4
): TourRect {
  const safePad = Math.max(0, pad);
  const maxWidth = Math.max(0, viewportWidth - safePad * 2);
  const maxHeight = Math.max(0, viewportHeight - safePad * 2);

  const left = Math.max(safePad, Math.min(rect.left - safePad, viewportWidth - safePad));
  const top = Math.max(safePad, Math.min(rect.top - safePad, viewportHeight - safePad));
  const right = Math.min(viewportWidth - safePad, rect.left + rect.width + safePad);
  const bottom = Math.min(viewportHeight - safePad, rect.top + rect.height + safePad);

  return {
    top,
    left,
    width: Math.min(maxWidth, Math.max(0, right - left)),
    height: Math.min(maxHeight, Math.max(0, bottom - top)),
  };
}

/**
 * Picks the first visible target from an ordered candidate list (desktop + mobile fallbacks).
 */
export function pickVisibleTourTarget<T>(
  targets: readonly string[],
  resolveCandidate: (target: string) => { element: T; rect: TourRect } | null
): { target: string; element: T; rect: TourRect } | null {
  for (const target of targets) {
    const match = resolveCandidate(target);
    if (match && match.rect.width > 0 && match.rect.height > 0) {
      return { target, ...match };
    }
  }
  return null;
}
