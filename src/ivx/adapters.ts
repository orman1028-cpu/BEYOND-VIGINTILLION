import { add, fromNumber, gt, gte, progressRatio, toNumberClamped, ZERO } from '../engine/bigNum';
import { getTxtCareerAnalytics } from '../engine/career';
import { TXT_CAREER_LEVELS } from '../engine/data/career';
import { PROCUREMENT_TIERS, SUPPLY_CHAINS } from '../engine/data/supplyChain';
import { getPersonalFundsBalance } from '../engine/finance/core';
import { getAvailableFounderGifts, getAvailableFounderGiftValue } from '../engine/founderGifts';
import { getSupplyChainPortfolioRatios } from '../engine/supplyChain';
import { getDeviceWorldTimeSnapshot } from '../engine/worldTime';
import type { EconomicSummary, GameState, NavTab, SupplyChainId } from '../engine/types';
import { formatCount, formatMoney } from '../utils/format';
import { getIvxModuleContract } from './sceneRegistry';
import { IVX_MODULE_EXPERIENCES } from './presentation';
import type {
  IvxChainSnapshot,
  IvxEntityRef,
  IvxMetricEvidence,
  IvxStageNode,
  IvxStatusTone,
  IvxVisualSnapshot,
} from './types';

function formatWorldClockLabel(state: GameState): string {
  const snapshot = getDeviceWorldTimeSnapshot(state.worldTime);
  const hh = String(snapshot.hour).padStart(2, '0');
  const mm = String(snapshot.minute).padStart(2, '0');
  return `Day ${snapshot.dayNumber} · ${hh}:${mm}`;
}

function getBottleneckTone(bottleneck: string): IvxStatusTone {
  switch (bottleneck) {
    case 'balanced':
      return 'operational';
    case 'no_retail':
    case 'warehouse_full':
      return 'critical';
    case 'empty_inventory':
    case 'logistics_limited':
    case 'production_limited':
      return 'warning';
    case 'inactive':
    default:
      return 'neutral';
  }
}

export function buildOperationsSnapshot(
  state: GameState,
  economy: EconomicSummary,
  selectedChainId?: SupplyChainId | null,
  selectedStageId?: IvxStageNode['id'] | null
): IvxVisualSnapshot {
  const contract = getIvxModuleContract('operations');
  const f = economy.finance;
  const wf = economy.workforce;
  const portfolioRatios = getSupplyChainPortfolioRatios(economy.supplyChains);

  const prod = Math.max(0, toNumberClamped(f.totalProductionVolumePerSec));
  const dist = Math.max(0, toNumberClamped(f.totalDistributionCapacityPerSec));
  const sales = Math.max(0, toNumberClamped(f.totalSalesVolumePerSec));
  const invValue = Math.max(0, toNumberClamped(f.totalInventoryValue));
  const productionGapChains = SUPPLY_CHAINS.filter((definition) => {
    const chain = economy.supplyChains[definition.id];
    return chain.active && gt(chain.customerDemandPerSec, chain.productionRatePerSec);
  });
  const productionGapNames = productionGapChains.map((definition) =>
    economy.supplyChains[definition.id].def.chainName
  );
  const inventoryBackedSales = productionGapChains.some((definition) => {
    const chain = economy.supplyChains[definition.id];
    return gt(chain.salesVolumePerSec, chain.productionRatePerSec);
  });
  const productionNote = productionGapNames.length > 0
    ? `Production does not cover demand in ${productionGapNames.join(', ')}. ${inventoryBackedSales ? 'Current sales in affected chains are drawing down previously stocked inventory. ' : ''}Coverage is averaged per chain because product units differ.`
    : 'Combined output uses chain-specific units; its total is a portfolio display, not one interchangeable physical unit.';

  const procTier = state.management.procurementTier;
  const procCfg = PROCUREMENT_TIERS[procTier];
  const procDiscountPct = Math.round((1 - procCfg.costMult) * 100);
  const procurementRatio = procTier === 'sovereign' ? 1 : procTier === 'contract' ? 0.67 : 0.34;
  const warehouseFillPct = (portfolioRatios.averageWarehouseFillRatio * 100).toFixed(0);
  const demandFulfilledPct = (portfolioRatios.demandFulfillmentRatio * 100).toFixed(0);

  const stages: IvxStageNode[] = [
    {
      id: 'procurement',
      index: '01',
      title: 'Procurement',
      subtitle: procDiscountPct > 0 ? `${procDiscountPct}% COGS & input discount` : '100% open-market unit cost',
      metric: procCfg.label,
      utilizationRatio: procurementRatio,
      tone: procTier === 'sovereign' ? 'operational' : procTier === 'contract' ? 'info' : 'neutral',
      sourcePath: 'state.management.procurementTier',
      note: `${procCfg.label}: ${procCfg.description} Manage sourcing tier in Procurement Strategy below.`,
    },
    {
      id: 'production',
      index: '02',
      title: 'Production',
      subtitle: 'Output · mixed units/s',
      metric: `${formatCount(f.totalProductionVolumePerSec, state.settings)}/s`,
      utilizationRatio: portfolioRatios.productionCoverageRatio,
      tone: productionGapNames.length > 0 ? 'warning' : prod > 0 ? 'operational' : 'neutral',
      sourcePath: 'economy.finance.totalProductionVolumePerSec',
      note: productionNote,
    },
    {
      id: 'warehouse',
      index: '03',
      title: 'Warehouse',
      subtitle: `Inventory value · ${warehouseFillPct}% full`,
      metric: formatMoney(f.totalInventoryValue, state.settings),
      utilizationRatio: portfolioRatios.averageWarehouseFillRatio,
      tone: invValue > 0 ? 'info' : 'neutral',
      sourcePath: 'economy.finance.totalInventoryValue',
      note: 'Valued at simulated unit production/procurement cost across all active storage tiers.',
    },
    {
      id: 'logistics',
      index: '04',
      title: 'Logistics',
      subtitle: 'Dispatch capacity · mixed units/s',
      metric: `${formatCount(f.totalDistributionCapacityPerSec, state.settings)}/s`,
      utilizationRatio: portfolioRatios.dispatchCoverageRatio,
      tone: portfolioRatios.demandDrivenChainCount > 0 && portfolioRatios.dispatchCoverageRatio < 0.999
        ? 'warning'
        : dist > 0 ? 'operational' : 'neutral',
      sourcePath: 'economy.finance.totalDistributionCapacityPerSec',
      note: `Average dispatch capacity covers ${(portfolioRatios.dispatchCoverageRatio * 100).toFixed(1)}% of demand across active demand-bearing chains. Chain units are not interchangeable; individual truck, rail, or GPS telemetry is not modeled.`,
    },
    {
      id: 'retail',
      index: '05',
      title: 'Retail Sales',
      subtitle: `Units sold · ${demandFulfilledPct}% of demand`,
      metric: `${formatCount(f.totalSalesVolumePerSec, state.settings)}/s`,
      utilizationRatio: portfolioRatios.demandFulfillmentRatio,
      tone: portfolioRatios.demandDrivenChainCount > 0 && portfolioRatios.demandFulfillmentRatio < 0.999
        ? 'warning'
        : sales > 0 ? 'operational' : 'neutral',
      sourcePath: 'economy.finance.totalSalesVolumePerSec',
      note: `Average realized sales against demand: ${(portfolioRatios.demandFulfillmentRatio * 100).toFixed(1)}% per demand-bearing chain. Sales and demand use each chain's own product unit.`,
    },
    {
      id: 'revenue',
      index: '06',
      title: 'Gross Revenue',
      subtitle: `${f.grossMarginPct.toFixed(1)}% gross margin`,
      metric: `${formatMoney(economy.revenuePerSec, state.settings)}/s`,
      utilizationRatio: f.grossMarginPct > 0 ? Math.min(1, f.grossMarginPct / 100) : 0.04,
      tone: f.isOperatingLoss ? 'critical' : gt(economy.revenuePerSec, ZERO) ? 'operational' : 'neutral',
      sourcePath: 'economy.revenuePerSec',
      note: `Operating margin is ${f.operatingMarginPct.toFixed(1)}% after payroll, logistics, marketing, and corporate overhead.`,
    },
  ];

  const chains: IvxChainSnapshot[] = SUPPLY_CHAINS.map((def) => {
    const sc = economy.supplyChains[def.id];
    const tone = getBottleneckTone(sc.bottleneck);
    const clearUnitsNum = Math.floor(toNumberClamped(sc.liquidatableUnits));
    const canOrder =
      sc.active && sc.hasRetail && sc.procurementOrderUnits > 0 && gte(state.cash, sc.procurementBatchCost);
    const canExpandStorage = sc.active && gte(state.cash, sc.nextStorageUpgradeCost);
    const canLiquidate = sc.active && gt(sc.liquidatableUnits, ZERO);

    const evidence: IvxMetricEvidence[] = [
      {
        id: `${def.id}-prod`,
        label: 'Production Rate',
        value: `${formatCount(sc.productionRatePerSec, state.settings)} ${def.unitLabel}/s`,
        tone: gt(sc.productionRatePerSec, ZERO) ? 'operational' : 'neutral',
        provenance: 'aggregate-simulation',
        confidence: 'exact',
        sourcePath: `economy.supplyChains.${def.id}.productionRatePerSec`,
      },
      {
        id: `${def.id}-demand`,
        label: 'Demand / Sales',
        value: `${formatCount(sc.customerDemandPerSec, state.settings)} / ${formatCount(sc.salesVolumePerSec, state.settings)} ${def.unitLabel}/s`,
        tone: sc.bottleneck === 'balanced' ? 'operational' : tone,
        provenance: 'aggregate-simulation',
        confidence: 'exact',
        sourcePath: `economy.supplyChains.${def.id}.customerDemandPerSec`,
        note: 'Demand and realized sales are compared within this chain’s own product unit.',
      },
      {
        id: `${def.id}-wh`,
        label: 'Warehouse Stock',
        value: `${formatCount(sc.warehouseInventory, state.settings)} / ${formatCount(sc.warehouseCapacity, state.settings)}`,
        tone: sc.bottleneck === 'warehouse_full' ? 'critical' : 'info',
        provenance: 'aggregate-simulation',
        confidence: 'exact',
        sourcePath: `economy.supplyChains.${def.id}.warehouseInventory`,
      },
      {
        id: `${def.id}-logistics`,
        label: 'Logistics Flow',
        value: `${formatCount(sc.transportRatePerSec, state.settings)} / ${formatCount(sc.distributionCapacityPerSec, state.settings)}/s`,
        tone: sc.bottleneck === 'logistics_limited' ? 'warning' : 'neutral',
        provenance: 'aggregate-simulation',
        confidence: 'exact',
        sourcePath: `economy.supplyChains.${def.id}.transportRatePerSec`,
      },
      {
        id: `${def.id}-net`,
        label: 'Net Chain Profit / s',
        value: formatMoney(sc.netProfitPerSec, state.settings),
        tone: sc.netProfitPerSec.m < 0 ? 'critical' : gt(sc.netProfitPerSec, ZERO) ? 'operational' : 'neutral',
        provenance: 'derived-summary',
        confidence: 'derived',
        sourcePath: `economy.supplyChains.${def.id}.netProfitPerSec`,
        note: `Gross margin ${sc.grossMarginPct.toFixed(1)}% · stock health ${Math.round(sc.stockAvailabilityPct)}%.`,
      },
    ];

    return {
      id: def.id,
      name: sc.def.chainName,
      productName: sc.def.productName,
      unitLabel: def.unitLabel,
      active: sc.active,
      bottleneck: sc.bottleneck,
      bottleneckLabel: sc.bottleneckLabel,
      tone,
      stockAvailabilityPct: sc.stockAvailabilityPct,
      warehouseRatio: progressRatio(sc.warehouseInventory, sc.warehouseCapacity),
      retailRatio: Math.max(0, Math.min(1, sc.stockAvailabilityPct / 100)),
      storageTier: sc.storageTier,
      recommendedSectorId: sc.recommendedSectorId ?? null,
      productionRate: `${formatCount(sc.productionRatePerSec, state.settings)} ${def.unitLabel}/s`,
      warehouseStock: `${formatCount(sc.warehouseInventory, state.settings)} / ${formatCount(sc.warehouseCapacity, state.settings)}`,
      transportRate: `${formatCount(sc.transportRatePerSec, state.settings)} / ${formatCount(sc.distributionCapacityPerSec, state.settings)}/s`,
      retailStock: `${formatCount(sc.retailInventory, state.settings)} / ${formatCount(sc.retailCapacity, state.settings)}`,
      revenuePerSec: formatMoney(sc.revenuePerSec, state.settings),
      netProfitPerSec: formatMoney(sc.netProfitPerSec, state.settings),
      grossMarginPct: sc.grossMarginPct,
      canOrder,
      canExpandStorage,
      canLiquidate,
      procurementLabel:
        sc.procurementOrderUnits > 0
          ? `Procure ${sc.procurementOrderUnits} · ${formatMoney(sc.procurementBatchCost, state.settings)}`
          : 'Warehouse Full',
      storageUpgradeLabel: `Storage +${sc.storageUpgradeGainUnits} · ${formatMoney(sc.nextStorageUpgradeCost, state.settings)}`,
      liquidateLabel: canLiquidate
        ? `Clear ${clearUnitsNum.toLocaleString('en-US')}${gt(sc.liquidateRefundCash, ZERO) ? ` · Recover ${formatMoney(sc.liquidateRefundCash, state.settings)}` : ''}`
        : null,
      evidence,
    };
  });

  const activeCount = chains.filter((c) => c.active).length;
  const criticalCount = chains.filter((c) => c.active && c.tone === 'critical').length;
  const warningCount = chains.filter((c) => c.active && c.tone === 'warning').length;

  const overallTone: IvxStatusTone = f.isOperatingLoss || criticalCount > 0
    ? 'critical'
    : warningCount > 0
      ? 'warning'
      : activeCount > 0
        ? 'operational'
        : 'neutral';

  const metrics: IvxMetricEvidence[] = [
    {
      id: 'ops-inventory',
      label: 'Inventory Value',
      value: formatMoney(f.totalInventoryValue, state.settings),
      tone: invValue > 0 ? 'info' : 'neutral',
      provenance: 'derived-summary',
      confidence: 'exact',
      sourcePath: 'economy.finance.totalInventoryValue',
      note: `Sales velocity ${formatCount(f.totalSalesVolumePerSec, state.settings)}/s`,
    },
    {
      id: 'ops-prod-dist',
      label: 'Production / Dist Cap',
      value: `${formatCount(f.totalProductionVolumePerSec, state.settings)} / ${formatCount(f.totalDistributionCapacityPerSec, state.settings)}`,
      unit: '/s',
      tone: productionGapNames.length > 0 ? 'warning' : prod > 0 ? 'operational' : 'neutral',
      provenance: 'aggregate-simulation',
      confidence: 'exact',
      sourcePath: 'economy.finance.totalProductionVolumePerSec',
      note: 'Production and dispatch totals combine chain-specific units for display only; compare demand coverage within each chain.',
    },
    {
      id: 'ops-margins',
      label: 'Gross / Op Margin',
      value: `${f.grossMarginPct.toFixed(1)}% / ${f.operatingMarginPct.toFixed(1)}%`,
      tone: f.operatingMarginPct < 0 ? 'critical' : f.operatingMarginPct > 0 ? 'operational' : 'neutral',
      provenance: 'derived-summary',
      confidence: 'derived',
      sourcePath: 'economy.finance.operatingMarginPct',
    },
    {
      id: 'ops-workforce',
      label: 'Workforce Coverage',
      value: `${wf.coveragePct.toFixed(1)}%`,
      tone: wf.coveragePct < 80 && gt(wf.requiredEmployees, ZERO) ? 'warning' : f.employeeCount > 0 ? 'operational' : 'neutral',
      provenance: 'aggregate-simulation',
      confidence: 'exact',
      sourcePath: 'economy.workforce.coveragePct',
      note: `${f.employeeCount.toLocaleString('en-US')} employed`,
    },
  ];

  let selectedEntity: IvxEntityRef | null = null;
  if (selectedChainId) {
    const ch = chains.find((c) => c.id === selectedChainId);
    if (ch) {
      selectedEntity = {
        kind: 'chain',
        id: ch.id,
        label: ch.name,
        subtitle: `${ch.productName} · ${ch.bottleneckLabel}`,
        tone: ch.tone,
        chainId: ch.id,
        sectorId: ch.recommendedSectorId ?? undefined,
      };
    }
  } else if (selectedStageId) {
    const st = stages.find((s) => s.id === selectedStageId);
    if (st) {
      selectedEntity = {
        kind: 'stage',
        id: st.id,
        label: `Stage ${st.index}: ${st.title}`,
        subtitle: st.subtitle,
        tone: st.tone,
      };
    }
  }

  return {
    moduleId: 'operations',
    title: contract.title,
    worldTimeLabel: formatWorldClockLabel(state),
    overallTone,
    summaryText: `${activeCount} of ${chains.length} chains active · ${criticalCount} critical · ${warningCount} constrained`,
    selectedEntity,
    metrics,
    missingData: [...contract.dataGaps],
    limitations: [
      'Flow visuals scale proportionally to current aggregate throughput rates.',
      'Representative terminal imagery provides spatial context without implying live satellite tracking.',
    ],
    stages,
    chains,
    dataHonestyNotice:
      'Aggregate simulation view · Values come directly from the deterministic economy ledger. Individual container IDs, GPS coordinates, and carrier ETAs are intentionally omitted.',
  };
}

function buildDomainModuleMetrics(
  moduleId: NavTab,
  state: GameState,
  economy: EconomicSummary
): {
  metrics: IvxMetricEvidence[];
  overallTone: IvxStatusTone;
  dataHonestyNotice: string;
} {
  const f = economy.finance;
  const wf = economy.workforce;
  const personalFunds = getPersonalFundsBalance(state.personalFinance);
  const defaultCorporateTone: IvxStatusTone = f.isOperatingLoss
    ? 'critical'
    : gt(economy.netIncomePerSec, ZERO)
      ? 'operational'
      : 'neutral';

  const personalNotice =
    'Personal finance & career simulation telemetry. Personal Savings remain strictly separated from Corporate Treasury cash.';
  const corporateNotice =
    'Shared company-level economic context from the deterministic simulation engine. Treasury, operating income, and business assets are not Personal Savings.';

  if (moduleId === 'career') {
    const careerAnalytics = getTxtCareerAnalytics(state);
    const activeRole = state.career
      ? TXT_CAREER_LEVELS.find((l) => l.id === state.career?.positionId)?.title ?? 'Employee'
      : 'Independent';
    const shiftActive = careerAnalytics.shiftProgress.active;
    return {
      overallTone: shiftActive ? 'operational' : 'info',
      dataHonestyNotice: personalNotice,
      metrics: [
        {
          id: 'career-savings',
          label: 'Personal Savings',
          value: formatMoney(personalFunds, state.settings),
          tone: gt(personalFunds, ZERO) ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'personalFinance.postedBalance',
          note: 'Authoritative personal balance funded by career payroll, freelance settlements, and gift redemptions.',
        },
        {
          id: 'career-role',
          label: 'TWENTY 8 Position',
          value: activeRole,
          tone: 'info',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'state.career.positionId',
          note: shiftActive
            ? 'Active shift underway on the Operations Floor.'
            : 'Clock in on the Operations Floor to earn regular shift income.',
        },
        {
          id: 'career-shifts',
          label: 'Shifts & Reliability',
          value: `${careerAnalytics.career.completedShifts} shifts · ${Math.round(careerAnalytics.attendance.attendanceRatePct)}%`,
          tone: careerAnalytics.attendance.attendanceRatePct >= 80 ? 'operational' : 'warning',
          provenance: 'derived-summary',
          confidence: 'exact',
          sourcePath: 'career.attendance.attendanceRatePct',
          note: `Current base shift reward: ${formatMoney(careerAnalytics.rewards.baseShift, state.settings)} per shift.`,
        },
      ],
    };
  }

  if (moduleId === 'banking') {
    const accounts = state.banking?.accounts ?? [];
    const activeAccounts = accounts.filter((a) => a.status === 'ACTIVE').length;
    const txCount = state.personalFinance.transactions.length;
    return {
      overallTone: activeAccounts > 0 ? 'operational' : 'info',
      dataHonestyNotice: personalNotice,
      metrics: [
        {
          id: 'banking-funds',
          label: 'Total Personal Funds',
          value: formatMoney(personalFunds, state.settings),
          tone: gt(personalFunds, ZERO) ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'personalFinance.postedBalance',
          note: 'Authoritative personal deposit ledger across all commercial bank accounts.',
        },
        {
          id: 'banking-accounts',
          label: 'Active Bank Accounts',
          value: `${activeAccounts} / ${accounts.length} active`,
          tone: activeAccounts > 0 ? 'info' : 'warning',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'state.banking.accounts',
          note: state.banking?.primaryReceivingAccountId
            ? 'Primary salary and payout receiving account assigned.'
            : 'Assign a primary receiving account for automatic settlements.',
        },
        {
          id: 'banking-ledger',
          label: 'Posted Journal Entries',
          value: `${txCount.toLocaleString('en-US')} entries`,
          tone: 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'personalFinance.transactions',
          note: 'Every deposit, transfer, and purchase writes an immutable double-entry record.',
        },
      ],
    };
  }

  if (moduleId === 'freelance') {
    const fm = state.freelanceMarket;
    const activeContracts =
      fm?.contracts.filter((c) => c.status === 'active' || c.status === 'paused').length ?? 0;
    return {
      overallTone: activeContracts > 0 ? 'operational' : 'info',
      dataHonestyNotice: personalNotice,
      metrics: [
        {
          id: 'freelance-savings',
          label: 'Personal Savings',
          value: formatMoney(personalFunds, state.settings),
          tone: gt(personalFunds, ZERO) ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'personalFinance.postedBalance',
          note: 'Settled contract payouts transfer directly into Personal Savings.',
        },
        {
          id: 'freelance-escrow',
          label: 'Escrow & Active Contracts',
          value: `${fm ? formatMoney(fm.escrowBalance, state.settings) : '$0'} · ${activeContracts} open`,
          tone: activeContracts > 0 ? 'info' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'freelanceMarket.escrowBalance',
          note: 'Client escrow funds are locked until project deliverables pass review.',
        },
        {
          id: 'freelance-rep',
          label: 'Studio Reputation & Output',
          value: `${Math.round(fm?.reputation ?? 0)} rep · ${fm?.totalProjectsCompleted ?? 0} done`,
          tone: (fm?.reputation ?? 0) >= 50 ? 'operational' : 'neutral',
          provenance: 'derived-summary',
          confidence: 'exact',
          sourcePath: 'freelanceMarket.reputation',
        },
      ],
    };
  }

  if (moduleId === 'creator-economy') {
    const ce = state.creatorEconomy;
    const accountList = ce ? Object.values(ce.accounts) : [];
    const createdCount = accountList.filter((a) => a.created).length;
    const totalFollowers = accountList.reduce((sum, a) => sum + (a.followers ?? 0), 0);
    const pendingUsd = accountList.reduce((sum, a) => sum + (a.pendingPayoutUsd ?? 0), 0);
    return {
      overallTone: createdCount > 0 ? 'operational' : 'info',
      dataHonestyNotice: personalNotice,
      metrics: [
        {
          id: 'creator-accounts',
          label: 'Active Platform Channels',
          value: `${createdCount} / 5 active`,
          tone: createdCount > 0 ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'creatorEconomy.accounts',
        },
        {
          id: 'creator-audience',
          label: 'Combined Audience Reach',
          value: totalFollowers.toLocaleString('en-US'),
          tone: totalFollowers > 0 ? 'info' : 'neutral',
          provenance: 'derived-summary',
          confidence: 'exact',
          sourcePath: 'creatorEconomy.followers',
        },
        {
          id: 'creator-payouts',
          label: 'Pending / Lifetime Payouts',
          value: `$${Math.round(pendingUsd).toLocaleString('en-US')} / $${Math.round(ce?.totalPaidOutUsd ?? 0).toLocaleString('en-US')}`,
          tone: pendingUsd > 0 ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'creatorEconomy.totalPaidOutUsd',
          note: 'Creator withdrawals settle directly into Personal Savings.',
        },
      ],
    };
  }

  if (moduleId === 'gifts' || moduleId === 'inbox') {
    const availableGifts = getAvailableFounderGifts(state.founderGifts);
    const availableValue = getAvailableFounderGiftValue(state.founderGifts);
    const unreadInbox = state.executiveInbox?.messages.filter((m) => !m.read && !m.archived).length ?? 0;
    const totalInbox = state.executiveInbox?.messages.filter((m) => !m.archived).length ?? 0;
    return {
      overallTone: availableGifts.length > 0 || unreadInbox > 0 ? 'warning' : 'operational',
      dataHonestyNotice: personalNotice,
      metrics: [
        {
          id: 'vault-gifts',
          label: 'Unredeemed Vault Gifts',
          value: `${availableGifts.length} waiting (${formatMoney(fromNumber(availableValue), state.settings)})`,
          tone: availableGifts.length > 0 ? 'warning' : 'operational',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'founderGifts.items',
          note: 'Founder gifts convert to Personal Savings upon redemption.',
        },
        {
          id: 'inbox-unread',
          label: 'Executive Dispatches',
          value: `${unreadInbox} unread · ${totalInbox} active`,
          tone: unreadInbox > 0 ? 'info' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'executiveInbox.messages',
        },
        {
          id: 'vault-personal-funds',
          label: 'Personal Savings Balance',
          value: formatMoney(personalFunds, state.settings),
          tone: gt(personalFunds, ZERO) ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'personalFinance.postedBalance',
        },
      ],
    };
  }

  if (moduleId === 'corporate') {
    const totalHoldings = Object.values(state.corporate.investments).reduce((acc, v) => add(acc, v), ZERO);
    const totalDebt = Object.values(state.corporate.debt).reduce((acc, v) => add(acc, v), ZERO);
    return {
      overallTone: defaultCorporateTone,
      dataHonestyNotice: corporateNotice,
      metrics: [
        {
          id: 'corp-treasury-cash',
          label: 'Corporate Treasury Cash',
          value: formatMoney(economy.cash, state.settings),
          tone: gt(economy.cash, ZERO) ? 'operational' : 'info',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'economy.cash',
          note: 'Liquid operating cash held on the corporate balance sheet.',
        },
        {
          id: 'corp-portfolio-debt',
          label: 'Holdings / Total Debt',
          value: `${formatMoney(totalHoldings, state.settings)} / ${formatMoney(totalDebt, state.settings)}`,
          tone: gt(totalDebt, ZERO) ? 'warning' : gt(totalHoldings, ZERO) ? 'operational' : 'neutral',
          provenance: 'derived-summary',
          confidence: 'exact',
          sourcePath: 'corporate.investments',
          note: `DRIP compounding is ${state.corporate.dividendReinvest ? 'enabled' : 'paused'}.`,
        },
        {
          id: 'corp-operating-margin',
          label: 'Net Flow / Op Margin',
          value: `${formatMoney(economy.netIncomePerSec, state.settings)}/s · ${f.operatingMarginPct.toFixed(1)}%`,
          tone: f.isOperatingLoss ? 'critical' : gt(economy.netIncomePerSec, ZERO) ? 'operational' : 'neutral',
          provenance: 'derived-summary',
          confidence: 'derived',
          sourcePath: 'economy.finance.operatingMarginPct',
        },
      ],
    };
  }

  if (moduleId === 'workforce') {
    const openReqs = state.workforceManagement?.requisitions.filter((r) => r.status === 'open').length ?? 0;
    const pendingLeaves = state.workforceManagement?.leaveRequests.filter((l) => l.status === 'pending').length ?? 0;
    return {
      overallTone: wf.coveragePct < 80 && gt(wf.requiredEmployees, ZERO) ? 'warning' : f.employeeCount > 0 ? 'operational' : 'neutral',
      dataHonestyNotice: corporateNotice,
      metrics: [
        {
          id: 'wf-headcount',
          label: 'Employed / Required Staff',
          value: `${f.employeeCount.toLocaleString('en-US')} employed (${wf.coveragePct.toFixed(1)}%)`,
          tone: wf.coveragePct < 80 && gt(wf.requiredEmployees, ZERO) ? 'warning' : 'operational',
          provenance: 'aggregate-simulation',
          confidence: 'exact',
          sourcePath: 'economy.workforce.coveragePct',
        },
        {
          id: 'wf-payroll',
          label: 'Payroll Expense / sec',
          value: `${formatMoney(f.totalPayrollPerSec, state.settings)}/s`,
          tone: gt(f.totalPayrollPerSec, ZERO) ? 'info' : 'neutral',
          provenance: 'derived-summary',
          confidence: 'exact',
          sourcePath: 'economy.finance.totalPayrollPerSec',
        },
        {
          id: 'wf-queue',
          label: 'Open Requisitions & Leave',
          value: `${openReqs} open reqs · ${pendingLeaves} pending leave`,
          tone: openReqs > 0 || pendingLeaves > 0 ? 'warning' : 'operational',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'workforceManagement.requisitions',
        },
      ],
    };
  }

  if (moduleId === 'research') {
    const labCount =
      state.research.facilities.basicLab +
      state.research.facilities.advancedLab +
      state.research.facilities.quantumLab;
    return {
      overallTone: state.research.activeResearch ? 'operational' : labCount > 0 ? 'info' : 'neutral',
      dataHonestyNotice: corporateNotice,
      metrics: [
        {
          id: 'rd-points',
          label: 'Research Points (RP)',
          value: formatCount(state.research.points, state.settings),
          tone: gt(state.research.points, ZERO) ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'research.points',
        },
        {
          id: 'rd-completed',
          label: 'Completed Technologies',
          value: `${state.research.completedResearch.length} unlocked · ${labCount} labs`,
          tone: state.research.completedResearch.length > 0 ? 'operational' : 'info',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'research.completedResearch',
        },
        {
          id: 'rd-active',
          label: 'Active Project Status',
          value: state.research.activeResearch ? state.research.activeResearch.nodeId : 'Idle',
          tone: state.research.activeResearch ? 'operational' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'research.activeResearch',
        },
      ],
    };
  }

  if (moduleId === 'markets') {
    const cm = state.capitalMarkets;
    return {
      overallTone: cm.marketConfidencePct >= 60 ? 'operational' : cm.marketConfidencePct < 40 ? 'critical' : 'warning',
      dataHonestyNotice: corporateNotice,
      metrics: [
        {
          id: 'mkt-confidence',
          label: 'Market Confidence & Rate',
          value: `${cm.marketConfidencePct.toFixed(1)}% · ${cm.benchmarkRatePct.toFixed(2)}% rate`,
          tone: cm.marketConfidencePct >= 60 ? 'operational' : 'warning',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'capitalMarkets.marketConfidencePct',
        },
        {
          id: 'mkt-positions',
          label: 'Listed & Held Positions',
          value: `${cm.listings.length} listed · ${cm.positions.length} held`,
          tone: cm.positions.length > 0 ? 'info' : 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'capitalMarkets.positions',
        },
        {
          id: 'mkt-volume',
          label: 'Executed Exchange Trades',
          value: `${cm.totalTradesExecuted.toLocaleString('en-US')} trades`,
          tone: 'neutral',
          provenance: 'engine-state',
          confidence: 'exact',
          sourcePath: 'capitalMarkets.totalTradesExecuted',
        },
      ],
    };
  }

  return {
    overallTone: defaultCorporateTone,
    dataHonestyNotice: corporateNotice,
    metrics: [
      {
        id: `${moduleId}-cash`,
        label: 'Company Treasury Cash',
        value: formatMoney(economy.cash, state.settings),
        tone: 'info',
        provenance: 'engine-state',
        confidence: 'exact',
        sourcePath: 'economy.cash',
        note: 'Consolidated player-company treasury. This is not Personal Savings.',
      },
      {
        id: `${moduleId}-net`,
        label: 'Operating Net Income / sec',
        value: `${formatMoney(economy.netIncomePerSec, state.settings)}/s`,
        tone: economy.netIncomePerSec.m < 0 ? 'critical' : gt(economy.netIncomePerSec, ZERO) ? 'operational' : 'neutral',
        provenance: 'derived-summary',
        confidence: 'exact',
        sourcePath: 'economy.netIncomePerSec',
        note: 'Consolidated operating result across player-owned companies.',
      },
      {
        id: `${moduleId}-assets`,
        label: 'Player-Owned Business Assets',
        value: formatMoney(economy.totalAssets, state.settings),
        tone: 'neutral',
        provenance: 'derived-summary',
        confidence: 'exact',
        sourcePath: 'economy.totalAssets',
        note: `Combined enterprise valuation (${Object.values(state.businesses).filter((b) => b.owned > 0).length} active company types).`,
      },
    ],
  };
}

export function buildModuleSnapshot(
  moduleId: NavTab,
  state: GameState,
  economy: EconomicSummary
): IvxVisualSnapshot {
  if (moduleId === 'operations') {
    return buildOperationsSnapshot(state, economy);
  }

  const contract = getIvxModuleContract(moduleId);
  const experience = IVX_MODULE_EXPERIENCES[moduleId];
  const domain = buildDomainModuleMetrics(moduleId, state, economy);

  return {
    moduleId,
    title: contract.title,
    worldTimeLabel: formatWorldClockLabel(state),
    overallTone: domain.overallTone,
    summaryText: experience.description,
    selectedEntity: null,
    metrics: domain.metrics,
    missingData: [...contract.dataGaps],
    limitations: [
      `Contract level: ${contract.defaultLevel} (fallback: ${contract.fallbackVisual}).`,
    ],
    dataHonestyNotice: domain.dataHonestyNotice,
  };
}
