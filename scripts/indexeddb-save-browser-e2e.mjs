import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:4174';
const databaseName = 'beyond-vigintillion-save-e2e-' + Date.now();
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const failures = [];
const results = [];

async function callHarness(page, method, ...args) {
  return page.evaluate(async ({ methodName, methodArgs }) => {
    const harness = window.__bvSaveHarness;
    if (!harness || !harness[methodName]) throw new Error('Save test harness method not found: ' + methodName);
    return harness[methodName](...methodArgs);
  }, { methodName: method, methodArgs: args });
}

try {
  const first = await context.newPage();
  first.on('pageerror', (error) => failures.push('first page error: ' + error.message));
  await first.goto(baseUrl + '/tests/indexeddb-save-browser.html', { waitUntil: 'networkidle' });
  await first.waitForFunction(() => Boolean(window.__bvSaveHarness));
  const storageResults = await callHarness(first, 'runMigrationAndRecovery', databaseName);
  results.push(...storageResults);
  const writerAccess = await callHarness(first, 'initializeSession', databaseName);
  if (!writerAccess.isWriter) throw new Error('First browser tab did not reacquire the IndexedDB writer lock.');

  const second = await context.newPage();
  second.on('pageerror', (error) => failures.push('second page error: ' + error.message));
  await second.goto(baseUrl + '/tests/indexeddb-save-browser.html', { waitUntil: 'networkidle' });
  await second.waitForFunction(() => Boolean(window.__bvSaveHarness));
  const secondAccess = await callHarness(second, 'initializeSession', databaseName);
  if (secondAccess.isWriter) throw new Error('Second browser tab acquired a concurrent save writer.');
  results.push(await callHarness(second, 'runSecondTabLock', databaseName));

  await first.close();
  await second.waitForTimeout(250);
  results.push(await callHarness(second, 'runReleaseAndReacquire', databaseName));

  if (failures.length) throw new Error(failures.join('\n'));
  const failed = results.filter((result) => !result.passed);
  if (failed.length) throw new Error(JSON.stringify(failed));
  console.log(JSON.stringify({ passed: results.length, results }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exitCode = 1;
} finally {
  await context.close();
  await browser.close();
}
