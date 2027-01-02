import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Compass, CornerDownLeft, Gem, Search, Sparkles, X, Zap } from 'lucide-react';
import { filterCommandItems, type CommandItem } from '../utils/uiLogic';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface CommandPaletteProps {
  open: boolean;
  items: readonly CommandItem[];
  onClose: () => void;
  onExecute: (item: CommandItem) => void;
}

export function CommandPalette({ open, items, onClose, onExecute }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => filterCommandItems(items, query), [items, query]);

  useOverlayFocus({
    open,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
    onClose,
    trapFocus: true,
    restoreFocus: true,
  });

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIdx(0);
  }, [open]);

  useEffect(() => {
    if (activeIdx >= filtered.length) {
      setActiveIdx(Math.max(0, filtered.length - 1));
    }
  }, [activeIdx, filtered.length]);

  if (!open) return null;

  const handleSelect = (item: CommandItem) => {
    onClose();
    onExecute(item);
  };

  return (
    <OverlayPortal>
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/80 px-4 pt-16 sm:pt-24"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <LuxuryGlassCard
        ref={dialogRef}
        variant="gold"
        brackets
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        tabIndex={-1}
        className="w-full max-w-xl shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--accent-gold)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((prev) => (prev + 1) % filtered.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (filtered.length > 0) setActiveIdx((prev) => (prev - 1 + filtered.length) % filtered.length);
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault();
                handleSelect(filtered[activeIdx]);
              }
            }}
            placeholder="Jump to module, sector, or action…"
            aria-label="Search commands, modules, and sectors"
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="border border-[var(--border-default)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]" role="listbox">
          {filtered.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <div className="text-xs font-medium text-[var(--text-primary)]">No matching destinations</div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Try searching for Research, Corporate, Food, Infrastructure, or Save.
              </p>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIdx;
              const Icon =
                item.group === 'Actions'
                  ? Zap
                  : item.group === 'Sectors'
                    ? Sparkles
                    : item.group === 'Research'
                      ? BookOpen
                      : item.group === 'Assets'
                        ? Gem
                        : Compass;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelect(item)}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[#D4AF37]/14 text-[var(--accent-champagne)]' : 'text-[var(--text-primary)] hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-[var(--accent-gold)]' : 'text-[var(--text-muted)]'}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium truncate">{item.title}</span>
                      <span className="block text-[10px] text-[var(--text-muted)] truncate">
                        {item.group} · {item.subtitle}
                      </span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <span className="border border-[var(--border-default)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                        {item.shortcut}
                      </span>
                    )}
                    {selected ? (
                      <CornerDownLeft className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-inset)] px-4 py-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ to select · Enter to navigate</span>
          <span className="font-mono tabular-nums">{filtered.length} commands</span>
        </div>
      </LuxuryGlassCard>
    </div>
    </OverlayPortal>
  );
}
