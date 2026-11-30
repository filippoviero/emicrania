// Questionario dell'attacco: tipo, aura, cefalea, prodromi, farmaci, dopo l'attacco, riepilogo.
import { html, useState, useEffect, useMemo } from '../vendor/preact-htm.js';
import { useStore, getEntry, loadDraft, saveDraft, clearDraft, showToast } from '../store.js';
import { addDays, fmtLong, todayStr, nowTimeStr } from '../dates.js';
import { saveAttack } from '../actions.js';
import * as C from '../catalog.js';
import { Icon } from './icons.js';
import {
  navigate, cx, ChipGroup, Segmented, Stepper, Switch, Scale, Field, Section, Notice, TimeInput, intensityColor,
} from './common.js';
import { HeadMap, HeadIcon } from './headmap.js';
import { attackLines } from './summary.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export function emptyAttack() {
  return {
    aura: false,
    headache: false,
    continuation: null,
    auraData: {
      visual: [], visualField: null, sensory: [], sensoryAreas: [], sensorySide: null, sensoryMarch: null,
      motor: [], motorSide: null, language: [], other: [], start: null, durationMin: null, gradual: null,
      succession: null, headacheAfter: null,
    },
    headacheData: {
      side: null, sideShift: false, zones: [], quality: [], intensity: null, associated: [], start: null,
      durationH: null, ongoing: false, impact: null,
    },
    prodrome: [],
    prodromeLead: null,
    postdrome: [],
    meds: [],
    notes: '',
  };
}

function fromSaved(attack) {
  const base = emptyAttack();
  const a = clone(attack);
  return {
    ...base,
    ...a,
    auraData: { ...base.auraData, ...(a.auraData || {}) },
    headacheData: { ...base.headacheData, ...(a.headacheData || {}) },
  };
}

function normalize(draft) {
  const a = clone(draft);
  if (!a.aura) a.auraData = null;
  if (!a.headache) a.headacheData = null;
  a.meds = (a.meds || []).filter((m) => m.drug);
  a.notes = (a.notes || '').trim();
  return a;
}

const STEP_TITLES = {
  tipo: 'Tipo',
  aura1: 'Aura',
  aura2: 'Aura',
  aura3: 'Aura',
  dolore1: 'Cefalea',
  dolore2: 'Cefalea',
  dolore3: 'Cefalea',
  prodromi: 'Prima dell’attacco',
  farmaci: 'Farmaci',
  dopo: 'Dopo l’attacco',
  riepilogo: 'Riepilogo',
};

function stepsFor(d) {
  const s = ['tipo'];
  if (d.aura) s.push('aura1', 'aura2', 'aura3');
  if (d.headache) s.push('dolore1', 'dolore2', 'dolore3');
  s.push('prodromi', 'farmaci', 'dopo', 'riepilogo');
  return s;
}

const DURATION_PRESETS = [5, 10, 15, 20, 30, 45, 60];

export function Wizard({ date }) {
  useStore();
  const existing = getEntry(date);
  const prev = getEntry(addDays(date, -1));
  const prevSick = !!(prev && prev.sick && prev.attack);
  const [resumed] = useState(() => !!loadDraft('attacco', date));
  const [draft, setDraft] = useState(() => {
    const saved = loadDraft('attacco', date);
    if (saved) return fromSaved(saved);
    if (existing && existing.sick && existing.attack) return fromSaved(existing.attack);
    return emptyAttack();
  });
  const [stepId, setStepId] = useState('tipo');
  const [error, setError] = useState(null);
  const [dirty, setDirty] = useState(false);
  const steps = useMemo(() => stepsFor(draft), [draft.aura, draft.headache]);
  const idx = Math.max(0, steps.indexOf(stepId));

  useEffect(() => { if (dirty) saveDraft('attacco', date, draft); }, [draft, dirty]);
  useEffect(() => { window.scrollTo(0, 0); }, [stepId]);

  const set = (patch) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); setError(null); };
  const setAura = (patch) => set({ auraData: { ...draft.auraData, ...patch } });
  const setHead = (patch) => set({ headacheData: { ...draft.headacheData, ...patch } });

  const exit = () => {
    if (dirty && !window.confirm('Uscire senza salvare? Le risposte restano come bozza su questo telefono.')) return;
    navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
  };
  const discardDraft = () => {
    clearDraft('attacco', date);
    setDirty(false);
    navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
  };

  const save = async () => {
    try {
      await saveAttack(date, normalize(draft));
      clearDraft('attacco', date);
      showToast('Attacco salvato');
      navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
    } catch (e) {
      setError(`Salvataggio non riuscito: ${e.message}`);
    }
  };

  const next = () => {
    if (stepId === 'tipo' && !draft.aura && !draft.headache) {
      setError('Scegli aura, cefalea o entrambe per continuare.');
      return;
    }
    if (idx >= steps.length - 1) save();
    else setStepId(steps[idx + 1]);
  };
  const back = () => {
    if (idx === 0) exit();
    else setStepId(steps[idx - 1]);
  };

  const copyYesterday = () => {
    const p = fromSaved(prev.attack);
    set({ ...p, meds: [], notes: '', continuation: true });
  };

  let body;
  const a = draft.auraData;
  const h = draft.headacheData;
  switch (stepId) {
    case 'tipo':
      body = html`
        <h1 class="h1">Che cosa hai avuto?</h1>
        <p class="lead">Puoi selezionarle entrambe.</p>
        <div class="type-cards">
          <button type="button" class=${cx('type-card', draft.aura && 'is-on')} aria-pressed=${draft.aura ? 'true' : 'false'}
            onClick=${() => set({ aura: !draft.aura })}>
            <span class="type-mark aura" aria-hidden="true"><${Icon} name="spark" size=${26} /></span>
            <span class="type-text"><span class="type-title">Aura</span>
            <span class="type-sub">Disturbi visivi, formicolii, difficoltà a parlare…</span></span>
            <span class="type-check" aria-hidden="true">${draft.aura ? html`<${Icon} name="check" size=${20} />` : null}</span>
          </button>
          <button type="button" class=${cx('type-card', draft.headache && 'is-on')} aria-pressed=${draft.headache ? 'true' : 'false'}
            onClick=${() => set({ headache: !draft.headache })}>
            <span class="type-mark cefalea" aria-hidden="true"><${HeadIcon} /></span>
            <span class="type-text"><span class="type-title">Cefalea</span>
            <span class="type-sub">Mal di testa</span></span>
            <span class="type-check" aria-hidden="true">${draft.headache ? html`<${Icon} name="check" size=${20} />` : null}</span>
          </button>
        </div>
        <p class="type-summary" aria-live="polite">${draft.aura && draft.headache ? 'Selezionate: aura e cefalea' : draft.aura ? 'Selezionata: aura' : draft.headache ? 'Selezionata: cefalea' : ''}</p>
        ${prevSick ? html`<${Section} title="Ieri avevi già un attacco">
          <${Segmented} label="Continuazione" value=${draft.continuation === true ? 'si' : draft.continuation === false ? 'no' : null}
            options=${[{ id: 'si', label: 'Continua da ieri' }, { id: 'no', label: 'È un attacco nuovo' }]}
            onChange=${(v) => set({ continuation: v === 'si' ? true : v === 'no' ? false : null })} />
          ${!draft.aura && !draft.headache ? html`<button type="button" class="btn btn-quiet btn-block mt" onClick=${copyYesterday}>
            <${Icon} name="copy" size=${18} /> Copia i sintomi di ieri</button>` : null}
        <//>` : null}
        ${resumed && !dirty ? html`<p class="small muted mt">Hai ripreso una bozza non salvata.
          <button type="button" class="link-btn" onClick=${discardDraft}>Scartala</button></p>` : null}`;
      break;

    case 'aura1':
      body = html`
        <h1 class="h1">Che cosa hai visto?</h1>
        <${Section} title="Disturbi visivi">
          <${ChipGroup} label="Disturbi visivi" options=${C.AURA_VISUAL} value=${a.visual} onChange=${(v) => setAura({ visual: v })} />
        <//>
        <${Section} title="In quale parte del campo visivo?" hint="Se chiudendo un occhio alla volta i disturbi restano, riguardano entrambi gli occhi.">
          <${ChipGroup} multi=${false} label="Campo visivo" options=${C.VISUAL_FIELD} value=${a.visualField} onChange=${(v) => setAura({ visualField: v })} />
        <//>`;
      break;

    case 'aura2':
      body = html`
        <h1 class="h1">Altri sintomi dell’aura</h1>
        <${Section} title="Sensibilità">
          <${ChipGroup} label="Sintomi sensitivi" options=${C.AURA_SENSORY} value=${a.sensory} onChange=${(v) => setAura({ sensory: v })} />
          ${a.sensory.length ? html`
            <${Field} label="Dove?"><${ChipGroup} label="Sede" options=${C.BODY_AREAS} value=${a.sensoryAreas} onChange=${(v) => setAura({ sensoryAreas: v })} /><//>
            <${Field} label="Da che lato?"><${Segmented} label="Lato" options=${C.SIDES} value=${a.sensorySide} onChange=${(v) => setAura({ sensorySide: v })} /><//>
            <${Field} label="Si è spostato piano piano (es. dalla mano al viso)?"><${Segmented} label="Progressione" options=${C.YES_NO_UNK} value=${a.sensoryMarch} onChange=${(v) => setAura({ sensoryMarch: v })} /><//>
          ` : null}
        <//>
        <${Section} title="Movimento">
          <${ChipGroup} label="Sintomi motori" options=${C.AURA_MOTOR} value=${a.motor} onChange=${(v) => setAura({ motor: v })} />
          ${a.motor.length ? html`
            <${Field} label="Da che lato?"><${Segmented} label="Lato" options=${C.SIDES} value=${a.motorSide} onChange=${(v) => setAura({ motorSide: v })} /><//>
            <${Notice} kind="warn">La debolezza durante l’aura va sempre riferita al neurologo, soprattutto se è la prima volta.<//>
          ` : null}
        <//>
        <${Section} title="Linguaggio">
          <${ChipGroup} label="Linguaggio" options=${C.AURA_LANGUAGE} value=${a.language} onChange=${(v) => setAura({ language: v })} />
        <//>
        <${Section} title="Altro">
          <${ChipGroup} label="Altri sintomi" options=${C.AURA_OTHER} value=${a.other} onChange=${(v) => setAura({ other: v })} />
        <//>`;
      break;

    case 'aura3':
      body = html`
        <h1 class="h1">Quando e per quanto?</h1>
        <${Section} title="Ora di inizio dell’aura">
          <div class="inline-row">
            <${TimeInput} label="Ora di inizio" value=${a.start} onChange=${(v) => setAura({ start: v })} />
            ${!a.start ? html`<button type="button" class="btn btn-quiet" onClick=${() => setAura({ start: nowTimeStr() })}>Adesso</button>` : null}
          </div>
        <//>
        <${Section} title="Durata (minuti)">
          <${Stepper} label="Durata dell’aura" value=${a.durationMin} onChange=${(v) => setAura({ durationMin: v })} step=${5} min=${0} max=${600} startAt=${20} unit=" min" />
          <div class="chips mt">${DURATION_PRESETS.map((m) => html`<button type="button" class=${cx('chip', 'chip-small', a.durationMin === m && 'is-on')}
            onClick=${() => setAura({ durationMin: m })}>${m} min</button>`)}</div>
          ${a.durationMin > 60 ? html`<${Notice} kind="warn">Un’aura che dura più di un’ora è da segnalare al medico.<//>` : null}
        <//>
        <${Section} title="I sintomi si sono sviluppati gradualmente, in 5 minuti o più?">
          <${Segmented} label="Sviluppo graduale" options=${C.YES_NO_UNK} value=${a.gradual} onChange=${(v) => setAura({ gradual: v })} />
        <//>
        <${Section} title="Sono comparsi uno dopo l’altro (es. prima visivi, poi formicolio)?">
          <${Segmented} label="Successione" options=${C.YES_NO_UNK} value=${a.succession} onChange=${(v) => setAura({ succession: v })} />
        <//>
        ${draft.headache ? html`<${Section} title="Quando è iniziato il mal di testa?">
          <${ChipGroup} multi=${false} label="Inizio della cefalea" options=${C.AURA_TO_HEADACHE} value=${a.headacheAfter} onChange=${(v) => setAura({ headacheAfter: v })} />
        <//>` : null}`;
      break;

    case 'dolore1': {
      const toggleZone = (id) => {
        const set2 = new Set(h.zones);
        if (set2.has(id)) set2.delete(id); else set2.add(id);
        setHead({ zones: C.HEAD_ZONES.map((z) => z.id).filter((z) => set2.has(z)) });
      };
      body = html`
        <h1 class="h1">Dove fa male?</h1>
        <${Section} title="Lato">
          <${Segmented} label="Lato del dolore" options=${C.SIDES} value=${h.side} onChange=${(v) => setHead({ side: v })} />
          <div class="mt-s"><${Switch} label="Ha cambiato lato durante l’attacco" checked=${h.sideShift} onChange=${(v) => setHead({ sideShift: v })} /></div>
        <//>
        <${Section} title="Zona" hint="Tocca la testa oppure le voci qui sotto.">
          <${HeadMap} zones=${h.zones} side=${h.side} onToggle=${toggleZone} />
          <${ChipGroup} label="Zone del dolore" options=${C.HEAD_ZONES} value=${h.zones} onChange=${(v) => setHead({ zones: v })} />
        <//>`;
      break;
    }

    case 'dolore2':
      body = html`
        <h1 class="h1">Com’è il dolore?</h1>
        <${Section} title="Intensità">
          <${Scale} label="Intensità del dolore" min=${1} max=${10} value=${h.intensity} onChange=${(v) => setHead({ intensity: v })}
            colorFor=${intensityColor} describe=${(v) => `${v} su 10: ${C.intensityWord(v)}`} />
        <//>
        <${Section} title="Tipo di dolore">
          <${ChipGroup} label="Tipo di dolore" options=${C.PAIN_QUALITY} value=${h.quality} onChange=${(v) => setHead({ quality: v })} />
        <//>
        <${Section} title="Sintomi associati">
          <${ChipGroup} label="Sintomi associati" options=${C.ASSOCIATED} value=${h.associated} onChange=${(v) => setHead({ associated: v })} />
        <//>`;
      break;

    case 'dolore3':
      body = html`
        <h1 class="h1">Quanto è durato?</h1>
        <${Section} title="Ora di inizio">
          <div class="inline-row">
            <${TimeInput} label="Ora di inizio della cefalea" value=${h.start} onChange=${(v) => setHead({ start: v })} />
            ${!h.start ? html`<button type="button" class="btn btn-quiet" onClick=${() => setHead({ start: nowTimeStr() })}>Adesso</button>` : null}
          </div>
        <//>
        <${Section} title="Durata (ore)">
          <${Stepper} label="Durata della cefalea" value=${h.durationH} onChange=${(v) => setHead({ durationH: v })} step=${0.5} min=${0} max=${96} startAt=${4} unit=" h" />
          <div class="mt-s"><${Switch} label="Ancora in corso" sub="Potrai aggiornare la durata più tardi" checked=${h.ongoing} onChange=${(v) => setHead({ ongoing: v })} /></div>
        <//>
        <${Section} title="Quanto ti ha limitato?">
          <${ChipGroup} multi=${false} label="Impatto" options=${C.IMPACT} value=${h.impact} onChange=${(v) => setHead({ impact: v })} />
        <//>`;
      break;

    case 'prodromi':
      body = html`
        <h1 class="h1">Nelle ore prima hai notato…</h1>
        <p class="lead">Segnali premonitori nelle ore o nel giorno che hanno preceduto l’attacco.</p>
        <${Section}>
          <${ChipGroup} label="Prodromi" options=${C.PRODROME} value=${draft.prodrome} onChange=${(v) => set({ prodrome: v })} />
        <//>
        ${draft.prodrome.length ? html`<${Section} title="Quanto tempo prima?">
          <${ChipGroup} multi=${false} label="Anticipo" options=${C.PRODROME_LEAD} value=${draft.prodromeLead} onChange=${(v) => set({ prodromeLead: v })} />
        <//>` : null}`;
      break;

    case 'farmaci':
      body = html`<${MedsStep} meds=${draft.meds} onChange=${(meds) => set({ meds })} />`;
      break;

    case 'dopo':
      body = html`
        <h1 class="h1">Dopo l’attacco</h1>
        <p class="lead">Come ti sei sentita una volta passato il dolore? Puoi completarlo anche domani.</p>
        <${Section}>
          <${ChipGroup} label="Postdromo" options=${C.POSTDROME} value=${draft.postdrome} onChange=${(v) => set({ postdrome: v })} />
        <//>
        <${Section} title="Note">
          <textarea class="textarea" rows="4" placeholder="Qualsiasi dettaglio utile: cosa stavi facendo, cosa ha aiutato…"
            value=${draft.notes} onInput=${(e) => set({ notes: e.currentTarget.value })}></textarea>
        <//>`;
      break;

    case 'riepilogo': {
      const lines = attackLines(normalize(draft));
      const go = (s) => setStepId(s);
      body = html`
        <h1 class="h1">Riepilogo</h1>
        <p class="lead">${fmtLong(date)}</p>
        <div class="panel summary-panel">
          <p class="summary-type">${C.attackTypeLabel(draft)}${draft.continuation === true ? ', continua da ieri' : ''}</p>
          <ul class="status-lines">${lines.map((l) => html`<li>${l}</li>`)}</ul>
        </div>
        <div class="edit-links">
          ${steps.filter((s) => s !== 'riepilogo').map((s) => html`<button type="button" class="chip chip-small" onClick=${() => go(s)}>${STEP_TITLES[s]}${s.startsWith('aura') || s.startsWith('dolore') ? ` ${s.slice(-1)}` : ''}</button>`)}
        </div>
        <p class="small muted">Dopo il salvataggio ti verrà chiesto di completare i fattori del giorno e il meteo verrà aggiunto automaticamente.</p>`;
      break;
    }
    default:
      body = null;
  }

  const last = idx === steps.length - 1;
  return html`<div class="wizard">
    <header class="wizard-top">
      <div class="wizard-bar">
        <button type="button" class="icon-btn" aria-label="Chiudi" onClick=${exit}><${Icon} name="x" /></button>
        <div class="wizard-step"><span class="wizard-section">${STEP_TITLES[stepId]}</span><span class="wizard-count">${idx + 1} di ${steps.length}</span></div>
        <span class="icon-btn-spacer"></span>
      </div>
      <div class="progress" aria-hidden="true">${steps.map((s, i) => html`<span class=${cx(i <= idx && 'done')}></span>`)}</div>
    </header>
    <main class="wizard-body" id="main">
      ${body}
      ${error ? html`<${Notice} kind="danger">${error}<//>` : null}
    </main>
    <footer class="wizard-foot">
      <button type="button" class="btn" onClick=${back}>${idx === 0 ? 'Annulla' : 'Indietro'}</button>
      <button type="button" class="btn btn-primary btn-grow" onClick=${next}>${last ? 'Salva attacco' : 'Avanti'}</button>
    </footer>
  </div>`;
}

function MedsStep({ meds, onChange }) {
  const [other, setOther] = useState('');
  const has = (id) => meds.some((m) => m.drug === id);
  const toggle = (id) => {
    if (has(id)) onChange(meds.filter((m) => m.drug !== id));
    else onChange([...meds, { drug: id, time: nowTimeStr(), effect: null }]);
  };
  const update = (i, patch) => onChange(meds.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const addOther = () => {
    const name = other.trim();
    if (!name) return;
    onChange([...meds, { drug: name, time: nowTimeStr(), effect: null }]);
    setOther('');
  };
  const groups = [
    { title: 'Antidolorifici e antinfiammatori', ids: ['ibuprofene', 'ketoprofene', 'naprossene', 'aspirina', 'paracetamolo', 'diclofenac', 'nimesulide', 'indometacina', 'combinato'] },
    { title: 'Triptani e gepanti', ids: ['sumatriptan', 'rizatriptan', 'zolmitriptan', 'eletriptan', 'almotriptan', 'frovatriptan', 'rimegepant'] },
    { title: 'Contro la nausea', ids: ['metoclopramide', 'domperidone'] },
  ];
  return html`
    <h1 class="h1">Hai preso farmaci?</h1>
    <p class="lead">Seleziona i farmaci, poi indica l’ora e se hanno funzionato.</p>
    ${meds.length ? html`<div class="panel rows meds-list">
      ${meds.map((m, i) => html`<div class="med-row" key=${`${m.drug}-${i}`}>
        <div class="med-head">
          <span class="med-name">${C.medInfo(m.drug).label}</span>
          <button type="button" class="icon-btn" aria-label=${`Rimuovi ${C.medInfo(m.drug).label}`} onClick=${() => onChange(meds.filter((_, j) => j !== i))}><${Icon} name="trash" size=${20} /></button>
        </div>
        <div class="med-time"><span class="small muted">Ora</span><${TimeInput} label="Ora di assunzione" value=${m.time} onChange=${(v) => update(i, { time: v })} /></div>
        <${Segmented} label="Effetto" options=${C.MED_EFFECT} value=${m.effect} onChange=${(v) => update(i, { effect: v })} />
      </div>`)}
    </div>` : null}
    ${groups.map((g) => html`<${Section} title=${g.title}>
      <div class="chips">${g.ids.map((id) => {
        const info = C.medInfo(id);
        return html`<button type="button" class=${cx('chip', has(id) && 'is-on')} aria-pressed=${has(id) ? 'true' : 'false'} onClick=${() => toggle(id)}>
          ${has(id) ? html`<${Icon} name="check" size=${16} />` : null}<span>${info.label}${info.hint ? html`<span class="chip-hint">${info.hint}</span>` : null}</span>
        </button>`;
      })}</div>
    <//>`)}
    <${Section} title="Altro farmaco">
      <div class="inline-row">
        <input class="input" type="text" placeholder="Nome del farmaco" value=${other} onInput=${(e) => setOther(e.currentTarget.value)}
          onKeyDown=${(e) => { if (e.key === 'Enter') addOther(); }} />
        <button type="button" class="btn" onClick=${addOther}>Aggiungi</button>
      </div>
    <//>
    ${meds.length === 0 ? html`<p class="small muted">Se non hai preso nulla, vai avanti.</p>` : null}`;
}

