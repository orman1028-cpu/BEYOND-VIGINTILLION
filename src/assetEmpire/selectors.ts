import { formatUsd, } from '../utils/format';
import { fromNumber } from '../engine/bigNum';
import type { GameState } from '../engine/types';
import { calculateAssetBookValue, type AssetLifecycleRecord } from '../engine/capitalInvestment';
import type { FixedAssetRecord, InventoryLedgerEntry, InventoryOwnerType } from '../engine/inventory/types';
import {
  ASSET_EMPIRE_SUBSYSTEMS,
  type AssetClassWingId,
  type AssetEmpireContractRecord,
  type AssetEmpireDeed,
  type AssetEmpireKpiReadiness,
  type AssetEmpirePageId,
  type AssetEmpirePortfolioSnapshotRecord,
  type AssetEmpireReconciliationReport,
  type AssetEmpireSubsystemStatus,
  type AssetEmpireTransaction,
  type AssetMarketplaceListing,
} from './types';

export type AssetOwnershipScope = 'PERSONAL' | 'CORPORATE' | 'OTHER';

export const ASSET_EMPIRE_CATEGORY_TERMS: Partial<Record<AssetEmpirePageId, readonly string[]>> = {
  'real-estate': [
    'real estate', 'real_estate', 'property', 'land', 'building', 'loft', 'arcade', 'logistics park', 'tower', 'facility_expansion',
  ],
  'automotive-mobility': [
    'automotive', 'vehicle', 'mobility', 'car', 'truck', 'bus', 'motorcycle', 'delivery_van', 'van', 'sedan', 'hauler',
  ],
  'industrial-assets': [
    'industrial', 'machinery', 'machine', 'equipment', 'plant', 'factory', 'lathe', 'cnc', 'tower_crane', 'oven', 'cold_unit', 'commercial_kitchen_oven', 'refrigerated_cold_unit', 'foundry', 'litho',
  ],
  'maritime-aviation': [
    'maritime', 'vessel', 'ship', 'boat', 'aviation', 'aircraft', 'airplane', 'jet', 'feeder', 'carrier',
  ],
  'infrastructure-energy': [
    'infrastructure', 'energy', 'power', 'utility', 'grid', 'solar', 'wind', 'substation', 'geothermal',
  ],
  'collectibles-intangible': [
    'collectible', 'art', 'jewelry', 'intangible', 'intellectual', 'software', 'patent', 'copyright', 'bullion', 'horology', 'trademark', 'founder',
  ],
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
  reconciledDeedId?: string;
}

export interface InventoryAssetRegisterRow {
  source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS';
  ownershipScope: AssetOwnershipScope;
  asset: FixedAssetRecord;
  ownerLabel: string;
  reconciledDeedId?: string;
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
  /** Reconciled Asset Empire canonical deeds keyed cleanly by globalAssetId (zero double-counting). */
  reconciledDeeds: readonly AssetEmpireDeed[];
  /** Active personal-scope reconciled deeds. */
  personalDeeds: readonly AssetEmpireDeed[];
  /** Active corporate-scope reconciled deeds. */
  corporateDeeds: readonly AssetEmpireDeed[];
  /** Active contractual income agreements linked to reconciled deeds. */
  contracts: readonly AssetEmpireContractRecord[];
  /** Active secondary marketplace listings. */
  activeListings: readonly AssetMarketplaceListing[];
  /** Chronological Asset Empire settlement events. */
  aeTransactions: readonly AssetEmpireTransaction[];
  /** Historical daily portfolio snapshots. */
  snapshots: readonly AssetEmpirePortfolioSnapshotRecord[];
  /** Currency settings snapshot for safe KPI formatting. */
  formatSettings?: GameState['settings'];
}

export function getAssetEmpireSourceSnapshot(state: GameState): AssetEmpireSourceSnapshot {
  const ae = state.assetEmpire;
  const allDeeds = Object.values(ae?.deeds ?? {});
  const activeDeeds = allDeeds.filter((d) => d.lifecycleStatus !== 'DISPOSED');
  const deedByCapId = new Map<string, string>();
  const deedByInvId = new Map<string, string>();
  for (const deed of allDeeds) {
    if (deed.linkedCapitalAssetId) deedByCapId.set(deed.linkedCapitalAssetId, deed.globalAssetId);
    if (deed.linkedFixedAssetId) deedByInvId.set(deed.linkedFixedAssetId, deed.globalAssetId);
  }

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
    reconciledDeedId: deedByCapId.get(asset.id),
  }));

  const inventory = state.universalInventory;
  const inventoryAssets: InventoryAssetRegisterRow[] = Object.values(inventory?.fixedAssets ?? {}).map((asset) => ({
    source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS' as const,
    ownershipScope: classifyInventoryOwnerScope(asset.ownerType),
    asset,
    ownerLabel: asset.ownerType + ' · ' + asset.ownerId,
    reconciledDeedId: deedByInvId.get(asset.assetId),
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
    reconciledDeeds: activeDeeds,
    personalDeeds: activeDeeds.filter((d) => d.ownerScope === 'PERSONAL'),
    corporateDeeds: activeDeeds.filter((d) => d.ownerScope === 'CORPORATE_ENTITY'),
    contracts: Object.values(ae?.contracts ?? {}),
    activeListings: Object.values(ae?.listings ?? {}).filter((l) => l.status === 'ACTIVE'),
    aeTransactions: ae?.transactions ?? [],
    snapshots: ae?.snapshots ?? [],
    formatSettings: state.settings,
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

export function filterDeedsByWing(
  deeds: readonly AssetEmpireDeed[],
  wing: AssetClassWingId
): AssetEmpireDeed[] {
  return deeds.filter((d) => d.wing === wing);
}

export function getAssetEmpireReconciliationReport(
  snapshot: AssetEmpireSourceSnapshot
): AssetEmpireReconciliationReport {
  const corporateUnlinkedCount = snapshot.corporateAssets.filter((row) => !row.hasLinkedJournal).length;
  const reconciledDeedCount = snapshot.reconciledDeeds.length;
  const unlinkedCorp = snapshot.corporateAssets.filter((r) => r.asset.status !== 'DISPOSED' && !r.reconciledDeedId).length;
  const unlinkedInv = snapshot.inventoryAssets.filter(
    (r) => r.ownershipScope !== 'OTHER' && r.asset.operationalStatus !== 'DECOMMISSIONED' && !r.reconciledDeedId
  ).length;
  const unlinkedLegacyCount = unlinkedCorp + unlinkedInv;

  const hasReconciled = reconciledDeedCount > 0;
  return {
    reconciled: hasReconciled,
    reasonCode: hasReconciled
      ? 'CROSS_REGISTER_IDENTITY_AVAILABLE'
      : 'CROSS_REGISTER_IDENTITY_UNAVAILABLE',
    reconciledDeedCount,
    unlinkedLegacyCount,
    corporateRegisterCount: snapshot.corporateAssets.length,
    corporateLinkedJournalCount: snapshot.corporateAssetJournalEntries.length,
    corporateUnlinkedCount,
    inventoryPersonalCount: snapshot.personalInventoryAssets.length,
    inventoryCorporateCount: snapshot.corporateInventoryAssets.length,
    inventoryOtherCount: snapshot.otherInventoryAssets.length,
    inventoryLedgerEventCount: snapshot.inventoryFixedAssetEvents.length,
    notes: hasReconciled
      ? [
          `${reconciledDeedCount} verified deed(s) carry canonical globalAssetId keys preventing duplicate counting across Corporate Capital and Physical Fixed registers.`,
          'Personal Custody holdings and Corporate Legal Entity assets remain strictly partitioned across isolated ledgers.',
          unlinkedLegacyCount > 0
            ? `${unlinkedLegacyCount} standalone legacy register item(s) await title reconciliation into Asset Empire.`
            : 'All active player/corporate fixed holdings are reconciled.',
        ]
      : [
          'CorporateRegistryState.capitalAssets (BigNum, journal-backed) and universalInventory.fixedAssets (integer USD, physical ledger-backed) use distinct schemas and cannot be summed safely without a shared asset identity key.',
          'Personal-scope fixed assets (PLAYER / HOUSEHOLD) remain strictly separated from corporate legal entity assets.',
          'No cash balance or net-worth figure is derived from asset register counts.',
        ],
  };
}

export function getAssetEmpireKpiReadiness(
  snapshot: AssetEmpireSourceSnapshot
): readonly AssetEmpireKpiReadiness[] {
  if (snapshot.reconciledDeeds.length === 0) {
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

  const formatMoney = (usd: number) =>
    snapshot.formatSettings
      ? formatUsd(fromNumber(usd), snapshot.formatSettings, 0)
      : `$${usd.toLocaleString('en-US')}`;

  const personalOwned = snapshot.personalDeeds.filter(
    (d) => d.ownershipTitle.interestKind !== 'LEASE' && d.ownershipTitle.interestKind !== 'ENCUMBRANCE'
  );
  const corporateOwned = snapshot.corporateDeeds.filter(
    (d) => d.ownershipTitle.interestKind !== 'LEASE' && d.ownershipTitle.interestKind !== 'ENCUMBRANCE'
  );
  const ownedAll = [...personalOwned, ...corporateOwned];

  const personalVal = personalOwned.reduce(
    (sum, d) => sum + (d.appraisedMarketValueUsd ?? d.bookValueUsd),
    0
  );
  const corporateVal = corporateOwned.reduce(
    (sum, d) => sum + (d.appraisedMarketValueUsd ?? d.bookValueUsd),
    0
  );
  const personalEq = personalOwned.reduce(
    (sum, d) => sum + Math.max(0, (d.appraisedMarketValueUsd ?? d.bookValueUsd) - d.encumbranceUsd),
    0
  );
  const corporateEq = corporateOwned.reduce(
    (sum, d) => sum + Math.max(0, (d.appraisedMarketValueUsd ?? d.bookValueUsd) - d.encumbranceUsd),
    0
  );

  const activeContracts = snapshot.contracts.filter((c) => c.status === 'ACTIVE');
  const personalCashflow = activeContracts
    .filter((c) => c.ownerScope === 'PERSONAL')
    .reduce((sum, c) => sum + c.amountPerPeriodUsd, 0);
  const corporateCashflow = activeContracts
    .filter((c) => c.ownerScope === 'CORPORATE_ENTITY')
    .reduce((sum, c) => sum + c.amountPerPeriodUsd, 0);

  return [
    {
      id: 'owned-assets',
      label: 'Owned Assets',
      available: true,
      valueLabel: `${personalOwned.length} Personal · ${corporateOwned.length} Corp`,
      reason: `${ownedAll.length} deduplicated deeds verified across Personal and Corporate wings.`,
      sourceRequirement: 'Deduplicated global asset ID + verified ownership title chain',
    },
    {
      id: 'estimated-portfolio-value',
      label: 'Estimated Portfolio Value',
      available: true,
      valueLabel: `${formatMoney(personalVal)} P · ${formatMoney(corporateVal)} C`,
      reason: 'Appraised market value separated strictly by Personal vs Corporate custody.',
      sourceRequirement: 'Independent appraised market value or reconciled valuation policy per asset',
    },
    {
      id: 'net-asset-equity',
      label: 'Net Asset Equity',
      available: true,
      valueLabel: `${formatMoney(personalEq)} P · ${formatMoney(corporateEq)} C`,
      reason: 'Appraised asset value less secured encumbrances, reported per isolated scope.',
      sourceRequirement: 'Verified equity % + asset-secured debt/liabilities balance',
    },
    {
      id: 'monthly-asset-cashflow',
      label: 'Monthly Asset Cashflow',
      available: activeContracts.length > 0,
      valueLabel:
        activeContracts.length > 0
          ? `${formatMoney(personalCashflow)} P · ${formatMoney(corporateCashflow)} C /mo`
          : '$0/mo (No active contracts)',
      reason: 'Contractual lease/rental/royalty yield settled into matching custody ledgers.',
      sourceRequirement: 'Active asset income/operating contracts backed by ledger settlements',
    },
    {
      id: 'active-contracts',
      label: 'Active Contracts',
      available: true,
      valueLabel: String(activeContracts.length),
      reason: `${activeContracts.length} live contractual agreement(s) attached to reconciled deeds.`,
      sourceRequirement: 'Asset-level lease, rental, royalty, maintenance or insurance registry',
    },
  ];
}

export function getAssetEmpireLiveSubsystems(
  snapshot: AssetEmpireSourceSnapshot
): readonly AssetEmpireSubsystemStatus[] {
  const reconciled = snapshot.reconciledDeeds.length > 0;
  const hasContracts = snapshot.contracts.some((c) => c.status === 'ACTIVE');
  return ASSET_EMPIRE_SUBSYSTEMS.map((sub) => {
    switch (sub.id) {
      case 'global-asset-registry':
      case 'asset-marketplace':
      case 'asset-acquisition':
      case 'asset-lifecycle-management':
      case 'asset-valuation-intelligence':
        return { ...sub, status: 'LIVE' as const };
      case 'ownership-title-management':
      case 'portfolio-wealth-intelligence':
        return { ...sub, status: reconciled ? ('LIVE' as const) : ('CONTRACT_ONLY' as const) };
      case 'asset-income-contracts':
        return { ...sub, status: hasContracts ? ('LIVE' as const) : ('READ_ONLY_PARTIAL' as const) };
      case 'asset-empire-leaderboard':
        return { ...sub, status: reconciled ? ('LIVE' as const) : ('CONTRACT_ONLY' as const) };
      default:
        return sub;
    }
  });
}
