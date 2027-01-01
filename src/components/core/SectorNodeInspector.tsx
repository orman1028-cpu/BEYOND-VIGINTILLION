import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Link2,
  Lock,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { getBusinessesBySector, SECTOR_MAP } from '../../engine/data/industries';
import type { EconomicSummary, GameSettings, SectorId } from '../../engine/types';
import { createNavigationHash } from '../../navigation/routes';
import { formatMoney } from '../../utils/format';
import { RequirementList } from '../RequirementList';
import { OverlayPortal } from '../ui/OverlayPortal';
import { useOverlayFocus } from '../ui/useOverlayFocus';
import { SECTOR_ICON_MAP } from './OrbitalSectorRing';

interface SectorNodeInspectorProps {
  sectorId: SectorId | null;
  economy: EconomicSummary;
  settings: GameSettings;
  onClose: () => void;
  onSelectSector: (sectorId: SectorId) => void;
  onOpenSectorRoute: (sectorId: SectorId) => void;
  variant: 'desktop' | 'mobile';
}

function SectorInspectorBody({
  sectorId,
  economy,
  settings,
  onClose,
  onSelectSector,
  onOpenSectorRoute,
}: Omit<SectorNodeInspectorProps, 'variant' | 'sectorId'> & { sectorId: SectorId }) {
  const [copied, setCopied] = useState(false);
  const metrics = economy.sectors[sectorId];
  const def = metrics.def;
  const Icon = SECTOR_ICON_MAP[sectorId];
  const isOwned = metrics.ownedCompanies > 0;
  const isUnlocked = metrics.unlocked;
  const deepLinkHash = createNavigationHash({ tab: 'empire', sectorId });
  const sectorBusinesses = getBusinessesBySector(sectorId);
  const starterBusiness = sectorBusinesses[0];

  useEffect(() => {
    setCopied(false);
  }, [sectorId]);

  const handleCopyLink = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const fullUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${deepLinkHash}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes; leave UI quiet without breaking navigation.
      setCopied(false);
    }
  }, [deepLinkHash]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#D4AF37]/25 px-4 pt-4 pb-3.5 sm:px-5">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
              isOwned
                ? 'border-[#D4AF37]/80 bg-[#D4AF37]/15 text-[#E8C875]'
                : isUnlocked
                  ? 'border-[#E8C875]/50 bg-[#D4AF37]/10 text-[#E8C875]'
                  : 'border-white/15 bg-white/[0.04] text-neutral-400'
            }`}
          >
            {isUnlocked ? (
              <Icon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] uppercase tracking-[0.14em] text-[#D4AF37]">
              <span>Sector {String(def.order).padStart(2, '0')}</span>
              <span aria-hidden="true" className="text-neutral-600">
                ·
              </span>
              <span className="text-neutral-400">{def.tier}</span>
            </div>
            <h2
              className="mt-0.5 text-base sm:text-lg font-semibold text-[#E8C875] leading-snug"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {def.name}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sector details"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm text-neutral-400 hover:bg-white/[0.06] hover:text-[#E8C875] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Contextual Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 space-y-4">
        {/* Status summary + description */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isOwned ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#E8C875]">
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                Active · {metrics.ownedCompanies} {metrics.ownedCompanies === 1 ? 'company' : 'companies'} · Level {metrics.industryLevel}
              </span>
            ) : isUnlocked ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#D4AF37]">
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                Unlocked · Ready to acquire
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#E8C875]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Locked · Requirements pending
              </span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-neutral-300">{def.description}</p>
        </div>

        {/* Contextual deep-link route */}
        <div className="flex items-center justify-between gap-2 border border-white/10 bg-black/35 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-[11px] font-mono text-neutral-300">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
            <a
              href={deepLinkHash}
              onClick={(e) => {
                e.preventDefault();
                onOpenSectorRoute(sectorId);
              }}
              className="truncate hover:text-[#E8C875] underline decoration-white/20 underline-offset-2"
            >
              {deepLinkHash}
            </a>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            aria-label="Copy deep link"
            className="inline-flex h-7 shrink-0 items-center gap-1 px-2 text-[10px] font-medium text-[#E8C875] hover:bg-white/[0.06] rounded-sm cursor-pointer transition-colors"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                <span className="text-[#E8C875]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Owned Metrics */}
        {isOwned ? (
          <div className="grid grid-cols-2 gap-px bg-[#D4AF37]/15 border border-[#D4AF37]/20">
            <div className="bg-[#1C1C1E] p-3">
              <div className="text-[10px] text-neutral-400">Net Cash Flow</div>
              <div
                className={`mt-0.5 font-mono tabular-nums text-sm font-semibold ${
                  metrics.netIncomePerSec.m < 0 ? 'text-[#FFFFFF]' : 'text-[#E8C875]'
                }`}
              >
                {metrics.netIncomePerSec.m < 0 ? '' : '+'}
                {formatMoney(metrics.netIncomePerSec, settings)}/s
              </div>
            </div>
            <div className="bg-[#1C1C1E] p-3">
              <div className="text-[10px] text-neutral-400">Asset Value</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[#E8C875]">
                {formatMoney(metrics.assetValue, settings)}
              </div>
            </div>
            <div className="bg-[#1C1C1E] p-3">
              <div className="text-[10px] text-neutral-400">Units / Branches</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm text-neutral-200">
                {metrics.totalUnits.toLocaleString('en-US')} / {metrics.totalBranches.toLocaleString('en-US')}
              </div>
            </div>
            <div className="bg-[#1C1C1E] p-3">
              <div className="text-[10px] text-neutral-400">Valuation</div>
              <div className="mt-0.5 font-mono tabular-nums text-sm text-neutral-200">
                {formatMoney(metrics.valuation, settings)}
              </div>
            </div>
          </div>
        ) : !isUnlocked ? (
          <div className="space-y-2 border border-[#735D24] bg-[#1C1C1E] p-3">
            <div className="text-[10px] uppercase tracking-[0.12em] text-[#E8C875]">
              Unlock Requirements
            </div>
            <RequirementList evaluation={metrics.unlockEval} compact />
          </div>
        ) : null}

        {/* Starter / Flagship company preview */}
        {starterBusiness && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.12em] text-neutral-400">
                Entry Venture ({sectorBusinesses.length} available)
              </div>
              <div className="mt-0.5 text-xs font-medium text-[#E8C875] truncate">
                {starterBusiness.name}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[10px] text-neutral-400">Base cost</div>
              <div className="font-mono tabular-nums text-xs text-[#E8C875]">
                {formatMoney(starterBusiness.baseCost, settings)}
              </div>
            </div>
          </div>
        )}

        {/* Prerequisite Sector Links (interactive DAG navigation) */}
        {def.dependencies.length > 0 && (
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="text-[10px] uppercase tracking-[0.12em] text-neutral-400">
              Prerequisite Sectors
            </div>
            <div className="flex flex-wrap gap-2">
              {def.dependencies.map((depId) => {
                const depDef = SECTOR_MAP[depId];
                const depOwned = (economy.sectors[depId]?.ownedCompanies ?? 0) > 0;
                return (
                  <button
                    key={depId}
                    type="button"
                    onClick={() => onSelectSector(depId)}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      depOwned
                        ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#E8C875] hover:border-[#E8C875]'
                        : 'border-white/15 bg-white/[0.03] text-neutral-300 hover:border-[#D4AF37]/45'
                    }`}
                  >
                    <span>{depDef?.shortName ?? depId}</span>
                    <ArrowRight className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Cross-sector synergies */}
        {def.synergies.length > 0 && (
          <div className="space-y-2 border-t border-white/10 pt-3">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-[#D4AF37]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>Synergy Bonuses</span>
            </div>
            <ul className="space-y-1.5">
              {def.synergies.map((syn, idx) => (
                <li
                  key={`${syn.targetSector}-${idx}`}
                  className="flex items-center justify-between gap-2 text-xs text-neutral-300"
                >
                  <span className="leading-snug">{syn.description}</span>
                  {syn.targetSector !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onSelectSector(syn.targetSector as SectorId)}
                      className="shrink-0 text-[10px] font-medium text-[#D4AF37] hover:text-[#E8C875] underline underline-offset-2 cursor-pointer"
                    >
                      {SECTOR_MAP[syn.targetSector as SectorId]?.shortName ?? syn.targetSector}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Pinned Footer CTA */}
      <div className="shrink-0 border-t border-[#D4AF37]/25 bg-[#101114]/95 px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => onOpenSectorRoute(sectorId)}
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-sm bg-[#D4AF37] px-5 text-xs sm:text-sm font-semibold text-[#000000] hover:bg-[#E8C875] active:scale-[0.985] transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
        >
          <span>{isOwned ? `Manage ${def.shortName}` : isUnlocked ? `Explore ${def.shortName}` : `View ${def.shortName} Route`}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function SectorNodeInspector({
  sectorId,
  economy,
  settings,
  onClose,
  onSelectSector,
  onOpenSectorRoute,
  variant,
}: SectorNodeInspectorProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open: variant === 'mobile' && sectorId !== null,
    containerRef: sheetRef,
    onClose,
    trapFocus: false,
    restoreFocus: true,
  });

  if (!sectorId) return null;

  if (variant === 'desktop') {
    return (
      <aside
        aria-label="Selected sector details"
        className="w-full max-w-[360px] shrink-0 overflow-hidden border border-[#D4AF37]/30 bg-[#101114]/90 backdrop-blur-md shadow-[0_24px_60px_rgba(0,0,0,0.65)] max-h-[600px] flex flex-col"
      >
        <SectorInspectorBody
          sectorId={sectorId}
          economy={economy}
          settings={settings}
          onClose={onClose}
          onSelectSector={onSelectSector}
          onOpenSectorRoute={onOpenSectorRoute}
        />
      </aside>
    );
  }

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[88] flex flex-col justify-end bg-black/65 backdrop-blur-[2px]"
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-label="Sector details"
          tabIndex={-1}
          className="relative flex max-h-[76dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-[#D4AF37]/40 bg-[#101114] shadow-[0_-18px_50px_rgba(0,0,0,0.8)] safe-pb"
        >
          <div className="pointer-events-none mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/20 shrink-0" />
          <SectorInspectorBody
            sectorId={sectorId}
            economy={economy}
            settings={settings}
            onClose={onClose}
            onSelectSector={onSelectSector}
            onOpenSectorRoute={onOpenSectorRoute}
          />
        </div>
      </div>
    </OverlayPortal>
  );
}
