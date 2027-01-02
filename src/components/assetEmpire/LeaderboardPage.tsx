import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  Crown,
  Minus,
  Scale,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserRound,
} from 'lucide-react';
import type { GameState } from '../../engine/types';
import type { LocalRivalLeagueState } from '../../engine/rivalLeague';
import { fromNumber } from '../../engine/bigNum';
import { formatMoney } from '../../utils/format';
import {
  ASSET_EMPIRE_LEADERBOARD_CATEGORIES,
  ASSET_EMPIRE_LEADERBOARD_PERIODS,
  ASSET_EMPIRE_SCORING_INDICATORS,
  projectAssetEmpireLeaderboardView,
  type AssetEmpireLeaderboardCategoryId,
  type AssetEmpireLeaderboardEntityScope,
  type AssetEmpireLeaderboardFeed,
  type AssetEmpireLeaderboardPeriodId,
  type AssetEmpireRankedRow,
} from '../../assetEmpire/leaderboard';

interface AssetEmpireLeaderboardPageProps {
  state: GameState;
  league?: LocalRivalLeagueState;
  feed?: AssetEmpireLeaderboardFeed | null;
  onOpenCanonicalLeaderboard?: () => void;
  switchButtonLabel?: string;
}

function formatWholeUsd(value: number, state: GameState): string {
  if (!Number.isFinite(value)) return 'Unavailable';
  return formatMoney(fromNumber(value), state.settings, 0);
}

function formatMovement(movement: number | null) {
  if (movement === null) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
        <Minus className="h-3 w-3" aria-hidden="true" />
        —
      </span>
    );
  }
  if (movement > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums text-[#E8C875]">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />+{movement}
      </span>
    );
  }
  if (movement < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums text-[#A1A1AA]">
        <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
        {movement}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-muted)]">
      <Minus className="h-3 w-3" aria-hidden="true" />0
    </span>
  );
}

function PodiumPlinth({
  position,
  entry,
  state,
}: {
  position: 1 | 2 | 3;
  entry?: AssetEmpireRankedRow;
  state: GameState;
}) {
  const isFirst = position === 1;
  const roman = position === 1 ? 'I' : position === 2 ? 'II' : 'III';
  const heightClass = isFirst ? 'min-h-[210px] sm:min-h-[236px]' : position === 2 ? 'min-h-[176px] sm:min-h-[196px]' : 'min-h-[164px] sm:min-h-[180px]';
  const borderClass = isFirst
    ? 'border-[#D4AF37]/65 bg-[linear-gradient(180deg,rgba(212,175,55,0.12)_0%,rgba(8,9,11,0.92)_100%)]'
    : 'border-[var(--border-subtle)] bg-[linear-gradient(180deg,rgba(255,255,255,0.035)_0%,rgba(8,9,11,0.92)_100%)]';

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-[6px] border p-5 ${heightClass} ${borderClass} ${
        isFirst ? 'order-1 sm:order-2' : position === 2 ? 'order-2 sm:order-1' : 'order-3'
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-px ${
          isFirst
            ? 'bg-gradient-to-r from-transparent via-[#E8C875]/80 to-transparent'
            : 'bg-gradient-to-r from-transparent via-[#D4AF37]/30 to-transparent'
        }`}
      />

      <div className="flex items-center justify-between">
        <span
          className={`font-mono text-xs tracking-[0.22em] ${
            isFirst ? 'text-[#E8C875]' : 'text-[#A1A1AA]'
          }`}
        >
          RANK {roman}
        </span>
        {isFirst ? (
          <Crown className="h-4 w-4 text-[#E8C875]" aria-hidden="true" />
        ) : (
          <Trophy className="h-3.5 w-3.5 text-[#D4AF37]/45" aria-hidden="true" />
        )}
      </div>

      {entry ? (
        <div className="mt-6 space-y-2">
          <div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)]">
              {entry.primaryCategoryLabel}
            </div>
            <div
              className="mt-1 truncate text-lg font-semibold text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {entry.displayName}
            </div>
          </div>
          <div className="border-t border-white/10 pt-2.5 flex items-baseline justify-between gap-2">
            <span className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              Net Equity
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#E8C875]">
              {formatWholeUsd(entry.netAssetEquityUsd, state)}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-1.5">
          <div
            className="text-sm font-medium tracking-wide text-[#E8C875]/70"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Reserved Seat
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Awaiting verified ownership & valuation snapshot.
          </p>
        </div>
      )}
    </div>
  );
}

export function AssetEmpireLeaderboardPage({
  state,
  league,
  feed = null,
  onOpenCanonicalLeaderboard,
  switchButtonLabel = 'View Company Ranking',
}: AssetEmpireLeaderboardPageProps) {
  const [category, setCategory] = useState<AssetEmpireLeaderboardCategoryId>('global-asset-owners');
  const [period, setPeriod] = useState<AssetEmpireLeaderboardPeriodId>('all-time');
  const [entityScope, setEntityScope] = useState<AssetEmpireLeaderboardEntityScope>('CORPORATE_ENTITY');

  const projection = useMemo(
    () =>
      projectAssetEmpireLeaderboardView({
        state,
        league,
        feed,
        category,
        period,
        entityScope,
      }),
    [state, league, feed, category, period, entityScope]
  );

  const activeCategoryDef =
    ASSET_EMPIRE_LEADERBOARD_CATEGORIES.find((item) => item.id === category) ??
    ASSET_EMPIRE_LEADERBOARD_CATEGORIES[0];

  const activePeriodDef =
    ASSET_EMPIRE_LEADERBOARD_PERIODS.find((item) => item.id === period) ??
    ASSET_EMPIRE_LEADERBOARD_PERIODS[5];

  return (
    <div className="space-y-9">
      {/* Scope & Period Control Rail — hairline, zero dashboard clutter */}
      <section className="flex flex-col gap-5 border-b border-[var(--border-subtle)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Competition Scope (Strictly Isolated)
          </div>
          <div className="flex w-full border border-[var(--border-subtle)] bg-[#09090B] sm:inline-flex sm:w-auto">
            <button
              type="button"
              aria-pressed={entityScope === 'CORPORATE_ENTITY'}
              onClick={() => setEntityScope('CORPORATE_ENTITY')}
              className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2 text-[11px] font-medium tracking-[0.03em] transition-colors sm:flex-none sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.04em] ${
                entityScope === 'CORPORATE_ENTITY'
                  ? 'bg-[#D4AF37]/15 text-[#E8C875]'
                  : 'text-[var(--text-secondary)] hover:text-[#E8C875]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Corporate Entities
            </button>
            <button
              type="button"
              aria-pressed={entityScope === 'PERSONAL'}
              onClick={() => setEntityScope('PERSONAL')}
              className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-l border-[var(--border-subtle)] px-2.5 py-2 text-[11px] font-medium tracking-[0.03em] transition-colors sm:flex-none sm:gap-2 sm:px-4 sm:text-xs sm:tracking-[0.04em] ${
                entityScope === 'PERSONAL'
                  ? 'bg-[#D4AF37]/15 text-[#E8C875]'
                  : 'text-[var(--text-secondary)] hover:text-[#E8C875]'
              }`}
            >
              <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Personal Ownership
            </button>
          </div>
        </div>

        <div className="min-w-0 space-y-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Competition Period
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-0.5 overflow-x-auto border-b border-[var(--border-subtle)] sm:justify-start sm:gap-1">
            {ASSET_EMPIRE_LEADERBOARD_PERIODS.map((p) => {
              const isActive = p.id === period;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={isActive}
                  title={p.label}
                  onClick={() => setPeriod(p.id)}
                  className={`relative shrink-0 px-1.5 py-2 text-[10.5px] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-[11px] ${
                    isActive
                      ? 'text-[#E8C875]'
                      : 'text-[var(--text-secondary)] hover:text-[#E8C875]'
                  }`}
                >
                  {p.shortLabel}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0.5 bottom-0 h-[2px] bg-[#D4AF37] sm:inset-x-1"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Seven Category Selector Rail */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Seven Global Asset Categories
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Primary basis: <span className="text-[#E8C875]">{activeCategoryDef.primaryMetric}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {ASSET_EMPIRE_LEADERBOARD_CATEGORIES.map((cat) => {
            const isActive = cat.id === category;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setCategory(cat.id)}
                className={`group flex flex-col justify-between border p-3 text-left transition-colors ${
                  isActive
                    ? 'border-[#D4AF37]/75 bg-[#D4AF37]/10'
                    : 'border-[var(--border-subtle)] bg-[#09090B]/75 hover:border-[#D4AF37]/40'
                }`}
              >
                <div className="font-mono text-[10px] tracking-[0.2em] text-[#D4AF37]">
                  {cat.roman}
                </div>
                <div className="mt-2">
                  <div
                    className={`text-xs font-semibold leading-snug ${
                      isActive ? 'text-[#E8C875]' : 'text-[var(--text-primary)] group-hover:text-[#E8C875]'
                    }`}
                  >
                    {cat.shortLabel}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Category Editorial Title + Exclusive Top 3 Podium */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
              {activePeriodDef.label} · {entityScope === 'CORPORATE_ENTITY' ? 'Corporate Entities' : 'Personal Owners'}
            </div>
            <h2
              className="mt-1 text-2xl font-semibold tracking-[0.04em] text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {activeCategoryDef.label}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
              {activeCategoryDef.description}
            </p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#E8C875]/80">
            {projection.status === 'LIVE_VERIFIED' ? 'Verified Snapshot' : 'Awaiting Verified Feed'}
          </span>
        </div>

        <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-3">
          <PodiumPlinth position={2} entry={projection.podium[1]} state={state} />
          <PodiumPlinth position={1} entry={projection.podium[0]} state={state} />
          <PodiumPlinth position={3} entry={projection.podium[2]} state={state} />
        </div>
      </section>

      {/* My Ranking Strip */}
      <section className="flex flex-col justify-between gap-4 border-t border-b border-[#D4AF37]/35 bg-[#101114]/75 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
        <div className="space-y-1">
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            My Ranking · {entityScope === 'CORPORATE_ENTITY' ? 'Corporate Owner Standing' : 'Personal Owner Standing'}
          </div>
          {projection.ineligibilityReason ? (
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
              {projection.ineligibilityReason}
            </p>
          ) : projection.myPosition ? (
            <div className="flex flex-wrap items-baseline gap-4">
              <span
                className="text-base font-semibold text-[#E8C875]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {projection.myPosition.displayName}
              </span>
              <span className="font-mono text-xs tabular-nums text-[#E8C875]">
                Net Equity {formatWholeUsd(projection.myPosition.netAssetEquityUsd, state)}
              </span>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              No verified asset-level standing recorded for this category and period yet.
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-5 font-mono text-xs tabular-nums">
          <div className="text-right">
            <div className="text-[9px] uppercase tracking-[0.18em] text-[var(--text-muted)]">Rank</div>
            <div className="mt-0.5 text-lg font-semibold text-[#E8C875]">
              {!projection.playerEligibleForScope
                ? 'Ineligible'
                : projection.myPosition
                  ? `#${projection.myPosition.rank}`
                  : 'Unranked'}
            </div>
          </div>
          {projection.myPosition && (
            <div className="border-l border-[var(--border-subtle)] pl-5 text-right">
              <div className="text-[9px] uppercase tracking-[0.18em] text-[var(--text-muted)]">Move</div>
              <div className="mt-1">{formatMovement(projection.myPosition.rankMovement)}</div>
            </div>
          )}
        </div>
      </section>

      {/* Standings Ledger Table */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h3
            className="text-lg font-semibold text-[#E8C875]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Standings Register
          </h3>
          {projection.capturedAt && (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              Snapshot {new Date(projection.capturedAt).toLocaleString()}
            </span>
          )}
        </div>

        {projection.standings.length === 0 ? (
          <div className="border-t border-b border-[var(--border-subtle)] py-9 text-center">
            <Scale className="mx-auto mb-2.5 h-5 w-5 text-[#D4AF37]/55" aria-hidden="true" />
            <div
              className="text-sm font-medium tracking-wide text-[#E8C875]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              No verified standings available for this slice
            </div>
            <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-[var(--text-muted)]">
              ASSET EMPIRE never synthesizes competitor rankings, asset values, or rank movements. Standings appear automatically once verified ownership titles, market appraisals, and historical snapshots are supplied by the canonical ranking contract.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D4AF37]/30 text-[10px] uppercase tracking-[0.18em] text-[#D4AF37]/85">
                  <th className="py-2.5 pr-3 font-medium">Rank</th>
                  <th className="px-3 py-2.5 font-medium">Owner / Entity</th>
                  <th className="px-3 py-2.5 font-medium">Asset Category</th>
                  <th className="px-3 py-2.5 text-right font-medium">Asset Value</th>
                  <th className="px-3 py-2.5 text-right font-medium">Net Asset Equity</th>
                  <th className="px-3 py-2.5 text-right font-medium">Growth</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Movement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {projection.standings.map((row) => (
                  <tr
                    key={`${row.entityScope}:${row.ownerId}`}
                    className={
                      row.isCurrentPlayer
                        ? 'bg-[#D4AF37]/[0.07]'
                        : 'transition-colors hover:bg-white/[0.02]'
                    }
                  >
                    <td className="py-3.5 pr-3 font-mono font-semibold tabular-nums text-[#E8C875]">
                      #{row.rank}
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="font-medium text-[var(--text-primary)]">{row.displayName}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        {row.ownershipStrengthPct}% economic share
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-[var(--text-secondary)]">
                      {row.primaryCategoryLabel}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {formatWholeUsd(row.totalAssetValueUsd, state)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[#E8C875]">
                      {formatWholeUsd(row.netAssetEquityUsd, state)}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {row.portfolioGrowthPct === null
                        ? '—'
                        : `${row.portfolioGrowthPct >= 0 ? '+' : ''}${row.portfolioGrowthPct.toFixed(1)}%`}
                    </td>
                    <td className="py-3.5 pl-3 text-right">
                      {formatMovement(row.rankMovement)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Six Scoring Indicators & Governance Rules */}
      <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#D4AF37]">
            Assessment Standard
          </div>
          <h3
            className="mt-1 text-lg font-semibold text-[#E8C875]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Six Verified Ranking Indicators
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          {ASSET_EMPIRE_SCORING_INDICATORS.map((indicator) => (
            <div key={indicator.id} className="border-l border-[#D4AF37]/30 pl-3.5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#E8C875]">
                <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                {indicator.label}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                {indicator.basis}
              </p>
            </div>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
          Governance: fractional holdings are weighted by economic share; leases never count as tenant ownership; encumbrances are deducted from equity; historical cost is never treated as market value; and every asset counts at most once.
        </p>
      </section>

      {/* Canonical Leaderboard Integration Bridge */}
      <section className="flex flex-col justify-between gap-4 border-t border-[#D4AF37]/35 pt-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-[#E8C875]">
              Integrated with Canonical Leaderboard Engine
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Algorithm <span className="font-mono text-[var(--text-secondary)]">{projection.canonicalBridge.algorithmVersion}</span>
              {' · '}
              {projection.canonicalBridge.canonicalSnapshotCount} verified history snapshot{projection.canonicalBridge.canonicalSnapshotCount === 1 ? '' : 's'}
              {' · '}
              No parallel ranking engine or database created.
            </p>
          </div>
        </div>
        {onOpenCanonicalLeaderboard && (
          <button
            type="button"
            onClick={onOpenCanonicalLeaderboard}
            className="inline-flex min-h-9 shrink-0 items-center gap-2 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#E8C875] transition-colors hover:border-[#D4AF37] hover:bg-[#D4AF37]/20"
          >
            {switchButtonLabel}
            <ArrowUpRight className="h-3.5 w-3.5 text-[#E8C875]" aria-hidden="true" />
          </button>
        )}
      </section>
    </div>
  );
}
