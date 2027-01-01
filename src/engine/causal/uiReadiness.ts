import type { GameState } from '../types';
import { causalRegistry, type CausalRegistry } from './causalRegistry';
import { checkParentEntityCompliance } from './compliance';
import { extractWorldInfrastructureContext } from './worldContext';
import type {
  CausalActor,
  CausalAlternativeAction,
  CausalExecutionContext,
  CausalPreconditionCheck,
  UiCausalReadiness,
  UiReadinessStatus,
} from './types';

export interface EvaluateUiReadinessOptions {
  actor?: Partial<CausalActor>;
  isOffline?: boolean;
  registry?: CausalRegistry<GameState>;
}

/**
 * Standard UI Causal Readiness Contract (§10).
 * Dynamically evaluates registered causal rules so the UI displays
 * why an action is blocked, what resources/dependencies are missing,
 * recovery steps, and ONLY currently valid alternative actions.
 */
export function evaluateUiActionReadiness<TPayload = Record<string, unknown>>(
  state: GameState,
  actionId: string,
  payload: TPayload,
  options: EvaluateUiReadinessOptions = {}
): UiCausalReadiness {
  const registry = options.registry ?? causalRegistry;
  const worldContext = extractWorldInfrastructureContext(state);
  const registered = registry.getActionDefinition(actionId);

  if (!registered) {
    return {
      actionId,
      moduleId: 'unregistered',
      domain: 'world_simulation',
      status: 'BLOCKED',
      allowed: false,
      summary: `Action '${actionId}' is not registered yet.`,
      whyBlocked: `Action '${actionId}' is not available in the current causal registry.`,
      missingPrerequisites: [],
      resourceRequirements: [],
      dependencyStatus: [],
      recoveryPath: ['Ensure the corresponding module manifest is registered and activated.'],
      alternativeActions: [],
      requiresOnlineAuthority: false,
      contextVersion: worldContext.snapshotVersion ?? 1,
      contextHash: worldContext.contextHash ?? '',
      staleCheckRequired: true,
    };
  }

  const { moduleId, definition } = registered;
  const actor: CausalActor = {
    id: options.actor?.id ?? 'player:primary',
    type: options.actor?.type ?? 'PLAYER',
    entityId: options.actor?.entityId ?? 'player-parent-entity',
    isAiAutonomous: options.actor?.isAiAutonomous ?? false,
    allowDirectFinancialMutation: options.actor?.allowDirectFinancialMutation ?? false,
  };

  const execCtx: CausalExecutionContext<TPayload, GameState> = {
    state,
    actor,
    actionId,
    moduleId,
    payload,
    worldContext,
    idempotencyKey: `ui-preview:${actionId}`,
    timestamp: worldContext.simulationTimestamp ?? state.lastSavedTimestamp,
    isOffline: options.isOffline,
  };

  const schemaOk = definition.validateSchema ? definition.validateSchema(payload) : { ok: true };
  const compliance = definition.requiresCompliance
    ? checkParentEntityCompliance(state)
    : { ok: true, code: 'COMPLIANT', message: 'Compliant' };
  const ownership = definition.validateOwnership ? definition.validateOwnership(execCtx) : { ok: true };
  const precond = definition.evaluatePreconditions(execCtx);

  const checks: CausalPreconditionCheck[] = [];

  if (worldContext.essentialServicesEnabled) {
    for (const key of definition.requiredInfraKeys ?? []) {
      const ok = Boolean(worldContext[key]);
      checks.push({
        id: `infra.${key}`,
        label: `Infrastructure: ${key.replace('Available', '')}`,
        kind: 'infrastructure',
        resource: key === 'electricityAvailable'
          ? 'ENERGY'
          : key === 'cleanWaterAvailable'
            ? 'WATER'
            : key === 'transportationAvailable' || key === 'logisticsAvailable'
              ? 'TRANSPORTATION'
              : key === 'financialServicesAvailable'
                ? 'BANKING_SERVICES'
                : 'CONNECTIVITY',
        met: ok,
        actual: ok ? 'Online' : 'Offline',
        required: 'Online',
        remediation: `Restore ${key.replace('Available', '')} coverage.`,
      });
    }
  }

  for (const capKey of definition.requiredCapabilities ?? []) {
    const capOk = Boolean(worldContext.capabilities?.[capKey]);
    checks.push({
      id: `capability.${capKey}`,
      label: `Capability: ${capKey}`,
      kind: 'capability',
      resource: 'CUSTOM_CAPABILITIES',
      met: capOk,
      actual: capOk ? 'Available' : 'Missing',
      required: 'Available',
      remediation: `Activate capability ${capKey}.`,
    });
  }

  if (!schemaOk.ok) {
    checks.push({
      id: 'schema.input',
      label: 'Valid action input',
      kind: 'required',
      met: false,
      actual: 'Invalid input',
      required: 'Valid parameters',
      remediation: schemaOk.error ?? 'Provide valid action parameters.',
    });
  }

  if (!compliance.ok && !precond.checks.some((c) => c.kind === 'regulatory' && !c.met)) {
    checks.push({
      id: 'compliance.entity',
      label: 'Legal entity compliance',
      kind: 'regulatory',
      resource: 'PERMITS',
      met: false,
      actual: compliance.code,
      required: 'COMPLIANT',
      remediation: compliance.message,
    });
  }

  if (!ownership.ok) {
    checks.push({
      id: 'ownership.entity',
      label: 'Ownership authorization',
      kind: 'required',
      met: false,
      actual: 'Not owned / unauthorized',
      required: 'Authorized owner',
      remediation: ownership.reason ?? 'Acquire or select an authorized facility.',
    });
  }

  checks.push(...precond.checks);

  const missingPrerequisites = checks.filter((c) => !c.met);

  // Resource requirements summary
  const resourceRequirements = checks
    .filter((c) => Boolean(c.resource))
    .map((c) => ({
      resource: c.resource!,
      label: c.label,
      available: c.met,
      actual: c.actual,
      required: c.required,
    }));

  // Dependency status summary
  const dependencyStatus: UiCausalReadiness['dependencyStatus'] = definition.dependencyNodeId
    ? [
        {
          nodeId: definition.dependencyNodeId,
          status:
            missingPrerequisites.length === 0
              ? 'READY'
              : missingPrerequisites.some((c) => c.kind === 'infrastructure')
                ? 'DEGRADED'
                : 'BLOCKED',
          detail:
            missingPrerequisites.length === 0
              ? 'Upstream causal chain satisfied.'
              : missingPrerequisites[0].remediation ?? missingPrerequisites[0].label,
        },
      ]
    : [];

  // Alternative actions: filter ONLY genuinely valid alternatives on the current world context (§10)
  const rawAlternatives: CausalAlternativeAction[] = definition.alternativeActions
    ? definition.alternativeActions(execCtx)
    : [];
  const validAlternatives = rawAlternatives.filter((alt) => {
    if (!alt.availableNow) return false;
    const altReg = registry.getActionDefinition(alt.actionId);
    if (!altReg) return false;
    const altInfraOk = !worldContext.essentialServicesEnabled ||
      (altReg.definition.requiredInfraKeys ?? []).every((k) => Boolean(worldContext[k]));
    return altInfraOk;
  });

  // Determine canonical readiness status
  let status: UiReadinessStatus = 'AVAILABLE';
  if (options.isOffline && definition.requiresOnlineAuthority) {
    status = 'TEMPORARILY_UNAVAILABLE';
  } else if (missingPrerequisites.length > 0) {
    const hasInfraFailure = missingPrerequisites.some((c) => c.kind === 'infrastructure');
    const hasRegulatoryBlock = missingPrerequisites.some((c) => c.kind === 'regulatory');
    if (hasInfraFailure) {
      status = 'TEMPORARILY_UNAVAILABLE';
    } else if (hasRegulatoryBlock || definition.uiReadiness?.requiresApproval) {
      status = 'REQUIRES_APPROVAL';
    } else if (missingPrerequisites.every((c) => c.kind === 'sequential' || c.kind === 'financial')) {
      status = 'REQUIRES_ACTION';
    } else {
      status = 'BLOCKED';
    }
  } else if (definition.uiReadiness?.requiresApproval) {
    status = 'REQUIRES_APPROVAL';
  }

  const recoveryPath = [
    ...new Set(
      [
        ...(precond.recoveryStrategies ?? []),
        ...missingPrerequisites
          .map((c) => c.remediation)
          .filter((r): r is string => Boolean(r)),
      ].slice(0, 4)
    ),
  ];

  const firstMissing = missingPrerequisites[0];
  const whyBlocked =
    status === 'AVAILABLE'
      ? null
      : status === 'TEMPORARILY_UNAVAILABLE' && options.isOffline && definition.requiresOnlineAuthority
        ? `${definition.label} requires live network settlement; offline execution is paused.`
        : firstMissing?.remediation ?? firstMissing?.label ?? 'Prerequisites not yet met.';

  return {
    actionId,
    moduleId,
    domain: definition.domain,
    status,
    allowed: missingPrerequisites.length === 0 && !(options.isOffline && definition.requiresOnlineAuthority),
    summary:
      missingPrerequisites.length === 0
        ? `${definition.label} ready`
        : `${definition.label}: ${missingPrerequisites.length} unmet requirement(s)`,
    whyBlocked,
    missingPrerequisites,
    resourceRequirements,
    dependencyStatus,
    recoveryPath,
    alternativeActions: validAlternatives,
    requiresOnlineAuthority: Boolean(definition.requiresOnlineAuthority),
    contextVersion: worldContext.snapshotVersion ?? 1,
    contextHash: worldContext.contextHash ?? '',
    staleCheckRequired: true,
  };
}
