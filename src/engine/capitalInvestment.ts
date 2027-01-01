import {
  add,
  deserializeBN,
  div,
  fromNumber,
  gt,
  gte,
  isNegative,
  lt,
  max,
  min,
  mulScalar,
  pow,
  sub,
  subFloorZero,
  toNumberClamped,
  serializeBN,
  ZERO,
  type BigNum,
  type SerializedBigNum,
} from './bigNum';

export type InvestmentType =
  | 'ACQUISITION'
  | 'LEVEL_UPGRADE'
  | 'BRANCH_EXPANSION'
  | 'TECHNICAL_UPGRADE'
  | 'FACILITY_EXPANSION'
  | 'REPLACEMENT'
  | 'RESEARCH_FACILITY'
  | 'GOODWILL_ACQUISITION'
  | 'INTANGIBLE_ASSET';

export type InvestmentCostCategory =
  | 'ACQUISITION'
  | 'LAND'
  | 'CONSTRUCTION'
  | 'MATERIAL'
  | 'EQUIPMENT'
  | 'ENGINEERING'
  | 'LOADED_LABOR'
  | 'INSTALLATION'
  | 'PERMIT'
  | 'TRAINING'
  | 'COMMISSIONING'
  | 'LOGISTICS'
  | 'OTHER';

export interface InvestmentCostItem {
  id: string;
  category: InvestmentCostCategory;
  description: string;
  amount: BigNum;
}

export interface InvestmentCostInput {
  currency: string;
  items: InvestmentCostItem[];
  contingencyPct: number;
  initialWorkingCapital: BigNum;
}

export interface InvestmentCostBreakdown {
  currency: string;
  items: InvestmentCostItem[];
  directCapex: BigNum;
  contingencyPct: number;
  contingencyCost: BigNum;
  totalCapex: BigNum;
  initialWorkingCapital: BigNum;
  totalFundingRequired: BigNum;
}

export type InvestmentCostResult =
  | { ok: true; breakdown: InvestmentCostBreakdown; errors: [] }
  | { ok: false; breakdown: null; errors: string[] };

export type ReadinessDimension =
  | 'FINANCIAL'
  | 'TECHNICAL'
  | 'WORKFORCE'
  | 'RESOURCES'
  | 'INFRASTRUCTURE'
  | 'MARKET'
  | 'REGULATORY'
  | 'OPERATIONAL';

export type ReadinessEvidenceStatus = 'PASS' | 'PARTIAL' | 'FAIL' | 'UNKNOWN';

export interface InvestmentReadinessEvidence {
  dimension: ReadinessDimension;
  status: ReadinessEvidenceStatus;
  evidence: string[];
}

export interface InvestmentReadinessAssessment {
  status: 'INVESTMENT_READY' | 'CONDITIONAL' | 'NOT_READY' | 'REVIEW_REQUIRED';
  dimensions: InvestmentReadinessEvidence[];
  missingEvidence: ReadinessDimension[];
  failedDimensions: ReadinessDimension[];
}

export type InvestmentLifecycleStatus =
  | 'LOCKED'
  | 'DISCOVERED'
  | 'FEASIBILITY_ASSESSED'
  | 'INVESTMENT_READY'
  | 'APPROVED_AND_FUNDED'
  | 'UNDER_CONSTRUCTION'
  | 'COMMISSIONING'
  | 'OPERATIONAL'
  | 'MATURE'
  | 'UNDERPERFORMING'
  | 'SUSPENDED'
  | 'MOTHBALLED'
  | 'RETIRED';

export interface CapitalInvestmentProject {
  id: string;
  name: string;
  investmentType: InvestmentType;
  ownerEntityId: string;
  activityCode: string | null;
  regionId: string;
  jurisdictionId: string;
  currency: string;
  costBreakdown: InvestmentCostBreakdown;
  readiness: InvestmentReadinessAssessment;
  lifecycleStatus: InvestmentLifecycleStatus;
  createdAtPeriod: number;
  plannedConstructionPeriods: number;
  targetCommissioningPeriod: number | null;
  assetIds: string[];
}

export interface InvestmentStatusTransitionResult {
  ok: boolean;
  status: InvestmentLifecycleStatus;
  message: string;
}

export interface InvestmentCashFlowPeriod {
  period: number;
  incrementalRevenue: BigNum;
  incrementalOperatingCost: BigNum;
  maintenanceCost: BigNum;
  taxes: BigNum;
  changeInWorkingCapital: BigNum;
  otherCashFlow: BigNum;
}

export interface InvestmentAppraisalInput {
  initialInvestment: BigNum;
  periods: InvestmentCashFlowPeriod[];
  residualValue: BigNum;
  workingCapitalRecovery: BigNum;
  discountRatePct: number;
  successProbabilityPct?: number;
  failureRecoveryValue?: BigNum;
}

export interface InvestmentAppraisalResult {
  currencyAgnostic: true;
  initialInvestment: BigNum;
  projectedNetCashFlows: BigNum[];
  totalUndiscountedCashReturn: BigNum;
  netPresentValue: BigNum;
  roiPct: number | null;
  paybackPeriods: number | null;
  irrPct: number | null;
  irrStatus: 'ESTIMATED' | 'NO_SOLUTION_IN_SEARCH_RANGE' | 'MULTIPLE_SIGN_CHANGES' | 'NOT_APPLICABLE';
  successProbabilityPct: number;
  riskAdjustedNpv: BigNum;
  terminalValue: BigNum;
  warnings: string[];
}

export type AssetLifecycleStatus =
  | 'UNDER_CONSTRUCTION'
  | 'IN_SERVICE'
  | 'IMPAIRED'
  | 'MAINTENANCE'
  | 'MOTHBALLED'
  | 'DISPOSED';

export interface AssetLifecycleRecord {
  id: string;
  investmentId: string;
  ownerEntityId: string;
  assetClass: string;
  currency: string;
  capitalizedCost: BigNum;
  fairMarketValue: BigNum;
  fairMarketValueStatus: 'UNASSESSED' | 'MODEL_ESTIMATE' | 'APPRAISED';
  residualValue: BigNum;
  usefulLifePeriods: number | null;
  elapsedUsefulLifePeriods: number;
  accumulatedDepreciation: BigNum;
  accumulatedImpairment: BigNum;
  maintenanceCostPerPeriod: BigNum;
  cumulativeMaintenanceSpend: BigNum;
  replacementCost: BigNum;
  conditionPct: number;
  capacityPerPeriod: BigNum;
  availabilityPct: number;
  status: AssetLifecycleStatus;
  investmentType?: InvestmentType;
  sourceTransactionId?: string;
  acquiredAtPeriod?: string;
  lastDepreciationPeriod?: string | null;
}

export type SerializedAssetLifecycleRecord = Omit<AssetLifecycleRecord,
  | 'capitalizedCost' | 'fairMarketValue' | 'residualValue'
  | 'accumulatedDepreciation' | 'accumulatedImpairment'
  | 'maintenanceCostPerPeriod' | 'cumulativeMaintenanceSpend'
  | 'replacementCost' | 'capacityPerPeriod'
> & {
  capitalizedCost: SerializedBigNum;
  fairMarketValue: SerializedBigNum;
  residualValue: SerializedBigNum;
  accumulatedDepreciation: SerializedBigNum;
  accumulatedImpairment: SerializedBigNum;
  maintenanceCostPerPeriod: SerializedBigNum;
  cumulativeMaintenanceSpend: SerializedBigNum;
  replacementCost: SerializedBigNum;
  capacityPerPeriod: SerializedBigNum;
}

export interface CreateCapitalAssetInput {
  id: string;
  investmentId: string;
  ownerEntityId: string;
  assetClass: string;
  currency: string;
  capitalizedCost: BigNum;
  capacityPerPeriod?: BigNum;
  investmentType: InvestmentType;
  sourceTransactionId: string;
  acquiredAtPeriod: string;
}

export function createCapitalAssetRecord(input: CreateCapitalAssetInput): AssetLifecycleRecord {
  return {
    id: input.id,
    investmentId: input.investmentId,
    ownerEntityId: input.ownerEntityId,
    assetClass: input.assetClass,
    currency: input.currency.toUpperCase(),
    capitalizedCost: input.capitalizedCost,
    fairMarketValue: ZERO,
    fairMarketValueStatus: 'UNASSESSED',
    residualValue: ZERO,
    usefulLifePeriods: null,
    elapsedUsefulLifePeriods: 0,
    accumulatedDepreciation: ZERO,
    accumulatedImpairment: ZERO,
    maintenanceCostPerPeriod: ZERO,
    cumulativeMaintenanceSpend: ZERO,
    replacementCost: input.capitalizedCost,
    conditionPct: 100,
    capacityPerPeriod: input.capacityPerPeriod ?? ZERO,
    availabilityPct: 100,
    status: 'IN_SERVICE',
    investmentType: input.investmentType,
    sourceTransactionId: input.sourceTransactionId,
    acquiredAtPeriod: input.acquiredAtPeriod,
    lastDepreciationPeriod: input.acquiredAtPeriod,
  };
}

export function serializeAssetLifecycleRecord(asset: AssetLifecycleRecord): SerializedAssetLifecycleRecord {
  return {
    ...asset,
    capitalizedCost: serializeBN(asset.capitalizedCost),
    fairMarketValue: serializeBN(asset.fairMarketValue),
    residualValue: serializeBN(asset.residualValue),
    accumulatedDepreciation: serializeBN(asset.accumulatedDepreciation),
    accumulatedImpairment: serializeBN(asset.accumulatedImpairment),
    maintenanceCostPerPeriod: serializeBN(asset.maintenanceCostPerPeriod),
    cumulativeMaintenanceSpend: serializeBN(asset.cumulativeMaintenanceSpend),
    replacementCost: serializeBN(asset.replacementCost),
    capacityPerPeriod: serializeBN(asset.capacityPerPeriod),
  };
}

export function deserializeAssetLifecycleRecord(raw: unknown): AssetLifecycleRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.investmentId !== 'string' ||
    typeof row.ownerEntityId !== 'string' || typeof row.assetClass !== 'string') return null;
  const status = ['UNDER_CONSTRUCTION', 'IN_SERVICE', 'IMPAIRED', 'MAINTENANCE', 'MOTHBALLED', 'DISPOSED']
    .includes(String(row.status)) ? row.status as AssetLifecycleStatus : null;
  if (!status) return null;
  const record: AssetLifecycleRecord = {
    id: row.id.slice(0, 160),
    investmentId: row.investmentId.slice(0, 160),
    ownerEntityId: row.ownerEntityId.slice(0, 100),
    assetClass: row.assetClass.slice(0, 100),
    currency: typeof row.currency === 'string' ? row.currency.toUpperCase().slice(0, 5) : 'USD',
    capitalizedCost: deserializeBN(row.capitalizedCost, ZERO),
    fairMarketValue: deserializeBN(row.fairMarketValue, ZERO),
    fairMarketValueStatus: ['UNASSESSED', 'MODEL_ESTIMATE', 'APPRAISED'].includes(String(row.fairMarketValueStatus))
      ? row.fairMarketValueStatus as AssetLifecycleRecord['fairMarketValueStatus'] : 'UNASSESSED',
    residualValue: deserializeBN(row.residualValue, ZERO),
    usefulLifePeriods: row.usefulLifePeriods === null || row.usefulLifePeriods === undefined
      ? null : Number(row.usefulLifePeriods),
    elapsedUsefulLifePeriods: Math.max(0, Math.floor(Number(row.elapsedUsefulLifePeriods) || 0)),
    accumulatedDepreciation: deserializeBN(row.accumulatedDepreciation, ZERO),
    accumulatedImpairment: deserializeBN(row.accumulatedImpairment, ZERO),
    maintenanceCostPerPeriod: deserializeBN(row.maintenanceCostPerPeriod, ZERO),
    cumulativeMaintenanceSpend: deserializeBN(row.cumulativeMaintenanceSpend, ZERO),
    replacementCost: deserializeBN(row.replacementCost, ZERO),
    conditionPct: Number(row.conditionPct),
    capacityPerPeriod: deserializeBN(row.capacityPerPeriod, ZERO),
    availabilityPct: Number(row.availabilityPct),
    status,
    investmentType: typeof row.investmentType === 'string' ? row.investmentType as InvestmentType : undefined,
    sourceTransactionId: typeof row.sourceTransactionId === 'string' ? row.sourceTransactionId.slice(0, 160) : undefined,
    acquiredAtPeriod: typeof row.acquiredAtPeriod === 'string' ? row.acquiredAtPeriod.slice(0, 32) : undefined,
    lastDepreciationPeriod: typeof row.lastDepreciationPeriod === 'string' ? row.lastDepreciationPeriod.slice(0, 32) : null,
  };
  return validateAssetLifecycleRecord(record).length ? null : record;
}

export interface AssetDisposalResult {
  ok: boolean;
  asset: AssetLifecycleRecord;
  bookValue: BigNum;
  disposalProceeds: BigNum;
  gainOrLoss: BigNum;
  error: string | null;
}

function sumBigNums(values: ReadonlyArray<BigNum>): BigNum {
  return values.reduce((total, value) => add(total, value), ZERO);
}

function isValidAmount(value: BigNum): boolean {
  return Number.isFinite(value.m) && Number.isFinite(value.e) && !isNegative(value);
}

function isCurrencyCode(value: string): boolean {
  return /^[A-Z]{3,5}$/.test(value);
}

export function calculateInvestmentCost(input: InvestmentCostInput): InvestmentCostResult {
  const errors: string[] = [];
  if (!isCurrencyCode(input.currency)) errors.push('Investment currency must be an uppercase 3–5 character code.');
  if (!Number.isFinite(input.contingencyPct) || input.contingencyPct < 0 || input.contingencyPct > 100) {
    errors.push('Contingency percentage must be between 0 and 100.');
  }
  if (!isValidAmount(input.initialWorkingCapital)) errors.push('Initial working capital must be finite and non-negative.');
  if (!input.items.length) errors.push('At least one direct investment cost line is required.');

  const ids = new Set<string>();
  for (const item of input.items) {
    if (!item.id.trim() || ids.has(item.id)) errors.push('Investment cost line IDs must be non-empty and unique.');
    ids.add(item.id);
    if (!item.description.trim()) errors.push('Every investment cost line requires a description.');
    if (!isValidAmount(item.amount)) errors.push('Investment cost line amounts must be finite and non-negative.');
  }
  if (errors.length) return { ok: false, breakdown: null, errors };

  const directCapex = sumBigNums(input.items.map((item) => item.amount));
  const contingencyCost = mulScalar(directCapex, input.contingencyPct / 100);
  const totalCapex = add(directCapex, contingencyCost);
  return {
    ok: true,
    breakdown: {
      currency: input.currency,
      items: input.items.map((item) => ({ ...item })),
      directCapex,
      contingencyPct: input.contingencyPct,
      contingencyCost,
      totalCapex,
      initialWorkingCapital: input.initialWorkingCapital,
      totalFundingRequired: add(totalCapex, input.initialWorkingCapital),
    },
    errors: [],
  };
}

const READINESS_DIMENSIONS: ReadinessDimension[] = [
  'FINANCIAL',
  'TECHNICAL',
  'WORKFORCE',
  'RESOURCES',
  'INFRASTRUCTURE',
  'MARKET',
  'REGULATORY',
  'OPERATIONAL',
];

export function evaluateInvestmentReadiness(
  evidence: ReadonlyArray<InvestmentReadinessEvidence>
): InvestmentReadinessAssessment {
  const byDimension = new Map<ReadinessDimension, InvestmentReadinessEvidence>();
  for (const item of evidence) byDimension.set(item.dimension, item);

  const dimensions = READINESS_DIMENSIONS.map((dimension) => byDimension.get(dimension) ?? {
    dimension,
    status: 'UNKNOWN' as const,
    evidence: [],
  });
  const missingEvidence = dimensions.filter((item) => item.status === 'UNKNOWN').map((item) => item.dimension);
  const failedDimensions = dimensions.filter((item) => item.status === 'FAIL').map((item) => item.dimension);
  const hasPartial = dimensions.some((item) => item.status === 'PARTIAL');
  const status = failedDimensions.length
    ? 'NOT_READY'
    : missingEvidence.length
      ? 'REVIEW_REQUIRED'
      : hasPartial
        ? 'CONDITIONAL'
        : 'INVESTMENT_READY';
  return { status, dimensions, missingEvidence, failedDimensions };
}

const ALLOWED_INVESTMENT_TRANSITIONS: Record<InvestmentLifecycleStatus, InvestmentLifecycleStatus[]> = {
  LOCKED: ['DISCOVERED'],
  DISCOVERED: ['LOCKED', 'FEASIBILITY_ASSESSED'],
  FEASIBILITY_ASSESSED: ['DISCOVERED', 'INVESTMENT_READY'],
  INVESTMENT_READY: ['FEASIBILITY_ASSESSED', 'APPROVED_AND_FUNDED'],
  APPROVED_AND_FUNDED: ['UNDER_CONSTRUCTION', 'SUSPENDED'],
  UNDER_CONSTRUCTION: ['COMMISSIONING', 'SUSPENDED'],
  COMMISSIONING: ['UNDER_CONSTRUCTION', 'OPERATIONAL', 'SUSPENDED'],
  OPERATIONAL: ['MATURE', 'UNDERPERFORMING', 'SUSPENDED', 'MOTHBALLED', 'RETIRED'],
  MATURE: ['UNDERPERFORMING', 'SUSPENDED', 'MOTHBALLED', 'RETIRED'],
  UNDERPERFORMING: ['OPERATIONAL', 'MATURE', 'SUSPENDED', 'MOTHBALLED', 'RETIRED'],
  SUSPENDED: ['DISCOVERED', 'APPROVED_AND_FUNDED', 'UNDER_CONSTRUCTION', 'COMMISSIONING', 'OPERATIONAL', 'MOTHBALLED', 'RETIRED'],
  MOTHBALLED: ['OPERATIONAL', 'RETIRED'],
  RETIRED: [],
};

export function transitionInvestmentStatus(
  current: InvestmentLifecycleStatus,
  next: InvestmentLifecycleStatus
): InvestmentStatusTransitionResult {
  if (current === next) return { ok: true, status: current, message: 'Investment lifecycle status is unchanged.' };
  if (!ALLOWED_INVESTMENT_TRANSITIONS[current].includes(next)) {
    return {
      ok: false,
      status: current,
      message: 'Invalid investment lifecycle transition: ' + current + ' -> ' + next + '.',
    };
  }
  return { ok: true, status: next, message: 'Investment lifecycle transition accepted.' };
}

function calculateNetCashFlow(period: InvestmentCashFlowPeriod): BigNum {
  return add(
    sub(
      sub(
        sub(period.incrementalRevenue, period.incrementalOperatingCost),
        period.maintenanceCost
      ),
      period.taxes
    ),
    sub(period.otherCashFlow, period.changeInWorkingCapital)
  );
}

function calculateNpvAtRate(
  initialInvestment: BigNum,
  cashFlows: ReadonlyArray<BigNum>,
  rate: number
): BigNum {
  let value = sub(ZERO, initialInvestment);
  for (let index = 0; index < cashFlows.length; index += 1) {
    const discountFactor = pow(fromNumber(1 + rate), index + 1);
    value = add(value, div(cashFlows[index], discountFactor));
  }
  return value;
}

function estimateIrr(initialInvestment: BigNum, cashFlows: ReadonlyArray<BigNum>): {
  value: number | null;
  status: InvestmentAppraisalResult['irrStatus'];
} {
  const sequence = [sub(ZERO, initialInvestment), ...cashFlows];
  let signChanges = 0;
  let previousSign = 0;
  for (const amount of sequence) {
    const sign = gt(amount, ZERO) ? 1 : lt(amount, ZERO) ? -1 : 0;
    if (sign !== 0) {
      if (previousSign !== 0 && sign !== previousSign) signChanges += 1;
      previousSign = sign;
    }
  }
  if (signChanges > 1) return { value: null, status: 'MULTIPLE_SIGN_CHANGES' };
  if (signChanges === 0 || !gt(initialInvestment, ZERO)) return { value: null, status: 'NOT_APPLICABLE' };

  let low = -0.99;
  let high = 10;
  const lowNpv = calculateNpvAtRate(initialInvestment, cashFlows, low);
  const highNpv = calculateNpvAtRate(initialInvestment, cashFlows, high);
  if (gte(lowNpv, ZERO) === gte(highNpv, ZERO)) {
    return { value: null, status: 'NO_SOLUTION_IN_SEARCH_RANGE' };
  }
  const lowIsPositive = gt(lowNpv, ZERO);
  for (let iteration = 0; iteration < 96; iteration += 1) {
    const middle = (low + high) / 2;
    const middleNpv = calculateNpvAtRate(initialInvestment, cashFlows, middle);
    if (middleNpv.m === 0) {
      low = middle;
      high = middle;
      break;
    }
    if (gt(middleNpv, ZERO) === lowIsPositive) low = middle;
    else high = middle;
    if (Math.abs(high - low) < 1e-10) break;
  }
  const rate = (low + high) / 2;
  return { value: rate * 100, status: 'ESTIMATED' };
}

export function calculateInvestmentAppraisal(input: InvestmentAppraisalInput): InvestmentAppraisalResult {
  const warnings: string[] = [];
  const successProbabilityPct = input.successProbabilityPct ?? 100;
  const failureRecoveryValue = input.failureRecoveryValue ?? ZERO;
  if (!isValidAmount(input.initialInvestment) || !isValidAmount(input.residualValue) ||
    !isValidAmount(input.workingCapitalRecovery) || !isValidAmount(failureRecoveryValue)) {
    throw new Error('Investment amounts must be finite and non-negative.');
  }
  if (!Number.isFinite(input.discountRatePct) || input.discountRatePct <= -100) {
    throw new Error('Discount rate must be finite and greater than -100%.');
  }
  if (!Number.isFinite(successProbabilityPct) || successProbabilityPct < 0 || successProbabilityPct > 100) {
    throw new Error('Success probability must be between 0 and 100%.');
  }
  if (!input.periods.length) throw new Error('At least one projected cash-flow period is required.');

  const seenPeriods = new Set<number>();
  for (const period of input.periods) {
    if (!Number.isInteger(period.period) || period.period < 1 || seenPeriods.has(period.period)) {
      throw new Error('Cash-flow period numbers must be unique positive integers.');
    }
    seenPeriods.add(period.period);
    const nonNegativeAmounts = [
      period.incrementalRevenue,
      period.incrementalOperatingCost,
      period.maintenanceCost,
      period.taxes,
    ];
    if (nonNegativeAmounts.some((value) => !isValidAmount(value))) {
      throw new Error('Revenue, operating cost, maintenance and taxes must be finite and non-negative.');
    }
    if (!Number.isFinite(period.changeInWorkingCapital.m) || !Number.isFinite(period.changeInWorkingCapital.e) ||
      !Number.isFinite(period.otherCashFlow.m) || !Number.isFinite(period.otherCashFlow.e)) {
      throw new Error('Working-capital movement and other cash flow must be finite.');
    }
  }

  const orderedPeriods = [...input.periods].sort((a, b) => a.period - b.period);
  if (orderedPeriods.some((item, index) => item.period !== index + 1)) {
    throw new Error('Projected periods must be contiguous and start at period 1.');
  }

  const projectedNetCashFlows = orderedPeriods.map(calculateNetCashFlow);
  const lastIndex = projectedNetCashFlows.length - 1;
  const terminalValue = add(input.residualValue, input.workingCapitalRecovery);
  projectedNetCashFlows[lastIndex] = add(projectedNetCashFlows[lastIndex], terminalValue);

  const discountRate = input.discountRatePct / 100;
  const netPresentValue = calculateNpvAtRate(input.initialInvestment, projectedNetCashFlows, discountRate);
  const totalUndiscountedCashReturn = sumBigNums(projectedNetCashFlows);
  const netReturn = sub(totalUndiscountedCashReturn, input.initialInvestment);
  const roiPct = gt(input.initialInvestment, ZERO)
    ? toNumberClamped(mulScalar(div(netReturn, input.initialInvestment), 100))
    : null;

  let cumulativeCash = sub(ZERO, input.initialInvestment);
  let paybackPeriods: number | null = input.initialInvestment.m === 0 ? 0 : null;
  if (paybackPeriods === null) {
    for (let index = 0; index < projectedNetCashFlows.length; index += 1) {
      const priorCash = cumulativeCash;
      cumulativeCash = add(cumulativeCash, projectedNetCashFlows[index]);
      if (gte(cumulativeCash, ZERO) && gt(projectedNetCashFlows[index], ZERO)) {
        const remaining = sub(ZERO, priorCash);
        const fraction = Math.max(0, Math.min(1, toNumberClamped(div(remaining, projectedNetCashFlows[index]))));
        paybackPeriods = index + fraction;
        break;
      }
    }
  }

  const irr = estimateIrr(input.initialInvestment, projectedNetCashFlows);
  const successWeight = successProbabilityPct / 100;
  const riskAdjustedNpv = add(
    mulScalar(netPresentValue, successWeight),
    mulScalar(sub(failureRecoveryValue, input.initialInvestment), 1 - successWeight)
  );
  if (successProbabilityPct < 100) {
    warnings.push('Risk-adjusted NPV includes the explicit failure-recovery assumption; it is not a certainty-equivalent valuation.');
  }
  if (irr.status === 'NO_SOLUTION_IN_SEARCH_RANGE') {
    warnings.push('IRR did not cross zero within the bounded search range of -99% to 1,000%.');
  }
  if (irr.status === 'MULTIPLE_SIGN_CHANGES') {
    warnings.push('Cash flows change sign more than once; a single IRR is ambiguous and is not reported.');
  }
  if (input.discountRatePct < 0) warnings.push('Negative discount rate supplied; validate the economic rationale before approval.');

  return {
    currencyAgnostic: true,
    initialInvestment: input.initialInvestment,
    projectedNetCashFlows,
    totalUndiscountedCashReturn,
    netPresentValue,
    roiPct,
    paybackPeriods,
    irrPct: irr.value,
    irrStatus: irr.status,
    successProbabilityPct,
    riskAdjustedNpv,
    terminalValue,
    warnings,
  };
}

export function validateAssetLifecycleRecord(asset: AssetLifecycleRecord): string[] {
  const errors: string[] = [];
  if (!asset.id.trim() || !asset.investmentId.trim() || !asset.ownerEntityId.trim()) errors.push('Asset, investment and owner identifiers are required.');
  if (!asset.assetClass.trim()) errors.push('Asset class is required.');
  if (!isCurrencyCode(asset.currency)) errors.push('Asset currency must be an uppercase 3–5 character code.');
  const amounts = [
    asset.capitalizedCost,
    asset.fairMarketValue,
    asset.residualValue,
    asset.accumulatedDepreciation,
    asset.accumulatedImpairment,
    asset.maintenanceCostPerPeriod,
    asset.cumulativeMaintenanceSpend,
    asset.replacementCost,
    asset.capacityPerPeriod,
  ];
  if (amounts.some((amount) => !isValidAmount(amount))) errors.push('Asset monetary and capacity values must be finite and non-negative.');
  if (gt(asset.residualValue, asset.capitalizedCost)) errors.push('Residual value cannot exceed capitalized cost.');
  const maximumDepreciationAndImpairment = subFloorZero(asset.capitalizedCost, asset.residualValue);
  if (gt(add(asset.accumulatedDepreciation, asset.accumulatedImpairment), maximumDepreciationAndImpairment)) {
    errors.push('Accumulated depreciation and impairment cannot exceed the depreciable amount.');
  }
  if (asset.usefulLifePeriods !== null && (!Number.isInteger(asset.usefulLifePeriods) || asset.usefulLifePeriods < 1)) errors.push('Useful life must be a positive integer number of periods or null while unconfigured.');
  if (!Number.isInteger(asset.elapsedUsefulLifePeriods) || asset.elapsedUsefulLifePeriods < 0) errors.push('Elapsed useful life must be a non-negative integer.');
  if (!Number.isFinite(asset.conditionPct) || asset.conditionPct < 0 || asset.conditionPct > 100) errors.push('Asset condition must be between 0 and 100%.');
  if (!Number.isFinite(asset.availabilityPct) || asset.availabilityPct < 0 || asset.availabilityPct > 100) errors.push('Asset availability must be between 0 and 100%.');
  return errors;
}

export function calculateAssetDepreciationPerPeriod(asset: AssetLifecycleRecord): BigNum {
  if (asset.status !== 'IN_SERVICE' || asset.usefulLifePeriods === null || asset.usefulLifePeriods < 1 ||
    asset.elapsedUsefulLifePeriods >= asset.usefulLifePeriods) return ZERO;
  const depreciableAmount = subFloorZero(asset.capitalizedCost, asset.residualValue);
  return div(depreciableAmount, fromNumber(asset.usefulLifePeriods));
}

export function calculateAssetBookValue(asset: AssetLifecycleRecord): BigNum {
  const depreciableAmount = subFloorZero(asset.capitalizedCost, asset.residualValue);
  const depreciation = min(asset.accumulatedDepreciation, depreciableAmount);
  const beforeImpairment = subFloorZero(asset.capitalizedCost, depreciation);
  return max(asset.residualValue, subFloorZero(beforeImpairment, asset.accumulatedImpairment));
}

export function advanceAssetDepreciation(
  asset: AssetLifecycleRecord,
  periods = 1
): { ok: boolean; asset: AssetLifecycleRecord; error: string | null } {
  const errors = validateAssetLifecycleRecord(asset);
  if (errors.length) return { ok: false, asset, error: errors.join(' ') };
  if (!Number.isInteger(periods) || periods < 1) return { ok: false, asset, error: 'Depreciation periods must be a positive integer.' };
  if (asset.status !== 'IN_SERVICE' || asset.usefulLifePeriods === null) return { ok: true, asset, error: null };

  const remainingLife = Math.max(0, asset.usefulLifePeriods - asset.elapsedUsefulLifePeriods);
  const elapsedPeriods = Math.min(periods, remainingLife);
  const periodDepreciation = calculateAssetDepreciationPerPeriod(asset);
  const depreciation = min(
    subFloorZero(asset.capitalizedCost, asset.residualValue),
    add(asset.accumulatedDepreciation, mulScalar(periodDepreciation, elapsedPeriods))
  );
  return {
    ok: true,
    asset: {
      ...asset,
      elapsedUsefulLifePeriods: asset.elapsedUsefulLifePeriods + elapsedPeriods,
      accumulatedDepreciation: depreciation,
    },
    error: null,
  };
}

export function applyAssetMaintenance(
  asset: AssetLifecycleRecord,
  conditionRecoveryPct: number,
  maintenanceSpend: BigNum
): { ok: boolean; asset: AssetLifecycleRecord; error: string | null } {
  const errors = validateAssetLifecycleRecord(asset);
  if (errors.length) return { ok: false, asset, error: errors.join(' ') };
  if (!Number.isFinite(conditionRecoveryPct) || conditionRecoveryPct < 0 || conditionRecoveryPct > 100 ||
    !isValidAmount(maintenanceSpend)) {
    return { ok: false, asset, error: 'Maintenance recovery and spend must be finite and non-negative; recovery cannot exceed 100%.' };
  }
  if (asset.status !== 'IN_SERVICE' && asset.status !== 'IMPAIRED' &&
    asset.status !== 'MAINTENANCE' && asset.status !== 'MOTHBALLED') {
    return { ok: false, asset, error: 'Only commissioned, non-disposed assets can receive maintenance.' };
  }
  return {
    ok: true,
    asset: {
      ...asset,
      conditionPct: Math.min(100, asset.conditionPct + conditionRecoveryPct),
      cumulativeMaintenanceSpend: add(asset.cumulativeMaintenanceSpend, maintenanceSpend),
      status: asset.status === 'MOTHBALLED' || asset.status === 'IMPAIRED' ? asset.status : 'IN_SERVICE',
    },
    error: null,
  };
}

export function disposeAsset(asset: AssetLifecycleRecord, proceeds: BigNum): AssetDisposalResult {
  const errors = validateAssetLifecycleRecord(asset);
  if (errors.length || !isValidAmount(proceeds)) {
    return {
      ok: false,
      asset,
      bookValue: calculateAssetBookValue(asset),
      disposalProceeds: ZERO,
      gainOrLoss: ZERO,
      error: errors.join(' ') || 'Disposal proceeds must be finite and non-negative.',
    };
  }
  if (asset.status === 'DISPOSED') {
    return {
      ok: false,
      asset,
      bookValue: calculateAssetBookValue(asset),
      disposalProceeds: proceeds,
      gainOrLoss: ZERO,
      error: 'Asset has already been disposed.',
    };
  }
  const bookValue = calculateAssetBookValue(asset);
  return {
    ok: true,
    asset: { ...asset, status: 'DISPOSED', availabilityPct: 0 },
    bookValue,
    disposalProceeds: proceeds,
    gainOrLoss: sub(proceeds, bookValue),
    error: null,
  };
}
