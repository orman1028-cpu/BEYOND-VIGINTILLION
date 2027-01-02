import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fromNumber, eq } from '../src/engine/bigNum.ts';
import { createInitialState } from '../src/engine/gameEngine.ts';
import {
  createInitialBankingState,
  openBankAccount,
  reconcileBanking,
} from '../src/engine/finance/banking.ts';
import {
  createInitialDigitalBankingState,
  issueDebitCard,
  setSimulatedCardPin,
  reconcileDigitalBanking,
} from '../src/engine/finance/digitalBanking.ts';
import {
  createInitialInterbankState,
  INTERBANK_RAILS,
  reconcileInterbankState,
} from '../src/engine/finance/interbank.ts';
import {
  createInitialWalletPaymentsState,
  reconcileWalletPayments,
} from '../src/engine/finance/walletPayments.ts';
import {
  getPersonalAccountBalance,
  getPersonalAvailableBalance,
  getPersonalFundsBalance,
  PLAYER_CASH_ON_HAND_ACCOUNT,
  postPersonalCredit,
  reconcilePersonalFinance,
} from '../src/engine/finance/core.ts';
import { INDEXEDDB_SAVE_DATABASE } from '../src/engine/indexedDbSave.ts';
import {
  BACKUP_SAVE_KEY,
  PRIMARY_SAVE_KEY,
  exportBackupCode,
  importBackupCode,
  loadGameFromStorage,
  saveGameToStorage,
} from '../src/engine/saveManager.ts';

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:4173';

function gameUrl(routeHash) {
  const url = new URL(BASE_URL);
  url.searchParams.set('autostart', '1');
  url.hash = routeHash.startsWith('#') ? routeHash : '#' + routeHash;
  return url.toString();
}
const NOW = Date.now();

class MemoryStorage {
  constructor(entries = []) {
    this.items = new Map(entries);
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

function loadFromRaw(raw) {
  const storage = new MemoryStorage([[PRIMARY_SAVE_KEY, raw]]);
  const loaded = loadGameFromStorage(storage);
  assert.ok(loaded.state, 'Browser save must deserialize successfully');
  return loaded.state;
}

async function waitForSavedState(page) {
  await page.waitForFunction((key) => Boolean(localStorage.getItem(key)), PRIMARY_SAVE_KEY);
  const raw = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
  assert.ok(raw, 'Primary save must be present after a financial operation');
  return { raw, state: loadFromRaw(raw) };
}

async function waitForSaveChange(page, previousRaw) {
  await page.waitForFunction(
    ({ key, previous }) => localStorage.getItem(key) !== previous,
    { key: PRIMARY_SAVE_KEY, previous: previousRaw }
  );
  return waitForSavedState(page);
}

async function waitForWalletMovements(page, expectedCount) {
  try {
    await page.waitForFunction(
      ({ key, count }) => {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) return false;
          const envelope = JSON.parse(raw);
          const movements = envelope?.data?.walletPayments?.movements;
          return Array.isArray(movements) && movements.length >= count;
        } catch {
          return false;
        }
      },
      { key: PRIMARY_SAVE_KEY, count: expectedCount },
      { timeout: 12_000 }
    );
  } catch (error) {
    const diagnostic = await page.evaluate((key) => {
      const raw = localStorage.getItem(key);
      if (!raw) return { hasSave: false };
      try {
        const data = JSON.parse(raw)?.data;
        return {
          hasSave: true,
          schemaVersion: data?.schemaVersion,
          walletMovements: data?.walletPayments?.movements?.length ?? null,
          walletAccountCount: data?.walletPayments?.walletAccounts?.length ?? null,
          financeTransactionCount: data?.personalFinance?.transactions?.length ?? null,
          walletTopUpTransactions: data?.personalFinance?.transactions?.filter(
            (item) => item.sourceType === 'wallet-topup'
          ).length ?? null,
        };
      } catch {
        return { hasSave: true, parseable: false };
      }
    }, PRIMARY_SAVE_KEY);
    const visibleText = (await page.locator('body').innerText()).slice(-5000);
    console.log('WALLET_TOPUP_DIAGNOSTIC ' + JSON.stringify({ diagnostic, visibleText }));
    throw error;
  }
  return waitForSavedState(page);
}

async function assertNoHorizontalOverflow(page, label) {
  const sizes = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert.ok(
    sizes.document <= sizes.viewport + 1 && sizes.body <= sizes.viewport + 1,
    label + ' horizontal overflow: viewport=' + sizes.viewport +
      ', document=' + sizes.document + ', body=' + sizes.body
  );
}

function buildSeedSave() {
  const initial = createInitialState(NOW);
  const opened = openBankAccount(initial.personalFinance, initial.banking ?? createInitialBankingState(), {
    idempotencyKey: 'phase4-browser-fixture-account-bca',
    institutionId: 'bca',
    productId: 'bca.basic-savings',
    postedAt: NOW - 4_000,
    consentAccepted: true,
  });
  assert.equal(opened.ok, true, opened.message);
  assert.ok(opened.account);

  const credit = postPersonalCredit(opened.personalFinance, {
    idempotencyKey: 'phase3-browser-fixture-payroll',
    sourceType: 'txt-payroll',
    sourceReference: 'phase3-browser-fixture',
    amount: fromNumber(2_500),
    postedAt: NOW - 3_000,
    description: 'Phase 3 browser acceptance fixture income',
    personalAccountCode: opened.account.ledgerAccountCode,
  });
  assert.equal(credit.ok, true, credit.message);

  const destination = openBankAccount(credit.state, opened.banking, {
    idempotencyKey: 'phase4-browser-fixture-account-bri',
    institutionId: 'bri',
    productId: 'bri.basic-savings',
    postedAt: NOW - 2_500,
    consentAccepted: true,
  });
  assert.equal(destination.ok, true, destination.message);
  assert.ok(destination.account);

  const digital = initial.digitalBanking ?? createInitialDigitalBankingState();
  const issued = issueDebitCard(destination.personalFinance, destination.banking, digital, {
    idempotencyKey: 'phase3-browser-fixture-card',
    accountId: opened.account.id,
    scheme: 'GPN_SIM',
    type: 'VIRTUAL',
    issuedAt: NOW - 2_000,
  });
  assert.equal(issued.ok, true, issued.message);

  const configured = setSimulatedCardPin(
    issued.personalFinance,
    issued.state,
    issued.card.id,
    '4826',
    NOW - 1_000
  );
  assert.equal(configured.ok, true, configured.message);

  const state = {
    ...initial,
    personalFinance: configured.personalFinance,
    banking: destination.banking,
    digitalBanking: configured.state,
    interbank: initial.interbank ?? createInitialInterbankState(),
    walletPayments: initial.walletPayments ?? createInitialWalletPaymentsState(NOW),
    lastSavedTimestamp: NOW,
    highestTimestampSeen: Math.max(initial.highestTimestampSeen, NOW),
  };
  assert.equal(reconcilePersonalFinance(state.personalFinance).ok, true);
  assert.equal(reconcileBanking(state.banking, state.personalFinance).ok, true);
  assert.equal(reconcileInterbankState(state.interbank, state.banking, state.personalFinance).ok, true);
  assert.equal(reconcileDigitalBanking(state.digitalBanking, state.banking, state.personalFinance).ok, true);

  const storage = new MemoryStorage();
  const previous = {
    ...state,
    lastSavedTimestamp: Math.max(1, NOW - 2_000),
    highestTimestampSeen: Math.max(state.highestTimestampSeen, NOW - 2_000),
  };
  const previousSaved = saveGameToStorage(previous, storage);
  assert.equal(previousSaved.ok, true, 'Previous snapshot fixture must be saved');
  const saved = saveGameToStorage(state, storage);
  assert.equal(saved.ok, true, 'Seed save must be serialized by the production save manager');
  const raw = storage.getItem(PRIMARY_SAVE_KEY);
  const backupRaw = storage.getItem(BACKUP_SAVE_KEY);
  assert.ok(raw);
  assert.ok(backupRaw);
  return { raw, backupRaw, wealth: getPersonalFundsBalance(state.personalFinance) };
}

async function readIndexedDbSnapshots(page) {
  return page.evaluate(async (databaseName) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const transaction = db.transaction(['snapshots', 'corruptArchives', 'metadata'], 'readonly');
      const snapshots = transaction.objectStore('snapshots');
      const archives = transaction.objectStore('corruptArchives');
      const metadata = transaction.objectStore('metadata');
      const [primary, backup, corruptArchives, revision] = await Promise.all([
        new Promise((resolve, reject) => {
          const request = snapshots.get('primary');
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error);
        }),
        new Promise((resolve, reject) => {
          const request = snapshots.get('backup');
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error);
        }),
        new Promise((resolve, reject) => {
          const request = archives.getAll();
          request.onsuccess = () => resolve(request.result ?? []);
          request.onerror = () => reject(request.error);
        }),
        new Promise((resolve, reject) => {
          const request = metadata.get('revision');
          request.onsuccess = () => resolve(request.result?.value ?? 0);
          request.onerror = () => reject(request.error);
        }),
      ]);
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read transaction aborted'));
      });
      return { primary, backup, corruptArchives, revision };
    } finally {
      db.close();
    }
  }, INDEXEDDB_SAVE_DATABASE);
}

async function corruptIndexedDbSnapshots(page) {
  return page.evaluate(async (databaseName) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(['snapshots', 'corruptArchives'], 'readwrite');
        const snapshots = transaction.objectStore('snapshots');
        const archives = transaction.objectStore('corruptArchives');
        const primaryRequest = snapshots.get('primary');
        const backupRequest = snapshots.get('backup');
        const corruptPrimary = 'INTERRUPTED-CORRUPT-PRIMARY-' + Date.now();
        const corruptBackup = 'INTERRUPTED-CORRUPT-BACKUP-' + Date.now();
        const archiveBase = Date.now() - 20_000;
        for (let index = 0; index < 7; index += 1) {
          for (const slot of ['primary', 'backup']) {
            archives.put({
              id: 'rotation-' + slot + '-' + index,
              slot,
              raw: 'old-corrupt-' + slot + '-' + index,
              archivedAt: archiveBase + index,
              source: 'indexeddb',
              reason: 'replaced-corrupt-slot',
            });
          }
        }
        primaryRequest.onsuccess = () => {
          if (!primaryRequest.result) {
            transaction.abort();
            return;
          }
          snapshots.put({
            ...primaryRequest.result,
            raw: corruptPrimary,
            savedAt: Date.now() + 1,
          });
        };
        backupRequest.onsuccess = () => {
          if (!backupRequest.result) {
            transaction.abort();
            return;
          }
          snapshots.put({
            ...backupRequest.result,
            raw: corruptBackup,
            savedAt: Date.now(),
          });
        };
        transaction.oncomplete = () => resolve({ corruptPrimary, corruptBackup });
        transaction.onerror = () => reject(transaction.error ?? new Error('Could not inject corrupt IndexedDB fixtures'));
        transaction.onabort = () => reject(transaction.error ?? new Error('Corrupt fixture transaction aborted'));
      });
    } finally {
      db.close();
    }
  }, INDEXEDDB_SAVE_DATABASE);
}

async function assertIndexedDbTransactionRollback(page) {
  const before = await readIndexedDbSnapshots(page);
  const result = await page.evaluate(async (databaseName) => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      return await new Promise((resolve) => {
        const transaction = db.transaction(['snapshots', 'metadata'], 'readwrite');
        const snapshots = transaction.objectStore('snapshots');
        const metadata = transaction.objectStore('metadata');
        const request = snapshots.get('primary');
        request.onsuccess = () => {
          const current = request.result;
          snapshots.put({ ...current, raw: 'PARTIAL-WRITE-MUST-ROLL-BACK' });
          metadata.put({ key: 'revision', value: 999_999_999 });
          transaction.abort();
        };
        transaction.oncomplete = () => resolve(false);
        transaction.onabort = () => resolve(true);
        transaction.onerror = () => resolve(true);
      });
    } finally {
      db.close();
    }
  }, INDEXEDDB_SAVE_DATABASE);
  assert.equal(result, true, 'Injected IndexedDB transaction must abort');
  const after = await readIndexedDbSnapshots(page);
  assert.equal(after.primary?.raw, before.primary?.raw, 'Aborted primary update must leave previous checkpoint intact');
  assert.equal(after.revision, before.revision, 'Aborted metadata revision must remain unchanged');
}

async function runCorruptLocalStorageRecoveryAcceptance(browser, seed) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  let page;
  const corruptPrimary = 'BROKEN-LEGACY-PRIMARY-' + Date.now();
  try {
    await context.addInitScript(
      ({ primaryKey, backupKey, corrupt, backup }) => {
        localStorage.setItem(primaryKey, corrupt);
        localStorage.setItem(backupKey, backup);
      },
      { primaryKey: PRIMARY_SAVE_KEY, backupKey: BACKUP_SAVE_KEY, corrupt: corruptPrimary, backup: seed.backupRaw }
    );
    page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 30_000 });
    const restored = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    assert.ok(restored, 'A valid primary must be restored from the valid legacy backup');
    const restoredState = loadFromRaw(restored);
    assert.ok(eq(getPersonalFundsBalance(restoredState.personalFinance), seed.wealth), 'Recovered personal wealth must not change');
    const database = await readIndexedDbSnapshots(page);
    assert.ok(database.primary, 'Recovered primary must be present in IndexedDB');
    assert.ok(database.corruptArchives.some((item) => item.raw === corruptPrimary), 'Corrupt legacy primary bytes must be archived in IndexedDB');
    assert.equal(database.primary.raw === corruptPrimary, false);
    assert.deepEqual(errors, [], 'Legacy recovery browser errors: ' + errors.join(' | '));
    console.log('PASS: Corrupt legacy primary recovered from backup and quarantined in IndexedDB without changing personal wealth.');
  } finally {
    await context.close();
  }
}

function assertFinancialIntegrity(state, label) {
  const finance = reconcilePersonalFinance(state.personalFinance);
  const banking = reconcileBanking(state.banking, state.personalFinance);
  const digital = reconcileDigitalBanking(state.digitalBanking, state.banking, state.personalFinance);
  assert.equal(finance.ok, true, label + ': Financial Core reconciliation ' + JSON.stringify({
    invalidTransactions: finance.invalidTransactions,
    unbalancedJournals: finance.unbalancedJournals,
    missingJournalTransactions: finance.missingJournalTransactions,
    orphanJournals: finance.orphanJournals,
    duplicateIdempotencyKeys: finance.duplicateIdempotencyKeys,
    negativePersonalBalance: finance.negativePersonalBalance,
    negativeAccountBalances: finance.negativeAccountBalances,
    balanceProjectionMismatch: finance.balanceProjectionMismatch,
  }));
  assert.equal(banking.ok, true, label + ': Banking reconciliation ' + JSON.stringify(banking.errors));
  assert.equal(digital.ok, true, label + ': Digital Banking reconciliation ' + JSON.stringify(digital.errors));
  const interbank = reconcileInterbankState(
    state.interbank ?? createInitialInterbankState(),
    state.banking ?? createInitialBankingState(),
    state.personalFinance
  );
  assert.equal(interbank.ok, true, label + ': Interbank reconciliation ' + JSON.stringify(interbank.errors));
  const wallet = reconcileWalletPayments(
    state.walletPayments ?? createInitialWalletPaymentsState(state.lastSavedTimestamp),
    state.personalFinance,
    state.banking ?? createInitialBankingState()
  );
  assert.equal(wallet.ok, true, label + ': Wallet/merchant reconciliation ' + JSON.stringify(wallet.errors));
}


async function runMobileTouchSmoke(browser, seed) {
  const context = await browser.newContext({
    viewport: { width: 393, height: 873 },
    screen: { width: 393, height: 873 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
  });
  try {
    await context.addInitScript(
      ({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); },
      { key: PRIMARY_SAVE_KEY, value: seed.raw }
    );
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    const employmentDialog = page.locator('[aria-labelledby="txt-employment-letter-title"]');
    await employmentDialog.waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByTestId('txt-offer-declaration-checkbox').tap();
    await page.getByRole('button', { name: /Accept Appointment/ }).tap();
    await employmentDialog.waitFor({ state: 'hidden', timeout: 15_000 });

    const appointmentConfirmation = page.getByTestId('txt-appointment-confirmation-modal');
    await appointmentConfirmation.waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByTestId('txt-confirmation-continue-btn').tap();
    await appointmentConfirmation.waitFor({ state: 'hidden', timeout: 15_000 });

    // Appointment confirmation routes to Career; explicitly reopen the Banking touch destination.
    await page.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible' });
    await assertNoHorizontalOverflow(page, 'Mobile touch 393px');
    const inputMode = await page.evaluate(() => ({
      touchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
    }));
    assert.ok(inputMode.touchPoints > 0, 'Mobile context must expose touch input');
    assert.equal(inputMode.coarsePointer, true, 'Mobile context must expose a coarse pointer');
    assert.deepEqual(errors, [], 'Mobile touch runtime errors: ' + errors.join(' | '));
    console.log('PASS: Android-style touch viewport accepted onboarding by tap and rendered Banking without overflow.');
  } finally {
    await context.close();
  }
}

async function main() {
  const seed = buildSeedSave();
  const browser = await chromium.launch({ headless: true });
  let page;

  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 960 },
      deviceScaleFactor: 1,
    });
    await context.addInitScript(
      ({ primaryKey, backupKey, primary, backup }) => {
        if (!localStorage.getItem(primaryKey)) localStorage.setItem(primaryKey, primary);
        if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey, backup);
      },
      {
        primaryKey: PRIMARY_SAVE_KEY,
        backupKey: BACKUP_SAVE_KEY,
        primary: seed.raw,
        backup: seed.backupRaw,
      }
    );
    page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    await page.locator('[data-start="true"]').waitFor({ state: 'detached', timeout: 10_000 });
    // First-time saves must accept the in-game TWENTY 8 employment letter before banking is available.
    const employmentDialog = page.locator('[aria-labelledby="txt-employment-letter-title"]');
    await employmentDialog.waitFor({ state: 'visible', timeout: 30_000 });

    const firstMigration = await readIndexedDbSnapshots(page);
    assert.equal(firstMigration.primary?.raw, seed.raw, 'Legacy localStorage primary must migrate byte-for-byte into IndexedDB');
    assert.equal(firstMigration.backup?.raw, seed.backupRaw, 'Legacy localStorage backup must migrate byte-for-byte into IndexedDB');
    const mirroredMigration = await page.evaluate(([primaryKey, backupKey]) => ({
      primary: localStorage.getItem(primaryKey),
      backup: localStorage.getItem(backupKey),
    }), [PRIMARY_SAVE_KEY, BACKUP_SAVE_KEY]);
    assert.equal(mirroredMigration.primary, seed.raw, 'Legacy primary mirror must remain available after migration');
    assert.equal(mirroredMigration.backup, seed.backupRaw, 'Legacy backup mirror must remain available after migration');
    assert.ok(firstMigration.revision > 0, 'IndexedDB migration must create a durable revision');
    console.log('PASS: LocalStorage primary/backup migrated into IndexedDB without deleting or altering legacy source bytes.');

    // Acceptance is an explicit player decision; satisfy the declaration checkbox before submitting.
    await page.getByTestId('txt-offer-declaration-checkbox').check();
    await page.getByRole('button', { name: /Accept Appointment/ }).click();
    await employmentDialog.waitFor({ state: 'hidden', timeout: 15_000 });

    // The product intentionally presents a second confirmation dialog after durable acceptance.
    const appointmentConfirmation = page.getByTestId('txt-appointment-confirmation-modal');
    await appointmentConfirmation.waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByTestId('txt-confirmation-continue-btn').click();
    await appointmentConfirmation.waitFor({ state: 'hidden', timeout: 15_000 });

    // Continuing the appointment routes the player to Career; re-open the seeded Banking destination.
    await page.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByRole('navigation', { name: 'Financial District locations' })
      .getByRole('button', { name: 'ATM & Cards' }).click();
    await page.getByRole('heading', { name: 'My debit cards' }).waitFor({ state: 'visible' });
    await page.getByRole('tab', { name: /Card Payments/ }).click();
    await page.getByRole('heading', { name: 'Authorize Card Payment' }).waitFor({ state: 'visible' });
    await assertNoHorizontalOverflow(page, 'Desktop 1440px');

    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'Mobile 390px');
    await page.setViewportSize({ width: 1440, height: 960 });

    // Register and activate the production service worker before testing offline reload.
    await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) throw new Error('Service Worker API is unavailable');
      await navigator.serviceWorker.ready;
    });
    if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 20_000 });
    }

    // Card authorization must reduce available balance without changing posted wealth.
    await page.getByLabel('Merchant ID').fill('BV-SIM-E2E-MERCHANT');
    await page.getByLabel('Amount (USD)').fill('25');
    await page.getByRole('button', { name: 'Authorize', exact: true }).click();
    await page.getByRole('button', { name: 'Capture', exact: true }).waitFor({ state: 'visible' });

    let saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After card authorization');
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), seed.wealth));
    assert.ok(eq(getPersonalAvailableBalance(saved.state.personalFinance), fromNumber(2_475)));
    assert.equal(
      saved.state.personalFinance.authorizationHolds.filter((hold) => hold.status === 'ACTIVE').length,
      1
    );

    const saveBeforeQrCapture = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await page.getByRole('button', { name: 'Capture', exact: true }).click();
    saved = await waitForSaveChange(page, saveBeforeQrCapture);
    assertFinancialIntegrity(saved.state, 'After card capture');
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_475)));
    assert.equal(saved.state.digitalBanking.authorizations[0]?.status, 'CAPTURED');
    assert.equal(
      saved.state.personalFinance.transactions.filter((transaction) =>
        transaction.sourceType === 'card-purchase'
      ).length,
      1,
      'Card capture must post exactly one Financial Core transaction'
    );

    // ATM withdrawal and deposit must conserve the cash-on-hand ledger and note inventory.
    await page.getByRole('tab', { name: 'ATM Cash Booth' }).click();
    await page.getByLabel('Amount (USD)').fill('50');
    await page.getByLabel('Card PIN').fill('4826');
    await page.getByRole('button', { name: 'Withdraw cash', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After ATM withdrawal');
    assert.ok(eq(
      getPersonalAccountBalance(saved.state.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT),
      fromNumber(50)
    ));
    const playerCashCents = Object.entries(saved.state.digitalBanking.playerCashInventory)
      .reduce((sum, [denomination, count]) => sum + Number(denomination) * count, 0);
    assert.equal(playerCashCents, 5_000, 'Player cash notes must reconcile to the cash-on-hand ledger');
    const primaryEnvelopeAfterWithdrawal = JSON.parse(saved.raw);
    assert.equal(
      primaryEnvelopeAfterWithdrawal.data?.digitalBanking?.atmTransactions?.length,
      1,
      'Primary save must persist the ATM withdrawal receipt'
    );
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 1,
      'ATM withdrawal must persist one terminal receipt with its Financial Core transfer');

    await page.getByLabel('Card PIN').fill('4826');
    await page.getByRole('button', { name: 'Deposit cash', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After ATM deposit');
    assert.ok(eq(
      getPersonalAccountBalance(saved.state.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT),
      fromNumber(0)
    ));
    assert.equal(
      Object.values(saved.state.digitalBanking.playerCashInventory).reduce((sum, count) => sum + count, 0),
      0
    );
    const primaryEnvelopeAfterDeposit = JSON.parse(saved.raw);
    assert.equal(
      primaryEnvelopeAfterDeposit.data?.digitalBanking?.atmTransactions?.length,
      2,
      'Primary save must retain both ATM withdrawal and deposit receipts'
    );
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 2);

    // Verify issuer/acquirer-aware pricing for a simulated shared ATM.
    await page.getByLabel('ATM terminal').selectOption('atm-bersama-sim-central-001');
    const sharedAtmFeeLabel = page.getByText(/Fee\s+\$?0\.50/);
    await sharedAtmFeeLabel.waitFor({ state: 'visible' });
    assert.ok((await sharedAtmFeeLabel.textContent() ?? '').includes('0.50'));
    await page.getByLabel('ATM terminal').selectOption('atm-bv-central-001');

    // Interbank transfer is managed in the dedicated Mobile Banking workspace.
    await page.getByRole('button', { name: 'Mobile Banking' }).click();
    const interbankDialog = page.getByRole('dialog', { name: 'BV Mobile Banking' });
    await interbankDialog.waitFor({ state: 'visible' });
    await interbankDialog.getByLabel('Amount (USD)').fill('50');
    await interbankDialog.getByRole('button', { name: 'Submit transfer', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After interbank submission');
    const submittedInstruction = saved.state.interbank.instructions.at(-1);
    assert.equal(submittedInstruction?.railId, 'BI_FAST_SIM');
    assert.equal(submittedInstruction?.status, 'SUBMITTED');
    assert.ok(submittedInstruction?.holdId);
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_475)));

    await interbankDialog.getByRole('tab', { name: /Clearing/ }).click();
    await interbankDialog.getByRole('button', { name: 'Process rail', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After interbank settlement');
    const settledInstruction = saved.state.interbank.instructions.find((item) => item.id === submittedInstruction.id);
    const settledBatch = saved.state.interbank.clearingBatches.find((item) =>
      item.id === settledInstruction?.clearingBatchId
    );
    if (settledInstruction?.status !== 'SETTLED') {
      console.log('INTERBANK_DIAGNOSTIC ' + JSON.stringify({
        rail: INTERBANK_RAILS.find((item) => item.id === submittedInstruction?.railId),
        instruction: {
          status: settledInstruction?.status,
          submittedAt: settledInstruction?.submittedAt,
          settlementDueAt: settledInstruction?.settlementDueAt,
          routedAt: settledInstruction?.routedAt,
          failureCode: settledInstruction?.failureCode,
        },
        batch: settledBatch ? {
          status: settledBatch.status,
          settlementDueAt: settledBatch.settlementDueAt,
          settledAt: settledBatch.settledAt,
          failureCode: settledBatch.failureCode,
          totalPrincipal: settledBatch.totalPrincipal,
          positions: settledBatch.participantPositions,
        } : null,
        clock: saved.state.worldTime,
        transactions: saved.state.personalFinance.transactions.filter((item) =>
          item.sourceType === 'interbank-transfer' || item.sourceType === 'interbank-fee'
        ),
      }));
    }
    assert.equal(settledInstruction?.status, 'SETTLED');
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_474.75)));
    assert.equal(saved.state.personalFinance.transactions.filter((item) => item.sourceType === 'interbank-transfer').length, 1);
    assert.equal(saved.state.personalFinance.transactions.filter((item) => item.sourceType === 'interbank-fee').length, 1);
    const bcaAccount = saved.state.banking.accounts.find((account) => account.institutionId === 'bca');
    const briAccount = saved.state.banking.accounts.find((account) => account.institutionId === 'bri');
    assert.ok(bcaAccount && briAccount);
    assert.ok(eq(getPersonalAccountBalance(saved.state.personalFinance, bcaAccount.ledgerAccountCode), fromNumber(2_424.75)));
    assert.ok(eq(getPersonalAccountBalance(saved.state.personalFinance, briAccount.ledgerAccountCode), fromNumber(50)));

    // Phase 5: top-up only moves funds from a bank deposit into the in-game wallet.
    await interbankDialog.getByRole('button', { name: 'Close mobile banking' }).click();
    await page.getByRole('navigation', { name: 'Financial District locations' })
      .getByRole('button', { name: 'Wallet & QR' }).click();
    await page.getByRole('tab', { name: /Wallet & P2P/ }).waitFor({ state: 'visible' });
    const walletHeading = page.getByRole('heading', { name: 'Top up wallet' });
    await walletHeading.scrollIntoViewIfNeeded();
    const topUpInput = page.getByLabel('Wallet top-up amount');
    await topUpInput.fill('100');
    const topUpButton = page.getByRole('button', { name: 'Top up from bank', exact: true });
    assert.equal(await topUpButton.isEnabled(), true, 'Wallet top-up must be enabled when the player has an active bank account.');
    assert.equal(await topUpInput.inputValue(), '100');
    const saveBeforeWalletTopUp = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await topUpButton.click();
    await page.waitForTimeout(250);
    console.log('WALLET_TOPUP_IMMEDIATE ' + JSON.stringify({
      buttonEnabled: await topUpButton.isEnabled(),
      amount: await topUpInput.inputValue(),
      visibleText: await page.locator('body').innerText(),
      alerts: await page.locator('[role="alert"], [data-sonner-toast]').allInnerTexts(),
    }));
    saved = await waitForWalletMovements(page, 1);
    assertFinancialIntegrity(saved.state, 'After wallet top-up');
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_474.75)));
    assert.equal(saved.state.personalFinance.transactions.filter((item) => item.sourceType === 'wallet-topup').length, 1);
    const walletAccount = saved.state.walletPayments.walletAccounts[0];
    assert.ok(walletAccount);
    assert.ok(eq(getPersonalAccountBalance(saved.state.personalFinance, walletAccount.ledgerAccountCode), fromNumber(100)));

    // QR MPM static payment from wallet: hold, capture, merchant batch settlement, refund.
    await page.getByRole('tab', { name: /BV-QR Checkout/ }).click();
    await page.getByLabel('Funding source').selectOption('WALLET:wallet-dana-player');
    await page.getByLabel('QR payment amount').fill('25');
    const saveBeforeQrAuthorization = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await page.getByRole('button', { name: 'Pay via BV-QR', exact: true }).click();
    saved = await waitForSaveChange(page, saveBeforeQrAuthorization);
    assertFinancialIntegrity(saved.state, 'After QR payment authorization');
    const authorizedPayment = saved.state.walletPayments.paymentInstructions.at(-1);
    assert.equal(authorizedPayment?.status, 'AUTHORIZED');
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_474.75)));
    await page.getByRole('button', { name: 'Capture', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After QR payment capture');
    const capturedPayment = saved.state.walletPayments.paymentInstructions.find((item) => item.id === authorizedPayment.id);
    assert.equal(capturedPayment?.status, 'CAPTURED');
    assert.equal(saved.state.personalFinance.transactions.filter((item) => item.sourceType === 'merchant-payment').length, 1);
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_449.75)));

    await page.getByRole('tab', { name: /Merchants/ }).click();
    const saveBeforeMerchantBatch = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await page.getByRole('button', { name: 'Create settlement batch', exact: true }).click();
    saved = await waitForSaveChange(page, saveBeforeMerchantBatch);
    assertFinancialIntegrity(saved.state, 'After merchant batch creation');
    const merchantBatch = saved.state.walletPayments.settlementBatches.at(-1);
    assert.ok(merchantBatch);
    assert.ok(eq(merchantBatch.grossAmount, fromNumber(25)));
    assert.ok(eq(merchantBatch.merchantFeeAmount, fromNumber(0.43)));
    assert.ok(eq(merchantBatch.merchantNetAmount, fromNumber(24.57)));
    const saveBeforeMerchantSettlement = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await page.getByRole('button', { name: 'Settle', exact: true }).click();
    saved = await waitForSaveChange(page, saveBeforeMerchantSettlement);
    assertFinancialIntegrity(saved.state, 'After merchant settlement');
    assert.equal(saved.state.walletPayments.settlementBatches.find((item) => item.id === merchantBatch.id)?.status, 'SETTLED');

    await page.getByRole('tab', { name: /BV-QR Checkout/ }).click();
    await page.getByPlaceholder(/^Max /).fill('10');
    const saveBeforeRefund = await page.evaluate((key) => localStorage.getItem(key), PRIMARY_SAVE_KEY);
    await page.getByRole('button', { name: 'Refund', exact: true }).click();
    saved = await waitForSaveChange(page, saveBeforeRefund);
    assertFinancialIntegrity(saved.state, 'After merchant partial refund');
    const refundedPayment = saved.state.walletPayments.paymentInstructions.find((item) => item.id === authorizedPayment.id);
    assert.equal(refundedPayment?.status, 'PARTIALLY_REFUNDED');
    assert.ok(refundedPayment && eq(refundedPayment.refundedAmount, fromNumber(10)));
    assert.equal(saved.state.personalFinance.transactions.filter((item) => item.sourceType === 'merchant-refund').length, 1);
    assert.ok(eq(getPersonalAccountBalance(saved.state.personalFinance, walletAccount.ledgerAccountCode), fromNumber(85)));
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_459.75)));

    // Reload online: card, statements, ATM, wallet and merchant payment history must survive in v27.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible' });
    saved = await waitForSavedState(page);
    const onlineReloadEnvelope = JSON.parse(saved.raw);
    assert.equal(
      onlineReloadEnvelope.data?.digitalBanking?.atmTransactions?.length,
      2,
      'Primary save must preserve both ATM receipts through online reload'
    );
    assertFinancialIntegrity(saved.state, 'After online reload');
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 2);
    assert.equal(
      saved.state.personalFinance.transactions.filter((transaction) =>
        transaction.sourceType === 'atm-withdrawal' || transaction.sourceType === 'atm-deposit'
      ).length,
      2,
      'Online reload must retain both ATM Financial Core postings'
    );
    assert.ok(eq(getPersonalFundsBalance(saved.state.personalFinance), fromNumber(2_459.75)));
    assert.ok(eq(getPersonalAccountBalance(saved.state.personalFinance, walletAccount.ledgerAccountCode), fromNumber(85)));

    // Offline reload must serve the app shell from the active service worker.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) throw new Error('The page is not controlled by the service worker');
    });
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByRole('navigation', { name: 'Financial District locations' })
      .getByRole('button', { name: 'ATM & Cards' }).click();
    await page.getByRole('tab', { name: 'ATM Cash Booth' }).click();

    // A local ATM operation must still post and autosave while the browser is offline.
    await page.getByLabel('Amount (USD)').fill('50');
    await page.getByLabel('Card PIN').fill('4826');
    await page.getByRole('button', { name: 'Withdraw cash', exact: true }).click();
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After offline ATM withdrawal');
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 3);
    assert.ok(eq(
      getPersonalAccountBalance(saved.state.personalFinance, PLAYER_CASH_ON_HAND_ACCOUNT),
      fromNumber(50)
    ));

    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible', timeout: 30_000 });
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After offline reload');
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 3, 'Offline reload must not duplicate ATM transactions');

    await context.setOffline(false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible' });
    saved = await waitForSavedState(page);
    assertFinancialIntegrity(saved.state, 'After returning online');
    assert.equal(saved.state.digitalBanking.atmTransactions.length, 3);

    // Backup-code import and backup-slot recovery must preserve a reconciled v29 state.
    const saveSlots = await page.evaluate(
      ([primaryKey, backupKey]) => ({
        primary: localStorage.getItem(primaryKey),
        backup: localStorage.getItem(backupKey),
      }),
      [PRIMARY_SAVE_KEY, BACKUP_SAVE_KEY]
    );
    assert.ok(saveSlots.primary, 'Primary v29 save must exist');
    assert.ok(saveSlots.backup, 'A valid previous save must be retained as backup');
    const indexedBeforeRollback = await readIndexedDbSnapshots(page);
    assert.ok(indexedBeforeRollback.primary?.raw);
    assert.ok(indexedBeforeRollback.backup?.raw);
    await assertIndexedDbTransactionRollback(page);
    console.log('PASS: An aborted IndexedDB transaction rolled back primary and revision without partial writes.');

    const corruptIndexed = await corruptIndexedDbSnapshots(page);
    const beforeCorruptRecovery = await readIndexedDbSnapshots(page);
    assert.equal(beforeCorruptRecovery.primary?.raw, corruptIndexed.corruptPrimary);
    assert.equal(beforeCorruptRecovery.backup?.raw, corruptIndexed.corruptBackup);
    const revisionBeforeManualSave = Number(beforeCorruptRecovery.revision);
    await page.getByRole('button', { name: 'Save game' }).click();
    await page.waitForFunction(async ({ databaseName, revision }) => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const transaction = db.transaction(['metadata'], 'readonly');
          const request = transaction.objectStore('metadata').get('revision');
          request.onsuccess = () => resolve(Number(request.result?.value ?? 0) > revision);
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    }, { databaseName: INDEXEDDB_SAVE_DATABASE, revision: revisionBeforeManualSave }, { timeout: 15_000 });
    const afterCorruptRecovery = await readIndexedDbSnapshots(page);
    assert.ok(afterCorruptRecovery.primary?.raw && afterCorruptRecovery.backup?.raw);
    assert.ok(loadFromRaw(afterCorruptRecovery.primary.raw), 'New IndexedDB primary must be readable after corrupt-slot recovery');
    assert.ok(loadFromRaw(afterCorruptRecovery.backup.raw), 'Previous valid IndexedDB snapshot must be retained as backup');
    assert.ok(afterCorruptRecovery.corruptArchives.some((item) => item.raw === corruptIndexed.corruptPrimary));
    assert.ok(afterCorruptRecovery.corruptArchives.some((item) => item.raw === corruptIndexed.corruptBackup));
    for (const slot of ['primary', 'backup']) {
      const archive = afterCorruptRecovery.corruptArchives.filter((item) => item.slot === slot);
      assert.equal(archive.length, 5, slot + ' archive must rotate to the five most recent unique records');
      assert.equal(archive.some((item) => item.raw === 'old-corrupt-' + slot + '-0'), false, 'Oldest archive must rotate out');
    }
    console.log('PASS: Corrupt IndexedDB primary/backup were archived, valid snapshots recovered, and each archive ring rotated to five entries.');

    const currentState = loadFromRaw(saveSlots.primary);
    assertFinancialIntegrity(currentState, 'Export source');
    const backupCode = exportBackupCode(currentState);
    const imported = importBackupCode(backupCode);
    assert.ok(imported, 'Exported backup code must import successfully');
    assertFinancialIntegrity(imported, 'Imported backup code');
    assert.ok(eq(
      getPersonalFundsBalance(imported.personalFinance),
      getPersonalFundsBalance(currentState.personalFinance)
    ));
    assert.equal(imported.digitalBanking.atmTransactions.length, 3);

    const recoveryStorage = new MemoryStorage([
      [PRIMARY_SAVE_KEY, '{corrupted-primary-save'],
      [BACKUP_SAVE_KEY, saveSlots.backup],
    ]);
    const recovered = loadGameFromStorage(recoveryStorage);
    assert.ok(recovered.state, 'A corrupt primary save must recover from the valid backup');
    assert.equal(recovered.recoveredFromBackup, true);
    assertFinancialIntegrity(recovered.state, 'Backup-slot recovery');

    // A second same-origin tab must not become a competing save writer.
    const secondTab = await context.newPage();
    const secondTabErrors = [];
    secondTab.on('pageerror', (error) => secondTabErrors.push(error.message));
    await secondTab.goto(gameUrl('#/game/banking'), { waitUntil: 'domcontentloaded' });
    await secondTab.getByText('Game sedang aktif di tab lain').waitFor({ state: 'visible', timeout: 30_000 });
    assert.deepEqual(secondTabErrors, [], 'Read-only second-tab errors: ' + secondTabErrors.join(' | '));
    await page.close();
    await secondTab.reload({ waitUntil: 'domcontentloaded' });
    await secondTab.getByRole('heading', { name: 'Banking & Payments Ecosystem' }).waitFor({ state: 'visible', timeout: 30_000 });
    assert.equal(await secondTab.getByText('Game sedang aktif di tab lain').count(), 0, 'Second tab must acquire writer after the first tab closes');
    await secondTab.close();
    await context.close();

    await runCorruptLocalStorageRecoveryAcceptance(browser, seed);
    await runMobileTouchSmoke(browser, seed);

    assert.deepEqual(pageErrors, [], 'Browser runtime errors: ' + pageErrors.join(' | '));

    console.log('PASS: Banking UI rendered at desktop and mobile viewports without horizontal overflow.');
    console.log('PASS: Card authorization reserved funds; capture posted exactly once.');
    console.log('PASS: ATM withdrawal/deposit preserved the Financial Core cash ledger and note inventory.');
    console.log('PASS: Interbank switching, clearing, settlement and network fee posted once through Financial Core.');
    console.log('PASS: Wallet top-up, QR capture, merchant net settlement and bounded refund reconciled through Financial Core.');
    console.log('PASS: Save v29 survived online reload, offline operation, offline reload and reconnection.');
    console.log('PASS: Backup export/import and corrupt-primary recovery preserved reconciled financial state.');
  } catch (error) {
    if (page) {
      try {
        await page.screenshot({ path: '/tmp/phase3-browser-e2e-failure.png', fullPage: true });
      } catch {
        // Keep the original acceptance failure.
      }
    }
    throw error;
  } finally {
    await browser.close();
  }
}

await main();
