import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  FileCheck2,
  Lock,
  Scale,
  Shield,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { add, fromNumber, formatBN, ZERO, type BigNum } from '../engine/bigNum';
import type { GameState } from '../engine/types';
import { formatUsd } from '../utils/format';
import { BvModuleFrame } from './ui';
import {
  ASSET_EMPIRE_PAGES,
  ASSET_EMPIRE_SUBSYSTEMS,
  type AssetEmpirePageId,
} from '../assetEmpire/types';
import {
  ASSET_EMPIRE_CATEGORY_TERMS,
  filterAssetRegisterRows,
  getAssetEmpireKpiReadiness,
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

interface AssetEmpireViewProps {
  state: GameState;
  activePage: AssetEmpirePageId;
  onSelectPage: (page: AssetEmpirePageId) => void;
  onOpenCanonicalLeaderboard?: () => void;
}

function formatCorporateAmount(value: BigNum, currency: string, state: GameState) {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    decimals: 2,
    currencySymbol: currency.toUpperCase() === 'USD' ? '$' : `${currency.toUpperCase()} `,
  });
}

function formatInventoryAmount(value: number, state: GameState) {
  if (!Number.isFinite(value)) return 'Unavailable';
  return formatUsd(fromNumber(value), state.settings, 0);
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
      className={`relative overflow-hidden rounded-[6px] border border-[var(--border-gold)]/75 bg-[#08090B] ${heightClass}`}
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

      {/* Atmospheric obsidian scrim preserving focal architecture on the right */}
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
              className="mt-2.5 text-2xl font-semibold tracking-[0.06em] text-[#F5E6C4] sm:text-4xl"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {title}
            </h1>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#C4C4CC] sm:text-[13px]">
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
    <div className="relative flex flex-col items-center justify-center rounded-[6px] border border-[#D4AF37]/25 bg-[#08090B]/70 px-5 py-6 backdrop-blur-sm">
      <svg
        viewBox="0 0 260 156"
        className="h-40 w-full max-w-[300px]"
        role="img"
        aria-label="Isolated asset custody architecture diagram showing Personal Custody, Corporate Capital, and Corporate Physical Holdings separated by reconciliation boundaries"
      >
        {/* Outer fine brass compass arcs */}
        <circle cx="130" cy="78" r="68" fill="none" stroke="rgba(212,175,55,0.16)" strokeWidth="1" />
        <circle cx="130" cy="78" r="56" fill="none" stroke="rgba(212,175,55,0.10)" strokeWidth="0.75" strokeDasharray="2 4" />
        {/* Vertical separation meridian */}
        <line x1="130" y1="12" x2="130" y2="144" stroke="rgba(212,175,55,0.42)" strokeWidth="1" strokeDasharray="3 3" />
        {/* Left ring: Personal Custody */}
        <circle cx="76" cy="78" r="34" fill="rgba(16,17,20,0.88)" stroke="rgba(232,200,117,0.45)" strokeWidth="1" />
        <text x="76" y="75" textAnchor="middle" fill="#E8C875" fontSize="15" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {personalCount}
        </text>
        <text x="76" y="90" textAnchor="middle" fill="#A1A1AA" fontSize="7" letterSpacing="1.2">
          PERSONAL
        </text>
        {/* Right upper ring: Corporate Capital */}
        <circle cx="184" cy="52" r="24" fill="rgba(16,17,20,0.88)" stroke="rgba(212,175,55,0.42)" strokeWidth="1" />
        <text x="184" y="50" textAnchor="middle" fill="#E8C875" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {corporateCount}
        </text>
        <text x="184" y="61" textAnchor="middle" fill="#A1A1AA" fontSize="5.8" letterSpacing="0.9">
          CAPITAL
        </text>
        {/* Right lower ring: Corporate Physical */}
        <circle cx="184" cy="106" r="24" fill="rgba(16,17,20,0.88)" stroke="rgba(212,175,55,0.32)" strokeWidth="1" />
        <text x="184" y="104" textAnchor="middle" fill="#E8C875" fontSize="12" fontFamily="JetBrains Mono, monospace" fontWeight="600">
          {corporatePhysicalCount}
        </text>
        <text x="184" y="115" textAnchor="middle" fill="#A1A1AA" fontSize="5.8" letterSpacing="0.9">
          PHYSICAL
        </text>
        {/* Center diamond seal */}
        <polygon points="130,71 136,78 130,85 124,78" fill="#0B0C0E" stroke="#D4AF37" strokeWidth="1" />
      </svg>
      <div className="mt-1 text-center">
        <div className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#D4AF37]">
          Separated Custody Meridian
        </div>
        <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[#A1A1AA]">
          Registers are intentionally kept distinct — never summed into net worth or treated as cash.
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

function SealedAction({ label, reason }: { label: string; reason: string }) {
  return (
    <div className="border-t border-[var(--border-subtle)] pt-3">
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={reason}
        className="inline-flex min-h-9 cursor-not-allowed items-center gap-2 border border-[var(--border-subtle)] bg-[#0C0D10] px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)] opacity-75"
      >
        <Lock className="h-3.5 w-3.5 text-[#D4AF37]/50" aria-hidden="true" />
        {label}
      </button>
      <p className="mt-1.5 max-w-sm text-[11px] leading-relaxed text-[var(--text-muted)]">{reason}</p>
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
              Consolidated Metrics Awaiting Reconciliation
            </div>
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {kpis.map((kpi) => (
                <div key={kpi.id} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[200px_1fr_auto] sm:items-baseline sm:gap-4">
                  <div className="text-xs font-medium text-[var(--text-primary)]">{kpi.label}</div>
                  <div className="text-[11px] leading-relaxed text-[var(--text-muted)]">{kpi.reason}</div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#E8C875]/75">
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
              {ASSET_EMPIRE_SUBSYSTEMS.map((subsystem) => (
                <div key={subsystem.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)]">{subsystem.label}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{subsystem.description}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-[#E8C875]/80">
                    {subsystem.status === 'READ_ONLY_PARTIAL'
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

function CorporateLedgerList({
  rows,
  state,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['corporateAssets'];
  state: GameState;
}) {
  if (rows.length === 0) {
    return (
      <QuietRegisterNote
        title="No corporate capital entries recorded"
        detail="Recorded corporate holdings will appear here with entity attribution, journal verification, historical cost, and carrying book value."
      />
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
            <th className="py-2.5 pr-4 font-medium">Asset & Class</th>
            <th className="px-3 py-2.5 font-medium">Legal Entity</th>
            <th className="px-3 py-2.5 font-medium">Ledger Proof</th>
            <th className="px-3 py-2.5 font-medium">Lifecycle</th>
            <th className="px-3 py-2.5 text-right font-medium">Historical Cost</th>
            <th className="py-2.5 pl-3 text-right font-medium">Book Value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(({ asset, ownerLabel, hasLinkedJournal }) => (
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
              <td className="py-3.5 pl-3 text-right font-mono tabular-nums text-[#F5E6C4]">
                {formatCorporateAmount(getCorporateAssetBookValue(asset), asset.currency, state)}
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
  emptyTitle,
  emptyDetail,
}: {
  rows: ReturnType<typeof getAssetEmpireSourceSnapshot>['inventoryAssets'];
  state: GameState;
  emptyTitle: string;
  emptyDetail: string;
}) {
  if (rows.length === 0) {
    return <QuietRegisterNote title={emptyTitle} detail={emptyDetail} />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[680px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
            <th className="py-2.5 pr-4 font-medium">Item & Serial</th>
            <th className="px-3 py-2.5 font-medium">Custody</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-3 py-2.5 text-right font-medium">Acquisition Cost</th>
            <th className="py-2.5 pl-3 text-right font-medium">Carrying Value</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.map(({ asset, ownerLabel }) => (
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
              <td className="py-3.5 pl-3 text-right font-mono tabular-nums text-[#F5E6C4]">
                {formatInventoryAmount(asset.netBookValueUsd, state)}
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
      className="border-b border-[var(--border-subtle)] bg-[#060709]/80 px-1 backdrop-blur-sm"
    >
      {/* Desktop grouped hairline ledger bar: every single page visible without clipping */}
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
                      ? 'text-[#F5E6C4]'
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

      {/* Tablet & Mobile clean horizontally scrollable hairline tabs */}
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
                  ? 'text-[#F5E6C4]'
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
      className="group relative flex min-h-[210px] flex-col justify-between overflow-hidden rounded-[6px] border border-[var(--border-subtle)] bg-[#090A0D] p-5 text-left transition-all duration-300 hover:border-[#D4AF37]/65 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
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
        className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#07080A]/70 to-[#07080A]/40"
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
          className="h-4 w-4 text-[#D4AF37]/65 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#F5E6C4]"
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10 mt-10">
        <div className="text-[10px] uppercase tracking-[0.18em] text-[#A1A1AA]">
          {art.eyebrow}
        </div>
        <h3
          className="mt-1 text-lg font-semibold tracking-[0.04em] text-[#F5E6C4] transition-colors group-hover:text-white"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {art.headline}
        </h3>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 font-mono text-[10px] tabular-nums text-[#C4C4CC]">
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
  const hasAnyRecord =
    reconciliation.corporateRegisterCount > 0 ||
    reconciliation.inventoryPersonalCount > 0 ||
    reconciliation.inventoryCorporateCount > 0 ||
    reconciliation.inventoryOtherCount > 0;

  return (
    <div className="space-y-10">
      {/* Asymmetric Editorial Opening: Holdings Posture + Separation Meridian */}
      <section className="grid grid-cols-1 items-center gap-8 border-b border-[var(--border-subtle)] pb-10 lg:grid-cols-[1.35fr_0.9fr]">
        <div className="space-y-5">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Current Estate Posture
            </div>
            <h2
              className="mt-2 text-2xl font-semibold tracking-[0.03em] text-[#F5E6C4] sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {hasAnyRecord
                ? 'Active records preserved across isolated registers.'
                : 'Your private asset vault awaits its first deed.'}
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]">
              {hasAnyRecord
                ? 'Every corporate asset, personal holding, and physical facility item remains housed in its originating register. Consolidated net equity unlocks once legal title chains and independent appraisals reconcile.'
                : 'No holdings have been fabricated or assumed. As corporate capital, property deeds, equipment, or personal assets are legitimately acquired through the economy, they will appear cleanly inside their designated wings.'}
            </p>
          </div>

          {/* Hairline Ledger Counts (never merged, never KPI cards) */}
          <dl className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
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
          </dl>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onSelectPage('my-assets')}
              className="inline-flex min-h-10 items-center gap-2 border border-[#D4AF37]/70 bg-[#D4AF37]/12 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-[#F5E6C4] transition-colors hover:bg-[#D4AF37]/22"
            >
              Open Deed Archive
              <ArrowUpRight className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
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
          corporateCount={reconciliation.corporateRegisterCount}
          personalCount={reconciliation.inventoryPersonalCount}
          corporatePhysicalCount={reconciliation.inventoryCorporateCount}
        />
      </section>

      {/* Six Bespoke Photographic Asset Class Wings */}
      <section className="space-y-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Six Sovereign Asset Classes
            </div>
            <h2
              className="mt-1 text-xl font-semibold tracking-[0.04em] text-[#F5E6C4]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Explore the Wings
            </h2>
          </div>
          <p className="max-w-md text-[11px] leading-relaxed text-[var(--text-muted)]">
            Classification relies exclusively on recorded asset identifiers. Unclassified items stay inside My Assets.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ASSET_CLASS_PAGES.map((pageId) => {
            const terms = ASSET_EMPIRE_CATEGORY_TERMS[pageId] ?? [];
            const corp = filterAssetRegisterRows(snapshot.corporateAssets, terms).length;
            const pers = filterAssetRegisterRows(snapshot.personalInventoryAssets, terms).length;
            const corpInv = filterAssetRegisterRows(snapshot.corporateInventoryAssets, terms).length;
            return (
              <AssetClassGalleryPlate
                key={pageId}
                pageId={pageId}
                corporateCount={corp}
                personalCount={pers}
                corpPhysicalCount={corpInv}
                onOpen={() => onSelectPage(pageId)}
              />
            );
          })}
        </div>
      </section>

      {/* Three Quiet Domain Portals */}
      <section className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-8 md:grid-cols-3">
        {[
          {
            page: 'marketplace' as const,
            icon: FileCheck2,
            kicker: 'Private Salon',
            title: 'Acquisitions & Listings',
            copy: 'Review verification standards for buying, offering, and transferring titled assets.',
          },
          {
            page: 'valuation-analytics' as const,
            icon: Scale,
            kicker: 'Monograph',
            title: 'Four Planes of Valuation',
            copy: 'Historical cost, replacement basis, carrying value, and formal appraisals kept distinct.',
          },
          {
            page: 'asset-management' as const,
            icon: SlidersHorizontal,
            kicker: 'Stewardship',
            title: 'Lifecycle & Contracts',
            copy: 'Inspect condition, operational state, and contractual cashflow readiness.',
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
              className="mt-2 text-base font-semibold tracking-wide text-[#F5E6C4] group-hover:text-white"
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

function MarketplaceSalonPage() {
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 gap-8 border-b border-[var(--border-subtle)] pb-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Private Salon Status
          </div>
          <h2
            className="mt-2 text-2xl font-semibold text-[#F5E6C4]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            The auction floor is sealed until verified listings arrive.
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
            Unlike speculative marketplaces, Beyond Vigintillion refuses to populate fake properties, synthetic sellers, or invented asking prices. Listings appear here only when backed by genuine ownership proof and settlement authority.
          </p>
        </div>

        <ol className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
          {MARKETPLACE_VERIFICATION_REQUIREMENTS.map((req) => (
            <li key={req.step} className="flex gap-4 py-3">
              <span className="font-mono text-xs text-[#D4AF37]">{req.step}</span>
              <div>
                <div className="text-xs font-medium text-[var(--text-primary)]">{req.label}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{req.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <SealedAction
          label="List an Asset"
          reason="Listing opens once documentary title verification and an authorized marketplace service are connected."
        />
        <SealedAction
          label="Submit Acquisition Offer"
          reason="Offers require a verified seller listing and ledger-backed escrow settlement."
        />
        <SealedAction
          label="Execute Acquisition"
          reason="Acquisition remains sealed until buyer authority, funding settlement, and idempotent transfer are live."
        />
      </section>
    </div>
  );
}

function MyAssetsArchivePage({
  snapshot,
  state,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  return (
    <div className="space-y-9">
      {/* Compact Title Interest Grammar */}
      <section className="border-b border-[var(--border-subtle)] pb-6">
        <div className="mb-3 flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Recognized Title Interests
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
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <SealedAction
            label="Register Title Interest"
            reason="Title recording requires documentary proof linked to an individual asset identifier."
          />
          <SealedAction
            label="Transfer Ownership"
            reason="Ownership transfers execute only through balanced, authorized settlement workflows."
          />
        </div>
      </section>

      {/* Wing A: Personal Scope */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Personal Custody Wing
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#F5E6C4]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Player & Household Holdings
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.personalInventoryAssets.length}
          </span>
        </div>
        <PhysicalLedgerList
          rows={snapshot.personalInventoryAssets}
          state={state}
          emptyTitle="No personal fixed assets registered"
          emptyDetail="Assets held directly by your personal or household profile remain strictly isolated from any company you own."
        />
      </section>

      {/* Wing B: Corporate Capital Register */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Corporate Entity Wing · Capital Register
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#F5E6C4]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corporate Capital Assets
            </h2>
          </div>
          <span className="font-mono text-sm tabular-nums text-[#E8C875]">
            {snapshot.corporateAssets.length}
          </span>
        </div>
        <CorporateLedgerList rows={snapshot.corporateAssets} state={state} />
      </section>

      {/* Wing C: Corporate Physical Facilities */}
      <section className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              Corporate Entity Wing · Physical Register
            </div>
            <h2
              className="mt-1 text-lg font-semibold text-[#F5E6C4]"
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
          emptyTitle="No corporate facility equipment recorded"
          emptyDetail="Physical machinery and operating fixtures stay distinct from consumable stock lots and corporate capital entries."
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
                className="mt-1 text-lg font-semibold text-[#F5E6C4]"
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
}: {
  page: AssetEmpirePageId;
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  const art = ASSET_WING_ART[page];
  const terms = ASSET_EMPIRE_CATEGORY_TERMS[page] ?? [];
  const corporateRows = useMemo(
    () => filterAssetRegisterRows(snapshot.corporateAssets, terms),
    [snapshot.corporateAssets, terms]
  );
  const personalRows = useMemo(
    () => filterAssetRegisterRows(snapshot.personalInventoryAssets, terms),
    [snapshot.personalInventoryAssets, terms]
  );
  const corporatePhysicalRows = useMemo(
    () => filterAssetRegisterRows(snapshot.corporateInventoryAssets, terms),
    [snapshot.corporateInventoryAssets, terms]
  );

  return (
    <div className="space-y-8">
      {/* Compact hairline scope tally — NOT three boxed KPI cards */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
          {art.scopeNote}
        </p>
        <div className="flex flex-wrap items-center gap-5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
          <span>
            Personal <strong className="ml-1 text-[#E8C875]">{personalRows.length}</strong>
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <span>
            Corporate Capital <strong className="ml-1 text-[#E8C875]">{corporateRows.length}</strong>
          </span>
          <span className="h-3 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
          <span>
            Corporate Physical <strong className="ml-1 text-[#E8C875]">{corporatePhysicalRows.length}</strong>
          </span>
        </div>
      </div>

      <section className="space-y-2">
        <h2
          className="text-base font-semibold tracking-wide text-[#F5E6C4]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Corporate Capital Assets
        </h2>
        <CorporateLedgerList rows={corporateRows} state={state} />
      </section>

      <section className="space-y-2">
        <h2
          className="text-base font-semibold tracking-wide text-[#F5E6C4]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Personal Holdings
        </h2>
        <PhysicalLedgerList
          rows={personalRows}
          state={state}
          emptyTitle={`No personal ${art.headline.toLowerCase()} assets recorded`}
          emptyDetail="Matched exclusively against recorded item identifiers inside your personal and household custody."
        />
      </section>

      <section className="space-y-2">
        <h2
          className="text-base font-semibold tracking-wide text-[#F5E6C4]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Corporate Facility Holdings
        </h2>
        <PhysicalLedgerList
          rows={corporatePhysicalRows}
          state={state}
          emptyTitle={`No corporate facility ${art.headline.toLowerCase()} records`}
          emptyDetail="Physical facility assets only; consumable inventory lots are intentionally excluded."
        />
      </section>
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
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
      <section className="space-y-3">
        <div className="border-b border-[#D4AF37]/30 pb-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Financial Journal Links
          </div>
          <h2
            className="mt-1 text-lg font-semibold text-[#F5E6C4]"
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
                    className="absolute -left-[25px] top-1.5 h-2 w-2 rotate-45 border border-[#D4AF37] bg-[#060709]"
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
            className="mt-1 text-lg font-semibold text-[#F5E6C4]"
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
                  className="absolute -left-[25px] top-1.5 h-2 w-2 rotate-45 border border-[#D4AF37] bg-[#060709]"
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
  );
}

function ValuationMonographPage({
  snapshot,
  state,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
  state: GameState;
}) {
  return (
    <div className="space-y-9">
      {/* Signature 4-Basis Architectural Legend */}
      <section className="grid grid-cols-1 gap-5 border-b border-[var(--border-subtle)] pb-7 sm:grid-cols-2 lg:grid-cols-4">
        {VALUATION_BASIS_NOTES.map((basis) => (
          <div key={basis.code} className="border-t border-[#D4AF37]/40 pt-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[11px] text-[#D4AF37]">{basis.code}.</span>
              <h3
                className="text-sm font-semibold text-[#F5E6C4]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {basis.title}
              </h3>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">{basis.meaning}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-9 lg:grid-cols-2">
        <section className="space-y-3">
          <h2
            className="text-lg font-semibold text-[#F5E6C4]"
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
                      <div className="text-sm font-medium text-[#F5E6C4]">{asset.assetClass}</div>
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
                      <dd className="mt-0.5 font-mono tabular-nums text-[#F5E6C4]">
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
              className="text-lg font-semibold text-[#F5E6C4]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Personal Custody Sheets
            </h2>
            {snapshot.personalInventoryAssets.length === 0 ? (
              <QuietRegisterNote
                title="No personal holdings to appraise"
                detail="Recorded acquisition and carrying values only. Appraised market prices are never synthesized."
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
                {snapshot.personalInventoryAssets.map(({ asset }) => (
                  <article key={asset.assetId} className="py-4">
                    <div className="text-sm font-medium text-[#F5E6C4]">{asset.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
                    <dl className="mt-2.5 grid grid-cols-2 gap-4 text-[11px] sm:grid-cols-4">
                      <div><dt className="text-[var(--text-muted)]">Historical</dt><dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Book Value</dt><dd className="mt-0.5 font-mono tabular-nums text-[#F5E6C4]">{formatInventoryAmount(asset.netBookValueUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Replacement</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Appraised</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h2
              className="text-lg font-semibold text-[#F5E6C4]"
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
                    <div className="text-sm font-medium text-[#F5E6C4]">{asset.itemId}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)]">{asset.assetId}</div>
                    <dl className="mt-2.5 grid grid-cols-2 gap-4 text-[11px] sm:grid-cols-4">
                      <div><dt className="text-[var(--text-muted)]">Historical</dt><dd className="mt-0.5 font-mono tabular-nums text-[var(--text-secondary)]">{formatInventoryAmount(asset.acquisitionCostUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Book Value</dt><dd className="mt-0.5 font-mono tabular-nums text-[#F5E6C4]">{formatInventoryAmount(asset.netBookValueUsd, state)}</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Replacement</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                      <div><dt className="text-[var(--text-muted)]">Appraised</dt><dd className="mt-0.5 text-[var(--text-muted)]">Not recorded</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      <p className="border-t border-[var(--border-subtle)] pt-4 text-[11px] leading-relaxed text-[var(--text-muted)]">
        Sections are intentionally untotalled. Asset valuation is never a cash balance, and replacement figures initialized from acquisition cost are not presented as independent appraisals.
      </p>
    </div>
  );
}

function AssetStewardshipPage({
  snapshot,
}: {
  snapshot: ReturnType<typeof getAssetEmpireSourceSnapshot>;
}) {
  return (
    <div className="space-y-9">
      <section className="space-y-3">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
          Condition & Readiness
        </div>
        <h2
          className="text-lg font-semibold text-[#F5E6C4]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Corporate Capital Lifecycle
        </h2>
        {snapshot.corporateAssets.length === 0 ? (
          <QuietRegisterNote
            title="No corporate lifecycle records"
            detail="Active assets display condition and availability bars read directly from the capital register."
          />
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
            {snapshot.corporateAssets.map(({ asset, ownerLabel }) => (
              <div key={asset.id} className="grid grid-cols-1 gap-4 py-4 md:grid-cols-[1.2fr_1fr_auto] md:items-center">
                <div>
                  <div className="text-sm font-medium text-[#F5E6C4]">{asset.assetClass}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {asset.id} · {ownerLabel}
                  </div>
                </div>
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Condition</span>
                      <span className="font-mono tabular-nums text-[#E8C875]">{asset.conditionPct}%</span>
                    </div>
                    <div className="mt-1 h-[2px] w-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full bg-[#D4AF37]"
                        style={{ width: `${Math.max(0, Math.min(100, asset.conditionPct))}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                      <span>Availability</span>
                      <span className="font-mono tabular-nums text-[#E8C875]">{asset.availabilityPct}%</span>
                    </div>
                    <div className="mt-1 h-[2px] w-full bg-[var(--border-subtle)]">
                      <div
                        className="h-full bg-[#E8C875]/75"
                        style={{ width: `${Math.max(0, Math.min(100, asset.availabilityPct))}%` }}
                      />
                    </div>
                  </div>
                </div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  {formatStatusLabel(asset.status)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="space-y-2">
          <h3
            className="text-base font-semibold text-[#F5E6C4]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Personal Physical Condition
          </h3>
          {snapshot.personalInventoryAssets.length === 0 ? (
            <QuietRegisterNote
              title="No personal physical holdings"
              detail="Condition scores for household or personal holdings appear here separately."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {snapshot.personalInventoryAssets.map(({ asset, ownerLabel }) => (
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

        <section className="space-y-2">
          <h3
            className="text-base font-semibold text-[#F5E6C4]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Corporate Physical Condition
          </h3>
          {snapshot.corporateInventoryAssets.length === 0 ? (
            <QuietRegisterNote
              title="No corporate facility holdings"
              detail="Facility equipment operational state stays distinct from capital lifecycle records."
            />
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)]">
              {snapshot.corporateInventoryAssets.map(({ asset, ownerLabel }) => (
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

      {/* Contractual Income & Cashflow */}
      <section className="space-y-3 border-t border-[var(--border-subtle)] pt-8">
        <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
          Contractual Cashflow Desk
        </div>
        <h2
          className="text-lg font-semibold text-[#F5E6C4]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Leases, Royalties & Operating Agreements
        </h2>
        <QuietRegisterNote
          title="No asset-linked contracts recorded"
          detail="Rent, lease, royalty, maintenance, and insurance contracts appear here only when tied to a specific asset and ledger settlement. General corporate revenue is excluded."
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <SealedAction
            label="Record Maintenance"
            reason="Maintenance posts only through an authorized asset lifecycle workflow."
          />
          <SealedAction
            label="Dispose Asset"
            reason="Disposal executes inside its originating engine with balanced cash settlement."
          />
          <SealedAction
            label="Register Contract"
            reason="Contracts require a linked asset identifier and approved settlement routing."
          />
          <SealedAction
            label="Post Asset Income"
            reason="Asset income cannot bypass the accounting ledger or credit cash directly."
          />
        </div>
      </section>
    </div>
  );
}

export function AssetEmpireView({
  state,
  activePage,
  onSelectPage,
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
    // Allow React to paint the expanded dossier before smooth scroll if present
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
        return <MarketplaceSalonPage />;
      case 'my-assets':
        return <MyAssetsArchivePage snapshot={snapshot} state={state} />;
      case 'real-estate':
      case 'automotive-mobility':
      case 'industrial-assets':
      case 'maritime-aviation':
      case 'infrastructure-energy':
      case 'collectibles-intangible':
        return <AssetClassWingPage page={activePage} snapshot={snapshot} state={state} />;
      case 'transactions':
        return <TransactionsChronologyPage snapshot={snapshot} state={state} />;
      case 'valuation-analytics':
        return <ValuationMonographPage snapshot={snapshot} state={state} />;
      case 'asset-management':
        return <AssetStewardshipPage snapshot={snapshot} />;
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
                  className="inline-flex min-h-9 items-center gap-2 border border-[#D4AF37]/55 bg-[#D4AF37]/12 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#F5E6C4] backdrop-blur-sm transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/22"
                >
                  <Trophy className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
                  Asset Rankings
                </button>
              )}
              <button
                type="button"
                onClick={handleOpenProvenance}
                className="inline-flex min-h-9 items-center gap-2 border border-[#D4AF37]/45 bg-[#060709]/65 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.18em] text-[#E8C875] backdrop-blur-sm transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/12"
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
