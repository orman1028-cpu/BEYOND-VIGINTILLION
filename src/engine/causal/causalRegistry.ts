import type { GameState } from '../types';
import { auditCausalDependencyGraph } from './dependencyGraph';
import { evaluateGenericFacilityLifecycle, validateLifecycleTransition } from './facilityLifecycle';
import type {
  CausalActionDefinition,
  CausalDomain,
  CausalEdge,
  CausalEventSubscription,
  CausalModuleManifest,
  CausalNode,
  CausalRegistryModuleRecord,
  CausalRegistrySnapshot,
  DependencyGraphAuditReport,
  FacilityLifecycleEvaluation,
  FacilityLifecycleStage,
  GenericFacilityAdapterDefinition,
  WorldInfrastructureContext,
} from './types';

export const CAUSAL_CORE_VERSION = '2.0.0';

export interface RegistryRegistrationResult {
  ok: boolean;
  code: string;
  message: string;
  moduleId: string;
  errors: string[];
}

function parseSemver(version: string): { major: number; minor: number; patch: number } | null {
  const clean = version.trim().replace(/^v/i, '');
  const parts = clean.split('.');
  if (parts.length < 2 || parts.length > 3) return null;
  const major = Number(parts[0]);
  const minor = Number(parts[1]);
  const patch = Number(parts[2] ?? 0);
  if (!Number.isInteger(major) || !Number.isInteger(minor) || !Number.isInteger(patch) || major < 0 || minor < 0 || patch < 0) {
    return null;
  }
  return { major, minor, patch };
}

function isCoreCompatible(range: string, coreVersion = CAUSAL_CORE_VERSION): boolean {
  const core = parseSemver(coreVersion);
  if (!core) return false;
  const trimmed = range.trim();
  if (!trimmed) return false;
  if (trimmed === '*' || trimmed === '2.x' || trimmed === '^2.0.0') return core.major === 2;
  if (trimmed.startsWith('^')) {
    const req = parseSemver(trimmed.slice(1));
    return Boolean(req && req.major === core.major && (core.minor > req.minor || (core.minor === req.minor && core.patch >= req.patch)));
  }
  if (trimmed.startsWith('>=')) {
    const req = parseSemver(trimmed.slice(2));
    if (!req) return false;
    if (core.major !== req.major) return core.major > req.major;
    if (core.minor !== req.minor) return core.minor > req.minor;
    return core.patch >= req.patch;
  }
  const exact = parseSemver(trimmed);
  return Boolean(exact && exact.major === core.major && exact.minor === core.minor);
}

function computeIntegrityHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Open-Closed Dynamic Causal Module Registry (§2).
 * Modules declare nodes, edges, actions, facility adapters, and event subscriptions
 * declaratively without modifying causal engine core.
 */
export class CausalRegistry<TState = GameState> {
  private readonly modules = new Map<string, CausalRegistryModuleRecord<TState>>();
  private readonly actionIndex = new Map<
    string,
    { moduleId: string; definition: CausalActionDefinition<unknown, TState, unknown> }
  >();
  private readonly facilityAdapterIndex = new Map<
    string,
    { moduleId: string; adapter: GenericFacilityAdapterDefinition<TState> }
  >();
  private readonly subscriptionIndex: Array<{
    moduleId: string;
    subscription: CausalEventSubscription<TState>;
  }> = [];

  private cachedNodes: readonly CausalNode[] = [];
  private cachedEdges: readonly CausalEdge[] = [];
  private cachedGraphAudit: DependencyGraphAuditReport | null = null;
  private dirty = true;

  private rebuildIndexes(): void {
    this.actionIndex.clear();
    this.facilityAdapterIndex.clear();
    this.subscriptionIndex.length = 0;

    const nodes: CausalNode[] = [];
    const edges: CausalEdge[] = [];

    for (const record of this.modules.values()) {
      if (!record.active) continue;
      const manifest = record.manifest;
      for (const node of manifest.nodes ?? []) {
        nodes.push({ ...node, moduleId: manifest.moduleId });
      }
      for (const edge of manifest.edges ?? []) {
        edges.push({ ...edge, moduleId: manifest.moduleId });
      }
      for (const action of manifest.actions ?? []) {
        this.actionIndex.set(action.actionId, {
          moduleId: manifest.moduleId,
          definition: { ...action, moduleId: manifest.moduleId },
        });
      }
      for (const adapter of manifest.facilityAdapters ?? []) {
        this.facilityAdapterIndex.set(adapter.facilityType, {
          moduleId: manifest.moduleId,
          adapter,
        });
      }
      for (const subscription of manifest.eventSubscriptions ?? []) {
        this.subscriptionIndex.push({
          moduleId: manifest.moduleId,
          subscription,
        });
      }
    }

    this.subscriptionIndex.sort((a, b) => b.subscription.priority - a.subscription.priority);
    this.cachedNodes = Object.freeze(nodes);
    this.cachedEdges = Object.freeze(edges);
    this.cachedGraphAudit = auditCausalDependencyGraph(nodes, edges);
    this.dirty = false;
  }

  private ensureFresh(): void {
    if (this.dirty) this.rebuildIndexes();
  }

  /**
   * Validates manifest schema, dependencies, graph acyclicity, lifecycle rules,
   * and rule conflicts before committing module activation.
   */
  public registerModule(
    manifest: CausalModuleManifest<TState>,
    options: { activate?: boolean; registeredAt?: number } = {}
  ): RegistryRegistrationResult {
    const errors: string[] = [];
    const moduleId = manifest.moduleId?.trim();
    const shouldActivate = options.activate !== false;

    if (!moduleId) {
      return {
        ok: false,
        code: 'INVALID_MODULE_SCHEMA',
        message: 'moduleId is required.',
        moduleId: '',
        errors: ['Missing moduleId'],
      };
    }

    if (this.modules.has(moduleId)) {
      return {
        ok: false,
        code: 'DUPLICATE_MODULE_REGISTRATION',
        message: `Causal module '${moduleId}' is already registered.`,
        moduleId,
        errors: [`Duplicate moduleId: ${moduleId}`],
      };
    }

    if (!parseSemver(manifest.version)) {
      errors.push(`Invalid module semantic version '${manifest.version}'.`);
    }
    if (!isCoreCompatible(manifest.compatibleCoreRange)) {
      errors.push(
        `Module '${moduleId}' compatibleCoreRange '${manifest.compatibleCoreRange}' is incompatible with causal core ${CAUSAL_CORE_VERSION}.`
      );
    }

    for (const requiredMod of manifest.requiresModules ?? []) {
      const dep = this.modules.get(requiredMod);
      if (!dep || (shouldActivate && !dep.active)) {
        errors.push(`Missing or inactive module dependency '${requiredMod}'.`);
      }
    }

    // Check duplicate action IDs or conflicting facility adapters against active modules
    this.ensureFresh();
    for (const action of manifest.actions ?? []) {
      if (!action.actionId?.trim() || typeof action.execute !== 'function' || typeof action.evaluatePreconditions !== 'function') {
        errors.push(`Action '${action?.actionId ?? 'unknown'}' violates CausalActionDefinition contract.`);
      } else if (this.actionIndex.has(action.actionId)) {
        errors.push(
          `Action ID conflict: '${action.actionId}' already registered by module '${this.actionIndex.get(action.actionId)!.moduleId}'.`
        );
      }
    }

    for (const adapter of manifest.facilityAdapters ?? []) {
      if (!adapter.facilityType?.trim() || typeof adapter.enumerateFacilities !== 'function') {
        errors.push(`Facility adapter '${adapter?.facilityType ?? 'unknown'}' violates GenericFacilityAdapterDefinition contract.`);
      } else if (this.facilityAdapterIndex.has(adapter.facilityType)) {
        errors.push(
          `Facility adapter conflict: '${adapter.facilityType}' already registered by '${this.facilityAdapterIndex.get(adapter.facilityType)!.moduleId}'.`
        );
      }
      if (adapter.allowedTransitions) {
        for (const [fromStage, targets] of Object.entries(adapter.allowedTransitions)) {
          if (fromStage === 'DECOMMISSIONED' && targets.some((target) => target !== 'DECOMMISSIONED')) {
            errors.push(`Invalid lifecycle rule in '${adapter.facilityType}': DECOMMISSIONED cannot reactivate.`);
          }
          for (const target of targets) {
            const check = validateLifecycleTransition(fromStage as FacilityLifecycleStage, target);
            if (!check.valid && fromStage === 'DECOMMISSIONED') {
              errors.push(check.reason ?? 'Invalid lifecycle transition.');
            }
          }
        }
      }
    }

    // Validate combined dependency graph BEFORE committing registration
    const existingNodes = this.getActiveNodes();
    const existingEdges = this.getActiveEdges();
    const candidateNodes: CausalNode[] = [
      ...existingNodes,
      ...(manifest.nodes ?? []).map((n) => ({ ...n, moduleId })),
    ];
    const candidateEdges: CausalEdge[] = [
      ...existingEdges,
      ...(manifest.edges ?? []).map((e) => ({ ...e, moduleId })),
    ];
    const candidateAudit = auditCausalDependencyGraph(candidateNodes, candidateEdges);

    if (candidateAudit.duplicateNodeIds.length > 0) {
      errors.push(`Duplicate node IDs: ${candidateAudit.duplicateNodeIds.join(', ')}`);
    }
    if (candidateAudit.invalidEdgeRefs.length > 0) {
      errors.push(`Broken dependency edge(s): ${candidateAudit.invalidEdgeRefs.join(', ')}`);
    }
    if (candidateAudit.cycles.length > 0) {
      errors.push(`Circular dependency detected: ${candidateAudit.cycles.map((c) => c.join(' -> ')).join('; ')}`);
    }
    if (candidateAudit.dependencyConflicts.length > 0) {
      errors.push(`Conflicting dependency rules: ${candidateAudit.dependencyConflicts.join('; ')}`);
    }
    if (candidateAudit.unreachableFromRoot.length > 0) {
      errors.push(`Unreachable/deadlocked dependency nodes: ${candidateAudit.unreachableFromRoot.join(', ')}`);
    }

    if (errors.length > 0) {
      return {
        ok: false,
        code: candidateAudit.cycles.length > 0
          ? 'CIRCULAR_DEPENDENCY_REJECTED'
          : candidateAudit.invalidEdgeRefs.length > 0
            ? 'BROKEN_DEPENDENCY_REJECTED'
            : 'MODULE_REGISTRATION_REJECTED',
        message: errors[0],
        moduleId,
        errors,
      };
    }

    // Defensive freeze copy so callers cannot mutate registry internals
    const frozenManifest: CausalModuleManifest<TState> = {
      ...manifest,
      moduleId,
      nodes: [...(manifest.nodes ?? [])],
      edges: [...(manifest.edges ?? [])],
      actions: [...(manifest.actions ?? [])],
      facilityAdapters: [...(manifest.facilityAdapters ?? [])],
      eventSubscriptions: [...(manifest.eventSubscriptions ?? [])],
    };

    const integrityHash = computeIntegrityHash(
      JSON.stringify({
        moduleId,
        version: manifest.version,
        domain: manifest.domain,
        nodes: (manifest.nodes ?? []).map((n) => n.id),
        edges: (manifest.edges ?? []).map((e) => `${e.from}->${e.to}:${e.kind}`),
        actions: (manifest.actions ?? []).map((a) => a.actionId),
        facilities: (manifest.facilityAdapters ?? []).map((f) => f.facilityType),
      })
    );

    this.modules.set(moduleId, {
      manifest: frozenManifest,
      active: shouldActivate,
      registeredAt: options.registeredAt ?? 0,
      integrityHash,
    });
    this.dirty = true;
    this.ensureFresh();

    return {
      ok: true,
      code: 'MODULE_REGISTERED',
      message: `Module '${moduleId}' v${manifest.version} registered${shouldActivate ? ' and activated' : ' (inactive)'}.`,
      moduleId,
      errors: [],
    };
  }

  public activateModule(
    moduleId: string,
    state?: TState,
    context?: WorldInfrastructureContext
  ): { ok: boolean; code: string; message: string } {
    const record = this.modules.get(moduleId);
    if (!record) {
      return { ok: false, code: 'MODULE_NOT_FOUND', message: `Module '${moduleId}' is not registered.` };
    }
    if (record.active) {
      return { ok: true, code: 'ALREADY_ACTIVE', message: `Module '${moduleId}' is already active.` };
    }
    for (const depId of record.manifest.requiresModules ?? []) {
      const dep = this.modules.get(depId);
      if (!dep || !dep.active) {
        return {
          ok: false,
          code: 'MISSING_MODULE_DEPENDENCY',
          message: `Cannot activate '${moduleId}' because required module '${depId}' is inactive.`,
        };
      }
    }
    if (record.manifest.activationValidator && state && context) {
      const valid = record.manifest.activationValidator(state, context);
      if (!valid.ok) {
        return {
          ok: false,
          code: 'ACTIVATION_POLICY_REJECTED',
          message: valid.reason ?? `Activation policy rejected '${moduleId}'.`,
        };
      }
    }

    // Validate combined graph before toggling active = true
    const candidateNodes = [
      ...this.getActiveNodes(),
      ...(record.manifest.nodes ?? []).map((n) => ({ ...n, moduleId })),
    ];
    const candidateEdges = [
      ...this.getActiveEdges(),
      ...(record.manifest.edges ?? []).map((e) => ({ ...e, moduleId })),
    ];
    const audit = auditCausalDependencyGraph(candidateNodes, candidateEdges);
    if (!audit.valid) {
      return {
        ok: false,
        code: 'ACTIVATION_GRAPH_INVALID',
        message: `Cannot activate '${moduleId}': broken or cyclic dependency graph.`,
      };
    }

    record.active = true;
    this.dirty = true;
    this.ensureFresh();
    return { ok: true, code: 'MODULE_ACTIVATED', message: `Module '${moduleId}' activated.` };
  }

  public deactivateModule(moduleId: string): { ok: boolean; code: string; message: string } {
    const record = this.modules.get(moduleId);
    if (!record) {
      return { ok: false, code: 'MODULE_NOT_FOUND', message: `Module '${moduleId}' is not registered.` };
    }
    if (!record.active) {
      return { ok: true, code: 'ALREADY_INACTIVE', message: `Module '${moduleId}' is already inactive.` };
    }
    for (const [otherId, other] of this.modules.entries()) {
      if (other.active && otherId !== moduleId && (other.manifest.requiresModules ?? []).includes(moduleId)) {
        return {
          ok: false,
          code: 'MODULE_DEPENDED_UPON',
          message: `Cannot deactivate '${moduleId}' while active module '${otherId}' depends on it.`,
        };
      }
    }
    record.active = false;
    this.dirty = true;
    this.ensureFresh();
    return { ok: true, code: 'MODULE_DEACTIVATED', message: `Module '${moduleId}' deactivated.` };
  }

  public hasModule(moduleId: string): boolean {
    return this.modules.has(moduleId);
  }

  public isModuleActive(moduleId: string): boolean {
    return Boolean(this.modules.get(moduleId)?.active);
  }

  public getActionDefinition(
    actionId: string
  ): { moduleId: string; definition: CausalActionDefinition<unknown, TState, unknown> } | undefined {
    this.ensureFresh();
    return this.actionIndex.get(actionId);
  }

  public listActionIds(): string[] {
    this.ensureFresh();
    return [...this.actionIndex.keys()];
  }

  public getFacilityAdapter(
    facilityType: string
  ): { moduleId: string; adapter: GenericFacilityAdapterDefinition<TState> } | undefined {
    this.ensureFresh();
    return this.facilityAdapterIndex.get(facilityType);
  }

  public evaluateAllRegisteredFacilities(
    state: TState,
    context: WorldInfrastructureContext
  ): FacilityLifecycleEvaluation[] {
    this.ensureFresh();
    const results: FacilityLifecycleEvaluation[] = [];
    for (const { adapter } of this.facilityAdapterIndex.values()) {
      const instances = adapter.enumerateFacilities(state, context);
      for (const descriptor of instances) {
        results.push(evaluateGenericFacilityLifecycle(descriptor, context));
      }
    }
    return results;
  }

  public getSubscriptionsForEvent(eventType: string): Array<{
    moduleId: string;
    subscription: CausalEventSubscription<TState>;
  }> {
    this.ensureFresh();
    return this.subscriptionIndex.filter(
      ({ subscription }) =>
        subscription.eventTypes.includes('*') || subscription.eventTypes.includes(eventType)
    );
  }

  public getActiveNodes(): readonly CausalNode[] {
    this.ensureFresh();
    return this.cachedNodes;
  }

  public getActiveEdges(): readonly CausalEdge[] {
    this.ensureFresh();
    return this.cachedEdges;
  }

  public getGraphAudit(): DependencyGraphAuditReport {
    this.ensureFresh();
    return this.cachedGraphAudit!;
  }

  public getModuleDomain(moduleId: string): CausalDomain | undefined {
    return this.modules.get(moduleId)?.manifest.domain;
  }

  public getSnapshot(): CausalRegistrySnapshot {
    this.ensureFresh();
    const modulesList = [...this.modules.values()].map((record) => ({
      moduleId: record.manifest.moduleId,
      version: record.manifest.version,
      domain: record.manifest.domain,
      active: record.active,
      actions: (record.manifest.actions ?? []).map((a) => a.actionId),
      facilityTypes: (record.manifest.facilityAdapters ?? []).map((f) => f.facilityType),
    }));

    return {
      coreVersion: CAUSAL_CORE_VERSION,
      integrityHash: computeIntegrityHash(
        JSON.stringify(
          modulesList.map((m) => `${m.moduleId}@${m.version}:${m.active}:${m.actions.join(',')}:${m.facilityTypes.join(',')}`)
        )
      ),
      moduleCount: this.modules.size,
      activeModuleCount: modulesList.filter((m) => m.active).length,
      nodeCount: this.cachedNodes.length,
      edgeCount: this.cachedEdges.length,
      actionCount: this.actionIndex.size,
      facilityAdapterCount: this.facilityAdapterIndex.size,
      subscriptionCount: this.subscriptionIndex.length,
      modules: modulesList,
      graphAudit: this.cachedGraphAudit!,
    };
  }

  public verifyIntegrity(): { ok: boolean; issues: string[]; snapshot: CausalRegistrySnapshot } {
    const snapshot = this.getSnapshot();
    const issues: string[] = [];
    if (!snapshot.graphAudit.valid) {
      if (snapshot.graphAudit.cycles.length > 0) issues.push('Active dependency graph contains cycle(s).');
      if (snapshot.graphAudit.invalidEdgeRefs.length > 0) issues.push('Active dependency graph has broken edge reference(s).');
      if (snapshot.graphAudit.deadlockedNodes.length > 0) issues.push('Active dependency graph has deadlocked node(s).');
    }
    return {
      ok: issues.length === 0,
      issues,
      snapshot,
    };
  }
}

export function createCausalRegistry<TState = GameState>(): CausalRegistry<TState> {
  return new CausalRegistry<TState>();
}

/** Shared canonical runtime registry populated by registerBuiltInCausalModules(). */
export const causalRegistry: CausalRegistry<GameState> = new CausalRegistry<GameState>();
