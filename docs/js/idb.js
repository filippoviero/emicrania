// Piccolo wrapper per IndexedDB. Tutti i dati restano sul telefono.
// Lo stesso schema è usato anche dal service worker (sw.js): se lo cambi, aggiorna entrambi.

const DB_NAME = 'emicrania';
const DB_VERSION = 1;

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Database bloccato da un’altra scheda aperta'));
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transazione annullata'));
  }));
}

const reqP = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export function getAllEntries() {
  return tx('entries', 'readonly', (s) => reqP(s.getAll()));
}

export function putEntry(entry) {
  return tx('entries', 'readwrite', (s) => { s.put(entry); });
}

export function putEntries(entries) {
  return tx('entries', 'readwrite', (s) => { entries.forEach((e) => s.put(e)); });
}

export function deleteEntry(date) {
  return tx('entries', 'readwrite', (s) => { s.delete(date); });
}

export function deleteEntries(dates) {
  return tx('entries', 'readwrite', (s) => { dates.forEach((d) => s.delete(d)); });
}

export function clearEntries() {
  return tx('entries', 'readwrite', (s) => { s.clear(); });
}

export function getKV(key) {
  return tx('kv', 'readonly', (s) => reqP(s.get(key)));
}

export function setKV(key, value) {
  return tx('kv', 'readwrite', (s) => { s.put(value, key); });
}

export function deleteKV(key) {
  return tx('kv', 'readwrite', (s) => { s.delete(key); });
}
