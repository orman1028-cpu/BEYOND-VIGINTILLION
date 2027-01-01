import { evaluateStrategicAdvice } from '../engine/strategicAdvisor';
import type { EconomicSummary, GameState } from '../engine/types';
import type { IvxAiContext, IvxVisualSnapshot } from './types';

/**
 * Builds a deterministic, read-only contextual analysis & evidence package
 * for the active IVX module/entity. Separates Fact, Calculation, Assumption,
 * and Missing Data cleanly — zero fabricated telemetry and zero auto-execution.
 */
export function resolveIvxAiContext(
  state: GameState,
  economy: EconomicSummary,
  snapshot: IvxVisualSnapshot
): IvxAiContext {
  const advice = evaluateStrategicAdvice(state, economy);
  const allRecs = [advice.primary, ...advice.queue];

  const selectedChain =
    snapshot.selectedEntity?.kind === 'chain'
      ? snapshot.chains?.find((c) => c.id === snapshot.selectedEntity?.chainId)
      : undefined;

  // Keep the Dashboard evidence tied to its primary decision and the Operations evidence
  // tied to the inspected chain, while preserving globally urgent context.
  const moduleMatches = allRecs.filter(
    (rec) =>
      rec.target === snapshot.moduleId ||
      rec.urgent ||
      (selectedChain ? rec.chainTarget === selectedChain.id : false)
  );
  const recommendations = moduleMatches.length > 0 ? moduleMatches : allRecs.slice(0, 2);
  const relevantRecommendation =
    snapshot.moduleId === 'dashboard'
      ? advice.primary
      : selectedChain
        ? allRecs.find((rec) => rec.chainTarget === selectedChain.id) ?? recommendations[0] ?? null
        : recommendations[0] ?? null;

  const recommendationFacts = (relevantRecommendation?.metrics ?? []).map((metric, index) => ({
    id: `strategic-${relevantRecommendation?.id}-${index}`,
    label: metric.label,
    value: metric.value,
    tone:
      metric.tone === 'danger'
        ? 'critical' as const
        : metric.tone === 'warning'
          ? 'warning' as const
          : metric.tone === 'positive'
            ? 'operational' as const
            : 'neutral' as const,
    provenance: 'derived-summary' as const,
    confidence: 'derived' as const,
    sourcePath: `strategicAdvisor.${relevantRecommendation?.id}.metrics.${index}`,
    note: relevantRecommendation?.reason,
  }));
  const baseFacts = selectedChain
    ? [...selectedChain.evidence, ...snapshot.metrics.slice(0, 2)]
    : [...snapshot.metrics];
  const facts = [...baseFacts, ...recommendationFacts];

  const calculations: string[] = [
    `Macro cycle multiplier: Demand ${advice.macroContext.demandMultPct >= 0 ? '+' : ''}${advice.macroContext.demandMultPct}%, Input Cost ${advice.macroContext.costMultPct >= 0 ? '+' : ''}${advice.macroContext.costMultPct}%.`,
    `Consolidated corporate operating margin: ${economy.finance.operatingMarginPct.toFixed(1)}% after payroll, logistics, and corporate overhead.`,
  ];
  if (relevantRecommendation) {
    calculations.unshift(
      `Top contextual priority: ${relevantRecommendation.title} (Priority ${relevantRecommendation.priorityScore}/999). Reason: ${relevantRecommendation.reason}`
    );
  }

  if (selectedChain) {
    calculations.unshift(
      `Chain "${selectedChain.name}" stock availability is ${Math.round(selectedChain.stockAvailabilityPct)}% with ${selectedChain.grossMarginPct.toFixed(1)}% gross margin.`
    );
  }

  const assumptions: string[] = [
    'Projections assume current unit staffing, procurement tier, and macro business cycle remain constant.',
    'All recommendations are strictly advisory and require explicit player action to execute.',
  ];
  if (relevantRecommendation?.chainTarget) {
    assumptions.push(
      'Contribution at risk estimates unserved modeled demand times unit margin; it excludes fixed overhead and is not guaranteed profit.'
    );
    assumptions.push(
      'Retail Shelf Fill measures retail inventory vs. capacity; Demand Coverage measures realized sales vs. customer demand.'
    );
  }

  return {
    moduleId: snapshot.moduleId,
    moduleTitle: snapshot.title,
    worldTimeLabel: snapshot.worldTimeLabel,
    selectedEntity: snapshot.selectedEntity,
    facts,
    calculations,
    assumptions,
    missingData: [...snapshot.missingData],
    recommendations,
    primaryRecommendation: relevantRecommendation,
    macroLabel: advice.macroContext.label,
    disclaimer:
      'Deterministic local analysis derived exclusively from current simulation state. Personal Savings remain strictly separated from Corporate Treasury; no external feed or auto-execution is invoked.',
  };
}
