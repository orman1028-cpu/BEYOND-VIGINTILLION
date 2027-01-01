import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BUSINESS_ARCHITECTURE_MAP,
  BUSINESS_ARCHITECTURE_REGISTRY,
  getBusinessArchitecture,
  getBusinessesInSector,
  getSectorDisplayOrder,
  getSectorTopologicalOrder,
  validateBusinessArchitectureRegistry,
} from './businessArchitectureRegistry';
import { ACQUISITION_TARGETS, CORPORATE_MERGERS } from './data/corporate';
import { BUSINESS_ESSENTIAL_DEPENDENCIES } from './data/essentialServices';
import { SECTORS } from './data/industries';
import { RESEARCH_NODES } from './data/research';
import { UPGRADES } from './data/upgrades';
import { SAVE_SCHEMA_VERSION } from './saveManager';

const EXPECTED_DISPLAY_ORDER = [
  'food',
  'retail',
  'services',
  'professional',
  'manufacturing',
  'education_media',
  'realestate',
  'logistics',
  'finance',
  'energy',
  'utilities',
  'tech',
  'healthcare',
  'aerospace',
  'frontier_biotech',
];

test('Phase 1 canonical Business Architecture Registry validates cleanly with 15 sectors and 92 unique IDs', () => {
  const result = validateBusinessArchitectureRegistry();
  assert.equal(result.ok, true, `Registry validation errors: ${result.errors.join('; ')}`);
  assert.equal(result.sectorCount, 15);
  assert.equal(result.businessCount, 92);
  assert.equal(result.errors.length, 0);
  assert.ok(SAVE_SCHEMA_VERSION >= 29, 'Save schema version must not downgrade below v29');
});

test('Phase 1 display order is strictly decoupled from cycle-free DAG topological order', () => {
  const displayOrder = getSectorDisplayOrder();
  assert.deepEqual(displayOrder, EXPECTED_DISPLAY_ORDER);

  const topo = getSectorTopologicalOrder();
  assert.equal(topo.hasCycle, false, `Cycle detected: ${topo.remaining.join(', ')}`);
  assert.equal(topo.order.length, 15);
  assert.equal(new Set(topo.order).size, 15);

  const topoIndex = new Map(topo.order.map((id, i) => [id, i]));
  for (const sector of SECTORS) {
    for (const depId of sector.dependencies) {
      assert.ok(
        (topoIndex.get(depId) ?? -1) < (topoIndex.get(sector.id) ?? -1),
        `Sector ${sector.id} must appear after dependency ${depId} in topological order`
      );
    }
  }
});

test('Phase 1 enforces 5 v1.1 sector movements and 3 ADR identities with stable Business IDs', () => {
  assert.equal(getBusinessArchitecture('food_manufacturing')?.primarySectorId, 'manufacturing');
  assert.equal(getBusinessArchitecture('food_factory')?.primarySectorId, 'manufacturing');
  assert.equal(getBusinessArchitecture('global_marketplace')?.primarySectorId, 'tech');
  assert.equal(getBusinessArchitecture('subscription_media')?.primarySectorId, 'education_media');
  assert.equal(getBusinessArchitecture('biotechnology')?.primarySectorId, 'frontier_biotech');
  assert.equal(getBusinessArchitecture('advanced_research_center')?.primarySectorId, 'frontier_biotech');

  assert.equal(
    getBusinessArchitecture('freight_forwarder')?.name,
    'Freight Forwarding & Multimodal Logistics'
  );
  assert.equal(
    getBusinessArchitecture('global_financial_corp')?.name,
    'Global Investment Bank & Capital Advisory'
  );
  assert.equal(
    getBusinessArchitecture('food_factory')?.name,
    'Bulk Food Processing & Ingredients'
  );
  assert.equal(
    getBusinessArchitecture('food_manufacturing')?.name,
    'Packaged & Value-Added Food Manufacturing'
  );

  assert.equal(getBusinessesInSector('frontier_biotech').length, 2);
  assert.equal(getBusinessesInSector('healthcare').length, 4);

  const overrideCount = BUSINESS_ARCHITECTURE_REGISTRY.filter(
    (entry) => entry.workforceProfileSource === 'business_override'
  ).length;
  assert.equal(overrideCount, 9);
  assert.equal(Object.keys(BUSINESS_ARCHITECTURE_MAP).length, 92);
});

test('Phase 1 finds zero unresolved sector references across engine catalogs', () => {
  const validSectors = new Set(SECTORS.map((s) => s.id));
  const allowedAliases = new Set(['life_sciences']);

  for (const sector of SECTORS) {
    assert.ok(
      sector.id in BUSINESS_ESSENTIAL_DEPENDENCIES,
      `Missing essential service mapping for sector ${sector.id}`
    );
  }

  for (const acq of ACQUISITION_TARGETS) {
    for (const sid of acq.sectorIds) {
      assert.ok(validSectors.has(sid), `Acquisition ${acq.id} references unknown sector ${sid}`);
    }
  }

  const checkRequirements = (
    owner: string,
    reqs: ReadonlyArray<{ type: string; targetId?: string }>
  ) => {
    for (const req of reqs) {
      if (
        (req.type === 'sector_owned_count' || req.type === 'industry_level') &&
        req.targetId
      ) {
        assert.ok(
          validSectors.has(req.targetId as never) || allowedAliases.has(req.targetId),
          `${owner} references unknown sector ${req.targetId}`
        );
      }
    }
  };

  for (const upg of UPGRADES) {
    checkRequirements(`Upgrade ${upg.id}`, upg.requirements);
    if ('sectorId' in upg.effect && upg.effect.sectorId) {
      assert.ok(
        validSectors.has(upg.effect.sectorId),
        `Upgrade ${upg.id} effect references unknown sector ${upg.effect.sectorId}`
      );
    }
  }

  for (const node of RESEARCH_NODES) {
    for (const sid of Object.keys(node.requirements.minIndustryLevels ?? {})) {
      assert.ok(
        validSectors.has(sid as never) || allowedAliases.has(sid),
        `Research ${node.id} minIndustryLevels references unknown sector ${sid}`
      );
    }
    for (const bizId of Object.keys(node.requirements.minBusinessOwned ?? {})) {
      assert.ok(
        bizId in BUSINESS_ARCHITECTURE_MAP,
        `Research ${node.id} minBusinessOwned references unknown business ${bizId}`
      );
    }
  }

  for (const merger of CORPORATE_MERGERS) {
    if (merger.unlockRequirements) {
      checkRequirements(`Merger ${merger.id}`, merger.unlockRequirements);
    }
  }
});
