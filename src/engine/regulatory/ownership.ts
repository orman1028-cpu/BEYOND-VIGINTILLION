import type { CorporateRegistryState, OwnershipEdge } from './types';

export interface BeneficialOwnerResult {
  ownerId: string;
  ownershipPct: number;
  votingPct: number;
}

export interface OwnershipGraphResult {
  valid: boolean;
  hasCycle: boolean;
  issues: string[];
  beneficialOwners: BeneficialOwnerResult[];
  blockedOwnershipPct: number;
  blockedVotingPct: number;
  blockedBy50PercentRule: boolean;
  controlReviewRequired: boolean;
}

function activeEdges(edges: OwnershipEdge[], asOf: string): OwnershipEdge[] {
  return edges.filter((edge) => edge.effectiveFrom <= asOf && (edge.effectiveTo === null || edge.effectiveTo >= asOf));
}

export function resolveBeneficialOwners(
  registry: CorporateRegistryState,
  entityId: string,
  asOf: string,
  maxDepth = 32
): { owners: BeneficialOwnerResult[]; hasCycle: boolean } {
  const byEntity = new Map<string, OwnershipEdge[]>();
  for (const edge of activeEdges(registry.ownershipEdges, asOf)) {
    const list = byEntity.get(edge.entityId) ?? [];
    list.push(edge);
    byEntity.set(edge.entityId, list);
  }
  let hasCycle = false;
  const totals = new Map<string, { ownership: number; voting: number }>();
  const walk = (currentEntityId: string, ownershipFactor: number, votingFactor: number, visited: Set<string>, depth: number) => {
    if (depth > maxDepth || visited.has(currentEntityId)) {
      hasCycle = true;
      return;
    }
    const nextVisited = new Set(visited);
    nextVisited.add(currentEntityId);
    for (const edge of byEntity.get(currentEntityId) ?? []) {
      const nextOwnership = ownershipFactor * edge.equityPct / 100;
      const nextVoting = votingFactor * edge.votingPct / 100;
      if (edge.ownerType === 'person') {
        const current = totals.get(edge.ownerId) ?? { ownership: 0, voting: 0 };
        current.ownership += nextOwnership * 100;
        current.voting += nextVoting * 100;
        totals.set(edge.ownerId, current);
      } else {
        walk(edge.ownerId, nextOwnership, nextVoting, nextVisited, depth + 1);
      }
    }
  };
  walk(entityId, 1, 1, new Set(), 0);
  const owners = [...totals.entries()].map(([ownerId, value]) => ({
    ownerId,
    ownershipPct: Math.min(100, value.ownership),
    votingPct: Math.min(100, value.voting),
  })).sort((a, b) => b.ownershipPct - a.ownershipPct || a.ownerId.localeCompare(b.ownerId));
  return { owners, hasCycle };
}

export function evaluateOwnershipGraph(registry: CorporateRegistryState, entityId: string, asOf: string): OwnershipGraphResult {
  if (!registry.entities.some((item) => item.id === entityId)) {
    return { valid: false, hasCycle: false, issues: ['Legal entity was not found.'], beneficialOwners: [], blockedOwnershipPct: 0, blockedVotingPct: 0, blockedBy50PercentRule: false, controlReviewRequired: false };
  }
  const { owners, hasCycle } = resolveBeneficialOwners(registry, entityId, asOf);
  const issues: string[] = [];
  if (hasCycle) issues.push('Ownership graph contains a cycle or exceeds the safe traversal depth.');
  if (!owners.length) issues.push('Ultimate beneficial ownership could not be resolved.');
  const blocked = new Set(registry.sanctionsScreening.blockedPartyIds);
  const blockedOwnershipPct = Math.min(100, owners.reduce((sum, owner) => sum + (blocked.has(owner.ownerId) ? owner.ownershipPct : 0), 0));
  const blockedVotingPct = Math.min(100, owners.reduce((sum, owner) => sum + (blocked.has(owner.ownerId) ? owner.votingPct : 0), 0));
  return {
    valid: !hasCycle && owners.length > 0,
    hasCycle,
    issues,
    beneficialOwners: owners,
    blockedOwnershipPct,
    blockedVotingPct,
    blockedBy50PercentRule: blockedOwnershipPct >= 50,
    // Voting control is a review signal, not an automatic OFAC 50% ownership block.
    controlReviewRequired: blockedVotingPct > 0 && blockedOwnershipPct < 50,
  };
}
