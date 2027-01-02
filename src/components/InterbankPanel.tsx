import { useMemo, useState } from 'react';
import { getBpeStationOfficer } from '../engine/npc/registry';
import { BpeNpcBanner } from './bpe/BpeNpcBanner';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  CheckCircle2,
  Clock3,
  Network,
  RefreshCw,
  Send,
  ShieldCheck,
  Building2,
  Zap,
} from 'lucide-react';
import { add, formatBN, fromNumber, ZERO, cmp } from '../engine/bigNum';
import {
  createInitialBankingState,
  BANK_ACCOUNT_PRODUCTS,
  BANK_INSTITUTIONS,
} from '../engine/finance/banking';
import {
  createInitialInterbankState,
  INTERBANK_RAILS,
  INTERBANK_SIMULATION_NOTICE,
  cancelInterbankInstruction,
  processInterbankRail,
  requestInterbankReturn,
  settleInterbankBatch,
  submitInterbankTransfer,
  type InterbankCommandResult,
  type InterbankRailId,
} from '../engine/finance/interbank';
import { getPersonalAccountAvailableBalance } from '../engine/finance/core';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import { extractWorldInfrastructureContext } from '../engine/causal/facilityLifecycle';
import type { GameState } from '../engine/types';
import { getCurrencySymbol } from '../utils/format';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { StatusLED } from './ui/StatusLED';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';

interface InterbankPanelProps {
  state: GameState;
  onCommand: (action: (current: GameState) => InterbankCommandResult) => boolean;
  onOpenAccount?: () => void;
}

function usd(value: Parameters<typeof formatBN>[0], state: GameState): string {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
  });
}

function money(value: number, state: GameState): string {
  return usd(fromNumber(value), state);
}

function formatTime(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function statusName(status: string): string {
  switch (status) {
    case 'SUBMITTED': return 'Submitted';
    case 'ROUTED': return 'Routed';
    case 'CLEARED': return 'Cleared';
    case 'SETTLED': return 'Settled';
    case 'CANCELLED': return 'Canceled';
    case 'RETURN_PENDING': return 'Return pending';
    case 'RETURNED': return 'Returned';
    case 'EXCEPTION': return 'Exception';
    case 'OPEN': return 'Open';
    case 'RESOLVED': return 'Resolved';
    default: return status;
  }
}

function statusTone(status: string): 'operational' | 'warning' | 'neutral' {
  if (status === 'SETTLED' || status === 'RETURNED' || status === 'RESOLVED') return 'operational';
  if (status === 'EXCEPTION' || status === 'CANCELLED' || status === 'OPEN') return 'warning';
  return 'neutral';
}

function actionKey(prefix: string): string {
  return prefix + ':' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 10);
}

function accountName(account: {
  institutionNameSnapshot: string;
  virtualAccountNumber: string;
}): string {
  return account.institutionNameSnapshot + ' · ' + account.virtualAccountNumber;
}

export function InterbankPanel({ state, onCommand, onOpenAccount }: InterbankPanelProps) {
  const banking = state.banking ?? createInitialBankingState();
  const interbank = state.interbank ?? createInitialInterbankState();
  const activeAccounts = banking.accounts.filter((account) => account.status === 'ACTIVE');
  const distinctInstitutionIds = useMemo(
    () => Array.from(new Set(activeAccounts.map((account) => account.institutionId))),
    [activeAccounts]
  );
  const totalAvailableUsd = useMemo(
    () => activeAccounts.reduce(
      (sum, account) => add(sum, getPersonalAccountAvailableBalance(state.personalFinance, account.ledgerAccountCode)),
      ZERO
    ),
    [activeAccounts, state.personalFinance]
  );
  const defaultSource = banking.primaryReceivingAccountId ??
    activeAccounts[0]?.id ?? '';
  const [sourceAccountId, setSourceAccountId] = useState(defaultSource);
  const currentSource = activeAccounts.find((account) => account.id === sourceAccountId) ??
    activeAccounts.find((account) => account.id === defaultSource) ??
    activeAccounts[0] ?? null;
  const targets = currentSource
    ? activeAccounts.filter((account) =>
        account.id !== currentSource.id && account.institutionId !== currentSource.institutionId)
    : [];
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const destination = targets.find((account) => account.id === destinationAccountId) ??
    targets[0] ?? null;
  const [railId, setRailId] = useState<InterbankRailId>('BI_FAST_SIM');
  const [amount, setAmount] = useState('50.00');
  const selectedRail = INTERBANK_RAILS.find((rail) => rail.id === railId) ?? INTERBANK_RAILS[0];
  const sourceProduct = currentSource
    ? BANK_ACCOUNT_PRODUCTS.find((product) => product.id === currentSource.productId)
    : null;
  const numericAmount = Number(amount);
  const validAmount = Number.isFinite(numericAmount) && numericAmount > 0 &&
    Number.isSafeInteger(Math.round(numericAmount * 100)) &&
    Math.abs(numericAmount * 100 - Math.round(numericAmount * 100)) < 1e-7;
  const amountUsd = validAmount ? Math.round(numericAmount * 100) / 100 : 0;
  const feeUsd = selectedRail.feeUsd;
  const reservedUsd = amountUsd + feeUsd;
  const interbankPayload = useMemo(
    () => ({
      sourceAccountId: currentSource?.id ?? '',
      destinationAccountId: destination?.id ?? '',
      railId,
      amountUsd,
    }),
    [currentSource?.id, destination?.id, railId, amountUsd]
  );
  const interbankReadiness = useCausalReadiness(state, 'interbank_transfer', interbankPayload);
  const available = currentSource
    ? getPersonalAccountAvailableBalance(state.personalFinance, currentSource.ledgerAccountCode)
    : ZERO;
  const singleTxLimit = Math.min(
    selectedRail.maximumSingleTransferUsd,
    sourceProduct?.maximumSingleTransferUsd ?? selectedRail.maximumSingleTransferUsd
  );
  const validationMessage = !currentSource
    ? 'Select an active source account.'
    : !destination
      ? 'Select a destination account at a different BV bank.'
      : !validAmount
        ? 'Enter a valid USD amount with up to two decimal places.'
        : amountUsd > singleTxLimit
          ? `Amount exceeds the ${money(singleTxLimit, state)} per-transfer limit.`
          : amountUsd > selectedRail.maximumDailyTransferUsd
            ? `Amount exceeds the ${money(selectedRail.maximumDailyTransferUsd, state)} daily rail limit.`
            : cmp(available, fromNumber(reservedUsd)) < 0
              ? `Insufficient available balance (${usd(available, state)} available, ${money(reservedUsd, state)} needed with fee).`
              : null;
  const quoteError = Boolean(validationMessage);
  const selectedRailBatches = interbank.clearingBatches.filter((batch) => batch.railId === railId);
  const openExceptions = interbank.exceptions.filter((exception) => exception.status === 'OPEN');
  const railCounts = useMemo(() => ({
    submitted: interbank.instructions.filter((item) => item.status === 'SUBMITTED').length,
    routed: interbank.instructions.filter((item) => item.status === 'ROUTED').length,
    cleared: interbank.instructions.filter((item) => item.status === 'CLEARED').length,
    settled: interbank.instructions.filter((item) => item.status === 'SETTLED').length,
  }), [interbank.instructions]);

  const [drawerTab, setDrawerTab] = useState<'transfer' | 'clearing' | 'history'>('transfer');

  const submit = () => {
    if (quoteError || !currentSource || !destination || !validAmount) return;
    onCommand((current) => submitInterbankTransfer(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.interbank ?? createInitialInterbankState(),
      {
        idempotencyKey: actionKey('interbank-transfer'),
        sourceAccountId: currentSource.id,
        destinationAccountId: destination.id,
        railId,
        principalAmount: fromNumber(amountUsd),
        submittedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
  };

  const processRail = () => {
    onCommand((current) => processInterbankRail(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.interbank ?? createInitialInterbankState(),
      railId,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
  };

  const settleBatch = (batchId: string) => {
    onCommand((current) => settleInterbankBatch(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.interbank ?? createInitialInterbankState(),
      batchId,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
  };

  const cancelInstruction = (instructionId: string) => {
    onCommand((current) => cancelInterbankInstruction(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.interbank ?? createInitialInterbankState(),
      instructionId,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
  };

  const returnInstruction = (instructionId: string) => {
    onCommand((current) => requestInterbankReturn(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.interbank ?? createInitialInterbankState(),
      instructionId,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
  };

  const institutions = (id: string) => BANK_INSTITUTIONS.find((item) => item.id === id)?.shortName ?? id.toUpperCase();

  return (
    <section className="space-y-3">
      <BpeNpcBanner
        officer={getBpeStationOfficer('interbank')}
        wrapText
      />

      {/* Connected BV Banks & Rail Telemetry Strip */}
      <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-white/[0.08] sm:grid-cols-4">
        <div className="bg-[var(--bg-surface)] px-3 py-2">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">Connected Banks</div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--accent-champagne)]">
            {distinctInstitutionIds.length} <span className="text-[11px] font-normal text-[var(--text-muted)]">/ {BANK_INSTITUTIONS.length}</span>
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-3 py-2">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">Active Accounts</div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
            {activeAccounts.length}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-3 py-2">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">Bank Liquid</div>
          <div className="mt-0.5 truncate font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
            {usd(totalAvailableUsd, state)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-3 py-2">
          <div className="text-[10px] font-medium text-[var(--text-muted)]">In-Flight / Settled</div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
            {railCounts.submitted + railCounts.routed + railCounts.cleared}
            <span className="text-[11px] font-normal text-[var(--text-muted)]"> / {railCounts.settled}</span>
          </div>
        </div>
      </div>

      {/* 3-Tab Interbank Drawer Selector */}
      <div
        role="tablist"
        aria-label="BV Interbank network workspaces"
        className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
      >
        {([
          { id: 'transfer', label: 'Transfer', icon: Send },
          { id: 'clearing', label: `Clearing (${selectedRailBatches.length})`, icon: RefreshCw },
          { id: 'history', label: `History (${interbank.instructions.length})`, icon: Clock3 },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = drawerTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setDrawerTab(tab.id)}
              className={
                'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md px-2 py-2 text-[11px] font-semibold transition sm:text-xs ' +
                (active
                  ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                  : 'text-[var(--text-secondary)] hover:bg-white/[0.04] hover:text-[var(--text-primary)]')
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Create Transfer Instruction */}
      {drawerTab === 'transfer' && (
        <div className="space-y-3">
          <LuxuryGlassCard className="p-3.5! sm:p-4! space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Network className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Cross-bank transfer</h3>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {distinctInstitutionIds.length}/2 banks linked
              </span>
            </div>

            {activeAccounts.length < 2 || targets.length === 0 ? (
              <div className="space-y-3 rounded-xl border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3.5">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    {activeAccounts.length === 0
                      ? 'No active BV bank accounts yet'
                      : distinctInstitutionIds.length < 2
                        ? 'One more BV bank needed for interbank transfers'
                        : 'No eligible destination bank account'}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    {activeAccounts.length === 0
                      ? 'Open active accounts at two different BV institutions to transfer across BV Instant Rail or BV Batch Clearing.'
                      : `You currently have ${activeAccounts.length} active account${activeAccounts.length === 1 ? '' : 's'} at ${distinctInstitutionIds.length} bank. Open a second account at a different BV bank to unlock cross-bank transfers.`}
                  </p>
                </div>
                {onOpenAccount && (
                  <button
                    type="button"
                    onClick={onOpenAccount}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] transition hover:brightness-105 cursor-pointer"
                  >
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {activeAccounts.length === 0 ? 'Open Your First BV Bank Account' : 'Open Account at Another BV Bank'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Source account
                    <select
                      value={currentSource?.id ?? ''}
                      onChange={(event) => {
                        setSourceAccountId(event.target.value);
                        setDestinationAccountId('');
                      }}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                    >
                      {activeAccounts.map((account) => (
                        <option key={account.id} value={account.id}>{accountName(account)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Destination account
                    <select
                      value={destination?.id ?? ''}
                      onChange={(event) => setDestinationAccountId(event.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                    >
                      {targets.map((account) => (
                        <option key={account.id} value={account.id}>{accountName(account)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Transfer rail
                    <select
                      value={railId}
                      onChange={(event) => setRailId(event.target.value as InterbankRailId)}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                    >
                      {INTERBANK_RAILS.map((rail) => (
                        <option key={rail.id} value={rail.id}>
                          {rail.displayName} · {money(rail.feeUsd, state)} fee
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Amount (USD)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={singleTxLimit}
                      inputMode="decimal"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2.5 text-xs">
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Principal</div>
                    <div className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{money(amountUsd, state)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Rail Fee</div>
                    <div className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">{money(feeUsd, state)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--text-muted)]">Total Hold</div>
                    <div className="font-mono font-semibold tabular-nums text-[var(--accent-champagne)]">{money(reservedUsd, state)}</div>
                  </div>
                </div>

                {validationMessage && (
                  <p role="alert" className="rounded-lg border border-[#735D24] bg-[#D4AF37]/10 px-3 py-2 text-[11px] leading-snug text-[#E8C875]">
                    {validationMessage}
                  </p>
                )}

                <CausalReadinessNotice
                  readiness={interbankReadiness.readiness}
                  isStale={interbankReadiness.isStale}
                  staleReason={interbankReadiness.staleReason}
                  onRevalidate={interbankReadiness.revalidate}
                  compact
                />

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    Available: {usd(available, state)} · Limit {money(singleTxLimit, state)}/tx
                  </div>
                  <button
                    type="button"
                    disabled={quoteError}
                    onClick={submit}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Submit transfer
                  </button>
                </div>
              </>
            )}
          </LuxuryGlassCard>

          {/* Rail Comparison Reference */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            {INTERBANK_RAILS.map((rail) => {
              const isSelected = rail.id === railId;
              const isInstant = rail.processingMode === 'REAL_TIME_SIM';
              return (
                <button
                  key={rail.id}
                  type="button"
                  onClick={() => setRailId(rail.id)}
                  className={
                    'rounded-xl border p-3 text-left transition cursor-pointer ' +
                    (isSelected
                      ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/[0.08]'
                      : 'border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--border-gold)]')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      {isInstant ? (
                        <Zap className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      ) : (
                        <Clock3 className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                      )}
                      {rail.displayName}
                    </span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-champagne)]">
                      {money(rail.feeUsd, state)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
                    {isInstant ? 'Real-time settlement upon rail processing' : 'Scheduled 24h batch clearing window'}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5 text-[10px] tabular-nums text-[var(--text-muted)]">
                    <span>Max {money(rail.maximumSingleTransferUsd, state)}/tx</span>
                    <span>Daily {money(rail.maximumDailyTransferUsd, state)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Switching & Clearing */}
      {drawerTab === 'clearing' && (
        <LuxuryGlassCard className="p-3.5! sm:p-4! space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Switching &amp; clearing</h3>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                {selectedRail.displayName} · Instant settles immediately; Batch clears on its scheduled window.
              </p>
            </div>
            <button
              type="button"
              onClick={processRail}
              disabled={!interbank.instructions.some((item) => (item.railId === railId && item.status === 'SUBMITTED') || (item.railId === railId && item.status === 'ROUTED'))}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-semibold text-[#E8C875] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Process rail
            </button>
          </div>
          <div className="space-y-2">
            {selectedRailBatches.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-muted)]">
                No clearing batches awaiting settlement on {selectedRail.displayName}.
              </div>
            ) : selectedRailBatches.slice().reverse().slice(0, 10).map((batch) => (
              <div key={batch.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">{batch.id}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{batch.instructionIds.length} entries · Principal {usd(batch.totalPrincipal, state)} · Fee {usd(batch.totalNetworkFees, state)}</div>
                  </div>
                  <StatusLED size="sm" tone={batch.status === 'EXCEPTION' ? 'warning' : 'neutral'} label={statusName(batch.status)} />
                </div>
                <div className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2">
                  {batch.participantPositions.map((position) => (
                    <div key={position.participantId} className="flex flex-wrap justify-between gap-2 text-[11px]">
                      <span className="text-[var(--text-secondary)]">{institutions(position.participantId.replace(/^ibp-/, ''))}</span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)]">Debit {usd(position.grossDebits, state)} · Credit {usd(position.grossCredits, state)} · Net {usd(position.netPayable, state)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-[var(--text-muted)]">Due: {formatTime(batch.settlementDueAt)}</span>
                  <button
                    type="button"
                    disabled={batch.status !== 'CLEARED' && batch.status !== 'EXCEPTION'}
                    onClick={() => settleBatch(batch.id)}
                    className="min-h-[34px] rounded-lg border border-[#D4AF37]/45 px-3 py-1 text-[11px] font-semibold text-[#E8C875] disabled:opacity-35 cursor-pointer"
                  >
                    {batch.status === 'EXCEPTION' ? 'Retry settlement' : 'Settle batch'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </LuxuryGlassCard>
      )}

      {/* Tab 3: History & Reconciliation Alerts */}
      {drawerTab === 'history' && (
        <div className="space-y-3">
          <LuxuryGlassCard className="p-3.5! sm:p-4! space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Clock3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Transfer instructions</h3>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">{interbank.instructions.length} total</span>
            </div>
            {interbank.instructions.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-muted)]">
                No interbank transfer instructions yet.
              </div>
            ) : (
              <div className="space-y-2">
                {interbank.instructions.slice().reverse().slice(0, 20).map((instruction) => {
                  const source = banking.accounts.find((account) => account.id === instruction.sourceAccountId);
                  const target = banking.accounts.find((account) => account.id === instruction.destinationAccountId);
                  const canCancel = instruction.status === 'SUBMITTED' || instruction.status === 'ROUTED';
                  const canReturn = instruction.status === 'SETTLED' && !instruction.returnInstructionId;
                  return (
                    <div key={instruction.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {source?.institutionNameSnapshot ?? instruction.sourceInstitutionId} → {target?.institutionNameSnapshot ?? instruction.destinationInstitutionId}
                          </div>
                          <div className="truncate text-[10px] text-[var(--text-muted)]">
                            {instruction.id} · {instruction.railId === 'BI_FAST_SIM' ? 'BV Instant' : 'BV Batch'}
                          </div>
                        </div>
                        <StatusLED size="sm" tone={statusTone(instruction.status)} label={statusName(instruction.status)} />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {usd(instruction.principalAmount, state)}{' '}
                          <span className="text-[10px] font-normal text-[var(--text-muted)]">+ {usd(instruction.feeAmount, state)}</span>
                        </div>
                        <span className="text-[10px] text-[var(--text-muted)]">{formatTime(instruction.submittedAt)}</span>
                      </div>
                      {(canCancel || canReturn) && (
                        <div className="mt-2 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-2">
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => cancelInstruction(instruction.id)}
                              className="min-h-[34px] rounded-lg border border-[#3F3F46] bg-[#1C1C1E] px-3 py-1 text-[11px] font-semibold text-[#FFFFFF] hover:border-[#FFFFFF]/45 cursor-pointer"
                            >
                              Cancel &amp; release
                            </button>
                          )}
                          {canReturn && (
                            <button
                              type="button"
                              onClick={() => returnInstruction(instruction.id)}
                              className="min-h-[34px] rounded-lg border border-[var(--border-gold)] px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                            >
                              Request reversal
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3.5! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[var(--text-primary)]">Exceptions &amp; reconciliation</h3>
              </div>
              <span className="text-[10px] text-[var(--text-muted)] tabular-nums">{interbank.messages.length} msgs · {openExceptions.length} open</span>
            </div>
            {openExceptions.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 py-2.5 text-xs text-[#E8C875]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" /> All clearing lines reconciled.
              </div>
            ) : (
              <div className="space-y-2">
                {openExceptions.map((exception) => (
                  <div key={exception.id} className="rounded-xl border border-[var(--border-gold)] bg-[var(--accent-gold)]/5 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">{exception.code}</span>
                      <StatusLED size="sm" tone="warning" label={statusName(exception.status)} />
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">{exception.message}</p>
                  </div>
                ))}
              </div>
            )}
          </LuxuryGlassCard>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 py-2 text-[11px] leading-snug text-[var(--text-muted)]">
        <ArrowDownLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
        <span>
          Transfers move funds across your own BV accounts inside Financial Core. Clearing holds zero player equity. {INTERBANK_SIMULATION_NOTICE}
        </span>
      </div>
    </section>
  );
}

