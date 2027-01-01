import {
  add,
  div,
  divScalar,
  fromNumber,
  gte,
  gt,
  log10,
  max,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  pow10,
  serializeBN,
  deserializeBN,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP, SECTORS } from './data/industries';
import { computeEconomy } from './economy';
import { GLOBAL_CORPORATE_COMPANIES, computeGlobalCorporateUniverse } from './globalCorporateUniverse';
import { appendBalancedJournal } from './regulatory/accounting';
import { checkParentEntityCompliance } from './causal/compliance';
import { createInitialMarketMicrostructureState, deserializeMarketMicrostructureState, getMarketFxToUsd, serializeMarketMicrostructureState } from './marketMicrostructure';
import type { JournalEntry } from './regulatory/types';
import type {
  CapitalMarketsState,
  EconomicSummary,
  GameState,
  MarketExchangeId,
  MarketInvestorState,
  MarketListingState,
  MarketPositionState,
  MarketSide,
  MarketTransactionState,
  SectorId,
  SerializedCapitalMarketsState,
} from './types';

export interface MarketExchangeDefinition {
  id: MarketExchangeId;
  name: string;
  city: string;
  country: string;
  regulator: string;
  currency: string;
  currencyName: string;
  fxToUsd: number;
  transactionFeePct: number;
  ipoFeePct: number;
  spreadPct: number;
}

export const MARKET_EXCHANGES: readonly MarketExchangeDefinition[] = [
  { id: 'nyse', name: 'New York Stock Exchange', city: 'New York', country: 'United States', regulator: 'SEC', currency: 'USD', currencyName: 'US Dollar', fxToUsd: 1, transactionFeePct: 0.0015, ipoFeePct: 0.025, spreadPct: 0.0008 },
  { id: 'nasdaq', name: 'NASDAQ', city: 'New York', country: 'United States', regulator: 'SEC', currency: 'USD', currencyName: 'US Dollar', fxToUsd: 1, transactionFeePct: 0.0012, ipoFeePct: 0.022, spreadPct: 0.0007 },
  { id: 'lse', name: 'London Stock Exchange', city: 'London', country: 'United Kingdom', regulator: 'FCA', currency: 'GBP', currencyName: 'Pound Sterling', fxToUsd: 1.27, transactionFeePct: 0.0016, ipoFeePct: 0.026, spreadPct: 0.0010 },
  { id: 'tse', name: 'Tokyo Stock Exchange', city: 'Tokyo', country: 'Japan', regulator: 'Japan FSA', currency: 'JPY', currencyName: 'Japanese Yen', fxToUsd: 0.0067, transactionFeePct: 0.0014, ipoFeePct: 0.024, spreadPct: 0.0009 },
  { id: 'idx', name: 'Indonesia Stock Exchange', city: 'Jakarta', country: 'Indonesia', regulator: 'OJK', currency: 'IDR', currencyName: 'Indonesian Rupiah', fxToUsd: 0.000061, transactionFeePct: 0.0018, ipoFeePct: 0.028, spreadPct: 0.0012 },
] as const;

export const MARKET_EXCHANGE_MAP = Object.fromEntries(
  MARKET_EXCHANGES.map((exchange) => [exchange.id, exchange])
) as Record<MarketExchangeId, MarketExchangeDefinition>;

interface SeedListing {
  id: string;
  symbol: string;
  issuerName: string;
  exchangeId: MarketExchangeId;
  sectorId: SectorId;
  price: number;
  sharesOutstanding: number;
  floatShares: number;
  averageDailyVolume: number;
  volatility: number;
  dividendYieldAnnual: number;
}

const CORE_SEED_LISTINGS: readonly SeedListing[] = [
  { id: 'seed-aether-energy', symbol: 'AETH', issuerName: 'Aether Energy Systems', exchangeId: 'nyse', sectorId: 'energy', price: 145, sharesOutstanding: 1_250_000_000, floatShares: 500_000_000, averageDailyVolume: 14_000_000, volatility: 0.023, dividendYieldAnnual: 0.016 },
  { id: 'seed-nova-compute', symbol: 'NOVA', issuerName: 'Nova Compute Group', exchangeId: 'nasdaq', sectorId: 'tech', price: 88, sharesOutstanding: 2_000_000_000, floatShares: 650_000_000, averageDailyVolume: 18_000_000, volatility: 0.032, dividendYieldAnnual: 0.002 },
  { id: 'seed-meridian-industrial', symbol: 'MRDN', issuerName: 'Meridian Industrial plc', exchangeId: 'lse', sectorId: 'manufacturing', price: 72, sharesOutstanding: 750_000_000, floatShares: 300_000_000, averageDailyVolume: 5_000_000, volatility: 0.019, dividendYieldAnnual: 0.026 },
  { id: 'seed-hikari-robotics', symbol: 'HKRB', issuerName: 'Hikari Robotics', exchangeId: 'tse', sectorId: 'manufacturing', price: 12_000, sharesOutstanding: 1_100_000_000, floatShares: 400_000_000, averageDailyVolume: 8_000_000, volatility: 0.029, dividendYieldAnnual: 0.008 },
  { id: 'seed-nusantara-infrastructure', symbol: 'SUND', issuerName: 'Sundara Infrastructure Group', exchangeId: 'idx', sectorId: 'logistics', price: 4_800, sharesOutstanding: 400_000_000, floatShares: 120_000_000, averageDailyVolume: 2_000_000, volatility: 0.035, dividendYieldAnnual: 0.031 },
  { id: 'seed-vita-health', symbol: 'VITA', issuerName: 'Vita Global Health', exchangeId: 'nyse', sectorId: 'healthcare', price: 94, sharesOutstanding: 950_000_000, floatShares: 350_000_000, averageDailyVolume: 6_000_000, volatility: 0.025, dividendYieldAnnual: 0.015 },
  { id: 'seed-orbitron-aerospace', symbol: 'ORBT', issuerName: 'Orbitron Aerospace', exchangeId: 'nasdaq', sectorId: 'aerospace', price: 208, sharesOutstanding: 680_000_000, floatShares: 240_000_000, averageDailyVolume: 7_000_000, volatility: 0.043, dividendYieldAnnual: 0.004 },
  { id: 'seed-crown-logistics', symbol: 'CLOG', issuerName: 'Crown Logistics Group', exchangeId: 'lse', sectorId: 'logistics', price: 54, sharesOutstanding: 800_000_000, floatShares: 300_000_000, averageDailyVolume: 4_500_000, volatility: 0.022, dividendYieldAnnual: 0.022 },
  { id: 'seed-kestrel-precision', symbol: 'KSTL', issuerName: 'Kestrel Precision Works', exchangeId: 'nasdaq', sectorId: 'manufacturing', price: 64, sharesOutstanding: 640_000_000, floatShares: 224_000_000, averageDailyVolume: 4_200_000, volatility: 0.032, dividendYieldAnnual: 0.008 },
  { id: 'seed-bluehaven-freight', symbol: 'BLHV', issuerName: 'Bluehaven Freight Systems', exchangeId: 'lse', sectorId: 'logistics', price: 42, sharesOutstanding: 720_000_000, floatShares: 250_000_000, averageDailyVolume: 3_300_000, volatility: 0.024, dividendYieldAnnual: 0.018 },
  { id: 'seed-meridian-urban', symbol: 'MURB', issuerName: 'Meridian Urban Properties', exchangeId: 'nyse', sectorId: 'realestate', price: 38, sharesOutstanding: 820_000_000, floatShares: 310_000_000, averageDailyVolume: 4_000_000, volatility: 0.025, dividendYieldAnnual: 0.025 },
  { id: 'seed-cobalt-estates', symbol: 'COBE', issuerName: 'Cobalt Estates', exchangeId: 'idx', sectorId: 'realestate', price: 1850, sharesOutstanding: 500_000_000, floatShares: 150_000_000, averageDailyVolume: 2_300_000, volatility: 0.032, dividendYieldAnnual: 0.021 },
  { id: 'seed-keystone-financial', symbol: 'KFIN', issuerName: 'Keystone Financial Group', exchangeId: 'nyse', sectorId: 'finance', price: 76, sharesOutstanding: 1_100_000_000, floatShares: 420_000_000, averageDailyVolume: 8_000_000, volatility: 0.022, dividendYieldAnnual: 0.028 },
  { id: 'seed-sterling-harbor', symbol: 'SHBK', issuerName: 'Sterling Harbor Bank', exchangeId: 'lse', sectorId: 'finance', price: 28, sharesOutstanding: 1_350_000_000, floatShares: 520_000_000, averageDailyVolume: 6_500_000, volatility: 0.027, dividendYieldAnnual: 0.035 },
  { id: 'seed-helix-cloud', symbol: 'HCLS', issuerName: 'Helix Cloud Systems', exchangeId: 'nasdaq', sectorId: 'tech', price: 116, sharesOutstanding: 1_400_000_000, floatShares: 490_000_000, averageDailyVolume: 12_000_000, volatility: 0.035, dividendYieldAnnual: 0.004 },
  { id: 'seed-quantaforge', symbol: 'QFGE', issuerName: 'QuantaForge Semiconductors', exchangeId: 'nasdaq', sectorId: 'tech', price: 52, sharesOutstanding: 930_000_000, floatShares: 325_000_000, averageDailyVolume: 8_700_000, volatility: 0.045, dividendYieldAnnual: 0 },
  { id: 'seed-redstone-renewables', symbol: 'RNEW', issuerName: 'Redstone Renewables', exchangeId: 'tse', sectorId: 'energy', price: 2450, sharesOutstanding: 1_600_000_000, floatShares: 560_000_000, averageDailyVolume: 10_000_000, volatility: 0.034, dividendYieldAnnual: 0.012 },
  { id: 'seed-everwell-facilities', symbol: 'EVFG', issuerName: 'Everwell Facilities Group', exchangeId: 'idx', sectorId: 'services', price: 1120, sharesOutstanding: 750_000_000, floatShares: 250_000_000, averageDailyVolume: 2_000_000, volatility: 0.03, dividendYieldAnnual: 0.026 },
  { id: 'seed-continental-grid', symbol: 'CGW', issuerName: 'Continental Grid & Water', exchangeId: 'lse', sectorId: 'utilities', price: 15.5, sharesOutstanding: 2_200_000_000, floatShares: 800_000_000, averageDailyVolume: 8_500_000, volatility: 0.018, dividendYieldAnnual: 0.041 },
  { id: 'seed-atlas-learning', symbol: 'ATLM', issuerName: 'Atlas Learning Media', exchangeId: 'tse', sectorId: 'education_media', price: 1850, sharesOutstanding: 650_000_000, floatShares: 235_000_000, averageDailyVolume: 3_800_000, volatility: 0.031, dividendYieldAnnual: 0.014 },
];

const CORE_LISTING_IDS = new Set(CORE_SEED_LISTINGS.map((listing) => listing.id));
const GENERATED_PUBLIC_LISTINGS: readonly SeedListing[] = GLOBAL_CORPORATE_COMPANIES
  .filter((company) => company.marketListingId !== null && !CORE_LISTING_IDS.has(company.marketListingId))
  .map((company) => {
    const exchangeId = company.exchangeId as MarketExchangeId;
    const exchange = MARKET_EXCHANGE_MAP[exchangeId];
    const sharesOutstanding = Math.max(250_000_000, Math.min(4_000_000_000, Math.round(company.baseRevenueUsdBn * 10_000_000)));
    const enterpriseValueUsd = company.baseRevenueUsdBn * company.valuationMultiple * 1_000_000_000;
    const price = Math.max(0.01, enterpriseValueUsd / sharesOutstanding / exchange.fxToUsd);
    const floatShares = Math.round(sharesOutstanding * 0.38);
    return {
      id: company.marketListingId as string,
      symbol: company.ticker as string,
      issuerName: company.name,
      exchangeId,
      sectorId: company.sectorId,
      price,
      sharesOutstanding,
      floatShares,
      averageDailyVolume: Math.max(100_000, Math.round(floatShares * (0.006 + company.cyclicality * 0.002))),
      volatility: Math.max(0.012, Math.min(0.07, 0.016 + company.cyclicality * 0.018 + company.researchIntensityPct * 0.0006)),
      dividendYieldAnnual: Math.max(0, Math.min(0.055, company.operatingMarginPct * 0.0016 + (company.annualGrowthPct < 5 ? 0.008 : 0))),
    };
  });

const SEED_LISTINGS: readonly SeedListing[] = [
  ...CORE_SEED_LISTINGS,
  ...GENERATED_PUBLIC_LISTINGS,
];


const INVESTOR_SEEDS: ReadonlyArray<Omit<MarketInvestorState, 'assetsUnderManagement'>> = [
  { id: 'atlas-value', name: 'Atlas Value Partners', strategy: 'value', sectorFocus: ['finance', 'manufacturing', 'energy'], riskTolerance: 0.35, decisionIntervalSeconds: 73, nextDecisionInSeconds: 11, randomSeed: 912731, ordersPlaced: 0, lastAction: 'Screening for discounted fundamentals' },
  { id: 'northstar-growth', name: 'Northstar Growth Fund', strategy: 'growth', sectorFocus: ['tech', 'healthcare', 'aerospace'], riskTolerance: 0.82, decisionIntervalSeconds: 47, nextDecisionInSeconds: 19, randomSeed: 672119, ordersPlaced: 0, lastAction: 'Tracking high-growth sectors' },
  { id: 'meridian-macro', name: 'Meridian Macro Capital', strategy: 'macro', sectorFocus: ['energy', 'logistics', 'finance'], riskTolerance: 0.58, decisionIntervalSeconds: 91, nextDecisionInSeconds: 31, randomSeed: 144927, ordersPlaced: 0, lastAction: 'Monitoring rates and market confidence' },
  { id: 'pioneer-index', name: 'Pioneer Index Trust', strategy: 'passive', sectorFocus: ['food', 'retail', 'manufacturing', 'tech'], riskTolerance: 0.24, decisionIntervalSeconds: 120, nextDecisionInSeconds: 44, randomSeed: 882013, ordersPlaced: 0, lastAction: 'Maintaining diversified benchmark exposure' },
  { id: 'apex-activist', name: 'Apex Strategic Capital', strategy: 'activist', sectorFocus: ['energy', 'manufacturing', 'logistics'], riskTolerance: 0.91, decisionIntervalSeconds: 65, nextDecisionInSeconds: 27, randomSeed: 551903, ordersPlaced: 0, lastAction: 'Reviewing governance and operating margins' },
];

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const validExchange = (value: unknown): value is MarketExchangeId =>
  typeof value === 'string' && value in MARKET_EXCHANGE_MAP;
const validSector = (value: unknown): value is SectorId =>
  typeof value === 'string' && SECTORS.some((sector) => sector.id === value);
const recordOf = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};

function makeListing(seed: SeedListing): MarketListingState {
  const price = fromNumber(seed.price);
  return {
    id: seed.id,
    symbol: seed.symbol,
    issuerName: seed.issuerName,
    exchangeId: seed.exchangeId,
    sectorId: seed.sectorId,
    businessId: null,
    price,
    fundamentalValue: price,
    previousClose: price,
    dayHigh: price,
    dayLow: price,
    sharesOutstanding: seed.sharesOutstanding,
    floatShares: seed.floatShares,
    playerFounderShares: 0,
    averageDailyVolume: seed.averageDailyVolume,
    dayVolume: 0,
    totalVolume: 0,
    volatility: seed.volatility,
    dividendYieldAnnual: seed.dividendYieldAnnual,
    orderPressure: 0,
    status: 'active',
    haltedUntilSeconds: 0,
    lastUpdatedSeconds: 0,
    priceHistory: [price],
  };
}

export function createInitialCapitalMarketsState(): CapitalMarketsState {
  const listings = SEED_LISTINGS.map(makeListing);
  const investors = INVESTOR_SEEDS.map((investor, index) => ({
    ...investor,
    assetsUnderManagement: pow10(10 + index * 2),
    sectorFocus: [...investor.sectorFocus],
  }));
  return {
    simulationSeconds: 0,
    marketConfidencePct: 65,
    benchmarkRatePct: 5,
    globalCapitalPoolUsd: pow10(48),
    marketMakerCashUsd: pow10(42),
    marketInfrastructureCashUsd: ZERO,
    totalFeesCollectedUsd: ZERO,
    totalIpoProceedsUsd: ZERO,
    pendingDividendsUsd: ZERO,
    totalTradesExecuted: 0,
    totalSharesTraded: 0,
    lastDividendPaymentDay: 0,
    listings,
    positions: [],
    transactions: [],
    investors,
    microstructure: createInitialMarketMicrostructureState(listings, investors),
  };
}

export function serializeCapitalMarketsState(state: CapitalMarketsState): SerializedCapitalMarketsState {
  return {
    ...state,
    globalCapitalPoolUsd: serializeBN(state.globalCapitalPoolUsd),
    marketMakerCashUsd: serializeBN(state.marketMakerCashUsd),
    marketInfrastructureCashUsd: serializeBN(state.marketInfrastructureCashUsd),
    totalFeesCollectedUsd: serializeBN(state.totalFeesCollectedUsd),
    totalIpoProceedsUsd: serializeBN(state.totalIpoProceedsUsd),
    pendingDividendsUsd: serializeBN(state.pendingDividendsUsd),
    listings: state.listings.map((listing) => ({
      ...listing,
      price: serializeBN(listing.price),
      fundamentalValue: serializeBN(listing.fundamentalValue),
      previousClose: serializeBN(listing.previousClose),
      dayHigh: serializeBN(listing.dayHigh),
      dayLow: serializeBN(listing.dayLow),
      priceHistory: listing.priceHistory.map(serializeBN),
    })),
    positions: state.positions.map((position) => ({
      ...position,
      costBasisUsd: serializeBN(position.costBasisUsd),
      realizedPnlUsd: serializeBN(position.realizedPnlUsd),
    })),
    transactions: state.transactions.map((transaction) => ({
      ...transaction,
      executionPriceNative: serializeBN(transaction.executionPriceNative),
      grossAmountUsd: serializeBN(transaction.grossAmountUsd),
      feeUsd: serializeBN(transaction.feeUsd),
      realizedPnlUsd: serializeBN(transaction.realizedPnlUsd),
    })),
    investors: state.investors.map((investor) => ({
      ...investor,
      assetsUnderManagement: serializeBN(investor.assetsUnderManagement),
    })),
    microstructure: serializeMarketMicrostructureState(state.microstructure),
  };
}

export function deserializeCapitalMarketsState(raw: unknown): CapitalMarketsState {
  const defaults = createInitialCapitalMarketsState();
  const data = recordOf(raw);
  if (!Array.isArray(data.listings)) return defaults;

  const seedListingById = new Map(defaults.listings.map((listing) => [listing.id, listing]));
  const listings: MarketListingState[] = [];
  for (const item of data.listings) {
    const row = recordOf(item);
    if (typeof row.id !== 'string' || !row.id || typeof row.symbol !== 'string' || !validExchange(row.exchangeId) || !validSector(row.sectorId)) continue;
    const price = deserializeBN(row.price, ZERO);
    if (!gt(price, ZERO)) continue;
    const history = Array.isArray(row.priceHistory)
      ? row.priceHistory.slice(-48).map((value) => deserializeBN(value, price)).filter((value) => gt(value, ZERO))
      : [price];
    listings.push({
      id: row.id.slice(0, 120),
      symbol: seedListingById.get(row.id)?.symbol ?? row.symbol.toUpperCase().replace(/[^A-Z0-9.]/g, '').slice(0, 12),
      issuerName: seedListingById.get(row.id)?.issuerName ?? (typeof row.issuerName === 'string' ? row.issuerName.slice(0, 120) : 'Unnamed issuer'),
      exchangeId: row.exchangeId,
      sectorId: row.sectorId,
      businessId: typeof row.businessId === 'string' ? row.businessId.slice(0, 120) : null,
      price,
      fundamentalValue: deserializeBN(row.fundamentalValue, price),
      previousClose: deserializeBN(row.previousClose, price),
      dayHigh: deserializeBN(row.dayHigh, price),
      dayLow: deserializeBN(row.dayLow, price),
      sharesOutstanding: clamp(Math.floor(Number(row.sharesOutstanding) || 1), 1, 1e15),
      floatShares: clamp(Math.floor(Number(row.floatShares) || 1), 1, 1e15),
      playerFounderShares: clamp(Math.floor(Number(row.playerFounderShares) || 0), 0, 1e15),
      averageDailyVolume: clamp(Number(row.averageDailyVolume) || 1, 1, 1e15),
      dayVolume: Math.max(0, Number(row.dayVolume) || 0),
      totalVolume: Math.max(0, Number(row.totalVolume) || 0),
      volatility: clamp(Number(row.volatility) || 0.02, 0.001, 0.25),
      dividendYieldAnnual: clamp(Number(row.dividendYieldAnnual) || 0, 0, 0.25),
      orderPressure: clamp(Number(row.orderPressure) || 0, -1, 1),
      status: row.status === 'halted' ? 'halted' : 'active',
      haltedUntilSeconds: Math.max(0, Number(row.haltedUntilSeconds) || 0),
      lastUpdatedSeconds: Math.max(0, Number(row.lastUpdatedSeconds) || 0),
      priceHistory: history.length ? history : [price],
    });
  }

  const savedListingIds = new Set(listings.map((listing) => listing.id));
  const newlySeededListingIds = new Set(defaults.listings
    .filter((listing) => !savedListingIds.has(listing.id))
    .map((listing) => listing.id));
  // Keep restored prices and player IPOs; append only newly introduced fictional seed issuers.
  for (const defaultListing of defaults.listings) {
    if (!savedListingIds.has(defaultListing.id)) listings.push(defaultListing);
  }
  const listingIds = new Set(listings.map((listing) => listing.id));
  const positions: MarketPositionState[] = Array.isArray(data.positions)
    ? data.positions.filter((item) => {
      const row = recordOf(item);
      return typeof row.listingId === 'string' && listingIds.has(row.listingId);
    }).slice(0, 10_000).map((item) => {
      const row = recordOf(item);
      return {
        listingId: String(row.listingId),
        shares: clamp(Math.floor(Number(row.shares) || 0), 0, 1e15),
        costBasisUsd: deserializeBN(row.costBasisUsd, ZERO),
        realizedPnlUsd: deserializeBN(row.realizedPnlUsd, ZERO),
      };
    }).filter((position) => position.shares > 0)
    : [];

  const transactions: MarketTransactionState[] = Array.isArray(data.transactions)
    ? data.transactions.slice(-500).map((item) => {
      const row = recordOf(item);
      return {
        id: typeof row.id === 'string' ? row.id.slice(0, 160) : 'market-transaction',
        listingId: typeof row.listingId === 'string' ? row.listingId.slice(0, 120) : '',
        symbol: typeof row.symbol === 'string' ? row.symbol.slice(0, 12) : '',
        exchangeId: validExchange(row.exchangeId) ? row.exchangeId : 'nyse',
        side: row.side === 'sell' || row.side === 'ipo' || row.side === 'dividend' ? row.side : 'buy',
        shares: Math.max(0, Math.floor(Number(row.shares) || 0)),
        executionPriceNative: deserializeBN(row.executionPriceNative, ZERO),
        grossAmountUsd: deserializeBN(row.grossAmountUsd, ZERO),
        feeUsd: deserializeBN(row.feeUsd, ZERO),
        realizedPnlUsd: deserializeBN(row.realizedPnlUsd, ZERO),
        timestamp: Math.max(0, Number(row.timestamp) || 0),
      };
    })
    : [];

  const investors: MarketInvestorState[] = defaults.investors.map((fallback) => {
    const row = Array.isArray(data.investors)
      ? recordOf(data.investors.find((candidate) => recordOf(candidate).id === fallback.id))
      : {};
    return {
      ...fallback,
      assetsUnderManagement: deserializeBN(row.assetsUnderManagement, fallback.assetsUnderManagement),
      nextDecisionInSeconds: clamp(Number(row.nextDecisionInSeconds) || fallback.nextDecisionInSeconds, 0.1, 3600),
      randomSeed: Math.max(1, Math.floor(Number(row.randomSeed) || fallback.randomSeed)),
      ordersPlaced: Math.max(0, Math.floor(Number(row.ordersPlaced) || 0)),
      lastAction: typeof row.lastAction === 'string' ? row.lastAction.slice(0, 160) : fallback.lastAction,
    };
  });

  return {
    simulationSeconds: Math.max(0, Number(data.simulationSeconds) || 0),
    marketConfidencePct: clamp(Number(data.marketConfidencePct) || defaults.marketConfidencePct, 0, 100),
    benchmarkRatePct: clamp(Number(data.benchmarkRatePct) || defaults.benchmarkRatePct, 0, 100),
    globalCapitalPoolUsd: deserializeBN(data.globalCapitalPoolUsd, defaults.globalCapitalPoolUsd),
    marketMakerCashUsd: deserializeBN(data.marketMakerCashUsd, defaults.marketMakerCashUsd),
    marketInfrastructureCashUsd: deserializeBN(data.marketInfrastructureCashUsd, ZERO),
    totalFeesCollectedUsd: deserializeBN(data.totalFeesCollectedUsd, ZERO),
    totalIpoProceedsUsd: deserializeBN(data.totalIpoProceedsUsd, ZERO),
    pendingDividendsUsd: deserializeBN(data.pendingDividendsUsd, ZERO),
    totalTradesExecuted: Math.max(0, Math.floor(Number(data.totalTradesExecuted) || 0)),
    totalSharesTraded: Math.max(0, Number(data.totalSharesTraded) || 0),
    lastDividendPaymentDay: Math.max(0, Math.floor(Number(data.lastDividendPaymentDay) || 0)),
    listings,
    positions,
    transactions,
    investors,
    microstructure: deserializeMarketMicrostructureState(data.microstructure, listings, investors, newlySeededListingIds),
  };
}

function nextRandom(seedValue: number): { seed: number; value: number } {
  let seed = seedValue | 0;
  if (seed === 0) seed = 0x6d2b79f5;
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  const normalized = seed >>> 0;
  return { seed: normalized, value: normalized / 0x1_0000_0000 };
}

function chooseInvestorTarget(investor: MarketInvestorState, listings: MarketListingState[], confidence: number, rate: number): { listingId: string; direction: number; description: string } {
  const candidates = listings.filter((listing) => listing.status === 'active');
  if (!candidates.length) return { listingId: '', direction: 0, description: 'Waiting for market liquidity' };
  const scored = candidates.map((listing) => {
    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
    const discount = log10(div(listing.fundamentalValue, listing.price));
    const sectorFit = investor.sectorFocus.includes(listing.sectorId) ? 0.3 : 0;
    const demand = listing.orderPressure;
    let score = sectorFit + discount * 0.6;
    if (investor.strategy === 'growth') score += ['tech', 'healthcare', 'aerospace'].includes(listing.sectorId) ? 0.45 : -0.1;
    if (investor.strategy === 'macro') score += (confidence - 50) / 100 - (rate - 5) / 100;
    if (investor.strategy === 'passive') score += 0.25;
    if (investor.strategy === 'activist') score += ['energy', 'manufacturing', 'logistics'].includes(listing.sectorId) ? 0.35 : 0;
    if (investor.strategy === 'value') score += discount > 0.03 ? 0.55 : -0.1;
    score += demand * 0.12 + exchange.transactionFeePct * -1;
    return { listing, score, discount };
  }).sort((a, b) => b.score - a.score || a.listing.symbol.localeCompare(b.listing.symbol));
  const target = scored[0];
  let direction = 1;
  if (investor.strategy === 'macro') direction = confidence >= 48 && rate < 12 ? 1 : -1;
  else if (investor.strategy === 'value') direction = target.discount > 0.015 ? 1 : target.discount < -0.06 ? -1 : 0.25;
  else if (investor.strategy === 'growth') direction = target.listing.sectorId === 'tech' || target.listing.sectorId === 'healthcare' || target.listing.sectorId === 'aerospace' ? 1 : -0.25;
  else if (investor.strategy === 'passive') direction = 0.55;
  else direction = target.discount > -0.04 ? 1 : -0.6;
  return {
    listingId: target.listing.id,
    direction,
    description: direction >= 0 ? 'Added institutional buy pressure to' : 'Reduced exposure to',
  };
}

function advanceInvestors(
  investors: MarketInvestorState[],
  listings: MarketListingState[],
  dt: number,
  confidence: number,
  rate: number
): { investors: MarketInvestorState[]; pressureByListing: Map<string, number>; volumeByListing: Map<string, number> } {
  const pressureByListing = new Map<string, number>();
  const volumeByListing = new Map<string, number>();
  const nextInvestors = investors.map((original) => {
    let investor = { ...original };
    let remaining = dt;
    let decisions = 0;
    while (remaining > 0 && decisions < Math.min(256, Math.ceil(dt / investor.decisionIntervalSeconds) + 2)) {
      const step = Math.min(remaining, investor.nextDecisionInSeconds);
      remaining -= step;
      investor.nextDecisionInSeconds -= step;
      if (investor.nextDecisionInSeconds > 0) break;
      const decision = chooseInvestorTarget(investor, listings, confidence, rate);
      const random = nextRandom(investor.randomSeed);
      investor.randomSeed = random.seed;
      investor.ordersPlaced += decision.listingId ? 1 : 0;
      investor.lastAction = decision.listingId
        ? decision.description + ' ' + (listings.find((listing) => listing.id === decision.listingId)?.symbol ?? 'market')
        : decision.description;
      if (decision.listingId) {
        const capitalPower = clamp(1 + (investor.assetsUnderManagement.e - 10) * 0.025, 0.8, 4);
        const intensity = (0.22 + random.value * 0.28) * (0.5 + investor.riskTolerance) * capitalPower;
        pressureByListing.set(decision.listingId, (pressureByListing.get(decision.listingId) ?? 0) + decision.direction * intensity);
        const target = listings.find((listing) => listing.id === decision.listingId);
        if (target) volumeByListing.set(target.id, (volumeByListing.get(target.id) ?? 0) + target.averageDailyVolume * (0.0002 + random.value * 0.0004));
      }
      investor.nextDecisionInSeconds = investor.decisionIntervalSeconds * (0.82 + random.value * 0.36);
      decisions += 1;
    }
    if (remaining > 0) investor.nextDecisionInSeconds = Math.max(0.1, investor.nextDecisionInSeconds - remaining);
    return investor;
  });
  return { investors: nextInvestors, pressureByListing, volumeByListing };
}

export interface CapitalMarketsAdvanceResult {
  state: CapitalMarketsState;
  dividendPayoutUsd: BigNum;
  dividendPaymentDay: number;
}

export function advanceCapitalMarkets(
  current: CapitalMarketsState,
  dt: number,
  economy: EconomicSummary,
  elapsedSeconds: number
): CapitalMarketsAdvanceResult {
  const safeDt = clamp(dt, 0, 86_400);
  if (safeDt <= 0) return { state: current, dividendPayoutUsd: ZERO, dividendPaymentDay: current.lastDividendPaymentDay };
  const simulationSeconds = current.simulationSeconds + safeDt;
  const day = Math.floor((elapsedSeconds + safeDt) / 86_400);
  const marketConfidencePct = clamp(economy.businessEnvironment.marketConfidencePct, 0, 100);
  const benchmarkRatePct = clamp(economy.businessEnvironment.benchmarkInterestRatePct, 0, 100);
  const flow = {
    investors: current.investors,
    pressureByListing: new Map<string, number>(),
    volumeByListing: new Map<string, number>(),
  };
  const globalCapitalPoolUsd = max(current.globalCapitalPoolUsd, pow10(Math.max(48, economy.totalAssets.e + 24)));
  const marketMakerCashUsd = max(current.marketMakerCashUsd, pow10(Math.max(42, economy.totalAssets.e + 20)));
  const globalCorporateUniverse = computeGlobalCorporateUniverse({ elapsedSeconds: elapsedSeconds + safeDt });
  const companyByListingId = new Map(
    globalCorporateUniverse.companies
      .filter((company) => company.profile.marketListingId !== null)
      .map((company) => [company.profile.marketListingId as string, company])
  );
  const investors = flow.investors.map((investor, index) => ({
    ...investor,
    assetsUnderManagement: max(investor.assetsUnderManagement, pow10(Math.max(10, economy.totalAssets.e + 8 + index * 2))),
  }));

  const listings = current.listings.map((original) => {
    const listing = { ...original };
    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
    const issuer = companyByListingId.get(listing.id);
    const sector = economy.sectors[listing.sectorId];
    const demand = economy.businessEnvironment.sectorDemandMultipliers[listing.sectorId] ?? 1;
    const playerSectorMargin = gt(sector?.revenuePerSec ?? ZERO, ZERO)
      ? clamp(toNumberClamped(div(sector.netIncomePerSec, sector.revenuePerSec)), -1, 1)
      : 0;
    // Fictional public issuers use their own modeled financials; player IPOs retain the sector-based fallback.
    const issuerGrowth = issuer
      ? clamp(
          (issuer.annualGrowthPct - 4) * 0.0025
            + issuer.operatingMarginPct * 0.0008
            + (issuer.competitiveIndex - issuer.profile.competitiveStrength) * 0.00015,
          -0.08,
          0.08
        )
      : clamp((demand - 1) * 0.32 + playerSectorMargin * 0.07, -0.08, 0.08);
    const growthSignal = clamp(
      issuerGrowth + (marketConfidencePct - 50) * 0.0012 - (benchmarkRatePct - 5) * 0.0015,
      -0.08,
      0.08
    );
    const fundamentalGrowth = 1 + growthSignal * safeDt / 3_600;
    listing.fundamentalValue = mulScalar(listing.fundamentalValue, Math.max(0.0001, fundamentalGrowth));

    const coolingDown = original.status === 'halted' && simulationSeconds < original.haltedUntilSeconds;
    // Executable order flow is produced exclusively by the central limit order book.
    const pressure = 0;
    const fairGap = clamp(log10(div(listing.fundamentalValue, listing.price)), -1.2, 1.2);
    const marketTimeFactor = Math.sqrt(safeDt);
    const convergence = fairGap * 0.0035 * marketTimeFactor;
    const flowImpact = pressure * listing.volatility * 0.018 * marketTimeFactor;
    const macroImpact = (marketConfidencePct - 50) * 0.0000007 * safeDt - (benchmarkRatePct - current.benchmarkRatePct) * 0.00001;
    const movePct = clamp(convergence + flowImpact + macroImpact, -0.08, 0.08);
    listing.price = coolingDown ? original.price : mulScalar(listing.price, Math.max(0.01, 1 + movePct));
    listing.orderPressure = pressure;

    const isNewDay = day > Math.floor(elapsedSeconds / 86_400);
    if (isNewDay) {
      listing.previousClose = original.price;
      listing.dayHigh = listing.price;
      listing.dayLow = listing.price;
      listing.dayVolume = 0;
    } else {
      if (gt(listing.price, listing.dayHigh)) listing.dayHigh = listing.price;
      if (!gt(listing.price, listing.dayLow)) listing.dayLow = listing.price;
    }

    const executedVolume = 0;
    listing.dayVolume += executedVolume;
    listing.totalVolume += executedVolume;

    const change = Math.abs(toNumberClamped(div(listing.price, listing.previousClose)) - 1);
    if (change >= 0.18 && listing.status !== 'halted') {
      listing.status = 'halted';
      listing.haltedUntilSeconds = simulationSeconds + 90;
    } else if (listing.status === 'halted' && simulationSeconds >= listing.haltedUntilSeconds) {
      listing.status = 'active';
    }
    listing.lastUpdatedSeconds = simulationSeconds;
    if (Math.floor(simulationSeconds / 60) > Math.floor(current.simulationSeconds / 60)) {
      listing.priceHistory = [...listing.priceHistory, listing.price].slice(-48);
    }
    return listing;
  });

  let pendingDividendsUsd = current.pendingDividendsUsd;
  for (const position of current.positions) {
    const listing = listings.find((item) => item.id === position.listingId);
    if (!listing || position.shares <= 0 || listing.dividendYieldAnnual <= 0) continue;
    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
    const accrual = mulScalar(listing.price, position.shares * exchange.fxToUsd * listing.dividendYieldAnnual * safeDt / 31_536_000);
    pendingDividendsUsd = add(pendingDividendsUsd, accrual);
  }

  const due = day > current.lastDividendPaymentDay && gt(pendingDividendsUsd, ZERO);
  const dividendPayoutUsd = due
    ? (gte(current.marketMakerCashUsd, pendingDividendsUsd) ? pendingDividendsUsd : current.marketMakerCashUsd)
    : ZERO;

  return {
    state: {
      ...current,
      simulationSeconds,
      marketConfidencePct,
      benchmarkRatePct,
      listings,
      investors,
      globalCapitalPoolUsd,
      marketMakerCashUsd,
      pendingDividendsUsd,
      lastDividendPaymentDay: day > current.lastDividendPaymentDay && (!gt(pendingDividendsUsd, ZERO) || !gt(dividendPayoutUsd, ZERO)) ? day : current.lastDividendPaymentDay,
    },
    dividendPayoutUsd,
    dividendPaymentDay: day,
  };
}

export function settleCapitalMarketDividends(state: CapitalMarketsState, payoutUsd: BigNum, paymentDay: number): CapitalMarketsState {
  if (!gt(payoutUsd, ZERO)) return { ...state, lastDividendPaymentDay: Math.max(state.lastDividendPaymentDay, paymentDay) };
  return {
    ...state,
    pendingDividendsUsd: subFloorZero(state.pendingDividendsUsd, payoutUsd),
    marketMakerCashUsd: subFloorZero(state.marketMakerCashUsd, payoutUsd),
    lastDividendPaymentDay: Math.max(state.lastDividendPaymentDay, paymentDay),
  };
}

function marketJournal(
  state: GameState,
  transactionId: string,
  description: string,
  sourceType: 'market_trade' | 'market_ipo',
  lines: JournalEntry['lines'],
  reference: string
) {
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { ok: false, registry: state.corporateRegistry, message: 'No active legal entity is available for market accounting.' };
  const entry: JournalEntry = {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    description,
    entityId: entity.id,
    sourceType,
    reference,
    lines: lines.map((line) => ({ ...line, currency: entity.functionalCurrency })),
  };
  return appendBalancedJournal(state.corporateRegistry, entry);
}

function recordTransaction(state: CapitalMarketsState, transaction: MarketTransactionState): CapitalMarketsState {
  return { ...state, transactions: [transaction, ...state.transactions].slice(0, 500) };
}

export interface CapitalMarketActionResult {
  state: GameState;
  ok: boolean;
  message?: string;
}

export function executeCapitalMarketTrade(
  state: GameState,
  listingId: string,
  side: MarketSide,
  requestedShares: number
): CapitalMarketActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const markets = state.capitalMarkets;
  const listing = markets.listings.find((item) => item.id === listingId);
  if (!listing) return { state, ok: false, message: 'Listed security was not found.' };
  if (listing.status !== 'active') return { state, ok: false, message: 'Trading is temporarily halted for this security.' };
  const shares = Math.floor(requestedShares);
  if (!Number.isFinite(requestedShares) || shares <= 0 || shares > 1_000_000_000_000) {
    return { state, ok: false, message: 'Enter a valid whole-share quantity.' };
  }
  const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
  const ownPosition = markets.positions.find((position) => position.listingId === listingId);
  const ownedShares = ownPosition?.shares ?? 0;
  const spread = exchange.spreadPct / 2;
  const marketImpact = clamp((shares / Math.max(1, listing.averageDailyVolume)) * listing.volatility * 0.025, 0, 0.08);
  const executionPriceNative = mulScalar(listing.price, side === 'buy' ? 1 + spread + marketImpact : Math.max(0.01, 1 - spread - marketImpact));
  const grossAmountUsd = mulScalar(executionPriceNative, shares * getMarketFxToUsd(state.capitalMarkets.microstructure, exchange.currency));
  const feeUsd = mulScalar(grossAmountUsd, exchange.transactionFeePct);
  const timestamp = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = `market-trade:${listingId}:${side}:${markets.totalTradesExecuted + 1}`;
  const zeroLine = (accountCode: string, description: string) => ({ accountCode, description, currency: 'USD', debit: ZERO, credit: ZERO });

  if (side === 'buy') {
    const availableFloat = Math.max(0, listing.floatShares - ownedShares);
    if (shares > availableFloat) return { state, ok: false, message: 'The requested quantity exceeds the available public float.' };
    const totalCost = add(grossAmountUsd, feeUsd);
    if (!gte(state.cash, totalCost)) return { state, ok: false, message: 'Insufficient liquid cash for the trade and transaction fee.' };
    const journal = marketJournal(state, transactionId, `Equity purchase — ${listing.symbol}`, 'market_trade', [
      { ...zeroLine('ASSET.MARKET_SECURITIES', 'Equity securities acquired'), debit: grossAmountUsd },
      { ...zeroLine('EXPENSE.MARKET_FEES', 'Exchange and brokerage fees'), debit: feeUsd },
      { ...zeroLine('ASSET.CASH', 'Cash paid for equity purchase'), credit: totalCost },
    ], listing.symbol);
    if (!journal.ok) return { state, ok: false, message: journal.message };
    const positions = ownPosition
      ? markets.positions.map((position) => position.listingId === listingId
        ? { ...position, shares: position.shares + shares, costBasisUsd: add(position.costBasisUsd, grossAmountUsd) }
        : position)
      : [...markets.positions, { listingId, shares, costBasisUsd: grossAmountUsd, realizedPnlUsd: ZERO }];
    const updatedMarkets = recordTransaction({
      ...markets,
      positions,
      marketMakerCashUsd: add(markets.marketMakerCashUsd, grossAmountUsd),
      marketInfrastructureCashUsd: add(markets.marketInfrastructureCashUsd, feeUsd),
      totalFeesCollectedUsd: add(markets.totalFeesCollectedUsd, feeUsd),
      totalTradesExecuted: markets.totalTradesExecuted + 1,
      totalSharesTraded: markets.totalSharesTraded + shares,
    }, {
      id: transactionId, listingId, symbol: listing.symbol, exchangeId: listing.exchangeId, side, shares,
      executionPriceNative, grossAmountUsd, feeUsd, realizedPnlUsd: ZERO, timestamp,
    });
    return {
      state: { ...state, cash: sub(state.cash, totalCost), lifetimeNetProfit: sub(state.lifetimeNetProfit, feeUsd), corporateRegistry: journal.registry, capitalMarkets: updatedMarkets },
      ok: true,
      message: `Bought ${shares.toLocaleString()} ${listing.symbol} shares.`,
    };
  }

  if (!ownPosition || ownPosition.shares < shares) return { state, ok: false, message: 'The portfolio does not contain enough tradable shares.' };
  if (!gte(markets.marketMakerCashUsd, grossAmountUsd)) return { state, ok: false, message: 'Market counterparty liquidity is insufficient for this sell order.' };
  const netProceeds = subFloorZero(grossAmountUsd, feeUsd);
  const averageCost = divScalar(ownPosition.costBasisUsd, ownPosition.shares);
  const costBasisSold = mulScalar(averageCost, shares);
  const realizedPnlUsd = sub(sub(grossAmountUsd, costBasisSold), feeUsd);
  const gain = gt(grossAmountUsd, costBasisSold);
  const loss = gt(costBasisSold, grossAmountUsd);
  const lines: JournalEntry['lines'] = [
    { ...zeroLine('ASSET.CASH', 'Cash received from equity sale'), debit: netProceeds },
    { ...zeroLine('EXPENSE.MARKET_FEES', 'Exchange and brokerage fees'), debit: feeUsd },
    { ...zeroLine('ASSET.MARKET_SECURITIES', 'Carrying value of equity securities sold'), credit: costBasisSold },
  ];
  if (gain) lines.push({ ...zeroLine('REVENUE.MARKET_REALIZED_GAINS', 'Realized equity gain'), credit: sub(grossAmountUsd, costBasisSold) });
  if (loss) lines.push({ ...zeroLine('EXPENSE.MARKET_REALIZED_LOSSES', 'Realized equity loss'), debit: sub(costBasisSold, grossAmountUsd) });
  const journal = marketJournal(state, transactionId, `Equity sale — ${listing.symbol}`, 'market_trade', lines, listing.symbol);
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const remainingShares = ownPosition.shares - shares;
  const remainingCost = subFloorZero(ownPosition.costBasisUsd, costBasisSold);
  const positions = remainingShares > 0
    ? markets.positions.map((position) => position.listingId === listingId
      ? { ...position, shares: remainingShares, costBasisUsd: remainingCost, realizedPnlUsd: add(position.realizedPnlUsd, realizedPnlUsd) }
      : position)
    : markets.positions.filter((position) => position.listingId !== listingId);
  const updatedMarkets = recordTransaction({
    ...markets,
    positions,
    marketMakerCashUsd: subFloorZero(markets.marketMakerCashUsd, grossAmountUsd),
    marketInfrastructureCashUsd: add(markets.marketInfrastructureCashUsd, feeUsd),
    totalFeesCollectedUsd: add(markets.totalFeesCollectedUsd, feeUsd),
    totalTradesExecuted: markets.totalTradesExecuted + 1,
    totalSharesTraded: markets.totalSharesTraded + shares,
  }, {
    id: transactionId, listingId, symbol: listing.symbol, exchangeId: listing.exchangeId, side, shares,
    executionPriceNative, grossAmountUsd, feeUsd, realizedPnlUsd, timestamp,
  });
  return {
    state: {
      ...state,
      cash: add(state.cash, netProceeds),
      lifetimeNetProfit: add(state.lifetimeNetProfit, realizedPnlUsd),
      corporateRegistry: journal.registry,
      capitalMarkets: updatedMarkets,
    },
    ok: true,
    message: `Sold ${shares.toLocaleString()} ${listing.symbol} shares.`,
  };
}

export function launchCapitalMarketIpo(
  state: GameState,
  businessId: string,
  exchangeId: MarketExchangeId
): CapitalMarketActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const definition = BUSINESS_MAP[businessId];
  const businessState = state.businesses[businessId];
  const exchange = MARKET_EXCHANGE_MAP[exchangeId];
  if (!definition || !businessState || businessState.owned < 3) {
    return { state, ok: false, message: 'An IPO requires at least three owned operating units.' };
  }
  if (!exchange) return { state, ok: false, message: 'The selected exchange is unavailable.' };
  if (state.capitalMarkets.listings.some((listing) => listing.businessId === businessId)) {
    return { state, ok: false, message: 'This company is already listed on a stock exchange.' };
  }
  const economy = computeEconomy(state);
  const metrics = economy.businesses[businessId];
  if (!metrics || !gt(metrics.netIncomePerSec, ZERO)) {
    return { state, ok: false, message: 'The issuer must demonstrate positive operating income before an IPO.' };
  }
  if (!gte(metrics.valuation, fromNumber(10_000))) {
    return { state, ok: false, message: 'The issuer valuation must reach at least USD 10,000.' };
  }

  const sharesOutstanding = 100_000;
  const floatShares = 25_000;
  const founderShares = sharesOutstanding - floatShares;
  const fxToUsd = getMarketFxToUsd(state.capitalMarkets.microstructure, exchange.currency);
  const nativePrice = divScalar(metrics.valuation, sharesOutstanding * fxToUsd);
  const grossAmountUsd = mulScalar(nativePrice, floatShares * fxToUsd);
  const feeUsd = mulScalar(grossAmountUsd, exchange.ipoFeePct);
  const netProceeds = subFloorZero(grossAmountUsd, feeUsd);
  if (!gt(grossAmountUsd, ZERO) || !gte(state.capitalMarkets.globalCapitalPoolUsd, grossAmountUsd)) {
    return { state, ok: false, message: 'Primary-market institutional capital is insufficient for this offering.' };
  }

  const baseSymbol = businessId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5).padEnd(3, 'X');
  let symbol = baseSymbol;
  let suffix = 1;
  while (state.capitalMarkets.listings.some((listing) => listing.symbol === symbol)) {
    symbol = (baseSymbol.slice(0, 4) + suffix.toString().padStart(2, '0')).slice(0, 8);
    suffix += 1;
  }
  const listingId = 'ipo-' + businessId;
  const listing: MarketListingState = {
    id: listingId,
    symbol,
    issuerName: definition.name,
    exchangeId,
    sectorId: definition.sectorId,
    businessId,
    price: nativePrice,
    fundamentalValue: nativePrice,
    previousClose: nativePrice,
    dayHigh: nativePrice,
    dayLow: nativePrice,
    sharesOutstanding,
    floatShares,
    playerFounderShares: founderShares,
    averageDailyVolume: Math.max(500, Math.floor(floatShares * 0.04)),
    dayVolume: 0,
    totalVolume: 0,
    volatility: 0.028,
    dividendYieldAnnual: 0,
    orderPressure: 0,
    status: 'active',
    haltedUntilSeconds: 0,
    lastUpdatedSeconds: state.capitalMarkets.simulationSeconds,
    priceHistory: [nativePrice],
  };
  const transactionId = `market-ipo:${businessId}:${state.corporateRegistry.nextJournalSequence}`;
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { state, ok: false, message: 'No active legal entity is available for IPO accounting.' };
  const journalEntry: JournalEntry = {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    description: `Initial public offering — ${definition.name}`,
    entityId: entity.id,
    sourceType: 'market_ipo',
    reference: symbol,
    lines: [
      { accountCode: 'ASSET.CASH', description: 'Net IPO proceeds received', currency: entity.functionalCurrency, debit: netProceeds, credit: ZERO },
      { accountCode: 'EXPENSE.IPO_UNDERWRITING_FEES', description: 'IPO underwriting and exchange fees', currency: entity.functionalCurrency, debit: feeUsd, credit: ZERO },
      { accountCode: 'EQUITY.COMMON_STOCK', description: 'New public share capital issued', currency: entity.functionalCurrency, debit: ZERO, credit: grossAmountUsd },
    ],
  };
  const journal = appendBalancedJournal(state.corporateRegistry, journalEntry);
  if (!journal.ok) return { state, ok: false, message: journal.message };

  const transaction: MarketTransactionState = {
    id: transactionId,
    listingId,
    symbol,
    exchangeId,
    side: 'ipo',
    shares: floatShares,
    executionPriceNative: nativePrice,
    grossAmountUsd,
    feeUsd,
    realizedPnlUsd: ZERO,
    timestamp: journalEntry.postedAt,
  };
  const capitalMarkets = recordTransaction({
    ...state.capitalMarkets,
    listings: [...state.capitalMarkets.listings, listing],
    globalCapitalPoolUsd: subFloorZero(state.capitalMarkets.globalCapitalPoolUsd, grossAmountUsd),
    marketInfrastructureCashUsd: add(state.capitalMarkets.marketInfrastructureCashUsd, feeUsd),
    totalFeesCollectedUsd: add(state.capitalMarkets.totalFeesCollectedUsd, feeUsd),
    totalIpoProceedsUsd: add(state.capitalMarkets.totalIpoProceedsUsd, grossAmountUsd),
  }, transaction);
  return {
    state: {
      ...state,
      cash: add(state.cash, netProceeds),
      lifetimeNetProfit: sub(state.lifetimeNetProfit, feeUsd),
      corporateRegistry: journal.registry,
      capitalMarkets,
    },
    ok: true,
    message: `IPO completed: ${symbol} listed on ${exchange.name}. Net primary capital entered the corporate treasury.`,
  };
}

export interface CapitalMarketsPortfolioMetrics {
  marketValueUsd: BigNum;
  costBasisUsd: BigNum;
  unrealizedPnlUsd: BigNum;
  realizedPnlUsd: BigNum;
  positionCount: number;
}

export function getCapitalMarketsPortfolioMetrics(state: CapitalMarketsState): CapitalMarketsPortfolioMetrics {
  let marketValueUsd = ZERO;
  let costBasisUsd = ZERO;
  let realizedPnlUsd = ZERO;
  let positionCount = 0;
  for (const position of state.positions) {
    const listing = state.listings.find((item) => item.id === position.listingId);
    if (!listing) continue;
    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
    marketValueUsd = add(marketValueUsd, mulScalar(listing.price, position.shares * getMarketFxToUsd(state.microstructure, exchange.currency)));
    costBasisUsd = add(costBasisUsd, position.costBasisUsd);
    realizedPnlUsd = add(realizedPnlUsd, position.realizedPnlUsd);
    positionCount += 1;
  }
  return { marketValueUsd, costBasisUsd, unrealizedPnlUsd: sub(marketValueUsd, costBasisUsd), realizedPnlUsd, positionCount };
}

export function getGlobalMarketCapitalizationUsd(state: CapitalMarketsState): BigNum {
  return state.listings.reduce((total, listing) => {
    const exchange = MARKET_EXCHANGE_MAP[listing.exchangeId];
    return add(total, mulScalar(listing.price, listing.sharesOutstanding * getMarketFxToUsd(state.microstructure, exchange.currency)));
  }, ZERO);
}
