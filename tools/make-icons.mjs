// Genera le icone dell'app (SVG + PNG) con Chromium/Playwright.
// Uso: node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = fileURLToPath(new URL('../docs/icons/', import.meta.url));
mkdirSync(out, { recursive: true });

const PLUM = '#5A3D8F';
const LILAC = '#E5DCF4';
const SOFT = '#B9A2EC';

function arcPoints(cx, cy, r, a0, a1, step) {
  const pts = [];
  for (let a = a0; a <= a1 + 1e-6; a += step) {
    const t = (a * Math.PI) / 180;
    pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return pts;
}

function motif(scale = 1, { mono = false } = {}) {
  const c = 256;
  // Arco liscio (il "crescente" dell'aura) e arco a zig-zag esterno, aperti a destra.
  const a0 = 60;
  const a1 = 300;
  const r = 118 * scale;
  const inner = arcPoints(c, c, r, a0, a1, 4);
  const d1 = `M${inner.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L')}`;
  const zz = [];
  let k = 0;
  for (let a = a0 + 6; a <= a1 - 6 + 1e-6; a += 12) {
    const rr = (k % 2 ? 160 : 182) * scale;
    const t = (a * Math.PI) / 180;
    zz.push([c + rr * Math.cos(t), c + rr * Math.sin(t)]);
    k++;
  }
  const d2 = `M${zz.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L')}`;
  const s1 = mono ? '#fff' : LILAC;
  const s2 = mono ? '#fff' : SOFT;
  // Il motivo è aperto a destra: lo spostiamo un po' per centrarlo otticamente.
  return `<g transform="translate(${(34 * scale).toFixed(1)} 0)">` +
    `<path d="${d1}" fill="none" stroke="${s1}" stroke-width="${34 * scale}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d2}" fill="none" stroke="${s2}" stroke-width="${16 * scale}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${c + 18 * scale}" cy="${c}" r="${22 * scale}" fill="${s1}"/></g>`;
}

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="${PLUM}"/>${motif(1)}</svg>`;
const svgMaskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${PLUM}"/>${motif(0.78)}</svg>`;
const svgApple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${PLUM}"/>${motif(0.9)}</svg>`;
const svgBadge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${motif(1.15, { mono: true })}</svg>`;

writeFileSync(`${out}favicon.svg`, svgIcon);

const browser = await chromium.launch();
const page = await browser.newPage();
async function png(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `${out}${file}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
await png(svgIcon, 192, 'icon-192.png');
await png(svgIcon, 512, 'icon-512.png');
await png(svgMaskable, 512, 'icon-maskable-512.png');
await png(svgApple, 180, 'apple-touch-icon.png');
await png(svgBadge, 96, 'badge-96.png');
await png(svgIcon, 32, 'favicon-32.png');
await browser.close();
console.log('Icone generate in docs/icons/');
