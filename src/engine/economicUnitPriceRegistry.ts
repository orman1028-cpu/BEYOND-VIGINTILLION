import {
  add,
  div,
  gt,
  isNegative,
  min,
  mul,
  mulScalar,
  toNumberClamped,
  ZERO,
  type BigNum,
} from './bigNum';
import { SUPPLY_CHAINS } from './data/supplyChain';

export const ECONOMIC_SHADOW_CURRENCY = 'CRD';
export const ECONOMIC_PRICE_REGISTRY_SCHEMA_VERSION = 1;
export const SHADOW_BASELINE_EFFECTIVE_DATE = '2026-01-01';

export type EconomicUnitArchetype =
  | 'COMMODITY_UTILITY'
  | 'CAPACITY_BOUND'
  | 'LABOR_EXPERTISE'
  | 'FINANCIAL_INTERMEDIATION'
  | 'DIGITAL_LOW_MARGINAL_COST';

export type EconomicPriceKind = 'REFERENCE' | 'MARKET' | 'CONTRACT' | 'TRANSACTION' | 'BILLING';
export type EconomicPriceBasis = 'OUTPUT' | 'INPUT' | 'SERVICE_RATE';
export type EconomicPriceConfidence = 'SIMULATED_BASELINE' | 'OBSERVED' | 'CONTRACTUAL' | 'ESTIMATED' | 'UNVERIFIED';
export type EconomicCostCategory = 'MATERIAL' | 'ENERGY' | 'LOGISTICS' | 'COMPLIANCE' | 'COMPUTE' | 'FUNDING' | 'OTHER';

export interface ActivityClassificationRef {
  scheme: 'ISIC_REV4' | 'ISIC_REV5' | 'KBLI_2020' | 'KBLI_2025' | 'INTERNAL';
  code: string;
  isPrimary: boolean;
  evidenceNote: string;
}

export interface EconomicUnitCostComponent {
  id: string;
  category: EconomicCostCategory;
  label: string;
  amountPerUnit: BigNum;
  currency: string;
}

export interface EconomicUnitCostModel {
  variableInputs: EconomicUnitCostComponent[];
  loadedLaborCostPerPeriod: BigNum;
  fixedOperatingCostPerPeriod: BigNum;
  depreciationPerPeriod: BigNum;
  financingCostPerPeriod: BigNum;
  expectedRiskLossPerPeriod: BigNum;
}

export interface EconomicUnitDefinition {
  id: string;
  name: string;
  unitLabel: string;
  archetype: EconomicUnitArchetype;
  currency: string;
  periodLabel: string;
  activityClassifications: ActivityClassificationRef[];
  costModel: EconomicUnitCostModel;
}

export interface EconomicPriceQuote {
  id: string;
  economicUnitId: string;
  kind: EconomicPriceKind;
  basis: EconomicPriceBasis;
  amount: BigNum;
  currency: string;
  unitLabel: string;
  regionId: string;
  source: string;
  confidence: EconomicPriceConfidence;
  quoteDate: string;
  effectiveFrom: string;
  effectiveTo?: string;
  taxTreatment: 'TAX_EXCLUSIVE' | 'TAX_INCLUSIVE' | 'NOT_ASSESSED';
  notes?: string;
}

export interface EconomicUnitPriceRegistry {
  schemaVersion: 1;
  mode: 'SHADOW_ONLY';
  definitions: Record<string, EconomicUnitDefinition>;
  quotes: EconomicPriceQuote[];
}

export interface PriceResolutionRequest {
  economicUnitId: string;
  kind: EconomicPriceKind;
  basis: EconomicPriceBasis;
  currency: string;
  regionId: string;
  asOf: string;
}

export interface EconomicUnitCostInput {
  demandUnitsPerPeriod: BigNum;
  nominalCapacityPerPeriod?: BigNum;
  uptimePct?: number;
  utilizationPct?: number;
  yieldPct?: number;
  inputCoveragePct?: number;
  workforceCoveragePct?: number;
}

export interface EconomicUnitCostResult {
  status: 'CALCULATED' | 'NO_OUTPUT' | 'CURRENCY_MISMATCH' | 'INVALID_INPUT';
  currency: string;
  effectiveOutput: BigNum;
  variableCostPerUnit: BigNum;
  loadedLaborCostPerUnit: BigNum;
  fixedOperatingCostPerUnit: BigNum;
  depreciationCostPerUnit: BigNum;
  financingCostPerUnit: BigNum;
  expectedRiskLossPerUnit: BigNum;
  fullCostPerUnit: BigNum;
  totalPeriodCost: BigNum;
  capacityUtilizationPct: number;
  warnings: string[];
}

export interface ExpectedCreditLossResult {
  ok: boolean;
  amount: BigNum;
  error: string | null;
}

function sumBigNums(values: ReadonlyArray<BigNum>): BigNum {
  return values.reduce((total, value) => add(total, value), ZERO);
}

function isValidNonNegativeAmount(value: BigNum): boolean {
  return Number.isFinite(value.m) && Number.isFinite(value.e) && !isNegative(value);
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z'));
}

function ratioPct(value: number | undefined): number {
  return value === undefined ? 100 : value;
}

function isValidPct(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 100;
}

export function validateEconomicUnitDefinition(definition: EconomicUnitDefinition): string[] {
  const errors: string[] = [];
  if (!definition.id.trim()) errors.push('Economic unit ID is required.');
  if (!definition.name.trim()) errors.push('Economic unit name is required.');
  if (!definition.unitLabel.trim()) errors.push('Economic unit label is required.');
  if (!/^[A-Z]{3,5}$/.test(definition.currency)) errors.push('Currency must be an uppercase 3–5 character simulation or ISO code.');
  if (!definition.periodLabel.trim()) errors.push('Cost-model period label is required.');

  const costModel = definition.costModel;
  const periodAmounts = [
    costModel.loadedLaborCostPerPeriod,
    costModel.fixedOperatingCostPerPeriod,
    costModel.depreciationPerPeriod,
    costModel.financingCostPerPeriod,
    costModel.expectedRiskLossPerPeriod,
  ];
  if (periodAmounts.some((amount) => !isValidNonNegativeAmount(amount))) {
    errors.push('Period cost values must be finite and non-negative.');
  }

  const componentIds = new Set<string>();
  for (const component of costModel.variableInputs) {
    if (!component.id.trim() || componentIds.has(component.id)) errors.push('Variable input IDs must be non-empty and unique.');
    componentIds.add(component.id);
    if (!component.label.trim()) errors.push('Variable input labels are required.');
    if (!isValidNonNegativeAmount(component.amountPerUnit)) errors.push('Variable input costs must be finite and non-negative.');
    if (component.currency !== definition.currency) errors.push('All unit cost components must use the economic unit currency.');
  }

  for (const classification of definition.activityClassifications) {
    if (!classification.code.trim() || !classification.evidenceNote.trim()) {
      errors.push('Activity classifications require a code and an evidence note.');
    }
  }
  return errors;
}

export function validateEconomicPriceQuote(
  quote: EconomicPriceQuote,
  definition: EconomicUnitDefinition | undefined
): string[] {
  const errors: string[] = [];
  if (!quote.id.trim()) errors.push('Price quote ID is required.');
  if (!definition) errors.push('Price quote references an unknown economic unit.');
  if (!isValidNonNegativeAmount(quote.amount) || !gt(quote.amount, ZERO)) errors.push('A price quote must be finite and greater than zero.');
  if (!/^[A-Z]{3,5}$/.test(quote.currency)) errors.push('Quote currency must be an uppercase 3–5 character code.');
  if (definition && quote.currency !== definition.currency) errors.push('Quote currency must match the economic unit currency; FX conversion is not implicit.');
  if (definition && quote.unitLabel !== definition.unitLabel) errors.push('Quote unit label must match its economic unit.');
  if (!quote.regionId.trim()) errors.push('Quote region ID is required.');
  if (!quote.source.trim()) errors.push('Price source is required.');
  if (!isIsoDate(quote.quoteDate) || !isIsoDate(quote.effectiveFrom)) errors.push('Quote date and effective-from date must use YYYY-MM-DD.');
  if (quote.effectiveTo && !isIsoDate(quote.effectiveTo)) errors.push('Effective-to date must use YYYY-MM-DD.');
  if (quote.effectiveTo && isIsoDate(quote.effectiveFrom) && Date.parse(quote.effectiveTo) < Date.parse(quote.effectiveFrom)) {
    errors.push('Effective-to date cannot precede effective-from date.');
  }
  return errors;
}

export function createEconomicUnitPriceRegistry(
  definitions: ReadonlyArray<EconomicUnitDefinition> = [],
  quotes: ReadonlyArray<EconomicPriceQuote> = []
): EconomicUnitPriceRegistry {
  const definitionMap: Record<string, EconomicUnitDefinition> = {};
  for (const definition of definitions) definitionMap[definition.id] = definition;
  return {
    schemaVersion: ECONOMIC_PRICE_REGISTRY_SCHEMA_VERSION,
    mode: 'SHADOW_ONLY',
    definitions: definitionMap,
    quotes: [...quotes],
  };
}

export function addEconomicPriceQuote(
  registry: EconomicUnitPriceRegistry,
  quote: EconomicPriceQuote
): { ok: boolean; registry: EconomicUnitPriceRegistry; errors: string[] } {
  const definition = registry.definitions[quote.economicUnitId];
  const errors = validateEconomicPriceQuote(quote, definition);
  if (registry.quotes.some((item) => item.id === quote.id)) errors.push('Price quote ID already exists.');
  if (errors.length) return { ok: false, registry, errors };
  return {
    ok: true,
    registry: { ...registry, quotes: [...registry.quotes, { ...quote }] },
    errors: [],
  };
}

/**
 * Resolve only the requested price kind and basis. Exact-region quotes outrank GLOBAL
 * quotes; no implicit FX conversion or reference-to-market substitution is performed.
 */
export function resolveEconomicPrice(
  registry: EconomicUnitPriceRegistry,
  request: PriceResolutionRequest
): EconomicPriceQuote | null {
  const definition = registry.definitions[request.economicUnitId];
  if (!definition || definition.currency !== request.currency || !isIsoDate(request.asOf)) return null;

  const candidates = registry.quotes.filter((quote) => {
    if (quote.economicUnitId !== request.economicUnitId ||
      quote.kind !== request.kind ||
      quote.basis !== request.basis ||
      quote.currency !== request.currency ||
      (quote.regionId !== request.regionId && quote.regionId !== 'GLOBAL')) return false;
    const date = Date.parse(request.asOf);
    const starts = Date.parse(quote.effectiveFrom);
    const ends = quote.effectiveTo ? Date.parse(quote.effectiveTo) : Number.POSITIVE_INFINITY;
    return starts <= date && date <= ends;
  });

  candidates.sort((a, b) => {
    const regionRank = Number(b.regionId === request.regionId) - Number(a.regionId === request.regionId);
    if (regionRank !== 0) return regionRank;
    const effectiveRank = Date.parse(b.effectiveFrom) - Date.parse(a.effectiveFrom);
    if (effectiveRank !== 0) return effectiveRank;
    const quoteDateRank = Date.parse(b.quoteDate) - Date.parse(a.quoteDate);
    if (quoteDateRank !== 0) return quoteDateRank;
    return a.id.localeCompare(b.id);
  });
  return candidates[0] ?? null;
}

function getSupplyChainArchetype(id: string): EconomicUnitArchetype {
  switch (id) {
    case 'food_staples':
    case 'energy_compute':
    case 'circular_water_waste':
      return 'COMMODITY_UTILITY';
    case 'hardware_retail':
    case 'healthcare_pharma':
    case 'orbital_aerospace':
      return 'CAPACITY_BOUND';
    case 'advisory_talent':
      return 'LABOR_EXPERTISE';
    case 'knowledge_media':
      return 'DIGITAL_LOW_MARGINAL_COST';
    default:
      return 'CAPACITY_BOUND';
  }
}

/**
 * Legacy supply-chain prices are registered as simulated reference quotes, not as
 * externally observed market prices. The native CRD code is a game-money unit.
 */
export function createDefaultEconomicUnitPriceRegistry(): EconomicUnitPriceRegistry {
  const definitions: EconomicUnitDefinition[] = SUPPLY_CHAINS.map((chain) => ({
    id: chain.productId,
    name: chain.productName,
    unitLabel: chain.unitLabel,
    archetype: getSupplyChainArchetype(chain.id),
    currency: ECONOMIC_SHADOW_CURRENCY,
    periodLabel: 'simulation period',
    activityClassifications: [{
      scheme: 'INTERNAL',
      code: 'supply-chain:' + chain.id,
      isPrimary: true,
      evidenceNote: 'Internal game supply-chain identifier; not an asserted ISIC or KBLI activity code.',
    }],
    costModel: {
      variableInputs: [
        {
          id: chain.id + ':production',
          category: 'MATERIAL',
          label: 'Legacy production cost',
          amountPerUnit: chain.unitProductionCost,
          currency: ECONOMIC_SHADOW_CURRENCY,
        },
        {
          id: chain.id + ':logistics',
          category: 'LOGISTICS',
          label: 'Legacy logistics cost',
          amountPerUnit: chain.unitLogisticsCost,
          currency: ECONOMIC_SHADOW_CURRENCY,
        },
      ],
      loadedLaborCostPerPeriod: ZERO,
      fixedOperatingCostPerPeriod: ZERO,
      depreciationPerPeriod: ZERO,
      financingCostPerPeriod: ZERO,
      expectedRiskLossPerPeriod: ZERO,
    },
  }));

  const quotes: EconomicPriceQuote[] = SUPPLY_CHAINS.map((chain) => ({
    id: 'legacy-reference:' + chain.id,
    economicUnitId: chain.productId,
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    amount: chain.unitSellingPrice,
    currency: ECONOMIC_SHADOW_CURRENCY,
    unitLabel: chain.unitLabel,
    regionId: 'GLOBAL',
    source: 'legacy-supply-chain-config',
    confidence: 'SIMULATED_BASELINE',
    quoteDate: SHADOW_BASELINE_EFFECTIVE_DATE,
    effectiveFrom: SHADOW_BASELINE_EFFECTIVE_DATE,
    taxTreatment: 'NOT_ASSESSED',
    notes: 'Preserved legacy in-game selling price; not an external market observation.',
  }));

  return createEconomicUnitPriceRegistry(definitions, quotes);
}

export interface EconomicUnitBaselineRates {
  currency: string;
  unitLabel: string;
  productionCost: BigNum | null;
  logisticsCost: BigNum | null;
  outputReferencePrice: BigNum | null;
  source: string;
  confidence: EconomicPriceConfidence | null;
}

export function getEconomicUnitBaselineRates(
  registry: EconomicUnitPriceRegistry,
  economicUnitId: string,
  asOf = SHADOW_BASELINE_EFFECTIVE_DATE
): EconomicUnitBaselineRates | null {
  const definition = registry.definitions[economicUnitId];
  if (!definition) return null;
  const quote = resolveEconomicPrice(registry, {
    economicUnitId,
    kind: 'REFERENCE',
    basis: 'OUTPUT',
    currency: definition.currency,
    regionId: 'GLOBAL',
    asOf,
  });
  const productionCost = definition.costModel.variableInputs.find(
    (item) => item.id.endsWith(':production')
  )?.amountPerUnit ?? null;
  const logisticsCost = definition.costModel.variableInputs.find(
    (item) => item.id.endsWith(':logistics')
  )?.amountPerUnit ?? null;
  return {
    currency: definition.currency,
    unitLabel: definition.unitLabel,
    productionCost,
    logisticsCost,
    outputReferencePrice: quote?.amount ?? null,
    source: quote?.source ?? 'no-reference-quote',
    confidence: quote?.confidence ?? null,
  };
}

export const DEFAULT_ECONOMIC_UNIT_PRICE_REGISTRY = createDefaultEconomicUnitPriceRegistry();

export function calculateEconomicUnitCost(
  definition: EconomicUnitDefinition,
  input: EconomicUnitCostInput
): EconomicUnitCostResult {
  const warnings: string[] = [];
  const invalid = (warning: string): EconomicUnitCostResult => ({
    status: 'INVALID_INPUT',
    currency: definition.currency,
    effectiveOutput: ZERO,
    variableCostPerUnit: ZERO,
    loadedLaborCostPerUnit: ZERO,
    fixedOperatingCostPerUnit: ZERO,
    depreciationCostPerUnit: ZERO,
    financingCostPerUnit: ZERO,
    expectedRiskLossPerUnit: ZERO,
    fullCostPerUnit: ZERO,
    totalPeriodCost: ZERO,
    capacityUtilizationPct: 0,
    warnings: [warning],
  });

  const definitionErrors = validateEconomicUnitDefinition(definition);
  if (definitionErrors.length) return invalid(definitionErrors.join(' '));
  if (!isValidNonNegativeAmount(input.demandUnitsPerPeriod)) return invalid('Demand must be finite and non-negative.');
  if (input.nominalCapacityPerPeriod && !isValidNonNegativeAmount(input.nominalCapacityPerPeriod)) {
    return invalid('Nominal capacity must be finite and non-negative.');
  }

  const ratios = [
    ratioPct(input.uptimePct),
    ratioPct(input.utilizationPct),
    ratioPct(input.yieldPct),
    ratioPct(input.inputCoveragePct),
    ratioPct(input.workforceCoveragePct),
  ];
  if (ratios.some((value) => !isValidPct(value))) return invalid('All production realization percentages must be between 0 and 100.');

  const costModel = definition.costModel;
  if (costModel.variableInputs.some((component) => component.currency !== definition.currency)) {
    return {
      ...invalid('Variable input costs use mixed currencies; FX conversion is required before calculation.'),
      status: 'CURRENCY_MISMATCH',
    };
  }

  const realizationFactor = ratios.reduce((factor, value) => factor * (value / 100), 1);
  const nominalCapacity = input.nominalCapacityPerPeriod ?? input.demandUnitsPerPeriod;
  const realizedCapacity = mulScalar(nominalCapacity, realizationFactor);
  const effectiveOutput = min(input.demandUnitsPerPeriod, realizedCapacity);
  if (!gt(effectiveOutput, ZERO)) {
    return {
      status: 'NO_OUTPUT',
      currency: definition.currency,
      effectiveOutput: ZERO,
      variableCostPerUnit: ZERO,
      loadedLaborCostPerUnit: ZERO,
      fixedOperatingCostPerUnit: ZERO,
      depreciationCostPerUnit: ZERO,
      financingCostPerUnit: ZERO,
      expectedRiskLossPerUnit: ZERO,
      fullCostPerUnit: ZERO,
      totalPeriodCost: ZERO,
      capacityUtilizationPct: 0,
      warnings: ['No realized output: unit cost cannot be allocated to zero production.'],
    };
  }

  const variableCostPerUnit = sumBigNums(costModel.variableInputs.map((component) => component.amountPerUnit));
  const loadedLaborCostPerUnit = div(costModel.loadedLaborCostPerPeriod, effectiveOutput);
  const fixedOperatingCostPerUnit = div(costModel.fixedOperatingCostPerPeriod, effectiveOutput);
  const depreciationCostPerUnit = div(costModel.depreciationPerPeriod, effectiveOutput);
  const financingCostPerUnit = div(costModel.financingCostPerPeriod, effectiveOutput);
  const expectedRiskLossPerUnit = div(costModel.expectedRiskLossPerPeriod, effectiveOutput);
  const fullCostPerUnit = sumBigNums([
    variableCostPerUnit,
    loadedLaborCostPerUnit,
    fixedOperatingCostPerUnit,
    depreciationCostPerUnit,
    financingCostPerUnit,
    expectedRiskLossPerUnit,
  ]);
  const totalPeriodCost = add(
    mul(variableCostPerUnit, effectiveOutput),
    sumBigNums([
      costModel.loadedLaborCostPerPeriod,
      costModel.fixedOperatingCostPerPeriod,
      costModel.depreciationPerPeriod,
      costModel.financingCostPerPeriod,
      costModel.expectedRiskLossPerPeriod,
    ])
  );
  const nominal = input.nominalCapacityPerPeriod ?? input.demandUnitsPerPeriod;
  const capacityUtilizationPct = gt(nominal, ZERO)
    ? Math.max(0, Math.min(100, toNumberClamped(mulScalar(div(effectiveOutput, nominal), 100))))
    : 0;

  if (definition.archetype === 'DIGITAL_LOW_MARGINAL_COST') {
    warnings.push('Digital unit economics retain period infrastructure and IP-related costs separately from marginal compute and delivery inputs.');
  }
  if (definition.archetype === 'FINANCIAL_INTERMEDIATION') {
    warnings.push('Funding cost and expected credit loss are separate period-cost drivers; expected loss must not be hidden inside a generic operating margin.');
  }

  return {
    status: 'CALCULATED',
    currency: definition.currency,
    effectiveOutput,
    variableCostPerUnit,
    loadedLaborCostPerUnit,
    fixedOperatingCostPerUnit,
    depreciationCostPerUnit,
    financingCostPerUnit,
    expectedRiskLossPerUnit,
    fullCostPerUnit,
    totalPeriodCost,
    capacityUtilizationPct,
    warnings,
  };
}

/** Expected credit loss = probability of default × loss given default × exposure at default. */
export function calculateExpectedCreditLoss(
  probabilityOfDefault: number,
  lossGivenDefault: number,
  exposureAtDefault: BigNum
): ExpectedCreditLossResult {
  if (!Number.isFinite(probabilityOfDefault) || probabilityOfDefault < 0 || probabilityOfDefault > 1 ||
    !Number.isFinite(lossGivenDefault) || lossGivenDefault < 0 || lossGivenDefault > 1 ||
    !isValidNonNegativeAmount(exposureAtDefault)) {
    return { ok: false, amount: ZERO, error: 'PD and LGD must be fractions from 0 to 1 and EAD must be non-negative.' };
  }
  return {
    ok: true,
    amount: mul(mulScalar(exposureAtDefault, probabilityOfDefault), mulScalar({ m: 1, e: 0 }, lossGivenDefault)),
    error: null,
  };
}
