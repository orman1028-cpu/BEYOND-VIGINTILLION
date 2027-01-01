import { add, div, fromNumber, gt, min, mulScalar, subFloorZero, toNumberClamped, ZERO, type BigNum } from '../bigNum';
import { getJurisdictionRule } from './rulebook';
import { evaluateOwnershipGraph } from './ownership';
import type {
  CorporateRegistryState, CorporateStandingSnapshot, GateStatus, JurisdictionRuleVersion, JurisdictionId,
  RegulatoryDomain, RegulatoryModuleAssessment, RegulatoryTransactionRequest, RegulatoryTransactionResult,
  TaxEstimateInput, TaxEstimateResult, SmallBusinessTaxEstimateInput, SmallBusinessTaxEstimateResult,
} from './types';

const DOMAIN_LABELS: Record<RegulatoryDomain, string> = {
  sanctions: 'Sanctions screening',
  exportControl: 'Export controls and dual-use licensing',
  foreignInvestment: 'Foreign ownership and local licensing',
  customs: 'Customs tariffs and rules of origin',
  transferPricing: 'Transfer-pricing comparables',
  indirectTax: 'VAT/GST and sales-tax treatment',
  labor: 'Local payroll and employment rules',
  directTax: 'Corporate income-tax details',
  permanentEstablishment: 'Permanent-establishment rules',
  treatyWithholding: 'Tax treaties and withholding tax',
  pillarTwo: 'Global minimum-tax safe harbours',
};
const STATUS_RANK: Record<GateStatus, number> = {
  NOT_APPLICABLE: 0, ALLOW: 1, ALLOW_WITH_OBLIGATION: 2, REVIEW: 3, FREEZE_FUNDS: 4, BLOCK: 5,
};
const combineStatus = (statuses: GateStatus[]): GateStatus =>
  statuses.reduce((best, current) => STATUS_RANK[current] > STATUS_RANK[best] ? current : best, 'NOT_APPLICABLE');
const assessment = (domain: RegulatoryDomain, status: GateStatus, ...messages: string[]): RegulatoryModuleAssessment =>
  ({ domain, status, messages });
const resolveRule = (id: JurisdictionId, date: string): JurisdictionRuleVersion | null => getJurisdictionRule(id, date);

export function calculateCorporateTaxEstimate(input: TaxEstimateInput): TaxEstimateResult {
  const rule = resolveRule(input.jurisdictionId, input.asOf);
  if (!rule) return { status: 'REVIEW_REQUIRED', taxAmount: null, effectiveRate: null, currency: input.currency, ruleVersionId: null, warnings: ['No active jurisdiction rule version exists for this date.'] };
  if (input.currency.toUpperCase() !== rule.currency) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, effectiveRate: null, currency: input.currency, ruleVersionId: rule.versionId, warnings: ['Taxable income must be converted to the jurisdiction functional currency before local thresholds are applied.'] };
  }
  if (!gt(input.taxableIncome, ZERO)) {
    return { status: 'NO_TAXABLE_INCOME', taxAmount: ZERO, effectiveRate: 0, currency: input.currency, ruleVersionId: rule.versionId, warnings: ['No positive taxable income was supplied. Loss carryforwards and deferred tax are not calculated here.'] };
  }
  if (input.incomeCategory === 'qualifying_free_zone' && input.qualifyingFreeZoneEvidenceConfirmed !== true) {
    return {
      status: 'REVIEW_REQUIRED',
      taxAmount: null,
      effectiveRate: null,
      currency: input.currency,
      ruleVersionId: rule.versionId,
      warnings: ['Qualifying Free Zone Person and qualifying-income evidence must be confirmed before the 0% regime can be applied.'],
    };
  }
  const applicable = rule.corporateTaxBands
    .filter((band) => band.incomeCategory === input.incomeCategory)
    .sort((a, b) => a.minimumInclusive - b.minimumInclusive);
  if (!applicable.length) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, effectiveRate: null, currency: input.currency, ruleVersionId: rule.versionId, warnings: ['Income category is not covered by the current rule version.'] };
  }
  let tax = ZERO;
  let coveredBase = ZERO;
  for (const band of applicable) {
    const upper = band.maximumExclusive === null ? input.taxableIncome : min(input.taxableIncome, fromNumber(band.maximumExclusive));
    const segment = subFloorZero(upper, fromNumber(band.minimumInclusive));
    if (gt(segment, ZERO)) {
      tax = add(tax, mulScalar(segment, band.rate));
      coveredBase = add(coveredBase, segment);
    }
  }
  if (!gt(coveredBase, ZERO)) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, effectiveRate: null, currency: input.currency, ruleVersionId: rule.versionId, warnings: ['No applicable taxable-income band matched the supplied amount.'] };
  }
  const warnings = [...rule.corporateTaxNotes];
  if (input.jurisdictionId === 'ID') warnings.push('Eligible SME, public-company and sector-specific incentives are not applied.');
  if (input.jurisdictionId === 'US') warnings.push('State and local corporate income taxes are excluded.');
  if (input.jurisdictionId === 'SG') warnings.push('The conditional YA 2026 rebate and partial tax exemption are excluded.');
  if (input.jurisdictionId === 'CN') warnings.push('High and New Technology Enterprise and small-low-profit enterprise incentives are excluded.');
  return {
    status: 'CALCULATED',
    taxAmount: tax,
    effectiveRate: toNumberClamped(div(tax, input.taxableIncome)),
    currency: input.currency,
    ruleVersionId: rule.versionId,
    warnings,
  };
}

export function calculateSmallBusinessFinalTaxEstimate(input: SmallBusinessTaxEstimateInput): SmallBusinessTaxEstimateResult {
  const rule = resolveRule(input.jurisdictionId, input.asOf);
  const regime = rule?.taxAdjustments?.smallBusinessFinalTax;
  if (!rule || !regime) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, rate: null, currency: input.currency, warnings: ['No small-business final-tax regime is configured for this jurisdiction and date.'], ruleVersionId: rule?.versionId ?? null };
  }
  if (input.currency.toUpperCase() !== regime.currency || input.currency.toUpperCase() !== rule.currency) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, rate: null, currency: input.currency, warnings: ['Turnover must be expressed in the jurisdiction currency before applying the annual threshold.'], ruleVersionId: rule.versionId };
  }
  if (!regime.eligibleTaxpayerKinds.includes(input.taxpayerKind) || gt(input.annualGrossTurnover, fromNumber(regime.annualGrossTurnoverCap)) || input.excludedIncomePresent) {
    return { status: 'NOT_ELIGIBLE', taxAmount: null, rate: null, currency: input.currency, warnings: ['The taxpayer kind, turnover ceiling or excluded-income conditions do not satisfy the loaded final-tax regime.'], ruleVersionId: rule.versionId };
  }
  if (!input.eligibilityEvidenceConfirmed) {
    return { status: 'REVIEW_REQUIRED', taxAmount: null, rate: null, currency: input.currency, warnings: regime.exclusions, ruleVersionId: rule.versionId };
  }
  return {
    status: 'CALCULATED',
    taxAmount: mulScalar(
      subFloorZero(
        input.annualGrossTurnover,
        fromNumber(regime.turnoverAllowanceByTaxpayerKind?.[input.taxpayerKind] ?? 0)
      ),
      regime.rate
    ),
    rate: regime.rate,
    currency: input.currency,
    warnings: ['Final tax is calculated on the eligible gross-turnover base after taxpayer-specific allowance, not accounting profit. Eligibility, taxpayer registration date, legacy transition and remaining utilization conditions must be documented.'],
    ruleVersionId: rule.versionId,
  };
}

export function calculateTaxableIncomeWithAddbacks(
  jurisdictionId: JurisdictionId,
  accountingProfit: BigNum,
  nonDeductibleExpenses: Array<{ category: string; amount: BigNum }>,
  asOf: string
): { taxableIncomeBeforeOtherAdjustments: BigNum; addbacks: BigNum; warnings: string[]; ruleVersionId: string | null } {
  const rule = resolveRule(jurisdictionId, asOf);
  if (!rule) return { taxableIncomeBeforeOtherAdjustments: accountingProfit, addbacks: ZERO, warnings: ['No active tax adjustment rule is available.'], ruleVersionId: null };
  const nonDeductible = new Set((rule.taxAdjustments?.nonDeductibleExpenseCategories ?? []).map((item) => item.toLowerCase()));
  let addbacks = ZERO;
  const warnings: string[] = [];
  for (const item of nonDeductibleExpenses) {
    if (nonDeductible.has(item.category.toLowerCase()) && gt(item.amount, ZERO)) {
      addbacks = add(addbacks, item.amount);
      warnings.push('Added back non-deductible expense category: ' + item.category + '.');
    }
  }
  return {
    taxableIncomeBeforeOtherAdjustments: add(accountingProfit, addbacks),
    addbacks,
    warnings,
    ruleVersionId: rule.versionId,
  };
}

export interface EmployerCostResult {
  status: 'CALCULATED' | 'REVIEW_REQUIRED';
  loadedCost: BigNum | null;
  currency: string;
  warnings: string[];
}

export function calculateEmployerLoadedCost(
  jurisdictionId: JurisdictionId,
  grossSalary: BigNum,
  currency: string,
  asOf: string
): EmployerCostResult {
  const rule = resolveRule(jurisdictionId, asOf);
  if (!rule || rule.currency !== currency.toUpperCase()) {
    return { status: 'REVIEW_REQUIRED', loadedCost: null, currency, warnings: ['Currency conversion or current jurisdiction rule is missing.'] };
  }
  if (rule.moduleCoverage.labor !== 'verified') {
    return { status: 'REVIEW_REQUIRED', loadedCost: null, currency, warnings: ['Employer contributions, minimum wages, ceilings and local employment obligations are not fully loaded.'] };
  }
  return { status: 'REVIEW_REQUIRED', loadedCost: null, currency, warnings: ['Payroll rule coverage is marked for review; no unsupported multiplier was applied.'] };
}

export function evaluatePillarTwoScope(
  consolidatedRevenueEURByFiscalYear: number[]
): { inScope: boolean; qualifyingYears: number; reason: string } {
  const values = consolidatedRevenueEURByFiscalYear.slice(-4);
  const qualifyingYears = values.filter((value) => Number.isFinite(value) && value >= 750_000_000).length;
  const inScope = values.length >= 4 && qualifyingYears >= 2;
  return {
    inScope,
    qualifyingYears,
    reason: inScope
      ? 'Consolidated revenue reached EUR 750 million in at least two of the four tested fiscal years.'
      : 'The two-out-of-four-year EUR 750 million threshold has not been demonstrated by the supplied history.',
  };
}

export function evaluateRegulatoryTransaction(
  registry: CorporateRegistryState,
  request: RegulatoryTransactionRequest
): RegulatoryTransactionResult {
  const warnings: string[] = [];
  const modules: RegulatoryModuleAssessment[] = [];
  const seller = registry.entities.find((entity) => entity.id === request.sellerEntityId);
  const buyer = registry.entities.find((entity) => entity.id === request.buyerEntityId);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(request.transactionDate) &&
    Number.isFinite(Date.parse(request.transactionDate + 'T00:00:00Z'));
  if (!seller || !buyer || !validDate || request.grossAmount.m < 0) {
    const message = !seller || !buyer ? 'Seller or buyer legal entity is missing.' : 'Transaction date or amount is invalid.';
    return {
      transactionId: request.transactionId, status: 'BLOCK', crossBorder: false, vatAmount: null,
      vatCurrency: request.currency, inputTaxCredit: 'unknown', withholdingRate: null, withholdingAmount: null, withholdingCurrency: request.currency,
      modules: [assessment('sanctions', 'BLOCK', message)], warnings: [message],
      evaluatedAt: new Date().toISOString(), ruleVersionIds: [],
    };
  }

  const crossBorder = Boolean(
    request.originJurisdiction && request.destinationJurisdiction &&
    request.originJurisdiction !== request.destinationJurisdiction
  ) || seller.taxResidencyJurisdiction !== buyer.taxResidencyJurisdiction;
  const originId = request.originJurisdiction ?? seller.taxResidencyJurisdiction;
  const destinationId = request.destinationJurisdiction ?? buyer.taxResidencyJurisdiction;
  const originRule = resolveRule(originId, request.transactionDate);
  const destinationRule = resolveRule(destinationId, request.transactionDate);
  const ruleVersionIds = [originRule?.versionId, destinationRule?.versionId].filter((id): id is string => Boolean(id));

  if (seller.status !== 'active' || buyer.status !== 'active' || !seller.isActive || !buyer.isActive) {
    modules.push(assessment('foreignInvestment', 'BLOCK', 'A party to the transaction is not an active legal entity.'));
  }

  if (crossBorder) {
    const ownershipChecks = [
      evaluateOwnershipGraph(registry, seller.id, request.transactionDate),
      evaluateOwnershipGraph(registry, buyer.id, request.transactionDate),
    ];
    if (ownershipChecks.some((item) => item.hasCycle || !item.valid)) {
      modules.push(assessment('sanctions', 'REVIEW', 'Ownership could not be resolved with confidence.'));
    } else if (ownershipChecks.some((item) => item.blockedBy50PercentRule)) {
      modules.push(assessment('sanctions', 'BLOCK', 'Aggregated direct and indirect blocked-person ownership reaches the 50% threshold.'));
    } else if (ownershipChecks.some((item) => item.controlReviewRequired)) {
      modules.push(assessment('sanctions', 'REVIEW', 'A blocked person may exercise voting control; this is a review signal, not an automatic 50% ownership block.'));
    } else if (registry.sanctionsScreening.coverage !== 'current') {
      modules.push(assessment('sanctions', 'REVIEW', 'Current sanctions-list screening is not available; no clean-screen conclusion is asserted.'));
    } else {
      modules.push(assessment('sanctions', 'ALLOW', 'No blocked owner was identified in the loaded screening snapshot.'));
    }
    const foreignOwner = registry.ownershipEdges.some((edge) =>
      edge.entityId === buyer.id && edge.ownerType === 'entity' &&
      registry.entities.find((entity) => entity.id === edge.ownerId)?.incorporationJurisdiction !== buyer.incorporationJurisdiction
    );
    const site = registry.sites.find((item) => item.entityId === buyer.id && item.jurisdictionId === destinationId);
    if (foreignOwner || !site || site.licenseStatus === 'not_assessed') {
      modules.push(assessment('foreignInvestment', 'REVIEW', 'Foreign investment, activity classification or local licensing requires transaction-specific verification.'));
    } else {
      modules.push(assessment('foreignInvestment', 'REVIEW', 'Country- and activity-specific investment restrictions are not fully loaded.'));
    }
    if (!originRule || !destinationRule) modules.push(assessment('foreignInvestment', 'REVIEW', 'A current rule version is unavailable for one transaction jurisdiction.'));
  } else {
    modules.push(assessment('sanctions', 'NOT_APPLICABLE', 'No cross-border nexus was identified by the supplied transaction context.'));
    modules.push(assessment('foreignInvestment', 'NOT_APPLICABLE', 'No foreign investment element was identified.'));
  }

  if (request.flowType === 'GOODS' && crossBorder) {
    const validHs = typeof request.hsCode === 'string' && /^\d{6,10}$/.test(request.hsCode);
    if (!validHs || !request.originJurisdiction || !request.destinationJurisdiction || !request.incoterm) {
      modules.push(assessment('customs', 'REVIEW', 'Goods transactions require HS code, origin, destination and Incoterm before customs evaluation.'));
    } else {
      modules.push(assessment('customs', 'REVIEW', 'HS-version, origin, tariff, trade-remedy and rules-of-origin schedules are not loaded; duty has not been assumed to be zero.'));
    }
  } else {
    modules.push(assessment('customs', 'NOT_APPLICABLE', 'No cross-border physical-goods movement was declared.'));
  }

  if (request.isIntercompany && crossBorder) {
    if (!request.transferPricingMethod || request.testedMarginPct === undefined ||
      request.armLengthLowerPct === undefined || request.armLengthUpperPct === undefined) {
      modules.push(assessment('transferPricing', 'REVIEW', 'An intercompany transaction requires an OECD method and documented comparable range.'));
    } else if (request.testedMarginPct < request.armLengthLowerPct || request.testedMarginPct > request.armLengthUpperPct) {
      modules.push(assessment('transferPricing', 'REVIEW', 'The tested margin is outside the supplied arm’s-length range; no automatic median adjustment has been posted.'));
    } else {
      modules.push(assessment('transferPricing', 'ALLOW_WITH_OBLIGATION', 'The supplied margin is within the supplied comparable range; documentation and functional analysis remain required.'));
    }
  } else {
    modules.push(assessment('transferPricing', 'NOT_APPLICABLE', 'No cross-border related-party transaction was declared.'));
  }

  let vatAmount: BigNum | null = null;
  let inputTaxCredit: RegulatoryTransactionResult['inputTaxCredit'] = 'unknown';
  const treatment = request.vatTreatment ?? 'STANDARD';
  if (request.flowType === 'SECURITIES_SETTLEMENT') {
    vatAmount = ZERO;
    inputTaxCredit = 'not_eligible';
    modules.push(assessment('indirectTax', 'NOT_APPLICABLE', 'A securities delivery is treated as a financial-instrument settlement, not a supply of goods or services. Financial transaction taxes and stamp duties remain exchange- and jurisdiction-specific controls.'));
  } else if (treatment === 'ZERO_RATED') {
    if (!originRule || !originRule.indirectTax.zeroRatedExports) {
      modules.push(assessment('indirectTax', 'REVIEW', 'The source-jurisdiction rule does not confirm zero-rated export treatment for this flow.'));
    } else {
      vatAmount = ZERO;
      inputTaxCredit = 'depends';
      modules.push(assessment('indirectTax', 'ALLOW_WITH_OBLIGATION', 'Zero-rated treatment was requested. Export evidence and the recoverability of input tax must be confirmed.'));
    }
  } else if (treatment === 'EXEMPT') {
    const exemptRule = destinationRule ?? originRule;
    if (!exemptRule) {
      modules.push(assessment('indirectTax', 'REVIEW', 'No current jurisdiction rule is available to determine exempt input-tax recovery.'));
    } else {
      vatAmount = ZERO;
      inputTaxCredit = exemptRule.indirectTax.exemptInputCredit === 'recoverable' ? 'eligible'
        : exemptRule.indirectTax.exemptInputCredit === 'not_recoverable' ? 'not_eligible' : 'depends';
      modules.push(assessment('indirectTax', 'ALLOW_WITH_OBLIGATION', 'Exempt treatment was requested. Input-tax recovery follows the selected jurisdiction rule and may require apportionment.'));
    }
  } else {
    const vatRule = destinationRule ?? originRule;
    const rateCategory = request.vatCategory ?? 'standard';
    const rate = vatRule?.indirectTax.categoryRates.find((item) => item.category === rateCategory)?.rate
      ?? (rateCategory === 'standard' ? vatRule?.indirectTax.statutoryRate ?? null : null);
    const baseMultiplier = vatRule?.indirectTax.baseMultiplier;
    if (!vatRule || rate === null || rate === undefined || baseMultiplier === null || baseMultiplier === undefined) {
      modules.push(assessment('indirectTax', 'REVIEW', 'A supply category or subnational tax rule is missing; no zero-rate fallback has been used.'));
    } else if (request.currency.toUpperCase() !== vatRule.currency) {
      modules.push(assessment('indirectTax', 'REVIEW', 'The transaction amount is not in the tax jurisdiction currency. An explicit FX conversion is required before tax can be calculated.'));
    } else {
      vatAmount = mulScalar(request.grossAmount, rate * baseMultiplier);
      inputTaxCredit = vatRule.indirectTax.exemptInputCredit === 'recoverable' ? 'eligible'
        : vatRule.indirectTax.exemptInputCredit === 'not_recoverable' ? 'not_eligible' : 'depends';
      modules.push(assessment('indirectTax', treatment === 'REVERSE_CHARGE' ? 'ALLOW_WITH_OBLIGATION' : 'ALLOW',
        treatment === 'REVERSE_CHARGE'
          ? 'Reverse-charge tax is estimated for the recipient; recipient registration and reporting obligations remain to be checked.'
          : 'Baseline indirect tax rate applied. Exemptions, special bases and local registration thresholds are not fully modelled.'));
      if (vatRule.indirectTax.subnationalRulesRequired) {
        modules.push(assessment('indirectTax', 'REVIEW', 'State and local tax nexus and rates must be resolved before this amount is treated as final.'));
      }
    }
  }

  let withholdingRate: number | null = null;
  let withholdingAmount: BigNum | null = null;
  let withholdingCurrency = request.currency;
  if (crossBorder && ['DIGITAL_SERVICE', 'PHYSICAL_SERVICE', 'ROYALTY_IP', 'LOAN_INTEREST', 'DIVIDEND'].includes(request.flowType)) {
    const paymentType = request.flowType === 'DIVIDEND' ? 'DIVIDEND'
      : request.flowType === 'LOAN_INTEREST' ? 'INTEREST'
      : request.flowType === 'ROYALTY_IP' ? 'ROYALTY'
      : 'SERVICES';
    const payerJurisdiction = request.withholdingJurisdictionId ?? destinationId;
    const payerRule = resolveRule(payerJurisdiction, request.transactionDate);
    const domesticRule = payerRule?.withholdingRules?.find((item) =>
      item.scope === 'NON_RESIDENT' && item.paymentType === paymentType
    );
    const serviceLocationMissing = payerJurisdiction === 'SG' && paymentType === 'SERVICES' &&
      request.servicePerformedInPayerJurisdiction !== true;
    if (serviceLocationMissing) {
      modules.push(assessment('treatyWithholding', 'REVIEW',
        'Singapore service withholding at 17% is conditional on the service being performed in Singapore. Confirm the place of performance before applying the rate.'));
    } else if (!domesticRule || domesticRule.rate === null || request.currency.toUpperCase() !== domesticRule.currency) {
      modules.push(assessment('treatyWithholding', 'REVIEW',
        'No applicable withholding rule in the payer jurisdiction, or transaction currency does not match the rule currency. The withholding amount is not guessed.'));
    } else {
      withholdingRate = domesticRule.rate;
      if (request.treatyReliefEvidenceConfirmed === true &&
        request.beneficialOwnerEvidenceConfirmed === true &&
        request.treatyWithholdingRatePct !== undefined &&
        Number.isFinite(request.treatyWithholdingRatePct) &&
        request.treatyWithholdingRatePct >= 0 &&
        request.treatyWithholdingRatePct <= domesticRule.rate * 100) {
        withholdingRate = request.treatyWithholdingRatePct / 100;
        modules.push(assessment('treatyWithholding', 'ALLOW_WITH_OBLIGATION',
          'A documented treaty rate was supplied with residence and beneficial-owner evidence. Treaty eligibility and limitation-on-benefits remain subject to review.'));
      } else {
        modules.push(assessment('treatyWithholding', 'ALLOW_WITH_OBLIGATION',
          'The domestic-law withholding baseline has been calculated. No treaty reduction was applied because documentary relief evidence was not confirmed.'));
      }
      withholdingAmount = mulScalar(request.grossAmount, withholdingRate);
      withholdingCurrency = request.currency.toUpperCase();
    }
  } else {
    modules.push(assessment('treatyWithholding', 'NOT_APPLICABLE', 'No cross-border withholding flow was identified.'));
  }

  if (request.dualUseFlag || request.hasUsOriginTechnology || (request.usContentRatio ?? 0) > 0) {
    modules.push(assessment('exportControl', 'REVIEW', 'Export classification, destination controls, end-user screening and U.S.-origin rules require a current controlled-item analysis.'));
  } else if (crossBorder) {
    modules.push(assessment('exportControl', 'REVIEW', 'No controlled-item classification was supplied; automated export-control clearance is unavailable.'));
  } else {
    modules.push(assessment('exportControl', 'NOT_APPLICABLE', 'No cross-border export-control element was identified.'));
  }

  const hasForeignSite = registry.sites.some((site) =>
    site.entityId === seller.id && site.jurisdictionId !== seller.taxResidencyJurisdiction
  ) || registry.sites.some((site) =>
    site.entityId === buyer.id && site.jurisdictionId !== buyer.taxResidencyJurisdiction
  );
  modules.push(crossBorder || hasForeignSite
    ? assessment('permanentEstablishment', 'REVIEW', 'A foreign site, remote workforce or service presence requires a treaty-specific permanent-establishment assessment.')
    : assessment('permanentEstablishment', 'NOT_APPLICABLE', 'No foreign operating presence was supplied.'));
  const hasPayrollExposure = registry.sites.some((site) => site.localHeadcount > 0) || crossBorder;
  modules.push(hasPayrollExposure
    ? assessment('labor', 'REVIEW', 'Local wage, employer contribution, working-time and termination schedules are not fully loaded.')
    : assessment('labor', 'NOT_APPLICABLE', 'No payroll or foreign workforce event was declared.'));
  modules.push(crossBorder
    ? assessment('directTax', 'REVIEW', 'Source allocation, permanent-establishment profit attribution, loss carryforwards and treaty relief are not fully evaluated.')
    : assessment('directTax', 'ALLOW_WITH_OBLIGATION', 'Corporate income tax is estimated separately from accounting profit; this transaction gate does not post a tax liability.'));
  modules.push(registry.entities.length > 1
    ? assessment('pillarTwo', 'REVIEW', 'Group-level four-year consolidated revenue, GloBE ETR, substance carve-outs and safe-harbour data are required.')
    : assessment('pillarTwo', 'NOT_APPLICABLE', 'No multinational group perimeter was declared.'));

  if (crossBorder) warnings.push('Incoterms do not determine title transfer, payment terms or governing law of the sale contract.');
  if (modules.some((item) => item.status === 'REVIEW')) warnings.push('Review required means the available rulebook is incomplete; it does not by itself establish a breach.');
  return {
    transactionId: request.transactionId,
    status: combineStatus(modules.map((item) => item.status)),
    crossBorder,
    vatAmount,
    vatCurrency: request.currency,
    inputTaxCredit,
    withholdingRate,
    withholdingAmount,
    withholdingCurrency,
    modules,
    warnings,
    evaluatedAt: new Date().toISOString(),
    ruleVersionIds: [...new Set(ruleVersionIds)],
  };
}

export function getCorporateStandingSnapshot(registry: CorporateRegistryState, timestamp = Date.now()): CorporateStandingSnapshot {
  const entity = registry.entities.find((item) => item.id === 'player-parent-entity') ?? registry.entities[0];
  const date = new Date(timestamp).toISOString().slice(0, 10);
  const rule = entity ? getJurisdictionRule(entity.taxResidencyJurisdiction, date) : null;
  if (!entity || !rule) {
    return {
      entityName: entity?.legalName ?? 'Unregistered group',
      jurisdictionId: entity?.taxResidencyJurisdiction ?? 'ID',
      jurisdictionName: 'Rule version unavailable',
      corporateTaxLabel: 'Needs review',
      indirectTaxLabel: 'Needs review',
      status: 'review_required',
      statusLabel: 'Review required',
      openItems: ['Current tax rule version', 'Legal entity registration details'],
      ruleVersionId: 'MISSING',
      activeSites: 0,
      activeEntities: 0,
    };
  }
  const rates = rule.corporateTaxBands.map((item) => item.rate * 100);
  const corporateTaxLabel = rates.length === 1 ? rates[0].toFixed(1) + '%'
    : Math.min(...rates).toFixed(1) + '–' + Math.max(...rates).toFixed(1) + '%';
  let indirectTaxLabel = 'State/local';
  if (rule.indirectTax.systemType !== 'US_SALES_TAX') {
    const categories = rule.indirectTax.categoryRates.map((item) => item.rate * 100);
    indirectTaxLabel = categories.length > 1
      ? Math.min(...categories).toFixed(0) + '–' + Math.max(...categories).toFixed(0) + '%'
      : rule.indirectTax.statutoryRate === null ? 'Needs classification' : (rule.indirectTax.statutoryRate * 100).toFixed(0) + '%';
    if (rule.indirectTax.baseMultiplier !== null && rule.indirectTax.baseMultiplier < 1) {
      indirectTaxLabel += ' × ' + (rule.indirectTax.baseMultiplier * 100).toFixed(1) + '% base';
    }
  }
  const openItems = (Object.keys(rule.moduleCoverage) as RegulatoryDomain[])
    .filter((domain) => rule.moduleCoverage[domain] !== 'verified')
    .map((domain) => DOMAIN_LABELS[domain]);
  if (registry.sanctionsScreening.coverage !== 'current' && !openItems.includes(DOMAIN_LABELS.sanctions)) openItems.push(DOMAIN_LABELS.sanctions);
  if (registry.sites.some((site) => site.entityId === entity.id && site.jurisdictionId !== entity.taxResidencyJurisdiction)) {
    openItems.push('Potential foreign tax presence at operating sites');
  }
  const status = openItems.length ? 'review_required' : 'limited_coverage';
  return {
    entityName: entity.legalName,
    jurisdictionId: entity.taxResidencyJurisdiction,
    jurisdictionName: rule.jurisdictionName,
    corporateTaxLabel,
    indirectTaxLabel,
    status,
    statusLabel: status === 'review_required' ? 'Review required' : 'Limited coverage',
    openItems: [...new Set(openItems)].slice(0, 6),
    ruleVersionId: rule.versionId,
    activeSites: registry.sites.filter((site) => registry.entities.some((item) => item.id === site.entityId && item.isActive)).length,
    activeEntities: registry.entities.filter((item) => item.isActive).length,
  };
}
