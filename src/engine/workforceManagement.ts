import { add, deserializeBN, floor, fromNumber, gt, isValidBN, min, mulScalar, serializeBN, subFloorZero, ZERO, type BigNum } from './bigNum';
import {
  createInitialWorkforceEnterpriseState,
  normalizeWorkforceEnterpriseState,
  serializeWorkforceEnterpriseState,
} from './workforceEnterprise';
import type {
  GameState,
  SerializedWorkforceManagementState,
  WorkforceAttendanceEntry,
  WorkforceBusinessSchedule,
  WorkforceLeaveRequest,
  WorkforceManagementState,
  WorkforceRequisition,
  WorkforceLegalComplianceState,
  WorkforceEmploymentCohort,
  WorkforceOvertimeEntry,
  WorkforceRestBreakEntry,
  WorkforcePayrollLedgerEntry,
  WorkforceWageContract,
  WorkforceEmployeeRecord,
  WorkforceEmploymentContract,
  WorkforceTimeEntry,
  WorkforcePayrollBusinessPolicy,
  WorkforcePayrollWageTemplate,
  WorkforcePayrollRunLine,
  WorkforceMonthlyPayrollRun,
  WorkforceTaxCategory,
  WorkforceJkkRiskClass,
} from './types';

export const DEFAULT_WORKFORCE_SCHEDULE: WorkforceBusinessSchedule = {
  shiftsPerDay: 1,
  workDaysPerWeek: 5,
  hoursPerShift: 8,
  shiftStartHour: 8,
  jurisdictionId: 'ID',
};

export function createInitialWorkforceLegalComplianceState(): WorkforceLegalComplianceState {
  return {
    employmentCohorts: [],
    wageContracts: {},
    overtimeEntries: [],
    restBreakEntries: [],
    payrollLedger: [],
    payrollPayable: ZERO,
    nextEmploymentSequence: 1,
    nextOvertimeSequence: 1,
    nextBreakSequence: 1,
    nextPayrollSequence: 1,
    payrollPolicies: {},
    payrollWageTemplates: {},
    employees: [],
    employmentContracts: [],
    timeEntries: [],
    monthlyPayrollRuns: [],
    monthlyNetPayable: ZERO,
    pph21Payable: ZERO,
    bpjsPayable: ZERO,
    nextEmployeeSequence: 1,
    nextContractSequence: 1,
    nextTimeEntrySequence: 1,
    nextMonthlyPayrollSequence: 1,
  };
}

export function createInitialWorkforceManagementState(): WorkforceManagementState {
  return {
    schedules: {},
    requisitions: [],
    leaveRequests: [],
    attendanceEntries: [],
    legalCompliance: createInitialWorkforceLegalComplianceState(),
    enterprise: createInitialWorkforceEnterpriseState(),
    nextRequisitionSequence: 1,
    nextLeaveSequence: 1,
  };
}


export function getWorkforceBusinessSchedule(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string
): WorkforceBusinessSchedule {
  return state.workforceManagement?.schedules?.[businessId] ?? DEFAULT_WORKFORCE_SCHEDULE;
}

/** Defensive parser for legal/payroll records added after save schema v17. */
export function normalizeWorkforceLegalComplianceState(raw: unknown): WorkforceLegalComplianceState {
  const defaults = createInitialWorkforceLegalComplianceState();
  if (typeof raw !== 'object' || raw === null) return defaults;
  const value = raw as Record<string, unknown>;
  const employmentCohorts: WorkforceEmploymentCohort[] = Array.isArray(value.employmentCohorts)
    ? value.employmentCohorts.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .slice(-5000).flatMap((item) => {
        if (typeof item.id !== 'string' || typeof item.businessId !== 'string' || typeof item.roleId !== 'string') return [];
        const employeeCount = deserializeBN(item.employeeCount, ZERO);
        if (!gt(employeeCount, ZERO)) return [];
        return [{
          id: item.id.slice(0, 128),
          businessId: item.businessId.slice(0, 128),
          roleId: item.roleId.slice(0, 128),
          employeeCount,
          startedDay: finiteInt(item.startedDay, 0, 0, 8_000_000_000),
          tenureVerified: item.tenureVerified === true,
          ...(typeof item.evidenceReference === 'string' && item.evidenceReference.trim()
            ? { evidenceReference: item.evidenceReference.trim().slice(0, 160) }
            : {}),
        }];
      })
    : [];

  const wageContracts: Record<string, WorkforceWageContract> = {};
  if (typeof value.wageContracts === 'object' && value.wageContracts !== null) {
    for (const [key, candidate] of Object.entries(value.wageContracts as Record<string, unknown>)) {
      if (!key || key.length > 260 || typeof candidate !== 'object' || candidate === null) continue;
      const rawContract = candidate as Record<string, unknown>;
      const monthlyBaseWage = deserializeBN(rawContract.monthlyBaseWage, ZERO);
      const monthlyFixedAllowances = deserializeBN(rawContract.monthlyFixedAllowances, ZERO);
      const monthlyVariableAllowances = deserializeBN(rawContract.monthlyVariableAllowances, ZERO);
      if (!gt(add(add(monthlyBaseWage, monthlyFixedAllowances), monthlyVariableAllowances), ZERO)) continue;
      wageContracts[key] = {
        monthlyBaseWage,
        monthlyFixedAllowances,
        monthlyVariableAllowances,
        updatedAt: finiteInt(rawContract.updatedAt, 0, 0, Number.MAX_SAFE_INTEGER),
      };
    }
  }

  const parsedOvertimeEntries: WorkforceOvertimeEntry[] = Array.isArray(value.overtimeEntries)
    ? value.overtimeEntries.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.businessId !== 'string' || typeof item.roleId !== 'string' ||
          item.employeeConsent !== true || typeof item.employerOrderReference !== 'string'
        ) return [];
        const employeeCount = deserializeBN(item.employeeCount, ZERO);
        const hourlyWageBasis = deserializeBN(item.hourlyWageBasis, ZERO);
        const grossAmount = deserializeBN(item.grossAmount, ZERO);
        const hours = Number(item.hours);
        if (!gt(employeeCount, ZERO) || !gt(hourlyWageBasis, ZERO) || !gt(grossAmount, ZERO) ||
          !Number.isFinite(hours) || hours <= 0 || hours > 4) return [];
        return [{
          id: item.id.slice(0, 128),
          businessId: item.businessId.slice(0, 128),
          roleId: item.roleId.slice(0, 128),
          day: finiteInt(item.day, 0, 0, 8_000_000_000),
          weekIndex: finiteInt(item.weekIndex, 0, 0, 2_000_000_000),
          employeeCount,
          hours,
          employerOrderReference: item.employerOrderReference.slice(0, 160),
          employeeConsent: true,
          hourlyWageBasis,
          grossAmount,
          createdAt: finiteInt(item.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
          ...(typeof item.employeeId === 'string' ? { employeeId: item.employeeId.slice(0, 128) } : {}),
          ...(typeof item.monthlyPayrollRunId === 'string' ? { monthlyPayrollRunId: item.monthlyPayrollRunId.slice(0, 128) } : {}),
          ...(Number.isFinite(Number(item.paidAt)) && Number(item.paidAt) > 0
            ? { paidAt: Math.floor(Number(item.paidAt)) }
            : {}),
        }];
      })
    : [];
  // Never discard unpaid overtime: each record backs a recognized payroll liability.
  // Retain only the latest 5,000 records after settlement.
  const unpaidOvertimeEntries = parsedOvertimeEntries.filter((item) => item.paidAt === undefined && item.monthlyPayrollRunId === undefined);
  const integratedOvertimeEntries = parsedOvertimeEntries.filter((item) => item.paidAt === undefined && item.monthlyPayrollRunId !== undefined).slice(-5000);
  const paidOvertimeEntries = parsedOvertimeEntries.filter((item) => item.paidAt !== undefined).slice(-5000);
  const overtimeEntries = [...paidOvertimeEntries, ...integratedOvertimeEntries, ...unpaidOvertimeEntries];
  const unpaidOvertimeIds = new Set(unpaidOvertimeEntries.map((item) => item.id));

  const restBreakEntries: WorkforceRestBreakEntry[] = Array.isArray(value.restBreakEntries)
    ? value.restBreakEntries.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .slice(-5000).flatMap((item) => {
        if (typeof item.id !== 'string' || typeof item.businessId !== 'string' || typeof item.roleId !== 'string') return [];
        const employeeCount = deserializeBN(item.employeeCount, ZERO);
        const continuousWorkMinutes = Number(item.continuousWorkMinutes);
        const breakMinutes = Number(item.breakMinutes);
        if (!gt(employeeCount, ZERO) || !Number.isFinite(continuousWorkMinutes) ||
          !Number.isFinite(breakMinutes) || continuousWorkMinutes < 240 || breakMinutes < 30) return [];
        return [{
          id: item.id.slice(0, 128),
          businessId: item.businessId.slice(0, 128),
          roleId: item.roleId.slice(0, 128),
          day: finiteInt(item.day, 0, 0, 8_000_000_000),
          employeeCount,
          continuousWorkMinutes: Math.floor(continuousWorkMinutes),
          breakMinutes: Math.floor(breakMinutes),
          recordedAt: finiteInt(item.recordedAt, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  const parsedPayrollLedger: WorkforcePayrollLedgerEntry[] = Array.isArray(value.payrollLedger)
    ? value.payrollLedger.filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.businessId !== 'string' || typeof item.roleId !== 'string' ||
          (item.type !== 'overtime_accrual' && item.type !== 'overtime_payment')
        ) return [];
        const amount = deserializeBN(item.amount, ZERO);
        if (!gt(amount, ZERO)) return [];
        const overtimeEntryIds = Array.isArray(item.overtimeEntryIds)
          ? item.overtimeEntryIds.filter((id): id is string => typeof id === 'string').slice(0, 1000)
          : [];
        return [{
          id: item.id.slice(0, 128),
          type: item.type,
          businessId: item.businessId.slice(0, 128),
          roleId: item.roleId.slice(0, 128),
          overtimeEntryIds,
          amount,
          postedAt: finiteInt(item.postedAt, 0, 0, Number.MAX_SAFE_INTEGER),
          reference: typeof item.reference === 'string' ? item.reference.slice(0, 160) : '',
        }];
      })
    : [];
  // Keep the latest 5,000 payroll events plus every accrual journal linked to an
  // unpaid overtime item so the supporting sub-ledger cannot orphan a liability.
  const recentPayrollIds = new Set(parsedPayrollLedger.slice(-5000).map((item) => item.id));
  const payrollLedger = parsedPayrollLedger.filter((item) =>
    recentPayrollIds.has(item.id) ||
    (item.type === 'overtime_accrual' && item.overtimeEntryIds.some((id) => unpaidOvertimeIds.has(id)))
  );
  const payrollPayable = unpaidOvertimeEntries.reduce((total, item) => add(total, item.grossAmount), ZERO);

  const isTaxCategory = (item: unknown): item is WorkforceTaxCategory => item === 'A' || item === 'B' || item === 'C';
  const isRiskClass = (item: unknown): item is WorkforceJkkRiskClass =>
    item === 'very_low' || item === 'low' || item === 'medium' || item === 'high' || item === 'very_high';
  const payrollPolicies: Record<string, WorkforcePayrollBusinessPolicy> = {};
  if (typeof value.payrollPolicies === 'object' && value.payrollPolicies !== null) {
    for (const [businessId, raw] of Object.entries(value.payrollPolicies as Record<string, unknown>)) {
      if (!businessId || typeof raw !== 'object' || raw === null) continue;
      const item = raw as Record<string, unknown>;
      const minimumWageMonthly = deserializeBN(item.minimumWageMonthly, ZERO);
      const bpjsKesehatanWageCapMonthly = deserializeBN(item.bpjsKesehatanWageCapMonthly, fromNumber(12_000_000));
      const bpjsPensionWageCapMonthly = deserializeBN(item.bpjsPensionWageCapMonthly, fromNumber(10_547_400));
      const bpjsCapsReference = typeof item.bpjsCapsReference === 'string' ? item.bpjsCapsReference.trim().slice(0, 160) : '';
      const fx = Number(item.fxIdrPerFunctionalUnit);
      const regionCode = typeof item.regionCode === 'string' ? item.regionCode.trim().slice(0, 32) : '';
      if (!gt(minimumWageMonthly, ZERO) || !gt(bpjsKesehatanWageCapMonthly, ZERO) ||
        !gt(bpjsPensionWageCapMonthly, ZERO) || bpjsCapsReference.length < 3 ||
        !Number.isFinite(fx) || fx <= 0 || !regionCode) continue;
      payrollPolicies[businessId] = {
        regionCode,
        minimumWageMonthly,
        minimumWageYear: finiteInt(item.minimumWageYear, 0, 2020, 2100),
        bpjsKesehatanWageCapMonthly,
        bpjsPensionWageCapMonthly,
        bpjsCapsReference,
        isMicroOrSmallBusiness: item.isMicroOrSmallBusiness === true,
        fxIdrPerFunctionalUnit: fx,
        fxReference: typeof item.fxReference === 'string' ? item.fxReference.slice(0, 160) : '',
        fxEffectiveAt: finiteInt(item.fxEffectiveAt, 0, 0, Number.MAX_SAFE_INTEGER),
        jkkRiskClass: isRiskClass(item.jkkRiskClass) ? item.jkkRiskClass : 'very_low',
        fullPayrollEnabled: item.fullPayrollEnabled === true,
      };
    }
  }

  const payrollWageTemplates: Record<string, WorkforcePayrollWageTemplate> = {};
  if (typeof value.payrollWageTemplates === 'object' && value.payrollWageTemplates !== null) {
    for (const [key, raw] of Object.entries(value.payrollWageTemplates as Record<string, unknown>)) {
      if (!key || typeof raw !== 'object' || raw === null) continue;
      const item = raw as Record<string, unknown>;
      if (typeof item.businessId !== 'string' || typeof item.roleId !== 'string' || !isTaxCategory(item.taxCategory)) continue;
      const monthlyBaseWage = deserializeBN(item.monthlyBaseWage, ZERO);
      const monthlyFixedAllowances = deserializeBN(item.monthlyFixedAllowances, ZERO);
      const monthlyVariableAllowances = deserializeBN(item.monthlyVariableAllowances, ZERO);
      if (!gt(add(add(monthlyBaseWage, monthlyFixedAllowances), monthlyVariableAllowances), ZERO)) continue;
      payrollWageTemplates[key] = {
        businessId: item.businessId.slice(0, 128),
        roleId: item.roleId.slice(0, 128),
        monthlyBaseWage,
        monthlyFixedAllowances,
        monthlyVariableAllowances,
        taxCategory: item.taxCategory,
        ptkpAnnual: deserializeBN(item.ptkpAnnual, fromNumber(item.taxCategory === 'A' ? 54_000_000 : item.taxCategory === 'B' ? 63_000_000 : 72_000_000)),
        updatedAt: finiteInt(item.updatedAt, 0, 0, Number.MAX_SAFE_INTEGER),
      };
    }
  }

  const employees: WorkforceEmployeeRecord[] = Array.isArray(value.employees)
    ? value.employees.filter((raw): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null)
      .slice(-10000).flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.employeeNumber !== 'string' ||
          typeof item.fullName !== 'string' || typeof item.businessId !== 'string' ||
          typeof item.roleId !== 'string' || (item.status !== 'active' && item.status !== 'terminated') ||
          !isTaxCategory(item.taxCategory)
        ) return [];
        return [{
          id: item.id.slice(0, 128),
          employeeNumber: item.employeeNumber.trim().slice(0, 64),
          fullName: item.fullName.trim().slice(0, 120),
          businessId: item.businessId.slice(0, 128),
          roleId: item.roleId.slice(0, 128),
          status: item.status,
          hireDay: finiteInt(item.hireDay, 0, 0, 8_000_000_000),
          ...(Number.isFinite(Number(item.terminationDay)) ? { terminationDay: finiteInt(item.terminationDay, 0, 0, 8_000_000_000) } : {}),
          ...(typeof item.terminationReference === 'string' ? { terminationReference: item.terminationReference.trim().slice(0, 160) } : {}),
          taxCategory: item.taxCategory,
          ptkpAnnual: deserializeBN(item.ptkpAnnual, fromNumber(item.taxCategory === 'A' ? 54_000_000 : item.taxCategory === 'B' ? 63_000_000 : 72_000_000)),
          bpjsKesehatanEnrolled: item.bpjsKesehatanEnrolled !== false,
          bpjsKetenagakerjaanEnrolled: item.bpjsKetenagakerjaanEnrolled !== false,
          createdAt: finiteInt(item.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  const employmentContracts: WorkforceEmploymentContract[] = Array.isArray(value.employmentContracts)
    ? value.employmentContracts.filter((raw): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null)
      .slice(-20000).flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.employeeId !== 'string' ||
          (item.type !== 'PKWT' && item.type !== 'PKWTT') ||
          typeof item.roleTitle !== 'string' || typeof item.workplace !== 'string' ||
          typeof item.writtenContractReference !== 'string' ||
          typeof item.employerSignatureReference !== 'string' ||
          typeof item.employeeSignatureReference !== 'string'
        ) return [];
        const monthlyBaseWage = deserializeBN(item.monthlyBaseWage, ZERO);
        const monthlyFixedAllowances = deserializeBN(item.monthlyFixedAllowances, ZERO);
        const monthlyVariableAllowances = deserializeBN(item.monthlyVariableAllowances, ZERO);
        if (!gt(add(add(monthlyBaseWage, monthlyFixedAllowances), monthlyVariableAllowances), ZERO)) return [];
        const pkwtReason = item.pkwtReason === 'project' || item.pkwtReason === 'seasonal' ||
          item.pkwtReason === 'temporary' || item.pkwtReason === 'new_product' ? item.pkwtReason : undefined;
        return [{
          id: item.id.slice(0, 128),
          employeeId: item.employeeId.slice(0, 128),
          type: item.type,
          roleTitle: item.roleTitle.slice(0, 120),
          workplace: item.workplace.slice(0, 160),
          startDay: finiteInt(item.startDay, 0, 0, 8_000_000_000),
          ...(Number.isFinite(Number(item.endDay)) ? { endDay: finiteInt(item.endDay, 0, 0, 8_000_000_000) } : {}),
          ...(pkwtReason ? { pkwtReason } : {}),
          probationMonths: finiteInt(item.probationMonths, 0, 0, 3),
          monthlyBaseWage,
          monthlyFixedAllowances,
          monthlyVariableAllowances,
          writtenContractReference: item.writtenContractReference.slice(0, 160),
          employerSignatureReference: item.employerSignatureReference.slice(0, 160),
          employeeSignatureReference: item.employeeSignatureReference.slice(0, 160),
          signedAt: finiteInt(item.signedAt, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  const timeEntries: WorkforceTimeEntry[] = Array.isArray(value.timeEntries)
    ? value.timeEntries.filter((raw): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null)
      .slice(-50000).flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.employeeId !== 'string' ||
          typeof item.businessId !== 'string' || typeof item.periodKey !== 'string' ||
          !/^\d{4}-(0[1-9]|1[0-2])$/.test(item.periodKey) ||
          (item.status !== 'open' && item.status !== 'worked' && item.status !== 'paid_absence' && item.status !== 'unpaid_absence')
        ) return [];
        const clockIn = Number(item.clockInElapsedSeconds);
        const clockOut = Number(item.clockOutElapsedSeconds);
        const validClockIn = Number.isFinite(clockIn) && clockIn >= 0;
        const validClockOut = validClockIn && Number.isFinite(clockOut) && clockOut >= clockIn && clockOut - clockIn <= 86_400;
        return [{
          id: item.id.slice(0, 128),
          employeeId: item.employeeId.slice(0, 128),
          businessId: item.businessId.slice(0, 128),
          periodKey: item.periodKey,
          day: finiteInt(item.day, 0, 0, 8_000_000_000),
          status: item.status,
          ...(validClockIn ? { clockInElapsedSeconds: clockIn } : {}),
          ...(validClockOut ? { clockOutElapsedSeconds: clockOut } : {}),
          breakMinutes: finiteInt(item.breakMinutes, 0, 0, 1440),
          workedMinutes: finiteInt(item.workedMinutes, 0, 0, 1440),
          ...(typeof item.absenceReference === 'string' ? { absenceReference: item.absenceReference.trim().slice(0, 160) } : {}),
          recordedAt: finiteInt(item.recordedAt, 0, 0, Number.MAX_SAFE_INTEGER),
        }];
      })
    : [];

  const parsePayrollRunLine = (raw: unknown): WorkforcePayrollRunLine | null => {
    if (typeof raw !== 'object' || raw === null) return null;
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.businessId !== 'string' || typeof item.roleId !== 'string') return null;
    const fields = [
      'workerCount', 'monthlyGrossPerWorker', 'pph21PerWorker', 'jknEmployeePerWorker',
      'jhtEmployeePerWorker', 'jpEmployeePerWorker', 'netPayPerWorker', 'ptkpAnnualPerWorker', 'jknEmployerPerWorker',
      'jhtEmployerPerWorker', 'jpEmployerPerWorker', 'jkkEmployerPerWorker', 'jkmEmployerPerWorker',
    ] as const;
    const amounts = Object.fromEntries(fields.map((field) => [field, deserializeBN(item[field], ZERO)])) as Record<typeof fields[number], BigNum>;
    if (!gt(amounts.workerCount, ZERO) || amounts.monthlyGrossPerWorker.m < 0 || amounts.netPayPerWorker.m < 0) return null;
    return {
      id: item.id.slice(0, 128),
      businessId: item.businessId.slice(0, 128),
      roleId: item.roleId.slice(0, 128),
      ...(typeof item.employeeId === 'string' ? { employeeId: item.employeeId.slice(0, 128) } : {}),
      ...amounts,
    };
  };

  const parsedMonthlyPayrollRuns: WorkforceMonthlyPayrollRun[] = Array.isArray(value.monthlyPayrollRuns)
    ? value.monthlyPayrollRuns.filter((raw): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null)
      .flatMap((item) => {
        if (
          typeof item.id !== 'string' || typeof item.businessId !== 'string' ||
          typeof item.periodKey !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(item.periodKey) ||
          typeof item.functionalCurrency !== 'string'
        ) return [];
        const fx = Number(item.fxIdrPerFunctionalUnit);
        if (!Number.isFinite(fx) || fx <= 0 || !Array.isArray(item.lines)) return [];
        const lines = item.lines.slice(0, 20000).map(parsePayrollRunLine).filter((line): line is WorkforcePayrollRunLine => line !== null);
        if (!lines.length) return [];
        return [{
          id: item.id.slice(0, 128),
          businessId: item.businessId.slice(0, 128),
          periodKey: item.periodKey,
          createdAt: finiteInt(item.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
          functionalCurrency: item.functionalCurrency.slice(0, 8).toUpperCase(),
          fxIdrPerFunctionalUnit: fx,
          lines,
          grossWages: deserializeBN(item.grossWages, ZERO),
          pph21Withheld: deserializeBN(item.pph21Withheld, ZERO),
          employeeBpjsContributions: deserializeBN(item.employeeBpjsContributions, ZERO),
          netPayable: deserializeBN(item.netPayable, ZERO),
          employerBpjsContributions: deserializeBN(item.employerBpjsContributions, ZERO),
          totalEmployerCost: deserializeBN(item.totalEmployerCost, ZERO),
          ...(Number.isFinite(Number(item.netPaidAt)) && Number(item.netPaidAt) > 0 ? { netPaidAt: finiteInt(item.netPaidAt, 0, 0, Number.MAX_SAFE_INTEGER) } : {}),
          ...(Number.isFinite(Number(item.pph21RemittedAt)) && Number(item.pph21RemittedAt) > 0 ? { pph21RemittedAt: finiteInt(item.pph21RemittedAt, 0, 0, Number.MAX_SAFE_INTEGER) } : {}),
          ...(Number.isFinite(Number(item.bpjsRemittedAt)) && Number(item.bpjsRemittedAt) > 0 ? { bpjsRemittedAt: finiteInt(item.bpjsRemittedAt, 0, 0, Number.MAX_SAFE_INTEGER) } : {}),
        }];
      })
    : [];
  // Preserve every payroll run with an unpaid employee, tax, or BPJS liability.
  // Only fully settled historical runs may be pruned to the latest 5,000 records.
  const outstandingPayrollRuns = parsedMonthlyPayrollRuns.filter((run) =>
    run.netPaidAt === undefined || run.pph21RemittedAt === undefined || run.bpjsRemittedAt === undefined
  );
  const settledPayrollRuns = parsedMonthlyPayrollRuns.filter((run) =>
    run.netPaidAt !== undefined && run.pph21RemittedAt !== undefined && run.bpjsRemittedAt !== undefined
  ).slice(-5000);
  const monthlyPayrollRuns = [...settledPayrollRuns, ...outstandingPayrollRuns];

  return {
    employmentCohorts,
    wageContracts,
    overtimeEntries,
    restBreakEntries,
    payrollLedger,
    payrollPayable,
    nextEmploymentSequence: finiteInt(value.nextEmploymentSequence, employmentCohorts.length + 1, 1, 1_000_000_000),
    nextOvertimeSequence: finiteInt(value.nextOvertimeSequence, overtimeEntries.length + 1, 1, 1_000_000_000),
    nextBreakSequence: finiteInt(value.nextBreakSequence, restBreakEntries.length + 1, 1, 1_000_000_000),
    nextPayrollSequence: finiteInt(value.nextPayrollSequence, payrollLedger.length + 1, 1, 1_000_000_000),
    payrollPolicies,
    payrollWageTemplates,
    employees,
    employmentContracts,
    timeEntries,
    monthlyPayrollRuns,
    monthlyNetPayable: deserializeBN(value.monthlyNetPayable, ZERO),
    pph21Payable: deserializeBN(value.pph21Payable, ZERO),
    bpjsPayable: deserializeBN(value.bpjsPayable, ZERO),
    nextEmployeeSequence: finiteInt(value.nextEmployeeSequence, employees.length + 1, 1, 1_000_000_000),
    nextContractSequence: finiteInt(value.nextContractSequence, employmentContracts.length + 1, 1, 1_000_000_000),
    nextTimeEntrySequence: finiteInt(value.nextTimeEntrySequence, timeEntries.length + 1, 1, 1_000_000_000),
    nextMonthlyPayrollSequence: finiteInt(value.nextMonthlyPayrollSequence, monthlyPayrollRuns.length + 1, 1, 1_000_000_000),
  };
}

/** Weekly scheduled hours expressed as FTE demand relative to a 40-hour workweek. */
export function getWorkforceScheduleFactor(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string
): number {
  const schedule = getWorkforceBusinessSchedule(state, businessId);
  const weeklyHours = schedule.workDaysPerWeek === 6
    ? schedule.jurisdictionId === 'ID'
      ? (schedule.hoursPerShift * 5) + (schedule.shortDayHours ?? 5)
      : schedule.hoursPerShift * 6
    : schedule.hoursPerShift * schedule.workDaysPerWeek;
  return Math.max(0.1, (schedule.shiftsPerDay * weeklyHours) / 40);
}


export function getCurrentWorkforceDay(state: Pick<GameState, 'worldTime'>): number {
  return Math.max(0, Math.floor(state.worldTime.elapsedSeconds / 86_400));
}

export function getWorkforceActiveLeaveCount(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string,
  roleId: string,
  day: number
): BigNum {
  return (state.workforceManagement?.leaveRequests ?? []).reduce((total, request) => {
    if (
      request.status !== 'approved' ||
      request.businessId !== businessId ||
      request.roleId !== roleId ||
      day < request.startDay ||
      day >= request.startDay + request.durationDays
    ) return total;
    return add(total, request.employeeCount);
  }, ZERO);
}

export function getWorkforceAbsentCount(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string,
  roleId: string,
  day: number
): BigNum {
  let absent = ZERO;
  let present = ZERO;
  for (const entry of state.workforceManagement?.attendanceEntries ?? []) {
    if (entry.businessId !== businessId || entry.roleId !== roleId || entry.day !== day) continue;
    if (entry.status === 'absent') absent = add(absent, entry.employeeCount);
    else present = add(present, entry.employeeCount);
  }
  return subFloorZero(absent, present);
}

export function getWorkforceAnnualLeaveUsage(
  state: Pick<GameState, 'workforceManagement'>,
  businessId: string,
  roleId: string,
  day: number
): BigNum {
  const cycle = Math.floor(Math.max(0, day) / 365);
  return (state.workforceManagement?.leaveRequests ?? []).reduce((total, request) => {
    if (
      request.status !== 'approved' ||
      request.type !== 'annual' ||
      request.businessId !== businessId ||
      request.roleId !== roleId ||
      Math.floor(request.startDay / 365) !== cycle
    ) return total;
    return add(total, mulScalar(request.employeeCount, request.durationDays));
  }, ZERO);
}

function normalizeCount(value: unknown): BigNum {
  if (isValidBN(value)) return value.m > 0 ? floor(value) : ZERO;
  if (typeof value === 'number' && Number.isFinite(value)) return fromNumber(Math.max(0, Math.floor(value)));
  return ZERO;
}

function finiteInt(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed)
    ? Math.max(min, Math.min(max, Math.floor(parsed)))
    : fallback;
}

function parseSchedule(raw: unknown): WorkforceBusinessSchedule | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const value = raw as Record<string, unknown>;
  const shiftsPerDay = finiteInt(value.shiftsPerDay, 1, 1, 3) as WorkforceBusinessSchedule['shiftsPerDay'];
  const hoursPerShift = Math.min(finiteInt(value.hoursPerShift, 8, 4, 12), Math.floor(24 / shiftsPerDay));
  const workDaysPerWeek = finiteInt(value.workDaysPerWeek, 5, 5, 7) as WorkforceBusinessSchedule['workDaysPerWeek'];
  const rawShortDayHours = Number(value.shortDayHours);
  return {
    shiftsPerDay,
    workDaysPerWeek,
    hoursPerShift,
    shiftStartHour: finiteInt(value.shiftStartHour, 8, 0, 23),
    shortDayHours: Number.isFinite(rawShortDayHours) ? Math.max(1, Math.min(hoursPerShift, Math.floor(rawShortDayHours))) : undefined,
    // Existing schedules without a jurisdiction retain their legacy rules until explicitly reconfigured.
    jurisdictionId: typeof value.jurisdictionId === 'string' && value.jurisdictionId.trim()
      ? value.jurisdictionId.trim().slice(0, 32)
      : 'GLOBAL-REF',
  };
}

/** Defensive migration/normalization for current and future save versions. */
export function normalizeWorkforceManagementState(raw: unknown): WorkforceManagementState {
  const defaults = createInitialWorkforceManagementState();
  if (typeof raw !== 'object' || raw === null) return defaults;
  const value = raw as Record<string, unknown>;

  const schedules: Record<string, WorkforceBusinessSchedule> = {};
  if (typeof value.schedules === 'object' && value.schedules !== null) {
    for (const [businessId, rawSchedule] of Object.entries(value.schedules as Record<string, unknown>)) {
      if (!businessId || businessId.length > 128) continue;
      const schedule = parseSchedule(rawSchedule);
      if (schedule) schedules[businessId] = schedule;
    }
  }

  const validLeaveTypes = new Set<WorkforceLeaveRequest['type']>([
    'annual', 'sick', 'menstrual', 'maternity', 'extended_maternity', 'miscarriage',
    'spousal_birth', 'parental', 'family', 'long_service', 'unpaid',
  ]);
  const validLeaveStatuses = new Set<WorkforceLeaveRequest['status']>(['pending', 'approved', 'rejected']);
  const leaveRequests: WorkforceLeaveRequest[] = Array.isArray(value.leaveRequests)
    ? value.leaveRequests
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .slice(-1000)
        .flatMap((item) => {
          if (
            typeof item.id !== 'string' ||
            typeof item.businessId !== 'string' ||
            typeof item.roleId !== 'string' ||
            !validLeaveTypes.has(item.type as WorkforceLeaveRequest['type']) ||
            !validLeaveStatuses.has(item.status as WorkforceLeaveRequest['status'])
          ) return [];
          const employeeCount = normalizeCount(item.employeeCount);
          if (!gt(employeeCount, ZERO)) return [];
          const protectionLevel = item.protectionLevel === 'protected_statutory' || item.protectionLevel === 'optional'
            ? item.protectionLevel
            : undefined;
          return [{
            id: item.id,
            businessId: item.businessId,
            roleId: item.roleId,
            type: item.type as WorkforceLeaveRequest['type'],
            employeeCount,
            startDay: finiteInt(item.startDay, 0, 0, 8_000_000_000),
            durationDays: finiteInt(item.durationDays, 1, 1, 365),
            status: item.status as WorkforceLeaveRequest['status'],
            ...(protectionLevel ? { protectionLevel } : {}),
            ...(Number.isFinite(Number(item.continuousSickMonths)) && Number(item.continuousSickMonths) >= 1
              ? { continuousSickMonths: finiteInt(item.continuousSickMonths, 1, 1, 120) }
              : {}),
            ...(Number.isFinite(Number(item.payFactorPct))
              ? { payFactorPct: Math.max(0, Math.min(100, Math.floor(Number(item.payFactorPct)))) }
              : {}),
            ...(typeof item.evidenceReference === 'string' && item.evidenceReference.trim()
              ? { evidenceReference: item.evidenceReference.trim().slice(0, 160) }
              : {}),
            ...(typeof item.rejectionReason === 'string' && item.rejectionReason.trim()
              ? { rejectionReason: item.rejectionReason.trim().slice(0, 180) }
              : {}),
            createdAt: finiteInt(item.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
            ...(Number.isFinite(Number(item.decidedAt)) && Number(item.decidedAt) > 0
              ? { decidedAt: Math.floor(Number(item.decidedAt)) }
              : {}),
          }];
        })
    : [];

  const validReqStatuses = new Set<WorkforceRequisition['status']>(['open', 'filled', 'cancelled']);
  const requisitions: WorkforceRequisition[] = Array.isArray(value.requisitions)
    ? value.requisitions
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .slice(-1000)
        .flatMap((item) => {
          if (
            typeof item.id !== 'string' ||
            typeof item.businessId !== 'string' ||
            typeof item.roleId !== 'string' ||
            !validReqStatuses.has(item.status as WorkforceRequisition['status'])
          ) return [];
          const requestedCount = normalizeCount(item.requestedHeadcount);
          if (!gt(requestedCount, ZERO)) return [];
          const filledCount = min(requestedCount, normalizeCount(item.filledHeadcount));
          return [{
            id: item.id,
            businessId: item.businessId,
            roleId: item.roleId,
            requestedHeadcount: requestedCount,
            filledHeadcount: filledCount,
            priority: item.priority === 'critical' || item.priority === 'high' ? item.priority : 'normal',
            status: item.status as WorkforceRequisition['status'],
            createdDay: finiteInt(item.createdDay, 0, 0, 8_000_000_000),
            createdAt: finiteInt(item.createdAt, 0, 0, Number.MAX_SAFE_INTEGER),
          }];
        })
    : [];

  const attendanceEntries: WorkforceAttendanceEntry[] = Array.isArray(value.attendanceEntries)
    ? value.attendanceEntries
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .slice(-2000)
        .flatMap((item) => {
          if (
            typeof item.id !== 'string' ||
            typeof item.businessId !== 'string' ||
            typeof item.roleId !== 'string' ||
            (item.status !== 'present' && item.status !== 'absent')
          ) return [];
          const employeeCount = normalizeCount(item.employeeCount);
          if (!gt(employeeCount, ZERO)) return [];
          return [{
            id: item.id,
            businessId: item.businessId,
            roleId: item.roleId,
            day: finiteInt(item.day, 0, 0, 8_000_000_000),
            employeeCount,
            status: item.status,
            recordedAt: finiteInt(item.recordedAt, 0, 0, Number.MAX_SAFE_INTEGER),
          }];
        })
    : [];

  return {
    schedules,
    requisitions,
    leaveRequests,
    attendanceEntries,
    legalCompliance: normalizeWorkforceLegalComplianceState(value.legalCompliance),
    enterprise: normalizeWorkforceEnterpriseState(value.enterprise),
    nextRequisitionSequence: finiteInt(value.nextRequisitionSequence, requisitions.length + 1, 1, 1_000_000_000),
    nextLeaveSequence: finiteInt(value.nextLeaveSequence, leaveRequests.length + 1, 1, 1_000_000_000),
  };
}


export function serializeWorkforceManagementState(
  raw: WorkforceManagementState | undefined
): SerializedWorkforceManagementState {
  const state = normalizeWorkforceManagementState(raw);
  const serializeCount = (value: BigNum) => ({ m: value.m, e: value.e });
  return {
    schedules: state.schedules,
    requisitions: state.requisitions.map((item) => ({
      ...item,
      requestedHeadcount: serializeCount(item.requestedHeadcount),
      filledHeadcount: serializeCount(item.filledHeadcount),
    })),
    leaveRequests: state.leaveRequests.map((item) => ({
      ...item,
      employeeCount: serializeCount(item.employeeCount),
    })),
    attendanceEntries: state.attendanceEntries.map((item) => ({
      ...item,
      employeeCount: serializeCount(item.employeeCount),
    })),
    legalCompliance: {
      employmentCohorts: state.legalCompliance!.employmentCohorts.map((item) => ({ ...item, employeeCount: serializeBN(item.employeeCount) })),
      wageContracts: Object.fromEntries(Object.entries(state.legalCompliance!.wageContracts).map(([key, item]) => [key, {
        ...item,
        monthlyBaseWage: serializeBN(item.monthlyBaseWage),
        monthlyFixedAllowances: serializeBN(item.monthlyFixedAllowances),
        monthlyVariableAllowances: serializeBN(item.monthlyVariableAllowances),
      }])),
      overtimeEntries: state.legalCompliance!.overtimeEntries.map((item) => ({
        ...item,
        employeeCount: serializeBN(item.employeeCount),
        hourlyWageBasis: serializeBN(item.hourlyWageBasis),
        grossAmount: serializeBN(item.grossAmount),
      })),
      restBreakEntries: state.legalCompliance!.restBreakEntries.map((item) => ({ ...item, employeeCount: serializeBN(item.employeeCount) })),
      payrollLedger: state.legalCompliance!.payrollLedger.map((item) => ({ ...item, amount: serializeBN(item.amount) })),
      payrollPayable: serializeBN(state.legalCompliance!.payrollPayable),
      nextEmploymentSequence: state.legalCompliance!.nextEmploymentSequence,
      nextOvertimeSequence: state.legalCompliance!.nextOvertimeSequence,
      nextBreakSequence: state.legalCompliance!.nextBreakSequence,
      nextPayrollSequence: state.legalCompliance!.nextPayrollSequence,
      payrollPolicies: Object.fromEntries(Object.entries(state.legalCompliance!.payrollPolicies ?? {}).map(([key, item]) => [key, {
        ...item,
        minimumWageMonthly: serializeBN(item.minimumWageMonthly),
        bpjsKesehatanWageCapMonthly: serializeBN(item.bpjsKesehatanWageCapMonthly),
        bpjsPensionWageCapMonthly: serializeBN(item.bpjsPensionWageCapMonthly),
        isMicroOrSmallBusiness: item.isMicroOrSmallBusiness === true,
      }])),
      payrollWageTemplates: Object.fromEntries(Object.entries(state.legalCompliance!.payrollWageTemplates ?? {}).map(([key, item]) => [key, {
        ...item,
        monthlyBaseWage: serializeBN(item.monthlyBaseWage),
        monthlyFixedAllowances: serializeBN(item.monthlyFixedAllowances),
        monthlyVariableAllowances: serializeBN(item.monthlyVariableAllowances),
        ptkpAnnual: serializeBN(item.ptkpAnnual),
      }])),
      employees: (state.legalCompliance!.employees ?? []).map((item) => ({ ...item, ptkpAnnual: serializeBN(item.ptkpAnnual) })),
      employmentContracts: (state.legalCompliance!.employmentContracts ?? []).map((item) => ({
        ...item,
        monthlyBaseWage: serializeBN(item.monthlyBaseWage),
        monthlyFixedAllowances: serializeBN(item.monthlyFixedAllowances),
        monthlyVariableAllowances: serializeBN(item.monthlyVariableAllowances),
      })),
      timeEntries: (state.legalCompliance!.timeEntries ?? []).map((item) => ({ ...item })),
      monthlyPayrollRuns: (state.legalCompliance!.monthlyPayrollRuns ?? []).map((run) => ({
        ...run,
        lines: run.lines.map((line) => ({
          ...line,
          workerCount: serializeBN(line.workerCount),
          monthlyGrossPerWorker: serializeBN(line.monthlyGrossPerWorker),
          pph21PerWorker: serializeBN(line.pph21PerWorker),
          jknEmployeePerWorker: serializeBN(line.jknEmployeePerWorker),
          jhtEmployeePerWorker: serializeBN(line.jhtEmployeePerWorker),
          jpEmployeePerWorker: serializeBN(line.jpEmployeePerWorker),
          netPayPerWorker: serializeBN(line.netPayPerWorker),
          ptkpAnnualPerWorker: serializeBN(line.ptkpAnnualPerWorker),
          jknEmployerPerWorker: serializeBN(line.jknEmployerPerWorker),
          jhtEmployerPerWorker: serializeBN(line.jhtEmployerPerWorker),
          jpEmployerPerWorker: serializeBN(line.jpEmployerPerWorker),
          jkkEmployerPerWorker: serializeBN(line.jkkEmployerPerWorker),
          jkmEmployerPerWorker: serializeBN(line.jkmEmployerPerWorker),
        })),
        grossWages: serializeBN(run.grossWages),
        pph21Withheld: serializeBN(run.pph21Withheld),
        employeeBpjsContributions: serializeBN(run.employeeBpjsContributions),
        netPayable: serializeBN(run.netPayable),
        employerBpjsContributions: serializeBN(run.employerBpjsContributions),
        totalEmployerCost: serializeBN(run.totalEmployerCost),
      })),
      monthlyNetPayable: serializeBN(state.legalCompliance!.monthlyNetPayable ?? ZERO),
      pph21Payable: serializeBN(state.legalCompliance!.pph21Payable ?? ZERO),
      bpjsPayable: serializeBN(state.legalCompliance!.bpjsPayable ?? ZERO),
      nextEmployeeSequence: state.legalCompliance!.nextEmployeeSequence ?? 1,
      nextContractSequence: state.legalCompliance!.nextContractSequence ?? 1,
      nextTimeEntrySequence: state.legalCompliance!.nextTimeEntrySequence ?? 1,
      nextMonthlyPayrollSequence: state.legalCompliance!.nextMonthlyPayrollSequence ?? 1,
    },
    enterprise: serializeWorkforceEnterpriseState(state.enterprise),
    nextRequisitionSequence: state.nextRequisitionSequence,
    nextLeaveSequence: state.nextLeaveSequence,
  };
}
