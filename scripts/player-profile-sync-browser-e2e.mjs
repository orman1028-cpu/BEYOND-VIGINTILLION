import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4174';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const failures = [];
const results = [];

async function callHarness(page, method, ...args) {
  return page.evaluate(async ({ methodName, methodArgs }) => {
    const harness = window.__bvProfileSyncHarness;
    if (!harness || typeof harness[methodName] !== 'function') {
      throw new Error('Player profile sync browser harness method not found: ' + methodName);
    }
    return harness[methodName](...methodArgs);
  }, { methodName: method, methodArgs: args });
}

try {
  const page = await context.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => sessionStorage.getItem('__bv_profile_browser_offline') !== 'true',
    });
  });
  page.on('pageerror', (error) => failures.push(error.message));
  await page.goto(baseUrl + '/tests/player-profile-sync-browser.html', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__bvProfileSyncHarness));

  const seed = await callHarness(page, 'seedOfflineRevision');
  assert.ok(seed.ownerId && seed.revisionId && seed.mediaId, 'Local profile revision seed is incomplete.');

  // Keep the local test origin reachable so Chromium can reload the page while
  // the application observes navigator.onLine === false. Remote profile transports
  // are deterministic fakes and fail during this offline phase.
  await page.evaluate(() => sessionStorage.setItem('__bv_profile_browser_offline', 'true'));
  results.push(await callHarness(page, 'attemptOfflineSync', seed));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__bvProfileSyncHarness));
  results.push(await callHarness(page, 'inspectAfterReload', seed));

  await page.evaluate(() => sessionStorage.removeItem('__bv_profile_browser_offline'));
  results.push(await callHarness(page, 'retryAfterReconnect', seed));
  results.push(await callHarness(page, 'verifyConflictAndHydration', seed));

  assert.equal(failures.length, 0, failures.join('\n'));
  assert.equal(results.length, 4);
  assert.ok(results.every((result) => result.passed), 'One or more player profile browser acceptance checks failed.');
  console.log(JSON.stringify({ passed: results.length, results }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
