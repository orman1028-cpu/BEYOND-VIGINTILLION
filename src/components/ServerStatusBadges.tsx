import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { DatabaseZap, FlaskConical, ServerCrash, X } from 'lucide-react';
import { fetchSupabaseServerStatus } from '../lib/supabaseStatusService';
import {
  applyBackendSignalToSnapshot,
  createDefaultTelemetrySnapshot,
  evaluateServerStatus,
  getLatestSupabaseBackendSignal,
  readServerStatusConfig,
  subscribeSupabaseBackendSignals,
  type ServerStatusLabelDescriptor,
  type ServerTelemetrySnapshot,
} from '../lib/serverStatus';

interface ServerStatusBadgesProps {
  className?: string;
}

const TONE_CLASSES: Record<
  ServerStatusLabelDescriptor['tone'],
  {
    button: string;
    dot: string;
    icon: string;
  }
> = {
  gold: {
    button:
      'border-[#735D24] bg-[#101114]/92 text-[#E8C875] hover:border-[#D4AF37] hover:bg-[#27272A]',
    dot: 'bg-[#D4AF37]',
    icon: 'text-[#D4AF37]',
  },
  critical: {
    button:
      'border-[#FFFFFF]/60 bg-[#1C1C1E]/95 text-[#FFFFFF] hover:border-[#FFFFFF] hover:bg-[#27272A]',
    dot: 'bg-[#FFFFFF]',
    icon: 'text-[#FFFFFF]',
  },
  warning: {
    button:
      'border-[#A88932] bg-[#1C1C1E]/95 text-[#E8C875] hover:border-[#E8C875] hover:bg-[#27272A]',
    dot: 'bg-[#E8C875]',
    icon: 'text-[#E8C875]',
  },
};

function renderLabelIcon(id: ServerStatusLabelDescriptor['id'], className: string) {
  if (id === 'server_full') {
    return <ServerCrash className={className} aria-hidden="true" />;
  }
  if (id === 'egress_full') {
    return <DatabaseZap className={className} aria-hidden="true" />;
  }
  return <FlaskConical className={className} aria-hidden="true" />;
}

export function ServerStatusBadges({ className = '' }: ServerStatusBadgesProps) {
  const config = useMemo(() => readServerStatusConfig(), []);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [snapshot, setSnapshot] = useState<ServerTelemetrySnapshot>(() =>
    createDefaultTelemetrySnapshot(
      typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'config-default'
    )
  );
  const [signal, setSignal] = useState(() => getLatestSupabaseBackendSignal());
  const [openLabelId, setOpenLabelId] = useState<ServerStatusLabelDescriptor['id'] | null>(
    null
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    return subscribeSupabaseBackendSignals((nextSignal) => {
      setSignal(nextSignal);
    });
  }, []);

  useEffect(() => {
    let active = true;
    if (!isOnline) {
      setSnapshot(createDefaultTelemetrySnapshot('offline'));
      return;
    }

    void fetchSupabaseServerStatus(config).then((nextSnapshot) => {
      if (active) {
        setSnapshot(nextSnapshot);
      }
    });

    return () => {
      active = false;
    };
  }, [config, isOnline]);

  const effectiveSnapshot = useMemo(() => {
    const base = isOnline
      ? snapshot
      : {
          ...snapshot,
          source: 'offline' as const,
          detailMessage: 'Playing offline. Your progress is saved on this device.',
        };
    return applyBackendSignalToSnapshot(base, signal);
  }, [isOnline, signal, snapshot]);

  const status = useMemo(
    () => evaluateServerStatus(effectiveSnapshot, config),
    [config, effectiveSnapshot]
  );

  const closePopover = useCallback(() => {
    setOpenLabelId(null);
  }, []);

  useEffect(() => {
    if (!openLabelId) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopover();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        closePopover();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [closePopover, openLabelId]);

  if (status.labels.length === 0) {
    return null;
  }

  const activeDetail =
    status.labels.find((item) => item.id === openLabelId) ?? null;

  return (
    <div
      ref={containerRef}
      data-testid="server-status-badges"
      className={`pointer-events-none absolute top-0 right-0 z-20 flex max-w-[calc(100vw-1.75rem)] flex-col items-end pt-[max(0.875rem,env(safe-area-inset-top,0px))] pr-[max(0.875rem,env(safe-area-inset-right,0px))] sm:pt-[max(1.25rem,env(safe-area-inset-top,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] lg:pt-[max(1.5rem,env(safe-area-inset-top,0px))] lg:pr-[max(2rem,env(safe-area-inset-right,0px))] ${className}`}
    >
      <div
        role="status"
        aria-live="polite"
        aria-label="Backend server status"
        className="pointer-events-auto flex max-w-[min(calc(100vw-1.75rem),28rem)] flex-wrap items-center justify-end gap-1.5 sm:gap-2"
      >
        {status.labels.map((label) => {
          const styles = TONE_CLASSES[label.tone];
          const isOpen = openLabelId === label.id;

          return (
            <button
              key={label.id}
              type="button"
              data-status-label={label.id}
              aria-expanded={isOpen}
              aria-controls={isOpen ? popoverId : undefined}
              aria-label={`${label.text}. Click for details`}
              onClick={() =>
                setOpenLabelId((prev) => (prev === label.id ? null : label.id))
              }
              className={`group inline-flex min-h-[30px] sm:min-h-[32px] items-center gap-1.5 sm:gap-2 rounded-sm border px-2.5 sm:px-3 py-1 font-mono text-[10px] sm:text-[11px] font-medium uppercase tracking-[0.08em] backdrop-blur-md shadow-[0_6px_24px_rgba(0,0,0,0.45)] transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#E8C875] ${styles.button}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
              />
              {renderLabelIcon(label.id, `h-3 w-3 shrink-0 ${styles.icon}`)}
              <span>{label.text}</span>
            </button>
          );
        })}
      </div>

      {activeDetail && (
        <div
          id={popoverId}
          role="dialog"
          aria-modal="false"
          aria-label={`${activeDetail.text} details`}
          className="pointer-events-auto mt-2 w-[min(17.5rem,calc(100vw-1.75rem))] rounded-sm border border-[#D4AF37]/40 bg-[#101114]/95 p-3.5 text-left text-xs text-neutral-200 shadow-[0_16px_44px_rgba(0,0,0,0.75)] backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {renderLabelIcon(
                activeDetail.id,
                `h-3.5 w-3.5 shrink-0 ${TONE_CLASSES[activeDetail.tone].icon}`
              )}
              <span className="truncate font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[#E8C875]">
                {activeDetail.text}
              </span>
            </div>
            <button
              type="button"
              onClick={closePopover}
              aria-label="Close notice"
              className="inline-flex h-6 w-6 -mr-1 -mt-1 shrink-0 items-center justify-center rounded-sm text-neutral-400 hover:bg-white/10 hover:text-[#E8C875] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-2 text-[11px] leading-relaxed text-neutral-300">
            {activeDetail.reason}
          </p>
        </div>
      )}
    </div>
  );
}
