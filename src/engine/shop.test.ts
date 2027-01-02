import assert from 'node:assert/strict';
import test from 'node:test';
import { eq, fromNumber, gt, sub, ZERO } from './bigNum';
import type { ShopInventoryEntry, ShopState } from './types';
import { advanceTick, createInitialState } from './gameEngine';
import { computeEconomy } from './economy';
import { advanceOrganizationSimulation, appointCandidate, createInitialOrganizationState, generateCandidatesForRole } from './organization';
import { getJournalIntegrity } from './regulatory/accounting';
import { getResearchPointsPerSecond } from './research';
import { BUSINESS_MAP } from './data/industries';
import { createInitialEssentialServicesState, computeEssentialServicesMetrics } from './essentialServices';
import { getEnterprise } from './workforceEnterprise';
import {
  getPersonalFundsBalance,
  postPersonalCredit,
  postPersonalDebit,
  reconcilePersonalFinance,
  PERSONAL_FUNDS_ACCOUNT,
  PLAYER_CASH_ON_HAND_ACCOUNT,
} from './finance/core';
import { openBankAccount } from './finance/banking';
import {
  createInitialShopState,
  getShopPreviewProducts,
  getShopOfferPriceUsd,
  getShopPaymentAccounts,
  hasShopEntitlement,
  hasCorporateRevenueEngine,
  requireParallelBusinessOperations,
  SHOP_OFFERS,
  SHOP_STATE_VERSION,
  CORPORATE_REVENUE_ENGINE_PRODUCT_ID,
  CORPORATE_REVENUE_ENGINE_EFFECT_ID,
  activateShopInventoryItem,
  cancelShopService,
  equipShopCosmetic,
  getShopInventoryStatus,
  getShopProduct,
  getShopTargetOptions,
  purchaseShopOffer,
  quoteShopOffer,
  reconcileShopState,
  toggleShopFavorite,
} from './shop';
import { deserializeAndMigrateState, serializeState } from './saveManager';

const TEST_BANK_ACCOUNT_CODE = 'PLAYER.DEPOSIT.000001';

function createFundedState(amountUsd = 200) {
  const createdAt = 1_800_000_000_000;
  const initial = createInitialState(createdAt);
  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'shop-test:first-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: createdAt + 1,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const credit = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'shop-test:opening-payroll',
    sourceType: 'txt-payroll',
    sourceReference: 'shop-test:payroll-fixture',
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: fromNumber(amountUsd),
    postedAt: createdAt + 2,
    description: 'Shop test payroll fixture',
  });
  assert.equal(credit.ok, true);
  assert.ok(credit.transaction);

  return {
    ...initial,
    personalFinance: credit.state,
    banking: opened.banking,
    career: initial.career
      ? { ...initial.career, personalSavings: getPersonalFundsBalance(credit.state) }
      : initial.career,
  };
}

test('Shop payment methods remain unavailable before bank onboarding and use the active bank afterward', () => {
  const initial = createInitialState(1_800_000_000_000);
  assert.deepEqual(getShopPaymentAccounts(initial), []);

  const opened = openBankAccount(initial.personalFinance, initial.banking!, {
    idempotencyKey: 'shop-first-account-choice',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: initial.createdAt + 1,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const banked = { ...initial, personalFinance: opened.personalFinance, banking: opened.banking };
  const choices = getShopPaymentAccounts(banked);
  assert.ok(choices.length > 0);
  assert.equal(choices.some((choice) => choice.accountCode === 'PLAYER.PERSONAL_FUNDS'), false);
  assert.equal(choices.some((choice) => choice.accountCode === opened.account!.ledgerAccountCode), true);
});

test('Shop quote rejects insufficient funds without mutating player or company balances', () => {
  const state = createInitialState(1_800_000_000_000);
  const beforePersonal = getPersonalFundsBalance(state.personalFinance);
  const quote = quoteShopOffer(state, 'offer-portfolio-intelligence-report', TEST_BANK_ACCOUNT_CODE);
  const purchase = purchaseShopOffer(state, 'offer-portfolio-intelligence-report', TEST_BANK_ACCOUNT_CODE);

  assert.equal(quote.ok, false);
  assert.equal(purchase.ok, false);
  assert.equal(purchase.state, state);
  assert.equal(purchase.state.personalFinance.transactions.length, state.personalFinance.transactions.length);
  assert.equal(eq(getPersonalFundsBalance(purchase.state.personalFinance), beforePersonal), true);
  assert.equal(eq(purchase.state.cash, state.cash), true);
  assert.equal(purchase.state.shop?.receipts.length ?? 0, 0);
  assert.equal(purchase.state.shop?.inventory.length ?? 0, 0);
});

test('personal Shop purchase posts one Financial Core debit and grants one immutable report receipt', () => {
  const state = createFundedState(100);
  const originalCorporateCash = state.cash;
  const initialTransactionCount = state.personalFinance.transactions.length;
  const purchase = purchaseShopOffer(state, 'offer-portfolio-intelligence-report', TEST_BANK_ACCOUNT_CODE);

  assert.equal(purchase.ok, true);
  assert.equal(purchase.duplicate, false);
  assert.ok(purchase.receipt);
  assert.equal(purchase.state.personalFinance.transactions.length, initialTransactionCount + 1);
  assert.equal(eq(purchase.state.cash, originalCorporateCash), true);
  assert.equal(purchase.state.shop?.receipts.length, 1);
  assert.equal(purchase.state.shop?.inventory.length, 1);
  assert.equal(purchase.state.shop?.inventory[0].kind, 'report');
  assert.equal(purchase.state.shop?.inventory[0].report?.title, 'Founder Portfolio Intelligence');

  const transaction = purchase.state.personalFinance.transactions.find(
    (item) => item.transactionId === purchase.receipt?.paymentTransactionId
  );
  assert.ok(transaction);
  assert.equal(transaction?.sourceType, 'shop-purchase');
  assert.equal(transaction?.direction, 'debit');
  assert.equal(transaction?.accountCode, TEST_BANK_ACCOUNT_CODE);
  assert.equal(transaction?.sourceReference, purchase.receipt?.purchaseId);
  assert.equal(eq(transaction?.amount ?? ZERO, fromNumber(30)), true);
  assert.equal(reconcilePersonalFinance(purchase.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(purchase.state.shop!, purchase.state.personalFinance).ok, true);
});

test('a replay with the same saved purchase sequence reuses the original financial posting', () => {
  const state = createFundedState(100);
  const original = purchaseShopOffer(state, 'offer-portfolio-intelligence-report', TEST_BANK_ACCOUNT_CODE);
  assert.equal(original.ok, true);

  // Simulate a replay from the same pre-purchase game snapshot while the central ledger
  // already contains the original posting. The engine timestamp and idempotency key are stable.
  const replayBase = {
    ...state,
    personalFinance: original.state.personalFinance,
    shop: createInitialShopState(),
  };
  const replay = purchaseShopOffer(replayBase, 'offer-portfolio-intelligence-report', TEST_BANK_ACCOUNT_CODE);

  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(replay.state.personalFinance.transactions.length, original.state.personalFinance.transactions.length);
  assert.equal(replay.state.shop?.receipts.length, 1);
  assert.equal(replay.state.shop?.inventory.length, 1);
  assert.equal(reconcilePersonalFinance(replay.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(replay.state.shop!, replay.state.personalFinance).ok, true);
});

test('Shop state survives full save serialization and schema-28 migration initializes an empty Shop', () => {
  const state = createFundedState(100);
  const purchase = purchaseShopOffer(state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchase.ok, true);

  const serialized = serializeState(purchase.state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored);
  assert.equal(restored?.shop?.receipts.length, 1);
  assert.equal(restored?.shop?.inventory[0].kind, 'personal_asset');
  assert.equal(reconcilePersonalFinance(restored!.personalFinance).ok, true);
  assert.equal(reconcileShopState(restored!.shop!, restored!.personalFinance).ok, true);

  const legacySchema28 = { ...serialized, schemaVersion: 28 } as Record<string, unknown>;
  delete legacySchema28.shop;
  const migrated = deserializeAndMigrateState(legacySchema28);
  assert.ok(migrated);
  assert.equal(migrated?.shop?.receipts.length, 0);
  assert.equal(migrated?.shop?.inventory.length, 0);
  assert.equal(eq(getPersonalFundsBalance(migrated!.personalFinance), getPersonalFundsBalance(purchase.state.personalFinance)), true);
  assert.equal(eq(migrated!.cash, purchase.state.cash), true);
});

test('Shop favorites are unique and toggle without creating a financial transaction', () => {
  const state = createFundedState(100);
  const added = toggleShopFavorite(state, 'offer-founder-signature-asset');
  assert.deepEqual(added.shop?.favoriteOfferIds, ['offer-founder-signature-asset']);
  const removed = toggleShopFavorite(added, 'offer-founder-signature-asset');
  assert.deepEqual(removed.shop?.favoriteOfferIds, []);
  assert.equal(removed.personalFinance.transactions.length, state.personalFinance.transactions.length);
  assert.equal(toggleShopFavorite(state, 'not-a-real-offer'), state);
});

test('permanent founder assets cannot be purchased more than once', () => {
  const state = createFundedState(200);
  const first = purchaseShopOffer(state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(first.ok, true);
  assert.equal(first.state.shop?.inventory.filter((item) => item.productId === 'founder-signature-asset').length, 1);

  const secondQuote = quoteShopOffer(first.state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(secondQuote.ok, false);
  assert.match(secondQuote.message, /already in your inventory/);

  const secondPurchase = purchaseShopOffer(first.state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(secondPurchase.ok, false);
  assert.equal(secondPurchase.state.personalFinance.transactions.length, first.state.personalFinance.transactions.length);
  assert.equal(secondPurchase.state.shop?.receipts.length, 1);
  assert.equal(reconcilePersonalFinance(secondPurchase.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(secondPurchase.state.shop!, secondPurchase.state.personalFinance).ok, true);
});


test('candidate dossier snapshots the existing role shortlist without generating duplicate candidates', () => {
  const state = createFundedState(100);
  const organization = generateCandidatesForRole(
    createInitialOrganizationState(),
    'group_ceo',
    1_800_000_000_000
  );
  const withCandidates = { ...state, organization };
  const candidateCount = organization.candidatePool.length;
  const quote = quoteShopOffer(withCandidates, 'offer-executive-candidate-dossier', TEST_BANK_ACCOUNT_CODE, 'group_ceo');
  assert.equal(quote.ok, true);

  const purchase = purchaseShopOffer(withCandidates, 'offer-executive-candidate-dossier', TEST_BANK_ACCOUNT_CODE, 'group_ceo');
  assert.equal(purchase.ok, true);
  assert.equal(purchase.state.organization?.candidatePool.length, candidateCount);
  assert.equal(purchase.state.shop?.inventory[0].report?.title, 'Executive Candidate Dossier');
  assert.ok(purchase.state.shop?.inventory[0].report?.facts.some((fact) => fact.label === 'Shortlist size'));
  assert.equal(reconcileShopState(purchase.state.shop!, purchase.state.personalFinance).ok, true);
});

test('sector outlook report is generated from canonical economic sector metrics', () => {
  const state = createFundedState(100);
  const purchase = purchaseShopOffer(state, 'offer-sector-outlook-report', TEST_BANK_ACCOUNT_CODE, 'food');
  assert.equal(purchase.ok, true);
  const report = purchase.state.shop?.inventory[0].report;
  assert.match(report?.title ?? '', /Outlook Report/);
  assert.ok(report?.facts.some((fact) => fact.label === 'Revenue / sec'));
  assert.ok(report?.facts.some((fact) => fact.label === 'Net income / sec'));
});

test('Shop training adapter uses canonical workforce investment with separate personal and corporate funding', () => {
  const base = createFundedState(100);
  const businessId = 'restaurant';
  const state = {
    ...base,
    cash: fromNumber(50_000),
    businesses: {
      ...base.businesses,
      [businessId]: { owned: 1, level: 1, branches: 1 },
    },
  };
  const originalPersonal = getPersonalFundsBalance(state.personalFinance);
  const originalCorporate = state.cash;
  const quote = quoteShopOffer(state, 'offer-workforce-skill-program', TEST_BANK_ACCOUNT_CODE, businessId);
  assert.equal(quote.ok, true);
  assert.equal(quote.ok && eq(quote.quote.companyCost ?? ZERO, fromNumber(15_000)), true);

  const purchase = purchaseShopOffer(state, 'offer-workforce-skill-program', TEST_BANK_ACCOUNT_CODE, businessId);
  assert.equal(purchase.ok, true);
  assert.equal(eq(sub(originalPersonal, getPersonalFundsBalance(purchase.state.personalFinance)), fromNumber(50)), true);
  assert.equal(eq(sub(originalCorporate, purchase.state.cash), fromNumber(15_000)), true);
  const training = getEnterprise(purchase.state).trainingPrograms.find((record) => record.sourcePurchaseId === purchase.receipt?.purchaseId);
  assert.ok(training);
  const service = purchase.state.shop?.inventory[0].service;
  assert.equal(service?.kind, 'training');
  assert.equal(service?.kind === 'training' ? service.workforceRecordId : '', training?.id);
  assert.equal(reconcilePersonalFinance(purchase.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(purchase.state.shop!, purchase.state.personalFinance).ok, true);

  const replayBase = {
    ...state,
    cash: purchase.state.cash,
    personalFinance: purchase.state.personalFinance,
    workforceManagement: purchase.state.workforceManagement,
  };
  const replay = purchaseShopOffer(replayBase, 'offer-workforce-skill-program', TEST_BANK_ACCOUNT_CODE, businessId);
  assert.equal(replay.ok, true);
  assert.equal(replay.duplicate, true);
  assert.equal(eq(replay.state.cash, purchase.state.cash), true);
  assert.equal(replay.state.personalFinance.transactions.length, purchase.state.personalFinance.transactions.length);
  assert.equal(getEnterprise(replay.state).trainingPrograms.length, getEnterprise(purchase.state).trainingPrograms.length);
});

test('resilience protocol affects canonical sector continuity only while the simulation-time contract is active', () => {
  const base = createFundedState(500);
  const businessId = 'restaurant';
  const state = {
    ...base,
    businesses: {
      ...base.businesses,
      [businessId]: { owned: 1, level: 1, branches: 1 },
    },
    essentialServices: createInitialEssentialServicesState(true),
  };
  const before = computeEssentialServicesMetrics(state).businessContinuity.food;
  assert.ok(before < 1);
  const eligible = getShopTargetOptions(state, {
    id: 'resilience-protocol',
    categoryId: 'protection_resilience',
    name: 'Operational Resilience Protocol',
    description: 'test',
    kind: 'service',
    effectId: 'protection.resilience_protocol',
    targetPolicy: 'owned_sector',
  });
  assert.ok(eligible.some((option) => option.id === 'food'));
  const purchase = purchaseShopOffer(state, 'offer-resilience-protocol', TEST_BANK_ACCOUNT_CODE, 'food');
  assert.equal(purchase.ok, true);
  const activeContinuity = computeEssentialServicesMetrics(purchase.state).businessContinuity.food;
  assert.equal(activeContinuity, Math.min(1, before + 0.05));
  const purchasedItem = purchase.state.shop!.inventory[0];
  const cancelled = cancelShopService(purchase.state, purchasedItem.id);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.state.shop?.inventory[0].status, 'CANCELLED');
  assert.equal(getShopInventoryStatus(cancelled.state.shop!.inventory[0], 0), 'CANCELLED');
  assert.equal(computeEssentialServicesMetrics(cancelled.state).businessContinuity.food, before);
  assert.equal(reconcilePersonalFinance(cancelled.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(cancelled.state.shop!, cancelled.state.personalFinance).ok, true);
  assert.equal(quoteShopOffer(cancelled.state, 'offer-resilience-protocol', TEST_BANK_ACCOUNT_CODE, 'food').ok, true);
  const contract = purchase.state.shop!.inventory[0].service;
  assert.equal(contract?.kind, 'resilience');
  if (contract?.kind !== 'resilience') throw new Error('Resilience service receipt missing.');
  const expiredState = {
    ...purchase.state,
    worldTime: { ...purchase.state.worldTime, elapsedSeconds: contract.expiresAtWorldSeconds },
  };
  assert.equal(computeEssentialServicesMetrics(expiredState).businessContinuity.food, before);
  assert.equal(getShopInventoryStatus(purchase.state.shop!.inventory[0], contract.expiresAtWorldSeconds), 'EXPIRED');
  assert.equal(eq(purchase.state.cash, state.cash), true);
});

test('founder cosmetic equips the executive profile emblem and restores the previous emblem on unequip', () => {
  const state = createFundedState(200);
  const originalEmblem = state.playerProfile?.emblem ?? 'crown';
  const purchase = purchaseShopOffer(state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchase.ok, true);
  const item = purchase.state.shop!.inventory.find((entry) => entry.cosmeticId === 'signature_crest');
  assert.ok(item);

  const equipped = equipShopCosmetic(purchase.state, item!.id);
  assert.equal(equipped.shop?.equippedCosmeticId, 'signature_crest');
  assert.equal(equipped.playerProfile?.emblem, 'signature_crest');
  const restored = deserializeAndMigrateState(serializeState(equipped));
  assert.equal(restored?.shop?.equippedCosmeticId, 'signature_crest');
  assert.equal(restored?.shop?.previousEmblem, originalEmblem);

  const unequipped = equipShopCosmetic(equipped, null);
  assert.equal(unequipped.shop?.equippedCosmeticId, undefined);
  assert.equal(unequipped.playerProfile?.emblem, originalEmblem);
});


test('Chrono Boost advances the exact same canonical engine path as thirty ordinary two-second ticks', () => {
  const base = createFundedState(200);
  const purchase = purchaseShopOffer(base, 'offer-chrono-boost', TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchase.ok, true);
  assert.equal(purchase.state.shop?.inventory[0].service?.kind, 'chrono_boost');

  let ordinary = purchase.state;
  for (let index = 0; index < 30; index += 1) ordinary = advanceTick(ordinary, 2);

  const activated = activateShopInventoryItem(
    purchase.state,
    purchase.state.shop!.inventory[0].id,
    advanceTick
  );
  assert.equal(activated.ok, true, activated.message);
  assert.equal(activated.state.worldTime.elapsedSeconds, ordinary.worldTime.elapsedSeconds);
  assert.equal(eq(activated.state.cash, ordinary.cash), true);
  assert.equal(eq(activated.state.lifetimeEarned, ordinary.lifetimeEarned), true);
  assert.equal(eq(activated.state.lifetimeNetProfit, ordinary.lifetimeNetProfit), true);
  assert.deepEqual(activated.state.supplyChain, ordinary.supplyChain);
  assert.deepEqual(activated.state.capitalMarkets, ordinary.capitalMarkets);
  assert.equal(activated.state.shop?.inventory[0].status, 'COMPLETED');
  assert.equal(
    activated.state.shop?.inventory[0].service?.kind === 'chrono_boost'
      ? activated.state.shop.inventory[0].service.secondsAdvanced
      : undefined,
    60
  );

  const replay = activateShopInventoryItem(activated.state, activated.state.shop!.inventory[0].id, advanceTick);
  assert.equal(replay.ok, false);
  assert.equal(replay.state, activated.state);
});

test('R&D Acceleration uses the active project, charges only the company lab operating cost, and posts a balanced journal', () => {
  const base = createFundedState(200);
  const state = {
    ...base,
    cash: fromNumber(1_000_000_000),
    essentialServices: {
      ...base.essentialServices,
      enabled: true,
      population: ZERO,
      governmentBudget: fromNumber(1_000_000_000),
      facilities: {
        ...base.essentialServices.facilities,
        electricity: { facilities: 1, condition: 1, reserves: 0 },
        clean_water: { facilities: 1, condition: 1, reserves: 0 },
        communications: { facilities: 1, condition: 1, reserves: 0 },
      },
    },
    businesses: {
      food_factory: { owned: 1, level: 1, branches: 1 },
    },
    research: {
      ...base.research,
      facilities: { basicLab: 1, advancedLab: 0, quantumLab: 0 },
      activeResearch: { nodeId: 'core_diagnostics', progress: ZERO },
    },
  };
  assert.equal(gt(getResearchPointsPerSecond(state, computeEconomy(state)), ZERO), true);

  const quote = quoteShopOffer(state, 'offer-research-acceleration', TEST_BANK_ACCOUNT_CODE, 'core_diagnostics');
  if (!quote.ok) throw new Error(quote.message);
  assert.equal(quote.ok, true);
  assert.equal(eq(quote.quote.companyCost ?? ZERO, fromNumber(12.5)), true);

  const originalPersonal = getPersonalFundsBalance(state.personalFinance);
  const originalCorporate = state.cash;
  const purchase = purchaseShopOffer(state, 'offer-research-acceleration', TEST_BANK_ACCOUNT_CODE, 'core_diagnostics');
  assert.equal(purchase.ok, true);
  assert.equal(eq(getPersonalFundsBalance(purchase.state.personalFinance), sub(originalPersonal, fromNumber(75))), true);
  assert.equal(eq(purchase.state.cash, originalCorporate), true);

  const item = purchase.state.shop!.inventory[0];
  const activated = activateShopInventoryItem(purchase.state, item.id);
  assert.equal(activated.ok, true, activated.message);
  assert.equal(eq(activated.state.cash, sub(originalCorporate, fromNumber(12.5))), true);
  assert.equal(
    activated.state.research.completedResearch.includes('core_diagnostics') ||
      (activated.state.research.activeResearch?.nodeId === 'core_diagnostics' &&
        activated.state.research.activeResearch.progress.m > 0),
    true
  );
  assert.equal(activated.state.shop?.inventory[0].status, 'COMPLETED');
  assert.ok(activated.state.corporateRegistry.journalEntries.some(
    (entry) => entry.transactionId === 'shop-rnd-acceleration:' + item.purchaseId
  ));
  assert.deepEqual(getJournalIntegrity(activated.state.corporateRegistry).invalidEntries, []);
});

test('Automation Capacity License increases only executive review cadence and expires on simulation time', () => {
  const base = createFundedState(200);
  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1_800_000_000_000);
  const candidate = generated.candidatePool[0];
  const organizationState = {
    ...base,
    cash: fromNumber(1_000_000),
    organization: generated,
  };
  const appointment = appointCandidate(
    organizationState,
    {
      totalBusinessesOwned: 1,
      netIncomePerSec: fromNumber(100),
      finance: { totalRevenuePerSec: fromNumber(1_000) },
    } as unknown as import('./types').EconomicSummary,
    'group_ceo',
    candidate.id,
    1_800_000_001_000
  );
  assert.equal(appointment.ok, true);
  const eligible = {
    ...appointment.state,
    worldTime: { ...appointment.state.worldTime, elapsedSeconds: 0 },
  };
  const target = getShopTargetOptions(eligible, getShopProduct('automation-capacity-license')!)
    .find((option) => option.id === 'player-parent-entity');
  assert.ok(target);

  const purchase = purchaseShopOffer(
    eligible,
    'offer-automation-capacity-license',
    TEST_BANK_ACCOUNT_CODE,
    'player-parent-entity'
  );
  assert.equal(purchase.ok, true);
  const item = purchase.state.shop!.inventory[0];
  assert.equal(item.service?.kind, 'automation_capacity');
  assert.equal(getShopInventoryStatus(item, 0), 'ACTIVE');
  assert.equal(getShopInventoryStatus(item, 7 * 24 * 60 * 60), 'EXPIRED');

  const licensedReview = advanceOrganizationSimulation(purchase.state, computeEconomy(purchase.state), 10_800);
  const unlicensedState = {
    ...purchase.state,
    shop: createInitialShopState(),
  };
  const normalReview = advanceOrganizationSimulation(unlicensedState, computeEconomy(unlicensedState), 10_800);
  assert.equal(licensedReview.reviewed, true);
  assert.equal(normalReview.reviewed, false);
  assert.equal(licensedReview.organization.nextDecisionAtSeconds, 21_600);
  assert.equal(normalReview.organization.nextDecisionAtSeconds, 21_600);
});

test('cancelling Automation Capacity immediately restores normal executive review cadence and preserves its paid receipt', () => {
  const base = createFundedState(200);
  const generated = generateCandidatesForRole(createInitialOrganizationState(), 'group_ceo', 1_800_000_000_000);
  const candidate = generated.candidatePool[0];
  const organizationState = { ...base, cash: fromNumber(1_000_000), organization: generated };
  const appointment = appointCandidate(
    organizationState,
    { totalBusinessesOwned: 1, netIncomePerSec: fromNumber(100), finance: { totalRevenuePerSec: fromNumber(1_000) } } as unknown as import('./types').EconomicSummary,
    'group_ceo', candidate.id, 1_800_000_001_000
  );
  assert.equal(appointment.ok, true);
  const eligible = { ...appointment.state, worldTime: { ...appointment.state.worldTime, elapsedSeconds: 0 } };
  const purchase = purchaseShopOffer(eligible, 'offer-automation-capacity-license', TEST_BANK_ACCOUNT_CODE, 'player-parent-entity');
  assert.equal(purchase.ok, true);
  const item = purchase.state.shop!.inventory[0];
  const cancelled = cancelShopService(purchase.state, item.id);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.state.shop!.inventory[0].status, 'CANCELLED');
  assert.equal(cancelled.state.shop!.receipts.length, 1);
  assert.equal(cancelled.state.personalFinance.transactions.length, purchase.state.personalFinance.transactions.length);
  const review = advanceOrganizationSimulation(cancelled.state, computeEconomy(cancelled.state), 10_800);
  assert.equal(review.reviewed, false);
  assert.equal(review.organization.nextDecisionAtSeconds, 21_600);
  assert.equal(reconcilePersonalFinance(cancelled.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(cancelled.state.shop!, cancelled.state.personalFinance).ok, true);
});

test('expired Automation Capacity restores the normal six-hour review boundary without one extra accelerated cycle', () => {
  const base = createFundedState(200);
  const license: import('./types').ShopInventoryEntry = {
    id: 'shop-item:shop-1',
    purchaseId: 'shop-1',
    productId: 'automation-capacity-license',
    offerId: 'offer-automation-capacity-license',
    categoryId: 'automation_ai',
    name: 'Automation Capacity License',
    description: 'Timed executive review capacity.',
    kind: 'service',
    acquiredAtWorldSeconds: 500,
    status: 'ACTIVE',
    target: { type: 'COMPANY', id: 'player-parent-entity' },
    service: {
      kind: 'automation_capacity',
      startsAtWorldSeconds: 500,
      expiresAtWorldSeconds: 605_300,
      reviewIntervalSeconds: 10_800,
    },
  };
  const state = {
    ...base,
    worldTime: { ...base.worldTime, elapsedSeconds: 605_300 },
    organization: {
      ...createInitialOrganizationState(),
      simulatedSeconds: 604_800,
      nextDecisionAtSeconds: 615_600,
    },
    shop: { ...createInitialShopState(), inventory: [license] },
  };

  const afterExpiry = advanceOrganizationSimulation(state, computeEconomy(state), 10_000);
  assert.equal(afterExpiry.reviewed, false);
  assert.equal(afterExpiry.organization.nextDecisionAtSeconds, 626_400);

  const nextStepState = {
    ...state,
    worldTime: { ...state.worldTime, elapsedSeconds: 615_300 },
    organization: afterExpiry.organization,
  };
  const nextStep = advanceOrganizationSimulation(nextStepState, computeEconomy(nextStepState), 1_000);
  assert.equal(nextStep.reviewed, false);
  assert.equal(nextStep.organization.nextDecisionAtSeconds, 626_400);
});

test('Workforce Scout adds five idempotent candidates to an approved vacancy without hiring or debiting corporate cash', () => {
  const base = createFundedState(200);
  const state = {
    ...base,
    businesses: {
      ...base.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    },
    workforce: {
      ...base.workforce,
      assignments: {
        ...base.workforce.assignments,
        restaurant: { general_manager: ZERO },
      },
    },
  };
  const target = getShopTargetOptions(state, getShopProduct('workforce-scout-service')!)
    .find((option) => option.id.startsWith('restaurant::'));
  assert.ok(target);
  const originalCorporate = state.cash;
  const originalPersonal = getPersonalFundsBalance(state.personalFinance);
  const purchase = purchaseShopOffer(
    state,
    'offer-workforce-scout-service',
    TEST_BANK_ACCOUNT_CODE,
    target!.id
  );
  assert.equal(purchase.ok, true, purchase.message);
  assert.equal(eq(purchase.state.cash, originalCorporate), true);
  assert.equal(eq(getPersonalFundsBalance(purchase.state.personalFinance), sub(originalPersonal, fromNumber(90))), true);
  const service = purchase.state.shop?.inventory[0].service;
  assert.equal(service?.kind, 'workforce_sourcing');
  if (service?.kind !== 'workforce_sourcing') throw new Error('Workforce Scout fulfilment missing.');
  assert.equal(service.candidateIds.length, 5);
  const enterprise = getEnterprise(purchase.state);
  const generated = enterprise.candidates.filter((candidate) => service.candidateIds.includes(candidate.id));
  assert.equal(generated.length, 5);
  assert.ok(generated.every((candidate) =>
    candidate.sourcePurchaseId === purchase.receipt?.purchaseId && candidate.stage === 'sourced'
  ));
  assert.equal(enterprise.candidates.some((candidate) => candidate.stage === 'hired'), false);
  assert.equal(reconcilePersonalFinance(purchase.state.personalFinance).ok, true);
  assert.equal(reconcileShopState(purchase.state.shop!, purchase.state.personalFinance).ok, true);

  const replayBase = {
    ...state,
    personalFinance: purchase.state.personalFinance,
    workforceManagement: purchase.state.workforceManagement,
    shop: createInitialShopState(),
  };
  const replay = purchaseShopOffer(replayBase, 'offer-workforce-scout-service', TEST_BANK_ACCOUNT_CODE, target!.id);
  assert.equal(replay.ok, true, replay.message);
  assert.equal(replay.duplicate, true);
  assert.equal(getEnterprise(replay.state).candidates.length, enterprise.candidates.length);
  const restored = deserializeAndMigrateState(serializeState(purchase.state));
  assert.ok(restored);
  assert.equal(
    getEnterprise(restored!).candidates.filter((candidate) => candidate.sourcePurchaseId === purchase.receipt?.purchaseId).length,
    5
  );
});

test('Corporate Revenue & Economics Engine is purchasable at $23,500 through canonical Personal Savings checkout', () => {
  const offerId = 'offer-corporate-revenue-economics-engine';
  const product = getShopProduct(CORPORATE_REVENUE_ENGINE_PRODUCT_ID);
  const state = createFundedState(30_000);
  const savingsBefore = getPersonalFundsBalance(state.personalFinance);
  const corporateCashBefore = state.cash;

  assert.ok(product);
  assert.equal(product?.kind, 'entitlement');
  assert.equal(product?.releaseStatus, 'AVAILABLE');
  assert.equal(product?.payerPolicy, 'PERSONAL_SAVINGS');
  assert.equal(product?.entitlement?.scope, 'PLAYER');
  assert.equal(product?.entitlement?.license, 'PERMANENT');
  assert.equal(getShopPreviewProducts().some((entry) => entry.id === CORPORATE_REVENUE_ENGINE_PRODUCT_ID), false);
  assert.equal(SHOP_OFFERS.some((offer) => offer.id === offerId && offer.productId === CORPORATE_REVENUE_ENGINE_PRODUCT_ID), true);
  assert.equal(getShopOfferPriceUsd(CORPORATE_REVENUE_ENGINE_PRODUCT_ID), 23_500);
  assert.equal(hasCorporateRevenueEngine(state), false);
  assert.equal(requireParallelBusinessOperations(state).ok, false);

  const quote = quoteShopOffer(state, offerId, TEST_BANK_ACCOUNT_CODE);
  assert.equal(quote.ok, true, quote.ok ? '' : quote.message);
  if (!quote.ok) return;
  assert.equal(eq(quote.quote.amount, fromNumber(23_500)), true);

  const purchase = purchaseShopOffer(state, offerId, TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchase.ok, true, purchase.message);
  assert.ok(purchase.receipt);
  assert.equal(eq(purchase.receipt!.amount, fromNumber(23_500)), true);
  assert.equal(purchase.receipt?.payerAccountCode, TEST_BANK_ACCOUNT_CODE);
  assert.equal(eq(getPersonalFundsBalance(purchase.state.personalFinance), sub(savingsBefore, fromNumber(23_500))), true);
  assert.equal(eq(purchase.state.cash, corporateCashBefore), true);
  assert.equal(purchase.state.personalFinance.transactions.length, state.personalFinance.transactions.length + 1);
  assert.equal(purchase.state.shop?.receipts.length, 1);
  assert.equal(purchase.state.shop?.inventory.length, 1);
  assert.equal(hasCorporateRevenueEngine(purchase.state), true);
  assert.equal(requireParallelBusinessOperations(purchase.state).ok, true);

  const duplicateQuote = quoteShopOffer(purchase.state, offerId, TEST_BANK_ACCOUNT_CODE);
  assert.equal(duplicateQuote.ok, false);
});

test('Personal Savings payer policy excludes Cash on Hand and Corporate Cash', () => {
  const base = createFundedState(120);
  const cashCredit = postPersonalCredit(base.personalFinance, {
    idempotencyKey: 'shop-test:cash-on-hand',
    sourceType: 'txt-payroll',
    sourceReference: 'shop-test:cash-on-hand',
    amount: fromNumber(20),
    postedAt: base.lastSavedTimestamp,
    description: 'Personal cash test credit',
    personalAccountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
  });
  assert.equal(cashCredit.ok, true);
  const state = { ...base, personalFinance: cashCredit.state };
  const allPersonalAccounts = getShopPaymentAccounts(state);
  const savingsAccounts = getShopPaymentAccounts(state, 'PERSONAL_SAVINGS');
  assert.ok(allPersonalAccounts.some((account) => account.accountCode === PLAYER_CASH_ON_HAND_ACCOUNT));
  assert.equal(savingsAccounts.some((account) => account.accountCode === PLAYER_CASH_ON_HAND_ACCOUNT), false);
  assert.ok(savingsAccounts.some((account) => account.accountCode === TEST_BANK_ACCOUNT_CODE));
  assert.equal(savingsAccounts.some((account) => account.accountCode === 'CORPORATE.CASH'), false);
});

test('player-wide permanent entitlement survives save restore and company changes', () => {
  const base = createFundedState(250);
  const purchaseId = 'shop-1';
  const debit = postPersonalDebit(base.personalFinance, {
    idempotencyKey: 'shop-purchase:' + purchaseId,
    sourceType: 'shop-purchase',
    sourceReference: purchaseId,
    amount: fromNumber(90),
    postedAt: base.lastSavedTimestamp,
    description: 'Shop purchase: Corporate Revenue & Economics Engine',
    personalAccountCode: TEST_BANK_ACCOUNT_CODE,
    counterAccountCode: 'EXPENSE.PERSONAL_SHOP_PURCHASES',
  });
  assert.equal(debit.ok, true);
  assert.ok(debit.transaction);
  const item: ShopInventoryEntry = {
    id: 'shop-item:' + purchaseId,
    purchaseId,
    productId: CORPORATE_REVENUE_ENGINE_PRODUCT_ID,
    offerId: 'offer-corporate-revenue-economics-engine',
    categoryId: 'corporate_capabilities',
    name: 'Corporate Revenue & Economics Engine',
    description: 'Permanent player capability.',
    kind: 'entitlement',
    acquiredAtWorldSeconds: 0,
    status: 'OWNED',
    entitlement: {
      effectId: CORPORATE_REVENUE_ENGINE_EFFECT_ID,
      productVersion: 1,
      scope: 'PLAYER',
      license: 'PERMANENT',
      grantedAtWorldSeconds: 0,
    },
  };
  const receipt: ShopState['receipts'][number] = {
    purchaseId,
    idempotencyKey: 'shop-purchase:' + purchaseId,
    offerId: 'offer-corporate-revenue-economics-engine',
    productId: CORPORATE_REVENUE_ENGINE_PRODUCT_ID,
    productName: 'Corporate Revenue & Economics Engine',
    quantity: 1,
    amount: fromNumber(90),
    currency: 'USD',
    payerAccountCode: TEST_BANK_ACCOUNT_CODE,
    paymentTransactionId: debit.transaction!.transactionId,
    purchasedAtWorldSeconds: 0,
    status: 'COMPLETED',
  };
  const shop: ShopState = {
    version: SHOP_STATE_VERSION,
    nextPurchaseSequence: 2,
    inventory: [item],
    receipts: [receipt],
    favoriteOfferIds: [],
  };
  const purchased = { ...base, personalFinance: debit.state, shop };
  assert.equal(reconcilePersonalFinance(purchased.personalFinance).ok, true);
  assert.equal(reconcileShopState(shop, purchased.personalFinance).ok, true);
  assert.equal(hasShopEntitlement(purchased, CORPORATE_REVENUE_ENGINE_PRODUCT_ID), true);
  assert.equal(hasCorporateRevenueEngine(purchased), true);
  assert.equal(requireParallelBusinessOperations(purchased).ok, true);
  const restored = deserializeAndMigrateState(serializeState(purchased));
  assert.ok(restored);
  assert.equal(restored?.shop?.version, SHOP_STATE_VERSION);
  assert.equal(hasCorporateRevenueEngine(restored!), true);
  const changedPortfolio = {
    ...restored!,
    businesses: { ...restored!.businesses, restaurant: { owned: 3, level: 1, branches: 3 } },
  };
  assert.equal(hasCorporateRevenueEngine(changedPortfolio), true);
  assert.equal(reconcileShopState(changedPortfolio.shop!, changedPortfolio.personalFinance).ok, true);
});

test('Shop v1 state migrates to v2 without dropping existing inventory or receipts', () => {
  const state = createFundedState(100);
  const purchase = purchaseShopOffer(state, 'offer-founder-signature-asset', TEST_BANK_ACCOUNT_CODE);
  assert.equal(purchase.ok, true);
  const serialized = serializeState(purchase.state);
  const legacyShop = { ...serialized.shop!, version: 1 };
  const restored = deserializeAndMigrateState({ ...serialized, shop: legacyShop });
  assert.ok(restored);
  assert.equal(restored?.shop?.version, SHOP_STATE_VERSION);
  assert.equal(restored?.shop?.inventory.length, 1);
  assert.equal(restored?.shop?.receipts.length, 1);
});
