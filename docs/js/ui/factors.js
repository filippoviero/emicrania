// Fattori del giorno: gruppi a fisarmonica (uno aperto alla volta) con riepilogo,
// controlli coerenti per tipo di voce e personalizzazione da parte di chi usa l'app.
import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { useStore, getEntry, entriesSorted, state, loadDraft, saveDraft, clearDraft, showToast } from '../store.js';
import { addDays, fmtLong, todayStr } from '../dates.js';
import { saveFactors } from '../actions.js';
import { cycleStatus } from '../analysis.js';
import {
  orderedGroups, groupItems, normalizeFactors, groupSummary, caffeineFromValues, visibleItemIds,
} from '../factors.js';
import { Icon } from './icons.js';
import { navigate, cx, ChipGroup, Stepper, Scale, Notice, stressColor } from './common.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

function emptyFactors(groups) {
  const values = {};
  groups.forEach((g) => g.items.forEach((it) => { if (it.initial != null) values[it.id] = it.initial; }));
  return { v: 2, values, flags: [], asked: [], notes: '' };
}

function scaleWord(v) {
  if (v <= 2) return 'quasi nullo';
  if (v <= 4) return 'lieve';
  if (v <= 6) return 'moderato';
  if (v <= 8) return 'alto';
  return 'molto alto';
}

/** Una voce con valore (scelta, quantità, ore, livello). */
function ValueItem({ item, value, onChange }) {
  if (item.kind === 'choice') {
    return html`<div class="fitem">
      <div class="fitem-label">${item.label}</div>
      <${ChipGroup} multi=${false} label=${item.label} options=${item.options} value=${value} onChange=${onChange} />
    </div>`;
  }
  if (item.kind === 'scale') {
    return html`<div class="fitem">
      <div class="fitem-label">${item.label}</div>
      <${Scale} label=${item.label} min=${item.min ?? 0} max=${item.max ?? 10} value=${value} onChange=${onChange}
        colorFor=${stressColor} describe=${(v) => `${v} su 10: ${scaleWord(v)}`} />
    </div>`;
  }
  // count, hours
  return html`<div class="fitem fitem-row">
    <div class="fitem-label">${item.label}${item.unit && item.kind === 'count' ? html`<span class="fitem-unit">${item.unit}</span>` : null}</div>
    <${Stepper} label=${item.label} value=${value} onChange=${onChange} step=${item.step || 1} min=${item.min || 0} max=${item.max || 99}
      startAt=${item.start} unit=${item.kind === 'hours' ? ' h' : ''} />
  </div>`;
}

/** Contenuto di un gruppo: voci con valore, poi le voci sì/no come chip, divise per sottogruppo. */
function GroupBody({ group, fx, setValue, toggleFlag }) {
  const blocks = [];
  let run = null;
  const flush = () => { if (run) { blocks.push(run); run = null; } };
  let lastSub = null;
  for (const it of group.items) {
    if (it.showIf && !it.showIf(fx)) continue;
    if (it.sub && it.sub !== lastSub) {
      flush();
      blocks.push({ type: 'sub', label: it.sub });
      lastSub = it.sub;
    }
    if (it.kind === 'flag') {
      if (!run) run = { type: 'flags', items: [] };
      run.items.push(it);
    } else {
      flush();
      blocks.push({ type: 'value', item: it });
    }
  }
  flush();
  const onlyFlags = group.items.every((it) => it.kind === 'flag');
  return html`<div class="fgroup-body">
    ${onlyFlags ? html`<p class="fgroup-hint">Segna solo ciò che c’è stato oggi.</p>` : null}
    ${blocks.map((b, i) => {
      if (b.type === 'sub') return html`<h3 class="fsub" key=${`s${i}`}>${b.label}</h3>`;
      if (b.type === 'value') {
        return html`<${ValueItem} key=${b.item.id} item=${b.item} value=${fx.values[b.item.id] ?? null} onChange=${(v) => setValue(b.item.id, v)} />`;
      }
      const prev = blocks[i - 1];
      const caption = !onlyFlags && !(prev && prev.type === 'sub') ? 'Segna se vale per oggi' : null;
      return html`<div class="fitem" key=${`f${i}`}>
        ${caption ? html`<div class="fitem-label">${caption}</div>` : null}
        <div class="chips">${b.items.map((it) => {
          const on = fx.flags.includes(it.id);
          return html`<button type="button" key=${it.id} class=${cx('chip', on && 'is-on')} aria-pressed=${on ? 'true' : 'false'} onClick=${() => toggleFlag(it.id)}>
            ${on ? html`<${Icon} name="check" size=${16} />` : null}<span>${it.label}${it.hint ? html`<span class="chip-hint">${it.hint}</span>` : null}</span>
          </button>`;
        })}</div>
      </div>`;
    })}
  </div>`;
}

export function FactorsForm({ date }) {
  useStore();
  const cfg = state.settings.factors;
  const groups = orderedGroups(cfg)
    .map((g) => ({ ...g, items: groupItems(g.id, cfg, { visibleOnly: true }) }))
    .filter((g) => g.items.length);
  const existing = getEntry(date);
  const yesterday = getEntry(addDays(date, -1));
  const [fx, setFx] = useState(() => {
    const draft = loadDraft('fattori', date);
    if (draft && draft.v === 2) return draft;
    if (existing && existing.factors) return normalizeFactors(existing.factors);
    return emptyFactors(groups);
  });
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(groups.length ? groups[0].id : null);
  useEffect(() => { if (dirty) saveDraft('fattori', date, fx); }, [fx, dirty]);
  useEffect(() => {
    if (!openId) return;
    const el = document.getElementById(`fg-${openId}`);
    if (el && el.getBoundingClientRect().top < 70) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [openId]);

  const update = (fn) => { setFx((x) => fn(clone(x))); setDirty(true); setError(null); };
  const setValue = (id, v) => update((x) => { if (v == null) delete x.values[id]; else x.values[id] = v; return x; });
  const toggleFlag = (id) => update((x) => {
    x.flags = x.flags.includes(id) ? x.flags.filter((f) => f !== id) : [...x.flags, id];
    return x;
  });

  const back = () => {
    if (dirty && !window.confirm('Uscire senza salvare? Le risposte restano come bozza su questo telefono.')) return;
    navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
  };
  const save = async () => {
    try {
      const data = clone(fx);
      data.asked = [...new Set([...(data.asked || []), ...visibleItemIds(cfg)])];
      if (!data.flags.some((f) => f.startsWith('alcol_'))) delete data.values.alcoholUnits;
      data.notes = (data.notes || '').trim();
      await saveFactors(date, data);
      clearDraft('fattori', date);
      showToast('Fattori salvati');
      navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
    } catch (e) {
      setError(`Salvataggio non riuscito: ${e.message}`);
    }
  };
  const copyYesterday = () => {
    const y = normalizeFactors(yesterday.factors);
    update((x) => ({ ...x, values: { ...y.values }, flags: [...y.flags] }));
  };

  const cyc = cycleStatus(entriesSorted(), date, state.settings);
  const mg = caffeineFromValues(fx.values);
  const untouched = !dirty && !(existing && existing.factors);

  return html`<div class="wizard">
    <header class="wizard-top">
      <div class="wizard-bar bar3">
        <button type="button" class="icon-btn" aria-label="Indietro" onClick=${back}><${Icon} name="left" /></button>
        <div class="wizard-step"><span class="wizard-section">Fattori del giorno</span><span class="wizard-count">${fmtLong(date)}</span></div>
        <a class="text-btn" href=${`#/personalizza/${date}`}><${Icon} name="settings" size=${18} />Personalizza</a>
      </div>
    </header>
    <main class="wizard-body" id="main">
      ${untouched && yesterday && yesterday.factors ? html`<button type="button" class="btn btn-quiet btn-block mb" onClick=${copyYesterday}>
        <${Icon} name="copy" size=${18} /> Parti dai valori di ieri</button>` : null}
      ${!groups.length ? html`<${Notice} kind="info">Non c’è nessun fattore da compilare. <a href=${`#/personalizza/${date}`}>Scegli cosa registrare</a><//>` : null}

      <div class="fgroups">
        ${groups.map((g, i) => {
          const open = openId === g.id;
          const summary = groupSummary(g.items, fx);
          const hasValues = g.items.some((it) => it.kind !== 'flag');
          const next = groups[i + 1];
          let extra = null;
          if (g.id === 'ciclo' && cyc) extra = `Giorno ${cyc.day} del ciclo${cyc.nextIn > 0 ? `, prossime mestruazioni tra circa ${cyc.nextIn} giorni` : ''}.`;
          if (g.id === 'cibo' && mg != null) extra = `Caffeina stimata: circa ${mg} mg.`;
          return html`<section class=${cx('fgroup', open && 'is-open', summary && 'has-data')} id=${`fg-${g.id}`} key=${g.id}>
            <button type="button" class="fgroup-head" aria-expanded=${open ? 'true' : 'false'} aria-controls=${`fgb-${g.id}`}
              onClick=${() => setOpenId(open ? null : g.id)}>
              <span class="fgroup-icon" aria-hidden="true"><${Icon} name=${g.icon} size=${22} /></span>
              <span class="fgroup-text">
                <span class="fgroup-title">${g.label}</span>
                <span class="fgroup-sum">${summary || (hasValues ? 'Da compilare' : 'Niente da segnalare')}</span>
              </span>
              ${summary ? html`<span class="fgroup-done" aria-label="compilato"><${Icon} name="check" size=${16} /></span>` : null}
              <${Icon} name="down" size=${22} class="fgroup-chev" />
            </button>
            ${open ? html`<div id=${`fgb-${g.id}`}>
              <${GroupBody} group=${g} fx=${fx} setValue=${setValue} toggleFlag=${toggleFlag} />
              ${extra ? html`<p class="fgroup-extra">${extra}</p>` : null}
              <div class="fgroup-foot">
                <button type="button" class="btn btn-quiet btn-block" onClick=${() => setOpenId(next ? next.id : null)}>
                  ${next ? `Avanti: ${next.label}` : 'Chiudi'}</button>
              </div>
            </div>` : null}
          </section>`;
        })}
      </div>

      <section class="group">
        <h2 class="group-title">Note</h2>
        <textarea class="textarea" rows="3" placeholder="Qualcosa di diverso dal solito?" value=${fx.notes}
          onInput=${(e) => { const v = e.currentTarget.value; update((x) => { x.notes = v; return x; }); }}></textarea>
      </section>
      <p class="small muted">Il meteo (temperatura, umidità, pressione) viene aggiunto da solo al salvataggio.</p>
      ${error ? html`<${Notice} kind="danger">${error}<//>` : null}
    </main>
    <footer class="wizard-foot">
      <button type="button" class="btn" onClick=${back}>Annulla</button>
      <button type="button" class="btn btn-primary btn-grow" onClick=${save}>Salva fattori</button>
    </footer>
  </div>`;
}
