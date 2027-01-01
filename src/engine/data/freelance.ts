import type { SectorId } from '../types';

export type FreelanceSkillId =
  | 'analytics' | 'creative' | 'operations' | 'technology'
  | 'finance' | 'research' | 'customer' | 'logistics';

export type FreelanceDifficulty = 'quick' | 'standard' | 'specialist';

export interface FreelanceOpportunityTemplate {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  category: string;
  skillId: FreelanceSkillId;
  sectorId: SectorId;
  description: string;
  difficulty: FreelanceDifficulty;
  workUnitsRequired: number;
  rewardShare: number;
}

export interface FreelanceClientProfile {
  id: string;
  name: string;
  specialization: string;
  focusSector: SectorId;
  preferredSkill: FreelanceSkillId;
  difficultyPreference: FreelanceDifficulty;
  initialBudgetShare: number;
  dailyBudgetShare: number;
}

export interface FreelanceRivalProfile {
  id: string;
  name: string;
  title: string;
  specialization: string;
  primarySkill: FreelanceSkillId;
  focusSectors: readonly SectorId[];
  startingReputation: number;
  startingProjects: number;
  seed: number;
}

export const FREELANCE_SKILL_LABELS: Record<FreelanceSkillId, string> = {
  analytics: 'Data & Analytics',
  creative: 'Creative & Content',
  operations: 'Business Operations',
  technology: 'Technology & QA',
  finance: 'Finance & Modeling',
  research: 'Research & Strategy',
  customer: 'Customer Experience',
  logistics: 'Logistics & Supply',
};

export const FREELANCE_CLIENT_PROFILES: readonly FreelanceClientProfile[] = [
  { id: 'northstar-insights', name: 'Northstar Insights', specialization: 'Market intelligence', focusSector: 'finance', preferredSkill: 'analytics', difficultyPreference: 'quick', initialBudgetShare: 0.15, dailyBudgetShare: 0.042 },
  { id: 'meridian-retail', name: 'Meridian Retail Group', specialization: 'Retail growth', focusSector: 'retail', preferredSkill: 'creative', difficultyPreference: 'standard', initialBudgetShare: 0.16, dailyBudgetShare: 0.044 },
  { id: 'atlas-supply', name: 'Atlas Supply Co.', specialization: 'Industrial operations', focusSector: 'manufacturing', preferredSkill: 'operations', difficultyPreference: 'standard', initialBudgetShare: 0.18, dailyBudgetShare: 0.048 },
  { id: 'vector-systems', name: 'Vector Systems', specialization: 'Software delivery', focusSector: 'tech', preferredSkill: 'technology', difficultyPreference: 'specialist', initialBudgetShare: 0.21, dailyBudgetShare: 0.052 },
  { id: 'crescent-advisory', name: 'Crescent Advisory', specialization: 'Financial strategy', focusSector: 'finance', preferredSkill: 'finance', difficultyPreference: 'specialist', initialBudgetShare: 0.20, dailyBudgetShare: 0.050 },
  { id: 'kindred-services', name: 'Kindred Services', specialization: 'Customer operations', focusSector: 'services', preferredSkill: 'customer', difficultyPreference: 'quick', initialBudgetShare: 0.14, dailyBudgetShare: 0.040 },
  { id: 'waypoint-logistics', name: 'Waypoint Logistics', specialization: 'Transport networks', focusSector: 'logistics', preferredSkill: 'logistics', difficultyPreference: 'standard', initialBudgetShare: 0.18, dailyBudgetShare: 0.047 },
  { id: 'horizon-strategy', name: 'Horizon Strategy', specialization: 'Corporate research', focusSector: 'professional', preferredSkill: 'research', difficultyPreference: 'specialist', initialBudgetShare: 0.22, dailyBudgetShare: 0.055 },
  { id: 'brightpath-learning', name: 'Brightpath Learning', specialization: 'Learning products', focusSector: 'education_media', preferredSkill: 'creative', difficultyPreference: 'standard', initialBudgetShare: 0.16, dailyBudgetShare: 0.043 },
  { id: 'civic-utility', name: 'Civic Utility Partners', specialization: 'Essential services', focusSector: 'utilities', preferredSkill: 'operations', difficultyPreference: 'quick', initialBudgetShare: 0.17, dailyBudgetShare: 0.045 },
] as const;

export const FREELANCE_RIVAL_PROFILES: readonly FreelanceRivalProfile[] = [
  { id: 'rival-nadia-quinn', name: 'Nadia Quinn', title: 'Data Maven', specialization: 'Analytics & finance', primarySkill: 'analytics', focusSectors: ['finance', 'professional'], startingReputation: 68, startingProjects: 24, seed: 17 },
  { id: 'rival-kaito-mori', name: 'Kaito Mori', title: 'Build Runner', specialization: 'Technology & QA', primarySkill: 'technology', focusSectors: ['tech', 'manufacturing'], startingReputation: 74, startingProjects: 31, seed: 29 },
  { id: 'rival-mira-sol', name: 'Mira Sol', title: 'Growth Studio', specialization: 'Creative & content', primarySkill: 'creative', focusSectors: ['retail', 'education_media'], startingReputation: 61, startingProjects: 19, seed: 43 },
  { id: 'rival-arjun-vale', name: 'Arjun Vale', title: 'Operations Strategist', specialization: 'Operations & logistics', primarySkill: 'operations', focusSectors: ['manufacturing', 'logistics', 'utilities'], startingReputation: 79, startingProjects: 42, seed: 61 },
  { id: 'rival-elena-cruz', name: 'Elena Cruz', title: 'Finance Architect', specialization: 'Financial modeling', primarySkill: 'finance', focusSectors: ['finance', 'realestate'], startingReputation: 83, startingProjects: 53, seed: 73 },
  { id: 'rival-noah-reed', name: 'Noah Reed', title: 'Research Analyst', specialization: 'Research & strategy', primarySkill: 'research', focusSectors: ['professional', 'healthcare', 'education_media'], startingReputation: 57, startingProjects: 16, seed: 89 },
] as const;

const FREELANCE_BASE_OPPORTUNITY_TEMPLATES: readonly FreelanceOpportunityTemplate[] = [
  {
    id: 'market-dashboard-cleanup',
    clientId: 'northstar-insights',
    clientName: 'Northstar Insights',
    title: 'Market Dashboard Cleanup',
    category: 'Data Analysis',
    skillId: 'analytics',
    sectorId: 'finance',
    description: 'Validate a compact market dataset, remove inconsistent records, and prepare a decision-ready dashboard.',
    difficulty: 'quick',
    workUnitsRequired: 1,
    rewardShare: 0.004,
  },
  {
    id: 'product-campaign-copy',
    clientId: 'meridian-retail',
    clientName: 'Meridian Retail Group',
    title: 'Product Campaign Copy',
    category: 'Content',
    skillId: 'creative',
    sectorId: 'retail',
    description: 'Prepare a focused product campaign with a clear value proposition and channel-ready copy.',
    difficulty: 'standard',
    workUnitsRequired: 2,
    rewardShare: 0.0068,
  },
  {
    id: 'inventory-flow-audit',
    clientId: 'atlas-supply',
    clientName: 'Atlas Supply Co.',
    title: 'Inventory Flow Audit',
    category: 'Operations',
    skillId: 'operations',
    sectorId: 'manufacturing',
    description: 'Identify slow-moving stock, reconcile replenishment signals, and recommend a leaner stock flow.',
    difficulty: 'standard',
    workUnitsRequired: 2,
    rewardShare: 0.0072,
  },
  {
    id: 'qa-regression-sweep',
    clientId: 'vector-systems',
    clientName: 'Vector Systems',
    title: 'Quality Assurance Sweep',
    category: 'Technology',
    skillId: 'technology',
    sectorId: 'tech',
    description: 'Review a release candidate, verify core journeys, and return a prioritized defect summary.',
    difficulty: 'specialist',
    workUnitsRequired: 3,
    rewardShare: 0.0105,
  },
  {
    id: 'cashflow-model-review',
    clientId: 'crescent-advisory',
    clientName: 'Crescent Advisory',
    title: 'Cashflow Model Review',
    category: 'Financial Modeling',
    skillId: 'finance',
    sectorId: 'finance',
    description: 'Inspect a small business cashflow model and flag assumptions that distort liquidity planning.',
    difficulty: 'specialist',
    workUnitsRequired: 3,
    rewardShare: 0.0102,
  },
  {
    id: 'customer-feedback-synthesis',
    clientId: 'kindred-services',
    clientName: 'Kindred Services',
    title: 'Customer Feedback Summary',
    category: 'Customer Experience',
    skillId: 'customer',
    sectorId: 'services',
    description: 'Turn customer comments into a concise issue map with practical service improvements.',
    difficulty: 'quick',
    workUnitsRequired: 1,
    rewardShare: 0.0043,
  },
  {
    id: 'logistics-route-plan',
    clientId: 'waypoint-logistics',
    clientName: 'Waypoint Logistics',
    title: 'Delivery Route Optimization',
    category: 'Logistics',
    skillId: 'logistics',
    sectorId: 'logistics',
    description: 'Compare a set of delivery routes and suggest a more efficient dispatch sequence.',
    difficulty: 'standard',
    workUnitsRequired: 2,
    rewardShare: 0.0074,
  },
  {
    id: 'competitor-intelligence-brief',
    clientId: 'horizon-strategy',
    clientName: 'Horizon Strategy',
    title: 'Competitor Intelligence Brief',
    category: 'Research',
    skillId: 'research',
    sectorId: 'professional',
    description: 'Summarize competitor positioning and surface two or three actionable market signals.',
    difficulty: 'specialist',
    workUnitsRequired: 3,
    rewardShare: 0.0108,
  },
  {
    id: 'learning-content-pack',
    clientId: 'brightpath-learning',
    clientName: 'Brightpath Learning',
    title: 'Learning Content Pack',
    category: 'Education Media',
    skillId: 'creative',
    sectorId: 'education_media',
    description: 'Create a short learning pack with a clear structure, examples, and a practical knowledge check.',
    difficulty: 'standard',
    workUnitsRequired: 2,
    rewardShare: 0.0069,
  },
  {
    id: 'service-process-map',
    clientId: 'civic-utility',
    clientName: 'Civic Utility Partners',
    title: 'Service Process Map',
    category: 'Process Design',
    skillId: 'operations',
    sectorId: 'utilities',
    description: 'Map a recurring service process, locate avoidable handoffs, and propose a simpler workflow.',
    difficulty: 'quick',
    workUnitsRequired: 1,
    rewardShare: 0.0045,
  },
 ] as const;

const FREELANCE_PROJECT_DELIVERABLES = [
  { id: 'market-entry', label: 'Market-entry Roadmap', detail: 'map customer segments, entry barriers, and a staged launch plan', multiplier: 0.78 },
  { id: 'efficiency-sprint', label: 'Efficiency Sprint', detail: 'identify avoidable cost, bottlenecks, and measurable process improvements', multiplier: 0.84 },
  { id: 'retention-program', label: 'Customer Retention Program', detail: 'prioritize retention drivers and define practical customer-success actions', multiplier: 0.9 },
  { id: 'data-quality', label: 'Data Quality Review', detail: 'audit source quality, validation rules, and reporting reliability', multiplier: 0.88 },
  { id: 'pricing-model', label: 'Pricing Strategy Model', detail: 'evaluate pricing assumptions, customer value, and margin scenarios', multiplier: 1.12 },
  { id: 'brand-launch', label: 'Brand Launch Campaign', detail: 'prepare positioning, campaign assets, and channel execution guidance', multiplier: 1.08 },
  { id: 'automation-blueprint', label: 'Automation Blueprint', detail: 'map repeatable workflows and prioritize automation opportunities', multiplier: 1.2 },
  { id: 'financial-forecast', label: 'Financial Forecast Package', detail: 'build forecast assumptions, sensitivity cases, and cash-flow checkpoints', multiplier: 1.32 },
  { id: 'supplier-audit', label: 'Supplier Performance Audit', detail: 'review supplier reliability, procurement exposure, and service levels', multiplier: 1.08 },
  { id: 'growth-experiment', label: 'Product Growth Experiment', detail: 'design a measurable experiment with clear success and stop criteria', multiplier: 1.16 },
  { id: 'compliance-readiness', label: 'Compliance Readiness Review', detail: 'organize control evidence, identify gaps, and propose remediation priorities', multiplier: 1.24 },
  { id: 'digital-transformation', label: 'Digital Transformation Plan', detail: 'sequence systems, data, and operating-model improvements into delivery phases', multiplier: 1.42 },
  { id: 'portfolio-analysis', label: 'Portfolio Performance Analysis', detail: 'compare performance drivers and recommend resource allocation priorities', multiplier: 1.36 },
  { id: 'workforce-planning', label: 'Workforce Planning Model', detail: 'estimate capacity needs, role coverage, and workforce utilization scenarios', multiplier: 1.18 },
  { id: 'regional-expansion', label: 'Regional Expansion Study', detail: 'compare regional demand, operating constraints, and launch readiness', multiplier: 1.48 },
  { id: 'service-recovery', label: 'Service Quality Recovery', detail: 'trace recurring service failures and develop a prioritized recovery plan', multiplier: 1.02 },
  { id: 'demand-forecast', label: 'Demand Forecast Model', detail: 'translate market signals into practical demand and capacity scenarios', multiplier: 1.28 },
  { id: 'investment-brief', label: 'Strategic Investment Brief', detail: 'assess investment assumptions, exposure, and long-horizon value drivers', multiplier: 1.55 },
  { id: 'enterprise-integration', label: 'Enterprise Integration Review', detail: 'review cross-team dependencies, integration risks, and control boundaries', multiplier: 1.62 },
  { id: 'executive-decision', label: 'Executive Decision Pack', detail: 'synthesize evidence into an executive-ready recommendation and decision record', multiplier: 1.7 },
] as const;

const FREELANCE_PROJECT_SCOPES = [
  { id: 'micro', label: 'Micro Scope', multiplier: 0.55 },
  { id: 'starter', label: 'Starter Scope', multiplier: 0.72 },
  { id: 'compact', label: 'Compact Scope', multiplier: 0.88 },
  { id: 'focused', label: 'Focused Scope', multiplier: 1.0 },
  { id: 'team', label: 'Team Scope', multiplier: 1.18 },
  { id: 'growth', label: 'Growth Scope', multiplier: 1.42 },
  { id: 'advanced', label: 'Advanced Scope', multiplier: 1.72 },
  { id: 'multi-team', label: 'Multi-team Scope', multiplier: 2.08 },
  { id: 'enterprise', label: 'Enterprise Scope', multiplier: 2.5 },
  { id: 'strategic', label: 'Strategic Scope', multiplier: 3.0 },
  { id: 'flagship', label: 'Flagship Scope', multiplier: 3.65 },
  { id: 'global', label: 'Global Scope', multiplier: 4.4 },
] as const;

function buildGeneratedFreelanceProjects(): FreelanceOpportunityTemplate[] {
  return FREELANCE_BASE_OPPORTUNITY_TEMPLATES.flatMap((base) =>
    FREELANCE_PROJECT_DELIVERABLES.flatMap((deliverable) =>
      FREELANCE_PROJECT_SCOPES.map((scope, scopeIndex) => {
        const difficulty: FreelanceDifficulty =
          scopeIndex >= 8 || base.difficulty === 'specialist'
            ? 'specialist'
            : scopeIndex >= 4 || base.difficulty === 'standard'
              ? 'standard'
              : 'quick';
        const workUnitsRequired = Math.min(
          5,
          Math.max(base.workUnitsRequired, 1 + Math.floor(scopeIndex / 2.4))
        );
        return {
          ...base,
          id: `${base.id}--${deliverable.id}--${scope.id}`,
          title: `${base.title}: ${deliverable.label} · ${scope.label}`,
          description: `${base.description} Scope: ${scope.label.toLowerCase()}. Deliverable: ${deliverable.detail}.`,
          difficulty,
          workUnitsRequired,
          rewardShare: Number((base.rewardShare * deliverable.multiplier * scope.multiplier).toFixed(8)),
        };
      })
    )
  );
}

export const FREELANCE_OPPORTUNITY_TEMPLATES: readonly FreelanceOpportunityTemplate[] = [
  ...FREELANCE_BASE_OPPORTUNITY_TEMPLATES,
  ...buildGeneratedFreelanceProjects(),
];

export const FREELANCE_MARKET_POLICY = {
  /** Five offers are visible at once; live inventory holds one per client plus one sponsored micro-project. */
  opportunitiesPerPage: 5,
  opportunitiesPerBoard: FREELANCE_CLIENT_PROFILES.length + 1,
  inventoryVersion: 2,
  clientBudgetCapMultiplier: 2.5,
  marketReserveInitialShare: 0.12,
  marketReserveCapShare: 0.36,
  marketReserveDailyRefillShare: 0.045,
  marketReserveMaximumProjectShare: 0.0065,
  inactiveAutoPauseDays: 4,
  completedTemplateCooldownDays: 7,
  boardMix: {
    gold: 1,
    quick: 4,
    standard: 3,
    specialist: 2,
  },
  /** Baseline commission retained for legacy offers, contracts, and payout records. */
  platformFeeRate: 0.05,
  platformFeeTiers: [
    { minimumCompletedProjects: 0, rate: 0.05 },
    { minimumCompletedProjects: 5, rate: 0.045 },
    { minimumCompletedProjects: 15, rate: 0.04 },
    { minimumCompletedProjects: 35, rate: 0.035 },
    { minimumCompletedProjects: 75, rate: 0.03 },
  ],
  pricingVersion: 2,
  projectVolumePriceBonusPerDoubling: 0.045,
  maximumProjectVolumePriceBonus: 0.30,
  reputationProjectPriceBonusPerPoint: 0.001,
  maximumReputationProjectPriceBonus: 0.10,
  maximumContracts: 100,
  maximumLedgerEntries: 100,
  maximumPortfolioEntries: 50,
  skillXpPerWorkUnit: 35,
  baseActiveContractSlots: 2,
  reputationTierTwo: 25,
  reputationTierTwoSlots: 4,
  reputationTierThree: 60,
  reputationTierThreeSlots: 6,
  reputationTierFour: 85,
  reputationTierFourSlots: 8,
  onTimeBonusRate: 0.04,
  minimumQualityScore: 72,
  minimumClientTrustForRepeat: 58,
  maximumClientTrust: 100,
  escrowReserveRate: 1.04,
  goldProjectMinimumRewardShare: 0.035,
} as const;
