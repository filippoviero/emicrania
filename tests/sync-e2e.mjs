// Test end-to-end della sincronizzazione tra due dispositivi (telefono e computer).
// Richiede il servizio in locale:
//   cd server && npx wrangler d1 execute emicrania --local --file schema.sql
//   npx wrangler dev --local --port 8799 --var ALLOWED_ORIGINS:http://localhost:5555
// Poi: node tests/sync-e2e.mjs [cartella-screenshot]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const API = process.env.API || 'http://127.0.0.1:8799';
const PORT = 5555;
const root = fileURLToPath(new URL('../docs/', import.meta.url));
const shots = process.argv[2] || fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) throw new Error('fuori');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, 'localhost', r));
const base = `http://localhost:${PORT}/`;

const errors = [];
const browser = await chromium.launch();
async function device(name, viewport) {
  const ctx = await browser.newContext({ viewport, locale: 'it-IT', timezoneId: 'Europe/Rome', serviceWorkers: 'block' });
  await ctx.addInitScript((api) => { localStorage.setItem('emicrania:api', api); }, API);
  await ctx.route(/open-meteo\.com/, (route) => route.fulfill({ status: 503, body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(base);
  await page.getByText(/sei stata male\?|Nessun sintomo/).first().waitFor({ timeout: 30000 });
  return { ctx, page };
}

function check(cond, msg) {
  if (!cond) throw new Error(`Controllo fallito: ${msg}`);
}

const user = `prova${Date.now().toString(36)}`;
const pass = 'una password lunga 7';

try {
  // --- Telefono: registra la giornata e crea l'account ---
  const phone = await device('telefono', { width: 390, height: 844 });
  await phone.page.getByRole('button', { name: /^No/ }).click();
  await phone.page.getByRole('heading', { name: 'Nessun sintomo' }).waitFor();
  await phone.page.goto(`${base}#/impostazioni`);
  await phone.page.getByRole('button', { name: 'Crea account', exact: true }).click();
  await phone.page.getByRole('radio', { name: 'Nuovo account' }).waitFor();
  await phone.page.locator('input[name="username"]').fill(user);
  await phone.page.locator('input[name="password"]').fill(pass);
  await phone.page.locator('input[autocomplete="new-password"]').nth(1).fill(pass);
  await phone.page.screenshot({ path: join(shots, 's1-crea-account.png') });
  await phone.page.getByRole('button', { name: 'Crea account e sincronizza' }).click();
  await phone.page.getByText(/Sincronizzato oggi/).waitFor({ timeout: 30000 });
  await phone.page.screenshot({ path: join(shots, 's2-account-telefono.png') });

  // --- Computer: password sbagliata, poi accesso giusto ---
  const pc = await device('computer', { width: 1200, height: 900 });
  await pc.page.goto(`${base}#/impostazioni`);
  await pc.page.getByRole('button', { name: 'Accedi', exact: true }).click();
  await pc.page.locator('input[name="username"]').fill(user.toUpperCase());
  await pc.page.locator('input[name="password"]').fill('sbagliata!!');
  await pc.page.getByRole('button', { name: 'Accedi e sincronizza' }).click();
  await pc.page.getByText('Nome utente o password non corretti').waitFor({ timeout: 30000 });
  await pc.page.locator('input[name="password"]').fill(pass);
  await pc.page.getByRole('button', { name: 'Accedi e sincronizza' }).click();
  await pc.page.getByText(/Sincronizzato oggi/).waitFor({ timeout: 30000 });
  await pc.page.goto(`${base}#/oggi`);
  await pc.page.getByRole('heading', { name: 'Nessun sintomo' }).waitFor({ timeout: 10000 });

  // --- Computer: fattori del giorno e un fattore personale ---
  await pc.page.getByRole('link', { name: /Fattori del giorno/ }).click();
  await pc.page.getByRole('button', { name: 'Diminuisci Ore dormite la notte scorsa' }).click();
  await pc.page.getByRole('button', { name: 'Diminuisci Ore dormite la notte scorsa' }).click();
  await pc.page.getByRole('link', { name: 'Personalizza' }).click();
  await pc.page.getByRole('button', { name: 'Nuovo fattore' }).click();
  await pc.page.getByPlaceholder(/Pilates/).fill('Pilates');
  await pc.page.getByRole('button', { name: 'Aggiungi fattore' }).click();
  await pc.page.getByRole('button', { name: 'Torna ai fattori del giorno' }).click();
  await pc.page.getByRole('button', { name: 'Salva fattori' }).click();
  await pc.page.getByText(/Sonno 6,5 h/).waitFor();
  await pc.page.waitForTimeout(2500); // invio automatico dopo il salvataggio
  await pc.page.goto(`${base}#/impostazioni`);
  await pc.page.getByText(/Sincronizzato oggi/).waitFor({ timeout: 30000 });

  // --- Telefono: riceve le modifiche ---
  await phone.page.goto(`${base}#/impostazioni`);
  await phone.page.getByRole('button', { name: 'Sincronizza', exact: true }).click();
  await phone.page.waitForTimeout(1500);
  await phone.page.goto(`${base}#/oggi`);
  await phone.page.getByText(/Sonno 6,5 h/).waitFor({ timeout: 15000 });
  await phone.page.goto(`${base}#/personalizza`);
  await phone.page.getByText('Pilates').waitFor({ timeout: 10000 });

  // --- Telefono: elimina la giornata, il computer la perde ---
  await phone.page.goto(`${base}#/diario`);
  await phone.page.locator('.cal-day.today').click();
  await phone.page.getByRole('button', { name: /Elimina giornata/ }).click();
  await phone.page.waitForTimeout(2500);
  await pc.page.goto(`${base}#/impostazioni`);
  await pc.page.getByRole('button', { name: 'Sincronizza', exact: true }).click();
  await pc.page.waitForTimeout(1500);
  await pc.page.goto(`${base}#/oggi`);
  await pc.page.getByText('Oggi sei stata male?').waitFor({ timeout: 15000 });

  // --- Computer: esce e cancella i dati locali; il telefono non perde nulla ---
  await pc.page.goto(`${base}#/impostazioni`);
  await pc.page.getByRole('button', { name: 'Esci', exact: true }).click();
  await pc.page.getByRole('button', { name: 'Esci e cancellali da questo dispositivo' }).click();
  await pc.page.getByRole('button', { name: 'Crea account', exact: true }).waitFor();
  await phone.page.goto(`${base}#/impostazioni`);
  await phone.page.getByRole('button', { name: 'Sincronizza', exact: true }).click();
  await phone.page.waitForTimeout(1500);
  await phone.page.goto(`${base}#/personalizza`);
  await phone.page.getByText('Pilates').waitFor();

  // --- Sul servizio solo dati cifrati ---
  const tokenOk = await phone.page.evaluate(async () => {
    const db = await new Promise((r) => { const q = indexedDB.open('emicrania', 1); q.onsuccess = () => r(q.result); });
    return new Promise((r) => { const g = db.transaction('kv').objectStore('kv').get('sync'); g.onsuccess = () => r(g.result && g.result.token); });
  });
  const res = await fetch(`${API}/api/dati?dal=0`, { headers: { Authorization: `Bearer ${tokenOk}` } });
  const raw = JSON.stringify(await res.json());
  check(!/Pilates|sleepH|Nessun|2026-|20\d\d-\d\d-\d\d/.test(raw), 'il servizio contiene dati in chiaro');
  console.log(`OK: sincronizzazione tra due dispositivi verificata (${user}); sul servizio solo dati cifrati.`);
  if (errors.length) throw new Error(errors.join('\n'));
} catch (e) {
  console.error('FALLITO:', e.message);
  console.error('Errori nel browser:', errors.join('\n') || 'nessuno');
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
