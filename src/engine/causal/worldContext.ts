import { toNumberClamped } from '../bigNum';
import { ESSENTIAL_SERVICES } from '../data/essentialServices';
import { computeEssentialServicesMetrics } from '../essentialServices';
import { getWorldTimeSnapshot } from '../worldTime';
import type { EssentialServiceId, EssentialServicesMetrics, GameState } from '../types';
import { checkParentEntityCompliance } from './compliance';
import type { WorldInfrastructureContext } from './types';

function stableHashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Extracts a deterministic, versioned, hash-verified WorldInfrastructureContext
 * directly from authoritative GameState (never from client UI randomness).
 */
export function extractWorldInfrastructureContext(
  state: GameState,
  metricsOverride?: EssentialServicesMetrics
): WorldInfrastructureContext {
  const essential = state.essentialServices;
  const compliance = checkParentEntityCompliance(state);
  const timeSnap = getWorldTimeSnapshot(state.worldTime);
  const simulationTimestamp = timeSnap.calendarTimestamp;
  const contextVersion = Math.max(1, state.causalEngine?.contextVersion ?? 1);
  const suspendedInstitutionIds = (state.interbank?.participants ?? [])
    .filter((participant) => participant.status === 'SUSPENDED')
    .map((participant) => participant.institutionId)
    .sort();

  const totalStaffAssigned = Object.values(state.workforce?.assignments ?? {}).reduce<number>(
    (sum, roleMap) =>
      sum +
      Object.values(roleMap ?? {}).reduce<number>((rSum, count) => rSum + Math.max(0, toNumberClamped(count)), 0),
    0
  );

  const benchmarkRatePct = state.capitalMarkets?.benchmarkRatePct ?? 4.5;
  const systemicStressPct = state.capitalMarkets?.microstructure?.systemicStressPct ?? 0;
  const macroInflation = Number((1 + benchmarkRatePct * 0.005 + systemicStressPct * 0.001).toFixed(4));
  const treasuryPositive = essential?.enabled
    ? toNumberClamped(essential.governmentBudget) > 0
    : true;

  if (!essential?.enabled) {
    const capabilities: Record<string, boolean> = {
      ENERGY: true,
      WATER: true,
      CONNECTIVITY: true,
      INTERNET: true,
      TRANSPORTATION: true,
      LOGISTICS: true,
      FINANCIAL_SERVICES: true,
      PERMITS: compliance.ok,
      SECURITY: true,
      MAINTENANCE: true,
      STORAGE: true,
      WORKFORCE: true,
    };

    const rawSignature = JSON.stringify({
      enabled: false,
      compliance: compliance.code,
      suspendedInstitutionIds,
    });

    return {
      essentialServicesEnabled: false,
      electricityAvailable: true,
      communicationsAvailable: true,
      internetAvailable: true,
      cleanWaterAvailable: true,
      transportationAvailable: true,
      logisticsAvailable: true,
      financialServicesAvailable: true,
      permitCoveragePct: 100,
      suspendedInstitutionIds,
      serviceCoveragePct: {},
      sectorContinuity: {},
      snapshotVersion: contextVersion,
      simulationTimestamp,
      worldDay: timeSnap.dayNumber,
      timePhase: timeSnap.phase,
      contextHash: stableHashString(rawSignature),
      workforceAvailabilityPct: 100,
      marketCondition: {
        demandMultiplier: 1,
        volatilityPct: 5,
        liquidityStress: 0,
      },
      regulatoryStatus: {
        parentCompliant: compliance.ok,
        complianceCode: compliance.code,
        taxRatePct: (essential?.taxRate ?? 0.12) * 100,
        sanctionsClear: compliance.code !== 'ENTITY_SANCTIONED',
      },
      securityCondition: {
        scorePct: 100,
        disrupted: false,
      },
      environmentalCondition: {
        compliancePct: 100,
        hazardActive: false,
      },
      regionalCondition: {
        activeRegions: Math.max(1, state.management?.subsidiaryCount ?? 1),
        healthPct: 100,
      },
      economicIndicators: {
        inflationIndex: macroInflation,
        policyRateApr: 4.25,
        publicTreasuryPositive: treasuryPositive,
      },
      capabilities,
      customResourceCoveragePct: {
        ENERGY: 100,
        WATER: 100,
        CONNECTIVITY: 100,
        LOGISTICS: 100,
        TRANSPORTATION: 100,
        FINANCIAL_SERVICES: 100,
        SECURITY: 100,
        PERMITS: compliance.ok ? 100 : 0,
        WORKFORCE: totalStaffAssigned >= 0 ? 100 : 0,
      },
    };
  }

  const metrics = metricsOverride ?? computeEssentialServicesMetrics(state);
  const coverageOf = (id: EssentialServiceId): number => metrics.services[id]?.coveragePct ?? 0;

  const electricityAvailable =
    coverageOf('electricity') > 0 && Boolean(metrics.services.electricity?.available);
  const communicationsAvailable =
    coverageOf('communications') > 0 && Boolean(metrics.services.communications?.available);
  const internetAvailable = communicationsAvailable && coverageOf('communications') >= 25;
  const cleanWaterAvailable =
    coverageOf('clean_water') > 0 && Boolean(metrics.services.clean_water?.available);
  const transportationAvailable =
    coverageOf('transportation') > 0 && Boolean(metrics.services.transportation?.available);
  const logisticsAvailable =
    coverageOf('logistics') > 0 && Boolean(metrics.services.logistics?.available);
  const financialServicesAvailable =
    coverageOf('financial_services') > 0 && Boolean(metrics.services.financial_services?.available);
  const permitCoveragePct = metrics.permitCoveragePct ?? 100;
  const securityPct = coverageOf('public_safety') || 100;
  const envPct = metrics.environmentalCompliancePct ?? 100;
  const healthcarePct = coverageOf('healthcare') || 100;
  const welfarePct = metrics.welfarePct ?? 100;
  const workforceAvailabilityPct = Math.max(0, Math.min(100, Math.round((healthcarePct + securityPct) / 2)));

  const serviceCoveragePct = Object.fromEntries(
    ESSENTIAL_SERVICES.map((service) => [service.id, coverageOf(service.id)])
  ) as Partial<Record<EssentialServiceId, number>>;

  const capabilities: Record<string, boolean> = {
    ENERGY: electricityAvailable,
    WATER: cleanWaterAvailable,
    CONNECTIVITY: communicationsAvailable,
    INTERNET: internetAvailable,
    TRANSPORTATION: transportationAvailable,
    LOGISTICS: logisticsAvailable,
    FINANCIAL_SERVICES: financialServicesAvailable,
    PERMITS: compliance.ok && permitCoveragePct > 0,
    SECURITY: securityPct > 0,
    MAINTENANCE: welfarePct > 0,
    STORAGE: logisticsAvailable,
    WORKFORCE: workforceAvailabilityPct > 0,
  };

  const customResourceCoveragePct: Record<string, number> = {
    ENERGY: coverageOf('electricity'),
    WATER: coverageOf('clean_water'),
    CONNECTIVITY: coverageOf('communications'),
    INTERNET: internetAvailable ? coverageOf('communications') : 0,
    TRANSPORTATION: coverageOf('transportation'),
    LOGISTICS: coverageOf('logistics'),
    FINANCIAL_SERVICES: coverageOf('financial_services'),
    PERMITS: compliance.ok ? permitCoveragePct : 0,
    SECURITY: securityPct,
    ENVIRONMENTAL: envPct,
    WORKFORCE: workforceAvailabilityPct,
  };

  const rawSignature = JSON.stringify({
    enabled: true,
    electricityAvailable,
    communicationsAvailable,
    cleanWaterAvailable,
    transportationAvailable,
    logisticsAvailable,
    financialServicesAvailable,
    permitCoveragePct,
    compliance: compliance.code,
    suspendedInstitutionIds,
  });

  return {
    essentialServicesEnabled: true,
    electricityAvailable,
    communicationsAvailable,
    internetAvailable,
    cleanWaterAvailable,
    transportationAvailable,
    logisticsAvailable,
    financialServicesAvailable,
    permitCoveragePct,
    suspendedInstitutionIds,
    serviceCoveragePct,
    sectorContinuity: { ...metrics.businessContinuity },
    snapshotVersion: contextVersion,
    simulationTimestamp,
    worldDay: timeSnap.dayNumber,
    timePhase: timeSnap.phase,
    contextHash: stableHashString(rawSignature),
    workforceAvailabilityPct,
    marketCondition: {
      demandMultiplier: Math.max(0.25, Math.min(2, welfarePct / 100 || 1)),
      volatilityPct: Math.max(5, 100 - welfarePct),
      liquidityStress: financialServicesAvailable ? 0 : 100,
    },
    regulatoryStatus: {
      parentCompliant: compliance.ok,
      complianceCode: compliance.code,
      taxRatePct: (essential.taxRate ?? 0.12) * 100,
      sanctionsClear: compliance.code !== 'ENTITY_SANCTIONED',
    },
    securityCondition: {
      scorePct: securityPct,
      disrupted: securityPct < 30,
    },
    environmentalCondition: {
      compliancePct: envPct,
      hazardActive: envPct < 40,
    },
    regionalCondition: {
      activeRegions: Math.max(1, state.management?.subsidiaryCount ?? 1),
      healthPct: welfarePct,
    },
    economicIndicators: {
      inflationIndex: macroInflation,
      policyRateApr: 4.25,
      publicTreasuryPositive: treasuryPositive,
    },
    capabilities,
    customResourceCoveragePct,
  };
}

/**
 * Stale-context guard (§6 & §10): detects whether the authoritative simulation context
 * drifted since a UI modal opened or an async command was prepared.
 */
export function isWorldContextStale(
  capturedContext: Pick<WorldInfrastructureContext, 'snapshotVersion' | 'contextHash' | 'simulationTimestamp'>,
  currentState: GameState,
  maxAgeSeconds = 300
): { stale: boolean; reason?: string; liveContext: WorldInfrastructureContext } {
  const liveContext = extractWorldInfrastructureContext(currentState);

  if (
    capturedContext.snapshotVersion !== undefined &&
    liveContext.snapshotVersion !== undefined &&
    capturedContext.snapshotVersion !== liveContext.snapshotVersion
  ) {
    return {
      stale: true,
      reason: `World causal snapshot version changed (${capturedContext.snapshotVersion} -> ${liveContext.snapshotVersion}).`,
      liveContext,
    };
  }

  if (
    capturedContext.contextHash &&
    liveContext.contextHash &&
    capturedContext.contextHash !== liveContext.contextHash
  ) {
    return {
      stale: true,
      reason: 'World infrastructure, compliance, or banking conditions changed since this view opened.',
      liveContext,
    };
  }

  if (
    capturedContext.simulationTimestamp !== undefined &&
    liveContext.simulationTimestamp !== undefined &&
    Math.abs(liveContext.simulationTimestamp - capturedContext.simulationTimestamp) > maxAgeSeconds * 1000
  ) {
    return {
      stale: true,
      reason: 'Prepared decision snapshot expired; revalidating against current world conditions.',
      liveContext,
    };
  }

  return { stale: false, liveContext };
}
