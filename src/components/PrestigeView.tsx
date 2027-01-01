import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, TriangleAlert } from 'lucide-react';
import { log10 } from '../engine/bigNum';
import { SECTORS } from '../engine/data/industries';
import { calculatePrestigePreview } from '../engine/prestige';
import type { EconomicSummary, GameState } from '../engine/types';
import { formatCount, formatMoney } from '../utils/format';
import { RequirementList } from './RequirementList';
import { DataTable, type DataTableColumn } from './ui/DataTable';
import { ModuleBanner } from './visuals/ModuleBanner';
import { PrestigeConstellationDiagram } from './visuals/PrestigeConstellationDiagram';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface PrestigeViewProps {
  state: GameState;
  economy: EconomicSummary;
  onAscend: (confirmed: boolean) => void;
}

type PrestigeHistoryEntry = GameState['prestigeHistory'][number];
type InfoTab = 'impact' | 'history';
type MobilePane = 'ascend' | 'orrery' | 'records';

export function PrestigeView({ state, economy, onAscend }: PrestigeViewProps) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [infoTab, setInfoTab] = useState<InfoTab>('impact');
  const [mobilePane, setMobilePane] = useState<MobilePane>('ascend');
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useOverlayFocus({
    open: confirmOpen,
    containerRef: dialogRef,
    onClose: () => setConfirmOpen(false),
    trapFocus: true,
    restoreFocus: true,
  });

  const preview = calculatePrestigePreview(state, economy);

  useEffect(() => {
    if (!confirmOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [confirmOpen]);

  const historyColumns = useMemo<DataTableColumn<PrestigeHistoryEntry>[]>(
    () => [
      {
        key: 'cycle',
        header: 'Cycle',
        sortValue: (h) => h.index,
        cellClassName: 'text-[var(--text-primary)]',
        render: (h) => `#${h.index}`,
      },
      {
        key: 'wealth',
        header: 'Wealth Reached',
        sortValue: (h) =>
          h.lifetimeWealthAtAscension.m <= 0 ? 0 : 1e13 + log10(h.lifetimeWealthAtAscension),
        cellClassName: 'text-[var(--accent-gold-bright)]',
        render: (h) => formatMoney(h.lifetimeWealthAtAscension, state.settings),
      },
      {
        key: 'legacy',
        header: 'Legacy Earned',
        sortValue: (h) =>
          h.earned.legacyPoints.m <= 0 ? 0 : 1e13 + log10(h.earned.legacyPoints),
        cellClassName: 'text-[var(--text-primary)]',
        render: (h) => `+${formatCount(h.earned.legacyPoints, state.settings)}`,
      },
      {
        key: 'sectors',
        header: 'Sectors',
        sortValue: (h) => h.sectorsActive,
        cellClassName: 'text-[var(--text-secondary)]',
        render: (h) => `${h.sectorsActive}/${SECTORS.length}`,
      },
      {
        key: 'date',
        header: 'Date',
        align: 'right',
        sortValue: (h) => h.timestamp,
        cellClassName: 'text-[var(--text-muted)] font-sans',
        render: (h) => new Date(h.timestamp).toLocaleDateString(),
      },
    ],
    [state.settings]
  );

  const currencies = [
    {
      name: 'Legacy Points',
      current: state.prestige.legacyPoints,
      gain: preview.earned.legacyPoints,
      purpose: '+25% revenue & +35% click / pt · unlocks 1T (10¹²)',
    },
    {
      name: 'Cosmic Tokens',
      current: state.prestige.cosmicTokens,
      gain: preview.earned.cosmicTokens,
      purpose: '+75% revenue & +15% DAG synergy · unlocks 1Sx (10²¹)',
    },
    {
      name: 'Infinity Shards',
      current: state.prestige.infinityShards,
      gain: preview.earned.infinityShards,
      purpose: '+250% revenue & valuation / shard · unlocks 1Vg (10⁶³)',
    },
    {
      name: 'Transcendence',
      current: state.prestige.transcendenceEnergy,
      gain: preview.earned.transcendenceEnergy,
      purpose: '+1,000% compounding multiplier · unlocks 1 Googol (10¹⁰⁰)',
    },
  ];

  const impactAndHistoryPanel = (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5">
      <div className="grid grid-cols-2 gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-1" role="tablist" aria-label="Reset impact and history">
        <button
          type="button"
          role="tab"
          aria-selected={infoTab === 'impact'}
          onClick={() => setInfoTab('impact')}
          className={'min-h-7 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer ' + (
            infoTab === 'impact'
              ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)] border border-[#D4AF37]/45'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          )}
        >
          Reset Impact
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={infoTab === 'history'}
          onClick={() => setInfoTab('history')}
          className={'min-h-7 rounded px-2 text-[11px] font-medium transition-colors cursor-pointer ' + (
            infoTab === 'history'
              ? 'bg-[#D4AF37]/15 text-[var(--accent-champagne)] border border-[#D4AF37]/45'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          )}
        >
          Ascension History ({state.prestigeHistory.length})
        </button>
      </div>

      {infoTab === 'impact' ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
          <div className="rounded-md border border-white/[0.06] bg-[var(--bg-inset)] p-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-primary)]">Reset for next cycle</div>
            <p className="mt-1 leading-snug text-[var(--text-secondary)]">
              Liquid Cash, owned businesses, levels, branches, run earnings, upgrades, and expansions reset to zero so you rebuild faster.
            </p>
          </div>
          <div className="rounded-md border border-[#D4AF37]/20 bg-[#D4AF37]/[0.04] p-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-gold-bright)]">Permanently retained</div>
            <p className="mt-1 leading-snug text-[var(--text-secondary)]">
              Legacy Points, Cosmic Tokens, Infinity Shards, Transcendence Energy, Achievements, Wealth Milestones, Lifetime Wealth, Settings &amp; History.
            </p>
          </div>
        </div>
      ) : state.prestigeHistory.length === 0 ? (
        <p className="rounded-md border border-dashed border-white/[0.08] px-3 py-3 text-[11px] text-[var(--text-secondary)]">
          No ascensions recorded yet. Reach 1 Trillion lifetime wealth and 3 active sectors to perform your first Ascension.
        </p>
      ) : (
        <div className="max-h-[210px] overflow-y-auto pr-1">
          <DataTable
            rows={state.prestigeHistory}
            columns={historyColumns}
            getRowKey={(h) => String(h.index)}
            defaultSortKey="cycle"
            defaultSortDirection="desc"
            pageSize={5}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-2.5 max-w-6xl mx-auto pb-2">
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[92px]"
        imageSrc={VISUAL_ASSETS.prestigeAscension}
        imageAlt="Monumental brass celestial astrolabe framing a golden eclipse over an obsidian pool"
        kicker="Sovereign Legacy"
        title="Prestige & Ascension"
        description="Reset run assets transparently in exchange for permanent sovereign multipliers that compound across cycles."
        rightSlot={
          <div className="inline-flex items-baseline gap-2 rounded-md border border-[#D4AF37]/30 bg-black/55 px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">
            <span className="text-[9.5px] font-sans uppercase tracking-wider text-[var(--text-secondary)]">Completed</span>
            <span className="text-xs sm:text-sm font-semibold text-[var(--accent-champagne)]">
              {state.prestigeCount} ascensions
            </span>
          </div>
        }
      />

      {/* 4 Permanent Prestige Currencies */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {currencies.map((c) => (
          <div key={c.name} className="min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[10.5px] font-medium text-[var(--text-secondary)]">{c.name}</span>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--accent-gold)]">
                +{formatCount(c.gain, state.settings)}
              </span>
            </div>
            <div className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-[var(--accent-champagne)] leading-tight">
              {formatCount(c.current, state.settings)}
            </div>
            <p className="text-[9.5px] text-[var(--text-muted)] leading-snug line-clamp-2">{c.purpose}</p>
          </div>
        ))}
      </section>

      {/* Mobile Workspace Switcher (< lg) */}
      <div className="grid grid-cols-3 gap-1 lg:hidden" role="tablist" aria-label="Prestige workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'ascend'}
          onClick={() => setMobilePane('ascend')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobilePane === 'ascend'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Ascension
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'orrery'}
          onClick={() => setMobilePane('orrery')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobilePane === 'orrery'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Magnitude Orrery
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'records'}
          onClick={() => setMobilePane('records')}
          className={'min-h-8 rounded-md border px-2 text-[10.5px] font-medium cursor-pointer truncate ' + (
            mobilePane === 'records'
              ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[var(--accent-champagne)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          )}
        >
          Impact &amp; History
        </button>
      </div>

      {/* Main Command Center Split */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 items-start">
        {/* Left: Celestial Magnitude Orrery */}
        <div className={'lg:col-span-5 ' + (mobilePane === 'orrery' ? 'block' : 'hidden lg:block')}>
          <PrestigeConstellationDiagram state={state} compact />
        </div>

        {/* Right: Requirements & CTA + Reset Impact / History */}
        <div className="lg:col-span-7 space-y-2.5">
          <section className={'rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5 ' + (mobilePane === 'ascend' ? 'block' : 'hidden lg:block')}>
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-sm font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Ascension Requirements
              </h2>
              <span className={'rounded border px-2 py-0.5 text-[9.5px] font-medium uppercase tracking-wider ' + (
                preview.eligible
                  ? 'border-[#D4AF37]/45 bg-[#D4AF37]/12 text-[#D4AF37]'
                  : 'border-white/[0.10] text-[var(--text-muted)]'
              )}>
                {preview.eligible ? 'Eligible' : 'Locked'}
              </span>
            </div>

            <RequirementList evaluation={preview.requirements} compact showProgress />

            <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-2 text-[11px] font-mono tabular-nums">
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">Revenue Multiplier</div>
                <div className="mt-0.5 text-[var(--text-primary)]">
                  {preview.currentRevMult.toFixed(2)}× →{' '}
                  <span className="font-semibold text-[var(--accent-gold-bright)]">{preview.projectedRevMult.toFixed(2)}×</span>
                </div>
              </div>
              <div className="rounded-md bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="font-sans text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">Click Multiplier</div>
                <div className="mt-0.5 text-[var(--text-primary)]">
                  {preview.currentClickMult.toFixed(2)}× →{' '}
                  <span className="font-semibold text-[var(--accent-gold-bright)]">{preview.projectedClickMult.toFixed(2)}×</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!preview.eligible}
              onClick={() => setConfirmOpen(true)}
              className={`w-full min-h-9 inline-flex items-center justify-center gap-2 rounded-md px-4 text-xs font-semibold transition-colors ${
                preview.eligible
                  ? 'bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] cursor-pointer'
                  : 'bg-white/[0.05] text-[var(--text-muted)] cursor-not-allowed'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{preview.eligible ? 'Prepare Ascension' : 'Requirements Not Met'}</span>
            </button>
          </section>

          <div className={mobilePane === 'records' ? 'block' : 'hidden lg:block'}>
            {impactAndHistoryPanel}
          </div>
        </div>
      </div>

      {/* Explicit Confirmation AlertDialog */}
      {confirmOpen && (
        <OverlayPortal>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
            role="presentation"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setConfirmOpen(false);
            }}
          >
            <div
              ref={dialogRef}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="ascend-modal-title"
              aria-describedby="ascend-modal-desc"
              tabIndex={-1}
              className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg bg-[var(--bg-surface)] border border-[#D4AF37]/45 p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <TriangleAlert className="w-5 h-5 text-[var(--accent-gold)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3
                    id="ascend-modal-title"
                    className="text-lg font-semibold text-[var(--accent-champagne)]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Confirm Ascension
                  </h3>
                  <p id="ascend-modal-desc" className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                    You will receive{' '}
                    <span className="font-mono text-[var(--accent-gold-bright)]">
                      +{formatCount(preview.earned.legacyPoints, state.settings)} Legacy Points
                    </span>{' '}
                    and boost your revenue multiplier from {preview.currentRevMult.toFixed(2)}× to{' '}
                    {preview.projectedRevMult.toFixed(2)}×.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-md px-4 py-2 text-xs font-medium border border-white/[0.12] text-[var(--text-secondary)] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAscend(true);
                    setConfirmOpen(false);
                  }}
                  className="rounded-md px-5 py-2 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] cursor-pointer"
                >
                  Confirm Ascension
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
