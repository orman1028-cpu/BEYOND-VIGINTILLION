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
  BANK_ACCOUNT_PRODUCTS,
  BANK_INSTITUTIONS,
  reconcileBanking,
  type BankAccount,
  type BankingState,
} from './banking';
import {
  capturePersonalAuthorizationTransferHold,
  getPersonalAccountAvailableBalance,
  postPersonalDebit,
  reconcilePersonalFinance,
  releasePersonalAuthorizationHold,
  reservePersonalAuthorizationHold,
  type PersonalFinanceState,
} from './core';
import type { WorldInfrastructureContext } from '../causal/types';

export const INTERBANK_SCHEMA_VERSION = 1 as const;
export const INTERBANK_MAX_INSTRUCTIONS = 5000;
export const INTERBANK_MAX_MESSAGES = 20_000;
export const INTERBANK_MAX_BATCHES = 2000;
export const INTERBANK_MAX_EXCEPTIONS = 2000;
export const INTERBANK_SIMULATION_NOTICE =
  'In-game fictional clearing network only. All BV Instant and BV Batch transfers exist solely inside Beyond Vigintillion.';

export type InterbankRailId = 'BI_FAST_SIM' | 'SKNBI_SIM';
export type InterbankInstructionStatus =
  | 'SUBMITTED'
  | 'ROUTED'
  | 'CLEARED'
  | 'SETTLED'
  | 'CANCELLED'
  | 'RETURN_PENDING'
  | 'RETURNED';
export type InterbankBatchStatus = 'CLEARED' | 'SETTLED' | 'EXCEPTION';

export interface InterbankRailPolicy {
  id: InterbankRailId;
  displayName: string;
  processingMode: 'REAL_TIME_SIM' | 'DEFERRED_BATCH_SIM';
  feeUsd: number;
  maximumSingleTransferUsd: number;
  maximumDailyTransferUsd: number;
  settlementDelayMs: number;
  simulationPolicyVersion: 1;
}

export const INTERBANK_RAILS: readonly InterbankRailPolicy[] = [
  {
    id: 'BI_FAST_SIM',
    displayName: 'BV Instant Rail',
    processingMode: 'REAL_TIME_SIM',
    feeUsd: 0.25,
    maximumSingleTransferUsd: 10_000,
    maximumDailyTransferUsd: 25_000,
    settlementDelayMs: 0,
    simulationPolicyVersion: 1,
  },
  {
    id: 'SKNBI_SIM',
    displayName: 'BV Batch Clearing',
    processingMode: 'DEFERRED_BATCH_SIM',
    feeUsd: 0.10,
    maximumSingleTransferUsd: 10_000,
    maximumDailyTransferUsd: 25_000,
    settlementDelayMs: 86_400_000,
    simulationPolicyVersion: 1,
  },
];

export interface InterbankParticipant {
  id: string;
  institutionId: string;
  routingCode: string;
  status: 'ACTIVE' | 'SUSPENDED';
  simulationOnly: true;
}

export interface InterbankInstruction {
  id: string;
  idempotencyKey: string;
  sourceAccountId: string;
  destinationAccountId: string;
  sourceInstitutionId: string;
  destinationInstitutionId: string;
  railId: InterbankRailId;
  principalAmount: BigNum;
  feeAmount: BigNum;
  reservedAmount: BigNum;
  holdId: string;
  status: InterbankInstructionStatus;
  submittedAt: number;
  routedAt: number | null;
  clearingBatchId: string | null;
  settlementDueAt: number;
  settledAt: number | null;
  coreTransactionId: string | null;
  feeTransactionId: string | null;
  returnOf: string | null;
  returnInstructionId: string | null;
  failureCode: string | null;
}

export interface InterbankMessage {
  id: string;
  messageKey: string;
  instructionId: string;
  messageType:
    | 'TRANSFER_SUBMITTED'
    | 'TRANSFER_ROUTED'
    | 'TRANSFER_CLEARED'
    | 'TRANSFER_SETTLED'
    | 'TRANSFER_CANCELLED'
    | 'RETURN_REQUESTED';
  status: 'ACCEPTED' | 'DUPLICATE';
  createdAt: number;
}

export interface InterbankParticipantPosition {
  participantId: string;
  grossDebits: BigNum;
  grossCredits: BigNum;
  netPayable: BigNum;
  transactionCount: number;
}

export interface InterbankClearingBatch {
  id: string;
  idempotencyKey: string;
  railId: InterbankRailId;
  status: InterbankBatchStatus;
  instructionIds: string[];
  participantPositions: InterbankParticipantPosition[];
  totalPrincipal: BigNum;
  totalNetworkFees: BigNum;
  createdAt: number;
  settlementDueAt: number;
  settledAt: number | null;
  failureCode: string | null;
}

export interface InterbankException {
  id: string;
  instructionId: string;
  batchId: string | null;
  code: string;
  message: string;
  createdAt: number;
  status: 'OPEN' | 'RESOLVED';
  resolvedAt: number | null;
}

export interface InterbankState {
  version: typeof INTERBANK_SCHEMA_VERSION;
  participants: InterbankParticipant[];
  instructions: InterbankInstruction[];
  messages: InterbankMessage[];
  clearingBatches: InterbankClearingBatch[];
  exceptions: InterbankException[];
  nextBatchSequence: number;
}

export interface SerializedInterbankParticipantPosition extends Omit<
  InterbankParticipantPosition,
  'grossDebits' | 'grossCredits' | 'netPayable'
> {
  grossDebits: SerializedBigNum;
  grossCredits: SerializedBigNum;
  netPayable: SerializedBigNum;
}

export interface SerializedInterbankInstruction extends Omit<
  InterbankInstruction,
  'principalAmount' | 'feeAmount' | 'reservedAmount'
> {
  principalAmount: SerializedBigNum;
  feeAmount: SerializedBigNum;
  reservedAmount: SerializedBigNum;
}

export interface SerializedInterbankClearingBatch extends Omit<
  InterbankClearingBatch,
  'totalPrincipal' | 'totalNetworkFees' | 'participantPositions'
> {
  totalPrincipal: SerializedBigNum;
  totalNetworkFees: SerializedBigNum;
  participantPositions: SerializedInterbankParticipantPosition[];
}

export interface SerializedInterbankState extends Omit<InterbankState, 'instructions' | 'clearingBatches'> {
  instructions: SerializedInterbankInstruction[];
  clearingBatches: SerializedInterbankClearingBatch[];
}

export interface InterbankCommandResult {
  ok: boolean;
  duplicate: boolean;
  state: InterbankState;
  banking: BankingState;
  personalFinance: PersonalFinanceState;
  instruction?: InterbankInstruction;
  batch?: InterbankClearingBatch;
  message: string;
  reasonCode?: string;
}

const railById = new Map(INTERBANK_RAILS.map((rail) => [rail.id, rail]));
const productById = new Map(BANK_ACCOUNT_PRODUCTS.map((product) => [product.id, product]));
const institutionById = new Map(BANK_INSTITUTIONS.map((institution) => [institution.id, institution]));

function createParticipants(): InterbankParticipant[] {
  return BANK_INSTITUTIONS.map((institution) => ({
    id: 'ibp-' + institution.id,
    institutionId: institution.id,
    routingCode: 'BV' + institution.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
    status: 'ACTIVE',
    simulationOnly: true,
  }));
}

function validTimestamp(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function validPositiveAmount(amount: BigNum): boolean {
  if (!isValidBN(amount) || !gt(amount, ZERO)) return false;
  const numeric = toNumberClamped(amount);
  return Number.isFinite(numeric) && numeric > 0 &&
    Number.isSafeInteger(Math.round(numeric * 100)) &&
    Math.abs(numeric * 100 - Math.round(numeric * 100)) < 1e-7;
}

function validNonNegativeAmount(amount: BigNum): boolean {
  if (!isValidBN(amount) || cmp(amount, ZERO) < 0) return false;
  const numeric = toNumberClamped(amount);
  return Number.isFinite(numeric) && numeric >= 0 &&
    Number.isSafeInteger(Math.round(numeric * 100)) &&
    Math.abs(numeric * 100 - Math.round(numeric * 100)) < 1e-7;
}

function instructionId(key: string): string {
  return 'ibpmt:' + encodeURIComponent(key);
}

function messageId(type: InterbankMessage['messageType'], instruction: string): string {
  return 'ibmsg:' + type.toLowerCase() + ':' + encodeURIComponent(instruction);
}

function fail(
  state: InterbankState,
  banking: BankingState,
  personalFinance: PersonalFinanceState,
  message: string,
  reasonCode?: string
): InterbankCommandResult {
  return { ok: false, duplicate: false, state, banking, personalFinance, message, reasonCode };
}

function success(
  state: InterbankState,
  banking: BankingState,
  personalFinance: PersonalFinanceState,
  message: string,
  options: {
    duplicate?: boolean;
    instruction?: InterbankInstruction;
    batch?: InterbankClearingBatch;
    reasonCode?: string;
  } = {}
): InterbankCommandResult {
  return {
    ok: true,
    duplicate: Boolean(options.duplicate),
    state,
    banking,
    personalFinance,
    ...(options.instruction ? { instruction: options.instruction } : {}),
    ...(options.batch ? { batch: options.batch } : {}),
    message,
    ...(options.reasonCode ? { reasonCode: options.reasonCode } : {}),
  };
}

function appendMessage(
  state: InterbankState,
  instruction: InterbankInstruction,
  messageType: InterbankMessage['messageType'],
  createdAt: number
): InterbankState {
  const id = messageId(messageType, instruction.id);
  if (state.messages.some((message) => message.id === id)) return state;
  if (state.messages.length >= INTERBANK_MAX_MESSAGES) return state;
  const message: InterbankMessage = {
    id,
    messageKey: messageType + ':' + instruction.id,
    instructionId: instruction.id,
    messageType,
    status: 'ACCEPTED',
    createdAt: Math.floor(createdAt),
  };
  return { ...state, messages: [...state.messages, message] };
}

function appendException(
  state: InterbankState,
  instructionIdValue: string,
  batchId: string | null,
  code: string,
  message: string,
  createdAt: number
): InterbankState {
  const id = 'ibex:' + encodeURIComponent((batchId ?? instructionIdValue) + ':' + code);
  if (state.exceptions.some((exception) => exception.id === id)) return state;
  if (state.exceptions.length >= INTERBANK_MAX_EXCEPTIONS) return state;
  const exception: InterbankException = {
    id,
    instructionId: instructionIdValue,
    batchId,
    code,
    message: message.slice(0, 240),
    createdAt: Math.floor(createdAt),
    status: 'OPEN',
    resolvedAt: null,
  };
  return { ...state, exceptions: [...state.exceptions, exception] };
}

function accountById(banking: BankingState, id: string): BankAccount | undefined {
  return banking.accounts.find((account) => account.id === id);
}

function getParticipant(state: InterbankState, institutionId: string): InterbankParticipant | undefined {
  return state.participants.find((participant) => participant.institutionId === institutionId);
}

function getRail(railId: InterbankRailId): InterbankRailPolicy | undefined {
  return railById.get(railId);
}

export function createInitialInterbankState(): InterbankState {
  return {
    version: INTERBANK_SCHEMA_VERSION,
    participants: createParticipants(),
    instructions: [],
    messages: [],
    clearingBatches: [],
    exceptions: [],
    nextBatchSequence: 1,
  };
}

export function reconcileInterbankState(
  state: InterbankState,
  banking: BankingState,
  personalFinance: PersonalFinanceState
): { ok: boolean; errors: string[]; totalNetPayable: BigNum; totalNetworkFees: BigNum } {
  const errors: string[] = [];
  if (!state || state.version !== INTERBANK_SCHEMA_VERSION ||
      !Array.isArray(state.participants) || !Array.isArray(state.instructions) ||
      !Array.isArray(state.messages) || !Array.isArray(state.clearingBatches) ||
      !Array.isArray(state.exceptions)) {
    return { ok: false, errors: ['invalid-interbank-state'], totalNetPayable: ZERO, totalNetworkFees: ZERO };
  }
  if (state.instructions.length > INTERBANK_MAX_INSTRUCTIONS ||
      state.messages.length > INTERBANK_MAX_MESSAGES ||
      state.clearingBatches.length > INTERBANK_MAX_BATCHES ||
      state.exceptions.length > INTERBANK_MAX_EXCEPTIONS) errors.push('interbank-capacity-exceeded');

  const participantIds = new Set<string>();
  const participantInstitutions = new Set<string>();
  for (const institution of BANK_INSTITUTIONS) {
    const participant = state.participants.find((item) => item.institutionId === institution.id);
    if (!participant || participant.id !== 'ibp-' + institution.id ||
        participant.status !== 'ACTIVE' && participant.status !== 'SUSPENDED' ||
        participant.simulationOnly !== true || !participant.routingCode) {
      errors.push('missing-or-invalid-participant:' + institution.id);
    }
  }
  for (const participant of state.participants) {
    if (!institutionById.has(participant.institutionId) ||
        participant.id !== 'ibp-' + participant.institutionId ||
        !participant.routingCode || participantIds.has(participant.id) ||
        participantInstitutions.has(participant.institutionId) ||
        participant.simulationOnly !== true ||
        !['ACTIVE', 'SUSPENDED'].includes(participant.status)) {
      errors.push('invalid-participant:' + participant.id);
    }
    participantIds.add(participant.id);
    participantInstitutions.add(participant.institutionId);
  }
  if (state.participants.length !== BANK_INSTITUTIONS.length) errors.push('participant-registry-count-mismatch');

  const instructionsById = new Map<string, InterbankInstruction>();
  const instructionKeys = new Set<string>();
  const validStatuses: InterbankInstructionStatus[] = [
    'SUBMITTED', 'ROUTED', 'CLEARED', 'SETTLED', 'CANCELLED', 'RETURN_PENDING', 'RETURNED',
  ];
  let totalNetworkFees = ZERO;
  for (const instruction of state.instructions) {
    const source = accountById(banking, instruction.sourceAccountId);
    const destination = accountById(banking, instruction.destinationAccountId);
    const rail = getRail(instruction.railId);
    const hold = personalFinance.authorizationHolds.find((item) => item.id === instruction.holdId);
    if (!instruction.id || instruction.id !== instructionId(instruction.idempotencyKey) ||
        instructionsById.has(instruction.id) || !instruction.idempotencyKey ||
        instructionKeys.has(instruction.idempotencyKey) ||
        !source || !destination || source.id === destination.id ||
        source.institutionId !== instruction.sourceInstitutionId ||
        destination.institutionId !== instruction.destinationInstitutionId ||
        source.institutionId === destination.institutionId ||
        source.ledgerAccountCode === destination.ledgerAccountCode ||
        !rail || !getParticipant(state, source.institutionId) ||
        !getParticipant(state, destination.institutionId) ||
        !validPositiveAmount(instruction.principalAmount) ||
        !validNonNegativeAmount(instruction.feeAmount) ||
        !validNonNegativeAmount(instruction.reservedAmount) ||
        !eq(instruction.reservedAmount, add(instruction.principalAmount, instruction.feeAmount)) ||
        !instruction.holdId || !validTimestamp(instruction.submittedAt) ||
        !validTimestamp(instruction.settlementDueAt) ||
        !validStatuses.includes(instruction.status) ||
        (instruction.routedAt !== null && !validTimestamp(instruction.routedAt)) ||
        (instruction.settledAt !== null && !validTimestamp(instruction.settledAt))) {
      errors.push('invalid-interbank-instruction:' + instruction.id);
    }
    instructionsById.set(instruction.id, instruction);
    instructionKeys.add(instruction.idempotencyKey);
    totalNetworkFees = add(totalNetworkFees, instruction.feeAmount);

    if (source && destination) {
      if (instruction.status === 'SUBMITTED' || instruction.status === 'ROUTED' || instruction.status === 'CLEARED') {
        if (!hold || hold.status !== 'ACTIVE' ||
            hold.sourceReference !== instruction.id ||
            hold.accountCode !== source.ledgerAccountCode ||
            !eq(hold.amount, instruction.reservedAmount)) {
          errors.push('interbank-reservation-mismatch:' + instruction.id);
        }
      } else if (instruction.status === 'CANCELLED') {
        if (!hold || !['RELEASED', 'EXPIRED'].includes(hold.status) ||
            hold.sourceReference !== instruction.id ||
            hold.accountCode !== source.ledgerAccountCode ||
            !eq(hold.amount, instruction.reservedAmount)) {
          errors.push('interbank-cancelled-hold-mismatch:' + instruction.id);
        }
      } else {
        const coreTransaction = instruction.coreTransactionId
          ? personalFinance.transactions.find((item) => item.transactionId === instruction.coreTransactionId)
          : undefined;
        if (!hold || hold.status !== 'CAPTURED' ||
            hold.sourceReference !== instruction.id ||
            hold.accountCode !== source.ledgerAccountCode ||
            !eq(hold.amount, instruction.reservedAmount) ||
            !coreTransaction ||
            hold.capturedTransactionId !== coreTransaction.transactionId ||
            coreTransaction.sourceType !== 'interbank-transfer' ||
            coreTransaction.direction !== 'transfer' ||
            coreTransaction.accountCode !== source.ledgerAccountCode ||
            coreTransaction.destinationAccountCode !== destination.ledgerAccountCode ||
            !eq(coreTransaction.amount, instruction.principalAmount)) {
          errors.push('interbank-settlement-ledger-mismatch:' + instruction.id);
        }
        if (instruction.feeAmount && gt(instruction.feeAmount, ZERO)) {
          const fee = instruction.feeTransactionId
            ? personalFinance.transactions.find((item) => item.transactionId === instruction.feeTransactionId)
            : undefined;
          if (!fee || fee.sourceType !== 'interbank-fee' ||
              fee.direction !== 'debit' || fee.accountCode !== source.ledgerAccountCode ||
              !eq(fee.amount, instruction.feeAmount)) errors.push('interbank-fee-ledger-mismatch:' + instruction.id);
        } else if (instruction.feeTransactionId !== null) {
          errors.push('unexpected-interbank-fee-reference:' + instruction.id);
        }
        if (instruction.settledAt === null || instruction.coreTransactionId === null) {
          errors.push('settled-interbank-instruction-missing-posting:' + instruction.id);
        }
      }
    }
    if (instruction.status === 'SUBMITTED' && instruction.routedAt !== null) {
      errors.push('submitted-interbank-instruction-has-route-time:' + instruction.id);
    }
    const requiresRouteTime = ['ROUTED', 'CLEARED', 'SETTLED', 'RETURN_PENDING', 'RETURNED']
      .includes(instruction.status);
    if (requiresRouteTime && instruction.routedAt === null) {
      errors.push('routed-interbank-instruction-missing-route-time:' + instruction.id);
    }
    if (instruction.status === 'CANCELLED' && instruction.clearingBatchId !== null) {
      errors.push('cancelled-interbank-instruction-in-clearing-batch:' + instruction.id);
    }
    if (instruction.status === 'SUBMITTED' || instruction.status === 'ROUTED' || instruction.status === 'CANCELLED') {
      if (instruction.clearingBatchId !== null || instruction.settledAt !== null ||
          instruction.coreTransactionId !== null || instruction.feeTransactionId !== null) {
        errors.push('unsettled-interbank-instruction-has-posting:' + instruction.id);
      }
    }
    if (instruction.status === 'ROUTED' && instruction.clearingBatchId !== null) {
      errors.push('routed-interbank-instruction-already-batched:' + instruction.id);
    }
    if (instruction.status === 'CLEARED' && instruction.clearingBatchId === null) {
      errors.push('cleared-interbank-instruction-missing-batch:' + instruction.id);
    }
    if (instruction.returnOf) {
      const original = instructionsById.get(instruction.returnOf) ??
        state.instructions.find((item) => item.id === instruction.returnOf);
      const cancelledReturn = instruction.status === 'CANCELLED' &&
        Boolean(original && original.returnOf === null && original.status !== 'CANCELLED');
      if (!original || (!cancelledReturn &&
          (original.returnInstructionId !== instruction.id || original.status === 'CANCELLED'))) {
        errors.push('interbank-return-link-mismatch:' + instruction.id);
      }
    }
    if (instruction.returnInstructionId) {
      const returned = state.instructions.find((item) => item.id === instruction.returnInstructionId);
      if (!returned || returned.returnOf !== instruction.id ||
          !['RETURN_PENDING', 'RETURNED'].includes(instruction.status)) {
        errors.push('interbank-return-reference-mismatch:' + instruction.id);
      }
    }
  }

  const messageIds = new Set<string>();
  const messageKeys = new Set<string>();
  for (const message of state.messages) {
    if (!message.id || messageIds.has(message.id) || !message.messageKey ||
        messageKeys.has(message.messageKey) || !instructionsById.has(message.instructionId) ||
        !validTimestamp(message.createdAt) ||
        !['TRANSFER_SUBMITTED', 'TRANSFER_ROUTED', 'TRANSFER_CLEARED', 'TRANSFER_SETTLED', 'TRANSFER_CANCELLED', 'RETURN_REQUESTED'].includes(message.messageType) ||
        !['ACCEPTED', 'DUPLICATE'].includes(message.status)) {
      errors.push('invalid-interbank-message:' + message.id);
    }
    messageIds.add(message.id);
    messageKeys.add(message.messageKey);
  }

  let totalNetPayable = ZERO;
  const batchIds = new Set<string>();
  const batchKeys = new Set<string>();
  const batchedInstructionIds = new Set<string>();
  for (const batch of state.clearingBatches) {
    if (!batch.id || batch.id !== 'ibbatch:' + encodeURIComponent(batch.idempotencyKey) ||
        batchIds.has(batch.id) || !batch.idempotencyKey || batchKeys.has(batch.idempotencyKey) ||
        !railById.has(batch.railId) || !Array.isArray(batch.instructionIds) ||
        batch.instructionIds.length === 0 || !validNonNegativeAmount(batch.totalPrincipal) ||
        !validNonNegativeAmount(batch.totalNetworkFees) ||
        !validTimestamp(batch.createdAt) || !validTimestamp(batch.settlementDueAt) ||
        !['CLEARED', 'SETTLED', 'EXCEPTION'].includes(batch.status) ||
        (batch.settledAt !== null && !validTimestamp(batch.settledAt))) {
      errors.push('invalid-interbank-batch:' + batch.id);
      continue;
    }
    batchIds.add(batch.id);
    batchKeys.add(batch.idempotencyKey);
    const expectedPositions = new Map<string, { debit: BigNum; credit: BigNum; count: number }>();
    let expectedPrincipal = ZERO;
    let expectedFees = ZERO;
    for (const id of batch.instructionIds) {
      const instruction = instructionsById.get(id);
      if (!instruction || instruction.clearingBatchId !== batch.id ||
          instruction.railId !== batch.railId || batchedInstructionIds.has(id) ||
          !['CLEARED', 'SETTLED', 'RETURN_PENDING', 'RETURNED'].includes(instruction.status)) {
        errors.push('invalid-batch-instruction-reference:' + batch.id + ':' + id);
        continue;
      }
      batchedInstructionIds.add(id);
      expectedPrincipal = add(expectedPrincipal, instruction.principalAmount);
      expectedFees = add(expectedFees, instruction.feeAmount);
      const sourceParticipantId = 'ibp-' + instruction.sourceInstitutionId;
      const destinationParticipantId = 'ibp-' + instruction.destinationInstitutionId;
      const sourcePosition = expectedPositions.get(sourceParticipantId) ?? { debit: ZERO, credit: ZERO, count: 0 };
      const destinationPosition = expectedPositions.get(destinationParticipantId) ?? { debit: ZERO, credit: ZERO, count: 0 };
      expectedPositions.set(sourceParticipantId, {
        debit: add(sourcePosition.debit, instruction.principalAmount),
        credit: sourcePosition.credit,
        count: sourcePosition.count + 1,
      });
      expectedPositions.set(destinationParticipantId, {
        debit: destinationPosition.debit,
        credit: add(destinationPosition.credit, instruction.principalAmount),
        count: destinationPosition.count + 1,
      });
    }
    if (!eq(expectedPrincipal, batch.totalPrincipal) || !eq(expectedFees, batch.totalNetworkFees)) {
      errors.push('batch-total-mismatch:' + batch.id);
    }
    const actualPositions = new Map(batch.participantPositions.map((position) => [position.participantId, position]));
    if (actualPositions.size !== expectedPositions.size) errors.push('batch-participant-position-count-mismatch:' + batch.id);
    for (const [participantId, expected] of expectedPositions) {
      const actual = actualPositions.get(participantId);
      if (!actual || !eq(actual.grossDebits, expected.debit) ||
          !eq(actual.grossCredits, expected.credit) ||
          !eq(actual.netPayable, sub(expected.debit, expected.credit)) ||
          actual.transactionCount !== expected.count) {
        errors.push('batch-participant-position-mismatch:' + batch.id + ':' + participantId);
      }
      totalNetPayable = add(totalNetPayable, actual?.netPayable ?? ZERO);
    }
    const batchNet = batch.participantPositions.reduce((sum, position) => add(sum, position.netPayable), ZERO);
    if (!eq(batchNet, ZERO)) errors.push('clearing-batch-does-not-net-to-zero:' + batch.id);
    if (batch.status === 'SETTLED') {
      if (batch.settledAt === null || batch.instructionIds.some((id) => {
        const item = instructionsById.get(id);
        return !item || !['SETTLED', 'RETURN_PENDING', 'RETURNED'].includes(item.status);
      })) errors.push('settled-batch-has-unsettled-instructions:' + batch.id);
    } else if (batch.settledAt !== null) {
      errors.push('unsettled-batch-has-settled-time:' + batch.id);
    }
    if (batch.status === 'EXCEPTION' && !batch.failureCode) errors.push('exception-batch-missing-code:' + batch.id);
  }
  for (const instruction of state.instructions) {
    if (instruction.status === 'CLEARED' || instruction.status === 'SETTLED' ||
        instruction.status === 'RETURN_PENDING' || instruction.status === 'RETURNED') {
      if (!instruction.clearingBatchId || !batchIds.has(instruction.clearingBatchId)) {
        errors.push('instruction-missing-clearing-batch:' + instruction.id);
      }
    }
  }
  for (const exception of state.exceptions) {
    if (!exception.id || !instructionsById.has(exception.instructionId) ||
        (exception.batchId !== null && !batchIds.has(exception.batchId)) ||
        !exception.code || !exception.message || !validTimestamp(exception.createdAt) ||
        !['OPEN', 'RESOLVED'].includes(exception.status) ||
        (exception.resolvedAt !== null && !validTimestamp(exception.resolvedAt))) {
      errors.push('invalid-interbank-exception:' + exception.id);
    }
  }
  if (!Number.isSafeInteger(state.nextBatchSequence) || state.nextBatchSequence < 1) {
    errors.push('invalid-next-batch-sequence');
  }
  return { ok: errors.length === 0, errors, totalNetPayable, totalNetworkFees };
}

function accountAndRailValidation(
  state: InterbankState,
  banking: BankingState,
  sourceAccountId: string,
  destinationAccountId: string,
  railId: InterbankRailId
): { source?: BankAccount; destination?: BankAccount; message?: string; code?: string } {
  const source = accountById(banking, sourceAccountId);
  const destination = accountById(banking, destinationAccountId);
  const rail = getRail(railId);
  if (!source || !destination || source.id === destination.id) {
    return { message: 'Select different source and destination accounts.', code: 'ACCOUNT_SELECTION_INVALID' };
  }
  if (source.status !== 'ACTIVE' || destination.status !== 'ACTIVE') {
    return { message: 'Both accounts must be active for an interbank transfer.', code: 'ACCOUNT_NOT_ACTIVE' };
  }
  if (source.institutionId === destination.institutionId) {
    return { message: 'Interbank transfers require accounts at two different banking institutions.', code: 'NOT_INTERBANK' };
  }
  if (!rail || !getParticipant(state, source.institutionId) || !getParticipant(state, destination.institutionId)) {
    return { message: 'The transfer rail or network participant is unavailable.', code: 'NETWORK_UNAVAILABLE' };
  }
  if (getParticipant(state, source.institutionId)?.status !== 'ACTIVE' ||
      getParticipant(state, destination.institutionId)?.status !== 'ACTIVE') {
    return { message: 'One of the network participants is suspended.', code: 'PARTICIPANT_SUSPENDED' };
  }
  return { source, destination };
}

function submitInterbankTransferInternal(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  input: {
    idempotencyKey: string;
    sourceAccountId: string;
    destinationAccountId: string;
    railId: InterbankRailId;
    principalAmount: BigNum;
    submittedAt: number;
    returnOf?: string | null;
  },
  feeOverrideUsd?: number,
  infraContext?: WorldInfrastructureContext
): InterbankCommandResult {
  const key = input.idempotencyKey.trim();
  const id = instructionId(key);
  const existing = state.instructions.find((item) => item.idempotencyKey === key);
  const fee = feeOverrideUsd === undefined
    ? getRail(input.railId)?.feeUsd
    : feeOverrideUsd;
  if (existing) {
    const same = existing.sourceAccountId === input.sourceAccountId &&
      existing.destinationAccountId === input.destinationAccountId &&
      existing.railId === input.railId &&
      eq(existing.principalAmount, input.principalAmount) &&
      existing.submittedAt === Math.floor(input.submittedAt) &&
      existing.returnOf === (input.returnOf ?? null) &&
      fee !== undefined && eq(existing.feeAmount, fromNumber(fee));
    return same
      ? success(state, banking, personalFinance, 'The same interbank request has already been recorded.', {
        duplicate: true, instruction: existing,
      })
      : fail(state, banking, personalFinance, 'The idempotency key was already used for an instruction with different data.', 'IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || !validTimestamp(input.submittedAt) ||
      !validPositiveAmount(input.principalAmount) || !Number.isFinite(fee) || fee! < 0 ||
      !validNonNegativeAmount(fromNumber(fee!))) {
    return fail(state, banking, personalFinance, 'Invalid interbank transfer instruction data.', 'INVALID_TRANSFER_REQUEST');
  }
  if (state.instructions.length >= INTERBANK_MAX_INSTRUCTIONS ||
      state.messages.length >= INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Network history capacity is full; archive older history before creating a new instruction.', 'NETWORK_CAPACITY_REACHED');
  }
  const validation = accountAndRailValidation(
    state, banking, input.sourceAccountId, input.destinationAccountId, input.railId
  );
  if (!validation.source || !validation.destination) {
    return fail(state, banking, personalFinance, validation.message ?? 'Invalid transfer account.', validation.code);
  }
  const source = validation.source;
  const destination = validation.destination;
  if (infraContext?.essentialServicesEnabled) {
    if (!infraContext.communicationsAvailable) {
      return fail(state, banking, personalFinance, 'Telecommunications infrastructure is offline; interbank clearing unavailable.', 'INFRASTRUCTURE_COMMS_UNAVAILABLE');
    }
    if (!infraContext.financialServicesAvailable) {
      return fail(state, banking, personalFinance, 'Financial services infrastructure is offline; interbank clearing unavailable.', 'INFRASTRUCTURE_FINANCIAL_UNAVAILABLE');
    }
    if (infraContext.suspendedInstitutionIds.includes(source.institutionId) ||
        infraContext.suspendedInstitutionIds.includes(destination.institutionId)) {
      return fail(state, banking, personalFinance, 'One of the network participants is suspended.', 'PARTICIPANT_SUSPENDED');
    }
  }
  const rail = getRail(input.railId)!;
  const product = productById.get(source.productId);
  const principalUsd = toNumberClamped(input.principalAmount);
  if (!product || principalUsd > product.maximumSingleTransferUsd ||
      principalUsd > rail.maximumSingleTransferUsd) {
    return fail(state, banking, personalFinance, 'The amount exceeds the account or rail per-transaction limit.', 'SINGLE_TRANSFER_LIMIT');
  }
  const day = Math.floor(input.submittedAt / 86_400_000);
  const usedToday = state.instructions.reduce((sum, instruction) => {
    const counted = instruction.sourceAccountId === source.id &&
      instruction.status !== 'CANCELLED' &&
      instruction.status !== 'RETURNED' &&
      Math.floor(instruction.submittedAt / 86_400_000) === day;
    return counted ? add(sum, instruction.principalAmount) : sum;
  }, ZERO);
  const dailyLimit = Math.min(product.maximumDailyTransferUsd, rail.maximumDailyTransferUsd);
  if (cmp(add(usedToday, input.principalAmount), fromNumber(dailyLimit)) > 0) {
    return fail(state, banking, personalFinance, 'The amount exceeds the account or rail daily transfer limit.', 'DAILY_TRANSFER_LIMIT');
  }
  const feeAmount = fromNumber(fee!);
  const reservedAmount = add(input.principalAmount, feeAmount);
  if (cmp(getPersonalAccountAvailableBalance(personalFinance, source.ledgerAccountCode), reservedAmount) < 0) {
    return fail(state, banking, personalFinance, 'Available balance is insufficient to cover the transfer principal and network fee.', 'INSUFFICIENT_AVAILABLE_FUNDS');
  }
  const settlementDueAt = Math.floor(input.submittedAt) + rail.settlementDelayMs;
  const hold = reservePersonalAuthorizationHold(personalFinance, {
    idempotencyKey: 'interbank-hold:' + key,
    sourceReference: id,
    accountCode: source.ledgerAccountCode,
    amount: reservedAmount,
    reservedAt: input.submittedAt,
    expiresAt: settlementDueAt + 7 * 86_400_000,
  });
  if (!hold.ok || !hold.hold) {
    return fail(state, banking, personalFinance, hold.message, 'INTERBANK_RESERVATION_FAILED');
  }
  const instruction: InterbankInstruction = {
    id,
    idempotencyKey: key,
    sourceAccountId: source.id,
    destinationAccountId: destination.id,
    sourceInstitutionId: source.institutionId,
    destinationInstitutionId: destination.institutionId,
    railId: input.railId,
    principalAmount: input.principalAmount,
    feeAmount,
    reservedAmount,
    holdId: hold.hold.id,
    status: 'SUBMITTED',
    submittedAt: Math.floor(input.submittedAt),
    routedAt: null,
    clearingBatchId: null,
    settlementDueAt,
    settledAt: null,
    coreTransactionId: null,
    feeTransactionId: null,
    returnOf: input.returnOf ?? null,
    returnInstructionId: null,
    failureCode: null,
  };
  const instructionsWithReturnLink = state.instructions.map((item) =>
    input.returnOf && item.id === input.returnOf
      ? { ...item, status: 'RETURN_PENDING' as const, returnInstructionId: instruction.id }
      : item
  );
  let nextState = appendMessage(
    { ...state, instructions: [...instructionsWithReturnLink, instruction] },
    instruction,
    'TRANSFER_SUBMITTED',
    input.submittedAt
  );
  if (input.returnOf) {
    nextState = appendMessage(nextState, instruction, 'RETURN_REQUESTED', input.submittedAt);
  }
  if (!reconcileInterbankState(nextState, banking, hold.state).ok ||
      !reconcilePersonalFinance(hold.state).ok ||
      !reconcileBanking(banking, hold.state).ok) {
    return fail(state, banking, personalFinance, 'The instruction was canceled because the funds hold failed reconciliation.', 'INTERBANK_RECONCILIATION_FAILED');
  }
  return success(nextState, banking, hold.state, 'Interbank transfer instruction created. Principal and fees are on hold; the posted balance has not changed.', {
    instruction,
  });
}

export function submitInterbankTransfer(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  input: {
    idempotencyKey: string;
    sourceAccountId: string;
    destinationAccountId: string;
    railId: InterbankRailId;
    principalAmount: BigNum;
    submittedAt: number;
  },
  infraContext?: WorldInfrastructureContext
): InterbankCommandResult {
  return submitInterbankTransferInternal(personalFinance, banking, state, input, undefined, infraContext);
}

export function routeInterbankInstruction(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  instructionIdValue: string,
  routedAt: number
): InterbankCommandResult {
  const instruction = state.instructions.find((item) => item.id === instructionIdValue);
  if (!instruction || !validTimestamp(routedAt)) {
    return fail(state, banking, personalFinance, 'Instruction not found or invalid routing timestamp.', 'INSTRUCTION_NOT_FOUND');
  }
  if (instruction.status === 'ROUTED' || instruction.status === 'CLEARED' ||
      instruction.status === 'SETTLED' || instruction.status === 'RETURN_PENDING' ||
      instruction.status === 'RETURNED') {
    return success(state, banking, personalFinance, 'The instruction has already passed through switching.', {
      duplicate: true, instruction,
    });
  }
  if (instruction.status !== 'SUBMITTED') {
    return fail(state, banking, personalFinance, 'The instruction can no longer be routed.', 'INVALID_INSTRUCTION_STATE');
  }
  if (state.messages.length >= INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Network message capacity is full; switching was not executed.', 'NETWORK_MESSAGE_CAPACITY');
  }
  const source = accountById(banking, instruction.sourceAccountId);
  const destination = accountById(banking, instruction.destinationAccountId);
  if (!source || !destination ||
      source.status !== 'ACTIVE' || destination.status !== 'ACTIVE' ||
      source.institutionId !== instruction.sourceInstitutionId ||
      destination.institutionId !== instruction.destinationInstitutionId) {
    return fail(state, banking, personalFinance, 'The account or participant changed before switching; the instruction remains pending review.', 'ROUTING_ACCOUNT_MISMATCH');
  }
  const routed: InterbankInstruction = {
    ...instruction,
    status: 'ROUTED',
    routedAt: Math.floor(routedAt),
  };
  const nextState = appendMessage({
    ...state,
    instructions: state.instructions.map((item) => item.id === instruction.id ? routed : item),
  }, routed, 'TRANSFER_ROUTED', routedAt);
  return success(nextState, banking, personalFinance, 'Switching accepted and routed the interbank instruction.', {
    instruction: routed,
  });
}

function buildParticipantPositions(
  instructions: InterbankInstruction[]
): { positions: InterbankParticipantPosition[]; totalPrincipal: BigNum; totalFees: BigNum; net: BigNum } {
  const map = new Map<string, { debit: BigNum; credit: BigNum; count: number }>();
  let totalPrincipal = ZERO;
  let totalFees = ZERO;
  for (const instruction of instructions) {
    totalPrincipal = add(totalPrincipal, instruction.principalAmount);
    totalFees = add(totalFees, instruction.feeAmount);
    const sourceId = 'ibp-' + instruction.sourceInstitutionId;
    const destinationId = 'ibp-' + instruction.destinationInstitutionId;
    const source = map.get(sourceId) ?? { debit: ZERO, credit: ZERO, count: 0 };
    const destination = map.get(destinationId) ?? { debit: ZERO, credit: ZERO, count: 0 };
    map.set(sourceId, {
      debit: add(source.debit, instruction.principalAmount),
      credit: source.credit,
      count: source.count + 1,
    });
    map.set(destinationId, {
      debit: destination.debit,
      credit: add(destination.credit, instruction.principalAmount),
      count: destination.count + 1,
    });
  }
  const positions = [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([participantId, value]) => ({
    participantId,
    grossDebits: value.debit,
    grossCredits: value.credit,
    netPayable: sub(value.debit, value.credit),
    transactionCount: value.count,
  }));
  const net = positions.reduce((sum, position) => add(sum, position.netPayable), ZERO);
  return { positions, totalPrincipal, totalFees, net };
}

export function createInterbankClearingBatch(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  input: {
    idempotencyKey: string;
    railId: InterbankRailId;
    createdAt: number;
  }
): InterbankCommandResult {
  const key = input.idempotencyKey.trim();
  const existing = state.clearingBatches.find((batch) => batch.idempotencyKey === key);
  if (existing) {
    const linkedIds = existing.instructionIds.filter((id) => {
      const item = state.instructions.find((instruction) => instruction.id === id);
      return Boolean(item && item.railId === existing.railId &&
        item.clearingBatchId === existing.id &&
        ['CLEARED', 'SETTLED', 'RETURN_PENDING', 'RETURNED'].includes(item.status));
    });
    const same = existing.railId === input.railId &&
      existing.createdAt === Math.floor(input.createdAt) &&
      linkedIds.length === existing.instructionIds.length;
    return same
      ? success(state, banking, personalFinance, 'The same clearing batch has already been created.', { duplicate: true, batch: existing })
      : fail(state, banking, personalFinance, 'The batch key was already used for different clearing data.', 'BATCH_IDEMPOTENCY_CONFLICT');
  }
  if (!key || key.length > 160 || !railById.has(input.railId) ||
      !validTimestamp(input.createdAt) || state.clearingBatches.length >= INTERBANK_MAX_BATCHES) {
    return fail(state, banking, personalFinance, 'Invalid clearing batch metadata or capacity limit reached.', 'INVALID_CLEARING_BATCH');
  }
  const pending = state.instructions.filter((item) =>
    item.railId === input.railId && item.status === 'ROUTED'
  );
  if (pending.length === 0) {
    return success(state, banking, personalFinance, 'No routed instructions are awaiting clearing.', { duplicate: true });
  }
  if (state.messages.length + pending.length > INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Insufficient network message capacity.', 'NETWORK_MESSAGE_CAPACITY');
  }
  const summary = buildParticipantPositions(pending);
  if (!eq(summary.net, ZERO)) {
    const withException = appendException(
      state, pending[0].id, null, 'CLEARING_NOT_ZERO',
      'Total participant debit and credit obligations are unbalanced.', input.createdAt
    );
    return success(withException, banking, personalFinance, 'Clearing is on hold because net positions are unbalanced.', {
      reasonCode: 'CLEARING_NOT_ZERO',
    });
  }
  const id = 'ibbatch:' + encodeURIComponent(key);
  const dueAt = pending.reduce((latest, item) => Math.max(latest, item.settlementDueAt), 0);
  const batch: InterbankClearingBatch = {
    id,
    idempotencyKey: key,
    railId: input.railId,
    status: 'CLEARED',
    instructionIds: pending.map((item) => item.id),
    participantPositions: summary.positions,
    totalPrincipal: summary.totalPrincipal,
    totalNetworkFees: summary.totalFees,
    createdAt: Math.floor(input.createdAt),
    settlementDueAt: dueAt,
    settledAt: null,
    failureCode: null,
  };
  let nextState: InterbankState = {
    ...state,
    clearingBatches: [...state.clearingBatches, batch],
    nextBatchSequence: state.nextBatchSequence + 1,
  };
  for (const pendingInstruction of pending) {
    const cleared: InterbankInstruction = {
      ...pendingInstruction,
      status: 'CLEARED',
      clearingBatchId: batch.id,
    };
    nextState = appendMessage({
      ...nextState,
      instructions: nextState.instructions.map((item) =>
        item.id === pendingInstruction.id ? cleared : item),
    }, cleared, 'TRANSFER_CLEARED', input.createdAt);
  }
  if (!reconcileInterbankState(nextState, banking, personalFinance).ok) {
    return fail(state, banking, personalFinance, 'Clearing batch canceled because reconciliation failed.', 'CLEARING_RECONCILIATION_FAILED');
  }
  return success(nextState, banking, personalFinance, 'Clearing completed. Participant debit and credit positions are balanced; settlement is awaiting the rail window.', {
    batch,
  });
}

export function settleInterbankBatch(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  batchId: string,
  settledAt: number
): InterbankCommandResult {
  const batch = state.clearingBatches.find((item) => item.id === batchId);
  if (!batch || !validTimestamp(settledAt)) {
    return fail(state, banking, personalFinance, 'Batch not found or invalid settlement timestamp.', 'BATCH_NOT_FOUND');
  }
  if (batch.status === 'SETTLED') {
    return success(state, banking, personalFinance, 'Batch is already settled; replay does not create another journal entry.', {
      duplicate: true, batch,
    });
  }
  if (settledAt < batch.settlementDueAt) {
    return success(state, banking, personalFinance, 'Batch has been cleared and is awaiting its scheduled settlement time.', {
      duplicate: true, batch, reasonCode: 'SETTLEMENT_NOT_DUE',
    });
  }
  if (!['CLEARED', 'EXCEPTION'].includes(batch.status)) {
    return fail(state, banking, personalFinance, 'The batch status does not permit settlement.', 'INVALID_BATCH_STATE');
  }
  if (!eq(batch.participantPositions.reduce((sum, position) => add(sum, position.netPayable), ZERO), ZERO)) {
    return fail(state, banking, personalFinance, 'The batch cannot be completed because participant positions do not net to zero.', 'CLEARING_NOT_ZERO');
  }
  const instructions = batch.instructionIds.map((id) => state.instructions.find((item) => item.id === id));
  if (state.messages.length + batch.instructionIds.length > INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Insufficient network message capacity for atomic settlement.', 'NETWORK_MESSAGE_CAPACITY');
  }
  if (instructions.some((item) => !item || item.status !== 'CLEARED')) {
    return fail(state, banking, personalFinance, 'The batch instruction list changed or is no longer in CLEARED status.', 'BATCH_INSTRUCTION_MISMATCH');
  }
  let stagedFinance = personalFinance;
  const transactionRefs = new Map<string, { coreTransactionId: string; feeTransactionId: string | null }>();
  let failure: { instruction: InterbankInstruction; code: string; message: string } | null = null;
  for (const instruction of instructions as InterbankInstruction[]) {
    const source = accountById(banking, instruction.sourceAccountId);
    const destination = accountById(banking, instruction.destinationAccountId);
    const hold = stagedFinance.authorizationHolds.find((item) => item.id === instruction.holdId);
    if (!source || !destination || source.status !== 'ACTIVE' || destination.status !== 'ACTIVE' ||
        source.ledgerAccountCode === destination.ledgerAccountCode ||
        !hold || hold.status !== 'ACTIVE' || settledAt >= hold.expiresAt) {
      failure = {
        instruction,
        code: 'SETTLEMENT_PRECONDITION_FAILED',
        message: 'The account, participant, or funds hold no longer meets settlement requirements.',
      };
      break;
    }
    const posting = capturePersonalAuthorizationTransferHold(stagedFinance, {
      holdId: instruction.holdId,
      idempotencyKey: 'interbank-settle:' + instruction.id,
      amount: instruction.principalAmount,
      postedAt: settledAt,
      description: 'Interbank transfer · ' + instruction.railId,
      destinationAccountCode: destination.ledgerAccountCode,
      sourceType: 'interbank-transfer',
    });
    if (!posting.ok || !posting.transaction) {
      failure = { instruction, code: 'CORE_TRANSFER_POSTING_FAILED', message: posting.message };
      break;
    }
    stagedFinance = posting.state;
    let feeTransactionId: string | null = null;
    if (gt(instruction.feeAmount, ZERO)) {
      const fee = postPersonalDebit(stagedFinance, {
        idempotencyKey: 'interbank-fee:' + instruction.id,
        sourceType: 'interbank-fee',
        sourceReference: instruction.id,
        amount: instruction.feeAmount,
        postedAt: settledAt,
        description: 'Simulated interbank transfer network fee',
        personalAccountCode: source.ledgerAccountCode,
        counterAccountCode: 'EXPENSE.PERSONAL_INTERBANK_FEES',
      });
      if (!fee.ok || !fee.transaction) {
        failure = { instruction, code: 'NETWORK_FEE_POSTING_FAILED', message: fee.message };
        break;
      }
      stagedFinance = fee.state;
      feeTransactionId = fee.transaction.transactionId;
    }
    const coreTransaction = stagedFinance.transactions.find((item) =>
      item.idempotencyKey === 'interbank-settle:' + instruction.id);
    if (!coreTransaction) {
      failure = { instruction, code: 'CORE_TRANSACTION_REFERENCE_MISSING', message: 'Financial Core journal entry was not found after posting.' };
      break;
    }
    transactionRefs.set(instruction.id, {
      coreTransactionId: coreTransaction.transactionId,
      feeTransactionId,
    });
  }

  if (failure || !reconcilePersonalFinance(stagedFinance).ok ||
      !reconcileBanking(banking, stagedFinance).ok) {
    const failedInstruction = failure?.instruction ?? (instructions as InterbankInstruction[])[0];
    const code = failure?.code ?? 'SETTLEMENT_RECONCILIATION_FAILED';
    const message = failure?.message ?? 'Financial Core or the account sub-ledger failed reconciliation.';
    let failedState = appendException(state, failedInstruction.id, batch.id, code, message, settledAt);
    const failedBatch: InterbankClearingBatch = {
      ...batch,
      status: 'EXCEPTION',
      failureCode: code,
      settledAt: null,
    };
    failedState = {
      ...failedState,
      clearingBatches: failedState.clearingBatches.map((item) => item.id === batch.id ? failedBatch : item),
    };
    return success(failedState, banking, personalFinance, 'Settlement was atomically halted; funds were not posted and an exception was recorded for review.', {
      batch: failedBatch,
      reasonCode: code,
    });
  }

  let nextState = state;
  for (const instruction of instructions as InterbankInstruction[]) {
    const refs = transactionRefs.get(instruction.id)!;
    const settled: InterbankInstruction = {
      ...instruction,
      status: 'SETTLED',
      settledAt: Math.floor(settledAt),
      coreTransactionId: refs.coreTransactionId,
      feeTransactionId: refs.feeTransactionId,
      failureCode: null,
    };
    nextState = appendMessage({
      ...nextState,
      instructions: nextState.instructions.map((item) =>
        item.id === instruction.id ? settled : item),
    }, settled, 'TRANSFER_SETTLED', settledAt);
    if (instruction.returnOf) {
      nextState = {
        ...nextState,
        instructions: nextState.instructions.map((item) => item.id === instruction.returnOf
          ? { ...item, status: 'RETURNED' as const }
          : item),
      };
    }
  }
  const settledBatch: InterbankClearingBatch = {
    ...batch,
    status: 'SETTLED',
    settledAt: Math.floor(settledAt),
    failureCode: null,
  };
  nextState = {
    ...nextState,
    clearingBatches: nextState.clearingBatches.map((item) => item.id === batch.id ? settledBatch : item),
    exceptions: nextState.exceptions.map((item) =>
      item.batchId === batch.id && item.status === 'OPEN'
        ? { ...item, status: 'RESOLVED' as const, resolvedAt: Math.floor(settledAt) }
        : item),
  };
  if (!reconcileInterbankState(nextState, banking, stagedFinance).ok) {
    const exceptionState = appendException(state, instructions[0]!.id, batch.id,
      'POST_SETTLEMENT_RECONCILIATION_FAILED',
      'Settlement failed network reconciliation; changes were rolled back.', settledAt);
    return success(exceptionState, banking, personalFinance, 'Settlement canceled because network reconciliation failed.', {
      batch, reasonCode: 'POST_SETTLEMENT_RECONCILIATION_FAILED',
    });
  }
  return success(nextState, banking, stagedFinance, 'Batch settlement succeeded. Every transfer was posted exactly once through Financial Core.', {
    batch: settledBatch,
  });
}

export function processInterbankRail(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  railId: InterbankRailId,
  processedAt: number
): InterbankCommandResult {
  if (!getRail(railId) || !validTimestamp(processedAt)) {
    return fail(state, banking, personalFinance, 'Invalid processing rail or timestamp.', 'INVALID_NETWORK_PROCESS');
  }
  let routedState = state;
  const pending = state.instructions.filter((item) => item.railId === railId && item.status === 'SUBMITTED');
  if (state.messages.length + pending.length > INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Insufficient network message capacity for atomic switching.', 'NETWORK_MESSAGE_CAPACITY');
  }
  for (const instruction of pending) {
    const route = routeInterbankInstruction(personalFinance, banking, routedState, instruction.id, processedAt);
    if (!route.ok) return route;
    routedState = route.state;
  }
  const routedCount = routedState.instructions.filter((item) => item.railId === railId && item.status === 'ROUTED').length;
  if (routedCount === 0) {
    return success(routedState, banking, personalFinance, 'No new instructions are awaiting switching or clearing.', { duplicate: true });
  }
  const batchKey = 'auto:' + railId + ':' + Math.floor(processedAt) + ':' + routedState.nextBatchSequence;
  const clearing = createInterbankClearingBatch(personalFinance, banking, routedState, {
    idempotencyKey: batchKey,
    railId,
    createdAt: processedAt,
  });
  if (!clearing.ok) return clearing;
  if (!clearing.batch) return clearing;
  const rail = getRail(railId)!;
  if (rail.processingMode === 'REAL_TIME_SIM') {
    // A zero-delay rail must not remain CLEARED because the simulation clock
    // reads marginally before the instruction's floored submission timestamp.
    const settlementTimestamp = Math.max(processedAt, clearing.batch.settlementDueAt);
    return settleInterbankBatch(
      clearing.personalFinance,
      banking,
      clearing.state,
      clearing.batch.id,
      settlementTimestamp
    );
  }
  if (processedAt >= clearing.batch.settlementDueAt) {
    return settleInterbankBatch(clearing.personalFinance, banking, clearing.state, clearing.batch.id, processedAt);
  }
  return clearing;
}

export function cancelInterbankInstruction(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  instructionIdValue: string,
  cancelledAt: number
): InterbankCommandResult {
  const instruction = state.instructions.find((item) => item.id === instructionIdValue);
  if (!instruction || !validTimestamp(cancelledAt)) {
    return fail(state, banking, personalFinance, 'Instruction not found or invalid cancellation timestamp.', 'INSTRUCTION_NOT_FOUND');
  }
  if (instruction.status === 'CANCELLED') {
    return success(state, banking, personalFinance, 'Instruction has already been canceled.', { duplicate: true, instruction });
  }
  if (instruction.status !== 'SUBMITTED' && instruction.status !== 'ROUTED') {
    return fail(state, banking, personalFinance, 'Instructions can only be canceled before entering clearing.', 'CANCELLATION_WINDOW_CLOSED');
  }
  if (state.messages.length >= INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Network message capacity is full; cancellation was not executed.', 'NETWORK_MESSAGE_CAPACITY');
  }
  const hold = personalFinance.authorizationHolds.find((item) => item.id === instruction.holdId);
  if (!hold || hold.status !== 'ACTIVE') {
    return fail(state, banking, personalFinance, 'The funds hold is no longer active; the exception must be reviewed.', 'HOLD_NOT_ACTIVE');
  }
  const status = cancelledAt >= hold.expiresAt ? 'EXPIRED' : 'RELEASED';
  const released = releasePersonalAuthorizationHold(personalFinance, {
    holdId: hold.id,
    idempotencyKey: 'interbank-cancel:' + instruction.id,
    resolvedAt: cancelledAt,
    status,
  });
  if (!released.ok) {
    return fail(state, banking, personalFinance, released.message, 'HOLD_RELEASE_FAILED');
  }
  const cancelled: InterbankInstruction = { ...instruction, status: 'CANCELLED' };
  const nextInstructions = state.instructions.map((item) => {
    if (item.id === instruction.id) return cancelled;
    if (instruction.returnOf && item.id === instruction.returnOf) {
      return { ...item, status: 'SETTLED' as const, returnInstructionId: null };
    }
    return item;
  });
  let nextState = appendMessage({
    ...state,
    instructions: nextInstructions,
  }, cancelled, 'TRANSFER_CANCELLED', cancelledAt);
  if (!reconcileInterbankState(nextState, banking, released.state).ok ||
      !reconcilePersonalFinance(released.state).ok) {
    return fail(state, banking, personalFinance, 'Cancellation was aborted because reconciliation failed.', 'CANCELLATION_RECONCILIATION_FAILED');
  }
  return success(nextState, banking, released.state, 'Instruction canceled and funds hold released without posting a balance change.', {
    instruction: cancelled,
  });
}

export function requestInterbankReturn(
  personalFinance: PersonalFinanceState,
  banking: BankingState,
  state: InterbankState,
  originalInstructionId: string,
  requestedAt: number
): InterbankCommandResult {
  const original = state.instructions.find((item) => item.id === originalInstructionId);
  if (!original || !validTimestamp(requestedAt)) {
    return fail(state, banking, personalFinance, 'Original transfer not found or invalid return timestamp.', 'ORIGINAL_TRANSFER_NOT_FOUND');
  }
  if (original.returnInstructionId) {
    const existingReturn = state.instructions.find((item) => item.id === original.returnInstructionId);
    return existingReturn
      ? success(state, banking, personalFinance, 'The return request has already been recorded; no duplicate was created.', {
        duplicate: true, instruction: existingReturn,
      })
      : fail(state, banking, personalFinance, 'The original return reference is inconsistent.', 'RETURN_REFERENCE_MISMATCH');
  }
  if (original.status !== 'SETTLED') {
    return fail(state, banking, personalFinance, 'A return can only be requested for a transfer that has settled.', 'RETURN_NOT_AVAILABLE');
  }
  const returnAttempt = state.instructions.filter((item) => item.returnOf === original.id).length + 1;
  const key = 'interbank-return:' + original.id + ':' + returnAttempt;
  if (state.messages.length + 2 > INTERBANK_MAX_MESSAGES) {
    return fail(state, banking, personalFinance, 'Insufficient network message capacity to record the return request.', 'NETWORK_MESSAGE_CAPACITY');
  }
  const returned = submitInterbankTransferInternal(
    personalFinance,
    banking,
    state,
    {
      idempotencyKey: key,
      sourceAccountId: original.destinationAccountId,
      destinationAccountId: original.sourceAccountId,
      railId: original.railId,
      principalAmount: original.principalAmount,
      submittedAt: requestedAt,
      returnOf: original.id,
    },
    0
  );
  if (!returned.ok || !returned.instruction) return returned;
  const updatedOriginal: InterbankInstruction = {
    ...original,
    status: 'RETURN_PENDING',
    returnInstructionId: returned.instruction.id,
  };
  const nextState = {
    ...returned.state,
    instructions: returned.state.instructions.map((item) =>
      item.id === original.id ? updatedOriginal : item),
  };
  if (!reconcileInterbankState(nextState, banking, returned.personalFinance).ok) {
    return fail(state, banking, personalFinance, 'Return request canceled because reconciliation failed.', 'RETURN_RECONCILIATION_FAILED');
  }
  const withMessage = appendMessage(nextState, returned.instruction, 'RETURN_REQUESTED', requestedAt);
  return success(withMessage, banking, returned.personalFinance, 'Return instruction created as a traceable reverse transfer; the original transfer record remains intact.', {
    instruction: returned.instruction,
  });
}

export function serializeInterbankState(state: InterbankState): SerializedInterbankState {
  return {
    ...state,
    participants: state.participants.map((item) => ({ ...item })),
    instructions: state.instructions.map((item) => ({
      ...item,
      principalAmount: serializeBN(item.principalAmount),
      feeAmount: serializeBN(item.feeAmount),
      reservedAmount: serializeBN(item.reservedAmount),
    })),
    messages: state.messages.map((item) => ({ ...item })),
    clearingBatches: state.clearingBatches.map((batch) => ({
      ...batch,
      totalPrincipal: serializeBN(batch.totalPrincipal),
      totalNetworkFees: serializeBN(batch.totalNetworkFees),
      instructionIds: [...batch.instructionIds],
      participantPositions: batch.participantPositions.map((position) => ({
        ...position,
        grossDebits: serializeBN(position.grossDebits),
        grossCredits: serializeBN(position.grossCredits),
        netPayable: serializeBN(position.netPayable),
      })),
    })),
    exceptions: state.exceptions.map((item) => ({ ...item })),
  };
}

export function deserializeInterbankState(raw: unknown): InterbankState | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (value.version !== INTERBANK_SCHEMA_VERSION ||
      !Array.isArray(value.participants) || !Array.isArray(value.instructions) ||
      !Array.isArray(value.messages) || !Array.isArray(value.clearingBatches) ||
      !Array.isArray(value.exceptions) ||
      !Number.isSafeInteger(value.nextBatchSequence) || Number(value.nextBatchSequence) < 1 ||
      value.participants.length > BANK_INSTITUTIONS.length ||
      value.instructions.length > INTERBANK_MAX_INSTRUCTIONS ||
      value.messages.length > INTERBANK_MAX_MESSAGES ||
      value.clearingBatches.length > INTERBANK_MAX_BATCHES ||
      value.exceptions.length > INTERBANK_MAX_EXCEPTIONS) return null;

  const participants: InterbankParticipant[] = [];
  for (const rawParticipant of value.participants) {
    if (!rawParticipant || typeof rawParticipant !== 'object') return null;
    const participant = rawParticipant as Record<string, unknown>;
    if (typeof participant.id !== 'string' || typeof participant.institutionId !== 'string' ||
        typeof participant.routingCode !== 'string' ||
        !['ACTIVE', 'SUSPENDED'].includes(String(participant.status)) ||
        participant.simulationOnly !== true) return null;
    participants.push(participant as unknown as InterbankParticipant);
  }

  const instructions: InterbankInstruction[] = [];
  for (const rawInstruction of value.instructions) {
    if (!rawInstruction || typeof rawInstruction !== 'object') return null;
    const item = rawInstruction as Record<string, unknown>;
    const principalAmount = deserializeBN(item.principalAmount, ZERO);
    const feeAmount = deserializeBN(item.feeAmount, ZERO);
    const reservedAmount = deserializeBN(item.reservedAmount, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.sourceAccountId !== 'string' || typeof item.destinationAccountId !== 'string' ||
        typeof item.sourceInstitutionId !== 'string' || typeof item.destinationInstitutionId !== 'string' ||
        typeof item.railId !== 'string' || !isValidBN(principalAmount) ||
        !isValidBN(feeAmount) || !isValidBN(reservedAmount) ||
        typeof item.holdId !== 'string' || typeof item.status !== 'string' ||
        typeof item.submittedAt !== 'number' ||
        (item.routedAt !== null && typeof item.routedAt !== 'number') ||
        (item.clearingBatchId !== null && typeof item.clearingBatchId !== 'string') ||
        typeof item.settlementDueAt !== 'number' ||
        (item.settledAt !== null && typeof item.settledAt !== 'number') ||
        (item.coreTransactionId !== null && typeof item.coreTransactionId !== 'string') ||
        (item.feeTransactionId !== null && typeof item.feeTransactionId !== 'string') ||
        (item.returnOf !== null && typeof item.returnOf !== 'string') ||
        (item.returnInstructionId !== null && typeof item.returnInstructionId !== 'string') ||
        (item.failureCode !== null && typeof item.failureCode !== 'string')) return null;
    instructions.push({
      ...(item as unknown as InterbankInstruction),
      principalAmount,
      feeAmount,
      reservedAmount,
    });
  }

  const messages: InterbankMessage[] = [];
  for (const rawMessage of value.messages) {
    if (!rawMessage || typeof rawMessage !== 'object') return null;
    const item = rawMessage as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.messageKey !== 'string' ||
        typeof item.instructionId !== 'string' || typeof item.messageType !== 'string' ||
        typeof item.status !== 'string' || typeof item.createdAt !== 'number') return null;
    messages.push(item as unknown as InterbankMessage);
  }

  const clearingBatches: InterbankClearingBatch[] = [];
  for (const rawBatch of value.clearingBatches) {
    if (!rawBatch || typeof rawBatch !== 'object') return null;
    const item = rawBatch as Record<string, unknown>;
    const totalPrincipal = deserializeBN(item.totalPrincipal, ZERO);
    const totalNetworkFees = deserializeBN(item.totalNetworkFees, ZERO);
    if (typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string' ||
        typeof item.railId !== 'string' || typeof item.status !== 'string' ||
        !Array.isArray(item.instructionIds) || !Array.isArray(item.participantPositions) ||
        !isValidBN(totalPrincipal) || !isValidBN(totalNetworkFees) ||
        typeof item.createdAt !== 'number' || typeof item.settlementDueAt !== 'number' ||
        (item.settledAt !== null && typeof item.settledAt !== 'number') ||
        (item.failureCode !== null && typeof item.failureCode !== 'string')) return null;
    const participantPositions: InterbankParticipantPosition[] = [];
    for (const rawPosition of item.participantPositions) {
      if (!rawPosition || typeof rawPosition !== 'object') return null;
      const position = rawPosition as Record<string, unknown>;
      const grossDebits = deserializeBN(position.grossDebits, ZERO);
      const grossCredits = deserializeBN(position.grossCredits, ZERO);
      const netPayable = deserializeBN(position.netPayable, ZERO);
      if (typeof position.participantId !== 'string' ||
          !isValidBN(grossDebits) || !isValidBN(grossCredits) || !isValidBN(netPayable) ||
          typeof position.transactionCount !== 'number') return null;
      participantPositions.push({
        participantId: position.participantId,
        grossDebits,
        grossCredits,
        netPayable,
        transactionCount: Number(position.transactionCount),
      });
    }
    clearingBatches.push({
      ...(item as unknown as InterbankClearingBatch),
      totalPrincipal,
      totalNetworkFees,
      instructionIds: item.instructionIds.filter((id): id is string => typeof id === 'string'),
      participantPositions,
    });
  }

  const exceptions: InterbankException[] = [];
  for (const rawException of value.exceptions) {
    if (!rawException || typeof rawException !== 'object') return null;
    const item = rawException as Record<string, unknown>;
    if (typeof item.id !== 'string' || typeof item.instructionId !== 'string' ||
        (item.batchId !== null && typeof item.batchId !== 'string') ||
        typeof item.code !== 'string' || typeof item.message !== 'string' ||
        typeof item.createdAt !== 'number' || typeof item.status !== 'string' ||
        (item.resolvedAt !== null && typeof item.resolvedAt !== 'number')) return null;
    exceptions.push(item as unknown as InterbankException);
  }
  return {
    version: INTERBANK_SCHEMA_VERSION,
    participants,
    instructions,
    messages,
    clearingBatches,
    exceptions,
    nextBatchSequence: Number(value.nextBatchSequence),
  };
}
