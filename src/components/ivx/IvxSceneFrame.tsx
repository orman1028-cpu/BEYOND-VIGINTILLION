import type { ReactNode } from 'react';
import { Eye, Layers, Sparkles } from 'lucide-react';
import { useSovereignAudio } from '../../audio/useSovereignAudio';
import type { IvxCapabilityProfile, IvxViewMode, IvxVisualSnapshot } from '../../ivx/types';
import { StatusLED } from '../ui';

interface IvxSceneFrameProps {
  snapshot: IvxVisualSnapshot;
  capabilities: IvxCapabilityProfile;
  viewMode: IvxViewMode;
  onViewModeChange: (mode: IvxViewMode) => void;
  onOpenEvidence: () => void;
  honestyLabel?: string;
  children: ReactNode;
  inspector?: ReactNode;
}

export function IvxSceneFrame({
  snapshot,
  capabilities,
  viewMode,
  onViewModeChange,
  onOpenEvidence,
  honestyLabel,
  children,
  inspector,
}: IvxSceneFrameProps) {
  const { playTileNav } = useSovereignAudio();
  return (
    <section
      aria-label={`${snapshot.title} visual stage`}
      className="hud-panel hud-brackets p-4 sm:p-5 space-y-4"
    >
      {/* Context Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusLED
              tone={snapshot.overallTone}
              label={
                snapshot.overallTone === 'critical'
                  ? 'Attention Required'
                  : snapshot.overallTone === 'warning'
                    ? 'Constrained'
                    : snapshot.overallTone === 'operational'
                      ? 'Operational'
                      : 'Standby'
              }
              size="xs"
            />
            <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
              {snapshot.worldTimeLabel}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{snapshot.summaryText}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Visual stage mode"
            className="inline-flex border border-[var(--border-default)] bg-[var(--bg-inset)]"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'interactive'}
              onPointerDown={() => playTileNav()}
              onClick={() => onViewModeChange('interactive')}
              className={`inline-flex min-h-[32px] items-center gap-1.5 px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                viewMode === 'interactive'
                  ? 'bg-[var(--accent-gold)] text-[#000000]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Interactive</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'schematic'}
              onPointerDown={() => playTileNav()}
              onClick={() => onViewModeChange('schematic')}
              className={`inline-flex min-h-[32px] items-center gap-1.5 px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                viewMode === 'schematic'
                  ? 'bg-[var(--accent-gold)] text-[#000000]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Schematic</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="ivx-open-evidence"
            onPointerDown={() => playTileNav()}
            onClick={onOpenEvidence}
            className="inline-flex min-h-[32px] items-center gap-1.5 border border-[var(--border-gold-strong)] bg-[var(--accent-gold-muted)] px-3 py-1 text-xs font-medium text-[var(--accent-gold-soft)] hover:bg-[var(--accent-gold)] hover:text-[#000000] whitespace-nowrap cursor-pointer transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Evidence</span>
          </button>
        </div>
      </div>

      {/* Main Visual Stage + Optional Inspector */}
      <div className={inspector ? 'grid grid-cols-1 xl:grid-cols-3 gap-4 items-start' : ''}>
        <div className={inspector ? 'xl:col-span-2 min-w-0' : 'min-w-0'}>{children}</div>
        {inspector && <div className="min-w-0">{inspector}</div>}
      </div>

      {/* Honest Scope & Capability Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)]">
        <p className="leading-relaxed">{honestyLabel ?? snapshot.dataHonestyNotice}</p>
        <span className="font-mono shrink-0 text-[10px]">
          Mode: {capabilities.performanceMode ? 'Performance' : capabilities.reducedMotion ? 'Reduced Motion' : 'Standard'}
        </span>
      </div>
    </section>
  );
}
