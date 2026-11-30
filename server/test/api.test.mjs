// Test del servizio di sincronizzazione contro "wrangler dev" in locale.
// Uso: API=http://127.0.0.1:8799 node --test server/test/api.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const API = process.env.API || 'http://127.0.0.1:8799';
const ORIGIN = process.env.ORIGIN || 'http://localhost:5555';
const key = (c) => Buffer.alloc(32, c).toString('base64url');
const user = `prova_${Date.now().toString(36)}`;

async function call(method, path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: ORIGIN, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
}

const rec = (id, t, extra = {}) => ({ id, iv: Buffer.alloc(12, 1).toString('base64url'), v: Buffer.from(`dato-${t}`).toString('base64url'), t, ...extra });

test('registrazione, accesso, dati, eliminazione', async () => {
  const r1 = await call('POST', '/api/registra', { u: user, k: key(7) });
  assert.equal(r1.status, 200);
  assert.equal(r1.headers.get('access-control-allow-origin'), ORIGIN);
  const tokenA = r1.json.token;
  assert.equal((await call('POST', '/api/registra', { u: user.toUpperCase(), k: key(1) })).status, 409);
  assert.equal((await call('POST', '/api/accedi', { u: user, k: key(8) })).status, 401);
  const r2 = await call('POST', '/api/accedi', { u: ` ${user.toUpperCase()} `, k: key(7) });
  assert.equal(r2.status, 200);
  const tokenB = r2.json.token;

  const idA = 'A'.repeat(32);
  const idB = 'B'.repeat(32);
  let p = await call('POST', '/api/dati', { dati: [rec(idA, 1000), rec(idB, 1000)] }, tokenA);
  assert.equal(p.json.salvati, 2);
  // una versione più vecchia non sovrascrive quella più recente
  p = await call('POST', '/api/dati', { dati: [rec(idA, 900)] }, tokenB);
  assert.equal(p.json.salvati, 0);
  p = await call('POST', '/api/dati', { dati: [rec(idA, 2000), rec(idB, 2000, { del: 1 })] }, tokenB);
  assert.equal(p.json.salvati, 2);

  const all = await call('GET', '/api/dati?dal=0', null, tokenA);
  assert.equal(all.status, 200);
  const byId = Object.fromEntries(all.json.dati.map((d) => [d.id, d]));
  assert.equal(byId[idA].t, 2000);
  assert.equal(byId[idB].del, 1);
  const since = await call('GET', `/api/dati?dal=${all.json.ora + 10}`, null, tokenA);
  assert.equal(since.json.dati.length, 0);

  assert.equal((await call('GET', '/api/dati', null, 'x'.repeat(43))).status, 401);
  assert.equal((await call('POST', '/api/dati', { dati: [{ id: 'corto', iv: 'x', v: '!', t: 1 }] }, tokenA)).status, 400);

  assert.equal((await call('POST', '/api/esci', {}, tokenB)).status, 200);
  assert.equal((await call('GET', '/api/dati', null, tokenB)).status, 401);

  assert.equal((await call('POST', '/api/elimina-account', { u: user, k: key(9) }, tokenA)).status, 401);
  assert.equal((await call('POST', '/api/elimina-account', { u: user, k: key(7) }, tokenA)).status, 200);
  assert.equal((await call('POST', '/api/accedi', { u: user, k: key(7) })).status, 401);
});

test('blocco dopo troppi tentativi sbagliati', async () => {
  const u = `${user}_b`;
  assert.equal((await call('POST', '/api/registra', { u, k: key(3) })).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/api/accedi', { u, k: key(4) })).status, 401);
  const locked = await call('POST', '/api/accedi', { u, k: key(3) });
  assert.equal(locked.status, 429);
  assert.ok(locked.json.riprova > 0);
});

test('origini non autorizzate e percorsi sconosciuti', async () => {
  const res = await fetch(`${API}/api/stato`, { headers: { Origin: 'https://esempio.invalid' } });
  assert.equal(res.headers.get('access-control-allow-origin'), null);
  const pre = await fetch(`${API}/api/dati`, { method: 'OPTIONS', headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' } });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /Authorization/);
  assert.equal((await call('GET', '/api/inesistente')).status, 404);
});
