import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Clock, FastForward, History, Square, X, Zap } from 'lucide-react';
import type { ChronoSettlementRecord, GameState } from '../engine/types';
import { ZERO, gt, type BigNum } from '../engine/bigNum';
import {
  CHRONO_OVERCLOCK_TIERS,
  CHRONO_WARP_TIERS,
  MAX_DAILY_CHRONO_WARPS,
  getActiveChronoOverclock,
  getChronoPaymentAccounts,
  getChronoTier,
  getChronoTierPrice,
  previewChronoBoost,
  quoteChronoAction,
  syncChronoDailyState,
  type ChronoTierId,
} from '../engine/chronoBoost';
import { formatCount, formatDuration, formatMoney, formatUsd } from '../utils/format';
import { OverlayPortal } from './ui/OverlayPortal';
import { useOverlayFocus } from './ui/useOverlayFocus';

export interface ChronoActionFeedback {
  ok: boolean;
  message: string;
  settlement?: ChronoSettlementRecord;
}

interface ChronoHudButtonProps {
  state: GameState;
  onOpen: () => void;
  variant?: 'desktop' | 'mobile';
}

function formatCountdownClock(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSignedMoney(
  value: BigNum,
  settings: GameState['settings']
): string {
  if (value.m === 0) return formatMoney(ZERO, settings);
  if (value.m > 0) return `+${formatMoney(value, settings)}`;
  return formatMoney(value, settings);
}

export function ChronoHudButton({ state, onOpen, variant = 'desktop' }: ChronoHudButtonProps) {
  const rawOverclock = state.chrono?.overclock?.active ? state.chrono.overclock : null;
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!rawOverclock) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [rawOverclock?.expiresAtRealMs]);

  const activeOverclock = getActiveChronoOverclock(state, nowMs);
  const synced = syncChronoDailyState(state, nowMs);
  const remainingSec = activeOverclock
    ? Math.max(0, Math.ceil((activeOverclock.expiresAtRealMs - nowMs) / 1000))
    : 0;
  const freeAvailable = synced.dailyFreeChargesRemaining > 0;

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        data-testid="hud-chrono-button-mobile"
        onClick={onOpen}
        aria-label={
          activeOverclock
            ? `Chrono Overclock ${activeOverclock.speedMultiplier}x active (${formatCountdownClock(remainingSec)} remaining)`
            : freeAvailable
              ? 'Chrono Boost Command (1 free daily charge available)'
              : 'Chrono Boost Command'
        }
        className={`relative inline-flex h-11 items-center gap-1 rounded-[2px] px-2 font-mono text-[11px] font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
          activeOverclock
            ? 'border border-[var(--border-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold-bright)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)]'
        }`}
      >
        <Zap
          className={`h-3.5 w-3.5 shrink-0 ${activeOverclock ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--accent-gold)]'}`}
          aria-hidden="true"
        />
        <span>{activeOverclock ? `${activeOverclock.speedMultiplier}×` : '1×'}</span>
        {freeAvailable && !activeOverclock && (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-[1px] bg-[var(--accent-gold-bright)]"
          />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid="hud-chrono-button"
      onClick={onOpen}
      title={
        activeOverclock
          ? `Chrono Overclock ${activeOverclock.speedMultiplier}× active · ${formatCountdownClock(remainingSec)} remaining`
          : 'Open Chrono Boost Command (Live Overclock & Tiered Time Warp)'
      }
      aria-label={
        activeOverclock
          ? `Chrono Overclock ${activeOverclock.speedMultiplier}x (${formatCountdownClock(remainingSec)})`
          : 'Open Chrono Boost Command'
      }
      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap ${
        activeOverclock
          ? 'border-[var(--border-gold)] bg-[var(--accent-gold)]/16 text-[var(--accent-gold-bright)]'
          : 'border-[rgba(212,175,55,0.16)] bg-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:bg-white/[0.04] hover:text-[var(--accent-gold-soft)]'
      }`}
    >
      <Zap
        className={`h-3.5 w-3.5 shrink-0 ${activeOverclock ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--accent-gold)]'}`}
        aria-hidden="true"
      />
      <span className="font-mono tabular-nums font-semibold">
        {activeOverclock ? `${activeOverclock.speedMultiplier}.0×` : 'Chrono 1×'}
      </span>
      {activeOverclock ? (
        <span className="font-mono tabular-nums text-[10px] text-[var(--accent-champagne)]">
          {formatCountdownClock(remainingSec)}
        </span>
      ) : freeAvailable ? (
        <span className="hidden xl:inline border border-[var(--border-gold)]/60 bg-[var(--accent-gold)]/12 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-gold-bright)]">
          Free
        </span>
      ) : null}
    </button>
  );
}

interface ChronoConsoleModalProps {
  open: boolean;
  initialTab?: 'command' | 'settlement';
  state: GameState;
  onClose: () => void;
  onExecuteTier: (tierId: ChronoTierId, accountCode?: string) => ChronoActionFeedback;
  onCancelOverclock: () => ChronoActionFeedback;
  onActivateShopVoucher: (itemId: string) => ChronoActionFeedback;
}

export function ChronoConsoleModal({
  open,
  initialTab = 'command',
  state,
  onClose,
  onExecuteTier,
  onCancelOverclock,
  onActivateShopVoucher,
}: ChronoConsoleModalProps) {
  const [activeTab, setActiveTab] = useState<'command' | 'settlement'>(initialTab);
  const [selectedTierId, setSelectedTierId] = useState<ChronoTierId>('overclock-2x-10m');
  const [accountCode, setAccountCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open,
    containerRef: dialogRef,
    onClose,
    trapFocus: true,
    restoreFocus: true,
  });

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setFeedback(null);
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open, initialTab]);

  const accounts = useMemo(() => getChronoPaymentAccounts(state), [state]);
  useEffect(() => {
    if (!accounts.length) {
      if (accountCode) setAccountCode('');
      return;
    }
    if (!accounts.some((item) => item.accountCode === accountCode)) {
      setAccountCode(accounts[0].accountCode);
    }
  }, [accounts, accountCode]);

  const syncedChrono = useMemo(() => syncChronoDailyState(state, nowMs), [state, nowMs]);
  const activeOverclock = useMemo(() => getActiveChronoOverclock(state, nowMs), [state, nowMs]);
  const unusedShopVoucher = useMemo(
    () =>
      (state.shop?.inventory ?? []).find(
        (item) => item.kind === 'service' && item.status === 'AVAILABLE' && item.service?.kind === 'chrono_boost'
      ) ?? null,
    [state.shop?.inventory]
  );

  const selectedTier = getChronoTier(selectedTierId) ?? CHRONO_OVERCLOCK_TIERS[0];
  const selectedPrice = useMemo(
    () => getChronoTierPrice(state, selectedTier.id, nowMs),
    [state, selectedTier.id, nowMs]
  );
  const selectedQuote = useMemo(
    () => quoteChronoAction(state, selectedTier.id, accountCode || undefined, nowMs),
    [state, selectedTier.id, accountCode, nowMs]
  );
  const previewSimSeconds =
    selectedTier.kind === 'warp'
      ? selectedTier.simulationSeconds
      : selectedTier.durationRealSeconds * selectedTier.speedMultiplier;
  const preview = useMemo(
    () => previewChronoBoost(state, previewSimSeconds),
    [state, previewSimSeconds]
  );

  if (!open) return null;

  const warpsRemaining = Math.max(0, MAX_DAILY_CHRONO_WARPS - syncedChrono.dailyWarpsUsedCount);
  const cooldownSec = Math.max(0, Math.ceil((syncedChrono.warpCooldownUntilRealMs - nowMs) / 1000));
  const overclockRemainingSec = activeOverclock
    ? Math.max(0, Math.ceil((activeOverclock.expiresAtRealMs - nowMs) / 1000))
    : 0;
  const lastSettlement = syncedChrono.lastSettlement;
  const recentSettlements = syncedChrono.recentSettlements;

  const handleExecuteSelected = () => {
    const res = onExecuteTier(selectedTier.id, accountCode || undefined);
    setFeedback({ ok: res.ok, message: res.message });
    if (res.ok && res.settlement) {
      setActiveTab('settlement');
    }
  };

  const handleActivateVoucher = () => {
    if (!unusedShopVoucher) return;
    const res = onActivateShopVoucher(unusedShopVoucher.id);
    setFeedback({ ok: res.ok, message: res.message });
    if (res.ok) {
      setActiveTab('settlement');
    }
  };

  const handleStopOverclock = () => {
    const res = onCancelOverclock();
    setFeedback({ ok: res.ok, message: res.message });
  };

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[92] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/82 p-3 backdrop-blur-sm sm:p-6"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <section
          ref={dialogRef}
          role="dialog"
          tabIndex={-1}
          aria-modal="true"
          aria-labelledby="chrono-console-title"
          data-testid="chrono-console-modal"
          className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-3xl overflow-y-auto overscroll-contain rounded-[4px] border border-[var(--border-gold)] bg-[var(--bg-elevated)] p-4 text-[var(--text-primary)] shadow-2xl focus:outline-none sm:max-h-[calc(100dvh-3rem)] sm:p-6"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="min-w-0">
              <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                Chrono Dynamics
              </p>
              <h2
                id="chrono-console-title"
                className="mt-1 text-lg font-semibold text-[var(--accent-gold-soft)] sm:text-xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Chrono Boost Command
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Accelerate live simulation speed or execute deterministic time warps with full double-entry settlement.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Chrono Boost Command"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Live Status Telemetry Bar & Tabs */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="chrono-tab-command"
                onClick={() => setActiveTab('command')}
                aria-pressed={activeTab === 'command'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'command'
                    ? 'border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--accent-gold-bright)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                Command
              </button>
              <button
                type="button"
                data-testid="chrono-tab-settlement"
                onClick={() => setActiveTab('settlement')}
                aria-pressed={activeTab === 'settlement'}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'settlement'
                    ? 'border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--accent-gold-bright)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                Settlements ({recentSettlements.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
              <span>
                Daily free:{' '}
                <strong className={syncedChrono.dailyFreeChargesRemaining > 0 ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-primary)]'}>
                  {syncedChrono.dailyFreeChargesRemaining}/1
                </strong>
              </span>
              <span aria-hidden="true" className="h-3 w-px bg-[var(--border-subtle)]" />
              <span>
                Warps left today:{' '}
                <strong className="text-[var(--text-primary)]">
                  {warpsRemaining}/{MAX_DAILY_CHRONO_WARPS}
                </strong>
              </span>
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-4 flex items-start gap-2 rounded-[2px] border px-3 py-2.5 text-xs ${
                feedback.ok
                  ? 'border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] text-[var(--led-warning)]'
              }`}
            >
              {feedback.ok ? (
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="flex-1">{feedback.message}</span>
            </div>
          )}

          {activeTab === 'command' ? (
            <div className="mt-5 space-y-5">
              {/* Unused Shop 60s Voucher Quick Activate */}
              {unusedShopVoucher && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.08] px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                      Shop Inventory Voucher Ready
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {unusedShopVoucher.name} · 60 simulation seconds available with no extra charge.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleActivateVoucher}
                    className="min-h-9 shrink-0 rounded-[2px] border border-[var(--border-gold)] bg-[var(--accent-gold)]/15 px-3 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold)]/25 cursor-pointer whitespace-nowrap"
                  >
                    Activate 60s Voucher
                  </button>
                </div>
              )}

              {/* Active Live Overclock Strip */}
              {activeOverclock && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[var(--border-gold)] bg-[var(--bg-surface)] px-3.5 py-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                      Live Overclock Active
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[var(--accent-champagne)]">
                      {activeOverclock.speedMultiplier}.0× Speed · {formatCountdownClock(overclockRemainingSec)} remaining
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="chrono-stop-overclock"
                    onClick={handleStopOverclock}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-[2px] border border-[var(--border-subtle)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                  >
                    <Square className="h-3 w-3" aria-hidden="true" />
                    Stop Overclock
                  </button>
                </div>
              )}

              {/* Section 1: Live Chrono Overclock */}
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                    Live Simulation Overclock
                  </h3>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Accelerates live ticks cleanly while playing
                  </span>
                </div>
                <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                  {CHRONO_OVERCLOCK_TIERS.map((tier) => {
                    const price = getChronoTierPrice(state, tier.id, nowMs);
                    const isSelected = selectedTier.id === tier.id;
                    const isRunningSameOrHigher = Boolean(
                      activeOverclock && activeOverclock.speedMultiplier >= tier.speedMultiplier
                    );
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        data-testid={`chrono-tier-${tier.id}`}
                        onClick={() => setSelectedTierId(tier.id)}
                        className={`rounded-[2px] border p-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--border-gold)] bg-[var(--bg-surface)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                            <Zap className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                            {tier.name}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-gold-bright)]">
                            {price.usesDailyFreeCharge ? 'Daily Free' : formatUsd(price.amount, state.settings)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-4 text-[var(--text-secondary)]">
                          {tier.description}
                        </p>
                        {isRunningSameOrHigher && (
                          <p className="mt-1.5 font-mono text-[10px] text-[var(--accent-gold)]">
                            Currently active at {activeOverclock?.speedMultiplier}.0×
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Tiered Deterministic Chrono Warps */}
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                    Tiered Deterministic Time Warps
                  </h3>
                  <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                    {cooldownSec > 0 ? `Heavy warp cooldown: ${cooldownSec}s` : 'Instant double-entry period close'}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  {CHRONO_WARP_TIERS.map((tier) => {
                    const price = getChronoTierPrice(state, tier.id, nowMs);
                    const isSelected = selectedTier.id === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        data-testid={`chrono-tier-${tier.id}`}
                        onClick={() => setSelectedTierId(tier.id)}
                        className={`rounded-[2px] border p-3 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--border-gold)] bg-[var(--bg-surface)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            <FastForward className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
                            {tier.shortLabel}
                          </span>
                          <Clock className="h-3 w-3 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
                        </div>
                        <p className="mt-2 font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
                          {price.usesDailyFreeCharge ? 'Daily Free' : formatUsd(price.amount, state.settings)}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">
                          +{formatDuration(tier.simulationSeconds)} sim
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Pre-Activation Dry-Run Preview */}
              <div
                data-testid="chrono-preview-panel"
                className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                    Pre-Activation Impact Preview · {selectedTier.name}
                  </span>
                  <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                    Est. +{formatDuration(preview.simulationSeconds)} world time
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Est. Net Cash Δ</p>
                    <p
                      className={`mt-1 font-mono tabular-nums text-xs font-semibold ${
                        preview.projectedNetCashDelta.m < 0
                          ? 'text-[var(--led-critical)]'
                          : 'text-[var(--accent-gold-bright)]'
                      }`}
                    >
                      {formatSignedMoney(preview.projectedNetCashDelta, state.settings)}
                    </p>
                  </div>
                  <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Est. Revenue</p>
                    <p className="mt-1 font-mono tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                      {formatMoney(preview.projectedRevenue, state.settings)}
                    </p>
                  </div>
                  <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Est. Expenses</p>
                    <p className="mt-1 font-mono tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                      {formatMoney(preview.projectedExpenses, state.settings)}
                    </p>
                  </div>
                  <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">R&D / Shift Δ</p>
                    <p className="mt-1 font-mono tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                      {gt(preview.projectedResearchPoints, ZERO)
                        ? `+${formatCount(preview.projectedResearchPoints, state.settings)} RP`
                        : preview.shiftSecondsAdvanced > 0
                          ? `+${formatDuration(preview.shiftSecondsAdvanced)}`
                          : 'Idle'}
                    </p>
                  </div>
                </div>

                {preview.warningMessage && (
                  <div
                    role="alert"
                    className={`mt-3 flex items-start gap-2 rounded-[2px] border px-3 py-2 text-[11px] leading-4 ${
                      preview.riskLevel === 'deficit'
                        ? 'border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] text-[var(--led-critical)]'
                        : 'border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] text-[var(--led-warning)]'
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{preview.warningMessage}</span>
                  </div>
                )}
              </div>

              {/* Section 4: Funding Source & Confirm Execution */}
              <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-end sm:justify-between">
                {!selectedPrice.usesDailyFreeCharge ? (
                  <label className="min-w-0 flex-1 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Pay from personal account
                    <select
                      value={accountCode}
                      onChange={(e) => setAccountCode(e.target.value)}
                      disabled={!accounts.length}
                      className="mt-1.5 min-h-10 w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs normal-case tracking-normal text-[var(--text-primary)] outline-none focus:border-[var(--border-gold)]"
                    >
                      {accounts.length ? (
                        accounts.map((acc) => (
                          <option key={acc.accountCode} value={acc.accountCode}>
                            {acc.label} · {formatUsd(acc.availableBalance, state.settings)}
                          </option>
                        ))
                      ) : (
                        <option value="">No personal account available</option>
                      )}
                    </select>
                  </label>
                ) : (
                  <div className="flex-1 text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--accent-gold-bright)]">Daily Free Charge applies</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      No personal balance will be debited. Resets next UTC day.
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  data-testid="chrono-execute-button"
                  disabled={!selectedQuote.ok}
                  onClick={handleExecuteSelected}
                  className="min-h-10 shrink-0 rounded-[2px] border border-[var(--border-gold)] bg-[var(--accent-gold)] px-5 text-xs font-semibold text-[#000000] hover:bg-[var(--accent-gold-bright)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {selectedPrice.usesDailyFreeCharge
                    ? `Activate Daily Free ${selectedTier.shortLabel}`
                    : `Execute ${selectedTier.shortLabel} · ${formatUsd(selectedPrice.amount, state.settings)}`}
                </button>
              </div>

              {!selectedQuote.ok && (
                <p className="text-[11px] text-[var(--led-warning)]">
                  {selectedQuote.message}
                </p>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {!lastSettlement ? (
                <div className="rounded-[2px] border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                  No Chrono Warp settlement statements recorded yet. Run a Time Warp to inspect exact before/after cash, revenue, expense, and R&D deltas.
                </div>
              ) : (
                <>
                  <div className="rounded-[2px] border border-[var(--border-gold)] bg-[var(--bg-inset)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                      <div>
                        <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                          Latest Settlement Statement
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-[var(--accent-champagne)]">
                          {lastSettlement.label}
                        </h3>
                      </div>
                      <span className="font-mono tabular-nums text-xs text-[var(--text-secondary)]">
                        +{formatDuration(lastSettlement.simulationSecondsAdvanced)} simulated
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Cash Before → After</p>
                        <p className="mt-1 font-mono tabular-nums text-xs text-[var(--text-primary)]">
                          {formatMoney(lastSettlement.cashBefore, state.settings)} → {formatMoney(lastSettlement.cashAfter, state.settings)}
                        </p>
                      </div>
                      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Net Cash Δ</p>
                        <p
                          className={`mt-1 font-mono tabular-nums text-xs font-semibold ${
                            lastSettlement.netCashDelta.m < 0
                              ? 'text-[var(--led-critical)]'
                              : 'text-[var(--accent-gold-bright)]'
                          }`}
                        >
                          {formatSignedMoney(lastSettlement.netCashDelta, state.settings)}
                        </p>
                      </div>
                      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Revenue / Expenses</p>
                        <p className="mt-1 font-mono tabular-nums text-xs text-[var(--text-primary)]">
                          +{formatMoney(lastSettlement.revenueEarned, state.settings)} / -{formatMoney(lastSettlement.expensesPaid, state.settings)}
                        </p>
                      </div>
                      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">R&D Points Δ</p>
                        <p className="mt-1 font-mono tabular-nums text-xs text-[var(--text-primary)]">
                          +{formatCount(lastSettlement.researchPointsDelta, state.settings)} RP
                        </p>
                      </div>
                      <div className="rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                        <p className="text-[9px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Career Shift Δ</p>
                        <p className="mt-1 font-mono tabular-nums text-xs text-[var(--text-primary)]">
                          {lastSettlement.shiftSecondsAdvanced > 0 ? `+${formatDuration(lastSettlement.shiftSecondsAdvanced)}` : 'None'}
                        </p>
                      </div>
                    </div>

                    {lastSettlement.topContributors.length > 0 && (
                      <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                          Top Business Contributors
                        </p>
                        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                          {lastSettlement.topContributors.slice(0, 4).map((entry) => (
                            <div
                              key={entry.name}
                              className="flex items-center justify-between gap-2 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="truncate text-[var(--text-secondary)]">{entry.name}</span>
                              <span className="font-mono tabular-nums font-medium text-[var(--accent-gold-soft)]">
                                {formatSignedMoney(entry.netIncome, state.settings)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {recentSettlements.length > 1 && (
                    <div className="space-y-2">
                      <h4 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">
                        Recent Chrono Ledger ({recentSettlements.length})
                      </h4>
                      <div className="divide-y divide-[var(--border-subtle)] rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                        {recentSettlements.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-[var(--text-primary)]">{entry.label}</span>
                              <span className="ml-2 font-mono text-[10px] text-[var(--text-muted)]">
                                +{formatDuration(entry.simulationSecondsAdvanced)}
                              </span>
                            </div>
                            <span
                              className={`font-mono tabular-nums text-xs font-semibold ${
                                entry.netCashDelta.m < 0 ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold-bright)]'
                              }`}
                            >
                              {formatSignedMoney(entry.netCashDelta, state.settings)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </OverlayPortal>
  );
}
