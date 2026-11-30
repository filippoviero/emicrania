// Promemoria serale.
// 1) Notifiche push: l'app genera sul telefono una coppia di chiavi VAPID e una "iscrizione" push.
//    Il "codice promemoria" (iscrizione + chiavi + orario) va salvato come segreto PROMEMORIA
//    nel repository GitHub: un workflow programmato invia la notifica ogni sera.
// 2) Alternativa senza configurazione: un evento ricorrente nel calendario del telefono.
import { getKV, setKV } from './idb.js';
import { state, setPushInfo } from './store.js';

const enc = new TextEncoder();

export function b64url(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(str) {
  const padded = str + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function isIOS() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}

export function pushSupport() {
  const hasApi = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  return {
    supported: hasApi,
    secure: window.isSecureContext,
    ios: isIOS(),
    standalone: isStandalone(),
    permission: 'Notification' in window ? Notification.permission : 'unsupported',
  };
}

export function appUrl() {
  const u = new URL('./', window.location.href);
  return u.href;
}

async function vapidKeys() {
  let keys = await getKV('vapid');
  if (keys && keys.publicKey && keys.privateKey) return keys;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  keys = { publicKey: b64url(raw), privateKey: jwk.d, createdAt: new Date().toISOString() };
  await setKV('vapid', keys);
  return keys;
}

function sameKey(buf, b64) {
  if (!buf) return false;
  const a = new Uint8Array(buf);
  const b = fromB64url(b64);
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function vapidSubject() {
  const url = appUrl();
  return url.startsWith('https://') ? url : 'mailto:promemoria@diario-emicrania.app';
}

export function makeCode(subscription, keys, hour, tz) {
  const payload = {
    v: 1,
    s: subscription,
    k: keys.publicKey,
    p: keys.privateKey,
    h: hour,
    z: tz,
    u: vapidSubject(),
    a: appUrl(),
  };
  return `EMI1.${b64url(enc.encode(JSON.stringify(payload)))}`;
}

/** Attiva le notifiche push e restituisce il codice da salvare su GitHub. */
export async function enablePush(hour) {
  const sup = pushSupport();
  if (!sup.supported) {
    throw new Error(sup.ios && !sup.standalone
      ? 'Su iPhone le notifiche funzionano solo dall’app aggiunta alla schermata Home.'
      : 'Questo browser non supporta le notifiche push.');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permesso per le notifiche non concesso. Puoi abilitarlo dalle impostazioni del telefono.');
  const reg = await navigator.serviceWorker.ready;
  const keys = await vapidKeys();
  let sub = await reg.pushManager.getSubscription();
  if (sub && sub.options && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, keys.publicKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(keys.publicKey) });
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Rome';
  const code = makeCode(sub.toJSON(), keys, hour, tz);
  const info = { endpoint: sub.endpoint, code, hour, tz, createdAt: new Date().toISOString(), changed: false };
  await setPushInfo(info);
  await setKV('pushChanged', false);
  return info;
}

export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch (e) { /* ignora */ }
  await setPushInfo(null);
}

/** Controlla se l'iscrizione push è cambiata (va aggiornato il codice su GitHub). */
export async function checkPushChanged() {
  if (!state.push) return false;
  try {
    const flagged = await getKV('pushChanged');
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const changed = !!flagged || !sub || sub.endpoint !== state.push.endpoint;
    if (changed !== !!state.push.changed) await setPushInfo({ ...state.push, changed });
    return changed;
  } catch (e) {
    return false;
  }
}

export async function testNotification() {
  if (!('Notification' in window)) throw new Error('Notifiche non supportate');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Permesso per le notifiche non concesso');
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Diario emicrania', {
    body: 'Notifica di prova: le notifiche funzionano su questo telefono.',
    icon: './icons/icon-192.png',
    badge: './icons/badge-96.png',
    tag: 'prova',
    data: { url: './#/oggi' },
  });
}

// ---------- Calendario ----------
function icsEscape(s) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function fold(line) {
  const out = [];
  let rest = line;
  while (enc.encode(rest).length > 74) {
    let cut = 74;
    while (enc.encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join('\r\n');
}

const pad = (n) => String(n).padStart(2, '0');

export function buildIcs(hour, url) {
  const now = new Date();
  const d = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Diario emicrania//IT',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:promemoria-${d}-${Math.random().toString(36).slice(2, 10)}@diario-emicrania`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${d}T${pad(hour)}0000`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:Diario emicrania',
    `DESCRIPTION:${icsEscape(`Com’è andata oggi? Registra la giornata: ${url}`)}`,
    `URL:${url}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Diario emicrania',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export function googleCalendarUrl(hour, url) {
  const now = new Date();
  const d = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Diario emicrania',
    details: `Com’è andata oggi? Registra la giornata: ${url}`,
    dates: `${d}T${pad(hour)}0000/${d}T${pad(hour)}1000`,
    recur: 'RRULE:FREQ=DAILY',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
