import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  Compass,
  Layers,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { gt, ZERO } from '../engine/bigNum';
import { SECTOR_MAP } from '../engine/data/industries';
import {
  DEFAULT_SAAS_MODEL,
  DEFAULT_SERVICE_MODEL,
  EMPIRICAL_SECTOR_GAP_MATRIX,
  FOUR_FATAL_TRAPS,
  ISIC_CATEGORIES,
  KBLI_AUDIT_SCENARIOS,
  MODERN_BUSINESS_MODELS,
  TIER_ENTRY_LADDER,
  TRIFECTA_SUBSECTORS,
  evaluateExecutionChecklist,
  findCrossoverMonth,
  runHybridLadderSimulation,
  simulateUnitEconomics,
  type HorizonKey,
  type IsicCategoryDef,
  type UnitEconomicsParams,
} from '../engine/globalTaxonomy';
import { evaluateStrategyLabStatus } from '../engine/strategyLab';
import type {
  EconomicSummary,
  GameState,
  NavTab,
  SectorId,
  StrategyAuditId,
  StrategyDoctrineId,
  StrategyMandateId,
} from '../engine/types';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';
import { formatMoney } from '../utils/format';

interface GlobalTaxonomyViewProps {
  state: GameState;
  economy: EconomicSummary;
  onNavigate?: (tab: NavTab) => void;
  onNavigateEmpireSector?: (sectorId: SectorId) => void;
  onSetDoctrine?: (doctrineId: StrategyDoctrineId) => void;
  onCertifyAudit?: (auditId: StrategyAuditId) => void;
  onClaimMandate?: (mandateId: StrategyMandateId) => void;
  onSaveHybridTarget?: (targetPct: number) => void;
}

type LabTabId = 'doctrines' | 'audits_bep' | 'taxonomy_scarcity';

const HORIZON_LABELS: Record<HorizonKey, string> = {
  '2026': '2026',
  '2026-2030': '2026–30',
  '2030-2050': '2030–50',
  beyond: 'Beyond / ∞',
};

function formatIdrCompact(amount: number): string {
  const sign = amount < 0 ? '−' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}M`;
  }
  return `${sign}Rp ${Math.round(abs).toLocaleString('en-US')}`;
}

function tierColor(delta: number): string {
  if (delta >= 2) return '#E8C875';
  if (delta === 1) return '#D4AF37';
  if (delta === 0) return '#A1A1AA';
  if (delta === -1) return '#A88932';
  return '#FFFFFF';
}

function tierDeltaLabel(delta: number): string {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return '0';
}

function PolarityScatterChart({
  categories,
  codeMode,
  selectedCode,
  onSelect,
}: {
  categories: ReadonlyArray<IsicCategoryDef>;
  codeMode: '2020' | '2025';
  selectedCode: string;
  onSelect: (code: string) => void;
}) {
  const W = 680;
  const H = 310;
  const padL = 56;
  const padR = 28;
  const padT = 26;
  const padB = 46;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const xPos = (cat: IsicCategoryDef) => {
    const manualX: Record<string, number> = {
      U: 0.78, V: 0.94, P: 1.24, E: 1.02,
      S: 1.66, Q: 2.08, R: 1.88, B: 1.80, D: 2.18,
      O: 2.74, T: 2.98, H: 2.66, N: 3.06, M: 2.78, K: 3.10, L: 3.24, J: 3.46,
      F: 3.68, G: 3.86, C: 3.94, I: 4.10, A: 4.22,
    };
    const val = manualX[cat.code2020] ?? cat.popularityTier;
    return padL + ((val - 0.5) / 4) * innerW;
  };
  const yPos = (cat: IsicCategoryDef) => {
    const manualY: Record<string, number> = {
      U: 0.90, V: 1.06, P: 0.98, E: 2.06,
      S: 1.88, Q: 2.02, R: 2.92, B: 4.02, D: 3.92,
      O: 2.02, T: 1.12, H: 2.86, N: 3.06, M: 3.96, K: 4.08, L: 3.88, J: 3.72,
      F: 1.84, G: 2.06, C: 2.96, I: 2.14, A: 1.08,
    };
    const val = manualY[cat.code2020] ?? cat.valueTier;
    return padT + innerH - ((val - 0.5) / 4) * innerH;
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2
            className="text-sm font-semibold text-[var(--accent-champagne)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Popularity vs Value Inversion Matrix
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Click any node to inspect {codeMode === '2025' ? 'KBLI 2025 (A–V)' : 'ISIC Rev. 4 / KBLI 2020 (A–U)'} structural dynamics and your Empire exposure.
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#E8C875]" />
            +2 Up
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#D4AF37]" />
            +1 Up
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 inline-block bg-[#FFFFFF]" />
            −2/−3 Squeeze
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[520px] h-auto select-none"
        role="img"
        aria-label="Popularity versus economic value scatter matrix for 21 ISIC categories"
      >
        <rect x={padL} y={padT} width={innerW} height={innerH} fill="#1C1C1E" stroke="rgba(255,255,255,0.08)" />

        {[1, 2, 3, 4].map((t) => {
          const x = padL + ((t - 0.5) / 4) * innerW;
          const y = padT + innerH - ((t - 0.5) / 4) * innerH;
          return (
            <g key={t}>
              <line x1={x} y1={padT} x2={x} y2={padT + innerH} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
              <line x1={padL} y1={y} x2={padL + innerW} y2={y} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
              <text x={x} y={padT + innerH + 18} textAnchor="middle" fill="#71717A" fontSize="11" fontFamily="monospace">
                Pop T{t}
              </text>
              <text x={padL - 10} y={y + 4} textAnchor="end" fill="#71717A" fontSize="11" fontFamily="monospace">
                Val T{t}
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          y1={padT + innerH}
          x2={padL + innerW}
          y2={padT}
          stroke="rgba(212,175,55,0.28)"
          strokeDasharray="6 4"
        />
        <text x={padL + 10} y={padT - 8} fill="#D4AF37" fontSize="9.5" fontFamily="monospace">
          HIGH VALUE · LOW CROWDING (D, B, K, L, E)
        </text>
        <text x={padL + innerW - 10} y={padT - 8} textAnchor="end" fill="#FFFFFF" fontSize="9.5" fontFamily="monospace">
          CROWDED · SQUEEZE (A, G, F, I)
        </text>

        {categories.map((cat) => {
          const cx = xPos(cat);
          const cy = yPos(cat);
          const isSelected = cat.code2020 === selectedCode;
          const color = tierColor(cat.tierDelta);
          const displayCode = codeMode === '2025' ? cat.code2025 : cat.code2020;
          const r = displayCode.length > 2 ? 13 : 11.5;

          return (
            <g
              key={cat.code2020}
              onClick={() => onSelect(cat.code2020)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${cat.englishName} (${displayCode})`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(cat.code2020);
                }
              }}
            >
              {isSelected && (
                <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="#E8C875" strokeWidth={1.6} opacity={0.85} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? r + 1.5 : r}
                fill="#101114"
                stroke={color}
                strokeWidth={isSelected ? 2.4 : 1.7}
              />
              <text
                x={cx}
                y={cy + 3.5}
                textAnchor="middle"
                fill={isSelected ? '#E8C875' : color}
                fontSize={displayCode.length > 1 ? '8' : '10.5'}
                fontWeight="700"
                fontFamily="monospace"
              >
                {displayCode}
              </text>
            </g>
          );
        })}

        <text x={padL + innerW / 2} y={H - 8} textAnchor="middle" fill="#A1A1AA" fontSize="11">
          Popularity Tier (Bottom-Up: T1 Rare → T4 Most Crowded)
        </text>
      </svg>
    </div>
  );
}

function CashCurveSvg({
  servicePoints,
  saasPoints,
  hybridPoints,
  showHybrid,
  crossoverMonth,
}: {
  servicePoints: ReadonlyArray<{ month: number; cumulativeCashIdr: number; monthlyNetProfitIdr: number }>;
  saasPoints: ReadonlyArray<{ month: number; cumulativeCashIdr: number; monthlyNetProfitIdr: number }>;
  hybridPoints: ReadonlyArray<{ month: number; combinedCashIdr: number }>;
  showHybrid: boolean;
  crossoverMonth: number | null;
}) {
  const W = 720;
  const H = 290;
  const padL = 72;
  const padR = 24;
  const padT = 24;
  const padB = 38;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const maxMonth = Math.max(servicePoints.length - 1, saasPoints.length - 1, 1);
  const allVals: number[] = [0];
  servicePoints.forEach((p) => allVals.push(p.cumulativeCashIdr));
  saasPoints.forEach((p) => allVals.push(p.cumulativeCashIdr));
  if (showHybrid) {
    hybridPoints.forEach((p) => allVals.push(p.combinedCashIdr));
  }

  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const minVal = rawMin * 1.1;
  const maxVal = Math.max(rawMax * 1.1, 1_000_000_000);
  const span = Math.max(1, maxVal - minVal);

  const x = (m: number) => padL + (m / maxMonth) * innerW;
  const y = (v: number) => padT + innerH - ((v - minVal) / span) * innerH;

  const makePath = (pts: ReadonlyArray<{ month: number; val: number }>) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.month).toFixed(1)},${y(p.val).toFixed(1)}`).join(' ');

  const servicePath = makePath(servicePoints.map((p) => ({ month: p.month, val: p.cumulativeCashIdr })));
  const saasPath = makePath(saasPoints.map((p) => ({ month: p.month, val: p.cumulativeCashIdr })));
  const hybridPath = makePath(hybridPoints.map((p) => ({ month: p.month, val: p.combinedCashIdr })));

  const zeroY = y(0);
  const ticks = [minVal, minVal * 0.5, 0, maxVal * 0.5, maxVal];

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3
            className="text-sm font-semibold text-[var(--accent-champagne)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            72-Month Cumulative Cash J-Curve
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Includes full founder salary &amp; monthly churn replacement CAC.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-gold)]">
            <span className="w-3 h-0.5 bg-[#D4AF37] inline-block" />
            Model A: Jasa (M)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#FFFFFF]">
            <span className="w-3 h-0.5 bg-[#FFFFFF] inline-block" />
            Model B: SaaS (J)
          </span>
          {showHybrid && (
            <span className="inline-flex items-center gap-1.5 text-[#E8C875]">
              <span className="w-3 h-0.5 bg-[#E8C875] inline-block" />
              Hybrid M→J
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full min-w-[540px] h-auto"
        role="img"
        aria-label="72-month cumulative cash curve comparing Jasa Retainer, SaaS B2B, and Hybrid ladder"
      >
        <rect x={padL} y={padT} width={innerW} height={innerH} fill="#1C1C1E" stroke="rgba(255,255,255,0.08)" />

        {ticks.map((val, idx) => {
          const ty = y(val);
          const isZero = Math.abs(val) < 1;
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={ty}
                x2={padL + innerW}
                y2={ty}
                stroke={isZero ? 'rgba(245,230,196,0.38)' : 'rgba(255,255,255,0.06)'}
                strokeDasharray={isZero ? 'none' : '3 4'}
              />
              <text
                x={padL - 8}
                y={ty + 3.5}
                textAnchor="end"
                fill={isZero ? '#E8C875' : '#71717A'}
                fontSize="10"
                fontFamily="monospace"
              >
                {formatIdrCompact(val)}
              </text>
            </g>
          );
        })}

        {[0, 12, 24, 34, 48, 60, 72].filter((m) => m <= maxMonth).map((m) => (
          <g key={m}>
            <line
              x1={x(m)}
              y1={padT}
              x2={x(m)}
              y2={padT + innerH}
              stroke="rgba(255,255,255,0.05)"
            />
            <text x={x(m)} y={padT + innerH + 16} textAnchor="middle" fill="#71717A" fontSize="10" fontFamily="monospace">
              M{m}
            </text>
          </g>
        ))}

        {crossoverMonth !== null && crossoverMonth <= maxMonth && (
          <g>
            <line
              x1={x(crossoverMonth)}
              y1={padT}
              x2={x(crossoverMonth)}
              y2={padT + innerH}
              stroke="rgba(255,255,255,0.45)"
              strokeDasharray="4 3"
            />
            <text
              x={x(crossoverMonth) + 4}
              y={padT + 14}
              fill="#FFFFFF"
              fontSize="9.5"
              fontFamily="monospace"
            >
              Profit cross M{crossoverMonth}
            </text>
          </g>
        )}

        <line x1={padL} y1={zeroY} x2={padL + innerW} y2={zeroY} stroke="rgba(245,230,196,0.4)" />

        <path d={servicePath} fill="none" stroke="#D4AF37" strokeWidth="2.4" />
        <path d={saasPath} fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
        {showHybrid && (
          <path d={hybridPath} fill="none" stroke="#E8C875" strokeWidth="2.2" strokeDasharray="6 3" />
        )}

        <text x={padL + innerW / 2} y={H - 6} textAnchor="middle" fill="#A1A1AA" fontSize="10.5">
          Operating Horizon (Months)
        </text>
      </svg>
    </div>
  );
}

export function GlobalTaxonomyView({
  state,
  economy,
  onNavigate,
  onNavigateEmpireSector,
  onSetDoctrine,
  onCertifyAudit,
  onClaimMandate,
  onSaveHybridTarget,
}: GlobalTaxonomyViewProps) {
  const [activeTab, setActiveTab] = useState<LabTabId>('doctrines');
  const [codeMode, setCodeMode] = useState<'2020' | '2025'>('2025');
  const [selectedCode, setSelectedCode] = useState<string>('J');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'mapped' | 'missing'>('all');

  const [serviceParams, setServiceParams] = useState<UnitEconomicsParams>(DEFAULT_SERVICE_MODEL);
  const [saasParams, setSaasParams] = useState<UnitEconomicsParams>(DEFAULT_SAAS_MODEL);
  const [showHybrid, setShowHybrid] = useState<boolean>(true);

  const report = useMemo(() => evaluateStrategyLabStatus(state, economy), [state, economy]);
  const savedTargetPct = report.state.hybridReinvestTargetPct;
  const [hybridAllocationPct, setHybridAllocationPct] = useState<number>(savedTargetPct);

  useEffect(() => {
    setHybridAllocationPct(savedTargetPct);
  }, [savedTargetPct]);

  const [selectedAuditId, setSelectedAuditId] = useState<string>(KBLI_AUDIT_SCENARIOS[1].id);

  const selectedCategory = useMemo(
    () => ISIC_CATEGORIES.find((c) => c.code2020 === selectedCode) ?? ISIC_CATEGORIES[0],
    [selectedCode]
  );

  const filteredCategories = useMemo(() => {
    if (categoryFilter === 'mapped') return ISIC_CATEGORIES.filter((c) => c.gameSectorIds.length > 0);
    if (categoryFilter === 'missing') {
      return ISIC_CATEGORIES.filter((c) => c.gameSectorIds.length === 0 && c.capitalIntensity !== 'non-commercial');
    }
    return ISIC_CATEGORIES;
  }, [categoryFilter]);

  const serviceSim = useMemo(() => simulateUnitEconomics(serviceParams), [serviceParams]);
  const saasSim = useMemo(() => simulateUnitEconomics(saasParams), [saasParams]);
  const hybridSim = useMemo(
    () => runHybridLadderSimulation(serviceParams, saasParams, hybridAllocationPct),
    [serviceParams, saasParams, hybridAllocationPct]
  );
  const profitCrossover = useMemo(
    () => findCrossoverMonth(serviceSim.points, saasSim.points, 'monthlyNetProfitIdr'),
    [serviceSim.points, saasSim.points]
  );
  const cashCrossover = useMemo(
    () => findCrossoverMonth(serviceSim.points, saasSim.points, 'cumulativeCashIdr'),
    [serviceSim.points, saasSim.points]
  );

  const checklist = useMemo(() => evaluateExecutionChecklist(state, economy), [state, economy]);
  const completedSteps = checklist.filter((item) => item.completed).length;

  const selectedAudit = useMemo(
    () => KBLI_AUDIT_SCENARIOS.find((s) => s.id === selectedAuditId) ?? KBLI_AUDIT_SCENARIOS[0],
    [selectedAuditId]
  );

  const jumpToSector = (sectorId: SectorId) => {
    if (onNavigateEmpireSector) {
      onNavigateEmpireSector(sectorId);
    } else if (onNavigate) {
      onNavigate('empire');
    }
  };

  const assuranceCutPct = Math.round(report.modifiers.assuranceDiscount * 100);
  const valuationLiftPct = Math.round((report.modifiers.valuationMult - 1) * 100);
  const globalRevLiftPct = Math.round((report.modifiers.globalRevMult - 1) * 100);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <ModuleBanner
        imageSrc={VISUAL_ASSETS.taxonomyStrategyHall}
        imageAlt="Tiered dark basalt archive pavilion with brass compass floor inlay beneath a warm golden skylight"
        kicker="Corporate Strategy Engine · KBLI 2025 · 2050 Horizon"
        title="Global Strategy & Taxonomy Lab"
        description="Activate a Corporate Doctrine to steer sector multipliers, certify KBLI 2025 compliance audits to slash regulatory drag, and claim Strategic Mandates as your empire scales."
        objectPosition="66% 52%"
        rightSlot={
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 shrink-0 font-mono tabular-nums text-xs">
            <div className="col-span-2 sm:col-span-1 rounded-md border border-[rgba(212,175,55,0.28)] bg-[rgba(16,17,20,0.9)] px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Active Doctrine</div>
              <div className="text-[var(--accent-gold-bright)] font-semibold mt-0.5 truncate sm:max-w-[190px]">
                {report.modifiers.activeDoctrineDef?.name ?? 'None Assigned'}
              </div>
            </div>
            <div className="rounded-md border border-[rgba(212,175,55,0.28)] bg-[rgba(16,17,20,0.9)] px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Compliance</div>
              <div className="text-[var(--accent-champagne)] font-semibold mt-0.5">
                {report.modifiers.compliancePct}% ({report.certifiedAuditCount}/{report.audits.length})
              </div>
            </div>
            <div className="rounded-md border border-[rgba(212,175,55,0.28)] bg-[rgba(16,17,20,0.9)] px-3 py-2 backdrop-blur-sm">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Assurance / Val</div>
              <div className="text-[#E8C875] font-semibold mt-0.5">
                −{assuranceCutPct}% · +{valuationLiftPct}%
              </div>
            </div>
          </div>
        }
      />

      {/* Plain-Language Onboarding & Live Portfolio Concentration Bar */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 bg-[var(--bg-surface)] border border-[#D4AF37]/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[var(--accent-gold)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>How Strategy Lab Powers Your Empire</span>
            </div>
            <span className="text-[11px] font-mono text-[var(--text-secondary)]">
              Global Boost: <strong className="text-[#E8C875]">+{globalRevLiftPct}% Rev</strong>
              {report.modifiers.clickMult > 1 && (
                <> · <strong className="text-[var(--accent-gold-bright)]">+{Math.round((report.modifiers.clickMult - 1) * 100)}% Click</strong></>
              )}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="bg-[var(--bg-inset)] border border-white/[0.06] p-3">
              <div className="font-mono text-[10px] text-[var(--accent-gold-bright)] uppercase">1 · Choose Doctrine</div>
              <div className="text-[var(--text-primary)] font-medium mt-0.5">Set Empire Stance</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Free switch anytime once unlocked. Focuses revenue &amp; cost efficiency on target sectors.
              </p>
            </div>
            <div className="bg-[var(--bg-inset)] border border-white/[0.06] p-3">
              <div className="font-mono text-[10px] text-[var(--accent-gold-bright)] uppercase">2 · Certify Audits</div>
              <div className="text-[var(--text-primary)] font-medium mt-0.5">Cut Regulatory Drag</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Each KBLI 2025 check permanently cuts assurance overhead by −8% &amp; lifts valuation +3%.
              </p>
            </div>
            <div className="bg-[var(--bg-inset)] border border-white/[0.06] p-3">
              <div className="font-mono text-[10px] text-[var(--accent-gold-bright)] uppercase">3 · Claim Mandates</div>
              <div className="text-[var(--text-primary)] font-medium mt-0.5">Compound Global Rev</div>
              <p className="text-[11px] text-[var(--text-secondary)] mt-1">
                Hit multi-sector milestones for treasury cash grants and permanent +2% global revenue each.
              </p>
            </div>
          </div>
        </div>

        {/* Live Portfolio Risk / Action Card */}
        <aside className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between gap-3">
          {economy.totalBusinessesOwned === 0 ? (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#E8C875] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pre-Operating Stage (Tahap 0)</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Acquire your first company in Food &amp; Beverage ($15) to unlock your starter Doctrine and your first KBLI Audit.
                </p>
              </div>
              <button
                type="button"
                onClick={() => jumpToSector('food')}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#D4AF37] text-[#000000] font-semibold text-xs px-3.5 py-2.5 hover:bg-[#E8C875] transition-colors cursor-pointer"
              >
                <span>Open Food Sector</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          ) : report.portfolioConcentration.singlePointRisk ? (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#E8C875] flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Single-Sector Concentration</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  <strong className="text-[var(--accent-champagne)]">100%</strong> of operating revenue depends on{' '}
                  <strong className="text-[var(--accent-gold-bright)]">{report.portfolioConcentration.topSectorName}</strong>. Expand into a 2nd sector to mitigate cycle risk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate?.('industries')}
                className="w-full inline-flex items-center justify-center gap-2 border border-[#D4AF37]/50 text-[var(--accent-gold-bright)] font-semibold text-xs px-3.5 py-2 hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
              >
                <span>Diversify Sectors</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#D4AF37] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Diversified Portfolio Telemetry</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  Top anchor: <strong className="text-[var(--accent-champagne)]">{report.portfolioConcentration.topSectorName}</strong> ({report.portfolioConcentration.topSharePct}% of revenue across {economy.activeSectorCount} sectors).
                </p>
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono border-t border-white/[0.06] pt-2 text-[var(--text-secondary)]">
                <span>Checklist Gate</span>
                <span className="text-[var(--accent-gold-bright)] font-semibold">{completedSteps} / {checklist.length} Complete</span>
              </div>
            </>
          )}
        </aside>
      </section>

      {/* Primary 3 Sub-tabs */}
      <nav aria-label="Global Strategy Lab sections" className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('doctrines')}
          className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer border inline-flex items-center gap-2 ${
            activeTab === 'doctrines'
              ? 'bg-[#D4AF37] text-[#000000] border-[#D4AF37] font-semibold'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#D4AF37]/40 hover:text-[var(--accent-champagne)]'
          }`}
        >
          <span>Doctrine &amp; Mandates</span>
          {report.claimableMandateCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                activeTab === 'doctrines' ? 'bg-[var(--bg-inset)] text-[var(--accent-gold-bright)]' : 'bg-[#D4AF37]/20 text-[#E8C875]'
              }`}
            >
              {report.claimableMandateCount} READY
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('audits_bep')}
          className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer border inline-flex items-center gap-2 ${
            activeTab === 'audits_bep'
              ? 'bg-[#D4AF37] text-[#000000] border-[#D4AF37] font-semibold'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#D4AF37]/40 hover:text-[var(--accent-champagne)]'
          }`}
        >
          <span>KBLI Audit &amp; BEP Sim</span>
          {report.readyAuditCount > 0 && (
            <span
              className={`px-1.5 py-0.5 text-[10px] font-mono font-bold ${
                activeTab === 'audits_bep' ? 'bg-[var(--bg-inset)] text-[var(--accent-gold-bright)]' : 'bg-[#D4AF37]/20 text-[var(--accent-gold-bright)]'
              }`}
            >
              {report.readyAuditCount} AUDIT
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('taxonomy_scarcity')}
          className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer border ${
            activeTab === 'taxonomy_scarcity'
              ? 'bg-[#D4AF37] text-[#000000] border-[#D4AF37] font-semibold'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#D4AF37]/40 hover:text-[var(--accent-champagne)]'
          }`}
        >
          Taxonomy &amp; 2050 Scarcity
        </button>
      </nav>

      {/* ==================== TAB 1: DOCTRINE & MANDATES ==================== */}
      {activeTab === 'doctrines' && (
        <section className="space-y-8">
          {/* Corporate Strategy Doctrines */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-semibold text-[var(--accent-champagne)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Corporate Strategy Doctrines
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Switch active strategic posture for free once unlocked to shape sector revenue, costs, and contraction resilience.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[var(--text-secondary)]">
                1 Active Posture at a Time
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.doctrines.map((item) => {
                const { def, active, unlocked, requirementText, summaryBadges } = item;
                return (
                  <article
                    key={def.id}
                    className={`bg-[var(--bg-surface)] border p-5 flex flex-col justify-between gap-4 transition-colors ${
                      active
                        ? 'border-[#D4AF37]/70 bg-[#D4AF37]/[0.05]'
                        : unlocked
                          ? 'border-[#D4AF37]/35'
                          : 'border-[var(--border-subtle)] opacity-85'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--accent-gold)]">
                            {def.tierLabel}
                          </div>
                          <h3
                            className="mt-0.5 text-base font-semibold text-[var(--accent-champagne)]"
                            style={{ fontFamily: 'var(--font-display)' }}
                          >
                            {def.name}
                          </h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono font-semibold border shrink-0 ${
                            active
                              ? 'border-[#D4AF37]/70 bg-[#D4AF37]/15 text-[#E8C875]'
                              : unlocked
                                ? 'border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[var(--accent-gold-bright)]'
                                : 'border-white/15 bg-white/[0.03] text-[var(--text-secondary)]'
                          }`}
                        >
                          {active ? 'ACTIVE' : unlocked ? 'READY' : 'LOCKED'}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-[var(--text-primary)]">{def.tagline}</p>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{def.description}</p>

                      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                        {summaryBadges.map((badge) => (
                          <span
                            key={badge}
                            className="px-2 py-0.5 border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-gold-bright)]"
                          >
                            {badge}
                          </span>
                        ))}
                      </div>

                      <div className="text-[11px] text-[var(--text-secondary)]">
                        <span className="text-[var(--text-muted)]">Focus Sectors: </span>
                        {def.focusSectorIds.map((sId) => SECTOR_MAP[sId]?.shortName ?? sId).join(' · ')}
                      </div>
                    </div>

                    <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
                      <div className={`text-[11px] font-mono ${unlocked ? 'text-[#D4AF37]' : 'text-[#A88932]'}`}>
                        {requirementText}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {active ? (
                          <button
                            type="button"
                            disabled
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#D4AF37]/50 bg-[#D4AF37]/12 text-[#E8C875] cursor-default"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Active Doctrine</span>
                          </button>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => onSetDoctrine?.(def.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                          >
                            <span>Activate Doctrine</span>
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <>
                            <span className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)]">
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Locked</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                economy.totalBusinessesOwned === 0
                                  ? jumpToSector('food')
                                  : onNavigate?.('industries')
                              }
                              className="px-3 py-2 text-xs border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
                            >
                              {economy.totalBusinessesOwned === 0 ? 'Buy First Co.' : 'Roadmap'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Strategic Mandates */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-semibold text-[var(--accent-champagne)] flex items-center gap-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Award className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span>Strategic Mandates</span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Complete empirical growth milestones to claim instant treasury grants and permanent +2% compounding revenue.
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--accent-gold-bright)]">
                {report.claimedMandateCount} / {report.mandates.length} Claimed
              </span>
            </div>

            <div className="divide-y divide-white/[0.08] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {report.mandates.map((m) => (
                <div
                  key={m.def.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--accent-champagne)]">{m.def.title}</span>
                      <span className="px-2 py-0.5 text-[10px] font-mono border border-[#D4AF37]/30 bg-[var(--bg-inset)] text-[var(--accent-gold-bright)]">
                        +{formatMoney(m.def.rewardCash, state.settings)} · +{m.def.rewardGlobalRevPct}% Global Rev
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{m.def.description}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <div className="w-36 h-1.5 bg-[var(--bg-inset)] border border-white/[0.06] overflow-hidden">
                        <div
                          className={`h-full w-full origin-left transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            m.claimed || m.claimable ? 'bg-[#E8C875]' : 'bg-[#D4AF37]'
                          }`}
                          style={{ transform: `scaleX(${Math.max(0, Math.min(1, m.progressPct / 100))})` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                        {m.progressLabel}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {m.claimed ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#E8C875]">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Claimed</span>
                      </span>
                    ) : m.claimable ? (
                      <button
                        type="button"
                        onClick={() => onClaimMandate?.(m.def.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Claim Reward</span>
                      </button>
                    ) : m.def.targetSectorId ? (
                      <button
                        type="button"
                        onClick={() => jumpToSector(m.def.targetSectorId!)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
                      >
                        <span>Go Execute</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ) : m.def.targetTab !== 'taxonomy' && onNavigate ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(m.def.targetTab)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
                      >
                        <span>Go Execute</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveTab(m.def.id === 'mandate_audit_shield' ? 'audits_bep' : 'doctrines')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/[0.12] text-[var(--text-secondary)] hover:border-[#D4AF37]/40 hover:text-[var(--accent-champagne)] cursor-pointer"
                      >
                        <span>{m.def.id === 'mandate_audit_shield' ? 'Run Audits' : 'Pick Doctrine'}</span>
                        <ArrowRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Collapsible 7-Step Execution Checklist & Entry Ladder */}
          <details className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5">
            <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
              <span className="inline-flex items-center gap-2">
                <Layers className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
                <span>7-Step Execution Checklist &amp; Tahap 0 → Tier 4C Progression Guide</span>
              </span>
              <span className="text-xs font-mono text-[var(--accent-gold-bright)]">
                {completedSteps} / {checklist.length} Steps Complete · Expand
              </span>
            </summary>

            <div className="mt-4 space-y-6 border-t border-white/[0.06] pt-4">
              <div className="divide-y divide-white/[0.06] border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
                {checklist.map((item) => (
                  <div
                    key={item.step}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      {item.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[#E8C875] shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <div className="w-4 h-4 border border-[#3F3F46] text-[10px] font-mono text-[var(--text-secondary)] flex items-center justify-center shrink-0 mt-0.5">
                          {item.step}
                        </div>
                      )}
                      <div>
                        <div className="text-sm font-medium text-[var(--accent-champagne)]">{item.title}</div>
                        <div className="text-xs text-[var(--text-secondary)]">{item.description}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 pl-7 sm:pl-0">
                      <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
                        {item.metricLabel}
                      </span>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(item.targetTab)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
                        >
                          <span>Open</span>
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {TIER_ENTRY_LADDER.map((stage) => (
                  <article key={stage.id} className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-4 space-y-2">
                    <div className="text-xs font-mono text-[var(--accent-gold)]">{stage.codes}</div>
                    <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">{stage.title}</h3>
                    <div className="text-xs text-[var(--text-secondary)]">{stage.subtitle}</div>
                    <div className="text-xs text-[var(--text-secondary)] pt-1">
                      <span className="text-[var(--text-muted)]">Capital:</span> {stage.capitalNote}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      <span className="text-[var(--text-muted)]">Legal/Ops:</span> {stage.legalOpsNote}
                    </div>
                    <div className="text-xs text-[var(--accent-gold-bright)] border-t border-white/[0.06] pt-2">
                      Graduation Gate: {stage.graduationGate}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </details>
        </section>
      )}

      {/* ==================== TAB 2: KBLI AUDIT & BEP SIM ==================== */}
      {activeTab === 'audits_bep' && (
        <section className="space-y-8">
          {/* Playable KBLI 2025 Portfolio Audits */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-semibold text-[var(--accent-champagne)] flex items-center gap-2"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Scale className="w-4 h-4 text-[var(--accent-gold)]" aria-hidden="true" />
                  <span>Live KBLI 2025 Portfolio Audits ({report.certifiedAuditCount} / {report.audits.length})</span>
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Verify statutory KBLI 2025 classifications across your active businesses. Each certification permanently reduces recurring assurance drag by <strong className="text-[#E8C875]">−8%</strong> and increases empire valuation by <strong className="text-[var(--accent-gold-bright)]">+3%</strong>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.audits.map((audit) => {
                const { def, certified, eligible, affordable, requirementText } = audit;
                const feeText = gt(def.fee, ZERO) ? formatMoney(def.fee, state.settings) : 'Free';
                const sevColor =
                  def.severity === 'critical'
                    ? 'bg-[#FFFFFF]'
                    : def.severity === 'warning'
                      ? 'bg-[#A88932]'
                      : 'bg-[#D4AF37]';

                return (
                  <article
                    key={def.id}
                    className={`bg-[var(--bg-surface)] border p-4 flex flex-col justify-between gap-3 ${
                      certified
                        ? 'border-[#D4AF37]/60 bg-[#D4AF37]/[0.05]'
                        : eligible && affordable
                          ? 'border-[#D4AF37]/45'
                          : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 shrink-0 ${sevColor}`} />
                          <span className="font-mono text-[11px] text-[var(--accent-gold-bright)]">
                            {def.code2020} → {def.code2025}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-mono border shrink-0 ${
                            certified
                              ? 'border-[#D4AF37]/60 text-[#E8C875]'
                              : eligible
                                ? 'border-[#D4AF37]/50 text-[var(--accent-gold-bright)]'
                                : 'border-white/15 text-[var(--text-secondary)]'
                          }`}
                        >
                          {certified ? 'CERTIFIED' : eligible ? `FEE: ${feeText}` : 'LOCKED'}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--accent-champagne)]">{def.title}</h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{def.trapSummary}</p>
                      <p className="text-xs text-[#E8C875]">{def.resolutionSummary}</p>
                    </div>

                    <div className="border-t border-white/[0.06] pt-3 space-y-2">
                      <div className={`text-[11px] font-mono ${certified || eligible ? 'text-[#D4AF37]' : 'text-[#A88932]'}`}>
                        {requirementText}
                      </div>
                      {certified ? (
                        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-[#E8C875]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Active: −8% Assurance Drag · +3% Valuation</span>
                        </div>
                      ) : eligible && affordable ? (
                        <button
                          type="button"
                          onClick={() => onCertifyAudit?.(def.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] transition-colors cursor-pointer"
                        >
                          <span>Certify Audit ({feeText})</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      ) : eligible ? (
                        <button
                          type="button"
                          disabled
                          className="w-full px-3.5 py-2 text-xs font-mono border border-[#735D24] bg-[#1C1C1E] text-[#A88932] cursor-not-allowed"
                        >
                          Insufficient Cash ({feeText} required)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            def.targetSectorId
                              ? jumpToSector(def.targetSectorId)
                              : onNavigate?.(def.targetTab)
                          }
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#D4AF37]/40 text-[var(--accent-gold-bright)] hover:bg-[#D4AF37]/10 cursor-pointer"
                        >
                          <span>
                            Open {def.targetSectorId ? SECTOR_MAP[def.targetSectorId]?.shortName : def.targetTab}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Actionable Hybrid M->J BEP Simulator */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D4AF37]/25 bg-[#D4AF37]/5 px-4 py-3 text-xs">
              <div>
                <div className="font-mono text-[var(--accent-champagne)]">
                  Steady-State Cash BEP = Fixed OpEx ÷ [ Gross Profit / Account − (Monthly Churn × CAC) ]
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Model IDR M→J cash curves and save your reinvestment target to tune Tech &amp; Media scaling inside the Hybrid M→J Doctrine.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSaasParams((p) => ({ ...p, grossMarginPct: p.grossMarginPct === 58 ? 75 : 58 }))}
                  className={`px-3 py-1.5 border font-mono cursor-pointer transition-colors ${
                    saasParams.grossMarginPct === 58
                      ? 'bg-[#27272A] border-[#FFFFFF]/70 text-[#FFFFFF]'
                      : 'bg-[var(--bg-surface)] border-white/[0.12] text-[var(--text-primary)] hover:border-[#FFFFFF]/50'
                  }`}
                >
                  {saasParams.grossMarginPct === 58 ? 'AI Squeeze Active (58%)' : 'Stress: AI Compute 75% → 58%'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowHybrid((v) => !v)}
                  className={`px-3 py-1.5 border font-mono cursor-pointer transition-colors ${
                    showHybrid
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#E8C875]'
                      : 'bg-[var(--bg-surface)] border-white/[0.12] text-[var(--text-secondary)]'
                  }`}
                >
                  Hybrid M→J Ladder: {showHybrid ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => onSaveHybridTarget?.(hybridAllocationPct)}
                  disabled={hybridAllocationPct === savedTargetPct}
                  className={`px-3 py-1.5 font-mono font-semibold border transition-colors ${
                    hybridAllocationPct !== savedTargetPct
                      ? 'bg-[#D4AF37] text-[#000000] border-[#D4AF37] hover:bg-[#E8C875] cursor-pointer'
                      : 'bg-[var(--bg-inset)] text-[#E8C875] border-[#D4AF37]/35 cursor-default'
                  }`}
                >
                  {hybridAllocationPct !== savedTargetPct
                    ? `Save M→J Target (${hybridAllocationPct}%)`
                    : `Target Saved (${savedTargetPct}%)`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setServiceParams(DEFAULT_SERVICE_MODEL);
                    setSaasParams(DEFAULT_SAAS_MODEL);
                    setHybridAllocationPct(65);
                  }}
                  className="px-2.5 py-1.5 border border-white/[0.12] text-[var(--text-secondary)] hover:text-[var(--accent-champagne)] cursor-pointer"
                >
                  Reset PDF
                </button>
              </div>
            </div>

            <CashCurveSvg
              servicePoints={serviceSim.points}
              saasPoints={saasSim.points}
              hybridPoints={hybridSim.points}
              showHybrid={showHybrid}
              crossoverMonth={profitCrossover}
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[var(--bg-surface)] border border-[#D4AF37]/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono text-[var(--accent-gold)]">MODEL A · JASA RETAINER (M)</div>
                  <button
                    type="button"
                    onClick={() => jumpToSector('professional')}
                    className="text-[11px] font-mono text-[var(--accent-gold-bright)] hover:underline cursor-pointer"
                  >
                    Deploy Prof →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[var(--text-muted)]">Op / Cash BEP</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {serviceSim.operationalBepAccounts} /{' '}
                      {serviceSim.isUnitEconomicsViable ? serviceSim.steadyStateCashBepAccounts : '∞'} clients
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">LTV:CAC / Payback</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {serviceSim.ltvToCac}× / {serviceSim.cacPaybackMonths} mo
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Peak Cash Valley</div>
                    <div className="text-[#FFFFFF] font-semibold">
                      {formatIdrCompact(serviceSim.peakCashValleyIdr)} (M{serviceSim.peakCashValleyMonth})
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Mo+ / Cum+</div>
                    <div className="text-[#E8C875] font-semibold">
                      M{serviceSim.firstMonthlyPositiveMonth ?? '—'} / M{serviceSim.cumulativeBreakevenMonth ?? '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[var(--bg-surface)] border border-[#FFFFFF]/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono text-[#FFFFFF]">MODEL B · SAAS B2B (J→K)</div>
                  <button
                    type="button"
                    onClick={() => jumpToSector('tech')}
                    className="text-[11px] font-mono text-[#E8C875] hover:underline cursor-pointer"
                  >
                    Deploy Tech →
                  </button>
                </div>
                {!saasSim.isUnitEconomicsViable && (
                  <div className="text-[11px] text-[#FFFFFF] border border-[#FFFFFF]/50 bg-[#1C1C1E] px-2 py-1">
                    Non-viable unit economics: replacement CAC exceeds gross profit per account.
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[var(--text-muted)]">Op / Cash BEP</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {saasSim.operationalBepAccounts} /{' '}
                      {saasSim.isUnitEconomicsViable ? saasSim.steadyStateCashBepAccounts : '∞'} accts
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">LTV:CAC / Payback</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {saasSim.ltvToCac}× / {saasSim.cacPaybackMonths} mo
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Peak Cash Valley</div>
                    <div className="text-[#FFFFFF] font-semibold">
                      {formatIdrCompact(saasSim.peakCashValleyIdr)} (M{saasSim.peakCashValleyMonth})
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Mo+ / Cum+</div>
                    <div className="text-[#E8C875] font-semibold">
                      M{saasSim.firstMonthlyPositiveMonth ?? '—'} / M{saasSim.cumulativeBreakevenMonth ?? '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[var(--bg-surface)] border border-[#D4AF37]/40 p-4 space-y-3">
                <div className="text-xs font-mono text-[#E8C875]">CROSSOVER &amp; HYBRID M→J</div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[var(--text-muted)]">Profit Crossover</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {profitCrossover ? `Month ${profitCrossover}` : '> 72 mo'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Cum Cash Cross</div>
                    <div className="text-[var(--accent-champagne)] font-semibold">
                      {cashCrossover ? `Month ${cashCrossover}` : '> 72 mo'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">MVP Self-Funded</div>
                    <div className="text-[#E8C875] font-semibold">
                      {hybridSim.monthsUntilSaasMvpFunded ? `Month ${hybridSim.monthsUntilSaasMvpFunded}` : 'Not reached'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">Hybrid Valley</div>
                    <div className="text-[var(--accent-gold-bright)] font-semibold">
                      {formatIdrCompact(hybridSim.combinedPeakValleyIdr)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[var(--accent-gold-bright)]">Adjust Model A: Jasa Retainer</h3>
                <SliderRow
                  label="ARPU / Month"
                  value={serviceParams.arpuMonthlyIdr / 1_000_000}
                  min={5}
                  max={40}
                  step={1}
                  display={`Rp ${(serviceParams.arpuMonthlyIdr / 1_000_000).toFixed(0)}M`}
                  onChange={(v) => setServiceParams((p) => ({ ...p, arpuMonthlyIdr: v * 1_000_000 }))}
                />
                <SliderRow
                  label="Gross Margin"
                  value={serviceParams.grossMarginPct}
                  min={25}
                  max={85}
                  step={1}
                  display={`${serviceParams.grossMarginPct}%`}
                  onChange={(v) => setServiceParams((p) => ({ ...p, grossMarginPct: v }))}
                />
                <SliderRow
                  label="Monthly Churn"
                  value={serviceParams.monthlyChurnPct}
                  min={1}
                  max={12}
                  step={0.5}
                  display={`${serviceParams.monthlyChurnPct.toFixed(1)}%`}
                  onChange={(v) => setServiceParams((p) => ({ ...p, monthlyChurnPct: v }))}
                />
                <SliderRow
                  label="Hybrid Surplus Allocation → SaaS"
                  value={hybridAllocationPct}
                  min={20}
                  max={95}
                  step={5}
                  display={`${hybridAllocationPct}%`}
                  onChange={setHybridAllocationPct}
                />
              </div>

              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[#FFFFFF]">Adjust Model B: SaaS B2B</h3>
                <SliderRow
                  label="ARPU / Month"
                  value={saasParams.arpuMonthlyIdr / 1_000_000}
                  min={0.5}
                  max={5}
                  step={0.25}
                  display={`Rp ${(saasParams.arpuMonthlyIdr / 1_000_000).toFixed(2)}M`}
                  onChange={(v) => setSaasParams((p) => ({ ...p, arpuMonthlyIdr: v * 1_000_000 }))}
                />
                <SliderRow
                  label="Gross Margin (incl. AI compute)"
                  value={saasParams.grossMarginPct}
                  min={10}
                  max={88}
                  step={1}
                  display={`${saasParams.grossMarginPct}%`}
                  onChange={(v) => setSaasParams((p) => ({ ...p, grossMarginPct: v }))}
                />
                <SliderRow
                  label="Monthly Churn"
                  value={saasParams.monthlyChurnPct}
                  min={0.5}
                  max={10}
                  step={0.5}
                  display={`${saasParams.monthlyChurnPct.toFixed(1)}%`}
                  onChange={(v) => setSaasParams((p) => ({ ...p, monthlyChurnPct: v }))}
                />
                <SliderRow
                  label="New Customers / Month (g)"
                  value={saasParams.newCustomersPerMonth}
                  min={5}
                  max={35}
                  step={1}
                  display={`${saasParams.newCustomersPerMonth} / mo`}
                  onChange={(v) => setSaasParams((p) => ({ ...p, newCustomersPerMonth: v }))}
                />
              </div>
            </div>
          </div>

          {/* Collapsible Empirical Benchmarks: 11 Trifecta + 4 Fatal Traps + Audit Case Studies */}
          <details className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 sm:p-5">
            <summary className="cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[var(--accent-champagne)]">
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#E8C875]" aria-hidden="true" />
                <span>Reference: 11 Trifecta Sub-Sectors, 6 Power-Law Models &amp; 4 Fatal Traps</span>
              </span>
              <span className="text-xs font-mono text-[var(--accent-gold-bright)]">Expand Reference</span>
            </summary>

            <div className="mt-5 space-y-6 border-t border-white/[0.06] pt-5">
              {/* Interactive Case Study Inspector */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  {KBLI_AUDIT_SCENARIOS.map((sc) => {
                    const active = sc.id === selectedAudit.id;
                    const dot =
                      sc.severity === 'critical'
                        ? 'bg-[#FFFFFF]'
                        : sc.severity === 'warning'
                          ? 'bg-[#A88932]'
                          : 'bg-[#D4AF37]';
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => setSelectedAuditId(sc.id)}
                        className={`w-full text-left px-3 py-2 border text-xs flex items-center gap-2.5 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#D4AF37]/10 border-[#D4AF37]/60 text-[var(--accent-champagne)]'
                            : 'bg-[var(--bg-inset)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-white/25'
                        }`}
                      >
                        <span className={`w-2 h-2 shrink-0 ${dot}`} />
                        <span>{sc.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-2 bg-[var(--bg-inset)] border border-[var(--border-subtle)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-[var(--accent-champagne)]">{selectedAudit.label}</div>
                    <div className="font-mono text-xs px-2 py-0.5 border border-white/[0.15] text-[var(--accent-gold-bright)]">
                      {selectedAudit.declaredCode2020} → {selectedAudit.recommendedCode2025}
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <span className="text-[var(--text-primary)] font-medium">Actual Activity:</span> {selectedAudit.actualActivity}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{selectedAudit.finding}</p>
                  {selectedAudit.paidUpCapitalRequiredIdr > 0 && (
                    <div className="border-l-2 border-[#FFFFFF] bg-[#1C1C1E] px-3 py-2 text-xs text-[#FFFFFF] font-mono">
                      Statutory Paid-Up Capital Required: {formatIdrCompact(selectedAudit.paidUpCapitalRequiredIdr)} (PAJK: Rp 500M)
                    </div>
                  )}
                  <div className="border-t border-white/[0.06] pt-2.5 text-xs text-[#E8C875]">
                    Recommended Action: {selectedAudit.action}
                  </div>
                </div>
              </div>

              {/* 11 Trifecta Table */}
              <div className="bg-[var(--bg-inset)] border border-[var(--border-subtle)] overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[740px]">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] font-mono">
                    <tr>
                      <th className="py-2.5 px-3">Tier</th>
                      <th className="py-2.5 px-3">Sub-Sector</th>
                      <th className="py-2.5 px-3">KBLI 2020 → 2025</th>
                      <th className="py-2.5 px-3">Margin Benchmark</th>
                      <th className="py-2.5 px-3">Scale</th>
                      <th className="py-2.5 px-3">AI Pressure</th>
                      <th className="py-2.5 px-3">Critical Caveat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {TRIFECTA_SUBSECTORS.map((sub) => (
                      <tr key={sub.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 font-mono text-[var(--accent-gold-bright)]">T{sub.tier}</td>
                        <td className="py-2.5 px-3 font-medium text-[var(--accent-champagne)]">{sub.name}</td>
                        <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">
                          {sub.code2020} → <span className="text-[var(--accent-gold)]">{sub.code2025}</span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)]">{sub.profitMarginLabel}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--text-primary)]">{sub.scalabilityScore}/4</td>
                        <td className="py-2.5 px-3 font-mono">
                          <span
                            className={
                              sub.aiPressure === 'high'
                                ? 'text-[#FFFFFF]'
                                : sub.aiPressure === 'moderate'
                                  ? 'text-[#A88932]'
                                  : 'text-[#E8C875]'
                            }
                          >
                            {sub.aiPressure}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                          {sub.statutoryCapitalNote || sub.trapWarning || sub.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 6 Modern Models */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {MODERN_BUSINESS_MODELS.map((m) => (
                  <article
                    key={m.id}
                    className={`bg-[var(--bg-inset)] border p-4 space-y-2 ${
                      m.powerLawRisk === 'extreme' ? 'border-[#FFFFFF]/45' : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-[var(--accent-gold)]">#{m.rank} · {m.isicCodes}</span>
                      <span
                        className={
                          m.powerLawRisk === 'extreme'
                            ? 'text-[#FFFFFF]'
                            : m.powerLawRisk === 'moderate'
                              ? 'text-[#A88932]'
                              : 'text-[#E8C875]'
                        }
                      >
                        Power Law: {m.powerLawRisk}
                      </span>
                    </div>
                    <h3 className="font-semibold text-[var(--accent-champagne)]">{m.name}</h3>
                    <div className="text-sm font-mono tabular-nums text-[var(--accent-gold-bright)]">{m.globalScaleUsdBn2026}</div>
                    <p className="text-xs text-[var(--text-secondary)]">{m.primaryMetric}</p>
                    <p className="text-xs text-[var(--text-secondary)] border-t border-white/[0.06] pt-2">{m.caveat}</p>
                  </article>
                ))}
              </div>

              {/* 4 Fatal Traps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FOUR_FATAL_TRAPS.map((trap) => (
                  <article key={trap.id} className="bg-[var(--bg-inset)] border border-[#FFFFFF]/30 p-4 space-y-2">
                    <div className="flex items-start gap-2 text-sm font-semibold text-[#FFFFFF]">
                      <AlertTriangle className="w-4 h-4 text-[#FFFFFF] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{trap.title}</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{trap.mechanism}</p>
                    <p className="text-xs text-[#E8C875] font-mono">{trap.empiricalWarning}</p>
                    <p className="text-xs text-[#D4AF37] border-t border-white/[0.06] pt-2">
                      Mitigation: {trap.mitigation}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </details>
        </section>
      )}

      {/* ==================== TAB 3: TAXONOMY & 2050 SCARCITY ==================== */}
      {activeTab === 'taxonomy_scarcity' && (
        <section className="space-y-8">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCodeMode('2020')}
                  className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                    codeMode === '2020'
                      ? 'border-[#D4AF37] text-[var(--accent-champagne)] bg-[#D4AF37]/10'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-surface)]'
                  }`}
                >
                  KBLI 2020 (A–U)
                </button>
                <button
                  type="button"
                  onClick={() => setCodeMode('2025')}
                  className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                    codeMode === '2025'
                      ? 'border-[#D4AF37] text-[var(--accent-champagne)] bg-[#D4AF37]/10'
                      : 'border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-surface)]'
                  }`}
                >
                  KBLI 2025 (A–V)
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['all', 'All 21'],
                    ['mapped', 'In Game'],
                    ['missing', 'Untapped Gaps'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCategoryFilter(id)}
                    className={`px-2.5 py-1.5 text-xs border cursor-pointer ${
                      categoryFilter === id
                        ? 'border-[#D4AF37]/60 text-[var(--accent-gold-bright)] bg-[#D4AF37]/10'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              <div className="lg:col-span-2">
                <PolarityScatterChart
                  categories={ISIC_CATEGORIES}
                  codeMode={codeMode}
                  selectedCode={selectedCode}
                  onSelect={setSelectedCode}
                />
              </div>

              {/* Inspector with Live Empire Exposure */}
              <aside className="bg-[var(--bg-surface)] border border-[#D4AF37]/30 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-[var(--accent-gold)]">
                      {codeMode === '2025' ? `KBLI 2025: ${selectedCategory.code2025}` : `KBLI 2020: ${selectedCategory.code2020}`} · Div {selectedCategory.divisions}
                    </div>
                    <h3
                      className="mt-1 text-lg font-semibold text-[var(--accent-champagne)]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {selectedCategory.englishName}
                    </h3>
                    <div className="text-xs text-[var(--text-secondary)]">{selectedCategory.name}</div>
                  </div>
                  <span
                    className="font-mono text-xs font-bold px-2 py-1 border border-current shrink-0"
                    style={{ color: tierColor(selectedCategory.tierDelta) }}
                  >
                    Δ {tierDeltaLabel(selectedCategory.tierDelta)}
                  </span>
                </div>

                {selectedCategory.kbli2025Note && (
                  <div className="border-l-2 border-[#D4AF37] bg-[#D4AF37]/5 px-3 py-2 text-xs text-[var(--accent-champagne)]">
                    {selectedCategory.kbli2025Note}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                  <div className="border border-white/[0.06] bg-[var(--bg-inset)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Popularity</div>
                    <div className="text-[var(--accent-champagne)] mt-0.5">
                      #{selectedCategory.popularityRank} (Tier {selectedCategory.popularityTier})
                    </div>
                  </div>
                  <div className="border border-white/[0.06] bg-[var(--bg-inset)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Value / Margin</div>
                    <div className="text-[var(--accent-gold-bright)] mt-0.5">
                      Tier {selectedCategory.valueTier}
                      {selectedCategory.grossMarginBenchmarkPct !== undefined
                        ? ` · ${selectedCategory.grossMarginBenchmarkPct}%`
                        : ''}
                    </div>
                  </div>
                  <div className="border border-white/[0.06] bg-[var(--bg-inset)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Survival Yr-1</div>
                    <div className="text-[var(--text-primary)] mt-0.5">
                      {selectedCategory.survivalYr1Pct !== undefined
                        ? `${selectedCategory.survivalYr1Pct}%`
                        : 'N/A'}
                    </div>
                  </div>
                  <div className="border border-white/[0.06] bg-[var(--bg-inset)] p-2.5">
                    <div className="text-[10px] text-[var(--text-muted)]">Beyond / ∞</div>
                    <div className="text-[#E8C875] mt-0.5">{selectedCategory.horizonTiers.beyond}</div>
                  </div>
                </div>

                {/* Live Empire Holding Bridge */}
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                    Your Empire Holdings
                  </div>
                  {selectedCategory.gameSectorIds.length > 0 ? (
                    <div className="space-y-2">
                      {selectedCategory.gameSectorIds.map((sectorId) => {
                        const s = economy.sectors[sectorId];
                        return (
                          <div key={sectorId} className="flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-medium text-[var(--accent-champagne)]">{s.def.shortName}</div>
                              <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                                {s.ownedCompanies} co. · {formatMoney(s.revenuePerSec, state.settings)}/s
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => jumpToSector(sectorId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#D4AF37] text-[#000000] hover:bg-[#E8C875] cursor-pointer shrink-0"
                            >
                              <span>Open</span>
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--text-secondary)]">
                      {selectedCategory.capitalIntensity === 'non-commercial'
                        ? 'Sovereign / Non-commercial meta category.'
                        : 'Untapped frontier category outside core private sectors.'}
                    </div>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <p className="text-[var(--text-secondary)] leading-relaxed">{selectedCategory.evidenceNote}</p>
                  <p className="text-[var(--text-secondary)]">
                    <span className="text-[var(--accent-gold-bright)] font-medium">Examples:</span> {selectedCategory.examples}
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    <span className="text-[var(--accent-gold-bright)] font-medium">2050+ Driver:</span> {selectedCategory.structuralDriver}
                  </p>
                </div>
              </aside>
            </div>

            {/* 21 ISIC Table */}
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[680px]">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] font-mono">
                  <tr>
                    <th className="py-2.5 px-3">Rank</th>
                    <th className="py-2.5 px-3">{codeMode === '2025' ? 'KBLI 2025' : 'KBLI 2020'}</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Pop</th>
                    <th className="py-2.5 px-3">Value</th>
                    <th className="py-2.5 px-3">Δ</th>
                    <th className="py-2.5 px-3">Capital Profile</th>
                    <th className="py-2.5 px-3">Empire Sector</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] font-mono tabular-nums">
                  {filteredCategories.map((cat) => {
                    const selected = cat.code2020 === selectedCode;
                    return (
                      <tr
                        key={cat.code2020}
                        onClick={() => setSelectedCode(cat.code2020)}
                        className={`cursor-pointer transition-colors ${
                          selected ? 'bg-[#D4AF37]/10' : 'hover:bg-white/[0.02]'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-[var(--text-secondary)]">#{cat.popularityRank}</td>
                        <td className="py-2.5 px-3 font-semibold text-[var(--accent-champagne)]">
                          {codeMode === '2025' ? cat.code2025 : cat.code2020}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-[var(--text-primary)]">
                          <div>{cat.englishName}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{cat.name}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[var(--text-secondary)]">T{cat.popularityTier}</td>
                        <td className="py-2.5 px-3 text-[var(--accent-gold-bright)]">T{cat.valueTier}</td>
                        <td className="py-2.5 px-3 font-semibold" style={{ color: tierColor(cat.tierDelta) }}>
                          {tierDeltaLabel(cat.tierDelta)}
                        </td>
                        <td className="py-2.5 px-3 font-sans text-[var(--text-secondary)] capitalize">
                          {cat.capitalIntensity.replace('-', ' ')}
                        </td>
                        <td className="py-2.5 px-3 font-sans">
                          {cat.gameSectorIds.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {cat.gameSectorIds.map((sId) => (
                                <button
                                  key={sId}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    jumpToSector(sId);
                                  }}
                                  className="px-1.5 py-0.5 text-[11px] border border-[#D4AF37]/40 text-[#E8C875] hover:bg-[#D4AF37]/10 cursor-pointer"
                                >
                                  {SECTOR_MAP[sId]?.shortName ?? sId}
                                </button>
                              ))}
                            </div>
                          ) : cat.capitalIntensity === 'non-commercial' ? (
                            <span className="text-[var(--text-muted)]">Meta / Non-com</span>
                          ) : (
                            <span className="text-[#A88932]">Gap / Untapped</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2026->∞ Scarcity Migration */}
          <div className="space-y-4">
            <div className="bg-[var(--bg-surface)] border border-[#D4AF37]/30 p-4 text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-3">
              <TrendingUp className="w-4 h-4 text-[#D4AF37] shrink-0" aria-hidden="true" />
              <span>
                <strong className="text-[var(--accent-champagne)]">Scarcity Migration Insight:</strong> Water, Waste &amp; Remediation (<span className="font-mono text-[#E8C875]">E</span>) is the steepest long-horizon riser (<span className="font-mono">T2 → T4</span>), while Energy (<span className="font-mono">D</span>), Space (<span className="font-mono">L</span>), Risk/Trust (<span className="font-mono">K</span>), and Minerals (<span className="font-mono">B</span>) anchor permanent thermodynamic moats.
              </span>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[740px]">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] font-mono">
                  <tr>
                    <th className="py-2.5 px-3">Code</th>
                    <th className="py-2.5 px-3">Sector</th>
                    <th className="py-2.5 px-3">{HORIZON_LABELS['2026']}</th>
                    <th className="py-2.5 px-3">{HORIZON_LABELS['2026-2030']}</th>
                    <th className="py-2.5 px-3">{HORIZON_LABELS['2030-2050']}</th>
                    <th className="py-2.5 px-3">{HORIZON_LABELS.beyond}</th>
                    <th className="py-2.5 px-3">Structural Driver</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {ISIC_CATEGORIES.map((cat) => (
                    <tr
                      key={cat.code2020}
                      className={cat.code2020 === 'E' ? 'bg-[#D4AF37]/5' : 'hover:bg-white/[0.02]'}
                    >
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--accent-champagne)]">{cat.code2020}</td>
                      <td className="py-2.5 px-3 text-[var(--text-primary)]">{cat.englishName}</td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">{cat.horizonTiers['2026']}</td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">{cat.horizonTiers['2026-2030']}</td>
                      <td className="py-2.5 px-3 font-mono text-[var(--accent-gold-bright)]">{cat.horizonTiers['2030-2050']}</td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#E8C875]">{cat.horizonTiers.beyond}</td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">{cat.structuralDriver}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Empirical Gap Audit with Clickable Empire Links */}
          <div className="space-y-3">
            <h2
              className="text-lg font-semibold text-[var(--accent-champagne)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Empirical Gap Audit: Game Sectors vs Real-World Benchmarks
            </h2>
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-secondary)] font-mono">
                  <tr>
                    <th className="py-2.5 px-3">Game Sector</th>
                    <th className="py-2.5 px-3">ISIC Mapping</th>
                    <th className="py-2.5 px-3">Game Margin</th>
                    <th className="py-2.5 px-3">Empirical Benchmark</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Bottleneck / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {EMPIRICAL_SECTOR_GAP_MATRIX.map((row) => (
                    <tr key={row.sectorId} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-medium">
                        <button
                          type="button"
                          onClick={() => jumpToSector(row.sectorId)}
                          className="text-[var(--accent-champagne)] hover:text-[var(--accent-gold-bright)] hover:underline cursor-pointer text-left"
                        >
                          {row.sectorName} →
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[var(--text-secondary)]">{row.isicCodes.join(', ')}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--accent-gold-bright)]">{row.gameAvgMarginPct}%</td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">{row.empiricalMarginLabel}</td>
                      <td className="py-2.5 px-3 font-mono">
                        <span
                          className={
                            row.gapSeverity === 'inflated'
                              ? 'text-[#A88932]'
                              : row.gapSeverity === 'abstracted'
                                ? 'text-[#A1A1AA]'
                                : 'text-[#E8C875]'
                          }
                        >
                          {row.gapSeverity}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-1.5 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[var(--text-secondary)]">{label}</span>
        <span className="font-mono tabular-nums text-[var(--accent-champagne)]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#D4AF37] cursor-pointer"
      />
    </label>
  );
}
