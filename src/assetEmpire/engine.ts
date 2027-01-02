/**
 * BEYOND VIGINTILLION — ASSET EMPIRE DETERMINISTIC DOMAIN ENGINE
 *
 * Implements S(t+1) = F(S(t), A(t), R(v)) for Asset Empire holdings,
 * valuations, maintenance, contractual cashflow, and disposals.
 *
 * Canonical constraints preserved:
 * - Whole-USD integer ledger accounting (USD 1.00 = 1 whole ledger unit).
 * - Strict isolation between PERSONAL custody and CORPORATE_ENTITY holdings.
 * - Zero unbacked money creation: acquisitions debit cash/bank; contracts and
 *   disposals settle exclusively through verified double-entry journals.
 * - Cross-register deduplication via `globalAssetId` bridging
 *   CorporateRegistryState.capitalAssets and universalInventory.fixedAssets.
 */

import { add, fromNumber, gte, subFloorZero, toNumberClamped, ZERO } from '../engine/bigNum';
import { resolvePrimaryReceivingAccountCode } from '../engine/finance/banking';
import {
  getPersonalAccountAvailableBalance,
  postPersonalCredit,
  postPersonalDebit,
} from '../engine/finance/core';
import { checkParentEntityCompliance } from '../engine/causal/compliance';
import {
  applyAssetMaintenance,
  calculateAssetBookValue,
  disposeAsset,
} from '../engine/capitalInvestment';
import { hasPlayerCompanyOwnership } from '../engine/organization';
import {
  appendBalancedJournal,
  postCapitalInvestmentJournal,
  postSimpleJournal,
} from '../engine/regulatory/accounting';
import type { CorporateRegistryState, JournalLine } from '../engine/regulatory/types';
import type { GameState } from '../engine/types';
import { getUniversalItemDef } from '../engine/inventory/catalogue';
import { ASSET_EMPIRE_CATALOG_MAP, getAssetEmpireCatalogItem } from './catalog';
import type {
  AssetClassWingId,
  AssetContractKind,
  AssetEmpireContractRecord,
  AssetEmpireDeed,
  AssetEmpireDomainState,
  AssetEmpirePortfolioSnapshotRecord,
  AssetEmpireTransaction,
  AssetMarketplaceListing,
  AssetOwnershipInterestKind,
} from './types';

export const ASSET_EMPIRE_STATE_VERSION = 1;
const DAY_SECONDS = 86_400;
const MAX_AE_TRANSACTIONS = 500;
const MAX_AE_SNAPSHOTS = 90;
const MAX_AE_IDEMPOTENCY_KEYS = 2_000;

export interface AssetEmpireActionResult<T = Record<string, unknown>> {
  ok: boolean;
  code: string;
  message: string;
  state: GameState;
  data?: T;
}

export function createInitialAssetEmpireState(_now = 0): AssetEmpireDomainState {
  return {
    version: ASSET_EMPIRE_STATE_VERSION,
    nextSequence: 1,
    deeds: {},
    contracts: {},
    listings: {},
    transactions: [],
    snapshots: [],
    lastProcessedDay: 1,
    processedIdempotencyKeys: {},
  };
}

function cloneAssetEmpireState(ae: AssetEmpireDomainState): AssetEmpireDomainState {
  return {
    version: ae.version,
    nextSequence: ae.nextSequence,
    deeds: Object.fromEntries(
      Object.entries(ae.deeds).map(([k, v]) => [k, { ...v, ownershipTitle: { ...v.ownershipTitle } }])
    ),
    contracts: Object.fromEntries(Object.entries(ae.contracts).map(([k, v]) => [k, { ...v }])),
    listings: Object.fromEntries(Object.entries(ae.listings).map(([k, v]) => [k, { ...v }])),
    transactions: ae.transactions.map((t) => ({ ...t })),
    snapshots: ae.snapshots.map((s) => ({
      ...s,
      byCategoryPersonalUsd: { ...s.byCategoryPersonalUsd },
      byCategoryCorporateUsd: { ...s.byCategoryCorporateUsd },
    })),
    lastProcessedDay: ae.lastProcessedDay,
    processedIdempotencyKeys: { ...ae.processedIdempotencyKeys },
  };
}

function recordAeTransaction(ae: AssetEmpireDomainState, tx: AssetEmpireTransaction): void {
  ae.transactions.unshift(tx);
  if (ae.transactions.length > MAX_AE_TRANSACTIONS) {
    ae.transactions = ae.transactions.slice(0, MAX_AE_TRANSACTIONS);
  }
}

function markAeIdempotency(ae: AssetEmpireDomainState, key: string, ref: string): void {
  ae.processedIdempotencyKeys[key] = ref;
  const keys = Object.keys(ae.processedIdempotencyKeys);
  if (keys.length > MAX_AE_IDEMPOTENCY_KEYS) {
    const trimmed: Record<string, string> = {};
    for (const k of keys.slice(-MAX_AE_IDEMPOTENCY_KEYS)) {
      trimmed[k] = ae.processedIdempotencyKeys[k];
    }
    ae.processedIdempotencyKeys = trimmed;
  }
}

function resolveWingFromDescriptor(rawDescriptor: string): AssetClassWingId {
  const desc = rawDescriptor.toLowerCase();
  if (desc.includes('real_estate') || desc.includes('real estate') || desc.includes('property') || desc.includes('land') || desc.includes('building') || desc.includes('loft') || desc.includes('arcade') || desc.includes('tower')) {
    return 'real-estate';
  }
  if (desc.includes('automotive') || desc.includes('delivery_van') || desc.includes('vehicle') || desc.includes('mobility') || desc.includes('sedan') || desc.includes('truck') || desc.includes('hauler') || desc.includes('van')) {
    return 'automotive-mobility';
  }
  if (desc.includes('maritime') || desc.includes('vessel') || desc.includes('ship') || desc.includes('aviation') || desc.includes('aircraft') || desc.includes('jet') || desc.includes('carrier')) {
    return 'maritime-aviation';
  }
  if (desc.includes('infrastructure') || desc.includes('energy') || desc.includes('solar') || desc.includes('grid') || desc.includes('substation') || desc.includes('geothermal') || desc.includes('power')) {
    return 'infrastructure-energy';
  }
  if (desc.includes('collectible') || desc.includes('bullion') || desc.includes('horology') || desc.includes('intangible') || desc.includes('patent') || desc.includes('trademark') || desc.includes('founder') || desc.includes('art')) {
    return 'collectibles-intangible';
  }
  return 'industrial-assets';
}

function resolveWingAssetAccountCode(wing: AssetClassWingId): string {
  switch (wing) {
    case 'real-estate':
      return 'ASSET.FACILITIES';
    case 'collectibles-intangible':
      return 'ASSET.INTANGIBLES';
    default:
      return 'ASSET.EQUIPMENT';
  }
}

function resolveCorporateInvestmentType(wing: AssetClassWingId) {
  switch (wing) {
    case 'real-estate':
      return { investmentType: 'FACILITY_EXPANSION' as const, costCategory: 'CONSTRUCTION' as const };
    case 'collectibles-intangible':
      return { investmentType: 'INTANGIBLE_ASSET' as const, costCategory: 'ACQUISITION' as const };
    default:
      return { investmentType: 'ACQUISITION' as const, costCategory: 'EQUIPMENT' as const };
  }
}

function computeMacroAppraisalMultiplier(state: GameState): number {
  if (!state.essentialServices?.enabled) return 1;
  const electricity = state.essentialServices.facilities?.electricity?.condition ?? 1;
  const logistics = state.essentialServices.facilities?.logistics?.condition ?? 1;
  const avgCondition = Math.max(0.5, Math.min(1.15, (electricity + logistics) / 2));
  const pop = Math.max(0, toNumberClamped(state.essentialServices.population));
  const scaleBonus = pop > 0 ? Math.min(0.14, Math.log10(Math.max(10, pop)) * 0.015) : 0;
  return Number((0.92 + avgCondition * 0.1 + scaleBonus).toFixed(4));
}

export function computeDeterministicAppraisal(
  deed: AssetEmpireDeed,
  state: GameState
): { appraisedMarketValueUsd: number; replacementCostUsd: number } {
  const macro = computeMacroAppraisalMultiplier(state);
  const conditionFactor = 0.55 + 0.45 * (Math.max(0, Math.min(100, deed.conditionPct)) / 100);
  const remainingLifeFactor =
    deed.usefulLifeDays === null
      ? deed.wing === 'collectibles-intangible'
        ? 1.04
        : 1.02
      : Math.max(0.35, deed.bookValueUsd / Math.max(1, deed.acquisitionCostUsd));

  const replacementCostUsd = Math.max(1, Math.round(deed.acquisitionCostUsd * macro));
  const appraisedMarketValueUsd = Math.max(
    1,
    Math.round(replacementCostUsd * remainingLifeFactor * conditionFactor)
  );
  return { appraisedMarketValueUsd, replacementCostUsd };
}

function getWorldDayNumber(state: GameState, nowMs: number): number {
  if (state.worldTime && Number.isFinite(state.worldTime.elapsedSeconds)) {
    return Math.max(1, Math.floor(state.worldTime.elapsedSeconds / DAY_SECONDS) + 1);
  }
  return Math.max(1, Math.floor(Math.max(0, nowMs) / 86_400_000) + 1);
}

function resolvePersonalOwnerIdentity(state: GameState): { ownerId: string; ownerLabel: string } {
  const name = state.playerProfile?.displayName?.trim() || 'Player Principal';
  return {
    ownerId: 'player:personal',
    ownerLabel: name,
  };
}

function resolveCorporateOwnerIdentity(state: GameState): { entityId: string; legalName: string } | null {
  const entity =
    state.corporateRegistry?.entities?.find((e) => e.id === 'player-parent-entity') ??
    state.corporateRegistry?.entities?.[0];
  if (!entity) return null;
  return { entityId: entity.id, legalName: entity.legalName };
}

function syncLinkedCapitalAssetFields(
  registry: CorporateRegistryState,
  linkedCapitalAssetId: string | undefined,
  patch: Partial<CorporateRegistryState['capitalAssets'][number]>
): CorporateRegistryState {
  if (!linkedCapitalAssetId) return registry;
  return {
    ...registry,
    capitalAssets: registry.capitalAssets.map((asset) =>
      asset.id === linkedCapitalAssetId ? { ...asset, ...patch } : asset
    ),
  };
}

export function acquireAssetEmpireOffering(
  state: GameState,
  params: {
    idempotencyKey: string;
    catalogId?: string;
    listingId?: string;
    fundingScope: 'PERSONAL' | 'CORPORATE_ENTITY';
    interestKind?: Extract<AssetOwnershipInterestKind, 'FULL_OWNERSHIP' | 'FRACTIONAL_OWNERSHIP'>;
    ownershipPercent?: number;
    timestamp: number;
  }
): AssetEmpireActionResult<AssetEmpireDeed> {
  const key = params.idempotencyKey.trim();
  if (!key) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Acquisition requires an idempotency key.', state };
  }

  const baseAe = state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp);
  const existingDeedId = baseAe.processedIdempotencyKeys[key];
  if (existingDeedId) {
    const existing = baseAe.deeds[existingDeedId];
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Asset acquisition already settled.',
      state,
      data: existing,
    };
  }

  const postedAt = Math.max(0, Math.floor(params.timestamp));
  const worldDay = getWorldDayNumber(state, postedAt);

  // Branch A: Secondary marketplace listing acquisition
  if (params.listingId) {
    const listing = baseAe.listings[params.listingId];
    if (!listing || listing.status !== 'ACTIVE') {
      return { ok: false, code: 'LISTING_UNAVAILABLE', message: 'Selected secondary listing is no longer active.', state };
    }
    const sourceDeed = baseAe.deeds[listing.assetId];
    if (!sourceDeed || sourceDeed.lifecycleStatus === 'DISPOSED') {
      return { ok: false, code: 'SOURCE_DEED_MISSING', message: 'Underlying asset deed for listing was not found.', state };
    }
    const askingUsd = Math.max(1, Math.round(Number(listing.askingAmount) || 0));
    if (askingUsd <= 0) {
      return { ok: false, code: 'INVALID_ASKING_PRICE', message: 'Listing asking price is invalid.', state };
    }
    if (params.fundingScope === sourceDeed.ownerScope && listing.sellerId === sourceDeed.ownerId) {
      return {
        ok: false,
        code: 'SELF_PURCHASE_FORBIDDEN',
        message: 'Cannot acquire your own active listing inside the same custody scope. Cancel the listing or transfer across custody scopes.',
        state,
      };
    }

    const amountBN = fromNumber(askingUsd);
    let nextState = state;

    // 1. Validate & debit buyer
    if (params.fundingScope === 'PERSONAL') {
      const personalCode = resolvePrimaryReceivingAccountCode(nextState.banking);
      if (!personalCode) {
        return {
          ok: false,
          code: 'PERSONAL_BANK_ACCOUNT_REQUIRED',
          message: 'Open an active personal bank account before acquiring personal assets.',
          state,
        };
      }
      const avail = getPersonalAccountAvailableBalance(nextState.personalFinance, personalCode);
      if (!gte(avail, amountBN)) {
        return {
          ok: false,
          code: 'INSUFFICIENT_PERSONAL_FUNDS',
          message: `Insufficient personal funds ($${askingUsd.toLocaleString('en-US')} required).`,
          state,
        };
      }
      const debit = postPersonalDebit(nextState.personalFinance, {
        idempotencyKey: `ae-sec-buy:${key}`,
        sourceType: 'personal-asset-purchase',
        sourceReference: listing.listingId,
        amount: amountBN,
        postedAt,
        description: `Secondary asset deed purchase: ${sourceDeed.title}`,
        personalAccountCode: personalCode,
        counterAccountCode: 'ASSET.PERSONAL_FIXED_ASSETS',
      });
      if (!debit.ok) {
        return { ok: false, code: 'PERSONAL_SETTLEMENT_FAILED', message: debit.message, state };
      }
      nextState = { ...nextState, personalFinance: debit.state };
    } else {
      if (!hasPlayerCompanyOwnership(nextState)) {
        return {
          ok: false,
          code: 'COMPANY_OWNERSHIP_REQUIRED',
          message: 'Corporate acquisitions require owning at least one operating business. Select Personal Ownership to buy privately.',
          state,
        };
      }
      const compliance = checkParentEntityCompliance(nextState);
      if (!compliance.ok || !compliance.entity) {
        return { ok: false, code: 'COMPLIANCE_REQUIRED', message: compliance.message, state };
      }
      if (!gte(nextState.cash, amountBN)) {
        return {
          ok: false,
          code: 'INSUFFICIENT_CORPORATE_CASH',
          message: `Insufficient corporate cash ($${askingUsd.toLocaleString('en-US')} required).`,
          state,
        };
      }
      const { investmentType, costCategory } = resolveCorporateInvestmentType(sourceDeed.wing);
      const txId = `ae-sec-buy:${key}:${nextState.corporateRegistry.nextJournalSequence}`;
      const capJournal = postCapitalInvestmentJournal(nextState.corporateRegistry, {
        transactionId: txId,
        entityId: compliance.entity.id,
        description: `Secondary asset acquisition — ${sourceDeed.title}`,
        postedAt,
        currency: compliance.entity.functionalCurrency,
        amount: amountBN,
        investmentType,
        costCategory,
        assetClass: `${sourceDeed.wing}:${sourceDeed.catalogId ?? sourceDeed.globalAssetId}`,
        acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
        assetAccountCode: resolveWingAssetAccountCode(sourceDeed.wing),
      });
      if (!capJournal.ok) {
        return { ok: false, code: 'CORPORATE_JOURNAL_FAILED', message: capJournal.message, state };
      }
      nextState = {
        ...nextState,
        cash: subFloorZero(nextState.cash, amountBN),
        corporateRegistry: capJournal.registry,
      };
    }

    // 2. Credit seller if transferring from player custody scope
    if (sourceDeed.ownerScope === 'PERSONAL') {
      const sellerBank = resolvePrimaryReceivingAccountCode(nextState.banking);
      if (!sellerBank) {
        return { ok: false, code: 'SELLER_BANK_REQUIRED', message: 'Seller personal bank account unavailable.', state };
      }
      const credit = postPersonalCredit(nextState.personalFinance, {
        idempotencyKey: `ae-sec-sell:${key}`,
        sourceType: 'personal-asset-proceeds',
        sourceReference: listing.listingId,
        amount: amountBN,
        postedAt,
        description: `Secondary deed sale proceeds: ${sourceDeed.title}`,
        personalAccountCode: sellerBank,
      });
      if (!credit.ok) {
        return { ok: false, code: 'SELLER_SETTLEMENT_FAILED', message: credit.message, state };
      }
      nextState = { ...nextState, personalFinance: credit.state };
    } else if (sourceDeed.ownerScope === 'CORPORATE_ENTITY' && sourceDeed.linkedCapitalAssetId) {
      const linked = nextState.corporateRegistry.capitalAssets.find((a) => a.id === sourceDeed.linkedCapitalAssetId);
      const sellerEntity = resolveCorporateOwnerIdentity(nextState);
      if (linked && sellerEntity) {
        const disposalRes = disposeAsset(linked, amountBN);
        if (!disposalRes.ok) {
          return { ok: false, code: 'SELLER_ASSET_DISPOSAL_FAILED', message: disposalRes.error ?? 'Disposal failed.', state };
        }
        const costNum = toNumberClamped(linked.capitalizedCost);
        const accumDepNum = toNumberClamped(linked.accumulatedDepreciation);
        const bookNum = Math.max(0, costNum - accumDepNum);
        const lines: JournalLine[] = [
          {
            accountCode: 'ASSET.CASH',
            description: `Asset sale cash proceeds — ${sourceDeed.title}`,
            currency: linked.currency,
            debit: amountBN,
            credit: ZERO,
          },
          ...(accumDepNum > 0
            ? [{
                accountCode: 'ASSET.ACCUMULATED_DEPRECIATION',
                description: `Reverse accumulated depreciation — ${sourceDeed.title}`,
                currency: linked.currency,
                debit: fromNumber(accumDepNum),
                credit: ZERO,
              }]
            : []),
          {
            accountCode: resolveWingAssetAccountCode(sourceDeed.wing),
            description: `Derecognize asset cost — ${sourceDeed.title}`,
            currency: linked.currency,
            debit: ZERO,
            credit: fromNumber(costNum),
          },
        ];
        if (askingUsd > bookNum) {
          lines.push({
            accountCode: 'REVENUE.OPERATING',
            description: `Realized gain on asset transfer — ${sourceDeed.title}`,
            currency: linked.currency,
            debit: ZERO,
            credit: fromNumber(askingUsd - bookNum),
          });
        } else if (askingUsd < bookNum) {
          lines.push({
            accountCode: 'EXPENSE.OPERATING',
            description: `Realized loss on asset transfer — ${sourceDeed.title}`,
            currency: linked.currency,
            debit: fromNumber(bookNum - askingUsd),
            credit: ZERO,
          });
        }
        const dispJournal = appendBalancedJournal(nextState.corporateRegistry, {
          id: `journal-${nextState.corporateRegistry.nextJournalSequence}`,
          transactionId: `ae-sec-sell:${key}:${nextState.corporateRegistry.nextJournalSequence}`,
          postedAt,
          description: `Secondary asset transfer — ${sourceDeed.title}`,
          entityId: sellerEntity.entityId,
          sourceType: 'adjustment',
          lines,
        });
        if (!dispJournal.ok) {
          return { ok: false, code: 'SELLER_JOURNAL_FAILED', message: dispJournal.message, state };
        }
        nextState = {
          ...nextState,
          cash: add(nextState.cash, amountBN),
          corporateRegistry: syncLinkedCapitalAssetFields(
            dispJournal.registry,
            linked.id,
            { status: 'DISPOSED', availabilityPct: 0 }
          ),
        };
      }
    }

    const ae = cloneAssetEmpireState(baseAe);
    const personalIdentity = resolvePersonalOwnerIdentity(nextState);
    const corpIdentity = resolveCorporateOwnerIdentity(nextState);
    const newOwnerId =
      params.fundingScope === 'PERSONAL' ? personalIdentity.ownerId : corpIdentity!.entityId;
    const newOwnerLabel =
      params.fundingScope === 'PERSONAL' ? personalIdentity.ownerLabel : corpIdentity!.legalName;
    const createdCap =
      params.fundingScope === 'CORPORATE_ENTITY'
        ? nextState.corporateRegistry.capitalAssets[nextState.corporateRegistry.capitalAssets.length - 1]
        : undefined;

    if (createdCap) {
      nextState = {
        ...nextState,
        corporateRegistry: syncLinkedCapitalAssetFields(nextState.corporateRegistry, createdCap.id, {
          fairMarketValue: amountBN,
          fairMarketValueStatus: 'APPRAISED',
          replacementCost: fromNumber(sourceDeed.replacementCostUsd),
          conditionPct: sourceDeed.conditionPct,
        }),
      };
    }

    ae.listings[listing.listingId] = { ...listing, status: 'SOLD' };
    ae.deeds[sourceDeed.globalAssetId] = {
      ...sourceDeed,
      ownerScope: params.fundingScope,
      ownerId: newOwnerId,
      ownerLabel: newOwnerLabel,
      linkedCapitalAssetId: createdCap?.id,
      acquisitionCostUsd: askingUsd,
      accumulatedDepreciationUsd: 0,
      bookValueUsd: askingUsd,
      appraisedMarketValueUsd: askingUsd,
      valuationConfidence: 'INDEPENDENTLY_APPRAISED',
      lastAppraisedAt: postedAt,
      lifecycleStatus: 'IN_SERVICE',
      ownershipTitle: {
        ...sourceDeed.ownershipTitle,
        registeredOwnerId: newOwnerId,
        registeredOwnerType: params.fundingScope === 'PERSONAL' ? 'PERSON' : 'LEGAL_ENTITY',
        effectiveFrom: new Date(postedAt).toISOString(),
        evidenceReference: `sec-deed:${key}`,
      },
    };
    recordAeTransaction(ae, {
      transactionId: `ae-tx-${ae.nextSequence}`,
      assetId: sourceDeed.globalAssetId,
      kind: 'TRANSFER',
      amount: String(askingUsd),
      currency: 'USD',
      effectiveAt: new Date(postedAt).toISOString(),
      sourceLedger: params.fundingScope === 'PERSONAL' ? 'personalFinance' : 'corporateRegistry',
      sourceEntryId: key,
    });
    ae.nextSequence += 1;
    markAeIdempotency(ae, key, sourceDeed.globalAssetId);

    return {
      ok: true,
      code: 'SECONDARY_ASSET_ACQUIRED',
      message: `Acquired deed "${sourceDeed.title}" for $${askingUsd.toLocaleString('en-US')}.`,
      state: { ...nextState, assetEmpire: ae },
      data: ae.deeds[sourceDeed.globalAssetId],
    };
  }

  // Branch B: Primary catalog acquisition
  if (!params.catalogId) {
    return { ok: false, code: 'CATALOG_OR_LISTING_REQUIRED', message: 'Specify a catalog asset or marketplace listing.', state };
  }
  const item = getAssetEmpireCatalogItem(params.catalogId);
  if (!item) {
    return { ok: false, code: 'UNKNOWN_CATALOG_ASSET', message: `Catalog asset '${params.catalogId}' not found.`, state };
  }
  if (!item.allowedScopes.includes(params.fundingScope)) {
    return {
      ok: false,
      code: 'SCOPE_NOT_ELIGIBLE',
      message: `${item.title} is restricted to ${item.allowedScopes.join(' / ')} custody.`,
      state,
    };
  }

  const interestKind = params.interestKind ?? 'FULL_OWNERSHIP';
  const rawPct = interestKind === 'FULL_OWNERSHIP' ? 100 : Math.floor(Number(params.ownershipPercent ?? 25));
  if (!Number.isInteger(rawPct) || rawPct < 10 || rawPct > 100) {
    return {
      ok: false,
      code: 'INVALID_OWNERSHIP_PERCENT',
      message: 'Fractional ownership share must be an integer between 10% and 100%.',
      state,
    };
  }
  const ownershipPercent = interestKind === 'FULL_OWNERSHIP' ? 100 : rawPct;
  const purchasePriceUsd = Math.max(1, Math.round((item.acquisitionPriceUsd * ownershipPercent) / 100));
  const amountBN = fromNumber(purchasePriceUsd);

  let nextState = state;
  const ae = cloneAssetEmpireState(baseAe);
  const seq = ae.nextSequence;
  const globalAssetId = `ae:${params.fundingScope === 'PERSONAL' ? 'pers' : 'corp'}:${seq}:${item.catalogId}`;
  let linkedCapitalAssetId: string | undefined;
  let ownerId: string;
  let ownerLabel: string;
  let sourceTransactionId: string;

  if (params.fundingScope === 'PERSONAL') {
    const personalCode = resolvePrimaryReceivingAccountCode(nextState.banking);
    if (!personalCode) {
      return {
        ok: false,
        code: 'PERSONAL_BANK_ACCOUNT_REQUIRED',
        message: 'Open an active personal bank account before acquiring personal assets.',
        state,
      };
    }
    const available = getPersonalAccountAvailableBalance(nextState.personalFinance, personalCode);
    if (!gte(available, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_PERSONAL_FUNDS',
        message: `Insufficient personal bank balance ($${purchasePriceUsd.toLocaleString('en-US')} required).`,
        state,
      };
    }
    const debit = postPersonalDebit(nextState.personalFinance, {
      idempotencyKey: `ae-acq:${key}`,
      sourceType: 'personal-asset-purchase',
      sourceReference: globalAssetId,
      amount: amountBN,
      postedAt,
      description: `Asset Empire acquisition (${ownershipPercent}%): ${item.title}`,
      personalAccountCode: personalCode,
      counterAccountCode: 'ASSET.PERSONAL_FIXED_ASSETS',
    });
    if (!debit.ok || !debit.transaction) {
      return { ok: false, code: 'PERSONAL_SETTLEMENT_FAILED', message: debit.message, state };
    }
    nextState = { ...nextState, personalFinance: debit.state };
    const personalIdentity = resolvePersonalOwnerIdentity(nextState);
    ownerId = personalIdentity.ownerId;
    ownerLabel = personalIdentity.ownerLabel;
    sourceTransactionId = debit.transaction.transactionId;
  } else {
    if (!hasPlayerCompanyOwnership(nextState)) {
      return {
        ok: false,
        code: 'COMPANY_OWNERSHIP_REQUIRED',
        message: 'Corporate acquisitions require owning an active business entity. Switch to Personal Custody to buy privately.',
        state,
      };
    }
    const compliance = checkParentEntityCompliance(nextState);
    if (!compliance.ok || !compliance.entity) {
      return { ok: false, code: 'COMPLIANCE_REQUIRED', message: compliance.message, state };
    }
    if (!gte(nextState.cash, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_CORPORATE_CASH',
        message: `Insufficient corporate cash ($${purchasePriceUsd.toLocaleString('en-US')} required).`,
        state,
      };
    }
    const { investmentType, costCategory } = resolveCorporateInvestmentType(item.wing);
    const txId = `ae-acq:${globalAssetId}:${nextState.corporateRegistry.nextJournalSequence}`;
    const journal = postCapitalInvestmentJournal(nextState.corporateRegistry, {
      transactionId: txId,
      entityId: compliance.entity.id,
      description: `Asset Empire acquisition (${ownershipPercent}%) — ${item.title}`,
      postedAt,
      currency: compliance.entity.functionalCurrency,
      amount: amountBN,
      investmentType,
      costCategory,
      assetClass: `${item.wing}:${item.catalogId}`,
      acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
      assetAccountCode: resolveWingAssetAccountCode(item.wing),
    });
    if (!journal.ok) {
      return { ok: false, code: 'CORPORATE_JOURNAL_FAILED', message: journal.message, state };
    }
    const createdCap = journal.registry.capitalAssets[journal.registry.capitalAssets.length - 1];
    linkedCapitalAssetId = createdCap?.id;
    const syncedRegistry = syncLinkedCapitalAssetFields(journal.registry, linkedCapitalAssetId, {
      fairMarketValue: amountBN,
      fairMarketValueStatus: 'APPRAISED',
      replacementCost: amountBN,
      usefulLifePeriods: item.usefulLifeDays,
      conditionPct: 100,
    });
    nextState = {
      ...nextState,
      cash: subFloorZero(nextState.cash, amountBN),
      corporateRegistry: syncedRegistry,
    };
    ownerId = compliance.entity.id;
    ownerLabel = compliance.entity.legalName;
    sourceTransactionId = txId;
  }

  const scaledMaintenanceUsd = Math.max(100, Math.round((item.maintenanceCostUsd * ownershipPercent) / 100));
  const scaledMonthlyUsd = Math.max(25, Math.round((item.monthlyContractRateUsd * ownershipPercent) / 100));

  const deed: AssetEmpireDeed = {
    globalAssetId,
    catalogId: item.catalogId,
    title: item.title,
    wing: item.wing,
    ownerScope: params.fundingScope,
    ownerId,
    ownerLabel,
    currency: 'USD',
    sourceSystem: params.fundingScope === 'CORPORATE_ENTITY' ? 'CORPORATE_CAPITAL_REGISTER' : 'ASSET_EMPIRE_BACKEND',
    linkedCapitalAssetId,
    sourceTransactionId,
    acquisitionCostUsd: purchasePriceUsd,
    accumulatedDepreciationUsd: 0,
    bookValueUsd: purchasePriceUsd,
    replacementCostUsd: purchasePriceUsd,
    appraisedMarketValueUsd: purchasePriceUsd,
    valuationConfidence: 'INDEPENDENTLY_APPRAISED',
    lastAppraisedAt: postedAt,
    usefulLifeDays: item.usefulLifeDays,
    lastDepreciatedDay: worldDay,
    conditionPct: 100,
    lifecycleStatus: 'IN_SERVICE',
    acquiredAt: postedAt,
    maintenanceCostUsd: scaledMaintenanceUsd,
    defaultMonthlyContractUsd: scaledMonthlyUsd,
    defaultContractKind: item.defaultContractKind,
    counterpartyName: item.counterpartyName,
    ownershipTitle: {
      titleId: `title:${seq}:${item.catalogId}`,
      assetId: globalAssetId,
      registeredOwnerId: ownerId,
      registeredOwnerType: params.fundingScope === 'PERSONAL' ? 'PERSON' : 'LEGAL_ENTITY',
      interestKind,
      interestPercent: ownershipPercent,
      effectiveFrom: new Date(postedAt).toISOString(),
      effectiveTo: null,
      evidenceReference: sourceTransactionId,
      verificationStatus: 'VERIFIED',
    },
    encumbranceUsd: 0,
  };

  ae.deeds[globalAssetId] = deed;
  ae.nextSequence = seq + 1;
  recordAeTransaction(ae, {
    transactionId: `ae-tx-${seq}`,
    assetId: globalAssetId,
    kind: 'ACQUISITION',
    amount: String(purchasePriceUsd),
    currency: 'USD',
    effectiveAt: new Date(postedAt).toISOString(),
    sourceLedger: params.fundingScope === 'PERSONAL' ? 'personalFinance' : 'corporateRegistry',
    sourceEntryId: sourceTransactionId,
  });
  markAeIdempotency(ae, key, globalAssetId);

  return {
    ok: true,
    code: 'ASSET_ACQUIRED',
    message: `Acquired ${ownershipPercent}% title to "${item.title}" ($${purchasePriceUsd.toLocaleString('en-US')}) under ${params.fundingScope === 'PERSONAL' ? 'Personal Custody' : 'Corporate Entity'}.`,
    state: { ...nextState, assetEmpire: ae },
    data: deed,
  };
}

/**
 * Bridges an existing corporate capital asset or universal-inventory fixed asset
 * into a canonical reconciled AssetEmpireDeed (with globalAssetId + verified title)
 * without duplicating cost or moving cash.
 */
export function reconcileLegacyAssetToDeed(
  state: GameState,
  params: {
    idempotencyKey: string;
    source: 'CORPORATE_CAPITAL_REGISTER' | 'UNIVERSAL_INVENTORY_FIXED_ASSETS';
    sourceAssetId: string;
    timestamp: number;
  }
): AssetEmpireActionResult<AssetEmpireDeed> {
  const key = params.idempotencyKey.trim();
  if (!key) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Missing idempotency key.', state };
  }
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (baseAe.processedIdempotencyKeys[key]) {
    const existing = baseAe.deeds[baseAe.processedIdempotencyKeys[key]];
    return { ok: true, code: 'DUPLICATE_REPLAY', message: 'Asset already reconciled.', state, data: existing };
  }

  const postedAt = Math.max(0, Math.floor(params.timestamp));
  const worldDay = getWorldDayNumber(state, postedAt);
  const seq = baseAe.nextSequence;

  if (params.source === 'CORPORATE_CAPITAL_REGISTER') {
    const existingAlready = Object.values(baseAe.deeds).find(
      (d) => d.linkedCapitalAssetId === params.sourceAssetId
    );
    if (existingAlready) {
      return { ok: true, code: 'ALREADY_RECONCILED', message: 'Corporate asset is already linked to a deed.', state, data: existingAlready };
    }
    const cap = state.corporateRegistry.capitalAssets.find((a) => a.id === params.sourceAssetId);
    if (!cap) {
      return { ok: false, code: 'CORPORATE_ASSET_NOT_FOUND', message: 'Corporate capital asset not found.', state };
    }
    const wing = resolveWingFromDescriptor(cap.assetClass);
    const costUsd = Math.max(1, Math.round(toNumberClamped(cap.capitalizedCost)));
    const accumDepUsd = Math.max(0, Math.round(toNumberClamped(cap.accumulatedDepreciation)));
    const bookUsd = Math.max(0, Math.round(toNumberClamped(calculateAssetBookValue(cap))));
    const globalAssetId = `ae:corp:reconciled:${cap.id}`;
    const entityName =
      state.corporateRegistry.entities.find((e) => e.id === cap.ownerEntityId)?.legalName ?? cap.ownerEntityId;

    const draftDeed: AssetEmpireDeed = {
      globalAssetId,
      catalogId: null,
      title: cap.assetClass.replaceAll(':', ' · ').replaceAll('_', ' '),
      wing,
      ownerScope: 'CORPORATE_ENTITY',
      ownerId: cap.ownerEntityId,
      ownerLabel: entityName,
      currency: 'USD',
      sourceSystem: 'CORPORATE_CAPITAL_REGISTER',
      linkedCapitalAssetId: cap.id,
      sourceTransactionId: cap.sourceTransactionId ?? cap.investmentId,
      acquisitionCostUsd: costUsd,
      accumulatedDepreciationUsd: accumDepUsd,
      bookValueUsd: bookUsd,
      replacementCostUsd: costUsd,
      appraisedMarketValueUsd: bookUsd,
      valuationConfidence: 'MODEL_ESTIMATE',
      lastAppraisedAt: postedAt,
      usefulLifeDays: cap.usefulLifePeriods,
      lastDepreciatedDay: worldDay,
      conditionPct: cap.conditionPct,
      lifecycleStatus: cap.status === 'DISPOSED' ? 'DISPOSED' : 'IN_SERVICE',
      acquiredAt: postedAt,
      maintenanceCostUsd: Math.max(150, Math.round(costUsd * 0.015)),
      defaultMonthlyContractUsd: Math.max(40, Math.round((costUsd * 0.09) / 12)),
      defaultContractKind: 'OPERATING',
      counterpartyName: 'Internal Commercial Leasing Desk',
      ownershipTitle: {
        titleId: `title:${seq}:${cap.id}`,
        assetId: globalAssetId,
        registeredOwnerId: cap.ownerEntityId,
        registeredOwnerType: 'LEGAL_ENTITY',
        interestKind: 'FULL_OWNERSHIP',
        interestPercent: 100,
        effectiveFrom: new Date(postedAt).toISOString(),
        effectiveTo: null,
        evidenceReference: cap.sourceTransactionId ?? cap.investmentId,
        verificationStatus: cap.sourceTransactionId ? 'VERIFIED' : 'PENDING',
      },
      encumbranceUsd: 0,
    };
    const appraisal = computeDeterministicAppraisal(draftDeed, state);
    draftDeed.appraisedMarketValueUsd = appraisal.appraisedMarketValueUsd;
    draftDeed.replacementCostUsd = appraisal.replacementCostUsd;
    draftDeed.valuationConfidence = 'INDEPENDENTLY_APPRAISED';

    baseAe.deeds[globalAssetId] = draftDeed;
    baseAe.nextSequence = seq + 1;
    markAeIdempotency(baseAe, key, globalAssetId);

    const syncedRegistry = syncLinkedCapitalAssetFields(state.corporateRegistry, cap.id, {
      fairMarketValue: fromNumber(appraisal.appraisedMarketValueUsd),
      replacementCost: fromNumber(appraisal.replacementCostUsd),
      fairMarketValueStatus: 'APPRAISED',
    });
    return {
      ok: true,
      code: 'DEED_RECONCILED',
      message: `Reconciled "${draftDeed.title}" into verified Asset Empire deed (${globalAssetId}).`,
      state: { ...state, corporateRegistry: syncedRegistry, assetEmpire: baseAe },
      data: draftDeed,
    };
  }

  // UNIVERSAL_INVENTORY_FIXED_ASSETS
  const existingInv = Object.values(baseAe.deeds).find((d) => d.linkedFixedAssetId === params.sourceAssetId);
  if (existingInv) {
    return { ok: true, code: 'ALREADY_RECONCILED', message: 'Physical fixed asset already linked to a deed.', state, data: existingInv };
  }
  const fa = state.universalInventory?.fixedAssets?.[params.sourceAssetId];
  if (!fa) {
    return { ok: false, code: 'FIXED_ASSET_NOT_FOUND', message: 'Inventory fixed asset not found.', state };
  }
  const isPersonal = fa.ownerType === 'PLAYER' || fa.ownerType === 'HOUSEHOLD';
  const ownerScope = isPersonal ? 'PERSONAL' : 'CORPORATE_ENTITY';
  const def = getUniversalItemDef(fa.itemId);
  const matchingCatalog = Object.values(ASSET_EMPIRE_CATALOG_MAP).find((c) => c.inventoryItemId === fa.itemId);
  const wing = matchingCatalog?.wing ?? resolveWingFromDescriptor(fa.itemId);
  const linkedCap = !isPersonal
    ? state.corporateRegistry.capitalAssets.find((c) => c.sourceTransactionId?.includes(fa.assetId))
    : undefined;
  const globalAssetId = `ae:${isPersonal ? 'pers' : 'corp'}:inv:${fa.assetId}`;
  const draftDeed: AssetEmpireDeed = {
    globalAssetId,
    catalogId: matchingCatalog?.catalogId ?? null,
    title: def?.name ?? fa.itemId.replaceAll('_', ' '),
    wing,
    ownerScope,
    ownerId: isPersonal ? resolvePersonalOwnerIdentity(state).ownerId : fa.ownerId,
    ownerLabel: isPersonal ? resolvePersonalOwnerIdentity(state).ownerLabel : `${fa.ownerType} · ${fa.ownerId}`,
    currency: 'USD',
    sourceSystem: 'UNIVERSAL_INVENTORY_FIXED_ASSETS',
    linkedFixedAssetId: fa.assetId,
    linkedCapitalAssetId: linkedCap?.id,
    sourceTransactionId: linkedCap?.sourceTransactionId ?? fa.correlationId,
    acquisitionCostUsd: fa.acquisitionCostUsd,
    accumulatedDepreciationUsd: fa.accumulatedDepreciationUsd,
    bookValueUsd: fa.netBookValueUsd,
    replacementCostUsd: fa.acquisitionCostUsd,
    appraisedMarketValueUsd: fa.netBookValueUsd,
    valuationConfidence: 'MODEL_ESTIMATE',
    lastAppraisedAt: postedAt,
    usefulLifeDays: fa.usefulLifeDays,
    lastDepreciatedDay: worldDay,
    conditionPct: fa.conditionScore,
    lifecycleStatus: fa.operationalStatus === 'DECOMMISSIONED' ? 'DISPOSED' : 'IN_SERVICE',
    acquiredAt: fa.acquiredAt,
    maintenanceCostUsd: matchingCatalog?.maintenanceCostUsd ?? Math.max(100, Math.round(fa.acquisitionCostUsd * 0.02)),
    defaultMonthlyContractUsd: matchingCatalog?.monthlyContractRateUsd ?? Math.max(30, Math.round((fa.acquisitionCostUsd * 0.09) / 12)),
    defaultContractKind: matchingCatalog?.defaultContractKind ?? 'OPERATING',
    counterpartyName: matchingCatalog?.counterpartyName ?? 'Regional Logistics Charter Pool',
    ownershipTitle: {
      titleId: `title:${seq}:${fa.assetId}`,
      assetId: globalAssetId,
      registeredOwnerId: isPersonal ? resolvePersonalOwnerIdentity(state).ownerId : fa.ownerId,
      registeredOwnerType: isPersonal ? 'PERSON' : 'LEGAL_ENTITY',
      interestKind: 'FULL_OWNERSHIP',
      interestPercent: 100,
      effectiveFrom: new Date(fa.acquiredAt).toISOString(),
      effectiveTo: null,
      evidenceReference: fa.assetId,
      verificationStatus: 'VERIFIED',
    },
    encumbranceUsd: 0,
  };
  const appraisal = computeDeterministicAppraisal(draftDeed, state);
  draftDeed.appraisedMarketValueUsd = appraisal.appraisedMarketValueUsd;
  draftDeed.replacementCostUsd = appraisal.replacementCostUsd;
  draftDeed.valuationConfidence = 'INDEPENDENTLY_APPRAISED';

  baseAe.deeds[globalAssetId] = draftDeed;
  baseAe.nextSequence = seq + 1;
  markAeIdempotency(baseAe, key, globalAssetId);

  return {
    ok: true,
    code: 'DEED_RECONCILED',
    message: `Reconciled "${draftDeed.title}" into verified Asset Empire deed (${globalAssetId}).`,
    state: { ...state, assetEmpire: baseAe },
    data: draftDeed,
  };
}

export function appraiseAssetEmpireDeed(
  state: GameState,
  params: { idempotencyKey: string; assetId: string; timestamp: number }
): AssetEmpireActionResult<AssetEmpireDeed> {
  const key = params.idempotencyKey.trim();
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (key && baseAe.processedIdempotencyKeys[key]) {
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Appraisal already recorded.',
      state,
      data: baseAe.deeds[params.assetId],
    };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Active asset deed not found.', state };
  }

  const postedAt = Math.max(0, Math.floor(params.timestamp));
  const { appraisedMarketValueUsd, replacementCostUsd } = computeDeterministicAppraisal(deed, state);
  const updated: AssetEmpireDeed = {
    ...deed,
    appraisedMarketValueUsd,
    replacementCostUsd,
    valuationConfidence: 'INDEPENDENTLY_APPRAISED',
    lastAppraisedAt: postedAt,
  };
  baseAe.deeds[deed.globalAssetId] = updated;
  if (key) markAeIdempotency(baseAe, key, deed.globalAssetId);

  let nextRegistry = state.corporateRegistry;
  if (deed.linkedCapitalAssetId) {
    nextRegistry = syncLinkedCapitalAssetFields(nextRegistry, deed.linkedCapitalAssetId, {
      fairMarketValue: fromNumber(appraisedMarketValueUsd),
      replacementCost: fromNumber(replacementCostUsd),
      fairMarketValueStatus: 'APPRAISED',
    });
  }

  return {
    ok: true,
    code: 'ASSET_APPRAISED',
    message: `Appraised "${deed.title}" at $${appraisedMarketValueUsd.toLocaleString('en-US')} market value (replacement $${replacementCostUsd.toLocaleString('en-US')}).`,
    state: { ...state, corporateRegistry: nextRegistry, assetEmpire: baseAe },
    data: updated,
  };
}

export function maintainAssetEmpireDeed(
  state: GameState,
  params: { idempotencyKey: string; assetId: string; timestamp: number }
): AssetEmpireActionResult<AssetEmpireDeed> {
  const key = params.idempotencyKey.trim();
  if (!key) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Maintenance requires an idempotency key.', state };
  }
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (baseAe.processedIdempotencyKeys[key]) {
    return { ok: true, code: 'DUPLICATE_REPLAY', message: 'Maintenance already settled.', state, data: baseAe.deeds[params.assetId] };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Active asset deed not found.', state };
  }

  const wearRatio = Math.max(0.25, (100 - deed.conditionPct) / 100);
  const feeUsd = Math.max(50, Math.round(deed.maintenanceCostUsd * wearRatio));
  const amountBN = fromNumber(feeUsd);
  const postedAt = Math.max(0, Math.floor(params.timestamp));

  let nextState = state;
  let sourceLedger = 'corporateRegistry';
  let sourceEntryId = key;

  if (deed.ownerScope === 'PERSONAL') {
    const personalCode = resolvePrimaryReceivingAccountCode(nextState.banking);
    if (!personalCode) {
      return { ok: false, code: 'PERSONAL_BANK_ACCOUNT_REQUIRED', message: 'Active personal bank account required.', state };
    }
    const avail = getPersonalAccountAvailableBalance(nextState.personalFinance, personalCode);
    if (!gte(avail, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_PERSONAL_FUNDS',
        message: `Insufficient personal funds ($${feeUsd.toLocaleString('en-US')} maintenance required).`,
        state,
      };
    }
    const debit = postPersonalDebit(nextState.personalFinance, {
      idempotencyKey: `ae-maint:${key}`,
      sourceType: 'personal-asset-maintenance',
      sourceReference: deed.globalAssetId,
      amount: amountBN,
      postedAt,
      description: `Asset maintenance: ${deed.title}`,
      personalAccountCode: personalCode,
      counterAccountCode: 'EXPENSE.PERSONAL_ASSET_MAINTENANCE',
    });
    if (!debit.ok || !debit.transaction) {
      return { ok: false, code: 'PERSONAL_SETTLEMENT_FAILED', message: debit.message, state };
    }
    nextState = { ...nextState, personalFinance: debit.state };
    sourceLedger = 'personalFinance';
    sourceEntryId = debit.transaction.transactionId;
  } else {
    const compliance = checkParentEntityCompliance(nextState);
    if (!compliance.ok || !compliance.entity) {
      return { ok: false, code: 'COMPLIANCE_REQUIRED', message: compliance.message, state };
    }
    if (!gte(nextState.cash, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_CORPORATE_CASH',
        message: `Insufficient corporate cash ($${feeUsd.toLocaleString('en-US')} maintenance required).`,
        state,
      };
    }
    const txId = `ae-maint:${deed.globalAssetId}:${nextState.corporateRegistry.nextJournalSequence}`;
    const journal = postSimpleJournal(nextState.corporateRegistry, {
      transactionId: txId,
      entityId: compliance.entity.id,
      description: `Asset maintenance — ${deed.title}`,
      postedAt,
      sourceType: 'adjustment',
      debitAccount: 'EXPENSE.OPERATING',
      creditAccount: 'ASSET.CASH',
      amount: amountBN,
      currency: compliance.entity.functionalCurrency,
    });
    if (!journal.ok) {
      return { ok: false, code: 'CORPORATE_JOURNAL_FAILED', message: journal.message, state };
    }
    let updatedRegistry = journal.registry;
    if (deed.linkedCapitalAssetId) {
      const cap = updatedRegistry.capitalAssets.find((a) => a.id === deed.linkedCapitalAssetId);
      if (cap) {
        const maintRes = applyAssetMaintenance(cap, 100 - cap.conditionPct, amountBN);
        if (maintRes.ok) {
          updatedRegistry = syncLinkedCapitalAssetFields(updatedRegistry, cap.id, maintRes.asset);
        }
      }
    }
    nextState = {
      ...nextState,
      cash: subFloorZero(nextState.cash, amountBN),
      corporateRegistry: updatedRegistry,
    };
    sourceEntryId = txId;
  }

  const updatedDeed: AssetEmpireDeed = {
    ...deed,
    conditionPct: 100,
    lifecycleStatus: deed.lifecycleStatus === 'LISTED' ? 'LISTED' : 'IN_SERVICE',
  };
  const appraisal = computeDeterministicAppraisal(updatedDeed, nextState);
  updatedDeed.appraisedMarketValueUsd = appraisal.appraisedMarketValueUsd;
  updatedDeed.replacementCostUsd = appraisal.replacementCostUsd;

  if (deed.linkedFixedAssetId && nextState.universalInventory?.fixedAssets?.[deed.linkedFixedAssetId]) {
    nextState = {
      ...nextState,
      universalInventory: {
        ...nextState.universalInventory,
        fixedAssets: {
          ...nextState.universalInventory.fixedAssets,
          [deed.linkedFixedAssetId]: {
            ...nextState.universalInventory.fixedAssets[deed.linkedFixedAssetId],
            conditionScore: 100,
            operationalStatus: 'ACTIVE',
          },
        },
      },
    };
  }

  baseAe.deeds[deed.globalAssetId] = updatedDeed;
  recordAeTransaction(baseAe, {
    transactionId: `ae-tx-${baseAe.nextSequence}`,
    assetId: deed.globalAssetId,
    kind: 'EXPENSE',
    amount: String(feeUsd),
    currency: 'USD',
    effectiveAt: new Date(postedAt).toISOString(),
    sourceLedger,
    sourceEntryId,
  });
  baseAe.nextSequence += 1;
  markAeIdempotency(baseAe, key, deed.globalAssetId);

  return {
    ok: true,
    code: 'ASSET_MAINTAINED',
    message: `Restored "${deed.title}" to 100% condition ($${feeUsd.toLocaleString('en-US')}).`,
    state: { ...nextState, assetEmpire: baseAe },
    data: updatedDeed,
  };
}

export function registerAssetEmpireContract(
  state: GameState,
  params: {
    idempotencyKey: string;
    assetId: string;
    kind?: AssetContractKind;
    monthlyRateUsd?: number;
    timestamp: number;
  }
): AssetEmpireActionResult<AssetEmpireContractRecord> {
  const key = params.idempotencyKey.trim();
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (key && baseAe.processedIdempotencyKeys[key]) {
    const cId = baseAe.processedIdempotencyKeys[key];
    return { ok: true, code: 'DUPLICATE_REPLAY', message: 'Contract already registered.', state, data: baseAe.contracts[cId] };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Active asset deed not found.', state };
  }
  if (deed.lifecycleStatus === 'LISTED') {
    return { ok: false, code: 'ASSET_LISTED', message: 'Withdraw marketplace listing before executing a revenue contract.', state };
  }
  const alreadyActive = Object.values(baseAe.contracts).find(
    (c) => c.globalAssetId === deed.globalAssetId && c.status === 'ACTIVE'
  );
  if (alreadyActive) {
    return { ok: false, code: 'CONTRACT_ALREADY_ACTIVE', message: 'This asset already has an active income contract.', state };
  }

  const minRate = Math.max(15, Math.floor(deed.defaultMonthlyContractUsd * 0.5));
  const maxRate = Math.max(minRate, Math.ceil(deed.defaultMonthlyContractUsd * 1.5));
  const requestedRate = params.monthlyRateUsd !== undefined ? Math.round(params.monthlyRateUsd) : deed.defaultMonthlyContractUsd;
  const amountPerPeriodUsd = Math.max(minRate, Math.min(maxRate, requestedRate));
  const postedAt = Math.max(0, Math.floor(params.timestamp));
  const worldDay = getWorldDayNumber(state, postedAt);
  const seq = baseAe.nextSequence;
  const contractId = `ae-ctr-${seq}`;

  const contract: AssetEmpireContractRecord = {
    contractId,
    globalAssetId: deed.globalAssetId,
    ownerScope: deed.ownerScope,
    ownerId: deed.ownerId,
    kind: params.kind ?? deed.defaultContractKind,
    counterpartyId: `cp:${seq}:${deed.wing}`,
    counterpartyName: deed.counterpartyName,
    currency: 'USD',
    amountPerPeriodUsd,
    period: 'MONTH',
    startsAt: postedAt,
    lastSettledDay: worldDay,
    totalSettledUsd: 0,
    status: 'ACTIVE',
    sourceReference: deed.globalAssetId,
  };

  baseAe.contracts[contractId] = contract;
  baseAe.nextSequence = seq + 1;
  if (key) markAeIdempotency(baseAe, key, contractId);

  return {
    ok: true,
    code: 'CONTRACT_REGISTERED',
    message: `Activated ${contract.kind.toLowerCase()} agreement on "${deed.title}" ($${amountPerPeriodUsd.toLocaleString('en-US')}/mo).`,
    state: { ...state, assetEmpire: baseAe },
    data: contract,
  };
}

export function terminateAssetEmpireContract(
  state: GameState,
  params: { idempotencyKey: string; contractId: string; timestamp: number }
): AssetEmpireActionResult<AssetEmpireContractRecord> {
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  const existing = baseAe.contracts[params.contractId];
  if (!existing || existing.status !== 'ACTIVE') {
    return { ok: false, code: 'CONTRACT_NOT_ACTIVE', message: 'Active contract not found.', state };
  }
  const updated: AssetEmpireContractRecord = { ...existing, status: 'TERMINATED' };
  baseAe.contracts[existing.contractId] = updated;
  if (params.idempotencyKey.trim()) {
    markAeIdempotency(baseAe, params.idempotencyKey.trim(), existing.contractId);
  }
  return {
    ok: true,
    code: 'CONTRACT_TERMINATED',
    message: `Terminated contract ${existing.contractId}.`,
    state: { ...state, assetEmpire: baseAe },
    data: updated,
  };
}

export function createAssetMarketplaceListing(
  state: GameState,
  params: { idempotencyKey: string; assetId: string; askingPriceUsd: number; timestamp: number }
): AssetEmpireActionResult<AssetMarketplaceListing> {
  const key = params.idempotencyKey.trim();
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (key && baseAe.processedIdempotencyKeys[key]) {
    const lId = baseAe.processedIdempotencyKeys[key];
    return { ok: true, code: 'DUPLICATE_REPLAY', message: 'Listing already created.', state, data: baseAe.listings[lId] };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Asset deed not found or already disposed.', state };
  }
  if (deed.lifecycleStatus === 'LISTED') {
    return { ok: false, code: 'ALREADY_LISTED', message: 'Asset is already listed on the secondary salon.', state };
  }
  const hasActiveContract = Object.values(baseAe.contracts).some(
    (c) => c.globalAssetId === deed.globalAssetId && c.status === 'ACTIVE'
  );
  if (hasActiveContract) {
    return {
      ok: false,
      code: 'ACTIVE_CONTRACT_MUST_TERMINATE',
      message: 'Terminate active lease/income contract before listing this deed.',
      state,
    };
  }
  const basisUsd = Math.max(1, deed.appraisedMarketValueUsd ?? deed.bookValueUsd);
  const askingUsd = Math.round(params.askingPriceUsd);
  const minAsk = Math.max(1, Math.round(basisUsd * 0.5));
  const maxAsk = Math.max(minAsk, Math.round(basisUsd * 2.0));
  if (!Number.isFinite(askingUsd) || askingUsd < minAsk || askingUsd > maxAsk) {
    return {
      ok: false,
      code: 'ASKING_OUT_OF_BAND',
      message: `Asking price must be between $${minAsk.toLocaleString('en-US')} and $${maxAsk.toLocaleString('en-US')} (50%–200% of verified valuation).`,
      state,
    };
  }

  const postedAt = Math.max(0, Math.floor(params.timestamp));
  const seq = baseAe.nextSequence;
  const listingId = `ae-lst-${seq}`;
  const listing: AssetMarketplaceListing = {
    listingId,
    assetId: deed.globalAssetId,
    sellerId: deed.ownerId,
    askingAmount: String(askingUsd),
    currency: 'USD',
    listedAt: new Date(postedAt).toISOString(),
    status: 'ACTIVE',
    evidenceReference: deed.ownershipTitle.titleId,
  };

  baseAe.listings[listingId] = listing;
  baseAe.deeds[deed.globalAssetId] = { ...deed, lifecycleStatus: 'LISTED' };
  baseAe.nextSequence = seq + 1;
  if (key) markAeIdempotency(baseAe, key, listingId);

  return {
    ok: true,
    code: 'LISTING_CREATED',
    message: `Listed "${deed.title}" on the secondary salon for $${askingUsd.toLocaleString('en-US')}.`,
    state: { ...state, assetEmpire: baseAe },
    data: listing,
  };
}

export function cancelAssetMarketplaceListing(
  state: GameState,
  params: { idempotencyKey: string; listingId: string; timestamp: number }
): AssetEmpireActionResult<AssetMarketplaceListing> {
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  const listing = baseAe.listings[params.listingId];
  if (!listing || listing.status !== 'ACTIVE') {
    return { ok: false, code: 'LISTING_NOT_ACTIVE', message: 'Listing is not active.', state };
  }
  const updated: AssetMarketplaceListing = { ...listing, status: 'WITHDRAWN' };
  baseAe.listings[listing.listingId] = updated;
  if (baseAe.deeds[listing.assetId]?.lifecycleStatus === 'LISTED') {
    baseAe.deeds[listing.assetId] = { ...baseAe.deeds[listing.assetId], lifecycleStatus: 'IN_SERVICE' };
  }
  if (params.idempotencyKey.trim()) {
    markAeIdempotency(baseAe, params.idempotencyKey.trim(), listing.listingId);
  }
  return {
    ok: true,
    code: 'LISTING_WITHDRAWN',
    message: `Withdrew listing ${listing.listingId}.`,
    state: { ...state, assetEmpire: baseAe },
    data: updated,
  };
}

export function registerAssetTitleInterest(
  state: GameState,
  params: {
    idempotencyKey: string;
    assetId: string;
    interestKind: AssetOwnershipInterestKind;
    interestPercent: number | null;
    encumbranceUsd?: number;
    counterpartyId?: string;
    timestamp: number;
  }
): AssetEmpireActionResult<AssetEmpireDeed> {
  const key = params.idempotencyKey.trim();
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (key && baseAe.processedIdempotencyKeys[key]) {
    return { ok: true, code: 'DUPLICATE_REPLAY', message: 'Title amendment already recorded.', state, data: baseAe.deeds[params.assetId] };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Active deed not found.', state };
  }

  const maxEnc = Math.max(0, Math.round((deed.appraisedMarketValueUsd ?? deed.bookValueUsd) * 0.8));
  const nextEncumbrance =
    params.encumbranceUsd !== undefined
      ? Math.max(0, Math.min(maxEnc, Math.round(params.encumbranceUsd)))
      : deed.encumbranceUsd;
  const pct =
    params.interestKind === 'LEASE' || params.interestKind === 'ENCUMBRANCE'
      ? null
      : Math.max(10, Math.min(100, Math.round(params.interestPercent ?? deed.ownershipTitle.interestPercent ?? 100)));
  const postedAt = Math.max(0, Math.floor(params.timestamp));

  const updated: AssetEmpireDeed = {
    ...deed,
    encumbranceUsd: nextEncumbrance,
    ownershipTitle: {
      ...deed.ownershipTitle,
      interestKind: params.interestKind,
      interestPercent: pct,
      counterpartyId: params.counterpartyId?.trim() || deed.ownershipTitle.counterpartyId,
      encumbranceReference: nextEncumbrance > 0 ? `enc:${deed.globalAssetId}` : undefined,
      effectiveFrom: new Date(postedAt).toISOString(),
      verificationStatus: 'VERIFIED',
    },
  };
  baseAe.deeds[deed.globalAssetId] = updated;
  if (key) markAeIdempotency(baseAe, key, deed.globalAssetId);

  return {
    ok: true,
    code: 'TITLE_UPDATED',
    message: `Recorded ${params.interestKind.replaceAll('_', ' ').toLowerCase()} registration on "${deed.title}".`,
    state: { ...state, assetEmpire: baseAe },
    data: updated,
  };
}

export function disposeAssetEmpireDeed(
  state: GameState,
  params: { idempotencyKey: string; assetId: string; timestamp: number }
): AssetEmpireActionResult<{ assetId: string; grossProceedsUsd: number; netProceedsUsd: number }> {
  const key = params.idempotencyKey.trim();
  if (!key) {
    return { ok: false, code: 'MISSING_IDEMPOTENCY_KEY', message: 'Disposal requires an idempotency key.', state };
  }
  const baseAe = cloneAssetEmpireState(state.assetEmpire ?? createInitialAssetEmpireState(params.timestamp));
  if (baseAe.processedIdempotencyKeys[key]) {
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Asset disposal already settled.',
      state,
      data: { assetId: params.assetId, grossProceedsUsd: 0, netProceedsUsd: 0 },
    };
  }
  const deed = baseAe.deeds[params.assetId];
  if (!deed || deed.lifecycleStatus === 'DISPOSED') {
    return { ok: false, code: 'DEED_NOT_FOUND', message: 'Active asset deed not found.', state };
  }

  const appraisal = computeDeterministicAppraisal(deed, state);
  const grossProceedsUsd = Math.max(1, Math.round(appraisal.appraisedMarketValueUsd * 0.96));
  const netProceedsUsd = grossProceedsUsd - deed.encumbranceUsd;
  if (netProceedsUsd <= 0) {
    return {
      ok: false,
      code: 'ENCUMBRANCE_EXCEEDS_PROCEEDS',
      message: 'Encumbrance exceeds realizable market proceeds; clear debt before disposal.',
      state,
    };
  }

  const amountBN = fromNumber(netProceedsUsd);
  const postedAt = Math.max(0, Math.floor(params.timestamp));
  let nextState = state;
  let sourceLedger = 'corporateRegistry';
  let sourceEntryId = key;

  if (deed.ownerScope === 'PERSONAL') {
    const personalCode = resolvePrimaryReceivingAccountCode(nextState.banking);
    if (!personalCode) {
      return { ok: false, code: 'PERSONAL_BANK_ACCOUNT_REQUIRED', message: 'Active personal bank account required for proceeds.', state };
    }
    const credit = postPersonalCredit(nextState.personalFinance, {
      idempotencyKey: `ae-disp:${key}`,
      sourceType: 'personal-asset-proceeds',
      sourceReference: deed.globalAssetId,
      amount: amountBN,
      postedAt,
      description: `Asset liquidation proceeds: ${deed.title}`,
      personalAccountCode: personalCode,
    });
    if (!credit.ok || !credit.transaction) {
      return { ok: false, code: 'PERSONAL_SETTLEMENT_FAILED', message: credit.message, state };
    }
    nextState = { ...nextState, personalFinance: credit.state };
    sourceLedger = 'personalFinance';
    sourceEntryId = credit.transaction.transactionId;
  } else {
    const compliance = checkParentEntityCompliance(nextState);
    if (!compliance.ok || !compliance.entity) {
      return { ok: false, code: 'COMPLIANCE_REQUIRED', message: compliance.message, state };
    }
    const costUsd = deed.acquisitionCostUsd;
    const accumDepUsd = Math.min(costUsd, deed.accumulatedDepreciationUsd);
    const bookUsd = Math.max(0, costUsd - accumDepUsd);
    const lines: JournalLine[] = [
      {
        accountCode: 'ASSET.CASH',
        description: `Disposal net cash proceeds — ${deed.title}`,
        currency: compliance.entity.functionalCurrency,
        debit: amountBN,
        credit: ZERO,
      },
      ...(accumDepUsd > 0
        ? [{
            accountCode: 'ASSET.ACCUMULATED_DEPRECIATION',
            description: `Clear accumulated depreciation — ${deed.title}`,
            currency: compliance.entity.functionalCurrency,
            debit: fromNumber(accumDepUsd),
            credit: ZERO,
          }]
        : []),
      {
        accountCode: resolveWingAssetAccountCode(deed.wing),
        description: `Derecognize asset historical cost — ${deed.title}`,
        currency: compliance.entity.functionalCurrency,
        debit: ZERO,
        credit: fromNumber(costUsd),
      },
    ];
    if (netProceedsUsd > bookUsd) {
      lines.push({
        accountCode: 'REVENUE.OPERATING',
        description: `Gain on asset disposal — ${deed.title}`,
        currency: compliance.entity.functionalCurrency,
        debit: ZERO,
        credit: fromNumber(netProceedsUsd - bookUsd),
      });
    } else if (netProceedsUsd < bookUsd) {
      lines.push({
        accountCode: 'EXPENSE.OPERATING',
        description: `Loss on asset disposal — ${deed.title}`,
        currency: compliance.entity.functionalCurrency,
        debit: fromNumber(bookUsd - netProceedsUsd),
        credit: ZERO,
      });
    }
    const txId = `ae-disp:${deed.globalAssetId}:${nextState.corporateRegistry.nextJournalSequence}`;
    const dispJournal = appendBalancedJournal(nextState.corporateRegistry, {
      id: `journal-${nextState.corporateRegistry.nextJournalSequence}`,
      transactionId: txId,
      postedAt,
      description: `Asset disposal — ${deed.title}`,
      entityId: compliance.entity.id,
      sourceType: 'adjustment',
      lines,
    });
    if (!dispJournal.ok) {
      return { ok: false, code: 'CORPORATE_JOURNAL_FAILED', message: dispJournal.message, state };
    }
    let updatedRegistry = dispJournal.registry;
    if (deed.linkedCapitalAssetId) {
      updatedRegistry = syncLinkedCapitalAssetFields(updatedRegistry, deed.linkedCapitalAssetId, {
        status: 'DISPOSED',
        availabilityPct: 0,
      });
    }
    nextState = {
      ...nextState,
      cash: add(nextState.cash, amountBN),
      corporateRegistry: updatedRegistry,
    };
    sourceEntryId = txId;
  }

  // Mark deed disposed + terminate open contracts & withdraw active listings
  baseAe.deeds[deed.globalAssetId] = {
    ...deed,
    lifecycleStatus: 'DISPOSED',
    appraisedMarketValueUsd: grossProceedsUsd,
    encumbranceUsd: 0,
  };
  for (const contract of Object.values(baseAe.contracts)) {
    if (contract.globalAssetId === deed.globalAssetId && contract.status === 'ACTIVE') {
      baseAe.contracts[contract.contractId] = { ...contract, status: 'TERMINATED' };
    }
  }
  for (const listing of Object.values(baseAe.listings)) {
    if (listing.assetId === deed.globalAssetId && listing.status === 'ACTIVE') {
      baseAe.listings[listing.listingId] = { ...listing, status: 'WITHDRAWN' };
    }
  }
  if (deed.linkedFixedAssetId && nextState.universalInventory?.fixedAssets?.[deed.linkedFixedAssetId]) {
    nextState = {
      ...nextState,
      universalInventory: {
        ...nextState.universalInventory,
        fixedAssets: {
          ...nextState.universalInventory.fixedAssets,
          [deed.linkedFixedAssetId]: {
            ...nextState.universalInventory.fixedAssets[deed.linkedFixedAssetId],
            operationalStatus: 'DECOMMISSIONED',
          },
        },
      },
    };
  }

  recordAeTransaction(baseAe, {
    transactionId: `ae-tx-${baseAe.nextSequence}`,
    assetId: deed.globalAssetId,
    kind: 'DISPOSAL',
    amount: String(netProceedsUsd),
    currency: 'USD',
    effectiveAt: new Date(postedAt).toISOString(),
    sourceLedger,
    sourceEntryId,
  });
  baseAe.nextSequence += 1;
  markAeIdempotency(baseAe, key, deed.globalAssetId);

  return {
    ok: true,
    code: 'ASSET_DISPOSED',
    message: `Liquidated "${deed.title}" for net proceeds of $${netProceedsUsd.toLocaleString('en-US')}.`,
    state: { ...nextState, assetEmpire: baseAe },
    data: { assetId: deed.globalAssetId, grossProceedsUsd, netProceedsUsd },
  };
}

function buildPortfolioSnapshot(
  ae: AssetEmpireDomainState,
  state: GameState,
  currentDay: number,
  nowMs: number
): AssetEmpirePortfolioSnapshotRecord {
  const emptyWingMap = (): Record<AssetClassWingId, number> => ({
    'real-estate': 0,
    'automotive-mobility': 0,
    'industrial-assets': 0,
    'maritime-aviation': 0,
    'infrastructure-energy': 0,
    'collectibles-intangible': 0,
  });
  const byCategoryPersonalUsd = emptyWingMap();
  const byCategoryCorporateUsd = emptyWingMap();
  let personalTotalValueUsd = 0;
  let personalNetEquityUsd = 0;
  let corporateTotalValueUsd = 0;
  let corporateNetEquityUsd = 0;

  for (const deed of Object.values(ae.deeds)) {
    if (deed.lifecycleStatus === 'DISPOSED') continue;
    if (deed.ownershipTitle.interestKind === 'LEASE' || deed.ownershipTitle.interestKind === 'ENCUMBRANCE') continue;
    const marketVal = deed.appraisedMarketValueUsd ?? computeDeterministicAppraisal(deed, state).appraisedMarketValueUsd;
    const netEq = marketVal - deed.encumbranceUsd;
    if (deed.ownerScope === 'PERSONAL') {
      personalTotalValueUsd += marketVal;
      personalNetEquityUsd += netEq;
      byCategoryPersonalUsd[deed.wing] += Math.max(0, netEq);
    } else {
      corporateTotalValueUsd += marketVal;
      corporateNetEquityUsd += netEq;
      byCategoryCorporateUsd[deed.wing] += Math.max(0, netEq);
    }
  }

  let personalContractIncomeUsd = 0;
  let corporateContractIncomeUsd = 0;
  for (const contract of Object.values(ae.contracts)) {
    if (contract.status !== 'ACTIVE') continue;
    if (contract.ownerScope === 'PERSONAL') {
      personalContractIncomeUsd += contract.amountPerPeriodUsd;
    } else {
      corporateContractIncomeUsd += contract.amountPerPeriodUsd;
    }
  }

  return {
    snapshotId: `ae-snap-d${currentDay}`,
    capturedDay: currentDay,
    capturedAt: Math.floor(nowMs),
    personalTotalValueUsd,
    personalNetEquityUsd,
    personalContractIncomeUsd,
    corporateTotalValueUsd,
    corporateNetEquityUsd,
    corporateContractIncomeUsd,
    byCategoryPersonalUsd,
    byCategoryCorporateUsd,
  };
}

/**
 * Advances daily Asset Empire lifecycle deterministically on world-day transitions:
 * - Depreciates held depreciable deeds (whole USD)
 * - Settles pro-rata daily contractual lease/rental/royalty income into isolated ledgers
 * - Updates historical valuation snapshots for Portfolio Growth % & Rank Movement
 */
export function advanceAssetEmpireTick(
  state: GameState,
  prevWorldElapsedSec: number,
  nextWorldElapsedSec: number
): GameState {
  const baseAe = state.assetEmpire;
  if (!baseAe || Object.keys(baseAe.deeds).length === 0) {
    return state;
  }

  const prevDay = Math.max(1, Math.floor(Math.max(0, prevWorldElapsedSec) / DAY_SECONDS) + 1);
  const currentDay = Math.max(1, Math.floor(Math.max(0, nextWorldElapsedSec) / DAY_SECONDS) + 1);
  if (currentDay <= prevDay && currentDay <= baseAe.lastProcessedDay) {
    return state;
  }

  const effectiveDay = Math.max(currentDay, prevDay);
  const postedAt = Math.floor(
    (state.worldTime?.epochTimestamp ?? Date.now()) + Math.max(0, nextWorldElapsedSec) * 1000
  );
  const ae = cloneAssetEmpireState(baseAe);
  let nextState = state;
  let mutated = false;

  // 1. Depreciate & wear active deeds across elapsed days
  for (const deed of Object.values(ae.deeds)) {
    if (deed.lifecycleStatus === 'DISPOSED') continue;
    const daysElapsed = Math.max(0, effectiveDay - deed.lastDepreciatedDay);
    if (daysElapsed <= 0) continue;
    mutated = true;

    let nextAccum = deed.accumulatedDepreciationUsd;
    let nextBook = deed.bookValueUsd;
    if (deed.usefulLifeDays !== null && deed.usefulLifeDays > 0 && deed.bookValueUsd > 0) {
      const dailyDep = Math.max(1, Math.floor(deed.acquisitionCostUsd / deed.usefulLifeDays));
      const depTotal = Math.min(deed.bookValueUsd, dailyDep * daysElapsed);
      nextAccum += depTotal;
      nextBook = Math.max(0, deed.acquisitionCostUsd - nextAccum);
    }

    const wearLoss = Math.min(deed.conditionPct - 15, daysElapsed * 0.2);
    const nextCondition = Math.max(15, Number((deed.conditionPct - Math.max(0, wearLoss)).toFixed(1)));
    const nextDeed: AssetEmpireDeed = {
      ...deed,
      accumulatedDepreciationUsd: nextAccum,
      bookValueUsd: nextBook,
      conditionPct: nextCondition,
      lastDepreciatedDay: effectiveDay,
    };
    const appraisal = computeDeterministicAppraisal(nextDeed, nextState);
    nextDeed.appraisedMarketValueUsd = appraisal.appraisedMarketValueUsd;
    nextDeed.replacementCostUsd = appraisal.replacementCostUsd;
    nextDeed.lastAppraisedAt = postedAt;
    ae.deeds[deed.globalAssetId] = nextDeed;

    if (deed.linkedCapitalAssetId) {
      nextState = {
        ...nextState,
        corporateRegistry: syncLinkedCapitalAssetFields(
          nextState.corporateRegistry,
          deed.linkedCapitalAssetId,
          {
            accumulatedDepreciation: fromNumber(nextAccum),
            fairMarketValue: fromNumber(appraisal.appraisedMarketValueUsd),
            replacementCost: fromNumber(appraisal.replacementCostUsd),
            conditionPct: Math.round(nextCondition),
          }
        ),
      };
    }
  }

  // 2. Settle active income contracts via whole-USD ledgers (Personal vs Corporate strictly isolated)
  const personalBankCode = resolvePrimaryReceivingAccountCode(nextState.banking);
  const corpCompliance = checkParentEntityCompliance(nextState);
  const corpOwnerReady = hasPlayerCompanyOwnership(nextState) && corpCompliance.ok && corpCompliance.entity;

  for (const contract of Object.values(ae.contracts)) {
    if (contract.status !== 'ACTIVE') continue;
    const deed = ae.deeds[contract.globalAssetId];
    if (!deed || deed.lifecycleStatus === 'DISPOSED' || deed.lifecycleStatus === 'LISTED') continue;
    const daysDue = Math.max(0, effectiveDay - contract.lastSettledDay);
    if (daysDue <= 0) continue;

    // Require minimum operational condition (>20%) to generate contract income
    if (deed.conditionPct <= 20) continue;

    const dailyUsd = Math.max(1, Math.floor(contract.amountPerPeriodUsd / 30));
    const payoutUsd = dailyUsd * daysDue;
    if (payoutUsd <= 0) continue;
    const payoutBN = fromNumber(payoutUsd);
    const settleKey = `ae-rent:${contract.contractId}:d${effectiveDay}`;

    if (contract.ownerScope === 'PERSONAL') {
      if (!personalBankCode) continue;
      const credit = postPersonalCredit(nextState.personalFinance, {
        idempotencyKey: settleKey,
        sourceType: 'personal-asset-income',
        sourceReference: contract.contractId,
        amount: payoutBN,
        postedAt,
        description: `Asset ${contract.kind.toLowerCase()} income: ${deed.title} (${daysDue}d)`,
        personalAccountCode: personalCodeOrFail(personalBankCode),
      });
      if (credit.ok && !credit.duplicate && credit.transaction) {
        nextState = { ...nextState, personalFinance: credit.state };
        ae.contracts[contract.contractId] = {
          ...contract,
          lastSettledDay: effectiveDay,
          totalSettledUsd: contract.totalSettledUsd + payoutUsd,
        };
        recordAeTransaction(ae, {
          transactionId: `ae-tx-${ae.nextSequence}`,
          assetId: deed.globalAssetId,
          kind: 'INCOME',
          amount: String(payoutUsd),
          currency: 'USD',
          effectiveAt: new Date(postedAt).toISOString(),
          sourceLedger: 'personalFinance',
          sourceEntryId: credit.transaction.transactionId,
        });
        ae.nextSequence += 1;
        mutated = true;
      }
    } else if (corpOwnerReady && corpCompliance.entity) {
      const txId = `${settleKey}:${nextState.corporateRegistry.nextJournalSequence}`;
      const journal = postSimpleJournal(nextState.corporateRegistry, {
        transactionId: txId,
        entityId: corpCompliance.entity.id,
        description: `Asset ${contract.kind.toLowerCase()} income — ${deed.title} (${daysDue}d)`,
        postedAt,
        sourceType: 'manual_income',
        debitAccount: 'ASSET.CASH',
        creditAccount: 'REVENUE.OPERATING',
        amount: payoutBN,
        currency: corpCompliance.entity.functionalCurrency,
      });
      if (journal.ok) {
        nextState = {
          ...nextState,
          cash: add(nextState.cash, payoutBN),
          lifetimeEarned: add(nextState.lifetimeEarned, payoutBN),
          runEarned: add(nextState.runEarned, payoutBN),
          corporateRegistry: journal.registry,
        };
        ae.contracts[contract.contractId] = {
          ...contract,
          lastSettledDay: effectiveDay,
          totalSettledUsd: contract.totalSettledUsd + payoutUsd,
        };
        recordAeTransaction(ae, {
          transactionId: `ae-tx-${ae.nextSequence}`,
          assetId: deed.globalAssetId,
          kind: 'INCOME',
          amount: String(payoutUsd),
          currency: 'USD',
          effectiveAt: new Date(postedAt).toISOString(),
          sourceLedger: 'corporateRegistry',
          sourceEntryId: txId,
        });
        ae.nextSequence += 1;
        mutated = true;
      }
    }
  }

  // 3. Record verified portfolio snapshot when world day advances
  if (effectiveDay > ae.lastProcessedDay) {
    ae.lastProcessedDay = effectiveDay;
    const snap = buildPortfolioSnapshot(ae, nextState, effectiveDay, postedAt);
    const existingIdx = ae.snapshots.findIndex((s) => s.capturedDay === effectiveDay);
    if (existingIdx >= 0) {
      ae.snapshots[existingIdx] = snap;
    } else {
      ae.snapshots.push(snap);
      if (ae.snapshots.length > MAX_AE_SNAPSHOTS) {
        ae.snapshots = ae.snapshots.slice(-MAX_AE_SNAPSHOTS);
      }
    }
    mutated = true;
  }

  return mutated ? { ...nextState, assetEmpire: ae } : nextState;
}

function personalCodeOrFail(code: string): string {
  return code;
}

export function serializeAssetEmpireState(ae?: AssetEmpireDomainState): AssetEmpireDomainState | undefined {
  if (!ae) return undefined;
  return cloneAssetEmpireState(ae);
}

export function deserializeAssetEmpireState(raw: unknown, now = Date.now()): AssetEmpireDomainState | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'object') return createInitialAssetEmpireState(now);
  const obj = raw as Record<string, unknown>;
  const base = createInitialAssetEmpireState(now);

  const deeds: Record<string, AssetEmpireDeed> = {};
  if (obj.deeds && typeof obj.deeds === 'object') {
    for (const [k, rawDeed] of Object.entries(obj.deeds as Record<string, unknown>)) {
      if (!rawDeed || typeof rawDeed !== 'object') continue;
      const d = rawDeed as Record<string, unknown>;
      if (typeof d.globalAssetId !== 'string' || typeof d.title !== 'string') continue;
      const ownerScope = d.ownerScope === 'PERSONAL' ? 'PERSONAL' : 'CORPORATE_ENTITY';
      const titleObj = (d.ownershipTitle && typeof d.ownershipTitle === 'object' ? d.ownershipTitle : {}) as Record<string, unknown>;
      deeds[k] = {
        globalAssetId: d.globalAssetId,
        catalogId: typeof d.catalogId === 'string' ? d.catalogId : null,
        title: d.title,
        wing: (typeof d.wing === 'string' ? d.wing : 'industrial-assets') as AssetClassWingId,
        ownerScope,
        ownerId: typeof d.ownerId === 'string' ? d.ownerId : ownerScope === 'PERSONAL' ? 'player:personal' : 'player-parent-entity',
        ownerLabel: typeof d.ownerLabel === 'string' ? d.ownerLabel : 'Verified Owner',
        currency: 'USD',
        sourceSystem: (typeof d.sourceSystem === 'string' ? d.sourceSystem : 'ASSET_EMPIRE_BACKEND') as AssetEmpireDeed['sourceSystem'],
        ...(typeof d.linkedCapitalAssetId === 'string' ? { linkedCapitalAssetId: d.linkedCapitalAssetId } : {}),
        ...(typeof d.linkedFixedAssetId === 'string' ? { linkedFixedAssetId: d.linkedFixedAssetId } : {}),
        sourceTransactionId: typeof d.sourceTransactionId === 'string' ? d.sourceTransactionId : d.globalAssetId,
        acquisitionCostUsd: Math.max(1, Math.round(Number(d.acquisitionCostUsd) || 1)),
        accumulatedDepreciationUsd: Math.max(0, Math.round(Number(d.accumulatedDepreciationUsd) || 0)),
        bookValueUsd: Math.max(0, Math.round(Number(d.bookValueUsd) || 0)),
        replacementCostUsd: Math.max(1, Math.round(Number(d.replacementCostUsd) || 1)),
        appraisedMarketValueUsd: Number.isFinite(Number(d.appraisedMarketValueUsd))
          ? Math.max(1, Math.round(Number(d.appraisedMarketValueUsd)))
          : null,
        valuationConfidence: (typeof d.valuationConfidence === 'string' ? d.valuationConfidence : 'INDEPENDENTLY_APPRAISED') as AssetEmpireDeed['valuationConfidence'],
        lastAppraisedAt: Number.isFinite(Number(d.lastAppraisedAt)) ? Number(d.lastAppraisedAt) : null,
        usefulLifeDays: Number.isFinite(Number(d.usefulLifeDays)) && Number(d.usefulLifeDays) > 0 ? Math.floor(Number(d.usefulLifeDays)) : null,
        lastDepreciatedDay: Math.max(1, Math.floor(Number(d.lastDepreciatedDay) || 1)),
        conditionPct: Math.max(0, Math.min(100, Number.isFinite(Number(d.conditionPct)) ? Number(d.conditionPct) : 100)),
        lifecycleStatus: ['IN_SERVICE', 'MAINTENANCE', 'LISTED', 'DISPOSED'].includes(String(d.lifecycleStatus))
          ? (d.lifecycleStatus as AssetEmpireDeed['lifecycleStatus'])
          : 'IN_SERVICE',
        acquiredAt: Number.isFinite(Number(d.acquiredAt)) ? Number(d.acquiredAt) : now,
        maintenanceCostUsd: Math.max(50, Math.round(Number(d.maintenanceCostUsd) || 150)),
        defaultMonthlyContractUsd: Math.max(15, Math.round(Number(d.defaultMonthlyContractUsd) || 50)),
        defaultContractKind: (typeof d.defaultContractKind === 'string' ? d.defaultContractKind : 'OPERATING') as AssetContractKind,
        counterpartyName: typeof d.counterpartyName === 'string' ? d.counterpartyName : 'Counterparty',
        encumbranceUsd: Math.max(0, Math.round(Number(d.encumbranceUsd) || 0)),
        ownershipTitle: {
          titleId: typeof titleObj.titleId === 'string' ? titleObj.titleId : `title:${d.globalAssetId}`,
          assetId: d.globalAssetId,
          registeredOwnerId: typeof titleObj.registeredOwnerId === 'string' ? titleObj.registeredOwnerId : 'player',
          registeredOwnerType: titleObj.registeredOwnerType === 'PERSON' ? 'PERSON' : 'LEGAL_ENTITY',
          interestKind: (typeof titleObj.interestKind === 'string' ? titleObj.interestKind : 'FULL_OWNERSHIP') as AssetOwnershipInterestKind,
          interestPercent: titleObj.interestPercent === null ? null : Math.max(1, Math.min(100, Math.round(Number(titleObj.interestPercent) || 100))),
          effectiveFrom: typeof titleObj.effectiveFrom === 'string' ? titleObj.effectiveFrom : new Date(now).toISOString(),
          effectiveTo: typeof titleObj.effectiveTo === 'string' ? titleObj.effectiveTo : null,
          evidenceReference: typeof titleObj.evidenceReference === 'string' ? titleObj.evidenceReference : d.globalAssetId,
          verificationStatus: 'VERIFIED',
          ...(typeof titleObj.counterpartyId === 'string' ? { counterpartyId: titleObj.counterpartyId } : {}),
          ...(typeof titleObj.encumbranceReference === 'string' ? { encumbranceReference: titleObj.encumbranceReference } : {}),
        },
      };
    }
  }

  const contracts: Record<string, AssetEmpireContractRecord> = {};
  if (obj.contracts && typeof obj.contracts === 'object') {
    for (const [k, rawCtr] of Object.entries(obj.contracts as Record<string, unknown>)) {
      if (!rawCtr || typeof rawCtr !== 'object') continue;
      const c = rawCtr as Record<string, unknown>;
      if (typeof c.contractId !== 'string' || typeof c.globalAssetId !== 'string') continue;
      contracts[k] = {
        contractId: c.contractId,
        globalAssetId: c.globalAssetId,
        ownerScope: c.ownerScope === 'PERSONAL' ? 'PERSONAL' : 'CORPORATE_ENTITY',
        ownerId: typeof c.ownerId === 'string' ? c.ownerId : 'player',
        kind: (typeof c.kind === 'string' ? c.kind : 'OPERATING') as AssetContractKind,
        counterpartyId: typeof c.counterpartyId === 'string' ? c.counterpartyId : 'cp',
        counterpartyName: typeof c.counterpartyName === 'string' ? c.counterpartyName : 'Counterparty',
        currency: 'USD',
        amountPerPeriodUsd: Math.max(1, Math.round(Number(c.amountPerPeriodUsd) || 1)),
        period: 'MONTH',
        startsAt: Number.isFinite(Number(c.startsAt)) ? Number(c.startsAt) : now,
        lastSettledDay: Math.max(1, Math.floor(Number(c.lastSettledDay) || 1)),
        totalSettledUsd: Math.max(0, Math.round(Number(c.totalSettledUsd) || 0)),
        status: c.status === 'TERMINATED' ? 'TERMINATED' : 'ACTIVE',
        sourceReference: typeof c.sourceReference === 'string' ? c.sourceReference : c.globalAssetId,
      };
    }
  }

  const listings: Record<string, AssetMarketplaceListing> = {};
  if (obj.listings && typeof obj.listings === 'object') {
    for (const [k, rawLst] of Object.entries(obj.listings as Record<string, unknown>)) {
      if (!rawLst || typeof rawLst !== 'object') continue;
      const l = rawLst as Record<string, unknown>;
      if (typeof l.listingId !== 'string' || typeof l.assetId !== 'string') continue;
      listings[k] = {
        listingId: l.listingId,
        assetId: l.assetId,
        sellerId: typeof l.sellerId === 'string' ? l.sellerId : 'player',
        askingAmount: typeof l.askingAmount === 'string' ? l.askingAmount : String(Math.max(1, Math.round(Number(l.askingAmount) || 1))),
        currency: 'USD',
        listedAt: typeof l.listedAt === 'string' ? l.listedAt : new Date(now).toISOString(),
        status: ['DRAFT', 'ACTIVE', 'UNDER_OFFER', 'SOLD', 'WITHDRAWN'].includes(String(l.status))
          ? (l.status as AssetMarketplaceListing['status'])
          : 'ACTIVE',
        evidenceReference: typeof l.evidenceReference === 'string' ? l.evidenceReference : l.assetId,
      };
    }
  }

  const transactions = Array.isArray(obj.transactions)
    ? (obj.transactions as AssetEmpireTransaction[]).slice(0, MAX_AE_TRANSACTIONS)
    : [];
  const snapshots = Array.isArray(obj.snapshots)
    ? (obj.snapshots as AssetEmpirePortfolioSnapshotRecord[]).slice(-MAX_AE_SNAPSHOTS)
    : [];
  const processedIdempotencyKeys =
    obj.processedIdempotencyKeys && typeof obj.processedIdempotencyKeys === 'object'
      ? Object.fromEntries(
          Object.entries(obj.processedIdempotencyKeys as Record<string, unknown>).filter(
            (pair): pair is [string, string] => typeof pair[1] === 'string'
          )
        )
      : {};

  return {
    version: Number(obj.version) || base.version,
    nextSequence: Math.max(1, Math.floor(Number(obj.nextSequence) || 1)),
    deeds,
    contracts,
    listings,
    transactions,
    snapshots,
    lastProcessedDay: Math.max(1, Math.floor(Number(obj.lastProcessedDay) || base.lastProcessedDay)),
    processedIdempotencyKeys,
  };
}
