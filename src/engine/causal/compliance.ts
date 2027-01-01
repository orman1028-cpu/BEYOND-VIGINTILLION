import type { LegalEntity } from '../regulatory/types';
import type { GameState } from '../types';

export interface EntityComplianceResult {
  ok: boolean;
  entity?: LegalEntity;
  code: 'COMPLIANT' | 'ENTITY_NOT_FOUND' | 'ENTITY_INACTIVE' | 'ENTITY_SANCTIONED';
  message: string;
}

export function checkParentEntityCompliance(state: GameState): EntityComplianceResult {
  const registry = state.corporateRegistry;
  if (!registry || !Array.isArray(registry.entities) || registry.entities.length === 0) {
    return {
      ok: false,
      code: 'ENTITY_NOT_FOUND',
      message: 'Parent legal entity not found.',
    };
  }

  const entity =
    registry.entities.find((item) => item.id === 'player-parent-entity') ??
    registry.entities[0];

  if (!entity) {
    return {
      ok: false,
      code: 'ENTITY_NOT_FOUND',
      message: 'Parent legal entity not found.',
    };
  }

  if (!entity.isActive || entity.status !== 'active') {
    return {
      ok: false,
      entity,
      code: 'ENTITY_INACTIVE',
      message: `Legal entity "${entity.legalName}" is currently ${entity.status} and cannot authorize commercial transactions.`,
    };
  }

  const blocked = registry.sanctionsScreening?.blockedPartyIds ?? [];
  if (
    entity.sanctionsStatus === 'listed' ||
    entity.sanctionsStatus === 'potential_match' ||
    blocked.includes(entity.id)
  ) {
    return {
      ok: false,
      entity,
      code: 'ENTITY_SANCTIONED',
      message: `Legal entity "${entity.legalName}" is blocked due to sanctions compliance status.`,
    };
  }

  return {
    ok: true,
    entity,
    code: 'COMPLIANT',
    message: 'Legal entity is active and sanctions-clear.',
  };
}
