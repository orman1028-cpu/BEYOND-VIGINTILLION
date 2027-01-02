import {
  add,
  cmp,
  deserializeBN,
  eq,
  fromNumber,
  gt,
  isValidBN,
  serializeBN,
  sub,
  ZERO,
  type BigNum,
  type SerializedBigNum,
} from '../bigNum';
import {
  getPersonalAccountBalance,
  getPersonalFundsBalance,
  PERSONAL_FUNDS_ACCOUNT,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  transferPersonalFunds,
  type PersonalFinanceState,
} from './core';

export const BANKING_SCHEMA_VERSION = 1 as const;
export const BANKING_MAX_ACCOUNTS = 8;
export const BANKING_REFERENCE_VERIFIED_AT = '2026-12';
export const BANKING_REFERENCE_SOURCE = 'https://beyond-vigintillion.local/bpe/monetary-authority';
export const BANKING_SIMULATION_NOTICE =
  'In-game fictional banking simulation only. All BV institutions, account numbers, cards, transfers, and fees exist strictly inside Beyond Vigintillion.';

export type BankInstitutionType = 'CONVENTIONAL' | 'ISLAMIC';
export type BankProductType = 'SAVINGS' | 'TRANSACTION';
export type BankAccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';

export interface BankInstitution {
  id: string;
  displayName: string;
  shortName: string;
  institutionType: BankInstitutionType;
  jurisdiction: 'ID';
  sourceUrl: string;
  verifiedAt: string;
  simulationOnly: true;
}

export interface BankAccountProduct {
  id: string;
  institutionId: string;
  displayName: string;
  productType: BankProductType;
  currency: 'USD';
  minimumOpeningBalanceUsd: number;
  openingFeeUsd: number;
  monthlyMaintenanceFeeUsd: number;
  internalTransferFeeUsd: number;
  maximumSingleTransferUsd: number;
  maximumDailyTransferUsd: number;
  simulationPolicyVersion: 1;
}

const institutionSeed: readonly Omit<BankInstitution, 'sourceUrl' | 'verifiedAt' | 'simulationOnly'>[] = [
  { id: 'bca', displayName: 'BV National Bank', shortName: 'BV National', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'bri', displayName: 'BV National Bank · Retail', shortName: 'BV National', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'mandiri', displayName: 'BV Merchant Bank', shortName: 'BV Merchant', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'bni', displayName: 'BV National Bank · Civic', shortName: 'BV National', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'btn', displayName: 'BV National Bank · Reserve', shortName: 'BV National', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'cimb-niaga', displayName: 'BV International Bank', shortName: 'BV International', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'danamon', displayName: 'BV Digital Bank', shortName: 'BV Digital', institutionType: 'CONVENTIONAL', jurisdiction: 'ID' },
  { id: 'bsi', displayName: 'BV National Bank · Ethical', shortName: 'BV Ethical', institutionType: 'ISLAMIC', jurisdiction: 'ID' },
];

export const BANK_INSTITUTIONS: readonly BankInstitution[] = institutionSeed.map((item) => ({
  ...item,
  sourceUrl: BANKING_REFERENCE_SOURCE,
  verifiedAt: BANKING_REFERENCE_VERIFIED_AT,
  simulationOnly: true as const,
}));

const productSeed: readonly { suffix: string; name: string; type: BankProductType }[] = [
  { suffix: 'basic-savings', name: 'Yield Savings Account', type: 'SAVINGS' },
  { suffix: 'transaction', name: 'Everyday Transaction Account', type: 'TRANSACTION' },
];

export const BANK_ACCOUNT_PRODUCTS: readonly BankAccountProduct[] = BANK_INSTITUTIONS.flatMap((institution) =>
  productSeed.map((product) => ({
    id: institution.id + '.' + product.suffix,
    institutionId: institution.id,
    displayName: product.name,
    productType: product.type,
    currency: 'USD' as const,
    minimumOpeningBalanceUsd: 0,
    openingFeeUsd: 0,
    monthlyMaintenanceFeeUsd: 0,
    internalTransferFeeUsd: 0,
    maximumSingleTransferUsd: 10_000,
    maximumDailyTransferUsd: 25_000,
    simulationPolicyVersion: 1 as const,
  }))
);

export interface BankAccount {
  id: string;
  sequence: number;
  ownerId: 'PLAYER';
  institutionId: string;
  institutionNameSnapshot: string;
  productId: string;
  productNameSnapshot: string;
  productType: BankProductType;
  ledgerAccountCode: string;
  /** Explicitly fictional game identifier; not a real-world bank account number. */
  virtualAccountNumber: string;
  currency: 'USD';
  status: BankAccountStatus;
  openingRequestKey: string;
  openedAt: number;
  closedAt: number | null;
}

export interface BankingLegacyMigrationMarker {
  status: 'pending' | 'applied';
  targetAccountId: string | null;
  transactionId: string | null;
  sourceAmount: BigNum;
  appliedAt: number | null;
}

export interface BankingState {
  version: typeof BANKING_SCHEMA_VERSION;
  customerId: 'player';
  accounts: BankAccount[];
  primaryReceivingAccountId: string | null;
  nextAccountSequence: number;
  legacyFundsMigration: BankingLegacyMigrationMarker;
}

export interface SerializedBankingState extends Omit<BankingState, 'legacyFundsMigration'> {
  legacyFundsMigration: Omit<BankingLegacyMigrationMarker, 'sourceAmount'> & {
    sourceAmount: SerializedBigNum;
  };
}

export interface BankingCommandResult {
  ok: boolean;
  duplicate: boolean;
  banking: BankingState;
  personalFinance: PersonalFinanceState;
  account?: BankAccount;
  message: string;
}

export interface BankAccountStatementLine {
  transactionId: string;
  postedAt: number;
  description: string;
  sourceType: string;
  direction: 'credit' | 'debit';
  amount: BigNum;
  balanceAfter: BigNum;
  counterAccountCode: string | null;
}

export interface BankAccountStatement {
  accountId: string;
  currency: 'USD';
  openingBalance: BigNum;
  closingBalance: BigNum;
  lines: BankAccountStatementLine[];
}

const institutionById = new Map(BANK_INSTITUTIONS.map((item) => [item.id, item]));
const productById = new Map(BANK_ACCOUNT_PRODUCTS.map((item) => [item.id, item]));

export function createInitialBankingState(): BankingState {
  return {
    version: BANKING_SCHEMA_VERSION,
    customerId: 'player',
    accounts: [],
    primaryReceivingAccountId: null,
    nextAccountSequence: 1,
    legacyFundsMigration: {
      status: 'pending',
      targetAccountId: null,
      transactionId: null,
      sourceAmount: ZERO,
      appliedAt: null,
    },
  };
}

export function serializeBankingState(state: BankingState): SerializedBankingState {
  return {
    ...state,
    accounts: state.accounts.map((account) => ({ ...account })),
    legacyFundsMigration: {
      ...state.legacyFundsMigration,
      sourceAmount: serializeBN(state.legacyFundsMigration.sourceAmount),
    },
  };
}

export function deserializeBankingState(raw: unknown): BankingState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== BANKING_SCHEMA_VERSION || value.customerId !== 'player' ||
      !Array.isArray(value.accounts) || value.accounts.length > BANKING_MAX_ACCOUNTS) return null;

  const rawMarker = value.legacyFundsMigration && typeof value.legacyFundsMigration === 'object'
    ? value.legacyFundsMigration as Record<string, unknown>
    : null;
  if (!rawMarker || (rawMarker.status !== 'pending' && rawMarker.status !== 'applied')) return null;
  const sourceAmount = deserializeBN(rawMarker.sourceAmount, ZERO);
  if (!isValidBN(sourceAmount) || cmp(sourceAmount, ZERO) < 0) return null;

  const ids = new Set<string>();
  const ledgerCodes = new Set<string>();
  const requestKeys = new Set<string>();
  const accounts: BankAccount[] = [];
  for (const rawAccount of value.accounts) {
    if (!rawAccount || typeof rawAccount !== 'object') return null;
    const item = rawAccount as Record<string, unknown>;
    const institution = typeof item.institutionId === 'string' ? institutionById.get(item.institutionId) : undefined;
    const product = typeof item.productId === 'string' ? productById.get(item.productId) : undefined;
    const sequence = Number(item.sequence);
    if (typeof item.id !== 'string' || item.id !== 'bankacct-' + String(sequence).padStart(6, '0') || ids.has(item.id) ||
        !Number.isInteger(sequence) || sequence < 1 ||
        item.ownerId !== 'PLAYER' || !institution || !product ||
        product.institutionId !== institution.id || item.currency !== 'USD' ||
        item.ledgerAccountCode !== 'PLAYER.DEPOSIT.' + String(sequence).padStart(6, '0') ||
        ledgerCodes.has(String(item.ledgerAccountCode)) ||
        item.virtualAccountNumber !== 'BV-' + String(sequence).padStart(6, '0') ||
        typeof item.openingRequestKey !== 'string' || !item.openingRequestKey ||
        item.openingRequestKey.length > 120 || requestKeys.has(item.openingRequestKey) ||
        typeof item.openedAt !== 'number' || !Number.isFinite(item.openedAt) || item.openedAt < 0 ||
        !(item.status === 'ACTIVE' || item.status === 'FROZEN' || item.status === 'CLOSED') ||
        !(item.closedAt === null || (typeof item.closedAt === 'number' &&
          Number.isFinite(item.closedAt) && item.closedAt >= item.openedAt))) return null;

    const account: BankAccount = {
      id: item.id,
      sequence,
      ownerId: 'PLAYER',
      institutionId: institution.id,
      institutionNameSnapshot: typeof item.institutionNameSnapshot === 'string'
        ? item.institutionNameSnapshot.slice(0, 100) : institution.displayName,
      productId: product.id,
      productNameSnapshot: typeof item.productNameSnapshot === 'string'
        ? item.productNameSnapshot.slice(0, 100) : product.displayName,
      productType: product.productType,
      ledgerAccountCode: String(item.ledgerAccountCode),
      virtualAccountNumber: String(item.virtualAccountNumber),
      currency: 'USD',
      status: item.status as BankAccountStatus,
      openingRequestKey: item.openingRequestKey.slice(0, 120),
      openedAt: Math.floor(item.openedAt),
      closedAt: item.closedAt === null ? null : Math.floor(Number(item.closedAt)),
    };
    ids.add(account.id);
    ledgerCodes.add(account.ledgerAccountCode);
    requestKeys.add(account.openingRequestKey);
    accounts.push(account);
  }

  const primaryId = value.primaryReceivingAccountId === null
    ? null
    : typeof value.primaryReceivingAccountId === 'string' ? value.primaryReceivingAccountId : undefined;
  if (primaryId === undefined) return null;
  const nextSequence = Number(value.nextAccountSequence);
  if (!Number.isInteger(nextSequence) || nextSequence < 1 ||
      nextSequence <= accounts.reduce((max, account) => Math.max(max, account.sequence), 0)) return null;

  const appliedAtRaw = rawMarker.appliedAt;
  const appliedAt = appliedAtRaw === null || appliedAtRaw === undefined
    ? null
    : Number.isFinite(Number(appliedAtRaw)) && Number(appliedAtRaw) >= 0
      ? Math.floor(Number(appliedAtRaw)) : -1;
  if (appliedAt === -1) return null;
  const marker: BankingLegacyMigrationMarker = {
    status: rawMarker.status,
    targetAccountId: typeof rawMarker.targetAccountId === 'string' ? rawMarker.targetAccountId : null,
    transactionId: typeof rawMarker.transactionId === 'string' ? rawMarker.transactionId : null,
    sourceAmount,
    appliedAt,
  };

  if (accounts.length === 0) {
    if (primaryId !== null || marker.status !== 'pending' || marker.targetAccountId !== null ||
        marker.transactionId !== null || !eq(marker.sourceAmount, ZERO) || marker.appliedAt !== null) return null;
  } else if (marker.status !== 'applied' || marker.appliedAt === null ||
      !accounts.some((account) => account.id === marker.targetAccountId)) return null;

  return {
    version: BANKING_SCHEMA_VERSION,
    customerId: 'player',
    accounts,
    primaryReceivingAccountId: primaryId,
    nextAccountSequence: nextSequence,
    legacyFundsMigration: marker,
  };
}

/**
 * Resolve only a real, active player-owned deposit account.
 * The legacy aggregate is deliberately NOT a transaction destination: it exists
 * only as a migration source until the player opens their first bank account.
 */
export function resolvePrimaryReceivingAccountCode(banking?: BankingState | null): string | null {
  if (!banking || banking.accounts.length === 0 || !banking.primaryReceivingAccountId) return null;
  const account = banking.accounts.find((item) => item.id === banking.primaryReceivingAccountId);
  return account?.ownerId === 'PLAYER' && account.status === 'ACTIVE'
    ? account.ledgerAccountCode
    : null;
}

export function getBankAccountBalance(personalFinance: PersonalFinanceState, account: BankAccount): BigNum {
  return getPersonalAccountBalance(personalFinance, account.ledgerAccountCode);
}

export function reconcileBanking(
  banking: BankingState,
  personalFinance: PersonalFinanceState
): { ok: boolean; errors: string[]; totalBankDeposits: BigNum } {
  const errors: string[] = [];
  const ids = new Set<string>();
  const ledgerCodes = new Set<string>();
  const requestKeys = new Set<string>();
  let maxSequence = 0;

  if (banking.version !== BANKING_SCHEMA_VERSION || banking.customerId !== 'player' ||
      banking.accounts.length > BANKING_MAX_ACCOUNTS) errors.push('invalid-banking-state');

  for (const account of banking.accounts) {
    const institution = institutionById.get(account.institutionId);
    const product = productById.get(account.productId);
    if (!institution || !product || product.institutionId !== account.institutionId ||
        account.ownerId !== 'PLAYER' || account.currency !== 'USD' ||
        account.ledgerAccountCode !== 'PLAYER.DEPOSIT.' + String(account.sequence).padStart(6, '0') ||
        account.virtualAccountNumber !== 'BV-' + String(account.sequence).padStart(6, '0') ||
        !Number.isInteger(account.sequence) || account.sequence < 1 ||
        ids.has(account.id) || ledgerCodes.has(account.ledgerAccountCode) ||
        requestKeys.has(account.openingRequestKey)) errors.push('invalid-account:' + account.id);
    ids.add(account.id);
    ledgerCodes.add(account.ledgerAccountCode);
    requestKeys.add(account.openingRequestKey);
    maxSequence = Math.max(maxSequence, account.sequence);
    const balance = getBankAccountBalance(personalFinance, account);
    if (!isValidBN(balance) || cmp(balance, ZERO) < 0) errors.push('negative-account-balance:' + account.id);
    if (account.status === 'CLOSED' && !eq(balance, ZERO)) errors.push('closed-account-has-funds:' + account.id);
    if (account.status === 'CLOSED' && account.closedAt === null) errors.push('closed-account-missing-time:' + account.id);
    if (account.status !== 'CLOSED' && account.closedAt !== null) errors.push('open-account-has-close-time:' + account.id);
  }

  if (banking.nextAccountSequence <= maxSequence) errors.push('invalid-next-account-sequence');
  const primary = banking.accounts.find((item) => item.id === banking.primaryReceivingAccountId);
  const activeCount = banking.accounts.filter((item) => item.status === 'ACTIVE').length;
  const marker = banking.legacyFundsMigration;

  const walletLedgerCodes = new Set<string>();
  for (const journal of personalFinance.journals) {
    for (const line of journal.lines) {
      if (line.accountCode.startsWith('PLAYER.WALLET.')) walletLedgerCodes.add(line.accountCode);
    }
  }
  const totalWalletAssets = [...walletLedgerCodes].reduce(
    (total, code) => add(total, getPersonalAccountBalance(personalFinance, code)),
    ZERO
  );

  if (banking.accounts.length === 0) {
    if (banking.primaryReceivingAccountId !== null || marker.status !== 'pending' ||
        marker.targetAccountId !== null || marker.transactionId !== null ||
        !eq(marker.sourceAmount, ZERO) || marker.appliedAt !== null) errors.push('invalid-pending-legacy-migration');
    if (!eq(add(
      add(
        getPersonalAccountBalance(personalFinance, PERSONAL_FUNDS_ACCOUNT),
        getPersonalAccountBalance(personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT)
      ),
      totalWalletAssets
    ), getPersonalFundsBalance(personalFinance))) {
      errors.push('orphan-bank-subledger-without-account-record');
    }
  } else {
    if (!primary || primary.status !== 'ACTIVE' || activeCount < 1) errors.push('invalid-primary-receiving-account');
    const target = banking.accounts.find((item) => item.id === marker.targetAccountId);
    if (marker.status !== 'applied' || !target || marker.appliedAt === null) {
      errors.push('missing-legacy-migration-marker');
    } else {
      const aggregateBalance = getPersonalAccountBalance(personalFinance, PERSONAL_FUNDS_ACCOUNT);
      if (!eq(aggregateBalance, ZERO)) errors.push('legacy-aggregate-account-not-empty');
      if (marker.transactionId) {
        const migration = personalFinance.transactions.find((item) => item.transactionId === marker.transactionId);
        if (!migration || migration.idempotencyKey !== 'bank-account-migration:' + target.id ||
            migration.sourceType !== 'bank-account-migration' ||
            migration.direction !== 'transfer' ||
            migration.accountCode !== PERSONAL_FUNDS_ACCOUNT ||
            migration.destinationAccountCode !== target.ledgerAccountCode ||
            !eq(migration.amount, marker.sourceAmount)) errors.push('legacy-migration-transaction-mismatch');
      } else if (!eq(marker.sourceAmount, ZERO)) {
        errors.push('missing-legacy-migration-transaction');
      }
      if (!eq(marker.sourceAmount, ZERO) && !marker.transactionId) errors.push('legacy-migration-reference-missing');
    }
  }

  const totalBankDeposits = banking.accounts.reduce(
    (total, account) => add(total, getBankAccountBalance(personalFinance, account)),
    ZERO
  );
  const playerCashOnHand = getPersonalAccountBalance(personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT);
  const knownBankAndCashAssets = add(add(totalBankDeposits, playerCashOnHand), totalWalletAssets);
  if (banking.accounts.length > 0 &&
      !eq(knownBankAndCashAssets, getPersonalFundsBalance(personalFinance))) {
    errors.push('bank-deposits-cash-and-wallet-subledgers-do-not-reconcile-to-personal-wealth');
  }
  return { ok: errors.length === 0, errors, totalBankDeposits };
}

export function openBankAccount(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  input: {
    idempotencyKey: string;
    institutionId: string;
    productId: string;
    postedAt: number;
    consentAccepted: boolean;
  }
): BankingCommandResult {
  const fail = (message: string): BankingCommandResult => ({
    ok: false, duplicate: false, banking, personalFinance, message,
  });
  const key = input.idempotencyKey.trim();
  const institution = institutionById.get(input.institutionId);
  const product = productById.get(input.productId);
  if (!key || key.length > 120 || !Number.isFinite(input.postedAt) || input.postedAt < 0 ||
      !input.consentAccepted || !institution || !product ||
      product.institutionId !== input.institutionId) {
    return fail('Invalid account-opening data, simulation consent, or product.');
  }

  const replay = banking.accounts.find((item) => item.openingRequestKey === key);
  if (replay) {
    const same = replay.institutionId === institution.id &&
      replay.productId === product.id && replay.openedAt === Math.floor(input.postedAt);
    return same
      ? { ok: true, duplicate: true, banking, personalFinance, account: replay, message: 'The account-opening request has already been applied.' }
      : fail('The account-opening idempotency key was already used with different data.');
  }
  if (!reconcileBanking(banking, personalFinance).ok) return fail('Banking state failed reconciliation.');
  if (banking.accounts.length >= BANKING_MAX_ACCOUNTS) return fail('The player account limit has been reached.');
  if (banking.accounts.filter((item) => item.institutionId === institution.id && item.status !== 'CLOSED').length >= 4) {
    return fail('The active-account limit for this institution has been reached.');
  }

  const sequence = banking.nextAccountSequence;
  const suffix = String(sequence).padStart(6, '0');
  const accountId = 'bankacct-' + suffix;
  const ledgerAccountCode = 'PLAYER.DEPOSIT.' + suffix;
  let nextFinance = personalFinance;
  let migration = banking.legacyFundsMigration;

  if (banking.accounts.length === 0) {
    const legacyAmount = getPersonalAccountBalance(personalFinance, PERSONAL_FUNDS_ACCOUNT);
    let transactionId: string | null = null;
    if (gt(legacyAmount, ZERO)) {
      const posting = transferPersonalFunds(personalFinance, {
        idempotencyKey: 'bank-account-migration:' + accountId,
        sourceType: 'bank-account-migration',
        sourceReference: 'legacy-personal-funds-v23',
        fromAccountCode: PERSONAL_FUNDS_ACCOUNT,
        toAccountCode: ledgerAccountCode,
        amount: legacyAmount,
        postedAt: input.postedAt,
        description: 'Migrate the Financial Core balance to the simulated bank account',
      });
      if (!posting.ok || !posting.transaction) return fail(posting.message || 'Balance migration to the account failed.');
      nextFinance = posting.state;
      transactionId = posting.transaction.transactionId;
    }
    migration = {
      status: 'applied',
      targetAccountId: accountId,
      transactionId,
      sourceAmount: legacyAmount,
      appliedAt: Math.floor(input.postedAt),
    };
  }

  const account: BankAccount = {
    id: accountId,
    sequence,
    ownerId: 'PLAYER',
    institutionId: institution.id,
    institutionNameSnapshot: institution.displayName,
    productId: product.id,
    productNameSnapshot: product.displayName,
    productType: product.productType,
    ledgerAccountCode,
    virtualAccountNumber: 'BV-' + suffix,
    currency: 'USD',
    status: 'ACTIVE',
    openingRequestKey: key,
    openedAt: Math.floor(input.postedAt),
    closedAt: null,
  };
  const nextBanking: BankingState = {
    ...banking,
    accounts: [...banking.accounts, account],
    primaryReceivingAccountId: banking.primaryReceivingAccountId ?? account.id,
    nextAccountSequence: sequence + 1,
    legacyFundsMigration: migration,
  };
  const check = reconcileBanking(nextBanking, nextFinance);
  if (!check.ok) return fail('Account opening was canceled because reconciliation failed: ' + check.errors.join(', '));
  return {
    ok: true, duplicate: false, banking: nextBanking, personalFinance: nextFinance, account,
    message: 'Simulated account opened successfully without creating a new balance.',
  };
}

export function setPrimaryReceivingAccount(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  accountId: string
): BankingCommandResult {
  const account = banking.accounts.find((item) => item.id === accountId);
  if (!account || account.status !== 'ACTIVE') {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'The primary account must be active.' };
  }
  if (banking.primaryReceivingAccountId === account.id) {
    return { ok: true, duplicate: true, banking, personalFinance, account, message: 'This account is already the primary receiving account.' };
  }
  const next = { ...banking, primaryReceivingAccountId: account.id };
  if (!reconcileBanking(next, personalFinance).ok) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'The primary-account change failed reconciliation.' };
  }
  return { ok: true, duplicate: false, banking: next, personalFinance, account, message: 'Primary receiving account updated.' };
}

export function setBankAccountStatus(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  accountId: string,
  status: 'ACTIVE' | 'FROZEN'
): BankingCommandResult {
  const account = banking.accounts.find((item) => item.id === accountId);
  if (!account || account.status === 'CLOSED') {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'Account not found or already closed.' };
  }
  if (status === 'FROZEN' && banking.primaryReceivingAccountId === account.id) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'Select a replacement primary receiving account before freezing this account.' };
  }
  if (account.status === status) {
    return { ok: true, duplicate: true, banking, personalFinance, account, message: 'Account status is already up to date.' };
  }
  const changed = { ...account, status };
  const next = { ...banking, accounts: banking.accounts.map((item) => item.id === account.id ? changed : item) };
  if (!reconcileBanking(next, personalFinance).ok) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'The account-status change failed reconciliation.' };
  }
  return { ok: true, duplicate: false, banking: next, personalFinance, account: changed, message: 'Account status updated.' };
}

export function closeBankAccount(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  accountId: string,
  closedAt: number
): BankingCommandResult {
  const account = banking.accounts.find((item) => item.id === accountId);
  if (!account || account.status === 'CLOSED' || !Number.isFinite(closedAt) || closedAt < account.openedAt) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'Invalid account-closure data.' };
  }
  if (banking.primaryReceivingAccountId === account.id) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'Change the primary receiving account before closing this account.' };
  }
  if (!eq(getBankAccountBalance(personalFinance, account), ZERO)) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'The account balance must be zero before it can be closed.' };
  }
  if (!banking.accounts.some((item) => item.id !== account.id && item.status === 'ACTIVE')) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'The player must have at least one active account.' };
  }
  const closed: BankAccount = { ...account, status: 'CLOSED', closedAt: Math.floor(closedAt) };
  const next = { ...banking, accounts: banking.accounts.map((item) => item.id === account.id ? closed : item) };
  if (!reconcileBanking(next, personalFinance).ok) {
    return { ok: false, duplicate: false, banking, personalFinance, message: 'Account closure failed reconciliation.' };
  }
  return { ok: true, duplicate: false, banking: next, personalFinance, account: closed, message: 'Account closed; its history has been retained.' };
}

export function transferBankAccountFunds(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  input: {
    idempotencyKey: string;
    fromAccountId: string;
    toAccountId: string;
    amount: BigNum;
    postedAt: number;
    description?: string;
  }
): BankingCommandResult {
  const fail = (message: string): BankingCommandResult => ({
    ok: false, duplicate: false, banking, personalFinance, message,
  });
  const from = banking.accounts.find((item) => item.id === input.fromAccountId);
  const to = banking.accounts.find((item) => item.id === input.toAccountId);
  if (!from || !to || from.id === to.id || from.status !== 'ACTIVE' || to.status !== 'ACTIVE') {
    return fail('Source and destination accounts must be different and active.');
  }
  if (from.institutionId !== to.institutionId) return fail('Interbank transfers are not available in Phase 2.');
  if (!isValidBN(input.amount) || !gt(input.amount, ZERO) ||
      !Number.isFinite(input.postedAt) || input.postedAt < 0) return fail('Invalid transfer amount or timestamp.');
  const product = productById.get(from.productId);
  if (!product || product.internalTransferFeeUsd !== 0) return fail('This product does not support the configured transfer-fee structure.');
  if (cmp(input.amount, fromNumber(product.maximumSingleTransferUsd)) > 0) {
    return fail('The transfer amount exceeds the product limit per transaction.');
  }

  const day = Math.floor(input.postedAt / 86_400_000);
  const usedToday = personalFinance.transactions.reduce((total, transaction) => {
    if (transaction.direction === 'transfer' && transaction.accountCode === from.ledgerAccountCode &&
        transaction.sourceType === 'bank-transfer' &&
        Math.floor(transaction.postedAt / 86_400_000) === day) return add(total, transaction.amount);
    return total;
  }, ZERO);
  if (cmp(add(usedToday, input.amount), fromNumber(product.maximumDailyTransferUsd)) > 0) {
    return fail('The transfer amount exceeds the product daily transfer limit.');
  }

  const posting = transferPersonalFunds(personalFinance, {
    idempotencyKey: input.idempotencyKey,
    sourceType: 'bank-transfer',
    sourceReference: from.id + '->' + to.id,
    fromAccountCode: from.ledgerAccountCode,
    toAccountCode: to.ledgerAccountCode,
    amount: input.amount,
    postedAt: input.postedAt,
    description: input.description?.trim().slice(0, 240) || 'Internal account transfer',
  });
  if (!posting.ok) return fail(posting.message);
  if (!reconcileBanking(banking, posting.state).ok) return fail('Transfer was canceled because account reconciliation failed.');
  return {
    ok: true, duplicate: posting.duplicate, banking, personalFinance: posting.state,
    message: posting.message,
  };
}

export function getBankAccountStatement(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  accountId: string,
  options: { fromTimestamp?: number; toTimestamp?: number; limit?: number } = {}
): BankAccountStatement | null {
  const account = banking.accounts.find((item) => item.id === accountId);
  if (!account) return null;

  const transactions = [...personalFinance.transactions].sort((a, b) =>
    a.postedAt - b.postedAt || a.transactionId.localeCompare(b.transactionId)
  );
  const journalById = new Map(personalFinance.journals.map((journal) => [journal.id, journal]));
  const allLines: BankAccountStatementLine[] = [];
  let runningBalance = ZERO;
  for (const transaction of transactions) {
    const journal = journalById.get(transaction.journalId);
    const accountLine = journal?.lines.find((line) => line.accountCode === account.ledgerAccountCode);
    if (!accountLine) continue;
    const net = sub(accountLine.debit, accountLine.credit);
    if (eq(net, ZERO)) continue;
    const direction = cmp(net, ZERO) > 0 ? 'credit' : 'debit';
    const amount = direction === 'credit' ? net : sub(accountLine.credit, accountLine.debit);
    runningBalance = add(runningBalance, net);
    allLines.push({
      transactionId: transaction.transactionId,
      postedAt: transaction.postedAt,
      description: transaction.description,
      sourceType: transaction.sourceType,
      direction,
      amount,
      balanceAfter: runningBalance,
      counterAccountCode: journal?.lines.find((line) => line.accountCode !== account.ledgerAccountCode)?.accountCode ?? null,
    });
  }

  const from = options.fromTimestamp ?? 0;
  const to = options.toTimestamp ?? Number.POSITIVE_INFINITY;
  const filtered = allLines.filter((line) => line.postedAt >= from && line.postedAt <= to);
  const limit = Number.isInteger(options.limit) && (options.limit ?? 0) > 0
    ? Math.min(500, options.limit!)
    : 500;
  const lines = filtered.slice(-limit);
  const openingBalance = lines.length > 0
    ? (lines[0].direction === 'credit'
      ? sub(lines[0].balanceAfter, lines[0].amount)
      : add(lines[0].balanceAfter, lines[0].amount))
    : allLines.filter((line) => line.postedAt < from).reduce(
      (balance, line) => add(balance, line.direction === 'credit' ? line.amount : sub(ZERO, line.amount)),
      ZERO
    );
  return {
    accountId,
    currency: 'USD',
    openingBalance,
    closingBalance: lines.length > 0 ? lines[lines.length - 1].balanceAfter : openingBalance,
    lines,
  };
}

/** Sum of the ledger-derived balances for every account in this simulated customer's file. */
export function getTotalBankDepositBalance(
  personalFinance: PersonalFinanceState,
  banking: BankingState
): BigNum {
  return banking.accounts.reduce((total, account) =>
    add(total, getBankAccountBalance(personalFinance, account)), ZERO);
}
