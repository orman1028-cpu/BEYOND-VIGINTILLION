/**
 * ASSET EMPIRE — presentation and backend integration contracts.
 *
 * These contracts do not create persistence or a financial ledger. Implementations must
 * adapt existing authoritative sources and preserve source ownership and accounting boundaries.
 */
export const ASSET_EMPIRE_PAGES = [
  { id: 'overview', label: 'Overview', description: 'Asset position and register coverage.' },
  { id: 'marketplace', label: 'Marketplace', description: 'Discover assets with evidenced listings.' },
  { id: 'my-assets', label: 'My Assets', description: 'Assets recorded in the existing source registers.' },
  { id: 'real-estate', label: 'Real Estate', description: 'Land, buildings and property interests.' },
  { id: 'automotive-mobility', label: 'Automotive & Mobility', description: 'Vehicles and mobility equipment.' },
  { id: 'industrial-assets', label: 'Industrial Assets', description: 'Machinery, plant and production equipment.' },
  { id: 'maritime-aviation', label: 'Maritime & Aviation', description: 'Vessels, aircraft and related assets.' },
  { id: 'infrastructure-energy', label: 'Infrastructure & Energy', description: 'Infrastructure, utilities and energy assets.' },
  { id: 'collectibles-intangible', label: 'Collectibles & Intangible Assets', description: 'Collectibles, intellectual property and intangible rights.' },
  { id: 'transactions', label: 'Transactions', description: 'Source-linked acquisition and asset-register events.' },
  { id: 'valuation-analytics', label: 'Valuation & Analytics', description: 'Historical cost, replacement cost, book value and appraised value.' },
  { id: 'asset-management', label: 'Asset Management', description: 'Lifecycle, condition and asset governance.' },
] as const;

export type AssetEmpirePageId = (typeof ASSET_EMPIRE_PAGES)[number]['id'];

export type AssetClassWingId =
  | 'real-estate'
  | 'automotive-mobility'
  | 'industrial-assets'
  | 'maritime-aviation'
  | 'infrastructure-energy'
  | 'collectibles-intangible';

export function isAssetEmpirePageId(value: string): value is AssetEmpirePageId {
  return ASSET_EMPIRE_PAGES.some((page) => page.id === value);
}

export function getAssetEmpirePageLabel(pageId: AssetEmpirePageId): string {
  return ASSET_EMPIRE_PAGES.find((page) => page.id === pageId)?.label ?? 'Overview';
}

export type AssetEmpireSourceSystem =
  | 'CORPORATE_CAPITAL_REGISTER'
  | 'UNIVERSAL_INVENTORY_FIXED_ASSETS'
  | 'ASSET_EMPIRE_BACKEND';

export type AssetValuationBasis =
  | 'HISTORICAL_COST'
  | 'REPLACEMENT_COST'
  | 'BOOK_VALUE'
  | 'APPRAISED_MARKET_VALUE';

export type AssetValuationConfidence =
  | 'VERIFIED_SOURCE'
  | 'INDEPENDENTLY_APPRAISED'
  | 'MODEL_ESTIMATE'
  | 'UNASSESSED';

export interface AssetValuationEvidence {
  valuationId: string;
  assetId: string;
  basis: AssetValuationBasis;
  /** Whole-unit amount encoded as a string to avoid floating-point money. */
  amount: string;
  currency: string;
  asOf: string;
  confidence: AssetValuationConfidence;
  sourceReference: string;
  appraiserReference?: string;
}

export type AssetOwnershipInterestKind =
  | 'FULL_OWNERSHIP'
  | 'FRACTIONAL_OWNERSHIP'
  | 'BENEFICIAL_OWNERSHIP'
  | 'LEASE'
  | 'ENCUMBRANCE';

export interface AssetOwnershipTitle {
  titleId: string;
  assetId: string;
  registeredOwnerId: string;
  registeredOwnerType: 'PERSON' | 'LEGAL_ENTITY';
  interestKind: AssetOwnershipInterestKind;
  /** 0–100; null for interests not represented by an equity percentage. */
  interestPercent: number | null;
  beneficialOwnerId?: string;
  counterpartyId?: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  encumbranceReference?: string;
  evidenceReference: string;
  verificationStatus: 'VERIFIED' | 'PENDING' | 'DISPUTED' | 'UNVERIFIED';
}

export type AssetContractKind =
  | 'LEASE'
  | 'RENTAL'
  | 'OPERATING'
  | 'MAINTENANCE'
  | 'INSURANCE'
  | 'MANAGEMENT'
  | 'ROYALTY';

export interface AssetIncomeContract {
  contractId: string;
  assetId: string;
  kind: AssetContractKind;
  counterpartyId: string;
  currency: string;
  amountPerPeriod: string;
  period: 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR' | 'ONE_TIME';
  startsAt: string;
  endsAt: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'SUSPENDED' | 'EXPIRED' | 'TERMINATED';
  sourceReference: string;
}

export interface AssetMarketplaceListing {
  listingId: string;
  assetId: string;
  sellerId: string;
  askingAmount: string;
  currency: string;
  listedAt: string;
  status: 'DRAFT' | 'ACTIVE' | 'UNDER_OFFER' | 'SOLD' | 'WITHDRAWN';
  evidenceReference: string;
}

export interface AssetEmpireTransaction {
  transactionId: string;
  assetId: string;
  kind: 'ACQUISITION' | 'DISPOSAL' | 'TRANSFER' | 'IMPROVEMENT' | 'INCOME' | 'EXPENSE';
  amount: string;
  currency: string;
  effectiveAt: string;
  sourceLedger: string;
  sourceEntryId: string;
}

export interface AssetEmpireAssetRecord {
  assetId: string;
  assetClass: string;
  displayName: string;
  sourceSystem: AssetEmpireSourceSystem;
  ownerId: string;
  ownerType: 'PERSON' | 'LEGAL_ENTITY';
  lifecycleStatus: string;
  sourceReference: string;
}

export interface AssetEmpireSnapshot {
  asOf: string;
  personalAssets: readonly AssetEmpireAssetRecord[];
  corporateAssets: readonly AssetEmpireAssetRecord[];
  ownershipTitles: readonly AssetOwnershipTitle[];
  valuations: readonly AssetValuationEvidence[];
  contracts: readonly AssetIncomeContract[];
  marketplaceListings: readonly AssetMarketplaceListing[];
  transactions: readonly AssetEmpireTransaction[];
}

export interface AssetAcquisitionCommand {
  listingId: string;
  buyerOwnerId: string;
  fundingAccountId: string;
  idempotencyKey: string;
}

export interface AssetOwnershipTransferCommand {
  assetId: string;
  fromOwnerId: string;
  toOwnerId: string;
  transferKind: AssetOwnershipInterestKind;
  interestPercent: number | null;
  effectiveAt: string;
  idempotencyKey: string;
}

export interface AssetIncomeRecordingCommand {
  assetId: string;
  contractId: string;
  amount: string;
  currency: string;
  effectiveAt: string;
  idempotencyKey: string;
}

export interface AssetListingCreateCommand {
  assetId: string;
  sellerOwnerId: string;
  askingAmount: string;
  currency: string;
  evidenceReference: string;
  idempotencyKey: string;
}

export interface AssetOfferSubmitCommand {
  listingId: string;
  bidderOwnerId: string;
  offerAmount: string;
  currency: string;
  expiresAt: string;
  idempotencyKey: string;
}

export interface AssetOwnershipInterestRegisterCommand {
  assetId: string;
  registeredOwnerId: string;
  registeredOwnerType: 'PERSON' | 'LEGAL_ENTITY';
  interestKind: AssetOwnershipInterestKind;
  interestPercent: number | null;
  beneficialOwnerId?: string;
  counterpartyId?: string;
  effectiveFrom: string;
  encumbranceReference?: string;
  evidenceReference: string;
  idempotencyKey: string;
}

export interface AssetContractRegisterCommand {
  assetId: string;
  kind: AssetContractKind;
  counterpartyId: string;
  amountPerPeriod: string;
  currency: string;
  period: 'DAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'YEAR' | 'ONE_TIME';
  startsAt: string;
  endsAt: string | null;
  evidenceReference: string;
  idempotencyKey: string;
}

export interface AssetMaintenanceRecordCommand {
  assetId: string;
  sourceSystem: AssetEmpireSourceSystem;
  description: string;
  costAmount: string;
  currency: string;
  fundingAccountId: string;
  effectiveAt: string;
  idempotencyKey: string;
}

export interface AssetDisposalCommand {
  assetId: string;
  sourceSystem: AssetEmpireSourceSystem;
  ownerId: string;
  proceedsAmount: string;
  currency: string;
  settlementAccountId: string;
  effectiveAt: string;
  idempotencyKey: string;
}

export interface AssetEmpireCommandResult {
  ok: boolean;
  transactionId?: string;
  errorCode?: string;
  message?: string;
}

export type AssetEmpireKpiId =
  | 'owned-assets'
  | 'estimated-portfolio-value'
  | 'net-asset-equity'
  | 'monthly-asset-cashflow'
  | 'active-contracts';

export interface AssetEmpireKpiReadiness {
  id: AssetEmpireKpiId;
  label: string;
  available: boolean;
  valueLabel: string;
  reason: string;
  sourceRequirement: string;
}

export interface AssetEmpireReconciliationReport {
  reconciled: boolean;
  reasonCode: 'CROSS_REGISTER_IDENTITY_AVAILABLE' | 'CROSS_REGISTER_IDENTITY_UNAVAILABLE';
  reconciledDeedCount?: number;
  unlinkedLegacyCount?: number;
  corporateRegisterCount: number;
  corporateLinkedJournalCount: number;
  corporateUnlinkedCount: number;
  inventoryPersonalCount: number;
  inventoryCorporateCount: number;
  inventoryOtherCount: number;
  inventoryLedgerEventCount: number;
  notes: readonly string[];
}

export interface AssetEmpireDeed {
  globalAssetId: string;
  catalogId: string | null;
  title: string;
  wing: AssetClassWingId;
  ownerScope: 'PERSONAL' | 'CORPORATE_ENTITY';
  ownerId: string;
  ownerLabel: string;
  currency: 'USD';
  sourceSystem: AssetEmpireSourceSystem;
  linkedCapitalAssetId?: string;
  linkedFixedAssetId?: string;
  sourceTransactionId: string;
  acquisitionCostUsd: number;
  accumulatedDepreciationUsd: number;
  bookValueUsd: number;
  replacementCostUsd: number;
  appraisedMarketValueUsd: number | null;
  valuationConfidence: AssetValuationConfidence;
  lastAppraisedAt: number | null;
  usefulLifeDays: number | null;
  lastDepreciatedDay: number;
  conditionPct: number;
  lifecycleStatus: 'IN_SERVICE' | 'MAINTENANCE' | 'LISTED' | 'DISPOSED';
  acquiredAt: number;
  maintenanceCostUsd: number;
  defaultMonthlyContractUsd: number;
  defaultContractKind: AssetContractKind;
  counterpartyName: string;
  ownershipTitle: AssetOwnershipTitle;
  encumbranceUsd: number;
}

export interface AssetEmpireContractRecord {
  contractId: string;
  globalAssetId: string;
  ownerScope: 'PERSONAL' | 'CORPORATE_ENTITY';
  ownerId: string;
  kind: AssetContractKind;
  counterpartyId: string;
  counterpartyName: string;
  currency: 'USD';
  amountPerPeriodUsd: number;
  period: 'MONTH';
  startsAt: number;
  lastSettledDay: number;
  totalSettledUsd: number;
  status: 'ACTIVE' | 'TERMINATED';
  sourceReference: string;
}

export interface AssetEmpirePortfolioSnapshotRecord {
  snapshotId: string;
  capturedDay: number;
  capturedAt: number;
  personalTotalValueUsd: number;
  personalNetEquityUsd: number;
  personalContractIncomeUsd: number;
  corporateTotalValueUsd: number;
  corporateNetEquityUsd: number;
  corporateContractIncomeUsd: number;
  byCategoryPersonalUsd: Record<AssetClassWingId, number>;
  byCategoryCorporateUsd: Record<AssetClassWingId, number>;
}

export interface AssetEmpireDomainState {
  version: number;
  nextSequence: number;
  deeds: Record<string, AssetEmpireDeed>;
  contracts: Record<string, AssetEmpireContractRecord>;
  listings: Record<string, AssetMarketplaceListing>;
  transactions: AssetEmpireTransaction[];
  snapshots: AssetEmpirePortfolioSnapshotRecord[];
  lastProcessedDay: number;
  processedIdempotencyKeys: Record<string, string>;
}

/**
 * Backend adapter contract only. Implementations must use existing player identity,
 * accounting journals, asset registers and storage contracts; never parallel ledgers.
 */
export interface AssetEmpireAdapter {
  loadSnapshot(context: { playerId: string; asOf?: string }): Promise<AssetEmpireSnapshot>;
  acquireAsset(command: AssetAcquisitionCommand): Promise<AssetEmpireCommandResult>;
  transferOwnership(command: AssetOwnershipTransferCommand): Promise<AssetEmpireCommandResult>;
  recordAssetIncome(command: AssetIncomeRecordingCommand): Promise<AssetEmpireCommandResult>;
  createListing?(command: AssetListingCreateCommand): Promise<AssetEmpireCommandResult>;
  submitOffer?(command: AssetOfferSubmitCommand): Promise<AssetEmpireCommandResult>;
  registerOwnershipInterest?(command: AssetOwnershipInterestRegisterCommand): Promise<AssetEmpireCommandResult>;
  registerContract?(command: AssetContractRegisterCommand): Promise<AssetEmpireCommandResult>;
  recordMaintenance?(command: AssetMaintenanceRecordCommand): Promise<AssetEmpireCommandResult>;
  disposeAsset?(command: AssetDisposalCommand): Promise<AssetEmpireCommandResult>;
}

export interface AssetEmpireSubsystemStatus {
  id:
    | 'global-asset-registry'
    | 'asset-marketplace'
    | 'asset-acquisition'
    | 'ownership-title-management'
    | 'asset-lifecycle-management'
    | 'asset-valuation-intelligence'
    | 'asset-income-contracts'
    | 'portfolio-wealth-intelligence'
    | 'asset-empire-leaderboard';
  label: string;
  status: 'LIVE' | 'READ_ONLY_PARTIAL' | 'CONTRACT_ONLY' | 'NOT_CONNECTED';
  description: string;
}

export const ASSET_EMPIRE_SUBSYSTEMS: readonly AssetEmpireSubsystemStatus[] = [
  {
    id: 'global-asset-registry',
    label: 'Global Asset Registry',
    status: 'READ_ONLY_PARTIAL',
    description: 'Reads CorporateRegistryState.capitalAssets and universalInventory.fixedAssets separately without creating a third register.',
  },
  {
    id: 'asset-marketplace',
    label: 'Asset Marketplace',
    status: 'NOT_CONNECTED',
    description: 'No verified asset-listing feed is connected. No sample listings or asking prices are generated.',
  },
  {
    id: 'asset-acquisition',
    label: 'Asset Acquisition',
    status: 'CONTRACT_ONLY',
    description: 'Acquisition requires an approved backend adapter, verified seller title, funding-account check and balanced journal settlement.',
  },
  {
    id: 'ownership-title-management',
    label: 'Ownership & Title Management',
    status: 'CONTRACT_ONLY',
    description: 'Supports full, fractional, beneficial, lease and encumbrance contracts. Documentary asset-level title evidence is not yet stored.',
  },
  {
    id: 'asset-lifecycle-management',
    label: 'Asset Lifecycle Management',
    status: 'READ_ONLY_PARTIAL',
    description: 'Surfaces existing lifecycle status, condition and operational state read-only without mutating source registers.',
  },
  {
    id: 'asset-valuation-intelligence',
    label: 'Asset Valuation Intelligence',
    status: 'READ_ONLY_PARTIAL',
    description: 'Keeps historical cost, replacement cost, book value and appraised/market value strictly separated by recorded source basis.',
  },
  {
    id: 'asset-income-contracts',
    label: 'Asset Income & Contracts',
    status: 'NOT_CONNECTED',
    description: 'No asset-linked rent, lease, royalty, maintenance or insurance contract register is connected.',
  },
  {
    id: 'portfolio-wealth-intelligence',
    label: 'Portfolio & Wealth Intelligence',
    status: 'CONTRACT_ONLY',
    description: 'Consolidated KPIs remain unavailable until cross-register identity, legal title, encumbrances and appraised valuations reconcile.',
  },
  {
    id: 'asset-empire-leaderboard',
    label: 'Asset Empire Leaderboard',
    status: 'CONTRACT_ONLY',
    description: 'Hosted inside Legacy → Leaderboard alongside the canonical global rankings across seven asset categories and six competition periods.',
  },
];

