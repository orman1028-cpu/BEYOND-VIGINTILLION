import { useState } from 'react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Lightbulb,
  PieChart,
  Plus,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { formatBN } from '../../engine/bigNum';
import {
  BUDGET_PRESETS,
  type BudgetPresetId,
  type PfmAnalyticsSnapshot,
  type PfmState,
} from '../../engine/finance/pfm';
import { decimalStringToMinorUnits, formatMinorUnits, type MinorUnits } from '../../engine/finance/money';
import type { OwnerPayoutKind } from '../../engine/finance/ownerCompensation';
import type { GameState } from '../../engine/types';
import { getCurrencySymbol } from '../../utils/format';
import { LuxuryGlassCard } from '../ui/LuxuryGlassCard';
import { getBpeStationOfficer } from '../../engine/npc/registry';
import { BpeNpcBanner } from './BpeNpcBanner';

const PFM_ADVISOR = getBpeStationOfficer('pfm');

interface PfmDeskSceneProps {
  state: GameState;
  pfm: PfmState;
  snapshot: PfmAnalyticsSnapshot;
  pendingOutboxCount: number;
  onSelectBudgetPreset: (preset: Exclude<BudgetPresetId, 'CUSTOM'>) => void;
  onSetCustomBudget: (needsPct: number, wantsPct: number, savingsPct: number) => void;
  onUpdateEnvelope: (envelopeId: string, newAllocatedMinor: MinorUnits) => void;
  onAddGoal: (name: string, targetMinor: MinorUnits) => void;
  onOwnerPayout: (kind: OwnerPayoutKind, amountMinor: MinorUnits) => void;
}

export function PfmDeskScene({
  state,
  pfm,
  snapshot,
  pendingOutboxCount,
  onSelectBudgetPreset,
  onSetCustomBudget,
  onUpdateEnvelope,
  onAddGoal,
  onOwnerPayout,
}: PfmDeskSceneProps) {
  const [goalName, setGoalName] = useState('');
  const [goalTargetInput, setGoalTargetInput] = useState('500');
  const [allocInputs, setAllocInputs] = useState<Record<string, string>>({});
  const [customNeeds, setCustomNeeds] = useState(50);
  const [customWants, setCustomWants] = useState(30);

  const [payoutKind, setPayoutKind] = useState<OwnerPayoutKind>('OWNER_SALARY');
  const [payoutInput, setPayoutInput] = useState('250');
  const [pfmTab, setPfmTab] = useState<'envelopes' | 'budget' | 'coach'>('envelopes');

  const ownsCompany = Object.values(state.businesses).some((b) => b.owned > 0);
  const corpCashFormatted = formatBN(state.cash, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
  });

  const handleAddGoal = () => {
    const targetMinor = decimalStringToMinorUnits(goalTargetInput, 'USD');
    if (!goalName.trim() || !targetMinor || targetMinor <= 0n) return;
    onAddGoal(goalName.trim(), targetMinor);
    setGoalName('');
  };

  const handleOwnerPayout = () => {
    const amt = decimalStringToMinorUnits(payoutInput, 'USD');
    if (!amt || amt <= 0n) return;
    onOwnerPayout(payoutKind, amt);
  };

  const unlockedCount = snapshot.achievements.filter((a) => a.unlocked).length;

  return (
    <div className="space-y-2">
      <BpeNpcBanner
        officer={PFM_ADVISOR}
        secondaryNote={`Read-only mode · ${snapshot.eligibleRealTransactions} settled entries · ${snapshot.excludedInternalTransfers} self-transfers excluded${pendingOutboxCount > 0 ? ` · ${pendingOutboxCount} pending` : ''}`}
      />

      {/* Compact 4-Metric Health & Discipline Strip */}
      <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-white/[0.08] lg:grid-cols-4">
        <div className="flex items-center justify-between gap-1.5 bg-[var(--accent-gold)]/[0.06] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
          <div className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-gold)]">Health Score</div>
          <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap font-mono">
            <span className="text-xs font-bold tabular-nums text-[var(--text-primary)] sm:text-base">{snapshot.healthScore}</span>
            <span className="text-[10px] text-[var(--text-muted)] sm:hidden">/100</span>
            <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">/100 · {snapshot.level}</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
          <div className="truncate text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">Real Savings Rate</div>
          <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
            {(Number(snapshot.savingsRateBps) / 100).toFixed(1)}%
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
          <div className="truncate text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">Unallocated Liquid</div>
          <div className="flex items-baseline gap-1.5 font-mono">
            <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
              {formatMinorUnits(snapshot.unallocatedLiquidMinor, 'USD', { compact: true })}
            </span>
            <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">
              / {formatMinorUnits(snapshot.totalAllocatedVirtualMinor, 'USD', { compact: true })} alloc
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
          <div className="truncate text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)]">Discipline Rating</div>
          <div className="flex items-baseline gap-1.5 font-mono">
            <span className="text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-base">
              {snapshot.leaderboardDisciplineScore}
            </span>
            <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">
              · Stab {snapshot.leaderboardStabilityScore}/100
            </span>
          </div>
        </div>
      </div>

      {/* 3-Tab PFM Workspace Selector */}
      <div
        role="tablist"
        aria-label="PFM Desk tools"
        className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
      >
        {([
          { id: 'envelopes', label: `Envelopes & Goals (${pfm.envelopes.length})`, shortLabel: `Envelopes (${pfm.envelopes.length})`, icon: Target },
          { id: 'budget', label: 'Budget & Payouts', shortLabel: 'Budget & Pay', icon: PieChart },
          { id: 'coach', label: `Coach & Badges (${unlockedCount}/${snapshot.achievements.length})`, shortLabel: `Badges (${unlockedCount}/${snapshot.achievements.length})`, icon: Award },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = pfmTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPfmTab(tab.id)}
              className={
                'inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold transition sm:text-xs ' +
                (active ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Virtual Envelopes & New Goal */}
      {pfmTab === 'envelopes' && (
        <LuxuryGlassCard className="p-2.5! sm:p-4! space-y-2 max-h-[245px] overflow-y-auto sm:max-h-none sm:overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Target className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Virtual Envelopes (BV Reserve &amp; BV Pocket)</h3>
            </div>
            <span className="hidden text-[10px] text-[var(--text-muted)] sm:inline">Virtual tags do not alter total wealth</span>
          </div>

          <div className="grid gap-2 sm:max-h-[205px] sm:overflow-y-auto sm:pr-0.5 md:grid-cols-2">
            {pfm.envelopes.map((env) => {
              const pct = env.targetMinor > 0n ? Math.min(100, Number((env.allocatedMinor * 100n) / env.targetMinor)) : 0;
              const inputVal = allocInputs[env.id] ?? (Number(env.allocatedMinor) / 100).toString();
              return (
                <div key={env.id} className="space-y-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{env.name}</div>
                      <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{env.kind}</div>
                    </div>
                    <div className="shrink-0 text-right text-[11px] tabular-nums text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">{formatMinorUnits(env.allocatedMinor, 'USD', { compact: false })}</span>
                      {' / '}
                      {formatMinorUnits(env.targetMinor, 'USD', { compact: false })}
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div
                      className="h-full w-full origin-left bg-[var(--accent-gold)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Allocate ${env.name}`}
                      value={inputVal}
                      onChange={(e) => setAllocInputs((prev) => ({ ...prev, [env.id]: e.target.value }))}
                      className="min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-xs tabular-nums text-[var(--text-primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const minor = decimalStringToMinorUnits(inputVal, 'USD');
                        if (minor !== null && minor >= 0n) onUpdateEnvelope(env.id, minor);
                      }}
                      className="rounded-lg border border-[var(--border-gold)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]"
                    >
                      Assign
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-2 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 space-y-1 text-[11px] text-[var(--text-secondary)]">
              New Savings Goal
              <input type="text" maxLength={48} placeholder="e.g. First Restaurant Fund" value={goalName} onChange={(e) => setGoalName(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]" />
            </label>
            <div className="flex items-end gap-2">
              <label className="w-28 space-y-1 text-[11px] text-[var(--text-secondary)] sm:w-32">
                Target (USD)
                <input type="text" inputMode="decimal" value={goalTargetInput} onChange={(e) => setGoalTargetInput(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--text-primary)]" />
              </label>
              <button type="button" disabled={!goalName.trim()} onClick={handleAddGoal} className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3.5 py-1.5 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add goal
              </button>
            </div>
          </div>
        </LuxuryGlassCard>
      )}

      {/* Tab 2: Budget Rules & Owner Compensation */}
      {pfmTab === 'budget' && (
        <div className="grid max-h-[245px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <PieChart className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Budget Rule</h3>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(BUDGET_PRESETS) as Array<Exclude<BudgetPresetId, 'CUSTOM'>>).map((key) => {
                const active = pfm.budget.preset === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectBudgetPreset(key)}
                    className={'rounded-xl border p-2 text-left text-[11px] transition ' + (active ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/15 text-[var(--text-primary)]' : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]')}
                  >
                    <div className="font-semibold">{key.charAt(0) + key.slice(1).toLowerCase()}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {Number(BUDGET_PRESETS[key].needsBps) / 100}/{Number(BUDGET_PRESETS[key].wantsBps) / 100}/{Number(BUDGET_PRESETS[key].savingsBps) / 100}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Custom Needs / Wants / Savings</span>
                <span className="font-semibold text-[var(--text-primary)]">{customNeeds}% / {customWants}% / {Math.max(0, 100 - customNeeds - customWants)}%</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input type="range" min={10} max={80} value={customNeeds} onChange={(e) => setCustomNeeds(Number(e.target.value))} aria-label="Needs percentage" className="accent-[var(--accent-gold)]" />
                <input type="range" min={0} max={Math.max(0, 90 - customNeeds)} value={customWants} onChange={(e) => setCustomWants(Number(e.target.value))} aria-label="Wants percentage" className="accent-[var(--accent-gold)]" />
              </div>
              <button type="button" onClick={() => onSetCustomBudget(customNeeds, customWants, Math.max(0, 100 - customNeeds - customWants))} className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]">
                Apply custom split
              </button>
            </div>
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Briefcase className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Owner Compensation (Corp → Personal)</h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Corporate cash stays strictly isolated. Payouts require an owned company and post balanced entries to both ledgers.
            </p>
            <div className="flex justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
              <span className="text-[var(--text-muted)]">Available corporate cash</span>
              <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{corpCashFormatted}</span>
            </div>
            {!ownsCompany ? (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5 text-xs text-[var(--text-muted)]">
                Acquire your first operating business to unlock owner salary, dividends, and draws.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['OWNER_SALARY', 'Owner Salary'],
                    ['OWNER_DIVIDEND', 'Dividend'],
                    ['OWNER_DRAW', 'Owner Draw'],
                  ] as const).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setPayoutKind(kind)}
                      className={'rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ' + (payoutKind === kind ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)]')}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input type="text" inputMode="decimal" value={payoutInput} onChange={(e) => setPayoutInput(e.target.value)} aria-label="Owner payout amount" className="min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
                  <button type="button" onClick={handleOwnerPayout} className="rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)]">
                    Disburse
                  </button>
                </div>
              </div>
            )}
          </LuxuryGlassCard>
        </div>
      )}

      {/* Tab 3: Financial Coach & Verified Achievements */}
      {pfmTab === 'coach' && (
        <div className="grid max-h-[245px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Financial Coach</h3>
            </div>
            <div className="max-h-[245px] space-y-2 overflow-y-auto pr-0.5">
              {snapshot.coachTips.map((tip) => (
                <div key={tip.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{tip.title}</div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">{tip.message}</p>
                </div>
              ))}
            </div>
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Award className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Verified Achievements</h3>
              </div>
              <span className="text-[10px] font-mono text-[var(--text-muted)]">{unlockedCount}/{snapshot.achievements.length}</span>
            </div>
            <div className="grid max-h-[245px] gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
              {snapshot.achievements.map((ach) => (
                <div key={ach.id} className={'rounded-xl border p-2.5 ' + (ach.unlocked ? 'border-[#D4AF37]/45 bg-[#D4AF37]/10' : 'border-[var(--border-default)] bg-[var(--bg-inset)]')}>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-xs font-semibold text-[var(--text-primary)]">{ach.title}</span>
                    {ach.unlocked ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-secondary)]">{ach.description}</p>
                  <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{ach.progressText}</div>
                </div>
              ))}
            </div>
          </LuxuryGlassCard>
        </div>
      )}
    </div>
  );
}

