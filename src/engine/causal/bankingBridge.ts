/**
 * BEYOND VIGINTILLION — BANKING & PAYMENTS CAUSAL BRIDGE
 *
 * Wraps imperative banking/digital/interbank/wallet command callbacks inside
 * deterministic Causal Engine auditing, infrastructure gating, and atomic
 * reconciliation rollback. Never modifies financial rules or creates balances.
 */

import type { GameState } from '../types';
import { createInitialCausalWorldSimulationState } from './eventPropagation';
import type { CausalAuditRecord, CausalDomain, CausalFailureCategory } from './types';
import { extractWorldInfrastructureContext } from './worldContext';

const MAX_AUDIT_ENTRIES = 200;

export type BankingCausalChannel = 'banking' | 'digital_banking' | 'interbank' | 'wallet_payments';

export interface BankingCausalOutcome {
  ok: boolean;
  state: GameState;
  code: string;
  message: string;
  auditRecord: CausalAuditRecord;
  rolledBack: boolean;
}

const CHANNEL_MODULE_ID: Record<BankingCausalChannel, string> = {
  banking: 'bv.banking_core',
  digital_banking: 'bv.digital_banking',
  interbank: 'bv.interbank',
  wallet_payments: 'bv.wallet_payments',
};

const CHANNEL_DEPENDENCY: Record<BankingCausalChannel, string> = {
  banking: 'banking.account_lifecycle',
  digital_banking: 'digital_banking.atm_terminal',
  interbank: 'interbank.transfer_rails',
  wallet_payments: 'wallet_payments.merchant_rail',
};

function appendBankingAudit(
  state: GameState,
  params: {
    channel: BankingCausalChannel;
    actionLabel: string;
    ok: boolean;
    failureCategory?: CausalFailureCategory;
    code: string;
    reason: string;
    idempotencyKey?: string;
    unmetCheckIds?: string[];
  }
): { nextState: GameState; auditRecord: CausalAuditRecord } {
  const ctx = extractWorldInfrastructureContext(state);
  const prevEngine = state.causalEngine ?? createInitialCausalWorldSimulationState(state, ctx);
  const nextContextVersion = prevEngine.contextVersion + 1;
  const timestamp = ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const actionType = `${params.channel}:${params.actionLabel}`;
  const auditRecord: CausalAuditRecord = {
    id: `bank-${params.channel}-${nextContextVersion}-${Math.floor(timestamp).toString(36)}`,
    timestamp,
    domain: params.channel as CausalDomain,
    actionType,
    actionId: actionType,
    moduleId: CHANNEL_MODULE_ID[params.channel],
    actorId: 'player',
    ok: params.ok,
    code: params.code,
    failureCategory: params.failureCategory,
    reason: params.reason,
    unmetCheckIds: params.unmetCheckIds ?? [],
    downstreamEffects: params.ok ? [CHANNEL_DEPENDENCY[params.channel]] : [],
    transactionRef: params.idempotencyKey,
  };

  return {
    auditRecord,
    nextState: {
      ...state,
      causalEngine: {
        ...prevEngine,
        contextVersion: nextContextVersion,
        lastContextHash: ctx.contextHash ?? prevEngine.lastContextHash,
        auditLog: [...prevEngine.auditLog, auditRecord].slice(-MAX_AUDIT_ENTRIES),
      },
    },
  };
}

/**
 * Checks whether essential infrastructure allows a banking rail operation.
 * Returns `{ ok: true }` if allowed, or a structured denial if blocked.
 * Note: Core bank account management remains allowed when services are disabled
 * (legacy / pre-infrastructure mode).
 */
export function evaluateBankingChannelInfrastructure(
  state: GameState,
  channel: BankingCausalChannel
): { ok: true } | { ok: false; code: string; message: string; checkId: string } {
  const ctx = extractWorldInfrastructureContext(state);
  if (!ctx.essentialServicesEnabled) return { ok: true };

  if (channel === 'digital_banking') {
    if (!ctx.electricityAvailable) {
      return {
        ok: false,
        code: 'INFRA_ELECTRICITY_OFFLINE',
        checkId: 'infra.electricity',
        message: 'Digital banking and ATM terminals are temporarily offline because electricity is unavailable.',
      };
    }
    if (!ctx.communicationsAvailable) {
      return {
        ok: false,
        code: 'INFRA_COMMS_OFFLINE',
        checkId: 'infra.communications',
        message: 'Card authorization and ATM switching require active telecommunications.',
      };
    }
  } else if (channel === 'interbank' || channel === 'wallet_payments') {
    if (!ctx.communicationsAvailable) {
      return {
        ok: false,
        code: 'INFRA_COMMS_OFFLINE',
        checkId: 'infra.communications',
        message: `Interbank/wallet settlement (${CHANNEL_DEPENDENCY[channel]}) is paused while telecommunications are offline.`,
      };
    }
    if (!ctx.financialServicesAvailable) {
      return {
        ok: false,
        code: 'INFRA_FINANCIAL_SERVICES_OFFLINE',
        checkId: 'infra.financial_services',
        message: 'Settlement rails are temporarily suspended while financial infrastructure is offline.',
      };
    }
  }

  return { ok: true };
}

/**
 * Executes a banking domain mutation through deterministic infrastructure gating,
 * caller-supplied financial reconciliation checks, atomic rollback on failure,
 * and persistent `causalEngine.auditLog` recording.
 */
export function executeGuardedBankingMutation(params: {
  state: GameState;
  channel: BankingCausalChannel;
  actionLabel: string;
  idempotencyKey?: string;
  skipInfrastructureGate?: boolean;
  mutate: (current: GameState) => {
    ok: boolean;
    nextState?: GameState;
    message?: string;
    reasonCode?: string;
    reconciliationErrors?: string[];
  };
}): BankingCausalOutcome {
  const { state, channel, actionLabel, idempotencyKey, skipInfrastructureGate, mutate } = params;

  if (!skipInfrastructureGate) {
    const infra = evaluateBankingChannelInfrastructure(state, channel);
    if (!infra.ok) {
      const { nextState, auditRecord } = appendBankingAudit(state, {
        channel,
        actionLabel,
        ok: false,
        failureCategory: 'INFRASTRUCTURE_UNAVAILABLE',
        code: infra.code,
        reason: infra.message,
        idempotencyKey,
        unmetCheckIds: [infra.checkId],
      });
      return {
        ok: false,
        state: nextState,
        code: infra.code,
        message: infra.message,
        auditRecord,
        rolledBack: false,
      };
    }
  }

  let outcome: ReturnType<typeof mutate>;
  try {
    outcome = mutate(state);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected banking execution error.';
    const { nextState, auditRecord } = appendBankingAudit(state, {
      channel,
      actionLabel,
      ok: false,
      failureCategory: 'INTERNAL_ENGINE_ERROR',
      code: 'BANKING_EXCEPTION_ROLLED_BACK',
      reason: message,
      idempotencyKey,
    });
    return {
      ok: false,
      state: nextState,
      code: 'BANKING_EXCEPTION_ROLLED_BACK',
      message,
      auditRecord,
      rolledBack: true,
    };
  }

  if (!outcome.ok) {
    const isReconcileFailure = (outcome.reconciliationErrors?.length ?? 0) > 0;
    const code = isReconcileFailure ? 'RECONCILIATION_ROLLED_BACK' : 'BANKING_OPERATION_DENIED';
    const message =
      outcome.message ||
      (isReconcileFailure
        ? `Reconciliation failed: ${outcome.reconciliationErrors!.join(' | ')}`
        : 'Banking operation could not be completed.');
    const { nextState, auditRecord } = appendBankingAudit(state, {
      channel,
      actionLabel,
      ok: false,
      failureCategory: isReconcileFailure ? 'POSTCONDITION_FAILED' : 'PRECONDITION_UNMET',
      code,
      reason: message,
      idempotencyKey,
      unmetCheckIds: outcome.reconciliationErrors ?? (outcome.reasonCode ? [outcome.reasonCode] : []),
    });
    return {
      ok: false,
      state: nextState,
      code,
      message,
      auditRecord,
      rolledBack: isReconcileFailure,
    };
  }

  const candidateState = outcome.nextState ?? state;
  const { nextState, auditRecord } = appendBankingAudit(candidateState, {
    channel,
    actionLabel,
    ok: true,
    code: 'BANKING_COMMITTED',
    reason: outcome.message || 'Banking operation committed and reconciled.',
    idempotencyKey,
  });

  return {
    ok: true,
    state: nextState,
    code: 'BANKING_COMMITTED',
    message: outcome.message || 'Banking operation committed and reconciled.',
    auditRecord,
    rolledBack: false,
  };
}

/**
 * Records a deterministic CausalAuditRecord for secondary domain handlers
 * (FX, PFM, Owner Payouts, TXT Career) without duplicating audit logic.
 */
export function recordCausalDomainAudit(
  state: GameState,
  params: {
    domain: CausalDomain;
    moduleId: string;
    actionId: string;
    ok: boolean;
    code: string;
    reason: string;
    failureCategory?: CausalFailureCategory;
    transactionRef?: string;
    downstreamEffects?: string[];
  }
): GameState {
  const ctx = extractWorldInfrastructureContext(state);
  const prevEngine = state.causalEngine ?? createInitialCausalWorldSimulationState(state, ctx);
  const nextContextVersion = prevEngine.contextVersion + 1;
  const timestamp = ctx.simulationTimestamp ?? state.lastSavedTimestamp;
  const auditRecord: CausalAuditRecord = {
    id: `dom-${params.domain}-${nextContextVersion}-${Math.floor(timestamp).toString(36)}`,
    timestamp,
    domain: params.domain,
    actionType: params.actionId,
    actionId: params.actionId,
    moduleId: params.moduleId,
    actorId: 'player',
    ok: params.ok,
    code: params.code,
    failureCategory: params.failureCategory,
    reason: params.reason,
    unmetCheckIds: [],
    downstreamEffects: params.downstreamEffects ?? [],
    transactionRef: params.transactionRef,
  };

  return {
    ...state,
    causalEngine: {
      ...prevEngine,
      contextVersion: nextContextVersion,
      lastContextHash: ctx.contextHash ?? prevEngine.lastContextHash,
      auditLog: [...prevEngine.auditLog, auditRecord].slice(-MAX_AUDIT_ENTRIES),
    },
  };
}
