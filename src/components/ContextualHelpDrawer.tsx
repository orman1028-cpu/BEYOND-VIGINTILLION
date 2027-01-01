import { useRef } from 'react';
import { BookOpen, Compass, X } from 'lucide-react';
import type { NavTab } from '../engine/types';
import { StatusLED } from './ui/StatusLED';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { OverlayPortal } from './ui/OverlayPortal';

interface ContextualHelpDrawerProps {
  open: boolean;
  activeTab: NavTab;
  onClose: () => void;
  onStartTour: () => void;
}

interface HelpTopic {
  id: string;
  tabs: NavTab[];
  title: string;
  summary: string;
  points: string[];
}

const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: 'core',
    tabs: ['dashboard', 'industries', 'upgrades', 'expansion'],
    title: 'Wealth Core, DAG Sectors & Upgrades',
    summary:
      'Every sector unlocks strictly via deterministic prerequisites (AND logic) and feeds downstream synergies.',
    points: [
      'Click the Wealth Core or press Space for instant cash; Upgrades & R&D unlock autonomous Auto Core clicks.',
      'Exceeding a business branch capacity reduces marginal efficiency to 40% until you open another branch.',
      'Industry levels boost upstream/downstream sectors permanently within the current Ascension run.',
    ],
  },
  {
    id: 'taxonomy',
    tabs: ['taxonomy'],
    title: 'Global Strategy & Taxonomy Lab',
    summary:
      'Steer your empire posture with Corporate Doctrines, KBLI 2025 compliance audits, and Strategic Mandates.',
    points: [
      'Activate 1 Corporate Doctrine once unlocked to focus revenue and expense efficiency on key industry clusters.',
      'Certify KBLI 2025 Portfolio Audits to cut recurring regulatory assurance costs by −8% and boost valuation +3% each.',
      'Claim Strategic Mandates for treasury cash grants and permanent +2% compounding global revenue, then model M→J targets.',
    ],
  },
  {
    id: 'operations',
    tabs: ['operations', 'empire'],
    title: '4-Stage Supply Chain & Workforce',
    summary:
      'Physical supply chains simulate real flow: Production → Warehouse → Logistics → Retail Sales.',
    points: [
      'If a chain shows "No Retail" or "Warehouse Full", build retail outlets, expand storage, or clear surplus inventory.',
      'Staffing recruitment depends on working-age population and education tiers (Basic, Vocational, Tertiary, Advanced).',
      'Sector Holding Consolidation (+18% Revenue, -8% Expenses) unlocks once a sector has 2+ companies and Industry Lv 5+.',
    ],
  },
  {
    id: 'corporate',
    tabs: ['corporate'],
    title: 'Corporate Finance, DRIP & Leverage',
    summary:
      'Allocate treasury reserves into yield instruments, manage debt leverage, and execute M&A.',
    points: [
      'Turning DRIP ON compounds Treasury yields directly into investment holdings rather than liquid cash.',
      'Turn DRIP OFF during an operating deficit so Treasury yields cover expenses in liquid cash.',
      'Debt-to-Asset ratios into BB or D ratings add interest rate premiums on credit facilities.',
    ],
  },
  {
    id: 'infrastructure',
    tabs: ['infrastructure'],
    title: 'Essential Infrastructure & Demographics',
    summary:
      'Activating Essential Infrastructure links utility reliability (electricity, water, connectivity, health) to business continuity.',
    points: [
      'Public facilities draw from the Public Infrastructure Budget, funded by taxes or cash transfers.',
      'High household welfare drives positive population growth and increases customer demand multipliers.',
      'Private facilities incur corporate OPEX & depreciation, while public facilities protect cash flow.',
    ],
  },
  {
    id: 'research',
    tabs: ['research'],
    title: 'Research & Development (R&D)',
    summary:
      'Labs consume electricity, clean water, connectivity, qualified personnel, and procured industrial materials.',
    points: [
      'Commission Basic, Advanced, or Quantum Labs, then procure materials from active industrial suppliers.',
      'Only one technology project advances at a time; progress continues deterministically even offline.',
      'Auto Core tiers 2, 6, and 20 clicks/sec are researched through the Wealth Core R&D branch.',
    ],
  },
  {
    id: 'prestige',
    tabs: ['prestige', 'achievements', 'statistics', 'leaderboard', 'settings'],
    title: 'Prestige, Rival League & Data Integrity',
    summary:
      'Ascend to convert milestone wealth into permanent sovereign multipliers while keeping achievements and history.',
    points: [
      'Legacy Points (10¹²+), Cosmic Tokens (10²¹+), Infinity Shards (10⁶³+), and Transcendence Energy (10¹⁰⁰+) never reset.',
      'The Global Empire Ranking compares your 7-dimension Empire Power Rating (EPR) against 8 autonomous local AI rivals.',
      'Use Settings → Backup & Restore to export checksum-verified BV1 snapshots across devices.',
    ],
  },
];

export function ContextualHelpDrawer({
  open,
  activeTab,
  onClose,
  onStartTour,
}: ContextualHelpDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);

  useOverlayFocus({
    open,
    containerRef: drawerRef,
    onClose,
    trapFocus: true,
    restoreFocus: true,
  });

  if (!open) return null;

  const activeTopic =
    HELP_TOPICS.find((topic) => topic.tabs.includes(activeTab)) ?? HELP_TOPICS[0];

  return (
    <OverlayPortal>
    <div
      className="fixed inset-0 z-[85] flex justify-end bg-black/75"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label="Empire Field Manual"
        tabIndex={-1}
        className="w-full max-w-lg h-full bg-[var(--bg-surface)] border-l border-[var(--border-gold)] flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <div>
              <h2
                className="text-base font-semibold text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Empire Field Manual
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Contextual mechanics reference · Shortcut: Cmd/Ctrl + K for Quick Jump
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close field manual"
            className="inline-flex h-11 w-11 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="hud-brackets border border-[var(--border-gold)] bg-[#D4AF37]/[0.05] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--accent-champagne)]">Interactive Walkthrough</div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Step through the core HUD controls with live spotlight coach marks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartTour();
              }}
              className="inline-flex items-center gap-1.5 bg-[var(--accent-gold)] px-3.5 py-2 text-xs font-semibold text-[#000000] hover:bg-[var(--accent-gold-bright)] shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Launch Tour</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {HELP_TOPICS.map((topic) => {
              const isContextual = topic.id === activeTopic.id;
              return (
                <details
                  key={topic.id}
                  open={isContextual}
                  className={`border bg-[var(--bg-inset)] p-4 ${
                    isContextual ? 'border-[var(--border-gold)]' : 'border-[var(--border-subtle)]'
                  }`}
                >
                  <summary className="cursor-pointer select-none list-none flex items-center justify-between gap-2 text-xs font-semibold text-[var(--accent-champagne)]">
                    <span>{topic.title}</span>
                    {isContextual ? (
                      <StatusLED tone="info" label="Current view" showIcon={false} />
                    ) : (
                      <span className="text-[10px] font-normal text-[var(--accent-gold)]">
                        Expand
                      </span>
                    )}
                  </summary>
                  <div className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed">{topic.summary}</p>
                    <ul className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                      {topic.points.map((pt) => (
                        <li key={pt}>· {pt}</li>
                      ))}
                    </ul>
                  </div>
                </details>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
    </OverlayPortal>
  );
}
