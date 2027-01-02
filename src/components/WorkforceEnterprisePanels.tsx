import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  ArrowRight,
  Check,
  GraduationCap,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { fromNumber, type BigNum } from '../engine/bigNum';
import { JOB_ROLES } from '../engine/workforce';
import { getTalentTierDefinition } from '../engine/talent';
import {
  WORKFORCE_BENEFITS_TIERS,
  WORKFORCE_JOB_GRADES,
  WORKFORCE_LEAVE_CATALOG,
  WORKFORCE_MATURITY_TIERS,
  WORKFORCE_RECRUITMENT_STRATEGIES,
  WORKFORCE_RIVAL_ARCHETYPES,
  WORKFORCE_STRATEGIES,
  WORKFORCE_TRAINING_PROGRAMS,
  getEnterprise,
  simulateWorkforceScenario,
  type WorkforceIntelligenceSnapshot,
} from '../engine/workforceEnterprise';
import type {
  EconomicSummary,
  GameState,
  NavTab,
  WorkforceBenefitsTier,
  WorkforceEnterpriseState,
  WorkforceGrievanceRecord,
  WorkforceIncidentRecord,
  WorkforceRecruitmentStrategy,
  WorkforceStrategyId,
  WorkforceTrainingProgramId,
} from '../engine/types';
import { formatMoney } from '../utils/format';
import { StatusLED } from './ui';

const fieldCls =
  'min-h-8 w-full rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)] transition-colors';
const lblCls =
  'block space-y-1 text-[9.5px] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]';
const panelCls =
  'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5';
const goldBtn =
  'min-h-8 rounded-md border border-[var(--accent-gold)] bg-[var(--accent-gold-muted)] px-2.5 text-[10.5px] font-semibold text-[var(--accent-gold-soft)] hover:bg-[var(--accent-gold)] hover:text-[#000000] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap';
const ghostBtn =
  'min-h-8 rounded-md border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 text-[10.5px] font-medium text-[var(--text-primary)] hover:border-[var(--border-gold)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap';

export interface WorkforceEnterpriseHandlers {
  onSetRecruitmentStrategy: (strategy: WorkforceRecruitmentStrategy) => void;
  onSourceCandidates: (businessId: string, roleId: string, count?: number) => void;
  onAdvanceCandidate: (candidateId: string, action: 'assess' | 'interview' | 'offer' | 'hire' | 'reject', offerMult?: number) => void;
  onTransferEmployees: (fromBusinessId: string, toBusinessId: string, roleId: string, count: BigNum, reason?: string) => void;
  onToggleStrategy: (strategyId: WorkforceStrategyId) => void;
  onSetBenefitsTier: (tier: WorkforceBenefitsTier) => void;
  onSetBonusPoolPct: (pct: number) => void;
  onSetSalaryBand: (roleId: string, mult: number) => void;
  onInvestTraining: (programId: WorkforceTrainingProgramId, businessId: string) => void;
  onConductReview: (businessId: string, roleId: string) => void;
  onPromoteGrade: (businessId: string, roleId: string) => void;
  onRecordIncident: (businessId: string, severity: WorkforceIncidentRecord['severity'], title: string) => void;
  onResolveIncident: (incidentId: string, resolution: string) => void;
  onFileGrievance: (businessId: string, category: WorkforceGrievanceRecord['category'], summary: string) => void;
  onResolveGrievance: (grievanceId: string, resolution: string) => void;
  onUnionAction: (action: 'recognize' | 'bargain' | 'trigger_dispute' | 'resolve_dispute', topic?: string) => void;
  onUpdatePolicy: (patch: Partial<WorkforceEnterpriseState['companyPolicyNotes']>) => void;
  onNavigateTab?: (tab: NavTab) => void;
}

function MeterBar({ label, value, tone = 'gold', suffix = '' }: { label: string; value: number; tone?: 'gold' | 'emerald' | 'amber' | 'rose'; suffix?: string }) {
  const color =
    tone === 'emerald'
      ? 'bg-[var(--led-operational)]'
      : tone === 'amber'
        ? 'bg-[var(--led-warning)]'
        : tone === 'rose'
          ? 'bg-[var(--led-critical)]'
          : 'bg-[var(--accent-gold)]';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono tabular-nums font-semibold text-[var(--text-primary)]">{value}{suffix}</span>
      </div>
      <div className="h-1.5 bg-[var(--bg-inset)] overflow-hidden">
        <div className={`h-full origin-left transition-transform ${color}`} style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, value / 100))})` }} />
      </div>
    </div>
  );
}

export function EnterpriseOverviewSection({
  intel,
  state,
  onNavigateTab,
}: {
  intel: WorkforceIntelligenceSnapshot;
  state: GameState;
  onNavigateTab?: (tab: NavTab) => void;
}) {
  return (
    <div className="space-y-2.5">
      {/* 7-Tier HR Maturity Ladder */}
      <section className={panelCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
              HR Maturity Tier {intel.maturityTier.tier} / 7 · {intel.maturityTier.name}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)] truncate">{intel.maturityTier.description}</p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              <div className="text-[9px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Excellence</div>
              <div className="font-mono text-base font-semibold leading-none tabular-nums text-[var(--accent-gold-soft)]">{intel.excellenceScore}/100</div>
            </div>
            {onNavigateTab && (
              <button type="button" onClick={() => onNavigateTab('organization')} className={ghostBtn}>
                <span className="inline-flex items-center gap-1">Organization <ArrowRight className="h-3 w-3" /></span>
              </button>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {WORKFORCE_MATURITY_TIERS.map((t) => {
            const isActive = t.tier === intel.maturityTier.tier;
            const unlocked = t.tier <= intel.maturityTier.tier;
            return (
              <div
                key={t.tier}
                data-active-status={isActive ? 'active' : unlocked ? 'unlocked' : 'locked'}
                className={`bv-active-card rounded-md border px-2 py-1.5 ${
                  isActive
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)]'
                    : unlocked
                      ? 'border-[var(--border-gold)] bg-[var(--bg-inset)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] opacity-55'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[9px] font-semibold text-[var(--accent-gold)]">T{t.tier}</span>
                  <span className="truncate text-[10px] font-semibold text-[var(--text-primary)]">{t.name}</span>
                </div>
                <div className="bv-active-card__description truncate text-[9px] text-[var(--text-muted)]">{t.features}</div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-2.5 lg:grid-cols-2">
        {/* Executive Alerts & Recommendations */}
        <section className={panelCls}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Executive Briefing & Alerts
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {intel.alerts.map((a, idx) => (
              <div key={idx} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[var(--text-primary)]">{a.title}</div>
                  <div className="text-[10px] leading-snug text-[var(--text-secondary)]">{a.detail}</div>
                </div>
                <StatusLED
                  tone={a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'info'}
                  label={a.severity}
                  size="xs"
                />
              </div>
            ))}
          </div>
          <div className="border-t border-[var(--border-subtle)] pt-2 space-y-1">
            <div className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Strategic Recommendations</div>
            {intel.recommendations.slice(0, 3).map((rec, idx) => (
              <div key={idx} className="flex items-start gap-2 text-[10px] text-[var(--text-secondary)]">
                <span className="font-mono text-[var(--accent-gold)]">0{idx + 1}</span>
                <span>{rec}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Department Coverage & Key Indicators */}
        <section className={panelCls}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
              Department Coverage
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
              Leave Liab. {formatMoney(intel.leaveLiabilityEstimate, state.settings)}
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {intel.departmentShortages.length === 0 ? (
              <div className="text-[11px] text-[var(--text-muted)]">Acquire an operating business to populate department staffing coverage.</div>
            ) : (
              intel.departmentShortages.slice(0, 8).map((dept) => (
                <MeterBar
                  key={dept.sectorId}
                  label={`${dept.name} (${Math.round(dept.assigned)} / ${Math.round(dept.required)})`}
                  value={Math.round(dept.coveragePct)}
                  suffix="%"
                  tone={dept.coveragePct >= 90 ? 'emerald' : dept.coveragePct >= 70 ? 'amber' : 'rose'}
                />
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function CandidateMarketplacePanel({
  state,
  businessId,
  roleId,
  handlers,
}: {
  state: GameState;
  businessId: string;
  roleId: string;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const openCandidates = ent.candidates.filter((c) => c.stage !== 'hired' && c.stage !== 'rejected' && c.stage !== 'poached');
  const closedCandidates = ent.candidates.filter((c) => c.stage === 'hired' || c.stage === 'rejected' || c.stage === 'poached').slice(-6);

  return (
    <section className={panelCls}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            Candidate Marketplace & Assessment Pipeline
          </h3>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Source candidates with 9 attributes, run assessments & interviews, negotiate offers, and onboard into active roles.
          </p>
        </div>
        <button
          type="button"
          disabled={!businessId || !roleId}
          onClick={() => handlers.onSourceCandidates(businessId, roleId, 3)}
          className={goldBtn}
        >
          Source 3 Candidates
        </button>
      </div>

      {/* 6 Recruitment Strategies */}
      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.values(WORKFORCE_RECRUITMENT_STRATEGIES)).map((strat) => {
          const active = ent.recruitmentStrategy === strat.id;
          return (
            <button
              key={strat.id}
              type="button"
              data-active-status={active ? 'active' : 'inactive'}
              onClick={() => handlers.onSetRecruitmentStrategy(strat.id)}
              className={`bv-active-card rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-primary)]">{strat.label}</span>
                <span className="font-mono text-[10px] text-[var(--accent-gold)]">{strat.costMult}×</span>
              </div>
              <div className="bv-active-card__description mt-0.5 text-[10px] line-clamp-1 text-[var(--text-secondary)]" title={strat.description}>{strat.description}</div>
              <div className="mt-0.5 font-mono text-[9px] text-[var(--text-muted)]">
                {strat.speedLabel} · Q{strat.qualityBonus >= 0 ? `+${strat.qualityBonus}` : strat.qualityBonus} · L{strat.loyaltyBonus >= 0 ? `+${strat.loyaltyBonus}` : strat.loyaltyBonus}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Pipeline */}
      <div className="grid gap-3 md:grid-cols-2">
        {openCandidates.length === 0 ? (
          <div className="col-span-full border border-dashed border-[var(--border-subtle)] p-4 text-xs text-[var(--text-muted)]">
            No active candidates in pipeline. Click <span className="text-[var(--accent-gold-soft)]">Source 3 Candidates</span> to populate the marketplace.
          </div>
        ) : (
          openCandidates.slice(-8).map((c) => (
            <div key={c.id} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2"><div className="text-xs font-semibold text-[var(--accent-gold-soft)]">{c.fullName}</div><span className="border px-1.5 py-0.5 text-[8px] uppercase tracking-wider" style={{ borderColor: getTalentTierDefinition(c.tierId).color, color: getTalentTierDefinition(c.tierId).color }}>{getTalentTierDefinition(c.tierId).label}</span></div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {JOB_ROLES[c.roleId]?.name ?? c.roleId} · {WORKFORCE_RECRUITMENT_STRATEGIES[c.strategy].label} · Cost {formatMoney(fromNumber(c.estimatedHireCost), state.settings, 0)}
                  </div>
                </div>
                <StatusLED tone={c.stage === 'offered' ? 'operational' : 'info'} label={c.stage} size="xs" />
              </div>
              <div className="grid grid-cols-3 gap-x-3 gap-y-1 font-mono text-[10px] tabular-nums">
                <div><span className="text-[var(--text-muted)]">Edu</span> <span className="text-[var(--text-primary)]">{c.attributes.education}</span></div>
                <div><span className="text-[var(--text-muted)]">Skill</span> <span className="text-[var(--text-primary)]">{c.attributes.technicalSkills}</span></div>
                <div><span className="text-[var(--text-muted)]">Exp</span> <span className="text-[var(--text-primary)]">{c.attributes.experience}</span></div>
                <div><span className="text-[var(--text-muted)]">Lead</span> <span className="text-[var(--text-primary)]">{c.attributes.leadership}</span></div>
                <div><span className="text-[var(--text-muted)]">Adapt</span> <span className="text-[var(--text-primary)]">{c.attributes.adaptability}</span></div>
                <div><span className="text-[var(--text-muted)]">Prod</span> <span className="text-[var(--text-primary)]">{c.attributes.productivity}</span></div>
                <div><span className="text-[var(--text-muted)]">Loyal</span> <span className="text-[var(--text-primary)]">{c.attributes.loyalty}</span></div>
                <div><span className="text-[var(--text-muted)]">Amb</span> <span className="text-[var(--text-primary)]">{c.attributes.ambition}</span></div>
                <div><span className="text-[var(--text-muted)]">Ask</span> <span className="text-[var(--accent-gold)]">{c.attributes.salaryExpectation}×</span></div>
              </div>
              {(c.assessmentScore !== undefined || c.interviewScore !== undefined) && (
                <div className="text-[10px] font-mono text-[var(--text-secondary)]">
                  {c.assessmentScore !== undefined ? `Assessment ${c.assessmentScore}/100 ` : ''}
                  {c.interviewScore !== undefined ? `· Interview ${c.interviewScore}/100` : ''}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {c.stage === 'sourced' && (
                  <button type="button" onClick={() => handlers.onAdvanceCandidate(c.id, 'assess')} className={ghostBtn}>Assess</button>
                )}
                {(c.stage === 'sourced' || c.stage === 'assessed') && (
                  <button type="button" onClick={() => handlers.onAdvanceCandidate(c.id, 'interview')} className={ghostBtn}>Interview</button>
                )}
                {c.stage === 'interviewed' && (
                  <button type="button" onClick={() => handlers.onAdvanceCandidate(c.id, 'offer', c.attributes.salaryExpectation)} className={goldBtn}>
                    Offer {c.attributes.salaryExpectation}×
                  </button>
                )}
                {c.stage === 'offered' && (
                  <button type="button" onClick={() => handlers.onAdvanceCandidate(c.id, 'hire')} className={goldBtn}>
                    Hire & Onboard
                  </button>
                )}
                <button type="button" onClick={() => handlers.onAdvanceCandidate(c.id, 'reject')} className={ghostBtn}>Reject</button>
              </div>
            </div>
          ))
        )}
      </div>

      {closedCandidates.length > 0 && (
        <div className="border-t border-[var(--border-subtle)] pt-3 text-[10px] text-[var(--text-muted)]">
          Recent closed outcomes:{' '}
          {closedCandidates.map((c) => `${c.fullName} (${c.stage})`).join(' · ')}
        </div>
      )}
    </section>
  );
}

export function EmployeeTransfersAndGradesPanel({
  state,
  economy,
  businessId,
  roleId,
  handlers,
}: {
  state: GameState;
  economy: EconomicSummary;
  businessId: string;
  roleId: string;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const owned = Object.values(economy.businesses).filter((b) => b.state.owned > 0);
  const [targetBizId, setTargetBizId] = useState(owned.find((b) => b.def.id !== businessId)?.def.id ?? '');
  useEffect(() => {
    const valid = owned.some((b) => b.def.id === targetBizId && b.def.id !== businessId);
    if (!valid) {
      setTargetBizId(owned.find((b) => b.def.id !== businessId)?.def.id ?? '');
    }
  }, [businessId, targetBizId, owned]);
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState('Shift capacity balancing');

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={panelCls}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            Inter-Business Employee Transfer
          </h3>
          {handlers.onNavigateTab && (
            <button type="button" onClick={() => handlers.onNavigateTab?.('organization')} className="text-[10px] text-[var(--accent-gold)] hover:underline cursor-pointer">
              Executive Hierarchy →
            </button>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <label className={lblCls}>
            Destination Business
            <select value={targetBizId} onChange={(e) => setTargetBizId(e.target.value)} className={fieldCls}>
              <option value="">Select destination</option>
              {owned.filter((b) => b.def.id !== businessId).map((b) => (
                <option key={b.def.id} value={b.def.id}>{b.def.name}</option>
              ))}
            </select>
          </label>
          <label className={lblCls}>
            Headcount
            <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" className={fieldCls} />
          </label>
        </div>
        <label className={lblCls}>
          Transfer Reason
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={fieldCls} />
        </label>
        <button
          type="button"
          disabled={!businessId || !targetBizId || !roleId}
          onClick={() => handlers.onTransferEmployees(businessId, targetBizId, roleId, fromNumber(Math.max(1, Math.floor(Number(qty) || 1))), reason)}
          className={goldBtn}
        >
          Transfer Assigned Cohort
        </button>
        {ent.transfers.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-1 text-[11px] text-[var(--text-secondary)]">
            {ent.transfers.slice(-4).reverse().map((t) => (
              <div key={t.id} className="font-mono text-[10px]">
                D{t.day} · {t.fromBusinessId} → {t.toBusinessId} · {t.roleId} ({t.reason})
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={panelCls}>
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
          Job Grades & Salary Bands (G1–G7)
        </h3>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {WORKFORCE_JOB_GRADES.map((g) => (
            <div key={g.grade} className="rounded-md flex items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[11px]">
              <div className="min-w-0 truncate">
                <span className="font-mono font-semibold text-[var(--accent-gold)] mr-1.5">{g.code}</span>
                <span className="text-[var(--text-primary)]">{g.title}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                {g.bandMin.toFixed(2)}–{g.bandMax.toFixed(2)}×
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function CompensationPolicyPanel({
  state,
  roleId,
  handlers,
}: {
  state: GameState;
  roleId: string;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const currentBand = ent.salaryBandMults[roleId] ?? 1;
  const [bandInput, setBandInput] = useState(String(currentBand));
  useEffect(() => {
    setBandInput(String(currentBand));
  }, [roleId, currentBand]);

  return (
    <section className={panelCls}>
      <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
        Benefits, Bonus Pool & Role Salary Bands
      </h3>
      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.entries(WORKFORCE_BENEFITS_TIERS) as Array<[WorkforceBenefitsTier, typeof WORKFORCE_BENEFITS_TIERS[WorkforceBenefitsTier]]>).map(([id, def]) => {
          const active = ent.benefitsTier === id;
          return (
            <button
              key={id}
              type="button"
              data-active-status={active ? 'active' : 'inactive'}
              onClick={() => handlers.onSetBenefitsTier(id)}
              className={`bv-active-card rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]'
              }`}
            >
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">{def.label}</div>
              <div className="bv-active-card__description mt-0.5 text-[9.5px] line-clamp-1 text-[var(--text-secondary)]" title={def.description}>{def.description}</div>
              <div className="mt-0.5 font-mono text-[9.5px] text-[var(--accent-gold)]">
                +{Math.round(def.payrollDelta * 100)}% pay · Ret {def.retentionDelta >= 0 ? `+${def.retentionDelta}` : def.retentionDelta}%
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={lblCls}>
          Performance Bonus Pool: <span className="font-mono text-[var(--accent-gold-soft)]">{ent.bonusPoolPct}%</span>
          <input
            type="range"
            min={0}
            max={25}
            step={1}
            value={ent.bonusPoolPct}
            onChange={(e) => handlers.onSetBonusPoolPct(Number(e.target.value))}
            className="w-full accent-[#d4af37]"
          />
        </label>
        <div className="flex items-end gap-2">
          <label className={`${lblCls} flex-1`}>
            Salary Band Mult ({JOB_ROLES[roleId]?.name ?? roleId})
            <input value={bandInput} onChange={(e) => setBandInput(e.target.value)} className={fieldCls} />
          </label>
          <button type="button" disabled={!roleId} onClick={() => handlers.onSetSalaryBand(roleId, Number(bandInput) || 1)} className={goldBtn}>
            Save Band
          </button>
        </div>
      </div>
    </section>
  );
}

export function PerformanceDevelopmentSection({
  state,
  intel,
  businessId,
  roleId,
  handlers,
}: {
  state: GameState;
  intel: WorkforceIntelligenceSnapshot;
  businessId: string;
  roleId: string;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const currentGrade = ent.roleGrades[roleId] ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panelCls}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            <Award className="h-4 w-4 text-[var(--accent-gold)]" />
            5-Dimension Competency Profile
          </div>
          <div className="space-y-2.5">
            <MeterBar label="Technical Competency" value={intel.competencies.technical} suffix="/100" />
            <MeterBar label="Leadership" value={intel.competencies.leadership} suffix="/100" />
            <MeterBar label="Problem Solving" value={intel.competencies.problemSolving} suffix="/100" />
            <MeterBar label="Adaptability" value={intel.competencies.adaptability} suffix="/100" />
            <MeterBar label="Operational Efficiency" value={intel.competencies.operationalEfficiency} suffix="/100" />
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button type="button" disabled={!businessId || !roleId} onClick={() => handlers.onConductReview(businessId, roleId)} className={goldBtn}>
              Run KPI Review
            </button>
            <button type="button" disabled={!businessId || !roleId || currentGrade >= 7} onClick={() => handlers.onPromoteGrade(businessId, roleId)} className={ghostBtn}>
              Promote Grade (G{currentGrade} → G{Math.min(7, currentGrade + 1)})
            </button>
            {handlers.onNavigateTab && (
              <button type="button" onClick={() => handlers.onNavigateTab?.('organization')} className={ghostBtn}>
                Executive Succession →
              </button>
            )}
          </div>
        </section>

        <section className={panelCls}>
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            Recent Reviews & Promotions
          </div>
          {ent.performanceReviews.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">No performance reviews recorded yet. Run a KPI review to evaluate readiness.</div>
          ) : (
            <div className="space-y-1.5">
              {ent.performanceReviews.slice(-5).reverse().map((r) => (
                <div key={r.id} className="flex items-center justify-between border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
                  <span>{JOB_ROLES[r.roleId]?.name ?? r.roleId} · D{r.day}</span>
                  <span className="font-mono text-[var(--accent-gold-soft)]">{r.kpiScore}/100 ({r.rating})</span>
                </div>
              ))}
            </div>
          )}
          {ent.promotions.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-2 text-[10px] font-mono text-[var(--text-secondary)]">
              Promotions: {ent.promotions.slice(-4).map((p) => `${p.toRoleId}→G${p.gradeLevel}`).join(' · ')}
            </div>
          )}
        </section>
      </div>

      {/* 6 Training & Corporate Academy Programs */}
      <section className={panelCls}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
          <GraduationCap className="h-4 w-4 text-[var(--accent-gold)]" />
          Corporate Academies, Certifications & Development Programs
        </div>
        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
          {WORKFORCE_TRAINING_PROGRAMS.map((prog) => {
            const level = ent.trainingPrograms
              .filter((p) => p.programId === prog.id && p.businessId === businessId)
              .reduce((m, p) => Math.max(m, p.level), 0);
            const nextCost = Math.round(prog.baseCost * Math.pow(prog.costGrowth, level));
            return (
              <div key={prog.id} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{prog.label}</div>
                    <span className="shrink-0 font-mono text-[9.5px] text-[var(--accent-gold)]">Lv {level}/{prog.maxLevel}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug line-clamp-2 text-[var(--text-secondary)]">{prog.description}</p>
                </div>
                <button
                  type="button"
                  disabled={!businessId || level >= prog.maxLevel}
                  onClick={() => handlers.onInvestTraining(prog.id, businessId)}
                  className={level >= prog.maxLevel ? ghostBtn : goldBtn}
                >
                  {level >= prog.maxLevel ? 'Mastered' : `Invest ${formatMoney(fromNumber(nextCost), state.settings, 0)}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function WellbeingRelationsSection({
  state,
  intel,
  businessId,
  handlers,
}: {
  state: GameState;
  intel: WorkforceIntelligenceSnapshot;
  businessId: string;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState<WorkforceIncidentRecord['severity']>('minor');
  const [grvCategory, setGrvCategory] = useState<WorkforceGrievanceRecord['category']>('wage');
  const [grvSummary, setGrvSummary] = useState('');
  const [disputeTopic, setDisputeTopic] = useState('');

  return (
    <div className="space-y-4">
      <section className={panelCls}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
          <HeartPulse className="h-4 w-4 text-[var(--accent-gold)]" />
          Employee Wellbeing, Safety & Retention Telemetry
        </div>
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <MeterBar label="Morale" value={intel.wellbeing.morale} suffix="/100" tone={intel.wellbeing.morale >= 70 ? 'emerald' : 'amber'} />
          <MeterBar label="Job Satisfaction" value={intel.wellbeing.satisfaction} suffix="/100" />
          <MeterBar label="Trust in Management" value={intel.wellbeing.trustInManagement} suffix="/100" />
          <MeterBar label="Employee Engagement" value={intel.wellbeing.engagement} suffix="/100" />
          <MeterBar label="Workplace Safety" value={intel.wellbeing.safety} suffix="/100" tone={intel.wellbeing.safety >= 75 ? 'emerald' : 'rose'} />
          <MeterBar label="Fatigue (lower better)" value={intel.wellbeing.fatigue} suffix="/100" tone={intel.wellbeing.fatigue >= 60 ? 'rose' : 'emerald'} />
          <MeterBar label="Retention Rate" value={Math.round(intel.wellbeing.retentionPct)} suffix="%" tone={intel.wellbeing.retentionPct >= 85 ? 'emerald' : 'amber'} />
          <MeterBar label="Employer Brand" value={intel.wellbeing.employerBrand} suffix="/100" />
        </div>
        <div className="text-[11px] font-mono text-[var(--text-muted)]">
          Projected Annual Turnover: {intel.wellbeing.turnoverPct.toFixed(1)}% · Days Without Incident: {intel.daysWithoutIncident}d
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Incidents */}
        <section className={panelCls}>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">OHS & Workplace Incidents</h3>
          <div className="flex gap-2">
            <select value={incSeverity} onChange={(e) => setIncSeverity(e.target.value as WorkforceIncidentRecord['severity'])} className={`${fieldCls} w-28`}>
              <option value="minor">Minor</option>
              <option value="moderate">Moderate</option>
              <option value="critical">Critical</option>
            </select>
            <input placeholder="Incident title..." value={incTitle} onChange={(e) => setIncTitle(e.target.value)} className={fieldCls} />
          </div>
          <button type="button" disabled={!businessId || !incTitle.trim()} onClick={() => { handlers.onRecordIncident(businessId, incSeverity, incTitle); setIncTitle(''); }} className={ghostBtn}>
            Log Incident
          </button>
          <div className="space-y-1.5">
            {ent.incidents.slice(-5).reverse().map((i) => (
              <div key={i.id} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 text-[11px] flex items-center justify-between gap-2">
                <div className="min-w-0 truncate">{i.title} <span className="text-[var(--text-muted)]">({i.severity})</span></div>
                {i.status !== 'resolved' ? (
                  <button type="button" onClick={() => handlers.onResolveIncident(i.id, 'Safety control verified')} className="text-[10px] text-[var(--accent-gold)] cursor-pointer shrink-0">Resolve</button>
                ) : (
                  <StatusLED tone="operational" label="Resolved" size="xs" />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Grievances */}
        <section className={panelCls}>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">Employee Grievances</h3>
          <select value={grvCategory} onChange={(e) => setGrvCategory(e.target.value as WorkforceGrievanceRecord['category'])} className={fieldCls}>
            <option value="wage">Wage</option>
            <option value="overtime">Overtime</option>
            <option value="leave">Leave Rights</option>
            <option value="safety">Safety</option>
            <option value="promotion">Promotion Fairness</option>
            <option value="conduct">Conduct</option>
          </select>
          <input placeholder="Grievance summary..." value={grvSummary} onChange={(e) => setGrvSummary(e.target.value)} className={fieldCls} />
          <button type="button" disabled={!businessId || !grvSummary.trim()} onClick={() => { handlers.onFileGrievance(businessId, grvCategory, grvSummary); setGrvSummary(''); }} className={ghostBtn}>
            File Grievance
          </button>
          <div className="space-y-1.5">
            {ent.grievances.slice(-5).reverse().map((g) => (
              <div key={g.id} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 text-[11px] flex items-center justify-between gap-2">
                <div className="min-w-0 truncate">{g.summary}</div>
                {g.status !== 'resolved' ? (
                  <button type="button" onClick={() => handlers.onResolveGrievance(g.id, 'Mediation completed')} className="text-[10px] text-[var(--accent-gold)] cursor-pointer shrink-0">Resolve</button>
                ) : (
                  <StatusLED tone="operational" label="Resolved" size="xs" />
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Union & Collective Bargaining */}
        <section className={panelCls}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">Union & Industrial Relations</h3>
            <StatusLED tone={ent.union.activeDispute ? 'critical' : ent.union.collectiveBargainingActive ? 'operational' : 'neutral'} label={ent.union.activeDispute ? 'Dispute' : ent.union.collectiveBargainingActive ? 'CLA Active' : 'Open'} size="xs" />
          </div>
          <div className="text-xs text-[var(--text-secondary)]">
            Agreement satisfaction: <span className="font-mono text-[var(--accent-gold-soft)]">{ent.union.agreementSatisfactionPct}%</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {!ent.union.represented && (
              <button type="button" onClick={() => handlers.onUnionAction('recognize')} className={ghostBtn}>Recognize Union</button>
            )}
            <button type="button" onClick={() => handlers.onUnionAction('bargain')} className={goldBtn}>Negotiate CLA</button>
            {ent.union.activeDispute ? (
              <button type="button" onClick={() => handlers.onUnionAction('resolve_dispute')} className={goldBtn}>Resolve Dispute</button>
            ) : (
              <div className="w-full space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                <input placeholder="Simulate dispute topic..." value={disputeTopic} onChange={(e) => setDisputeTopic(e.target.value)} className={fieldCls} />
                <button type="button" onClick={() => { handlers.onUnionAction('trigger_dispute', disputeTopic); setDisputeTopic(''); }} className={ghostBtn}>Open Dispute Case</button>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function IntelligenceStrategySection({
  state,
  intel,
  handlers,
}: {
  state: GameState;
  intel: WorkforceIntelligenceSnapshot;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  const [hcDelta, setHcDelta] = useState(10);
  const [salMult, setSalMult] = useState(1.05);
  const [simShifts, setSimShifts] = useState<1 | 2 | 3>(1);
  const [trainBoost, setTrainBoost] = useState(8);
  const [autoPct, setAutoPct] = useState(10);

  const sim = useMemo(
    () =>
      simulateWorkforceScenario(intel, {
        headcountDeltaPct: hcDelta,
        salaryMult: salMult,
        shiftCount: simShifts,
        trainingBoost: trainBoost,
        automationPct: autoPct,
      }),
    [intel, hcDelta, salMult, simShifts, trainBoost, autoPct]
  );

  return (
    <div className="space-y-4">
      {/* Core Gameplay Formulas */}
      <section className={panelCls}>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
          <TrendingUp className="h-4 w-4 text-[var(--accent-gold)]" />
          Workforce Intelligence Formulas (Live Engine)
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Effective (EW)</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--accent-gold-soft)]">{Math.round(intel.effectiveWorkforce).toLocaleString('en-US')}</div>
            <div className="text-[9px] text-[var(--text-muted)]">AW − Leave({Math.round(intel.onLeaveCount)}) − Abs({Math.round(intel.absentCount)})</div>
          </div>
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Coverage (WC)</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">{intel.coveragePct.toFixed(1)}%</div>
            <div className="text-[9px] text-[var(--text-muted)]">min(1, EW / RW)</div>
          </div>
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Productivity (EP)</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--accent-gold-bright)]">{intel.productivityIndex.toFixed(1)}</div>
            <div className="text-[9px] text-[var(--text-muted)]">{intel.productivityFormula.skillFactor}×{intel.productivityFormula.moraleFactor}×{intel.productivityFormula.scheduleFactor}×{intel.productivityFormula.safetyFactor}×{intel.productivityFormula.roleFitFactor}</div>
          </div>
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Labor Unit Cost</div>
            <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{intel.laborUnitCostDisplay}</div>
            <div className="text-[9px] text-[var(--text-muted)]">Total Labor / Output</div>
          </div>
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
            <div className="text-[10px] uppercase text-[var(--text-muted)]">Retention / Brand</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[var(--led-operational)]">{intel.wellbeing.retentionPct.toFixed(1)}%</div>
            <div className="text-[9px] text-[var(--text-muted)]">Brand {intel.wellbeing.employerBrand}/100 · Poach {intel.poachingRiskPct}%</div>
          </div>
        </div>
      </section>

      {/* 9 Strategic Workforce Policies */}
      <section className={panelCls}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            9 Strategic Workforce Policies (Active: {ent.activeStrategies.length})
          </div>
        </div>
        <div className="grid gap-1.5 md:grid-cols-2 lg:grid-cols-3">
          {WORKFORCE_STRATEGIES.map((s) => {
            const active = ent.activeStrategies.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                data-active-status={active ? 'active' : 'inactive'}
                onClick={() => handlers.onToggleStrategy(s.id)}
                className={`bv-active-card rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer space-y-1 ${
                  active
                    ? 'border-[var(--accent-gold)] bg-[var(--accent-gold-muted)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">{s.label}</span>
                  {active && <Check className="h-3 w-3 shrink-0 text-[var(--accent-gold)]" />}
                </div>
                <p className="bv-active-card__description text-[10px] leading-snug line-clamp-1 text-[var(--text-secondary)]" title={s.description}>{s.description}</p>
                <div className="font-mono text-[9.5px] text-[var(--accent-gold)]">
                  Prod {s.productivityDelta >= 0 ? `+${Math.round(s.productivityDelta * 100)}` : Math.round(s.productivityDelta * 100)}% · Cost {s.payrollCostDelta >= 0 ? `+${Math.round(s.payrollCostDelta * 100)}` : Math.round(s.payrollCostDelta * 100)}% · Ret {s.retentionDelta >= 0 ? `+${s.retentionDelta}` : s.retentionDelta}%
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-2.5 lg:grid-cols-2">
        {/* AI Rival Talent Intelligence */}
        <section className={panelCls}>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            <Users className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
            Rival Talent Intelligence ({intel.rivalMarketWageIndex}×)
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {WORKFORCE_RIVAL_ARCHETYPES.map((r) => (
              <div key={r.id} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">{r.name}</span>
                  <span className="font-mono text-[9.5px] text-[var(--accent-gold)]">{r.archetype}</span>
                </div>
                <div className="text-[10px] text-[var(--text-secondary)] line-clamp-1" title={r.tactic}>{r.tactic}</div>
                <div className="font-mono text-[9px] text-[var(--text-muted)]">
                  Wage {r.wageAggression}× · Poach {Math.round(r.poachPressure * 100)}% · Train {Math.round(r.trainingFocus * 100)}% · Auto {Math.round(r.automationFocus * 100)}%
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Strategic Scenario Simulator */}
        <section className={panelCls}>
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            Strategic Scenario Simulator (Read-Only What-If)
          </h3>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className={lblCls}>Headcount Delta: {hcDelta >= 0 ? `+${hcDelta}` : hcDelta}%
              <input type="range" min={-30} max={50} value={hcDelta} onChange={(e) => setHcDelta(Number(e.target.value))} className="w-full accent-[#d4af37]" />
            </label>
            <label className={lblCls}>Salary Mult: {salMult.toFixed(2)}×
              <input type="range" min={0.85} max={1.5} step={0.05} value={salMult} onChange={(e) => setSalMult(Number(e.target.value))} className="w-full accent-[#d4af37]" />
            </label>
            <label className={lblCls}>Training Boost: +{trainBoost} pts
              <input type="range" min={0} max={25} value={trainBoost} onChange={(e) => setTrainBoost(Number(e.target.value))} className="w-full accent-[#d4af37]" />
            </label>
            <label className={lblCls}>Automation: {autoPct}%
              <input type="range" min={0} max={50} value={autoPct} onChange={(e) => setAutoPct(Number(e.target.value))} className="w-full accent-[#d4af37]" />
            </label>
          </div>
          <div className="flex gap-2">
            {([1, 2, 3] as const).map((s) => (
              <button key={s} type="button" onClick={() => setSimShifts(s)} className={simShifts === s ? goldBtn : ghostBtn}>
                {s} Shift{s > 1 ? 's' : ''}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3 font-mono text-xs tabular-nums">
            <div><div className="text-[9px] text-[var(--text-muted)]">Output Δ</div><div className="text-[var(--accent-gold-soft)]">{sim.projectedOutputDeltaPct >= 0 ? `+${sim.projectedOutputDeltaPct}` : sim.projectedOutputDeltaPct}%</div></div>
            <div><div className="text-[9px] text-[var(--text-muted)]">Payroll Δ</div><div className="text-[var(--text-primary)]">{sim.projectedPayrollDeltaPct >= 0 ? `+${sim.projectedPayrollDeltaPct}` : sim.projectedPayrollDeltaPct}%</div></div>
            <div><div className="text-[9px] text-[var(--text-muted)]">LUC Δ</div><div className="text-[var(--text-primary)]">{sim.projectedLucDeltaPct >= 0 ? `+${sim.projectedLucDeltaPct}` : sim.projectedLucDeltaPct}%</div></div>
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            Coverage {sim.projectedCoveragePct}% · Fatigue {sim.projectedFatigue}/100 · Retention {sim.projectedRetentionPct}% — <span className="text-[var(--accent-gold-soft)]">{sim.verdict}</span>
          </div>
        </section>
      </div>
    </div>
  );
}

export function ComplianceGovernancePanel({
  state,
  intel,
  handlers,
}: {
  state: GameState;
  intel: WorkforceIntelligenceSnapshot;
  handlers: WorkforceEnterpriseHandlers;
}) {
  const ent = getEnterprise(state);
  return (
    <section className={panelCls}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-gold)]" />
          Labor Compliance Governance & Audit Trail
        </div>
        <StatusLED tone={intel.complianceScore >= 90 ? 'operational' : intel.complianceScore >= 70 ? 'warning' : 'critical'} label={`${intel.complianceScore}/100`} size="xs" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={ent.companyPolicyNotes.strictProtectedLeaveGuard}
            onChange={(e) => handlers.onUpdatePolicy({ strictProtectedLeaveGuard: e.target.checked })}
            className="accent-[#d4af37]"
          />
          <span>Block rejecting protected leaves</span>
        </label>
        <label className="flex items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={ent.companyPolicyNotes.collectiveHolidayExcludesAnnual}
            onChange={(e) => handlers.onUpdatePolicy({ collectiveHolidayExcludesAnnual: e.target.checked })}
            className="accent-[#d4af37]"
          />
          <span>Cuti bersama separate from annual</span>
        </label>
        <label className="flex items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={ent.companyPolicyNotes.overtimeApprovalRequired}
            onChange={(e) => handlers.onUpdatePolicy({ overtimeApprovalRequired: e.target.checked })}
            className="accent-[#d4af37]"
          />
          <span>Written overtime approval required</span>
        </label>
        <select
          value={ent.companyPolicyNotes.multiJurisdictionMode}
          onChange={(e) => handlers.onUpdatePolicy({ multiJurisdictionMode: e.target.value as 'ID_PRIMARY' | 'GLOBAL_BASELINE' })}
          className={fieldCls}
        >
          <option value="ID_PRIMARY">ID — UU 27/2026 Primary</option>
          <option value="GLOBAL_BASELINE">Global Reference Baseline</option>
        </select>
      </div>

      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
          Audit Trail ({ent.auditLog.length} entries)
        </div>
        {ent.auditLog.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)]">No enterprise governance events recorded yet.</div>
        ) : (
          <div className="max-h-48 overflow-y-auto space-y-1">
            {ent.auditLog.slice(-15).reverse().map((entry) => (
              <div key={entry.id} className="flex items-start justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[11px]">
                <span className="text-[var(--text-primary)]">{entry.summary}</span>
                <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">D{entry.day} · {entry.category}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function StatutoryLeaveReferencePanel() {
  const [expanded, setExpanded] = useState(false);
  return (
    <section className={panelCls}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="min-w-0">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold-soft)]">
            Indonesian Statutory Leave Rulebook (UU 27/2026) & Sick-Pay Schedule
          </h3>
          <p className="text-[10px] text-[var(--text-muted)]">
            11 statutory & policy categories · Progressive sick pay 100% → 75% → 50% → 25%
          </p>
        </div>
        <span className="shrink-0 rounded border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1 text-[10px] font-medium text-[var(--accent-gold-soft)]">
          {expanded ? 'Hide rules' : 'Show rules'}
        </span>
      </button>
      {expanded && (
        <>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 text-[10.5px]">
            {Object.values(WORKFORCE_LEAVE_CATALOG).map((meta) => (
              <div key={meta.id} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{meta.label}</span>
                  <span className={`font-mono text-[9px] uppercase ${meta.protectionLevel === 'protected_statutory' ? 'text-[var(--led-operational)]' : 'text-[var(--text-muted)]'}`}>
                    {meta.protectionLevel === 'protected_statutory' ? 'Protected' : 'Optional'}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">{meta.maxDaysLabel} · {meta.payRuleLabel}</div>
                <div className="font-mono text-[9px] text-[var(--text-muted)]">{meta.statutoryRef}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 border-t border-[var(--border-subtle)] pt-2 font-mono text-[10.5px] text-center">
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5"><div className="text-[9px] text-[var(--text-muted)]">Months 1–4</div><div className="font-semibold text-[var(--accent-gold-soft)]">100% wage</div></div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5"><div className="text-[9px] text-[var(--text-muted)]">Months 5–8</div><div className="font-semibold text-[var(--accent-gold-soft)]">75% wage</div></div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5"><div className="text-[9px] text-[var(--text-muted)]">Months 9–12</div><div className="font-semibold text-[var(--accent-gold-soft)]">50% wage</div></div>
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1.5"><div className="text-[9px] text-[var(--text-muted)]">Months 13+</div><div className="font-semibold text-[var(--led-warning)]">25% wage</div></div>
          </div>
        </>
      )}
    </section>
  );
}
