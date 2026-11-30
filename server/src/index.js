// Servizio di account e sincronizzazione del Diario emicrania (Cloudflare Worker + D1).
//
// Il servizio non vede mai i dati in chiaro né la password:
// - il telefono ricava dalla password due chiavi diverse (PBKDF2 + HKDF): una per cifrare i dati,
//   che non lascia mai il dispositivo, e una "chiave di accesso" che viene inviata qui;
// - qui la chiave di accesso viene conservata solo come impronta (SHA-256 con sale);
// - i record del diario arrivano cifrati (AES-GCM) con identificativi opachi.

const MAX_BATCH = 500; // record per richiesta
const MAX_RECORD = 200000; // caratteri per record cifrato
const PAGE = 2000; // record per pagina in lettura
const MAX_FAILS = 10; // tentativi di accesso sbagliati prima del blocco
const LOCK_MS = 15 * 60 * 1000;
const TOUCH_MS = 24 * 3600 * 1000; // aggiorna "ultimo uso" della sessione al massimo una volta al giorno

const enc = new TextEncoder();

function b64url(bytes) {
  let s = '';
  bytes.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomB64(n) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}

async function sha256Hex(text) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function sameString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const h = { Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}

class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;
const KEY_RE = /^[A-Za-z0-9_-]{43}$/; // 32 byte in base64url
const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const IV_RE = /^[A-Za-z0-9_-]{16}$/; // 12 byte in base64url
const DATA_RE = /^[A-Za-z0-9_-]+$/;

function normalizeUser(u) {
  return String(u || '').trim().toLowerCase();
}

async function readJson(request) {
  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 30 * 1024 * 1024) throw new HttpError(413, 'troppo-grande', 'Richiesta troppo grande');
  try {
    return await request.json();
  } catch (e) {
    throw new HttpError(400, 'json', 'Richiesta non valida');
  }
}

async function createSession(env, userId) {
  const token = randomB64(32);
  const now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created, last_used) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), userId, now, now).run();
  return token;
}

async function requireUser(request, env) {
  const m = (request.headers.get('Authorization') || '').match(/^Bearer ([A-Za-z0-9_-]{20,100})$/);
  if (!m) throw new HttpError(401, 'sessione', 'Accesso richiesto');
  const hash = await sha256Hex(m[1]);
  const row = await env.DB.prepare('SELECT user_id, last_used FROM sessions WHERE token_hash = ?').bind(hash).first();
  if (!row) throw new HttpError(401, 'sessione', 'Sessione scaduta: accedi di nuovo');
  const now = Date.now();
  if (now - row.last_used > TOUCH_MS) {
    await env.DB.prepare('UPDATE sessions SET last_used = ? WHERE token_hash = ?').bind(now, hash).run();
  }
  return { userId: row.user_id, tokenHash: hash };
}

async function checkCredentials(env, body) {
  const username = normalizeUser(body.u);
  const key = String(body.k || '');
  if (!USERNAME_RE.test(username) || !KEY_RE.test(key)) throw new HttpError(400, 'dati', 'Nome utente o chiave non validi');
  const user = await env.DB.prepare('SELECT * FROM users WHERE username = ?').bind(username).first();
  const now = Date.now();
  if (!user) throw new HttpError(401, 'credenziali', 'Nome utente o password non corretti');
  if (user.locked_until > now) {
    throw new HttpError(429, 'bloccato', 'Troppi tentativi: riprova tra qualche minuto', { riprova: Math.ceil((user.locked_until - now) / 1000) });
  }
  const hash = await sha256Hex(`${user.salt}:${key}`);
  if (!sameString(hash, user.auth_hash)) {
    const fails = user.fails + 1;
    if (fails >= MAX_FAILS) {
      await env.DB.prepare('UPDATE users SET fails = 0, locked_until = ? WHERE id = ?').bind(now + LOCK_MS, user.id).run();
    } else {
      await env.DB.prepare('UPDATE users SET fails = ? WHERE id = ?').bind(fails, user.id).run();
    }
    throw new HttpError(401, 'credenziali', 'Nome utente o password non corretti');
  }
  if (user.fails) await env.DB.prepare('UPDATE users SET fails = 0 WHERE id = ?').bind(user.id).run();
  return user;
}

async function register(request, env) {
  const body = await readJson(request);
  const username = normalizeUser(body.u);
  const key = String(body.k || '');
  if (!USERNAME_RE.test(username)) {
    throw new HttpError(400, 'nome', 'Il nome utente deve avere 3–40 caratteri: lettere, numeri, punto, trattino o trattino basso');
  }
  if (!KEY_RE.test(key)) throw new HttpError(400, 'dati', 'Chiave non valida');
  const exists = await env.DB.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first();
  if (exists) throw new HttpError(409, 'nome-in-uso', 'Questo nome utente è già usato: scegline un altro oppure accedi');
  const id = randomB64(16);
  const salt = randomB64(16);
  await env.DB.prepare('INSERT INTO users (id, username, salt, auth_hash, created) VALUES (?, ?, ?, ?, ?)')
    .bind(id, username, salt, await sha256Hex(`${salt}:${key}`), Date.now()).run();
  const token = await createSession(env, id);
  return { token, utente: username };
}

async function login(request, env) {
  const user = await checkCredentials(env, await readJson(request));
  const token = await createSession(env, user.id);
  return { token, utente: user.username };
}

async function pull(request, env) {
  const { userId } = await requireUser(request, env);
  const url = new URL(request.url);
  const dal = Math.max(0, Number(url.searchParams.get('dal')) || 0);
  const ora = Date.now();
  const { results } = await env.DB.prepare(
    'SELECT id, iv, data, t, del, s FROM records WHERE user_id = ? AND s > ? ORDER BY s LIMIT ?',
  ).bind(userId, dal, PAGE + 1).all();
  const altri = results.length > PAGE;
  const dati = results.slice(0, PAGE).map((r) => ({ id: r.id, iv: r.iv, v: r.data, t: r.t, del: r.del ? 1 : 0, s: r.s }));
  return { ora, dati, altri };
}

async function push(request, env) {
  const { userId } = await requireUser(request, env);
  const body = await readJson(request);
  const list = Array.isArray(body.dati) ? body.dati : null;
  if (!list) throw new HttpError(400, 'dati', 'Elenco mancante');
  if (list.length > MAX_BATCH) throw new HttpError(413, 'troppi', `Al massimo ${MAX_BATCH} record per volta`);
  const now = Date.now();
  const stmts = [];
  for (const r of list) {
    const ok = r && ID_RE.test(r.id) && IV_RE.test(r.iv) && typeof r.v === 'string' && DATA_RE.test(r.v)
      && r.v.length <= MAX_RECORD && Number.isFinite(r.t) && r.t > 0;
    if (!ok) throw new HttpError(400, 'record', 'Record non valido');
    stmts.push(env.DB.prepare(
      `INSERT INTO records (user_id, id, iv, data, t, del, s) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, id) DO UPDATE SET iv = excluded.iv, data = excluded.data, t = excluded.t, del = excluded.del, s = excluded.s
       WHERE excluded.t > records.t`,
    ).bind(userId, r.id, r.iv, r.v, Math.floor(r.t), r.del ? 1 : 0, now));
  }
  let salvati = 0;
  if (stmts.length) {
    const res = await env.DB.batch(stmts);
    salvati = res.reduce((n, x) => n + ((x.meta && x.meta.changes) || 0), 0);
  }
  return { ora: now, salvati };
}

async function logout(request, env) {
  const { tokenHash } = await requireUser(request, env);
  await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  return { ok: true };
}

async function deleteAccount(request, env) {
  const { userId } = await requireUser(request, env);
  const user = await checkCredentials(env, await readJson(request));
  if (user.id !== userId) throw new HttpError(403, 'utente', 'Puoi eliminare solo il tuo account');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM records WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
  return { ok: true };
}

const ROUTES = {
  'GET /api/stato': async () => ({ ok: true }),
  'POST /api/registra': register,
  'POST /api/accedi': login,
  'GET /api/dati': pull,
  'POST /api/dati': push,
  'POST /api/esci': logout,
  'POST /api/elimina-account': deleteAccount,
};

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    const handler = ROUTES[`${request.method} ${url.pathname}`];
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors };
    if (!handler) return new Response(JSON.stringify({ errore: 'non-trovato' }), { status: 404, headers });
    try {
      const out = await handler(request, env);
      return new Response(JSON.stringify(out), { status: 200, headers });
    } catch (e) {
      if (e instanceof HttpError) {
        return new Response(JSON.stringify({ errore: e.code, messaggio: e.message, ...e.extra }), { status: e.status, headers });
      }
      console.error(e);
      return new Response(JSON.stringify({ errore: 'interno', messaggio: 'Errore del servizio, riprova più tardi' }), { status: 500, headers });
    }
  },
};
