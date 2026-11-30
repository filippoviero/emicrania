// Motore di analisi: trasforma le giornate registrate in un dataset e calcola
// frequenze, possibili fattori scatenanti, relazione con il ciclo, sintomi e farmaci.
import { addDays, diffDays, weekdayIdx, monthKey, hourOf, todayStr } from './dates.js';
import * as C from './catalog.js';
import { table2x2, mannWhitney, mean, median } from './stats.js';

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

// ---------------------------------------------------------------------------
// Ciclo mestruale
// ---------------------------------------------------------------------------

/** Primo giorno di ogni mestruazione: un giorno di flusso senza flusso nei 10 giorni precedenti. */
export function periodStarts(bleedDates) {
  const starts = [];
  let last = null;
  for (const d of [...bleedDates].sort()) {
    if (last == null || diffDays(last, d) > 10) starts.push(d);
    last = d;
  }
  return starts;
}

export function averageCycle(starts, fallback = 28) {
  const gaps = [];
  for (let i = 1; i < starts.length; i++) {
    const g = diffDays(starts[i - 1], starts[i]);
    if (g >= 20 && g <= 45) gaps.push(g);
  }
  return gaps.length ? Math.round(gaps.reduce((s, x) => s + x, 0) / gaps.length) : fallback;
}

export function cycleInfo(date, starts, avgLen, pill = false) {
  let prev = null;
  let next = null;
  for (const s of starts) {
    if (s <= date) prev = s;
    else { next = s; break; }
  }
  const dayRaw = prev != null ? diffDays(prev, date) + 1 : null;
  const day = dayRaw != null && dayRaw <= 45 ? dayRaw : null;
  const toNextRaw = next != null ? diffDays(date, next) : null;
  const toNext = toNextRaw != null && toNextRaw <= 45 ? toNextRaw : null;

  let peri = null;
  if ((toNext != null && toNext <= 2) || (day != null && day <= 3)) peri = 1;
  else if (day != null && toNext != null) peri = 0;
  else if (day != null && day >= 4 && day <= avgLen - 3) peri = 0;
  else if (day == null && toNext != null && toNext >= 3 && toNext <= avgLen - 3) peri = 0;

  let ovul = null;
  if (!pill && toNext != null) ovul = toNext >= 12 && toNext <= 16 ? 1 : 0;

  let rel = null;
  if (toNext != null && toNext <= 7) rel = -toNext;
  else if (day != null && day <= 10) rel = day;

  return { day, toNext, rel, peri, ovul };
}

/** Stima del giorno del ciclo e delle prossime mestruazioni (per la schermata dei fattori). */
export function cycleStatus(entries, date, settings = {}) {
  const bleed = entries.filter((e) => e.factors && C.isBleeding(e.factors.flow)).map((e) => e.date);
  const starts = periodStarts(bleed).filter((s) => s <= date);
  if (!starts.length) return null;
  const avgLen = averageCycle(starts, settings.cycleLength || 28);
  const last = starts[starts.length - 1];
  const day = diffDays(last, date) + 1;
  if (day > 60) return null;
  return { day, avgLen, nextIn: avgLen - day + 1, lastStart: last };
}

// ---------------------------------------------------------------------------
// Dataset giornaliero
// ---------------------------------------------------------------------------

export function buildDays(entries, settings = {}) {
  const all = [...entries].sort(byDate);
  const logged = all.filter((e) => e.sick === true || e.sick === false);
  const byDay = new Map(logged.map((e) => [e.date, e]));
  const bleed = all.filter((e) => e.factors && C.isBleeding(e.factors.flow)).map((e) => e.date);
  const starts = periodStarts(bleed);
  const avgLen = averageCycle(starts, settings.cycleLength || 28);

  const days = logged.map((e) => {
    const at = e.sick ? (e.attack || {}) : null;
    const aura = !!(at && at.aura);
    const headache = !!(at && at.headache);
    const prev = byDay.get(addDays(e.date, -1));
    let cont = false;
    if (e.sick) {
      if (at.continuation === true) cont = true;
      else if (at.continuation === false) cont = false;
      else cont = !!(prev && prev.sick);
    }
    const hd = headache ? (at.headacheData || {}) : null;
    const ad = aura ? (at.auraData || {}) : null;
    const meds = (at && at.meds) || [];
    const medClasses = new Set(meds.map((m) => C.medInfo(m.drug).cls));
    return {
      date: e.date,
      dow: weekdayIdx(e.date),
      month: monthKey(e.date),
      e,
      sick: !!e.sick,
      aura,
      headache,
      type: e.sick ? (aura && headache ? 'entrambe' : aura ? 'aura' : headache ? 'cefalea' : 'nd') : null,
      cont,
      onset: !!e.sick && !cont,
      included: !cont,
      intensity: hd && hd.intensity != null ? hd.intensity : null,
      hd,
      ad,
      fx: e.factors || null,
      w: e.weather || null,
      cycle: cycleInfo(e.date, starts, avgLen, !!settings.pill),
      meds,
      medClasses,
    };
  });
  return { days, starts, avgLen };
}

// ---------------------------------------------------------------------------
// Definizione dei fattori (usata anche dall'export Excel)
// ---------------------------------------------------------------------------

const fxBool = (key) => (d) => (d && d.fx ? (d.fx[key] ? 1 : 0) : null);
const fxHas = (key, id) => (d) => (d && d.fx ? ((d.fx[key] || []).includes(id) ? 1 : 0) : null);
const fxTest = (get, test) => (d) => {
  if (!d || !d.fx) return null;
  const v = get(d.fx);
  return v == null ? null : test(v) ? 1 : 0;
};
const wTest = (key, test) => (d) => {
  const v = d && d.w ? d.w[key] : null;
  return v == null ? null : test(v) ? 1 : 0;
};

export const FACTORS = [
  { id: 'mestruazioni', group: 'Ciclo', label: 'Mestruazioni in corso', get: fxTest((f) => f.flow, C.isBleeding) },
  { id: 'perimestruale', group: 'Ciclo', label: 'Finestra perimestruale (da 2 giorni prima al 3° giorno)', get: (d) => (d ? d.cycle.peri : null) },
  { id: 'ovulazione', group: 'Ciclo', label: 'Ovulazione stimata (12–16 giorni prima del ciclo)', get: (d) => (d ? d.cycle.ovul : null) },
  { id: 'pausa_pillola', group: 'Ciclo', label: 'Pausa della pillola', get: fxTest((f) => f.pillBreak, (v) => v === true) },

  { id: 'sonno_poco', group: 'Sonno', label: 'Meno di 6 ore di sonno', get: fxTest((f) => f.sleepH, (v) => v < 6) },
  { id: 'sonno_tanto', group: 'Sonno', label: '9 ore di sonno o più', get: fxTest((f) => f.sleepH, (v) => v >= 9) },
  { id: 'sonno_scarso', group: 'Sonno', label: 'Sonno di cattiva qualità', get: fxTest((f) => f.sleepQ, (v) => v <= 2) },
  { id: 'sonno_irregolare', group: 'Sonno', label: 'Orari di sonno diversi dal solito', get: fxBool('sleepIrregular') },
  { id: 'riposino', group: 'Sonno', label: 'Riposino durante il giorno', get: fxBool('nap') },

  { id: 'caffeina_alta', group: 'Caffeina', label: 'Caffeina 300 mg o più', get: fxTest((f) => C.caffeineMg(f), (v) => v >= 300) },
  { id: 'caffeina_meno', group: 'Caffeina', label: 'Meno caffeina del solito', get: fxBool('caffeineLess') },

  { id: 'stress_alto', group: 'Stress', label: 'Stress alto (7 su 10 o più)', get: fxTest((f) => f.stress, (v) => v >= 7) },
  { id: 'rilassamento', group: 'Stress', label: 'Rilassamento dopo un periodo di stress', get: fxBool('letdown') },
  { id: 'emozioni', group: 'Stress', label: 'Emozioni intense', get: fxBool('emotions') },

  { id: 'digiuno', group: 'Alimentazione', label: 'Pasto saltato o digiuno', get: fxBool('skippedMeal') },
  { id: 'poca_acqua', group: 'Alimentazione', label: 'Meno di 1 litro d’acqua', get: fxTest((f) => f.waterL, (v) => v < 1) },
  ...C.FOODS.map((o) => ({ id: `cibo_${o.id}`, group: 'Cibi', label: o.label, get: fxHas('foods', o.id) })),

  { id: 'alcol', group: 'Alcol', label: 'Alcol (qualsiasi)', get: fxTest((f) => f.alcohol, (v) => v.length > 0) },
  ...C.ALCOHOL.map((o) => ({ id: `alcol_${o.id}`, group: 'Alcol', label: o.label, get: fxHas('alcohol', o.id) })),

  { id: 'sport_intenso', group: 'Attività', label: 'Attività fisica intensa', get: fxTest((f) => f.exercise, (v) => v === 'intensa') },
  { id: 'schermi', group: 'Attività', label: '8 ore di schermi o più', get: fxTest((f) => f.screensH, (v) => v >= 8) },

  ...C.ENVIRONMENT.map((o) => ({ id: `amb_${o.id}`, group: 'Ambiente', label: o.label, get: fxHas('environment', o.id) })),
  ...C.OTHER.map((o) => ({ id: `altro_${o.id}`, group: 'Altro', label: o.label, get: fxHas('other', o.id) })),

  { id: 'pressione_calo', group: 'Meteo', label: 'Calo di pressione di 5 hPa o più', get: wTest('pDelta', (v) => v <= -5) },
  { id: 'pressione_aumento', group: 'Meteo', label: 'Aumento di pressione di 5 hPa o più', get: wTest('pDelta', (v) => v >= 5) },
  { id: 'pressione_bassa', group: 'Meteo', label: 'Pressione bassa (sotto 1005 hPa)', get: wTest('pMean', (v) => v < 1005) },
  { id: 'umidita_alta', group: 'Meteo', label: 'Umidità media 80% o più', get: wTest('rhMean', (v) => v >= 80) },
  { id: 'caldo_meteo', group: 'Meteo', label: 'Massima di 30 °C o più', get: wTest('tMax', (v) => v >= 30) },
  { id: 'sbalzo_termico', group: 'Meteo', label: 'Sbalzo termico di 5 °C o più', get: wTest('tDelta', (v) => Math.abs(v) >= 5) },
  { id: 'pioggia', group: 'Meteo', label: 'Pioggia (1 mm o più)', get: wTest('precip', (v) => v >= 1) },
  { id: 'vento', group: 'Meteo', label: 'Raffiche di vento di 40 km/h o più', get: wTest('gustMax', (v) => v >= 40) },
  { id: 'pm25', group: 'Meteo', label: 'Polveri sottili PM2.5 di 25 µg/m³ o più', get: wTest('pm25', (v) => v >= 25) },
  { id: 'pollini', group: 'Meteo', label: 'Pollini elevati (50 granuli/m³ o più)', get: wTest('pollenMax', (v) => v >= 50) },

  { id: 'weekend', group: 'Calendario', label: 'Weekend', get: (d) => (d ? (d.dow >= 5 ? 1 : 0) : null) },
];

// Variabili numeriche (confronto giorni con e senza attacco)
const fxNum = (key) => (d) => (d.fx && d.fx[key] != null ? d.fx[key] : null);
const wNum = (key) => (d) => (d.w && d.w[key] != null ? d.w[key] : null);

export const NUMERIC = [
  { id: 'sleepH', group: 'Fattori', label: 'Ore di sonno', unit: 'h', digits: 1, get: fxNum('sleepH') },
  { id: 'sleepQ', group: 'Fattori', label: 'Qualità del sonno (1–5)', unit: '', digits: 1, get: fxNum('sleepQ') },
  { id: 'caffeine', group: 'Fattori', label: 'Caffeina', unit: 'mg', digits: 0, get: (d) => C.caffeineMg(d.fx) },
  { id: 'stress', group: 'Fattori', label: 'Stress (0–10)', unit: '', digits: 1, get: fxNum('stress') },
  { id: 'water', group: 'Fattori', label: 'Acqua', unit: 'L', digits: 1, get: fxNum('waterL') },
  { id: 'screens', group: 'Fattori', label: 'Schermi', unit: 'h', digits: 1, get: fxNum('screensH') },
  { id: 'tMean', group: 'Meteo', label: 'Temperatura media', unit: '°C', digits: 1, get: wNum('tMean') },
  { id: 'tMax', group: 'Meteo', label: 'Temperatura massima', unit: '°C', digits: 1, get: wNum('tMax') },
  { id: 'tDelta', group: 'Meteo', label: 'Variazione di temperatura', unit: '°C', digits: 1, get: wNum('tDelta') },
  { id: 'rhMean', group: 'Meteo', label: 'Umidità media', unit: '%', digits: 0, get: wNum('rhMean') },
  { id: 'pMean', group: 'Meteo', label: 'Pressione media', unit: 'hPa', digits: 1, get: wNum('pMean') },
  { id: 'pDelta', group: 'Meteo', label: 'Variazione di pressione', unit: 'hPa', digits: 1, get: wNum('pDelta') },
  { id: 'precip', group: 'Meteo', label: 'Pioggia', unit: 'mm', digits: 1, get: wNum('precip') },
  { id: 'gustMax', group: 'Meteo', label: 'Raffiche di vento', unit: 'km/h', digits: 0, get: wNum('gustMax') },
  { id: 'cloudMean', group: 'Meteo', label: 'Nuvolosità', unit: '%', digits: 0, get: wNum('cloudMean') },
  { id: 'sunshineH', group: 'Meteo', label: 'Ore di sole', unit: 'h', digits: 1, get: wNum('sunshineH') },
  { id: 'pm25', group: 'Meteo', label: 'PM2.5', unit: 'µg/m³', digits: 0, get: wNum('pm25') },
  { id: 'pollenMax', group: 'Meteo', label: 'Pollini (massimo)', unit: 'granuli/m³', digits: 0, get: wNum('pollenMax') },
];

// Classi per i grafici "frequenza di attacco per fascia"
export const BINS = [
  {
    id: 'sleepH', title: 'Ore di sonno della notte prima', get: fxNum('sleepH'),
    bins: [
      { label: '< 6 h', test: (v) => v < 6 },
      { label: '6–7 h', test: (v) => v >= 6 && v < 7 },
      { label: '7–8 h', test: (v) => v >= 7 && v < 8 },
      { label: '8–9 h', test: (v) => v >= 8 && v < 9 },
      { label: '≥ 9 h', test: (v) => v >= 9 },
    ],
  },
  {
    id: 'pDelta', title: 'Variazione di pressione rispetto al giorno prima', get: wNum('pDelta'),
    bins: [
      { label: '≤ −5', test: (v) => v <= -5 },
      { label: '−5…−2', test: (v) => v > -5 && v <= -2 },
      { label: '±2', test: (v) => v > -2 && v < 2 },
      { label: '+2…+5', test: (v) => v >= 2 && v < 5 },
      { label: '≥ +5', test: (v) => v >= 5 },
    ],
    unit: 'hPa',
  },
  {
    id: 'rhMean', title: 'Umidità media', get: wNum('rhMean'),
    bins: [
      { label: '< 60%', test: (v) => v < 60 },
      { label: '60–70%', test: (v) => v >= 60 && v < 70 },
      { label: '70–80%', test: (v) => v >= 70 && v < 80 },
      { label: '80–90%', test: (v) => v >= 80 && v < 90 },
      { label: '≥ 90%', test: (v) => v >= 90 },
    ],
  },
  {
    id: 'tMax', title: 'Temperatura massima', get: wNum('tMax'),
    bins: [
      { label: '< 10°', test: (v) => v < 10 },
      { label: '10–20°', test: (v) => v >= 10 && v < 20 },
      { label: '20–25°', test: (v) => v >= 20 && v < 25 },
      { label: '25–30°', test: (v) => v >= 25 && v < 30 },
      { label: '≥ 30°', test: (v) => v >= 30 },
    ],
  },
  {
    id: 'stress', title: 'Livello di stress', get: fxNum('stress'),
    bins: [
      { label: '0–3', test: (v) => v <= 3 },
      { label: '4–6', test: (v) => v >= 4 && v <= 6 },
      { label: '7–10', test: (v) => v >= 7 },
    ],
  },
  {
    id: 'caffeine', title: 'Caffeina', get: (d) => C.caffeineMg(d.fx),
    bins: [
      { label: '0', test: (v) => v === 0 },
      { label: '< 150 mg', test: (v) => v > 0 && v < 150 },
      { label: '150–300', test: (v) => v >= 150 && v < 300 },
      { label: '≥ 300', test: (v) => v >= 300 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Analisi
// ---------------------------------------------------------------------------

const VERDICT_ORDER = { forte: 0, possibile: 1, protettivo: 2, nessuna: 3, insufficienti: 4 };

export function triggerCounts(days, getter) {
  let a = 0; let b = 0; let c = 0; let d = 0;
  for (const day of days) {
    if (!day.included) continue;
    const v = getter(day);
    if (v == null) continue;
    if (v === 1) { if (day.onset) a++; else b++; } else if (day.onset) c++; else d++;
  }
  return [a, b, c, d];
}

function analyzeFactors(days, dayMap, lag) {
  const prevOf = (day) => dayMap.get(addDays(day.date, -1)) || null;
  return FACTORS
    .filter((f) => !(lag && (f.group === 'Calendario' || f.group === 'Ciclo')))
    .map((f) => {
      const getter = lag ? (day) => { const p = prevOf(day); return p ? f.get(p) : null; } : f.get;
      const t = table2x2(...triggerCounts(days, getter));
      return { ...f, ...t };
    })
    .sort((x, y) => (VERDICT_ORDER[x.verdict] - VERDICT_ORDER[y.verdict]) ||
      ((y.rr ? y.rr.rr : 0) - (x.rr ? x.rr.rr : 0)));
}

function buildEpisodes(days) {
  const episodes = [];
  let cur = null;
  for (const d of days) {
    if (!d.sick) { cur = null; continue; }
    if (d.onset || !cur) {
      cur = { start: d.date, days: [d] };
      episodes.push(cur);
    } else cur.days.push(d);
  }
  for (const ep of episodes) {
    ep.aura = ep.days.some((d) => d.aura);
    ep.headache = ep.days.some((d) => d.headache);
    const ints = ep.days.map((d) => d.intensity).filter((v) => v != null);
    ep.maxIntensity = ints.length ? Math.max(...ints) : null;
    ep.length = ep.days.length;
  }
  return episodes;
}

function countOptions(items, pick, options) {
  const counts = new Map(options.map((o) => [o.id, 0]));
  for (const it of items) {
    const ids = new Set((pick(it) || []).filter(Boolean));
    ids.forEach((id) => counts.set(id, (counts.get(id) || 0) + 1));
  }
  const total = items.length;
  return {
    total,
    rows: [...counts.entries()]
      .map(([id, n]) => ({ id, label: C.labelOf(options, id), n, pct: total ? n / total : 0 }))
      .filter((r) => r.n > 0)
      .sort((x, y) => y.n - x.n),
  };
}

function onsetHour(d) {
  const times = [];
  if (d.ad && d.ad.start) times.push(d.ad.start);
  if (d.hd && d.hd.start) times.push(d.hd.start);
  if (!times.length) return null;
  times.sort();
  return hourOf(times[0]);
}

export const MOH_NOTE = 'Uso frequente di farmaci sintomatici: oltre 10 giorni al mese per triptani o analgesici combinati, ' +
  'oltre 15 per paracetamolo e antinfiammatori. Superare queste soglie può favorire la cefalea da uso eccessivo di farmaci.';

function medsAnalysis(days, months) {
  const perDrug = new Map();
  for (const d of days) {
    for (const m of d.meds) {
      if (!m.drug) continue;
      const info = C.medInfo(m.drug);
      if (!perDrug.has(m.drug)) perDrug.set(m.drug, { drug: m.drug, label: info.label, cls: info.cls, n: 0, nessuno: 0, parziale: 0, completo: 0, nd: 0 });
      const r = perDrug.get(m.drug);
      r.n++;
      if (m.effect && r[m.effect] != null) r[m.effect]++;
      else r.nd++;
    }
  }
  const monthly = months.map((mk) => {
    const md = days.filter((d) => d.month === mk);
    const acute = md.filter((d) => [...d.medClasses].some((c) => ['fans', 'analgesico', 'combinazione', 'triptano'].includes(c)));
    const strong = md.filter((d) => d.medClasses.has('triptano') || d.medClasses.has('combinazione'));
    const simple = md.filter((d) => d.medClasses.has('fans') || d.medClasses.has('analgesico'));
    const multi = acute.length >= 10 && new Set(acute.flatMap((d) => [...d.medClasses])).size >= 2;
    return {
      month: mk,
      acuteDays: acute.length,
      strongDays: strong.length,
      simpleDays: simple.length,
      overuse: strong.length >= 10 || simple.length >= 15 || multi,
    };
  });
  return {
    drugs: [...perDrug.values()].sort((a, b) => b.n - a.n),
    monthly,
    overuseMonths: monthly.filter((m) => m.overuse),
  };
}

function cycleAnalysis(days, starts, dayMap, range) {
  const withRel = days.filter((d) => d.included && d.cycle.rel != null);
  const positions = [];
  for (let r = -7; r <= 10; r++) {
    if (r === 0) continue;
    const at = withRel.filter((d) => d.cycle.rel === r);
    const onsets = at.filter((d) => d.onset).length;
    positions.push({ rel: r, n: at.length, onsets, rate: at.length ? onsets / at.length : null, window: r >= -2 && r <= 3 });
  }
  const cycles = [];
  const inRange = starts.filter((s) => (!range.from || s >= range.from) && (!range.to || s <= range.to));
  for (const s of inRange) {
    const win = [-2, -1, 0, 1, 2].map((k) => addDays(s, k));
    const logged = win.filter((d) => dayMap.has(d));
    const attack = win.some((d) => dayMap.get(d) && dayMap.get(d).onset);
    const idx = starts.indexOf(s);
    const next = starts[idx + 1] || null;
    const length = next ? diffDays(s, next) : null;
    let outside = 0;
    const end = next ? addDays(next, -3) : addDays(s, 27);
    for (const d of days) {
      if (d.date > addDays(s, 2) && d.date <= end && d.onset) outside++;
    }
    cycles.push({ start: s, length, logged: logged.length, attack, outside, observed: logged.length >= 3 });
  }
  const observed = cycles.filter((c) => c.observed);
  const withAttack = observed.filter((c) => c.attack).length;
  const onsetsKnown = days.filter((d) => d.onset && d.cycle.peri != null);
  const onsetsInWindow = onsetsKnown.filter((d) => d.cycle.peri === 1).length;
  let pattern = null;
  if (observed.length >= 3 && withAttack / observed.length >= 2 / 3) {
    pattern = observed.some((c) => c.outside > 0) ? 'correlata' : 'pura';
  }
  return {
    positions,
    cycles,
    observed: observed.length,
    withAttack,
    onsetsKnown: onsetsKnown.length,
    onsetsInWindow,
    pattern,
  };
}

function monthsBetween(from, to) {
  const out = [];
  if (!from || !to) return out;
  let [y, m] = from.slice(0, 7).split('-').map(Number);
  const [y2, m2] = to.slice(0, 7).split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

/**
 * @param {{days:Array,starts:Array}} dataset risultato di buildDays
 * @param {{from?:string,to?:string}} range
 */
export function analyze(dataset, range = {}) {
  const allDays = dataset.days;
  const dayMap = new Map(allDays.map((d) => [d.date, d]));
  const days = allDays.filter((d) => (!range.from || d.date >= range.from) && (!range.to || d.date <= range.to));
  const n = days.length;
  const first = days.length ? days[0].date : null;
  const last = days.length ? days[days.length - 1].date : null;
  // Il periodo considerato parte dal primo giorno registrato (non prima di quando hai iniziato a usare l'app).
  const spanFrom = first ? (range.from && range.from > first ? range.from : first) : range.from;
  const spanTo = range.to || todayStr();
  const spanDays = spanFrom ? Math.max(1, diffDays(spanFrom, spanTo) + 1) : 0;

  const episodes = buildEpisodes(days);
  const sickDays = days.filter((d) => d.sick);
  const headDays = days.filter((d) => d.headache);
  const auraDays = days.filter((d) => d.aura);
  const onsetDays = days.filter((d) => d.onset);
  const medDays = days.filter((d) => [...d.medClasses].some((c) => c !== 'antiemetico'));
  const per30 = (x) => (n ? (x / n) * 30 : null);

  const overview = {
    daysLogged: n,
    spanDays,
    coverage: spanDays ? Math.min(1, n / spanDays) : null,
    first,
    last,
    sickDays: sickDays.length,
    attacks: episodes.length,
    sickDaysPerMonth: per30(sickDays.length),
    attacksPerMonth: per30(episodes.length),
    auraShare: episodes.length ? episodes.filter((e) => e.aura).length / episodes.length : null,
    meanIntensity: mean(headDays.map((d) => d.intensity)),
    medianHeadacheH: median(headDays.map((d) => (d.hd && d.hd.durationH != null ? d.hd.durationH : null))),
    medianAuraMin: median(auraDays.map((d) => (d.ad && d.ad.durationMin != null ? d.ad.durationMin : null))),
    medDaysPerMonth: per30(medDays.length),
    longAuraDays: auraDays.filter((d) => d.ad && d.ad.durationMin > 60).length,
    motorAuraDays: auraDays.filter((d) => d.ad && (d.ad.motor || []).length > 0).length,
    daysWithFactors: days.filter((d) => d.fx).length,
    daysWithWeather: days.filter((d) => d.w).length,
  };

  const months = monthsBetween(spanFrom || first, last || spanTo);
  const monthly = months.map((mk) => {
    const md = days.filter((d) => d.month === mk);
    const ints = md.map((d) => d.intensity).filter((v) => v != null);
    return {
      month: mk,
      logged: md.length,
      sick: md.filter((d) => d.sick).length,
      aura: md.filter((d) => d.type === 'aura').length,
      cefalea: md.filter((d) => d.type === 'cefalea' || d.type === 'nd').length,
      entrambe: md.filter((d) => d.type === 'entrambe').length,
      onsets: md.filter((d) => d.onset).length,
      meanIntensity: ints.length ? ints.reduce((s, x) => s + x, 0) / ints.length : null,
      medDays: md.filter((d) => [...d.medClasses].some((c) => c !== 'antiemetico')).length,
    };
  });

  const triggers = analyzeFactors(days, dayMap, false);
  const lagTriggers = analyzeFactors(days, dayMap, true);

  const included = days.filter((d) => d.included);
  const numeric = NUMERIC.map((v) => {
    const yes = included.filter((d) => d.onset).map(v.get).filter((x) => x != null);
    const no = included.filter((d) => !d.onset).map(v.get).filter((x) => x != null);
    const mw = mannWhitney(yes, no);
    return { ...v, nYes: yes.length, nNo: no.length, meanYes: mean(yes), meanNo: mean(no), medianYes: median(yes), medianNo: median(no), p: mw ? mw.p : null };
  });

  const bins = BINS.map((b) => {
    const rows = b.bins.map((bin) => {
      const at = included.filter((d) => { const v = b.get(d); return v != null && bin.test(v); });
      const onsets = at.filter((d) => d.onset).length;
      return { label: bin.label, n: at.length, onsets, rate: at.length ? onsets / at.length : null };
    });
    return { id: b.id, title: b.title, rows, total: rows.reduce((s, r) => s + r.n, 0) };
  });

  const baseline = included.length ? onsetDays.length / included.length : null;

  const weekday = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const at = included.filter((d) => d.dow === i);
    const onsets = at.filter((d) => d.onset).length;
    return { dow: i, n: at.length, onsets, rate: at.length ? onsets / at.length : null };
  });

  const timeBins = [
    { label: 'Notte (0–6)', from: 0, to: 6 },
    { label: 'Mattina (6–12)', from: 6, to: 12 },
    { label: 'Pomeriggio (12–18)', from: 12, to: 18 },
    { label: 'Sera (18–24)', from: 18, to: 24 },
  ];
  const hours = onsetDays.map(onsetHour).filter((h) => h != null);
  const onsetTimes = timeBins.map((tb) => ({ label: tb.label, n: hours.filter((h) => h >= tb.from && h < tb.to).length, total: hours.length }));

  const symptoms = {
    visual: countOptions(auraDays, (d) => d.ad.visual, C.AURA_VISUAL),
    visualField: countOptions(auraDays, (d) => [d.ad.visualField], C.VISUAL_FIELD),
    sensory: countOptions(auraDays, (d) => d.ad.sensory, C.AURA_SENSORY),
    sensoryAreas: countOptions(auraDays, (d) => d.ad.sensoryAreas, C.BODY_AREAS),
    motor: countOptions(auraDays, (d) => d.ad.motor, C.AURA_MOTOR),
    language: countOptions(auraDays, (d) => d.ad.language, C.AURA_LANGUAGE),
    auraOther: countOptions(auraDays, (d) => d.ad.other, C.AURA_OTHER),
    side: countOptions(headDays, (d) => [d.hd.side], C.SIDES),
    zones: countOptions(headDays, (d) => d.hd.zones, C.HEAD_ZONES),
    quality: countOptions(headDays, (d) => d.hd.quality, C.PAIN_QUALITY),
    associated: countOptions(headDays, (d) => d.hd.associated, C.ASSOCIATED),
    impact: countOptions(headDays, (d) => [d.hd.impact], C.IMPACT),
    prodrome: countOptions(episodes, (ep) => ep.days.flatMap((d) => (d.e.attack && d.e.attack.prodrome) || []), C.PRODROME),
    prodromeLead: countOptions(episodes, (ep) => ep.days.map((d) => d.e.attack && d.e.attack.prodromeLead), C.PRODROME_LEAD),
    postdrome: countOptions(episodes, (ep) => ep.days.flatMap((d) => (d.e.attack && d.e.attack.postdrome) || []), C.POSTDROME),
  };

  return {
    range,
    days,
    episodes,
    overview,
    monthly,
    triggers,
    lagTriggers,
    numeric,
    bins,
    baseline,
    weekday,
    onsetTimes,
    symptoms,
    meds: medsAnalysis(days, months),
    cycle: cycleAnalysis(days, dataset.starts, dayMap, { from: spanFrom, to: spanTo }),
  };
}
