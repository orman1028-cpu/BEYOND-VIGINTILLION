import { ArrowRight, Package, Plus, Trash2, X } from 'lucide-react';
import type { IvxChainSnapshot, IvxStageNode } from '../../ivx/types';
import { HairlineDivider, StatusLED } from '../ui';

interface IvxContextInspectorProps {
  selectedStage: IvxStageNode | null;
  selectedChain: IvxChainSnapshot | null;
  onClose: () => void;
  onOrderChain?: (chainId: IvxChainSnapshot['id']) => void;
  onExpandChainStorage?: (chainId: IvxChainSnapshot['id']) => void;
  onLiquidateChain?: (chainId: IvxChainSnapshot['id']) => void;
  onNavigateSector?: (sectorId: NonNullable<IvxChainSnapshot['recommendedSectorId']>) => void;
}

export function IvxContextInspector({
  selectedStage,
  selectedChain,
  onClose,
  onOrderChain,
  onExpandChainStorage,
  onLiquidateChain,
  onNavigateSector,
}: IvxContextInspectorProps) {
  if (!selectedStage && !selectedChain) return null;

  return (
    <aside
      aria-label="Selected node inspector"
      className="border border-[var(--border-gold)] bg-[var(--bg-surface)] p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <StatusLED
            tone={selectedChain ? selectedChain.tone : selectedStage!.tone}
            label={selectedChain ? selectedChain.bottleneckLabel : `Stage ${selectedStage!.index}`}
            size="xs"
          />
          <h3
            className="text-sm font-semibold text-[var(--accent-gold-soft)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {selectedChain ? selectedChain.name : selectedStage!.title}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            {selectedChain ? `${selectedChain.productName} · Aggregate flow` : selectedStage!.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <HairlineDivider />

      {selectedStage && (
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Current reading</span>
            <span className="font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
              {selectedStage.metric}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">Relative load</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {Math.round(selectedStage.utilizationRatio * 100)}%
            </span>
          </div>
          <div className="h-1.5 bg-[var(--bg-inset)] border border-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent-gold)] origin-left"
              style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, selectedStage.utilizationRatio))})` }}
            />
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{selectedStage.note}</p>
          <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">
            Source: {selectedStage.sourcePath}
          </div>
        </div>
      )}

      {selectedChain && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {selectedChain.evidence.map((ev) => (
              <div key={ev.id} className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">{ev.label}</div>
                <div className="mt-1 font-mono tabular-nums text-xs font-semibold text-[var(--text-primary)]">
                  {ev.value}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {onOrderChain && (
              <button
                type="button"
                disabled={!selectedChain.canOrder}
                onClick={() => onOrderChain(selectedChain.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedChain.canOrder
                    ? 'bg-[var(--accent-gold)] text-[#000000] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                    : 'bg-white/[0.05] text-[var(--text-muted)] cursor-not-allowed'
                }`}
              >
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{selectedChain.procurementLabel}</span>
              </button>
            )}

            {selectedChain.active && onExpandChainStorage && (
              <button
                type="button"
                disabled={!selectedChain.canExpandStorage}
                onClick={() => onExpandChainStorage(selectedChain.id)}
                className={`inline-flex min-h-[34px] items-center gap-1.5 border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedChain.canExpandStorage
                    ? 'border-[var(--border-gold-strong)] text-[var(--accent-gold-soft)] hover:bg-[var(--accent-gold-muted)] cursor-pointer'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] cursor-not-allowed'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{selectedChain.storageUpgradeLabel}</span>
              </button>
            )}

            {selectedChain.active && selectedChain.canLiquidate && selectedChain.liquidateLabel && onLiquidateChain && (
              <button
                type="button"
                onClick={() => onLiquidateChain(selectedChain.id)}
                className="inline-flex min-h-[34px] items-center gap-1.5 border border-[var(--led-warning-border)] px-3 py-1.5 text-xs font-medium text-[var(--led-warning)] hover:bg-[var(--led-warning-bg)] whitespace-nowrap cursor-pointer transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{selectedChain.liquidateLabel}</span>
              </button>
            )}

            {selectedChain.recommendedSectorId && onNavigateSector && (
              <button
                type="button"
                onClick={() => onNavigateSector(selectedChain.recommendedSectorId!)}
                className="inline-flex min-h-[34px] items-center gap-1.5 border border-[var(--border-default)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-gold-soft)] whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>Open Linked Sector</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
