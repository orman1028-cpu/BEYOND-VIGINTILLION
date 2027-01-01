import {
  add, div, divScalar, fromNumber, gt, gte, log10, max, mulScalar, pow10,
  serializeBN, deserializeBN, sub, subFloorZero, toNumberClamped, ZERO, type BigNum,
} from './bigNum';
import { appendBalancedJournal } from './regulatory/accounting';
import { checkParentEntityCompliance } from './causal/compliance';
import { createExternalCounterpartyRecord } from './regulatory/registry';
import { evaluateRegulatoryTransaction } from './regulatory/evaluator';
import type { JournalEntry, GateStatus } from './regulatory/types';
import type {
  CapitalMarketsState,
  EconomicSummary,
  GameState,
  MarketComplianceCaseState,
  MarketExchangeId,
  MarketFxRateState,
  MarketInstitutionPortfolioState,
  MarketInvestorState,
  MarketListingState,
  MarketMicrostructureState,
  MarketOrderState,
  MarketOrderType,
  MarketParticipantKind,
  MarketSettlementState,
  MarketSide,
  MarketTimeInForce,
  SerializedMarketMicrostructureState,
} from './types';

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
const safeString = (value: unknown, fallback: string, maxLength = 160) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, maxLength) : fallback;

const EXCHANGE_CURRENCY: Record<MarketExchangeId, string> = {
  nyse: 'USD', nasdaq: 'USD', lse: 'GBP', tse: 'JPY', idx: 'IDR',
};
const EXCHANGE_FEE: Record<MarketExchangeId, number> = {
  nyse: 0.0015, nasdaq: 0.0012, lse: 0.0016, tse: 0.0014, idx: 0.0018,
};
const FX_REFERENCE: Record<string, { rate: number; volatility: number; localRate: number }> = {
  USD: { rate: 1, volatility: 0.001, localRate: 5 },
  GBP: { rate: 1.27, volatility: 0.006, localRate: 4.5 },
  JPY: { rate: 0.0067, volatility: 0.009, localRate: 0.1 },
  IDR: { rate: 0.000061, volatility: 0.008, localRate: 6.25 },
  SGD: { rate: 0.74, volatility: 0.004, localRate: 2.5 },
  EUR: { rate: 1.08, volatility: 0.005, localRate: 3.5 },
  AED: { rate: 0.2723, volatility: 0.0015, localRate: 4.4 },
};
const INSTITUTION_DOMICILE: Record<string, { jurisdictionId: 'US' | 'SG' | 'IE' | 'AE' | 'ID'; currency: string; horizon: number; risk: number; returnTarget: number }> = {
  'atlas-value': { jurisdictionId: 'US', currency: 'USD', horizon: 1825, risk: 0.12, returnTarget: 0.08 },
  'northstar-growth': { jurisdictionId: 'SG', currency: 'SGD', horizon: 1095, risk: 0.22, returnTarget: 0.16 },
  'meridian-macro': { jurisdictionId: 'IE', currency: 'EUR', horizon: 730, risk: 0.16, returnTarget: 0.10 },
  'pioneer-index': { jurisdictionId: 'AE', currency: 'AED', horizon: 3650, risk: 0.08, returnTarget: 0.07 },
  'apex-activist': { jurisdictionId: 'ID', currency: 'IDR', horizon: 1460, risk: 0.25, returnTarget: 0.18 },
};
const LOCAL_CURRENCY_REFERENCE: Record<string, number> = {
  USD: 1, GBP: 1.27, JPY: 0.0067, IDR: 0.000061, SGD: 0.74, EUR: 1.08, AED: 0.2723,
};

function nextRandom(seedValue: number): { seed: number; value: number } {
  let seed = seedValue | 0;
  if (seed === 0) seed = 0x6d2b79f5;
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  const normalized = seed >>> 0;
  return { seed: normalized, value: normalized / 0x1_0000_0000 };
}

function currencyForExchange(exchangeId: MarketExchangeId): string {
  return EXCHANGE_CURRENCY[exchangeId];
}

export function getMarketFxToUsd(state: MarketMicrostructureState, currency: string): number {
  return state.fxRates.find((rate) => rate.currency === currency.toUpperCase())?.spotToUsd
    ?? LOCAL_CURRENCY_REFERENCE[currency.toUpperCase()]
    ?? 1;
}

function toSerializedOrder(order: MarketOrderState) {
  return { ...order, limitPrice: order.limitPrice ? serializeBN(order.limitPrice) : null };
}
function fromSerializedOrder(raw: unknown): MarketOrderState | null {
  const row = asRecord(raw);
  if (typeof row.id !== 'string' || typeof row.listingId !== 'string' ||
    (row.participantKind !== 'player' && row.participantKind !== 'institution') ||
    (row.side !== 'buy' && row.side !== 'sell') ||
    (row.orderType !== 'market' && row.orderType !== 'limit') ||
    typeof row.participantId !== 'string') return null;
  const limitPrice = row.limitPrice === null || row.limitPrice === undefined
    ? null : deserializeBN(row.limitPrice, ZERO);
  if (row.orderType === 'limit' && (!limitPrice || !gt(limitPrice, ZERO))) return null;
  return {
    id: row.id.slice(0, 160), listingId: row.listingId.slice(0, 120),
    participantKind: row.participantKind, participantId: row.participantId.slice(0, 120),
    side: row.side, orderType: row.orderType, limitPrice,
    originalShares: clamp(Math.floor(Number(row.originalShares) || 0), 0, 1e12),
    remainingShares: clamp(Math.floor(Number(row.remainingShares) || 0), 0, 1e12),
    createdAtSeconds: Math.max(0, Number(row.createdAtSeconds) || 0),
    expiresAtSeconds: Math.max(0, Number(row.expiresAtSeconds) || 0),
    sequence: Math.max(0, Math.floor(Number(row.sequence) || 0)),
    timeInForce: row.timeInForce === 'IOC' || row.timeInForce === 'DAY' ? row.timeInForce : 'GTC',
  };
}

function createFxRates(): MarketFxRateState[] {
  return Object.entries(FX_REFERENCE).map(([currency, reference]) => ({
    currency,
    spotToUsd: reference.rate,
    referenceSpotToUsd: reference.rate,
    previousSpotToUsd: reference.rate,
    dailyReturnPct: 0,
    volatility: reference.volatility,
    localPolicyRatePct: reference.localRate,
    reservesUsd: pow10(currency === 'USD' ? 44 : currency === 'GBP' ? 41 : currency === 'JPY' ? 43 : 40),
    dailyTurnoverUsd: ZERO,
    lastUpdatedSeconds: 0,
  }));
}

export function createInitialMarketMicrostructureState(
  listings: MarketListingState[],
  investors: MarketInvestorState[]
): MarketMicrostructureState {
  let sequence = 1;
  const institutionalPortfolios: MarketInstitutionPortfolioState[] = investors.map((investor, index) => {
    const domicile = INSTITUTION_DOMICILE[investor.id] ?? {
      jurisdictionId: 'US' as const, currency: 'USD', horizon: 1095, risk: 0.15, returnTarget: 0.1,
    };
    const positions = listings.map((listing) => {
      const shares = Math.max(100, Math.floor(listing.floatShares * 0.0004));
      const fx = FX_REFERENCE[currencyForExchange(listing.exchangeId)]?.rate ?? 1;
      return {
        listingId: listing.id,
        shares,
        costBasisUsd: mulScalar(listing.price, shares * fx),
        realizedPnlUsd: ZERO,
      };
    });
    return {
      investorId: investor.id,
      legalEntityId: 'market-institution-' + investor.id,
      jurisdictionId: domicile.jurisdictionId,
      functionalCurrency: domicile.currency,
      cashUsd: mulScalar(investor.assetsUnderManagement, 0.82),
      initialCapitalUsd: investor.assetsUnderManagement,
      positions,
      investmentHorizonDays: domicile.horizon,
      riskBudgetPct: domicile.risk,
      targetAnnualReturnPct: domicile.returnTarget,
      rebalanceThresholdPct: investor.strategy === 'passive' ? 0.12 : 0.06,
      nextDecisionInSeconds: investor.nextDecisionInSeconds,
      decisionIntervalSeconds: investor.decisionIntervalSeconds,
      randomSeed: investor.randomSeed ^ (index + 1) * 0x45d9f3b,
      ordersSubmitted: 0,
      tradesSettled: 0,
      realizedPnlUsd: ZERO,
      benchmarkValueUsd: investor.assetsUnderManagement,
      activeThesis: 'Initial strategic allocation; awaiting first fundamental review.',
      lastDecision: 'Portfolio initialized',
      lastDecisionAtSeconds: 0,
    };
  });

  const orderBook: MarketOrderState[] = [];
  for (const listing of listings) {
    const currency = currencyForExchange(listing.exchangeId);
    const fx = FX_REFERENCE[currency]?.rate ?? 1;
    for (let i = 0; i < institutionalPortfolios.length; i += 1) {
      const account = institutionalPortfolios[i];
      const investor = investors.find((item) => item.id === account.investorId);
      if (!investor) continue;
      const size = Math.max(100, Math.floor(listing.averageDailyVolume * (0.00035 + i * 0.00003)));
      const offset = 0.0006 + i * 0.00022 + listing.volatility * 0.01;
      const bidPrice = mulScalar(listing.price, 1 - offset);
      const askPrice = mulScalar(listing.price, 1 + offset);
      const position = account.positions.find((item) => item.listingId === listing.id);
      const bidId = 'seed-bid-' + listing.id + '-' + account.investorId;
      const askId = 'seed-ask-' + listing.id + '-' + account.investorId;
      orderBook.push({
        id: bidId, listingId: listing.id, participantKind: 'institution', participantId: account.investorId,
        side: 'buy', orderType: 'limit', limitPrice: bidPrice, originalShares: size, remainingShares: size,
        createdAtSeconds: 0, expiresAtSeconds: 86_400, sequence: sequence++, timeInForce: 'DAY',
      });
      if (position && position.shares >= size) {
        orderBook.push({
          id: askId, listingId: listing.id, participantKind: 'institution', participantId: account.investorId,
          side: 'sell', orderType: 'limit', limitPrice: askPrice, originalShares: size, remainingShares: size,
          createdAtSeconds: 0, expiresAtSeconds: 86_400, sequence: sequence++, timeInForce: 'DAY',
        });
      }
      // Seeded institutional cash is held in USD; exchange currency is converted only at execution.
      account.cashUsd = max(account.cashUsd, mulScalar(listing.price, size * fx * 1.25));
    }
  }

  return {
    simulationSeconds: 0,
    orderBook,
    institutionalPortfolios,
    settlements: [],
    fxRates: createFxRates(),
    complianceCases: [],
    playerEscrowCashUsd: ZERO,
    totalMatchedTrades: 0,
    totalMatchedShares: 0,
    totalSettledNotionalUsd: ZERO,
    nextOrderSequence: sequence,
    nextSettlementSequence: 1,
    systemicStressPct: 0,
    clearingStatus: 'open',
  };
}

export function serializeMarketMicrostructureState(state: MarketMicrostructureState): SerializedMarketMicrostructureState {
  return {
    ...state,
    orderBook: state.orderBook.map(toSerializedOrder),
    institutionalPortfolios: state.institutionalPortfolios.map((account) => ({
      ...account,
      cashUsd: serializeBN(account.cashUsd),
      initialCapitalUsd: serializeBN(account.initialCapitalUsd),
      positions: account.positions.map((position) => ({
        ...position,
        costBasisUsd: serializeBN(position.costBasisUsd),
        realizedPnlUsd: serializeBN(position.realizedPnlUsd),
      })),
      realizedPnlUsd: serializeBN(account.realizedPnlUsd),
      benchmarkValueUsd: serializeBN(account.benchmarkValueUsd),
    })),
    settlements: state.settlements.map((settlement) => ({
      ...settlement,
      executionPriceNative: serializeBN(settlement.executionPriceNative),
      grossAmountUsd: serializeBN(settlement.grossAmountUsd),
      buyerFeeUsd: serializeBN(settlement.buyerFeeUsd),
      sellerFeeUsd: serializeBN(settlement.sellerFeeUsd),
      buyerFxFeeUsd: serializeBN(settlement.buyerFxFeeUsd),
      sellerFxFeeUsd: serializeBN(settlement.sellerFxFeeUsd),
    })),
    fxRates: state.fxRates.map((rate) => ({
      ...rate, reservesUsd: serializeBN(rate.reservesUsd), dailyTurnoverUsd: serializeBN(rate.dailyTurnoverUsd),
    })),
    playerEscrowCashUsd: serializeBN(state.playerEscrowCashUsd),
  };
}

export function deserializeMarketMicrostructureState(
  raw: unknown,
  listings: MarketListingState[],
  investors: MarketInvestorState[],
  newlySeededListingIds: ReadonlySet<string> = new Set()
): MarketMicrostructureState {
  const defaults = createInitialMarketMicrostructureState(listings, investors);
  const data = asRecord(raw);
  if (!Array.isArray(data.orderBook) || !Array.isArray(data.institutionalPortfolios)) return defaults;
  const listingIds = new Set(listings.map((listing) => listing.id));
  const investorIds = new Set(investors.map((investor) => investor.id));
  const persistedOrderBook = data.orderBook.slice(-20_000).map(fromSerializedOrder)
    .filter((order): order is MarketOrderState => Boolean(order && listingIds.has(order.listingId) &&
      (order.participantKind === 'player' || investorIds.has(order.participantId)) && order.remainingShares > 0));
  // Seed market depth only for securities newly added during legacy-save normalization.
  const orderBook = [
    ...persistedOrderBook,
    ...defaults.orderBook.filter((order) => newlySeededListingIds.has(order.listingId)),
  ].slice(-20_000);
  const rawAccounts = new Map(data.institutionalPortfolios.map((item) => {
    const row = asRecord(item);
    return [String(row.investorId ?? ''), row] as const;
  }));
  const institutionalPortfolios = defaults.institutionalPortfolios.map((fallback) => {
    const row = rawAccounts.get(fallback.investorId) ?? {};
    const savedPositions = Array.isArray(row.positions) ? row.positions.slice(0, 10_000).map((item) => {
      const position = asRecord(item);
      return {
        listingId: safeString(position.listingId, ''),
        shares: clamp(Math.floor(Number(position.shares) || 0), 0, 1e15),
        costBasisUsd: deserializeBN(position.costBasisUsd, ZERO),
        realizedPnlUsd: deserializeBN(position.realizedPnlUsd, ZERO),
      };
    }).filter((position) => listingIds.has(position.listingId) && position.shares > 0) : fallback.positions;
    const existingPositionIds = new Set(savedPositions.map((position) => position.listingId));
    // Add opening inventory only for newly introduced securities; retain every saved holding unchanged.
    const seededPositions = fallback.positions.filter((position) =>
      newlySeededListingIds.has(position.listingId) && !existingPositionIds.has(position.listingId)
    );
    const positions = [...savedPositions, ...seededPositions];
    return {
      ...fallback,
      cashUsd: deserializeBN(row.cashUsd, fallback.cashUsd),
      initialCapitalUsd: deserializeBN(row.initialCapitalUsd, fallback.initialCapitalUsd),
      positions,
      investmentHorizonDays: clamp(Number(row.investmentHorizonDays) || fallback.investmentHorizonDays, 1, 36_500),
      riskBudgetPct: clamp(Number(row.riskBudgetPct) || fallback.riskBudgetPct, 0.01, 0.8),
      targetAnnualReturnPct: clamp(Number(row.targetAnnualReturnPct) || fallback.targetAnnualReturnPct, -0.5, 2),
      rebalanceThresholdPct: clamp(Number(row.rebalanceThresholdPct) || fallback.rebalanceThresholdPct, 0.01, 0.5),
      nextDecisionInSeconds: clamp(Number(row.nextDecisionInSeconds) || fallback.nextDecisionInSeconds, 0.1, 86_400),
      randomSeed: Math.max(1, Math.floor(Number(row.randomSeed) || fallback.randomSeed)),
      ordersSubmitted: Math.max(0, Math.floor(Number(row.ordersSubmitted) || 0)),
      tradesSettled: Math.max(0, Math.floor(Number(row.tradesSettled) || 0)),
      realizedPnlUsd: deserializeBN(row.realizedPnlUsd, ZERO),
      benchmarkValueUsd: deserializeBN(row.benchmarkValueUsd, fallback.benchmarkValueUsd),
      activeThesis: safeString(row.activeThesis, fallback.activeThesis),
      lastDecision: safeString(row.lastDecision, fallback.lastDecision),
      lastDecisionAtSeconds: Math.max(0, Number(row.lastDecisionAtSeconds) || 0),
    };
  });
  const settlements = Array.isArray(data.settlements) ? data.settlements.slice(-20_000).map((item) => {
    const row = asRecord(item);
    const status = row.status === 'settled' ? 'settled' as const
      : row.status === 'held' ? 'held' as const
      : row.status === 'cancelled' ? 'cancelled' as const
      : 'pending' as const;
    const exchangeId = ['nyse', 'nasdaq', 'lse', 'tse', 'idx'].includes(String(row.exchangeId))
      ? row.exchangeId as MarketExchangeId : 'nyse';
    return {
      id: safeString(row.id, 'settlement-legacy'),
      orderId: safeString(row.orderId, ''),
      listingId: safeString(row.listingId, ''),
      symbol: safeString(row.symbol, ''),
      exchangeId,
      buyerKind: row.buyerKind === 'institution' ? 'institution' as const : 'player' as const,
      buyerId: safeString(row.buyerId, 'player'),
      sellerKind: row.sellerKind === 'institution' ? 'institution' as const : 'player' as const,
      sellerId: safeString(row.sellerId, 'player'),
      shares: clamp(Math.floor(Number(row.shares) || 0), 0, 1e12),
      executionPriceNative: deserializeBN(row.executionPriceNative, ZERO),
      grossAmountUsd: deserializeBN(row.grossAmountUsd, ZERO),
      fxToUsd: clamp(Number(row.fxToUsd) || 1, 0.000000000001, 1e9),
      buyerFeeUsd: deserializeBN(row.buyerFeeUsd, ZERO),
      sellerFeeUsd: deserializeBN(row.sellerFeeUsd, ZERO),
      buyerFxFeeUsd: deserializeBN(row.buyerFxFeeUsd, ZERO),
      sellerFxFeeUsd: deserializeBN(row.sellerFxFeeUsd, ZERO),
      createdAtSeconds: Math.max(0, Number(row.createdAtSeconds) || 0),
      settleAtSeconds: Math.max(0, Number(row.settleAtSeconds) || 0),
      status,
      regulatoryStatus: typeof row.regulatoryStatus === 'string' ? row.regulatoryStatus as GateStatus : 'REVIEW',
      complianceCaseId: typeof row.complianceCaseId === 'string' ? row.complianceCaseId : null,
    };
  }).filter((item) => listingIds.has(item.listingId)) : [];
  const fxRates = Array.isArray(data.fxRates) ? data.fxRates.map((item) => {
    const row = asRecord(item);
    const currency = safeString(row.currency, 'USD', 3).toUpperCase();
    const fallback = createFxRates().find((rate) => rate.currency === currency) ?? createFxRates()[0];
    const spotToUsd = clamp(Number(row.spotToUsd) || fallback.spotToUsd, 1e-12, 1e9);
    return {
      currency, spotToUsd, referenceSpotToUsd: clamp(Number(row.referenceSpotToUsd) || fallback.referenceSpotToUsd, 1e-12, 1e9),
      previousSpotToUsd: clamp(Number(row.previousSpotToUsd) || spotToUsd, 1e-12, 1e9),
      dailyReturnPct: clamp(Number(row.dailyReturnPct) || 0, -100, 100),
      volatility: clamp(Number(row.volatility) || fallback.volatility, 0.0001, 0.5),
      localPolicyRatePct: clamp(Number(row.localPolicyRatePct) || fallback.localPolicyRatePct, 0, 100),
      reservesUsd: deserializeBN(row.reservesUsd, fallback.reservesUsd),
      dailyTurnoverUsd: deserializeBN(row.dailyTurnoverUsd, ZERO),
      lastUpdatedSeconds: Math.max(0, Number(row.lastUpdatedSeconds) || 0),
    };
  }) : defaults.fxRates;
  const complianceCases = Array.isArray(data.complianceCases) ? data.complianceCases.slice(-2_000).map((item) => {
    const row = asRecord(item);
    return {
      id: safeString(row.id, 'compliance-case'),
      settlementId: safeString(row.settlementId, ''),
      listingId: safeString(row.listingId, ''),
      participantId: safeString(row.participantId, ''),
      jurisdictionId: ['ID', 'SG', 'US', 'IE', 'AE', 'CN'].includes(String(row.jurisdictionId))
        ? row.jurisdictionId as MarketComplianceCaseState['jurisdictionId'] : 'US',
      severity: row.severity === 'high' ? 'high' as const : row.severity === 'medium' ? 'medium' as const : 'low' as const,
      status: row.status === 'cleared' ? 'cleared' as const : row.status === 'blocked' ? 'blocked' as const : 'open' as const,
      gateStatus: typeof row.gateStatus === 'string' ? row.gateStatus as GateStatus : 'REVIEW',
      reason: safeString(row.reason, 'Regulatory review required.', 500),
      createdAtSeconds: Math.max(0, Number(row.createdAtSeconds) || 0),
      resolvedAtSeconds: Number.isFinite(Number(row.resolvedAtSeconds)) ? Number(row.resolvedAtSeconds) : null,
    };
  }) : [];
  return {
    simulationSeconds: Math.max(0, Number(data.simulationSeconds) || 0),
    orderBook,
    institutionalPortfolios,
    settlements,
    fxRates,
    complianceCases,
    playerEscrowCashUsd: deserializeBN(data.playerEscrowCashUsd, ZERO),
    totalMatchedTrades: Math.max(0, Math.floor(Number(data.totalMatchedTrades) || 0)),
    totalMatchedShares: Math.max(0, Number(data.totalMatchedShares) || 0),
    totalSettledNotionalUsd: deserializeBN(data.totalSettledNotionalUsd, ZERO),
    nextOrderSequence: Math.max(1, Math.floor(Number(data.nextOrderSequence) || defaults.nextOrderSequence)),
    nextSettlementSequence: Math.max(1, Math.floor(Number(data.nextSettlementSequence) || 1)),
    systemicStressPct: clamp(Number(data.systemicStressPct) || 0, 0, 1),
    clearingStatus: data.clearingStatus === 'halted' || data.clearingStatus === 'stressed' ? data.clearingStatus : 'open',
  };
}

function openOrderCashCommitment(
  micro: MarketMicrostructureState,
  participantKind: MarketParticipantKind,
  participantId: string,
  listing: MarketListingState,
  excludeOrderId?: string,
): BigNum {
  const fx = getMarketFxToUsd(micro, currencyForExchange(listing.exchangeId));
  let total = ZERO;
  for (const order of micro.orderBook) {
    if (order.id === excludeOrderId || order.participantKind !== participantKind || order.participantId !== participantId ||
      order.listingId !== listing.id || order.side !== 'buy' || order.remainingShares <= 0) continue;
    if (!order.limitPrice) continue;
    const gross = mulScalar(order.limitPrice, order.remainingShares * fx);
    const fee = mulScalar(gross, EXCHANGE_FEE[listing.exchangeId] + (currencyForExchange(listing.exchangeId) === 'USD' ? 0 : 0.0015));
    total = add(total, add(gross, fee));
  }
  return total;
}

function getParticipantAvailableShares(
  micro: MarketMicrostructureState,
  kind: MarketParticipantKind,
  id: string,
  listingId: string,
  markets: CapitalMarketsState,
  excludeOrderId?: string
): number {
  const pending = micro.settlements
    .filter((item) => item.status === 'pending' || item.status === 'held')
    .filter((item) => item.sellerKind === kind && item.sellerId === id && item.listingId === listingId)
    .reduce((sum, item) => sum + item.shares, 0);
  const resting = micro.orderBook
    .filter((order) => order.id !== excludeOrderId && order.participantKind === kind && order.participantId === id &&
      order.listingId === listingId && order.side === 'sell')
    .reduce((sum, order) => sum + order.remainingShares, 0);
  const owned = kind === 'player'
    ? markets.positions.find((item) => item.listingId === listingId)?.shares ?? 0
    : micro.institutionalPortfolios.find((item) => item.investorId === id)?.positions.find((item) => item.listingId === listingId)?.shares ?? 0;
  return Math.max(0, owned - pending - resting);
}

function participantCashAvailable(
  micro: MarketMicrostructureState,
  cash: BigNum,
  kind: MarketParticipantKind,
  id: string,
  listing: MarketListingState,
  excludeOrderId?: string
): BigNum {
  const commitment = openOrderCashCommitment(micro, kind, id, listing, excludeOrderId);
  const source = kind === 'player'
    ? cash
    : micro.institutionalPortfolios.find((item) => item.investorId === id)?.cashUsd ?? ZERO;
  return subFloorZero(source, commitment);
}

function ensureInstitutionEntity(
  registry: GameState['corporateRegistry'],
  account: MarketInstitutionPortfolioState,
  now: number
) {
  const existing = registry.entities.find((entity) => entity.id === account.legalEntityId);
  if (existing) return { registry, entity: existing };
  const created = createExternalCounterpartyRecord(registry, {
    id: account.legalEntityId,
    legalName: account.investorId.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    jurisdictionId: account.jurisdictionId,
    now,
  });
  return { registry: created.registry, entity: created.entity };
}

function assessMarketSettlement(
  state: GameState,
  micro: MarketMicrostructureState,
  buyer: { kind: MarketParticipantKind; id: string },
  seller: { kind: MarketParticipantKind; id: string },
  listing: MarketListingState,
  grossUsd: BigNum,
  settlementId: string,
): { registry: GameState['corporateRegistry']; status: GateStatus; caseState: MarketComplianceCaseState | null; blocked: boolean } {
  let registry = state.corporateRegistry;
  const playerEntity = registry.entities.find((entity) => entity.id === 'player-parent-entity' && entity.isActive)
    ?? registry.entities.find((entity) => entity.isActive);
  if (!playerEntity) return { registry, status: 'BLOCK', caseState: null, blocked: true };
  const buyerAccount = buyer.kind === 'institution'
    ? micro.institutionalPortfolios.find((item) => item.investorId === buyer.id) : null;
  const sellerAccount = seller.kind === 'institution'
    ? micro.institutionalPortfolios.find((item) => item.investorId === seller.id) : null;
  if ((buyer.kind === 'institution' && !buyerAccount) || (seller.kind === 'institution' && !sellerAccount)) {
    return { registry, status: 'BLOCK', caseState: null, blocked: true };
  }
  if (registry.sanctionsScreening.blockedPartyIds.includes(buyer.id) || registry.sanctionsScreening.blockedPartyIds.includes(seller.id)) {
    return { registry, status: 'FREEZE_FUNDS', caseState: null, blocked: true };
  }
  if (buyerAccount) {
    const ensured = ensureInstitutionEntity(registry, buyerAccount, state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000);
    registry = ensured.registry;
    if (!ensured.entity) return { registry, status: 'BLOCK', caseState: null, blocked: true };
  }
  if (sellerAccount) {
    const ensured = ensureInstitutionEntity(registry, sellerAccount, state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000);
    registry = ensured.registry;
    if (!ensured.entity) return { registry, status: 'BLOCK', caseState: null, blocked: true };
  }
  const buyerEntity = buyer.kind === 'player'
    ? playerEntity
    : registry.entities.find((entity) => entity.id === buyerAccount?.legalEntityId);
  const sellerEntity = seller.kind === 'player'
    ? playerEntity
    : registry.entities.find((entity) => entity.id === sellerAccount?.legalEntityId);
  if (!buyerEntity || !sellerEntity || buyerEntity.status !== 'active' || sellerEntity.status !== 'active') {
    return { registry, status: 'BLOCK', caseState: null, blocked: true };
  }
  if (registry.sanctionsScreening.blockedPartyIds.includes(buyerEntity.id) ||
    registry.sanctionsScreening.blockedPartyIds.includes(sellerEntity.id) ||
    buyerEntity.sanctionsStatus === 'listed' || sellerEntity.sanctionsStatus === 'listed') {
    return { registry, status: 'FREEZE_FUNDS', caseState: null, blocked: true };
  }
  const transactionDate = new Date(state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000).toISOString().slice(0, 10);
  const result = evaluateRegulatoryTransaction(registry, {
    transactionId: settlementId,
    sellerEntityId: sellerEntity.id,
    buyerEntityId: buyerEntity.id,
    transactionDate,
    flowType: 'SECURITIES_SETTLEMENT',
    grossAmount: grossUsd,
    currency: 'USD',
    isIntercompany: false,
    vatTreatment: 'EXEMPT',
    originJurisdiction: sellerEntity.taxResidencyJurisdiction,
    destinationJurisdiction: buyerEntity.taxResidencyJurisdiction,
    withholdingJurisdictionId: buyerEntity.taxResidencyJurisdiction,
  });
  const blocked = result.status === 'BLOCK' || result.status === 'FREEZE_FUNDS';
  if (blocked) return { registry, status: result.status, caseState: null, blocked: true };
  const crossBorder = sellerEntity.taxResidencyJurisdiction !== buyerEntity.taxResidencyJurisdiction;
  const missingLiveScreen = crossBorder && registry.sanctionsScreening.coverage !== 'current';
  const requiresReview = result.modules.some((module) =>
    module.status === 'REVIEW' || module.status === 'BLOCK' || module.status === 'FREEZE_FUNDS'
  ) || missingLiveScreen;
  if (!requiresReview) return { registry, status: result.status, caseState: null, blocked: false };
  const participantId = buyer.kind === 'institution' ? buyer.id : seller.id;
  const participantAccount = buyerAccount ?? sellerAccount;
  const jurisdictionId = participantAccount?.jurisdictionId ?? (crossBorder ? sellerEntity.taxResidencyJurisdiction : buyerEntity.taxResidencyJurisdiction);
  const caseId = 'market-compliance:' + settlementId;
  const caseState: MarketComplianceCaseState = {
    id: caseId,
    settlementId,
    listingId: listing.id,
    participantId,
    jurisdictionId,
    severity: gt(grossUsd, fromNumber(1_000_000)) ? 'high' : gt(grossUsd, fromNumber(100_000)) ? 'medium' : 'low',
    status: 'open',
    gateStatus: result.status === 'ALLOW_WITH_OBLIGATION' ? 'ALLOW_WITH_OBLIGATION' : 'REVIEW',
    reason: result.warnings.slice(0, 3).join(' ') || 'Cross-border securities settlement requires a compliance review.',
    createdAtSeconds: state.capitalMarkets.simulationSeconds,
    resolvedAtSeconds: null,
  };
  return { registry, status: caseState.gateStatus, caseState, blocked: false };
}

function addInstitutionPosition(
  account: MarketInstitutionPortfolioState,
  listingId: string,
  shares: number,
  grossUsd: BigNum
): MarketInstitutionPortfolioState {
  const existing = account.positions.find((item) => item.listingId === listingId);
  const positions = existing
    ? account.positions.map((item) => item.listingId === listingId
      ? { ...item, shares: item.shares + shares, costBasisUsd: add(item.costBasisUsd, grossUsd) }
      : item)
    : [...account.positions, { listingId, shares, costBasisUsd: grossUsd, realizedPnlUsd: ZERO }];
  return { ...account, positions };
}

function postPlayerBuyReceivableJournal(state: GameState, settlement: MarketSettlementState) {
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { ok: false, registry: state.corporateRegistry };
  const totalFees = add(settlement.buyerFeeUsd, settlement.buyerFxFeeUsd);
  const lines: JournalEntry['lines'] = [
    { accountCode: 'ASSET.MARKET_SETTLEMENT_RECEIVABLE', description: 'Unsettled equity delivery receivable', currency: entity.functionalCurrency, debit: settlement.grossAmountUsd, credit: ZERO },
  ];
  if (gt(settlement.buyerFeeUsd, ZERO)) lines.push({
    accountCode: 'EXPENSE.MARKET_FEES', description: 'Exchange and brokerage fees', currency: entity.functionalCurrency,
    debit: settlement.buyerFeeUsd, credit: ZERO,
  });
  if (gt(settlement.buyerFxFeeUsd, ZERO)) lines.push({
    accountCode: 'EXPENSE.FX_CONVERSION', description: 'Cross-currency conversion costs', currency: entity.functionalCurrency,
    debit: settlement.buyerFxFeeUsd, credit: ZERO,
  });
  lines.push({
    accountCode: 'ASSET.CASH', description: 'Cash funded into securities clearing', currency: entity.functionalCurrency,
    debit: ZERO, credit: add(settlement.grossAmountUsd, totalFees),
  });
  const entry: JournalEntry = {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId: 'market-fill-buy:' + settlement.id,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    description: 'Equity buy execution — ' + settlement.symbol,
    entityId: entity.id,
    sourceType: 'market_trade',
    reference: settlement.symbol,
    lines,
  };
  return appendBalancedJournal(state.corporateRegistry, entry);
}

function postPlayerBuySettlementJournal(state: GameState, settlement: MarketSettlementState) {
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { ok: false, registry: state.corporateRegistry };
  const entry: JournalEntry = {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId: 'market-delivery:' + settlement.id,
    postedAt: state.worldTime.epochTimestamp + settlement.settleAtSeconds * 1000,
    description: 'Equity settlement — ' + settlement.symbol,
    entityId: entity.id,
    sourceType: 'market_trade',
    reference: settlement.symbol,
    lines: [
      { accountCode: 'ASSET.MARKET_SECURITIES', description: 'Listed equity securities delivered', currency: entity.functionalCurrency, debit: settlement.grossAmountUsd, credit: ZERO },
      { accountCode: 'ASSET.MARKET_SETTLEMENT_RECEIVABLE', description: 'Securities settlement receivable cleared', currency: entity.functionalCurrency, debit: ZERO, credit: settlement.grossAmountUsd },
    ],
  };
  return appendBalancedJournal(state.corporateRegistry, entry);
}

function postPlayerSaleSettlementJournal(
  state: GameState,
  settlement: MarketSettlementState,
  costBasisUsd: BigNum,
  netProceedsUsd: BigNum
) {
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { ok: false, registry: state.corporateRegistry, realizedPnlUsd: ZERO };
  const fees = add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd);
  const gainBeforeFee = sub(settlement.grossAmountUsd, costBasisUsd);
  const lines: JournalEntry['lines'] = [
    { accountCode: 'ASSET.CASH', description: 'Net proceeds from settled equity sale', currency: entity.functionalCurrency, debit: netProceedsUsd, credit: ZERO },
  ];
  if (gt(fees, ZERO)) lines.push({
    accountCode: 'EXPENSE.MARKET_FEES', description: 'Seller transaction and FX fees', currency: entity.functionalCurrency,
    debit: fees, credit: ZERO,
  });
  if (gt(costBasisUsd, ZERO)) lines.push({
    accountCode: 'ASSET.MARKET_SECURITIES', description: 'Carrying value of shares delivered', currency: entity.functionalCurrency,
    debit: ZERO, credit: costBasisUsd,
  });
  if (gt(gainBeforeFee, ZERO)) lines.push({
    accountCode: 'REVENUE.MARKET_REALIZED_GAINS', description: 'Realized equity disposal gain', currency: entity.functionalCurrency,
    debit: ZERO, credit: gainBeforeFee,
  });
  else if (gt(sub(ZERO, gainBeforeFee), ZERO)) lines.push({
    accountCode: 'EXPENSE.MARKET_REALIZED_LOSSES', description: 'Realized equity disposal loss', currency: entity.functionalCurrency,
    debit: sub(ZERO, gainBeforeFee), credit: ZERO,
  });
  const entry: JournalEntry = {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId: 'market-sale-settlement:' + settlement.id,
    postedAt: state.worldTime.epochTimestamp + settlement.settleAtSeconds * 1000,
    description: 'Equity sale settlement — ' + settlement.symbol,
    entityId: entity.id,
    sourceType: 'market_trade',
    reference: settlement.symbol,
    lines,
  };
  const result = appendBalancedJournal(state.corporateRegistry, entry);
  return { ...result, realizedPnlUsd: sub(gainBeforeFee, fees) };
}

function applyPlayerBuyPosition(markets: CapitalMarketsState, settlement: MarketSettlementState): CapitalMarketsState {
  const existing = markets.positions.find((item) => item.listingId === settlement.listingId);
  const positions = existing
    ? markets.positions.map((item) => item.listingId === settlement.listingId
      ? { ...item, shares: item.shares + settlement.shares, costBasisUsd: add(item.costBasisUsd, settlement.grossAmountUsd) }
      : item)
    : [...markets.positions, { listingId: settlement.listingId, shares: settlement.shares, costBasisUsd: settlement.grossAmountUsd, realizedPnlUsd: ZERO }];
  return { ...markets, positions };
}

function applyPlayerSalePosition(markets: CapitalMarketsState, settlement: MarketSettlementState) {
  const position = markets.positions.find((item) => item.listingId === settlement.listingId);
  if (!position || position.shares < settlement.shares) return { markets, costBasisUsd: ZERO };
  const costBasisUsd = mulScalar(divScalar(position.costBasisUsd, position.shares), settlement.shares);
  const remainingShares = position.shares - settlement.shares;
  const remainingCost = subFloorZero(position.costBasisUsd, costBasisUsd);
  const positions = remainingShares > 0
    ? markets.positions.map((item) => item.listingId === settlement.listingId
      ? { ...item, shares: remainingShares, costBasisUsd: remainingCost, realizedPnlUsd: add(item.realizedPnlUsd, sub(sub(settlement.grossAmountUsd, add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd)), costBasisUsd)) }
      : item)
    : markets.positions.filter((item) => item.listingId !== settlement.listingId);
  return { markets: { ...markets, positions }, costBasisUsd };
}

function createOrderId(micro: MarketMicrostructureState) {
  return 'market-order-' + micro.nextOrderSequence;
}

function createSettlementId(micro: MarketMicrostructureState) {
  return 'market-settlement-' + micro.nextSettlementSequence;
}

interface FillResult {
  state: GameState;
  micro: MarketMicrostructureState;
  incomingRemaining: number;
  filledShares: number;
  filledNotionalUsd: BigNum;
  blockedReason?: string;
}

function canCross(incoming: MarketOrderState, resting: MarketOrderState): boolean {
  if (incoming.side === resting.side || incoming.participantKind === resting.participantKind && incoming.participantId === resting.participantId) return false;
  if (incoming.orderType === 'market') return true;
  if (!incoming.limitPrice || !resting.limitPrice) return false;
  return incoming.side === 'buy'
    ? gte(incoming.limitPrice, resting.limitPrice)
    : gte(resting.limitPrice, incoming.limitPrice);
}

function bestOppositeOrders(micro: MarketMicrostructureState, incoming: MarketOrderState) {
  return micro.orderBook
    .filter((order) => order.listingId === incoming.listingId && order.remainingShares > 0 &&
      !(order.participantKind === incoming.participantKind && order.participantId === incoming.participantId))
    .filter((order) => canCross(incoming, order))
    .sort((a, b) => {
      const aPrice = a.limitPrice ?? ZERO;
      const bPrice = b.limitPrice ?? ZERO;
      if (incoming.side === 'buy') {
        if (aPrice.e !== bPrice.e || aPrice.m !== bPrice.m) return aPrice.e !== bPrice.e ? aPrice.e - bPrice.e : aPrice.m - bPrice.m;
      } else if (aPrice.e !== bPrice.e || aPrice.m !== bPrice.m) {
        return aPrice.e !== bPrice.e ? bPrice.e - aPrice.e : bPrice.m - aPrice.m;
      }
      return a.sequence - b.sequence;
    });
}

function createComplianceCase(
  micro: MarketMicrostructureState,
  settlementId: string,
  listing: MarketListingState,
  participantId: string,
  jurisdictionId: MarketComplianceCaseState['jurisdictionId'],
  status: GateStatus,
  grossUsd: BigNum,
  reason: string,
  now: number
) {
  const caseState: MarketComplianceCaseState = {
    id: 'market-compliance:' + settlementId,
    settlementId,
    listingId: listing.id,
    participantId,
    jurisdictionId,
    severity: gt(grossUsd, fromNumber(1_000_000)) ? 'high' : gt(grossUsd, fromNumber(100_000)) ? 'medium' : 'low',
    status: 'open',
    gateStatus: status,
    reason: reason.slice(0, 500),
    createdAtSeconds: now,
    resolvedAtSeconds: null,
  };
  return { ...micro, complianceCases: [...micro.complianceCases, caseState].slice(-2_000) };
}

function findInstitution(micro: MarketMicrostructureState, id: string) {
  return micro.institutionalPortfolios.find((account) => account.investorId === id);
}

function appendMarketPlayerFillJournal(state: GameState, settlement: MarketSettlementState) {
  if (settlement.buyerKind !== 'player') return { ok: true, registry: state.corporateRegistry };
  return postPlayerBuyReceivableJournal(state, settlement);
}

function appendOrderFill(
  state: GameState,
  micro: MarketMicrostructureState,
  incoming: MarketOrderState,
  resting: MarketOrderState,
  shares: number,
  listing: MarketListingState
): { state: GameState; micro: MarketMicrostructureState; settlement: MarketSettlementState | null; error?: string } {
  const buyer = incoming.side === 'buy'
    ? { kind: incoming.participantKind, id: incoming.participantId }
    : { kind: resting.participantKind, id: resting.participantId };
  const seller = incoming.side === 'sell'
    ? { kind: incoming.participantKind, id: incoming.participantId }
    : { kind: resting.participantKind, id: resting.participantId };
  const restingPrice = resting.limitPrice;
  if (!restingPrice) return { state, micro, settlement: null, error: 'Resting order has no executable limit price.' };
  const currency = currencyForExchange(listing.exchangeId);
  const fxToUsd = getMarketFxToUsd(micro, currency);
  const executionPriceNative = restingPrice;
  const grossAmountUsd = mulScalar(executionPriceNative, shares * fxToUsd);
  const feePct = EXCHANGE_FEE[listing.exchangeId];
  const buyerFeeUsd = mulScalar(grossAmountUsd, feePct);
  const sellerFeeUsd = mulScalar(grossAmountUsd, feePct * 0.65);
  const buyerFunctionalCurrency = buyer.kind === 'player'
    ? state.corporateRegistry.entities.find((entity) => entity.id === 'player-parent-entity')?.functionalCurrency ?? 'USD'
    : findInstitution(micro, buyer.id)?.functionalCurrency ?? 'USD';
  const sellerFunctionalCurrency = seller.kind === 'player'
    ? state.corporateRegistry.entities.find((entity) => entity.id === 'player-parent-entity')?.functionalCurrency ?? 'USD'
    : findInstitution(micro, seller.id)?.functionalCurrency ?? 'USD';
  const venueFxVolatility = micro.fxRates.find((rate) => rate.currency === currency)?.volatility ?? 0.01;
  const fxConversionPct = (functionalCurrency: string) => {
    const participantFxVolatility = micro.fxRates.find((rate) => rate.currency === functionalCurrency)?.volatility ?? 0.01;
    return clamp(0.0003 + (venueFxVolatility + participantFxVolatility) * 0.04, 0.0003, 0.015);
  };
  const buyerFxFeeUsd = buyerFunctionalCurrency === currency ? ZERO : mulScalar(grossAmountUsd, fxConversionPct(buyerFunctionalCurrency));
  const sellerFxFeeUsd = sellerFunctionalCurrency === currency ? ZERO : mulScalar(grossAmountUsd, fxConversionPct(sellerFunctionalCurrency));
  const settlementId = createSettlementId(micro);

  // Cash and securities are reserved at execution; title and counterparty proceeds transfer at T+1.
  const buyerTotal = add(grossAmountUsd, add(buyerFeeUsd, buyerFxFeeUsd));
  if (buyer.kind === 'player') {
    const reservedOpen = openOrderCashCommitment(micro, 'player', buyer.id, listing, resting.id);
    if (!gte(state.cash, add(buyerTotal, reservedOpen))) {
      return { state, micro, settlement: null, error: 'Insufficient available treasury cash after open-order reservations.' };
    }
  } else {
    const account = findInstitution(micro, buyer.id);
    const reservedOpen = openOrderCashCommitment(micro, 'institution', buyer.id, listing, resting.id);
    if (!account || !gte(account.cashUsd, add(buyerTotal, reservedOpen))) {
      return { state, micro, settlement: null, error: 'Institutional buying power is insufficient.' };
    }
  }
  if (seller.kind === 'player' && getParticipantAvailableShares(micro, 'player', seller.id, listing.id, state.capitalMarkets, resting.id) < shares) {
    return { state, micro, settlement: null, error: 'The sell order exceeds unreserved portfolio shares.' };
  }
  if (seller.kind === 'institution' && getParticipantAvailableShares(micro, 'institution', seller.id, listing.id, state.capitalMarkets, resting.id) < shares) {
    return { state, micro, settlement: null, error: 'Institutional available shares are insufficient.' };
  }

  const assessment = assessMarketSettlement(state, micro, buyer, seller, listing, grossAmountUsd, settlementId);
  if (assessment.blocked) {
    const status = assessment.status;
    const reason = status === 'FREEZE_FUNDS'
      ? 'A sanctions or funds-freeze control blocked this execution.'
      : 'Legal-entity or transaction controls blocked this execution.';
    const caseState: MarketComplianceCaseState = {
      id: 'market-compliance:' + settlementId, settlementId, listingId: listing.id,
      participantId: buyer.kind === 'institution' ? buyer.id : seller.id,
      jurisdictionId: (findInstitution(micro, buyer.id) ?? findInstitution(micro, seller.id))?.jurisdictionId ?? 'US',
      severity: 'high', status: 'blocked', gateStatus: status, reason,
      createdAtSeconds: state.capitalMarkets.simulationSeconds, resolvedAtSeconds: state.capitalMarkets.simulationSeconds,
    };
    return { state: { ...state, corporateRegistry: assessment.registry }, micro: { ...micro, complianceCases: [...micro.complianceCases, caseState].slice(-2_000) }, settlement: null, error: reason };
  }

  const settlement: MarketSettlementState = {
    id: settlementId, orderId: incoming.id, listingId: listing.id, symbol: listing.symbol,
    exchangeId: listing.exchangeId,
    buyerKind: buyer.kind, buyerId: buyer.id, sellerKind: seller.kind, sellerId: seller.id,
    shares, executionPriceNative, grossAmountUsd, fxToUsd,
    buyerFeeUsd, sellerFeeUsd, buyerFxFeeUsd, sellerFxFeeUsd,
    createdAtSeconds: state.capitalMarkets.simulationSeconds,
    settleAtSeconds: state.capitalMarkets.simulationSeconds + 86_400,
    status: assessment.caseState ? 'held' : 'pending',
    regulatoryStatus: assessment.status,
    complianceCaseId: assessment.caseState?.id ?? null,
  };

  let nextState = { ...state, corporateRegistry: assessment.registry };
  let nextMicro: MarketMicrostructureState = {
    ...micro,
    settlements: [...micro.settlements, settlement].slice(-20_000),
    nextSettlementSequence: micro.nextSettlementSequence + 1,
    totalMatchedTrades: micro.totalMatchedTrades + 1,
    totalMatchedShares: micro.totalMatchedShares + shares,
    playerEscrowCashUsd: buyer.kind === 'player' ? add(micro.playerEscrowCashUsd, buyerTotal) : micro.playerEscrowCashUsd,
  };

  if (assessment.caseState) {
    nextMicro = { ...nextMicro, complianceCases: [...nextMicro.complianceCases, assessment.caseState].slice(-2_000) };
  }

  if (buyer.kind === 'player') {
    const journal = appendMarketPlayerFillJournal(nextState, settlement);
    if (!journal.ok) return { state, micro, settlement: null, error: 'Balanced securities funding journal could not be posted.' };
    nextState = {
      ...nextState,
      cash: sub(nextState.cash, buyerTotal),
      lifetimeNetProfit: sub(nextState.lifetimeNetProfit, add(buyerFeeUsd, buyerFxFeeUsd)),
      corporateRegistry: journal.registry,
    };
  } else {
    const accounts = nextMicro.institutionalPortfolios.map((account) => account.investorId === buyer.id
      ? { ...account, cashUsd: subFloorZero(account.cashUsd, buyerTotal) }
      : account);
    nextMicro = { ...nextMicro, institutionalPortfolios: accounts };
  }

  const updatedListing = {
    ...listing,
    price: executionPriceNative,
    dayHigh: gt(executionPriceNative, listing.dayHigh) ? executionPriceNative : listing.dayHigh,
    dayLow: gt(listing.dayLow, executionPriceNative) ? executionPriceNative : listing.dayLow,
    dayVolume: listing.dayVolume + shares,
    totalVolume: listing.totalVolume + shares,
    lastUpdatedSeconds: state.capitalMarkets.simulationSeconds,
  };
  const updatedMarkets = {
    ...state.capitalMarkets,
    listings: state.capitalMarkets.listings.map((item) => item.id === listing.id ? updatedListing : item),
    totalTradesExecuted: state.capitalMarkets.totalTradesExecuted + 1,
    totalSharesTraded: state.capitalMarkets.totalSharesTraded + shares,
    marketInfrastructureCashUsd: add(state.capitalMarkets.marketInfrastructureCashUsd, add(buyerFeeUsd, buyerFxFeeUsd)),
    totalFeesCollectedUsd: add(state.capitalMarkets.totalFeesCollectedUsd, add(buyerFeeUsd, buyerFxFeeUsd)),
    microstructure: nextMicro,
  };
  nextState = { ...nextState, capitalMarkets: updatedMarkets };
  return { state: nextState, micro: nextMicro, settlement };
}

function bestRestingOrder(micro: MarketMicrostructureState, incoming: MarketOrderState): MarketOrderState | undefined {
  return bestOppositeOrders(micro, incoming).find((order) => order.remainingShares > 0);
}

function runMatching(
  initialState: GameState,
  initialMicro: MarketMicrostructureState,
  incomingOrder: MarketOrderState
): FillResult {
  let state = initialState;
  let micro = initialMicro;
  let remaining = incomingOrder.remainingShares;
  let filledShares = 0;
  let filledNotionalUsd = ZERO;
  let loops = 0;
  while (remaining > 0 && loops < 2_000) {
    loops += 1;
    const resting = bestRestingOrder(micro, { ...incomingOrder, remainingShares: remaining });
    if (!resting) break;
    const listing = state.capitalMarkets.listings.find((item) => item.id === incomingOrder.listingId);
    if (!listing || listing.status !== 'active') break;
    const shares = Math.min(remaining, resting.remainingShares);
    const result = appendOrderFill(state, micro, { ...incomingOrder, remainingShares: remaining }, resting, shares, listing);
    if (!result.settlement) {
      if (result.error && result.error.includes('Insufficient')) return {
        state: result.state, micro: result.micro, incomingRemaining: remaining,
        filledShares, filledNotionalUsd, blockedReason: result.error,
      };
      // A rejected/blocked counterparty order is removed so it cannot poison the best price level.
      micro = { ...result.micro, orderBook: result.micro.orderBook.filter((item) => item.id !== resting.id) };
      continue;
    }
    state = result.state;
    micro = {
      ...result.micro,
      orderBook: result.micro.orderBook.map((item) => item.id === resting.id
        ? { ...item, remainingShares: item.remainingShares - shares }
        : item).filter((item) => item.remainingShares > 0),
    };
    remaining -= shares;
    filledShares += shares;
    filledNotionalUsd = add(filledNotionalUsd, result.settlement.grossAmountUsd);
  }
  return { state, micro, incomingRemaining: remaining, filledShares, filledNotionalUsd };
}

export interface SubmitMarketOrderInput {
  listingId: string;
  side: MarketSide;
  orderType: MarketOrderType;
  shares: number;
  limitPrice?: BigNum;
  timeInForce?: MarketTimeInForce;
}

export interface MarketOrderActionResult {
  state: GameState;
  ok: boolean;
  message: string;
  filledShares: number;
  remainingShares: number;
}

export function submitMarketOrder(state: GameState, input: SubmitMarketOrderInput): MarketOrderActionResult {
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) {
    return { state, ok: false, message: compliance.message, filledShares: 0, remainingShares: 0 };
  }
  const markets = state.capitalMarkets;
  const micro = markets.microstructure;
  const listing = markets.listings.find((item) => item.id === input.listingId);
  const shares = Math.floor(input.shares);
  if (!listing) return { state, ok: false, message: 'Listed security was not found.', filledShares: 0, remainingShares: 0 };
  if (listing.status !== 'active' || micro.clearingStatus === 'halted') {
    return { state, ok: false, message: 'Trading is halted by the exchange risk controls.', filledShares: 0, remainingShares: 0 };
  }
  if (!Number.isFinite(input.shares) || shares <= 0 || shares > 1_000_000_000_000) {
    return { state, ok: false, message: 'Enter a valid whole-share quantity.', filledShares: 0, remainingShares: 0 };
  }
  if (input.orderType === 'limit' && (!input.limitPrice || !gt(input.limitPrice, ZERO))) {
    return { state, ok: false, message: 'A limit order requires a positive limit price.', filledShares: 0, remainingShares: 0 };
  }
  if (input.side === 'sell') {
    const available = getParticipantAvailableShares(micro, 'player', 'player', listing.id, markets);
    if (available < shares) {
      return { state, ok: false, message: 'The portfolio does not contain enough unreserved shares.', filledShares: 0, remainingShares: 0 };
    }
  }
  if (input.side === 'buy' && input.orderType === 'limit' && input.limitPrice) {
    const fx = getMarketFxToUsd(micro, currencyForExchange(listing.exchangeId));
    const gross = mulScalar(input.limitPrice, shares * fx);
    const fees = mulScalar(gross, EXCHANGE_FEE[listing.exchangeId] + (currencyForExchange(listing.exchangeId) === 'USD' ? 0 : 0.0012));
    const reserved = openOrderCashCommitment(micro, 'player', 'player', listing);
    if (!gte(state.cash, add(add(gross, fees), reserved))) {
      return { state, ok: false, message: 'Insufficient available cash after open-order reservations.', filledShares: 0, remainingShares: 0 };
    }
  }

  const order: MarketOrderState = {
    id: createOrderId(micro), listingId: listing.id, participantKind: 'player', participantId: 'player',
    side: input.side, orderType: input.orderType,
    limitPrice: input.orderType === 'limit' ? input.limitPrice ?? null : null,
    originalShares: shares, remainingShares: shares,
    createdAtSeconds: markets.simulationSeconds,
    expiresAtSeconds: markets.simulationSeconds + (input.timeInForce === 'GTC' ? 365 * 86_400 : 86_400),
    sequence: micro.nextOrderSequence,
    timeInForce: input.timeInForce ?? 'IOC',
  };
  const matching = runMatching(state, micro, order);
  state = matching.state;
  let nextMicro = { ...matching.micro, nextOrderSequence: matching.micro.nextOrderSequence + 1 };
  let openShares = 0;
  if (matching.incomingRemaining > 0 && order.orderType === 'limit' && order.timeInForce !== 'IOC') {
    const remainingOrder = { ...order, remainingShares: matching.incomingRemaining };
    const freshListing = state.capitalMarkets.listings.find((item) => item.id === listing.id) ?? listing;
    if (input.side === 'buy') {
      const available = participantCashAvailable(nextMicro, state.cash, 'player', 'player', freshListing);
      const required = input.limitPrice
        ? add(mulScalar(input.limitPrice, matching.incomingRemaining * getMarketFxToUsd(nextMicro, currencyForExchange(listing.exchangeId))),
          mulScalar(mulScalar(input.limitPrice, matching.incomingRemaining * getMarketFxToUsd(nextMicro, currencyForExchange(listing.exchangeId))), EXCHANGE_FEE[listing.exchangeId] + 0.0012))
        : ZERO;
      if (gte(available, required)) {
        nextMicro = { ...nextMicro, orderBook: [...nextMicro.orderBook, remainingOrder] };
        openShares = matching.incomingRemaining;
      }
    } else {
      const available = getParticipantAvailableShares(nextMicro, 'player', 'player', listing.id, state.capitalMarkets);
      if (available >= matching.incomingRemaining) {
        nextMicro = { ...nextMicro, orderBook: [...nextMicro.orderBook, remainingOrder] };
        openShares = matching.incomingRemaining;
      }
    }
  }
  state = { ...state, capitalMarkets: { ...state.capitalMarkets, microstructure: nextMicro } };
  if (matching.filledShares === 0 && openShares === 0) {
    return {
      state,
      ok: false,
      message: matching.blockedReason ?? 'No executable liquidity was available at the selected price.',
      filledShares: 0,
      remainingShares: matching.incomingRemaining,
    };
  }
  const label = input.orderType === 'market' ? 'Market order' : 'Limit order';
  const status = openShares > 0 ? 'partially filled; remaining quantity rests on the book' : 'filled';
  return {
    state, ok: true,
    message: `${label} ${status}: ${matching.filledShares.toLocaleString()} of ${shares.toLocaleString()} shares executed.`,
    filledShares: matching.filledShares,
    remainingShares: matching.incomingRemaining,
  };
}

export function cancelPlayerMarketOrder(state: GameState, orderId: string): MarketOrderActionResult {
  const micro = state.capitalMarkets.microstructure;
  const order = micro.orderBook.find((item) => item.id === orderId && item.participantKind === 'player' && item.participantId === 'player');
  if (!order) {
    return { state, ok: false, message: 'Player order was not found or is no longer open.', filledShares: 0, remainingShares: 0 };
  }
  const orderBook = micro.orderBook.filter((item) => item.id !== orderId);
  return {
    state: { ...state, capitalMarkets: { ...state.capitalMarkets, microstructure: { ...micro, orderBook } } },
    ok: true,
    message: `Cancelled remaining ${order.remainingShares.toLocaleString()} ${order.side.toUpperCase()} shares for ${state.capitalMarkets.listings.find((item) => item.id === order.listingId)?.symbol ?? 'security'}.`,
    filledShares: order.originalShares - order.remainingShares,
    remainingShares: 0,
  };
}

function updateFxRates(
  micro: MarketMicrostructureState,
  dt: number,
  confidencePct: number,
  benchmarkRatePct: number
): MarketMicrostructureState {
  const fxRates = micro.fxRates.map((rate) => {
    const carry = (benchmarkRatePct - rate.localPolicyRatePct) * 0.000000018 * dt;
    const confidenceShock = (confidencePct - 50) * 0.0000000009 * dt;
    const meanReversion = (rate.referenceSpotToUsd / rate.spotToUsd - 1) * 0.000002 * dt;
    const move = clamp(carry + confidenceShock + meanReversion, -0.015, 0.015);
    const spotToUsd = Math.max(1e-12, rate.spotToUsd * (1 + move));
    return {
      ...rate,
      previousSpotToUsd: rate.spotToUsd,
      spotToUsd,
      dailyReturnPct: (spotToUsd / rate.referenceSpotToUsd - 1) * 100,
      lastUpdatedSeconds: micro.simulationSeconds + dt,
    };
  });
  return { ...micro, fxRates };
}

function strategyScore(
  investor: MarketInvestorState,
  portfolio: MarketInstitutionPortfolioState,
  listing: MarketListingState,
  confidencePct: number,
  benchmarkRatePct: number,
  exchangeFx: number
): number {
  const discount = clamp(log10(div(listing.fundamentalValue, listing.price)), -1, 1);
  const momentum = clamp(toNumberClamped(div(listing.price, listing.previousClose)) - 1, -0.25, 0.25);
  const position = portfolio.positions.find((item) => item.listingId === listing.id);
  const positionValue = position ? toNumberClamped(mulScalar(listing.price, position.shares * exchangeFx)) : 0;
  const portfolioCash = Math.max(1, toNumberClamped(portfolio.cashUsd));
  const investedWeight = positionValue / Math.max(1, portfolioCash + positionValue);
  let score = discount * 0.55 + momentum * 0.3;
  if (investor.sectorFocus.includes(listing.sectorId)) score += 0.16;
  if (investor.strategy === 'value') score += discount > 0.02 ? 0.2 : -0.04;
  if (investor.strategy === 'growth') score += ['tech', 'healthcare', 'aerospace'].includes(listing.sectorId) ? 0.22 : -0.08;
  if (investor.strategy === 'macro') score += (confidencePct - 50) * 0.003 - (benchmarkRatePct - 5) * 0.004;
  if (investor.strategy === 'passive') score += 0.08 - investedWeight * 0.1;
  if (investor.strategy === 'activist') score += ['energy', 'manufacturing', 'logistics'].includes(listing.sectorId) ? 0.18 : -0.02;
  score += (portfolio.investmentHorizonDays / 3650) * 0.05;
  return score;
}

function submitInstitutionalDecision(
  state: GameState,
  micro: MarketMicrostructureState,
  portfolio: MarketInstitutionPortfolioState,
  investor: MarketInvestorState
): { state: GameState; micro: MarketMicrostructureState; portfolio: MarketInstitutionPortfolioState } {
  const candidates = state.capitalMarkets.listings.filter((listing) => listing.status === 'active');
  if (!candidates.length || micro.clearingStatus === 'halted') return { state, micro, portfolio: { ...portfolio, nextDecisionInSeconds: portfolio.decisionIntervalSeconds } };
  const scored = candidates.map((listing) => ({
    listing,
    score: strategyScore(
      investor, portfolio, listing, state.capitalMarkets.marketConfidencePct,
      state.capitalMarkets.benchmarkRatePct, getMarketFxToUsd(micro, currencyForExchange(listing.exchangeId))
    ),
  })).sort((a, b) => b.score - a.score || a.listing.symbol.localeCompare(b.listing.symbol));
  const target = scored[0];
  if (!target) return { state, micro, portfolio: { ...portfolio, nextDecisionInSeconds: portfolio.decisionIntervalSeconds } };
  const listing = target.listing;
  const position = portfolio.positions.find((item) => item.listingId === listing.id);
  const availableShares = getParticipantAvailableShares(micro, 'institution', portfolio.investorId, listing.id, state.capitalMarkets);
  const fx = getMarketFxToUsd(micro, currencyForExchange(listing.exchangeId));
  const nav = add(portfolio.cashUsd, portfolio.positions.reduce((total, item) => {
    const heldListing = state.capitalMarkets.listings.find((candidate) => candidate.id === item.listingId);
    return heldListing ? add(total, mulScalar(heldListing.price, item.shares * getMarketFxToUsd(micro, currencyForExchange(heldListing.exchangeId)))) : total;
  }, ZERO));
  const targetWeight = investor.strategy === 'passive' ? 0.11
    : investor.strategy === 'growth' ? 0.2
    : investor.strategy === 'activist' ? 0.17
    : investor.strategy === 'value' ? 0.14 : 0.12;
  const currentValue = position ? mulScalar(listing.price, position.shares * fx) : ZERO;
  const currentWeight = gt(nav, ZERO) ? toNumberClamped(div(currentValue, nav)) : 0;
  const overweight = currentWeight > targetWeight * (1 + portfolio.rebalanceThresholdPct);
  let side: MarketSide;
  if (investor.strategy === 'macro' && state.capitalMarkets.marketConfidencePct < 35) {
    side = availableShares > 0 ? 'sell' : 'buy';
  } else if (overweight && target.score < 0.2) {
    side = availableShares > 0 ? 'sell' : 'buy';
  } else if (target.score > 0.08 && currentWeight < targetWeight) {
    side = 'buy';
  } else if (target.score < -0.12 && availableShares > 0) {
    side = 'sell';
  } else {
    const random = nextRandom(portfolio.randomSeed);
    return { state, micro, portfolio: { ...portfolio, randomSeed: random.seed, nextDecisionInSeconds: portfolio.decisionIntervalSeconds * (0.8 + random.value * 0.4), lastDecision: 'Maintained strategic allocation; no rebalance signal.', activeThesis: 'Long-horizon allocation is within tolerance.', lastDecisionAtSeconds: state.capitalMarkets.simulationSeconds } };
  }
  const random = nextRandom(portfolio.randomSeed);
  const maxByVolume = Math.max(100, Math.floor(listing.averageDailyVolume * (0.0005 + portfolio.riskBudgetPct * 0.002)));
  const shares = side === 'buy'
    ? Math.min(maxByVolume, Math.max(1, Math.floor(toNumberClamped(div(mulScalar(nav, portfolio.riskBudgetPct), mulScalar(listing.price, fx))))))
    : Math.min(maxByVolume, availableShares);
  if (shares <= 0) return { state, micro, portfolio: { ...portfolio, randomSeed: random.seed, nextDecisionInSeconds: portfolio.decisionIntervalSeconds, lastDecision: 'Skipped rebalance: position or risk capacity unavailable.' } };
  const limitOffset = 0.0004 + random.value * 0.0007;
  const limitPrice = mulScalar(listing.price, side === 'buy' ? 1 + limitOffset : 1 - limitOffset);
  const order: MarketOrderState = {
    id: createOrderId(micro), listingId: listing.id, participantKind: 'institution',
    participantId: portfolio.investorId, side, orderType: 'limit', limitPrice,
    originalShares: shares, remainingShares: shares,
    createdAtSeconds: state.capitalMarkets.simulationSeconds,
    expiresAtSeconds: state.capitalMarkets.simulationSeconds + Math.max(86_400, portfolio.investmentHorizonDays * 86_400 / 12),
    sequence: micro.nextOrderSequence, timeInForce: 'GTC',
  };
  const matched = runMatching(state, micro, order);
  let nextMicro = { ...matched.micro, nextOrderSequence: matched.micro.nextOrderSequence + 1 };
  if (matched.incomingRemaining > 0) {
    const candidate = { ...order, remainingShares: matched.incomingRemaining };
    const availableCash = participantCashAvailable(nextMicro, matched.state.cash, 'institution', portfolio.investorId, listing);
    const required = side === 'buy' && limitPrice
      ? add(mulScalar(limitPrice, candidate.remainingShares * fx), mulScalar(mulScalar(limitPrice, candidate.remainingShares * fx), EXCHANGE_FEE[listing.exchangeId] + 0.0012))
      : ZERO;
    const availableForSell = getParticipantAvailableShares(nextMicro, 'institution', portfolio.investorId, listing.id, matched.state.capitalMarkets);
    if ((side === 'buy' && gte(availableCash, required)) || (side === 'sell' && availableForSell >= candidate.remainingShares)) {
      nextMicro = { ...nextMicro, orderBook: [...nextMicro.orderBook, candidate] };
    }
  }
  const nextPortfolio = {
    ...portfolio,
    randomSeed: random.seed,
    nextDecisionInSeconds: portfolio.decisionIntervalSeconds * (0.8 + random.value * 0.4),
    ordersSubmitted: portfolio.ordersSubmitted + 1,
    lastDecision: `${side.toUpperCase()} ${shares.toLocaleString()} ${listing.symbol} · ${(target.score * 100).toFixed(1)} strategy signal`,
    activeThesis: `${listing.sectorId} exposure; ${(portfolio.investmentHorizonDays / 365).toFixed(1)} year horizon; target ${(targetWeight * 100).toFixed(0)}% position weight.`,
    lastDecisionAtSeconds: state.capitalMarkets.simulationSeconds,
  };
  nextMicro = {
    ...nextMicro,
    institutionalPortfolios: nextMicro.institutionalPortfolios.map((item) => item.investorId === portfolio.investorId ? nextPortfolio : item),
  };
  const nextMarkets = {
    ...matched.state.capitalMarkets,
    microstructure: nextMicro,
    investors: matched.state.capitalMarkets.investors.map((item) => item.id === portfolio.investorId
      ? { ...item, randomSeed: random.seed, nextDecisionInSeconds: nextPortfolio.nextDecisionInSeconds, ordersPlaced: nextPortfolio.ordersSubmitted, lastAction: nextPortfolio.lastDecision }
      : item),
  };
  return { state: { ...matched.state, capitalMarkets: nextMarkets }, micro: nextMicro, portfolio: nextPortfolio };
}

function processDueSettlements(state: GameState, micro: MarketMicrostructureState) {
  let nextState = state;
  let nextMicro = micro;
  let profitDelta = ZERO;
  let cashDelta = ZERO;
  const completedIds = new Set<string>();
  const settlements = [...micro.settlements].sort((a, b) => a.settleAtSeconds - b.settleAtSeconds);
  for (const settlement of settlements) {
    if (settlement.status !== 'pending' || settlement.settleAtSeconds > state.capitalMarkets.simulationSeconds) continue;
    if (settlement.complianceCaseId) {
      const review = nextMicro.complianceCases.find((item) => item.id === settlement.complianceCaseId);
      if (review && review.status === 'open') continue;
      if (review && review.status === 'blocked') continue;
    }
    let markets = nextState.capitalMarkets;
    let accounts = nextMicro.institutionalPortfolios;
    const buyerInstitution = settlement.buyerKind === 'institution'
      ? accounts.find((item) => item.investorId === settlement.buyerId)
      : null;
    const sellerInstitution = settlement.sellerKind === 'institution'
      ? accounts.find((item) => item.investorId === settlement.sellerId)
      : null;
    if ((settlement.buyerKind === 'institution' && !buyerInstitution) ||
      (settlement.sellerKind === 'institution' && !sellerInstitution)) continue;
    if (settlement.sellerKind === 'institution') {
      const sellerPosition = sellerInstitution?.positions.find((item) => item.listingId === settlement.listingId);
      if (!sellerPosition || sellerPosition.shares < settlement.shares) continue;
    }
    if (settlement.sellerKind === 'player') {
      const sellerPosition = markets.positions.find((item) => item.listingId === settlement.listingId);
      if (!sellerPosition || sellerPosition.shares < settlement.shares) continue;
    }
    const sellerNet = subFloorZero(settlement.grossAmountUsd, add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd));
    let playerRealizedPnlUsd = ZERO;
    if (settlement.buyerKind === 'player') {
      const journal = postPlayerBuySettlementJournal(nextState, settlement);
      if (!journal.ok) continue;
      nextState = { ...nextState, corporateRegistry: journal.registry };
      markets = applyPlayerBuyPosition(markets, settlement);
      nextMicro = { ...nextMicro, playerEscrowCashUsd: subFloorZero(nextMicro.playerEscrowCashUsd, add(settlement.grossAmountUsd, add(settlement.buyerFeeUsd, settlement.buyerFxFeeUsd))) };
    } else {
      accounts = accounts.map((account) => account.investorId === settlement.buyerId
        ? { ...addInstitutionPosition(account, settlement.listingId, settlement.shares, settlement.grossAmountUsd), tradesSettled: account.tradesSettled + 1 }
        : account);
    }
    if (settlement.sellerKind === 'player') {
      const sale = applyPlayerSalePosition(markets, settlement);
      const journal = postPlayerSaleSettlementJournal(nextState, settlement, sale.costBasisUsd, sellerNet);
      if (!journal.ok) continue;
      markets = sale.markets;
      nextState = {
        ...nextState,
        cash: add(nextState.cash, sellerNet),
        lifetimeNetProfit: add(nextState.lifetimeNetProfit, journal.realizedPnlUsd),
        corporateRegistry: journal.registry,
      };
      cashDelta = add(cashDelta, sellerNet);
      profitDelta = add(profitDelta, journal.realizedPnlUsd);
      playerRealizedPnlUsd = journal.realizedPnlUsd;
    } else {
      const sellerAccount = accounts.find((item) => item.investorId === settlement.sellerId);
      if (sellerAccount) {
        const position = sellerAccount.positions.find((item) => item.listingId === settlement.listingId);
        if (!position || position.shares < settlement.shares) continue;
        const costBasisSold = mulScalar(divScalar(position.costBasisUsd, position.shares), settlement.shares);
        const remainingShares = position.shares - settlement.shares;
        const remainingCost = subFloorZero(position.costBasisUsd, costBasisSold);
        const realized = sub(sub(settlement.grossAmountUsd, costBasisSold), add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd));
        accounts = accounts.map((account) => account.investorId === settlement.sellerId
          ? {
            ...account,
            cashUsd: add(account.cashUsd, sellerNet),
            positions: remainingShares > 0
              ? account.positions.map((item) => item.listingId === settlement.listingId
                ? { ...item, shares: remainingShares, costBasisUsd: remainingCost, realizedPnlUsd: add(item.realizedPnlUsd, realized) }
                : item)
              : account.positions.filter((item) => item.listingId !== settlement.listingId),
            realizedPnlUsd: add(account.realizedPnlUsd, realized),
            tradesSettled: account.tradesSettled + 1,
          }
          : account);
      }
    }
    const transactionId = 'market-settled:' + settlement.id;
    markets = {
      ...markets,
      transactions: settlement.buyerKind === 'player' || settlement.sellerKind === 'player'
        ? [{
          id: transactionId, listingId: settlement.listingId, symbol: settlement.symbol, exchangeId: settlement.exchangeId,
          side: settlement.buyerKind === 'player' ? 'buy' as const : 'sell' as const,
          shares: settlement.shares, executionPriceNative: settlement.executionPriceNative,
          grossAmountUsd: settlement.grossAmountUsd,
          feeUsd: settlement.buyerKind === 'player' ? add(settlement.buyerFeeUsd, settlement.buyerFxFeeUsd) : add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd),
          realizedPnlUsd: settlement.sellerKind === 'player' ? playerRealizedPnlUsd : ZERO,
          timestamp: nextState.worldTime.epochTimestamp + settlement.settleAtSeconds * 1000,
        }, ...markets.transactions].slice(0, 500)
        : markets.transactions,
      marketInfrastructureCashUsd: add(markets.marketInfrastructureCashUsd, add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd)),
      totalFeesCollectedUsd: add(markets.totalFeesCollectedUsd, add(settlement.sellerFeeUsd, settlement.sellerFxFeeUsd)),
      microstructure: nextMicro,
    };
    completedIds.add(settlement.id);
    nextMicro = {
      ...nextMicro,
      institutionalPortfolios: accounts,
      totalSettledNotionalUsd: add(nextMicro.totalSettledNotionalUsd, settlement.grossAmountUsd),
      settlements: nextMicro.settlements.map((item) => item.id === settlement.id ? { ...item, status: 'settled' } : item),
    };
    nextState = { ...nextState, capitalMarkets: { ...markets, microstructure: nextMicro } };
  }
  return { state: nextState, micro: nextMicro, cashDelta, profitDelta, completedCount: completedIds.size };
}

export function advanceMarketMicrostructure(
  initialState: GameState,
  dt: number,
  economy: EconomicSummary
): GameState {
  const safeDt = clamp(dt, 0, 86_400);
  if (safeDt <= 0) return initialState;
  let state = initialState;
  let markets = state.capitalMarkets;
  let micro = markets.microstructure;
  micro = { ...micro, simulationSeconds: markets.simulationSeconds };
  micro = updateFxRates(micro, safeDt, markets.marketConfidencePct, markets.benchmarkRatePct);

  // Expire DAY and GTC orders using simulation time, never wall-clock time.
  micro = {
    ...micro,
    orderBook: micro.orderBook.filter((order) => order.expiresAtSeconds > markets.simulationSeconds),
  };
  const settlementResult = processDueSettlements(state, micro);
  state = settlementResult.state;
  micro = settlementResult.micro;

  // Institutional benchmarks compound toward each mandate's long-run return target; horizons roll down with world time.
  micro = {
    ...micro,
    institutionalPortfolios: micro.institutionalPortfolios.map((account) => ({
      ...account,
      investmentHorizonDays: Math.max(1, account.investmentHorizonDays - safeDt / 86_400),
      benchmarkValueUsd: mulScalar(account.benchmarkValueUsd, Math.max(0.0001, 1 + account.targetAnnualReturnPct * safeDt / 31_536_000)),
    })),
  };
  // Institution strategy rebalances are long-horizon portfolio decisions, not random price nudges.
  const decisionsDue = micro.institutionalPortfolios.map((account) => {
    const next = Math.max(0, account.nextDecisionInSeconds - safeDt);
    return { ...account, nextDecisionInSeconds: next };
  });
  micro = { ...micro, institutionalPortfolios: decisionsDue };
  for (const original of decisionsDue) {
    if (original.nextDecisionInSeconds > 0) continue;
    const investor = state.capitalMarkets.investors.find((item) => item.id === original.investorId);
    if (!investor) continue;
    const latest = findInstitution(micro, original.investorId) ?? original;
    const decision = submitInstitutionalDecision(state, micro, latest, investor);
    state = decision.state;
    micro = decision.micro;
  }

  const stressFromConfidence = clamp((55 - markets.marketConfidencePct) / 100, 0, 0.55);
  const stressFromRates = clamp((markets.benchmarkRatePct - 5) / 100, 0, 0.25);
  const openHighCases = micro.complianceCases.filter((item) => item.status === 'open' && item.severity === 'high').length;
  const stressFromCases = clamp(openHighCases / 20, 0, 0.25);
  const systemicStressPct = clamp(stressFromConfidence + stressFromRates + stressFromCases, 0, 1);
  micro = {
    ...micro,
    systemicStressPct,
    clearingStatus: systemicStressPct >= 0.85 ? 'halted' : systemicStressPct >= 0.55 ? 'stressed' : 'open',
  };
  state = { ...state, capitalMarkets: { ...state.capitalMarkets, microstructure: micro } };
  return state;
}

export function clearMarketComplianceCase(state: GameState, caseId: string): GameState {
  const micro = state.capitalMarkets.microstructure;
  const target = micro.complianceCases.find((item) => item.id === caseId && item.status === 'open');
  if (!target) return state;
  const complianceCases = micro.complianceCases.map((item) => item.id === caseId
    ? { ...item, status: 'cleared' as const, resolvedAtSeconds: state.capitalMarkets.simulationSeconds }
    : item);
  const settlements = micro.settlements.map((item) => item.complianceCaseId === caseId && item.status === 'held'
    ? { ...item, status: 'pending' as const, regulatoryStatus: 'ALLOW_WITH_OBLIGATION' as const }
    : item);
  return { ...state, capitalMarkets: { ...state.capitalMarkets, microstructure: { ...micro, complianceCases, settlements } } };
}

export interface MarketDepthLevel {
  price: BigNum;
  shares: number;
  orderCount: number;
}

export function getMarketDepth(micro: MarketMicrostructureState, listingId: string): { bids: MarketDepthLevel[]; asks: MarketDepthLevel[] } {
  const aggregate = (side: MarketSide) => {
    const map = new Map<string, MarketDepthLevel>();
    for (const order of micro.orderBook) {
      if (order.listingId !== listingId || order.side !== side || !order.limitPrice || order.remainingShares <= 0) continue;
      const key = order.limitPrice.e + ':' + order.limitPrice.m.toFixed(8);
      const row = map.get(key) ?? { price: order.limitPrice, shares: 0, orderCount: 0 };
      row.shares += order.remainingShares;
      row.orderCount += 1;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => {
      if (a.price.e !== b.price.e) return side === 'buy' ? b.price.e - a.price.e : a.price.e - b.price.e;
      return side === 'buy' ? b.price.m - a.price.m : a.price.m - b.price.m;
    }).slice(0, 8);
  };
  return { bids: aggregate('buy'), asks: aggregate('sell') };
}
