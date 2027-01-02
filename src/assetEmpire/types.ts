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

export interface AssetEmpireCommandResult {
  ok: boolean;
  transactionId?: string;
  errorCode?: string;
  message?: string;
}

/**
 * Backend adapter contract only. No adapter is wired by this frontend delivery.
 * The implementation must use the existing player identity, accounting journals,
 * asset registers and storage contracts; it must not create parallel ledgers.
 */
export interface AssetEmpireAdapter {
  loadSnapshot(context: { playerId: string; asOf?: string }): Promise<AssetEmpireSnapshot>;
  acquireAsset(command: AssetAcquisitionCommand): Promise<AssetEmpireCommandResult>;
  transferOwnership(command: AssetOwnershipTransferCommand): Promise<AssetEmpireCommandResult>;
  recordAssetIncome(command: AssetIncomeRecordingCommand): Promise<AssetEmpireCommandResult>;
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
    | 'portfolio-wealth-intelligence';
  label: string;
  status: 'READ_ONLY_PARTIAL' | 'CONTRACT_ONLY' | 'NOT_CONNECTED';
  description: string;
}
