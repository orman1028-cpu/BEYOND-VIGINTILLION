import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const root = process.cwd();
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const manifest = JSON.parse(read('public/manifest.webmanifest'));
const html = read('index.html');
const serviceWorker = read('public/sw.js');
const builtServiceWorker = read('dist/sw.js');

assert.equal(manifest.name, 'Beyond Vigintillion', 'PWA name must be configured');
assert.ok(
  typeof manifest.short_name === 'string' && manifest.short_name.length > 0 && manifest.short_name.length <= 25,
  'PWA short_name must be <= 25 characters'
);
assert.equal(manifest.display, 'standalone', 'PWA must launch in standalone mode');
assert.ok(manifest.id && manifest.start_url && manifest.scope, 'PWA id, start URL and scope are required');
assert.ok(manifest.icons.length >= 4, 'Standard PNG, maskable PNG, Apple touch, and SVG icons are required');

const hasAny192Png = manifest.icons.some(
  (icon) => icon.type === 'image/png' && icon.sizes.split(/\s+/).includes('192x192') && icon.purpose === 'any'
);
const hasAny512Png = manifest.icons.some(
  (icon) => icon.type === 'image/png' && icon.sizes.split(/\s+/).includes('512x512') && icon.purpose === 'any'
);
const hasMaskable512Png = manifest.icons.some(
  (icon) => icon.type === 'image/png' && icon.sizes.split(/\s+/).includes('512x512') && icon.purpose === 'maskable'
);
const hasConflatedPurpose = manifest.icons.some(
  (icon) => typeof icon.purpose === 'string' && icon.purpose.includes('any') && icon.purpose.includes('maskable')
);

assert.ok(hasAny192Png, 'Chromium installability requires a 192x192 PNG icon with purpose="any"');
assert.ok(hasAny512Png, 'Chromium installability requires a 512x512 PNG icon with purpose="any"');
assert.ok(hasMaskable512Png, 'Android adaptive icons require a 512x512 PNG icon with purpose="maskable"');
assert.equal(hasConflatedPurpose, false, 'Manifest icons must keep "any" and "maskable" purposes separate');

for (const icon of manifest.icons) {
  const iconPath = resolve(root, 'public', icon.src.replace(/^\.\//, ''));
  assert.ok(existsSync(iconPath), `Manifest icon is missing: ${icon.src}`);
  if (icon.type === 'image/svg+xml') {
    assert.match(readFileSync(iconPath, 'utf8'), /<svg[\s>]/, `Icon must be a valid vector SVG: ${icon.src}`);
  } else if (icon.type === 'image/png') {
    assert.ok(statSync(iconPath).size > 1024, `PNG icon must be a valid high-resolution asset: ${icon.src}`);
  } else {
    assert.fail(`Unsupported PWA icon type: ${icon.type}`);
  }
}

assert.match(html, /rel="manifest"/, 'HTML must reference the web app manifest');
assert.match(html, /rel="apple-touch-icon"[^>]*apple-touch-icon\.png/, 'HTML must include PNG apple-touch-icon');
assert.match(html, /theme-color/, 'HTML theme color must be configured');
assert.match(serviceWorker, /addEventListener\('install'/, 'Service worker install handler is required');
assert.match(serviceWorker, /addEventListener\('activate'/, 'Service worker activation handler is required');
assert.match(serviceWorker, /request\.mode === 'navigate'/, 'Navigation fallback is required for offline app-shell delivery');
assert.match(serviceWorker, /caches\.match\(scopedUrl\('index\.html'\)\)/, 'Offline app-shell fallback is required');
assert.match(builtServiceWorker, /const BUILD_ASSETS = \[\s*"/, 'Production service worker must precache built assets');
assert.match(builtServiceWorker, /const CACHE_VERSION = 'v3-[a-f0-9]{12}';/, 'Cache version must include the current shell content fingerprint');

// Independently recompute the cache fingerprint to ensure every fixed-URL shell asset
// and every built app asset participates in invalidation.
const collectBuiltFiles = (directory) => {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);
    return entry.isDirectory()
      ? collectBuiltFiles(fullPath)
      : [relative(resolve(root, 'dist'), fullPath).split(sep).join('/')];
  });
};
const buildAssets = [
  ...collectBuiltFiles(resolve(root, 'dist/assets')),
  ...collectBuiltFiles(resolve(root, 'dist/src/assets')),
  ...collectBuiltFiles(resolve(root, 'dist/fonts')),
].filter((file) => {
  if (!/\.(?:js|css|png|svg|webp|jpe?g|avif|woff2?|ttf)$/i.test(file)) return false;
  if (file.startsWith('assets/aistudio/') && file !== 'assets/aistudio/Gemini_Generated_Image_2f67c4c1.png') {
    return false;
  }
  return true;
}).sort();

const requiredFonts = [
  'fonts/Oxanium-Variable.ttf',
];
for (const fontFile of requiredFonts) {
  assert.ok(existsSync(resolve(root, 'dist', fontFile)), `Built LED font is missing: ${fontFile}`);
  assert.ok(buildAssets.includes(fontFile), `LED font must be part of the PWA precache: ${fontFile}`);
}
const cacheInputs = [
  'index.html',
  'manifest.webmanifest',
  'icons/app-icon.svg',
  'icons/app-icon-maskable.svg',
  'icons/apple-touch-icon.png',
  'icons/favicon-32x32.png',
  'icons/pwa-192x192.png',
  'icons/pwa-512x512.png',
  'icons/pwa-maskable-512x512.png',
  ...buildAssets,
].sort();
const cacheHash = createHash('sha256');
for (const file of cacheInputs) {
  cacheHash.update(file).update('\0').update(readFileSync(resolve(root, 'dist', file)));
}
const expectedCacheVersion = 'v3-' + cacheHash.digest('hex').slice(0, 12);
assert.ok(
  builtServiceWorker.includes("const CACHE_VERSION = '" + expectedCacheVersion + "';"),
  'Cache fingerprint must match all current build outputs'
);
assert.match(builtServiceWorker, /cache\.addAll\(APP_SHELL\)/, 'Production app shell must be installed into cache');
assert.ok(serviceWorker.includes('shellCache.match(request)'), 'Offline requests must check the pre-cached shell before the network');

// Verify all unbundled visual assets exist in dist and that Vite's configured BASE_URL
// is embedded in the image URLs. This catches GitHub Pages subpath 404s as well as root deploys.
const builtHtml = read('dist/index.html');
const entryScript = builtHtml.match(/src="([^"]*assets\/[^"]+\.js)"/);
assert.ok(entryScript, 'Built HTML must reference a bundled entry script');
const assetBase = entryScript[1].split('assets/')[0];
const imageFiles = [
  'title_cosmic_vault_1798100572663.jpg',
  'hero_wealth_core_1798100573803.jpg',
  'sector_tier_terrestrial_1798100573217.jpg',
  'sector_tier_orbital_1798100571913.jpg',
  'banner_corporate_finance_1798187267276.jpg',
  'banner_operations_logistics_1798187266334.jpg',
  'banner_essential_infrastructure_1798187268958.jpg',
  'banner_research_quantum_1798187267063.jpg',
  'banner_prestige_ascension_1798187268538.jpg',
  'banner_executive_boardroom_1798187269214.jpg',
  'env_capital_trading_floor_1798740919493.jpg',
  'env_restaurant_luxury_1798740921914.jpg',
  'env_career_penthouse_workspace_1798740921482.jpg',
  'env_metropolis_civilization_1798740922517.jpg',
  'env_achievement_monument_1798740922117.jpg',
  'env_creator_studio_atelier_1798740923715.jpg',
  'env_command_deck_bridge_1798741706496.jpg',
  'env_empire_flagship_district_v2_1798755354168.jpg',
  'env_workforce_campus_atrium_1798755332142.jpg',
  'env_banking_sovereign_vault_v2_1798755355211.jpg',
  'env_taxonomy_strategy_hall_1798755334178.jpg',
  'env_world_map_war_room_v2_1798755355290.jpg',
  'env_gifts_private_vault_v2_1798755355575.jpg',
  'env_inbox_correspondence_study_1798755334196.jpg',
];
const copiedImagesDir = resolve(root, 'dist/src/assets/images');
for (const imageFile of imageFiles) {
  assert.ok(existsSync(resolve(copiedImagesDir, imageFile)), `Built image is missing: src/assets/images/${imageFile}`);
}
const bundledJavaScript = readdirSync(resolve(root, 'dist/assets'))
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(resolve(root, 'dist/assets', file), 'utf8'))
  .join('');
for (const imageFile of imageFiles) {
  const expectedUrl = `${assetBase}src/assets/images/${imageFile}`;
  assert.ok(bundledJavaScript.includes(expectedUrl), `Image URL must include Vite BASE_URL: ${expectedUrl}`);
}

console.log(`PWA verification passed: ${manifest.icons.length} SVG/PNG icons, standalone manifest, scoped service worker, offline fallback, and ${imageFiles.length} BASE_URL-aware visual assets plus ${requiredFonts.length} self-hosted LED-styled UI font.`);
