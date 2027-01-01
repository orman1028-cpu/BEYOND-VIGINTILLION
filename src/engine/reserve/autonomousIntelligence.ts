/**
 * BEYOND RESERVE MANAGEMENT SYSTEM (BRMS) — AUTONOMOUS RESERVE INTELLIGENCE
 *
 * Implements the 6 deterministic domain AI intelligence agents:
 *   1. Reserve Intelligence AI (coverage & deficit forecasting)
 *   2. Procurement AI (supplier/internal transfer evaluation Net of Pipeline)
 *   3. Warehouse AI (cold-storage, expiry/FEFO & capacity pressure)
 *   4. Logistics AI (in-transit tracking & disruption posture)
 *   5. Government Reserve AI (strategic/emergency national resilience)
 *   6. Financial Reserve AI (unrestricted liquidity vs scheduled obligations)
 *
 * STRICT AUTHORITY BOUNDARY:
 *   AI agents observe, analyze, forecast, and emit traceable recommendations/proposals.
 *   They NEVER fabricate stock, mint money, bypass ownership, or release restricted
 *   reserves without explicit policy & authorization validation.
 */

import { toNumberClamped, ZERO } from '../bigNum';
import { getPersonalFundsBalance } from '../finance/core';
import { getUniversalItemDef } from '../inventory/catalogue';
import {
  CANONICAL_LOCATIONS,
  createInitialUniversalInventoryState,
  getLocationUsedSlots,
} from '../inventory/inventoryEngine';
import type { GameState } from '../types';
import { computeFinancialCoverage, computeInventoryPositionBreakdown } from './calculations';
import {
  createInitialReserveManagementState,
  evaluateReplenishmentUrgency,
  getAllocatedFinancialReserveTotalByScope,
} from './reserveEngine';
import type {
  FinancialFundingScope,
  ReserveAiRecommendation,
  ReserveManagementState,
} from './types';

export interface ReserveIntelligenceSummary {
  evaluatedAt: number;
  recommendations: ReserveAiRecommendation[];
  criticalCount: number;
  highCount: number;
  overallResilienceScore: number;
  coverageHealthByScope: Record<FinancialFundingScope, {
    unrestrictedUsd: number;
    allocatedUsd: number;
    coverageDays: number | null;
    posture: 'SOLVENT' | 'TIGHT' | 'ILLIQUID';
  }>;
}

/**
 * Evaluates all 6 AI Reserve Intelligence perspectives purely and deterministically
 * from live World, Inventory, Financial, and BRMS state.
 */
export function evaluateAutonomousReserveIntelligence(
  state: GameState,
  nowMs = state.lastSavedTimestamp
): ReserveIntelligenceSummary {
  const inv = state.universalInventory ?? createInitialUniversalInventoryState(nowMs);
  const brms = state.reserveSystem ?? createInitialReserveManagementState(nowMs);
  const recommendations: ReserveAiRecommendation[] = [];

  const essentialEnabled = Boolean(state.essentialServices?.enabled);
  const powerOnline = !essentialEnabled || (state.essentialServices.facilities?.electricity?.condition ?? 1) > 0;
  const logisticsOnline = !essentialEnabled || (state.essentialServices.facilities?.logistics?.condition ?? 1) > 0;

  let deficitPolicyCount = 0;
  let activePolicyCount = 0;

  // 1. RESERVE INTELLIGENCE AI + 2. PROCUREMENT AI + 5. GOVERNMENT RESERVE AI
  for (const policy of Object.values(brms.policies)) {
    if (!policy.active) continue;
    activePolicyCount += 1;
    const itemId = policy.eligibleItemIds[0];
    if (!itemId) continue;

    const def = getUniversalItemDef(itemId);
    const pos = computeInventoryPositionBreakdown({
      inv,
      brms,
      itemId,
      locationId: policy.locationId,
      policy,
      nowMs,
    });

    const netUncoveredDeficit = Math.max(0, pos.reserveDeficit - pos.replenishmentPipelineUnits);
    if (pos.reserveDeficit > 0) deficitPolicyCount += 1;

    if (netUncoveredDeficit > 0) {
      const urgency = evaluateReplenishmentUrgency(policy, pos.protectedReserve, netUncoveredDeficit);
      const isGov = policy.ownerType === 'GOVERNMENT' || policy.category === 'STRATEGIC' || policy.category === 'EMERGENCY';
      const estimatedCostUsd = Math.max(1, Math.round(netUncoveredDeficit * (def?.referenceUnitCostUsd ?? 1)));

      // Reserve Intelligence forecast notice
      if (pos.coverageDays !== null && pos.coverageDays < policy.leadTimeDays) {
        recommendations.push({
          recommendationId: `ai:resint:${policy.policyId}`,
          agentRole: isGov ? 'GOVERNMENT_RESERVE' : 'RESERVE_INTELLIGENCE',
          severity: urgency === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
          title: `${policy.label}: Coverage Below Lead Time (${pos.coverageDays}d < ${policy.leadTimeDays}d)`,
          rationale: `${def?.name ?? itemId} holds ${pos.protectedReserve} protected ${pos.unit} against target ${policy.targetLevel}.`,
          targetPolicyId: policy.policyId,
          requiresExecutiveApproval: isGov || policy.category === 'STRATEGIC',
          preAuthorized: false,
          createdAt: nowMs,
        });
      }

      // Procurement AI proposal (only if cash can cover or internal surplus exists)
      const warehouseSurplus = Object.values(inv.lots)
        .filter(
          (l) =>
            l.itemId === itemId &&
            l.locationId === CANONICAL_LOCATIONS.CORP_WAREHOUSE &&
            !l.quarantined &&
            l.quantity - l.reservedQuantity > 0
        )
        .reduce((s, l) => s + (l.quantity - l.reservedQuantity), 0);

      const useInternalTransfer =
        warehouseSurplus >= netUncoveredDeficit && policy.locationId !== CANONICAL_LOCATIONS.CORP_WAREHOUSE;

      recommendations.push({
        recommendationId: `ai:proc:${policy.policyId}`,
        agentRole: isGov ? 'GOVERNMENT_RESERVE' : 'PROCUREMENT',
        severity: urgency === 'CRITICAL' ? 'CRITICAL' : urgency === 'ELEVATED' ? 'HIGH' : 'ADVISORY',
        title: useInternalTransfer
          ? `Internal Surplus Transfer Available for ${policy.label}`
          : `Replenish ${netUncoveredDeficit} ${pos.unit} of ${def?.name ?? itemId}`,
        rationale: useInternalTransfer
          ? `Corporate Warehouse holds ${warehouseSurplus} unreserved ${pos.unit} that can replenish ${policy.locationId} without external spend.`
          : `Est. whole-USD procurement cost $${estimatedCostUsd.toLocaleString('en-US')}. Open pipeline already covers ${pos.replenishmentPipelineUnits} ${pos.unit}.`,
        targetPolicyId: policy.policyId,
        suggestedActionId: 'brms_replenish_reserve',
        suggestedPayload: {
          policyId: policy.policyId,
          itemId,
          ...(useInternalTransfer ? { sourceLocationId: CANONICAL_LOCATIONS.CORP_WAREHOUSE } : {}),
        },
        requiresExecutiveApproval: !policy.autoReplenishAuthorized || isGov,
        preAuthorized: Boolean(policy.autoReplenishAuthorized && !isGov),
        createdAt: nowMs,
      });
    }
  }

  // 3. WAREHOUSE AI (capacity pressure, perishable expiry & cold-chain power risk)
  const quarantinedLots = Object.values(inv.lots).filter((l) => l.quantity > 0 && (l.quarantined || l.condition === 'DEGRADED'));
  if (quarantinedLots.length > 0) {
    recommendations.push({
      recommendationId: `ai:wh:spoilage:${quarantinedLots.length}`,
      agentRole: 'WAREHOUSE',
      severity: quarantinedLots.some((l) => l.quarantined) ? 'HIGH' : 'ADVISORY',
      title: `Warehouse Quality Alert: ${quarantinedLots.length} Degraded/Quarantined Lot(s)`,
      rationale: 'Quarantined lots occupy storage slots and are excluded from reserve protection. Dispose spoiled lots and rotate via FEFO.',
      requiresExecutiveApproval: true,
      preAuthorized: false,
      createdAt: nowMs,
    });
  }

  for (const loc of Object.values(inv.locations)) {
    if (!loc.active) continue;
    const used = getLocationUsedSlots(inv, loc.locationId);
    const pct = loc.capacitySlots > 0 ? Math.round((used / loc.capacitySlots) * 100) : 0;
    if (pct >= 85) {
      recommendations.push({
        recommendationId: `ai:wh:cap:${loc.locationId}`,
        agentRole: 'WAREHOUSE',
        severity: pct >= 95 ? 'CRITICAL' : 'HIGH',
        title: `Storage Capacity Pressure at ${loc.label} (${pct}% full)`,
        rationale: `${used}/${loc.capacitySlots} slots occupied. Expand storage or rebalance reserves to prevent blocked receipts.`,
        requiresExecutiveApproval: true,
        preAuthorized: false,
        createdAt: nowMs,
      });
    }
  }

  if (!powerOnline) {
    recommendations.push({
      recommendationId: 'ai:wh:cold_chain_outage',
      agentRole: 'WAREHOUSE',
      severity: 'CRITICAL',
      title: 'Cold-Chain Power Disruption: Engage Energy Reserve Backup',
      rationale: 'Grid electricity is interrupted; cold-storage perishable reserves require diesel/battery backup immediately.',
      suggestedActionId: 'brms_sync_energy_reserve',
      suggestedPayload: { profileId: 'energy:corp:warehouse_bess', mode: 'DISCHARGE_FOR_OUTAGE', kwhOrFuelAmount: 120 },
      requiresExecutiveApproval: true,
      preAuthorized: false,
      createdAt: nowMs,
    });
  }

  // 4. LOGISTICS AI (in-transit monitoring & disruption alerts)
  const activeShipments = Object.values(inv.shipments).filter((s) => s.status === 'IN_TRANSIT');
  if (activeShipments.length > 0 && !logisticsOnline) {
    recommendations.push({
      recommendationId: 'ai:log:transit_halt',
      agentRole: 'LOGISTICS',
      severity: 'CRITICAL',
      title: `${activeShipments.length} In-Transit Reserve Shipment(s) Delayed`,
      rationale: 'Logistics network is disrupted; in-transit stock cannot be treated as physically received until restoration.',
      requiresExecutiveApproval: true,
      preAuthorized: false,
      createdAt: nowMs,
    });
  }

  // 6. FINANCIAL RESERVE AI (liquidity posture per strict funding scope)
  const scopes: FinancialFundingScope[] = ['CORPORATE', 'PERSONAL', 'PUBLIC_TREASURY'];
  const coverageHealthByScope = {} as ReserveIntelligenceSummary['coverageHealthByScope'];

  for (const scope of scopes) {
    const balance =
      scope === 'PERSONAL'
        ? toNumberClamped(getPersonalFundsBalance(state.personalFinance))
        : scope === 'PUBLIC_TREASURY'
          ? toNumberClamped(state.essentialServices?.playerPublicTreasury ?? ZERO)
          : toNumberClamped(state.cash);
    const allocated = getAllocatedFinancialReserveTotalByScope(brms, scope);
    const dailyObl = Object.values(brms.financialReserves)
      .filter((r) => r.fundingScope === scope)
      .reduce((s, r) => s + r.dailyObligationUsd, 0);

    const cov = computeFinancialCoverage({
      authoritativeBalanceUsd: balance,
      allocatedReservesUsd: allocated,
      dailyObligationsUsd: dailyObl,
    });
    coverageHealthByScope[scope] = {
      unrestrictedUsd: cov.unrestrictedLiquidityUsd,
      allocatedUsd: cov.allocatedReservesUsd,
      coverageDays: cov.coverageDays,
      posture: cov.posture,
    };

    const scopeTargets = Object.values(brms.financialReserves).filter(
      (r) => r.fundingScope === scope && r.allocatedUsd < r.minimumUsd
    );
    if (scopeTargets.length > 0 && cov.unrestrictedLiquidityUsd >= 500) {
      const targetRec = scopeTargets[0];
      const allocUsd = Math.min(cov.unrestrictedLiquidityUsd, Math.max(1, targetRec.minimumUsd - targetRec.allocatedUsd));
      recommendations.push({
        recommendationId: `ai:fin:${targetRec.financialReserveId}`,
        agentRole: 'FINANCIAL_RESERVE',
        severity: 'ADVISORY',
        title: `Fund ${targetRec.label} ($${allocUsd.toLocaleString()} available in ${scope})`,
        rationale: `Current earmark $${targetRec.allocatedUsd.toLocaleString()} < minimum $${targetRec.minimumUsd.toLocaleString()}. Uses existing funds only (zero money creation).`,
        suggestedActionId: 'brms_allocate_financial_reserve',
        suggestedPayload: {
          financialReserveId: targetRec.financialReserveId,
          amountUsd: allocUsd,
        },
        requiresExecutiveApproval: true,
        preAuthorized: false,
        createdAt: nowMs,
      });
    }
  }

  const criticalCount = recommendations.filter((r) => r.severity === 'CRITICAL').length;
  const highCount = recommendations.filter((r) => r.severity === 'HIGH').length;
  const deficitPenalty = activePolicyCount > 0 ? Math.round((deficitPolicyCount / activePolicyCount) * 45) : 0;
  const energyPenalty = powerOnline ? 0 : 25;
  const overallResilienceScore = Math.max(0, Math.min(100, 100 - deficitPenalty - energyPenalty - criticalCount * 8));

  return {
    evaluatedAt: nowMs,
    recommendations: recommendations.slice(0, 24),
    criticalCount,
    highCount,
    overallResilienceScore,
    coverageHealthByScope,
  };
}

/**
 * Persists refreshed AI recommendations inside ReserveManagementState respecting
 * review hysteresis (`minIntervalMs`) to avoid noisy recomputation loops.
 */
export function refreshBrmsAiRecommendations(
  state: GameState,
  nowMs: number,
  minIntervalMs = 15_000
): ReserveManagementState {
  const brms = state.reserveSystem ?? createInitialReserveManagementState(nowMs);
  if (brms.aiRecommendations.length > 0 && nowMs - brms.lastEvaluatedAt < minIntervalMs) {
    return brms;
  }
  const intel = evaluateAutonomousReserveIntelligence(state, nowMs);
  return {
    ...brms,
    aiRecommendations: intel.recommendations,
    lastEvaluatedAt: nowMs,
  };
}
