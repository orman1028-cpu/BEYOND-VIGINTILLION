import type { GameState } from '../engine/types';
import { calculateAssetBookValue, type AssetLifecycleRecord } from '../engine/capitalInvestment';
import type { FixedAssetRecord, InventoryLedgerEntry } from '../engine/inventory/types';

export interface CorporateAssetRegisterRow {
  source: 'CORPORATE_CAPITAL_REGISTER';
  asset: AssetLifecycleRecord;
  ownerLabel: string;
}

export interface InventoryAssetRegisterRow {
  source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS';
  asset: FixedAssetRecord;
  ownerLabel: string;
}

export interface AssetEmpireSourceSnapshot {
  /** Corporate lifecycle register rows. Never merged with universal inventory rows. */
  corporateAssets: readonly CorporateAssetRegisterRow[];
  /** Physical fixed-asset register rows. Never merged with corporate lifecycle rows. */
  inventoryAssets: readonly InventoryAssetRegisterRow[];
  /** Only corporate journal entries explicitly referenced by a capital asset. */
  corporateAssetJournalEntries: readonly GameState['corporateRegistry']['journalEntries'][number][];
  /** Physical ledger events that explicitly represent fixed-asset capitalization/depreciation. */
  inventoryFixedAssetEvents: readonly InventoryLedgerEntry[];
}

export function getAssetEmpireSourceSnapshot(state: GameState): AssetEmpireSourceSnapshot {
  const legalEntities = new Map(
    (state.corporateRegistry?.entities ?? []).map((entity) => [entity.id, entity.legalName])
  );
  const corporateAssets = (state.corporateRegistry?.capitalAssets ?? []).map((asset) => ({
    source: 'CORPORATE_CAPITAL_REGISTER' as const,
    asset,
    ownerLabel: legalEntities.get(asset.ownerEntityId) ?? asset.ownerEntityId,
  }));

  const inventory = state.universalInventory;
  const inventoryAssets = Object.values(inventory?.fixedAssets ?? {}).map((asset) => ({
    source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS' as const,
    asset,
    ownerLabel: asset.ownerType + ' · ' + asset.ownerId,
  }));

  const linkedTransactionIds = new Set(
    corporateAssets
      .map((row) => row.asset.sourceTransactionId)
      .filter((id): id is string => Boolean(id))
  );
  const corporateAssetJournalEntries = (state.corporateRegistry?.journalEntries ?? [])
    .filter((entry) => linkedTransactionIds.has(entry.transactionId));

  const inventoryFixedAssetEvents = (inventory?.ledger ?? []).filter(
    (entry) =>
      entry.movementType === 'FIXED_ASSET_CAPITALIZE' ||
      entry.movementType === 'FIXED_ASSET_DEPRECIATE'
  );

  return {
    corporateAssets,
    inventoryAssets,
    corporateAssetJournalEntries,
    inventoryFixedAssetEvents,
  };
}

export function getCorporateAssetBookValue(asset: AssetLifecycleRecord) {
  return calculateAssetBookValue(asset);
}

export function filterAssetRegisterRows<T extends { asset: { assetClass?: string; itemId?: string } }>(
  rows: readonly T[],
  searchTerms: readonly string[]
): T[] {
  const terms = searchTerms.map((term) => term.toLowerCase());
  if (terms.length === 0) return [];
  return rows.filter((row) => {
    const descriptor = [row.asset.assetClass, row.asset.itemId].filter(Boolean).join(' ').toLowerCase();
    return terms.some((term) => descriptor.includes(term));
  });
}
