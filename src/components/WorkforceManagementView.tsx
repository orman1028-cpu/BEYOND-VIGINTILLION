import { useEffect, useMemo, useState } from 'react';
import { Activity, Award, Brain, CalendarDays, Check, ClipboardList, Clock3, HeartPulse, ShieldCheck, UserPlus, Users, Wallet, X } from 'lucide-react';
import { add, floor, fromNumber, fromString, gt, gte, subFloorZero, ZERO, type BigNum } from '../engine/bigNum';
import type { EconomicSummary, GameState, WorkforceBusinessSchedule, WorkforceLeaveStatus, WorkforceLeaveType, WorkforceAttendanceStatus, WorkforceJkkRiskClass, WorkforceTaxCategory } from '../engine/types';
import type { CreateWorkforceLeaveRequestInput } from '../engine/gameEngine';
import { getCurrentWorkforceDay, getWorkforceAnnualLeaveUsage, getWorkforceBusinessSchedule } from '../engine/workforceManagement';
import {
  getWorkforceAnnualLeaveEligibleCount,
  getWorkforceOvertimeHourlyWage,
} from '../engine/workforceLegal';
import type {
  WorkforceWageContractInput,
  WorkforceOvertimeOrderInput,
  WorkforceRestBreakInput,
} from '../engine/workforceLegal';
import {
  WORKFORCE_LEAVE_CATALOG,
  computeWorkforceIntelligence,
  getSickLeavePayFactorPct,
  getWorkforceLongServiceEligibleCount,
  isProtectedStatutoryLeave,
} from '../engine/workforceEnterprise';
import {
  CandidateMarketplacePanel,
  CompensationPolicyPanel,
  ComplianceGovernancePanel,
  EmployeeTransfersAndGradesPanel,
  EnterpriseOverviewSection,
  IntelligenceStrategySection,
  PerformanceDevelopmentSection,
  StatutoryLeaveReferencePanel,
  WellbeingRelationsSection,
  type WorkforceEnterpriseHandlers,
} from './WorkforceEnterprisePanels';
import { formatCount, formatMoney } from '../utils/format';
import {
  getWorkforcePayrollPeriodKey,
  getLegacyWorkforcePayrollCoverageFactor,
} from '../engine/workforcePayroll';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import { TalentAcquisitionHub, type TalentAcquisitionHandlers } from './talent/TalentAcquisitionHub';
import { normalizeTalentAcquisitionState } from '../engine/talent/talentEngine';
import { normalizeNpcSocialState } from '../engine/npc/socialEngine';
import type {
  WorkforcePayrollPolicyInput,
  WorkforcePayrollWageTemplateInput,
  CreateWorkforceEmployeeInput,
  WorkforceAbsenceInput,
  WorkforcePayrollSettlementInput,
} from '../engine/workforcePayroll';

import { toNumberClamped } from '../engine/bigNum';
import type { WorkforceRouteSection } from '../navigation/routes';

type Section = WorkforceRouteSection;
const NAV: Array<{ id: Section; label: string; fullLabel: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Overview', fullLabel: 'Overview', icon: Activity },
  { id: 'planning', label: 'Planning', fullLabel: 'Planning', icon: ClipboardList },
  { id: 'recruitment', label: 'Talent', fullLabel: 'Talent Acquisition', icon: UserPlus },
  { id: 'directory', label: 'Directory', fullLabel: 'Employee Management', icon: Users },
  { id: 'schedule', label: 'Schedule', fullLabel: 'Schedule & Attendance', icon: Clock3 },
  { id: 'leave', label: 'Leave', fullLabel: 'Leave & Absence', icon: CalendarDays },
  { id: 'individual-payroll', label: 'Payroll', fullLabel: 'Compensation & Payroll', icon: Wallet },
  { id: 'performance', label: 'Performance', fullLabel: 'Performance & Dev', icon: Award },
  { id: 'wellbeing', label: 'Wellbeing', fullLabel: 'Wellbeing & Relations', icon: HeartPulse },
  { id: 'intelligence', label: 'Intelligence', fullLabel: 'Intelligence', icon: Brain },
  { id: 'compliance', label: 'Compliance', fullLabel: 'Compliance & Gov', icon: ShieldCheck },
];
const LEAVE_TYPES: Array<{ id: WorkforceLeaveType; label: string; protected: boolean }> =
  Object.values(WORKFORCE_LEAVE_CATALOG).map((item) => ({
    id: item.id,
    label: item.label,
    protected: item.protectionLevel === 'protected_statutory',
  }));

const WORKSITE_POLICY_PRESETS: Array<{
  id: string;
  label: string;
  regionCode: string;
  year: number;
  minWage: string;
  bpjsHealthCap: string;
  bpjsPensionCap: string;
  bpjsCapsRef: string;
  fxRate: string;
  fxRef: string;
  jkk: WorkforceJkkRiskClass;
}> = [
  {
    id: 'jakarta',
    label: 'DKI Jakarta 2026',
    regionCode: 'ID-DKI-JAKARTA',
    year: 2026,
    minWage: '5396761',
    bpjsHealthCap: '12000000',
    bpjsPensionCap: '10547400',
    bpjsCapsRef: 'BPJS TK JP 2026 / Perpres 64/2020',
    fxRate: '16200',
    fxRef: 'BI JISDOR Reference',
    jkk: 'low',
  },
  {
    id: 'jabar',
    label: 'Jawa Barat 2026',
    regionCode: 'ID-JBR-BANDUNG',
    year: 2026,
    minWage: '2317601',
    bpjsHealthCap: '12000000',
    bpjsPensionCap: '10547400',
    bpjsCapsRef: 'BPJS TK JP 2026 / Perpres 64/2020',
    fxRate: '16200',
    fxRef: 'BI JISDOR Reference',
    jkk: 'low',
  },
  {
    id: 'ntb',
    label: 'NTB Lombok Timur',
    regionCode: 'ID-NTB-LOMBOK-TIMUR',
    year: 2026,
    minWage: '2608714',
    bpjsHealthCap: '12000000',
    bpjsPensionCap: '10547400',
    bpjsCapsRef: 'BPJS TK JP 2026 / Perpres 64/2020',
    fxRate: '16200',
    fxRef: 'BI JISDOR Reference',
    jkk: 'medium',
  },
];

interface Props {
  state: GameState;
  economy: EconomicSummary;
  activeSection?: Section;
  onSelectSection?: (section: Section) => void;
  onSetSchedule: (businessId: string, schedule: WorkforceBusinessSchedule) => void;
  onCreateRequisition: (businessId: string, roleId: string, headcount: BigNum, priority: 'normal' | 'high' | 'critical') => void;
  onFillRequisition: (requisitionId: string, headcount: BigNum) => void;
  onCreateLeaveRequest: (input: CreateWorkforceLeaveRequestInput) => void;
  onReviewLeaveRequest: (requestId: string, decision: Extract<WorkforceLeaveStatus, 'approved' | 'rejected'>) => void;
  onRecordAttendance: (businessId: string, roleId: string, headcount: BigNum, status: WorkforceAttendanceStatus) => void;
  onSetWageContract: (input: WorkforceWageContractInput) => void;
  onCreateOvertimeOrder: (input: WorkforceOvertimeOrderInput) => void;
  onRecordRestBreak: (input: WorkforceRestBreakInput) => void;
  onVerifyEmploymentTenure: (businessId: string, roleId: string, headcount: BigNum, startDay: number, evidenceReference: string) => void;
  onSettlePayroll: () => void;
  onConfigurePayrollPolicy: (input: WorkforcePayrollPolicyInput) => void;
  onSetPayrollWageTemplate: (input: WorkforcePayrollWageTemplateInput) => void;
  onCreateEmployee: (input: CreateWorkforceEmployeeInput) => void;
  onTerminateEmployee: (employeeId: string, reference: string, settleEarlyPkwtIndemnity?: boolean) => void;
  onClockInEmployee: (employeeId: string) => void;
  onClockOutEmployee: (employeeId: string, breakMinutes: number) => void;
  onBulkClockIn: (businessId: string) => void;
  onBulkClockOut: (businessId: string, breakMinutes: number) => void;
  onBackfillAttendance: (businessId: string) => void;
  onRecordEmployeeAbsence: (input: WorkforceAbsenceInput) => void;
  onEnableFullPayroll: (businessId: string) => void;
  onRunMonthlyPayroll: (businessId: string, periodKey: string) => void;
  onSettleMonthlyPayroll: (input: WorkforcePayrollSettlementInput) => void;
  enterpriseHandlers: WorkforceEnterpriseHandlers;
  talentHandlers?: TalentAcquisitionHandlers;
}

const fieldClass = 'min-h-8 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)] transition-colors';
const smallLabel = 'block space-y-1 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]';

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 min-w-0">
    <div className="text-[9px] font-semibold uppercase tracking-[0.11em] text-[var(--text-muted)] truncate">{label}</div>
    <div className="mt-0.5 truncate font-mono text-base sm:text-lg font-semibold leading-tight tabular-nums text-[var(--accent-gold-soft)]">{value}</div>
    <div className="mt-0.5 text-[9.5px] text-[var(--text-secondary)] truncate">{detail}</div>
  </div>;
}

export function WorkforceManagementView({
  state, economy, activeSection, onSelectSection, onSetSchedule, onCreateRequisition, onFillRequisition,
  onCreateLeaveRequest, onReviewLeaveRequest, onRecordAttendance,
  onSetWageContract, onCreateOvertimeOrder, onRecordRestBreak,
  onVerifyEmploymentTenure, onSettlePayroll,
  onConfigurePayrollPolicy, onSetPayrollWageTemplate, onCreateEmployee,
  onTerminateEmployee, onClockInEmployee, onClockOutEmployee,
  onBulkClockIn, onBulkClockOut, onBackfillAttendance,
  onRecordEmployeeAbsence, onEnableFullPayroll, onRunMonthlyPayroll,
  onSettleMonthlyPayroll, enterpriseHandlers, talentHandlers,
}: Props) {
  const businesses = useMemo(
    () => Object.values(economy.businesses).filter((item) => item.state.owned > 0),
    [economy.businesses]
  );
  const intel = useMemo(
    () => computeWorkforceIntelligence(state, economy),
    [state, economy]
  );
  const [internalSection, setInternalSection] = useState<Section>(activeSection ?? 'overview');
  useEffect(() => {
    if (activeSection) setInternalSection(activeSection);
  }, [activeSection]);
  const section = activeSection ?? internalSection;
  const setSection = (next: Section) => {
    setInternalSection(next);
    onSelectSection?.(next);
  };
  const [businessId, setBusinessId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [headcount, setHeadcount] = useState('1');
  const [priority, setPriority] = useState<'normal' | 'high' | 'critical'>('normal');
  const [shifts, setShifts] = useState<1 | 2 | 3>(1);
  const [days, setDays] = useState<5 | 6 | 7>(5);
  const [hours, setHours] = useState(8);
  const [startHour, setStartHour] = useState(8);
  const [leaveType, setLeaveType] = useState<WorkforceLeaveType>('annual');
  const [leaveCount, setLeaveCount] = useState('1');
  const [leaveOffset, setLeaveOffset] = useState(0);
  const [leaveDays, setLeaveDays] = useState(1);
  const [leaveSickMonths, setLeaveSickMonths] = useState(1);
  const [leaveEvidenceRef, setLeaveEvidenceRef] = useState('');
  const [attendanceCount, setAttendanceCount] = useState('1');
  const [attendanceStatus, setAttendanceStatus] = useState<WorkforceAttendanceStatus>('present');
  const [overtimeBaseWageUsd, setOvertimeBaseWageUsd] = useState('0');
  const [overtimeFixedUsd, setOvertimeFixedUsd] = useState('0');
  const [overtimeVariableUsd, setOvertimeVariableUsd] = useState('0');
  const [monthlyBaseWage, setMonthlyBaseWage] = useState('0');
  const [fixedAllowances, setFixedAllowances] = useState('0');
  const [variableAllowances, setVariableAllowances] = useState('0');
  const [overtimeCount, setOvertimeCount] = useState('1');
  const [overtimeHours, setOvertimeHours] = useState(1);
  const [overtimeOrderReference, setOvertimeOrderReference] = useState('');
  const [overtimeConsent, setOvertimeConsent] = useState(false);
  const [overtimeEmployeeId, setOvertimeEmployeeId] = useState('');
  const [breakCount, setBreakCount] = useState('1');
  const [continuousMinutes, setContinuousMinutes] = useState(240);
  const [breakMinutes, setBreakMinutes] = useState(30);
  const [tenureCount, setTenureCount] = useState('1');
  const [employmentStartDay, setEmploymentStartDay] = useState(0);
  const [tenureEvidence, setTenureEvidence] = useState('');
  const [payrollRegionCode, setPayrollRegionCode] = useState('ID-DKI-JAKARTA');
  const [minimumWageInput, setMinimumWageInput] = useState('5396761');
  const [minimumWageYearInput, setMinimumWageYearInput] = useState(new Date().getUTCFullYear());
  const [bpjsHealthCapInput, setBpjsHealthCapInput] = useState('12000000');
  const [bpjsPensionCapInput, setBpjsPensionCapInput] = useState('10547400');
  const [bpjsCapsReference, setBpjsCapsReference] = useState('');
  const [isMicroOrSmallBusiness, setIsMicroOrSmallBusiness] = useState(false);
  const [payrollFxInput, setPayrollFxInput] = useState('16200');
  const [payrollFxReference, setPayrollFxReference] = useState('');
  const [jkkRiskClass, setJkkRiskClass] = useState<WorkforceJkkRiskClass | ''>('');
  const [employeeNumberInput, setEmployeeNumberInput] = useState('');
  const [employeeNameInput, setEmployeeNameInput] = useState('');
  const [employeeContractType, setEmployeeContractType] = useState<'PKWT' | 'PKWTT'>('PKWTT');
  const [employeeRoleTitle, setEmployeeRoleTitle] = useState('');
  const [employeeWorkplace, setEmployeeWorkplace] = useState('');
  const [employeeStartDay, setEmployeeStartDay] = useState(0);
  const [employeeEndDay, setEmployeeEndDay] = useState(365);
  const [employeePkwtReason, setEmployeePkwtReason] = useState<'project' | 'seasonal' | 'temporary' | 'new_product'>('project');
  const [employeeProbationMonths, setEmployeeProbationMonths] = useState(0);
  const [employeePtkpAnnual, setEmployeePtkpAnnual] = useState('54000000');
  const [employeeTaxCategory, setEmployeeTaxCategory] = useState<WorkforceTaxCategory>('A');
  const [contractWrittenRef, setContractWrittenRef] = useState('');
  const [employerSignatureRef, setEmployerSignatureRef] = useState('');
  const [employeeSignatureRef, setEmployeeSignatureRef] = useState('');
  const [absenceReference, setAbsenceReference] = useState('');
  const [absencePaid, setAbsencePaid] = useState(true);
  const [timeBreakInput, setTimeBreakInput] = useState(30);
  const [terminationReference, setTerminationReference] = useState('');
  const [settlePkwtIndemnity, setSettlePkwtIndemnity] = useState(false);
  const [selectedPayrollPeriod, setSelectedPayrollPeriod] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [payrollSubTab, setPayrollSubTab] = useState<'policy' | 'contract' | 'settlement'>('policy');

  const business = businesses.find((item) => item.def.id === businessId) ?? businesses[0];
  const activeBusinessId = business?.def.id ?? '';
  const roles = business?.workforceNeeds ?? [];
  const role = roles.find((item) => item.roleId === roleId) ?? roles[0];
  const management = state.workforceManagement;
  const currentDay = getCurrentWorkforceDay(state);
  const leaveRequests = management?.leaveRequests ?? [];
  const attendanceEntries = management?.attendanceEntries ?? [];
  const pendingLeave = leaveRequests.filter((item) => item.status === 'pending');
  const activeLeave = leaveRequests.filter((item) =>
    item.status === 'approved' && currentDay >= item.startDay && currentDay < item.startDay + item.durationDays
  );

  useEffect(() => {
    if (!businessId || !businesses.some((item) => item.def.id === businessId)) {
      setBusinessId(businesses[0]?.def.id ?? '');
    }
  }, [businessId, businesses]);

  useEffect(() => {
    if (role && role.roleId !== roleId) setRoleId(role.roleId);
  }, [role, roleId]);

  useEffect(() => {
    if (!business) return;
    const schedule = getWorkforceBusinessSchedule(state, business.def.id);
    setShifts(schedule.shiftsPerDay);
    setDays(schedule.workDaysPerWeek);
    setHours(schedule.hoursPerShift);
    setStartHour(schedule.shiftStartHour);
  }, [activeBusinessId, state.workforceManagement]);

  const toExactInput = (amount: BigNum): string => {
    if (!gt(amount, ZERO)) return '0';
    if (amount.e < 12) return String(Math.round(toNumberClamped(amount)));
    return formatCount(amount, { ...state.settings, compactNumbers: false });
  };

  const wageContract = management?.legalCompliance?.wageContracts[
    activeBusinessId + '::' + (role?.roleId ?? '')
  ];
  useEffect(() => {
    setOvertimeBaseWageUsd(wageContract ? toExactInput(wageContract.monthlyBaseWage) : '0');
    setOvertimeFixedUsd(wageContract ? toExactInput(wageContract.monthlyFixedAllowances) : '0');
    setOvertimeVariableUsd(wageContract ? toExactInput(wageContract.monthlyVariableAllowances) : '0');
  }, [wageContract, activeBusinessId, role?.roleId]);

  const savedPayrollPolicy = management?.legalCompliance?.payrollPolicies?.[activeBusinessId];
  useEffect(() => {
    if (!savedPayrollPolicy) return;
    setPayrollRegionCode(savedPayrollPolicy.regionCode);
    setMinimumWageYearInput(savedPayrollPolicy.minimumWageYear);
    setMinimumWageInput(toExactInput(savedPayrollPolicy.minimumWageMonthly));
    setBpjsHealthCapInput(toExactInput(savedPayrollPolicy.bpjsKesehatanWageCapMonthly));
    setBpjsPensionCapInput(toExactInput(savedPayrollPolicy.bpjsPensionWageCapMonthly));
    setBpjsCapsReference(savedPayrollPolicy.bpjsCapsReference);
    setIsMicroOrSmallBusiness(savedPayrollPolicy.isMicroOrSmallBusiness);
    setPayrollFxInput(String(savedPayrollPolicy.fxIdrPerFunctionalUnit));
    setPayrollFxReference(savedPayrollPolicy.fxReference);
    setJkkRiskClass(savedPayrollPolicy.jkkRiskClass);
  }, [savedPayrollPolicy, activeBusinessId]);

  const savedRoleWageTemplate = management?.legalCompliance?.payrollWageTemplates?.[
    activeBusinessId + '::' + (role?.roleId ?? '')
  ];
  useEffect(() => {
    if (savedRoleWageTemplate) {
      setMonthlyBaseWage(toExactInput(savedRoleWageTemplate.monthlyBaseWage));
      setFixedAllowances(toExactInput(savedRoleWageTemplate.monthlyFixedAllowances));
      setVariableAllowances(toExactInput(savedRoleWageTemplate.monthlyVariableAllowances));
      setEmployeeTaxCategory(savedRoleWageTemplate.taxCategory);
      setEmployeePtkpAnnual(toExactInput(savedRoleWageTemplate.ptkpAnnual));
    } else if (savedPayrollPolicy && gt(savedPayrollPolicy.minimumWageMonthly, ZERO)) {
      setMonthlyBaseWage(toExactInput(savedPayrollPolicy.minimumWageMonthly));
      setFixedAllowances('0');
      setVariableAllowances('0');
    }
  }, [savedRoleWageTemplate, savedPayrollPolicy, activeBusinessId, role?.roleId]);

  const roleName = (id: string, roleKey: string) =>
    economy.businesses[id]?.workforceNeeds.find((item) => item.roleId === roleKey)?.label ?? roleKey.replace(/_/g, ' ');
  const selectedSchedule: WorkforceBusinessSchedule = {
    shiftsPerDay: shifts,
    workDaysPerWeek: days,
    hoursPerShift: hours,
    shiftStartHour: startHour,
    jurisdictionId: 'ID',
    ...(days === 6 ? { shortDayHours: Math.min(hours, 5) } : {}),
  };
  const weeklyHoursPerEmployee = days === 6 ? (hours * 5) + Math.min(hours, 5) : hours * days;
  const weeklyCoverageHours = weeklyHoursPerEmployee * shifts;
  const parseHeadcount = (value: string): BigNum => {
    const parsed = fromString(value.trim());
    return gt(parsed, ZERO) ? floor(parsed) : ZERO;
  };
  const requestedHeadcount = parseHeadcount(headcount);
  const requestedLeaveCount = parseHeadcount(leaveCount);
  const requestedAttendanceCount = parseHeadcount(attendanceCount);
  const requestedOvertimeCount = parseHeadcount(overtimeCount);
  const requestedBreakCount = parseHeadcount(breakCount);
  const requestedTenureCount = parseHeadcount(tenureCount);
  const parseWageAmount = (value: string): BigNum => {
    const parsed = fromString(value.trim());
    return gt(parsed, ZERO) ? parsed : ZERO;
  };
  const wageBaseAmount = parseWageAmount(overtimeBaseWageUsd);
  const wageFixedAmount = parseWageAmount(overtimeFixedUsd);
  const wageVariableAmount = parseWageAmount(overtimeVariableUsd);
  const legalCompliance = management?.legalCompliance;
  const payrollPayable = legalCompliance?.payrollPayable ?? ZERO;
  const overtimeHourlyWage = wageContract ? getWorkforceOvertimeHourlyWage(wageContract) : ZERO;
  const eligibleAnnualLeave = role
    ? getWorkforceAnnualLeaveEligibleCount(state, activeBusinessId, role.roleId, currentDay)
    : ZERO;
  const eligibleLongServiceLeave = role
    ? getWorkforceLongServiceEligibleCount(state, activeBusinessId, role.roleId, currentDay)
    : ZERO;
  const selectedLeaveMeta = WORKFORCE_LEAVE_CATALOG[leaveType];
  const overtimeHistory = legalCompliance?.overtimeEntries ?? [];
  const pendingOvertime = overtimeHistory.filter((item) => item.paidAt === undefined && item.monthlyPayrollRunId === undefined);
  const payrollPolicy = legalCompliance?.payrollPolicies?.[activeBusinessId];
  const individualEmployees = (legalCompliance?.employees ?? []).filter((item) => item.businessId === activeBusinessId);
  const activeEmployees = individualEmployees.filter((item) => item.status === 'active');
  const selectedEmployee = individualEmployees.find((item) => item.id === selectedEmployeeId && item.status === 'active')
    ?? activeEmployees[0];
  const selectedEmployeeContract = selectedEmployee
    ? (legalCompliance?.employmentContracts ?? [])
      .filter((item) => item.employeeId === selectedEmployee.id)
      .sort((a, b) => a.startDay - b.startDay)
      .slice(-1)[0]
    : undefined;
  const selectedEmployeeHasEarlyPkwt = Boolean(
    selectedEmployeeContract?.type === 'PKWT' &&
    selectedEmployeeContract.endDay !== undefined &&
    currentDay < selectedEmployeeContract.endDay
  );
  const currentPayrollPeriod = getWorkforcePayrollPeriodKey(state);
  const currentPeriodParts = currentPayrollPeriod.split('-').map(Number);
  const previousPeriodDate = new Date(Date.UTC(currentPeriodParts[0], currentPeriodParts[1] - 2, 1));
  const closedPayrollPeriod = previousPeriodDate.getUTCFullYear() + '-' + String(previousPeriodDate.getUTCMonth() + 1).padStart(2, '0');
  const businessPayrollRuns = (legalCompliance?.monthlyPayrollRuns ?? []).filter((item) => item.businessId === activeBusinessId);
  const availablePayrollPeriods = useMemo(() => {
    const periods = new Set<string>([closedPayrollPeriod, ...businessPayrollRuns.map((item) => item.periodKey)]);
    return Array.from(periods).sort((a, b) => b.localeCompare(a));
  }, [closedPayrollPeriod, businessPayrollRuns]);
  const activePayrollPeriod = availablePayrollPeriods.includes(selectedPayrollPeriod) ? selectedPayrollPeriod : closedPayrollPeriod;
  const currentPayrollRun = businessPayrollRuns.find((item) => item.periodKey === activePayrollPeriod);
  const currentPeriodEntries = (legalCompliance?.timeEntries ?? []).filter((item) =>
    item.businessId === activeBusinessId && item.periodKey === currentPayrollPeriod
  );
  const formatIdr = (amount: BigNum) => 'Rp ' + formatCount(amount, state.settings);
  const parseAmountAllowZero = (value: string): BigNum => {
    const parsed = fromString(value.trim());
    return parsed.m < 0 ? ZERO : parsed;
  };
  const payrollMinimumWage = parseAmountAllowZero(minimumWageInput);
  const bpjsHealthCap = parseAmountAllowZero(bpjsHealthCapInput);
  const bpjsPensionCap = parseAmountAllowZero(bpjsPensionCapInput);
  const payrollFxRate = Number(payrollFxInput);
  const employeeBase = parseAmountAllowZero(monthlyBaseWage);
  const employeeFixed = parseAmountAllowZero(fixedAllowances);
  const employeeVariable = parseAmountAllowZero(variableAllowances);
  const employeePtkp = parseAmountAllowZero(employeePtkpAnnual);
  const roleTemplateInput: WorkforcePayrollWageTemplateInput | null = role ? {
    businessId: activeBusinessId,
    roleId: role.roleId,
    monthlyBaseWage: employeeBase,
    monthlyFixedAllowances: employeeFixed,
    monthlyVariableAllowances: employeeVariable,
    taxCategory: employeeTaxCategory,
    ptkpAnnual: employeePtkp,
  } : null;
  const totalUnpaidOvertime = pendingOvertime.reduce((total, item) => total + 1, 0);
  const requisitions = management?.requisitions ?? [];
  const openReqs = requisitions.filter((item) => item.status === 'open');
  const missingGroups = businesses.reduce(
    (count, item) => count + item.workforceNeeds.filter((need) => need.missing.m > 0).length,
    0
  );

  const businessPicker = <label className={smallLabel}>Business Unit
    <select value={activeBusinessId} onChange={(event) => setBusinessId(event.target.value)} className={fieldClass}>
      {businesses.map((item) => <option key={item.def.id} value={item.def.id}>{item.def.name}</option>)}
    </select>
  </label>;
  const rolePicker = <label className={smallLabel}>Position / Role
    <select value={role?.roleId ?? ''} onChange={(event) => setRoleId(event.target.value)} className={fieldClass}>
      {roles.map((item) => <option key={item.roleId} value={item.roleId}>{item.label}</option>)}
    </select>
  </label>;

  return <div className="mx-auto max-w-7xl space-y-2.5 pb-4">
    <ModuleBanner
      compact
      imageSrc={VISUAL_ASSETS.workforceCampusAtrium}
      imageAlt="Cantilevered dark marble and brushed brass headquarters atrium illuminated by warm cove light"
      kicker="Enterprise Human Capital"
      title="Workforce Management"
      description="Workforce planning, recruitment, shifts, attendance and employee leave connected to operating capacity."
      objectPosition="64% 48%"
      rightSlot={
        <div className="shrink-0 rounded-md border border-[#D4AF37]/35 bg-[rgba(16,17,20,0.88)] px-3 py-1.5 text-right backdrop-blur-sm">
          <div className="text-[8px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Day</div>
          <div className="font-mono text-sm sm:text-base font-semibold leading-tight tabular-nums text-[var(--accent-champagne)]">{currentDay + 1}</div>
        </div>
      }
    >
      <nav className="grid grid-cols-3 gap-1 border-t border-[rgba(212,175,55,0.2)] pt-2 sm:flex sm:flex-wrap sm:gap-1" aria-label="Workforce sections">
        {NAV.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} type="button" onClick={() => setSection(item.id)}
            title={item.fullLabel}
            aria-label={item.fullLabel}
            aria-current={section === item.id ? 'page' : undefined}
            className={'inline-flex min-w-0 items-center justify-center sm:justify-start gap-1 rounded-md border px-1.5 py-1 sm:px-2 text-[10px] sm:text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap backdrop-blur-sm ' +
              (section === item.id ? 'border-[#D4AF37]/70 bg-[#D4AF37]/20 text-[var(--accent-champagne)]' : 'border-white/12 bg-[rgba(16,17,20,0.68)] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--text-primary)]')}>
            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{item.label}</span>
          </button>;
        })}
      </nav>
    </ModuleBanner>

    {businesses.length === 0 ? <div className="bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">Workforce Management opens after the first business is acquired.</div> : <>
      {section === 'overview' && <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <Stat label="Assigned Employees" value={formatCount(economy.workforce.businessEmployees, state.settings)} detail="Allocated to owned businesses" />
          <Stat label="Required Workforce" value={formatCount(economy.workforce.requiredEmployees, state.settings)} detail="After configured shifts" />
          <Stat label="Operational Coverage" value={economy.workforce.coveragePct.toFixed(1) + '%'} detail={missingGroups + ' role groups with vacancies'} />
          <Stat label="Leave Approvals" value={String(pendingLeave.length)} detail={activeLeave.length + ' active leave records today'} />
        </div>
        <div className="grid gap-2.5 lg:grid-cols-[1.2fr_0.8fr]">
          <section className="bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Business Workforce Status</h2>
              <span className="hidden sm:inline text-[9.5px] text-[var(--text-muted)]">Constrained by lowest-covered critical role</span>
            </div>
            <div className="mt-2 max-h-44 overflow-y-auto space-y-1.5 pr-1">{businesses.map((item) => <button key={item.def.id} type="button"
              onClick={() => { setBusinessId(item.def.id); setSection('planning'); }}
              className="w-full rounded-md border border-white/[0.07] px-2.5 py-2 text-left hover:border-[#D4AF37]/35 cursor-pointer">
              <div className="flex justify-between gap-3 text-[11px]"><span className="truncate font-medium text-[var(--text-primary)]">{item.def.name}</span><span className="font-mono text-[var(--accent-champagne)]">{item.workforceCoveragePct.toFixed(1)}%</span></div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full bg-[#D4AF37]" style={{ width: Math.max(0, Math.min(100, item.workforceCoveragePct)) + '%' }} /></div>
              <div className="mt-1 flex justify-between text-[9.5px] text-[var(--text-muted)]"><span>{formatCount(item.workforceAssigned, state.settings)} assigned</span><span>{formatCount(item.workforceRequired, state.settings)} required</span></div>
            </button>)}</div>
          </section>
          <section className="bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Today's Interruptions</h2>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Approved leave &amp; absences active today.</p>
              </div>
              <button type="button" onClick={() => setSection('leave')} className="shrink-0 min-h-7 rounded-md border border-[#D4AF37]/35 px-2.5 text-[10px] font-medium text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer whitespace-nowrap">Open Leave</button>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
              {activeLeave.length === 0 && <p className="rounded-md border border-dashed border-white/[0.08] px-3 py-3 text-[11px] text-[var(--text-muted)]">No approved leave active today.</p>}
              {activeLeave.slice(0, 8).map((item) => <div key={item.id} className="flex justify-between gap-2 border-t border-white/[0.06] pt-1.5 text-[10px]"><span className="truncate text-[var(--text-secondary)]">{roleName(item.businessId, item.roleId)} · {item.type}</span><span className="font-mono text-[#E8C875]">{formatCount(item.employeeCount, state.settings)}</span></div>)}
            </div>
          </section>
        </div>
        <EnterpriseOverviewSection intel={intel} state={state} onNavigateTab={enterpriseHandlers.onNavigateTab} />
      </div>}

      {section === 'directory' && <div className="space-y-2.5">
        <section className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Employee & Cohort Directory</h2>
              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Role cohorts preserve BigNum scale while tracking assignment and availability.</p>
            </div>
            {enterpriseHandlers.onNavigateTab && <button type="button" onClick={() => enterpriseHandlers.onNavigateTab?.('organization')} className="min-h-8 rounded-md border border-white/[0.12] px-2.5 text-[10px] text-[var(--text-primary)] hover:border-[#D4AF37]/40 cursor-pointer shrink-0">Open Organization Tree</button>}
          </div>
          <div className="max-h-[300px] overflow-auto"><table className="w-full min-w-[680px] border-collapse text-left text-[11px]">
            <thead className="sticky top-0 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]"><tr><th className="py-2 pr-3">Business Unit</th><th className="py-2 pr-3">Position / Role</th><th className="py-2 pr-3">Assigned</th><th className="py-2 pr-3">On Leave</th><th className="py-2 pr-3">Absent</th><th className="py-2 pr-3">Effective</th><th className="py-2">Status</th></tr></thead>
            <tbody>{businesses.flatMap((item) => item.workforceNeeds.map((need) => ({ business: item, need }))).filter(({ need }) => gt(need.assigned, ZERO)).map(({ business: item, need }) => (
              <tr key={item.def.id + ':' + need.roleId} className="border-b border-white/[0.06]">
                <td className="py-1.5 pr-3 text-[var(--text-secondary)]">{item.def.name}</td><td className="py-1.5 pr-3 font-medium text-[var(--text-primary)]">{need.label}</td>
                <td className="py-1.5 pr-3 font-mono text-[var(--text-secondary)]">{formatCount(need.assigned, state.settings)}</td>
                <td className="py-1.5 pr-3 font-mono text-[#E8C875]">{formatCount(need.onLeave, state.settings)}</td>
                <td className="py-1.5 pr-3 font-mono text-[#A1A1AA]">{formatCount(need.absent, state.settings)}</td>
                <td className="py-1.5 pr-3 font-mono text-[var(--accent-champagne)]">{formatCount(need.effectiveAssigned, state.settings)}</td>
                <td className="py-1.5"><span className={gt(need.effectiveAssigned, ZERO) ? 'text-[#D4AF37]' : 'text-[#A1A1AA]'}>{gt(need.effectiveAssigned, ZERO) ? 'Active' : 'Unavailable'}</span></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
        <EmployeeTransfersAndGradesPanel state={state} economy={economy} businessId={activeBusinessId} roleId={role?.roleId ?? ''} handlers={enterpriseHandlers} />
      </div>}

      {section === 'planning' && <section className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Workforce Plan & Department Capacity</h2>
            <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">Required headcount follows owned units and shift intensity.</p>
          </div>
          <div className="w-full sm:w-56">{businessPicker}</div>
        </div>
        {intel.departmentShortages.length > 0 && (
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {intel.departmentShortages.slice(0, 6).map((s) => (
              <button key={s.sectorId} type="button" onClick={() => setSection('recruitment')}
                className="rounded-md border border-[#735D24]/60 bg-[#D4AF37]/[0.05] px-2.5 py-1.5 text-left hover:border-[#D4AF37]/70 cursor-pointer">
                <div className="flex items-center justify-between gap-2 text-[10.5px]"><span className="truncate font-medium text-[var(--text-primary)]">{s.name}</span><span className="font-mono text-[#E8C875]">{s.coveragePct.toFixed(0)}%</span></div>
                <div className="text-[9.5px] text-[var(--text-muted)]">{Math.round(s.assigned)} / {Math.round(s.required)} staffed</div>
              </button>
            ))}
          </div>
        )}
        {business && <div className="max-h-[340px] overflow-auto"><table className="w-full min-w-[600px] border-collapse text-left text-[11px]">
          <thead className="sticky top-0 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-muted)]"><tr><th className="py-2 pr-3">Position</th><th className="py-2 pr-3">Required</th><th className="py-2 pr-3">Assigned</th><th className="py-2 pr-3">On Leave</th><th className="py-2 pr-3">Absent</th><th className="py-2">Effective</th></tr></thead>
          <tbody>{roles.map((item) => <tr key={item.roleId} className="border-b border-white/[0.06]">
            <td className="py-1.5 pr-3 font-medium text-[var(--text-primary)]">{item.label}</td><td className="py-1.5 pr-3 font-mono text-[var(--text-secondary)]">{formatCount(item.required, state.settings)}</td><td className="py-1.5 pr-3 font-mono text-[var(--text-secondary)]">{formatCount(item.assigned, state.settings)}</td><td className="py-1.5 pr-3 font-mono text-[#E8C875]">{formatCount(item.onLeave, state.settings)}</td><td className="py-1.5 pr-3 font-mono text-[#A1A1AA]">{formatCount(item.absent, state.settings)}</td><td className="py-1.5 font-mono text-[var(--accent-champagne)]">{formatCount(item.effectiveAssigned, state.settings)}</td>
          </tr>)}</tbody>
        </table></div>}
      </section>}

      {section === 'recruitment' && (() => {
        const legacyRecruitment = (
          <div className="space-y-2.5">
            <div className="grid gap-2.5 lg:grid-cols-[0.85fr_1.15fr]">
              <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Open Job Requisition</h2>
                <p className="text-[10px] text-[var(--text-muted)]">Hiring requisitions require an approved vacancy.</p>
                <div className="grid grid-cols-2 gap-2">
                  {businessPicker}{rolePicker}
                  <label className={smallLabel}>Headcount<input type="text" inputMode="text" value={headcount} onChange={(event) => setHeadcount(event.target.value)} placeholder="1 / 1000 / 1e24" className={fieldClass} /></label>
                  <label className={smallLabel}>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)} className={fieldClass}><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option></select></label>
                </div>
                <button type="button" disabled={!role || !gt(requestedHeadcount, ZERO) || !gte(role.missing, requestedHeadcount)} onClick={() => role && onCreateRequisition(activeBusinessId, role.roleId, requestedHeadcount, priority)} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Create Requisition</button>
              </section>
              <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
                <div className="flex items-center justify-between gap-2"><h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Recruitment Pipeline</h2><span className="text-[10px] text-[var(--text-muted)]">{openReqs.length} open</span></div>
                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {requisitions.length === 0 && <p className="py-3 text-[11px] text-[var(--text-muted)]">No requisitions created.</p>}
                  {requisitions.slice().reverse().map((item) => {
                    const remaining = subFloorZero(item.requestedHeadcount, item.filledHeadcount);
                    return <div key={item.id} className="rounded-md border border-white/[0.07] p-2.5">
                      <div className="flex justify-between gap-2"><div><div className="text-[11px] font-medium text-[var(--text-primary)]">{roleName(item.businessId, item.roleId)}</div><div className="text-[9.5px] text-[var(--text-muted)]">{economy.businesses[item.businessId]?.def.name ?? item.businessId} · {item.priority}</div></div><span className="text-[9px] uppercase text-[#E8C875]">{item.status}</span></div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                        <span>{formatCount(item.filledHeadcount, state.settings)} / {formatCount(item.requestedHeadcount, state.settings)} filled · {formatCount(remaining, state.settings)} left</span>
                        {item.status === 'open' && <button type="button" disabled={!gt(remaining, ZERO)} onClick={() => onFillRequisition(item.id, remaining)} className="min-h-7 rounded border border-[#D4AF37]/35 px-2.5 text-[10px] text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 disabled:opacity-40 cursor-pointer">Hire</button>}
                      </div>
                    </div>;
                  })}
                </div>
              </section>
            </div>
            <CandidateMarketplacePanel state={state} businessId={activeBusinessId} roleId={role?.roleId ?? ''} handlers={enterpriseHandlers} />
          </div>
        );

        if (!talentHandlers) return legacyRecruitment;

        return (
          <TalentAcquisitionHub
            talentState={state.talentAcquisition ?? normalizeTalentAcquisitionState(undefined)}
            npcSocial={state.npcSocial ?? normalizeNpcSocialState(undefined)}
            availableCashUsd={Math.floor(toNumberClamped(state.cash))}
            ownedBusinesses={businesses.map((b) => ({ id: b.def.id, name: b.def.name }))}
            companyReputationScore={Math.min(100, Math.max(25, Math.round((intel.complianceScore + Math.min(100, intel.productivityIndex)) / 2)))}
            settings={state.settings}
            handlers={talentHandlers}
            legacyContent={legacyRecruitment}
          />
        );
      })()}

      {section === 'schedule' && <div className="grid gap-2.5 lg:grid-cols-2">
        <section className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Shift & Work Schedule</h2>
          <p className="text-[10px] text-[var(--text-muted)]">Indonesian work patterns (max 40 hrs/week per employee).</p>
          {businessPicker}
          <div className="grid grid-cols-2 gap-2">
            <label className={smallLabel}>Shifts / day<select value={shifts} onChange={(event) => setShifts(Number(event.target.value) as 1 | 2 | 3)} className={fieldClass}><option value={1}>1 shift</option><option value={2}>2 shifts</option><option value={3}>3 shifts</option></select></label>
            <label className={smallLabel}>Days / week<select value={days} onChange={(event) => { const next = Number(event.target.value) as 5 | 6; setDays(next); setHours(next === 5 ? 8 : 7); }} className={fieldClass}><option value={5}>5 days · 8h</option><option value={6}>6 days · 7h+5h</option>{days === 7 && <option value={7} disabled>7 days · legacy</option>}</select></label>
            <label className={smallLabel}>Hours / day<select value={hours} onChange={(event) => setHours(Number(event.target.value))} className={fieldClass}>{(days === 5 ? [4, 6, 8] : [4, 6, 7]).map((value) => <option key={value} value={value}>{value} hours</option>)}</select></label>
            <label className={smallLabel}>Shift Starts<select value={startHour} onChange={(event) => setStartHour(Number(event.target.value))} className={fieldClass}>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}:00</option>)}</select></label>
          </div>
          <div className="rounded-md border border-[#D4AF37]/20 bg-[#D4AF37]/[0.04] px-2.5 py-2 text-[10px] text-[var(--text-muted)]">
            <div className="flex justify-between"><span>Normal hours / employee</span><span className="font-mono text-[var(--accent-champagne)]">{weeklyHoursPerEmployee}h / week</span></div>
            <div className="mt-0.5 flex justify-between"><span>Operating coverage / week</span><span className="font-mono text-[var(--accent-champagne)]">{weeklyCoverageHours}h</span></div>
          </div>
          <button type="button" disabled={days === 7} onClick={() => onSetSchedule(activeBusinessId, selectedSchedule)} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 cursor-pointer">Apply Schedule</button>
        </section>
        <section className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Daily Attendance</h2>
          <p className="text-[10px] text-[var(--text-muted)]">Cohort attendance for current simulation day.</p>
          <div className="grid grid-cols-2 gap-2">{businessPicker}{rolePicker}</div>
          <label className={smallLabel}>Employees recorded<input type="text" inputMode="text" value={attendanceCount} onChange={(event) => setAttendanceCount(event.target.value)} placeholder="1 / 1000 / 1e24" className={fieldClass} /></label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAttendanceStatus('present')} className={'min-h-8 rounded-md border text-[11px] cursor-pointer ' + (attendanceStatus === 'present' ? 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#E8C875]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]')}>Present</button>
            <button type="button" onClick={() => setAttendanceStatus('absent')} className={'min-h-8 rounded-md border text-[11px] cursor-pointer ' + (attendanceStatus === 'absent' ? 'border-[#FFFFFF]/40 bg-[#1C1C1E] text-[#FFFFFF]' : 'border-[var(--border-subtle)] text-[var(--text-secondary)]')}>Absent</button>
          </div>
          <button type="button" disabled={!role || !gt(requestedAttendanceCount, ZERO) || !gte(role.assigned, requestedAttendanceCount)} onClick={() => role && onRecordAttendance(activeBusinessId, role.roleId, requestedAttendanceCount, attendanceStatus)} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Record Attendance</button>
          <div className="max-h-28 overflow-y-auto space-y-1 border-t border-[var(--border-subtle)] pt-2 pr-1">
            {attendanceEntries.filter((item) => item.day === currentDay).slice().reverse().slice(0, 10).map((item) => <div key={item.id} className="flex justify-between gap-2 text-[10px]"><span className="truncate text-[var(--text-secondary)]">{economy.businesses[item.businessId]?.def.name ?? item.businessId} · {roleName(item.businessId, item.roleId)}</span><span className={item.status === 'absent' ? 'text-[#A1A1AA]' : 'text-[#D4AF37]'}>{formatCount(item.employeeCount, state.settings)} {item.status}</span></div>)}
            {attendanceEntries.every((item) => item.day !== currentDay) && <p className="text-[10px] text-[var(--text-muted)]">No attendance records for today.</p>}
          </div>
        </section>
      </div>}

      {section === 'compliance' && <div className="space-y-2.5">
        <ComplianceGovernancePanel state={state} intel={intel} handlers={enterpriseHandlers} />
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <Stat label="Normal Weekly Limit" value="40 hours" detail="Indonesia · Per employee" />
          <Stat label="Daily Overtime Cap" value="4 hours" detail="Ordinary workday cap" />
          <Stat label="Weekly Overtime Cap" value="18 hours" detail="Aggregate cohort cap" />
          <Stat label="Payroll Payable" value={formatMoney(payrollPayable, state.settings)} detail={totalUnpaidOvertime + ' unpaid overtime records'} />
        </div>
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-4">
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-primary)]">Wage Components</h3>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1.5">{businessPicker}{rolePicker}</div>
              <label className={smallLabel}>Base wage (USD)<input type="text" inputMode="decimal" value={overtimeBaseWageUsd} onChange={(event) => setOvertimeBaseWageUsd(event.target.value)} className={fieldClass} placeholder="0" /></label>
              <div className="grid grid-cols-2 gap-1.5">
                <label className={smallLabel}>Fixed allow.<input type="text" inputMode="decimal" value={overtimeFixedUsd} onChange={(event) => setOvertimeFixedUsd(event.target.value)} className={fieldClass} placeholder="0" /></label>
                <label className={smallLabel}>Variable<input type="text" inputMode="decimal" value={overtimeVariableUsd} onChange={(event) => setOvertimeVariableUsd(event.target.value)} className={fieldClass} placeholder="0" /></label>
              </div>
              <div className="rounded border border-[var(--border-subtle)] px-2 py-1.5 text-[9.5px] text-[var(--text-muted)]">
                {wageContract ? <div className="flex justify-between"><span>Hourly basis (1/173)</span><span className="font-mono text-[var(--accent-champagne)]">{formatMoney(overtimeHourlyWage, state.settings)}</span></div> : 'Configure monthly wages before overtime.'}
              </div>
            </div>
            <button type="button" disabled={!role || !gt(add(add(wageBaseAmount, wageFixedAmount), wageVariableAmount), ZERO)} onClick={() => role && onSetWageContract({ businessId: activeBusinessId, roleId: role.roleId, monthlyBaseWage: wageBaseAmount, monthlyFixedAllowances: wageFixedAmount, monthlyVariableAllowances: wageVariableAmount })} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 text-[10.5px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Save Wages</button>
          </section>
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-primary)]">Approved Overtime</h3>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1.5">{businessPicker}{rolePicker}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {payrollPolicy?.fullPayrollEnabled
                  ? <label className={smallLabel}>Employee<select value={overtimeEmployeeId || activeEmployees[0]?.id || ''} onChange={(event) => setOvertimeEmployeeId(event.target.value)} className={fieldClass}>{activeEmployees.filter((employee) => !role || employee.roleId === role.roleId).map((employee) => <option key={employee.id} value={employee.id}>{employee.fullName}</option>)}</select></label>
                  : <label className={smallLabel}>Cohort qty<input type="text" inputMode="text" value={overtimeCount} onChange={(event) => setOvertimeCount(event.target.value)} className={fieldClass} /></label>}
                <label className={smallLabel}>Hours (≤4)<input type="number" min={0.25} max={4} step={0.25} value={overtimeHours} onChange={(event) => setOvertimeHours(Math.max(0.25, Math.min(4, Number(event.target.value) || 0.25)))} className={fieldClass} /></label>
              </div>
              <label className={smallLabel}>Order ref<input type="text" value={overtimeOrderReference} onChange={(event) => setOvertimeOrderReference(event.target.value)} className={fieldClass} placeholder="Document / order ID" /></label>
              <label className="flex items-start gap-1.5 text-[9.5px] leading-snug text-[var(--text-secondary)]"><input type="checkbox" checked={overtimeConsent} onChange={(event) => setOvertimeConsent(event.target.checked)} className="mt-0.5 accent-[#D4AF37]" />Employee consent recorded</label>
            </div>
            <button type="button" disabled={!role || (payrollPolicy?.fullPayrollEnabled ? !activeEmployees.some((employee) => employee.id === (overtimeEmployeeId || activeEmployees[0]?.id)) : (!gt(requestedOvertimeCount, ZERO) || !gte(role.assigned, requestedOvertimeCount) || !wageContract)) || !overtimeConsent || overtimeOrderReference.trim().length < 3} onClick={() => role && onCreateOvertimeOrder({ businessId: activeBusinessId, roleId: role.roleId, employeeCount: payrollPolicy?.fullPayrollEnabled ? fromNumber(1) : requestedOvertimeCount, ...(payrollPolicy?.fullPayrollEnabled ? { employeeId: overtimeEmployeeId || activeEmployees[0]?.id } : {}), hours: overtimeHours, employerOrderReference: overtimeOrderReference, employeeConsent: overtimeConsent })} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 text-[10.5px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">{payrollPolicy?.fullPayrollEnabled ? 'Record Named OT' : 'Record Overtime'}</button>
          </section>
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-primary)]">Rest Break Register</h3>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1.5">{businessPicker}{rolePicker}</div>
              <label className={smallLabel}>Employees<input type="text" inputMode="text" value={breakCount} onChange={(event) => setBreakCount(event.target.value)} className={fieldClass} /></label>
              <div className="grid grid-cols-2 gap-1.5">
                <label className={smallLabel}>Work (min)<input type="number" min={240} value={continuousMinutes} onChange={(event) => setContinuousMinutes(Math.max(0, Math.floor(Number(event.target.value) || 0)))} className={fieldClass} /></label>
                <label className={smallLabel}>Break (min)<input type="number" min={30} value={breakMinutes} onChange={(event) => setBreakMinutes(Math.max(0, Math.floor(Number(event.target.value) || 0)))} className={fieldClass} /></label>
              </div>
            </div>
            <button type="button" disabled={!role || !gt(requestedBreakCount, ZERO) || !gte(role.assigned, requestedBreakCount) || continuousMinutes < 240 || breakMinutes < 30} onClick={() => role && onRecordRestBreak({ businessId: activeBusinessId, roleId: role.roleId, employeeCount: requestedBreakCount, continuousWorkMinutes: continuousMinutes, breakMinutes })} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 text-[10.5px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Record Rest Break</button>
          </section>
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-primary)]">Verify Prior Tenure</h3>
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1.5">{businessPicker}{rolePicker}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className={smallLabel}>Employees<input type="text" inputMode="text" value={tenureCount} onChange={(event) => setTenureCount(event.target.value)} className={fieldClass} /></label>
                <label className={smallLabel}>Start day<input type="number" min={0} max={currentDay} value={employmentStartDay} onChange={(event) => setEmploymentStartDay(Math.max(0, Math.min(currentDay, Math.floor(Number(event.target.value) || 0))))} className={fieldClass} /></label>
              </div>
              <label className={smallLabel}>Evidence ref<input type="text" value={tenureEvidence} onChange={(event) => setTenureEvidence(event.target.value)} className={fieldClass} placeholder="Contract / service ID" /></label>
            </div>
            <button type="button" disabled={!role || !gt(requestedTenureCount, ZERO) || !gte(role.assigned, requestedTenureCount) || tenureEvidence.trim().length < 3} onClick={() => role && onVerifyEmploymentTenure(activeBusinessId, role.roleId, requestedTenureCount, employmentStartDay, tenureEvidence)} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 text-[10.5px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Verify Tenure</button>
          </section>
        </div>
        <div className="grid gap-2.5 lg:grid-cols-2">
          <section className="flex items-center justify-between gap-3 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Overtime Payroll Settlement</h3>
              <p className="text-[10px] text-[var(--text-muted)]">Accrued liability until paid from available cash.</p>
            </div>
            <button type="button" disabled={!gt(payrollPayable, ZERO)} onClick={onSettlePayroll} className="min-h-8 shrink-0 rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[#E8C875] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer whitespace-nowrap">Pay {formatMoney(payrollPayable, state.settings)}</button>
          </section>
          <section className="bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">Overtime History</h3>
              <span className="text-[10px] text-[var(--text-muted)]">{overtimeHistory.length} entries</span>
            </div>
            <div className="mt-1.5 max-h-24 overflow-y-auto space-y-1 pr-1">
              {overtimeHistory.length === 0 && <p className="text-[10px] text-[var(--text-muted)]">No overtime records logged yet.</p>}
              {overtimeHistory.slice().reverse().slice(0, 12).map((item) => <div key={item.id} className="flex flex-wrap justify-between gap-2 border-t border-white/[0.06] pt-1 text-[10px]"><span className="text-[var(--text-secondary)]">{roleName(item.businessId, item.roleId)} · {item.hours}h · {formatCount(item.employeeCount, state.settings)} emp</span><span className={item.paidAt ? 'text-[#D4AF37]' : 'text-[#E8C875]'}>{formatMoney(item.grossAmount, state.settings)} · {item.monthlyPayrollRunId ? item.monthlyPayrollRunId : item.paidAt ? 'Paid' : 'Payable'}</span></div>)}
            </div>
          </section>
        </div>
      </div>}

      {section === 'individual-payroll' && <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          <Stat label="Named employees" value={String(activeEmployees.length)} detail={payrollPolicy?.fullPayrollEnabled ? 'FULL PAYROLL ACTIVE' : 'SETUP REQUIRED'} />
          <Stat label="Monthly payroll" value={currentPayrollRun ? formatIdr(currentPayrollRun.grossWages) : '—'} detail={closedPayrollPeriod + (currentPayrollRun ? ' accrued' : ' not run')} />
          <Stat label="Net wages payable" value={formatMoney(legalCompliance?.monthlyNetPayable ?? ZERO, state.settings)} detail="Company functional currency" />
          <Stat label="Legacy pool left" value={(getLegacyWorkforcePayrollCoverageFactor(state) * 100).toFixed(1) + '%'} detail="Unconverted workforce pool" />
        </div>

        <div className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5" role="tablist" aria-label="Payroll sub-sections">
          {([
            ['policy', 'Policy & Wages', 'Policy'],
            ['contract', 'Onboarding & Contract', 'Contract'],
            ['settlement', 'Time & Monthly Run', 'Run'],
          ] as const).map(([key, label, shortLabel]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={payrollSubTab === key}
              onClick={() => setPayrollSubTab(key)}
              className={'min-w-0 truncate rounded-md border px-2 sm:px-3 py-1.5 text-[10.5px] sm:text-[11px] font-medium transition-colors cursor-pointer ' + (payrollSubTab === key ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-white/20')}
            >
              <span className="sm:hidden">{shortLabel}</span>
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
          <span className={'hidden sm:inline-flex ml-auto rounded border px-2 py-1 text-[9.5px] font-medium ' + (payrollPolicy?.fullPayrollEnabled ? 'border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#E8C875]' : 'border-[#735D24]/60 text-[#E8C875]')}>
            {payrollPolicy?.fullPayrollEnabled ? 'FULL PAYROLL ACTIVE' : 'SETUP REQUIRED'}
          </span>
        </div>

        {payrollSubTab === 'policy' && <>
        <CompensationPolicyPanel state={state} roleId={role?.roleId ?? ''} handlers={enterpriseHandlers} />
        <section className="grid gap-2.5 xl:grid-cols-2">
          <div className="space-y-1.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Worksite Payroll Policy</h3>
              <div className="flex flex-wrap gap-1">
                {WORKSITE_POLICY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPayrollRegionCode(preset.regionCode);
                    setMinimumWageYearInput(preset.year);
                    setMinimumWageInput(preset.minWage);
                    setBpjsHealthCapInput(preset.bpjsHealthCap);
                    setBpjsPensionCapInput(preset.bpjsPensionCap);
                    setBpjsCapsReference(preset.bpjsCapsRef);
                    setPayrollFxInput(preset.fxRate);
                    setPayrollFxReference(preset.fxRef);
                    setJkkRiskClass(preset.jkk);
                  }}
                  className="min-h-7 border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] px-2.5 text-[10px] font-medium text-[var(--accent-champagne)] hover:bg-[#D4AF37]/15"
                >
                  {preset.label}
                </button>
              ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {businessPicker}
              <label className={smallLabel}>Region / Worksite Code<input value={payrollRegionCode} onChange={(event) => setPayrollRegionCode(event.target.value)} className={fieldClass} placeholder="ID-NTB-LOMBOK-TIMUR" /></label>
              <label className={smallLabel}>Min Wage Year<input type="number" min={2020} max={2100} value={minimumWageYearInput} onChange={(event) => setMinimumWageYearInput(Number(event.target.value))} className={fieldClass} /></label>
              <label className={smallLabel}>Min Wage (IDR)<input inputMode="numeric" value={minimumWageInput} onChange={(event) => setMinimumWageInput(event.target.value)} className={fieldClass} /></label>
              <label className={smallLabel}>BPJS Kes. Cap<input inputMode="numeric" value={bpjsHealthCapInput} onChange={(event) => setBpjsHealthCapInput(event.target.value)} className={fieldClass} /></label>
              <label className={smallLabel}>BPJS JP Cap<input inputMode="numeric" value={bpjsPensionCapInput} onChange={(event) => setBpjsPensionCapInput(event.target.value)} className={fieldClass} /></label>
              <label className={smallLabel}>BPJS Source Ref<input value={bpjsCapsReference} onChange={(event) => setBpjsCapsReference(event.target.value)} className={fieldClass} placeholder="Official ref / year" /></label>
              <label className={smallLabel}>IDR / 1 USD<input inputMode="decimal" value={payrollFxInput} onChange={(event) => setPayrollFxInput(event.target.value)} className={fieldClass} /></label>
              <label className={smallLabel}>JKK Risk Class<select value={jkkRiskClass} onChange={(event) => setJkkRiskClass(event.target.value as WorkforceJkkRiskClass | '')} className={fieldClass}><option value="">Select risk class</option><option value="very_low">Very low · 0.24%</option><option value="low">Low · 0.54%</option><option value="medium">Medium · 0.89%</option><option value="high">High · 1.27%</option><option value="very_high">Very high · 1.74%</option></select></label>
              <label className={'col-span-2 sm:col-span-3 ' + smallLabel}>FX source / reference<input value={payrollFxReference} onChange={(event) => setPayrollFxReference(event.target.value)} className={fieldClass} placeholder="BI / dated FX reference" /></label>
              <label className="col-span-2 sm:col-span-3 flex items-center gap-2 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={isMicroOrSmallBusiness} onChange={(event) => setIsMicroOrSmallBusiness(event.target.checked)} className="accent-[#D4AF37]" />Micro/small enterprise (JKN minimum floor exemption)</label>
            </div>
            <button type="button" disabled={!payrollRegionCode.trim() || !gt(payrollMinimumWage, ZERO) || !gt(bpjsHealthCap, ZERO) || !gt(bpjsPensionCap, ZERO) || bpjsCapsReference.trim().length < 3 || !jkkRiskClass || !Number.isFinite(payrollFxRate) || payrollFxRate <= 0 || payrollFxReference.trim().length < 3} onClick={() => onConfigurePayrollPolicy({ businessId: activeBusinessId, regionCode: payrollRegionCode, minimumWageMonthly: payrollMinimumWage, minimumWageYear: minimumWageYearInput, bpjsKesehatanWageCapMonthly: bpjsHealthCap, bpjsPensionWageCapMonthly: bpjsPensionCap, bpjsCapsReference, isMicroOrSmallBusiness, fxIdrPerFunctionalUnit: payrollFxRate, fxReference: payrollFxReference, fxEffectiveAt: Date.now(), jkkRiskClass: jkkRiskClass as WorkforceJkkRiskClass })} className="min-h-8 w-full rounded-md border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] disabled:opacity-40 cursor-pointer">Save Worksite Policy</button>
            {payrollPolicy && <p className="text-[9.5px] text-[var(--text-muted)]">Saved: {payrollPolicy.regionCode} · {payrollPolicy.minimumWageYear} · {formatIdr(payrollPolicy.minimumWageMonthly)} · FX {payrollPolicy.fxIdrPerFunctionalUnit} · {payrollPolicy.fxReference}</p>}
          </div>

          <div className="space-y-1.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 sm:p-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Role Wage Template · Bulk Cohort</h3>
                <p className="text-[10px] text-[var(--text-muted)]">Applies to workers without an individual contract (monthly IDR).</p>
              </div>
              {rolePicker}
              <div className="grid grid-cols-2 gap-2">
                <label className={smallLabel}>Base Wage<input inputMode="numeric" value={monthlyBaseWage} onChange={(event) => setMonthlyBaseWage(event.target.value)} className={fieldClass} /></label>
                <label className={smallLabel}>Fixed Allowances<input inputMode="numeric" value={fixedAllowances} onChange={(event) => setFixedAllowances(event.target.value)} className={fieldClass} /></label>
                <label className={smallLabel}>Variable Allowances<input inputMode="numeric" value={variableAllowances} onChange={(event) => setVariableAllowances(event.target.value)} className={fieldClass} /></label>
                <label className={smallLabel}>TER Category<select value={employeeTaxCategory} onChange={(event) => setEmployeeTaxCategory(event.target.value as WorkforceTaxCategory)} className={fieldClass}><option value="A">A</option><option value="B">B</option><option value="C">C</option></select></label>
                <label className={'col-span-2 ' + smallLabel}>Annual PTKP (IDR)<input inputMode="numeric" value={employeePtkpAnnual} onChange={(event) => setEmployeePtkpAnnual(event.target.value)} className={fieldClass} /></label>
              </div>
            </div>
            <button type="button" disabled={!payrollPolicy || !roleTemplateInput || !gt(employeePtkp, ZERO) || !gt(add(add(employeeBase, employeeFixed), employeeVariable), ZERO)} onClick={() => roleTemplateInput && onSetPayrollWageTemplate(roleTemplateInput)} className="min-h-8 w-full rounded-md border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] disabled:opacity-40 cursor-pointer">Save Bulk Wage Template</button>
          </div>
        </section>
        </>}

        {payrollSubTab === 'contract' && <section className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Create Employee & Signed Contract</h3>
              <p className="text-[10px] text-[var(--text-muted)]">Unique employee number, legal name, contract dates, IDR wage terms &amp; signature references.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const seq = (legalCompliance?.employees?.length ?? 0) + 1;
                const padded = String(seq).padStart(4, '0');
                if (!employeeNumberInput.trim()) setEmployeeNumberInput('EMP-' + padded);
                if (!employeeNameInput.trim()) setEmployeeNameInput('Staff ' + (role?.label ?? 'Member') + ' #' + seq);
                if (!employeeRoleTitle.trim()) setEmployeeRoleTitle(role?.label ?? 'Specialist');
                if (!employeeWorkplace.trim()) setEmployeeWorkplace(payrollPolicy?.regionCode ?? activeBusinessId);
                setEmployeeStartDay(currentDay);
                if (employeeContractType === 'PKWT' && employeeEndDay <= currentDay) setEmployeeEndDay(currentDay + 365);
                if (!gt(employeeBase, ZERO) && payrollPolicy && gt(payrollPolicy.minimumWageMonthly, ZERO)) {
                  setMonthlyBaseWage(toExactInput(payrollPolicy.minimumWageMonthly));
                }
                if (!contractWrittenRef.trim()) setContractWrittenRef(`${employeeContractType}-D${currentDay + 1}-${padded}`);
                if (!employerSignatureRef.trim()) setEmployerSignatureRef(`SIG-HR-${padded}`);
                if (!employeeSignatureRef.trim()) setEmployeeSignatureRef(`SIG-EMP-${padded}`);
              }}
              className="min-h-8 border border-[#D4AF37]/35 bg-[#D4AF37]/[0.08] px-3 text-[10px] font-medium text-[var(--accent-champagne)] hover:bg-[#D4AF37]/15"
            >
              Auto-Fill Contract Refs
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className={smallLabel}>Employee Number<input value={employeeNumberInput} onChange={(event) => setEmployeeNumberInput(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Full Name<input value={employeeNameInput} onChange={(event) => setEmployeeNameInput(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Contract Type<select value={employeeContractType} onChange={(event) => setEmployeeContractType(event.target.value as 'PKWT' | 'PKWTT')} className={fieldClass}><option value="PKWTT">PKWTT</option><option value="PKWT">PKWT</option></select></label>
            <label className={smallLabel}>Role Title<input value={employeeRoleTitle} onChange={(event) => setEmployeeRoleTitle(event.target.value)} className={fieldClass} placeholder={role?.label ?? 'Position'} /></label>
            <label className={smallLabel}>Workplace<input value={employeeWorkplace} onChange={(event) => setEmployeeWorkplace(event.target.value)} className={fieldClass} placeholder={payrollPolicy?.regionCode ?? 'Worksite'} /></label>
            <label className={smallLabel}>Start Simulation Day<input type="number" min={0} max={currentDay} value={employeeStartDay} onChange={(event) => setEmployeeStartDay(Math.max(0, Math.min(currentDay, Math.floor(Number(event.target.value) || 0))))} className={fieldClass} /></label>
            {employeeContractType === 'PKWT' && <><label className={smallLabel}>End Simulation Day<input type="number" min={employeeStartDay + 1} value={employeeEndDay} onChange={(event) => setEmployeeEndDay(Math.max(employeeStartDay + 1, Math.floor(Number(event.target.value) || employeeStartDay + 1)))} className={fieldClass} /></label><label className={smallLabel}>PKWT Reason<select value={employeePkwtReason} onChange={(event) => setEmployeePkwtReason(event.target.value as typeof employeePkwtReason)} className={fieldClass}><option value="project">Project</option><option value="seasonal">Seasonal</option><option value="temporary">Temporary</option><option value="new_product">New Product</option></select></label></>}
            <label className={smallLabel}>Probation Months<input type="number" min={0} max={3} value={employeeContractType === 'PKWT' ? 0 : employeeProbationMonths} disabled={employeeContractType === 'PKWT'} onChange={(event) => setEmployeeProbationMonths(Math.max(0, Math.min(3, Number(event.target.value) || 0)))} className={fieldClass} /></label>
            <label className={smallLabel}>Contract Base Wage (IDR)<input inputMode="numeric" value={monthlyBaseWage} onChange={(event) => setMonthlyBaseWage(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Fixed Allowances<input inputMode="numeric" value={fixedAllowances} onChange={(event) => setFixedAllowances(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Variable Allowances<input inputMode="numeric" value={variableAllowances} onChange={(event) => setVariableAllowances(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>TER Category<select value={employeeTaxCategory} onChange={(event) => setEmployeeTaxCategory(event.target.value as WorkforceTaxCategory)} className={fieldClass}><option value="A">A</option><option value="B">B</option><option value="C">C</option></select></label>
            <label className={smallLabel}>PTKP Annual (IDR)<input inputMode="numeric" value={employeePtkpAnnual} onChange={(event) => setEmployeePtkpAnnual(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Written Contract Reference<input value={contractWrittenRef} onChange={(event) => setContractWrittenRef(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Employer Signature Reference<input value={employerSignatureRef} onChange={(event) => setEmployerSignatureRef(event.target.value)} className={fieldClass} /></label>
            <label className={smallLabel}>Employee Signature Reference<input value={employeeSignatureRef} onChange={(event) => setEmployeeSignatureRef(event.target.value)} className={fieldClass} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[10px] text-[var(--text-secondary)]"><span>BPJS Kesehatan + Ketenagakerjaan enrollment is mandatory for full payroll.</span><span>Start day defaults to the current simulation day when reset.</span></div>
          <button type="button" disabled={!payrollPolicy || !employeeNumberInput.trim() || !employeeNameInput.trim() || !employeeRoleTitle.trim() || !employeeWorkplace.trim() || !contractWrittenRef.trim() || !employerSignatureRef.trim() || !employeeSignatureRef.trim() || !gt(add(add(employeeBase, employeeFixed), employeeVariable), ZERO)} onClick={() => {
            const payload: CreateWorkforceEmployeeInput = {
              businessId: activeBusinessId,
              roleId: role?.roleId ?? '',
              employeeNumber: employeeNumberInput,
              fullName: employeeNameInput,
              contractType: employeeContractType,
              roleTitle: employeeRoleTitle,
              workplace: employeeWorkplace,
              startDay: employeeStartDay,
              ...(employeeContractType === 'PKWT' ? { endDay: employeeEndDay, pkwtReason: employeePkwtReason } : {}),
              probationMonths: employeeContractType === 'PKWT' ? 0 : employeeProbationMonths,
              monthlyBaseWage: employeeBase,
              monthlyFixedAllowances: employeeFixed,
              monthlyVariableAllowances: employeeVariable,
              taxCategory: employeeTaxCategory,
              ptkpAnnual: employeePtkp,
              bpjsKesehatanEnrolled: true,
              bpjsKetenagakerjaanEnrolled: true,
              writtenContractReference: contractWrittenRef,
              employerSignatureReference: employerSignatureRef,
              employeeSignatureReference: employeeSignatureRef,
            };
            onCreateEmployee(payload);
            setEmployeeNumberInput('');
            setEmployeeNameInput('');
            setContractWrittenRef('');
            setEmployerSignatureRef('');
            setEmployeeSignatureRef('');
          }} className="min-h-8 rounded-md border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-[11px] font-semibold text-[var(--accent-champagne)] disabled:opacity-40 cursor-pointer">Create Employee & Contract</button>
        </section>}

        {payrollSubTab === 'settlement' && <section className="grid gap-2.5 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-2.5 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Employee Directory & Time Clock</h3>
              {activeEmployees.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={!payrollPolicy?.fullPayrollEnabled}
                    onClick={() => onBulkClockIn(activeBusinessId)}
                    className="min-h-7 border border-[#D4AF37]/45 px-2.5 text-[10px] text-[#E8C875] hover:bg-[#D4AF37]/10 disabled:opacity-40"
                  >
                    Clock In All
                  </button>
                  <button
                    type="button"
                    disabled={!payrollPolicy?.fullPayrollEnabled}
                    onClick={() => onBulkClockOut(activeBusinessId, timeBreakInput)}
                    className="min-h-7 border border-[#3F3F46] bg-[#1C1C1E] px-2.5 text-[10px] text-[#FFFFFF] hover:border-[#D4AF37]/40 disabled:opacity-40"
                  >
                    Clock Out All
                  </button>
                  <button
                    type="button"
                    disabled={!payrollPolicy?.fullPayrollEnabled}
                    onClick={() => onBackfillAttendance(activeBusinessId)}
                    className="min-h-7 border border-[#D4AF37]/35 px-2.5 text-[10px] text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 disabled:opacity-40"
                  >
                    Sync Past Attendance
                  </button>
                </div>
              )}
            </div>
            {activeEmployees.length === 0 && <p className="text-xs text-[var(--text-muted)]">No named active employees for this business.</p>}
            {activeEmployees.map((employee) => {
              const contract = (legalCompliance?.employmentContracts ?? []).find((item) => item.employeeId === employee.id);
              const todayEntry = currentPeriodEntries.find((item) => item.employeeId === employee.id && item.day === currentDay);
              const openEntry = (legalCompliance?.timeEntries ?? []).find((item) => item.employeeId === employee.id && item.status === 'open');
              return <div key={employee.id} className="border border-white/[0.07] p-3">
                <div className="flex flex-wrap items-start justify-between gap-2"><div><div className="text-xs font-medium text-[var(--text-primary)]">{employee.fullName} · {employee.employeeNumber}</div><div className="mt-1 text-[10px] text-[var(--text-muted)]">{roleName(employee.businessId, employee.roleId)} · {contract?.type ?? 'No contract'} · {employee.status}</div></div><span className={'text-[9px] ' + (todayEntry ? 'text-[#D4AF37]' : 'text-[#E8C875]')}>{todayEntry?.status ?? 'NO TIME RECORD'}</span></div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!todayEntry && <button type="button" onClick={() => onClockInEmployee(employee.id)} className="min-h-8 border border-[#D4AF37]/40 px-3 text-[10px] text-[#E8C875]">Clock In</button>}
                  {openEntry && <button type="button" onClick={() => onClockOutEmployee(employee.id, timeBreakInput)} className="min-h-8 border border-[#3F3F46] bg-[#1C1C1E] px-3 text-[10px] text-[#FFFFFF]">Clock Out</button>}
                  <button type="button" onClick={() => setSelectedEmployeeId(employee.id)} className="min-h-8 border border-[#735D24]/60 px-3 text-[10px] text-[#E8C875]">Select Employee</button>
                </div>
                {todayEntry && <p className="mt-2 text-[10px] text-[var(--text-muted)]">{todayEntry.workedMinutes} worked minutes · {todayEntry.breakMinutes} break minutes</p>}
              </div>;
            })}
            {selectedEmployee && <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs text-[var(--text-secondary)]">Selected: {selectedEmployee.fullName}</div>
              <label className={smallLabel}>Clock-out break minutes<input type="number" min={0} max={240} value={timeBreakInput} onChange={(event) => setTimeBreakInput(Math.max(0, Math.min(240, Math.floor(Number(event.target.value) || 0))))} className={fieldClass} /></label>
              <div className="flex gap-2"><button type="button" onClick={() => onRecordEmployeeAbsence({ employeeId: selectedEmployee.id, paid: absencePaid, reasonReference: absenceReference })} disabled={absenceReference.trim().length < 3} className="min-h-9 border border-[#735D24]/60 px-3 text-[10px] text-[#E8C875]">Record {absencePaid ? 'Paid' : 'Unpaid'} Absence</button><label className="flex items-center gap-2 text-[10px] text-[var(--text-secondary)]"><input type="checkbox" checked={absencePaid} onChange={(event) => setAbsencePaid(event.target.checked)} />Paid absence</label></div>
              <input value={absenceReference} onChange={(event) => setAbsenceReference(event.target.value)} className={fieldClass} placeholder="Absence reason / evidence reference" />
              <input value={terminationReference} onChange={(event) => setTerminationReference(event.target.value)} className={fieldClass} placeholder="Termination decision reference" />
              {selectedEmployeeHasEarlyPkwt && (
                <label className="flex items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={settlePkwtIndemnity}
                    onChange={(event) => setSettlePkwtIndemnity(event.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Settle statutory PKWT remaining-term indemnity on termination
                </label>
              )}
              <button type="button" disabled={terminationReference.trim().length < 3} onClick={() => onTerminateEmployee(selectedEmployee.id, terminationReference, selectedEmployeeHasEarlyPkwt ? settlePkwtIndemnity : false)} className="min-h-9 border border-[#FFFFFF]/45 bg-[#1C1C1E] px-3 text-[10px] font-medium text-[#FFFFFF] hover:border-[#FFFFFF]/70 disabled:opacity-40">Confirm Employee Termination</button>
            </div>}
          </div>

          <div className="space-y-3 bv-panel border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">Monthly Payroll & Settlements</h3>
            <p className="text-[10px] text-[var(--text-muted)]">Closed months are calculated once. Gross wages, employee deductions, net wages and employer BPJS are recorded separately in the accounting journal.</p>
            <div className="border border-[var(--border-subtle)] p-3 text-xs space-y-2">
              <label className={smallLabel}>
                Payroll period
                <select
                  value={activePayrollPeriod}
                  onChange={(event) => setSelectedPayrollPeriod(event.target.value)}
                  className={fieldClass}
                >
                  {availablePayrollPeriods.map((period) => (
                    <option key={period} value={period}>
                      {period}{period === closedPayrollPeriod ? ' · Closed Month' : ' · Archived Period'}
                    </option>
                  ))}
                </select>
              </label>
              <div className="text-[10px] text-[var(--text-muted)]">Current simulation month: {currentPayrollPeriod}</div>
            </div>
            {!payrollPolicy?.fullPayrollEnabled
              ? <button type="button" disabled={!payrollPolicy} onClick={() => onEnableFullPayroll(activeBusinessId)} className="min-h-10 w-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[#E8C875] disabled:opacity-40">Validate & Enable Full Payroll</button>
              : <button type="button" disabled={Boolean(currentPayrollRun)} onClick={() => onRunMonthlyPayroll(activeBusinessId, activePayrollPeriod)} className="min-h-10 w-full border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-4 text-xs font-semibold text-[var(--accent-champagne)] disabled:opacity-40">{currentPayrollRun ? 'Payroll Already Accrued' : 'Run & Accrue ' + activePayrollPeriod}</button>}
            {currentPayrollRun && <div className="space-y-2 border border-[var(--border-subtle)] p-3">
              <div className="text-xs font-semibold text-[var(--text-primary)]">Payroll {currentPayrollRun.periodKey}</div>
              <div className="grid grid-cols-2 gap-2 text-[10px]"><span className="text-[var(--text-muted)]">Gross wages</span><span className="text-right text-[var(--text-primary)]">{formatIdr(currentPayrollRun.grossWages)}</span><span className="text-[var(--text-muted)]">PPh 21 withheld</span><span className="text-right text-[var(--text-primary)]">{formatIdr(currentPayrollRun.pph21Withheld)}</span><span className="text-[var(--text-muted)]">Employee BPJS</span><span className="text-right text-[var(--text-primary)]">{formatIdr(currentPayrollRun.employeeBpjsContributions)}</span><span className="text-[var(--text-muted)]">Employer BPJS</span><span className="text-right text-[var(--text-primary)]">{formatIdr(currentPayrollRun.employerBpjsContributions)}</span><span className="text-[var(--text-muted)]">Net payable</span><span className="text-right font-semibold text-[var(--accent-champagne)]">{formatIdr(currentPayrollRun.netPayable)}</span></div>
              <div className="grid gap-2 sm:grid-cols-3">
                <button type="button" disabled={Boolean(currentPayrollRun.netPaidAt)} onClick={() => onSettleMonthlyPayroll({ businessId: activeBusinessId, periodKey: currentPayrollRun.periodKey, kind: 'net_pay' })} className="min-h-9 border border-[#D4AF37]/40 px-2 text-[10px] text-[#E8C875] disabled:opacity-40">Pay Employees</button>
                <button type="button" disabled={Boolean(currentPayrollRun.pph21RemittedAt) || !gt(currentPayrollRun.pph21Withheld, ZERO)} onClick={() => onSettleMonthlyPayroll({ businessId: activeBusinessId, periodKey: currentPayrollRun.periodKey, kind: 'pph21' })} className="min-h-9 border border-[#735D24]/60 px-2 text-[10px] text-[#E8C875] disabled:opacity-40">Remit PPh 21</button>
                <button type="button" disabled={Boolean(currentPayrollRun.bpjsRemittedAt)} onClick={() => onSettleMonthlyPayroll({ businessId: activeBusinessId, periodKey: currentPayrollRun.periodKey, kind: 'bpjs' })} className="min-h-9 border border-[#3F3F46] bg-[#1C1C1E] px-2 text-[10px] text-[#FFFFFF] disabled:opacity-40">Remit BPJS</button>
              </div>
            </div>}
            <div className="text-[10px] text-[var(--text-muted)]">Accrued liabilities are separately tracked: net wages {formatMoney(legalCompliance?.monthlyNetPayable ?? ZERO, state.settings)}, PPh 21 {formatMoney(legalCompliance?.pph21Payable ?? ZERO, state.settings)}, BPJS {formatMoney(legalCompliance?.bpjsPayable ?? ZERO, state.settings)}.</div>
          </div>
        </section>}
      </div>}

      {section === 'performance' && (
        <PerformanceDevelopmentSection state={state} intel={intel} businessId={activeBusinessId} roleId={role?.roleId ?? ''} handlers={enterpriseHandlers} />
      )}

      {section === 'wellbeing' && (
        <WellbeingRelationsSection state={state} intel={intel} businessId={activeBusinessId} handlers={enterpriseHandlers} />
      )}

      {section === 'intelligence' && (
        <IntelligenceStrategySection state={state} intel={intel} handlers={enterpriseHandlers} />
      )}

      {section === 'leave' && <div className="space-y-2.5">
        <div className="grid gap-2.5 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Leave & Absence Request</h2>
            <p className="text-[10px] text-[var(--text-muted)]">Leave is governed by UU 27/2026 and reduces availability only during approved dates.</p>
            <div className="grid grid-cols-2 gap-2">{businessPicker}{rolePicker}</div>
            <label className={smallLabel}>Leave Category (11 Statutory & Policy Types)
              <select value={leaveType} onChange={(event) => {
                const nextType = event.target.value as WorkforceLeaveType;
                setLeaveType(nextType);
                setLeaveDays(WORKFORCE_LEAVE_CATALOG[nextType].defaultDays);
              }} className={fieldClass}>
                {LEAVE_TYPES.map((item) => <option key={item.id} value={item.id}>{item.label}{item.protected ? ' · Protected' : ''}</option>)}
              </select>
            </label>
            <div className="rounded-md border border-white/[0.07] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[10px] text-[var(--text-secondary)]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">{selectedLeaveMeta.statutoryRef}</span>
                <span className={selectedLeaveMeta.protectionLevel === 'protected_statutory' ? 'text-[#D4AF37]' : 'text-[var(--text-muted)]'}>
                  {selectedLeaveMeta.protectionLevel === 'protected_statutory' ? 'Protected Statutory' : 'Optional / Policy'}
                </span>
              </div>
              <div className="mt-0.5">{selectedLeaveMeta.maxDaysLabel} · {selectedLeaveMeta.payRuleLabel}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className={smallLabel}>Employees<input type="text" inputMode="text" value={leaveCount} onChange={(event) => setLeaveCount(event.target.value)} placeholder="1 / 1e24" className={fieldClass} /></label>
              <label className={smallLabel}>Days<input type="number" min={1} max={365} value={leaveDays} onChange={(event) => setLeaveDays(Math.max(1, Math.min(365, Math.floor(Number(event.target.value) || 1))))} className={fieldClass} /></label>
              <label className={smallLabel}>Starts In<select value={leaveOffset} onChange={(event) => setLeaveOffset(Number(event.target.value))} className={fieldClass}><option value={0}>Today</option><option value={1}>Tomorrow</option><option value={2}>+2d</option><option value={7}>+7d</option><option value={30}>+30d</option></select></label>
              {leaveType === 'sick' && (
                <label className={'col-span-3 ' + smallLabel}>Continuous Sick Month ({getSickLeavePayFactorPct(leaveSickMonths)}% statutory pay)
                  <input type="number" min={1} max={36} value={leaveSickMonths} onChange={(event) => setLeaveSickMonths(Math.max(1, Math.min(36, Math.floor(Number(event.target.value) || 1))))} className={fieldClass} />
                </label>
              )}
              <label className={'col-span-3 ' + smallLabel}>Evidence / Note Ref {selectedLeaveMeta.requiresEvidence ? '(recommended)' : '(optional)'}
                <input type="text" value={leaveEvidenceRef} onChange={(event) => setLeaveEvidenceRef(event.target.value)} placeholder="Medical certificate / contract ID" className={fieldClass} />
              </label>
            </div>
            <button type="button" disabled={!role || !gt(requestedLeaveCount, ZERO) || !gte(role.assigned, requestedLeaveCount)} onClick={() => role && onCreateLeaveRequest({
              businessId: activeBusinessId,
              roleId: role.roleId,
              type: leaveType,
              employeeCount: requestedLeaveCount,
              startOffsetDays: leaveOffset,
              durationDays: leaveDays,
              ...(leaveType === 'sick' ? { continuousSickMonths: leaveSickMonths } : {}),
              ...(leaveEvidenceRef.trim() ? { evidenceReference: leaveEvidenceRef.trim() } : {}),
            })} className="min-h-8 w-full rounded-md border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3 text-[11px] font-semibold text-[var(--accent-champagne)] hover:bg-[#D4AF37]/20 disabled:opacity-40 cursor-pointer">Submit Leave Request</button>
            {role && leaveType === 'annual' && <p className="text-[9.5px] text-[var(--text-muted)]">Eligible (12m+): {formatCount(eligibleAnnualLeave, state.settings)} · Used: {formatCount(getWorkforceAnnualLeaveUsage(state, activeBusinessId, role.roleId, currentDay), state.settings)} employee-days.</p>}
            {role && leaveType === 'long_service' && <p className="text-[9.5px] text-[var(--text-muted)]">Eligible (5y+): {formatCount(eligibleLongServiceLeave, state.settings)}. Replaces annual leave for the same 365-day cycle.</p>}
          </section>
          <section className="space-y-2 bv-panel rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="flex items-center justify-between gap-2"><h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--text-primary)]">Leave Register & Approvals</h2><span className="text-[10px] text-[#E8C875]">{pendingLeave.length} pending</span></div>
            <div className="max-h-[340px] overflow-y-auto space-y-1.5 pr-1">
              {leaveRequests.length === 0 && <p className="py-3 text-[11px] text-[var(--text-muted)]">No leave records yet.</p>}
              {leaveRequests.slice().reverse().map((item) => {
                const isProtected = item.protectionLevel === 'protected_statutory' || isProtectedStatutoryLeave(item.type);
                const payPct = item.payFactorPct ?? (item.type === 'unpaid' ? 0 : item.type === 'sick' ? getSickLeavePayFactorPct(item.continuousSickMonths ?? 1) : 100);
                return <div key={item.id} className="rounded-md border border-white/[0.07] p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-medium text-[var(--text-primary)]">{roleName(item.businessId, item.roleId)} · {WORKFORCE_LEAVE_CATALOG[item.type]?.label ?? item.type.replace(/_/g, ' ')}</div>
                      <div className="text-[9.5px] text-[var(--text-muted)]">{economy.businesses[item.businessId]?.def.name ?? item.businessId} · {formatCount(item.employeeCount, state.settings)} emp · {payPct}% pay</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className={'block text-[9px] uppercase ' + (item.status === 'approved' ? 'text-[#D4AF37]' : item.status === 'pending' ? 'text-[#E8C875]' : 'text-[#A1A1AA]')}>{item.status}</span>
                      <span className={'block text-[9px] ' + (isProtected ? 'text-[#D4AF37]/85' : 'text-[var(--text-muted)]')}>{isProtected ? 'Protected' : 'Optional'}</span>
                    </div>
                  </div>
                  <div className="mt-1 text-[9.5px] text-[var(--text-muted)]">Day {item.startDay + 1} · {item.durationDays}d{item.continuousSickMonths ? ' · Sick M' + item.continuousSickMonths : ''}{item.evidenceReference ? ' · Ref: ' + item.evidenceReference : ''}</div>
                  {item.status === 'pending' && <div className="mt-2 flex gap-1.5"><button type="button" onClick={() => onReviewLeaveRequest(item.id, 'approved')} className="inline-flex min-h-7 items-center gap-1 rounded border border-[#D4AF37]/40 px-2.5 text-[10px] text-[#E8C875] hover:bg-[#D4AF37]/10 cursor-pointer"><Check className="h-3 w-3" />Approve</button><button type="button" onClick={() => onReviewLeaveRequest(item.id, 'rejected')} className="inline-flex min-h-7 items-center gap-1 rounded border border-[#3F3F46] bg-[#1C1C1E] px-2.5 text-[10px] text-[#FFFFFF] hover:border-[#FFFFFF]/40 cursor-pointer"><X className="h-3 w-3" />Reject</button></div>}
                </div>;
              })}
            </div>
          </section>
        </div>
        <StatutoryLeaveReferencePanel />
      </div>}
    </>}
  </div>;
}
