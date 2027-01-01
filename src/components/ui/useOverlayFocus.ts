import { useEffect, useId, useRef, useSyncExternalStore, type RefObject } from 'react';
import { getFocusableElements, getNextFocusIndex } from './overlayA11y';
import { OverlayStack } from './overlayStack';

interface UseOverlayFocusOptions {
  open: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose?: () => void;
  trapFocus?: boolean;
  restoreFocus?: boolean;
}

export const overlayStack = new OverlayStack();

let keyboardListenerInstalled = false;
let bodyStyleSnapshot: {
  bodyOverflow: string;
  bodyOverscrollBehavior: string;
  documentOverflow: string;
} | null = null;

let backgroundIsolationSnapshot: {
  root: HTMLElement;
  inert: boolean;
  ariaHidden: string | null;
} | null = null;

/**
 * Isolates the routed application tree while a blocking overlay is active.
 * The overlay portal is a sibling of #root, so the active dialog remains
 * interactive and visible to assistive technology.
 */
function syncBackgroundIsolation(): void {
  if (typeof document === 'undefined') return;

  const shouldIsolate = overlayStack.hasBlocking();
  if (shouldIsolate && backgroundIsolationSnapshot === null) {
    const root = document.getElementById('root');
    if (!root) return;

    const active = document.activeElement;
    if (active instanceof HTMLElement && root.contains(active)) {
      // Avoid leaving focus inside a subtree as it becomes aria-hidden.
      active.blur();
    }

    backgroundIsolationSnapshot = {
      root,
      inert: root.hasAttribute('inert'),
      ariaHidden: root.getAttribute('aria-hidden'),
    };
    root.setAttribute('inert', '');
    root.setAttribute('aria-hidden', 'true');
    return;
  }

  if (!shouldIsolate && backgroundIsolationSnapshot !== null) {
    const snapshot = backgroundIsolationSnapshot;
    if (snapshot.root.isConnected) {
      if (snapshot.inert) snapshot.root.setAttribute('inert', '');
      else snapshot.root.removeAttribute('inert');

      if (snapshot.ariaHidden === null) snapshot.root.removeAttribute('aria-hidden');
      else snapshot.root.setAttribute('aria-hidden', snapshot.ariaHidden);
    }
    backgroundIsolationSnapshot = null;
  }
}

function syncBodyScrollLock(): void {
  if (typeof document === 'undefined') return;

  if (overlayStack.hasBlocking() && bodyStyleSnapshot === null) {
    bodyStyleSnapshot = {
      bodyOverflow: document.body.style.overflow,
      bodyOverscrollBehavior: document.body.style.overscrollBehavior,
      documentOverflow: document.documentElement.style.overflow,
    };
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overflow = 'hidden';
    return;
  }

  if (!overlayStack.hasBlocking() && bodyStyleSnapshot !== null) {
    document.body.style.overflow = bodyStyleSnapshot.bodyOverflow;
    document.body.style.overscrollBehavior = bodyStyleSnapshot.bodyOverscrollBehavior;
    document.documentElement.style.overflow = bodyStyleSnapshot.documentOverflow;
    bodyStyleSnapshot = null;
  }
}

function handleGlobalOverlayKeyDown(event: KeyboardEvent): void {
  const topmost = overlayStack.getTopmost();
  if (!topmost) return;

  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    topmost.close();
    return;
  }

  if (event.key !== 'Tab') return;

  // A non-blocking menu may sit above a modal. The highest blocking layer
  // remains responsible for trapping page focus in that case.
  const blocking = overlayStack.getTopmostBlocking();
  if (!blocking) return;

  const container = blocking.getContainer();
  if (!container) return;

  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus({ preventScroll: true });
    return;
  }

  const active = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
  const currentIndex = active ? focusables.indexOf(active) : -1;
  const nextIndex = getNextFocusIndex(
    currentIndex,
    focusables.length,
    event.shiftKey ? 'prev' : 'next'
  );

  if (nextIndex >= 0 && focusables[nextIndex]) {
    event.preventDefault();
    focusables[nextIndex].focus({ preventScroll: true });
  }
}

function syncGlobalKeyboardListener(): void {
  if (typeof window === 'undefined') return;
  const hasEntries = overlayStack.getEntries().length > 0;

  if (hasEntries && !keyboardListenerInstalled) {
    window.addEventListener('keydown', handleGlobalOverlayKeyDown, true);
    keyboardListenerInstalled = true;
  } else if (!hasEntries && keyboardListenerInstalled) {
    window.removeEventListener('keydown', handleGlobalOverlayKeyDown, true);
    keyboardListenerInstalled = false;
  }
}

export function useBlockingOverlayOpen(): boolean {
  return useSyncExternalStore(
    overlayStack.subscribe,
    overlayStack.getBlockingSnapshot,
    () => false
  );
}

/**
 * Managed modal and popover focus behavior. The shared registry arbitrates
 * Escape, Tab focus trapping, body scroll, and portal stacking.
 */
export function useOverlayFocus({
  open,
  containerRef,
  initialFocusRef,
  onClose,
  trapFocus = true,
  restoreFocus = true,
}: UseOverlayFocusOptions) {
  const overlayId = useId();
  const onCloseRef = useRef(onClose);
  const trapFocusRef = useRef(trapFocus);
  const restoreFocusRef = useRef(restoreFocus);

  onCloseRef.current = onClose;
  trapFocusRef.current = trapFocus;
  restoreFocusRef.current = restoreFocus;

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    const previousActive = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    const registration = overlayStack.register({
      id: overlayId,
      close: () => onCloseRef.current?.(),
      isBlocking: () => trapFocusRef.current,
      getContainer: () => containerRef.current,
    });

    const portalWrapper = containerRef.current?.closest<HTMLElement>('[data-bv-overlay-portal]');
    if (portalWrapper) portalWrapper.style.zIndex = String(1000 + registration.order);

    syncBackgroundIsolation();
    syncBodyScrollLock();
    syncGlobalKeyboardListener();

    const focusFrame = window.requestAnimationFrame(() => {
      if (!overlayStack.isTopmost(overlayId)) return;
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus({ preventScroll: true });
        return;
      }

      const container = containerRef.current;
      if (!container) return;
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus({ preventScroll: true });
      } else {
        container.focus({ preventScroll: true });
      }
    });

    return () => {
      window.cancelAnimationFrame(focusFrame);
      const wasTopmost = overlayStack.isTopmost(overlayId);
      registration.unregister();
      syncBackgroundIsolation();
      syncBodyScrollLock();
      syncGlobalKeyboardListener();

      if (!wasTopmost || !restoreFocusRef.current || !previousActive?.isConnected) return;
      const nextTopmost = overlayStack.getTopmost();
      const nextContainer = nextTopmost?.getContainer();
      const safeToRestore = !nextTopmost || Boolean(nextContainer?.contains(previousActive));
      if (safeToRestore) {
        window.requestAnimationFrame(() => {
          if (previousActive.isConnected) previousActive.focus({ preventScroll: true });
        });
      }
    };
  }, [open, overlayId, containerRef, initialFocusRef]);
}
