const DB_NAME = 'steam-roulette';
const DB_VERSION = 1;
const STORE = 'cache';

let dbPromise = null;
const memory = new Map();

function canUseIDB() {
  return typeof indexedDB !== 'undefined';
}

function openDB() {
  if (!canUseIDB()) return Promise.reject(new Error('indexeddb-unavailable'));
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('indexeddb-error'));
    request.onblocked = () => reject(new Error('indexeddb-blocked'));
  });
  return dbPromise;
}

function tx(mode, action) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const store = transaction.objectStore(STORE);
        let request;
        try {
          request = action(store);
        } catch (error) {
          reject(error);
          return;
        }
        transaction.oncomplete = () => resolve(request?.result);
        transaction.onerror = () => reject(transaction.error || new Error('idb-transaction-error'));
        transaction.onabort = () => reject(transaction.error || new Error('idb-aborted'));
      }),
  );
}

function memorySet(key, value, ttlMs) {
  const now = Date.now();
  memory.set(key, {
    value,
    savedAt: now,
    expiresAt: ttlMs > 0 ? now + ttlMs : 0,
  });
}

function memoryGet(key) {
  const record = memory.get(key);
  if (!record) return null;
  if (record.expiresAt && record.expiresAt < Date.now()) {
    memory.delete(key);
    return null;
  }
  return record;
}

export async function cacheGet(key, { allowStale = false } = {}) {
  const now = Date.now();
  try {
    const record = await tx('readonly', (store) => store.get(key));
    if (record) {
      const stale = Boolean(record.expiresAt && record.expiresAt < now);
      if (!stale || allowStale) {
        if (stale) memory.set(key, record);
        return { value: record.value, savedAt: record.savedAt, stale };
      }
      return null;
    }
  } catch {
    /* IndexedDB can be unavailable in private mode — fall back to memory. */
  }
  const record = memoryGet(key);
  if (!record) return null;
  const stale = Boolean(record.expiresAt && record.expiresAt < now);
  return stale && !allowStale ? null : { value: record.value, savedAt: record.savedAt, stale };
}

export async function cacheSet(key, value, ttlMs) {
  memorySet(key, value, ttlMs);
  try {
    const now = Date.now();
    await tx('readwrite', (store) =>
      store.put({
        key,
        value,
        savedAt: now,
        expiresAt: ttlMs > 0 ? now + ttlMs : 0,
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export async function cacheDelete(key) {
  memory.delete(key);
  try {
    await tx('readwrite', (store) => store.delete(key));
  } catch {
    /* ignore */
  }
}

export async function cacheClear(prefix = '') {
  for (const key of Array.from(memory.keys())) {
    if (!prefix || key.startsWith(prefix)) memory.delete(key);
  }
  try {
    await tx('readwrite', (store) => {
      if (!prefix) return store.clear();
      const request = store.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (String(cursor.key).startsWith(prefix)) cursor.delete();
        cursor.continue();
      };
      return request;
    });
  } catch {
    /* ignore */
  }
}

export async function deleteCacheDatabase() {
  memory.clear();
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      /* ignore */
    }
    dbPromise = null;
  }
  if (!canUseIDB()) return;
  await new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}
