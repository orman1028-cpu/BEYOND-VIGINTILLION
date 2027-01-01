import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { clampFloatingPosition, getFocusableElements, getNextFocusIndex } from './overlayA11y';
import { OverlayPortal } from './OverlayPortal';
import { useOverlayFocus } from './useOverlayFocus';

export interface ContextMenuAction {
  id: string;
  label: string;
  detail?: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  title?: string;
  actions: readonly ContextMenuAction[];
  onClose: () => void;
}

export function ContextMenu({ open, x, y, title, actions, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open,
    containerRef: menuRef,
    onClose,
    trapFocus: false,
    restoreFocus: true,
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const onScroll = () => onClose();
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [open, onClose]);

  if (!open) return null;

  const estimatedHeight = actions.length * 42 + (title ? 40 : 12);
  const pos =
    typeof window === 'undefined'
      ? { left: Math.max(8, x), top: Math.max(8, y) }
      : clampFloatingPosition(x, y, 228, estimatedHeight, window.innerWidth, window.innerHeight, 8);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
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
    }
  };

  return (
    <OverlayPortal pointerEvents="none">
      <div
        ref={menuRef}
        role="menu"
        tabIndex={-1}
        aria-label={title ?? 'Quick actions'}
        onKeyDown={handleKeyDown}
        style={{
          left: `${pos.left}px`,
          top: `${pos.top}px`,
          maxHeight: 'calc(100dvh - 16px)',
          overflowY: 'auto',
        }}
        className="pointer-events-auto fixed z-[85] w-56 border border-[var(--border-gold)] bg-[var(--bg-overlay)] py-1 shadow-2xl"
      >
        {title && (
          <div className="border-b border-[var(--border-subtle)] px-3 py-1.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--accent-gold-bright)] truncate">
            {title}
          </div>
        )}
        {actions.map((action) => (
          <button
            key={action.id}
            type="button"
            role="menuitem"
            disabled={action.disabled}
            onClick={() => {
              onClose();
              action.onSelect();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:bg-white/[0.06] hover:text-[var(--accent-champagne)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className="flex items-center gap-2 min-w-0">
              {action.icon && <span className="text-[var(--accent-gold)] shrink-0">{action.icon}</span>}
              <span className="truncate">{action.label}</span>
            </span>
            {action.detail && (
              <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)] shrink-0">{action.detail}</span>
            )}
          </button>
        ))}
      </div>
    </OverlayPortal>
  );
}
