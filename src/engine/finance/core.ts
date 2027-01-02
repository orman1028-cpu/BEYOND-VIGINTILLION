import {
  add,
  cmp,
  deserializeBN,
  eq,
  gt,
  isValidBN,
  serializeBN,
  sub,
  subFloorZero,
  ZERO,
  type BigNum,
  type SerializedBigNum,
} from '../bigNum';

export const PERSONAL_FINANCE_SCHEMA_VERSION = 2 as const;
export const PERSONAL_FINANCE_CURRENCY = 'USD' as const;
export const PERSONAL_FUNDS_ACCOUNT = 'PLAYER.PERSONAL_FUNDS' as const;
export const MAX_PERSONAL_FINANCE_TRANSACTIONS = 10_000;
export const MAX_PERSONAL_AUTHORIZATION_HOLDS = 10_000;
export const PLAYER_CASH_ON_HAND_ACCOUNT = 'PLAYER.CASH_ON_HAND' as const;

export type PersonalFinanceSourceType =
  | 'legacy-opening-balance'
  | 'txt-payroll'
  | 'owner-salary'
  | 'owner-dividend'
  | 'owner-draw'
  | 'restaurant-distribution'
  | 'freelance-payout'
  | 'creator-payout'
  | 'founder-gift-redemption'
  | 'founder-capital'
  | 'bank-account-migration'
  | 'bank-transfer'
  | 'atm-withdrawal'
  | 'atm-deposit'
  | 'card-purchase'
  | 'atm-fee'
  | 'interbank-transfer'
  | 'interbank-fee'
  | 'wallet-topup'
  | 'wallet-cashout'
  | 'wallet-transfer'
  | 'wallet-fee'
  | 'merchant-payment'
  | 'merchant-refund'
  | 'shop-purchase'
  | 'personal-asset-purchase'
  | 'personal-asset-proceeds'
  | 'personal-asset-income'
  | 'personal-asset-maintenance'
  | 'reversal';

export interface PersonalFinanceJournalLine {
  accountCode: string;
  currency: typeof PERSONAL_FINANCE_CURRENCY;
  debit: BigNum;
  credit: BigNum;
}

export interface PersonalFinanceJournal {
  id: string;
  transactionId: string;
  postedAt: number;
  description: string;
  reversalOf?: string;
  lines: PersonalFinanceJournalLine[];
}

export interface PersonalFinanceTransaction {
  transactionId: string;
  idempotencyKey: string;
  sourceType: PersonalFinanceSourceType;
  sourceReference: string;
  direction: 'credit' | 'debit' | 'transfer' | 'reversal';
  /** Authoritative personal account affected by this posting. */
  accountCode: string;
  /** Destination account for internal transfers only. */
  destinationAccountCode?: string;
  amount: BigNum;
  currency: typeof PERSONAL_FINANCE_CURRENCY;
  postedAt: number;
  journalId: string;
  description: string;
  reversalOf?: string;
}

export interface PersonalFinanceMigrationMarker {
  status: 'not_required' | 'applied';
  sourceSchemaVersion: number | null;
  sourceAmount: BigNum;
  transactionId: string | null;
  appliedAt: number | null;
}

export type PersonalAuthorizationHoldStatus = 'ACTIVE' | 'CAPTURED' | 'RELEASED' | 'EXPIRED';

export interface PersonalAuthorizationHold {
  id: string;
  idempotencyKey: string;
  sourceReference: string;
  accountCode: string;
  amount: BigNum;
  reservedAt: number;
  expiresAt: number;
  status: PersonalAuthorizationHoldStatus;
  resolutionIdempotencyKey: string | null;
  resolvedAt: number | null;
  capturedTransactionId: string | null;
}

export interface SerializedPersonalAuthorizationHold extends Omit<PersonalAuthorizationHold, 'amount'> {
  amount: SerializedBigNum;
}

export interface PersonalFinanceState {
  version: typeof PERSONAL_FINANCE_SCHEMA_VERSION;
  currency: typeof PERSONAL_FINANCE_CURRENCY;
  transactions: PersonalFinanceTransaction[];
  journals: PersonalFinanceJournal[];
  /** Non-posted reservations; these reduce availability but never change posted wealth. */
  authorizationHolds: PersonalAuthorizationHold[];
  /** Derived in-memory projection; rebuilt from posted journals during deserialization. */
  postedBalance: BigNum;
  migration: {
    legacyPersonalSavingsV22: PersonalFinanceMigrationMarker;
  };
}

export interface SerializedPersonalFinanceJournalLine {
  accountCode: string;
  currency: typeof PERSONAL_FINANCE_CURRENCY;
  debit: SerializedBigNum;
  credit: SerializedBigNum;
}

export interface SerializedPersonalFinanceJournal extends Omit<PersonalFinanceJournal, 'lines'> {
  lines: SerializedPersonalFinanceJournalLine[];
}

export interface SerializedPersonalFinanceTransaction extends Omit<PersonalFinanceTransaction, 'amount'> {
  amount: SerializedBigNum;
}

export interface SerializedPersonalFinanceState {
  version: typeof PERSONAL_FINANCE_SCHEMA_VERSION;
  currency: typeof PERSONAL_FINANCE_CURRENCY;
  transactions: SerializedPersonalFinanceTransaction[];
  journals: SerializedPersonalFinanceJournal[];
  authorizationHolds: SerializedPersonalAuthorizationHold[];
  migration: {
    legacyPersonalSavingsV22: Omit<PersonalFinanceMigrationMarker, 'sourceAmount'> & {
      sourceAmount: SerializedBigNum;
    };
  };
}

export interface PersonalPostingInput {
  idempotencyKey: string;
  sourceType: Exclude<PersonalFinanceSourceType, 'reversal'>;
  sourceReference: string;
  amount: BigNum;
  postedAt: number;
  description: string;
  counterAccountCode?: string;
  /** Explicit personal ledger destination; omission is allowed only for canonical save migration. */
  personalAccountCode?: string;
}

export type PersonalCreditPostingInput = Omit<PersonalPostingInput, 'sourceType'> & {
  sourceType:
    | 'legacy-opening-balance'
    | 'txt-payroll'
    | 'owner-salary'
    | 'owner-dividend'
    | 'owner-draw'
    | 'restaurant-distribution'
    | 'freelance-payout'
    | 'creator-payout'
    | 'founder-gift-redemption'
    | 'personal-asset-proceeds'
    | 'personal-asset-income'
    | 'merchant-refund';
};

export type PersonalDebitPostingInput = Omit<PersonalPostingInput, 'sourceType'> & {
  sourceType:
    | 'founder-capital'
    | 'card-purchase'
    | 'atm-fee'
    | 'interbank-fee'
    | 'wallet-fee'
    | 'wallet-transfer'
    | 'shop-purchase'
    | 'personal-asset-purchase'
    | 'personal-asset-maintenance';
};

export interface PersonalPostingResult {
  state: PersonalFinanceState;
  ok: boolean;
  duplicate: boolean;
  transaction?: PersonalFinanceTransaction;
  message: string;
}

export interface PersonalFinanceReconciliation {
  ok: boolean;
  transactionCount: number;
  journalCount: number;
  invalidTransactions: string[];
  unbalancedJournals: string[];
  missingJournalTransactions: string[];
  orphanJournals: string[];
  duplicateIdempotencyKeys: string[];
  personalBalance: BigNum;
  negativePersonalBalance: boolean;
  negativeAccountBalances: string[];
  balanceProjectionMismatch: boolean;
}

const migrationMarker = (): PersonalFinanceMigrationMarker => ({
  status: 'not_required',
  sourceSchemaVersion: null,
  sourceAmount: ZERO,
  transactionId: null,
  appliedAt: null,
});

export function createInitialPersonalFinanceState(): PersonalFinanceState {
  return {
    version: PERSONAL_FINANCE_SCHEMA_VERSION,
    currency: PERSONAL_FINANCE_CURRENCY,
    transactions: [],
    journals: [],
    authorizationHolds: [],
    postedBalance: ZERO,
    migration: { legacyPersonalSavingsV22: migrationMarker() },
  };
}

function isPersonalAccountCode(accountCode: string): boolean {
  return accountCode === PERSONAL_FUNDS_ACCOUNT ||
    accountCode === PLAYER_CASH_ON_HAND_ACCOUNT ||
    /^PLAYER\.DEPOSIT\.[A-Za-z0-9_-]{1,64}$/.test(accountCode) ||
    /^PLAYER\.WALLET\.[A-Za-z0-9_-]{1,64}$/.test(accountCode);
}

function isPlayerDepositAccountCode(accountCode: string): boolean {
  return /^PLAYER\.DEPOSIT\.[A-Za-z0-9_-]{1,64}$/.test(accountCode);
}

function isPlayerWalletAccountCode(accountCode: string): boolean {
  return /^PLAYER\.WALLET\.[A-Za-z0-9_-]{1,64}$/.test(accountCode);
}

function calculatePersonalAccountBalance(journals: PersonalFinanceJournal[], accountCode: string): BigNum {
  let balance = ZERO;
  for (const journal of journals) {
    for (const line of journal.lines) {
      if (line.accountCode === accountCode) balance = add(balance, sub(line.debit, line.credit));
    }
  }
  return balance;
}

function calculatePersonalFundsBalance(journals: PersonalFinanceJournal[]): BigNum {
  let balance = ZERO;
  for (const journal of journals) {
    for (const line of journal.lines) {
      if (isPersonalAccountCode(line.accountCode)) balance = add(balance, sub(line.debit, line.credit));
    }
  }
  return balance;
}

export function getPersonalAccountBalance(state: PersonalFinanceState, accountCode: string): BigNum {
  return calculatePersonalAccountBalance(state.journals, accountCode);
}

/** Total player wealth across all player-owned deposit sub-ledgers. */
export function getPersonalFundsBalance(state: PersonalFinanceState): BigNum {
  return state.postedBalance;
}

export function getPersonalAccountAvailableBalance(state: PersonalFinanceState, accountCode: string): BigNum {
  const posted = getPersonalAccountBalance(state, accountCode);
  const reserved = (state.authorizationHolds ?? []).reduce((total, hold) =>
    hold.status === 'ACTIVE' && hold.accountCode === accountCode ? add(total, hold.amount) : total, ZERO);
  return subFloorZero(posted, reserved);
}

export function getPersonalAvailableBalance(state: PersonalFinanceState, accountCode?: string): BigNum {
  if (accountCode) return getPersonalAccountAvailableBalance(state, accountCode);
  const reserved = (state.authorizationHolds ?? []).reduce((total, hold) =>
    hold.status === 'ACTIVE' ? add(total, hold.amount) : total, ZERO);
  return subFloorZero(getPersonalFundsBalance(state), reserved);
}

export interface PersonalAuthorizationHoldResult {
  state: PersonalFinanceState;
  ok: boolean;
  duplicate: boolean;
  hold?: PersonalAuthorizationHold;
  message: string;
}

export function reservePersonalAuthorizationHold(
  state: PersonalFinanceState,
  input: {
    idempotencyKey: string;
    sourceReference: string;
    accountCode: string;
    amount: BigNum;
    reservedAt: number;
    expiresAt: number;
  }
): PersonalAuthorizationHoldResult {
  const key = input.idempotencyKey.trim();
  const reference = input.sourceReference.trim();
  const accountCode = input.accountCode.trim();
  if (!key || key.length > 200 || !reference || reference.length > 200 ||
      !isPersonalAccountCode(accountCode) || accountCode === PERSONAL_FUNDS_ACCOUNT ||
      !validAmount(input.amount) ||
      state.transactions.some((transaction) => transaction.idempotencyKey === key) ||
      !Number.isFinite(input.reservedAt) || input.reservedAt < 0 ||
      !Number.isFinite(input.expiresAt) || input.expiresAt <= input.reservedAt) {
    return { state, ok: false, duplicate: false, message: 'Authorization hold metadata is invalid.' };
  }
  const existing = state.authorizationHolds.find((hold) => hold.idempotencyKey === key);
  if (existing) {
    const same = existing.id === 'pfhold:' + encodeURIComponent(key) &&
      existing.sourceReference === reference && existing.accountCode === accountCode &&
      eq(existing.amount, input.amount) &&
      existing.reservedAt === Math.floor(input.reservedAt) &&
      existing.expiresAt === Math.floor(input.expiresAt);
    return same
      ? { state, ok: true, duplicate: true, hold: existing, message: 'Duplicate authorization matched the original hold.' }
      : { state, ok: false, duplicate: false, message: 'Authorization idempotency key conflicts with different hold data.' };
  }
  if (state.authorizationHolds.length >= MAX_PERSONAL_AUTHORIZATION_HOLDS) {
    return { state, ok: false, duplicate: false, message: 'Authorization history capacity reached.' };
  }
  if (cmp(getPersonalAccountAvailableBalance(state, accountCode), input.amount) < 0) {
    return { state, ok: false, duplicate: false, message: 'Insufficient available funds for authorization.' };
  }
  const hold: PersonalAuthorizationHold = {
    id: 'pfhold:' + encodeURIComponent(key),
    idempotencyKey: key,
    sourceReference: reference,
    accountCode,
    amount: input.amount,
    reservedAt: Math.floor(input.reservedAt),
    expiresAt: Math.floor(input.expiresAt),
    status: 'ACTIVE',
    resolutionIdempotencyKey: null,
    resolvedAt: null,
    capturedTransactionId: null,
  };
  const next = { ...state, authorizationHolds: [...state.authorizationHolds, hold] };
  return { state: next, ok: true, duplicate: false, hold, message: 'Funds reserved; posted balance is unchanged.' };
}

export function releasePersonalAuthorizationHold(
  state: PersonalFinanceState,
  input: {
    holdId: string;
    idempotencyKey: string;
    resolvedAt: number;
    status: 'RELEASED' | 'EXPIRED';
  }
): PersonalAuthorizationHoldResult {
  const key = input.idempotencyKey.trim();
  const hold = state.authorizationHolds.find((item) => item.id === input.holdId);
  if (!key || key.length > 200 || !hold || key === hold.idempotencyKey || !Number.isFinite(input.resolvedAt) ||
      input.resolvedAt < hold.reservedAt || !['RELEASED', 'EXPIRED'].includes(input.status) ||
      (input.status === 'EXPIRED' && input.resolvedAt < hold.expiresAt) ||
      (input.status === 'RELEASED' && input.resolvedAt >= hold.expiresAt)) {
    return { state, ok: false, duplicate: false, message: 'Authorization release metadata is invalid.' };
  }
  if (hold.status === input.status && hold.resolutionIdempotencyKey === key &&
      hold.resolvedAt === Math.floor(input.resolvedAt)) {
    return { state, ok: true, duplicate: true, hold, message: 'Duplicate hold release matched the original result.' };
  }
  if (hold.status !== 'ACTIVE') {
    return { state, ok: false, duplicate: false, hold, message: 'Authorization hold has already been resolved.' };
  }
  if (state.transactions.some((transaction) => transaction.idempotencyKey === key) ||
      state.authorizationHolds.some((item) => item.id !== hold.id &&
      (item.resolutionIdempotencyKey === key || item.idempotencyKey === key))) {
    return { state, ok: false, duplicate: false, message: 'Authorization release idempotency key is already in use.' };
  }
  const resolved: PersonalAuthorizationHold = {
    ...hold,
    status: input.status,
    resolutionIdempotencyKey: key,
    resolvedAt: Math.floor(input.resolvedAt),
  };
  const next = {
    ...state,
    authorizationHolds: state.authorizationHolds.map((item) => item.id === hold.id ? resolved : item),
  };
  return { state: next, ok: true, duplicate: false, hold: resolved, message: 'Authorization hold released.' };
}

export function capturePersonalAuthorizationHold(
  state: PersonalFinanceState,
  input: {
    holdId: string;
    idempotencyKey: string;
    amount: BigNum;
    postedAt: number;
    description: string;
    counterAccountCode: string;
    sourceType?: 'card-purchase' | 'merchant-payment' | 'wallet-transfer';
  }
): PersonalPostingResult {
  const key = input.idempotencyKey.trim();
  const sourceType = input.sourceType ?? 'card-purchase';
  const hold = state.authorizationHolds.find((item) => item.id === input.holdId);
  if (!key || key.length > 200 || !hold || key === hold.idempotencyKey || !validAmount(input.amount) ||
      cmp(input.amount, hold.amount) > 0 || !Number.isFinite(input.postedAt) ||
      input.postedAt < hold.reservedAt || input.postedAt >= hold.expiresAt || !input.description.trim() ||
      !input.counterAccountCode.trim() || isPersonalAccountCode(input.counterAccountCode.trim()) ||
      !['card-purchase', 'merchant-payment', 'wallet-transfer'].includes(sourceType)) {
    return { state, ok: false, duplicate: false, message: 'Authorization capture metadata is invalid.' };
  }
  const existing = state.transactions.find((item) => item.idempotencyKey === key);
  if (existing) {
    const journal = state.journals.find((item) => item.id === existing.journalId);
    const personalLine = journal?.lines.find((line) => line.accountCode === hold.accountCode);
    const counterLine = journal?.lines.find((line) => line.accountCode === input.counterAccountCode.trim());
    const same = hold.status === 'CAPTURED' && hold.resolutionIdempotencyKey === key &&
      hold.capturedTransactionId === existing.transactionId &&
      existing.sourceType === sourceType && existing.direction === 'debit' && existing.accountCode === hold.accountCode &&
      existing.sourceReference === hold.sourceReference && eq(existing.amount, input.amount) &&
      existing.postedAt === Math.floor(input.postedAt) &&
      existing.description === input.description.trim().slice(0, 240) &&
      journal?.lines.length === 2 && Boolean(personalLine && counterLine) &&
      eq(personalLine!.credit, input.amount) && eq(personalLine!.debit, ZERO) &&
      eq(counterLine!.debit, input.amount) && eq(counterLine!.credit, ZERO);
    return same
      ? { state, ok: true, duplicate: true, transaction: existing, message: 'Duplicate capture matched the original posted transaction.' }
      : { state, ok: false, duplicate: false, message: 'Capture idempotency key conflicts with another transaction.' };
  }
  if (hold.status !== 'ACTIVE') {
    return { state, ok: false, duplicate: false, message: 'Authorization is no longer active.' };
  }
  const releasedForCapture = {
    ...state,
    authorizationHolds: state.authorizationHolds.map((item) => item.id === hold.id
      ? { ...item, status: 'CAPTURED' as const, resolutionIdempotencyKey: key,
        resolvedAt: Math.floor(input.postedAt) }
      : item),
  };
  const posting = postJournal(
    releasedForCapture,
    {
      idempotencyKey: key,
      sourceType,
      sourceReference: hold.sourceReference,
      amount: input.amount,
      postedAt: input.postedAt,
      description: input.description,
      personalAccountCode: hold.accountCode,
      counterAccountCode: input.counterAccountCode,
    },
    'debit',
    PERSONAL_FUNDS_ACCOUNT,
    input.counterAccountCode,
  );
  if (!posting.ok || !posting.transaction) return { ...posting, state };
  const capturedHold: PersonalAuthorizationHold = {
    ...hold,
    status: 'CAPTURED',
    resolutionIdempotencyKey: key,
    resolvedAt: Math.floor(input.postedAt),
    capturedTransactionId: posting.transaction.transactionId,
  };
  const next = {
    ...posting.state,
    authorizationHolds: posting.state.authorizationHolds.map((item) =>
      item.id === hold.id ? capturedHold : item),
  };
  return { ...posting, state: next, message: 'Authorization captured and posted exactly once.' };
}


export function capturePersonalAuthorizationTransferHold(
  state: PersonalFinanceState,
  input: {
    holdId: string;
    idempotencyKey: string;
    amount: BigNum;
    postedAt: number;
    description: string;
    destinationAccountCode: string;
    sourceType: 'atm-withdrawal' | 'atm-deposit' | 'interbank-transfer';
  }
): PersonalPostingResult {
  const key = input.idempotencyKey.trim();
  const destination = input.destinationAccountCode.trim();
  const description = input.description.trim().slice(0, 240);
  const hold = state.authorizationHolds.find((item) => item.id === input.holdId);
  if (!key || key.length > 200 || !hold || key === hold.idempotencyKey ||
      !validAmount(input.amount) || cmp(input.amount, hold.amount) > 0 ||
      !Number.isFinite(input.postedAt) || input.postedAt < hold.reservedAt ||
      input.postedAt >= hold.expiresAt || !description ||
      !isPersonalAccountCode(destination) || destination === hold.accountCode ||
      (input.sourceType !== 'atm-withdrawal' &&
        input.sourceType !== 'atm-deposit' &&
        input.sourceType !== 'interbank-transfer')) {
    return { state, ok: false, duplicate: false, message: 'Authorization transfer capture metadata is invalid.' };
  }

  const existing = state.transactions.find((item) => item.idempotencyKey === key);
  if (existing) {
    const same = hold.status === 'CAPTURED' &&
      hold.resolutionIdempotencyKey === key &&
      hold.capturedTransactionId === existing.transactionId &&
      existing.sourceType === input.sourceType &&
      existing.direction === 'transfer' &&
      existing.accountCode === hold.accountCode &&
      existing.destinationAccountCode === destination &&
      existing.sourceReference === hold.sourceReference &&
      eq(existing.amount, input.amount) &&
      existing.postedAt === Math.floor(input.postedAt) &&
      existing.description === description;
    return same
      ? { state, ok: true, duplicate: true, transaction: existing, message: 'Duplicate authorization transfer capture matched the original transfer.' }
      : { state, ok: false, duplicate: false, message: 'Authorization transfer capture key conflicts with different transaction data.' };
  }
  if (hold.status !== 'ACTIVE' ||
      state.transactions.some((item) => item.idempotencyKey === key)) {
    return { state, ok: false, duplicate: false, message: 'Authorization is no longer active.' };
  }

  const reservedState = {
    ...state,
    authorizationHolds: state.authorizationHolds.map((item) => item.id === hold.id
      ? {
        ...item,
        status: 'CAPTURED' as const,
        resolutionIdempotencyKey: key,
        resolvedAt: Math.floor(input.postedAt),
      }
      : item),
  };
  const posting = transferPersonalFunds(reservedState, {
    idempotencyKey: key,
    sourceType: input.sourceType,
    sourceReference: hold.sourceReference,
    fromAccountCode: hold.accountCode,
    toAccountCode: destination,
    amount: input.amount,
    postedAt: input.postedAt,
    description,
  });
  if (!posting.ok || !posting.transaction) return { ...posting, state };

  const capturedHold: PersonalAuthorizationHold = {
    ...hold,
    status: 'CAPTURED',
    resolutionIdempotencyKey: key,
    resolvedAt: Math.floor(input.postedAt),
    capturedTransactionId: posting.transaction.transactionId,
  };
  const next = {
    ...posting.state,
    authorizationHolds: posting.state.authorizationHolds.map((item) =>
      item.id === hold.id ? capturedHold : item),
  };
  return { ...posting, state: next, message: 'Authorization transfer captured and posted exactly once.' };
}

function validAmount(amount: unknown): amount is BigNum {
  return isValidBN(amount) && gt(amount, ZERO);
}

function postJournal(
  state: PersonalFinanceState,
  input: PersonalPostingInput,
  direction: 'credit' | 'debit',
  defaultPersonalAccountCode: string,
  counterAccountCode: string,
  reversalOf?: string
): PersonalPostingResult {
  const personalAccountCode = input.personalAccountCode?.trim() || defaultPersonalAccountCode;
  const idempotencyKey = input.idempotencyKey.trim();
  const sourceReference = input.sourceReference.trim();
  const description = input.description.trim().slice(0, 240);
  const counterCode = counterAccountCode.trim();

  if (!idempotencyKey || idempotencyKey.length > 200 ||
      !sourceReference || sourceReference.length > 200 ||
      !description || !counterCode || counterCode.length > 120 ||
      !isPersonalAccountCode(personalAccountCode) || counterCode === personalAccountCode ||
      isPersonalAccountCode(counterCode)) {
    return { state, ok: false, duplicate: false, message: 'Financial transaction metadata is invalid.' };
  }
  if (!validAmount(input.amount)) {
    return { state, ok: false, duplicate: false, message: 'Transaction amount must be a valid positive amount.' };
  }
  if (!Number.isFinite(input.postedAt) || input.postedAt < 0) {
    return { state, ok: false, duplicate: false, message: 'Transaction timestamp is invalid.' };
  }

  const existing = state.transactions.find((item) => item.idempotencyKey === idempotencyKey);
  if (existing) {
    const existingJournal = state.journals.find((item) => item.id === existing.journalId);
    const existingPersonalLine = existingJournal?.lines.find((line) => line.accountCode === personalAccountCode);
    const existingCounterLine = existingJournal?.lines.find((line) => line.accountCode === counterCode);
    const existingDirection = existingPersonalLine
      ? cmp(existingPersonalLine.debit, existingPersonalLine.credit) > 0 ? 'credit' : 'debit'
      : null;
    const same = existing.sourceType === input.sourceType &&
      existing.sourceReference === sourceReference &&
      existing.accountCode === personalAccountCode &&
      existing.destinationAccountCode === undefined &&
      eq(existing.amount, input.amount) &&
      existing.description === description &&
      existingDirection === direction &&
      existing.postedAt === Math.floor(input.postedAt) &&
      existingJournal?.description === description &&
      existingJournal?.lines.filter((line) => line.accountCode === personalAccountCode).length === 1 &&
      existingJournal?.lines.filter((line) => line.accountCode === counterCode).length === 1 &&
      Boolean(existingCounterLine) &&
      Boolean(existingPersonalLine) &&
      eq(existingPersonalLine!.debit, direction === 'credit' ? input.amount : ZERO) &&
      eq(existingPersonalLine!.credit, direction === 'credit' ? ZERO : input.amount) &&
      eq(existingCounterLine!.debit, direction === 'credit' ? ZERO : input.amount) &&
      eq(existingCounterLine!.credit, direction === 'credit' ? input.amount : ZERO);
    if (!same) {
      return { state, ok: false, duplicate: false, message: 'Idempotency key was already used with different transaction data.' };
    }
    return {
      state,
      ok: true,
      duplicate: true,
      transaction: existing,
      message: 'Duplicate request matched the original posted transaction.',
    };
  }

  if (state.transactions.length >= MAX_PERSONAL_FINANCE_TRANSACTIONS) {
    return { state, ok: false, duplicate: false, message: 'Personal ledger capacity reached; financial history must be archived safely before new postings.' };
  }
  const journalBalance = calculatePersonalFundsBalance(state.journals);
  if (!isValidBN(state.postedBalance) || cmp(state.postedBalance, ZERO) < 0 ||
      !eq(state.postedBalance, journalBalance)) {
    return { state, ok: false, duplicate: false, message: 'Personal balance projection is invalid.' };
  }
  const accountBalance = calculatePersonalAccountBalance(state.journals, personalAccountCode);
  if (direction === 'debit' && cmp(getPersonalAccountAvailableBalance(state, personalAccountCode), input.amount) < 0) {
    return { state, ok: false, duplicate: false, message: 'Insufficient available funds in the selected personal account.' };
  }
  const nextBalance = direction === 'credit'
    ? add(state.postedBalance, input.amount)
    : sub(state.postedBalance, input.amount);
  if (cmp(nextBalance, ZERO) < 0) {
    return { state, ok: false, duplicate: false, message: 'Insufficient personal funds for this debit.' };
  }

  const transactionId = 'pftx:' + encodeURIComponent(idempotencyKey);
  const journalId = 'pfj:' + encodeURIComponent(idempotencyKey);
  const playerDebit = direction === 'credit' ? input.amount : ZERO;
  const playerCredit = direction === 'credit' ? ZERO : input.amount;
  const counterDebit = direction === 'credit' ? ZERO : input.amount;
  const counterCredit = direction === 'credit' ? input.amount : ZERO;
  const lines: PersonalFinanceJournalLine[] = [
    {
      accountCode: personalAccountCode,
      currency: PERSONAL_FINANCE_CURRENCY,
      debit: playerDebit,
      credit: playerCredit,
    },
    {
      accountCode: counterCode,
      currency: PERSONAL_FINANCE_CURRENCY,
      debit: counterDebit,
      credit: counterCredit,
    },
  ];
  const journal: PersonalFinanceJournal = {
    id: journalId,
    transactionId,
    postedAt: Math.floor(input.postedAt),
    description,
    ...(reversalOf ? { reversalOf } : {}),
    lines,
  };
  const transaction: PersonalFinanceTransaction = {
    transactionId,
    idempotencyKey,
    sourceType: input.sourceType,
    sourceReference,
    direction,
    accountCode: personalAccountCode,
    amount: input.amount,
    currency: PERSONAL_FINANCE_CURRENCY,
    postedAt: Math.floor(input.postedAt),
    journalId,
    description,
    ...(reversalOf ? { reversalOf } : {}),
  };
  const next: PersonalFinanceState = {
    ...state,
    transactions: [...state.transactions, transaction],
    journals: [...state.journals, journal],
    postedBalance: nextBalance,
  };
  const journalCheck = validateJournal(journal);
  if (!journalCheck.ok) {
    return { state, ok: false, duplicate: false, message: 'Financial journal failed double-entry validation.' };
  }
  return { state: next, ok: true, duplicate: false, transaction, message: 'Financial transaction posted.' };
}

export function postPersonalCredit(
  state: PersonalFinanceState,
  input: PersonalCreditPostingInput
): PersonalPostingResult {
  const requestedAccountCode = input.personalAccountCode?.trim();
  const isCanonicalLegacyMigration =
    input.sourceType === 'legacy-opening-balance' &&
    !requestedAccountCode &&
    input.idempotencyKey.trim().startsWith('migration:legacy-personal-savings:v') &&
    input.sourceReference.trim() === 'career.personalSavings';
  if (
    (input.sourceType === 'legacy-opening-balance' && !isCanonicalLegacyMigration) ||
    (input.sourceType !== 'legacy-opening-balance' &&
      (!requestedAccountCode || requestedAccountCode === PERSONAL_FUNDS_ACCOUNT))
  ) {
    return {
      state,
      ok: false,
      duplicate: false,
      message: 'Open an active personal bank account before receiving or posting personal financial transactions.',
    };
  }
  const defaultCounter = input.sourceType === 'legacy-opening-balance'
    ? 'EQUITY.OPENING_PERSONAL_BALANCE'
    : input.sourceType === 'txt-payroll'
      ? 'INCOME.TWENTY8_PAYROLL'
      : input.sourceType === 'owner-salary'
        ? 'INCOME.OWNER_SALARY'
        : input.sourceType === 'owner-dividend' || input.sourceType === 'restaurant-distribution'
          ? 'INCOME.OWNER_DIVIDEND'
          : input.sourceType === 'owner-draw'
            ? 'INCOME.OWNER_DRAW'
            : input.sourceType === 'freelance-payout'
              ? 'INCOME.FREELANCE'
              : input.sourceType === 'creator-payout'
                ? 'INCOME.CREATOR_ECONOMY'
                : input.sourceType === 'founder-gift-redemption'
                  ? 'INCOME.FOUNDER_GIFT'
                  : input.sourceType === 'personal-asset-proceeds'
                    ? 'INCOME.PERSONAL_ASSET_DISPOSAL'
                    : input.sourceType === 'personal-asset-income'
                      ? 'INCOME.PERSONAL_ASSET_RENTAL'
                      : 'INCOME.OTHER_PERSONAL';
  return postJournal(
    state,
    input,
    'credit',
    PERSONAL_FUNDS_ACCOUNT,
    input.counterAccountCode ?? defaultCounter
  );
}

export function postPersonalDebit(
  state: PersonalFinanceState,
  input: PersonalDebitPostingInput
): PersonalPostingResult {
  const requestedAccountCode = input.personalAccountCode?.trim();
  if (!requestedAccountCode || requestedAccountCode === PERSONAL_FUNDS_ACCOUNT) {
    return {
      state,
      ok: false,
      duplicate: false,
      message: 'Open an active personal bank account before spending or posting personal financial transactions.',
    };
  }
  const defaultDebitCounter =
    input.sourceType === 'card-purchase'
      ? 'CLEARING.CARD_MERCHANT'
      : input.sourceType === 'atm-fee'
        ? 'EXPENSE.PERSONAL_ATM_FEES'
        : input.sourceType === 'interbank-fee'
          ? 'EXPENSE.PERSONAL_INTERBANK_FEES'
          : input.sourceType === 'wallet-fee'
            ? 'EXPENSE.PERSONAL_WALLET_FEES'
            : input.sourceType === 'wallet-transfer'
              ? 'CLEARING.WALLET_TRANSFER'
              : input.sourceType === 'personal-asset-purchase'
                ? 'ASSET.PERSONAL_FIXED_ASSETS'
                : input.sourceType === 'personal-asset-maintenance'
                  ? 'EXPENSE.PERSONAL_ASSET_MAINTENANCE'
                  : 'CLEARING.PERSONAL_OUTFLOW';
  return postJournal(
    state,
    input,
    'debit',
    PERSONAL_FUNDS_ACCOUNT,
    input.counterAccountCode ?? defaultDebitCounter
  );
}

/** Full immutable reversal. Partial reversals are deferred until the payment rails phase. */

export interface PersonalTransferPostingInput {
  idempotencyKey: string;
  sourceType: 'bank-account-migration' | 'bank-transfer' | 'atm-withdrawal' | 'atm-deposit' | 'interbank-transfer' | 'wallet-topup' | 'wallet-cashout';
  sourceReference: string;
  fromAccountCode: string;
  toAccountCode: string;
  amount: BigNum;
  postedAt: number;
  description: string;
}

/** Internal player-to-player-account transfer; total personal wealth is unchanged. */
export function transferPersonalFunds(
  state: PersonalFinanceState,
  input: PersonalTransferPostingInput
): PersonalPostingResult {
  const idempotencyKey = input.idempotencyKey.trim();
  const sourceReference = input.sourceReference.trim();
  const fromCode = input.fromAccountCode.trim();
  const toCode = input.toAccountCode.trim();
  const description = input.description.trim().slice(0, 240);
  if (
      ((fromCode === PERSONAL_FUNDS_ACCOUNT || toCode === PERSONAL_FUNDS_ACCOUNT) &&
        input.sourceType !== 'bank-account-migration') ||
      !idempotencyKey || idempotencyKey.length > 200 ||
      !sourceReference || sourceReference.length > 200 ||
      !description || !isPersonalAccountCode(fromCode) || !isPersonalAccountCode(toCode) ||
      fromCode === toCode ||
      (input.sourceType === 'atm-withdrawal' && toCode !== PLAYER_CASH_ON_HAND_ACCOUNT) ||
      (input.sourceType === 'atm-deposit' && fromCode !== PLAYER_CASH_ON_HAND_ACCOUNT) ||
      (input.sourceType === 'interbank-transfer' &&
        (!isPlayerDepositAccountCode(fromCode) || !isPlayerDepositAccountCode(toCode))) ||
      (input.sourceType === 'wallet-topup' &&
        (!isPlayerDepositAccountCode(fromCode) || !isPlayerWalletAccountCode(toCode))) ||
      (input.sourceType === 'wallet-cashout' &&
        (!isPlayerWalletAccountCode(fromCode) || !isPlayerDepositAccountCode(toCode))) ||
      !validAmount(input.amount) ||
      !Number.isFinite(input.postedAt) || input.postedAt < 0) {
    return { state, ok: false, duplicate: false, message: 'Personal account transfer metadata is invalid.' };
  }

  const transactionId = 'pftx:' + encodeURIComponent(idempotencyKey);
  const journalId = 'pfj:' + encodeURIComponent(idempotencyKey);
  const existing = state.transactions.find((item) => item.idempotencyKey === idempotencyKey);
  if (existing) {
    const journal = state.journals.find((item) => item.id === existing.journalId);
    const fromLine = journal?.lines.find((line) => line.accountCode === fromCode);
    const toLine = journal?.lines.find((line) => line.accountCode === toCode);
    const same = existing.transactionId === transactionId &&
      existing.journalId === journalId &&
      existing.sourceType === input.sourceType &&
      existing.sourceReference === sourceReference &&
      existing.direction === 'transfer' &&
      existing.accountCode === fromCode &&
      existing.destinationAccountCode === toCode &&
      eq(existing.amount, input.amount) &&
      existing.currency === PERSONAL_FINANCE_CURRENCY &&
      existing.postedAt === Math.floor(input.postedAt) &&
      existing.description === description &&
      journal?.postedAt === Math.floor(input.postedAt) &&
      journal?.description === description &&
      journal?.lines.length === 2 &&
      Boolean(fromLine && toLine) &&
      eq(fromLine!.debit, ZERO) && eq(fromLine!.credit, input.amount) &&
      eq(toLine!.debit, input.amount) && eq(toLine!.credit, ZERO);
    return same
      ? { state, ok: true, duplicate: true, transaction: existing, message: 'Duplicate transfer matched the original posting.' }
      : { state, ok: false, duplicate: false, message: 'Transfer idempotency key conflicts with different transaction data.' };
  }

  if (state.transactions.length >= MAX_PERSONAL_FINANCE_TRANSACTIONS) {
    return { state, ok: false, duplicate: false, message: 'Personal ledger capacity reached; financial history must be archived safely before new transfers.' };
  }
  const journalBalance = calculatePersonalFundsBalance(state.journals);
  if (!isValidBN(state.postedBalance) || cmp(state.postedBalance, ZERO) < 0 ||
      !eq(state.postedBalance, journalBalance)) {
    return { state, ok: false, duplicate: false, message: 'Personal balance projection is invalid.' };
  }
  if (cmp(getPersonalAccountAvailableBalance(state, fromCode), input.amount) < 0) {
    return { state, ok: false, duplicate: false, message: 'Insufficient available funds in the source account.' };
  }

  const journal: PersonalFinanceJournal = {
    id: journalId,
    transactionId,
    postedAt: Math.floor(input.postedAt),
    description,
    lines: [
      { accountCode: fromCode, currency: PERSONAL_FINANCE_CURRENCY, debit: ZERO, credit: input.amount },
      { accountCode: toCode, currency: PERSONAL_FINANCE_CURRENCY, debit: input.amount, credit: ZERO },
    ],
  };
  const transaction: PersonalFinanceTransaction = {
    transactionId,
    idempotencyKey,
    sourceType: input.sourceType,
    sourceReference,
    direction: 'transfer',
    accountCode: fromCode,
    destinationAccountCode: toCode,
    amount: input.amount,
    currency: PERSONAL_FINANCE_CURRENCY,
    postedAt: Math.floor(input.postedAt),
    journalId,
    description,
  };
  if (!validateJournal(journal).ok) {
    return { state, ok: false, duplicate: false, message: 'Internal transfer journal failed double-entry validation.' };
  }
  return {
    state: {
      ...state,
      transactions: [...state.transactions, transaction],
      journals: [...state.journals, journal],
      postedBalance: state.postedBalance,
    },
    ok: true,
    duplicate: false,
    transaction,
    message: 'Personal funds transferred between ledger accounts.',
  };
}

export function reversePersonalTransaction(
  state: PersonalFinanceState,
  input: {
    idempotencyKey: string;
    originalTransactionId: string;
    postedAt: number;
    reason: string;
  }
): PersonalPostingResult {
  const idempotencyKey = input.idempotencyKey.trim();
  const reason = input.reason.trim();
  if (!idempotencyKey || idempotencyKey.length > 200 ||
      !input.originalTransactionId.trim() ||
      !Number.isFinite(input.postedAt) || input.postedAt < 0 || !reason) {
    return { state, ok: false, duplicate: false, message: 'Reversal metadata is invalid.' };
  }
  const postedAt = Math.floor(input.postedAt);
  const description = ('Reversal: ' + reason).slice(0, 240);
  const existing = state.transactions.find((item) => item.idempotencyKey === idempotencyKey);
  if (existing) {
    const same = existing.sourceType === 'reversal' &&
      existing.direction === 'reversal' &&
      existing.reversalOf === input.originalTransactionId &&
      existing.sourceReference === input.originalTransactionId &&
      existing.postedAt === postedAt &&
      existing.description === description;
    return same
      ? { state, ok: true, duplicate: true, transaction: existing, message: 'Duplicate reversal request matched the original reversal.' }
      : { state, ok: false, duplicate: false, message: 'Reversal idempotency key conflicts with different transaction data.' };
  }

  const original = state.transactions.find((item) => item.transactionId === input.originalTransactionId);
  if (original?.sourceType === 'bank-account-migration') {
    return { state, ok: false, duplicate: false, message: 'The opening migration into the bank-account ledger cannot be reversed through a generic reversal command.' };
  }
  if (!original) {
    return { state, ok: false, duplicate: false, message: 'Original financial transaction was not found.' };
  }
  if (original.sourceType === 'reversal' || original.direction === 'reversal' ||
      state.transactions.some((item) => item.reversalOf === original.transactionId)) {
    return { state, ok: false, duplicate: false, message: 'Original financial transaction has already been reversed or is itself a reversal.' };
  }
  const originalJournal = state.journals.find((item) => item.id === original.journalId);
  if (!originalJournal) {
    return { state, ok: false, duplicate: false, message: 'Original journal is missing; reversal is blocked.' };
  }
  if (state.transactions.length >= MAX_PERSONAL_FINANCE_TRANSACTIONS) {
    return { state, ok: false, duplicate: false, message: 'Personal ledger capacity reached; financial history must be archived safely before a reversal.' };
  }
  if (!isValidBN(state.postedBalance) || cmp(state.postedBalance, ZERO) < 0) {
    return { state, ok: false, duplicate: false, message: 'Personal balance projection is invalid.' };
  }
  const accountAfterOriginalCredit = calculatePersonalAccountBalance(state.journals, original.accountCode);
  const destinationBalance = original.destinationAccountCode
    ? calculatePersonalAccountBalance(state.journals, original.destinationAccountCode)
    : ZERO;
  if (original.direction === 'credit' && cmp(accountAfterOriginalCredit, original.amount) < 0) {
    return { state, ok: false, duplicate: false, message: 'Reversal would overdraw the original credit account.' };
  }
  if (original.direction === 'transfer' && original.destinationAccountCode &&
      cmp(getPersonalAccountAvailableBalance(state, original.destinationAccountCode), original.amount) < 0) {
    return { state, ok: false, duplicate: false, message: 'Transfer reversal would overdraw the destination account.' };
  }
  const nextBalance = original.direction === 'credit'
    ? sub(state.postedBalance, original.amount)
    : original.direction === 'debit'
      ? add(state.postedBalance, original.amount)
      : state.postedBalance;
  if (cmp(nextBalance, ZERO) < 0) {
    return { state, ok: false, duplicate: false, message: 'Reversal would violate personal balance integrity.' };
  }
  const reversedLines = originalJournal.lines.map((line) => ({
    accountCode: line.accountCode,
    currency: line.currency,
    debit: line.credit,
    credit: line.debit,
  }));
  const transactionId = 'pftx:' + encodeURIComponent(idempotencyKey);
  const journalId = 'pfj:' + encodeURIComponent(idempotencyKey);
  const journal: PersonalFinanceJournal = {
    id: journalId,
    transactionId,
    postedAt,
    description,
    reversalOf: original.transactionId,
    lines: reversedLines,
  };
  const transaction: PersonalFinanceTransaction = {
    transactionId,
    idempotencyKey,
    sourceType: 'reversal',
    sourceReference: original.transactionId,
    direction: 'reversal',
    accountCode: original.accountCode,
    ...(original.destinationAccountCode ? { destinationAccountCode: original.destinationAccountCode } : {}),
    amount: original.amount,
    currency: PERSONAL_FINANCE_CURRENCY,
    postedAt,
    journalId,
    description,
    reversalOf: original.transactionId,
  };
  const next: PersonalFinanceState = {
    ...state,
    transactions: [...state.transactions, transaction],
    journals: [...state.journals, journal],
    postedBalance: nextBalance,
  };
  if (!validateJournal(journal).ok) {
    return { state, ok: false, duplicate: false, message: 'Reversal journal failed double-entry validation.' };
  }
  return { state: next, ok: true, duplicate: false, transaction, message: 'Financial transaction reversed.' };
}

function validateJournal(journal: PersonalFinanceJournal): { ok: boolean } {
  if (!journal.id || !journal.transactionId || journal.lines.length < 2) return { ok: false };
  let debit = ZERO;
  let credit = ZERO;
  for (const line of journal.lines) {
    if (!line.accountCode || line.currency !== PERSONAL_FINANCE_CURRENCY ||
        !isValidBN(line.debit) || !isValidBN(line.credit) ||
        cmp(line.debit, ZERO) < 0 || cmp(line.credit, ZERO) < 0 ||
        (gt(line.debit, ZERO) && gt(line.credit, ZERO))) return { ok: false };
    debit = add(debit, line.debit);
    credit = add(credit, line.credit);
  }
  return { ok: eq(debit, credit) && gt(debit, ZERO) };
}

export function reconcilePersonalFinance(state: PersonalFinanceState): PersonalFinanceReconciliation {
  const invalidTransactions: string[] = [];
  const unbalancedJournals: string[] = [];
  const missingJournalTransactions: string[] = [];
  const orphanJournals: string[] = [];
  const duplicateIdempotencyKeys: string[] = [];
  const transactionById = new Map<string, PersonalFinanceTransaction>();
  const transactionIdCounts = new Map<string, number>();
  const reversalCounts = new Map<string, number>();
  const journalById = new Map<string, PersonalFinanceJournal>();
  const journalIdCounts = new Map<string, number>();
  const journalsByTransactionId = new Map<string, PersonalFinanceJournal>();
  const journalsByTransactionIdCounts = new Map<string, number>();
  const seenKeys = new Set<string>();

  for (const transaction of state.transactions) {
    transactionIdCounts.set(transaction.transactionId, (transactionIdCounts.get(transaction.transactionId) ?? 0) + 1);
    transactionById.set(transaction.transactionId, transactionById.get(transaction.transactionId) ?? transaction);
    if (transaction.reversalOf) {
      reversalCounts.set(transaction.reversalOf, (reversalCounts.get(transaction.reversalOf) ?? 0) + 1);
    }
  }
  for (const journal of state.journals) {
    journalIdCounts.set(journal.id, (journalIdCounts.get(journal.id) ?? 0) + 1);
    journalById.set(journal.id, journalById.get(journal.id) ?? journal);
    journalsByTransactionIdCounts.set(
      journal.transactionId,
      (journalsByTransactionIdCounts.get(journal.transactionId) ?? 0) + 1
    );
    journalsByTransactionId.set(
      journal.transactionId,
      journalsByTransactionId.get(journal.transactionId) ?? journal
    );
  }

  for (const transaction of state.transactions) {
    if (seenKeys.has(transaction.idempotencyKey)) duplicateIdempotencyKeys.push(transaction.idempotencyKey);
    seenKeys.add(transaction.idempotencyKey);
    if ((transactionIdCounts.get(transaction.transactionId) ?? 0) !== 1) {
      invalidTransactions.push(transaction.transactionId);
    }

    const journal = journalById.get(transaction.journalId);
    if (!journal || (journalIdCounts.get(transaction.journalId) ?? 0) !== 1 ||
        journal.transactionId !== transaction.transactionId ||
        journal.id !== 'pfj:' + encodeURIComponent(transaction.idempotencyKey) ||
        transaction.transactionId !== 'pftx:' + encodeURIComponent(transaction.idempotencyKey) ||
        journal.postedAt !== transaction.postedAt ||
        journal.description !== transaction.description) {
      missingJournalTransactions.push(transaction.transactionId);
    }

    if (!validAmount(transaction.amount) || transaction.currency !== PERSONAL_FINANCE_CURRENCY ||
        !transaction.idempotencyKey || !transaction.sourceReference ||
        transaction.idempotencyKey.length > 200 ||
        !Number.isFinite(transaction.postedAt) || transaction.postedAt < 0) {
      invalidTransactions.push(transaction.transactionId);
      continue;
    }
    if (!journal) continue;

    if (!isPersonalAccountCode(transaction.accountCode)) {
      invalidTransactions.push(transaction.transactionId);
      continue;
    }

    if (transaction.direction === 'credit' || transaction.direction === 'debit') {
      const playerLines = journal.lines.filter((line) => line.accountCode === transaction.accountCode);
      const counterLines = journal.lines.filter((line) => !isPersonalAccountCode(line.accountCode));
      if (journal.lines.length !== 2 || playerLines.length !== 1 || counterLines.length !== 1 ||
          transaction.destinationAccountCode !== undefined ||
          !eq(add(playerLines[0].debit, playerLines[0].credit), transaction.amount) ||
          !eq(add(counterLines[0].debit, counterLines[0].credit), transaction.amount)) {
        invalidTransactions.push(transaction.transactionId);
        continue;
      }
      if (transaction.direction === 'credit') {
        if (transaction.sourceType === 'reversal' || transaction.sourceType === 'bank-transfer' ||
            transaction.sourceType === 'bank-account-migration' || transaction.reversalOf ||
            journal.reversalOf || !eq(playerLines[0].debit, transaction.amount) ||
            !eq(playerLines[0].credit, ZERO) || !eq(counterLines[0].debit, ZERO) ||
            !eq(counterLines[0].credit, transaction.amount)) invalidTransactions.push(transaction.transactionId);
      } else if (transaction.sourceType === 'reversal' || transaction.sourceType === 'bank-transfer' ||
          transaction.sourceType === 'bank-account-migration' || transaction.reversalOf ||
          journal.reversalOf || !eq(playerLines[0].debit, ZERO) ||
          !eq(playerLines[0].credit, transaction.amount) ||
          !eq(counterLines[0].debit, transaction.amount) ||
          !eq(counterLines[0].credit, ZERO)) invalidTransactions.push(transaction.transactionId);
    } else if (transaction.direction === 'transfer') {
      const fromLine = journal.lines.find((line) => line.accountCode === transaction.accountCode);
      const toLine = transaction.destinationAccountCode
        ? journal.lines.find((line) => line.accountCode === transaction.destinationAccountCode)
        : undefined;
      const allowedSource = transaction.sourceType === 'bank-transfer' ||
        transaction.sourceType === 'bank-account-migration' ||
        transaction.sourceType === 'atm-withdrawal' || transaction.sourceType === 'atm-deposit' ||
        transaction.sourceType === 'interbank-transfer' ||
        transaction.sourceType === 'wallet-topup' || transaction.sourceType === 'wallet-cashout';
      const validAtmDirection =
        (transaction.sourceType !== 'atm-withdrawal' ||
          transaction.destinationAccountCode === PLAYER_CASH_ON_HAND_ACCOUNT) &&
        (transaction.sourceType !== 'atm-deposit' ||
          transaction.accountCode === PLAYER_CASH_ON_HAND_ACCOUNT) &&
        (transaction.sourceType !== 'interbank-transfer' ||
          (isPlayerDepositAccountCode(transaction.accountCode) &&
            typeof transaction.destinationAccountCode === 'string' &&
            isPlayerDepositAccountCode(transaction.destinationAccountCode))) &&
        (transaction.sourceType !== 'wallet-topup' ||
          (isPlayerDepositAccountCode(transaction.accountCode) &&
            typeof transaction.destinationAccountCode === 'string' &&
            isPlayerWalletAccountCode(transaction.destinationAccountCode))) &&
        (transaction.sourceType !== 'wallet-cashout' ||
          (isPlayerWalletAccountCode(transaction.accountCode) &&
            typeof transaction.destinationAccountCode === 'string' &&
            isPlayerDepositAccountCode(transaction.destinationAccountCode)));
      if (!allowedSource || !validAtmDirection || !transaction.destinationAccountCode ||
          !isPersonalAccountCode(transaction.destinationAccountCode) ||
          transaction.destinationAccountCode === transaction.accountCode ||
          transaction.reversalOf || journal.reversalOf || journal.lines.length !== 2 ||
          !fromLine || !toLine || !eq(fromLine.debit, ZERO) ||
          !eq(fromLine.credit, transaction.amount) ||
          !eq(toLine.debit, transaction.amount) || !eq(toLine.credit, ZERO)) {
        invalidTransactions.push(transaction.transactionId);
      }
    } else {
      const original = transaction.reversalOf
        ? transactionById.get(transaction.reversalOf)
        : undefined;
      const originalJournal = original
        ? journalsByTransactionId.get(original.transactionId)
        : undefined;
      const reversesExactly = Boolean(original && originalJournal &&
        (transactionIdCounts.get(original.transactionId) ?? 0) === 1 &&
        (journalsByTransactionIdCounts.get(original.transactionId) ?? 0) === 1 &&
        original.sourceType !== 'reversal' && original.direction !== 'reversal' &&
        eq(original.amount, transaction.amount) &&
        transaction.sourceType === 'reversal' &&
        transaction.accountCode === original.accountCode &&
        transaction.destinationAccountCode === original.destinationAccountCode &&
        transaction.sourceReference === original.transactionId &&
        journal.reversalOf === original.transactionId &&
        (reversalCounts.get(original.transactionId) ?? 0) === 1 &&
        originalJournal.lines.length === journal.lines.length &&
        originalJournal.lines.every((line, index) => {
          const reversed = journal.lines[index];
          return reversed.accountCode === line.accountCode &&
            reversed.currency === line.currency &&
            eq(reversed.debit, line.credit) && eq(reversed.credit, line.debit);
        }));
      if (!reversesExactly) invalidTransactions.push(transaction.transactionId);
    }
  }

  const transactionIdSet = new Set(transactionIdCounts.keys());
  for (const journal of state.journals) {
    if (!transactionIdSet.has(journal.transactionId)) orphanJournals.push(journal.id);
    if (!validateJournal(journal).ok) unbalancedJournals.push(journal.id);
    if ((journalIdCounts.get(journal.id) ?? 0) !== 1) orphanJournals.push(journal.id);
  }

  const holdIds = new Set<string>();
  const holdKeys = new Set<string>();
  const holdResolutionKeys = new Set<string>();
  const activeHoldTotals = new Map<string, BigNum>();
  for (const hold of state.authorizationHolds ?? []) {
    if (!hold.id || hold.id !== 'pfhold:' + encodeURIComponent(hold.idempotencyKey) ||
        !hold.idempotencyKey || hold.idempotencyKey.length > 200 ||
        !hold.sourceReference || !isPersonalAccountCode(hold.accountCode) ||
        !validAmount(hold.amount) || !Number.isFinite(hold.reservedAt) ||
        hold.reservedAt < 0 || !Number.isFinite(hold.expiresAt) ||
        hold.expiresAt <= hold.reservedAt || holdIds.has(hold.id) ||
        holdKeys.has(hold.idempotencyKey) ||
        state.transactions.some((transaction) => transaction.idempotencyKey === hold.idempotencyKey)) {
      invalidTransactions.push('hold:' + hold.id);
      continue;
    }
    holdIds.add(hold.id);
    holdKeys.add(hold.idempotencyKey);
    if (hold.status === 'ACTIVE') {
      if (hold.resolutionIdempotencyKey !== null || hold.resolvedAt !== null ||
          hold.capturedTransactionId !== null) invalidTransactions.push('hold-active-resolution:' + hold.id);
      activeHoldTotals.set(hold.accountCode,
        add(activeHoldTotals.get(hold.accountCode) ?? ZERO, hold.amount));
    } else {
      if (!hold.resolutionIdempotencyKey || hold.resolutionIdempotencyKey === hold.idempotencyKey ||
          holdResolutionKeys.has(hold.resolutionIdempotencyKey) || !Number.isFinite(hold.resolvedAt) ||
          (hold.resolvedAt ?? -1) < hold.reservedAt) invalidTransactions.push('hold-resolution:' + hold.id);
      if (hold.resolutionIdempotencyKey) holdResolutionKeys.add(hold.resolutionIdempotencyKey);
      if (hold.status === 'CAPTURED') {
        const captured = hold.capturedTransactionId
          ? state.transactions.find((item) => item.transactionId === hold.capturedTransactionId)
          : undefined;
        const isCardCapture = (captured?.sourceType === 'card-purchase' ||
          captured?.sourceType === 'merchant-payment' || captured?.sourceType === 'wallet-transfer') &&
          captured.direction === 'debit' && captured.destinationAccountCode === undefined;
        const isAtmTransferCapture = (captured?.sourceType === 'atm-withdrawal' ||
          captured?.sourceType === 'atm-deposit') && captured.direction === 'transfer' &&
          typeof captured.destinationAccountCode === 'string' &&
          isPersonalAccountCode(captured.destinationAccountCode);
        const isInterbankTransferCapture = captured?.sourceType === 'interbank-transfer' &&
          captured.direction === 'transfer' && /^PLAYER\.DEPOSIT\./.test(captured.accountCode) &&
          typeof captured.destinationAccountCode === 'string' && /^PLAYER\.DEPOSIT\./.test(captured.destinationAccountCode);
        if (!captured || captured.idempotencyKey !== hold.resolutionIdempotencyKey ||
            (!isCardCapture && !isAtmTransferCapture && !isInterbankTransferCapture) ||
            captured.accountCode !== hold.accountCode || captured.sourceReference !== hold.sourceReference ||
            captured.postedAt !== hold.resolvedAt || cmp(captured.amount, hold.amount) > 0) {
          invalidTransactions.push('hold-capture-link:' + hold.id);
        }
      } else if (hold.status === 'RELEASED' || hold.status === 'EXPIRED') {
        if (hold.capturedTransactionId !== null ||
            (hold.status === 'RELEASED' && (hold.resolvedAt ?? Infinity) >= hold.expiresAt) ||
            (hold.status === 'EXPIRED' && (hold.resolvedAt ?? -Infinity) < hold.expiresAt)) {
          invalidTransactions.push('hold-release-capture-link:' + hold.id);
        }
      } else if (hold.status !== 'RELEASED' && hold.status !== 'EXPIRED') {
        invalidTransactions.push('hold-status:' + hold.id);
      }
    }
  }

  const accountBalances = new Map<string, BigNum>();
  for (const journal of state.journals) {
    for (const line of journal.lines) {
      if (isPersonalAccountCode(line.accountCode)) {
        accountBalances.set(line.accountCode,
          add(accountBalances.get(line.accountCode) ?? ZERO, sub(line.debit, line.credit)));
      }
    }
  }
  const negativeAccountBalances = [...accountBalances.entries()]
    .filter(([, balance]) => cmp(balance, ZERO) < 0)
    .map(([accountCode]) => accountCode);
  for (const [accountCode, held] of activeHoldTotals) {
    if (cmp(held, accountBalances.get(accountCode) ?? ZERO) > 0) {
      negativeAccountBalances.push('over-reserved:' + accountCode);
    }
  }
  const personalBalance = calculatePersonalFundsBalance(state.journals);
  const negativePersonalBalance = cmp(personalBalance, ZERO) < 0;
  const balanceProjectionMismatch = !isValidBN(state.postedBalance) ||
    !eq(state.postedBalance, personalBalance);
  const ok = invalidTransactions.length === 0 &&
    unbalancedJournals.length === 0 &&
    missingJournalTransactions.length === 0 &&
    orphanJournals.length === 0 &&
    duplicateIdempotencyKeys.length === 0 &&
    !negativePersonalBalance &&
    negativeAccountBalances.length === 0 &&
    !balanceProjectionMismatch;
  return {
    ok,
    transactionCount: state.transactions.length,
    journalCount: state.journals.length,
    invalidTransactions,
    unbalancedJournals,
    missingJournalTransactions,
    orphanJournals,
    duplicateIdempotencyKeys,
    personalBalance,
    negativePersonalBalance,
    negativeAccountBalances,
    balanceProjectionMismatch,
  };
}

export function migrateLegacyPersonalSavings(
  state: PersonalFinanceState,
  legacyAmount: BigNum,
  sourceSchemaVersion: number,
  postedAt: number
): PersonalPostingResult {
  if (!isValidBN(legacyAmount) || cmp(legacyAmount, ZERO) < 0 ||
      !Number.isFinite(sourceSchemaVersion) || sourceSchemaVersion < 0 ||
      !Number.isFinite(postedAt) || postedAt < 0) {
    return { state, ok: false, duplicate: false, message: 'Legacy personal savings migration data is invalid.' };
  }
  const normalizedSourceVersion = Math.floor(sourceSchemaVersion);
  const existingMarker = state.migration.legacyPersonalSavingsV22;
  if (existingMarker.status === 'applied') {
    const opening = existingMarker.transactionId
      ? state.transactions.find((item) => item.transactionId === existingMarker.transactionId)
      : undefined;
    const sourceMatches = existingMarker.sourceSchemaVersion === normalizedSourceVersion &&
      eq(existingMarker.sourceAmount, legacyAmount);
    const openingMatches = eq(legacyAmount, ZERO)
      ? existingMarker.transactionId === null &&
        !state.transactions.some((item) => item.sourceType === 'legacy-opening-balance')
      : Boolean(opening && opening.sourceType === 'legacy-opening-balance' &&
          opening.sourceReference === 'career.personalSavings' &&
          opening.direction === 'credit' && eq(opening.amount, legacyAmount));
    if (!sourceMatches || !openingMatches) {
      return { state, ok: false, duplicate: false, message: 'Legacy personal savings migration marker conflicts with the supplied source data.' };
    }
    return { state, ok: true, duplicate: true, message: 'Legacy personal savings migration was already applied.' };
  }
  if (eq(legacyAmount, ZERO)) {
    const next = {
      ...state,
      migration: {
        legacyPersonalSavingsV22: {
          status: 'applied' as const,
          sourceSchemaVersion: normalizedSourceVersion,
          sourceAmount: ZERO,
          transactionId: null,
          appliedAt: Math.floor(postedAt),
        },
      },
    };
    return { state: next, ok: true, duplicate: false, message: 'Zero legacy savings migrated without creating a deposit.' };
  }
  const posting = postPersonalCredit(state, {
    idempotencyKey: 'migration:legacy-personal-savings:v' + normalizedSourceVersion,
    sourceType: 'legacy-opening-balance',
    sourceReference: 'career.personalSavings',
    amount: legacyAmount,
    postedAt,
    description: 'Opening personal balance migrated from legacy save',
  });
  if (!posting.ok || !posting.transaction) return posting;
  return {
    ...posting,
    state: {
      ...posting.state,
      migration: {
        legacyPersonalSavingsV22: {
          status: 'applied',
          sourceSchemaVersion: normalizedSourceVersion,
          sourceAmount: legacyAmount,
          transactionId: posting.transaction.transactionId,
          appliedAt: Math.floor(postedAt),
        },
      },
    },
  };
}

export function serializePersonalFinanceState(state: PersonalFinanceState): SerializedPersonalFinanceState {
  return {
    version: PERSONAL_FINANCE_SCHEMA_VERSION,
    currency: PERSONAL_FINANCE_CURRENCY,
    authorizationHolds: (state.authorizationHolds ?? []).map((hold) => ({
      ...hold,
      amount: serializeBN(hold.amount),
    })),
    transactions: state.transactions.map((transaction) => ({
      ...transaction,
      amount: serializeBN(transaction.amount),
    })),
    journals: state.journals.map((journal) => ({
      ...journal,
      lines: journal.lines.map((line) => ({
        ...line,
        debit: serializeBN(line.debit),
        credit: serializeBN(line.credit),
      })),
    })),
    migration: {
      legacyPersonalSavingsV22: {
        ...state.migration.legacyPersonalSavingsV22,
        sourceAmount: serializeBN(state.migration.legacyPersonalSavingsV22.sourceAmount),
      },
    },
  };
}

export function deserializePersonalFinanceState(raw: unknown): PersonalFinanceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if ((value.version !== 1 && value.version !== PERSONAL_FINANCE_SCHEMA_VERSION) || value.currency !== PERSONAL_FINANCE_CURRENCY ||
      !Array.isArray(value.transactions) || !Array.isArray(value.journals) ||
      (value.version === PERSONAL_FINANCE_SCHEMA_VERSION && !Array.isArray(value.authorizationHolds)) ||
      (value.authorizationHolds !== undefined && !Array.isArray(value.authorizationHolds)) ||
      value.transactions.length > MAX_PERSONAL_FINANCE_TRANSACTIONS ||
      value.journals.length > MAX_PERSONAL_FINANCE_TRANSACTIONS) return null;
  const rawMigration = value.migration && typeof value.migration === 'object'
    ? (value.migration as Record<string, unknown>).legacyPersonalSavingsV22 as Record<string, unknown> | undefined
    : undefined;
  if (!rawMigration || (rawMigration.status !== 'not_required' && rawMigration.status !== 'applied')) return null;
  const sourceAmount = deserializeBN(rawMigration.sourceAmount, ZERO);
  if (!isValidBN(sourceAmount) || cmp(sourceAmount, ZERO) < 0) return null;

  const transactions: PersonalFinanceTransaction[] = [];
  for (const rawItem of value.transactions) {
    if (!rawItem || typeof rawItem !== 'object') return null;
    const item = rawItem as Record<string, unknown>;
    const amount = deserializeBN(item.amount, ZERO);
    if (typeof item.transactionId !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.sourceType !== 'string' || typeof item.sourceReference !== 'string' ||
        typeof item.direction !== 'string' || typeof item.journalId !== 'string' ||
        typeof item.description !== 'string' || !Number.isFinite(Number(item.postedAt)) ||
        item.currency !== PERSONAL_FINANCE_CURRENCY || !validAmount(amount) ||
        !['legacy-opening-balance', 'txt-payroll', 'owner-salary', 'owner-dividend', 'owner-draw', 'restaurant-distribution', 'freelance-payout', 'creator-payout', 'founder-gift-redemption', 'founder-capital', 'bank-account-migration', 'bank-transfer', 'atm-withdrawal', 'atm-deposit', 'card-purchase', 'atm-fee', 'interbank-transfer', 'interbank-fee', 'wallet-topup', 'wallet-cashout', 'wallet-transfer', 'wallet-fee', 'merchant-payment', 'merchant-refund', 'shop-purchase', 'personal-asset-purchase', 'personal-asset-proceeds', 'personal-asset-income', 'personal-asset-maintenance', 'reversal'].includes(item.sourceType) ||
        !['credit', 'debit', 'transfer', 'reversal'].includes(item.direction) ||
        (item.accountCode !== undefined && (typeof item.accountCode !== 'string' || !isPersonalAccountCode(item.accountCode))) ||
        (item.destinationAccountCode !== undefined &&
          (typeof item.destinationAccountCode !== 'string' || !isPersonalAccountCode(item.destinationAccountCode)))) return null;
    const accountCode = typeof item.accountCode === 'string' ? item.accountCode : PERSONAL_FUNDS_ACCOUNT;
    if (!isPersonalAccountCode(accountCode)) return null;
    transactions.push({
      transactionId: item.transactionId,
      idempotencyKey: item.idempotencyKey,
      sourceType: item.sourceType as PersonalFinanceSourceType,
      sourceReference: item.sourceReference,
      direction: item.direction as PersonalFinanceTransaction['direction'],
      accountCode,
      ...(typeof item.destinationAccountCode === 'string' ? { destinationAccountCode: item.destinationAccountCode } : {}),
      amount,
      currency: PERSONAL_FINANCE_CURRENCY,
      postedAt: Math.max(0, Math.floor(Number(item.postedAt))),
      journalId: item.journalId,
      description: item.description.slice(0, 240),
      ...(typeof item.reversalOf === 'string' ? { reversalOf: item.reversalOf } : {}),
    });
  }

  const journals: PersonalFinanceJournal[] = [];
  for (const rawItem of value.journals) {
    if (!rawItem || typeof rawItem !== 'object') return null;
    const item = rawItem as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.transactionId !== 'string' ||
        typeof item.description !== 'string' || !Number.isFinite(Number(item.postedAt)) ||
        !Array.isArray(item.lines) || item.lines.length < 2) return null;
    const lines: PersonalFinanceJournalLine[] = [];
    for (const rawLine of item.lines) {
      if (!rawLine || typeof rawLine !== 'object') return null;
      const line = rawLine as Record<string, unknown>;
      const debit = deserializeBN(line.debit, ZERO);
      const credit = deserializeBN(line.credit, ZERO);
      if (typeof line.accountCode !== 'string' || line.currency !== PERSONAL_FINANCE_CURRENCY ||
          !isValidBN(debit) || !isValidBN(credit)) return null;
      lines.push({
        accountCode: line.accountCode,
        currency: PERSONAL_FINANCE_CURRENCY,
        debit,
        credit,
      });
    }
    const journal: PersonalFinanceJournal = {
      id: item.id,
      transactionId: item.transactionId,
      postedAt: Math.max(0, Math.floor(Number(item.postedAt))),
      description: item.description.slice(0, 240),
      lines,
      ...(typeof item.reversalOf === 'string' ? { reversalOf: item.reversalOf } : {}),
    };
    if (!validateJournal(journal).ok) return null;
    journals.push(journal);
  }

  const sourceSchemaVersionRaw = rawMigration.sourceSchemaVersion;
  const appliedAtRaw = rawMigration.appliedAt;
  if (rawMigration.status === 'not_required' &&
      (sourceSchemaVersionRaw !== null && sourceSchemaVersionRaw !== undefined ||
       appliedAtRaw !== null && appliedAtRaw !== undefined ||
       rawMigration.transactionId !== null && rawMigration.transactionId !== undefined ||
       !eq(sourceAmount, ZERO))) return null;
  if (rawMigration.status === 'applied' &&
      (sourceSchemaVersionRaw === null || sourceSchemaVersionRaw === undefined ||
       !Number.isInteger(Number(sourceSchemaVersionRaw)) || Number(sourceSchemaVersionRaw) < 0 ||
       appliedAtRaw === null || appliedAtRaw === undefined ||
       !Number.isFinite(Number(appliedAtRaw)) || Number(appliedAtRaw) < 0)) return null;
  const migration: PersonalFinanceMigrationMarker = {
    status: rawMigration.status as PersonalFinanceMigrationMarker['status'],
    sourceSchemaVersion: rawMigration.sourceSchemaVersion === null || rawMigration.sourceSchemaVersion === undefined
      ? null
      : Math.max(0, Math.floor(Number(rawMigration.sourceSchemaVersion))),
    sourceAmount,
    transactionId: typeof rawMigration.transactionId === 'string' ? rawMigration.transactionId : null,
    appliedAt: rawMigration.appliedAt === null || rawMigration.appliedAt === undefined
      ? null
      : Math.max(0, Math.floor(Number(rawMigration.appliedAt))),
  };
  const authorizationHolds: PersonalAuthorizationHold[] = [];
  for (const rawHold of (Array.isArray(value.authorizationHolds) ? value.authorizationHolds : [])) {
    if (!rawHold || typeof rawHold !== 'object') return null;
    const item = rawHold as Record<string, unknown>;
    const amount = deserializeBN(item.amount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.sourceReference !== 'string' || typeof item.accountCode !== 'string' ||
        typeof item.status !== 'string' ||
        !['ACTIVE', 'CAPTURED', 'RELEASED', 'EXPIRED'].includes(item.status) ||
        !validAmount(amount) || !Number.isFinite(Number(item.reservedAt)) ||
        !Number.isFinite(Number(item.expiresAt))) return null;
    authorizationHolds.push({
      id: item.id,
      idempotencyKey: item.idempotencyKey,
      sourceReference: item.sourceReference,
      accountCode: item.accountCode,
      amount,
      reservedAt: Math.max(0, Math.floor(Number(item.reservedAt))),
      expiresAt: Math.max(0, Math.floor(Number(item.expiresAt))),
      status: item.status as PersonalAuthorizationHoldStatus,
      resolutionIdempotencyKey: typeof item.resolutionIdempotencyKey === 'string' ? item.resolutionIdempotencyKey : null,
      resolvedAt: item.resolvedAt === null || item.resolvedAt === undefined ? null : Math.max(0, Math.floor(Number(item.resolvedAt))),
      capturedTransactionId: typeof item.capturedTransactionId === 'string' ? item.capturedTransactionId : null,
    });
  }
  if (authorizationHolds.length > MAX_PERSONAL_AUTHORIZATION_HOLDS) return null;
  const state: PersonalFinanceState = {
    version: PERSONAL_FINANCE_SCHEMA_VERSION,
    currency: PERSONAL_FINANCE_CURRENCY,
    transactions,
    journals,
    authorizationHolds,
    postedBalance: calculatePersonalFundsBalance(journals),
    migration: { legacyPersonalSavingsV22: migration },
  };
  const marker = state.migration.legacyPersonalSavingsV22;
  if (marker.status === 'applied') {
    if (eq(marker.sourceAmount, ZERO)) {
      if (marker.transactionId !== null || state.transactions.some((item) => item.sourceType === 'legacy-opening-balance')) return null;
    } else {
      const opening = state.transactions.find((item) => item.transactionId === marker.transactionId);
      if (!opening || opening.sourceType !== 'legacy-opening-balance' ||
          opening.sourceReference !== 'career.personalSavings' ||
          opening.direction !== 'credit' || !eq(opening.amount, marker.sourceAmount)) return null;
    }
  }
  return reconcilePersonalFinance(state).ok ? state : null;
}
