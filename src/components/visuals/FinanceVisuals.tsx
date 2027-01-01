import { useMemo } from 'react';
import { toNumberClamped } from '../../engine/bigNum';
import { SECTORS } from '../../engine/data/industries';
import type { EconomicSummary, GameState } from '../../engine/types';
import { formatMoney } from '../../utils/format';
import { buildWaterfallSteps, mapLeverageToGaugeAngle } from './visualMath';

interface FinanceProps {
  state: GameState;
  economy: EconomicSummary;
}

export function CorporateFinancialVisuals({ state, economy }: FinanceProps) {
  const f = economy.finance;

  const balanceItems = useMemo(() => {
    const cash = Math.max(0, toNumberClamped(economy.cash));
    const assets = Math.max(0, toNumberClamped(economy.totalAssets));
    const inv = Math.max(0, toNumberClamped(f.totalInventoryValue));
    const treas = Math.max(0, toNumberClamped(f.totalInvestmentsValue));
    const totalGross = Math.max(1, cash + assets + inv + treas);

    const debt = Math.max(0, toNumberClamped(f.totalDebt));
    const equity = Math.max(0, toNumberClamped(f.netEquity));
    const totalClaim = Math.max(1, debt + equity);

    return {
      assetStack: [
        { label: 'Operating Assets', value: economy.totalAssets, pct: (assets / totalGross) * 100, color: '#D4AF37' },
        { label: 'Treasury Portfolio', value: f.totalInvestmentsValue, pct: (treas / totalGross) * 100, color: '#E8C875' },
        { label: 'Inventory', value: f.totalInventoryValue, pct: (inv / totalGross) * 100, color: '#A88932' },
        { label: 'Liquid Cash', value: economy.cash, pct: (cash / totalGross) * 100, color: '#E8C875' },
      ],
      claimStack: [
        { label: 'Net Equity', value: f.netEquity, pct: (equity / totalClaim) * 100, color: '#D4AF37' },
        { label: 'Total Debt', value: f.totalDebt, pct: (debt / totalClaim) * 100, color: '#71717A' },
      ],
    };
  }, [economy.cash, economy.totalAssets, f]);

  const waterfall = useMemo(() => {
    const gross = Math.max(0, toNumberClamped(economy.revenuePerSec));
    const cogs = Math.max(0, toNumberClamped(f.totalCogsPerSec));
    const payroll = Math.max(0, toNumberClamped(f.totalPayrollPerSec));
    const marketing = Math.max(0, toNumberClamped(f.totalMarketingCostPerSec));
    const rd = Math.max(0, toNumberClamped(economy.researchOperatingCostPerSec));
    const interest = Math.max(0, toNumberClamped(f.interestExpensePerSec));
    const investYield = Math.max(0, toNumberClamped(f.investmentIncomePerSec));

    return buildWaterfallSteps(gross, [
      { id: 'cogs', label: 'COGS', delta: -cogs, kind: 'expense' },
      { id: 'payroll', label: 'Payroll', delta: -payroll, kind: 'expense' },
      { id: 'mkt', label: 'Mkt', delta: -marketing, kind: 'expense' },
      { id: 'rd', label: 'R&D', delta: -rd, kind: 'expense' },
      { id: 'int', label: 'Interest', delta: -interest, kind: 'expense' },
      { id: 'yield', label: 'Yield', delta: investYield, kind: 'income' },
    ]);
  }, [economy, f]);

  const gaugeAngle = mapLeverageToGaugeAngle(f.debtToAssetRatioPct, 100);
  const needleRad = ((gaugeAngle - 90) * Math.PI) / 180;
  const cx = 120;
  const cy = 112;
  const needleLen = 68;
  const nx = cx + needleLen * Math.cos(needleRad);
  const ny = cy + needleLen * Math.sin(needleRad);

  const range = Math.max(1, waterfall.maxMagnitude - waterfall.minMagnitude);
  const chartTop = 20;
  const chartBottom = 148;
  const chartHeight = chartBottom - chartTop;
  const valToY = (v: number) =>
    chartBottom - ((v - waterfall.minMagnitude) / range) * chartHeight;
  const zeroY = valToY(0);

  return (
    <section
      aria-label="Financial structure and cashflow diagrams"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Income Waterfall SVG */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:col-span-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              className="text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Income Waterfall (/s)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Revenue bridge to operating net flow.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-[var(--accent-gold-bright)] whitespace-nowrap shrink-0">
            {f.operatingMarginPct.toFixed(1)}% OpM
          </span>
        </div>

        <div className="overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2">
          <svg
            viewBox="0 0 420 185"
            className="h-auto w-full min-w-[300px]"
            role="img"
            aria-label="Waterfall chart showing revenue minus COGS, payroll, marketing, R&D, and interest plus investment yield"
          >
            <line
              x1="12"
              y1={zeroY}
              x2="408"
              y2={zeroY}
              stroke="var(--border-strong)"
              strokeWidth="1"
            />
            {waterfall.steps.map((step, idx) => {
              const slotW = 400 / waterfall.steps.length;
              const barW = Math.max(20, slotW - 14);
              const x = 10 + idx * slotW + (slotW - barW) / 2;
              const yStart = valToY(step.start);
              const yEnd = valToY(step.end);
              const top = Math.min(yStart, yEnd);
              const height = Math.max(2.5, Math.abs(yEnd - yStart));
              const fill =
                step.kind === 'base'
                  ? '#D4AF37'
                  : step.kind === 'total'
                    ? step.end >= 0
                      ? '#E8C875'
                      : '#FFFFFF'
                    : step.kind === 'income'
                      ? '#A88932'
                      : '#52525B';

              return (
                <g key={step.id}>
                  <rect x={x} y={top} width={barW} height={height} fill={fill} opacity={0.9} rx="1" />
                  {idx < waterfall.steps.length - 1 && (
                    <line
                      x1={x + barW}
                      y1={yEnd}
                      x2={x + slotW}
                      y2={yEnd}
                      stroke="var(--border-default)"
                      strokeDasharray="2 2"
                    />
                  )}
                  <text
                    x={x + barW / 2}
                    y="170"
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    fontSize="9.5"
                    fontFamily="var(--font-sans)"
                  >
                    {step.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Capital Structure Stacked Balance Sheet */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:col-span-4 space-y-4">
        <div>
          <h2
            className="text-base font-semibold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Capital Structure Bridge
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Gross asset mix versus debt &amp; equity claims.
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>Asset Composition</span>
              <span className="font-mono tabular-nums text-[var(--accent-champagne)]">
                {formatMoney(economy.totalWealth, state.settings)}
              </span>
            </div>
            <div className="flex h-4 w-full overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
              {balanceItems.assetStack.map((item) => (
                <div
                  key={item.label}
                  style={{ width: `${Math.max(item.pct > 0 ? 2 : 0, item.pct)}%`, backgroundColor: item.color }}
                  title={`${item.label}: ${item.pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1 text-[10px]">
              {balanceItems.assetStack.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-1 text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span className="h-2 w-2 shrink-0" style={{ backgroundColor: item.color }} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">{item.pct.toFixed(0)}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>Funding Claims</span>
              <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                {f.creditRating} Rating
              </span>
            </div>
            <div className="flex h-4 w-full overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
              {balanceItems.claimStack.map((item) => (
                <div
                  key={item.label}
                  style={{ width: `${Math.max(item.pct > 0 ? 2 : 0, item.pct)}%`, backgroundColor: item.color }}
                  title={`${item.label}: ${item.pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
              <span>Equity {formatMoney(f.netEquity, state.settings)}</span>
              <span className="text-[#FFFFFF] font-semibold">Debt {formatMoney(f.totalDebt, state.settings)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Semicircular Credit Leverage Gauge */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:col-span-3 flex flex-col justify-between">
        <div>
          <h2
            className="text-base font-semibold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Leverage Gauge
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Debt-to-Asset exposure.</p>
        </div>

        <svg
          viewBox="0 0 240 132"
          className="mx-auto h-auto w-full max-w-[230px]"
          role="img"
          aria-label={`Debt to asset ratio gauge showing ${f.debtToAssetRatioPct.toFixed(1)} percent and credit rating ${f.creditRating}`}
        >
          {/* Base safe zone 0-35% */}
          <path
            d="M 36 112 A 84 84 0 0 1 82 37"
            fill="none"
            stroke="#D4AF37"
            strokeWidth="12"
            strokeLinecap="butt"
          />
          {/* Caution zone 35-65% */}
          <path
            d="M 85 35 A 84 84 0 0 1 155 35"
            fill="none"
            stroke="#A88932"
            strokeWidth="12"
            strokeDasharray="6 2"
            strokeLinecap="butt"
          />
          {/* High leverage zone 65-100% */}
          <path
            d="M 158 37 A 84 84 0 0 1 204 112"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="12"
            strokeDasharray="3 2"
            strokeLinecap="butt"
          />

          {/* Needle */}
          <line
            x1={cx}
            y1={cy}
            x2={nx}
            y2={ny}
            stroke="var(--accent-gold-bright)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="5" fill="#D4AF37" />
          <text x="32" y="128" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono)">0%</text>
          <text x="120" y="18" textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono)">50%</text>
          <text x="210" y="128" textAnchor="end" fill="var(--text-muted)" fontSize="9" fontFamily="var(--font-mono)">100%</text>
        </svg>

        <div className="flex items-end justify-between border-t border-[var(--border-subtle)] pt-3">
          <div>
            <div className="text-[10px] text-[var(--text-muted)]">Debt / Assets</div>
            <div className="font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
              {f.debtToAssetRatioPct.toFixed(1)}%
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] text-[var(--text-muted)]">Rating</div>
            <div className="font-mono text-lg font-semibold text-[var(--accent-gold-bright)]">
              {f.creditRating}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function SectorPerformanceBars({
  state,
  economy,
  compact = false,
}: FinanceProps & { compact?: boolean }) {
  const sectorStats = useMemo(() => {
    const list = SECTORS.map((sec) => {
      const sm = economy.sectors[sec.id];
      return {
        id: sec.id,
        name: sec.shortName,
        unlocked: sm.unlocked,
        revVal: Math.max(0, toNumberClamped(sm.revenuePerSec)),
        netVal: Math.max(0, toNumberClamped(sm.netIncomePerSec)),
        revText: formatMoney(sm.revenuePerSec, state.settings),
        netText: formatMoney(sm.netIncomePerSec, state.settings),
      };
    });
    const maxVal = Math.max(1, ...list.map((s) => Math.max(s.revVal, s.netVal)));
    return { list, maxVal };
  }, [economy.sectors, state.settings]);

  return (
    <section
      aria-label="Sector revenue and net income comparison chart"
      className={`rounded-lg border border-white/[0.08] bg-[var(--bg-surface)] ${
        compact ? 'p-3 sm:p-3.5 space-y-2.5' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2
            className={`${compact ? 'text-sm sm:text-base' : 'text-lg'} font-semibold text-[#E8C875]`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Sector Revenue vs. Net Output
          </h2>
          <p className="text-[11px] text-neutral-400">
            Live comparative output across all {SECTORS.length} industry sectors per simulation second.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-neutral-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D4AF37]" aria-hidden="true" />
            Gross Revenue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#E8C875]/70" aria-hidden="true" />
            Net Income
          </span>
        </div>
      </div>

      <div
        className={
          compact
            ? 'max-h-[250px] md:max-h-[420px] lg:max-h-none overflow-y-auto pr-1 grid grid-cols-1 lg:grid-cols-2 gap-x-5 gap-y-2'
            : 'space-y-2.5'
        }
      >
        {sectorStats.list.map((item) => {
          const revPct = Math.min(100, (item.revVal / sectorStats.maxVal) * 100);
          const netPct = Math.min(100, (item.netVal / sectorStats.maxVal) * 100);
          return (
            <div key={item.id} className="grid grid-cols-[78px_1fr_78px] sm:grid-cols-[86px_1fr_92px] items-center gap-2.5 text-xs">
              <div className={`truncate font-medium ${item.unlocked ? 'text-neutral-200' : 'text-neutral-500'}`}>
                {item.name}
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-white/[0.05] overflow-hidden">
                  <div
                    className="h-full w-full origin-left bg-[#D4AF37] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, Math.max(item.revVal > 0 ? 1.5 : 0, revPct) / 100))})` }}
                  />
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.04] overflow-hidden">
                  <div
                    className="h-full w-full origin-left bg-[#E8C875]/75 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, Math.max(item.netVal > 0 ? 1.5 : 0, netPct) / 100))})` }}
                  />
                </div>
              </div>
              <div className="text-right font-mono text-[11px] tabular-nums text-[#E8C875]">
                {item.netText}/s
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
