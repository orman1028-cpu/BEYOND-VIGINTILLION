export interface EditableLikeTarget {
  tagName?: string | null;
  isContentEditable?: boolean;
}

export function isEditableTarget(target: EditableLikeTarget | EventTarget | null | undefined): boolean {
  if (!target || typeof target !== 'object') return false;
  const candidate = target as EditableLikeTarget;
  if (candidate.isContentEditable) return true;
  const tag = candidate.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export type FocusDirection = 'next' | 'prev' | 'first' | 'last';

export function getNextFocusIndex(
  currentIndex: number,
  totalCount: number,
  direction: FocusDirection
): number {
  if (totalCount <= 0) return -1;
  if (direction === 'first') return 0;
  if (direction === 'last') return totalCount - 1;
  if (currentIndex < 0 || currentIndex >= totalCount) {
    return direction === 'next' ? 0 : totalCount - 1;
  }
  if (direction === 'next') {
    return (currentIndex + 1) % totalCount;
  }
  return (currentIndex - 1 + totalCount) % totalCount;
}

export function clampFloatingPosition(
  x: number,
  y: number,
  panelWidth: number,
  panelHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  margin = 8
): { left: number; top: number } {
  const maxLeft = Math.max(margin, viewportWidth - panelWidth - margin);
  const maxTop = Math.max(margin, viewportHeight - panelHeight - margin);
  return {
    left: Math.min(Math.max(margin, x), maxLeft),
    top: Math.min(Math.max(margin, y), maxTop),
  };
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.hasAttribute('disabled')) return false;
    // Ensure element or ancestor is not explicitly hidden via inline/utility display:none
    const style = typeof window !== 'undefined' ? window.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return true;
  });
}


export type FloatingSide = 'top' | 'bottom';
export type FloatingAlign = 'start' | 'center' | 'end';
export interface FloatingViewportBounds { left: number; top: number; width: number; height: number }
export interface AnchoredFloatingPosition { left: number; top: number; side: FloatingSide }

export function getAnchoredFloatingPosition(
  anchor: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>,
  panel: { width: number; height: number },
  viewport: FloatingViewportBounds,
  options: { side?: FloatingSide; align?: FloatingAlign; gap?: number; margin?: number } = {}
): AnchoredFloatingPosition {
  const side = options.side ?? 'bottom';
  const align = options.align ?? 'start';
  const gap = Math.max(0, options.gap ?? 8);
  const margin = Math.max(0, options.margin ?? 8);
  const minLeft = viewport.left + margin;
  const maxLeft = Math.max(minLeft, viewport.left + viewport.width - panel.width - margin);
  const topLimit = viewport.top + margin;
  const bottomLimit = viewport.top + viewport.height - margin;
  const aboveSpace = Math.max(0, anchor.top - topLimit - gap);
  const belowSpace = Math.max(0, bottomLimit - anchor.bottom - gap);

  let resolvedSide = side;
  if (side === 'top' && panel.height > aboveSpace && belowSpace > aboveSpace) resolvedSide = 'bottom';
  else if (side === 'bottom' && panel.height > belowSpace && aboveSpace > belowSpace) resolvedSide = 'top';

  const rawTop = resolvedSide === 'top' ? anchor.top - panel.height - gap : anchor.bottom + gap;
  const maxTop = Math.max(topLimit, bottomLimit - panel.height);
  const top = Math.min(Math.max(topLimit, rawTop), maxTop);
  const rawLeft = align === 'center'
    ? (anchor.left + anchor.right - panel.width) / 2
    : align === 'end'
      ? anchor.right - panel.width
      : anchor.left;
  const left = Math.min(Math.max(minLeft, rawLeft), maxLeft);
  return { left, top, side: resolvedSide };
}
