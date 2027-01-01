import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Info,
  OctagonAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { NavTab } from '../engine/types';
import {
  countNotificationsByCategory,
  filterNotifications,
  formatNotificationRelativeTime,
  type NotificationCategory,
  type NotificationItem,
} from '../utils/uiLogic';
import { LuxuryButton } from './ui/LuxuryButton';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface NotificationCenterProps {
  open: boolean;
  notifications: readonly NotificationItem[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearAll: () => void;
  onNavigate: (tab: NavTab) => void;
}

const FILTER_TABS: ReadonlyArray<{ id: 'all' | NotificationCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'economy', label: 'Economy' },
  { id: 'milestone', label: 'Milestones' },
  { id: 'system', label: 'System' },
];

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  economy: 'Economy',
  milestone: 'Milestone',
  system: 'System',
};

function getToneMeta(tone: NotificationItem['tone']) {
  switch (tone) {
    case 'error':
      return {
        colorClass: 'text-[var(--led-critical)]',
        Icon: OctagonAlert,
        toneLabel: 'Critical',
      };
    case 'warning':
      return {
        colorClass: 'text-[var(--led-warning)]',
        Icon: AlertTriangle,
        toneLabel: 'Notice',
      };
    case 'success':
      return {
        colorClass: 'text-[var(--led-operational)]',
        Icon: CheckCircle2,
        toneLabel: 'Confirmed',
      };
    default:
      return {
        colorClass: 'text-[var(--accent-gold)]',
        Icon: Info,
        toneLabel: 'Dispatch',
      };
  }
}

export function NotificationCenter({
  open,
  notifications,
  onClose,
  onMarkAllRead,
  onMarkRead,
  onClearAll,
  onNavigate,
}: NotificationCenterProps) {
  const [category, setCategory] = useState<'all' | NotificationCategory>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [clearRequested, setClearRequested] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      setClearRequested(false);
    }
  }, [open]);

  useOverlayFocus({
    open,
    containerRef: drawerRef,
    onClose,
    trapFocus: true,
    restoreFocus: true,
  });

  if (!open) return null;

  const counts = countNotificationsByCategory(notifications);
  const filtered = filterNotifications(notifications, category, unreadOnly);
  const now = Date.now();

  const summaryLabel =
    counts.unread > 0
      ? `${counts.unread} unread · ${counts.all} recorded`
      : counts.all > 0
        ? `All ${counts.all} alerts acknowledged`
        : 'Standing by for empire dispatches';

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[85] flex justify-end bg-black/75 backdrop-blur-sm"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <LuxuryGlassCard
          as="aside"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Notification Center"
          tabIndex={-1}
          className="h-[100dvh] max-h-[100dvh] min-h-0 w-full rounded-none border-y-0 border-r-0 border-l border-[var(--border-gold)] shadow-2xl sm:max-w-md"
          contentClassName="flex h-full min-h-0 flex-col p-0"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-gold)] px-4 pt-[calc(env(safe-area-inset-top)+0.95rem)] pb-3.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-gold-bright)]"
              >
                <Bell className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2
                  className="truncate text-base font-semibold tracking-wide text-[var(--accent-champagne)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Notification Center
                </h2>
                <p className="truncate font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {summaryLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notification center"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-gold)] hover:bg-[var(--control-hover)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Category Filter Ribbon & Dispatch Triage Actions */}
          <div className="space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]/65 px-4 py-3 sm:px-5">
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0"
              role="tablist"
              aria-label="Notification category filter"
            >
              {FILTER_TABS.map((tab) => {
                const tabCount = counts[tab.id];
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(tab.id)}
                    className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs whitespace-nowrap transition-colors ${
                      active
                        ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tabCount > 0 && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {tabCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-pressed={unreadOnly}
                onClick={() => setUnreadOnly((prev) => !prev)}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-xs transition-colors ${
                  unreadOnly
                    ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    unreadOnly || counts.unread > 0 ? 'bg-[var(--accent-gold-bright)]' : 'bg-[var(--text-muted)]/50'
                  }`}
                />
                <span>Unread only</span>
                {counts.unread > 0 && (
                  <span className="font-mono text-[10px] tabular-nums text-[var(--accent-gold-bright)]">
                    ({counts.unread})
                  </span>
                )}
              </button>

              <div className="flex items-center gap-1.5">
                <LuxuryButton
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={counts.unread === 0}
                  onClick={onMarkAllRead}
                  title="Mark all as read"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </LuxuryButton>
                <LuxuryButton
                  type="button"
                  variant={clearRequested ? 'danger' : 'outline'}
                  size="xs"
                  disabled={notifications.length === 0}
                  onClick={() => setClearRequested((prev) => !prev)}
                  title="Clear history"
                  aria-expanded={clearRequested}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </LuxuryButton>
              </div>
            </div>

            {clearRequested && (
              <div
                className="flex flex-col gap-2 rounded-[6px] border border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                role="group"
                aria-label="Confirm clearing notification history"
              >
                <span className="text-xs text-[var(--text-primary)]">
                  Clear all {counts.all} recorded alerts?
                </span>
                <div className="flex items-center justify-end gap-2">
                  <LuxuryButton
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => setClearRequested(false)}
                  >
                    Cancel
                  </LuxuryButton>
                  <LuxuryButton
                    type="button"
                    variant="danger"
                    size="xs"
                    onClick={() => {
                      setClearRequested(false);
                      onClearAll();
                    }}
                  >
                    Clear all
                  </LuxuryButton>
                </div>
              </div>
            )}
          </div>

          {/* Dispatch Stream */}
          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-[var(--border-subtle)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            {filtered.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center px-6 py-12 text-center">
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-gold)]"
                >
                  <Bell className="h-5 w-5" />
                </div>
                <p
                  className="mt-3.5 text-sm font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {notifications.length === 0
                    ? 'No Recorded Dispatches'
                    : unreadOnly
                      ? 'No Unread Dispatches'
                      : 'No Matching Dispatches'}
                </p>
                <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
                  {notifications.length === 0
                    ? 'Milestones, treasury settlements, offline reports, and system alerts appear here automatically as your empire operates.'
                    : unreadOnly
                      ? 'Every dispatch in this view has been acknowledged.'
                      : 'Switch category filters or inspect all recorded dispatches.'}
                </p>
                {notifications.length > 0 && (
                  <LuxuryButton
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setCategory('all');
                      setUnreadOnly(false);
                    }}
                  >
                    Show all alerts
                  </LuxuryButton>
                )}
              </div>
            ) : (
              filtered.map((item) => {
                const { colorClass, Icon, toneLabel } = getToneMeta(item.tone);
                const exactTime = new Date(item.timestamp).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const relativeTime = formatNotificationRelativeTime(item.timestamp, now);

                return (
                  <article
                    key={item.id}
                    className={`px-4 py-3.5 transition-colors sm:px-5 ${
                      item.read ? 'bg-transparent' : 'bg-[var(--nav-active-bg)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${colorClass}`} aria-hidden="true" />
                        <span className={`font-medium ${colorClass}`}>
                          {CATEGORY_LABELS[item.category]}
                        </span>
                        <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                        <span className="text-[11px] text-[var(--text-secondary)]">{toneLabel}</span>
                        {!item.read && (
                          <>
                            <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[11px] text-[var(--accent-gold-bright)]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-gold-bright)]" aria-hidden="true" />
                              Unread
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
                          title={new Date(item.timestamp).toLocaleString()}
                        >
                          {relativeTime} · {exactTime}
                        </span>
                        {!item.read && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(item.id)}
                            aria-label={`Mark notification "${item.message.slice(0, 48)}" as read`}
                            title="Acknowledge"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-gold)] hover:bg-[var(--control-hover)] hover:text-[var(--accent-champagne)]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-primary)]">
                      {item.message}
                    </p>

                    {item.targetTab && (
                      <div className="mt-2.5 flex items-center justify-start">
                        <button
                          type="button"
                          onClick={() => {
                            onMarkRead(item.id);
                            onNavigate(item.targetTab!);
                            onClose();
                          }}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-gold)] bg-[var(--control-hover)] px-3 py-1.5 text-xs font-medium text-[var(--accent-champagne)] transition-colors hover:bg-[var(--nav-active-bg)]"
                        >
                          <span>{item.actionLabel ?? 'Open view'}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </LuxuryGlassCard>
      </div>
    </OverlayPortal>
  );
}
