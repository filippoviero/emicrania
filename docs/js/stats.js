// Funzioni statistiche (pure, senza dipendenze): usate dall'analisi e dall'export Excel.

const logFactCache = [0];
function logFact(n) {
  for (let i = logFactCache.length; i <= n; i++) logFactCache[i] = logFactCache[i - 1] + Math.log(i);
  return logFactCache[n];
}

function logChoose(n, k) {
  return logFact(n) - logFact(k) - logFact(n - k);
}

/**
 * Test esatto di Fisher (bilaterale) per la tabella 2x2
 *   a b
 *   c d
 */
export function fisherExact(a, b, c, d) {
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const n = r1 + r2;
  if (n === 0) return 1;
  const lo = Math.max(0, c1 - r2);
  const hi = Math.min(r1, c1);
  const logP = (x) => logChoose(r1, x) + logChoose(r2, c1 - x) - logChoose(n, c1);
  const pObs = logP(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    const lp = logP(x);
    if (lp <= pObs + 1e-7) p += Math.exp(lp);
  }
  return Math.min(1, p);
}

/**
 * Rischio relativo con IC 95% (metodo logaritmico).
 * Se una cella è zero si aggiunge 0,5 a tutte le celle (correzione di Haldane–Anscombe):
 * la stessa regola è usata nelle formule del file Excel.
 */
export function relativeRisk(a, b, c, d) {
  if (a + b === 0 || c + d === 0) return null;
  const k = Math.min(a, b, c, d) === 0 ? 0.5 : 0;
  const n1 = a + b + 2 * k;
  const n0 = c + d + 2 * k;
  const r1 = (a + k) / n1;
  const r0 = (c + k) / n0;
  const rr = r1 / r0;
  const se = Math.sqrt(1 / (a + k) - 1 / n1 + 1 / (c + k) - 1 / n0);
  return {
    rr,
    lo: Math.exp(Math.log(rr) - 1.96 * se),
    hi: Math.exp(Math.log(rr) + 1.96 * se),
    corrected: k > 0,
  };
}

/** Funzione di ripartizione della normale standard. */
export function normCdf(z) {
  // Approssimazione di Abramowitz e Stegun 7.1.26 (errore < 1.5e-7)
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Test di Mann–Whitney (approssimazione normale con correzione per i pareggi). */
export function mannWhitney(x, y) {
  const n1 = x.length;
  const n2 = y.length;
  if (n1 < 2 || n2 < 2) return null;
  const all = x.map((v) => [v, 0]).concat(y.map((v) => [v, 1])).sort((p, q) => p[0] - q[0]);
  const n = all.length;
  const ranks = new Array(n);
  let tieSum = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && all[j + 1][0] === all[i][0]) j++;
    const r = (i + j + 2) / 2;
    for (let k = i; k <= j; k++) ranks[k] = r;
    const t = j - i + 1;
    if (t > 1) tieSum += t * t * t - t;
    i = j + 1;
  }
  let r1 = 0;
  for (let i = 0; i < n; i++) if (all[i][1] === 0) r1 += ranks[i];
  const u = r1 - (n1 * (n1 + 1)) / 2;
  const mu = (n1 * n2) / 2;
  const sigma2 = (n1 * n2 / 12) * ((n + 1) - tieSum / (n * (n - 1)));
  if (sigma2 <= 0) return { u, p: 1 };
  const z = (Math.abs(u - mu) - 0.5) / Math.sqrt(sigma2);
  const p = Math.min(1, 2 * (1 - normCdf(Math.max(0, z))));
  return { u, z, p };
}

export function mean(arr) {
  const v = arr.filter((x) => x != null && !Number.isNaN(x));
  if (!v.length) return null;
  return v.reduce((s, x) => s + x, 0) / v.length;
}

export function median(arr) {
  const v = arr.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function round(x, digits = 1) {
  if (x == null || Number.isNaN(x)) return null;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

/**
 * Giudizio sintetico di un'associazione fattore → attacco.
 * Restituisce una delle chiavi: insufficienti | forte | possibile | protettivo | nessuna
 */
export function verdict(t) {
  const withN = t.a + t.b;
  const withoutN = t.c + t.d;
  if (withN < 3 || withoutN < 3 || t.a + t.c < 2 || !t.rr) return 'insufficienti';
  if (t.p < 0.05 && t.rr.lo > 1) return 'forte';
  if (t.rr.rr >= 1.5 && t.p < 0.25 && t.a >= 2) return 'possibile';
  if (t.rr.rr <= 0.67 && t.p < 0.25) return 'protettivo';
  return 'nessuna';
}

export const VERDICT_LABEL = {
  forte: 'Associazione probabile',
  possibile: 'Da tenere d’occhio',
  protettivo: 'Meno attacchi con questo fattore',
  nessuna: 'Nessuna associazione evidente',
  insufficienti: 'Dati insufficienti',
};

/** Analizza una tabella 2x2. */
export function table2x2(a, b, c, d) {
  const t = { a, b, c, d };
  t.rateWith = a + b ? a / (a + b) : null;
  t.rateWithout = c + d ? c / (c + d) : null;
  t.rr = relativeRisk(a, b, c, d);
  t.p = fisherExact(a, b, c, d);
  t.verdict = verdict(t);
  return t;
}
