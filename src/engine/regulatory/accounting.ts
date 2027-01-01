import {
  add, div, eq, gt, gte, mulScalar, sub, subFloorZero, toNumberClamped, ZERO, type BigNum,
} from '../bigNum';
import {
  calculateInvestmentCost,
  createCapitalAssetRecord,
  validateAssetLifecycleRecord,
  type InvestmentCostCategory,
  type InvestmentCostItem,
  type InvestmentType,
} from '../capitalInvestment';
import type {
  CorporateRegistryState, JournalEntry, JournalLine, JournalSourceType,
} from './types';

export interface JournalPostResult {
  ok: boolean;
  registry: CorporateRegistryState;
  message: string;
}

export interface SimpleJournalInput {
  transactionId: string;
  entityId: string;
  description: string;
  postedAt: number;
  sourceType: JournalSourceType;
  debitAccount: string;
  creditAccount: string;
  amount: BigNum;
  currency: string;
  reference?: string;
}

export interface OperatingJournalInput {
  nonScRevenue: BigNum;
  supplyRevenue: BigNum;
  automationRevenue: BigNum;
  reinvestedInvestmentIncome: BigNum;
  nonScAccrualExpense: BigNum;
  nonScCashExpense: BigNum;
  supplyAccountingCogs: BigNum;
  supplyCashExpense: BigNum;
  distributionExpense: BigNum;
  prepaidCogs: BigNum;
  depreciation: BigNum;
  payrollExpense?: BigNum;
  payrollCashExpense?: BigNum;
  periodKey: string;
  postedAt: number;
  entityId: string;
  currency: string;
}

const MAX_JOURNAL_ENTRIES = 10_000;

function journalIsBalanced(lines: JournalLine[]): boolean {
  if (lines.length < 2 || new Set(lines.map((line) => line.currency.toUpperCase())).size !== 1) return false;
  let debit = ZERO;
  let credit = ZERO;
  for (const line of lines) {
    if (!line.accountCode.trim() || line.debit.m < 0 || line.credit.m < 0 ||
      (gt(line.debit, ZERO) && gt(line.credit, ZERO))) return false;
    debit = add(debit, line.debit);
    credit = add(credit, line.credit);
  }
  return gt(debit, ZERO) && eq(debit, credit);
}

export function appendBalancedJournal(registry: CorporateRegistryState, entry: JournalEntry): JournalPostResult {
  if (!entry.transactionId.trim() || registry.journalEntries.some((item) => item.transactionId === entry.transactionId)) {
    return { ok: false, registry, message: 'Journal transaction identifier is empty or has already been posted.' };
  }
  if (!Number.isFinite(entry.postedAt) || !journalIsBalanced(entry.lines)) {
    return { ok: false, registry, message: 'Journal entry must have a valid date and balanced non-negative lines in one currency.' };
  }
  const posted: JournalEntry = {
    ...entry,
    id: entry.id || 'journal-' + registry.nextJournalSequence,
    description: entry.description.slice(0, 240),
    lines: entry.lines.map((line) => ({ ...line, currency: line.currency.toUpperCase() })),
  };
  return {
    ok: true,
    registry: {
      ...registry,
      journalEntries: [...registry.journalEntries, posted].slice(-MAX_JOURNAL_ENTRIES),
      nextJournalSequence: registry.nextJournalSequence + 1,
    },
    message: 'Balanced journal entry posted.',
  };
}

/** Merge recurring operating activity into one balanced journal per entity and world-day. */
export function appendOrMergePeriodJournal(registry: CorporateRegistryState, entry: JournalEntry): JournalPostResult {
  if (!entry.transactionId.trim() || !entry.periodKey || !entry.entityId) {
    return { ok: false, registry, message: 'Period journal requires transaction, entity and period keys.' };
  }
  // Period journals are reused throughout the day and normally sit near the tail.
  // Search backward so repeated Wealth Core posts do not scan up to 10,000 historical entries.
  let existingIndex = -1;
  for (let index = registry.journalEntries.length - 1; index >= 0; index -= 1) {
    if (registry.journalEntries[index].transactionId === entry.transactionId) {
      existingIndex = index;
      break;
    }
  }
  if (existingIndex < 0) return appendBalancedJournal(registry, entry);
  const existing = registry.journalEntries[existingIndex];
  if (existing.entityId !== entry.entityId || existing.periodKey !== entry.periodKey) {
    return { ok: false, registry, message: 'Period journal identity does not match the existing ledger entry.' };
  }
  const accountMap = new Map<string, { accountCode: string; description: string; currency: string; debit: BigNum; credit: BigNum }>();
  for (const line of [...existing.lines, ...entry.lines]) {
    const currency = line.currency.toUpperCase();
    const key = line.accountCode + '::' + currency;
    const current = accountMap.get(key) ?? {
      accountCode: line.accountCode, description: line.description, currency, debit: ZERO, credit: ZERO,
    };
    current.debit = add(current.debit, line.debit);
    current.credit = add(current.credit, line.credit);
    accountMap.set(key, current);
  }
  const mergedLines: JournalLine[] = [];
  for (const current of accountMap.values()) {
    const debit = subFloorZero(current.debit, current.credit);
    const credit = subFloorZero(current.credit, current.debit);
    if (gt(debit, ZERO) || gt(credit, ZERO)) {
      mergedLines.push({ ...current, debit, credit });
    }
  }
  if (!journalIsBalanced(mergedLines)) {
    return { ok: false, registry, message: 'Merged daily journal failed the balancing control.' };
  }
  const updated: JournalEntry = {
    ...existing,
    postedAt: Math.max(existing.postedAt, entry.postedAt),
    description: existing.description,
    lines: mergedLines,
  };
  const journalEntries = [...registry.journalEntries];
  journalEntries[existingIndex] = updated;
  return { ok: true, registry: { ...registry, journalEntries }, message: 'Daily operating journal updated.' };
}

export interface InventoryLiquidationJournalInput {
  transactionId: string;
  entityId: string;
  description: string;
  postedAt: number;
  currency: string;
  inventoryCarryingAmount: BigNum;
  salvageProceeds: BigNum;
  writeOffLoss: BigNum;
}

/**
 * Removes inventory at historical carrying value and records salvage cash plus
 * the residual write-off as one balanced, idempotent ledger transaction.
 */
export function postInventoryLiquidationJournal(
  registry: CorporateRegistryState,
  input: InventoryLiquidationJournalInput
): JournalPostResult {
  if (
    !input.transactionId.trim() ||
    !input.entityId.trim() ||
    !input.currency.trim() ||
    !Number.isFinite(input.postedAt) ||
    input.inventoryCarryingAmount.m < 0 ||
    input.salvageProceeds.m < 0 ||
    input.writeOffLoss.m < 0 ||
    !gt(input.inventoryCarryingAmount, ZERO) ||
    !eq(add(input.salvageProceeds, input.writeOffLoss), input.inventoryCarryingAmount)
  ) {
    return { ok: false, registry, message: 'Inventory liquidation journal failed amount, identity, or balancing validation.' };
  }

  const currency = input.currency.toUpperCase();
  const lines: JournalLine[] = [];
  if (gt(input.salvageProceeds, ZERO)) {
    lines.push({
      accountCode: 'ASSET.CASH',
      description: 'Salvage proceeds from inventory liquidation',
      currency,
      debit: input.salvageProceeds,
      credit: ZERO,
    });
  }
  if (gt(input.writeOffLoss, ZERO)) {
    lines.push({
      accountCode: 'EXPENSE.INVENTORY_WRITE_OFF',
      description: 'Inventory carrying value not recovered on liquidation',
      currency,
      debit: input.writeOffLoss,
      credit: ZERO,
    });
  }
  lines.push({
    accountCode: 'ASSET.INVENTORY',
    description: 'Derecognition of liquidated inventory at historical carrying value',
    currency,
    debit: ZERO,
    credit: input.inventoryCarryingAmount,
  });

  return appendBalancedJournal(registry, {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: input.transactionId,
    postedAt: input.postedAt,
    description: input.description,
    entityId: input.entityId,
    sourceType: 'adjustment',
    lines,
  });
}

export function postSimpleJournal(registry: CorporateRegistryState, input: SimpleJournalInput): JournalPostResult {
  if (!gt(input.amount, ZERO)) return { ok: false, registry, message: 'Journal amount must be positive.' };
  const entry: JournalEntry = {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: input.transactionId,
    postedAt: input.postedAt,
    description: input.description,
    entityId: input.entityId,
    sourceType: input.sourceType,
    reference: input.reference,
    lines: [
      { accountCode: input.debitAccount, description: input.description, currency: input.currency, debit: input.amount, credit: ZERO },
      { accountCode: input.creditAccount, description: input.description, currency: input.currency, debit: ZERO, credit: input.amount },
    ],
  };
  return appendBalancedJournal(registry, entry);
}

export function postBusinessAcquisitionJournal(
  registry: CorporateRegistryState,
  transactionId: string,
  businessName: string,
  amount: BigNum,
  currency: string,
  postedAt: number,
  entityId = registry.entities[0]?.id ?? 'player-parent-entity'
): JournalPostResult {
  return postSimpleJournal(registry, {
    transactionId, entityId, description: 'Business acquisition — ' + businessName,
    postedAt, sourceType: 'business_acquisition',
    debitAccount: 'ASSET.BUSINESS_COST', creditAccount: 'ASSET.CASH',
    amount, currency,
  });
}

export interface CapitalInvestmentJournalInput {
  transactionId: string;
  entityId: string;
  description: string;
  postedAt: number;
  currency: string;
  amount: BigNum;
  investmentType: InvestmentType;
  costCategory: InvestmentCostCategory;
  assetClass: string;
  acquiredAtPeriod: string;
  capacityPerPeriod?: BigNum;
  assetAccountCode?: string;
  costItems?: InvestmentCostItem[];
  fundingSources?: Array<{ accountCode: string; amount: BigNum }>;
}

const CAPITAL_ASSET_ACCOUNTS: Record<InvestmentType, string> = {
  ACQUISITION: 'ASSET.BUSINESS_COST',
  LEVEL_UPGRADE: 'ASSET.BUSINESS_IMPROVEMENTS',
  BRANCH_EXPANSION: 'ASSET.BRANCH_CONSTRUCTION',
  TECHNICAL_UPGRADE: 'ASSET.BUSINESS_IMPROVEMENTS',
  FACILITY_EXPANSION: 'ASSET.FACILITIES',
  REPLACEMENT: 'ASSET.EQUIPMENT',
  RESEARCH_FACILITY: 'ASSET.RESEARCH_FACILITIES',
  GOODWILL_ACQUISITION: 'ASSET.GOODWILL',
  INTANGIBLE_ASSET: 'ASSET.INTANGIBLES',
};

/**
 * Central CAPEX posting path. Validates cost composition, funding source credits,
 * balanced journal and asset registration as one immutable state transition.
 */
export function postCapitalInvestmentJournal(
  registry: CorporateRegistryState,
  input: CapitalInvestmentJournalInput
): JournalPostResult {
  if (!input.transactionId.trim() || registry.capitalAssets.some((asset) =>
    asset.sourceTransactionId === input.transactionId
  )) {
    return { ok: false, registry, message: 'Capital investment transaction already has an asset record or an empty identifier.' };
  }
  if (registry.capitalAssets.length >= 10_000) {
    return { ok: false, registry, message: 'Capital asset register capacity reached; reconcile or archive assets before new CAPEX.' };
  }
  if (!Number.isFinite(input.postedAt) || !input.entityId.trim()) {
    return { ok: false, registry, message: 'Capital investment requires a valid posting date and legal entity.' };
  }

  const costItems = input.costItems ?? [{
    id: input.transactionId + ':legacy-price',
    category: input.costCategory,
    description: input.description + ' — existing simulation price basis',
    amount: input.amount,
  }];
  const cost = calculateInvestmentCost({
    currency: input.currency.toUpperCase(),
    items: costItems,
    contingencyPct: 0,
    initialWorkingCapital: ZERO,
  });
  if (!cost.ok || !cost.breakdown) {
    return { ok: false, registry, message: 'Capital investment cost validation failed: ' + cost.errors.join(' ') };
  }
  const fundingSources = input.fundingSources ?? [{
    accountCode: 'ASSET.CASH',
    amount: cost.breakdown.totalCapex,
  }];
  const fundingTotal = fundingSources.reduce((total, source) => add(total, source.amount), ZERO);
  if (!fundingSources.length || fundingSources.some((source) =>
    !source.accountCode.trim() || !gt(source.amount, ZERO)
  ) || !eq(fundingTotal, cost.breakdown.totalCapex)) {
    return { ok: false, registry, message: 'Capital investment funding credits must be positive and exactly equal total CAPEX.' };
  }

  const asset = createCapitalAssetRecord({
    id: 'capital-asset-' + registry.nextJournalSequence,
    investmentId: input.transactionId,
    ownerEntityId: input.entityId,
    assetClass: input.assetClass,
    currency: input.currency,
    capitalizedCost: cost.breakdown.totalCapex,
    capacityPerPeriod: input.capacityPerPeriod,
    investmentType: input.investmentType,
    sourceTransactionId: input.transactionId,
    acquiredAtPeriod: input.acquiredAtPeriod,
  });
  const assetErrors = validateAssetLifecycleRecord(asset);
  if (assetErrors.length) {
    return { ok: false, registry, message: 'Capital asset validation failed: ' + assetErrors.join(' ') };
  }

  const description = input.description.slice(0, 240);
  const lines: JournalLine[] = [{
    accountCode: input.assetAccountCode ?? CAPITAL_ASSET_ACCOUNTS[input.investmentType],
    description,
    currency: input.currency.toUpperCase(),
    debit: cost.breakdown.totalCapex,
    credit: ZERO,
  }];
  for (const source of fundingSources) {
    lines.push({
      accountCode: source.accountCode,
      description: description + ' — funding source',
      currency: input.currency.toUpperCase(),
      debit: ZERO,
      credit: source.amount,
    });
  }
  const entry: JournalEntry = {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: input.transactionId,
    postedAt: input.postedAt,
    description,
    entityId: input.entityId,
    sourceType: input.investmentType === 'ACQUISITION' ? 'business_acquisition' : 'capital_investment',
    reference: input.investmentType,
    lines,
  };
  const journal = appendBalancedJournal(registry, entry);
  if (!journal.ok) return journal;
  return {
    ok: true,
    registry: {
      ...journal.registry,
      capitalAssets: [...journal.registry.capitalAssets, asset],
    },
    message: 'Capital investment journal posted and asset registered.',
  };
}

export function postOperatingPeriodJournal(
  registry: CorporateRegistryState,
  input: OperatingJournalInput
): JournalPostResult {
  const revenueOperating = add(input.nonScRevenue, input.supplyRevenue);
  const revenueTotal = add(revenueOperating, input.automationRevenue);
  const payrollExpense = input.payrollExpense ?? ZERO;
  const payrollCashExpense = input.payrollCashExpense ?? ZERO;
  const cashExpenses = add(add(input.nonScCashExpense, payrollCashExpense), input.supplyCashExpense);
  const functionalCurrency = input.currency.toUpperCase();
  const lines: JournalLine[] = [];
  const addLine = (accountCode: string, description: string, debit: BigNum, credit: BigNum) => {
    if (gt(debit, ZERO) || gt(credit, ZERO)) {
      lines.push({ accountCode, description, currency: functionalCurrency, debit, credit });
    }
  };

  addLine('ASSET.CASH', 'Operating cash receipts for ' + input.periodKey, revenueTotal, ZERO);
  addLine('ASSET.CASH', 'Operating cash payments for ' + input.periodKey, ZERO, cashExpenses);
  addLine('EXPENSE.OPERATING', 'Operating and corporate expenses excluding separately classified payroll', input.nonScAccrualExpense, ZERO);
  addLine('EXPENSE.PAYROLL', 'Payroll and loaded workforce cost pool', payrollExpense, ZERO);
  addLine('EXPENSE.COGS', 'Recognised supply-chain cost of goods sold', input.supplyAccountingCogs, ZERO);
  addLine('EXPENSE.DISTRIBUTION', 'Supply-chain distribution costs', input.distributionExpense, ZERO);
  addLine('REVENUE.OPERATING', 'Business and service revenue', ZERO, revenueOperating);
  addLine('REVENUE.AUTOMATION', 'Automation revenue', ZERO, input.automationRevenue);
  addLine('ASSET.INVESTMENTS', 'Dividend yield reinvested into investment principal', input.reinvestedInvestmentIncome, ZERO);
  addLine('REVENUE.INVESTMENT', 'Investment income reinvested', ZERO, input.reinvestedInvestmentIncome);
  addLine('ASSET.INVENTORY', 'Release of prepaid inventory cost on sale', ZERO, input.prepaidCogs);
  addLine('ASSET.ACCUMULATED_DEPRECIATION', 'Accumulated depreciation', ZERO, input.depreciation);

  if (!lines.length) return { ok: true, registry, message: 'No operating movement to journal.' };
  const entry: JournalEntry = {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: 'operating-close:' + input.entityId + ':' + input.periodKey,
    postedAt: input.postedAt,
    description: 'Daily operating close — ' + input.periodKey,
    entityId: input.entityId,
    sourceType: 'operating_close',
    periodKey: input.periodKey,
    lines,
  };
  const result = appendOrMergePeriodJournal(registry, entry);
  return result;
}

export function postMigrationOpeningBalance(
  registry: CorporateRegistryState,
  entityId: string,
  openingCash: BigNum,
  currency: string,
  postedAt: number
): JournalPostResult {
  if (!gt(openingCash, ZERO)) {
    return {
      ok: true,
      registry: { ...registry, accountingBaseline: 'from_migration' },
      message: 'Migration accounting baseline recorded; no cash opening journal was required.',
    };
  }
  const result = appendBalancedJournal(registry, {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: 'opening-balance:' + entityId,
    postedAt,
    description: 'Migration opening balance — cash and opening equity only',
    entityId,
    sourceType: 'opening_balance',
    lines: [
      { accountCode: 'ASSET.CASH', description: 'Legacy game treasury cash at migration', currency, debit: openingCash, credit: ZERO },
      { accountCode: 'EQUITY.OPENING_BALANCE', description: 'Opening balance counterpart; legacy assets and liabilities are not reconstructed', currency, debit: ZERO, credit: openingCash },
    ],
  });
  return result.ok
    ? { ...result, registry: { ...result.registry, accountingBaseline: 'from_migration' } }
    : result;
}

export interface TrialBalanceLine {
  accountCode: string;
  currency: string;
  debit: BigNum;
  credit: BigNum;
  debitBalance: BigNum;
  creditBalance: BigNum;
}

export function getTrialBalance(registry: CorporateRegistryState, entityId?: string): TrialBalanceLine[] {
  const totals = new Map<string, { accountCode: string; currency: string; debit: BigNum; credit: BigNum }>();
  for (const entry of registry.journalEntries) {
    if (entityId && entry.entityId !== entityId) continue;
    for (const line of entry.lines) {
      const currency = line.currency.toUpperCase();
      const key = line.accountCode + '::' + currency;
      const current = totals.get(key) ?? { accountCode: line.accountCode, currency, debit: ZERO, credit: ZERO };
      current.debit = add(current.debit, line.debit);
      current.credit = add(current.credit, line.credit);
      totals.set(key, current);
    }
  }
  return [...totals.values()].map((item) => ({
    ...item,
    debitBalance: subFloorZero(item.debit, item.credit),
    creditBalance: subFloorZero(item.credit, item.debit),
  })).sort((a, b) => a.currency.localeCompare(b.currency) || a.accountCode.localeCompare(b.accountCode));
}

export interface IncomeStatement {
  currency: string;
  revenue: BigNum;
  expenses: BigNum;
  netIncome: BigNum;
}

export function getIncomeStatement(registry: CorporateRegistryState, entityId?: string, fromDate?: number, toDate = Number.POSITIVE_INFINITY): IncomeStatement[] {
  const balances = new Map<string, IncomeStatement>();
  for (const entry of registry.journalEntries) {
    if (entityId && entry.entityId !== entityId) continue;
    if (entry.postedAt < (fromDate ?? 0) || entry.postedAt > toDate) continue;
    for (const line of entry.lines) {
      if (!line.accountCode.startsWith('REVENUE.') &&
        !line.accountCode.startsWith('EXPENSE.') &&
        !line.accountCode.startsWith('COGS.') &&
        !line.accountCode.startsWith('FX.')) continue;
      const currency = line.currency.toUpperCase();
      const current = balances.get(currency) ?? { currency, revenue: ZERO, expenses: ZERO, netIncome: ZERO };
      if (line.accountCode.startsWith('REVENUE.') || line.accountCode === 'FX.GAIN') {
        current.revenue = add(current.revenue, line.credit);
        current.expenses = add(current.expenses, line.debit);
      } else if (line.accountCode === 'FX.LOSS') {
        current.expenses = add(current.expenses, line.debit);
        current.revenue = add(current.revenue, line.credit);
      } else {
        current.expenses = add(current.expenses, line.debit);
        current.revenue = add(current.revenue, line.credit);
      }
      current.netIncome = sub(current.revenue, current.expenses);
      balances.set(currency, current);
    }
  }
  return [...balances.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface BalanceSheet {
  currency: string;
  assets: BigNum;
  liabilities: BigNum;
  equity: BigNum;
  retainedEarnings: BigNum;
  balanced: boolean;
}

export function getBalanceSheet(registry: CorporateRegistryState, entityId?: string, asOf = Number.POSITIVE_INFINITY): BalanceSheet[] {
  const currencies = new Map<string, { assets: BigNum; liabilities: BigNum; equity: BigNum }>();
  for (const entry of registry.journalEntries) {
    if (entityId && entry.entityId !== entityId) continue;
    if (entry.postedAt > asOf) continue;
    for (const line of entry.lines) {
      const code = line.accountCode;
      if (!code.startsWith('ASSET.') && !code.startsWith('LIABILITY.') && !code.startsWith('EQUITY.')) continue;
      const currency = line.currency.toUpperCase();
      const current = currencies.get(currency) ?? { assets: ZERO, liabilities: ZERO, equity: ZERO };
      if (code.startsWith('ASSET.')) current.assets = add(current.assets, sub(line.debit, line.credit));
      else if (code.startsWith('LIABILITY.')) current.liabilities = add(current.liabilities, sub(line.credit, line.debit));
      else current.equity = add(current.equity, sub(line.credit, line.debit));
      currencies.set(currency, current);
    }
  }
  const income = getIncomeStatement(registry, entityId, undefined, asOf);
  return [...currencies.entries()].map(([currency, totals]) => {
    const retained = income.find((item) => item.currency === currency)?.netIncome ?? ZERO;
    const equity = add(totals.equity, retained);
    return {
      currency, assets: totals.assets, liabilities: totals.liabilities,
      equity, retainedEarnings: retained,
      balanced: eq(totals.assets, add(totals.liabilities, equity)),
    };
  }).sort((a, b) => a.currency.localeCompare(b.currency));
}

export function getJournalIntegrity(registry: CorporateRegistryState): { entries: number; invalidEntries: string[] } {
  const invalidEntries: string[] = [];
  for (const entry of registry.journalEntries) {
    if (!journalIsBalanced(entry.lines)) invalidEntries.push(entry.transactionId);
  }
  return { entries: registry.journalEntries.length, invalidEntries };
}

export {
  consolidateGroupStatements,
  evaluateArchetypeUnitEconomics,
  sumArchetypeOperatingCosts,
  type ArchetypeCostDrivers,
  type ConsolidatedGroupStatement,
  type ConsolidationEliminations,
  type EntityOperatingStatement,
  type EvaluateArchetypeEconomicsInput,
  type IntercompanyTransaction,
  type SeparatedFinancialMetrics,
} from './unitEconomicsConsolidation';
