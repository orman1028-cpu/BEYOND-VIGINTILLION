import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Landmark,
  RefreshCw,
  Scale,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  UserRound,
  Wrench,
} from 'lucide-react';
import { add, fromNumber, formatBN, ZERO, type BigNum } from '../engine/bigNum';
import { checkParentEntityCompliance } from '../engine/causal/compliance';
import { resolvePrimaryReceivingAccountCode } from '../engine/finance/banking';
import { getPersonalAccountAvailableBalance } from '../engine/finance/core';
import { hasPlayerCompanyOwnership } from '../engine/organization';
import type { GameState } from '../engine/types';
import { formatMoney, getCurrencySymbol } from '../utils/format';
import { BvModuleFrame } from './ui';
import { ASSET_EMPIRE_CATALOG } from '../assetEmpire/catalog';
import {
  ASSET_EMPIRE_PAGES,
  type AssetClassWingId,
  type AssetContractKind,
  type AssetEmpireDeed,
  type AssetEmpirePageId,
  type AssetOwnershipInterestKind,
} from '../assetEmpire/types';
import {
  ASSET_EMPIRE_CATEGORY_TERMS,
  filterAssetRegisterRows,
  filterDeedsByWing,
  getAssetEmpireKpiReadiness,
  getAssetEmpireLiveSubsystems,
  getAssetEmpireReconciliationReport,
  getAssetEmpireSourceSnapshot,
  getCorporateAssetBookValue,
} from '../assetEmpire/selectors';
import {
  ASSET_CLASS_PAGES,
  ASSET_EMPIRE_NAV_GROUPS,
  ASSET_WING_ART,
  MARKETPLACE_VERIFICATION_REQUIREMENTS,
  TITLE_INTEREST_KINDS,
  VALUATION_BASIS_NOTES,
} from './assetEmpire/wingConfig';

export interface AssetEmpireActionDispatcher {
  onAcquire: (input: {
    catalogId?: string;
    listingId?: string;
    fundingScope: 'PERSONAL' | 'CORPORATE_ENTITY';
    interestKind?: 'FULL_OWNERSHIP' | 'FRACTIONAL_OWNERSHIP';
    ownershipPercent?: number;
  }) => void;
  onReconcileLegacy: (input: {
    source: 'CORPORATE_CAPITAL_REGISTER' | 'UNIVERSAL_INVENTORY_FIXED_ASSETS';
    sourceAssetId: string;
  }) => void;
  onAppraise: (assetId: string) => void;
  onMaintain: (assetId: string) => void;
  onRegisterContract: (input: {
    assetId: string;
    kind?: AssetContractKind;
    monthlyRateUsd?: number;
  }) => void;
  onTerminateContract: (contractId: string) => void;
  onCreateListing: (input: { assetId: string; askingPriceUsd: number }) => void;
  onCancelListing: (listingId: string) => void;
  onRegisterTitle: (input: {
    assetId: string;
    interestKind: AssetOwnershipInterestKind;
    interestPercent: number | null;
    encumbranceUsd?: number;
    counterpartyId?: string;
  }) => void;
  onDispose: (assetId: string) => void;
}

interface AssetEmpireViewProps {
  state: GameState;
  activePage: AssetEmpirePageId;
  onSelectPage: (page: AssetEmpirePageId) => void;
  actions?: AssetEmpireActionDispatcher;
  onOpenCanonicalLeaderboard?: () => void;
}

function formatCorporateAmount(value: BigNum, currency: string, state: GameState) {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    decimals: 2,
    currencySymbol:
      currency.toUpperCase() === 'USD'
        ? getCurrencySymbol(state.settings.currencyDisplay)
        : `${currency.toUpperCase()} `,
  });
}

function formatInventoryAmount(value: number, state: GameState) {
  if (!Number.isFinite(value)) return 'Unavailable';
  return formatMoney(fromNumber(value), state.settings, 0);
}

function formatStatusLabel(status: string) {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ArchitecturalPlate({
  imageSrc,
  imageAlt,
  objectPosition,
  folioCode,
  eyebrow,
  title,
  description,
  heightClass = 'min-h-[190px] sm:min-h-[230px]',
  rightSlot,
}: {
  imageSrc: string;
  imageAlt: string;
  objectPosition: string;
  folioCode: string;
  eyebrow: string;
  title: string;
  description: string;
  heightClass?: string;
  rightSlot?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <header
      className={`relative overflow-hidden rounded-[6px] border border-[var(--border-gold)]/75 bg-[#09090B] ${heightClass}`}
    >
      {!failed ? (
        <img
          src={imageSrc}
          alt={imageAlt}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover opacity-72 transition-transform duration-700"
          style={{ objectPosition }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_30%,rgba(212,175,55,0.16),transparent_60%),linear-gradient(135deg,#101114,#000000)]"
        />
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(4,4,6,0.95) 0%, rgba(6,7,9,0.78) 46%, rgba(6,7,9,0.22) 100%), linear-gradient(180deg, rgba(4,4,6,0.22) 0%, rgba(4,4,6,0.82) 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#D4AF37]/70 via-[#E8C875]/30 to-transparent"
      />

      <div className="relative z-10 flex h-full flex-col justify-end gap-4 p-5 sm:p-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.24em] text-[#D4AF37]">
              <span className="font-mono text-[#E8C875]/80">{folioCode}</span>
              <span className="h-px w-6 bg-[#D4AF37]/50" aria-hidden="true" />
              <span>{eyebrow}</span>
            </div>
            <h1
              className="mt-2.5 text-2xl font-semibold tracking-[0.06em] text-[#E8C875] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {title}
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#A1A1AA] sm:text-[13px]">
              {description}
            </p>
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
      </div>
    </header>
  );
}

function DualCustodyEmblem({
  corporateCount,
  personalCount,
  corporatePhysicalCount,
}: {
  corporateCount: number;
  personalCount: number;
  corporatePhysicalCount: number;
}) {
  return (
    <div className="relative flex flex-col items-center justify-center rounded-[6px] border border-[#D4AF37]/25 bg-[#09090B]/70 px-5 py-6 backdrop-blur-sm">
      <svg
        viewBox="0 0 260 156"
        className="h-40 w-full max-w-[300px]"
        role="img"
        aria-label="Isolated asset custody architecture diagram showing Personal Custody, Corporate Capital, and Corporate Physical Holdings separated by reconciliation boundaries"
      >
        <circle cx="130" cy="78" r="68" fill="none" stroke="rgba(212,175,55,0.16)" strokeWidth="1" />
        <circle cx="130" cy="78" r="56" fill="none" stroke="rgba(212,175,55,0.10)" strokeWidth="0.75" strokeDasharray="2 4" />
        <line x1="130" y1="12" x2="130" y2="144" stroke="rgba(212,175,55,0.42)" strokeWidth="1" strokeDasharray="3 3" />
        <circle cx="76" cy="78" r="34" fill="rgba(16,17,20,0.88)" stroke="rgba(232,200,117,0.45)" strokeWidth="1" />
        <text x="76" y="75" textAnchor="middle" fill="#E8C875" fontSize="15" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {personalCount}
        </text>
        <text x="76" y="90" textAnchor="middle" fill="#A1A1AA" fontSize="7" letterSpacing="1.2">
          PERSONAL
        </text>
        <circle cx="184" cy="52" r="24" fill="rgba(16,17,20,0.88)" stroke="rgba(212,175,55,0.42)" strokeWidth="1" />
        <text x="184" y="50" textAnchor="middle" fill="#E8C875" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {corporateCount}
        </text>
        <text x="184" y="61" textAnchor="middle" fill="#A1A1AA" fontSize="5.8" letterSpacing="0.9">
          CORP DEEDS
        </text>
        <circle cx="184" cy="106" r="24" fill="rgba(16,17,20,0.88)" stroke="rgba(212,175,55,0.32)" strokeWidth="1" />
        <text x="184" y="104" textAnchor="middle" fill="#E8C875" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {corporatePhysicalCount}
        </text>
        <text x="184" y="115" textAnchor="middle" fill="#A1A1AA" fontSize="5.8" letterSpacing="0.9">
          PHYSICAL
        </text>
        <polygon points="130,71 136,78 130,85 124,78" fill="#101114" stroke="#D4AF37" strokeWidth="1" />
      </svg>
      <div className="mt-1 text-center">
        <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
          Separated Custody Meridian
        </div>
        <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[#A1A1AA]">
          Personal holdings and Corporate deeds settle through isolated ledgers — never summed into net worth or treated as cash.
        </p>
      </div>
    </div>
  );
}

function QuietRegisterNote({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="border-t border-[var(--border-subtle)] py-6">
      <div className="flex items-start gap-3">
        <span className="mt-1 h-1.5 w-1.5 shrink-0 rotate-45 bg-[#D4AF37]/60" aria-hidden="true" />
        <div>
          <p
            className="text-sm font-medium tracking-wide text-[#E8C875]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {title}
          </p>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)]">{detail}</p>
        </div>
      </div>
    </div>
  );
}

function ProvenanceLedgerDrawer({
  snapshot,
  open,
  onToggle,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  open: boolean;
  onToggle: () => void;
}) {
  const reconciliation = useMemo(() => getAssetEmpireReconciliationReport(snapshot), [snapshot]);
  const kpis = useMemo(() => getAssetEmpireKpiReadiness(snapshot), [snapshot]);
  const liveSubsystems = useMemo(() => getAssetEmpireLiveSubsystems(snapshot), [snapshot]);

  return (
    <section className="border-t border-[var(--border-gold)]/35 pt-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="group flex w-full items-center justify-between gap-4 py-2 text-left transition-colors"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Shield className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
          <div className="min-w-0">
            <span
              className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ledger Provenance & Integrity Dossier
            </span>
            <span className="ml-0 block text-[11px] text-[var(--text-muted)] sm:ml-3 sm:inline">
              Audit exact source boundaries, valuation gates, and subsystem readiness
            </span>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#D4AF37] transition-transform duration-300 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="mt-4 space-y-6 border-l border-[#D4AF37]/30 pl-4 sm:pl-6">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
              Reconciliation Boundary · <span className="font-mono text-[#E8C875]">{reconciliation.reasonCode}</span>
            </div>
            <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {reconciliation.notes.map((note) => (
                <li key={note} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#D4AF37]/60" aria-hidden="true" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="mb-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
              {reconciliation.reconciled
                ? 'Verified Portfolio Telemetry'
                : 'Consolidated Metrics Awaiting Reconciliation'}
            </div>
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {kpis.map((kpi) => (
                <div key={kpi.id} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[200px_1fr_auto] sm:items-baseline sm:gap-4">
                  <div className="text-xs font-medium text-[var(--text-primary)]">{kpi.label}</div>
                  <div className="text-[11px] leading-relaxed text-[var(--text-muted)]">{kpi.reason}</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#E8C875]">
                    {kpi.valueLabel}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2.5 text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
              Nine Sovereign Subsystems
            </div>
            <div className="grid grid-cols-1 gap-x-8 divide-y divide-[var(--border-subtle)] md:grid-cols-2">
              {liveSubsystems.map((subsystem) => (
                <div key={subsystem.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)]">{subsystem.label}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{subsystem.description}</p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] uppercase tracking-wider ${
                      subsystem.status === 'LIVE' ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    {subsystem.status === 'LIVE'
                      ? 'Live'
                      : subsystem.status === 'READ_ONLY_PARTIAL'
                        ? 'Active (View)'
                        : subsystem.status === 'CONTRACT_ONLY'
                          ? 'Specified'
                          : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function DeedRegistryTable({
  deeds,
  state,
  actions,
  onSelectPage,
  emptyTitle,
  emptyDetail,
}: {
  deeds: readonly AssetEmpireDeed[];
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
  onSelectPage?: (page: AssetEmpirePageId) => void;
  emptyTitle: string;
  emptyDetail: string;
}) {
  if (deeds.length === 0) {
    return <QuietRegisterNote title={emptyTitle} detail={emptyDetail} />;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
            <th className="py-2.5 pr-4 font-medium">Deed & Title Interest</th>
            <th className="px-3 py-2.5 font-medium">Status & Condition</th>
            <th className="px-3 py-2.5 text-right font-medium">Historical Cost</th>
            <th className="px-3 py-2.5 text-right font-medium">Book Value</th>
            <th className="px-3 py-2.5 text-right font-medium">Appraised Value</th>
            <th className="py-2.5 pl-3 text-right font-medium">Stewardship</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {deeds.map((deed) => {
            const share =
              deed.ownershipTitle.interestPercent !== null
                ? `${deed.ownershipTitle.interestPercent}%`
                : 'Non-equity';
            return (
              <tr key={deed.globalAssetId} className="transition-colors hover:bg-white/[0.02]">
                <td className="py-3.5 pr-4">
                  <div className="font-medium text-[#E8C875]">{deed.title}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {deed.globalAssetId} · {formatStatusLabel(deed.ownershipTitle.interestKind)} ({share})
                  </div>
                  {deed.encumbranceUsd > 0 && (
                    <div className="mt-0.5 font-mono text-[10px] text-[#E8C875]/80">
                      Encumbrance: {formatInventoryAmount(deed.encumbranceUsd, state)}
                    </div>
                  )}
                </td>
                <td className="px-3 py-3.5">
                  <div className="text-[var(--text-secondary)]">{formatStatusLabel(deed.lifecycleStatus)}</div>
                  <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#E8C875]">
                    Condition {deed.conditionPct}%
                  </div>
                </td>
                <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                  {formatInventoryAmount(deed.acquisitionCostUsd, state)}
                </td>
                <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                  {formatInventoryAmount(deed.bookValueUsd, state)}
                </td>
                <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#E8C875]">
                  {deed.appraisedMarketValueUsd === null
                    ? 'Unassessed'
                    : formatInventoryAmount(deed.appraisedMarketValueUsd, state)}
                </td>
                <td className="py-3.5 pl-3 text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    {actions && (
                      <>
                        <button
                          type="button"
                          aria-label={`Appraise ${deed.title}`}
                          onClick={() => actions.onAppraise(deed.globalAssetId)}
                          className="border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--text-secondary)] transition-colors hover:border-[#D4AF37]/60 hover:text-[#E8C875]"
                        >
                          Appraise
                        </button>
                        {deed.conditionPct < 100 && (
                          <button
                            type="button"
                            aria-label={`Maintain ${deed.title}`}
                            onClick={() => actions.onMaintain(deed.globalAssetId)}
                            className="border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-[#E8C875] transition-colors hover:bg-[#D4AF37]/20"
                          >
                            Maintain
                          </button>
                        )}
                      </>
                    )}
                    {onSelectPage && (
                      <button
                        type="button"
                        aria-label={`Manage ${deed.title}`}
                        onClick={() => onSelectPage('asset-management')}
                        className="border border-[#D4AF37]/40 px-2.5 py-1 text-[10px] uppercase tracking-wider text-[#E8C875] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/12"
                      >
                        Stewardship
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
  );
}

function CorporateLedgerList({
  rows,
  state,
  actions,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['corporateAssets'];
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
}) {
  if (rows.length === 0) {
    return (
      <QuietRegisterNote
        title="No unlinked corporate capital entries recorded"
        detail="Recorded corporate holdings appear here with entity attribution, journal verification, historical cost, and carrying book value."
      />
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[740px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
            <th className="py-2.5 pr-4 font-medium">Asset & Class</th>
            <th className="px-3 py-2.5 font-medium">Legal Entity</th>
            <th className="px-3 py-2.5 font-medium">Ledger Proof</th>
            <th className="px-3 py-2.5 font-medium">Lifecycle</th>
            <th className="px-3 py-2.5 text-right font-medium">Historical Cost</th>
            <th className="px-3 py-2.5 text-right font-medium">Book Value</th>
            <th className="py-2.5 pl-3 text-right font-medium">Deed Link</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(({ asset, ownerLabel, hasLinkedJournal, reconciledDeedId }) => (
            <tr key={asset.id} className="transition-colors hover:bg-white/[0.02]">
              <td className="py-3.5 pr-4">
                <div className="font-medium text-[var(--text-primary)]">{asset.assetClass}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{asset.id}</div>
              </td>
              <td className="px-3 py-3.5 text-[var(--text-secondary)]">{ownerLabel}</td>
              <td className="px-3 py-3.5">
                <span className={`font-mono text-[10px] uppercase tracking-wider ${hasLinkedJournal ? 'text-[#E8C875]' : 'text-[var(--text-muted)]'}`}>
                  {hasLinkedJournal ? 'Journal Linked' : 'Unlinked'}
                </span>
              </td>
              <td className="px-3 py-3.5 text-[var(--text-secondary)]">{formatStatusLabel(asset.status)}</td>
              <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                {formatCorporateAmount(asset.capitalizedCost, asset.currency, state)}
              </td>
              <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#E8C875]">
                {formatCorporateAmount(getCorporateAssetBookValue(asset), asset.currency, state)}
              </td>
              <td className="py-3.5 pl-3 text-right">
                {reconciledDeedId ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#E8C875]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Reconciled
                  </span>
                ) : actions && asset.status !== 'DISPOSED' ? (
                  <button
                    type="button"
                    aria-label={`Reconcile corporate asset ${asset.id}`}
                    onClick={() =>
                      actions.onReconcileLegacy({
                        source: 'CORPORATE_CAPITAL_REGISTER',
                        sourceAssetId: asset.id,
                      })
                    }
                    className="inline-flex items-center gap-1 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#E8C875] transition-colors hover:bg-[#D4AF37]/20"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Reconcile Deed
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Unlinked</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PhysicalLedgerList({
  rows,
  state,
  actions,
  allowReconcile = false,
  emptyTitle,
  emptyDetail,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['inventoryAssets'];
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
  allowReconcile?: boolean;
  emptyTitle: string;
  emptyDetail: string;
}) {
  if (rows.length === 0) {
    return <QuietRegisterNote title={emptyTitle} detail={emptyDetail} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
            <th className="py-2.5 pr-4 font-medium">Item & Serial</th>
            <th className="px-3 py-2.5 font-medium">Custody</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 text-right font-medium">Acquisition Cost</th>
            <th className="px-3 py-2.5 text-right font-medium">Carrying Value</th>
            <th className="py-2.5 pl-3 text-right font-medium">Deed Link</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(({ asset, ownerLabel, reconciledDeedId }) => (
            <tr key={asset.assetId} className="transition-colors hover:bg-white/[0.02]">
              <td className="py-3.5 pr-4">
                <div className="font-medium text-[var(--text-primary)]">{asset.itemId}</div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  {asset.assetId} · {asset.serialNumber}
                </div>
              </td>
              <td className="px-3 py-3.5 text-[var(--text-secondary)]">{ownerLabel}</td>
              <td className="px-3 py-3.5 text-[var(--text-secondary)]">{formatStatusLabel(asset.operationalStatus)}</td>
              <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                {formatInventoryAmount(asset.acquisitionCostUsd, state)}
              </td>
              <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#E8C875]">
                {formatInventoryAmount(asset.netBookValueUsd, state)}
              </td>
              <td className="py-3.5 pl-3 text-right">
                {reconciledDeedId ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#E8C875]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Reconciled
                  </span>
                ) : allowReconcile && actions && asset.operationalStatus !== 'DECOMMISSIONED' ? (
                  <button
                    type="button"
                    aria-label={`Reconcile physical asset ${asset.itemId} ${asset.assetId}`}
                    onClick={() =>
                      actions.onReconcileLegacy({
                        source: 'UNIVERSAL_INVENTORY_FIXED_ASSETS',
                        sourceAssetId: asset.assetId,
                      })
                    }
                    className="inline-flex items-center gap-1 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-[#E8C875] transition-colors hover:bg-[#D4AF37]/20"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Reconcile Deed
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Isolated</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VaultWingNavigation({
  activePage,
  onSelectPage,
}: {
  activePage: AssetEmpirePageId;
  onSelectPage: (page: AssetEmpirePageId) => void;
}) {
  return (
    <nav
      aria-label="ASSET EMPIRE navigation"
      className="border-b border-[var(--border-subtle)] bg-[#000000]/80 px-1 backdrop-blur-sm"
    >
      <div className="hidden xl:flex flex-wrap items-stretch justify-between gap-x-3 gap-y-0">
        {ASSET_EMPIRE_NAV_GROUPS.map((group) => (
          <div key={group.id} className="flex items-stretch">
            <span className="flex items-center pr-2 text-[9px] font-medium uppercase tracking-[0.18em] text-[var(--text-muted)]">
              {group.label}
            </span>
            {group.pageIds.map((id) => {
              const art = ASSET_WING_ART[id];
              const isActive = id === activePage;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectPage(id)}
                  className={`relative px-2 py-3 text-[11px] font-medium tracking-[0.02em] whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-[#E8C875]'
                      : 'text-[var(--text-secondary)] hover:text-[#E8C875]'
                  }`}
                >
                  {art.shortTitle}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-1.5 bottom-0 h-[2px] bg-[#D4AF37]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex items-stretch gap-1 overflow-x-auto xl:hidden">
        {ASSET_EMPIRE_PAGES.map((page) => {
          const art = ASSET_WING_ART[page.id];
          const isActive = page.id === activePage;
          return (
            <button
              key={page.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectPage(page.id)}
              title={page.description}
              className={`relative shrink-0 px-3 py-3 text-[11px] font-medium tracking-[0.04em] whitespace-nowrap transition-colors ${
                isActive
                  ? 'text-[#E8C875]'
                  : 'text-[var(--text-secondary)] hover:text-[#E8C875]'
              }`}
            >
              {art.shortTitle}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-[2px] bg-[#D4AF37]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function AssetClassGalleryPlate({
  pageId,
  corporateCount,
  personalCount,
  corpPhysicalCount,
  onOpen,
}: {
  pageId: AssetEmpirePageId;
  corporateCount: number;
  personalCount: number;
  corpPhysicalCount: number;
  onOpen: () => void;
}) {
  const art = ASSET_WING_ART[pageId];
  const [failed, setFailed] = useState(false);
  const totalRecordedRows = corporateCount + personalCount + corpPhysicalCount;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[#09090B] p-5 text-left transition-all duration-300 hover:border-[#D4AF37]/65 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
    >
      {!failed ? (
        <img
          src={art.imageSrc}
          alt={art.imageAlt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover opacity-48 transition-all duration-700 group-hover:scale-[1.03] group-hover:opacity-62"
          style={{ objectPosition: art.objectPosition }}
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#000000] via-[#09090B]/70 to-[#09090B]/40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#D4AF37]/50 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] tracking-[0.2em] text-[#D4AF37]">
          {art.folioCode}
        </span>
        <ArrowUpRight
          className="h-4 w-4 text-[#D4AF37]/65 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#E8C875]"
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10 mt-10">
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#A1A1AA]">
          {art.eyebrow}
        </div>
        <h3
          className="mt-1 text-lg font-semibold tracking-[0.04em] text-[#E8C875] transition-colors group-hover:text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {art.headline}
        </h3>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 font-mono text-[10px] tabular-nums text-[#A1A1AA]">
          {totalRecordedRows === 0 ? (
            <span className="text-[#A1A1AA]">No holdings recorded</span>
          ) : (
            <>
              <span>Corp {corporateCount}</span>
              <span className="text-[#D4AF37]/50">·</span>
              <span>Personal {personalCount}</span>
              <span className="text-[#D4AF37]/50">·</span>
              <span>Facility {corpPhysicalCount}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}

function VaultAtriumOverview({
  snapshot,
  onSelectPage,
  onInspectProvenance,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  onSelectPage: (page: AssetEmpirePageId) => void;
  onInspectProvenance: () => void;
}) {
  const reconciliation = useMemo(() => getAssetEmpireReconciliationReport(snapshot), [snapshot]);
  const kpis = useMemo(() => getAssetEmpireKpiReadiness(snapshot), [snapshot]);
  const reconciledDeedCount = reconciliation.reconciledDeedCount ?? 0;
  const unlinkedLegacyCount = reconciliation.unlinkedLegacyCount ?? 0;
  const hasAnyRecord =
    reconciledDeedCount > 0 ||
    reconciliation.corporateRegisterCount > 0 ||
    reconciliation.inventoryPersonalCount > 0 ||
    reconciliation.inventoryCorporateCount > 0 ||
    reconciliation.inventoryOtherCount > 0;

  return (
    <div className="space-y-10">
      <section className="grid grid-cols-1 items-center gap-8 border-b border-[var(--border-subtle)] pb-10 lg:grid-cols-[1.35fr_0.9fr]">
        <div className="space-y-5">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Current Estate Posture
            </div>
            <h2
              className="mt-2 text-2xl font-semibold tracking-[0.03em] text-[#E8C875] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {reconciledDeedCount > 0
                ? `${reconciledDeedCount} verified deed${reconciledDeedCount === 1 ? '' : 's'} active under isolated custody.`
                : hasAnyRecord
                  ? 'Active records preserved across isolated registers awaiting title link.'
                  : 'Your private asset vault awaits its first deed.'}
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
              {reconciledDeedCount > 0
                ? 'Verified Asset Empire deeds carry deduplicated global identifiers, formal market appraisals, and strict separation between Personal Custody and Corporate Entity balance sheets.'
                : hasAnyRecord
                  ? 'Unlinked register entries can be reconciled inside My Assets without double counting, or you may acquire primary titled deeds directly inside the Marketplace Salon.'
                  : 'No holdings have been fabricated or assumed. Acquire legitimate titled property, vehicles, machinery, energy systems, or intellectual property in the Marketplace Salon.'}
            </p>
          </div>

          <dl className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {reconciledDeedCount > 0 ? (
              kpis.map((kpi) => (
                <div key={kpi.id} className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <dt className="text-xs font-medium text-[var(--text-primary)]">{kpi.label}</dt>
                    <dd className="text-[11px] text-[var(--text-muted)]">{kpi.reason}</dd>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-[#E8C875] sm:text-base">
                    {kpi.valueLabel}
                  </span>
                </div>
              ))
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <dt className="text-xs font-medium text-[var(--text-primary)]">Corporate Capital Register</dt>
                    <dd className="text-[11px] text-[var(--text-muted)]">
                      {reconciliation.corporateLinkedJournalCount} journal-linked · {reconciliation.corporateUnlinkedCount} unlinked
                    </dd>
                  </div>
                  <span className="font-mono text-xl font-semibold tabular-nums text-[#E8C875]">
                    {reconciliation.corporateRegisterCount}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <dt className="text-xs font-medium text-[var(--text-primary)]">Personal & Household Custody</dt>
                    <dd className="text-[11px] text-[var(--text-muted)]">Strictly isolated from corporate legal entities</dd>
                  </div>
                  <span className="font-mono text-xl font-semibold tabular-nums text-[#E8C875]">
                    {reconciliation.inventoryPersonalCount}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <dt className="text-xs font-medium text-[var(--text-primary)]">Corporate Physical Facilities</dt>
                    <dd className="text-[11px] text-[var(--text-muted)]">Operating equipment & fixed physical holdings</dd>
                  </div>
                  <span className="font-mono text-xl font-semibold tabular-nums text-[#E8C875]">
                    {reconciliation.inventoryCorporateCount}
                  </span>
                </div>
              </>
            )}
          </dl>

          {unlinkedLegacyCount > 0 && (
            <div className="border-l-2 border-[#D4AF37] bg-[#101114] px-4 py-3 text-xs text-[#E8C875]">
              <span className="font-mono text-[#E8C875]">{unlinkedLegacyCount}</span> unlinked legacy
              register asset(s) detected. Open <strong className="text-[#E8C875]">My Assets</strong> to reconcile them into verified deeds without duplicating cost.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onSelectPage('marketplace')}
              className="inline-flex min-h-10 items-center gap-2 border border-[#D4AF37]/70 bg-[#D4AF37]/14 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-[#E8C875] transition-colors hover:bg-[#D4AF37]/24"
            >
              Open Acquisition Salon
              <ArrowUpRight className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onSelectPage('my-assets')}
              className="inline-flex min-h-10 items-center gap-2 border border-[var(--border-subtle)] bg-[#101114] px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-[var(--text-primary)] transition-colors hover:border-[#D4AF37]/50 hover:text-[#E8C875]"
            >
              Open Deed Archive
            </button>
            <button
              type="button"
              onClick={onInspectProvenance}
              className="inline-flex min-h-10 items-center gap-2 border-b border-transparent py-2 text-xs font-medium tracking-[0.06em] text-[var(--text-secondary)] transition-colors hover:border-[#D4AF37] hover:text-[#E8C875]"
            >
              Inspect Ledger Boundaries
            </button>
          </div>
        </div>

        <DualCustodyEmblem
          corporateCount={snapshot.corporateDeeds.length || reconciliation.corporateRegisterCount}
          personalCount={snapshot.personalDeeds.length || reconciliation.inventoryPersonalCount}
          corporatePhysicalCount={reconciliation.inventoryCorporateCount}
        />
      </section>

      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Six Sovereign Asset Classes
            </div>
            <h2
              className="mt-1 text-xl font-semibold tracking-[0.04em] text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Explore the Wings
            </h2>
          </div>
          <p className="max-w-md text-[11px] leading-relaxed text-[var(--text-muted)]">
            Counts combine verified deeds with unlinked legacy holdings using zero double-counting.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ASSET_CLASS_PAGES.map((pageId) => {
            const wing = pageId as AssetClassWingId;
            const terms = ASSET_EMPIRE_CATEGORY_TERMS[pageId] ?? [];
            const reconciledCorp = filterDeedsByWing(snapshot.corporateDeeds, wing).length;
            const reconciledPers = filterDeedsByWing(snapshot.personalDeeds, wing).length;
            const unlinkedCorp = filterAssetRegisterRows(
              snapshot.corporateAssets.filter((r) => !r.reconciledDeedId),
              terms
            ).length;
            const unlinkedPers = filterAssetRegisterRows(
              snapshot.personalInventoryAssets.filter((r) => !r.reconciledDeedId),
              terms
            ).length;
            const unlinkedCorpInv = filterAssetRegisterRows(
              snapshot.corporateInventoryAssets.filter((r) => !r.reconciledDeedId),
              terms
            ).length;
            return (
              <AssetClassGalleryPlate
                key={pageId}
                pageId={pageId}
                corporateCount={reconciledCorp + unlinkedCorp}
                personalCount={reconciledPers + unlinkedPers}
                corpPhysicalCount={unlinkedCorpInv}
                onOpen={() => onSelectPage(pageId)}
              />
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-8 md:grid-cols-3">
        {[
          {
            page: 'marketplace' as const,
            icon: FileCheck2,
            kicker: 'Private Salon',
            title: 'Acquisitions & Listings',
            copy: 'Acquire institutional primary deeds or secondary listings via Personal Custody or Corporate treasury.',
          },
          {
            page: 'valuation-analytics' as const,
            icon: Scale,
            kicker: 'Monograph',
            title: 'Four Planes of Valuation',
            copy: 'Run formal appraisals separating historical cost, replacement cost, carrying value, and market appraisal.',
          },
          {
            page: 'asset-management' as const,
            icon: SlidersHorizontal,
            kicker: 'Stewardship',
            title: 'Lifecycle & Contracts',
            copy: 'Restore condition, activate lease or royalty contracts, list deeds, or execute balanced liquidation.',
          },
        ].map((portal) => (
          <button
            key={portal.page}
            type="button"
            onClick={() => onSelectPage(portal.page)}
            className="group flex flex-col items-start border-l border-[#D4AF37]/30 pl-4 text-left transition-colors hover:border-[#D4AF37]"
          >
            <div className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
              <portal.icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{portal.kicker}</span>
            </div>
            <h3
              className="mt-2 text-base font-semibold tracking-wide text-[#E8C875] group-hover:text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {portal.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">{portal.copy}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#E8C875]">
              Enter
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </span>
          </button>
        ))}
      </section>
    </div>
  );
}

function MarketplaceSalonPage({
  snapshot,
  state,
  actions,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
}) {
  const hasCompany = hasPlayerCompanyOwnership(state);
  const compliance = useMemo(() => checkParentEntityCompliance(state), [state]);
  const personalBankCode = resolvePrimaryReceivingAccountCode(state.banking);
  const personalBalance = personalBankCode
    ? getPersonalAccountAvailableBalance(state.personalFinance, personalBankCode)
    : ZERO;

  const [fundingScope, setFundingScope] = useState<'PERSONAL' | 'CORPORATE_ENTITY'>(() =>
    hasCompany ? 'CORPORATE_ENTITY' : 'PERSONAL'
  );
  const [ownershipPct, setOwnershipPct] = useState<number>(100);
  const [wingFilter, setWingFilter] = useState<'ALL' | AssetClassWingId>('ALL');

  const filteredCatalog = useMemo(
    () =>
      wingFilter === 'ALL'
        ? ASSET_EMPIRE_CATALOG
        : ASSET_EMPIRE_CATALOG.filter((item) => item.wing === wingFilter),
    [wingFilter]
  );

  const scopeReadyMessage =
    fundingScope === 'PERSONAL'
      ? personalBankCode
        ? `Personal Bank (${personalBankCode}) available: ${formatMoney(personalBalance, state.settings, 0)}`
        : 'Personal acquisition blocked until a personal deposit account is opened in Banking.'
      : !hasCompany
        ? 'Corporate acquisitions require owning an active business entity. Switch to Personal Custody to acquire privately.'
        : !compliance.ok
          ? compliance.message
          : `Corporate Treasury (${compliance.entity?.legalName ?? 'Parent Entity'}) cash: ${formatMoney(state.cash, state.settings, 0)}`;

  const deedMap = useMemo(
    () => new Map(snapshot.reconciledDeeds.map((d) => [d.globalAssetId, d])),
    [snapshot.reconciledDeeds]
  );

  return (
    <div className="space-y-9">
      {/* Custody Authority & Share Controls */}
      <section className="grid grid-cols-1 gap-6 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-4">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Private Acquisition Salon
            </div>
            <h2
              className="mt-1.5 text-2xl font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Ledger-Settled Primary & Secondary Offerings
            </h2>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
              Every deed purchase posts directly against verified Personal Bank funds or Corporate Treasury cash under whole-USD conservation. No unbacked credit is invented.
            </p>
          </div>

          {/* Buyer Custody Selector */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF37]">
              Funding Custody Account
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={fundingScope === 'PERSONAL'}
                onClick={() => setFundingScope('PERSONAL')}
                className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium tracking-wide transition-colors ${
                  fundingScope === 'PERSONAL'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/16 text-[#E8C875]'
                    : 'border-[var(--border-subtle)] bg-[#101114] text-[var(--text-secondary)] hover:border-[#D4AF37]/40'
                }`}
              >
                <UserRound className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
                Personal Custody
              </button>
              <button
                type="button"
                aria-pressed={fundingScope === 'CORPORATE_ENTITY'}
                onClick={() => setFundingScope('CORPORATE_ENTITY')}
                className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-medium tracking-wide transition-colors ${
                  fundingScope === 'CORPORATE_ENTITY'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/16 text-[#E8C875]'
                    : 'border-[var(--border-subtle)] bg-[#101114] text-[var(--text-secondary)] hover:border-[#D4AF37]/40'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
                Corporate Entity
              </button>
            </div>
            <p className="font-mono text-[11px] text-[#E8C875]/90">{scopeReadyMessage}</p>
          </div>
        </div>

        {/* Share % & Verification Checklist */}
        <div className="space-y-4 border-l border-[var(--border-subtle)] pl-0 lg:pl-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF37]">
                Title Share Basis
              </span>
              <select
                value={ownershipPct}
                onChange={(e) => setOwnershipPct(Number(e.target.value))}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-3 py-2 text-xs text-[#E8C875] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value={100}>100% Full Ownership</option>
                <option value={75}>75% Majority Co-Ownership</option>
                <option value={50}>50% Joint Syndicate</option>
                <option value={25}>25% Fractional Participation</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-[#D4AF37]">
                Asset Class Filter
              </span>
              <select
                value={wingFilter}
                onChange={(e) => setWingFilter(e.target.value as 'ALL' | AssetClassWingId)}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-3 py-2 text-xs text-[#E8C875] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="ALL">All Six Sovereign Wings</option>
                {ASSET_CLASS_PAGES.map((wingId) => (
                  <option key={wingId} value={wingId}>
                    {ASSET_WING_ART[wingId].headline}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <ol className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {MARKETPLACE_VERIFICATION_REQUIREMENTS.map((req) => (
              <li key={req.step} className="flex gap-3 py-2">
                <span className="font-mono text-[11px] text-[#D4AF37]">{req.step}</span>
                <div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">{req.label}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Secondary Market Listings */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-4 border-b border-[#D4AF37]/30 pb-2">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Secondary Custody Desk
            </div>
            <h3
              className="mt-0.5 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Active Secondary Listings ({snapshot.activeListings.length})
            </h3>
          </div>
        </div>

        {snapshot.activeListings.length === 0 ? (
          <QuietRegisterNote
            title="No secondary deeds currently offered"
            detail="Active player or corporate deeds placed on offer inside Asset Management appear here for inter-custody transfer at verified market pricing."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)]">
            {snapshot.activeListings.map((listing) => {
              const deed = deedMap.get(listing.assetId);
              const askUsd = Math.round(Number(listing.askingAmount) || 0);
              const isSameOwner = deed && deed.ownerScope === fundingScope;
              return (
                <div
                  key={listing.listingId}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="text-sm font-medium text-[#E8C875]">
                      {deed?.title ?? listing.assetId}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      Listing {listing.listingId} · Seller {listing.sellerId} · Proof {listing.evidenceReference}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#E8C875]">
                      {formatInventoryAmount(askUsd, state)}
                    </span>
                    {actions && (
                      <>
                        {isSameOwner ? (
                          <button
                            type="button"
                            aria-label={`Withdraw listing ${listing.listingId}`}
                            onClick={() => actions.onCancelListing(listing.listingId)}
                            className="border border-[var(--border-subtle)] bg-[#101114] px-3 py-1.5 text-[11px] uppercase tracking-wider text-[var(--text-secondary)] hover:border-[#D4AF37]/60 hover:text-[#E8C875]"
                          >
                            Withdraw Listing
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Acquire secondary listing ${deed?.title ?? listing.listingId}`}
                            onClick={() =>
                              actions.onAcquire({
                                listingId: listing.listingId,
                                fundingScope,
                              })
                            }
                            className="border border-[#D4AF37]/70 bg-[#D4AF37]/16 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/26"
                          >
                            Acquire Deed
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Primary Institutional Registry Catalog */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#D4AF37]/30 pb-2">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Institutional Registry Catalog
            </div>
            <h3
              className="mt-0.5 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Twenty Verified Asset Offerings ({filteredCatalog.length})
            </h3>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Showing {ownershipPct}% title share pricing
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredCatalog.map((item) => {
            const art = ASSET_WING_ART[item.wing];
            const scaledPrice = Math.max(1, Math.round((item.acquisitionPriceUsd * ownershipPct) / 100));
            const scaledYield = Math.max(25, Math.round((item.monthlyContractRateUsd * ownershipPct) / 100));
            const scopeAllowed = item.allowedScopes.includes(fundingScope);

            return (
              <article
                key={item.catalogId}
                className="flex flex-col justify-between rounded-[6px] border border-[var(--border-subtle)] bg-[#101114] p-5 transition-colors hover:border-[#D4AF37]/45"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]">
                    <span className="font-mono">{art.folioCode} · {art.shortTitle}</span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {item.allowedScopes.includes('PERSONAL') ? 'Personal & Corporate' : 'Corporate Only'}
                    </span>
                  </div>
                  <h4
                    className="mt-2 text-base font-semibold tracking-wide text-[#E8C875]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{item.subtitle}</p>
                </div>

                <div className="mt-4 space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <dl className="grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <dt className="text-[var(--text-muted)]">Acquisition ({ownershipPct}%)</dt>
                      <dd className="mt-0.5 font-mono font-semibold tabular-nums text-[#E8C875]">
                        {formatInventoryAmount(scaledPrice, state)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Est. {formatStatusLabel(item.defaultContractKind)}</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[#E8C875]">
                        {formatInventoryAmount(scaledYield, state)}/mo
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Useful Life</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                        {item.usefulLifeDays ? `${item.usefulLifeDays.toLocaleString()}d` : 'Perpetual'}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[10px] text-[var(--text-muted)]">{item.locationLabel}</span>
                    {actions && (
                      <button
                        type="button"
                        aria-label={`Acquire ${item.title}`}
                        onClick={() =>
                          actions.onAcquire({
                            catalogId: item.catalogId,
                            fundingScope,
                            interestKind: ownershipPct === 100 ? 'FULL_OWNERSHIP' : 'FRACTIONAL_OWNERSHIP',
                            ownershipPercent: ownershipPct,
                          })
                        }
                        className={`inline-flex min-h-9 items-center gap-1.5 border px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] transition-colors ${
                          scopeAllowed
                            ? 'border-[#D4AF37]/70 bg-[#D4AF37]/16 text-[#E8C875] hover:bg-[#D4AF37]/26'
                            : 'border-[var(--border-subtle)] bg-[#101114] text-[var(--text-muted)] hover:border-[#D4AF37]/40'
                        }`}
                      >
                        <Landmark className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
                        {scopeAllowed ? 'Acquire Deed' : 'Corporate Only'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function MyAssetsArchivePage({
  snapshot,
  state,
  actions,
  onSelectPage,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
  onSelectPage: (page: AssetEmpirePageId) => void;
}) {
  const activeDeeds = snapshot.reconciledDeeds;
  const [selectedTitleAssetId, setSelectedTitleAssetId] = useState<string>(
    () => activeDeeds[0]?.globalAssetId ?? ''
  );
  const [interestKind, setInterestKind] = useState<AssetOwnershipInterestKind>('FULL_OWNERSHIP');
  const [interestPct, setInterestPct] = useState<number>(100);
  const [encumbranceUsd, setEncumbranceUsd] = useState<number>(0);

  const effectiveAssetId =
    selectedTitleAssetId && activeDeeds.some((d) => d.globalAssetId === selectedTitleAssetId)
      ? selectedTitleAssetId
      : activeDeeds[0]?.globalAssetId ?? '';

  return (
    <div className="space-y-9">
      {/* Compact Title Interest Grammar + Interactive Title Recording */}
      <section className="border-b border-[var(--border-subtle)] pb-6">
        <div className="mb-3 flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Recognized Title Interests & Legal Encumbrances
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Entity equity never substitutes for specific asset title
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {TITLE_INTEREST_KINDS.map((item) => (
            <div key={item.title} className="border-l border-[#D4AF37]/30 pl-3">
              <div className="text-xs font-medium text-[#E8C875]">{item.title}</div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">{item.summary}</p>
            </div>
          ))}
        </div>

        {actions && effectiveAssetId ? (
          <div className="mt-5 grid grid-cols-1 items-end gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_0.7fr_0.9fr_auto]">
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Target Deed</span>
              <select
                value={effectiveAssetId}
                onChange={(e) => setSelectedTitleAssetId(e.target.value)}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 text-xs text-[#E8C875]"
              >
                {activeDeeds.map((d) => (
                  <option key={d.globalAssetId} value={d.globalAssetId}>
                    {d.title} ({d.ownerScope === 'PERSONAL' ? 'Personal' : 'Corp'})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Interest Classification</span>
              <select
                value={interestKind}
                onChange={(e) => setInterestKind(e.target.value as AssetOwnershipInterestKind)}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 text-xs text-[#E8C875]"
              >
                <option value="FULL_OWNERSHIP">Full Ownership</option>
                <option value="FRACTIONAL_OWNERSHIP">Fractional Share</option>
                <option value="BENEFICIAL_OWNERSHIP">Beneficial Interest</option>
                <option value="LEASE">Leasehold Interest</option>
                <option value="ENCUMBRANCE">Encumbrance Lien</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Share %</span>
              <input
                type="number"
                min={10}
                max={100}
                disabled={interestKind === 'LEASE' || interestKind === 'ENCUMBRANCE'}
                value={interestPct}
                onChange={(e) => setInterestPct(Math.max(10, Math.min(100, Number(e.target.value) || 100)))}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 font-mono text-xs text-[#E8C875] disabled:opacity-45"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Encumbrance (USD)</span>
              <input
                type="number"
                min={0}
                step={1000}
                value={encumbranceUsd}
                onChange={(e) => setEncumbranceUsd(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 font-mono text-xs text-[#E8C875]"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                actions.onRegisterTitle({
                  assetId: effectiveAssetId,
                  interestKind,
                  interestPercent:
                    interestKind === 'LEASE' || interestKind === 'ENCUMBRANCE' ? null : interestPct,
                  encumbranceUsd,
                })
              }
              className="min-h-9 border border-[#D4AF37]/70 bg-[#D4AF37]/16 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/26"
            >
              Record Title Interest
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <span className="text-xs text-[var(--text-muted)]">
              Acquire an asset or reconcile an existing legacy holding below to register title interests.
            </span>
            <button
              type="button"
              onClick={() => onSelectPage('marketplace')}
              className="border border-[#D4AF37]/60 bg-[#D4AF37]/14 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/22"
            >
              Acquire First Deed
            </button>
          </div>
        )}
      </section>

      {/* Verified Personal Deeds */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Verified Title Wing · Personal Custody
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Personal Verified Deeds
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.personalDeeds.length}
          </span>
        </div>
        <DeedRegistryTable
          deeds={snapshot.personalDeeds}
          state={state}
          actions={actions}
          onSelectPage={onSelectPage}
          emptyTitle="No verified personal deeds recorded"
          emptyDetail="Acquire real estate, vehicles, bullion, or collectibles under Personal Custody inside the Marketplace Salon."
        />
      </section>

      {/* Verified Corporate Deeds */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Verified Title Wing · Corporate Legal Entities
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corporate Verified Deeds
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.corporateDeeds.length}
          </span>
        </div>
        <DeedRegistryTable
          deeds={snapshot.corporateDeeds}
          state={state}
          actions={actions}
          onSelectPage={onSelectPage}
          emptyTitle="No verified corporate deeds recorded"
          emptyDetail="Corporate capital acquisitions and reconciled industrial/property deeds appear here with entity attribution."
        />
      </section>

      {/* Legacy Register Reconciliation Sections */}
      <section className="space-y-2 border-t border-[var(--border-subtle)] pt-6">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Originating Register · Personal Fixed Assets
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Personal Physical Fixed Assets
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.personalInventoryAssets.length}
          </span>
        </div>
        <PhysicalLedgerList
          rows={snapshot.personalInventoryAssets}
          state={state}
          actions={actions}
          allowReconcile
          emptyTitle="No personal fixed assets registered"
          emptyDetail="Personal inventory fixed assets appear here and can be reconciled into verified Asset Empire deeds without double counting."
        />
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Originating Register · Corporate Capital
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corporate Capital Assets
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.corporateAssets.length}
          </span>
        </div>
        <CorporateLedgerList rows={snapshot.corporateAssets} state={state} actions={actions} />
      </section>

      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Originating Register · Corporate Physical
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corporate Facility Equipment
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.corporateInventoryAssets.length}
          </span>
        </div>
        <PhysicalLedgerList
          rows={snapshot.corporateInventoryAssets}
          state={state}
          actions={actions}
          allowReconcile
          emptyTitle="No corporate facility equipment recorded"
          emptyDetail="Physical machinery and operating fixtures stay distinct from consumable stock lots."
        />
      </section>

      {snapshot.otherInventoryAssets.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
                External Custody
              </div>
              <h2
                className="mt-1 text-lg font-semibold text-[#E8C875]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Non-Player & In-Transit Holdings
              </h2>
            </div>
            <span className="font-mono text-sm tabular-nums text-[#E8C875]">
              {snapshot.otherInventoryAssets.length}
            </span>
          </div>
          <PhysicalLedgerList
            rows={snapshot.otherInventoryAssets}
            state={state}
            emptyTitle="No external-custody assets"
            emptyDetail="Government, NPC, and in-transit records remain isolated from your portfolio."
          />
        </section>
      )}
    </div>
  );
}

function AssetClassWingPage({
  page,
  snapshot,
  state,
  actions,
  onSelectPage,
}: {
  page: AssetEmpirePageId;
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
  onSelectPage: (page: AssetEmpirePageId) => void;
}) {
  const wing = page as AssetClassWingId;
  const art = ASSET_WING_ART[page];
  const terms = ASSET_EMPIRE_CATEGORY_TERMS[page] ?? [];

  const personalDeeds = useMemo(() => filterDeedsByWing(snapshot.personalDeeds, wing), [snapshot.personalDeeds, wing]);
  const corporateDeeds = useMemo(() => filterDeedsByWing(snapshot.corporateDeeds, wing), [snapshot.corporateDeeds, wing]);

  const corporateRows = useMemo(
    () => filterAssetRegisterRows(snapshot.corporateAssets.filter((r) => !r.reconciledDeedId), terms),
    [snapshot.corporateAssets, terms]
  );
  const personalRows = useMemo(
    () => filterAssetRegisterRows(snapshot.personalInventoryAssets.filter((r) => !r.reconciledDeedId), terms),
    [snapshot.personalInventoryAssets, terms]
  );
  const corporatePhysicalRows = useMemo(
    () => filterAssetRegisterRows(snapshot.corporateInventoryAssets.filter((r) => !r.reconciledDeedId), terms),
    [snapshot.corporateInventoryAssets, terms]
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
          {art.scopeNote}
        </p>
        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
          <span>
            Personal Deeds <strong className="ml-1 text-[#E8C875]">{personalDeeds.length}</strong>
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <span>
            Corporate Deeds <strong className="ml-1 text-[#E8C875]">{corporateDeeds.length}</strong>
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onSelectPage('marketplace')}
            className="border border-[#D4AF37]/50 bg-[#D4AF37]/12 px-3 py-1 text-[10px] uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/22"
          >
            Acquire in Marketplace
          </button>
        </div>
      </div>

      <section className="space-y-2">
        <h2
          className="text-base font-semibold tracking-wide text-[#E8C875]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Verified Personal Custody Deeds
        </h2>
        <DeedRegistryTable
          deeds={personalDeeds}
          state={state}
          actions={actions}
          onSelectPage={onSelectPage}
          emptyTitle={`No verified personal ${art.headline.toLowerCase()} deeds`}
          emptyDetail="Acquire or reconcile personal holdings matching this class inside the Marketplace Salon."
        />
      </section>

      <section className="space-y-2">
        <h2
          className="text-base font-semibold tracking-wide text-[#E8C875]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Verified Corporate Entity Deeds
        </h2>
        <DeedRegistryTable
          deeds={corporateDeeds}
          state={state}
          actions={actions}
          onSelectPage={onSelectPage}
          emptyTitle={`No verified corporate ${art.headline.toLowerCase()} deeds`}
          emptyDetail="Corporate capital acquisitions and reconciled class holdings appear here under legal entity custody."
        />
      </section>

      {(corporateRows.length > 0 || personalRows.length > 0 || corporatePhysicalRows.length > 0) && (
        <section className="space-y-5 border-t border-[var(--border-subtle)] pt-6">
          <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
            Unreconciled Legacy Register Matches (Zero Double Counting)
          </div>
          {corporateRows.length > 0 && (
            <CorporateLedgerList rows={corporateRows} state={state} actions={actions} />
          )}
          {personalRows.length > 0 && (
            <PhysicalLedgerList
              rows={personalRows}
              state={state}
              actions={actions}
              allowReconcile
              emptyTitle=""
              emptyDetail=""
            />
          )}
          {corporatePhysicalRows.length > 0 && (
            <PhysicalLedgerList
              rows={corporatePhysicalRows}
              state={state}
              actions={actions}
              allowReconcile
              emptyTitle=""
              emptyDetail=""
            />
          )}
        </section>
      )}
    </div>
  );
}

function TransactionsChronologyPage({
  snapshot,
  state,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <div className="border-b border-[#D4AF37]/30 pb-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Asset Empire Chronology
          </div>
          <h2
            className="mt-1 text-lg font-semibold text-[#E8C875]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Verified Acquisitions, Contracts, Maintenance & Disposals ({snapshot.aeTransactions.length})
          </h2>
        </div>

        {snapshot.aeTransactions.length === 0 ? (
          <QuietRegisterNote
            title="No Asset Empire settlements recorded yet"
            detail="Every asset acquisition, overhaul maintenance, contractual payout, secondary custody transfer, and disposal posts a verifiable settlement trace here."
          />
        ) : (
          <ol className="relative space-y-4 border-l border-[#D4AF37]/35 pl-5">
            {snapshot.aeTransactions.map((tx) => (
              <li key={tx.transactionId} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[25px] top-1.5 h-2 w-2 rotate-45 border border-[#D4AF37] bg-[#000000]"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-[#E8C875]">
                    {formatStatusLabel(tx.kind)} · {tx.assetId}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {new Date(tx.effectiveAt).toLocaleString()}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#E8C875]">
                  {formatInventoryAmount(Number(tx.amount) || 0, state)} · Ledger: {tx.sourceLedger}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                  {tx.transactionId} · Ref {tx.sourceEntryId}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="border-b border-[#D4AF37]/30 pb-2">
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Financial Journal Links
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Capital Accounting Proofs
            </h2>
          </div>

          {snapshot.corporateAssetJournalEntries.length === 0 ? (
            <QuietRegisterNote
              title="No linked capital journal entries yet"
              detail="When a corporate asset references a posted balanced transaction, its Debit and Credit proof renders chronologically here."
            />
          ) : (
            <ol className="relative space-y-5 border-l border-[#D4AF37]/30 pl-5">
              {snapshot.corporateAssetJournalEntries.map((entry) => {
                const totalDebit = entry.lines.reduce((acc, line) => add(acc, line.debit), ZERO);
                const totalCredit = entry.lines.reduce((acc, line) => add(acc, line.credit), ZERO);
                const currency = entry.lines[0]?.currency ?? 'USD';
                return (
                  <li key={entry.transactionId} className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[25px] top-1.5 h-2 w-2 rotate-45 border border-[#D4AF37] bg-[#000000]"
                    />
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)]">{entry.description}</span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        {new Date(entry.postedAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] tabular-nums text-[#E8C875]">
                      Dr {formatCorporateAmount(totalDebit, currency, state)} · Cr {formatCorporateAmount(totalCredit, currency, state)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {entry.transactionId} · {entry.sourceType ?? 'Unclassified'}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="space-y-3">
          <div className="border-b border-[#D4AF37]/30 pb-2">
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Physical Asset Movements
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Capitalization & Depreciation
            </h2>
          </div>

          {snapshot.inventoryFixedAssetEvents.length === 0 ? (
            <QuietRegisterNote
              title="No physical fixed-asset events recorded"
              detail="Capitalization and depreciation movements remain anchored inside the physical inventory ledger rather than cash accounts."
            />
          ) : (
            <ol className="relative space-y-5 border-l border-[#D4AF37]/30 pl-5">
              {snapshot.inventoryFixedAssetEvents.map((entry) => (
                <li key={entry.entryId} className="relative">
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] top-1.5 h-2 w-2 rotate-45 border border-[#D4AF37] bg-[#000000]"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {formatStatusLabel(entry.movementType)}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {new Date(entry.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] tabular-nums text-[#E8C875]">
                    {entry.quantity.toLocaleString()} {entry.unit} · Basis {formatInventoryAmount(entry.valuationUsd, state)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {entry.itemId} · {entry.toOwnerId ?? entry.fromOwnerId ?? 'Custody unavailable'}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function ValuationMonographPage({
  snapshot,
  state,
  actions,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
}) {
  return (
    <div className="space-y-9">
      <section className="grid grid-cols-1 gap-5 border-b border-[var(--border-subtle)] pb-7 sm:grid-cols-2 lg:grid-cols-4">
        {VALUATION_BASIS_NOTES.map((basis) => (
          <div key={basis.code} className="border-t border-[#D4AF37]/40 pt-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[11px] text-[#D4AF37]">{basis.code}.</span>
              <h3
                className="text-sm font-semibold text-[#E8C875]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {basis.title}
              </h3>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{basis.meaning}</p>
          </div>
        ))}
      </section>

      {/* Verified Asset Empire Deeds Appraisal Sheets */}
      <section className="space-y-3">
        <h2
          className="text-lg font-semibold text-[#E8C875]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Verified Deed Appraisal Dossiers ({snapshot.reconciledDeeds.length})
        </h2>
        {snapshot.reconciledDeeds.length === 0 ? (
          <QuietRegisterNote
            title="No verified deeds awaiting valuation"
            detail="Acquire primary or secondary assets in the Marketplace or reconcile legacy holdings to generate 4-basis appraisal records."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {snapshot.reconciledDeeds.map((deed) => (
              <article key={deed.globalAssetId} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#E8C875]">{deed.title}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">
                      {deed.globalAssetId} · {deed.ownerScope === 'PERSONAL' ? 'Personal Custody' : deed.ownerLabel} · Condition {deed.conditionPct}%
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#E8C875]/80">
                      {formatStatusLabel(deed.valuationConfidence)}
                    </span>
                    {actions && (
                      <button
                        type="button"
                        aria-label={`Run Appraisal on ${deed.title}`}
                        onClick={() => actions.onAppraise(deed.globalAssetId)}
                        className="inline-flex items-center gap-1.5 border border-[#D4AF37]/60 bg-[#D4AF37]/12 px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/22"
                      >
                        <Sparkles className="h-3 w-3 text-[#E8C875]" aria-hidden="true" />
                        Run Appraisal
                      </button>
                    )}
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[11px] sm:grid-cols-4">
                  <div>
                    <dt className="text-[var(--text-muted)]">I. Historical Cost</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatInventoryAmount(deed.acquisitionCostUsd, state)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">II. Replacement Cost</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatInventoryAmount(deed.replacementCostUsd, state)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">III. Carrying Book Value</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[#E8C875]">
                      {formatInventoryAmount(deed.bookValueUsd, state)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">IV. Appraised Market</dt>
                    <dd className="mt-0.5 font-mono font-semibold tabular-nums text-[#E8C875]">
                      {deed.appraisedMarketValueUsd === null
                        ? 'Unassessed'
                        : formatInventoryAmount(deed.appraisedMarketValueUsd, state)}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-9 lg:grid-cols-2">
        <section className="space-y-3">
          <h2
            className="text-lg font-semibold text-[#E8C875]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Corporate Capital Sheets
          </h2>
          {snapshot.corporateAssets.length === 0 ? (
            <QuietRegisterNote
              title="No corporate assets awaiting appraisal"
              detail="Each corporate holding prints its own four-basis valuation sheet once registered, retaining its original currency."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {snapshot.corporateAssets.map(({ asset }) => (
                <article key={asset.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-[#E8C875]">{asset.assetClass}</div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">{asset.id}</div>
                    </div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#E8C875]/80">
                      {formatStatusLabel(asset.fairMarketValueStatus)}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 text-[11px] sm:grid-cols-4">
                    <div>
                      <dt className="text-[var(--text-muted)]">Historical</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                        {formatCorporateAmount(asset.capitalizedCost, asset.currency, state)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Replacement</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                        {formatCorporateAmount(asset.replacementCost, asset.currency, state)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Book Value</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[#E8C875]">
                        {formatCorporateAmount(getCorporateAssetBookValue(asset), asset.currency, state)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Appraised</dt>
                      <dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">
                        {asset.fairMarketValueStatus === 'UNASSESSED'
                          ? 'Unassessed'
                          : formatCorporateAmount(asset.fairMarketValue, asset.currency, state)}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-8">
          <div className="space-y-3">
            <h2
              className="text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Personal Physical Sheets
            </h2>
            {snapshot.personalInventoryAssets.length === 0 ? (
              <QuietRegisterNote
                title="No personal physical holdings"
                detail="Recorded acquisition and carrying values only. Appraised market prices are never synthesized."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {snapshot.personalInventoryAssets.map(({ asset }) => (
                  <article key={asset.assetId} className="py-4">
                    <div className="text-sm font-medium text-[#E8C875]">{asset.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
                    <dl className="mt-2.5 grid grid-cols-2 gap-4 text-[11px] sm:grid-cols-4">
                      <div><dt className="text-[var(--text-muted)]">Historical</dt><dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Book Value</dt><dd className="mt-0.5 font-mono tabular-nums text-[#E8C875]">{formatInventoryAmount(asset.netBookValueUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Replacement</dt><dd className="mt-0.5 text-[var(--text-muted)]">Reconcile Deed</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Appraised</dt><dd className="mt-0.5 text-[var(--text-muted)]">Reconcile Deed</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h2
              className="text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corporate Facility Sheets
            </h2>
            {snapshot.corporateInventoryAssets.length === 0 ? (
              <QuietRegisterNote
                title="No facility holdings to appraise"
                detail="Kept separate from both corporate capital entries and personal holdings."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {snapshot.corporateInventoryAssets.map(({ asset }) => (
                  <article key={asset.assetId} className="py-4">
                    <div className="text-sm font-medium text-[#E8C875]">{asset.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
                    <dl className="mt-2.5 grid grid-cols-2 gap-4 text-[11px] sm:grid-cols-4">
                      <div><dt className="text-[var(--text-muted)]">Historical</dt><dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Book Value</dt><dd className="mt-0.5 font-mono tabular-nums text-[#E8C875]">{formatInventoryAmount(asset.netBookValueUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Replacement</dt><dd className="mt-0.5 text-[var(--text-muted)]">Reconcile Deed</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Appraised</dt><dd className="mt-0.5 text-[var(--text-muted)]">Reconcile Deed</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <p className="border-t border-[var(--border-subtle)] pt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Sections are intentionally untotalled across currencies and custody scopes. Asset valuation is never a cash balance.
      </p>
    </div>
  );
}

function AssetStewardshipPage({
  snapshot,
  state,
  actions,
  onSelectPage,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
  actions?: AssetEmpireActionDispatcher;
  onSelectPage: (page: AssetEmpirePageId) => void;
}) {
  const deeds = snapshot.reconciledDeeds;
  const activeContracts = snapshot.contracts.filter((c) => c.status === 'ACTIVE');
  const [selectedAssetId, setSelectedAssetId] = useState<string>(() => deeds[0]?.globalAssetId ?? '');
  const [contractKind, setContractKind] = useState<AssetContractKind>('OPERATING');
  const [customRateUsd, setCustomRateUsd] = useState<string>('');
  const [askingUsd, setAskingUsd] = useState<string>('');

  const targetId =
    selectedAssetId && deeds.some((d) => d.globalAssetId === selectedAssetId)
      ? selectedAssetId
      : deeds[0]?.globalAssetId ?? '';
  const targetDeed = deeds.find((d) => d.globalAssetId === targetId) ?? null;

  const suggestedRate = targetDeed?.defaultMonthlyContractUsd ?? 0;
  const suggestedAsk = targetDeed
    ? Math.round((targetDeed.appraisedMarketValueUsd ?? targetDeed.bookValueUsd) * 1.05)
    : 0;

  return (
    <div className="space-y-9">
      {/* 1. Verified Deed Stewardship, Condition & Liquidation */}
      <section className="space-y-3">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
          Condition, Maintenance & Secondary Exit
        </div>
        <h2
          className="text-lg font-semibold text-[#E8C875]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Verified Asset Lifecycle Control ({deeds.length})
        </h2>

        {deeds.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-b border-[var(--border-subtle)] py-6">
            <div>
              <p className="text-sm font-medium text-[#E8C875]" style={{ fontFamily: 'var(--font-display)' }}>
                No verified asset deeds under stewardship
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Acquire an asset in the Marketplace Salon or reconcile an existing legacy holding to activate maintenance, lease contracts, secondary listings, and disposals.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectPage('marketplace')}
              className="border border-[#D4AF37]/65 bg-[#D4AF37]/14 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/24"
            >
              Open Marketplace Salon
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {deeds.map((deed) => {
              const activeListing = snapshot.activeListings.find((l) => l.assetId === deed.globalAssetId);
              return (
                <div
                  key={deed.globalAssetId}
                  className="grid grid-cols-1 gap-4 py-4 lg:grid-cols-[1.3fr_0.9fr_auto] lg:items-center"
                >
                  <div>
                    <div className="text-sm font-medium text-[#E8C875]">{deed.title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {deed.globalAssetId} · {deed.ownerScope === 'PERSONAL' ? 'Personal Custody' : deed.ownerLabel} ·{' '}
                      {formatStatusLabel(deed.lifecycleStatus)}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Operational Condition</span>
                      <span className="font-mono tabular-nums text-[#E8C875]">{deed.conditionPct}%</span>
                    </div>
                    <div className="h-[2px] w-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full bg-[#D4AF37]"
                        style={{ width: `${Math.max(0, Math.min(100, deed.conditionPct))}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Appraised Market</span>
                      <span className="font-mono tabular-nums text-[#E8C875]">
                        {formatInventoryAmount(deed.appraisedMarketValueUsd ?? deed.bookValueUsd, state)}
                      </span>
                    </div>
                  </div>
                  {actions && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Maintain ${deed.title}`}
                        onClick={() => actions.onMaintain(deed.globalAssetId)}
                        className="inline-flex items-center gap-1 border border-[#D4AF37]/55 bg-[#D4AF37]/12 px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/22"
                      >
                        <Wrench className="h-3 w-3" aria-hidden="true" />
                        Restore 100%
                      </button>
                      {activeListing ? (
                        <button
                          type="button"
                          aria-label={`Withdraw listing for ${deed.title}`}
                          onClick={() => actions.onCancelListing(activeListing.listingId)}
                          className="border border-[var(--border-subtle)] bg-[#101114] px-3 py-1.5 text-[10px] uppercase tracking-wider text-[var(--text-secondary)] hover:border-[#D4AF37]/50"
                        >
                          Withdraw Listing
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Dispose ${deed.title}`}
                          onClick={() => actions.onDispose(deed.globalAssetId)}
                          className="border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-1.5 text-[10px] uppercase tracking-wider text-[var(--status-danger)] hover:border-[#D4AF37]"
                        >
                          Liquidate
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Income Contracts & Secondary Market Listing Execution */}
      {actions && targetDeed && (
        <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-8 lg:grid-cols-2">
          <div className="space-y-4 rounded-[6px] border border-[var(--border-subtle)] bg-[#101114] p-5">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
                Contractual Cashflow Activation
              </div>
              <h3 className="mt-1 text-base font-semibold text-[#E8C875]" style={{ fontFamily: 'var(--font-display)' }}>
                Execute Income Agreement
              </h3>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Daily pro-rata settlements credit directly into the owner custody ledger when condition exceeds 20%.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Asset Deed</span>
                <select
                  value={targetId}
                  onChange={(e) => setSelectedAssetId(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 text-xs text-[#E8C875]"
                >
                  {deeds.map((d) => (
                    <option key={d.globalAssetId} value={d.globalAssetId}>
                      {d.title} ({d.ownerScope === 'PERSONAL' ? 'Personal' : 'Corp'})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">Contract Kind</span>
                <select
                  value={contractKind}
                  onChange={(e) => setContractKind(e.target.value as AssetContractKind)}
                  className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 text-xs text-[#E8C875]"
                >
                  <option value="OPERATING">Operating Charter</option>
                  <option value="LEASE">Commercial Lease</option>
                  <option value="RENTAL">Residential / Fleet Rental</option>
                  <option value="ROYALTY">IP / Licensing Royalty</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
                  Monthly Rate (Suggested {formatInventoryAmount(suggestedRate, state)})
                </span>
                <input
                  type="number"
                  min={15}
                  placeholder={String(suggestedRate)}
                  value={customRateUsd}
                  onChange={(e) => setCustomRateUsd(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 font-mono text-xs text-[#E8C875]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() =>
                actions.onRegisterContract({
                  assetId: targetDeed.globalAssetId,
                  kind: contractKind,
                  monthlyRateUsd: customRateUsd ? Number(customRateUsd) : targetDeed.defaultMonthlyContractUsd,
                })
              }
              className="w-full border border-[#D4AF37]/70 bg-[#D4AF37]/16 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/26"
            >
              Register Active Contract
            </button>
          </div>

          <div className="space-y-4 rounded-[6px] border border-[var(--border-subtle)] bg-[#101114] p-5">
            <div>
              <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
                Secondary Salon Offering
              </div>
              <h3 className="mt-1 text-base font-semibold text-[#E8C875]" style={{ fontFamily: 'var(--font-display)' }}>
                List Deed for Transfer
              </h3>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Asking prices must remain within 50%–200% of verified appraised valuation. Active contracts must be terminated first.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <label className="block space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-[#D4AF37]">
                  Asking Price USD (Appraised {formatInventoryAmount(targetDeed.appraisedMarketValueUsd ?? targetDeed.bookValueUsd, state)})
                </span>
                <input
                  type="number"
                  min={1}
                  placeholder={String(suggestedAsk)}
                  value={askingUsd}
                  onChange={(e) => setAskingUsd(e.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-2 font-mono text-xs text-[#E8C875]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() =>
                actions.onCreateListing({
                  assetId: targetDeed.globalAssetId,
                  askingPriceUsd: askingUsd ? Number(askingUsd) : suggestedAsk,
                })
              }
              className="w-full border border-[#D4AF37]/70 bg-[#D4AF37]/16 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-[#E8C875] hover:bg-[#D4AF37]/26"
            >
              List Deed on Marketplace
            </button>
          </div>
        </section>
      )}

      {/* 3. Active Contractual Agreements Ledger */}
      <section className="space-y-3 border-t border-[var(--border-subtle)] pt-8">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
          Contractual Cashflow Desk
        </div>
        <h2
          className="text-lg font-semibold text-[#E8C875]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Leases, Royalties & Operating Agreements ({activeContracts.length} Active)
        </h2>

        {snapshot.contracts.length === 0 ? (
          <QuietRegisterNote
            title="No asset-linked contracts recorded"
            detail="Execute an agreement above on any idle verified deed to begin earning pro-rata ledger-settled lease or royalty income."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {snapshot.contracts.map((contract) => (
              <div
                key={contract.contractId}
                className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="text-xs font-medium text-[#E8C875]">
                    {formatStatusLabel(contract.kind)} · {contract.counterpartyName}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {contract.contractId} · Asset {contract.globalAssetId} · Scope {contract.ownerScope} · Settled to date{' '}
                    {formatInventoryAmount(contract.totalSettledUsd, state)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs tabular-nums text-[#E8C875]">
                    {formatInventoryAmount(contract.amountPerPeriodUsd, state)}/mo
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    {contract.status}
                  </span>
                  {actions && contract.status === 'ACTIVE' && (
                    <button
                      type="button"
                      aria-label={`Terminate contract ${contract.contractId}`}
                      onClick={() => actions.onTerminateContract(contract.contractId)}
                      className="border border-[var(--border-subtle)] bg-[#101114] px-2.5 py-1 text-[10px] uppercase tracking-wider text-[var(--text-secondary)] hover:border-[#D4AF37]/60 hover:text-[#E8C875]"
                    >
                      Terminate
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Legacy Register Condition Snapshots */}
      <div className="grid grid-cols-1 gap-8 border-t border-[var(--border-subtle)] pt-6 lg:grid-cols-2">
        <section className="space-y-2">
          <h3 className="text-base font-semibold text-[#E8C875]" style={{ fontFamily: 'var(--font-display)' }}>
            Corporate Capital Condition
          </h3>
          {snapshot.corporateAssets.length === 0 ? (
            <QuietRegisterNote
              title="No corporate capital lifecycle records"
              detail="Corporate capital asset wear appears here when registered."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {snapshot.corporateAssets.map(({ asset, ownerLabel }) => (
                <div key={asset.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{asset.assetClass}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{ownerLabel}</div>
                  </div>
                  <span className="font-mono tabular-nums text-[#E8C875]">{asset.conditionPct}%</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-base font-semibold text-[#E8C875]" style={{ fontFamily: 'var(--font-display)' }}>
            Physical Fixed-Asset Condition
          </h3>
          {snapshot.personalInventoryAssets.length === 0 && snapshot.corporateInventoryAssets.length === 0 ? (
            <QuietRegisterNote
              title="No physical facility or personal holdings"
              detail="Operational wear scores for physical inventory assets appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {[...snapshot.personalInventoryAssets, ...snapshot.corporateInventoryAssets].map(({ asset, ownerLabel }) => (
                <div key={asset.assetId} className="flex items-center justify-between gap-4 py-3 text-xs">
                  <div>
                    <div className="font-medium text-[var(--text-primary)]">{asset.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{ownerLabel}</div>
                  </div>
                  <span className="font-mono tabular-nums text-[#E8C875]">{asset.conditionScore}/100</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AssetEmpireView({
  state,
  activePage,
  onSelectPage,
  actions,
  onOpenCanonicalLeaderboard,
}: AssetEmpireViewProps) {
  const snapshot = useMemo(() => getAssetEmpireSourceSnapshot(state), [state]);
  const [provenanceOpen, setProvenanceOpen] = useState(false);
  const topRef = useRef<HTMLDivElement | null>(null);
  const prevPageRef = useRef<AssetEmpirePageId>(activePage);

  useEffect(() => {
    if (prevPageRef.current !== activePage) {
      prevPageRef.current = activePage;
      topRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }, [activePage]);

  const activeArt = ASSET_WING_ART[activePage] ?? ASSET_WING_ART.overview;

  const handleOpenProvenance = () => {
    setProvenanceOpen(true);
    window.setTimeout(() => {
      document.getElementById('asset-empire-provenance')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  const content = (() => {
    switch (activePage) {
      case 'overview':
        return (
          <VaultAtriumOverview
            snapshot={snapshot}
            onSelectPage={onSelectPage}
            onInspectProvenance={handleOpenProvenance}
          />
        );
      case 'marketplace':
        return <MarketplaceSalonPage snapshot={snapshot} state={state} actions={actions} />;
      case 'my-assets':
        return (
          <MyAssetsArchivePage
            snapshot={snapshot}
            state={state}
            actions={actions}
            onSelectPage={onSelectPage}
          />
        );
      case 'real-estate':
      case 'automotive-mobility':
      case 'industrial-assets':
      case 'maritime-aviation':
      case 'infrastructure-energy':
      case 'collectibles-intangible':
        return (
          <AssetClassWingPage
            page={activePage}
            snapshot={snapshot}
            state={state}
            actions={actions}
            onSelectPage={onSelectPage}
          />
        );
      case 'transactions':
        return <TransactionsChronologyPage snapshot={snapshot} state={state} />;
      case 'valuation-analytics':
        return <ValuationMonographPage snapshot={snapshot} state={state} actions={actions} />;
      case 'asset-management':
        return (
          <AssetStewardshipPage
            snapshot={snapshot}
            state={state}
            actions={actions}
            onSelectPage={onSelectPage}
          />
        );
      default:
        return (
          <QuietRegisterNote
            title="Wing unavailable"
            detail="The requested ASSET EMPIRE destination is not recognized."
          />
        );
    }
  })();

  return (
    <BvModuleFrame moduleId="asset-empire" className="mx-auto w-full max-w-[1440px] space-y-6 pb-8">
      <div ref={topRef} className="space-y-0 scroll-mt-4">
        <ArchitecturalPlate
          imageSrc={activeArt.imageSrc}
          imageAlt={activeArt.imageAlt}
          objectPosition={activeArt.objectPosition}
          folioCode={activeArt.folioCode}
          eyebrow={activeArt.eyebrow}
          title={activeArt.headline}
          description={activeArt.atmosphere}
          heightClass={
            activePage === 'overview'
              ? 'min-h-[210px] sm:min-h-[250px]'
              : 'min-h-[168px] sm:min-h-[196px]'
          }
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              {onOpenCanonicalLeaderboard && (
                <button
                  type="button"
                  onClick={onOpenCanonicalLeaderboard}
                  className="inline-flex min-h-9 items-center gap-2 border border-[#D4AF37]/55 bg-[#D4AF37]/12 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#E8C875] backdrop-blur-sm transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/22"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
                  Asset Rankings
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenProvenance}
                className="inline-flex min-h-9 items-center gap-2 border border-[#D4AF37]/45 bg-[#000000]/65 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#E8C875] backdrop-blur-sm transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/12"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Provenance
              </button>
            </div>
          }
        />

        <VaultWingNavigation activePage={activePage} onSelectPage={onSelectPage} />
      </div>

      <div className="px-0.5 sm:px-1">{content}</div>

      <div id="asset-empire-provenance" className="px-0.5 pt-2 sm:px-1">
        <ProvenanceLedgerDrawer
          snapshot={snapshot}
          open={provenanceOpen}
          onToggle={() => setProvenanceOpen((current) => !current)}
        />
      </div>
    </BvModuleFrame>
  );
}
