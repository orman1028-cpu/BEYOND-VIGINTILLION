import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createInitialState } from '../src/engine/gameEngine.ts';
import { PRIMARY_SAVE_KEY, saveGameToStorage } from '../src/engine/saveManager.ts';
import { NAVIGATION_ITEMS } from '../src/navigation/registry.ts';

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:4173';
const OUTPUT_DIR = process.env.PHASE4_VISUAL_DIR ?? 'artifacts/phase4-visual-audit';
const VIEWPORTS = [
  { id: 'mobile-390x844', width: 390, height: 844 },
  { id: 'desktop-1440x960', width: 1440, height: 960 },
];
const THEME_MATRIX = [
  { id: 'amoled', mode: 'amoled', colorScheme: 'dark', routes: NAVIGATION_ITEMS.map((item) => item.id) },
  { id: 'amoled-high-contrast', mode: 'amoled', colorScheme: 'dark', highContrast: true, routes: NAVIGATION_ITEMS.map((item) => item.id) },
];

class MemoryStorage {
  constructor() {
    this.items = new Map();
  }
  getItem(key) {
    return this.items.has(key) ? this.items.get(key) : null;
  }
  setItem(key, value) {
    this.items.set(key, String(value));
  }
  removeItem(key) {
    this.items.delete(key);
  }
}

function createSeedSave(themeMode, companyOwned = false) {
  const state = createInitialState(Date.now());
  state.settings.themeMode = themeMode;
  if (companyOwned) {
    state.businesses = {
      ...state.businesses,
      restaurant: { owned: 1, level: 1, branches: 1 },
    };
  }
  const storage = new MemoryStorage();
  const result = saveGameToStorage(state, storage);
  assert.equal(result.ok, true, 'Visual audit fixture must serialize through the production save manager');
  const raw = storage.getItem(PRIMARY_SAVE_KEY);
  assert.ok(raw, 'Visual audit fixture must include a production-format save');
  return raw;
}

function routeHash(slug) {
  return '#/game/' + encodeURIComponent(slug);
}

function safeName(value) {
  return value.replace(/[^a-z0-9-]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
}

async function prepareContext(browser, theme, options = {}) {
  const { companyOwned = false, initialRoute = 'dashboard' } = options;
  const context = await browser.newContext({
    viewport: VIEWPORTS[0],
    screen: VIEWPORTS[0],
    deviceScaleFactor: 1,
    colorScheme: theme.colorScheme,
  });
  await context.addInitScript(
    ({ key, value, highContrast }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
      localStorage.setItem('bv_high_contrast_v1', highContrast ? '1' : '0');
    },
    {
      key: PRIMARY_SAVE_KEY,
      value: createSeedSave(theme.mode, companyOwned),
      highContrast: Boolean(theme.highContrast),
    }
  );
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  const initialUrl = BASE_URL + '/?autostart=1' + routeHash(initialRoute);
  await page.goto(initialUrl, { waitUntil: 'domcontentloaded' });
  const employmentDialog = page.locator('[aria-labelledby="txt-employment-letter-title"]');
  try {
    await employmentDialog.waitFor({ state: 'visible', timeout: 20_000 });

    // The in-game appointment requires an explicit declaration before acceptance.
    await page.getByTestId('txt-offer-declaration-checkbox').check();
    await page.getByRole('button', { name: /Accept Appointment/ }).click();
    await employmentDialog.waitFor({ state: 'hidden', timeout: 15_000 });

    // Durable acceptance is followed by a separate appointment confirmation.
    const appointmentConfirmation = page.getByTestId('txt-appointment-confirmation-modal');
    await appointmentConfirmation.waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByTestId('txt-confirmation-continue-btn').click();
    await appointmentConfirmation.waitFor({ state: 'hidden', timeout: 15_000 });

    // Continue navigates to Career; restore the route that this visual audit is meant to inspect.
    await page.goto(initialUrl, { waitUntil: 'domcontentloaded' });
  } catch (error) {
    const body = await page.locator('body').innerText().catch(() => '');
    if (/Accept Appointment/i.test(body)) throw error;
  }
  await page.waitForTimeout(350);
  await page.evaluate(() => {
    document.querySelectorAll('[data-sonner-toast]').forEach((toast) => toast.remove());
  });
  return { context, page, pageErrors, consoleErrors };
}

async function verifyCompanyGate(browser, theme, routeId, fallbackSlug, report) {
  const targetHash = routeHash(routeId);
  const expectedHash = routeHash(fallbackSlug);
  const session = await prepareContext(browser, theme, { initialRoute: routeId });
  const { page, context, pageErrors, consoleErrors } = session;

  try {
    // 1. Initial deep link: access must be resolved before the first module is accepted.
    await page.waitForFunction((expected) => window.location.hash === expected, expectedHash, { timeout: 10_000 });
    await page.waitForFunction(
      () => (document.querySelector('main')?.innerText ?? '').trim().length >= 40,
      undefined,
      { timeout: 15_000 }
    );
    const initial = await page.evaluate(() => ({
      hash: window.location.hash,
      moduleTextLength: (document.querySelector('main')?.innerText ?? '').trim().length,
    }));
    assert.equal(initial.hash, expectedHash, routeId + ' initial deep link must resolve to ' + fallbackSlug);
    assert.ok(initial.moduleTextLength >= 40, routeId + ' initial fallback must render real module content');

    // 2. Live hash change: older links must be redirected and the visible module must follow.
    await page.evaluate((nextHash) => {
      if (window.location.hash !== nextHash) window.location.hash = nextHash;
    }, targetHash);
    await page.waitForFunction((expected) => window.location.hash === expected, expectedHash, { timeout: 10_000 });
    await page.waitForFunction(
      () => (document.querySelector('main')?.innerText ?? '').trim().length >= 40,
      undefined,
      { timeout: 15_000 }
    );
    const hashChange = await page.evaluate(() => ({
      hash: window.location.hash,
      moduleTextLength: (document.querySelector('main')?.innerText ?? '').trim().length,
    }));
    assert.equal(hashChange.hash, expectedHash, routeId + ' hash-change access must resolve to ' + fallbackSlug);
    assert.ok(hashChange.moduleTextLength >= 40, routeId + ' hash-change fallback must render real module content');

    // 3. Browser Back: simulate a stale blocked history entry from an older app version.
    await page.evaluate(({ safeHash, blockedHash }) => {
      const base = window.location.pathname + window.location.search;
      window.history.replaceState({ audit: 'safe' }, '', base + safeHash);
      window.history.pushState({ audit: 'legacy-blocked' }, '', base + blockedHash);
      window.history.pushState({ audit: 'later-valid' }, '', base + '#/game/settings');
    }, { safeHash: expectedHash, blockedHash: targetHash });
    await page.goBack();
    await page.waitForFunction((expected) => window.location.hash === expected, expectedHash, { timeout: 10_000 });
    const backNavigation = await page.evaluate(() => ({
      hash: window.location.hash,
      moduleTextLength: (document.querySelector('main')?.innerText ?? '').trim().length,
    }));
    assert.equal(backNavigation.hash, expectedHash, routeId + ' browser Back must canonicalize a stale blocked entry');
    assert.ok(backNavigation.moduleTextLength >= 40, routeId + ' browser Back fallback must render real module content');

    report.companyGateChecks.push({
      theme: theme.id,
      requestedRoute: routeId,
      expectedFallback: fallbackSlug,
      initialDeepLink: initial.hash,
      hashChange: hashChange.hash,
      browserBack: backNavigation.hash,
      fallbackModuleTextLength: Math.min(initial.moduleTextLength, hashChange.moduleTextLength, backNavigation.moduleTextLength),
      status: 'PASS',
    });
    report.runtimeErrors.push(...pageErrors.map((message) => ({ theme: theme.id, route: routeId, message })));
    report.consoleErrors.push(...consoleErrors.map((message) => ({ theme: theme.id, route: routeId, message })));
  } finally {
    await context.close();
  }
}

async function captureRoute(page, theme, route, viewport, outputDir, report) {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  const hash = routeHash(route.slug);
  await page.evaluate((nextHash) => {
    if (window.location.hash !== nextHash) window.location.hash = nextHash;
  }, hash);

  // Organization and Workforce screenshots use an explicitly company-owned
  // fixture. Any redirect here is therefore an unexpected route/access defect.
  await page.waitForFunction((expected) => window.location.hash === expected, hash, { timeout: 10_000 });
  await page.waitForTimeout(300);
  let actualRouteState = await page.evaluate(() => ({
    href: window.location.href,
    hash: window.location.hash,
    documentTitle: document.title,
    bodyTextLength: (document.body.innerText ?? '').trim().length,
  }));
  if (actualRouteState.hash !== hash) {
    throw new Error(
      'Phase 4 route navigation failed for ' + route.id + ' (' + route.slug + '). ' +
      'Expected hash ' + hash + '; actual state: ' + JSON.stringify(actualRouteState)
    );
  }

  // Confirm that the app did not asynchronously redirect after the first check.
  await page.waitForTimeout(300);
  actualRouteState = await page.evaluate(() => ({
    href: window.location.href,
    hash: window.location.hash,
    documentTitle: document.title,
    bodyTextLength: (document.body.innerText ?? '').trim().length,
  }));
  if (actualRouteState.hash !== hash) {
    throw new Error(
      'Phase 4 route settled on an unexpected destination for ' + route.id + ' (' + route.slug + '). ' +
      'Expected hash ' + hash + '; actual state: ' + JSON.stringify(actualRouteState)
    );
  }

  await page.evaluate(() => {
    document.querySelectorAll('[data-sonner-toast]').forEach((toast) => toast.remove());
  });

  const diagnostics = await page.evaluate(() => {
    const root = document.documentElement;
    const body = document.body;
    const headings = [...document.querySelectorAll('h1, h2')]
      .filter((node) => node.getBoundingClientRect().width > 0)
      .slice(0, 8)
      .map((node) => (node.textContent ?? '').trim())
      .filter(Boolean);
    return {
      viewportWidth: window.innerWidth,
      documentWidth: root.scrollWidth,
      bodyWidth: body.scrollWidth,
      bodyTextLength: (body.innerText ?? '').trim().length,
      headings,
      effectiveTheme: root.dataset.theme === 'amoled' && root.classList.contains('dark') ? 'amoled' : 'unexpected',
      highContrast: root.classList.contains('theme-high-contrast'),
      documentColorScheme: getComputedStyle(root).colorScheme,
      resolvedHash: window.location.hash,
      moduleContentTextLength: (document.querySelector('main')?.lastElementChild?.innerText ?? '').trim().length,
    };
  });

  assert.equal(
    diagnostics.highContrast,
    Boolean(theme.highContrast),
    theme.id + ' must apply the requested High Contrast setting before capture'
  );

  const directory = path.join(outputDir, theme.id, viewport.id);
  await mkdir(directory, { recursive: true });
  const screenshotPath = path.join(directory, safeName(route.slug) + '.png');
  await page.screenshot({ path: screenshotPath, fullPage: true, animations: 'disabled' });

  report.captures.push({
    theme: theme.id,
    route: route.id,
    slug: route.slug,
    viewport: viewport.id,
    screenshot: path.relative(outputDir, screenshotPath).split(path.sep).join('/'),
    routeStatus: 'rendered',
    resolvedRoute: route.id,
    ...diagnostics,
  });
  if (diagnostics.documentWidth > diagnostics.viewportWidth + 1 ||
      diagnostics.bodyWidth > diagnostics.viewportWidth + 1) {
    report.overflowWarnings.push({
      theme: theme.id,
      route: route.id,
      viewport: viewport.id,
      viewportWidth: diagnostics.viewportWidth,
      documentWidth: diagnostics.documentWidth,
      bodyWidth: diagnostics.bodyWidth,
    });
  }
  if (diagnostics.moduleContentTextLength < 40) {
    report.lowContentWarnings.push({
      theme: theme.id,
      route: route.id,
      viewport: viewport.id,
      moduleContentTextLength: diagnostics.moduleContentTextLength,
      reason: 'Active module content is unexpectedly empty or too short; shell/navigation text is excluded.',
      headings: diagnostics.headings,
    });
  }
}

async function main() {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const report = {
    schemaVersion: 1,
    baseUrl: BASE_URL,
    generatedAt: new Date().toISOString(),
    viewports: VIEWPORTS,
    themeMatrix: THEME_MATRIX.map(({ id, mode, colorScheme, highContrast, routes }) => ({
      id, mode, colorScheme, highContrast: Boolean(highContrast), routeCount: routes.length,
    })),
    routeCount: NAVIGATION_ITEMS.length,
    captures: [],
    overflowWarnings: [],
    lowContentWarnings: [],
    companyGateChecks: [],
    runtimeErrors: [],
    consoleErrors: [],
    notes: [
      'Automated evidence capture only; screenshots still require visual review.',
      'Organization and Workforce are captured with a production-format company-owned fixture.',
      'Separate no-company deep-link checks verify Organization → Profile and Workforce → Dashboard access fallbacks.',
      'AMOLED High Contrast and Light High Contrast capture every route on both configured viewports.',
      'The script verifies the persisted High Contrast preference is active before every capture.',
      'Full contrast/WCAG and physical-device checks are not performed by this script.',
    ],
  };
  const browser = await chromium.launch({ headless: true });

  try {
    for (const theme of THEME_MATRIX) {
      const session = await prepareContext(browser, theme);
      try {
        if (theme.id === 'amoled') {
          await verifyCompanyGate(browser, theme, 'organization', 'profile', report);
          await verifyCompanyGate(browser, theme, 'workforce', 'dashboard', report);
        }
        const routes = theme.routes
          .map((id) => NAVIGATION_ITEMS.find((item) => item.id === id))
          .filter(Boolean);
        assert.ok(routes.length > 0, 'Theme must resolve to known navigation routes');
        for (const route of routes) {
          const needsCompanyFixture = route.id === 'organization' || route.id === 'workforce';
          const routeSession = needsCompanyFixture
            ? await prepareContext(browser, theme, { companyOwned: true, initialRoute: route.slug })
            : session;
          try {
            for (const viewport of VIEWPORTS) {
              await captureRoute(routeSession.page, theme, route, viewport, OUTPUT_DIR, report);
            }
            if (needsCompanyFixture) {
              report.runtimeErrors.push(...routeSession.pageErrors.map((message) => ({ theme: theme.id, route: route.id, message })));
              report.consoleErrors.push(...routeSession.consoleErrors.map((message) => ({ theme: theme.id, route: route.id, message })));
            }
          } finally {
            if (needsCompanyFixture) await routeSession.context.close();
          }
        }
        report.runtimeErrors.push(...session.pageErrors.map((message) => ({ theme: theme.id, message })));
        report.consoleErrors.push(...session.consoleErrors.map((message) => ({ theme: theme.id, message })));
      } finally {
        await session.context.close();
      }
    }
  } finally {
    await browser.close();
  }

  await writeFile(path.join(OUTPUT_DIR, 'visual-audit-report.json'), JSON.stringify(report, null, 2) + '\n');
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const gallery = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Beyond Vigintillion · Phase 4 Visual Audit</title><style>:root{color-scheme:dark;background:#080b10;color:#edf1f5;font:14px/1.5 Inter,system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;padding:28px;max-width:1800px;margin-inline:auto}header{display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:16px;border-bottom:1px solid #293342;padding-bottom:20px;margin-bottom:22px}h1{font-size:22px;margin:0 0 4px}p{color:#9ba8b7;margin:0}.summary{display:flex;gap:14px;flex-wrap:wrap}.metric{background:#121922;border:1px solid #263240;border-radius:10px;padding:9px 12px}.metric b{color:#d7b878}.group{margin:24px 0 8px;font-size:15px;text-transform:capitalize;color:#d8bb7f}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));gap:14px}.shot{overflow:hidden;border:1px solid #283444;background:#111821;border-radius:12px}.shot-image{display:block;background:#070a0e;aspect-ratio:9/16;overflow:hidden}.shot img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}.shot-meta{padding:10px 12px;display:grid;gap:3px}.shot-meta span{font-size:12px;color:#a6b0bd}.shot-meta a{font-size:12px;color:#d9bc77;text-decoration:none;margin-top:4px}footer{margin-top:26px;color:#8492a2;font-size:12px}@media(min-width:900px){body{padding:36px}}@media(prefers-reduced-motion:no-preference){.shot{transition:border-color .15s ease,transform .15s ease}.shot:hover{border-color:#b99757;transform:translateY(-2px)}}</style></head><body><header><div><h1>Beyond Vigintillion — Phase 4 Visual Audit</h1><p>Automated browser captures · ' + escapeHtml(report.generatedAt) + '</p><p>Capture evidence only. Human visual review remains required.</p></div><div class="summary"><div class="metric"><b>' + report.captures.length + '</b> screenshots</div><div class="metric"><b>' + report.routeCount + '</b> routes</div><div class="metric"><b>' + report.overflowWarnings.length + '</b> overflow flags</div><div class="metric"><b>' + report.companyGateChecks.length + '</b> access checks</div><div class="metric"><b>' + report.lowContentWarnings.length + '</b> low-content warnings</div><div class="metric"><b>' + report.runtimeErrors.length + '</b> runtime errors</div></div></header>' + THEME_MATRIX.map((theme) => { const count = report.captures.filter((capture) => capture.theme === theme.id).length; return count ? '<h2 class="group">' + escapeHtml(theme.id) + ' · ' + count + ' captures</h2><section class="grid">' + report.captures.filter((capture) => capture.theme === theme.id).map((capture) => { const title = [capture.theme, capture.viewport, capture.route].join(' · '); const imagePath = './' + capture.screenshot.split('/').map(encodeURIComponent).join('/'); return '<article class="shot"><a class="shot-image" href="' + imagePath + '" target="_blank" rel="noreferrer"><img loading="lazy" src="' + imagePath + '" alt="' + escapeHtml(title) + '"></a><div class="shot-meta"><strong>' + escapeHtml(capture.routeStatus === 'company-gated' ? capture.route + ' · company-gated → Profile' : capture.route) + '</strong><span>' + escapeHtml(capture.theme + ' · ' + capture.viewport) + '</span><a href="' + imagePath + '" target="_blank" rel="noreferrer">Open screenshot ↗</a></div></article>'; }).join('') + '</section>' : ''; }).join('') + '<footer><a href="./visual-audit-report.json" style="color:#d9bc77">Open machine-readable report</a>. Organization and Workforce are captured with a company-owned fixture; separate no-company deep-link checks confirm Organization → Profile and Workforce → Dashboard. Automated capture does not establish WCAG conformance or physical-device acceptance.</footer></body></html>';
  await writeFile(path.join(OUTPUT_DIR, 'index.html'), gallery);
  const captures = report.captures.length;
  const expectedCaptures = THEME_MATRIX.reduce(
    (total, theme) => total + theme.routes.length * VIEWPORTS.length,
    0
  );
  console.log('PHASE4_VISUAL_AUDIT ' + JSON.stringify({
    captures,
    expectedCaptures,
    routes: report.routeCount,
    overflowWarnings: report.overflowWarnings.length,
    lowContentWarnings: report.lowContentWarnings.length,
    companyGateChecks: report.companyGateChecks.length,
    runtimeErrors: report.runtimeErrors.length,
    consoleErrors: report.consoleErrors.length,
    report: path.join(OUTPUT_DIR, 'visual-audit-report.json'),
  }));
  assert.equal(captures, expectedCaptures, 'Phase 4 visual audit must capture every configured route and viewport');
  assert.equal(report.overflowWarnings.length, 0, 'Phase 4 visual audit observed horizontal overflow');
  assert.equal(report.runtimeErrors.length, 0, 'Phase 4 visual audit observed browser runtime errors');
  assert.equal(report.consoleErrors.length, 0, 'Phase 4 visual audit observed browser console errors');
  assert.equal(report.lowContentWarnings.length, 0, 'Phase 4 visual audit observed blank/low-content module captures');
  assert.equal(report.companyGateChecks.length, 2, 'Company access gate checks must cover Organization and Workforce redirects');
}

await main();
