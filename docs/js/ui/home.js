// Schermata "Oggi": la domanda principale e lo stato della giornata.
import { html, useState } from '../vendor/preact-htm.js';
import { useStore, getEntry, state } from '../store.js';
import { todayStr, addDays, diffDays, fmtLong, WEEKDAYS_LETTER, weekdayIdx, parseDate, MONTHS } from '../dates.js';
import { saveNoSymptoms, attachWeather } from '../actions.js';
import { Icon } from './icons.js';
import { navigate, cx, Notice } from './common.js';
import { attackLines, factorsSummary, weatherSummary } from './summary.js';
import * as C from '../catalog.js';
import { isIOS, isStandalone } from '../reminder.js';

function questionFor(date) {
  const delta = diffDays(date, todayStr());
  if (delta === 0) return 'Oggi sei stata male?';
  if (delta === 1) return 'Ieri sei stata male?';
  const d = parseDate(date);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `Il ${d.getDate()} ${MONTHS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`} sei stata male?`;
}

export function dayTone(entry) {
  if (!entry || (entry.sick !== true && entry.sick !== false)) return { cls: '', style: '' };
  if (!entry.sick) return { cls: 'logged', style: '' };
  const h = entry.attack && entry.attack.headache ? entry.attack.headacheData : null;
  if (h && h.intensity != null) {
    // Nel calendario la rampa parte dal 3° gradino: anche un dolore lieve resta ben distinto da un giorno senza sintomi.
    const step = Math.round(3 + ((Math.min(10, Math.max(1, h.intensity)) - 1) * 7) / 9);
    return { cls: 'attack', style: `--cal-bg: var(--i${step}); --cal-ink: var(--i${step}-ink)` };
  }
  if (entry.attack && entry.attack.aura && !entry.attack.headache) return { cls: 'attack aura-only', style: '' };
  return { cls: 'attack', style: '--cal-bg: var(--i5); --cal-ink: var(--i5-ink)' };
}

export function DateBar({ date, onChange }) {
  const today = todayStr();
  const isToday = date === today;
  const label = isToday ? `Oggi, ${fmtLong(date)}` : diffDays(date, today) === 1 ? `Ieri, ${fmtLong(date)}` : fmtLong(date);
  return html`<div class="datebar">
    <button type="button" class="icon-btn" aria-label="Giorno precedente" onClick=${() => onChange(addDays(date, -1))}><${Icon} name="left" /></button>
    <label class="datebar-label">
      <span>${label}</span>
      <input type="date" value=${date} max=${today} aria-label="Scegli la data"
        onChange=${(e) => { if (e.currentTarget.value) onChange(e.currentTarget.value); }} />
    </label>
    <button type="button" class="icon-btn" aria-label="Giorno successivo" disabled=${isToday} onClick=${() => onChange(addDays(date, 1))}><${Icon} name="right" /></button>
  </div>`;
}

function WeekStrip({ selected, onSelect }) {
  const today = todayStr();
  const days = [];
  for (let i = 6; i >= 0; i--) days.push(addDays(today, -i));
  return html`<div class="week" role="list" aria-label="Ultimi 7 giorni">
    ${days.map((d) => {
      const e = getEntry(d);
      const tone = dayTone(e);
      const answered = e && (e.sick === true || e.sick === false);
      const status = !answered ? 'non registrato' : e.sick ? C.attackTypeLabel(e.attack).toLowerCase() : 'senza sintomi';
      return html`<button type="button" role="listitem" key=${d} aria-current=${d === selected ? 'date' : undefined}
        aria-label=${`${fmtLong(d)}: ${status}`} onClick=${() => onSelect(d)}>
        <span class="wd">${WEEKDAYS_LETTER[weekdayIdx(d)]}</span>
        <span class=${cx('dot', tone.cls)} style=${tone.style}>
          ${e && e.sick && e.attack && e.attack.aura ? html`<${Icon} name="spark" size=${12} class="dot-aura" />` : null}
          ${parseDate(d).getDate()}
        </span>
      </button>`;
    })}
  </div>`;
}

function Banners() {
  const st = state;
  const items = [];
  const [hideIos, setHideIos] = useState(() => { try { return localStorage.getItem('emicrania:nascondi-ios') === '1'; } catch (e) { return false; } });
  if (st.error) items.push(html`<${Notice} kind="danger">${st.error}<//>`);
  if (st.sync.user && (st.sync.expired || st.sync.status === 'error')) {
    items.push(html`<${Notice} kind="warn">${st.sync.expired ? 'Sessione scaduta: i dati non vengono sincronizzati.' : `Sincronizzazione non riuscita: ${st.sync.error}`}
      <a href="#/impostazioni/account">Apri le impostazioni</a><//>`);
  }
  if (st.push && st.push.changed) {
    items.push(html`<${Notice} kind="warn">Il promemoria serale va aggiornato.
      <a href="#/impostazioni/promemoria">Genera il nuovo codice</a><//>`);
  }
  const n = st.entries.size;
  const last = st.settings.lastBackupAt ? new Date(st.settings.lastBackupAt).getTime() : null;
  const first = st.settings.firstUseAt ? new Date(st.settings.firstUseAt).getTime() : Date.now();
  const days = (t) => (Date.now() - t) / 86400000;
  if (n >= 14 && ((last && days(last) > 30) || (!last && days(first) > 21))) {
    items.push(html`<${Notice} kind="info" icon="download">I dati sono salvati solo su questo telefono.
      <a href="#/impostazioni/dati">Fai una copia di sicurezza</a><//>`);
  }
  if (isIOS() && !isStandalone() && !hideIos) {
    items.push(html`<${Notice} kind="info" icon="share">
      Per usarla come un’app e ricevere il promemoria: tocca <b>Condividi</b> e poi <b>Aggiungi alla schermata Home</b>.
      <button type="button" class="link-btn" onClick=${() => { try { localStorage.setItem('emicrania:nascondi-ios', '1'); } catch (e) { /* */ } setHideIos(true); }}>Ho capito</button>
    <//>`);
  }
  return items.length ? html`<div class="banners">${items}</div>` : null;
}

function WeatherRow({ date, entry }) {
  const status = state.weatherStatus[date];
  const w = entry && entry.weather;
  let sub;
  if (status === 'loading') sub = 'Recupero il meteo…';
  else if (w) sub = weatherSummary(w);
  else if (status && status !== 'ok') {
    sub = html`Meteo non disponibile: ${status.toLowerCase()}. ${/posizione|permesso/i.test(status)
      ? html`<a href="#/impostazioni">Scegli una città nelle impostazioni</a>` : 'Riprova più tardi.'}`;
  }
  else if (!entry) sub = 'Verrà aggiunto quando registri la giornata';
  else sub = 'Non ancora recuperato';
  const canRetry = entry && status !== 'loading' && diffDays(date, todayStr()) >= 0;
  return html`<div class="row">
    <span class="row-icon"><${Icon} name="cloud" /></span>
    <span class="row-main">
      <span class="row-title">Meteo${w && w.place ? html`<span class="row-meta">${w.place}</span>` : null}</span>
      <span class="row-sub">${sub}</span>
    </span>
    ${canRetry ? html`<button type="button" class="icon-btn" aria-label="Aggiorna il meteo" onClick=${() => attachWeather(date, { force: true })}><${Icon} name="refresh" /></button>` : null}
  </div>`;
}

export function Home({ date: dateArg }) {
  useStore();
  const today = todayStr();
  const date = dateArg && dateArg <= today ? dateArg : today;
  const entry = getEntry(date);
  const answered = entry && (entry.sick === true || entry.sick === false);
  const setDate = (d) => navigate(d === today ? 'oggi' : `oggi/${d}`);
  const name = state.settings.name;

  const answerNo = async () => {
    await saveNoSymptoms(date);
  };

  let main;
  if (!answered) {
    main = html`<div class="ask">
      <h1 class="question">${questionFor(date)}</h1>
      <div class="answer">
        <button type="button" class="answer-btn yes" onClick=${() => navigate(`attacco/${date}`)}>
          <span><span class="label">Sì</span><span class="sub">Aura, cefalea o entrambe</span></span>
          <${Icon} name="right" size=${26} />
        </button>
        <button type="button" class="answer-btn no" onClick=${answerNo}>
          <span><span class="label">No</span><span class="sub">Giornata senza sintomi</span></span>
          <${Icon} name="check" size=${26} />
        </button>
      </div>
    </div>`;
  } else if (!entry.sick) {
    main = html`<div class="status-card calm">
      <div class="status-head"><${Icon} name="check" size=${28} /><h1 class="status-title">Nessun sintomo</h1></div>
      <p class="muted">Giornata registrata. Puoi aggiungere i fattori del giorno qui sotto.</p>
      <button type="button" class="btn btn-quiet" onClick=${() => navigate(`attacco/${date}`)}>In realtà sono stata male</button>
    </div>`;
  } else {
    const at = entry.attack || {};
    const tone = dayTone(entry);
    main = html`<div class="status-card attack-card">
      <div class="status-head">
        <span class=${cx('status-swatch', tone.cls)} style=${tone.style} aria-hidden="true">${at.aura ? html`<${Icon} name="spark" size=${16} />` : null}</span>
        <h1 class="status-title">${C.attackTypeLabel(at)}</h1>
      </div>
      <ul class="status-lines">${attackLines(at).map((l) => html`<li>${l}</li>`)}</ul>
      <button type="button" class="btn btn-quiet" onClick=${() => navigate(`attacco/${date}`)}><${Icon} name="edit" size=${18} /> Modifica attacco</button>
    </div>`;
  }

  return html`<div class="screen">
    <header class="topbar"><${DateBar} date=${date} onChange=${setDate} /></header>
    <main class="main" id="main">
      ${name ? html`<p class="greeting">Ciao ${name}</p>` : null}
      <${WeekStrip} selected=${date} onSelect=${setDate} />
      ${main}
      <section class="group">
        <h2 class="group-title">La giornata</h2>
        <div class="panel rows">
          <a class=${cx('row', answered && !entry.factors && 'row-attention')} href=${`#/fattori/${date}`}>
            <span class="row-icon"><${Icon} name="settings" /></span>
            <span class="row-main">
              <span class="row-title">Fattori del giorno</span>
              <span class="row-sub">${entry && entry.factors ? factorsSummary(entry.factors) : 'Ciclo, sonno, caffeina, stress, cibo e altro'}</span>
            </span>
            <span class=${cx('pill', entry && entry.factors ? 'pill-done' : 'pill-todo')}>${entry && entry.factors ? 'Fatto' : 'Da fare'}</span>
            <${Icon} name="right" class="chev" />
          </a>
          <${WeatherRow} date=${date} entry=${entry} />
        </div>
      </section>
      <${Banners} />
    </main>
  </div>`;
}
