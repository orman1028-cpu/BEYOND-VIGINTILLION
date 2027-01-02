import { useState } from 'react';
import { getBpeInstitutionOfficers } from '../engine/npc/registry';
import { BpeNpcBanner } from './bpe/BpeNpcBanner';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BadgeCheck,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import { formatBN, fromNumber, ZERO, eq, sub } from '../engine/bigNum';
import {
  BANK_INSTITUTIONS,
  createInitialBankingState,
} from '../engine/finance/banking';
import {
  createInitialWalletPaymentsState,
  getMerchantSettlementSummary,
  getWalletAvailableBalance,
  getWalletBalance,
  authorizeMerchantQrPayment,
  approveMerchantOnboarding,
  cancelMerchantQrPayment,
  cancelWalletTransfer,
  captureMerchantQrPayment,
  cashOutWallet,
  createDynamicMerchantQr,
  createMerchantSettlementBatch,
  refundMerchantPayment,
  settleMerchantSettlementBatch,
  settleWalletTransfer,
  submitMerchantOnboarding,
  submitWalletTransfer,
  topUpWallet,
  WALLET_PAYMENT_SIMULATION_NOTICE,
  type WalletPaymentCommandResult,
  type WalletPaymentSourceKind,
} from '../engine/finance/walletPayments';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import { extractWorldInfrastructureContext } from '../engine/causal/facilityLifecycle';
import type { GameState } from '../engine/types';
import { getCurrencySymbol } from '../utils/format';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { StatusLED } from './ui/StatusLED';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';
import { useMemo } from 'react';

interface WalletPaymentsPanelProps {
  state: GameState;
  onCommand: (action: (current: GameState) => WalletPaymentCommandResult) => boolean;
}

function money(value: Parameters<typeof formatBN>[0], state: GameState): string {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
  });
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: 'Active',
    FROZEN: 'Frozen',
    CLOSED: 'Closed',
    PENDING_REVIEW: 'Pending review',
    SUSPENDED: 'Suspended',
    AUTHORIZED: 'Authorized',
    CAPTURED: 'Captured',
    SETTLED: 'Settled',
    CANCELLED: 'Canceled',
    PARTIALLY_REFUNDED: 'Partially refunded',
    REFUNDED: 'Fully refunded',
    READY: 'Ready for settlement',
    EXCEPTION: 'Exception',
    SUBMITTED: 'Submitted',
    CONSUMED: 'Consumed',
    EXPIRED: 'Expired',
  };
  return labels[status] ?? status;
}

function statusTone(status: string): 'operational' | 'warning' | 'neutral' {
  if (['ACTIVE', 'SETTLED', 'CAPTURED', 'REFUNDED'].includes(status)) return 'operational';
  if (['EXCEPTION', 'SUSPENDED', 'FROZEN', 'CANCELLED', 'EXPIRED'].includes(status)) return 'warning';
  return 'neutral';
}

function commandKey(prefix: string): string {
  return prefix + ':' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 10);
}

export function WalletPaymentsPanel({ state, onCommand }: WalletPaymentsPanelProps) {
  const banking = state.banking ?? createInitialBankingState();
  const walletState = state.walletPayments ?? createInitialWalletPaymentsState(
    getWorldTimeSnapshot(state.worldTime).calendarTimestamp
  );
  const wallet = walletState.walletAccounts[0] ?? null;
  const provider = wallet
    ? walletState.providers.find((item) => item.id === wallet.providerId) ?? null
    : null;
  const activeBanks = banking.accounts.filter((account) => account.status === 'ACTIVE');
  const [topUpBankId, setTopUpBankId] = useState(activeBanks[0]?.id ?? '');
  const [cashOutBankId, setCashOutBankId] = useState(activeBanks[0]?.id ?? '');
  const selectedTopUpBankId = activeBanks.some((account) => account.id === topUpBankId)
    ? topUpBankId
    : activeBanks[0]?.id ?? '';
  const selectedCashOutBankId = activeBanks.some((account) => account.id === cashOutBankId)
    ? cashOutBankId
    : activeBanks[0]?.id ?? '';
  const [topUpAmount, setTopUpAmount] = useState('100.00');
  const [cashOutAmount, setCashOutAmount] = useState('50.00');
  const [contactId, setContactId] = useState(walletState.contacts[0]?.id ?? '');
  const [walletTransferAmount, setWalletTransferAmount] = useState('25.00');
  const [paymentSourceKind, setPaymentSourceKind] = useState<WalletPaymentSourceKind>('WALLET');
  const [paymentSourceId, setPaymentSourceId] = useState(wallet?.id ?? '');
  const [qrCodeId, setQrCodeId] = useState(walletState.qrCodes[0]?.id ?? '');
  const [paymentAmount, setPaymentAmount] = useState('25.00');
  const [dynamicMerchantId, setDynamicMerchantId] = useState(walletState.merchants[0]?.id ?? '');
  const [dynamicAmount, setDynamicAmount] = useState('35.00');
  const [merchantName, setMerchantName] = useState('');
  const [merchantCategory, setMerchantCategory] = useState('Retail');
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});

  const available = wallet ? getWalletAvailableBalance(state.personalFinance, wallet) : ZERO;
  const posted = wallet ? getWalletBalance(state.personalFinance, wallet) : ZERO;
  const topUpNumeric = Number(topUpAmount);
  const cashOutNumeric = Number(cashOutAmount);
  const transferNumeric = Number(walletTransferAmount);
  const paymentNumeric = Number(paymentAmount);
  const dynamicNumeric = Number(dynamicAmount);
  const positiveCents = (n: number) => Number.isFinite(n) && n > 0 &&
    Math.abs(n * 100 - Math.round(n * 100)) < 1e-7;
  const topUpValid = positiveCents(topUpNumeric);
  const cashOutValid = positiveCents(cashOutNumeric);
  const transferValid = positiveCents(transferNumeric);
  const paymentValid = positiveCents(paymentNumeric);
  const dynamicValid = positiveCents(dynamicNumeric);
  const topUpCausalPayload = useMemo(
    () => ({
      bankAccountId: selectedTopUpBankId,
      walletAccountId: wallet?.id ?? '',
      amountUsd: topUpValid ? topUpNumeric : 0,
    }),
    [selectedTopUpBankId, wallet?.id, topUpValid, topUpNumeric]
  );
  const topUpReadiness = useCausalReadiness(state, 'wallet_topup', topUpCausalPayload);
  const selectedQr = walletState.qrCodes.find((qr) => qr.id === qrCodeId) ?? null;
  const selectedSourceAccount = paymentSourceKind === 'BANK'
    ? banking.accounts.find((account) => account.id === paymentSourceId) ?? null
    : walletState.walletAccounts.find((item) => item.id === paymentSourceId) ?? null;
  const selectedPaymentAmount = selectedQr?.mode === 'MPM_DYNAMIC'
    ? selectedQr.amount
    : paymentValid ? fromNumber(paymentNumeric) : ZERO;
  const activeSettlementBatches = walletState.settlementBatches.filter((batch) =>
    batch.status !== 'SETTLED');
  const recentPayments = walletState.paymentInstructions.slice().reverse().slice(0, 15);
  const contactTransfers = walletState.walletTransfers.slice().reverse().slice(0, 10);
  const activeQrCodes = walletState.qrCodes.filter((qr) =>
    qr.status === 'ACTIVE' || qr.status === 'RESERVED');
  const activeMerchants = walletState.merchants.filter((merchant) => merchant.status === 'ACTIVE');
  const [settlementMerchantId, setSettlementMerchantId] = useState(activeMerchants[0]?.id ?? '');
  const settlementMerchant = walletState.merchants.find((merchant) =>
    merchant.id === settlementMerchantId) ?? activeMerchants[0] ?? null;

  const accountName = (id: string) => {
    const account = banking.accounts.find((item) => item.id === id);
    return account
      ? (BANK_INSTITUTIONS.find((institution) => institution.id === account.institutionId)?.shortName ??
        account.institutionNameSnapshot) + ' · ' + account.virtualAccountNumber
      : id;
  };

  const walletTopUp = () => {
    if (!wallet || wallet.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE' || !topUpValid || !selectedTopUpBankId) return;
    onCommand((current) => topUpWallet(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('wallet-topup'),
        bankAccountId: selectedTopUpBankId,
        walletAccountId: wallet.id,
        amount: fromNumber(topUpNumeric),
        postedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
  };

  const walletCashOut = () => {
    if (!wallet || wallet.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE' || !cashOutValid || !selectedCashOutBankId) return;
    onCommand((current) => cashOutWallet(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('wallet-cashout'),
        walletAccountId: wallet.id,
        bankAccountId: selectedCashOutBankId,
        amount: fromNumber(cashOutNumeric),
        postedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
  };

  const submitContactTransfer = () => {
    if (!wallet || !transferValid || !contactId) return;
    onCommand((current) => submitWalletTransfer(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('wallet-contact-transfer'),
        walletAccountId: wallet.id,
        contactId,
        amount: fromNumber(transferNumeric),
        submittedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
  };

  const settleContactTransfer = (id: string) => onCommand((current) => settleWalletTransfer(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const cancelContactTransfer = (id: string) => onCommand((current) => cancelWalletTransfer(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const createDynamicQr = () => {
    if (!dynamicMerchantId || !dynamicValid) return;
    onCommand((current) => createDynamicMerchantQr(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('dynamic-qr'),
        merchantId: dynamicMerchantId,
        amount: fromNumber(dynamicNumeric),
        createdAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      }
    ));
  };

  const authorizeQr = () => {
    if (!selectedQr || !selectedSourceAccount || !selectedPaymentAmount) return;
    onCommand((current) => {
      const result = authorizeMerchantQrPayment(
        current.personalFinance,
        current.banking ?? createInitialBankingState(),
        current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
        {
          idempotencyKey: commandKey('merchant-qr-pay'),
          qrCodeId: selectedQr.id,
          sourceKind: paymentSourceKind,
          sourceId: selectedSourceAccount.id,
          ...(selectedQr.mode === 'MPM_STATIC' ? { amount: fromNumber(paymentNumeric) } : {}),
          initiatedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
        },
        extractWorldInfrastructureContext(current)
      );
            return result;
    });
  };

  const captureQrPayment = (id: string) => onCommand((current) => captureMerchantQrPayment(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const cancelQrPayment = (id: string) => onCommand((current) => cancelMerchantQrPayment(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const createMerchant = () => {
    if (!merchantName.trim() || !merchantCategory.trim()) return;
    onCommand((current) => submitMerchantOnboarding(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('merchant-onboarding'),
        displayName: merchantName,
        category: merchantCategory,
        submittedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      }
    ));
    setMerchantName('');
  };

  const approveMerchant = (id: string) => onCommand((current) => approveMerchantOnboarding(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const createMerchantBatch = (merchantId: string) => onCommand((current) => createMerchantSettlementBatch(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    {
      idempotencyKey: commandKey('merchant-settlement'),
      merchantId,
      createdAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
    }
  ));

  const settleMerchantBatch = (id: string) => onCommand((current) => settleMerchantSettlementBatch(
    current.personalFinance,
    current.banking ?? createInitialBankingState(),
    current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
    id,
    getWorldTimeSnapshot(current.worldTime).calendarTimestamp
  ));

  const refundPayment = (id: string) => {
    const amount = Number(refundAmounts[id] ?? '');
    if (!positiveCents(amount)) return;
    onCommand((current) => refundMerchantPayment(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.walletPayments ?? createInitialWalletPaymentsState(getWorldTimeSnapshot(current.worldTime).calendarTimestamp),
      {
        idempotencyKey: commandKey('merchant-refund'),
        paymentInstructionId: id,
        amount: fromNumber(amount),
        refundedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      }
    ));
  };

  const [walletTab, setWalletTab] = useState<'wallet' | 'qr' | 'merchants'>('wallet');
  const [qrModeTab, setQrModeTab] = useState<'pay' | 'issue'>('pay');

  const statTiles = [
    { label: 'Posted Balance', value: money(posted, state) },
    { label: 'Available Balance', value: money(available, state) },
    { label: 'Captured QR', value: String(walletState.paymentInstructions.filter((p) => p.status !== 'AUTHORIZED' && p.status !== 'CANCELLED').length) },
    { label: 'Active Merchants', value: String(activeMerchants.length) },
  ];

  return (
    <section className="space-y-2">
      <BpeNpcBanner
        officer={getBpeInstitutionOfficers('bv-wallet').primary}
        secondaryNote={`${provider?.displayName ?? 'BV Wallet Services'} · ${WALLET_PAYMENT_SIMULATION_NOTICE}`}
      />

      {/* Compact 4-Metric Strip */}
      <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-white/[0.08] lg:grid-cols-4">
        {statTiles.map((tile) => (
          <div key={tile.label} className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
            <div className="truncate text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">{tile.label}</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">{tile.value}</div>
          </div>
        ))}
      </div>

      {/* 3-Tab Sub-Workspace */}
      <div
        role="tablist"
        aria-label="BV Wallet and QR workspaces"
        className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
      >
        {([
          { id: 'wallet', label: 'Wallet & P2P', shortLabel: 'Wallet & P2P', icon: Wallet },
          { id: 'qr', label: `BV-QR Checkout (${recentPayments.length})`, shortLabel: `BV-QR (${recentPayments.length})`, icon: QrCode },
          { id: 'merchants', label: `Merchants (${activeMerchants.length})`, shortLabel: `Merchants (${activeMerchants.length})`, icon: Store },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = walletTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setWalletTab(tab.id)}
              className={
                'inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold transition sm:text-xs ' +
                (active ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate sm:hidden">{tab.shortLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Top-up, Cash-out & Peer-to-Peer */}
      {walletTab === 'wallet' && (
        <div className="grid max-h-[235px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-3">
          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Top up wallet</h3>
            </div>
            {!wallet || activeBanks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Open an active BV bank account first.</p>
            ) : (
              <>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Source bank account
                  <select value={selectedTopUpBankId} onChange={(event) => setTopUpBankId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                    {activeBanks.map((account) => <option key={account.id} value={account.id}>{accountName(account.id)}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Amount (USD)
                  <input aria-label="Wallet top-up amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={topUpAmount} onChange={(event) => setTopUpAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
                </label>
                <button type="button" disabled={!topUpValid || !selectedTopUpBankId || !wallet || wallet.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE'} onClick={walletTopUp} className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                  Top up from bank
                </button>
                <CausalReadinessNotice
                  readiness={topUpReadiness.readiness}
                  isStale={topUpReadiness.isStale}
                  staleReason={topUpReadiness.staleReason}
                  onRevalidate={topUpReadiness.revalidate}
                  compact
                />
              </>
            )}
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Cash out to bank</h3>
            </div>
            {!wallet || activeBanks.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Open an active BV bank account first.</p>
            ) : (
              <>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Destination bank account
                  <select value={selectedCashOutBankId} onChange={(event) => setCashOutBankId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                    {activeBanks.map((account) => <option key={account.id} value={account.id}>{accountName(account.id)}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Amount (USD)
                  <input aria-label="Wallet cash-out amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={cashOutAmount} onChange={(event) => setCashOutAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
                </label>
                <button type="button" disabled={!cashOutValid || !selectedCashOutBankId || !wallet || wallet.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE' || eq(available, ZERO)} onClick={walletCashOut} className="w-full rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#E8C875] disabled:opacity-40">
                  Withdraw to bank
                </button>
              </>
            )}
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Send className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Peer-to-peer transfer</h3>
              </div>
              <span className="text-[10px] text-[var(--text-muted)]">Fee {money(fromNumber(provider?.walletTransferFeeUsd ?? 0), state)}</span>
            </div>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Contact
              <select value={contactId} onChange={(event) => setContactId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                {walletState.contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.displayName} · {contact.maskedWalletId}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 space-y-1 text-[11px] text-[var(--text-secondary)]">
                Amount (USD)
                <input aria-label="Wallet transfer amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={walletTransferAmount} onChange={(event) => setWalletTransferAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
              </label>
              <button type="button" disabled={!transferValid || !wallet} onClick={submitContactTransfer} className="shrink-0 rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                Send
              </button>
            </div>
            {contactTransfers.length > 0 && (
              <div className="max-h-[100px] space-y-1 overflow-y-auto border-t border-[var(--border-subtle)] pt-1.5 pr-0.5">
                {contactTransfers.map((transfer) => {
                  const contact = walletState.contacts.find((item) => item.id === transfer.contactId);
                  return (
                    <div key={transfer.id} className="flex items-center justify-between gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2 py-1 text-[10px]">
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {contact?.displayName ?? 'Contact'} · {money(transfer.principalAmount, state)}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        <StatusLED size="sm" tone={statusTone(transfer.status)} label={statusLabel(transfer.status)} />
                        {transfer.status === 'SUBMITTED' && (
                          <>
                            <button type="button" onClick={() => settleContactTransfer(transfer.id)} className="rounded border border-[#D4AF37]/45 px-1.5 py-0.5 font-semibold text-[#E8C875]">Settle</button>
                            <button type="button" onClick={() => cancelContactTransfer(transfer.id)} className="rounded border border-[var(--border-default)] px-1.5 py-0.5 text-[var(--text-secondary)]">Cancel</button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </LuxuryGlassCard>
        </div>
      )}

      {/* Tab 2: BV-QR Checkout & Payment Instructions */}
      {walletTab === 'qr' && (
        <div className="grid max-h-[235px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">BV-QR checkout</h3>
              </div>
              <div className="inline-grid grid-cols-2 gap-0.5 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-0.5 text-[10px]">
                <button type="button" onClick={() => setQrModeTab('pay')} className={'px-2 py-0.5 font-semibold ' + (qrModeTab === 'pay' ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)]')}>Pay QR</button>
                <button type="button" onClick={() => setQrModeTab('issue')} className={'px-2 py-0.5 font-semibold ' + (qrModeTab === 'issue' ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)]')}>Issue QR</button>
              </div>
            </div>

            {qrModeTab === 'pay' ? (
              <div className="space-y-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Merchant QR
                    <select value={qrCodeId} onChange={(event) => setQrCodeId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {activeQrCodes.map((qr) => <option key={qr.id} value={qr.id}>{walletState.merchants.find((m) => m.id === qr.merchantId)?.displayName ?? qr.merchantId} · {qr.mode === 'MPM_STATIC' ? 'Static' : 'Dynamic'}</option>)}
                    </select>
                  </label>
                  <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Funding source
                    <select value={paymentSourceKind + ':' + paymentSourceId} onChange={(event) => {
                      const [kind, id] = event.target.value.split(':');
                      setPaymentSourceKind(kind as WalletPaymentSourceKind);
                      setPaymentSourceId(id);
                    }} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {wallet && <option value={'WALLET:' + wallet.id}>BV Wallet</option>}
                      {activeBanks.map((account) => <option key={account.id} value={'BANK:' + account.id}>{accountName(account.id)}</option>)}
                    </select>
                  </label>
                </div>
                {selectedQr?.mode === 'MPM_STATIC' && (
                  <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Amount (USD)
                    <input aria-label="QR payment amount" type="number" min="0.01" step="0.01" inputMode="decimal" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                  </label>
                )}
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="truncate font-mono text-[11px] text-[var(--text-primary)]" title={selectedQr?.code}>{selectedQr?.code ?? 'Select a merchant QR code'}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Mode: {selectedQr?.mode === 'MPM_DYNAMIC' ? 'Dynamic ' + (selectedQr.amount ? money(selectedQr.amount, state) : '') : 'Customer-entered amount'}</div>
                </div>
                <button type="button" disabled={!selectedQr || !selectedSourceAccount || !selectedPaymentAmount || selectedQr.status !== 'ACTIVE' || (selectedQr.mode === 'MPM_STATIC' && !paymentValid)} onClick={authorizeQr} className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                  Pay via BV-QR
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Merchant
                  <select value={dynamicMerchantId} onChange={(event) => setDynamicMerchantId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                    {activeMerchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.displayName}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Exact amount (USD)
                  <input aria-label="Dynamic QR amount" type="number" min="0.01" step="0.01" value={dynamicAmount} onChange={(event) => setDynamicAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
                </label>
                <button type="button" disabled={!dynamicValid} onClick={createDynamicQr} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] disabled:opacity-40">
                  Issue dynamic QR
                </button>
              </div>
            )}
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Recent BV-QR Payments</h3>
              <span className="text-[10px] text-[var(--text-muted)]">{recentPayments.length} shown</span>
            </div>
            {recentPayments.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
                No BV-QR payment instructions yet.
              </div>
            ) : (
              <div className="max-h-[225px] space-y-1.5 overflow-y-auto pr-0.5">
                {recentPayments.map((payment) => {
                  const merchant = walletState.merchants.find((m) => m.id === payment.merchantId);
                  return (
                    <div key={payment.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{merchant?.displayName ?? payment.merchantId} · {money(payment.principalAmount, state)}</div>
                          <div className="truncate text-[10px] text-[var(--text-muted)]">{payment.sourceKind} · {payment.id}</div>
                        </div>
                        <StatusLED size="sm" tone={statusTone(payment.status)} label={statusLabel(payment.status)} />
                      </div>
                      {payment.status === 'AUTHORIZED' && (
                        <div className="mt-1.5 flex gap-2">
                          <button type="button" onClick={() => captureQrPayment(payment.id)} className="rounded-lg border border-[#D4AF37]/45 px-2.5 py-1 text-[10px] font-semibold text-[#E8C875]">Capture</button>
                          <button type="button" onClick={() => cancelQrPayment(payment.id)} className="rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[10px] text-[var(--text-secondary)]">Cancel</button>
                        </div>
                      )}
                      {['SETTLED', 'PARTIALLY_REFUNDED'].includes(payment.status) && (
                        <div className="mt-1.5 flex gap-2">
                          <input type="number" min="0.01" step="0.01" value={refundAmounts[payment.id] ?? ''} onChange={(event) => setRefundAmounts((old) => ({ ...old, [payment.id]: event.target.value }))} placeholder={'Max ' + money(sub(payment.principalAmount, payment.refundedAmount), state)} className="min-w-0 flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]" />
                          <button type="button" onClick={() => refundPayment(payment.id)} className="rounded-lg border border-[var(--border-gold)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)]">Refund</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </LuxuryGlassCard>
        </div>
      )}

      {/* Tab 3: Merchant Settlement & Onboarding */}
      {walletTab === 'merchants' && (
        <div className="grid max-h-[235px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Merchant settlement</h3>
            </div>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Merchant
              <select value={settlementMerchant?.id ?? ''} onChange={(event) => setSettlementMerchantId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                {activeMerchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.displayName}</option>)}
              </select>
            </label>
            {settlementMerchant && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
                <div><div className="text-[10px] text-[var(--text-muted)]">Gross</div><div className="font-semibold text-[var(--text-primary)]">{money(getMerchantSettlementSummary(walletState, settlementMerchant.id).gross, state)}</div></div>
                <div><div className="text-[10px] text-[var(--text-muted)]">Fee</div><div className="font-semibold text-[var(--text-primary)]">{money(getMerchantSettlementSummary(walletState, settlementMerchant.id).fees, state)}</div></div>
                <div><div className="text-[10px] text-[var(--text-muted)]">Net</div><div className="font-semibold text-[#D4AF37]">{money(getMerchantSettlementSummary(walletState, settlementMerchant.id).net, state)}</div></div>
              </div>
            )}
            <button type="button" disabled={!settlementMerchant || !walletState.paymentInstructions.some((p) => p.merchantId === settlementMerchant.id && p.status === 'CAPTURED' && p.clearingBatchId === null)} onClick={() => settlementMerchant && createMerchantBatch(settlementMerchant.id)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] disabled:opacity-40">
              Create settlement batch
            </button>
            <div className="max-h-[110px] space-y-1.5 overflow-y-auto pr-0.5">
              {activeSettlementBatches.filter((batch) => !settlementMerchant || batch.merchantId === settlementMerchant.id).map((batch) => (
                <div key={batch.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2">
                  <div className="flex justify-between gap-2">
                    <span className="truncate text-[10px] text-[var(--text-secondary)]">{batch.id}</span>
                    <StatusLED size="sm" tone={statusTone(batch.status)} label={statusLabel(batch.status)} />
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span>Net {money(batch.merchantNetAmount, state)}</span>
                    <button type="button" onClick={() => settleMerchantBatch(batch.id)} disabled={batch.status !== 'READY' && batch.status !== 'EXCEPTION'} className="rounded-lg border border-[#D4AF37]/45 px-2.5 py-1 text-[10px] font-semibold text-[#E8C875] disabled:opacity-40">Settle</button>
                  </div>
                </div>
              ))}
            </div>
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Store className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">Merchant onboarding</h3>
            </div>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Business name
              <input value={merchantName} onChange={(event) => setMerchantName(event.target.value)} maxLength={80} placeholder="e.g. Harbour Coffee Co." className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
            </label>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Category
              <input value={merchantCategory} onChange={(event) => setMerchantCategory(event.target.value)} maxLength={60} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
            </label>
            <button type="button" disabled={!merchantName.trim() || !merchantCategory.trim()} onClick={createMerchant} className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
              Register merchant
            </button>
            <div className="max-h-[95px] space-y-1.5 overflow-y-auto pr-0.5">
              {walletState.merchants.filter((merchant) => merchant.status === 'PENDING_REVIEW').map((merchant) => (
                <div key={merchant.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{merchant.displayName}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{merchant.category}</div>
                  </div>
                  <button type="button" onClick={() => approveMerchant(merchant.id)} className="shrink-0 rounded-lg border border-[#D4AF37]/45 px-2.5 py-1 text-[10px] font-semibold text-[#E8C875]">
                    Approve
                  </button>
                </div>
              ))}
            </div>
          </LuxuryGlassCard>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
        <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
        <span className="truncate">Wallet balances reconcile strictly on Financial Core; merchant/contact settlements move outside player equity.</span>
      </div>
    </section>
  );
}

