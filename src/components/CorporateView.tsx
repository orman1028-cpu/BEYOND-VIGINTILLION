import { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building,
  Check,
  Cpu,
  Globe2,
  Landmark,
  LayoutDashboard,
  Merge,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { fromString, gt, gte, mulScalar, subFloorZero, ZERO, formatBN } from '../engine/bigNum';
import { getFacilityAvailableCredit } from '../engine/corporate';
import {
  ACQUISITION_TARGETS,
  CORPORATE_MERGERS,
  CREDIT_RATING_CONFIG,
  DEBT_FACILITIES,
  INVESTMENT_INSTRUMENTS,
} from '../engine/data/corporate';
import { SECTOR_MAP } from '../engine/data/industries';
import { hasCorporateRevenueEngine } from '../engine/shop';
import type {
  DebtFacilityId,
  EconomicSummary,
  GameState,
  InvestmentId,
  NavTab,
  ParallelRevenueModel,
  ParallelRevenueStreamStatus,
} from '../engine/types';
import { formatMoney } from '../utils/format';
import { deriveCorporateReportingSummary } from '../engine/businessCardMetrics';
import { getCatalogInvestmentPrice } from '../engine/globalBusinessValuation';
import { getCorporateStandingSnapshot } from '../engine/regulatory/evaluator';
import type { JurisdictionId, RegulatoryTransactionRequest } from '../engine/regulatory/types';
import type { IssueInternationalInvoiceActionInput, SettleInternationalInvoiceActionInput } from '../engine/gameEngine';
import { RequirementList } from './RequirementList';
import { InfoPopover, Tooltip } from './ui/Tooltip';
import { CorporateFinancialVisuals } from './visuals/FinanceVisuals';
import { ModuleBanner } from './visuals/ModuleBanner';
import { ParallelOperationsPanel } from './ParallelOperationsPanel';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type CorporateDeskTab = 'overview' | 'treasury' | 'ma' | 'trade' | 'parallel';

interface SettlementFxDraft {
  functional: string;
  usd: string;
}

interface CorporateViewProps {
  state: GameState;
  economy: EconomicSummary;
  onBuyInvestment: (id: InvestmentId) => void;
  onSellInvestment: (id: InvestmentId, sellAll?: boolean) => void;
  onToggleDividendReinvest: () => void;
  onBorrow: (id: DebtFacilityId) => void;
  onRepay: (id: DebtFacilityId, repayAll?: boolean) => void;
  onAcquire: (id: string) => void;
  onExecuteMerger: (id: string) => void;
  onCreateSubsidiary: (legalName: string, jurisdictionId: JurisdictionId) => void;
  onCreateInternationalInvoice: (input: IssueInternationalInvoiceActionInput) => void;
  onSettleInternationalInvoice: (input: SettleInternationalInvoiceActionInput) => void;
  onLaunchParallelStream: (businessId: string, model: ParallelRevenueModel) => void;
  onSetParallelStreamStatus: (streamId: string, status: Exclude<ParallelRevenueStreamStatus, 'COMPLETED'>) => void;
  onBulkSetParallelStreamStatus?: (status: 'PAUSED' | 'ACTIVE') => void;
  onPruneClosedParallelStreams?: () => void;
  onToggleAutonomousRevenue?: (enabled: boolean) => void;
  onScanAutonomousRevenue?: () => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenCorporateEngineInShop?: () => void;
}

const INPUT_CLS =
  'mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-gold-strong)]';

const SELECT_CLS =
  'mt-1 min-h-[40px] w-full border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]';

export function CorporateView({
  state,
  economy,
  onBuyInvestment,
  onSellInvestment,
  onToggleDividendReinvest,
  onBorrow,
  onRepay,
  onAcquire,
  onExecuteMerger,
  onCreateSubsidiary,
  onCreateInternationalInvoice,
  onSettleInternationalInvoice,
  onLaunchParallelStream,
  onSetParallelStreamStatus,
  onBulkSetParallelStreamStatus,
  onPruneClosedParallelStreams,
  onToggleAutonomousRevenue,
  onScanAutonomousRevenue,
  onNavigate,
  onOpenCorporateEngineInShop,
}: CorporateViewProps) {
  const f = economy.finance;
  const ratingCfg = CREDIT_RATING_CONFIG[f.creditRating];
  const highLeverage = f.creditRating === 'BB' || f.creditRating === 'D';
  const market = economy.businessEnvironment;
  const marketPhaseLabels = {
    expansion: 'Expansion',
    peak: 'Market peak',
    contraction: 'Contraction',
    recovery: 'Recovery',
  } as const;

  const [deskTab, setDeskTab] = useState<CorporateDeskTab>('overview');
  const [subsidiaryName, setSubsidiaryName] = useState('');
  const [subsidiaryJurisdiction, setSubsidiaryJurisdiction] = useState<JurisdictionId>('SG');
  const [tradeEntityId, setTradeEntityId] = useState('player-parent-entity');
  const [tradeDirection, setTradeDirection] = useState<'receivable' | 'payable'>('receivable');
  const [counterpartyName, setCounterpartyName] = useState('');
  const [counterpartyJurisdiction, setCounterpartyJurisdiction] = useState<JurisdictionId>('SG');
  const [tradeFlowType, setTradeFlowType] = useState<RegulatoryTransactionRequest['flowType']>('GOODS');
  const [tradeAmount, setTradeAmount] = useState('1000');
  const [tradeCurrency, setTradeCurrency] = useState('SGD');
  const [tradeFxFunctional, setTradeFxFunctional] = useState('');
  const [tradeFxUsd, setTradeFxUsd] = useState('');
  const [servicePerformedInPayerJurisdiction, setServicePerformedInPayerJurisdiction] = useState(false);
  const [vatTreatment, setVatTreatment] = useState<NonNullable<RegulatoryTransactionRequest['vatTreatment']>>('STANDARD');
  const [vatCategory, setVatCategory] = useState('standard');
  const [tradeHsCode, setTradeHsCode] = useState('');
  const [tradeIncoterm, setTradeIncoterm] = useState<NonNullable<RegulatoryTransactionRequest['incoterm']>>('FOB');
  const [tradeDueDays, setTradeDueDays] = useState('30');
  const [tradeComplianceAcknowledged, setTradeComplianceAcknowledged] = useState(false);
  // Keep settlement FX quotes scoped per invoice so editing one row never mutates another.
  const [settlementFxByInvoice, setSettlementFxByInvoice] = useState<Record<string, SettlementFxDraft>>({});

  const formatMarketChange = (multiplier: number) =>
    `${multiplier >= 1 ? '+' : ''}${((multiplier - 1) * 100).toFixed(1)}%`;

  const standing = getCorporateStandingSnapshot(
    state.corporateRegistry,
    state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000
  );
  const reportingSummary = deriveCorporateReportingSummary(state, economy);
  const parallelEngineUnlocked = hasCorporateRevenueEngine(state);
  const activeParallelStreams =
    state.parallelOperations?.streams.filter((stream) => stream.status === 'ACTIVE').length ?? 0;

  const parsedTradeAmount = fromString(tradeAmount);
  const parsedTradeFxFunc = Number(tradeFxFunctional);
  const parsedTradeFxUsd = Number(tradeFxUsd);
  const invoiceFormValid =
    counterpartyName.trim().length > 0 &&
    tradeComplianceAcknowledged &&
    gt(parsedTradeAmount, ZERO) &&
    Number.isFinite(parsedTradeFxFunc) &&
    parsedTradeFxFunc > 0 &&
    Number.isFinite(parsedTradeFxUsd) &&
    parsedTradeFxUsd > 0;

  const invoiceMissingHint = (() => {
    if (!counterpartyName.trim()) return 'Enter a counterparty legal name to issue an invoice.';
    if (!gt(parsedTradeAmount, ZERO)) return 'Enter a positive net invoice amount.';
    if (!Number.isFinite(parsedTradeFxFunc) || parsedTradeFxFunc <= 0 || !Number.isFinite(parsedTradeFxUsd) || parsedTradeFxUsd <= 0) {
      return 'Provide positive exchange rates for both functional currency and USD treasury.';
    }
    if (!tradeComplianceAcknowledged) return 'Confirm the regulatory check acknowledgment checkbox before issuing.';
    return null;
  })();

  const subsidiaries = state.corporateRegistry.entities.filter((entity) => entity.id !== 'player-parent-entity');
  const totalDealsDone = f.acquisitionsOwned + f.mergersCompleted;
  const totalDealsCatalog = ACQUISITION_TARGETS.length + CORPORATE_MERGERS.length;

  const deskTabs: Array<{
    id: CorporateDeskTab;
    label: string;
    shortLabel: string;
    badge?: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
    { id: 'treasury', label: 'Treasury & Debt', shortLabel: 'Treasury', icon: TrendingUp },
    {
      id: 'ma',
      label: 'M&A & Mergers',
      shortLabel: 'M&A',
      badge: `${totalDealsDone}/${totalDealsCatalog}`,
      icon: Merge,
    },
    {
      id: 'trade',
      label: 'Trade & Entities',
      shortLabel: 'Trade',
      badge: state.corporateRegistry.tradeInvoices.length > 0 ? String(state.corporateRegistry.tradeInvoices.length) : undefined,
      icon: Globe2,
    },
    {
      id: 'parallel',
      label: 'Parallel Ops',
      shortLabel: 'Parallel',
      badge: parallelEngineUnlocked ? String(activeParallelStreams) : 'Locked',
      icon: Cpu,
    },
  ];

  const getSettlementDraft = (invoiceId: string): SettlementFxDraft =>
    settlementFxByInvoice[invoiceId] ?? { functional: '', usd: '' };

  const updateSettlementDraft = (invoiceId: string, patch: Partial<SettlementFxDraft>) => {
    setSettlementFxByInvoice((prev) => ({
      ...prev,
      [invoiceId]: { ...(prev[invoiceId] ?? { functional: '', usd: '' }), ...patch },
    }));
  };

  return (
    <div className="bv-corporate-view mx-auto max-w-6xl space-y-4 sm:space-y-5">
      <ModuleBanner
        imageSrc={VISUAL_ASSETS.corporateFinance}
        imageAlt="Monumental sovereign central bank vault and obsidian marble trading atrium"
        kicker={`Capital & Treasury · ${f.holdingTierName}`}
        title="Corporate Finance & M&A"
        description="Treasury investments, leverage & credit facilities, rival acquisitions, and cross-sector mergers."
        rightSlot={
          highLeverage ? (
            <div
              role="alert"
              className="inline-flex items-center gap-2 border border-[#FFFFFF]/50 bg-[#1C1C1E] px-3.5 py-2 text-xs text-[#FFFFFF]"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#FFFFFF]" aria-hidden="true" />
              <span>Elevated Leverage ({f.debtToAssetRatioPct.toFixed(1)}% Debt/Assets)</span>
            </div>
          ) : undefined
        }
      />

      {f.isOperatingLoss && state.corporate.dividendReinvest && gt(f.investmentIncomePerSec, ZERO) && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 border border-[#735D24] bg-[#1C1C1E] px-4 py-3 text-xs text-[#E8C875] sm:flex-row sm:items-center"
        >
          <span>
            Cash Flow Alert: Auto-Reinvest (DRIP) is diverting +{formatMoney(f.investmentIncomePerSec, state.settings)}/s away from liquid cash during an operating deficit.
          </span>
          <button
            type="button"
            onClick={onToggleDividendReinvest}
            className="min-h-[38px] shrink-0 whitespace-nowrap border border-[#D4AF37] px-3 py-1.5 text-[#E8C875] hover:bg-[#D4AF37]/15 cursor-pointer"
          >
            Turn Off DRIP
          </button>
        </div>
      )}

      {/* Persistent Executive Balance Sheet Strip (always above the fold) */}
      <section aria-label="Corporate Balance Sheet" className="space-y-1.5">
        <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] lg:grid-cols-4">
          <div className="bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="text-[11px] text-[var(--text-secondary)]">Net Equity</div>
            <div
              data-testid="corp-net-equity"
              className={`mt-0.5 font-mono text-base font-semibold tabular-nums sm:text-lg ${
                f.netEquity.m < 0 ? 'text-[#FFFFFF]' : 'text-[var(--accent-champagne)]'
              }`}
            >
              {formatMoney(f.netEquity, state.settings)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              EV {formatMoney(f.enterpriseValue, state.settings)}
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="text-[11px] text-[var(--text-secondary)]">Treasury Portfolio</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)] sm:text-lg">
              {formatMoney(f.totalInvestmentsValue, state.settings)}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums text-[var(--accent-gold-bright)]">
              <span>Yield +{formatMoney(f.investmentIncomePerSec, state.settings)}/s</span>
              <span className="whitespace-nowrap font-sans text-[var(--text-muted)]">
                {state.corporate.dividendReinvest ? 'Compounding' : '→ Cash'}
              </span>
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="text-[11px] text-[var(--text-secondary)]">Total Debt</div>
            <div
              data-testid="corp-total-debt"
              className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)] sm:text-lg"
            >
              {formatMoney(f.totalDebt, state.settings)}
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              Interest -{formatMoney(f.interestExpensePerSec, state.settings)}/s
            </div>
          </div>

          <div className="bg-[var(--bg-surface)] p-3 sm:p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] text-[var(--text-secondary)]">
              <span>Credit Rating</span>
              <InfoPopover
                title="Credit Rating & Leverage"
                description="Rating scales from AAA down to D based on your Debt-to-Asset (D/A) ratio."
                bullets={[
                  'BB and D ratings apply an interest penalty across debt facilities.',
                  'Repay principal or grow non-public assets to restore AAA terms.',
                ]}
                buttonLabel="Explain credit rating"
              />
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--accent-gold-bright)] sm:text-lg">
              {f.creditRating}{' '}
              <span className="font-sans text-xs font-normal text-[var(--text-secondary)]">
                {ratingCfg.label}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              D/A {f.debtToAssetRatioPct.toFixed(1)}% · Limit {formatMoney(f.creditLimit, state.settings)}
            </div>
          </div>
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          Operating cash buffer:{' '}
          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
            {f.cashBufferDays === null
              ? 'No current cash outflow'
              : f.cashBufferDays > 9999
                ? '>9,999 days'
                : `${f.cashBufferDays.toFixed(1)} days`}
          </span>{' '}
          · Estimated from cash operating outflows; non-cash depreciation is excluded.
        </p>
      </section>

      {/* Contextual Command Center Desk Navigation */}
      <nav
        role="tablist"
        aria-label="Corporate Finance desks"
        className="grid grid-cols-2 gap-1.5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 sm:grid-cols-3 lg:grid-cols-5"
      >
        {deskTabs.map((tab) => {
          const Icon = tab.icon;
          const active = deskTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDeskTab(tab.id)}
              className={`inline-flex min-h-[40px] min-w-0 items-center justify-center gap-1.5 border px-2.5 py-2 text-xs font-semibold transition cursor-pointer last:col-span-2 lg:last:col-span-1 ${
                active
                  ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
              {tab.badge && (
                <span
                  className={`shrink-0 font-mono text-[10px] ${
                    active ? 'opacity-80' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* DESK 1: OVERVIEW */}
      {deskTab === 'overview' && (
        <div className="space-y-4">
          <CorporateFinancialVisuals state={state} economy={economy} />

          {/* Compact Quick-Access Command Strip to Specialist Desks */}
          <section aria-label="Specialist desks summary" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setDeskTab('treasury')}
              className="group flex w-full min-w-0 items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-left transition hover:border-[var(--border-gold-strong)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">Treasury &amp; Credit</div>
                <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                  DRIP {state.corporate.dividendReinvest ? 'ON' : 'OFF'} · {INVESTMENT_INSTRUMENTS.length} instruments
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-gold)] transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDeskTab('ma')}
              className="group flex w-full min-w-0 items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-left transition hover:border-[var(--border-gold-strong)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">M&amp;A Deal Desk</div>
                <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                  {f.acquisitionsOwned}/{ACQUISITION_TARGETS.length} rivals · {f.mergersCompleted}/{CORPORATE_MERGERS.length} mergers
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-gold)] transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDeskTab('trade')}
              className="group flex w-full min-w-0 items-center justify-between gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 text-left transition hover:border-[var(--border-gold-strong)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">Trade &amp; Entities</div>
                <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                  {subsidiaries.length} subsidiaries · {state.corporateRegistry.tradeInvoices.length} invoices
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-gold)] transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setDeskTab('parallel')}
              className="group flex w-full min-w-0 items-center justify-between gap-2 border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.06] px-3.5 py-3 text-left transition hover:border-[var(--border-gold-strong)] cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[var(--accent-champagne)]">Parallel Ops Engine</div>
                <div className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                  {parallelEngineUnlocked ? `${activeParallelStreams} active streams · 16 groups` : 'License locked · View in Shop'}
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-gold)] transition group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </section>

          {/* Consolidated Revenue Basis */}
          <section aria-label="Consolidated Revenue Recognition" className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Revenue Basis &amp; Group Consolidation
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Recognized external sales and fee spreads, excluding GMV, AUM, deposits, and internal transfers.
                </p>
              </div>
              <InfoPopover
                title="Revenue Recognition & Intercompany Elimination"
                description="Consolidated group revenue only reports external customer sales and earned fees. Client balances and intra-group transfers are eliminated before reporting."
                bullets={[
                  'Marketplaces, Forwarders, Asset Managers, Banks, and Investment Banks recognize fees/spreads only — never GMV, AUM, deposits, freight pass-through, or IPO principal.',
                  'Internal sales between owned group companies are offset during group consolidation so margin is never double-counted.',
                ]}
                buttonLabel="Explain revenue recognition and group consolidation"
              />
            </div>

            <div className="grid grid-cols-1 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-3">
              <div className="bg-[var(--bg-surface)] p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">Consolidated External Revenue / s</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--accent-champagne)]">
                  {formatMoney(reportingSummary.recognizedOperatingRevenuePerSec, state.settings)}/s
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Net of internal intercompany transfers</div>
              </div>

              <div className="bg-[var(--bg-surface)] p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">Operating Product &amp; Service Sales / s</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(reportingSummary.standardOperatingRevenuePerSec, state.settings)}/s
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">Direct output, recurring ARR &amp; utility contracts</div>
              </div>

              <div className="bg-[var(--bg-surface)] p-3.5">
                <div className="text-[11px] text-[var(--text-muted)]">Fee, Take-Rate &amp; Spread Revenue / s</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                  {formatMoney(reportingSummary.feeAndSpreadRevenuePerSec, state.settings)}/s
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {reportingSummary.activeVolumeExclusionBusinesses.length > 0
                    ? `${reportingSummary.activeVolumeExclusionBusinesses.length} fee/spread entities · GMV/AUM excluded`
                    : 'No fee-only entities active yet'}
                </div>
              </div>
            </div>
          </section>

          {/* Market Conditions */}
          <section aria-label="Market conditions" className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Market Conditions
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Current business climate and its effect on operating costs and financing.
                </p>
              </div>
              <InfoPopover
                title="Market Conditions"
                description="Market conditions change with the in-game calendar and influence demand, input costs and borrowing costs. Standards & assurance is a general operating allowance for quality, safety, security and reporting. It is not a country-specific legal or tax assessment."
                bullets={[
                  'Stronger demand can lift sales, while higher input costs reduce margins.',
                  'The benchmark rate is a reference used by the simulation; your credit rating also affects borrowing costs.',
                  'Industry assurance costs are included in operating expenses.',
                ]}
                buttonLabel="Explain market conditions"
              />
            </div>
            <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-3 xl:grid-cols-6">
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Economic cycle</div>
                <div className="mt-1 text-sm font-semibold text-[var(--accent-champagne)]">
                  {marketPhaseLabels[market.cyclePhase]}
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Market demand</div>
                <div className={`mt-1 font-mono text-sm font-semibold tabular-nums ${market.marketDemandMultiplier >= 1 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'}`}>
                  {formatMarketChange(market.marketDemandMultiplier)}
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Input costs</div>
                <div className={`mt-1 font-mono text-sm font-semibold tabular-nums ${market.inputCostMultiplier <= 1 ? 'text-[#E8C875]' : 'text-[#A1A1AA]'}`}>
                  {formatMarketChange(market.inputCostMultiplier)}
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Benchmark rate</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {market.benchmarkInterestRatePct.toFixed(2)}% p.a.
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Market confidence</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {market.marketConfidencePct.toFixed(0)}%
                </div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Standards &amp; assurance</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatMoney(f.assuranceCostPerSec, state.settings)}/s
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* DESK 2: TREASURY & DEBT */}
      {deskTab === 'treasury' && (
        <div className="space-y-6">
          <section className="space-y-3">
            <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Treasury &amp; Investments
                </h2>
              </div>
              <Tooltip content="When ON, investment yields compound directly into principal; when OFF, yields pay out as liquid cash." align="right">
                <button
                  type="button"
                  role="switch"
                  data-testid="toggle-drip"
                  aria-checked={state.corporate.dividendReinvest}
                  onClick={onToggleDividendReinvest}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-2.5 whitespace-nowrap border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:justify-start ${
                    state.corporate.dividendReinvest
                      ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 text-[var(--accent-champagne)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-gold)]'
                  }`}
                >
                  <span
                    className={`relative inline-flex h-4 w-7 items-center border transition-colors ${
                      state.corporate.dividendReinvest
                        ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/25'
                        : 'border-[var(--border-default)] bg-[var(--bg-inset)]'
                    }`}
                    aria-hidden="true"
                  >
                    <span
                      className={`h-2.5 w-2.5 transition-transform ${
                        state.corporate.dividendReinvest
                          ? 'translate-x-3.5 bg-[var(--accent-gold-bright)]'
                          : 'translate-x-0.5 bg-[var(--text-muted)]'
                      }`}
                    />
                  </span>
                  <span>Auto-Reinvest Yield (DRIP): {state.corporate.dividendReinvest ? 'ON' : 'OFF'}</span>
                </button>
              </Tooltip>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {INVESTMENT_INSTRUMENTS.map((inst) => {
                const held = state.corporate.investments[inst.id] ?? ZERO;
                const ev = f.investmentEvals[inst.id];
                const unlocked = ev ? ev.met : true;
                const lotPrice = getCatalogInvestmentPrice('FINANCIAL_INSTRUMENT', inst.id, inst.unitSize);
                const canBuy = unlocked && gte(state.cash, lotPrice);
                const canSellOne = gte(held, lotPrice);
                const canSellAll = gt(held, ZERO);

                return (
                  <article
                    key={inst.id}
                    className={`flex flex-col justify-between gap-3 border bg-[var(--bg-surface)] p-4 ${
                      unlocked ? 'border-[var(--border-subtle)]' : 'border-[var(--border-subtle)] opacity-85'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>{inst.category}</span>
                        <span className="font-mono tabular-nums text-[var(--accent-gold-bright)]">
                          +{(inst.yieldRatePerSec * 100).toFixed(2)}%/s
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">{inst.name}</h3>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{inst.description}</p>
                    </div>

                    <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                      <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                        <span className="font-sans text-[var(--text-muted)]">Held at Par</span>
                        <span className="text-[var(--text-primary)]">{formatMoney(held, state.settings)}</span>
                      </div>

                      {!unlocked && ev ? (
                        <RequirementList evaluation={ev} compact />
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid={`buy-inv-${inst.id}`}
                            disabled={!canBuy}
                            onClick={() => onBuyInvestment(inst.id)}
                            className={`min-h-[38px] flex-1 whitespace-nowrap px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                              canBuy
                                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:brightness-105 cursor-pointer'
                                : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            Buy {formatMoney(lotPrice, state.settings)}
                          </button>
                          <button
                            type="button"
                            disabled={!canSellOne}
                            onClick={() => onSellInvestment(inst.id, false)}
                            className={`min-h-[38px] whitespace-nowrap border px-2.5 py-2 text-[11px] font-medium transition-colors ${
                              canSellOne
                                ? 'border-[var(--border-default)] text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            Sell 1
                          </button>
                          <button
                            type="button"
                            disabled={!canSellAll}
                            onClick={() => onSellInvestment(inst.id, true)}
                            className={`min-h-[38px] whitespace-nowrap border px-2.5 py-2 text-[11px] font-medium transition-colors ${
                              canSellAll
                                ? 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            All
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              <h2
                className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Corporate Financing &amp; Debt
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {DEBT_FACILITIES.map((fac) => {
                const principal = state.corporate.debt[fac.id] ?? ZERO;
                const ev = f.debtEvals[fac.id];
                const unlocked = ev ? ev.met : true;
                const unlockedFacilityIds = (Object.keys(f.debtEvals) as DebtFacilityId[]).filter(
                  (id) => f.debtEvals[id]?.met
                );
                const avail = getFacilityAvailableCredit(
                  fac.id,
                  state.corporate,
                  subFloorZero(economy.totalAssets, economy.essentialServices.publicBudget),
                  economy.activeSectorCount,
                  unlockedFacilityIds
                );
                const effRatePct = fac.baseInterestRatePerSec * ratingCfg.interestMult * 100;
                const canBorrow = unlocked && gt(avail, ZERO);
                const canRepay = gt(principal, ZERO) && gt(state.cash, ZERO);

                return (
                  <article
                    key={fac.id}
                    className={`flex flex-col justify-between gap-3 border bg-[var(--bg-surface)] p-4 ${
                      unlocked ? 'border-[var(--border-subtle)]' : 'border-[var(--border-subtle)] opacity-85'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span>Cap {(fac.maxLeverageRatio * 100).toFixed(0)}% Assets</span>
                        <span className="font-mono tabular-nums text-[#E8C875]">
                          {effRatePct.toFixed(3)}%/s
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">{fac.name}</h3>
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{fac.description}</p>
                    </div>

                    <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                      <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                        <div>
                          <div className="font-sans text-[11px] text-[var(--text-muted)]">Balance</div>
                          <div className="text-[var(--text-primary)]">{formatMoney(principal, state.settings)}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-sans text-[11px] text-[var(--text-muted)]">Available</div>
                          <div className="text-[var(--accent-gold-bright)]">{formatMoney(avail, state.settings)}</div>
                        </div>
                      </div>

                      {!unlocked && ev && (
                        <div className="border-t border-[var(--border-subtle)] pt-2">
                          <RequirementList evaluation={ev} compact />
                        </div>
                      )}

                      {(unlocked || gt(principal, ZERO)) && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-testid={`borrow-${fac.id}`}
                            disabled={!canBorrow}
                            onClick={() => onBorrow(fac.id)}
                            className={`min-h-[38px] flex-1 whitespace-nowrap py-2 text-[11px] font-semibold transition-colors ${
                              canBorrow
                                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:brightness-105 cursor-pointer'
                                : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            Borrow 25%
                          </button>
                          <button
                            type="button"
                            disabled={!canRepay}
                            onClick={() => onRepay(fac.id, false)}
                            className={`min-h-[38px] flex-1 whitespace-nowrap border py-2 text-[11px] font-medium transition-colors ${
                              canRepay
                                ? 'border-[var(--border-default)] text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            Repay 25%
                          </button>
                          <button
                            type="button"
                            disabled={!canRepay}
                            onClick={() => onRepay(fac.id, true)}
                            className={`min-h-[38px] whitespace-nowrap border px-2.5 py-2 text-[11px] font-medium transition-colors ${
                              canRepay
                                ? 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] cursor-pointer'
                                : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                            }`}
                          >
                            All
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* DESK 3: M&A & MERGERS */}
      {deskTab === 'ma' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-4">
            <div className="bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Rivals Acquired</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                {f.acquisitionsOwned} / {ACQUISITION_TARGETS.length}
              </div>
            </div>
            <div className="bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Mergers Executed</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-[var(--accent-gold-bright)]">
                {f.mergersCompleted} / {CORPORATE_MERGERS.length}
              </div>
            </div>
            <div className="bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Liquid Cash</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {formatMoney(state.cash, state.settings)}
              </div>
            </div>
            <div className="bg-[var(--bg-surface)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">Credit Limit</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {formatMoney(f.creditLimit, state.settings)}
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Building className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Rival Acquisitions (M&amp;A)
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--accent-gold-bright)]">
                {f.acquisitionsOwned} / {ACQUISITION_TARGETS.length} acquired
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {ACQUISITION_TARGETS.map((acq) => {
                const owned = state.corporate.acquisitions.includes(acq.id);
                const ev = f.acquisitionEvals[acq.id];
                const meetsReqs = ev ? ev.met : true;
                const acquisitionCost = getCatalogInvestmentPrice('CORPORATE_ACQUISITION', acq.id, acq.cost);
                const canBuy = !owned && meetsReqs && gte(state.cash, acquisitionCost);
                const sectorNames = acq.sectorIds.map((id) => SECTOR_MAP[id]?.shortName ?? id).join(' · ');

                return (
                  <article
                    key={acq.id}
                    className={`flex flex-col justify-between gap-3 border p-4 ${
                      owned
                        ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/[0.06]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="text-[11px] text-[var(--accent-gold-bright)]">{sectorNames}</div>
                        <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">{acq.name}</h3>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{acq.description}</p>
                        <div className="pt-1 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                          +{acq.revenueBonusPct}% rev · -{acq.expenseReductionPct}% exp · +{acq.valuationBonusPct}% val
                          {acq.globalRevenueBonusPct ? ` · +${acq.globalRevenueBonusPct}% global` : ''}
                        </div>
                      </div>
                      {!owned && !meetsReqs && ev && (
                        <div className="border-t border-[var(--border-subtle)] pt-2">
                          <RequirementList evaluation={ev} compact />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                      <div className="min-w-0 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        Est. basis {formatMoney(acq.assetValue, state.settings)}
                      </div>
                      {owned ? (
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--accent-gold)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Acquired
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`acquire-${acq.id}`}
                          disabled={!canBuy}
                          onClick={() => onAcquire(acq.id)}
                          className={`min-h-[38px] shrink-0 whitespace-nowrap px-3.5 py-2 font-mono text-[11px] font-semibold tabular-nums transition-colors ${
                            canBuy
                              ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:brightness-105 cursor-pointer'
                              : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                          }`}
                        >
                          {meetsReqs ? formatMoney(acquisitionCost, state.settings) : 'Locked'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <Merge className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Cross-Sector Corporate Mergers
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono text-xs tabular-nums text-[var(--accent-gold-bright)]">
                {f.mergersCompleted} / {CORPORATE_MERGERS.length} merged
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {CORPORATE_MERGERS.map((m) => {
                const done = state.corporate.mergers.includes(m.id);
                const ev = f.mergerEvals[m.id];
                const meetsReqs = ev ? ev.met : true;
                const mergerCost = getCatalogInvestmentPrice('CORPORATE_MERGER', m.id, m.cost);
                const canMerge = !done && meetsReqs && gte(state.cash, mergerCost);

                return (
                  <article
                    key={m.id}
                    className={`flex flex-col justify-between gap-3 border p-4 ${
                      done
                        ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/[0.06]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                          <Landmark className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                          <span>Cross-Sector Consolidation</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[var(--accent-champagne)] sm:text-base">{m.name}</h3>
                        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{m.description}</p>
                        <div className="pt-1 font-mono text-xs tabular-nums text-[var(--accent-gold-bright)]">
                          +{m.globalRevenueBonusPct}% global rev · -{m.globalExpenseReductionPct}% global exp · +{m.valuationBonusPct}% val
                        </div>
                      </div>
                      {!done && !meetsReqs && ev && (
                        <div className="border-t border-[var(--border-subtle)] pt-2">
                          <RequirementList evaluation={ev} compact />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end border-t border-[var(--border-subtle)] pt-3">
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-gold)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Consolidated Division
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`exec-merger-${m.id}`}
                          disabled={!canMerge}
                          onClick={() => onExecuteMerger(m.id)}
                          className={`min-h-[40px] whitespace-nowrap px-4 py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                            canMerge
                              ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:brightness-105 cursor-pointer'
                              : 'bg-[var(--bg-inset)] text-[var(--text-muted)] cursor-not-allowed'
                          }`}
                        >
                          {meetsReqs ? `Execute Merger · ${formatMoney(mergerCost, state.settings)}` : 'Prerequisites Locked'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* DESK 4: TRADE & ENTITIES */}
      {deskTab === 'trade' && (
        <div className="space-y-5">
          <section aria-label="Corporate standing" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Corporate Standing
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Legal identity and the current coverage of business rules.
                </p>
              </div>
              <InfoPopover
                title="Corporate Standing"
                description="Published baseline tax rates are reference information. They do not replace transaction classification, local registrations, deductions or a filed tax computation."
                bullets={[
                  'Business locations, ownership and applicable rules are evaluated separately.',
                  'Some regulatory areas require current local rules or transaction-specific evidence.',
                  'A review status is not the same as a finding of non-compliance.',
                ]}
                buttonLabel="Explain corporate standing"
              />
            </div>

            <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)] sm:grid-cols-5">
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Parent company</div>
                <div className="mt-1 text-sm font-semibold text-[var(--accent-champagne)]">{standing.entityName}</div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Home jurisdiction</div>
                <div className="mt-1 text-sm font-semibold text-[var(--text-primary)]">{standing.jurisdictionName}</div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Corporate tax reference</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{standing.corporateTaxLabel}</div>
              </div>
              <div className="bg-[var(--bg-surface)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Indirect tax reference</div>
                <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{standing.indirectTaxLabel}</div>
              </div>
              <div className="col-span-2 bg-[var(--bg-surface)] p-3 sm:col-span-1">
                <div className="text-[11px] text-[var(--text-muted)]">Regulatory coverage</div>
                <div className={`mt-1 text-sm font-semibold ${standing.status === 'review_required' ? 'text-[#A88932]' : 'text-[#E8C875]'}`}>
                  {standing.statusLabel}
                </div>
              </div>
            </div>

            <div className="bv-panel space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">International subsidiaries</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  Add a legal-entity record for a new market. It starts pending until local reviews and licences are complete.
                </p>
              </div>
              <form
                className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!subsidiaryName.trim()) return;
                  onCreateSubsidiary(subsidiaryName.trim(), subsidiaryJurisdiction);
                }}
              >
                <label className="sr-only" htmlFor="subsidiary-legal-name">Subsidiary legal name</label>
                <input
                  id="subsidiary-legal-name"
                  value={subsidiaryName}
                  onChange={(event) => setSubsidiaryName(event.target.value)}
                  placeholder="Subsidiary legal name"
                  maxLength={160}
                  required
                  className="min-h-[40px] min-w-0 border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-gold-strong)]"
                />
                <label className="sr-only" htmlFor="subsidiary-jurisdiction">Jurisdiction</label>
                <select
                  id="subsidiary-jurisdiction"
                  value={subsidiaryJurisdiction}
                  onChange={(event) => setSubsidiaryJurisdiction(event.target.value as JurisdictionId)}
                  className="min-h-[40px] border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                >
                  <option value="ID">Indonesia</option>
                  <option value="SG">Singapore</option>
                  <option value="US">United States</option>
                  <option value="IE">Ireland</option>
                  <option value="AE">United Arab Emirates</option>
                  <option value="CN">China</option>
                </select>
                <button
                  type="submit"
                  disabled={!subsidiaryName.trim()}
                  className="min-h-[40px] border border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/20 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  Add subsidiary
                </button>
              </form>
              {subsidiaries.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                  {subsidiaries.map((entity) => (
                    <div key={entity.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--text-primary)]">{entity.legalName}</span>
                      <span className="text-[var(--text-muted)]">
                        {entity.incorporationJurisdiction} · {entity.status === 'pending' ? 'Registration pending' : entity.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {standing.openItems.length > 0 && (
              <div className="border border-[#735D24] bg-[#1C1C1E] px-3.5 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#E8C875]">
                  Areas requiring local rule verification
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{standing.openItems.join(' · ')}</p>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  className="text-base font-semibold text-[var(--text-primary)] sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  International Trade &amp; Settlement
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Issue invoices after regulatory checks, then settle using explicit exchange rates.
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap font-mono text-xs text-[var(--text-muted)]">
                {state.corporateRegistry.tradeInvoices.length} invoices
              </span>
            </div>

            <form
              className="bv-panel grid grid-cols-1 gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 xl:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                const entity = state.corporateRegistry.entities.find((item) => item.id === tradeEntityId && item.isActive);
                if (!entity || !invoiceFormValid) return;
                onCreateInternationalInvoice({
                  entityId: tradeEntityId,
                  direction: tradeDirection,
                  counterpartyName: counterpartyName.trim(),
                  counterpartyJurisdiction,
                  flowType: tradeFlowType,
                  netAmount: parsedTradeAmount,
                  currency: tradeCurrency,
                  fxRateToFunctional: parsedTradeFxFunc,
                  fxRateToUSD: parsedTradeFxUsd,
                  vatTreatment,
                  vatCategory,
                  hsCode: tradeHsCode.trim() || undefined,
                  incoterm: tradeFlowType === 'GOODS' ? tradeIncoterm : undefined,
                  dueInDays: Number(tradeDueDays) || 30,
                  complianceAcknowledged: tradeComplianceAcknowledged,
                  servicePerformedInPayerJurisdiction,
                });
              }}
            >
              <label className="text-xs text-[var(--text-secondary)]">
                Legal entity
                <select value={tradeEntityId} onChange={(event) => setTradeEntityId(event.target.value)} className={SELECT_CLS}>
                  {state.corporateRegistry.entities
                    .filter((item) => item.isActive && item.entityType !== 'external_counterparty')
                    .map((entity) => (
                      <option key={entity.id} value={entity.id}>{entity.legalName}</option>
                    ))}
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Invoice direction
                <select value={tradeDirection} onChange={(event) => setTradeDirection(event.target.value as 'receivable' | 'payable')} className={SELECT_CLS}>
                  <option value="receivable">Customer receivable</option>
                  <option value="payable">Supplier payable</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Counterparty legal name
                <input value={counterpartyName} onChange={(event) => setCounterpartyName(event.target.value)} maxLength={160} required placeholder="Customer or supplier" className={INPUT_CLS} />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Counterparty jurisdiction
                <select value={counterpartyJurisdiction} onChange={(event) => setCounterpartyJurisdiction(event.target.value as JurisdictionId)} className={SELECT_CLS}>
                  <option value="ID">Indonesia</option>
                  <option value="SG">Singapore</option>
                  <option value="US">United States</option>
                  <option value="IE">Ireland</option>
                  <option value="AE">United Arab Emirates</option>
                  <option value="CN">China</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Transaction type
                <select value={tradeFlowType} onChange={(event) => setTradeFlowType(event.target.value as RegulatoryTransactionRequest['flowType'])} className={SELECT_CLS}>
                  <option value="GOODS">Physical goods</option>
                  <option value="DIGITAL_SERVICE">Digital services</option>
                  <option value="PHYSICAL_SERVICE">Physical services</option>
                  <option value="ROYALTY_IP">Royalties / IP</option>
                  <option value="LOAN_INTEREST">Loan interest</option>
                  <option value="DIVIDEND">Dividend</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Net invoice amount
                <input inputMode="decimal" value={tradeAmount} onChange={(event) => setTradeAmount(event.target.value)} required className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Invoice currency
                <select value={tradeCurrency} onChange={(event) => setTradeCurrency(event.target.value)} className={SELECT_CLS}>
                  <option value="IDR">IDR</option>
                  <option value="SGD">SGD</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="AED">AED</option>
                  <option value="CNY">CNY</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                FX to functional currency
                <input inputMode="decimal" value={tradeFxFunctional} onChange={(event) => setTradeFxFunctional(event.target.value)} placeholder="e.g. 1.0" required className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                FX to USD treasury
                <input inputMode="decimal" value={tradeFxUsd} onChange={(event) => setTradeFxUsd(event.target.value)} placeholder="e.g. 0.74" required className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                VAT/GST treatment
                <select value={vatTreatment} onChange={(event) => setVatTreatment(event.target.value as NonNullable<RegulatoryTransactionRequest['vatTreatment']>)} className={SELECT_CLS}>
                  <option value="STANDARD">Standard</option>
                  <option value="ZERO_RATED">Zero-rated export</option>
                  <option value="EXEMPT">Exempt</option>
                  <option value="REVERSE_CHARGE">Reverse charge</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Tax category
                <select value={vatCategory} onChange={(event) => setVatCategory(event.target.value)} className={SELECT_CLS}>
                  <option value="standard">Standard</option>
                  <option value="non_luxury_general">Indonesia non-luxury general</option>
                  <option value="goods_general">China goods</option>
                  <option value="specified_goods_and_services">China specified goods/services</option>
                  <option value="services_and_intangibles">China services/intangibles</option>
                  <option value="reduced">Ireland reduced</option>
                  <option value="second_reduced">Ireland second reduced</option>
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                HS code (goods)
                <input value={tradeHsCode} onChange={(event) => setTradeHsCode(event.target.value)} maxLength={10} placeholder="6–10 digits" className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Incoterm (goods)
                <select value={tradeIncoterm} onChange={(event) => setTradeIncoterm(event.target.value as NonNullable<RegulatoryTransactionRequest['incoterm']>)} className={SELECT_CLS}>
                  {['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP', 'FAS', 'FOB', 'CFR', 'CIF'].map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Payment terms (days)
                <input type="number" min="1" max="365" value={tradeDueDays} onChange={(event) => setTradeDueDays(event.target.value)} className={`${INPUT_CLS} font-mono`} />
              </label>
              <label className="flex items-start gap-2 self-end text-xs text-[var(--text-secondary)] sm:col-span-2">
                <input type="checkbox" checked={servicePerformedInPayerJurisdiction} onChange={(event) => setServicePerformedInPayerJurisdiction(event.target.checked)} className="mt-0.5 accent-[var(--accent-gold)]" />
                Services are physically performed in the payer jurisdiction (required for the Singapore 17% service WHT baseline).
              </label>
              <label className="flex items-start gap-2 self-end text-xs text-[var(--text-secondary)] sm:col-span-2">
                <input type="checkbox" checked={tradeComplianceAcknowledged} onChange={(event) => setTradeComplianceAcknowledged(event.target.checked)} className="mt-0.5 accent-[var(--accent-gold)]" />
                I reviewed and accept the recorded open regulatory checks and obligations.
              </label>

              <div className="flex flex-col gap-2 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between xl:col-span-4">
                <p role="status" className="text-[11px] text-[var(--text-muted)]">
                  {invoiceMissingHint ?? 'Ready to evaluate regulatory rules and issue invoice.'}
                </p>
                <button
                  type="submit"
                  disabled={!invoiceFormValid}
                  className="min-h-[40px] shrink-0 border border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/20 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  Evaluate &amp; issue invoice
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {state.corporateRegistry.tradeInvoices.length === 0 ? (
                <div className="bv-panel border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-5 text-xs text-[var(--text-muted)]">
                  No trade invoices have been issued yet.
                </div>
              ) : (
                state.corporateRegistry.tradeInvoices.slice().reverse().map((invoice) => {
                  const draft = getSettlementDraft(invoice.id);
                  const settleFxFunc = Number(draft.functional);
                  const settleFxUsd = Number(draft.usd);
                  const canSettle =
                    Number.isFinite(settleFxFunc) &&
                    settleFxFunc > 0 &&
                    Number.isFinite(settleFxUsd) &&
                    settleFxUsd > 0;
                  return (
                    <article
                      key={invoice.id}
                      className="bv-panel flex flex-col justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:flex-row lg:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[var(--accent-champagne)]">{invoice.invoiceNumber}</span>
                          <span className="text-[var(--text-muted)]">{invoice.direction === 'receivable' ? 'Receivable' : 'Payable'}</span>
                          <span className={invoice.regulatoryStatus === 'ALLOW' || invoice.regulatoryStatus === 'ALLOW_WITH_OBLIGATION' ? 'text-[#E8C875]' : 'text-[#A88932]'}>
                            {invoice.regulatoryStatus}
                          </span>
                          <span className="text-[var(--text-muted)]">{invoice.status}</span>
                        </div>
                        <div className="mt-1 text-sm text-[var(--text-primary)]">{invoice.counterpartyName} · {invoice.counterpartyJurisdiction}</div>
                        <div className="mt-1 font-mono text-xs text-[var(--text-secondary)]">
                          Outstanding {formatBN(invoice.outstandingForeignAmount, state.settings.numberFormat, { currencySymbol: invoice.currency + ' ' })}
                          {invoice.withholdingRate !== null ? ' · WHT baseline ' + (invoice.withholdingRate * 100).toFixed(2) + '%' : ''}
                          {' · FX booked ' + invoice.issueFxRateToFunctional + ' ' + invoice.functionalCurrency}
                        </div>
                        {invoice.regulatoryWarnings.length > 0 && (
                          <div className="mt-1 text-[11px] text-[#A88932]">
                            {invoice.regulatoryWarnings.slice(0, 2).join(' · ')}
                          </div>
                        )}
                      </div>
                      {invoice.status !== 'settled' && invoice.status !== 'void' && (
                        <div className="flex flex-wrap items-end gap-2">
                          <label className="text-[11px] text-[var(--text-muted)]">
                            Current FX → functional
                            <input
                              inputMode="decimal"
                              value={draft.functional}
                              onChange={(event) => updateSettlementDraft(invoice.id, { functional: event.target.value })}
                              placeholder="e.g. 1.0"
                              className="mt-1 min-h-[38px] w-28 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </label>
                          <label className="text-[11px] text-[var(--text-muted)]">
                            Current FX → USD
                            <input
                              inputMode="decimal"
                              value={draft.usd}
                              onChange={(event) => updateSettlementDraft(invoice.id, { usd: event.target.value })}
                              placeholder="e.g. 0.74"
                              className="mt-1 min-h-[38px] w-28 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={!canSettle}
                            onClick={() =>
                              onSettleInternationalInvoice({
                                invoiceId: invoice.id,
                                foreignAmount: invoice.outstandingForeignAmount,
                                withholdingAmount:
                                  invoice.withholdingRate === null
                                    ? ZERO
                                    : mulScalar(invoice.outstandingForeignAmount, invoice.withholdingRate),
                                fxRateToFunctional: settleFxFunc,
                                fxRateToUSD: settleFxUsd,
                              })
                            }
                            className="min-h-[38px] border border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/12 px-3 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:bg-[var(--accent-gold)]/20 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                          >
                            Settle full balance
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* DESK 5: PARALLEL OPS */}
      {deskTab === 'parallel' && (
        <ParallelOperationsPanel
          state={state}
          economy={economy}
          onLaunch={onLaunchParallelStream}
          onSetStatus={onSetParallelStreamStatus}
          onBulkSetStatus={onBulkSetParallelStreamStatus}
          onPruneClosed={onPruneClosedParallelStreams}
          onToggleAutonomous={onToggleAutonomousRevenue}
          onScanPortfolio={onScanAutonomousRevenue}
          onNavigate={onNavigate}
          onOpenShop={onOpenCorporateEngineInShop}
        />
      )}
    </div>
  );
}
