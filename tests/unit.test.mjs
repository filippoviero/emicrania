// Test unitari: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { fisherExact, relativeRisk, mannWhitney, normCdf, table2x2 } from '../docs/js/stats.js';
import { buildDays, analyze, periodStarts, cycleInfo } from '../docs/js/analysis.js';
import { addDays, diffDays } from '../docs/js/dates.js';
import { colName, dateSerial, Workbook } from '../docs/js/xlsx.js';
import { buildWorkbook } from '../docs/js/export.js';
import { aggregate } from '../docs/js/weather.js';
import { makeEntries } from './fixtures.mjs';
import { webcrypto as nodeCrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = nodeCrypto;
import { decodeCode, scheduledUtcHour, scheduledDate, localHour, shouldSend } from '../.github/scripts/promemoria.mjs';

const close = (a, b, eps = 1e-3) => Math.abs(a - b) < eps;

test('Fisher exact test: valori di riferimento', () => {
  // Esempio classico "tea tasting": [[3,1],[1,3]] → p bilaterale 0.4857
  assert.ok(close(fisherExact(3, 1, 1, 3), 0.4857));
  // Valori verificati con il calcolo esatto (somma delle probabilità ipergeometriche)
  assert.ok(close(fisherExact(10, 2, 3, 15), 0.0005367, 1e-6));
  assert.ok(close(fisherExact(2, 8, 9, 1), 0.0054775, 1e-6));
  assert.equal(fisherExact(0, 0, 0, 0), 1);
});

test('Rischio relativo con IC e correzione per celle zero', () => {
  const r = relativeRisk(10, 10, 5, 25);
  assert.ok(close(r.rr, 3));
  assert.ok(r.lo > 1.1 && r.lo < 1.3 && r.hi > 7 && r.hi < 8);
  const z = relativeRisk(0, 10, 5, 25);
  assert.equal(z.corrected, true);
  assert.ok(z.rr < 1);
  assert.equal(relativeRisk(0, 0, 3, 3), null);
});

test('Mann–Whitney e normale', () => {
  assert.ok(close(normCdf(0), 0.5));
  assert.ok(close(normCdf(1.96), 0.975, 1e-3));
  const mw = mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]);
  assert.ok(mw.p < 0.02);
  assert.equal(mannWhitney([1], [2, 3]), null);
});

test('Giudizio sulle associazioni', () => {
  assert.equal(table2x2(1, 1, 1, 1).verdict, 'insufficienti');
  assert.equal(table2x2(10, 5, 5, 40).verdict, 'forte');
  assert.equal(table2x2(3, 27, 3, 27).verdict, 'nessuna');
});

test('Inizio delle mestruazioni e finestra perimestruale', () => {
  const starts = periodStarts(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-29', '2026-01-30']);
  assert.deepEqual(starts, ['2026-01-01', '2026-01-29']);
  const day1 = cycleInfo('2026-01-29', starts, 28);
  assert.equal(day1.day, 1);
  assert.equal(day1.peri, 1);
  const dayMinus2 = cycleInfo('2026-01-27', starts, 28);
  assert.equal(dayMinus2.toNext, 2);
  assert.equal(dayMinus2.peri, 1);
  assert.equal(dayMinus2.rel, -2);
  const mid = cycleInfo('2026-01-14', starts, 28);
  assert.equal(mid.peri, 0);
  assert.equal(mid.ovul, 1); // 15 giorni prima del ciclo successivo
  const day4 = cycleInfo('2026-02-01', starts, 28);
  assert.equal(day4.day, 4);
  assert.equal(day4.peri, 0);
});

test('Esordio e continuazione degli attacchi', () => {
  const e = [
    { date: '2026-03-01', sick: false },
    { date: '2026-03-02', sick: true, attack: { headache: true, headacheData: { intensity: 6 } } },
    { date: '2026-03-03', sick: true, attack: { headache: true, headacheData: { intensity: 4 } } },
    { date: '2026-03-04', sick: true, attack: { headache: true, continuation: false, headacheData: {} } },
    { date: '2026-03-06', sick: true, attack: { aura: true, auraData: {} } },
  ];
  const { days } = buildDays(e);
  const by = Object.fromEntries(days.map((d) => [d.date, d]));
  assert.equal(by['2026-03-02'].onset, true);
  assert.equal(by['2026-03-03'].cont, true);
  assert.equal(by['2026-03-03'].included, false);
  assert.equal(by['2026-03-04'].onset, true); // dichiarato nuovo attacco
  assert.equal(by['2026-03-06'].onset, true); // giorno prima non registrato
  const an = analyze({ days, starts: [] }, {});
  assert.equal(an.overview.attacks, 3);
  assert.equal(an.overview.sickDays, 4);
});

test('Analisi completa sui dati sintetici trova i veri fattori', () => {
  const entries = makeEntries({ days: 240, seed: 11 });
  const ds = buildDays(entries, {});
  const an = analyze(ds, {});
  const t = Object.fromEntries(an.triggers.map((x) => [x.id, x]));
  assert.ok(t.sonno_poco.rr.rr > 1.4, `sonno_poco rr=${t.sonno_poco.rr.rr}`);
  assert.ok(t.perimestruale.rr.rr > 1.5, `perimestruale rr=${t.perimestruale.rr.rr}`);
  assert.ok(['forte', 'possibile'].includes(t.perimestruale.verdict));
  assert.ok(an.monthly.length >= 7);
  assert.equal(an.triggers.length, ds.factorDefs.length);
  // Ogni fattore ha conteggi coerenti con i giorni inclusi
  const included = ds.days.filter((d) => d.included).length;
  for (const x of an.triggers) assert.ok(x.a + x.b + x.c + x.d <= included);
  assert.ok(an.cycle.observed >= 5);
});

test('Utilità XLSX', () => {
  assert.equal(colName(0), 'A');
  assert.equal(colName(25), 'Z');
  assert.equal(colName(26), 'AA');
  assert.equal(colName(701), 'ZZ');
  assert.equal(colName(702), 'AAA');
  assert.equal(dateSerial('1900-03-01'), 61);
  assert.equal(dateSerial('2026-11-30'), 46356);
  const wb = new Workbook();
  const s = wb.addSheet('Prova: [x]');
  assert.equal(s.name, 'Prova   x ');
});

test('Il file Excel è un archivio ZIP valido', async () => {
  const bytes = await buildWorkbook(makeEntries({ days: 60 }), {});
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.ok(bytes.length > 5000);
});

test('Aggregazione meteo giornaliera', () => {
  const time = [];
  const t = [];
  const rh = [];
  const p = [];
  for (const day of ['2026-11-29', '2026-11-30']) {
    for (let h = 0; h < 24; h++) {
      time.push(`${day}T${String(h).padStart(2, '0')}:00`);
      t.push(day === '2026-11-29' ? 10 : 12 + (h % 2));
      rh.push(80);
      p.push(day === '2026-11-29' ? 1020 : 1012);
    }
  }
  const w = aggregate({ timezone: 'Europe/Rome', hourly: { time, temperature_2m: t, relative_humidity_2m: rh, pressure_msl: p, surface_pressure: p, precipitation: t.map(() => 0.1), cloud_cover: rh, wind_speed_10m: rh, wind_gusts_10m: rh }, daily: { time: ['2026-11-29', '2026-11-30'], weather_code: [3, 61], sunshine_duration: [3600, 7200] } }, '2026-11-30');
  assert.equal(w.pDelta, -8);
  assert.equal(w.tMean, 12.5);
  assert.equal(w.tDelta, 2.5);
  assert.equal(w.code, 61);
  assert.equal(w.sunshineH, 2);
  assert.equal(w.precip, 2.4);
});

test('Promemoria: scelta dell’ora con ora legale e solare', () => {
  const code = { h: 21, z: 'Europe/Rome' };
  // Inverno (CET, UTC+1): 21:00 locali = 20:00 UTC
  const winter = new Date('2026-12-10T20:07:00Z');
  assert.equal(shouldSend(code, '0 20 * * *', false, winter).send, true);
  assert.equal(shouldSend(code, '0 19 * * *', false, new Date('2026-12-10T19:20:00Z')).send, false);
  // Estate (CEST, UTC+2): 21:00 locali = 19:00 UTC, anche con ritardo
  assert.equal(shouldSend(code, '0 19 * * *', false, new Date('2026-07-10T19:55:00Z')).send, true);
  assert.equal(shouldSend(code, '0 20 * * *', false, new Date('2026-07-10T20:01:00Z')).send, false);
  // Corsa programmata alle 22 UTC ma partita dopo mezzanotte
  const d = scheduledDate(22, new Date('2026-12-11T00:20:00Z'));
  assert.equal(d.toISOString(), '2026-12-10T22:00:00.000Z');
  assert.equal(scheduledUtcHour('0 17 * * *'), 17);
  assert.equal(localHour(new Date('2026-12-10T20:00:00Z'), 'Europe/Rome'), 21);
  assert.equal(shouldSend(code, '', true).send, true);
});

test('Promemoria: decodifica del codice', () => {
  const payload = { v: 1, s: { endpoint: 'https://example.com/x', keys: { p256dh: 'a', auth: 'b' } }, k: 'pub', p: 'priv', h: 20, z: 'Europe/Rome' };
  const code = `EMI1.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
  assert.deepEqual(decodeCode(code), payload);
  assert.throws(() => decodeCode('abc'));
});

test('Date', () => {
  assert.equal(addDays('2026-03-28', 2), '2026-03-30'); // cambio ora legale
  assert.equal(diffDays('2026-10-24', '2026-10-26'), 2);
});

test('Chiavi VAPID generate come nel browser sono accettate da web-push', async (t) => {
  let webpush;
  try {
    webpush = (await import('../.github/scripts/node_modules/web-push/src/index.js')).default;
  } catch (e) {
    t.skip('web-push non installato (cd .github/scripts && npm install web-push@3.6.7)');
    return;
  }
  const { b64url } = await import('../docs/js/reminder.js');
  // Stessa procedura di reminder.js → vapidKeys()
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicKey = b64url(raw);
  const privateKey = jwk.d;
  // Iscrizione push fittizia con chiavi valide del "browser"
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const uaPub = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)));
  const auth = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/prova', keys: { p256dh: uaPub, auth } };
  const det = webpush.generateRequestDetails(sub, '{"title":"x"}', {
    TTL: 60, vapidDetails: { subject: 'https://utente.github.io/emicrania/', publicKey, privateKey },
  });
  assert.match(det.headers.Authorization, /^vapid t=.+, k=.+$/);
  // Verifica la firma del JWT con la chiave pubblica dell'app
  const m = det.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.equal(m[2], publicKey);
  const [h, p, sig] = m[1].split('.');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey,
    Buffer.from(sig, 'base64url'), new TextEncoder().encode(`${h}.${p}`));
  assert.equal(ok, true);
  assert.equal(det.headers['Content-Encoding'], 'aes128gcm');
});

test('Meteo: se i dati giornalieri vengono rifiutati riprova con i soli dati orari', async () => {
  const { fetchWeather } = await import('../docs/js/weather.js');
  const { todayStr, addDays: add } = await import('../docs/js/dates.js');
  const today = todayStr();
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const u = new URL(url);
    if (u.hostname.startsWith('air-quality')) return new Response('{}', { status: 200 });
    if (u.searchParams.has('daily')) return new Response('{"error":true,"reason":"daily non valido"}', { status: 400 });
    const time = [];
    for (const d of [add(today, -1), today]) for (let h = 0; h < 24; h++) time.push(`${d}T${String(h).padStart(2, '0')}:00`);
    const v = (x) => time.map(() => x);
    return new Response(JSON.stringify({ timezone: 'Europe/Rome', hourly: { time, temperature_2m: v(10), relative_humidity_2m: v(70), pressure_msl: v(1013), surface_pressure: v(1000), precipitation: v(0), cloud_cover: v(50), wind_speed_10m: v(5), wind_gusts_10m: v(9) } }), { status: 200 });
  };
  try {
    const w = await fetchWeather(today, { lat: 45.46, lon: 9.19, place: 'Milano', source: 'gps' });
    assert.equal(w.pMean, 1013);
    assert.equal(w.code, null);
    assert.equal(calls.filter((c) => c.includes('api.open-meteo.com/v1/forecast')).length, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test('Fattori: conversione dal primo formato', async () => {
  const { normalizeFactors } = await import('../docs/js/factors.js');
  const v1 = {
    flow: 'medio', sleepH: 6.5, sleepQ: 2, sleepIrregular: true, nap: false, coffee: 2, tea: null, energy: 0,
    caffeineLess: false, stress: 7, letdown: false, emotions: true, skippedMeal: false, waterL: 1.25,
    foods: ['cioccolato'], alcohol: ['vino_rosso'], alcoholUnits: 2, exercise: 'leggera', screensH: 9,
    environment: ['luci'], other: ['collo', 'nuovo_farmaco'], notes: 'ok',
  };
  const n = normalizeFactors(v1);
  assert.equal(n.v, 2);
  assert.deepEqual(n.values, { flow: 'medio', sleepH: 6.5, sleepQ: 2, coffee: 2, energy: 0, waterL: 1.25, alcoholUnits: 2, exercise: 'leggera', screensH: 9, stress: 7 });
  assert.deepEqual(n.flags.sort(), ['alcol_vino_rosso', 'amb_luci', 'cibo_cioccolato', 'corpo_collo', 'corpo_farmaco', 'emozioni', 'sonno_irregolare'].sort());
  assert.ok(n.asked.includes('riposino') && n.asked.includes('cibo_fritti') && !n.asked.includes('pausa_pillola'));
  assert.equal(n.notes, 'ok');
  assert.deepEqual(normalizeFactors(n), n);
});

test('Fattori: voci nascoste = non registrate, voci personali analizzate', async () => {
  const { buildDays, analyze } = await import('../docs/js/analysis.js');
  const cfg = { vis: { tea: false }, custom: [{ id: 'u_pil', label: 'Pilates', kind: 'flag', group: 'personali' }, { id: 'u_sig', label: 'Sigarette', kind: 'count', unit: 'n', group: 'corpo' }] };
  const entries = [];
  for (let i = 0; i < 40; i++) {
    const d = new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10);
    const pil = i % 3 === 0;
    entries.push({
      date: d,
      sick: pil && i % 2 === 0,
      attack: pil && i % 2 === 0 ? { headache: true, headacheData: { intensity: 5 } } : null,
      factors: { v: 2, values: { u_sig: i % 5 }, flags: pil ? ['u_pil'] : [], asked: ['u_pil', 'u_sig', 'coffee'], notes: '' },
    });
  }
  const ds = buildDays(entries, { factors: cfg });
  const an = analyze(ds, {});
  const t = Object.fromEntries(an.triggers.map((x) => [x.id, x]));
  assert.equal(t.u_pil.label, 'Pilates');
  assert.equal(t.u_pil.a + t.u_pil.b, entries.filter((e) => e.factors.flags.length).length - an.days.filter((x) => x.cont && x.fx.flags.has('u_pil')).length);
  assert.ok(t.u_sig_si, 'fattore "almeno 1" per la quantità');
  // "Cioccolato" non era tra le voci mostrate: non registrato (null), non "no"
  assert.equal(t.cibo_cioccolato.a + t.cibo_cioccolato.b + t.cibo_cioccolato.c + t.cibo_cioccolato.d, 0);
  assert.ok(an.numeric.some((n) => n.id === 'u_sig' && n.nYes + n.nNo > 0));
});
