import { div, gt, mulScalar, ZERO } from '../bigNum';
import { toNumberClamped } from '../bigNum';
import { BUSINESS_MAP } from '../data/industries';
import { ESSENTIAL_SERVICE_MAP } from '../data/essentialServices';
import { RESEARCH_FACILITIES } from '../data/research';
import { computeEssentialServicesMetrics } from '../essentialServices';
import type { BankingState } from '../finance/banking';
import type { AtmTerminal } from '../finance/digitalBanking';
import type { InterbankRailId, InterbankState } from '../finance/interbank';
import type { WalletPaymentsState } from '../finance/walletPayments';
import { getResearchOperatingCostPerSec, getResearchPointsPerSecond } from '../research';
import type {
  EconomicSummary,
  EssentialServiceId,
  EssentialServicesMetrics,
  GameState,
  ResearchFacilityId,
} from '../types';
import { checkParentEntityCompliance } from './compliance';
import { extractWorldInfrastructureContext, isWorldContextStale } from './worldContext';
import type {
  CausalResourceKind,
  FacilityLifecycleEvaluation,
  FacilityLifecycleStage,
  GenericFacilityInstanceDescriptor,
  WorldInfrastructureContext,
} from './types';

export { extractWorldInfrastructureContext, isWorldContextStale };

/**
 * Canonical 8-stage facility lifecycle transition rules (§4.1):
 * OWNED -> BUILT -> INSTALLED -> CONNECTED -> OPERATIONAL -> AVAILABLE
 * with reversible TEMPORARILY_UNAVAILABLE and terminal DECOMMISSIONED.
 */
export const CANONICAL_LIFECYCLE_TRANSITIONS: Record<FacilityLifecycleStage, readonly FacilityLifecycleStage[]> = {
  OWNED: ['OWNED', 'BUILT', 'DECOMMISSIONED'],
  BUILT: ['BUILT', 'INSTALLED', 'DECOMMISSIONED'],
  INSTALLED: ['INSTALLED', 'CONNECTED', 'TEMPORARILY_UNAVAILABLE', 'DECOMMISSIONED'],
  CONNECTED: ['CONNECTED', 'OPERATIONAL', 'TEMPORARILY_UNAVAILABLE', 'INSTALLED', 'DECOMMISSIONED'],
  OPERATIONAL: ['OPERATIONAL', 'AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'CONNECTED', 'DECOMMISSIONED'],
  AVAILABLE: ['AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'OPERATIONAL', 'DECOMMISSIONED'],
  TEMPORARILY_UNAVAILABLE: ['TEMPORARILY_UNAVAILABLE', 'CONNECTED', 'OPERATIONAL', 'AVAILABLE', 'INSTALLED', 'DECOMMISSIONED'],
  DECOMMISSIONED: ['DECOMMISSIONED'],
};

export function validateLifecycleTransition(
  fromStage: FacilityLifecycleStage,
  toStage: FacilityLifecycleStage,
  customTransitions?: Partial<Record<FacilityLifecycleStage, FacilityLifecycleStage[]>>
): { valid: boolean; reason?: string } {
  if (fromStage === 'DECOMMISSIONED' && toStage !== 'DECOMMISSIONED') {
    return {
      valid: false,
      reason: 'A DECOMMISSIONED facility cannot transition back to active service.',
    };
  }
  const allowed = customTransitions?.[fromStage] ?? CANONICAL_LIFECYCLE_TRANSITIONS[fromStage];
  if (!allowed.includes(toStage)) {
    return {
      valid: false,
      reason: `Invalid facility lifecycle transition: ${fromStage} -> ${toStage}.`,
    };
  }
  return { valid: true };
}

function resolveRequirementSatisfied(
  req: GenericFacilityInstanceDescriptor['requirements'][number],
  context: WorldInfrastructureContext
): { met: boolean; factor: number; actual: string; required: string } {
  if (typeof req.satisfied === 'boolean') {
    return {
      met: req.satisfied,
      factor: req.satisfied ? 1 : 0,
      actual: req.actual ?? (req.satisfied ? 'Available' : 'Missing'),
      required: req.required ?? req.label,
    };
  }

  const capKey = req.capabilityKey ?? req.kind;
  const minCov = req.minCoveragePct ?? 1;

  if (!context.essentialServicesEnabled && (
    capKey === 'ENERGY' ||
    capKey === 'WATER' ||
    capKey === 'CONNECTIVITY' ||
    capKey === 'INTERNET' ||
    capKey === 'TRANSPORTATION' ||
    capKey === 'LOGISTICS' ||
    capKey === 'FINANCIAL_SERVICES' ||
    capKey === 'BANKING_SERVICES' ||
    capKey === 'INFRASTRUCTURE'
  )) {
    return { met: true, factor: 1, actual: 'Baseline 100%', required: `${minCov}%` };
  }

  const coverage = context.customResourceCoveragePct?.[capKey];
  if (typeof coverage === 'number') {
    const met = coverage >= minCov;
    return {
      met,
      factor: met ? Math.max(0, Math.min(1, coverage / 100)) : 0,
      actual: `${Math.round(coverage)}%`,
      required: `${minCov}%`,
    };
  }

  const capFlag = context.capabilities?.[capKey];
  if (typeof capFlag === 'boolean') {
    return {
      met: capFlag,
      factor: capFlag ? 1 : 0,
      actual: capFlag ? 'Online' : 'Offline',
      required: 'Online',
    };
  }

  return {
    met: true,
    factor: 1,
    actual: req.actual ?? 'Satisfied',
    required: req.required ?? req.label,
  };
}

/**
 * Generic Facility Lifecycle Engine (§4.1 & §4.2):
 * Evaluates any future registered facility type declaratively from its
 * ownership/build flags and generic resource requirements without touching core code.
 */
export function evaluateGenericFacilityLifecycle(
  descriptor: GenericFacilityInstanceDescriptor,
  context: WorldInfrastructureContext
): FacilityLifecycleEvaluation {
  if (descriptor.decommissioned) {
    return {
      facilityId: descriptor.facilityId,
      facilityType: descriptor.facilityType,
      domain: descriptor.domain,
      label: descriptor.label,
      stage: 'DECOMMISSIONED',
      owned: descriptor.owned,
      built: descriptor.built,
      installed: descriptor.installed,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: [`${descriptor.label} has been decommissioned.`],
      missingResources: ['EQUIPMENT'],
      remediation: 'Commission or acquire a replacement facility.',
    };
  }

  if (!descriptor.owned) {
    return {
      facilityId: descriptor.facilityId,
      facilityType: descriptor.facilityType,
      domain: descriptor.domain,
      label: descriptor.label,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: false,
      capacityMultiplier: 0,
      blockers: [`${descriptor.label} is not owned yet.`],
      missingResources: ['CAPITAL'],
      remediation: 'Acquire or fund ownership of this facility first.',
    };
  }

  if (!descriptor.built) {
    return {
      facilityId: descriptor.facilityId,
      facilityType: descriptor.facilityType,
      domain: descriptor.domain,
      label: descriptor.label,
      stage: 'OWNED',
      owned: true,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: false,
      capacityMultiplier: 0,
      blockers: [`${descriptor.label} is owned but construction is incomplete.`],
      missingResources: ['BUILDING', 'MATERIALS'],
      remediation: 'Complete facility construction before installation.',
    };
  }

  if (!descriptor.installed) {
    return {
      facilityId: descriptor.facilityId,
      facilityType: descriptor.facilityType,
      domain: descriptor.domain,
      label: descriptor.label,
      stage: 'BUILT',
      owned: true,
      built: true,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: false,
      capacityMultiplier: 0,
      blockers: [`${descriptor.label} structure is built but equipment is not installed.`],
      missingResources: ['EQUIPMENT'],
      remediation: 'Install operational equipment and register the facility.',
    };
  }

  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];
  const remediations: string[] = [];
  let connected = descriptor.registered !== false;
  let operational = descriptor.registered !== false;
  let minFactor = Math.max(0, Math.min(1, descriptor.conditionFactor ?? 1));

  if (descriptor.registered === false) {
    blockers.push(`${descriptor.label} is not registered or licensed with its governing authority.`);
    missingResources.push('PERMITS');
    remediations.push('Register facility and secure operating permits.');
  }
  if (minFactor <= 0) {
    operational = false;
    blockers.push(`${descriptor.label} maintenance condition reached 0%.`);
    missingResources.push('MAINTENANCE');
    remediations.push('Perform maintenance/rehabilitation before resuming service.');
  }

  for (const req of descriptor.requirements) {
    const resolved = resolveRequirementSatisfied(req, context);
    if (!resolved.met) {
      if (req.criticalForConnection) connected = false;
      operational = false;
      blockers.push(`${req.label} unavailable (${resolved.actual}; requires ${resolved.required}).`);
      missingResources.push(req.kind);
      remediations.push(req.remediation);
    } else {
      minFactor = Math.min(minFactor, resolved.factor);
    }
  }

  const available = connected && operational && blockers.length === 0 && minFactor > 0;
  let stage: FacilityLifecycleStage;
  if (!connected) {
    stage = 'INSTALLED';
  } else if (!available) {
    stage = 'TEMPORARILY_UNAVAILABLE';
  } else {
    stage = 'AVAILABLE';
  }

  return {
    facilityId: descriptor.facilityId,
    facilityType: descriptor.facilityType,
    domain: descriptor.domain,
    label: descriptor.label,
    stage,
    owned: true,
    built: true,
    installed: true,
    connected,
    operational,
    available,
    decommissioned: false,
    capacityMultiplier: available ? minFactor : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
    ...(remediations.length > 0 ? { remediation: remediations[0] } : {}),
  };
}

function atmCashCents(inventory: Record<string, number>): number {
  return Object.entries(inventory).reduce((sum, [denom, count]) => {
    const d = Number(denom);
    const c = Math.max(0, Math.floor(count ?? 0));
    return Number.isFinite(d) ? sum + d * c : sum;
  }, 0);
}

export function evaluateAtmTerminalLifecycle(
  terminal: AtmTerminal,
  banking?: BankingState,
  infra?: WorldInfrastructureContext
): FacilityLifecycleEvaluation {
  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  if (terminal.decommissioned || terminal.lifecycleStage === 'DECOMMISSIONED') {
    return {
      facilityId: terminal.id,
      domain: 'digital_banking',
      label: terminal.displayName,
      stage: 'DECOMMISSIONED',
      owned: true,
      built: true,
      installed: true,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: ['ATM terminal has been permanently decommissioned.'],
      missingResources: ['EQUIPMENT'],
      remediation: 'Select another active ATM terminal on the BV network.',
    };
  }

  if (terminal.status === 'OUT_OF_SERVICE') {
    blockers.push('Terminal status is OUT_OF_SERVICE.');
  }

  let connected = true;
  if (infra?.essentialServicesEnabled) {
    if (!infra.electricityAvailable) {
      connected = false;
      blockers.push('Electricity grid is offline.');
      missingResources.push('ENERGY');
    }
    if (!infra.communicationsAvailable) {
      connected = false;
      blockers.push('Telecommunications network is offline.');
      missingResources.push('CONNECTIVITY');
    }
    if (!infra.financialServicesAvailable) {
      connected = false;
      blockers.push('Financial services infrastructure is offline.');
      missingResources.push('BANKING_SERVICES');
    }
    if (
      terminal.acquirerInstitutionId &&
      infra.suspendedInstitutionIds.includes(terminal.acquirerInstitutionId)
    ) {
      connected = false;
      blockers.push(`Acquirer institution (${terminal.acquirerInstitutionId}) is suspended.`);
      missingResources.push('BANKING_SERVICES');
    }
  }

  if (banking && banking.accounts.length === 0) {
    blockers.push('Player has no open bank account linked to a debit card.');
    missingResources.push('BANKING_SERVICES');
  }

  const cashCents = atmCashCents(terminal.cashInventory);
  if (terminal.withdrawalEnabled && cashCents <= 0) {
    blockers.push('ATM cash cassette inventory is depleted for withdrawals.');
    missingResources.push('MONEY');
  }

  const operational =
    terminal.status === 'OPERATIONAL' &&
    connected &&
    (!infra?.essentialServicesEnabled ||
      (infra.electricityAvailable && infra.communicationsAvailable && infra.financialServicesAvailable));

  const available = operational && (cashCents > 0 || terminal.depositEnabled);
  let stage: FacilityLifecycleStage;
  if (!connected) {
    stage = 'TEMPORARILY_UNAVAILABLE';
  } else if (!operational || blockers.length > 0) {
    stage = 'TEMPORARILY_UNAVAILABLE';
  } else if (available) {
    stage = 'AVAILABLE';
  } else {
    stage = 'OPERATIONAL';
  }

  return {
    facilityId: terminal.id,
    domain: 'digital_banking',
    label: terminal.displayName,
    stage,
    owned: true,
    built: true,
    installed: true,
    connected,
    operational,
    available,
    decommissioned: false,
    capacityMultiplier: available ? 1 : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
    ...(blockers.length > 0
      ? { remediation: 'Restore terminal power/connectivity, active bank account, or restock cash inventory.' }
      : {}),
  };
}

export function evaluateEssentialFacilityLifecycle(
  state: GameState,
  serviceId: EssentialServiceId,
  metricsOverride?: EssentialServicesMetrics
): FacilityLifecycleEvaluation {
  const def = ESSENTIAL_SERVICE_MAP[serviceId];
  const essential = state.essentialServices;
  const raw = essential?.facilities?.[serviceId];
  const baselineCount = Math.max(0, Math.floor(essential?.baselineFacilities?.[serviceId] ?? 0));
  const playerCount = Math.max(0, Math.floor(raw?.facilities ?? 0));
  const totalCount = playerCount + baselineCount;

  if (!def || !essential) {
    return {
      facilityId: serviceId,
      domain: 'essential_services',
      label: def?.name ?? serviceId,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: ['Essential service definition or state is missing.'],
      missingResources: ['INFRASTRUCTURE'],
    };
  }

  if (totalCount === 0) {
    return {
      facilityId: serviceId,
      domain: 'essential_services',
      label: def.name,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: ['No facilities constructed or active for this utility service.'],
      missingResources: ['BUILDING', 'INFRASTRUCTURE'],
      remediation: `Construct a ${def.name} facility.`,
    };
  }

  if (!essential.enabled) {
    return {
      facilityId: serviceId,
      domain: 'essential_services',
      label: def.name,
      stage: 'INSTALLED',
      owned: playerCount > 0 || baselineCount > 0,
      built: true,
      installed: true,
      connected: false,
      operational: false,
      available: false,
      decommissioned: false,
      capacityMultiplier: 0,
      blockers: ['World infrastructure grid is not activated yet; facilities are staged/installed.'],
      missingResources: ['INFRASTRUCTURE'],
      remediation: 'Activate Essential Services to connect grid demand and baseline utilities.',
    };
  }

  const metrics = metricsOverride ?? computeEssentialServicesMetrics(state);
  const serviceMetric = metrics.services[serviceId];
  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  const connected = serviceMetric.dependencyCoveragePct > 0 || def.dependencies.length === 0;
  if (!connected) {
    blockers.push(
      `Upstream utility dependency (${def.dependencies.map((d) => d.serviceId).join(', ')}) has 0% coverage.`
    );
    missingResources.push('INFRASTRUCTURE', 'ENERGY');
  }
  if (serviceMetric.fundingPct <= 0) {
    blockers.push(
      def.publiclyFunded
        ? 'Public treasury budget is exhausted; facility cannot operate.'
        : 'Operating funding unavailable for this private utility.'
    );
    missingResources.push('MONEY');
  }
  if (serviceMetric.conditionPct <= 0) {
    blockers.push('Facility physical condition degraded to 0%; rehabilitation required.');
    missingResources.push('EQUIPMENT');
  }

  const operational = connected && serviceMetric.fundingPct > 0 && serviceMetric.conditionPct > 0;
  const available = Boolean(serviceMetric.available) && serviceMetric.productionPerDay > 0;

  let stage: FacilityLifecycleStage;
  if (!connected) {
    stage = 'INSTALLED';
  } else if (!operational || !available) {
    stage = 'TEMPORARILY_UNAVAILABLE';
  } else {
    stage = 'AVAILABLE';
  }

  return {
    facilityId: serviceId,
    domain: 'essential_services',
    label: def.name,
    stage,
    owned: true,
    built: true,
    installed: true,
    connected,
    operational,
    available,
    decommissioned: false,
    capacityMultiplier: serviceMetric.capacityPerDay > 0
      ? Math.max(0, Math.min(1, serviceMetric.productionPerDay / serviceMetric.capacityPerDay))
      : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
    ...(blockers.length > 0
      ? { remediation: 'Restore upstream utilities, fund operating budget, or rehabilitate degraded facilities.' }
      : {}),
  };
}

export function evaluateResearchFacilityLifecycle(
  state: GameState,
  facilityId: ResearchFacilityId,
  economy?: EconomicSummary
): FacilityLifecycleEvaluation {
  const def = RESEARCH_FACILITIES.find((item) => item.id === facilityId);
  const count = Math.max(0, Math.floor(state.research?.facilities?.[facilityId] ?? 0));

  if (!def || count === 0) {
    return {
      facilityId,
      domain: 'research',
      label: def?.name ?? facilityId,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: [`No ${def?.name ?? facilityId} facility built.`],
      missingResources: ['BUILDING', 'EQUIPMENT'],
      remediation: `Construct a ${def?.name ?? facilityId} once sector and material prerequisites are met.`,
    };
  }

  if (!state.essentialServices?.enabled) {
    return {
      facilityId,
      domain: 'research',
      label: def.name,
      stage: 'INSTALLED',
      owned: true,
      built: true,
      installed: true,
      connected: false,
      operational: false,
      available: false,
      decommissioned: false,
      capacityMultiplier: 0,
      blockers: ['Laboratory is built and installed, but world grid utilities are inactive.'],
      missingResources: ['ENERGY', 'CONNECTIVITY'],
      remediation: 'Activate Essential Services so power, clean water, and communications reach the lab.',
    };
  }

  const metrics = economy?.essentialServices ?? computeEssentialServicesMetrics(state);
  const electricity = metrics.services.electricity?.coveragePct ?? 0;
  const comms = metrics.services.communications?.coveragePct ?? 0;
  const water = metrics.services.clean_water?.coveragePct ?? 0;

  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  if (electricity <= 0) {
    blockers.push('Electricity coverage is 0%; lab instruments cannot power on.');
    missingResources.push('ENERGY');
  }
  if (comms <= 0) {
    blockers.push('Communications coverage is 0%; telemetry & research uplink is offline.');
    missingResources.push('CONNECTIVITY');
  }
  if (water <= 0) {
    blockers.push('Clean water coverage is 0%; cooling and lab sanitation are unavailable.');
    missingResources.push('INFRASTRUCTURE');
  }

  const operatingCost = getResearchOperatingCostPerSec(state);
  const runway = mulScalar(operatingCost, 7 * 86_400);
  const fundingFactor = gt(runway, ZERO)
    ? Math.max(0, Math.min(1, toNumberClamped(div(state.cash, runway))))
    : 1;
  if (fundingFactor <= 0) {
    blockers.push('Insufficient corporate cash to cover 7-day laboratory operating runway.');
    missingResources.push('MONEY');
  }

  const rpRate = economy ? getResearchPointsPerSecond(state, economy) : undefined;
  const utilityFactor = Math.min(1, electricity / 100, comms / 100, water / 100);
  const connected = electricity > 0 && comms > 0 && water > 0;
  const operational = connected && fundingFactor > 0 && (rpRate === undefined || gt(rpRate, ZERO));

  return {
    facilityId,
    domain: 'research',
    label: def.name,
    stage: operational ? 'AVAILABLE' : 'TEMPORARILY_UNAVAILABLE',
    owned: true,
    built: true,
    installed: true,
    connected,
    operational,
    available: operational,
    decommissioned: false,
    capacityMultiplier: operational ? utilityFactor * fundingFactor : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
    ...(blockers.length > 0
      ? { remediation: 'Ensure electricity, clean water, communications coverage and corporate operating cash.' }
      : {}),
  };
}

export function evaluateBusinessFacilityLifecycle(
  state: GameState,
  businessId: string,
  economy?: EconomicSummary
): FacilityLifecycleEvaluation {
  const def = BUSINESS_MAP[businessId];
  const bs = state.businesses?.[businessId];
  const ownedCount = Math.max(0, Math.floor(bs?.owned ?? 0));

  if (!def || ownedCount === 0) {
    return {
      facilityId: businessId,
      domain: 'business',
      label: def?.name ?? businessId,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: [`No units owned for ${def?.name ?? businessId}.`],
      missingResources: ['BUILDING', 'MONEY'],
    };
  }

  const compliance = checkParentEntityCompliance(state);
  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  if (!compliance.ok) {
    blockers.push(compliance.message);
    missingResources.push('PERMITS');
  }

  const bm = economy?.businesses?.[businessId];
  const staffingFactor = bm ? Math.max(0, Math.min(1, bm.workforceCoveragePct / 100)) : 1;
  const continuityFactor = economy?.essentialServices
    ? (economy.essentialServices.businessContinuity[def.sectorId] ?? 1)
    : (state.essentialServices?.enabled
      ? (computeEssentialServicesMetrics(state).businessContinuity[def.sectorId] ?? 1)
      : 1);

  if (bm && gt(bm.workforceRequired, ZERO) && staffingFactor <= 0) {
    blockers.push('Workforce staffing coverage dropped to 0%; operations halted.');
    missingResources.push('WORKFORCE');
  }
  if (state.essentialServices?.enabled && continuityFactor <= 0) {
    blockers.push('Essential sector infrastructure continuity is 0%; facility offline.');
    missingResources.push('INFRASTRUCTURE', 'ENERGY');
  }

  const connected = !state.essentialServices?.enabled || continuityFactor > 0;
  const operational = compliance.ok && (!bm || !gt(bm.workforceRequired, ZERO) || staffingFactor > 0) && continuityFactor > 0;

  return {
    facilityId: businessId,
    domain: 'business',
    label: def.name,
    stage: operational ? 'AVAILABLE' : 'TEMPORARILY_UNAVAILABLE',
    owned: true,
    built: true,
    installed: true,
    connected,
    operational,
    available: operational,
    decommissioned: false,
    capacityMultiplier: operational ? Math.max(0, Math.min(1, staffingFactor * continuityFactor)) : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
    ...(blockers.length > 0
      ? { remediation: 'Ensure active legal entity standing, qualified workforce, and utility continuity.' }
      : {}),
  };
}

export function evaluateInterbankRailLifecycle(
  railId: InterbankRailId,
  interbank: InterbankState,
  banking: BankingState,
  infra?: WorldInfrastructureContext
): FacilityLifecycleEvaluation {
  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  if (infra?.essentialServicesEnabled) {
    if (!infra.communicationsAvailable) {
      blockers.push('Telecommunications network is offline.');
      missingResources.push('CONNECTIVITY');
    }
    if (!infra.financialServicesAvailable) {
      blockers.push('Financial services backbone is offline.');
      missingResources.push('BANKING_SERVICES');
    }
  }

  const activeBanks = banking.accounts.filter((account) => account.status === 'ACTIVE');
  const activeDistinctInstitutions = new Set(activeBanks.map((account) => account.institutionId));
  if (activeDistinctInstitutions.size < 2) {
    blockers.push('Interbank transfers require active accounts at two distinct banking institutions.');
    missingResources.push('BANKING_SERVICES');
  }

  const activeParticipants = interbank.participants.filter((p) => p.status === 'ACTIVE').length;
  if (activeParticipants < 2) {
    blockers.push('Fewer than two interbank network participants are active.');
    missingResources.push('BANKING_SERVICES');
  }

  const connected =
    !infra?.essentialServicesEnabled ||
    (infra.communicationsAvailable && infra.financialServicesAvailable);
  const available = blockers.length === 0;

  return {
    facilityId: railId,
    domain: 'interbank',
    label: railId === 'BI_FAST_SIM' ? 'BV Instant Rail' : 'BV Batch Clearing',
    stage: available ? 'AVAILABLE' : 'TEMPORARILY_UNAVAILABLE',
    owned: true,
    built: true,
    installed: true,
    connected,
    operational: available,
    available,
    decommissioned: false,
    capacityMultiplier: available ? 1 : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
  };
}

export function evaluateWalletProviderLifecycle(
  providerId: string,
  walletPayments: WalletPaymentsState,
  infra?: WorldInfrastructureContext
): FacilityLifecycleEvaluation {
  const provider = walletPayments.providers.find((item) => item.id === providerId);
  const blockers: string[] = [];
  const missingResources: CausalResourceKind[] = [];

  if (!provider) {
    return {
      facilityId: providerId,
      domain: 'wallet_payments',
      label: providerId,
      stage: 'DECOMMISSIONED',
      owned: false,
      built: false,
      installed: false,
      connected: false,
      operational: false,
      available: false,
      decommissioned: true,
      capacityMultiplier: 0,
      blockers: ['Wallet provider does not exist.'],
      missingResources: ['BANKING_SERVICES'],
    };
  }

  if (provider.status !== 'ACTIVE') {
    blockers.push(`Wallet provider ${provider.displayName} is ${provider.status}.`);
    missingResources.push('BANKING_SERVICES');
  }
  if (infra?.essentialServicesEnabled) {
    if (!infra.communicationsAvailable) {
      blockers.push('Telecommunications connectivity is offline.');
      missingResources.push('CONNECTIVITY');
    }
    if (!infra.financialServicesAvailable) {
      blockers.push('Financial services backbone is offline.');
      missingResources.push('BANKING_SERVICES');
    }
  }

  const available = blockers.length === 0;
  return {
    facilityId: provider.id,
    domain: 'wallet_payments',
    label: provider.displayName,
    stage: available ? 'AVAILABLE' : 'TEMPORARILY_UNAVAILABLE',
    owned: true,
    built: true,
    installed: true,
    connected: !infra?.essentialServicesEnabled || infra.communicationsAvailable,
    operational: available,
    available,
    decommissioned: false,
    capacityMultiplier: available ? 1 : 0,
    blockers,
    missingResources: [...new Set(missingResources)],
  };
}
