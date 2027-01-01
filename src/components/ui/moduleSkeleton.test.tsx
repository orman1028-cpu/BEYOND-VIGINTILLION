import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModuleSkeleton } from './ModuleSkeleton';
import {
  BANNER_HEIGHT_CLASS,
  MODULE_SKELETON_SPECS,
  PLAYSTAGE_CONTENT_FULL_BLEED,
  PLAYSTAGE_CONTENT_STANDARD,
  getPlaystageContentClass,
  resolveModuleSkeletonSpec,
} from './skeletonContract';

test('ModuleSkeleton renders visible AMOLED Obsidian status, inset metrics, and shimmer bars', () => {
  const markup = renderToStaticMarkup(<ModuleSkeleton />);

  assert.match(markup, /role="status"/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /Loading module…/);
  assert.doesNotMatch(markup, /sr-only/, 'loading text should be visibly shown rather than hidden');
  assert.match(markup, /data-bv-variant="inset"/, 'top metric placeholders must use visible inset surfaces');
  assert.doesNotMatch(markup, /data-bv-variant="quiet"/, 'top metric placeholders must not disappear as quiet/transparent boxes');
  assert.match(markup, /skeleton-shimmer/);
  assert.match(markup, /grid-cols-2/);
  assert.match(markup, /max-w-\[1600px\]/, 'non-dashboard skeleton must match App.tsx max-w-[1600px] playstage contract');
});

test('skeleton-shimmer CSS rule is defined with design tokens, paint containment, reduced-motion, and theme support', () => {
  const indexCss = readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

  assert.match(indexCss, /--skeleton-base:/);
  assert.match(indexCss, /--skeleton-highlight:/);
  assert.match(indexCss, /--skeleton-duration:/);
  assert.match(indexCss, /\.skeleton-shimmer\s*\{/);
  assert.match(indexCss, /contain:\s*layout paint;/);
  assert.match(indexCss, /will-change:\s*transform;/);
  assert.match(indexCss, /translate3d\(-100%, 0, 0\)/);
  assert.match(indexCss, /@keyframes bv-skeleton-sweep/);
  assert.match(indexCss, /\.skeleton-shimmer--glass\s*\{/);
  assert.doesNotMatch(indexCss, /html\.theme-light/, 'Light Mode must never exist in canonical AMOLED theme');
  assert.match(indexCss, /--bg-canvas:\s*#000000;/);
  assert.match(indexCss, /--bg-surface:\s*#101114;/);
  assert.match(indexCss, /--bg-inset:\s*#1C1C1E;/);
  assert.match(indexCss, /--bg-elevated:\s*#27272A;/);
  assert.match(indexCss, /--accent-gold:\s*#D4AF37;/);
  assert.match(indexCss, /--accent-champagne:\s*#E8C875;/);
  assert.match(indexCss, /--border-gold:\s*#735D24;/);
  assert.match(indexCss, /html\.theme-high-contrast\s+\.skeleton-shimmer/);
  assert.match(indexCss, /\.skeleton-shimmer::after\s*\{\s*animation:\s*none\s*!important/);
});

test('Shared Layout Contract covers all 30 routed modules with matching playstage width and distinct archetypes', () => {
  const moduleIds = Object.keys(MODULE_SKELETON_SPECS);
  assert.equal(moduleIds.length, 30, 'Expected explicit skeleton spec for all 30 routed views');

  // Dashboard uses full-bleed hero layout matching App.tsx
  assert.equal(getPlaystageContentClass('dashboard'), PLAYSTAGE_CONTENT_FULL_BLEED);
  const dashboardMarkup = renderToStaticMarkup(<ModuleSkeleton moduleId="dashboard" label="Dashboard" />);
  assert.match(dashboardMarkup, /data-bv-skeleton-archetype="hero_dashboard"/);
  assert.match(dashboardMarkup, /Loading Dashboard…/);
  assert.doesNotMatch(dashboardMarkup, /max-w-\[1600px\]/);

  // Non-dashboard routes share max-w-[1600px]
  assert.equal(getPlaystageContentClass('banking'), PLAYSTAGE_CONTENT_STANDARD);
  const mapMarkup = renderToStaticMarkup(<ModuleSkeleton moduleId="map" label="World Map" />);
  assert.match(mapMarkup, /data-bv-skeleton-archetype="map_war_room"/);
  assert.match(mapMarkup, /aria-hidden="true"/);

  const statsMarkup = renderToStaticMarkup(<ModuleSkeleton moduleId="statistics" label="Statistics" />);
  assert.match(statsMarkup, /data-bv-skeleton-archetype="ledger_table"/);
  assert.match(statsMarkup, /data-bv-skeleton-table="true"/);

  const settingsMarkup = renderToStaticMarkup(<ModuleSkeleton moduleId="settings" label="Settings" />);
  assert.match(settingsMarkup, /data-bv-skeleton-archetype="section_stack"/);
  assert.match(settingsMarkup, /data-bv-skeleton-sections="true"/);

  // Full showcase banner routes match ModuleBanner full height
  for (const id of ['corporate', 'markets', 'taxonomy']) {
    const spec = resolveModuleSkeletonSpec(id);
    assert.equal(spec.archetype, 'full_banner_workspace');
    assert.equal(spec.bannerHeightClass, BANNER_HEIGHT_CLASS.full);
  }
});

test('App.tsx, ModuleBanner.tsx, and main.tsx adhere to the Shared Layout Contract and boot a11y standards', () => {
  const appSrc = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
  assert.match(appSrc, /getPlaystagePaddingClass\(activeTab\)/);
  assert.match(appSrc, /getPlaystageContentClass\(activeTab\)/);
  assert.match(appSrc, /<ModuleSkeleton[\s\S]*moduleId=\{activeTab\}/);

  const bannerSrc = readFileSync(new URL('../visuals/ModuleBanner.tsx', import.meta.url), 'utf8');
  assert.match(bannerSrc, /BANNER_HEIGHT_CLASS/);
  assert.match(bannerSrc, /onLoad=\{\(\) => setImgLoaded\(true\)\}/);

  const mainSrc = readFileSync(new URL('../../main.tsx', import.meta.url), 'utf8');
  assert.match(mainSrc, /role="status"/);
  assert.match(mainSrc, /aria-busy="true"/);
});
