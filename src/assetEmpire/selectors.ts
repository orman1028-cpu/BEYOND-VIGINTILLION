import type { GameState } from '../engine/types';
import { calculateAssetBookValue, type AssetLifecycleRecord } from '../engine/capitalInvestment';
import type { FixedAssetRecord, InventoryLedgerEntry, InventoryOwnerType } from '../engine/inventory/types';
import type {
  AssetEmpireKpiReadiness,
  AssetEmpirePageId,
  AssetEmpireReconciliationReport,
} from './types';

export type AssetOwnershipScope = 'PERSONAL' | 'CORPORATE' | 'OTHER';

export const ASSET_EMPIRE_CATEGORY_TERMS: Partial<Record<AssetEmpirePageId, readonly string[]>> = {
  'real-estate': ['real estate', 'property', 'land', 'building', 'real_estate'],
  'automotive-mobility': ['automotive', 'vehicle', 'mobility', 'car', 'truck', 'bus', 'motorcycle'],
  'industrial-assets': ['industrial', 'machinery', 'machine', 'equipment', 'plant', 'factory'],
  'maritime-aviation': ['maritime', 'vessel', 'ship', 'boat', 'aviation', 'aircraft', 'airplane'],
  'infrastructure-energy': ['infrastructure', 'energy', 'power', 'utility', 'grid', 'solar', 'wind'],
  'collectibles-intangible': ['collectible', 'art', 'jewelry', 'intangible', 'intellectual', 'software', 'patent', 'copyright'],
};

const PERSONAL_INVENTORY_OWNER_TYPES: ReadonlySet<InventoryOwnerType> = new Set([
  'PLAYER',
  'HOUSEHOLD',
]);

const CORPORATE_INVENTORY_OWNER_TYPES: ReadonlySet<InventoryOwnerType> = new Set([
  'CORPORATE_ENTITY',
  'FACTORY',
  'RESTAURANT',
  'RETAILER',
  'DISTRIBUTOR',
  'CONSTRUCTION',
]);

export function classifyInventoryOwnerScope(ownerType: InventoryOwnerType): AssetOwnershipScope {
  if (PERSONAL_INVENTORY_OWNER_TYPES.has(ownerType)) return 'PERSONAL';
  if (CORPORATE_INVENTORY_OWNER_TYPES.has(ownerType)) return 'CORPORATE';
  return 'OTHER';
}

export interface CorporateAssetRegisterRow {
  source: 'CORPORATE_CAPITAL_REGISTER';
  ownershipScope: 'CORPORATE';
  asset: AssetLifecycleRecord;
  ownerLabel: string;
  hasLinkedJournal: boolean;
}

export interface InventoryAssetRegisterRow {
  source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS';
  ownershipScope: AssetOwnershipScope;
  asset: FixedAssetRecord;
  ownerLabel: string;
}

export interface AssetEmpireSourceSnapshot {
  /** Corporate lifecycle register rows. Never merged with universal inventory rows. */
  corporateAssets: readonly CorporateAssetRegisterRow[];
  /** All physical fixed-asset register rows (retained for backward compatibility). */
  inventoryAssets: readonly InventoryAssetRegisterRow[];
  /** Personal-scope fixed assets (`PLAYER`, `HOUSEHOLD`). Kept separate from corporate assets. */
  personalInventoryAssets: readonly InventoryAssetRegisterRow[];
  /** Corporate-scope fixed assets (`CORPORATE_ENTITY`, facility scopes). Kept separate from personal assets. */
  corporateInventoryAssets: readonly InventoryAssetRegisterRow[];
  /** Non-player/non-corporate fixed assets (`GOVERNMENT`, `NPC`, `IN_TRANSIT`). */
  otherInventoryAssets: readonly InventoryAssetRegisterRow[];
  /** Only corporate journal entries explicitly referenced by a capital asset. */
  corporateAssetJournalEntries: readonly GameState['corporateRegistry']['journalEntries'][number][];
  /** Physical ledger events that explicitly represent fixed-asset capitalization/depreciation. */
  inventoryFixedAssetEvents: readonly InventoryLedgerEntry[];
}

export function getAssetEmpireSourceSnapshot(state: GameState): AssetEmpireSourceSnapshot {
  const legalEntities = new Map(
    (state.corporateRegistry?.entities ?? []).map((entity) => [entity.id, entity.legalName])
  );
  const journalByTxId = new Set(
    (state.corporateRegistry?.journalEntries ?? []).map((entry) => entry.transactionId)
  );
  const corporateAssets: CorporateAssetRegisterRow[] = (state.corporateRegistry?.capitalAssets ?? []).map((asset) => ({
    source: 'CORPORATE_CAPITAL_REGISTER' as const,
    ownershipScope: 'CORPORATE' as const,
    asset,
    ownerLabel: legalEntities.get(asset.ownerEntityId) ?? asset.ownerEntityId,
    hasLinkedJournal: Boolean(asset.sourceTransactionId && journalByTxId.has(asset.sourceTransactionId)),
  }));

  const inventory = state.universalInventory;
  const inventoryAssets: InventoryAssetRegisterRow[] = Object.values(inventory?.fixedAssets ?? {}).map((asset) => ({
    source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS' as const,
    ownershipScope: classifyInventoryOwnerScope(asset.ownerType),
    asset,
    ownerLabel: asset.ownerType + ' · ' + asset.ownerId,
  }));

  const personalInventoryAssets = inventoryAssets.filter((row) => row.ownershipScope === 'PERSONAL');
  const corporateInventoryAssets = inventoryAssets.filter((row) => row.ownershipScope === 'CORPORATE');
  const otherInventoryAssets = inventoryAssets.filter((row) => row.ownershipScope === 'OTHER');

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
    personalInventoryAssets,
    corporateInventoryAssets,
    otherInventoryAssets,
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

export function getAssetEmpireReconciliationReport(
  snapshot: AssetEmpireSourceSnapshot
): AssetEmpireReconciliationReport {
  const corporateUnlinkedCount = snapshot.corporateAssets.filter((row) => !row.hasLinkedJournal).length;
  return {
    reconciled: false,
    reasonCode: 'CROSS_REGISTER_IDENTITY_UNAVAILABLE',
    corporateRegisterCount: snapshot.corporateAssets.length,
    corporateLinkedJournalCount: snapshot.corporateAssetJournalEntries.length,
    corporateUnlinkedCount,
    inventoryPersonalCount: snapshot.personalInventoryAssets.length,
    inventoryCorporateCount: snapshot.corporateInventoryAssets.length,
    inventoryOtherCount: snapshot.otherInventoryAssets.length,
    inventoryLedgerEventCount: snapshot.inventoryFixedAssetEvents.length,
    notes: [
      'CorporateRegistryState.capitalAssets (BigNum, journal-backed) and universalInventory.fixedAssets (integer USD, physical ledger-backed) use distinct schemas and cannot be summed safely without a shared asset identity key.',
      'Personal-scope fixed assets (PLAYER / HOUSEHOLD) remain strictly separated from corporate legal entity assets.',
      'No cash balance or net-worth figure is derived from asset register counts.',
    ],
  };
}

export function getAssetEmpireKpiReadiness(
  snapshot: AssetEmpireSourceSnapshot
): readonly AssetEmpireKpiReadiness[] {
  const hasSeparateRows =
    snapshot.corporateAssets.length > 0 || snapshot.inventoryAssets.length > 0;
  const ownershipReason = hasSeparateRows
    ? 'Source registers contain separate rows, but cross-register identity and asset-level legal title are not reconciled.'
    : 'No reconciled asset-level ownership records are available.';

  return [
    {
      id: 'owned-assets',
      label: 'Owned Assets',
      available: false,
      valueLabel: 'Not available',
      reason: ownershipReason,
      sourceRequirement: 'Deduplicated global asset ID + verified ownership title chain',
    },
    {
      id: 'estimated-portfolio-value',
      label: 'Estimated Portfolio Value',
      available: false,
      valueLabel: 'Not available',
      reason: 'No reconciled multi-register valuation snapshot with verified appraisal basis is connected.',
      sourceRequirement: 'Independent appraised market value or reconciled valuation policy per asset',
    },
    {
      id: 'net-asset-equity',
      label: 'Net Asset Equity',
      available: false,
      valueLabel: 'Not available',
      reason: 'Asset valuations, fractional ownership shares and secured encumbrances/liabilities are not reconciled.',
      sourceRequirement: 'Verified equity % + asset-secured debt/liabilities balance',
    },
    {
      id: 'monthly-asset-cashflow',
      label: 'Monthly Asset Cashflow',
      available: false,
      valueLabel: 'Not available',
      reason: 'No asset-linked income and expense contract ledger is connected. Business revenue is excluded.',
      sourceRequirement: 'Active asset income/operating contracts backed by ledger settlements',
    },
    {
      id: 'active-contracts',
      label: 'Active Contracts',
      available: false,
      valueLabel: 'Not available',
      reason: 'No asset contract register is connected.',
      sourceRequirement: 'Asset-level lease, rental, royalty, maintenance or insurance registry',
    },
  ];
}

