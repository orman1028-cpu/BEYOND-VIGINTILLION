import type { BigNum, SerializedBigNum } from '../bigNum';
import type { AssetLifecycleRecord, SerializedAssetLifecycleRecord } from '../capitalInvestment';

export type JurisdictionId = 'ID' | 'SG' | 'US' | 'IE' | 'AE' | 'CN';
export type RuleConfidence = 'VERIFIED_STATUTE' | 'BASELINE_ESTIMATE' | 'SIMULATED_HYPOTHESIS';
export type RuleCoverage = 'verified' | 'partial' | 'missing';
export type RegulatoryDomain =
  | 'sanctions' | 'exportControl' | 'foreignInvestment' | 'customs' | 'transferPricing'
  | 'indirectTax' | 'labor' | 'directTax' | 'permanentEstablishment' | 'treatyWithholding' | 'pillarTwo';

export type LegalEntityType = 'private_company' | 'public_company' | 'partnership' | 'branch' | 'free_zone_company' | 'external_counterparty';
export type LegalEntityStatus = 'active' | 'pending' | 'suspended' | 'dissolved';
export type SanctionsMatchStatus = 'not_screened' | 'clear' | 'potential_match' | 'listed';
export type SiteType = 'headquarters' | 'office' | 'factory' | 'warehouse' | 'retail' | 'branch' | 'remote_workforce';
export type LicenseStatus = 'not_assessed' | 'not_required' | 'application' | 'pending_audit' | 'active' | 'suspended' | 'expired';
export type GateStatus = 'ALLOW' | 'ALLOW_WITH_OBLIGATION' | 'REVIEW' | 'BLOCK' | 'FREEZE_FUNDS' | 'NOT_APPLICABLE';

export interface RuleSourceRef {
  title: string;
  url: string;
  publisher: string;
  checkedAt: string;
}

export interface CorporateTaxBand {
  incomeCategory: 'general' | 'trading' | 'non_trading' | 'qualifying_free_zone' | 'non_qualifying_free_zone';
  minimumInclusive: number;
  maximumExclusive: number | null;
  rate: number;
  currency: string;
  confidence: RuleConfidence;
}

export interface IndirectTaxCategoryRate {
  category: string;
  rate: number;
  confidence: RuleConfidence;
}

export type WithholdingPaymentType = 'DIVIDEND' | 'INTEREST' | 'ROYALTY' | 'SERVICES' | 'MOVABLE_PROPERTY_RENT' | 'OTHER_FDAP';
export type WithholdingScope = 'DOMESTIC' | 'NON_RESIDENT';

export interface WithholdingRule {
  paymentType: WithholdingPaymentType;
  scope: WithholdingScope;
  rate: number | null;
  currency: string;
  confidence: RuleConfidence;
  note: string;
}

export interface SmallBusinessFinalTaxRegime {
  name: string;
  rate: number;
  annualGrossTurnoverCap: number;
  turnoverAllowanceByTaxpayerKind?: Record<string, number>;
  currency: string;
  effectiveFrom: string;
  eligibleTaxpayerKinds: string[];
  exclusions: string[];
  evidenceRequired: boolean;
}

export interface TaxAdjustmentRules {
  nonDeductibleExpenseCategories: string[];
  smallBusinessFinalTax?: SmallBusinessFinalTaxRegime;
}

export interface JurisdictionRuleVersion {
  jurisdictionId: JurisdictionId;
  jurisdictionName: string;
  versionId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  verifiedAt: string;
  confidence: RuleConfidence;
  currency: string;
  corporateTaxBands: CorporateTaxBand[];
  corporateTaxNotes: string[];
  indirectTax: {
    systemType: 'VAT' | 'GST' | 'US_SALES_TAX' | 'NONE';
    statutoryRate: number | null;
    baseMultiplier: number | null;
    categoryRates: IndirectTaxCategoryRate[];
    subnationalRulesRequired: boolean;
    zeroRatedExports: boolean;
    exemptInputCredit: 'not_recoverable' | 'recoverable' | 'depends' | 'unknown';
    notes: string[];
  };
  moduleCoverage: Record<RegulatoryDomain, RuleCoverage>;
  withholdingRules?: WithholdingRule[];
  taxAdjustments?: TaxAdjustmentRules;
  sourceRefs: RuleSourceRef[];
}

export interface LegalEntity {
  id: string;
  legalName: string;
  entityType: LegalEntityType;
  incorporationJurisdiction: JurisdictionId;
  taxResidencyJurisdiction: JurisdictionId;
  functionalCurrency: string;
  status: LegalEntityStatus;
  activityCodes: string[];
  sanctionsStatus: SanctionsMatchStatus;
  createdAt: number;
  isActive: boolean;
}

export interface OperatingSite {
  id: string;
  entityId: string;
  name: string;
  jurisdictionId: JurisdictionId;
  siteType: SiteType;
  fixedPlace: boolean;
  localHeadcount: number;
  tangibleAssetsValue: BigNum;
  activityCodes: string[];
  licenseStatus: LicenseStatus;
}

export interface OwnershipEdge {
  ownerId: string;
  ownerType: 'person' | 'entity';
  entityId: string;
  equityPct: number;
  votingPct: number;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface SanctionsScreeningState {
  coverage: 'unavailable' | 'partial' | 'current';
  provider: string | null;
  datasetVersion: string | null;
  lastSyncedAt: number | null;
  blockedPartyIds: string[];
}

export interface JournalLine {
  accountCode: string;
  description: string;
  currency: string;
  debit: BigNum;
  credit: BigNum;
}

export type JournalSourceType = 'opening_balance' | 'operating_close' | 'manual_income' | 'business_acquisition' | 'capital_investment' | 'investment' | 'debt' | 'procurement' | 'asset_upgrade' | 'invoice_issue' | 'invoice_settlement' | 'adjustment' | 'market_trade' | 'market_ipo' | 'market_dividend' | 'workforce_payroll' | 'payroll_payment' | 'parallel_operations';

export interface JournalEntry {
  id: string;
  transactionId: string;
  postedAt: number;
  description: string;
  entityId?: string;
  sourceType?: JournalSourceType;
  periodKey?: string;
  reference?: string;
  foreignCurrency?: string;
  foreignAmount?: BigNum;
  fxRateToFunctional?: number;
  lines: JournalLine[];
}

export interface SerializedJournalLine {
  accountCode: string;
  description: string;
  currency: string;
  debit: SerializedBigNum;
  credit: SerializedBigNum;
}

export interface SerializedJournalEntry {
  id: string;
  transactionId: string;
  postedAt: number;
  description: string;
  entityId?: string;
  sourceType?: JournalSourceType;
  periodKey?: string;
  reference?: string;
  foreignCurrency?: string;
  foreignAmount?: SerializedBigNum;
  fxRateToFunctional?: number;
  lines: SerializedJournalLine[];
}

export type InvoiceDirection = 'receivable' | 'payable';
export type InvoiceStatus = 'open' | 'partially_paid' | 'settled' | 'void';

export interface InvoiceSettlement {
  id: string;
  transactionId: string;
  settledAt: number;
  foreignAmount: BigNum;
  withholdingAmount: BigNum;
  functionalAmount: BigNum;
  cashAmountUSD: BigNum;
  fxGainLoss: BigNum;
  fxRateToFunctional: number;
  fxRateToUSD: number;
}

export interface TradeInvoice {
  id: string;
  invoiceNumber: string;
  entityId: string;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyJurisdiction: JurisdictionId;
  direction: InvoiceDirection;
  flowType: RegulatoryTransactionRequest['flowType'];
  issuedAt: number;
  dueAt: number;
  currency: string;
  functionalCurrency: string;
  originalGrossAmount: BigNum;
  netAmount: BigNum;
  indirectTaxAmount: BigNum;
  outstandingForeignAmount: BigNum;
  carryingAmountFunctional: BigNum;
  issueFxRateToFunctional: number;
  issueFxRateToUSD: number;
  indirectTaxRate: number | null;
  withholdingRate: number | null;
  inputTaxCredit: 'eligible' | 'not_eligible' | 'depends' | 'unknown';
  regulatoryStatus: GateStatus;
  regulatoryWarnings: string[];
  ruleVersionIds: string[];
  isIntercompany: boolean;
  status: InvoiceStatus;
  settlements: InvoiceSettlement[];
}

export interface SerializedInvoiceSettlement extends Omit<InvoiceSettlement, 'foreignAmount' | 'withholdingAmount' | 'functionalAmount' | 'cashAmountUSD' | 'fxGainLoss'> {
  foreignAmount: SerializedBigNum;
  withholdingAmount: SerializedBigNum;
  functionalAmount: SerializedBigNum;
  cashAmountUSD: SerializedBigNum;
  fxGainLoss: SerializedBigNum;
}

export interface SerializedTradeInvoice extends Omit<TradeInvoice, 'originalGrossAmount' | 'netAmount' | 'indirectTaxAmount' | 'outstandingForeignAmount' | 'carryingAmountFunctional' | 'settlements'> {
  originalGrossAmount: SerializedBigNum;
  netAmount: SerializedBigNum;
  indirectTaxAmount: SerializedBigNum;
  outstandingForeignAmount: SerializedBigNum;
  carryingAmountFunctional: SerializedBigNum;
  settlements: SerializedInvoiceSettlement[];
}

export interface CorporateRegistryState {
  entities: LegalEntity[];
  sites: OperatingSite[];
  ownershipEdges: OwnershipEdge[];
  sanctionsScreening: SanctionsScreeningState;
  journalEntries: JournalEntry[];
  tradeInvoices: TradeInvoice[];
  capitalAssets: AssetLifecycleRecord[];
  nextJournalSequence: number;
  accountingBaseline: 'from_inception' | 'from_migration';
}

export interface SerializedCorporateRegistryState {
  entities: LegalEntity[];
  sites: Array<Omit<OperatingSite, 'tangibleAssetsValue'> & { tangibleAssetsValue: SerializedBigNum }>;
  ownershipEdges: OwnershipEdge[];
  sanctionsScreening: SanctionsScreeningState;
  journalEntries: SerializedJournalEntry[];
  tradeInvoices: SerializedTradeInvoice[];
  capitalAssets?: SerializedAssetLifecycleRecord[];
  nextJournalSequence: number;
  accountingBaseline: 'from_inception' | 'from_migration';
}

export interface TaxEstimateInput {
  jurisdictionId: JurisdictionId;
  taxableIncome: BigNum;
  incomeCategory: CorporateTaxBand['incomeCategory'];
  qualifyingFreeZoneEvidenceConfirmed?: boolean;
  currency: string;
  asOf: string;
}

export interface SmallBusinessTaxEstimateInput {
  jurisdictionId: JurisdictionId;
  annualGrossTurnover: BigNum;
  currency: string;
  taxpayerKind: string;
  eligibilityEvidenceConfirmed: boolean;
  excludedIncomePresent: boolean;
  asOf: string;
}

export interface SmallBusinessTaxEstimateResult {
  status: 'CALCULATED' | 'REVIEW_REQUIRED' | 'NOT_ELIGIBLE';
  taxAmount: BigNum | null;
  rate: number | null;
  currency: string;
  warnings: string[];
  ruleVersionId: string | null;
}

export interface TaxEstimateResult {
  status: 'CALCULATED' | 'REVIEW_REQUIRED' | 'NO_TAXABLE_INCOME';
  taxAmount: BigNum | null;
  effectiveRate: number | null;
  currency: string;
  ruleVersionId: string | null;
  warnings: string[];
}

export interface RegulatoryTransactionRequest {
  transactionId: string;
  sellerEntityId: string;
  buyerEntityId: string;
  transactionDate: string;
  flowType: 'GOODS' | 'DIGITAL_SERVICE' | 'PHYSICAL_SERVICE' | 'ROYALTY_IP' | 'LOAN_INTEREST' | 'DIVIDEND' | 'SECURITIES_SETTLEMENT';
  grossAmount: BigNum;
  currency: string;
  isIntercompany: boolean;
  vatTreatment?: 'STANDARD' | 'ZERO_RATED' | 'EXEMPT' | 'REVERSE_CHARGE';
  vatCategory?: string;
  hsCode?: string;
  originJurisdiction?: JurisdictionId;
  destinationJurisdiction?: JurisdictionId;
  withholdingJurisdictionId?: JurisdictionId;
  incoterm?: 'EXW' | 'FCA' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP' | 'FAS' | 'FOB' | 'CFR' | 'CIF';
  dualUseFlag?: boolean;
  hasUsOriginTechnology?: boolean;
  usContentRatio?: number;
  endUserId?: string;
  transferPricingMethod?: 'CUP' | 'RPM' | 'CPM' | 'TNMM' | 'PSM';
  testedMarginPct?: number;
  armLengthLowerPct?: number;
  armLengthUpperPct?: number;
  treatyWithholdingRatePct?: number;
  treatyReliefEvidenceConfirmed?: boolean;
  beneficialOwnerEvidenceConfirmed?: boolean;
  servicePerformedInPayerJurisdiction?: boolean;
}

export interface RegulatoryModuleAssessment {
  domain: RegulatoryDomain;
  status: GateStatus;
  messages: string[];
}

export interface RegulatoryTransactionResult {
  transactionId: string;
  status: GateStatus;
  crossBorder: boolean;
  vatAmount: BigNum | null;
  vatCurrency: string;
  inputTaxCredit: 'eligible' | 'not_eligible' | 'depends' | 'unknown';
  withholdingRate: number | null;
  withholdingAmount: BigNum | null;
  withholdingCurrency: string;
  modules: RegulatoryModuleAssessment[];
  warnings: string[];
  evaluatedAt: string;
  ruleVersionIds: string[];
}

export interface CorporateStandingSnapshot {
  entityName: string;
  jurisdictionId: JurisdictionId;
  jurisdictionName: string;
  corporateTaxLabel: string;
  indirectTaxLabel: string;
  status: 'limited_coverage' | 'review_required';
  statusLabel: string;
  openItems: string[];
  ruleVersionId: string;
  activeSites: number;
  activeEntities: number;
}
