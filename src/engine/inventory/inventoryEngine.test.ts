import assert from 'node:assert/strict';
import test from 'node:test';
import { add, cmp, fromNumber, ZERO } from '../bigNum';
import { getPersonalFundsBalance, postPersonalCredit } from '../finance/core';
import { openBankAccount } from '../finance/banking';
import { createInitialState } from '../gameEngine';
import { deserializeAndMigrateState, serializeState } from '../saveManager';
import {
  CANONICAL_LOCATIONS,
  capitalizeFixedAssetWithSettlement,
  commitInventoryReservation,
  consumeInventoryStock,
  convertUnitQuantity,
  createInitialUniversalInventoryState,
  depreciateFixedAssets,
  dispatchInventoryShipment,
  disposeQuarantinedLot,
  evaluatePerishableSpoilage,
  evaluateReplenishmentTriggers,
  executeProductionTransform,
  getInventoryValuationSummary,
  getLocationStockSummary,
  procureInventoryStockWithSettlement,
  receiveAuthorizedStock,
  receiveInventoryShipment,
  registerFixedAsset,
  registerStorageLocation,
  releaseInventoryReservation,
  reserveInventoryStock,
  transferInventoryStock,
  upsertReplenishmentPolicy,
  verifyPhysicalConservation,
} from './index';

const BASE_TIME = 1_750_000_000_000;
const DAY_MS = 86_400_000;

test('initializes with zero arbitrary starting stock across all canonical locations', () => {
  const inv = createInitialUniversalInventoryState(BASE_TIME);
  const summary = getInventoryValuationSummary(inv);

  assert.equal(Object.keys(inv.locations).length, 12);
  assert.equal(summary.totalOnHandUnits, 0);
  assert.equal(summary.totalAvailableUnits, 0);
  assert.equal(summary.totalReservedUnits, 0);
  assert.equal(summary.totalInventoryValueUsd, 0);
  assert.equal(summary.totalFixedAssetNetBookValueUsd, 0);
  assert.equal(verifyPhysicalConservation(inv).ok, true);
});

test('standardizes unit conversions within matching dimensions and rejects incompatible dimensions', () => {
  assert.deepEqual(convertUnitQuantity(2.5, 'tonne', 'kg'), { ok: true, quantity: 2500 });
  assert.deepEqual(convertUnitQuantity(500, 'g', 'kg'), { ok: true, quantity: 0.5 });
  assert.deepEqual(convertUnitQuantity(1.5, 'm3', 'l'), { ok: true, quantity: 1500 });
  assert.deepEqual(convertUnitQuantity(250, 'ml', 'l'), { ok: true, quantity: 0.25 });
  assert.deepEqual(convertUnitQuantity(3, 'pallet', 'unit'), { ok: true, quantity: 60 });
  assert.deepEqual(convertUnitQuantity(2, 'mwh', 'kwh'), { ok: true, quantity: 2000 });

  const invalidMassToVol = convertUnitQuantity(10, 'kg', 'l');
  assert.equal(invalidMassToVol.ok, false);
  const invalidEnergyToCount = convertUnitQuantity(10, 'kwh', 'unit');
  assert.equal(invalidEnergyToCount.ok, false);
});

test('enforces location storage capacity, non-negative stock, and idempotent replay protection', () => {
  let inv = createInitialUniversalInventoryState(BASE_TIME);

  const reg = registerStorageLocation(inv, {
    idempotencyKey: 'reg-small-bay',
    correlationId: 'corr-1',
    actorId: 'player:primary',
    locationId: 'loc:test:small_bay',
    ownerId: 'player:primary',
    ownerType: 'PLAYER',
    label: 'Small Harbor Bay',
    locationType: 'WAREHOUSE',
    capacitySlots: 10,
    coldStorage: false,
    timestamp: BASE_TIME,
  });
  assert.equal(reg.ok, true);
  inv = reg.state;

  // steel requires 1 slot per unit -> 12 exceeds 10
  const overCap = receiveAuthorizedStock(inv, {
    idempotencyKey: 'recv-overcap',
    correlationId: 'corr-2',
    actorId: 'player:primary',
    itemId: 'steel',
    locationId: 'loc:test:small_bay',
    quantity: 12,
    originType: 'PROCUREMENT',
    originReference: 'PO-1',
    timestamp: BASE_TIME + 1000,
  });
  assert.equal(overCap.ok, false);
  assert.equal(overCap.code, 'STORAGE_CAPACITY_EXCEEDED');

  const okRecv = receiveAuthorizedStock(inv, {
    idempotencyKey: 'recv-steel-8',
    correlationId: 'corr-3',
    actorId: 'player:primary',
    itemId: 'steel',
    locationId: 'loc:test:small_bay',
    quantity: 8,
    originType: 'PROCUREMENT',
    originReference: 'PO-2',
    timestamp: BASE_TIME + 2000,
  });
  assert.equal(okRecv.ok, true);
  inv = okRecv.state;

  // Duplicate idempotency replay does not double-credit physical stock
  const replayRecv = receiveAuthorizedStock(inv, {
    idempotencyKey: 'recv-steel-8',
    correlationId: 'corr-3',
    actorId: 'player:primary',
    itemId: 'steel',
    locationId: 'loc:test:small_bay',
    quantity: 8,
    originType: 'PROCUREMENT',
    originReference: 'PO-2',
    timestamp: BASE_TIME + 2500,
  });
  assert.equal(replayRecv.ok, true);
  assert.equal(replayRecv.duplicate, true);
  assert.equal(getLocationStockSummary(replayRecv.state, 'loc:test:small_bay', 'steel').onHand, 8);

  // Attempting to consume more than available fails cleanly without corrupting balance
  const overConsume = consumeInventoryStock(inv, {
    idempotencyKey: 'cons-over',
    correlationId: 'corr-4',
    actorId: 'player:primary',
    itemId: 'steel',
    locationId: 'loc:test:small_bay',
    quantity: 9,
    purpose: 'over_consume_attempt',
    timestamp: BASE_TIME + 3000,
  });
  assert.equal(overConsume.ok, false);
  assert.equal(overConsume.code, 'INSUFFICIENT_STOCK_FOR_CONSUMPTION');
  assert.equal(getLocationStockSummary(overConsume.state, 'loc:test:small_bay', 'steel').onHand, 8);
  assert.equal(verifyPhysicalConservation(overConsume.state).ok, true);
});

test('supports end-to-end multi-actor ownership transfers, reservations, and in-transit reconciliation', () => {
  let inv = createInitialUniversalInventoryState(BASE_TIME);

  // 1. Factory receives raw agricultural commodities (converted from kg -> base tonne)
  const r1 = receiveAuthorizedStock(inv, {
    idempotencyKey: 'recv-agri',
    correlationId: 'corr-flow-1',
    actorId: 'corp:manufacturing_ops',
    itemId: 'raw_agri_commodities',
    locationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    quantity: 10_000,
    unit: 'kg',
    unitCostUsd: 120,
    originType: 'HARVEST_EXTRACTION',
    originReference: 'harvest:lot-a',
    timestamp: BASE_TIME,
  });
  assert.equal(r1.ok, true);
  inv = r1.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'raw_agri_commodities').onHand, 10);

  // 2. Factory transforms 5 tonnes raw_agri -> 4 tonnes food_ingredients (WIP)
  const batch1 = executeProductionTransform(inv, {
    idempotencyKey: 'prod-wip-1',
    correlationId: 'corr-flow-1',
    actorId: 'corp:manufacturing_ops',
    facilityLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    ownerId: 'corp:manufacturing_ops',
    ownerType: 'FACTORY',
    inputs: [{ itemId: 'raw_agri_commodities', quantityPerOutputUnit: 1.25, unit: 'tonne' }],
    outputItemId: 'food_ingredients',
    outputQuantity: 4,
    processingCostUsd: 340,
    timestamp: BASE_TIME + 1_000,
  });
  assert.equal(batch1.ok, true);
  inv = batch1.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'raw_agri_commodities').onHand, 5);
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'food_ingredients').onHand, 4);
  // Input cost = 5 * 120 = 600 + 340 = 940 => 235/unit
  assert.equal(batch1.data?.unitCostUsd, 235);

  // 3. Factory produces 40 cases packaged_food from 2 tonnes food_ingredients
  const batch2 = executeProductionTransform(inv, {
    idempotencyKey: 'prod-fin-1',
    correlationId: 'corr-flow-1',
    actorId: 'corp:manufacturing_ops',
    facilityLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    ownerId: 'corp:manufacturing_ops',
    ownerType: 'FACTORY',
    inputs: [{ itemId: 'food_ingredients', quantityPerOutputUnit: 0.05, unit: 'tonne' }],
    outputItemId: 'packaged_food',
    outputQuantity: 40,
    processingCostUsd: 490,
    timestamp: BASE_TIME + 2_000,
  });
  assert.equal(batch2.ok, true);
  inv = batch2.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'food_ingredients').onHand, 2);
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'packaged_food').onHand, 40);

  // 4. Dispatch 30 cases in-transit from Factory -> Distributor Hub, arrive with 2 cases lost/damaged
  const disp = dispatchInventoryShipment(inv, {
    idempotencyKey: 'ship-fac-dist-1',
    correlationId: 'corr-flow-1',
    actorId: 'logistics:carrier',
    itemId: 'packaged_food',
    sourceLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    destinationLocationId: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
    quantity: 30,
    transitDurationMs: 60_000,
    timestamp: BASE_TIME + 3_000,
  });
  assert.equal(disp.ok, true);
  inv = disp.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.FACTORY_FLOOR, 'packaged_food').onHand, 10);
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.TRANSIT_CARRIER, 'packaged_food').onHand, 30);

  const arrival = receiveInventoryShipment(inv, {
    idempotencyKey: 'recv-fac-dist-1',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    shipmentId: disp.data!.shipmentId,
    damagedOrLostQuantity: 2,
    timestamp: BASE_TIME + 63_000,
  });
  assert.equal(arrival.ok, true);
  assert.equal(arrival.data?.status, 'PARTIAL_LOSS');
  inv = arrival.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.DISTRIBUTOR_HUB, 'packaged_food').onHand, 28);
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.TRANSIT_CARRIER, 'packaged_food').onHand, 0);

  // 5. Reserve 10 at Distributor, release 10, then transfer across NPC, Retailer, Restaurant, Household, Construction & Government
  const res = reserveInventoryStock(inv, {
    idempotencyKey: 'res-dist-1',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    itemId: 'packaged_food',
    locationId: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
    quantity: 10,
    reservedForRef: 'order:retail-1',
    purpose: 'Retail store allocation',
    timestamp: BASE_TIME + 64_000,
  });
  assert.equal(res.ok, true);
  inv = res.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.DISTRIBUTOR_HUB, 'packaged_food').reserved, 10);
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.DISTRIBUTOR_HUB, 'packaged_food').available, 18);

  const rel = releaseInventoryReservation(inv, {
    idempotencyKey: 'rel-dist-1',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    reservationId: res.data![0].reservationId,
    timestamp: BASE_TIME + 65_000,
  });
  assert.equal(rel.ok, true);
  inv = rel.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.DISTRIBUTOR_HUB, 'packaged_food').available, 28);

  // Re-reserve 8 and commit physically upon fulfillment
  const res2 = reserveInventoryStock(inv, {
    idempotencyKey: 'res-dist-2',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    itemId: 'packaged_food',
    locationId: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
    quantity: 8,
    reservedForRef: 'order:kitchen-1',
    purpose: 'Catering fulfillment',
    timestamp: BASE_TIME + 66_000,
  });
  assert.equal(res2.ok, true);
  inv = res2.state;
  const com = commitInventoryReservation(inv, {
    idempotencyKey: 'com-dist-2',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    reservationId: res2.data![0].reservationId,
    timestamp: BASE_TIME + 67_000,
  });
  assert.equal(com.ok, true);
  inv = com.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.DISTRIBUTOR_HUB, 'packaged_food').onHand, 20);

  // Transfer 5 to NPC Harbor Grocer -> 3 to Retailer -> 2 to Household Pantry
  const t1 = transferInventoryStock(inv, {
    idempotencyKey: 'tr-dist-npc',
    correlationId: 'corr-flow-1',
    actorId: 'corp:distribution_hub',
    itemId: 'packaged_food',
    fromLocationId: CANONICAL_LOCATIONS.DISTRIBUTOR_HUB,
    toLocationId: CANONICAL_LOCATIONS.NPC_HARBOR_GROCER,
    quantity: 5,
    timestamp: BASE_TIME + 68_000,
  });
  assert.equal(t1.ok, true);
  inv = t1.state;

  const t2 = transferInventoryStock(inv, {
    idempotencyKey: 'tr-npc-ret',
    correlationId: 'corr-flow-1',
    actorId: 'ent-harbor-grocer',
    itemId: 'packaged_food',
    fromLocationId: CANONICAL_LOCATIONS.NPC_HARBOR_GROCER,
    toLocationId: CANONICAL_LOCATIONS.RETAILER_STOREFRONT,
    quantity: 3,
    timestamp: BASE_TIME + 69_000,
  });
  assert.equal(t2.ok, true);
  inv = t2.state;

  const t3 = transferInventoryStock(inv, {
    idempotencyKey: 'tr-ret-house',
    correlationId: 'corr-flow-1',
    actorId: 'households:metro_collective',
    itemId: 'packaged_food',
    fromLocationId: CANONICAL_LOCATIONS.RETAILER_STOREFRONT,
    toLocationId: CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY,
    quantity: 2,
    timestamp: BASE_TIME + 70_000,
  });
  assert.equal(t3.ok, true);
  inv = t3.state;
  assert.equal(getLocationStockSummary(inv, CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY, 'packaged_food').onHand, 2);
  assert.equal(verifyPhysicalConservation(inv).ok, true);
});

test('enforces FEFO picking, perishable cold-chain vs power-outage spoilage, quarantine, and disposal', () => {
  let inv = createInitialUniversalInventoryState(BASE_TIME);

  // Receive two lots of household_meal_kit at Restaurant Kitchen with different expiry dates
  const lateExp = receiveAuthorizedStock(inv, {
    idempotencyKey: 'meal-late',
    correlationId: 'corr-fefo',
    actorId: 'corp:restaurant_ops',
    itemId: 'household_meal_kit',
    locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
    quantity: 5,
    expiresAt: BASE_TIME + 5 * DAY_MS,
    batchCode: 'BATCH-LATE',
    originType: 'PRODUCTION_OUTPUT',
    originReference: 'prep:late',
    timestamp: BASE_TIME,
  });
  assert.equal(lateExp.ok, true);
  inv = lateExp.state;

  const earlyExp = receiveAuthorizedStock(inv, {
    idempotencyKey: 'meal-early',
    correlationId: 'corr-fefo',
    actorId: 'corp:restaurant_ops',
    itemId: 'household_meal_kit',
    locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
    quantity: 5,
    expiresAt: BASE_TIME + 1 * DAY_MS,
    batchCode: 'BATCH-EARLY',
    originType: 'PRODUCTION_OUTPUT',
    originReference: 'prep:early',
    timestamp: BASE_TIME + 100,
  });
  assert.equal(earlyExp.ok, true);
  inv = earlyExp.state;

  // Consuming 4 units must pick BATCH-EARLY first (FEFO)
  const cons = consumeInventoryStock(inv, {
    idempotencyKey: 'meal-cons-4',
    correlationId: 'corr-fefo',
    actorId: 'corp:restaurant_ops',
    itemId: 'household_meal_kit',
    locationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
    quantity: 4,
    purpose: 'table_service',
    timestamp: BASE_TIME + 500,
  });
  assert.equal(cons.ok, true);
  inv = cons.state;
  assert.equal(inv.lots[earlyExp.data!.lotId].quantity, 1);
  assert.equal(inv.lots[lateExp.data!.lotId].quantity, 5);

  // Advance 2.0 days WITH power outage -> earlyExp expires and is quarantined; lateExp degrades faster (50 pts loss -> 50 -> DEGRADED)
  const spoiled = evaluatePerishableSpoilage(inv, BASE_TIME + Math.round(2.0 * DAY_MS), {
    powerAvailable: false,
    correlationId: 'corr-outage-decay',
  });
  inv = spoiled.state;
  assert.equal(spoiled.newlyExpiredLotIds.includes(earlyExp.data!.lotId), true);
  assert.equal(inv.lots[earlyExp.data!.lotId].quarantined, true);
  assert.equal(inv.lots[lateExp.data!.lotId].condition, 'DEGRADED');

  // Dispose the quarantined lot and verify exact physical conservation
  const disp = disposeQuarantinedLot(inv, {
    idempotencyKey: 'dispose-early',
    correlationId: 'corr-outage-decay',
    actorId: 'corp:restaurant_ops',
    lotId: earlyExp.data!.lotId,
    timestamp: BASE_TIME + Math.round(1.6 * DAY_MS),
  });
  assert.equal(disp.ok, true);
  assert.equal(disp.data?.disposedQuantity, 1);
  inv = disp.state;
  assert.equal(inv.lots[earlyExp.data!.lotId].quantity, 0);
  assert.equal(verifyPhysicalConservation(inv).ok, true);
});

test('separates fixed assets from tradable inventory, applies depreciation, and evaluates replenishment policies', () => {
  let inv = createInitialUniversalInventoryState(BASE_TIME);

  // Fixed asset cannot be received into tradable lots
  const badRecv = receiveAuthorizedStock(inv, {
    idempotencyKey: 'bad-fa',
    correlationId: 'corr-fa',
    actorId: 'corp:construction_ops',
    itemId: 'tower_crane',
    locationId: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
    quantity: 1,
    originType: 'PROCUREMENT',
    originReference: 'PO-CRANE',
    timestamp: BASE_TIME,
  });
  assert.equal(badRecv.ok, false);
  assert.equal(badRecv.code, 'FIXED_ASSET_MUST_BE_CAPITALIZED');

  const cap = registerFixedAsset(inv, {
    idempotencyKey: 'cap-crane-1',
    correlationId: 'corr-fa',
    actorId: 'corp:construction_ops',
    itemId: 'tower_crane',
    locationId: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
    acquisitionCostUsd: 365_000,
    usefulLifeDays: 365,
    timestamp: BASE_TIME,
  });
  assert.equal(cap.ok, true);
  inv = cap.state;

  const dep = depreciateFixedAssets(inv, BASE_TIME + 10 * DAY_MS);
  inv = dep.state;
  assert.equal(dep.depreciationUsd, 10_000);
  const val = getInventoryValuationSummary(inv);
  assert.equal(val.totalInventoryValueUsd, 0);
  assert.equal(val.totalFixedAssetNetBookValueUsd, 355_000);

  // Replenishment policy alert
  inv = upsertReplenishmentPolicy(inv, {
    policyId: 'pol:construction:steel',
    locationId: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
    ownerId: 'corp:construction_ops',
    itemId: 'steel',
    minThreshold: 50,
    targetParLevel: 200,
    reorderQuantity: 100,
    preferredSupplierLocationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
    autoReorderEnabled: false,
  });
  const alerts = evaluateReplenishmentTriggers(inv);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].recommendedOrderQuantity, 200);
  assert.equal(verifyPhysicalConservation(inv).ok, true);
});

test('persists universal inventory accurately through saveManager serialization and deserialization', () => {
  let state = createInitialState(BASE_TIME);
  state = {
    ...state,
    cash: add(state.cash, { m: 1, e: 5 }),
  };
  const recv = receiveAuthorizedStock(state.universalInventory!, {
    idempotencyKey: 'save-recv-1',
    correlationId: 'corr-save',
    actorId: 'player-parent-entity',
    itemId: 'packaged_food',
    locationId: CANONICAL_LOCATIONS.GOVERNMENT_DEPOT,
    quantity: 42,
    originType: 'GOVERNMENT_ALLOCATION',
    originReference: 'GOV-RES-001',
    timestamp: BASE_TIME + 500,
  });
  assert.equal(recv.ok, true);
  state = {
    ...state,
    universalInventory: recv.state,
  };

  const serialized = serializeState(state);
  const restored = deserializeAndMigrateState(JSON.parse(JSON.stringify(serialized)));
  assert.ok(restored && restored.universalInventory);
  assert.equal(
    getLocationStockSummary(restored.universalInventory, CANONICAL_LOCATIONS.GOVERNMENT_DEPOT, 'packaged_food').onHand,
    42
  );
  assert.equal(verifyPhysicalConservation(restored.universalInventory).ok, true);
});

test('settles inventory procurement and fixed asset capitalization in whole USD with rollback on insufficient funds or capacity', () => {
  let state = createInitialState(BASE_TIME);

  // Zero personal funds & zero corporate cash -> procurement rejected with zero stock created
  const noFunds = procureInventoryStockWithSettlement(state, {
    idempotencyKey: 'proc-no-funds',
    correlationId: 'corr-proc-1',
    actorId: 'player:primary',
    itemId: 'packaged_food',
    locationId: CANONICAL_LOCATIONS.PLAYER_LOCKER,
    quantity: 5,
    fundingSource: 'PERSONAL',
    timestamp: BASE_TIME + 1_000,
  });
  assert.equal(noFunds.ok, false);
  assert.equal(noFunds.code, 'PERSONAL_BANK_ACCOUNT_REQUIRED');
  assert.equal(
    getLocationStockSummary(noFunds.state.universalInventory!, CANONICAL_LOCATIONS.PLAYER_LOCKER, 'packaged_food').onHand,
    0
  );

  // Credit 1,000 USD personal savings and procure 10 cases of packaged_food ($24/case = $240)
  const opened = openBankAccount(state.personalFinance, state.banking!, {
    idempotencyKey: 'inventory-test:first-bank',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: BASE_TIME + 1_400,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  const credited = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'seed-personal-1000',
    sourceType: 'txt-payroll',
    sourceReference: 'PAY-001',
    personalAccountCode: opened.account!.ledgerAccountCode,
    amount: fromNumber(1_000),
    postedAt: BASE_TIME + 1_500,
    description: 'Salary credit',
  });
  assert.equal(credited.ok, true, credited.message);
  state = {
    ...state,
    personalFinance: credited.state,
    banking: opened.banking,
  };

  const personalProc = procureInventoryStockWithSettlement(state, {
    idempotencyKey: 'proc-personal-1',
    correlationId: 'corr-proc-2',
    actorId: 'player:primary',
    itemId: 'packaged_food',
    locationId: CANONICAL_LOCATIONS.PLAYER_LOCKER,
    quantity: 10,
    fundingSource: 'PERSONAL',
    timestamp: BASE_TIME + 2_000,
  });
  assert.equal(personalProc.ok, true);
  state = personalProc.state;
  assert.equal(cmp(getPersonalFundsBalance(state.personalFinance), fromNumber(760)), 0);
  assert.equal(cmp(state.cash, ZERO), 0); // Corporate cash remains untouched
  assert.equal(
    getLocationStockSummary(state.universalInventory!, CANONICAL_LOCATIONS.PLAYER_LOCKER, 'packaged_food').onHand,
    10
  );

  // Capacity exceeded rolls back without deducting personal savings
  const smallReg = registerStorageLocation(state.universalInventory!, {
    idempotencyKey: 'reg-tiny-locker',
    correlationId: 'corr-proc-3',
    actorId: 'player:primary',
    locationId: 'loc:test:tiny_locker',
    ownerId: 'player:primary',
    ownerType: 'PLAYER',
    label: 'Tiny Locker',
    locationType: 'PERSONAL_LOCKER',
    capacitySlots: 2,
    coldStorage: false,
    timestamp: BASE_TIME + 2_500,
  });
  assert.equal(smallReg.ok, true);
  state = { ...state, universalInventory: smallReg.state };

  const overCap = procureInventoryStockWithSettlement(state, {
    idempotencyKey: 'proc-overcap-rollback',
    correlationId: 'corr-proc-3',
    actorId: 'player:primary',
    itemId: 'packaged_food',
    locationId: 'loc:test:tiny_locker',
    quantity: 10,
    fundingSource: 'PERSONAL',
    timestamp: BASE_TIME + 3_000,
  });
  assert.equal(overCap.ok, false);
  assert.equal(overCap.code, 'STORAGE_CAPACITY_EXCEEDED');
  assert.equal(cmp(getPersonalFundsBalance(overCap.state.personalFinance), fromNumber(760)), 0);

  // Corporate fixed asset capitalization requires active compliant entity + sufficient corporate cash
  state = {
    ...state,
    corporateRegistry: {
      ...state.corporateRegistry,
      entities: state.corporateRegistry.entities.map((entity) => ({
        ...entity,
        isActive: false,
        status: 'pending' as const,
      })),
    },
  };
  const nonCompliantCap = capitalizeFixedAssetWithSettlement(state, {
    idempotencyKey: 'cap-van-fail',
    correlationId: 'corr-cap-1',
    actorId: 'player-parent-entity',
    itemId: 'delivery_van',
    locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
    fundingSource: 'CORPORATE',
    timestamp: BASE_TIME + 3_500,
  });
  assert.equal(nonCompliantCap.ok, false);
  assert.equal(nonCompliantCap.code, 'COMPLIANCE_REQUIRED');

  // Make parent entity active + clear sanctions + provide corporate cash, then capitalize delivery_van ($38,000)
  const compliantEntities = state.corporateRegistry.entities.map((entity) => ({
    ...entity,
    isActive: true,
    status: 'active' as const,
    sanctionsStatus: 'clear' as const,
  }));
  state = {
    ...state,
    cash: fromNumber(50_000),
    corporateRegistry: {
      ...state.corporateRegistry,
      entities: compliantEntities,
    },
  };

  const corpCap = capitalizeFixedAssetWithSettlement(state, {
    idempotencyKey: 'cap-van-ok',
    correlationId: 'corr-cap-2',
    actorId: 'player-parent-entity',
    itemId: 'delivery_van',
    locationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE,
    fundingSource: 'CORPORATE',
    timestamp: BASE_TIME + 4_000,
  });
  assert.equal(corpCap.ok, true);
  assert.equal(cmp(corpCap.state.cash, fromNumber(12_000)), 0);
  assert.equal(Object.keys(corpCap.state.universalInventory!.fixedAssets).length, 1);
  assert.equal(corpCap.state.corporateRegistry.capitalAssets.length, 1);
  assert.equal(
    corpCap.state.corporateRegistry.journalEntries.some(
      (j) => j.transactionId === corpCap.state.corporateRegistry.capitalAssets[0].sourceTransactionId
    ),
    true
  );
  assert.equal(verifyPhysicalConservation(corpCap.state.universalInventory!).ok, true);

  // Personal fixed-asset capitalization posts ASSET.PERSONAL_FIXED_ASSETS rather than consumption expense
  const personalCap = capitalizeFixedAssetWithSettlement(corpCap.state, {
    idempotencyKey: 'cap-pers-van-ok',
    correlationId: 'corr-cap-pers-1',
    actorId: 'player:primary',
    itemId: 'delivery_van',
    locationId: CANONICAL_LOCATIONS.PLAYER_LOCKER,
    fundingSource: 'PERSONAL',
    timestamp: BASE_TIME + 4_500,
  });
  // Insufficient personal funds ($760 < $38,000) fails cleanly; credit personal bank & succeed
  assert.equal(personalCap.ok, false);
  const topup = postPersonalCredit(corpCap.state.personalFinance, {
    idempotencyKey: 'salary-van-topup',
    sourceType: 'txt-payroll',
    sourceReference: 'txt-bonus',
    amount: fromNumber(50_000),
    postedAt: BASE_TIME + 4_600,
    description: 'Bonus credit',
    personalAccountCode: opened.account!.ledgerAccountCode,
  });
  assert.equal(topup.ok, true);
  const personalCapOk = capitalizeFixedAssetWithSettlement(
    { ...corpCap.state, personalFinance: topup.state },
    {
      idempotencyKey: 'cap-pers-van-ok-2',
      correlationId: 'corr-cap-pers-2',
      actorId: 'player:primary',
      itemId: 'delivery_van',
      locationId: CANONICAL_LOCATIONS.PLAYER_LOCKER,
      fundingSource: 'PERSONAL',
      timestamp: BASE_TIME + 4_700,
    }
  );
  assert.equal(personalCapOk.ok, true);
  const persTx = personalCapOk.state.personalFinance.transactions.find(
    (t) => t.sourceType === 'personal-asset-purchase'
  );
  const persJournal = personalCapOk.state.personalFinance.journals.find((j) => j.id === persTx?.journalId);
  assert.ok(persJournal?.lines.some((e) => e.accountCode === 'ASSET.PERSONAL_FIXED_ASSETS'));

  // Depreciation emits FIXED_ASSET_DEPRECIATE ledger rows while keeping physical conservation true
  const depreciated = depreciateFixedAssets(personalCapOk.state.universalInventory!, BASE_TIME + 5 * DAY_MS);
  assert.ok(depreciated.state.ledger.some((e) => e.movementType === 'FIXED_ASSET_DEPRECIATE'));
  assert.equal(verifyPhysicalConservation(depreciated.state).ok, true);
});


