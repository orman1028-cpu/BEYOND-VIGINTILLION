import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Info, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useSovereignAudio } from '../../audio/useSovereignAudio';
import type { NavTab } from '../../engine/types';
import type { IvxAiContext, IvxAiMode, IvxProvenance } from '../../ivx/types';
import { HairlineDivider, OverlayPortal, StatusLED, useOverlayFocus } from '../ui';

interface IvxAiContextPanelProps {
  open: boolean;
  context: IvxAiContext;
  onClose: () => void;
  onNavigate?: (tab: NavTab) => void;
}

const MODES: readonly { id: IvxAiMode; label: string }[] = [
  { id: 'explain', label: 'Explain' },
  { id: 'diagnose', label: 'Diagnose' },
  { id: 'compare', label: 'Assumptions' },
  { id: 'recommend', label: 'Recommend' },
];

function formatEvidenceOrigin(provenance: IvxProvenance, sourcePath: string): string {
  const path = sourcePath.toLowerCase();
  if (path.startsWith('personalfinance')) return 'Personal Ledger';
  if (path.startsWith('state.banking') || path.startsWith('banking')) return 'Banking Registry';
  if (path.startsWith('career') || path.startsWith('state.career')) return 'Career Record';
  if (path.startsWith('freelancemarket')) return 'Freelance Escrow';
  if (path.startsWith('creatoreconomy')) return 'Creator Studio';
  if (path.startsWith('foundergifts')) return 'Founder Vault';
  if (path.startsWith('executiveinbox')) return 'Executive Mail';
  if (path.startsWith('corporate') || path.startsWith('economy.cash') || path.startsWith('economy.netincome')) {
    return 'Corporate Treasury';
  }
  if (path.startsWith('economy.supplychains')) return 'Supply Chain Engine';
  if (path.startsWith('economy.workforce') || path.startsWith('workforcemanagement')) return 'Workforce Telemetry';
  if (path.startsWith('research')) return 'R&D Telemetry';
  if (path.startsWith('capitalmarkets')) return 'Exchange Engine';
  if (path.startsWith('strategicadvisor')) return 'Strategic Advisor';

  if (provenance === 'engine-state') return 'Engine State';
  if (provenance === 'aggregate-simulation') return 'Aggregate Model';
  if (provenance === 'derived-summary') return 'Derived Summary';
  return 'Simulation Model';
}

export function IvxAiContextPanel({ open, context, onClose, onNavigate }: IvxAiContextPanelProps) {
  const [mode, setMode] = useState<IvxAiMode>('explain');
  const drawerRef = useRef<HTMLElement | null>(null);
  const { playTileNav } = useSovereignAudio();

  const entityKey = context.selectedEntity?.id ?? '';
  useEffect(() => {
    if (!open) {
      setMode('explain');
    }
  }, [open]);

  useEffect(() => {
    setMode('explain');
  }, [context.moduleId, entityKey]);

  useOverlayFocus({
    open,
    containerRef: drawerRef,
    onClose,
  });

  if (!open) return null;

  return (
    <OverlayPortal>
      <div
        className="fixed inset-0 z-[65] flex justify-end bg-black/72 backdrop-blur-[3px]"
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <aside
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ivx-evidence-title"
          tabIndex={-1}
          className="bv-ivx-evidence flex h-[100dvh] w-full max-w-md flex-col border-l border-[#D4AF37]/30 bg-[var(--bg-surface)] shadow-2xl focus:outline-none"
        >
          {/* Executive Header */}
          <div className="shrink-0 border-b border-[var(--border-subtle)] bg-[#1C1C1E] px-4 py-3.5 sm:px-5 sm:py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-gold)]">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Evidence &amp; Context Analysis</span>
                </div>
                <h2
                  id="ivx-evidence-title"
                  className="mt-1 truncate text-base font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {context.moduleTitle}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] text-[var(--text-secondary)]">
                  <span className="truncate">
                    {context.selectedEntity ? `Focused: ${context.selectedEntity.label}` : 'Module Snapshot'}
                  </span>
                  <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">{context.worldTimeLabel}</span>
                  <span className="border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--accent-gold-soft)]">
                    {context.macroLabel}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close evidence panel"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-transparent text-[var(--text-muted)] hover:border-[var(--border-gold)] hover:text-[var(--accent-champagne)] cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Analysis perspective"
            className="grid shrink-0 grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]"
          >
            {MODES.map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onPointerDown={() => playTileNav()}
                  onClick={() => setMode(tab.id)}
                  className={`min-h-[40px] border-b-2 px-1.5 text-[11px] sm:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent-gold)] bg-[#D4AF37]/10 text-[var(--accent-champagne)]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.02]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Scrollable Dossier Body */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
            {mode === 'explain' && (
              <section className="space-y-2.5" aria-label="Verified simulation facts">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    Verified Engine Facts
                  </h3>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {context.facts.length} signals
                  </span>
                </div>
                <div className="space-y-2">
                  {context.facts.map((fact) => (
                    <div
                      key={fact.id}
                      className="border border-white/[0.08] bg-[var(--bg-inset)] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[var(--text-secondary)] min-w-0 truncate">
                          {fact.label}
                        </span>
                        <StatusLED tone={fact.tone} label={fact.confidence} size="xs" />
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-champagne)]">
                          {fact.value}
                          {fact.unit ? <span className="text-xs font-normal text-[var(--text-muted)]"> {fact.unit}</span> : null}
                        </div>
                        <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--accent-gold)]">
                          {formatEvidenceOrigin(fact.provenance, fact.sourcePath)}
                        </span>
                      </div>
                      {fact.note && (
                        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{fact.note}</p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {mode === 'diagnose' && (
              <section className="space-y-4" aria-label="Calculations and data limitations">
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Deterministic Calculations</span>
                  </h3>
                  <ul className="space-y-2">
                    {context.calculations.map((calc, idx) => (
                      <li
                        key={idx}
                        className="border border-white/[0.08] bg-[var(--bg-inset)] p-3 text-xs leading-relaxed text-[var(--text-primary)]"
                      >
                        {calc}
                      </li>
                    ))}
                  </ul>
                </div>

                <HairlineDivider />

                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--led-warning)]">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unavailable Telemetry (Honest Gaps)</span>
                  </h3>
                  <ul className="space-y-2">
                    {context.missingData.map((gap, idx) => (
                      <li
                        key={idx}
                        className="border border-[var(--led-warning-border)] bg-[var(--led-warning-bg)] p-3 text-xs leading-relaxed text-[var(--text-primary)]"
                      >
                        {gap}
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {mode === 'compare' && (
              <section className="space-y-4" aria-label="Model assumptions and scope">
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <Info className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Explicit Modeling Assumptions</span>
                  </h3>
                  <ul className="space-y-2">
                    {context.assumptions.map((item, idx) => (
                      <li
                        key={idx}
                        className="border border-white/[0.08] bg-[var(--bg-inset)] p-3 text-xs leading-relaxed text-[var(--text-primary)]"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <HairlineDivider />

                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    <span>Accounting &amp; Simulation Boundaries</span>
                  </h3>
                  <div className="border border-[#D4AF37]/25 bg-[#D4AF37]/[0.04] p-3 space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <p>
                      Personal Savings and Corporate Treasury operate on strictly segregated double-entry accounts.
                    </p>
                    {context.missingData.length > 0 && (
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Scope note: {context.missingData[0]}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {mode === 'recommend' && (
              <section className="space-y-2.5" aria-label="Ranked strategic recommendations">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                    Advisory Proposals (Read-Only)
                  </h3>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {context.recommendations.length} active
                  </span>
                </div>
                {context.recommendations.length === 0 ? (
                  <div className="border border-white/[0.08] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-secondary)]">
                    No urgent bottlenecks detected for this module right now.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {context.recommendations.map((rec) => {
                      const canJump = Boolean(onNavigate && rec.target !== context.moduleId);
                      return (
                        <article
                          key={rec.id}
                          className={`border p-3.5 space-y-2 ${
                            rec.urgent
                              ? 'border-[var(--led-warning-border)] bg-[var(--led-warning-bg)]'
                              : 'border-white/[0.09] bg-[var(--bg-inset)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <StatusLED
                              tone={rec.urgent ? 'warning' : 'info'}
                              label={rec.category}
                              size="xs"
                            />
                            <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                              Score {rec.priorityScore}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-[var(--accent-champagne)]">
                            {rec.title}
                          </h4>
                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                            {rec.description}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              {rec.metrics.map((m) => (
                                <span
                                  key={m.label}
                                  className="border border-white/[0.1] bg-[var(--bg-surface)] px-2 py-0.5 font-mono tabular-nums text-[10px] text-[var(--text-primary)]"
                                >
                                  {m.label}: {m.value}
                                </span>
                              ))}
                            </div>
                            {canJump && (
                              <button
                                type="button"
                                onPointerDown={() => playTileNav()}
                                onClick={() => {
                                  onNavigate?.(rec.target);
                                  onClose();
                                }}
                                className="inline-flex min-h-[30px] items-center gap-1 border border-[#D4AF37]/45 bg-[#D4AF37]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/22 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <span>Open Module</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>

          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[#1C1C1E] px-4 py-2.5 text-[10.5px] leading-snug text-[var(--text-muted)]">
            {context.disclaimer}
          </div>
        </aside>
      </div>
    </OverlayPortal>
  );
}
