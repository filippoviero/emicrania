// Test end-to-end nel browser (Chromium/Playwright) con API meteo simulate.
// Uso: node tests/e2e.mjs [cartella-screenshot]
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { makeEntries } from './fixtures.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = fileURLToPath(new URL('../docs/', import.meta.url));
const shots = process.argv[2] || fileURLToPath(new URL('../tests/screenshots/', import.meta.url));
const scale = Number(process.env.SCALE || 1);
await mkdir(shots, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) throw new Error('fuori');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;

function hourlyFor(start, end) {
  const time = [];
  const series = { temperature_2m: [], relative_humidity_2m: [], pressure_msl: [], surface_pressure: [], precipitation: [], cloud_cover: [], wind_speed_10m: [], wind_gusts_10m: [] };
  const days = [];
  for (let d = new Date(`${start}T00:00:00Z`); d <= new Date(`${end}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  days.forEach((day, di) => {
    for (let h = 0; h < 24; h++) {
      time.push(`${day}T${String(h).padStart(2, '0')}:00`);
      series.temperature_2m.push(9 + di * 2 + Math.sin(h / 4));
      series.relative_humidity_2m.push(70 + di * 8);
      series.pressure_msl.push(1018 - di * 6.5);
      series.surface_pressure.push(1005 - di * 6.5);
      series.precipitation.push(di ? 0.2 : 0);
      series.cloud_cover.push(60);
      series.wind_speed_10m.push(12);
      series.wind_gusts_10m.push(25);
    }
  });
  return { timezone: 'Europe/Rome', hourly: { time, ...series }, daily: { time: days, weather_code: days.map(() => 61), sunshine_duration: days.map(() => 7200) } };
}

const errors = [];
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: scale,
  isMobile: true,
  hasTouch: true,
  locale: 'it-IT',
  timezoneId: 'Europe/Rome',
  geolocation: { latitude: 45.4642, longitude: 9.19 },
  permissions: ['geolocation'],
  serviceWorkers: 'block',
  acceptDownloads: true,
  colorScheme: process.env.SCHEME || 'light',
});
await context.route(/open-meteo\.com\/v1\/(forecast|archive)/, (route) => {
  const u = new URL(route.request().url());
  route.fulfill({ json: hourlyFor(u.searchParams.get('start_date'), u.searchParams.get('end_date')) });
});
await context.route(/air-quality-api\.open-meteo\.com/, (route) => {
  const u = new URL(route.request().url());
  const day = u.searchParams.get('start_date');
  const time = Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00`);
  route.fulfill({ json: { hourly: { time, pm2_5: time.map(() => 18), european_aqi: time.map(() => 40), grass_pollen: time.map(() => 3), alder_pollen: time.map(() => 0), birch_pollen: time.map(() => 0), mugwort_pollen: time.map(() => 0), olive_pollen: time.map(() => 0), ragweed_pollen: time.map(() => 0) } } });
});
await context.route(/geocoding-api\.open-meteo\.com/, (route) => route.fulfill({ json: { results: [{ name: 'Bologna', latitude: 44.49, longitude: 11.34, admin1: 'Emilia-Romagna', country: 'Italia' }] } }));

const page = await context.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('dialog', (d) => d.accept());

const shot = async (name, full = false) => {
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(shots, `${name}.png`), fullPage: full });
};
const click = (text, opts = {}) => page.getByRole(opts.role || 'button', { name: text, exact: !!opts.exact }).first().click();

process.on('unhandledRejection', async (e) => {
  console.error('FALLITO:', e.message.split('\n')[0]);
  console.error('Errori nel browser:', errors.join('\n') || 'nessuno');
  try { await page.screenshot({ path: join(shots, 'errore.png'), fullPage: true }); } catch (err) { /* */ }
  process.exit(1);
});

// 1. Home
await page.goto(base);
await page.getByText('Oggi sei stata male?').waitFor({ timeout: 60000 });
await shot('01-home');

// 2. Attacco
await click(/^Sì/);
await page.getByText('Che cosa hai avuto?').waitFor();
await click(/^Aura/);
await click(/^Cefalea/);
await page.getByText('Selezionate: aura e cefalea').waitFor();
await shot('02-tipo');
await click('Avanti');
await page.getByText('Che cosa hai visto?').waitFor();
await click('Linee a zig-zag (spettro di fortificazione)');
await click('Luci tremolanti o scintillanti');
await click('A destra', { role: 'radio' });
await shot('03-aura-visivi', true);
await click('Avanti');
await click('Formicolio, spilli (parestesie)');
await click('Mano', { exact: true });
await click('Viso', { exact: true });
await shot('04-aura-altri', true);
await click('Avanti');
await click('20 min');
await shot('05-aura-tempi', true);
await click('Avanti');
await page.getByText('Dove fa male?').waitFor();
await page.getByRole('radio', { name: 'Sinistra' }).click();
// Tocco su un punto visibile della zona (il riquadro della zona esce dal profilo della testa).
const tapZone = async (label, x, y) => {
  const box = await page.locator('svg.headmap').boundingBox();
  await page.mouse.click(box.x + (x / 240) * box.width, box.y + (y / 240) * box.height);
  assert.equal(await page.locator(`svg.headmap path.zone[aria-label="${label}"]`).getAttribute('aria-checked'), 'true');
};
// Lato sinistro: il profilo è specchiato, quindi la fronte è a sinistra (x = 240 - x)
await tapZone('Frontale (fronte)', 240 - 168, 60);
await tapZone('Attorno o dietro l’occhio', 240 - 178, 106);
await shot('06-dove', true);
assert.equal(await page.getByRole('button', { name: 'Frontale (fronte)' }).first().getAttribute('aria-pressed'), 'true');
await click('Avanti');
await page.getByRole('radio', { name: '7', exact: true }).click();
await page.getByText('7 su 10: forte').waitFor();
await click('Pulsante, martellante');
await click('Nausea');
await click('Fastidio per la luce');
await shot('07-dolore', true);
await click('Avanti');
await page.getByRole('button', { name: 'Aumenta Durata della cefalea' }).click();
await click('Ho dovuto interrompere', { role: 'radio' });
await click('Avanti');
await click('Sbadigli frequenti');
await click('Irritabilità');
await click('2–12 ore', { role: 'radio' });
await shot('08-prodromi', true);
await click('Avanti');
await click(/^Ibuprofene/);
await page.getByRole('radio', { name: 'Parziale' }).click();
await shot('09-farmaci', true);
await click('Avanti');
await click('Stanchezza');
await click('Avanti');
await page.getByText('Riepilogo').first().waitFor();
await shot('10-riepilogo', true);
await click('Salva attacco');
await page.getByRole('heading', { name: 'Aura e cefalea' }).waitFor();
await page.getByText(/pressione 1012 hPa \(−6,5\)/).waitFor({ timeout: 8000 });
await shot('11-home-dopo-attacco', true);

// 3. Fattori del giorno (gruppi a fisarmonica) e personalizzazione
await page.getByRole('link', { name: /Fattori del giorno/ }).click();
await page.getByText('Ore dormite la notte scorsa').waitFor();
await page.getByRole('button', { name: 'Diminuisci Ore dormite la notte scorsa' }).click();
await page.getByRole('button', { name: 'Diminuisci Ore dormite la notte scorsa' }).click();
await page.getByRole('radio', { name: 'Scarsa' }).click();
await page.getByText('6,5 h di sonno, qualità scarsa').waitFor();
await click('Avanti: Ciclo');
await click('Avanti: Cibo e bevande');
await page.getByRole('button', { name: 'Aumenta Caffè' }).click();
await page.getByRole('button', { name: 'Aumenta Caffè' }).click();
await click('Vino rosso');
await click('Avanti: Attività');
await click('Avanti: Stress ed emozioni');
await page.getByRole('radio', { name: '8', exact: true }).click();
// Personalizza: nuovo fattore "Pilates" e "Tè" nascosto
await page.getByRole('link', { name: 'Personalizza' }).click();
await page.getByText('Personalizza i fattori').waitFor();
await click('Nuovo fattore');
await page.getByPlaceholder(/Pilates/).fill('Pilates');
await click('Aggiungi fattore');
await page.getByText('Sì / no, personale').waitFor();
await page.getByRole('switch', { name: 'Chiedi: Tè' }).click();
await page.locator('[role="switch"][aria-label="Chiedi: Tè"][aria-checked="false"]').waitFor();
await shot('12b-personalizza', true);
await click('Torna ai fattori del giorno');
// La bozza è stata conservata
await page.getByText('6,5 h di sonno, qualità scarsa').waitFor();
await page.getByRole('button', { name: /Cibo e bevande/ }).click();
assert.equal(await page.getByRole('button', { name: 'Aumenta Tè' }).count(), 0);
await page.getByRole('button', { name: /I miei fattori/ }).click();
await click('Pilates');
await shot('12-fattori', true);
await click('Salva fattori');
await page.getByText(/Sonno 6,5 h/).waitFor();

// 4. Ieri: risposta "No"
await page.getByRole('button', { name: 'Giorno precedente' }).click();
await page.getByText('Ieri sei stata male?').waitFor();
await click(/^No/);
await page.getByRole('heading', { name: 'Nessun sintomo' }).waitFor();
await shot('13-ieri-no');

// 5. Dati sintetici + analisi
const entries = makeEntries({ days: 150, end: await page.evaluate(() => {
  const d = new Date(); d.setDate(d.getDate() - 2);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}) });
await page.evaluate(async (list) => {
  const db = await new Promise((res, rej) => { const r = indexedDB.open('emicrania', 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  await new Promise((res, rej) => {
    const t = db.transaction('entries', 'readwrite');
    list.forEach((e) => t.objectStore('entries').put(e));
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
}, entries);
await page.goto(`${base}#/diario`);
await page.reload();
await page.getByRole('heading', { name: /\d{4}$/ }).first().waitFor();
await shot('14-diario', true);
await page.locator('.cal-day.attack').first().click();
await page.getByRole('dialog').waitFor();
await shot('15-diario-dettaglio');
await page.getByRole('button', { name: 'Chiudi' }).click();

await page.goto(`${base}#/analisi`);
await page.getByRole('heading', { name: 'Panoramica' }).waitFor();
await shot('16-analisi', true);
await page.getByRole('radio', { name: 'Il giorno prima' }).click();
await shot('17-analisi-giorno-prima');

// Export Excel
await page.evaluate(() => window.scrollTo(0, 0));
const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Esporta tutto in Excel/ }).click()]);
const xlsxPath = join(shots, 'export.xlsx');
await download.saveAs(xlsxPath);

// 6. Impostazioni
await page.goto(`${base}#/impostazioni`);
await page.getByRole('heading', { name: 'Promemoria serale' }).waitFor();
await shot('18-impostazioni', true);
await page.getByRole('radio', { name: 'Città fissa' }).click();
await page.getByRole('searchbox', { name: 'Cerca città' }).fill('Bologna');
await click('Cerca');
await click(/Bologna/);
await page.getByText('Città scelta: Bologna').waitFor();
const [backup] = await Promise.all([page.waitForEvent('download'), click('Copia di sicurezza')]);
const backupPath = join(shots, 'backup.json');
await backup.saveAs(backupPath);
const bk = JSON.parse(await readFile(backupPath, 'utf8'));
assert.equal(bk.app, 'diario-emicrania');
assert.ok(bk.entries.length >= entries.length);

// Eliminazione e ripristino dalla copia di sicurezza
await click('Elimina tutti i dati');
await page.getByText('0 giornate registrate').waitFor();
await page.locator('input[type="file"]').setInputFiles(backupPath);
await page.getByText(`Ripristinate ${bk.entries.length} giornate`).waitFor();
await page.getByText(`${bk.entries.filter((e) => e.sick === true || e.sick === false).length} giornate registrate`).waitFor();
// Ripristino con giornate già presenti: si sceglie "Unisci"
await page.locator('input[type="file"]').setInputFiles(backupPath);
await page.getByRole('dialog', { name: 'Ripristina la copia' }).waitFor();
await click('Unisci a questo dispositivo');
await page.getByText(/Aggiunte o aggiornate 0 giornate/).waitFor();

// Tema scuro
await page.getByRole('radio', { name: 'Scuro' }).click();
await page.goto(`${base}#/oggi`);
await page.waitForTimeout(200);
await shot('19-home-scuro', true);
await context.close();

// Funzionamento offline con il service worker
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'it-IT', serviceWorkers: 'allow' });
const p2 = await ctx2.newPage();
p2.on('pageerror', (e) => errors.push(`offline pageerror: ${e.message}`));
await p2.goto(base);
await p2.getByText('Oggi sei stata male?').waitFor({ timeout: 60000 });
await p2.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  return reg.active && reg.active.state;
});
await p2.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 }).catch(() => p2.reload());
await p2.waitForTimeout(500);
// Controllo aggiornamenti dalle impostazioni
await p2.goto(`${base}#/impostazioni`);
await p2.getByRole('button', { name: 'Cerca aggiornamenti' }).click();
await p2.getByText('Hai già l’ultima versione').waitFor();
await p2.goto(`${base}#/oggi`);
await ctx2.setOffline(true);
await p2.reload();
await p2.getByText('Oggi sei stata male?').waitFor({ timeout: 15000 });
await p2.getByRole('button', { name: /^No/ }).click();
await p2.getByRole('heading', { name: 'Nessun sintomo' }).waitFor();
await ctx2.close();

await writeFile(join(shots, 'errors.txt'), errors.join('\n'));
await browser.close();
server.close();
if (errors.length) {
  console.error('Errori nel browser:\n', errors.join('\n'));
  process.exit(1);
}
console.log(`OK: flusso completo, screenshot in ${shots}, export in ${xlsxPath}`);
