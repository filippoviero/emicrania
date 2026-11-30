// Schermata "Analisi": panoramica, andamento, possibili fattori scatenanti, meteo, ciclo, sintomi e farmaci.
import { html, useState, useMemo } from '../vendor/preact-htm.js';
import { useStore, state, entriesSorted } from '../store.js';
import { todayStr, addDays, monthLabel, WEEKDAYS_LETTER, WEEKDAYS, fmtShort } from '../dates.js';
import { buildDays, analyze } from '../analysis.js';
import { VERDICT_LABEL } from '../stats.js';
import { buildWorkbook, exportFileName, shareOrDownload, XLSX_MIME } from '../export.js';
import { Icon } from './icons.js';
import { Notice, Segmented, fmtNum, fmtPct, signed } from './common.js';
import {
  StackedColumns, RateColumns, RankedBars, ForestStrip, ForestAxis, Legend, TableView, MiniSegments,
} from './charts.js';

const RANGES = [
  { id: '30', label: '30 giorni', days: 30 },
  { id: '90', label: '3 mesi', days: 91 },
  { id: '180', label: '6 mesi', days: 182 },
  { id: '365', label: '12 mesi', days: 365 },
  { id: 'all', label: 'Tutto', days: null },
];

const SERIES = [
  { key: 'aura', label: 'Solo aura', color: 'var(--aura)' },
  { key: 'cefalea', label: 'Solo cefalea', color: 'var(--cefalea)' },
  { key: 'entrambe', label: 'Aura e cefalea', color: 'var(--entrambe)' },
];

function Kpi({ value, unit, label }) {
  return html`<div class="kpi"><div class="kpi-value">${value}${unit ? html`<span class="kpi-unit">${unit}</span>` : null}</div><div class="kpi-label">${label}</div></div>`;
}

function VerdictBadge({ verdict }) {
  const icon = verdict === 'forte' ? 'alert' : verdict === 'possibile' ? 'info' : verdict === 'protettivo' ? 'check' : 'minus';
  return html`<span class=${`verdict verdict-${verdict}`}><${Icon} name=${icon} size=${14} />${VERDICT_LABEL[verdict]}</span>`;
}

function TriggerRow({ t }) {
  const emphasis = t.verdict === 'forte' || t.verdict === 'possibile';
  const withN = t.a + t.b;
  const withoutN = t.c + t.d;
  return html`<div class="forest-row">
    <span class="forest-label">${t.label}</span>
    <span class="forest-rr"><strong>${fmtNum(t.rr.rr, 1)}</strong>× <span class="small">(${fmtNum(t.rr.lo, 1)}–${fmtNum(t.rr.hi, 1)})</span></span>
    <${ForestStrip} rr=${t.rr.rr} lo=${t.rr.lo} hi=${t.rr.hi} emphasis=${emphasis} />
    <span class="forest-meta">Attacchi ${t.a} su ${withN} giorni con il fattore (${fmtPct(t.rateWith)}), ${t.c} su ${withoutN} senza (${fmtPct(t.rateWithout)}). p = ${fmtNum(t.p, 3)}</span>
    <${VerdictBadge} verdict=${t.verdict} />
  </div>`;
}

function Triggers({ an }) {
  const [mode, setMode] = useState('stesso');
  const [showAll, setShowAll] = useState(false);
  const list = mode === 'stesso' ? an.triggers : an.lagTriggers;
  const relevant = list.filter((t) => ['forte', 'possibile', 'protettivo'].includes(t.verdict));
  const neutral = list.filter((t) => t.verdict === 'nessuna');
  // I fattori mai registrati (es. pausa della pillola se non la usi) non vengono elencati.
  const insufficient = list.filter((t) => t.verdict === 'insufficienti' && t.a + t.b + t.c + t.d > 0);
  return html`<div>
    <${Segmented} label="Quando è presente il fattore" allowNone=${false} value=${mode}
      options=${[{ id: 'stesso', label: 'Lo stesso giorno' }, { id: 'prima', label: 'Il giorno prima' }]} onChange=${setMode} />
    <div class="card mt-s">
      ${relevant.length ? html`<div class="forest">${relevant.map((t) => html`<${TriggerRow} key=${t.id} t=${t} />`)}</div>`
        : html`<p class="empty">${list.some((t) => t.verdict !== 'insufficienti')
          ? 'Per ora nessun fattore mostra un’associazione con gli attacchi.'
          : 'Servono più giornate con i fattori compilati per confrontare giorni con e senza attacco.'}</p>`}
      ${relevant.length ? html`<${ForestAxis} />` : null}
      ${neutral.length ? html`<button type="button" class="link-btn mt-s" onClick=${() => setShowAll(!showAll)}>
        ${showAll ? 'Nascondi gli altri fattori' : `Mostra gli altri fattori analizzati (${neutral.length})`}</button>` : null}
      ${showAll && neutral.length ? html`<div class="forest mt-s">${neutral.map((t) => html`<${TriggerRow} key=${t.id} t=${t} />`)}</div>` : null}
      ${insufficient.length ? html`<details class="table-toggle">
        <summary>Dati insufficienti per ${insufficient.length} fattori</summary>
        <p class="small muted">${insufficient.map((t) => t.label).join(', ')}.</p>
      </details>` : null}
    </div>
  </div>`;
}

function NumericTable({ rows }) {
  const usable = rows.filter((r) => r.nYes >= 2 && r.nNo >= 2);
  if (!usable.length) return html`<p class="empty">Servono più giornate con meteo e fattori registrati.</p>`;
  return html`<table class="data-table">
    <thead><tr><th scope="col">Valore medio</th><th class="num" scope="col">Con attacco</th><th class="num" scope="col">Senza</th><th class="num" scope="col">p</th></tr></thead>
    <tbody>${usable.map((r) => html`<tr>
      <td>${r.label}${r.unit ? ` (${r.unit})` : ''}</td>
      <td class="num">${r.id === 'pDelta' || r.id === 'tDelta' ? signed(r.meanYes, r.digits) : fmtNum(r.meanYes, r.digits)}</td>
      <td class="num">${r.id === 'pDelta' || r.id === 'tDelta' ? signed(r.meanNo, r.digits) : fmtNum(r.meanNo, r.digits)}</td>
      <td class="num">${r.p != null ? fmtNum(r.p, 2) : '—'}</td>
    </tr>`)}</tbody>
  </table>`;
}

function BinCard({ bin, baseline, title, sub }) {
  return html`<div class="card">
    <h3 class="card-title">${title || bin.title}</h3>
    <p class="card-sub">${sub || 'Frequenza di attacco per fascia'}</p>
    ${bin.total >= 5 ? html`<${RateColumns} rows=${bin.rows} baseline=${baseline} label=${`${bin.title}: frequenza di attacco per fascia`} />
      <${TableView} columns=${[
        { label: 'Fascia', get: (r) => r.label },
        { label: 'Giorni', num: true, get: (r) => r.n },
        { label: 'Attacchi', num: true, get: (r) => r.onsets },
        { label: '%', num: true, get: (r) => fmtPct(r.rate) },
      ]} rows=${bin.rows} />`
      : html`<p class="empty">Ancora pochi dati (${bin.total} giorni).</p>`}
  </div>`;
}

function CycleCard({ cy, baseline }) {
  const rows = cy.positions.map((p) => ({ label: p.rel > 0 ? `${p.rel}` : `${p.rel}`.replace('-', '−'), title: p.rel > 0 ? `Giorno ${p.rel} delle mestruazioni` : `${-p.rel} ${p.rel === -1 ? 'giorno' : 'giorni'} prima delle mestruazioni`, n: p.n, onsets: p.onsets, rate: p.rate, band: p.window }));
  const total = cy.positions.reduce((s, p) => s + p.n, 0);
  let verdict = null;
  if (cy.pattern === 'pura') verdict = 'Gli attacchi compaiono quasi solo nella finestra perimestruale: schema compatibile con un’emicrania mestruale. Parlane con il neurologo.';
  else if (cy.pattern === 'correlata') verdict = 'In almeno 2 cicli su 3 c’è un attacco nella finestra perimestruale (oltre ad attacchi in altri giorni): schema compatibile con un’emicrania correlata alle mestruazioni.';
  return html`<div class="card">
    <h3 class="card-title">Attacchi rispetto alle mestruazioni</h3>
    <p class="card-sub">Giorni prima (−) e dopo l’inizio (1 = primo giorno). L’area evidenziata è la finestra da −2 a +3.</p>
    ${total >= 5 ? html`<${RateColumns} rows=${rows} baseline=${baseline} showN=${false} label="Frequenza di attacco per giorno del ciclo" />
      <${TableView} columns=${[
        { label: 'Giorno', get: (r) => r.label },
        { label: 'Giorni registrati', num: true, get: (r) => r.n },
        { label: 'Attacchi', num: true, get: (r) => r.onsets },
        { label: '%', num: true, get: (r) => fmtPct(r.rate) },
      ]} rows=${rows} />`
      : html`<p class="empty">Registra le mestruazioni nei fattori del giorno per vedere questo grafico.</p>`}
    <p class="small">${cy.observed
      ? `Cicli osservati: ${cy.observed}. Con un attacco nella finestra perimestruale: ${cy.withAttack}.`
      : 'Nessun ciclo completo osservato finora.'}
      ${cy.onsetsKnown ? ` ${cy.onsetsInWindow} attacchi su ${cy.onsetsKnown} sono iniziati nella finestra.` : ''}</p>
    ${verdict ? html`<${Notice} kind="info">${verdict}<//>` : null}
  </div>`;
}

function Symptoms({ sy }) {
  const [group, setGroup] = useState('aura');
  const auraTotal = sy.visual.total;
  const headTotal = sy.zones.total;
  const blocks = {
    aura: [
      ['Disturbi visivi', sy.visual, 'var(--aura)'],
      ['Campo visivo', sy.visualField, 'var(--aura)'],
      ['Sensibilità', sy.sensory, 'var(--aura)'],
      ['Sede dei sintomi sensitivi', sy.sensoryAreas, 'var(--aura)'],
      ['Movimento', sy.motor, 'var(--aura)'],
      ['Linguaggio', sy.language, 'var(--aura)'],
      ['Altri sintomi', sy.auraOther, 'var(--aura)'],
    ],
    cefalea: [
      ['Lato', sy.side, 'var(--cefalea)'],
      ['Zone', sy.zones, 'var(--cefalea)'],
      ['Tipo di dolore', sy.quality, 'var(--cefalea)'],
      ['Sintomi associati', sy.associated, 'var(--cefalea)'],
      ['Impatto', sy.impact, 'var(--cefalea)'],
    ],
    prima: [
      ['Prodromi', sy.prodrome, 'var(--accent)'],
      ['Quanto prima', sy.prodromeLead, 'var(--accent)'],
      ['Dopo l’attacco', sy.postdrome, 'var(--accent)'],
    ],
  };
  const totals = { aura: `${auraTotal} giorni con aura`, cefalea: `${headTotal} giorni con cefalea`, prima: `${sy.prodrome.total} attacchi` };
  return html`<div>
    <${Segmented} label="Gruppo di sintomi" allowNone=${false} value=${group} onChange=${setGroup}
      options=${[{ id: 'aura', label: 'Aura' }, { id: 'cefalea', label: 'Cefalea' }, { id: 'prima', label: 'Prima e dopo' }]} />
    <p class="small muted mt-s">Percentuali su ${totals[group]}.</p>
    ${blocks[group].filter(([, data]) => data.rows.length).map(([title, data, color]) => html`<div class="card">
      <h3 class="card-title">${title}</h3>
      <${RankedBars} rows=${data.rows} color=${color} total=${data.total} />
    </div>`)}
    ${blocks[group].every(([, data]) => !data.rows.length) ? html`<p class="empty">Ancora nessun dato.</p>` : null}
  </div>`;
}

function Meds({ meds }) {
  if (!meds.drugs.length) return html`<p class="empty">Nessun farmaco registrato nel periodo.</p>`;
  const effColors = { nessuno: 'var(--eff-1)', parziale: 'var(--eff-2)', completo: 'var(--eff-3)' };
  return html`<div>
    ${meds.overuseMonths.length ? html`<${Notice} kind="warn">
      In ${meds.overuseMonths.map((m) => monthLabel(m.month)).join(', ')} hai superato le soglie di uso frequente dei farmaci sintomatici
      (10 giorni al mese per triptani e combinati, 15 per antinfiammatori e paracetamolo). Parlane con il medico: l’uso eccessivo può favorire il mal di testa.
    <//>` : null}
    <div class="card mt-s">
      <${Legend} items=${[{ label: 'Nessun effetto', color: effColors.nessuno }, { label: 'Parziale', color: effColors.parziale }, { label: 'Passato', color: effColors.completo }]} />
      <div class="bars">
        ${meds.drugs.map((d) => {
          const rated = d.nessuno + d.parziale + d.completo;
          return html`<div key=${d.drug}>
            <div class="bar-row"><span class="bar-label">${d.label}</span>
              <span class="bar-value"><strong>${d.n}</strong> ${d.n === 1 ? 'volta' : 'volte'}${rated ? `, efficace ${fmtPct((d.parziale + d.completo) / rated)}` : ''}</span></div>
            <${MiniSegments} parts=${[
              { value: d.nessuno, color: effColors.nessuno, label: 'Nessun effetto' },
              { value: d.parziale, color: effColors.parziale, label: 'Parziale' },
              { value: d.completo, color: effColors.completo, label: 'Passato' },
            ]} />
          </div>`;
        })}
      </div>
    </div>
    <div class="card">
      <h3 class="card-title">Giorni con farmaci per mese</h3>
      <table class="data-table">
        <thead><tr><th scope="col">Mese</th><th class="num" scope="col">Giorni</th><th class="num" scope="col">Triptani, combinati</th><th class="num" scope="col">FANS, paracetamolo</th></tr></thead>
        <tbody>${meds.monthly.filter((m) => m.acuteDays > 0).map((m) => html`<tr>
          <td>${monthLabel(m.month, true)}${m.overuse ? html` <${Icon} name="alert" size=${14} class="lg-icon" label="oltre la soglia" />` : null}</td>
          <td class="num">${m.acuteDays}</td><td class="num">${m.strongDays}</td><td class="num">${m.simpleDays}</td></tr>`)}</tbody>
      </table>
    </div>
  </div>`;
}

export function AnalysisView() {
  useStore();
  const [rangeId, setRangeId] = useState('all');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const entries = entriesSorted();
  const dataset = useMemo(() => buildDays(entries, state.settings), [state.version]);
  const range = useMemo(() => {
    const r = RANGES.find((x) => x.id === rangeId);
    return r && r.days ? { from: addDays(todayStr(), -(r.days - 1)), to: todayStr() } : {};
  }, [rangeId]);
  const an = useMemo(() => analyze(dataset, range), [dataset, range]);
  const ov = an.overview;

  const exportXlsx = async () => {
    setBusy(true); setErr(null);
    try {
      const bytes = await buildWorkbook(entries, state.settings);
      await shareOrDownload(bytes, exportFileName(), XLSX_MIME);
    } catch (e) { setErr(`Esportazione non riuscita: ${e.message}`); } finally { setBusy(false); }
  };

  const monthly = an.monthly.map((m) => ({
    label: monthLabel(m.month, true).split(' ')[0],
    title: monthLabel(m.month),
    values: [m.aura, m.cefalea, m.entrambe],
    extra: `${m.logged} registrati`,
  }));
  const weekday = an.weekday.map((w) => ({ label: WEEKDAYS_LETTER[w.dow], title: WEEKDAYS[w.dow], n: w.n, onsets: w.onsets, rate: w.rate }));
  const onsetTotal = an.onsetTimes[0] ? an.onsetTimes[0].total : 0;

  return html`<div class="screen">
    <header class="topbar"><h1 class="topbar-title">Analisi</h1></header>
    <main class="main" id="main">
      <div class="filters" role="radiogroup" aria-label="Periodo">
        ${RANGES.map((r) => html`<button type="button" role="radio" aria-checked=${rangeId === r.id ? 'true' : 'false'}
          class=${`chip${rangeId === r.id ? ' is-on' : ''}`} onClick=${() => setRangeId(r.id)}>${r.label}</button>`)}
      </div>
      <nav class="jump" aria-label="Sezioni">
        <a href="#an-panoramica" onClick=${jump}>Panoramica</a><a href="#an-trigger" onClick=${jump}>Fattori</a>
        <a href="#an-meteo" onClick=${jump}>Meteo</a><a href="#an-abitudini" onClick=${jump}>Sonno e stress</a>
        <a href="#an-ciclo" onClick=${jump}>Ciclo</a><a href="#an-sintomi" onClick=${jump}>Sintomi</a>
        <a href="#an-farmaci" onClick=${jump}>Farmaci</a><a href="#an-quando" onClick=${jump}>Quando</a>
      </nav>

      ${!ov.daysLogged ? html`<div class="card mt"><p class="empty">Registra qualche giornata (anche quelle senza sintomi) e qui troverai l’analisi.</p></div>` : html`
      <section class="group" id="an-panoramica">
        <h2 class="group-title">Panoramica</h2>
        ${ov.daysLogged < 30 ? html`<${Notice} kind="info">Con meno di 30 giornate registrate i risultati sono solo indicativi. Registra ogni giorno, anche quelli senza sintomi.<//>` : null}
        <div class="kpis mt-s">
          <${Kpi} value=${fmtNum(ov.sickDaysPerMonth, 1)} label="Giorni con sintomi al mese" />
          <${Kpi} value=${ov.attacks} label=${`Attacchi in ${ov.daysLogged} giorni registrati`} />
          <${Kpi} value=${fmtPct(ov.auraShare)} label="Attacchi con aura" />
          <${Kpi} value=${fmtNum(ov.meanIntensity, 1)} unit=${ov.meanIntensity != null ? '/10' : ''} label="Intensità media del dolore" />
          <${Kpi} value=${fmtNum(ov.medianHeadacheH, 1)} unit=${ov.medianHeadacheH != null ? 'h' : ''} label="Durata tipica della cefalea" />
          <${Kpi} value=${fmtNum(ov.medianAuraMin, 0)} unit=${ov.medianAuraMin != null ? 'min' : ''} label="Durata tipica dell’aura" />
        </div>
        <p class="coverage">Dal ${fmtShort(ov.first, true)}: ${ov.daysLogged} giornate registrate su ${ov.spanDays} (${fmtPct(ov.coverage)}); fattori compilati in ${ov.daysWithFactors}, meteo in ${ov.daysWithWeather}.</p>
        ${ov.longAuraDays || ov.motorAuraDays ? html`<${Notice} kind="warn">
          ${ov.longAuraDays ? `${ov.longAuraDays} ${ov.longAuraDays === 1 ? 'aura è durata' : 'aure sono durate'} più di un’ora. ` : ''}
          ${ov.motorAuraDays ? `In ${ov.motorAuraDays} ${ov.motorAuraDays === 1 ? 'giorno' : 'giorni'} l’aura ha dato debolezza. ` : ''}Riferiscilo al neurologo.<//>` : null}
        <div class="export-cta mt">
          <button type="button" class="btn btn-primary btn-block" disabled=${busy} onClick=${exportXlsx}>
            <${Icon} name="file" size=${20} /> ${busy ? 'Preparo il file…' : 'Esporta tutto in Excel'}</button>
          ${err ? html`<${Notice} kind="danger">${err}<//>` : null}
        </div>
      </section>

      <section class="group">
        <h2 class="group-title">Andamento mensile</h2>
        <div class="card">
          <${Legend} items=${SERIES} />
          <${StackedColumns} data=${monthly} series=${SERIES} label="Giorni con sintomi per mese, per tipo di attacco" />
          <${TableView} columns=${[
            { label: 'Mese', get: (r) => r.title },
            ...SERIES.map((s, k) => ({ label: s.label, num: true, get: (r) => r.values[k] })),
            { label: 'Registrati', num: true, get: (r) => r.extra.split(' ')[0] },
          ]} rows=${monthly} />
        </div>
      </section>

      <section class="group" id="an-trigger">
        <h2 class="group-title">Possibili fattori scatenanti</h2>
        <p class="group-hint">Per ogni fattore: quante volte gli attacchi sono iniziati nei giorni in cui era presente rispetto ai giorni senza. Frequenza di base: ${fmtPct(an.baseline)} dei giorni.</p>
        <${Triggers} an=${an} />
        <details class="table-toggle howto">
          <summary>Come leggere questi risultati</summary>
          <p>Il numero (es. 2,1×) è il rischio relativo: quante volte più frequente è stato l’inizio di un attacco nei giorni con il fattore. Tra parentesi l’intervallo di confidenza al 95%.</p>
          <p>Il punto sulla riga mostra il valore; la linea è l’incertezza. Se tutta la linea è a destra dell’1, l’associazione è più solida.</p>
          <p>I giorni successivi dello stesso attacco non vengono contati, per non attribuire al fattore attacchi già iniziati.</p>
          <p>Con molti fattori analizzati qualche associazione può comparire per caso: conta di più quella che si ripete nei mesi. Un’associazione non prova una causa.</p>
        </details>
      </section>

      <section class="group" id="an-meteo">
        <h2 class="group-title">Meteo</h2>
        <${BinCard} bin=${an.bins.find((b) => b.id === 'pDelta')} baseline=${an.baseline} title="Variazione di pressione" sub="hPa rispetto al giorno prima, frequenza di attacco per fascia" />
        <${BinCard} bin=${an.bins.find((b) => b.id === 'rhMean')} baseline=${an.baseline} />
        <${BinCard} bin=${an.bins.find((b) => b.id === 'tMax')} baseline=${an.baseline} />
        <div class="card">
          <h3 class="card-title">Giorni con e senza attacco</h3>
          <p class="card-sub">Medie a confronto (test di Mann–Whitney)</p>
          <${NumericTable} rows=${an.numeric.filter((r) => r.group === 'Meteo')} />
        </div>
      </section>

      <section class="group" id="an-abitudini">
        <h2 class="group-title">Sonno, caffeina e stress</h2>
        <${BinCard} bin=${an.bins.find((b) => b.id === 'sleepH')} baseline=${an.baseline} />
        <${BinCard} bin=${an.bins.find((b) => b.id === 'caffeine')} baseline=${an.baseline} />
        <${BinCard} bin=${an.bins.find((b) => b.id === 'stress')} baseline=${an.baseline} />
        <div class="card">
          <h3 class="card-title">Giorni con e senza attacco</h3>
          <${NumericTable} rows=${an.numeric.filter((r) => r.group === 'Fattori')} />
        </div>
      </section>

      <section class="group" id="an-ciclo">
        <h2 class="group-title">Ciclo mestruale</h2>
        <${CycleCard} cy=${an.cycle} baseline=${an.baseline} />
      </section>

      <section class="group" id="an-sintomi">
        <h2 class="group-title">Sintomi più frequenti</h2>
        <${Symptoms} sy=${an.symptoms} />
      </section>

      <section class="group" id="an-farmaci">
        <h2 class="group-title">Farmaci</h2>
        <${Meds} meds=${an.meds} />
      </section>

      <section class="group" id="an-quando">
        <h2 class="group-title">Quando iniziano gli attacchi</h2>
        <div class="card">
          <h3 class="card-title">Giorno della settimana</h3>
          <p class="card-sub">Frequenza di attacco per giorno</p>
          <${RateColumns} rows=${weekday} baseline=${an.baseline} label="Frequenza di attacco per giorno della settimana" />
          <${TableView} columns=${[
            { label: 'Giorno', get: (r) => r.title },
            { label: 'Giorni', num: true, get: (r) => r.n },
            { label: 'Attacchi', num: true, get: (r) => r.onsets },
            { label: '%', num: true, get: (r) => fmtPct(r.rate) },
          ]} rows=${weekday} />
        </div>
        <div class="card">
          <h3 class="card-title">Ora di inizio</h3>
          ${onsetTotal ? html`<${RankedBars} rows=${an.onsetTimes.map((t) => ({ label: t.label, n: t.n, pct: t.n / onsetTotal }))} total=${onsetTotal} />`
            : html`<p class="empty">Indica l’ora di inizio negli attacchi per vedere questo dato.</p>`}
        </div>
      </section>
      `}
    </main>
  </div>`;
}

function jump(e) {
  e.preventDefault();
  const id = e.currentTarget.getAttribute('href').slice(1);
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

