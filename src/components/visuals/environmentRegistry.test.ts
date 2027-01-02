import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const readText = (relPath: string) =>
  fs.readFileSync(path.join(rootDir, relPath), 'utf8');

const ALL_NAV_TABS = [
  'dashboard',
  'empire',
  'operations',
  'workforce',
  'banking',
  'corporate',
  'markets',
  'industries',
  'global-corporate',
  'taxonomy',
  'infrastructure',
  'upgrades',
  'research',
  'map',
  'expansion',
  'prestige',
  'achievements',
  'statistics',
  'leaderboard',
  'profile',
  'organization',
  'career',
  'freelance',
  'creator-economy',
  'gifts',
  'inbox',
  'npc-contacts',
  'inventory',
  'asset-empire',
  'shop',
  'settings',
];

test('visualAssets.ts uses literal Vite BASE_URL and every file exists on disk', () => {
  const source = readText('src/components/visuals/visualAssets.ts');
  const matches = [...source.matchAll(/^\s*(\w+):\s*`\$\{import\.meta\.env\.BASE_URL\}([^`]+)`/gm)];
  assert.ok(matches.length >= 17, `Expected >= 17 BASE_URL visual assets, found ${matches.length}`);

  for (const [, key, relPath] of matches) {
    const diskPath = path.join(rootDir, relPath);
    assert.equal(fs.existsSync(diskPath), true, `Missing image for ${key}: ${diskPath}`);
  }
});

test('environmentRegistry maps all 31 NavTab modules to valid assets with readable scrims', () => {
  const source = readText('src/components/visuals/environmentRegistry.ts');
  const visualAssetsSource = readText('src/components/visuals/visualAssets.ts');
  const assetKeys = new Set(
    [...visualAssetsSource.matchAll(/^\s*(\w+):\s*`\$\{import\.meta\.env\.BASE_URL\}/gm)].map(
      (m) => m[1]
    )
  );

  for (const tab of ALL_NAV_TABS) {
    const keyRegex = new RegExp(`(?:'${tab}'|\\b${tab}):\\s*\\{`);
    assert.match(source, keyRegex, `Missing environment registry entry for tab: ${tab}`);
  }

  const assetRefs = [...source.matchAll(/assetId:\s*'(\w+)'/g)].map((m) => m[1]);
  assert.equal(assetRefs.length, ALL_NAV_TABS.length);
  for (const ref of assetRefs) {
    assert.ok(assetKeys.has(ref), `environmentRegistry references unknown assetId: ${ref}`);
  }

  const opacities = [...source.matchAll(/ambientOpacity:\s*([0-9.]+)/g)].map((m) => Number(m[1]));
  assert.equal(opacities.length, ALL_NAV_TABS.length);
  for (const op of opacities) {
    assert.ok(op >= 0.15 && op <= 0.75, `Unexpected ambientOpacity: ${op}`);
  }
});

test('IVX asset catalog includes all new cinematic environment assets', () => {
  const catalog = readText('src/ivx/assetCatalog.ts');
  for (const key of [
    'capitalTradingFloor',
    'restaurantLuxury',
    'careerPenthouse',
    'metropolisCivilization',
    'achievementMonument',
    'creatorStudioAtelier',
    'commandDeckBridge',
    'empireFlagshipDistrict',
    'workforceCampusAtrium',
    'bankingSovereignVault',
    'taxonomyStrategyHall',
    'worldMapWarRoom',
    'giftsPrivateVault',
    'inboxCorrespondenceStudy',
  ]) {
    assert.match(catalog, new RegExp(`\\b${key}:\\s*\\{`), `Missing ${key} in IVX_ASSET_CATALOG`);
  }
});

test('ModuleBanner uses cohesive obsidian-and-gold accents with no blue mismatch', () => {
  const banner = readText('src/components/visuals/ModuleBanner.tsx');
  assert.doesNotMatch(banner, /#9FCFE5/i);
  assert.doesNotMatch(banner, /#B9D9E8/i);
  assert.doesNotMatch(banner, /128,195,224/);
  assert.match(banner, /#D4AF37|#E5C158|#F5E6C4/);
  assert.match(banner, /decoding="async"/);
  assert.match(banner, /referrerPolicy="no-referrer"/);
});

test('App.tsx mounts ModuleEnvironmentBackdrop inside the main canvas', () => {
  const app = readText('src/App.tsx');
  assert.match(app, /<ModuleEnvironmentBackdrop/);
  assert.match(app, /moduleId=\{activeTab\}/);
});

test('HudCommandDock renders an immersive Command Deck backdrop with fallback controls', () => {
  const dock = readText('src/components/HudCommandDock.tsx');
  assert.match(dock, /data-testid="command-deck-backdrop"/);
  assert.match(dock, /VISUAL_ASSETS\.commandDeckBridge/);
  assert.match(dock, /decoding="async"/);
  assert.match(dock, /referrerPolicy="no-referrer"/);
  assert.match(dock, /performanceMode/);
});

test('all previously banner-less modules now render bespoke visual background banners', () => {
  const checks: Array<[string, string]> = [
    ['src/components/EmpireView.tsx', 'empireFlagshipDistrict'],
    ['src/components/WorkforceManagementView.tsx', 'workforceCampusAtrium'],
    ['src/components/BankingView.tsx', 'bankingSovereignVault'],
    ['src/components/GlobalTaxonomyView.tsx', 'taxonomyStrategyHall'],
    ['src/components/WorldMapView.tsx', 'worldMapWarRoom'],
    ['src/components/FounderGiftsView.tsx', 'giftsPrivateVault'],
    ['src/components/ExecutiveInboxView.tsx', 'inboxCorrespondenceStudy'],
    ['src/components/ExecutiveWorkspace.tsx', 'careerPenthouse'],
  ];
  for (const [file, key] of checks) {
    const content = readText(file);
    assert.match(content, new RegExp(`VISUAL_ASSETS\\.${key}`), `${file} missing VISUAL_ASSETS.${key}`);
  }
});

test('desktop and mobile shell headers are 100% transparent without opaque fill', () => {
  const css = readText('src/styles/original-ui-compat.css');
  assert.match(css, /\.bv-shell-header\s*\{[^}]*background:transparent;[^}]*backdrop-filter:none;/);
  assert.match(css, /\.bv-mobile-header\s*\{[^}]*background:transparent;[^}]*backdrop-filter:none;/);
});
