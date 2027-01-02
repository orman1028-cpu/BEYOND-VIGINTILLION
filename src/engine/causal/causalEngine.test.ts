import test from 'node:test';
import assert from 'node:assert/strict';
import { eq, fromNumber, gt, ZERO } from '../bigNum';
import {
  acceptTxtEmployment,
  acquireCompany,
  activateEssentialServices,
  advanceTick,
  borrowFromFacility,
  buildEssentialFacility,
  buildResearchFacility,
  buyBusiness,
  clockInTxtShift,
  clockOutTxtShift,
  createInitialState,
  executeCorporateMerger,
  expandChainStorage,
  openBusinessBranch,
  orderProcurementBatch,
  resignAndBuyFirstRestaurant,
  upgradeBusinessLevel,
} from '../gameEngine';
import { validateDependencyGraph } from '../economy';
import { advanceWorldTime } from '../worldTime';
import { validateEssentialServiceGraph } from '../essentialServices';
import { validateResearchDependencyGraph } from '../research';
import {
  getPersonalAccountAvailableBalance,
  getPersonalAccountBalance,
  getPersonalFundsBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  postPersonalCredit,
} from '../finance/core';
import { openBankAccount, reconcileBanking } from '../finance/banking';
import {
  decommissionAtmTerminal,
  depositAtm,
  issueDebitCard,
  reconcileDigitalBanking,
  setAtmTerminalStatus,
  setDebitCardStatus,
  setSimulatedCardPin,
  withdrawAtm,
} from '../finance/digitalBanking';
import {
  processInterbankRail,
  reconcileInterbankState,
  settleInterbankBatch,
  submitInterbankTransfer,
} from '../finance/interbank';
import {
  authorizeMerchantQrPayment,
  captureMerchantQrPayment,
  reconcileWalletPayments,
  topUpWallet,
} from '../finance/walletPayments';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import {
  auditCausalDependencyGraph,
  auditEcosystemCausality,
  CAUSAL_DEPENDENCY_EDGES,
  CAUSAL_DEPENDENCY_NODES,
  checkParentEntityCompliance,
  createCausalAuditRecord,
  evaluateAtmTerminalLifecycle,
  evaluateBusinessFacilityLifecycle,
  evaluateCausalAction,
  evaluateEssentialFacilityLifecycle,
  evaluateResearchFacilityLifecycle,
  extractWorldInfrastructureContext,
} from './index';
import type { EssentialServiceId, GameState } from '../types';

function makeInfrastructureState(
  facilityOverrides: Partial<Record<EssentialServiceId, number>> = {}
): GameState {
  const base = createInitialState(1_000_000);
  const activated = activateEssentialServices(base).state;
  const facilities = Object.fromEntries(
    ESSENTIAL_SERVICES.map((service) => [
      service.id,
      {
        facilities: facilityOverrides[service.id] ?? 10,
        condition: 1,
        reserves: 0,
      },
    ])
  ) as GameState['essentialServices']['facilities'];
  const zeroBaseline = Object.fromEntries(
    ESSENTIAL_SERVICES.map((service) => [service.id, 0])
  ) as Record<EssentialServiceId, number>;

  return {
    ...activated,
    cash: fromNumber(1_000_000_000),
    essentialServices: {
      ...activated.essentialServices,
      enabled: true,
      population: fromNumber(10_000),
      governmentBudget: fromNumber(1_000_000_000),
      facilities,
      baselineFacilities: zeroBaseline,
    },
  };
}

function setupFundedBankCardAtm(now = 1_700_000_000_000) {
  const state = createInitialState(now);
  const banking = state.banking!;
  const digitalBanking = state.digitalBanking!;

  const openedBca = openBankAccount(state.personalFinance, banking, {
    idempotencyKey: 'open-bca',
    institutionId: 'bca',
    productId: 'bca.transaction',
    postedAt: now + 1,
    consentAccepted: true,
  });
  assert.equal(openedBca.ok, true, openedBca.message);
  const credited = postPersonalCredit(openedBca.personalFinance, {
    idempotencyKey: 'seed-bca-deposit',
    sourceType: 'txt-payroll',
    sourceReference: 'seed-bca-deposit',
    personalAccountCode: bca.ledgerAccountCode,
    amount: fromNumber(5_000),
    postedAt: now + 2,
    description: 'Initial salary settlement',
  });
  assert.equal(credited.ok, true, credited.message);
  const bca = openedBca.account!;

  const openedMandiri = openBankAccount(credited.state, openedBca.banking, {
    idempotencyKey: 'open-mandiri',
    institutionId: 'mandiri',
    productId: 'mandiri.transaction',
    postedAt: now + 2,
    consentAccepted: true,
  });
  assert.equal(openedMandiri.ok, true, openedMandiri.message);
  const mandiri = openedMandiri.account!;

  const issued = issueDebitCard(openedMandiri.personalFinance, openedMandiri.banking, digitalBanking, {
    idempotencyKey: 'issue-bca-card',
    accountId: bca.id,
    scheme: 'GPN_SIM',
    type: 'PHYSICAL_SIM',
    issuedAt: now + 3,
  });
  assert.equal(issued.ok, true, issued.message);

  const withPin = setSimulatedCardPin(issued.personalFinance, issued.state, issued.card!.id, '123456', now + 4);
  assert.equal(withPin.ok, true, withPin.message);

  const updatedState = {
    ...state,
    personalFinance: withPin.personalFinance,
    banking: openedMandiri.banking,
    digitalBanking: withPin.state,
  };

  return {
    state: updatedState,
    banking: updatedState.banking,
    digitalBanking: updatedState.digitalBanking,
    interbank: updatedState.interbank!,
    walletPayments: updatedState.walletPayments!,
    bca,
    mandiri,
    card: withPin.card!,
    now,
  };
}

test('causal dependency graph is acyclic, connected from root nodes, and free of deadlocks', () => {
  const report = auditCausalDependencyGraph();
  assert.equal(report.valid, true, JSON.stringify(report));
  assert.equal(report.cycles.length, 0);
  assert.equal(report.invalidEdgeRefs.length, 0);
  assert.equal(report.duplicateNodeIds.length, 0);
  assert.equal(report.unreachableFromRoot.length, 0);
  assert.equal(report.deadlockedNodes.length, 0);
  assert.equal(report.topologicalOrder.length, CAUSAL_DEPENDENCY_NODES.length);

  // Also verify domain-specific subgraphs are healthy
  assert.equal(validateDependencyGraph().valid, true);
  assert.equal(validateResearchDependencyGraph().valid, true);
  assert.equal(validateEssentialServiceGraph().valid, true);
});

test('causal dependency graph auditor catches injected cycles and unreachable nodes', () => {
  const cyclicEdges = [
    ...CAUSAL_DEPENDENCY_EDGES,
    {
      from: 'research.tech_progression',
      to: 'business.starter_ownership',
      kind: 'required' as const,
      rationale: 'Synthetic test cycle',
    },
  ];
  const cycleReport = auditCausalDependencyGraph(CAUSAL_DEPENDENCY_NODES, cyclicEdges);
  assert.equal(cycleReport.valid, false);
  assert.ok(cycleReport.cycles.length >= 1);

  const extraNodes = [
    ...CAUSAL_DEPENDENCY_NODES,
    {
      id: 'isolated.deadlock_node',
      domain: 'research' as const,
      label: 'Unreachable Node',
      description: 'Has no incoming edge and is not marked root.',
      resources: ['MONEY' as const],
    },
  ];
  const unreachableReport = auditCausalDependencyGraph(extraNodes, CAUSAL_DEPENDENCY_EDGES);
  assert.equal(unreachableReport.valid, false);
  assert.ok(unreachableReport.unreachableFromRoot.includes('isolated.deadlock_node'));
  assert.ok(unreachableReport.deadlockedNodes.includes('isolated.deadlock_node'));
});

test('facility lifecycle distinguishes OWNED/BUILT/INSTALLED, TEMPORARILY_UNAVAILABLE, AVAILABLE, and DECOMMISSIONED', () => {
  // 1. Research lab: unbuilt -> DECOMMISSIONED; built while infra off -> INSTALLED; powered -> AVAILABLE; blackout -> TEMPORARILY_UNAVAILABLE
  const initial = createInitialState(1_000);
  assert.equal(evaluateResearchFacilityLifecycle(initial, 'basicLab').stage, 'DECOMMISSIONED');

  const builtNoGrid: GameState = {
    ...initial,
    cash: fromNumber(10_000_000),
    research: {
      ...initial.research,
      facilities: { ...initial.research.facilities, basicLab: 1 },
    },
  };
  const installedLab = evaluateResearchFacilityLifecycle(builtNoGrid, 'basicLab');
  assert.equal(installedLab.stage, 'INSTALLED');
  assert.equal(installedLab.installed, true);
  assert.equal(installedLab.connected, false);
  assert.equal(installedLab.available, false);
  assert.equal(installedLab.capacityMultiplier, 0);

  const poweredState = makeInfrastructureState();
  const poweredLabState: GameState = {
    ...poweredState,
    research: {
      ...poweredState.research,
      facilities: { ...poweredState.research.facilities, basicLab: 1 },
    },
  };
  const activeLab = evaluateResearchFacilityLifecycle(poweredLabState, 'basicLab');
  assert.equal(activeLab.stage, 'AVAILABLE');
  assert.equal(activeLab.operational, true);
  assert.ok(activeLab.capacityMultiplier > 0);

  const blackoutLabState: GameState = {
    ...makeInfrastructureState({ electricity: 0 }),
    research: {
      ...poweredState.research,
      facilities: { ...poweredState.research.facilities, basicLab: 1 },
    },
  };
  const outageLab = evaluateResearchFacilityLifecycle(blackoutLabState, 'basicLab');
  assert.equal(outageLab.stage, 'TEMPORARILY_UNAVAILABLE');
  assert.equal(outageLab.available, false);
  assert.ok(outageLab.missingResources.includes('ENERGY'));

  // 2. Essential service: clean_water without electricity -> INSTALLED; without public budget -> TEMPORARILY_UNAVAILABLE
  const unpoweredWater = evaluateEssentialFacilityLifecycle(makeInfrastructureState({ electricity: 0 }), 'clean_water');
  assert.equal(unpoweredWater.stage, 'INSTALLED');
  assert.equal(unpoweredWater.connected, false);
  assert.equal(unpoweredWater.available, false);

  const unfundedWaterState = {
    ...makeInfrastructureState(),
    essentialServices: {
      ...makeInfrastructureState().essentialServices,
      governmentBudget: ZERO,
    },
  };
  const unfundedWater = evaluateEssentialFacilityLifecycle(unfundedWaterState, 'clean_water');
  assert.equal(unfundedWater.stage, 'TEMPORARILY_UNAVAILABLE');
  assert.ok(unfundedWater.missingResources.includes('MONEY'));

  const healthyWater = evaluateEssentialFacilityLifecycle(makeInfrastructureState(), 'clean_water');
  assert.equal(healthyWater.stage, 'AVAILABLE');
  assert.equal(healthyWater.available, true);

  // 3. Business facility: unowned -> DECOMMISSIONED; owned & staffed -> AVAILABLE; entity suspended -> TEMPORARILY_UNAVAILABLE
  assert.equal(evaluateBusinessFacilityLifecycle(initial, 'restaurant').stage, 'DECOMMISSIONED');
  const restaurantOwner = {
    ...initial,
    cash: fromNumber(100_000),
    businesses: { ...initial.businesses, restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  assert.equal(evaluateBusinessFacilityLifecycle(restaurantOwner, 'restaurant').stage, 'AVAILABLE');
  const suspendedOwner: GameState = {
    ...restaurantOwner,
    corporateRegistry: {
      ...restaurantOwner.corporateRegistry,
      entities: restaurantOwner.corporateRegistry.entities.map((e) =>
        e.id === 'player-parent-entity' ? { ...e, status: 'suspended', isActive: false } : e
      ),
    },
  };
  const suspendedEval = evaluateBusinessFacilityLifecycle(suspendedOwner, 'restaurant');
  assert.equal(suspendedEval.stage, 'TEMPORARILY_UNAVAILABLE');
  assert.ok(suspendedEval.missingResources.includes('PERMITS'));
});

test('ATM operations enforce power, telecommunications, out-of-service, and DECOMMISSIONED lifecycle atomically', () => {
  const { state, banking, digitalBanking, bca, card, now } = setupFundedBankCardAtm();
  const terminalId = 'atm-bv-central-001';
  const beforeBalance = getPersonalAccountBalance(state.personalFinance, bca.ledgerAccountCode);

  // Pre-check via causal validator when operational
  const preValid = evaluateCausalAction(state, {
    type: 'atm_withdraw',
    terminalId,
    cardId: card.id,
    amountUsd: 100,
  });
  assert.equal(preValid.ok, true);

  // Power outage context -> ATM declined atomically with zero balance/inventory change
  const powerOutInfra = extractWorldInfrastructureContext(makeInfrastructureState({ electricity: 0 }));
  const powerDeclined = withdrawAtm(
    state.personalFinance,
    banking,
    digitalBanking,
    {
      idempotencyKey: 'atm-power-out-1',
      terminalId,
      cardId: card.id,
      pin: '123456',
      amountUsd: 100,
      performedAt: now + 10,
    },
    powerOutInfra
  );
  assert.equal(powerDeclined.atmTransaction?.status, 'DECLINED');
  assert.equal(powerDeclined.reasonCode, 'INFRASTRUCTURE_POWER_UNAVAILABLE');
  assert.equal(
    eq(getPersonalAccountBalance(powerDeclined.personalFinance, bca.ledgerAccountCode), beforeBalance),
    true
  );
  assert.equal(
    eq(getPersonalAccountBalance(powerDeclined.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), ZERO),
    true
  );

  // Telecom outage context -> ATM declined
  const commsOutInfra = extractWorldInfrastructureContext(makeInfrastructureState({ communications: 0 }));
  const commsDeclined = withdrawAtm(
    state.personalFinance,
    banking,
    digitalBanking,
    {
      idempotencyKey: 'atm-comms-out-1',
      terminalId,
      cardId: card.id,
      pin: '123456',
      amountUsd: 100,
      performedAt: now + 11,
    },
    commsOutInfra
  );
  assert.equal(commsDeclined.atmTransaction?.status, 'DECLINED');
  assert.equal(commsDeclined.reasonCode, 'INFRASTRUCTURE_COMMS_UNAVAILABLE');

  // Lifecycle evaluation confirms TEMPORARILY_UNAVAILABLE during outage
  const terminalObj = digitalBanking.terminals.find((t) => t.id === terminalId)!;
  const outageLifecycle = evaluateAtmTerminalLifecycle(terminalObj, banking, commsOutInfra);
  assert.equal(outageLifecycle.stage, 'TEMPORARILY_UNAVAILABLE');
  assert.equal(outageLifecycle.connected, false);

  // Decommission terminal -> cannot withdraw, cannot deposit, cannot reactivate
  const decommissioned = decommissionAtmTerminal(
    state.personalFinance,
    banking,
    digitalBanking,
    terminalId
  );
  assert.equal(decommissioned.ok, true);
  const decommTerminal = decommissioned.state.terminals.find((t) => t.id === terminalId)!;
  assert.equal(evaluateAtmTerminalLifecycle(decommTerminal, banking).stage, 'DECOMMISSIONED');

  const reactivateAttempt = setAtmTerminalStatus(
    decommissioned.personalFinance,
    banking,
    decommissioned.state,
    terminalId,
    'OPERATIONAL'
  );
  assert.equal(reactivateAttempt.ok, false);
  assert.equal(reactivateAttempt.reasonCode, 'ATM_DECOMMISSIONED');

  const withdrawDecomm = withdrawAtm(
    decommissioned.personalFinance,
    banking,
    decommissioned.state,
    {
      idempotencyKey: 'atm-decomm-withdraw',
      terminalId,
      cardId: card.id,
      pin: '123456',
      amountUsd: 100,
      performedAt: now + 12,
    }
  );
  assert.equal(withdrawDecomm.atmTransaction?.status, 'DECLINED');
  assert.equal(withdrawDecomm.reasonCode, 'ATM_DECOMMISSIONED');
  assert.equal(
    eq(getPersonalAccountBalance(withdrawDecomm.personalFinance, bca.ledgerAccountCode), beforeBalance),
    true
  );

  // Frozen debit card also declines withdrawal and deposit cleanly
  const frozenCard = setDebitCardStatus(
    state.personalFinance,
    banking,
    digitalBanking,
    card.id,
    'FROZEN',
    now + 13
  );
  assert.equal(frozenCard.ok, true);
  const depositFrozen = depositAtm(
    frozenCard.personalFinance,
    banking,
    frozenCard.state,
    {
      idempotencyKey: 'atm-frozen-deposit',
      terminalId,
      cardId: card.id,
      pin: '123456',
      cashBreakdown: { '10000': 1, '5000': 0, '2000': 0, '1000': 0, '500': 0, '100': 0 },
      performedAt: now + 14,
    }
  );
  assert.equal(depositFrozen.atmTransaction?.status, 'DECLINED');
  assert.equal(depositFrozen.reasonCode, 'CARD_FROZEN');

  // Reconcile digital banking & personal finance invariants
  assert.equal(reconcileBanking(banking, withdrawDecomm.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(withdrawDecomm.state, banking, withdrawDecomm.personalFinance).ok, true);
});

test('interbank and wallet/QR operations fail atomically on missing prerequisites or telecom outage with zero hold/balance mutation', () => {
  const { state, banking, interbank, walletPayments, bca, mandiri, now } = setupFundedBankCardAtm();
  const commsOutInfra = extractWorldInfrastructureContext(makeInfrastructureState({ communications: 0 }));

  const beforeBcaAvailable = getPersonalAccountAvailableBalance(state.personalFinance, bca.ledgerAccountCode);

  // Interbank blocked by offline telecom -> zero holds created
  const blockedIb = submitInterbankTransfer(
    state.personalFinance,
    banking,
    interbank,
    {
      idempotencyKey: 'ib-blocked-comms',
      sourceAccountId: bca.id,
      destinationAccountId: mandiri.id,
      railId: 'BI_FAST_SIM',
      principalAmount: fromNumber(500),
      submittedAt: now + 20,
    },
    commsOutInfra
  );
  assert.equal(blockedIb.ok, false);
  assert.equal(blockedIb.reasonCode, 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
  assert.equal(blockedIb.state.instructions.length, 0);
  assert.equal(
    eq(getPersonalAccountAvailableBalance(blockedIb.personalFinance, bca.ledgerAccountCode), beforeBcaAvailable),
    true
  );

  // Suspended participant blocked cleanly
  const suspendedIbState = {
    ...interbank,
    participants: interbank.participants.map((p) =>
      p.institutionId === 'mandiri' ? { ...p, status: 'SUSPENDED' as const } : p
    ),
  };
  const suspendedRes = submitInterbankTransfer(
    state.personalFinance,
    banking,
    suspendedIbState,
    {
      idempotencyKey: 'ib-suspended-dest',
      sourceAccountId: bca.id,
      destinationAccountId: mandiri.id,
      railId: 'BI_FAST_SIM',
      principalAmount: fromNumber(200),
      submittedAt: now + 21,
    }
  );
  assert.equal(suspendedRes.ok, false);
  assert.equal(suspendedRes.reasonCode, 'PARTICIPANT_SUSPENDED');
  assert.equal(reconcileInterbankState(suspendedRes.state, banking, suspendedRes.personalFinance).ok, true);

  // Wallet top-up + QR payment fail atomically during comms outage
  const wallet = walletPayments.walletAccounts[0]!;
  assert.ok(wallet);

  const blockedTopUp = topUpWallet(
    state.personalFinance,
    banking,
    walletPayments,
    {
      idempotencyKey: 'wallet-topup-comms-out',
      bankAccountId: bca.id,
      walletAccountId: wallet.id,
      amount: fromNumber(250),
      postedAt: now + 26,
    },
    commsOutInfra
  );
  assert.equal(blockedTopUp.ok, false);
  assert.equal(blockedTopUp.reasonCode, 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
  assert.equal(blockedTopUp.state.movements.length, 0);
  assert.equal(
    eq(getPersonalAccountAvailableBalance(blockedTopUp.personalFinance, bca.ledgerAccountCode), beforeBcaAvailable),
    true
  );

  // Valid top-up & QR authorize/capture succeed when infra is online
  const onlineInfra = extractWorldInfrastructureContext(makeInfrastructureState());
  const topUpOk = topUpWallet(
    state.personalFinance,
    banking,
    walletPayments,
    {
      idempotencyKey: 'wallet-topup-online',
      bankAccountId: bca.id,
      walletAccountId: wallet.id,
      amount: fromNumber(250),
      postedAt: now + 27,
    },
    onlineInfra
  );
  assert.equal(topUpOk.ok, true, topUpOk.message);
  const qr = topUpOk.state.qrCodes[0]!;
  const qrAuthBlocked = authorizeMerchantQrPayment(
    topUpOk.personalFinance,
    topUpOk.banking,
    topUpOk.state,
    {
      idempotencyKey: 'qr-pay-offline',
      qrCodeId: qr.id,
      sourceKind: 'WALLET',
      sourceId: wallet.id,
      amount: fromNumber(50),
      initiatedAt: now + 28,
    },
    commsOutInfra
  );
  assert.equal(qrAuthBlocked.ok, false);
  assert.equal(qrAuthBlocked.reasonCode, 'INFRASTRUCTURE_COMMS_UNAVAILABLE');

  const qrAuthOk = authorizeMerchantQrPayment(
    topUpOk.personalFinance,
    topUpOk.banking,
    topUpOk.state,
    {
      idempotencyKey: 'qr-pay-online',
      qrCodeId: qr.id,
      sourceKind: 'WALLET',
      sourceId: wallet.id,
      amount: fromNumber(50),
      initiatedAt: now + 29,
    },
    onlineInfra
  );
  assert.equal(qrAuthOk.ok, true, qrAuthOk.message);
  const qrCaptureOk = captureMerchantQrPayment(
    qrAuthOk.personalFinance,
    qrAuthOk.banking,
    qrAuthOk.state,
    qrAuthOk.payment!.id,
    now + 30
  );
  assert.equal(qrCaptureOk.ok, true);
  assert.equal(reconcileWalletPayments(qrCaptureOk.state, qrCaptureOk.personalFinance, qrCaptureOk.banking).ok, true);
});

test('corporate compliance & logistics outages block commercial, procurement, M&A, debt, and infrastructure actions atomically', () => {
  const healthy = {
    ...makeInfrastructureState(),
    businesses: { restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const sanctionedState: GameState = {
    ...healthy,
    corporateRegistry: {
      ...healthy.corporateRegistry,
      entities: healthy.corporateRegistry.entities.map((entity) =>
        entity.id === 'player-parent-entity'
          ? { ...entity, sanctionsStatus: 'listed' as const }
          : entity
      ),
    },
  };

  assert.equal(checkParentEntityCompliance(sanctionedState).code, 'ENTITY_SANCTIONED');
  const cashBefore = sanctionedState.cash;

  const actions = [
    buyBusiness(sanctionedState, 'restaurant', 1),
    upgradeBusinessLevel(sanctionedState, 'restaurant'),
    openBusinessBranch(sanctionedState, 'restaurant'),
    orderProcurementBatch(sanctionedState, 'food_staples'),
    expandChainStorage(sanctionedState, 'food_staples'),
    borrowFromFacility(sanctionedState, 'revolving_credit'),
    acquireCompany(sanctionedState, 'local_delivery_co'),
    executeCorporateMerger(sanctionedState, 'regional_food_group'),
    buildEssentialFacility(sanctionedState, 'clean_water'),
    buildResearchFacility(sanctionedState, 'basicLab'),
  ];

  for (const res of actions) {
    assert.equal(res.ok, false);
    assert.equal(eq(res.state.cash, cashBefore), true);
  }

  // Logistics/transport outage blocks wholesale procurement even when entity is compliant
  const transportOutState: GameState = {
    ...makeInfrastructureState({ transportation: 0, logistics: 0 }),
    businesses: { restaurant: { owned: 1, level: 1, branches: 1 } },
  };
  const procCheck = evaluateCausalAction(transportOutState, {
    type: 'order_procurement',
    chainId: 'food_staples',
  });
  assert.equal(procCheck.ok, false);
  assert.ok(procCheck.missingResources.includes('TRANSPORTATION'));
  const procAudit = createCausalAuditRecord(procCheck, 2_000);
  assert.equal(procAudit.ok, false);

  const procAttempt = orderProcurementBatch(transportOutState, 'food_staples');
  assert.equal(procAttempt.ok, false);
  assert.equal(eq(procAttempt.state.cash, transportOutState.cash), true);
  assert.equal(eq(procAttempt.state.supplyChain.food_staples.warehouseInventory, ZERO), true);
});

test('compound career-to-restaurant transition rolls back atomically on failure and succeeds cleanly in full causal chain', () => {
  // 1. Atomic rollback test when TXT career tries to buy restaurant without enough personal funds
  const startTs = Date.UTC(2026, 0, 5, 8, 0, 0);
  const initial = createInitialState(startTs);
  const accepted = acceptTxtEmployment(initial);
  assert.equal(accepted.ok, true);
  const firstBank = openBankAccount(accepted.state.personalFinance, accepted.state.banking!, {
    idempotencyKey: 'career-e2e:first-bank',
    institutionId: 'bca',
    productId: 'bca.transaction',
    postedAt: startTs + 1,
    consentAccepted: true,
  });
  assert.equal(firstBank.ok, true, firstBank.message);
  const bankedAccepted = {
    ...accepted.state,
    personalFinance: firstBank.personalFinance,
    banking: firstBank.banking,
  };
  const beforeSavings = getPersonalFundsBalance(bankedAccepted.personalFinance);

  const failedTransition = resignAndBuyFirstRestaurant(bankedAccepted);
  assert.equal(failedTransition.ok, false);
  assert.equal(failedTransition.state.career?.status, 'ACTIVE');
  assert.equal(failedTransition.state.businesses.restaurant?.owned ?? 0, 0);
  assert.equal(eq(getPersonalFundsBalance(failedTransition.state.personalFinance), beforeSavings), true);

  // 2. Full end-to-end causal chain:
  // TXT shifts -> open 2 banks -> deposit -> debit card & PIN -> ATM withdraw -> interbank transfer & settle -> resign & buy restaurant -> order wholesale -> advanceTick -> ecosystem causal audit
  let current: GameState = bankedAccepted;
  const clockIn = clockInTxtShift(current);
  assert.equal(clockIn.ok, true, clockIn.message);
  current = {
    ...clockIn.state,
    worldTime: advanceWorldTime(clockIn.state.worldTime, 8 * 3600 + 1800),
  };
  const clockOut = clockOutTxtShift(current);
  assert.equal(clockOut.ok, true, clockOut.message);
  current = clockOut.state;

  const credited = postPersonalCredit(current.personalFinance, {
    idempotencyKey: 'e2e-seed-bank',
    sourceType: 'txt-payroll',
    personalAccountCode: current.banking!.accounts.find((account) => account.id === current.banking!.primaryReceivingAccountId)!.ledgerAccountCode,
    sourceReference: 'e2e-seed-bank',
    amount: fromNumber(240_000),
    postedAt: 1_700_000_050_000,
    description: 'Accumulated TXT career savings',
  });
  assert.equal(credited.ok, true, credited.message);

  const bank1 = {
    ok: true,
    duplicate: false,
    account: current.banking!.accounts.find((account) => account.id === current.banking!.primaryReceivingAccountId)!,
    banking: current.banking!,
    personalFinance: credited.state,
    message: 'The existing primary BCA account retains the settled TXT savings.',
  };
  const bank2 = openBankAccount(bank1.personalFinance, bank1.banking, {
    idempotencyKey: 'e2e-bank-2',
    institutionId: 'mandiri',
    productId: 'mandiri.transaction',
    postedAt: 1_700_000_050_002,
    consentAccepted: true,
  });
  assert.equal(bank2.ok, true, bank2.message);

  const cardIssued = issueDebitCard(bank2.personalFinance, bank2.banking, current.digitalBanking!, {
    idempotencyKey: 'e2e-card',
    accountId: bank1.account!.id,
    scheme: 'GPN_SIM',
    type: 'PHYSICAL_SIM',
    issuedAt: 1_700_000_050_003,
  });
  assert.equal(cardIssued.ok, true, cardIssued.message);
  const pinSet = setSimulatedCardPin(cardIssued.personalFinance, cardIssued.state, cardIssued.card!.id, '654321', 1_700_000_050_004);
  assert.equal(pinSet.ok, true, pinSet.message);

  // ATM withdrawal of $200
  const atmWithdrawn = withdrawAtm(
    pinSet.personalFinance,
    bank2.banking,
    pinSet.state,
    {
      idempotencyKey: 'e2e-atm-withdraw',
      terminalId: 'atm-bv-central-001',
      cardId: pinSet.card!.id,
      pin: '654321',
      amountUsd: 200,
      performedAt: 1_700_000_050_010,
    },
    extractWorldInfrastructureContext(current)
  );
  assert.equal(atmWithdrawn.ok, true, atmWithdrawn.message);
  assert.equal(atmWithdrawn.atmTransaction?.status, 'COMPLETED');

  // Replay exact duplicate ATM idempotency key -> ignored cleanly
  const atmReplay = withdrawAtm(
    atmWithdrawn.personalFinance,
    bank2.banking,
    atmWithdrawn.state,
    {
      idempotencyKey: 'e2e-atm-withdraw',
      terminalId: 'atm-bv-central-001',
      cardId: pinSet.card!.id,
      pin: '654321',
      amountUsd: 200,
      performedAt: 1_700_000_050_010,
    },
    extractWorldInfrastructureContext(current)
  );
  assert.equal(atmReplay.ok, true);
  assert.equal(atmReplay.duplicate, true);

  // Interbank transfer $400 across BV Instant Rail -> process & settle
  const ibSubmit = submitInterbankTransfer(
    atmWithdrawn.personalFinance,
    bank2.banking,
    current.interbank!,
    {
      idempotencyKey: 'e2e-ib-1',
      sourceAccountId: bank1.account!.id,
      destinationAccountId: bank2.account!.id,
      railId: 'BI_FAST_SIM',
      principalAmount: fromNumber(400),
      submittedAt: 1_700_000_050_020,
    },
    extractWorldInfrastructureContext(current)
  );
  assert.equal(ibSubmit.ok, true, ibSubmit.message);
  const ibCleared = processInterbankRail(
    ibSubmit.personalFinance,
    ibSubmit.banking,
    ibSubmit.state,
    'BI_FAST_SIM',
    1_700_000_050_021
  );
  assert.equal(ibCleared.ok, true);
  const ibSettled = settleInterbankBatch(
    ibCleared.personalFinance,
    ibCleared.banking,
    ibCleared.state,
    ibCleared.batch!.id,
    1_700_000_050_022
  );
  assert.equal(ibSettled.ok, true);
  assert.equal(
    eq(getPersonalAccountBalance(ibSettled.personalFinance, bank2.account!.ledgerAccountCode), fromNumber(400)),
    true
  );

  current = {
    ...current,
    personalFinance: ibSettled.personalFinance,
    banking: ibSettled.banking,
    digitalBanking: atmWithdrawn.state,
    interbank: ibSettled.state,
  };

  // Resign & acquire first restaurant (from total personal savings >= restaurant price)
  const acquiredRestaurant = resignAndBuyFirstRestaurant(current);
  assert.equal(acquiredRestaurant.ok, true, acquiredRestaurant.message);
  current = acquiredRestaurant.state;
  assert.equal(current.career?.status, 'RESIGNED');
  assert.equal(current.businesses.restaurant.owned, 1);

  // Give restaurant working capital and order wholesale inventory
  current = { ...current, cash: fromNumber(50_000) };
  const procured = orderProcurementBatch(current, 'food_staples');
  assert.equal(procured.ok, true, procured.message);
  current = procured.state;
  assert.equal(gt(current.supplyChain.food_staples.warehouseInventory, ZERO), true);

  // Advance simulation tick -> revenue/consumption flows without error
  const ticked = advanceTick(current, 5);
  const audit = auditEcosystemCausality(ticked);
  assert.equal(audit.graphAudit.valid, true);
  assert.equal(audit.entityCompliance.ok, true);
  assert.equal(audit.ownedBusinesses.restaurant?.stage, 'AVAILABLE');
  assert.equal(reconcileBanking(ticked.banking!, ticked.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(ticked.digitalBanking!, ticked.banking!, ticked.personalFinance).ok, true);
  assert.equal(reconcileInterbankState(ticked.interbank!, ticked.banking!, ticked.personalFinance).ok, true);
});
