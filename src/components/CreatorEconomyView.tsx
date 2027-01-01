import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BadgeCheck,
  CircleDollarSign,
  Clock3,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { fromNumber } from '../engine/bigNum';
import {
  CREATOR_PLATFORM_LIST,
  getCreatorAudienceMetrics,
  getCreatorTrackProgress,
  type CreatorPlatformConfig,
} from '../engine/creatorEconomy';
import type {
  CreatorActivityId,
  CreatorPlatformAccountState,
  CreatorPlatformId,
  GameState,
} from '../engine/types';
import { formatUsd } from '../utils/format';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface Props {
  state: GameState;
  onCreateAccount: (id: CreatorPlatformId) => void;
  onRunActivity: (id: CreatorPlatformId, activity: CreatorActivityId) => void;
  onClaimPayout: () => void;
}

const EMPTY_CREATOR_ACCOUNT: CreatorPlatformAccountState = {
  created: false,
  handle: '',
  followers: 0,
  totalViews: 0,
  totalQualifiedViews: 0,
  qualifiedViewsToday: 0,
  qualifiedViewsHistory: Array(30).fill(0),
  totalImpressions: 0,
  totalEngagement: 0,
  activityCount: 0,
  reputation: 0,
  paidSupporters: 0,
  pendingPayoutUsd: 0,
  lifetimeRevenueUsd: 0,
  lifetimePaidUsd: 0,
  dailyActionCount: 0,
  lastActivityDay: 1,
  lastMetricsDay: 1,
  createdAtDay: null,
  autoPublisherEnabled: true,
  followerRemainder: 0,
  impressionRemainder: 0,
  viewRemainder: 0,
  qualifiedViewRemainder: 0,
  engagementRemainder: 0,
  postRemainder: 0,
  earningsRateUsdPerSec: 0,
  viewsPerSec: 0,
  impressionsPerSec: 0,
  followersPerDay: 0,
};

function formatUsdRate(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  return '$' + safe.toFixed(6) + '/s';
}

function Progress({ value }: { value: number }) {
  const safeValue = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safeValue}
    >
      <div
        className="h-full w-full origin-left rounded-full bg-[var(--accent-gold)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `scaleX(${Math.max(0, Math.min(1, safeValue / 100))})` }}
      />
    </div>
  );
}

function PlatformStudioPanel({
  config,
  account,
  settings,
  onCreate,
  onRun,
}: {
  config: CreatorPlatformConfig;
  account: CreatorPlatformAccountState;
  settings: GameState['settings'];
  onCreate: (id: CreatorPlatformId) => void;
  onRun: (id: CreatorPlatformId, activity: CreatorActivityId) => void;
}) {
  const unlockedTracks = config.tracks.filter((track) =>
    getCreatorTrackProgress(account, track).unlocked
  ).length;

  return (
    <article
      aria-label={`${config.name} creator studio`}
      className="min-w-0 border border-[var(--border-gold)] bg-[var(--bg-surface)]"
    >
      {/* Platform Studio Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-subtle)] p-4">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center border text-sm font-black"
            style={{
              color: config.accent,
              borderColor: config.accent + '66',
              background: config.accent + '18',
            }}
          >
            {config.mark}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                className="text-lg sm:text-xl font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {config.name}
              </h2>
              {account.created ? (
                <span className="inline-flex items-center gap-1 border border-[var(--led-operational-border)] bg-[var(--led-operational-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--led-operational)]">
                  <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                  Active
                </span>
              ) : (
                <span className="border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-0.5 text-[10.5px] text-[var(--text-muted)]">
                  Not created
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {account.created
                ? `${account.handle} · ${unlockedTracks}/${config.tracks.length} revenue streams unlocked`
                : config.tagline}
            </p>
          </div>
        </div>

        {!account.created && (
          <button
            type="button"
            onClick={() => onCreate(config.id)}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 border border-[var(--accent-gold)] bg-[var(--accent-gold)] px-4 text-xs font-semibold text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Simulated Account</span>
          </button>
        )}
      </header>

      {account.created ? (
        <div className="p-4 space-y-4">
          {/* Active Platform 5-Stat Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
            <div className="bg-[var(--bg-inset)] p-3 min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                Followers
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                {account.followers.toLocaleString('en-US')}
              </div>
            </div>
            <div className="bg-[var(--bg-inset)] p-3 min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                Qualified Views
              </div>
              <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                {account.totalQualifiedViews.toLocaleString('en-US')}
              </div>
            </div>
            <div className="bg-[var(--bg-inset)] p-3 min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                Pending Payout
              </div>
              <div className="mt-0.5 truncate font-mono tabular-nums text-sm font-semibold text-[var(--accent-gold-bright)]">
                {formatUsd(fromNumber(account.pendingPayoutUsd), settings)}
              </div>
            </div>
            <div className="bg-[var(--bg-inset)] p-3 min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                Paid Out
              </div>
              <div className="mt-0.5 truncate font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)]">
                {formatUsd(fromNumber(account.lifetimePaidUsd), settings)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-2 lg:col-span-1 bg-[var(--bg-inset)] p-3 min-w-0">
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
                Est. Rate
              </div>
              <div className="mt-0.5 truncate font-mono tabular-nums text-sm font-semibold text-[var(--led-operational)]">
                {formatUsdRate(account.earningsRateUsdPerSec)}
              </div>
            </div>
          </div>

          {/* Two-column Monetization Tracks & Manual Activities */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-4 items-start">
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Monetization Tracks
                </h3>
                <span className="text-[10.5px] text-[var(--text-muted)]">
                  {unlockedTracks} / {config.tracks.length} unlocked
                </span>
              </div>
              <div className="space-y-2">
                {config.tracks.map((track) => {
                  const progress = getCreatorTrackProgress(account, track);
                  return (
                    <div
                      key={track.id}
                      className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--text-primary)]">
                            {track.label}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            {track.description}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono tabular-nums text-[10.5px] font-semibold ${
                            progress.unlocked
                              ? 'text-[var(--led-operational)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {progress.unlocked ? 'UNLOCKED' : progress.progress + '%'}
                        </span>
                      </div>
                      <div className="mt-2">
                        <Progress value={progress.unlocked ? 100 : progress.progress} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10.5px] text-[var(--text-muted)]">
                        <span>
                          {account.followers.toLocaleString('en-US')}/{track.minimumFollowers}{' '}
                          followers
                        </span>
                        <span>
                          {account.totalQualifiedViews.toLocaleString('en-US')}/
                          {track.minimumViews} views
                        </span>
                        <span>
                          {account.activityCount}/{track.minimumActivities} activities
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Earning Activities
                </h3>
                <span className="text-[10.5px] text-[var(--text-muted)]">Manual boost</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {config.activities.map((activity) => {
                  const track = config.tracks.find((item) => item.id === activity.trackId);
                  const unlocked = track
                    ? getCreatorTrackProgress(account, track).unlocked
                    : false;
                  return (
                    <button
                      key={activity.id}
                      type="button"
                      onClick={() => onRun(config.id, activity.id)}
                      className="group flex min-h-[70px] min-w-0 items-start justify-between gap-3 border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 text-left transition-colors hover:border-[var(--accent-gold)] cursor-pointer"
                    >
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-[var(--text-primary)]">
                          {activity.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                          {activity.description}
                        </span>
                        <span
                          className={`mt-1.5 block text-[10.5px] font-medium ${
                            unlocked
                              ? 'text-[var(--led-operational)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {unlocked ? `${track?.label} active` : 'Audience growth phase'}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-gold-bright)]"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="p-4 space-y-4">
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed max-w-3xl">
            {config.overview} Free simulated setup with automatic world-time publishing — no real
            social login, camera, or external account required.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                Monetization Tracks ({config.tracks.length})
              </div>
              <ul className="space-y-2">
                {config.tracks.map((track) => (
                  <li key={track.id} className="text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">{track.label}</span>
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      {track.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 space-y-2">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                Available Activities ({config.activities.length})
              </div>
              <ul className="space-y-2">
                {config.activities.map((activity) => (
                  <li key={activity.id} className="text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {activity.label}
                    </span>
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      {activity.description}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

export function CreatorEconomyView({
  state,
  onCreateAccount,
  onRunActivity,
  onClaimPayout,
}: Props) {
  const studioRef = useRef<HTMLDivElement | null>(null);
  const [selectedPlatformId, setSelectedPlatformId] = useState<CreatorPlatformId>(
    CREATOR_PLATFORM_LIST[0].id
  );

  const economy = state.creatorEconomy;
  const audience = getCreatorAudienceMetrics(state);

  const summary = useMemo(() => {
    const accounts = economy ? Object.values(economy.accounts) : [];
    return {
      count: accounts.filter((account) => account.created).length,
      followers: audience.followers,
      population: audience.population,
      capacity: audience.capacity,
      pending: accounts.reduce((sum, account) => sum + account.pendingPayoutUsd, 0),
      revenue: economy?.lifetimeRevenueUsd ?? 0,
      paid: economy?.totalPaidOutUsd ?? 0,
      impressions: accounts.reduce((sum, account) => sum + account.totalImpressions, 0),
      earningsRate: accounts.reduce(
        (sum, account) => sum + account.earningsRateUsdPerSec,
        0
      ),
    };
  }, [economy, audience.followers, audience.population, audience.capacity]);

  const activeConfig =
    CREATOR_PLATFORM_LIST.find((p) => p.id === selectedPlatformId) ?? CREATOR_PLATFORM_LIST[0];
  const activeAccount = economy?.accounts[activeConfig.id] ?? EMPTY_CREATOR_ACCOUNT;

  const handleSelectPlatform = (id: CreatorPlatformId, scrollMobile = false) => {
    setSelectedPlatformId(id);
    if (scrollMobile && studioRef.current && window.innerWidth < 768) {
      studioRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto">
      {/* Compact Media Atelier Banner */}
      <ModuleBanner
        compact
        minHeightClass="min-h-[82px] sm:min-h-[96px]"
        imageSrc={VISUAL_ASSETS.creatorStudioAtelier}
        imageAlt="Modern dark architectural creator studio with recessed champagne-gold cove lighting"
        objectPosition="68% 50%"
        kicker="Digital Media · Atelier"
        title="Creator Economy"
        description="Five simulated monetization networks synced automatically with world time."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-white/15 bg-black/55 px-3 text-[11px] text-[var(--text-secondary)] whitespace-nowrap backdrop-blur-sm">
              <Clock3 className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
              Simulation mode
            </span>
            <button
              type="button"
              onClick={onClaimPayout}
              disabled={summary.pending <= 0}
              className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-[6px] border px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                summary.pending > 0
                  ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)] hover:bg-[var(--accent-gold-bright)] cursor-pointer'
                  : 'border-white/15 bg-black/55 text-[var(--text-muted)] cursor-not-allowed backdrop-blur-sm'
              }`}
            >
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {summary.pending > 0
                  ? `Withdraw ${formatUsd(fromNumber(summary.pending), state.settings)}`
                  : 'Withdraw to Savings'}
              </span>
            </button>
          </div>
        }
      />

      {/* Balanced 5-Metric Strip (no mobile orphan) */}
      <section
        aria-label="Creator network metrics"
        className="grid grid-cols-2 lg:grid-cols-5 gap-px border border-[var(--border-subtle)] bg-[var(--border-subtle)]"
      >
        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Active Accounts
            </span>
            <Users className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-champagne)]">
            {summary.count} / {CREATOR_PLATFORM_LIST.length}
          </div>
          <div className="text-[10.5px] text-[var(--text-muted)]">Auto publishing</div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Audience
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {summary.followers.toLocaleString('en-US')} /{' '}
            {summary.population.toLocaleString('en-US')}
          </div>
          <div className="truncate text-[10.5px] text-[var(--text-muted)]">
            Cap {summary.capacity.toLocaleString('en-US')}
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Est. / Sec
            </span>
            <CircleDollarSign className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--led-operational)]">
            {formatUsdRate(summary.earningsRate)}
          </div>
          <div className="truncate text-[10.5px] text-[var(--text-muted)]">
            {formatUsd(fromNumber(summary.earningsRate * 86_400), state.settings)} / world day
          </div>
        </div>

        <div className="bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Pending
            </span>
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--accent-gold-bright)]">
            {formatUsd(fromNumber(summary.pending), state.settings)}
          </div>
          <div className="text-[10.5px] text-[var(--text-muted)]">Ready for Savings</div>
        </div>

        <div className="last:col-span-2 lg:last:col-span-1 bg-[var(--bg-surface)] px-3.5 py-2.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">
              Lifetime Revenue
            </span>
            <Wallet className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          </div>
          <div className="mt-0.5 truncate font-mono tabular-nums text-sm sm:text-base font-semibold text-[var(--text-primary)]">
            {formatUsd(fromNumber(summary.revenue), state.settings)}
          </div>
          <div className="truncate text-[10.5px] text-[var(--text-muted)]">
            {formatUsd(fromNumber(summary.paid), state.settings)} paid out
          </div>
        </div>
      </section>

      {/* Interactive 5-Platform Selector Strip */}
      <nav
        aria-label="Creator platforms"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2"
      >
        {CREATOR_PLATFORM_LIST.map((config) => {
          const acc = economy?.accounts[config.id] ?? EMPTY_CREATOR_ACCOUNT;
          const isSelected = activeConfig.id === config.id;
          return (
            <button
              key={config.id}
              type="button"
              onClick={() => handleSelectPlatform(config.id, false)}
              aria-pressed={isSelected}
              className={`last:col-span-2 sm:last:col-span-1 flex min-h-[60px] items-center gap-2.5 border px-3 py-2 text-left transition-colors cursor-pointer min-w-0 ${
                isSelected
                  ? 'border-[var(--accent-gold)] bg-[var(--bg-elevated)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-default)]'
              }`}
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center border text-[11px] font-black"
                style={{
                  color: config.accent,
                  borderColor: config.accent + '66',
                  background: config.accent + '18',
                }}
              >
                {config.mark}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block truncate text-xs font-semibold ${
                    isSelected ? 'text-[var(--accent-champagne)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {config.name}
                </span>
                <span
                  className={`block truncate text-[10.5px] ${
                    acc.created ? 'text-[var(--led-operational)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {acc.created
                    ? `${acc.followers.toLocaleString('en-US')} followers`
                    : 'Not created'}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Focused Platform Studio Panel */}
      <div ref={studioRef}>
        <PlatformStudioPanel
          config={activeConfig}
          account={activeAccount}
          settings={state.settings}
          onCreate={onCreateAccount}
          onRun={onRunActivity}
        />
      </div>

      {/* Bottom Row: All-Networks Quick Overview + Payout History */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-4 items-start">
        <section
          aria-label="All creator networks overview"
          className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              All Five Networks
            </h3>
            <span className="text-[10.5px] font-medium text-[var(--led-operational)]">
              World-time sync
            </span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {CREATOR_PLATFORM_LIST.map((config) => {
              const acc = economy?.accounts[config.id] ?? EMPTY_CREATOR_ACCOUNT;
              return (
                <div
                  key={config.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                >
                  <button
                    type="button"
                    onClick={() => handleSelectPlatform(config.id, true)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer group"
                  >
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center border text-[10px] font-black"
                      style={{
                        color: config.accent,
                        borderColor: config.accent + '55',
                        background: config.accent + '14',
                      }}
                    >
                      {config.mark}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-champagne)]">
                        {config.name}
                      </span>
                      <span className="block truncate text-[10.5px] text-[var(--text-muted)]">
                        {acc.created
                          ? `${acc.followers.toLocaleString('en-US')} followers · ${formatUsd(fromNumber(acc.pendingPayoutUsd), state.settings)} pending`
                          : 'Free simulated setup'}
                      </span>
                    </span>
                  </button>
                  {acc.created ? (
                    <button
                      type="button"
                      onClick={() => handleSelectPlatform(config.id, true)}
                      className="min-h-[34px] shrink-0 border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--accent-champagne)] cursor-pointer"
                    >
                      Open
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlatformId(config.id);
                        onCreateAccount(config.id);
                      }}
                      className="min-h-[34px] shrink-0 border border-[var(--border-gold)] bg-[var(--bg-elevated)] px-2.5 text-[11px] font-semibold text-[var(--accent-champagne)] hover:border-[var(--accent-gold)] cursor-pointer"
                    >
                      Create
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section
          aria-label="Recent payout history"
          className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2">
            <CircleDollarSign className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Recent Payout History
            </h3>
          </div>
          {economy?.payoutHistory.length ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {[...economy.payoutHistory]
                .reverse()
                .slice(0, 6)
                .map((payout) => (
                  <div
                    key={payout.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs first:pt-1 last:pb-1"
                  >
                    <div>
                      <div className="text-[var(--text-primary)]">
                        Creator payout · Day {payout.dayNumber}
                      </div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">
                        {payout.platformCount} platform(s) included
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-[var(--led-operational)]">
                      +{formatUsd(fromNumber(payout.amountUsd), state.settings)}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              No payouts yet. Creator earnings are strictly separate from corporate cash and pay
              directly into Personal Savings.
            </p>
          )}
        </section>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
        Revenue is an estimate based on qualified-view RPM, audience support, subscriptions and
        sponsorships. Real platform eligibility and payouts vary by country, format and account
        status.
      </p>
    </div>
  );
}
