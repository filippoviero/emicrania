// Impostazioni: promemoria, ciclo, posizione, aspetto, dati e informazioni.
import { html, useState, useEffect, useRef } from '../vendor/preact-htm.js';
import {
  useStore, state, updateSettings, entriesSorted, replaceAll, mergeEntries, wipeAll, showToast,
} from '../store.js';
import { todayStr, fmtLong, fmtNumeric } from '../dates.js';
import { searchCity, getGpsPosition } from '../weather.js';
import { backfillWeather } from '../actions.js';
import {
  pushSupport, enablePush, disablePush, testNotification, buildIcs, googleCalendarUrl, appUrl,
} from '../reminder.js';
import { buildWorkbook, exportFileName, shareOrDownload, XLSX_MIME } from '../export.js';
import { Icon } from './icons.js';
import { Section, Segmented, Stepper, Notice, Field, Sheet } from './common.js';
import { APP_VERSION, APP_DATE } from '../version.js';
import { AccountSection } from './account.js';

const DEFAULT_REPO = 'filippoviero/emicrania';
const HOURS = [19, 20, 21, 22, 23];

export function repoSlug() {
  const host = window.location.hostname;
  const m = host.match(/^([a-z0-9-]+)\.github\.io$/i);
  const seg = window.location.pathname.split('/').filter(Boolean)[0];
  if (m && seg) return `${m[1]}/${seg}`;
  return DEFAULT_REPO;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    return ok;
  }
}

function ReminderSection() {
  const sup = pushSupport();
  const hour = state.settings.reminderHour || 21;
  const push = state.push;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const slug = repoSlug();
  const secretUrl = `https://github.com/${slug}/settings/secrets/actions/new`;
  const actionsUrl = `https://github.com/${slug}/actions/workflows/promemoria.yml`;
  const hourMismatch = push && push.hour !== hour;

  const activate = async () => {
    setBusy(true); setErr(null); setMsg(null);
    try {
      await enablePush(hour);
      setMsg('Notifiche attivate. Ora copia il codice e salvalo su GitHub (passaggi qui sotto).');
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };
  const regenerate = async () => {
    setBusy(true); setErr(null);
    try {
      await enablePush(hour);
      setMsg('Nuovo codice generato: aggiorna il segreto PROMEMORIA su GitHub.');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const copy = async () => {
    const ok = await copyText(push.code);
    showToast(ok ? 'Codice copiato' : 'Copia non riuscita: tieni premuto sul codice per selezionarlo');
  };
  const test = async () => {
    setErr(null);
    try { await testNotification(); setMsg('Notifica di prova inviata a questo telefono.'); } catch (e) { setErr(e.message); }
  };
  const off = async () => {
    if (!window.confirm('Disattivare le notifiche su questo telefono? Ricordati di eliminare anche il segreto PROMEMORIA su GitHub.')) return;
    await disablePush();
    setMsg('Notifiche disattivate.');
  };
  const calendar = async () => {
    const ics = buildIcs(hour, appUrl());
    await shareOrDownload(new TextEncoder().encode(ics), 'promemoria-diario-emicrania.ics', 'text/calendar');
  };

  return html`<${Section} id="promemoria" title="Promemoria serale" hint="Una notifica ogni sera per ricordarti di compilare il diario.">
    <${Field} label="Orario">
      <${Segmented} label="Orario del promemoria" allowNone=${false} value=${hour}
        options=${HOURS.map((h) => ({ id: h, label: `${h}:00` }))} onChange=${(v) => updateSettings({ reminderHour: v })} />
    <//>

    ${!sup.supported || !sup.secure ? html`<${Notice} kind="info">
      ${sup.ios && !sup.standalone
        ? html`Su iPhone le notifiche funzionano solo dall’app installata: tocca <b>Condividi</b>, poi <b>Aggiungi alla schermata Home</b>, e apri l’app dall’icona.`
        : 'Questo browser non supporta le notifiche push. Puoi usare il promemoria nel calendario qui sotto.'}
    <//>` : !push ? html`
      <button type="button" class="btn btn-primary btn-block mt" disabled=${busy} onClick=${activate}><${Icon} name="bell" size=${20} /> ${busy ? 'Attivazione…' : 'Attiva le notifiche'}</button>
      <p class="field-hint mt-s">Il telefono ti chiederà il permesso di mostrare notifiche.</p>
    ` : html`
      ${push.changed ? html`<${Notice} kind="warn">L’iscrizione alle notifiche è cambiata: genera un nuovo codice e aggiorna il segreto su GitHub.<//>` : null}
      ${hourMismatch ? html`<${Notice} kind="warn">Hai cambiato orario: genera un nuovo codice e aggiorna il segreto su GitHub.<//>` : null}
      ${push.changed || hourMismatch ? html`<button type="button" class="btn btn-primary btn-block" disabled=${busy} onClick=${regenerate}>Genera un nuovo codice</button>` : null}
      <div class="code-box">
        <div class="code-head"><span class="small muted">Codice promemoria (${push.hour}:00)</span>
          <button type="button" class="btn btn-small" onClick=${copy}><${Icon} name="copy" size=${16} /> Copia</button></div>
        <code class="code">${push.code}</code>
      </div>
      <ol class="steps">
        <li>Tocca <b>Copia</b> qui sopra.</li>
        <li>Apri <a href=${secretUrl} target="_blank" rel="noopener">la pagina dei segreti del repository su GitHub</a>.</li>
        <li>Come <b>Name</b> scrivi <code>PROMEMORIA</code>, come <b>Secret</b> incolla il codice e salva.</li>
        <li>Per provare: <a href=${actionsUrl} target="_blank" rel="noopener">Actions → Promemoria serale</a> → <b>Run workflow</b>.</li>
      </ol>
      <div class="btn-row">
        <button type="button" class="btn" onClick=${test}><${Icon} name="bell" size=${18} /> Prova su questo telefono</button>
        <button type="button" class="btn btn-quiet" onClick=${off}>Disattiva</button>
      </div>
    `}
    ${msg ? html`<p class="ok-text mt-s">${msg}</p>` : null}
    ${err ? html`<${Notice} kind="danger">${err}<//>` : null}

    <details class="disclosure">
      <summary>Alternativa: promemoria nel calendario</summary>
      <p class="field-hint">Crea un evento che si ripete ogni giorno alle ${hour}:00 nel calendario del telefono, con avviso. Non serve configurare GitHub.</p>
      <div class="btn-row">
        <button type="button" class="btn" onClick=${calendar}><${Icon} name="calendarPlus" size=${18} /> File per il calendario</button>
        <a class="btn" href=${googleCalendarUrl(hour, appUrl())} target="_blank" rel="noopener"><${Icon} name="external" size=${18} /> Google Calendar</a>
      </div>
    </details>
  <//>`;
}

function CycleSection() {
  const s = state.settings;
  return html`<${Section} title="Ciclo mestruale">
    <${Field} label="Durata abituale del ciclo" hint="Usata finché non ci sono almeno due cicli registrati. Se usi la pillola, attiva la voce “Pausa della pillola” nei fattori del giorno.">
      <${Stepper} label="Durata del ciclo" value=${s.cycleLength} onChange=${(v) => updateSettings({ cycleLength: v })} min=${20} max=${45} unit=" giorni" />
    <//>
  <//>`;
}

function FactorsSection() {
  const cfg = state.settings.factors || {};
  const custom = (cfg.custom || []).length;
  return html`<${Section} title="Fattori del giorno" hint="Scegli cosa ti viene chiesto ogni giorno, in che ordine, e aggiungi fattori tuoi.">
    <div class="panel rows">
      <a class="row" href="#/personalizza">
        <span class="row-icon"><${Icon} name="settings" /></span>
        <span class="row-main"><span class="row-title">Personalizza i fattori</span>
          <span class="row-sub">${custom ? `${custom} ${custom === 1 ? 'fattore personale' : 'fattori personali'}` : 'Nessun fattore personale'}</span></span>
        <${Icon} name="right" class="chev" />
      </a>
    </div>
  <//>`;
}

function LocationSection() {
  const loc = state.settings.location || {};
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [progress, setProgress] = useState(null);
  const missing = [...state.entries.values()].filter((e) => !e.weather).length;

  const search = async (ev) => {
    if (ev) ev.preventDefault();
    if (q.trim().length < 2) return;
    setBusy(true); setErr(null);
    try { setResults(await searchCity(q.trim())); } catch (e) { setErr('Ricerca non riuscita. Controlla la connessione.'); } finally { setBusy(false); }
  };
  const choose = (r) => {
    updateSettings({ location: { ...loc, mode: 'manual', manual: { lat: r.lat, lon: r.lon, place: r.name } } });
    setResults(null); setQ('');
    showToast(`Città impostata: ${r.name}`);
  };
  const testGps = async () => {
    setBusy(true); setErr(null);
    try {
      const p = await getGpsPosition();
      await updateSettings({ location: { ...loc, mode: 'auto', last: { ...p, at: new Date().toISOString() } } });
      showToast('Posizione rilevata');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const backfill = async () => {
    setProgress({ done: 0, total: missing });
    const res = await backfillWeather((done, total) => setProgress({ done, total }));
    setProgress(null);
    showToast(`Meteo aggiunto a ${res.ok} giornate su ${res.total}`);
  };

  return html`<${Section} title="Posizione e meteo" hint="La posizione serve solo a scaricare il meteo. Resta sul telefono: a Open-Meteo arriva una posizione approssimata (circa 1 km), senza nome né altri dati, e non viene salvata nelle giornate.">
    <${Segmented} label="Origine della posizione" allowNone=${false} value=${loc.mode || 'auto'}
      options=${[{ id: 'auto', label: 'Posizione attuale' }, { id: 'manual', label: 'Città fissa' }]}
      onChange=${(v) => updateSettings({ location: { ...loc, mode: v } })} />
    ${loc.mode === 'manual' ? html`
      <p class="field-hint mt-s">${loc.manual ? `Città scelta: ${loc.manual.place}` : 'Cerca la tua città.'}</p>
      <form class="inline-row" onSubmit=${search}>
        <input class="input" type="search" placeholder="Es. Milano" value=${q} onInput=${(e) => setQ(e.currentTarget.value)} aria-label="Cerca città" />
        <button type="submit" class="btn" disabled=${busy}>Cerca</button>
      </form>
      ${results ? html`<div class="panel rows mt-s">${results.length ? results.map((r) => html`<button type="button" class="row" onClick=${() => choose(r)}>
        <span class="row-main"><span class="row-title">${r.name}</span><span class="row-sub">${r.detail}</span></span></button>`)
        : html`<p class="row muted">Nessun risultato</p>`}</div>` : null}
    ` : html`
      <p class="field-hint mt-s">${loc.last && loc.last.at ? `Ultimo rilevamento: ${fmtLong(loc.last.at.slice(0, 10), true)}.` : 'Al primo salvataggio il telefono chiederà il permesso di usare la posizione.'}
        Se preferisci che il GPS non venga mai usato, scegli “Città fissa”.</p>
      <button type="button" class="btn" disabled=${busy} onClick=${testGps}><${Icon} name="pin" size=${18} /> Rileva posizione ora</button>
    `}
    ${err ? html`<${Notice} kind="danger">${err}<//>` : null}
    ${missing ? html`<div class="mt">
      <button type="button" class="btn btn-block" disabled=${!!progress} onClick=${backfill}><${Icon} name="cloud" size=${18} />
        ${progress ? `Recupero ${progress.done} di ${progress.total}…` : `Aggiungi il meteo mancante (${missing} ${missing === 1 ? 'giornata' : 'giornate'})`}</button>
      <p class="field-hint mt-s">Usa la posizione attuale o la città scelta anche per i giorni passati.</p>
    </div>` : null}
  <//>`;
}

function AppearanceSection() {
  return html`<${Section} title="Aspetto">
    <${Segmented} label="Tema" allowNone=${false} value=${state.settings.theme}
      options=${[{ id: 'auto', label: 'Automatico' }, { id: 'light', label: 'Chiaro' }, { id: 'dark', label: 'Scuro' }]}
      onChange=${(v) => updateSettings({ theme: v })} />
    <p class="field-hint mt-s">Il tema scuro dà meno fastidio agli occhi durante un attacco.</p>
  <//>`;
}

function DataSection() {
  const entries = entriesSorted();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const logged = entries.filter((e) => e.sick === true || e.sick === false).length;

  const exportXlsx = async () => {
    setBusy('xlsx'); setErr(null);
    try {
      const bytes = await buildWorkbook(entries, state.settings);
      await shareOrDownload(bytes, exportFileName(), XLSX_MIME);
    } catch (e) { setErr(`Esportazione non riuscita: ${e.message}`); } finally { setBusy(null); }
  };
  const backup = async () => {
    setBusy('json'); setErr(null);
    try {
      // L'ultima posizione rilevata non viene inclusa nella copia.
      const settings = { ...state.settings, location: { ...state.settings.location, last: null } };
      const data = { app: 'diario-emicrania', version: 1, exportedAt: new Date().toISOString(), settings, entries };
      const bytes = new TextEncoder().encode(JSON.stringify(data, null, 1));
      const res = await shareOrDownload(bytes, `backup-diario-emicrania-${todayStr()}.json`, 'application/json');
      if (res !== 'aborted') await updateSettings({ lastBackupAt: new Date().toISOString() });
    } catch (e) { setErr(`Copia non riuscita: ${e.message}`); } finally { setBusy(null); }
  };
  const [pending, setPending] = useState(null);
  const restore = async (ev) => {
    const file = ev.currentTarget.files && ev.currentTarget.files[0];
    ev.currentTarget.value = '';
    if (!file) return;
    setErr(null);
    try {
      const data = JSON.parse(await file.text());
      if (!data || data.app !== 'diario-emicrania' || !Array.isArray(data.entries)) throw new Error('il file non è una copia del Diario emicrania');
      const valid = data.entries.filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).sort((a, b) => (a.date < b.date ? -1 : 1));
      const info = { entries: valid, settings: data.settings || null, custom: ((data.settings && data.settings.factors && data.settings.factors.custom) || []).length };
      if (entries.length === 0) await applyReplace(info);
      else setPending(info);
    } catch (e) {
      setErr(`Ripristino non riuscito: ${e.message}`);
    }
  };
  const applyReplace = async (info) => {
    await replaceAll(info.entries, info.settings ? { ...info.settings, firstUseAt: state.settings.firstUseAt } : null);
    setPending(null);
    showToast(`Ripristinate ${info.entries.length} giornate`);
  };
  const applyMerge = async (info) => {
    const n = await mergeEntries(info.entries);
    const k = await mergeFactorSettings(info.settings && info.settings.factors);
    setPending(null);
    showToast(`Aggiunte o aggiornate ${n} giornate${k ? `, ${k} fattori personali` : ''}`);
  };
  const wipe = async () => {
    if (!window.confirm(state.sync.user
      ? 'Eliminare TUTTE le giornate? Verranno cancellate anche dal tuo account e dagli altri dispositivi collegati.'
      : 'Eliminare TUTTE le giornate registrate da questo dispositivo?')) return;
    if (!window.confirm('Sei sicura? L’operazione non si può annullare. Fai prima una copia di sicurezza se vuoi conservarle.')) return;
    await wipeAll();
    showToast('Tutti i dati sono stati eliminati');
  };

  const synced = !!state.sync.user;
  return html`<${Section} id="dati" title="I tuoi dati" hint=${synced
    ? 'I dati sono su questo dispositivo e, cifrati, nel tuo account: ogni modifica arriva anche agli altri dispositivi collegati.'
    : 'Tutto resta salvato solo su questo dispositivo: telefono e computer hanno diari separati. Per averli uguali crea un account (qui sopra), oppure usa la copia di sicurezza e Ripristina sull’altro dispositivo.'}>
    <p class="data-stats">${logged} ${logged === 1 ? 'giornata registrata' : 'giornate registrate'}${entries.length ? `, dal ${fmtLong(entries[0].date, true)}` : ''}.
      ${state.settings.lastBackupAt ? ` Ultima copia: ${fmtLong(state.settings.lastBackupAt.slice(0, 10), true)}.` : ' Nessuna copia di sicurezza.'}</p>
    <button type="button" class="btn btn-primary btn-block" disabled=${!!busy || !entries.length} onClick=${exportXlsx}>
      <${Icon} name="file" size=${20} /> ${busy === 'xlsx' ? 'Preparo il file…' : 'Esporta in Excel'}</button>
    <div class="btn-row mt-s">
      <button type="button" class="btn" disabled=${!!busy || !entries.length} onClick=${backup}><${Icon} name="download" size=${18} /> Copia di sicurezza</button>
      <button type="button" class="btn" onClick=${() => fileRef.current && fileRef.current.click()}><${Icon} name="upload" size=${18} /> Ripristina</button>
      <input ref=${fileRef} type="file" accept="application/json,.json" class="sr-only" onChange=${restore} aria-label="Scegli il file di backup" />
    </div>
    <p class="field-hint mt-s">La copia di sicurezza (.json) serve per non perdere i dati se cambi telefono o cancelli i dati del browser: salvala su Drive, iCloud o inviala per email.</p>
    ${err ? html`<${Notice} kind="danger">${err}<//>` : null}
    <button type="button" class="btn btn-quiet btn-block danger-text mt" disabled=${!entries.length} onClick=${wipe}><${Icon} name="trash" size=${18} /> Elimina tutti i dati</button>
    ${pending ? html`<${Sheet} open=${true} onClose=${() => setPending(null)} title="Ripristina la copia">
      <p>La copia contiene ${pending.entries.length} ${pending.entries.length === 1 ? 'giornata' : 'giornate'}${pending.entries.length
        ? `, dal ${fmtNumeric(pending.entries[0].date)} al ${fmtNumeric(pending.entries[pending.entries.length - 1].date)}` : ''}${pending.custom
        ? ` e ${pending.custom} ${pending.custom === 1 ? 'fattore personale' : 'fattori personali'}` : ''}.</p>
      <p class="field-hint"><b>Unisci</b> aggiunge le giornate che mancano su questo dispositivo; per quelle presenti in entrambi tiene la versione modificata più di recente. Porta anche i fattori personali.</p>
      <div class="sheet-actions">
        <button type="button" class="btn btn-primary btn-block" onClick=${() => applyMerge(pending)}>Unisci a questo dispositivo</button>
        <button type="button" class="btn btn-quiet btn-block danger-text" onClick=${() => {
          if (window.confirm('Tutte le giornate e le impostazioni di questo dispositivo verranno sostituite da quelle della copia. Continuare?')) applyReplace(pending);
        }}>Sostituisci tutto con la copia</button>
      </div>
    <//>` : null}
  <//>`;
}

/** Porta i fattori personali di una copia: se qui non c'è ancora nessuna personalizzazione, la adotta tutta. */
async function mergeFactorSettings(bf) {
  if (!bf) return 0;
  const cur = state.settings.factors || {};
  const untouched = !Object.keys(cur.vis || {}).length && !(cur.custom || []).length
    && !Object.keys(cur.order || {}).length && !(cur.groupOrder || []).length;
  if (untouched) {
    await updateSettings({ factors: bf });
    return (bf.custom || []).length;
  }
  const have = new Set((cur.custom || []).map((c) => c.id));
  const add = (bf.custom || []).filter((c) => !have.has(c.id));
  if (!add.length) return 0;
  await updateSettings({
    factors: {
      ...cur,
      custom: [...(cur.custom || []), ...add],
      vis: { ...(cur.vis || {}), ...Object.fromEntries(add.map((c) => [c.id, true])) },
    },
  });
  return add.length;
}

function InfoSection() {
  return html`<${Section} title="Informazioni">
    <details class="disclosure">
      <summary>Quando rivolgersi subito al medico</summary>
      <ul class="plain-list">
        <li>Mal di testa improvviso e violentissimo, il peggiore della tua vita.</li>
        <li>Debolezza di un lato del corpo, difficoltà a parlare o confusione che non passano o sono nuove per te.</li>
        <li>Aura che dura più di un’ora, o sintomi diversi dal solito.</li>
        <li>Mal di testa con febbre, rigidità del collo o dopo un trauma.</li>
        <li>Cambiamento evidente nel tipo o nella frequenza degli attacchi.</li>
      </ul>
    </details>
    <details class="disclosure">
      <summary>Privacy</summary>
      <p class="field-hint">I dati restano nel telefono (archivio del browser): non esiste un server che li raccolga e chi apre l’app vede solo i propri.
        La posizione viene letta solo quando salvi una giornata, per il meteo: a Open-Meteo arriva una posizione approssimata (circa 1 km), senza nome, account o altri dati, e le coordinate non vengono conservate.
        Puoi togliere il permesso dalle impostazioni del telefono o usare una città fissa. Nessun tracciamento.</p>
    </details>
    <p class="field-hint">Questo diario aiuta a riconoscere possibili associazioni ma non sostituisce il parere del medico.</p>
    <div class="version-row">
      <span class="field-hint">Versione dell’app del ${fmtNumeric(APP_DATE)} (${APP_VERSION.slice(0, 7)})</span>
      <button type="button" class="btn btn-small" onClick=${() => window.dispatchEvent(new Event('emicrania:controlla'))}><${Icon} name="refresh" size=${16} /> Cerca aggiornamenti</button>
    </div>
  <//>`;
}

export function Settings({ section }) {
  useStore();
  const [name, setName] = useState(state.settings.name || '');
  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(section);
    if (el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 50);
  }, [section]);
  return html`<div class="screen">
    <header class="topbar"><h1 class="topbar-title">Impostazioni</h1></header>
    <main class="main" id="main">
      <${Section} title="Profilo">
        <label class="field-label" for="nome">Nome (per il saluto)</label>
        <input id="nome" class="input" type="text" autocomplete="given-name" value=${name}
          onInput=${(e) => setName(e.currentTarget.value)} onBlur=${() => updateSettings({ name: name.trim() })} placeholder="Facoltativo" />
      <//>
      <${AccountSection} />
      <${ReminderSection} />
      <${FactorsSection} />
      <${CycleSection} />
      <${LocationSection} />
      <${AppearanceSection} />
      <${DataSection} />
      <${InfoSection} />
    </main>
  </div>`;
}

