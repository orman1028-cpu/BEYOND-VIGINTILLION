import { useMemo, useState } from 'react';
import { getBpeStationOfficer } from '../engine/npc/registry';
import { BpeNpcBanner } from './bpe/BpeNpcBanner';
import {
  Activity,
  Banknote,
  CreditCard,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { formatBN, fromNumber } from '../engine/bigNum';
import {
  createInitialBankingState,
} from '../engine/finance/banking';
import {
  getPersonalAccountAvailableBalance,
  getPersonalAccountBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
} from '../engine/finance/core';
import {
  authorizeCardPayment,
  captureCardAuthorization,
  createInitialDigitalBankingState,
  getAtmWithdrawalFeeUsd,
  depositAtm,
  issueDebitCard,
  reverseCardAuthorization,
  selectExactCashBreakdown,
  setDebitCardStatus,
  setSimulatedCardPin,
  withdrawAtm,
  type CardScheme,
  type DebitCardStatus,
  type DebitCardType,
  type DigitalBankingCommandResult,
} from '../engine/finance/digitalBanking';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import { extractWorldInfrastructureContext } from '../engine/causal/facilityLifecycle';
import type { GameState } from '../engine/types';
import { getCurrencySymbol } from '../utils/format';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { StatusLED } from './ui/StatusLED';
import { useCausalReadiness } from '../hooks/useCausalReadiness';
import { CausalReadinessNotice } from './ui/CausalReadinessNotice';

interface DigitalBankingPanelProps {
  state: GameState;
  onCommand: (action: (current: GameState) => DigitalBankingCommandResult) => boolean;
}

function usd(value: Parameters<typeof formatBN>[0], state: GameState): string {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
  });
}

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(timestamp));
}

function formatStatus(status: string): string {
  switch (status) {
    case 'ACTIVE': return 'Active';
    case 'FROZEN': return 'Frozen';
    case 'EXPIRED': return 'Expired';
    case 'CLOSED': return 'Closed';
    case 'AUTHORIZED': return 'Funds on hold';
    case 'CAPTURED': return 'Posted';
    case 'REVERSED': return 'Released';
    case 'DECLINED': return 'Declined';
    case 'COMPLETED': return 'Completed';
    case 'OPERATIONAL': return 'Operational';
    default: return status;
  }
}

function actionKey(prefix: string): string {
  return prefix + ':' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2, 9);
}

function validUsdInput(value: string): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 ||
      !Number.isSafeInteger(Math.round(amount * 100)) ||
      Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) return null;
  return Math.round(amount * 100) / 100;
}

function cashInventoryValue(inventory: Record<string, number>): number {
  return Object.entries(inventory).reduce((total, [denomination, count]) =>
    total + Number(denomination) * count, 0) / 100;
}

export function DigitalBankingPanel({ state, onCommand }: DigitalBankingPanelProps) {
  const banking = state.banking ?? createInitialBankingState();
  const digital = state.digitalBanking ?? createInitialDigitalBankingState();
  const accounts = banking.accounts.filter((account) => account.status === 'ACTIVE');
  const [accountId, setAccountId] = useState(banking.primaryReceivingAccountId ?? accounts[0]?.id ?? '');
  const [cardId, setCardId] = useState(digital.cards.find((card) => card.status === 'ACTIVE')?.id ?? '');
  const [scheme, setScheme] = useState<CardScheme>('GPN_SIM');
  const [cardType, setCardType] = useState<DebitCardType>('VIRTUAL');
  const [pin, setPin] = useState('');
  const [purchaseMerchant, setPurchaseMerchant] = useState('BV-SIM-MERCHANT-001');
  const [purchaseAmount, setPurchaseAmount] = useState('25.00');
  const [atmTerminalId, setAtmTerminalId] = useState(digital.terminals[0]?.id ?? '');
  const [atmAmount, setAtmAmount] = useState('50.00');
  const [atmPin, setAtmPin] = useState('');

  const selectedAccount = accounts.find((item) => item.id === accountId) ?? accounts[0] ?? null;
  const effectiveAccountId = selectedAccount?.id ?? '';
  const activeCards = digital.cards.filter((card) => card.status === 'ACTIVE');
  const selectedCard = digital.cards.find((card) => card.id === cardId) ??
    activeCards.find((card) => card.accountId === effectiveAccountId) ??
    activeCards[0] ?? null;
  const effectiveCardId = selectedCard?.id ?? '';
  const selectedTerminal = digital.terminals.find((terminal) => terminal.id === atmTerminalId) ??
    digital.terminals[0] ?? null;
  const selectedAtmAccount = selectedCard
    ? banking.accounts.find((account) => account.id === selectedCard.accountId) ?? null
    : null;
  const selectedAtmFeeUsd = selectedTerminal && selectedAtmAccount
    ? getAtmWithdrawalFeeUsd(selectedTerminal, selectedAtmAccount)
    : 0;
  const atmNetworkLabel = (networkId: string) => {
    if (networkId === 'ATM_BERSAMA_SIM') return 'BV Link · Shared ATM';
    if (networkId === 'PRIMA_SIM') return 'BV Link · Partner ATM';
    return 'BV On-Us · Zero fee';
  };
  const activeAuthorizations = digital.authorizations.filter((authorization) =>
    authorization.status === 'AUTHORIZED');
  const playerCash = getPersonalAccountBalance(state.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT);
  const playerCashAvailable = getPersonalAccountAvailableBalance(state.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT);
  const playerCashInventory = digital.playerCashInventory ?? {};
  const physicalCashUsd = cashInventoryValue(playerCashInventory);
  const depositAmount = validUsdInput(atmAmount);
  const depositBreakdown = useMemo(() => {
    if (!depositAmount) return null;
    return selectExactCashBreakdown(playerCashInventory, Math.round(depositAmount * 100));
  }, [playerCashInventory, depositAmount]);
  const withdrawalAmount = validUsdInput(atmAmount);
  const atmCausalPayload = useMemo(
    () => ({
      terminalId: selectedTerminal?.id ?? '',
      cardId: effectiveCardId,
      amountUsd: withdrawalAmount ?? 0,
    }),
    [selectedTerminal?.id, effectiveCardId, withdrawalAmount]
  );
  const atmReadiness = useCausalReadiness(state, 'atm_withdraw', atmCausalPayload);
  const withdrawalBreakdown = useMemo(() => {
    if (!withdrawalAmount || !selectedTerminal) return null;
    return selectExactCashBreakdown(selectedTerminal.cashInventory, Math.round(withdrawalAmount * 100));
  }, [selectedTerminal, withdrawalAmount]);
  const purchaseValue = validUsdInput(purchaseAmount);
  const maxCardsReached = digital.cards.length >= 24 ||
    (selectedAccount ? digital.cards.filter((card) => card.accountId === selectedAccount.id && card.status !== 'CLOSED').length >= 3 : true);

  const [atmTab, setAtmTab] = useState<'cards' | 'atm' | 'payments'>('cards');

  const issueCard = () => {
    if (!selectedAccount || maxCardsReached) return;
    onCommand((current) => issueDebitCard(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.digitalBanking ?? createInitialDigitalBankingState(),
      {
        idempotencyKey: 'card-issue:' + (current.digitalBanking?.nextCardSequence ?? 1) + ':' + selectedAccount.id,
        accountId: selectedAccount.id,
        scheme,
        type: cardType,
        issuedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      }
    ));
  };

  const changeCardStatus = (id: string, nextStatus: Extract<DebitCardStatus, 'ACTIVE' | 'FROZEN' | 'CLOSED'>) => {
    onCommand((current) => setDebitCardStatus(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.digitalBanking ?? createInitialDigitalBankingState(),
      id,
      nextStatus,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
  };

  const configurePin = () => {
    if (!selectedCard || !/^\d{4,6}$/.test(pin)) return;
    const currentPin = pin;
    const succeeded = onCommand((current) => setSimulatedCardPin(
      current.personalFinance,
      current.digitalBanking ?? createInitialDigitalBankingState(),
      selectedCard.id,
      currentPin,
      getWorldTimeSnapshot(current.worldTime).calendarTimestamp
    ));
    if (succeeded) setPin('');
  };

  const submitAuthorization = () => {
    if (!selectedCard || !purchaseValue || !purchaseMerchant.trim()) return;
    onCommand((current) => authorizeCardPayment(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.digitalBanking ?? createInitialDigitalBankingState(),
      {
        idempotencyKey: 'card-auth:' + (current.digitalBanking?.nextAuthorizationSequence ?? 1),
        cardId: selectedCard.id,
        merchantId: purchaseMerchant.trim(),
        amount: fromNumber(purchaseValue),
        authorizedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
        expiresAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp + 15 * 60_000,
      },
      extractWorldInfrastructureContext(current)
    ));
  };

  const captureAuthorization = (authorizationId: string) => {
    onCommand((current) => {
      const authorization = current.digitalBanking?.authorizations.find((item) => item.id === authorizationId);
      if (!authorization) {
        return {
          ok: false, duplicate: false,
          state: current.digitalBanking ?? createInitialDigitalBankingState(),
          personalFinance: current.personalFinance,
          message: 'Authorization was not found.',
          reasonCode: 'AUTHORIZATION_NOT_FOUND',
        };
      }
      return captureCardAuthorization(current.personalFinance, current.digitalBanking ?? createInitialDigitalBankingState(), {
        authorizationId,
        idempotencyKey: 'card-capture:' + authorization.id,
        amount: authorization.amount,
        capturedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      });
    });
  };

  const reverseAuthorization = (authorizationId: string) => {
    onCommand((current) => reverseCardAuthorization(
      current.personalFinance,
      current.digitalBanking ?? createInitialDigitalBankingState(),
      {
        authorizationId,
        idempotencyKey: 'card-reversal:' + authorizationId,
        reversedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      }
    ));
  };

  const withdrawCash = () => {
    if (!selectedTerminal || !selectedCard || !withdrawalAmount || !atmPin.trim()) return;
    const input = {
      terminalId: selectedTerminal.id,
      cardId: selectedCard.id,
      pin: atmPin,
      amountUsd: withdrawalAmount,
    };
    onCommand((current) => withdrawAtm(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.digitalBanking ?? createInitialDigitalBankingState(),
      {
        idempotencyKey: actionKey('atm-withdraw'),
        ...input,
        performedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
    setAtmPin('');
  };

  const depositCash = () => {
    if (!selectedTerminal || !selectedCard || !depositAmount || !depositBreakdown || !atmPin.trim()) return;
    const input = {
      terminalId: selectedTerminal.id,
      cardId: selectedCard.id,
      pin: atmPin,
      cashBreakdown: depositBreakdown,
    };
    onCommand((current) => depositAtm(
      current.personalFinance,
      current.banking ?? createInitialBankingState(),
      current.digitalBanking ?? createInitialDigitalBankingState(),
      {
        idempotencyKey: actionKey('atm-deposit'),
        ...input,
        performedAt: getWorldTimeSnapshot(current.worldTime).calendarTimestamp,
      },
      extractWorldInfrastructureContext(current)
    ));
    setAtmPin('');
  };

  return (
    <section className="space-y-2">
      <BpeNpcBanner
        officer={getBpeStationOfficer('atm')}
        secondaryNote="BV-ATM & BV Pay Cards · Cards, payment authorizations, and cash bills reconcile strictly with Financial Core."
      />

      {/* Compact 3-Metric Strip + Sub-Tabs */}
      <div className="grid grid-cols-3 gap-px border border-[var(--border-subtle)] bg-white/[0.08]">
        <div className="bg-[var(--bg-surface)] px-2.5 py-1 sm:px-3">
          <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Active Cards</div>
          <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
            {activeCards.length} / {digital.cards.length}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-2.5 py-1 sm:px-3">
          <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Pocket Cash</div>
          <div className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-champagne)] sm:text-sm">
            {usd(playerCash, state)}
          </div>
        </div>
        <div className="bg-[var(--bg-surface)] px-2.5 py-1 sm:px-3">
          <div className="text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">Active Holds</div>
          <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
            {activeAuthorizations.length}
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="ATM and Debit Card services"
        className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
      >
        {([
          { id: 'cards', label: `Cards & PIN (${digital.cards.length})`, shortLabel: `Cards (${digital.cards.length})`, icon: CreditCard },
          { id: 'atm', label: 'ATM Cash Booth', shortLabel: 'ATM Booth', icon: Banknote },
          { id: 'payments', label: `Card Payments (${activeAuthorizations.length})`, shortLabel: `Pay (${activeAuthorizations.length})`, icon: Activity },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          const active = atmTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setAtmTab(tab.id)}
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

      {/* Tab 1: Debit Cards & PIN */}
      {atmTab === 'cards' && (
        <LuxuryGlassCard className="p-3! space-y-2 max-h-[225px] overflow-y-auto sm:max-h-none sm:overflow-visible">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">My debit cards</h3>
            <span className="text-[10px] text-[var(--text-muted)]">Fictional tokens · No real PAN or CVV</span>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
              Linked account
              <select value={effectiveAccountId} onChange={(event) => setAccountId(event.target.value)} disabled={accounts.length === 0} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]">
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.institutionNameSnapshot} · {account.virtualAccountNumber}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
              Card type
              <select value={cardType} onChange={(event) => setCardType(event.target.value as DebitCardType)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]">
                <option value="VIRTUAL">Virtual debit</option>
                <option value="PHYSICAL_SIM">Physical · BV Pay</option>
              </select>
            </label>
            <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
              Card network
              <select value={scheme} onChange={(event) => setScheme(event.target.value as CardScheme)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]">
                <option value="GPN_SIM">BV Pay Domestic</option>
                <option value="BV_SIM">BV Network Global</option>
              </select>
            </label>
            <div className="flex items-end">
              <button type="button" disabled={!selectedAccount || maxCardsReached} onClick={issueCard} className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-1.5 text-xs font-semibold text-[var(--bv-on-gold)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40">
                Issue card
              </button>
            </div>
          </div>
          {digital.cards.length > 0 ? (
            <div className="grid max-h-[120px] gap-2 overflow-y-auto pr-0.5 sm:max-h-[145px] md:grid-cols-2 xl:grid-cols-3">
              {digital.cards.map((card) => (
                <div key={card.id} className={'rounded-xl border p-2.5 ' + (card.id === effectiveCardId ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/10' : 'border-[var(--border-default)] bg-[var(--bg-inset)]')}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[var(--accent-gold)]">
                      <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="text-[10px] font-semibold uppercase tracking-wider">{card.type === 'VIRTUAL' ? 'Virtual' : 'Physical'} · {card.scheme === 'GPN_SIM' ? 'BV Pay' : 'BV Net'}</span>
                    </div>
                    <StatusLED size="sm" tone={card.status === 'ACTIVE' ? 'operational' : card.status === 'FROZEN' ? 'warning' : 'neutral'} label={formatStatus(card.status)} />
                  </div>
                  <div className="mt-1.5 font-mono text-sm tracking-[0.12em] text-[var(--text-primary)]">{card.token}</div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                    <span>Limit {usd(fromNumber(card.maxSinglePurchaseUsd), state)}/tx</span>
                    <span>Exp {formatDate(card.expiresAt)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => setCardId(card.id)} className="rounded-lg border border-[var(--border-default)] px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]">Select</button>
                    {card.status === 'ACTIVE' && <button type="button" onClick={() => changeCardStatus(card.id, 'FROZEN')} className="rounded-lg border border-[var(--border-gold)] px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)]">Freeze</button>}
                    {card.status === 'FROZEN' && <button type="button" onClick={() => changeCardStatus(card.id, 'ACTIVE')} className="rounded-lg border border-[#D4AF37]/45 px-2 py-1 text-[10px] font-semibold text-[#E8C875]">Reactivate</button>}
                    {card.status !== 'CLOSED' && card.status !== 'EXPIRED' && <button type="button" onClick={() => changeCardStatus(card.id, 'CLOSED')} className="rounded-lg border border-[#3F3F46] bg-[#1C1C1E] px-2 py-1 text-[10px] font-semibold text-[#FFFFFF] hover:border-[#FFFFFF]/45">Close</button>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-muted)]">No debit cards yet. Select an active account and issue a BV Pay card.</div>
          )}
          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-2 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 space-y-1 text-[11px] text-[var(--text-secondary)]">
              Set in-game PIN for {selectedCard?.token ?? 'selected card'} (do not use real banking PIN)
              <input type="password" autoComplete="off" inputMode="numeric" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="4–6 digits" className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs tracking-[0.25em] text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)]" />
            </label>
            <button type="button" disabled={!selectedCard || selectedCard.status === 'CLOSED' || selectedCard.status === 'EXPIRED' || !/^\d{4,6}$/.test(pin)} onClick={configurePin} className="shrink-0 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] disabled:opacity-40">
              Save PIN
            </button>
          </div>
        </LuxuryGlassCard>
      )}

      {/* Tab 2: ATM Cash Booth & Activity */}
      {atmTab === 'atm' && (
        <div className="grid max-h-[245px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Banknote className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">ATM Cash Terminal</h3>
              </div>
              {selectedTerminal && <StatusLED size="sm" tone={selectedTerminal.status === 'OPERATIONAL' ? 'operational' : 'warning'} label={formatStatus(selectedTerminal.status)} />}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                ATM terminal
                <select value={selectedTerminal?.id ?? ''} onChange={(event) => setAtmTerminalId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                  {digital.terminals.map((terminal) => <option key={terminal.id} value={terminal.id}>{terminal.displayName} · {atmNetworkLabel(terminal.networkId)}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                ATM card
                <select value={effectiveCardId} onChange={(event) => setCardId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                  {activeCards.map((card) => <option key={card.id} value={card.id}>{card.token} · {card.issuerId.toUpperCase()}</option>)}
                </select>
              </label>
            </div>
            {selectedTerminal && (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">
                {selectedTerminal.locationLabel} · Stock {usd(fromNumber(cashInventoryValue(selectedTerminal.cashInventory)), state)} · Fee <span className="font-semibold text-[var(--text-primary)]">{usd(fromNumber(selectedAtmFeeUsd), state)}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                Amount (USD)
                <input type="number" min="0.01" step="0.01" value={atmAmount} onChange={(event) => setAtmAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
              </label>
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                Card PIN
                <input type="password" autoComplete="off" inputMode="numeric" maxLength={6} value={atmPin} onChange={(event) => setAtmPin(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="4–6 digits" className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tracking-[0.2em] text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={!selectedTerminal || selectedTerminal.status !== 'OPERATIONAL' || !selectedCard || !withdrawalAmount || !withdrawalBreakdown || !/^\d{4,6}$/.test(atmPin)} onClick={withdrawCash} className="rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-3 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">Withdraw cash</button>
              <button type="button" disabled={!selectedTerminal || selectedTerminal.status !== 'OPERATIONAL' || !selectedCard || !depositAmount || !depositBreakdown || !/^\d{4,6}$/.test(atmPin)} onClick={depositCash} className="rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-3 py-2 text-xs font-semibold text-[#E8C875] disabled:opacity-40">Deposit cash</button>
            </div>
            {(!withdrawalBreakdown || !depositBreakdown) && (
              <div className="text-[10px] text-[#E8C875]">
                {!withdrawalBreakdown ? 'Amount cannot be dispensed from terminal notes. ' : ''}
                {!depositBreakdown ? 'Wallet lacks exact notes for this deposit.' : ''}
              </div>
            )}
            <CausalReadinessNotice
              readiness={atmReadiness.readiness}
              isStale={atmReadiness.isStale}
              staleReason={atmReadiness.staleReason}
              onRevalidate={atmReadiness.revalidate}
              compact
            />
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Available cash</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">{usd(playerCashAvailable, state)}</div>
              </div>
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Bills in wallet</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">{usd(fromNumber(physicalCashUsd), state)}</div>
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                <Wallet className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" /> Player cash denominations
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[10px] text-[var(--text-muted)]">
                {Object.entries(playerCashInventory).filter(([, count]) => count > 0).map(([denomination, count]) => (
                  <div key={denomination} className="flex items-center justify-between rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1">
                    <span>{usd(fromNumber(Number(denomination) / 100), state)}</span>
                    <span className="font-semibold text-[var(--text-primary)]">×{count}</span>
                  </div>
                ))}
                {Object.values(playerCashInventory).every((count) => count === 0) && <span className="col-span-3">No physical cash on hand.</span>}
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" /> Recent ATM activity
              </div>
              {digital.atmTransactions.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-[11px] text-[var(--text-muted)]">No ATM transactions yet.</div>
              ) : (
                <div className="max-h-[115px] space-y-1.5 overflow-y-auto pr-0.5">
                  {digital.atmTransactions.slice().reverse().slice(0, 8).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text-primary)]">{item.kind === 'WITHDRAWAL' ? 'Withdrawal' : 'Deposit'} · {item.terminalId}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{formatStatus(item.status)}{item.declineReason ? ' · ' + item.declineReason : ''}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                        {usd(fromNumber(item.amountUsd), state)}
                        {item.feeUsd > 0 && <div className="text-[10px] font-normal text-[var(--text-muted)]">Fee {usd(fromNumber(item.feeUsd), state)}</div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </LuxuryGlassCard>
        </div>
      )}

      {/* Tab 3: Card Payments & Active Holds */}
      {atmTab === 'payments' && (
        <div className="grid max-h-[245px] gap-2.5 overflow-y-auto pr-0.5 sm:max-h-none sm:overflow-visible sm:pr-0 lg:grid-cols-2">
          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Activity className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Authorize Card Payment</h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">Authorization holds available funds; capture settles the balance and reversal releases the hold.</p>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Card
              <select value={effectiveCardId} onChange={(event) => setCardId(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                {activeCards.map((card) => <option key={card.id} value={card.id}>{card.token} · {card.issuerId.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
              Merchant ID
              <input value={purchaseMerchant} onChange={(event) => setPurchaseMerchant(event.target.value)} maxLength={120} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
            </label>
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1 space-y-1 text-[11px] text-[var(--text-secondary)]">
                Amount (USD)
                <input type="number" min="0.01" step="0.01" value={purchaseAmount} onChange={(event) => setPurchaseAmount(event.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
              </label>
              <button type="button" disabled={!selectedCard || !purchaseValue || !purchaseMerchant.trim()} onClick={submitAuthorization} className="rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                Authorize
              </button>
            </div>
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! sm:p-4! space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[var(--text-primary)]">Active payment holds</div>
              <span className="text-[10px] text-[var(--text-muted)]">{activeAuthorizations.length} open</span>
            </div>
            {activeAuthorizations.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-xs text-[var(--text-muted)]">No funds are currently on hold.</p>
            ) : (
              <div className="max-h-[220px] space-y-2 overflow-y-auto pr-0.5">
                {activeAuthorizations.slice().reverse().slice(0, 8).map((authorization) => (
                  <div key={authorization.id} className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{authorization.merchantId}</div>
                        <div className="truncate text-[10px] text-[var(--text-muted)]">{authorization.id} · {formatStatus(authorization.status)}</div>
                      </div>
                      <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">{usd(authorization.amount, state)}</div>
                    </div>
                    <div className="mt-2 flex gap-2">
                      <button type="button" onClick={() => captureAuthorization(authorization.id)} className="rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 px-2.5 py-1 text-[10px] font-semibold text-[#E8C875]">Capture</button>
                      <button type="button" onClick={() => reverseAuthorization(authorization.id)} className="rounded-lg border border-[#3F3F46] bg-[#1C1C1E] px-2.5 py-1 text-[10px] font-semibold text-[#FFFFFF] hover:border-[#FFFFFF]/45">Reverse</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </LuxuryGlassCard>
        </div>
      )}
    </section>
  );
}

