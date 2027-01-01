import { createInitialState } from '../src/engine/gameEngine';
import { fromNumber, eq } from '../src/engine/bigNum';
import {
  BACKUP_SAVE_KEY,
  CORRUPT_SAVE_ARCHIVE_KEY,
  PRIMARY_SAVE_KEY,
  encodeEnvelope,
  initializeBrowserSaveStorage,
  parseEnvelopeBundle,
  saveGameToStorage,
} from '../src/engine/saveManager';
import {
  flushIndexedDbSaveQueue,
  releaseSaveStorageSession,
} from '../src/engine/indexedDbSave';

type TestResult = { name: string; passed: boolean; details?: string };
declare global {
  interface Window {
    __bvSaveHarness?: {
      runMigrationAndRecovery: (databaseName: string) => Promise<TestResult[]>;
      runSecondTabLock: (databaseName: string) => Promise<TestResult>;
      runReleaseAndReacquire: (databaseName: string) => Promise<TestResult>;
      initializeSession: (databaseName: string) => Promise<{ mode: string; isWriter: boolean }>; 
    };
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Could not delete test database.'));
    request.onblocked = () => reject(new Error('Database deletion blocked by another test page.'));
  });
}

function readSlot(databaseName: string, slot: 'primary' | 'backup'): Promise<{ raw: string; savedAt: number } | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('snapshots')) {
        db.close();
        resolve(null);
        return;
      }
      const transaction = db.transaction(['snapshots'], 'readonly');
      const get = transaction.objectStore('snapshots').get(slot);
      get.onsuccess = () => {
        const result = get.result as { raw: string; savedAt: number } | undefined;
        resolve(result ?? null);
        db.close();
      };
      get.onerror = () => {
        db.close();
        reject(get.error);
      };
    };
  });
}

function writeCorruptPrimary(databaseName: string, raw: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['snapshots'], 'readwrite');
      transaction.objectStore('snapshots').put({
        slot: 'primary',
        raw,
        savedAt: Date.now(),
        revision: 99,
        writerId: 'test-corruptor',
        updatedAt: Date.now(),
      });
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

async function runMigrationAndRecovery(databaseName: string): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const storage = window.localStorage;
  storage.clear();
  await deleteDatabase(databaseName);

  const older = {
    ...createInitialState(1_700_000_000_000),
    cash: fromNumber(50),
    lastSavedTimestamp: 1_700_000_000_100,
    highestTimestampSeen: 1_700_000_000_100,
  };
  const latest = {
    ...createInitialState(1_700_000_000_000),
    cash: fromNumber(100),
    lastSavedTimestamp: 1_700_000_000_200,
    highestTimestampSeen: 1_700_000_000_200,
  };
  const olderRaw = encodeEnvelope(older);
  const latestRaw = encodeEnvelope(latest);
  storage.setItem(PRIMARY_SAVE_KEY, latestRaw);
  storage.setItem(BACKUP_SAVE_KEY, olderRaw);

  const bootstrap = await initializeBrowserSaveStorage(storage, databaseName);
  assert(bootstrap.access.mode === 'indexeddb', 'IndexedDB must become the primary storage backend.');
  assert(bootstrap.access.isWriter, 'The first tab must acquire the save writer lease.');
  assert(bootstrap.migratedFromLocalStorage, 'Legacy localStorage save must be migrated on first startup.');
  assert(bootstrap.load.state && eq(bootstrap.load.state.cash, fromNumber(100)), 'Latest localStorage checkpoint was not migrated.');
  assert(storage.getItem(PRIMARY_SAVE_KEY) === latestRaw, 'Legacy primary must not be removed during migration.');
  assert(storage.getItem(BACKUP_SAVE_KEY) === olderRaw, 'Legacy backup must not be removed during migration.');
  const migratedPrimary = await readSlot(databaseName, 'primary');
  const migratedBackup = await readSlot(databaseName, 'backup');
  assert(migratedPrimary?.raw === latestRaw, 'IndexedDB primary does not contain the latest legacy save.');
  assert(migratedBackup?.raw === olderRaw, 'IndexedDB backup does not contain the previous valid save.');
  results.push({ name: 'legacy localStorage migration preserves primary and backup bytes', passed: true });

  const next = {
    ...latest,
    cash: fromNumber(200),
    lastSavedTimestamp: 1_700_000_000_300,
    highestTimestampSeen: 1_700_000_000_300,
  };
  const saveResult = saveGameToStorage(next, storage);
  assert(saveResult.ok, 'Checkpoint write was refused.');
  await flushIndexedDbSaveQueue();
  const committedPrimary = await readSlot(databaseName, 'primary');
  const committedBackup = await readSlot(databaseName, 'backup');
  assert(committedPrimary, 'Atomic transaction did not write a primary snapshot.');
  assert(committedBackup, 'Atomic transaction did not preserve the previous primary as backup.');
  assert(eq(parseEnvelopeBundle(committedPrimary.raw)!.state.cash, fromNumber(200)), 'New primary cash value is incorrect.');
  assert(eq(parseEnvelopeBundle(committedBackup.raw)!.state.cash, fromNumber(100)), 'Previous primary was not preserved as backup.');
  results.push({ name: 'atomic checkpoint advances primary and preserves last valid backup', passed: true });

  await writeCorruptPrimary(databaseName, '{corrupted-indexeddb-primary');
  storage.setItem(PRIMARY_SAVE_KEY, '{corrupted-localstorage-primary');
  releaseSaveStorageSession();
  await new Promise((resolve) => window.setTimeout(resolve, 100));
  const recovered = await initializeBrowserSaveStorage(storage, databaseName);
  assert(recovered.access.isWriter, 'Writer lease was not reacquired after release.');
  assert(recovered.load.state, 'Valid backup was not used after primary corruption.');
  assert(recovered.load.recoveredFromBackup, 'Recovery did not report backup restoration.');
  assert(eq(recovered.load.state.cash, fromNumber(100)), 'Recovery did not select the latest valid backup.');
  assert(storage.getItem(PRIMARY_SAVE_KEY), 'Recovered primary mirror was not restored.');
  const archives = await new Promise<Array<{slot:string;raw:string}>>((resolve, reject) => {
    const request = indexedDB.open(databaseName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction(['corruptArchives'], 'readonly');
      const get = transaction.objectStore('corruptArchives').getAll();
      get.onsuccess = () => { resolve(get.result as Array<{slot:string;raw:string}>); db.close(); };
      get.onerror = () => { db.close(); reject(get.error); };
    };
  });
  assert(archives.some((item) => item.raw === '{corrupted-indexeddb-primary'), 'Corrupt IndexedDB bytes were not archived.');
  assert(archives.some((item) => item.raw === '{corrupted-localstorage-primary'), 'Corrupt localStorage bytes were not archived.');
  results.push({ name: 'corrupt primary restores valid backup and retains both damaged payloads', passed: true });

  // A newer save after recovery must keep the recovered save as the next backup.
  const recoveredState = recovered.load.state;
  const afterRecovery = {
    ...recoveredState,
    cash: fromNumber(300),
    lastSavedTimestamp: 1_700_000_000_400,
    highestTimestampSeen: 1_700_000_000_400,
  };
  assert(saveGameToStorage(afterRecovery, storage).ok, 'Post-recovery save was refused.');
  await flushIndexedDbSaveQueue();
  const recoveryBackup = await readSlot(databaseName, 'backup');
  assert(recoveryBackup && eq(parseEnvelopeBundle(recoveryBackup.raw)!.state.cash, fromNumber(100)), 'Post-recovery checkpoint overwrote the recovered backup.');
  results.push({ name: 'recovered checkpoint remains available as backup after next save', passed: true });

  // Inject a synchronous failure after the backup put but before the new primary put.
  // Both object-store mutations must roll back as one IndexedDB transaction.
  const beforeFailurePrimary = await readSlot(databaseName, 'primary');
  const beforeFailureBackup = await readSlot(databaseName, 'backup');
  assert(beforeFailurePrimary && beforeFailureBackup, 'Atomic rollback fixture is incomplete.');
  const objectStorePrototype = IDBObjectStore.prototype as unknown as {
    put: (this: IDBObjectStore, ...args: unknown[]) => IDBRequest<IDBValidKey>;
  };
  const originalPut = objectStorePrototype.put;
  let injectedFailure = false;
  objectStorePrototype.put = function (this: IDBObjectStore, ...args: unknown[]) {
    const value = args[0] as { slot?: string } | undefined;
    if (!injectedFailure && this.name === 'snapshots' && value?.slot === 'primary') {
      injectedFailure = true;
      throw new Error('Injected IndexedDB primary-write failure');
    }
    return originalPut.apply(this, args);
  };
  try {
    const failedAttempt = {
      ...afterRecovery,
      cash: fromNumber(400),
      lastSavedTimestamp: 1_700_000_000_500,
      highestTimestampSeen: 1_700_000_000_500,
    };
    assert(saveGameToStorage(failedAttempt, storage).ok, 'Compatibility mirror should remain writable during injected IDB failure.');
    let transactionRejected = false;
    try {
      await flushIndexedDbSaveQueue();
    } catch {
      transactionRejected = true;
    }
    assert(injectedFailure && transactionRejected, 'Injected primary-write failure did not reach the IndexedDB queue.');
  } finally {
    objectStorePrototype.put = originalPut;
  }
  const afterRollbackPrimary = await readSlot(databaseName, 'primary');
  const afterRollbackBackup = await readSlot(databaseName, 'backup');
  assert(afterRollbackPrimary?.raw === beforeFailurePrimary.raw, 'Aborted transaction partially replaced the primary snapshot.');
  assert(afterRollbackBackup?.raw === beforeFailureBackup.raw, 'Aborted transaction partially rotated the backup snapshot.');
  results.push({ name: 'interrupted IndexedDB transaction rolls back primary and backup together', passed: true });

  // The next successful checkpoint must catch up from the newer localStorage mirror.
  const afterTransientFailure = {
    ...afterRecovery,
    cash: fromNumber(500),
    lastSavedTimestamp: 1_700_000_000_600,
    highestTimestampSeen: 1_700_000_000_600,
  };
  assert(saveGameToStorage(afterTransientFailure, storage).ok, 'Retry checkpoint was refused after a transient storage failure.');
  await flushIndexedDbSaveQueue();
  const retryPrimary = await readSlot(databaseName, 'primary');
  const retryBackup = await readSlot(databaseName, 'backup');
  assert(retryPrimary && eq(parseEnvelopeBundle(retryPrimary.raw)!.state.cash, fromNumber(500)), 'Retry did not commit the new primary.');
  assert(retryBackup && eq(parseEnvelopeBundle(retryBackup.raw)!.state.cash, fromNumber(400)), 'Retry did not preserve the newer localStorage mirror as backup.');
  results.push({ name: 'retry checkpoint recovers the newer compatibility mirror after an aborted transaction', passed: true });

  releaseSaveStorageSession();
  await new Promise((resolve) => window.setTimeout(resolve, 100));
  return results;
}

async function initializeSession(databaseName: string): Promise<{ mode: string; isWriter: boolean }> {
  const bootstrap = await initializeBrowserSaveStorage(window.localStorage, databaseName);
  (window as Window & { __bvSaveAccess?: { mode: string; isWriter: boolean } }).__bvSaveAccess = bootstrap.access;
  window.dispatchEvent(new CustomEvent('bv:save-access-changed', { detail: bootstrap.access }));
  return bootstrap.access;
}

async function runSecondTabLock(databaseName: string): Promise<TestResult> {
  const access = (window as Window & { __bvSaveAccess?: { mode: string; isWriter: boolean } }).__bvSaveAccess;
  assert(access, 'The second tab did not publish its storage access state.');
  assert(access.mode === 'indexeddb', 'The second tab unexpectedly fell back from IndexedDB.');
  assert(access.isWriter === false, 'The second tab was allowed to become a concurrent writer.');
  const refused = saveGameToStorage(createInitialState(Date.now()), window.localStorage);
  assert(!refused.ok, 'Read-only second tab was allowed to mutate local save state.');
  return { name: 'second same-origin tab is read-only while first tab owns the writer lock', passed: true };
}

async function runReleaseAndReacquire(databaseName: string): Promise<TestResult> {
  releaseSaveStorageSession();
  await flushIndexedDbSaveQueue();
  const access = await initializeSession(databaseName);
  assert(access.isWriter, 'A new tab could not acquire the released writer lock.');
  return { name: 'writer lock is reacquired after the previous tab releases it', passed: true };
}

window.__bvSaveHarness = {
  runMigrationAndRecovery,
  runSecondTabLock,
  runReleaseAndReacquire,
  initializeSession,
};

const output = document.getElementById('result');
if (output) output.textContent = 'IndexedDB save test harness ready.';
