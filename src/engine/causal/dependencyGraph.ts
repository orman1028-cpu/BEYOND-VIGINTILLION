import type {
  CausalDomain,
  CausalEdge,
  CausalNode,
  DependencyGraphAuditReport,
  DependencyKind,
} from './types';

export const CAUSAL_DEPENDENCY_NODES: readonly CausalNode[] = [
  {
    id: 'personal.cash_and_career',
    domain: 'personal_finance',
    label: 'Personal Ledger & Starter Work',
    description: 'Day-0 personal cash ledger, manual economic activity, and initial employment eligibility.',
    isRoot: true,
    resources: ['MONEY', 'WORKFORCE'],
  },
  {
    id: 'career.txt_employment',
    domain: 'career',
    label: 'TXT Employment & Shifts',
    description: 'Clock-in / clock-out shifts generating verified wage deposits to Personal Finance.',
    resources: ['WORKFORCE', 'CONTRACTS', 'MONEY'],
  },
  {
    id: 'banking.deposit_account',
    domain: 'banking',
    label: 'Simulated Bank Deposit Account',
    description: 'Active deposit account at a registered BV institution reconciled with Financial Core.',
    resources: ['BANKING_SERVICES', 'PERMITS', 'MONEY'],
  },
  {
    id: 'digital_banking.debit_card',
    domain: 'digital_banking',
    label: 'Debit Card & PIN Credential',
    description: 'Active debit card bound to an active bank account with configured PIN verifier.',
    resources: ['BANKING_SERVICES', 'EQUIPMENT'],
  },
  {
    id: 'digital_banking.atm_terminal',
    domain: 'digital_banking',
    label: 'ATM Terminal Operations',
    description: 'Physical/network ATM terminal powered, online, and stocked with cash denominations.',
    resources: ['EQUIPMENT', 'ENERGY', 'CONNECTIVITY', 'BANKING_SERVICES', 'MONEY'],
  },
  {
    id: 'interbank.clearing_rail',
    domain: 'interbank',
    label: 'Interbank Clearing & Settlement',
    description: 'Cross-institution transfers across BV Instant / BV Batch rails with active participants.',
    resources: ['BANKING_SERVICES', 'CONNECTIVITY', 'PERMITS', 'MONEY'],
  },
  {
    id: 'wallet.emoney_and_qr',
    domain: 'wallet_payments',
    label: 'BV Wallet & QR Payments',
    description: 'E-money wallet movements, P2P transfers, and merchant QR settlements.',
    resources: ['BANKING_SERVICES', 'CONNECTIVITY', 'MONEY'],
  },
  {
    id: 'corporate.legal_entity',
    domain: 'corporate_regulatory',
    label: 'Parent Legal Entity & Compliance',
    description: 'Active, sanctions-clear corporate legal entity authorizing commercial capital actions.',
    isRoot: true,
    resources: ['PERMITS', 'CONTRACTS'],
  },
  {
    id: 'business.starter_ownership',
    domain: 'business',
    label: 'First Commercial Business (Restaurant)',
    description: 'Entry from TXT career savings or corporate capital into private commercial ownership.',
    resources: ['MONEY', 'BUILDING', 'WORKFORCE', 'PERMITS'],
    fallbackNodeIds: ['personal.cash_and_career'],
  },
  {
    id: 'workforce.hiring_and_payroll',
    domain: 'workforce',
    label: 'Workforce Allocation & Payroll',
    description: 'Qualified labor allocation, shift scheduling, attendance, and periodic payroll settlement.',
    resources: ['WORKFORCE', 'MONEY', 'CONTRACTS'],
  },
  {
    id: 'business.sector_expansion',
    domain: 'business',
    label: 'Multi-Sector Operations & Branches',
    description: 'Scaling commercial units, facility upgrades, regional branches, and holding consolidation.',
    resources: ['MONEY', 'BUILDING', 'WORKFORCE', 'OPERATIONAL_CAPACITY'],
  },
  {
    id: 'supply_chain.procurement_and_retail',
    domain: 'supply_chain',
    label: 'Supply Chain Production, Logistics & Retail',
    description: 'Physical production, warehouse storage, transport continuity, wholesale procurement, and retail sales.',
    resources: ['RAW_MATERIALS', 'TRANSPORTATION', 'INFRASTRUCTURE', 'OPERATIONAL_CAPACITY', 'MONEY'],
  },
  {
    id: 'essential.activation',
    domain: 'essential_services',
    label: 'World Infrastructure & Public Treasury',
    description: 'Civic utilities framework with baseline public reserve and administration centers.',
    isRoot: true,
    resources: ['INFRASTRUCTURE', 'MONEY', 'PERMITS'],
  },
  {
    id: 'essential.electricity_grid',
    domain: 'essential_services',
    label: 'Electricity Grid',
    description: 'Primary electrical power supply enabling water, telecom, sanitation, and industrial facilities.',
    resources: ['ENERGY', 'INFRASTRUCTURE', 'WORKFORCE', 'MONEY'],
  },
  {
    id: 'essential.water_and_sanitation',
    domain: 'essential_services',
    label: 'Clean Water & Sanitation',
    description: 'Powered water treatment and sanitation sustaining food production, labs, and urban health.',
    resources: ['INFRASTRUCTURE', 'ENERGY', 'WORKFORCE'],
  },
  {
    id: 'essential.communications_network',
    domain: 'essential_services',
    label: 'Communications & Data Network',
    description: 'Telecom connectivity required by banking rails, ATMs, wallets, and R&D laboratories.',
    resources: ['CONNECTIVITY', 'ENERGY', 'INFRASTRUCTURE'],
  },
  {
    id: 'essential.transport_and_logistics',
    domain: 'essential_services',
    label: 'Transportation & Freight Logistics',
    description: 'Physical freight corridors enabling supply chain procurement and inter-city trade.',
    resources: ['TRANSPORTATION', 'ENERGY', 'INFRASTRUCTURE'],
  },
  {
    id: 'essential.financial_infrastructure',
    domain: 'essential_services',
    label: 'Civil Financial Services Backbone',
    description: 'Power- and telecom-dependent financial services capacity supporting banking & clearing.',
    resources: ['BANKING_SERVICES', 'ENERGY', 'CONNECTIVITY'],
  },
  {
    id: 'essential.administration_centers',
    domain: 'essential_services',
    label: 'Public Administration & Permits',
    description: 'Permits, land administration, environmental compliance, and institutional governance.',
    resources: ['PERMITS', 'WORKFORCE', 'MONEY'],
  },
  {
    id: 'research.materials_and_labs',
    domain: 'research',
    label: 'R&D Laboratories & Materials',
    description: 'Commissioned research labs fed by qualified suppliers, power, water, telecom, and 7-day funding.',
    resources: ['BUILDING', 'EQUIPMENT', 'RAW_MATERIALS', 'ENERGY', 'CONNECTIVITY', 'WORKFORCE', 'MONEY'],
  },
  {
    id: 'research.tech_progression',
    domain: 'research',
    label: 'Technology Research Tree',
    description: 'Sequential research breakthroughs multiplying productivity and unlocking frontier tiers.',
    resources: ['OPERATIONAL_CAPACITY', 'RAW_MATERIALS', 'MONEY'],
  },
  {
    id: 'corporate.capital_and_mergers',
    domain: 'capital_markets',
    label: 'Capital Markets, Debt & M&A',
    description: 'Credit facilities, equity markets, subsidiary acquisitions, and corporate mergers.',
    isMilestoneTarget: true,
    resources: ['MONEY', 'BANKING_SERVICES', 'PERMITS', 'CONTRACTS'],
  },
  {
    id: 'parallel.autonomous_revenue',
    domain: 'parallel_operations',
    label: 'Autonomous Corporate Revenue Streams',
    description: 'Player-entitled parallel revenue streams governed by holding liquidity and entity compliance.',
    isMilestoneTarget: true,
    resources: ['CONTRACTS', 'MONEY', 'PERMITS'],
  },
  {
    id: 'inventory.universal_ledger',
    domain: 'supply_chain',
    label: 'Universal Physical Inventory & Custody Ledger',
    description: 'Conserved physical quantities, storage locations, batch/lot quality, reservations, and in-transit custody.',
    resources: ['MATERIALS', 'STORAGE', 'LOGISTICS'],
  },
  {
    id: 'construction.materials_and_sites',
    domain: 'business',
    label: 'Construction Material Yards & Site Progress',
    description: 'Physical steel, cement, timber, and modular assemblies staged at construction yards.',
    resources: ['MATERIALS', 'WORKFORCE', 'EQUIPMENT'],
  },
  {
    id: 'household.consumption_and_welfare',
    domain: 'world_simulation',
    label: 'Household Provisioning & Civilian Welfare',
    description: 'Household food, potable water, and emergency rations drawn from retail or civil reserves.',
    resources: ['MATERIALS', 'WATER', 'ENERGY'],
  },
  {
    id: 'government.strategic_reserves',
    domain: 'essential_services',
    label: 'Government Strategic Resource Reserves',
    description: 'Public emergency ration, medical supply, water, and fuel depots supporting civic continuity.',
    resources: ['MATERIALS', 'PERMITS', 'STORAGE'],
  },
  {
    id: 'reserve.brms_governance',
    domain: 'supply_chain',
    label: 'Beyond Reserve Management System (BRMS)',
    description: 'Policy-governed operational, safety, strategic, emergency, seasonal, household, energy, and financial reserves.',
    resources: ['MATERIALS', 'STORAGE', 'ENERGY', 'CAPITAL'],
  },
  {
    id: 'asset_empire.holdings_and_titles',
    domain: 'capital_markets',
    label: 'Asset Empire Holdings, Titles & Stewardship',
    description: 'Deduplicated personal and corporate asset deeds, legal titles, deterministic appraisals, contracts, and secondary transfers.',
    resources: ['MONEY', 'CONTRACTS', 'EQUIPMENT'],
  },
];

export const CAUSAL_DEPENDENCY_EDGES: readonly CausalEdge[] = [
  // Personal -> Banking -> Cards -> ATM -> Interbank -> Wallets
  {
    from: 'personal.cash_and_career',
    to: 'career.txt_employment',
    kind: 'sequential',
    rationale: 'Player starts in personal ledger/career before completing paid TXT shifts.',
  },
  {
    from: 'personal.cash_and_career',
    to: 'banking.deposit_account',
    kind: 'financial',
    rationale: 'Opening a deposit account requires valid personal ledger identity.',
  },
  {
    from: 'banking.deposit_account',
    to: 'digital_banking.debit_card',
    kind: 'sequential',
    rationale: 'Issuing a debit card requires an ACTIVE bank deposit account.',
  },
  {
    from: 'digital_banking.debit_card',
    to: 'digital_banking.atm_terminal',
    kind: 'operational',
    rationale: 'ATM withdrawals and deposits require an active card, compatible scheme, and configured PIN.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'digital_banking.atm_terminal',
    kind: 'infrastructure',
    rationale: 'Active ATM terminals require electrical power when world infrastructure simulation is enabled.',
  },
  {
    from: 'essential.communications_network',
    to: 'digital_banking.atm_terminal',
    kind: 'infrastructure',
    rationale: 'Active ATM authorization requires live telecommunications links when world infrastructure is enabled.',
  },
  {
    from: 'essential.financial_infrastructure',
    to: 'digital_banking.atm_terminal',
    kind: 'infrastructure',
    rationale: 'ATM switching relies on financial services network availability when world infrastructure is enabled.',
  },
  {
    from: 'banking.deposit_account',
    to: 'interbank.clearing_rail',
    kind: 'financial',
    rationale: 'Interbank transfers require active accounts across two distinct participating banks.',
  },
  {
    from: 'essential.communications_network',
    to: 'interbank.clearing_rail',
    kind: 'infrastructure',
    rationale: 'Interbank routing and settlement require telecommunications availability when world infrastructure is enabled.',
  },
  {
    from: 'essential.financial_infrastructure',
    to: 'interbank.clearing_rail',
    kind: 'infrastructure',
    rationale: 'Interbank clearing requires active financial services backbone when world infrastructure is enabled.',
  },
  {
    from: 'banking.deposit_account',
    to: 'wallet.emoney_and_qr',
    kind: 'financial',
    rationale: 'Wallet top-up/cash-out flows bind to an active bank deposit account.',
  },
  {
    from: 'essential.communications_network',
    to: 'wallet.emoney_and_qr',
    kind: 'infrastructure',
    rationale: 'Mobile wallet and BV-QR transactions depend on telecommunications connectivity when enabled.',
  },

  // Career / Corporate -> Businesses -> Workforce -> Supply Chain
  {
    from: 'career.txt_employment',
    to: 'business.starter_ownership',
    kind: 'optional',
    rationale: 'TXT career savings provide a valid non-deadlocked path to acquire the first Restaurant.',
  },
  {
    from: 'corporate.legal_entity',
    to: 'business.starter_ownership',
    kind: 'regulatory',
    rationale: 'Commercial ownership requires an active, sanctions-clear legal entity.',
  },
  {
    from: 'business.starter_ownership',
    to: 'workforce.hiring_and_payroll',
    kind: 'operational',
    rationale: 'Operating commercial facilities requires hiring and paying qualified workers.',
  },
  {
    from: 'workforce.hiring_and_payroll',
    to: 'business.sector_expansion',
    kind: 'operational',
    rationale: 'Upgrading business levels, branches, and new sectors requires sufficient qualified staffing.',
  },
  {
    from: 'business.starter_ownership',
    to: 'business.sector_expansion',
    kind: 'sequential',
    rationale: 'Higher-tier sectors unlock progressively from established business ownership and net worth.',
  },
  {
    from: 'business.sector_expansion',
    to: 'supply_chain.procurement_and_retail',
    kind: 'operational',
    rationale: 'Supply chain activation requires owned producer or retail commercial units.',
  },
  {
    from: 'essential.transport_and_logistics',
    to: 'supply_chain.procurement_and_retail',
    kind: 'infrastructure',
    rationale: 'Wholesale procurement and distribution require active transportation and freight logistics when enabled.',
  },

  // Essential Services Internal & Cross-Module Infrastructure Graph
  {
    from: 'essential.activation',
    to: 'essential.electricity_grid',
    kind: 'required',
    rationale: 'World infrastructure activation initializes baseline grid operations and public treasury.',
  },
  {
    from: 'essential.activation',
    to: 'essential.administration_centers',
    kind: 'regulatory',
    rationale: 'Public governance and permitting capacity scales with administration centers.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'essential.water_and_sanitation',
    kind: 'infrastructure',
    rationale: 'Water treatment and sanitation pumping depend on electricity grid availability.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'essential.communications_network',
    kind: 'infrastructure',
    rationale: 'Telecommunications towers and hubs depend on continuous grid power.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'essential.transport_and_logistics',
    kind: 'infrastructure',
    rationale: 'Transit hubs and freight logistics depend on grid power and control systems.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'essential.financial_infrastructure',
    kind: 'infrastructure',
    rationale: 'Banking and clearing data centers depend on electrical power.',
  },
  {
    from: 'essential.communications_network',
    to: 'essential.financial_infrastructure',
    kind: 'infrastructure',
    rationale: 'Financial services cannot settle without telecommunications connectivity.',
  },

  // Research & Endgame Progression
  {
    from: 'business.sector_expansion',
    to: 'research.materials_and_labs',
    kind: 'required',
    rationale: 'R&D facilities require qualifying owned industry suppliers, workforce, and capital.',
  },
  {
    from: 'essential.electricity_grid',
    to: 'research.materials_and_labs',
    kind: 'infrastructure',
    rationale: 'Active research labs require electricity threshold >= 65% when infrastructure is enabled.',
  },
  {
    from: 'essential.water_and_sanitation',
    to: 'research.materials_and_labs',
    kind: 'infrastructure',
    rationale: 'Active research labs require clean water coverage threshold >= 55% when enabled.',
  },
  {
    from: 'essential.communications_network',
    to: 'research.materials_and_labs',
    kind: 'infrastructure',
    rationale: 'Active research labs require telecommunications coverage threshold >= 60% when enabled.',
  },
  {
    from: 'research.materials_and_labs',
    to: 'research.tech_progression',
    kind: 'sequential',
    rationale: 'Executing research nodes requires an operational lab generating RP and stocked materials.',
  },
  {
    from: 'corporate.legal_entity',
    to: 'corporate.capital_and_mergers',
    kind: 'regulatory',
    rationale: 'Debt, acquisitions, and mergers require a compliant, non-sanctioned legal entity.',
  },
  {
    from: 'business.sector_expansion',
    to: 'corporate.capital_and_mergers',
    kind: 'financial',
    rationale: 'Major M&A charters and credit lines require established business portfolio scale.',
  },
  {
    from: 'essential.administration_centers',
    to: 'corporate.capital_and_mergers',
    kind: 'regulatory',
    rationale: 'Institutional permits and compliance readiness support large corporate transactions.',
  },
  {
    from: 'corporate.legal_entity',
    to: 'parallel.autonomous_revenue',
    kind: 'regulatory',
    rationale: 'Parallel revenue streams require active entity compliance and permanent player entitlement.',
  },
  {
    from: 'personal.cash_and_career',
    to: 'parallel.autonomous_revenue',
    kind: 'financial',
    rationale: 'Player Economic Profile enables early-stage non-corporate revenue streams once entitled.',
  },
  // Universal Inventory, Construction, Household & Government Reserves
  {
    from: 'supply_chain.procurement_and_retail',
    to: 'inventory.universal_ledger',
    kind: 'operational',
    rationale: 'Physical procurement, production, and retail inventory movements are conserved in the universal ledger.',
  },
  {
    from: 'essential.activation',
    to: 'inventory.universal_ledger',
    kind: 'infrastructure',
    rationale: 'Cold-chain preservation and transit completion depend on civic grid and logistics availability.',
  },
  {
    from: 'business.sector_expansion',
    to: 'construction.materials_and_sites',
    kind: 'operational',
    rationale: 'Real estate and infrastructure expansion consumes staged materials at construction sites.',
  },
  {
    from: 'inventory.universal_ledger',
    to: 'construction.materials_and_sites',
    kind: 'required',
    rationale: 'Construction sites require verified physical steel, cement, timber, and assemblies.',
  },
  {
    from: 'essential.water_and_sanitation',
    to: 'household.consumption_and_welfare',
    kind: 'infrastructure',
    rationale: 'Household welfare requires potable water and sanitation continuity.',
  },
  {
    from: 'inventory.universal_ledger',
    to: 'household.consumption_and_welfare',
    kind: 'required',
    rationale: 'Household consumption requires physical retail food, water, or emergency ration stock.',
  },
  {
    from: 'essential.administration_centers',
    to: 'government.strategic_reserves',
    kind: 'regulatory',
    rationale: 'Public administration governs strategic civil reserve custody and relief authorizations.',
  },
  {
    from: 'inventory.universal_ledger',
    to: 'government.strategic_reserves',
    kind: 'required',
    rationale: 'Government reserve depots hold auditable conserved lots in the universal physical ledger.',
  },
  {
    from: 'inventory.universal_ledger',
    to: 'reserve.brms_governance',
    kind: 'operational',
    rationale: 'Physical reserves lock real conserved lots via StockReservations inside the Universal Inventory ledger.',
  },
  {
    from: 'corporate.capital_and_mergers',
    to: 'reserve.brms_governance',
    kind: 'financial',
    rationale: 'Financial reserve allocations earmark existing whole-USD balances without minting money.',
  },
  {
    from: 'personal.cash_and_career',
    to: 'asset_empire.holdings_and_titles',
    kind: 'financial',
    rationale: 'Personal-custody asset deeds settle strictly via verified personal ledger balances.',
  },
  {
    from: 'inventory.universal_ledger',
    to: 'asset_empire.holdings_and_titles',
    kind: 'operational',
    rationale: 'Reconciles legacy physical fixed assets into deduplicated Asset Empire deeds without double counting.',
  },
];

export function auditCausalDependencyGraph(
  nodes: readonly CausalNode[] = CAUSAL_DEPENDENCY_NODES,
  edges: readonly CausalEdge[] = CAUSAL_DEPENDENCY_EDGES
): DependencyGraphAuditReport {
  const seenIds = new Set<string>();
  const duplicateNodeIds: string[] = [];
  const nodeMap = new Map<string, CausalNode>();

  for (const node of nodes) {
    if (seenIds.has(node.id)) {
      duplicateNodeIds.push(node.id);
    } else {
      seenIds.add(node.id);
      nodeMap.set(node.id, node);
    }
  }

  const invalidEdgeRefs: string[] = [];
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const node of nodeMap.values()) {
    outgoing.set(node.id, []);
    incoming.set(node.id, []);
    inDegree.set(node.id, 0);
  }

  for (const edge of edges) {
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) {
      invalidEdgeRefs.push(`${edge.from}->${edge.to}`);
      continue;
    }
    outgoing.get(edge.from)!.push(edge.to);
    incoming.get(edge.to)!.push(edge.from);
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
  }

  // Kahn's topological sort + DFS cycle extraction
  const queue: string[] = [];
  for (const [id, degree] of inDegree.entries()) {
    if (degree === 0) queue.push(id);
  }
  const topologicalOrder: string[] = [];
  const mutableDegree = new Map(inDegree);

  while (queue.length > 0) {
    const current = queue.shift()!;
    topologicalOrder.push(current);
    for (const next of outgoing.get(current) ?? []) {
      const updated = (mutableDegree.get(next) ?? 0) - 1;
      mutableDegree.set(next, updated);
      if (updated === 0) queue.push(next);
    }
  }

  const cycles: string[][] = [];
  if (topologicalOrder.length < nodeMap.size) {
    const state = new Map<string, 0 | 1 | 2>(); // 0=unvisited,1=visiting,2=done
    const stack: string[] = [];
    const dfs = (id: string) => {
      state.set(id, 1);
      stack.push(id);
      for (const next of outgoing.get(id) ?? []) {
        const nextState = state.get(next) ?? 0;
        if (nextState === 1) {
          const idx = stack.indexOf(next);
          if (idx >= 0) cycles.push([...stack.slice(idx), next]);
        } else if (nextState === 0) {
          dfs(next);
        }
      }
      stack.pop();
      state.set(id, 2);
    };
    for (const id of nodeMap.keys()) {
      if ((state.get(id) ?? 0) === 0) dfs(id);
    }
  }

  // Reachability check from all declared Day-0 root capabilities
  const reachable = new Set<string>();
  const bfs = nodes.filter((node) => node.isRoot).map((node) => node.id);
  for (const id of bfs) reachable.add(id);
  while (bfs.length > 0) {
    const current = bfs.shift()!;
    for (const next of outgoing.get(current) ?? []) {
      if (!reachable.has(next)) {
        reachable.add(next);
        bfs.push(next);
      }
    }
  }
  const unreachableFromRoot = [...nodeMap.keys()].filter((id) => !reachable.has(id));

  // Deadlock heuristic: non-root node whose incoming edges are all non-reachable or cyclic
  const deadlockedNodes = [...nodeMap.keys()].filter((id) => {
    const node = nodeMap.get(id)!;
    if (node.isRoot) return false;
    const parents = incoming.get(id) ?? [];
    if (parents.length === 0) return true;
    return !reachable.has(id);
  });

  // Hidden cross-module dependency & conflict checks (§5.1)
  const hiddenCrossModuleDependencies: string[] = [];
  const dependencyConflicts: string[] = [];
  const pairKinds = new Map<string, Set<DependencyKind>>();

  for (const edge of edges) {
    if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) continue;
    const pairKey = `${edge.from}->${edge.to}`;
    if (!pairKinds.has(pairKey)) pairKinds.set(pairKey, new Set());
    const kinds = pairKinds.get(pairKey)!;
    if (kinds.has(edge.kind)) {
      dependencyConflicts.push(`Duplicate ${edge.kind} edge: ${pairKey}`);
    } else if (
      (edge.kind === 'required' && kinds.has('optional')) ||
      (edge.kind === 'optional' && kinds.has('required'))
    ) {
      dependencyConflicts.push(`Conflicting required/optional dependency on ${pairKey}`);
    }
    kinds.add(edge.kind);

    const fromNode = nodeMap.get(edge.from)!;
    const toNode = nodeMap.get(edge.to)!;
    if (fromNode.domain !== toNode.domain && !edge.rationale.trim()) {
      hiddenCrossModuleDependencies.push(`Undocumented cross-domain edge: ${pairKey}`);
    }
  }

  // Unrecoverable chains: critical nodes that have no fallback and depend on unreachable or broken parents
  const unrecoverableChains: string[] = [...nodeMap.keys()].filter((id) => {
    const node = nodeMap.get(id)!;
    if (node.isRoot || (node.fallbackNodeIds?.length ?? 0) > 0) return false;
    if (unreachableFromRoot.includes(id)) return true;
    const criticalBrokenParent = edges.some(
      (edge) => edge.to === id && edge.critical && !nodeMap.has(edge.from)
    );
    return criticalBrokenParent;
  });

  const valid =
    duplicateNodeIds.length === 0 &&
    invalidEdgeRefs.length === 0 &&
    cycles.length === 0 &&
    unreachableFromRoot.length === 0 &&
    deadlockedNodes.length === 0 &&
    dependencyConflicts.length === 0 &&
    unrecoverableChains.length === 0;

  return {
    valid,
    nodeCount: nodeMap.size,
    edgeCount: edges.length,
    cycles,
    invalidEdgeRefs,
    duplicateNodeIds,
    unreachableFromRoot,
    deadlockedNodes,
    hiddenCrossModuleDependencies,
    dependencyConflicts,
    unrecoverableChains,
    topologicalOrder,
  };
}

export function evaluateCascadingFailureImpact(
  failedNodeIds: readonly string[],
  edges: readonly CausalEdge[] = CAUSAL_DEPENDENCY_EDGES
): { affectedNodes: string[]; criticalImpacts: string[]; optionalDegradations: string[] } {
  const affected = new Set<string>();
  const critical = new Set<string>();
  const optional = new Set<string>();
  const queue = [...failedNodeIds];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of edges) {
      if (edge.from !== current) continue;
      if (!affected.has(edge.to)) {
        affected.add(edge.to);
        queue.push(edge.to);
      }
      if (edge.kind === 'optional') {
        optional.add(edge.to);
      } else {
        critical.add(edge.to);
      }
    }
  }

  return {
    affectedNodes: [...affected],
    criticalImpacts: [...critical],
    optionalDegradations: [...optional].filter((id) => !critical.has(id)),
  };
}

export function getNodeDependencies(
  nodeId: string,
  edges: readonly CausalEdge[] = CAUSAL_DEPENDENCY_EDGES
): CausalEdge[] {
  return edges.filter((edge) => edge.to === nodeId);
}

export function getDownstreamImpacts(
  nodeId: string,
  edges: readonly CausalEdge[] = CAUSAL_DEPENDENCY_EDGES
): string[] {
  const visited = new Set<string>();
  const queue = [nodeId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of edges) {
      if (edge.from === current && !visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push(edge.to);
      }
    }
  }
  return [...visited];
}

export function getNodesByDomain(
  domain: CausalDomain,
  nodes: readonly CausalNode[] = CAUSAL_DEPENDENCY_NODES
): CausalNode[] {
  return nodes.filter((node) => node.domain === domain);
}

export function getEdgesByKind(
  kind: DependencyKind,
  edges: readonly CausalEdge[] = CAUSAL_DEPENDENCY_EDGES
): CausalEdge[] {
  return edges.filter((edge) => edge.kind === kind);
}
