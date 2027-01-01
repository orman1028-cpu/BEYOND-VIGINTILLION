import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Database, ShieldCheck, Users } from 'lucide-react';
import type { GameState } from '../engine/types';
import {
  buildLocalCivilizationBrief,
  CAUSAL_CORE_VERSION,
  causalRegistry,
  DEFAULT_GEMINI_FREE_TIER_QUOTA,
  evaluateGeminiQuota,
  getOutboxSummary,
  loadAiQuotaState,
  loadCausalSyncOutbox,
  synthesizeEmergentWorldEvents,
} from '../engine/causal';
import { getInventoryValuationSummary } from '../engine/inventory';
import {
  CORE_RUNTIME_SERVICE_IDS,
  getOnlineFailSafeSnapshot,
  subscribeOnlineFailSafe,
} from '../lib/onlineRuntime';

interface CausalWorldPanelProps {
  state: GameState;
  rivalCountActive?: number;
}

function severityTone(severity: string): string {
  switch (severity) {
    case 'CRITICAL':
      return 'border-[#FFFFFF]/40 bg-[#1C1C1E] text-[#FFFFFF]';
    case 'HIGH':
      return 'border-[#735D24] bg-[#D4AF37]/10 text-[#E8C875]';
    case 'MEDIUM':
      return 'border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/10 text-[var(--accent-champagne)]';
    default:
      return 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]';
  }
}

export const CausalWorldPanel: React.FC<CausalWorldPanelProps> = ({ state, rivalCountActive = 0 }) => {
  const snapshot = useMemo(() => causalRegistry.getSnapshot(), []);
  const emergent = useMemo(
    () => synthesizeEmergentWorldEvents(state, { rivalCountActive }),
    [state, rivalCountActive]
  );
  const outboxSummary = useMemo(
    () => getOutboxSummary(loadCausalSyncOutbox()),
    [state.causalEngine?.auditLog.length]
  );
  const localBrief = useMemo(
    () => buildLocalCivilizationBrief(state, { fallbackReason: 'OFFLINE_LOCAL_MODE' }),
    [state]
  );
  const quotaStatus = useMemo(
    () => evaluateGeminiQuota(loadAiQuotaState()),
    [state.causalEngine?.auditLog.length, state.causalEngine?.eventLog.length]
  );
  const [failSafeSnapshot, setFailSafeSnapshot] = useState(() => getOnlineFailSafeSnapshot());

  useEffect(() => {
    setFailSafeSnapshot(getOnlineFailSafeSnapshot());
    return subscribeOnlineFailSafe((next) => setFailSafeSnapshot(next));
  }, []);

  const recentEvents = useMemo(() => {
    const log = state.causalEngine?.eventLog ?? [];
    return [...log].slice(-6).reverse();
  }, [state.causalEngine?.eventLog]);

  const memoryEntries = useMemo(() => {
    const mem = state.causalEngine?.npcMemory ?? {};
    return Object.entries(mem)
      .map(([entityId, entry]) => ({ entityId, ...entry }))
      .sort((a, b) => (b.lastEventAt ?? 0) - (a.lastEventAt ?? 0))
      .slice(0, 4);
  }, [state.causalEngine?.npcMemory]);

  const pendingCount = state.causalEngine?.pendingEvents?.length ?? 0;
  const deadLetterCount = state.causalEngine?.deadLetters?.length ?? 0;
  const autonomousWorld = state.causalEngine?.autonomousWorld;
  const postureCounts = useMemo(() => {
    const counts = { expanding: 0, stable: 0, conserving: 0, stressed: 0 };
    if (!autonomousWorld) return counts;
    for (const a of autonomousWorld.agents) {
      if (a.posture === 'EXPANDING') counts.expanding += 1;
      else if (a.posture === 'CONSERVE_LIQUIDITY') counts.conserving += 1;
      else if (a.posture === 'STRESSED') counts.stressed += 1;
      else counts.stable += 1;
    }
    return counts;
  }, [autonomousWorld]);

  const inventorySummary = useMemo(
    () => (state.universalInventory ? getInventoryValuationSummary(state.universalInventory) : null),
    [state.universalInventory]
  );
  const activeLocationCount = useMemo(
    () =>
      state.universalInventory
        ? Object.values(state.universalInventory.locations).filter((loc) => loc.active).length
        : 0,
    [state.universalInventory]
  );
  const inTransitCount = useMemo(
    () =>
      state.universalInventory
        ? Object.values(state.universalInventory.shipments).filter((s) => s.status === 'IN_TRANSIT').length
        : 0,
    [state.universalInventory]
  );
  const scheduledCausalCount = state.causalEngine?.scheduledConsequences?.length ?? 0;

  return (
    <section
      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-3 space-y-3"
      aria-label="World Causality and Living Civilization Monitor"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]/70 pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--accent-gold)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Causal Engine · v{CAUSAL_CORE_VERSION}</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {snapshot.activeModuleCount} modules · {snapshot.actionCount} guarded actions · {snapshot.nodeCount} dependency nodes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-0.5">
            <Database className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
            Offline Queue: {outboxSummary.pendingOffline}
          </span>
          {pendingCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#735D24] px-2 py-0.5 text-[#E8C875]">
              Deferred Events: {pendingCount}
            </span>
          )}
          {deadLetterCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#FFFFFF]/40 bg-[#1C1C1E] px-2 py-0.5 text-[#FFFFFF]">
              Retries: {deadLetterCount}
            </span>
          )}
        </div>
      </div>

      {/* Offline-First Local Brief & Gemini Free-Tier Guard */}
      <div className="rounded border border-[var(--border-subtle)]/80 bg-[var(--bg-obsidian)]/60 px-2.5 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <span className="font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold)]">
            Local Advisor Brief · Offline-First
          </span>
          <span className="font-mono text-[var(--text-muted)]">
            Free-Tier Guard: {quotaStatus.remainingToday}/{DEFAULT_GEMINI_FREE_TIER_QUOTA.maxRequestsPerDay} today · Local Fallback Ready
          </span>
        </div>
        <div className="text-xs font-medium text-[var(--text-primary)]">{localBrief.headline}</div>
        <p className="text-[11px] text-[var(--text-secondary)]">{localBrief.summary}</p>
        {localBrief.recommendations.length > 0 && (
          <ul className="space-y-0.5 text-[10px] text-[var(--text-muted)]">
            {localBrief.recommendations.slice(0, 2).map((rec) => (
              <li key={rec} className="truncate">
                • {rec}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)]/60 pt-1.5 text-[10px]">
          {CORE_RUNTIME_SERVICE_IDS.map((serviceId) => {
            const health = failSafeSnapshot.services[serviceId];
            const circuit = health?.circuit ?? 'CLOSED';
            const status = health?.status ?? 'ONLINE';
            const label =
              serviceId === 'gemini_ai'
                ? 'AI'
                : serviceId === 'supabase_sync'
                  ? 'Sync'
                  : serviceId === 'supabase_status'
                    ? 'Telemetry'
                    : serviceId === 'cloud_auth'
                      ? 'Auth'
                      : 'Assets';
            const tone =
              circuit === 'OPEN' || status === 'QUOTA_EXHAUSTED'
                ? 'border-[#FFFFFF]/40 bg-[#1C1C1E] text-[#FFFFFF]'
                : circuit === 'HALF_OPEN' || status === 'DEGRADED'
                  ? 'border-[#735D24] text-[#E8C875]'
                  : status === 'OFFLINE'
                    ? 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                    : 'border-[#D4AF37]/40 text-[#D4AF37]';
            return (
              <span
                key={serviceId}
                className={`rounded border px-1.5 py-0.5 font-mono ${tone}`}
              >
                {label}: {status === 'OFFLINE' ? 'OFFLINE' : circuit}
              </span>
            );
          })}
        </div>
      </div>

      {/* Universal Physical Inventory & Scheduled Causal Consequences */}
      {inventorySummary && (
        <div
          className="rounded border border-[var(--border-subtle)]/80 bg-[var(--bg-obsidian)]/60 px-2.5 py-2 space-y-1.5"
          aria-label="Universal Inventory and Delayed Causal Summary"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="font-semibold uppercase tracking-[0.12em] text-[var(--accent-gold)]">
              Universal Physical Inventory · {activeLocationCount} Locations
            </span>
            <span className="font-mono text-[var(--text-muted)]">
              Stock ${inventorySummary.totalInventoryValueUsd.toLocaleString()} · Fixed Assets NBV ${inventorySummary.totalFixedAssetNetBookValueUsd.toLocaleString()}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 text-[10px] text-[var(--text-secondary)] font-mono">
            <span>On-Hand: {inventorySummary.totalOnHandUnits.toLocaleString()}</span>
            <span>Reserved: {inventorySummary.totalReservedUnits.toLocaleString()}</span>
            <span>In-Transit: {inTransitCount}</span>
            <span>Pending Rules: {scheduledCausalCount}</span>
            {inventorySummary.totalQuarantinedUnits > 0 && (
              <span className="text-[var(--accent-champagne)]">
                Quarantined: {inventorySummary.totalQuarantinedUnits.toLocaleString()}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Active Emergent World Conditions */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          <span>Active Emergent World Conditions</span>
        </div>
        {emergent.signals.length === 0 ? (
          <div className="flex items-center gap-2 rounded border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-2.5 py-1.5 text-xs text-[#E8C875]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>World dependencies nominal. No multi-factor cascade or liquidity alerts active.</span>
          </div>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {emergent.signals.map((sig) => (
              <div
                key={sig.signalId}
                className={`rounded border px-2.5 py-1.5 text-xs ${severityTone(sig.severity)}`}
              >
                <div className="font-semibold tracking-wide">{sig.eventType.replace(/_/g, ' ')}</div>
                <div className="mt-0.5 text-[11px] opacity-90">{sig.rationale}</div>
                <div className="mt-1 text-[10px] opacity-75">Recovery: {sig.recoveryCondition}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent Causal Events & NPC Memory */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            <Activity className="h-3 w-3" aria-hidden="true" />
            <span>Traceable World Event Log</span>
          </div>
          {recentEvents.length === 0 ? (
            <p className="rounded border border-[var(--border-subtle)]/70 px-2.5 py-2 text-[11px] text-[var(--text-muted)]">
              No world events recorded yet. Autonomous rival actions and infrastructure shifts will appear here.
            </p>
          ) : (
            <ul className="space-y-1">
              {recentEvents.map((ev) => (
                <li
                  key={ev.eventId}
                  className="rounded border border-[var(--border-subtle)]/80 bg-[var(--bg-obsidian)]/60 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)] truncate">
                      {ev.eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="shrink-0 text-[10px] uppercase text-[var(--accent-gold)]">
                      {ev.severity}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-muted)]">
                    Origin: {ev.causalOrigin} · Source: {ev.sourceEntity}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            <Users className="h-3 w-3" aria-hidden="true" />
            <span>NPC & Institution Memory</span>
          </div>
          {memoryEntries.length === 0 ? (
            <p className="rounded border border-[var(--border-subtle)]/70 px-2.5 py-2 text-[11px] text-[var(--text-muted)]">
              Institutions and operators remember outages, shortages, and recoveries as they occur.
            </p>
          ) : (
            <ul className="space-y-1">
              {memoryEntries.map((mem) => (
                <li
                  key={mem.entityId}
                  className="rounded border border-[var(--border-subtle)]/80 bg-[var(--bg-obsidian)]/60 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)] truncate">{mem.entityId}</span>
                    <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                      streak {mem.streakCount}
                    </span>
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-secondary)]">
                    {mem.adaptationSummary || mem.lastEventType}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Autonomous Citizens & Local Enterprises */}
      {autonomousWorld && (
        <div className="space-y-1.5 border-t border-[var(--border-subtle)]/70 pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Autonomous Citizens &amp; Local Firms ({autonomousWorld.agents.length})
            </span>
            <span className="font-mono text-[var(--text-secondary)]">
              Pool ${(autonomousWorld.totalPoolCents / 100).toLocaleString()} · {autonomousWorld.totalTransactions} tx · Vol ${(autonomousWorld.totalVolumeCents / 100).toLocaleString()}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] text-[var(--text-secondary)]">
            <span>Expanding: {postureCounts.expanding}</span>
            <span>Stable: {postureCounts.stable}</span>
            <span>Conserving: {postureCounts.conserving}</span>
            <span>Stressed: {postureCounts.stressed}</span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {autonomousWorld.agents.slice(0, 6).map((agent) => (
              <div
                key={agent.id}
                className="rounded border border-[var(--border-subtle)]/80 bg-[var(--bg-obsidian)]/60 px-2.5 py-1.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[var(--text-primary)]">{agent.name}</span>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--accent-gold)]">
                    ${(agent.walletCents / 100).toLocaleString()}
                  </span>
                </div>
                <div className="truncate text-[10px] text-[var(--text-muted)]">
                  {agent.posture.replace(/_/g, ' ')} · Trust {agent.trustScore} · {agent.lastDecision}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
