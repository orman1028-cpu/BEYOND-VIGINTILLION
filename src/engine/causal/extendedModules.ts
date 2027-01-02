import type { BigNum } from '../bigNum';
import {
  activateEssentialServices,
  adjustBusinessWorkforce,
  borrowFromFacility,
  buyExpansion,
  buyInvestment,
  buyUpgrade,
  cancelPlayerMarketOrder,
  clearMarketComplianceCase,
  createInternationalSubsidiary,
  createInternationalTradeInvoice,
  createWorkforceLeaveRequest,
  createWorkforceOvertimeOrder,
  createWorkforceRequisition,
  fillWorkforceRequisition,
  fundGovernmentBudget,
  launchCapitalMarketIpo,
  orderResearchMaterials,
  recordWorkforceAttendance,
  recordWorkforceRestBreak,
  rehabilitateEssentialFacility,
  repayToFacility,
  resignAndBuyFirstRestaurant,
  reviewWorkforceLeaveRequest,
  sellInvestment,
  setMarketingTier,
  setProcurementTier,
  setStaffingLevel,
  setWorkforceBusinessSchedule,
  setWorkforceWageContract,
  settleInternationalTradeInvoice,
  settleWorkforceOvertimePayroll,
  submitMarketOrder,
  verifyWorkforceEmploymentTenure,
  type ActionResult,
  type CreateWorkforceLeaveRequestInput,
  type IssueInternationalInvoiceActionInput,
  type SettleInternationalInvoiceActionInput,
} from '../gameEngine';
import { redeemAllFounderGifts, redeemFounderGift } from '../founderGifts';
import {
  bulkSetParallelStreamStatus,
  createParallelRevenueStream,
  pruneClosedParallelStreams,
  setParallelRevenueStreamStatus,
} from '../parallelOperations';
import { certifyStrategyAudit } from '../gameEngine';
import {
  advanceWorkforceCandidate,
  conductWorkforcePerformanceReview,
  fileWorkforceGrievance,
  investWorkforceTraining,
  negotiateWorkforceUnion,
  promoteWorkforceRoleGrade,
  recordWorkforceIncident,
  resolveWorkforceGrievance,
  resolveWorkforceIncident,
  setWorkforceBenefitsTier,
  setWorkforceBonusPoolPct,
  setWorkforceRecruitmentStrategy,
  setWorkforceSalaryBand,
  sourceWorkforceCandidates,
  toggleWorkforceStrategy,
  transferWorkforceEmployees,
  updateWorkforceCompanyPolicy,
} from '../workforceEnterprise';
import type {
  WorkforceOvertimeOrderInput,
  WorkforceRestBreakInput,
  WorkforceWageContractInput,
} from '../workforceLegal';
import {
  backfillWorkforceAttendance,
  bulkClockInWorkforceEmployees,
  bulkClockOutWorkforceEmployees,
  clockInWorkforceEmployee,
  clockOutWorkforceEmployee,
  configureWorkforcePayrollPolicy,
  createWorkforceEmployee,
  enableFullWorkforcePayroll,
  recordWorkforceEmployeeAbsence,
  runWorkforceMonthlyPayroll,
  setWorkforcePayrollWageTemplate,
  settleWorkforceMonthlyPayroll,
  terminateWorkforceEmployee,
  type CreateWorkforceEmployeeInput,
  type WorkforceAbsenceInput,
  type WorkforcePayrollPolicyInput,
  type WorkforcePayrollSettlementInput,
  type WorkforcePayrollWageTemplateInput,
} from '../workforcePayroll';
import type { JurisdictionId } from '../regulatory/types';
import type {
  DebtFacilityId,
  EssentialServiceId,
  GameState,
  InvestmentId,
  MarketExchangeId,
  MarketOrderType,
  MarketSide,
  MarketingTier,
  ParallelRevenueModel,
  ParallelRevenueStreamStatus,
  ProcurementTier,
  ResearchMaterialId,
  StaffingLevel,
  StrategyAuditId,
  WorkforceAttendanceStatus,
  WorkforceBusinessSchedule,
  WorkforceLeaveStatus,
} from '../types';
import {
  CANONICAL_LOCATIONS,
  capitalizeFixedAssetWithSettlement,
  commitInventoryReservation,
  consumeInventoryStock,
  createInitialUniversalInventoryState,
  dispatchInventoryShipment,
  disposeQuarantinedLot,
  executeProductionTransform,
  procureInventoryStockWithSettlement,
  receiveAuthorizedStock,
  receiveInventoryShipment,
  registerFixedAsset,
  releaseInventoryReservation,
  reserveInventoryStock,
  transferInventoryStock,
  verifyPhysicalConservation,
  type InventoryActionOutcome,
  type InventoryFundingSource,
  type InventoryOriginType,
  type InventoryOwnerType,
  type ProductionRecipeInput,
  type UnitOfMeasure,
} from '../inventory';
import {
  allocateFinancialReserve,
  createInitialReserveManagementState,
  establishPhysicalReserve,
  releaseFinancialReserve,
  releasePhysicalReserve,
  replenishReserveFromPolicy,
  syncEnergyReserveProfile,
  upsertReservePolicy,
  type QualifyingReleaseCondition,
  type ReserveAuthorizationLevel,
  type ReserveOriginSource,
  type ReservePolicy,
} from '../reserve';
import {
  acquireAssetEmpireOffering,
  appraiseAssetEmpireDeed,
  cancelAssetMarketplaceListing,
  createAssetMarketplaceListing,
  disposeAssetEmpireDeed,
  maintainAssetEmpireDeed,
  reconcileLegacyAssetToDeed,
  registerAssetEmpireContract,
  registerAssetTitleInterest,
  terminateAssetEmpireContract,
} from '../../assetEmpire/engine';
import type { AssetContractKind, AssetOwnershipInterestKind } from '../../assetEmpire/types';
import { reconcilePersonalFinance } from '../finance/core';
import { getJournalIntegrity } from '../regulatory/accounting';
import { CAUSAL_CORE_VERSION, causalRegistry, type CausalRegistry } from './causalRegistry';
import './builtinModules';
import { CAUSAL_DEPENDENCY_EDGES, CAUSAL_DEPENDENCY_NODES } from './dependencyGraph';
import type { CausalActionDefinition, CausalDomain, CausalModuleManifest } from './types';

function validateAssetEmpirePostconditions(after: import('../types').GameState): { ok: boolean; reason?: string } {
  const persCheck = reconcilePersonalFinance(after.personalFinance);
  if (!persCheck.ok) {
    const issue =
      persCheck.invalidTransactions[0] ??
      persCheck.unbalancedJournals[0] ??
      persCheck.missingJournalTransactions[0] ??
      persCheck.orphanJournals[0] ??
      persCheck.duplicateIdempotencyKeys[0] ??
      (persCheck.negativePersonalBalance
        ? 'Negative personal balance detected.'
        : persCheck.balanceProjectionMismatch
          ? 'Personal balance projection mismatch.'
          : 'Personal ledger reconciliation failed.');
    return { ok: false, reason: issue };
  }
  const corpCheck = getJournalIntegrity(after.corporateRegistry);
  if (corpCheck.invalidEntries.length > 0) {
    return { ok: false, reason: `Imbalanced corporate journal entry: ${corpCheck.invalidEntries[0]}` };
  }
  return { ok: true };
}

type Payload = Record<string, unknown>;

function wrapEngineAction(params: {
  actionId: string;
  domain: CausalDomain;
  label: string;
  description: string;
  mutatesFinances: boolean;
  requiresCompliance?: boolean;
  dependencyNodeId?: string;
  okCode: string;
  failCode: string;
  defaultOkMessage: string;
  defaultFailMessage: string;
  run: (state: GameState, payload: Payload) => ActionResult;
}): CausalActionDefinition<Payload, GameState> {
  return {
    actionId: params.actionId,
    domain: params.domain,
    label: params.label,
    description: params.description,
    dependencyNodeId: params.dependencyNodeId,
    requiresCompliance: params.requiresCompliance ?? false,
    mutatesFinances: params.mutatesFinances,
    evaluatePreconditions: () => ({
      checks: [],
      failureCode: params.failCode,
    }),
    execute: ({ state, payload }) => {
      const res = params.run(state, payload);
      return {
        ok: res.ok,
        nextState: res.ok ? res.state : state,
        code: res.ok ? params.okCode : params.failCode,
        message: res.message ?? (res.ok ? params.defaultOkMessage : params.defaultFailMessage),
      };
    },
    uiReadiness: {
      title: params.label,
      category: params.domain,
    },
  };
}

function wrapInventoryAction(params: {
  actionId: string;
  label: string;
  description: string;
  dependencyNodeId?: string;
  run: (
    inv: NonNullable<GameState['universalInventory']>,
    payload: Payload,
    meta: { actorId: string; correlationId: string; idempotencyKey: string; timestamp: number }
  ) => InventoryActionOutcome<unknown>;
}): CausalActionDefinition<Payload, GameState> {
  return {
    actionId: params.actionId,
    domain: 'supply_chain',
    label: params.label,
    description: params.description,
    dependencyNodeId: params.dependencyNodeId ?? 'inventory.universal_ledger',
    requiresCompliance: false,
    mutatesFinances: false,
    mutatesInventory: true,
    evaluatePreconditions: () => ({
      checks: [],
    }),
    execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
      const inv = state.universalInventory ?? createInitialUniversalInventoryState(timestamp);
      const correlationId = String(payload.correlationId ?? `corr-${idempotencyKey}`);
      const outcome = params.run(inv, payload, {
        actorId: actor.id,
        correlationId,
        idempotencyKey,
        timestamp,
      });
      if (!outcome.ok) {
        return {
          ok: false,
          nextState: state,
          code: outcome.code,
          message: outcome.message,
        };
      }
      return {
        ok: true,
        nextState: {
          ...state,
          universalInventory: outcome.state,
        },
        result: outcome.data,
        code: outcome.code,
        message: outcome.message,
      };
    },
    validatePostconditions: (_before, after) => {
      if (!after.universalInventory) return { ok: true };
      const check = verifyPhysicalConservation(after.universalInventory);
      return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
    },
    uiReadiness: {
      title: params.label,
      category: 'supply_chain',
    },
  };
}

const UNIVERSAL_INVENTORY_NODE_IDS = new Set([
  'inventory.universal_ledger',
  'construction.materials_and_sites',
  'household.consumption_and_welfare',
  'government.strategic_reserves',
]);

export const EXTENDED_CAUSAL_MANIFESTS: readonly CausalModuleManifest<GameState>[] = [
  {
    moduleId: 'bv.workforce_hr',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'workforce',
    label: 'Workforce HR, Legal & Payroll Operations',
    description: 'Declarative causal actions covering hiring, schedules, attendance, contracts, overtime, payroll, training, safety, grievances, and union relations.',
    requiresModules: ['bv.business_workforce'],
    actions: [
      wrapEngineAction({
        actionId: 'adjust_business_workforce',
        domain: 'workforce',
        label: 'Adjust Business Workforce',
        description: 'Recruit or lay off role headcount for a business unit.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'WORKFORCE_ADJUSTED',
        failCode: 'WORKFORCE_ADJUST_FAILED',
        defaultOkMessage: 'Workforce headcount updated.',
        defaultFailMessage: 'Could not adjust workforce headcount.',
        run: (s, p) => adjustBusinessWorkforce(s, String(p.businessId ?? ''), String(p.roleId ?? ''), Number(p.delta ?? 0)),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_schedule',
        domain: 'workforce',
        label: 'Set Business Work Schedule',
        description: 'Configure shift pattern and operating schedule for a business unit.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'WORKFORCE_SCHEDULE_UPDATED',
        failCode: 'WORKFORCE_SCHEDULE_FAILED',
        defaultOkMessage: 'Work schedule updated.',
        defaultFailMessage: 'Could not update work schedule.',
        run: (s, p) => setWorkforceBusinessSchedule(s, String(p.businessId ?? ''), p.schedule as WorkforceBusinessSchedule),
      }),
      wrapEngineAction({
        actionId: 'create_workforce_requisition',
        domain: 'workforce',
        label: 'Open Workforce Requisition',
        description: 'Open a hiring requisition for an active business role.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'WORKFORCE_REQUISITION_OPENED',
        failCode: 'WORKFORCE_REQUISITION_FAILED',
        defaultOkMessage: 'Workforce requisition opened.',
        defaultFailMessage: 'Could not open requisition.',
        run: (s, p) =>
          createWorkforceRequisition(
            s,
            String(p.businessId ?? ''),
            String(p.roleId ?? ''),
            p.headcount as BigNum,
            (p.priority as 'normal' | 'high' | 'critical') ?? 'normal'
          ),
      }),
      wrapEngineAction({
        actionId: 'fill_workforce_requisition',
        domain: 'workforce',
        label: 'Fill Workforce Requisition',
        description: 'Fill open headcount on a workforce requisition.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'WORKFORCE_REQUISITION_FILLED',
        failCode: 'WORKFORCE_FILL_FAILED',
        defaultOkMessage: 'Requisition filled.',
        defaultFailMessage: 'Could not fill requisition.',
        run: (s, p) => fillWorkforceRequisition(s, String(p.requisitionId ?? ''), p.headcount as BigNum),
      }),
      wrapEngineAction({
        actionId: 'create_workforce_leave_request',
        domain: 'workforce',
        label: 'Submit Employee Leave Request',
        description: 'Create a formal leave request record.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'LEAVE_REQUEST_SUBMITTED',
        failCode: 'LEAVE_REQUEST_FAILED',
        defaultOkMessage: 'Leave request submitted.',
        defaultFailMessage: 'Could not submit leave request.',
        run: (s, p) => createWorkforceLeaveRequest(s, p.input as CreateWorkforceLeaveRequestInput),
      }),
      wrapEngineAction({
        actionId: 'review_workforce_leave_request',
        domain: 'workforce',
        label: 'Review Employee Leave Request',
        description: 'Approve or reject a pending employee leave request.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'LEAVE_REQUEST_REVIEWED',
        failCode: 'LEAVE_REVIEW_FAILED',
        defaultOkMessage: 'Leave request reviewed.',
        defaultFailMessage: 'Could not review leave request.',
        run: (s, p) =>
          reviewWorkforceLeaveRequest(
            s,
            String(p.requestId ?? ''),
            p.decision as Extract<WorkforceLeaveStatus, 'approved' | 'rejected'>
          ),
      }),
      wrapEngineAction({
        actionId: 'record_workforce_attendance',
        domain: 'workforce',
        label: 'Record Employee Attendance',
        description: 'Record role-level attendance status.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'ATTENDANCE_RECORDED',
        failCode: 'ATTENDANCE_FAILED',
        defaultOkMessage: 'Attendance recorded.',
        defaultFailMessage: 'Could not record attendance.',
        run: (s, p) =>
          recordWorkforceAttendance(
            s,
            String(p.businessId ?? ''),
            String(p.roleId ?? ''),
            p.headcount as BigNum,
            p.status as WorkforceAttendanceStatus
          ),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_wage_contract',
        domain: 'workforce',
        label: 'Configure Statutory Wage Contract',
        description: 'Set statutory wage basis for a business role.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'WAGE_CONTRACT_UPDATED',
        failCode: 'WAGE_CONTRACT_FAILED',
        defaultOkMessage: 'Wage contract updated.',
        defaultFailMessage: 'Could not update wage contract.',
        run: (s, p) => setWorkforceWageContract(s, p.input as WorkforceWageContractInput),
      }),
      wrapEngineAction({
        actionId: 'create_workforce_overtime_order',
        domain: 'workforce',
        label: 'Approve Overtime Order',
        description: 'Approve and accrue statutory employee overtime.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        okCode: 'OVERTIME_ORDER_APPROVED',
        failCode: 'OVERTIME_ORDER_FAILED',
        defaultOkMessage: 'Overtime order approved.',
        defaultFailMessage: 'Could not approve overtime order.',
        run: (s, p) => createWorkforceOvertimeOrder(s, p.input as WorkforceOvertimeOrderInput),
      }),
      wrapEngineAction({
        actionId: 'record_workforce_rest_break',
        domain: 'workforce',
        label: 'Record Statutory Rest Break',
        description: 'Record compliance rest break for workforce.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'REST_BREAK_RECORDED',
        failCode: 'REST_BREAK_FAILED',
        defaultOkMessage: 'Rest break recorded.',
        defaultFailMessage: 'Could not record rest break.',
        run: (s, p) => recordWorkforceRestBreak(s, p.input as WorkforceRestBreakInput),
      }),
      wrapEngineAction({
        actionId: 'verify_workforce_tenure',
        domain: 'workforce',
        label: 'Verify Employee Tenure',
        description: 'Record verified employment tenure with evidence reference.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'TENURE_VERIFIED',
        failCode: 'TENURE_VERIFY_FAILED',
        defaultOkMessage: 'Employment tenure verified.',
        defaultFailMessage: 'Could not verify employment tenure.',
        run: (s, p) =>
          verifyWorkforceEmploymentTenure(
            s,
            String(p.businessId ?? ''),
            String(p.roleId ?? ''),
            p.headcount as BigNum,
            Number(p.startDay ?? 1),
            String(p.evidenceReference ?? '')
          ),
      }),
      wrapEngineAction({
        actionId: 'settle_workforce_overtime_payroll',
        domain: 'workforce',
        label: 'Settle Overtime Payroll',
        description: 'Settle accrued overtime payroll liability from corporate cash.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'OVERTIME_PAYROLL_SETTLED',
        failCode: 'OVERTIME_SETTLE_FAILED',
        defaultOkMessage: 'Overtime payroll settled.',
        defaultFailMessage: 'Could not settle overtime payroll.',
        run: (s) => settleWorkforceOvertimePayroll(s),
      }),
      wrapEngineAction({
        actionId: 'configure_payroll_policy',
        domain: 'workforce',
        label: 'Configure Payroll Policy',
        description: 'Configure worksite payroll cycle and statutory policy.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'PAYROLL_POLICY_CONFIGURED',
        failCode: 'PAYROLL_POLICY_FAILED',
        defaultOkMessage: 'Payroll policy configured.',
        defaultFailMessage: 'Could not configure payroll policy.',
        run: (s, p) => configureWorkforcePayrollPolicy(s, p.input as WorkforcePayrollPolicyInput),
      }),
      wrapEngineAction({
        actionId: 'set_payroll_wage_template',
        domain: 'workforce',
        label: 'Set Payroll Wage Template',
        description: 'Define role wage template for payroll runs.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'PAYROLL_TEMPLATE_UPDATED',
        failCode: 'PAYROLL_TEMPLATE_FAILED',
        defaultOkMessage: 'Payroll wage template updated.',
        defaultFailMessage: 'Could not update wage template.',
        run: (s, p) => setWorkforcePayrollWageTemplate(s, p.input as WorkforcePayrollWageTemplateInput),
      }),
      wrapEngineAction({
        actionId: 'create_workforce_employee',
        domain: 'workforce',
        label: 'Hire Signed Employee',
        description: 'Create employee profile with signed contract.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'EMPLOYEE_CREATED',
        failCode: 'EMPLOYEE_CREATE_FAILED',
        defaultOkMessage: 'Employee hired.',
        defaultFailMessage: 'Could not create employee.',
        run: (s, p) => createWorkforceEmployee(s, p.input as CreateWorkforceEmployeeInput),
      }),
      wrapEngineAction({
        actionId: 'terminate_workforce_employee',
        domain: 'workforce',
        label: 'Terminate Employee Contract',
        description: 'Terminate employee contract with optional early indemnity settlement.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        okCode: 'EMPLOYEE_TERMINATED',
        failCode: 'EMPLOYEE_TERMINATE_FAILED',
        defaultOkMessage: 'Employee contract terminated.',
        defaultFailMessage: 'Could not terminate employee.',
        run: (s, p) =>
          terminateWorkforceEmployee(s, String(p.employeeId ?? ''), String(p.reference ?? ''), {
            settleEarlyPkwtIndemnity: Boolean(p.settleEarlyPkwtIndemnity),
          }),
      }),
      wrapEngineAction({
        actionId: 'clock_in_workforce_employee',
        domain: 'workforce',
        label: 'Employee Clock-In',
        description: 'Record employee shift clock-in.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'EMPLOYEE_CLOCKED_IN',
        failCode: 'EMPLOYEE_CLOCK_IN_FAILED',
        defaultOkMessage: 'Employee clocked in.',
        defaultFailMessage: 'Could not clock in employee.',
        run: (s, p) => clockInWorkforceEmployee(s, String(p.employeeId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'clock_out_workforce_employee',
        domain: 'workforce',
        label: 'Employee Clock-Out',
        description: 'Record employee shift clock-out and break minutes.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        okCode: 'EMPLOYEE_CLOCKED_OUT',
        failCode: 'EMPLOYEE_CLOCK_OUT_FAILED',
        defaultOkMessage: 'Employee clocked out.',
        defaultFailMessage: 'Could not clock out employee.',
        run: (s, p) => clockOutWorkforceEmployee(s, String(p.employeeId ?? ''), Number(p.breakMinutes ?? 0)),
      }),
      wrapEngineAction({
        actionId: 'bulk_clock_in_employees',
        domain: 'workforce',
        label: 'Bulk Clock-In Employees',
        description: 'Clock in all active employees for a worksite.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'EMPLOYEES_BULK_CLOCKED_IN',
        failCode: 'BULK_CLOCK_IN_FAILED',
        defaultOkMessage: 'Worksite employees clocked in.',
        defaultFailMessage: 'Could not clock in worksite employees.',
        run: (s, p) => bulkClockInWorkforceEmployees(s, String(p.businessId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'bulk_clock_out_employees',
        domain: 'workforce',
        label: 'Bulk Clock-Out Employees',
        description: 'Clock out active employees for a worksite.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        okCode: 'EMPLOYEES_BULK_CLOCKED_OUT',
        failCode: 'BULK_CLOCK_OUT_FAILED',
        defaultOkMessage: 'Worksite employees clocked out.',
        defaultFailMessage: 'Could not clock out worksite employees.',
        run: (s, p) => bulkClockOutWorkforceEmployees(s, String(p.businessId ?? ''), Number(p.breakMinutes ?? 0)),
      }),
      wrapEngineAction({
        actionId: 'backfill_workforce_attendance',
        domain: 'workforce',
        label: 'Backfill Worksite Attendance',
        description: 'Synchronize historical attendance records.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'ATTENDANCE_BACKFILLED',
        failCode: 'ATTENDANCE_BACKFILL_FAILED',
        defaultOkMessage: 'Attendance synchronized.',
        defaultFailMessage: 'Could not synchronize attendance.',
        run: (s, p) => backfillWorkforceAttendance(s, String(p.businessId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'record_workforce_employee_absence',
        domain: 'workforce',
        label: 'Record Employee Absence',
        description: 'Log formal employee absence entry.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'ABSENCE_RECORDED',
        failCode: 'ABSENCE_RECORD_FAILED',
        defaultOkMessage: 'Employee absence recorded.',
        defaultFailMessage: 'Could not record absence.',
        run: (s, p) => recordWorkforceEmployeeAbsence(s, p.input as WorkforceAbsenceInput),
      }),
      wrapEngineAction({
        actionId: 'enable_full_workforce_payroll',
        domain: 'workforce',
        label: 'Enable Full Monthly Payroll',
        description: 'Validate compliance and enable monthly payroll for a worksite.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: false,
        okCode: 'FULL_PAYROLL_ENABLED',
        failCode: 'FULL_PAYROLL_ENABLE_FAILED',
        defaultOkMessage: 'Monthly payroll enabled.',
        defaultFailMessage: 'Could not enable monthly payroll.',
        run: (s, p) => enableFullWorkforcePayroll(s, String(p.businessId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'run_workforce_monthly_payroll',
        domain: 'workforce',
        label: 'Accrue Monthly Payroll',
        description: 'Run monthly payroll accrual for a worksite period.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'MONTHLY_PAYROLL_ACCRUED',
        failCode: 'MONTHLY_PAYROLL_FAILED',
        defaultOkMessage: 'Monthly payroll accrued.',
        defaultFailMessage: 'Could not accrue monthly payroll.',
        run: (s, p) => runWorkforceMonthlyPayroll(s, String(p.businessId ?? ''), String(p.periodKey ?? '')),
      }),
      wrapEngineAction({
        actionId: 'settle_workforce_monthly_payroll',
        domain: 'workforce',
        label: 'Settle Monthly Payroll',
        description: 'Settle accrued monthly payroll liabilities.',
        dependencyNodeId: 'workforce.hiring_and_payroll',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'MONTHLY_PAYROLL_SETTLED',
        failCode: 'MONTHLY_PAYROLL_SETTLE_FAILED',
        defaultOkMessage: 'Monthly payroll settled.',
        defaultFailMessage: 'Could not settle monthly payroll.',
        run: (s, p) => settleWorkforceMonthlyPayroll(s, p.input as WorkforcePayrollSettlementInput),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_recruitment_strategy',
        domain: 'workforce',
        label: 'Set Recruitment Strategy',
        description: 'Update enterprise recruitment channel strategy.',
        mutatesFinances: false,
        okCode: 'RECRUITMENT_STRATEGY_UPDATED',
        failCode: 'RECRUITMENT_STRATEGY_FAILED',
        defaultOkMessage: 'Recruitment strategy updated.',
        defaultFailMessage: 'Could not update recruitment strategy.',
        run: (s, p) => setWorkforceRecruitmentStrategy(s, p.strategy as Parameters<typeof setWorkforceRecruitmentStrategy>[1]),
      }),
      wrapEngineAction({
        actionId: 'source_workforce_candidates',
        domain: 'workforce',
        label: 'Source Talent Candidates',
        description: 'Source hiring pipeline candidates.',
        mutatesFinances: true,
        okCode: 'CANDIDATES_SOURCED',
        failCode: 'CANDIDATE_SOURCE_FAILED',
        defaultOkMessage: 'Candidates sourced.',
        defaultFailMessage: 'Could not source candidates.',
        run: (s, p) => sourceWorkforceCandidates(s, String(p.businessId ?? ''), String(p.roleId ?? ''), Number(p.count ?? 1)),
      }),
      wrapEngineAction({
        actionId: 'advance_workforce_candidate',
        domain: 'workforce',
        label: 'Advance Candidate Stage',
        description: 'Move candidate through screening, interview, offer, or hire.',
        mutatesFinances: true,
        okCode: 'CANDIDATE_ADVANCED',
        failCode: 'CANDIDATE_ADVANCE_FAILED',
        defaultOkMessage: 'Candidate stage updated.',
        defaultFailMessage: 'Could not advance candidate.',
        run: (s, p) =>
          advanceWorkforceCandidate(
            s,
            String(p.candidateId ?? ''),
            p.action as Parameters<typeof advanceWorkforceCandidate>[2],
            p.offerMult !== undefined ? Number(p.offerMult) : undefined
          ),
      }),
      wrapEngineAction({
        actionId: 'transfer_workforce_employees',
        domain: 'workforce',
        label: 'Transfer Employees',
        description: 'Transfer staff between owned business units.',
        mutatesFinances: true,
        okCode: 'EMPLOYEES_TRANSFERRED',
        failCode: 'EMPLOYEE_TRANSFER_FAILED',
        defaultOkMessage: 'Employees transferred.',
        defaultFailMessage: 'Could not transfer employees.',
        run: (s, p) =>
          transferWorkforceEmployees(
            s,
            String(p.fromBusinessId ?? ''),
            String(p.toBusinessId ?? ''),
            String(p.roleId ?? ''),
            p.count as BigNum,
            String(p.reason ?? '')
          ),
      }),
      wrapEngineAction({
        actionId: 'toggle_workforce_strategy',
        domain: 'workforce',
        label: 'Toggle Workforce Strategy',
        description: 'Activate or deactivate an enterprise workforce strategy.',
        mutatesFinances: true,
        okCode: 'WORKFORCE_STRATEGY_TOGGLED',
        failCode: 'WORKFORCE_STRATEGY_FAILED',
        defaultOkMessage: 'Workforce strategy updated.',
        defaultFailMessage: 'Could not toggle workforce strategy.',
        run: (s, p) => toggleWorkforceStrategy(s, p.strategyId as Parameters<typeof toggleWorkforceStrategy>[1]),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_benefits_tier',
        domain: 'workforce',
        label: 'Set Benefits Tier',
        description: 'Update employee benefits package tier.',
        mutatesFinances: true,
        okCode: 'BENEFITS_TIER_UPDATED',
        failCode: 'BENEFITS_TIER_FAILED',
        defaultOkMessage: 'Benefits tier updated.',
        defaultFailMessage: 'Could not update benefits tier.',
        run: (s, p) => setWorkforceBenefitsTier(s, p.tier as Parameters<typeof setWorkforceBenefitsTier>[1]),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_bonus_pool_pct',
        domain: 'workforce',
        label: 'Set Profit-Sharing Bonus Pool',
        description: 'Adjust workforce profit-sharing bonus percentage.',
        mutatesFinances: true,
        okCode: 'BONUS_POOL_UPDATED',
        failCode: 'BONUS_POOL_FAILED',
        defaultOkMessage: 'Bonus pool updated.',
        defaultFailMessage: 'Could not update bonus pool.',
        run: (s, p) => setWorkforceBonusPoolPct(s, Number(p.pct ?? 0)),
      }),
      wrapEngineAction({
        actionId: 'set_workforce_salary_band',
        domain: 'workforce',
        label: 'Set Role Salary Band',
        description: 'Adjust salary band multiplier for a role.',
        mutatesFinances: true,
        okCode: 'SALARY_BAND_UPDATED',
        failCode: 'SALARY_BAND_FAILED',
        defaultOkMessage: 'Salary band updated.',
        defaultFailMessage: 'Could not update salary band.',
        run: (s, p) => setWorkforceSalaryBand(s, String(p.roleId ?? ''), Number(p.mult ?? 1)),
      }),
      wrapEngineAction({
        actionId: 'invest_workforce_training',
        domain: 'workforce',
        label: 'Invest in Workforce Training',
        description: 'Fund training program for a business unit.',
        mutatesFinances: true,
        okCode: 'TRAINING_INVESTED',
        failCode: 'TRAINING_INVEST_FAILED',
        defaultOkMessage: 'Training investment completed.',
        defaultFailMessage: 'Could not invest in training.',
        run: (s, p) => investWorkforceTraining(s, p.programId as Parameters<typeof investWorkforceTraining>[1], String(p.businessId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'conduct_workforce_review',
        domain: 'workforce',
        label: 'Conduct Performance Review',
        description: 'Evaluate role performance for a business unit.',
        mutatesFinances: true,
        okCode: 'PERFORMANCE_REVIEW_DONE',
        failCode: 'PERFORMANCE_REVIEW_FAILED',
        defaultOkMessage: 'Performance review completed.',
        defaultFailMessage: 'Could not conduct performance review.',
        run: (s, p) => conductWorkforcePerformanceReview(s, String(p.businessId ?? ''), String(p.roleId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'promote_workforce_grade',
        domain: 'workforce',
        label: 'Promote Role Job Grade',
        description: 'Promote role grade inside a business unit.',
        mutatesFinances: true,
        okCode: 'ROLE_GRADE_PROMOTED',
        failCode: 'ROLE_PROMOTE_FAILED',
        defaultOkMessage: 'Role grade promoted.',
        defaultFailMessage: 'Could not promote role grade.',
        run: (s, p) => promoteWorkforceRoleGrade(s, String(p.businessId ?? ''), String(p.roleId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'record_workforce_incident',
        domain: 'workforce',
        label: 'Record Safety Incident',
        description: 'Log workplace safety incident.',
        mutatesFinances: false,
        okCode: 'INCIDENT_RECORDED',
        failCode: 'INCIDENT_RECORD_FAILED',
        defaultOkMessage: 'Safety incident logged.',
        defaultFailMessage: 'Could not log incident.',
        run: (s, p) =>
          recordWorkforceIncident(s, String(p.businessId ?? ''), p.severity as Parameters<typeof recordWorkforceIncident>[2], String(p.title ?? '')),
      }),
      wrapEngineAction({
        actionId: 'resolve_workforce_incident',
        domain: 'workforce',
        label: 'Resolve Safety Incident',
        description: 'Resolve logged workplace safety incident.',
        mutatesFinances: true,
        okCode: 'INCIDENT_RESOLVED',
        failCode: 'INCIDENT_RESOLVE_FAILED',
        defaultOkMessage: 'Safety incident resolved.',
        defaultFailMessage: 'Could not resolve incident.',
        run: (s, p) => resolveWorkforceIncident(s, String(p.incidentId ?? ''), String(p.resolution ?? '')),
      }),
      wrapEngineAction({
        actionId: 'file_workforce_grievance',
        domain: 'workforce',
        label: 'File Employee Grievance',
        description: 'Log formal employee grievance.',
        mutatesFinances: false,
        okCode: 'GRIEVANCE_FILED',
        failCode: 'GRIEVANCE_FILE_FAILED',
        defaultOkMessage: 'Grievance logged.',
        defaultFailMessage: 'Could not log grievance.',
        run: (s, p) =>
          fileWorkforceGrievance(s, String(p.businessId ?? ''), p.category as Parameters<typeof fileWorkforceGrievance>[2], String(p.summary ?? '')),
      }),
      wrapEngineAction({
        actionId: 'resolve_workforce_grievance',
        domain: 'workforce',
        label: 'Resolve Employee Grievance',
        description: 'Resolve open employee grievance.',
        mutatesFinances: true,
        okCode: 'GRIEVANCE_RESOLVED',
        failCode: 'GRIEVANCE_RESOLVE_FAILED',
        defaultOkMessage: 'Grievance resolved.',
        defaultFailMessage: 'Could not resolve grievance.',
        run: (s, p) => resolveWorkforceGrievance(s, String(p.grievanceId ?? ''), String(p.resolution ?? '')),
      }),
      wrapEngineAction({
        actionId: 'negotiate_workforce_union',
        domain: 'workforce',
        label: 'Negotiate Union Relations',
        description: 'Conduct labor union negotiation or action.',
        mutatesFinances: true,
        okCode: 'UNION_ACTION_COMPLETED',
        failCode: 'UNION_ACTION_FAILED',
        defaultOkMessage: 'Union relations updated.',
        defaultFailMessage: 'Could not update union relations.',
        run: (s, p) => negotiateWorkforceUnion(s, p.action as Parameters<typeof negotiateWorkforceUnion>[1], p.topic as string | undefined),
      }),
      wrapEngineAction({
        actionId: 'update_workforce_policy',
        domain: 'workforce',
        label: 'Update Workforce Governance Policy',
        description: 'Update corporate workforce governance policies.',
        mutatesFinances: false,
        okCode: 'WORKFORCE_POLICY_UPDATED',
        failCode: 'WORKFORCE_POLICY_FAILED',
        defaultOkMessage: 'Workforce policy updated.',
        defaultFailMessage: 'Could not update workforce policy.',
        run: (s, p) => updateWorkforceCompanyPolicy(s, (p.patch ?? {}) as Record<string, unknown>),
      }),
    ],
  },
  {
    moduleId: 'bv.capital_markets_ops',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'capital_markets',
    label: 'Treasury, Debt, Microstructure & International Trade',
    description: 'Orderbook trades, IPOs, compliance clearance, debt facilities, treasury holdings, and cross-border subsidiaries/invoices.',
    requiresModules: ['bv.capital_markets_corp'],
    actions: [
      wrapEngineAction({
        actionId: 'buy_investment',
        domain: 'capital_markets',
        label: 'Buy Treasury Investment',
        description: 'Purchase treasury instrument units from corporate cash.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'INVESTMENT_BOUGHT',
        failCode: 'INVESTMENT_BUY_FAILED',
        defaultOkMessage: 'Treasury investment purchased.',
        defaultFailMessage: 'Could not purchase investment.',
        run: (s, p) => buyInvestment(s, p.id as InvestmentId, Number(p.units ?? 1)),
      }),
      wrapEngineAction({
        actionId: 'sell_investment',
        domain: 'capital_markets',
        label: 'Sell Treasury Investment',
        description: 'Liquidate one lot or all holdings of a treasury instrument.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        okCode: 'INVESTMENT_SOLD',
        failCode: 'INVESTMENT_SELL_FAILED',
        defaultOkMessage: 'Investment sold.',
        defaultFailMessage: 'Could not sell investment.',
        run: (s, p) => sellInvestment(s, p.id as InvestmentId, Boolean(p.sellAll)),
      }),
      wrapEngineAction({
        actionId: 'submit_market_order',
        domain: 'capital_markets',
        label: 'Submit Market Order',
        description: 'Submit buy/sell order into the market microstructure orderbook.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'MARKET_ORDER_SUBMITTED',
        failCode: 'MARKET_ORDER_FAILED',
        defaultOkMessage: 'Market order submitted.',
        defaultFailMessage: 'Could not submit market order.',
        run: (s, p) =>
          submitMarketOrder(s, {
            listingId: String(p.listingId ?? ''),
            side: p.side as MarketSide,
            shares: Number(p.shares ?? 0),
            orderType: p.orderType as MarketOrderType,
            limitPrice: p.limitPrice as BigNum | undefined,
            timeInForce: p.orderType === 'market' ? 'IOC' : 'GTC',
          }),
      }),
      wrapEngineAction({
        actionId: 'cancel_market_order',
        domain: 'capital_markets',
        label: 'Cancel Market Order',
        description: 'Cancel an open player equity order.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        okCode: 'MARKET_ORDER_CANCELLED',
        failCode: 'MARKET_ORDER_CANCEL_FAILED',
        defaultOkMessage: 'Order cancelled.',
        defaultFailMessage: 'Could not cancel market order.',
        run: (s, p) => cancelPlayerMarketOrder(s, String(p.orderId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'clear_market_compliance_case',
        domain: 'capital_markets',
        label: 'Acknowledge Market Compliance Case',
        description: 'Acknowledge open compliance review and release settlement.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: false,
        okCode: 'MARKET_COMPLIANCE_CLEARED',
        failCode: 'MARKET_COMPLIANCE_FAILED',
        defaultOkMessage: 'Compliance acknowledgement recorded; eligible settlement is released into the T+1 queue.',
        defaultFailMessage: 'Compliance case is already closed or missing.',
        run: (s, p) => {
          const caseId = String(p.caseId ?? '');
          const isOpen = s.capitalMarkets.microstructure.complianceCases.some(
            (item) => item.id === caseId && item.status === 'open'
          );
          return {
            state: isOpen ? clearMarketComplianceCase(s, caseId) : s,
            ok: isOpen,
            message: 'Compliance acknowledgement recorded; eligible settlement is released into the T+1 queue.',
          };
        },
      }),
      wrapEngineAction({
        actionId: 'launch_capital_market_ipo',
        domain: 'capital_markets',
        label: 'Launch Company IPO',
        description: 'List an eligible company on a capital market exchange.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'IPO_LAUNCHED',
        failCode: 'IPO_FAILED',
        defaultOkMessage: 'IPO launched.',
        defaultFailMessage: 'Could not launch IPO.',
        run: (s, p) => launchCapitalMarketIpo(s, String(p.businessId ?? ''), p.exchangeId as MarketExchangeId),
      }),
      wrapEngineAction({
        actionId: 'borrow_from_facility',
        domain: 'capital_markets',
        label: 'Borrow from Credit Facility',
        description: 'Draw debt capital from an approved corporate facility.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'DEBT_BORROWED',
        failCode: 'DEBT_BORROW_FAILED',
        defaultOkMessage: 'Credit drawn.',
        defaultFailMessage: 'Could not draw credit.',
        run: (s, p) => borrowFromFacility(s, p.id as DebtFacilityId),
      }),
      wrapEngineAction({
        actionId: 'repay_to_facility',
        domain: 'capital_markets',
        label: 'Repay Credit Facility',
        description: 'Repay debt principal to a corporate credit facility.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        okCode: 'DEBT_REPAID',
        failCode: 'DEBT_REPAY_FAILED',
        defaultOkMessage: 'Debt repaid.',
        defaultFailMessage: 'Could not repay debt.',
        run: (s, p) => repayToFacility(s, p.id as DebtFacilityId, Boolean(p.repayAll)),
      }),
      wrapEngineAction({
        actionId: 'create_international_subsidiary',
        domain: 'capital_markets',
        label: 'Register International Subsidiary',
        description: 'Incorporate a foreign subsidiary in a target jurisdiction.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'SUBSIDIARY_CREATED',
        failCode: 'SUBSIDIARY_CREATE_FAILED',
        defaultOkMessage: 'Subsidiary registered.',
        defaultFailMessage: 'Could not register subsidiary.',
        run: (s, p) =>
          createInternationalSubsidiary(s, String(p.legalName ?? ''), p.jurisdictionId as JurisdictionId),
      }),
      wrapEngineAction({
        actionId: 'create_international_invoice',
        domain: 'capital_markets',
        label: 'Issue International Trade Invoice',
        description: 'Issue cross-border trade invoice.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'TRADE_INVOICE_ISSUED',
        failCode: 'TRADE_INVOICE_ISSUE_FAILED',
        defaultOkMessage: 'International invoice issued.',
        defaultFailMessage: 'Could not issue invoice.',
        run: (s, p) => createInternationalTradeInvoice(s, p.input as IssueInternationalInvoiceActionInput),
      }),
      wrapEngineAction({
        actionId: 'settle_international_invoice',
        domain: 'capital_markets',
        label: 'Settle International Trade Invoice',
        description: 'Settle cross-border trade invoice.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        mutatesFinances: true,
        requiresCompliance: true,
        okCode: 'TRADE_INVOICE_SETTLED',
        failCode: 'TRADE_INVOICE_SETTLE_FAILED',
        defaultOkMessage: 'International invoice settled.',
        defaultFailMessage: 'Could not settle invoice.',
        run: (s, p) => settleInternationalTradeInvoice(s, p.input as SettleInternationalInvoiceActionInput),
      }),
    ],
  },
  {
    moduleId: 'bv.progression_and_income',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'world_simulation',
    label: 'Upgrades, Expansions, Parallel Income & Civic Operations',
    description: 'Corporate upgrades, expansions, R&D materials, ops policy tiers, parallel revenue streams, founder gifts, essential services activation/funding/rehab, audits, and career transitions.',
    requiresModules: ['bv.world_foundation', 'bv.business_workforce'],
    actions: [
      wrapEngineAction({
        actionId: 'buy_upgrade',
        domain: 'business',
        label: 'Purchase Upgrade',
        description: 'Purchase an efficiency or revenue upgrade.',
        mutatesFinances: true,
        okCode: 'UPGRADE_PURCHASED',
        failCode: 'UPGRADE_FAILED',
        defaultOkMessage: 'Upgrade purchased.',
        defaultFailMessage: 'Could not purchase upgrade.',
        run: (s, p) => buyUpgrade(s, String(p.upgradeId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'buy_expansion',
        domain: 'business',
        label: 'Purchase Expansion',
        description: 'Execute a strategic expansion unlock.',
        mutatesFinances: true,
        okCode: 'EXPANSION_PURCHASED',
        failCode: 'EXPANSION_FAILED',
        defaultOkMessage: 'Expansion purchased.',
        defaultFailMessage: 'Could not purchase expansion.',
        run: (s, p) => buyExpansion(s, String(p.expansionId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'order_research_materials',
        domain: 'research',
        label: 'Procure Research Materials',
        description: 'Purchase industrial raw materials for R&D programs.',
        dependencyNodeId: 'research.materials_and_labs',
        mutatesFinances: true,
        okCode: 'RESEARCH_MATERIALS_ORDERED',
        failCode: 'RESEARCH_MATERIALS_FAILED',
        defaultOkMessage: 'Research materials procured.',
        defaultFailMessage: 'Could not procure research materials.',
        run: (s, p) => orderResearchMaterials(s, p.materialId as ResearchMaterialId, Number(p.quantity ?? 1)),
      }),
      wrapEngineAction({
        actionId: 'set_procurement_tier',
        domain: 'supply_chain',
        label: 'Change Procurement Strategy',
        description: 'Set enterprise supply-chain procurement policy tier.',
        mutatesFinances: false,
        okCode: 'PROCUREMENT_TIER_UPDATED',
        failCode: 'PROCUREMENT_TIER_FAILED',
        defaultOkMessage: 'Procurement strategy updated.',
        defaultFailMessage: 'Could not update procurement strategy.',
        run: (s, p) => setProcurementTier(s, p.tier as ProcurementTier),
      }),
      wrapEngineAction({
        actionId: 'set_staffing_level',
        domain: 'workforce',
        label: 'Change Staffing Level',
        description: 'Set macro workforce staffing policy level.',
        mutatesFinances: false,
        okCode: 'STAFFING_LEVEL_UPDATED',
        failCode: 'STAFFING_LEVEL_FAILED',
        defaultOkMessage: 'Staffing level updated.',
        defaultFailMessage: 'Could not update staffing level.',
        run: (s, p) => setStaffingLevel(s, p.level as StaffingLevel),
      }),
      wrapEngineAction({
        actionId: 'set_marketing_tier',
        domain: 'business',
        label: 'Change Marketing Strategy',
        description: 'Set enterprise marketing investment tier.',
        mutatesFinances: false,
        okCode: 'MARKETING_TIER_UPDATED',
        failCode: 'MARKETING_TIER_FAILED',
        defaultOkMessage: 'Marketing strategy updated.',
        defaultFailMessage: 'Could not update marketing strategy.',
        run: (s, p) => setMarketingTier(s, p.tier as MarketingTier),
      }),
      wrapEngineAction({
        actionId: 'create_parallel_revenue_stream',
        domain: 'business',
        label: 'Launch Parallel Revenue Stream',
        description: 'Activate a secondary revenue stream attached to an owned business.',
        mutatesFinances: true,
        okCode: 'PARALLEL_STREAM_LAUNCHED',
        failCode: 'PARALLEL_STREAM_FAILED',
        defaultOkMessage: 'Parallel revenue stream launched.',
        defaultFailMessage: 'Could not launch parallel revenue stream.',
        run: (s, p) => createParallelRevenueStream(s, String(p.businessId ?? ''), p.model as ParallelRevenueModel),
      }),
      wrapEngineAction({
        actionId: 'set_parallel_stream_status',
        domain: 'business',
        label: 'Update Parallel Stream Status',
        description: 'Pause, resume, or cancel a parallel revenue stream.',
        mutatesFinances: true,
        okCode: 'PARALLEL_STREAM_UPDATED',
        failCode: 'PARALLEL_STREAM_STATUS_FAILED',
        defaultOkMessage: 'Parallel stream status updated.',
        defaultFailMessage: 'Could not update parallel stream status.',
        run: (s, p) =>
          setParallelRevenueStreamStatus(
            s,
            String(p.streamId ?? ''),
            p.status as Exclude<ParallelRevenueStreamStatus, 'COMPLETED'>
          ),
      }),
      wrapEngineAction({
        actionId: 'bulk_set_parallel_stream_status',
        domain: 'business',
        label: 'Bulk Update Parallel Stream Status',
        description: 'Pause or resume eligible parallel revenue streams.',
        mutatesFinances: true,
        okCode: 'PARALLEL_STREAMS_BULK_UPDATED',
        failCode: 'PARALLEL_STREAMS_BULK_FAILED',
        defaultOkMessage: 'Parallel streams updated.',
        defaultFailMessage: 'Could not bulk update parallel streams.',
        run: (s, p) => bulkSetParallelStreamStatus(s, p.status as 'PAUSED' | 'ACTIVE'),
      }),
      wrapEngineAction({
        actionId: 'prune_closed_parallel_streams',
        domain: 'business',
        label: 'Prune Closed Parallel Streams',
        description: 'Archive completed or cancelled parallel revenue streams.',
        mutatesFinances: false,
        okCode: 'PARALLEL_STREAMS_PRUNED',
        failCode: 'PARALLEL_STREAMS_PRUNE_FAILED',
        defaultOkMessage: 'Closed parallel streams pruned.',
        defaultFailMessage: 'No closed parallel streams to prune.',
        run: (s) => pruneClosedParallelStreams(s),
      }),
      wrapEngineAction({
        actionId: 'redeem_founder_gift',
        domain: 'world_simulation',
        label: 'Redeem Founder Gift',
        description: 'Redeem a delivered Founder Gift from the vault.',
        mutatesFinances: true,
        okCode: 'FOUNDER_GIFT_REDEEMED',
        failCode: 'FOUNDER_GIFT_FAILED',
        defaultOkMessage: 'Founder Gift redeemed.',
        defaultFailMessage: 'Could not redeem Founder Gift.',
        run: (s, p) => redeemFounderGift(s, String(p.giftId ?? '')),
      }),
      wrapEngineAction({
        actionId: 'redeem_all_founder_gifts',
        domain: 'world_simulation',
        label: 'Redeem All Founder Gifts',
        description: 'Redeem all unclaimed Founder Gifts in the vault.',
        mutatesFinances: true,
        okCode: 'FOUNDER_GIFTS_REDEEMED',
        failCode: 'FOUNDER_GIFTS_FAILED',
        defaultOkMessage: 'All Founder Gifts redeemed.',
        defaultFailMessage: 'No Founder Gifts available to redeem.',
        run: (s) => redeemAllFounderGifts(s),
      }),
      wrapEngineAction({
        actionId: 'activate_essential_services',
        domain: 'essential_services',
        label: 'Activate Essential Services',
        description: 'Enable civic infrastructure simulation and baseline public facilities.',
        dependencyNodeId: 'essential.activation',
        mutatesFinances: true,
        okCode: 'ESSENTIAL_SERVICES_ACTIVATED',
        failCode: 'ESSENTIAL_ACTIVATE_FAILED',
        defaultOkMessage: 'Essential services activated.',
        defaultFailMessage: 'Could not activate essential services.',
        run: (s) => activateEssentialServices(s),
      }),
      wrapEngineAction({
        actionId: 'fund_government_budget',
        domain: 'essential_services',
        label: 'Fund Government Budget',
        description: 'Transfer a fraction of corporate cash to the public infrastructure budget.',
        dependencyNodeId: 'essential.activation',
        mutatesFinances: true,
        okCode: 'GOVERNMENT_BUDGET_FUNDED',
        failCode: 'GOVERNMENT_FUND_FAILED',
        defaultOkMessage: 'Public budget funded.',
        defaultFailMessage: 'Could not fund government budget.',
        run: (s, p) => fundGovernmentBudget(s, Number(p.fraction ?? 0)),
      }),
      wrapEngineAction({
        actionId: 'rehabilitate_essential_facility',
        domain: 'essential_services',
        label: 'Rehabilitate Essential Facility',
        description: 'Restore degraded condition of an essential service facility.',
        dependencyNodeId: 'essential.electricity_grid',
        mutatesFinances: true,
        okCode: 'ESSENTIAL_FACILITY_REHABILITATED',
        failCode: 'ESSENTIAL_REHAB_FAILED',
        defaultOkMessage: 'Essential facility rehabilitated.',
        defaultFailMessage: 'Could not rehabilitate facility.',
        run: (s, p) => rehabilitateEssentialFacility(s, p.serviceId as EssentialServiceId),
      }),
      wrapEngineAction({
        actionId: 'certify_strategy_audit',
        domain: 'world_simulation',
        label: 'Certify Strategy Audit',
        description: 'Complete and certify a strategic compliance/KBLI audit.',
        mutatesFinances: true,
        okCode: 'STRATEGY_AUDIT_CERTIFIED',
        failCode: 'STRATEGY_AUDIT_FAILED',
        defaultOkMessage: 'Strategy audit certified.',
        defaultFailMessage: 'Could not certify strategy audit.',
        run: (s, p) => certifyStrategyAudit(s, p.auditId as StrategyAuditId),
      }),
      wrapEngineAction({
        actionId: 'resign_and_buy_first_restaurant',
        domain: 'career',
        label: 'Resign and Acquire First Restaurant',
        description: 'Compound atomic transition from TXT employment into business ownership.',
        dependencyNodeId: 'business.starter_ownership',
        mutatesFinances: true,
        okCode: 'CAREER_TRANSITION_COMPLETED',
        failCode: 'CAREER_TRANSITION_FAILED',
        defaultOkMessage: 'Resigned from TXT and acquired first Restaurant.',
        defaultFailMessage: 'Career transition requirements not met.',
        run: (s) => resignAndBuyFirstRestaurant(s),
      }),
    ],
  },
  {
    moduleId: 'bv.universal_inventory',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'supply_chain',
    label: 'Universal Inventory, Logistics & Physical Conservation',
    description: 'Authoritative physical resource ledger spanning player, corporate, NPC, household, restaurant, factory, distributor, retailer, construction, and government stocks.',
    requiresModules: ['bv.world_foundation', 'bv.business_workforce'],
    nodes: CAUSAL_DEPENDENCY_NODES.filter((n) => UNIVERSAL_INVENTORY_NODE_IDS.has(n.id)),
    edges: CAUSAL_DEPENDENCY_EDGES.filter((e) => UNIVERSAL_INVENTORY_NODE_IDS.has(e.to)),
    actions: [
      wrapInventoryAction({
        actionId: 'inventory_receive_stock',
        label: 'Receive Physical Stock',
        description: 'Receive validated physical lots into a registered storage location.',
        run: (inv, p, meta) =>
          receiveAuthorizedStock(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            locationId: String(p.locationId ?? CANONICAL_LOCATIONS.CORP_WAREHOUSE),
            quantity: Number(p.quantity ?? 0),
            unit: p.unit as UnitOfMeasure | undefined,
            unitCostUsd: p.unitCostUsd !== undefined ? Number(p.unitCostUsd) : undefined,
            qualityScore: p.qualityScore !== undefined ? Number(p.qualityScore) : undefined,
            batchCode: p.batchCode ? String(p.batchCode) : undefined,
            originType: (p.originType as InventoryOriginType) ?? 'PROCUREMENT',
            originReference: String(p.originReference ?? 'gateway_receipt'),
            timestamp: meta.timestamp,
            expiresAt: p.expiresAt !== undefined ? (p.expiresAt as number | null) : undefined,
            causalOrigin: p.causalOrigin ? String(p.causalOrigin) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_transfer_stock',
        label: 'Transfer Physical Stock',
        description: 'Execute double-entry FEFO transfer across distinct storage locations and owners.',
        run: (inv, p, meta) =>
          transferInventoryStock(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            fromLocationId: String(p.fromLocationId ?? ''),
            toLocationId: String(p.toLocationId ?? ''),
            quantity: Number(p.quantity ?? 0),
            unit: p.unit as UnitOfMeasure | undefined,
            timestamp: meta.timestamp,
            causalOrigin: p.causalOrigin ? String(p.causalOrigin) : undefined,
            notes: p.notes ? String(p.notes) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_reserve_stock',
        label: 'Reserve Inventory Stock',
        description: 'Lock available FEFO lots for an order, manufacturing job, or construction phase.',
        run: (inv, p, meta) =>
          reserveInventoryStock(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            locationId: String(p.locationId ?? ''),
            quantity: Number(p.quantity ?? 0),
            reservedForRef: String(p.reservedForRef ?? 'work_order'),
            purpose: String(p.purpose ?? 'Allocated operational reserve'),
            timestamp: meta.timestamp,
            expiresAt: p.expiresAt !== undefined ? (p.expiresAt as number | null) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_release_reservation',
        label: 'Release Stock Reservation',
        description: 'Unlock an active stock reservation back into available inventory.',
        run: (inv, p, meta) =>
          releaseInventoryReservation(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            reservationId: String(p.reservationId ?? ''),
            timestamp: meta.timestamp,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_commit_reservation',
        label: 'Commit Stock Reservation',
        description: 'Physically consume an active stock reservation upon fulfillment.',
        run: (inv, p, meta) =>
          commitInventoryReservation(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            reservationId: String(p.reservationId ?? ''),
            timestamp: meta.timestamp,
            reason: p.reason ? String(p.reason) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_dispatch_shipment',
        label: 'Dispatch In-Transit Shipment',
        description: 'Transfer physical stock into carrier custody bound for a destination location.',
        run: (inv, p, meta) =>
          dispatchInventoryShipment(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            sourceLocationId: String(p.sourceLocationId ?? ''),
            destinationLocationId: String(p.destinationLocationId ?? ''),
            carrierLocationId: p.carrierLocationId ? String(p.carrierLocationId) : undefined,
            quantity: Number(p.quantity ?? 0),
            transitDurationMs: Number(p.transitDurationMs ?? 60_000),
            timestamp: meta.timestamp,
            notes: p.notes ? String(p.notes) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_receive_shipment',
        label: 'Receive In-Transit Shipment',
        description: 'Complete destination delivery of an in-transit shipment and reconcile any transit loss.',
        run: (inv, p, meta) =>
          receiveInventoryShipment(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            shipmentId: String(p.shipmentId ?? ''),
            damagedOrLostQuantity: p.damagedOrLostQuantity !== undefined ? Number(p.damagedOrLostQuantity) : 0,
            timestamp: meta.timestamp,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_production_batch',
        label: 'Execute Production Batch',
        description: 'Consume raw materials/WIP inputs and produce output WIP or finished goods.',
        run: (inv, p, meta) =>
          executeProductionTransform(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            facilityLocationId: String(p.facilityLocationId ?? CANONICAL_LOCATIONS.FACTORY_FLOOR),
            ownerId: String(p.ownerId ?? 'corp:manufacturing_ops'),
            ownerType: (p.ownerType as InventoryOwnerType) ?? 'FACTORY',
            inputs: (Array.isArray(p.inputs) ? p.inputs : []) as ProductionRecipeInput[],
            outputItemId: String(p.outputItemId ?? ''),
            outputQuantity: Number(p.outputQuantity ?? 0),
            processingCostUsd: Number(p.processingCostUsd ?? 0),
            timestamp: meta.timestamp,
            causalOrigin: p.causalOrigin ? String(p.causalOrigin) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_consume_stock',
        label: 'Consume Inventory Stock',
        description: 'Consume FEFO physical stock for household welfare, restaurant service, or construction.',
        run: (inv, p, meta) =>
          consumeInventoryStock(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            locationId: String(p.locationId ?? ''),
            quantity: Number(p.quantity ?? 0),
            unit: p.unit as UnitOfMeasure | undefined,
            purpose: String(p.purpose ?? 'operational_consumption'),
            timestamp: meta.timestamp,
            causalOrigin: p.causalOrigin ? String(p.causalOrigin) : undefined,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_register_fixed_asset',
        label: 'Capitalize Fixed Asset',
        description: 'Register long-lived depreciable equipment strictly separate from tradable stock.',
        run: (inv, p, meta) =>
          registerFixedAsset(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            itemId: String(p.itemId ?? ''),
            locationId: String(p.locationId ?? CANONICAL_LOCATIONS.CORP_WAREHOUSE),
            ownerId: p.ownerId ? String(p.ownerId) : undefined,
            ownerType: p.ownerType as InventoryOwnerType | undefined,
            acquisitionCostUsd: p.acquisitionCostUsd !== undefined ? Number(p.acquisitionCostUsd) : undefined,
            usefulLifeDays: p.usefulLifeDays !== undefined ? Number(p.usefulLifeDays) : undefined,
            serialNumber: p.serialNumber ? String(p.serialNumber) : undefined,
            timestamp: meta.timestamp,
          }),
      }),
      wrapInventoryAction({
        actionId: 'inventory_dispose_quarantined',
        label: 'Dispose Quarantined Lot',
        description: 'Dispose expired or damaged stock out of quarantined storage into audit records.',
        run: (inv, p, meta) =>
          disposeQuarantinedLot(inv, {
            idempotencyKey: meta.idempotencyKey,
            correlationId: meta.correlationId,
            actorId: meta.actorId,
            lotId: String(p.lotId ?? ''),
            timestamp: meta.timestamp,
          }),
      }),
      {
        actionId: 'inventory_procure_stock',
        domain: 'supply_chain',
        label: 'Procure Physical Stock (Settled)',
        description: 'Purchase catalogue items using whole-USD personal savings or corporate cash.',
        dependencyNodeId: 'inventory.universal_ledger',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const correlationId = String(payload.correlationId ?? `corr-${idempotencyKey}`);
          const res = procureInventoryStockWithSettlement(state, {
            idempotencyKey,
            correlationId,
            actorId: actor.id,
            itemId: String(payload.itemId ?? ''),
            locationId: String(payload.locationId ?? CANONICAL_LOCATIONS.CORP_WAREHOUSE),
            quantity: Number(payload.quantity ?? 0),
            unit: payload.unit as UnitOfMeasure | undefined,
            fundingSource: ((payload.fundingSource as string) === 'PERSONAL' ? 'PERSONAL' : 'CORPORATE') as InventoryFundingSource,
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: {
          title: 'Procure Physical Stock (Settled)',
          category: 'supply_chain',
        },
      },
      {
        actionId: 'inventory_capitalize_fixed_asset',
        domain: 'supply_chain',
        label: 'Capitalize Fixed Asset (Settled)',
        description: 'Purchase and capitalize depreciable industrial equipment strictly separate from tradable stock.',
        dependencyNodeId: 'inventory.universal_ledger',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const correlationId = String(payload.correlationId ?? `corr-${idempotencyKey}`);
          const res = capitalizeFixedAssetWithSettlement(state, {
            idempotencyKey,
            correlationId,
            actorId: actor.id,
            itemId: String(payload.itemId ?? ''),
            locationId: String(payload.locationId ?? CANONICAL_LOCATIONS.CORP_WAREHOUSE),
            fundingSource: ((payload.fundingSource as string) === 'PERSONAL' ? 'PERSONAL' : 'CORPORATE') as InventoryFundingSource,
            serialNumber: payload.serialNumber ? String(payload.serialNumber) : undefined,
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: {
          title: 'Capitalize Fixed Asset (Settled)',
          category: 'supply_chain',
        },
      },
    ],
  },
  {
    moduleId: 'bv.reserve_management',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'supply_chain',
    label: 'Beyond Reserve Management System (BRMS)',
    description:
      'Governs operational, safety, strategic, emergency, seasonal, household, energy, and whole-USD financial reserves with authorization controls and causal hysteresis.',
    requiresModules: ['bv.universal_inventory', 'bv.world_foundation'],
    nodes: CAUSAL_DEPENDENCY_NODES.filter((n) => n.id === 'reserve.brms_governance'),
    edges: CAUSAL_DEPENDENCY_EDGES.filter((e) => e.to === 'reserve.brms_governance'),
    actions: [
      {
        actionId: 'brms_upsert_policy',
        domain: 'supply_chain',
        label: 'Configure Reserve Policy',
        description: 'Create or update an entity-specific reserve policy with min/target/max levels and release authority.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, timestamp }) => {
          const brms = state.reserveSystem ?? createInitialReserveManagementState(timestamp);
          const policy = payload.policy as ReservePolicy;
          const res = upsertReservePolicy(brms, policy);
          return {
            ok: res.ok,
            nextState: res.ok ? { ...state, reserveSystem: res.brms } : state,
            code: res.ok ? 'BRMS_POLICY_SAVED' : 'BRMS_POLICY_INVALID',
            message: res.message,
          };
        },
        uiReadiness: { title: 'Configure Reserve Policy', category: 'supply_chain' },
      },
      {
        actionId: 'brms_establish_reserve',
        domain: 'supply_chain',
        label: 'Establish Physical Reserve',
        description: 'Lock eligible physical stock into a policy-governed reserve record without creating new units.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const res = establishPhysicalReserve(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            actorId: actor.id,
            authority: (payload.authority as ReserveAuthorizationLevel) ?? 'OPERATIONS_MANAGER',
            policyId: String(payload.policyId ?? ''),
            itemId: String(payload.itemId ?? ''),
            quantity: Number(payload.quantity ?? 0),
            unit: payload.unit as UnitOfMeasure | undefined,
            originSource: (payload.originSource as ReserveOriginSource) ?? 'EXISTING_STOCK_RECLASSIFICATION',
            originReference: String(payload.originReference ?? 'reserve_reclassification'),
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: { title: 'Establish Physical Reserve', category: 'supply_chain' },
      },
      {
        actionId: 'brms_release_reserve',
        domain: 'supply_chain',
        label: 'Authorized Reserve Release',
        description: 'Execute authority-validated partial or full reserve release for a qualifying event.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const res = releasePhysicalReserve(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            requestingEntityId: actor.id,
            authorizingAuthority: (payload.authorizingAuthority as ReserveAuthorizationLevel) ?? 'PLAYER',
            reserveId: String(payload.reserveId ?? ''),
            requestedQuantity: Number(payload.requestedQuantity ?? 0),
            triggeringEvent: (payload.triggeringEvent as QualifyingReleaseCondition) ?? 'STOCKOUT_BUFFER',
            reason: String(payload.reason ?? 'Authorized reserve release'),
            receivingEntityId: payload.receivingEntityId ? String(payload.receivingEntityId) : undefined,
            destinationLocationId: payload.destinationLocationId ? String(payload.destinationLocationId) : undefined,
            consumeAtDestination: Boolean(payload.consumeAtDestination),
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: { title: 'Authorized Reserve Release', category: 'supply_chain' },
      },
      {
        actionId: 'brms_replenish_reserve',
        domain: 'supply_chain',
        label: 'Replenish Physical Reserve',
        description: 'Replenish uncovered reserve deficit via internal surplus transfer or whole-USD settled procurement.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const res = replenishReserveFromPolicy(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            actorId: actor.id,
            authority: (payload.authority as ReserveAuthorizationLevel) ?? 'OPERATIONS_MANAGER',
            policyId: String(payload.policyId ?? ''),
            itemId: payload.itemId ? String(payload.itemId) : undefined,
            fundingSource: payload.fundingSource as InventoryFundingSource | undefined,
            sourceLocationId: payload.sourceLocationId ? String(payload.sourceLocationId) : undefined,
            quantityOverride: payload.quantityOverride !== undefined ? Number(payload.quantityOverride) : undefined,
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: { title: 'Replenish Physical Reserve', category: 'supply_chain' },
      },
      {
        actionId: 'brms_allocate_financial_reserve',
        domain: 'supply_chain',
        label: 'Allocate Financial Reserve',
        description: 'Earmark existing legitimate whole-USD balances into a governed financial reserve without creating currency.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const res = allocateFinancialReserve(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            actorId: actor.id,
            authority: (payload.authority as ReserveAuthorizationLevel) ?? 'EXECUTIVE_AUTHORITY',
            financialReserveId: String(payload.financialReserveId ?? ''),
            amountUsd: Number(payload.amountUsd ?? 0),
            reason: payload.reason ? String(payload.reason) : undefined,
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        uiReadiness: { title: 'Allocate Financial Reserve', category: 'supply_chain' },
      },
      {
        actionId: 'brms_release_financial_reserve',
        domain: 'supply_chain',
        label: 'Release Financial Reserve',
        description: 'Release earmarked financial liquidity reserve after authority and trigger verification.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const res = releaseFinancialReserve(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            actorId: actor.id,
            authority: (payload.authority as ReserveAuthorizationLevel) ?? 'PLAYER',
            financialReserveId: String(payload.financialReserveId ?? ''),
            amountUsd: Number(payload.amountUsd ?? 0),
            triggeringEvent: (payload.triggeringEvent as QualifyingReleaseCondition) ?? 'ROUTINE_OPERATIONS',
            reason: String(payload.reason ?? 'Authorized financial reserve release'),
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        uiReadiness: { title: 'Release Financial Reserve', category: 'supply_chain' },
      },
      {
        actionId: 'brms_sync_energy_reserve',
        domain: 'essential_services',
        label: 'Operate Energy Storage Reserve',
        description: 'Charge battery storage from grid, burn backup diesel fuel, or discharge stored energy during blackout.',
        dependencyNodeId: 'reserve.brms_governance',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: true,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, actor, idempotencyKey, timestamp }) => {
          const gridUp =
            !state.essentialServices?.enabled ||
            (state.essentialServices.facilities?.electricity?.condition ?? 1) > 0;
          const res = syncEnergyReserveProfile(state, {
            idempotencyKey,
            correlationId: String(payload.correlationId ?? `corr-${idempotencyKey}`),
            actorId: actor.id,
            profileId: String(payload.profileId ?? 'energy:corp:warehouse_bess'),
            mode: (payload.mode as 'CHARGE_FROM_GRID' | 'BURN_DIESEL_BACKUP' | 'DISCHARGE_FOR_OUTAGE') ?? 'CHARGE_FROM_GRID',
            kwhOrFuelAmount: Number(payload.kwhOrFuelAmount ?? 0),
            gridAvailable: gridUp,
            timestamp,
          });
          return {
            ok: res.ok,
            nextState: res.ok ? res.state : state,
            result: res.data,
            code: res.code,
            message: res.message,
          };
        },
        validatePostconditions: (_before, after) => {
          if (!after.universalInventory) return { ok: true };
          const check = verifyPhysicalConservation(after.universalInventory);
          return check.ok ? { ok: true } : { ok: false, reason: check.reasons[0] };
        },
        uiReadiness: { title: 'Operate Energy Storage Reserve', category: 'essential_services' },
      },
    ],
  },
  {
    moduleId: 'bv.asset_empire',
    version: '1.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'capital_markets',
    label: 'Asset Empire Holdings, Titles & Stewardship',
    description:
      'Governs personal and corporate asset acquisitions, cross-register title reconciliation, appraisals, maintenance, leases, secondary listings, and disposals.',
    requiresModules: ['bv.universal_inventory', 'bv.world_foundation'],
    nodes: CAUSAL_DEPENDENCY_NODES.filter((n) => n.id === 'asset_empire.holdings_and_titles'),
    edges: CAUSAL_DEPENDENCY_EDGES.filter((e) => e.to === 'asset_empire.holdings_and_titles'),
    actions: [
      {
        actionId: 'asset_empire_acquire',
        domain: 'capital_markets',
        label: 'Acquire Asset Deed',
        description: 'Acquire primary or secondary asset ownership under strictly isolated Personal Custody or Corporate Entity funding.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = acquireAssetEmpireOffering(state, {
            idempotencyKey,
            catalogId: payload.catalogId ? String(payload.catalogId) : undefined,
            listingId: payload.listingId ? String(payload.listingId) : undefined,
            fundingScope: payload.fundingScope === 'PERSONAL' ? 'PERSONAL' : 'CORPORATE_ENTITY',
            interestKind:
              payload.interestKind === 'FRACTIONAL_OWNERSHIP' ? 'FRACTIONAL_OWNERSHIP' : 'FULL_OWNERSHIP',
            ownershipPercent: payload.ownershipPercent !== undefined ? Number(payload.ownershipPercent) : undefined,
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Acquire Asset Deed', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_reconcile_legacy',
        domain: 'capital_markets',
        label: 'Reconcile Legacy Fixed Asset',
        description: 'Link an existing Corporate Capital or Physical Fixed Asset record into a verified Asset Empire deed without double counting.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = reconcileLegacyAssetToDeed(state, {
            idempotencyKey,
            source:
              payload.source === 'CORPORATE_CAPITAL_REGISTER'
                ? 'CORPORATE_CAPITAL_REGISTER'
                : 'UNIVERSAL_INVENTORY_FIXED_ASSETS',
            sourceAssetId: String(payload.sourceAssetId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Reconcile Legacy Fixed Asset', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_appraise',
        domain: 'capital_markets',
        label: 'Appraise Asset Deed',
        description: 'Run deterministic condition-and-macro appraisal across replacement cost and appraised market value.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = appraiseAssetEmpireDeed(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Appraise Asset Deed', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_maintain',
        domain: 'capital_markets',
        label: 'Maintain Asset Deed',
        description: 'Restore asset condition to 100% by settling verified whole-USD maintenance expenditure.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = maintainAssetEmpireDeed(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Maintain Asset Deed', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_register_contract',
        domain: 'capital_markets',
        label: 'Execute Income Contract',
        description: 'Attach a lease, rental, operating, or royalty agreement settling pro-rata into the owner custody ledger.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = registerAssetEmpireContract(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            kind: payload.kind ? (String(payload.kind) as AssetContractKind) : undefined,
            monthlyRateUsd: payload.monthlyRateUsd !== undefined ? Number(payload.monthlyRateUsd) : undefined,
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Execute Income Contract', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_terminate_contract',
        domain: 'capital_markets',
        label: 'Terminate Income Contract',
        description: 'Terminate an active lease, rental, operating, or royalty contract on an asset deed.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = terminateAssetEmpireContract(state, {
            idempotencyKey,
            contractId: String(payload.contractId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Terminate Income Contract', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_create_listing',
        domain: 'capital_markets',
        label: 'List Asset on Marketplace',
        description: 'Offer an unencumbered idle asset deed for secondary custody transfer on the Private Salon.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = createAssetMarketplaceListing(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            askingPriceUsd: Number(payload.askingPriceUsd ?? 0),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'List Asset on Marketplace', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_cancel_listing',
        domain: 'capital_markets',
        label: 'Withdraw Asset Listing',
        description: 'Withdraw an active secondary marketplace listing and restore deed service status.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = cancelAssetMarketplaceListing(state, {
            idempotencyKey,
            listingId: String(payload.listingId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Withdraw Asset Listing', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_register_title',
        domain: 'capital_markets',
        label: 'Record Title Interest or Encumbrance',
        description: 'Update recorded title interest classification (full, fractional, beneficial, lease) or encumbrance amount.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: false,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = registerAssetTitleInterest(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            interestKind: (String(payload.interestKind ?? 'FULL_OWNERSHIP') as AssetOwnershipInterestKind),
            interestPercent:
              payload.interestPercent === null || payload.interestPercent === undefined
                ? null
                : Number(payload.interestPercent),
            encumbranceUsd: payload.encumbranceUsd !== undefined ? Number(payload.encumbranceUsd) : undefined,
            counterpartyId: payload.counterpartyId ? String(payload.counterpartyId) : undefined,
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Record Title Interest or Encumbrance', category: 'capital_markets' },
      },
      {
        actionId: 'asset_empire_dispose',
        domain: 'capital_markets',
        label: 'Liquidate / Dispose Asset',
        description: 'Derecognize an asset deed and post balanced liquidation proceeds minus secured encumbrances.',
        dependencyNodeId: 'asset_empire.holdings_and_titles',
        requiresCompliance: false,
        mutatesFinances: true,
        mutatesInventory: false,
        evaluatePreconditions: () => ({ checks: [] }),
        execute: ({ state, payload, idempotencyKey, timestamp }) => {
          const res = disposeAssetEmpireDeed(state, {
            idempotencyKey,
            assetId: String(payload.assetId ?? ''),
            timestamp,
          });
          return { ok: res.ok, nextState: res.ok ? res.state : state, result: res.data, code: res.code, message: res.message };
        },
        validatePostconditions: (_before, after) => validateAssetEmpirePostconditions(after),
        uiReadiness: { title: 'Liquidate / Dispose Asset', category: 'capital_markets' },
      },
    ],
  },
];

/**
 * Idempotently registers all extended BV ecosystem modules into the target CausalRegistry.
 */
export function registerExtendedCausalModules(registry: CausalRegistry<GameState> = causalRegistry): void {
  for (const manifest of EXTENDED_CAUSAL_MANIFESTS) {
    if (!registry.hasModule(manifest.moduleId)) {
      registry.registerModule(manifest, { activate: true, registeredAt: 0 });
    }
  }
}

// Auto-populate singleton registry whenever extended module definitions are loaded.
registerExtendedCausalModules(causalRegistry);
