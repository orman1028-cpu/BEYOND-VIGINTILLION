import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../engine/gameEngine';
import { fromNumber } from '../engine/bigNum';
import { calculateAssetBookValue, createCapitalAssetRecord } from '../engine/capitalInvestment';
import { createInitialUniversalInventoryState } from '../engine/inventory/inventoryEngine';
import type { FixedAssetRecord } from '../engine/inventory/types';
import { ASSET_EMPIRE_PAGES, ASSET_EMPIRE_SUBSYSTEMS } from './types';
import {
  ASSET_EMPIRE_CATEGORY_TERMS,
  classifyInventoryOwnerScope,
  filterAssetRegisterRows,
  getAssetEmpireKpiReadiness,
  getAssetEmpireReconciliationReport,
  getAssetEmpireSourceSnapshot,
  getCorporateAssetBookValue,
} from './selectors';

test('ASSET EMPIRE declares the twelve approved pages and nine subsystems', () => {
  assert.equal(ASSET_EMPIRE_PAGES.length, 12);
  assert.equal(new Set(ASSET_EMPIRE_PAGES.map((page) => page.id)).size, 12);
  assert.equal(ASSET_EMPIRE_SUBSYSTEMS.length, 9);
  assert.equal(new Set(ASSET_EMPIRE_SUBSYSTEMS.map((sub) => sub.id)).size, 9);
});

test('empty source registers remain empty and all five KPIs report unavailable', () => {
  const snapshot = getAssetEmpireSourceSnapshot(createInitialState());
  assert.equal(snapshot.corporateAssets.length, 0);
  assert.equal(snapshot.inventoryAssets.length, 0);
  assert.equal(snapshot.personalInventoryAssets.length, 0);
  assert.equal(snapshot.corporateInventoryAssets.length, 0);
  assert.equal(snapshot.otherInventoryAssets.length, 0);
  assert.equal(snapshot.corporateAssetJournalEntries.length, 0);
  assert.equal(snapshot.inventoryFixedAssetEvents.length, 0);

  const kpis = getAssetEmpireKpiReadiness(snapshot);
  assert.equal(kpis.length, 5);
  assert.ok(kpis.every((kpi) => kpi.available === false));
  assert.ok(kpis.every((kpi) => kpi.valueLabel === 'Not available'));
});

test('corporate and universal fixed-asset registers are separated by source and personal/corporate/other scope', () => {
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
  const corpInvAsset: FixedAssetRecord = {
    assetId: 'inventory-corp-001',
    itemId: 'industrial-press-item',
    ownerId: 'entity-warehouse-001',
    ownerType: 'CORPORATE_ENTITY',
    locationId: 'warehouse-001',
    serialNumber: 'SERIAL-CORP-001',
    acquisitionCostUsd: 42000,
    accumulatedDepreciationUsd: 2000,
    netBookValueUsd: 40000,
    conditionScore: 95,
    operationalStatus: 'ACTIVE',
    acquiredAt: 1_800_000_000_000,
    usefulLifeDays: 3650,
    lastDepreciatedDay: 1,
    correlationId: 'correlation-corp-001',
  };
  const personalInvAsset: FixedAssetRecord = {
    assetId: 'inventory-personal-001',
    itemId: 'personal-vehicle-item',
    ownerId: 'player-001',
    ownerType: 'PLAYER',
    locationId: 'locker-001',
    serialNumber: 'SERIAL-PERS-001',
    acquisitionCostUsd: 18000,
    accumulatedDepreciationUsd: 0,
    netBookValueUsd: 18000,
    conditionScore: 100,
    operationalStatus: 'ACTIVE',
    acquiredAt: 1_800_000_000_000,
    usefulLifeDays: 3650,
    lastDepreciatedDay: 1,
    correlationId: 'correlation-pers-001',
  };
  const otherInvAsset: FixedAssetRecord = {
    assetId: 'inventory-other-001',
    itemId: 'gov-grid-item',
    ownerId: 'gov-001',
    ownerType: 'GOVERNMENT',
    locationId: 'depot-001',
    serialNumber: 'SERIAL-GOV-001',
    acquisitionCostUsd: 90000,
    accumulatedDepreciationUsd: 0,
    netBookValueUsd: 90000,
    conditionScore: 90,
    operationalStatus: 'ACTIVE',
    acquiredAt: 1_800_000_000_000,
    usefulLifeDays: 3650,
    lastDepreciatedDay: 1,
    correlationId: 'correlation-gov-001',
  };
  const state = {
    ...initial,
    corporateRegistry: {
      ...initial.corporateRegistry,
      capitalAssets: [corporateAsset],
    },
    universalInventory: {
      ...createInitialUniversalInventoryState(1_800_000_000_000),
      fixedAssets: {
        [corpInvAsset.assetId]: corpInvAsset,
        [personalInvAsset.assetId]: personalInvAsset,
        [otherInvAsset.assetId]: otherInvAsset,
      },
    },
  };

  assert.equal(classifyInventoryOwnerScope('PLAYER'), 'PERSONAL');
  assert.equal(classifyInventoryOwnerScope('HOUSEHOLD'), 'PERSONAL');
  assert.equal(classifyInventoryOwnerScope('CORPORATE_ENTITY'), 'CORPORATE');
  assert.equal(classifyInventoryOwnerScope('FACTORY'), 'CORPORATE');
  assert.equal(classifyInventoryOwnerScope('GOVERNMENT'), 'OTHER');

  const snapshot = getAssetEmpireSourceSnapshot(state);
  assert.equal(snapshot.corporateAssets.length, 1);
  assert.equal(snapshot.corporateAssets[0].hasLinkedJournal, false);
  assert.equal(snapshot.inventoryAssets.length, 3);
  assert.equal(snapshot.personalInventoryAssets.length, 1);
  assert.equal(snapshot.corporateInventoryAssets.length, 1);
  assert.equal(snapshot.otherInventoryAssets.length, 1);
  assert.equal(snapshot.personalInventoryAssets[0].asset.assetId, 'inventory-personal-001');
  assert.equal(snapshot.corporateInventoryAssets[0].asset.assetId, 'inventory-corp-001');
  assert.equal(snapshot.otherInventoryAssets[0].asset.assetId, 'inventory-other-001');

  const report = getAssetEmpireReconciliationReport(snapshot);
  assert.equal(report.reconciled, false);
  assert.equal(report.reasonCode, 'CROSS_REGISTER_IDENTITY_UNAVAILABLE');
  assert.equal(report.corporateRegisterCount, 1);
  assert.equal(report.corporateUnlinkedCount, 1);
  assert.equal(report.inventoryPersonalCount, 1);
  assert.equal(report.inventoryCorporateCount, 1);
  assert.equal(report.inventoryOtherCount, 1);

  assert.deepEqual(
    getCorporateAssetBookValue(corporateAsset),
    calculateAssetBookValue(corporateAsset)
  );
  // KPIs remain unavailable even with rows present until cross-register identity & title reconcile.
  assert.ok(getAssetEmpireKpiReadiness(snapshot).every((kpi) => kpi.available === false));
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
  assert.equal(filterAssetRegisterRows(snapshot.corporateAssets, []).length, 0);

  const vanSnap = getAssetEmpireSourceSnapshot({
    ...initial,
    universalInventory: {
      ...createInitialUniversalInventoryState(1_800_000_000_000),
      fixedAssets: {
        van1: {
          assetId: 'van1',
          itemId: 'delivery_van',
          ownerId: 'corp',
          ownerType: 'CORPORATE_ENTITY',
          locationId: 'wh',
          serialNumber: 'S1',
          acquisitionCostUsd: 38_000,
          accumulatedDepreciationUsd: 0,
          netBookValueUsd: 38_000,
          conditionScore: 100,
          operationalStatus: 'ACTIVE',
          acquiredAt: 1_800_000_000_000,
          usefulLifeDays: 1825,
          lastDepreciatedDay: 1,
          correlationId: 'c1',
        },
        crane1: {
          assetId: 'crane1',
          itemId: 'tower_crane',
          ownerId: 'corp',
          ownerType: 'CORPORATE_ENTITY',
          locationId: 'wh',
          serialNumber: 'S2',
          acquisitionCostUsd: 120_000,
          accumulatedDepreciationUsd: 0,
          netBookValueUsd: 120_000,
          conditionScore: 100,
          operationalStatus: 'ACTIVE',
          acquiredAt: 1_800_000_000_000,
          usefulLifeDays: 3650,
          lastDepreciatedDay: 1,
          correlationId: 'c2',
        },
      },
    },
  });
  assert.equal(
    filterAssetRegisterRows(vanSnap.corporateInventoryAssets, ASSET_EMPIRE_CATEGORY_TERMS['automotive-mobility']!).length,
    1
  );
  assert.equal(
    filterAssetRegisterRows(vanSnap.corporateInventoryAssets, ASSET_EMPIRE_CATEGORY_TERMS['industrial-assets']!).length,
    1
  );
});


