// Diario: calendario mensile e dettaglio della giornata.
import { html, useState } from '../vendor/preact-htm.js';
import { useStore, getEntry, deleteEntry, state, showToast } from '../store.js';
import { todayStr, parseDate, toDateStr, MONTHS, WEEKDAYS_SHORT, daysInMonth, fmtLong } from '../dates.js';
import * as C from '../catalog.js';
import { factorValue } from '../factors.js';
import { Icon } from './icons.js';
import { navigate, cx, Sheet } from './common.js';
import { dayTone } from './home.js';
import { attackLines, attackShort, factorsSummary, weatherSummary } from './summary.js';

function monthDays(year, month1) {
  const first = new Date(year, month1 - 1, 1, 12);
  const lead = (first.getDay() + 6) % 7; // lunedì = 0
  const n = daysInMonth(year, month1);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= n; d++) cells.push(toDateStr(new Date(year, month1 - 1, d, 12)));
  return cells;
}

function DayDetail({ date, onClose }) {
  const e = getEntry(date);
  const remove = async () => {
    if (!window.confirm('Eliminare tutti i dati di questa giornata?')) return;
    await deleteEntry(date);
    showToast('Giornata eliminata');
    onClose();
  };
  return html`<${Sheet} open=${!!date} onClose=${onClose} title=${date ? fmtLong(date) : ''}>
    ${!e ? html`<p class="muted">Nessun dato per questa giornata.</p>` : html`
      <div class="detail">
        ${e.sick === true ? html`<p class="detail-type">${C.attackTypeLabel(e.attack)}</p>
          <ul class="status-lines">${attackLines(e.attack).map((l) => html`<li>${l}</li>`)}</ul>`
        : e.sick === false ? html`<p class="detail-type">Nessun sintomo</p>` : html`<p class="detail-type">Risposta non indicata</p>`}
        ${e.attack && e.attack.notes ? html`<p class="detail-note">${e.attack.notes}</p>` : null}
        <dl class="detail-list">
          <dt>Fattori</dt><dd>${e.factors ? factorsSummary(e.factors) : 'Non compilati'}</dd>
          <dt>Meteo</dt><dd>${e.weather ? `${weatherSummary(e.weather)}${e.weather.place ? `, ${e.weather.place}` : ''}` : 'Non disponibile'}</dd>
        </dl>
      </div>`}
    <div class="sheet-actions">
      <button type="button" class="btn btn-primary btn-block" onClick=${() => navigate(date === todayStr() ? 'oggi' : `oggi/${date}`)}>Apri la giornata</button>
      ${e ? html`<button type="button" class="btn btn-quiet btn-block danger-text" onClick=${remove}><${Icon} name="trash" size=${18} /> Elimina giornata</button>` : null}
    </div>
  <//>`;
}

export function Diary() {
  useStore();
  const today = todayStr();
  const [ym, setYm] = useState(() => today.slice(0, 7));
  const [open, setOpen] = useState(null);
  const [y, m] = ym.split('-').map(Number);
  const cells = monthDays(y, m);
  const shift = (k) => {
    const d = new Date(y, m - 1 + k, 1, 12);
    setYm(toDateStr(d).slice(0, 7));
  };
  const monthEntries = [...state.entries.values()].filter((e) => e.date.startsWith(ym)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const logged = monthEntries.filter((e) => e.sick === true || e.sick === false);
  const sick = logged.filter((e) => e.sick);
  const canNext = ym < today.slice(0, 7);

  return html`<div class="screen">
    <header class="topbar"><h1 class="topbar-title">Diario</h1></header>
    <main class="main" id="main">
      <div class="cal-head">
        <button type="button" class="icon-btn" aria-label="Mese precedente" onClick=${() => shift(-1)}><${Icon} name="left" /></button>
        <h2 class="cal-title">${MONTHS[m - 1]} ${y}</h2>
        <button type="button" class="icon-btn" aria-label="Mese successivo" disabled=${!canNext} onClick=${() => shift(1)}><${Icon} name="right" /></button>
      </div>
      <div class="cal-grid" role="grid" aria-label=${`Calendario di ${MONTHS[m - 1]} ${y}`}>
        ${WEEKDAYS_SHORT.map((w) => html`<div class="cal-dow" role="columnheader">${w}</div>`)}
        ${cells.map((d, i) => {
          if (!d) return html`<div key=${`v${i}`} class="cal-empty"></div>`;
          const e = getEntry(d);
          const tone = dayTone(e);
          const future = d > today;
          const period = e && e.factors && C.isBleeding(factorValue(e.factors, 'flow'));
          const aura = e && e.sick && e.attack && e.attack.aura;
          const status = !e || (e.sick !== true && e.sick !== false) ? 'non registrato' : e.sick ? C.attackTypeLabel(e.attack).toLowerCase() : 'senza sintomi';
          return html`<button type="button" key=${d} role="gridcell" class=${cx('cal-day', tone.cls, d === today && 'today', period && 'has-period')} style=${tone.style}
            disabled=${future} aria-label=${`${fmtLong(d)}: ${status}${period ? ', mestruazioni' : ''}`} onClick=${() => setOpen(d)}>
            <span>${parseDate(d).getDate()}</span>
            ${aura ? html`<${Icon} name="spark" size=${11} class="cal-aura" />` : null}
            ${period ? html`<${Icon} name="drop" size=${11} class="cal-period" />` : null}
          </button>`;
        })}
      </div>
      <div class="cal-legend" aria-label="Legenda">
        <span><i class="lg lg-none"></i>Non registrato</span>
        <span><i class="lg lg-calm"></i>Senza sintomi</span>
        <span><i class="lg lg-ramp"></i>Cefalea (colore = intensità)</span>
        <span><i class="lg lg-aura"></i>Solo aura</span>
        <span><${Icon} name="spark" size=${13} class="lg-icon aura-ink" />Aura</span>
        <span><${Icon} name="drop" size=${13} class="lg-icon period-ink" />Mestruazioni</span>
      </div>
      <p class="cal-stats">${logged.length
        ? `${sick.length} ${sick.length === 1 ? 'giorno' : 'giorni'} con sintomi su ${logged.length} registrati`
        : 'Nessuna giornata registrata in questo mese'}</p>

      ${sick.length ? html`<section class="group">
        <h2 class="group-title">Giorni con sintomi</h2>
        <div class="panel rows">
          ${sick.map((e) => {
            const tone = dayTone(e);
            return html`<button type="button" class="row" key=${e.date} onClick=${() => setOpen(e.date)}>
              <span class=${cx('status-swatch', 'small', tone.cls)} style=${tone.style} aria-hidden="true">${e.attack && e.attack.aura ? html`<${Icon} name="spark" size=${12} />` : null}</span>
              <span class="row-main">
                <span class="row-title">${fmtLong(e.date)}</span>
                <span class="row-sub">${attackShort(e.attack)}</span>
              </span>
              <${Icon} name="right" class="chev" />
            </button>`;
          })}
        </div>
      </section>` : null}
    </main>
    <${DayDetail} date=${open} onClose=${() => setOpen(null)} />
  </div>`;
}
