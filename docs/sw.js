/* Service worker: funzionamento offline, notifiche del promemoria serale. */
/* La lista ASSETS e VERSION vengono aggiornate da tools/update-sw.mjs: non modificarle a mano. */

// <assets>
const VERSION = '1e6519a08524';
const ASSETS = [
  './',
  './css/app.css',
  './fonts/atkinson-hyperlegible-next-latin-ext-wght-normal.woff2',
  './fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2',
  './icons/apple-touch-icon.png',
  './icons/badge-96.png',
  './icons/favicon-32.png',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './index.html',
  './js/actions.js',
  './js/analysis.js',
  './js/app.js',
  './js/catalog.js',
  './js/config.js',
  './js/dates.js',
  './js/export.js',
  './js/factors.js',
  './js/idb.js',
  './js/main.js',
  './js/reminder.js',
  './js/stats.js',
  './js/store.js',
  './js/sync.js',
  './js/ui/account.js',
  './js/ui/analysis-view.js',
  './js/ui/charts.js',
  './js/ui/common.js',
  './js/ui/customize.js',
  './js/ui/diary.js',
  './js/ui/factors.js',
  './js/ui/headmap.js',
  './js/ui/home.js',
  './js/ui/icons.js',
  './js/ui/settings.js',
  './js/ui/summary.js',
  './js/ui/wizard.js',
  './js/vendor/preact-htm.js',
  './js/version.js',
  './js/weather.js',
  './js/xlsx.js',
  './manifest.webmanifest',
];
// </assets>

const CACHE = `emicrania-${VERSION}`;

self.addEventListener('install', (event) => {
  // cache: 'reload' evita che una nuova versione salvi per errore file vecchi rimasti nella cache del browser.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('emicrania-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // API esterne (meteo): sempre dalla rete
  if (req.mode === 'navigate') {
    // App shell: sempre la versione in cache (coerente con i file JS in cache).
    // Gli aggiornamenti arrivano installando un nuovo service worker.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./index.html') || await cache.match('./');
      return cached || fetch(req);
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    return fetch(req);
  })());
});

// ---------- IndexedDB (stesso schema di js/idb.js) ----------
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('emicrania', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('entries')) db.createObjectStore('entries', { keyPath: 'date' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(store, 'readonly').objectStore(store).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function idbSet(store, key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, 'readwrite');
    t.objectStore(store).put(value, key);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
  });
}

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- Notifiche ----------
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
    let title = data.title || 'Diario emicrania';
    let body = data.body || 'Com’è andata oggi? Registra la tua giornata.';
    let silent = false;
    if (!data.test) {
      try {
        const entry = await idbGet('entries', todayStr());
        const answered = entry && (entry.sick === true || entry.sick === false);
        if (answered && entry.factors) {
          body = 'Giornata già registrata. Buona serata!';
          silent = true;
        } else if (answered) {
          body = 'Mancano i fattori del giorno: sonno, caffè, ciclo, stress…';
        }
      } catch (e) { /* in caso di errore mostra il messaggio standard */ }
    }
    await self.registration.showNotification(title, {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: 'promemoria',
      renotify: !silent,
      silent,
      data: { url: data.url || './#/oggi' },
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './#/oggi', self.location.href).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(new URL('./', self.location.href).href)) {
        await c.focus();
        try { await c.navigate(target); } catch (e) { /* alcune piattaforme non lo consentono */ }
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await idbGet('kv', 'vapid');
      if (keys && keys.publicKey) {
        const pad = '='.repeat((4 - (keys.publicKey.length % 4)) % 4);
        const bin = atob((keys.publicKey + pad).replace(/-/g, '+').replace(/_/g, '/'));
        const key = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      }
    } catch (e) { /* l'app chiederà di rigenerare il codice */ }
    await idbSet('kv', 'pushChanged', true);
  })());
});
