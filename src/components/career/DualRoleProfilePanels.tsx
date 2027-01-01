import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  CalendarClock,
  Crown,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type { GameState, NavTab } from '../../engine/types';
import {
  detectDualRoleScheduleConflict,
  evaluateDualRoleProfileState,
} from '../../engine/workforcePolicy/dualRoleEngine';
import type {
  DualRoleOperatingModeState,
  DualRoleProfileContext,
  ManagerKind,
} from '../../engine/workforcePolicy/dualRoleTypes';
import { getWorldTimeSnapshot } from '../../engine/worldTime';
import { getTxtCareerAnalytics } from '../../engine/career';
import { LuxuryButton } from '../ui/LuxuryButton';

export interface DualRoleHandlers {
  onAppointManager: (input: {
    entityId: string;
    managerName: string;
    managerKind: ManagerKind;
    monthlyCompensationUsd: number;
  }) => void;
  onRevokeManager: (appointmentId: string, status: 'REVOKED' | 'RESIGNED') => void;
  onChangeOperatingMode: (
    entityId: string,
    targetMode: DualRoleOperatingModeState,
    automationLevel?: number
  ) => void;
  onGrantExecutiveAppointment: (input: {
    entityId: string;
    appointingEntityName: string;
    executiveTitle: string;
    financialApprovalLimitUsd: number;
  }) => void;
  onTerminateExecutiveAppointment: (appointmentId: string) => void;
  onOpenCareerTab: (tab: 'floor' | 'business-income' | 'exit') => void;
  onNavigate?: (tab: NavTab) => void;
}

const fmtWhole = (n: number) => `$${Math.max(0, Math.round(n)).toLocaleString('en-US')}`;

const MODE_LABEL: Record<DualRoleOperatingModeState, { text: string; tone: string }> = {
  OWNER_OPERATED: { text: 'Owner-Operated', tone: 'text-[var(--accent-gold-bright)]' },
  MANAGER_APPOINTMENT_PENDING: { text: 'Manager Pending', tone: 'text-[var(--status-warning)]' },
  MANAGER_OPERATED: { text: 'Manager-Operated', tone: 'text-[var(--status-success)]' },
  MANAGER_GAP: { text: 'Manager Gap', tone: 'text-[var(--status-danger)]' },
  AUTONOMOUS: { text: 'Autonomous', tone: 'text-[var(--accent-gold-bright)]' },
};

const COI_BADGE: Record<string, { text: string; cls: string }> = {
  GREEN: { text: 'GREEN · Cleared', cls: 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success)]' },
  AMBER: { text: 'AMBER · Review', cls: 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning)]' },
  RED: { text: 'RED · Recusal', cls: 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)]' },
  UNASSESSED: { text: 'Unassessed', cls: 'border-[var(--status-neutral-border)] bg-[var(--status-neutral-bg)] text-[var(--text-muted)]' },
};

export function DualRoleProfileShell({
  state,
  handlers,
  employeeView,
  executiveView,
}: {
  state: GameState;
  handlers: DualRoleHandlers;
  employeeView: React.ReactNode;
  executiveView: React.ReactNode;
}) {
  const nowMs = getWorldTimeSnapshot(state.worldTime).calendarTimestamp;
  const dual = useMemo(() => evaluateDualRoleProfileState(state, nowMs), [state, nowMs]);
  const [context, setContext] = useState<DualRoleProfileContext>('employee');

  // If context becomes unavailable (e.g., executive appointment revoked), fall back safely (read-only).
  const activeContext: DualRoleProfileContext =
    context === 'executive' && !dual.showExecutiveProfile
      ? 'owner'
      : context === 'owner' && !dual.showOwnerProfile
        ? 'employee'
        : context;

  const switcherItems: Array<{
    id: DualRoleProfileContext;
    label: string;
    detail: string;
    icon: typeof UserRound;
    enabled: boolean;
    lockedReason?: string;
  }> = [
    {
      id: 'employee',
      label: 'Employee Profile',
      detail: 'TWENTY 8 Career & Skills',
      icon: Briefcase,
      enabled: dual.showEmployeeProfile,
    },
    {
      id: 'owner',
      label: 'Business Owner Profile',
      detail: `${dual.businesses.length} Owned Entit${dual.businesses.length === 1 ? 'y' : 'ies'}`,
      icon: Building2,
      enabled: dual.showOwnerProfile,
    },
    {
      id: 'executive',
      label: 'Executive Profile',
      detail: dual.showExecutiveProfile ? 'Explicit Appointment Active' : 'Requires Appointment',
      icon: dual.showExecutiveProfile ? Crown : Lock,
      enabled: dual.showExecutiveProfile,
      lockedReason: 'Ownership alone does not activate Executive Profile.',
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-3.5 pb-4">
      {/* Dual-Role Header Strip (Read-Only Context Switcher) */}
      <section
        aria-label="Dual-role relationship switcher"
        className="border border-[var(--border-gold)] bg-[var(--bg-surface)] p-3.5 sm:p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[var(--accent-gold-bright)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Dual-Role Identity · Active Employee &amp; Business Owner</span>
              {dual.pendingSyncCount > 0 && (
                <span className="border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-1.5 py-0.5 text-[var(--status-warning)]">
                  {dual.pendingSyncCount} Pending Sync
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Employment, ownership, management, and executive appointments operate independently. Switching context is read-only and triggers zero ledger mutations.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <LuxuryButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handlers.onOpenCareerTab('business-income')}
              className="min-h-9 whitespace-nowrap"
            >
              <span>Business &amp; Income</span>
            </LuxuryButton>
            <LuxuryButton
              type="button"
              variant="obsidian"
              size="sm"
              onClick={() => handlers.onOpenCareerTab('exit')}
              className="min-h-9 border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger)] whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Resign TXT</span>
            </LuxuryButton>
          </div>
        </div>

        <nav aria-label="Dual-role profile contexts" className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {switcherItems.map((item) => {
            const Icon = item.icon;
            const active = activeContext === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.enabled}
                aria-current={active ? 'page' : undefined}
                title={item.lockedReason}
                onClick={() => {
                  if (item.enabled) setContext(item.id);
                }}
                className={
                  'flex min-h-12 items-center gap-2.5 border px-3 py-2 text-left transition-colors ' +
                  (active
                    ? 'cursor-pointer border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/12 text-[var(--accent-champagne)]'
                    : item.enabled
                      ? 'cursor-pointer border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                      : 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-inset)]/50 text-[var(--text-muted)] opacity-70')
                }
              >
                <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold-soft)]" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{item.label}</span>
                  <span className="block truncate text-[10px] text-[var(--text-muted)]">{item.detail}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </section>

      {activeContext === 'employee' && employeeView}

      {activeContext === 'owner' && (
        <BusinessOwnerProfilePanel state={state} dual={dual} handlers={handlers} />
      )}

      {activeContext === 'executive' && dual.showExecutiveProfile && executiveView}
    </div>
  );
}

function BusinessOwnerProfilePanel({
  state,
  dual,
  handlers,
}: {
  state: GameState;
  dual: ReturnType<typeof evaluateDualRoleProfileState>;
  handlers: DualRoleHandlers;
}) {
  const analytics = useMemo(() => getTxtCareerAnalytics(state), [state]);
  const [managerName, setManagerName] = useState('A. Pratama (GM)');
  const [managerCost, setManagerCost] = useState(4500);
  const [execTitle, setExecTitle] = useState('Managing Director');

  const clock = getWorldTimeSnapshot(state.worldTime);
  const scheduleCheck = useMemo(() => {
    const intervals = [
      {
        kind: 'EMPLOYMENT_SHIFT' as const,
        label: `TWENTY 8 Shift (${analytics.shiftSlot.windowLabel})`,
        entityId: 'twenty8',
        startMinuteOfDay: analytics.shiftSlot.scheduledMinute,
        endMinuteOfDay: analytics.shiftSlot.scheduledMinute + 480,
        dayNumber: clock.dayNumber,
        exclusivePhysicalPresence: true,
      },
      ...dual.businesses
        .filter((b) => b.operatingModeState === 'OWNER_OPERATED')
        .map((b) => ({
          kind: 'DIRECT_BUSINESS_LABOR' as const,
          label: `${b.businessName} Floor Operations`,
          entityId: b.entityId,
          startMinuteOfDay: analytics.shiftSlot.scheduledMinute,
          endMinuteOfDay: analytics.shiftSlot.scheduledMinute + 180,
          dayNumber: clock.dayNumber,
          exclusivePhysicalPresence: true,
        })),
      {
        kind: 'GOVERNANCE_REVIEW' as const,
        label: 'Weekly Owner Financial Review',
        entityId: dual.businesses[0]?.entityId ?? 'restaurant',
        startMinuteOfDay: analytics.shiftSlot.scheduledMinute,
        endMinuteOfDay: analytics.shiftSlot.scheduledMinute + 30,
        dayNumber: clock.dayNumber,
        exclusivePhysicalPresence: false,
      },
    ];
    return detectDualRoleScheduleConflict(intervals);
  }, [analytics.shiftSlot, clock.dayNumber, dual.businesses]);

  return (
    <div className="space-y-4">
      {/* Four Independent Relationships Summary */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">1 · Employment</div>
          <div className="mt-1 text-sm font-semibold text-[var(--status-success)]">
            {dual.hasActiveEmployment ? 'ACTIVE' : dual.employmentLifecycleState}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            {analytics.level.title} · Grade {analytics.career.level}
          </div>
        </div>
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">2 · Ownership</div>
          <div className="mt-1 text-sm font-semibold text-[var(--accent-gold-bright)]">
            {dual.businesses.length} Active Entit{dual.businesses.length === 1 ? 'y' : 'ies'}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Preserved independently of TXT
          </div>
        </div>
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">3 · Management</div>
          <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {dual.hasActiveManagementAppointment ? 'Manager Assigned' : 'No Manager'}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Explicit appointment required
          </div>
        </div>
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">4 · Executive</div>
          <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
            {dual.hasActiveExecutiveAppointment ? 'Appointed' : 'Not Appointed'}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Ownership ≠ Executive Title
          </div>
        </div>
      </section>

      {/* Schedule Conflict Diagnostic */}
      <section
        className={`flex flex-wrap items-start justify-between gap-3 border p-3.5 text-xs ${
          scheduleCheck.hasConflict
            ? 'border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
        }`}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {scheduleCheck.hasConflict ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
          ) : (
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success)]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className="font-semibold text-[var(--text-primary)]">
              {scheduleCheck.hasConflict
                ? 'Exclusive Work Schedule Conflict Detected'
                : 'Schedule Compatible · Non-Exclusive Governance Permitted'}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {scheduleCheck.reason ??
                'Delegated or autonomous operations do not collide with your TWENTY 8 shift. Governance reviews never record TXT attendance.'}
            </p>
          </div>
        </div>
        <LuxuryButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => handlers.onOpenCareerTab('floor')}
          className="min-h-9 whitespace-nowrap"
        >
          <span>Open Shift Floor</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </LuxuryButton>
      </section>

      {/* Multi-Business Ownership Portfolio */}
      <section className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
              <Building2 className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Business Ownership Portfolio</span>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Entity-specific ownership, operating mode state machine, manager appointments, and contextual COI assessments.
            </p>
          </div>
          {handlers.onNavigate && (
            <LuxuryButton
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handlers.onNavigate?.('empire')}
              className="min-h-9 whitespace-nowrap"
            >
              <span>Open Empire</span>
            </LuxuryButton>
          )}
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {dual.businesses.map((biz) => {
            const modeMeta = MODE_LABEL[biz.operatingModeState];
            const coiMeta = COI_BADGE[biz.coiTier] ?? COI_BADGE.UNASSESSED;
            return (
              <div key={biz.entityId} className="space-y-3 py-3.5 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">{biz.businessName}</span>
                      <span className="font-mono text-[11px] text-[var(--accent-gold-bright)]">
                        {biz.ownershipPct}% Ownership · {biz.unitsOwned} unit{biz.unitsOwned === 1 ? '' : 's'}
                      </span>
                      <span className={`font-semibold ${modeMeta.tone}`}>{modeMeta.text}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Manager: {biz.activeManager ? `${biz.activeManager.managerName} (${fmtWhole(biz.activeManager.monthlyCompensationUsd)}/mo)` : biz.pendingManager ? `Pending: ${biz.pendingManager.managerName}` : 'Unassigned'}
                      {biz.monthlyRevenueEstimateUsd > 0 && (
                        <>
                          {' · '}Est. Revenue {fmtWhole(biz.monthlyRevenueEstimateUsd)} (Excluded from Personal Savings)
                          {' · '}Est. Distributable {fmtWhole(biz.distributableEstimateUsd)}
                        </>
                      )}
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${coiMeta.cls}`}>
                    <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                    <span>{coiMeta.text}</span>
                  </span>
                </div>

                {biz.managerGap && (
                  <div className="flex items-center gap-2 border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-[11px] text-[var(--status-danger)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>MANAGER_GAP active: business entity remains intact. Appoint a replacement manager or switch operating mode.</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {biz.activeManager ? (
                    <button
                      type="button"
                      onClick={() => handlers.onRevokeManager(biz.activeManager!.appointmentId, 'RESIGNED')}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 text-[11px] font-medium text-[var(--status-danger)] hover:bg-[var(--bg-elevated)]"
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Record Manager Resignation</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={managerName}
                        onChange={(e) => setManagerName(e.target.value)}
                        aria-label="Manager name"
                        className="min-h-9 w-40 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 text-xs text-[var(--text-primary)]"
                      />
                      <input
                        type="number"
                        min={0}
                        value={managerCost}
                        onChange={(e) => setManagerCost(Math.max(0, Number(e.target.value) || 0))}
                        aria-label="Manager monthly cost USD"
                        className="min-h-9 w-24 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 font-mono text-xs text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handlers.onAppointManager({
                            entityId: biz.entityId,
                            managerName,
                            managerKind: 'HIRED_MANAGER',
                            monthlyCompensationUsd: managerCost,
                          })
                        }
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2.5 text-[11px] font-medium text-[var(--status-success)] hover:border-[var(--status-success)]"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Appoint Manager</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handlers.onChangeOperatingMode(biz.entityId, 'OWNER_OPERATED')}
                    className="min-h-9 cursor-pointer border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]"
                  >
                    Set Owner-Operated
                  </button>
                  <button
                    type="button"
                    onClick={() => handlers.onChangeOperatingMode(biz.entityId, 'MANAGER_OPERATED')}
                    className="min-h-9 cursor-pointer border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]"
                  >
                    Set Manager-Operated
                  </button>
                  <button
                    type="button"
                    onClick={() => handlers.onChangeOperatingMode(biz.entityId, 'AUTONOMOUS', 1)}
                    className="min-h-9 cursor-pointer border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]"
                  >
                    Set Autonomous
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Explicit Executive Appointment Governance Card */}
      <section className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Crown className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Executive Appointment Governance</span>
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              100% business ownership never activates Executive Profile automatically. Issue an explicit appointment if authorized.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            {dual.showExecutiveProfile ? (
              <><UserCheck className="h-4 w-4 text-[var(--status-success)]" aria-hidden="true" /> <span>Executive Profile Unlocked</span></>
            ) : (
              <><Lock className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" /> <span>No Active Executive Appointment</span></>
            )}
          </span>
        </div>

        {dual.activeExecutiveAppointments.length > 0 ? (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
            {dual.activeExecutiveAppointments.map((exec) => (
              <div key={exec.appointmentId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-mono font-semibold text-[var(--accent-gold-bright)]">{exec.appointmentId}</span>
                  <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                  <span className="font-medium text-[var(--text-primary)]">{exec.executiveTitle}</span>
                  <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-secondary)]">{exec.appointingEntityName}</span>
                  <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-muted)]">Limit {fmtWhole(exec.financialApprovalLimitUsd)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handlers.onTerminateExecutiveAppointment(exec.appointmentId)}
                  className="min-h-8 cursor-pointer border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 text-[11px] text-[var(--status-danger)] hover:bg-[var(--bg-elevated)]"
                >
                  Terminate Appointment
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
            <input
              type="text"
              value={execTitle}
              onChange={(e) => setExecTitle(e.target.value)}
              aria-label="Executive appointment title"
              className="min-h-9 w-52 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() =>
                handlers.onGrantExecutiveAppointment({
                  entityId: dual.businesses[0]?.entityId ?? 'restaurant',
                  appointingEntityName: dual.businesses[0]?.businessName ?? 'Personal Restaurant Enterprise',
                  executiveTitle: execTitle,
                  financialApprovalLimitUsd: 25_000,
                })
              }
              className="min-h-9 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10 px-3 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/20"
            >
              Authorize Executive Appointment
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
