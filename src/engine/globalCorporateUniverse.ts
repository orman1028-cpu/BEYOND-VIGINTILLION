import { SECTORS } from './data/industries';
import type { MarketExchangeId, SectorId, WorldTimeState } from './types';

export const GLOBAL_CORPORATE_UNIVERSE_VERSION = 1;
export const GLOBAL_CORPORATE_BASELINE_DATE = '2026-12-28';

export type CorporateScaleTier = 'global-leader' | 'large-incumbent' | 'sector-specialist' | 'challenger';
export type CorporateFinancialHealth = 'strong' | 'stable' | 'watch' | 'distressed';

export interface GlobalCorporateCompanyProfile {
  id: string;
  name: string;
  ticker: string | null;
  sectorId: SectorId;
  subIndustry: string;
  region: string;
  headquarters: string;
  foundedYear: number;
  ownership: 'public' | 'private';
  exchangeId: MarketExchangeId | null;
  marketListingId: string | null;
  scaleTier: CorporateScaleTier;
  baseRevenueUsdBn: number;
  annualGrowthPct: number;
  operatingMarginPct: number;
  leverageRatio: number;
  capexPct: number;
  researchIntensityPct: number;
  employeeCount: number;
  competitiveStrength: number;
  cyclicality: number;
  valuationMultiple: number;
  moat: string;
  strategy: string;
}

export interface GlobalCorporateCompanyMetrics {
  profile: GlobalCorporateCompanyProfile;
  revenueUsdBn: number;
  operatingProfitUsdBn: number;
  estimatedEnterpriseValueUsdBn: number;
  annualGrowthPct: number;
  operatingMarginPct: number;
  leverageRatio: number;
  employeeCount: number;
  competitiveIndex: number;
  sectorRank: number;
  catalogueRevenueSharePct: number;
  financialHealth: CorporateFinancialHealth;
  cyclePhase: 'expansion' | 'peak' | 'contraction' | 'recovery';
  sourceClassification: 'SIMULATED';
}

export interface GlobalCorporateUniverseSnapshot {
  version: number;
  baselineDate: string;
  elapsedDays: number;
  cyclePhase: GlobalCorporateCompanyMetrics['cyclePhase'];
  companies: GlobalCorporateCompanyMetrics[];
  companyCount: number;
  listedCompanyCount: number;
  privateCompanyCount: number;
  sectorCount: number;
  aggregateRevenueUsdBn: number;
  dataClassification: 'FICTIONAL_COMPANIES_SIMULATED_FINANCIALS';
}

type CompanySeed = Omit<GlobalCorporateCompanyProfile, 'ticker' | 'ownership' | 'exchangeId' | 'marketListingId' | 'scaleTier'> & {
  ticker?: string;
  exchangeId?: MarketExchangeId;
  marketListingId?: string;
  scaleTier?: CorporateScaleTier;
};

function defineCompany(seed: CompanySeed): GlobalCorporateCompanyProfile {
  const scaleTier = seed.scaleTier ?? (
    seed.baseRevenueUsdBn >= 150 ? 'global-leader'
      : seed.baseRevenueUsdBn >= 40 ? 'large-incumbent'
        : seed.baseRevenueUsdBn >= 8 ? 'sector-specialist' : 'challenger'
  );
  const listed = Boolean(seed.ticker && seed.exchangeId && seed.marketListingId);
  return Object.freeze({
    ...seed,
    ticker: listed ? seed.ticker! : null,
    ownership: listed ? 'public' : 'private',
    exchangeId: listed ? seed.exchangeId! : null,
    marketListingId: listed ? seed.marketListingId! : null,
    scaleTier,
  });
}

/**
 * Company identities and baseline parameters below are fictional.
 * Real-world filings and industry research are calibration references only;
 * no real company names or reported financial figures are imported.
 */
const GLOBAL_CORPORATE_CORE_COMPANIES: readonly GlobalCorporateCompanyProfile[] = Object.freeze([
  defineCompany({ id: 'hearthstone-foods', name: 'Hearthstone Foods Group', sectorId: 'food', subIndustry: 'Packaged foods & ingredients', region: 'North America', headquarters: 'Austin, United States', foundedYear: 1998, baseRevenueUsdBn: 46.2, annualGrowthPct: 3.6, operatingMarginPct: 8.4, leverageRatio: 0.62, capexPct: 4.2, researchIntensityPct: 0.8, employeeCount: 82000, competitiveStrength: 78, cyclicality: 0.65, valuationMultiple: 1.65, moat: 'Scaled procurement and established consumer brands', strategy: 'Defend category share through product quality and distribution scale.' }),
  defineCompany({ id: 'solstice-dining', name: 'Solstice Dining Collective', sectorId: 'food', subIndustry: 'Multi-brand restaurant operator', region: 'Europe', headquarters: 'London, United Kingdom', foundedYear: 2006, baseRevenueUsdBn: 11.8, annualGrowthPct: 5.1, operatingMarginPct: 12.2, leverageRatio: 0.88, capexPct: 6, researchIntensityPct: 0.2, employeeCount: 34000, competitiveStrength: 69, cyclicality: 0.82, valuationMultiple: 2.1, moat: 'Prime locations and repeat-customer density', strategy: 'Expand selectively while protecting unit-level restaurant economics.' }),
  defineCompany({ id: 'orchard-table', name: 'Orchard Table Foods', sectorId: 'food', subIndustry: 'Fresh food processing', region: 'Asia-Pacific', headquarters: 'Melbourne, Australia', foundedYear: 1987, baseRevenueUsdBn: 8.6, annualGrowthPct: 2.8, operatingMarginPct: 9.1, leverageRatio: 0.38, capexPct: 3.8, researchIntensityPct: 0.5, employeeCount: 19000, competitiveStrength: 64, cyclicality: 0.72, valuationMultiple: 1.35, moat: 'Regional sourcing relationships and cold-chain expertise', strategy: 'Prioritize supply reliability, waste reduction and steady cash generation.' }),

  defineCompany({ id: 'northgate-commerce', name: 'Northgate Commerce Corporation', sectorId: 'retail', subIndustry: 'Omnichannel mass retail', region: 'North America', headquarters: 'Seattle, United States', foundedYear: 2001, baseRevenueUsdBn: 310, annualGrowthPct: 7.2, operatingMarginPct: 6.5, leverageRatio: 0.46, capexPct: 4.8, researchIntensityPct: 1.1, employeeCount: 410000, competitiveStrength: 91, cyclicality: 0.72, valuationMultiple: 1.45, moat: 'Dense fulfilment network and supplier purchasing scale', strategy: 'Use automation and fulfilment density to lower delivered cost.' }),
  defineCompany({ id: 'union-market-holdings', name: 'Union Market Holdings', sectorId: 'retail', subIndustry: 'Discount grocery & general merchandise', region: 'North America', headquarters: 'Toronto, Canada', foundedYear: 1974, baseRevenueUsdBn: 88, annualGrowthPct: 3.8, operatingMarginPct: 3.8, leverageRatio: 0.92, capexPct: 2.8, researchIntensityPct: 0.2, employeeCount: 148000, competitiveStrength: 76, cyclicality: 0.55, valuationMultiple: 0.72, moat: 'Private-label penetration and high-volume procurement', strategy: 'Protect value positioning and inventory turns through tight cost control.' }),
  defineCompany({ id: 'fieldstone-retail', name: 'Fieldstone Retail Network', sectorId: 'retail', subIndustry: 'Regional department and convenience retail', region: 'Latin America', headquarters: 'São Paulo, Brazil', foundedYear: 1992, baseRevenueUsdBn: 32, annualGrowthPct: 6.2, operatingMarginPct: 5.1, leverageRatio: 0.76, capexPct: 3.1, researchIntensityPct: 0.35, employeeCount: 79000, competitiveStrength: 68, cyclicality: 0.9, valuationMultiple: 0.9, moat: 'Regional store density and localized assortments', strategy: 'Grow in underserved cities while adapting stock to local purchasing power.' }),

  defineCompany({ id: 'meridian-industrial', name: 'Meridian Industrial plc', ticker: 'MRDN', exchangeId: 'lse', marketListingId: 'seed-meridian-industrial', sectorId: 'manufacturing', subIndustry: 'Diversified industrial equipment', region: 'Europe', headquarters: 'Manchester, United Kingdom', foundedYear: 1968, baseRevenueUsdBn: 185, annualGrowthPct: 4.1, operatingMarginPct: 13.4, leverageRatio: 0.74, capexPct: 8.5, researchIntensityPct: 2.2, employeeCount: 180000, competitiveStrength: 85, cyclicality: 0.85, valuationMultiple: 2, moat: 'Installed equipment base and long-cycle customer contracts', strategy: 'Compound service revenue and defend mission-critical industrial niches.' }),
  defineCompany({ id: 'hikari-robotics', name: 'Hikari Robotics', ticker: 'HKRB', exchangeId: 'tse', marketListingId: 'seed-hikari-robotics', sectorId: 'manufacturing', subIndustry: 'Industrial robotics and automation', region: 'Asia-Pacific', headquarters: 'Nagoya, Japan', foundedYear: 1984, baseRevenueUsdBn: 28, annualGrowthPct: 11.8, operatingMarginPct: 15.5, leverageRatio: 0.28, capexPct: 7.2, researchIntensityPct: 8.5, employeeCount: 39000, competitiveStrength: 84, cyclicality: 1.05, valuationMultiple: 3.6, moat: 'Precision motion control and validated factory integrations', strategy: 'Reinvest heavily in automation IP and high-value installed systems.' }),
  defineCompany({ id: 'kestrel-precision', name: 'Kestrel Precision Works', ticker: 'KSTL', exchangeId: 'nasdaq', marketListingId: 'seed-kestrel-precision', sectorId: 'manufacturing', subIndustry: 'Precision components and advanced materials', region: 'North America', headquarters: 'Cleveland, United States', foundedYear: 1979, baseRevenueUsdBn: 64, annualGrowthPct: 8.2, operatingMarginPct: 17.1, leverageRatio: 0.58, capexPct: 9.6, researchIntensityPct: 4.3, employeeCount: 61000, competitiveStrength: 79, cyclicality: 0.98, valuationMultiple: 2.55, moat: 'Qualification barriers and high-specification production know-how', strategy: 'Increase high-margin component mix and expand certified capacity.' }),

  defineCompany({ id: 'nusantara-infrastructure', name: 'Sundara Infrastructure Group', ticker: 'SUND', exchangeId: 'idx', marketListingId: 'seed-nusantara-infrastructure', sectorId: 'logistics', subIndustry: 'Ports, toll roads and logistics infrastructure', region: 'Asia-Pacific', headquarters: 'Jakarta, Indonesia', foundedYear: 2003, baseRevenueUsdBn: 19, annualGrowthPct: 6.8, operatingMarginPct: 14.2, leverageRatio: 1.12, capexPct: 10.5, researchIntensityPct: 0.8, employeeCount: 22000, competitiveStrength: 71, cyclicality: 0.8, valuationMultiple: 2.7, moat: 'Long-duration infrastructure concessions', strategy: 'Improve asset utilization and secure disciplined infrastructure financing.' }),
  defineCompany({ id: 'crown-logistics', name: 'Crown Logistics Group', ticker: 'CLOG', exchangeId: 'lse', marketListingId: 'seed-crown-logistics', sectorId: 'logistics', subIndustry: 'Freight forwarding and contract logistics', region: 'Europe', headquarters: 'Rotterdam, Netherlands', foundedYear: 1981, baseRevenueUsdBn: 41.5, annualGrowthPct: 5.5, operatingMarginPct: 9.5, leverageRatio: 0.86, capexPct: 7.4, researchIntensityPct: 1, employeeCount: 71000, competitiveStrength: 74, cyclicality: 0.92, valuationMultiple: 1.65, moat: 'Multimodal routing density and long-term shipper relationships', strategy: 'Optimize network utilization and expand integrated cross-border services.' }),
  defineCompany({ id: 'bluehaven-freight', name: 'Bluehaven Freight Systems', ticker: 'BLHV', exchangeId: 'lse', marketListingId: 'seed-bluehaven-freight', sectorId: 'logistics', subIndustry: 'Ocean freight and global forwarding', region: 'Europe', headquarters: 'Antwerp, Belgium', foundedYear: 1991, baseRevenueUsdBn: 36, annualGrowthPct: 7.3, operatingMarginPct: 11.1, leverageRatio: 0.68, capexPct: 11.5, researchIntensityPct: 1.8, employeeCount: 52000, competitiveStrength: 76, cyclicality: 1.08, valuationMultiple: 1.8, moat: 'Port partnerships and integrated freight visibility', strategy: 'Balance fleet commitments with flexible capacity and corridor diversification.' }),

  defineCompany({ id: 'meridian-urban-properties', name: 'Meridian Urban Properties', ticker: 'MURB', exchangeId: 'nyse', marketListingId: 'seed-meridian-urban', sectorId: 'realestate', subIndustry: 'Commercial and mixed-use property', region: 'North America', headquarters: 'Chicago, United States', foundedYear: 1996, baseRevenueUsdBn: 26, annualGrowthPct: 4.4, operatingMarginPct: 28.8, leverageRatio: 1.35, capexPct: 33, researchIntensityPct: 0.3, employeeCount: 14000, competitiveStrength: 75, cyclicality: 1.08, valuationMultiple: 3, moat: 'Prime-location portfolio and tenant relationship depth', strategy: 'Manage refinancing risk and recycle capital into resilient property clusters.' }),
  defineCompany({ id: 'havenstone-living', name: 'Havenstone Living', sectorId: 'realestate', subIndustry: 'Residential development and rental housing', region: 'Europe', headquarters: 'Copenhagen, Denmark', foundedYear: 2009, baseRevenueUsdBn: 13.4, annualGrowthPct: 5.5, operatingMarginPct: 21.2, leverageRatio: 1.48, capexPct: 26, researchIntensityPct: 0.1, employeeCount: 9200, competitiveStrength: 64, cyclicality: 0.96, valuationMultiple: 2.45, moat: 'Local planning expertise and repeatable residential delivery', strategy: 'Phase development pipelines to protect liquidity through rate cycles.' }),
  defineCompany({ id: 'cobalt-estates', name: 'Cobalt Estates', ticker: 'COBE', exchangeId: 'idx', marketListingId: 'seed-cobalt-estates', sectorId: 'realestate', subIndustry: 'Industrial parks and logistics property', region: 'Asia-Pacific', headquarters: 'Surabaya, Indonesia', foundedYear: 2001, baseRevenueUsdBn: 9.1, annualGrowthPct: 6.3, operatingMarginPct: 18.5, leverageRatio: 1.22, capexPct: 24, researchIntensityPct: 0.2, employeeCount: 6900, competitiveStrength: 61, cyclicality: 1.12, valuationMultiple: 2.2, moat: 'Land bank access near transport and industrial corridors', strategy: 'Monetize land selectively and retain recurring lease income.' }),

  defineCompany({ id: 'keystone-financial', name: 'Keystone Financial Group', ticker: 'KFIN', exchangeId: 'nyse', marketListingId: 'seed-keystone-financial', sectorId: 'finance', subIndustry: 'Diversified banking and asset management', region: 'North America', headquarters: 'New York, United States', foundedYear: 1938, baseRevenueUsdBn: 74, annualGrowthPct: 6, operatingMarginPct: 25, leverageRatio: 9.2, capexPct: 2.2, researchIntensityPct: 1.5, employeeCount: 96000, competitiveStrength: 83, cyclicality: 0.72, valuationMultiple: 3.15, moat: 'Deposit relationships, underwriting data and capital markets access', strategy: 'Balance risk-adjusted returns with liquidity and regulatory capital discipline.' }),
  defineCompany({ id: 'sterling-harbor-bank', name: 'Sterling Harbor Bank', ticker: 'SHBK', exchangeId: 'lse', marketListingId: 'seed-sterling-harbor', sectorId: 'finance', subIndustry: 'Commercial and transaction banking', region: 'Europe', headquarters: 'Edinburgh, United Kingdom', foundedYear: 1882, baseRevenueUsdBn: 58, annualGrowthPct: 4.2, operatingMarginPct: 22.5, leverageRatio: 10.1, capexPct: 1.8, researchIntensityPct: 1.1, employeeCount: 73000, competitiveStrength: 78, cyclicality: 0.62, valuationMultiple: 2.65, moat: 'Payments infrastructure and stable business banking deposits', strategy: 'Protect credit quality while modernizing transaction services.' }),
  defineCompany({ id: 'verity-insurance', name: 'Verity Insurance Group', sectorId: 'finance', subIndustry: 'Life, property and casualty insurance', region: 'Asia-Pacific', headquarters: 'Singapore, Singapore', foundedYear: 1971, baseRevenueUsdBn: 22, annualGrowthPct: 5.1, operatingMarginPct: 16.8, leverageRatio: 7.8, capexPct: 1.2, researchIntensityPct: 1.4, employeeCount: 28000, competitiveStrength: 72, cyclicality: 0.55, valuationMultiple: 2.4, moat: 'Underwriting history and diversified distribution partners', strategy: 'Improve claims analytics and maintain conservative reserving.' }),

  defineCompany({ id: 'nova-compute', name: 'Nova Compute Group', ticker: 'NOVA', exchangeId: 'nasdaq', marketListingId: 'seed-nova-compute', sectorId: 'tech', subIndustry: 'Cloud infrastructure and accelerated computing', region: 'North America', headquarters: 'San Jose, United States', foundedYear: 2008, baseRevenueUsdBn: 132, annualGrowthPct: 15.2, operatingMarginPct: 29.5, leverageRatio: 0.22, capexPct: 18, researchIntensityPct: 13.5, employeeCount: 76000, competitiveStrength: 94, cyclicality: 0.92, valuationMultiple: 8.2, moat: 'Developer ecosystem, specialized silicon and software integration', strategy: 'Compound platform advantage through sustained R&D and infrastructure investment.' }),
  defineCompany({ id: 'helix-cloud', name: 'Helix Cloud Systems', ticker: 'HCLS', exchangeId: 'nasdaq', marketListingId: 'seed-helix-cloud', sectorId: 'tech', subIndustry: 'Enterprise cloud and data platforms', region: 'North America', headquarters: 'Raleigh, United States', foundedYear: 2004, baseRevenueUsdBn: 96, annualGrowthPct: 10.1, operatingMarginPct: 24.2, leverageRatio: 0.36, capexPct: 16.5, researchIntensityPct: 9.2, employeeCount: 88000, competitiveStrength: 88, cyclicality: 0.76, valuationMultiple: 7.1, moat: 'Enterprise switching costs and global data-center footprint', strategy: 'Expand recurring cloud workloads and improve infrastructure efficiency.' }),
  defineCompany({ id: 'quantaforge-semiconductors', name: 'QuantaForge Semiconductors', ticker: 'QFGE', exchangeId: 'nasdaq', marketListingId: 'seed-quantaforge', sectorId: 'tech', subIndustry: 'Foundry services and semiconductor IP', region: 'Asia-Pacific', headquarters: 'Hsinchu, Taiwan', foundedYear: 1995, baseRevenueUsdBn: 68, annualGrowthPct: 9.7, operatingMarginPct: 20.1, leverageRatio: 0.44, capexPct: 27, researchIntensityPct: 11.6, employeeCount: 54000, competitiveStrength: 86, cyclicality: 1.12, valuationMultiple: 6.4, moat: 'Process know-how, yield learning and capital-intensive fabrication', strategy: 'Defend process leadership while balancing utilization and next-node investment.' }),

  defineCompany({ id: 'aether-energy', name: 'Aether Energy Systems', ticker: 'AETH', exchangeId: 'nyse', marketListingId: 'seed-aether-energy', sectorId: 'energy', subIndustry: 'Integrated energy and power infrastructure', region: 'North America', headquarters: 'Houston, United States', foundedYear: 1976, baseRevenueUsdBn: 208, annualGrowthPct: 3.2, operatingMarginPct: 14.8, leverageRatio: 0.48, capexPct: 10.8, researchIntensityPct: 1.3, employeeCount: 112000, competitiveStrength: 87, cyclicality: 0.88, valuationMultiple: 2.2, moat: 'Integrated assets and long-term commodity infrastructure', strategy: 'Maintain reliable supply while selectively shifting capital toward lower-carbon assets.' }),
  defineCompany({ id: 'redstone-renewables', name: 'Redstone Renewables', ticker: 'RNEW', exchangeId: 'tse', marketListingId: 'seed-redstone-renewables', sectorId: 'energy', subIndustry: 'Renewable generation and storage', region: 'Asia-Pacific', headquarters: 'Osaka, Japan', foundedYear: 2012, baseRevenueUsdBn: 17, annualGrowthPct: 12.4, operatingMarginPct: 18.3, leverageRatio: 1.04, capexPct: 38, researchIntensityPct: 3.6, employeeCount: 18500, competitiveStrength: 73, cyclicality: 0.74, valuationMultiple: 3.5, moat: 'Grid interconnection rights and development pipeline', strategy: 'Scale contracted generation while controlling project-finance exposure.' }),
  defineCompany({ id: 'vantage-grid', name: 'Vantage Grid Holdings', sectorId: 'energy', subIndustry: 'Gas processing and grid balancing', region: 'Middle East', headquarters: 'Abu Dhabi, United Arab Emirates', foundedYear: 1989, baseRevenueUsdBn: 42, annualGrowthPct: 4.6, operatingMarginPct: 17.2, leverageRatio: 0.8, capexPct: 12.5, researchIntensityPct: 1.6, employeeCount: 33000, competitiveStrength: 75, cyclicality: 0.92, valuationMultiple: 2.4, moat: 'Strategic infrastructure and long-term supply contracts', strategy: 'Optimize asset reliability and diversify exposure across energy products.' }),

  defineCompany({ id: 'vita-global-health', name: 'Vita Global Health', ticker: 'VITA', exchangeId: 'nyse', marketListingId: 'seed-vita-health', sectorId: 'healthcare', subIndustry: 'Medical devices and healthcare services', region: 'North America', headquarters: 'Boston, United States', foundedYear: 1985, baseRevenueUsdBn: 54, annualGrowthPct: 7.4, operatingMarginPct: 16.2, leverageRatio: 0.42, capexPct: 5.8, researchIntensityPct: 7.6, employeeCount: 69000, competitiveStrength: 81, cyclicality: 0.48, valuationMultiple: 4.2, moat: 'Clinical validation, regulatory expertise and provider relationships', strategy: 'Invest in clinically differentiated products and recurring service revenue.' }),
  defineCompany({ id: 'clarity-biosciences', name: 'Clarity BioSciences', sectorId: 'frontier_biotech', subIndustry: 'Biopharmaceutical research', region: 'Europe', headquarters: 'Basel, Switzerland', foundedYear: 2007, baseRevenueUsdBn: 8.2, annualGrowthPct: 10.5, operatingMarginPct: 8.2, leverageRatio: 0.64, capexPct: 8.5, researchIntensityPct: 19.5, employeeCount: 14500, competitiveStrength: 69, cyclicality: 0.7, valuationMultiple: 5.6, moat: 'Clinical pipeline and specialist research capabilities', strategy: 'Stage clinical investment around evidence and funding runway.' }),
  defineCompany({ id: 'everwell-medical', name: 'Everwell Medical Network', sectorId: 'healthcare', subIndustry: 'Hospital and outpatient care network', region: 'Asia-Pacific', headquarters: 'Kuala Lumpur, Malaysia', foundedYear: 1994, baseRevenueUsdBn: 12.6, annualGrowthPct: 6.1, operatingMarginPct: 10.4, leverageRatio: 0.92, capexPct: 7.2, researchIntensityPct: 0.8, employeeCount: 41000, competitiveStrength: 66, cyclicality: 0.4, valuationMultiple: 2.5, moat: 'Clinical network density and physician recruitment capability', strategy: 'Improve capacity utilization and quality while expanding regional coverage.' }),

  defineCompany({ id: 'orbitron-aerospace', name: 'Orbitron Aerospace', ticker: 'ORBT', exchangeId: 'nasdaq', marketListingId: 'seed-orbitron-aerospace', sectorId: 'aerospace', subIndustry: 'Launch systems and satellite infrastructure', region: 'North America', headquarters: 'Cape Canaveral, United States', foundedYear: 1999, baseRevenueUsdBn: 38, annualGrowthPct: 10.8, operatingMarginPct: 12.6, leverageRatio: 0.72, capexPct: 24, researchIntensityPct: 12.4, employeeCount: 46000, competitiveStrength: 89, cyclicality: 0.95, valuationMultiple: 5.1, moat: 'Launch reliability, flight heritage and vertically integrated systems', strategy: 'Scale launch cadence and orbital services while protecting mission assurance.' }),
  defineCompany({ id: 'skyrise-orbital', name: 'Skyrise Orbital Systems', sectorId: 'aerospace', subIndustry: 'Satellite manufacturing and space services', region: 'Europe', headquarters: 'Toulouse, France', foundedYear: 2005, baseRevenueUsdBn: 14.2, annualGrowthPct: 8.6, operatingMarginPct: 9.8, leverageRatio: 0.86, capexPct: 18.5, researchIntensityPct: 10.2, employeeCount: 21000, competitiveStrength: 73, cyclicality: 0.88, valuationMultiple: 4, moat: 'Flight-qualified components and long-term institutional contracts', strategy: 'Build recurring satellite services on a foundation of qualified hardware.' }),
  defineCompany({ id: 'meridian-defense', name: 'Meridian Defense Technologies', sectorId: 'aerospace', subIndustry: 'Defense electronics and mission systems', region: 'North America', headquarters: 'Arlington, United States', foundedYear: 1961, baseRevenueUsdBn: 31, annualGrowthPct: 4.8, operatingMarginPct: 11.7, leverageRatio: 0.58, capexPct: 5.4, researchIntensityPct: 6.8, employeeCount: 58000, competitiveStrength: 82, cyclicality: 0.42, valuationMultiple: 2.7, moat: 'Security accreditation, certification and long procurement cycles', strategy: 'Maintain program execution and protect engineering capability.' }),

  defineCompany({ id: 'graystone-advisory', name: 'Graystone Advisory Partners', sectorId: 'professional', subIndustry: 'Management and transaction advisory', region: 'Europe', headquarters: 'Frankfurt, Germany', foundedYear: 1993, baseRevenueUsdBn: 6.8, annualGrowthPct: 5.8, operatingMarginPct: 19.4, leverageRatio: 0.18, capexPct: 1.4, researchIntensityPct: 1.8, employeeCount: 18500, competitiveStrength: 67, cyclicality: 0.78, valuationMultiple: 2.8, moat: 'Senior talent network and trusted institutional relationships', strategy: 'Protect utilization and premium specialization as client demand shifts.' }),
  defineCompany({ id: 'ledgerline-professional', name: 'Ledgerline Professional Services', sectorId: 'professional', subIndustry: 'Accounting, legal and assurance services', region: 'Asia-Pacific', headquarters: 'Singapore, Singapore', foundedYear: 1982, baseRevenueUsdBn: 14.8, annualGrowthPct: 4.9, operatingMarginPct: 16.8, leverageRatio: 0.22, capexPct: 1.8, researchIntensityPct: 2.1, employeeCount: 43000, competitiveStrength: 74, cyclicality: 0.54, valuationMultiple: 2.55, moat: 'Regulated expertise, client trust and global delivery processes', strategy: 'Standardize delivery while retaining specialist professional judgment.' }),
  defineCompany({ id: 'northstar-consulting', name: 'Northstar Consulting Group', sectorId: 'professional', subIndustry: 'Technology and operations consulting', region: 'North America', headquarters: 'Denver, United States', foundedYear: 2001, baseRevenueUsdBn: 4.9, annualGrowthPct: 7.2, operatingMarginPct: 14.1, leverageRatio: 0.12, capexPct: 1.2, researchIntensityPct: 3.4, employeeCount: 12600, competitiveStrength: 62, cyclicality: 0.84, valuationMultiple: 2.65, moat: 'Implementation playbooks and specialist technical teams', strategy: 'Shift toward outcome-based services and reusable delivery assets.' }),

  defineCompany({ id: 'everwell-facilities', name: 'Everwell Facilities Group', ticker: 'EVFG', exchangeId: 'idx', marketListingId: 'seed-everwell-facilities', sectorId: 'services', subIndustry: 'Facilities management and business services', region: 'Asia-Pacific', headquarters: 'Bandung, Indonesia', foundedYear: 1997, baseRevenueUsdBn: 7.4, annualGrowthPct: 6.5, operatingMarginPct: 8.8, leverageRatio: 0.34, capexPct: 3.2, researchIntensityPct: 0.6, employeeCount: 57000, competitiveStrength: 67, cyclicality: 0.58, valuationMultiple: 1.6, moat: 'Distributed service workforce and multi-site contracts', strategy: 'Improve contract retention through reliable service and workforce productivity.' }),
  defineCompany({ id: 'meridian-security', name: 'Meridian Security Services', sectorId: 'services', subIndustry: 'Security and risk operations', region: 'Middle East', headquarters: 'Dubai, United Arab Emirates', foundedYear: 2008, baseRevenueUsdBn: 5.8, annualGrowthPct: 7.1, operatingMarginPct: 10.2, leverageRatio: 0.28, capexPct: 2.6, researchIntensityPct: 0.7, employeeCount: 39000, competitiveStrength: 64, cyclicality: 0.52, valuationMultiple: 1.75, moat: 'Trusted workforce screening and long-duration service contracts', strategy: 'Invest in training and monitoring technology to raise contract quality.' }),
  defineCompany({ id: 'atlas-workforce-solutions', name: 'Atlas Workforce Solutions', sectorId: 'services', subIndustry: 'Staffing and workforce outsourcing', region: 'North America', headquarters: 'Atlanta, United States', foundedYear: 1989, baseRevenueUsdBn: 9.6, annualGrowthPct: 4.7, operatingMarginPct: 6.9, leverageRatio: 0.44, capexPct: 1.1, researchIntensityPct: 1.2, employeeCount: 18000, competitiveStrength: 63, cyclicality: 0.86, valuationMultiple: 1.3, moat: 'Employer relationships and candidate placement data', strategy: 'Increase specialist placement mix and reduce low-margin contract exposure.' }),

  defineCompany({ id: 'continental-grid-water', name: 'Continental Grid & Water', ticker: 'CGW', exchangeId: 'lse', marketListingId: 'seed-continental-grid', sectorId: 'utilities', subIndustry: 'Electricity transmission and water utilities', region: 'Europe', headquarters: 'Birmingham, United Kingdom', foundedYear: 1948, baseRevenueUsdBn: 29, annualGrowthPct: 3.4, operatingMarginPct: 23.8, leverageRatio: 1.28, capexPct: 22, researchIntensityPct: 1.3, employeeCount: 35000, competitiveStrength: 83, cyclicality: 0.28, valuationMultiple: 3.15, moat: 'Regulated network assets and essential-service infrastructure', strategy: 'Maintain resilience and invest in grid modernization within approved returns.' }),
  defineCompany({ id: 'aurora-utilities', name: 'Aurora Utilities Corporation', sectorId: 'utilities', subIndustry: 'Integrated power and district heating', region: 'Europe', headquarters: 'Stockholm, Sweden', foundedYear: 1963, baseRevenueUsdBn: 21, annualGrowthPct: 3.8, operatingMarginPct: 18.6, leverageRatio: 1.15, capexPct: 19, researchIntensityPct: 1.8, employeeCount: 26000, competitiveStrength: 77, cyclicality: 0.32, valuationMultiple: 2.8, moat: 'Grid access and regulated service territories', strategy: 'Upgrade assets while preserving affordability and system reliability.' }),
  defineCompany({ id: 'bluepeak-networks', name: 'BluePeak Energy Networks', sectorId: 'utilities', subIndustry: 'Power distribution and smart-grid services', region: 'Asia-Pacific', headquarters: 'Seoul, South Korea', foundedYear: 1990, baseRevenueUsdBn: 12.4, annualGrowthPct: 5.2, operatingMarginPct: 15.7, leverageRatio: 0.94, capexPct: 17.5, researchIntensityPct: 2.6, employeeCount: 17000, competitiveStrength: 71, cyclicality: 0.4, valuationMultiple: 2.95, moat: 'Grid-control software and operating data', strategy: 'Deploy automation and demand management to improve network efficiency.' }),

  defineCompany({ id: 'atlas-learning-media', name: 'Atlas Learning Media', ticker: 'ATLM', exchangeId: 'tse', marketListingId: 'seed-atlas-learning', sectorId: 'education_media', subIndustry: 'Digital learning and educational publishing', region: 'Asia-Pacific', headquarters: 'Tokyo, Japan', foundedYear: 2002, baseRevenueUsdBn: 8.9, annualGrowthPct: 8.1, operatingMarginPct: 13.2, leverageRatio: 0.2, capexPct: 4.5, researchIntensityPct: 5.8, employeeCount: 16000, competitiveStrength: 69, cyclicality: 0.62, valuationMultiple: 3.1, moat: 'Curriculum partnerships and proprietary learning content', strategy: 'Grow recurring institutional subscriptions and learner engagement.' }),
  defineCompany({ id: 'northstar-studios', name: 'Northstar Studios', sectorId: 'education_media', subIndustry: 'Film, television and digital entertainment', region: 'North America', headquarters: 'Vancouver, Canada', foundedYear: 1986, baseRevenueUsdBn: 13.6, annualGrowthPct: 5.9, operatingMarginPct: 12.4, leverageRatio: 0.68, capexPct: 5.6, researchIntensityPct: 1.1, employeeCount: 12000, competitiveStrength: 75, cyclicality: 1.05, valuationMultiple: 3.35, moat: 'Content library and distribution rights', strategy: 'Balance owned intellectual property with disciplined production budgets.' }),
  defineCompany({ id: 'brightpath-education', name: 'Brightpath Education Group', sectorId: 'education_media', subIndustry: 'Private education and vocational training', region: 'Latin America', headquarters: 'Santiago, Chile', foundedYear: 1995, baseRevenueUsdBn: 3.7, annualGrowthPct: 6.7, operatingMarginPct: 11.5, leverageRatio: 0.36, capexPct: 6.8, researchIntensityPct: 1.9, employeeCount: 21000, competitiveStrength: 61, cyclicality: 0.48, valuationMultiple: 2.2, moat: 'Accredited learning pathways and employer partnerships', strategy: 'Expand employability-led programs and improve student completion.' }),
]);


type SectorArchetype = {
  subIndustry: string; growth: number; margin: number; leverage: number; capex: number;
  research: number; employeesPerBillion: number; cyclicality: number; multiple: number;
  moat: string; strategy: string;
};

const SECTOR_ARCHETYPES: Record<SectorId, SectorArchetype> = {
  food: { subIndustry: 'Food production and consumer brands', growth: 4.2, margin: 8.4, leverage: 0.62, capex: 4.2, research: 0.9, employeesPerBillion: 1650, cyclicality: 0.68, multiple: 1.8, moat: 'Procurement scale, food safety systems and distribution access', strategy: 'Defend category share through sourcing efficiency, brand depth and product innovation.' },
  retail: { subIndustry: 'Omnichannel retail and distribution', growth: 5.1, margin: 5.2, leverage: 0.78, capex: 4.8, research: 0.8, employeesPerBillion: 2350, cyclicality: 0.74, multiple: 1.5, moat: 'Store density, supplier terms and fulfilment economics', strategy: 'Improve inventory turns and customer reach while protecting unit economics.' },
  manufacturing: { subIndustry: 'Advanced industrial manufacturing', growth: 4.8, margin: 12.2, leverage: 0.72, capex: 8.8, research: 3.2, employeesPerBillion: 980, cyclicality: 0.94, multiple: 2.2, moat: 'Process know-how, certification and installed customer base', strategy: 'Raise factory utilization and compound process capabilities through disciplined capital investment.' },
  logistics: { subIndustry: 'Integrated freight and supply-chain services', growth: 5.2, margin: 8.7, leverage: 0.9, capex: 8.6, research: 1.2, employeesPerBillion: 1260, cyclicality: 0.96, multiple: 1.8, moat: 'Network density, route rights and long-duration shipper contracts', strategy: 'Optimize network utilization and diversify corridors without overcommitting fixed capacity.' },
  realestate: { subIndustry: 'Commercial, residential and industrial property', growth: 4.1, margin: 25.5, leverage: 1.28, capex: 27, research: 0.3, employeesPerBillion: 390, cyclicality: 1.08, multiple: 3.1, moat: 'Land access, location quality and planning permissions', strategy: 'Manage refinancing and occupancy risk while allocating capital across property cycles.' },
  finance: { subIndustry: 'Banking, insurance and financial services', growth: 5.2, margin: 21.5, leverage: 9.1, capex: 2.1, research: 1.5, employeesPerBillion: 690, cyclicality: 0.72, multiple: 3, moat: 'Depositor trust, underwriting data and regulated distribution', strategy: 'Balance risk-adjusted returns with liquidity, capital adequacy and underwriting discipline.' },
  tech: { subIndustry: 'Software, cloud and semiconductor platforms', growth: 9.8, margin: 22.5, leverage: 0.42, capex: 13.5, research: 10.2, employeesPerBillion: 430, cyclicality: 0.86, multiple: 6.2, moat: 'Technical IP, developer adoption and switching costs', strategy: 'Reinvest in R&D and infrastructure while defending platform economics.' },
  energy: { subIndustry: 'Integrated energy and power infrastructure', growth: 3.8, margin: 14.2, leverage: 0.72, capex: 12.8, research: 1.8, employeesPerBillion: 520, cyclicality: 0.92, multiple: 2.3, moat: 'Resource access, physical infrastructure and long-term contracts', strategy: 'Protect supply reliability and balance commodity exposure with long-cycle capital projects.' },
  healthcare: { subIndustry: 'Healthcare products, services and life sciences', growth: 7.1, margin: 14.2, leverage: 0.58, capex: 6.5, research: 8.2, employeesPerBillion: 1120, cyclicality: 0.46, multiple: 3.9, moat: 'Clinical evidence, regulatory approvals and provider relationships', strategy: 'Allocate R&D around evidence, quality systems and durable patient demand.' },
  frontier_biotech: { subIndustry: 'Frontier biotechnology and space medicine', growth: 10.5, margin: 8.2, leverage: 0.64, capex: 18.5, research: 22, employeesPerBillion: 1450, cyclicality: 0.82, multiple: 5.6, moat: 'Clinical pipeline, process IP, biologics capability and mission-health qualification', strategy: 'Stage research and clinical investment around evidence, licensing milestones and funding runway.' },
  aerospace: { subIndustry: 'Aerospace systems and advanced platforms', growth: 6.4, margin: 11.2, leverage: 0.74, capex: 14.8, research: 9.5, employeesPerBillion: 760, cyclicality: 0.7, multiple: 3.8, moat: 'Certification, engineering know-how and long procurement cycles', strategy: 'Protect mission reliability and engineering capacity while managing program execution risk.' },
  professional: { subIndustry: 'Advisory and specialist professional services', growth: 5.4, margin: 16.5, leverage: 0.2, capex: 1.8, research: 2.2, employeesPerBillion: 1720, cyclicality: 0.76, multiple: 2.8, moat: 'Specialist talent, trusted relationships and regulatory expertise', strategy: 'Protect utilization and client trust while shifting toward higher-value specialist work.' },
  services: { subIndustry: 'Business, workforce and operational services', growth: 5.2, margin: 9.1, leverage: 0.38, capex: 2.8, research: 1.1, employeesPerBillion: 2150, cyclicality: 0.62, multiple: 1.8, moat: 'Distributed workforce, service quality and contract retention', strategy: 'Improve labor productivity and contract quality without compromising service delivery.' },
  utilities: { subIndustry: 'Regulated utilities and essential infrastructure', growth: 3.8, margin: 20.5, leverage: 1.18, capex: 21, research: 1.8, employeesPerBillion: 560, cyclicality: 0.32, multiple: 3, moat: 'Regulated networks, concession rights and essential-service demand', strategy: 'Maintain system reliability while funding long-term infrastructure renewal.' },
  education_media: { subIndustry: 'Education, publishing and digital media', growth: 5.8, margin: 13.2, leverage: 0.48, capex: 5.2, research: 3.6, employeesPerBillion: 1380, cyclicality: 0.72, multiple: 3, moat: 'Content libraries, institutional relationships and licensed intellectual property', strategy: 'Grow recurring audience and institutional revenue while managing content and acquisition costs.' },
};

const COMPANY_NAME_PREFIXES = [
  'Alden', 'Aster', 'Bell', 'Bracken', 'Calder', 'Cedar', 'Cinder', 'Corven', 'Dale', 'Dovetail',
  'Elder', 'Elowen', 'Ever', 'Fallow', 'Fenwick', 'Glen', 'Harbor', 'Hollow', 'Iron', 'Juniper',
  'Lark', 'Linden', 'Morrow', 'North', 'Oak', 'Peregrine', 'Quarry', 'Raven', 'Redwood', 'Silver',
  'Stone', 'Thorn', 'Valewood', 'Westridge', 'Wildmere', 'Yellow',
] as const;
const COMPANY_NAME_ENDINGS = [
  'mere', 'croft', 'brook', 'wick', 'haven', 'ridge', 'ford', 'vale', 'watch', 'field',
  'crest', 'gate', 'point', 'spire', 'shore', 'stead', 'works', 'mark', 'well', 'reach',
  'glade', 'moor', 'fall', 'stone', 'bay', 'cove', 'heath', 'wood', 'port', 'run',
  'park', 'mill', 'cross', 'bridge', 'view', 'lane', 'hollow', 'crest',
] as const;
const COMPANY_LOCATIONS = [
  { region: 'North America', headquarters: ['Denver, United States', 'Austin, United States', 'Toronto, Canada', 'Monterrey, Mexico'] },
  { region: 'Europe', headquarters: ['Copenhagen, Denmark', 'Rotterdam, Netherlands', 'Frankfurt, Germany', 'Manchester, United Kingdom'] },
  { region: 'Asia-Pacific', headquarters: ['Nagoya, Japan', 'Seoul, South Korea', 'Singapore, Singapore', 'Surabaya, Indonesia', 'Melbourne, Australia'] },
  { region: 'Middle East', headquarters: ['Abu Dhabi, United Arab Emirates', 'Riyadh, Saudi Arabia', 'Doha, Qatar'] },
  { region: 'Latin America', headquarters: ['São Paulo, Brazil', 'Santiago, Chile', 'Bogotá, Colombia'] },
  { region: 'Africa', headquarters: ['Johannesburg, South Africa', 'Nairobi, Kenya', 'Casablanca, Morocco'] },
] as const;
const GENERATED_EXCHANGES: readonly MarketExchangeId[] = ['nyse', 'nasdaq', 'lse', 'tse', 'idx'];
const GENERATED_PUBLIC_COMPANY_COUNT = 80;
const GENERATED_COMPANY_COUNT = 458;
const GENERATED_COMPANY_DESCRIPTORS: Record<SectorId, string> = {
  food: 'Foods Group', retail: 'Commerce Group', manufacturing: 'Industrial Systems', logistics: 'Logistics Group',
  realestate: 'Property Holdings', finance: 'Financial Group', tech: 'Technology Systems', energy: 'Energy Holdings',
  healthcare: 'Health Group', aerospace: 'Aerospace Systems', professional: 'Advisory Partners', services: 'Services Group',
  utilities: 'Utility Holdings', education_media: 'Learning & Media Group',
  frontier_biotech: 'Frontier Biotech Group',
};

// Retain the old 14-sector deterministic seed cycle; redirect only a controlled share of
// legacy Healthcare slots to Frontier so existing generated-company identities stay stable.
const GENERATED_LEGACY_SECTOR_ORDER = [...SECTORS]
  .filter((sector) => sector.id !== 'frontier_biotech')
  .sort((left, right) => left.order - right.order);

function buildGeneratedGlobalCompanies(): GlobalCorporateCompanyProfile[] {
  return Array.from({ length: GENERATED_COMPANY_COUNT }, (_, index) => {
    const rank = index + 43;
    const legacySector = GENERATED_LEGACY_SECTOR_ORDER[index % GENERATED_LEGACY_SECTOR_ORDER.length];
    const useFrontier = legacySector.id === 'healthcare' && Math.floor(index / GENERATED_LEGACY_SECTOR_ORDER.length) % 3 === 2;
    const sector = useFrontier
      ? SECTORS.find((candidate) => candidate.id === 'frontier_biotech') ?? legacySector
      : legacySector;
    const archetype = SECTOR_ARCHETYPES[sector.id];
    const location = COMPANY_LOCATIONS[index % COMPANY_LOCATIONS.length];
    const prefix = COMPANY_NAME_PREFIXES[index % COMPANY_NAME_PREFIXES.length];
    const ending = COMPANY_NAME_ENDINGS[Math.floor(index / COMPANY_NAME_PREFIXES.length) % COMPANY_NAME_ENDINGS.length];
    const companyName = prefix + ending + ' ' + GENERATED_COMPANY_DESCRIPTORS[sector.id];
    const listed = index < GENERATED_PUBLIC_COMPANY_COUNT;
    const revenuePosition = index / (GENERATED_COMPANY_COUNT - 1);
    const baseRevenueUsdBn = 68 * Math.pow(1 - revenuePosition, 1.08) + 3.8;
    const variation = ((index * 17) % 9) - 4;
    const companySeed: CompanySeed = {
      id: 'world-firm-' + String(rank).padStart(3, '0'),
      name: companyName,
      sectorId: sector.id,
      subIndustry: archetype.subIndustry,
      region: location.region,
      headquarters: location.headquarters[index % location.headquarters.length],
      foundedYear: 1955 + ((index * 13) % 68),
      baseRevenueUsdBn,
      annualGrowthPct: Math.max(-2, archetype.growth + variation * 0.32),
      operatingMarginPct: Math.max(1, archetype.margin + variation * 0.22),
      leverageRatio: archetype.leverage * (0.88 + (index % 5) * 0.08),
      capexPct: archetype.capex * (0.86 + (index % 4) * 0.1),
      researchIntensityPct: archetype.research * (0.86 + (index % 4) * 0.1),
      employeeCount: Math.max(850, Math.round(baseRevenueUsdBn * archetype.employeesPerBillion * (0.9 + (index % 7) * 0.03))),
      competitiveStrength: Math.max(42, Math.min(94, 83 - revenuePosition * 22 + variation * 0.45)),
      cyclicality: Math.min(1.4, archetype.cyclicality * (0.9 + (index % 5) * 0.045)),
      valuationMultiple: archetype.multiple * (0.94 + (index % 4) * 0.04),
      moat: archetype.moat,
      strategy: archetype.strategy,
    };
    if (listed) {
      companySeed.ticker = 'F' + String(rank).padStart(3, '0');
      companySeed.exchangeId = GENERATED_EXCHANGES[index % GENERATED_EXCHANGES.length];
      companySeed.marketListingId = 'seed-world-firm-' + String(rank).padStart(3, '0');
    }
    return defineCompany(companySeed);
  });
}

export const GLOBAL_CORPORATE_COMPANIES: readonly GlobalCorporateCompanyProfile[] = Object.freeze([
  ...GLOBAL_CORPORATE_CORE_COMPANIES,
  ...buildGeneratedGlobalCompanies(),
]);

const SECONDS_PER_DAY = 86_400;
const SECONDS_PER_YEAR = 365.2425 * SECONDS_PER_DAY;
const BUSINESS_CYCLE_SECONDS = 120 * SECONDS_PER_DAY;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function stablePhase(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4_294_967_296 * Math.PI * 2;
}

function getCyclePhase(progress: number): GlobalCorporateCompanyMetrics['cyclePhase'] {
  if (progress < 0.25) return 'expansion';
  if (progress < 0.5) return 'peak';
  if (progress < 0.75) return 'contraction';
  return 'recovery';
}

/** Derives synthetic company fundamentals from the canonical world clock. */
export function computeGlobalCorporateUniverse(
  worldTime: Pick<WorldTimeState, 'elapsedSeconds'>
): GlobalCorporateUniverseSnapshot {
  const elapsedSeconds = Number.isFinite(worldTime?.elapsedSeconds)
    ? Math.max(0, worldTime.elapsedSeconds)
    : 0;
  const cycleProgress = (elapsedSeconds % BUSINESS_CYCLE_SECONDS) / BUSINESS_CYCLE_SECONDS;
  const macroWave = Math.sin(cycleProgress * Math.PI * 2);
  const cyclePhase = getCyclePhase(cycleProgress);
  const simulatedYears = Math.min(25, elapsedSeconds / SECONDS_PER_YEAR);

  const companyMetrics = GLOBAL_CORPORATE_COMPANIES.map((profile) => {
    const companyWave = Math.sin(
      elapsedSeconds / (BUSINESS_CYCLE_SECONDS * (0.55 + profile.cyclicality * 0.35)) + stablePhase(profile.id)
    );
    const growthFactor = Math.pow(1 + profile.annualGrowthPct / 100, simulatedYears);
    const demandFactor = clamp(
      1 + macroWave * 0.016 * profile.cyclicality + companyWave * 0.008 * profile.cyclicality,
      0.94,
      1.06
    );
    const revenueUsdBn = Math.max(0.01, profile.baseRevenueUsdBn * growthFactor * demandFactor);
    const operatingMarginPct = clamp(
      profile.operatingMarginPct + macroWave * 1.6 * profile.cyclicality + companyWave * 0.8 * profile.cyclicality,
      -15,
      45
    );
    const operatingProfitUsdBn = revenueUsdBn * operatingMarginPct / 100;
    const valuationQuality = clamp(
      0.82 + (operatingMarginPct / 100) * 0.65 + (profile.competitiveStrength - 65) / 500,
      0.58,
      1.28
    );
    const estimatedEnterpriseValueUsdBn = Math.max(
      revenueUsdBn * 0.2,
      revenueUsdBn * profile.valuationMultiple * valuationQuality
    );
    const leverageRatio = Math.max(0, profile.leverageRatio * (1 - macroWave * 0.018));
    const employeeCount = Math.max(
      1,
      Math.round(profile.employeeCount * Math.pow(revenueUsdBn / profile.baseRevenueUsdBn, 0.28))
    );
    const competitiveIndex = clamp(
      profile.competitiveStrength
        + (operatingMarginPct - profile.operatingMarginPct) * 0.75
        + companyWave * 1.7 * profile.cyclicality,
      0,
      100
    );
    const financialHealth: CorporateFinancialHealth =
      operatingMarginPct < 0 || (profile.sectorId === 'finance' ? leverageRatio > 11.5 : leverageRatio > 1.65)
        ? 'distressed'
        : operatingMarginPct < 5 || (profile.sectorId === 'finance' ? leverageRatio > 10 : leverageRatio > 1.2)
          ? 'watch'
          : operatingMarginPct >= 12 && (profile.sectorId === 'finance' ? leverageRatio < 9 : leverageRatio < 0.9)
            ? 'strong'
            : 'stable';

    return {
      profile,
      revenueUsdBn,
      operatingProfitUsdBn,
      estimatedEnterpriseValueUsdBn,
      annualGrowthPct: clamp(
        profile.annualGrowthPct + macroWave * 1.4 * profile.cyclicality + companyWave * 0.45,
        -20,
        35
      ),
      operatingMarginPct,
      leverageRatio,
      employeeCount,
      competitiveIndex,
      financialHealth,
      cyclePhase,
      sourceClassification: 'SIMULATED' as const,
    };
  });

  const sectorRevenueTotals = new Map<SectorId, number>();
  const companiesBySector = new Map<SectorId, typeof companyMetrics>();
  for (const company of companyMetrics) {
    sectorRevenueTotals.set(company.profile.sectorId, (sectorRevenueTotals.get(company.profile.sectorId) ?? 0) + company.revenueUsdBn);
    const peers = companiesBySector.get(company.profile.sectorId) ?? [];
    peers.push(company);
    companiesBySector.set(company.profile.sectorId, peers);
  }
  const sectorRankByCompanyId = new Map<string, number>();
  for (const peers of companiesBySector.values()) {
    peers.sort((left, right) => right.revenueUsdBn - left.revenueUsdBn || left.profile.id.localeCompare(right.profile.id));
    peers.forEach((company, index) => sectorRankByCompanyId.set(company.profile.id, index + 1));
  }
  const companies: GlobalCorporateCompanyMetrics[] = companyMetrics.map((company) => ({
    ...company,
    sectorRank: sectorRankByCompanyId.get(company.profile.id) ?? 1,
    catalogueRevenueSharePct: company.revenueUsdBn / Math.max(0.000001, sectorRevenueTotals.get(company.profile.sectorId) ?? company.revenueUsdBn) * 100,
  }));
  return {
    version: GLOBAL_CORPORATE_UNIVERSE_VERSION,
    baselineDate: GLOBAL_CORPORATE_BASELINE_DATE,
    elapsedDays: elapsedSeconds / SECONDS_PER_DAY,
    cyclePhase,
    companies,
    companyCount: companies.length,
    listedCompanyCount: companies.filter((company) => company.profile.ownership === 'public').length,
    privateCompanyCount: companies.filter((company) => company.profile.ownership === 'private').length,
    sectorCount: new Set(companies.map((company) => company.profile.sectorId)).size,
    aggregateRevenueUsdBn: companies.reduce((total, company) => total + company.revenueUsdBn, 0),
    dataClassification: 'FICTIONAL_COMPANIES_SIMULATED_FINANCIALS',
  };
}

export function validateGlobalCorporateUniverse(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  const tickers = new Set<string>();
  const sectors = new Set<string>();
  const listingIds = new Set<string>();

  for (const company of GLOBAL_CORPORATE_COMPANIES) {
    if (ids.has(company.id)) errors.push('Duplicate company id: ' + company.id);
    ids.add(company.id);
    if (names.has(company.name.toLowerCase())) errors.push('Duplicate company name: ' + company.name);
    names.add(company.name.toLowerCase());
    sectors.add(company.sectorId);
    if (!(company.baseRevenueUsdBn > 0) || !Number.isFinite(company.baseRevenueUsdBn)) errors.push('Invalid baseline revenue: ' + company.id);
    if (company.operatingMarginPct < -15 || company.operatingMarginPct > 45) errors.push('Invalid operating margin: ' + company.id);
    if (company.annualGrowthPct < -20 || company.annualGrowthPct > 35) errors.push('Invalid growth assumption: ' + company.id);
    if (company.competitiveStrength < 0 || company.competitiveStrength > 100) errors.push('Invalid competitive strength: ' + company.id);
    if (company.ticker) {
      if (tickers.has(company.ticker)) errors.push('Duplicate ticker: ' + company.ticker);
      tickers.add(company.ticker);
    }
    if (company.marketListingId) {
      if (listingIds.has(company.marketListingId)) errors.push('Duplicate market listing: ' + company.marketListingId);
      listingIds.add(company.marketListingId);
    }
    if (company.ownership === 'public' && (!company.ticker || !company.exchangeId || !company.marketListingId)) {
      errors.push('Public company is missing a market listing: ' + company.id);
    }
    if (company.ownership === 'private' && (company.ticker || company.exchangeId || company.marketListingId)) {
      errors.push('Private company has a public listing: ' + company.id);
    }
  }
  if (sectors.size !== SECTORS.length) errors.push('Expected coverage of all ' + SECTORS.length + ' sectors; found ' + sectors.size);
  return { valid: errors.length === 0, errors };
}
