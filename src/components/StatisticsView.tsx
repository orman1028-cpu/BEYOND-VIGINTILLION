import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { log10, type BigNum } from '../engine/bigNum';
import { SECTORS } from '../engine/data/industries';
import type { EconomicSummary, GameState } from '../engine/types';
import { formatDuration, formatMoney } from '../utils/format';
import { DataTable, type DataTableColumn } from './ui/DataTable';
import { SectorPerformanceBars } from './visuals/FinanceVisuals';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface StatisticsViewProps {
  state: GameState;
  economy: EconomicSummary;
}

type MetricGroup = 'all' | 'valuation' | 'cashflow' | 'capital' | 'operations';
type WorkspaceTab = 'metrics' | 'bars' | 'table';

interface MetricEntry {
  label: string;
  value: string;
  group: Exclude<MetricGroup, 'all'>;
}

interface SectorTableRow {
  id: string;
  name: string;
  unlocked: boolean;
  ownedCompanies: number;
  totalUnits: number;
  revenuePerSec: BigNum;
  expensesPerSec: BigNum;
  netIncomePerSec: BigNum;
}

const METRIC_GROUPS: ReadonlyArray<{ id: MetricGroup; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'valuation', label: 'Valuation & Cash' },
  { id: 'cashflow', label: 'Flow & Margins' },
  { id: 'capital', label: 'Capital & R&D' },
  { id: 'operations', label: 'Operations' },
];

function bigNumSortRank(val: BigNum): number {
  if (val.m === 0) return 0;
  if (val.m > 0) return 1e13 + log10(val);
  return -1e13 - log10({ m: -val.m, e: val.e });
}

export function StatisticsView({ state, economy }: StatisticsViewProps) {
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('metrics');
  const [metricQuery, setMetricQuery] = useState('');
  const [metricGroup, setMetricGroup] = useState<MetricGroup>('all');
  const [sectorStatus, setSectorStatus] = useState<'all' | 'open' | 'locked'>('all');

  const f = economy.finance;
  const rows: MetricEntry[] = [
    { group: 'valuation', label: 'Liquid Cash', value: formatMoney(economy.cash, state.settings) },
    { group: 'valuation', label: 'Total Owned Assets', value: formatMoney(economy.totalAssets, state.settings) },
    { group: 'valuation', label: 'Inventory Value', value: formatMoney(f.totalInventoryValue, state.settings) },
    { group: 'valuation', label: 'Total Wealth (Cash + Assets)', value: formatMoney(economy.totalWealth, state.settings) },
    { group: 'valuation', label: 'Net Equity (Wealth - Debt)', value: formatMoney(f.netEquity, state.settings) },
    { group: 'valuation', label: 'Simulation Enterprise Value', value: formatMoney(f.enterpriseValue, state.settings) },
    { group: 'capital', label: 'Treasury Investments', value: formatMoney(f.totalInvestmentsValue, state.settings) },
    { group: 'cashflow', label: 'Investment Yield / sec', value: formatMoney(f.investmentIncomePerSec, state.settings) },
    { group: 'capital', label: 'Total Debt', value: formatMoney(f.totalDebt, state.settings) },
    { group: 'capital', label: 'Available Credit', value: formatMoney(f.availableCredit, state.settings) },
    { group: 'cashflow', label: 'Interest Expense / sec', value: formatMoney(f.interestExpensePerSec, state.settings) },
    { group: 'capital', label: 'Credit Rating', value: `${f.creditRating} (${f.debtToAssetRatioPct.toFixed(1)}% D/A)` },
    { group: 'valuation', label: 'Simulation Corporate Value', value: formatMoney(economy.totalValuation, state.settings) },
    { group: 'valuation', label: 'Lifetime Gross Earnings (Milestone Progress)', value: formatMoney(state.lifetimeEarned, state.settings) },
    { group: 'valuation', label: 'Tracked Lifetime Net Profit (v7+)', value: formatMoney(state.lifetimeNetProfit, state.settings) },
    { group: 'cashflow', label: 'Gross Revenue / sec', value: formatMoney(economy.revenuePerSec, state.settings) },
    { group: 'cashflow', label: 'Total Expenses / sec', value: formatMoney(economy.expensesPerSec, state.settings) },
    { group: 'cashflow', label: 'COGS / sec', value: formatMoney(f.totalCogsPerSec, state.settings) },
    { group: 'cashflow', label: 'Workforce Payroll / sec', value: formatMoney(f.totalPayrollPerSec, state.settings) },
    { group: 'capital', label: 'Research Facility Upkeep / sec', value: formatMoney(economy.researchOperatingCostPerSec, state.settings) },
    { group: 'capital', label: 'Private Infrastructure Depreciation / sec', value: formatMoney(economy.essentialServices.privateDepreciationCostPerSec, state.settings) },
    { group: 'capital', label: 'Public Infrastructure Depreciation / sec', value: formatMoney(economy.essentialServices.publicDepreciationCostPerSec, state.settings) },
    { group: 'capital', label: 'Research Facility Assets', value: formatMoney(economy.researchFacilityAssets, state.settings) },
    { group: 'capital', label: 'R&D Materials Inventory', value: formatMoney(economy.researchMaterialsValue, state.settings) },
    { group: 'capital', label: 'Capitalized Intangible Assets', value: formatMoney(economy.intangibleAssets, state.settings) },
    { group: 'cashflow', label: 'Marketing Spend / sec', value: formatMoney(f.totalMarketingCostPerSec, state.settings) },
    { group: 'cashflow', label: 'Net Income / sec', value: formatMoney(economy.netIncomePerSec, state.settings) },
    { group: 'cashflow', label: 'Cash Flow / sec', value: formatMoney(f.cashFlowPerSec, state.settings) },
    { group: 'cashflow', label: 'Gross Margin', value: `${f.grossMarginPct.toFixed(1)}%` },
    { group: 'cashflow', label: 'Operating Margin', value: `${f.operatingMarginPct.toFixed(1)}%` },
    { group: 'valuation', label: 'Return on Assets (ROA, annualized)', value: `${Math.round(f.returnOnAssetsPct).toLocaleString('en-US')}%` },
    { group: 'valuation', label: 'Return on Invested Capital (annualized)', value: `${Math.round(f.returnOnInvestmentPct).toLocaleString('en-US')}%` },
    { group: 'operations', label: 'Holding Tier', value: f.holdingTierName },
    { group: 'operations', label: 'Acquisitions / Mergers', value: `${f.acquisitionsOwned} / ${f.mergersCompleted}` },
    { group: 'operations', label: 'Click Income', value: formatMoney(economy.clickIncome, state.settings) },
    { group: 'operations', label: 'Total Click Multiplier', value: `${economy.clickMultiplier.toFixed(2)}×` },
    { group: 'operations', label: 'Employees', value: f.employeeCount.toLocaleString('en-US') },
    { group: 'operations', label: 'Manual Core Clicks', value: state.totalClicks.toLocaleString('en-US') },
    { group: 'operations', label: 'Active Time Played', value: formatDuration(state.totalPlaySeconds) },
    { group: 'operations', label: 'Completed Ascensions', value: `${state.prestigeCount}` },
  ];

  const filteredMetrics = useMemo(() => {
    const q = metricQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (metricGroup !== 'all' && r.group !== metricGroup) return false;
      if (q && !r.label.toLowerCase().includes(q) && !r.value.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, metricGroup, metricQuery]);

  const sectorRows = useMemo<SectorTableRow[]>(() => {
    return SECTORS.map((sec) => {
      const sm = economy.sectors[sec.id];
      return {
        id: sec.id,
        name: sec.name,
        unlocked: sm.unlocked,
        ownedCompanies: sm.ownedCompanies,
        totalUnits: sm.totalUnits,
        revenuePerSec: sm.revenuePerSec,
        expensesPerSec: sm.expensesPerSec,
        netIncomePerSec: sm.netIncomePerSec,
      };
    }).filter((row) => {
      if (sectorStatus === 'open') return row.unlocked;
      if (sectorStatus === 'locked') return !row.unlocked;
      return true;
    });
  }, [economy.sectors, sectorStatus]);

  const openSectorsCount = useMemo(
    () => SECTORS.filter((s) => economy.sectors[s.id]?.unlocked).length,
    [economy.sectors]
  );

  const sectorColumns = useMemo<DataTableColumn<SectorTableRow>[]>(
    () => [
      {
        key: 'name',
        header: 'Sector',
        sortValue: (row) => row.name,
        cellClassName: 'font-sans text-[var(--text-primary)] whitespace-nowrap',
        render: (row) => row.name,
      },
      {
        key: 'status',
        header: 'Status',
        align: 'right',
        sortValue: (row) => row.unlocked,
        cellClassName: 'font-sans',
        render: (row) => (
          <span className={row.unlocked ? 'text-[var(--accent-gold-bright)]' : 'text-[var(--text-muted)]'}>
            {row.unlocked ? 'Open' : 'Locked'}
          </span>
        ),
      },
      {
        key: 'companies',
        header: 'Companies',
        align: 'right',
        sortValue: (row) => row.ownedCompanies,
        cellClassName: 'text-[var(--text-secondary)]',
        render: (row) => row.ownedCompanies,
      },
      {
        key: 'units',
        header: 'Units',
        align: 'right',
        sortValue: (row) => row.totalUnits,
        cellClassName: 'text-[var(--text-secondary)]',
        render: (row) => row.totalUnits,
      },
      {
        key: 'revenue',
        header: 'Revenue / s',
        align: 'right',
        sortValue: (row) => bigNumSortRank(row.revenuePerSec),
        cellClassName: 'text-[var(--text-secondary)]',
        render: (row) => formatMoney(row.revenuePerSec, state.settings),
      },
      {
        key: 'expenses',
        header: 'Expenses / s',
        align: 'right',
        sortValue: (row) => bigNumSortRank(row.expensesPerSec),
        cellClassName: 'text-[var(--text-muted)]',
        render: (row) => formatMoney(row.expensesPerSec, state.settings),
      },
      {
        key: 'net',
        header: 'Net / s',
        align: 'right',
        sortValue: (row) => bigNumSortRank(row.netIncomePerSec),
        cellClassName: 'text-[var(--accent-gold-bright)]',
        render: (row) => formatMoney(row.netIncomePerSec, state.settings),
      },
    ],
    [state.settings]
  );

  return (
    <div className="space-y-2.5 max-w-6xl mx-auto pb-2">
      <ModuleBanner
        compact
        minHeightClass="min-h-[80px] sm:min-h-[92px]"
        imageSrc={VISUAL_ASSETS.capitalTradingFloor}
        imageAlt="Smoked-glass balconies inside a luxury dark financial exchange atrium"
        objectPosition="68% 52%"
        kicker="Economic Telemetry"
        title="Economic Statistics"
        description="Accrual earnings, operating cash flow, and annualized sector returns tracked separately under schema v7+."
        rightSlot={
          <div className="inline-flex items-baseline gap-2 rounded-md border border-[#D4AF37]/30 bg-black/55 px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
            <span className="text-[9.5px] font-sans uppercase tracking-wider text-[var(--text-secondary)]">Credit</span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--accent-champagne)]">
              {f.creditRating} · {openSectorsCount}/{SECTORS.length} Sectors
            </span>
          </div>
        }
      />

      {/* 4 Headline Telemetry KPIs */}
      <section aria-label="Headline economic telemetry" className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Total Wealth</div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[var(--accent-champagne)] leading-tight truncate">
            {formatMoney(economy.totalWealth, state.settings)}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] truncate tabular-nums">
            Net Equity: {formatMoney(f.netEquity, state.settings)}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Net Income / sec</div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[var(--accent-gold-bright)] leading-tight truncate">
            {formatMoney(economy.netIncomePerSec, state.settings)}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] truncate tabular-nums">
            Op Margin: {f.operatingMarginPct.toFixed(1)}% · Cash {formatMoney(f.cashFlowPerSec, state.settings)}/s
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Enterprise Value</div>
          <div className="font-mono text-base sm:text-lg font-semibold tabular-nums text-[var(--text-primary)] leading-tight truncate">
            {formatMoney(f.enterpriseValue, state.settings)}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] truncate tabular-nums">
            Lifetime: {formatMoney(state.lifetimeEarned, state.settings)}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-0.5">
          <div className="text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">Empire Operations</div>
          <div className="truncate text-xs sm:text-sm font-semibold text-[var(--text-primary)] leading-tight">
            {f.holdingTierName}
          </div>
          <div className="text-[10.5px] text-[var(--text-secondary)] truncate tabular-nums">
            {f.employeeCount.toLocaleString('en-US')} staff · {formatDuration(state.totalPlaySeconds)}
          </div>
        </div>
      </section>

      {/* Primary Workspace Switcher */}
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Statistics workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'metrics'}
          onClick={() => setWorkspaceTab('metrics')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'metrics'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Metrics ({filteredMetrics.length})</span>
          <span className="hidden sm:inline">Financial Ledger ({filteredMetrics.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'bars'}
          onClick={() => setWorkspaceTab('bars')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'bars'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Sector Bars</span>
          <span className="hidden sm:inline">Sector Output Bars</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={workspaceTab === 'table'}
          onClick={() => setWorkspaceTab('table')}
          className={`min-h-9 rounded-md border px-2 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
            workspaceTab === 'table'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="sm:hidden">Table ({SECTORS.length})</span>
          <span className="hidden sm:inline">Sector Table ({SECTORS.length})</span>
        </button>
      </div>

      {/* Tab 1: 40 Financial Metrics Ledger */}
      {workspaceTab === 'metrics' && (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Financial metric categories">
              {METRIC_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={metricGroup === g.id}
                  onClick={() => setMetricGroup(g.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    metricGroup === g.id
                      ? 'border-[#D4AF37] bg-[#D4AF37]/12 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56 shrink-0">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={metricQuery}
                onChange={(e) => setMetricQuery(e.target.value)}
                placeholder="Filter 40 financial metrics…"
                aria-label="Filter financial metrics"
                className="w-full min-h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--focus-ring)]"
              />
              {metricQuery && (
                <button
                  type="button"
                  onClick={() => setMetricQuery('')}
                  aria-label="Clear metric filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {filteredMetrics.length === 0 ? (
            <div className="rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-6 text-center space-y-2">
              <div className="text-xs font-medium text-[var(--text-primary)]">No matching financial metrics</div>
              <button
                type="button"
                onClick={() => {
                  setMetricQuery('');
                  setMetricGroup('all');
                }}
                className="rounded-md px-3 py-1.5 text-xs border border-[#D4AF37]/45 text-[var(--accent-champagne)] hover:bg-[#D4AF37]/10 cursor-pointer"
              >
                Reset Metric Search
              </button>
            </div>
          ) : (
            <div className="max-h-[275px] md:max-h-[450px] lg:max-h-[305px] xl:max-h-[420px] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {filteredMetrics.map((r) => (
                  <div
                    key={r.label}
                    className="rounded-md border border-white/[0.06] bg-[var(--bg-inset)] px-3 py-2 flex items-center justify-between gap-2.5 min-w-0"
                  >
                    <span className="text-[11px] text-[var(--text-secondary)] truncate" title={r.label}>
                      {r.label}
                    </span>
                    <span className="font-mono tabular-nums text-xs font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0">
                      {r.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Sector Revenue vs Net Income Bar Chart */}
      {workspaceTab === 'bars' && (
        <SectorPerformanceBars state={state} economy={economy} compact />
      )}

      {/* Tab 3: Sector Performance Breakdown Table */}
      {workspaceTab === 'table' && (
        <section className="rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 sm:p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              className="text-sm sm:text-base font-semibold text-[var(--text-primary)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sector Performance Breakdown
            </h2>
            <span className="text-[11px] text-[var(--text-muted)]">Click column headers to sort</span>
          </div>

          <div className="max-h-[290px] md:max-h-[465px] lg:max-h-[325px] xl:max-h-[435px] overflow-y-auto pr-1">
            <DataTable
              rows={sectorRows}
              columns={sectorColumns}
              getRowKey={(row) => row.id}
              defaultSortKey="net"
              defaultSortDirection="desc"
              pageSize={8}
              searchable
              searchPlaceholder="Search sectors…"
              searchText={(row) => row.name}
              filterControls={
                <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5" role="group" aria-label="Sector status filter">
                  {(
                    [
                      { id: 'all', label: `All (${SECTORS.length})` },
                      { id: 'open', label: 'Open' },
                      { id: 'locked', label: 'Locked' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSectorStatus(item.id)}
                      aria-pressed={sectorStatus === item.id}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        sectorStatus === item.id
                          ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              }
              emptyTitle="No sectors match your filter"
              emptyDescription="Clear the sector search query or switch back to All."
            />
          </div>
        </section>
      )}
    </div>
  );
}
