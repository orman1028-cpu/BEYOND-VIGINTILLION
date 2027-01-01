import type { JurisdictionId, JurisdictionRuleVersion, RegulatoryDomain } from './types';

const CHECKED = '2026-12-25';
const COVERAGE = (
  overrides: Partial<Record<RegulatoryDomain, 'verified' | 'partial' | 'missing'>> = {}
): Record<RegulatoryDomain, 'verified' | 'partial' | 'missing'> => ({
  sanctions: 'missing',
  exportControl: 'missing',
  foreignInvestment: 'missing',
  customs: 'missing',
  transferPricing: 'partial',
  indirectTax: 'partial',
  labor: 'missing',
  directTax: 'partial',
  permanentEstablishment: 'missing',
  treatyWithholding: 'missing',
  pillarTwo: 'partial',
  ...overrides,
});

const INDONESIA_RULE_BASE: JurisdictionRuleVersion = {
    jurisdictionId: 'ID', jurisdictionName: 'Indonesia', versionId: 'ID-2026-12-25-v1',
    effectiveFrom: '2025-01-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'IDR',
    corporateTaxBands: [{ incomeCategory: 'general', minimumInclusive: 0, maximumExclusive: null, rate: 0.22, currency: 'IDR', confidence: 'VERIFIED_STATUTE' }],
    corporateTaxNotes: ['General corporate income tax reference rate. Conditional incentives, small-business regimes and listed-company reductions are not evaluated by this baseline.'],
    indirectTax: {
      systemType: 'VAT', statutoryRate: 0.12, baseMultiplier: 11 / 12,
      categoryRates: [{ category: 'non_luxury_general', rate: 0.12, confidence: 'VERIFIED_STATUTE' }],
      subnationalRulesRequired: false, zeroRatedExports: true, exemptInputCredit: 'depends',
      notes: ['For the general non-luxury treatment represented here, 12% statutory VAT is applied to a 11/12 tax base (effective 11%). Luxury goods and special DPP regimes need separate classification.'],
    },
    moduleCoverage: COVERAGE(),
    sourceRefs: [
      { title: 'DJP — Corporate income tax rate (22%)', url: 'https://pajak.go.id/id/peraturan/MdMzuqBYlx', publisher: 'Direktorat Jenderal Pajak', checkedAt: CHECKED },
      { title: 'DJP — PPN 2025 and PMK 131/2024 treatment', url: 'https://pajak.go.id/id/siaran-pers/ppn-2025-kebijakan-baru-beban-pajak-tetap-ringan-untuk-masyarakat', publisher: 'Direktorat Jenderal Pajak', checkedAt: CHECKED },
      { title: 'BPS Regulation No. 7/2025 — KBLI 2025', url: 'https://jdih.bps.go.id/', publisher: 'Badan Pusat Statistik', checkedAt: CHECKED },
    ],
};

export const JURISDICTION_RULEBOOK: Record<JurisdictionId, JurisdictionRuleVersion[]> = {
  ID: [
    { ...INDONESIA_RULE_BASE, effectiveTo: '2026-04-21' },
    {
      ...INDONESIA_RULE_BASE,
      versionId: 'ID-2026-04-22-v2',
      effectiveFrom: '2026-04-22',
      effectiveTo: null,
      corporateTaxNotes: [
        ...INDONESIA_RULE_BASE.corporateTaxNotes,
        'PP 20/2026 retains the 0.5% final turnover regime for eligible taxpayers with turnover up to IDR 4.8 billion, subject to taxpayer status, remaining use period and exclusions.',
        'Bribes, gratuities and other prohibited corrupt payments, including payments to foreign public officials, are non-deductible and must be added back in the tax computation.',
      ],
      taxAdjustments: {
        nonDeductibleExpenseCategories: ['bribe', 'gratification', 'corrupt_payment', 'foreign_public_official_gift'],
        smallBusinessFinalTax: {
          name: 'PPh Final peredaran bruto tertentu',
          rate: 0.005,
          annualGrossTurnoverCap: 4_800_000_000,
          turnoverAllowanceByTaxpayerKind: { individual: 500_000_000 },
          currency: 'IDR',
          effectiveFrom: '2026-04-22',
          eligibleTaxpayerKinds: ['individual', 'one_person_company', 'cooperative'],
          exclusions: ['professional independent personal services', 'foreign-source income taxed abroad', 'income subject to another final tax regime', 'income excluded from tax objects', 'taxpayers opting for general tax treatment', 'taxpayer eligibility or utilization period not confirmed'],
          evidenceRequired: true,
        },
      },
      withholdingRules: [
        { paymentType: 'INTEREST', scope: 'DOMESTIC', rate: 0.15, currency: 'IDR', confidence: 'VERIFIED_STATUTE', note: 'PPh 23 gross rate for interest, subject to statutory exceptions.' },
        { paymentType: 'ROYALTY', scope: 'DOMESTIC', rate: 0.15, currency: 'IDR', confidence: 'VERIFIED_STATUTE', note: 'PPh 23 gross rate for royalties.' },
        { paymentType: 'SERVICES', scope: 'DOMESTIC', rate: 0.02, currency: 'IDR', confidence: 'VERIFIED_STATUTE', note: 'PPh 23 gross rate for specified services; classification and exceptions apply.' },
        { paymentType: 'DIVIDEND', scope: 'NON_RESIDENT', rate: 0.2, currency: 'IDR', confidence: 'BASELINE_ESTIMATE', note: 'PPh 26 domestic-law baseline; valid DTA/SKD may change the outcome and is not auto-applied.' },
        { paymentType: 'INTEREST', scope: 'NON_RESIDENT', rate: 0.2, currency: 'IDR', confidence: 'BASELINE_ESTIMATE', note: 'PPh 26 domestic-law baseline; treaty relief requires residence and beneficial-owner evidence.' },
        { paymentType: 'ROYALTY', scope: 'NON_RESIDENT', rate: 0.2, currency: 'IDR', confidence: 'BASELINE_ESTIMATE', note: 'PPh 26 domestic-law baseline; treaty relief requires residence and beneficial-owner evidence.' },
        { paymentType: 'SERVICES', scope: 'NON_RESIDENT', rate: 0.2, currency: 'IDR', confidence: 'BASELINE_ESTIMATE', note: 'PPh 26 service-payment baseline; source and treaty classification must be checked.' },
      ],
      sourceRefs: [
        ...INDONESIA_RULE_BASE.sourceRefs,
        { title: 'DJP — PP No. 20 Tahun 2026 (PPh 0.5%, IDR 4.8bn threshold and non-deductible bribes)', url: 'https://www.pajak.go.id/id/peraturan/2v3qBj01rD-20-tahun-2026', publisher: 'Direktorat Jenderal Pajak', checkedAt: '2026-12-25' },
        { title: 'DJP — PPh Pasal 23/26 education material, 6 October 2026', url: 'https://www.pajak.go.id/id/edukasi-pajak/sumber-belajar-pajak/699-materi-edukasi', publisher: 'Direktorat Jenderal Pajak', checkedAt: '2026-12-25' },
      ],
    },
  ],
  SG: [{
    jurisdictionId: 'SG', jurisdictionName: 'Singapore', versionId: 'SG-2026-12-25-v1',
    effectiveFrom: '2026-01-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'SGD',
    corporateTaxBands: [{ incomeCategory: 'general', minimumInclusive: 0, maximumExclusive: null, rate: 0.17, currency: 'SGD', confidence: 'VERIFIED_STATUTE' }],
    corporateTaxNotes: ['The 2026 Year of Assessment corporate tax rebate and cash grant are not included because eligibility and caps are conditional.'],
    indirectTax: {
      systemType: 'GST', statutoryRate: 0.09, baseMultiplier: 1,
      categoryRates: [{ category: 'standard', rate: 0.09, confidence: 'VERIFIED_STATUTE' }],
      subnationalRulesRequired: false, zeroRatedExports: true, exemptInputCredit: 'depends',
      notes: ['GST standard rate reference. Zero-rated and exempt supplies remain transaction-classification dependent.'],
    },
    moduleCoverage: COVERAGE(),
    withholdingRules: [
      { paymentType: 'INTEREST', scope: 'NON_RESIDENT', rate: 0.15, currency: 'SGD', confidence: 'VERIFIED_STATUTE', note: 'Domestic withholding rate for interest and loan-related payments; treaty reductions require evidence.' },
      { paymentType: 'ROYALTY', scope: 'NON_RESIDENT', rate: 0.10, currency: 'SGD', confidence: 'VERIFIED_STATUTE', note: 'Domestic withholding rate for most royalty/IP payments; payment classification and special concessions apply.' },
      { paymentType: 'MOVABLE_PROPERTY_RENT', scope: 'NON_RESIDENT', rate: 0.15, currency: 'SGD', confidence: 'VERIFIED_STATUTE', note: 'Rent or payments for use of movable property.' },
      { paymentType: 'SERVICES', scope: 'NON_RESIDENT', rate: 0.17, currency: 'SGD', confidence: 'VERIFIED_STATUTE', note: 'Management/technical service payments to non-resident companies; source and service location matter.' },
      { paymentType: 'DIVIDEND', scope: 'NON_RESIDENT', rate: 0, currency: 'SGD', confidence: 'VERIFIED_STATUTE', note: 'Singapore one-tier corporate tax system; confirm distribution is a dividend and not another payment category.' },
    ],
    sourceRefs: [
      { title: 'IRAS — Corporate income tax rate and YA 2026 rebate', url: 'https://www.iras.gov.sg/taxes/corporate-income-tax/basics-of-corporate-income-tax/corporate-income-tax-rate-rebates-and-tax-exemption-schemes', publisher: 'Inland Revenue Authority of Singapore', checkedAt: CHECKED },
      { title: 'IRAS — GST rates', url: 'https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/basics-of-gst/gst-rates', publisher: 'Inland Revenue Authority of Singapore', checkedAt: CHECKED },
      { title: 'IRAS — Types of payment and applicable withholding tax rates', url: 'https://www.iras.gov.sg/taxes/withholding-tax/basics-of-withholding-tax/types-of-payment-and-withholding-tax-rates', publisher: 'Inland Revenue Authority of Singapore', checkedAt: CHECKED },
    ],
  }],
  US: [{
    jurisdictionId: 'US', jurisdictionName: 'United States', versionId: 'US-2026-12-25-v1',
    effectiveFrom: '2018-01-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'USD',
    corporateTaxBands: [{ incomeCategory: 'general', minimumInclusive: 0, maximumExclusive: null, rate: 0.21, currency: 'USD', confidence: 'VERIFIED_STATUTE' }],
    corporateTaxNotes: ['Federal C corporation rate only. State and local corporate taxes, entity classification, credits and apportionment are not included.'],
    indirectTax: {
      systemType: 'US_SALES_TAX', statutoryRate: null, baseMultiplier: null, categoryRates: [],
      subnationalRulesRequired: true, zeroRatedExports: false, exemptInputCredit: 'unknown',
      notes: ['The United States has no federal VAT. State and local sales/use tax rates and nexus rules must be resolved by subnational jurisdiction.'],
    },
    moduleCoverage: COVERAGE({ indirectTax: 'missing' }),
    withholdingRules: [
      { paymentType: 'DIVIDEND', scope: 'NON_RESIDENT', rate: 0.30, currency: 'USD', confidence: 'VERIFIED_STATUTE', note: 'Default Chapter 3 withholding on US-source FDAP dividends; exceptions, portfolio interest and treaties require documentation.' },
      { paymentType: 'INTEREST', scope: 'NON_RESIDENT', rate: 0.30, currency: 'USD', confidence: 'VERIFIED_STATUTE', note: 'General US-source FDAP rate; qualifying portfolio interest and treaty cases may be exempt or reduced.' },
      { paymentType: 'ROYALTY', scope: 'NON_RESIDENT', rate: 0.30, currency: 'USD', confidence: 'VERIFIED_STATUTE', note: 'General US-source royalty rate; treaty relief requires valid withholding documentation.' },
      { paymentType: 'SERVICES', scope: 'NON_RESIDENT', rate: null, currency: 'USD', confidence: 'BASELINE_ESTIMATE', note: 'No blanket 30% rate is applied to service fees. Source, place of performance, contractor status and effectively connected income require separate analysis.' },
    ],
    sourceRefs: [
      { title: 'IRS — Corporation tax calculation at 21%', url: 'https://www.irs.gov/irm/part21/irm_21-007-004r', publisher: 'Internal Revenue Service', checkedAt: CHECKED },
      { title: 'South Dakota v. Wayfair — U.S. Supreme Court', url: 'https://www.supremecourt.gov/opinions/17pdf/17-494_j4el.pdf', publisher: 'Supreme Court of the United States', checkedAt: CHECKED },
      { title: 'IRS — U.S.-source FDAP withholding at 30% or lower treaty rate', url: 'https://www.irs.gov/individuals/international-taxpayers/fixed-determinable-annual-or-periodical-fdap-income', publisher: 'Internal Revenue Service', checkedAt: CHECKED },
      { title: 'IRS — Non-resident dividend and royalty withholding', url: 'https://www.irs.gov/individuals/international-taxpayers/federal-income-tax-withholding-and-reporting-on-other-kinds-of-us-source-income-paid-to-nonresident-aliens', publisher: 'Internal Revenue Service', checkedAt: CHECKED },
    ],
  }],
  IE: [{
    jurisdictionId: 'IE', jurisdictionName: 'Ireland', versionId: 'IE-2026-12-25-v1',
    effectiveFrom: '2026-01-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'EUR',
    corporateTaxBands: [
      { incomeCategory: 'trading', minimumInclusive: 0, maximumExclusive: null, rate: 0.125, currency: 'EUR', confidence: 'VERIFIED_STATUTE' },
      { incomeCategory: 'non_trading', minimumInclusive: 0, maximumExclusive: null, rate: 0.25, currency: 'EUR', confidence: 'VERIFIED_STATUTE' },
    ],
    corporateTaxNotes: ['The 12.5% trading and 25% non-trading/excepted income categories must be classified before estimating tax.'],
    indirectTax: {
      systemType: 'VAT', statutoryRate: 0.23, baseMultiplier: 1,
      categoryRates: [
        { category: 'standard', rate: 0.23, confidence: 'VERIFIED_STATUTE' },
        { category: 'reduced', rate: 0.135, confidence: 'VERIFIED_STATUTE' },
        { category: 'second_reduced', rate: 0.09, confidence: 'VERIFIED_STATUTE' },
      ],
      subnationalRulesRequired: false, zeroRatedExports: true, exemptInputCredit: 'depends',
      notes: ['Rates other than standard require supply-specific classification.'],
    },
    moduleCoverage: COVERAGE(),
    withholdingRules: [
      { paymentType: 'DIVIDEND', scope: 'NON_RESIDENT', rate: 0.25, currency: 'EUR', confidence: 'VERIFIED_STATUTE', note: 'Irish DWT headline rate. Statutory exemptions and treaty relief can apply; eligibility must be evidenced.' },
      { paymentType: 'INTEREST', scope: 'NON_RESIDENT', rate: null, currency: 'EUR', confidence: 'BASELINE_ESTIMATE', note: 'Domestic exemptions, anti-avoidance conditions and treaty provisions require payment-specific review.' },
      { paymentType: 'ROYALTY', scope: 'NON_RESIDENT', rate: null, currency: 'EUR', confidence: 'BASELINE_ESTIMATE', note: 'Domestic exemptions and treaty provisions require payment-specific review.' },
      { paymentType: 'SERVICES', scope: 'NON_RESIDENT', rate: null, currency: 'EUR', confidence: 'BASELINE_ESTIMATE', note: 'No universal withholding rate is assumed for services; source, activity and treaty analysis are required.' },
    ],
    sourceRefs: [
      { title: 'Revenue — Corporation tax basis of charge', url: 'https://www.revenue.ie/en/companies-and-charities/corporation-tax-for-companies/corporation-tax/basis-of-charge.aspx', publisher: 'Revenue Commissioners', checkedAt: CHECKED },
      { title: 'Revenue — Current VAT rates effective 1 January 2026', url: 'https://www.revenue.ie/en/vat/vat-rates/search-vat-rates/current-VAT-rates.aspx', publisher: 'Revenue Commissioners', checkedAt: CHECKED },
      { title: 'Revenue — Dividend Withholding Tax (25%)', url: 'https://www.revenue.ie/en/companies-and-charities/dividend-withholding-tax/index.aspx', publisher: 'Revenue Commissioners', checkedAt: CHECKED },
      { title: 'Revenue — Exemptions for non-residents (documentation required)', url: 'https://www.revenue.ie/en/companies-and-charities/dividend-withholding-tax/exemptions-for-non-residents.aspx', publisher: 'Revenue Commissioners', checkedAt: CHECKED },
    ],
  }],
  AE: [{
    jurisdictionId: 'AE', jurisdictionName: 'United Arab Emirates', versionId: 'AE-2026-12-25-v1',
    effectiveFrom: '2023-06-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'AED',
    corporateTaxBands: [
      { incomeCategory: 'general', minimumInclusive: 0, maximumExclusive: 375000, rate: 0, currency: 'AED', confidence: 'VERIFIED_STATUTE' },
      { incomeCategory: 'general', minimumInclusive: 375000, maximumExclusive: null, rate: 0.09, currency: 'AED', confidence: 'VERIFIED_STATUTE' },
      { incomeCategory: 'qualifying_free_zone', minimumInclusive: 0, maximumExclusive: null, rate: 0, currency: 'AED', confidence: 'VERIFIED_STATUTE' },
      { incomeCategory: 'non_qualifying_free_zone', minimumInclusive: 0, maximumExclusive: null, rate: 0.09, currency: 'AED', confidence: 'VERIFIED_STATUTE' },
    ],
    corporateTaxNotes: ['The standard threshold and Qualifying Free Zone Person treatment are different tax categories. Free-zone status alone does not establish qualifying income.'],
    indirectTax: {
      systemType: 'VAT', statutoryRate: 0.05, baseMultiplier: 1,
      categoryRates: [{ category: 'standard', rate: 0.05, confidence: 'VERIFIED_STATUTE' }],
      subnationalRulesRequired: false, zeroRatedExports: true, exemptInputCredit: 'depends',
      notes: ['Zero-rated and exempt supplies require transaction-specific classification.'],
    },
    moduleCoverage: COVERAGE(),
    withholdingRules: [
      { paymentType: 'OTHER_FDAP', scope: 'NON_RESIDENT', rate: 0, currency: 'AED', confidence: 'BASELINE_ESTIMATE', note: 'A 0% rate may apply to certain UAE-source income paid to non-residents; this record is not a blanket clearance for all payment types or sources.' },
    ],
    sourceRefs: [
      { title: 'UAE FTA — Corporate tax rates and Free Zone treatment', url: 'https://tax.gov.ae/en/faq.aspx?keyword=What+are+the+UAE+CT+rates', publisher: 'Federal Tax Authority', checkedAt: CHECKED },
      { title: 'UAE FTA — VAT standard rate', url: 'https://tax.gov.ae/en/faq.aspx?keyword=Does+VAT+apply+to+all+goods+and+services', publisher: 'Federal Tax Authority', checkedAt: CHECKED },
      { title: 'UAE FTA — 0% withholding tax may apply to certain UAE-source income', url: 'https://tax.gov.ae/en/faq.aspx?keyword=Does+the+UAE+CT+regime+have+withholding+tax', publisher: 'Federal Tax Authority', checkedAt: CHECKED },
    ],
  }],
  CN: [{
    jurisdictionId: 'CN', jurisdictionName: 'China', versionId: 'CN-2026-12-25-v1',
    effectiveFrom: '2026-01-01', effectiveTo: null, verifiedAt: CHECKED, confidence: 'VERIFIED_STATUTE', currency: 'CNY',
    corporateTaxBands: [{ incomeCategory: 'general', minimumInclusive: 0, maximumExclusive: null, rate: 0.25, currency: 'CNY', confidence: 'VERIFIED_STATUTE' }],
    corporateTaxNotes: ['The standard enterprise income tax rate is represented. HNTE, small-low-profit enterprise and other preferential regimes require separate eligibility checks.'],
    indirectTax: {
      systemType: 'VAT', statutoryRate: null, baseMultiplier: 1,
      categoryRates: [
        { category: 'goods_general', rate: 0.13, confidence: 'VERIFIED_STATUTE' },
        { category: 'specified_goods_and_services', rate: 0.09, confidence: 'VERIFIED_STATUTE' },
        { category: 'services_and_intangibles', rate: 0.06, confidence: 'VERIFIED_STATUTE' },
      ],
      subnationalRulesRequired: false, zeroRatedExports: true, exemptInputCredit: 'depends',
      notes: ['The 2026 VAT regime has multiple statutory rates. A transaction category is required; there is no safe universal default rate.'],
    },
    moduleCoverage: COVERAGE(),
    withholdingRules: [
      { paymentType: 'DIVIDEND', scope: 'NON_RESIDENT', rate: 0.10, currency: 'CNY', confidence: 'BASELINE_ESTIMATE', note: 'Domestic-law implementation treatment commonly reduces non-resident enterprise dividends to 10%; treaty, exemption and beneficial ownership review remains mandatory.' },
      { paymentType: 'INTEREST', scope: 'NON_RESIDENT', rate: 0.10, currency: 'CNY', confidence: 'BASELINE_ESTIMATE', note: 'Domestic-law implementation treatment commonly applies 10% to passive non-resident enterprise interest; classification and treaty relief require review.' },
      { paymentType: 'ROYALTY', scope: 'NON_RESIDENT', rate: 0.10, currency: 'CNY', confidence: 'BASELINE_ESTIMATE', note: 'Domestic-law implementation treatment commonly applies 10% to passive non-resident enterprise royalties; classification and treaty relief require review.' },
      { paymentType: 'SERVICES', scope: 'NON_RESIDENT', rate: null, currency: 'CNY', confidence: 'BASELINE_ESTIMATE', note: 'Service fees require source, establishment, place-of-performance and business-income analysis; no generic rate is applied.' },
    ],
    sourceRefs: [
      { title: 'State Taxation Administration — Enterprise Income Tax Law (Articles 3–4 and 37)', url: 'https://www.chinatax.gov.cn/eng/c102962/c102967/c102997/c103003/c5245840/content.html', publisher: 'State Taxation Administration', checkedAt: CHECKED },
      { title: 'State Taxation Administration — Non-resident enterprise withholding rate and implementing rules', url: 'https://www.chinatax.gov.cn/chinatax/c102449/c5237520/content.html', publisher: 'State Taxation Administration', checkedAt: CHECKED },
      { title: 'PRC VAT Law — statutory rates', url: 'https://nmg.mof.gov.cn/xxgk/tongzhitonggao/202412/t20241226_3950562.htm', publisher: 'Ministry of Finance', checkedAt: CHECKED },
    ],
  }],
};

export function getJurisdictionRule(jurisdictionId: string, asOf: string): JurisdictionRuleVersion | null {
  const versions = JURISDICTION_RULEBOOK[jurisdictionId as JurisdictionId];
  if (!versions || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return null;
  const timestamp = Date.parse(asOf + 'T00:00:00Z');
  if (!Number.isFinite(timestamp)) return null;
  const active = versions
    .filter((rule) => {
      const from = Date.parse(rule.effectiveFrom + 'T00:00:00Z');
      const to = rule.effectiveTo ? Date.parse(rule.effectiveTo + 'T00:00:00Z') : Number.POSITIVE_INFINITY;
      return timestamp >= from && timestamp <= to;
    })
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return active[0] ?? null;
}

export function getLatestJurisdictionRule(jurisdictionId: JurisdictionId): JurisdictionRuleVersion {
  const versions = JURISDICTION_RULEBOOK[jurisdictionId];
  return versions[versions.length - 1];
}
