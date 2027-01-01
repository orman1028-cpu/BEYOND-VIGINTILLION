import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { RESEARCH_FACILITIES } from '../data/research';
import { computeEconomy } from '../economy';
import type { EssentialServiceId, GameState, ResearchFacilityId } from '../types';
import { registerBuiltInCausalModules } from './builtinModules';
import { causalRegistry } from './causalRegistry';
import { checkParentEntityCompliance } from './compliance';
import { getDownstreamImpacts } from './dependencyGraph';
import {
  evaluateAtmTerminalLifecycle,
  evaluateBusinessFacilityLifecycle,
  evaluateEssentialFacilityLifecycle,
  evaluateResearchFacilityLifecycle,
  extractWorldInfrastructureContext,
} from './facilityLifecycle';
import { evaluateUiActionReadiness } from './uiReadiness';
import type {
  CausalActionRequest,
  CausalAuditRecord,
  CausalEvaluationResult,
  CausalPreconditionCheck,
  CausalRegistrySnapshot,
  CausalResourceKind,
  DependencyGraphAuditReport,
  FacilityLifecycleEvaluation,
} from './types';

// Ensure all built-in causal modules are registered when validator APIs are imported.
registerBuiltInCausalModules(causalRegistry);

export function createCausalAuditRecord(
  evaluation: CausalEvaluationResult,
  timestamp: number,
  sequence = 0
): CausalAuditRecord {
  return {
    id: `causal-${evaluation.domain}-${evaluation.actionType}-${Math.floor(timestamp)}-${sequence}`,
    timestamp: Math.floor(timestamp),
    domain: evaluation.domain,
    actionType: evaluation.actionType,
    actionId: evaluation.actionType,
    ok: evaluation.ok,
    code: evaluation.code,
    reason: evaluation.message,
    unmetCheckIds: evaluation.unmetDependencies.map((item) => item.id),
    downstreamEffects: evaluation.downstreamEffects,
  };
}

/**
 * Dynamic Causal Action Evaluator (§2 & §3).
 * Delegates 100% dynamically to CausalRegistry via evaluateUiActionReadiness — zero static switch statements.
 */
export function evaluateCausalAction(
  state: GameState,
  action: CausalActionRequest
): CausalEvaluationResult {
  const { type: actionId, ...payload } = action;
  const readiness = evaluateUiActionReadiness(state, actionId, payload as Record<string, unknown>, {
    registry: causalRegistry,
  });

  const registered = causalRegistry.getActionDefinition(actionId);
  const dependencyNodeId = registered?.definition.dependencyNodeId;
  const downstreamEffects = dependencyNodeId ? getDownstreamImpacts(dependencyNodeId) : [];

  const checks: CausalPreconditionCheck[] = readiness.missingPrerequisites;
  const missingResources = [
    ...new Set(
      readiness.resourceRequirements
        .filter((req) => !req.available)
        .map((req) => req.resource)
    ),
  ] as CausalResourceKind[];

  return {
    ok: readiness.allowed,
    code: readiness.allowed
      ? 'CAUSAL_OK'
      : readiness.status === 'TEMPORARILY_UNAVAILABLE'
        ? 'INFRASTRUCTURE_UNAVAILABLE'
        : readiness.status === 'REQUIRES_APPROVAL'
          ? 'COMPLIANCE_OR_APPROVAL_REQUIRED'
          : `${actionId.toUpperCase()}_PREREQUISITES_UNMET`,
    domain: readiness.domain,
    actionType: actionId,
    message: readiness.allowed
      ? readiness.summary
      : readiness.whyBlocked ?? readiness.summary,
    checks,
    unmetDependencies: checks,
    missingResources,
    downstreamEffects,
    ...(readiness.recoveryPath[0] ? { remediation: readiness.recoveryPath[0] } : {}),
  };
}

export interface EcosystemCausalSnapshot {
  graphAudit: DependencyGraphAuditReport;
  registrySnapshot: CausalRegistrySnapshot;
  entityCompliance: ReturnType<typeof checkParentEntityCompliance>;
  atmTerminals: FacilityLifecycleEvaluation[];
  essentialServices: Record<EssentialServiceId, FacilityLifecycleEvaluation>;
  researchFacilities: Record<ResearchFacilityId, FacilityLifecycleEvaluation>;
  ownedBusinesses: Record<string, FacilityLifecycleEvaluation>;
  registeredFacilities: FacilityLifecycleEvaluation[];
}

export function auditEcosystemCausality(state: GameState): EcosystemCausalSnapshot {
  registerBuiltInCausalModules(causalRegistry);
  const graphAudit = causalRegistry.getGraphAudit();
  const registrySnapshot = causalRegistry.getSnapshot();
  const entityCompliance = checkParentEntityCompliance(state);
  const economy = computeEconomy(state);
  const infra = extractWorldInfrastructureContext(state, economy.essentialServices);

  const atmTerminals = (state.digitalBanking?.terminals ?? []).map((terminal) =>
    evaluateAtmTerminalLifecycle(terminal, state.banking, infra)
  );

  const essentialServices = Object.fromEntries(
    ESSENTIAL_SERVICES.map((service) => [
      service.id,
      evaluateEssentialFacilityLifecycle(state, service.id, economy.essentialServices),
    ])
  ) as Record<EssentialServiceId, FacilityLifecycleEvaluation>;

  const researchFacilities = Object.fromEntries(
    RESEARCH_FACILITIES.map((facility) => [
      facility.id,
      evaluateResearchFacilityLifecycle(state, facility.id, economy),
    ])
  ) as Record<ResearchFacilityId, FacilityLifecycleEvaluation>;

  const ownedBusinesses = Object.fromEntries(
    Object.entries(state.businesses)
      .filter(([, business]) => (business?.owned ?? 0) > 0)
      .map(([businessId]) => [
        businessId,
        evaluateBusinessFacilityLifecycle(state, businessId, economy),
      ])
  );

  const registeredFacilities = causalRegistry.evaluateAllRegisteredFacilities(state, infra);

  return {
    graphAudit,
    registrySnapshot,
    entityCompliance,
    atmTerminals,
    essentialServices,
    researchFacilities,
    ownedBusinesses,
    registeredFacilities,
  };
}
