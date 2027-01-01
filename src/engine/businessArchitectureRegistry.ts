import { getBusinessMetadata, type AssetTenureType, type BusinessMetadata } from './businessCardMetrics';
import { BUSINESSES, SECTORS, SECTOR_MAP } from './data/industries';
import { SUPPLY_CHAINS } from './data/supplyChain';
import { GLOBAL_BUSINESS_VALUATION_REGISTRY, type BusinessAssetArchetype } from './globalBusinessValuation';
import type { SectorId, SupplyChainId } from './types';
import { hasBusinessWorkforceOverride } from './workforce';

export type WorkforceProfileSource = 'business_override' | 'sector_fallback';

export type SupplyChainRole = 'producer' | 'storage' | 'logistics' | 'retail';

export interface ActivityClassificationRef {
  isicCode: string;
  isicVersion: 'ISIC_Rev5';
  kbli2025Code: string;
  kbliVersion: 'KBLI_2025';
  sectorTag: string;
}

export interface SupplyChainMembership {
  chainId: SupplyChainId;
  role: SupplyChainRole;
}

export interface BusinessArchitectureEntry {
  businessId: string;
  name: string;
  primarySectorId: SectorId;
  displayOrderSectorIndex: number;
  archetype: BusinessAssetArchetype;
  valuationProfileId: string;
  workforceProfileSource: WorkforceProfileSource;
  activityClassification: ActivityClassificationRef;
  valueTier: BusinessMetadata['valueTier'];
  assetTenure: AssetTenureType;
  supplyChainMemberships: ReadonlyArray<SupplyChainMembership>;
}

export interface BusinessArchitectureValidationResult {
  ok: boolean;
  sectorCount: number;
  businessCount: number;
  errors: string[];
  displayOrder: SectorId[];
  topologicalOrder: SectorId[];
}

/**
 * Display order (1..15) is strictly decoupled from the unlock dependency DAG.
 */
export function getSectorDisplayOrder(): SectorId[] {
  return [...SECTORS]
    .sort((a, b) => (a.displayOrder ?? a.order) - (b.displayOrder ?? b.order))
    .map((sector) => sector.id);
}

/**
 * Deterministic topological sort over sector unlock dependencies (Kahn's algorithm).
 * Returns cycles error if any dependency loop exists.
 */
export function getSectorTopologicalOrder(): { order: SectorId[]; hasCycle: boolean; remaining: SectorId[] } {
  const inDegree = new Map<SectorId, number>();
  const adjacency = new Map<SectorId, SectorId[]>();

  for (const sector of SECTORS) {
    inDegree.set(sector.id, 0);
    adjacency.set(sector.id, []);
  }

  for (const sector of SECTORS) {
    for (const depId of sector.dependencies) {
      if (!SECTOR_MAP[depId]) continue;
      adjacency.get(depId)!.push(sector.id);
      inDegree.set(sector.id, (inDegree.get(sector.id) ?? 0) + 1);
    }
  }

  const queue: SectorId[] = SECTORS
    .filter((sector) => (inDegree.get(sector.id) ?? 0) === 0)
    .sort((a, b) => a.order - b.order)
    .map((sector) => sector.id);

  const order: SectorId[] = [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);
    const neighbors = adjacency.get(current) ?? [];
    for (const next of neighbors) {
      const nextDeg = (inDegree.get(next) ?? 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) {
        queue.push(next);
      }
    }
  }

  const remaining = SECTORS.map((s) => s.id).filter((id) => !order.includes(id));
  return {
    order,
    hasCycle: remaining.length > 0,
    remaining,
  };
}

function buildSupplyChainMembershipsByBusiness(): Record<string, SupplyChainMembership[]> {
  const byBusiness: Record<string, SupplyChainMembership[]> = {};
  const add = (bizId: string, chainId: SupplyChainId, role: SupplyChainRole) => {
    if (!byBusiness[bizId]) byBusiness[bizId] = [];
    byBusiness[bizId].push({ chainId, role });
  };

  for (const chain of SUPPLY_CHAINS) {
    for (const id of chain.producerBusinessIds) add(id, chain.id, 'producer');
    for (const id of chain.storageBusinessIds) add(id, chain.id, 'storage');
    for (const id of chain.logisticsBusinessIds) add(id, chain.id, 'logistics');
    for (const id of chain.retailBusinessIds) add(id, chain.id, 'retail');
  }

  return byBusiness;
}

function buildBusinessArchitectureEntries(): ReadonlyArray<BusinessArchitectureEntry> {
  const displayOrder = getSectorDisplayOrder();
  const displayIndex = new Map<SectorId, number>(
    displayOrder.map((sectorId, idx) => [sectorId, idx + 1])
  );
  const memberships = buildSupplyChainMembershipsByBusiness();

  return BUSINESSES.map((biz) => {
    const valProfile = GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[biz.id];
    const meta = getBusinessMetadata(biz.id);
    return {
      businessId: biz.id,
      name: biz.name,
      primarySectorId: biz.sectorId,
      displayOrderSectorIndex: displayIndex.get(biz.sectorId) ?? 0,
      archetype: valProfile.archetype,
      valuationProfileId: biz.id,
      workforceProfileSource: hasBusinessWorkforceOverride(biz.id)
        ? 'business_override'
        : 'sector_fallback',
      activityClassification: {
        isicCode: meta.isicCode,
        isicVersion: 'ISIC_Rev5',
        kbli2025Code: meta.kbli2025Code,
        kbliVersion: 'KBLI_2025',
        sectorTag: meta.sectorTag,
      },
      valueTier: meta.valueTier,
      assetTenure: meta.assetTenure,
      supplyChainMemberships: memberships[biz.id] ?? [],
    };
  });
}

export const BUSINESS_ARCHITECTURE_REGISTRY: ReadonlyArray<BusinessArchitectureEntry> =
  buildBusinessArchitectureEntries();

export const BUSINESS_ARCHITECTURE_MAP: Readonly<Record<string, BusinessArchitectureEntry>> =
  Object.fromEntries(BUSINESS_ARCHITECTURE_REGISTRY.map((entry) => [entry.businessId, entry]));

export function getBusinessArchitecture(businessId: string): BusinessArchitectureEntry | undefined {
  return BUSINESS_ARCHITECTURE_MAP[businessId];
}

export function getBusinessesInSector(sectorId: SectorId): ReadonlyArray<BusinessArchitectureEntry> {
  return BUSINESS_ARCHITECTURE_REGISTRY.filter((entry) => entry.primarySectorId === sectorId);
}

export function validateBusinessArchitectureRegistry(): BusinessArchitectureValidationResult {
  const errors: string[] = [];
  const sectorIds = new Set(SECTORS.map((s) => s.id));
  const seenBusinessIds = new Set<string>();

  if (SECTORS.length !== 15) {
    errors.push(`Expected 15 sectors, found ${SECTORS.length}`);
  }
  if (sectorIds.size !== SECTORS.length) {
    errors.push('Duplicate SectorId detected in SECTORS');
  }

  for (const sector of SECTORS) {
    for (const depId of sector.dependencies) {
      if (!sectorIds.has(depId)) {
        errors.push(`Sector ${sector.id} depends on unknown sector ${depId}`);
      }
    }
    for (const syn of sector.synergies) {
      if (syn.targetSector !== 'all' && !sectorIds.has(syn.targetSector)) {
        errors.push(`Sector ${sector.id} synergy references unknown sector ${syn.targetSector}`);
      }
    }
  }

  if (BUSINESS_ARCHITECTURE_REGISTRY.length !== 92) {
    errors.push(`Expected 92 businesses, found ${BUSINESS_ARCHITECTURE_REGISTRY.length}`);
  }

  for (const entry of BUSINESS_ARCHITECTURE_REGISTRY) {
    if (seenBusinessIds.has(entry.businessId)) {
      errors.push(`Duplicate Business ID in registry: ${entry.businessId}`);
    }
    seenBusinessIds.add(entry.businessId);

    if (!sectorIds.has(entry.primarySectorId)) {
      errors.push(`Business ${entry.businessId} has invalid primarySectorId: ${entry.primarySectorId}`);
    }
    if (entry.displayOrderSectorIndex < 1 || entry.displayOrderSectorIndex > SECTORS.length) {
      errors.push(`Business ${entry.businessId} has invalid displayOrderSectorIndex: ${entry.displayOrderSectorIndex}`);
    }
    if (!GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles[entry.valuationProfileId]) {
      errors.push(`Business ${entry.businessId} missing valuation profile: ${entry.valuationProfileId}`);
    }
    if (!entry.activityClassification.isicCode || !entry.activityClassification.kbli2025Code) {
      errors.push(`Business ${entry.businessId} missing ISIC/KBLI classification`);
    }
  }

  const displayOrder = getSectorDisplayOrder();
  const topo = getSectorTopologicalOrder();
  if (topo.hasCycle) {
    errors.push(`Cycle detected in sector dependency DAG: ${topo.remaining.join(', ')}`);
  }

  return {
    ok: errors.length === 0,
    sectorCount: SECTORS.length,
    businessCount: BUSINESS_ARCHITECTURE_REGISTRY.length,
    errors,
    displayOrder,
    topologicalOrder: topo.order,
  };
}
