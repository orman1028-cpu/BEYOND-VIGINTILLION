import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { getAnchoredFloatingPosition } from './overlayA11y';
import { OverlayPortal } from './OverlayPortal';
import { useOverlayFocus } from './useOverlayFocus';

interface TooltipProps {
  content: string;
  children: ReactNode;
  align?: 'center' | 'left' | 'right';
}

function getFloatingViewport() {
  const visual = window.visualViewport;
  return {
    left: visual?.offsetLeft ?? 0,
    top: visual?.offsetTop ?? 0,
    width: visual?.width ?? window.innerWidth,
    height: visual?.height ?? window.innerHeight,
  };
}

export function Tooltip({ content, children, align = 'center' }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const id = useId();
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const panelRef = useRef<HTMLSpanElement | null>(null);
  const closeTooltip = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeTooltip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeTooltip]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      const panel = panelRef.current;
      if (!trigger || !panel) return;
      const anchor = trigger.getBoundingClientRect();
      const measured = panel.getBoundingClientRect();
      const aligned = align === 'left' ? 'start' : align === 'right' ? 'end' : 'center';
      const next = getAnchoredFloatingPosition(
        anchor,
        { width: measured.width, height: measured.height },
        getFloatingViewport(),
        { side: 'top', align: aligned, gap: 8, margin: 8 }
      );
      setPosition(next);
    };
    const frame = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [open, content, align]);

  return (
    <>
      <span
        ref={triggerRef}
        className="inline-flex min-w-0 items-center"
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={closeTooltip}
        onFocusCapture={() => setOpen(true)}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) closeTooltip();
        }}
      >
        {children}
      </span>
      {open && (
        <OverlayPortal pointerEvents="none">
          <span
            ref={panelRef}
            id={id}
            role="tooltip"
            style={{
              position: 'fixed',
              left: position?.left ?? 0,
              top: position?.top ?? 0,
              visibility: position ? 'visible' : 'hidden',
            }}
            className="pointer-events-none z-50 w-max max-w-[min(240px,calc(100vw-16px))] border border-[var(--border-gold)] bg-[var(--bg-overlay)] px-2.5 py-1.5 text-[11px] leading-snug text-[var(--accent-champagne)] shadow-xl"
          >
            {content}
          </span>
        </OverlayPortal>
      )}
    </>
  );
}

interface InfoPopoverProps {
  title: string;
  description: string;
  bullets?: readonly string[];
  buttonLabel?: string;
  align?: 'left' | 'right';
}

export function InfoPopover({
  title,
  description,
  bullets,
  buttonLabel = 'Explain metric',
  align = 'right',
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();
  const closePopover = useCallback(() => setOpen(false), []);

  useOverlayFocus({
    open,
    containerRef: popoverRef,
    onClose: closePopover,
    trapFocus: false,
    restoreFocus: true,
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (containerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      closePopover();
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open, closePopover]);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      const panel = popoverRef.current;
      if (!trigger || !panel) return;
      const anchor = trigger.getBoundingClientRect();
      const measured = panel.getBoundingClientRect();
      const next = getAnchoredFloatingPosition(
        anchor,
        { width: measured.width, height: measured.height },
        getFloatingViewport(),
        { side: 'bottom', align: align === 'left' ? 'start' : 'end', gap: 8, margin: 8 }
      );
      setPosition(next);
    };
    const frame = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, [open, title, description, bullets, align]);

  return (
    <div ref={containerRef} className="inline-flex min-w-0 items-center">
      <button
        ref={triggerRef}
        type="button"
        aria-label={buttonLabel}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((previous) => !previous)}
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-[var(--text-muted)] transition-colors hover:text-[var(--accent-gold-bright)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] cursor-pointer"
      >
        <HelpCircle className="h-4 w-4" aria-hidden="true" />
      </button>
      {open && (
        <OverlayPortal pointerEvents="none">
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-modal="false"
            aria-label={title}
            tabIndex={-1}
            style={{
              position: 'fixed',
              left: position?.left ?? 8,
              top: position?.top ?? 8,
              visibility: position ? 'visible' : 'hidden',
              maxHeight: 'calc(100dvh - 16px)',
              overflowY: 'auto',
            }}
            className="pointer-events-auto z-50 w-72 max-w-[calc(100vw-16px)] space-y-2 border border-[var(--border-gold)] bg-[var(--bg-overlay)] p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <h4 className="min-w-0 text-xs font-semibold text-[var(--accent-champagne)]">{title}</h4>
              <button
                type="button"
                onClick={closePopover}
                aria-label="Close explanation"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{description}</p>
            {bullets && bullets.length > 0 && (
              <ul className="space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-secondary)]">
                {bullets.map((line, index) => (
                  <li key={index} className="leading-relaxed">· {line}</li>
                ))}
              </ul>
            )}
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
