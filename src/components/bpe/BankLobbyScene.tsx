import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  ChevronDown,
  CircleDollarSign,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { add, eq, formatBN, fromNumber, gt, sub, ZERO } from '../../engine/bigNum';
import {
  BANK_ACCOUNT_PRODUCTS,
  BANK_INSTITUTIONS,
  BANKING_MAX_ACCOUNTS,
  getBankAccountBalance,
  getBankAccountStatement,
  type BankAccountStatus,
  type BankAccountStatement,
} from '../../engine/finance/banking';
import { getBpeInstitution, mapLegacyInstitutionId, type BpeInstitutionId } from '../../engine/finance/bpeCatalog';
import { getPersonalAccountAvailableBalance } from '../../engine/finance/core';
import type { GameState } from '../../engine/types';
import { getCurrencySymbol } from '../../utils/format';
import { LuxuryGlassCard } from '../ui/LuxuryGlassCard';
import { StatusLED } from '../ui/StatusLED';
import { BpeNpcBanner } from './BpeNpcBanner';

interface BankLobbySceneProps {
  state: GameState;
  focusedBpeId: BpeInstitutionId;
  onOpenAccount: (requestKey: string, institutionId: string, productId: string, consentAccepted: boolean) => boolean;
  onSetPrimary: (accountId: string) => void;
  onSetAccountStatus: (accountId: string, status: 'ACTIVE' | 'FROZEN') => void;
  onCloseAccount: (accountId: string) => void;
  onTransfer: (fromAccountId: string, toAccountId: string, amountUsd: number) => boolean;
  onOpenMobileDrawer: () => void;
  requestedTab?: { tab: 'open' | 'passbooks' | 'statement'; nonce: number };
}

function formatUsd(value: Parameters<typeof formatBN>[0], state: GameState): string {
  return formatBN(value, state.settings.numberFormat, {
    compact: state.settings.compactNumbers,
    currencySymbol: getCurrencySymbol(state.settings.currencyDisplay),
  });
}

function formatTimestamp(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(timestamp));
}

function statusLabel(status: BankAccountStatus): string {
  if (status === 'ACTIVE') return 'Active';
  if (status === 'FROZEN') return 'Frozen';
  return 'Closed';
}

function sourceLabel(sourceType: string): string {
  switch (sourceType) {
    case 'bank-account-migration': return 'Opening balance migration';
    case 'legacy-opening-balance': return 'Legacy opening balance';
    case 'bank-transfer': return 'Internal transfer';
    case 'interbank-transfer': return 'Interbank transfer';
    case 'interbank-fee': return 'Interbank fee';
    case 'atm-withdrawal': return 'ATM cash withdrawal';
    case 'atm-deposit': return 'ATM cash deposit';
    case 'card-purchase': return 'Debit card / FX';
    case 'atm-fee': return 'ATM fee';
    case 'wallet-topup': return 'Wallet top-up';
    case 'wallet-cashout': return 'Wallet cash-out';
    case 'wallet-transfer': return 'Wallet transfer';
    case 'wallet-fee': return 'Wallet fee';
    case 'merchant-payment': return 'BV-QR merchant payment';
    case 'merchant-refund': return 'Merchant refund / FX';
    case 'shop-purchase': return 'Shop purchase';
    case 'txt-payroll': return 'TWENTY 8 payroll';
    case 'freelance-payout': return 'Freelance payout';
    case 'creator-payout': return 'Creator Economy';
    case 'founder-gift-redemption': return 'Founder Gift';
    case 'founder-capital': return 'Owner capital contribution';
    case 'reversal': return 'Transaction reversal';
    default: return 'Account activity';
  }
}

function defaultLegacyIdForBpe(bpeId: BpeInstitutionId): string {
  switch (bpeId) {
    case 'bv-digital': return 'danamon';
    case 'bv-merchant': return 'mandiri';
    case 'bv-international': return 'cimb-niaga';
    default: return 'bca';
  }
}

function StatementPanel({ state, statement }: { state: GameState; statement: BankAccountStatement | null }) {
  if (!statement) {
    return (
      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
        Select an account to view its passbook statement.
      </div>
    );
  }
  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">Opening balance</div>
          <div className="mt-0.5 break-all text-sm font-semibold tabular-nums text-[var(--text-primary)]">{formatUsd(statement.openingBalance, state)}</div>
        </div>
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">Closing balance</div>
          <div className="mt-0.5 break-all text-sm font-semibold tabular-nums text-[#E8C875]">{formatUsd(statement.closingBalance, state)}</div>
        </div>
      </div>

      {statement.lines.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
          No posted activity on this passbook yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[var(--border-default)]">
          <div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(90px,1fr)_minmax(90px,1fr)] gap-2 bg-[var(--bg-inset)] px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] sm:grid">
            <span>Entry</span>
            <span className="text-right">Activity</span>
            <span className="text-right">Balance</span>
          </div>
          <div className="max-h-[210px] divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {statement.lines.slice().reverse().map((line) => {
              const incoming = line.direction === 'credit';
              const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
              return (
                <div key={line.transactionId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 sm:grid-cols-[minmax(0,1.5fr)_minmax(90px,1fr)_minmax(90px,1fr)]">
                  <div className="flex min-w-0 items-start gap-2">
                    <Icon
                      className={'mt-0.5 h-3.5 w-3.5 shrink-0 ' + (incoming ? 'text-[#D4AF37]' : 'text-[#A1A1AA]')}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-[var(--text-primary)]">{line.description}</div>
                      <div className="truncate text-[10px] text-[var(--text-muted)]">{sourceLabel(line.sourceType)} · {formatTimestamp(line.postedAt)}</div>
                    </div>
                  </div>
                  <div className={'text-right text-xs font-semibold tabular-nums ' + (incoming ? 'text-[#D4AF37]' : 'text-[#E8C875]')}>
                    {incoming ? '+' : '−'}{formatUsd(line.amount, state)}
                  </div>
                  <div className="col-span-2 text-right text-[11px] tabular-nums text-[var(--text-secondary)] sm:col-span-1">
                    <span className="mr-1.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)] sm:hidden">Balance</span>
                    {formatUsd(line.balanceAfter, state)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function BankLobbyScene({
  state,
  focusedBpeId,
  onOpenAccount,
  onSetPrimary,
  onSetAccountStatus,
  onCloseAccount,
  onTransfer,
  onOpenMobileDrawer,
  requestedTab,
}: BankLobbySceneProps) {
  const banking = state.banking;
  const accounts = banking?.accounts ?? [];
  const profile = getBpeInstitution(focusedBpeId) ?? getBpeInstitution('bv-national')!;

  const [lobbyTab, setLobbyTab] = useState<'open' | 'passbooks' | 'statement'>(() =>
    requestedTab?.tab ?? (accounts.length > 0 ? 'passbooks' : 'open')
  );
  useEffect(() => {
    if (requestedTab) {
      setLobbyTab(requestedTab.tab);
    }
  }, [requestedTab?.nonce, requestedTab?.tab]);
  const [institutionId, setInstitutionId] = useState(() => defaultLegacyIdForBpe(focusedBpeId));
  useEffect(() => {
    setInstitutionId(defaultLegacyIdForBpe(focusedBpeId));
  }, [focusedBpeId]);

  const availableProducts = useMemo(
    () => BANK_ACCOUNT_PRODUCTS.filter((p) => p.institutionId === institutionId),
    [institutionId]
  );
  const [productId, setProductId] = useState(availableProducts[0]?.id ?? '');
  const effectiveProductId = availableProducts.some((p) => p.id === productId)
    ? productId
    : availableProducts[0]?.id ?? '';
  const selectedProduct = BANK_ACCOUNT_PRODUCTS.find((p) => p.id === effectiveProductId) ?? null;

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [transferFromId, setTransferFromId] = useState('');
  const [transferToId, setTransferToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const openInProgress = useRef(false);
  const transferInProgress = useRef(false);
  useEffect(() => { openInProgress.current = false; }, [accounts.length]);
  useEffect(() => { transferInProgress.current = false; }, [state.personalFinance.transactions.length]);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ??
    accounts.find((a) => mapLegacyInstitutionId(a.institutionId) === focusedBpeId) ??
    accounts.find((a) => a.id === banking?.primaryReceivingAccountId) ??
    accounts[0] ?? null;

  const activeAccounts = accounts.filter((a) => a.status === 'ACTIVE');
  const transferSource = activeAccounts.find((a) => a.id === transferFromId) ??
    activeAccounts.find((a) => a.id === banking?.primaryReceivingAccountId) ??
    activeAccounts[0] ?? null;
  const eligibleTransferTargets = transferSource
    ? activeAccounts.filter((a) => a.id !== transferSource.id && a.institutionId === transferSource.institutionId)
    : [];
  const selectedTransferTarget = eligibleTransferTargets.find((a) => a.id === transferToId) ?? eligibleTransferTargets[0] ?? null;
  const transferSourceProduct = transferSource
    ? BANK_ACCOUNT_PRODUCTS.find((p) => p.id === transferSource.productId) ?? null
    : null;

  const statement = selectedAccount && banking
    ? getBankAccountStatement(state.personalFinance, banking, selectedAccount.id)
    : null;

  const totalDepositBalance = accounts.reduce(
    (sum, account) => add(sum, getBankAccountBalance(state.personalFinance, account)),
    ZERO
  );
  const institutionAccountCount = accounts.filter(
    (account) => account.institutionId === institutionId && account.status !== 'CLOSED'
  ).length;
  const openingDisabled = !consentAccepted || accounts.length >= BANKING_MAX_ACCOUNTS ||
    institutionAccountCount >= 4 || !institutionId || !effectiveProductId;

  const submitOpenAccount = () => {
    if (openInProgress.current || openingDisabled) return;
    openInProgress.current = true;
    const sequence = banking?.nextAccountSequence ?? 1;
    const requestKey = `bank-open:${sequence}:${institutionId}:${effectiveProductId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
    const succeeded = onOpenAccount(requestKey, institutionId, effectiveProductId, consentAccepted);
    if (succeeded) setConsentAccepted(false);
    else openInProgress.current = false;
  };

  const submitTransfer = () => {
    const value = Number(transferAmount);
    if (transferInProgress.current || !transferSource || !selectedTransferTarget || !Number.isFinite(value) || value <= 0 || !Number.isSafeInteger(Math.round(value * 100))) return;
    transferInProgress.current = true;
    const succeeded = onTransfer(transferSource.id, selectedTransferTarget.id, Math.round(value * 100) / 100);
    if (succeeded) setTransferAmount('');
    else transferInProgress.current = false;
  };

  return (
    <div className="space-y-2.5">
      <BpeNpcBanner
        officer={profile.officer}
        secondaryOfficer={profile.secondaryNpc}
        secondaryNote={profile.strengths.join(' · ')}
      />

      {/* Lobby Sub-Tab Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Bank Lobby services"
          className="grid w-full grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'open'}
            onClick={() => setLobbyTab('open')}
            className={
              'inline-flex min-h-[38px] items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition ' +
              (lobbyTab === 'open'
                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
            }
          >
            <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Teller &amp; Open</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'passbooks'}
            onClick={() => setLobbyTab('passbooks')}
            className={
              'inline-flex min-h-[38px] items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition ' +
              (lobbyTab === 'passbooks'
                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
            }
          >
            <Wallet className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Passbooks ({accounts.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={lobbyTab === 'statement'}
            onClick={() => setLobbyTab('statement')}
            className={
              'inline-flex min-h-[38px] items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold transition ' +
              (lobbyTab === 'statement'
                ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
            }
          >
            <CircleDollarSign className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">Statement</span>
          </button>
        </div>

        <div className="hidden items-center gap-3 text-xs sm:flex">
          <span className="text-[11px] text-[var(--text-muted)]">
            {accounts.length}/{BANKING_MAX_ACCOUNTS} accounts
          </span>
          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-champagne)]">
            {formatUsd(totalDepositBalance, state)}
          </span>
        </div>
      </div>

      {/* Tab 1: Teller & Open Account + Payroll Receiving */}
      {lobbyTab === 'open' && (
        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Open a New Account</h3>
              </div>
              <span className="text-[10px] text-[var(--text-muted)]">{institutionAccountCount}/4 at bank</span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Your first account receives your existing personal funds via a balanced opening entry.
            </p>
            <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                Institution
                <span className="relative mt-1 block">
                  <select value={institutionId} onChange={(e) => setInstitutionId(e.target.value)} className="w-full appearance-none rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 pr-8 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)] sm:text-sm">
                    {BANK_INSTITUTIONS.map((inst) => <option key={inst.id} value={inst.id}>{inst.displayName}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </span>
              </label>
              <label className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                Product
                <span className="relative mt-1 block">
                  <select value={effectiveProductId} onChange={(e) => setProductId(e.target.value)} className="w-full appearance-none rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 pr-8 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-gold-strong)] sm:text-sm">
                    {availableProducts.map((product) => <option key={product.id} value={product.id}>{product.displayName}</option>)}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </span>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-[11px] sm:grid-cols-4">
              <div><div className="text-[10px] text-[var(--text-muted)]">Opening fee</div><div className="font-semibold text-[var(--text-primary)]">{formatUsd(fromNumber(selectedProduct?.openingFeeUsd ?? 0), state)}</div></div>
              <div><div className="text-[10px] text-[var(--text-muted)]">Monthly fee</div><div className="font-semibold text-[var(--text-primary)]">{formatUsd(fromNumber(selectedProduct?.monthlyMaintenanceFeeUsd ?? 0), state)}</div></div>
              <div><div className="text-[10px] text-[var(--text-muted)]">Min balance</div><div className="font-semibold text-[var(--text-primary)]">{formatUsd(fromNumber(selectedProduct?.minimumOpeningBalanceUsd ?? 0), state)}</div></div>
              <div><div className="text-[10px] text-[var(--text-muted)]">Currency</div><div className="font-semibold text-[var(--text-primary)]">USD (BV Core)</div></div>
            </div>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-[11px] leading-snug text-[var(--text-secondary)]">
              <input type="checkbox" checked={consentAccepted} onChange={(e) => setConsentAccepted(e.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-gold)]" />
              <span>I understand this is a fictional in-game account. No real money, KYC, or external bank connection is involved.</span>
            </label>
            <button
              type="button"
              disabled={openingDisabled}
              onClick={submitOpenAccount}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Open account
            </button>
          </LuxuryGlassCard>

          <LuxuryGlassCard className="p-3! sm:p-4! flex flex-col justify-between space-y-2.5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                <Wallet className="h-4 w-4" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Payroll Receiving Account</h3>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                TWENTY 8 salary, freelance, Creator Economy, and owner dividends land in your primary account.
              </p>
              {activeAccounts.length === 0 ? (
                <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-muted)]">
                  Open an account at the teller counter to receive payroll directly.
                </div>
              ) : (
                <div className="max-h-[165px] space-y-1.5 overflow-y-auto pr-0.5">
                  {activeAccounts.map((account) => {
                    const isPrimary = account.id === banking?.primaryReceivingAccountId;
                    return (
                      <div key={account.id} className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[var(--text-primary)]">{account.institutionNameSnapshot}</div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">{account.virtualAccountNumber}</div>
                        </div>
                        {isPrimary ? <StatusLED tone="operational" label="Primary" size="sm" /> : (
                          <button type="button" onClick={() => onSetPrimary(account.id)} className="shrink-0 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]">
                            Set primary
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenMobileDrawer}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]"
            >
              Transfer across different BV banks (Mobile Banking)
            </button>
          </LuxuryGlassCard>
        </div>
      )}

      {/* Tab 2: My Passbooks & Controls / Internal Transfer */}
      {lobbyTab === 'passbooks' && (
        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          <LuxuryGlassCard className="p-3! space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">My Passbook Accounts</h2>
              <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">{accounts.length}/{BANKING_MAX_ACCOUNTS} open</span>
            </div>
            {accounts.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
                No bank accounts open yet. Switch to Teller &amp; Open to create your first passbook.
              </div>
            ) : (
              <div className="grid max-h-[275px] gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
                {accounts.map((account) => {
                  const institution = BANK_INSTITUTIONS.find((item) => item.id === account.institutionId);
                  const available = getPersonalAccountAvailableBalance(state.personalFinance, account.ledgerAccountCode);
                  const posted = getBankAccountBalance(state.personalFinance, account);
                  const hasHold = gt(sub(posted, available), ZERO);
                  const isPrimary = account.id === banking?.primaryReceivingAccountId;
                  const isSelected = account.id === selectedAccount?.id;
                  return (
                    <button
                      key={account.id}
                      type="button"
                      onClick={() => setSelectedAccountId(account.id)}
                      aria-pressed={isSelected}
                      className={'rounded-xl border p-2.5 text-left transition ' + (isSelected ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)]/10' : 'border-[var(--border-default)] bg-[var(--bg-inset)] hover:border-[var(--border-gold)]')}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{institution?.displayName ?? account.institutionNameSnapshot}</div>
                          <div className="truncate text-[10px] text-[var(--text-muted)]">{account.productNameSnapshot}</div>
                        </div>
                        {isPrimary && <BadgeCheck className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-label="Primary payroll account" />}
                      </div>
                      <div className="mt-2 flex items-end justify-between gap-2">
                        <div>
                          <div className="text-[10px] text-[var(--text-muted)]">Available</div>
                          <div className="font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">{formatUsd(available, state)}</div>
                          {hasHold && <div className="text-[10px] tabular-nums text-[var(--text-muted)]">Posted: {formatUsd(posted, state)}</div>}
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-[10px] text-[var(--text-secondary)]">{account.virtualAccountNumber}</div>
                          <div className={'text-[10px] font-semibold uppercase tracking-wider ' + (account.status === 'ACTIVE' ? 'text-[#D4AF37]' : 'text-[#E8C875]')}>
                            {statusLabel(account.status)}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </LuxuryGlassCard>

          <div className="space-y-3">
            {selectedAccount && (
              <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold)]">Account controls</div>
                    <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">{selectedAccount.institutionNameSnapshot}</h3>
                    <p className="font-mono text-[11px] text-[var(--text-secondary)]">{selectedAccount.virtualAccountNumber} · USD</p>
                  </div>
                  <StatusLED tone={selectedAccount.status === 'ACTIVE' ? 'operational' : 'warning'} label={statusLabel(selectedAccount.status)} size="sm" />
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedAccount.status === 'ACTIVE' && selectedAccount.id !== banking?.primaryReceivingAccountId && (
                    <button type="button" onClick={() => onSetAccountStatus(selectedAccount.id, 'FROZEN')} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-gold)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                      <LockKeyhole className="h-3 w-3" aria-hidden="true" /> Freeze
                    </button>
                  )}
                  {selectedAccount.status === 'FROZEN' && (
                    <button type="button" onClick={() => onSetAccountStatus(selectedAccount.id, 'ACTIVE')} className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 px-2.5 py-1.5 text-[11px] font-semibold text-[#E8C875]">
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Reactivate
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={selectedAccount.status === 'CLOSED' || selectedAccount.id === banking?.primaryReceivingAccountId || !eq(getBankAccountBalance(state.personalFinance, selectedAccount), ZERO)}
                    onClick={() => onCloseAccount(selectedAccount.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3F3F46] bg-[#1C1C1E] px-2.5 py-1.5 text-[11px] font-semibold text-[#FFFFFF] hover:border-[#FFFFFF]/45 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Ban className="h-3 w-3" aria-hidden="true" /> Close account
                  </button>
                  <button
                    type="button"
                    onClick={() => setLobbyTab('statement')}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]"
                  >
                    View statement
                  </button>
                </div>
              </LuxuryGlassCard>
            )}

            {eligibleTransferTargets.length > 0 && transferSource && (
              <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
                <div className="flex items-center gap-2 text-[var(--accent-gold)]">
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">Same-Bank Internal Transfer</h3>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    From account
                    <select value={transferSource.id} onChange={(e) => setTransferFromId(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.institutionNameSnapshot} · {a.virtualAccountNumber}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    To account
                    <select value={selectedTransferTarget?.id ?? ''} onChange={(e) => setTransferToId(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {eligibleTransferTargets.map((a) => <option key={a.id} value={a.id}>{a.institutionNameSnapshot} · {a.virtualAccountNumber}</option>)}
                    </select>
                  </label>
                </div>
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Amount (USD)
                    <input type="number" min="0.01" step="0.01" max={transferSourceProduct?.maximumSingleTransferUsd ?? undefined} inputMode="decimal" value={transferAmount} onChange={(e) => setTransferAmount(e.target.value)} placeholder="0.00" className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
                  </label>
                  <button type="button" disabled={!selectedTransferTarget || !Number.isFinite(Number(transferAmount)) || Number(transferAmount) <= 0} onClick={submitTransfer} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40">
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Transfer
                  </button>
                </div>
              </LuxuryGlassCard>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Passbook Statement */}
      {lobbyTab === 'statement' && (
        <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <CircleDollarSign className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Passbook Statement</h3>
            </div>
            {accounts.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select passbook account"
                  value={selectedAccount?.id ?? ''}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.institutionNameSnapshot} · {a.virtualAccountNumber}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-[var(--text-muted)]">{statement?.lines.length ?? 0} entries</span>
              </div>
            )}
          </div>
          <StatementPanel state={state} statement={statement} />
        </LuxuryGlassCard>
      )}
    </div>
  );
}

