import { deserializeBN, serializeBN, ZERO } from '../bigNum';
import { deserializeAssetLifecycleRecord, serializeAssetLifecycleRecord } from '../capitalInvestment';
import { getLatestJurisdictionRule } from './rulebook';
import type {
  CorporateRegistryState, JournalEntry, LegalEntity, LegalEntityType, OperatingSite, OwnershipEdge,
  SanctionsScreeningState, SerializedCorporateRegistryState, SiteType, JurisdictionId,
  TradeInvoice, InvoiceSettlement,
} from './types';

export const DEFAULT_PARENT_ENTITY_ID = 'player-parent-entity';
export const DEFAULT_HEAD_OFFICE_SITE_ID = 'player-head-office-site';

export function createInitialCorporateRegistryState(now = Date.now()): CorporateRegistryState {
  return {
    entities: [{
      id: DEFAULT_PARENT_ENTITY_ID,
      legalName: 'Player Holdings',
      entityType: 'private_company',
      incorporationJurisdiction: 'ID',
      taxResidencyJurisdiction: 'ID',
      functionalCurrency: 'USD',
      status: 'active',
      activityCodes: [],
      sanctionsStatus: 'not_screened',
      createdAt: now,
      isActive: true,
    }],
    sites: [{
      id: DEFAULT_HEAD_OFFICE_SITE_ID,
      entityId: DEFAULT_PARENT_ENTITY_ID,
      name: 'Head Office',
      jurisdictionId: 'ID',
      siteType: 'headquarters',
      fixedPlace: true,
      localHeadcount: 0,
      tangibleAssetsValue: ZERO,
      activityCodes: [],
      licenseStatus: 'not_assessed',
    }],
    ownershipEdges: [{
      ownerId: 'ultimate-owner-player',
      ownerType: 'person',
      entityId: DEFAULT_PARENT_ENTITY_ID,
      equityPct: 100,
      votingPct: 100,
      effectiveFrom: new Date(now).toISOString().slice(0, 10),
      effectiveTo: null,
    }],
    sanctionsScreening: { coverage: 'unavailable', provider: null, datasetVersion: null, lastSyncedAt: null, blockedPartyIds: [] },
    journalEntries: [],
    tradeInvoices: [],
    capitalAssets: [],
    nextJournalSequence: 1,
    accountingBaseline: 'from_inception',
  };
}

const JURISDICTIONS: JurisdictionId[] = ['ID', 'SG', 'US', 'IE', 'AE', 'CN'];
const ENTITY_TYPES: LegalEntityType[] = ['private_company', 'public_company', 'partnership', 'branch', 'free_zone_company', 'external_counterparty'];
const SITE_TYPES: SiteType[] = ['headquarters', 'office', 'factory', 'warehouse', 'retail', 'branch', 'remote_workforce'];
const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
const safeText = (value: unknown, fallback: string, max = 160): string =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
const safeCount = (value: unknown): number =>
  Number.isFinite(Number(value)) ? Math.max(0, Math.min(1_000_000, Math.floor(Number(value)))) : 0;

export function normalizeCorporateRegistryState(raw: unknown, now = Date.now()): CorporateRegistryState {
  const data = asRecord(raw);
  const defaults = createInitialCorporateRegistryState(now);
  const rawEntities = Array.isArray(data.entities) ? data.entities : [];
  const entities: LegalEntity[] = [];
  for (const item of rawEntities) {
    const row = asRecord(item);
    if (typeof row.id !== 'string' || !row.id.trim()) continue;
    const incorporation = JURISDICTIONS.includes(row.incorporationJurisdiction as JurisdictionId)
      ? row.incorporationJurisdiction as JurisdictionId : 'ID';
    const residency = JURISDICTIONS.includes(row.taxResidencyJurisdiction as JurisdictionId)
      ? row.taxResidencyJurisdiction as JurisdictionId : incorporation;
    const entityType = ENTITY_TYPES.includes(row.entityType as LegalEntityType)
      ? row.entityType as LegalEntityType : 'private_company';
    const status = ['active', 'pending', 'suspended', 'dissolved'].includes(String(row.status))
      ? row.status as LegalEntity['status'] : 'pending';
    const sanctionsStatus = ['not_screened', 'clear', 'potential_match', 'listed'].includes(String(row.sanctionsStatus))
      ? row.sanctionsStatus as LegalEntity['sanctionsStatus'] : 'not_screened';
    entities.push({
      id: row.id.trim().slice(0, 100),
      legalName: safeText(row.legalName, 'Unnamed legal entity'),
      entityType,
      incorporationJurisdiction: incorporation,
      taxResidencyJurisdiction: residency,
      functionalCurrency: safeText(row.functionalCurrency, getLatestJurisdictionRule(residency).currency, 3).toUpperCase(),
      status,
      activityCodes: Array.isArray(row.activityCodes)
        ? [...new Set(row.activityCodes.filter((code): code is string => typeof code === 'string').map((code) => code.trim().slice(0, 32)).filter(Boolean))].slice(0, 64)
        : [],
      sanctionsStatus,
      createdAt: Number.isFinite(Number(row.createdAt)) ? Number(row.createdAt) : now,
      isActive: typeof row.isActive === 'boolean' ? row.isActive : status === 'active',
    });
  }
  const normalizedEntities = entities.length ? entities : defaults.entities;
  const entityIds = new Set(normalizedEntities.map((entity) => entity.id));

  const rawSites = Array.isArray(data.sites) ? data.sites : [];
  const sites: OperatingSite[] = [];
  for (const item of rawSites) {
    const row = asRecord(item);
    if (typeof row.id !== 'string' || typeof row.entityId !== 'string' || !entityIds.has(row.entityId)) continue;
    const jurisdiction = JURISDICTIONS.includes(row.jurisdictionId as JurisdictionId)
      ? row.jurisdictionId as JurisdictionId : 'ID';
    const siteType = SITE_TYPES.includes(row.siteType as SiteType) ? row.siteType as SiteType : 'office';
    const licenseStatus = ['not_assessed', 'not_required', 'application', 'pending_audit', 'active', 'suspended', 'expired'].includes(String(row.licenseStatus))
      ? row.licenseStatus as OperatingSite['licenseStatus'] : 'not_assessed';
    sites.push({
      id: row.id.slice(0, 100),
      entityId: row.entityId,
      name: safeText(row.name, 'Operating site'),
      jurisdictionId: jurisdiction,
      siteType,
      fixedPlace: Boolean(row.fixedPlace),
      localHeadcount: safeCount(row.localHeadcount),
      tangibleAssetsValue: deserializeBN(row.tangibleAssetsValue, ZERO),
      activityCodes: Array.isArray(row.activityCodes)
        ? [...new Set(row.activityCodes.filter((code): code is string => typeof code === 'string').map((code) => code.trim().slice(0, 32)).filter(Boolean))].slice(0, 64)
        : [],
      licenseStatus,
    });
  }
  if (!sites.length && normalizedEntities.some((entity) => entity.id === DEFAULT_PARENT_ENTITY_ID)) sites.push(defaults.sites[0]);

  const rawEdges = Array.isArray(data.ownershipEdges) ? data.ownershipEdges : [];
  const ownershipEdges: OwnershipEdge[] = [];
  for (const item of rawEdges) {
    const row = asRecord(item);
    if (typeof row.ownerId !== 'string' || typeof row.entityId !== 'string' || !entityIds.has(row.entityId)) continue;
    const ownerType = row.ownerType === 'entity' ? 'entity' : 'person';
    if (ownerType === 'entity' && !entityIds.has(row.ownerId)) continue;
    const pct = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(100, Number(value))) : 0;
    ownershipEdges.push({
      ownerId: row.ownerId.slice(0, 100),
      ownerType,
      entityId: row.entityId,
      equityPct: pct(row.equityPct),
      votingPct: pct(row.votingPct),
      effectiveFrom: safeText(row.effectiveFrom, new Date(now).toISOString().slice(0, 10), 10),
      effectiveTo: typeof row.effectiveTo === 'string' ? row.effectiveTo.slice(0, 10) : null,
    });
  }
  const normalizedOwnership = Array.isArray(data.ownershipEdges) ? ownershipEdges : defaults.ownershipEdges;

  const screeningRaw = asRecord(data.sanctionsScreening);
  const screeningStatus = ['unavailable', 'partial', 'current'].includes(String(screeningRaw.coverage))
    ? screeningRaw.coverage as SanctionsScreeningState['coverage'] : 'unavailable';
  const sanctionsScreening: SanctionsScreeningState = {
    coverage: screeningStatus,
    provider: typeof screeningRaw.provider === 'string' ? screeningRaw.provider.slice(0, 100) : null,
    datasetVersion: typeof screeningRaw.datasetVersion === 'string' ? screeningRaw.datasetVersion.slice(0, 100) : null,
    lastSyncedAt: Number.isFinite(Number(screeningRaw.lastSyncedAt)) ? Number(screeningRaw.lastSyncedAt) : null,
    blockedPartyIds: Array.isArray(screeningRaw.blockedPartyIds)
      ? [...new Set(screeningRaw.blockedPartyIds.filter((id): id is string => typeof id === 'string').map((id) => id.slice(0, 100)))].slice(0, 20_000)
      : [],
  };

  const journalEntries: CorporateRegistryState['journalEntries'] = [];
  if (Array.isArray(data.journalEntries)) {
    for (const item of data.journalEntries.slice(-1_000)) {
      const row = asRecord(item);
      if (typeof row.id !== 'string' || typeof row.transactionId !== 'string' || !Array.isArray(row.lines)) continue;
      const lines = row.lines.map((line) => {
        const value = asRecord(line);
        return {
          accountCode: safeText(value.accountCode, 'UNCLASSIFIED', 80),
          description: safeText(value.description, 'Journal line', 160),
          currency: safeText(value.currency, 'USD', 3).toUpperCase(),
          debit: deserializeBN(value.debit, ZERO),
          credit: deserializeBN(value.credit, ZERO),
        };
      });
      journalEntries.push({
        id: row.id.slice(0, 120),
        transactionId: row.transactionId.slice(0, 160),
        postedAt: Number.isFinite(Number(row.postedAt)) ? Number(row.postedAt) : now,
        description: safeText(row.description, 'Journal entry'),
        entityId: typeof row.entityId === 'string' ? row.entityId.slice(0, 100) : undefined,
        sourceType: typeof row.sourceType === 'string' ? row.sourceType as JournalEntry['sourceType'] : undefined,
        periodKey: typeof row.periodKey === 'string' ? row.periodKey.slice(0, 32) : undefined,
        reference: typeof row.reference === 'string' ? row.reference.slice(0, 160) : undefined,
        foreignCurrency: typeof row.foreignCurrency === 'string' ? row.foreignCurrency.slice(0, 3).toUpperCase() : undefined,
        foreignAmount: row.foreignAmount === undefined ? undefined : deserializeBN(row.foreignAmount, ZERO),
        fxRateToFunctional: Number.isFinite(Number(row.fxRateToFunctional)) ? Math.max(0, Number(row.fxRateToFunctional)) : undefined,
        lines,
      });
    }
  }

  const tradeInvoices: TradeInvoice[] = [];
  if (Array.isArray(data.tradeInvoices)) {
    for (const item of data.tradeInvoices.slice(-10_000)) {
      const row = asRecord(item);
      if (typeof row.id !== 'string' || typeof row.entityId !== 'string' ||
        !entityIds.has(row.entityId) || typeof row.counterpartyId !== 'string' ||
        !entityIds.has(row.counterpartyId)) continue;
      if (!['receivable', 'payable'].includes(String(row.direction))) continue;
      const currency = safeText(row.currency, 'USD', 3).toUpperCase();
      const functionalCurrency = safeText(row.functionalCurrency, 'USD', 3).toUpperCase();
      const status = ['open', 'partially_paid', 'settled', 'void'].includes(String(row.status))
        ? row.status as TradeInvoice['status'] : 'open';
      const regulatoryStatus = ['ALLOW', 'ALLOW_WITH_OBLIGATION', 'REVIEW', 'BLOCK', 'FREEZE_FUNDS', 'NOT_APPLICABLE'].includes(String(row.regulatoryStatus))
        ? row.regulatoryStatus as TradeInvoice['regulatoryStatus'] : 'REVIEW';
      const settlements: InvoiceSettlement[] = (Array.isArray(row.settlements) ? row.settlements : []).slice(-5_000).map((settlement) => {
        const value = asRecord(settlement);
        return {
          id: safeText(value.id, 'settlement-' + tradeInvoices.length, 120),
          transactionId: safeText(value.transactionId, 'unknown-settlement', 160),
          settledAt: Number.isFinite(Number(value.settledAt)) ? Number(value.settledAt) : now,
          foreignAmount: deserializeBN(value.foreignAmount, ZERO),
          withholdingAmount: deserializeBN(value.withholdingAmount, ZERO),
          functionalAmount: deserializeBN(value.functionalAmount, ZERO),
          cashAmountUSD: deserializeBN(value.cashAmountUSD, ZERO),
          fxGainLoss: deserializeBN(value.fxGainLoss, ZERO),
          fxRateToFunctional: Number.isFinite(Number(value.fxRateToFunctional)) ? Math.max(0, Number(value.fxRateToFunctional)) : 1,
          fxRateToUSD: Number.isFinite(Number(value.fxRateToUSD)) ? Math.max(0, Number(value.fxRateToUSD)) : 1,
        };
      });
      tradeInvoices.push({
        id: row.id.slice(0, 120),
        invoiceNumber: safeText(row.invoiceNumber, row.id, 64),
        entityId: row.entityId,
        counterpartyId: row.counterpartyId,
        counterpartyName: safeText(row.counterpartyName, 'External counterparty'),
        counterpartyJurisdiction: JURISDICTIONS.includes(row.counterpartyJurisdiction as JurisdictionId)
          ? row.counterpartyJurisdiction as JurisdictionId : 'ID',
        direction: row.direction as TradeInvoice['direction'],
        flowType: ['GOODS', 'DIGITAL_SERVICE', 'PHYSICAL_SERVICE', 'ROYALTY_IP', 'LOAN_INTEREST', 'DIVIDEND'].includes(String(row.flowType))
          ? row.flowType as TradeInvoice['flowType'] : 'GOODS',
        issuedAt: Number.isFinite(Number(row.issuedAt)) ? Number(row.issuedAt) : now,
        dueAt: Number.isFinite(Number(row.dueAt)) ? Number(row.dueAt) : now,
        currency,
        functionalCurrency,
        originalGrossAmount: deserializeBN(row.originalGrossAmount, ZERO),
        netAmount: deserializeBN(row.netAmount, ZERO),
        indirectTaxAmount: deserializeBN(row.indirectTaxAmount, ZERO),
        outstandingForeignAmount: deserializeBN(row.outstandingForeignAmount, ZERO),
        carryingAmountFunctional: deserializeBN(row.carryingAmountFunctional, ZERO),
        issueFxRateToFunctional: Number.isFinite(Number(row.issueFxRateToFunctional)) ? Math.max(0, Number(row.issueFxRateToFunctional)) : 1,
        issueFxRateToUSD: Number.isFinite(Number(row.issueFxRateToUSD)) ? Math.max(0, Number(row.issueFxRateToUSD)) : 1,
        indirectTaxRate: row.indirectTaxRate === null || row.indirectTaxRate === undefined
          ? null : Number.isFinite(Number(row.indirectTaxRate)) ? Math.max(0, Number(row.indirectTaxRate)) : null,
        withholdingRate: row.withholdingRate === null || row.withholdingRate === undefined
          ? null : Number.isFinite(Number(row.withholdingRate)) ? Math.max(0, Math.min(1, Number(row.withholdingRate))) : null,
        inputTaxCredit: ['eligible', 'not_eligible', 'depends', 'unknown'].includes(String(row.inputTaxCredit))
          ? row.inputTaxCredit as TradeInvoice['inputTaxCredit'] : 'unknown',
        regulatoryStatus,
        regulatoryWarnings: Array.isArray(row.regulatoryWarnings)
          ? row.regulatoryWarnings.filter((message): message is string => typeof message === 'string').slice(0, 100)
          : [],
        ruleVersionIds: Array.isArray(row.ruleVersionIds)
          ? row.ruleVersionIds.filter((id): id is string => typeof id === 'string').slice(0, 20)
          : [],
        isIntercompany: Boolean(row.isIntercompany),
        status,
        settlements,
      });
    }
  }
  const capitalAssets: CorporateRegistryState['capitalAssets'] = [];
  const assetIds = new Set<string>();
  const assetTransactions = new Set<string>();
  if (Array.isArray(data.capitalAssets)) {
    for (const item of data.capitalAssets.slice(-10_000)) {
      const asset = deserializeAssetLifecycleRecord(item);
      if (!asset || !entityIds.has(asset.ownerEntityId) || assetIds.has(asset.id) ||
        (asset.sourceTransactionId && assetTransactions.has(asset.sourceTransactionId))) continue;
      assetIds.add(asset.id);
      if (asset.sourceTransactionId) assetTransactions.add(asset.sourceTransactionId);
      capitalAssets.push(asset);
    }
  }
  const accountingBaseline = data.accountingBaseline === 'from_migration' ? 'from_migration' : 'from_inception';

  return {
    entities: normalizedEntities,
    sites,
    ownershipEdges: normalizedOwnership,
    sanctionsScreening,
    journalEntries,
    tradeInvoices,
    capitalAssets,
    nextJournalSequence: Math.max(journalEntries.length + 1, safeCount(data.nextJournalSequence) || 1),
    accountingBaseline,
  };
}

export function serializeCorporateRegistryState(registry: CorporateRegistryState): SerializedCorporateRegistryState {
  return {
    entities: registry.entities.map((entity) => ({ ...entity, activityCodes: [...entity.activityCodes] })),
    sites: registry.sites.map((site) => ({
      ...site,
      activityCodes: [...site.activityCodes],
      tangibleAssetsValue: serializeBN(site.tangibleAssetsValue),
    })),
    ownershipEdges: registry.ownershipEdges.map((edge) => ({ ...edge })),
    sanctionsScreening: { ...registry.sanctionsScreening, blockedPartyIds: [...registry.sanctionsScreening.blockedPartyIds] },
    journalEntries: registry.journalEntries.map((entry) => ({
      ...entry,
      foreignAmount: entry.foreignAmount ? serializeBN(entry.foreignAmount) : undefined,
      lines: entry.lines.map((line) => ({ ...line, debit: serializeBN(line.debit), credit: serializeBN(line.credit) })),
    })),
    tradeInvoices: registry.tradeInvoices.map((invoice) => ({
      ...invoice,
      originalGrossAmount: serializeBN(invoice.originalGrossAmount),
      netAmount: serializeBN(invoice.netAmount),
      indirectTaxAmount: serializeBN(invoice.indirectTaxAmount),
      outstandingForeignAmount: serializeBN(invoice.outstandingForeignAmount),
      carryingAmountFunctional: serializeBN(invoice.carryingAmountFunctional),
      settlements: invoice.settlements.map((settlement) => ({
        ...settlement,
        foreignAmount: serializeBN(settlement.foreignAmount),
        withholdingAmount: serializeBN(settlement.withholdingAmount),
        functionalAmount: serializeBN(settlement.functionalAmount),
        cashAmountUSD: serializeBN(settlement.cashAmountUSD),
        fxGainLoss: serializeBN(settlement.fxGainLoss),
      })),
    })),
    capitalAssets: (registry.capitalAssets ?? []).map(serializeAssetLifecycleRecord),
    nextJournalSequence: registry.nextJournalSequence,
    accountingBaseline: registry.accountingBaseline,
  };
}

export function deserializeCorporateRegistryState(raw: unknown, now = Date.now()): CorporateRegistryState {
  return normalizeCorporateRegistryState(raw, now);
}

export function createExternalCounterpartyRecord(
  registry: CorporateRegistryState,
  input: { id: string; legalName: string; jurisdictionId: JurisdictionId; now?: number }
): { ok: boolean; registry: CorporateRegistryState; entity: LegalEntity | null; message: string } {
  const now = input.now ?? Date.now();
  if (!input.id.trim() || registry.entities.some((entity) => entity.id === input.id)) {
    return { ok: false, registry, entity: null, message: 'Counterparty identifier is empty or already exists.' };
  }
  if (!input.legalName.trim()) return { ok: false, registry, entity: null, message: 'Counterparty name is required.' };
  const rule = getLatestJurisdictionRule(input.jurisdictionId);
  const entity: LegalEntity = {
    id: input.id.trim().slice(0, 100),
    legalName: input.legalName.trim().slice(0, 160),
    entityType: 'external_counterparty',
    incorporationJurisdiction: input.jurisdictionId,
    taxResidencyJurisdiction: input.jurisdictionId,
    functionalCurrency: rule.currency,
    status: 'active',
    activityCodes: [],
    sanctionsStatus: 'not_screened',
    createdAt: now,
    isActive: true,
  };
  return {
    ok: true,
    registry: { ...registry, entities: [...registry.entities, entity] },
    entity,
    message: 'Counterparty record created; beneficial ownership and live sanctions screening remain unverified.',
  };
}

export function createSubsidiaryRecord(
  registry: CorporateRegistryState,
  input: {
    id: string;
    legalName: string;
    jurisdictionId: JurisdictionId;
    parentEntityId: string;
    functionalCurrency?: string;
    activityCodes?: string[];
    now?: number;
  }
): { ok: boolean; registry: CorporateRegistryState; message: string } {
  const now = input.now ?? Date.now();
  const parent = registry.entities.find((entity) => entity.id === input.parentEntityId && entity.isActive);
  if (!parent) return { ok: false, registry, message: 'Active parent entity not found.' };
  if (!input.id.trim() || registry.entities.some((entity) => entity.id === input.id)) {
    return { ok: false, registry, message: 'Entity identifier is empty or already exists.' };
  }
  if (!input.legalName.trim()) return { ok: false, registry, message: 'Legal name is required.' };
  const rule = getLatestJurisdictionRule(input.jurisdictionId);
  const entity: LegalEntity = {
    id: input.id.trim().slice(0, 100),
    legalName: input.legalName.trim().slice(0, 160),
    entityType: 'private_company',
    incorporationJurisdiction: input.jurisdictionId,
    taxResidencyJurisdiction: input.jurisdictionId,
    functionalCurrency: (input.functionalCurrency ?? rule.currency).toUpperCase(),
    status: 'pending',
    activityCodes: [...new Set((input.activityCodes ?? []).filter(Boolean))].slice(0, 64),
    sanctionsStatus: 'not_screened',
    createdAt: now,
    isActive: false,
  };
  const site: OperatingSite = {
    id: input.id.trim().slice(0, 92) + '-hq',
    entityId: entity.id,
    name: 'Registered office',
    jurisdictionId: input.jurisdictionId,
    siteType: 'headquarters',
    fixedPlace: true,
    localHeadcount: 0,
    tangibleAssetsValue: ZERO,
    activityCodes: entity.activityCodes,
    licenseStatus: 'not_assessed',
  };
  const ownership: OwnershipEdge = {
    ownerId: parent.id,
    ownerType: 'entity',
    entityId: entity.id,
    equityPct: 100,
    votingPct: 100,
    effectiveFrom: new Date(now).toISOString().slice(0, 10),
    effectiveTo: null,
  };
  return {
    ok: true,
    registry: {
      ...registry,
      entities: [...registry.entities, entity],
      sites: [...registry.sites, site],
      ownershipEdges: [...registry.ownershipEdges, ownership],
    },
    message: 'Subsidiary record created in pending registration status; it cannot begin regulated operations until local checks are completed.',
  };
}
