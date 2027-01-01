import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Eye,
  Gift,
  Mail,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { findGiftDispatchMessageId } from '../engine/executiveInbox';
import { getPersonalFundsBalance } from '../engine/finance/core';
import {
  FOUNDER_GIFT_INTERVAL_MS,
  getAvailableFounderGiftValue,
  getAvailableFounderGifts,
  getFounderGiftCountdownMs,
} from '../engine/founderGifts';
import type {
  FounderGiftCategory,
  FounderGiftItem,
  GameState,
  NavTab,
} from '../engine/types';
import { formatUsd as formatBigNumUsd } from '../utils/format';
import { getFounderGiftImage } from './founderGiftVisuals';
import { LuxuryButton } from './ui/LuxuryButton';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface FounderGiftsViewProps {
  state: GameState;
  focusedGiftId?: string | null;
  unreadMailCount?: number;
  onOpenDispatchMail?: (messageId: string) => void;
  onRedeemGift: (giftId: string) => void;
  onRedeemAllGifts: () => void;
  onNavigate: (tab: NavTab) => void;
}

type VaultStatusFilter = 'AVAILABLE' | 'REDEEMED' | 'ALL';
type VaultCategoryFilter = 'ALL' | FounderGiftCategory;

const CATEGORY_FILTERS: readonly VaultCategoryFilter[] = [
  'ALL',
  'Luxury',
  'High-Value',
  'Antique',
  'Rare Collectible',
];

function formatUsd(value: number): string {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  });
}

function formatCountdown(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatDateTime(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

function GiftImageFrame({
  item,
  className = '',
}: {
  item: FounderGiftItem;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = getFounderGiftImage(item.visualKey);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center bg-[var(--bg-inset)] text-[var(--accent-gold-soft)] ${className}`}
      >
        <Gift className="h-7 w-7 stroke-[1.25]" aria-hidden="true" />
        <span className="mt-1.5 px-2 text-center text-[11px] text-[var(--text-muted)]">{item.category}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={item.name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

export function FounderGiftsView({
  state,
  focusedGiftId,
  unreadMailCount = 0,
  onOpenDispatchMail,
  onRedeemGift,
  onRedeemAllGifts,
  onNavigate,
}: FounderGiftsViewProps) {
  const [now, setNow] = useState(() => Date.now());
  const [statusFilter, setStatusFilter] = useState<VaultStatusFilter>('AVAILABLE');
  const [categoryFilter, setCategoryFilter] = useState<VaultCategoryFilter>('ALL');
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(focusedGiftId ?? null);
  const [confirmRedeemAll, setConfirmRedeemAll] = useState(false);
  const spotlightRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (focusedGiftId) {
      setSelectedGiftId(focusedGiftId);
      setStatusFilter('ALL');
      setCategoryFilter('ALL');
    }
  }, [focusedGiftId]);

  const vault = state.founderGifts;
  const allItems = useMemo(() => vault?.items ?? [], [vault?.items]);
  const availableItems = useMemo(() => getAvailableFounderGifts(vault), [vault]);
  const totalAvailableValue = useMemo(() => getAvailableFounderGiftValue(vault), [vault]);
  const personalFundsBalance = useMemo(() => getPersonalFundsBalance(state.personalFinance), [state.personalFinance]);
  const countdownMs = getFounderGiftCountdownMs(vault, now);
  const progressPct = Math.max(
    0,
    Math.min(100, ((FOUNDER_GIFT_INTERVAL_MS - countdownMs) / FOUNDER_GIFT_INTERVAL_MS) * 100)
  );

  useEffect(() => {
    if (availableItems.length === 0 && confirmRedeemAll) {
      setConfirmRedeemAll(false);
    }
  }, [availableItems.length, confirmRedeemAll]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [allItems, statusFilter, categoryFilter]);

  const spotlightItem = useMemo(() => {
    if (selectedGiftId) {
      const exact = allItems.find((item) => item.id === selectedGiftId);
      if (exact) return exact;
    }
    return filteredItems[0] ?? availableItems[0] ?? allItems[0] ?? null;
  }, [allItems, availableItems, filteredItems, selectedGiftId]);

  const dispatchMessageId = useMemo(
    () => (spotlightItem ? findGiftDispatchMessageId(state.executiveInbox, spotlightItem.id) : null),
    [state.executiveInbox, spotlightItem]
  );

  const nextAvailableGift = useMemo(() => {
    if (!spotlightItem) return availableItems[0] ?? null;
    return availableItems.find((item) => item.id !== spotlightItem.id) ?? null;
  }, [availableItems, spotlightItem]);

  const varianceUsd = spotlightItem
    ? spotlightItem.originalValueUsd - spotlightItem.acquisitionValueUsd
    : 0;
  const variancePct =
    spotlightItem && spotlightItem.acquisitionValueUsd > 0
      ? (varianceUsd / spotlightItem.acquisitionValueUsd) * 100
      : 0;

  const inspectPiece = (giftId: string) => {
    setSelectedGiftId(giftId);
    spotlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <div className="mx-auto w-full max-w-[1220px] space-y-5 pb-8 sm:space-y-6">
      {/* Header & Operational Telemetry Deck */}
      <LuxuryGlassCard as="header" variant="obsidian" className="relative overflow-hidden border-[var(--border-gold)]" contentClassName="p-4 sm:p-5">
        <img
          src={VISUAL_ASSETS.giftsPrivateVault}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[72%_46%] opacity-78"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.72) 48%, rgba(0,0,0,0.28) 100%), linear-gradient(180deg, rgba(0,0,0,0.16) 0%, rgba(0,0,0,0.76) 100%)',
          }}
          aria-hidden="true"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#D4AF37]/55 via-[#E8C875]/22 to-transparent"
        />
        <div className="relative flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
              Private Founder Endowment
            </p>
            <h1
              className="text-2xl font-medium tracking-wide text-[var(--accent-champagne)] [text-wrap:balance] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Beyond Vigintillion Gift
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
              A private vault for luxury timepieces, antiques, bullion, and collectibles. New pieces arrive every five minutes and redeem directly into personal income.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0">
            <LuxuryButton
              type="button"
              variant="obsidian"
              size="sm"
              onClick={() => onNavigate('inbox')}
              className="w-full sm:w-auto"
            >
              <Mail className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Executive Mail</span>
              {unreadMailCount > 0 && (
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">({unreadMailCount})</span>
              )}
            </LuxuryButton>

            {availableItems.length > 0 && !confirmRedeemAll && (
              <LuxuryButton
                type="button"
                variant="gold"
                size="sm"
                onClick={() => setConfirmRedeemAll(true)}
                className="w-full sm:w-auto"
              >
                <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Redeem All ({formatUsd(totalAvailableValue)})</span>
              </LuxuryButton>
            )}

            {availableItems.length > 0 && confirmRedeemAll && (
              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
                <LuxuryButton
                  type="button"
                  variant="gold"
                  size="sm"
                  onClick={() => {
                    onRedeemAllGifts();
                    setConfirmRedeemAll(false);
                  }}
                  className="w-full sm:w-auto"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Confirm All ({availableItems.length})</span>
                </LuxuryButton>
                <LuxuryButton
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmRedeemAll(false)}
                  className="w-full sm:w-auto"
                >
                  Cancel
                </LuxuryButton>
              </div>
            )}
          </div>
        </div>

        {/* Quiet 4-metric strip */}
        <div className="relative mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--border-subtle)] pt-3.5 sm:grid-cols-4 sm:gap-x-6">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <span>Next Delivery</span>
            </div>
            <div className="font-mono text-lg font-medium tabular-nums text-[var(--accent-champagne)] sm:text-xl">
              {formatCountdown(countdownMs)}
            </div>
            <div className="h-[2px] w-full overflow-hidden bg-[var(--border-subtle)]">
              <div
                className="h-full origin-left bg-[var(--accent-gold)] transition-transform duration-1000 ease-linear"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
          </div>

          <div className="space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-muted)]">In Vault</p>
            <p className="font-mono text-lg font-medium tabular-nums text-[var(--text-primary)] sm:text-xl">
              {availableItems.length} {availableItems.length === 1 ? 'piece' : 'pieces'}
            </p>
            <p className="text-[11px] tabular-nums text-[var(--text-muted)]">{vault?.totalDelivered ?? 0} delivered total</p>
          </div>

          <div className="space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Redeemable Value</p>
            <p className="font-mono text-lg font-medium tabular-nums text-[var(--accent-gold-bright)] sm:text-xl">
              {formatUsd(totalAvailableValue)}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Credits personal income</p>
          </div>

          <div className="space-y-0.5">
            <p className="text-[11px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Realized Income</p>
            <p className="font-mono text-lg font-medium tabular-nums text-[var(--text-primary)] sm:text-xl">
              {formatUsd(vault?.totalRedeemedUsd ?? 0)}
            </p>
            <p className="truncate text-[11px] tabular-nums text-[var(--text-muted)]">
              {vault?.totalRedeemedCount ?? 0} redeemed · {formatBigNumUsd(personalFundsBalance, state.settings)}
            </p>
          </div>
        </div>
      </LuxuryGlassCard>

      {/* Featured Accession Pedestal */}
      {spotlightItem && (
        <section
          ref={spotlightRef}
          aria-label="Featured gift details"
          className="grid grid-cols-1 items-stretch gap-5 border-b border-[var(--border-subtle)] pb-6 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-7"
        >
          <div className="overflow-hidden rounded-[8px] border border-[var(--border-gold)] bg-[var(--bg-surface)]">
            <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--bg-inset)] sm:aspect-[4/3] lg:aspect-square">
              <GiftImageFrame
                item={spotlightItem}
                className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.015]"
              />
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
                <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">{spotlightItem.accessionNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{spotlightItem.category}</span>
                <span aria-hidden="true">·</span>
                <span>{spotlightItem.rarity}</span>
                <span aria-hidden="true">·</span>
                <span className={spotlightItem.status === 'AVAILABLE' ? 'font-medium text-[var(--led-operational)]' : 'text-[var(--accent-gold)]'}>
                  {spotlightItem.status === 'AVAILABLE' ? 'In Vault' : 'Redeemed'}
                </span>
              </div>

              <h2
                className="text-xl font-medium leading-snug tracking-wide text-[var(--accent-champagne)] [text-wrap:balance] sm:text-2xl lg:text-3xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {spotlightItem.name}
              </h2>

              <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                {spotlightItem.description}
              </p>

              {/* Museum Accession Definition List */}
              <dl className="grid grid-cols-1 gap-x-8 border-t border-[var(--border-subtle)] pt-2 sm:grid-cols-2">
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Acquisition Value</dt>
                  <dd className="font-mono text-sm font-medium tabular-nums text-[var(--text-primary)]">
                    {formatUsd(spotlightItem.acquisitionValueUsd)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Original Value</dt>
                  <dd className="font-mono text-sm font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                    {formatUsd(spotlightItem.originalValueUsd)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Appraisal Variance</dt>
                  <dd className="font-mono text-sm tabular-nums text-[var(--text-secondary)]">
                    {varianceUsd >= 0 ? '+' : ''}
                    {formatUsd(varianceUsd)} ({variancePct >= 0 ? '+' : ''}
                    {variancePct.toFixed(1)}%)
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Origin</dt>
                  <dd className="text-right text-xs text-[var(--text-primary)] sm:text-sm">{spotlightItem.origin}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Period</dt>
                  <dd className="text-right text-xs text-[var(--text-primary)] sm:text-sm">{spotlightItem.era}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[var(--border-subtle)] py-2.5">
                  <dt className="text-xs text-[var(--text-muted)]">Received</dt>
                  <dd className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                    {formatDateTime(spotlightItem.deliveredAt)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col gap-3 pt-1 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                {spotlightItem.status === 'AVAILABLE' ? (
                  <LuxuryButton
                    type="button"
                    variant="gold"
                    size="md"
                    onClick={() => onRedeemGift(spotlightItem.id)}
                    className="w-full sm:w-auto"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Redeem for {formatUsd(spotlightItem.originalValueUsd)}</span>
                  </LuxuryButton>
                ) : (
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-sm text-[var(--led-operational)]">
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Redeemed to personal income
                        {spotlightItem.redeemedAt ? ` · ${formatDateTime(spotlightItem.redeemedAt)}` : ''}
                      </span>
                    </div>
                    {spotlightItem.financialTransactionId && (
                      <div className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        Receipt: {(() => { try { return decodeURIComponent(spotlightItem.financialTransactionId!); } catch { return spotlightItem.financialTransactionId; } })()}
                      </div>
                    )}
                  </div>
                )}

                {spotlightItem.status === 'REDEEMED' && nextAvailableGift && (
                  <LuxuryButton
                    type="button"
                    variant="obsidian"
                    size="sm"
                    onClick={() => {
                      setSelectedGiftId(nextAvailableGift.id);
                      setStatusFilter('AVAILABLE');
                      setCategoryFilter('ALL');
                    }}
                    className="border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-champagne)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Next available piece</span>
                  </LuxuryButton>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => {
                    if (dispatchMessageId && onOpenDispatchMail) {
                      onOpenDispatchMail(dispatchMessageId);
                    } else {
                      onNavigate('inbox');
                    }
                  }}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-champagne)]"
                >
                  <Mail className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span>{dispatchMessageId ? 'Dispatch mail' : 'Executive Mail'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-champagne)]"
                >
                  <span>Profile</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('banking')}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-champagne)]"
                >
                  <span>Bank Ledger</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Vault Collection Controls */}
      <section aria-label="Vault collection" className="space-y-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-3 gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1 sm:flex sm:w-auto sm:items-center">
            {([
              { id: 'AVAILABLE', label: `Available (${availableItems.length})` },
              { id: 'REDEEMED', label: `Redeemed (${allItems.length - availableItems.length})` },
              { id: 'ALL', label: `All (${allItems.length})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={statusFilter === tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-9 cursor-pointer rounded-[6px] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-3.5 ${
                  statusFilter === tab.id
                    ? 'border border-[var(--border-gold)] bg-[var(--nav-active-bg)] text-[var(--accent-champagne)]'
                    : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Filter collection by category"
          >
            {CATEGORY_FILTERS.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={categoryFilter === category}
                onClick={() => setCategoryFilter(category)}
                className={`min-h-9 shrink-0 cursor-pointer rounded-[6px] border px-3 py-1 text-xs whitespace-nowrap transition-colors ${
                  categoryFilter === category
                    ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                }`}
              >
                {category === 'ALL' ? 'All Categories' : category}
              </button>
            ))}
          </div>
        </div>

        {/* Gallery Grid */}
        {filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-10 text-center">
            <Gift className="h-8 w-8 stroke-[1.25] text-[var(--accent-gold)]" aria-hidden="true" />
            <h3
              className="mt-3 text-lg text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {statusFilter === 'AVAILABLE' && categoryFilter === 'ALL'
                ? 'Your vault is momentarily clear'
                : 'No matching pieces found'}
            </h3>
            <p className="mt-1.5 max-w-md text-xs text-[var(--text-muted)] sm:text-sm">
              {statusFilter === 'AVAILABLE' && categoryFilter === 'ALL'
                ? `The next authenticated piece from the Founder arrives in ${formatCountdown(countdownMs)}.`
                : 'Adjust your status or category filter to inspect other items in the archive.'}
            </p>
            {(categoryFilter !== 'ALL' || statusFilter !== 'ALL') && allItems.length > 0 && (
              <LuxuryButton
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  setCategoryFilter('ALL');
                  setStatusFilter(availableItems.length > 0 ? 'AVAILABLE' : 'ALL');
                }}
              >
                Reset filters
              </LuxuryButton>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {filteredItems.map((item) => {
              const selected = spotlightItem?.id === item.id;
              return (
                <article
                  key={item.id}
                  className={`group flex flex-row overflow-hidden rounded-[8px] border bg-[var(--bg-surface)] transition-colors sm:flex-col ${
                    selected
                      ? 'border-[var(--border-gold)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-gold)]'
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`Inspect ${item.name}`}
                    onClick={() => inspectPiece(item.id)}
                    className="relative w-28 shrink-0 cursor-pointer overflow-hidden bg-[var(--bg-inset)] text-left focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)] sm:aspect-[4/3] sm:w-full"
                  >
                    <GiftImageFrame
                      item={item}
                      className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.015]"
                    />
                    {selected && (
                      <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-gold)] bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-[#E8C875]">
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Spotlight</span>
                      </span>
                    )}
                  </button>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5 p-3 sm:gap-3.5 sm:p-4">
                    <button
                      type="button"
                      onClick={() => inspectPiece(item.id)}
                      className="min-w-0 cursor-pointer space-y-1 text-left focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
                    >
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.rarity}</span>
                        {item.status === 'REDEEMED' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[var(--led-operational)]">Redeemed</span>
                          </>
                        )}
                      </div>

                      <h3
                        className="line-clamp-2 text-sm font-medium leading-snug text-[var(--accent-champagne)] sm:text-base"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {item.name}
                      </h3>

                      <p className="hidden line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)] sm:block">
                        {item.description}
                      </p>
                    </button>

                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5 sm:space-y-2.5 sm:pt-3">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Acquired</p>
                          <p className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                            {formatUsd(item.acquisitionValueUsd)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Original Value</p>
                          <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                            {formatUsd(item.originalValueUsd)}
                          </p>
                        </div>
                      </div>

                      {item.status === 'AVAILABLE' ? (
                        <LuxuryButton
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => onRedeemGift(item.id)}
                          className="w-full border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)] hover:text-[var(--bv-on-gold)] sm:min-h-10"
                        >
                          <span className="sm:hidden">Redeem</span>
                          <span className="hidden sm:inline">Redeem to Personal Income</span>
                        </LuxuryButton>
                      ) : (
                        <div className="flex min-h-9 items-center justify-center text-[11px] text-[var(--text-muted)]">
                          Credited {item.redeemedAt ? formatDateTime(item.redeemedAt) : 'to personal account'}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
