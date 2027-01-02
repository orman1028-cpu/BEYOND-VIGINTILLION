import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../engine/gameEngine';
import { fromNumber } from '../engine/bigNum';
import { createCapitalAssetRecord } from '../engine/capitalInvestment';
import { createInitialUniversalInventoryState } from '../engine/inventory/inventoryEngine';
import type { FixedAssetRecord } from '../engine/inventory/types';
import { ASSET_EMPIRE_PAGES } from './types';
import {
  filterAssetRegisterRows,
  getAssetEmpireSourceSnapshot,
} from './selectors';

test('ASSET EMPIRE declares the twelve approved pages', () => {
  assert.equal(ASSET_EMPIRE_PAGES.length, 12);
  assert.equal(new Set(ASSET_EMPIRE_PAGES.map((page) => page.id)).size, 12);
});

test('empty source registers remain empty and do not create portfolio figures', () => {
  const snapshot = getAssetEmpireSourceSnapshot(createInitialState());
  assert.equal(snapshot.corporateAssets.length, 0);
  assert.equal(snapshot.inventoryAssets.length, 0);
  assert.equal(snapshot.corporateAssetJournalEntries.length, 0);
  assert.equal(snapshot.inventoryFixedAssetEvents.length, 0);
});

test('corporate and universal fixed-asset registers are kept as separate source collections', () => {
  const initial = createInitialState();
  const corporateAsset = createCapitalAssetRecord({
    id: 'corporate-asset-001',
    investmentId: 'investment-001',
    ownerEntityId: 'entity-001',
    assetClass: 'Industrial Machinery',
    currency: 'USD',
    capitalizedCost: fromNumber(125000),
    investmentType: 'ACQUISITION',
    sourceTransactionId: 'journal-transaction-001',
    acquiredAtPeriod: '2027-01',
  });
  const inventoryAsset: FixedAssetRecord = {
    assetId: 'inventory-asset-001',
    itemId: 'industrial-press-item',
    ownerId: 'entity-warehouse-001',
    ownerType: 'CORPORATE_ENTITY',
    locationId: 'warehouse-001',
    serialNumber: 'SERIAL-001',
    acquisitionCostUsd: 42000,
    accumulatedDepreciationUsd: 2000,
    netBookValueUsd: 40000,
    conditionScore: 95,
    operationalStatus: 'ACTIVE',
    acquiredAt: 1_800_000_000_000,
    usefulLifeDays: 3650,
    lastDepreciatedDay: 1,
    correlationId: 'correlation-001',
  };
  const state = {
    ...initial,
    corporateRegistry: {
      ...initial.corporateRegistry,
      capitalAssets: [corporateAsset],
    },
    universalInventory: {
      ...createInitialUniversalInventoryState(1_800_000_000_000),
      fixedAssets: { [inventoryAsset.assetId]: inventoryAsset },
    },
  };

  const snapshot = getAssetEmpireSourceSnapshot(state);
  assert.equal(snapshot.corporateAssets.length, 1);
  assert.equal(snapshot.inventoryAssets.length, 1);
  assert.equal(snapshot.corporateAssets[0].asset.id, 'corporate-asset-001');
  assert.equal(snapshot.inventoryAssets[0].asset.assetId, 'inventory-asset-001');
  assert.equal(snapshot.corporateAssets[0].source, 'CORPORATE_CAPITAL_REGISTER');
  assert.equal(snapshot.inventoryAssets[0].source, 'UNIVERSAL_INVENTORY_FIXED_ASSETS');
  assert.equal(snapshot.corporateAssets[0].asset.capitalizedCost.m, 1.25);
  assert.equal(snapshot.inventoryAssets[0].asset.netBookValueUsd, 40000);
});

test('asset category filters use recorded class or item identifiers only', () => {
  const initial = createInitialState();
  const corporateAsset = createCapitalAssetRecord({
    id: 'asset-real-estate-001',
    investmentId: 'investment-002',
    ownerEntityId: 'entity-002',
    assetClass: 'Real Estate Property',
    currency: 'USD',
    capitalizedCost: fromNumber(300000),
    investmentType: 'ACQUISITION',
    sourceTransactionId: 'journal-transaction-002',
    acquiredAtPeriod: '2027-01',
  });
  const snapshot = getAssetEmpireSourceSnapshot({
    ...initial,
    corporateRegistry: { ...initial.corporateRegistry, capitalAssets: [corporateAsset] },
  });
  assert.equal(filterAssetRegisterRows(snapshot.corporateAssets, ['property']).length, 1);
  assert.equal(filterAssetRegisterRows(snapshot.corporateAssets, ['aircraft']).length, 0);
});
