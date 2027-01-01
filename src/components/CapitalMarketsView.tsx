import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Globe2,
  Landmark,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  add,
  div,
  fromNumber,
  gt,
  gte,
  mulScalar,
  sub,
  toNumberClamped,
  ZERO,
  formatBN,
  type BigNum,
} from '../engine/bigNum';
import { BUSINESSES } from '../engine/data/industries';
import {
  getCapitalMarketsPortfolioMetrics,
  getGlobalMarketCapitalizationUsd,
  MARKET_EXCHANGES,
  MARKET_EXCHANGE_MAP,
} from '../engine/capitalMarkets';
import { getMarketDepth, getMarketFxToUsd } from '../engine/marketMicrostructure';
import type { EconomicSummary, GameState, MarketExchangeId, MarketOrderType, MarketSide } from '../engine/types';
import { formatMoney } from '../utils/format';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type MarketsDeskTab = 'trade' | 'portfolio' | 'institutions' | 'clearing';

interface CapitalMarketsViewProps {
  state: GameState;
  economy: EconomicSummary;
  onTrade: (listingId: string, side: MarketSide, shares: number, orderType: MarketOrderType, limitPrice?: BigNum) => void;
  onResolveCompliance: (caseId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onIpo: (businessId: string, exchangeId: MarketExchangeId) => void;
}

const panelClass = 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]';
const labelClass = 'text-[10px] font-medium uppercase tracking-[0.11em] text-[var(--text-muted)]';
const PAGE_STEP = 20;

function formatNative(value: BigNum, state: GameState, currency: string) {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    decimals: 2,
    currencySymbol: currency + ' ',
  });
}

function signedPercent(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function CapitalMarketsView({
  state,
  economy,
  onTrade,
  onIpo,
  onResolveCompliance,
  onCancelOrder,
}: CapitalMarketsViewProps) {
  const markets = state.capitalMarkets;
  const micro = markets.microstructure;

  const [deskTab, setDeskTab] = useState<MarketsDeskTab>('trade');
  const [exchangeFilter, setExchangeFilter] = useState<'all' | MarketExchangeId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);
  const [selectedListingId, setSelectedListingId] = useState(markets.listings[0]?.id ?? '');
  const [tradeSide, setTradeSide] = useState<MarketSide>('buy');
  const [orderType, setOrderType] = useState<MarketOrderType>('market');
  const [quantityInput, setQuantityInput] = useState('100');
  const [limitPriceInput, setLimitPriceInput] = useState('');
  const [ipoBusinessId, setIpoBusinessId] = useState('');
  const [ipoExchangeId, setIpoExchangeId] = useState<MarketExchangeId>('idx');

  const filteredListings = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return markets.listings.filter((listing) => {
      if (exchangeFilter !== 'all' && listing.exchangeId !== exchangeFilter) return false;
      if (!query) return true;
      return (
        listing.symbol.toLowerCase().includes(query) ||
        listing.issuerName.toLowerCase().includes(query) ||
        listing.exchangeId.toLowerCase().includes(query)
      );
    });
  }, [markets.listings, exchangeFilter, searchQuery]);

  const displayedListings = filteredListings.slice(0, visibleLimit);
  const hasMoreListings = filteredListings.length > displayedListings.length;

  const selectedListing =
    filteredListings.find((listing) => listing.id === selectedListingId) ??
    markets.listings.find((listing) => listing.id === selectedListingId) ??
    filteredListings[0] ??
    markets.listings[0];
  const selectedExchange = selectedListing ? MARKET_EXCHANGE_MAP[selectedListing.exchangeId] : MARKET_EXCHANGES[0];
  const position = selectedListing ? markets.positions.find((item) => item.listingId === selectedListing.id) : undefined;
  const shares = Math.max(0, Math.floor(Number(quantityInput) || 0));

  const depth = selectedListing ? getMarketDepth(micro, selectedListing.id) : { bids: [], asks: [] };
  const topBids = depth.bids.slice(0, 5);
  const topAsks = depth.asks.slice(0, 5);
  const maxDepthShares = Math.max(
    1,
    ...topBids.map((l) => l.shares),
    ...topAsks.map((l) => l.shares)
  );
  const bestBid = depth.bids[0]?.price;
  const bestAsk = depth.asks[0]?.price;

  const parsedLimitPrice = Number(limitPriceInput);
  const validLimitPrice = Number.isFinite(parsedLimitPrice) && parsedLimitPrice > 0;
  const limitPrice = validLimitPrice ? fromNumber(parsedLimitPrice) : undefined;
  const indicativePrice = orderType === 'limit' ? limitPrice : tradeSide === 'buy' ? bestAsk : bestBid;
  const selectedFxToUsd = selectedListing ? getMarketFxToUsd(micro, selectedExchange.currency) : 1;
  const estimatedGrossUsd =
    selectedListing && indicativePrice ? mulScalar(indicativePrice, shares * selectedFxToUsd) : ZERO;
  const estimatedFeeUsd = selectedExchange ? mulScalar(estimatedGrossUsd, selectedExchange.transactionFeePct) : ZERO;
  const fxFeeUsd = selectedExchange && selectedExchange.currency !== 'USD' ? mulScalar(estimatedGrossUsd, 0.0012) : ZERO;
  const estimatedTotalUsd =
    tradeSide === 'buy'
      ? add(estimatedGrossUsd, add(estimatedFeeUsd, fxFeeUsd))
      : sub(estimatedGrossUsd, add(estimatedFeeUsd, fxFeeUsd));

  const openComplianceCases = micro.complianceCases.filter((item) => item.status === 'open');
  const pendingSettlements = micro.settlements.filter((item) => item.status === 'pending' || item.status === 'held');
  const selectedListingOrders = micro.orderBook.filter((item) => item.listingId === selectedListing?.id);
  const playerOpenOrders = micro.orderBook.filter(
    (item) => item.participantKind === 'player' && item.participantId === 'player'
  );
  const institutionalAccounts = micro.institutionalPortfolios;
  const portfolio = getCapitalMarketsPortfolioMetrics(markets);
  const globalMarketCap = getGlobalMarketCapitalizationUsd(markets);

  const ownedBusinesses = BUSINESSES.filter((business) => (state.businesses[business.id]?.owned ?? 0) >= 3);
  const ipoCandidates = ownedBusinesses.filter((business) => {
    const metrics = economy.businesses[business.id];
    return (
      !markets.listings.some((listing) => listing.businessId === business.id) &&
      metrics &&
      gt(metrics.netIncomePerSec, ZERO) &&
      gte(metrics.valuation, fromNumber(10_000))
    );
  });
  const selectedIpoBusiness = ipoCandidates.find((business) => business.id === ipoBusinessId) ?? ipoCandidates[0];
  const transactionCount = markets.transactions.length;

  const insufficientBuyCash = tradeSide === 'buy' && gt(estimatedTotalUsd, state.cash);
  const insufficientSellShares = tradeSide === 'sell' && (position?.shares ?? 0) < shares;
  const orderDisabledReason = (() => {
    if (!selectedListing) return 'Select a listed issuer to stage an order.';
    if (micro.clearingStatus === 'halted') return 'Global clearing is currently halted.';
    if (selectedListing.status !== 'active') return 'Trading on this issuer is temporarily halted.';
    if (!shares) return 'Enter a positive whole-share quantity.';
    if (orderType === 'limit' && !validLimitPrice) return `Enter a valid limit price in ${selectedExchange.currency}.`;
    if (insufficientSellShares) {
      return `Insufficient holdings: you hold ${(position?.shares ?? 0).toLocaleString()} shares.`;
    }
    if (insufficientBuyCash) {
      return `Insufficient corporate cash (${formatMoney(state.cash, state.settings)} available, ${formatMoney(estimatedTotalUsd, state.settings)} estimated debit).`;
    }
    return null;
  })();

  const handleSelectExchange = (next: 'all' | MarketExchangeId) => {
    setExchangeFilter(next);
    setVisibleLimit(PAGE_STEP);
  };

  const handleSelectListing = (id: string) => {
    setSelectedListingId(id);
  };

  const deskTabs: Array<{ id: MarketsDeskTab; label: string; shortLabel: string; badge?: string; icon: typeof BarChart3 }> = [
    { id: 'trade', label: 'Markets & Trade', shortLabel: 'Trade', badge: String(markets.listings.length), icon: BarChart3 },
    {
      id: 'portfolio',
      label: 'Portfolio & IPOs',
      shortLabel: 'Portfolio',
      badge: portfolio.positionCount > 0 ? String(portfolio.positionCount) : ipoCandidates.length > 0 ? `${ipoCandidates.length} IPO` : undefined,
      icon: Wallet,
    },
    { id: 'institutions', label: 'Institutions & FX', shortLabel: 'Institutions', icon: Landmark },
    {
      id: 'clearing',
      label: 'Clearing & Compliance',
      shortLabel: 'Clearing',
      badge: openComplianceCases.length > 0 ? `${openComplianceCases.length}!` : String(pendingSettlements.length),
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="bv-capital-markets-view mx-auto max-w-7xl space-y-4 pb-6">
      <ModuleBanner
        imageSrc={VISUAL_ASSETS.capitalTradingFloor}
        imageAlt="Curved obsidian glass global exchange atrium illuminated by warm gold architectural balconies"
        objectPosition="65% 48%"
        kicker="Capital & Growth · International Equities"
        title="Global Capital Markets"
        description="Connected exchange network with executable order books, institutional strategies, T+1 clearing, FX risk and regulatory oversight."
        rightSlot={
          <div
            className={`inline-flex items-center gap-2 border px-3 py-2 text-[11px] ${
              micro.clearingStatus === 'open'
                ? 'border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875]'
                : 'border-[#735D24] bg-[#1C1C1E] text-[#A88932]'
            }`}
          >
            <Activity className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">
              {micro.clearingStatus === 'open'
                ? 'Continuous trading'
                : micro.clearingStatus === 'stressed'
                  ? 'Risk controls active'
                  : 'Clearing halted'}
            </span>
          </div>
        }
      />

      {/* Compact Executive Telemetry Strip (always above the fold) */}
      <section
        aria-label="Global markets summary"
        className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] xl:grid-cols-4"
      >
        <div className="min-w-0 bg-[var(--bg-surface)] px-3.5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>Global Market Cap</span>
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-1 truncate font-mono text-base font-semibold tabular-nums text-[var(--accent-champagne)] sm:text-lg">
            {formatMoney(globalMarketCap, state.settings)}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            {markets.listings.length} issuers · 5 exchanges
          </div>
        </div>

        <div className="min-w-0 bg-[var(--bg-surface)] px-3.5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>Portfolio Value</span>
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-1 truncate font-mono text-base font-semibold tabular-nums text-[var(--text-primary)] sm:text-lg">
            {formatMoney(portfolio.marketValueUsd, state.settings)}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            {portfolio.positionCount} open positions
          </div>
        </div>

        <div className="min-w-0 bg-[var(--bg-surface)] px-3.5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>Unrealized P/L</span>
            <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div
            className={`mt-1 truncate font-mono text-base font-semibold tabular-nums sm:text-lg ${
              portfolio.unrealizedPnlUsd.m >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
            }`}
          >
            {formatMoney(portfolio.unrealizedPnlUsd, state.settings)}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            Basis {formatMoney(portfolio.costBasisUsd, state.settings)}
          </div>
        </div>

        <div className="min-w-0 bg-[var(--bg-surface)] px-3.5 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>Trading Activity</span>
            <BarChart3 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-1 truncate font-mono text-base font-semibold tabular-nums text-[var(--text-primary)] sm:text-lg">
            {markets.totalTradesExecuted.toLocaleString()}
          </div>
          <div className="truncate text-[11px] text-[var(--text-muted)]">
            {markets.totalSharesTraded.toLocaleString()} sh · {transactionCount} records
          </div>
        </div>
      </section>

      {/* 4-Desk Terminal Navigation */}
      <nav
        role="tablist"
        aria-label="Global Capital Markets desks"
        className="grid grid-cols-2 gap-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 lg:grid-cols-4"
      >
        {deskTabs.map((tab) => {
          const Icon = tab.icon;
          const active = deskTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDeskTab(tab.id)}
              className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
              {tab.badge && (
                <span className={`shrink-0 font-mono text-[10px] ${active ? 'opacity-80' : 'text-[var(--text-muted)]'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* DESK 1: MARKETS & TRADE (Split Live Trading Workstation) */}
      {deskTab === 'trade' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(380px,0.8fr)]">
          {/* Left: Exchange Network (Searchable, Filtered, Bounded Desktop Scroll + Mobile Card List) */}
          <section className={panelClass + ' flex min-w-0 flex-col space-y-3 p-3.5 sm:p-4'}>
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <div className={labelClass}>Exchange network</div>
                  <h2 className="mt-0.5 text-base font-semibold text-[var(--text-primary)] sm:text-lg">
                    International equity venues
                  </h2>
                </div>
                <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-[var(--text-muted)]">
                  {displayedListings.length} / {filteredListings.length} issuers
                </span>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="relative block min-w-0 flex-1">
                  <span className="sr-only">Search issuers or symbols</span>
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setVisibleLimit(PAGE_STEP);
                    }}
                    placeholder="Search symbol or company (e.g. AETH, NOVA)..."
                    className="min-h-[38px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-gold-strong)]"
                  />
                </label>

                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => handleSelectExchange('all')}
                    className={`min-h-[36px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      exchangeFilter === 'all'
                        ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]'
                    }`}
                  >
                    All
                  </button>
                  {MARKET_EXCHANGES.map((exchange) => (
                    <button
                      key={exchange.id}
                      type="button"
                      onClick={() => handleSelectExchange(exchange.id)}
                      className={`min-h-[36px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                        exchangeFilter === exchange.id
                          ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 text-[var(--accent-champagne)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]'
                      }`}
                    >
                      {exchange.id.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredListings.length === 0 ? (
              <div className="border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                No listed issuers match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Bounded Scroll Table */}
                <div className="hidden max-h-[520px] overflow-auto border border-[var(--border-subtle)] sm:block">
                  <table className="w-full min-w-[600px] text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      <tr>
                        <th className="px-3 py-2.5">Issuer</th>
                        <th className="px-2.5 py-2.5">Venue</th>
                        <th className="px-2.5 py-2.5 text-right">Last price</th>
                        <th className="px-2.5 py-2.5 text-right">Change</th>
                        <th className="px-2.5 py-2.5 text-right">Market cap</th>
                        <th className="px-3 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedListings.map((listing) => {
                        const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
                        const changePct = (toNumberClamped(div(listing.price, listing.previousClose)) - 1) * 100;
                        const marketCap = mulScalar(
                          listing.price,
                          listing.sharesOutstanding * getMarketFxToUsd(micro, exchange.currency)
                        );
                        const selected = selectedListing?.id === listing.id;
                        return (
                          <tr
                            key={listing.id}
                            onClick={() => handleSelectListing(listing.id)}
                            className={`cursor-pointer border-b border-[var(--border-subtle)] transition-colors ${
                              selected ? 'bg-[var(--accent-gold)]/10' : 'hover:bg-[var(--bg-inset)]/70'
                            }`}
                          >
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-[var(--text-primary)]">{listing.symbol}</div>
                              <div className="mt-0.5 max-w-[180px] truncate text-[10px] text-[var(--text-muted)]">
                                {listing.issuerName}
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5">
                              <div className="text-[var(--text-secondary)]">{listing.exchangeId.toUpperCase()}</div>
                              <div className="text-[10px] text-[var(--text-muted)]">{exchange.currency}</div>
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                              {formatNative(listing.price, state, exchange.currency)}
                            </td>
                            <td
                              className={`px-2.5 py-2.5 text-right font-mono tabular-nums ${
                                changePct >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
                              }`}
                            >
                              {signedPercent(changePct)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                              {formatMoney(marketCap, state.settings)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <span
                                className={`inline-block px-2 py-0.5 text-[10px] font-semibold ${
                                  listing.status === 'active'
                                    ? 'bg-[#D4AF37]/15 text-[#E8C875]'
                                    : 'bg-[#1C1C1E] text-[#A88932]'
                                }`}
                              >
                                {listing.status === 'active' ? 'OPEN' : 'HALT'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Native Stacked Ticker Cards (zero sideways table scroll) */}
                <div className="space-y-1.5 sm:hidden">
                  {displayedListings.map((listing) => {
                    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
                    const changePct = (toNumberClamped(div(listing.price, listing.previousClose)) - 1) * 100;
                    const selected = selectedListing?.id === listing.id;
                    return (
                      <button
                        key={listing.id}
                        type="button"
                        onClick={() => handleSelectListing(listing.id)}
                        className={`flex w-full min-w-0 items-center justify-between gap-2 border px-3 py-2.5 text-left transition cursor-pointer ${
                          selected
                            ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-[var(--text-primary)]">{listing.symbol}</span>
                            <span className="text-[10px] text-[var(--text-muted)]">{listing.exchangeId.toUpperCase()}</span>
                          </div>
                          <div className="truncate text-[11px] text-[var(--text-secondary)]">{listing.issuerName}</div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                            {formatNative(listing.price, state, exchange.currency)}
                          </div>
                          <div
                            className={`font-mono text-[10px] tabular-nums ${
                              changePct >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
                            }`}
                          >
                            {signedPercent(changePct)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {hasMoreListings && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
                    className="min-h-[38px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Show {Math.min(PAGE_STEP, filteredListings.length - displayedListings.length)} more issuers ({filteredListings.length - displayedListings.length} remaining)
                  </button>
                )}
              </>
            )}
          </section>

          {/* Right: Order Execution Ticket & Live Depth Book */}
          <section className={panelClass + ' min-w-0 space-y-3 p-3.5 sm:p-4'}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Order execution</h2>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                Cash {formatMoney(state.cash, state.settings)}
              </span>
            </div>

            {selectedListing && selectedExchange ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="min-w-0">
                    <div className="text-lg font-semibold text-[var(--accent-champagne)]">{selectedListing.symbol}</div>
                    <div className="truncate text-xs text-[var(--text-secondary)]">
                      {selectedListing.issuerName} · {selectedExchange.id.toUpperCase()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatNative(selectedListing.price, state, selectedExchange.currency)}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Fair {formatNative(selectedListing.fundamentalValue, state, selectedExchange.currency)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTradeSide('buy')}
                    className={`min-h-[40px] border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      tradeSide === 'buy'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E8C875]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    BUY / BID
                  </button>
                  <button
                    type="button"
                    onClick={() => setTradeSide('sell')}
                    className={`min-h-[40px] border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      tradeSide === 'sell'
                        ? 'border-[#FFFFFF]/70 bg-[#27272A] text-[#FFFFFF]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    SELL / ASK
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderType('market')}
                    className={`min-h-[38px] border px-3 py-2 text-xs cursor-pointer ${
                      orderType === 'market'
                        ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Market · IOC
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType('limit')}
                    className={`min-h-[38px] border px-3 py-2 text-xs cursor-pointer ${
                      orderType === 'limit'
                        ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 text-[var(--accent-champagne)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Limit · GTC
                  </button>
                </div>

                <div className={`grid gap-2 ${orderType === 'limit' ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <label className="block text-xs text-[var(--text-secondary)]">
                    Share quantity
                    <input
                      type="number"
                      min="1"
                      max="1000000000000"
                      step="1"
                      value={quantityInput}
                      onChange={(event) => setQuantityInput(event.target.value)}
                      className="mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                    />
                  </label>
                  {orderType === 'limit' && (
                    <label className="block text-xs text-[var(--text-secondary)]">
                      Limit · {selectedExchange.currency}
                      <input
                        type="number"
                        min="0.00000001"
                        step="any"
                        value={limitPriceInput}
                        onChange={(event) => setLimitPriceInput(event.target.value)}
                        placeholder={toNumberClamped(selectedListing.price).toString()}
                        className="mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                      />
                    </label>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] text-xs">
                  <div className="bg-[var(--bg-inset)] p-2.5">
                    <div className={labelClass}>Gross (USD)</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[var(--text-primary)]">
                      {formatMoney(estimatedGrossUsd, state.settings)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-inset)] p-2.5">
                    <div className={labelClass}>Fee ({(selectedExchange.transactionFeePct * 100).toFixed(2)}%)</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[var(--text-primary)]">
                      {formatMoney(estimatedFeeUsd, state.settings)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-inset)] p-2.5">
                    <div className={labelClass}>Est. {tradeSide === 'buy' ? 'debit' : 'credit'}</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[var(--accent-champagne)]">
                      {formatMoney(estimatedTotalUsd, state.settings)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-inset)] p-2.5">
                    <div className={labelClass}>Held shares</div>
                    <div className="mt-0.5 font-mono tabular-nums text-[var(--text-primary)]">
                      {(position?.shares ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>

                {orderDisabledReason && (
                  <p
                    role="alert"
                    className="border border-[#735D24] bg-[#1C1C1E] px-3 py-2 text-[11px] leading-snug text-[#E8C875]"
                  >
                    {orderDisabledReason}
                  </p>
                )}

                <button
                  type="button"
                  disabled={Boolean(orderDisabledReason)}
                  onClick={() => onTrade(selectedListing.id, tradeSide, shares, orderType, limitPrice)}
                  className={`min-h-[42px] w-full border px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                    tradeSide === 'buy'
                      ? 'border-[#D4AF37] bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875]'
                      : 'border-[#FFFFFF]/70 bg-[#27272A] text-[#FFFFFF] hover:bg-[#3F3F46]'
                  }`}
                >
                  {orderType === 'market' ? `Submit market ${tradeSide}` : `Submit limit ${tradeSide}`}
                </button>

                {/* Live Order Book with Depth Bars */}
                <div className="space-y-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">Live order book</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{selectedListingOrders.length} resting</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-[11px]">
                    <div>
                      <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wider text-[#D4AF37]">
                        <span>Bid</span>
                        <span>Shares</span>
                      </div>
                      {topBids.length === 0 ? (
                        <div className="py-2 text-[10px] text-[var(--text-muted)]">No bids</div>
                      ) : (
                        topBids.map((level) => (
                          <div
                            key={level.price.e + ':' + level.price.m}
                            className="relative flex justify-between overflow-hidden border-b border-[var(--border-subtle)] px-1 py-1 font-mono tabular-nums"
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 right-0 bg-[#D4AF37]/15"
                              style={{ width: `${Math.max(4, Math.round((level.shares / maxDepthShares) * 100))}%` }}
                            />
                            <span className="relative text-[#E8C875]">
                              {formatNative(level.price, state, selectedExchange.currency)}
                            </span>
                            <span className="relative text-[var(--text-secondary)]">{level.shares.toLocaleString()}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                        <span>Ask</span>
                        <span>Shares</span>
                      </div>
                      {topAsks.length === 0 ? (
                        <div className="py-2 text-[10px] text-[var(--text-muted)]">No asks</div>
                      ) : (
                        topAsks.map((level) => (
                          <div
                            key={level.price.e + ':' + level.price.m}
                            className="relative flex justify-between overflow-hidden border-b border-[var(--border-subtle)] px-1 py-1 font-mono tabular-nums"
                          >
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 left-0 bg-[#FFFFFF]/12"
                              style={{ width: `${Math.max(4, Math.round((level.shares / maxDepthShares) * 100))}%` }}
                            />
                            <span className="relative text-[#FFFFFF]">
                              {formatNative(level.price, state, selectedExchange.currency)}
                            </span>
                            <span className="relative text-[var(--text-secondary)]">{level.shares.toLocaleString()}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5 text-[10px] text-[var(--text-muted)]">
                    <span>
                      Best bid:{' '}
                      <span className="font-mono text-[#E8C875]">
                        {bestBid ? formatNative(bestBid, state, selectedExchange.currency) : '—'}
                      </span>
                    </span>
                    <span>FX: {selectedFxToUsd.toPrecision(5)} USD/{selectedExchange.currency}</span>
                  </div>
                </div>

                {playerOpenOrders.length > 0 && (
                  <div className="space-y-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">Your resting orders</div>
                      <span className="text-[10px] text-[var(--text-muted)]">{playerOpenOrders.length} open</span>
                    </div>
                    {playerOpenOrders.slice(0, 6).map((order) => {
                      const itemListing = markets.listings.find((item) => item.id === order.listingId);
                      const itemExchange = itemListing ? MARKET_EXCHANGE_MAP[itemListing.exchangeId] : null;
                      return (
                        <div
                          key={order.id}
                          className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 text-xs last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className={order.side === 'buy' ? 'text-[#E8C875]' : 'text-[#A1A1AA]'}>
                              {order.side.toUpperCase()} · {itemListing?.symbol ?? '—'}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {order.remainingShares.toLocaleString()} sh ·{' '}
                              {order.limitPrice && itemExchange
                                ? formatNative(order.limitPrice, state, itemExchange.currency)
                                : 'Market'}{' '}
                              · {order.timeInForce}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onCancelOrder(order.id)}
                            className="min-h-[36px] shrink-0 border border-[var(--border-default)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)] hover:border-[#FFFFFF]/60 hover:text-[#FFFFFF] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">Select a listed security to prepare an order.</p>
            )}
          </section>
        </div>
      )}

      {/* DESK 2: PORTFOLIO & IPOs */}
      {deskTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)] sm:text-lg">Portfolio &amp; ownership</h2>
              </div>
              <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
                <div className="bg-[var(--bg-inset)] p-3">
                  <div className={labelClass}>Unrealized P/L</div>
                  <div className={`mt-1 font-mono text-sm font-semibold tabular-nums ${portfolio.unrealizedPnlUsd.m >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'}`}>
                    {formatMoney(portfolio.unrealizedPnlUsd, state.settings)}
                  </div>
                </div>
                <div className="bg-[var(--bg-inset)] p-3">
                  <div className={labelClass}>Realized P/L</div>
                  <div className={`mt-1 font-mono text-sm font-semibold tabular-nums ${portfolio.realizedPnlUsd.m >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'}`}>
                    {formatMoney(portfolio.realizedPnlUsd, state.settings)}
                  </div>
                </div>
              </div>
              {markets.positions.length === 0 ? (
                <div className="border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                  No public equity positions yet. Switch to Markets &amp; Trade to submit a buy order.
                </div>
              ) : (
                <div className="space-y-2">
                  {markets.positions.map((item) => {
                    const listing = markets.listings.find((candidate) => candidate.id === item.listingId);
                    if (!listing) return null;
                    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
                    // Use live microstructure FX mark to stay consistent with global cap and portfolio KPIs.
                    const fxToUsd = getMarketFxToUsd(micro, exchange.currency);
                    const value = mulScalar(listing.price, item.shares * fxToUsd);
                    return (
                      <div key={item.listingId} className="flex items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)]/60 p-3">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)]">{listing.symbol}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {item.shares.toLocaleString()} shares · {exchange.currency} · FX {fxToUsd.toPrecision(4)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                            {formatMoney(value, state.settings)}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            Basis {formatMoney(item.costBasisUsd, state.settings)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
                Secondary-market purchases transfer cash between counterparties. Unrealized gains do not create cash or operating income.
              </div>
            </section>

            <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)] sm:text-lg">Initial public offerings</h2>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                Take an operating company public after meeting ownership, profitability, and valuation requirements. The public float raises primary capital into the parent treasury; founder shares remain controlling ownership.
              </p>
              {ipoCandidates.length === 0 ? (
                <div className="border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
                  No owned company currently meets all IPO requirements (3+ owned units, positive operating income, and valuation ≥ USD 10,000).
                </div>
              ) : (
                <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_0.9fr_auto]">
                  <label className="text-xs text-[var(--text-secondary)]">
                    Eligible issuer
                    <select
                      value={selectedIpoBusiness?.id ?? ''}
                      onChange={(event) => setIpoBusinessId(event.target.value)}
                      className="mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {ipoCandidates.map((business) => (
                        <option key={business.id} value={business.id}>{business.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-[var(--text-secondary)]">
                    Listing exchange
                    <select
                      value={ipoExchangeId}
                      onChange={(event) => setIpoExchangeId(event.target.value as MarketExchangeId)}
                      className="mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)]"
                    >
                      {MARKET_EXCHANGES.map((exchange) => (
                        <option key={exchange.id} value={exchange.id}>{exchange.name} · {exchange.currency}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={!selectedIpoBusiness}
                    onClick={() => selectedIpoBusiness && onIpo(selectedIpoBusiness.id, ipoExchangeId)}
                    className="min-h-[40px] border border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/20 disabled:opacity-40 cursor-pointer"
                  >
                    Launch IPO
                  </button>
                </div>
              )}
            </section>
          </div>

          <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Recent market activity</h2>
              <span className="text-[10px] text-[var(--text-muted)]">{markets.transactions.length} records retained</span>
            </div>
            {markets.transactions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No market transactions have been executed in this save.</p>
            ) : (
              <div className="space-y-1.5">
                {markets.transactions.slice(0, 12).map((transaction) => (
                  <div
                    key={transaction.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs last:border-b-0"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center ${
                          transaction.side === 'buy'
                            ? 'bg-[#D4AF37]/15 text-[#E8C875]'
                            : transaction.side === 'sell'
                              ? 'bg-[#27272A] text-[#FFFFFF]'
                              : 'bg-[var(--accent-gold)]/12 text-[var(--accent-gold)]'
                        }`}
                      >
                        {transaction.side === 'buy' ? (
                          <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : transaction.side === 'sell' ? (
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {transaction.side.toUpperCase()} · {transaction.symbol}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {transaction.shares.toLocaleString()} shares · {new Date(transaction.timestamp).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-[var(--text-primary)]">
                        {formatMoney(transaction.grossAmountUsd, state.settings)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        Fee {formatMoney(transaction.feeUsd, state.settings)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* DESK 3: INSTITUTIONS & FX */}
      {deskTab === 'institutions' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Institutional market participants</h2>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {markets.investors.map((investor) => {
                const account = institutionalAccounts.find((item) => item.investorId === investor.id);
                const nav = account
                  ? account.positions.reduce((total, item) => {
                      const listing = markets.listings.find((candidate) => candidate.id === item.listingId);
                      if (!listing) return total;
                      const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
                      return add(total, mulScalar(listing.price, item.shares * getMarketFxToUsd(micro, exchange.currency)));
                    }, account.cashUsd)
                  : ZERO;
                return (
                  <div key={investor.id} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)]/60 p-3">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{investor.name}</div>
                    <div className="mt-0.5 text-[10px] uppercase tracking-wider text-[var(--accent-gold)]">
                      {investor.strategy} mandate
                    </div>
                    <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                      {account?.lastDecision ?? investor.lastAction}
                    </div>
                    <div className="mt-2 flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>{account?.investmentHorizonDays.toFixed(0) ?? '—'}d horizon</span>
                      <span>{account?.tradesSettled ?? 0} settled</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                      <span className="text-[10px] text-[var(--text-muted)]">NAV</span>
                      <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                        {formatMoney(nav, state.settings)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {account?.positions.length ?? 0} positions · {formatMoney(account?.cashUsd ?? ZERO, state.settings)} cash
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="space-y-4">
            <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">FX &amp; cross-border exposure</h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {micro.fxRates.map((rate) => (
                  <div key={rate.currency} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)]/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{rate.currency} / USD</span>
                      <span
                        className={`font-mono text-[10px] ${
                          rate.dailyReturnPct >= 0 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
                        }`}
                      >
                        {signedPercent(rate.dailyReturnPct)}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-sm tabular-nums text-[var(--accent-champagne)]">
                      {rate.spotToUsd.toPrecision(7)}
                    </div>
                    <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                      Policy {rate.localPolicyRatePct.toFixed(2)}% · Vol {(rate.volatility * 100).toFixed(2)}%
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Market infrastructure &amp; oversight</h2>
              </div>
              {MARKET_EXCHANGES.map((exchange) => (
                <div
                  key={exchange.id}
                  className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-2 last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)]">{exchange.name}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {exchange.city}, {exchange.country} · {exchange.currency}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] text-[var(--text-secondary)]">{exchange.regulator}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {(exchange.transactionFeePct * 100).toFixed(2)}% fee
                    </div>
                  </div>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] pt-0">
                <div className="bg-[var(--bg-inset)] p-3">
                  <div className={labelClass}>Primary capital pool</div>
                  <div className="mt-1 font-mono text-xs tabular-nums text-[var(--text-primary)]">
                    {formatMoney(markets.globalCapitalPoolUsd, state.settings)}
                  </div>
                </div>
                <div className="bg-[var(--bg-inset)] p-3">
                  <div className={labelClass}>Infrastructure fees</div>
                  <div className="mt-1 font-mono text-xs tabular-nums text-[var(--text-primary)]">
                    {formatMoney(markets.totalFeesCollectedUsd, state.settings)}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* DESK 4: CLEARING & COMPLIANCE */}
      {deskTab === 'clearing' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Clearing &amp; settlement</h2>
            </div>
            <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] text-xs">
              <div className="bg-[var(--bg-inset)] p-3">
                <div className={labelClass}>Pending deliveries</div>
                <div className="mt-1 font-mono tabular-nums text-[var(--text-primary)]">
                  {pendingSettlements.length.toLocaleString()}
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] p-3">
                <div className={labelClass}>Matched notional</div>
                <div className="mt-1 font-mono tabular-nums text-[var(--text-primary)]">
                  {formatMoney(micro.totalSettledNotionalUsd, state.settings)}
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] p-3">
                <div className={labelClass}>Player escrow</div>
                <div className="mt-1 font-mono tabular-nums text-[var(--text-primary)]">
                  {formatMoney(micro.playerEscrowCashUsd, state.settings)}
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] p-3">
                <div className={labelClass}>Systemic stress</div>
                <div className="mt-1 font-mono tabular-nums text-[var(--text-primary)]">
                  {(micro.systemicStressPct * 100).toFixed(1)}%
                </div>
              </div>
            </div>
            {pendingSettlements.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No unsettled securities deliveries.</div>
            ) : (
              <div className="space-y-2">
                {pendingSettlements.slice(0, 8).map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2 text-xs last:border-b-0">
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">
                        {item.symbol} · {item.shares.toLocaleString()} shares
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {item.status.toUpperCase()} · due in{' '}
                        {Math.max(0, Math.ceil(item.settleAtSeconds - markets.simulationSeconds)).toLocaleString()}s sim
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums text-[var(--text-primary)]">
                        {formatMoney(item.grossAmountUsd, state.settings)}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">{item.regulatoryStatus}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={panelClass + ' space-y-3 p-4 sm:p-5'}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Financial regulatory enforcement</h2>
              </div>
              <span className="shrink-0 whitespace-nowrap text-[10px] text-[var(--text-muted)]">
                {openComplianceCases.length} open cases
              </span>
            </div>
            {openComplianceCases.length === 0 ? (
              <div className="text-xs text-[var(--text-muted)]">No pending market compliance reviews.</div>
            ) : (
              openComplianceCases.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 border border-[#735D24] bg-[#1C1C1E] p-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {item.participantId} · {item.jurisdictionId} · {item.severity.toUpperCase()}
                    </div>
                    <div className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{item.reason}</div>
                    <div className="mt-1 text-[10px] text-[#E8C875]">
                      {item.gateStatus} · settlement {item.settlementId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onResolveCompliance(item.id)}
                    className="min-h-[38px] shrink-0 border border-[#D4AF37] px-3 py-2 text-[11px] font-medium text-[#E8C875] hover:bg-[#D4AF37]/15 cursor-pointer"
                  >
                    Acknowledge review
                  </button>
                </div>
              ))
            )}
            <div className="text-[10px] leading-relaxed text-[var(--text-muted)]">
              Compliance holds are modeled game controls. Acknowledgement releases eligible T+1 settlement; it does not represent real-world legal clearance or live sanctions screening.
            </div>
          </section>
        </div>
      )}

      <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
        Simulation notice: exchange venues and regulator labels reference real-world market structure, while the listed issuers, quotes, institutional agents and capital pools are fictional game data. FX rates are simulated gameplay marks initialized from static baselines, not executable real-time rates. Not connected to real brokerages or financial markets.
      </p>
    </div>
  );
}
