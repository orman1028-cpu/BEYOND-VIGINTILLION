import { add, gt, mulScalar, sub, subFloorZero, ZERO, type BigNum } from './bigNum';
import { accrueUnpaidDebtInterest, advanceInvestmentCompounding } from './corporate';
import { advanceEssentialServicesState } from './essentialServices';
import { advanceResearch } from './research';
import { UPGRADES } from './data/upgrades';
import { computeEconomy } from './economy';
import { advanceWorldTime } from './worldTime';
import { advanceCreatorEconomy } from './creatorEconomy';
import { advanceCapitalMarkets, settleCapitalMarketDividends } from './capitalMarkets';
import { advanceMarketMicrostructure } from './marketMicrostructure';
import { BASE_BENCHMARK_INTEREST_RATE_PCT } from './businessReality';
import { evaluateRequirements } from './requirements';
import { SUPPLY_CHAINS } from './data/supplyChain';
import { simulateSupplyChainsWithMetrics } from './supplyChain';
import { postSimpleJournal } from './regulatory/accounting';
import { advanceOrganizationSimulation, createInitialOrganizationState } from './organization';
import { advanceParallelOperations, reconcileAutonomousCorporateRevenue } from './parallelOperations';
import { advanceWorkforceDailyTick } from './workforceEnterprise';
import type { EconomicSummary, GameState, OfflineReport } from './types';

export const MIN_OFFLINE_SECONDS = 15;

/**
 * Deterministic Stepped Offline Progression Engine (Phase 2.1):
 * - Guards against clock rollback using `highestTimestampSeen`.
 * - Clamps elapsed offline duration to configured `maxOfflineHours`.
 * - Simulates real supply chain flows (`Manufacturing -> Warehouse -> Logistics -> Retail -> Sales`)
 *   step-by-step (exact 1s steps up to 1h for 1:1 parity with online ticks).
 * - Applies signed net operating profit/loss honestly (liquid cash floored at $0, no debt yet).
 * - Never awards double offline income (advancing timestamp + inventory happens atomically on claim).
 */
export function calculateOfflineProgress(
  state: GameState,
  nowTimestamp: number = Date.now()
): OfflineReport | null {
  if (!state.lastSavedTimestamp || state.lastSavedTimestamp <= 0) {
    return null;
  }

  // Detect backward clock tampering
  if (nowTimestamp < state.highestTimestampSeen - 5000 || nowTimestamp < state.lastSavedTimestamp) {
    return {
      durationSeconds: 0,
      capped: false,
      clockRollbackDetected: true,
      revenueEarned: ZERO,
      expensesPaid: ZERO,
      netIncomeEarned: ZERO,
      profitEarned: ZERO,
      autoClickEarned: ZERO,
      grossPositiveEarned: ZERO,
      totalEarned: ZERO,
      isLoss: false,
      unitsProduced: ZERO,
      unitsSold: ZERO,
      unitsProcured: ZERO,
      procurementCashSpent: ZERO,
      reinvestedDividends: ZERO,
      nextSupplyChain: state.supplyChain,
      nextCorporate: state.corporate,
      nextWorldTime: state.worldTime,
      nextResearch: state.research,
      newlyAffordableUpgrades: [],
      topBusinesses: [],
    };
  }

  const rawSeconds = Math.floor((nowTimestamp - state.lastSavedTimestamp) / 1000);
  if (rawSeconds < MIN_OFFLINE_SECONDS) {
    return null;
  }

  const maxSeconds = Math.max(3600, Math.min(72 * 3600, state.settings.maxOfflineHours * 3600));
  const capped = rawSeconds > maxSeconds;
  const durationSeconds = Math.min(rawSeconds, maxSeconds);
  const report = simulateDurationReport(state, durationSeconds, nowTimestamp, {
    periodKeyPrefix: 'offline',
    returnOnNoMovement: true,
    referenceTimestamp: state.lastSavedTimestamp,
  });
  return report ? { ...report, capped } : null;
}

export interface SimulateDurationOptions {
  periodKeyPrefix?: string;
  returnOnNoMovement?: boolean;
  /** Reference stamp for procurement/period keys (defaults to state.lastSavedTimestamp or nowTimestamp). */
  referenceTimestamp?: number;
}

export function simulateDurationReport(
  state: GameState,
  durationSeconds: number,
  nowTimestamp: number = Date.now(),
  options?: SimulateDurationOptions
): OfflineReport | null {
  const safeDuration = Math.max(0, Math.floor(durationSeconds));
  if (safeDuration <= 0) return null;
  const capped = false;
  const summary = computeEconomy(state);
  const periodPrefix = options?.periodKeyPrefix ?? 'offline';
  const refStamp = options?.referenceTimestamp ?? (state.lastSavedTimestamp > 0 ? state.lastSavedTimestamp : Math.floor(nowTimestamp));

  // Advance the existing physical chain together with service capacities and the public budget.
  // Recompute the service/economy snapshot after each deterministic step so a depleted treasury,
  // deteriorating facilities or changing population cannot keep receiving stale full funding.
  let simCash = state.cash;
  let simManagement = state.management;
  let simCorporate = state.corporate;
  let simEssentialServices = state.essentialServices;
  let simResearch = state.research;
  let simOrganization = state.organization ?? createInitialOrganizationState();
  let simWorkforce = state.workforce;
  let simWorkforceManagement = state.workforceManagement;
  let simWorldTime = state.worldTime;
  let simCreatorEconomy = state.creatorEconomy;
  let simCapitalMarkets = state.capitalMarkets;
  let simCorporateRegistry = state.corporateRegistry;
  let simParallelOperations = state.parallelOperations;
  let simLifetimeNetProfit = state.lifetimeNetProfit;
  let marketDividendEarned = ZERO;
  let marketProfitEarned = ZERO;
  let parallelGrossEarned = ZERO;
  let parallelNetEarned = ZERO;
  let reinvestedDividends = ZERO;
  let unpaidInterestTotal = ZERO;
  let nonScRevenueTotal = ZERO;
  let nonScExpenseTotal = ZERO;
  let nonScAccrualExpenseTotal = ZERO;
  let payrollExpenseTotal = ZERO;
  let autoClickEarned = ZERO;
  let currentStepSummary = summary;
  const businessNetById: Record<string, BigNum> = {};

  const getStepFlowBreakdown = (stepSummary: EconomicSummary, dividendReinvest: boolean) => {
    const stepScRevenue = Object.values(stepSummary.supplyChains).reduce(
      (acc, item) => add(acc, item.revenuePerSec),
      ZERO
    );
    const stepScExpenses = Object.values(stepSummary.supplyChains).reduce(
      (acc, item) => add(acc, add(item.cogsPerSec, item.distributionCostPerSec)),
      ZERO
    );
    const parallelRevPerSec = stepSummary.finance.parallelRevenuePerSec ?? ZERO;
    const parallelExpPerSec = stepSummary.finance.parallelExpensesPerSec ?? ZERO;
    const nonScRevenuePerSec = subFloorZero(
      stepSummary.finance.totalRevenuePerSec,
      add(
        add(
          stepScRevenue,
          dividendReinvest ? stepSummary.finance.investmentIncomePerSec : ZERO
        ),
        parallelRevPerSec
      )
    );
    const nonScAccrualExpensesIncludingPayroll = subFloorZero(
      stepSummary.finance.totalExpensesPerSec,
      add(stepScExpenses, parallelExpPerSec)
    );
    const payrollExpensePerSec = stepSummary.finance.totalPayrollPerSec;
    const nonScAccrualExpensesPerSec = subFloorZero(nonScAccrualExpensesIncludingPayroll, payrollExpensePerSec);
    // Payroll is cash-paid; depreciation on the remaining operating pool is accrual-only.
    const nonScCashOperatingExpensesPerSec = subFloorZero(
      nonScAccrualExpensesPerSec,
      stepSummary.essentialServices.privateDepreciationCostPerSec
    );
    const nonScExpensesPerSec = add(nonScCashOperatingExpensesPerSec, payrollExpensePerSec);
    const autoPerSec = stepSummary.autoClickIncomePerSec;
    return {
      nonScRevenuePerSec,
      nonScAccrualExpensesPerSec,
      nonScExpensesPerSec,
      payrollExpensePerSec,
      autoPerSec,
    };
  };

  const scResult = simulateSupplyChainsWithMetrics(
    state.supplyChain,
    summary.supplyChains,
    safeDuration,
    (stepDt, stepRes) => {
      // metricsProvider computed this snapshot from the pre-step state, matching advanceTick ordering.
      const stepState: GameState = {
        ...state,
        cash: simCash,
        management: simManagement,
        corporate: simCorporate,
        essentialServices: simEssentialServices,
        research: simResearch,
        workforce: simWorkforce,
        workforceManagement: simWorkforceManagement,
        organization: simOrganization,
        worldTime: simWorldTime,
        creatorEconomy: simCreatorEconomy,
        supplyChain: stepRes.nextSupplyChain,
        corporateRegistry: simCorporateRegistry,
        capitalMarkets: simCapitalMarkets,
        lifetimeNetProfit: simLifetimeNetProfit,
      };
      const stepSummary = currentStepSummary;
      for (const [bId, bMetrics] of Object.entries(stepSummary.businesses)) {
        if (bMetrics.state.owned > 0) {
          businessNetById[bId] = add(
            businessNetById[bId] ?? ZERO,
            mulScalar(bMetrics.netIncomePerSec, stepDt)
          );
        }
      }

      const marketStep = advanceCapitalMarkets(simCapitalMarkets, stepDt, stepSummary, simWorldTime.elapsedSeconds);
      const microstructureStep = advanceMarketMicrostructure({ ...stepState, capitalMarkets: marketStep.state }, stepDt, stepSummary);
      simCapitalMarkets = microstructureStep.capitalMarkets;
      simCorporateRegistry = microstructureStep.corporateRegistry;
      simCash = microstructureStep.cash;
      marketProfitEarned = add(marketProfitEarned, sub(microstructureStep.lifetimeNetProfit, simLifetimeNetProfit));
      simLifetimeNetProfit = microstructureStep.lifetimeNetProfit;
      const marketDividend = marketStep.dividendPayoutUsd;
      if (gt(marketDividend, ZERO)) {
        simCapitalMarkets = settleCapitalMarketDividends(simCapitalMarkets, marketDividend, marketStep.dividendPaymentDay);
        marketDividendEarned = add(marketDividendEarned, marketDividend);
      }

      const {
        nonScRevenuePerSec,
        nonScAccrualExpensesPerSec,
        nonScExpensesPerSec,
        payrollExpensePerSec,
        autoPerSec,
      } = getStepFlowBreakdown(stepSummary, simCorporate.dividendReinvest);

      const dripStep = advanceInvestmentCompounding(simCorporate, stepDt);
      reinvestedDividends = add(reinvestedDividends, dripStep.reinvestedDelta);

      const nonScRevenueDelta = mulScalar(nonScRevenuePerSec, stepDt);
      const nonScExpenseDelta = mulScalar(nonScExpensesPerSec, stepDt);
      const autoDelta = mulScalar(autoPerSec, stepDt);
      nonScRevenueTotal = add(nonScRevenueTotal, nonScRevenueDelta);
      nonScExpenseTotal = add(nonScExpenseTotal, nonScExpenseDelta);
      const nonScAccrualExpenseDelta = mulScalar(nonScAccrualExpensesPerSec, stepDt);
      nonScAccrualExpenseTotal = add(nonScAccrualExpenseTotal, nonScAccrualExpenseDelta);
      const payrollExpenseDelta = mulScalar(payrollExpensePerSec, stepDt);
      payrollExpenseTotal = add(payrollExpenseTotal, payrollExpenseDelta);
      autoClickEarned = add(autoClickEarned, autoDelta);

      const nonScDelta = sub(nonScRevenueDelta, nonScExpenseDelta);
      const stepProcurementSpent = stepRes.procurementCashSpent ?? ZERO;
      if (gt(stepProcurementSpent, ZERO)) {
        simManagement = {
          ...simManagement,
          totalInvestedCapital: add(simManagement.totalInvestedCapital, stepProcurementSpent),
        };
      }
      const stepCashDelta = add(add(add(nonScDelta, stepRes.netCashDelta), autoDelta), marketDividend);
      const stepNetCashFlow = sub(stepCashDelta, stepProcurementSpent);
      const interestDue = mulScalar(stepSummary.finance.interestExpensePerSec, stepDt);
      const cashAvailableBeforeInterest = add(simCash, add(stepNetCashFlow, interestDue));
      const debtAccrual = accrueUnpaidDebtInterest(
        dripStep.nextCorporate,
        stepSummary.finance.creditRating,
        stepDt,
        cashAvailableBeforeInterest,
        stepSummary.businessEnvironment.benchmarkInterestRatePct / BASE_BENCHMARK_INTEREST_RATE_PCT
      );
      simCorporate = debtAccrual.corporate;
      unpaidInterestTotal = add(unpaidInterestTotal, debtAccrual.unpaidInterest);

      const rawNext = add(simCash, stepNetCashFlow);
      simCash = rawNext.m < 0 ? ZERO : rawNext;

      simEssentialServices = advanceEssentialServicesState(
        stepState,
        stepSummary.essentialServices,
        stepDt
      );
      // Match online tick ordering: research sees post-cash and post-utility state,
      // while the economy snapshot remains the deterministic pre-step snapshot.
      const researchStepState: GameState = {
        ...stepState,
        cash: simCash,
        corporate: simCorporate,
        essentialServices: simEssentialServices,
        supplyChain: stepRes.nextSupplyChain,
        research: simResearch,
      };
      const organizationStep = advanceOrganizationSimulation(
        { ...researchStepState, cash: simCash, corporate: simCorporate, workforce: simWorkforce, workforceManagement: simWorkforceManagement, organization: simOrganization },
        stepSummary,
        stepDt
      );
      simOrganization = organizationStep.organization;
      simWorkforce = organizationStep.workforce;
      simWorkforceManagement = organizationStep.workforceManagement;
      simCash = organizationStep.cash;
      simCorporate = organizationStep.corporate;
      simResearch = advanceResearch(
        { ...researchStepState, cash: simCash, corporate: simCorporate, workforce: simWorkforce, workforceManagement: simWorkforceManagement, organization: simOrganization },
        stepSummary,
        stepDt
      );
      const prevWorldSeconds = simWorldTime.elapsedSeconds;
      simWorldTime = advanceWorldTime(simWorldTime, stepDt);
      simWorkforceManagement = advanceWorkforceDailyTick(
        { ...researchStepState, cash: simCash, corporate: simCorporate, workforce: simWorkforce, workforceManagement: simWorkforceManagement, organization: simOrganization, worldTime: simWorldTime },
        prevWorldSeconds,
        simWorldTime.elapsedSeconds
      ).workforceManagement;
      const creatorStep = advanceCreatorEconomy(
        { ...stepState, worldTime: simWorldTime, creatorEconomy: simCreatorEconomy },
        stepDt
      );
      simCreatorEconomy = creatorStep.creatorEconomy;

      if (simParallelOperations) {
        const preParallelState: GameState = {
          ...stepState,
          cash: simCash,
          corporate: simCorporate,
          essentialServices: simEssentialServices,
          supplyChain: stepRes.nextSupplyChain,
          research: simResearch,
          workforce: simWorkforce,
          workforceManagement: simWorkforceManagement,
          organization: simOrganization,
          worldTime: simWorldTime,
          creatorEconomy: simCreatorEconomy,
          capitalMarkets: simCapitalMarkets,
          corporateRegistry: simCorporateRegistry,
          parallelOperations: simParallelOperations,
          lifetimeNetProfit: simLifetimeNetProfit,
        };
        const reconciled = reconcileAutonomousCorporateRevenue(preParallelState, stepSummary);
        const afterParallel = advanceParallelOperations(reconciled.state, stepSummary, stepDt);
        const prevRev = simParallelOperations.totalRevenue;
        const nextRev = afterParallel.parallelOperations?.totalRevenue ?? prevRev;
        parallelGrossEarned = add(parallelGrossEarned, subFloorZero(nextRev, prevRev));
        parallelNetEarned = add(parallelNetEarned, sub(afterParallel.lifetimeNetProfit, simLifetimeNetProfit));
        simCash = afterParallel.cash.m < 0 ? ZERO : afterParallel.cash;
        simCorporateRegistry = afterParallel.corporateRegistry;
        simParallelOperations = afterParallel.parallelOperations;
        simLifetimeNetProfit = afterParallel.lifetimeNetProfit;
      }
    },
    (currentChain) => {
      const stepState: GameState = {
        ...state,
        cash: simCash,
        management: simManagement,
        corporate: simCorporate,
        essentialServices: simEssentialServices,
        research: simResearch,
        workforce: simWorkforce,
        workforceManagement: simWorkforceManagement,
        organization: simOrganization,
        worldTime: simWorldTime,
        creatorEconomy: simCreatorEconomy,
        corporateRegistry: simCorporateRegistry,
        supplyChain: currentChain,
      };
      currentStepSummary = computeEconomy(stepState);
      return currentStepSummary.supplyChains;
    },
    undefined,
    {
      isEnabled: () => simManagement.autoProduceEnabled === true,
      getAvailableCash: () => simCash,
      getExternalNetCashPerSec: () => {
        const { nonScRevenuePerSec, nonScExpensesPerSec, autoPerSec } = getStepFlowBreakdown(
          currentStepSummary,
          simCorporate.dividendReinvest
        );
        return add(sub(nonScRevenuePerSec, nonScExpensesPerSec), autoPerSec);
      },
    }
  );

  const procurementByChain = scResult.procurementByChain ?? {};
  const procurementCashSpent = scResult.procurementCashSpent ?? ZERO;
  const unitsProcured = scResult.unitsProcuredDelta ?? ZERO;
  const parentRegistryEntity =
    simCorporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ??
    simCorporateRegistry.entities[0];
  if (parentRegistryEntity && gt(procurementCashSpent, ZERO)) {
    const closeTimestamp =
      state.worldTime.epochTimestamp + (state.worldTime.elapsedSeconds + safeDuration) * 1000;
    for (const def of SUPPLY_CHAINS) {
      const chainProc = procurementByChain[def.id];
      if (!chainProc || !gt(chainProc.cashSpent, ZERO)) continue;
      const posted = postSimpleJournal(simCorporateRegistry, {
        transactionId:
          'procurement-' + periodPrefix + ':' +
          def.id +
          ':' +
          refStamp +
          ':' +
          safeDuration +
          ':' +
          simCorporateRegistry.nextJournalSequence,
        entityId: parentRegistryEntity.id,
        description: 'Prepaid supply-chain inventory (Auto Produce ' + periodPrefix + ') — ' + def.productName,
        postedAt: closeTimestamp,
        sourceType: 'procurement',
        debitAccount: 'ASSET.INVENTORY',
        creditAccount: 'ASSET.CASH',
        amount: chainProc.cashSpent,
        currency: parentRegistryEntity.functionalCurrency,
      });
      if (posted.ok) simCorporateRegistry = posted.registry;
    }
  }

  const parallelExpensesDelta = subFloorZero(parallelGrossEarned, parallelNetEarned);
  const revenueEarned = add(
    add(add(add(nonScRevenueTotal, scResult.revenueDelta), reinvestedDividends), marketDividendEarned),
    parallelGrossEarned
  );
  const expensesPaid = add(
    subFloorZero(add(nonScExpenseTotal, scResult.expenseDelta), unpaidInterestTotal),
    parallelExpensesDelta
  );
  const netIncomeEarned = sub(revenueEarned, expensesPaid);
  // Accrual profit uses historical COGS for prepaid stock; cash outflow remains separately reported.
  const profitEarned = sub(
    add(revenueEarned, autoClickEarned),
    add(add(nonScAccrualExpenseTotal, payrollExpenseTotal), add(scResult.accountingExpenseDelta, parallelExpensesDelta))
  );
  const grossPositiveEarned = add(revenueEarned, autoClickEarned);
  const totalEarned = sub(simCash, state.cash);
  const isLoss = totalEarned.m < 0;

  // Return null only if literally nothing occurred (when requested by offline progression)
  if (
    options?.returnOnNoMovement !== false &&
    totalEarned.m === 0 &&
    !gt(reinvestedDividends, ZERO) &&
    !gt(unpaidInterestTotal, ZERO) &&
    !gt(scResult.producedDelta, ZERO) &&
    !gt(scResult.soldDelta, ZERO) &&
    !gt(unitsProcured, ZERO) &&
    !gt(expensesPaid, ZERO) &&
    simCorporate === state.corporate &&
    simCapitalMarkets === state.capitalMarkets &&
    simCorporateRegistry === state.corporateRegistry &&
    simParallelOperations === state.parallelOperations &&
    simEssentialServices === state.essentialServices &&
    simResearch === state.research &&
    simWorkforce === state.workforce &&
    simWorkforceManagement === state.workforceManagement &&
    simWorldTime === state.worldTime &&
    !state.organization?.appointments.some((item) =>
      ['coo', 'chro', 'cfo'].includes(item.roleId) && item.autonomy !== 'manual'
    )
  ) {
    return null;
  }

  // Compute newly affordable upgrades after offline simulation
  const sectorUnlocked = Object.fromEntries(
    Object.entries(summary.sectors).map(([k, v]) => [k, v.unlocked])
  ) as Record<keyof typeof summary.sectors, boolean>;

  const newlyAffordableUpgrades = UPGRADES.filter((u) => {
    if (state.upgrades.includes(u.id)) return false;
    const wasAffordable = gt(state.cash, u.cost);
    if (wasAffordable) return false;
    if (!gt(simCash, u.cost)) return false;
    const ev = evaluateRequirements(u.requirements, {
      state: {
        ...state,
        cash: simCash,
        lifetimeEarned: add(state.lifetimeEarned, grossPositiveEarned),
        supplyChain: scResult.nextSupplyChain,
        corporate: simCorporate,
      },
      totalAssets: summary.totalAssets,
      netIncomePerSec: summary.netIncomePerSec,
      sectorUnlocked,
    });
    return ev.met;
  })
    .slice(0, 4)
    .map((u) => u.name);

  const performerContributors: Array<{ name: string; netIncome: BigNum }> = Object.values(summary.businesses)
    .filter((b) => b.state.owned > 0)
    .map((b) => ({
      name: b.def.name,
      netIncome: businessNetById[b.def.id] ?? mulScalar(b.netIncomePerSec, safeDuration),
    }));

  for (const def of SUPPLY_CHAINS) {
    const chainCash = scResult.netCashByChain?.[def.id] ?? ZERO;
    const chainProc = procurementByChain[def.id]?.cashSpent ?? ZERO;
    const chainNet = sub(chainCash, chainProc);
    if (chainNet.m !== 0) {
      performerContributors.push({
        name: def.chainName,
        netIncome: chainNet,
      });
    }
  }
  if (gt(autoClickEarned, ZERO)) {
    performerContributors.push({
      name: 'Auto-Click Core',
      netIncome: autoClickEarned,
    });
  }
  if (parallelNetEarned.m !== 0) {
    performerContributors.push({
      name: 'Corporate Revenue Engine',
      netIncome: parallelNetEarned,
    });
  }
  const marketsTotalNet = add(marketDividendEarned, marketProfitEarned);
  if (marketsTotalNet.m !== 0) {
    performerContributors.push({
      name: 'Treasury & Capital Markets',
      netIncome: marketsTotalNet,
    });
  }

  const topBusinesses = performerContributors
    .sort((a, b) => {
      const diff = sub(b.netIncome, a.netIncome);
      return diff.m > 0 ? 1 : diff.m < 0 ? -1 : 0;
    })
    .slice(0, 4);

  return {
    durationSeconds: safeDuration,
    capped,
    clockRollbackDetected: false,
    revenueEarned,
    expensesPaid,
    netIncomeEarned,
    profitEarned,
    autoClickEarned,
    grossPositiveEarned,
    totalEarned,
    isLoss,
    unitsProduced: scResult.producedDelta,
    unitsSold: scResult.soldDelta,
    unitsProcured,
    procurementCashSpent,
    reinvestedDividends,
    marketDividendEarned,
    marketProfitEarned,
    nextCapitalMarkets: simCapitalMarkets,
    nextCorporateRegistry: simCorporateRegistry,
    nextManagement: simManagement,
    nextSupplyChain: scResult.nextSupplyChain,
    nextCorporate: simCorporate,
    nextWorldTime: simWorldTime,
    nextEssentialServices: simEssentialServices,
    nextResearch: simResearch,
    nextOrganization: simOrganization,
    nextWorkforce: simWorkforce,
    nextWorkforceManagement: simWorkforceManagement,
    nextCreatorEconomy: simCreatorEconomy,
    nextParallelOperations: simParallelOperations,
    parallelNetEarned,
    accountingClose: (() => {
      const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity') ?? state.corporateRegistry.entities[0];
      if (!entity) return undefined;
      const endTimestamp = state.worldTime.epochTimestamp + (state.worldTime.elapsedSeconds + safeDuration) * 1000;
      const startDate = new Date(state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000).toISOString().slice(0, 10);
      const endDate = new Date(endTimestamp).toISOString().slice(0, 10);
      return {
        nonScRevenue: nonScRevenueTotal,
        supplyRevenue: scResult.revenueDelta,
        automationRevenue: autoClickEarned,
        reinvestedInvestmentIncome: reinvestedDividends,
        nonScAccrualExpense: nonScAccrualExpenseTotal,
        nonScCashExpense: subFloorZero(nonScExpenseTotal, payrollExpenseTotal),
        payrollExpense: payrollExpenseTotal,
        payrollCashExpense: payrollExpenseTotal,
        supplyAccountingCogs: scResult.accountingCogsDelta,
        supplyCashExpense: scResult.expenseDelta,
        distributionExpense: scResult.distributionCostDelta,
        prepaidCogs: subFloorZero(scResult.accountingCogsDelta, scResult.cashCogsDelta),
        depreciation: subFloorZero(nonScAccrualExpenseTotal, subFloorZero(nonScExpenseTotal, payrollExpenseTotal)),
        periodKey: periodPrefix + ':' + startDate + ':' + endDate,
        postedAt: endTimestamp,
        entityId: entity.id,
        currency: entity.functionalCurrency,
      };
    })(),
    newlyAffordableUpgrades,
    topBusinesses,
  };
}
