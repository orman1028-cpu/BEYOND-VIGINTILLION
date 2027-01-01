import { add, div, eq, gt, gte, min, mulScalar, sub, subFloorZero, toNumberClamped, ZERO } from '../bigNum';
import { appendBalancedJournal } from './accounting';
import type {
  CorporateRegistryState, GateStatus, RegulatoryTransactionResult, TradeInvoice, InvoiceSettlement,
  InvoiceDirection, JournalEntry, JournalLine, JurisdictionId,
} from './types';

export interface IssueTradeInvoiceInput {
  id: string;
  invoiceNumber: string;
  entityId: string;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyJurisdiction: JurisdictionId;
  direction: InvoiceDirection;
  flowType: TradeInvoice['flowType'];
  issuedAt: number;
  dueAt: number;
  currency: string;
  functionalCurrency: string;
  netAmount: import('../bigNum').BigNum;
  indirectTaxAmount: import('../bigNum').BigNum;
  indirectTaxRate: number | null;
  withholdingRate: number | null;
  fxRateToFunctional: number;
  fxRateToUSD: number;
  regulatoryResult: RegulatoryTransactionResult;
  complianceAcknowledged: boolean;
  isIntercompany: boolean;
}

export interface TradeInvoiceActionResult {
  ok: boolean;
  registry: CorporateRegistryState;
  invoice?: TradeInvoice;
  message: string;
}

function validPositiveRate(rate: number): boolean {
  return Number.isFinite(rate) && rate > 0 && rate < 1_000_000_000;
}

export function issueTradeInvoice(
  registry: CorporateRegistryState,
  input: IssueTradeInvoiceInput
): TradeInvoiceActionResult {
  if (!input.id.trim() || registry.tradeInvoices.some((invoice) => invoice.id === input.id)) {
    return { ok: false, registry, message: 'Invoice identifier is empty or already exists.' };
  }
  const entity = registry.entities.find((item) => item.id === input.entityId && item.isActive);
  const counterparty = registry.entities.find((item) => item.id === input.counterpartyId && item.isActive);
  if (!entity || !counterparty) return { ok: false, registry, message: 'Trading entity or counterparty is not active.' };
  if (input.regulatoryResult.status === 'BLOCK' || input.regulatoryResult.status === 'FREEZE_FUNDS') {
    return { ok: false, registry, message: 'The regulatory gate blocks this invoice. Do not proceed with the transaction.' };
  }
  if ((input.regulatoryResult.status === 'REVIEW' || input.regulatoryResult.status === 'ALLOW_WITH_OBLIGATION') && !input.complianceAcknowledged) {
    return { ok: false, registry, message: 'Regulatory review or obligations must be explicitly acknowledged before issuing.' };
  }
  if (!validPositiveRate(input.fxRateToFunctional) || !validPositiveRate(input.fxRateToUSD)) {
    return { ok: false, registry, message: 'Both functional-currency and USD exchange rates must be explicit positive values.' };
  }
  if (!gt(input.netAmount, ZERO) || input.indirectTaxAmount.m < 0 ||
    !Number.isFinite(input.issuedAt) || !Number.isFinite(input.dueAt) || input.dueAt < input.issuedAt) {
    return { ok: false, registry, message: 'Invoice dates or amounts are invalid.' };
  }
  if (input.currency.toUpperCase() === '' || input.functionalCurrency.toUpperCase() !== entity.functionalCurrency.toUpperCase()) {
    return { ok: false, registry, message: 'Invoice currency or entity functional currency is inconsistent.' };
  }
  const gross = add(input.netAmount, input.indirectTaxAmount);
  if (!gt(gross, ZERO)) return { ok: false, registry, message: 'Invoice gross amount must be positive.' };
  const netFunctional = mulScalar(input.netAmount, input.fxRateToFunctional);
  const taxFunctional = mulScalar(input.indirectTaxAmount, input.fxRateToFunctional);
  const grossFunctional = add(netFunctional, taxFunctional);
  const description = 'Trade invoice ' + input.invoiceNumber + ' — ' + input.counterpartyName;
  const lines = input.direction === 'receivable'
    ? [
        { accountCode: 'ASSET.TRADE_RECEIVABLE', description, currency: input.functionalCurrency, debit: grossFunctional, credit: ZERO },
        { accountCode: 'REVENUE.TRADE', description, currency: input.functionalCurrency, debit: ZERO, credit: netFunctional },
        { accountCode: 'LIABILITY.VAT_PAYABLE', description: 'Output VAT/GST', currency: input.functionalCurrency, debit: ZERO, credit: taxFunctional },
      ]
    : [
        { accountCode: 'EXPENSE.TRADE_PURCHASE', description, currency: input.functionalCurrency, debit: netFunctional, credit: ZERO },
        { accountCode: input.regulatoryResult.inputTaxCredit === 'eligible' ? 'ASSET.INPUT_VAT_CREDIT'
          : input.regulatoryResult.inputTaxCredit === 'not_eligible' ? 'EXPENSE.NON_RECOVERABLE_VAT' : 'ASSET.INPUT_VAT_PENDING',
          description: input.regulatoryResult.inputTaxCredit === 'eligible' ? 'Recoverable input VAT/GST'
            : input.regulatoryResult.inputTaxCredit === 'not_eligible' ? 'Non-recoverable input VAT/GST expense'
              : 'Input VAT/GST pending eligibility evidence', currency: input.functionalCurrency, debit: taxFunctional, credit: ZERO },
        { accountCode: 'LIABILITY.TRADE_PAYABLE', description, currency: input.functionalCurrency, debit: ZERO, credit: grossFunctional },
      ];
  const journal: JournalEntry = {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: 'invoice-issue:' + input.id,
    postedAt: input.issuedAt,
    description,
    entityId: entity.id,
    sourceType: 'invoice_issue',
    reference: input.invoiceNumber,
    foreignCurrency: input.currency.toUpperCase(),
    foreignAmount: gross,
    fxRateToFunctional: input.fxRateToFunctional,
    lines,
  };
  const posted = appendBalancedJournal(registry, journal);
  if (!posted.ok) return { ok: false, registry, message: posted.message };
  const invoice: TradeInvoice = {
    id: input.id,
    invoiceNumber: input.invoiceNumber,
    entityId: entity.id,
    counterpartyId: counterparty.id,
    counterpartyName: input.counterpartyName,
    counterpartyJurisdiction: input.counterpartyJurisdiction,
    direction: input.direction,
    flowType: input.flowType,
    issuedAt: input.issuedAt,
    dueAt: input.dueAt,
    currency: input.currency.toUpperCase(),
    functionalCurrency: input.functionalCurrency.toUpperCase(),
    originalGrossAmount: gross,
    netAmount: input.netAmount,
    indirectTaxAmount: input.indirectTaxAmount,
    outstandingForeignAmount: gross,
    carryingAmountFunctional: grossFunctional,
    issueFxRateToFunctional: input.fxRateToFunctional,
    issueFxRateToUSD: input.fxRateToUSD,
    indirectTaxRate: input.indirectTaxRate,
    withholdingRate: input.withholdingRate,
    inputTaxCredit: input.regulatoryResult.inputTaxCredit,
    regulatoryStatus: input.regulatoryResult.status,
    regulatoryWarnings: [...input.regulatoryResult.warnings, ...input.regulatoryResult.modules.flatMap((item) => item.messages)],
    ruleVersionIds: [...input.regulatoryResult.ruleVersionIds],
    isIntercompany: input.isIntercompany,
    status: 'open',
    settlements: [],
  };
  return {
    ok: true,
    registry: { ...posted.registry, tradeInvoices: [...posted.registry.tradeInvoices, invoice] },
    invoice,
    message: 'Invoice issued and posted to the entity subledger.',
  };
}

export interface SettleTradeInvoiceInput {
  invoiceId: string;
  transactionId: string;
  settledAt: number;
  foreignAmount: import('../bigNum').BigNum;
  withholdingAmount: import('../bigNum').BigNum;
  fxRateToFunctional: number;
  fxRateToUSD: number;
}

export interface SettleTradeInvoiceResult {
  ok: boolean;
  registry: CorporateRegistryState;
  cashDeltaUSD: import('../bigNum').BigNum;
  fxGainLoss: import('../bigNum').BigNum;
  message: string;
}

export function settleTradeInvoice(
  registry: CorporateRegistryState,
  input: SettleTradeInvoiceInput
): SettleTradeInvoiceResult {
  const invoice = registry.tradeInvoices.find((item) => item.id === input.invoiceId);
  if (!invoice || invoice.status === 'settled' || invoice.status === 'void') {
    return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'Invoice is unavailable or already settled.' };
  }
  if (!Number.isFinite(input.settledAt) || !validPositiveRate(input.fxRateToFunctional) || !validPositiveRate(input.fxRateToUSD)) {
    return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'Settlement date and both current exchange rates must be valid.' };
  }
  if (!gt(input.foreignAmount, ZERO) || gt(input.foreignAmount, invoice.outstandingForeignAmount)) {
    return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'Settlement amount must be positive and no greater than the outstanding foreign balance.' };
  }
  if (input.withholdingAmount.m < 0 || gt(input.withholdingAmount, input.foreignAmount)) {
    return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'Withholding amount is invalid.' };
  }
  if (gt(input.withholdingAmount, ZERO)) {
    if (invoice.withholdingRate === null || invoice.withholdingRate === undefined) {
      return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'No withholding baseline is configured for this payment type.' };
    }
    const maximumWithholding = mulScalar(input.foreignAmount, invoice.withholdingRate);
    if (gt(input.withholdingAmount, maximumWithholding)) {
      return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: 'Withholding exceeds the loaded domestic-law baseline. Treaty or special relief requires a separate documented review.' };
    }
  }
  const portion = gte(input.foreignAmount, invoice.outstandingForeignAmount)
    ? 1
    : Math.min(1, Math.max(0, toNumberClamped(div(input.foreignAmount, invoice.outstandingForeignAmount))));
  const carryingPart = gte(input.foreignAmount, invoice.outstandingForeignAmount)
    ? invoice.carryingAmountFunctional
    : mulScalar(invoice.carryingAmountFunctional, portion);
  const cashForeign = subFloorZero(input.foreignAmount, input.withholdingAmount);
  const cashFunctional = mulScalar(cashForeign, input.fxRateToFunctional);
  const withholdingFunctional = mulScalar(input.withholdingAmount, input.fxRateToFunctional);
  const receivedFunctional = add(cashFunctional, withholdingFunctional);
  const difference = sub(receivedFunctional, carryingPart);
  const fxGain = invoice.direction === 'receivable'
    ? (gt(difference, ZERO) ? difference : ZERO)
    : (gt(difference, ZERO) ? ZERO : subFloorZero(ZERO, difference));
  const fxLoss = invoice.direction === 'receivable'
    ? (gt(difference, ZERO) ? ZERO : subFloorZero(ZERO, difference))
    : (gt(difference, ZERO) ? difference : ZERO);

  const lines: JournalLine[] = [];
  const addLine = (accountCode: string, description: string, debit: import('../bigNum').BigNum, credit: import('../bigNum').BigNum) => {
    if (gt(debit, ZERO) || gt(credit, ZERO)) {
      lines.push({ accountCode, description, currency: invoice.functionalCurrency, debit, credit });
    }
  };
  if (invoice.direction === 'receivable') {
    addLine('ASSET.CASH', 'Customer cash received', cashFunctional, ZERO);
    addLine('ASSET.WHT_RECEIVABLE', 'Tax withheld by customer; retain certificate evidence', withholdingFunctional, ZERO);
    addLine('EXPENSE.FX_LOSS', 'Foreign exchange settlement loss', fxLoss, ZERO);
    addLine('ASSET.TRADE_RECEIVABLE', 'Clear invoice carrying amount', ZERO, carryingPart);
    addLine('REVENUE.FX_GAIN', 'Foreign exchange settlement gain', ZERO, fxGain);
  } else {
    addLine('LIABILITY.TRADE_PAYABLE', 'Clear supplier payable carrying amount', carryingPart, ZERO);
    addLine('ASSET.CASH', 'Cash paid to supplier', ZERO, cashFunctional);
    addLine('LIABILITY.WHT_PAYABLE', 'Withholding payable to local tax authority', ZERO, withholdingFunctional);
    addLine('EXPENSE.FX_LOSS', 'Foreign exchange settlement loss', fxLoss, ZERO);
    addLine('REVENUE.FX_GAIN', 'Foreign exchange settlement gain', ZERO, fxGain);
  }
  const journal: JournalEntry = {
    id: 'journal-' + registry.nextJournalSequence,
    transactionId: input.transactionId,
    postedAt: input.settledAt,
    description: 'Settlement — ' + invoice.invoiceNumber,
    entityId: invoice.entityId,
    sourceType: 'invoice_settlement',
    reference: invoice.invoiceNumber,
    foreignCurrency: invoice.currency,
    foreignAmount: input.foreignAmount,
    fxRateToFunctional: input.fxRateToFunctional,
    lines,
  };
  const posted = appendBalancedJournal(registry, journal);
  if (!posted.ok) return { ok: false, registry, cashDeltaUSD: ZERO, fxGainLoss: ZERO, message: posted.message };

  const outstandingForeign = subFloorZero(invoice.outstandingForeignAmount, input.foreignAmount);
  const carryingRemaining = subFloorZero(invoice.carryingAmountFunctional, carryingPart);
  const settlement: InvoiceSettlement = {
    id: 'settlement-' + posted.registry.nextJournalSequence,
    transactionId: input.transactionId,
    settledAt: input.settledAt,
    foreignAmount: input.foreignAmount,
    withholdingAmount: input.withholdingAmount,
    functionalAmount: receivedFunctional,
    cashAmountUSD: mulScalar(cashForeign, input.fxRateToUSD),
    fxGainLoss: sub(fxGain, fxLoss),
    fxRateToFunctional: input.fxRateToFunctional,
    fxRateToUSD: input.fxRateToUSD,
  };
  const updatedInvoice: TradeInvoice = {
    ...invoice,
    outstandingForeignAmount: outstandingForeign,
    carryingAmountFunctional: carryingRemaining,
    status: gt(outstandingForeign, ZERO) ? 'partially_paid' : 'settled',
    settlements: [...invoice.settlements, settlement],
  };
  const tradeInvoices = posted.registry.tradeInvoices.map((item) =>
    item.id === invoice.id ? updatedInvoice : item
  );
  const cashUsd = mulScalar(cashForeign, input.fxRateToUSD);
  const cashDeltaUSD = invoice.direction === 'receivable' ? cashUsd : sub(ZERO, cashUsd);
  return {
    ok: true,
    registry: { ...posted.registry, tradeInvoices },
    cashDeltaUSD,
    fxGainLoss: settlement.fxGainLoss,
    message: gt(outstandingForeign, ZERO) ? 'Partial invoice settlement posted.' : 'Invoice fully settled and posted.',
  };
}
