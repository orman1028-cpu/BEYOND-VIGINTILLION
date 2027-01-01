import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Heart,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import type { ChronoSettlementRecord, GameState, ShopInventoryEntry } from '../engine/types';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import {
  SHOP_CATEGORIES,
  SHOP_OFFERS,
  getCorporateRevenueEngineIndicativePrice,
  getDefaultShopPaymentAccountCode,
  getShopInventoryStatus,
  getShopOfferPriceUsd,
  getShopPaymentAccounts,
  getShopPreviewProducts,
  getShopProduct,
  getShopTargetOptions,
  hasShopEntitlement,
  quoteShopOffer,
  type ShopContext,
} from '../engine/shop';
import { previewChronoBoost } from '../engine/chronoBoost';
import { ZERO, fromNumber, gt, gte } from '../engine/bigNum';
import { formatCount, formatDuration, formatMoney, formatUsd } from '../utils/format';
import { getEnterprise } from '../engine/workforceEnterprise';
import { RESEARCH_NODE_MAP } from '../engine/data/research';
import { JOB_ROLES } from '../engine/workforce';
import { BUSINESS_MAP } from '../engine/data/industries';
import { OverlayPortal } from './ui/OverlayPortal';
import { useOverlayFocus } from './ui/useOverlayFocus';

export interface ShopActionFeedback {
  ok: boolean;
  message: string;
  settlement?: ChronoSettlementRecord;
}

interface ShopViewProps {
  state: GameState;
  context: ShopContext | null;
  onPurchase: (offerId: string, accountCode: string, targetId?: string) => ShopActionFeedback;
  onBuyAndActivate?: (offerId: string, accountCode: string, targetId?: string) => ShopActionFeedback;
  onToggleFavorite: (offerId: string) => void;
  onActivateItem: (itemId: string) => ShopActionFeedback;
  onArchiveCompleted?: () => ShopActionFeedback;
  onCancelService: (itemId: string) => ShopActionFeedback;
  onEquipCosmetic: (itemId: string | null) => void;
  onOpenChronoConsole?: () => void;
  onReturn: () => void;
}

// The central Shop is the single checkout surface for direct and contextual module entry points.
type ShopSection = 'discover' | 'favorites' | 'active-services' | 'inventory' | 'history';

const OFFERS_PER_PAGE = 9;

const formatRemainingSimulationTime = (seconds: number): string => {
  const remaining = Math.max(0, Math.ceil(seconds));
  const days = Math.floor(remaining / 86_400);
  const hours = Math.floor((remaining % 86_400) / 3_600);
  const minutes = Math.floor((remaining % 3_600) / 60);
  const parts = [
    days > 0 ? days + 'd' : '',
    hours > 0 ? hours + 'h' : '',
    minutes > 0 ? minutes + 'm' : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : '<1m';
};

export function ShopView({
  state,
  context,
  onPurchase,
  onBuyAndActivate,
  onToggleFavorite,
  onActivateItem,
  onArchiveCompleted,
  onCancelService,
  onEquipCosmetic,
  onOpenChronoConsole,
  onReturn,
}: ShopViewProps) {
  const [section, setSection] = useState<ShopSection>('discover');
  const [confirmCancelItemId, setConfirmCancelItemId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState(context?.categoryId ?? 'all');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [page, setPage] = useState(1);
  const [selectedOfferId, setSelectedOfferId] = useState<string | null>(
    context?.offerId ?? context?.productId ?? null
  );
  const [accountCode, setAccountCode] = useState(
    () => getDefaultShopPaymentAccountCode(state) ?? ''
  );
  const [targetId, setTargetId] = useState(context?.targetId ?? '');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [notice, setNotice] = useState('');
  const [hideArchived, setHideArchived] = useState(true);

  const shop = state.shop;
  const selectedOffer = SHOP_OFFERS.find((offer) => offer.id === selectedOfferId) ?? null;
  const selectedProduct = selectedOffer ? getShopProduct(selectedOffer.productId) : undefined;
  const defaultPersonalAccounts = useMemo(() => getShopPaymentAccounts(state), [state]);
  const personalBalanceSummary = useMemo(() => {
    const defaultCode = getDefaultShopPaymentAccountCode(state);
    const chosen =
      defaultPersonalAccounts.find((a) => a.accountCode === defaultCode) ??
      defaultPersonalAccounts[0];
    return chosen ? { label: chosen.label, balance: chosen.availableBalance } : null;
  }, [defaultPersonalAccounts, state]);

  const accounts = useMemo(
    () => getShopPaymentAccounts(state, selectedProduct?.payerPolicy),
    [state, selectedProduct?.payerPolicy]
  );
  const selectedAccount = accounts.find((account) => account.accountCode === accountCode) ?? accounts[0];
  const targetOptions = useMemo(
    () => (selectedProduct ? getShopTargetOptions(state, selectedProduct) : []),
    [state, selectedProduct?.id]
  );
  const quote = useMemo(
    () =>
      selectedOffer && selectedAccount
        ? quoteShopOffer(state, selectedOffer.id, selectedAccount.accountCode, targetId || undefined)
        : null,
    [state, selectedOffer, selectedAccount, targetId]
  );
  const offerDetailsRef = useRef<HTMLDivElement | null>(null);
  const offerDetailsOpen = Boolean(selectedOffer && selectedProduct);
  const purchaseConfirmationRef = useRef<HTMLDivElement | null>(null);
  const purchaseConfirmationOpen =
    confirming && Boolean(selectedOffer && selectedProduct && quote?.ok);

  useOverlayFocus({
    open: offerDetailsOpen,
    containerRef: offerDetailsRef,
    onClose: () => {
      setConfirming(false);
      setSelectedOfferId(null);
    },
  });
  useOverlayFocus({
    open: purchaseConfirmationOpen,
    containerRef: purchaseConfirmationRef,
    onClose: () => setConfirming(false),
  });

  useEffect(() => {
    if (context?.categoryId) setCategoryId(context.categoryId);
    if (context?.offerId) {
      setSection('discover');
      setSelectedOfferId(context.offerId);
    } else if (context?.productId) {
      const match = SHOP_OFFERS.find((offer) => offer.productId === context.productId);
      if (match) {
        setSection('discover');
        setSelectedOfferId(match.id);
      }
    }
    if (context?.targetId) setTargetId(context.targetId);
  }, [context?.categoryId, context?.offerId, context?.productId, context?.targetId]);

  useEffect(() => {
    if (!accounts.length) {
      setAccountCode('');
      return;
    }
    if (!accounts.some((account) => account.accountCode === accountCode)) {
      setAccountCode(
        getDefaultShopPaymentAccountCode(state, selectedProduct?.payerPolicy) ??
          accounts[0].accountCode
      );
    }
  }, [accounts, accountCode, state, selectedProduct?.payerPolicy]);

  useEffect(() => {
    if (!selectedProduct?.targetPolicy) {
      if (targetId) setTargetId('');
      return;
    }
    if (!targetOptions.some((option) => option.id === targetId)) {
      setTargetId(targetOptions[0]?.id ?? '');
    }
  }, [selectedProduct?.id, selectedProduct?.targetPolicy, targetOptions, targetId]);

  useEffect(() => {
    if (confirming && (!selectedOffer || !selectedProduct || !quote?.ok)) {
      setConfirming(false);
    }
  }, [confirming, selectedOffer?.id, selectedProduct?.id, quote?.ok]);

  // Reset pagination whenever filters/tab change
  useEffect(() => {
    setPage(1);
  }, [section, categoryId, search, sortMode]);

  const categoryNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of SHOP_CATEGORIES) map[c.id] = c.name;
    return map;
  }, []);

  const premiumModulePreviews = useMemo(() => {
    if (section !== 'discover') return [];
    const query = search.trim().toLowerCase();
    return getShopPreviewProducts().filter((product) => {
      const matchesCategory = categoryId === 'all' || product.categoryId === categoryId;
      const searchable = [
        product.name,
        product.description,
        ...(product.featureHighlights ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return matchesCategory && (!query || searchable.includes(query));
    });
  }, [section, categoryId, search]);

  const unpublishedCategories = useMemo(() => {
    const previews = getShopPreviewProducts();
    return SHOP_CATEGORIES.filter(
      (category) =>
        !SHOP_OFFERS.some((offer) => getShopProduct(offer.productId)?.categoryId === category.id) &&
        !previews.some((product) => product.categoryId === category.id)
    );
  }, []);

  const favoriteIds = shop?.favoriteOfferIds ?? [];
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const enrichedOffers = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = [];
    for (const offer of SHOP_OFFERS) {
      const product = getShopProduct(offer.productId);
      if (!product) continue;
      const matchesCategory = categoryId === 'all' || product.categoryId === categoryId;
      if (!matchesCategory) continue;
      const matchesFavorite = section !== 'favorites' || favoriteSet.has(offer.id);
      if (!matchesFavorite) continue;
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        offer.recommendation.toLowerCase().includes(query);
      if (!matchesSearch) continue;
      const priceUsd = getShopOfferPriceUsd(offer.productId) ?? 0;
      const priceBn = fromNumber(priceUsd);
      const isOwned =
        product.kind === 'entitlement'
          ? hasShopEntitlement(state, product.id)
          : product.kind === 'personal_asset'
            ? (state.shop?.inventory ?? []).some((i) => i.productId === product.id)
            : false;
      const canAfford = personalBalanceSummary
        ? gte(personalBalanceSummary.balance, priceBn)
        : false;
      list.push({
        offer,
        product,
        categoryName: categoryNameMap[product.categoryId] ?? 'Shop',
        priceUsd,
        priceBn,
        isFavorite: favoriteSet.has(offer.id),
        isOwned,
        canAfford,
      });
    }
    return list.sort((a, b) => {
      if (sortMode === 'featured' && a.offer.featured !== b.offer.featured) {
        return Number(b.offer.featured) - Number(a.offer.featured);
      }
      if (sortMode === 'price-asc' && a.priceUsd !== b.priceUsd) return a.priceUsd - b.priceUsd;
      if (sortMode === 'price-desc' && a.priceUsd !== b.priceUsd) return b.priceUsd - a.priceUsd;
      return a.offer.id.localeCompare(b.offer.id);
    });
  }, [categoryId, search, section, favoriteSet, sortMode, categoryNameMap, state, personalBalanceSummary]);

  const totalPages = Math.max(1, Math.ceil(enrichedOffers.length / OFFERS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const paginatedOffers = useMemo(() => {
    const start = (safePage - 1) * OFFERS_PER_PAGE;
    return enrichedOffers.slice(start, start + OFFERS_PER_PAGE);
  }, [enrichedOffers, safePage]);

  const inventory = shop?.inventory ?? [];
  const receipts = shop?.receipts ?? [];
  const currentWorldSeconds = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  const archivedCount = useMemo(
    () => inventory.filter((item) => item.status === 'ARCHIVED').length,
    [inventory]
  );
  const archivableCount = useMemo(
    () =>
      inventory.filter((item) => {
        if (item.kind !== 'service') return false;
        const st = getShopInventoryStatus(item, currentWorldSeconds);
        return st === 'COMPLETED' || st === 'EXPIRED' || st === 'CANCELLED';
      }).length,
    [inventory, currentWorldSeconds]
  );
  const visibleInventory = useMemo(
    () => (hideArchived ? inventory.filter((item) => item.status !== 'ARCHIVED') : inventory),
    [inventory, hideArchived]
  );
  const chronoPreview = useMemo(
    () => (selectedProduct?.id === 'chrono-boost' ? previewChronoBoost(state, 60) : null),
    [state, selectedProduct?.id]
  );
  const activeServices = useMemo(
    () =>
      inventory.filter(
        (item) =>
          item.kind === 'service' &&
          getShopInventoryStatus(item, currentWorldSeconds) === 'ACTIVE' &&
          (item.service?.kind === 'resilience' || item.service?.kind === 'automation_capacity')
      ),
    [inventory, currentWorldSeconds]
  );
  const featuredCount = useMemo(() => SHOP_OFFERS.filter((o) => o.featured).length, []);
  const hasActiveFilters = search.trim().length > 0 || categoryId !== 'all';

  const handlePurchase = () => {
    if (!selectedOffer || !selectedAccount || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = onPurchase(selectedOffer.id, selectedAccount.accountCode, targetId || undefined);
      setConfirming(false);
      setNotice(result.message);
      if (result.ok) {
        setSection('inventory');
        setSelectedOfferId(null);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleBuyAndActivate = () => {
    if (!selectedOffer || !selectedAccount || !onBuyAndActivate || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = onBuyAndActivate(
        selectedOffer.id,
        selectedAccount.accountCode,
        targetId || undefined
      );
      setConfirming(false);
      setNotice(result.message);
      if (result.ok) {
        setSelectedOfferId(null);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleActivateItem = (itemId: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = onActivateItem(itemId);
      setNotice(result.message);
      if (result.ok) setSection('inventory');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleArchiveCompleted = () => {
    if (!onArchiveCompleted || submittingRef.current) return;
    const result = onArchiveCompleted();
    setNotice(result.message);
  };

  const handleCancelService = (itemId: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = onCancelService(itemId);
      setNotice(result.message);
      if (result.ok) setConfirmCancelItemId(null);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRenewService = (item: ShopInventoryEntry) => {
    const matchingOffer = SHOP_OFFERS.find((offer) => offer.id === item.offerId);
    if (
      !matchingOffer ||
      (item.service?.kind !== 'resilience' && item.service?.kind !== 'automation_capacity')
    ) {
      setNotice('The original offer is no longer available for renewal.');
      return;
    }
    setSection('discover');
    setCategoryId(item.categoryId);
    setSelectedOfferId(item.offerId);
    setTargetId(
      item.target?.id ??
        (item.service.kind === 'resilience' ? item.service.sectorId : 'player-parent-entity')
    );
    setConfirming(false);
    setConfirmCancelItemId(null);
    setNotice('Review the current quote and confirm a new purchase to renew this service.');
  };

  const renderServiceDetails = (item: ShopInventoryEntry) => {
    const service = item.service;
    if (!service) return null;
    if (service.kind === 'chrono_boost') {
      return (
        <p className="mt-3 text-[11px] leading-5 text-[var(--text-secondary)]">
          One-use voucher · {service.simulationSeconds} simulation seconds ·{' '}
          {service.secondsAdvanced ?? 0} seconds consumed. Every step uses the normal engine tick
          and its financial journals.
        </p>
      );
    }
    if (service.kind === 'research_acceleration') {
      return (
        <p className="mt-3 text-[11px] leading-5 text-[var(--text-secondary)]">
          Project: {RESEARCH_NODE_MAP[service.projectId]?.name ?? service.projectId} ·{' '}
          {service.bonusLabSeconds / 60} lab minutes · Actual company operating cost:{' '}
          {formatUsd(fromNumber(service.corporateCostUsd), state.settings)}.
        </p>
      );
    }
    if (service.kind === 'automation_capacity') {
      return (
        <p className="mt-3 text-[11px] leading-5 text-[var(--text-secondary)]">
          Review cadence: {service.reviewIntervalSeconds / 3600} simulated hours · Expires at
          simulation time {Math.floor(service.expiresAtWorldSeconds).toLocaleString()} seconds. It
          does not change role authority, executive autonomy or governance policy.
        </p>
      );
    }
    if (service.kind === 'workforce_sourcing') {
      const candidates = getEnterprise(state).candidates.filter((candidate) =>
        service.candidateIds.includes(candidate.id)
      );
      return (
        <div className="mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
          <p>
            Added {service.candidateIds.length} candidate(s) to{' '}
            {BUSINESS_MAP[service.businessId]?.name ?? service.businessId} ·{' '}
            {JOB_ROLES[service.roleId]?.name ?? service.roleId}. No candidate was hired
            automatically.
          </p>
          {candidates.map((candidate) => (
            <p key={candidate.id} className="font-mono text-[10.5px] text-[var(--text-muted)]">
              {candidate.fullName} · {candidate.tierId ?? 'standard'} · {candidate.stage}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const renderReportFacts = (item: ShopInventoryEntry) =>
    item.report ? (
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {item.report.facts.map((fact) => (
          <div
            key={fact.label}
            className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2"
          >
            <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {fact.label}
            </p>
            <p className="mt-0.5 break-words text-xs font-medium text-[var(--text-primary)]">
              {fact.value}
            </p>
          </div>
        ))}
      </div>
    ) : null;

  const tabs = [
    { id: 'discover' as const, label: 'Discover', count: SHOP_OFFERS.length, Icon: ShoppingBag },
    { id: 'favorites' as const, label: 'Favorites', count: favoriteIds.length, Icon: Star },
    {
      id: 'active-services' as const,
      label: 'Active',
      count: activeServices.length,
      Icon: RefreshCw,
    },
    { id: 'inventory' as const, label: 'Inventory', count: visibleInventory.length, Icon: Package },
    { id: 'history' as const, label: 'History', count: receipts.length, Icon: Clock3 },
  ];

  return (
    <div className="space-y-4 max-w-6xl mx-auto" data-testid="shop-module">
      {/* Compact Private Salon Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[96px]"
        imageSrc={VISUAL_ASSETS.restaurantLuxury}
        imageAlt="Private luxury hospitality salon in dark Nero Marquina marble and warm gold lighting"
        objectPosition="66% 48%"
        kicker="Private Salon · Commerce"
        title="Shop & Personal Commerce"
        description="Personal marketplace for reports, operational services, and founder assets."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {context?.returnTo && (
              <button
                type="button"
                onClick={onReturn}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] border border-white/20 bg-black/60 px-3.5 text-xs font-medium text-[var(--text-secondary)] backdrop-blur-sm hover:border-[var(--border-gold)] hover:text-[var(--accent-champagne)] cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to module</span>
              </button>
            )}
            {onOpenChronoConsole && (
              <button
                type="button"
                onClick={onOpenChronoConsole}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[6px] border border-[var(--border-gold-strong)] bg-black/65 px-3.5 text-xs font-semibold text-[var(--accent-champagne)] backdrop-blur-sm hover:border-[var(--accent-gold)] hover:bg-black/80 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Zap className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Chrono Command</span>
              </button>
            )}
          </div>
        }
      />

      {/* Personal Commerce Telemetry Strip */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]"
        aria-label="Personal commerce summary"
      >
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)] truncate">
            {personalBalanceSummary ? personalBalanceSummary.label : 'Personal Funds'}
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)] truncate">
            {personalBalanceSummary
              ? formatUsd(personalBalanceSummary.balance, state.settings)
              : '$0'}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Catalog Offers
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {SHOP_OFFERS.length}{' '}
            <span className="text-[11px] font-normal text-[var(--text-muted)]">
              ({featuredCount} featured)
            </span>
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Active Services
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {activeServices.length}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-4 py-2.5 min-w-0">
          <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
            Owned / Receipts
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">
            {inventory.length}{' '}
            <span className="text-[11px] font-normal text-[var(--text-muted)]">
              / {receipts.length}
            </span>
          </div>
        </div>
      </div>

      {/* Balanced 5-Tab Bar with Live Counts */}
      <nav
        aria-label="Shop sections"
        className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5"
      >
        {tabs.map(({ id, label, count, Icon }) => {
          const isActive = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id);
                setSelectedOfferId(null);
                setConfirming(false);
              }}
              aria-pressed={isActive}
              className={`last:col-span-2 sm:last:col-span-1 inline-flex min-h-[40px] sm:flex-1 items-center justify-center gap-2 border px-3 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)] text-[var(--accent-gold-bright)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-default)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              <span
                className={`font-mono tabular-nums text-[10.5px] ${
                  isActive ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </nav>

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 border border-[var(--border-gold)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          <span className="min-w-0 flex-1">{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {(section === 'discover' || section === 'favorites') && (
        <div className="space-y-4">
          {/* Unified Filter Toolbar */}
          <div className="flex flex-col lg:flex-row gap-2.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            <label className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reports, services, and founder assets"
                className="min-h-[40px] w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-9 pr-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-gold)]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center shrink-0">
              <label className="relative lg:w-52 min-w-0">
                <span className="sr-only">Filter Shop category</span>
                <select
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                  className="min-h-[40px] w-full appearance-none border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 pr-8 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
                >
                  <option value="all">All categories</option>
                  {SHOP_CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
              </label>

              <label className="relative lg:w-44 min-w-0">
                <span className="sr-only">Sort offers</span>
                <select
                  value={sortMode}
                  onChange={(event) => setSortMode(event.target.value as typeof sortMode)}
                  className="min-h-[40px] w-full appearance-none border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 pr-8 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
                >
                  <option value="featured">Featured first</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryId('all');
                  }}
                  className="col-span-2 lg:col-span-1 min-h-[40px] border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {onOpenChronoConsole && categoryId === 'time_acceleration' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4">
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                  Chrono Command Center
                </p>
                <h2 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                  Live 2×/3× Overclock & 15m–4h Deterministic Time Warps
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Includes 1 daily free Chrono charge, live speed multipliers, pre-activation
                  previews, and exact financial settlements.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenChronoConsole}
                className="min-h-[40px] shrink-0 border border-[var(--border-gold)] bg-[var(--accent-gold)] px-4 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer whitespace-nowrap"
              >
                Open Chrono Command
              </button>
            </div>
          )}

          {premiumModulePreviews.length > 0 && (
            <section className="space-y-2.5" aria-labelledby="premium-module-preview-title">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <h2
                  id="premium-module-preview-title"
                  className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-gold)]"
                >
                  Premium Capability Previews
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Preview catalogue · Not purchasable yet
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {premiumModulePreviews.map((product) => {
                  const owned = hasShopEntitlement(state, product.id);
                  return (
                    <article
                      key={product.id}
                      className="border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          Premium Gameplay Module
                        </span>
                        <span className="border border-[var(--border-gold)] px-2 py-0.5 text-[10.5px] uppercase tracking-[0.1em] text-[var(--accent-gold-bright)]">
                          {owned ? 'Owned' : 'Preview only'}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {product.name}
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                          {product.description}
                        </p>
                      </div>
                      {(product.featureHighlights ?? []).length > 0 && (
                        <div className="grid gap-1">
                          {(product.featureHighlights ?? []).map((feature) => (
                            <p
                              key={feature}
                              className="flex items-start gap-2 text-[11px] leading-4 text-[var(--text-secondary)]"
                            >
                              <Check
                                className="mt-0.5 h-3 w-3 shrink-0 text-[var(--accent-gold)]"
                                aria-hidden="true"
                              />
                              <span>{feature}</span>
                            </p>
                          ))}
                        </div>
                      )}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {owned
                            ? 'Owned by this player profile.'
                            : 'Indicative price: ' +
                              formatUsd(
                                fromNumber(getCorporateRevenueEngineIndicativePrice() ?? 0),
                                state.settings
                              )}
                        </p>
                        <button
                          type="button"
                          disabled
                          className="min-h-[36px] shrink-0 border border-[var(--border-subtle)] px-3 text-[11px] font-semibold text-[var(--text-muted)] disabled:cursor-not-allowed"
                        >
                          {owned ? 'Owned' : 'Preview only'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Compact Catalog Grid */}
          {paginatedOffers.length > 0 ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {paginatedOffers.map(
                  ({ offer, product, categoryName, priceBn, isFavorite, isOwned, canAfford }) => {
                    const isSelected = selectedOfferId === offer.id;
                    return (
                      <article
                        key={offer.id}
                        className={`flex h-full flex-col border p-4 transition-colors ${
                          isSelected
                            ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)]'
                            : isOwned
                              ? 'border-[var(--border-gold)] bg-[var(--bg-surface)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-gold-strong)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--accent-gold)]">
                            {product.kind === 'report' ? (
                              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{categoryName}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isOwned && (
                              <span className="inline-flex items-center gap-1 border border-[var(--border-gold)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-gold-bright)]">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Owned
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(offer.id)}
                              aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                              aria-pressed={isFavorite}
                              className={`inline-flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-inset)] cursor-pointer transition-colors ${
                                isFavorite
                                  ? 'border-[var(--border-gold)] text-[var(--accent-gold-bright)]'
                                  : 'text-[var(--text-muted)] hover:border-[var(--border-default)] hover:text-[var(--accent-gold)]'
                              }`}
                            >
                              <Heart
                                className="h-3.5 w-3.5"
                                fill={isFavorite ? 'currentColor' : 'none'}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>

                        <h2
                          className="mt-2.5 text-sm sm:text-[15px] font-semibold leading-snug text-[var(--text-primary)]"
                          style={{ fontFamily: 'var(--font-display)' }}
                        >
                          {product.name}
                        </h2>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {product.description}
                        </p>

                        <div className="mt-auto pt-3">
                          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                            <div className="min-w-0">
                              <div className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
                                {formatUsd(priceBn, state.settings)}
                              </div>
                              {!isOwned && !canAfford && (
                                <div className="text-[10.5px] text-[var(--text-muted)]">
                                  Insufficient personal funds
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOfferId(offer.id);
                                setConfirming(false);
                              }}
                              className={`min-h-[38px] shrink-0 border px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isOwned
                                  ? 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]'
                                  : product.id === 'corporate-revenue-economics-engine' && canAfford
                                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)]'
                                    : 'border-[var(--border-gold)] bg-[var(--bg-elevated)] text-[var(--accent-champagne)] hover:border-[var(--accent-gold)]'
                              }`}
                            >
                              {isOwned
                                ? 'Details'
                                : product.id === 'corporate-revenue-economics-engine'
                                  ? 'Buy now'
                                  : 'View details'}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  }
                )}
              </div>

              {/* Pagination bar */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs">
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                    Showing {(safePage - 1) * OFFERS_PER_PAGE + 1}–
                    {Math.min(safePage * OFFERS_PER_PAGE, enrichedOffers.length)} of{' '}
                    {enrichedOffers.length} offers
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer hover:border-[var(--border-gold)]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      Prev
                    </button>
                    <span className="font-mono tabular-nums text-[var(--text-secondary)] px-1">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer hover:border-[var(--border-gold)]"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            premiumModulePreviews.length === 0 && (
              <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
                {section === 'favorites'
                  ? 'No favorite offers saved yet. Save products from Discover to track them here.'
                  : 'No offers match this search. Select another category or clear your filters.'}
              </div>
            )
          )}

          {section === 'discover' && unpublishedCategories.length > 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Upcoming categories:{' '}
              {unpublishedCategories.map((category) => category.name).join(' · ')}
            </p>
          )}
        </div>
      )}

      {offerDetailsOpen && selectedOffer && selectedProduct && (
        <OverlayPortal>
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/85 p-3 backdrop-blur-sm sm:p-6"
            role="presentation"
          >
            <div
              ref={offerDetailsRef}
              role="dialog"
              tabIndex={-1}
              aria-modal="true"
              aria-labelledby="shop-offer-details-title"
              aria-describedby="shop-offer-details-description"
              className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-xl space-y-4 overflow-y-auto overscroll-contain border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-6"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div className="min-w-0">
                  <p className="text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                    Offer details
                  </p>
                  <h2
                    id="shop-offer-details-title"
                    className="mt-1 text-lg font-semibold text-[var(--accent-champagne)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {selectedProduct.name}
                  </h2>
                  <p
                    id="shop-offer-details-description"
                    className="mt-1.5 text-xs leading-5 text-[var(--text-secondary)]"
                  >
                    {selectedProduct.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedOfferId(null)}
                  aria-label="Close offer details"
                  className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center border border-[var(--border-subtle)] text-lg text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="space-y-2.5 border-b border-[var(--border-subtle)] pb-3 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Offer type</span>
                  <span className="text-right text-[var(--text-primary)]">
                    {selectedProduct.kind === 'report'
                      ? 'Instant report'
                      : selectedProduct.kind === 'service'
                        ? 'Domain service'
                        : selectedProduct.kind === 'entitlement'
                          ? 'Complete capability (16 groups)'
                          : 'Permanent personal asset'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Personal Shop fee</span>
                  <strong className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                    {formatUsd(
                      fromNumber(getShopOfferPriceUsd(selectedOffer.productId) ?? 0),
                      state.settings
                    )}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Payer</span>
                  <span className="text-right text-[var(--text-primary)]">
                    Selected personal account
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[var(--text-muted)]">Fulfillment</span>
                  <span className="text-right text-[var(--text-primary)]">
                    {selectedProduct.kind === 'report'
                      ? 'Saved report snapshot'
                      : selectedProduct.kind === 'service'
                        ? 'Canonical domain engine'
                        : selectedProduct.kind === 'entitlement'
                          ? 'Autonomous engine (1 permanent license)'
                          : 'Founder cosmetic inventory'}
                  </span>
                </div>
              </div>

              {selectedProduct.featureHighlights && selectedProduct.featureHighlights.length > 0 && (
                <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
                  <p className="text-[10.5px] uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                    Included in 1 permanent license
                  </p>
                  <ul className="space-y-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {selectedProduct.featureHighlights.map((highlight) => (
                      <li key={highlight} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--accent-gold-bright)]"
                          aria-hidden="true"
                        />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedProduct.targetPolicy && (
                <label className="block text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Target
                  <select
                    value={targetId}
                    onChange={(event) => {
                      setTargetId(event.target.value);
                      setConfirming(false);
                    }}
                    disabled={!targetOptions.length}
                    className="mt-1.5 min-h-[42px] w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs normal-case tracking-normal text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
                  >
                    {targetOptions.length ? (
                      targetOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))
                    ) : (
                      <option value="">No eligible target</option>
                    )}
                  </select>
                </label>
              )}

              <label className="block text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                {selectedProduct.payerPolicy === 'PERSONAL_SAVINGS'
                  ? 'Personal Savings account'
                  : 'Pay from'}
                <select
                  value={selectedAccount?.accountCode ?? ''}
                  onChange={(event) => setAccountCode(event.target.value)}
                  disabled={!accounts.length}
                  className="mt-1.5 min-h-[42px] w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs normal-case tracking-normal text-[var(--text-primary)] outline-none focus:border-[var(--accent-gold)]"
                >
                  {accounts.map((account) => (
                    <option key={account.accountCode} value={account.accountCode}>
                      {account.label} · {formatUsd(account.availableBalance, state.settings)}
                    </option>
                  ))}
                </select>
              </label>

              {quote && !quote.ok && (
                <p
                  role="alert"
                  className="border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-3 py-2 text-xs text-[var(--led-warning)]"
                >
                  {quote.message}
                </p>
              )}

              {quote?.ok && (
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-3 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">Available now</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {formatUsd(quote.quote.availableBalance, state.settings)}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between gap-3">
                    <span className="text-[var(--text-muted)]">After purchase</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">
                      {formatUsd(quote.quote.remainingBalance, state.settings)}
                    </span>
                  </div>
                  {quote.quote.companyCost && (
                    <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                      <div className="flex justify-between gap-3">
                        <span className="text-[var(--text-muted)]">
                          Separate company investment
                        </span>
                        <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                          {formatUsd(quote.quote.companyCost, state.settings)}
                        </strong>
                      </div>
                      <p className="mt-1 text-[11px] leading-4 text-[var(--text-muted)]">
                        Paid by the selected company from Corporate Cash through the existing
                        Workforce engine. It is not transferred from your personal account.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {chronoPreview && (
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                      60s Pre-Activation Impact Preview
                    </span>
                    <span className="font-mono tabular-nums text-[10.5px] text-[var(--text-muted)]">
                      +{formatDuration(chronoPreview.simulationSeconds)} sim
                    </span>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 font-mono tabular-nums">
                    <div>
                      <p className="text-[10px] font-sans text-[var(--text-muted)]">Est. Net Δ</p>
                      <p
                        className={
                          chronoPreview.projectedNetCashDelta.m < 0
                            ? 'text-[var(--led-critical)] font-semibold'
                            : 'text-[var(--accent-gold-bright)] font-semibold'
                        }
                      >
                        {chronoPreview.projectedNetCashDelta.m > 0 ? '+' : ''}
                        {formatMoney(chronoPreview.projectedNetCashDelta, state.settings)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-[var(--text-muted)]">Revenue</p>
                      <p className="text-[var(--text-primary)]">
                        {formatMoney(chronoPreview.projectedRevenue, state.settings)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-sans text-[var(--text-muted)]">R&D / Shift</p>
                      <p className="text-[var(--text-primary)]">
                        {gt(chronoPreview.projectedResearchPoints, ZERO)
                          ? `+${formatCount(chronoPreview.projectedResearchPoints, state.settings)} RP`
                          : chronoPreview.shiftSecondsAdvanced > 0
                            ? `+${formatDuration(chronoPreview.shiftSecondsAdvanced)}`
                            : 'Idle'}
                      </p>
                    </div>
                  </div>
                  {chronoPreview.warningMessage && (
                    <p className="mt-2 flex items-start gap-1.5 text-[11px] text-[var(--led-warning)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{chronoPreview.warningMessage}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setSelectedOfferId(null)}
                  className="min-h-[42px] flex-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!quote?.ok || submitting}
                  onClick={() => setConfirming(true)}
                  className="min-h-[42px] flex-1 border border-[var(--accent-gold)] bg-[var(--accent-gold)] px-4 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Review purchase
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}

      {purchaseConfirmationOpen && selectedProduct && quote?.ok && (
        <OverlayPortal>
          <div
            className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/85 p-3 backdrop-blur-sm sm:p-6"
            role="presentation"
          >
            <div
              ref={purchaseConfirmationRef}
              role="alertdialog"
              tabIndex={-1}
              aria-modal="true"
              aria-labelledby="shop-purchase-confirmation-title"
              aria-describedby="shop-purchase-confirmation-description"
              className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg space-y-4 overflow-y-auto overscroll-contain border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-6"
            >
              <div className="flex items-start gap-3 border-b border-[var(--border-subtle)] pb-3">
                <div className="mt-0.5 border border-[var(--border-gold)] bg-[var(--bg-elevated)] p-2 text-[var(--accent-gold)]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                    Purchase confirmation
                  </p>
                  <h2
                    id="shop-purchase-confirmation-title"
                    className="mt-0.5 text-base font-semibold text-[var(--accent-champagne)] sm:text-lg"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Confirm personal purchase
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {selectedProduct.name}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Personal charge</p>
                  <p className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[var(--accent-gold-bright)]">
                    {formatUsd(quote.quote.amount, state.settings)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Paying from</p>
                  <p className="mt-0.5 break-words font-medium text-[var(--text-primary)]">
                    {selectedAccount?.label ?? 'Selected personal account'}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] text-[var(--text-muted)]">Available after purchase</p>
                  <p className="mt-0.5 font-mono tabular-nums text-sm text-[var(--text-primary)]">
                    {formatUsd(quote.quote.remainingBalance, state.settings)}
                  </p>
                </div>
                {quote.quote.companyCost && (
                  <div>
                    <p className="text-[10.5px] text-[var(--text-muted)]">
                      Separate company investment
                    </p>
                    <p className="mt-0.5 font-mono tabular-nums text-sm text-[var(--text-primary)]">
                      {formatUsd(quote.quote.companyCost, state.settings)}
                    </p>
                  </div>
                )}
              </div>

              <p
                id="shop-purchase-confirmation-description"
                className="text-xs leading-5 text-[var(--text-secondary)]"
              >
                {selectedProduct.name} will debit{' '}
                {formatUsd(quote.quote.amount, state.settings)} from the selected personal account.{' '}
                {selectedProduct.id === 'workforce-skill-program' && quote.quote.companyCost
                  ? 'The selected company will separately invest ' +
                    formatUsd(quote.quote.companyCost, state.settings) +
                    ' from Corporate Cash through the canonical Workforce training engine.'
                  : selectedProduct.id === 'research-acceleration' && quote.quote.companyCost
                    ? 'The company will separately fund ' +
                      formatUsd(quote.quote.companyCost, state.settings) +
                      ' in additional lab operating costs at activation. The project, prerequisites and materials remain unchanged.'
                    : selectedProduct.id === 'resilience-protocol'
                      ? 'The service adds up to +5 percentage points of sector continuity for three simulation days and expires automatically.'
                      : selectedProduct.id === 'chrono-boost'
                        ? 'This creates a one-use 60-second voucher. Activation runs 30 normal engine ticks, including all revenues, costs and side effects; no direct clock skip is used.'
                        : selectedProduct.id === 'automation-capacity-license'
                          ? 'The seven-day license changes eligible executive review cadence from six to three simulation hours. Governance, deployment and authority limits remain unchanged.'
                          : selectedProduct.id === 'workforce-scout-service'
                            ? 'The service sources five candidates into the selected business role. It does not hire them; assessment, offer and onboarding remain subject to existing rules.'
                            : 'No additional company funds are debited.'}{' '}
                The purchase is recorded in the shared Shop inventory and receipt flow.
              </p>

              {chronoPreview?.warningMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-3 py-2 text-xs text-[var(--led-warning)]"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{chronoPreview.warningMessage}</span>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-subtle)] pt-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={submitting}
                  className="min-h-[42px] flex-1 border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePurchase}
                  disabled={submitting || !quote.ok}
                  className="min-h-[42px] flex-1 border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--accent-gold-bright)] hover:border-[var(--accent-gold)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  {submitting
                    ? 'Processing…'
                    : selectedProduct.id === 'chrono-boost' && onBuyAndActivate
                      ? 'Buy voucher only'
                      : 'Confirm & buy'}
                </button>
                {selectedProduct.id === 'chrono-boost' && onBuyAndActivate && (
                  <button
                    type="button"
                    data-testid="shop-buy-activate-chrono"
                    onClick={handleBuyAndActivate}
                    disabled={submitting || !quote.ok}
                    className="min-h-[42px] flex-1 border border-[var(--accent-gold)] bg-[var(--accent-gold)] px-4 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    {submitting ? 'Running 60s…' : 'Buy & Activate Now'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}

      {section === 'active-services' && (
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Active services</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Committed timed entitlements follow simulation time, not the device clock.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-[var(--accent-gold-bright)]">
              {activeServices.length} active
            </span>
          </div>
          {activeServices.length === 0 ? (
            <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)] space-y-3">
              <p>No timed services are active. Completed one-use services remain in Inventory.</p>
              <button
                type="button"
                onClick={() => setSection('discover')}
                className="min-h-[38px] border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--accent-champagne)] hover:border-[var(--accent-gold)] cursor-pointer"
              >
                Browse services
              </button>
            </div>
          ) : (
            activeServices
              .slice()
              .reverse()
              .map((item) => {
                const service = item.service;
                if (service?.kind !== 'resilience' && service?.kind !== 'automation_capacity') {
                  return null;
                }
                const remaining = Math.max(0, service.expiresAtWorldSeconds - currentWorldSeconds);
                return (
                  <article
                    key={item.id}
                    className="border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          Target:{' '}
                          {item.target?.type ??
                            (service.kind === 'resilience' ? 'SECTOR' : 'COMPANY')}{' '}
                          ·{' '}
                          {item.target?.id ??
                            (service.kind === 'resilience'
                              ? service.sectorId
                              : 'player-parent-entity')}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                          {service.kind === 'resilience'
                            ? service.continuityBonusPct + ' percentage-point continuity cap'
                            : service.reviewIntervalSeconds / 3600 +
                              ' simulated-hour executive review interval'}
                        </p>
                      </div>
                      <span className="border border-[var(--border-gold)] px-2 py-0.5 text-[10.5px] uppercase tracking-[0.1em] text-[var(--accent-gold-bright)]">
                        ACTIVE
                      </span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                      <div>
                        <p className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
                          {formatRemainingSimulationTime(remaining)} remaining
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                          Expires at simulation second{' '}
                          {Math.floor(service.expiresAtWorldSeconds).toLocaleString()}.
                        </p>
                      </div>
                      {confirmCancelItemId === item.id ? (
                        <div
                          className="flex flex-wrap items-center gap-2"
                          role="group"
                          aria-label="Confirm service cancellation"
                        >
                          <span className="max-w-56 text-[10.5px] text-[var(--text-muted)]">
                            Stops now. The prepaid purchase is not refunded.
                          </span>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setConfirmCancelItemId(null)}
                            className="min-h-[38px] border border-[var(--border-default)] px-3 text-xs text-[var(--text-secondary)] cursor-pointer"
                          >
                            Keep service
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleCancelService(item.id)}
                            className="min-h-[38px] border border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] px-3 text-xs font-semibold text-[var(--led-critical)] disabled:opacity-40 cursor-pointer"
                          >
                            End service
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmCancelItemId(item.id)}
                          className="inline-flex min-h-[38px] items-center gap-2 border border-[var(--border-default)] px-3 text-xs text-[var(--text-secondary)] hover:border-[var(--led-critical-border)] hover:text-[var(--led-critical)] disabled:opacity-40 cursor-pointer"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" /> Cancel service
                        </button>
                      )}
                    </div>
                  </article>
                );
              })
          )}
        </section>
      )}

      {section === 'inventory' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Owned items</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Reports are immutable snapshots, services link to engine records, and founder
                cosmetics remain personal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {archivableCount > 0 && onArchiveCompleted && (
                <button
                  type="button"
                  onClick={handleArchiveCompleted}
                  className="inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-champagne)] cursor-pointer"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archive completed ({archivableCount})
                </button>
              )}
              {archivedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setHideArchived((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {hideArchived ? `Show archived (${archivedCount})` : 'Hide archived'}
                </button>
              )}
              <span className="font-mono tabular-nums text-xs text-[var(--accent-gold-bright)]">
                {visibleInventory.length} items
              </span>
            </div>
          </div>
          {visibleInventory.length === 0 ? (
            <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)] space-y-3">
              <p>
                {inventory.length === 0
                  ? 'Your Shop inventory is empty.'
                  : 'All service items are archived. Click Show archived to inspect historical items.'}
              </p>
              {inventory.length === 0 && (
                <button
                  type="button"
                  onClick={() => setSection('discover')}
                  className="min-h-[38px] border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-4 text-xs font-semibold text-[var(--accent-champagne)] hover:border-[var(--accent-gold)] cursor-pointer"
                >
                  Explore catalog
                </button>
              )}
            </div>
          ) : (
            visibleInventory
              .slice()
              .reverse()
              .map((item) => {
                const status = getShopInventoryStatus(item, currentWorldSeconds);
                return (
                  <article
                    key={item.id}
                    className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="border border-[var(--border-gold)] bg-[var(--bg-elevated)] p-2 text-[var(--accent-gold)]">
                          {item.kind === 'report' ? (
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          ) : item.kind === 'service' || item.kind === 'entitlement' ? (
                            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                            {item.report?.title ?? item.name}
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                            {item.report?.summary ?? item.description}
                          </p>
                        </div>
                      </div>
                      <span className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-0.5 text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                        {item.kind === 'report'
                          ? 'Saved report'
                          : item.kind === 'service'
                            ? 'Domain service'
                            : item.kind === 'entitlement'
                              ? 'Permanent entitlement'
                              : 'Personal asset'}{' '}
                        · {status}
                      </span>
                    </div>
                    {renderReportFacts(item)}
                    {renderServiceDetails(item)}
                    {item.entitlement && (
                      <div className="mt-3 border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3">
                        <p className="text-[11px] font-semibold text-[var(--accent-champagne)]">
                          Permanent player entitlement
                        </p>
                        <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                          This license belongs to the player profile and applies to every eligible
                          company owned by this player. Switching companies does not require another
                          purchase.
                        </p>
                        <p className="mt-1 break-all font-mono text-[10.5px] text-[var(--text-muted)]">
                          Capability: {item.entitlement.effectId} · Product version{' '}
                          {item.entitlement.productVersion}
                        </p>
                      </div>
                    )}
                    {(item.service?.kind === 'resilience' ||
                      item.service?.kind === 'automation_capacity') &&
                      (status === 'EXPIRED' || status === 'CANCELLED') && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3">
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {status === 'EXPIRED'
                              ? 'This simulation-time service has expired.'
                              : 'This service was stopped. Its purchase receipt remains unchanged.'}
                          </p>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRenewService(item)}
                            className="inline-flex min-h-[38px] items-center gap-2 border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--accent-gold-bright)] disabled:opacity-40 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            {status === 'EXPIRED' ? 'Renew service' : 'Purchase again'}
                          </button>
                        </div>
                      )}
                    {item.service?.kind === 'training' && (
                      <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
                        Workforce record {item.service.workforceRecordId} · Company investment{' '}
                        {formatUsd(fromNumber(item.service.corporateCostUsd), state.settings)} ·{' '}
                        {item.service.programId}
                      </p>
                    )}
                    {item.service?.kind === 'resilience' && (
                      <p className="mt-3 text-[11px] text-[var(--text-secondary)]">
                        {item.service.continuityBonusPct} percentage-point continuity cap · Expires
                        at simulation time{' '}
                        {Math.floor(item.service.expiresAtWorldSeconds).toLocaleString()} seconds
                      </p>
                    )}
                    {(item.service?.kind === 'chrono_boost' ||
                      item.service?.kind === 'research_acceleration') &&
                      item.status === 'AVAILABLE' && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[var(--accent-champagne)]">
                              {item.service.kind === 'chrono_boost'
                                ? 'Ready: 60-second simulation voucher'
                                : 'Ready: 15-minute R&D voucher'}
                            </p>
                            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                              {item.service.kind === 'chrono_boost'
                                ? 'Runs normal simulation ticks. It may take a short moment to process.'
                                : 'Requires the original project and funded, functioning laboratory facilities.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleActivateItem(item.id)}
                            className="min-h-[40px] border border-[var(--accent-gold)] bg-[var(--accent-gold)] px-4 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] disabled:opacity-40 cursor-pointer"
                          >
                            {submitting ? 'Processing…' : 'Activate'}
                          </button>
                        </div>
                      )}
                    {item.cosmeticId && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Founder cosmetic ·{' '}
                          {shop?.equippedCosmeticId === item.cosmeticId
                            ? 'Currently equipped'
                            : 'Not equipped'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onEquipCosmetic(
                              shop?.equippedCosmeticId === item.cosmeticId ? null : item.id
                            )
                          }
                          className="min-h-[38px] border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--accent-champagne)] cursor-pointer"
                        >
                          {shop?.equippedCosmeticId === item.cosmeticId ? 'Unequip' : 'Equip'}
                        </button>
                      </div>
                    )}
                    <p className="mt-3 text-[10.5px] text-[var(--text-muted)]">
                      Acquired at simulation time{' '}
                      {Math.floor(item.acquiredAtWorldSeconds).toLocaleString()} seconds · Receipt{' '}
                      {item.purchaseId}
                    </p>
                  </article>
                );
              })
          )}
        </section>
      )}

      {section === 'history' && (
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Purchase history</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Each receipt references the authoritative Personal Finance transaction.
              </p>
            </div>
            <span className="font-mono tabular-nums text-xs text-[var(--accent-gold-bright)]">
              {receipts.length} receipts
            </span>
          </div>
          {receipts.length === 0 ? (
            <div className="border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
              No Shop purchases have been recorded.
            </div>
          ) : (
            <div className="grid gap-2.5">
              {receipts
                .slice()
                .reverse()
                .map((receipt) => {
                  const item = inventory.find((entry) => entry.purchaseId === receipt.purchaseId);
                  const lifecycle = item
                    ? getShopInventoryStatus(item, currentWorldSeconds)
                    : 'ITEM NOT FOUND';
                  return (
                    <article
                      key={receipt.purchaseId}
                      className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                    >
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          {receipt.productName}
                        </h3>
                        <p className="mt-1 break-all font-mono text-[10.5px] text-[var(--text-muted)]">
                          Payment: {receipt.paymentTransactionId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          Paid from {receipt.payerAccountCode} · Purchase {receipt.purchaseId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Item lifecycle: {lifecycle} · Simulation time{' '}
                          {Math.floor(receipt.purchasedAtWorldSeconds).toLocaleString()}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
                          -{formatUsd(receipt.amount, state.settings)}
                        </p>
                        <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                          {receipt.status}
                        </p>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
