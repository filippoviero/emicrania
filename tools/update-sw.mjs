// Aggiorna in docs/sw.js la lista dei file da tenere offline e la versione (hash dei contenuti).
// Eseguilo dopo ogni modifica all'app:  node tools/update-sw.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs/', import.meta.url));
const SKIP = new Set(['sw.js', '.nojekyll']);
const VERSION_FILE = 'js/version.js'; // generato qui: escluso dal calcolo della versione
const SKIP_EXT = ['.txt', '.md'];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

export function computeAssets() {
  const files = walk(root)
    .map((f) => relative(root, f).split(sep).join('/'))
    .filter((f) => !SKIP.has(f) && !SKIP_EXT.some((e) => f.endsWith(e)))
    .sort();
  const hash = createHash('sha256');
  for (const f of files) {
    if (f === VERSION_FILE) continue;
    hash.update(f);
    hash.update(readFileSync(join(root, f)));
  }
  // anche il codice del service worker stesso (esclusa la parte generata) entra nella versione
  const sw = readFileSync(join(root, 'sw.js'), 'utf8').replace(/\/\/ <assets>[\s\S]*?\/\/ <\/assets>/, '');
  hash.update(sw);
  return { version: hash.digest('hex').slice(0, 12), assets: ['./', ...files.map((f) => `./${f}`)] };
}

export function renderBlock({ version, assets }) {
  return `// <assets>\nconst VERSION = '${version}';\nconst ASSETS = [\n${assets.map((a) => `  '${a}',`).join('\n')}\n];\n// </assets>`;
}

function writeVersion(version) {
  const path = join(root, VERSION_FILE);
  let current = '';
  try { current = readFileSync(path, 'utf8'); } catch (e) { /* non esiste ancora */ }
  if (current.includes(`'${version}'`)) return false;
  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(path, `// Generato da tools/update-sw.mjs: non modificare a mano.\nexport const APP_VERSION = '${version}';\nexport const APP_DATE = '${today}';\n`);
  return true;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const swPath = join(root, 'sw.js');
  const src = readFileSync(swPath, 'utf8');
  if (writeVersion(computeAssets().version)) console.log('js/version.js aggiornato');
  const block = renderBlock(computeAssets());
  const next = src.replace(/\/\/ <assets>[\s\S]*?\/\/ <\/assets>/, block);
  if (next !== src) {
    writeFileSync(swPath, next);
    console.log('sw.js aggiornato');
  } else {
    console.log('sw.js già aggiornato');
  }
}
