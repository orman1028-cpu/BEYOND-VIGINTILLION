import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../engine/gameEngine';
import { computeEconomy } from '../engine/economy';
import { RESEARCH_BRANCHES } from '../engine/data/research';
import { SECTORS } from '../engine/data/industries';
import { getBreadcrumbItems, getQuickAccessItems } from './engine';
import { createNavigationHash, parseNavigationHash, resolveAccessibleNavigationRoute } from './routes';
import { getPlayerNavigationItems, NAVIGATION_GROUPS, NAVIGATION_ITEMS, resolvePlayerNavigationTab } from './registry';
import { ASSET_EMPIRE_PAGES } from '../assetEmpire/types';

test('navigation registry defines 31 unique modules grouped under six IA categories', () => {
  assert.equal(NAVIGATION_ITEMS.length, 31);
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'banking'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'global-corporate'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'creator-economy'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'creator-economy'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'shop'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'shop'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'inbox'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'inbox'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'npc-contacts'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'npc-contacts'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'gifts'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'gifts'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'career'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'freelance'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'freelance'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'inventory'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'asset-empire'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'asset-empire'));
  assert.ok(getPlayerNavigationItems(false).some((item) => item.id === 'inventory'));
  assert.ok(NAVIGATION_ITEMS.some((item) => item.id === 'workforce'));
  assert.equal(new Set(NAVIGATION_ITEMS.map((item) => item.id)).size, NAVIGATION_ITEMS.length);
  assert.equal(NAVIGATION_GROUPS.length, 6);
  assert.ok(NAVIGATION_ITEMS.every((item) => NAVIGATION_GROUPS.some((group) => group.id === item.groupId)));
});

test('every canonical navigation module appears inside HUD_PILLARS (Dock and Command Deck)', async () => {
  const fs = await import('node:fs');
  const source = fs.readFileSync('src/components/HudCommandDock.tsx', 'utf8');
  const blocks = [...source.matchAll(/moduleIds:\s*\[([^\]]+)\]/g)];
  const mappedIds = new Set(
    blocks.flatMap((match) => [...match[1].matchAll(/'([^']+)'/g)].map((idMatch) => idMatch[1]))
  );
  const missing = NAVIGATION_ITEMS.filter((item) => !mappedIds.has(item.id)).map((item) => item.id);
  assert.deepEqual(missing, []);
});

test('deep-link access resolution canonicalizes gated destinations and drops incompatible child state', () => {
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'organization' }, false),
    { tab: 'profile' }
  );
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'workforce' }, false),
    { tab: 'dashboard' }
  );
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'organization' }, true),
    { tab: 'organization' }
  );
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'workforce' }, true),
    { tab: 'workforce' }
  );
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'empire', sectorId: 'food' }, false),
    { tab: 'empire', sectorId: 'food' }
  );
});

test('company-gated destinations resolve safely for players without an owned company', () => {
  assert.equal(resolvePlayerNavigationTab('organization', false), 'profile');
  assert.equal(resolvePlayerNavigationTab('workforce', false), 'dashboard');
  assert.equal(resolvePlayerNavigationTab('organization', true), 'organization');
  assert.equal(resolvePlayerNavigationTab('workforce', true), 'workforce');
  assert.equal(resolvePlayerNavigationTab('banking', false), 'banking');
});

test('hierarchical child destinations match the canonical sector and research catalogues', () => {
  const empire = NAVIGATION_ITEMS.find((item) => item.id === 'empire');
  const research = NAVIGATION_ITEMS.find((item) => item.id === 'research');

  assert.deepEqual(empire?.children?.map((child) => child.id), SECTORS.map((sector) => sector.id));
  assert.deepEqual(research?.children?.map((child) => child.id), RESEARCH_BRANCHES.map((branch) => branch.id));
});

test('every primary module round-trips through a stable deep-link hash', () => {
  for (const item of NAVIGATION_ITEMS) {
    const route = { tab: item.id };
    assert.deepEqual(parseNavigationHash(createNavigationHash(route)), route);
  }
});

test('ASSET EMPIRE pages round-trip through canonical deep links and breadcrumbs', () => {
  for (const page of ASSET_EMPIRE_PAGES) {
    const route = page.id === 'overview'
      ? { tab: 'asset-empire' as const }
      : { tab: 'asset-empire' as const, assetEmpireSection: page.id };
    assert.deepEqual(parseNavigationHash(createNavigationHash(route)), route);
    const crumbs = getBreadcrumbItems({
      tab: 'asset-empire',
      assetEmpireSection: page.id,
    });
    assert.equal(crumbs[2]?.label, 'ASSET EMPIRE');
    assert.equal(crumbs.at(-1)?.label, page.id === 'overview' ? 'ASSET EMPIRE' : page.label);
  }
  assert.equal(parseNavigationHash('#/game/asset-empire/not-a-page'), null);
});

test('unified leaderboard board deep links round-trip, canonicalize company, and expose breadcrumbs', () => {
  assert.equal(createNavigationHash({ tab: 'leaderboard', leaderboardSection: 'company' }), '#/game/leaderboard');
  assert.equal(createNavigationHash({ tab: 'leaderboard', leaderboardSection: 'asset-empire' }), '#/game/leaderboard/asset-empire');
  assert.deepEqual(parseNavigationHash('#/game/leaderboard'), { tab: 'leaderboard' });
  assert.deepEqual(parseNavigationHash('#/game/leaderboard/company'), { tab: 'leaderboard' });
  assert.deepEqual(
    parseNavigationHash('#/game/leaderboard/asset-empire'),
    { tab: 'leaderboard', leaderboardSection: 'asset-empire' }
  );
  assert.equal(parseNavigationHash('#/game/leaderboard/unknown-board'), null);
  const crumbs = getBreadcrumbItems({ tab: 'leaderboard', leaderboardSection: 'asset-empire' });
  assert.equal(crumbs[2]?.label, 'Leaderboard');
  assert.equal(crumbs.at(-1)?.label, 'Asset Empire');
});

test('every sector and research branch has a resolvable deep link', () => {
  for (const sector of SECTORS) {
    const route = { tab: 'empire' as const, sectorId: sector.id };
    assert.deepEqual(parseNavigationHash(createNavigationHash(route)), route);
  }
  for (const branch of RESEARCH_BRANCHES) {
    const route = { tab: 'research' as const, researchBranchId: branch.id };
    assert.deepEqual(parseNavigationHash(createNavigationHash(route)), route);
  }
});

test('route parser rejects unknown modules, malformed segments and unknown child IDs', () => {
  assert.equal(parseNavigationHash(''), null);
  assert.equal(parseNavigationHash('#/unknown/dashboard'), null);
  assert.equal(parseNavigationHash('#/game/not-a-module'), null);
  assert.equal(parseNavigationHash('#/game/empire/sectors/not-a-sector'), null);
  assert.equal(parseNavigationHash('#/game/research/branches/not-a-branch'), null);
  assert.equal(parseNavigationHash('#/game/empire/sectors/food/extra'), null);
});

test('breadcrumbs reflect module grouping and the selected nested destination', () => {
  const empire = getBreadcrumbItems({ tab: 'empire', sectorId: 'food' });
  assert.deepEqual(empire.map((crumb) => crumb.label), [
    'Dashboard',
    'Empire Management',
    'Business Empire',
    'Food & Beverage',
  ]);

  const research = getBreadcrumbItems({ tab: 'research', researchBranchId: 'ai' });
  assert.deepEqual(research.map((crumb) => crumb.label), [
    'Dashboard',
    'Technology',
    'Research & Development',
    'Artificial Intelligence',
  ]);
});

test('mobile quick access stays at four unique destinations and keeps the active module reachable', () => {
  const state = createInitialState();
  const economy = computeEconomy(state);
  const quickAccess = getQuickAccessItems({ activeTab: 'leaderboard', state, economy }, 4);

  assert.equal(quickAccess.length, 4);
  assert.equal(quickAccess.some((item) => item.id === 'organization'), false);
  assert.equal(new Set(quickAccess.map((item) => item.id)).size, 4);
  assert.ok(quickAccess.some((item) => item.id === 'leaderboard'));
});

test('employee navigation uses Personal Profile before employment and hides executive controls', () => {
  const employeeItems = getPlayerNavigationItems(false);
  const employeeProfile = employeeItems.find((item) => item.id === 'profile');
  assert.equal(employeeProfile?.label, 'Personal Profile');
  assert.equal(employeeProfile?.shortLabel, 'Personal');
  assert.equal(employeeItems.some((item) => item.id === 'organization'), false);
  assert.equal(employeeItems.some((item) => item.id === 'workforce'), false);
});

test('candidate and alumni profiles use career-phase labels without executive identity', () => {
  const candidate = getPlayerNavigationItems(false, { status: 'OFFER_PENDING', level: 1 })
    .find((item) => item.id === 'profile');
  const alumni = getPlayerNavigationItems(false, { status: 'RESIGNED', level: 4 })
    .find((item) => item.id === 'profile');
  assert.equal(candidate?.label, 'Candidate Profile');
  assert.equal(candidate?.shortLabel, 'Candidate');
  assert.equal(alumni?.label, 'Former Employee Profile');
  assert.equal(alumni?.shortLabel, 'Alumni');
});

test('active employee profile navigation follows the current promotion level', () => {
  const juniorProfile = getPlayerNavigationItems(false, { status: 'ACTIVE', level: 1 })
    .find((item) => item.id === 'profile');
  const promotedProfile = getPlayerNavigationItems(false, { status: 'ACTIVE', level: 7 })
    .find((item) => item.id === 'profile');
  const highestProfile = getPlayerNavigationItems(false, { status: 'ACTIVE', level: 9 })
    .find((item) => item.id === 'profile');

  assert.equal(juniorProfile?.label, 'Junior Employee Profile');
  assert.equal(juniorProfile?.shortLabel, 'Junior');
  assert.equal(promotedProfile?.label, 'Manager Profile');
  assert.equal(promotedProfile?.shortLabel, 'Manager');
  assert.equal(highestProfile?.label, 'General Manager Profile');
  assert.equal(highestProfile?.shortLabel, 'General Mgr');
});

test('company ownership transitions the same profile module to Executive Profile after resignation', () => {
  const executiveProfile = getPlayerNavigationItems(true, { status: 'RESIGNED', level: 9 })
    .find((item) => item.id === 'profile');
  assert.equal(executiveProfile?.label, 'Executive Profile');
  assert.equal(executiveProfile?.shortLabel, 'Profile');
});

test('dual-role navigation labels active employee with company as Employee & Owner Profile', () => {
  const dualProfile = getPlayerNavigationItems(true, { status: 'ACTIVE', level: 1 })
    .find((item) => item.id === 'profile');
  const dualManager = getPlayerNavigationItems(true, { status: 'ACTIVE', level: 7 })
    .find((item) => item.id === 'profile');

  assert.equal(dualProfile?.label, 'Employee & Owner Profile');
  assert.equal(dualProfile?.shortLabel, 'Dual Role');
  assert.equal(dualManager?.label, 'Employee & Owner Profile');
  assert.equal(dualManager?.shortLabel, 'Dual Role');
});

test('company owner navigation restores Executive Profile and Organization & Leadership', () => {
  const ownerItems = getPlayerNavigationItems(true);
  assert.equal(ownerItems.find((item) => item.id === 'profile')?.label, 'Executive Profile');
  assert.equal(ownerItems.some((item) => item.id === 'organization'), true);
  assert.equal(ownerItems.some((item) => item.id === 'workforce'), true);
});

test('profile breadcrumbs follow employee promotion, dual-role, and ownership transitions', () => {
  const personal = getBreadcrumbItems({ tab: 'profile', hasCompany: false });
  const junior = getBreadcrumbItems({
    tab: 'profile',
    hasCompany: false,
    career: { status: 'ACTIVE', level: 1 },
  });
  const manager = getBreadcrumbItems({
    tab: 'profile',
    hasCompany: false,
    career: { status: 'ACTIVE', level: 7 },
  });
  const dualRole = getBreadcrumbItems({
    tab: 'profile',
    hasCompany: true,
    career: { status: 'ACTIVE', level: 1 },
  });
  const dualRoleProg = getBreadcrumbItems({
    tab: 'profile',
    profileSection: 'progression',
    hasCompany: true,
    career: { status: 'ACTIVE', level: 1 },
  });
  const owner = getBreadcrumbItems({
    tab: 'profile',
    hasCompany: true,
    career: { status: 'RESIGNED', level: 9 },
  });

  assert.equal(personal.at(-1)?.label, 'Personal Profile');
  assert.equal(junior.at(-1)?.label, 'Junior Employee Profile');
  assert.equal(manager.at(-1)?.label, 'Manager Profile');
  assert.equal(dualRole.at(-1)?.label, 'Employee & Owner Profile');
  assert.equal(dualRoleProg.at(-1)?.label, 'Career & Ownership');
  assert.equal(owner.at(-1)?.label, 'Executive Profile');
});

test('quick access prioritizes live infrastructure and active research context', () => {
  const baseState = createInitialState();
  const state = {
    ...baseState,
    essentialServices: { ...baseState.essentialServices, enabled: true },
  };
  const economy = computeEconomy(state);
  const quickAccess = getQuickAccessItems({ activeTab: 'dashboard', state, economy }, 4);

  assert.ok(quickAccess.some((item) => item.id === 'infrastructure'));
});

test('organization section deep links round-trip and canonicalize overview to base route', () => {
  assert.equal(createNavigationHash({ tab: 'organization', organizationSection: 'overview' }), '#/game/organization');
  assert.equal(createNavigationHash({ tab: 'organization', organizationSection: 'recruitment' }), '#/game/organization/recruitment');
  assert.deepEqual(
    parseNavigationHash('#/game/organization/recruitment'),
    { tab: 'organization', organizationSection: 'recruitment' }
  );
  assert.deepEqual(
    parseNavigationHash('#/game/organization/leadership'),
    { tab: 'organization', organizationSection: 'leadership' }
  );
  assert.equal(parseNavigationHash('#/game/organization/nonexistent'), null);
});

test('infrastructure section deep links round-trip and reject unknown sections', () => {
  assert.equal(
    createNavigationHash({ tab: 'infrastructure', infrastructureSection: 'electricity' }),
    '#/game/infrastructure/electricity'
  );
  assert.equal(
    createNavigationHash({ tab: 'infrastructure', infrastructureSection: 'public-budget' }),
    '#/game/infrastructure/public-budget'
  );
  assert.deepEqual(
    parseNavigationHash('#/game/infrastructure/electricity'),
    { tab: 'infrastructure', infrastructureSection: 'electricity' }
  );
  assert.deepEqual(
    parseNavigationHash('#/game/infrastructure/administration'),
    { tab: 'infrastructure', infrastructureSection: 'administration' }
  );
  assert.equal(parseNavigationHash('#/game/infrastructure/unknown-service'), null);
});

test('workforce section deep links round-trip, canonicalize overview, and obey company gating', () => {
  assert.equal(createNavigationHash({ tab: 'workforce', workforceSection: 'overview' }), '#/game/workforce');
  assert.equal(createNavigationHash({ tab: 'workforce', workforceSection: 'individual-payroll' }), '#/game/workforce/individual-payroll');
  assert.deepEqual(
    parseNavigationHash('#/game/workforce/planning'),
    { tab: 'workforce', workforceSection: 'planning' }
  );
  assert.deepEqual(
    parseNavigationHash('#/game/workforce/intelligence'),
    { tab: 'workforce', workforceSection: 'intelligence' }
  );
  assert.equal(parseNavigationHash('#/game/workforce/invalid-section'), null);
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'workforce', workforceSection: 'planning' }, false),
    { tab: 'dashboard' }
  );
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'workforce', workforceSection: 'planning' }, true),
    { tab: 'workforce', workforceSection: 'planning' }
  );
});

test('profile section deep links round-trip, canonicalize overview, and reject invalid sections', () => {
  assert.equal(createNavigationHash({ tab: 'profile', profileSection: 'overview' }), '#/game/profile');
  assert.equal(createNavigationHash({ tab: 'profile', profileSection: 'progression' }), '#/game/profile/progression');
  assert.equal(createNavigationHash({ tab: 'profile', profileSection: 'identity' }), '#/game/profile/identity');
  assert.deepEqual(parseNavigationHash('#/game/profile'), { tab: 'profile' });
  assert.deepEqual(parseNavigationHash('#/game/profile/overview'), { tab: 'profile' });
  assert.deepEqual(
    parseNavigationHash('#/game/profile/progression'),
    { tab: 'profile', profileSection: 'progression' }
  );
  assert.deepEqual(
    parseNavigationHash('#/game/profile/identity'),
    { tab: 'profile', profileSection: 'identity' }
  );
  assert.equal(parseNavigationHash('#/game/profile/unknown-section'), null);
  assert.deepEqual(
    resolveAccessibleNavigationRoute({ tab: 'organization', organizationSection: 'recruitment' }, false),
    { tab: 'profile' }
  );
});

test('profile breadcrumbs reflect child dossier tabs for personal and executive modes', () => {
  const personalProg = getBreadcrumbItems({
    tab: 'profile',
    profileSection: 'progression',
    hasCompany: false,
    career: { status: 'ACTIVE', level: 1 },
  });
  const executiveProg = getBreadcrumbItems({
    tab: 'profile',
    profileSection: 'progression',
    hasCompany: true,
    career: { status: 'RESIGNED', level: 9 },
  });
  const identityCrumb = getBreadcrumbItems({
    tab: 'profile',
    profileSection: 'identity',
    hasCompany: true,
    career: { status: 'RESIGNED', level: 9 },
  });

  assert.equal(personalProg.at(-1)?.label, 'Career & Skills');
  assert.equal(executiveProg.at(-1)?.label, 'Standing & Lineage');
  assert.equal(identityCrumb.at(-1)?.label, 'Identity & Honors');
});

