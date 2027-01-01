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
  toNumberClamped,
  ZERO,
  type BigNum,
  type SerializedBigNum,
} from '../bigNum';
import {
  getPersonalAccountAvailableBalance,
  getPersonalAccountBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  reservePersonalAuthorizationHold,
  releasePersonalAuthorizationHold,
  capturePersonalAuthorizationHold,
  capturePersonalAuthorizationTransferHold,
  postPersonalDebit,
  type PersonalFinanceState,
} from './core';
import {
  BANK_INSTITUTIONS,
  getBankAccountBalance,
  reconcileBanking,
  type BankAccount,
  type BankingState,
} from './banking';
import type { FacilityLifecycleStage, WorldInfrastructureContext } from '../causal/types';

export const DIGITAL_BANKING_SCHEMA_VERSION = 2 as const;
export const DIGITAL_BANKING_MAX_CARDS = 24;
export const DIGITAL_BANKING_MAX_AUTHORIZATIONS = 10_000;
export const DIGITAL_BANKING_MAX_ATM_TRANSACTIONS = 10_000;
export const DIGITAL_BANKING_MAX_RESTOCK_EVENTS = 10_000;
export const ATM_DENOMINATIONS_CENTS = [10_000, 5_000, 2_000, 1_000, 500, 100] as const;
export type CardScheme = 'BV_SIM' | 'GPN_SIM';
export type DebitCardType = 'VIRTUAL' | 'PHYSICAL_SIM';
export type DebitCardStatus = 'ACTIVE' | 'FROZEN' | 'EXPIRED' | 'CLOSED';
export type CardAuthorizationStatus = 'AUTHORIZED' | 'CAPTURED' | 'REVERSED' | 'EXPIRED' | 'DECLINED';
export type AtmTerminalStatus = 'OPERATIONAL' | 'OUT_OF_SERVICE';
export type AtmNetworkId = 'OWN_BANK_SIM' | 'ATM_BERSAMA_SIM' | 'PRIMA_SIM';
export type AtmTransactionKind = 'WITHDRAWAL' | 'DEPOSIT';
export type AtmTransactionStatus = 'COMPLETED' | 'DECLINED';

export interface DebitCard {
  id: string;
  sequence: number;
  token: string;
  requestKey: string;
  ownerId: 'PLAYER';
  accountId: string;
  ledgerAccountCode: string;
  issuerId: string;
  scheme: CardScheme;
  type: DebitCardType;
  status: DebitCardStatus;
  issuedAt: number;
  expiresAt: number;
  pinVerifierHash: string | null;
  pinFailures: number;
  pinLockedUntil: number | null;
  maxSinglePurchaseUsd: number;
  dailyPurchaseLimitUsd: number;
}

export interface CardAuthorization {
  id: string;
  sequence: number;
  idempotencyKey: string;
  cardId: string;
  accountId: string;
  merchantId: string;
  amount: BigNum;
  authorizedAt: number;
  expiresAt: number;
  status: CardAuthorizationStatus;
  holdId: string | null;
  declineReason: string | null;
  captureIdempotencyKey: string | null;
  capturedTransactionId: string | null;
  capturedAmount: BigNum | null;
  capturedAt: number | null;
}

export interface SerializedCardAuthorization extends Omit<CardAuthorization, 'amount' | 'capturedAmount'> {
  amount: SerializedBigNum;
  capturedAmount: SerializedBigNum | null;
}

export interface AtmTerminal {
  id: string;
  displayName: string;
  locationLabel: string;
  operatorId: string;
  networkId: AtmNetworkId;
  acquirerInstitutionId: string | null;
  sharedNetworkFeeUsd: number;
  status: AtmTerminalStatus;
  decommissioned?: boolean;
  lifecycleStage?: FacilityLifecycleStage;
  supportedSchemes: CardScheme[];
  depositEnabled: boolean;
  withdrawalEnabled: boolean;
  withdrawalFeeUsd: number;
  maxSingleWithdrawalUsd: number;
  maxSingleDepositUsd: number;
  maxDailyWithdrawalUsd: number;
  maxDailyDepositUsd: number;
  openingCashInventory: Record<string, number>;
  cashInventory: Record<string, number>;
}

export interface AtmTransaction {
  id: string;
  idempotencyKey: string;
  terminalId: string;
  kind: AtmTransactionKind;
  status: AtmTransactionStatus;
  cardId: string;
  accountId: string | null;
  amountUsd: number;
  feeUsd: number;
  cashBreakdown: Record<string, number>;
  authorizationHoldId: string | null;
  performedAt: number;
  personalTransactionId: string | null;
  feeTransactionId: string | null;
  declineReason: string | null;
}

export interface AtmRestockEvent {
  id: string;
  idempotencyKey: string;
  terminalId: string;
  cashBreakdown: Record<string, number>;
  performedAt: number;
  source: 'NETWORK_VAULT';
}

export interface DigitalBankingState {
  version: typeof DIGITAL_BANKING_SCHEMA_VERSION;
  cards: DebitCard[];
  authorizations: CardAuthorization[];
  terminals: AtmTerminal[];
  atmTransactions: AtmTransaction[];
  restockEvents: AtmRestockEvent[];
  /** Player-owned physical notes; total value must equal PLAYER.CASH_ON_HAND. */
  playerCashInventory: Record<string, number>;
  nextCardSequence: number;
  nextAuthorizationSequence: number;
}

export interface SerializedDigitalBankingState extends Omit<DigitalBankingState, 'authorizations'> {
  authorizations: SerializedCardAuthorization[];
}

export interface DigitalBankingCommandResult {
  ok: boolean;
  duplicate: boolean;
  state: DigitalBankingState;
  personalFinance: PersonalFinanceState;
  card?: DebitCard;
  authorization?: CardAuthorization;
  atmTransaction?: AtmTransaction;
  message: string;
  reasonCode?: string;
}

const DENOMINATION_KEYS = ATM_DENOMINATIONS_CENTS.map(String);

function openingAtmInventory(): Record<string, number> {
  return { '10000': 20, '5000': 20, '2000': 30, '1000': 30, '500': 30, '100': 50 };
}

function emptyCashInventory(): Record<string, number> {
  return Object.fromEntries(DENOMINATION_KEYS.map((key) => [key, 0]));
}

function copyInventory(inventory: Record<string, number>): Record<string, number> {
  return Object.fromEntries(DENOMINATION_KEYS.map((key) => [key, Math.max(0, Math.floor(inventory[key] ?? 0))]));
}

function createSharedNetworkAtmTerminals(): AtmTerminal[] {
  const inventoryA = openingAtmInventory();
  const inventoryB = openingAtmInventory();
  return [
    {
      id: 'atm-bersama-sim-central-001',
      displayName: 'BV Link ATM · Central',
      locationLabel: 'Central District · Simulation World',
      operatorId: 'atm-bersama-sim',
      networkId: 'ATM_BERSAMA_SIM',
      acquirerInstitutionId: 'mandiri',
      sharedNetworkFeeUsd: 0.50,
      status: 'OPERATIONAL',
      supportedSchemes: ['GPN_SIM'],
      depositEnabled: true,
      withdrawalEnabled: true,
      withdrawalFeeUsd: 0,
      maxSingleWithdrawalUsd: 1_000,
      maxSingleDepositUsd: 1_000,
      maxDailyWithdrawalUsd: 5_000,
      maxDailyDepositUsd: 5_000,
      openingCashInventory: copyInventory(inventoryA),
      cashInventory: copyInventory(inventoryA),
    },
    {
      id: 'atm-prima-sim-harbour-001',
      displayName: 'BV Link ATM · Harbour',
      locationLabel: 'Harbour District · Simulation World',
      operatorId: 'prima-sim',
      networkId: 'PRIMA_SIM',
      acquirerInstitutionId: 'bri',
      sharedNetworkFeeUsd: 0.75,
      status: 'OPERATIONAL',
      supportedSchemes: ['GPN_SIM'],
      depositEnabled: true,
      withdrawalEnabled: true,
      withdrawalFeeUsd: 0,
      maxSingleWithdrawalUsd: 1_000,
      maxSingleDepositUsd: 1_000,
      maxDailyWithdrawalUsd: 5_000,
      maxDailyDepositUsd: 5_000,
      openingCashInventory: copyInventory(inventoryB),
      cashInventory: copyInventory(inventoryB),
    },
  ];
}

export function getAtmWithdrawalFeeUsd(terminal: AtmTerminal, account: BankAccount): number {
  const sharedNetworkFee = terminal.networkId !== 'OWN_BANK_SIM' &&
    terminal.acquirerInstitutionId !== account.institutionId
    ? terminal.sharedNetworkFeeUsd
    : 0;
  return terminal.withdrawalFeeUsd + sharedNetworkFee;
}

export function createInitialDigitalBankingState(): DigitalBankingState {
  const inventoryA = openingAtmInventory();
  const inventoryB = openingAtmInventory();
  return {
    version: DIGITAL_BANKING_SCHEMA_VERSION,
    cards: [],
    authorizations: [],
    terminals: [
      {
        id: 'atm-bv-central-001',
        displayName: 'BV Central Hub',
        locationLabel: 'Central District · Simulation World',
        operatorId: 'bv-shared-network',
        networkId: 'OWN_BANK_SIM',
        acquirerInstitutionId: null,
        sharedNetworkFeeUsd: 0,
        status: 'OPERATIONAL',
        supportedSchemes: ['BV_SIM', 'GPN_SIM'],
        depositEnabled: true,
        withdrawalEnabled: true,
        withdrawalFeeUsd: 0,
        maxSingleWithdrawalUsd: 1_000,
        maxSingleDepositUsd: 1_000,
        maxDailyWithdrawalUsd: 5_000,
        maxDailyDepositUsd: 5_000,
        openingCashInventory: copyInventory(inventoryA),
        cashInventory: copyInventory(inventoryA),
      },
      {
        id: 'atm-bv-harbour-002',
        displayName: 'BV Harbour Exchange',
        locationLabel: 'Harbour District · Simulation World',
        operatorId: 'bv-shared-network',
        networkId: 'OWN_BANK_SIM',
        acquirerInstitutionId: null,
        sharedNetworkFeeUsd: 0,
        status: 'OPERATIONAL',
        supportedSchemes: ['BV_SIM', 'GPN_SIM'],
        depositEnabled: true,
        withdrawalEnabled: true,
        withdrawalFeeUsd: 0,
        maxSingleWithdrawalUsd: 1_000,
        maxSingleDepositUsd: 1_000,
        maxDailyWithdrawalUsd: 5_000,
        maxDailyDepositUsd: 5_000,
        openingCashInventory: copyInventory(inventoryB),
        cashInventory: copyInventory(inventoryB),
      },
      ...createSharedNetworkAtmTerminals(),
    ],
    atmTransactions: [],
    restockEvents: [],
    playerCashInventory: emptyCashInventory(),
    nextCardSequence: 1,
    nextAuthorizationSequence: 1,
  };
}

function validTimestamp(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function validPositiveUsd(value: number): boolean {
  return Number.isFinite(value) && value > 0 && Number.isSafeInteger(Math.round(value * 100)) &&
    Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;
}

function amountToCents(amount: BigNum): number | null {
  if (!isValidBN(amount) || !gt(amount, ZERO)) return null;
  const value = toNumberClamped(amount);
  if (!Number.isFinite(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER / 100) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && Math.abs(value * 100 - cents) < 1e-7 ? cents : null;
}

function centsToUsd(cents: number): number {
  return cents / 100;
}

function accountForCard(banking: BankingState, card: DebitCard): BankAccount | undefined {
  return banking.accounts.find((account) =>
    account.id === card.accountId && account.ledgerAccountCode === card.ledgerAccountCode);
}

function cardStatusReason(card: DebitCard | undefined, account: BankAccount | undefined, now: number): string | null {
  if (!card) return 'CARD_NOT_FOUND';
  if (card.status === 'FROZEN') return 'CARD_FROZEN';
  if (card.status === 'CLOSED') return 'CARD_CLOSED';
  if (card.status === 'EXPIRED' || now >= card.expiresAt) return 'CARD_EXPIRED';
  if (card.status !== 'ACTIVE') return 'CARD_NOT_ACTIVE';
  if (!account || account.status !== 'ACTIVE') return 'ACCOUNT_NOT_ACTIVE';
  return null;
}

function hashSimulatedPin(cardId: string, pin: string): string {
  // Game-only verifier. It is not a cryptographic credential or a real banking PIN store.
  const source = 'BV-SIM-PIN-V1:' + cardId + ':' + pin;
  let hash = 0x811c9dc5;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return 'bvpin-v1-' + (hash >>> 0).toString(16).padStart(8, '0');
}

function verifySimulatedPin(
  state: DigitalBankingState,
  card: DebitCard,
  pin: string,
  now: number
): { state: DigitalBankingState; ok: boolean; reasonCode?: string; card: DebitCard } {
  if (!card.pinVerifierHash) return { state, ok: false, reasonCode: 'PIN_NOT_CONFIGURED', card };
  if (card.pinLockedUntil !== null && now < card.pinLockedUntil) {
    return { state, ok: false, reasonCode: 'PIN_LOCKED', card };
  }
  if (!/^\d{4,6}$/.test(pin) || hashSimulatedPin(card.id, pin) !== card.pinVerifierHash) {
    const failures = card.pinFailures + 1;
    const updated: DebitCard = {
      ...card,
      pinFailures: failures >= 3 ? 0 : failures,
      pinLockedUntil: failures >= 3 ? now + 15 * 60_000 : card.pinLockedUntil,
    };
    return {
      state: { ...state, cards: state.cards.map((item) => item.id === card.id ? updated : item) },
      ok: false,
      reasonCode: failures >= 3 ? 'PIN_LOCKED' : 'PIN_INVALID',
      card: updated,
    };
  }
  const updated = { ...card, pinFailures: 0, pinLockedUntil: null };
  return {
    state: { ...state, cards: state.cards.map((item) => item.id === card.id ? updated : item) },
    ok: true,
    card: updated,
  };
}

function sameCashBreakdown(a: Record<string, number>, b: Record<string, number>): boolean {
  return DENOMINATION_KEYS.every((key) => (a[key] ?? 0) === (b[key] ?? 0));
}

function normalizedCashBreakdown(raw: Record<string, number>): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (Object.keys(raw).some((key) => !DENOMINATION_KEYS.includes(key))) return null;
  const output: Record<string, number> = {};
  for (const key of DENOMINATION_KEYS) {
    const count = raw[key] ?? 0;
    if (!Number.isSafeInteger(count) || count < 0 || count > 100_000) return null;
    output[key] = count;
  }
  return output;
}

function cashBreakdownValueCents(breakdown: Record<string, number>): number {
  return DENOMINATION_KEYS.reduce((total, key) => total + Number(key) * (breakdown[key] ?? 0), 0);
}

export function selectExactCashBreakdown(
  inventory: Record<string, number>,
  amountCents: number
): Record<string, number> | null {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 ||
      !normalizedCashBreakdown(inventory)) return null;
  const infinity = 0x3fffffff;
  let previous = new Int32Array(amountCents + 1);
  previous.fill(infinity);
  previous[0] = 0;
  const choices: Int32Array[] = [];

  // Bounded coin-change dynamic programming. It avoids false declines where
  // a greedy high-denomination choice blocks an otherwise valid smaller-note combination.
  for (const key of DENOMINATION_KEYS) {
    const denomination = Number(key);
    const available = inventory[key] ?? 0;
    const next = new Int32Array(amountCents + 1);
    next.fill(infinity);
    const selectedCount = new Int32Array(amountCents + 1);

    for (let residue = 0; residue < denomination && residue <= amountCents; residue += 1) {
      const deque: number[] = [];
      let head = 0;
      const maximumQuotient = Math.floor((amountCents - residue) / denomination);

      for (let quotient = 0; quotient <= maximumQuotient; quotient += 1) {
        const sum = residue + quotient * denomination;
        const oldestAllowed = quotient - available;
        while (head < deque.length && deque[head] < oldestAllowed) head += 1;

        if (previous[sum] < infinity) {
          const candidate = previous[sum] - quotient;
          while (deque.length > head) {
            const tail = deque[deque.length - 1];
            const tailSum = residue + tail * denomination;
            if (previous[tailSum] - tail < candidate) break;
            deque.pop();
          }
          deque.push(quotient);
        }

        if (head < deque.length) {
          const bestPreviousQuotient = deque[head];
          const bestPreviousSum = residue + bestPreviousQuotient * denomination;
          next[sum] = previous[bestPreviousSum] + quotient - bestPreviousQuotient;
          selectedCount[sum] = quotient - bestPreviousQuotient;
        }
      }
    }
    previous = next;
    choices.push(selectedCount);
  }

  if (previous[amountCents] >= infinity) return null;
  const selected: Record<string, number> = {};
  let remaining = amountCents;
  for (let index = DENOMINATION_KEYS.length - 1; index >= 0; index -= 1) {
    const key = DENOMINATION_KEYS[index];
    const count = choices[index][remaining];
    selected[key] = count;
    remaining -= count * Number(key);
  }
  return remaining === 0 ? selected : null;
}

function applyInventoryDelta(
  inventory: Record<string, number>,
  breakdown: Record<string, number>,
  direction: 1 | -1
): Record<string, number> | null {
  const next: Record<string, number> = {};
  for (const key of DENOMINATION_KEYS) {
    const value = (inventory[key] ?? 0) + direction * (breakdown[key] ?? 0);
    if (!Number.isSafeInteger(value) || value < 0) return null;
    next[key] = value;
  }
  return next;
}

function bankAccountById(banking: BankingState, accountId: string): BankAccount | undefined {
  return banking.accounts.find((account) => account.id === accountId);
}

export function issueDebitCard(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  input: {
    idempotencyKey: string;
    accountId: string;
    scheme: CardScheme;
    type: DebitCardType;
    issuedAt: number;
    validityDays?: number;
    maxSinglePurchaseUsd?: number;
    dailyPurchaseLimitUsd?: number;
  }
): DigitalBankingCommandResult {
  const fail = (message: string, reasonCode?: string): DigitalBankingCommandResult => ({
    ok: false, duplicate: false, state, personalFinance, message, ...(reasonCode ? { reasonCode } : {}),
  });
  const key = input.idempotencyKey.trim();
  const account = bankAccountById(banking, input.accountId);
  const validityDays = input.validityDays ?? 730;
  const maxSingle = input.maxSinglePurchaseUsd ?? 5_000;
  const dailyLimit = input.dailyPurchaseLimitUsd ?? 10_000;
  if (!key || key.length > 160 || !account || account.status !== 'ACTIVE' ||
      !['BV_SIM', 'GPN_SIM'].includes(input.scheme) ||
      !['VIRTUAL', 'PHYSICAL_SIM'].includes(input.type) ||
      !validTimestamp(input.issuedAt) || !Number.isInteger(validityDays) ||
      validityDays < 1 || validityDays > 3_650 ||
      !validPositiveUsd(maxSingle) || !validPositiveUsd(dailyLimit) || maxSingle > dailyLimit) {
    return fail('Invalid card-issuance data.', 'INVALID_CARD_REQUEST');
  }
  const existing = state.cards.find((card) => card.requestKey === key);
  if (existing) {
    const same = existing.accountId === input.accountId && existing.scheme === input.scheme &&
      existing.type === input.type && existing.issuedAt === Math.floor(input.issuedAt) &&
      existing.expiresAt === Math.floor(input.issuedAt) + validityDays * 86_400_000 &&
      existing.maxSinglePurchaseUsd === maxSingle && existing.dailyPurchaseLimitUsd === dailyLimit;
    return same
      ? { ok: true, duplicate: true, state, personalFinance, card: existing, message: 'The card request has already been applied.' }
      : fail('The card idempotency key was already used for a different request.', 'IDEMPOTENCY_CONFLICT');
  }
  if (state.cards.length >= DIGITAL_BANKING_MAX_CARDS ||
      state.cards.filter((card) => card.accountId === account.id && card.status !== 'CLOSED').length >= 3) {
    return fail('The card issuance limit has been reached for this player or account.', 'CARD_LIMIT_REACHED');
  }
  const sequence = state.nextCardSequence;
  const suffix = String(sequence).padStart(6, '0');
  const card: DebitCard = {
    id: 'debit-card-' + suffix,
    sequence,
    token: 'BVDC-' + suffix,
    requestKey: key,
    ownerId: 'PLAYER',
    accountId: account.id,
    ledgerAccountCode: account.ledgerAccountCode,
    issuerId: account.institutionId,
    scheme: input.scheme,
    type: input.type,
    status: 'ACTIVE',
    issuedAt: Math.floor(input.issuedAt),
    expiresAt: Math.floor(input.issuedAt) + validityDays * 86_400_000,
    pinVerifierHash: null,
    pinFailures: 0,
    pinLockedUntil: null,
    maxSinglePurchaseUsd: maxSingle,
    dailyPurchaseLimitUsd: dailyLimit,
  };
  const next = { ...state, cards: [...state.cards, card], nextCardSequence: sequence + 1 };
  return {
    ok: true, duplicate: false, state: next, personalFinance, card,
    message: 'Simulated debit card issued. The card token cannot be used on real payment networks.',
  };
}

export function setDebitCardStatus(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  cardId: string,
  status: 'ACTIVE' | 'FROZEN' | 'CLOSED',
  changedAt: number
): DigitalBankingCommandResult {
  const card = state.cards.find((item) => item.id === cardId);
  const account = card ? accountForCard(banking, card) : undefined;
  if (!card || !validTimestamp(changedAt) || card.status === 'CLOSED' ||
      card.status === 'EXPIRED' || (status === 'ACTIVE' && (!account || account.status !== 'ACTIVE' || changedAt >= card.expiresAt))) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid card status change.', reasonCode: 'INVALID_CARD_STATUS_CHANGE' };
  }
  if (status === 'CLOSED' && state.authorizations.some((authorization) =>
    authorization.cardId === card.id && authorization.status === 'AUTHORIZED')) {
    return {
      ok: false, duplicate: false, state, personalFinance,
      message: 'The card cannot be closed while active authorizations remain. Complete or reverse them, or wait for them to expire.',
      reasonCode: 'ACTIVE_AUTHORIZATIONS_REMAIN',
    };
  }
  if (card.status === status) {
    return { ok: true, duplicate: true, state, personalFinance, card, message: 'Card status is already up to date.' };
  }
  const updated = { ...card, status };
  const next = { ...state, cards: state.cards.map((item) => item.id === card.id ? updated : item) };
  return { ok: true, duplicate: false, state: next, personalFinance, card: updated, message: 'Card status updated.' };
}

export function setSimulatedCardPin(
  personalFinance: PersonalFinanceState,
  state: DigitalBankingState,
  cardId: string,
  pin: string,
  changedAt: number
): DigitalBankingCommandResult {
  const card = state.cards.find((item) => item.id === cardId);
  if (!card || card.status === 'CLOSED' || card.status === 'EXPIRED' ||
      !validTimestamp(changedAt) || !/^\d{4,6}$/.test(pin)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'The simulated PIN must contain 4–6 digits.', reasonCode: 'INVALID_SIMULATED_PIN' };
  }
  const updated = {
    ...card,
    pinVerifierHash: hashSimulatedPin(card.id, pin),
    pinFailures: 0,
    pinLockedUntil: null,
  };
  const next = { ...state, cards: state.cards.map((item) => item.id === card.id ? updated : item) };
  return { ok: true, duplicate: false, state: next, personalFinance, card: updated, message: 'Simulated PIN updated. The real PIN is never stored.' };
}


export function expireDebitCards(
  state: DigitalBankingState,
  now: number
): { state: DigitalBankingState; expiredCount: number } {
  if (!validTimestamp(now)) return { state, expiredCount: 0 };
  let expiredCount = 0;
  const cards = state.cards.map((card) => {
    if ((card.status === 'ACTIVE' || card.status === 'FROZEN') && card.expiresAt <= now) {
      expiredCount += 1;
      return { ...card, status: 'EXPIRED' as const };
    }
    return card;
  });
  return { state: expiredCount > 0 ? { ...state, cards } : state, expiredCount };
}

function findAuthorization(state: DigitalBankingState, key: string): CardAuthorization | undefined {
  return state.authorizations.find((item) => item.idempotencyKey === key);
}

function declineAuthorization(
  state: DigitalBankingState,
  personalFinance: PersonalFinanceState,
  input: { idempotencyKey: string; cardId: string; accountId: string; merchantId: string; amount: BigNum; authorizedAt: number; expiresAt: number },
  reason: string
): DigitalBankingCommandResult {
  const sequence = state.nextAuthorizationSequence;
  const authorization: CardAuthorization = {
    id: 'card-auth-' + String(sequence).padStart(8, '0'),
    sequence,
    idempotencyKey: input.idempotencyKey,
    cardId: input.cardId,
    accountId: input.accountId,
    merchantId: input.merchantId,
    amount: input.amount,
    authorizedAt: Math.floor(input.authorizedAt),
    expiresAt: Math.floor(input.expiresAt),
    status: 'DECLINED',
    holdId: null,
    declineReason: reason,
    captureIdempotencyKey: null,
    capturedTransactionId: null,
    capturedAmount: null,
    capturedAt: null,
  };
  const next = { ...state, authorizations: [...state.authorizations, authorization], nextAuthorizationSequence: sequence + 1 };
  return { ok: true, duplicate: false, state: next, personalFinance, authorization, message: 'Card transaction declined: ' + reason + '.', reasonCode: reason };
}

export function authorizeCardPayment(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  input: {
    idempotencyKey: string;
    cardId: string;
    merchantId: string;
    amount: BigNum;
    authorizedAt: number;
    expiresAt: number;
  },
  infraContext?: WorldInfrastructureContext
): DigitalBankingCommandResult {
  const key = input.idempotencyKey.trim();
  const card = state.cards.find((item) => item.id === input.cardId);
  const account = card ? accountForCard(banking, card) : undefined;
  const merchantId = input.merchantId.trim();
  if (!key || key.length > 160 || !merchantId || merchantId.length > 160 ||
      !validTimestamp(input.authorizedAt) || !validTimestamp(input.expiresAt) ||
      input.expiresAt <= input.authorizedAt || input.expiresAt > input.authorizedAt + 24 * 60 * 60_000 ||
      !isValidBN(input.amount) || !gt(input.amount, ZERO)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid card authorization data.', reasonCode: 'INVALID_AUTHORIZATION_REQUEST' };
  }
  const existing = findAuthorization(state, key);
  if (existing) {
    const same = existing.cardId === input.cardId && existing.merchantId === merchantId &&
      eq(existing.amount, input.amount) && existing.authorizedAt === Math.floor(input.authorizedAt) &&
      existing.expiresAt === Math.floor(input.expiresAt);
    return same
      ? { ok: true, duplicate: true, state, personalFinance, authorization: existing, message: existing.status === 'DECLINED' ? 'The same request has already been declined.' : 'The same authorization has already been recorded.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The authorization idempotency key was used with different data.', reasonCode: 'IDEMPOTENCY_CONFLICT' };
  }
  if (state.authorizations.length >= DIGITAL_BANKING_MAX_AUTHORIZATIONS) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'The authorization history has reached its storage limit.', reasonCode: 'AUTHORIZATION_CAPACITY' };
  }
  const reason = cardStatusReason(card, account, input.authorizedAt);
  const normalizedInput = {
    idempotencyKey: key,
    cardId: input.cardId,
    accountId: card?.accountId ?? '',
    merchantId,
    amount: input.amount,
    authorizedAt: input.authorizedAt,
    expiresAt: input.expiresAt,
  };
  if (reason) return declineAuthorization(state, personalFinance, normalizedInput, reason);
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return declineAuthorization(state, personalFinance, normalizedInput, 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return declineAuthorization(state, personalFinance, normalizedInput, 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
    if (card && infraContext.suspendedInstitutionIds.includes(card.issuerId)) {
      return declineAuthorization(state, personalFinance, normalizedInput, 'ISSUER_INSTITUTION_SUSPENDED');
    }
  }
  const amountNumber = toNumberClamped(input.amount);
  if (!Number.isFinite(amountNumber) || amountNumber > card!.maxSinglePurchaseUsd) {
    return declineAuthorization(state, personalFinance, normalizedInput, 'SINGLE_TRANSACTION_LIMIT');
  }
  const dayStart = Math.floor(input.authorizedAt / 86_400_000) * 86_400_000;
  const dailyUsed = state.authorizations.reduce((total, item) => {
    if (item.cardId === card!.id && item.authorizedAt >= dayStart &&
        item.authorizedAt < dayStart + 86_400_000 &&
        (item.status === 'AUTHORIZED' || item.status === 'CAPTURED')) {
      return add(total, item.status === 'CAPTURED' && item.capturedAmount ? item.capturedAmount : item.amount);
    }
    return total;
  }, ZERO);
  if (cmp(add(dailyUsed, input.amount), fromNumber(card!.dailyPurchaseLimitUsd)) > 0) {
    return declineAuthorization(state, personalFinance, normalizedInput, 'DAILY_LIMIT_EXCEEDED');
  }
  const hold = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'card-auth-hold:' + key,
    sourceReference: 'card-auth-' + String(state.nextAuthorizationSequence).padStart(8, '0'),
    accountCode: card!.ledgerAccountCode,
    amount: input.amount,
    reservedAt: input.authorizedAt,
    expiresAt: input.expiresAt,
  });
  if (!hold.ok || !hold.hold) {
    return declineAuthorization(state, personalFinance, normalizedInput, 'INSUFFICIENT_AVAILABLE_FUNDS');
  }
  const sequence = state.nextAuthorizationSequence;
  const authorization: CardAuthorization = {
    id: 'card-auth-' + String(sequence).padStart(8, '0'),
    sequence,
    idempotencyKey: key,
    cardId: card!.id,
    accountId: card!.accountId,
    merchantId,
    amount: input.amount,
    authorizedAt: Math.floor(input.authorizedAt),
    expiresAt: Math.floor(input.expiresAt),
    status: 'AUTHORIZED',
    holdId: hold.hold.id,
    declineReason: null,
    captureIdempotencyKey: null,
    capturedTransactionId: null,
    capturedAmount: null,
    capturedAt: null,
  };
  const next = { ...state, authorizations: [...state.authorizations, authorization], nextAuthorizationSequence: sequence + 1 };
  return {
    ok: true, duplicate: false, state: next, personalFinance: hold.state, authorization,
    message: 'Authorization approved. Funds are on hold and have not yet been posted as a purchase.',
  };
}

export function captureCardAuthorization(
  personalFinance: PersonalFinanceState,
  state: DigitalBankingState,
  input: {
    authorizationId: string;
    idempotencyKey: string;
    amount: BigNum;
    capturedAt: number;
  }
): DigitalBankingCommandResult {
  const authorization = state.authorizations.find((item) => item.id === input.authorizationId);
  const key = input.idempotencyKey.trim();
  if (!authorization || !key || key.length > 160 || !isValidBN(input.amount) ||
      !gt(input.amount, ZERO) || cmp(input.amount, authorization.amount) > 0 ||
      !validTimestamp(input.capturedAt) || input.capturedAt < authorization.authorizedAt) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid card capture data.', reasonCode: 'INVALID_CAPTURE' };
  }
  if (authorization.status === 'CAPTURED') {
    const same = authorization.captureIdempotencyKey === key &&
      authorization.capturedAt === Math.floor(input.capturedAt) &&
      authorization.capturedAmount !== null && eq(authorization.capturedAmount, input.amount);
    return same
      ? { ok: true, duplicate: true, state, personalFinance, authorization, message: 'Duplicate capture ignored.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The authorization was already captured with different data.', reasonCode: 'ALREADY_CAPTURED' };
  }
  if (authorization.status === 'AUTHORIZED' && input.capturedAt >= authorization.expiresAt && authorization.holdId) {
    const released = releasePersonalAuthorizationHold(personalFinance, {
      holdId: authorization.holdId,
      idempotencyKey: 'card-auth-expiry:' + authorization.id,
      resolvedAt: input.capturedAt,
      status: 'EXPIRED',
    });
    if (!released.ok) {
      return { ok: false, duplicate: false, state, personalFinance, message: released.message, reasonCode: 'HOLD_EXPIRY_FAILED' };
    }
    const expired = { ...authorization, status: 'EXPIRED' as const, captureIdempotencyKey: 'card-auth-expiry:' + authorization.id };
    const next = { ...state, authorizations: state.authorizations.map((item) => item.id === authorization.id ? expired : item) };
    return { ok: true, duplicate: false, state: next, personalFinance: released.state, authorization: expired,
      message: 'Capture declined; the authorization expired and the hold was released.', reasonCode: 'AUTHORIZATION_EXPIRED' };
  }
  if (authorization.status !== 'AUTHORIZED' || !authorization.holdId) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'The authorization is no longer active.', reasonCode: 'AUTHORIZATION_NOT_ACTIVE' };
  }
  const posting = capturePersonalAuthorizationHold(personalFinance, {
    holdId: authorization.holdId,
    idempotencyKey: key,
    amount: input.amount,
    postedAt: input.capturedAt,
    description: 'Simulated card purchase · ' + authorization.merchantId,
    counterAccountCode: 'CLEARING.CARD_MERCHANT',
  });
  if (!posting.ok || !posting.transaction) {
    return { ok: false, duplicate: false, state, personalFinance, message: posting.message, reasonCode: 'CAPTURE_POSTING_FAILED' };
  }
  const updated: CardAuthorization = {
    ...authorization,
    status: 'CAPTURED',
    captureIdempotencyKey: key,
    capturedTransactionId: posting.transaction.transactionId,
    capturedAmount: input.amount,
    capturedAt: Math.floor(input.capturedAt),
  };
  const next = { ...state, authorizations: state.authorizations.map((item) => item.id === authorization.id ? updated : item) };
  return {
    ok: true, duplicate: posting.duplicate, state: next, personalFinance: posting.state,
    authorization: updated, message: 'Capture posted to Financial Core exactly once.',
  };
}

export function reverseCardAuthorization(
  personalFinance: PersonalFinanceState,
  state: DigitalBankingState,
  input: { authorizationId: string; idempotencyKey: string; reversedAt: number }
): DigitalBankingCommandResult {
  const authorization = state.authorizations.find((item) => item.id === input.authorizationId);
  const key = input.idempotencyKey.trim();
  if (!authorization || !key || key.length > 160 || !validTimestamp(input.reversedAt)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid authorization reversal data.', reasonCode: 'INVALID_REVERSAL' };
  }
  if (authorization.status === 'REVERSED' && authorization.captureIdempotencyKey === key) {
    const hold = authorization.holdId
      ? personalFinance.authorizationHolds.find((item) => item.id === authorization.holdId)
      : undefined;
    const same = hold?.status === 'RELEASED' &&
      hold.resolutionIdempotencyKey === key &&
      hold.resolvedAt === Math.floor(input.reversedAt);
    return same
      ? { ok: true, duplicate: true, state, personalFinance, authorization, message: 'Duplicate reversal ignored.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The reversal key was used with a different timestamp.', reasonCode: 'IDEMPOTENCY_CONFLICT' };
  }
  if (authorization.status !== 'AUTHORIZED' || !authorization.holdId) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Only active authorizations can be reversed.', reasonCode: 'AUTHORIZATION_NOT_ACTIVE' };
  }
  if (input.reversedAt >= authorization.expiresAt) {
    const expiryKey = 'card-auth-expiry:' + authorization.id;
    const expired = releasePersonalAuthorizationHold(personalFinance, {
      holdId: authorization.holdId,
      idempotencyKey: expiryKey,
      resolvedAt: input.reversedAt,
      status: 'EXPIRED',
    });
    if (!expired.ok) {
      return { ok: false, duplicate: false, state, personalFinance, message: expired.message, reasonCode: 'HOLD_EXPIRY_FAILED' };
    }
    const updatedExpired: CardAuthorization = {
      ...authorization,
      status: 'EXPIRED',
      captureIdempotencyKey: expiryKey,
    };
    const nextExpired = {
      ...state,
      authorizations: state.authorizations.map((item) => item.id === authorization.id ? updatedExpired : item),
    };
    return {
      ok: true, duplicate: expired.duplicate, state: nextExpired, personalFinance: expired.state,
      authorization: updatedExpired, message: 'The authorization has expired; its hold was released.',
      reasonCode: 'AUTHORIZATION_EXPIRED',
    };
  }
  const released = releasePersonalAuthorizationHold(personalFinance, {
    holdId: authorization.holdId,
    idempotencyKey: key,
    resolvedAt: input.reversedAt,
    status: 'RELEASED',
  });
  if (!released.ok) {
    return { ok: false, duplicate: false, state, personalFinance, message: released.message, reasonCode: 'HOLD_RELEASE_FAILED' };
  }
  const updated: CardAuthorization = {
    ...authorization,
    status: 'REVERSED',
    captureIdempotencyKey: key,
  };
  const next = { ...state, authorizations: state.authorizations.map((item) => item.id === authorization.id ? updated : item) };
  return { ok: true, duplicate: released.duplicate, state: next, personalFinance: released.state, authorization: updated, message: 'Authorization reversed and funds are available again.' };
}

export function expireCardAuthorizations(
  personalFinance: PersonalFinanceState,
  state: DigitalBankingState,
  now: number
): DigitalBankingCommandResult {
  if (!validTimestamp(now)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid expiry timestamp.', reasonCode: 'INVALID_TIMESTAMP' };
  }
  let nextFinance = personalFinance;
  let nextState = state;
  let expiredCount = 0;
  for (const auth of state.authorizations) {
    if (auth.status !== 'AUTHORIZED' || auth.expiresAt > now || !auth.holdId) continue;
    const released = releasePersonalAuthorizationHold(nextFinance, {
      holdId: auth.holdId,
      idempotencyKey: 'card-auth-expiry:' + auth.id,
      resolvedAt: now,
      status: 'EXPIRED',
    });
    if (!released.ok) continue;
    nextFinance = released.state;
    nextState = {
      ...nextState,
      authorizations: nextState.authorizations.map((item) => item.id === auth.id
        ? { ...item, status: 'EXPIRED' as const, captureIdempotencyKey: 'card-auth-expiry:' + auth.id }
        : item),
    };
    expiredCount += 1;
  }
  return {
    ok: true, duplicate: expiredCount === 0, state: nextState, personalFinance: nextFinance,
    message: expiredCount + ' expired authorizations processed.',
  };
}

function addDeclinedAtmTransaction(
  state: DigitalBankingState,
  personalFinance: PersonalFinanceState,
  input: {
    idempotencyKey: string;
    terminalId: string;
    kind: AtmTransactionKind;
    cardId: string;
    amountUsd: number;
    performedAt: number;
  },
  reason: string
): DigitalBankingCommandResult {
  const item: AtmTransaction = {
    id: 'atm-tx:' + encodeURIComponent(input.idempotencyKey),
    idempotencyKey: input.idempotencyKey,
    terminalId: input.terminalId,
    kind: input.kind,
    status: 'DECLINED',
    cardId: input.cardId,
    accountId: null,
    amountUsd: input.amountUsd,
    feeUsd: 0,
    cashBreakdown: {},
    authorizationHoldId: null,
    performedAt: Math.floor(input.performedAt),
    personalTransactionId: null,
    feeTransactionId: null,
    declineReason: reason,
  };
  return {
    ok: true, duplicate: false, state: { ...state, atmTransactions: [...state.atmTransactions, item] },
    personalFinance,
    atmTransaction: item,
    message: 'ATM transaction declined: ' + reason + '.',
    reasonCode: reason,
  };
}

function findAtmTransaction(state: DigitalBankingState, key: string): AtmTransaction | undefined {
  return state.atmTransactions.find((item) => item.idempotencyKey === key);
}

function sameAtmRequest(
  existing: AtmTransaction,
  input: { terminalId: string; kind: AtmTransactionKind; cardId: string; amountUsd: number; performedAt: number }
): boolean {
  return existing.terminalId === input.terminalId && existing.kind === input.kind &&
    existing.cardId === input.cardId && existing.amountUsd === input.amountUsd &&
    existing.performedAt === Math.floor(input.performedAt);
}

function atmAccessReason(
  state: DigitalBankingState,
  banking: BankingState,
  cardId: string,
  terminalId: string,
  now: number,
  infraContext?: WorldInfrastructureContext
): { terminal?: AtmTerminal; card?: DebitCard; account?: BankAccount; reason?: string } {
  const terminal = state.terminals.find((item) => item.id === terminalId);
  const card = state.cards.find((item) => item.id === cardId);
  const account = card ? accountForCard(banking, card) : undefined;
  if (!terminal) return { reason: 'ATM_NOT_FOUND' };
  if (terminal.decommissioned || terminal.lifecycleStage === 'DECOMMISSIONED') {
    return { terminal, card, account, reason: 'ATM_DECOMMISSIONED' };
  }
  if (terminal.status !== 'OPERATIONAL') return { terminal, card, account, reason: 'ATM_OUT_OF_SERVICE' };
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.electricityAvailable) return { terminal, card, account, reason: 'INFRASTRUCTURE_POWER_UNAVAILABLE' };
    if (!infraContext.communicationsAvailable) return { terminal, card, account, reason: 'INFRASTRUCTURE_COMMS_UNAVAILABLE' };
    if (!infraContext.financialServicesAvailable) return { terminal, card, account, reason: 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE' };
    if (terminal.acquirerInstitutionId && infraContext.suspendedInstitutionIds.includes(terminal.acquirerInstitutionId)) {
      return { terminal, card, account, reason: 'ACQUIRER_INSTITUTION_SUSPENDED' };
    }
  }
  if (!card) return { terminal, reason: 'CARD_NOT_FOUND' };
  if (infraContext?.essentialServicesEnabled && infraContext.suspendedInstitutionIds.includes(card.issuerId)) {
    return { terminal, card, account, reason: 'ISSUER_INSTITUTION_SUSPENDED' };
  }
  if (!terminal.supportedSchemes.includes(card.scheme)) return { terminal, card, reason: 'CARD_NETWORK_NOT_SUPPORTED' };
  const cardReason = cardStatusReason(card, account, now);
  if (cardReason) return { terminal, card, account, reason: cardReason };
  return { terminal, card, account };
}

function finishAtmCommand(
  originalState: DigitalBankingState,
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  nextState: DigitalBankingState,
  nextFinance: PersonalFinanceState,
  item: AtmTransaction
): DigitalBankingCommandResult {
  if (!reconcileBanking(banking, nextFinance).ok ||
      !reconcileDigitalBanking(nextState, banking, nextFinance).ok) {
    return { ok: false, duplicate: false, state: originalState, personalFinance, message: 'ATM operation was canceled because reconciliation failed.', reasonCode: 'RECONCILIATION_FAILED' };
  }
  return {
    ok: true, duplicate: false, state: nextState, personalFinance: nextFinance,
    atmTransaction: item, message: item.kind === 'WITHDRAWAL'
      ? 'Cash withdrawal completed. The bank account balance decreased and physical cash increased in the player inventory.'
      : 'Cash deposit completed. Physical cash decreased and the bank account balance increased.',
  };
}

export function withdrawAtm(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  input: {
    idempotencyKey: string;
    terminalId: string;
    cardId: string;
    pin: string;
    amountUsd: number;
    performedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): DigitalBankingCommandResult {
  const key = input.idempotencyKey.trim();
  if (!key || key.length > 160 || !input.terminalId || !input.cardId ||
      !validPositiveUsd(input.amountUsd) || !validTimestamp(input.performedAt)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid ATM withdrawal data.', reasonCode: 'INVALID_ATM_REQUEST' };
  }
  const previous = findAtmTransaction(state, key);
  if (previous) {
    return sameAtmRequest(previous, { terminalId: input.terminalId, kind: 'WITHDRAWAL', cardId: input.cardId, amountUsd: input.amountUsd, performedAt: input.performedAt })
      ? { ok: true, duplicate: true, state, personalFinance, atmTransaction: previous, message: previous.status === 'COMPLETED' ? 'Duplicate withdrawal ignored.' : 'The previous decline for this transaction was replayed.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The ATM idempotency key was already used with different data.', reasonCode: 'IDEMPOTENCY_CONFLICT' };
  }
  const access = atmAccessReason(state, banking, input.cardId, input.terminalId, input.performedAt, infraContext);
  const atmInput = { idempotencyKey: key, terminalId: input.terminalId, kind: 'WITHDRAWAL' as const, cardId: input.cardId, amountUsd: input.amountUsd, performedAt: input.performedAt };
  if (access.reason) {
    const declined = addDeclinedAtmTransaction(state, personalFinance, atmInput, access.reason);
    return { ...declined, personalFinance };
  }
  if (!access.terminal!.withdrawalEnabled) {
    const declined = addDeclinedAtmTransaction(state, personalFinance, atmInput, 'WITHDRAWAL_UNAVAILABLE');
    return { ...declined, personalFinance };
  }
  const checkedPin = verifySimulatedPin(state, access.card!, input.pin, input.performedAt);
  if (!checkedPin.ok) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, checkedPin.reasonCode ?? 'PIN_INVALID');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const cents = Math.round(input.amountUsd * 100);
  if (input.amountUsd > access.terminal!.maxSingleWithdrawalUsd) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'ATM_SINGLE_LIMIT');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const breakdown = selectExactCashBreakdown(access.terminal!.cashInventory, cents);
  if (!breakdown) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'ATM_INSUFFICIENT_DENOMINATIONS');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const dayStart = Math.floor(input.performedAt / 86_400_000) * 86_400_000;
  const dailyWithdrawalUsd = checkedPin.state.atmTransactions.reduce((total, transaction) =>
    transaction.status === 'COMPLETED' && transaction.kind === 'WITHDRAWAL' &&
    transaction.terminalId === access.terminal!.id && transaction.cardId === input.cardId &&
    transaction.performedAt >= dayStart && transaction.performedAt < dayStart + 86_400_000
      ? total + transaction.amountUsd : total, 0);
  if (dailyWithdrawalUsd + input.amountUsd > access.terminal!.maxDailyWithdrawalUsd) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'ATM_DAILY_WITHDRAWAL_LIMIT');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const account = access.account!;
  const withdrawalFeeUsd = getAtmWithdrawalFeeUsd(access.terminal!, account);
  const totalDebit = fromNumber(input.amountUsd + withdrawalFeeUsd);
  if (cmp(getPersonalAccountAvailableBalance(personalFinance, account.ledgerAccountCode), totalDebit) < 0) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'INSUFFICIENT_AVAILABLE_FUNDS');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const reserved = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'atm-auth-hold:' + key,
    sourceReference: key,
    accountCode: account.ledgerAccountCode,
    amount: totalDebit,
    reservedAt: input.performedAt,
    expiresAt: input.performedAt + 60_000,
  });
  if (!reserved.ok || !reserved.hold) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'INSUFFICIENT_AVAILABLE_FUNDS');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const posting = capturePersonalAuthorizationTransferHold(reserved.state, {
    holdId: reserved.hold.id,
    idempotencyKey: 'atm-withdrawal:' + key,
    amount: fromNumber(input.amountUsd),
    postedAt: input.performedAt,
    description: 'ATM cash withdrawal · ' + access.terminal!.displayName,
    destinationAccountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
    sourceType: 'atm-withdrawal',
  });
  if (!posting.ok || !posting.transaction) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'WITHDRAWAL_POSTING_FAILED');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  let nextFinance = posting.state;
  let feeTransactionId: string | null = null;
  if (withdrawalFeeUsd > 0) {
    const fee = postPersonalDebit(nextFinance, {
      idempotencyKey: 'atm-fee:' + key,
      sourceType: 'atm-fee',
      sourceReference: key,
      amount: fromNumber(withdrawalFeeUsd),
      postedAt: input.performedAt,
      description: 'Simulated ATM withdrawal fee',
      personalAccountCode: account.ledgerAccountCode,
      counterAccountCode: 'EXPENSE.PERSONAL_ATM_FEES',
    });
    if (!fee.ok || !fee.transaction) {
      return { ok: false, duplicate: false, state, personalFinance, message: 'Withdrawal canceled because the fee could not be posted.', reasonCode: 'ATM_FEE_POSTING_FAILED' };
    }
    nextFinance = fee.state;
    feeTransactionId = fee.transaction.transactionId;
  }
  const updatedTerminal: AtmTerminal = {
    ...access.terminal!,
    cashInventory: applyInventoryDelta(access.terminal!.cashInventory, breakdown, -1)!,
  };
  const playerCashInventory = applyInventoryDelta(checkedPin.state.playerCashInventory, breakdown, 1);
  if (!playerCashInventory) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid player cash inventory; withdrawal canceled.', reasonCode: 'PLAYER_CASH_INVENTORY_INVALID' };
  }
  const item: AtmTransaction = {
    id: 'atm-tx:' + encodeURIComponent(key),
    idempotencyKey: key,
    terminalId: access.terminal!.id,
    kind: 'WITHDRAWAL',
    status: 'COMPLETED',
    cardId: input.cardId,
    accountId: account.id,
    amountUsd: input.amountUsd,
    feeUsd: withdrawalFeeUsd,
    cashBreakdown: breakdown,
    performedAt: Math.floor(input.performedAt),
    authorizationHoldId: reserved.hold.id,
    personalTransactionId: posting.transaction.transactionId,
    feeTransactionId,
    declineReason: null,
  };
  const nextState = {
    ...checkedPin.state,
    playerCashInventory,
    terminals: checkedPin.state.terminals.map((terminal) => terminal.id === updatedTerminal.id ? updatedTerminal : terminal),
    atmTransactions: [...checkedPin.state.atmTransactions, item],
  };
  return finishAtmCommand(state, personalFinance, banking, nextState, nextFinance, item);
}

export function depositAtm(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  input: {
    idempotencyKey: string;
    terminalId: string;
    cardId: string;
    pin: string;
    cashBreakdown: Record<string, number>;
    performedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): DigitalBankingCommandResult {
  const key = input.idempotencyKey.trim();
  const breakdown = normalizedCashBreakdown(input.cashBreakdown);
  const amountCents = breakdown ? cashBreakdownValueCents(breakdown) : 0;
  const amountUsd = centsToUsd(amountCents);
  if (!key || key.length > 160 || !input.terminalId || !input.cardId ||
      !validTimestamp(input.performedAt) || !breakdown || amountCents <= 0 ||
      !validPositiveUsd(amountUsd)) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid ATM deposit amount or denominations.', reasonCode: 'INVALID_ATM_DEPOSIT' };
  }
  const previous = findAtmTransaction(state, key);
  if (previous) {
    const same = previous.terminalId === input.terminalId && previous.kind === 'DEPOSIT' &&
      previous.cardId === input.cardId && previous.amountUsd === amountUsd &&
      previous.performedAt === Math.floor(input.performedAt) &&
      (previous.status === 'DECLINED' || sameCashBreakdown(previous.cashBreakdown, breakdown));
    return same
      ? { ok: true, duplicate: true, state, personalFinance, atmTransaction: previous, message: previous.status === 'COMPLETED' ? 'Duplicate deposit ignored.' : 'The previous decline for this deposit was replayed.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The ATM idempotency key was already used with different data.', reasonCode: 'IDEMPOTENCY_CONFLICT' };
  }
  const atmInput = { idempotencyKey: key, terminalId: input.terminalId, kind: 'DEPOSIT' as const, cardId: input.cardId, amountUsd, performedAt: input.performedAt };
  const access = atmAccessReason(state, banking, input.cardId, input.terminalId, input.performedAt, infraContext);
  if (access.reason) {
    const declined = addDeclinedAtmTransaction(state, personalFinance, atmInput, access.reason);
    return { ...declined, personalFinance };
  }
  if (!access.terminal!.depositEnabled) {
    const declined = addDeclinedAtmTransaction(state, personalFinance, atmInput, 'DEPOSIT_UNAVAILABLE');
    return { ...declined, personalFinance };
  }
  const checkedPin = verifySimulatedPin(state, access.card!, input.pin, input.performedAt);
  if (!checkedPin.ok) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, checkedPin.reasonCode ?? 'PIN_INVALID');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  if (amountUsd > access.terminal!.maxSingleDepositUsd) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'ATM_SINGLE_LIMIT');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const dayStart = Math.floor(input.performedAt / 86_400_000) * 86_400_000;
  const dailyDepositUsd = checkedPin.state.atmTransactions.reduce((total, transaction) =>
    transaction.status === 'COMPLETED' && transaction.kind === 'DEPOSIT' &&
    transaction.terminalId === access.terminal!.id && transaction.cardId === input.cardId &&
    transaction.performedAt >= dayStart && transaction.performedAt < dayStart + 86_400_000
      ? total + transaction.amountUsd : total, 0);
  if (dailyDepositUsd + amountUsd > access.terminal!.maxDailyDepositUsd) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'ATM_DAILY_DEPOSIT_LIMIT');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const account = access.account!;
  const playerCashInventory = applyInventoryDelta(checkedPin.state.playerCashInventory, breakdown, -1);
  if (!playerCashInventory) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'INSUFFICIENT_CASH_DENOMINATIONS');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  if (cmp(getPersonalAccountAvailableBalance(personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), fromNumber(amountUsd)) < 0) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'INSUFFICIENT_PHYSICAL_CASH');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const reserved = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'atm-auth-hold:' + key,
    sourceReference: key,
    accountCode: PLAYER_CASH_ON_HAND_ACCOUNT,
    amount: fromNumber(amountUsd),
    reservedAt: input.performedAt,
    expiresAt: input.performedAt + 60_000,
  });
  if (!reserved.ok || !reserved.hold) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'INSUFFICIENT_PHYSICAL_CASH');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const posting = capturePersonalAuthorizationTransferHold(reserved.state, {
    holdId: reserved.hold.id,
    idempotencyKey: 'atm-deposit:' + key,
    amount: fromNumber(amountUsd),
    postedAt: input.performedAt,
    description: 'ATM cash deposit · ' + access.terminal!.displayName,
    destinationAccountCode: account.ledgerAccountCode,
    sourceType: 'atm-deposit',
  });
  if (!posting.ok || !posting.transaction) {
    const declined = addDeclinedAtmTransaction(checkedPin.state, personalFinance, atmInput, 'DEPOSIT_POSTING_FAILED');
    return { ...declined, personalFinance, state: checkedPin.state };
  }
  const nextInventory = applyInventoryDelta(access.terminal!.cashInventory, breakdown, 1);
  if (!nextInventory) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid ATM inventory; deposit canceled.', reasonCode: 'ATM_INVENTORY_INVALID' };
  }
  const updatedTerminal: AtmTerminal = { ...access.terminal!, cashInventory: nextInventory };
  const item: AtmTransaction = {
    id: 'atm-tx:' + encodeURIComponent(key),
    idempotencyKey: key,
    terminalId: access.terminal!.id,
    kind: 'DEPOSIT',
    status: 'COMPLETED',
    cardId: input.cardId,
    accountId: account.id,
    amountUsd,
    feeUsd: 0,
    cashBreakdown: breakdown,
    performedAt: Math.floor(input.performedAt),
    authorizationHoldId: reserved.hold.id,
    personalTransactionId: posting.transaction.transactionId,
    feeTransactionId: null,
    declineReason: null,
  };
  const nextState = {
    ...checkedPin.state,
    playerCashInventory,
    terminals: checkedPin.state.terminals.map((terminal) => terminal.id === updatedTerminal.id ? updatedTerminal : terminal),
    atmTransactions: [...checkedPin.state.atmTransactions, item],
  };
  return finishAtmCommand(state, personalFinance, banking, nextState, posting.state, item);
}

export function restockAtmCash(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  input: {
    idempotencyKey: string;
    terminalId: string;
    cashBreakdown: Record<string, number>;
    performedAt: number;
  }
): DigitalBankingCommandResult {
  const key = input.idempotencyKey.trim();
  const breakdown = normalizedCashBreakdown(input.cashBreakdown);
  if (!key || key.length > 160 || !validTimestamp(input.performedAt) || !breakdown ||
      cashBreakdownValueCents(breakdown) <= 0) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Invalid ATM restock data.', reasonCode: 'INVALID_RESTOCK' };
  }
  const existing = state.restockEvents.find((item) => item.idempotencyKey === key);
  if (existing) {
    const same = existing.terminalId === input.terminalId &&
      existing.performedAt === Math.floor(input.performedAt) &&
      sameCashBreakdown(existing.cashBreakdown, breakdown);
    return same
      ? { ok: true, duplicate: true, state, personalFinance, message: 'Duplicate ATM restock ignored.' }
      : { ok: false, duplicate: false, state, personalFinance, message: 'The restock key was used with different data.', reasonCode: 'IDEMPOTENCY_CONFLICT' };
  }
  const terminal = state.terminals.find((item) => item.id === input.terminalId);
  if (!terminal) return { ok: false, duplicate: false, state, personalFinance, message: 'ATM terminal not found.', reasonCode: 'ATM_NOT_FOUND' };
  const cashInventory = applyInventoryDelta(terminal.cashInventory, breakdown, 1);
  if (!cashInventory) return { ok: false, duplicate: false, state, personalFinance, message: 'ATM inventory could not be updated.', reasonCode: 'ATM_INVENTORY_INVALID' };
  const event: AtmRestockEvent = {
    id: 'atm-restock:' + encodeURIComponent(key),
    idempotencyKey: key,
    terminalId: terminal.id,
    cashBreakdown: breakdown,
    performedAt: Math.floor(input.performedAt),
    source: 'NETWORK_VAULT',
  };
  const nextState = {
    ...state,
    terminals: state.terminals.map((item) => item.id === terminal.id ? { ...item, cashInventory } : item),
    restockEvents: [...state.restockEvents, event],
  };
  if (!reconcileDigitalBanking(nextState, banking, personalFinance).ok) {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Restock canceled because reconciliation failed.', reasonCode: 'RECONCILIATION_FAILED' };
  }
  return { ok: true, duplicate: false, state: nextState, personalFinance, message: 'ATM inventory successfully restocked from the simulated network cash supply.' };
}

export function setAtmTerminalStatus(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: DigitalBankingState,
  terminalId: string,
  status: AtmTerminalStatus
): DigitalBankingCommandResult {
  const terminal = state.terminals.find((item) => item.id === terminalId);
  if (!terminal) return { ok: false, duplicate: false, state, personalFinance, message: 'ATM terminal not found.', reasonCode: 'ATM_NOT_FOUND' };
  if (terminal.decommissioned || terminal.lifecycleStage === 'DECOMMISSIONED') {
    return { ok: false, duplicate: false, state, personalFinance, message: 'Decommissioned ATM terminals cannot be reactivated.', reasonCode: 'ATM_DECOMMISSIONED' };
  }
  if (terminal.status === status) return { ok: true, duplicate: true, state, personalFinance, message: 'Terminal status is already up to date.' };
  const next = {
    ...state,
    terminals: state.terminals.map((item) => item.id === terminal.id
      ? {
          ...item,
          status,
          lifecycleStage: (status === 'OPERATIONAL' ? 'AVAILABLE' : 'TEMPORARILY_UNAVAILABLE') as FacilityLifecycleStage,
        }
      : item),
  };
  return { ok: true, duplicate: false, state: next, personalFinance, message: 'ATM terminal status updated.' };
}

export function decommissionAtmTerminal(
  personalFinance: PersonalFinanceState,
  _banking: BankingState,
  state: DigitalBankingState,
  terminalId: string
): DigitalBankingCommandResult {
  const terminal = state.terminals.find((item) => item.id === terminalId);
  if (!terminal) return { ok: false, duplicate: false, state, personalFinance, message: 'ATM terminal not found.', reasonCode: 'ATM_NOT_FOUND' };
  if (terminal.decommissioned || terminal.lifecycleStage === 'DECOMMISSIONED') {
    return { ok: true, duplicate: true, state, personalFinance, message: 'ATM terminal is already decommissioned.' };
  }
  const next = {
    ...state,
    terminals: state.terminals.map((item) => item.id === terminal.id
      ? {
          ...item,
          status: 'OUT_OF_SERVICE' as const,
          decommissioned: true,
          lifecycleStage: 'DECOMMISSIONED' as const,
        }
      : item),
  };
  return { ok: true, duplicate: false, state: next, personalFinance, message: 'ATM terminal permanently decommissioned.' };
}

export function reconcileDigitalBanking(
  state: DigitalBankingState,
  banking: BankingState,
  personalFinance: PersonalFinanceState
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!state || state.version !== DIGITAL_BANKING_SCHEMA_VERSION ||
      !Array.isArray(state.cards) || !Array.isArray(state.authorizations) ||
      !Array.isArray(state.terminals) || !Array.isArray(state.atmTransactions) ||
      !Array.isArray(state.restockEvents) || !normalizedCashBreakdown(state.playerCashInventory)) return { ok: false, errors: ['invalid-digital-banking-state'] };
  if (state.cards.length > DIGITAL_BANKING_MAX_CARDS ||
      state.authorizations.length > DIGITAL_BANKING_MAX_AUTHORIZATIONS ||
      state.atmTransactions.length > DIGITAL_BANKING_MAX_ATM_TRANSACTIONS ||
      state.restockEvents.length > DIGITAL_BANKING_MAX_RESTOCK_EVENTS) errors.push('digital-banking-capacity-exceeded');
  const cardIds = new Set<string>();
  const cardTokens = new Set<string>();
  const cardSequences = new Set<number>();
  const cardRequestKeys = new Set<string>();
  let maxCardSequence = 0;
  for (const card of state.cards) {
    const account = bankAccountById(banking, card.accountId);
    if (!Number.isSafeInteger(card.sequence) || card.sequence < 1 || cardSequences.has(card.sequence) ||
        !card.id || cardIds.has(card.id) || !card.token || cardTokens.has(card.token) ||
        card.token !== 'BVDC-' + String(card.sequence).padStart(6, '0') ||
        card.id !== 'debit-card-' + String(card.sequence).padStart(6, '0') ||
        card.ownerId !== 'PLAYER' || !account || account.ledgerAccountCode !== card.ledgerAccountCode ||
        account.institutionId !== card.issuerId || card.requestKey.length === 0 ||
        cardRequestKeys.has(card.requestKey) || !['BV_SIM', 'GPN_SIM'].includes(card.scheme) ||
        !['VIRTUAL', 'PHYSICAL_SIM'].includes(card.type) ||
        !['ACTIVE', 'FROZEN', 'EXPIRED', 'CLOSED'].includes(card.status) ||
        !validTimestamp(card.issuedAt) || !validTimestamp(card.expiresAt) ||
        card.expiresAt <= card.issuedAt || !Number.isInteger(card.pinFailures) ||
        card.pinFailures < 0 || card.pinFailures > 2 ||
        !validPositiveUsd(card.maxSinglePurchaseUsd) || !validPositiveUsd(card.dailyPurchaseLimitUsd) ||
        card.maxSinglePurchaseUsd > card.dailyPurchaseLimitUsd ||
        (card.pinLockedUntil !== null && !validTimestamp(card.pinLockedUntil))) errors.push('invalid-card:' + card.id);
    if (card.status === 'ACTIVE' && account?.status !== 'ACTIVE') errors.push('active-card-on-inactive-account:' + card.id);
    cardIds.add(card.id);
    cardTokens.add(card.token);
    cardSequences.add(card.sequence);
    cardRequestKeys.add(card.requestKey);
    maxCardSequence = Math.max(maxCardSequence, card.sequence);
  }
  if (!Number.isSafeInteger(state.nextCardSequence) || state.nextCardSequence <= maxCardSequence) {
    errors.push('invalid-next-card-sequence');
  }
  const linkedAuthorizationHoldIds = new Set<string>();
  const authKeys = new Set<string>();
  const authIds = new Set<string>();
  const authSequences = new Set<number>();
  let maxAuthorizationSequence = 0;
  for (const auth of state.authorizations) {
    if (!Number.isSafeInteger(auth.sequence) || auth.sequence < 1 || authSequences.has(auth.sequence) ||
        !auth.id || auth.id !== 'card-auth-' + String(auth.sequence).padStart(8, '0') ||
        authIds.has(auth.id) || !auth.idempotencyKey || authKeys.has(auth.idempotencyKey) ||
        (auth.status !== 'DECLINED' && !cardIds.has(auth.cardId)) || !auth.merchantId || !isValidBN(auth.amount) || !gt(auth.amount, ZERO) ||
        !validTimestamp(auth.authorizedAt) || !validTimestamp(auth.expiresAt) || auth.expiresAt <= auth.authorizedAt ||
        !['AUTHORIZED', 'CAPTURED', 'REVERSED', 'EXPIRED', 'DECLINED'].includes(auth.status)) {
      errors.push('invalid-card-authorization:' + auth.id);
    }
    authIds.add(auth.id);
    authKeys.add(auth.idempotencyKey);
    authSequences.add(auth.sequence);
    maxAuthorizationSequence = Math.max(maxAuthorizationSequence, auth.sequence);
    const linkedCard = state.cards.find((card) => card.id === auth.cardId);
    if (auth.status !== 'DECLINED' &&
        (!linkedCard || linkedCard.accountId !== auth.accountId ||
         linkedCard.ledgerAccountCode !== bankAccountById(banking, auth.accountId)?.ledgerAccountCode)) {
      errors.push('authorization-card-account-mismatch:' + auth.id);
    }
    const hold = auth.holdId ? personalFinance.authorizationHolds.find((item) => item.id === auth.holdId) : undefined;
    if (hold) linkedAuthorizationHoldIds.add(hold.id);
    if (auth.status === 'AUTHORIZED') {
      if (!hold || hold.status !== 'ACTIVE' || hold.sourceReference !== auth.id ||
          hold.accountCode !== state.cards.find((card) => card.id === auth.cardId)?.ledgerAccountCode ||
          !eq(hold.amount, auth.amount) || auth.capturedTransactionId !== null ||
          auth.capturedAmount !== null || auth.capturedAt !== null || auth.captureIdempotencyKey !== null ||
          auth.declineReason !== null) errors.push('authorization-hold-mismatch:' + auth.id);
    } else if (auth.status === 'CAPTURED') {
      const captured = auth.capturedTransactionId
        ? personalFinance.transactions.find((item) => item.transactionId === auth.capturedTransactionId)
        : undefined;
      if (!hold || hold.status !== 'CAPTURED' || !captured ||
          captured.idempotencyKey !== auth.captureIdempotencyKey || captured.direction !== 'debit' ||
          captured.sourceType !== 'card-purchase' || captured.sourceReference !== auth.id ||
          !auth.capturedTransactionId || !auth.capturedAmount || !auth.capturedAt ||
          auth.capturedAt < auth.authorizedAt || auth.capturedAt >= auth.expiresAt ||
          !eq(captured.amount, auth.capturedAmount) || cmp(auth.capturedAmount, auth.amount) > 0 ||
          !eq(hold.amount, auth.amount) || auth.declineReason !== null) errors.push('authorization-capture-mismatch:' + auth.id);
    } else if (auth.status === 'REVERSED' || auth.status === 'EXPIRED') {
      if (!hold || hold.status !== (auth.status === 'REVERSED' ? 'RELEASED' : 'EXPIRED') ||
          !auth.captureIdempotencyKey || auth.capturedTransactionId !== null ||
          auth.capturedAmount !== null || auth.capturedAt !== null || auth.declineReason !== null) {
        errors.push('authorization-release-mismatch:' + auth.id);
      }
    } else if (auth.status === 'DECLINED' && (auth.holdId !== null || !auth.declineReason ||
        auth.capturedTransactionId !== null || auth.capturedAmount !== null || auth.capturedAt !== null ||
        auth.captureIdempotencyKey !== null)) {
      errors.push('declined-authorization-has-hold:' + auth.id);
    }
  }
  if (!Number.isSafeInteger(state.nextAuthorizationSequence) || state.nextAuthorizationSequence <= maxAuthorizationSequence) {
    errors.push('invalid-next-authorization-sequence');
  }

  const terminalIds = new Set<string>();
  const expectedInventories = new Map<string, Record<string, number>>();
  for (const terminal of state.terminals) {
    if (!terminal.id || terminalIds.has(terminal.id) || !terminal.displayName.trim() ||
        !terminal.locationLabel.trim() || !terminal.operatorId.trim() ||
        typeof terminal.depositEnabled !== 'boolean' || typeof terminal.withdrawalEnabled !== 'boolean' ||
        !['OPERATIONAL', 'OUT_OF_SERVICE'].includes(terminal.status) ||
        !Array.isArray(terminal.supportedSchemes) ||
        !terminal.supportedSchemes.every((scheme) => scheme === 'BV_SIM' || scheme === 'GPN_SIM') ||
        !validPositiveUsd(terminal.maxSingleWithdrawalUsd) ||
        !validPositiveUsd(terminal.maxSingleDepositUsd) ||
        !validPositiveUsd(terminal.maxDailyWithdrawalUsd) ||
        !validPositiveUsd(terminal.maxDailyDepositUsd) ||
        !['OWN_BANK_SIM', 'ATM_BERSAMA_SIM', 'PRIMA_SIM'].includes(terminal.networkId) ||
        (terminal.networkId === 'OWN_BANK_SIM' && terminal.acquirerInstitutionId !== null) ||
        (terminal.networkId !== 'OWN_BANK_SIM' &&
          (typeof terminal.acquirerInstitutionId !== 'string' ||
            !BANK_INSTITUTIONS.some((institution) => institution.id === terminal.acquirerInstitutionId))) ||
        !Number.isFinite(terminal.sharedNetworkFeeUsd) || terminal.sharedNetworkFeeUsd < 0 ||
        !Number.isFinite(terminal.withdrawalFeeUsd) || terminal.withdrawalFeeUsd < 0 ||
        !normalizedCashBreakdown(terminal.openingCashInventory) ||
        !normalizedCashBreakdown(terminal.cashInventory)) errors.push('invalid-atm-terminal:' + terminal.id);
    terminalIds.add(terminal.id);
    expectedInventories.set(terminal.id, copyInventory(terminal.openingCashInventory));
  }
  const restockIds = new Set<string>();
  const restockKeys = new Set<string>();
  for (const restock of state.restockEvents) {
    if (!restock.id || restock.id !== 'atm-restock:' + encodeURIComponent(restock.idempotencyKey) ||
        restockIds.has(restock.id) || !restock.idempotencyKey || restockKeys.has(restock.idempotencyKey) ||
        !terminalIds.has(restock.terminalId) ||
        !validTimestamp(restock.performedAt) || restock.source !== 'NETWORK_VAULT' ||
        !normalizedCashBreakdown(restock.cashBreakdown)) {
      errors.push('invalid-atm-restock:' + restock.id);
      continue;
    }
    restockIds.add(restock.id);
    restockKeys.add(restock.idempotencyKey);
    const expected = expectedInventories.get(restock.terminalId)!;
    const next = applyInventoryDelta(expected, restock.cashBreakdown, 1);
    if (!next) errors.push('invalid-atm-restock-inventory:' + restock.id);
    else expectedInventories.set(restock.terminalId, next);
  }
  const atmKeys = new Set<string>();
  const atmIds = new Set<string>();
  let expectedPlayerCashInventory = emptyCashInventory();
  for (const tx of state.atmTransactions) {
    if (!tx.id || tx.id !== 'atm-tx:' + encodeURIComponent(tx.idempotencyKey) ||
        atmIds.has(tx.id) || !tx.idempotencyKey || atmKeys.has(tx.idempotencyKey) ||
        (tx.status === 'COMPLETED' && !terminalIds.has(tx.terminalId)) || !['WITHDRAWAL', 'DEPOSIT'].includes(tx.kind) ||
        !['COMPLETED', 'DECLINED'].includes(tx.status) ||
        !validPositiveUsd(tx.amountUsd) || !validTimestamp(tx.performedAt) ||
        !tx.cardId || !normalizedCashBreakdown(tx.cashBreakdown)) errors.push('invalid-atm-transaction:' + tx.id);
    atmIds.add(tx.id);
    atmKeys.add(tx.idempotencyKey);
    if (tx.status === 'DECLINED') {
      if (tx.accountId !== null || tx.authorizationHoldId !== null || tx.personalTransactionId !== null || tx.feeTransactionId !== null ||
          tx.feeUsd !== 0 || !tx.declineReason || Object.values(tx.cashBreakdown).some((count) => count !== 0)) {
        errors.push('declined-atm-transaction-mutated-assets:' + tx.id);
      }
      continue;
    }
    const terminal = state.terminals.find((item) => item.id === tx.terminalId);
    const card = state.cards.find((item) => item.id === tx.cardId);
    const account = card ? accountForCard(banking, card) : undefined;
    const posting = tx.personalTransactionId
      ? personalFinance.transactions.find((item) => item.transactionId === tx.personalTransactionId)
      : undefined;
    const authorizationHold = tx.authorizationHoldId
      ? personalFinance.authorizationHolds.find((item) => item.id === tx.authorizationHoldId)
      : undefined;
    if (authorizationHold) linkedAuthorizationHoldIds.add(authorizationHold.id);
    const expectedSource = tx.kind === 'WITHDRAWAL' ? account?.ledgerAccountCode : PLAYER_CASH_ON_HAND_ACCOUNT;
    const expectedDestination = tx.kind === 'WITHDRAWAL' ? PLAYER_CASH_ON_HAND_ACCOUNT : account?.ledgerAccountCode;
    const expectedHeldAmount = fromNumber(tx.amountUsd + (tx.kind === 'WITHDRAWAL' ? tx.feeUsd : 0));
    const expectedFee = terminal && account && tx.kind === 'WITHDRAWAL' &&
      tx.status === 'COMPLETED'
      ? getAtmWithdrawalFeeUsd(terminal, account)
      : 0;
    if (!terminal || !account || account.id !== tx.accountId || !posting || tx.declineReason !== null ||
        Math.abs(tx.feeUsd - expectedFee) > 1e-7 ||
        !authorizationHold || authorizationHold.status !== 'CAPTURED' ||
        authorizationHold.sourceReference !== tx.idempotencyKey ||
        authorizationHold.accountCode !== expectedSource ||
        authorizationHold.capturedTransactionId !== posting.transactionId ||
        !eq(authorizationHold.amount, expectedHeldAmount) ||
        authorizationHold.resolutionIdempotencyKey !== posting.idempotencyKey ||
        authorizationHold.resolvedAt !== tx.performedAt || posting.postedAt !== tx.performedAt ||
        posting.sourceType !== (tx.kind === 'WITHDRAWAL' ? 'atm-withdrawal' : 'atm-deposit') ||
        posting.direction !== 'transfer' || posting.accountCode !== expectedSource ||
        posting.destinationAccountCode !== expectedDestination ||
        !eq(posting.amount, fromNumber(tx.amountUsd)) ||
        Math.abs(cashBreakdownValueCents(tx.cashBreakdown) / 100 - tx.amountUsd) > 1e-7) {
      errors.push('atm-transaction-ledger-mismatch:' + tx.id);
      continue;
    }
    if (tx.feeUsd > 0) {
      const fee = tx.feeTransactionId
        ? personalFinance.transactions.find((item) => item.transactionId === tx.feeTransactionId)
        : undefined;
      if (tx.kind !== 'WITHDRAWAL' || !fee || fee.sourceType !== 'atm-fee' ||
          fee.accountCode !== account.ledgerAccountCode || !eq(fee.amount, fromNumber(tx.feeUsd))) {
        errors.push('atm-fee-ledger-mismatch:' + tx.id);
      }
    } else if (tx.feeTransactionId !== null) {
      errors.push('unexpected-atm-fee-reference:' + tx.id);
    }
    const expected = expectedInventories.get(tx.terminalId)!;
    const next = applyInventoryDelta(expected, tx.cashBreakdown, tx.kind === 'DEPOSIT' ? 1 : -1);
    if (!next) errors.push('atm-inventory-overdraw:' + tx.id);
    else expectedInventories.set(tx.terminalId, next);
    const nextPlayerCash = applyInventoryDelta(expectedPlayerCashInventory, tx.cashBreakdown, tx.kind === 'WITHDRAWAL' ? 1 : -1);
    if (!nextPlayerCash) errors.push('player-cash-denomination-overdraw:' + tx.id);
    else expectedPlayerCashInventory = nextPlayerCash;
  }
  for (const terminal of state.terminals) {
    const expected = expectedInventories.get(terminal.id);
    if (!expected || !sameCashBreakdown(expected, terminal.cashInventory)) {
      errors.push('atm-inventory-reconciliation-mismatch:' + terminal.id);
    }
  }
  if (!sameCashBreakdown(expectedPlayerCashInventory, state.playerCashInventory)) {
    errors.push('player-cash-denomination-reconciliation-mismatch');
  }
  const playerCashAmount = fromNumber(cashBreakdownValueCents(state.playerCashInventory) / 100);
  if (!eq(getPersonalAccountBalance(personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT), playerCashAmount)) {
    errors.push('player-cash-ledger-reconciliation-mismatch');
  }
  for (const hold of personalFinance.authorizationHolds) {
    const isCardHold = hold.idempotencyKey.startsWith('card-auth-hold:');
    const isAtmHold = hold.idempotencyKey.startsWith('atm-auth-hold:');
    if ((isCardHold || isAtmHold) && !linkedAuthorizationHoldIds.has(hold.id)) {
      errors.push('orphan-digital-authorization-hold:' + hold.id);
    }
  }
  return { ok: errors.length === 0, errors };
}

export function serializeDigitalBankingState(state: DigitalBankingState): SerializedDigitalBankingState {
  return {
    ...state,
    cards: state.cards.map((card) => ({ ...card })),
    authorizations: state.authorizations.map((authorization) => ({
      ...authorization,
      amount: serializeBN(authorization.amount),
      capturedAmount: authorization.capturedAmount ? serializeBN(authorization.capturedAmount) : null,
    })),
    terminals: state.terminals.map((terminal) => ({
      ...terminal,
      supportedSchemes: [...terminal.supportedSchemes],
      openingCashInventory: { ...terminal.openingCashInventory },
      cashInventory: { ...terminal.cashInventory },
    })),
    atmTransactions: state.atmTransactions.map((transaction) => ({
      ...transaction,
      cashBreakdown: { ...transaction.cashBreakdown },
    })),
    restockEvents: state.restockEvents.map((event) => ({
      ...event,
      cashBreakdown: { ...event.cashBreakdown },
    })),
    playerCashInventory: { ...state.playerCashInventory },
  };
}

export function deserializeDigitalBankingState(raw: unknown): DigitalBankingState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const sourceVersion = Number(value.version);
  if (![1, DIGITAL_BANKING_SCHEMA_VERSION].includes(sourceVersion) ||
      !Array.isArray(value.cards) || !Array.isArray(value.authorizations) ||
      !Array.isArray(value.terminals) || !Array.isArray(value.atmTransactions) ||
      !Array.isArray(value.restockEvents) ||
      !normalizedCashBreakdown(value.playerCashInventory as Record<string, number>) ||
      !Number.isInteger(value.nextCardSequence) || Number(value.nextCardSequence) < 1 ||
      !Number.isInteger(value.nextAuthorizationSequence) || Number(value.nextAuthorizationSequence) < 1 ||
      value.cards.length > DIGITAL_BANKING_MAX_CARDS ||
      value.authorizations.length > DIGITAL_BANKING_MAX_AUTHORIZATIONS ||
      value.atmTransactions.length > DIGITAL_BANKING_MAX_ATM_TRANSACTIONS ||
      value.restockEvents.length > DIGITAL_BANKING_MAX_RESTOCK_EVENTS) return null;
  const cards: DebitCard[] = [];
  for (const rawCard of value.cards) {
    if (!rawCard || typeof rawCard !== 'object') return null;
    const card = rawCard as Record<string, unknown>;
    if (typeof card.id !== 'string' || typeof card.sequence !== 'number' ||
        typeof card.token !== 'string' || typeof card.requestKey !== 'string' ||
        card.ownerId !== 'PLAYER' || typeof card.accountId !== 'string' ||
        typeof card.ledgerAccountCode !== 'string' || typeof card.issuerId !== 'string' ||
        typeof card.scheme !== 'string' || typeof card.type !== 'string' ||
        typeof card.status !== 'string' || !Number.isFinite(Number(card.issuedAt)) ||
        !Number.isFinite(Number(card.expiresAt)) ||
        (card.pinVerifierHash !== null && typeof card.pinVerifierHash !== 'string') ||
        typeof card.pinFailures !== 'number' ||
        (card.pinLockedUntil !== null && typeof card.pinLockedUntil !== 'number') ||
        typeof card.maxSinglePurchaseUsd !== 'number' || typeof card.dailyPurchaseLimitUsd !== 'number') return null;
    cards.push(card as unknown as DebitCard);
  }
  const authorizations: CardAuthorization[] = [];
  for (const rawAuth of value.authorizations) {
    if (!rawAuth || typeof rawAuth !== 'object') return null;
    const auth = rawAuth as Record<string, unknown>;
    const amount = deserializeBN(auth.amount, ZERO);
    const capturedAmount = auth.capturedAmount === null || auth.capturedAmount === undefined
      ? null
      : deserializeBN(auth.capturedAmount, ZERO);
    if (typeof auth.id !== 'string' || typeof auth.sequence !== 'number' ||
        typeof auth.idempotencyKey !== 'string' || typeof auth.cardId !== 'string' ||
        typeof auth.accountId !== 'string' || typeof auth.merchantId !== 'string' ||
        !isValidBN(amount) || !gt(amount, ZERO) ||
        !Number.isFinite(Number(auth.authorizedAt)) || !Number.isFinite(Number(auth.expiresAt)) ||
        typeof auth.status !== 'string' ||
        (auth.holdId !== null && typeof auth.holdId !== 'string') ||
        (auth.declineReason !== null && typeof auth.declineReason !== 'string') ||
        (auth.captureIdempotencyKey !== null && typeof auth.captureIdempotencyKey !== 'string') ||
        (auth.capturedTransactionId !== null && typeof auth.capturedTransactionId !== 'string') ||
        (capturedAmount !== null && (!isValidBN(capturedAmount) || !gt(capturedAmount, ZERO))) ||
        (auth.capturedAt !== null && typeof auth.capturedAt !== 'number')) return null;
    authorizations.push({
      ...(auth as unknown as CardAuthorization),
      amount,
      capturedAmount,
    });
  }
  const terminals: AtmTerminal[] = [];
  for (const rawTerminal of value.terminals) {
    if (!rawTerminal || typeof rawTerminal !== 'object') return null;
    const terminal = rawTerminal as Record<string, unknown>;
    if (typeof terminal.id !== 'string' || typeof terminal.displayName !== 'string' ||
        typeof terminal.locationLabel !== 'string' || typeof terminal.operatorId !== 'string' ||
        typeof terminal.status !== 'string' || !Array.isArray(terminal.supportedSchemes) ||
        typeof terminal.depositEnabled !== 'boolean' || typeof terminal.withdrawalEnabled !== 'boolean' ||
        typeof terminal.withdrawalFeeUsd !== 'number' || typeof terminal.maxSingleWithdrawalUsd !== 'number' ||
        typeof terminal.maxSingleDepositUsd !== 'number' ||
        typeof terminal.maxDailyWithdrawalUsd !== 'number' || typeof terminal.maxDailyDepositUsd !== 'number' ||
        (sourceVersion >= 2 && (typeof terminal.networkId !== 'string' ||
          (terminal.acquirerInstitutionId !== null && typeof terminal.acquirerInstitutionId !== 'string') ||
          typeof terminal.sharedNetworkFeeUsd !== 'number')) ||
        !normalizedCashBreakdown(terminal.openingCashInventory as Record<string, number>) ||
        !normalizedCashBreakdown(terminal.cashInventory as Record<string, number>)) return null;
    terminals.push({
      ...(terminal as unknown as AtmTerminal),
      networkId: (typeof terminal.networkId === 'string' ? terminal.networkId : 'OWN_BANK_SIM') as AtmNetworkId,
      acquirerInstitutionId: typeof terminal.acquirerInstitutionId === 'string' ? terminal.acquirerInstitutionId : null,
      sharedNetworkFeeUsd: typeof terminal.sharedNetworkFeeUsd === 'number' ? terminal.sharedNetworkFeeUsd : 0,
      supportedSchemes: terminal.supportedSchemes as CardScheme[],
      openingCashInventory: normalizedCashBreakdown(terminal.openingCashInventory as Record<string, number>)!,
      cashInventory: normalizedCashBreakdown(terminal.cashInventory as Record<string, number>)!,
    });
  }
  const atmTransactions: AtmTransaction[] = [];
  for (const rawTx of value.atmTransactions) {
    if (!rawTx || typeof rawTx !== 'object') return null;
    const tx = rawTx as Record<string, unknown>;
    const cashBreakdown = normalizedCashBreakdown(tx.cashBreakdown as Record<string, number>);
    if (typeof tx.id !== 'string' || typeof tx.idempotencyKey !== 'string' ||
        typeof tx.terminalId !== 'string' || typeof tx.kind !== 'string' ||
        typeof tx.status !== 'string' || typeof tx.cardId !== 'string' ||
        (tx.accountId !== null && typeof tx.accountId !== 'string') ||
        typeof tx.amountUsd !== 'number' || typeof tx.feeUsd !== 'number' ||
        !cashBreakdown || typeof tx.performedAt !== 'number' ||
        (tx.authorizationHoldId !== undefined && tx.authorizationHoldId !== null && typeof tx.authorizationHoldId !== 'string') ||
        (tx.personalTransactionId !== null && typeof tx.personalTransactionId !== 'string') ||
        (tx.feeTransactionId !== null && typeof tx.feeTransactionId !== 'string') ||
        (tx.declineReason !== null && typeof tx.declineReason !== 'string')) return null;
    atmTransactions.push({
      ...(tx as unknown as AtmTransaction),
      authorizationHoldId: typeof tx.authorizationHoldId === 'string' ? tx.authorizationHoldId : null,
      cashBreakdown,
    });
  }
  const restockEvents: AtmRestockEvent[] = [];
  for (const rawEvent of value.restockEvents) {
    if (!rawEvent || typeof rawEvent !== 'object') return null;
    const event = rawEvent as Record<string, unknown>;
    const cashBreakdown = normalizedCashBreakdown(event.cashBreakdown as Record<string, number>);
    if (typeof event.id !== 'string' || typeof event.idempotencyKey !== 'string' ||
        typeof event.terminalId !== 'string' || !cashBreakdown ||
        typeof event.performedAt !== 'number' || event.source !== 'NETWORK_VAULT') return null;
    restockEvents.push({ ...(event as unknown as AtmRestockEvent), cashBreakdown });
  }
  const restoredTerminals = sourceVersion === 1
    ? [...terminals, ...createSharedNetworkAtmTerminals().filter((item) =>
        !terminals.some((existing) => existing.id === item.id))]
    : terminals;
  const restored: DigitalBankingState = {
    version: DIGITAL_BANKING_SCHEMA_VERSION,
    cards,
    authorizations,
    terminals: restoredTerminals,
    atmTransactions,
    restockEvents,
    playerCashInventory: normalizedCashBreakdown(value.playerCashInventory as Record<string, number>)!,
    nextCardSequence: Number(value.nextCardSequence),
    nextAuthorizationSequence: Number(value.nextAuthorizationSequence),
  };
  if (cards.some((card) => !Number.isInteger(card.sequence) || card.sequence < 1) ||
      authorizations.some((auth) => !Number.isInteger(auth.sequence) || auth.sequence < 1)) return null;
  return restored;
}
