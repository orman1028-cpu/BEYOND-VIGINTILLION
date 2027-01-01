/**
 * BEYOND VIGINTILLION BANKING & PAYMENTS ECOSYSTEM (BPE)
 * Legal Corporate → Personal Payout Bridge (Owner Salary, Dividend, Owner Draw).
 *
 * Enforces strict separation between corporate cash (`corporateRegistry` + `state.cash`)
 * and personal wealth (`personalFinance`). Money may only flow from an owned company
 * to the player's primary bank account via an audited, idempotent double-entry posting.
 */

import { gte, sub } from '../bigNum';
import { postSimpleJournal } from '../regulatory/accounting';
import type { GameState } from '../types';
import { resolvePrimaryReceivingAccountCode } from './banking';
import { getPersonalFundsBalance, postPersonalCredit } from './core';
import { bigNumToMinorUnits, minorUnitsToBigNumDisplay, type MinorUnits } from './money';

export type OwnerPayoutKind = 'OWNER_SALARY' | 'OWNER_DIVIDEND' | 'OWNER_DRAW';

export interface OwnerPayoutResult {
  ok: boolean;
  duplicate: boolean;
  state: GameState;
  message: string;
  transactionId?: string;
}

const PAYOUT_LABELS: Readonly<Record<OwnerPayoutKind, { title: string; corpDebit: string; corpCredit: string; counter: string }>> = {
  OWNER_SALARY: {
    title: 'Executive owner salary',
    corpDebit: 'EXPENSE.OWNER_SALARY',
    corpCredit: 'ASSET.CASH',
    counter: 'INCOME.OWNER_SALARY',
  },
  OWNER_DIVIDEND: {
    title: 'Declared owner dividend',
    corpDebit: 'EQUITY.DIVIDENDS_DECLARED',
    corpCredit: 'ASSET.CASH',
    counter: 'INCOME.OWNER_DIVIDEND',
  },
  OWNER_DRAW: {
    title: 'Authorized owner capital draw',
    corpDebit: 'EQUITY.OWNER_DRAW',
    corpCredit: 'ASSET.CASH',
    counter: 'INCOME.OWNER_DRAW',
  },
};

export function executeOwnerPayoutToPersonal(params: {
  state: GameState;
  kind: OwnerPayoutKind;
  amountMinor: MinorUnits;
  idempotencyKey: string;
  nowMs: number;
}): OwnerPayoutResult {
  const { state, kind, amountMinor, nowMs } = params;
  const idempotencyKey = params.idempotencyKey.trim();
  if (!idempotencyKey) {
    return { ok: false, duplicate: false, state, message: 'Missing idempotency key for owner payout.' };
  }
  if (amountMinor <= 0n) {
    return { ok: false, duplicate: false, state, message: 'Owner payout amount must be greater than zero.' };
  }

  // Idempotency replay check
  const existingTx = state.personalFinance.transactions.find((t) => t.idempotencyKey === idempotencyKey);
  if (existingTx) {
    return {
      ok: true,
      duplicate: true,
      state,
      transactionId: existingTx.transactionId,
      message: 'This owner payout has already been settled.',
    };
  }

  const ownedCompanies = Object.values(state.businesses).reduce((sum, b) => sum + (b.owned > 0 ? 1 : 0), 0);
  if (ownedCompanies === 0) {
    return { ok: false, duplicate: false, state, message: 'Acquire an operating company before issuing owner payouts.' };
  }

  const entity = state.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity' && e.isActive)
    ?? state.corporateRegistry.entities.find((e) => e.isActive);
  if (!entity) {
    return { ok: false, duplicate: false, state, message: 'Corporate holding entity is unavailable.' };
  }

  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) {
    return { ok: false, duplicate: false, state, message: 'Open an active personal bank account first to receive payouts.' };
  }

  const corpCashMinor = bigNumToMinorUnits(state.cash, 'USD');
  const amountBN = minorUnitsToBigNumDisplay(amountMinor, 'USD');
  if (corpCashMinor < amountMinor || !gte(state.cash, amountBN)) {
    return { ok: false, duplicate: false, state, message: 'Corporate cash is insufficient for this distribution.' };
  }

  const meta = PAYOUT_LABELS[kind];
  const txId = `owner-payout:${kind.toLowerCase()}:${idempotencyKey}`;

  const corpJournal = postSimpleJournal(state.corporateRegistry, {
    transactionId: txId,
    entityId: entity.id,
    description: `${meta.title} transferred to personal bank account`,
    postedAt: nowMs,
    sourceType: 'workforce_payroll',
    debitAccount: meta.corpDebit,
    creditAccount: meta.corpCredit,
    amount: amountBN,
    currency: entity.functionalCurrency,
    reference: `BPE:${kind}:${receivingAccountCode}`,
  });
  if (!corpJournal.ok) {
    return { ok: false, duplicate: false, state, message: corpJournal.message };
  }

  const personalSourceType =
    kind === 'OWNER_SALARY'
      ? 'owner-salary'
      : kind === 'OWNER_DIVIDEND'
        ? 'owner-dividend'
        : 'owner-draw';

  const personalCredit = postPersonalCredit(state.personalFinance, {
    idempotencyKey,
    sourceType: personalSourceType,
    sourceReference: txId,
    personalAccountCode: receivingAccountCode,
    counterAccountCode: meta.counter,
    amount: amountBN,
    postedAt: nowMs,
    description: `${meta.title} from ${entity.legalName}`,
  });
  if (!personalCredit.ok || !personalCredit.transaction) {
    return { ok: false, duplicate: false, state, message: personalCredit.message };
  }

  const nextCash = sub(state.cash, amountBN);
  return {
    ok: true,
    duplicate: false,
    transactionId: personalCredit.transaction.transactionId,
    state: {
      ...state,
      cash: nextCash,
      corporateRegistry: corpJournal.registry,
      personalFinance: personalCredit.state,
      ...(state.career
        ? {
            career: {
              ...state.career,
              personalSavings: getPersonalFundsBalance(personalCredit.state),
            },
          }
        : {}),
    },
    message: `${meta.title} settled cleanly into your primary bank account.`,
  };
}
