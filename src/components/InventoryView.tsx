import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Factory,
  Lock,
  Package,
  Search,
  ShieldCheck,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';
import { fromNumber } from '../engine/bigNum';
import { getPersonalFundsBalance } from '../engine/finance/core';
import {
  CANONICAL_LOCATIONS,
  createInitialUniversalInventoryState,
  evaluateReplenishmentTriggers,
  getInventoryValuationSummary,
  getLocationStockSummary,
  getLocationUsedSlots,
  getUniversalItemDef,
  UNIVERSAL_ITEM_CATALOGUE,
  verifyPhysicalConservation,
  type InventoryAssetClass,
  type InventoryFundingSource,
} from '../engine/inventory';
import type { EconomicSummary, GameState, NavTab } from '../engine/types';
import { formatMoney } from '../utils/format';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

type InventoryTabId = 'lots' | 'locations' | 'logistics' | 'production' | 'audit';

interface ProductionRecipePreset {
  id: string;
  label: string;
  facilityLocationId: string;
  ownerId: string;
  ownerType: 'FACTORY' | 'RESTAURANT' | 'CONSTRUCTION';
  outputItemId: string;
  defaultOutputQty: number;
  processingCostUsd: number;
  inputs: Array<{ itemId: string; quantityPerOutputUnit: number }>;
}

const PRODUCTION_PRESETS: readonly ProductionRecipePreset[] = [
  {
    id: 'recipe-food-ingredients',
    label: 'Mill Raw Agri -> Bulk Food Ingredients',
    facilityLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    ownerId: 'corp:manufacturing_ops',
    ownerType: 'FACTORY',
    outputItemId: 'food_ingredients',
    defaultOutputQty: 2,
    processingCostUsd: 35,
    inputs: [{ itemId: 'raw_agri_commodities', quantityPerOutputUnit: 1 }],
  },
  {
    id: 'recipe-packaged-food',
    label: 'Pack Bulk Ingredients -> Packaged Food Cases',
    facilityLocationId: CANONICAL_LOCATIONS.FACTORY_FLOOR,
    ownerId: 'corp:manufacturing_ops',
    ownerType: 'FACTORY',
    outputItemId: 'packaged_food',
    defaultOutputQty: 10,
    processingCostUsd: 25,
    inputs: [
      { itemId: 'food_ingredients', quantityPerOutputUnit: 0.1 },
      { itemId: 'packaging_supplies', quantityPerOutputUnit: 1 },
    ],
  },
  {
    id: 'recipe-meal-kits',
    label: 'Prep Packaged Food -> Culinary Meal Kits',
    facilityLocationId: CANONICAL_LOCATIONS.RESTAURANT_KITCHEN,
    ownerId: 'corp:restaurant_ops',
    ownerType: 'RESTAURANT',
    outputItemId: 'household_meal_kit',
    defaultOutputQty: 5,
    processingCostUsd: 15,
    inputs: [{ itemId: 'packaged_food', quantityPerOutputUnit: 1 }],
  },
  {
    id: 'recipe-precast-concrete',
    label: 'Cast Cement & Steel -> Precast Concrete Slabs',
    facilityLocationId: CANONICAL_LOCATIONS.CONSTRUCTION_SITE,
    ownerId: 'corp:construction_ops',
    ownerType: 'CONSTRUCTION',
    outputItemId: 'precast_concrete_batch',
    defaultOutputQty: 2,
    processingCostUsd: 120,
    inputs: [
      { itemId: 'cement_aggregate', quantityPerOutputUnit: 2 },
      { itemId: 'steel', quantityPerOutputUnit: 0.1 },
    ],
  },
];

const ASSET_CLASS_LABELS: Record<InventoryAssetClass, string> = {
  RAW_MATERIAL: 'Raw Material',
  WORK_IN_PROGRESS: 'WIP',
  FINISHED_GOOD: 'Finished Good',
  CONSUMABLE: 'Consumable',
  FIXED_ASSET: 'Fixed Asset',
};

export interface InventoryActionDispatcher {
  onProcureStock: (input: {
    itemId: string;
    locationId: string;
    quantity: number;
    fundingSource: InventoryFundingSource;
  }) => void;
  onTransferStock: (input: {
    itemId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    notes?: string;
  }) => void;
  onReserveStock: (input: {
    itemId: string;
    locationId: string;
    quantity: number;
    purpose: string;
  }) => void;
  onReleaseReservation: (reservationId: string) => void;
  onCommitReservation: (reservationId: string) => void;
  onDispatchShipment: (input: {
    itemId: string;
    sourceLocationId: string;
    destinationLocationId: string;
    quantity: number;
    transitDurationMs: number;
  }) => void;
  onReceiveShipment: (shipmentId: string, damagedOrLostQuantity?: number) => void;
  onExecuteProductionBatch: (input: {
    facilityLocationId: string;
    ownerId: string;
    ownerType: string;
    outputItemId: string;
    outputQuantity: number;
    processingCostUsd: number;
    inputs: Array<{ itemId: string; quantityPerOutputUnit: number }>;
  }) => void;
  onConsumeStock: (input: {
    itemId: string;
    locationId: string;
    quantity: number;
    purpose: string;
  }) => void;
  onDisposeQuarantined: (lotId: string, reason: string) => void;
  onCapitalizeFixedAsset: (input: {
    itemId: string;
    locationId: string;
    fundingSource: InventoryFundingSource;
    serialNumber?: string;
  }) => void;
}

interface InventoryViewProps {
  state: GameState;
  economy: EconomicSummary;
  actions: InventoryActionDispatcher;
  onNavigate?: (tab: NavTab) => void;
}

function formatWholeUsd(usd: number, settings: GameState['settings']): string {
  return formatMoney(fromNumber(Math.max(0, Math.round(usd))), settings);
}

export function InventoryView({ state, economy, actions, onNavigate }: InventoryViewProps) {
  const nowMs = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const inv = useMemo(
    () => state.universalInventory ?? createInitialUniversalInventoryState(nowMs),
    [state.universalInventory, nowMs]
  );

  const [activeTab, setActiveTab] = useState<InventoryTabId>('lots');
  const [assetFilter, setAssetFilter] = useState<'ALL' | InventoryAssetClass>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Procurement form state
  const stockItems = useMemo(
    () => UNIVERSAL_ITEM_CATALOGUE.filter((item) => item.assetClass !== 'FIXED_ASSET'),
    []
  );
  const fixedAssetItems = useMemo(
    () => UNIVERSAL_ITEM_CATALOGUE.filter((item) => item.assetClass === 'FIXED_ASSET'),
    []
  );
  const activeLocations = useMemo(
    () =>
      Object.values(inv.locations).filter(
        (loc) => loc.active && loc.locationType !== 'IN_TRANSIT_CARRIER'
      ),
    [inv.locations]
  );

  const [procureItemId, setProcureItemId] = useState<string>('packaged_food');
  const [procureLocationId, setProcureLocationId] = useState<string>(CANONICAL_LOCATIONS.PLAYER_LOCKER);
  const [procureQty, setProcureQty] = useState<string>('5');
  const [fundingSource, setFundingSource] = useState<InventoryFundingSource>(
    economy.totalBusinessesOwned > 0 ? 'CORPORATE' : 'PERSONAL'
  );

  // Transfer form state
  const [transferItemId, setTransferItemId] = useState<string>('packaged_food');
  const [transferFromId, setTransferFromId] = useState<string>(CANONICAL_LOCATIONS.CORP_WAREHOUSE);
  const [transferToId, setTransferToId] = useState<string>(CANONICAL_LOCATIONS.RETAILER_STOREFRONT);
  const [transferQty, setTransferQty] = useState<string>('2');

  // Dispatch shipment form state
  const [shipItemId, setShipItemId] = useState<string>('packaged_food');
  const [shipFromId, setShipFromId] = useState<string>(CANONICAL_LOCATIONS.DISTRIBUTOR_HUB);
  const [shipToId, setShipToId] = useState<string>(CANONICAL_LOCATIONS.HOUSEHOLD_PANTRY);
  const [shipQty, setShipQty] = useState<string>('2');
  const [shipEtaSec, setShipEtaSec] = useState<string>('15');
  const [damageByShipment, setDamageByShipment] = useState<Record<string, string>>({});

  // Production transform & Fixed asset form state
  const [presetId, setPresetId] = useState<string>(PRODUCTION_PRESETS[0].id);
  const [batchOutputQty, setBatchOutputQty] = useState<string>(String(PRODUCTION_PRESETS[0].defaultOutputQty));
  const [fixedItemId, setFixedItemId] = useState<string>(fixedAssetItems[0]?.itemId ?? 'commercial_kitchen_oven');
  const [fixedLocationId, setFixedLocationId] = useState<string>(CANONICAL_LOCATIONS.RESTAURANT_KITCHEN);
  const [fixedFunding, setFixedFunding] = useState<InventoryFundingSource>(
    economy.totalBusinessesOwned > 0 ? 'CORPORATE' : 'PERSONAL'
  );

  const valuation = useMemo(() => getInventoryValuationSummary(inv), [inv]);
  const conservation = useMemo(() => verifyPhysicalConservation(inv), [inv]);
  const alerts = useMemo(() => evaluateReplenishmentTriggers(inv), [inv]);

  const inTransitCount = useMemo(
    () =>
      Object.values(inv.shipments)
        .filter((s) => s.status === 'IN_TRANSIT')
        .reduce((sum, s) => sum + s.quantityDispatched, 0),
    [inv.shipments]
  );

  const filteredLots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return Object.values(inv.lots)
      .filter((lot) => lot.quantity > 0 || lot.quarantined)
      .filter((lot) => (assetFilter === 'ALL' ? true : lot.assetClass === assetFilter))
      .filter((lot) => (locationFilter === 'ALL' ? true : lot.locationId === locationFilter))
      .filter((lot) => {
        if (!q) return true;
        const def = getUniversalItemDef(lot.itemId);
        return (
          lot.itemId.toLowerCase().includes(q) ||
          lot.batchCode.toLowerCase().includes(q) ||
          (def?.name.toLowerCase().includes(q) ?? false) ||
          (def?.sku.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (a.expiresAt !== null && b.expiresAt !== null) return a.expiresAt - b.expiresAt;
        if (a.expiresAt !== null) return -1;
        if (b.expiresAt !== null) return 1;
        return a.manufacturedAt - b.manufacturedAt;
      });
  }, [inv.lots, assetFilter, locationFilter, searchQuery]);

  const reservationsList = useMemo(
    () => Object.values(inv.reservations).slice().reverse(),
    [inv.reservations]
  );
  const shipmentsList = useMemo(
    () => Object.values(inv.shipments).slice().reverse(),
    [inv.shipments]
  );
  const fixedAssetsList = useMemo(
    () => Object.values(inv.fixedAssets).slice().reverse(),
    [inv.fixedAssets]
  );
  const recentLedger = useMemo(() => inv.ledger.slice(-40).reverse(), [inv.ledger]);
  const recentAudit = useMemo(() => inv.auditTrail.slice(-30).reverse(), [inv.auditTrail]);

  const personalSavings = getPersonalFundsBalance(state.personalFinance);
  const selectedProcureDef = getUniversalItemDef(procureItemId) ?? stockItems[0];
  const parsedProcureQty = Math.max(0, Number(procureQty) || 0);
  const procureTotalUsd = Math.round(parsedProcureQty * (selectedProcureDef?.referenceUnitCostUsd ?? 0));

  const selectedFixedDef = getUniversalItemDef(fixedItemId) ?? fixedAssetItems[0];
  const selectedPreset = PRODUCTION_PRESETS.find((p) => p.id === presetId) ?? PRODUCTION_PRESETS[0];

  const tabs: Array<{ id: InventoryTabId; label: string; count?: number }> = [
    { id: 'lots', label: 'Stock & Lots', count: filteredLots.length },
    { id: 'locations', label: 'Procure & Locations', count: activeLocations.length },
    { id: 'logistics', label: 'Transit & Reserves', count: shipmentsList.filter((s) => s.status === 'IN_TRANSIT').length },
    { id: 'production', label: 'Production & Fixed Assets', count: fixedAssetsList.length },
    { id: 'audit', label: 'Ledger & Catalogue', count: inv.ledger.length },
  ];

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      <ModuleBanner
        compact
        imageSrc={VISUAL_ASSETS.operationsLogistics}
        imageAlt="Automated maritime logistics and warehouse inventory hub"
        kicker="Universal Resource Ledger · Physical Conservation"
        title="Inventory & Logistics"
        description={`${Object.keys(inv.locations).length} storage nodes · ${UNIVERSAL_ITEM_CATALOGUE.length} canonical SKUs across Raw Materials, WIP, Finished Goods, Consumables, and Fixed Assets.`}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                conservation.ok
                  ? 'border-[var(--border-gold)] bg-[var(--bg-obsidian)] text-[var(--accent-champagne)]'
                  : 'border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] text-[var(--led-critical)]'
              }`}
            >
              {conservation.ok ? (
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-[var(--led-critical)]" aria-hidden="true" />
              )}
              <span>{conservation.ok ? 'Conservation Verified' : 'Ledger Drift Alert'}</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('operations')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Supply Chain Ops</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        }
      />

      {/* 4-Column Executive KPI Strip */}
      <section
        aria-label="Universal Inventory Summary"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg bg-[var(--border-subtle)] border border-[var(--border-subtle)]"
      >
        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] truncate">Stock Valuation</div>
          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[var(--accent-gold-bright)] truncate">
            {formatWholeUsd(valuation.totalInventoryValueUsd, state.settings)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
            Recv {inv.totalCumulativeReceivedUnits} · Cons {inv.totalCumulativeConsumedUnits}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] truncate">Fixed Assets (NBV)</div>
          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[var(--text-primary)] truncate">
            {formatWholeUsd(valuation.totalFixedAssetNetBookValueUsd, state.settings)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
            {fixedAssetsList.length} capitalized unit{fixedAssetsList.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] truncate">Physical Units</div>
          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[var(--accent-champagne)] truncate">
            {valuation.totalOnHandUnits.toLocaleString('en-US')} on-hand
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
            Avail {valuation.totalAvailableUnits} · Res {valuation.totalReservedUnits} · Transit {inTransitCount}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="text-[11px] text-[var(--text-muted)] truncate">Available Funds</div>
          <div className="mt-0.5 font-mono tabular-nums text-base font-semibold text-[var(--text-primary)] truncate">
            Corp {formatMoney(state.cash, state.settings)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
            Personal {formatMoney(personalSavings, state.settings)} · Alerts {alerts.length}
          </div>
        </div>
      </section>

      {/* Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Inventory workspace sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-md border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-[var(--border-gold)] bg-[var(--accent-gold-muted)] text-[var(--accent-champagne)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="font-mono tabular-nums text-[11px] text-[var(--accent-gold)]">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: STOCK & LOTS LEDGER */}
      {activeTab === 'lots' && (
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'All Classes' },
                  { id: 'RAW_MATERIAL', label: 'Raw Materials' },
                  { id: 'WORK_IN_PROGRESS', label: 'WIP' },
                  { id: 'FINISHED_GOOD', label: 'Finished Goods' },
                  { id: 'CONSUMABLE', label: 'Consumables' },
                ] as const
              ).map((cls) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setAssetFilter(cls.id)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    assetFilter === cls.id
                      ? 'border-[var(--border-gold)] bg-[var(--accent-gold-muted)] text-[var(--accent-champagne)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cls.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search SKU, item, or batch..."
                  aria-label="Search inventory lots"
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-gold)]"
                />
              </div>

              <select
                aria-label="Filter by storage location"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-gold)]"
              >
                <option value="ALL">All Locations ({Object.keys(inv.locations).length})</option>
                {Object.values(inv.locations).map((loc) => (
                  <option key={loc.locationId} value={loc.locationId}>
                    {loc.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredLots.length === 0 ? (
            <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-6 text-center space-y-3">
              <Package className="mx-auto h-7 w-7 text-[var(--accent-gold)]" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  No Physical Stock Lots Match Current Filters
                </h2>
                <p className="text-xs text-[var(--text-secondary)] max-w-xl mx-auto">
                  Every physical resource begins with legitimate procurement, harvest, production, or government allocation. Procure stock using personal savings or corporate cash, or inspect your 12 canonical storage depots.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('locations')}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <span>Procure or Transfer Stock</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 pr-3 font-medium">Item / Batch</th>
                    <th className="py-2 px-3 font-medium">Location &amp; Owner</th>
                    <th className="py-2 px-3 font-medium text-right">On-Hand</th>
                    <th className="py-2 px-3 font-medium text-right">Avail / Res</th>
                    <th className="py-2 px-3 font-medium">Quality / Condition</th>
                    <th className="py-2 px-3 font-medium text-right">Value</th>
                    <th className="py-2 pl-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredLots.map((lot) => {
                    const def = getUniversalItemDef(lot.itemId);
                    const loc = inv.locations[lot.locationId];
                    const avail = Math.max(0, lot.quantity - lot.reservedQuantity);
                    const unit = def?.baseUnit ?? 'unit';
                    const isQuarantined =
                      lot.quarantined || lot.condition === 'EXPIRED' || lot.condition === 'DAMAGED';
                    return (
                      <tr key={lot.lotId} className="hover:bg-[var(--bg-inset)]/60 transition-colors">
                        <td className="py-2.5 pr-3 align-top">
                          <div className="font-medium text-[var(--text-primary)]">
                            {def?.name ?? lot.itemId}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)]">
                            {def?.sku ?? lot.itemId} · {ASSET_CLASS_LABELS[lot.assetClass]} · {lot.batchCode}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="text-[var(--text-primary)]">{loc?.label ?? lot.locationId}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {lot.ownerType} · {lot.originType}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-primary)] align-top">
                          {lot.quantity} {unit}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--text-secondary)] align-top">
                          {avail} / {lot.reservedQuantity}
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div
                            className={`font-medium ${
                              isQuarantined
                                ? 'text-[var(--led-critical)]'
                                : lot.condition === 'DEGRADED'
                                  ? 'text-[var(--led-warning)]'
                                  : 'text-[var(--accent-champagne)]'
                            }`}
                          >
                            {lot.condition} ({lot.qualityScore}/100)
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-[var(--text-muted)]">
                            {lot.expiresAt !== null
                              ? `Exp ${Math.max(0, Math.round((lot.expiresAt - nowMs) / 3600000))}h`
                              : 'Non-perishable'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[var(--accent-gold-soft)] align-top">
                          {formatWholeUsd(lot.quantity * lot.unitCostUsd, state.settings)}
                        </td>
                        <td className="py-2.5 pl-3 text-right align-top">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!isQuarantined && avail >= 1 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    actions.onReserveStock({
                                      itemId: lot.itemId,
                                      locationId: lot.locationId,
                                      quantity: 1,
                                      purpose: `Reserve 1 ${unit} from ${lot.batchCode}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--border-gold)] cursor-pointer whitespace-nowrap"
                                >
                                  <Lock className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
                                  <span>Reserve 1</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    actions.onConsumeStock({
                                      itemId: lot.itemId,
                                      locationId: lot.locationId,
                                      quantity: 1,
                                      purpose: `Operational consumption (${lot.batchCode})`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--border-gold)] cursor-pointer whitespace-nowrap"
                                >
                                  <span>Consume 1</span>
                                </button>
                              </>
                            )}
                            {isQuarantined && lot.quantity > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  actions.onDisposeQuarantined(lot.lotId, 'Spoilage / quality disposal')
                                }
                                className="inline-flex items-center gap-1 rounded border border-[var(--led-critical-border)] bg-[var(--led-critical-bg)] px-2 py-1 text-[11px] text-[var(--led-critical)] hover:opacity-90 cursor-pointer whitespace-nowrap"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                <span>Dispose</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PROCURE, TRANSFER & STORAGE LOCATIONS */}
      {activeTab === 'locations' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Paid Procurement Form */}
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                  Procure Physical Stock (Whole-USD Settled)
                </h2>
                <span className="font-mono tabular-nums text-[11px] text-[var(--accent-gold)]">
                  Est. {formatWholeUsd(procureTotalUsd, state.settings)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">Funding Account</span>
                  <select
                    value={fundingSource}
                    onChange={(e) => setFundingSource(e.target.value as InventoryFundingSource)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="PERSONAL">
                      Personal Savings ({formatMoney(personalSavings, state.settings)})
                    </option>
                    <option value="CORPORATE">
                      Corporate Cash ({formatMoney(state.cash, state.settings)})
                    </option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">Destination Location</span>
                  <select
                    value={procureLocationId}
                    onChange={(e) => setProcureLocationId(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {activeLocations.map((loc) => (
                      <option key={loc.locationId} value={loc.locationId}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">Catalogue Item</span>
                  <select
                    value={procureItemId}
                    onChange={(e) => setProcureItemId(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {stockItems.map((item) => (
                      <option key={item.itemId} value={item.itemId}>
                        {item.name} (${item.referenceUnitCostUsd.toLocaleString('en-US')}/{item.baseUnit})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    Quantity ({selectedProcureDef?.baseUnit ?? 'unit'})
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={procureQty}
                    onChange={(e) => setProcureQty(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono tabular-nums text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={parsedProcureQty <= 0}
                onClick={() =>
                  actions.onProcureStock({
                    itemId: procureItemId,
                    locationId: procureLocationId,
                    quantity: parsedProcureQty,
                    fundingSource,
                  })
                }
                className="w-full rounded-md bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                Purchase &amp; Receive Into Ledger ({formatWholeUsd(procureTotalUsd, state.settings)})
              </button>
            </section>

            {/* Double-Entry FEFO Transfer Form */}
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                  Conserved FEFO Stock Transfer
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">Zero quantity creation</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">From Location</span>
                  <select
                    value={transferFromId}
                    onChange={(e) => setTransferFromId(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {activeLocations.map((loc) => (
                      <option key={loc.locationId} value={loc.locationId}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">To Location</span>
                  <select
                    value={transferToId}
                    onChange={(e) => setTransferToId(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {activeLocations.map((loc) => (
                      <option key={loc.locationId} value={loc.locationId}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">Item</span>
                  <select
                    value={transferItemId}
                    onChange={(e) => setTransferItemId(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                  >
                    {stockItems.map((item) => (
                      <option key={item.itemId} value={item.itemId}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[11px] text-[var(--text-muted)]">Quantity</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={transferQty}
                    onChange={(e) => setTransferQty(e.target.value)}
                    className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono tabular-nums text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={(Number(transferQty) || 0) <= 0 || transferFromId === transferToId}
                onClick={() =>
                  actions.onTransferStock({
                    itemId: transferItemId,
                    fromLocationId: transferFromId,
                    toLocationId: transferToId,
                    quantity: Number(transferQty) || 0,
                  })
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[var(--border-gold)] bg-[var(--accent-gold-muted)] px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Execute FEFO Double-Entry Transfer</span>
              </button>
            </section>
          </div>

          {/* 12 Canonical Storage Locations */}
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
              Storage Locations &amp; Capacity ({Object.keys(inv.locations).length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.values(inv.locations).map((loc) => {
                const used = getLocationUsedSlots(inv, loc.locationId);
                const summary = getLocationStockSummary(inv, loc.locationId);
                const ratio = loc.capacitySlots > 0 ? Math.min(1, used / loc.capacitySlots) : 0;
                return (
                  <div
                    key={loc.locationId}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {loc.label}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {loc.ownerType} · {loc.coldStorage ? 'Cold Storage' : 'Ambient'} · Sec {loc.securityLevel}%
                        </div>
                      </div>
                      <Warehouse className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                      <span>On-Hand {summary.onHand}</span>
                      <span>Res {summary.reserved}</span>
                      <span>
                        Slots {used}/{loc.capacitySlots}
                      </span>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                      <div
                        className="h-full bg-[var(--accent-gold)] transition-transform origin-left"
                        style={{ width: `${Math.max(2, Math.round(ratio * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: IN-TRANSIT & STOCK RESERVATIONS */}
      {activeTab === 'logistics' && (
        <div className="space-y-4">
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
              Dispatch In-Transit Carrier Shipment
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Item</span>
                <select
                  value={shipItemId}
                  onChange={(e) => setShipItemId(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  {stockItems.map((item) => (
                    <option key={item.itemId} value={item.itemId}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Origin</span>
                <select
                  value={shipFromId}
                  onChange={(e) => setShipFromId(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  {activeLocations.map((loc) => (
                    <option key={loc.locationId} value={loc.locationId}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Destination</span>
                <select
                  value={shipToId}
                  onChange={(e) => setShipToId(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  {activeLocations.map((loc) => (
                    <option key={loc.locationId} value={loc.locationId}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Quantity</span>
                <input
                  type="number"
                  min={1}
                  value={shipQty}
                  onChange={(e) => setShipQty(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono tabular-nums text-xs text-[var(--text-primary)]"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Transit ETA (sec)</span>
                <input
                  type="number"
                  min={1}
                  value={shipEtaSec}
                  onChange={(e) => setShipEtaSec(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono tabular-nums text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={(Number(shipQty) || 0) <= 0 || shipFromId === shipToId}
              onClick={() =>
                actions.onDispatchShipment({
                  itemId: shipItemId,
                  sourceLocationId: shipFromId,
                  destinationLocationId: shipToId,
                  quantity: Number(shipQty) || 0,
                  transitDurationMs: Math.max(1000, (Number(shipEtaSec) || 15) * 1000),
                })
              }
              className="inline-flex items-center gap-2 rounded-md border border-[var(--border-gold)] bg-[var(--accent-gold-muted)] px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dispatch Carrier Shipment</span>
            </button>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                In-Transit Shipments ({shipmentsList.length})
              </h2>
              {shipmentsList.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No shipments dispatched yet. Shipments automatically arrive when ETA elapses or can be manually reconciled upon delivery.
                </p>
              ) : (
                <div className="space-y-2">
                  {shipmentsList.map((ship) => {
                    const def = getUniversalItemDef(ship.itemId);
                    const fromLabel = inv.locations[ship.sourceLocationId]?.label ?? ship.sourceLocationId;
                    const toLabel = inv.locations[ship.destinationLocationId]?.label ?? ship.destinationLocationId;
                    const dmg = Number(damageByShipment[ship.shipmentId] ?? '0') || 0;
                    return (
                      <div
                        key={ship.shipmentId}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">
                            {def?.name ?? ship.itemId} · {ship.quantityDispatched} {def?.baseUnit ?? 'unit'}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--accent-gold)]">
                            {ship.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {fromLabel} → {toLabel}
                        </div>
                        {ship.status === 'IN_TRANSIT' && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="number"
                              min={0}
                              max={ship.quantityDispatched}
                              value={damageByShipment[ship.shipmentId] ?? '0'}
                              onChange={(e) =>
                                setDamageByShipment((prev) => ({ ...prev, [ship.shipmentId]: e.target.value }))
                              }
                              aria-label="Damaged or lost units"
                              placeholder="Loss qty"
                              className="w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => actions.onReceiveShipment(ship.shipmentId, dmg)}
                              className="rounded bg-[var(--accent-gold)] px-3 py-1 text-[11px] font-semibold text-[var(--bv-on-gold)] cursor-pointer"
                            >
                              Receive Delivery
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                Stock Reservations ({reservationsList.length})
              </h2>
              {reservationsList.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No reservations active. Use “Reserve 1” on any available lot in Stock &amp; Lots to lock stock for production or fulfillment.
                </p>
              ) : (
                <div className="space-y-2">
                  {reservationsList.map((res) => {
                    const def = getUniversalItemDef(res.itemId);
                    const loc = inv.locations[res.locationId];
                    return (
                      <div
                        key={res.reservationId}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-primary)]">
                            {def?.name ?? res.itemId} · {res.quantity} {def?.baseUnit ?? 'unit'}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--accent-gold)]">
                            {res.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {loc?.label ?? res.locationId} · {res.purpose}
                        </div>
                        {res.status === 'ACTIVE' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => actions.onCommitReservation(res.reservationId)}
                              className="rounded bg-[var(--accent-gold)] px-3 py-1 text-[11px] font-semibold text-[var(--bv-on-gold)] cursor-pointer"
                            >
                              Commit Fulfillment
                            </button>
                            <button
                              type="button"
                              onClick={() => actions.onReleaseReservation(res.reservationId)}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] text-[var(--text-primary)] cursor-pointer"
                            >
                              Release Hold
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: PRODUCTION TRANSFORM & FIXED ASSETS */}
      {activeTab === 'production' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                Manufacturing &amp; Production Transform
              </h2>
              <Factory className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] text-[var(--text-muted)]">Production Recipe</span>
                <select
                  value={presetId}
                  onChange={(e) => {
                    const next = PRODUCTION_PRESETS.find((p) => p.id === e.target.value);
                    setPresetId(e.target.value);
                    if (next) setBatchOutputQty(String(next.defaultOutputQty));
                  }}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  {PRODUCTION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Output Quantity</span>
                <input
                  type="number"
                  min={1}
                  value={batchOutputQty}
                  onChange={(e) => setBatchOutputQty(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 font-mono tabular-nums text-xs text-[var(--text-primary)]"
                />
              </label>

              <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5 space-y-1">
                <div className="text-[11px] text-[var(--text-muted)]">Required Inputs</div>
                {selectedPreset.inputs.map((inp) => {
                  const def = getUniversalItemDef(inp.itemId);
                  const needed = (Number(batchOutputQty) || 0) * inp.quantityPerOutputUnit;
                  const avail = getLocationStockSummary(inv, selectedPreset.facilityLocationId, inp.itemId).available;
                  return (
                    <div key={inp.itemId} className="flex justify-between font-mono text-[11px]">
                      <span className="text-[var(--text-secondary)] truncate">{def?.name ?? inp.itemId}</span>
                      <span className={avail >= needed ? 'text-[var(--accent-gold)]' : 'text-[var(--led-critical)]'}>
                        {avail}/{needed}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={(Number(batchOutputQty) || 0) <= 0}
              onClick={() =>
                actions.onExecuteProductionBatch({
                  facilityLocationId: selectedPreset.facilityLocationId,
                  ownerId: selectedPreset.ownerId,
                  ownerType: selectedPreset.ownerType,
                  outputItemId: selectedPreset.outputItemId,
                  outputQuantity: Number(batchOutputQty) || 0,
                  processingCostUsd: selectedPreset.processingCostUsd,
                  inputs: selectedPreset.inputs,
                })
              }
              className="w-full rounded-md border border-[var(--border-gold)] bg-[var(--accent-gold-muted)] px-4 py-2 text-xs font-semibold text-[var(--accent-champagne)] hover:opacity-90 cursor-pointer"
            >
              Execute Batch Transform
            </button>
          </section>

          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                Fixed Assets Capitalization &amp; Register
              </h2>
              <span className="text-[11px] text-[var(--text-muted)]">Separate from stock</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <select
                value={fixedItemId}
                onChange={(e) => setFixedItemId(e.target.value)}
                aria-label="Select fixed asset"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                {fixedAssetItems.map((item) => (
                  <option key={item.itemId} value={item.itemId}>
                    {item.name} (${item.referenceUnitCostUsd.toLocaleString('en-US')})
                  </option>
                ))}
              </select>

              <select
                value={fixedLocationId}
                onChange={(e) => setFixedLocationId(e.target.value)}
                aria-label="Select fixed asset location"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                {activeLocations.map((loc) => (
                  <option key={loc.locationId} value={loc.locationId}>
                    {loc.label}
                  </option>
                ))}
              </select>

              <select
                value={fixedFunding}
                onChange={(e) => setFixedFunding(e.target.value as InventoryFundingSource)}
                aria-label="Select fixed asset funding account"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="CORPORATE">Corporate Cash</option>
                <option value="PERSONAL">Personal Savings</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                actions.onCapitalizeFixedAsset({
                  itemId: fixedItemId,
                  locationId: fixedLocationId,
                  fundingSource: fixedFunding,
                })
              }
              className="w-full rounded-md bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] hover:opacity-90 cursor-pointer"
            >
              Capitalize Fixed Asset ({formatWholeUsd(selectedFixedDef?.referenceUnitCostUsd ?? 0, state.settings)})
            </button>

            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              {fixedAssetsList.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No depreciable fixed assets capitalized yet.
                </p>
              ) : (
                fixedAssetsList.map((asset) => {
                  const def = getUniversalItemDef(asset.itemId);
                  return (
                    <div
                      key={asset.assetId}
                      className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)] truncate">
                          {def?.name ?? asset.itemId}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-muted)]">
                          {asset.serialNumber} · {asset.operationalStatus} · {asset.conditionScore}/100
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-[var(--accent-gold-bright)]">
                          NBV {formatWholeUsd(asset.netBookValueUsd, state.settings)}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Depr {formatWholeUsd(asset.accumulatedDepreciationUsd, state.settings)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: PHYSICAL LEDGER, REPLENISHMENT & CATALOGUE */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                  Double-Entry Physical Ledger ({inv.ledger.length})
                </h2>
                <CheckCircle2 className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
              </div>
              {recentLedger.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No physical movements recorded yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {recentLedger.map((entry) => (
                    <div
                      key={entry.entryId}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--text-primary)] truncate">
                          #{entry.sequence} · {entry.movementType} · {entry.itemId}
                        </div>
                        <div className="font-mono text-[var(--text-muted)] truncate">
                          {entry.fromLocationId ?? 'EXTERNAL'} → {entry.toLocationId ?? 'CONSUMED'} · corr {entry.correlationId}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0 text-[var(--accent-gold-soft)]">
                        {entry.quantity} {entry.unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
                Audit Trail &amp; Replenishment Alerts ({recentAudit.length})
              </h2>
              {alerts.length > 0 && (
                <div className="space-y-1.5">
                  {alerts.map((al) => (
                    <div
                      key={al.policyId}
                      className="rounded border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]"
                    >
                      Low Stock: {al.itemId} at {al.locationId} ({al.availableQuantity} &lt; min {al.minThreshold}) · Reorder {al.recommendedOrderQuantity}
                    </div>
                  ))}
                </div>
              )}
              {recentAudit.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No inventory audit entries recorded yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                  {recentAudit.map((aud) => (
                    <div
                      key={aud.auditId}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={aud.ok ? 'font-medium text-[var(--accent-champagne)]' : 'font-medium text-[var(--led-critical)]'}>
                          {aud.code}
                        </span>
                        <span className="font-mono text-[var(--text-muted)]">{aud.actorId}</span>
                      </div>
                      <div className="text-[var(--text-secondary)]">{aud.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--accent-champagne)]">
              Universal Item Catalogue ({UNIVERSAL_ITEM_CATALOGUE.length} SKUs)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                    <th className="py-2 pr-3 font-medium">SKU</th>
                    <th className="py-2 px-3 font-medium">Name</th>
                    <th className="py-2 px-3 font-medium">Class</th>
                    <th className="py-2 px-3 font-medium">Unit / Dim</th>
                    <th className="py-2 px-3 font-medium">Storage</th>
                    <th className="py-2 pl-3 font-medium text-right">Ref Unit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {UNIVERSAL_ITEM_CATALOGUE.map((item) => (
                    <tr key={item.itemId} className="hover:bg-[var(--bg-inset)]/50">
                      <td className="py-1.5 pr-3 font-mono text-[11px] text-[var(--accent-gold)]">{item.sku}</td>
                      <td className="py-1.5 px-3 text-[var(--text-primary)]">{item.name}</td>
                      <td className="py-1.5 px-3 text-[var(--text-secondary)]">{ASSET_CLASS_LABELS[item.assetClass]}</td>
                      <td className="py-1.5 px-3 font-mono text-[11px] text-[var(--text-secondary)]">
                        {item.baseUnit} ({item.dimension})
                      </td>
                      <td className="py-1.5 px-3 text-[11px] text-[var(--text-muted)]">
                        {item.perishable ? `Perishable · ${Math.round((item.defaultShelfLifeMs ?? 0) / 86_400_000)}d` : 'Ambient Stable'}
                      </td>
                      <td className="py-1.5 pl-3 text-right font-mono tabular-nums text-[var(--text-primary)]">
                        {formatWholeUsd(item.referenceUnitCostUsd, state.settings)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
