// Account e sincronizzazione cifrata tra i dispositivi.
//
// Cifratura "end-to-end": dalla password il dispositivo ricava (PBKDF2, 600.000 iterazioni + HKDF)
//   - una chiave di accesso, l'unica cosa inviata al servizio;
//   - una chiave di cifratura (AES-GCM) e una per gli identificativi (HMAC), che non lasciano mai il dispositivo.
// Sul servizio arrivano solo record cifrati con identificativi opachi: né chi gestisce il servizio
// né Cloudflare possono leggere il diario. Se la password viene dimenticata i dati sul servizio
// non sono recuperabili (quelli sui dispositivi restano).
//
// Ogni giornata è un record; vince la versione modificata più di recente (updatedAt).
import { getKV, setKV, deleteKV } from './idb.js';
import {
  state, setChangeHook, applyRemoteChanges, applyRemoteSettings, setSyncInfo, SHARED_SETTINGS, wipeAll,
} from './store.js';
import { syncApi } from './config.js';

const te = new TextEncoder();
const td = new TextDecoder();
const PBKDF2_ROUNDS = 600000;
const BATCH = 200;

export const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;

function b64url(bytes) {
  let s = '';
  new Uint8Array(bytes).forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(str) {
  const padded = str + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function normalizeUsername(u) {
  return String(u || '').trim().toLowerCase();
}

let meta = null; // { user, token, enc, mac, lastSync, lastOk, pending, deleted, settingsDirty, counter, expired }
let keys = null; // { aes, hmac }
let timer = null;
let running = null;
let again = false;

// ---------------------------------------------------------------------------
// Chiavi e cifratura
// ---------------------------------------------------------------------------

export async function deriveKeys(username, password) {
  const salt = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(`diario-emicrania|v1|${username}`))).slice(0, 16);
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveBits']);
  const master = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ROUNDS }, base, 256);
  const hk = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits']);
  const derive = async (info) => b64url(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: te.encode(info) }, hk, 256,
  ));
  return { auth: await derive('accesso'), enc: await derive('cifratura'), mac: await derive('identificativi') };
}

async function importKeys(m) {
  return {
    aes: await crypto.subtle.importKey('raw', fromB64url(m.enc), 'AES-GCM', false, ['encrypt', 'decrypt']),
    hmac: await crypto.subtle.importKey('raw', fromB64url(m.mac), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  };
}

async function recordId(name) {
  return b64url(await crypto.subtle.sign('HMAC', keys.hmac, te.encode(name))).slice(0, 32);
}

async function seal(id, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(id) }, keys.aes, te.encode(JSON.stringify(payload)));
  return { iv: b64url(iv), v: b64url(ct) };
}

async function open(r) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(r.iv), additionalData: te.encode(r.id) }, keys.aes, fromB64url(r.v));
  return JSON.parse(td.decode(pt));
}

// ---------------------------------------------------------------------------
// Comunicazione con il servizio
// ---------------------------------------------------------------------------

async function api(method, path, body, token) {
  let res;
  try {
    res = await fetch(`${syncApi()}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    const err = new Error(navigator.onLine === false
      ? 'Sei offline: i dati verranno sincronizzati appena torni online'
      : 'Servizio non raggiungibile, riprova più tardi');
    err.offline = true;
    throw err;
  }
  let json = null;
  try { json = await res.json(); } catch (e) { /* risposta vuota */ }
  if (!res.ok) {
    const err = new Error((json && json.messaggio) || `Errore del servizio (${res.status})`);
    err.status = res.status;
    err.code = json && json.errore;
    throw err;
  }
  return json;
}

// ---------------------------------------------------------------------------
// Stato
// ---------------------------------------------------------------------------

async function saveMeta() {
  if (meta) await setKV('sync', meta);
}

function publish(extra = {}) {
  setSyncInfo({
    user: meta ? meta.user : null,
    expired: !!(meta && meta.expired),
    lastOk: meta ? meta.lastOk || null : null,
    pendingCount: meta ? Object.keys(meta.pending).length + Object.keys(meta.deleted).length + (meta.settingsDirty ? 1 : 0) : 0,
    ...extra,
  });
}

function onLocalChange(change) {
  if (!meta || !meta.token) return;
  meta.counter = (meta.counter || 0) + 1;
  (change.dates || []).forEach((d) => { meta.pending[d] = meta.counter; delete meta.deleted[d]; });
  (change.deleted || []).forEach((d) => { meta.deleted[d] = Date.now(); delete meta.pending[d]; });
  if (change.settings) meta.settingsDirty = meta.counter;
  saveMeta();
  publish();
  schedule(1500);
}

function schedule(ms) {
  if (!meta || !meta.token || meta.expired) return;
  clearTimeout(timer);
  timer = setTimeout(() => { syncNow().catch(() => {}); }, ms);
}

export async function initSync() {
  meta = (await getKV('sync')) || null;
  if (meta && meta.token) keys = await importKeys(meta);
  setChangeHook(onLocalChange);
  publish({ status: meta && meta.token ? 'ok' : 'off' });
  window.addEventListener('online', () => schedule(300));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(300); });
  schedule(800);
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

function checkInput(username, password) {
  if (!USERNAME_RE.test(username)) {
    throw new Error('Il nome utente deve avere da 3 a 40 caratteri: lettere minuscole, numeri, punto, trattino o trattino basso.');
  }
  if (!password || password.length < 8) throw new Error('La password deve avere almeno 8 caratteri.');
}

async function startSession(user, token, k) {
  meta = { user, token, enc: k.enc, mac: k.mac, lastSync: 0, lastOk: null, pending: {}, deleted: {}, settingsDirty: 0, counter: 1, expired: false };
  // Le giornate già presenti su questo dispositivo vengono inviate (vince comunque la versione più recente).
  for (const d of state.entries.keys()) meta.pending[d] = 1;
  if (state.settings.sharedAt) meta.settingsDirty = 1;
  keys = await importKeys(meta);
  await saveMeta();
  publish({ status: 'syncing', error: null });
  await syncNow();
}

export async function register(username, password) {
  const u = normalizeUsername(username);
  checkInput(u, password);
  const k = await deriveKeys(u, password);
  const r = await api('POST', '/api/registra', { u, k: k.auth });
  await startSession(r.utente, r.token, k);
}

export async function login(username, password) {
  const u = normalizeUsername(username);
  if (!u || !password) throw new Error('Inserisci nome utente e password.');
  const k = await deriveKeys(u, password);
  if (meta && meta.user === u && meta.expired && meta.enc === k.enc) {
    // Sessione scaduta: stesse chiavi, si conserva l'elenco delle modifiche da inviare.
    const r = await api('POST', '/api/accedi', { u, k: k.auth });
    meta.token = r.token;
    meta.expired = false;
    await saveMeta();
    publish({ status: 'syncing', error: null });
    await syncNow();
    return;
  }
  const r = await api('POST', '/api/accedi', { u, k: k.auth });
  await startSession(r.utente, r.token, k);
}

export async function logout({ wipeLocal = false } = {}) {
  if (meta && meta.token) {
    try { await api('POST', '/api/esci', {}, meta.token); } catch (e) { /* la sessione scadrà comunque */ }
  }
  meta = null;
  keys = null;
  clearTimeout(timer);
  await deleteKV('sync');
  publish({ status: 'off', error: null });
  if (wipeLocal) await wipeAll(); // senza account collegato non viene propagato
}

export async function deleteAccount(password) {
  if (!meta) throw new Error('Nessun account collegato.');
  const k = await deriveKeys(meta.user, password);
  await api('POST', '/api/elimina-account', { u: meta.user, k: k.auth }, meta.token);
  meta = null;
  keys = null;
  await deleteKV('sync');
  publish({ status: 'off', error: null });
}

// ---------------------------------------------------------------------------
// Sincronizzazione
// ---------------------------------------------------------------------------

export function syncNow() {
  if (!meta || !meta.token || meta.expired) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      await doSync();
    } finally {
      running = null;
      if (again) {
        again = false;
        schedule(100);
      }
    }
  })();
  return running;
}

async function doSync() {
  publish({ status: 'syncing' });
  try {
    let dal = meta.lastSync ? Math.max(0, meta.lastSync - 120000) : 0;
    let ora = null;
    for (let page = 0; page < 100; page++) {
      const r = await api('GET', `/api/dati?dal=${dal}`, null, meta.token);
      if (ora == null) ora = r.ora;
      await applyRemote(r.dati);
      if (!r.altri || !r.dati.length) break;
      dal = r.dati[r.dati.length - 1].s - 1;
    }
    await pushPending();
    meta.lastSync = ora;
    meta.lastOk = Date.now();
    await saveMeta();
    publish({ status: 'ok', error: null });
  } catch (e) {
    if (e.status === 401 && meta) {
      meta.expired = true;
      await saveMeta();
      publish({ status: 'error', error: 'Sessione scaduta: accedi di nuovo per riprendere la sincronizzazione.' });
    } else {
      publish({ status: e.offline ? 'offline' : 'error', error: e.message });
    }
  }
}

async function applyRemote(list) {
  const puts = [];
  const dels = [];
  let settings = null;
  let settingsT = 0;
  for (const r of list) {
    let p;
    try { p = await open(r); } catch (e) { continue; } // record non leggibile con queste chiavi
    if (p.k === 'e') {
      const date = r.del ? p.date : p.d && p.d.date;
      if (!date) continue;
      const local = state.entries.get(date);
      const localT = local ? Date.parse(local.updatedAt) || 0 : 0;
      if (r.del) {
        if (local && localT <= r.t) {
          dels.push(date);
          delete meta.pending[date];
        }
      } else {
        if (meta.deleted[date] && meta.deleted[date] >= r.t) continue;
        if (!local || localT < r.t) {
          puts.push(p.d);
          delete meta.pending[date];
          delete meta.deleted[date];
        }
      }
    } else if (p.k === 's' && r.t > (state.settings.sharedAt || 0) && r.t > settingsT) {
      settings = p.d;
      settingsT = r.t;
    }
  }
  if (puts.length || dels.length) await applyRemoteChanges(puts, dels);
  if (settings) {
    // I fattori personali non si perdono mai: si uniscono quelli dei due dispositivi.
    const remote = settings.factors || {};
    const remoteCustom = remote.custom || [];
    const have = new Set(remoteCustom.map((c) => c.id));
    const localOnly = ((state.settings.factors && state.settings.factors.custom) || []).filter((c) => !have.has(c.id));
    const factors = { ...remote, custom: [...remoteCustom, ...localOnly], vis: { ...(remote.vis || {}) } };
    localOnly.forEach((c) => { if (factors.vis[c.id] == null) factors.vis[c.id] = true; });
    await applyRemoteSettings({ ...settings, factors }, settingsT);
    if (localOnly.length) meta.settingsDirty = ++meta.counter;
    else if (meta.settingsDirty) meta.settingsDirty = 0;
  }
}

async function pushPending() {
  const snap = { pending: { ...meta.pending }, deleted: { ...meta.deleted }, settingsDirty: meta.settingsDirty };
  const records = [];
  for (const date of Object.keys(snap.pending)) {
    const e = state.entries.get(date);
    if (!e) continue;
    const id = await recordId(`e:${date}`);
    records.push({ id, ...(await seal(id, { k: 'e', d: e })), t: Date.parse(e.updatedAt) || Date.now(), del: 0 });
  }
  for (const [date, ms] of Object.entries(snap.deleted)) {
    const id = await recordId(`e:${date}`);
    records.push({ id, ...(await seal(id, { k: 'e', date })), t: ms, del: 1 });
  }
  if (snap.settingsDirty) {
    const id = await recordId('s');
    const shared = Object.fromEntries(SHARED_SETTINGS.map((k) => [k, state.settings[k]]));
    records.push({ id, ...(await seal(id, { k: 's', d: shared })), t: state.settings.sharedAt || Date.now(), del: 0 });
  }
  for (let i = 0; i < records.length; i += BATCH) {
    await api('POST', '/api/dati', { dati: records.slice(i, i + BATCH) }, meta.token);
  }
  // Toglie dall'elenco solo ciò che non è cambiato nel frattempo.
  Object.entries(snap.pending).forEach(([d, n]) => { if (meta.pending[d] === n) delete meta.pending[d]; });
  Object.entries(snap.deleted).forEach(([d, ms]) => { if (meta.deleted[d] === ms) delete meta.deleted[d]; });
  if (snap.settingsDirty && meta.settingsDirty === snap.settingsDirty) meta.settingsDirty = 0;
}
