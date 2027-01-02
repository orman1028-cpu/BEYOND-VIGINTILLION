import { useMemo, useRef, useState } from 'react';
import {
  Banknote,
  Building2,
  Globe2,
  PieChart,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { BPE_SIMULATION_NOTICE, mapLegacyInstitutionId, type BpeInstitutionId } from '../engine/finance/bpeCatalog';
import { createInitialBankingState } from '../engine/finance/banking';
import { createInitialBpeState, type BpeEcosystemState } from '../engine/finance/bpeState';
import type { DigitalBankingCommandResult } from '../engine/finance/digitalBanking';
import type { FxCurrencyCode } from '../engine/finance/fx';
import type { InterbankCommandResult } from '../engine/finance/interbank';
import { buildMacroSignalFromGame, deriveMonetaryPolicy } from '../engine/finance/monetaryAuthority';
import { formatMinorUnits, type MinorUnits } from '../engine/finance/money';
import type { OwnerPayoutKind } from '../engine/finance/ownerCompensation';
import { computePfmSnapshot, type BudgetPresetId } from '../engine/finance/pfm';
import type { WalletPaymentCommandResult } from '../engine/finance/walletPayments';
import type { EconomicSummary, GameState } from '../engine/types';
import { DigitalBankingPanel } from './DigitalBankingPanel';
import { InterbankPanel } from './InterbankPanel';
import { WalletPaymentsPanel } from './WalletPaymentsPanel';
import { BankLobbyScene } from './bpe/BankLobbyScene';
import { DistrictHubScene, type BpeSceneId } from './bpe/DistrictHubScene';
import { FxDeskScene } from './bpe/FxDeskScene';
import { PfmDeskScene } from './bpe/PfmDeskScene';
import { OverlayPortal } from './ui/OverlayPortal';
import { StatusLED } from './ui/StatusLED';
import { useOverlayFocus } from './ui/useOverlayFocus';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

export interface BpeFxActionPayload {
  kind: 'OPEN_VAULT' | 'CONVERT' | 'REMIT';
  currency: FxCurrencyCode;
  direction?: 'USD_TO_FX' | 'FX_TO_USD';
  bankAccountCode?: string;
  amountMinor?: MinorUnits;
  recipientLabel?: string;
  corridorRegion?: string;
}

export interface BpePfmActionPayload {
  kind: 'PRESET' | 'CUSTOM_BUDGET' | 'UPDATE_ENVELOPE' | 'ADD_GOAL';
  preset?: Exclude<BudgetPresetId, 'CUSTOM'>;
  needsPct?: number;
  wantsPct?: number;
  savingsPct?: number;
  envelopeId?: string;
  allocatedMinor?: MinorUnits;
  goalName?: string;
  targetMinor?: MinorUnits;
}

interface BankingViewProps {
  state: GameState;
  economy?: EconomicSummary;
  onOpenAccount: (requestKey: string, institutionId: string, productId: string, consentAccepted: boolean) => boolean;
  onSetPrimary: (accountId: string) => void;
  onSetAccountStatus: (accountId: string, status: 'ACTIVE' | 'FROZEN') => void;
  onCloseAccount: (accountId: string) => void;
  onTransfer: (fromAccountId: string, toAccountId: string, amountUsd: number) => boolean;
  onDigitalCommand: (action: (current: GameState) => DigitalBankingCommandResult) => boolean;
  onInterbankCommand: (action: (current: GameState) => InterbankCommandResult) => boolean;
  onWalletPaymentsCommand: (action: (current: GameState) => WalletPaymentCommandResult) => boolean;
  onFxAction?: (payload: BpeFxActionPayload) => void;
  onPfmAction?: (payload: BpePfmActionPayload) => void;
  onOwnerPayout?: (kind: OwnerPayoutKind, amountMinor: MinorUnits) => void;
}

const SCENE_TABS: ReadonlyArray<{ id: BpeSceneId; label: string; shortLabel: string; icon: typeof Building2 }> = [
  { id: 'hub', label: 'District', shortLabel: 'District', icon: Building2 },
  { id: 'lobby', label: 'Bank Lobby', shortLabel: 'Lobby', icon: Building2 },
  { id: 'atm', label: 'ATM & Cards', shortLabel: 'ATM', icon: Banknote },
  { id: 'wallet-qr', label: 'Wallet & QR', shortLabel: 'Wallet', icon: Wallet },
  { id: 'fx', label: 'Global FX', shortLabel: 'FX', icon: Globe2 },
  { id: 'pfm', label: 'PFM Desk', shortLabel: 'PFM', icon: PieChart },
];

export function BankingView({
  state,
  economy,
  onOpenAccount,
  onSetPrimary,
  onSetAccountStatus,
  onCloseAccount,
  onTransfer,
  onDigitalCommand,
  onInterbankCommand,
  onWalletPaymentsCommand,
  onFxAction,
  onPfmAction,
  onOwnerPayout,
}: BankingViewProps) {
  const [scene, setScene] = useState<BpeSceneId>('hub');
  const [focusedBpeId, setFocusedBpeId] = useState<BpeInstitutionId>('bv-national');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [lobbyTabRequest, setLobbyTabRequest] = useState<{ tab: 'open' | 'passbooks' | 'statement'; nonce: number } | undefined>(() =>
    (state.banking?.accounts ?? []).some((account) => account.status === 'ACTIVE')
      ? undefined
      : { tab: 'open', nonce: 1 }
  );
  const mobileDrawerRef = useRef<HTMLDivElement>(null);
  const mobileDrawerCloseRef = useRef<HTMLButtonElement>(null);

  useOverlayFocus({
    open: mobileDrawerOpen,
    containerRef: mobileDrawerRef,
    initialFocusRef: mobileDrawerCloseRef,
    onClose: () => setMobileDrawerOpen(false),
    trapFocus: true,
    restoreFocus: true,
  });

  const banking = state.banking ?? createInitialBankingState();
  const bpe: BpeEcosystemState = state.bpe ?? createInitialBpeState();
  const hasCompanyOwnership = Object.values(state.businesses).some((b) => b.owned > 0);
  const policy = useMemo(
    () => deriveMonetaryPolicy(buildMacroSignalFromGame({
      activeSectorCount: economy?.activeSectorCount ?? 0,
      hasCompanyOwnership,
      reputationScore: 75,
    })),
    [economy?.activeSectorCount, hasCompanyOwnership]
  );

  const pfmSnapshot = useMemo(
    () => computePfmSnapshot({
      pfm: bpe.pfm,
      personalFinance: state.personalFinance,
      banking,
      fxState: bpe.fx,
      policy,
    }),
    [bpe.pfm, bpe.fx, state.personalFinance, banking, policy]
  );

  const accountsByBpeId = useMemo(() => {
    const counts: Record<BpeInstitutionId, number> = {
      'bv-national': 0,
      'bv-digital': 0,
      'bv-merchant': 0,
      'bv-international': 0,
      'bv-wallet': state.walletPayments?.walletAccounts.length ?? 0,
    };
    for (const acc of banking.accounts) {
      if (acc.status === 'CLOSED') continue;
      const mapped = mapLegacyInstitutionId(acc.institutionId);
      counts[mapped] = (counts[mapped] ?? 0) + 1;
    }
    return counts;
  }, [banking.accounts, state.walletPayments?.walletAccounts.length]);

  const activeCardCount = (state.digitalBanking?.cards ?? []).filter((c) => c.status === 'ACTIVE').length;
  const pendingOutboxCount = bpe.outbox.commands.filter((c) => c.status === 'PENDING_OFFLINE' || c.status === 'SUBMITTED').length;

  const handleEnterBank = (instId: BpeInstitutionId) => {
    setFocusedBpeId(instId);
    setScene('lobby');
  };

  const handleOpenAnotherBankAccount = () => {
    const candidateOrder: BpeInstitutionId[] = ['bv-national', 'bv-digital', 'bv-merchant', 'bv-international'];
    const targetBank = candidateOrder.find((id) => (accountsByBpeId[id] ?? 0) === 0) ?? 'bv-digital';
    setMobileDrawerOpen(false);
    setFocusedBpeId(targetBank);
    setLobbyTabRequest({ tab: 'open', nonce: Date.now() });
    setScene('lobby');
  };

  return (
    <div className="bv-banking-view mx-auto w-full min-w-0 max-w-6xl space-y-2 sm:space-y-2.5">
      {/* Compact Game HUD Header & Liquid Balances */}
      <header className="space-y-1.5 sm:space-y-2">
        <ModuleBanner
          compact
          imageSrc={VISUAL_ASSETS.bankingSovereignVault}
          imageAlt="Fluted black marble central bank rotunda opening onto a circular brushed antique-gold vault"
          kicker={`Financial District · ${pfmSnapshot.level} · Health ${pfmSnapshot.healthScore}/100`}
          title="Banking & Payments Ecosystem"
          objectPosition="72% 48%"
          rightSlot={
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden sm:flex items-center rounded-md border border-[rgba(212,175,55,0.28)] bg-[rgba(16,17,20,0.85)] px-2.5 py-1.5 backdrop-blur-sm">
                <StatusLED
                  tone={banking.accounts.length > 0 ? 'operational' : 'warning'}
                  label={banking.accounts.length > 0 ? `${banking.accounts.length} active` : 'Open a BV account'}
                  size="sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-gold)] bg-[rgba(16,17,20,0.88)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] backdrop-blur-sm transition hover:border-[var(--border-gold-strong)] sm:px-3.5 sm:text-xs cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                <span className="hidden sm:inline">Mobile Banking</span>
                <span className="sm:hidden">BV Mobile</span>
                {pendingOutboxCount > 0 && (
                  <span className="font-mono text-[10px] text-[var(--accent-gold)]">({pendingOutboxCount})</span>
                )}
              </button>
            </div>
          }
        >
          <div className="flex sm:hidden items-center">
            <StatusLED
              tone={banking.accounts.length > 0 ? 'operational' : 'warning'}
              label={banking.accounts.length > 0 ? `${banking.accounts.length} active` : 'Open a BV account'}
              size="sm"
            />
          </div>
        </ModuleBanner>

        {banking.accounts.every((account) => account.status !== 'ACTIVE') && (
          <section
            aria-labelledby="bv-first-bank-account-title"
            className="border border-[var(--border-gold)] bg-[linear-gradient(135deg,rgba(212,175,55,0.11),rgba(12,13,16,0.96)_58%)] px-4 py-3.5 sm:px-5"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-full border border-[var(--border-gold)] bg-black/30 p-2 text-[var(--accent-gold)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="bv-first-bank-account-title" className="text-sm font-semibold text-[var(--accent-champagne)]">
                  Open your first personal bank account
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Gift claims, personal payouts, purchases and payment services stay locked until an active account exists.
                  Your Creator Economy platforms will initialize and publish automatically after this account is opened.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Single-source Financial Core liquid wealth strip */}
        <div className="grid grid-cols-2 gap-px border border-[var(--border-subtle)] bg-white/[0.08] sm:grid-cols-5">
          <div className="col-span-2 flex items-center justify-between gap-2 bg-[var(--accent-gold)]/[0.07] px-2.5 py-1.5 sm:col-span-1 sm:block sm:px-3">
            <div className="text-[10px] font-medium text-[var(--accent-gold)]">Total Personal</div>
            <div className="font-mono text-sm font-bold tabular-nums text-[var(--accent-champagne)] sm:text-base">
              {formatMinorUnits(pfmSnapshot.totalPersonalWealthUsdMinor, 'USD', { compact: true })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
            <div className="truncate text-[10px] text-[var(--text-muted)]">Bank Deposits</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
              {formatMinorUnits(pfmSnapshot.liquidBankUsdMinor, 'USD', { compact: true })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
            <div className="truncate text-[10px] text-[var(--text-muted)]">BV Wallet</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
              {formatMinorUnits(pfmSnapshot.walletUsdMinor, 'USD', { compact: true })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
            <div className="truncate text-[10px] text-[var(--text-muted)]">Pocket Cash</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
              {formatMinorUnits(pfmSnapshot.cashOnHandUsdMinor, 'USD', { compact: true })}
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 bg-[var(--bg-surface)] px-2.5 py-1 sm:block sm:px-3 sm:py-1.5">
            <div className="truncate text-[10px] text-[var(--text-muted)]">FX Est. (USD)</div>
            <div className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
              {formatMinorUnits(pfmSnapshot.fxEstimatedUsdMinor, 'USD', { compact: true })}
            </div>
          </div>
        </div>

        {/* Responsive Scene Navigation (No horizontal scroll clipping) */}
        <nav aria-label="Financial District locations" className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 sm:grid-cols-6">
          {SCENE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = scene === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setScene(tab.id)}
                className={
                  'inline-flex min-h-[38px] min-w-0 items-center justify-center gap-1.5 px-2 py-1.5 text-[11px] font-semibold transition sm:text-xs cursor-pointer ' +
                  (active
                    ? 'border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]'
                    : 'border border-transparent text-[var(--text-secondary)] hover:border-[var(--border-gold)] hover:text-[var(--text-primary)]')
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate sm:hidden">{tab.shortLabel}</span>
                <span className="hidden truncate sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Active Scene */}
      {scene === 'hub' && (
        <DistrictHubScene
          policy={policy}
          accountsByBpeId={accountsByBpeId}
          fxVaultCount={bpe.fx.vaults.length}
          activeCardCount={activeCardCount}
          onEnterBank={handleEnterBank}
          onNavigateScene={setScene}
        />
      )}

      {scene === 'lobby' && (
        <BankLobbyScene
          state={state}
          focusedBpeId={focusedBpeId}
          requestedTab={lobbyTabRequest}
          onOpenAccount={onOpenAccount}
          onSetPrimary={onSetPrimary}
          onSetAccountStatus={onSetAccountStatus}
          onCloseAccount={onCloseAccount}
          onTransfer={onTransfer}
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
        />
      )}

      {scene === 'atm' && (
        <DigitalBankingPanel state={state} onCommand={onDigitalCommand} />
      )}

      {scene === 'wallet-qr' && (
        <WalletPaymentsPanel state={state} onCommand={onWalletPaymentsCommand} />
      )}

      {scene === 'fx' && (
        <FxDeskScene
          state={state}
          fxState={bpe.fx}
          policy={policy}
          onOpenVault={(currency) => onFxAction?.({ kind: 'OPEN_VAULT', currency })}
          onConvert={(payload) => onFxAction?.({ kind: 'CONVERT', ...payload })}
          onRemit={(payload) => onFxAction?.({ kind: 'REMIT', ...payload })}
        />
      )}

      {scene === 'pfm' && (
        <PfmDeskScene
          state={state}
          pfm={bpe.pfm}
          snapshot={pfmSnapshot}
          pendingOutboxCount={pendingOutboxCount}
          onSelectBudgetPreset={(preset) => onPfmAction?.({ kind: 'PRESET', preset })}
          onSetCustomBudget={(needsPct, wantsPct, savingsPct) =>
            onPfmAction?.({ kind: 'CUSTOM_BUDGET', needsPct, wantsPct, savingsPct })}
          onUpdateEnvelope={(envelopeId, allocatedMinor) =>
            onPfmAction?.({ kind: 'UPDATE_ENVELOPE', envelopeId, allocatedMinor })}
          onAddGoal={(goalName, targetMinor) =>
            onPfmAction?.({ kind: 'ADD_GOAL', goalName, targetMinor })}
          onOwnerPayout={(kind, amountMinor) => onOwnerPayout?.(kind, amountMinor)}
        />
      )}

      <footer className="flex items-start gap-2 border-t border-[var(--border-subtle)] pt-2 text-[10px] leading-snug text-[var(--text-muted)]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
        <span>{BPE_SIMULATION_NOTICE}</span>
      </footer>

      {/* Mobile Banking Overlay Drawer (Official OverlayPortal + focus trap + inert background) */}
      {mobileDrawerOpen && (
        <OverlayPortal>
          <div
            className="fixed inset-0 flex justify-end bg-black/70 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileDrawerOpen(false);
            }}
          >
            <div
              ref={mobileDrawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="BV Mobile Banking"
              tabIndex={-1}
              className="flex h-[100dvh] w-full max-w-2xl flex-col border-l border-[var(--border-gold)] bg-[var(--bg-surface)] shadow-2xl outline-none"
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-3.5 py-3 sm:px-5 safe-pt">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-gold)] bg-[var(--accent-gold)]/10">
                    <Smartphone className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                      BV Mobile Banking
                    </h2>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      Cross-bank transfers &amp; clearing across BV accounts
                    </p>
                  </div>
                </div>
                <button
                  ref={mobileDrawerCloseRef}
                  type="button"
                  aria-label="Close mobile banking"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)] text-[var(--text-secondary)] transition hover:border-[var(--border-gold-strong)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-3.5 sm:px-5 sm:py-4">
                <InterbankPanel
                  state={state}
                  onCommand={onInterbankCommand}
                  onOpenAccount={handleOpenAnotherBankAccount}
                />
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-3.5 py-2.5 text-[10px] text-[var(--text-muted)] sm:px-5 safe-pb">
                <span>Secured by Financial Core · Fictional in-game rails</span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="shrink-0 font-semibold text-[var(--accent-gold)] hover:text-[var(--accent-champagne)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </OverlayPortal>
      )}
    </div>
  );
}
