import { useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building2,
  Compass,
  Globe2,
  Landmark,
  PieChart,
  QrCode,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  BPE_INSTITUTIONS,
  type BpeInstitutionId,
} from '../../engine/finance/bpeCatalog';
import type { MonetaryPolicySnapshot } from '../../engine/finance/monetaryAuthority';
import { formatMinorUnits } from '../../engine/finance/money';
import { getBpeStationOfficer } from '../../engine/npc/registry';
import { BpeNpcBanner } from './BpeNpcBanner';

export type BpeSceneId = 'hub' | 'lobby' | 'atm' | 'wallet-qr' | 'fx' | 'pfm';

interface DistrictHubSceneProps {
  policy: MonetaryPolicySnapshot;
  accountsByBpeId: Record<BpeInstitutionId, number>;
  fxVaultCount: number;
  activeCardCount: number;
  onEnterBank: (institutionId: BpeInstitutionId) => void;
  onNavigateScene: (scene: BpeSceneId) => void;
}

const DISTRICT_GUIDE = getBpeStationOfficer('hub');

function institutionIcon(id: BpeInstitutionId) {
  switch (id) {
    case 'bv-national': return Landmark;
    case 'bv-digital': return Smartphone;
    case 'bv-merchant': return Building2;
    case 'bv-international': return Globe2;
    case 'bv-wallet': return Wallet;
  }
}

export function DistrictHubScene({
  policy,
  accountsByBpeId,
  fxVaultCount,
  activeCardCount,
  onEnterBank,
  onNavigateScene,
}: DistrictHubSceneProps) {
  const [viewMode, setViewMode] = useState<'stations' | 'policy'>('stations');

  return (
    <div className="space-y-2.5">
      <BpeNpcBanner
        officer={DISTRICT_GUIDE}
        secondaryNote={`Policy Rate: ${(Number(policy.policyRateBps) / 100).toFixed(2)}% APR · Inflation: ${(Number(policy.inflationIndexBps) / 100).toFixed(1)}% · BV Instant Fee: ${formatMinorUnits(policy.rails.BV_INSTANT.baseFeeMinor, 'USD', { compact: false })}`}
      />

      {/* Section Header + Sub-View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base">
            Financial District
          </h2>
          <p className="hidden text-[11px] text-[var(--text-muted)] sm:block">
            Choose an institution or street station to enter.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="District view mode"
          className="inline-grid grid-cols-2 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'stations'}
            onClick={() => setViewMode('stations')}
            className={
              'inline-flex min-h-[38px] items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold transition ' +
              (viewMode === 'stations'
                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
            }
          >
            <Building2 className="h-3 w-3" aria-hidden="true" />
            Stations
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'policy'}
            onClick={() => setViewMode('policy')}
            className={
              'inline-flex min-h-[38px] items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold transition ' +
              (viewMode === 'policy'
                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
            }
          >
            <Compass className="h-3 w-3" aria-hidden="true" />
            Live Policy
          </button>
        </div>
      </div>

      {viewMode === 'stations' ? (
        <section className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {BPE_INSTITUTIONS.map((inst) => {
              const Icon = institutionIcon(inst.id);
              const instPolicy = policy.institutions[inst.id];
              const ownedCount = accountsByBpeId[inst.id] ?? 0;
              const apyPct = (Number(instPolicy.savingsAnnualYieldBps) / 100).toFixed(2);
              const monthlyFee = formatMinorUnits(instPolicy.monthlyMaintenanceFeeMinor, 'USD', { compact: false });
              const handleEnter = () => {
                if (inst.id === 'bv-wallet') onNavigateScene('wallet-qr');
                else if (inst.id === 'bv-international') onNavigateScene('fx');
                else onEnterBank(inst.id);
              };
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={handleEnter}
                  className="group flex w-full min-w-0 flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-left transition hover:border-[var(--border-gold-strong)] sm:p-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                            {inst.displayName}
                          </div>
                          <div className="truncate text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">
                            {inst.isBank ? (inst.hasPhysicalBranches ? 'Branch & Digital Bank' : 'Branchless Digital Bank') : 'E-Money Service'}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]" title={inst.tagline}>
                      {inst.tagline}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px] sm:text-[11px]">
                    <span className="truncate text-[var(--text-muted)]">
                      {inst.isBank ? `${apyPct}% APY · ${monthlyFee}/mo` : '0% interest · BV-QR ready'}
                    </span>
                    <span className="shrink-0 font-semibold text-[var(--text-primary)]">
                      {inst.id === 'bv-international'
                        ? `${fxVaultCount} FX vault${fxVaultCount === 1 ? '' : 's'}`
                        : ownedCount > 0
                          ? `${ownedCount} account${ownedCount === 1 ? '' : 's'}`
                          : inst.officer.name}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Street Destination: ATM */}
            <button
              type="button"
              onClick={() => onNavigateScene('atm')}
              className="group flex w-full min-w-0 flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-left transition hover:border-[var(--border-gold-strong)] sm:p-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Banknote className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">BV-ATM Booth &amp; Cards</div>
                      <div className="truncate text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-muted)]">BV On-Us &amp; BV Link</div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--accent-gold)]" aria-hidden="true" />
                </div>
                <p className="mt-1.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                  Issue BV Pay debit cards, set your in-game PIN, withdraw real bill denominations, or deposit pocket cash.
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px] sm:text-[11px]">
                <span className="truncate text-[var(--text-muted)]">
                  BV Link fee: {formatMinorUnits(policy.atmNetworkFeesMinor.BV_LINK, 'USD', { compact: false })}
                </span>
                <span className="shrink-0 font-semibold text-[var(--text-primary)]">
                  {activeCardCount} active card{activeCardCount === 1 ? '' : 's'}
                </span>
              </div>
            </button>

            {/* PFM Desk Full-Row Strip */}
            <button
              type="button"
              onClick={() => onNavigateScene('pfm')}
              className="group flex w-full min-w-0 items-center justify-between gap-3 rounded-xl border border-[var(--border-gold)] bg-[var(--accent-gold)]/[0.06] px-3 py-2 text-left transition hover:border-[var(--border-gold-strong)] sm:col-span-2 lg:col-span-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <PieChart className="h-5 w-5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Personal Ledger Desk (PFM) &amp; Owner Compensation</div>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    Financial coach, virtual envelopes (BV Reserve &amp; BV Pocket), goals, anti-exploit badges, and legal company payouts.
                  </p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[var(--accent-gold)]">
                Enter desk <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-2">
          {/* Desktop / Tablet Policy Table */}
          <div className="hidden overflow-x-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] sm:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-default)] text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  <th className="px-3 py-2">Institution</th>
                  <th className="px-3 py-2">Monthly Fee</th>
                  <th className="px-3 py-2">Savings APY</th>
                  <th className="px-3 py-2">Daily Limit</th>
                  <th className="px-3 py-2">ATM / Speed</th>
                  <th className="px-3 py-2 text-right">Reputation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {BPE_INSTITUTIONS.map((inst) => {
                  const p = policy.institutions[inst.id];
                  return (
                    <tr key={inst.id} className="hover:bg-[var(--bg-inset)]/60">
                      <td className="px-3 py-2">
                        <div className="font-semibold text-[var(--text-primary)]">{inst.shortName}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{inst.strengths[0]}</div>
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[var(--text-secondary)]">
                        {formatMinorUnits(p.monthlyMaintenanceFeeMinor, 'USD', { compact: false })}
                      </td>
                      <td className="px-3 py-2 tabular-nums font-semibold text-[var(--text-primary)]">
                        {(Number(p.savingsAnnualYieldBps) / 100).toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 tabular-nums text-[var(--text-secondary)]">
                        {formatMinorUnits(p.maximumDailyTransferMinor, 'USD', { compact: true })}
                      </td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">
                        ATM {inst.atmCoverageScore}/5 · Speed {inst.settlementSpeedScore}/5
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-[var(--text-secondary)]">
                        {inst.reputationScore}/100
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Policy Cards */}
          <div className="space-y-2 sm:hidden">
            {BPE_INSTITUTIONS.map((inst) => {
              const p = policy.institutions[inst.id];
              return (
                <div key={inst.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">{inst.shortName}</span>
                    <span className="font-mono text-[11px] font-semibold text-[var(--accent-gold)]">
                      {(Number(p.savingsAnnualYieldBps) / 100).toFixed(2)}% APY
                    </span>
                  </div>
                  <div className="mt-1 grid grid-cols-3 gap-1 text-[10px] text-[var(--text-secondary)]">
                    <span>Fee: {formatMinorUnits(p.monthlyMaintenanceFeeMinor, 'USD', { compact: false })}</span>
                    <span>Limit: {formatMinorUnits(p.maximumDailyTransferMinor, 'USD', { compact: true })}</span>
                    <span className="text-right">Rep: {inst.reputationScore}/100</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
            <QrCode className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Every fee, yield, and transfer limit above updates dynamically from BV Monetary Authority policy.</span>
          </div>
        </section>
      )}
    </div>
  );
}

