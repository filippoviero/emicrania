// Stato dell'app in memoria + persistenza su IndexedDB.
import { useLayoutEffect, useState } from './vendor/preact-htm.js';
import * as idb from './idb.js';
import { todayStr } from './dates.js';

export const DEFAULT_SETTINGS = {
  name: '',
  theme: 'auto', // auto | light | dark
  reminderHour: 21,
  pill: false, // (prima versione) sostituito dalla voce "Pausa della pillola" nei fattori
  factors: { vis: {}, order: {}, groupOrder: [], custom: [] }, // personalizzazione dei fattori del giorno
  cycleLength: 28,
  location: { mode: 'auto', manual: null, last: null },
  lastBackupAt: null,
  firstUseAt: null,
};

export const state = {
  ready: false,
  entries: new Map(), // date -> entry
  settings: { ...DEFAULT_SETTINGS },
  push: null, // info sul promemoria push (vedi reminder.js)
  weatherStatus: {}, // date -> 'loading' | 'ok' | messaggio di errore
  updateReady: false, // nuova versione dell'app pronta
  sync: { user: null, status: 'off', error: null, lastOk: null }, // account e sincronizzazione (vedi sync.js)
  error: null,
  version: 0,
};

export function setWeatherStatus(date, status) {
  state.weatherStatus = { ...state.weatherStatus, [date]: status };
  emit();
}

export function setSyncInfo(info) {
  state.sync = { ...state.sync, ...info };
  emit();
}

// ---------- Notifica delle modifiche locali (usata dalla sincronizzazione) ----------
// Impostazioni condivise tra i dispositivi dello stesso account.
export const SHARED_SETTINGS = ['name', 'cycleLength', 'factors'];
let changeHook = null;

export function setChangeHook(fn) {
  changeHook = fn;
}

function notify(change) {
  if (!changeHook) return;
  try { changeHook(change); } catch (e) { console.error(e); }
}

export function setUpdateReady(v) {
  state.updateReady = v;
  emit();
}

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  state.version++;
  listeners.forEach((fn) => {
    try { fn(state); } catch (e) { console.error(e); }
  });
}

/** Hook: ricarica il componente quando lo stato cambia. */
export function useStore() {
  const [, setV] = useState(0);
  const seen = state.version;
  useLayoutEffect(() => {
    const unsubscribe = subscribe(() => setV((v) => v + 1));
    // Se lo stato è cambiato tra il disegno e l'iscrizione (es. caricamento iniziale), aggiorna subito.
    if (state.version !== seen) setV((v) => v + 1);
    return unsubscribe;
  }, []);
  return state;
}

export async function loadAll() {
  try {
    const [entries, settings, push] = await Promise.all([
      idb.getAllEntries(),
      idb.getKV('settings'),
      idb.getKV('push'),
    ]);
    state.entries = new Map(entries.map((e) => [e.date, e]));
    state.settings = mergeSettings(settings);
    state.push = push || null;
    if (!state.settings.firstUseAt) {
      state.settings.firstUseAt = new Date().toISOString();
      await idb.setKV('settings', state.settings);
    }
  } catch (err) {
    console.error(err);
    state.error = 'Non riesco ad aprire l’archivio dei dati su questo dispositivo. ' +
      'Se sei in navigazione privata, apri l’app in una finestra normale.';
  }
  state.ready = true;
  emit();
  // Chiede al browser di non cancellare i dati in caso di poco spazio.
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignora */ }
}

function mergeSettings(saved) {
  const s = { ...DEFAULT_SETTINGS, ...(saved || {}) };
  s.location = { ...DEFAULT_SETTINGS.location, ...((saved && saved.location) || {}) };
  s.factors = { vis: {}, order: {}, groupOrder: [], custom: [], ...((saved && saved.factors) || {}) };
  // Prima versione: "Uso la pillola" era un'impostazione a parte, ora è una voce dei fattori.
  if (s.pill && s.factors.vis.pausa_pillola == null) s.factors = { ...s.factors, vis: { ...s.factors.vis, pausa_pillola: true } };
  return s;
}

export function getEntry(date) {
  return state.entries.get(date) || null;
}

export function entriesSorted() {
  return [...state.entries.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Salva (o aggiorna) la giornata. `patch` viene unito ai dati esistenti. */
export async function saveEntry(date, patch) {
  const prev = state.entries.get(date);
  const now = new Date().toISOString();
  const entry = {
    date,
    sick: null,
    attack: null,
    factors: null,
    weather: null,
    createdAt: now,
    ...(prev || {}),
    ...patch,
    updatedAt: now,
  };
  await idb.putEntry(entry);
  state.entries.set(date, entry);
  emit();
  notify({ dates: [date] });
  return entry;
}

export async function deleteEntry(date) {
  await idb.deleteEntry(date);
  state.entries.delete(date);
  emit();
  notify({ deleted: [date] });
}

export async function updateSettings(patch) {
  const shared = Object.keys(patch).some((k) => SHARED_SETTINGS.includes(k));
  state.settings = mergeSettings({ ...state.settings, ...patch, ...(shared ? { sharedAt: Date.now() } : {}) });
  await idb.setKV('settings', state.settings);
  emit();
  if (shared) notify({ settings: true });
}

/** Applica modifiche arrivate dalla sincronizzazione (senza rimandarle indietro). */
export async function applyRemoteChanges(puts, dels) {
  if (puts.length) await idb.putEntries(puts);
  if (dels.length) await idb.deleteEntries(dels);
  puts.forEach((e) => state.entries.set(e.date, e));
  dels.forEach((d) => state.entries.delete(d));
  emit();
}

export async function applyRemoteSettings(shared, sharedAt) {
  const picked = Object.fromEntries(SHARED_SETTINGS.filter((k) => k in shared).map((k) => [k, shared[k]]));
  state.settings = mergeSettings({ ...state.settings, ...picked, sharedAt });
  await idb.setKV('settings', state.settings);
  emit();
}

export async function setPushInfo(info) {
  state.push = info;
  if (info) await idb.setKV('push', info);
  else await idb.deleteKV('push');
  emit();
}

export async function replaceAll(entries, settings) {
  const before = [...state.entries.keys()];
  await idb.clearEntries();
  await idb.putEntries(entries);
  state.entries = new Map(entries.map((e) => [e.date, e]));
  if (settings) {
    state.settings = mergeSettings({ ...settings, sharedAt: Date.now() });
    await idb.setKV('settings', state.settings);
  }
  emit();
  notify({ dates: entries.map((e) => e.date), deleted: before.filter((d) => !state.entries.has(d)), settings: !!settings });
}

export async function mergeEntries(entries) {
  // In caso di conflitto vince la versione aggiornata più di recente.
  const toWrite = [];
  for (const e of entries) {
    const cur = state.entries.get(e.date);
    if (!cur || (e.updatedAt || '') > (cur.updatedAt || '')) toWrite.push(e);
  }
  await idb.putEntries(toWrite);
  toWrite.forEach((e) => state.entries.set(e.date, e));
  emit();
  if (toWrite.length) notify({ dates: toWrite.map((e) => e.date) });
  return toWrite.length;
}

export async function wipeAll() {
  const before = [...state.entries.keys()];
  await idb.clearEntries();
  state.entries = new Map();
  emit();
  notify({ deleted: before });
}

export function isLogged(date) {
  const e = state.entries.get(date);
  return !!e && (e.sick === true || e.sick === false);
}

export function todayEntry() {
  return getEntry(todayStr());
}

// ---------- Bozze (salvataggio automatico dei moduli) ----------
const draftKey = (kind, date) => `emicrania:bozza:${kind}:${date}`;

export function loadDraft(kind, date) {
  try {
    const raw = localStorage.getItem(draftKey(kind, date));
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function saveDraft(kind, date, data) {
  try { localStorage.setItem(draftKey(kind, date), JSON.stringify(data)); } catch (e) { /* ignora */ }
}

export function clearDraft(kind, date) {
  try { localStorage.removeItem(draftKey(kind, date)); } catch (e) { /* ignora */ }
}

// ---------- Messaggi brevi (toast) ----------
let toastTimer = null;
export const toast = { text: null };

export function showToast(text, ms = 2600) {
  toast.text = text;
  emit();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.text = null; emit(); }, ms);
}
