// Costruzione del file Excel con diario, dati per l'analisi e fogli di analisi.
import { Workbook, S, colName, dateSerial, quoteSheet } from './xlsx.js';
import { buildDays, analyze } from './analysis.js';
import { GROUPS, allItems, normalizeFactors, caffeineFromValues, isVisible } from './factors.js';
import { WEEKDAYS, monthLabel, todayStr, fmtNumeric } from './dates.js';
import * as C from './catalog.js';
import { round, VERDICT_LABEL } from './stats.js';

const yn = (b) => (b === true ? 'Sì' : b === false ? 'No' : '');
const tri = (v) => (v === 'si' ? 'Sì' : v === 'no' ? 'No' : v === 'nonso' ? 'Non so' : '');
const list = (opts, ids) => C.labelsOf(opts, ids).join(', ');
const num = (v, digits = 1) => (v == null || Number.isNaN(v) ? null : round(v, digits));
const lbl = (opts, id) => (id == null ? '' : C.labelOf(opts, id));

function medsText(meds) {
  return (meds || [])
    .filter((m) => m.drug)
    .map((m) => {
      const info = C.medInfo(m.drug);
      const parts = [info.label];
      if (m.time) parts.push(`ore ${m.time}`);
      if (m.effect) parts.push(`(${C.labelOf(C.MED_EFFECT, m.effect).toLowerCase()})`);
      return parts.join(' ');
    })
    .join('; ');
}

// Colonne dei fattori del giorno nel foglio "Diario" (dipendono dalla personalizzazione)
function factorColumns(cfg, entries) {
  const memo = new Map();
  const N = (e) => {
    if (!e.factors) return null;
    if (!memo.has(e.date)) memo.set(e.date, normalizeFactors(e.factors));
    return memo.get(e.date);
  };
  const items = allItems(cfg);
  const hasData = (id) => entries.some((e) => { const n = N(e); return n && n.values[id] != null; });
  const cols = [
    ['Mestruazioni', 14, (e) => (N(e) && N(e).values.flow != null ? lbl(C.FLOW, N(e).values.flow) : '')],
    ['Giorno del ciclo', 8, (e, d) => (d ? d.cycle.day : null)],
  ];
  for (const g of GROUPS) {
    const gi = items.filter((it) => it.group === g.id);
    for (const it of gi) {
      if (it.kind === 'flag' || it.id === 'flow') continue;
      if (!isVisible(it, cfg) && !hasData(it.id)) continue;
      const title = it.short || (it.kind === 'hours' ? `${it.label} (ore)` : it.unit ? `${it.label} (${it.unit})` : it.label);
      cols.push([title, it.kind === 'choice' ? 14 : 9, (e) => {
        const n = N(e);
        const v = n ? n.values[it.id] : null;
        if (v == null) return null;
        return it.kind === 'choice' ? lbl(it.options, v) : v;
      }]);
      if (it.id === 'energy' || (it.id === 'tea' && !items.some((x) => x.id === 'energy'))) {
        cols.push(['Caffeina stimata (mg)', 9, (e) => (N(e) ? caffeineFromValues(N(e).values) : null)]);
      }
    }
    const flags = gi.filter((it) => it.kind === 'flag');
    const flagUsed = flags.some((it) => isVisible(it, cfg) || entries.some((e) => { const n = N(e); return n && n.flags.includes(it.id); }));
    if (flags.length && flagUsed) {
      cols.push([`${g.label}: segnalati`, 28, (e) => {
        const n = N(e);
        if (!n) return '';
        return flags.filter((it) => n.flags.includes(it.id)).map((it) => it.label).join(', ');
      }]);
    }
  }
  cols.push(['Note fattori', 30, (e) => (N(e) ? N(e).notes || '' : '')]);
  return cols;
}

// Colonne del foglio "Diario" (una riga per giornata)
function diaryColumns(cfg, entries) {
  const A = (e) => (e.sick && e.attack) || null;
  const H = (e) => (A(e) && A(e).headache ? A(e).headacheData || {} : null);
  const U = (e) => (A(e) && A(e).aura ? A(e).auraData || {} : null);
  const W = (e) => e.weather || null;
  return [
    ['Data', 11, (e) => ({ v: dateSerial(e.date), s: S.date })],
    ['Giorno', 10, (e, d) => (d ? WEEKDAYS[d.dow] : '')],
    ['Stato', 14, (e) => (e.sick === true ? { v: 'Attacco', s: S.yes } : e.sick === false ? { v: 'Nessun sintomo', s: S.no } : 'Non indicato')],
    ['Tipo', 14, (e) => (A(e) ? C.attackTypeLabel(A(e)) : '')],
    ['Stesso attacco del giorno prima', 12, (e, d) => (e.sick && d ? (d.cont ? 'Sì' : 'No') : '')],
    ['Intensità (1-10)', 9, (e) => (H(e) ? H(e).intensity ?? null : null)],
    ['Lato del dolore', 13, (e) => (H(e) ? lbl(C.SIDES, H(e).side) : '')],
    ['Ha cambiato lato', 9, (e) => (H(e) ? yn(H(e).sideShift) : '')],
    ['Zone del dolore', 26, (e) => (H(e) ? list(C.HEAD_ZONES, H(e).zones) : '')],
    ['Tipo di dolore', 24, (e) => (H(e) ? list(C.PAIN_QUALITY, H(e).quality) : '')],
    ['Sintomi associati', 32, (e) => (H(e) ? list(C.ASSOCIATED, H(e).associated) : '')],
    ['Inizio cefalea', 8, (e) => (H(e) ? H(e).start || '' : '')],
    ['Durata cefalea (ore)', 9, (e) => (H(e) ? H(e).durationH ?? null : null)],
    ['Ancora in corso', 8, (e) => (H(e) ? yn(H(e).ongoing) : '')],
    ['Impatto sulla giornata', 20, (e) => (H(e) ? lbl(C.IMPACT, H(e).impact) : '')],
    ['Aura visiva', 32, (e) => (U(e) ? list(C.AURA_VISUAL, U(e).visual) : '')],
    ['Campo visivo', 14, (e) => (U(e) ? lbl(C.VISUAL_FIELD, U(e).visualField) : '')],
    ['Aura sensitiva', 24, (e) => (U(e) ? list(C.AURA_SENSORY, U(e).sensory) : '')],
    ['Sede sintomi sensitivi', 18, (e) => (U(e) ? list(C.BODY_AREAS, U(e).sensoryAreas) : '')],
    ['Lato sintomi sensitivi', 11, (e) => (U(e) ? lbl(C.SIDES, U(e).sensorySide) : '')],
    ['Sintomi sensitivi in movimento', 11, (e) => (U(e) ? tri(U(e).sensoryMarch) : '')],
    ['Aura motoria', 22, (e) => (U(e) ? list(C.AURA_MOTOR, U(e).motor) : '')],
    ['Lato motorio', 11, (e) => (U(e) ? lbl(C.SIDES, U(e).motorSide) : '')],
    ['Linguaggio', 24, (e) => (U(e) ? list(C.AURA_LANGUAGE, U(e).language) : '')],
    ['Altri sintomi dell’aura', 22, (e) => (U(e) ? list(C.AURA_OTHER, U(e).other) : '')],
    ['Inizio aura', 8, (e) => (U(e) ? U(e).start || '' : '')],
    ['Durata aura (min)', 9, (e) => (U(e) ? U(e).durationMin ?? null : null)],
    ['Sviluppo graduale', 9, (e) => (U(e) ? tri(U(e).gradual) : '')],
    ['Sintomi in successione', 10, (e) => (U(e) ? tri(U(e).succession) : '')],
    ['Cefalea dopo l’aura', 16, (e) => (U(e) && A(e).headache ? lbl(C.AURA_TO_HEADACHE, U(e).headacheAfter) : '')],
    ['Prodromi', 32, (e) => (A(e) ? list(C.PRODROME, A(e).prodrome) : '')],
    ['Prodromi: quanto prima', 12, (e) => (A(e) ? lbl(C.PRODROME_LEAD, A(e).prodromeLead) : '')],
    ['Dopo l’attacco (postdromo)', 26, (e) => (A(e) ? list(C.POSTDROME, A(e).postdrome) : '')],
    ['Farmaci', 36, (e) => (A(e) ? medsText(A(e).meds) : '')],
    ['Note attacco', 30, (e) => (A(e) ? A(e).notes || '' : '')],
    ...factorColumns(cfg, entries),
    ['Località', 18, (e) => (W(e) ? W(e).place || '' : '')],
    ['Condizioni', 18, (e) => (W(e) ? C.weatherText(W(e).code) : '')],
    ['T media (°C)', 8, (e) => (W(e) ? num(W(e).tMean) : null)],
    ['T min (°C)', 7, (e) => (W(e) ? num(W(e).tMin) : null)],
    ['T max (°C)', 7, (e) => (W(e) ? num(W(e).tMax) : null)],
    ['Variazione T media (°C)', 9, (e) => (W(e) ? num(W(e).tDelta) : null)],
    ['Umidità media (%)', 8, (e) => (W(e) ? num(W(e).rhMean, 0) : null)],
    ['Pressione media (hPa)', 9, (e) => (W(e) ? num(W(e).pMean) : null)],
    ['Variazione pressione (hPa)', 9, (e) => (W(e) ? num(W(e).pDelta) : null)],
    ['Pioggia (mm)', 7, (e) => (W(e) ? num(W(e).precip) : null)],
    ['Raffiche max (km/h)', 8, (e) => (W(e) ? num(W(e).gustMax, 0) : null)],
    ['Nuvolosità (%)', 8, (e) => (W(e) ? num(W(e).cloudMean, 0) : null)],
    ['Ore di sole', 7, (e) => (W(e) ? num(W(e).sunshineH) : null)],
    ['PM2.5 (µg/m³)', 8, (e) => (W(e) ? num(W(e).pm25, 0) : null)],
    ['Pollini max (granuli/m³)', 9, (e) => (W(e) ? num(W(e).pollenMax, 0) : null)],
    ['Polline principale', 12, (e) => (W(e) ? W(e).pollenType || '' : '')],
  ];
}

function header(sheet, titles, height = 42) {
  return sheet.addRow(titles.map((t) => ({ v: t, s: S.header })), { height });
}

function addDiary(wb, entries, dayMap, cfg) {
  const cols = diaryColumns(cfg, entries);
  const sh = wb.addSheet('Diario', { colWidths: cols.map((c) => c[1]), freeze: { row: 1, col: 1 }, tabColor: '5A3D8F' });
  header(sh, cols.map((c) => c[0]));
  for (const e of entries) {
    const d = dayMap.get(e.date) || null;
    sh.addRow(cols.map(([, , get]) => {
      const v = get(e, d);
      return v === '' ? null : v;
    }));
  }
  const last = Math.max(2, entries.length + 1);
  sh.setAutoFilter(`A1:${colName(cols.length - 1)}${last}`);
  const intensityCol = colName(cols.findIndex((c) => c[0].startsWith('Intensità')));
  sh.addColorScale(`${intensityCol}2:${intensityCol}${last}`, 1, 10, 'FBE3D6', 'B4441B');
  return sh;
}

// Colonne del foglio "Dati analisi" (formato 0/1 e numeri): solo i fattori con almeno un dato
function dataColumns(dataset) {
  const days = dataset.days;
  const factors = dataset.factorDefs.filter((f) => days.some((d) => f.get(d) != null));
  const numerics = dataset.numericDefs.filter((v) => days.some((d) => v.get(d) != null));
  return [
    { key: 'date', header: 'Data', width: 11, get: (d) => ({ v: dateSerial(d.date), s: S.date }) },
    { key: 'month', header: 'Mese (AAAAMM)', width: 9, get: (d) => Number(d.month.replace('-', '')) },
    { key: 'dow', header: 'Giorno della settimana (1 = lunedì)', width: 10, get: (d) => d.dow + 1 },
    { key: 'sick', header: 'Attacco (0/1)', width: 8, get: (d) => (d.sick ? 1 : 0) },
    { key: 'onset', header: 'Esordio di un attacco (0/1)', width: 9, get: (d) => (d.onset ? 1 : 0) },
    { key: 'included', header: 'Incluso nell’analisi dei fattori (0/1)', width: 10, get: (d) => (d.included ? 1 : 0) },
    { key: 'aura', header: 'Aura (0/1)', width: 7, get: (d) => (d.aura ? 1 : 0) },
    { key: 'headache', header: 'Cefalea (0/1)', width: 8, get: (d) => (d.headache ? 1 : 0) },
    { key: 'onlyAura', header: 'Solo aura (0/1)', width: 7, get: (d) => (d.type === 'aura' ? 1 : 0) },
    { key: 'onlyHead', header: 'Solo cefalea (0/1)', width: 8, get: (d) => (d.type === 'cefalea' || d.type === 'nd' ? 1 : 0) },
    { key: 'both', header: 'Aura e cefalea (0/1)', width: 8, get: (d) => (d.type === 'entrambe' ? 1 : 0) },
    { key: 'intensity', header: 'Intensità (1-10)', width: 8, get: (d) => d.intensity },
    { key: 'medDay', header: 'Farmaci sintomatici (0/1)', width: 9, get: (d) => ([...d.medClasses].some((c) => c !== 'antiemetico') ? 1 : 0) },
    { key: 'triptan', header: 'Triptani (0/1)', width: 8, get: (d) => (d.medClasses.has('triptano') ? 1 : 0) },
    { key: 'cycleDay', header: 'Giorno del ciclo', width: 8, get: (d) => d.cycle.day },
    { key: 'rel', header: 'Giorno rispetto alle mestruazioni (−7…+10)', width: 11, get: (d) => d.cycle.rel },
    ...factors.map((f) => ({ key: `f_${f.id}`, header: f.label, width: 11, get: (d) => f.get(d), factor: f })),
    ...numerics.map((v) => ({ key: `n_${v.id}`, header: v.unit ? `${v.label} (${v.unit})` : v.label, width: 10, get: (d) => num(v.get(d), Math.max(1, v.digits)) })),
  ];
}

function addData(wb, days, cols) {
  const sh = wb.addSheet('Dati analisi', { colWidths: cols.map((c) => c.width), freeze: { row: 1, col: 1 } });
  header(sh, cols.map((c) => c.header), 66);
  for (const d of days) sh.addRow(cols.map((c) => c.get(d)));
  sh.setAutoFilter(`A1:${colName(cols.length - 1)}${Math.max(2, days.length + 1)}`);
  const letter = {};
  cols.forEach((c, i) => { letter[c.key] = colName(i); });
  return { sheet: sh, letter, cols };
}

function addTriggers(wb, an, data) {
  const DA = quoteSheet('Dati analisi');
  const col = (k) => `${DA}!$${data.letter[k]}:$${data.letter[k]}`;
  const INC = col('included');
  const ONS = col('onset');
  const sh = wb.addSheet('Analisi trigger', {
    colWidths: [13, 44, 10, 10, 10, 10, 10, 10, 9, 10, 9, 9, 9, 28],
    freeze: { row: 5, col: 2 },
    tabColor: 'E0663A',
  });
  sh.addRow([{ v: 'Possibili fattori scatenanti (stesso giorno)', s: S.title }], { height: 22 });
  sh.addRow([{ v: 'Per ogni fattore si confronta la frequenza di esordio di un attacco nei giorni con il fattore e nei giorni senza. ' +
    'Rischio relativo > 1: più attacchi quando il fattore è presente. I giorni successivi di uno stesso attacco sono esclusi. ' +
    'Le colonne C–L sono formule sul foglio “Dati analisi”; p e Valutazione sono calcolate dall’app al momento dell’esportazione.', s: S.note }], { height: 54 });
  sh.merge('A2:N2');
  const ov = an.overview;
  sh.addRow([{ v: `Giorni registrati: ${ov.daysLogged}. Attacchi: ${ov.attacks}. Frequenza di base: ${an.baseline != null ? `${Math.round(an.baseline * 100)}% dei giorni` : 'n.d.'}.`, s: S.note }]);
  sh.merge('A3:N3');
  sh.addRow([]);
  header(sh, ['Gruppo', 'Fattore', 'Giorni con il fattore', 'Attacchi con il fattore', '% attacchi con il fattore',
    'Giorni senza il fattore', 'Attacchi senza il fattore', '% attacchi senza il fattore', 'Correzione (0,5 se una cella è 0)',
    'Rischio relativo', 'IC 95% inferiore', 'IC 95% superiore', 'p (test esatto di Fisher)', 'Valutazione'], 54);

  // Ordine dei fattori come nel catalogo (più facile da ritrovare); la valutazione permette di filtrare.
  const byId = new Map(an.triggers.map((t) => [t.id, t]));
  const triggers = data.factorIds.map((id) => byId.get(id)).filter(Boolean);
  triggers.forEach((t) => {
    const r = sh.rows.length + 1; // riga Excel (1-based) della riga che stiamo per aggiungere
    const F = col(`f_${t.id}`);
    const withN = t.a + t.b;
    const withoutN = t.c + t.d;
    const k = withN === 0 || withoutN === 0 ? '' : Math.min(t.a, t.b, t.c, t.d) === 0 ? 0.5 : 0;
    const rr = t.rr ? t.rr.rr : '';
    const strong = t.verdict === 'forte';
    sh.addRow([
      t.group,
      { v: t.label, s: strong ? S.strong : 0 },
      { f: `COUNTIFS(${F},1,${INC},1)`, v: withN, s: S.int },
      { f: `COUNTIFS(${F},1,${INC},1,${ONS},1)`, v: t.a, s: S.int },
      { f: `IF(C${r}>0,D${r}/C${r},"")`, v: withN ? t.a / withN : '', s: S.pct },
      { f: `COUNTIFS(${F},0,${INC},1)`, v: withoutN, s: S.int },
      { f: `COUNTIFS(${F},0,${INC},1,${ONS},1)`, v: t.c, s: S.int },
      { f: `IF(F${r}>0,G${r}/F${r},"")`, v: withoutN ? t.c / withoutN : '', s: S.pct },
      { f: `IF(OR(C${r}=0,F${r}=0),"",IF(MIN(D${r},C${r}-D${r},G${r},F${r}-G${r})=0,0.5,0))`, v: k, s: S.dec1 },
      { f: `IF(I${r}="","",((D${r}+I${r})/(C${r}+2*I${r}))/((G${r}+I${r})/(F${r}+2*I${r})))`, v: rr, s: S.dec2 },
      { f: `IF(J${r}="","",EXP(LN(J${r})-1.96*SQRT(1/(D${r}+I${r})-1/(C${r}+2*I${r})+1/(G${r}+I${r})-1/(F${r}+2*I${r}))))`, v: t.rr ? t.rr.lo : '', s: S.dec2 },
      { f: `IF(J${r}="","",EXP(LN(J${r})+1.96*SQRT(1/(D${r}+I${r})-1/(C${r}+2*I${r})+1/(G${r}+I${r})-1/(F${r}+2*I${r}))))`, v: t.rr ? t.rr.hi : '', s: S.dec2 },
      { v: withN && withoutN ? t.p : null, s: S.p3 },
      { v: VERDICT_LABEL[t.verdict], s: strong ? S.strong : t.verdict === 'possibile' ? S.warn : 0 },
    ]);
  });
  const lastRow = sh.rows.length;
  sh.setAutoFilter(`A5:N${lastRow}`);
  sh.addColorScale(`J6:J${lastRow}`, 0.5, 2, 'E2F0E6', 'F2B8A0');
  return sh;
}

function addLagTriggers(wb, an) {
  const sh = wb.addSheet('Trigger giorno prima', { colWidths: [13, 44, 10, 10, 10, 10, 10, 10, 10, 9, 9, 9, 28], freeze: { row: 4, col: 2 } });
  sh.addRow([{ v: 'Fattori presenti il giorno prima dell’attacco', s: S.title }], { height: 22 });
  sh.addRow([{ v: 'Come il foglio “Analisi trigger”, ma il fattore è quello registrato il giorno precedente (es. alcol la sera prima). ' +
    'Valori calcolati dall’app al momento dell’esportazione; servono due giorni consecutivi registrati.', s: S.note }], { height: 40 });
  sh.merge('A2:M2');
  sh.addRow([]);
  header(sh, ['Gruppo', 'Fattore (giorno prima)', 'Giorni con il fattore', 'Attacchi con il fattore', '% attacchi con il fattore',
    'Giorni senza il fattore', 'Attacchi senza il fattore', '% attacchi senza il fattore', 'Rischio relativo',
    'IC 95% inferiore', 'IC 95% superiore', 'p (test esatto di Fisher)', 'Valutazione'], 54);
  for (const t of an.lagTriggers.filter((x) => x.a + x.b + x.c + x.d > 0)) {
    const withN = t.a + t.b;
    const withoutN = t.c + t.d;
    sh.addRow([
      t.group,
      t.label,
      { v: withN, s: S.int },
      { v: t.a, s: S.int },
      { v: withN ? t.a / withN : null, s: S.pct },
      { v: withoutN, s: S.int },
      { v: t.c, s: S.int },
      { v: withoutN ? t.c / withoutN : null, s: S.pct },
      { v: t.rr ? t.rr.rr : null, s: S.dec2 },
      { v: t.rr ? t.rr.lo : null, s: S.dec2 },
      { v: t.rr ? t.rr.hi : null, s: S.dec2 },
      { v: withN && withoutN ? t.p : null, s: S.p3 },
      { v: VERDICT_LABEL[t.verdict], s: t.verdict === 'forte' ? S.strong : t.verdict === 'possibile' ? S.warn : 0 },
    ]);
  }
  sh.setAutoFilter(`A4:M${sh.rows.length}`);
}

function addMonthly(wb, an, data) {
  const DA = quoteSheet('Dati analisi');
  const col = (k) => `${DA}!$${data.letter[k]}:$${data.letter[k]}`;
  const M = col('month');
  const sh = wb.addSheet('Riepilogo mensile', { colWidths: [10, 16, 10, 10, 10, 9, 9, 9, 10, 10, 10, 10], freeze: { row: 4, col: 2 } });
  sh.addRow([{ v: 'Riepilogo mensile', s: S.title }], { height: 22 });
  sh.addRow([{ v: 'Formule sul foglio “Dati analisi”. “Giorni con attacco” conta tutti i giorni con sintomi (anche la continuazione dello stesso attacco); “Attacchi” conta solo gli esordi.', s: S.note }], { height: 30 });
  sh.merge('A2:L2');
  sh.addRow([]);
  header(sh, ['Mese (AAAAMM)', 'Mese', 'Giorni registrati', 'Giorni con attacco', 'Attacchi (esordi)', 'Solo aura', 'Solo cefalea',
    'Aura e cefalea', 'Intensità media', 'Giorni con farmaci', 'Giorni con triptani', '% giorni con attacco'], 42);
  for (const m of an.monthly) {
    const r = sh.rows.length + 1;
    const key = Number(m.month.replace('-', ''));
    const md = an.days.filter((d) => d.month === m.month);
    sh.addRow([
      key,
      monthLabel(m.month),
      { f: `COUNTIFS(${M},A${r})`, v: m.logged, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('sick')},1)`, v: m.sick, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('onset')},1)`, v: m.onsets, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('onlyAura')},1)`, v: m.aura, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('onlyHead')},1)`, v: m.cefalea, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('both')},1)`, v: m.entrambe, s: S.int },
      { f: `IFERROR(AVERAGEIFS(${col('intensity')},${M},A${r}),"")`, v: m.meanIntensity != null ? m.meanIntensity : '', s: S.dec1 },
      { f: `COUNTIFS(${M},A${r},${col('medDay')},1)`, v: m.medDays, s: S.int },
      { f: `COUNTIFS(${M},A${r},${col('triptan')},1)`, v: md.filter((d) => d.medClasses.has('triptano')).length, s: S.int },
      { f: `IF(C${r}>0,D${r}/C${r},"")`, v: m.logged ? m.sick / m.logged : '', s: S.pct },
    ]);
  }
}

function addCycle(wb, an) {
  const cy = an.cycle;
  const sh = wb.addSheet('Ciclo', { colWidths: [14, 12, 14, 16, 18], freeze: { row: 0, col: 0 } });
  sh.addRow([{ v: 'Emicrania e ciclo mestruale', s: S.title }], { height: 22 });
  sh.addRow([{ v: 'Finestra perimestruale: dai 2 giorni prima al 3° giorno delle mestruazioni (criteri ICHD-3). ' +
    'Un ciclo è “osservato” se almeno 3 dei 5 giorni della finestra sono registrati. Valori calcolati dall’app.', s: S.note }], { height: 40 });
  sh.merge('A2:E2');
  sh.addRow([]);
  sh.addRow([{ v: 'Cicli osservati', s: S.bold }, cy.observed]);
  sh.addRow([{ v: 'Cicli con attacco nella finestra', s: S.bold }, cy.withAttack]);
  sh.addRow([{ v: 'Attacchi nella finestra perimestruale', s: S.bold }, cy.onsetsInWindow, { v: `su ${cy.onsetsKnown} attacchi con ciclo noto`, s: S.note }]);
  const patternText = cy.pattern === 'pura'
    ? 'Schema compatibile con emicrania mestruale pura (da valutare con il neurologo)'
    : cy.pattern === 'correlata'
      ? 'Schema compatibile con emicrania correlata alle mestruazioni (da valutare con il neurologo)'
      : 'Schema mestruale non evidente o dati insufficienti (servono almeno 3 cicli osservati)';
  sh.addRow([{ v: 'Valutazione', s: S.bold }, { v: patternText, s: S.wrap }], { height: 30 });
  sh.merge(`B${sh.rows.length}:E${sh.rows.length}`);
  sh.addRow([]);
  header(sh, ['Inizio mestruazioni', 'Durata del ciclo (giorni)', 'Giorni registrati nella finestra', 'Attacco nella finestra', 'Attacchi in altri giorni del ciclo'], 42);
  for (const c of cy.cycles) {
    sh.addRow([{ v: dateSerial(c.start), s: S.date }, c.length, c.logged, c.observed ? (c.attack ? 'Sì' : 'No') : 'Dati insufficienti', c.outside]);
  }
  sh.addRow([]);
  header(sh, ['Giorno rispetto alle mestruazioni', 'Giorni registrati', 'Attacchi', '% attacchi', 'Nella finestra'], 30);
  for (const p of cy.positions) {
    sh.addRow([p.rel > 0 ? `+${p.rel}` : String(p.rel), p.n, p.onsets, { v: p.rate, s: S.pct }, p.window ? 'Sì' : '']);
  }
}

function addMeds(wb, an) {
  const sh = wb.addSheet('Farmaci', { colWidths: [26, 22, 11, 11, 11, 11, 11, 12] });
  sh.addRow([{ v: 'Farmaci sintomatici', s: S.title }], { height: 22 });
  sh.addRow([{ v: MOH_TEXT, s: S.note }], { height: 40 });
  sh.merge('A2:H2');
  sh.addRow([]);
  header(sh, ['Farmaco', 'Classe', 'Assunzioni', 'Nessun effetto', 'Parziale', 'Passato', 'Non indicato', '% con effetto'], 30);
  for (const d of an.meds.drugs) {
    const rated = d.nessuno + d.parziale + d.completo;
    const r = sh.rows.length + 1;
    sh.addRow([d.label, (C.MED_CLASSES[d.cls] || C.MED_CLASSES.altro).label, d.n, d.nessuno, d.parziale, d.completo, d.nd,
      { f: `IF(SUM(D${r}:F${r})>0,(E${r}+F${r})/SUM(D${r}:F${r}),"")`, v: rated ? (d.parziale + d.completo) / rated : '', s: S.pct }]);
  }
  sh.addRow([]);
  header(sh, ['Mese', 'Giorni con farmaci per il mal di testa', 'Giorni con triptani o combinati', 'Giorni con FANS o paracetamolo', 'Oltre la soglia'], 42);
  for (const m of an.meds.monthly) {
    sh.addRow([monthLabel(m.month), m.acuteDays, m.strongDays, m.simpleDays, m.overuse ? { v: 'Sì', s: S.warn } : 'No']);
  }
}

const MOH_TEXT = 'Soglie di attenzione per l’uso eccessivo di farmaci (ICHD-3): 10 o più giorni al mese con triptani o analgesici combinati, ' +
  '15 o più giorni con FANS o paracetamolo. Gli antinausea non sono conteggiati. Parlane con il medico se superi queste soglie.';

function addNumeric(wb, an) {
  const sh = wb.addSheet('Meteo e valori', { colWidths: [30, 12, 12, 12, 12, 12, 10, 10, 10] });
  sh.addRow([{ v: 'Valori medi nei giorni con e senza attacco', s: S.title }], { height: 22 });
  sh.addRow([{ v: 'Confronto tra i giorni di esordio di un attacco e i giorni senza attacco (test di Mann–Whitney). Valori calcolati dall’app.', s: S.note }], { height: 28 });
  sh.merge('A2:I2');
  sh.addRow([]);
  header(sh, ['Variabile', 'Media con attacco', 'Media senza attacco', 'Differenza', 'Mediana con attacco', 'Mediana senza attacco', 'Giorni con attacco', 'Giorni senza attacco', 'p'], 42);
  for (const v of an.numeric) {
    const r = sh.rows.length + 1;
    const fmt = v.digits === 0 ? S.int : S.dec1;
    sh.addRow([
      v.unit ? `${v.label} (${v.unit})` : v.label,
      { v: num(v.meanYes, 2), s: fmt },
      { v: num(v.meanNo, 2), s: fmt },
      { f: `IF(OR(B${r}="",C${r}=""),"",B${r}-C${r})`, v: v.meanYes != null && v.meanNo != null ? num(v.meanYes, 2) - num(v.meanNo, 2) : '', s: S.dec1 },
      { v: num(v.medianYes, 2), s: fmt },
      { v: num(v.medianNo, 2), s: fmt },
      v.nYes,
      v.nNo,
      { v: v.p, s: S.p3 },
    ]);
  }
}

function addLegend(wb) {
  const sh = wb.addSheet('Legenda', { colWidths: [26, 90] });
  sh.addRow([{ v: 'Come leggere questo file', s: S.title }], { height: 22 });
  sh.addRow([{ v: `Esportato il ${fmtNumeric(todayStr())} dall’app Diario emicrania. I dati sono quelli registrati sul telefono.`, s: S.note }]);
  sh.addRow([]);
  const rows = [
    ['Diario', 'Una riga per giornata registrata, con tutti i dettagli in forma leggibile. Il filtro automatico permette di selezionare, ad esempio, solo i giorni con attacco.'],
    ['Analisi trigger', 'Per ogni possibile fattore scatenante: frequenza di attacchi con e senza il fattore, rischio relativo con intervallo di confidenza al 95% e test esatto di Fisher. Le colonne di conteggio sono formule: se modifichi “Dati analisi” si aggiornano.'],
    ['Trigger giorno prima', 'Stessa analisi, ma considerando il fattore presente il giorno precedente (es. alcol o poco sonno la sera prima).'],
    ['Riepilogo mensile', 'Giorni con attacco, attacchi, tipo, intensità media e farmaci per mese (formule).'],
    ['Ciclo', 'Relazione tra attacchi e mestruazioni, ciclo per ciclo, secondo la finestra perimestruale dell’ICHD-3.'],
    ['Farmaci', 'Assunzioni ed efficacia per farmaco; giorni al mese con farmaci rispetto alle soglie di uso eccessivo.'],
    ['Meteo e valori', 'Medie di sonno, caffeina, stress e meteo nei giorni con e senza attacco.'],
    ['Dati analisi', 'Una riga per giornata, con ogni fattore codificato 1 (presente), 0 (assente) o vuoto (non registrato). È il foglio da usare per tabelle pivot o altre analisi.'],
    ['', ''],
    ['Esordio', 'Primo giorno di un attacco. Se un attacco continua il giorno dopo, il secondo giorno non è un nuovo esordio ed è escluso dall’analisi dei fattori (colonna “Incluso”).'],
    ['Rischio relativo (RR)', 'Frequenza di esordio con il fattore divisa per la frequenza senza. RR = 2 significa attacchi due volte più frequenti nei giorni con il fattore. Se una cella della tabella è 0 si aggiunge 0,5 a tutte le celle (correzione di Haldane–Anscombe).'],
    ['IC 95%', 'Intervallo di confidenza del rischio relativo. Se l’intero intervallo è sopra 1 l’associazione è più solida.'],
    ['p', 'Probabilità di osservare una differenza almeno così grande per puro caso (test esatto di Fisher). Analizzando molti fattori, qualche p < 0,05 può comparire per caso: conta di più che l’associazione si ripeta nel tempo.'],
    ['Valutazione', 'Associazione probabile: p < 0,05 e IC 95% sopra 1. Da tenere d’occhio: RR ≥ 1,5 e p < 0,25. Dati insufficienti: meno di 3 giorni con o senza il fattore, o meno di 2 attacchi.'],
    ['Finestra perimestruale', 'Dai 2 giorni prima al 3° giorno delle mestruazioni (il 1° giorno di flusso è il giorno 1; non esiste giorno 0).'],
    ['Ovulazione stimata', 'Tra 12 e 16 giorni prima delle mestruazioni successive (non calcolata se usi la pillola).'],
    ['Inizio mestruazioni', 'Primo giorno di flusso (leggero, medio o abbondante) senza flusso nei 10 giorni precedenti. Lo spotting non conta.'],
    ['Caffeina stimata', `Caffè ${C.CAFFEINE_MG.coffee} mg, tè ${C.CAFFEINE_MG.tea} mg, cola o energy drink ${C.CAFFEINE_MG.energy} mg.`],
    ['Meteo', 'Dati Open-Meteo per la posizione del giorno: medie giornaliere calcolate dai valori orari; la pressione è riportata al livello del mare; le variazioni sono rispetto alla media del giorno prima.'],
    ['', ''],
    ['Avvertenza', 'Questo diario aiuta a riconoscere possibili associazioni, non stabilisce cause né sostituisce il parere del medico. Porta il file al neurologo per discuterne.'],
  ];
  for (const [k, v] of rows) sh.addRow([{ v: k, s: S.bold }, { v, s: S.wrap }], { height: v.length > 110 ? 40 : undefined });
}

/** Costruisce il file Excel completo e restituisce i byte. */
export async function buildWorkbook(entries, settings) {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : 1));
  const dataset = buildDays(sorted, settings);
  const an = analyze(dataset, {});
  const dayMap = new Map(dataset.days.map((d) => [d.date, d]));
  const wb = new Workbook();
  addDiary(wb, sorted, dayMap, settings && settings.factors);
  // Il foglio dati viene creato per ultimo, ma le lettere delle colonne servono subito alle formule.
  const cols = dataColumns(dataset);
  const data = { letter: {}, factorIds: cols.filter((c) => c.factor).map((c) => c.factor.id) };
  cols.forEach((c, i) => { data.letter[c.key] = colName(i); });
  addTriggers(wb, an, data);
  addLagTriggers(wb, an);
  addMonthly(wb, an, data);
  addCycle(wb, an);
  addMeds(wb, an);
  addNumeric(wb, an);
  addData(wb, dataset.days, cols);
  addLegend(wb);
  return wb.toUint8Array();
}

export function exportFileName() {
  return `diario-emicrania-${todayStr()}.xlsx`;
}

/** Condivide (o scarica) un file: sul telefono apre il menu di condivisione. */
export async function shareOrDownload(bytes, fileName, mime) {
  const blob = new Blob([bytes], { type: mime });
  try {
    const file = new File([blob], fileName, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'aborted';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'downloaded';
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
