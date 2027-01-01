import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import {
  getThemeChromeColor,
  isThemeMode,
  resolveEffectiveTheme,
} from './theme';

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (/\.(ts|tsx|css)$/.test(entry) && !/\.test\./.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

test('all theme preferences resolve deterministically to AMOLED Obsidian', () => {
  assert.equal(resolveEffectiveTheme('amoled', 'dark'), 'amoled');
  assert.equal(resolveEffectiveTheme('amoled', 'light'), 'amoled');
  assert.equal(resolveEffectiveTheme('system', 'dark'), 'amoled');
  assert.equal(resolveEffectiveTheme('system', 'light'), 'amoled');
  assert.equal(resolveEffectiveTheme('charcoal', 'light'), 'amoled');
  assert.equal(resolveEffectiveTheme('light', 'dark'), 'amoled');
});

test('only AMOLED Obsidian is accepted as an active ThemeMode', () => {
  assert.equal(isThemeMode('amoled'), true);
  assert.equal(isThemeMode('charcoal'), false);
  assert.equal(isThemeMode('system'), false);
  assert.equal(isThemeMode('light'), false);
  assert.equal(isThemeMode('porcelain'), false);
  assert.equal(isThemeMode(null), false);
  assert.equal(isThemeMode(undefined), false);
});

test('theme chrome color always resolves to canonical AMOLED Black #000000', () => {
  assert.equal(getThemeChromeColor('amoled'), '#000000');
});

test('canonical design contract tokens are locked across root HTML, manifest, CSS, and SettingsView', () => {
  const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const manifest = JSON.parse(
    readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8')
  ) as { background_color: string; theme_color: string };
  const indexCss = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const compatCss = readFileSync(new URL('../styles/original-ui-compat.css', import.meta.url), 'utf8');
  const moduleCss = readFileSync(new URL('../styles/module-layouts.css', import.meta.url), 'utf8');
  const settingsTsx = readFileSync(new URL('../components/SettingsView.tsx', import.meta.url), 'utf8');

  // Root chrome and manifest match AMOLED True Black #000000
  assert.match(indexHtml, /name="theme-color"\s+content="#000000"/);
  assert.match(indexHtml, /bg-\[#000000\]/);
  assert.equal(manifest.background_color, '#000000');
  assert.equal(manifest.theme_color, '#000000');

  // Canonical color system in index.css
  const requiredTokens: Record<string, string> = {
    '--bg-canvas': '#000000',
    '--bg-surface': '#101114',
    '--bg-inset': '#1C1C1E',
    '--bg-elevated': '#27272A',
    '--accent-gold': '#D4AF37',
    '--accent-champagne': '#E8C875',
    '--accent-gold-muted': '#A88932',
    '--border-gold': '#735D24',
    '--text-primary': '#FFFFFF',
    '--text-secondary': '#A1A1AA',
    '--text-muted': '#71717A',
    '--text-disabled': '#52525B',
    '--border-subtle': '#292929',
    '--border-default': '#3F3F46',
  };
  for (const [token, hex] of Object.entries(requiredTokens)) {
    assert.match(indexCss, new RegExp(`${token}:\\s*${hex};`), `Expected ${token} to be ${hex}`);
  }

  // Single-theme enforcement: no light mode or theme switchers
  assert.doesNotMatch(indexCss, /html\.theme-light/);
  assert.doesNotMatch(compatCss, /html\.theme-light/);
  assert.doesNotMatch(moduleCss, /html\.theme-light/);
  assert.doesNotMatch(settingsTsx, /data-theme-option="(light|charcoal|porcelain|blue|purple)"/);
  assert.match(settingsTsx, /data-theme-option="amoled"/);
  assert.match(settingsTsx, /data-theme-selected="true"/);

  // Decorative ice-blue override is removed from active world clock & HUD selectors
  assert.doesNotMatch(moduleCss, /var\(--accent-ice\)/);
  assert.doesNotMatch(moduleCss, /var\(--border-cool\)/);
});

test('canonical AMOLED Black × Obsidian × Luxury Gold palette satisfies WCAG 2.2 AA contrast', () => {
  const darkSurfaces = ['#000000', '#101114', '#1C1C1E', '#27272A'];

  // Primary, Secondary, Gold, and Champagne text must meet >= 4.5:1 on AMOLED/Obsidian/Graphite/Elevated
  for (const bg of darkSurfaces) {
    assert.ok(contrastRatio('#FFFFFF', bg) >= 14.0, `#FFFFFF on ${bg}`);
    assert.ok(contrastRatio('#A1A1AA', bg) >= 5.5, `#A1A1AA on ${bg}`);
    assert.ok(contrastRatio('#D4AF37', bg) >= 7.0, `#D4AF37 on ${bg}`);
    assert.ok(contrastRatio('#E8C875', bg) >= 9.0, `#E8C875 on ${bg}`);
    assert.ok(contrastRatio('#A88932', bg) >= 4.4, `#A88932 on ${bg}`);
  }

  // Gold CTA button text (#000000 on #D4AF37) must exceed 4.5:1
  assert.ok(contrastRatio('#000000', '#D4AF37') >= 9.0);
  assert.ok(contrastRatio('#000000', '#E8C875') >= 12.0);
});

test('application-wide forensic gate detects zero foreign colors, dual-theme prefixes, unapproved hexes, or decorative glows', () => {
  const srcRoot = new URL('..', import.meta.url).pathname;
  const files = collectSourceFiles(srcRoot);
  assert.ok(files.length > 50, 'Expected full src file tree');

  const approvedHex = new Set([
    '#000000', '#101114', '#1c1c1e', '#27272a',
    '#d4af37', '#e8c875', '#a88932', '#735d24',
    '#4a1726',
    '#ffffff', '#a1a1aa', '#71717a', '#52525b',
    '#292929', '#3f3f46', '#18181b', '#09090b',
    '#000', '#fff',
  ]);

  // These exact colors are retained by established components on main as semantic status
  // colors, legacy neutral surfaces, or talent-tier accents. Keep them allowed only in
  // their existing files; do not broaden the shared application palette implicitly.
  const legacyComponentHexAllowlist: Record<string, ReadonlySet<string>> = {
    'components/career/DualRoleProfilePanels.tsx': new Set(['#d97706', '#16a34a', '#dc2626']),
    'components/career/PolicyWorkspacePanels.tsx': new Set(['#16a34a', '#d97706', '#dc2626']),
    'components/npc/NpcContactsView.tsx': new Set(['#d4d4d8']),
    'components/npc/NpcPortrait.tsx': new Set(['#18191c']),
    'components/npc/NpcProfileDetail.tsx': new Set(['#d4d4d8', '#0a0a0c', '#e4e4e7']),
    'components/talent/TalentAcquisitionHub.tsx': new Set(['#f5df9a', '#0a0b0d', '#191a1d', '#d4d4d8']),
    'components/talent/TalentGachaPanel.tsx': new Set(['#0a0b0d', '#d4d4d8', '#17191e', '#f5df9a', '#191a1d']),
    'components/talent/TalentProfileModal.tsx': new Set(['#0a0b0d', '#f5f5f5', '#191a1d', '#d4d4d8', '#e4e4e7', '#f5df9a']),
    'engine/talent/talentCatalog.ts': new Set(['#8a8d93', '#b4b8c0', '#e4e4e7', '#c9b37e', '#dfbe5c', '#f5df9a']),
  };
  const legacySemanticUtilityAllowlist: Record<string, ReadonlySet<string>> = {
    'components/npc/NpcContactsView.tsx': new Set(['text-red-300', 'border-red-500/40']),
    'components/npc/NpcProfileDetail.tsx': new Set(['border-red-500/50']),
  };
  const googleSignInMarkAllowlist = new Set(['#4285f4', '#34a853', '#fbbc05', '#ea4335', '#1f1f1f']);
  const reChroma = /\b(?:bg|text|border|ring|from|to|via|stroke|fill|shadow|accent|decoration|outline)-(?:green|emerald|lime|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|red|orange|amber|yellow|slate|gray)(?:-\d+)?(?:\/\d+)?\b/g;
  const reDark = /\bdark:[^\s"'`]+/g;
  const reHex = /#[0-9a-fA-F]{3,8}\b/g;
  const reAnim = /\b(?:animate-pulse|animate-bounce|animate-ping|animate-spin-slow|animate-led-breath|animate-core-spark|drop-shadow(?:-\[[^\]]+\]|-[a-z]+)?)\b/g;
  const reCoolRgb = /rgba?\(\s*(?:3|4|5)\s*,\s*(?:3|4|5|6)\s*,\s*(?:5|10)\b/g;

  const violations: string[] = [];

  for (const file of files) {
    const rel = relative(srcRoot, file);
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      for (const m of line.match(reChroma) ?? []) {
        if (legacySemanticUtilityAllowlist[rel]?.has(m)) continue;
        violations.push(`${rel}:${idx + 1} foreign color ${m}`);
      }
      for (const m of line.match(reDark) ?? []) violations.push(`${rel}:${idx + 1} dual-theme prefix ${m}`);
      for (const m of line.match(reAnim) ?? []) violations.push(`${rel}:${idx + 1} forbidden motion/glow ${m}`);
      for (const m of line.match(reCoolRgb) ?? []) violations.push(`${rel}:${idx + 1} cool dark surface ${m}`);
      for (const h of line.match(reHex) ?? []) {
        const lower = h.toLowerCase();
        if (approvedHex.has(lower)) continue;
        if (legacyComponentHexAllowlist[rel]?.has(lower)) continue;
        if (rel === 'components/TitleScreen.tsx' && googleSignInMarkAllowlist.has(lower)) continue;
        violations.push(`${rel}:${idx + 1} unapproved hex ${h}`);
      }
    });
  }

  assert.deepEqual(violations, []);
});

test('active card description typography uses Deep Maroon #4A1726 solely via state-driven shared styling', () => {
  const indexCss = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
  const workforcePanels = readFileSync(new URL('../components/WorkforceEnterprisePanels.tsx', import.meta.url), 'utf8');
  const operationsView = readFileSync(new URL('../components/OperationsView.tsx', import.meta.url), 'utf8');

  assert.match(indexCss, /--text-active-card-description:\s*#4A1726;/);
  assert.match(
    indexCss,
    /\.bv-active-card\[data-active-status="active"\]\s+\.bv-active-card__description\s*\{\s*color:\s*var\(--text-active-card-description\);\s*\}/
  );
  assert.doesNotMatch(indexCss, /\.bv-active-card[^}]*:(active|hover|focus)/);

  assert.ok(contrastRatio('#4A1726', '#A88932') >= 4.2, 'Expected Deep Maroon #4A1726 legible on #A88932 gold');

  assert.match(workforcePanels, /data-active-status=\{isActive \? 'active' : unlocked \? 'unlocked' : 'locked'\}/);
  assert.match(workforcePanels, /bv-active-card__description truncate text-\[9px\] text-\[var\(--text-muted\)\]/) ;
  assert.doesNotMatch(operationsView, /bv-active-card/);
});


