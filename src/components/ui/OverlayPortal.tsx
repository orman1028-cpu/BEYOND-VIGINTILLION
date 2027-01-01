import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface OverlayPortalProps {
  children: ReactNode;
  /**
   * Floating surfaces allow pointer events to pass through the unused
   * full-screen portal area. Their visible panel opts back into events.
   */
  pointerEvents?: 'auto' | 'none';
}

/**
 * Renders overlay UI outside transformed or clipped module trees.
 * The shared host is a sibling of #root.
 */
export function OverlayPortal({ children, pointerEvents = 'auto' }: OverlayPortalProps) {
  if (typeof document === 'undefined') return <>{children}</>;

  const host = document.getElementById('bv-overlay-root');
  if (!host) return <>{children}</>;

  return createPortal(
    <div
      data-bv-overlay-portal
      className="fixed inset-0"
      style={{ zIndex: 1000, isolation: 'isolate', pointerEvents }}
    >
      {children}
    </div>,
    host
  );
}
