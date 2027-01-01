import { useMemo, useState } from 'react';
import { ArrowLeftRight, Globe2, Plus, Send } from 'lucide-react';
import { getBpeInstitution } from '../../engine/finance/bpeCatalog';
import {
  FX_SUPPORTED_CURRENCIES,
  type FxCurrencyCode,
  type FxState,
} from '../../engine/finance/fx';
import {
  convertCurrencyMinorUnits,
  decimalStringToMinorUnits,
  formatMinorUnits,
  FX_RATE_SCALE,
  type MinorUnits,
} from '../../engine/finance/money';
import type { MonetaryPolicySnapshot } from '../../engine/finance/monetaryAuthority';
import type { GameState } from '../../engine/types';
import { LuxuryGlassCard } from '../ui/LuxuryGlassCard';
import { BpeNpcBanner } from './BpeNpcBanner';

interface FxDeskSceneProps {
  state: GameState;
  fxState: FxState;
  policy: MonetaryPolicySnapshot;
  onOpenVault: (currency: FxCurrencyCode) => void;
  onConvert: (params: {
    direction: 'USD_TO_FX' | 'FX_TO_USD';
    currency: FxCurrencyCode;
    bankAccountCode: string;
    amountMinor: MinorUnits;
  }) => void;
  onRemit: (params: {
    currency: FxCurrencyCode;
    recipientLabel: string;
    corridorRegion: string;
    amountMinor: MinorUnits;
  }) => void;
}

export function FxDeskScene({
  state,
  fxState,
  policy,
  onOpenVault,
  onConvert,
  onRemit,
}: FxDeskSceneProps) {
  const fxInstitution = getBpeInstitution('bv-international')!;
  const officer = fxInstitution.officer;
  const activeBanks = (state.banking?.accounts ?? []).filter((a) => a.status === 'ACTIVE');
  const [selectedBankCode, setSelectedBankCode] = useState(activeBanks[0]?.ledgerAccountCode ?? '');
  const effectiveBankCode = activeBanks.some((a) => a.ledgerAccountCode === selectedBankCode)
    ? selectedBankCode
    : activeBanks[0]?.ledgerAccountCode ?? '';

  const [currency, setCurrency] = useState<FxCurrencyCode>('EUR');
  const [direction, setDirection] = useState<'USD_TO_FX' | 'FX_TO_USD'>('USD_TO_FX');
  const [amountInput, setAmountInput] = useState('100');

  const [remitCurrency, setRemitCurrency] = useState<FxCurrencyCode>('EUR');
  const [remitAmountInput, setRemitAmountInput] = useState('25');
  const [remitRecipient, setRemitRecipient] = useState('');
  const [remitRegion, setRemitRegion] = useState('Europe Corridor');

  const [fxTab, setFxTab] = useState<'convert' | 'remit' | 'log'>('convert');

  const corridor = policy.fxCorridors[currency];
  const parsedAmount = useMemo(
    () => decimalStringToMinorUnits(amountInput, direction === 'USD_TO_FX' ? 'USD' : currency),
    [amountInput, direction, currency]
  );

  const quote = useMemo(() => {
    if (!parsedAmount || parsedAmount <= 0n) return null;
    if (direction === 'USD_TO_FX') {
      return convertCurrencyMinorUnits({
        sourceAmountMinor: parsedAmount,
        sourceCurrency: 'USD',
        targetCurrency: currency,
        rateScaled: corridor.rateScaled,
        spreadBps: corridor.spreadBps,
      });
    }
    const inverseRateScaled = (FX_RATE_SCALE * FX_RATE_SCALE) / corridor.rateScaled;
    return convertCurrencyMinorUnits({
      sourceAmountMinor: parsedAmount,
      sourceCurrency: currency,
      targetCurrency: 'USD',
      rateScaled: inverseRateScaled,
      spreadBps: corridor.spreadBps,
    });
  }, [parsedAmount, direction, currency, corridor]);

  const remitParsed = useMemo(
    () => decimalStringToMinorUnits(remitAmountInput, remitCurrency),
    [remitAmountInput, remitCurrency]
  );

  const displayRate = (Number(corridor.rateScaled) / Number(FX_RATE_SCALE)).toFixed(currency === 'JPY' ? 2 : 4);
  const spreadPct = (Number(corridor.spreadBps) / 100).toFixed(2);
  const totalLogCount = fxState.conversions.length + fxState.remittances.length;
  const showDeskOnDesktop = fxTab !== 'log';

  return (
    <div className="space-y-2.5">
      <BpeNpcBanner
        officer={officer}
        secondaryOfficer={fxInstitution.secondaryNpc}
        secondaryNote={`Live USD/${currency} reference: ${displayRate} · Spread: ${spreadPct}% (BV Monetary Authority)`}
      />

      {/* Compact 3-Currency Vault Strip */}
      <section className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
        {FX_SUPPORTED_CURRENCIES.map((code) => {
          const vault = fxState.vaults.find((v) => v.currencyCode === code);
          const pair = policy.fxCorridors[code];
          const pairRate = (Number(pair.rateScaled) / Number(FX_RATE_SCALE)).toFixed(code === 'JPY' ? 2 : 4);
          return (
            <div key={code} className="flex flex-col justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 sm:p-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)]">
                  <Globe2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" aria-hidden="true" />
                  {code}
                </span>
                <span className="hidden font-mono text-[10px] text-[var(--text-muted)] sm:inline">1 USD = {pairRate}</span>
              </div>
              {vault ? (
                <div className="mt-1">
                  <div className="truncate font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] sm:text-sm">
                    {formatMinorUnits(vault.balanceMinor, code, { compact: false })}
                  </div>
                  <div className="hidden truncate font-mono text-[10px] text-[var(--text-muted)] sm:block">{vault.virtualVaultNumber}</div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenVault(code)}
                  className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-gold)] px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] sm:text-xs"
                >
                  <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">Open {code}</span>
                </button>
              )}
            </div>
          );
        })}
      </section>

      {/* Responsive Workspace Tabs: Mobile (3 tabs), Desktop (2 tabs: Desk | Log) */}
      <div className="grid grid-cols-3 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 lg:hidden" role="tablist" aria-label="Global FX actions">
        {([
          { id: 'convert', label: 'Convert' },
          { id: 'remit', label: 'Remit' },
          { id: 'log', label: `FX Log (${totalLogCount})` },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={fxTab === tab.id}
            onClick={() => setFxTab(tab.id)}
            className={
              'px-2 py-1.5 text-[11px] font-semibold transition ' +
              (fxTab === tab.id ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)]')
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="hidden grid-cols-2 gap-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 lg:inline-grid" role="tablist" aria-label="Global FX workspace">
        <button
          type="button"
          role="tab"
          aria-selected={showDeskOnDesktop}
          onClick={() => setFxTab('convert')}
          className={
            'px-3 py-1.5 text-xs font-semibold transition ' +
            (showDeskOnDesktop ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
          }
        >
          FX Conversion &amp; Remittance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={fxTab === 'log'}
          onClick={() => setFxTab('log')}
          className={
            'px-3 py-1.5 text-xs font-semibold transition ' +
            (fxTab === 'log' ? 'bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]')
          }
        >
          FX &amp; Remittance Log ({totalLogCount})
        </button>
      </div>

      {fxTab !== 'log' ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {/* FX Converter */}
          <LuxuryGlassCard
            className={'p-3! sm:p-4! space-y-2.5 ' + (fxTab === 'convert' ? 'block' : 'hidden lg:block')}
          >
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Convert Currency</h3>
            </div>
            {activeBanks.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-3 text-xs text-[var(--text-muted)]">
                Open a USD bank account first before converting funds.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDirection('USD_TO_FX')}
                    className={'rounded-xl border px-3 py-1.5 text-xs font-semibold transition ' + (direction === 'USD_TO_FX' ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)]')}
                  >
                    USD → FX
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('FX_TO_USD')}
                    className={'rounded-xl border px-3 py-1.5 text-xs font-semibold transition ' + (direction === 'FX_TO_USD' ? 'border-[var(--border-gold-strong)] bg-[var(--accent-gold)] text-[var(--bv-on-gold)]' : 'border-[var(--border-default)] bg-[var(--bg-inset)] text-[var(--text-primary)]')}
                  >
                    FX → USD
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    USD Bank Account
                    <select value={effectiveBankCode} onChange={(e) => setSelectedBankCode(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {activeBanks.map((a) => <option key={a.id} value={a.ledgerAccountCode}>{a.institutionNameSnapshot} · {a.virtualAccountNumber}</option>)}
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                    Target Currency
                    <select value={currency} onChange={(e) => setCurrency(e.target.value as FxCurrencyCode)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                      {FX_SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                    </select>
                  </label>
                </div>
                <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                  Amount ({direction === 'USD_TO_FX' ? 'USD' : currency})
                  <input type="text" inputMode="decimal" value={amountInput} onChange={(e) => setAmountInput(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
                </label>
                {quote && (
                  <div className="space-y-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Gross · Spread ({spreadPct}%)</span>
                      <span className="tabular-nums text-[var(--text-secondary)]">
                        {formatMinorUnits(quote.grossTargetMinor, direction === 'USD_TO_FX' ? currency : 'USD', { compact: false })} (−{formatMinorUnits(quote.spreadTargetMinor, direction === 'USD_TO_FX' ? currency : 'USD', { compact: false })})
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[var(--border-subtle)] pt-1 font-semibold text-[var(--text-primary)]">
                      <span>Net received</span>
                      <span className="tabular-nums">{formatMinorUnits(quote.netTargetMinor, direction === 'USD_TO_FX' ? currency : 'USD', { compact: false })}</span>
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  disabled={!parsedAmount || parsedAmount <= 0n || !effectiveBankCode}
                  onClick={() => parsedAmount && onConvert({ direction, currency, bankAccountCode: effectiveBankCode, amountMinor: parsedAmount })}
                  className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40"
                >
                  Execute conversion
                </button>
              </>
            )}
          </LuxuryGlassCard>

          {/* Global Remittance */}
          <LuxuryGlassCard
            className={'p-3! sm:p-4! space-y-2.5 ' + (fxTab === 'remit' ? 'block' : 'hidden lg:block')}
          >
            <div className="flex items-center gap-2 text-[var(--accent-gold)]">
              <Send className="h-4 w-4" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">BV Global Remittance</h3>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              Dispatch cross-border settlements directly from any funded FX vault. Fixed corridor fee applies.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                Vault currency
                <select value={remitCurrency} onChange={(e) => setRemitCurrency(e.target.value as FxCurrencyCode)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]">
                  {FX_SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                Amount ({remitCurrency})
                <input type="text" inputMode="decimal" value={remitAmountInput} onChange={(e) => setRemitAmountInput(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs tabular-nums text-[var(--text-primary)]" />
              </label>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                Recipient
                <input type="text" maxLength={80} placeholder="e.g. Studio Zurich Partner" value={remitRecipient} onChange={(e) => setRemitRecipient(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
              </label>
              <label className="block space-y-1 text-[11px] text-[var(--text-secondary)]">
                Corridor region
                <input type="text" maxLength={60} value={remitRegion} onChange={(e) => setRemitRegion(e.target.value)} className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-2.5 py-2 text-xs text-[var(--text-primary)]" />
              </label>
            </div>
            <button
              type="button"
              disabled={!remitParsed || remitParsed <= 0n || !remitRecipient.trim()}
              onClick={() => {
                if (!remitParsed) return;
                onRemit({ currency: remitCurrency, recipientLabel: remitRecipient.trim(), corridorRegion: remitRegion.trim(), amountMinor: remitParsed });
                setRemitRecipient('');
              }}
              className="w-full rounded-xl border border-[var(--border-gold-strong)] bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[var(--bv-on-gold)] disabled:opacity-40"
            >
              Send remittance (Fee: {remitCurrency === 'JPY' ? '¥500' : remitCurrency === 'EUR' ? '€2.50' : 'S$2.50'})
            </button>
          </LuxuryGlassCard>
        </div>
      ) : (
        <LuxuryGlassCard className="p-3! sm:p-4! space-y-2.5">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">Recent FX &amp; Remittance Log</h3>
          {totalLogCount === 0 ? (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
              No currency conversions or global remittances recorded yet.
            </div>
          ) : (
            <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
              {fxState.conversions.slice(0, 10).map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    {c.sourceCurrency} → {c.targetCurrency}
                  </span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatMinorUnits(c.sourceAmountMinor, c.sourceCurrency, { compact: false })} → {formatMinorUnits(c.netTargetMinor, c.targetCurrency, { compact: false })}
                  </span>
                </div>
              ))}
              {fxState.remittances.slice(0, 10).map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-inset)] px-3 py-2 text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    Remittance · {r.recipientLabel} ({r.corridorRegion})
                  </span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {formatMinorUnits(r.amountMinor, r.currencyCode, { compact: false })} (+ fee)
                  </span>
                </div>
              ))}
            </div>
          )}
        </LuxuryGlassCard>
      )}
    </div>
  );
}

