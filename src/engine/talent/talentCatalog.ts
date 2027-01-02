import { NPC_POPULATION } from '../npc/population';
import type { NpcCategoryId } from '../npc/socialTypes';
import type {
  CanonicalTalentTierDef,
  CanonicalTalentTierId,
  CapabilityKey,
  CapabilityProfile,
  DevelopmentPotentialProfile,
  ReputationProfile,
  SpecializationTrack,
  TalentBannerDefinition,
  TalentMasterProfile,
} from './talentTypes';
import { PERSONALITY_TRAITS, PROFESSIONAL_TRAITS, areTraitsCompatible } from './traitLibrary';

/**
 * Exact canonical 8-Tier "Talent Tier" distribution for the 500 unique Talents.
 * Nomenclature: strictly "Talent Tier" (NOT "HR Maturity Tier").
 * Whole USD only.
 */
export const CANONICAL_TALENT_TIERS: readonly CanonicalTalentTierDef[] = [
  { id: 'emerging', rank: 1, numeral: 'I', name: 'Emerging', targetCount: 180, baseProbabilityPct: 36, recruitmentFeeUsd: 2_500, salaryBaseAnnualUsd: 42_000, color: '#A1A1AA', summary: 'Foundational operators with focused upside and accessible entry cost.' },
  { id: 'skilled', rank: 2, numeral: 'II', name: 'Skilled', targetCount: 120, baseProbabilityPct: 24, recruitmentFeeUsd: 7_500, salaryBaseAnnualUsd: 68_000, color: '#A1A1AA', summary: 'Dependable practitioners who deliver cleanly in established workflows.' },
  { id: 'professional', rank: 3, numeral: 'III', name: 'Professional', targetCount: 80, baseProbabilityPct: 16, recruitmentFeeUsd: 20_000, salaryBaseAnnualUsd: 105_000, color: '#FFFFFF', summary: 'Seasoned specialists capable of outperforming higher tiers in their niche.' },
  { id: 'senior', rank: 4, numeral: 'IV', name: 'Senior', targetCount: 55, baseProbabilityPct: 11, recruitmentFeeUsd: 55_000, salaryBaseAnnualUsd: 160_000, color: '#A88932', summary: 'Cross-functional leads who run complex teams and defend margin discipline.' },
  { id: 'expert', rank: 5, numeral: 'V', name: 'Expert', targetCount: 32, baseProbabilityPct: 6.4, recruitmentFeeUsd: 150_000, salaryBaseAnnualUsd: 250_000, color: '#D4AF37', summary: 'Recognized authorities sought for turnaround mandates and strategic bets.' },
  { id: 'distinguished', rank: 6, numeral: 'VI', name: 'Distinguished', targetCount: 18, baseProbabilityPct: 3.6, recruitmentFeeUsd: 400_000, salaryBaseAnnualUsd: 410_000, color: '#D4AF37', summary: 'High-impact industry figures with verified multi-cycle track records.' },
  { id: 'elite', rank: 7, numeral: 'VII', name: 'Elite', targetCount: 10, baseProbabilityPct: 2, recruitmentFeeUsd: 1_000_000, salaryBaseAnnualUsd: 680_000, color: '#E8C875', summary: 'Rare executive and technical architects capable of shaping entire markets.' },
  { id: 'luminary', rank: 8, numeral: 'VIII', name: 'Luminary', targetCount: 5, baseProbabilityPct: 1, recruitmentFeeUsd: 2_500_000, salaryBaseAnnualUsd: 1_150_000, color: '#E8C875', summary: 'Generational civilization-scale leaders with global institutional reach.' },
] as const;

export const CANONICAL_TIER_MAP: ReadonlyMap<CanonicalTalentTierId, CanonicalTalentTierDef> = new Map(
  CANONICAL_TALENT_TIERS.map((tier) => [tier.id, tier])
);

export const TALENT_CAPABILITY_LABELS: Readonly<Record<CapabilityKey, string>> = {
  technicalExpertise: 'Technical Expertise',
  professionalKnowledge: 'Professional Knowledge',
  intelligence: 'Intelligence',
  strategicThinking: 'Strategic Thinking',
  leadership: 'Leadership',
  management: 'Management',
  innovation: 'Innovation',
  execution: 'Execution',
  negotiation: 'Negotiation',
  communication: 'Communication',
  reliability: 'Reliability',
  adaptability: 'Adaptability',
  analyticalAbility: 'Analytical Ability',
  financialIntelligence: 'Financial Intelligence',
  networking: 'Networking',
  riskManagement: 'Risk Management',
};

export const CAPABILITY_KEYS: readonly CapabilityKey[] = Object.keys(
  TALENT_CAPABILITY_LABELS
) as CapabilityKey[];

export const SPECIALIZATION_LABELS: Readonly<Record<SpecializationTrack, string>> = {
  finance: 'Finance & Risk',
  technical: 'Technical & Engineering',
  executive: 'Executive Leadership',
  sales: 'Commercial & Sales',
  operations: 'Operations & Delivery',
  strategy: 'Strategy & Markets',
  legal: 'Legal & Governance',
  creative: 'Brand & Media',
};

export const TALENT_BANNERS: readonly TalentBannerDefinition[] = [
  {
    id: 'standard',
    name: 'Standard Talent Search',
    description: 'Full 500-talent civilization pool across every tier from Emerging through Luminary.',
    eligibleTiers: ['emerging', 'skilled', 'professional', 'senior', 'expert', 'distinguished', 'elite', 'luminary'],
  },
  {
    id: 'professional',
    name: 'Professional Talent Search',
    description: 'Focused search across experienced Tier III–VIII specialists, leads, and principals.',
    eligibleTiers: ['professional', 'senior', 'expert', 'distinguished', 'elite', 'luminary'],
  },
  {
    id: 'executive',
    name: 'Executive Talent Search',
    description: 'Targeted executive shortlist covering Tier V–VIII leaders and high-command strategists.',
    eligibleTiers: ['expert', 'distinguished', 'elite', 'luminary'],
    preferredTracks: ['executive', 'finance', 'strategy', 'legal'],
  },
] as const;

export const TALENT_GACHA_SINGLE_FEE_USD = 5_000;
export const TALENT_GACHA_TEN_FEE_USD = 45_000;
export const TALENT_SOFT_PITY_START_DRAW = 76;
export const TALENT_HARD_PITY_DRAW = 100;

const TRACK_CORE_CAPS: Record<SpecializationTrack, readonly CapabilityKey[]> = {
  finance: ['financialIntelligence', 'riskManagement', 'analyticalAbility', 'reliability'],
  technical: ['technicalExpertise', 'innovation', 'analyticalAbility', 'execution'],
  executive: ['leadership', 'strategicThinking', 'management', 'communication'],
  sales: ['communication', 'negotiation', 'networking', 'adaptability'],
  operations: ['execution', 'reliability', 'management', 'professionalKnowledge'],
  strategy: ['strategicThinking', 'analyticalAbility', 'intelligence', 'innovation'],
  legal: ['riskManagement', 'professionalKnowledge', 'reliability', 'negotiation'],
  creative: ['innovation', 'communication', 'networking', 'adaptability'],
};

const TRACK_SKILLS: Record<SpecializationTrack, readonly string[]> = {
  finance: [
    'Capital Allocation', 'Cash-Flow Modeling', 'Credit Structuring', 'Audit Controls', 'Treasury Hedging', 'M&A Valuation',
    'Debt Syndication', 'FX Risk Modeling', 'Working Capital Ops', 'Tax Structuring', 'Basel Liquidity', 'Portfolio Stress-Testing',
    'Transfer Pricing', 'Equity Underwriting', 'Cost Accounting', 'Covenant Design', 'Sovereign Debt Advisory', 'Derivative Pricing',
    'SOX Governance', 'ROIC Diagnostics',
  ],
  technical: [
    'Distributed Systems', 'Process Automation', 'Systems Architecture', 'Reliability Engineering', 'Data Pipelines', 'Security Hardening',
    'Edge Telemetry', 'Zero-Trust Auth', 'Fault-Tolerant Storage', 'Hardware Controls', 'ML Inference Ops', 'Protocol Engineering',
    'Embedded Firmware', 'Compiler Tooling', 'Cluster Scheduling', 'Observability Mesh', 'Disaster Recovery', 'High-Throughput Messaging',
    'Latency Profiling', 'Cryptographic Custody',
  ],
  executive: [
    'P&L Stewardship', 'Board Governance', 'Org Design', 'Turnaround Command', 'Cross-Unit Alignment', 'Succession Planning',
    'Capital Stewardship', 'Post-Merger Integration', 'Subsidiary Scaling', 'Executive Compensation', 'Shareholder Relations', 'Enterprise Risk Charter',
    'Regional Expansion', 'Divestiture Execution', 'Operating Cadence', 'Portfolio Rationalization', 'C-Suite Coaching', 'Crisis Command',
    'Matrix Governance', 'Institutional Mandate',
  ],
  sales: [
    'Enterprise Closing', 'Key Account Growth', 'Contract Pricing', 'Channel Partnerships', 'Pipeline Forecasting', 'Stakeholder Pitching',
    'RFP Capture', 'Strategic Alliances', 'Territory Architecture', 'Churn Deflection', 'Multi-Year Renewals', 'Value Engineering',
    'Distributor Enablement', 'Public-Sector Bidding', 'Export Origination', 'Commercial Enablement', 'Executive Sponsorship', 'Margin-Protected Quoting',
    'Cross-Border GTM', 'Revenue Operations',
  ],
  operations: [
    'Lean Scheduling', 'Supply Chain Continuity', 'Quality Assurance', 'Workforce Planning', 'Throughput Optimization', 'Vendor SLA Control',
    'Inventory Velocity', 'Cold-Chain Logistics', 'Fleet Dispatch', 'Plant Commissioning', 'Six Sigma Control', 'Shift Ergonomics',
    'Preventive Maintenance', 'Customs Brokerage', 'Procurement Sourcing', 'Warehouse Automation', 'Safety Compliance', 'Capacity Buffering',
    'Yield Diagnostics', 'Last-Mile Routing',
  ],
  strategy: [
    'Competitive Mapping', 'Market Entry Design', 'Pricing Architecture', 'Portfolio Balancing', 'Scenario Forecasting', 'Ecosystem Strategy',
    'Moat Diagnostics', 'Capital Redeployment', 'Vertical Integration', 'Option Valuation', 'Industry Consolidation', 'Demand Elasticity',
    'Geopolitical Hedging', 'Platform Economics', 'Long-Horizon Roadmaps', 'Joint-Venture Design', 'Cost-Curve Modeling', 'Disruption Defense',
    'Unit-Economics Audit', 'Benchmark Intelligence',
  ],
  legal: [
    'Contract Drafting', 'Labor Compliance', 'Regulatory Affairs', 'Dispute Resolution', 'Corporate Governance', 'Policy Risk Review',
    'Antitrust Clearance', 'Cross-Border Arbitration', 'IP Protection', 'Licensing Frameworks', 'Data Privacy Statutes', 'Fiduciary Oversight',
    'Sanctions Screening', 'M&A Due Diligence', 'Statutory Reporting', 'Board Secretarial Law', 'Environmental Permitting', 'Restructuring Law',
    'Trade Remedies', 'Whistleblower Charter',
  ],
  creative: [
    'Brand Positioning', 'Narrative Strategy', 'Media Partnerships', 'Audience Research', 'Campaign Production', 'Executive Communications',
    'Reputation Stewardship', 'Editorial Direction', 'Crisis Messaging', 'Visual Identity Systems', 'Product Storytelling', 'Cultural Insights',
    'Sponsorship Packaging', 'Omnichannel Launch', 'Investor Storytelling', 'Public Diplomacy', 'Design Governance', 'Event Curation',
    'Broadcast Strategy', 'Digital Community Ops',
  ],
};

const TRACK_SPECIALTY_TITLE: Record<SpecializationTrack, readonly string[]> = {
  finance: [
    'Institutional Capital & Risk', 'Corporate Treasury & FX', 'Margin & Cost Governance', 'Structured Credit & Valuation',
    'M&A & Balance-Sheet Strategy', 'Liquidity & Covenant Advisory', 'Tax & Transfer Pricing', 'Syndicated Debt Architecture',
    'FP&A & Unit Economics', 'Capital Markets Execution', 'Audit & Fiduciary Controls', 'Asset-Liability Management',
  ],
  technical: [
    'Core Platform Engineering', 'Industrial Automation', 'Applied Data & Systems', 'Resilient Cloud Infrastructure',
    'Security & Zero-Trust Systems', 'High-Throughput Architecture', 'Telemetry & Observability', 'Site Reliability Command',
    'Distributed Ledger & Custody', 'Embedded Control Systems', 'Applied AI Infrastructure', 'Enterprise Systems Integration',
  ],
  executive: [
    'Enterprise Operations Command', 'Multi-Entity Portfolio Leadership', 'Strategic Growth Transformation', 'Corporate Turnaround & Scale',
    'Post-Merger Integration', 'Subsidiary General Management', 'Board & Governance Stewardship', 'Global Market Expansion',
    'Workforce & Culture Architecture', 'Capital Allocation Oversight', 'Divestiture & Restructuring', 'Long-Horizon Stewardship',
  ],
  sales: [
    'Enterprise Revenue Expansion', 'Strategic Partnerships & Bids', 'Commercial Distribution', 'Global Account Architecture',
    'Public-Sector Commercialization', 'Cross-Border Export Growth', 'Channel & Partner Ecosystems', 'Pricing & Deal Desk Command',
    'Retention & Renewal Engineering', 'New-Market Commercial Launch', 'B2B Pipeline Architecture', 'Key-Client Advisory',
  ],
  operations: [
    'High-Reliability Operations', 'Supply Chain & Logistics', 'Production Quality Control', 'Workforce & Shift Systems',
    'Fleet & Cold-Chain Fulfillment', 'Plant & Facility Commissioning', 'Strategic Procurement & SLAs', 'Lean Throughput Optimization',
    'Inventory & Warehouse Control', 'Safety & Environmental Ops', 'Multi-Site Service Delivery', 'Vendor Network Resilience',
  ],
  strategy: [
    'Competitive Intelligence', 'Global Market Expansion', 'Capital Strategy & M&A', 'Ecosystem & Pricing Design',
    'Long-Range Scenario Planning', 'Portfolio & Capital Redeployment', 'Vertical Integration Strategy', 'Regulatory Market Shaping',
    'Unit-Economics & Cost Curves', 'Joint-Venture Structuring', 'Competitive Moat Defense', 'Turnaround Strategy',
  ],
  legal: [
    'Regulatory & Labor Compliance', 'Commercial Contract Law', 'Corporate Governance & Risk', 'Policy & Public Affairs',
    'Antitrust & Competition Law', 'Cross-Border Arbitration', 'Intellectual Property Law', 'Fiduciary & Board Counsel',
    'Trade, Customs & Sanctions', 'M&A Transactional Law', 'Data Governance & Privacy', 'Restructuring & Insolvency',
  ],
  creative: [
    'Corporate Brand & Reputation', 'Media & Content Strategy', 'Market Communications', 'Stakeholder Storytelling',
    'Executive Thought Leadership', 'Crisis & Public Communications', 'Omnichannel Brand Architecture', 'Investor & Board Narrative',
    'Audience Intelligence & Growth', 'Design Systems & Identity', 'Strategic Media Alliances', 'Institutional Public Affairs',
  ],
};

const AMBITIONS: readonly string[] = [
  'Lead a flagship operating division with full P&L ownership',
  'Build a resilient, high-retention specialist team across three markets',
  'Drive disciplined EBITDA expansion while safeguarding compliance integrity',
  'Architect an industry-standard capability platform from the ground up',
  'Negotiate enduring tier-one partnerships across global supply networks',
  'Mentor the next generation of senior leaders into executive readiness',
  'Steer a complex turnaround back into durable cash-flow profitability',
  'Establish long-term institutional governance worthy of public-market scrutiny',
  'Scale an automated operations backbone across regional distribution hubs',
  'Transform fragmented regional units into an integrated profit engine',
  'Eliminate structural working-capital drag without sacrificing delivery speed',
  'Lead cross-border expansion into regulated enterprise verticals',
  'Build zero-defect audit and compliance posture across multi-entity subsidiaries',
  'Capture long-term enterprise renewals through disciplined service reliability',
  'Pair capital prudence with selective high-conviction R&D bets',
  'Modernize legacy workflows to double per-employee value creation',
  'Stabilize critical supply corridors under volatile macroeconomic cycles',
  'Position a flagship brand as the benchmark trust leader in its sector',
  'Structure balanced debt-and-equity financing for multi-year capex cycles',
  'Align executive incentives strictly with free-cash-flow compounding',
  'Elevate frontline capability scores across emerging subsidiary teams',
  'Bridge engineering precision with commercial unit-economics clarity',
  'Deliver predictable quarterly execution across high-growth subsidiaries',
  'Institutionalize repeatable playbooks for newly acquired businesses',
  'Protect balance-sheet liquidity through disciplined counterparty risk limits',
  'Develop proprietary pricing intelligence that defends gross margins',
  'Build an employer brand that attracts top-tier specialist practitioners',
  'Convert deep operational data into actionable executive foresight',
  'Secure multi-year anchor contracts with sovereign and enterprise buyers',
  'Lead sustainable industrial efficiency upgrades with rapid payback periods',
  'Cultivate board-ready governance across rapidly scaling business lines',
  'Leave a lasting institutional blueprint that outlives market cycles',
];

const EMPLOYER_POOL: readonly string[] = [
  'Meridian Capital Partners', 'Aethelgard Logistics', 'Vanguard Industrial Group',
  'Pacific Rim Holdings', 'Helios Energy Corp', 'Solstice Advisory',
  'Kestrel Systems', 'Borealis Maritime', 'Vertex Commerce', 'Alder & Sterling LLP',
  'Crescent BioTech', 'Strata Infrastructure', 'Harborline Bank', 'Nusantara Trade Co.',
  'Caledonia Rail & Freight', 'Halcyon Semiconductors', 'Northstar Aerospace', 'Beacon Health Systems',
  'Ironbridge Manufacturing', 'Veritas Audit Group', 'Monarch Retail Holdings', 'Atlas Heavy Industries',
  'Loomis & Thorne Counsel', 'Sovereign Grid Utilities', 'Kensington Wealth Mgmt', 'Redwood Agribusiness',
  'Cobalt Precision Works', 'Argus Telecommunications', 'Fairview Insurance Corp', 'Orchid Media Networks',
  'Westgate Commercial Bank', 'Polaris Cold Logistics', 'Sequoia Cloud Systems', 'Hearthstone Hospitality',
  'Sterling Mineral Resources', 'Cascade Water & Power', 'Granite Construction Plc', 'Silverline Aviation',
  'Mariner Port Authority', 'Clarion Analytics Ltd',
];

const INDUSTRY_BY_CATEGORY: Record<NpcCategoryId, string> = {
  employees_workforce: 'Operations & Workforce',
  business_executives: 'Corporate Management',
  specialists_professionals: 'Advisory & Engineering',
  customers_citizens: 'Consumer Markets',
  suppliers_services: 'Supply Chain & Logistics',
  investors_finance: 'Banking & Capital Markets',
  institutional_officials: 'Public Policy & Regulation',
  competitors_rivals: 'Strategic Ventures',
  creators_media: 'Media & Communications',
};

function hashInt(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function clampScore(value: number): number {
  return Math.max(22, Math.min(99, Math.round(value)));
}

function inferTrack(category: NpcCategoryId, occupation: string, seed: number): SpecializationTrack {
  const occ = occupation.toLowerCase();
  if (occ.includes('financ') || occ.includes('bank') || occ.includes('treasur') || occ.includes('audit') || occ.includes('invest') || occ.includes('capital') || occ.includes('econom')) {
    return 'finance';
  }
  if (occ.includes('engineer') || occ.includes('architect') || occ.includes('data') || occ.includes('cyber') || occ.includes('tech') || occ.includes('software') || occ.includes('scientist')) {
    return 'technical';
  }
  if (occ.includes('counsel') || occ.includes('legal') || occ.includes('compliance') || occ.includes('regulat') || occ.includes('policy') || occ.includes('official')) {
    return 'legal';
  }
  if (occ.includes('media') || occ.includes('journal') || occ.includes('design') || occ.includes('brand') || occ.includes('creator') || occ.includes('editor')) {
    return 'creative';
  }
  if (occ.includes('sales') || occ.includes('commercial') || occ.includes('account') || occ.includes('broker') || occ.includes('partner')) {
    return 'sales';
  }
  if (occ.includes('chief') || occ.includes('director') || occ.includes('vp ') || occ.includes('managing') || occ.includes('founder') || occ.includes('executive')) {
    return 'executive';
  }
  if (category === 'investors_finance') return 'finance';
  if (category === 'institutional_officials') return 'legal';
  if (category === 'creators_media') return 'creative';
  if (category === 'competitors_rivals') return seed % 2 === 0 ? 'strategy' : 'executive';
  if (category === 'business_executives') return seed % 3 === 0 ? 'strategy' : 'executive';
  if (category === 'specialists_professionals') return seed % 2 === 0 ? 'technical' : 'operations';
  if (category === 'suppliers_services') return seed % 2 === 0 ? 'operations' : 'sales';
  return (['operations', 'sales', 'technical', 'finance'] as const)[seed % 4];
}

/**
 * Assigns EXACT target counts (180/120/80/55/32/18/10/5 = 500) deterministically.
 * Higher tiers prefer executives, investors, officials, rivals, and specialists,
 * while remaining authentic across the whole civilization.
 */
function buildTierAssignment(): CanonicalTalentTierId[] {
  const affinityScore = (index: number): number => {
    const npc = NPC_POPULATION[index];
    const seed = hashInt((index + 1) * 7919);
    const catBoost: Record<NpcCategoryId, number> = {
      business_executives: 85,
      investors_finance: 80,
      competitors_rivals: 72,
      institutional_officials: 66,
      specialists_professionals: 60,
      creators_media: 44,
      suppliers_services: 38,
      employees_workforce: 24,
      customers_citizens: 18,
    };
    const ageBoost =
      npc.ageRange.startsWith('50') || npc.ageRange.startsWith('60')
        ? 14
        : npc.ageRange.startsWith('40')
        ? 9
        : npc.ageRange.startsWith('30')
        ? 4
        : 0;
    return catBoost[npc.category] + ageBoost + (seed % 29);
  };

  const orderedIndices = Array.from({ length: NPC_POPULATION.length }, (_, i) => i).sort(
    (a, b) => affinityScore(b) - affinityScore(a) || a - b
  );

  const assignment: CanonicalTalentTierId[] = new Array(NPC_POPULATION.length).fill('emerging');
  let cursor = 0;
  // Fill from Tier VIII down to Tier I with exact target counts.
  const descending = [...CANONICAL_TALENT_TIERS].reverse();
  for (const tier of descending) {
    for (let k = 0; k < tier.targetCount; k += 1) {
      if (cursor >= orderedIndices.length) break;
      assignment[orderedIndices[cursor]] = tier.id;
      cursor += 1;
    }
  }
  return assignment;
}

function buildCapabilityProfile(
  tierRank: number,
  track: SpecializationTrack,
  seed: number,
  isSpecialistOverperformer: boolean
): CapabilityProfile {
  const coreSet = new Set<CapabilityKey>(TRACK_CORE_CAPS[track]);
  // Base mean is moderate so specialization creates genuine trade-offs (not flat tier walls).
  const baseByRank = [0, 48, 55, 61, 67, 72, 77, 82, 87][tierRank];
  const profile = {} as CapabilityProfile;

  for (let i = 0; i < CAPABILITY_KEYS.length; i += 1) {
    const key = CAPABILITY_KEYS[i];
    const h = hashInt(seed + (i + 1) * 131);
    const isCore = coreSet.has(key);
    const variance = (h % 19) - 9; // -9..+9
    let score = baseByRank + variance;
    if (isCore) {
      score += 11 + (h % 7);
      // Intentional specialist excellence: selected Tier II-IV specialists excel deeply in core craft.
      if (isSpecialistOverperformer) {
        score += 14;
      }
    } else {
      score -= 5 + (h % 5);
    }
    profile[key] = clampScore(score);
  }
  return profile;
}

function pickTraits(
  tierRank: number,
  seed: number,
  track: SpecializationTrack,
  usedPersonalitySigs: Set<string>,
  usedCombinedTraitSigs: Set<string>
): { personalityTraitIds: string[]; professionalTraitIds: string[] } {
  const personalityCount = tierRank >= 6 ? 4 : 3;
  const pLen = PERSONALITY_TRAITS.length;

  // Enumerate deterministic candidate personality combinations until unseen
  let personalityTraitIds: string[] = [];
  const start = seed % pLen;
  const stepA = 1 + (hashInt(seed + 11) % (pLen - 1));
  const stepB = 1 + (hashInt(seed + 29) % (pLen - 1));

  outer:
  for (let shift = 0; shift < pLen * pLen; shift += 1) {
    const aIdx = (start + shift) % pLen;
    const bIdx = (aIdx + stepA + Math.floor(shift / pLen)) % pLen;
    if (bIdx === aIdx) continue;
    const aId = PERSONALITY_TRAITS[aIdx].id;
    const bId = PERSONALITY_TRAITS[bIdx].id;
    if (!areTraitsCompatible(aId, bId)) continue;

    for (let cOff = 0; cOff < pLen; cOff += 1) {
      const cIdx = (bIdx + stepB + cOff) % pLen;
      if (cIdx === aIdx || cIdx === bIdx) continue;
      const cId = PERSONALITY_TRAITS[cIdx].id;
      if (!areTraitsCompatible(aId, cId) || !areTraitsCompatible(bId, cId)) continue;

      if (personalityCount === 3) {
        const combo = [aId, bId, cId];
        const sig = [...combo].sort().join('|');
        if (!usedPersonalitySigs.has(sig)) {
          personalityTraitIds = combo;
          break outer;
        }
      } else {
        for (let dOff = 0; dOff < pLen; dOff += 1) {
          const dIdx = (cIdx + 1 + dOff) % pLen;
          if (dIdx === aIdx || dIdx === bIdx || dIdx === cIdx) continue;
          const dId = PERSONALITY_TRAITS[dIdx].id;
          if (
            !areTraitsCompatible(aId, dId) ||
            !areTraitsCompatible(bId, dId) ||
            !areTraitsCompatible(cId, dId)
          ) continue;
          const combo = [aId, bId, cId, dId];
          const sig = [...combo].sort().join('|');
          if (!usedPersonalitySigs.has(sig)) {
            personalityTraitIds = combo;
            break outer;
          }
        }
      }
    }
  }

  // Fallback guard (mathematically unreachable for 500 talents)
  if (personalityTraitIds.length === 0) {
    let cursor = seed % pLen;
    let attempts = 0;
    while (personalityTraitIds.length < personalityCount && attempts < 60) {
      const candidate = PERSONALITY_TRAITS[(cursor + attempts * 3) % pLen];
      if (
        !personalityTraitIds.includes(candidate.id) &&
        personalityTraitIds.every((id) => areTraitsCompatible(id, candidate.id))
      ) {
        personalityTraitIds.push(candidate.id);
      }
      attempts += 1;
    }
  }

  // Pick 1-2 professional traits biased toward track while guaranteeing unique combined signature
  const preferredProf: Record<SpecializationTrack, string[]> = {
    finance: ['financial_strategist', 'compliance_oriented', 'research_driven', 'negotiation_specialist'],
    technical: ['technical_innovator', 'research_driven', 'operational_excellence', 'organizational_builder'],
    executive: ['organizational_builder', 'crisis_manager', 'talent_developer', 'growth_architect'],
    sales: ['negotiation_specialist', 'business_developer', 'growth_architect', 'market_intelligence'],
    operations: ['operational_excellence', 'compliance_oriented', 'talent_developer', 'crisis_manager'],
    strategy: ['market_intelligence', 'growth_architect', 'financial_strategist', 'organizational_builder'],
    legal: ['compliance_oriented', 'negotiation_specialist', 'crisis_manager', 'financial_strategist'],
    creative: ['growth_architect', 'business_developer', 'market_intelligence', 'talent_developer'],
  };
  const orderedProfIds = [
    ...preferredProf[track],
    ...PROFESSIONAL_TRAITS.map((t) => t.id).filter((id) => !preferredProf[track].includes(id)),
  ];
  const profCount = tierRank >= 4 ? 2 : 1;
  const pSig = [...personalityTraitIds].sort().join('|');
  let professionalTraitIds: string[] = [];

  if (profCount === 1) {
    for (let i = 0; i < orderedProfIds.length; i += 1) {
      const pick = orderedProfIds[(seed + i) % orderedProfIds.length];
      const combinedSig = `${pSig}||${pick}`;
      if (!usedCombinedTraitSigs.has(combinedSig)) {
        professionalTraitIds = [pick];
        break;
      }
    }
    if (professionalTraitIds.length === 0) {
      professionalTraitIds = [orderedProfIds[seed % orderedProfIds.length]];
    }
  } else {
    profLoop:
    for (let i = 0; i < orderedProfIds.length; i += 1) {
      const first = orderedProfIds[(seed + i) % orderedProfIds.length];
      for (let j = 1; j < orderedProfIds.length; j += 1) {
        const second = orderedProfIds[(seed + i + j) % orderedProfIds.length];
        if (first === second) continue;
        const pair = [first, second];
        const combinedSig = `${pSig}||${[...pair].sort().join('|')}`;
        if (!usedCombinedTraitSigs.has(combinedSig)) {
          professionalTraitIds = pair;
          break profLoop;
        }
      }
    }
    if (professionalTraitIds.length === 0) {
      professionalTraitIds = [orderedProfIds[0], orderedProfIds[1]];
    }
  }

  usedPersonalitySigs.add(pSig);
  usedCombinedTraitSigs.add(`${pSig}||${[...professionalTraitIds].sort().join('|')}`);

  return { personalityTraitIds, professionalTraitIds };
}

function buildReputation(
  tierRank: number,
  capabilities: CapabilityProfile,
  seed: number,
  usedReputationSigs: Set<string>
): ReputationProfile {
  // Reputation is deliberately decoupled from actual capability!
  const avgCap = CAPABILITY_KEYS.reduce((s, k) => s + capabilities[k], 0) / CAPABILITY_KEYS.length;
  const hypeSwing = ((seed % 37) - 18); // -18..+18
  const baseRep = (tierRank * 9 + 20) * 0.55 + avgCap * 0.45 + hypeSwing;
  const jit = (offset: number) => ((hashInt(seed + offset * 97) % 21) - 10);

  const rep: Record<keyof ReputationProfile, number> = {
    industryReputation: clampScore(baseRep + jit(1)),
    professionalRecognition: clampScore(baseRep + jit(2) + (tierRank >= 6 ? 6 : -2)),
    trustworthiness: clampScore(capabilities.reliability * 0.55 + 32 + jit(3)),
    publicReputation: clampScore(baseRep * 0.85 + 8 + jit(4)),
    businessNetworkInfluence: clampScore(capabilities.networking * 0.5 + tierRank * 5 + jit(5)),
    leadershipReputation: clampScore(capabilities.leadership * 0.5 + baseRep * 0.4 + jit(6)),
    employerReputation: clampScore(52 + tierRank * 3 + jit(7)),
    historicalTrackRecord: clampScore(avgCap * 0.5 + tierRank * 5.2 + jit(8)),
  };

  const repKeys: readonly (keyof ReputationProfile)[] = [
    'industryReputation',
    'professionalRecognition',
    'trustworthiness',
    'publicReputation',
    'businessNetworkInfluence',
    'leadershipReputation',
    'employerReputation',
    'historicalTrackRecord',
  ];
  const sigOf = (r: ReputationProfile) => repKeys.map((k) => r[k]).join('|');

  let attempt = 0;
  while (usedReputationSigs.has(sigOf(rep)) && attempt < 256) {
    const key = repKeys[(seed + attempt) % repKeys.length];
    const delta = attempt % 2 === 0 ? 1 : -1;
    const candidateVal = rep[key] + delta * (1 + Math.floor(attempt / repKeys.length));
    rep[key] = clampScore(candidateVal);
    attempt += 1;
  }
  usedReputationSigs.add(sigOf(rep));
  return rep;
}

function pickUniqueSkills(
  skillPool: readonly string[],
  skillCount: number,
  seed: number,
  usedSkillSigs: Set<string>
): string[] {
  const len = skillPool.length;
  for (let shift = 0; shift < len * len * 4; shift += 1) {
    const picked: string[] = [];
    const stride = 1 + ((Math.floor(shift / len) + (seed % 5)) % (len - 1));
    let cursor = (seed + shift) % len;
    for (let k = 0; k < len && picked.length < skillCount; k += 1) {
      const candidate = skillPool[(cursor + k * stride) % len];
      if (!picked.includes(candidate)) picked.push(candidate);
    }
    if (picked.length === skillCount) {
      const sig = [...picked].sort().join('|');
      if (!usedSkillSigs.has(sig)) {
        usedSkillSigs.add(sig);
        return picked;
      }
    }
  }
  return skillPool.slice(0, skillCount);
}

function pickUniqueEmployers(seed: number, usedEmployerSigs: Set<string>): string[] {
  const len = EMPLOYER_POOL.length;
  for (let shift = 0; shift < len * len; shift += 1) {
    const idxA = (seed + shift) % len;
    const offset = 1 + ((5 + Math.floor(shift / len)) % (len - 1));
    const idxB = (idxA + offset) % len;
    if (idxA === idxB) continue;
    const pair = [EMPLOYER_POOL[idxA], EMPLOYER_POOL[idxB]];
    const sig = [...pair].sort().join('|');
    if (!usedEmployerSigs.has(sig)) {
      usedEmployerSigs.add(sig);
      return pair;
    }
  }
  return [EMPLOYER_POOL[seed % len], EMPLOYER_POOL[(seed + 5) % len]];
}

function buildTalentCatalog(): readonly TalentMasterProfile[] {
  const tierAssignment = buildTierAssignment();
  const profiles: TalentMasterProfile[] = [];
  const usedPersonalitySigs = new Set<string>();
  const usedCombinedTraitSigs = new Set<string>();
  const usedSkillSigs = new Set<string>();
  const usedEmployerSigs = new Set<string>();
  const usedReputationSigs = new Set<string>();

  for (let i = 0; i < NPC_POPULATION.length; i += 1) {
    const npc = NPC_POPULATION[i];
    const idx1 = i + 1;
    const talentId = `TAL-${String(idx1).padStart(4, '0')}`;
    const seed = hashInt(idx1 * 2654435761 + 17);
    const tierId = tierAssignment[i];
    const tier = CANONICAL_TIER_MAP.get(tierId)!;
    const track = inferTrack(npc.category, npc.occupation, seed);

    // Every 4th Tier III specialist is a genuine deep niche specialist who can outscore Tier V generalists!
    const isSpecialistOverperformer = tier.rank === 3 && idx1 % 3 === 0;
    const capabilities = buildCapabilityProfile(tier.rank, track, seed, isSpecialistOverperformer);
    const { personalityTraitIds, professionalTraitIds } = pickTraits(
      tier.rank,
      seed,
      track,
      usedPersonalitySigs,
      usedCombinedTraitSigs
    );
    const reputation = buildReputation(tier.rank, capabilities, seed, usedReputationSigs);

    const coreCapabilities = [...TRACK_CORE_CAPS[track]];
    const skillPool = TRACK_SKILLS[track];
    const skillCount = tier.rank >= 5 ? 4 : tier.rank >= 3 ? 3 : 2;
    const specialistSkills = pickUniqueSkills(skillPool, skillCount, seed, usedSkillSigs);

    const expBase = tier.rank <= 2 ? 2 + (seed % 5) : tier.rank <= 4 ? 6 + (seed % 8) : 11 + (seed % 14);
    const ageStart = parseInt(npc.ageRange, 10);
    const maxLogicalExp = Math.max(1, (Number.isFinite(ageStart) ? ageStart + 4 : 35) - 21);
    const experienceYears = Math.min(expBase, maxLogicalExp);

    const salaryVariance = 0.88 + ((seed % 29) / 100); // 0.88..1.16
    const expectedAnnualSalaryUsd = Math.round((tier.salaryBaseAnnualUsd * salaryVariance) / 500) * 500;

    const avgCore = coreCapabilities.reduce((s, k) => s + capabilities[k], 0) / coreCapabilities.length;
    const ceilingBoost = tier.rank <= 3 ? 12 + (seed % 12) : 6 + (seed % 8);
    const ceilingScore = Math.min(99, Math.round(avgCore + ceilingBoost));
    const growthVelocity: DevelopmentPotentialProfile['growthVelocity'] =
      ceilingScore - avgCore >= 15 ? 'Exceptional' : ceilingScore - avgCore >= 11 ? 'Accelerated' : ceilingScore - avgCore >= 7 ? 'Strong' : 'Steady';

    const previousEmployers = pickUniqueEmployers(seed, usedEmployerSigs);

    profiles.push({
      talentId,
      npcId: npc.id,
      fullName: npc.fullName,
      occupation: npc.occupation,
      currentOrganization: npc.organization,
      industry: INDUSTRY_BY_CATEGORY[npc.category],
      npcCategory: npc.category,
      region: npc.region,
      biography: npc.biography,
      portrait: npc.portrait,
      tierId,
      tierRank: tier.rank,
      recruitmentFeeUsd: tier.recruitmentFeeUsd,
      expectedAnnualSalaryUsd,
      recommendedRoleLabel: npc.occupation,
      experienceYears,
      specialization: track,
      professionalSpecialty: TRACK_SPECIALTY_TITLE[track][seed % TRACK_SPECIALTY_TITLE[track].length],
      coreCapabilities,
      specialistSkills,
      capabilities,
      personalityTraitIds,
      professionalTraitIds,
      careerAmbition: AMBITIONS[seed % AMBITIONS.length],
      developmentPotential: {
        ceilingScore,
        growthVelocity,
        focusAreas: coreCapabilities.slice(0, 2),
        mentorshipValue: clampScore(capabilities.leadership * 0.45 + capabilities.communication * 0.35 + tier.rank * 3),
      },
      reputation,
      previousEmployers,
    });
  }

  return profiles;
}

/**
 * Canonical 500-Talent catalog mapped 1-to-1 to the 500 existing NPCs (NPC-0001..NPC-0500).
 * Zero duplicate NPC identities or duplicated portrait assets.
 */
export const TALENT_CATALOG: readonly TalentMasterProfile[] = buildTalentCatalog();

export const TALENT_BY_ID: ReadonlyMap<string, TalentMasterProfile> = new Map(
  TALENT_CATALOG.map((t) => [t.talentId, t])
);

export const TALENT_BY_NPC_ID: ReadonlyMap<string, TalentMasterProfile> = new Map(
  TALENT_CATALOG.map((t) => [t.npcId, t])
);

export function getTalentById(talentId: string): TalentMasterProfile | undefined {
  return TALENT_BY_ID.get(talentId);
}

export function getTalentByNpcId(npcId: string): TalentMasterProfile | undefined {
  return TALENT_BY_NPC_ID.get(npcId);
}

export function getTalentTierDistribution(): Record<CanonicalTalentTierId, number> {
  const counts: Record<CanonicalTalentTierId, number> = {
    emerging: 0,
    skilled: 0,
    professional: 0,
    senior: 0,
    expert: 0,
    distinguished: 0,
    elite: 0,
    luminary: 0,
  };
  for (const t of TALENT_CATALOG) {
    counts[t.tierId] += 1;
  }
  return counts;
}

export function getEffectiveCapabilities(
  talent: TalentMasterProfile,
  bonuses?: Partial<CapabilityProfile>
): CapabilityProfile {
  if (!bonuses) return talent.capabilities;
  const next = { ...talent.capabilities };
  for (const key of CAPABILITY_KEYS) {
    const extra = bonuses[key];
    if (typeof extra === 'number' && Number.isFinite(extra)) {
      next[key] = Math.max(0, Math.min(100, Math.round(next[key] + extra)));
    }
  }
  return next;
}

export function getOverallCapabilityScore(capabilities: CapabilityProfile): number {
  const sum = CAPABILITY_KEYS.reduce((acc, k) => acc + capabilities[k], 0);
  return Math.round(sum / CAPABILITY_KEYS.length);
}

export function getOverallReputationScore(rep: ReputationProfile): number {
  return Math.round(
    (rep.industryReputation +
      rep.professionalRecognition +
      rep.trustworthiness +
      rep.publicReputation +
      rep.businessNetworkInfluence +
      rep.leadershipReputation +
      rep.employerReputation +
      rep.historicalTrackRecord) / 8
  );
}
