/**
 * BEYOND VIGINTILLION — INVENTORY FINANCIAL SETTLEMENT BRIDGE
 *
 * Enforces canonical whole-USD settlement (`USD 1.00 = 1 whole ledger unit`)
 * whenever a player procures physical stock or capitalizes a fixed asset via the
 * Universal Inventory & Resource Management UI.
 *
 * Never creates free money or free inventory; personal savings and corporate
 * cash remain strictly separated.
 */

import { fromNumber, gte, subFloorZero } from '../bigNum';
import { checkParentEntityCompliance } from '../causal/compliance';
import { getPersonalAccountAvailableBalance, postPersonalDebit } from '../finance/core';
import { resolvePrimaryReceivingAccountCode } from '../finance/banking';
import { postCapitalInvestmentJournal, postSimpleJournal } from '../regulatory/accounting';
import type { GameState } from '../types';
import { convertUnitQuantity, getUniversalItemDef } from './catalogue';
import {
  createInitialUniversalInventoryState,
  receiveAuthorizedStock,
  registerFixedAsset,
} from './inventoryEngine';
import type { FixedAssetRecord, InventoryLot, UnitOfMeasure } from './types';

function resolveCorporateAssetClassForItem(itemId: string): string {
  switch (itemId) {
    case 'delivery_van':
      return 'automotive_mobility:delivery_van';
    case 'commercial_kitchen_oven':
      return 'industrial_assets:commercial_kitchen_oven';
    case 'industrial_lathe':
      return 'industrial_assets:industrial_lathe';
    case 'tower_crane':
      return 'industrial_assets:tower_crane';
    case 'refrigerated_cold_unit':
      return 'industrial_assets:refrigerated_cold_unit';
    default:
      return `industrial_assets:${itemId}`;
  }
}

export type InventoryFundingSource = 'CORPORATE' | 'PERSONAL';

export interface InventorySettlementResult<T = Record<string, unknown>> {
  ok: boolean;
  code: string;
  message: string;
  state: GameState;
  data?: T;
}

export function procureInventoryStockWithSettlement(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    quantity: number;
    unit?: UnitOfMeasure;
    fundingSource: InventoryFundingSource;
    timestamp: number;
    notes?: string;
  }
): InventorySettlementResult<InventoryLot> {
  const personalAccountCode = params.fundingSource === 'PERSONAL'
    ? resolvePrimaryReceivingAccountCode(state.banking)
    : null;
  if (params.fundingSource === 'PERSONAL' && !personalAccountCode) {
    return {
      ok: false,
      code: 'PERSONAL_BANK_ACCOUNT_REQUIRED',
      message: 'Open an active personal bank account before using personal savings for inventory procurement or capitalization.',
      state,
    };
  }

  const def = getUniversalItemDef(params.itemId);
  if (!def) {
    return {
      ok: false,
      code: 'UNKNOWN_ITEM',
      message: `Unknown catalogue item '${params.itemId}'.`,
      state,
    };
  }
  if (def.assetClass === 'FIXED_ASSET') {
    return {
      ok: false,
      code: 'FIXED_ASSET_MUST_BE_CAPITALIZED',
      message: `Fixed asset '${def.name}' must be capitalized via the Fixed Assets workflow.`,
      state,
    };
  }

  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const location = inv.locations[params.locationId];
  if (!location || !location.active) {
    return {
      ok: false,
      code: 'INVALID_LOCATION',
      message: `Storage location '${params.locationId}' does not exist or is inactive.`,
      state,
    };
  }

  const conv = convertUnitQuantity(params.quantity, params.unit ?? def.baseUnit, def.baseUnit);
  if (!conv.ok || conv.quantity <= 0) {
    return {
      ok: false,
      code: 'INVALID_QUANTITY_OR_UNIT',
      message: conv.ok ? 'Procurement quantity must be positive.' : conv.reason,
      state,
    };
  }

  const qty = conv.quantity;
  const totalCostUsd = Math.max(1, Math.round(qty * def.referenceUnitCostUsd));
  const amountBN = fromNumber(totalCostUsd);
  const postedAt = Math.max(0, Math.floor(params.timestamp));

  // First simulate physical receipt to verify capacity/idempotency BEFORE touching cash
  const receipt = receiveAuthorizedStock(inv, {
    idempotencyKey: params.idempotencyKey,
    correlationId: params.correlationId,
    actorId: params.actorId,
    itemId: def.itemId,
    locationId: location.locationId,
    quantity: qty,
    unit: def.baseUnit,
    unitCostUsd: def.referenceUnitCostUsd,
    originType: 'PROCUREMENT',
    originReference: `${params.fundingSource}_PO:${params.idempotencyKey}`,
    timestamp: postedAt,
    causalOrigin: 'inventory_procurement_ui',
  });

  if (!receipt.ok) {
    return {
      ok: false,
      code: receipt.code,
      message: receipt.message,
      state,
    };
  }
  if (receipt.duplicate) {
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Procurement already settled.',
      state,
      data: receipt.data,
    };
  }

  if (params.fundingSource === 'PERSONAL') {
    const personalBal = getPersonalAccountAvailableBalance(state.personalFinance, personalAccountCode!);
    if (!gte(personalBal, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_PERSONAL_FUNDS',
        message: `Insufficient personal savings ($${totalCostUsd.toLocaleString('en-US')} required).`,
        state,
      };
    }
    const debit = postPersonalDebit(state.personalFinance, {
      idempotencyKey: `inv-procure:${params.idempotencyKey}`,
      sourceType: 'shop-purchase',
      sourceReference: params.idempotencyKey,
      amount: amountBN,
      postedAt,
      description: `Inventory procurement: ${qty} ${def.baseUnit} ${def.name}`,
      personalAccountCode: personalAccountCode!,
      counterAccountCode: 'EXPENSE.PERSONAL_SHOP_PURCHASES',
    });
    if (!debit.ok) {
      return {
        ok: false,
        code: 'PERSONAL_SETTLEMENT_FAILED',
        message: debit.message,
        state,
      };
    }
    return {
      ok: true,
      code: 'STOCK_PROCURED',
      message: `Procured ${qty} ${def.baseUnit} of ${def.name} into ${location.label} ($${totalCostUsd.toLocaleString('en-US')} personal savings).`,
      state: {
        ...state,
        personalFinance: debit.state,
        universalInventory: receipt.state,
      },
      data: receipt.data,
    };
  }

  // Corporate cash settlement
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) {
    return {
      ok: false,
      code: 'COMPLIANCE_REQUIRED',
      message: compliance.message,
      state,
    };
  }
  if (!gte(state.cash, amountBN)) {
    return {
      ok: false,
      code: 'INSUFFICIENT_CORPORATE_CASH',
      message: `Insufficient corporate cash ($${totalCostUsd.toLocaleString('en-US')} required).`,
      state,
    };
  }
  const entity =
    state.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity') ??
    state.corporateRegistry.entities[0];
  if (!entity) {
    return {
      ok: false,
      code: 'NO_CORPORATE_ENTITY',
      message: 'Parent legal entity not found.',
      state,
    };
  }
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: `inv-procure:${params.idempotencyKey}:${state.corporateRegistry.nextJournalSequence}`,
    entityId: entity.id,
    description: `Universal inventory procurement — ${qty} ${def.baseUnit} ${def.name}`,
    postedAt,
    sourceType: 'procurement',
    debitAccount: 'ASSET.INVENTORY',
    creditAccount: 'ASSET.CASH',
    amount: amountBN,
    currency: entity.functionalCurrency,
  });
  if (!journal.ok) {
    return {
      ok: false,
      code: 'CORPORATE_JOURNAL_FAILED',
      message: journal.message,
      state,
    };
  }

  return {
    ok: true,
    code: 'STOCK_PROCURED',
    message: `Procured ${qty} ${def.baseUnit} of ${def.name} into ${location.label} ($${totalCostUsd.toLocaleString('en-US')} corporate cash).`,
    state: {
      ...state,
      cash: subFloorZero(state.cash, amountBN),
      corporateRegistry: journal.registry,
      universalInventory: receipt.state,
    },
    data: receipt.data,
  };
}

export function capitalizeFixedAssetWithSettlement(
  state: GameState,
  params: {
    idempotencyKey: string;
    correlationId: string;
    actorId: string;
    itemId: string;
    locationId: string;
    fundingSource: InventoryFundingSource;
    serialNumber?: string;
    timestamp: number;
  }
): InventorySettlementResult<FixedAssetRecord> {
  const personalAccountCode = params.fundingSource === 'PERSONAL'
    ? resolvePrimaryReceivingAccountCode(state.banking)
    : null;
  if (params.fundingSource === 'PERSONAL' && !personalAccountCode) {
    return {
      ok: false,
      code: 'PERSONAL_BANK_ACCOUNT_REQUIRED',
      message: 'Open an active personal bank account before using personal savings for inventory procurement or capitalization.',
      state,
    };
  }
  const def = getUniversalItemDef(params.itemId);
  if (!def || def.assetClass !== 'FIXED_ASSET') {
    return {
      ok: false,
      code: 'NOT_A_FIXED_ASSET',
      message: `Item '${params.itemId}' is not classified as a Fixed Asset.`,
      state,
    };
  }

  const inv = state.universalInventory ?? createInitialUniversalInventoryState(params.timestamp);
  const location = inv.locations[params.locationId];
  if (!location || !location.active) {
    return {
      ok: false,
      code: 'INVALID_LOCATION',
      message: `Storage location '${params.locationId}' does not exist or is inactive.`,
      state,
    };
  }

  const costUsd = Math.max(1, Math.round(def.referenceUnitCostUsd));
  const amountBN = fromNumber(costUsd);
  const postedAt = Math.max(0, Math.floor(params.timestamp));

  const cap = registerFixedAsset(inv, {
    idempotencyKey: params.idempotencyKey,
    correlationId: params.correlationId,
    actorId: params.actorId,
    itemId: def.itemId,
    locationId: location.locationId,
    ownerId: location.ownerId,
    ownerType: location.ownerType,
    acquisitionCostUsd: costUsd,
    serialNumber: params.serialNumber,
    timestamp: postedAt,
  });

  if (!cap.ok) {
    return {
      ok: false,
      code: cap.code,
      message: cap.message,
      state,
    };
  }
  if (cap.duplicate) {
    return {
      ok: true,
      code: 'DUPLICATE_REPLAY',
      message: 'Fixed asset capitalization already settled.',
      state,
      data: cap.data,
    };
  }

  if (params.fundingSource === 'PERSONAL') {
    const personalBal = getPersonalAccountAvailableBalance(state.personalFinance, personalAccountCode!);
    if (!gte(personalBal, amountBN)) {
      return {
        ok: false,
        code: 'INSUFFICIENT_PERSONAL_FUNDS',
        message: `Insufficient personal savings ($${costUsd.toLocaleString('en-US')} required).`,
        state,
      };
    }
    const debit = postPersonalDebit(state.personalFinance, {
      idempotencyKey: `inv-cap:${params.idempotencyKey}`,
      sourceType: 'personal-asset-purchase',
      sourceReference: params.idempotencyKey,
      amount: amountBN,
      postedAt,
      description: `Fixed asset capitalization: ${def.name}`,
      personalAccountCode: personalAccountCode!,
      counterAccountCode: 'ASSET.PERSONAL_FIXED_ASSETS',
    });
    if (!debit.ok) {
      return {
        ok: false,
        code: 'PERSONAL_SETTLEMENT_FAILED',
        message: debit.message,
        state,
      };
    }
    return {
      ok: true,
      code: 'FIXED_ASSET_CAPITALIZED',
      message: `Capitalized ${def.name} at ${location.label} ($${costUsd.toLocaleString('en-US')} personal savings).`,
      state: {
        ...state,
        personalFinance: debit.state,
        universalInventory: cap.state,
      },
      data: cap.data,
    };
  }

  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) {
    return {
      ok: false,
      code: 'COMPLIANCE_REQUIRED',
      message: compliance.message,
      state,
    };
  }
  if (!gte(state.cash, amountBN)) {
    return {
      ok: false,
      code: 'INSUFFICIENT_CORPORATE_CASH',
      message: `Insufficient corporate cash ($${costUsd.toLocaleString('en-US')} required).`,
      state,
    };
  }
  const entity =
    state.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity') ??
    state.corporateRegistry.entities[0];
  if (!entity) {
    return {
      ok: false,
      code: 'NO_CORPORATE_ENTITY',
      message: 'Parent legal entity not found.',
      state,
    };
  }
  const txAssetRef = cap.data?.assetId ?? params.itemId;
  const journal = postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId: `inv-cap:${txAssetRef}:${state.corporateRegistry.nextJournalSequence}`,
    entityId: entity.id,
    description: `Fixed asset capitalization — ${def.name}`,
    postedAt,
    currency: entity.functionalCurrency,
    amount: amountBN,
    investmentType: 'REPLACEMENT',
    costCategory: 'EQUIPMENT',
    assetClass: resolveCorporateAssetClassForItem(def.itemId),
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.EQUIPMENT',
  });
  if (!journal.ok) {
    return {
      ok: false,
      code: 'CORPORATE_JOURNAL_FAILED',
      message: journal.message,
      state,
    };
  }

  return {
    ok: true,
    code: 'FIXED_ASSET_CAPITALIZED',
    message: `Capitalized ${def.name} at ${location.label} ($${costUsd.toLocaleString('en-US')} corporate cash).`,
    state: {
      ...state,
      cash: subFloorZero(state.cash, amountBN),
      corporateRegistry: journal.registry,
      universalInventory: cap.state,
    },
    data: cap.data,
  };
}
