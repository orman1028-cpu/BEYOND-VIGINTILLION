import { cmp, fromNumber, gte, ZERO } from '../bigNum';
import { ACQUISITION_MAP, CORPORATE_MERGER_MAP } from '../data/corporate';
import { ESSENTIAL_SERVICE_MAP, ESSENTIAL_SERVICES } from '../data/essentialServices';
import { BUSINESS_MAP, SECTOR_MAP } from '../data/industries';
import { RESEARCH_FACILITIES, RESEARCH_NODE_MAP } from '../data/research';
import { SUPPLY_CHAIN_MAP } from '../data/supplyChain';
import { computeEconomy, getBusinessUnitCost } from '../economy';
import {
  buildAdministrationCenter,
  buildEssentialFacility,
  getAdministrationCenterCost,
} from '../essentialServices';
import {
  createInitialBankingState,
  openBankAccount,
} from '../finance/banking';
import { getPersonalAccountAvailableBalance } from '../finance/core';
import {
  createInitialDigitalBankingState,
  depositAtm,
  getAtmWithdrawalFeeUsd,
  withdrawAtm,
} from '../finance/digitalBanking';
import {
  createInitialInterbankState,
  INTERBANK_RAILS,
  submitInterbankTransfer,
  type InterbankRailId,
} from '../finance/interbank';
import {
  cashOutWallet,
  createInitialWalletPaymentsState,
  getWalletAvailableBalance,
  topUpWallet,
} from '../finance/walletPayments';
import {
  acquireCompany,
  buyBusiness,
  executeCorporateMerger,
  liquidateChainInventory,
  mergeSectorIntoHolding,
  openBusinessBranch,
  orderProcurementBatch,
  expandChainStorage,
  upgradeBusinessLevel,
} from '../gameEngine';
import { executeCapitalMarketTrade } from '../capitalMarkets';
import { getCatalogInvestmentPrice } from '../globalBusinessValuation';
import {
  buildResearchFacility,
  getResearchFacilityReadiness,
  getResearchNodeReadiness,
  startResearch,
} from '../research';
import type {
  EssentialServiceId,
  GameState,
  MarketSide,
  ResearchFacilityId,
  SectorId,
  SupplyChainId,
} from '../types';
import { evaluateWorkforceHiring } from '../workforce';
import { CAUSAL_CORE_VERSION, causalRegistry, type CausalRegistry } from './causalRegistry';
import { CAUSAL_DEPENDENCY_EDGES, CAUSAL_DEPENDENCY_NODES } from './dependencyGraph';
import type {
  CausalModuleManifest,
  CausalPreconditionCheck,
  GenericFacilityAdapterDefinition,
} from './types';

function nodesByIds(ids: string[]) {
  const idSet = new Set(ids);
  return CAUSAL_DEPENDENCY_NODES.filter((n) => idSet.has(n.id));
}

function edgesToIds(targetIds: string[]) {
  const targetSet = new Set(targetIds);
  return CAUSAL_DEPENDENCY_EDGES.filter((e) => targetSet.has(e.to));
}

function bnStr(v: { m: number; e: number }): string {
  return `${v.m.toFixed(2)}e${v.e}`;
}

const essentialFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'essential_service',
  domain: 'essential_services',
  description: 'Civic infrastructure grids, plants, transit corridors, and financial backbones.',
  enumerateFacilities: (state, context) => {
    const economy = computeEconomy(state);
    return ESSENTIAL_SERVICES.map((def) => {
      const slot = state.essentialServices?.facilities?.[def.id];
      const baseline = state.essentialServices?.baselineFacilities?.[def.id] ?? 0;
      const units = Math.max(0, Math.floor((slot?.facilities ?? 0) + baseline));
      const metrics = economy.essentialServices.services[def.id];
      const coveragePct = metrics?.coveragePct ?? (context.essentialServicesEnabled ? 0 : 100);
      const condition = slot?.condition ?? 1;

      return {
        facilityId: `essential:${def.id}`,
        facilityType: 'essential_service',
        domain: 'essential_services',
        label: def.name,
        owned: units > 0,
        built: units > 0,
        installed: units > 0,
        decommissioned: false,
        conditionFactor: condition,
        requirements: (def.dependencies ?? []).map((dep) => {
          const cov = context.serviceCoveragePct[dep.serviceId] ?? (context.essentialServicesEnabled ? 0 : 100);
          return {
            id: `dep.${dep.serviceId}`,
            kind: dep.serviceId === 'electricity' ? 'ENERGY' : dep.serviceId === 'communications' ? 'CONNECTIVITY' : 'INFRASTRUCTURE',
            label: `${dep.serviceId} feeder supply`,
            minCoveragePct: 1,
            satisfied: !context.essentialServicesEnabled || cov > 0,
            actual: `${Math.round(cov)}%`,
            required: '>= 1%',
            criticalForConnection: true,
            remediation: `Restore ${dep.serviceId} utility coverage.`,
          };
        }).concat([
          {
            id: `coverage.${def.id}`,
            kind: 'INFRASTRUCTURE',
            label: `${def.name} service coverage`,
            minCoveragePct: 1,
            criticalForConnection: false,
            satisfied: !context.essentialServicesEnabled || coveragePct > 0,
            actual: `${Math.round(coveragePct)}%`,
            required: '> 0%',
            remediation: `Build or rehabilitate ${def.name} facilities.`,
          },
        ]),
      };
    });
  },
};

function atmCashAvailableUsd(cashInventory: Record<string, number>): number {
  return Object.entries(cashInventory).reduce(
    (sum, [denomCents, count]) => sum + (Number(denomCents) * Math.max(0, count)) / 100,
    0
  );
}

const atmFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'atm_terminal',
  domain: 'digital_banking',
  description: 'Physical/networked automated teller machines bound to active partner institutions.',
  enumerateFacilities: (state) => {
    const terminals = state.digitalBanking?.terminals ?? [];
    const accounts = state.banking?.accounts ?? [];
    return terminals.map((terminal) => {
      const cashUsd = atmCashAvailableUsd(terminal.cashInventory);
      const hasLinkedAccount = terminal.acquirerInstitutionId
        ? accounts.some((acc) => acc.institutionId === terminal.acquirerInstitutionId && acc.status === 'ACTIVE')
        : accounts.some((acc) => acc.status === 'ACTIVE');
      return {
        facilityId: terminal.id,
        facilityType: 'atm_terminal',
        domain: 'digital_banking',
        label: terminal.displayName,
        owned: true,
        built: true,
        installed: true,
        decommissioned: Boolean(terminal.decommissioned),
        conditionFactor: terminal.status === 'OPERATIONAL' ? 1 : 0,
        requirements: [
          {
            id: 'atm.power',
            kind: 'ENERGY',
            label: 'Electrical power supply',
            capabilityKey: 'ENERGY',
            criticalForConnection: true,
            remediation: 'Restore electricity grid service to bring ATM online.',
          },
          {
            id: 'atm.comms',
            kind: 'CONNECTIVITY',
            label: 'Telecommunications link',
            capabilityKey: 'CONNECTIVITY',
            criticalForConnection: true,
            remediation: 'Restore telecommunications network to authorize ATM transactions.',
          },
          {
            id: 'atm.fin_backbone',
            kind: 'BANKING_SERVICES',
            label: 'Financial switching backbone',
            capabilityKey: 'FINANCIAL_SERVICES',
            criticalForConnection: true,
            remediation: 'Restore financial services infrastructure.',
          },
          {
            id: 'atm.bank_link',
            kind: 'BANKING_SERVICES',
            label: 'Active partner institution account',
            satisfied: hasLinkedAccount || accounts.some((a) => a.status === 'ACTIVE'),
            actual: hasLinkedAccount ? 'Linked' : 'No active linked account',
            required: 'ACTIVE partner account',
            remediation: 'Open an ACTIVE bank account at a participating BV institution.',
          },
          {
            id: 'atm.terminal_online',
            kind: 'EQUIPMENT',
            label: 'ATM terminal hardware & cash cassette',
            satisfied: terminal.status === 'OPERATIONAL' && cashUsd > 0,
            actual: `${terminal.status} ($${cashUsd.toFixed(0)})`,
            required: 'OPERATIONAL & stocked',
            remediation: 'Restore ATM terminal status and stock cash cassettes.',
          },
        ],
      };
    });
  },
};

const interbankFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'interbank_rail',
  domain: 'interbank',
  description: 'Cross-institution clearing rails (BV Instant & BV Batch).',
  enumerateFacilities: (state, context) => {
    const activeAccounts = (state.banking?.accounts ?? []).filter((a) => a.status === 'ACTIVE');
    const distinctBanks = new Set(activeAccounts.map((a) => a.institutionId));
    return INTERBANK_RAILS.map((rail) => ({
      facilityId: `rail:${rail.id}`,
      facilityType: 'interbank_rail',
      domain: 'interbank',
      label: rail.displayName,
      owned: true,
      built: true,
      installed: true,
      decommissioned: false,
      requirements: [
        {
          id: 'rail.comms',
          kind: 'CONNECTIVITY',
          label: 'Interbank telecom network',
          capabilityKey: 'CONNECTIVITY',
          criticalForConnection: true,
          remediation: 'Restore telecommunications coverage.',
        },
        {
          id: 'rail.fin_backbone',
          kind: 'BANKING_SERVICES',
          label: 'Clearing & settlement backbone',
          capabilityKey: 'FINANCIAL_SERVICES',
          criticalForConnection: true,
          remediation: 'Restore financial services backbone.',
        },
        {
          id: 'rail.participants',
          kind: 'BANKING_SERVICES',
          label: 'Multi-bank active accounts (>= 2 institutions)',
          satisfied: distinctBanks.size >= 2,
          actual: `${distinctBanks.size} institution(s)`,
          required: '>= 2 active institutions',
          remediation: 'Open active accounts at at least two participating BV banks.',
        },
        {
          id: 'rail.sanctions_free',
          kind: 'PERMITS',
          label: 'Participating banks not suspended',
          satisfied: context.suspendedInstitutionIds.length === 0,
          actual: `${context.suspendedInstitutionIds.length} suspended`,
          required: '0 suspended participants',
          remediation: 'Wait for or resolve suspended interbank participants.',
        },
      ],
    }));
  },
};

const walletFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'wallet_provider',
  domain: 'wallet_payments',
  description: 'Digital wallet & BV-QR merchant acquiring providers.',
  enumerateFacilities: (state) => {
    const providers = state.walletPayments?.providers ?? [];
    const activeWallets = (state.walletPayments?.walletAccounts ?? []).filter((w) => w.status === 'ACTIVE');
    return providers.map((provider) => ({
      facilityId: `wallet-provider:${provider.id}`,
      facilityType: 'wallet_provider',
      domain: 'wallet_payments',
      label: provider.displayName,
      owned: activeWallets.some((w) => w.providerId === provider.id),
      built: true,
      installed: true,
      decommissioned: provider.status === 'SUSPENDED',
      requirements: [
        {
          id: 'wallet.comms',
          kind: 'CONNECTIVITY',
          label: 'Mobile telecommunications connectivity',
          capabilityKey: 'CONNECTIVITY',
          criticalForConnection: true,
          remediation: 'Restore communications infrastructure.',
        },
        {
          id: 'wallet.fin_backbone',
          kind: 'BANKING_SERVICES',
          label: 'E-money settlement rail',
          capabilityKey: 'FINANCIAL_SERVICES',
          criticalForConnection: true,
          remediation: 'Restore financial services backbone.',
        },
        {
          id: 'wallet.provider_status',
          kind: 'PERMITS',
          label: 'Licensed e-money provider status',
          satisfied: provider.status === 'ACTIVE',
          actual: provider.status,
          required: 'ACTIVE',
          remediation: 'Provider settlement desk is temporarily unavailable.',
        },
      ],
    }));
  },
};

const businessFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'business_facility',
  domain: 'business',
  description: 'Commercial enterprise units across industries.',
  enumerateFacilities: (state, context) => {
    const economy = computeEconomy(state);
    return Object.entries(state.businesses ?? {})
      .filter(([, b]) => (b?.owned ?? 0) > 0)
      .map(([businessId]) => {
        const def = BUSINESS_MAP[businessId];
        const metric = economy.businesses[businessId];
        const wfPct = metric?.workforceCoveragePct ?? 100;
        const continuity = def ? context.sectorContinuity[def.sectorId] ?? 1 : 1;
        return {
          facilityId: `business:${businessId}`,
          facilityType: 'business_facility',
          domain: 'business',
          label: def?.name ?? businessId,
          owned: true,
          built: true,
          installed: true,
          decommissioned: false,
          conditionFactor: continuity,
          requirements: [
            {
              id: 'biz.compliance',
              kind: 'PERMITS',
              label: 'Legal entity sanctions & permit clearance',
              satisfied: context.regulatoryStatus?.parentCompliant ?? true,
              actual: context.regulatoryStatus?.complianceCode ?? 'COMPLIANT',
              required: 'COMPLIANT',
              remediation: 'Restore active legal entity compliance status.',
            },
            {
              id: 'biz.workforce',
              kind: 'WORKFORCE',
              label: 'Qualified operational staffing coverage',
              satisfied: wfPct > 0,
              actual: `${Math.round(wfPct)}%`,
              required: '> 0%',
              remediation: 'Assign qualified employees in Workforce Management.',
            },
            {
              id: 'biz.continuity',
              kind: 'INFRASTRUCTURE',
              label: 'Sector infrastructure continuity',
              satisfied: !context.essentialServicesEnabled || continuity > 0,
              actual: `${Math.round(continuity * 100)}%`,
              required: '> 0%',
              remediation: 'Restore essential utilities supporting this sector.',
            },
          ],
        };
      });
  },
};

const researchFacilityAdapter: GenericFacilityAdapterDefinition<GameState> = {
  facilityType: 'research_facility',
  domain: 'research',
  description: 'Commissioned R&D laboratories requiring power, water, telecom, and lab capital.',
  enumerateFacilities: (state, context) => {
    const elec = context.serviceCoveragePct.electricity ?? (context.essentialServicesEnabled ? 0 : 100);
    const water = context.serviceCoveragePct.clean_water ?? (context.essentialServicesEnabled ? 0 : 100);
    const comms = context.serviceCoveragePct.communications ?? (context.essentialServicesEnabled ? 0 : 100);
    return RESEARCH_FACILITIES.map((def) => {
      const owned = Boolean(state.research?.facilities?.[def.id]);
      return {
        facilityId: `research:${def.id}`,
        facilityType: 'research_facility',
        domain: 'research',
        label: def.name,
        owned,
        built: owned,
        installed: owned,
        decommissioned: false,
        conditionFactor: !context.essentialServicesEnabled || (elec >= 65 && water >= 55 && comms >= 60) ? 1 : 0.4,
        requirements: [
          {
            id: 'lab.power',
            kind: 'ENERGY',
            label: 'Lab electrical power >= 65%',
            minCoveragePct: 65,
            satisfied: !context.essentialServicesEnabled || elec >= 65,
            actual: `${Math.round(elec)}%`,
            required: '65%',
            remediation: 'Increase electricity grid coverage to >= 65%.',
          },
          {
            id: 'lab.water',
            kind: 'WATER',
            label: 'Lab clean water >= 55%',
            minCoveragePct: 55,
            satisfied: !context.essentialServicesEnabled || water >= 55,
            actual: `${Math.round(water)}%`,
            required: '55%',
            remediation: 'Increase clean water coverage to >= 55%.',
          },
          {
            id: 'lab.comms',
            kind: 'CONNECTIVITY',
            label: 'Lab telecommunications >= 60%',
            minCoveragePct: 60,
            satisfied: !context.essentialServicesEnabled || comms >= 60,
            actual: `${Math.round(comms)}%`,
            required: '60%',
            remediation: 'Increase communications coverage to >= 60%.',
          },
        ],
      };
    });
  },
};

export const BUILTIN_CAUSAL_MANIFESTS: readonly CausalModuleManifest<GameState>[] = [
  {
    moduleId: 'bv.world_foundation',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'essential_services',
    label: 'World Infrastructure & Legal Entity Foundation',
    description: 'Root civic grids, public administration, legal entity compliance, and personal starter ledger.',
    nodes: nodesByIds([
      'personal.cash_and_career',
      'corporate.legal_entity',
      'essential.activation',
      'essential.electricity_grid',
      'essential.water_and_sanitation',
      'essential.communications_network',
      'essential.transport_and_logistics',
      'essential.financial_infrastructure',
      'essential.administration_centers',
    ]),
    edges: edgesToIds([
      'essential.electricity_grid',
      'essential.water_and_sanitation',
      'essential.communications_network',
      'essential.transport_and_logistics',
      'essential.financial_infrastructure',
      'essential.administration_centers',
    ]),
    facilityAdapters: [essentialFacilityAdapter],
    actions: [
      {
        actionId: 'build_essential_facility',
        domain: 'essential_services',
        label: 'Build Essential Facility',
        description: 'Construct an essential civic or private utility facility.',
        dependencyNodeId: 'essential.electricity_grid',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const serviceId = payload.serviceId as EssentialServiceId;
          const def = ESSENTIAL_SERVICE_MAP[serviceId];
          const metrics = computeEconomy(state).essentialServices;
          const nextCost = metrics.services?.[serviceId]?.nextFacilityCost ?? ZERO;
          const pool = def?.publiclyFunded ? state.essentialServices.governmentBudget : state.cash;
          const checks: CausalPreconditionCheck[] = [
            {
              id: 'essential.definition_valid',
              label: 'Valid utility service selected',
              kind: 'required',
              resource: 'INFRASTRUCTURE',
              met: Boolean(def),
              actual: def ? def.name : 'Unknown',
              required: 'Registered utility service',
              remediation: 'Select a valid essential infrastructure sector.',
            },
            {
              id: 'essential.funding_available',
              label: def?.publiclyFunded ? 'Public budget covers CapEx' : 'Corporate cash covers CapEx',
              kind: 'financial',
              resource: 'CAPITAL',
              met: Boolean(def && gte(pool, nextCost)),
              actual: bnStr(pool),
              required: bnStr(nextCost),
              remediation: def?.publiclyFunded
                ? 'Transfer funds into the public infrastructure budget first.'
                : 'Accumulate corporate cash before building.',
            },
          ];
          return {
            checks,
            failureCode: 'ESSENTIAL_BUILD_PREREQUISITES_UNMET',
            downstreamEffects: ['Service Capacity', 'Downstream Infrastructure Health', 'Population Stability'],
          };
        },
        execute: ({ state, payload }) => {
          const res = buildEssentialFacility(state, payload.serviceId as EssentialServiceId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'ESSENTIAL_FACILITY_BUILT' : 'ESSENTIAL_BUILD_FAILED',
            message: res.message ?? (res.ok ? 'Facility built.' : 'Failed to build essential facility.'),
            downstreamEffects: res.ok ? ['Infrastructure Capacity Increased', 'Facility Operational'] : [],
          };
        },
        uiReadiness: { title: 'Build Utility Facility', category: 'Infrastructure' },
      },
      {
        actionId: 'build_admin_center',
        domain: 'essential_services',
        label: 'Build Administration Center',
        description: 'Construct public administration headquarters scaling permit capacity.',
        dependencyNodeId: 'essential.administration_centers',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state }) => {
          const cost = getAdministrationCenterCost(state.essentialServices.administrationCenters);
          return {
            checks: [
              {
                id: 'admin.public_budget',
                label: 'Public budget covers administration center CapEx',
                kind: 'financial',
                resource: 'CAPITAL',
                met: gte(state.essentialServices.governmentBudget, cost),
                actual: bnStr(state.essentialServices.governmentBudget),
                required: bnStr(cost),
                remediation: 'Fund the government budget before building an administration center.',
              },
            ],
            failureCode: 'ADMIN_CENTER_PREREQUISITES_UNMET',
            downstreamEffects: ['Permit Coverage', 'Environmental Compliance', 'Disaster Readiness'],
          };
        },
        execute: ({ state }) => {
          const res = buildAdministrationCenter(state);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'ADMIN_CENTER_BUILT' : 'ADMIN_BUILD_FAILED',
            message: res.message ?? (res.ok ? 'Administration center commissioned.' : 'Build failed.'),
          };
        },
        uiReadiness: { title: 'Commission Admin Center', category: 'Governance' },
      },
    ],
  },
  {
    moduleId: 'bv.personal_career',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'career',
    label: 'Personal Career & Autonomous Income Streams',
    description: 'TXT employment, freelance contracts, creator channels, and parallel operations.',
    requiresModules: ['bv.world_foundation'],
    nodes: nodesByIds(['career.txt_employment', 'parallel.autonomous_revenue']),
    edges: edgesToIds(['career.txt_employment', 'parallel.autonomous_revenue']),
  },
  {
    moduleId: 'bv.banking_core',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'banking',
    label: 'Personal Banking Core',
    description: 'BV deposit accounts reconciled against Financial Core sub-ledgers.',
    requiresModules: ['bv.personal_career', 'bv.world_foundation'],
    nodes: nodesByIds(['banking.deposit_account']),
    edges: edgesToIds(['banking.deposit_account']),
    actions: [
      {
        actionId: 'open_bank_account',
        domain: 'banking',
        label: 'Open Deposit Account',
        description: 'Open an account at a registered BV institution.',
        dependencyNodeId: 'banking.deposit_account',
        mutatesFinances: false,
        requiredInfraKeys: ['financialServicesAvailable'],
        evaluatePreconditions: ({ payload }) => ({
          checks: [
            {
              id: 'banking.consent_required',
              label: 'Account terms & disclosure consent accepted',
              kind: 'regulatory',
              resource: 'PERMITS',
              met: Boolean(payload.consentAccepted),
              actual: payload.consentAccepted ? 'Accepted' : 'Pending',
              required: 'Consent accepted',
              remediation: 'Accept banking terms before opening an account.',
            },
          ],
          failureCode: 'BANK_ACCOUNT_CONSENT_REQUIRED',
        }),
        execute: ({ state, idempotencyKey, payload, timestamp }) => {
          const banking = state.banking ?? createInitialBankingState();
          const res = openBankAccount(state.personalFinance, banking, {
            idempotencyKey,
            institutionId: String(payload.institutionId ?? 'bv-national'),
            productId: String(payload.productId ?? 'bv-national-savings'),
            postedAt: timestamp,
            consentAccepted: Boolean(payload.consentAccepted),
          });
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, banking: res.banking, personalFinance: res.personalFinance }
              : state,
            code: res.ok ? 'BANK_ACCOUNT_OPENED' : 'BANK_ACCOUNT_OPEN_FAILED',
            message: res.message,
          };
        },
        uiReadiness: { title: 'Open Bank Account', category: 'Banking' },
      },
    ],
  },
  {
    moduleId: 'bv.digital_banking',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'digital_banking',
    label: 'Cards & ATM Network',
    description: 'Debit card issuance, PIN credentials, and physical/network ATM operations.',
    requiresModules: ['bv.banking_core', 'bv.world_foundation'],
    nodes: nodesByIds(['digital_banking.debit_card', 'digital_banking.atm_terminal']),
    edges: edgesToIds(['digital_banking.debit_card', 'digital_banking.atm_terminal']),
    facilityAdapters: [atmFacilityAdapter],
    eventSubscriptions: [
      {
        subscriptionId: 'digital_banking.infra_outage_watcher',
        eventTypes: ['POWER_OUTAGE', 'COMMS_DISRUPTION', 'POWER_RESTORED', 'COMMS_RESTORED'],
        priority: 90,
        handler: (state, event) => {
          const digital = state.digitalBanking;
          if (!digital) return { nextState: state };
          const outage = event.eventType === 'POWER_OUTAGE' || event.eventType === 'COMMS_DISRUPTION';
          return {
            nextState: {
              ...state,
              digitalBanking: {
                ...digital,
                terminals: digital.terminals.map((t) => {
                  if (t.decommissioned) return t;
                  const cashUsd = atmCashAvailableUsd(t.cashInventory);
                  return {
                    ...t,
                    status: outage || cashUsd <= 0 ? 'OUT_OF_SERVICE' : 'OPERATIONAL',
                  };
                }),
              },
            },
          };
        },
      },
    ],
    actions: [
      {
        actionId: 'atm_withdraw',
        domain: 'digital_banking',
        label: 'ATM Cash Withdrawal',
        description: 'Withdraw cash from an online, stocked ATM terminal.',
        dependencyNodeId: 'digital_banking.atm_terminal',
        mutatesFinances: true,
        requiredInfraKeys: ['electricityAvailable', 'communicationsAvailable', 'financialServicesAvailable'],
        evaluatePreconditions: ({ state, payload, worldContext }) => {
          const terminalId = String(payload.terminalId ?? '');
          const cardId = String(payload.cardId ?? '');
          const amountUsd = Number(payload.amountUsd ?? 0);
          const terminal = state.digitalBanking?.terminals.find((t) => t.id === terminalId);
          const card = state.digitalBanking?.cards.find((c) => c.id === cardId);
          const account = card
            ? state.banking?.accounts.find((a) => a.id === card.accountId && a.ledgerAccountCode === card.ledgerAccountCode)
            : undefined;
          const cashUsd = terminal ? atmCashAvailableUsd(terminal.cashInventory) : 0;
          const atmOperational = Boolean(
            terminal &&
              !terminal.decommissioned &&
              terminal.status === 'OPERATIONAL' &&
              cashUsd >= Math.max(0, amountUsd) &&
              (!worldContext.essentialServicesEnabled ||
                (worldContext.electricityAvailable &&
                  worldContext.communicationsAvailable &&
                  worldContext.financialServicesAvailable))
          );

          const checks: CausalPreconditionCheck[] = [
            {
              id: 'atm.terminal_exists',
              label: 'ATM terminal registered',
              kind: 'required',
              resource: 'EQUIPMENT',
              met: Boolean(terminal),
              actual: terminal ? terminal.displayName : 'Missing',
              required: 'Registered ATM',
              remediation: 'Select an existing ATM terminal.',
            },
            {
              id: 'atm.operational',
              label: 'ATM powered, connected, and stocked',
              kind: 'infrastructure',
              resource: 'CONNECTIVITY',
              met: atmOperational,
              actual: terminal ? `${terminal.status} ($${cashUsd.toFixed(0)})` : 'Missing',
              required: 'OPERATIONAL & stocked',
              remediation: 'Ensure ATM is online, powered, and holds sufficient cash denominations.',
            },
            {
              id: 'atm.account_active',
              label: 'Linked bank account active',
              kind: 'financial',
              resource: 'BANKING_SERVICES',
              met: Boolean(account && account.status === 'ACTIVE'),
              actual: account ? account.status : 'Missing',
              required: 'ACTIVE account',
              remediation: 'Open or reactivate a bank deposit account.',
            },
            {
              id: 'atm.card_active_and_pin',
              label: 'Active debit card with configured PIN',
              kind: 'sequential',
              resource: 'BANKING_SERVICES',
              met: Boolean(card && card.status === 'ACTIVE' && card.pinVerifierHash),
              actual: !card ? 'No card' : !card.pinVerifierHash ? 'PIN not configured' : card.status,
              required: 'ACTIVE card with PIN',
              remediation: 'Issue an active debit card and set a PIN first.',
            },
            {
              id: 'atm.scheme_compatible',
              label: 'Card scheme supported by ATM terminal',
              kind: 'operational',
              resource: 'BANKING_SERVICES',
              met: Boolean(terminal && card && terminal.supportedSchemes.includes(card.scheme)),
              actual: card ? card.scheme : 'None',
              required: terminal ? terminal.supportedSchemes.join(' / ') : 'Compatible scheme',
              remediation: 'Use an ATM supporting your card scheme.',
            },
          ];

          if (terminal && account) {
            const feeUsd = getAtmWithdrawalFeeUsd(terminal, account);
            const needed = fromNumber(Math.max(0, amountUsd) + feeUsd);
            const available = getPersonalAccountAvailableBalance(state.personalFinance, account.ledgerAccountCode);
            checks.push({
              id: 'atm.sufficient_funds',
              label: 'Account balance covers amount + fee',
              kind: 'financial',
              resource: 'CAPITAL',
              met: amountUsd > 0 && cmp(available, needed) >= 0,
              actual: bnStr(available),
              required: bnStr(needed),
              remediation: 'Deposit funds into the linked bank account before withdrawal.',
            });
          }

          return {
            checks,
            failureCode: atmOperational ? 'ATM_PREREQUISITES_UNMET' : 'INFRASTRUCTURE_UNAVAILABLE',
            downstreamEffects: ['Cash on Hand Ledger', 'ATM Cash Cassette', 'Deposit Statement'],
          };
        },
        execute: ({ state, idempotencyKey, payload, timestamp, worldContext }) => {
          const banking = state.banking ?? createInitialBankingState();
          const digital = state.digitalBanking ?? createInitialDigitalBankingState();
          const res = withdrawAtm(
            state.personalFinance,
            banking,
            digital,
            {
              idempotencyKey,
              terminalId: String(payload.terminalId ?? ''),
              cardId: String(payload.cardId ?? ''),
              pin: String(payload.pin ?? ''),
              amountUsd: Number(payload.amountUsd ?? 0),
              performedAt: timestamp,
            },
            worldContext
          );
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, digitalBanking: res.state, personalFinance: res.personalFinance }
              : state,
            code: res.reasonCode ?? (res.ok ? 'ATM_WITHDRAWAL_COMPLETED' : 'ATM_WITHDRAWAL_FAILED'),
            message: res.message,
            transactionRef: res.atmTransaction?.id,
          };
        },
        alternativeActions: ({ state }) => {
          const hasWallet = (state.walletPayments?.walletAccounts ?? []).some((w) => w.status === 'ACTIVE');
          return hasWallet
            ? [
                {
                  actionId: 'interbank_transfer',
                  label: 'Use Digital Interbank Rail',
                  rationale: 'Transfer digitally between banks without physical ATM hardware.',
                  availableNow: true,
                },
              ]
            : [];
        },
        uiReadiness: { title: 'ATM Withdrawal', category: 'Digital Banking' },
      },
      {
        actionId: 'atm_deposit',
        domain: 'digital_banking',
        label: 'ATM Cash Deposit',
        description: 'Deposit physical denominations at a cash-accepting ATM.',
        dependencyNodeId: 'digital_banking.atm_terminal',
        mutatesFinances: true,
        requiredInfraKeys: ['electricityAvailable', 'communicationsAvailable', 'financialServicesAvailable'],
        evaluatePreconditions: ({ state, payload }) => {
          const terminalId = String(payload.terminalId ?? '');
          const cardId = String(payload.cardId ?? '');
          const terminal = state.digitalBanking?.terminals.find((t) => t.id === terminalId);
          const card = state.digitalBanking?.cards.find((c) => c.id === cardId);
          const account = card
            ? state.banking?.accounts.find((a) => a.id === card.accountId && a.ledgerAccountCode === card.ledgerAccountCode)
            : undefined;
          return {
            checks: [
              {
                id: 'atm.terminal_online',
                label: 'ATM powered and accepting deposits',
                kind: 'infrastructure',
                resource: 'EQUIPMENT',
                met: Boolean(terminal && !terminal.decommissioned && terminal.status === 'OPERATIONAL'),
                actual: terminal ? terminal.status : 'Missing',
                required: 'OPERATIONAL',
                remediation: 'Select an online ATM terminal.',
              },
              {
                id: 'atm.card_account_active',
                label: 'Active card, PIN, and target bank account',
                kind: 'financial',
                resource: 'BANKING_SERVICES',
                met: Boolean(card && card.status === 'ACTIVE' && card.pinVerifierHash && account?.status === 'ACTIVE'),
                actual: card ? card.status : 'Missing',
                required: 'ACTIVE card & account',
                remediation: 'Issue an active card with PIN tied to an active account.',
              },
            ],
            failureCode: 'ATM_DEPOSIT_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, idempotencyKey, payload, timestamp, worldContext }) => {
          const banking = state.banking ?? createInitialBankingState();
          const digital = state.digitalBanking ?? createInitialDigitalBankingState();
          const breakdown = (payload.cashBreakdown ?? {}) as Record<string, number>;
          const res = depositAtm(
            state.personalFinance,
            banking,
            digital,
            {
              idempotencyKey,
              terminalId: String(payload.terminalId ?? ''),
              cardId: String(payload.cardId ?? ''),
              pin: String(payload.pin ?? ''),
              cashBreakdown: breakdown,
              performedAt: timestamp,
            },
            worldContext
          );
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, digitalBanking: res.state, personalFinance: res.personalFinance }
              : state,
            code: res.reasonCode ?? (res.ok ? 'ATM_DEPOSIT_COMPLETED' : 'ATM_DEPOSIT_FAILED'),
            message: res.message,
            transactionRef: res.atmTransaction?.id,
          };
        },
        uiReadiness: { title: 'ATM Deposit', category: 'Digital Banking' },
      },
    ],
  },
  {
    moduleId: 'bv.interbank',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'interbank',
    label: 'Interbank Clearing & Settlement',
    description: 'Real-time and batch interbank transfer rails.',
    requiresModules: ['bv.banking_core', 'bv.world_foundation'],
    nodes: nodesByIds(['interbank.clearing_rail']),
    edges: edgesToIds(['interbank.clearing_rail']),
    facilityAdapters: [interbankFacilityAdapter],
    actions: [
      {
        actionId: 'interbank_transfer',
        domain: 'interbank',
        label: 'Interbank Transfer',
        description: 'Transfer personal deposit funds across two distinct BV banks.',
        dependencyNodeId: 'interbank.clearing_rail',
        mutatesFinances: true,
        requiredInfraKeys: ['communicationsAvailable', 'financialServicesAvailable'],
        evaluatePreconditions: ({ state, payload }) => {
          const sourceId = String(payload.sourceAccountId ?? '');
          const destId = String(payload.destinationAccountId ?? '');
          const railId = String(payload.railId ?? 'BI_FAST_SIM') as InterbankRailId;
          const amountUsd = Number(payload.amountUsd ?? 0);
          const source = state.banking?.accounts.find((a) => a.id === sourceId);
          const dest = state.banking?.accounts.find((a) => a.id === destId);
          const rail = INTERBANK_RAILS.find((r) => r.id === railId);
          const srcPart = source ? state.interbank?.participants.find((p) => p.institutionId === source.institutionId) : undefined;
          const dstPart = dest ? state.interbank?.participants.find((p) => p.institutionId === dest.institutionId) : undefined;

          const checks: CausalPreconditionCheck[] = [
            {
              id: 'interbank.accounts_active',
              label: 'Distinct active source & destination bank accounts',
              kind: 'financial',
              resource: 'BANKING_SERVICES',
              met: Boolean(
                source && dest && source.id !== dest.id && source.status === 'ACTIVE' && dest.status === 'ACTIVE' && source.institutionId !== dest.institutionId
              ),
              actual: source && dest ? `${source.institutionId} -> ${dest.institutionId}` : 'Missing account',
              required: '2 active accounts at different institutions',
              remediation: 'Open active accounts at two distinct participating BV banks.',
            },
            {
              id: 'interbank.participants_active',
              label: 'Sending & receiving institutions active on clearing rail',
              kind: 'regulatory',
              resource: 'BANKING_SERVICES',
              met: Boolean(rail && srcPart?.status === 'ACTIVE' && dstPart?.status === 'ACTIVE'),
              actual: `${srcPart?.status ?? 'NONE'} -> ${dstPart?.status ?? 'NONE'}`,
              required: 'ACTIVE participants on both ends',
              remediation: 'Wait for suspended interbank participants to be reinstated.',
            },
          ];

          if (source && rail) {
            const needed = fromNumber(Math.max(0, amountUsd) + rail.feeUsd);
            const available = getPersonalAccountAvailableBalance(state.personalFinance, source.ledgerAccountCode);
            checks.push({
              id: 'interbank.funds_available',
              label: 'Source balance covers principal + rail fee',
              kind: 'financial',
              resource: 'CAPITAL',
              met: amountUsd > 0 && cmp(available, needed) >= 0,
              actual: bnStr(available),
              required: bnStr(needed),
              remediation: 'Ensure sufficient source account funds.',
            });
          }

          return { checks, failureCode: 'INTERBANK_PREREQUISITES_UNMET' };
        },
        execute: ({ state, idempotencyKey, payload, timestamp, worldContext }) => {
          const banking = state.banking ?? createInitialBankingState();
          const interbank = state.interbank ?? createInitialInterbankState();
          const res = submitInterbankTransfer(
            state.personalFinance,
            banking,
            interbank,
            {
              idempotencyKey,
              sourceAccountId: String(payload.sourceAccountId ?? ''),
              destinationAccountId: String(payload.destinationAccountId ?? ''),
              railId: String(payload.railId ?? 'BI_FAST_SIM') as InterbankRailId,
              principalAmount: fromNumber(Math.max(0, Number(payload.amountUsd ?? 0))),
              submittedAt: timestamp,
            },
            worldContext
          );
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, interbank: res.state, personalFinance: res.personalFinance }
              : state,
            code: res.reasonCode ?? (res.ok ? 'INTERBANK_TRANSFER_SUBMITTED' : 'INTERBANK_TRANSFER_FAILED'),
            message: res.message,
            transactionRef: res.instruction?.id,
          };
        },
        uiReadiness: { title: 'Interbank Transfer', category: 'Interbank' },
      },
    ],
  },
  {
    moduleId: 'bv.wallet_payments',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'wallet_payments',
    label: 'BV Wallet & QR Payments',
    description: 'E-money wallet funding, cash-out, and BV-QR acquiring.',
    requiresModules: ['bv.banking_core', 'bv.world_foundation'],
    nodes: nodesByIds(['wallet.emoney_and_qr']),
    edges: edgesToIds(['wallet.emoney_and_qr']),
    facilityAdapters: [walletFacilityAdapter],
    actions: [
      {
        actionId: 'wallet_topup',
        domain: 'wallet_payments',
        label: 'Wallet Top-Up',
        description: 'Fund BV Wallet from an active linked bank deposit account.',
        dependencyNodeId: 'wallet.emoney_and_qr',
        mutatesFinances: true,
        requiredInfraKeys: ['communicationsAvailable', 'financialServicesAvailable'],
        evaluatePreconditions: ({ state, payload }) => {
          const bankId = String(payload.bankAccountId ?? '');
          const walletId = String(payload.walletAccountId ?? '');
          const amountUsd = Number(payload.amountUsd ?? 0);
          const bank = state.banking?.accounts.find((a) => a.id === bankId);
          const wallet = state.walletPayments?.walletAccounts.find((w) => w.id === walletId);
          const provider = wallet ? state.walletPayments?.providers.find((p) => p.id === wallet.providerId) : undefined;
          const checks: CausalPreconditionCheck[] = [
            {
              id: 'wallet.bank_active',
              label: 'Active source bank account',
              kind: 'financial',
              resource: 'BANKING_SERVICES',
              met: Boolean(bank && bank.status === 'ACTIVE'),
              actual: bank ? bank.status : 'Missing',
              required: 'ACTIVE',
              remediation: 'Select or open an ACTIVE bank account.',
            },
            {
              id: 'wallet.account_provider_active',
              label: 'Active wallet account and provider',
              kind: 'operational',
              resource: 'BANKING_SERVICES',
              met: Boolean(wallet && wallet.status === 'ACTIVE' && provider && provider.status === 'ACTIVE'),
              actual: wallet ? `${wallet.status}/${provider?.status ?? 'MISSING'}` : 'Missing',
              required: 'ACTIVE wallet & provider',
              remediation: 'Activate BV Wallet account and provider.',
            },
          ];
          if (bank) {
            const needed = fromNumber(Math.max(0, amountUsd));
            const avail = getPersonalAccountAvailableBalance(state.personalFinance, bank.ledgerAccountCode);
            checks.push({
              id: 'wallet.funds_available',
              label: 'Source bank balance covers top-up',
              kind: 'financial',
              resource: 'CAPITAL',
              met: amountUsd > 0 && cmp(avail, needed) >= 0,
              actual: bnStr(avail),
              required: bnStr(needed),
              remediation: 'Deposit funds into the source bank account.',
            });
          }
          return { checks, failureCode: 'WALLET_PREREQUISITES_UNMET' };
        },
        execute: ({ state, idempotencyKey, payload, timestamp, worldContext }) => {
          const banking = state.banking ?? createInitialBankingState();
          const walletState = state.walletPayments ?? createInitialWalletPaymentsState(timestamp);
          const res = topUpWallet(
            state.personalFinance,
            banking,
            walletState,
            {
              idempotencyKey,
              bankAccountId: String(payload.bankAccountId ?? ''),
              walletAccountId: String(payload.walletAccountId ?? ''),
              amount: fromNumber(Math.max(0, Number(payload.amountUsd ?? 0))),
              postedAt: timestamp,
            },
            worldContext
          );
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, walletPayments: res.state, personalFinance: res.personalFinance }
              : state,
            code: res.reasonCode ?? (res.ok ? 'WALLET_TOPUP_COMPLETED' : 'WALLET_TOPUP_FAILED'),
            message: res.message,
            transactionRef: res.movement?.id,
          };
        },
        uiReadiness: { title: 'Wallet Top-Up', category: 'Wallet' },
      },
      {
        actionId: 'wallet_cashout',
        domain: 'wallet_payments',
        label: 'Wallet Cash-Out',
        description: 'Withdraw available BV Wallet balance back to an active bank account.',
        dependencyNodeId: 'wallet.emoney_and_qr',
        mutatesFinances: true,
        requiredInfraKeys: ['communicationsAvailable', 'financialServicesAvailable'],
        evaluatePreconditions: ({ state, payload }) => {
          const bankId = String(payload.bankAccountId ?? '');
          const walletId = String(payload.walletAccountId ?? '');
          const amountUsd = Number(payload.amountUsd ?? 0);
          const bank = state.banking?.accounts.find((a) => a.id === bankId);
          const wallet = state.walletPayments?.walletAccounts.find((w) => w.id === walletId);
          const avail = wallet ? getWalletAvailableBalance(state.personalFinance, wallet) : ZERO;
          const needed = fromNumber(Math.max(0, amountUsd));
          return {
            checks: [
              {
                id: 'wallet.cashout_bank',
                label: 'Active destination bank account',
                kind: 'financial',
                resource: 'BANKING_SERVICES',
                met: Boolean(bank && bank.status === 'ACTIVE'),
                actual: bank ? bank.status : 'Missing',
                required: 'ACTIVE',
                remediation: 'Select an ACTIVE bank account.',
              },
              {
                id: 'wallet.cashout_balance',
                label: 'Sufficient wallet available balance',
                kind: 'financial',
                resource: 'CAPITAL',
                met: Boolean(wallet && wallet.status === 'ACTIVE' && amountUsd > 0 && cmp(avail, needed) >= 0),
                actual: bnStr(avail),
                required: bnStr(needed),
                remediation: 'Ensure wallet has available funds above cash-out amount.',
              },
            ],
            failureCode: 'WALLET_CASHOUT_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, idempotencyKey, payload, timestamp, worldContext }) => {
          const banking = state.banking ?? createInitialBankingState();
          const walletState = state.walletPayments ?? createInitialWalletPaymentsState(timestamp);
          const res = cashOutWallet(
            state.personalFinance,
            banking,
            walletState,
            {
              idempotencyKey,
              walletAccountId: String(payload.walletAccountId ?? ''),
              bankAccountId: String(payload.bankAccountId ?? ''),
              amount: fromNumber(Math.max(0, Number(payload.amountUsd ?? 0))),
              postedAt: timestamp,
            },
            worldContext
          );
          return {
            ok: res.ok,
            nextState: res.ok
              ? { ...state, walletPayments: res.state, personalFinance: res.personalFinance }
              : state,
            code: res.reasonCode ?? (res.ok ? 'WALLET_CASHOUT_COMPLETED' : 'WALLET_CASHOUT_FAILED'),
            message: res.message,
            transactionRef: res.movement?.id,
          };
        },
        uiReadiness: { title: 'Wallet Cash-Out', category: 'Wallet' },
      },
    ],
  },
  {
    moduleId: 'bv.business_workforce',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'business',
    label: 'Commercial Businesses, Workforce & Supply Chains',
    description: 'Company acquisitions, upgrades, regional branches, workforce hiring, and physical supply chains.',
    requiresModules: ['bv.personal_career', 'bv.world_foundation'],
    nodes: nodesByIds([
      'business.starter_ownership',
      'workforce.hiring_and_payroll',
      'business.sector_expansion',
      'supply_chain.procurement_and_retail',
    ]),
    edges: edgesToIds([
      'business.starter_ownership',
      'workforce.hiring_and_payroll',
      'business.sector_expansion',
      'supply_chain.procurement_and_retail',
    ]),
    facilityAdapters: [businessFacilityAdapter],
    actions: [
      {
        actionId: 'buy_business',
        domain: 'business',
        label: 'Acquire Business Unit',
        description: 'Acquire commercial enterprise units backed by workforce and corporate cash.',
        dependencyNodeId: 'business.sector_expansion',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const businessId = String(payload.businessId ?? '');
          const def = BUSINESS_MAP[businessId];
          const current = state.businesses?.[businessId] ?? { owned: 0, level: 0, branches: 0 };
          const economy = computeEconomy(state);
          const qty = typeof payload.qty === 'number' ? Math.max(1, payload.qty) : 1;
          const cost = def ? getBusinessUnitCost(businessId, current.owned, qty) : ZERO;
          const targetState = {
            owned: current.owned + qty,
            level: Math.max(1, current.level),
            branches: Math.max(1, current.branches),
          };
          const hiring = def
            ? evaluateWorkforceHiring(state, businessId, targetState, economy.workforce.availableByEducation)
            : undefined;
          return {
            checks: [
              {
                id: 'business.unlocked',
                label: 'Business sector unlocked',
                kind: 'sequential',
                resource: 'BUILDING',
                met: Boolean(def && economy.businesses?.[businessId]?.unlocked),
                actual: def ? String(Boolean(economy.businesses?.[businessId]?.unlocked)) : 'Not found',
                required: 'Unlocked',
                remediation: 'Satisfy sector net-worth, asset, and prerequisite milestones first.',
              },
              {
                id: 'business.workforce',
                label: 'Qualified workforce available for staffing',
                kind: 'workforce',
                resource: 'WORKFORCE',
                met: Boolean(hiring?.met),
                actual: hiring?.met ? 'Sufficient' : 'Shortage',
                required: 'Required staff across education tiers',
                remediation: 'Educate or free workforce capacity before acquiring additional units.',
              },
              {
                id: 'business.cash',
                label: 'Corporate cash covers acquisition cost',
                kind: 'financial',
                resource: 'CAPITAL',
                met: gte(state.cash, cost),
                actual: bnStr(state.cash),
                required: bnStr(cost),
                remediation: 'Accumulate corporate cash through operations.',
              },
            ],
            failureCode: 'BUSINESS_PREREQUISITES_UNMET',
            downstreamEffects: ['Asset Base', 'Workforce Allocation', 'Sector Production'],
          };
        },
        execute: ({ state, payload }) => {
          const qty = payload.qty === 'max' ? 'max' : Math.max(1, Number(payload.qty ?? 1));
          const res = buyBusiness(state, String(payload.businessId ?? ''), qty);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'BUSINESS_ACQUIRED' : 'BUSINESS_BUY_FAILED',
            message: res.message ?? (res.ok ? 'Business acquired.' : 'Purchase failed.'),
          };
        },
        uiReadiness: { title: 'Acquire Business', category: 'Business' },
      },
      {
        actionId: 'upgrade_business',
        domain: 'business',
        label: 'Upgrade Business Level',
        description: 'Scale operational output and efficiency for an owned business.',
        dependencyNodeId: 'business.sector_expansion',
        requiresCompliance: true,
        requiresOwnership: true,
        mutatesFinances: true,
        validateOwnership: ({ state, payload }) => {
          const cur = state.businesses?.[String(payload.businessId ?? '')];
          return cur && cur.owned > 0
            ? { ok: true }
            : { ok: false, reason: 'Acquire at least 1 unit of this business before upgrading.' };
        },
        evaluatePreconditions: ({ state, payload }) => {
          const businessId = String(payload.businessId ?? '');
          const def = BUSINESS_MAP[businessId];
          const cur = state.businesses?.[businessId] ?? { owned: 0, level: 0, branches: 0 };
          const economy = computeEconomy(state);
          const cost = economy.businesses?.[businessId]?.nextLevelCost ?? ZERO;
          const hiring = def
            ? evaluateWorkforceHiring(
                state,
                businessId,
                { ...cur, level: Math.max(1, cur.level) + 1, branches: Math.max(1, cur.branches) },
                economy.workforce.availableByEducation
              )
            : undefined;
          return {
            checks: [
              {
                id: 'business.workforce',
                label: 'Workforce covers upgraded tier staffing',
                kind: 'workforce',
                resource: 'WORKFORCE',
                met: Boolean(hiring?.met),
                actual: hiring?.met ? 'Sufficient' : 'Shortage',
                required: 'Qualified staff',
                remediation: 'Free or train workforce before upgrading.',
              },
              {
                id: 'business.cash',
                label: 'Corporate cash covers upgrade CapEx',
                kind: 'financial',
                resource: 'CAPITAL',
                met: gte(state.cash, cost),
                actual: bnStr(state.cash),
                required: bnStr(cost),
                remediation: 'Accumulate corporate cash.',
              },
            ],
            failureCode: 'BUSINESS_UPGRADE_FAILED',
          };
        },
        execute: ({ state, payload }) => {
          const res = upgradeBusinessLevel(state, String(payload.businessId ?? ''));
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'BUSINESS_UPGRADED' : 'BUSINESS_UPGRADE_FAILED',
            message: res.message ?? 'Upgrade processed.',
          };
        },
      },
      {
        actionId: 'open_branch',
        domain: 'business',
        label: 'Open Regional Branch',
        description: 'Open an expansion branch with staffing and regional capital.',
        dependencyNodeId: 'business.sector_expansion',
        requiresCompliance: true,
        requiresOwnership: true,
        mutatesFinances: true,
        validateOwnership: ({ state, payload }) => {
          const cur = state.businesses?.[String(payload.businessId ?? '')];
          return cur && cur.owned > 0
            ? { ok: true }
            : { ok: false, reason: 'Own at least 1 commercial unit before opening a branch.' };
        },
        evaluatePreconditions: ({ state, payload }) => {
          const businessId = String(payload.businessId ?? '');
          const def = BUSINESS_MAP[businessId];
          const cur = state.businesses?.[businessId] ?? { owned: 0, level: 0, branches: 0 };
          const economy = computeEconomy(state);
          const cost = economy.businesses?.[businessId]?.nextBranchCost ?? ZERO;
          const hiring = def
            ? evaluateWorkforceHiring(
                state,
                businessId,
                { ...cur, level: Math.max(1, cur.level), branches: Math.max(1, cur.branches) + 1 },
                economy.workforce.availableByEducation
              )
            : undefined;
          return {
            checks: [
              {
                id: 'business.workforce',
                label: 'Workforce available for new branch',
                kind: 'workforce',
                resource: 'WORKFORCE',
                met: Boolean(hiring?.met),
                actual: hiring?.met ? 'Sufficient' : 'Shortage',
                required: 'Qualified branch staff',
                remediation: 'Grow or reallocate workforce capacity.',
              },
              {
                id: 'business.cash',
                label: 'Corporate cash covers branch expansion',
                kind: 'financial',
                resource: 'CAPITAL',
                met: gte(state.cash, cost),
                actual: bnStr(state.cash),
                required: bnStr(cost),
                remediation: 'Accumulate corporate cash.',
              },
            ],
            failureCode: 'OPEN_BRANCH_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = openBusinessBranch(state, String(payload.businessId ?? ''));
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'BRANCH_OPENED' : 'OPEN_BRANCH_FAILED',
            message: res.message ?? 'Branch processed.',
          };
        },
      },
      {
        actionId: 'order_procurement',
        domain: 'supply_chain',
        label: 'Order Wholesale Procurement',
        description: 'Order wholesale inventory into retail warehouse stock.',
        dependencyNodeId: 'supply_chain.procurement_and_retail',
        requiresCompliance: true,
        mutatesFinances: true,
        requiredInfraKeys: ['transportationAvailable', 'logisticsAvailable'],
        evaluatePreconditions: ({ state, payload }) => {
          const chainId = String(payload.chainId ?? '') as SupplyChainId;
          const def = SUPPLY_CHAIN_MAP[chainId];
          const metric = computeEconomy(state).supplyChains?.[chainId];
          return {
            checks: [
              {
                id: 'supply.active',
                label: 'Supply chain active & retail outlet open',
                kind: 'operational',
                resource: 'OPERATIONAL_CAPACITY',
                met: Boolean(def && metric?.active && metric?.hasRetail),
                actual: metric?.hasRetail ? 'Active' : 'Missing retail/chain',
                required: 'Active chain + retail',
                remediation: 'Acquire producer & retail outlet in this supply chain.',
              },
              {
                id: 'supply.capacity',
                label: 'Available warehouse space',
                kind: 'operational',
                resource: 'STORAGE',
                met: Boolean(metric && metric.procurementOrderUnits >= 1),
                actual: `${metric?.procurementOrderUnits ?? 0} units free`,
                required: '>= 1 unit',
                remediation: 'Expand storage capacity or liquidate surplus inventory.',
              },
              {
                id: 'supply.cash',
                label: 'Corporate cash covers wholesale batch',
                kind: 'financial',
                resource: 'CAPITAL',
                met: Boolean(metric && gte(state.cash, metric.procurementBatchCost)),
                actual: bnStr(state.cash),
                required: metric ? bnStr(metric.procurementBatchCost) : 'N/A',
                remediation: 'Accumulate corporate cash.',
              },
            ],
            failureCode: 'SUPPLY_CHAIN_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = orderProcurementBatch(state, String(payload.chainId ?? '') as SupplyChainId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'PROCUREMENT_ORDERED' : 'PROCUREMENT_FAILED',
            message: res.message ?? 'Procurement processed.',
          };
        },
      },
      {
        actionId: 'expand_storage',
        domain: 'supply_chain',
        label: 'Expand Warehouse Storage',
        description: 'Construct additional supply chain warehouse capacity.',
        dependencyNodeId: 'supply_chain.procurement_and_retail',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const chainId = String(payload.chainId ?? '') as SupplyChainId;
          const metric = computeEconomy(state).supplyChains?.[chainId];
          return {
            checks: [
              {
                id: 'supply.active',
                label: 'Supply chain active',
                kind: 'operational',
                resource: 'BUILDING',
                met: Boolean(SUPPLY_CHAIN_MAP[chainId] && metric?.active),
                actual: metric?.active ? 'Active' : 'Inactive',
                required: 'Active supply chain',
                remediation: 'Activate this supply chain first.',
              },
              {
                id: 'supply.storage_cash',
                label: 'Corporate cash covers storage CapEx',
                kind: 'financial',
                resource: 'CAPITAL',
                met: Boolean(metric && gte(state.cash, metric.nextStorageUpgradeCost)),
                actual: bnStr(state.cash),
                required: metric ? bnStr(metric.nextStorageUpgradeCost) : 'N/A',
                remediation: 'Accumulate corporate cash.',
              },
            ],
            failureCode: 'STORAGE_EXPANSION_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = expandChainStorage(state, String(payload.chainId ?? '') as SupplyChainId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'STORAGE_EXPANDED' : 'STORAGE_EXPAND_FAILED',
            message: res.message ?? 'Storage expanded.',
          };
        },
      },
      {
        actionId: 'liquidate_inventory',
        domain: 'supply_chain',
        label: 'Liquidate Surplus Inventory',
        description: 'Liquidate stagnant warehouse stock to free capacity and recover cash.',
        dependencyNodeId: 'supply_chain.procurement_and_retail',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const chainId = String(payload.chainId ?? '') as SupplyChainId;
          const metric = computeEconomy(state).supplyChains?.[chainId];
          return {
            checks: [
              {
                id: 'supply.surplus_present',
                label: 'Surplus liquidatable units available',
                kind: 'operational',
                resource: 'STORAGE',
                met: Boolean(metric && cmp(metric.liquidatableUnits, ZERO) > 0),
                actual: metric ? bnStr(metric.liquidatableUnits) : '0',
                required: '> 0 units',
                remediation: 'No surplus inventory available to liquidate.',
              },
            ],
            failureCode: 'NO_SURPLUS_INVENTORY',
          };
        },
        execute: ({ state, payload }) => {
          const res = liquidateChainInventory(state, String(payload.chainId ?? '') as SupplyChainId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'INVENTORY_LIQUIDATED' : 'LIQUIDATION_FAILED',
            message: res.message ?? 'Inventory liquidated.',
          };
        },
      },
    ],
  },
  {
    moduleId: 'bv.research',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'research',
    label: 'R&D Laboratories & Technology Tree',
    description: 'Research laboratory commissioning, industrial raw material supply, and tech breakthroughs.',
    requiresModules: ['bv.business_workforce', 'bv.world_foundation'],
    nodes: nodesByIds(['research.materials_and_labs', 'research.tech_progression']),
    edges: edgesToIds(['research.materials_and_labs', 'research.tech_progression']),
    facilityAdapters: [researchFacilityAdapter],
    actions: [
      {
        actionId: 'build_research_facility',
        domain: 'research',
        label: 'Commission Research Laboratory',
        description: 'Build a laboratory powered by grid utilities, qualified staff, and capital.',
        dependencyNodeId: 'research.materials_and_labs',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const readiness = getResearchFacilityReadiness(state, String(payload.facilityId ?? '') as ResearchFacilityId);
          return {
            checks: readiness.checks.map((c, idx) => ({
              id: `research.facility.${idx}`,
              label: c.label,
              kind: 'required' as const,
              met: c.met,
              actual: c.actual,
              required: c.target,
              remediation: `Satisfy ${c.label}: target ${c.target}`,
            })),
            failureCode: 'RESEARCH_FACILITY_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = buildResearchFacility(state, String(payload.facilityId ?? '') as ResearchFacilityId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'RESEARCH_FACILITY_COMMISSIONED' : 'RESEARCH_FACILITY_FAILED',
            message: res.message ?? 'Research facility command completed.',
          };
        },
      },
      {
        actionId: 'start_research',
        domain: 'research',
        label: 'Start Research Program',
        description: 'Initiate a technology node using operational lab output and stocked materials.',
        dependencyNodeId: 'research.tech_progression',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const nodeId = String(payload.nodeId ?? '');
          const readiness = getResearchNodeReadiness(state, nodeId);
          return {
            checks: readiness.checks.map((c, idx) => ({
              id: `research.node.${idx}`,
              label: c.label,
              kind: 'required' as const,
              met: c.met,
              actual: c.actual,
              required: c.target,
              remediation: `Satisfy ${c.label}: target ${c.target}`,
            })),
            failureCode: RESEARCH_NODE_MAP[nodeId] ? 'RESEARCH_NODE_PREREQUISITES_UNMET' : 'RESEARCH_NODE_UNKNOWN',
          };
        },
        execute: ({ state, payload }) => {
          const res = startResearch(state, String(payload.nodeId ?? ''));
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'RESEARCH_STARTED' : 'RESEARCH_START_FAILED',
            message: res.message ?? 'Research node command completed.',
          };
        },
      },
    ],
  },
  {
    moduleId: 'bv.capital_markets_corp',
    version: '2.0.0',
    compatibleCoreRange: `^${CAUSAL_CORE_VERSION}`,
    domain: 'capital_markets',
    label: 'Capital Markets, Mergers & Corporate Holdings',
    description: 'M&A charters, holding sector consolidations, and compliant equity trading.',
    requiresModules: ['bv.business_workforce', 'bv.world_foundation'],
    nodes: nodesByIds(['corporate.capital_and_mergers']),
    edges: edgesToIds(['corporate.capital_and_mergers']),
    actions: [
      {
        actionId: 'acquire_company',
        domain: 'capital_markets',
        label: 'Acquire Subsidiary Company',
        description: 'Execute M&A acquisition charter with compliant entity and liquidity.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const id = String(payload.acquisitionId ?? '');
          const def = ACQUISITION_MAP[id];
          const summary = computeEconomy(state);
          const ev = summary.finance.acquisitionEvals[id];
          const cost = def ? getCatalogInvestmentPrice('CORPORATE_ACQUISITION', id, def.cost) : ZERO;
          return {
            checks: [
              {
                id: 'corp.target_available',
                label: 'Target subsidiary not yet acquired',
                kind: 'sequential',
                resource: 'CONTRACTS',
                met: Boolean(def && !state.corporate.acquisitions.includes(id)),
                actual: def ? 'Eligible' : 'Unavailable',
                required: 'Eligible unowned subsidiary',
                remediation: 'Select an available subsidiary target.',
              },
              {
                id: 'corp.strategic_prereqs',
                label: 'Strategic portfolio & capital milestones met',
                kind: 'financial',
                resource: 'OPERATIONAL_CAPACITY',
                met: Boolean(!ev || ev.met),
                actual: ev?.met ? 'Met' : 'Unmet',
                required: 'All charter requirements met',
                remediation: 'Fulfill required business ownership and capital milestones.',
              },
              {
                id: 'corp.cash',
                label: 'Corporate cash covers acquisition price',
                kind: 'financial',
                resource: 'CAPITAL',
                met: Boolean(def && gte(state.cash, cost)),
                actual: bnStr(state.cash),
                required: bnStr(cost),
                remediation: 'Build sufficient corporate liquidity.',
              },
            ],
            failureCode: 'CORPORATE_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = acquireCompany(state, String(payload.acquisitionId ?? ''));
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'COMPANY_ACQUIRED' : 'ACQUISITION_FAILED',
            message: res.message ?? 'Acquisition processed.',
          };
        },
      },
      {
        actionId: 'execute_merger',
        domain: 'capital_markets',
        label: 'Execute Corporate Merger',
        description: 'Consolidate enterprise divisions under holding merger charter.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const id = String(payload.mergerId ?? '');
          const def = CORPORATE_MERGER_MAP[id];
          const summary = computeEconomy(state);
          const ev = summary.finance.mergerEvals[id];
          const cost = def ? getCatalogInvestmentPrice('CORPORATE_MERGER', id, def.cost) : ZERO;
          return {
            checks: [
              {
                id: 'corp.merger_eligible',
                label: 'Merger charter not yet completed',
                kind: 'sequential',
                resource: 'CONTRACTS',
                met: Boolean(def && !state.corporate.mergers.includes(id)),
                actual: def ? 'Eligible' : 'Unavailable',
                required: 'Eligible merger',
                remediation: 'Select an uncompleted merger charter.',
              },
              {
                id: 'corp.strategic_prereqs',
                label: 'Strategic prerequisites met',
                kind: 'financial',
                resource: 'OPERATIONAL_CAPACITY',
                met: Boolean(!ev || ev.met),
                actual: ev?.met ? 'Met' : 'Unmet',
                required: 'All prerequisites met',
                remediation: 'Fulfill required business & financial prerequisites.',
              },
              {
                id: 'corp.cash',
                label: 'Corporate cash covers merger fee',
                kind: 'financial',
                resource: 'CAPITAL',
                met: Boolean(def && gte(state.cash, cost)),
                actual: bnStr(state.cash),
                required: bnStr(cost),
                remediation: 'Build sufficient corporate cash.',
              },
            ],
            failureCode: 'CORPORATE_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = executeCorporateMerger(state, String(payload.mergerId ?? ''));
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'MERGER_EXECUTED' : 'MERGER_FAILED',
            message: res.message ?? 'Merger processed.',
          };
        },
      },
      {
        actionId: 'merge_sector',
        domain: 'capital_markets',
        label: 'Consolidate Sector into Holding',
        description: 'Merge a qualified sector portfolio into the parent holding.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        requiresCompliance: true,
        mutatesFinances: true,
        evaluatePreconditions: ({ state, payload }) => {
          const sectorId = String(payload.sectorId ?? '') as SectorId;
          const sec = SECTOR_MAP[sectorId];
          const ev = computeEconomy(state).finance.holdingMergerEvals[sectorId];
          return {
            checks: [
              {
                id: 'corp.sector_eligible',
                label: 'Sector not yet consolidated',
                kind: 'sequential',
                resource: 'CONTRACTS',
                met: Boolean(sec && !state.management.mergedSectors.includes(sectorId)),
                actual: sec ? sec.name : 'Unknown sector',
                required: 'Unmerged sector',
                remediation: 'Choose an active unmerged industry sector.',
              },
              {
                id: 'corp.sector_prereqs',
                label: 'Sector scale prerequisites satisfied',
                kind: 'financial',
                resource: 'OPERATIONAL_CAPACITY',
                met: Boolean(!ev || ev.met),
                actual: ev?.met ? 'Met' : 'Unmet',
                required: 'Scale milestones met',
                remediation: 'Meet sector consolidation requirements first.',
              },
            ],
            failureCode: 'SECTOR_MERGE_PREREQUISITES_UNMET',
          };
        },
        execute: ({ state, payload }) => {
          const res = mergeSectorIntoHolding(state, String(payload.sectorId ?? '') as SectorId);
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'SECTOR_MERGED' : 'SECTOR_MERGE_FAILED',
            message: res.message ?? 'Sector merge processed.',
          };
        },
      },
      {
        actionId: 'trade_equity',
        domain: 'capital_markets',
        label: 'Trade Listed Equity',
        description: 'Buy or sell listed securities through compliant corporate cash.',
        dependencyNodeId: 'corporate.capital_and_mergers',
        requiresCompliance: true,
        mutatesFinances: true,
        requiresOnlineAuthority: true,
        evaluatePreconditions: ({ state, payload }) => {
          const listingId = String(payload.listingId ?? '');
          const listing = state.capitalMarkets.listings.find((l) => l.id === listingId);
          const shares = Math.floor(Number(payload.shares ?? 0));
          return {
            checks: [
              {
                id: 'market.listing_active',
                label: 'Listed security active for trading',
                kind: 'operational',
                resource: 'CONTRACTS',
                met: Boolean(listing && listing.status === 'active'),
                actual: listing ? listing.status : 'Missing',
                required: 'active listing',
                remediation: 'Select an actively traded listing.',
              },
              {
                id: 'market.valid_shares',
                label: 'Positive whole-share order quantity',
                kind: 'required',
                met: Number.isFinite(shares) && shares > 0,
                actual: String(shares),
                required: '>= 1 share',
                remediation: 'Specify a valid whole-share quantity.',
              },
            ],
            failureCode: 'MARKET_ORDER_INVALID',
          };
        },
        execute: ({ state, payload }) => {
          const res = executeCapitalMarketTrade(
            state,
            String(payload.listingId ?? ''),
            String(payload.side ?? 'buy') as MarketSide,
            Number(payload.shares ?? 0)
          );
          return {
            ok: res.ok,
            nextState: res.state,
            code: res.ok ? 'EQUITY_TRADE_EXECUTED' : 'EQUITY_TRADE_FAILED',
            message: res.message ?? 'Market trade processed.',
          };
        },
      },
    ],
  },
];

/**
 * Idempotently registers all built-in BV ecosystem modules into the target CausalRegistry.
 */
export function registerBuiltInCausalModules(registry: CausalRegistry<GameState> = causalRegistry): void {
  for (const manifest of BUILTIN_CAUSAL_MANIFESTS) {
    if (!registry.hasModule(manifest.moduleId)) {
      registry.registerModule(manifest, { activate: true, registeredAt: 0 });
    }
  }
}

// Auto-populate singleton registry whenever built-in module definitions are loaded.
registerBuiltInCausalModules(causalRegistry);
