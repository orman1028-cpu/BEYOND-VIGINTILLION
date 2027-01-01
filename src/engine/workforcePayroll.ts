import {
  add,
  div,
  eq,
  floor,
  fromNumber,
  gt,
  gte,
  min,
  max,
  mul,
  mulScalar,
  sub,
  subFloorZero,
  toNumberClamped,
  ZERO,
  ONE,
  type BigNum,
} from './bigNum';
import { BUSINESS_MAP } from './data/industries';
import { JOB_ROLES, getBusinessAssignedWorkers, getBusinessWorkforceMetrics } from './workforce';
import { getWorldTimeSnapshot } from './worldTime';
import { appendBalancedJournal, postSimpleJournal } from './regulatory/accounting';
import type { JournalEntry } from './regulatory/types';
import type {
  GameState,
  WorkforceEmployeeRecord,
  WorkforceEmploymentContract,
  WorkforceJkkRiskClass,
  WorkforceMonthlyPayrollRun,
  WorkforcePayrollBusinessPolicy,
  WorkforcePayrollRunLine,
  WorkforcePayrollSettlementKind,
  WorkforcePayrollWageTemplate,
  WorkforceTaxCategory,
  WorkforceTimeEntry,
} from './types';
import {
  createInitialWorkforceManagementState,
  getCurrentWorkforceDay,
  getWorkforceBusinessSchedule,
  normalizeWorkforceLegalComplianceState,
} from './workforceManagement';

export const INDONESIA_PAYROLL_RULEBOOK = {
  version: 'ID-PAYROLL-2026.12',
  currency: 'IDR',
  minimumWageSource: 'PP 49/2025 + UU 27/2026 Pasal 140; UMK/UMP must be configured by worksite and year',
  overtimeBaseDivisor: 173,
  deductionLimitRatio: 0.5,
  bpjsKesehatanWageCap: 12_000_000,
  bpjsJpWageCap: 10_547_400,
  bpjsKesehatanEmployeeRate: 0.01,
  bpjsKesehatanEmployerRate: 0.04,
  bpjsJhtEmployeeRate: 0.02,
  bpjsJhtEmployerRate: 0.037,
  bpjsJpEmployeeRate: 0.01,
  bpjsJpEmployerRate: 0.02,
  bpjsJkmEmployerRate: 0.003,
  pphJobExpenseRate: 0.05,
  pphJobExpenseAnnualCap: 6_000_000,
  pphPtkpAnnualByCategory: { A: 54_000_000, B: 63_000_000, C: 72_000_000 },
  references: [
    'UU 27/2026 Pasal 82-92, 115-118, 140',
    'PP 36/2021 jo. PP 49/2025',
    'PP 58/2023',
    'PMK 168/2023',
    'Perpres 64/2020',
    'PP 37/2021',
  ],
} as const;

export interface WorkforcePayrollActionResult {
  state: GameState;
  ok: boolean;
  message: string;
}

export interface WorkforcePayrollPolicyInput {
  businessId: string;
  regionCode: string;
  minimumWageMonthly: BigNum;
  minimumWageYear: number;
  fxIdrPerFunctionalUnit: number;
  fxReference: string;
  fxEffectiveAt: number;
  jkkRiskClass: WorkforceJkkRiskClass;
  bpjsKesehatanWageCapMonthly: BigNum;
  bpjsPensionWageCapMonthly: BigNum;
  bpjsCapsReference: string;
  isMicroOrSmallBusiness: boolean;
}

export interface WorkforcePayrollWageTemplateInput {
  businessId: string;
  roleId: string;
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
  taxCategory: WorkforceTaxCategory;
  ptkpAnnual: BigNum;
}

export interface CreateWorkforceEmployeeInput {
  businessId: string;
  roleId: string;
  employeeNumber: string;
  fullName: string;
  contractType: 'PKWT' | 'PKWTT';
  roleTitle: string;
  workplace: string;
  startDay: number;
  endDay?: number;
  pkwtReason?: 'project' | 'seasonal' | 'temporary' | 'new_product';
  probationMonths: number;
  monthlyBaseWage: BigNum;
  monthlyFixedAllowances: BigNum;
  monthlyVariableAllowances: BigNum;
  taxCategory: WorkforceTaxCategory;
  ptkpAnnual: BigNum;
  bpjsKesehatanEnrolled: boolean;
  bpjsKetenagakerjaanEnrolled: boolean;
  writtenContractReference: string;
  employerSignatureReference: string;
  employeeSignatureReference: string;
}

export interface WorkforceAbsenceInput {
  employeeId: string;
  paid: boolean;
  reasonReference: string;
}

export interface WorkforcePayrollSettlementInput {
  businessId: string;
  periodKey: string;
  kind: WorkforcePayrollSettlementKind;
}

type TerBracket = { upper?: number; rate: number };

// PP 58/2023, Lampiran A-C, published in DJP's "Cermat Pemotongan PPh 21/26".
const TER_A: TerBracket[] = [
  { upper: 5_400_000, rate: 0 },
  { upper: 5_650_000, rate: 0.0025 },
  { upper: 5_950_000, rate: 0.005 },
  { upper: 6_300_000, rate: 0.0075 },
  { upper: 6_750_000, rate: 0.01 },
  { upper: 7_500_000, rate: 0.0125 },
  { upper: 8_550_000, rate: 0.015 },
  { upper: 9_650_000, rate: 0.0175 },
  { upper: 10_050_000, rate: 0.02 },
  { upper: 10_350_000, rate: 0.0225 },
  { upper: 10_700_000, rate: 0.025 },
  { upper: 11_050_000, rate: 0.03 },
  { upper: 11_600_000, rate: 0.035 },
  { upper: 12_500_000, rate: 0.04 },
  { upper: 13_750_000, rate: 0.05 },
  { upper: 15_100_000, rate: 0.06 },
  { upper: 16_950_000, rate: 0.07 },
  { upper: 19_750_000, rate: 0.08 },
  { upper: 24_150_000, rate: 0.09 },
  { upper: 26_450_000, rate: 0.10 },
  { upper: 28_000_000, rate: 0.11 },
  { upper: 30_050_000, rate: 0.12 },
  { upper: 32_400_000, rate: 0.13 },
  { upper: 35_400_000, rate: 0.14 },
  { upper: 39_100_000, rate: 0.15 },
  { upper: 43_850_000, rate: 0.16 },
  { upper: 47_800_000, rate: 0.17 },
  { upper: 51_400_000, rate: 0.18 },
  { upper: 56_300_000, rate: 0.19 },
  { upper: 62_200_000, rate: 0.20 },
  { upper: 68_600_000, rate: 0.21 },
  { upper: 77_500_000, rate: 0.22 },
  { upper: 89_000_000, rate: 0.23 },
  { upper: 103_000_000, rate: 0.24 },
  { upper: 125_000_000, rate: 0.25 },
  { upper: 157_000_000, rate: 0.26 },
  { upper: 206_000_000, rate: 0.27 },
  { upper: 337_000_000, rate: 0.28 },
  { upper: 454_000_000, rate: 0.29 },
  { upper: 550_000_000, rate: 0.30 },
  { upper: 695_000_000, rate: 0.31 },
  { upper: 910_000_000, rate: 0.32 },
  { upper: 1_400_000_000, rate: 0.33 },
  { rate: 0.34 },
];

const TER_B: TerBracket[] = [
  { upper: 6_200_000, rate: 0 },
  { upper: 6_500_000, rate: 0.0025 },
  { upper: 6_850_000, rate: 0.005 },
  { upper: 7_300_000, rate: 0.0075 },
  { upper: 9_200_000, rate: 0.01 },
  { upper: 10_750_000, rate: 0.015 },
  { upper: 11_250_000, rate: 0.02 },
  { upper: 11_600_000, rate: 0.025 },
  { upper: 12_600_000, rate: 0.03 },
  { upper: 13_600_000, rate: 0.04 },
  { upper: 14_950_000, rate: 0.05 },
  { upper: 16_400_000, rate: 0.06 },
  { upper: 18_450_000, rate: 0.07 },
  { upper: 21_850_000, rate: 0.08 },
  { upper: 26_000_000, rate: 0.09 },
  { upper: 27_700_000, rate: 0.10 },
  { upper: 29_350_000, rate: 0.11 },
  { upper: 31_450_000, rate: 0.12 },
  { upper: 33_950_000, rate: 0.13 },
  { upper: 37_100_000, rate: 0.14 },
  { upper: 41_100_000, rate: 0.15 },
  { upper: 45_800_000, rate: 0.16 },
  { upper: 49_500_000, rate: 0.17 },
  { upper: 53_800_000, rate: 0.18 },
  { upper: 58_500_000, rate: 0.19 },
  { upper: 64_000_000, rate: 0.20 },
  { upper: 71_000_000, rate: 0.21 },
  { upper: 80_000_000, rate: 0.22 },
  { upper: 93_000_000, rate: 0.23 },
  { upper: 109_000_000, rate: 0.24 },
  { upper: 129_000_000, rate: 0.25 },
  { upper: 163_000_000, rate: 0.26 },
  { upper: 211_000_000, rate: 0.27 },
  { upper: 374_000_000, rate: 0.28 },
  { upper: 459_000_000, rate: 0.29 },
  { upper: 555_000_000, rate: 0.30 },
  { upper: 704_000_000, rate: 0.31 },
  { upper: 957_000_000, rate: 0.32 },
  { upper: 1_405_000_000, rate: 0.33 },
  { rate: 0.34 },
];

const TER_C: TerBracket[] = [
  { upper: 6_600_000, rate: 0 },
  { upper: 6_950_000, rate: 0.0025 },
  { upper: 7_350_000, rate: 0.005 },
  { upper: 7_800_000, rate: 0.0075 },
  { upper: 8_850_000, rate: 0.01 },
  { upper: 9_800_000, rate: 0.0125 },
  { upper: 10_950_000, rate: 0.015 },
  { upper: 11_200_000, rate: 0.0175 },
  { upper: 12_050_000, rate: 0.02 },
  { upper: 12_950_000, rate: 0.03 },
  { upper: 14_150_000, rate: 0.04 },
  { upper: 15_550_000, rate: 0.05 },
  { upper: 17_050_000, rate: 0.06 },
  { upper: 19_500_000, rate: 0.07 },
  { upper: 22_700_000, rate: 0.08 },
  { upper: 26_600_000, rate: 0.09 },
  { upper: 28_100_000, rate: 0.10 },
  { upper: 30_100_000, rate: 0.11 },
  { upper: 32_600_000, rate: 0.12 },
  { upper: 35_400_000, rate: 0.13 },
  { upper: 38_900_000, rate: 0.14 },
  { upper: 43_000_000, rate: 0.15 },
  { upper: 47_400_000, rate: 0.16 },
  { upper: 51_200_000, rate: 0.17 },
  { upper: 55_800_000, rate: 0.18 },
  { upper: 60_400_000, rate: 0.19 },
  { upper: 66_700_000, rate: 0.20 },
  { upper: 74_500_000, rate: 0.21 },
  { upper: 83_200_000, rate: 0.22 },
  { upper: 95_600_000, rate: 0.23 },
  { upper: 110_000_000, rate: 0.24 },
  { upper: 134_000_000, rate: 0.25 },
  { upper: 169_000_000, rate: 0.26 },
  { upper: 221_000_000, rate: 0.27 },
  { upper: 390_000_000, rate: 0.28 },
  { upper: 463_000_000, rate: 0.29 },
  { upper: 561_000_000, rate: 0.30 },
  { upper: 709_000_000, rate: 0.31 },
  { upper: 965_000_000, rate: 0.32 },
  { upper: 1_419_000_000, rate: 0.33 },
  { rate: 0.34 },
];

const JKK_RATE: Record<WorkforceJkkRiskClass, number> = {
  very_low: 0.0024,
  low: 0.0054,
  medium: 0.0089,
  high: 0.0127,
  very_high: 0.0174,
};

const employeeContractKey = (employeeId: string) => employeeId;
const templateKey = (businessId: string, roleId: string) => businessId + '::' + roleId;
const currentTimestamp = (state: GameState) =>
  state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;

function currentLegalState(state: GameState) {
  const management = state.workforceManagement ?? createInitialWorkforceManagementState();
  return management.legalCompliance ?? createInitialWorkforceManagementState().legalCompliance!;
}

function withLegalState(state: GameState, legalCompliance: ReturnType<typeof currentLegalState>): GameState {
  const management = state.workforceManagement ?? createInitialWorkforceManagementState();
  return { ...state, workforceManagement: { ...management, legalCompliance } };
}

export function getWorkforcePayrollPeriodKey(state: GameState): string {
  const timestamp = getWorldTimeSnapshot(state.worldTime).calendarTimestamp;
  const date = new Date(timestamp);
  return date.getUTCFullYear() + '-' + String(date.getUTCMonth() + 1).padStart(2, '0');
}

function isValidPeriodKey(periodKey: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)) return false;
  const [year, month] = periodKey.split('-').map(Number);
  return Number.isInteger(year) && year >= 2000 && year <= 2200 && month >= 1 && month <= 12;
}

function getPeriodSimulationDays(state: GameState, periodKey: string): { startDay: number; endDay: number; daysInMonth: number } {
  const [year, month] = periodKey.split('-').map(Number);
  const startTimestamp = Date.UTC(year, month - 1, 1);
  const nextMonthTimestamp = Date.UTC(year, month, 1);
  const simulationEpoch = state.worldTime.epochTimestamp - state.worldTime.timezoneOffsetMinutes * 60_000;
  const startDay = Math.floor((startTimestamp - simulationEpoch) / 86_400_000);
  const endDay = Math.floor((nextMonthTimestamp - 1 - simulationEpoch) / 86_400_000);
  return {
    startDay,
    endDay,
    daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

function getContractForPeriod(
  legal: ReturnType<typeof currentLegalState>,
  employeeId: string,
  startDay: number,
  endDay: number
): WorkforceEmploymentContract | null {
  const matches = (legal.employmentContracts ?? []).filter((contract) =>
    contract.employeeId === employeeId &&
    contract.startDay <= endDay &&
    (contract.endDay === undefined || contract.endDay >= startDay)
  );
  return matches.length === 1 ? matches[0] : null;
}

function isPtkpAllowed(category: WorkforceTaxCategory, ptkpAnnual: BigNum): boolean {
  const allowed = category === 'A'
    ? [54_000_000, 58_500_000]
    : category === 'B'
      ? [63_000_000, 67_500_000]
      : [72_000_000];
  return allowed.some((amount) => eq(ptkpAnnual, fromNumber(amount)));
}

function wageMeetsMinimumWage(
  monthlyBaseWage: BigNum,
  monthlyFixedAllowances: BigNum,
  monthlyVariableAllowances: BigNum,
  minimumWage: BigNum
): boolean {
  // Indonesian minimum wage may be met by base wage plus fixed allowances;
  // non-fixed allowances are excluded from the wage-floor calculation.
  const requiredWage = add(monthlyBaseWage, monthlyFixedAllowances);
  return gte(requiredWage, minimumWage);
}

function taxRateFor(gross: BigNum, category: WorkforceTaxCategory): number {
  const brackets = category === 'A' ? TER_A : category === 'B' ? TER_B : TER_C;
  const bracket = brackets.find((item) => item.upper === undefined || gte(fromNumber(item.upper), gross));
  return bracket?.rate ?? 0.34;
}

function calculateProgressivePph21(taxableIncome: BigNum): BigNum {
  const bands: Array<{ upper?: number; rate: number }> = [
    { upper: 60_000_000, rate: 0.05 },
    { upper: 250_000_000, rate: 0.15 },
    { upper: 500_000_000, rate: 0.25 },
    { upper: 5_000_000_000, rate: 0.30 },
    { rate: 0.35 },
  ];
  let lower = ZERO;
  let tax = ZERO;
  for (const band of bands) {
    const upper = band.upper === undefined ? null : fromNumber(band.upper);
    const bandAmount = upper
      ? min(subFloorZero(taxableIncome, lower), sub(upper, lower))
      : subFloorZero(taxableIncome, lower);
    if (gt(bandAmount, ZERO)) tax = add(tax, mulScalar(bandAmount, band.rate));
    if (!upper || gte(upper, taxableIncome)) break;
    lower = upper;
  }
  return tax;
}

function calculateAnnualTax(
  annualTaxableGross: BigNum,
  annualEmployeePension: BigNum,
  taxCategory: WorkforceTaxCategory,
  ptkpAnnual: BigNum = fromNumber(INDONESIA_PAYROLL_RULEBOOK.pphPtkpAnnualByCategory[taxCategory])
): BigNum {
  const jobExpense = min(
    mulScalar(annualTaxableGross, INDONESIA_PAYROLL_RULEBOOK.pphJobExpenseRate),
    fromNumber(INDONESIA_PAYROLL_RULEBOOK.pphJobExpenseAnnualCap)
  );
  const ptkp = ptkpAnnual;
  const taxableIncome = floor(div(subFloorZero(subFloorZero(annualTaxableGross, jobExpense), annualEmployeePension), fromNumber(1000)));
  return calculateProgressivePph21(subFloorZero(mulScalar(taxableIncome, 1000), ptkp));
}

function annualHistoryForLine(
  legal: ReturnType<typeof currentLegalState>,
  line: WorkforcePayrollRunLine,
  periodKey: string
): { taxableGross: BigNum; pensionDeduction: BigNum; pphWithheld: BigNum } {
  const taxYear = Number(periodKey.slice(0, 4));
  return (legal.monthlyPayrollRuns ?? []).filter((run) =>
    run.businessId === line.businessId &&
    Number(run.periodKey.slice(0, 4)) === taxYear &&
    run.periodKey < periodKey
  ).reduce((total, run) => {
    const matching = run.lines.filter((item) =>
      line.employeeId
        ? item.employeeId === line.employeeId
        : item.employeeId === undefined && item.roleId === line.roleId
    );
    for (const item of matching) {
      const taxableEmployerBenefits = add(
        add(item.jknEmployerPerWorker, item.jkkEmployerPerWorker),
        item.jkmEmployerPerWorker
      );
      total.taxableGross = add(total.taxableGross, add(item.monthlyGrossPerWorker, taxableEmployerBenefits));
      total.pensionDeduction = add(total.pensionDeduction, add(item.jhtEmployeePerWorker, item.jpEmployeePerWorker));
      total.pphWithheld = add(total.pphWithheld, item.pph21PerWorker);
    }
    return total;
  }, { taxableGross: ZERO, pensionDeduction: ZERO, pphWithheld: ZERO });
}

function calculateBpjsPerWorker(
  gross: BigNum,
  baseAndFixed: BigNum,
  policy: WorkforcePayrollBusinessPolicy
) {
  const jknEligibleWage = policy.isMicroOrSmallBusiness
    ? baseAndFixed
    : max(baseAndFixed, policy.minimumWageMonthly);
  const jknBase = min(jknEligibleWage, policy.bpjsKesehatanWageCapMonthly);
  const jpBase = min(baseAndFixed, policy.bpjsPensionWageCapMonthly);
  const jknEmployee = mulScalar(jknBase, INDONESIA_PAYROLL_RULEBOOK.bpjsKesehatanEmployeeRate);
  const jknEmployer = mulScalar(jknBase, INDONESIA_PAYROLL_RULEBOOK.bpjsKesehatanEmployerRate);
  const jhtEmployee = mulScalar(baseAndFixed, INDONESIA_PAYROLL_RULEBOOK.bpjsJhtEmployeeRate);
  const jhtEmployer = mulScalar(baseAndFixed, INDONESIA_PAYROLL_RULEBOOK.bpjsJhtEmployerRate);
  const jpEmployee = mulScalar(jpBase, INDONESIA_PAYROLL_RULEBOOK.bpjsJpEmployeeRate);
  const jpEmployer = mulScalar(jpBase, INDONESIA_PAYROLL_RULEBOOK.bpjsJpEmployerRate);
  const jkkEmployer = mulScalar(baseAndFixed, JKK_RATE[policy.jkkRiskClass]);
  const jkmEmployer = mulScalar(baseAndFixed, INDONESIA_PAYROLL_RULEBOOK.bpjsJkmEmployerRate);
  return {
    jknEmployee, jhtEmployee, jpEmployee,
    jknEmployer, jhtEmployer, jpEmployer, jkkEmployer, jkmEmployer,
  };
}

function periodTaxPph21(
  state: GameState,
  legal: ReturnType<typeof currentLegalState>,
  line: WorkforcePayrollRunLine,
  taxableGrossPerWorker: BigNum,
  periodKey: string,
  category: WorkforceTaxCategory,
  ptkpAnnual: BigNum
): BigNum {
  const month = Number(periodKey.slice(5, 7));
  if (month !== 12) return mulScalar(taxableGrossPerWorker, taxRateFor(taxableGrossPerWorker, category));
  const history = annualHistoryForLine(legal, line, periodKey);
  const annualGross = add(history.taxableGross, taxableGrossPerWorker);
  const annualPension = add(history.pensionDeduction, add(line.jhtEmployeePerWorker, line.jpEmployeePerWorker));
  const annualTax = calculateAnnualTax(annualGross, annualPension, category, ptkpAnnual);
  return subFloorZero(annualTax, history.pphWithheld);
}

function lineForWorker(
  input: {
    id: string;
    businessId: string;
    roleId: string;
    employeeId?: string;
    workerCount: BigNum;
    base: BigNum;
    fixed: BigNum;
    variable: BigNum;
    overtimeGross?: BigNum;
    regularPayFactor: number;
    taxCategory: WorkforceTaxCategory;
    ptkpAnnual: BigNum;
    policy: WorkforcePayrollBusinessPolicy;
    periodKey: string;
    state: GameState;
    legal: ReturnType<typeof currentLegalState>;
  }
): WorkforcePayrollRunLine | null {
  const safePayFactor = Number.isFinite(input.regularPayFactor)
    ? Math.max(0, Math.min(1, input.regularPayFactor))
    : 0;
  const fullMonthlyGross = add(add(input.base, input.fixed), input.variable);
  const proratedRegularGross = mulScalar(fullMonthlyGross, safePayFactor);
  const gross = add(proratedRegularGross, input.overtimeGross ?? ZERO);
  const baseAndFixedPayable = mulScalar(add(input.base, input.fixed), safePayFactor);
  const bpjs = calculateBpjsPerWorker(gross, baseAndFixedPayable, input.policy);
  const taxableGross = add(
    gross,
    add(add(bpjs.jknEmployer, bpjs.jkkEmployer), bpjs.jkmEmployer)
  );
  const placeholder: WorkforcePayrollRunLine = {
    id: input.id,
    businessId: input.businessId,
    roleId: input.roleId,
    ...(input.employeeId ? { employeeId: input.employeeId } : {}),
    workerCount: input.workerCount,
    monthlyGrossPerWorker: gross,
    pph21PerWorker: ZERO,
    jknEmployeePerWorker: bpjs.jknEmployee,
    jhtEmployeePerWorker: bpjs.jhtEmployee,
    jpEmployeePerWorker: bpjs.jpEmployee,
    netPayPerWorker: ZERO,
    ptkpAnnualPerWorker: input.ptkpAnnual,
    jknEmployerPerWorker: bpjs.jknEmployer,
    jhtEmployerPerWorker: bpjs.jhtEmployer,
    jpEmployerPerWorker: bpjs.jpEmployer,
    jkkEmployerPerWorker: bpjs.jkkEmployer,
    jkmEmployerPerWorker: bpjs.jkmEmployer,
  };
  const pph21 = periodTaxPph21(
    input.state,
    input.legal,
    placeholder,
    taxableGross,
    input.periodKey,
    input.taxCategory,
    input.ptkpAnnual
  );
  const employeeContributions = add(add(bpjs.jknEmployee, bpjs.jhtEmployee), bpjs.jpEmployee);
  const totalDeduction = add(pph21, employeeContributions);
  if (!gte(mulScalar(gross, INDONESIA_PAYROLL_RULEBOOK.deductionLimitRatio), totalDeduction)) return null;
  return {
    ...placeholder,
    pph21PerWorker: pph21,
    netPayPerWorker: subFloorZero(gross, totalDeduction),
  };
}

/**
 * Monthly salaried workers must have an attendance/absence record for every
 * scheduled workday in the active contract period. Clocked work is paid by
 * scheduled-minute ratio; approved paid absence preserves the day, while
 * unpaid absence contributes zero payable minutes.
 */
function calculateIndividualAttendancePayFactor(
  state: GameState,
  legal: ReturnType<typeof currentLegalState>,
  employeeId: string,
  businessId: string,
  periodKey: string,
  activeStartDay: number,
  activeEndDay: number,
  schedule: ReturnType<typeof getWorkforceBusinessSchedule>
): { factor: number; message?: string } {
  const localEpoch = state.worldTime.epochTimestamp - state.worldTime.timezoneOffsetMinutes * 60_000;
  const entries = (legal.timeEntries ?? []).filter((entry) =>
    entry.employeeId === employeeId &&
    entry.businessId === businessId &&
    entry.periodKey === periodKey &&
    entry.day >= activeStartDay &&
    entry.day <= activeEndDay
  );
  const byDay = new Map<number, WorkforceTimeEntry[]>();
  for (const entry of entries) {
    const group = byDay.get(entry.day) ?? [];
    group.push(entry);
    byDay.set(entry.day, group);
  }
  let expectedMinutes = 0;
  let payableMinutes = 0;
  const scheduledDays = schedule.workDaysPerWeek === 6 ? 6 : 5;
  for (let day = activeStartDay; day <= activeEndDay; day += 1) {
    const weekday = new Date(localEpoch + day * 86_400_000).getUTCDay();
    const isScheduledDay = weekday >= 1 && weekday <= scheduledDays;
    if (!isScheduledDay) continue;
    const scheduledMinutes = Math.max(1, Math.round(
      (schedule.workDaysPerWeek === 6 && weekday === 6
        ? (schedule.shortDayHours ?? Math.max(1, Math.min(schedule.hoursPerShift, 5)))
        : schedule.hoursPerShift) * 60
    ));
    expectedMinutes += scheduledMinutes;
    const dayEntries = byDay.get(day) ?? [];
    if (dayEntries.length !== 1) {
      return { factor: 0, message: dayEntries.length > 1
        ? 'Duplicate time records exist for employee ' + employeeId + ' on simulation day ' + day + '.'
        : 'Attendance is incomplete for employee ' + employeeId + ' on scheduled workday ' + day + '.' };
    }
    const entry = dayEntries[0];
    if (entry.status === 'open') {
      return { factor: 0, message: 'Clock-out is missing for employee ' + employeeId + ' on simulation day ' + day + '.' };
    }
    if (entry.status === 'paid_absence') {
      payableMinutes += scheduledMinutes;
    } else if (entry.status === 'worked') {
      if (entry.clockInElapsedSeconds === undefined || entry.clockOutElapsedSeconds === undefined ||
        entry.workedMinutes <= 0) {
        return { factor: 0, message: 'A completed clock-in/clock-out record is required for employee ' + employeeId + ' on day ' + day + '.' };
      }
      payableMinutes += Math.min(scheduledMinutes, entry.workedMinutes);
    }
  }
  if (expectedMinutes <= 0) return { factor: 0, message: 'No scheduled work minutes were found for employee ' + employeeId + ' in ' + periodKey + '.' };
  return { factor: Math.max(0, Math.min(1, payableMinutes / expectedMinutes)) };
}

function calculateRunTotals(lines: WorkforcePayrollRunLine[]) {
  return lines.reduce((total, line) => {
    const workerCount = line.workerCount;
    const gross = mul(line.monthlyGrossPerWorker, workerCount);
    const pph = mul(line.pph21PerWorker, workerCount);
    const employeeBpjsPerWorker = add(add(line.jknEmployeePerWorker, line.jhtEmployeePerWorker), line.jpEmployeePerWorker);
    const employerBpjsPerWorker = add(
      add(add(line.jknEmployerPerWorker, line.jhtEmployerPerWorker), line.jpEmployerPerWorker),
      add(line.jkkEmployerPerWorker, line.jkmEmployerPerWorker)
    );
    const employeeBpjs = mul(employeeBpjsPerWorker, workerCount);
    const employerBpjs = mul(employerBpjsPerWorker, workerCount);
    const net = mul(line.netPayPerWorker, workerCount);
    return {
      gross: add(total.gross, gross),
      pph: add(total.pph, pph),
      employeeBpjs: add(total.employeeBpjs, employeeBpjs),
      net: add(total.net, net),
      employerBpjs: add(total.employerBpjs, employerBpjs),
    };
  }, { gross: ZERO, pph: ZERO, employeeBpjs: ZERO, net: ZERO, employerBpjs: ZERO });
}

function isValidMonthlyPeriod(periodKey: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey);
}

function getSimulationDayForUtcTimestamp(state: GameState, timestamp: number): number {
  const localEpoch = state.worldTime.epochTimestamp - state.worldTime.timezoneOffsetMinutes * 60_000;
  return Math.floor((timestamp - localEpoch) / 86_400_000);
}

function getPeriodRange(state: GameState, periodKey: string) {
  const [year, month] = periodKey.split('-').map(Number);
  const startTimestamp = Date.UTC(year, month - 1, 1);
  const nextTimestamp = Date.UTC(year, month, 1);
  return {
    startDay: getSimulationDayForUtcTimestamp(state, startTimestamp),
    endDay: getSimulationDayForUtcTimestamp(state, nextTimestamp - 1),
    daysInMonth: new Date(Date.UTC(year, month, 0)).getUTCDate(),
  };
}

function getUnpaidAbsenceDays(legal: ReturnType<typeof currentLegalState>, employeeId: string, periodKey: string): number {
  return new Set((legal.timeEntries ?? []).filter((entry) =>
    entry.employeeId === employeeId && entry.periodKey === periodKey && entry.status === 'unpaid_absence'
  ).map((entry) => entry.day)).size;
}

function createPayrollJournal(
  state: GameState,
  policy: WorkforcePayrollBusinessPolicy,
  runId: string,
  businessId: string,
  periodKey: string,
  totals: ReturnType<typeof calculateRunTotals>,
  currency: string
) {
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { ok: false as const, registry: state.corporateRegistry, message: 'No active legal entity is available for payroll accounting.' };
  if (entity.functionalCurrency !== currency) {
    return { ok: false as const, registry: state.corporateRegistry, message: 'Payroll currency does not match the active legal entity functional currency.' };
  }
  const fx = fromNumber(policy.fxIdrPerFunctionalUnit);
  const gross = div(add(totals.gross, totals.employerBpjs), fx);
  const net = div(totals.net, fx);
  const tax = div(totals.pph, fx);
  const social = div(add(totals.employeeBpjs, totals.employerBpjs), fx);
  const lines: JournalEntry['lines'] = [
    { accountCode: 'EXPENSE.PAYROLL', description: 'Monthly gross wages and employer BPJS contributions — ' + periodKey, currency, debit: gross, credit: ZERO },
    { accountCode: 'LIABILITY.PAYROLL_PAYABLE', description: 'Employee net payroll payable — ' + periodKey, currency, debit: ZERO, credit: net },
    { accountCode: 'LIABILITY.PPH21_PAYABLE', description: 'PPh 21 withheld — ' + periodKey, currency, debit: ZERO, credit: tax },
    { accountCode: 'LIABILITY.BPJS_PAYABLE', description: 'Employee and employer BPJS contributions — ' + periodKey, currency, debit: ZERO, credit: social },
  ];
  return appendBalancedJournal(state.corporateRegistry, {
    id: 'journal-' + state.corporateRegistry.nextJournalSequence,
    transactionId: 'workforce-monthly-payroll:' + runId,
    postedAt: currentTimestamp(state),
    description: 'Monthly workforce payroll — ' + businessId + ' — ' + periodKey,
    entityId: entity.id,
    sourceType: 'workforce_payroll',
    periodKey,
    reference: 'Workforce payroll run ' + runId,
    foreignCurrency: 'IDR',
    foreignAmount: add(totals.gross, totals.employerBpjs),
    fxRateToFunctional: 1 / policy.fxIdrPerFunctionalUnit,
    lines,
  });
}

export function configureWorkforcePayrollPolicy(
  state: GameState,
  input: WorkforcePayrollPolicyInput
): WorkforcePayrollActionResult {
  const business = state.businesses[input.businessId];
  if (!BUSINESS_MAP[input.businessId] || !business || business.owned <= 0) {
    return { state, ok: false, message: 'An owned business is required to configure its payroll profile.' };
  }
  if (
    !input.regionCode.trim() || !gt(input.minimumWageMonthly, ZERO) ||
    !Number.isInteger(input.minimumWageYear) || input.minimumWageYear < 2020 || input.minimumWageYear > 2100 ||
    !Number.isFinite(input.fxIdrPerFunctionalUnit) || input.fxIdrPerFunctionalUnit <= 0 ||
    input.fxReference.trim().length < 3 || !Number.isFinite(input.fxEffectiveAt) ||
    !gt(input.bpjsKesehatanWageCapMonthly, ZERO) || !gt(input.bpjsPensionWageCapMonthly, ZERO) ||
    input.bpjsCapsReference.trim().length < 3 ||
    !Object.prototype.hasOwnProperty.call(JKK_RATE, input.jkkRiskClass)
  ) {
    return { state, ok: false, message: 'Worksite region, statutory minimum wage, current FX reference, and JKK risk class must be configured.' };
  }
  const legal = currentLegalState(state);
  const previous = legal.payrollPolicies?.[input.businessId];
  if (previous?.fullPayrollEnabled && (
    !eq(previous.minimumWageMonthly, input.minimumWageMonthly) ||
    previous.minimumWageYear !== input.minimumWageYear ||
    previous.fxIdrPerFunctionalUnit !== input.fxIdrPerFunctionalUnit ||
    previous.isMicroOrSmallBusiness !== input.isMicroOrSmallBusiness ||
    !eq(previous.bpjsKesehatanWageCapMonthly, input.bpjsKesehatanWageCapMonthly) ||
    !eq(previous.bpjsPensionWageCapMonthly, input.bpjsPensionWageCapMonthly) ||
    previous.bpjsCapsReference !== input.bpjsCapsReference.trim()
  )) {
    return { state, ok: false, message: 'Disable full payroll and settle outstanding liabilities before changing the minimum-wage or FX basis.' };
  }
  const policy: WorkforcePayrollBusinessPolicy = {
    regionCode: input.regionCode.trim().slice(0, 32),
    minimumWageMonthly: input.minimumWageMonthly,
    minimumWageYear: input.minimumWageYear,
    bpjsKesehatanWageCapMonthly: input.bpjsKesehatanWageCapMonthly,
    bpjsPensionWageCapMonthly: input.bpjsPensionWageCapMonthly,
    bpjsCapsReference: input.bpjsCapsReference.trim().slice(0, 160),
    isMicroOrSmallBusiness: input.isMicroOrSmallBusiness,
    fxIdrPerFunctionalUnit: input.fxIdrPerFunctionalUnit,
    fxReference: input.fxReference.trim().slice(0, 160),
    fxEffectiveAt: Math.floor(input.fxEffectiveAt),
    jkkRiskClass: input.jkkRiskClass,
    fullPayrollEnabled: previous?.fullPayrollEnabled ?? false,
  };
  return {
    state: withLegalState(state, {
      ...legal,
      payrollPolicies: { ...(legal.payrollPolicies ?? {}), [input.businessId]: policy },
    }),
    ok: true,
    message: 'Worksite payroll profile saved. Wage floor and FX are now tied to a dated source reference.',
  };
}

export function setWorkforcePayrollWageTemplate(
  state: GameState,
  input: WorkforcePayrollWageTemplateInput
): WorkforcePayrollActionResult {
  const business = state.businesses[input.businessId];
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  const policy = currentLegalState(state).payrollPolicies?.[input.businessId];
  if (!business || business.owned <= 0 || !JOB_ROLES[input.roleId] || !gt(assigned, ZERO) || !policy) {
    return { state, ok: false, message: 'Configure a worksite payroll profile and active role headcount before setting a wage template.' };
  }
  if (
    [input.monthlyBaseWage, input.monthlyFixedAllowances, input.monthlyVariableAllowances]
      .some((amount) => !Number.isFinite(amount.m) || !Number.isFinite(amount.e) || amount.m < 0) ||
    !gt(add(add(input.monthlyBaseWage, input.monthlyFixedAllowances), input.monthlyVariableAllowances), ZERO) ||
    !isPtkpAllowed(input.taxCategory, input.ptkpAnnual)
  ) {
    return { state, ok: false, message: 'Monthly wage components must be finite, non-negative IDR values and have a positive total.' };
  }
  if (!wageMeetsMinimumWage(input.monthlyBaseWage, input.monthlyFixedAllowances, input.monthlyVariableAllowances, policy.minimumWageMonthly)) {
    return { state, ok: false, message: 'The role template is below the configured local minimum wage basis.' };
  }
  const legal = currentLegalState(state);
  const template: WorkforcePayrollWageTemplate = {
    ...input,
    updatedAt: currentTimestamp(state),
  };
  return {
    state: withLegalState(state, {
      ...legal,
      payrollWageTemplates: { ...(legal.payrollWageTemplates ?? {}), [templateKey(input.businessId, input.roleId)]: template },
    }),
    ok: true,
    message: 'Monthly IDR wage template saved for the unregistered employee cohort in this role.',
  };
}

export function createWorkforceEmployee(
  state: GameState,
  input: CreateWorkforceEmployeeInput
): WorkforcePayrollActionResult {
  const business = state.businesses[input.businessId];
  const policy = currentLegalState(state).payrollPolicies?.[input.businessId];
  const assigned = getBusinessAssignedWorkers(state, input.businessId)[input.roleId] ?? ZERO;
  if (!business || business.owned <= 0 || !JOB_ROLES[input.roleId] || !policy || !gt(assigned, ZERO)) {
    return { state, ok: false, message: 'Owned business, configured payroll profile, and active job role are required.' };
  }
  const employeeNumber = input.employeeNumber.trim();
  const fullName = input.fullName.trim();
  const references = [input.writtenContractReference, input.employerSignatureReference, input.employeeSignatureReference].map((item) => item.trim());
  if (!employeeNumber || !fullName || employeeNumber.length > 64 || fullName.length > 120 ||
    references.some((item) => item.length < 3)) {
    return { state, ok: false, message: 'Employee number, employee name, written contract reference, and both signature references are required.' };
  }
  const legal = currentLegalState(state);
  if ((legal.employees ?? []).some((employee) => employee.employeeNumber.toLowerCase() === employeeNumber.toLowerCase())) {
    return { state, ok: false, message: 'Employee number already exists.' };
  }
  const activeForRole = (legal.employees ?? []).filter((employee) =>
    employee.businessId === input.businessId && employee.roleId === input.roleId && employee.status === 'active'
  ).length;
  if (!gt(subFloorZero(assigned, fromNumber(activeForRole)), ZERO)) {
    return { state, ok: false, message: 'The role has no unregistered assigned headcount available.' };
  }
  if (!wageMeetsMinimumWage(input.monthlyBaseWage, input.monthlyFixedAllowances, input.monthlyVariableAllowances, policy.minimumWageMonthly)) {
    return { state, ok: false, message: 'The signed employment contract is below the configured local minimum wage basis.' };
  }
  const startDay = Math.floor(input.startDay);
  const currentDay = getCurrentWorkforceDay(state);
  if (!Number.isFinite(startDay) || startDay < 0 || startDay > currentDay) {
    return { state, ok: false, message: 'Employment start day must be a valid simulation day that has already occurred.' };
  }
  if (!Number.isInteger(input.probationMonths) || input.probationMonths < 0 || input.probationMonths > 3) {
    return { state, ok: false, message: 'Probation may not exceed three months.' };
  }
  if (input.contractType === 'PKWT') {
    if (!input.endDay || input.endDay <= startDay || !input.pkwtReason || input.probationMonths !== 0 || input.endDay - startDay > 730) {
      return { state, ok: false, message: 'PKWT requires a temporary-work reason, an end day within two years, and no probation period.' };
    }
  } else if (input.endDay !== undefined || input.pkwtReason !== undefined) {
    return { state, ok: false, message: 'PKWTT has no fixed end day or PKWT-only reason.' };
  }
  if (!input.bpjsKesehatanEnrolled || !input.bpjsKetenagakerjaanEnrolled) {
    return { state, ok: false, message: 'Mandatory BPJS Kesehatan and BPJS Ketenagakerjaan enrollment must be recorded for full payroll.' };
  }

  const employeeSequence = legal.nextEmployeeSequence ?? (legal.employees?.length ?? 0) + 1;
  const contractSequence = legal.nextContractSequence ?? (legal.employmentContracts?.length ?? 0) + 1;
  const employeeId = 'employee-' + employeeSequence;
  const contractId = 'employment-contract-' + contractSequence;
  const timestamp = currentTimestamp(state);
  const employee: WorkforceEmployeeRecord = {
    id: employeeId,
    employeeNumber,
    fullName,
    businessId: input.businessId,
    roleId: input.roleId,
    status: 'active',
    hireDay: startDay,
    taxCategory: input.taxCategory,
    ptkpAnnual: input.ptkpAnnual,
    bpjsKesehatanEnrolled: true,
    bpjsKetenagakerjaanEnrolled: true,
    createdAt: timestamp,
  };
  const contract: WorkforceEmploymentContract = {
    id: contractId,
    employeeId,
    type: input.contractType,
    roleTitle: input.roleTitle.trim().slice(0, 120),
    workplace: input.workplace.trim().slice(0, 160),
    startDay,
    ...(input.endDay !== undefined ? { endDay: Math.floor(input.endDay) } : {}),
    ...(input.pkwtReason ? { pkwtReason: input.pkwtReason } : {}),
    probationMonths: input.probationMonths,
    monthlyBaseWage: input.monthlyBaseWage,
    monthlyFixedAllowances: input.monthlyFixedAllowances,
    monthlyVariableAllowances: input.monthlyVariableAllowances,
    writtenContractReference: references[0].slice(0, 160),
    employerSignatureReference: references[1].slice(0, 160),
    employeeSignatureReference: references[2].slice(0, 160),
    signedAt: timestamp,
  };
  return {
    state: withLegalState(state, {
      ...legal,
      employees: [...(legal.employees ?? []), employee].slice(-10000),
      employmentContracts: [...(legal.employmentContracts ?? []), contract].slice(-20000),
      nextEmployeeSequence: employeeSequence + 1,
      nextContractSequence: contractSequence + 1,
    }),
    ok: true,
    message: 'Employee identity and signed employment contract created. The employee is included in the individual payroll roster.',
  };
}

export function terminateWorkforceEmployee(
  state: GameState,
  employeeId: string,
  terminationReference: string,
  options?: { settleEarlyPkwtIndemnity?: boolean }
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const employee = legal.employees?.find((item) => item.id === employeeId && item.status === 'active');
  if (!employee) return { state, ok: false, message: 'Active employee not found.' };
  if (terminationReference.trim().length < 3) {
    return { state, ok: false, message: 'A termination decision/reference is required.' };
  }
  const day = getCurrentWorkforceDay(state);
  const latestContract = (legal.employmentContracts ?? [])
    .filter((item) => item.employeeId === employeeId)
    .sort((a, b) => a.startDay - b.startDay)
    .slice(-1)[0];
  let indemnityUsd = ZERO;
  let nextRegistry = state.corporateRegistry;
  let nextCash = state.cash;
  let nextProfit = state.lifetimeNetProfit;

  if (latestContract?.type === 'PKWT' && latestContract.endDay !== undefined && day < latestContract.endDay) {
    if (!options?.settleEarlyPkwtIndemnity) {
      return {
        state,
        ok: false,
        message: 'PKWT cannot be ended before its agreed expiry through ordinary termination. The statutory remaining-term indemnity has not been modelled.',
      };
    }
    const policy = legal.payrollPolicies?.[employee.businessId];
    if (!policy) {
      return { state, ok: false, message: 'Worksite payroll policy is required to convert PKWT termination indemnity.' };
    }
    const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
      ?? state.corporateRegistry.entities.find((item) => item.isActive);
    if (!entity || entity.functionalCurrency.toUpperCase() !== 'USD') {
      return { state, ok: false, message: 'An active USD parent legal entity is required to settle PKWT remaining-term indemnity.' };
    }
    const remainingDays = Math.max(1, latestContract.endDay - day);
    const remainingMonths = Math.max(1, Math.ceil(remainingDays / 30));
    const monthlyFixedIdr = add(latestContract.monthlyBaseWage, latestContract.monthlyFixedAllowances);
    const indemnityIdr = mulScalar(monthlyFixedIdr, remainingMonths);
    indemnityUsd = div(indemnityIdr, fromNumber(policy.fxIdrPerFunctionalUnit));
    if (!gte(state.cash, indemnityUsd)) {
      return {
        state,
        ok: false,
        message: 'Insufficient company cash to pay the statutory PKWT remaining-term indemnity ($' + toNumberClamped(indemnityUsd).toFixed(2) + ').',
      };
    }
    const indemnityJournal = postSimpleJournal(state.corporateRegistry, {
      transactionId: 'workforce-pkwt-indemnity:' + employeeId + ':' + day,
      entityId: entity.id,
      description: 'Early PKWT termination statutory remaining-term indemnity — ' + employee.employeeNumber + ' (' + remainingMonths + ' mo)',
      postedAt: currentTimestamp(state),
      sourceType: 'payroll_payment',
      debitAccount: 'EXPENSE.PAYROLL',
      creditAccount: 'ASSET.CASH',
      amount: indemnityUsd,
      currency: entity.functionalCurrency,
      reference: terminationReference.trim().slice(0, 160),
    });
    if (!indemnityJournal.ok) {
      return { state, ok: false, message: indemnityJournal.message };
    }
    nextRegistry = indemnityJournal.registry;
    nextCash = sub(state.cash, indemnityUsd);
    nextProfit = sub(state.lifetimeNetProfit, indemnityUsd);
  }

  const assigned = state.workforce.assignments[employee.businessId]?.[employee.roleId] ?? ZERO;
  if (!gte(assigned, ONE)) return { state, ok: false, message: 'Assigned role headcount is inconsistent with the employee roster.' };
  const nextAssignments = {
    ...state.workforce.assignments,
    [employee.businessId]: {
      ...state.workforce.assignments[employee.businessId],
      [employee.roleId]: subFloorZero(assigned, ONE),
    },
  };
  const nextEmployees = (legal.employees ?? []).map((item) =>
    item.id === employeeId
      ? { ...item, status: 'terminated' as const, terminationDay: day, terminationReference: terminationReference.trim().slice(0, 160) }
      : item
  );
  return {
    state: withLegalState({
      ...state,
      cash: nextCash,
      corporateRegistry: nextRegistry,
      lifetimeNetProfit: nextProfit,
      workforce: { ...state.workforce, assignments: nextAssignments },
    }, {
      ...legal,
      employees: nextEmployees,
      employmentCohorts: (legal.employmentCohorts ?? []).map((cohort) =>
        cohort.businessId === employee.businessId && cohort.roleId === employee.roleId
          ? { ...cohort, tenureVerified: false, evidenceReference: undefined }
          : cohort
      ),
    }),
    ok: true,
    message: gt(indemnityUsd, ZERO)
      ? 'Early PKWT terminated with statutory remaining-term indemnity paid ($' + toNumberClamped(indemnityUsd).toFixed(2) + ').'
      : 'Employee lifecycle closed, assigned headcount reduced, and historical cohort tenure evidence flagged for review.',
  };
}

export function clockInWorkforceEmployee(state: GameState, employeeId: string): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const employee = legal.employees?.find((item) => item.id === employeeId && item.status === 'active');
  if (!employee) return { state, ok: false, message: 'Active employee not found.' };
  const day = getCurrentWorkforceDay(state);
  if ((legal.timeEntries ?? []).some((item) => item.employeeId === employeeId && item.day === day)) {
    return { state, ok: false, message: 'A time or absence record already exists for this employee today.' };
  }
  if ((legal.timeEntries ?? []).some((item) => item.employeeId === employeeId && item.status === 'open')) {
    return { state, ok: false, message: 'The employee already has an open time-clock entry.' };
  }
  const policy = legal.payrollPolicies?.[employee.businessId];
  if (!policy?.fullPayrollEnabled) return { state, ok: false, message: 'Enable full payroll for the employee worksite before using individual timekeeping.' };
  const sequence = legal.nextTimeEntrySequence ?? (legal.timeEntries?.length ?? 0) + 1;
  const snapshot = getWorldTimeSnapshot(state.worldTime);
  const periodKey = snapshot.calendarTimestamp > 0
    ? new Date(snapshot.calendarTimestamp).getUTCFullYear() + '-' + String(new Date(snapshot.calendarTimestamp).getUTCMonth() + 1).padStart(2, '0')
    : getWorkforcePayrollPeriodKey(state);
  const entry: WorkforceTimeEntry = {
    id: 'workforce-time-' + sequence,
    employeeId,
    businessId: employee.businessId,
    periodKey,
    day,
    status: 'open',
    clockInElapsedSeconds: state.worldTime.elapsedSeconds,
    breakMinutes: 0,
    workedMinutes: 0,
    recordedAt: currentTimestamp(state),
  };
  return {
    state: withLegalState(state, {
      ...legal,
      timeEntries: [...(legal.timeEntries ?? []), entry].slice(-50000),
      nextTimeEntrySequence: sequence + 1,
    }),
    ok: true,
    message: 'Employee clock-in recorded against the simulation clock.',
  };
}

export function clockOutWorkforceEmployee(
  state: GameState,
  employeeId: string,
  breakMinutes: number
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const open = [...(legal.timeEntries ?? [])].reverse().find((item) =>
    item.employeeId === employeeId && item.status === 'open'
  );
  if (!open) return { state, ok: false, message: 'No open time-clock entry exists for this employee.' };
  if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > 240) {
    return { state, ok: false, message: 'Break minutes must be between 0 and 240.' };
  }
  const elapsedSeconds = state.worldTime.elapsedSeconds - (open.clockInElapsedSeconds ?? state.worldTime.elapsedSeconds);
  if (elapsedSeconds <= 0 || elapsedSeconds > 86_400) {
    return { state, ok: false, message: 'The clocked interval must be positive and no longer than 24 hours.' };
  }
  const totalMinutes = Math.floor(elapsedSeconds / 60);
  const workedMinutes = Math.max(0, totalMinutes - breakMinutes);
  if (workedMinutes >= 240 && breakMinutes < 30) {
    return { state, ok: false, message: 'A rest break of at least 30 minutes is required after four continuous work hours.' };
  }
  const nextEntries = (legal.timeEntries ?? []).map((item) => item.id === open.id
    ? { ...item, status: 'worked' as const, clockOutElapsedSeconds: state.worldTime.elapsedSeconds, breakMinutes, workedMinutes, recordedAt: currentTimestamp(state) }
    : item
  );
  return {
    state: withLegalState(state, { ...legal, timeEntries: nextEntries }),
    ok: true,
    message: 'Employee clock-out saved. Work duration and rest break are now part of the monthly time sheet.',
  };
}

export function recordWorkforceEmployeeAbsence(
  state: GameState,
  input: WorkforceAbsenceInput
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const employee = legal.employees?.find((item) => item.id === input.employeeId && item.status === 'active');
  if (!employee) return { state, ok: false, message: 'Active employee not found.' };
  if (input.reasonReference.trim().length < 3) return { state, ok: false, message: 'An absence reason/reference is required.' };
  const day = getCurrentWorkforceDay(state);
  if ((legal.timeEntries ?? []).some((item) => item.employeeId === input.employeeId && item.day === day)) {
    return { state, ok: false, message: 'A time or absence record already exists for this employee today.' };
  }
  const sequence = legal.nextTimeEntrySequence ?? (legal.timeEntries?.length ?? 0) + 1;
  const snapshot = getWorldTimeSnapshot(state.worldTime);
  const periodKey = new Date(snapshot.calendarTimestamp).getUTCFullYear() + '-' +
    String(new Date(snapshot.calendarTimestamp).getUTCMonth() + 1).padStart(2, '0');
  const entry: WorkforceTimeEntry = {
    id: 'workforce-time-' + sequence,
    employeeId: input.employeeId,
    businessId: employee.businessId,
    periodKey,
    day,
    status: input.paid ? 'paid_absence' : 'unpaid_absence',
    breakMinutes: 0,
    workedMinutes: 0,
    absenceReference: input.reasonReference.trim().slice(0, 160),
    recordedAt: currentTimestamp(state),
  };
  return {
    state: withLegalState(state, { ...legal, timeEntries: [...(legal.timeEntries ?? []), entry].slice(-50000), nextTimeEntrySequence: sequence + 1 }),
    ok: true,
    message: input.paid ? 'Paid absence recorded. The monthly wage will not be reduced.' : 'Unpaid absence recorded and will be considered in the monthly payroll calculation.',
  };
}

export function enableFullWorkforcePayroll(state: GameState, businessId: string): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const policy = legal.payrollPolicies?.[businessId];
  const business = state.businesses[businessId];
  if (!policy || !business || business.owned <= 0) return { state, ok: false, message: 'Configure an owned worksite payroll profile first.' };
  if (policy.minimumWageYear !== new Date(getWorldTimeSnapshot(state.worldTime).calendarTimestamp).getUTCFullYear()) {
    return { state, ok: false, message: 'The minimum-wage profile year does not match the current payroll year.' };
  }
  if ((legal.overtimeEntries ?? []).some((item) =>
    item.businessId === businessId && item.paidAt === undefined && item.monthlyPayrollRunId === undefined
  )) {
    return { state, ok: false, message: 'Settle legacy cohort overtime liabilities before converting this worksite to individual monthly payroll.' };
  }
  const assignments = getBusinessAssignedWorkers(state, businessId);
  for (const [roleId, assigned] of Object.entries(assignments)) {
    if (!gt(assigned, ZERO)) continue;
    const employees = (legal.employees ?? []).filter((employee) =>
      employee.businessId === businessId && employee.roleId === roleId && employee.status === 'active'
    );
    const individualCount = fromNumber(employees.length);
    const residual = subFloorZero(assigned, individualCount);
    if (gt(residual, ZERO) && !legal.payrollWageTemplates?.[templateKey(businessId, roleId)]) {
      return { state, ok: false, message: 'A minimum-wage-validated IDR wage template is required for the remaining ' + roleId + ' cohort.' };
    }
    for (const employee of employees) {
      if (!getContractForPeriod(legal, employee.id, employee.hireDay, employee.terminationDay ?? 8_000_000_000)) {
        return { state, ok: false, message: 'Every named employee must have exactly one signed employment contract before full payroll is enabled.' };
      }
    }
  }
  return {
    state: withLegalState(state, {
      ...legal,
      payrollPolicies: { ...legal.payrollPolicies, [businessId]: { ...policy, fullPayrollEnabled: true } },
    }),
    ok: true,
    message: 'Full payroll enabled for this worksite. The legacy workforce cost pool will be reduced proportionally to prevent double counting.',
  };
}

export function runWorkforceMonthlyPayroll(
  state: GameState,
  businessId: string,
  periodKey: string
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const policy = legal.payrollPolicies?.[businessId];
  if (!policy?.fullPayrollEnabled) return { state, ok: false, message: 'Enable full payroll after setting the worksite policy and all wage templates.' };
  if (!isValidMonthlyPeriod(periodKey) || periodKey >= getWorkforcePayrollPeriodKey(state)) {
    return { state, ok: false, message: 'Only a closed payroll month can be calculated.' };
  }
  if ((legal.monthlyPayrollRuns ?? []).some((run) => run.businessId === businessId && run.periodKey === periodKey)) {
    return { state, ok: false, message: 'A payroll run already exists for this business and period. It cannot be accrued twice.' };
  }
  const business = state.businesses[businessId];
  if (!business || business.owned <= 0) return { state, ok: false, message: 'Owned business not found.' };
  const period = getPeriodRange(state, periodKey);
  const schedule = getWorkforceBusinessSchedule(state, businessId);
  const overtimeInPeriod = (legal.overtimeEntries ?? []).filter((item) =>
    item.businessId === businessId &&
    item.day >= period.startDay && item.day <= period.endDay &&
    item.paidAt === undefined && item.monthlyPayrollRunId === undefined
  );
  const unassignedOvertime = overtimeInPeriod.filter((item) => !item.employeeId);
  if (unassignedOvertime.length) {
    return { state, ok: false, message: 'Every overtime record for a full-payroll worksite must identify the employee. Convert or settle legacy cohort overtime before running monthly payroll.' };
  }
  const overtimeByEmployee = new Map<string, BigNum>();
  for (const entry of overtimeInPeriod) {
    if (!entry.employeeId) continue;
    overtimeByEmployee.set(entry.employeeId, add(overtimeByEmployee.get(entry.employeeId) ?? ZERO, entry.grossAmount));
  }
  const employeesById = new Set((legal.employees ?? []).map((item) => item.id));
  const orphanOvertime = overtimeInPeriod.find((item) => !item.employeeId || !employeesById.has(item.employeeId));
  if (orphanOvertime) return { state, ok: false, message: 'An overtime record references an employee who is not in the workforce directory.' };
  const lines: WorkforcePayrollRunLine[] = [];
  const assignments = getBusinessAssignedWorkers(state, businessId);
  for (const [roleId, assigned] of Object.entries(assignments)) {
    if (!gt(assigned, ZERO)) continue;
    const roleEmployees = (legal.employees ?? []).filter((employee) =>
      employee.businessId === businessId && employee.roleId === roleId &&
      employee.hireDay <= period.endDay &&
      (employee.terminationDay === undefined || employee.terminationDay >= period.startDay)
    );
    let namedCount = 0;
    for (const employee of roleEmployees) {
      const contract = getContractForPeriod(legal, employee.id, period.startDay, period.endDay);
      if (!contract) return { state, ok: false, message: 'Employee ' + employee.employeeNumber + ' has no signed employment contract covering ' + periodKey + '.' };
      if (
        !contract.writtenContractReference.trim() ||
        !contract.employerSignatureReference.trim() ||
        !contract.employeeSignatureReference.trim()
      ) return { state, ok: false, message: 'A contract signature reference is missing for employee ' + employee.employeeNumber + '.' };
      const activeStart = Math.max(period.startDay, employee.hireDay, contract.startDay);
      const activeEnd = Math.min(period.endDay, employee.terminationDay ?? period.endDay, contract.endDay ?? period.endDay);
      if (activeEnd < activeStart) continue;
      const attendance = calculateIndividualAttendancePayFactor(
        state, legal, employee.id, businessId, periodKey, activeStart, activeEnd, schedule
      );
      if (attendance.message) return { state, ok: false, message: attendance.message };
      const line = lineForWorker({
        id: 'payroll-line-' + businessId + '-' + periodKey + '-' + employee.id,
        businessId,
        roleId,
        employeeId: employee.id,
        workerCount: ONE,
        base: contract.monthlyBaseWage,
        fixed: contract.monthlyFixedAllowances,
        variable: contract.monthlyVariableAllowances,
        overtimeGross: overtimeByEmployee.get(employee.id) ?? ZERO,
        regularPayFactor: attendance.factor,
        taxCategory: employee.taxCategory,
        ptkpAnnual: employee.ptkpAnnual,
        policy,
        periodKey,
        state,
        legal,
      });
      if (!line) return { state, ok: false, message: 'Total payroll deductions exceed 50% of gross wage for employee ' + employee.employeeNumber + '.' };
      lines.push(line);
      namedCount += 1;
    }
    const remaining = subFloorZero(assigned, fromNumber(namedCount));
    if (gt(remaining, ZERO)) {
      const template = legal.payrollWageTemplates?.[templateKey(businessId, roleId)];
      if (!template) return { state, ok: false, message: 'Missing bulk wage template for residual ' + roleId + ' employee cohort.' };
      const line = lineForWorker({
        id: 'payroll-line-' + businessId + '-' + periodKey + '-' + roleId + '-cohort',
        businessId,
        roleId,
        workerCount: remaining,
        base: template.monthlyBaseWage,
        fixed: template.monthlyFixedAllowances,
        variable: template.monthlyVariableAllowances,
        regularPayFactor: 1,
        taxCategory: template.taxCategory,
        ptkpAnnual: template.ptkpAnnual,
        policy,
        periodKey,
        state,
        legal,
      });
      if (!line) return { state, ok: false, message: 'Total payroll deductions exceed 50% of gross wage for ' + roleId + ' bulk cohort.' };
      lines.push(line);
    }
  }
  if (!lines.length) return { state, ok: false, message: 'No active employees are available for this payroll period.' };
  const totals = calculateRunTotals(lines);
  const runSequence = legal.nextMonthlyPayrollSequence ?? (legal.monthlyPayrollRuns?.length ?? 0) + 1;
  const runId = 'workforce-monthly-' + runSequence;
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity) return { state, ok: false, message: 'An active legal entity is required to post the payroll journal.' };
  const journal = createPayrollJournal(state, policy, runId, businessId, periodKey, totals, entity.functionalCurrency);
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const run: WorkforceMonthlyPayrollRun = {
    id: runId,
    businessId,
    periodKey,
    createdAt: currentTimestamp(state),
    functionalCurrency: entity.functionalCurrency,
    fxIdrPerFunctionalUnit: policy.fxIdrPerFunctionalUnit,
    lines,
    grossWages: totals.gross,
    pph21Withheld: totals.pph,
    employeeBpjsContributions: totals.employeeBpjs,
    netPayable: totals.net,
    employerBpjsContributions: totals.employerBpjs,
    totalEmployerCost: add(totals.gross, totals.employerBpjs),
  };
  return {
    state: withLegalState({
      ...state,
      corporateRegistry: journal.registry,
      lifetimeNetProfit: sub(state.lifetimeNetProfit, div(run.totalEmployerCost, fromNumber(policy.fxIdrPerFunctionalUnit))),
    }, {
      ...legal,
      monthlyPayrollRuns: [...(legal.monthlyPayrollRuns ?? []), run],
      overtimeEntries: (legal.overtimeEntries ?? []).map((item) =>
        overtimeInPeriod.some((overtime) => overtime.id === item.id)
          ? { ...item, monthlyPayrollRunId: runId }
          : item
      ),
      monthlyNetPayable: add(legal.monthlyNetPayable ?? ZERO, div(run.netPayable, fromNumber(policy.fxIdrPerFunctionalUnit))),
      pph21Payable: add(legal.pph21Payable ?? ZERO, div(run.pph21Withheld, fromNumber(policy.fxIdrPerFunctionalUnit))),
      bpjsPayable: add(legal.bpjsPayable ?? ZERO, div(add(run.employeeBpjsContributions, run.employerBpjsContributions), fromNumber(policy.fxIdrPerFunctionalUnit))),
      nextMonthlyPayrollSequence: runSequence + 1,
    }),
    ok: true,
    message: 'Monthly payroll accrued for ' + periodKey + '. Gross wages, PPh 21, worker/employer BPJS and net pay are now separately payable.',
  };
}

export function settleWorkforceMonthlyPayroll(
  state: GameState,
  input: WorkforcePayrollSettlementInput
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const run = legal.monthlyPayrollRuns?.find((item) => item.businessId === input.businessId && item.periodKey === input.periodKey);
  if (!run) return { state, ok: false, message: 'Monthly payroll run not found.' };
  const now = currentTimestamp(state);
  const fx = fromNumber(run.fxIdrPerFunctionalUnit);
  const business = state.businesses[input.businessId];
  if (!business || business.owned <= 0) return { state, ok: false, message: 'Payroll business is no longer active.' };
  let amountIdr: BigNum;
  let payableCode: string;
  let alreadyPaid: boolean;
  if (input.kind === 'net_pay') {
    amountIdr = run.netPayable;
    payableCode = 'LIABILITY.PAYROLL_PAYABLE';
    alreadyPaid = run.netPaidAt !== undefined;
  } else if (input.kind === 'pph21') {
    amountIdr = run.pph21Withheld;
    payableCode = 'LIABILITY.PPH21_PAYABLE';
    alreadyPaid = run.pph21RemittedAt !== undefined;
  } else {
    amountIdr = add(run.employeeBpjsContributions, run.employerBpjsContributions);
    payableCode = 'LIABILITY.BPJS_PAYABLE';
    alreadyPaid = run.bpjsRemittedAt !== undefined;
  }
  if (alreadyPaid) return { state, ok: false, message: 'This payroll liability has already been settled.' };
  const amount = div(amountIdr, fx);
  if (!gt(amount, ZERO)) return { state, ok: false, message: 'There is no amount to settle for this liability.' };
  if (!gte(state.cash, amount)) return { state, ok: false, message: 'Company cash is insufficient for this payroll settlement.' };
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity' && item.isActive)
    ?? state.corporateRegistry.entities.find((item) => item.isActive);
  if (!entity || entity.functionalCurrency !== run.functionalCurrency) {
    return { state, ok: false, message: 'The payroll run currency no longer matches the active legal entity.' };
  }
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: 'workforce-monthly-settle:' + run.id + ':' + input.kind,
    entityId: entity.id,
    description: 'Settlement of ' + input.kind + ' for payroll ' + input.businessId + ' — ' + input.periodKey,
    postedAt: now,
    sourceType: 'payroll_payment',
    debitAccount: payableCode,
    creditAccount: 'ASSET.CASH',
    amount,
    currency: entity.functionalCurrency,
    reference: run.id,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const monthlyPayrollRuns = (legal.monthlyPayrollRuns ?? []).map((item) => {
    if (item.id !== run.id) return item;
    if (input.kind === 'net_pay') return { ...item, netPaidAt: now };
    if (input.kind === 'pph21') return { ...item, pph21RemittedAt: now };
    return { ...item, bpjsRemittedAt: now };
  });
  return {
    state: withLegalState({
      ...state,
      cash: sub(state.cash, amount),
      corporateRegistry: journal.registry,
    }, {
      ...legal,
      monthlyPayrollRuns,
      monthlyNetPayable: input.kind === 'net_pay' ? subFloorZero(legal.monthlyNetPayable ?? ZERO, amount) : legal.monthlyNetPayable,
      pph21Payable: input.kind === 'pph21' ? subFloorZero(legal.pph21Payable ?? ZERO, amount) : legal.pph21Payable,
      bpjsPayable: input.kind === 'bpjs' ? subFloorZero(legal.bpjsPayable ?? ZERO, amount) : legal.bpjsPayable,
    }),
    ok: true,
    message: input.kind === 'net_pay' ? 'Employee net wages paid.' : input.kind === 'pph21' ? 'PPh 21 remitted.' : 'BPJS contributions remitted.',
  };
}

export function bulkClockInWorkforceEmployees(
  state: GameState,
  businessId: string
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  if (!legal.payrollPolicies?.[businessId]?.fullPayrollEnabled) {
    return { state, ok: false, message: 'Enable full payroll for this worksite before recording bulk attendance.' };
  }
  const day = getCurrentWorkforceDay(state);
  const eligible = (legal.employees ?? []).filter((emp) =>
    emp.businessId === businessId &&
    emp.status === 'active' &&
    !(legal.timeEntries ?? []).some((entry) => entry.employeeId === emp.id && (entry.day === day || entry.status === 'open'))
  );
  if (eligible.length === 0) {
    return { state, ok: false, message: 'All active named employees on this worksite already have today’s time record or an open clock-in.' };
  }
  let nextState = state;
  let count = 0;
  for (const emp of eligible) {
    const res = clockInWorkforceEmployee(nextState, emp.id);
    if (res.ok) {
      nextState = res.state;
      count += 1;
    }
  }
  return count > 0
    ? { state: nextState, ok: true, message: `Clocked in ${count} employee(s) for ${BUSINESS_MAP[businessId]?.name ?? businessId}.` }
    : { state, ok: false, message: 'No eligible employees could be clocked in.' };
}

export function bulkClockOutWorkforceEmployees(
  state: GameState,
  businessId: string,
  breakMinutes = 30
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const openEmployees = (legal.employees ?? []).filter((emp) =>
    emp.businessId === businessId &&
    emp.status === 'active' &&
    (legal.timeEntries ?? []).some((entry) => entry.employeeId === emp.id && entry.status === 'open')
  );
  if (openEmployees.length === 0) {
    return { state, ok: false, message: 'No active named employees on this worksite have an open time-clock shift.' };
  }
  let nextState = state;
  let count = 0;
  let lastError = 'Wait until at least 1 minute has elapsed before clocking out open shifts.';
  for (const emp of openEmployees) {
    const open = [...(currentLegalState(nextState).timeEntries ?? [])].reverse().find((e) => e.employeeId === emp.id && e.status === 'open');
    if (!open) continue;
    const elapsedSeconds = nextState.worldTime.elapsedSeconds - (open.clockInElapsedSeconds ?? nextState.worldTime.elapsedSeconds);
    const totalMinutes = Math.floor(elapsedSeconds / 60);
    if (totalMinutes <= 0 || elapsedSeconds > 86_400) {
      lastError = 'Shift duration must be between 1 minute and 24 hours before clocking out.';
      continue;
    }
    const desiredBreak = totalMinutes >= 270
      ? Math.max(30, Math.min(240, Math.floor(breakMinutes)))
      : Math.min(Math.max(0, Math.floor(breakMinutes)), Math.max(0, totalMinutes - 1));
    const res = clockOutWorkforceEmployee(nextState, emp.id, desiredBreak);
    if (res.ok) {
      nextState = res.state;
      count += 1;
    } else {
      lastError = res.message;
    }
  }
  return count > 0
    ? { state: nextState, ok: true, message: `Clocked out ${count} employee(s) cleanly.` }
    : { state, ok: false, message: lastError };
}

/**
 * Deterministically materializes daily attendance entries for a completed simulation
 * day on worksites with full individual payroll enabled. Approved leave requests map
 * to paid_absence / unpaid_absence; remaining active staff receive scheduled worked shifts.
 * Existing entries for that employee & day are never overwritten.
 */
export function syncWorkforceDailyAttendanceForDay(
  state: GameState,
  day: number,
  businessIdFilter?: string
): GameState {
  if (!Number.isInteger(day) || day < 0) return state;
  const legal = currentLegalState(state);
  const employees = legal.employees ?? [];
  if (employees.length === 0) return state;

  const existingTimeEntries = legal.timeEntries ?? [];
  const existingEmpOnDay = new Set<string>();
  const absenceCountByRoleDay = new Map<string, number>();

  for (const entry of existingTimeEntries) {
    if (entry.day !== day) continue;
    existingEmpOnDay.add(entry.employeeId);
    if (entry.status === 'paid_absence' || entry.status === 'unpaid_absence') {
      const emp = employees.find((e) => e.id === entry.employeeId);
      if (emp) {
        const key = `${emp.businessId}::${emp.roleId}`;
        absenceCountByRoleDay.set(key, (absenceCountByRoleDay.get(key) ?? 0) + 1);
      }
    }
  }

  const localEpoch = state.worldTime.epochTimestamp - state.worldTime.timezoneOffsetMinutes * 60_000;
  const dayDate = new Date(localEpoch + day * 86_400_000);
  const weekday = dayDate.getUTCDay();
  const periodKey = dayDate.getUTCFullYear() + '-' + String(dayDate.getUTCMonth() + 1).padStart(2, '0');
  const recordedAt = state.worldTime.epochTimestamp + day * 86_400_000 + 61_200_000;
  const leaveRequests = state.workforceManagement?.leaveRequests ?? [];

  let nextSeq = legal.nextTimeEntrySequence ?? existingTimeEntries.length + 1;
  const generated: WorkforceTimeEntry[] = [];

  for (const emp of employees) {
    if (businessIdFilter && emp.businessId !== businessIdFilter) continue;
    if (emp.status !== 'active') continue;
    if (emp.hireDay > day) continue;
    if (emp.terminationDay !== undefined && emp.terminationDay < day) continue;
    if (legal.payrollPolicies?.[emp.businessId]?.fullPayrollEnabled !== true) continue;
    if (existingEmpOnDay.has(emp.id)) continue;

    const contract = getContractForPeriod(legal, emp.id, day, day);
    if (!contract) continue;

    const schedule = getWorkforceBusinessSchedule(state, emp.businessId);
    const scheduledDays = schedule.workDaysPerWeek === 6 ? 6 : 5;
    if (weekday < 1 || weekday > scheduledDays) continue;

    const matchingLeaves = leaveRequests.filter((req) =>
      req.status === 'approved' &&
      req.businessId === emp.businessId &&
      req.roleId === emp.roleId &&
      day >= req.startDay &&
      day < req.startDay + req.durationDays
    );
    const approvedLeaveHeadcount = matchingLeaves.reduce((sum, req) => sum + toNumberClamped(req.employeeCount), 0);
    const roleDayKey = `${emp.businessId}::${emp.roleId}`;
    const usedAbsences = absenceCountByRoleDay.get(roleDayKey) ?? 0;

    if (usedAbsences < approvedLeaveHeadcount && matchingLeaves.length > 0) {
      absenceCountByRoleDay.set(roleDayKey, usedAbsences + 1);
      const primaryLeave = matchingLeaves[0];
      const payFactor = primaryLeave.payFactorPct ?? (primaryLeave.type === 'unpaid' ? 0 : 100);
      generated.push({
        id: 'workforce-time-' + nextSeq,
        employeeId: emp.id,
        businessId: emp.businessId,
        periodKey,
        day,
        status: payFactor > 0 ? 'paid_absence' : 'unpaid_absence',
        breakMinutes: 0,
        workedMinutes: 0,
        absenceReference: 'Auto-synced leave ' + primaryLeave.id,
        recordedAt,
      });
    } else {
      const shiftHours = schedule.workDaysPerWeek === 6 && weekday === 6
        ? (schedule.shortDayHours ?? Math.max(1, Math.min(schedule.hoursPerShift, 5)))
        : schedule.hoursPerShift;
      const scheduledMinutes = Math.max(1, Math.round(shiftHours * 60));
      const breakMinutes = scheduledMinutes >= 240 ? 30 : 0;
      const clockInElapsedSeconds = day * 86_400 + schedule.shiftStartHour * 3600;
      const clockOutElapsedSeconds = clockInElapsedSeconds + (scheduledMinutes + breakMinutes) * 60;
      generated.push({
        id: 'workforce-time-' + nextSeq,
        employeeId: emp.id,
        businessId: emp.businessId,
        periodKey,
        day,
        status: 'worked',
        clockInElapsedSeconds,
        clockOutElapsedSeconds,
        breakMinutes,
        workedMinutes: scheduledMinutes,
        recordedAt,
      });
    }
    existingEmpOnDay.add(emp.id);
    nextSeq += 1;
  }

  if (generated.length === 0) return state;
  return withLegalState(state, {
    ...legal,
    timeEntries: [...existingTimeEntries, ...generated].slice(-50000),
    nextTimeEntrySequence: nextSeq,
  });
}

export function backfillWorkforceAttendance(
  state: GameState,
  businessId?: string,
  upToExclusiveDay = getCurrentWorkforceDay(state)
): WorkforcePayrollActionResult {
  const legal = currentLegalState(state);
  const relevantEmployees = (legal.employees ?? []).filter((emp) =>
    emp.status === 'active' &&
    (!businessId || emp.businessId === businessId) &&
    legal.payrollPolicies?.[emp.businessId]?.fullPayrollEnabled === true
  );
  if (relevantEmployees.length === 0) {
    return { state, ok: false, message: 'No active full-payroll employees found to synchronize attendance.' };
  }
  const earliestHire = relevantEmployees.reduce((minDay, emp) => Math.min(minDay, emp.hireDay), upToExclusiveDay);
  const startDay = Math.max(0, Math.max(earliestHire, upToExclusiveDay - 365));
  const beforeCount = legal.timeEntries?.length ?? 0;
  let nextState = state;
  for (let d = startDay; d < upToExclusiveDay; d += 1) {
    nextState = syncWorkforceDailyAttendanceForDay(nextState, d, businessId);
  }
  const afterCount = currentLegalState(nextState).timeEntries?.length ?? 0;
  const added = Math.max(0, afterCount - beforeCount);
  return {
    state: nextState,
    ok: true,
    message: added > 0
      ? `Synchronized ${added} missing historical attendance record(s) up to yesterday.`
      : 'All historical scheduled workdays up to yesterday are already recorded.',
  };
}

/** Portion of the legacy revenue-derived payroll pool still attributable to businesses not yet on full payroll. */
export function getLegacyWorkforcePayrollCoverageFactor(state: GameState): number {
  let totalWeight = ZERO;
  let legacyWeight = ZERO;
  const legal = currentLegalState(state);
  for (const [businessId, roles] of Object.entries(state.workforce.assignments)) {
    const business = state.businesses[businessId];
    if (!business || business.owned <= 0) continue;
    const needs = getBusinessWorkforceMetrics(state, businessId, business).needs;
    const fullPayroll = legal.payrollPolicies?.[businessId]?.fullPayrollEnabled === true;
    for (const need of needs) {
      const activeHeadcount = gte(need.assigned, need.required) ? need.required : need.assigned;
      if (!gt(activeHeadcount, ZERO)) continue;
      const weight = mulScalar(activeHeadcount, Number.isFinite(need.wageWeight) && need.wageWeight > 0 ? need.wageWeight : 1);
      totalWeight = add(totalWeight, weight);
      if (!fullPayroll) legacyWeight = add(legacyWeight, weight);
    }
    // Preserve no orphan role weighting when metrics are temporarily unavailable.
    if (needs.length === 0) {
      for (const [roleId, headcount] of Object.entries(roles)) {
        if (!gt(headcount, ZERO)) continue;
        const weight = mulScalar(headcount, JOB_ROLES[roleId]?.wageWeight ?? 1);
        totalWeight = add(totalWeight, weight);
        if (!fullPayroll) legacyWeight = add(legacyWeight, weight);
      }
    }
  }
  return gt(totalWeight, ZERO)
    ? Math.max(0, Math.min(1, toNumberClamped(div(legacyWeight, totalWeight))))
    : 1;
}
