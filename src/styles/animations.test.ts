import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const readText = (relPath: string) =>
  fs.readFileSync(path.join(rootDir, relPath), 'utf8');

const FUNCTIONAL_ANIMATION_CLASSES = [
  { cls: 'animate-float-up', keyframe: 'float-up-fade' },
  { cls: 'animate-core-ripple', keyframe: 'core-ripple' },
  { cls: 'animate-fx-callout', keyframe: 'bv-fx-callout' },
  { cls: 'animate-fx-celebration', keyframe: 'bv-fx-celebration' },
  { cls: 'animate-fx-combo', keyframe: 'bv-fx-combo' },
];

const PURGED_DECORATIVE_ANIMATIONS = [
  'animate-core-spark',
  'animate-spin-slow',
  'animate-led-breath',
  'animate-fx-aura',
  'animate-fx-ring',
  'animate-fx-particle',
  'animate-fx-sheen',
  'animate-fx-hud-pulse',
];

test('functional animation classes have matching rules, keyframes, and reduced-motion overrides', () => {
  const indexCss = readText('src/index.css');
  const reducedStart = indexCss.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(reducedStart !== -1, 'Missing prefers-reduced-motion block in src/index.css');
  const reducedBlock = indexCss.slice(reducedStart);

  for (const { cls, keyframe } of FUNCTIONAL_ANIMATION_CLASSES) {
    assert.match(indexCss, new RegExp(`\\.${cls}\\s*\\{`), `Missing class .${cls}`);
    assert.match(indexCss, new RegExp(`@keyframes\\s+${keyframe}\\b`), `Missing @keyframes ${keyframe}`);
    assert.match(reducedBlock, new RegExp(`\\.${cls}\\b`), `Class .${cls} missing from prefers-reduced-motion`);
  }

  for (const purged of PURGED_DECORATIVE_ANIMATIONS) {
    assert.doesNotMatch(indexCss, new RegExp(`\\.${purged}\\b`), `Decorative class .${purged} must be removed`);
  }

  assert.match(indexCss, /\.skeleton-shimmer\s*\{/);
  assert.match(indexCss, /@keyframes\s+bv-skeleton-sweep\b/);
  assert.match(reducedBlock, /\.skeleton-shimmer::after/);
});

test('Wealth Core and status indicators eliminate decorative loops, glows, and sparks', () => {
  const dashboard = readText('src/components/DashboardView.tsx');
  assert.doesNotMatch(dashboard, /\banimate-ping\b/, 'DashboardView must not use animate-ping');
  assert.doesNotMatch(dashboard, /\banimate-spin-slow\b/, 'DashboardView must not use infinite animate-spin-slow');
  assert.doesNotMatch(dashboard, /\banimate-core-spark\b/, 'DashboardView must not emit decorative spark particles');
  assert.doesNotMatch(dashboard, /\bdrop-shadow-\[/, 'DashboardView must not use drop-shadow glows');
  assert.doesNotMatch(dashboard, /\bborder-dashed\b/, 'Wealth Core horology ring must not use border-dashed');

  const statusLed = readText('src/components/ui/StatusLED.tsx');
  assert.doesNotMatch(statusLed, /\banimate-pulse\b/);
  assert.doesNotMatch(statusLed, /\banimate-led-breath\b/);
  assert.doesNotMatch(statusLed, /\bboxShadow\b/);

  const serverBadges = readText('src/components/ServerStatusBadges.tsx');
  assert.doesNotMatch(serverBadges, /\banimate-pulse\b/);
  assert.doesNotMatch(serverBadges, /\banimate-led-breath\b/);
  assert.doesNotMatch(serverBadges, /\bboxShadow\b/);
});

test('triggerFx respects OS prefers-reduced-motion and avoids full-screen aura flashes', () => {
  const app = readText('src/App.tsx');
  assert.match(app, /prefers-reduced-motion:\s*reduce/);
  assert.match(app, /!settings\.performanceMode\s*&&\s*!osReducedMotion/);
  assert.doesNotMatch(app, /\banimate-fx-hud-pulse\b/);

  const fxOverlay = readText('src/components/fx/FeedbackFxOverlay.tsx');
  assert.doesNotMatch(fxOverlay, /\banimate-fx-aura\b/);
  assert.doesNotMatch(fxOverlay, /\banimate-fx-sheen\b/);
  assert.doesNotMatch(fxOverlay, /\banimate-fx-particle\b/);
});

test('dead animation component, glass glow shadows, and cursor spotlight are removed', () => {
  assert.equal(
    fs.existsSync(path.join(rootDir, 'src/components/fx/AmbientGoldField.tsx')),
    false,
    'AmbientGoldField.tsx should be deleted'
  );

  const glassCss = readText('src/styles/luxury-glass.css');
  assert.doesNotMatch(glassCss, /bv-beam-spin/);
  assert.doesNotMatch(glassCss, /bv-specular-sheen/);
  assert.doesNotMatch(glassCss, /luxury-glass-beam/);
  assert.doesNotMatch(glassCss, /luxury-glass-sheen/);
  assert.doesNotMatch(glassCss, /luxury-glass-glare/);

  const baseMatches = glassCss.match(/^  \.luxury-glass\s*\{/gm) ?? [];
  assert.equal(baseMatches.length, 1, 'Expected a single consolidated .luxury-glass base block');
});

test('refactored progress bars animate via GPU-composited scaleX transforms', () => {
  const progressBarFiles = [
    'src/components/bpe/PfmDeskScene.tsx',
    'src/components/visuals/FinanceVisuals.tsx',
    'src/components/visuals/PrestigeConstellationDiagram.tsx',
    'src/components/UpgradesView.tsx',
    'src/components/FreelanceMarketplaceView.tsx',
    'src/components/CreatorEconomyView.tsx',
    'src/components/ParallelOperationsPanel.tsx',
    'src/components/GlobalTaxonomyView.tsx',
  ];

  for (const relPath of progressBarFiles) {
    const content = readText(relPath);
    assert.match(content, /transition-transform/, `${relPath} should use transition-transform`);
    assert.match(content, /scaleX\(/, `${relPath} should animate progress using scaleX(...)`);
    assert.doesNotMatch(content, /transition-\[width\]/, `${relPath} should not animate width directly`);
  }
});
