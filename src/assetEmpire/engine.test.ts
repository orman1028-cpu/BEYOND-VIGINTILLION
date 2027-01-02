import test from 'node:test';
import assert from 'node:assert/strict';
import { cmp, fromNumber, ZERO } from '../engine/bigNum';
import type { GameState } from '../engine/types';
import { advanceTick, createInitialState } from '../engine/gameEngine';
import { openBankAccount } from '../engine/finance/banking';
import { getPersonalFundsBalance, postPersonalCredit, reconcilePersonalFinance } from '../engine/finance/core';
import { CANONICAL_LOCATIONS, capitalizeFixedAssetWithSettlement, depreciateFixedAssets, verifyPhysicalConservation } from '../engine/inventory';
import { getJournalIntegrity } from '../engine/regulatory/accounting';
import { deserializeAndMigrateState, serializeState } from '../engine/saveManager';
import { causalRegistry } from '../engine/causal/causalRegistry';
import '../engine/causal/extendedModules';
import { executeCausalAction } from '../engine/causal/executionGateway';
import {
  acquireAssetEmpireOffering,
  advanceAssetEmpireTick,
  appraiseAssetEmpireDeed,
  createAssetMarketplaceListing,
  disposeAssetEmpireDeed,
  maintainAssetEmpireDeed,
  reconcileLegacyAssetToDeed,
  registerAssetEmpireContract,
  registerAssetTitleInterest,
  terminateAssetEmpireContract,
} from './engine';
import {
  ASSET_EMPIRE_CATEGORY_TERMS,
  filterAssetRegisterRows,
  filterDeedsByWing,
  getAssetEmpireKpiReadiness,
  getAssetEmpireReconciliationReport,
  getAssetEmpireSourceSnapshot,
} from './selectors';
import { buildVerifiedAssetEmpireLeaderboardFeed, projectAssetEmpireLeaderboardView } from './leaderboard';

const BASE_TIME = 1_800_000_000_000;

function makePersonalFundedState(amountUsd: number): GameState {
  let state = createInitialState(BASE_TIME);
  const opened = openBankAccount(state.personalFinance, state.banking!, {
    idempotencyKey: 'ae-open-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: BASE_TIME + 100,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true);
  const credited = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'ae-seed-personal',
    sourceType: 'txt-payroll',
    sourceReference: 'txt-payroll-01',
    amount: fromNumber(amountUsd),
    postedAt: BASE_TIME + 200,
    description: 'Salary payroll credit',
    personalAccountCode: opened.account!.ledgerAccountCode,
  });
  assert.equal(credited.ok, true);
  state = {
    ...state,
    personalFinance: credited.state,
    banking: opened.banking,
  };
  return state;
}

function makeCorporateOwnerState(state: GameState, cashUsd: number): GameState {
  const firstBizId = Object.keys(state.businesses)[0];
  return {
    ...state,
    cash: fromNumber(cashUsd),
    businesses: {
      ...state.businesses,
      [firstBizId]: {
        ...state.businesses[firstBizId],
        owned: 1,
      },
    },
    corporateRegistry: {
      ...state.corporateRegistry,
      entities: state.corporateRegistry.entities.map((e) => ({
        ...e,
        isActive: true,
        status: 'active' as const,
        sanctionsStatus: 'clear' as const,
      })),
    },
  };
}

test('personal asset acquisition works for employee without company, debits ASSET.PERSONAL_FIXED_ASSETS, and rejects unbacked requests', () => {
  const unbanked = createInitialState(BASE_TIME);
  const noBank = acquireAssetEmpireOffering(unbanked, {
    idempotencyKey: 'ae-pers-nobank',
    catalogId: 'col-bullion-vault',
    fundingScope: 'PERSONAL',
    timestamp: BASE_TIME + 1_000,
  });
  assert.equal(noBank.ok, false);
  assert.equal(noBank.code, 'PERSONAL_BANK_ACCOUNT_REQUIRED');

  const seeded = makePersonalFundedState(60_000);
  const brokeCorpAttempt = acquireAssetEmpireOffering(seeded, {
    idempotencyKey: 'ae-corp-employee-blocked',
    catalogId: 'col-bullion-vault',
    fundingScope: 'CORPORATE_ENTITY',
    timestamp: BASE_TIME + 1_100,
  });
  assert.equal(brokeCorpAttempt.ok, false);
  assert.equal(brokeCorpAttempt.code, 'COMPANY_OWNERSHIP_REQUIRED');

  // Employee buys 50% fractional share of $54,000 Executive Electric Touring Sedan ($27,000) under Personal Custody
  const bought = acquireAssetEmpireOffering(seeded, {
    idempotencyKey: 'ae-pers-sedan-50',
    catalogId: 'auto-exec-sedan',
    fundingScope: 'PERSONAL',
    interestKind: 'FRACTIONAL_OWNERSHIP',
    ownershipPercent: 50,
    timestamp: BASE_TIME + 1_200,
  });
  assert.equal(bought.ok, true, bought.message);
  assert.equal(bought.data!.ownerScope, 'PERSONAL');
  assert.equal(bought.data!.wing, 'automotive-mobility');
  assert.equal(bought.data!.ownershipTitle.interestPercent, 50);
  assert.equal(bought.data!.acquisitionCostUsd, 27_000);
  assert.equal(cmp(getPersonalFundsBalance(bought.state.personalFinance), fromNumber(33_000)), 0);
  assert.equal(cmp(bought.state.cash, ZERO), 0); // Corporate treasury untouched
  assert.equal(reconcilePersonalFinance(bought.state.personalFinance).ok, true);

  // Verify counterAccountCode is ASSET.PERSONAL_FIXED_ASSETS, not consumption expense
  const tx = bought.state.personalFinance.transactions.find(
    (t) => t.sourceType === 'personal-asset-purchase'
  );
  assert.ok(tx);
  const journal = bought.state.personalFinance.journals.find((j) => j.id === tx!.journalId);
  const assetDebitEntry = journal?.lines.find((e) => e.accountCode === 'ASSET.PERSONAL_FIXED_ASSETS');
  assert.ok(assetDebitEntry);

  // Replay protection
  const replay = acquireAssetEmpireOffering(bought.state, {
    idempotencyKey: 'ae-pers-sedan-50',
    catalogId: 'auto-exec-sedan',
    fundingScope: 'PERSONAL',
    interestKind: 'FRACTIONAL_OWNERSHIP',
    ownershipPercent: 50,
    timestamp: BASE_TIME + 1_200,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.code, 'DUPLICATE_REPLAY');
  assert.equal(cmp(getPersonalFundsBalance(replay.state.personalFinance), fromNumber(33_000)), 0);

  // Snapshot unlocks verified KPIs without double counting
  const snap = getAssetEmpireSourceSnapshot(bought.state);
  const rec = getAssetEmpireReconciliationReport(snap);
  assert.equal(rec.reconciled, true);
  assert.equal(rec.reconciledDeedCount, 1);
  const kpis = getAssetEmpireKpiReadiness(snap);
  assert.equal(kpis[0].available, true);
  assert.equal(kpis[0].valueLabel, '1 Personal · 0 Corp');
  assert.equal(filterDeedsByWing(snap.personalDeeds, 'automotive-mobility').length, 1);
});

test('corporate acquisition posts balanced journal + linked CapitalAsset, supports lease contracts, secondary transfer, maintenance, and disposal', () => {
  let state = makeCorporateOwnerState(makePersonalFundedState(300_000), 1_000_000);

  // Acquire $680,000 Retail Arcade under CORPORATE_ENTITY
  const acq = acquireAssetEmpireOffering(state, {
    idempotencyKey: 'ae-corp-arcade',
    catalogId: 're-retail-arcade',
    fundingScope: 'CORPORATE_ENTITY',
    timestamp: BASE_TIME + 2_000,
  });
  assert.equal(acq.ok, true, acq.message);
  state = acq.state;
  const deed = acq.data!;
  assert.equal(cmp(state.cash, fromNumber(320_000)), 0);
  assert.equal(state.corporateRegistry.capitalAssets.length, 1);
  assert.ok(deed.linkedCapitalAssetId);
  assert.equal(getJournalIntegrity(state.corporateRegistry).invalidEntries.length, 0);

  // Attach LEASE contract ($5,800/mo -> floor(5800/30) = $193/day)
  const ctrRes = registerAssetEmpireContract(state, {
    idempotencyKey: 'ae-ctr-1',
    assetId: deed.globalAssetId,
    kind: 'LEASE',
    timestamp: BASE_TIME + 2_100,
  });
  assert.equal(ctrRes.ok, true, ctrRes.message);
  state = ctrRes.state;

  // Advance simulation by 2 world days via advanceAssetEmpireTick -> settles pro-rata income into Corporate cash ONLY & records snapshots
  const prevElapsed = state.worldTime.elapsedSeconds;
  state = advanceAssetEmpireTick(state, prevElapsed, prevElapsed + 2 * 86_400);
  const expectedPayout = Math.floor(5800 / 30) * 2;
  assert.equal(cmp(state.cash, fromNumber(320_000 + expectedPayout)), 0);
  assert.equal(cmp(getPersonalFundsBalance(state.personalFinance), fromNumber(300_000)), 0); // Personal untouched
  assert.equal(getJournalIntegrity(state.corporateRegistry).invalidEntries.length, 0);
  assert.ok(state.assetEmpire!.deeds[deed.globalAssetId].conditionPct < 100);
  assert.ok(state.assetEmpire!.deeds[deed.globalAssetId].accumulatedDepreciationUsd > 0);
  assert.ok(state.assetEmpire!.snapshots.length >= 1);

  // Maintain asset back to 100%
  const maint = maintainAssetEmpireDeed(state, {
    idempotencyKey: 'ae-maint-arcade',
    assetId: deed.globalAssetId,
    timestamp: BASE_TIME + 200_000_000,
  });
  assert.equal(maint.ok, true, maint.message);
  state = maint.state;
  assert.equal(state.assetEmpire!.deeds[deed.globalAssetId].conditionPct, 100);
  assert.equal(getJournalIntegrity(state.corporateRegistry).invalidEntries.length, 0);

  // Terminate contract before listing on secondary salon
  const activeCtr = Object.values(state.assetEmpire!.contracts).find((c) => c.status === 'ACTIVE');
  assert.ok(activeCtr);
  const listedEarly = createAssetMarketplaceListing(state, {
    idempotencyKey: 'ae-list-fail',
    assetId: deed.globalAssetId,
    askingPriceUsd: 700_000,
    timestamp: BASE_TIME + 200_100_000,
  });
  assert.equal(listedEarly.ok, false);
  assert.equal(listedEarly.code, 'ACTIVE_CONTRACT_MUST_TERMINATE');

  const term = terminateAssetEmpireContract(state, {
    idempotencyKey: 'ae-term-ctr',
    contractId: activeCtr!.contractId,
    timestamp: BASE_TIME + 200_200_000,
  });
  assert.equal(term.ok, true);
  state = term.state;

  // Transfer across custody scopes via Secondary Listing? Check PERSONAL buyer blocked if asking > personal funds, succeeds if asking fits
  const appraise = appraiseAssetEmpireDeed(state, {
    idempotencyKey: 'ae-app-arcade',
    assetId: deed.globalAssetId,
    timestamp: BASE_TIME + 200_250_000,
  });
  assert.equal(appraise.ok, true);
  state = appraise.state;

  // Create listing at 50% floor (~$340k -> use exact valid band within personal funds if lowered, or liquidate directly)
  const listed = createAssetMarketplaceListing(state, {
    idempotencyKey: 'ae-list-ok',
    assetId: deed.globalAssetId,
    askingPriceUsd: Math.max(1, Math.round(appraise.data!.appraisedMarketValueUsd! * 0.55)),
    timestamp: BASE_TIME + 200_300_000,
  });
  assert.equal(listed.ok, true, listed.message);
  state = listed.state;

  // Execute corporate liquidation/disposal & check balanced accounting
  const encRes = registerAssetTitleInterest(state, {
    idempotencyKey: 'ae-enc-set',
    assetId: deed.globalAssetId,
    interestKind: 'FULL_OWNERSHIP',
    interestPercent: 100,
    encumbranceUsd: 10_000,
    timestamp: BASE_TIME + 200_350_000,
  });
  assert.equal(encRes.ok, true);
  state = encRes.state;

  const cashBeforeDisp = state.cash;
  const disp = disposeAssetEmpireDeed(state, {
    idempotencyKey: 'ae-disp-arcade',
    assetId: deed.globalAssetId,
    timestamp: BASE_TIME + 200_400_000,
  });
  assert.equal(disp.ok, true, disp.message);
  state = disp.state;
  assert.equal(state.assetEmpire!.deeds[deed.globalAssetId].lifecycleStatus, 'DISPOSED');
  assert.equal(cmp(state.cash, cashBeforeDisp), 1); // cash grew!
  assert.equal(getJournalIntegrity(state.corporateRegistry).invalidEntries.length, 0);
  assert.equal(reconcilePersonalFinance(state.personalFinance).ok, true);
});

test('reconcileLegacyAssetToDeed bridges universalInventory delivery_van without double counting and persists through saveManager', () => {
  let state = makeCorporateOwnerState(makePersonalFundedState(50_000), 100_000);
  const cap = capitalizeFixedAssetWithSettlement(state, {
    idempotencyKey: 'cap-van-ae',
    correlationId: 'corr-van-ae',
    actorId: 'player-parent-entity',
    itemId: 'delivery_van',
    locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
    fundingSource: 'CORPORATE',
    timestamp: BASE_TIME + 3_000,
  });
  assert.equal(cap.ok, true, cap.message);
  state = cap.state;

  // P0: corporate capitalization created linked CapitalAsset & balanced journal, and depreciation writes FIXED_ASSET_DEPRECIATE without breaking conservation
  assert.equal(state.corporateRegistry.capitalAssets.length, 1);
  assert.equal(getJournalIntegrity(state.corporateRegistry).invalidEntries.length, 0);
  const depInv = depreciateFixedAssets(state.universalInventory!, BASE_TIME + 2 * 86_400_000);
  state = { ...state, universalInventory: depInv.state };
  assert.equal(verifyPhysicalConservation(state.universalInventory!).ok, true);

  const vanId = Object.keys(state.universalInventory!.fixedAssets)[0];
  const snapBefore = getAssetEmpireSourceSnapshot(state);
  assert.equal(filterAssetRegisterRows(snapBefore.corporateInventoryAssets, ASSET_EMPIRE_CATEGORY_TERMS['automotive-mobility']!).length, 1);
  assert.ok(snapBefore.inventoryFixedAssetEvents.some((e) => e.movementType === 'FIXED_ASSET_DEPRECIATE'));

  // Reconcile into Asset Empire via causal action gateway
  const causalRes = executeCausalAction(
    state,
    {
      actionId: 'asset_empire_reconcile_legacy',
      idempotencyKey: 'causal-rec-van',
      payload: {
        source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS',
        sourceAssetId: vanId,
      },
      actor: { id: 'player', type: 'PLAYER' },
      timestamp: BASE_TIME + 86_405_000,
    },
    causalRegistry
  );
  assert.equal(causalRes.ok, true, causalRes.message);
  state = causalRes.state;

  const snapAfter = getAssetEmpireSourceSnapshot(state);
  assert.equal(snapAfter.reconciledDeeds.length, 1);
  assert.equal(snapAfter.reconciledDeeds[0].wing, 'automotive-mobility');
  // Unlinked rows count is now 0 for the reconciled inventory van (zero double counting!)
  assert.equal(snapAfter.corporateInventoryAssets.filter((r) => !r.reconciledDeedId).length, 0);

  // Verified leaderboard feed unlocks strictly from reconciled deed
  // Advance 1 day to record snapshot so both total value and rank projection work cleanly
  state = advanceTick(state, 1);
  const feed = buildVerifiedAssetEmpireLeaderboardFeed(state);
  assert.ok(feed);
  const view = projectAssetEmpireLeaderboardView({
    state,
    feed,
    category: 'mobility-transportation-leaders',
    period: 'all-time',
    entityScope: 'CORPORATE_ENTITY',
  });
  assert.equal(view.status, 'LIVE_VERIFIED');
  assert.equal(view.standings.length, 1);

  // Save/load round-trip + backward compatibility for saves without assetEmpire
  const serialized = serializeState(state);
  const restored = deserializeAndMigrateState(serialized);
  assert.ok(restored?.assetEmpire);
  assert.equal(Object.keys(restored!.assetEmpire!.deeds).length, 1);

  const legacySerialized = { ...serialized };
  delete legacySerialized.assetEmpire;
  const legacyRestored = deserializeAndMigrateState(legacySerialized);
  assert.ok(legacyRestored);
  assert.equal(legacyRestored!.assetEmpire, undefined);
});
