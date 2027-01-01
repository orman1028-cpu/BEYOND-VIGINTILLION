import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeCheck,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coins,
  FileText,
  GraduationCap,
  Lock,
  LogOut,
  RotateCcw,
  Target,
  Timer,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  TXT_CAREER_JURISDICTIONS,
  TXT_CAREER_LEVELS,
  TXT_CAREER_POLICY,
  TXT_COMPANY,
  TXT_PERFORMANCE_TIERS,
  TXT_SHIFT_SLOTS,
  type TxtCareerAssignmentDefinition,
  type TxtCareerJurisdictionId,
} from '../engine/data/career';
import { getTxtCareerAnalytics } from '../engine/career';
import { getPersonalFundsBalance } from '../engine/finance/core';
import { fromNumber, ZERO, type BigNum } from '../engine/bigNum';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import type { GameState, TxtCareerMissionId, TxtShiftSlotId } from '../engine/types';
import { formatUsd } from '../utils/format';
import {
  filterPayrollEntries,
  formatShiftDuration,
  getSuggestedTabForAction,
  paginatePayrollEntries,
  type CareerViewTabId,
  type PayrollFilter,
} from '../utils/careerHelpers';
import { LuxuryButton } from './ui/LuxuryButton';
import { StatusLED } from './ui/StatusLED';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import {
  LeaveOvertimePanel,
  OutsideBusinessIncomePanel,
  ResignationExitPanel,
  type WorkforcePolicyHandlers,
} from './career/PolicyWorkspacePanels';

export interface MissionSubmitFeedback {
  ok: boolean;
  message: string;
  explanation?: string;
}

interface CareerViewProps {
  state: GameState;
  onJoinLegacy: () => void;
  onClockIn: () => void;
  onClockOut: () => void;
  onStartOvertime: () => void;
  onCancelOvertime: () => void;
  onClaimMission: (missionId: TxtCareerMissionId, answerId: string) => MissionSubmitFeedback | void;
  onChangeJurisdiction: (jurisdictionId: TxtCareerJurisdictionId) => void;
  onChangeShiftSlot: (slotId: TxtShiftSlotId) => void;
  onResignAndBuyRestaurant: () => void;
  onNavigateEmpire: () => void;
  policyHandlers?: WorkforcePolicyHandlers;
  requestedTab?: { tab: CareerViewTabId; nonce: number } | null;
}

function MoneyRow({
  label,
  value,
  emphasis = false,
  tone,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  tone?: 'emerald' | 'amber';
}) {
  const valueColor =
    tone === 'emerald'
      ? 'text-[var(--led-operational)]'
      : tone === 'amber'
        ? 'text-[var(--led-warning)]'
        : emphasis
          ? 'text-[var(--accent-gold-bright)]'
          : 'text-[var(--text-primary)]';

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className={emphasis ? 'font-medium text-[var(--accent-champagne)]' : 'text-[var(--text-secondary)]'}>
        {label}
      </span>
      <span className={`font-mono tabular-nums ${emphasis ? 'font-semibold ' : ''}${valueColor}`}>
        {value}
      </span>
    </div>
  );
}

function AssignmentCard({
  missionId,
  mission,
  reward,
  status,
  answerId,
  feedback,
  onSelectAnswer,
  onClaim,
  settings,
}: {
  missionId: TxtCareerMissionId;
  mission: TxtCareerAssignmentDefinition;
  reward: BigNum;
  status: 'locked' | 'claimed' | 'available';
  answerId: string;
  feedback?: MissionSubmitFeedback | null;
  onSelectAnswer: (answerId: string) => void;
  onClaim: (missionId: TxtCareerMissionId, answerId: string) => void;
  settings: GameState['settings'];
}) {
  const Icon = missionId === 'daily-report' ? FileText : GraduationCap;
  const statusLabel =
    status === 'claimed'
      ? 'Claimed'
      : status === 'locked'
        ? 'Complete shift to unlock'
        : 'Ready to submit';

  return (
    <article className="bv-career-panel flex flex-col justify-between p-3.5 sm:p-4">
      <div>
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <h3 className="text-sm font-medium text-[var(--text-primary)]">{mission.title}</h3>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{mission.description}</p>
          </div>
          <span
            className={
              'inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.11em] ' +
              (status === 'claimed'
                ? 'text-[var(--led-operational)]'
                : status === 'locked'
                  ? 'text-[var(--text-muted)]'
                  : 'text-[var(--accent-gold-bright)]')
            }
          >
            {status === 'claimed' ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : status === 'locked' ? (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{statusLabel}</span>
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-y border-[var(--border-subtle)] py-1.5 text-xs">
          <span className="font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)]">
            {formatUsd(reward, settings)}
          </span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="font-mono tabular-nums text-[var(--text-secondary)]">+{mission.experiencePoints} XP</span>
          <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
          <span className="font-mono tabular-nums text-[var(--text-secondary)]">+{mission.performancePoints} Merit</span>
        </div>

        {status === 'locked' && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--text-muted)]">
            Preview: <span className="text-[var(--text-secondary)]">{mission.question}</span>
          </p>
        )}

        {status === 'available' && (
          <div className="mt-3">
            <p className="text-xs font-medium leading-relaxed text-[var(--text-primary)]">{mission.question}</p>
            <div className="mt-2.5 grid gap-1.5">
              {mission.options.map((option) => {
                const selected = answerId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectAnswer(option.id)}
                    className={
                      'bv-career-answer flex min-h-10 cursor-pointer items-start gap-2.5 text-left text-xs leading-relaxed transition-colors ' +
                      (selected
                        ? 'is-selected text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]')
                    }
                  >
                    {selected ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold-bright)]" aria-hidden="true" />
                    ) : (
                      <span
                        className="mt-0.5 h-4 w-4 shrink-0 rounded-full border border-[var(--border-default)]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="mt-3">
        {feedback && !feedback.ok && status !== 'claimed' && (
          <div
            role="alert"
            className="mb-2.5 flex items-start gap-2 border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] p-2.5 text-xs leading-relaxed text-[var(--led-warning)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--led-warning)]" aria-hidden="true" />
            <div>
              <div className="font-medium">{feedback.message}</div>
              {feedback.explanation && <p className="mt-0.5 text-[var(--text-secondary)]">{feedback.explanation}</p>}
            </div>
          </div>
        )}

        {status === 'claimed' ? (
          <div className="flex items-start gap-2 border border-[var(--led-operational-border)] bg-[var(--led-operational-bg)] p-2.5 text-xs text-[var(--led-operational)]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--led-operational)]" aria-hidden="true" />
            <div>
              <div className="font-medium">Settled for this shift day</div>
              <p className="mt-0.5 text-[var(--text-secondary)]">{feedback?.explanation ?? mission.explanation}</p>
            </div>
          </div>
        ) : status === 'available' ? (
          <LuxuryButton
            type="button"
            variant="gold"
            size="sm"
            disabled={!answerId}
            onClick={() => onClaim(missionId, answerId)}
            className="min-h-10 w-full justify-center"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Submit decision · Claim reward
          </LuxuryButton>
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Unlocks automatically as soon as your shift is settled.</span>
          </div>
        )}
      </div>
    </article>
  );
}

export function CareerView({
  state,
  onJoinLegacy,
  onClockIn,
  onClockOut,
  onStartOvertime,
  onCancelOvertime,
  onClaimMission,
  onChangeJurisdiction,
  onChangeShiftSlot,
  onResignAndBuyRestaurant,
  onNavigateEmpire,
  policyHandlers,
  requestedTab,
}: CareerViewProps) {
  const analytics = getTxtCareerAnalytics(state);
  const {
    career,
    level: position,
    progression,
    salaryMultiplier,
    levelMultiplier,
    meritRating,
    shiftSlot,
    jurisdiction: payrollPolicy,
    shiftProgress: shift,
    attendance,
    missions,
    rewards,
    capital,
    ledger,
    jurisdictionComparison,
    nextBestAction,
  } = analytics;

  const clock = getWorldTimeSnapshot(state.worldTime);
  const [activeTab, setActiveTab] = useState<CareerViewTabId>(requestedTab?.tab ?? 'floor');
  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.tab, requestedTab?.nonce]);
  const [payrollFilter, setPayrollFilter] = useState<PayrollFilter>('all');
  const [payrollPage, setPayrollPage] = useState(1);
  const [showPolicyMatrix, setShowPolicyMatrix] = useState(false);
  const [answers, setAnswers] = useState<Record<TxtCareerMissionId, string>>({
    'daily-report': '',
    'skills-checkpoint': '',
  });
  const [missionFeedback, setMissionFeedback] = useState<
    Partial<Record<TxtCareerMissionId, MissionSubmitFeedback>>
  >({});

  const reportStatus = missions.reportClaimed ? 'claimed' : missions.locked ? 'locked' : 'available';
  const skillsStatus = missions.skillsClaimed ? 'claimed' : missions.locked ? 'locked' : 'available';

  const filteredPayroll = filterPayrollEntries(career.payrollHistory, payrollFilter);
  const paginatedPayroll = paginatePayrollEntries(filteredPayroll, payrollPage);

  const handleSubmitMission = (missionId: TxtCareerMissionId, answerId: string) => {
    const result = onClaimMission(missionId, answerId);
    if (result) {
      setMissionFeedback((current) => ({ ...current, [missionId]: result }));
    }
  };

  const overtimeStarted =
    career.currentShift?.overtimeStartedAtElapsedSeconds !== null &&
    career.currentShift?.overtimeStartedAtElapsedSeconds !== undefined;
  const standardShiftPct = shift.standardWorkProgressPct;
  const breakPct = shift.breakProgressPct;
  const overtimePct = shift.overtimeProgressPct;
  const shiftCompletedToday =
    Math.max(career.lastShiftCompletedCalendarDay || 0, career.lastShiftDay || 0) >= clock.dayNumber;

  const availableMissionCount =
    (reportStatus === 'available' ? 1 : 0) + (skillsStatus === 'available' ? 1 : 0);

  const handlePrimaryBannerAction = () => {
    if (nextBestAction.id === 'enroll') {
      onJoinLegacy();
      return;
    }
    if (nextBestAction.id === 'open-empire') {
      onNavigateEmpire();
      return;
    }
    if (nextBestAction.id === 'clock-in' && !shift.active && !shiftCompletedToday) {
      if (!analytics.clockInEligibility.eligible) {
        return;
      }
      onClockIn();
      return;
    }
    if (nextBestAction.id === 'clock-out' && shift.canClockOut) {
      onClockOut();
      return;
    }
    if (nextBestAction.id === 'resign-and-buy' && capital.canResignAndBuy) {
      onResignAndBuyRestaurant();
      return;
    }
    setActiveTab(getSuggestedTabForAction(nextBestAction.id));
  };

  if (career.status === 'LEGACY_EXEMPT') {
    return (
      <section className="bv-career-view mx-auto max-w-4xl">
        <div className="bv-career-panel p-5 sm:p-6">
          <div className="bv-career-eyebrow text-[var(--accent-gold)]">Optional career enrollment</div>
          <h1 className="mt-1 text-2xl font-semibold text-[var(--accent-champagne)]">TWENTY 8 Career</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
            This save predates the TXT employment track. Your existing business empire stays untouched, and joining {TXT_COMPANY.name} is completely optional.
          </p>
          <div className="mt-4 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Briefcase className="h-5 w-5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <div className="text-xs text-[var(--text-secondary)]">
                Separate personal savings ledger · Flexible shift roster · Performance merit scale
              </div>
            </div>
            <LuxuryButton type="button" variant="gold" size="md" onClick={onJoinLegacy} className="w-full sm:w-auto">
              Apply for a TXT position <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </LuxuryButton>
          </div>
        </div>
      </section>
    );
  }

  if (career.status === 'RESIGNED') {
    return (
      <section className="bv-career-view mx-auto max-w-5xl">
        <div className="bv-career-panel p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 sm:flex-1">
              <StatusLED tone="operational" label="Employment completed" size="sm" />
              <h1 className="mt-2 text-2xl font-semibold text-[var(--accent-champagne)]">TXT Career Record</h1>
              <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
                You completed your TWENTY 8 tenure and transitioned into executive ownership. Employment credentials and personal ledger history remain preserved.
              </p>
            </div>
            <LuxuryButton type="button" variant="gold" size="md" onClick={onNavigateEmpire} className="w-full sm:w-auto">
              {nextBestAction.ctaLabel} <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </LuxuryButton>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--border-subtle)] pt-4 lg:grid-cols-4">
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                <CalendarClock className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Shifts completed</span>
              </div>
              <div className="mt-1 font-mono text-lg tabular-nums text-[var(--text-primary)]">{career.completedShifts}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{attendance.attendanceRatePct.toFixed(0)}% on-time</div>
            </div>
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                <Award className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Merit rating</span>
              </div>
              <div className="mt-1 text-base font-medium text-[var(--text-primary)]">{meritRating.label}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{meritRating.avgPointsPerShift.toFixed(1)} avg pts/shift</div>
            </div>
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                <Coins className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>Gross career pay</span>
              </div>
              <div className="mt-1 font-mono text-lg tabular-nums text-[var(--text-primary)]">
                {formatUsd(career.lifetimeCareerEarnings, state.settings)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Highest rank: {position.title}</div>
            </div>
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                <TrendingUp className="h-3.5 w-3.5 text-[var(--led-operational)]" aria-hidden="true" />
                <span>Founder capital</span>
              </div>
              <div className="mt-1 font-mono text-lg tabular-nums text-[var(--led-operational)]">
                {formatUsd(career.contributedCapital, state.settings)}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Personal: {formatUsd(getPersonalFundsBalance(state.personalFinance), state.settings)}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const tabs: Array<{ id: CareerViewTabId; label: string; shortLabel: string; icon: typeof Briefcase; badge?: number }> = [
    { id: 'floor', label: 'Floor & Tasks', shortLabel: 'Floor', icon: Target, badge: availableMissionCount },
    { id: 'progression', label: 'Rank & Pay', shortLabel: 'Rank & Pay', icon: TrendingUp },
    { id: 'contract', label: 'Contract & Ledger', shortLabel: 'Contract', icon: FileText },
    ...(policyHandlers
      ? [
          { id: 'leave-overtime' as CareerViewTabId, label: 'Leave & Overtime', shortLabel: 'Leave/OT', icon: CalendarClock },
          { id: 'business-income' as CareerViewTabId, label: 'Business & Income', shortLabel: 'Income', icon: Wallet },
          { id: 'exit' as CareerViewTabId, label: 'Resign & Exit', shortLabel: 'Exit', icon: LogOut },
        ]
      : []),
  ];

  const isViewingActiveShiftInPlace =
    activeTab === 'floor' &&
    (nextBestAction.id === 'finish-shift' ||
      nextBestAction.id === 'rest-break' ||
      nextBestAction.id === 'finish-overtime');
  const remainingWorkOrBreakSeconds = !shift.normalShiftComplete
    ? Math.max(0, shift.standardWorkSeconds + shift.breakDurationSeconds - shift.elapsedSeconds)
    : shift.overtimeSecondsRemaining;

  return (
    <section className="bv-career-view mx-auto max-w-6xl pb-4">
      {/* COMPACT OPERATIONS FLOOR PLAYSTAGE */}
      <section className="bv-career-scene" data-testid="txt-career-scene" aria-label="TWENTY 8 Operations Floor">
        <img
          className="bv-career-scene__backdrop"
          src={VISUAL_ASSETS.careerPenthouse}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
        />
        <div className="bv-career-scene__scrim" aria-hidden="true" />

        {/* Scene Top Telemetry HUD */}
        <div className="bv-career-scene__topline">
          <div className="bv-career-scene__hudgroup">
            <span className="bv-career-scene__huditem">
              <Clock3 aria-hidden="true" />
              {analytics.clockInEligibility.localDate} · {analytics.clockInEligibility.localTimeLabel} ({analytics.clockInEligibility.timeZone})
            </span>
            <span aria-hidden="true" className="bv-career-scene__sep">·</span>
            <span className="bv-career-scene__huditem">
              <CalendarClock aria-hidden="true" />
              Slot {shiftSlot.windowLabel}
            </span>
          </div>
          <div className="bv-career-scene__hudgroup">
            <span className="bv-career-scene__huditem">
              <Award aria-hidden="true" />
              {meritRating.label} ({meritRating.meritBonusRate > 0 ? `+${(meritRating.meritBonusRate * 100).toFixed(0)}%` : `${career.completedShifts} shifts`})
            </span>
            <span aria-hidden="true" className="bv-career-scene__sep">·</span>
            <span className="bv-career-scene__huditem">
              <Briefcase aria-hidden="true" />
              Lv.{career.level} · {salaryMultiplier.toFixed(2)}×
            </span>
          </div>
        </div>

        {/* Main 2-Column Scene Deck */}
        <div className="bv-career-scene__content">
          <div className="bv-career-scene__identity">
            <div className="bv-career-scene__eyebrow">
              {TXT_COMPANY.name} · {position.department} Floor
              {career.employeeId ? (
                <>
                  {' '}·{' '}
                  <span className="font-mono tabular-nums" data-testid="career-employee-id">
                    ID {career.employeeId}
                  </span>
                </>
              ) : null}
            </div>
            <h1>{position.title}</h1>
            <div className="bv-career-scene__briefing" aria-live="polite" aria-atomic="true">
              <div className="bv-career-scene__briefing-kicker">Shift Supervisor · Briefing</div>
              <h2>{nextBestAction.title}</h2>
              <p>{nextBestAction.description}</p>
            </div>
          </div>

          <div className="bv-career-scene__console">
            <div className="bv-career-scene__timeline" aria-label="Workday progression">
              <div className="bv-career-scene__stage" data-state={shift.active || shiftCompletedToday ? 'complete' : 'pending'}>
                <div className="bv-career-scene__stage-track">
                  <span style={{ width: shift.active || shiftCompletedToday ? '100%' : '0%' }} />
                </div>
                <span>Clock in</span>
              </div>
              <div
                className="bv-career-scene__stage"
                data-state={shift.active ? (shift.normalShiftComplete ? 'complete' : 'active') : shiftCompletedToday ? 'complete' : 'pending'}
              >
                <div className="bv-career-scene__stage-track">
                  <span style={{ width: (shift.active ? standardShiftPct : shiftCompletedToday ? 100 : 0) + '%' }} />
                </div>
                <span>
                  {shift.active
                    ? `Work · ${formatShiftDuration(shift.workElapsedSeconds)}`
                    : 'Work · 8h'}
                </span>
              </div>
              <div
                className="bv-career-scene__stage"
                data-state={shift.active ? (shift.restBreakComplete ? 'complete' : shift.restBreakActive ? 'active' : 'pending') : shiftCompletedToday ? 'complete' : 'pending'}
              >
                <div className="bv-career-scene__stage-track">
                  <span style={{ width: (shift.active ? breakPct : shiftCompletedToday ? 100 : 0) + '%' }} />
                </div>
                <span>
                  {shift.active && shift.breakDurationSeconds === 0
                    ? 'Legacy break'
                    : shift.active && shift.restBreakActive
                      ? `Rest · ${formatShiftDuration(Math.max(0, shift.breakDurationSeconds - shift.breakElapsedSeconds))}`
                      : 'Rest · 30m'}
                </span>
              </div>
              <div
                className="bv-career-scene__stage"
                data-state={overtimeStarted ? (shift.overtimeComplete ? 'complete' : shift.overtimeCancelled ? 'optional' : 'active') : 'optional'}
              >
                <div className="bv-career-scene__stage-track">
                  <span style={{ width: (overtimeStarted ? overtimePct : 0) + '%' }} />
                </div>
                <span>
                  {overtimeStarted
                    ? shift.overtimeCancelled
                      ? 'OT · ended'
                      : `OT · ${formatShiftDuration(shift.overtimeElapsedSeconds)}`
                    : 'Optional OT · 1h'}
                </span>
              </div>
            </div>

            {/* Direct Action Dock inside Scene — zero forced page scrolling */}
            <div className="bv-career-scene__actions">
              <button
                type="button"
                data-testid="txt-career-primary-action"
                disabled={isViewingActiveShiftInPlace || Boolean(nextBestAction.disabled)}
                className={
                  isViewingActiveShiftInPlace || nextBestAction.disabled
                    ? 'bv-career-scene__secondary-btn flex-1 justify-center !cursor-not-allowed !opacity-80'
                    : 'bv-career-scene__action'
                }
                onClick={handlePrimaryBannerAction}
              >
                {isViewingActiveShiftInPlace ? (
                  <>
                    <Clock3 className="bv-career-scene__icon-gold h-4 w-4" aria-hidden="true" />
                    <span>
                      {shift.restBreakActive
                        ? `Rest break · ${formatShiftDuration(Math.max(0, shift.breakDurationSeconds - shift.breakElapsedSeconds))} left`
                        : !shift.normalShiftComplete
                          ? `Working · ${formatShiftDuration(remainingWorkOrBreakSeconds)} to settle`
                          : `Overtime · ${formatShiftDuration(shift.overtimeSecondsRemaining)} left`}
                    </span>
                  </>
                ) : (
                  <>
                    <span>{nextBestAction.ctaLabel}</span>
                    {!nextBestAction.disabled && <ArrowRight aria-hidden="true" />}
                  </>
                )}
              </button>

              {nextBestAction.secondaryCtaLabel && nextBestAction.secondaryActionId === 'open-contract' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('contract')}
                  className="bv-career-scene__secondary-btn"
                >
                  <CalendarClock className="bv-career-scene__icon-gold h-4 w-4" aria-hidden="true" />
                  <span>{nextBestAction.secondaryCtaLabel}</span>
                </button>
              )}

              {shift.active && shift.canStartOvertime && (
                <button
                  type="button"
                  onClick={onStartOvertime}
                  className="bv-career-scene__secondary-btn"
                >
                  <Timer className="bv-career-scene__icon-gold h-4 w-4" aria-hidden="true" />
                  <span>Accept {formatShiftDuration(shift.overtimeDurationSeconds)} OT</span>
                </button>
              )}

              {shift.active && shift.canCancelOvertime && (
                <button
                  type="button"
                  onClick={onCancelOvertime}
                  className="bv-career-scene__secondary-btn"
                >
                  <RotateCcw className="bv-career-scene__icon-gold h-4 w-4" aria-hidden="true" />
                  <span>End OT</span>
                </button>
              )}

              {shift.active && shift.canClockOut && nextBestAction.id !== 'clock-out' && (
                <button
                  type="button"
                  onClick={onClockOut}
                  className="bv-career-scene__secondary-btn"
                >
                  <BadgeCheck className="bv-career-scene__icon-ok h-4 w-4" aria-hidden="true" />
                  <span>Clock Out &amp; Settle</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Personal Savings vs Restaurant Bar */}
        <div className="bv-career-scene__savings">
          <div className="bv-career-scene__savings-label">
            <span>
              Personal savings <strong>{formatUsd(getPersonalFundsBalance(state.personalFinance), state.settings)}</strong>
            </span>
            <span>
              First Restaurant <strong>{capital.capitalReadinessPct.toFixed(1)}%</strong>
            </span>
          </div>
          <div
            className="bv-career-scene__savings-track"
            role="progressbar"
            aria-label="First Restaurant savings progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(capital.capitalReadinessPct)}
          >
            <span style={{ width: capital.capitalReadinessPct + '%' }} />
          </div>
        </div>
      </section>

      {/* GAME STAGE SWITCHER */}
      <nav aria-label="Career workspace sections" className="grid grid-cols-3 gap-1.5 border-b border-[var(--border-subtle)] pb-2 sm:flex sm:flex-wrap">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={
                'inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap border px-2 py-1.5 text-[11px] transition-colors sm:justify-start sm:gap-2 sm:px-3.5 sm:text-xs ' +
                (active
                  ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-gold-bright)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)]')
              }
            >
              <TabIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                  ({tab.badge})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: FLOOR & TASKS */}
      {activeTab === 'floor' && (
        <div className="min-w-0 space-y-3.5">
          {/* Active Dual-Role Ownership Banner (when employee already owns a Restaurant) */}
          {capital.alreadyOwnsRestaurant && career.status === 'ACTIVE' && (
            <section className="bv-career-panel min-w-0 border-[var(--border-gold)] bg-[var(--bg-surface)] p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0 sm:flex-1">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold-bright)]">
                    Dual-role active · Business owned
                  </div>
                  <h2 className="mt-0.5 text-sm font-medium text-[var(--accent-champagne)] sm:text-base">
                    Restaurant owned while TWENTY 8 employment remains active
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Your employment career, attendance, and payroll stay separate from restaurant accounting. Review COI status, operating mode, or offboarding anytime.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <LuxuryButton
                    type="button"
                    variant="gold"
                    size="sm"
                    onClick={() => setActiveTab('business-income')}
                    className="w-full justify-center whitespace-nowrap sm:w-auto"
                  >
                    <span>Business &amp; Income</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </LuxuryButton>
                </div>
              </div>
            </section>
          )}

          {/* Founder Transition Banner (only when no Restaurant is owned yet) */}
          {capital.canAffordRestaurant && !career.currentShift && !capital.alreadyOwnsRestaurant && (
            <section
              className={
                'bv-career-panel min-w-0 p-3.5 sm:p-4 ' +
                (capital.canResignAndBuy
                  ? 'border-[var(--led-operational-border)] bg-[var(--led-operational-bg)]'
                  : 'border-[var(--led-warning-border)] bg-[var(--led-warning-bg)]')
              }
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0 sm:flex-1">
                  <div
                    className={
                      'text-[10px] font-semibold uppercase tracking-[0.16em] ' +
                      (capital.canResignAndBuy ? 'text-[var(--led-operational)]' : 'text-[var(--led-warning)]')
                    }
                  >
                    {capital.canResignAndBuy ? 'Founder transition ready' : 'Transition precondition'}
                  </div>
                  <h2 className="mt-0.5 text-sm font-medium text-[var(--accent-champagne)] sm:text-base">
                    Personal funds cover your first Restaurant ({formatUsd(capital.restaurantPrice, state.settings)})
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {capital.canResignAndBuy
                      ? 'Transfers the exact Restaurant price into contributed company capital and opens executive ownership in Empire.'
                      : capital.workforceBlockerMessage ?? 'Resolve the remaining precondition before transferring founder capital.'}
                  </p>
                </div>
                <LuxuryButton
                  type="button"
                  variant="obsidian"
                  size="sm"
                  disabled={!capital.canResignAndBuy}
                  onClick={onResignAndBuyRestaurant}
                  className={
                    'w-full justify-center whitespace-normal sm:w-auto sm:whitespace-nowrap ' +
                    (capital.canResignAndBuy
                      ? 'border-[var(--border-gold)] text-[var(--accent-gold-bright)]'
                      : '')
                  }
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Transfer &amp; Acquire</span>
                </LuxuryButton>
              </div>
            </section>
          )}

          {/* Unclaimed Prior-Shift Assignment Alert */}
          {!shift.active && missions.unclaimedPriorMissions.length > 0 && career.lastShiftDay < clock.dayNumber && (
            <div className="bv-career-panel flex flex-wrap items-center justify-between gap-3 border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--led-warning)]" aria-hidden="true" />
                <span>
                  <strong className="font-medium text-[var(--led-warning)]">
                    {missions.unclaimedPriorMissions.length} unclaimed assignment{missions.unclaimedPriorMissions.length > 1 ? 's' : ''}
                  </strong>{' '}
                  from World Day {career.lastShiftDay} — submit below before your next clock-in for up to{' '}
                  <strong className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                    {formatUsd(missions.unclaimedPotentialGross, state.settings)}
                  </strong>{' '}
                  (+{missions.unclaimedPotentialXp} XP).
                </span>
              </div>
            </div>
          )}

          {/* Slim Operational Status Bar */}
          <div className="bv-career-panel flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {shift.active ? (
                <>
                  <span className="font-medium text-[var(--accent-gold-bright)]">Shift active</span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-secondary)]">
                    {!shift.normalShiftComplete
                      ? shift.restBreakActive
                        ? `Automatic rest break (${formatShiftDuration(shift.breakDurationSeconds - shift.breakElapsedSeconds)} left)`
                        : 'Workday running — unlocks payroll after 8h work + 30m break'
                      : overtimeStarted && !shift.overtimeComplete && !shift.overtimeCancelled
                        ? `Overtime active (${formatShiftDuration(shift.overtimeSecondsRemaining)} remaining)`
                        : 'Standard shift complete — settle payroll or accept overtime'}
                  </span>
                </>
              ) : shiftCompletedToday ? (
                <>
                  <BadgeCheck className="h-4 w-4 text-[var(--led-operational)]" aria-hidden="true" />
                  <span className="font-medium text-[var(--led-operational)]">Today’s shift settled</span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-secondary)]">
                    {availableMissionCount > 0
                      ? 'Submit your remaining operational assignments below.'
                      : 'All daily tasks settled for today.'}
                  </span>
                </>
              ) : (
                <>
                  <span className={analytics.clockInEligibility.eligible ? 'font-medium text-[var(--led-operational)]' : 'font-medium text-[var(--led-warning)]'}>
                    {attendance.windowStatusLabel}
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="text-[var(--text-secondary)]">
                    {analytics.compensationDisclosure.label}:{' '}
                    <strong className="font-mono tabular-nums text-[var(--text-primary)]">
                      {formatUsd(rewards.netMax, state.settings)}
                    </strong>{' '}
                    <span className="text-[var(--text-muted)]">
                      (base-only net {formatUsd(rewards.baseOnlyNet, state.settings)} · earned paid {formatUsd(ledger.netTotal, state.settings)})
                    </span>
                  </span>
                </>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              Assignments · World Day {missions.activeDayNumber} · {missions.missionClaimRatePct.toFixed(0)}% rate
            </span>
          </div>

          {/* Daily Assignments Grid */}
          <div className="grid gap-3.5 lg:grid-cols-2">
            <AssignmentCard
              missionId="daily-report"
              mission={missions.dailyReport}
              reward={rewards.dailyReport}
              status={reportStatus}
              answerId={answers['daily-report']}
              feedback={missionFeedback['daily-report']}
              onSelectAnswer={(answerId) => {
                setAnswers((current) => ({ ...current, 'daily-report': answerId }));
                setMissionFeedback((current) => ({ ...current, 'daily-report': undefined }));
              }}
              onClaim={handleSubmitMission}
              settings={state.settings}
            />
            <AssignmentCard
              missionId="skills-checkpoint"
              mission={missions.skillsCheckpoint}
              reward={rewards.skillsCheckpoint}
              status={skillsStatus}
              answerId={answers['skills-checkpoint']}
              feedback={missionFeedback['skills-checkpoint']}
              onSelectAnswer={(answerId) => {
                setAnswers((current) => ({ ...current, 'skills-checkpoint': answerId }));
                setMissionFeedback((current) => ({ ...current, 'skills-checkpoint': undefined }));
              }}
              onClaim={handleSubmitMission}
              settings={state.settings}
            />
          </div>
        </div>
      )}

      {/* TAB 2: RANK & PAY */}
      {activeTab === 'progression' && (
        <div className="grid min-w-0 items-start gap-3.5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Left: Rank, Merit, Restaurant Target & Ladder */}
          <section className="bv-career-panel space-y-3 p-3.5 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="bv-career-eyebrow">Progression &amp; merit</div>
                <h2 className="mt-0.5 text-base font-medium text-[var(--text-primary)]">{position.title}</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {position.department} · Level {career.level} of {TXT_CAREER_LEVELS.length}
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono text-base font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                  {career.experiencePoints.toLocaleString('en-US')} XP
                </div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total XP</div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {progression.nextPosition ? `Next · ${progression.nextPosition.title}` : 'Max employee rank'}
                </span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {progression.nextThreshold === null ? 'MAX' : `${progression.remainingXp.toLocaleString('en-US')} XP left`}
                </span>
              </div>
              <div
                className="bv-career-progress mt-1.5"
                role="progressbar"
                aria-label="Career XP progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progression.progressPct)}
              >
                <div className="bv-career-progress-fill" style={{ width: progression.progressPct + '%' }} />
              </div>
            </div>

            {/* Performance Merit Rail */}
            <div className="bv-career-subsection">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <Award className="h-4 w-4 text-[var(--led-operational)]" aria-hidden="true" />
                  <span>Merit tier · {meritRating.label}</span>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--led-operational)]">
                  +{(meritRating.meritBonusRate * 100).toFixed(0)}% bonus
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TXT_PERFORMANCE_TIERS.map((tier) => {
                  const active = meritRating.id === tier.id;
                  return (
                    <div key={tier.id} className={`bv-career-tier ${active ? 'is-active' : ''}`}>
                      <div className={`text-[11px] font-medium ${active ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-secondary)]'}`}>
                        {tier.label}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                        {tier.minAvgPoints}+ · +{(tier.meritBonusRate * 100).toFixed(0)}%
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Road to First Restaurant */}
            <div className="bv-career-subsection space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-primary)]">Road to first Restaurant</span>
                <span className="font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                  {capital.capitalReadinessPct.toFixed(1)}%
                </span>
              </div>
              <div
                className="bv-career-progress"
                role="progressbar"
                aria-label="Restaurant capital progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(capital.capitalReadinessPct)}
              >
                <div className="bv-career-progress-fill capital" style={{ width: capital.capitalReadinessPct + '%' }} />
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                <MoneyRow label="Restaurant price" value={formatUsd(capital.restaurantPrice, state.settings)} />
                <MoneyRow label="Remaining gap" value={formatUsd(capital.capitalGap, state.settings)} />
              </div>
              <div className="flex items-center gap-2 text-xs">
                <Users className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span className="text-[var(--text-secondary)]">Qualified staff pool (13 needed):</span>
                <span className={capital.workforceReadyForFirstRestaurant ? 'font-medium text-[var(--led-operational)]' : 'font-medium text-[var(--led-warning)]'}>
                  {capital.workforceReadyForFirstRestaurant ? 'Ready' : 'Shortage detected'}
                </span>
              </div>
            </div>

            {/* Compact 2-Column Career Ladder */}
            <div className="bv-career-subsection">
              <div className="mb-2 text-xs font-medium text-[var(--text-primary)]">Career ladder</div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {TXT_CAREER_LEVELS.map((lvl) => {
                  const rankMult = Number((1 + (lvl.level - 1) * TXT_CAREER_POLICY.salaryGrowthPerLevel).toFixed(3)).toString();
                  const unlocked = career.level >= lvl.level;
                  return (
                    <div key={lvl.id} className={`bv-career-ladder-item flex items-center gap-2 ${unlocked ? 'is-unlocked' : ''}`}>
                      {unlocked ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--led-operational)]" aria-hidden="true" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-xs">{lvl.level}. {lvl.title}</span>
                      <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{rankMult}×</span>
                    </div>
                  );
                })}
                <div className="bv-career-ladder-item is-owner flex items-center gap-2">
                  <Briefcase className="h-3.5 w-3.5 shrink-0 text-[var(--led-operational)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-xs font-medium">10. Business Owner</span>
                  <span className="text-[10px] font-medium text-[var(--led-operational)]">Target</span>
                </div>
              </div>
            </div>
          </section>

          {/* Right: Estimated Next Shift Rewards */}
          <section className="bv-career-panel space-y-3 p-3.5 sm:p-4">
            <div>
              <div className="bv-career-eyebrow">Pay simulation · {payrollPolicy.label}</div>
              <h2 className="mt-0.5 text-base font-medium text-[var(--text-primary)]">Estimated next shift</h2>
            </div>
            <div className="space-y-2">
              <MoneyRow label="Base shift salary" value={formatUsd(rewards.baseShift, state.settings)} />
              <MoneyRow label="On-time attendance" value={formatUsd(rewards.punctuality, state.settings)} />
              <MoneyRow label="Completion bonus" value={formatUsd(rewards.completion, state.settings)} />
              <MoneyRow label="Optional overtime" value={formatUsd(rewards.overtime, state.settings)} />
              <MoneyRow label="Daily Operations Report" value={formatUsd(rewards.dailyReport, state.settings)} />
              <MoneyRow label="Skills Checkpoint" value={formatUsd(rewards.skillsCheckpoint, state.settings)} />
            </div>
            <div className="bv-career-subsection space-y-2">
              <MoneyRow label="Maximum gross reward" value={formatUsd(rewards.grossMax, state.settings)} emphasis />
              <MoneyRow
                label={`Income tax (${(payrollPolicy.incomeTaxRate * 100).toFixed(1)}%)`}
                value={'−' + formatUsd(rewards.incomeTax, state.settings)}
              />
              <MoneyRow
                label={`Social contrib. (${(payrollPolicy.socialContributionRate * 100).toFixed(1)}%)`}
                value={'−' + formatUsd(rewards.socialContribution, state.settings)}
              />
              <MoneyRow label="Daily living cost" value={'−' + formatUsd(rewards.livingCost, state.settings)} />
              <MoneyRow label="Estimated net deposited" value={formatUsd(rewards.netMax, state.settings)} emphasis tone="emerald" />
            </div>
            <div className="bv-career-subsection space-y-1.5 text-xs text-[var(--text-secondary)]">
              <div className="flex justify-between gap-2">
                <span>Ideal shifts to Restaurant</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {capital.estimatedShiftsToRestaurant === null ? '—' : `${capital.estimatedShiftsToRestaurant} shifts`}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Base-only net / shift</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {formatUsd(rewards.baseOnlyNet, state.settings)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Base-only shifts to Restaurant</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)]">
                  {capital.estimatedShiftsBaseOnly === null ? '—' : `${capital.estimatedShiftsBaseOnly} shifts`}
                </span>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {levelMultiplier.toFixed(2)}× rank × {(1 + meritRating.meritBonusRate).toFixed(2)}× merit = {salaryMultiplier.toFixed(2)}× pay multiplier. Player progression reward anchored to Restaurant reference price.
            </p>
          </section>
        </div>
      )}

      {/* TAB 3: CONTRACT & LEDGER */}
      {activeTab === 'contract' && (
        <div className="min-w-0 space-y-3.5">
          {/* Employment Contract & Policy Controls */}
          <section className="bv-career-panel min-w-0 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="bv-career-eyebrow">Contract &amp; roster</div>
                <h2 className="mt-0.5 text-base font-medium text-[var(--text-primary)]">
                  {TXT_COMPANY.name} · {position.department}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {TXT_COMPANY.headquarters} · Changes apply to future shifts only{career.currentShift ? ' (locked during active shift)' : ''}.
                </p>
              </div>
              <div className="grid w-full gap-2.5 sm:w-auto sm:grid-cols-2">
                <div>
                  <label htmlFor="txt-shift-slot" className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Contracted shift slot
                  </label>
                  <select
                    id="txt-shift-slot"
                    value={shiftSlot.id}
                    disabled={Boolean(career.currentShift)}
                    onChange={(event) => onChangeShiftSlot(event.target.value as TxtShiftSlotId)}
                    className="min-h-10 w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-45"
                  >
                    {(Object.keys(TXT_SHIFT_SLOTS) as TxtShiftSlotId[]).map((id) => (
                      <option key={id} value={id}>
                        {TXT_SHIFT_SLOTS[id].label} ({TXT_SHIFT_SLOTS[id].windowLabel})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="txt-payroll-jurisdiction" className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Payroll simulation preset
                  </label>
                  <select
                    id="txt-payroll-jurisdiction"
                    value={payrollPolicy.id}
                    disabled={Boolean(career.currentShift)}
                    onChange={(event) => onChangeJurisdiction(event.target.value as TxtCareerJurisdictionId)}
                    className="min-h-10 w-full border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-45"
                  >
                    {(Object.keys(TXT_CAREER_JURISDICTIONS) as TxtCareerJurisdictionId[]).map((id) => (
                      <option key={id} value={id}>
                        {TXT_CAREER_JURISDICTIONS[id].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2.5 border-t border-[var(--border-subtle)] pt-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="min-w-0 text-[var(--text-secondary)]">
                Active policy: <strong className="text-[var(--text-primary)]">{payrollPolicy.label}</strong> — {payrollPolicy.note}
              </span>
              <button
                type="button"
                aria-expanded={showPolicyMatrix}
                onClick={() => setShowPolicyMatrix((open) => !open)}
                className="min-h-10 w-full shrink-0 cursor-pointer border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--accent-gold-bright)] transition-colors hover:border-[var(--border-gold)] sm:min-h-9 sm:w-auto"
              >
                {showPolicyMatrix ? 'Hide preset comparison' : 'Compare presets'}
              </button>
            </div>

            {showPolicyMatrix && (
              <div className="mt-3 min-w-0 border-t border-[var(--border-subtle)] pt-2.5">
                {/* Mobile stacked preset cards — zero horizontal overflow */}
                <div className="grid gap-2 sm:hidden">
                  {jurisdictionComparison.map((row) => {
                    const active = row.id === payrollPolicy.id;
                    return (
                      <div
                        key={row.id}
                        className={
                          'border p-2.5 text-xs ' +
                          (active
                            ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]')
                        }
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">{row.label}</span>
                          {active && (
                            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-bright)]">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                          <div className="flex justify-between gap-1">
                            <span className="text-[var(--text-muted)]">Tax/Soc</span>
                            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                              {(row.incomeTaxRate * 100).toFixed(1)}% / {(row.socialContributionRate * 100).toFixed(1)}%
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-[var(--text-muted)]">Living</span>
                            <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                              {formatUsd(fromNumber(row.dailyLivingCostUsd), state.settings)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-[var(--text-muted)]">Net/shift</span>
                            <span className="font-mono font-semibold tabular-nums text-[var(--led-operational)]">
                              {formatUsd(row.netMax, state.settings)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-1">
                            <span className="text-[var(--text-muted)]">Shifts</span>
                            <span className="font-mono font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                              {row.estimatedShiftsToRestaurant === null ? '—' : row.estimatedShiftsToRestaurant}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop comparison table */}
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      <tr>
                        <th className="px-2.5 py-2 font-medium">Preset</th>
                        <th className="px-2.5 py-2 font-medium">Tax / Social</th>
                        <th className="px-2.5 py-2 font-medium">Living cost</th>
                        <th className="px-2.5 py-2 font-medium">Est. Net / Shift</th>
                        <th className="px-2.5 py-2 font-medium">Eff. Deduct.</th>
                        <th className="px-2.5 py-2 text-right font-medium">Shifts to Restaurant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jurisdictionComparison.map((row) => {
                        const active = row.id === payrollPolicy.id;
                        return (
                          <tr
                            key={row.id}
                            className={
                              'border-t border-[var(--border-subtle)] ' +
                              (active
                                ? 'bg-[var(--nav-active-bg)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]')
                            }
                          >
                            <td className="px-2.5 py-2 font-medium">
                              {row.label}
                              {active && (
                                <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-gold-bright)]">
                                  Active
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-2 font-mono tabular-nums">
                              {(row.incomeTaxRate * 100).toFixed(1)}% / {(row.socialContributionRate * 100).toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 font-mono tabular-nums">
                              {formatUsd(fromNumber(row.dailyLivingCostUsd), state.settings)}
                            </td>
                            <td className="px-2.5 py-2 font-mono tabular-nums text-[var(--led-operational)]">
                              {formatUsd(row.netMax, state.settings)}
                            </td>
                            <td className="px-2.5 py-2 font-mono tabular-nums">
                              {row.effectiveDeductionPct.toFixed(1)}%
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[var(--accent-gold-bright)]">
                              {row.estimatedShiftsToRestaurant === null ? '—' : row.estimatedShiftsToRestaurant}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* Bounded Paginated Payroll Ledger */}
          <section className="bv-career-panel min-w-0 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2 className="text-base font-medium text-[var(--text-primary)]">Payroll ledger</h2>
              </div>
              <div className="grid w-full grid-cols-4 gap-1 sm:flex sm:w-auto" role="group" aria-label="Filter payroll history">
                {([
                  ['all', 'All'],
                  ['on-time', 'On-time'],
                  ['late', 'Late'],
                  ['overtime', 'Overtime'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={payrollFilter === id}
                    onClick={() => {
                      setPayrollFilter(id);
                      setPayrollPage(1);
                    }}
                    className={
                      'min-h-10 cursor-pointer whitespace-nowrap border px-1.5 py-1 text-[11px] transition-colors sm:min-h-9 sm:px-2.5 sm:text-xs ' +
                      (payrollFilter === id
                        ? 'border-[var(--border-gold)] bg-[var(--nav-active-bg)] font-medium text-[var(--accent-gold-bright)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] sm:border-transparent')
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact 4-Metric Ledger Summary Bar */}
            <div className="mt-3 grid grid-cols-2 gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Gross earned</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatUsd(ledger.grossTotal, state.settings)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Net deposited</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--led-operational)]">
                  {formatUsd(ledger.netTotal, state.settings)}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Shifts paid</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {ledger.shiftsPaid}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Avg net / shift</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatUsd(ledger.averageNetPerShift, state.settings)}
                </div>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span>
                Withheld: Tax {formatUsd(ledger.incomeTaxTotal, state.settings)} · Social {formatUsd(ledger.socialTotal, state.settings)} · Living {formatUsd(ledger.livingTotal, state.settings)}
              </span>
              <span>Recent {ledger.entryCount} entries (cap {TXT_CAREER_POLICY.maximumPayrollHistory})</span>
            </div>

            {paginatedPayroll.items.length === 0 ? (
              <p className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                {career.payrollHistory.length === 0
                  ? 'No payroll entries yet. Complete a shift to create the first entry.'
                  : 'No payroll entries match this filter.'}
              </p>
            ) : (
              <>
                <div className="mt-3 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {paginatedPayroll.items.map((entry) => (
                    <details key={entry.id} className="py-2.5">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--text-primary)]">{entry.description}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)]">
                            <span>World day {entry.dayNumber}</span>
                            {entry.attendanceStatus && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className={entry.attendanceStatus === 'on-time' ? 'text-[var(--led-operational)]' : 'text-[var(--led-warning)]'}>
                                  {entry.attendanceStatus === 'on-time' ? 'On-time' : 'Late'}
                                </span>
                              </>
                            )}
                            {entry.overtime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--accent-gold-bright)]">Overtime</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>
                              {new Date(entry.timestamp).toLocaleDateString('en-US', {
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono font-semibold tabular-nums text-[var(--led-operational)]">
                            +{formatUsd(entry.amount, state.settings)}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">Net · details</div>
                        </div>
                      </summary>
                      <div className="mt-2 grid gap-1.5 bg-[var(--bg-inset)] p-2.5">
                        <MoneyRow label="Gross reward" value={formatUsd(entry.grossAmount ?? entry.amount, state.settings)} />
                        <MoneyRow label="Income tax" value={'−' + formatUsd(entry.incomeTaxAmount ?? ZERO, state.settings)} />
                        <MoneyRow label="Social contribution" value={'−' + formatUsd(entry.socialContributionAmount ?? ZERO, state.settings)} />
                        <MoneyRow label="Daily living cost" value={'−' + formatUsd(entry.livingCostAmount ?? ZERO, state.settings)} />
                        <MoneyRow label="Net deposited" value={formatUsd(entry.amount, state.settings)} emphasis />
                      </div>
                    </details>
                  ))}
                </div>

                {paginatedPayroll.totalPages > 1 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    <span className="text-[var(--text-muted)]">
                      Showing {paginatedPayroll.startIndex + 1}–{paginatedPayroll.endIndex} of {paginatedPayroll.totalItems}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={paginatedPayroll.page <= 1}
                        onClick={() => setPayrollPage((p) => Math.max(1, p - 1))}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Prev</span>
                      </button>
                      <span className="px-2 font-mono tabular-nums text-[var(--text-secondary)]">
                        {paginatedPayroll.page} / {paginatedPayroll.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={paginatedPayroll.page >= paginatedPayroll.totalPages}
                        onClick={() => setPayrollPage((p) => Math.min(paginatedPayroll.totalPages, p + 1))}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
                      >
                        <span>Next</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {policyHandlers && activeTab === 'leave-overtime' && (
        <LeaveOvertimePanel state={state} handlers={policyHandlers} />
      )}

      {policyHandlers && activeTab === 'business-income' && (
        <OutsideBusinessIncomePanel state={state} handlers={policyHandlers} />
      )}

      {policyHandlers && activeTab === 'exit' && (
        <ResignationExitPanel state={state} handlers={policyHandlers} />
      )}
    </section>
  );
}
