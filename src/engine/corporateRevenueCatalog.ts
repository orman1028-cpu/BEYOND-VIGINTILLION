import { add, fromNumber, gt, mulScalar, sub, ZERO, type BigNum } from './bigNum';
import type {
  EconomicSummary,
  GameState,
  ParallelRevenueAccountingBucket,
  ParallelRevenueModel,
  SectorId,
} from './types';

export const PLAYER_HOLDING_ENTITY_ID = 'player-holding';

export function isHoldingFoundationTarget(businessId: string): boolean {
  return businessId === PLAYER_HOLDING_ENTITY_ID;
}

export interface ParallelRevenueModelTerms {
  model: ParallelRevenueModel;
  revenueShare: number;
  operatingCostShare: number;
  launchCostShare: number;
  durationSeconds: number;
  requiresCompletedResearch?: boolean;
}

const CATALOG_WORLD_DAY_SECONDS = 86_400;

export const PARALLEL_REVENUE_MODEL_TERMS: Readonly<Record<ParallelRevenueModel, ParallelRevenueModelTerms>> = {
  SERVICE_CONTRACT: {
    model: 'SERVICE_CONTRACT', revenueShare: 0.03, operatingCostShare: 0.65,
    launchCostShare: 0.01, durationSeconds: 30 * CATALOG_WORLD_DAY_SECONDS,
  },
  DISTRIBUTION_PARTNERSHIP: {
    model: 'DISTRIBUTION_PARTNERSHIP', revenueShare: 0.05, operatingCostShare: 0.80,
    launchCostShare: 0.02, durationSeconds: 30 * CATALOG_WORLD_DAY_SECONDS,
  },
  ASSET_LEASING: {
    model: 'ASSET_LEASING', revenueShare: 0.02, operatingCostShare: 0.25,
    launchCostShare: 0.01, durationSeconds: 90 * CATALOG_WORLD_DAY_SECONDS,
  },
  IP_LICENSING: {
    model: 'IP_LICENSING', revenueShare: 0.04, operatingCostShare: 0.30,
    launchCostShare: 0.015, durationSeconds: 60 * CATALOG_WORLD_DAY_SECONDS,
    requiresCompletedResearch: true,
  },
};

export interface HoldingEconomicBaseContext {
  clickIncome: BigNum;
  autoClickIncomePerSec: BigNum;
  investmentIncomePerSec: BigNum;
  benchmarkInterestRatePct: number;
}

function toHoldingBaseContext(summaryOrCtx: EconomicSummary | HoldingEconomicBaseContext): HoldingEconomicBaseContext {
  if ('businessEnvironment' in summaryOrCtx) {
    return {
      clickIncome: summaryOrCtx.clickIncome,
      autoClickIncomePerSec: summaryOrCtx.autoClickIncomePerSec,
      investmentIncomePerSec: summaryOrCtx.finance.investmentIncomePerSec,
      benchmarkInterestRatePct: summaryOrCtx.businessEnvironment.benchmarkInterestRatePct,
    };
  }
  return summaryOrCtx;
}

/**
 * Computes real pre-company Holding Economic Base revenue/sec strictly from
 * live player economic telemetry (Wealth Core throughput, auto-clicker, treasury/cash liquidity desk,
 * career progression, completed freelance contracts, active creator channels, and deployed upgrades/R&D).
 */
export function computeHoldingEconomicBasePerSec(
  state: GameState,
  summaryOrCtx: EconomicSummary | HoldingEconomicBaseContext
): BigNum {
  const ctx = toHoldingBaseContext(summaryOrCtx);
  const clickCapacity = mulScalar(ctx.clickIncome, 12);
  const autoCore = mulScalar(ctx.autoClickIncomePerSec, 2.5);
  const cashYield = gt(state.cash, ZERO)
    ? mulScalar(
        state.cash,
        Math.max(0.000014, ((ctx.benchmarkInterestRatePct / 100) / 86_400) * 120)
      )
    : ZERO;
  const treasuryYield = add(mulScalar(ctx.investmentIncomePerSec, 2.0), cashYield);
  const careerBase = state.career?.level
    ? fromNumber(Math.max(0, state.career.level) * 1.5)
    : ZERO;
  const freelanceBase = state.freelanceMarket?.totalProjectsCompleted
    ? fromNumber(Math.max(0, state.freelanceMarket.totalProjectsCompleted) * 2.5)
    : ZERO;
  const creatorBase = state.creatorEconomy?.accounts
    ? fromNumber(
        Object.values(state.creatorEconomy.accounts).reduce((sum, account) => {
          if (!account || !account.created) return sum;
          return sum + Math.max(1.5, account.earningsRateUsdPerSec * 1.5);
        }, 0)
      )
    : ZERO;

  const rawBase = add(
    add(add(clickCapacity, autoCore), treasuryYield),
    add(add(careerBase, freelanceBase), creatorBase)
  );
  const ipLeverageMult =
    1 +
    (state.upgrades?.length ?? 0) * 0.12 +
    (state.research.completedResearch?.length ?? 0) * 0.25;

  return mulScalar(rawBase, ipLeverageMult);
}

export type CorporateRevenueGroupTier = 'MAIN' | 'SPECIAL';

export type CorporateRevenueGroupId =
  // 6 Main Economic Groups (6 categories)
  | 'core_operations'
  | 'recurring_subscriptions'
  | 'asset_ip_monetization'
  | 'network_partnerships'
  | 'financial_treasury'
  | 'autonomous_intelligence'
  // 10 Special Revenue Groups (10 categories / Sector Revenue Modules)
  | 'restaurant_culinary'
  | 'entertainment_gaming'
  | 'retail_omnichannel'
  | 'industrial_oem_manufacturing'
  | 'logistics_freight_network'
  | 'real_estate_hospitality_lease'
  | 'energy_grid_circular'
  | 'digital_cloud_ai'
  | 'healthcare_pharma_licensing'
  | 'aerospace_orbital_frontier';

export interface CorporateRevenueGroupDef {
  id: CorporateRevenueGroupId;
  code: string;
  tier: CorporateRevenueGroupTier;
  category: string;
  name: string;
  description: string;
  preferredModel: ParallelRevenueModel;
  accountingBucket: ParallelRevenueAccountingBucket;
  financialCostShare: number; // fraction of gross revenue charged as Financial Expenses (separately from OpEx)
  subModules: readonly string[];
  targetSectors: readonly SectorId[] | 'ALL';
  preferredBusinessIds?: readonly string[];
  holdingStageEligible?: boolean;
  requiresCompletedResearch?: boolean;
  requiresTreasuryInvestments?: boolean;
}

export const CORPORATE_REVENUE_GROUPS: ReadonlyArray<CorporateRevenueGroupDef> = [
  // ======================== 6 MAIN ECONOMIC GROUPS ========================
  {
    id: 'core_operations',
    code: 'M1',
    tier: 'MAIN',
    category: 'Core Operations',
    name: 'Core Revenue Engine',
    description: 'Auxiliary managed services, rush capacity SLAs, and commercial add-ons scaling from Holding & operating entities.',
    preferredModel: 'SERVICE_CONTRACT',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.0,
    subModules: ['Managed Service Contracts', 'Commercial Add-Ons', 'Priority SLA Tiers'],
    targetSectors: 'ALL',
    holdingStageEligible: true,
  },
  {
    id: 'recurring_subscriptions',
    code: 'M2',
    tier: 'MAIN',
    category: 'Recurring Revenue',
    name: 'Subscriptions & Retainers',
    description: 'Contracted memberships, maintenance retainers, and recurring subscription tiers stabilizing cash flow.',
    preferredModel: 'SERVICE_CONTRACT',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.01,
    subModules: ['Monthly Subscriptions', 'Corporate Retainers', 'Loyalty Memberships'],
    targetSectors: 'ALL',
    holdingStageEligible: true,
  },
  {
    id: 'asset_ip_monetization',
    code: 'M3',
    tier: 'MAIN',
    category: 'Asset & IP Monetization',
    name: 'Leasing, Licensing & Royalties',
    description: 'Monetizes underutilized facilities, equipment capacity, brand trademarks, and proprietary IP.',
    preferredModel: 'ASSET_LEASING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.02,
    subModules: ['Facility Leasing', 'Equipment Rental', 'Brand & IP Royalties'],
    targetSectors: 'ALL',
    holdingStageEligible: true,
  },
  {
    id: 'network_partnerships',
    code: 'M4',
    tier: 'MAIN',
    category: 'Network & Partnership',
    name: 'Marketplace, Franchise & Channel',
    description: 'Channel distribution partnerships, partner marketplaces, and franchise territory agreements.',
    preferredModel: 'DISTRIBUTION_PARTNERSHIP',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.015,
    subModules: ['Distribution Partnerships', 'Franchise Fees', 'Marketplace Take-Rate'],
    targetSectors: 'ALL',
    holdingStageEligible: true,
  },
  {
    id: 'financial_treasury',
    code: 'M5',
    tier: 'MAIN',
    category: 'Financial Revenue',
    name: 'Treasury, Yield & Credit Spread',
    description: 'Treasury yield enhancement, structured credit arrangement spreads, and sovereign liquidity returns classified as Non-Operating.',
    preferredModel: 'ASSET_LEASING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.08,
    subModules: ['Treasury Interest Spread', 'Dividend Sweep', 'Syndicate Arrangement Fees'],
    targetSectors: ['finance', 'realestate', 'tech', 'food', 'retail'],
    preferredBusinessIds: ['banking', 'insurance', 'investment_management', 'asset_management', 'global_financial_corp', 'pension_fund'],
    holdingStageEligible: true,
  },
  {
    id: 'autonomous_intelligence',
    code: 'M6',
    tier: 'MAIN',
    category: 'Corporate Revenue Intelligence',
    name: 'Autonomous Portfolio Optimization',
    description: 'Continuous cross-sector pricing telemetry, patent licensing intelligence, and automated opportunity orchestration.',
    preferredModel: 'IP_LICENSING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.03,
    subModules: ['Pricing Telemetry', 'Patent Out-Licensing', 'Autonomous Balancing'],
    targetSectors: 'ALL',
    holdingStageEligible: true,
    requiresCompletedResearch: true,
  },

  // ======================== 10 SPECIAL REVENUE GROUPS ========================
  {
    id: 'restaurant_culinary',
    code: 'S1',
    tier: 'SPECIAL',
    category: 'Food & Hospitality Module',
    name: 'Restaurant Revenue Module',
    description: 'Sectoral food-service revenue architecture mapping structural streams strictly to owned Food & Beverage capacity.',
    preferredModel: 'DISTRIBUTION_PARTNERSHIP',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.015,
    subModules: [
      'Catering',
      'Delivery Logistics',
      'Franchising',
      'Brand Royalty',
      'Food Product Licensing',
      'Facility Leasing',
    ],
    targetSectors: ['food'],
    preferredBusinessIds: ['restaurant', 'coffee_shop', 'fast_food_chain', 'bakery', 'hotel_restaurant', 'cloud_kitchen'],
  },
  {
    id: 'entertainment_gaming',
    code: 'S2',
    tier: 'SPECIAL',
    category: 'Entertainment & Gaming Module',
    name: 'Entertainment, Media & Gaming Module',
    description: 'Structural live-entertainment, creator, and gaming monetization mapped to owned Education, Media & Culture companies.',
    preferredModel: 'DISTRIBUTION_PARTNERSHIP',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.02,
    subModules: [
      'Broadcast Rights',
      'Sponsorships',
      'In-Stream Advertising',
      'Content Licensing',
      'Merchandise',
      'Event Ticketing',
      'VIP Hospitality',
      'Digital Streaming',
    ],
    targetSectors: ['education_media', 'services'],
    preferredBusinessIds: ['creator_studio', 'live_events_mice', 'subscription_media', 'travel_agency_ota'],
  },
  {
    id: 'retail_omnichannel',
    code: 'S3',
    tier: 'SPECIAL',
    category: 'Retail & Commerce Module',
    name: 'Retail & Omnichannel Commerce',
    description: 'Private-label shelf fees, extended protection plans, click-and-collect hubs, and supplier rebates.',
    preferredModel: 'DISTRIBUTION_PARTNERSHIP',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.01,
    subModules: ['Private-Label Goods', 'Slotting & Shelf Fees', 'Extended Warranties', 'Omnichannel Pickup'],
    targetSectors: ['retail'],
    preferredBusinessIds: ['convenience_store', 'supermarket', 'department_store', 'ecommerce', 'auto_dealership', 'franchise_network'],
  },
  {
    id: 'industrial_oem_manufacturing',
    code: 'S4',
    tier: 'SPECIAL',
    category: 'Industrial OEM Module',
    name: 'Contract Manufacturing & Byproducts',
    description: 'White-label toll manufacturing, spare-parts aftermarket retainers, and circular scrap recovery.',
    preferredModel: 'SERVICE_CONTRACT',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.015,
    subModules: ['Toll Manufacturing', 'Aftermarket Parts', 'Byproduct Recovery'],
    targetSectors: ['manufacturing'],
    preferredBusinessIds: ['food_factory', 'food_manufacturing', 'textile_factory', 'electronics_factory', 'automotive_manufacturing', 'heavy_industry', 'industrial_automation', 'pharma_plant', 'shipyard_maritime'],
  },
  {
    id: 'logistics_freight_network',
    code: 'S5',
    tier: 'SPECIAL',
    category: 'Logistics & Trade Module',
    name: 'Freight Backhaul & Cold-Chain Hubs',
    description: 'Empty-lane backhaul contracts, bonded warehousing, and customs documentation brokerage.',
    preferredModel: 'SERVICE_CONTRACT',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.02,
    subModules: ['Backhaul Monetization', 'Bonded Warehousing', 'Customs Brokerage'],
    targetSectors: ['logistics'],
    preferredBusinessIds: ['delivery_company', 'warehouse', 'trucking_company', 'shipping_company', 'airline', 'global_logistics_network', 'freight_forwarder', 'cruise_line'],
  },
  {
    id: 'real_estate_hospitality_lease',
    code: 'S6',
    tier: 'SPECIAL',
    category: 'Real Estate Yield Module',
    name: 'Commercial Leases & Event Spaces',
    description: 'Anchor tenant escalation clauses, flexible co-working floors, signage rights, and parking yield.',
    preferredModel: 'ASSET_LEASING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.04,
    subModules: ['Anchor Lease Escalation', 'Flexible Space Rental', 'Signage & Naming Rights'],
    targetSectors: ['realestate'],
    preferredBusinessIds: ['residential_property', 'apartment_complex', 'commercial_building', 'shopping_mall', 'industrial_estate', 'mega_infrastructure', 'property_brokerage'],
  },
  {
    id: 'energy_grid_circular',
    code: 'S7',
    tier: 'SPECIAL',
    category: 'Energy & Circularity Module',
    name: 'Grid Balancing, PPA & Carbon Credits',
    description: 'Long-term power purchase agreements, peak grid frequency services, and circular mineral recovery credits.',
    preferredModel: 'SERVICE_CONTRACT',
    accountingBucket: 'OPERATING',
    financialCostShare: 0.025,
    subModules: ['Corporate PPAs', 'Peak Grid Balancing', 'Carbon & Circular Credits'],
    targetSectors: ['energy', 'utilities'],
    preferredBusinessIds: ['power_plant', 'solar_energy', 'wind_energy', 'energy_distribution', 'mining', 'advanced_energy_infra', 'clean_water_utility', 'wastewater_ipal', 'waste_recycling', 'land_remediation'],
  },
  {
    id: 'digital_cloud_ai',
    code: 'S8',
    tier: 'SPECIAL',
    category: 'Cloud & AI Platform Module',
    name: 'API Usage, Compute & White-Label AI',
    description: 'Metered API calls, idle GPU/compute leasing, and enterprise model licensing built on owned tech assets.',
    preferredModel: 'IP_LICENSING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.02,
    subModules: ['API Metering', 'Compute Cluster Leasing', 'White-Label AI Licensing'],
    targetSectors: ['tech'],
    preferredBusinessIds: ['software_company', 'saas_platform', 'cloud_computing', 'data_center', 'artificial_intelligence', 'quantum_computing', 'custom_dev_studio', 'vertical_marketplace', 'global_marketplace'],
    requiresCompletedResearch: true,
  },
  {
    id: 'healthcare_pharma_licensing',
    code: 'S9',
    tier: 'SPECIAL',
    category: 'Healthcare & Pharma IP Module',
    name: 'Clinical Trials & Therapeutics Licensing',
    description: 'Contract diagnostic lab testing, clinical trial partnerships, and out-licensed medical formulations.',
    preferredModel: 'IP_LICENSING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.025,
    subModules: ['Diagnostic Lab Networks', 'Clinical Trial Contracts', 'Pharma Patent Royalties'],
    targetSectors: ['healthcare', 'professional'],
    preferredBusinessIds: ['clinic', 'hospital', 'pharmaceutical_company', 'medical_laboratory', 'scientific_rd_lab', 'engineering_services'],
    requiresCompletedResearch: true,
  },
  {
    id: 'aerospace_orbital_frontier',
    code: 'S10',
    tier: 'SPECIAL',
    category: 'Aerospace & Frontier Biotech Module',
    name: 'Payload Rideshare & Orbital Telemetry',
    description: 'Secondary satellite payload rideshares, orbital telemetry feeds, and microgravity bio-foundry licensing.',
    preferredModel: 'IP_LICENSING',
    accountingBucket: 'NON_OPERATING',
    financialCostShare: 0.03,
    subModules: ['Payload Rideshare', 'Orbital Telemetry Feeds', 'Microgravity Bio-Foundry IP'],
    targetSectors: ['aerospace', 'frontier_biotech'],
    preferredBusinessIds: ['aerospace_manufacturing', 'satellite_company', 'space_launch_company', 'orbital_infrastructure', 'space_logistics', 'interplanetary_infrastructure', 'biotechnology', 'advanced_research_center'],
    requiresCompletedResearch: true,
  },
];

export const CORPORATE_REVENUE_GROUP_MAP: Readonly<Record<CorporateRevenueGroupId, CorporateRevenueGroupDef>> =
  CORPORATE_REVENUE_GROUPS.reduce(
    (acc, group) => {
      acc[group.id] = group;
      return acc;
    },
    {} as Record<CorporateRevenueGroupId, CorporateRevenueGroupDef>
  );

export function getCorporateRevenueGroup(groupId?: string): CorporateRevenueGroupDef | undefined {
  if (!groupId) return undefined;
  return CORPORATE_REVENUE_GROUP_MAP[groupId as CorporateRevenueGroupId];
}

export function resolveDefaultGroupForLaunch(
  businessId: string,
  sectorId: SectorId | 'holding',
  model: ParallelRevenueModel
): CorporateRevenueGroupDef {
  if (!isHoldingFoundationTarget(businessId) && sectorId !== 'holding') {
    const sectorSpecial = CORPORATE_REVENUE_GROUPS.find(
      (g) =>
        g.tier === 'SPECIAL' &&
        (g.preferredBusinessIds?.includes(businessId) ||
          (g.targetSectors !== 'ALL' && g.targetSectors.includes(sectorId)))
    );
    if (sectorSpecial && sectorSpecial.preferredModel === model) {
      return sectorSpecial;
    }
  }
  const exactMain = CORPORATE_REVENUE_GROUPS.find(
    (g) => g.tier === 'MAIN' && g.preferredModel === model
  );
  return exactMain ?? CORPORATE_REVENUE_GROUPS[0];
}

export type GroupActivationStatus =
  | 'ACTIVE'
  | 'ELIGIBLE'
  | 'REQUIRES_BUSINESS'
  | 'REQUIRES_RESEARCH'
  | 'REGULATORY_HOLD'
  | 'CAPACITY_FULL'
  | 'LOCKED';

export interface EvaluatedCorporateRevenueGroup {
  group: CorporateRevenueGroupDef;
  status: GroupActivationStatus;
  activeStreamCount: number;
  matchingBusinessIds: string[];
  recommendedBusinessId: string | null;
  blockedReason: string | null;
}

export function evaluateCorporateRevenueGroups(
  state: GameState,
  summary: EconomicSummary,
  entitled: boolean
): EvaluatedCorporateRevenueGroup[] {
  const streams = state.parallelOperations?.streams ?? [];
  const hasResearch = (state.research.completedResearch?.length ?? 0) >= 1;
  const parentEntity =
    state.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity' && e.isActive) ??
    state.corporateRegistry.entities.find((e) => e.isActive);
  const sanctionsBlocked =
    !parentEntity ||
    parentEntity.functionalCurrency.toUpperCase() !== 'USD' ||
    parentEntity.sanctionsStatus === 'listed' ||
    parentEntity.sanctionsStatus === 'potential_match' ||
    state.corporateRegistry.sanctionsScreening?.blockedPartyIds?.includes(parentEntity.id);

  const profitableOwned = Object.entries(state.businesses)
    .filter(([bizId, b]) => {
      const m = summary.businesses[bizId];
      return b.owned > 0 && !!m && gt(m.revenuePerSec, ZERO) && gt(m.netIncomePerSec, ZERO);
    })
    .map(([bizId]) => bizId);
  const hasHoldingBase = gt(computeHoldingEconomicBasePerSec(state, summary), ZERO);

  return CORPORATE_REVENUE_GROUPS.map((group) => {
    const activeForGroup = streams.filter(
      (s) => s.status === 'ACTIVE' && s.groupId === group.id
    );

    const matchingOwnedIds = profitableOwned.filter((bizId) => {
      if (group.preferredBusinessIds && group.preferredBusinessIds.length > 0) {
        if (group.preferredBusinessIds.includes(bizId)) return true;
      }
      const sectorId = summary.businesses[bizId]?.def.sectorId;
      if (!sectorId) return false;
      if (group.targetSectors === 'ALL') return true;
      return group.targetSectors.includes(sectorId);
    });

    const matchingBusinessIds =
      group.holdingStageEligible && hasHoldingBase
        ? [PLAYER_HOLDING_ENTITY_ID, ...matchingOwnedIds]
        : matchingOwnedIds;

    if (!entitled) {
      return {
        group,
        status: 'LOCKED',
        activeStreamCount: 0,
        matchingBusinessIds,
        recommendedBusinessId: matchingBusinessIds[0] ?? null,
        blockedReason: 'Requires Corporate Revenue & Economics Engine license',
      };
    }

    if (activeForGroup.length > 0) {
      return {
        group,
        status: 'ACTIVE',
        activeStreamCount: activeForGroup.length,
        matchingBusinessIds,
        recommendedBusinessId: matchingBusinessIds[0] ?? null,
        blockedReason: null,
      };
    }

    if (sanctionsBlocked) {
      return {
        group,
        status: 'REGULATORY_HOLD',
        activeStreamCount: 0,
        matchingBusinessIds,
        recommendedBusinessId: matchingBusinessIds[0] ?? null,
        blockedReason: 'Requires active compliant USD parent entity',
      };
    }

    if (group.requiresCompletedResearch && !hasResearch) {
      return {
        group,
        status: 'REQUIRES_RESEARCH',
        activeStreamCount: 0,
        matchingBusinessIds,
        recommendedBusinessId: matchingBusinessIds[0] ?? null,
        blockedReason: 'Requires at least 1 completed R&D project',
      };
    }

    if (matchingBusinessIds.length === 0) {
      return {
        group,
        status: 'REQUIRES_BUSINESS',
        activeStreamCount: 0,
        matchingBusinessIds,
        recommendedBusinessId: null,
        blockedReason:
          group.targetSectors === 'ALL'
            ? 'Requires active economic base or operating business'
            : `Sector expansion stage: auto-activates with ${group.targetSectors.join(' / ')} company`,
      };
    }

    return {
      group,
      status: 'ELIGIBLE',
      activeStreamCount: 0,
      matchingBusinessIds,
      recommendedBusinessId: matchingBusinessIds[0] ?? null,
      blockedReason: null,
    };
  });
}

export interface ParallelLiveRatesContext extends HoldingEconomicBaseContext {
  businesses: EconomicSummary['businesses'];
}

export interface ParallelOperationsLiveRates {
  revenuePerSec: BigNum;
  operatingRevenuePerSec: BigNum;
  nonOperatingRevenuePerSec: BigNum;
  operatingCostPerSec: BigNum;
  financialCostPerSec: BigNum;
  expensesPerSec: BigNum;
  netIncomePerSec: BigNum;
}

const ZERO_LIVE_RATES: ParallelOperationsLiveRates = {
  revenuePerSec: ZERO,
  operatingRevenuePerSec: ZERO,
  nonOperatingRevenuePerSec: ZERO,
  operatingCostPerSec: ZERO,
  financialCostPerSec: ZERO,
  expensesPerSec: ZERO,
  netIncomePerSec: ZERO,
};

function hasCatalogEntitlement(state: GameState): boolean {
  return (state.shop?.inventory ?? []).some(
    (item) =>
      item.productId === 'corporate-revenue-economics-engine' &&
      item.kind === 'entitlement' &&
      item.status === 'OWNED' &&
      item.entitlement?.effectId === 'corporate.revenue_engine' &&
      item.entitlement?.productVersion === 1 &&
      item.entitlement?.scope === 'PLAYER' &&
      item.entitlement?.license === 'PERMANENT'
  );
}

/**
 * Pure single-source-of-truth aggregator for live active Parallel Operations /
 * Corporate Revenue & Economics Engine rates (per second).
 * Safely invoked by computeEconomy() without creating circular imports.
 */
export function computeParallelOperationsLiveRates(
  state: GameState,
  ctx: ParallelLiveRatesContext
): ParallelOperationsLiveRates {
  const operations = state.parallelOperations;
  if (!operations || operations.streams.length === 0 || !hasCatalogEntitlement(state)) {
    return ZERO_LIVE_RATES;
  }

  const parentEntity =
    state.corporateRegistry.entities.find((e) => e.id === 'player-parent-entity' && e.isActive) ??
    state.corporateRegistry.entities.find((e) => e.isActive);
  if (
    !parentEntity ||
    parentEntity.functionalCurrency.toUpperCase() !== 'USD' ||
    parentEntity.sanctionsStatus === 'listed' ||
    parentEntity.sanctionsStatus === 'potential_match' ||
    state.corporateRegistry.sanctionsScreening?.blockedPartyIds?.includes(parentEntity.id)
  ) {
    return ZERO_LIVE_RATES;
  }

  const now = Math.max(0, state.worldTime?.elapsedSeconds ?? 0);
  let holdingBase: BigNum | null | undefined;
  let revenuePerSec = ZERO;
  let operatingRevenuePerSec = ZERO;
  let nonOperatingRevenuePerSec = ZERO;
  let operatingCostPerSec = ZERO;
  let financialCostPerSec = ZERO;

  for (const stream of operations.streams) {
    if (stream.status !== 'ACTIVE' || stream.expiresAtWorldSeconds <= now) continue;

    let baseRevPerSec: BigNum | null = null;
    if (isHoldingFoundationTarget(stream.businessId)) {
      if (holdingBase === undefined) {
        const computed = computeHoldingEconomicBasePerSec(state, ctx);
        holdingBase = gt(computed, ZERO) ? computed : null;
      }
      baseRevPerSec = holdingBase;
    } else if (state.businesses[stream.businessId]?.owned > 0) {
      const bm = ctx.businesses[stream.businessId];
      if (bm && gt(bm.revenuePerSec, ZERO) && gt(bm.netIncomePerSec, ZERO)) {
        baseRevPerSec = bm.revenuePerSec;
      }
    }
    if (!baseRevPerSec) continue;

    const terms = PARALLEL_REVENUE_MODEL_TERMS[stream.model];
    if (!terms) continue;
    const group = getCorporateRevenueGroup(stream.groupId);
    const bucket: ParallelRevenueAccountingBucket =
      stream.accountingBucket ??
      group?.accountingBucket ??
      (stream.model === 'ASSET_LEASING' || stream.model === 'IP_LICENSING' ? 'NON_OPERATING' : 'OPERATING');
    const financialCostShare = group ? group.financialCostShare : 0;

    const gross = mulScalar(baseRevPerSec, terms.revenueShare);
    const opCost = mulScalar(gross, terms.operatingCostShare);
    const finCost = financialCostShare > 0 ? mulScalar(gross, financialCostShare) : ZERO;

    revenuePerSec = add(revenuePerSec, gross);
    if (bucket === 'NON_OPERATING') {
      nonOperatingRevenuePerSec = add(nonOperatingRevenuePerSec, gross);
    } else {
      operatingRevenuePerSec = add(operatingRevenuePerSec, gross);
    }
    operatingCostPerSec = add(operatingCostPerSec, opCost);
    financialCostPerSec = add(financialCostPerSec, finCost);
  }

  const expensesPerSec = add(operatingCostPerSec, financialCostPerSec);
  const netIncomePerSec = sub(revenuePerSec, expensesPerSec);
  return {
    revenuePerSec,
    operatingRevenuePerSec,
    nonOperatingRevenuePerSec,
    operatingCostPerSec,
    financialCostPerSec,
    expensesPerSec,
    netIncomePerSec,
  };
}

