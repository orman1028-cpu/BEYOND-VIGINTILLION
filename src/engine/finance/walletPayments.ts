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
  BANK_INSTITUTIONS,
  type BankAccount,
  type BankingState,
} from './banking';
import {
  capturePersonalAuthorizationHold,
  getPersonalAccountAvailableBalance,
  getPersonalAccountBalance,
  postPersonalCredit,
  postPersonalDebit,
  reconcilePersonalFinance,
  releasePersonalAuthorizationHold,
  reservePersonalAuthorizationHold,
  transferPersonalFunds,
  type PersonalFinanceState,
} from './core';
import type { WorldInfrastructureContext } from '../causal/types';

export const WALLET_PAYMENTS_SCHEMA_VERSION = 1 as const;
export const WALLET_PAYMENTS_MAX_MOVEMENTS = 5000;
export const WALLET_PAYMENTS_MAX_TRANSFERS = 5000;
export const WALLET_PAYMENTS_MAX_PAYMENTS = 10_000;
export const WALLET_PAYMENTS_MAX_BATCHES = 3000;
export const WALLET_PAYMENTS_MAX_REFUNDS = 10_000;
export const WALLET_PAYMENTS_MAX_QR_CODES = 10_000;
export const WALLET_PAYMENT_SIMULATION_NOTICE =
  'BV Wallet Services and BV-QR are fictional in-game features. BV Wallet is e-money, not a bank, and moves only your own game balances.';

export const SIMULATED_WALLET_PROVIDER_ID = 'dana-sim' as const;
export const SIMULATED_WALLET_ACCOUNT_ID = 'wallet-dana-player' as const;
export const SIMULATED_WALLET_LEDGER_ACCOUNT = 'PLAYER.WALLET.DANA' as const;

export type WalletAccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
export type WalletMovementType = 'TOP_UP' | 'CASH_OUT';
export type WalletTransferStatus = 'SUBMITTED' | 'SETTLED' | 'CANCELLED';
export type WalletPaymentSourceKind = 'BANK' | 'WALLET';
export type WalletQrMode = 'MPM_STATIC' | 'MPM_DYNAMIC';
export type WalletQrStatus = 'ACTIVE' | 'RESERVED' | 'CONSUMED' | 'EXPIRED';
export type MerchantStatus = 'PENDING_REVIEW' | 'ACTIVE' | 'SUSPENDED' | 'CLOSED';
export type WalletPaymentStatus =
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'SETTLED'
  | 'CANCELLED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';
export type MerchantSettlementBatchStatus = 'READY' | 'SETTLED' | 'EXCEPTION';

export interface WalletProvider {
  id: string;
  displayName: string;
  providerType: 'E_MONEY_SIM';
  currency: 'USD';
  status: 'ACTIVE' | 'SUSPENDED';
  simulationOnly: true;
  supportsQrMode: WalletQrMode[];
  maximumSingleTopUpUsd: number;
  maximumDailyTopUpUsd: number;
  maximumSingleCashOutUsd: number;
  maximumDailyCashOutUsd: number;
  maximumSingleTransferUsd: number;
  maximumDailyTransferUsd: number;
  maximumSinglePaymentUsd: number;
  maximumDailyPaymentUsd: number;
  walletTransferFeeUsd: number;
  simulationPolicyVersion: 1;
}

export interface WalletAccount {
  id: string;
  ownerId: 'PLAYER';
  providerId: string;
  providerNameSnapshot: string;
  displayName: string;
  ledgerAccountCode: string;
  virtualWalletId: string;
  currency: 'USD';
  status: WalletAccountStatus;
  openedAt: number;
  closedAt: number | null;
}

export interface WalletContact {
  id: string;
  providerId: string;
  displayName: string;
  maskedWalletId: string;
  status: 'ACTIVE' | 'BLOCKED';
  simulationOnly: true;
}

export interface WalletMovement {
  id: string;
  idempotencyKey: string;
  type: WalletMovementType;
  bankAccountId: string;
  walletAccountId: string;
  amount: BigNum;
  transactionId: string;
  postedAt: number;
}

export interface WalletTransfer {
  id: string;
  idempotencyKey: string;
  walletAccountId: string;
  contactId: string;
  principalAmount: BigNum;
  feeAmount: BigNum;
  reservedAmount: BigNum;
  holdId: string;
  status: WalletTransferStatus;
  submittedAt: number;
  settledAt: number | null;
  transactionId: string | null;
  feeTransactionId: string | null;
}

export interface WalletMerchant {
  id: string;
  displayName: string;
  category: string;
  acquirerProviderId: string;
  settlementAccountCode: string;
  status: MerchantStatus;
  merchantFeeBps: number;
  fixedFeeUsd: number;
  settlementDelayMs: number;
  feePolicyVersion: 1;
  createdAt: number;
  approvedAt: number | null;
}

export interface WalletQrCode {
  id: string;
  code: string;
  merchantId: string;
  mode: WalletQrMode;
  amount: BigNum | null;
  status: WalletQrStatus;
  createdAt: number;
  expiresAt: number | null;
  reservedByInstructionId: string | null;
  consumedByInstructionId: string | null;
}

export interface WalletPaymentInstruction {
  id: string;
  idempotencyKey: string;
  qrCodeId: string;
  merchantId: string;
  sourceKind: WalletPaymentSourceKind;
  sourceId: string;
  sourceAccountCode: string;
  principalAmount: BigNum;
  merchantFeeAmount: BigNum;
  holdId: string;
  status: WalletPaymentStatus;
  initiatedAt: number;
  capturedAt: number | null;
  clearingBatchId: string | null;
  transactionId: string | null;
  refundedAmount: BigNum;
  feePolicyVersion: 1;
}

export interface MerchantSettlementBatch {
  id: string;
  idempotencyKey: string;
  merchantId: string;
  paymentIds: string[];
  grossAmount: BigNum;
  merchantFeeAmount: BigNum;
  merchantNetAmount: BigNum;
  createdAt: number;
  settlementDueAt: number;
  settledAt: number | null;
  status: MerchantSettlementBatchStatus;
  failureCode: string | null;
}

export interface WalletPaymentRefund {
  id: string;
  idempotencyKey: string;
  paymentInstructionId: string;
  amount: BigNum;
  sourceAccountCode: string;
  transactionId: string;
  refundedAt: number;
}

export interface WalletPaymentsState {
  version: typeof WALLET_PAYMENTS_SCHEMA_VERSION;
  providers: WalletProvider[];
  walletAccounts: WalletAccount[];
  contacts: WalletContact[];
  movements: WalletMovement[];
  walletTransfers: WalletTransfer[];
  merchants: WalletMerchant[];
  qrCodes: WalletQrCode[];
  paymentInstructions: WalletPaymentInstruction[];
  settlementBatches: MerchantSettlementBatch[];
  refunds: WalletPaymentRefund[];
  nextSequence: number;
}

export interface SerializedWalletMovement extends Omit<WalletMovement, 'amount'> {
  amount: SerializedBigNum;
}

export interface SerializedWalletTransfer extends Omit<
  WalletTransfer,
  'principalAmount' | 'feeAmount' | 'reservedAmount'
> {
  principalAmount: SerializedBigNum;
  feeAmount: SerializedBigNum;
  reservedAmount: SerializedBigNum;
}

export interface SerializedWalletQrCode extends Omit<WalletQrCode, 'amount'> {
  amount: SerializedBigNum | null;
}

export interface SerializedWalletPaymentInstruction extends Omit<
  WalletPaymentInstruction,
  'principalAmount' | 'merchantFeeAmount' | 'refundedAmount'
> {
  principalAmount: SerializedBigNum;
  merchantFeeAmount: SerializedBigNum;
  refundedAmount: SerializedBigNum;
}

export interface SerializedMerchantSettlementBatch extends Omit<
  MerchantSettlementBatch,
  'grossAmount' | 'merchantFeeAmount' | 'merchantNetAmount'
> {
  grossAmount: SerializedBigNum;
  merchantFeeAmount: SerializedBigNum;
  merchantNetAmount: SerializedBigNum;
}

export interface SerializedWalletPaymentRefund extends Omit<WalletPaymentRefund, 'amount'> {
  amount: SerializedBigNum;
}

export interface SerializedWalletPaymentsState extends Omit<
  WalletPaymentsState,
  'movements' | 'walletTransfers' | 'qrCodes' | 'paymentInstructions' | 'settlementBatches' | 'refunds'
> {
  movements: SerializedWalletMovement[];
  walletTransfers: SerializedWalletTransfer[];
  qrCodes: SerializedWalletQrCode[];
  paymentInstructions: SerializedWalletPaymentInstruction[];
  settlementBatches: SerializedMerchantSettlementBatch[];
  refunds: SerializedWalletPaymentRefund[];
}

export interface WalletPaymentCommandResult {
  ok: boolean;
  duplicate: boolean;
  state: WalletPaymentsState;
  personalFinance: PersonalFinanceState;
  banking: BankingState;
  message: string;
  reasonCode?: string;
  movement?: WalletMovement;
  walletTransfer?: WalletTransfer;
  payment?: WalletPaymentInstruction;
  batch?: MerchantSettlementBatch;
  refund?: WalletPaymentRefund;
  qrCode?: WalletQrCode;
  merchant?: WalletMerchant;
}

const providerSeed: readonly WalletProvider[] = [
  {
    id: SIMULATED_WALLET_PROVIDER_ID,
    displayName: 'BV Wallet Services',
    providerType: 'E_MONEY_SIM',
    currency: 'USD',
    status: 'ACTIVE',
    simulationOnly: true,
    supportsQrMode: ['MPM_STATIC', 'MPM_DYNAMIC'],
    maximumSingleTopUpUsd: 10_000,
    maximumDailyTopUpUsd: 25_000,
    maximumSingleCashOutUsd: 10_000,
    maximumDailyCashOutUsd: 25_000,
    maximumSingleTransferUsd: 5_000,
    maximumDailyTransferUsd: 10_000,
    maximumSinglePaymentUsd: 10_000,
    maximumDailyPaymentUsd: 25_000,
    walletTransferFeeUsd: 0.10,
    simulationPolicyVersion: 1,
  },
];

const merchantSeed: readonly Omit<WalletMerchant, 'createdAt' | 'approvedAt'>[] = [
  {
    id: 'bv-market',
    displayName: 'BV Market',
    category: 'Grocery & Daily Needs',
    acquirerProviderId: SIMULATED_WALLET_PROVIDER_ID,
    settlementAccountCode: 'MERCHANT.SETTLEMENT.BV-MARKET',
    status: 'ACTIVE',
    merchantFeeBps: 150,
    fixedFeeUsd: 0.05,
    settlementDelayMs: 0,
    feePolicyVersion: 1,
  },
  {
    id: 'sambelia-cafe',
    displayName: 'Harbour Bistro',
    category: 'Food & Beverage',
    acquirerProviderId: SIMULATED_WALLET_PROVIDER_ID,
    settlementAccountCode: 'MERCHANT.SETTLEMENT.SAMBELIA-CAFE',
    status: 'ACTIVE',
    merchantFeeBps: 125,
    fixedFeeUsd: 0.05,
    settlementDelayMs: 0,
    feePolicyVersion: 1,
  },
  {
    id: 'pixel-supply',
    displayName: 'Pixel Supply',
    category: 'Electronics & Digital Goods',
    acquirerProviderId: SIMULATED_WALLET_PROVIDER_ID,
    settlementAccountCode: 'MERCHANT.SETTLEMENT.PIXEL-SUPPLY',
    status: 'ACTIVE',
    merchantFeeBps: 175,
    fixedFeeUsd: 0.10,
    settlementDelayMs: 0,
    feePolicyVersion: 1,
  },
];

const contactSeed: readonly WalletContact[] = [
  {
    id: 'contact-alba',
    providerId: SIMULATED_WALLET_PROVIDER_ID,
    displayName: 'Alice Carter',
    maskedWalletId: '•••• 2048',
    status: 'ACTIVE',
    simulationOnly: true,
  },
  {
    id: 'contact-rio',
    providerId: SIMULATED_WALLET_PROVIDER_ID,
    displayName: 'Ryan Brooks',
    maskedWalletId: '•••• 7319',
    status: 'ACTIVE',
    simulationOnly: true,
  },
];

function validTimestamp(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function validMoney(value: BigNum, allowZero = false): boolean {
  if (!isValidBN(value) || (allowZero ? cmp(value, ZERO) < 0 : !gt(value, ZERO))) return false;
  const numeric = toNumberClamped(value);
  return Number.isFinite(numeric) && Math.abs(numeric * 100 - Math.round(numeric * 100)) < 1e-7;
}

function cents(value: number): number {
  return Math.round(value * 100) / 100;
}

function amountFromUsd(value: number): BigNum {
  return fromNumber(cents(value));
}

function fail(
  state: WalletPaymentsState,
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  message: string,
  reasonCode?: string
): WalletPaymentCommandResult {
  return { ok: false, duplicate: false, state, personalFinance, banking, message, ...(reasonCode ? { reasonCode } : {}) };
}

function succeed(
  state: WalletPaymentsState,
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  message: string,
  extras: Partial<Pick<WalletPaymentCommandResult,
    'duplicate' | 'movement' | 'walletTransfer' | 'payment' | 'batch' | 'refund' | 'qrCode' | 'merchant' | 'reasonCode'
  >> = {}
): WalletPaymentCommandResult {
  return { ok: true, duplicate: Boolean(extras.duplicate), state, personalFinance, banking, message, ...extras };
}

function providerById(state: WalletPaymentsState, id: string): WalletProvider | undefined {
  return state.providers.find((provider) => provider.id === id);
}

function walletById(state: WalletPaymentsState, id: string): WalletAccount | undefined {
  return state.walletAccounts.find((wallet) => wallet.id === id);
}

function merchantById(state: WalletPaymentsState, id: string): WalletMerchant | undefined {
  return state.merchants.find((merchant) => merchant.id === id);
}

function bankById(banking: BankingState, id: string): BankAccount | undefined {
  return banking.accounts.find((account) => account.id === id);
}

function accountAvailable(finance: PersonalFinanceState, accountCode: string): BigNum {
  return getPersonalAccountAvailableBalance(finance, accountCode);
}

function calculateMerchantFee(amount: BigNum, merchant: WalletMerchant): BigNum {
  const principal = toNumberClamped(amount);
  const fee = cents((principal * merchant.merchantFeeBps) / 10_000 + merchant.fixedFeeUsd);
  return amountFromUsd(Math.min(principal, Math.max(0, fee)));
}

function movementId(key: string): string {
  return 'wallet-move:' + encodeURIComponent(key);
}

function transferId(key: string): string {
  return 'wallet-transfer:' + encodeURIComponent(key);
}

function paymentId(key: string): string {
  return 'wallet-payment:' + encodeURIComponent(key);
}

function batchId(key: string): string {
  return 'merchant-batch:' + encodeURIComponent(key);
}

function qrId(key: string): string {
  return 'bvqr:' + encodeURIComponent(key);
}

function refundId(key: string): string {
  return 'merchant-refund:' + encodeURIComponent(key);
}

function initialQr(merchantId: string, code: string, createdAt: number): WalletQrCode {
  return {
    id: qrId('static:' + merchantId),
    code,
    merchantId,
    mode: 'MPM_STATIC',
    amount: null,
    status: 'ACTIVE',
    createdAt,
    expiresAt: null,
    reservedByInstructionId: null,
    consumedByInstructionId: null,
  };
}

export function createInitialWalletPaymentsState(createdAt = 0): WalletPaymentsState {
  return {
    version: WALLET_PAYMENTS_SCHEMA_VERSION,
    providers: providerSeed.map((provider) => ({ ...provider, supportsQrMode: [...provider.supportsQrMode] })),
    walletAccounts: [{
      id: SIMULATED_WALLET_ACCOUNT_ID,
      ownerId: 'PLAYER',
      providerId: SIMULATED_WALLET_PROVIDER_ID,
      providerNameSnapshot: 'BV Wallet Services',
      displayName: 'BV Wallet',
      ledgerAccountCode: SIMULATED_WALLET_LEDGER_ACCOUNT,
      virtualWalletId: 'BV-WAL-0001',
      currency: 'USD',
      status: 'ACTIVE',
      openedAt: Math.floor(Math.max(0, createdAt)),
      closedAt: null,
    }],
    contacts: contactSeed.map((contact) => ({ ...contact })),
    movements: [],
    walletTransfers: [],
    merchants: merchantSeed.map((merchant) => ({
      ...merchant,
      createdAt: Math.floor(Math.max(0, createdAt)),
      approvedAt: Math.floor(Math.max(0, createdAt)),
    })),
    qrCodes: [
      initialQr('bv-market', 'BVQR-STATIC-BVMARKET-01', createdAt),
      initialQr('sambelia-cafe', 'BVQR-STATIC-SAMBELIA-01', createdAt),
      initialQr('pixel-supply', 'BVQR-STATIC-PIXELSUPPLY-01', createdAt),
    ],
    paymentInstructions: [],
    settlementBatches: [],
    refunds: [],
    nextSequence: 1,
  };
}

export function getWalletBalance(
  personalFinance: PersonalFinanceState,
  wallet: WalletAccount
): BigNum {
  return getPersonalAccountBalance(personalFinance, wallet.ledgerAccountCode);
}

export function getWalletAvailableBalance(
  personalFinance: PersonalFinanceState,
  wallet: WalletAccount
): BigNum {
  return getPersonalAccountAvailableBalance(personalFinance, wallet.ledgerAccountCode);
}

export function getWalletContactReceivedTotal(
  state: WalletPaymentsState,
  contactId: string
): BigNum {
  return state.walletTransfers.reduce((total, transfer) =>
    transfer.contactId === contactId && transfer.status === 'SETTLED'
      ? add(total, transfer.principalAmount)
      : total, ZERO);
}

export function getMerchantSettlementSummary(
  state: WalletPaymentsState,
  merchantId: string
): { gross: BigNum; fees: BigNum; net: BigNum; refunded: BigNum; batchCount: number } {
  const settled = state.settlementBatches.filter((batch) =>
    batch.merchantId === merchantId && batch.status === 'SETTLED');
  const gross = settled.reduce((sum, batch) => add(sum, batch.grossAmount), ZERO);
  const fees = settled.reduce((sum, batch) => add(sum, batch.merchantFeeAmount), ZERO);
  const refunded = state.refunds.reduce((sum, refund) => {
    const payment = state.paymentInstructions.find((item) => item.id === refund.paymentInstructionId);
    return payment?.merchantId === merchantId ? add(sum, refund.amount) : sum;
  }, ZERO);
  return { gross, fees, net: sub(sub(gross, fees), refunded), refunded, batchCount: settled.length };
}

export function reconcileWalletPayments(
  state: WalletPaymentsState,
  personalFinance: PersonalFinanceState,
  banking: BankingState
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!state || state.version !== WALLET_PAYMENTS_SCHEMA_VERSION ||
      !Array.isArray(state.providers) || !Array.isArray(state.walletAccounts) ||
      !Array.isArray(state.contacts) || !Array.isArray(state.movements) ||
      !Array.isArray(state.walletTransfers) || !Array.isArray(state.merchants) ||
      !Array.isArray(state.qrCodes) || !Array.isArray(state.paymentInstructions) ||
      !Array.isArray(state.settlementBatches) || !Array.isArray(state.refunds)) {
    return { ok: false, errors: ['invalid-wallet-payments-state'] };
  }
  if (state.movements.length > WALLET_PAYMENTS_MAX_MOVEMENTS ||
      state.walletTransfers.length > WALLET_PAYMENTS_MAX_TRANSFERS ||
      state.paymentInstructions.length > WALLET_PAYMENTS_MAX_PAYMENTS ||
      state.settlementBatches.length > WALLET_PAYMENTS_MAX_BATCHES ||
      state.qrCodes.length > WALLET_PAYMENTS_MAX_QR_CODES ||
      state.refunds.length > WALLET_PAYMENTS_MAX_REFUNDS) errors.push('wallet-payments-capacity-exceeded');

  const providerIds = new Set<string>();
  for (const provider of state.providers) {
    if (!provider.id || providerIds.has(provider.id) || provider.currency !== 'USD' ||
        provider.providerType !== 'E_MONEY_SIM' || provider.simulationOnly !== true ||
        !['ACTIVE', 'SUSPENDED'].includes(provider.status) ||
        !Array.isArray(provider.supportsQrMode) ||
        !Number.isFinite(provider.walletTransferFeeUsd) || provider.walletTransferFeeUsd < 0 ||
        !Number.isSafeInteger(provider.maximumSingleTopUpUsd) ||
        !Number.isSafeInteger(provider.maximumDailyTopUpUsd) ||
        !Number.isSafeInteger(provider.maximumSingleCashOutUsd) ||
        !Number.isSafeInteger(provider.maximumDailyCashOutUsd) ||
        !Number.isSafeInteger(provider.maximumSingleTransferUsd) ||
        !Number.isSafeInteger(provider.maximumDailyTransferUsd) ||
        !Number.isSafeInteger(provider.maximumSinglePaymentUsd) ||
        !Number.isSafeInteger(provider.maximumDailyPaymentUsd) ||
        provider.simulationPolicyVersion !== 1) errors.push('invalid-wallet-provider:' + provider.id);
    providerIds.add(provider.id);
  }
  if (!providerById(state, SIMULATED_WALLET_PROVIDER_ID)) errors.push('missing-initial-wallet-provider');

  const walletIds = new Set<string>();
  const walletCodes = new Set<string>();
  const ledgerWalletCodes = new Set<string>();
  for (const journal of personalFinance.journals) {
    for (const line of journal.lines) {
      if (line.accountCode.startsWith('PLAYER.WALLET.')) ledgerWalletCodes.add(line.accountCode);
    }
  }
  for (const wallet of state.walletAccounts) {
    if (!wallet.id || walletIds.has(wallet.id) || wallet.ownerId !== 'PLAYER' ||
        !providerById(state, wallet.providerId) ||
        wallet.ledgerAccountCode !== 'PLAYER.WALLET.' + wallet.providerId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_') &&
          wallet.ledgerAccountCode !== SIMULATED_WALLET_LEDGER_ACCOUNT ||
        walletCodes.has(wallet.ledgerAccountCode) || wallet.currency !== 'USD' ||
        !['ACTIVE', 'FROZEN', 'CLOSED'].includes(wallet.status) ||
        !validTimestamp(wallet.openedAt) ||
        (wallet.closedAt !== null && !validTimestamp(wallet.closedAt))) {
      errors.push('invalid-wallet-account:' + wallet.id);
    }
    walletIds.add(wallet.id);
    walletCodes.add(wallet.ledgerAccountCode);
  }
  for (const code of ledgerWalletCodes) {
    if (!walletCodes.has(code)) errors.push('orphan-player-wallet-ledger-account:' + code);
  }

  const contactIds = new Set<string>();
  for (const contact of state.contacts) {
    if (!contact.id || contactIds.has(contact.id) || !providerById(state, contact.providerId) ||
        !contact.displayName || !contact.maskedWalletId ||
        !['ACTIVE', 'BLOCKED'].includes(contact.status) || contact.simulationOnly !== true) {
      errors.push('invalid-wallet-contact:' + contact.id);
    }
    contactIds.add(contact.id);
  }

  const movementIds = new Set<string>();
  const movementKeys = new Set<string>();
  for (const movement of state.movements) {
    const bank = bankById(banking, movement.bankAccountId);
    const wallet = walletById(state, movement.walletAccountId);
    const transaction = personalFinance.transactions.find((item) => item.transactionId === movement.transactionId);
    const expectedSource = movement.type === 'TOP_UP' ? 'wallet-topup' : 'wallet-cashout';
    const expectedFrom = movement.type === 'TOP_UP' ? bank?.ledgerAccountCode : wallet?.ledgerAccountCode;
    const expectedTo = movement.type === 'TOP_UP' ? wallet?.ledgerAccountCode : bank?.ledgerAccountCode;
    if (!movement.id || movement.id !== movementId(movement.idempotencyKey) ||
        movementIds.has(movement.id) || !movement.idempotencyKey || movementKeys.has(movement.idempotencyKey) ||
        !['TOP_UP', 'CASH_OUT'].includes(movement.type) || !bank || !wallet ||
        !validMoney(movement.amount) || !validTimestamp(movement.postedAt) ||
        !transaction || transaction.sourceType !== expectedSource ||
        transaction.direction !== 'transfer' || transaction.accountCode !== expectedFrom ||
        transaction.destinationAccountCode !== expectedTo ||
        transaction.sourceReference !== movement.id ||
        transaction.idempotencyKey !== expectedSource + ':' + movement.idempotencyKey ||
        !eq(transaction.amount, movement.amount) || transaction.postedAt !== movement.postedAt) {
      errors.push('invalid-wallet-movement:' + movement.id);
    }
    movementIds.add(movement.id);
    movementKeys.add(movement.idempotencyKey);
  }
  for (const transaction of personalFinance.transactions) {
    if ((transaction.sourceType === 'wallet-topup' || transaction.sourceType === 'wallet-cashout') &&
        !state.movements.some((movement) => movement.transactionId === transaction.transactionId)) {
      errors.push('orphan-wallet-movement-transaction:' + transaction.transactionId);
    }
  }

  const merchantIds = new Set<string>();
  for (const merchant of state.merchants) {
    if (!merchant.id || merchantIds.has(merchant.id) || !merchant.displayName ||
        !merchant.category || !providerById(state, merchant.acquirerProviderId) ||
        merchant.settlementAccountCode !== 'MERCHANT.SETTLEMENT.' + merchant.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '_') ||
        !['PENDING_REVIEW', 'ACTIVE', 'SUSPENDED', 'CLOSED'].includes(merchant.status) ||
        !Number.isSafeInteger(merchant.merchantFeeBps) || merchant.merchantFeeBps < 0 || merchant.merchantFeeBps > 2500 ||
        !Number.isFinite(merchant.fixedFeeUsd) || merchant.fixedFeeUsd < 0 ||
        !Number.isFinite(merchant.settlementDelayMs) || merchant.settlementDelayMs < 0 ||
        merchant.feePolicyVersion !== 1 || !validTimestamp(merchant.createdAt) ||
        (merchant.approvedAt !== null && !validTimestamp(merchant.approvedAt))) {
      errors.push('invalid-wallet-merchant:' + merchant.id);
    }
    merchantIds.add(merchant.id);
  }

  const qrIds = new Set<string>();
  const qrCodes = new Set<string>();
  for (const qr of state.qrCodes) {
    if (!qr.id || qrIds.has(qr.id) || !qr.code || qrCodes.has(qr.code) ||
        !merchantIds.has(qr.merchantId) ||
        !['MPM_STATIC', 'MPM_DYNAMIC'].includes(qr.mode) ||
        !['ACTIVE', 'RESERVED', 'CONSUMED', 'EXPIRED'].includes(qr.status) ||
        !validTimestamp(qr.createdAt) ||
        (qr.expiresAt !== null && !validTimestamp(qr.expiresAt)) ||
        (qr.mode === 'MPM_STATIC' && qr.amount !== null) ||
        (qr.mode === 'MPM_DYNAMIC' && (qr.amount === null || !validMoney(qr.amount))) ||
        (qr.reservedByInstructionId !== null && typeof qr.reservedByInstructionId !== 'string') ||
        (qr.consumedByInstructionId !== null && typeof qr.consumedByInstructionId !== 'string')) {
      errors.push('invalid-wallet-qr:' + qr.id);
    }
    qrIds.add(qr.id);
    qrCodes.add(qr.code);
  }

  const paymentIds = new Set<string>();
  const paymentKeys = new Set<string>();
  for (const payment of state.paymentInstructions) {
    const merchant = merchantById(state, payment.merchantId);
    const qr = state.qrCodes.find((item) => item.id === payment.qrCodeId);
    const bankAccount = payment.sourceKind === 'BANK' ? bankById(banking, payment.sourceId) : undefined;
    const wallet = payment.sourceKind === 'WALLET' ? walletById(state, payment.sourceId) : undefined;
    const hold = personalFinance.authorizationHolds.find((item) => item.id === payment.holdId);
    const captured = payment.transactionId
      ? personalFinance.transactions.find((item) => item.transactionId === payment.transactionId)
      : undefined;
    const journal = captured ? personalFinance.journals.find((item) => item.id === captured.journalId) : undefined;
    const payableCode = merchant ? 'CLEARING.MERCHANT.PAYABLE.' + merchant.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '_') : '';
    if (!payment.id || payment.id !== paymentId(payment.idempotencyKey) ||
        paymentIds.has(payment.id) || !payment.idempotencyKey || paymentKeys.has(payment.idempotencyKey) ||
        !merchant || !qr || qr.merchantId !== merchant.id ||
        (payment.sourceKind === 'BANK' && (!bankAccount || bankAccount.ledgerAccountCode !== payment.sourceAccountCode)) ||
        (payment.sourceKind === 'WALLET' && (!wallet || wallet.ledgerAccountCode !== payment.sourceAccountCode)) ||
        (payment.sourceKind !== 'BANK' && payment.sourceKind !== 'WALLET') ||
        !validMoney(payment.principalAmount) || !validMoney(payment.merchantFeeAmount, true) ||
        !validMoney(payment.refundedAmount, true) || cmp(payment.refundedAmount, payment.principalAmount) > 0 ||
        !payment.holdId || !validTimestamp(payment.initiatedAt) ||
        (payment.capturedAt !== null && !validTimestamp(payment.capturedAt)) ||
        (payment.clearingBatchId !== null && typeof payment.clearingBatchId !== 'string') ||
        (payment.transactionId !== null && typeof payment.transactionId !== 'string') ||
        !['AUTHORIZED', 'CAPTURED', 'SETTLED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment.status) ||
        (payment.status === 'AUTHORIZED' &&
          (!hold || hold.status !== 'ACTIVE' || hold.sourceReference !== payment.id ||
            hold.accountCode !== payment.sourceAccountCode || !eq(hold.amount, payment.principalAmount) ||
            payment.transactionId !== null || payment.capturedAt !== null || payment.clearingBatchId !== null)) ||
        (payment.status === 'CANCELLED' &&
          (!hold || !['RELEASED', 'EXPIRED'].includes(hold.status) ||
            hold.sourceReference !== payment.id || hold.accountCode !== payment.sourceAccountCode ||
            !eq(hold.amount, payment.principalAmount) || payment.transactionId !== null)) ||
        (['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment.status) &&
          (!hold || hold.status !== 'CAPTURED' || hold.sourceReference !== payment.id ||
            hold.accountCode !== payment.sourceAccountCode || !eq(hold.amount, payment.principalAmount) ||
            !captured || captured.idempotencyKey !== 'merchant-capture:' + payment.id ||
            captured.sourceType !== 'merchant-payment' || captured.direction !== 'debit' ||
            captured.accountCode !== payment.sourceAccountCode || !eq(captured.amount, payment.principalAmount) ||
            captured.postedAt !== payment.capturedAt || !journal ||
            journal.lines.length !== 2 ||
            !journal.lines.some((line) => line.accountCode === payableCode && eq(line.debit, payment.principalAmount) && eq(line.credit, ZERO)) ||
            !journal.lines.some((line) => line.accountCode === payment.sourceAccountCode && eq(line.credit, payment.principalAmount) && eq(line.debit, ZERO)) ||
            payment.transactionId !== captured.transactionId || payment.capturedAt === null))) {
      errors.push('invalid-wallet-payment:' + payment.id);
    }
    if (payment.status === 'SETTLED' || payment.status === 'PARTIALLY_REFUNDED' || payment.status === 'REFUNDED') {
      const batch = payment.clearingBatchId
        ? state.settlementBatches.find((item) => item.id === payment.clearingBatchId)
        : undefined;
      if (!batch || batch.status !== 'SETTLED' || !batch.paymentIds.includes(payment.id)) {
        errors.push('settled-payment-missing-batch:' + payment.id);
      }
    }
    paymentIds.add(payment.id);
    paymentKeys.add(payment.idempotencyKey);
  }

  for (const qr of state.qrCodes) {
    const reservedPayment = qr.reservedByInstructionId
      ? state.paymentInstructions.find((payment) => payment.id === qr.reservedByInstructionId)
      : undefined;
    const consumedPayment = qr.consumedByInstructionId
      ? state.paymentInstructions.find((payment) => payment.id === qr.consumedByInstructionId)
      : undefined;
    if (qr.mode === 'MPM_STATIC' && qr.status !== 'ACTIVE') {
      errors.push('static-qr-must-remain-active:' + qr.id);
    }
    if (qr.status === 'RESERVED' && (
      qr.mode !== 'MPM_DYNAMIC' || !reservedPayment ||
      reservedPayment.qrCodeId !== qr.id || reservedPayment.status !== 'AUTHORIZED' ||
      qr.consumedByInstructionId !== null
    )) errors.push('dynamic-qr-reservation-mismatch:' + qr.id);
    if (qr.status === 'CONSUMED' && (
      qr.mode !== 'MPM_DYNAMIC' || qr.reservedByInstructionId !== null ||
      !consumedPayment || consumedPayment.qrCodeId !== qr.id ||
      !['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(consumedPayment.status)
    )) errors.push('dynamic-qr-consumption-mismatch:' + qr.id);
    if ((qr.status === 'ACTIVE' || qr.status === 'EXPIRED') &&
        (qr.reservedByInstructionId !== null || qr.consumedByInstructionId !== null)) {
      errors.push('inactive-dynamic-qr-has-payment-reference:' + qr.id);
    }
  }

  const batchIds = new Set<string>();
  const batchKeys = new Set<string>();
  const batchedPayments = new Set<string>();
  for (const batch of state.settlementBatches) {
    if (!batch.id || batch.id !== batchId(batch.idempotencyKey) || batchIds.has(batch.id) ||
        !batch.idempotencyKey || batchKeys.has(batch.idempotencyKey) ||
        !merchantIds.has(batch.merchantId) || !Array.isArray(batch.paymentIds) || batch.paymentIds.length === 0 ||
        !validMoney(batch.grossAmount, true) || !validMoney(batch.merchantFeeAmount, true) ||
        !validMoney(batch.merchantNetAmount, true) ||
        !eq(add(batch.merchantNetAmount, batch.merchantFeeAmount), batch.grossAmount) ||
        !validTimestamp(batch.createdAt) || !validTimestamp(batch.settlementDueAt) ||
        (batch.settledAt !== null && !validTimestamp(batch.settledAt)) ||
        !['READY', 'SETTLED', 'EXCEPTION'].includes(batch.status) ||
        (batch.status === 'SETTLED' && batch.settledAt === null) ||
        (batch.status !== 'SETTLED' && batch.settledAt !== null) ||
        (batch.status === 'EXCEPTION' && !batch.failureCode)) {
      errors.push('invalid-wallet-settlement-batch:' + batch.id);
      continue;
    }
    batchIds.add(batch.id);
    batchKeys.add(batch.idempotencyKey);
    let gross = ZERO;
    let fees = ZERO;
    for (const id of batch.paymentIds) {
      const payment = state.paymentInstructions.find((item) => item.id === id);
      if (!payment || payment.merchantId !== batch.merchantId ||
          payment.clearingBatchId !== batch.id || batchedPayments.has(id) ||
          !['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment.status)) {
        errors.push('invalid-wallet-batch-payment:' + batch.id + ':' + id);
        continue;
      }
      gross = add(gross, payment.principalAmount);
      fees = add(fees, payment.merchantFeeAmount);
      batchedPayments.add(id);
    }
    if (!eq(gross, batch.grossAmount) || !eq(fees, batch.merchantFeeAmount) ||
        !eq(sub(batch.grossAmount, batch.merchantFeeAmount), batch.merchantNetAmount)) {
      errors.push('wallet-batch-total-mismatch:' + batch.id);
    }
    if (batch.status === 'SETTLED' &&
        batch.paymentIds.some((id) => state.paymentInstructions.find((item) => item.id === id)?.status === 'CAPTURED')) {
      errors.push('settled-wallet-batch-has-captured-payment:' + batch.id);
    }
  }

  const refundsByPayment = new Map<string, BigNum>();
  const refundIds = new Set<string>();
  const refundKeys = new Set<string>();
  for (const refund of state.refunds) {
    const payment = state.paymentInstructions.find((item) => item.id === refund.paymentInstructionId);
    const transaction = personalFinance.transactions.find((item) => item.transactionId === refund.transactionId);
    if (!refund.id || refund.id !== refundId(refund.idempotencyKey) || refundIds.has(refund.id) ||
        !refund.idempotencyKey || refundKeys.has(refund.idempotencyKey) ||
        !payment || !validMoney(refund.amount) || !validTimestamp(refund.refundedAt) ||
        refund.sourceAccountCode !== payment.sourceAccountCode ||
        !transaction || transaction.sourceType !== 'merchant-refund' ||
        transaction.direction !== 'credit' || transaction.accountCode !== refund.sourceAccountCode ||
        transaction.sourceReference !== payment.id || !eq(transaction.amount, refund.amount) ||
        transaction.postedAt !== refund.refundedAt) {
      errors.push('invalid-wallet-refund:' + refund.id);
    } else {
      refundsByPayment.set(refund.paymentInstructionId,
        add(refundsByPayment.get(refund.paymentInstructionId) ?? ZERO, refund.amount));
    }
    refundIds.add(refund.id);
    refundKeys.add(refund.idempotencyKey);
  }
  for (const payment of state.paymentInstructions) {
    const totalRefunded = refundsByPayment.get(payment.id) ?? ZERO;
    if (!eq(totalRefunded, payment.refundedAmount) || cmp(totalRefunded, payment.principalAmount) > 0) {
      errors.push('wallet-refund-total-mismatch:' + payment.id);
    }
  }

  for (const transfer of state.walletTransfers) {
    const wallet = walletById(state, transfer.walletAccountId);
    const contact = state.contacts.find((item) => item.id === transfer.contactId);
    const hold = personalFinance.authorizationHolds.find((item) => item.id === transfer.holdId);
    const transaction = transfer.transactionId
      ? personalFinance.transactions.find((item) => item.transactionId === transfer.transactionId)
      : undefined;
    const feeTransaction = transfer.feeTransactionId
      ? personalFinance.transactions.find((item) => item.transactionId === transfer.feeTransactionId)
      : undefined;
    if (!transfer.id || transfer.id !== transferId(transfer.idempotencyKey) ||
        !transfer.idempotencyKey || !wallet || !contact || contact.providerId !== wallet.providerId ||
        !validMoney(transfer.principalAmount) || !validMoney(transfer.feeAmount, true) ||
        !validMoney(transfer.reservedAmount) ||
        !eq(transfer.reservedAmount, add(transfer.principalAmount, transfer.feeAmount)) ||
        !validTimestamp(transfer.submittedAt) ||
        (transfer.settledAt !== null && !validTimestamp(transfer.settledAt)) ||
        !['SUBMITTED', 'SETTLED', 'CANCELLED'].includes(transfer.status)) {
      errors.push('invalid-wallet-transfer:' + transfer.id);
      continue;
    }
    if (transfer.status === 'SUBMITTED' && (!hold || hold.status !== 'ACTIVE' ||
        hold.sourceReference !== transfer.id || hold.accountCode !== wallet.ledgerAccountCode ||
        !eq(hold.amount, transfer.reservedAmount) || transfer.transactionId !== null ||
        transfer.feeTransactionId !== null || transfer.settledAt !== null)) {
      errors.push('wallet-transfer-reservation-mismatch:' + transfer.id);
    }
    if (transfer.status === 'CANCELLED' && (!hold || !['RELEASED', 'EXPIRED'].includes(hold.status) ||
        hold.sourceReference !== transfer.id || hold.accountCode !== wallet.ledgerAccountCode ||
        !eq(hold.amount, transfer.reservedAmount) || transfer.transactionId !== null ||
        transfer.feeTransactionId !== null || transfer.settledAt !== null)) {
      errors.push('wallet-transfer-cancel-mismatch:' + transfer.id);
    }
    if (transfer.status === 'SETTLED' && (!hold || hold.status !== 'CAPTURED' ||
        hold.sourceReference !== transfer.id || hold.accountCode !== wallet.ledgerAccountCode ||
        !eq(hold.amount, transfer.reservedAmount) || !transaction ||
        transaction.sourceType !== 'wallet-transfer' || transaction.direction !== 'debit' ||
        transaction.accountCode !== wallet.ledgerAccountCode ||
        !eq(transaction.amount, transfer.principalAmount) ||
        transaction.sourceReference !== transfer.id ||
        transaction.postedAt !== transfer.settledAt ||
        (transfer.feeAmount && gt(transfer.feeAmount, ZERO) &&
          (!feeTransaction || feeTransaction.sourceType !== 'wallet-fee' ||
            feeTransaction.direction !== 'debit' || feeTransaction.accountCode !== wallet.ledgerAccountCode ||
            !eq(feeTransaction.amount, transfer.feeAmount) || feeTransaction.sourceReference !== transfer.id)) ||
        (eq(transfer.feeAmount, ZERO) && transfer.feeTransactionId !== null))) {
      errors.push('wallet-transfer-posting-mismatch:' + transfer.id);
    }
  }

  if (!Number.isSafeInteger(state.nextSequence) || state.nextSequence < 1) errors.push('invalid-wallet-next-sequence');
  return { ok: errors.length === 0, errors };
}

function nextKey(state: WalletPaymentsState, prefix: string): string {
  return prefix + ':' + state.nextSequence.toString(36);
}

function accountForSource(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  sourceKind: WalletPaymentSourceKind,
  sourceId: string
): { accountCode: string; currency: 'USD' } | null {
  if (sourceKind === 'BANK') {
    const bank = bankById(banking, sourceId);
    return bank && bank.status === 'ACTIVE'
      ? { accountCode: bank.ledgerAccountCode, currency: 'USD' }
      : null;
  }
  const wallet = walletById(state, sourceId);
  return wallet && wallet.status === 'ACTIVE' && providerById(state, wallet.providerId)?.status === 'ACTIVE'
    ? { accountCode: wallet.ledgerAccountCode, currency: 'USD' }
    : null;
}

export function topUpWallet(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: {
    idempotencyKey: string;
    bankAccountId: string;
    walletAccountId: string;
    amount: BigNum;
    postedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = movementId(key);
  const existing = state.movements.find((movement) => movement.idempotencyKey === key);
  if (existing) {
    const same = existing.type === 'TOP_UP' && existing.bankAccountId === input.bankAccountId &&
      existing.walletAccountId === input.walletAccountId && eq(existing.amount, input.amount) &&
      existing.postedAt === Math.floor(input.postedAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same top-up has already been recorded.', { duplicate: true, movement: existing })
      : fail(state, personalFinance, banking, 'The top-up idempotency key was already used with different data.', 'IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.movements.length >= WALLET_PAYMENTS_MAX_MOVEMENTS ||
      !validMoney(input.amount) || !validTimestamp(input.postedAt)) {
    return fail(state, personalFinance, banking, 'Invalid top-up data or history capacity reached.', 'INVALID_WALLET_TOPUP');
  }
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return fail(state, personalFinance, banking, 'Telecommunications infrastructure is offline; wallet top-up is unavailable.', 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return fail(state, personalFinance, banking, 'Financial services infrastructure is offline; wallet top-up is unavailable.', 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
  }
  const bank = bankById(banking, input.bankAccountId);
  const wallet = walletById(state, input.walletAccountId);
  const provider = wallet ? providerById(state, wallet.providerId) : undefined;
  const amount = toNumberClamped(input.amount);
  if (!bank || bank.status !== 'ACTIVE' || !wallet || wallet.status !== 'ACTIVE' ||
      !provider || provider.status !== 'ACTIVE' || !Number.isFinite(amount) ||
      amount > provider.maximumSingleTopUpUsd ||
      cmp(getPersonalAccountAvailableBalance(personalFinance, bank.ledgerAccountCode), input.amount) < 0) {
    return fail(state, personalFinance, banking, 'The source account or wallet is inactive, a limit was exceeded, or funds are insufficient.', 'WALLET_TOPUP_NOT_ALLOWED');
  }
  const day = Math.floor(input.postedAt / 86_400_000);
  const daily = state.movements.reduce((sum, movement) =>
    movement.type === 'TOP_UP' && movement.walletAccountId === wallet.id &&
    Math.floor(movement.postedAt / 86_400_000) === day
      ? add(sum, movement.amount)
      : sum, ZERO);
  if (cmp(add(daily, input.amount), fromNumber(provider.maximumDailyTopUpUsd)) > 0) {
    return fail(state, personalFinance, banking, 'The daily top-up limit has been exceeded.', 'WALLET_TOPUP_DAILY_LIMIT');
  }
  const posting = transferPersonalFunds(personalFinance, {
    idempotencyKey: 'wallet-topup:' + key,
    sourceType: 'wallet-topup',
    sourceReference: id,
    fromAccountCode: bank.ledgerAccountCode,
    toAccountCode: wallet.ledgerAccountCode,
    amount: input.amount,
    postedAt: input.postedAt,
    description: 'BV Wallet top-up from bank account',
  });
  if (!posting.ok || !posting.transaction) {
    return fail(state, personalFinance, banking, posting.message, 'WALLET_TOPUP_POSTING_FAILED');
  }
  const movement: WalletMovement = {
    id,
    idempotencyKey: key,
    type: 'TOP_UP',
    bankAccountId: bank.id,
    walletAccountId: wallet.id,
    amount: input.amount,
    transactionId: posting.transaction.transactionId,
    postedAt: Math.floor(input.postedAt),
  };
  const nextState = { ...state, movements: [...state.movements, movement] };
  if (!reconcilePersonalFinance(posting.state).ok ||
      !reconcileWalletPayments(nextState, posting.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Top-up canceled because reconciliation failed.', 'WALLET_TOPUP_RECONCILIATION_FAILED');
  }
  return succeed(nextState, posting.state, banking, 'Top-up completed. The bank balance decreased and the wallet balance increased by the same amount.', { movement });
}

export function cashOutWallet(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: {
    idempotencyKey: string;
    walletAccountId: string;
    bankAccountId: string;
    amount: BigNum;
    postedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = movementId(key);
  const existing = state.movements.find((movement) => movement.idempotencyKey === key);
  if (existing) {
    const same = existing.type === 'CASH_OUT' && existing.walletAccountId === input.walletAccountId &&
      existing.bankAccountId === input.bankAccountId && eq(existing.amount, input.amount) &&
      existing.postedAt === Math.floor(input.postedAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same cash-out has already been recorded.', { duplicate: true, movement: existing })
      : fail(state, personalFinance, banking, 'The cash-out idempotency key was already used with different data.', 'IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.movements.length >= WALLET_PAYMENTS_MAX_MOVEMENTS ||
      !validMoney(input.amount) || !validTimestamp(input.postedAt)) {
    return fail(state, personalFinance, banking, 'Invalid cash-out data or history capacity reached.', 'INVALID_WALLET_CASHOUT');
  }
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return fail(state, personalFinance, banking, 'Telecommunications infrastructure is offline; wallet cash-out is unavailable.', 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return fail(state, personalFinance, banking, 'Financial services infrastructure is offline; wallet cash-out is unavailable.', 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
  }
  const bank = bankById(banking, input.bankAccountId);
  const wallet = walletById(state, input.walletAccountId);
  const provider = wallet ? providerById(state, wallet.providerId) : undefined;
  const amount = toNumberClamped(input.amount);
  if (!bank || bank.status !== 'ACTIVE' || !wallet || wallet.status !== 'ACTIVE' ||
      !provider || provider.status !== 'ACTIVE' || !Number.isFinite(amount) ||
      amount > provider.maximumSingleCashOutUsd ||
      cmp(getPersonalAccountAvailableBalance(personalFinance, wallet.ledgerAccountCode), input.amount) < 0) {
    return fail(state, personalFinance, banking, 'The wallet or destination account is inactive, a limit was exceeded, or funds are insufficient.', 'WALLET_CASHOUT_NOT_ALLOWED');
  }
  const day = Math.floor(input.postedAt / 86_400_000);
  const daily = state.movements.reduce((sum, movement) =>
    movement.type === 'CASH_OUT' && movement.walletAccountId === wallet.id &&
    Math.floor(movement.postedAt / 86_400_000) === day
      ? add(sum, movement.amount)
      : sum, ZERO);
  if (cmp(add(daily, input.amount), fromNumber(provider.maximumDailyCashOutUsd)) > 0) {
    return fail(state, personalFinance, banking, 'The daily cash-out limit has been exceeded.', 'WALLET_CASHOUT_DAILY_LIMIT');
  }
  const posting = transferPersonalFunds(personalFinance, {
    idempotencyKey: 'wallet-cashout:' + key,
    sourceType: 'wallet-cashout',
    sourceReference: id,
    fromAccountCode: wallet.ledgerAccountCode,
    toAccountCode: bank.ledgerAccountCode,
    amount: input.amount,
    postedAt: input.postedAt,
    description: 'BV Wallet cash-out to bank account',
  });
  if (!posting.ok || !posting.transaction) {
    return fail(state, personalFinance, banking, posting.message, 'WALLET_CASHOUT_POSTING_FAILED');
  }
  const movement: WalletMovement = {
    id,
    idempotencyKey: key,
    type: 'CASH_OUT',
    bankAccountId: bank.id,
    walletAccountId: wallet.id,
    amount: input.amount,
    transactionId: posting.transaction.transactionId,
    postedAt: Math.floor(input.postedAt),
  };
  const nextState = { ...state, movements: [...state.movements, movement] };
  if (!reconcilePersonalFinance(posting.state).ok ||
      !reconcileWalletPayments(nextState, posting.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Cash-out canceled because reconciliation failed.', 'WALLET_CASHOUT_RECONCILIATION_FAILED');
  }
  return succeed(nextState, posting.state, banking, 'Cash-out completed. The wallet balance moved to the bank account without creating new value.', { movement });
}

export function submitWalletTransfer(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: {
    idempotencyKey: string;
    walletAccountId: string;
    contactId: string;
    amount: BigNum;
    submittedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = transferId(key);
  const existing = state.walletTransfers.find((transfer) => transfer.idempotencyKey === key);
  const provider = walletById(state, input.walletAccountId)
    ? providerById(state, walletById(state, input.walletAccountId)!.providerId)
    : undefined;
  const fee = provider ? amountFromUsd(provider.walletTransferFeeUsd) : ZERO;
  if (existing) {
    const same = existing.walletAccountId === input.walletAccountId && existing.contactId === input.contactId &&
      eq(existing.principalAmount, input.amount) && eq(existing.feeAmount, fee) &&
      existing.submittedAt === Math.floor(input.submittedAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same wallet transfer has already been recorded.', {
        duplicate: true, walletTransfer: existing,
      })
      : fail(state, personalFinance, banking, 'The wallet transfer idempotency key was already used with different data.', 'IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.walletTransfers.length >= WALLET_PAYMENTS_MAX_TRANSFERS ||
      !validMoney(input.amount) || !validTimestamp(input.submittedAt) || !provider) {
    return fail(state, personalFinance, banking, 'Invalid wallet transfer instruction.', 'INVALID_WALLET_TRANSFER');
  }
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return fail(state, personalFinance, banking, 'Telecommunications infrastructure is offline; wallet transfer unavailable.', 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return fail(state, personalFinance, banking, 'Financial services infrastructure is offline; wallet transfer unavailable.', 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
  }
  const wallet = walletById(state, input.walletAccountId);
  const contact = state.contacts.find((item) => item.id === input.contactId);
  const total = add(input.amount, fee);
  if (!wallet || wallet.status !== 'ACTIVE' || provider.status !== 'ACTIVE' ||
      !contact || contact.providerId !== wallet.providerId || contact.status !== 'ACTIVE' ||
      toNumberClamped(input.amount) > provider.maximumSingleTransferUsd ||
      cmp(getPersonalAccountAvailableBalance(personalFinance, wallet.ledgerAccountCode), total) < 0) {
    return fail(state, personalFinance, banking, 'The wallet, destination contact, limit, or balance does not meet the requirements.', 'WALLET_TRANSFER_NOT_ALLOWED');
  }
  const day = Math.floor(input.submittedAt / 86_400_000);
  const daily = state.walletTransfers.reduce((sum, transfer) =>
    transfer.walletAccountId === wallet.id && transfer.status !== 'CANCELLED' &&
    Math.floor(transfer.submittedAt / 86_400_000) === day
      ? add(sum, transfer.principalAmount)
      : sum, ZERO);
  if (cmp(add(daily, input.amount), fromNumber(provider.maximumDailyTransferUsd)) > 0) {
    return fail(state, personalFinance, banking, 'The daily wallet transfer limit has been exceeded.', 'WALLET_TRANSFER_DAILY_LIMIT');
  }
  const hold = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'wallet-transfer-hold:' + key,
    sourceReference: id,
    accountCode: wallet.ledgerAccountCode,
    amount: total,
    reservedAt: input.submittedAt,
    expiresAt: input.submittedAt + 24 * 60 * 60 * 1000,
  });
  if (!hold.ok || !hold.hold) {
    return fail(state, personalFinance, banking, hold.message, 'WALLET_TRANSFER_HOLD_FAILED');
  }
  const transfer: WalletTransfer = {
    id,
    idempotencyKey: key,
    walletAccountId: wallet.id,
    contactId: contact.id,
    principalAmount: input.amount,
    feeAmount: fee,
    reservedAmount: total,
    holdId: hold.hold.id,
    status: 'SUBMITTED',
    submittedAt: Math.floor(input.submittedAt),
    settledAt: null,
    transactionId: null,
    feeTransactionId: null,
  };
  const nextState = { ...state, walletTransfers: [...state.walletTransfers, transfer] };
  if (!reconcilePersonalFinance(hold.state).ok ||
      !reconcileWalletPayments(nextState, hold.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Wallet transfer canceled because the funds hold failed reconciliation.', 'WALLET_TRANSFER_RECONCILIATION_FAILED');
  }
  return succeed(nextState, hold.state, banking, 'Wallet transfer instruction created; funds are held until capture.', { walletTransfer: transfer });
}

export function settleWalletTransfer(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  transferIdValue: string,
  settledAt: number
): WalletPaymentCommandResult {
  const transfer = state.walletTransfers.find((item) => item.id === transferIdValue);
  const wallet = transfer ? walletById(state, transfer.walletAccountId) : undefined;
  if (!transfer || !wallet || !validTimestamp(settledAt)) {
    return fail(state, personalFinance, banking, 'Wallet transfer instruction not found or invalid timestamp.', 'WALLET_TRANSFER_NOT_FOUND');
  }
  if (transfer.status === 'SETTLED') {
    return succeed(state, personalFinance, banking, 'Wallet transfer is already settled; replay does not create another journal entry.', {
      duplicate: true, walletTransfer: transfer,
    });
  }
  if (transfer.status !== 'SUBMITTED') {
    return fail(state, personalFinance, banking, 'Wallet transfer instruction cannot be completed.', 'WALLET_TRANSFER_INVALID_STATE');
  }
  const hold = personalFinance.authorizationHolds.find((item) => item.id === transfer.holdId);
  if (!hold || hold.status !== 'ACTIVE' || settledAt < transfer.submittedAt || settledAt >= hold.expiresAt) {
    return fail(state, personalFinance, banking, 'The wallet transfer hold is inactive or has expired.', 'WALLET_TRANSFER_HOLD_NOT_ACTIVE');
  }
  const provider = providerById(state, wallet.providerId);
  const contact = state.contacts.find((item) => item.id === transfer.contactId);
  if (wallet.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE' ||
      !contact || contact.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'The wallet, provider, or contact is unavailable for settlement.', 'WALLET_TRANSFER_PARTICIPANT_UNAVAILABLE');
  }
  const posting = capturePersonalAuthorizationHold(personalFinance, {
    holdId: transfer.holdId,
    idempotencyKey: 'wallet-transfer-capture:' + transfer.id,
    amount: transfer.principalAmount,
    postedAt: settledAt,
    description: 'Wallet transfer to ' + contact.displayName,
    counterAccountCode: 'CLEARING.WALLET_TRANSFER.' + contact.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '_'),
    sourceType: 'wallet-transfer',
  });
  if (!posting.ok || !posting.transaction) {
    return fail(state, personalFinance, banking, posting.message, 'WALLET_TRANSFER_CAPTURE_FAILED');
  }
  let finance = posting.state;
  let feeTransactionId: string | null = null;
  if (gt(transfer.feeAmount, ZERO)) {
    const fee = postPersonalDebit(finance, {
      idempotencyKey: 'wallet-transfer-fee:' + transfer.id,
      sourceType: 'wallet-fee',
      sourceReference: transfer.id,
      amount: transfer.feeAmount,
      postedAt: settledAt,
      description: 'BV Wallet transfer fee',
      personalAccountCode: wallet.ledgerAccountCode,
      counterAccountCode: 'EXPENSE.PERSONAL_WALLET_TRANSFER_FEES',
    });
    if (!fee.ok || !fee.transaction) {
      return fail(state, personalFinance, banking, fee.message, 'WALLET_TRANSFER_FEE_FAILED');
    }
    finance = fee.state;
    feeTransactionId = fee.transaction.transactionId;
  }
  const settled: WalletTransfer = {
    ...transfer,
    status: 'SETTLED',
    settledAt: Math.floor(settledAt),
    transactionId: posting.transaction.transactionId,
    feeTransactionId,
  };
  const nextState = {
    ...state,
    walletTransfers: state.walletTransfers.map((item) => item.id === transfer.id ? settled : item),
  };
  if (!reconcilePersonalFinance(finance).ok ||
      !reconcileWalletPayments(nextState, finance, banking).ok) {
    return fail(state, personalFinance, banking, 'Wallet transfer canceled because posting failed reconciliation.', 'WALLET_TRANSFER_POSTING_RECONCILIATION_FAILED');
  }
  return succeed(nextState, finance, banking, 'Wallet transfer posted successfully exactly once.', { walletTransfer: settled });
}

export function cancelWalletTransfer(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  transferIdValue: string,
  cancelledAt: number
): WalletPaymentCommandResult {
  const transfer = state.walletTransfers.find((item) => item.id === transferIdValue);
  if (!transfer || !validTimestamp(cancelledAt)) {
    return fail(state, personalFinance, banking, 'Wallet transfer instruction not found or invalid timestamp.', 'WALLET_TRANSFER_NOT_FOUND');
  }
  if (transfer.status === 'CANCELLED') {
    return succeed(state, personalFinance, banking, 'Wallet transfer instruction has already been canceled.', { duplicate: true, walletTransfer: transfer });
  }
  if (transfer.status !== 'SUBMITTED') {
    return fail(state, personalFinance, banking, 'Wallet transfers can only be canceled before capture.', 'WALLET_TRANSFER_CANCEL_WINDOW_CLOSED');
  }
  const hold = personalFinance.authorizationHolds.find((item) => item.id === transfer.holdId);
  if (!hold || hold.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'The wallet transfer hold is no longer active.', 'WALLET_TRANSFER_HOLD_NOT_ACTIVE');
  }
  const status = cancelledAt >= hold.expiresAt ? 'EXPIRED' : 'RELEASED';
  const released = releasePersonalAuthorizationHold(personalFinance, {
    holdId: hold.id,
    idempotencyKey: 'wallet-transfer-cancel:' + transfer.id,
    resolvedAt: cancelledAt,
    status,
  });
  if (!released.ok) return fail(state, personalFinance, banking, released.message, 'WALLET_TRANSFER_RELEASE_FAILED');
  const cancelled: WalletTransfer = { ...transfer, status: 'CANCELLED' };
  const nextState = {
    ...state,
    walletTransfers: state.walletTransfers.map((item) => item.id === transfer.id ? cancelled : item),
  };
  if (!reconcileWalletPayments(nextState, released.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Wallet transfer cancellation failed reconciliation.', 'WALLET_TRANSFER_CANCEL_RECONCILIATION_FAILED');
  }
  return succeed(nextState, released.state, banking, 'Wallet transfer canceled; held funds released.', { walletTransfer: cancelled });
}

export function submitMerchantOnboarding(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: { idempotencyKey: string; displayName: string; category: string; submittedAt: number }
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = 'merchant:' + encodeURIComponent(key);
  const existing = state.merchants.find((merchant) => merchant.id === id);
  if (existing) {
    const same = existing.displayName === input.displayName.trim().slice(0, 80) &&
      existing.category === input.category.trim().slice(0, 60);
    return same
      ? succeed(state, personalFinance, banking, 'The same merchant application has already been recorded.', { duplicate: true, merchant: existing })
      : fail(state, personalFinance, banking, 'The merchant onboarding key was already used with different data.', 'MERCHANT_IDEMPOTENCY_CONFLICT');
  }
  const displayName = input.displayName.trim().slice(0, 80);
  const category = input.category.trim().slice(0, 60);
  if (!key || key.length > 160 || !displayName || !category || !validTimestamp(input.submittedAt) ||
      state.merchants.length >= 1000) {
    return fail(state, personalFinance, banking, 'Invalid merchant onboarding data.', 'INVALID_MERCHANT_ONBOARDING');
  }
  const provider = providerById(state, SIMULATED_WALLET_PROVIDER_ID);
  if (!provider || provider.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'Wallet acquirer is unavailable.', 'MERCHANT_ACQUIRER_UNAVAILABLE');
  }
  const merchant: WalletMerchant = {
    id,
    displayName,
    category,
    acquirerProviderId: provider.id,
    settlementAccountCode: 'MERCHANT.SETTLEMENT.' + id.toUpperCase().replace(/[^A-Z0-9_-]/g, '_'),
    status: 'PENDING_REVIEW',
    merchantFeeBps: 150,
    fixedFeeUsd: 0.05,
    settlementDelayMs: 0,
    feePolicyVersion: 1,
    createdAt: Math.floor(input.submittedAt),
    approvedAt: null,
  };
  const nextState = { ...state, merchants: [...state.merchants, merchant] };
  return succeed(nextState, personalFinance, banking, 'Merchant application submitted for simulation review.', { merchant });
}

export function approveMerchantOnboarding(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  merchantId: string,
  approvedAt: number
): WalletPaymentCommandResult {
  const merchant = merchantById(state, merchantId);
  if (!merchant || !validTimestamp(approvedAt)) {
    return fail(state, personalFinance, banking, 'Merchant application not found or invalid timestamp.', 'MERCHANT_NOT_FOUND');
  }
  if (merchant.status === 'ACTIVE') {
    return succeed(state, personalFinance, banking, 'Merchant is already active.', { duplicate: true, merchant });
  }
  if (merchant.status !== 'PENDING_REVIEW') {
    return fail(state, personalFinance, banking, 'Merchant status does not permit activation.', 'MERCHANT_ONBOARDING_INVALID_STATE');
  }
  const approved: WalletMerchant = { ...merchant, status: 'ACTIVE', approvedAt: Math.floor(approvedAt) };
  const qr = initialQr(merchant.id, 'BVQR-' + merchant.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 18), approvedAt);
  const nextState = {
    ...state,
    merchants: state.merchants.map((item) => item.id === merchant.id ? approved : item),
    qrCodes: [...state.qrCodes, qr],
  };
  return succeed(nextState, personalFinance, banking, 'Merchant approved and simulated static QR issued.', { merchant: approved, qrCode: qr });
}

export function createDynamicMerchantQr(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: { idempotencyKey: string; merchantId: string; amount: BigNum; createdAt: number; expiresInMs?: number }
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = qrId('dynamic:' + key);
  const existing = state.qrCodes.find((qr) => qr.id === id);
  if (existing) {
    const same = existing.merchantId === input.merchantId && existing.amount !== null &&
      eq(existing.amount, input.amount) && existing.createdAt === Math.floor(input.createdAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same dynamic QR code has already been issued.', { duplicate: true, qrCode: existing })
      : fail(state, personalFinance, banking, 'The dynamic QR key was already used for a different request.', 'QR_IDEMPOTENCY_CONFLICT');
  }
  const merchant = merchantById(state, input.merchantId);
  const expiresInMs = input.expiresInMs ?? 15 * 60 * 1000;
  if (!key || key.length > 160 || state.qrCodes.length >= WALLET_PAYMENTS_MAX_QR_CODES ||
      !merchant || merchant.status !== 'ACTIVE' || !validMoney(input.amount) ||
      !validTimestamp(input.createdAt) || !Number.isSafeInteger(expiresInMs) ||
      expiresInMs < 30_000 || expiresInMs > 24 * 60 * 60 * 1000) {
    return fail(state, personalFinance, banking, 'Invalid dynamic QR data or inactive merchant.', 'INVALID_DYNAMIC_QR');
  }
  const qr: WalletQrCode = {
    id,
    code: 'BVQR-DYN-' + encodeURIComponent(key),
    merchantId: merchant.id,
    mode: 'MPM_DYNAMIC',
    amount: input.amount,
    status: 'ACTIVE',
    createdAt: Math.floor(input.createdAt),
    expiresAt: Math.floor(input.createdAt + expiresInMs),
    reservedByInstructionId: null,
    consumedByInstructionId: null,
  };
  const nextState = { ...state, qrCodes: [...state.qrCodes, qr], nextSequence: state.nextSequence + 1 };
  return succeed(nextState, personalFinance, banking, 'Game dynamic QR issued. This code cannot be scanned by real payment applications.', { qrCode: qr });
}

export function authorizeMerchantQrPayment(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: {
    idempotencyKey: string;
    qrCodeId: string;
    sourceKind: WalletPaymentSourceKind;
    sourceId: string;
    amount?: BigNum;
    initiatedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = paymentId(key);
  const existing = state.paymentInstructions.find((payment) => payment.idempotencyKey === key);
  if (existing) {
    const same = existing.qrCodeId === input.qrCodeId && existing.sourceKind === input.sourceKind &&
      existing.sourceId === input.sourceId &&
      (input.amount === undefined || eq(existing.principalAmount, input.amount));
    return same
      ? succeed(state, personalFinance, banking, 'The same payment instruction has already been recorded.', { duplicate: true, payment: existing })
      : fail(state, personalFinance, banking, 'The QR payment key was already used with different data.', 'PAYMENT_IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.paymentInstructions.length >= WALLET_PAYMENTS_MAX_PAYMENTS ||
      !validTimestamp(input.initiatedAt)) {
    return fail(state, personalFinance, banking, 'Invalid QR payment metadata.', 'INVALID_QR_PAYMENT');
  }
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return fail(state, personalFinance, banking, 'Telecommunications infrastructure is offline; BV-QR payment unavailable.', 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return fail(state, personalFinance, banking, 'Financial services infrastructure is offline; BV-QR payment unavailable.', 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
  }
  const qr = state.qrCodes.find((item) => item.id === input.qrCodeId);
  const merchant = qr ? merchantById(state, qr.merchantId) : undefined;
  const source = accountForSource(personalFinance, banking, state, input.sourceKind, input.sourceId);
  const provider = merchant ? providerById(state, merchant.acquirerProviderId) : undefined;
  const amount = qr?.mode === 'MPM_DYNAMIC' ? qr.amount : input.amount;
  if (!qr || !merchant || merchant.status !== 'ACTIVE' || !provider || provider.status !== 'ACTIVE' ||
      !source || !amount || !validMoney(amount) ||
      (qr.mode === 'MPM_STATIC' && qr.status !== 'ACTIVE') ||
      (qr.mode === 'MPM_DYNAMIC' && (qr.status !== 'ACTIVE' || qr.expiresAt === null || input.initiatedAt >= qr.expiresAt)) ||
      (qr.mode === 'MPM_DYNAMIC' && input.amount !== undefined && !eq(input.amount, qr.amount!)) ||
      toNumberClamped(amount) > provider.maximumSinglePaymentUsd ||
      (qr.mode === 'MPM_STATIC' && input.amount === undefined)) {
    return fail(state, personalFinance, banking, 'The QR code is inactive or expired, the amount is invalid, or the funding source is unavailable.', 'QR_PAYMENT_NOT_ALLOWED');
  }
  if (state.paymentInstructions.some((payment) => payment.qrCodeId === qr.id &&
      payment.status === 'AUTHORIZED' && qr.mode === 'MPM_DYNAMIC')) {
    return fail(state, personalFinance, banking, 'Dynamic QR is already reserved by another instruction.', 'QR_ALREADY_RESERVED');
  }
  const paymentDay = Math.floor(input.initiatedAt / 86_400_000);
  const dailyPaymentTotal = state.paymentInstructions.reduce((sum, payment) =>
    payment.sourceAccountCode === source.accountCode &&
    payment.status !== 'CANCELLED' &&
    Math.floor(payment.initiatedAt / 86_400_000) === paymentDay
      ? add(sum, payment.principalAmount)
      : sum, ZERO);
  if (cmp(add(dailyPaymentTotal, amount), fromNumber(provider.maximumDailyPaymentUsd)) > 0) {
    return fail(state, personalFinance, banking, 'The daily wallet/QR payment limit has been exceeded.', 'QR_PAYMENT_DAILY_LIMIT');
  }
  const merchantFeeAmount = calculateMerchantFee(amount, merchant);
  const hold = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'merchant-payment-hold:' + key,
    sourceReference: id,
    accountCode: source.accountCode,
    amount,
    reservedAt: input.initiatedAt,
    expiresAt: input.initiatedAt + 30 * 60 * 1000,
  });
  if (!hold.ok || !hold.hold) {
    return fail(state, personalFinance, banking, hold.message, 'MERCHANT_PAYMENT_HOLD_FAILED');
  }
  const payment: WalletPaymentInstruction = {
    id,
    idempotencyKey: key,
    qrCodeId: qr.id,
    merchantId: merchant.id,
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    sourceAccountCode: source.accountCode,
    principalAmount: amount,
    merchantFeeAmount,
    holdId: hold.hold.id,
    status: 'AUTHORIZED',
    initiatedAt: Math.floor(input.initiatedAt),
    capturedAt: null,
    clearingBatchId: null,
    transactionId: null,
    refundedAmount: ZERO,
    feePolicyVersion: merchant.feePolicyVersion,
  };
  const nextState: WalletPaymentsState = {
    ...state,
    paymentInstructions: [...state.paymentInstructions, payment],
    qrCodes: state.qrCodes.map((item) => item.id === qr.id && qr.mode === 'MPM_DYNAMIC'
      ? { ...item, status: 'RESERVED', reservedByInstructionId: payment.id }
      : item),
  };
  if (!reconcilePersonalFinance(hold.state).ok ||
      !reconcileWalletPayments(nextState, hold.state, banking).ok) {
    return fail(state, personalFinance, banking, 'QR payment canceled because the funds hold failed reconciliation.', 'QR_PAYMENT_RECONCILIATION_FAILED');
  }
  return succeed(nextState, hold.state, banking, 'QR payment authorized. The posted balance has not changed; capture the payment to pay the merchant.', { payment });
}

export function captureMerchantQrPayment(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  paymentIdValue: string,
  capturedAt: number
): WalletPaymentCommandResult {
  const payment = state.paymentInstructions.find((item) => item.id === paymentIdValue);
  const merchant = payment ? merchantById(state, payment.merchantId) : undefined;
  const qr = payment ? state.qrCodes.find((item) => item.id === payment.qrCodeId) : undefined;
  if (!payment || !merchant || !qr || !validTimestamp(capturedAt)) {
    return fail(state, personalFinance, banking, 'Payment instruction not found or invalid capture timestamp.', 'PAYMENT_NOT_FOUND');
  }
  if (['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(payment.status)) {
    return succeed(state, personalFinance, banking, 'Payment has already been captured; replay does not create another debit.', { duplicate: true, payment });
  }
  if (payment.status !== 'AUTHORIZED' || merchant.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'The payment or merchant can no longer be captured.', 'PAYMENT_CAPTURE_NOT_ALLOWED');
  }
  const currentSource = accountForSource(
    personalFinance, banking, state, payment.sourceKind, payment.sourceId
  );
  const qrReady = qr.mode === 'MPM_STATIC'
    ? qr.status === 'ACTIVE'
    : qr.status === 'RESERVED' && qr.reservedByInstructionId === payment.id &&
      qr.expiresAt !== null && capturedAt < qr.expiresAt;
  if (!currentSource || currentSource.accountCode !== payment.sourceAccountCode || !qrReady) {
    return fail(state, personalFinance, banking, 'The funding source or QR hold changed before capture.', 'PAYMENT_CAPTURE_PRECONDITION_FAILED');
  }
  const hold = personalFinance.authorizationHolds.find((item) => item.id === payment.holdId);
  if (!hold || hold.status !== 'ACTIVE' || capturedAt < payment.initiatedAt || capturedAt >= hold.expiresAt) {
    return fail(state, personalFinance, banking, 'The payment authorization is inactive or has expired.', 'PAYMENT_HOLD_NOT_ACTIVE');
  }
  const counterCode = 'CLEARING.MERCHANT.PAYABLE.' + merchant.id.toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  const posting = capturePersonalAuthorizationHold(personalFinance, {
    holdId: payment.holdId,
    idempotencyKey: 'merchant-capture:' + payment.id,
    amount: payment.principalAmount,
    postedAt: capturedAt,
    description: 'BV-QR · ' + merchant.displayName,
    counterAccountCode: counterCode,
    sourceType: 'merchant-payment',
  });
  if (!posting.ok || !posting.transaction) {
    return fail(state, personalFinance, banking, posting.message, 'MERCHANT_PAYMENT_CAPTURE_FAILED');
  }
  const captured: WalletPaymentInstruction = {
    ...payment,
    status: 'CAPTURED',
    capturedAt: Math.floor(capturedAt),
    transactionId: posting.transaction.transactionId,
  };
  const nextState: WalletPaymentsState = {
    ...state,
    paymentInstructions: state.paymentInstructions.map((item) => item.id === payment.id ? captured : item),
    qrCodes: state.qrCodes.map((item) => item.id === qr.id && item.mode === 'MPM_DYNAMIC'
      ? { ...item, status: 'CONSUMED', reservedByInstructionId: null, consumedByInstructionId: payment.id }
      : item),
  };
  if (!reconcilePersonalFinance(posting.state).ok ||
      !reconcileWalletPayments(nextState, posting.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Capture canceled because the journal or QR reconciliation failed.', 'MERCHANT_PAYMENT_CAPTURE_RECONCILIATION_FAILED');
  }
  return succeed(nextState, posting.state, banking, 'Payment captured successfully. The merchant is awaiting batch settlement.', { payment: captured });
}

export function cancelMerchantQrPayment(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  paymentIdValue: string,
  cancelledAt: number
): WalletPaymentCommandResult {
  const payment = state.paymentInstructions.find((item) => item.id === paymentIdValue);
  if (!payment || !validTimestamp(cancelledAt)) {
    return fail(state, personalFinance, banking, 'Payment instruction not found or invalid cancellation timestamp.', 'PAYMENT_NOT_FOUND');
  }
  if (payment.status === 'CANCELLED') {
    return succeed(state, personalFinance, banking, 'Payment instruction has already been canceled.', { duplicate: true, payment });
  }
  if (payment.status !== 'AUTHORIZED') {
    return fail(state, personalFinance, banking, 'Payments can only be canceled before capture.', 'PAYMENT_CANCEL_WINDOW_CLOSED');
  }
  const hold = personalFinance.authorizationHolds.find((item) => item.id === payment.holdId);
  if (!hold || hold.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'The payment authorization is no longer active.', 'PAYMENT_HOLD_NOT_ACTIVE');
  }
  const status = cancelledAt >= hold.expiresAt ? 'EXPIRED' : 'RELEASED';
  const released = releasePersonalAuthorizationHold(personalFinance, {
    holdId: hold.id,
    idempotencyKey: 'merchant-payment-cancel:' + payment.id,
    resolvedAt: cancelledAt,
    status,
  });
  if (!released.ok) return fail(state, personalFinance, banking, released.message, 'PAYMENT_HOLD_RELEASE_FAILED');
  const cancelled: WalletPaymentInstruction = { ...payment, status: 'CANCELLED' };
  const nextState = {
    ...state,
    paymentInstructions: state.paymentInstructions.map((item) => item.id === payment.id ? cancelled : item),
    qrCodes: state.qrCodes.map((item) => item.id === payment.qrCodeId &&
      item.mode === 'MPM_DYNAMIC' && item.reservedByInstructionId === payment.id
      ? { ...item, status: cancelledAt >= (item.expiresAt ?? 0) ? 'EXPIRED' as const : 'ACTIVE' as const, reservedByInstructionId: null }
      : item),
  };
  if (!reconcileWalletPayments(nextState, released.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Payment cancellation failed reconciliation.', 'PAYMENT_CANCEL_RECONCILIATION_FAILED');
  }
  return succeed(nextState, released.state, banking, 'Payment canceled and the hold released without a debit.', { payment: cancelled });
}

export function createMerchantSettlementBatch(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: { idempotencyKey: string; merchantId: string; createdAt: number }
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const existing = state.settlementBatches.find((batch) => batch.idempotencyKey === key);
  if (existing) {
    const linked = existing.paymentIds.every((id) =>
      state.paymentInstructions.some((payment) => payment.id === id &&
        payment.merchantId === existing.merchantId && payment.clearingBatchId === existing.id));
    const same = existing.merchantId === input.merchantId && linked &&
      existing.createdAt === Math.floor(input.createdAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same merchant settlement batch has already been created.', { duplicate: true, batch: existing })
      : fail(state, personalFinance, banking, 'The settlement batch key was already used with different data.', 'MERCHANT_BATCH_IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.settlementBatches.length >= WALLET_PAYMENTS_MAX_BATCHES ||
      !validTimestamp(input.createdAt)) {
    return fail(state, personalFinance, banking, 'Invalid merchant batch metadata.', 'INVALID_MERCHANT_BATCH');
  }
  const merchant = merchantById(state, input.merchantId);
  if (!merchant || merchant.status !== 'ACTIVE') {
    return fail(state, personalFinance, banking, 'Merchant/acquirer is inactive.', 'MERCHANT_NOT_ACTIVE');
  }
  const pending = state.paymentInstructions.filter((payment) =>
    payment.merchantId === merchant.id && payment.status === 'CAPTURED' && payment.clearingBatchId === null);
  if (pending.length === 0) {
    return fail(state, personalFinance, banking, 'No captured payments are awaiting merchant settlement.', 'NO_CAPTURED_MERCHANT_PAYMENTS');
  }
  const grossAmount = pending.reduce((sum, payment) => add(sum, payment.principalAmount), ZERO);
  const merchantFeeAmount = pending.reduce((sum, payment) => add(sum, payment.merchantFeeAmount), ZERO);
  const merchantNetAmount = sub(grossAmount, merchantFeeAmount);
  if (!validMoney(merchantNetAmount, true) || cmp(merchantFeeAmount, grossAmount) > 0) {
    return fail(state, personalFinance, banking, 'Total fee melebihi gross settlement.', 'MERCHANT_SETTLEMENT_TOTAL_INVALID');
  }
  const id = batchId(key);
  const batch: MerchantSettlementBatch = {
    id,
    idempotencyKey: key,
    merchantId: merchant.id,
    paymentIds: pending.map((payment) => payment.id),
    grossAmount,
    merchantFeeAmount,
    merchantNetAmount,
    createdAt: Math.floor(input.createdAt),
    settlementDueAt: Math.floor(input.createdAt + merchant.settlementDelayMs),
    settledAt: null,
    status: 'READY',
    failureCode: null,
  };
  const nextState: WalletPaymentsState = {
    ...state,
    settlementBatches: [...state.settlementBatches, batch],
    paymentInstructions: state.paymentInstructions.map((payment) =>
      pending.some((item) => item.id === payment.id) ? { ...payment, clearingBatchId: batch.id } : payment),
  };
  if (!reconcileWalletPayments(nextState, personalFinance, banking).ok) {
    return fail(state, personalFinance, banking, 'Settlement batch canceled because reconciliation failed.', 'MERCHANT_BATCH_RECONCILIATION_FAILED');
  }
  return succeed(nextState, personalFinance, banking, 'Merchant batch created. Gross, acquirer fees, and net settlement have been reconciled.', { batch });
}

export function settleMerchantSettlementBatch(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  batchIdValue: string,
  settledAt: number
): WalletPaymentCommandResult {
  const batch = state.settlementBatches.find((item) => item.id === batchIdValue);
  if (!batch || !validTimestamp(settledAt)) {
    return fail(state, personalFinance, banking, 'Merchant batch not found or invalid settlement timestamp.', 'MERCHANT_BATCH_NOT_FOUND');
  }
  if (batch.status === 'SETTLED') {
    return succeed(state, personalFinance, banking, 'Merchant batch is already settled; replay does not pay twice.', { duplicate: true, batch });
  }
  if (batch.status !== 'READY' && batch.status !== 'EXCEPTION') {
    return fail(state, personalFinance, banking, 'Batch status does not permit settlement.', 'MERCHANT_BATCH_INVALID_STATE');
  }
  if (settledAt < batch.settlementDueAt) {
    return succeed(state, personalFinance, banking, 'Merchant batch is awaiting its settlement window.', { duplicate: true, batch, reasonCode: 'SETTLEMENT_NOT_DUE' });
  }
  const merchant = merchantById(state, batch.merchantId);
  const payments = batch.paymentIds.map((id) => state.paymentInstructions.find((item) => item.id === id));
  if (!merchant || merchant.status !== 'ACTIVE' ||
      payments.some((payment) => !payment || payment.status !== 'CAPTURED' || payment.clearingBatchId !== batch.id)) {
    const failed: MerchantSettlementBatch = {
      ...batch,
      status: 'EXCEPTION',
      failureCode: 'MERCHANT_SETTLEMENT_PRECONDITION_FAILED',
      settledAt: null,
    };
    const nextState = {
      ...state,
      settlementBatches: state.settlementBatches.map((item) => item.id === batch.id ? failed : item),
    };
    return succeed(nextState, personalFinance, banking, 'Merchant settlement was atomically held; no payment was marked as complete.', {
      batch: failed, reasonCode: failed.failureCode ?? 'MERCHANT_SETTLEMENT_PRECONDITION_FAILED',
    });
  }
  const nextPayments = state.paymentInstructions.map((payment) =>
    batch.paymentIds.includes(payment.id)
      ? { ...payment, status: 'SETTLED' as const }
      : payment);
  const settledBatch: MerchantSettlementBatch = {
    ...batch,
    status: 'SETTLED',
    settledAt: Math.floor(settledAt),
    failureCode: null,
  };
  const nextState = {
    ...state,
    paymentInstructions: nextPayments,
    settlementBatches: state.settlementBatches.map((item) => item.id === batch.id ? settledBatch : item),
  };
  if (!reconcileWalletPayments(nextState, personalFinance, banking).ok) {
    return fail(state, personalFinance, banking, 'Merchant settlement canceled because reconciliation failed.', 'MERCHANT_SETTLEMENT_RECONCILIATION_FAILED');
  }
  return succeed(nextState, personalFinance, banking, 'Merchant settlement completed exactly once. Net merchant proceeds equal gross minus the acquirer fee.', {
    batch: settledBatch,
  });
}

export function refundMerchantPayment(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: WalletPaymentsState,
  input: { idempotencyKey: string; paymentInstructionId: string; amount: BigNum; refundedAt: number }
): WalletPaymentCommandResult {
  const key = input.idempotencyKey.trim();
  const id = refundId(key);
  const existing = state.refunds.find((refund) => refund.idempotencyKey === key);
  if (existing) {
    const same = existing.paymentInstructionId === input.paymentInstructionId &&
      eq(existing.amount, input.amount) && existing.refundedAt === Math.floor(input.refundedAt);
    return same
      ? succeed(state, personalFinance, banking, 'The same refund has already been recorded.', { duplicate: true, refund: existing })
      : fail(state, personalFinance, banking, 'The refund key was already used with different data.', 'REFUND_IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || state.refunds.length >= WALLET_PAYMENTS_MAX_REFUNDS ||
      !validMoney(input.amount) || !validTimestamp(input.refundedAt)) {
    return fail(state, personalFinance, banking, 'Invalid refund data.', 'INVALID_MERCHANT_REFUND');
  }
  const payment = state.paymentInstructions.find((item) => item.id === input.paymentInstructionId);
  if (!payment || !['SETTLED', 'PARTIALLY_REFUNDED'].includes(payment.status)) {
    return fail(state, personalFinance, banking, 'Refunds are only available for settled payments.', 'REFUND_NOT_AVAILABLE');
  }
  const remaining = sub(payment.principalAmount, payment.refundedAmount);
  if (cmp(input.amount, remaining) > 0) {
    return fail(state, personalFinance, banking, 'The refund amount exceeds the remaining value of the original payment.', 'REFUND_EXCEEDS_CAPTURE');
  }
  const posting = postPersonalCredit(personalFinance, {
    idempotencyKey: 'merchant-refund:' + key,
    sourceType: 'merchant-refund',
    sourceReference: payment.id,
    amount: input.amount,
    postedAt: input.refundedAt,
    description: 'Refund BV-QR · ' + payment.merchantId,
    personalAccountCode: payment.sourceAccountCode,
    counterAccountCode: 'CLEARING.MERCHANT.REFUND.' + payment.merchantId.toUpperCase().replace(/[^A-Z0-9_-]/g, '_'),
  });
  if (!posting.ok || !posting.transaction) {
    return fail(state, personalFinance, banking, posting.message, 'MERCHANT_REFUND_POSTING_FAILED');
  }
  const refund: WalletPaymentRefund = {
    id,
    idempotencyKey: key,
    paymentInstructionId: payment.id,
    amount: input.amount,
    sourceAccountCode: payment.sourceAccountCode,
    transactionId: posting.transaction.transactionId,
    refundedAt: Math.floor(input.refundedAt),
  };
  const refundedAmount = add(payment.refundedAmount, input.amount);
  const updatedPayment: WalletPaymentInstruction = {
    ...payment,
    refundedAmount,
    status: eq(refundedAmount, payment.principalAmount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
  };
  const nextState = {
    ...state,
    refunds: [...state.refunds, refund],
    paymentInstructions: state.paymentInstructions.map((item) => item.id === payment.id ? updatedPayment : item),
  };
  if (!reconcilePersonalFinance(posting.state).ok ||
      !reconcileWalletPayments(nextState, posting.state, banking).ok) {
    return fail(state, personalFinance, banking, 'Refund canceled because journal reconciliation or the refund limit check failed.', 'MERCHANT_REFUND_RECONCILIATION_FAILED');
  }
  return succeed(nextState, posting.state, banking, 'Refund posted to the source account. The cumulative refund remains capped at the original captured amount.', { refund });
}

export function serializeWalletPaymentsState(state: WalletPaymentsState): SerializedWalletPaymentsState {
  return {
    ...state,
    providers: state.providers.map((item) => ({ ...item, supportsQrMode: [...item.supportsQrMode] })),
    walletAccounts: state.walletAccounts.map((item) => ({ ...item })),
    contacts: state.contacts.map((item) => ({ ...item })),
    movements: state.movements.map((item) => ({ ...item, amount: serializeBN(item.amount) })),
    walletTransfers: state.walletTransfers.map((item) => ({
      ...item,
      principalAmount: serializeBN(item.principalAmount),
      feeAmount: serializeBN(item.feeAmount),
      reservedAmount: serializeBN(item.reservedAmount),
    })),
    merchants: state.merchants.map((item) => ({ ...item })),
    qrCodes: state.qrCodes.map((item) => ({
      ...item,
      amount: item.amount === null ? null : serializeBN(item.amount),
    })),
    paymentInstructions: state.paymentInstructions.map((item) => ({
      ...item,
      principalAmount: serializeBN(item.principalAmount),
      merchantFeeAmount: serializeBN(item.merchantFeeAmount),
      refundedAmount: serializeBN(item.refundedAmount),
    })),
    settlementBatches: state.settlementBatches.map((item) => ({
      ...item,
      paymentIds: [...item.paymentIds],
      grossAmount: serializeBN(item.grossAmount),
      merchantFeeAmount: serializeBN(item.merchantFeeAmount),
      merchantNetAmount: serializeBN(item.merchantNetAmount),
    })),
    refunds: state.refunds.map((item) => ({ ...item, amount: serializeBN(item.amount) })),
  };
}

export function deserializeWalletPaymentsState(raw: unknown): WalletPaymentsState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== WALLET_PAYMENTS_SCHEMA_VERSION ||
      !Array.isArray(value.providers) || !Array.isArray(value.walletAccounts) ||
      !Array.isArray(value.contacts) || !Array.isArray(value.movements) ||
      !Array.isArray(value.walletTransfers) || !Array.isArray(value.merchants) ||
      !Array.isArray(value.qrCodes) || !Array.isArray(value.paymentInstructions) ||
      !Array.isArray(value.settlementBatches) || !Array.isArray(value.refunds) ||
      !Number.isSafeInteger(value.nextSequence) || Number(value.nextSequence) < 1 ||
      value.providers.length > 20 || value.walletAccounts.length > 100 ||
      value.contacts.length > 5000 || value.movements.length > WALLET_PAYMENTS_MAX_MOVEMENTS ||
      value.walletTransfers.length > WALLET_PAYMENTS_MAX_TRANSFERS ||
      value.merchants.length > 1000 || value.qrCodes.length > WALLET_PAYMENTS_MAX_QR_CODES ||
      value.paymentInstructions.length > WALLET_PAYMENTS_MAX_PAYMENTS ||
      value.settlementBatches.length > WALLET_PAYMENTS_MAX_BATCHES ||
      value.refunds.length > WALLET_PAYMENTS_MAX_REFUNDS) return null;

  const providers: WalletProvider[] = [];
  for (const rawProvider of value.providers) {
    if (!rawProvider || typeof rawProvider !== 'object') return null;
    const item = rawProvider as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.displayName !== 'string' ||
        typeof item.providerType !== 'string' || typeof item.currency !== 'string' ||
        typeof item.status !== 'string' || item.simulationOnly !== true ||
        !Array.isArray(item.supportsQrMode) ||
        !['number'].includes(typeof item.maximumSingleTopUpUsd) ||
        !Number.isFinite(item.walletTransferFeeUsd) ||
        typeof item.maximumDailyTopUpUsd !== 'number' ||
        typeof item.maximumSingleCashOutUsd !== 'number' ||
        typeof item.maximumDailyCashOutUsd !== 'number' ||
        typeof item.maximumSingleTransferUsd !== 'number' ||
        typeof item.maximumDailyTransferUsd !== 'number' ||
        typeof item.maximumSinglePaymentUsd !== 'number' ||
        typeof item.maximumDailyPaymentUsd !== 'number' ||
        typeof item.simulationPolicyVersion !== 'number') return null;
    providers.push({ ...item, supportsQrMode: item.supportsQrMode.filter((mode): mode is WalletQrMode => mode === 'MPM_STATIC' || mode === 'MPM_DYNAMIC') } as unknown as WalletProvider);
  }

  const walletAccounts: WalletAccount[] = [];
  for (const rawWallet of value.walletAccounts) {
    if (!rawWallet || typeof rawWallet !== 'object') return null;
    const item = rawWallet as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.ownerId !== 'string' ||
        typeof item.providerId !== 'string' || typeof item.providerNameSnapshot !== 'string' ||
        typeof item.displayName !== 'string' || typeof item.ledgerAccountCode !== 'string' ||
        typeof item.virtualWalletId !== 'string' || item.currency !== 'USD' ||
        typeof item.status !== 'string' || typeof item.openedAt !== 'number' ||
        (item.closedAt !== null && typeof item.closedAt !== 'number')) return null;
    walletAccounts.push(item as unknown as WalletAccount);
  }

  const contacts: WalletContact[] = [];
  for (const rawContact of value.contacts) {
    if (!rawContact || typeof rawContact !== 'object') return null;
    const item = rawContact as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.providerId !== 'string' ||
        typeof item.displayName !== 'string' || typeof item.maskedWalletId !== 'string' ||
        typeof item.status !== 'string' || item.simulationOnly !== true) return null;
    contacts.push(item as unknown as WalletContact);
  }

  const movements: WalletMovement[] = [];
  for (const rawMovement of value.movements) {
    if (!rawMovement || typeof rawMovement !== 'object') return null;
    const item = rawMovement as Record<string, unknown>;
    const amount = deserializeBN(item.amount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.type !== 'string' || typeof item.bankAccountId !== 'string' ||
        typeof item.walletAccountId !== 'string' || !isValidBN(amount) ||
        typeof item.transactionId !== 'string' || typeof item.postedAt !== 'number') return null;
    movements.push({ ...(item as unknown as WalletMovement), amount });
  }

  const walletTransfers: WalletTransfer[] = [];
  for (const rawTransfer of value.walletTransfers) {
    if (!rawTransfer || typeof rawTransfer !== 'object') return null;
    const item = rawTransfer as Record<string, unknown>;
    const principalAmount = deserializeBN(item.principalAmount, ZERO);
    const feeAmount = deserializeBN(item.feeAmount, ZERO);
    const reservedAmount = deserializeBN(item.reservedAmount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.walletAccountId !== 'string' || typeof item.contactId !== 'string' ||
        !isValidBN(principalAmount) || !isValidBN(feeAmount) || !isValidBN(reservedAmount) ||
        typeof item.holdId !== 'string' || typeof item.status !== 'string' ||
        typeof item.submittedAt !== 'number' ||
        (item.settledAt !== null && typeof item.settledAt !== 'number') ||
        (item.transactionId !== null && typeof item.transactionId !== 'string') ||
        (item.feeTransactionId !== null && typeof item.feeTransactionId !== 'string')) return null;
    walletTransfers.push({ ...(item as unknown as WalletTransfer), principalAmount, feeAmount, reservedAmount });
  }

  const merchants: WalletMerchant[] = [];
  for (const rawMerchant of value.merchants) {
    if (!rawMerchant || typeof rawMerchant !== 'object') return null;
    const item = rawMerchant as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.displayName !== 'string' ||
        typeof item.category !== 'string' || typeof item.acquirerProviderId !== 'string' ||
        typeof item.settlementAccountCode !== 'string' || typeof item.status !== 'string' ||
        typeof item.merchantFeeBps !== 'number' || typeof item.fixedFeeUsd !== 'number' ||
        typeof item.settlementDelayMs !== 'number' || typeof item.feePolicyVersion !== 'number' ||
        typeof item.createdAt !== 'number' ||
        (item.approvedAt !== null && typeof item.approvedAt !== 'number')) return null;
    merchants.push(item as unknown as WalletMerchant);
  }

  const qrCodes: WalletQrCode[] = [];
  for (const rawQr of value.qrCodes) {
    if (!rawQr || typeof rawQr !== 'object') return null;
    const item = rawQr as Record<string, unknown>;
    const amount = item.amount === null ? null : deserializeBN(item.amount, ZERO);
    if (typeof item.id !== 'string' || typeof item.code !== 'string' ||
        typeof item.merchantId !== 'string' || typeof item.mode !== 'string' ||
        (amount !== null && !isValidBN(amount)) || typeof item.status !== 'string' ||
        typeof item.createdAt !== 'number' ||
        (item.expiresAt !== null && typeof item.expiresAt !== 'number') ||
        (item.reservedByInstructionId !== null && typeof item.reservedByInstructionId !== 'string') ||
        (item.consumedByInstructionId !== null && typeof item.consumedByInstructionId !== 'string')) return null;
    qrCodes.push({ ...(item as unknown as WalletQrCode), amount });
  }

  const paymentInstructions: WalletPaymentInstruction[] = [];
  for (const rawPayment of value.paymentInstructions) {
    if (!rawPayment || typeof rawPayment !== 'object') return null;
    const item = rawPayment as Record<string, unknown>;
    const principalAmount = deserializeBN(item.principalAmount, ZERO);
    const merchantFeeAmount = deserializeBN(item.merchantFeeAmount, ZERO);
    const refundedAmount = deserializeBN(item.refundedAmount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.qrCodeId !== 'string' || typeof item.merchantId !== 'string' ||
        typeof item.sourceKind !== 'string' || typeof item.sourceId !== 'string' ||
        typeof item.sourceAccountCode !== 'string' ||
        !isValidBN(principalAmount) || !isValidBN(merchantFeeAmount) || !isValidBN(refundedAmount) ||
        typeof item.holdId !== 'string' || typeof item.status !== 'string' ||
        typeof item.initiatedAt !== 'number' ||
        (item.capturedAt !== null && typeof item.capturedAt !== 'number') ||
        (item.clearingBatchId !== null && typeof item.clearingBatchId !== 'string') ||
        (item.transactionId !== null && typeof item.transactionId !== 'string') ||
        typeof item.feePolicyVersion !== 'number') return null;
    paymentInstructions.push({ ...(item as unknown as WalletPaymentInstruction), principalAmount, merchantFeeAmount, refundedAmount });
  }

  const settlementBatches: MerchantSettlementBatch[] = [];
  for (const rawBatch of value.settlementBatches) {
    if (!rawBatch || typeof rawBatch !== 'object') return null;
    const item = rawBatch as Record<string, unknown>;
    const grossAmount = deserializeBN(item.grossAmount, ZERO);
    const merchantFeeAmount = deserializeBN(item.merchantFeeAmount, ZERO);
    const merchantNetAmount = deserializeBN(item.merchantNetAmount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.merchantId !== 'string' || !Array.isArray(item.paymentIds) ||
        !isValidBN(grossAmount) || !isValidBN(merchantFeeAmount) || !isValidBN(merchantNetAmount) ||
        typeof item.createdAt !== 'number' || typeof item.settlementDueAt !== 'number' ||
        (item.settledAt !== null && typeof item.settledAt !== 'number') ||
        typeof item.status !== 'string' ||
        (item.failureCode !== null && typeof item.failureCode !== 'string')) return null;
    settlementBatches.push({
      ...(item as unknown as MerchantSettlementBatch),
      paymentIds: item.paymentIds.filter((id): id is string => typeof id === 'string'),
      grossAmount,
      merchantFeeAmount,
      merchantNetAmount,
    });
  }

  const refunds: WalletPaymentRefund[] = [];
  for (const rawRefund of value.refunds) {
    if (!rawRefund || typeof rawRefund !== 'object') return null;
    const item = rawRefund as Record<string, unknown>;
    const amount = deserializeBN(item.amount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.paymentInstructionId !== 'string' || !isValidBN(amount) ||
        typeof item.sourceAccountCode !== 'string' || typeof item.transactionId !== 'string' ||
        typeof item.refundedAt !== 'number') return null;
    refunds.push({ ...(item as unknown as WalletPaymentRefund), amount });
  }

  return {
    version: WALLET_PAYMENTS_SCHEMA_VERSION,
    providers,
    walletAccounts,
    contacts,
    movements,
    walletTransfers,
    merchants,
    qrCodes,
    paymentInstructions,
    settlementBatches,
    refunds,
    nextSequence: Number(value.nextSequence),
  };
}
