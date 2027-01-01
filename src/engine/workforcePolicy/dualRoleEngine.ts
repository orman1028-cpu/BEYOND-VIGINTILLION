/**
 * Deterministic Four-Dimensional Dual-Role Engine for Beyond Vigintillion.
 *
 * Implements:
 *  - Independent Employment, Ownership, Management Appointment, and Executive Appointment lifecycles
 *  - Effective-dated & validated predicates (never inferring Executive from Ownership alone)
 *  - Operating Mode State Machine:
 *      OWNER_OPERATED -> MANAGER_APPOINTMENT_PENDING -> MANAGER_OPERATED -> MANAGER_GAP -> OWNER_OPERATED | AUTONOMOUS
 *  - Exclusive physical work schedule conflict detection (governance != work shift != attendance)
 *  - Contextual per-business COI lookup & permission derivation
 *  - Zero unauthorized money creation across every relationship or mode transition
 */

import type { GameState } from '../types';
import { BUSINESS_MAP } from '../data/industries';
import { computeRestaurantWaterfall, normalizeWorkforcePolicyState } from './policyEngine';
import type { ConflictRiskTier, RestaurantOperatingMode, WorkforcePolicyState } from './policyTypes';
import type {
  BusinessOwnershipRecord,
  BusinessPortfolioEntry,
  DualRoleCausalEventRecord,
  DualRoleCausalEventType,
  DualRoleOperatingModeState,
  DualRolePermissions,
  DualRoleProfileContext,
  DualRoleVisibilityState,
  ExecutiveAppointmentRecord,
  ManagementAppointmentRecord,
  ManagerKind,
  OperatingModeStateRecord,
  ScheduleConflictResult,
  ScheduleInterval,
} from './dualRoleTypes';

export interface DualRoleActionResult {
  ok: boolean;
  duplicate?: boolean;
  state: WorkforcePolicyState;
  message: string;
}

const wholeUsd = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
};

function appendCausalEvent(
  policy: WorkforcePolicyState,
  event: {
    idempotencyKey: string;
    type: DualRoleCausalEventType;
    origin?: DualRoleCausalEventRecord['origin'];
    entityId: string | null;
    at: number;
    summary: string;
  }
): DualRoleCausalEventRecord[] {
  const existing = Array.isArray(policy.dualRoleAuditLog) ? policy.dualRoleAuditLog : [];
  if (existing.some((e) => e.idempotencyKey === event.idempotencyKey)) {
    return existing;
  }
  const next: DualRoleCausalEventRecord = {
    eventId: `DRE-${String(existing.length + 1).padStart(4, '0')}`,
    idempotencyKey: event.idempotencyKey,
    type: event.type,
    origin: event.origin ?? 'PLAYER_ACTION',
    entityId: event.entityId,
    at: event.at,
    financialEffectUsd: 0,
    summary: event.summary,
  };
  return [next, ...existing].slice(0, 100);
}

function isEffectiveAt(
  effectiveFrom: number,
  effectiveTo: number | null,
  nowMs: number
): boolean {
  if (!Number.isFinite(effectiveFrom) || effectiveFrom > nowMs) return false;
  if (effectiveTo !== null && Number.isFinite(effectiveTo) && effectiveTo <= nowMs) return false;
  return true;
}

/**
 * Registers a validated business ownership record without creating a manager
 * appointment or an executive appointment automatically.
 */
export function registerBusinessOwnership(
  policy: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    entityId: string;
    businessName: string;
    sectorId: string;
    ownershipPct: number;
    unitsOwned: number;
    beneficialOwnerId?: string;
    acquisitionValidated: boolean;
    effectiveFrom?: number;
  },
  nowMs: number
): DualRoleActionResult {
  const existing = Array.isArray(policy.ownershipInterests) ? policy.ownershipInterests : [];
  if (!input.acquisitionValidated) {
    return {
      ok: false,
      state: policy,
      message: 'Ownership cannot be activated before the acquisition transaction is validated.',
    };
  }
  if (existing.some((r) => r.entityId === input.entityId && r.status === 'ACTIVE')) {
    return {
      ok: true,
      duplicate: true,
      state: policy,
      message: `Ownership interest for ${input.businessName} is already active (idempotent).`,
    };
  }
  const pct = Math.max(0, Math.min(100, Math.round(input.ownershipPct)));
  const effectiveFrom = input.effectiveFrom ?? nowMs;
  const record: BusinessOwnershipRecord = {
    ownershipId: `OWN-${input.entityId.toUpperCase()}-${String(existing.length + 1).padStart(2, '0')}`,
    entityId: input.entityId,
    businessName: input.businessName.trim() || input.entityId,
    sectorId: input.sectorId,
    beneficialOwnerId: input.beneficialOwnerId ?? 'player',
    ownershipPct: pct,
    status: effectiveFrom > nowMs ? 'FUTURE_DATED' : 'ACTIVE',
    effectiveFrom,
    effectiveTo: null,
    acquisitionValidated: true,
    unitsOwned: Math.max(1, Math.round(input.unitsOwned)),
    transferHistory: [
      {
        at: nowMs,
        fromPct: 0,
        toPct: pct,
        note: 'Initial validated ownership registration (no automatic manager or executive appointment).',
      },
    ],
  };

  // Explicit initial mode is OWNER_OPERATED until a valid management appointment exists.
  const modeRecords = { ...(policy.operatingModeRecords ?? {}) };
  if (!modeRecords[input.entityId]) {
    modeRecords[input.entityId] = {
      entityId: input.entityId,
      state: 'OWNER_OPERATED',
      activeManagerAppointmentId: null,
      pendingManagerAppointmentId: null,
      automationLevel: 0,
      maintenanceMonthlyUsd: 0,
      ownerWeeklyDirectHours: 28,
      updatedAt: nowMs,
      note: 'Registered as OWNER_OPERATED; MANAGER_OPERATED requires an explicit manager appointment.',
    };
  }

  return {
    ok: true,
    state: {
      ...policy,
      ownershipInterests: [record, ...existing],
      operatingModeRecords: modeRecords,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: input.idempotencyKey,
        type: 'BUSINESS_OWNERSHIP_REGISTERED',
        entityId: input.entityId,
        at: nowMs,
        summary: `Registered ${pct}% ownership of ${record.businessName}. Employment & Executive status unchanged.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Ownership of ${record.businessName} (${pct}%) registered without altering employment or executive appointments.`,
  };
}

/**
 * Terminates or transfers a business ownership interest while keeping employment intact.
 */
export function terminateBusinessOwnership(
  policy: WorkforcePolicyState,
  entityId: string,
  reason: string,
  nowMs: number
): DualRoleActionResult {
  const existing = Array.isArray(policy.ownershipInterests) ? policy.ownershipInterests : [];
  const target = existing.find((r) => r.entityId === entityId && r.status === 'ACTIVE');
  if (!target) {
    return { ok: false, state: policy, message: `No active ownership interest found for ${entityId}.` };
  }
  const updated = existing.map((r) =>
    r.ownershipId === target.ownershipId
      ? {
          ...r,
          status: 'TERMINATED' as const,
          effectiveTo: nowMs,
          transferHistory: [
            ...r.transferHistory,
            { at: nowMs, fromPct: r.ownershipPct, toPct: 0, note: reason.trim() || 'Ownership divested.' },
          ],
        }
      : r
  );
  return {
    ok: true,
    state: {
      ...policy,
      ownershipInterests: updated,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: `own-term:${target.ownershipId}:${nowMs}`,
        type: 'BUSINESS_OWNERSHIP_TERMINATED',
        entityId,
        at: nowMs,
        summary: `Ownership of ${target.businessName} terminated. Employment relationship unaffected.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Ownership of ${target.businessName} ended. Employment record remains intact.`,
  };
}

/**
 * Requests a management appointment (`PENDING`), moving operating mode to
 * `MANAGER_APPOINTMENT_PENDING` without switching to `MANAGER_OPERATED` prematurely.
 */
export function requestManagerAppointment(
  policy: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    entityId: string;
    managerId: string;
    managerName: string;
    managerKind: ManagerKind;
    roleTitle?: string;
    monthlyCompensationUsd: number;
    delegatedSpendLimitUsd?: number;
    authorityScope?: string[];
    effectiveFrom?: number;
  },
  nowMs: number
): DualRoleActionResult {
  const appointments = Array.isArray(policy.managementAppointments) ? policy.managementAppointments : [];
  if (!input.managerName.trim()) {
    return { ok: false, state: policy, message: 'Manager name is required before requesting an appointment.' };
  }
  const record: ManagementAppointmentRecord = {
    appointmentId: `MGR-${String(appointments.length + 1).padStart(4, '0')}`,
    entityId: input.entityId,
    managerId: input.managerId,
    managerName: input.managerName.trim(),
    managerKind: input.managerKind,
    roleTitle: input.roleTitle?.trim() || 'General Manager',
    authorityScope: input.authorityScope ?? ['daily_operations', 'staff_scheduling', 'inventory_orders'],
    monthlyCompensationUsd: wholeUsd(input.monthlyCompensationUsd),
    delegatedSpendLimitUsd: wholeUsd(input.delegatedSpendLimitUsd ?? 5_000),
    status: 'PENDING',
    effectiveFrom: input.effectiveFrom ?? nowMs,
    effectiveTo: null,
    note: 'Awaiting validation and activation; does not grant equity ownership.',
  };

  const modeRecords = { ...(policy.operatingModeRecords ?? {}) };
  const prevMode = modeRecords[input.entityId];
  modeRecords[input.entityId] = {
    entityId: input.entityId,
    state: 'MANAGER_APPOINTMENT_PENDING',
    activeManagerAppointmentId: prevMode?.activeManagerAppointmentId ?? null,
    pendingManagerAppointmentId: record.appointmentId,
    automationLevel: prevMode?.automationLevel ?? 0,
    maintenanceMonthlyUsd: prevMode?.maintenanceMonthlyUsd ?? 0,
    ownerWeeklyDirectHours: prevMode?.ownerWeeklyDirectHours ?? 28,
    updatedAt: nowMs,
    note: `Pending manager appointment ${record.appointmentId} for ${record.managerName}.`,
  };

  return {
    ok: true,
    state: {
      ...policy,
      managementAppointments: [record, ...appointments],
      operatingModeRecords: modeRecords,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: input.idempotencyKey,
        type: 'MANAGER_APPOINTMENT_REQUESTED',
        entityId: input.entityId,
        at: nowMs,
        summary: `Requested ${record.roleTitle} (${record.managerName}) for ${input.entityId}. Zero equity granted.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Manager appointment ${record.appointmentId} requested (${record.managerName}). Activate to enter MANAGER_OPERATED.`,
  };
}

/**
 * Validates and activates a pending manager appointment, enabling `MANAGER_OPERATED`.
 * Manager compensation is registered as `RESTAURANT_LABOR_EXPENSE` (never owner distribution).
 */
export function activateManagerAppointment(
  policy: WorkforcePolicyState,
  appointmentId: string,
  nowMs: number
): DualRoleActionResult {
  const appointments = Array.isArray(policy.managementAppointments) ? policy.managementAppointments : [];
  const target = appointments.find((a) => a.appointmentId === appointmentId);
  if (!target) {
    return { ok: false, state: policy, message: `Manager appointment ${appointmentId} not found.` };
  }
  if (target.status === 'ACTIVE') {
    return { ok: true, duplicate: true, state: policy, message: `${appointmentId} is already ACTIVE.` };
  }
  if (target.status !== 'PENDING') {
    return { ok: false, state: policy, message: `Cannot activate appointment from status ${target.status}.` };
  }

  const nextAppointments = appointments.map((a) => {
    if (a.appointmentId === appointmentId) {
      return { ...a, status: 'ACTIVE' as const, effectiveFrom: Math.min(a.effectiveFrom, nowMs), note: 'Validated and active.' };
    }
    // Supersede any previously active manager for the same entity cleanly.
    if (a.entityId === target.entityId && a.status === 'ACTIVE') {
      return { ...a, status: 'REVOKED' as const, effectiveTo: nowMs, note: `Replaced by ${appointmentId}.` };
    }
    return a;
  });

  const modeRecords = { ...(policy.operatingModeRecords ?? {}) };
  const prevMode = modeRecords[target.entityId];
  modeRecords[target.entityId] = {
    entityId: target.entityId,
    state: 'MANAGER_OPERATED',
    activeManagerAppointmentId: appointmentId,
    pendingManagerAppointmentId: null,
    automationLevel: prevMode?.automationLevel ?? 0,
    maintenanceMonthlyUsd: prevMode?.maintenanceMonthlyUsd ?? 0,
    ownerWeeklyDirectHours: 6,
    updatedAt: nowMs,
    note: `MANAGER_OPERATED backed by active appointment ${appointmentId} (${target.managerName}).`,
  };

  const nextRestaurantConfigs = { ...policy.restaurantConfigs };
  if (nextRestaurantConfigs[target.entityId]) {
    nextRestaurantConfigs[target.entityId] = {
      ...nextRestaurantConfigs[target.entityId],
      operatingMode: 'MANAGER_OPERATED',
      managerMonthlyCostUsd: target.monthlyCompensationUsd,
      ownerWeeklyHours: 6,
      updatedAt: nowMs,
    };
  }

  return {
    ok: true,
    state: {
      ...policy,
      managementAppointments: nextAppointments,
      operatingModeRecords: modeRecords,
      restaurantConfigs: nextRestaurantConfigs,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: `mgr-activate:${appointmentId}`,
        type: 'MANAGER_APPOINTED',
        entityId: target.entityId,
        at: nowMs,
        summary: `Activated manager ${target.managerName} (${appointmentId}) for ${target.entityId}. Mode -> MANAGER_OPERATED.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `${target.managerName} appointed as active manager. Operating mode is now MANAGER_OPERATED.`,
  };
}

/**
 * Revokes or records resignation of an assigned manager.
 * Preserves the business entity intact and transitions mode to `MANAGER_GAP`.
 */
export function revokeOrResignManagerAppointment(
  policy: WorkforcePolicyState,
  appointmentId: string,
  status: 'REVOKED' | 'RESIGNED',
  reason: string,
  nowMs: number
): DualRoleActionResult {
  const appointments = Array.isArray(policy.managementAppointments) ? policy.managementAppointments : [];
  const target = appointments.find((a) => a.appointmentId === appointmentId);
  if (!target) {
    return { ok: false, state: policy, message: `Manager appointment ${appointmentId} not found.` };
  }
  if (target.status !== 'ACTIVE' && target.status !== 'PENDING') {
    return { ok: true, duplicate: true, state: policy, message: `${appointmentId} is already ${target.status}.` };
  }

  const nextAppointments = appointments.map((a) =>
    a.appointmentId === appointmentId
      ? { ...a, status, effectiveTo: nowMs, note: reason.trim() || `Manager ${status.toLowerCase()}.` }
      : a
  );

  const modeRecords = { ...(policy.operatingModeRecords ?? {}) };
  const prevMode = modeRecords[target.entityId];
  const wasActive = target.status === 'ACTIVE';
  modeRecords[target.entityId] = {
    entityId: target.entityId,
    state: wasActive ? 'MANAGER_GAP' : 'OWNER_OPERATED',
    activeManagerAppointmentId: wasActive ? null : (prevMode?.activeManagerAppointmentId ?? null),
    pendingManagerAppointmentId: null,
    automationLevel: prevMode?.automationLevel ?? 0,
    maintenanceMonthlyUsd: prevMode?.maintenanceMonthlyUsd ?? 0,
    ownerWeeklyDirectHours: wasActive ? 18 : (prevMode?.ownerWeeklyDirectHours ?? 28),
    updatedAt: nowMs,
    note: wasActive
      ? `MANAGER_GAP after ${target.managerName} (${status}). Business entity remains active; appoint replacement or switch mode.`
      : `Pending appointment ${appointmentId} cancelled.`,
  };

  return {
    ok: true,
    state: {
      ...policy,
      managementAppointments: nextAppointments,
      operatingModeRecords: modeRecords,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: `mgr-end:${appointmentId}:${status}`,
        type: 'MANAGER_APPOINTMENT_REVOKED',
        entityId: target.entityId,
        at: nowMs,
        summary: `Manager ${target.managerName} ${status.toLowerCase()} for ${target.entityId}. Business preserved; mode -> ${modeRecords[target.entityId].state}.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: wasActive
      ? `Manager ${target.managerName} ${status.toLowerCase()}. Entered MANAGER_GAP — business entity and ledger remain intact.`
      : `Pending manager request ${appointmentId} cancelled.`,
  };
}

/**
 * Operating Mode State Machine transition validator.
 * Blocks `MANAGER_OPERATED` unless a valid active manager appointment exists!
 * Never recreates the business entity and never creates money.
 */
export function transitionBusinessOperatingMode(
  policy: WorkforcePolicyState,
  entityId: string,
  targetMode: DualRoleOperatingModeState,
  nowMs: number,
  options?: { automationLevel?: number; maintenanceMonthlyUsd?: number }
): DualRoleActionResult {
  const appointments = Array.isArray(policy.managementAppointments) ? policy.managementAppointments : [];
  const activeManager = appointments.find(
    (a) => a.entityId === entityId && a.status === 'ACTIVE' && isEffectiveAt(a.effectiveFrom, a.effectiveTo, nowMs)
  );

  if (targetMode === 'MANAGER_OPERATED' && !activeManager) {
    return {
      ok: false,
      state: policy,
      message: 'Cannot enter MANAGER_OPERATED without an active validated manager appointment. Request and activate a manager first.',
    };
  }
  if (targetMode === 'AUTONOMOUS' && (options?.automationLevel ?? 0) < 1) {
    return {
      ok: false,
      state: policy,
      message: 'AUTONOMOUS mode requires automation level >= 1 and explicit ongoing maintenance cost.',
    };
  }

  const modeRecords = { ...(policy.operatingModeRecords ?? {}) };
  const prev = modeRecords[entityId];
  const automationLevel = targetMode === 'AUTONOMOUS' ? Math.max(1, Math.round(options?.automationLevel ?? 1)) : (prev?.automationLevel ?? 0);
  const maintenanceMonthlyUsd = targetMode === 'AUTONOMOUS' ? wholeUsd(options?.maintenanceMonthlyUsd ?? 9_200) : (prev?.maintenanceMonthlyUsd ?? 0);
  const ownerWeeklyDirectHours =
    targetMode === 'OWNER_OPERATED' ? 28 : targetMode === 'MANAGER_OPERATED' ? 6 : targetMode === 'AUTONOMOUS' ? 1 : 18;

  modeRecords[entityId] = {
    entityId,
    state: targetMode,
    activeManagerAppointmentId: activeManager?.appointmentId ?? null,
    pendingManagerAppointmentId: targetMode === 'MANAGER_APPOINTMENT_PENDING' ? (prev?.pendingManagerAppointmentId ?? null) : null,
    automationLevel,
    maintenanceMonthlyUsd,
    ownerWeeklyDirectHours,
    updatedAt: nowMs,
    note: `Operating mode transitioned to ${targetMode} without recreating entity or altering financial balances.`,
  };

  // Keep restaurantConfigs aligned when targeting a recognized RestaurantOperatingMode.
  const nextConfigs = { ...policy.restaurantConfigs };
  if (targetMode === 'OWNER_OPERATED' || targetMode === 'MANAGER_OPERATED' || targetMode === 'AUTONOMOUS') {
    const prevCfg = nextConfigs[entityId];
    nextConfigs[entityId] = {
      entityId,
      operatingMode: targetMode as RestaurantOperatingMode,
      managerMonthlyCostUsd:
        targetMode === 'MANAGER_OPERATED'
          ? (activeManager?.monthlyCompensationUsd ?? prevCfg?.managerMonthlyCostUsd ?? 4_500)
          : targetMode === 'AUTONOMOUS'
            ? maintenanceMonthlyUsd
            : 0,
      retainedEarningsReservePct: prevCfg?.retainedEarningsReservePct ?? 20,
      ownerWeeklyHours: ownerWeeklyDirectHours,
      staffingHeadcount: prevCfg?.staffingHeadcount ?? 13,
      updatedAt: nowMs,
    };
  }

  return {
    ok: true,
    state: {
      ...policy,
      operatingModeRecords: modeRecords,
      restaurantConfigs: nextConfigs,
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: `mode-change:${entityId}:${targetMode}:${nowMs}`,
        type: 'OPERATING_MODE_CHANGED',
        entityId,
        at: nowMs,
        summary: `Operating mode for ${entityId} -> ${targetMode}. Zero money minted; history preserved.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Operating mode updated to ${targetMode}. Business entity and accounting history preserved.`,
  };
}

/**
 * Grants an explicit Executive Appointment — separate from ownership percentage or employee level!
 */
export function grantExecutiveAppointment(
  policy: WorkforcePolicyState,
  input: {
    idempotencyKey: string;
    entityId: string;
    appointingEntityName: string;
    executiveTitle: string;
    authorityScope?: string[];
    reportingTo?: string;
    financialApprovalLimitUsd?: number;
    effectiveFrom?: number;
  },
  nowMs: number
): DualRoleActionResult {
  const existing = Array.isArray(policy.executiveAppointments) ? policy.executiveAppointments : [];
  if (existing.some((e) => e.entityId === input.entityId && e.status === 'ACTIVE')) {
    return {
      ok: true,
      duplicate: true,
      state: policy,
      message: `An active executive appointment already exists for ${input.appointingEntityName}.`,
    };
  }
  const effectiveFrom = input.effectiveFrom ?? nowMs;
  const record: ExecutiveAppointmentRecord = {
    appointmentId: `EXEC-${String(existing.length + 1).padStart(4, '0')}`,
    entityId: input.entityId,
    appointingEntityName: input.appointingEntityName.trim() || input.entityId,
    executiveTitle: input.executiveTitle.trim() || 'Managing Director',
    authorityScope: input.authorityScope ?? ['strategic_oversight', 'budget_approval', 'executive_governance'],
    reportingTo: input.reportingTo?.trim() || 'Board of Directors',
    financialApprovalLimitUsd: wholeUsd(input.financialApprovalLimitUsd ?? 25_000),
    status: effectiveFrom > nowMs ? 'FUTURE_DATED' : 'ACTIVE',
    effectiveFrom,
    effectiveTo: null,
    note: 'Explicit executive appointment; does not terminate active TWENTY 8 employment.',
  };
  return {
    ok: true,
    state: {
      ...policy,
      executiveAppointments: [record, ...existing],
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: input.idempotencyKey,
        type: 'EXECUTIVE_APPOINTED',
        entityId: input.entityId,
        at: nowMs,
        summary: `Executive appointment ${record.executiveTitle} at ${record.appointingEntityName}. Employment remains independent.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Executive appointment activated: ${record.executiveTitle} (${record.appointingEntityName}).`,
  };
}

export function terminateExecutiveAppointment(
  policy: WorkforcePolicyState,
  appointmentId: string,
  reason: string,
  nowMs: number
): DualRoleActionResult {
  const existing = Array.isArray(policy.executiveAppointments) ? policy.executiveAppointments : [];
  const target = existing.find((e) => e.appointmentId === appointmentId);
  if (!target) {
    return { ok: false, state: policy, message: `Executive appointment ${appointmentId} not found.` };
  }
  if (target.status === 'TERMINATED') {
    return { ok: true, duplicate: true, state: policy, message: `${appointmentId} is already terminated.` };
  }
  return {
    ok: true,
    state: {
      ...policy,
      executiveAppointments: existing.map((e) =>
        e.appointmentId === appointmentId
          ? { ...e, status: 'TERMINATED' as const, effectiveTo: nowMs, note: reason.trim() || 'Appointment ended.' }
          : e
      ),
      dualRoleAuditLog: appendCausalEvent(policy, {
        idempotencyKey: `exec-term:${appointmentId}`,
        type: 'EXECUTIVE_APPOINTMENT_TERMINATED',
        entityId: target.entityId,
        at: nowMs,
        summary: `Executive appointment ${appointmentId} terminated. Business ownership & employment preserved.`,
      }),
      revision: (policy.revision ?? 0) + 1,
      lastUpdatedAt: nowMs,
    },
    message: `Executive appointment ${appointmentId} terminated. Ownership and employment remain unaffected.`,
  };
}

/**
 * Detects overlapping EXCLUSIVE physical work intervals (e.g., TWENTY 8 shift vs
 * direct restaurant floor labor). Non-exclusive governance activities (reviewing
 * reports, approving budgets) NEVER conflict and never count as TXT attendance.
 */
export function detectDualRoleScheduleConflict(intervals: ScheduleInterval[]): ScheduleConflictResult {
  const exclusive = intervals.filter((i) => i.exclusivePhysicalPresence);
  const conflictingIntervals: Array<{ a: ScheduleInterval; b: ScheduleInterval }> = [];

  for (let i = 0; i < exclusive.length; i += 1) {
    for (let j = i + 1; j < exclusive.length; j += 1) {
      const a = exclusive[i];
      const b = exclusive[j];
      if (a.dayNumber !== b.dayNumber) continue;
      if (a.entityId === b.entityId && a.kind === b.kind) continue;
      const overlaps = a.startMinuteOfDay < b.endMinuteOfDay && b.startMinuteOfDay < a.endMinuteOfDay;
      if (overlaps) {
        conflictingIntervals.push({ a, b });
      }
    }
  }

  if (conflictingIntervals.length === 0) {
    return { hasConflict: false, reason: null, conflictingIntervals: [] };
  }
  const first = conflictingIntervals[0];
  return {
    hasConflict: true,
    reason: `Exclusive physical schedule conflict on day ${first.a.dayNumber}: "${first.a.label}" overlaps "${first.b.label}". Delegate operations or reschedule.`,
    conflictingIntervals,
  };
}

/**
 * Derives ALL 12 canonical Dual-Role predicates, multi-business portfolio entries,
 * and authorization flags cleanly from GameState (read-only selector).
 */
export function evaluateDualRoleProfileState(
  state: Pick<GameState, 'businesses' | 'career' | 'workforcePolicy' | 'organization' | 'prestigeCount' | 'createdAt'>,
  nowMs = Date.now()
): DualRoleVisibilityState {
  const policy = normalizeWorkforcePolicyState(
    state.workforcePolicy,
    nowMs,
    state.career?.jurisdictionId ?? 'GLOBAL-REF',
    state.career?.status
  );

  // 1. Employment dimension (authoritative from career + workforcePolicy lifecycle)
  const lifecycle = policy.lifecycleState;
  const hasActiveEmployment = state.career?.status === 'ACTIVE' && lifecycle !== 'RESIGNED' && lifecycle !== 'TERMINATED';
  const hasEmploymentHistory = Boolean(
    hasActiveEmployment ||
      state.career?.status === 'RESIGNED' ||
      (state.career?.completedShifts ?? 0) > 0 ||
      policy.contractHistory.length > 0 ||
      policy.resignationCases.length > 0
  );

  // 2. Business Ownership dimension (entity-specific, derived from explicit records + owned businesses for legacy saves)
  const explicitOwnership = Array.isArray(policy.ownershipInterests) ? policy.ownershipInterests : [];
  const activeOwnedMap = new Map<string, BusinessOwnershipRecord>();
  for (const rec of explicitOwnership) {
    if (rec.status === 'ACTIVE' && rec.acquisitionValidated && isEffectiveAt(rec.effectiveFrom, rec.effectiveTo, nowMs)) {
      activeOwnedMap.set(rec.entityId, rec);
    }
  }
  for (const [bizId, bizState] of Object.entries(state.businesses ?? {})) {
    if (bizState.owned > 0 && !activeOwnedMap.has(bizId)) {
      const def = BUSINESS_MAP[bizId];
      // Legacy save fallback: only derive active ownership if NOT explicitly terminated in ownershipInterests
      const explicitlyTerminated = explicitOwnership.some((r) => r.entityId === bizId && r.status === 'TERMINATED');
      if (!explicitlyTerminated) {
        activeOwnedMap.set(bizId, {
          ownershipId: `LEGACY-OWN-${bizId.toUpperCase()}`,
          entityId: bizId,
          businessName: def?.name ?? bizId,
          sectorId: def?.sectorId ?? 'food',
          beneficialOwnerId: 'player',
          ownershipPct: 100,
          status: 'ACTIVE',
          effectiveFrom: state.createdAt,
          effectiveTo: null,
          acquisitionValidated: true,
          unitsOwned: bizState.owned,
          transferHistory: [],
        });
      }
    }
  }
  const hasActiveOwnership = activeOwnedMap.size > 0;
  const hasOwnershipHistory = hasActiveOwnership || explicitOwnership.length > 0;

  // 3. Management Appointment dimension (never inferred from ownership alone!)
  const managerAppointments = Array.isArray(policy.managementAppointments) ? policy.managementAppointments : [];
  const activeManagers = managerAppointments.filter(
    (m) => m.status === 'ACTIVE' && isEffectiveAt(m.effectiveFrom, m.effectiveTo, nowMs)
  );
  const hasActiveManagementAppointment = activeManagers.length > 0;

  // 4. Executive Appointment dimension
  // Strictly separated from ownership while actively employed at TWENTY 8!
  // For resigned/legacy full-time founders with prestige/organization appointments or pre-dual-role saves,
  // existing Executive Profile access stays preserved.
  const explicitExecAppointments = (Array.isArray(policy.executiveAppointments) ? policy.executiveAppointments : []).filter(
    (e) => e.status === 'ACTIVE' && isEffectiveAt(e.effectiveFrom, e.effectiveTo, nowMs)
  );
  const hasOrganizationAppointments = (state.organization?.appointments?.length ?? 0) > 0;
  const hasLegacyResignedFounderStanding =
    !hasActiveEmployment && hasActiveOwnership && (state.career?.status === 'RESIGNED' || state.career?.status === 'LEGACY_EXEMPT' || !state.career || state.prestigeCount > 0);
  const hasActiveExecutiveAppointment =
    explicitExecAppointments.length > 0 || hasOrganizationAppointments || hasLegacyResignedFounderStanding;

  // 5. Contextual COI & Multi-Business Portfolio
  const disclosures = policy.disclosures ?? [];
  const conflictCases = policy.conflictCases ?? [];
  const modeRecords = policy.operatingModeRecords ?? {};
  const blockedByRedCoiEntityIds: string[] = [];
  let hasUnresolvedCOI = false;

  const businesses: BusinessPortfolioEntry[] = Array.from(activeOwnedMap.values()).map((own) => {
    const activeManager = activeManagers.find((m) => m.entityId === own.entityId) ?? null;
    const pendingManager = managerAppointments.find((m) => m.entityId === own.entityId && m.status === 'PENDING') ?? null;
    const modeRecord = modeRecords[own.entityId];
    const cfg = policy.restaurantConfigs[own.entityId];

    let operatingModeState: DualRoleOperatingModeState;
    if (modeRecord) {
      operatingModeState = modeRecord.state;
      // If mode says MANAGER_OPERATED but no active manager exists, reflect MANAGER_GAP truthfully!
      if (operatingModeState === 'MANAGER_OPERATED' && !activeManager) {
        operatingModeState = 'MANAGER_GAP';
      }
    } else if (cfg?.operatingMode === 'MANAGER_OPERATED') {
      operatingModeState = activeManager ? 'MANAGER_OPERATED' : 'MANAGER_GAP';
    } else if (cfg?.operatingMode === 'AUTONOMOUS') {
      operatingModeState = 'AUTONOMOUS';
    } else {
      operatingModeState = 'OWNER_OPERATED';
    }

    const entityDisclosure = disclosures.find((d) => d.entityId === own.entityId);
    const entityConflict = entityDisclosure
      ? conflictCases.find((c) => c.disclosureId === entityDisclosure.disclosureId)
      : undefined;
    const coiTier: ConflictRiskTier | 'UNASSESSED' = entityConflict?.riskTier ?? 'UNASSESSED';
    if (entityConflict && (entityConflict.riskTier === 'AMBER' || entityConflict.riskTier === 'RED')) {
      hasUnresolvedCOI = true;
    }
    if (entityConflict && entityConflict.riskTier === 'RED') {
      blockedByRedCoiEntityIds.push(own.entityId);
    }

    const waterfall = own.entityId === 'restaurant'
      ? computeRestaurantWaterfall({
          entityId: own.entityId,
          operatingMode: operatingModeState === 'AUTONOMOUS' ? 'AUTONOMOUS' : operatingModeState === 'OWNER_OPERATED' ? 'OWNER_OPERATED' : 'MANAGER_OPERATED',
          salesRevenueUsd: 45_000 * Math.max(1, own.unitsOwned),
          retainedEarningsReservePct: cfg?.retainedEarningsReservePct ?? 20,
          requestedDistributionUsd: 45_000 * Math.max(1, own.unitsOwned),
        })
      : null;

    return {
      entityId: own.entityId,
      businessName: own.businessName,
      sectorId: own.sectorId,
      unitsOwned: own.unitsOwned,
      ownershipPct: own.ownershipPct,
      ownershipStatus: own.status,
      effectiveFrom: own.effectiveFrom,
      operatingModeState,
      activeManager,
      pendingManager,
      managerGap: operatingModeState === 'MANAGER_GAP',
      coiTier,
      coiCaseStatus: entityConflict?.status ?? null,
      coiRecusalRequired: Boolean(entityConflict?.recusalRequired),
      monthlyRevenueEstimateUsd: waterfall?.salesRevenueUsd ?? 0,
      distributableEstimateUsd: waterfall?.distributableProfitUsd ?? 0,
    };
  });

  // 6. Profile Visibility Predicates
  const isDualRole = hasActiveEmployment && hasActiveOwnership;
  const showEmployeeProfile = hasActiveEmployment || hasEmploymentHistory;
  const showOwnerProfile = hasActiveOwnership || hasOwnershipHistory;
  const showExecutiveProfile = hasActiveExecutiveAppointment;

  const availableContexts: DualRoleProfileContext[] = [];
  if (showEmployeeProfile && (isDualRole || !hasActiveOwnership)) availableContexts.push('employee');
  if (showOwnerProfile) availableContexts.push('owner');
  if (showExecutiveProfile) availableContexts.push('executive');
  if (availableContexts.length === 0) availableContexts.push('employee');

  const showDualRoleSwitcher = availableContexts.length >= 2;
  const defaultProfileContext: DualRoleProfileContext = isDualRole
    ? 'employee'
    : showExecutiveProfile
      ? 'executive'
      : showOwnerProfile
        ? 'owner'
        : 'employee';

  // 7. Authorization Matrix (visibility != permission)
  const permissions: DualRolePermissions = {
    canViewEmployeeRecords: showEmployeeProfile,
    canViewBusinessOwnership: showOwnerProfile,
    canViewFinancialReports: showOwnerProfile || showExecutiveProfile,
    canManageOperatingMode: hasActiveOwnership,
    canAppointManager: hasActiveOwnership,
    canRevokeManager: hasActiveOwnership,
    canSubmitCoiDisclosure: hasActiveEmployment && hasActiveOwnership,
    canAccessExecutiveControls: hasActiveExecutiveAppointment,
    canAuthorizeDistribution: hasActiveOwnership && blockedByRedCoiEntityIds.length < activeOwnedMap.size,
    blockedByRedCoiEntityIds,
  };

  return {
    hasActiveEmployment,
    hasEmploymentHistory,
    employmentLifecycleState: lifecycle,
    hasActiveOwnership,
    hasOwnershipHistory,
    hasActiveManagementAppointment,
    hasActiveExecutiveAppointment,
    hasUnresolvedCOI,
    isDualRole,
    showEmployeeProfile,
    showOwnerProfile,
    showExecutiveProfile,
    showDualRoleSwitcher,
    defaultProfileContext,
    availableContexts,
    businesses,
    activeExecutiveAppointments: explicitExecAppointments,
    permissions,
    pendingSyncCount: policy.outbox.filter((c) => c.syncStatus === 'PENDING_SYNC').length,
  };
}
