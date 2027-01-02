import type { AssetEmpirePageId } from '../../assetEmpire/types';
import { VISUAL_ASSETS } from '../visuals/visualAssets';

export type AssetEmpireNavGroupId = 'registry' | 'classes' | 'intelligence';

export interface AssetEmpireNavGroup {
  id: AssetEmpireNavGroupId;
  label: string;
  pageIds: readonly AssetEmpirePageId[];
}

export const ASSET_EMPIRE_NAV_GROUPS: readonly AssetEmpireNavGroup[] = [
  {
    id: 'registry',
    label: 'Registry',
    pageIds: ['overview', 'my-assets', 'marketplace', 'transactions'],
  },
  {
    id: 'classes',
    label: 'Asset Classes',
    pageIds: [
      'real-estate',
      'automotive-mobility',
      'industrial-assets',
      'maritime-aviation',
      'infrastructure-energy',
      'collectibles-intangible',
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    pageIds: ['valuation-analytics', 'asset-management'],
  },
];

export interface AssetWingArtSpec {
  pageId: AssetEmpirePageId;
  folioCode: string;
  eyebrow: string;
  headline: string;
  atmosphere: string;
  imageSrc: string;
  imageAlt: string;
  objectPosition: string;
  shortTitle: string;
  scopeNote?: string;
}

export const ASSET_CLASS_PAGES: readonly AssetEmpirePageId[] = [
  'real-estate',
  'automotive-mobility',
  'industrial-assets',
  'maritime-aviation',
  'infrastructure-energy',
  'collectibles-intangible',
];

export const ASSET_WING_ART: Readonly<Record<AssetEmpirePageId, AssetWingArtSpec>> = {
  overview: {
    pageId: 'overview',
    folioCode: 'FOLIO I',
    eyebrow: 'Sovereign Asset House',
    headline: 'ASSET EMPIRE',
    atmosphere:
      'Private registry of titled estates, productive capital, and legacy holdings — anchored directly to authoritative source ledgers.',
    imageSrc: VISUAL_ASSETS.corporateFinance,
    imageAlt: 'Vaulted obsidian stone hall opening toward a brushed brass treasury door',
    objectPosition: '50% 42%',
    shortTitle: 'Overview',
  },
  marketplace: {
    pageId: 'marketplace',
    folioCode: 'FOLIO II',
    eyebrow: 'Private Acquisitions Salon',
    headline: 'Marketplace',
    atmosphere:
      'Reserved exclusively for verified deeds carrying confirmed seller authority, asking terms, and settlement evidence.',
    imageSrc: VISUAL_ASSETS.worldMapWarRoom,
    imageAlt: 'Matte obsidian and antique brass relief globe beneath a circular golden light ring',
    objectPosition: '66% 48%',
    shortTitle: 'Marketplace',
  },
  'my-assets': {
    pageId: 'my-assets',
    folioCode: 'FOLIO III',
    eyebrow: 'Deed & Custody Archive',
    headline: 'My Assets',
    atmosphere:
      'Personal household custody and corporate entity capital remain housed in strictly separate wings — never commingled.',
    imageSrc: VISUAL_ASSETS.bankingSovereignVault,
    imageAlt: 'Fluted black marble rotunda beside a circular antique-gold vault',
    objectPosition: '68% 48%',
    shortTitle: 'My Assets',
  },
  'real-estate': {
    pageId: 'real-estate',
    folioCode: 'WING 01',
    eyebrow: 'Land & Structures',
    headline: 'Real Estate',
    atmosphere: 'Freehold parcels, commercial towers, residences, and recorded leasehold estates.',
    imageSrc: VISUAL_ASSETS.empireFlagshipDistrict,
    imageAlt: 'Monumental obsidian glass and brushed gold towers reflected in dark granite pools',
    objectPosition: '56% 46%',
    shortTitle: 'Real Estate',
    scopeNote: 'Parcels, buildings, commercial campuses, and property deeds matched strictly by recorded class or item identifier.',
  },
  'automotive-mobility': {
    pageId: 'automotive-mobility',
    folioCode: 'WING 02',
    eyebrow: 'Fleet & Transit',
    headline: 'Automotive & Mobility',
    atmosphere: 'Road vehicles, executive transport, and commercial mobility equipment.',
    imageSrc: VISUAL_ASSETS.metropolisCivilization,
    imageAlt: 'Sweeping illuminated metropolitan highway interchanges curving over a night harbor',
    objectPosition: '52% 72%',
    shortTitle: 'Mobility',
    scopeNote: 'Cars, trucks, buses, and ground-fleet serials verified through existing asset records.',
  },
  'industrial-assets': {
    pageId: 'industrial-assets',
    folioCode: 'WING 03',
    eyebrow: 'Plant & Machinery',
    headline: 'Industrial Assets',
    atmosphere: 'Manufacturing lines, heavy machinery, and productive industrial plants.',
    imageSrc: VISUAL_ASSETS.sectorTerrestrial,
    imageAlt: 'Metropolitan industrial and commercial district skyline at night',
    objectPosition: '58% 48%',
    shortTitle: 'Industrial',
    scopeNote: 'Factory equipment, capital machinery, and production installations separated from consumable stock lots.',
  },
  'maritime-aviation': {
    pageId: 'maritime-aviation',
    folioCode: 'WING 04',
    eyebrow: 'Sea & Air',
    headline: 'Maritime & Aviation',
    atmosphere: 'Ocean vessels, cargo fleets, private aircraft, and airframes.',
    imageSrc: VISUAL_ASSETS.operationsLogistics,
    imageAlt: 'Automated maritime container port illuminated at dusk',
    objectPosition: '74% 46%',
    shortTitle: 'Maritime & Air',
    scopeNote: 'Ships, boats, vessels, and aviation craft recognized exclusively via recorded identifiers.',
  },
  'infrastructure-energy': {
    pageId: 'infrastructure-energy',
    folioCode: 'WING 05',
    eyebrow: 'Grid & Utilities',
    headline: 'Infrastructure & Energy',
    atmosphere: 'Power generation arrays, utility corridors, grids, and civic infrastructure.',
    imageSrc: VISUAL_ASSETS.essentialInfrastructure,
    imageAlt: 'Metropolis power grid, transit bridges, and civic utilities at dusk',
    objectPosition: '60% 50%',
    shortTitle: 'Energy & Grid',
    scopeNote: 'Solar, wind, grid, and utility assets recorded under distinct corporate or physical custody.',
  },
  'collectibles-intangible': {
    pageId: 'collectibles-intangible',
    folioCode: 'WING 06',
    eyebrow: 'Rare & Intangible',
    headline: 'Collectibles & Intangible',
    atmosphere: 'Fine art, horology, bullion editions, patents, software, and sovereign IP rights.',
    imageSrc: VISUAL_ASSETS.giftsPrivateVault,
    imageAlt: 'Fluted obsidian collector gallery lined with brushed champagne-gold vitrines',
    objectPosition: '72% 48%',
    shortTitle: 'Collectibles & IP',
    scopeNote: 'Curated rarities, copyrights, patents, and intangible rights tracked by exact recorded designation.',
  },
  transactions: {
    pageId: 'transactions',
    folioCode: 'FOLIO IV',
    eyebrow: 'Provenance Chronology',
    headline: 'Transactions',
    atmosphere:
      'Balanced capital journal proofs and physical inventory movements kept distinct so every unit traces to its origin ledger.',
    imageSrc: VISUAL_ASSETS.bankingSovereignVault,
    imageAlt: 'Black marble central bank rotunda with golden recessed lighting',
    objectPosition: '36% 52%',
    shortTitle: 'Transactions',
  },
  'valuation-analytics': {
    pageId: 'valuation-analytics',
    folioCode: 'FOLIO V',
    eyebrow: 'The Appraisal Monograph',
    headline: 'Valuation & Analytics',
    atmosphere:
      'Four distinct planes of value — historical cost, replacement cost, carrying book value, and appraised market value.',
    imageSrc: VISUAL_ASSETS.taxonomyStrategyHall,
    imageAlt: 'Dark basalt archive pavilion with brass compass floor inlay',
    objectPosition: '64% 52%',
    shortTitle: 'Valuation',
  },
  'asset-management': {
    pageId: 'asset-management',
    folioCode: 'FOLIO VI',
    eyebrow: 'Stewardship Atelier',
    headline: 'Asset Management',
    atmosphere:
      'Lifecycle condition, operational readiness, and contractual cashflow governance across separate custody domains.',
    imageSrc: VISUAL_ASSETS.executiveBoardroom,
    imageAlt: 'Obsidian executive boardroom overlooking a twilight skyline',
    objectPosition: '62% 46%',
    shortTitle: 'Management',
  },
};

export const VALUATION_BASIS_NOTES: ReadonlyArray<{
  code: string;
  title: string;
  meaning: string;
}> = [
  {
    code: 'I',
    title: 'Historical Cost',
    meaning: 'Original capitalized acquisition outlay as recorded at entry. Never overwritten by market swings.',
  },
  {
    code: 'II',
    title: 'Replacement Cost',
    meaning: 'Cost to acquire an equivalent asset today. Unverified unless independently re-estimated.',
  },
  {
    code: 'III',
    title: 'Book Value',
    meaning: 'Carrying value net of accumulated depreciation inside its originating register.',
  },
  {
    code: 'IV',
    title: 'Appraised Value',
    meaning: 'Fair market assessment recognized only when backed by an explicit formal appraisal.',
  },
];

export const TITLE_INTEREST_KINDS: ReadonlyArray<{
  title: string;
  summary: string;
}> = [
  { title: 'Full Title', summary: 'Direct undivided legal ownership of a specific asset.' },
  { title: 'Fractional', summary: 'Recorded percentage stake held across co-owners.' },
  { title: 'Beneficial', summary: 'Economic benefit held separately from nominal title.' },
  { title: 'Leasehold', summary: 'Time-bound right of use under a counterparty agreement.' },
  { title: 'Encumbrance', summary: 'Secured lien, mortgage, or claim limiting free transfer.' },
];

export const MARKETPLACE_VERIFICATION_REQUIREMENTS: ReadonlyArray<{
  step: string;
  label: string;
  detail: string;
}> = [
  { step: '01', label: 'Verified Title', detail: 'Seller holds documented ownership of the exact asset serial.' },
  { step: '02', label: 'Stated Terms', detail: 'Explicit asking price, currency, and effective listing date.' },
  { step: '03', label: 'Authorized Funding', detail: 'Buyer settlement routed through a ledger-backed account.' },
  { step: '04', label: 'Idempotent Deed Transfer', detail: 'Single balanced recording without duplicating asset value.' },
];
