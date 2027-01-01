import { toNumberClamped } from '../../engine/bigNum';
import { PROCUREMENT_TIERS } from '../../engine/data/supplyChain';
import { getSupplyChainPortfolioRatios } from '../../engine/supplyChain';
import type { EconomicSummary, GameState } from '../../engine/types';
import { formatCount, formatMoney } from '../../utils/format';

interface SupplyChainPipelineDiagramProps {
  state: GameState;
  economy: EconomicSummary;
}

export function SupplyChainPipelineDiagram({
  state,
  economy,
}: SupplyChainPipelineDiagramProps) {
  const f = economy.finance;
  const portfolioRatios = getSupplyChainPortfolioRatios(economy.supplyChains);
  const procTier = state.management.procurementTier;
  const procCfg = PROCUREMENT_TIERS[procTier];
  const procDiscountPct = Math.round((1 - procCfg.costMult) * 100);
  const procurementRatio = procTier === 'sovereign' ? 1 : procTier === 'contract' ? 0.67 : 0.34;
  const warehouseFillPct = (portfolioRatios.averageWarehouseFillRatio * 100).toFixed(0);
  const demandFulfilledPct = (portfolioRatios.demandFulfillmentRatio * 100).toFixed(0);

  const stages = [
    {
      index: '01',
      title: 'Procurement',
      metric: procCfg.label,
      sub: procDiscountPct > 0 ? `${procDiscountPct}% COGS discount` : '100% unit cost',
      ratio: procurementRatio,
    },
    {
      index: '02',
      title: 'Manufacturing',
      metric: `${formatCount(f.totalProductionVolumePerSec, state.settings)}/s`,
      sub: 'Output · mixed units/s',
      ratio: portfolioRatios.productionCoverageRatio,
    },
    {
      index: '03',
      title: 'Warehouse',
      metric: formatMoney(f.totalInventoryValue, state.settings),
      sub: `Inventory value · ${warehouseFillPct}% full`,
      ratio: portfolioRatios.averageWarehouseFillRatio,
    },
    {
      index: '04',
      title: 'Logistics',
      metric: `${formatCount(f.totalDistributionCapacityPerSec, state.settings)}/s`,
      sub: 'Dispatch capacity · mixed units/s',
      ratio: portfolioRatios.dispatchCoverageRatio,
    },
    {
      index: '05',
      title: 'Retail Sales',
      metric: `${formatCount(f.totalSalesVolumePerSec, state.settings)}/s`,
      sub: `Units sold · ${demandFulfilledPct}% of demand`,
      ratio: portfolioRatios.demandFulfillmentRatio,
    },
    {
      index: '06',
      title: 'Gross Revenue',
      metric: `${formatMoney(economy.revenuePerSec, state.settings)}/s`,
      sub: `${f.grossMarginPct.toFixed(1)}% gross margin`,
      ratio: f.grossMarginPct > 0 ? Math.min(1, f.grossMarginPct / 100) : 0.08,
    },
  ];

  // Workforce qualification mix bars
  const wf = economy.workforce;
  const levels = [
    { key: 'basic' as const, label: 'Basic', value: toNumberClamped(wf.availableByEducation.basic), color: '#71717A' },
    { key: 'vocational' as const, label: 'Vocational', value: toNumberClamped(wf.availableByEducation.vocational), color: '#A88932' },
    { key: 'tertiary' as const, label: 'Tertiary', value: toNumberClamped(wf.availableByEducation.tertiary), color: '#D4AF37' },
    { key: 'advanced' as const, label: 'Advanced', value: toNumberClamped(wf.availableByEducation.advanced), color: '#E8C875' },
  ];
  const totalEdu = Math.max(1, levels.reduce((sum, l) => sum + l.value, 0));

  return (
    <section
      aria-label="Supply chain pipeline schematic and labor breakdown"
      className="grid grid-cols-1 gap-4 lg:grid-cols-3"
    >
      {/* 6-Node Flow Pipeline Schematic */}
      <div className="flex flex-col border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-2 gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-base font-semibold text-[var(--accent-gold-soft)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              End-to-End Material Flow Schematic
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Throughput across every stage from procurement to gross revenue.
            </p>
          </div>
          <span className="font-mono tabular-nums text-[11px] text-[var(--accent-gold-bright)]">
            Op Margin {f.operatingMarginPct.toFixed(1)}%
          </span>
        </div>

        <div className="flex flex-1 items-center overflow-x-auto border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
          <svg
            viewBox="0 0 940 124"
            className="h-auto w-full min-w-[560px] lg:min-w-0"
            role="img"
            aria-label="Horizontal six-stage supply chain flow diagram from Procurement to Gross Revenue"
          >
            <defs>
              <marker
                id="sc-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="5.5"
                markerHeight="5.5"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-gold)" />
              </marker>
            </defs>

            {stages.map((stage, i) => {
              const boxW = 142;
              const gap = 14;
              const x = 9 + i * (boxW + gap);
              const y = 16;
              const barW = Math.max(8, Math.round(stage.ratio * (boxW - 18)));
              const metricFontSize = stage.metric.length > 15 ? '9.2' : '11';
              const subFontSize = stage.sub.length > 28 ? '7.1' : '7.8';

              return (
                <g key={stage.index}>
                  <rect
                    x={x}
                    y={y}
                    width={boxW}
                    height="92"
                    rx="2"
                    fill="var(--bg-surface)"
                    stroke={i === stages.length - 1 ? 'var(--accent-gold)' : 'var(--border-default)'}
                  />
                  <text
                    x={x + 9}
                    y={y + 20}
                    fill="var(--accent-gold)"
                    fontSize="8.8"
                    fontFamily="var(--font-mono)"
                  >
                    STAGE {stage.index}
                  </text>
                  <text
                    x={x + 9}
                    y={y + 39}
                    fill="var(--text-primary)"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {stage.title}
                  </text>
                  <text
                    x={x + 9}
                    y={y + 58}
                    fill="var(--accent-gold-bright)"
                    fontSize={metricFontSize}
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {stage.metric}
                  </text>
                  <text
                    x={x + 9}
                    y={y + 72}
                    fill="var(--text-muted)"
                    fontSize={subFontSize}
                    fontFamily="var(--font-sans)"
                  >
                    {stage.sub}
                  </text>
                  <rect x={x + 9} y={y + 80} width={boxW - 18} height="4" fill="var(--border-subtle)" />
                  <rect x={x + 9} y={y + 80} width={barW} height="4" fill="var(--accent-gold)" />

                  {i < stages.length - 1 && (
                    <line
                      x1={x + boxW + 2}
                      y1={y + 46}
                      x2={x + boxW + gap - 4}
                      y2={y + 46}
                      stroke="var(--accent-gold)"
                      strokeWidth="1.5"
                      markerEnd="url(#sc-arrow)"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-3 text-xs font-mono tabular-nums">
          <div className="flex items-center gap-2">
            <span className="font-sans text-[var(--text-muted)]">Gross Margin</span>
            <span className="text-[var(--accent-gold-soft)]">{f.grossMarginPct.toFixed(1)}%</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-sans text-[var(--text-muted)]">Avg. Demand Fulfillment</span>
            <span className="text-[var(--accent-gold-bright)]">
              {(portfolioRatios.demandFulfillmentRatio * 100).toFixed(0)}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-sans text-[var(--text-muted)]">Net Flow / s</span>
            <span className="text-[var(--accent-gold-soft)]">{formatMoney(economy.netIncomePerSec, state.settings)}</span>
          </div>
        </div>
      </div>

      {/* Workforce Qualification Mix */}
      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div>
          <h2
            className="text-base font-semibold text-[var(--accent-gold-soft)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Labor Talent Pool
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Qualification distribution · {wf.coveragePct.toFixed(1)}% staffed
          </p>
        </div>

        {/* Stacked proportional bar */}
        <div className="space-y-2">
          <div
            className="flex h-3 w-full overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-inset)]"
            role="img"
            aria-label="Stacked bar of available workforce by education level"
          >
            {levels.map((lvl) => {
              const pct = (lvl.value / totalEdu) * 100;
              return (
                <div
                  key={lvl.key}
                  style={{ width: `${pct}%`, backgroundColor: lvl.color }}
                  title={`${lvl.label}: ${pct.toFixed(1)}%`}
                />
              );
            })}
          </div>

          <div className="space-y-2 pt-1">
            {levels.map((lvl) => {
              const pct = (lvl.value / totalEdu) * 100;
              return (
                <div key={lvl.key} className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: lvl.color }}
                      aria-hidden="true"
                    />
                    {lvl.label}
                  </span>
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    {pct.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs font-mono tabular-nums">
          <span className="font-sans text-[var(--text-muted)]">Total employed</span>
          <span className="text-[var(--accent-gold-soft)]">
            {formatCount(wf.totalEmployed, state.settings)}
          </span>
        </div>
      </div>
    </section>
  );
}
