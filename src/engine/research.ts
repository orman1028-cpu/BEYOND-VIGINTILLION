import {
  add, div, fromNumber, gte, gt, min, mulScalar, subFloorZero, toNumberClamped, ZERO,
} from './bigNum';
import { computeEconomy } from './economy';
import { getCatalogInvestmentPrice, isCatalogInvestmentCurrencyCompatible } from './globalBusinessValuation';
import {
  RESEARCH_FACILITIES, RESEARCH_MATERIALS, RESEARCH_NODES, RESEARCH_NODE_MAP, RESEARCH_FACILITY_OPERATING_COST_PER_DAY, createInitialResearchState,
} from './data/research';
import { getSectorIndustryLevel, getSectorOwnedCompanyCount } from './requirements';
import { checkParentEntityCompliance } from './causal/compliance';
import { postCapitalInvestmentJournal, postSimpleJournal } from './regulatory/accounting';
import type {
  EconomicSummary, GameState, ResearchFacilityId, ResearchMaterialId,
  ResearchNode, ResearchState, SectorId,
} from './types';

export interface ResearchCheck {
  label: string;
  actual: string;
  target: string;
  met: boolean;
}

export interface ResearchReadiness {
  ready: boolean;
  checks: ResearchCheck[];
  missing: ResearchCheck[];
  cashCost: import('./bigNum').BigNum;
  rpCost: import('./bigNum').BigNum;
}

const formatCount = (value: number): string => Math.max(0, Math.floor(value)).toLocaleString('en-US');
const formatBigNum = (value: import('./bigNum').BigNum): string => value.m.toFixed(2) + 'e' + value.e;
const coverageOf = (economy: EconomicSummary, serviceId: 'electricity' | 'communications' | 'clean_water'): number =>
  economy.essentialServices.enabled ? economy.essentialServices.services[serviceId].coveragePct : 0;

export function validateResearchDependencyGraph(): { valid: boolean; cycles: string[]; invalidReferences: string[] } {
  const known = new Set(RESEARCH_NODES.map((node) => node.id));
  const cycles: string[] = [];
  const invalidReferences: string[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const dependenciesOf = (node: ResearchNode): string[] => [
    ...(node.requirements.allOf ?? []),
    ...(node.requirements.anyOf ?? []).flat(),
  ];

  for (const node of RESEARCH_NODES) {
    for (const dependency of dependenciesOf(node)) {
      if (!known.has(dependency)) {
        invalidReferences.push(node.id + ' references missing node ' + dependency);
      }
    }
  }

  const visit = (nodeId: string, trail: string[]) => {
    if (visiting.has(nodeId)) {
      cycles.push([...trail, nodeId].join(' -> '));
      return;
    }
    if (visited.has(nodeId)) return;
    const node = RESEARCH_NODE_MAP[nodeId];
    if (!node) return;
    visiting.add(nodeId);
    for (const dependency of dependenciesOf(node)) {
      if (known.has(dependency)) visit(dependency, [...trail, nodeId]);
    }
    visiting.delete(nodeId);
    visited.add(nodeId);
  };

  for (const node of RESEARCH_NODES) visit(node.id, []);
  return { valid: cycles.length === 0 && invalidReferences.length === 0, cycles, invalidReferences };
}

export function isResearchCompleted(state: GameState, nodeId: string): boolean {
  if (state.research?.completedResearch.includes(nodeId)) return true;
  const node = RESEARCH_NODE_MAP[nodeId];
  return Boolean(node?.legacyUpgradeIds?.some((upgradeId) => state.upgrades.includes(upgradeId)));
}

export function getResearchOperatingCostPerSec(state: GameState): import('./bigNum').BigNum {
  const facilities = state.research?.facilities;
  if (!facilities) return ZERO;
  const dailyCost = facilities.basicLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.basicLab
    + facilities.advancedLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.advancedLab
    + facilities.quantumLab * RESEARCH_FACILITY_OPERATING_COST_PER_DAY.quantumLab;
  return fromNumber(dailyCost / 86_400);
}

export function getResearchPointsPerSecond(state: GameState, economy: EconomicSummary = computeEconomy(state)): import('./bigNum').BigNum {
  const facilities = state.research?.facilities;
  if (!facilities || !economy.essentialServices.enabled) return ZERO;
  const base = (facilities.basicLab ?? 0) + (facilities.advancedLab ?? 0) * 10 + (facilities.quantumLab ?? 0) * 100;
  if (base <= 0) return ZERO;

  const utilityFactor = Math.min(
    1,
    coverageOf(economy, 'electricity') / 100,
    coverageOf(economy, 'communications') / 100,
    coverageOf(economy, 'clean_water') / 100
  );
  if (utilityFactor <= 0) return ZERO;
  const operatingCost = getResearchOperatingCostPerSec(state);
  const requiredRunway = mulScalar(operatingCost, 7 * 86_400);
  const fundingFactor = gt(requiredRunway, ZERO)
    ? Math.max(0, Math.min(1, toNumberClamped(div(state.cash, requiredRunway))))
    : 1;
  if (fundingFactor <= 0) return ZERO;

  const techLevel = getSectorIndustryLevel(state, 'tech');
  const healthcareLevel = getSectorIndustryLevel(state, 'healthcare');
  const capabilityMultiplier = 1 + techLevel * 0.08 + healthcareLevel * 0.04;
  return mulScalar(fromNumber(base * capabilityMultiplier), utilityFactor * fundingFactor);
}

function checkServiceRequirements(
  economy: EconomicSummary,
  thresholds: Partial<Record<'electricity' | 'communications' | 'clean_water', number>> | undefined,
  checks: ResearchCheck[]
): void {
  if (!thresholds) return;
  if (!economy.essentialServices.enabled) {
    checks.push({ label: 'Essential infrastructure activated', actual: 'Inactive', target: 'Active', met: false });
    return;
  }
  for (const [rawId, threshold] of Object.entries(thresholds)) {
    const id = rawId as 'electricity' | 'communications' | 'clean_water';
    const actual = coverageOf(economy, id);
    checks.push({
      label: id.replace('_', ' ') + ' service coverage',
      actual: actual.toFixed(1) + '%',
      target: threshold + '%',
      met: actual + 1e-9 >= threshold,
    });
  }
}

function checkResearchRequirements(
  state: GameState,
  node: ResearchNode,
  economy: EconomicSummary
): ResearchCheck[] {
  const req = node.requirements;
  const checks: ResearchCheck[] = [];

  for (const prerequisite of req.allOf ?? []) {
    const met = isResearchCompleted(state, prerequisite);
    checks.push({
      label: 'Completed research: ' + (RESEARCH_NODE_MAP[prerequisite]?.name ?? prerequisite),
      actual: met ? 'Completed' : 'Not completed',
      target: 'Completed',
      met,
    });
  }

  for (const alternatives of req.anyOf ?? []) {
    const satisfied = alternatives.filter((id) => isResearchCompleted(state, id));
    checks.push({
      label: 'One of: ' + alternatives.map((id) => RESEARCH_NODE_MAP[id]?.name ?? id).join(' / '),
      actual: satisfied.length > 0 ? satisfied.map((id) => RESEARCH_NODE_MAP[id]?.name ?? id).join(', ') : 'None',
      target: 'At least one completed',
      met: satisfied.length > 0,
    });
  }

  if (req.minActiveSectors !== undefined) {
    checks.push({
      label: 'Active industry sectors',
      actual: formatCount(economy.activeSectorCount),
      target: formatCount(req.minActiveSectors),
      met: economy.activeSectorCount >= req.minActiveSectors,
    });
  }

  for (const [businessId, required] of Object.entries(req.minBusinessOwned ?? {})) {
    const actual = state.businesses[businessId]?.owned ?? 0;
    checks.push({
      label: (economy.businesses[businessId]?.def.name ?? businessId) + ' units',
      actual: formatCount(actual),
      target: formatCount(required),
      met: actual >= required,
    });
  }

  for (const [sectorId, required] of Object.entries(req.minIndustryLevels ?? {})) {
    const actual = getSectorIndustryLevel(state, sectorId as SectorId);
    checks.push({
      label: (economy.sectors[sectorId as SectorId]?.def.name ?? sectorId) + ' industry level',
      actual: 'Lv ' + actual,
      target: 'Lv ' + required,
      met: actual >= required,
    });
  }

  if (req.minTotalAssets) {
    checks.push({
      label: 'Total assets',
      actual: formatBigNum(economy.totalAssets),
      target: formatBigNum(req.minTotalAssets),
      met: gte(economy.totalAssets, req.minTotalAssets),
    });
  }

  if (req.minLifetimeEarned) {
    checks.push({
      label: 'Lifetime earnings',
      actual: formatBigNum(state.lifetimeEarned),
      target: formatBigNum(req.minLifetimeEarned),
      met: gte(state.lifetimeEarned, req.minLifetimeEarned),
    });
  }

  if (req.minTotalClicks !== undefined) {
    checks.push({
      label: 'Manual Wealth Core clicks',
      actual: formatCount(state.totalClicks),
      target: formatCount(req.minTotalClicks),
      met: state.totalClicks >= req.minTotalClicks,
    });
  }

  if (req.minEmployeeCount !== undefined) {
    checks.push({
      label: 'Available workforce',
      actual: formatCount(economy.finance.employeeCount),
      target: formatCount(req.minEmployeeCount),
      met: economy.finance.employeeCount >= req.minEmployeeCount,
    });
  }

  if (req.minPrestigeCount !== undefined) {
    checks.push({
      label: 'Completed Ascensions',
      actual: formatCount(state.prestigeCount),
      target: formatCount(req.minPrestigeCount),
      met: state.prestigeCount >= req.minPrestigeCount,
    });
  }

  for (const [facilityId, required] of Object.entries(req.minFacilities ?? {})) {
    const actual = state.research.facilities[facilityId as ResearchFacilityId] ?? 0;
    checks.push({
      label: facilityId.replace(/([A-Z])/g, ' $1') + ' facility',
      actual: formatCount(actual),
      target: formatCount(required),
      met: actual >= required,
    });
  }

  checkServiceRequirements(economy, req.minServiceCoverage, checks);
  return checks;
}

export function getResearchNodeReadiness(
  state: GameState,
  nodeId: string,
  economy: EconomicSummary = computeEconomy(state)
): ResearchReadiness {
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node) {
    const invalid = { label: 'Research definition', actual: 'Missing', target: 'Available', met: false };
    return { ready: false, checks: [invalid], missing: [invalid], cashCost: ZERO, rpCost: ZERO };
  }

  const checks = checkResearchRequirements(state, node, economy);
  const completed = isResearchCompleted(state, nodeId);
  checks.push({
    label: 'Research status',
    actual: completed ? 'Completed' : 'Not completed',
    target: 'Not completed',
    met: !completed,
  });

  if (state.research.activeResearch) {
    checks.push({ label: 'Research laboratory slot', actual: 'Occupied', target: 'Available', met: false });
  }

  checks.push({
    label: 'Research cash funding',
    actual: gte(state.cash, getCatalogInvestmentPrice('RESEARCH_PROJECT', nodeId, node.cashCost)) ? 'Available' : 'Insufficient',
    target: 'Fully funded',
    met: gte(state.cash, getCatalogInvestmentPrice('RESEARCH_PROJECT', nodeId, node.cashCost)),
  });

  for (const [materialId, amount] of Object.entries(node.materials) as [ResearchMaterialId, number][]) {
    const available = state.research.materials[materialId] ?? ZERO;
    checks.push({
      label: RESEARCH_MATERIALS.find((m) => m.id === materialId)?.name ?? materialId,
      actual: formatBigNum(available),
      target: formatCount(amount),
      met: gte(available, fromNumber(amount)),
    });
  }

  const missing = checks.filter((check) => !check.met);
  return { ready: missing.length === 0, checks, missing, cashCost: getCatalogInvestmentPrice('RESEARCH_PROJECT', nodeId, node.cashCost), rpCost: node.rpCost };
}

export function getResearchFacilityReadiness(
  state: GameState,
  facilityId: ResearchFacilityId,
  economy: EconomicSummary = computeEconomy(state)
): ResearchReadiness {
  const facility = RESEARCH_FACILITIES.find((item) => item.id === facilityId);
  if (!facility) {
    const invalid = { label: 'Facility definition', actual: 'Missing', target: 'Available', met: false };
    return { ready: false, checks: [invalid], missing: [invalid], cashCost: ZERO, rpCost: ZERO };
  }

  const count = state.research.facilities[facilityId] ?? 0;
  const maxCount = facilityId === 'basicLab' ? 3 : facilityId === 'advancedLab' ? 2 : 1;
  const scalingCost = mulScalar(facility.cost, Math.pow(1.65, count));
  const checks: ResearchCheck[] = [{
    label: 'Facility capacity',
    actual: formatCount(count),
    target: '< ' + maxCount,
    met: count < maxCount,
  }];

  checks.push({
    label: 'Active industry sectors',
    actual: formatCount(economy.activeSectorCount),
    target: formatCount(facility.requirements.minActiveSectors),
    met: economy.activeSectorCount >= facility.requirements.minActiveSectors,
  });
  checks.push({
    label: 'Available workforce',
    actual: formatCount(economy.finance.employeeCount),
    target: formatCount(facility.requirements.minEmployeeCount),
    met: economy.finance.employeeCount >= facility.requirements.minEmployeeCount,
  });
  checks.push({
    label: 'Total assets',
    actual: formatBigNum(economy.totalAssets),
    target: formatBigNum(facility.requirements.minTotalAssets),
    met: gte(economy.totalAssets, facility.requirements.minTotalAssets),
  });

  for (const [facilityNeed, required] of Object.entries(facility.requirements.minFacilities ?? {})) {
    const actual = state.research.facilities[facilityNeed as ResearchFacilityId] ?? 0;
    checks.push({
      label: facilityNeed + ' facility',
      actual: formatCount(actual),
      target: formatCount(required),
      met: actual >= required,
    });
  }

  for (const [sectorId, required] of Object.entries(facility.requirements.minIndustryLevels ?? {})) {
    const actual = getSectorIndustryLevel(state, sectorId as SectorId);
    checks.push({
      label: sectorId + ' industry level',
      actual: 'Lv ' + actual,
      target: 'Lv ' + required,
      met: actual >= required,
    });
  }

  checkServiceRequirements(economy, facility.requirements.minServiceCoverage, checks);
  checks.push({
    label: 'Construction funding',
    actual: gte(state.cash, scalingCost) ? 'Available' : 'Insufficient',
    target: 'Fully funded',
    met: gte(state.cash, scalingCost),
  });

  for (const [materialId, amount] of Object.entries(facility.requirements.materials) as [ResearchMaterialId, number][]) {
    const available = state.research.materials[materialId] ?? ZERO;
    checks.push({
      label: RESEARCH_MATERIALS.find((m) => m.id === materialId)?.name ?? materialId,
      actual: formatBigNum(available),
      target: formatCount(amount),
      met: gte(available, fromNumber(amount)),
    });
  }

  const missing = checks.filter((check) => !check.met);
  return { ready: missing.length === 0, checks, missing, cashCost: getCatalogInvestmentPrice('RESEARCH_FACILITY', facilityId, scalingCost), rpCost: ZERO };
}

export function orderResearchMaterials(
  state: GameState,
  materialId: ResearchMaterialId,
  quantity: number
): { state: GameState; ok: boolean; message?: string } {
  const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
  const qty = Math.max(1, Math.min(1_000, Math.floor(Number(quantity) || 1)));
  if (!material) return { state, ok: false, message: 'Research material not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const supplied = getSectorOwnedCompanyCount(state, material.supplierSector) > 0;
  if (!supplied) {
    return { state, ok: false, message: 'Requires an active ' + material.supplierSector + ' supplier' };
  }
  const unitPrice = getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice);
  const totalCost = mulScalar(unitPrice, qty);
  if (!gte(state.cash, totalCost)) return { state, ok: false, message: 'Insufficient cash for material procurement' };
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('RESEARCH_MATERIAL', materialId, unitPrice, entity.functionalCurrency)) return { state, ok: false, message: 'Research material quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  const journal = postSimpleJournal(state.corporateRegistry, {
    transactionId: 'research-material-procurement:' + materialId + ':' + state.corporateRegistry.nextJournalSequence,
    entityId: entity.id,
    description: 'Research material inventory procurement — ' + material.name,
    postedAt: state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000,
    sourceType: 'procurement',
    debitAccount: 'ASSET.RESEARCH_MATERIALS',
    creditAccount: 'ASSET.CASH',
    amount: totalCost,
    currency: entity.functionalCurrency,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  return {
    state: {
      ...state,
      corporateRegistry: journal.registry,
      cash: subFloorZero(state.cash, totalCost),
      management: { ...state.management, totalInvestedCapital: add(state.management.totalInvestedCapital, totalCost) },
      research: {
        ...state.research,
        materials: {
          ...state.research.materials,
          [materialId]: add(state.research.materials[materialId] ?? ZERO, fromNumber(qty)),
        },
      },
    },
    ok: true,
    message: 'Procured ' + qty.toLocaleString('en-US') + ' ' + material.name,
  };
}

function consumeMaterials(
  materials: ResearchState['materials'],
  requirements: Partial<Record<ResearchMaterialId, number>>
): ResearchState['materials'] {
  const next = { ...materials };
  for (const [id, amount] of Object.entries(requirements) as [ResearchMaterialId, number][]) {
    next[id] = subFloorZero(next[id] ?? ZERO, fromNumber(amount));
  }
  return next;
}

export function buildResearchFacility(
  state: GameState,
  facilityId: ResearchFacilityId
): { state: GameState; ok: boolean; message?: string } {
  const facility = RESEARCH_FACILITIES.find((item) => item.id === facilityId);
  if (!facility) return { state, ok: false, message: 'Research facility not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const readiness = getResearchFacilityReadiness(state, facilityId);
  if (!readiness.ready) {
    const firstMissing = readiness.missing[0];
    return { state, ok: false, message: firstMissing ? 'Requires ' + firstMissing.label + ': ' + firstMissing.target : 'Research facility prerequisites not met' };
  }
  const count = state.research.facilities[facilityId] ?? 0;
  const materials = consumeMaterials(state.research.materials, facility.requirements.materials);
  const facilityCashCost = getCatalogInvestmentPrice('RESEARCH_FACILITY', facilityId, readiness.cashCost);
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('RESEARCH_FACILITY', facilityId, facilityCashCost, entity.functionalCurrency)) return { state, ok: false, message: 'Research facility quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  for (const [materialId, quantity] of Object.entries(facility.requirements.materials)) {
    const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
    if (material && !isCatalogInvestmentCurrencyCompatible('RESEARCH_MATERIAL', materialId, mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity), entity.functionalCurrency)) return { state, ok: false, message: 'Research material quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  }
  const materialItems = Object.entries(facility.requirements.materials)
    .map(([materialId, quantity]) => {
      const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
      return material ? {
        id: 'research-facility-material:' + facilityId + ':' + materialId,
        category: 'MATERIAL' as const,
        description: material.name + ' installed into ' + facility.name,
        amount: mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity),
      } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null && gt(item.amount, ZERO));
  const costItems = [
    ...(gt(facilityCashCost, ZERO) ? [{
      id: 'research-facility-construction:' + facilityId,
      category: 'CONSTRUCTION' as const,
      description: facility.name + ' construction and commissioning',
      amount: facilityCashCost,
    }] : []),
    ...materialItems,
  ];
  const fundingSources = [
    ...(gt(facilityCashCost, ZERO) ? [{ accountCode: 'ASSET.CASH', amount: facilityCashCost }] : []),
    ...materialItems.map((item) => ({ accountCode: 'ASSET.RESEARCH_MATERIALS', amount: item.amount })),
  ];
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = 'research-facility-build:' + facilityId + ':' + count + ':' + state.corporateRegistry.nextJournalSequence;
  const journal = postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Research facility construction — ' + facility.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: facilityCashCost,
    investmentType: 'RESEARCH_FACILITY',
    costCategory: 'CONSTRUCTION',
    assetClass: 'RESEARCH_FACILITY',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.RESEARCH_FACILITIES',
    costItems,
    fundingSources,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: subFloorZero(state.cash, facilityCashCost),
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, facilityCashCost),
    },
    research: {
      ...state.research,
      facilities: { ...state.research.facilities, [facilityId]: count + 1 },
      materials,
    },
  };
  return { state: next, ok: true, message: facility.name + ' commissioned' };
}

export function startResearch(
  state: GameState,
  nodeId: string
): { state: GameState; ok: boolean; message?: string } {
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node) return { state, ok: false, message: 'Research node not found' };
  const compliance = checkParentEntityCompliance(state);
  if (!compliance.ok) return { state, ok: false, message: compliance.message };
  const readiness = getResearchNodeReadiness(state, nodeId);
  if (!readiness.ready) {
    const firstMissing = readiness.missing[0];
    return { state, ok: false, message: firstMissing ? 'Requires ' + firstMissing.label + ': ' + firstMissing.target : 'Research prerequisites not met' };
  }
  const projectCashCost = getCatalogInvestmentPrice('RESEARCH_PROJECT', nodeId, node.cashCost);
  const entity = state.corporateRegistry.entities.find((item) => item.id === 'player-parent-entity')
    ?? state.corporateRegistry.entities[0];
  if (!entity) return { state, ok: false, message: 'Parent legal entity not found.' };
  if (!isCatalogInvestmentCurrencyCompatible('RESEARCH_PROJECT', nodeId, projectCashCost, entity.functionalCurrency)) return { state, ok: false, message: 'Research project quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  for (const [materialId, quantity] of Object.entries(node.materials)) {
    const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
    if (material && !isCatalogInvestmentCurrencyCompatible('RESEARCH_MATERIAL', materialId, mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity), entity.functionalCurrency)) return { state, ok: false, message: 'Research material quote currency does not match the legal entity functional currency; FX conversion is not configured.' };
  }
  const materialItems = Object.entries(node.materials)
    .map(([materialId, quantity]) => {
      const material = RESEARCH_MATERIALS.find((item) => item.id === materialId);
      return material ? {
        id: 'research-project-material:' + nodeId + ':' + materialId,
        category: 'MATERIAL' as const,
        description: material.name + ' consumed by research ' + node.name,
        amount: mulScalar(getCatalogInvestmentPrice('RESEARCH_MATERIAL', materialId, material.unitPrice), quantity),
      } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null && gt(item.amount, ZERO));
  const costItems = [
    ...(gt(projectCashCost, ZERO) ? [{
      id: 'research-project-cost:' + nodeId,
      category: 'ENGINEERING' as const,
      description: node.name + ' research and development cost',
      amount: projectCashCost,
    }] : []),
    ...materialItems,
  ];
  const fundingSources = [
    ...(gt(projectCashCost, ZERO) ? [{ accountCode: 'ASSET.CASH', amount: projectCashCost }] : []),
    ...materialItems.map((item) => ({ accountCode: 'ASSET.RESEARCH_MATERIALS', amount: item.amount })),
  ];
  const postedAt = state.worldTime.epochTimestamp + state.worldTime.elapsedSeconds * 1000;
  const transactionId = 'research-project-start:' + nodeId + ':' + state.corporateRegistry.nextJournalSequence;
  const journal = postCapitalInvestmentJournal(state.corporateRegistry, {
    transactionId,
    entityId: entity.id,
    description: 'Capitalised research project — ' + node.name,
    postedAt,
    currency: entity.functionalCurrency,
    amount: projectCashCost,
    investmentType: 'INTANGIBLE_ASSET',
    costCategory: 'ENGINEERING',
    assetClass: 'RESEARCH_AND_DEVELOPMENT',
    acquiredAtPeriod: new Date(postedAt).toISOString().slice(0, 10),
    assetAccountCode: 'ASSET.INTANGIBLES',
    costItems,
    fundingSources,
  });
  if (!journal.ok) return { state, ok: false, message: journal.message };
  const next: GameState = {
    ...state,
    corporateRegistry: journal.registry,
    cash: subFloorZero(state.cash, projectCashCost),
    management: {
      ...state.management,
      totalInvestedCapital: add(state.management.totalInvestedCapital, projectCashCost),
    },
    research: {
      ...state.research,
      materials: consumeMaterials(state.research.materials, node.materials),
      activeResearch: { nodeId, progress: ZERO },
    },
  };
  return { state: next, ok: true, message: 'Research started: ' + node.name };
}

export function advanceResearch(state: GameState, economy: EconomicSummary, dtSeconds: number): ResearchState {
  const dt = Math.max(0, Number.isFinite(dtSeconds) ? dtSeconds : 0);
  if (dt <= 0) return state.research;

  const pointsPerSec = getResearchPointsPerSecond(state, economy);
  if (!gt(pointsPerSec, ZERO)) return state.research;

  const generated = mulScalar(pointsPerSec, dt);
  let points = add(state.research.points, generated);
  const lifetimePoints = add(state.research.lifetimePoints, generated);
  let activeResearch = state.research.activeResearch;
  let completedResearch = state.research.completedResearch;

  if (activeResearch) {
    const node = RESEARCH_NODE_MAP[activeResearch.nodeId];
    if (!node) {
      activeResearch = null;
    } else {
      const remaining = subFloorZero(node.rpCost, activeResearch.progress);
      const consumed = min(points, remaining);
      points = subFloorZero(points, consumed);
      const progress = add(activeResearch.progress, consumed);
      if (gte(progress, node.rpCost)) {
        completedResearch = completedResearch.includes(node.id) ? completedResearch : [...completedResearch, node.id];
        activeResearch = null;
      } else {
        activeResearch = { ...activeResearch, progress };
      }
    }
  }

  return { ...state.research, points, lifetimePoints, activeResearch, completedResearch };
}

export function resetResearchForAscension(research: ResearchState): ResearchState {
  return {
    ...createInitialResearchState(),
    completedResearch: [...research.completedResearch],
  };
}

export function getResearchNodeProgress(state: GameState, nodeId: string): number {
  const node = RESEARCH_NODE_MAP[nodeId];
  if (!node || state.research.activeResearch?.nodeId !== nodeId) return 0;
  if (!gt(node.rpCost, ZERO)) return 1;
  return Math.max(0, Math.min(1, toNumberClamped(div(state.research.activeResearch.progress, node.rpCost))));
}
