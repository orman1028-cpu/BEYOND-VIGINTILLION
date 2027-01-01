import { useRef } from 'react';
import { ArrowUpRight, Lock, X } from 'lucide-react';
import { fromNumber, gt, mulScalar, ZERO } from '../engine/bigNum';
import { BUSINESS_MAP } from '../engine/data/industries';
import {
  formatPaybackDuration,
  type BusinessDecisionMetrics,
} from '../engine/businessCardMetrics';
import type { EconomySummaryLike, GameState, NavTab } from './BusinessAuditModalTypes';
import { formatCount, formatMoney, formatMoneyAligned, formatShortfall, formatShortfallEta } from '../utils/format';
import { BusinessIcon } from './BusinessIcon';
import { StatusLED } from './ui/StatusLED';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface BusinessAuditModalProps {
  open: boolean;
  businessId: string | null;
  state: GameState;
  economy: EconomySummaryLike;
  metrics: BusinessDecisionMetrics | null;
  onClose: () => void;
  onNavigate?: (tab: NavTab) => void;
  onJumpToBusiness?: (businessId: string) => void;
  onBuyOne?: (businessId: string) => void;
}

export function BusinessAuditModal({
  open,
  businessId,
  state,
  economy,
  metrics,
  onClose,
  onNavigate,
  onJumpToBusiness,
  onBuyOne,
}: BusinessAuditModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open,
    containerRef: dialogRef,
    onClose,
    trapFocus: true,
    restoreFocus: true,
  });

  if (!open || !businessId || !metrics) return null;
  const def = BUSINESS_MAP[businessId];
  const bm = economy.businesses[businessId];
  if (!def || !bm) return null;

  const revPerHour = mulScalar(metrics.revenuePerSec, 3600);
  const netPerHour = mulScalar(metrics.estimatedNetProfitPerSec, 3600);
  const netPerDay = mulScalar(metrics.estimatedNetProfitPerSec, 86400);
  const canBuyNow = bm.unlocked && metrics.isCashMet && metrics.isStaffMet;

  return (
    <OverlayPortal>
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="business-audit-title"
        tabIndex={-1}
        className="w-full sm:max-w-2xl lg:max-w-5xl max-h-[90vh] overflow-y-auto rounded-t-xl sm:rounded-lg hud-brackets bg-[var(--bg-surface)] border border-[var(--border-gold)] shadow-2xl"
      >
        {/* Modal Sticky Header */}
        <div className="sticky top-0 z-10 bg-[var(--bg-surface)]/96 backdrop-blur-md border-b border-[var(--border-subtle)] px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
              <span>{metrics.unitDisplayLabel}</span>
              {!bm.unlocked && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    Locked Blueprint
                  </span>
                </>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2.5">
              <BusinessIcon
                iconKey={metrics.meta.iconKey}
                className={`w-5 h-5 shrink-0 ${metrics.owned > 0 ? 'text-[var(--accent-gold)]' : 'text-[var(--text-secondary)]'}`}
              />
              <h2
                id="business-audit-title"
                className="text-lg sm:text-xl font-semibold text-[var(--accent-champagne)] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {def.name}
              </h2>
            </div>
            <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              <span>{metrics.meta.isicCode}</span>
              <span aria-hidden="true"> · </span>
              <span>KBLI {metrics.meta.kbli2025Code}</span>
              <span aria-hidden="true"> · </span>
              <span>{metrics.meta.sectorTag}</span>
              <span aria-hidden="true"> · </span>
              <span>{metrics.meta.valueTier}</span>
              <span aria-hidden="true"> · </span>
              <span>{metrics.meta.intensityTag}</span>
              <span aria-hidden="true"> · </span>
              <span>{metrics.meta.formatTag}</span>
              <span aria-hidden="true"> · </span>
              <span>{metrics.meta.assetTenure}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close economic audit"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-4 min-w-0">
          {/* 1. Valuation & Downstream Dependencies */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-medium">
                1. Acquisition Valuation &amp; Asset Structure
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">{metrics.timeCycleNote}</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5">
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Ref Acquisition Cost</div>
                <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[var(--accent-champagne)]">
                  {formatMoney(metrics.baseUnitCost, state.settings)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Valuation Method</div>
                <div className="mt-0.5 font-mono text-[11px] text-[var(--text-primary)]">
                  {metrics.valuationMethodLabel}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Benchmark Basis</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-primary)]">{metrics.valuationBasisLabel}</div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Long-Term Horizon</div>
                <div className="mt-0.5 text-[11px] text-[var(--text-primary)]">
                  {metrics.scarcityTrendLabel} · AI risk: {metrics.aiCompressionRisk}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              <span className="text-[var(--text-primary)] font-medium">{metrics.valuationConfidenceLabel}:</span>{' '}
              {metrics.valuationNotes[0] ??
                'Global USD turnkey benchmark before country-specific lease rates, FX, and tax overrides.'}
            </p>

            {metrics.downstreamDependents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] text-[var(--text-muted)]">Unlocks downstream:</span>
                {metrics.downstreamDependents.map((dep) => (
                  <button
                    key={dep.businessId}
                    type="button"
                    onClick={() => {
                      onClose();
                      onJumpToBusiness?.(dep.businessId);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D4AF37]/35 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer text-[11px] whitespace-nowrap"
                  >
                    <span>
                      {dep.name} ({dep.requirementSummary})
                    </span>
                    <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 2. Unit Economics Waterfall & Payback */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-medium">
                2. P&amp;L Waterfall &amp; Capital Payback ({metrics.owned > 0 ? 'Current Output' : 'Prospective 1-Unit'})
              </h3>
              <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                {metrics.grossOperatingMarginPct.toFixed(1)}% gross op · {metrics.netMarginPct.toFixed(1)}% est. net
              </span>
            </div>

            <div className="border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
              <div className="flex items-center justify-between px-3.5 py-2">
                <span className="font-sans text-[var(--text-primary)]">Gross Revenue / s</span>
                <span className="text-[var(--text-primary)] font-medium">{formatMoneyAligned(metrics.revenuePerSec, state.settings)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <span className="font-sans text-[var(--text-secondary)]">Direct Operating Expenses (COGS / Energy)</span>
                <span className="text-[var(--text-secondary)]">−{formatMoneyAligned(metrics.directExpensesPerSec, state.settings)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2 bg-[var(--bg-inset)]">
                <span className="font-sans text-[var(--accent-gold-bright)] font-medium">
                  Gross Operating Surplus / s ({metrics.grossOperatingMarginPct.toFixed(1)}%)
                </span>
                <span className="text-[var(--accent-gold-bright)] font-semibold">
                  {formatMoneyAligned(metrics.operatingSurplusPerSec, state.settings)}
                </span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <span className="font-sans text-[var(--text-secondary)]">
                  Est. Workforce Payroll ({metrics.staffingTierLabel} · {metrics.staffingPayrollPct.toFixed(0)}%)
                </span>
                <span className="text-[var(--text-primary)]">−{formatMoneyAligned(metrics.estimatedPayrollPerSec, state.settings)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <span className="font-sans text-[var(--text-secondary)]">Sector Assurance &amp; Risk Reserve</span>
                <span className="text-[var(--text-secondary)]">−{formatMoneyAligned(metrics.estimatedAssurancePerSec, state.settings)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2">
                <span className="font-sans text-[var(--text-secondary)]">Corporate Management &amp; Marketing Allocation</span>
                <span className="text-[var(--text-secondary)]">−{formatMoneyAligned(metrics.estimatedCorpOverheadPerSec, state.settings)}</span>
              </div>
              <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#D4AF37]/12">
                <span className="font-sans text-[var(--accent-champagne)] font-semibold">
                  Est. Net Operating Profit / s (Post-Payroll)
                </span>
                <span className="text-[var(--accent-champagne)] font-semibold">
                  {formatMoneyAligned(metrics.estimatedNetProfitPerSec, state.settings)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] font-mono tabular-nums">
              <div className="border border-[var(--border-subtle)] px-3 py-2">
                <div className="font-sans text-[10px] text-[var(--text-muted)]">Gross Payback</div>
                <div className="mt-0.5 text-[var(--text-primary)] font-medium">{formatPaybackDuration(metrics.grossPaybackSeconds)}</div>
              </div>
              <div className="border border-[var(--border-subtle)] px-3 py-2">
                <div className="font-sans text-[10px] text-[var(--text-muted)]">Net Payback (ROI)</div>
                <div className="mt-0.5 text-[var(--accent-gold-bright)] font-semibold">{formatPaybackDuration(metrics.netPaybackSeconds)}</div>
              </div>
              <div className="border border-[var(--border-subtle)] px-3 py-2">
                <div className="font-sans text-[10px] text-[var(--text-muted)]">Projected / hr (Net)</div>
                <div className="mt-0.5 text-[var(--text-primary)]">
                  {formatMoney(netPerHour, state.settings)} <span className="text-[var(--text-muted)]">({formatMoney(revPerHour, state.settings)} rev)</span>
                </div>
              </div>
              <div className="border border-[var(--border-subtle)] px-3 py-2">
                <div className="font-sans text-[10px] text-[var(--text-muted)]">Projected / 24h Day (Net)</div>
                <div className="mt-0.5 text-[var(--text-primary)] font-medium">{formatMoney(netPerDay, state.settings)}</div>
              </div>
            </div>
          </section>
          </div>

          <div className="space-y-4 min-w-0">
          {/* 3. Workforce Role Matrix */}
          <section className="space-y-2.5 pt-4 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-medium">
                  3. Workforce Role Matrix ({metrics.requiredStaffCount} staff per cycle)
                </h3>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  Available national pool: {formatCount(metrics.availableStaffPoolTotal, state.settings)} · Auto-assigned on acquisition if qualified pool meets headcount.
                </p>
              </div>
              {onNavigate && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('operations');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer text-[11px] whitespace-nowrap"
                  >
                    <span>Workforce → Ops</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('infrastructure');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] cursor-pointer text-[11px] whitespace-nowrap"
                  >
                    <span>Education → Needs</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto border border-[var(--border-subtle)]">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[10px] text-[var(--text-secondary)] uppercase tracking-wide">
                    <th className="py-2 px-3 font-medium">Role</th>
                    <th className="py-2 px-2 font-medium">Education</th>
                    <th className="py-2 px-2 font-medium text-right">Req</th>
                    <th className="py-2 px-2 font-medium text-right">Assigned</th>
                    <th className="py-2 px-2 font-medium text-right">Pool</th>
                    <th className="py-2 px-3 font-medium text-right">Est. Wage / s</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-[11px]">
                  {metrics.roleBreakdown.map((role) => (
                    <tr key={role.roleId}>
                      <td className="py-1.5 px-3 text-[var(--text-primary)]">{role.label}</td>
                      <td className="py-1.5 px-2 text-[var(--text-secondary)] capitalize">{role.education}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {role.required}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {role.assigned}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {formatCount(role.availablePool, state.settings)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {formatMoneyAligned(role.estimatedPayrollPerSec, state.settings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Jurisdiction Compliance & Upgrade Progression */}
          <section className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] uppercase tracking-wider text-[var(--text-secondary)] font-medium">
                4. Jurisdiction Compliance &amp; Level Curve
              </h3>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate('corporate');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-inset)] cursor-pointer text-[11px] whitespace-nowrap"
                >
                  <span>Entity Registry → Finance</span>
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-[var(--border-subtle)] p-3 text-[11px]">
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Operating Entity</div>
                <div className="mt-0.5 text-[var(--text-primary)] truncate">{metrics.entityName}</div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Tax Residency</div>
                <div className="mt-0.5 text-[var(--text-primary)]">
                  {metrics.jurisdictionCode} · {metrics.jurisdictionName}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Statutory Tax</div>
                <div className="mt-0.5 font-mono text-[var(--text-primary)]">
                  {metrics.citRateLabel} · {metrics.indirectTaxLabel}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[var(--text-muted)]">Permit Status</div>
                <div className="mt-0.5 text-[var(--accent-gold-bright)]">{metrics.licenseStatusLabel}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
              {metrics.upgradeCurve.map((stage) => (
                <div
                  key={stage.level}
                  className={`border p-3 ${
                    metrics.effectiveLevel >= stage.level
                      ? 'border-[#D4AF37]/45 bg-[#D4AF37]/[0.08]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-primary)]">Lv {stage.level}</span>
                    <span className="text-[var(--accent-gold-bright)]">{stage.revenueMult.toFixed(2)}× output</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                    Rev: <span className="text-[var(--text-primary)]">{formatMoneyAligned(stage.estRevenuePerSec, state.settings)}/s</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Op Surplus: <span className="text-[var(--accent-gold-bright)]">{formatMoneyAligned(stage.estOpSurplusPerSec, state.settings)}/s</span>
                  </div>
                  <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                    {stage.upgradeCost
                      ? `Upgrade cost: ${formatMoney(stage.upgradeCost, state.settings)}`
                      : `Acquisition: ${formatMoney(metrics.baseUnitCost, state.settings)}`}
                  </div>
                </div>
              ))}
            </div>

            {metrics.owned > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono tabular-nums">
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-sans text-[var(--text-primary)] font-medium">
                      Next Upgrade · Lv {metrics.effectiveLevel + 1}
                    </span>
                    <span className="text-[var(--accent-gold-bright)]">{formatPaybackDuration(metrics.nextLevelPaybackSeconds)} payback</span>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Cost: <span className="text-[var(--text-primary)]">{formatMoney(metrics.nextLevelCost, state.settings)}</span>
                    {' · '}
                    Impact: <span className="text-[var(--accent-gold-bright)]">{gt(metrics.nextLevelMarginalNetPerSec, ZERO) ? '+' : ''}{formatMoneyAligned(metrics.nextLevelMarginalNetPerSec, state.settings)}/s</span>
                  </div>
                </div>

                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-sans text-[var(--text-primary)] font-medium">
                      Next Branch · +{metrics.nextBranchCapacityGain} cap
                    </span>
                    <span className="text-[var(--accent-gold-bright)]">{formatPaybackDuration(metrics.nextBranchPaybackSeconds)} payback</span>
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Cost: <span className="text-[var(--text-primary)]">{formatMoney(metrics.nextBranchCost, state.settings)}</span>
                    {' · '}
                    Impact: <span className="text-[var(--accent-gold-bright)]">{gt(metrics.nextBranchMarginalNetPerSec, ZERO) ? '+' : ''}{formatMoneyAligned(metrics.nextBranchMarginalNetPerSec, state.settings)}/s</span>
                  </div>
                </div>
              </div>
            )}
          </section>
          </div>
          </div>

          {/* Footer Readiness & Action */}
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {bm.unlocked ? (
                <>
                  <StatusLED
                    tone={metrics.isCashMet ? 'operational' : 'critical'}
                    label={
                      metrics.isCashMet
                        ? 'Cash ready'
                        : (() => {
                            const eta = formatShortfallEta(metrics.cashShortfall, economy.finance.cashFlowPerSec);
                            return `Short ${formatShortfall(metrics.cashShortfall, state.settings)}${eta ? ` (${eta})` : ''}`;
                          })()
                    }
                  />
                  <StatusLED
                    tone={metrics.isStaffMet ? 'operational' : 'warning'}
                    label={metrics.isStaffMet ? `${metrics.requiredStaffCount} staff ready` : 'Qualified staff shortage'}
                  />
                </>
              ) : (
                <StatusLED tone="neutral" label="Blueprint locked — fulfill prerequisites" />
              )}
            </div>
            <div className="flex items-center gap-2">
              {bm.unlocked && onBuyOne && (
                <button
                  type="button"
                  disabled={!canBuyNow}
                  onClick={() => {
                    onBuyOne(businessId);
                    onClose();
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    canBuyNow
                      ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                  }`}
                >
                  Buy 1 · {formatMoney(fromNumber(1).e >= 0 ? bm.nextUnitCost : metrics.baseUnitCost, state.settings)}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-md px-3 py-1.5 text-xs border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-inset)] cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </OverlayPortal>
  );
}
