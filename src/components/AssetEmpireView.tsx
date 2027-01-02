import { useMemo } from 'react';
import {
  Building2,
  Factory,
  Gem,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react';
import { fromNumber, formatBN, type BigNum } from '../engine/bigNum';
import { calculateAssetBookValue } from '../engine/capitalInvestment';
import type { GameState } from '../engine/types';
import { formatUsd } from '../utils/format';
import {
  BvMetric,
  BvModuleFrame,
  BvSection,
} from './ui';
import {
  ASSET_EMPIRE_PAGES,
  type AssetEmpirePageId,
  type AssetEmpireSubsystemStatus,
} from '../assetEmpire/types';
import {
  filterAssetRegisterRows,
  getAssetEmpireSourceSnapshot,
} from '../assetEmpire/selectors';

interface AssetEmpireViewProps {
  state: GameState;
  activePage: AssetEmpirePageId;
  onSelectPage: (page: AssetEmpirePageId) => void;
}

const subsystemStatuses: readonly AssetEmpireSubsystemStatus[] = [
  { id: 'global-asset-registry', label: 'Global Asset Registry', status: 'READ_ONLY_PARTIAL', description: 'Reads the existing corporate and physical fixed-asset registers separately. World stock without legal title is excluded.' },
  { id: 'asset-marketplace', label: 'Asset Marketplace', status: 'NOT_CONNECTED', description: 'No verified asset-listing feed is connected.' },
  { id: 'asset-acquisition', label: 'Asset Acquisition', status: 'CONTRACT_ONLY', description: 'Acquisition commands require an approved backend adapter and ledger-backed settlement.' },
  { id: 'ownership-title-management', label: 'Ownership & Title Management', status: 'CONTRACT_ONLY', description: 'Asset-level title evidence is not present in the current source registers.' },
  { id: 'asset-lifecycle-management', label: 'Asset Lifecycle Management', status: 'READ_ONLY_PARTIAL', description: 'Existing lifecycle and fixed-asset status fields are displayed without creating parallel records.' },
  { id: 'asset-valuation-intelligence', label: 'Asset Valuation Intelligence', status: 'READ_ONLY_PARTIAL', description: 'Available historical cost, replacement basis, book value and appraisal status remain distinct.' },
  { id: 'asset-income-contracts', label: 'Asset Income & Contracts', status: 'NOT_CONNECTED', description: 'No asset-linked rent, royalty, lease or operating-contract feed is connected.' },
  { id: 'portfolio-wealth-intelligence', label: 'Portfolio & Wealth Intelligence', status: 'CONTRACT_ONLY', description: 'A consolidated portfolio requires reconciled asset identity, ownership, liabilities and valuation evidence.' },
];

const categoryTerms: Partial<Record<AssetEmpirePageId, readonly string[]>> = {
  'real-estate': ['real estate', 'property', 'land', 'building', 'real_estate'],
  'automotive-mobility': ['automotive', 'vehicle', 'mobility', 'car', 'truck', 'bus', 'motorcycle'],
  'industrial-assets': ['industrial', 'machinery', 'machine', 'equipment', 'plant', 'factory'],
  'maritime-aviation': ['maritime', 'vessel', 'ship', 'boat', 'aviation', 'aircraft', 'airplane'],
  'infrastructure-energy': ['infrastructure', 'energy', 'power', 'utility', 'grid', 'solar', 'wind'],
  'collectibles-intangible': ['collectible', 'art', 'jewelry', 'intangible', 'intellectual', 'software', 'patent', 'copyright'],
};

function formatCorporateAmount(value: BigNum, currency: string, state: GameState) {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    decimals: 2,
    currencySymbol: currency.toUpperCase() === 'USD' ? '$' : currency.toUpperCase() + ' ',
  });
}

function formatInventoryAmount(value: number, state: GameState) {
  if (!Number.isFinite(value)) return 'Not available';
  return formatUsd(fromNumber(value), state.settings, 0);
}

function lifecycleStatusLabel(status: string) {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusPill({ children, tone = 'neutral' }: { children: string; tone?: 'neutral' | 'warning' | 'success' }) {
  const toneClass = tone === 'warning'
    ? 'border-[#A88932]/40 bg-[#A88932]/10 text-[#E8C875]'
    : tone === 'success'
      ? 'border-[#A88932]/40 bg-[#A88932]/10 text-[#E8C875]'
      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)]';
  return <span className={'inline-flex items-center rounded-sm border px-2 py-1 text-[10px] font-medium ' + toneClass}>{children}</span>;
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-md border border-dashed border-[var(--border-subtle)] bg-[var(--bg-inset)] px-5 py-7 text-center">
      <LockKeyhole className="mb-2 h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">{description}</p>
    </div>
  );
}

function DisabledAction({ label, reason }: { label: string; reason: string }) {
  return (
    <div className="space-y-1">
      <button
        type="button"
        disabled
        title={reason}
        aria-disabled="true"
        className="inline-flex min-h-9 cursor-not-allowed items-center gap-2 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] opacity-65"
      >
        <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
      <p className="max-w-sm text-[10px] leading-relaxed text-[var(--text-muted)]">{reason}</p>
    </div>
  );
}

function CorporateRegisterTable({
  rows,
  state,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['corporateAssets'];
  state: GameState;
}) {
  if (rows.length === 0) {
    return <EmptyState title="No corporate lifecycle assets recorded" description="The corporate capital register contains no matching asset records. No assets are being inferred from company profiles or modeled world stock." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[740px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            <th className="px-3 py-2 font-medium">Asset / Class</th>
            <th className="px-3 py-2 font-medium">Registered entity</th>
            <th className="px-3 py-2 font-medium">Lifecycle</th>
            <th className="px-3 py-2 text-right font-medium">Historical cost</th>
            <th className="px-3 py-2 text-right font-medium">Book value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ asset, ownerLabel }) => (
            <tr key={asset.id} className="border-b border-[var(--border-subtle)] last:border-0">
              <td className="px-3 py-3">
                <div className="font-medium text-[var(--text-primary)]">{asset.assetClass}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{asset.id}</div>
              </td>
              <td className="px-3 py-3 text-[var(--text-secondary)]">{ownerLabel}</td>
              <td className="px-3 py-3"><StatusPill>{lifecycleStatusLabel(asset.status)}</StatusPill></td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">{formatCorporateAmount(asset.capitalizedCost, asset.currency, state)}</td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">{formatCorporateAmount((awaitBookValue(asset)), asset.currency, state)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function awaitBookValue(asset: ReturnType<typeof getAssetEmpireSourceSnapshot>['corporateAssets'][number]['asset']) {
  // Imported selector keeps the calculation on the existing capital asset domain model.
  return asset.capitalizedCost.m === 0 && asset.fairMarketValueStatus === 'UNASSESSED'
    ? asset.capitalizedCost
    : calculateBookValue(asset);
}

function InventoryRegisterTable({
  rows,
  state,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['inventoryAssets'];
  state: GameState;
}) {
  if (rows.length === 0) {
    return <EmptyState title="No universal fixed assets recorded" description="The physical fixed-asset register contains no matching asset records. Stock lots and modeled global equipment are not reclassified as player-owned assets." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[740px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            <th className="px-3 py-2 font-medium">Asset / Item ID</th>
            <th className="px-3 py-2 font-medium">Owner scope</th>
            <th className="px-3 py-2 font-medium">Operational status</th>
            <th className="px-3 py-2 text-right font-medium">Historical cost</th>
            <th className="px-3 py-2 text-right font-medium">Book value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ asset, ownerLabel }) => (
            <tr key={asset.assetId} className="border-b border-[var(--border-subtle)] last:border-0">
              <td className="px-3 py-3">
                <div className="font-medium text-[var(--text-primary)]">{asset.itemId}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
              </td>
              <td className="px-3 py-3 text-[var(--text-secondary)]">{ownerLabel}</td>
              <td className="px-3 py-3"><StatusPill>{lifecycleStatusLabel(asset.operationalStatus)}</StatusPill></td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</td>
              <td className="px-3 py-3 text-right font-mono tabular-nums text-[var(--text-primary)]">{formatInventoryAmount(asset.netBookValueUsd, state)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AssetEmpireOverview({
  snapshot,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
}) {
  const metrics = [
    { label: 'Owned Assets', detail: 'Asset-level ownership reconciliation is not connected.' },
    { label: 'Estimated Portfolio Value', detail: 'No reconciled portfolio valuation snapshot is available.' },
    { label: 'Net Asset Equity', detail: 'Asset values and secured liabilities are not reconciled.' },
    { label: 'Monthly Asset Cashflow', detail: 'No asset-linked income and expense contracts are connected.' },
    { label: 'Active Contracts', detail: 'No asset contract register is connected.' },
  ];
  return (
    <div className="space-y-4">
      <BvSection title="Portfolio intelligence" kicker="ASSET POSITION" description="These metrics remain unavailable until ownership, valuation, liabilities and asset cashflows share an auditable source.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {metrics.map((metric) => (
            <BvMetric
              key={metric.label}
              label={metric.label}
              value="Not available"
              detail={metric.detail}
              tone="warning"
              valueStyle="plain"
              surface
            />
          ))}
        </div>
      </BvSection>

      <BvSection title="Existing source registers" kicker="READ-ONLY COVERAGE" description="Register row counts are shown separately. They are not a consolidated owned-asset count and must not be summed into net worth.">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
            <div className="flex items-center gap-2 text-[var(--accent-champagne)]">
              <Building2 className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold">Corporate capital register</span>
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{snapshot.corporateAssets.length}</div>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">Corporate lifecycle records · owner entity retained · not merged with inventory assets.</p>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4">
            <div className="flex items-center gap-2 text-[var(--accent-champagne)]">
              <Factory className="h-4 w-4" aria-hidden="true" />
              <span className="text-xs font-semibold">Universal inventory fixed assets</span>
            </div>
            <div className="mt-3 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">{snapshot.inventoryAssets.length}</div>
            <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">Physical fixed-asset register rows · owner type and owner ID retained · separate source.</p>
          </div>
        </div>
      </BvSection>

      <BvSection title="Eight subsystems" kicker="IMPLEMENTATION COVERAGE">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {subsystemStatuses.map((subsystem) => (
            <div key={subsystem.id} className="flex items-start justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">{subsystem.label}</div>
                <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">{subsystem.description}</p>
              </div>
              <StatusPill tone={subsystem.status === 'READ_ONLY_PARTIAL' ? 'success' : 'warning'}>
                {subsystem.status === 'READ_ONLY_PARTIAL' ? 'Read only' : subsystem.status === 'CONTRACT_ONLY' ? 'Contract only' : 'Not connected'}
              </StatusPill>
            </div>
          ))}
        </div>
      </BvSection>

      <div className="rounded-md border border-[#A88932]/35 bg-[#A88932]/5 p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        <div className="flex items-center gap-2 font-semibold text-[#E8C875]"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Data integrity boundary</div>
        <p className="mt-1">Global modeled world assets do not imply legal title, and a physical inventory record is not automatically a corporate capital asset. No cross-register total, duplicate elimination, cash balance or net-worth estimate is inferred here.</p>
      </div>
    </div>
  );
}

function MarketplacePage() {
  return (
    <div className="space-y-4">
      <BvSection title="Verified asset listings" kicker="MARKETPLACE" description="Only listings with a seller, asset identity, asking amount, currency, effective date and evidence reference may appear here.">
        <EmptyState title="Marketplace is not connected" description="No verified marketplace listing feed is available. No sample listings, asking prices or sellers are generated for this screen." />
        <div className="mt-3 flex flex-wrap gap-3">
          <DisabledAction label="Create asset listing" reason="Listing creation is disabled until an authorized marketplace backend and asset-title verification are connected." />
          <DisabledAction label="Submit acquisition offer" reason="Offers are disabled until the acquisition adapter and ledger-backed settlement path are available." />
          <DisabledAction label="Acquire asset" reason="Acquisition is disabled until verified seller title, buyer authority, funding-account settlement and idempotent backend handling are connected." />
        </div>
      </BvSection>
    </div>
  );
}

function OwnershipPage() {
  return (
    <BvSection title="Ownership & title register" kicker="LEGAL INTERESTS" description="Full, fractional, beneficial, leasehold and encumbrance interests require asset-level evidence and effective dates.">
      <EmptyState title="Asset-level title data is not available" description="The current corporate OwnershipEdge describes equity ownership in legal entities; it is not proof of title to a specific asset. The fixed-asset registers do not contain a complete title chain." />
      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
        <DisabledAction label="Register ownership interest" reason="Title registration is disabled until the ownership-title adapter validates documentary evidence." />
        <DisabledAction label="Transfer ownership" reason="Ownership transfer is disabled; no title mutation or financial settlement is executed by this frontend." />
      </div>
    </BvSection>
  );
}

function AssetIncomeContractsPage() {
  return (
    <div className="space-y-4">
      <BvSection title="Asset income & contracts" kicker="CONTRACTUAL CASHFLOW" description="Rent, lease, royalty, operating, maintenance and insurance contracts must link to a specific asset and an existing ledger-backed cash settlement.">
        <EmptyState title="No asset-linked contracts" description="The current source state does not expose a reconciled asset contract register. Business revenue or general corporate cashflow is not substituted for asset income." />
        <div className="mt-3 flex flex-wrap gap-3">
          <DisabledAction label="Register contract" reason="Contract creation is disabled until the contract adapter and accounting settlement path are approved." />
          <DisabledAction label="Record asset income" reason="Income posting is disabled; this screen cannot create journal entries or credit a cash account." />
        </div>
      </BvSection>
    </div>
  );
}

function TransactionsPage({
  snapshot,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
}) {
  return (
    <div className="space-y-4">
      <BvSection title="Corporate capital journal links" kicker="EXISTING CORPORATE REGISTRY" description="Only journal entries referenced by a recorded asset sourceTransactionId are shown.">
        {snapshot.corporateAssetJournalEntries.length === 0 ? (
          <EmptyState title="No directly linked capital journal entries" description="No journal entry is linked to a corporate asset through its source transaction identifier." />
        ) : (
          <div className="space-y-2">
            {snapshot.corporateAssetJournalEntries.map((entry) => (
              <div key={entry.transactionId} className="flex flex-col justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs sm:flex-row">
                <div>
                  <div className="font-medium text-[var(--text-primary)]">{entry.description}</div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{entry.transactionId} · {entry.sourceType ?? 'source not classified'}</div>
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">{new Date(entry.postedAt).toLocaleString()}</div>
              </div>
            ))}
          </div>
        )}
      </BvSection>
      <BvSection title="Universal inventory fixed-asset events" kicker="PHYSICAL INVENTORY LEDGER" description="Capitalization and depreciation movements remain within their existing physical inventory ledger.">
        {snapshot.inventoryFixedAssetEvents.length === 0 ? (
          <EmptyState title="No fixed-asset ledger events" description="The universal inventory ledger contains no fixed-asset capitalization or depreciation events." />
        ) : (
          <div className="space-y-2">
            {snapshot.inventoryFixedAssetEvents.map((entry) => (
              <div key={entry.entryId} className="flex flex-col justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs sm:flex-row">
                <div>
                  <div className="font-medium text-[var(--text-primary)]">{entry.movementType.replaceAll('_', ' ')}</div>
                  <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{entry.entryId} · {entry.itemId} · {entry.toOwnerId ?? entry.fromOwnerId ?? 'owner unavailable'}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono tabular-nums text-[var(--text-secondary)]">{entry.quantity.toLocaleString()} {entry.unit}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{new Date(entry.timestamp).toLocaleString()}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </BvSection>
    </div>
  );
}

function ValuationPage({
  snapshot,
  state,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <BvSection title="Corporate capital assets" kicker="LIFECYCLE REGISTER" description="Each basis is displayed independently and retains the asset's recorded currency.">
          {snapshot.corporateAssets.length === 0 ? (
            <EmptyState title="No corporate assets to value" description="No corporate lifecycle asset records are present." />
          ) : (
            <div className="space-y-3">
              {snapshot.corporateAssets.map(({ asset }) => (
                <div key={asset.id} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{asset.assetClass}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{asset.id}</div>
                  <dl className="mt-3 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                    <div><dt className="text-[var(--text-muted)]">Historical cost</dt><dd className="mt-0.5 font-mono text-[var(--text-secondary)]">{formatCorporateAmount(asset.capitalizedCost, asset.currency, state)}</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Replacement cost (recorded field)</dt><dd className="mt-0.5 font-mono text-[var(--text-secondary)]">{formatCorporateAmount(asset.replacementCost, asset.currency, state)}</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Book value</dt><dd className="mt-0.5 font-mono text-[var(--text-primary)]">{formatCorporateAmount(calculateBookValue(asset), asset.currency, state)}</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Fair market value</dt><dd className="mt-0.5 font-mono text-[var(--text-secondary)]">{asset.fairMarketValueStatus === 'UNASSESSED' ? 'Unassessed' : formatCorporateAmount(asset.fairMarketValue, asset.currency, state)}</dd></div>
                  </dl>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <StatusPill>{asset.fairMarketValueStatus.replaceAll('_', ' ')}</StatusPill>
                    <StatusPill tone="warning">Replacement basis not independently verified</StatusPill>
                  </div>
                </div>
              ))}
            </div>
          )}
        </BvSection>
        <BvSection title="Universal inventory fixed assets" kicker="PHYSICAL REGISTER" description="This register contains acquisition cost and carrying value; no appraised market value is present in this record type.">
          {snapshot.inventoryAssets.length === 0 ? (
            <EmptyState title="No inventory fixed assets to value" description="No physical fixed-asset records are present." />
          ) : (
            <div className="space-y-3">
              {snapshot.inventoryAssets.map(({ asset }) => (
                <div key={asset.assetId} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{asset.itemId}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
                  <dl className="mt-3 grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                    <div><dt className="text-[var(--text-muted)]">Historical acquisition cost</dt><dd className="mt-0.5 font-mono text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Book value</dt><dd className="mt-0.5 font-mono text-[var(--text-primary)]">{formatInventoryAmount(asset.netBookValueUsd, state)}</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Replacement cost</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                    <div><dt className="text-[var(--text-muted)]">Appraised market value</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          )}
        </BvSection>
      </div>
      <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">The two register sections are intentionally not totalled. A replacement-cost field populated from acquisition cost is not treated as an independent estimate, and fair market value is appraised only when its source status explicitly says APPRAISED.</p>
    </div>
  );
}

function LifecyclePage({
  snapshot,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
}) {
  return (
    <div className="space-y-4">
      <BvSection title="Corporate asset lifecycle" kicker="ASSET LIFECYCLE RECORDS" description="Lifecycle states are read from the existing capital register without creating new state.">
        {snapshot.corporateAssets.length === 0 ? (
          <EmptyState title="No lifecycle records" description="No corporate capital assets are registered." />
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {snapshot.corporateAssets.map(({ asset, ownerLabel }) => (
              <div key={asset.id} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{asset.assetClass}</div>
                  <StatusPill>{lifecycleStatusLabel(asset.status)}</StatusPill>
                </div>
                <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{asset.id}</div>
                <div className="mt-2 text-[10px] text-[var(--text-secondary)]">Owner entity · {ownerLabel}</div>
                <div className="mt-1 text-[10px] text-[var(--text-muted)]">Condition {asset.conditionPct}% · Availability {asset.availabilityPct}%</div>
              </div>
            ))}
          </div>
        )}
      </BvSection>
      <BvSection title="Universal fixed-asset status" kicker="PHYSICAL REGISTER" description="Operational state belongs to the inventory fixed-asset model and remains distinct from corporate lifecycle states.">
        {snapshot.inventoryAssets.length === 0 ? (
          <EmptyState title="No physical fixed assets" description="No inventory fixed-asset records are available." />
        ) : (
          <div className="space-y-2">
            {snapshot.inventoryAssets.map(({ asset, ownerLabel }) => (
              <div key={asset.assetId} className="flex flex-col justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs sm:flex-row">
                <div><div className="font-medium text-[var(--text-primary)]">{asset.itemId}</div><div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{asset.assetId} · {ownerLabel}</div></div>
                <div className="flex items-center gap-2"><StatusPill>{lifecycleStatusLabel(asset.operationalStatus)}</StatusPill><span className="text-[10px] text-[var(--text-muted)]">Condition {asset.conditionScore}/100</span></div>
              </div>
            ))}
          </div>
        )}
      </BvSection>
      <div className="flex flex-wrap gap-3">
        <DisabledAction label="Record maintenance" reason="Maintenance actions are disabled here; no ASSET EMPIRE lifecycle command adapter is connected." />
        <DisabledAction label="Dispose asset" reason="Disposal is disabled; the existing source engine and accounting settlement must own that transaction." />
      </div>
    </div>
  );
}

function AssetCategoryPage({
  page,
  snapshot,
  state,
}: {
  page: AssetEmpirePageId;
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  const terms = categoryTerms[page] ?? [];
  const corporateRows = useMemo(() => filterAssetRegisterRows(snapshot.corporateAssets, terms), [snapshot.corporateAssets, terms]);
  const inventoryRows = useMemo(() => filterAssetRegisterRows(snapshot.inventoryAssets, terms), [snapshot.inventoryAssets, terms]);
  return (
    <div className="space-y-4">
      <BvSection title="Corporate capital assets" kicker="CLASSIFIED BY RECORDED ASSET CLASS" description="Only matching asset-class text is included. Unclassified assets remain in My Assets rather than being guessed into a category.">
        <CorporateRegisterTable rows={corporateRows} state={state} />
      </BvSection>
      <BvSection title="Universal inventory fixed assets" kicker="CLASSIFIED BY RECORDED ITEM ID" description="This source does not currently expose a verified category taxonomy beyond item identifiers.">
        <InventoryRegisterTable rows={inventoryRows} state={state} />
      </BvSection>
    </div>
  );
}

export function AssetEmpireView({ state, activePage, onSelectPage }: AssetEmpireViewProps) {
  const snapshot = useMemo(() => getAssetEmpireSourceSnapshot(state), [state]);
  const page = ASSET_EMPIRE_PAGES.find((item) => item.id === activePage) ?? ASSET_EMPIRE_PAGES[0];

  const content = (() => {
    switch (activePage) {
      case 'overview':
        return <AssetEmpireOverview snapshot={snapshot} />;
      case 'marketplace':
        return <MarketplacePage />;
      case 'my-assets':
        return (
          <div className="space-y-4">
            <OwnershipPage />
            <BvSection title="Corporate capital register" kicker="SOURCE A" description="Corporate lifecycle assets remain owned by the legal entity recorded on each asset row.">
              <CorporateRegisterTable rows={snapshot.corporateAssets} state={state} />
            </BvSection>
            <BvSection title="Universal inventory fixed assets" kicker="SOURCE B" description="Physical fixed assets retain their existing owner type, owner ID and inventory ledger context.">
              <InventoryRegisterTable rows={snapshot.inventoryAssets} state={state} />
            </BvSection>
          </div>
        );
      case 'real-estate':
      case 'automotive-mobility':
      case 'industrial-assets':
      case 'maritime-aviation':
      case 'infrastructure-energy':
      case 'collectibles-intangible':
        return <AssetCategoryPage page={activePage} snapshot={snapshot} state={state} />;
      case 'transactions':
        return <TransactionsPage snapshot={snapshot} />;
      case 'valuation-analytics':
        return <ValuationPage snapshot={snapshot} state={state} />;
      case 'asset-management':
        return (
          <>
            <LifecyclePage snapshot={snapshot} />
            <AssetIncomeContractsPage />
          </>
        );
      default:
        return <EmptyState title="Page unavailable" description="The selected ASSET EMPIRE page is not recognized." />;
    }
  })();

  return (
    <BvModuleFrame moduleId="asset-empire" className="mx-auto w-full max-w-[1600px] space-y-4 pb-4">
      <div className="relative overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(212,175,55,0.10),transparent_45%)]" />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-semibold tracking-[0.22em] text-[var(--accent-gold)]">
                <Gem className="h-4 w-4" aria-hidden="true" />
                BEYOND VIGINTILLION · ASSET INTELLIGENCE
              </div>
              <h1 className="mt-2 text-xl font-semibold tracking-wide text-[var(--text-primary)] sm:text-2xl">ASSET EMPIRE</h1>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-[var(--text-secondary)]">Global asset discovery, ownership evidence, lifecycle and valuation intelligence — without introducing another asset or financial ledger.</p>
            </div>
            <StatusPill tone="warning">Read-only integration</StatusPill>
          </div>
          <nav aria-label="ASSET EMPIRE pages" className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
            {ASSET_EMPIRE_PAGES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={activePage === item.id ? 'page' : undefined}
                onClick={() => onSelectPage(item.id)}
                title={item.description}
                className={'min-h-9 shrink-0 rounded-sm border px-3 py-2 text-[11px] font-medium transition-colors ' + (
                  activePage === item.id
                    ? 'border-[var(--border-gold)] bg-[var(--accent-gold-muted)] text-[var(--accent-champagne)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]'
                )}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[var(--accent-gold)]">{page.label}</div>
        <p className="text-xs text-[var(--text-muted)]">{page.description}</p>
      </div>
      {content}
    </BvModuleFrame>
  );
}

function calculateBookValue(asset: ReturnType<typeof getAssetEmpireSourceSnapshot>['corporateAssets'][number]['asset']) {
  // Keep calculation aligned with the existing corporate asset lifecycle engine.
  return calculateAssetBookValue(asset);
}
