import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  FileCheck2,
  LogOut,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  RESTAURANT_OPERATING_MODE_PRESETS,
  getRulePackForJurisdiction,
} from '../../engine/workforcePolicy/policyRulePacks';
import {
  buildPlayerEconomicIncomeSummary,
  computeRestaurantWaterfall,
  normalizeWorkforcePolicyState,
} from '../../engine/workforcePolicy/policyEngine';
import type {
  ConflictRiskTier,
  EmployerRelationshipKind,
  OutsideBusinessRole,
  PlayerLeaveType,
  RestaurantOperatingMode,
  WorkforcePolicyState,
} from '../../engine/workforcePolicy/policyTypes';
import type { GameState } from '../../engine/types';
import { toNumberClamped } from '../../engine/bigNum';
import { getPersonalFundsBalance } from '../../engine/finance/core';
import { getWorldTimeSnapshot } from '../../engine/worldTime';

export interface WorkforcePolicyHandlers {
  onSubmitLeave: (input: {
    leaveType: PlayerLeaveType;
    startDateIso: string;
    endDateIso: string;
    days: number;
    reason: string;
  }) => void;
  onDecideLeave: (requestId: string, decision: 'APPROVED' | 'REJECTED') => void;
  onCreateOvertime: (input: { workDateIso: string; hoursRequested: number; reason: string }) => void;
  onConsentOvertime: (orderId: string, consented: boolean) => void;
  onApproveOvertime: (orderId: string) => void;
  onPreparePayroll: (periodKey: string, bonusUsd: number) => void;
  onAdvancePayroll: (runId: string, target: 'REVIEWED' | 'APPROVED') => void;
  onSettlePayroll: (runId: string) => void;
  onBuyRestaurantKeepJob: () => void;
  onSetRestaurantMode: (mode: RestaurantOperatingMode, reservePct: number) => void;
  onSubmitDisclosure: (input: {
    entityName: string;
    industry: string;
    ownershipPct: number;
    role: OutsideBusinessRole;
    weeklyHours: number;
    employerRelation: EmployerRelationshipKind;
    hasProcurementInfluence: boolean;
    usesEmployerAssets: boolean;
    competesWithEmployer: boolean;
    proposedMitigation: string;
  }) => void;
  onSimulateVendorBid: (entityId: string) => void;
  onSubmitResignation: (input: { reason: string; requestEarlyRelease: boolean }) => void;
  onDecideEarlyRelease: (caseId: string, approved: boolean) => void;
  onCompleteOffboarding: (caseId: string) => void;
  onMarkOutboxSynced: () => void;
}

const fmtWhole = (n: number) => `$${Math.max(0, Math.round(n)).toLocaleString('en-US')}`;

const RISK_LABEL: Record<ConflictRiskTier, { text: string; colorClass: string }> = {
  GREEN: { text: 'Green · Low Concern', colorClass: 'text-[var(--status-success)]' },
  AMBER: { text: 'Amber · Review Required', colorClass: 'text-[var(--status-warning)]' },
  RED: { text: 'Red · Conflict / Recusal', colorClass: 'text-[var(--status-danger)]' },
};

function useResolvedPolicy(state: GameState): WorkforcePolicyState {
  return useMemo(() => {
    const nowMs = getWorldTimeSnapshot(state.worldTime).calendarTimestamp;
    return normalizeWorkforcePolicyState(
      state.workforcePolicy,
      nowMs,
      state.career?.jurisdictionId ?? 'GLOBAL-REF',
      state.career?.status
    );
  }, [state.workforcePolicy, state.worldTime, state.career?.jurisdictionId, state.career?.status]);
}

export function LeaveOvertimePanel({
  state,
  handlers,
}: {
  state: GameState;
  handlers: WorkforcePolicyHandlers;
}) {
  const policy = useResolvedPolicy(state);
  const pack = getRulePackForJurisdiction(policy.activeContract?.jurisdictionId);
  const todayIso = new Date(getWorldTimeSnapshot(state.worldTime).calendarTimestamp).toISOString().slice(0, 10);

  const [leaveType, setLeaveType] = useState<PlayerLeaveType>('annual');
  const [leaveDays, setLeaveDays] = useState(2);
  const [leaveReason, setLeaveReason] = useState('Scheduled personal rest');
  const [otHours, setOtHours] = useState(2);
  const [otReason, setOtReason] = useState('Peak fulfillment coverage');
  const [periodKey, setPeriodKey] = useState(todayIso.slice(0, 7));
  const [bonusUsd, setBonusUsd] = useState(0);

  const corporateCashUsd = Math.floor(Math.max(0, toNumberClamped(state.cash)));
  const pendingOutbox = policy.outbox.filter((c) => c.syncStatus === 'PENDING_SYNC').length;

  return (
    <div className="space-y-4">
      {/* Rule Pack Authority Summary */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Working Hours, Leave & Overtime Policy
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {pack.label} · Effective {pack.effectiveDate} · Max {pack.workingHours.maxWeeklyHours}h/wk · Break {pack.workingHours.breakMinutesAfter4Hours}m after 4h
            </p>
          </div>
          {pendingOutbox > 0 && (
            <button
              type="button"
              onClick={handlers.onMarkOutboxSynced}
              className="min-h-9 cursor-pointer border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold-bright)] transition-colors hover:border-[var(--accent-gold-bright)] whitespace-nowrap"
            >
              Sync Outbox ({pendingOutbox})
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
          Source: {pack.overtime.citation.sourceRef} — {pack.overtime.citation.note}
        </p>
      </section>

      {/* Leave Balances + Request */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <CalendarClock className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Leave Ledger & Balances</span>
            </h4>
            <span className="text-[11px] text-[var(--text-muted)]">Deducted on approval only</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-1.5 font-medium">Type</th>
                  <th className="py-1.5 text-right font-medium">Accrued</th>
                  <th className="py-1.5 text-right font-medium">Pending</th>
                  <th className="py-1.5 text-right font-medium">Used</th>
                  <th className="py-1.5 text-right font-medium">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {policy.leaveBalances.map((b) => {
                  const avail = Math.max(0, b.accruedDays - b.usedDays - b.pendingDays);
                  return (
                    <tr key={b.leaveType}>
                      <td className="py-1.5 capitalize text-[var(--text-primary)]">{b.leaveType.replace('_', ' ')}</td>
                      <td className="py-1.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">{b.accruedDays}d</td>
                      <td className="py-1.5 text-right font-mono tabular-nums text-[var(--led-warning)]">{b.pendingDays}d</td>
                      <td className="py-1.5 text-right font-mono tabular-nums text-[var(--text-muted)]">{b.usedDays}d</td>
                      <td className="py-1.5 text-right font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)]">{avail}d</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-3">
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as PlayerLeaveType)}
              aria-label="Leave type"
              className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
            >
              {policy.leaveBalances.map((b) => (
                <option key={b.leaveType} value={b.leaveType}>
                  {b.leaveType.replace('_', ' ')}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={30}
              value={leaveDays}
              onChange={(e) => setLeaveDays(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Leave days"
              className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() =>
                handlers.onSubmitLeave({
                  leaveType,
                  startDateIso: todayIso,
                  endDateIso: todayIso,
                  days: leaveDays,
                  reason: leaveReason,
                })
              }
              className="min-h-10 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10 px-3 text-xs font-semibold text-[var(--accent-gold-bright)] transition-colors hover:bg-[var(--accent-gold-bright)]/20 whitespace-nowrap"
            >
              Submit Leave
            </button>
          </div>
          <input
            type="text"
            value={leaveReason}
            onChange={(e) => setLeaveReason(e.target.value)}
            placeholder="Reason for leave request"
            aria-label="Reason for leave request"
            className="min-h-9 w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          />

          {policy.leaveRequests.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              {policy.leaveRequests.slice(0, 4).map((req) => (
                <div key={req.requestId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-medium text-[var(--text-primary)]">{req.requestId}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="capitalize text-[var(--text-secondary)]">{req.leaveType.replace('_', ' ')} ({req.days}d)</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--accent-gold-bright)]">{req.status}</span>
                  </div>
                  {req.status === 'SUBMITTED' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlers.onDecideLeave(req.requestId, 'APPROVED')}
                        className="cursor-pointer border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2 py-1 text-[11px] font-medium text-[var(--status-success)] hover:border-[var(--status-success)]"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handlers.onDecideLeave(req.requestId, 'REJECTED')}
                        className="cursor-pointer border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2 py-1 text-[11px] font-medium text-[var(--status-danger)] hover:bg-[var(--bg-elevated)]"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Digital Overtime Orders */}
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Clock3 className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Digital Overtime Orders</span>
            </h4>
            <span className="text-[11px] text-[var(--text-muted)]">
              Cap {pack.overtime.maxDailyHours}h/day · {pack.overtime.maxWeeklyHours}h/wk
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Written manager order and explicit employee consent are both required. Overtime pay is monetary payroll, never Performance Points.
          </p>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="number"
              min={1}
              max={pack.overtime.maxDailyHours}
              value={otHours}
              onChange={(e) => setOtHours(Math.max(1, Number(e.target.value) || 1))}
              aria-label="Overtime hours"
              className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 font-mono text-xs tabular-nums text-[var(--text-primary)]"
            />
            <input
              type="text"
              value={otReason}
              onChange={(e) => setOtReason(e.target.value)}
              placeholder="Work reason"
              aria-label="Overtime reason"
              className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => handlers.onCreateOvertime({ workDateIso: todayIso, hoursRequested: otHours, reason: otReason })}
              className="min-h-10 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10 px-3 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/20 whitespace-nowrap"
            >
              Issue Order
            </button>
          </div>

          {policy.overtimeOrders.length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-muted)]">No digital overtime orders yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
              {policy.overtimeOrders.slice(0, 5).map((ot) => (
                <div key={ot.orderId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{ot.orderId}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">{ot.hoursRequested}h</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">{fmtWhole(ot.calculatedOvertimePayUsd)}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">{ot.status.replace('_', ' ')}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {ot.status === 'PENDING_CONSENT' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handlers.onConsentOvertime(ot.orderId, true)}
                          className="cursor-pointer border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2 py-1 text-[11px] font-medium text-[var(--status-success)] hover:border-[var(--status-success)]"
                        >
                          Consent
                        </button>
                        <button
                          type="button"
                          onClick={() => handlers.onConsentOvertime(ot.orderId, false)}
                          className="cursor-pointer border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2 py-1 text-[11px] font-medium text-[var(--status-danger)] hover:bg-[var(--bg-elevated)]"
                        >
                          Decline
                        </button>
                      </>
                    )}
                    {ot.status === 'PENDING_APPROVAL' && (
                      <button
                        type="button"
                        onClick={() => handlers.onApproveOvertime(ot.orderId)}
                        className="cursor-pointer border border-[var(--accent-gold-bright)] px-2 py-1 text-[11px] font-medium text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/15"
                      >
                        Approve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Formal Monthly Payroll Pipeline */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <FileCheck2 className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Monthly Corporate Payroll Pipeline</span>
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Corporate Cash {fmtWhole(corporateCashUsd)} · Unpaid Liability {fmtWhole(policy.payrollLiabilityUsd)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={periodKey}
              onChange={(e) => setPeriodKey(e.target.value)}
              aria-label="Payroll period"
              className="min-h-9 w-24 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 font-mono text-xs tabular-nums text-[var(--text-primary)]"
            />
            <input
              type="number"
              min={0}
              value={bonusUsd}
              onChange={(e) => setBonusUsd(Math.max(0, Number(e.target.value) || 0))}
              placeholder="Bonus USD"
              aria-label="Approved bonus USD"
              className="min-h-9 w-28 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 font-mono text-xs tabular-nums text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={() => handlers.onPreparePayroll(periodKey, bonusUsd)}
              className="min-h-9 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10 px-3 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/20 whitespace-nowrap"
            >
              Calculate Payroll
            </button>
          </div>
        </div>

        {policy.payrollRuns.length === 0 ? (
          <p className="py-3 text-xs text-[var(--text-muted)]">
            No monthly payroll runs generated yet. Unfunded runs record a liability instead of minting money.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                  <th className="py-2 pr-3 font-medium whitespace-nowrap">Run / Period</th>
                  <th className="px-2.5 py-2 text-right font-medium whitespace-nowrap">Gross</th>
                  <th className="px-2.5 py-2 text-right font-medium whitespace-nowrap">OT</th>
                  <th className="px-2.5 py-2 text-right font-medium whitespace-nowrap">Deductions</th>
                  <th className="px-2.5 py-2 text-right font-medium whitespace-nowrap">Net Pay</th>
                  <th className="px-3 py-2 font-medium whitespace-nowrap">Status</th>
                  <th className="py-2 pl-2.5 text-right font-medium whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {policy.payrollRuns.slice(0, 6).map((run) => (
                  <tr key={run.runId}>
                    <td className="py-2 pr-3 font-mono text-[var(--text-primary)] whitespace-nowrap">{run.periodKey}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">{fmtWhole(run.grossCashUsd)}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">{fmtWhole(run.overtimePayUsd)}</td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--text-muted)] whitespace-nowrap">{fmtWhole(run.statutoryDeductionsUsd + run.authorizedDeductionsUsd)}</td>
                    <td className="px-2.5 py-2 text-right font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)] whitespace-nowrap">{fmtWhole(run.netPayUsd)}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)] whitespace-nowrap">{run.status.replace('_', ' ')}</td>
                    <td className="py-2 pl-2.5 text-right whitespace-nowrap">
                      {run.status === 'CALCULATED' && (
                        <button
                          type="button"
                          onClick={() => handlers.onAdvancePayroll(run.runId, 'REVIEWED')}
                          className="cursor-pointer border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--accent-gold-bright)]"
                        >
                          Review
                        </button>
                      )}
                      {run.status === 'REVIEWED' && (
                        <button
                          type="button"
                          onClick={() => handlers.onAdvancePayroll(run.runId, 'APPROVED')}
                          className="cursor-pointer border border-[var(--accent-gold-bright)] px-2 py-1 text-[11px] text-[var(--accent-gold-bright)]"
                        >
                          Approve
                        </button>
                      )}
                      {(run.status === 'APPROVED' || run.status === 'FUNDING_FAILED') && (
                        <button
                          type="button"
                          onClick={() => handlers.onSettlePayroll(run.runId)}
                          className="cursor-pointer border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2 py-1 text-[11px] font-medium text-[var(--status-success)] hover:border-[var(--status-success)]"
                        >
                          Settle
                        </button>
                      )}
                      {run.status === 'RECONCILED' && (
                        <span className="font-mono text-[11px] text-[var(--status-success)]">{run.paymentReference}</span>
                      )}
                      {run.status === 'REVERSED' && (
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">REVERSED</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function OutsideBusinessIncomePanel({
  state,
  handlers,
}: {
  state: GameState;
  handlers: WorkforcePolicyHandlers;
}) {
  const policy = useResolvedPolicy(state);
  const ownsRestaurant = (state.businesses.restaurant?.owned ?? 0) > 0;
  const activeMode: RestaurantOperatingMode =
    policy.restaurantConfigs.restaurant?.operatingMode ?? 'MANAGER_OPERATED';
  const reservePct = policy.restaurantConfigs.restaurant?.retainedEarningsReservePct ?? 20;

  const [entityName, setEntityName] = useState('Sovereign Bistro');
  const [industry, setIndustry] = useState('Food & Beverage');
  const [ownershipPct, setOwnershipPct] = useState(100);
  const [role, setRole] = useState<OutsideBusinessRole>('ACTIVE_OWNER');
  const [weeklyHours, setWeeklyHours] = useState(6);
  const [relation, setRelation] = useState<EmployerRelationshipKind>('NONE');
  const [procurement, setProcurement] = useState(false);
  const [usesAssets, setUsesAssets] = useState(false);
  const [competes, setCompetes] = useState(false);
  const [mitigation, setMitigation] = useState('Separate ledger, dedicated manager, non-overlapping schedule.');

  const sampleRevenueUsd = ownsRestaurant ? 45_000 : 25_000;
  const waterfall = useMemo(
    () =>
      computeRestaurantWaterfall({
        entityId: 'restaurant',
        operatingMode: activeMode,
        salesRevenueUsd: sampleRevenueUsd,
        retainedEarningsReservePct: reservePct,
        requestedDistributionUsd: sampleRevenueUsd,
      }),
    [activeMode, reservePct, sampleRevenueUsd]
  );

  const incomeSummary = useMemo(() => {
    const personalSavingsUsd = toNumberClamped(getPersonalFundsBalance(state.personalFinance));
    return buildPlayerEconomicIncomeSummary({
      personalSavingsUsd,
      transactions: state.personalFinance.transactions.map((t) => ({
        sourceType: t.sourceType,
        direction: t.direction,
        amountUsd: toNumberClamped(t.amount),
      })),
      restaurantGrossRevenueUsd: ownsRestaurant ? waterfall.salesRevenueUsd : 0,
      restaurantDistributableProfitUsd: ownsRestaurant ? waterfall.distributableProfitUsd : 0,
      executiveProfileEligible: Object.values(state.businesses).some((b) => b.owned > 0),
    });
  }, [state.personalFinance, state.businesses, ownsRestaurant, waterfall]);

  return (
    <div className="space-y-4">
      {/* Consolidated Player Economic Profile (Read-Only Aggregator) */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Wallet className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Player Economic Profile · Multiple Income Ledger Summary</span>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Read-only aggregator · Underlying Personal, TWENTY 8 Corporate, Restaurant, and Investment ledgers remain strictly separated.
            </p>
          </div>
          {!ownsRestaurant && state.career?.status === 'ACTIVE' && (
            <button
              type="button"
              onClick={handlers.onBuyRestaurantKeepJob}
              className="min-h-10 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/15 px-3.5 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/25 whitespace-nowrap"
            >
              Buy Restaurant & Keep Job
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="text-[11px] text-[var(--text-muted)]">Employment Salary</div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {fmtWhole(incomeSummary.employmentSalaryReceivedUsd)}
            </div>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="text-[11px] text-[var(--text-muted)]">Owner Dividends / Draws</div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--accent-gold-bright)]">
              {fmtWhole(incomeSummary.ownerSalaryReceivedUsd + incomeSummary.ownerDividendReceivedUsd + incomeSummary.ownerDrawReceivedUsd)}
            </div>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="text-[11px] text-[var(--text-muted)]">Freelance & Creator</div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {fmtWhole(incomeSummary.freelanceIncomeReceivedUsd + incomeSummary.creatorIncomeReceivedUsd)}
            </div>
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2">
            <div className="text-[11px] text-[var(--text-muted)]">Restaurant Gross (Excluded)</div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-secondary)]">
              {fmtWhole(incomeSummary.restaurantGrossRevenueUsd)}
            </div>
          </div>
        </div>
      </section>

      {/* Restaurant Operating Mode & Waterfall */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Building2 className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Restaurant Operations & Accounting Waterfall</span>
            </h4>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Revenue ≠ Net Profit ≠ Owner Distribution · Illustrative monthly model for selected operating mode.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(Object.keys(RESTAURANT_OPERATING_MODE_PRESETS) as RestaurantOperatingMode[]).map((mode) => {
            const preset = RESTAURANT_OPERATING_MODE_PRESETS[mode];
            const active = activeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => handlers.onSetRestaurantMode(mode, reservePct)}
                className={`cursor-pointer border p-3 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--text-muted)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">{preset.label}</div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--accent-gold-bright)]">
                  Mgr {fmtWhole(preset.managerMonthlyCostUsd)}/mo · {preset.ownerWeeklyHours}h/wk owner
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">{preset.description}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Revenue</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">{fmtWhole(waterfall.salesRevenueUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">COGS</div>
            <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">-{fmtWhole(waterfall.cogsUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Staff & Mgr</div>
            <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">-{fmtWhole(waterfall.staffPayrollUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">OPEX</div>
            <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">-{fmtWhole(waterfall.operatingExpenseUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Taxes</div>
            <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">-{fmtWhole(waterfall.taxesAndObligationsUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)]">Retained ({reservePct}%)</div>
            <div className="font-mono text-xs tabular-nums text-[var(--text-primary)]">{fmtWhole(waterfall.retainedEarningsUsd)}</div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--accent-gold-bright)]">Distributable</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-gold-bright)]">{fmtWhole(waterfall.distributableProfitUsd)}</div>
          </div>
        </div>
      </section>

      {/* Outside Business Disclosure & Conflict Review (Lampiran B) */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div>
          <h4 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ShieldAlert className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
            <span>Declaration of Outside Business & Conflict Review</span>
          </h4>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Owning a non-competing business is permitted while employed. Conflicts are assessed deterministically as Green, Amber, or Red.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            value={entityName}
            onChange={(e) => setEntityName(e.target.value)}
            placeholder="Business name"
            aria-label="Business name"
            className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="Industry"
            aria-label="Business industry"
            className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as OutsideBusinessRole)}
            aria-label="Owner role"
            className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="PASSIVE_INVESTOR">Passive Investor</option>
            <option value="ACTIVE_OWNER">Active Owner</option>
            <option value="DIRECTOR">Director</option>
            <option value="OPERATOR">Operator</option>
          </select>
          <select
            value={relation}
            onChange={(e) => setRelation(e.target.value as EmployerRelationshipKind)}
            aria-label="Relationship with TWENTY 8"
            className="min-h-10 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          >
            <option value="NONE">No relation to TWENTY 8</option>
            <option value="VENDOR">Vendor / Supplier</option>
            <option value="CUSTOMER">Customer</option>
            <option value="PARTNER">Partner</option>
            <option value="COMPETITOR">Competitor</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
          <label className="inline-flex items-center gap-1.5">
            <span>Own %</span>
            <input
              type="number"
              min={1}
              max={100}
              value={ownershipPct}
              onChange={(e) => setOwnershipPct(Math.max(1, Math.min(100, Number(e.target.value) || 100)))}
              className="w-16 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 font-mono tabular-nums text-[var(--text-primary)]"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>Hrs/wk</span>
            <input
              type="number"
              min={0}
              max={80}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 font-mono tabular-nums text-[var(--text-primary)]"
            />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={procurement} onChange={(e) => setProcurement(e.target.checked)} />
            <span>Procurement influence</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={usesAssets} onChange={(e) => setUsesAssets(e.target.checked)} />
            <span>Uses employer assets</span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={competes} onChange={(e) => setCompetes(e.target.checked)} />
            <span>Competes directly</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={mitigation}
            onChange={(e) => setMitigation(e.target.value)}
            placeholder="Proposed mitigation controls"
            aria-label="Proposed mitigation"
            className="min-h-10 min-w-[240px] flex-1 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)]"
          />
          <button
            type="button"
            onClick={() =>
              handlers.onSubmitDisclosure({
                entityName,
                industry,
                ownershipPct,
                role,
                weeklyHours,
                employerRelation: relation,
                hasProcurementInfluence: procurement,
                usesEmployerAssets: usesAssets,
                competesWithEmployer: competes,
                proposedMitigation: mitigation,
              })
            }
            className="min-h-10 cursor-pointer border border-[var(--accent-gold-bright)] bg-[var(--accent-gold-bright)]/10 px-4 text-xs font-semibold text-[var(--accent-gold-bright)] hover:bg-[var(--accent-gold-bright)]/20 whitespace-nowrap"
          >
            Submit Disclosure
          </button>
        </div>

        {policy.conflictCases.length > 0 && (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
            {policy.conflictCases.map((c) => {
              const riskMeta = RISK_LABEL[c.riskTier];
              const disclosure = policy.disclosures.find((d) => d.disclosureId === c.disclosureId);
              return (
                <div key={c.caseId} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--text-primary)]">{c.caseId}</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="font-medium text-[var(--text-primary)]">{c.entityName}</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className={`font-semibold ${riskMeta.colorClass}`}>{riskMeta.text}</span>
                      <span className="text-[var(--text-muted)]">·</span>
                      <span className="text-[var(--text-secondary)]">{c.status.replace(/_/g, ' ')}</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {c.reasons.join(' ')} · Next review: {c.nextReviewDateIso}
                    </p>
                  </div>
                  {disclosure && c.riskTier !== 'RED' && (
                    <button
                      type="button"
                      onClick={() => handlers.onSimulateVendorBid(disclosure.entityId)}
                      className="cursor-pointer border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-warning)] hover:border-[var(--status-warning)] whitespace-nowrap"
                    >
                      Test Vendor Bid Conflict
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export function ResignationExitPanel({
  state,
  handlers,
}: {
  state: GameState;
  handlers: WorkforcePolicyHandlers;
}) {
  const policy = useResolvedPolicy(state);
  const contract = policy.activeContract;
  const pack = getRulePackForJurisdiction(contract?.jurisdictionId);
  const [reason, setReason] = useState('Transitioning to independent entrepreneurship');
  const [requestEarlyRelease, setRequestEarlyRelease] = useState(false);

  return (
    <div className="space-y-4">
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Scale className="h-4 w-4 text-[var(--accent-gold-bright)]" aria-hidden="true" />
              <span>Employment Contract & Separation Lifecycle</span>
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {contract?.employerOfRecord ?? 'TWENTY 8'} · {contract?.contractType ?? 'PKWTT'} · Notice {contract?.noticeDays ?? pack.contracts.defaultNoticeDays}d · Status: {policy.lifecycleState}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-success)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Private assets always preserved</span>
          </span>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
          <p>
            You may submit a resignation or pre-start withdrawal at any time, including Day 1. PKWTT requires {pack.contracts.defaultNoticeDays}-day notice unless written early release is approved. PKWT early exits flag Legal Review (UU 27/2026 Pasal 90) without automatic penalties.
          </p>
        </div>

        {(policy.lifecycleState === 'ACTIVE' || policy.lifecycleState === 'PREHIRE' || policy.lifecycleState === 'OFFERED') && (
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for resignation or withdrawal"
              aria-label="Resignation reason"
              className="min-h-10 w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs text-[var(--text-primary)]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={requestEarlyRelease}
                  onChange={(e) => setRequestEarlyRelease(e.target.checked)}
                />
                <span>Request Early Release / Mutual Separation</span>
              </label>
              <button
                type="button"
                onClick={() => handlers.onSubmitResignation({ reason, requestEarlyRelease })}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 text-xs font-semibold text-[var(--status-danger)] hover:bg-[var(--bg-elevated)] whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{policy.lifecycleState === 'ACTIVE' ? 'Submit Resignation' : 'Withdraw Offer'}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {policy.resignationCases.length > 0 && (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">Separation Cases & Offboarding Checklist</h4>
          <div className="divide-y divide-[var(--border-subtle)]">
            {policy.resignationCases.map((c) => (
              <div key={c.caseId} className="space-y-2 py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">{c.caseId}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-secondary)]">{c.kind.replace(/_/g, ' ')}</span>
                    <span className="mx-1.5 text-[var(--text-muted)]">·</span>
                    <span className="font-medium text-[var(--accent-gold-bright)]">{c.status}</span>
                  </div>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                    Est. Leave Settlement {fmtWhole(c.finalSettlementUsd)}
                  </span>
                </div>

                {c.legalReviewRequired && (
                  <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--status-warning)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{c.legalReviewNote}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                  <span>Handover: {c.checklist.handoverCompleted ? 'Done' : 'Pending'}</span>
                  <span>·</span>
                  <span>Assets Returned: {c.checklist.assetsReturned ? 'Done' : 'Pending'}</span>
                  <span>·</span>
                  <span>Access Revoked: {c.checklist.accessRevoked ? 'Done' : 'Pending'}</span>
                  <span>·</span>
                  <span className="text-[var(--status-success)]">Private Businesses: Preserved</span>
                </div>

                {c.status !== 'COMPLETED' && c.status !== 'WITHDRAWN' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {c.earlyReleaseStatus === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handlers.onDecideEarlyRelease(c.caseId, true)}
                          className="cursor-pointer border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-success)] hover:border-[var(--status-success)]"
                        >
                          Approve Early Release
                        </button>
                        <button
                          type="button"
                          onClick={() => handlers.onDecideEarlyRelease(c.caseId, false)}
                          className="cursor-pointer border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--status-danger)] hover:bg-[var(--bg-elevated)]"
                        >
                          Enforce Notice Period
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handlers.onCompleteOffboarding(c.caseId)}
                      className="inline-flex cursor-pointer items-center gap-1 border border-[var(--accent-gold-bright)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-gold-bright)]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Complete Offboarding</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
