import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { clampFloatingPosition, getFocusableElements, getNextFocusIndex } from './overlayA11y';
import { OverlayPortal } from './OverlayPortal';
import { useOverlayFocus } from './useOverlayFocus';

export interface DropdownMenuItem {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
}

interface DropdownMenuProps {
  triggerLabel: string;
  items: readonly DropdownMenuItem[];
  align?: 'left' | 'right';
}

const MENU_WIDTH = 256;
const VIEWPORT_MARGIN = 8;

export function DropdownMenu({ triggerLabel, items, align = 'right' }: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const closeMenu = useCallback(() => setOpen(false), []);

  const calculatePosition = useCallback(() => {
    if (typeof window === 'undefined' || !containerRef.current) {
      return { left: VIEWPORT_MARGIN, top: VIEWPORT_MARGIN };
    }

    const anchor = containerRef.current.getBoundingClientRect();
    const panelWidth = Math.min(MENU_WIDTH, Math.max(180, window.innerWidth - VIEWPORT_MARGIN * 2));
    const estimatedHeight = Math.min(
      Math.max(48, items.reduce((height, item) => height + (item.description ? 54 : 42), 8)),
      Math.max(48, window.innerHeight - VIEWPORT_MARGIN * 2)
    );
    const shouldOpenAbove =
      anchor.bottom + 6 + estimatedHeight > window.innerHeight - VIEWPORT_MARGIN &&
      anchor.top - estimatedHeight - 6 >= VIEWPORT_MARGIN;
    const preferredTop = shouldOpenAbove ? anchor.top - estimatedHeight - 6 : anchor.bottom + 6;
    const preferredLeft = align === 'left' ? anchor.left : anchor.right - panelWidth;

    return clampFloatingPosition(
      preferredLeft,
      preferredTop,
      panelWidth,
      estimatedHeight,
      window.innerWidth,
      window.innerHeight,
      VIEWPORT_MARGIN
    );
  }, [align, items]);

  useOverlayFocus({
    open,
    containerRef: menuRef,
    onClose: closeMenu,
    trapFocus: false,
    restoreFocus: true,
  });

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const insideTrigger = Boolean(containerRef.current?.contains(target));
      const insideMenu = Boolean(menuRef.current?.contains(target));
      if (!insideTrigger && !insideMenu) closeMenu();
    };

    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open, closeMenu]);

  useLayoutEffect(() => {
    if (!open) return;

    const updatePosition = () => setPosition(calculatePosition());
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, calculatePosition]);

  const toggleMenu = () => {
    if (open) {
      closeMenu();
      return;
    }
    setPosition(calculatePosition());
    setOpen(true);
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const focusables = getFocusableElements(menuRef.current);
    if (focusables.length === 0) return;
    const activeIdx = document.activeElement instanceof HTMLElement
      ? focusables.indexOf(document.activeElement)
      : -1;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusables[getNextFocusIndex(activeIdx, focusables.length, 'next')]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusables[getNextFocusIndex(activeIdx, focusables.length, 'prev')]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusables[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      focusables[focusables.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      closeMenu();
    }
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={toggleMenu}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[rgba(212,175,55,0.16)] bg-transparent px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-champagne)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <span>{triggerLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <OverlayPortal pointerEvents="none">
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            tabIndex={-1}
            onKeyDown={handleMenuKeyDown}
            style={{
              left: `${position?.left ?? VIEWPORT_MARGIN}px`,
              top: `${position?.top ?? VIEWPORT_MARGIN}px`,
              maxHeight: 'calc(100dvh - 16px)',
              overflowY: 'auto',
              visibility: position ? 'visible' : 'hidden',
            }}
            className={`pointer-events-auto fixed z-50 w-64 max-w-[calc(100vw-16px)] rounded-[6px] border border-[oklch(0.84_0.065_82/0.22)] bg-[var(--bg-overlay)] py-1 shadow-2xl ${
              align === 'left' ? 'origin-top-left' : 'origin-top-right'
            }`}
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  closeMenu();
                  item.onSelect();
                }}
                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs text-[var(--text-primary)] hover:bg-white/[0.06] hover:text-[var(--accent-champagne)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon && <span className="text-[var(--accent-gold)] shrink-0">{item.icon}</span>}
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{item.label}</span>
                    {item.description && (
                      <span className="block text-[10px] text-[var(--text-muted)] truncate">{item.description}</span>
                    )}
                  </span>
                </span>
                {item.shortcut && (
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">{item.shortcut}</span>
                )}
              </button>
            ))}
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
