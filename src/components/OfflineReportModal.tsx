import { useRef } from 'react';
import { Clock } from 'lucide-react';
import { gt, ZERO } from '../engine/bigNum';
import type { GameSettings, OfflineReport } from '../engine/types';
import { formatCount, formatDuration, formatMoney } from '../utils/format';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface OfflineReportModalProps {
  report: OfflineReport;
  settings: GameSettings;
  onDismiss: () => void;
}

export function OfflineReportModal({ report, settings, onDismiss }: OfflineReportModalProps) {
  const unitsProcured = report.unitsProcured ?? ZERO;
  const procurementCashSpent = report.procurementCashSpent ?? ZERO;
  const hasSupplyFlow =
    gt(report.unitsProduced, ZERO) || gt(report.unitsSold, ZERO) || gt(unitsProcured, ZERO);
  const hasProcuredUnits = gt(unitsProcured, ZERO);
  const hasProcurementSpend = gt(procurementCashSpent, ZERO);
  const hasAutoClick = gt(report.autoClickEarned, ZERO);
  const hasMarketTradingPnl = Boolean(report.marketProfitEarned && report.marketProfitEarned.m !== 0);
  const hasDrip = Boolean(report.reinvestedDividends && gt(report.reinvestedDividends, ZERO));
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open: true,
    containerRef: dialogRef,
    onClose: onDismiss,
    trapFocus: true,
    restoreFocus: true,
  });

  return (
    <OverlayPortal>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
    >
      <div
        ref={dialogRef}
        role={report.clockRollbackDetected ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby="offline-title"
        tabIndex={-1}
        className="w-full max-w-md hud-brackets bg-[var(--bg-surface)] border border-[var(--border-gold)] p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <Clock className="w-5 h-5 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2
              id="offline-title"
              className="text-xl font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {report.clockRollbackDetected ? 'Clock Change Detected' : 'While You Were Away'}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {report.clockRollbackDetected
                ? 'System time moved backward relative to your last saved session. Offline earnings were paused to protect integrity.'
                : `Simulated deterministically for ${formatDuration(report.durationSeconds)}${
                    report.capped ? ' (max window reached)' : ''
                  }.`}
            </p>
          </div>
        </div>

        {!report.clockRollbackDetected && (
          <>
            <div className="grid grid-cols-2 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] text-xs font-mono tabular-nums">
              <div className="bg-[var(--bg-inset)] p-3">
                <div className="font-sans text-[11px] text-[var(--text-muted)]">Revenue</div>
                <div className="mt-0.5 text-[var(--text-primary)]">
                  {formatMoney(report.revenueEarned, settings)}
                </div>
              </div>
              <div className="bg-[var(--bg-inset)] p-3">
                <div className="font-sans text-[11px] text-[var(--text-muted)]">Expenses &amp; Cash COGS</div>
                <div className="mt-0.5 text-[var(--text-secondary)]">
                  -{formatMoney(report.expensesPaid, settings)}
                </div>
              </div>
              {hasAutoClick && (
                <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] text-[var(--text-muted)]">
                    Auto-Click Core Income
                  </span>
                  <span className="text-[var(--accent-gold-bright)]">
                    +{formatMoney(report.autoClickEarned, settings)}
                  </span>
                </div>
              )}
              {hasProcurementSpend && (
                <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] text-[var(--text-muted)]">
                    Stock Restock Purchases
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    -{formatMoney(procurementCashSpent, settings)}
                  </span>
                </div>
              )}
              {hasMarketTradingPnl && report.marketProfitEarned && (
                <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] text-[var(--text-muted)]">
                    Market Trading P&amp;L
                  </span>
                  <span
                    className={
                      report.marketProfitEarned.m < 0
                        ? 'text-[var(--led-critical)]'
                        : 'text-[var(--accent-gold-bright)]'
                    }
                  >
                    {report.marketProfitEarned.m < 0 ? '' : '+'}
                    {formatMoney(report.marketProfitEarned, settings)}
                  </span>
                </div>
              )}
              {hasSupplyFlow && (
                <>
                  <div className="bg-[var(--bg-inset)] p-3">
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Units Produced</div>
                    <div className="mt-0.5 text-[var(--text-primary)]">
                      {formatCount(report.unitsProduced, settings)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-inset)] p-3">
                    <div className="font-sans text-[11px] text-[var(--text-muted)]">Units Sold</div>
                    <div className="mt-0.5 text-[var(--text-primary)]">
                      {formatCount(report.unitsSold, settings)}
                    </div>
                  </div>
                  {hasProcuredUnits && (
                    <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                      <span className="font-sans text-[11px] text-[var(--text-muted)]">
                        Units Procured (Stock Restocked)
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {formatCount(unitsProcured, settings)}
                      </span>
                    </div>
                  )}
                </>
              )}
              {hasDrip && report.reinvestedDividends && (
                <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                  <span className="font-sans text-[11px] text-[var(--text-muted)]">
                    Reinvested Yield (DRIP)
                  </span>
                  <span className="text-[var(--accent-gold-bright)]">
                    +{formatMoney(report.reinvestedDividends, settings)}
                  </span>
                </div>
              )}
              <div className="bg-[var(--bg-inset)] p-3 col-span-2 flex items-center justify-between">
                <span className="font-sans text-xs text-[var(--text-primary)]">
                  {report.isLoss ? 'Net Cash Change' : 'Total Net Earnings'}
                </span>
                <span
                  className={`text-base font-semibold ${
                    report.isLoss ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold-bright)]'
                  }`}
                >
                  {report.isLoss ? '' : '+'}
                  {formatMoney(report.totalEarned, settings)}
                </span>
              </div>
            </div>

            {report.topBusinesses.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="text-[var(--text-muted)]">Top Performers</div>
                {report.topBusinesses.map((b) => (
                  <div key={b.name} className="flex items-center justify-between">
                    <span className="text-[var(--text-primary)]">{b.name}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        b.netIncome.m < 0 ? 'text-[var(--led-critical)]' : 'text-[var(--accent-gold-bright)]'
                      }`}
                    >
                      {b.netIncome.m < 0 ? '' : '+'}
                      {formatMoney(b.netIncome, settings)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {report.newlyAffordableUpgrades.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                <span className="text-[var(--accent-gold)]">Upgrades ready: </span>
                {report.newlyAffordableUpgrades.join(', ')}
              </div>
            )}
          </>
        )}

        <button
          type="button"
          onClick={onDismiss}
          className="w-full py-2.5 text-xs font-semibold bg-[var(--accent-gold)] text-[#000000] hover:bg-[var(--accent-gold-bright)] transition-colors cursor-pointer"
        >
          Continue Playing
        </button>
      </div>
    </div>
    </OverlayPortal>
  );
}
