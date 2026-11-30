// Fattori del giorno: ciclo, sonno, caffeina, stress, alimentazione, alcol, attività, ambiente.
import { html, useState, useEffect } from '../vendor/preact-htm.js';
import { useStore, getEntry, entriesSorted, state, loadDraft, saveDraft, clearDraft, showToast } from '../store.js';
import { addDays, fmtLong, todayStr } from '../dates.js';
import { saveFactors } from '../actions.js';
import { cycleStatus } from '../analysis.js';
import * as C from '../catalog.js';
import { Icon } from './icons.js';
import { navigate, ChipGroup, Segmented, Stepper, Switch, Scale, Field, Section, Notice, stressColor } from './common.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export function emptyFactors() {
  return {
    flow: 'no',
    pillBreak: false,
    sleepH: null,
    sleepQ: null,
    sleepIrregular: false,
    nap: false,
    coffee: null,
    tea: null,
    energy: null,
    caffeineLess: false,
    stress: null,
    letdown: false,
    emotions: false,
    skippedMeal: false,
    waterL: null,
    foods: [],
    alcohol: [],
    alcoholUnits: null,
    exercise: null,
    screensH: null,
    environment: [],
    other: [],
    notes: '',
  };
}

const withDefaults = (f) => ({ ...emptyFactors(), ...clone(f) });

function stressWord(v) {
  if (v <= 2) return 'quasi nessuno';
  if (v <= 4) return 'lieve';
  if (v <= 6) return 'moderato';
  if (v <= 8) return 'alto';
  return 'molto alto';
}

export function FactorsForm({ date }) {
  useStore();
  const existing = getEntry(date);
  const yesterday = getEntry(addDays(date, -1));
  const [f, setF] = useState(() => {
    const draft = loadDraft('fattori', date);
    if (draft) return withDefaults(draft);
    if (existing && existing.factors) return withDefaults(existing.factors);
    return emptyFactors();
  });
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (dirty) saveDraft('fattori', date, f); }, [f, dirty]);

  const set = (patch) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const back = () => {
    if (dirty && !window.confirm('Uscire senza salvare? Le risposte restano come bozza su questo telefono.')) return;
    navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
  };
  const save = async () => {
    try {
      const data = { ...f, notes: (f.notes || '').trim() };
      if (!data.alcohol.length) data.alcoholUnits = null;
      if (!state.settings.pill) delete data.pillBreak;
      await saveFactors(date, data);
      clearDraft('fattori', date);
      showToast('Fattori salvati');
      navigate(date === todayStr() ? 'oggi' : `oggi/${date}`);
    } catch (e) {
      setError(`Salvataggio non riuscito: ${e.message}`);
    }
  };
  const copyYesterday = () => {
    const y = withDefaults(yesterday.factors);
    set({ ...y, notes: '' });
  };

  const cyc = cycleStatus(entriesSorted(), date, state.settings);
  const mg = C.caffeineMg(f);
  const untouched = !dirty && !(existing && existing.factors);

  return html`<div class="wizard">
    <header class="wizard-top">
      <div class="wizard-bar">
        <button type="button" class="icon-btn" aria-label="Indietro" onClick=${back}><${Icon} name="left" /></button>
        <div class="wizard-step"><span class="wizard-section">Fattori del giorno</span><span class="wizard-count">${fmtLong(date)}</span></div>
        <span class="icon-btn-spacer"></span>
      </div>
    </header>
    <main class="wizard-body" id="main">
      ${untouched && yesterday && yesterday.factors ? html`<button type="button" class="btn btn-quiet btn-block" onClick=${copyYesterday}>
        <${Icon} name="copy" size=${18} /> Parti dai valori di ieri</button>` : null}

      <${Section} title="Ciclo mestruale">
        <${ChipGroup} multi=${false} label="Mestruazioni" options=${C.FLOW} value=${f.flow} onChange=${(v) => set({ flow: v })} />
        ${cyc ? html`<p class="field-hint mt-s">Giorno ${cyc.day} del ciclo${cyc.nextIn > 0 ? `, prossime mestruazioni previste tra circa ${cyc.nextIn} giorni` : ''}.</p>` : null}
        ${state.settings.pill ? html`<div class="mt-s"><${Switch} label="Giorno di pausa della pillola" checked=${!!f.pillBreak} onChange=${(v) => set({ pillBreak: v })} /></div>` : null}
      <//>

      <${Section} title="Sonno">
        <${Field} label="Ore dormite la notte scorsa">
          <${Stepper} label="Ore di sonno" value=${f.sleepH} onChange=${(v) => set({ sleepH: v })} step=${0.5} min=${0} max=${16} startAt=${7} unit=" h" />
        <//>
        <${Field} label="Qualità del sonno">
          <${ChipGroup} multi=${false} label="Qualità del sonno" options=${C.SLEEP_QUALITY} value=${f.sleepQ} onChange=${(v) => set({ sleepQ: v })} />
        <//>
        <div class="panel rows mt-s">
          <${Switch} label="Orari diversi dal solito" sub="Andata a letto o sveglia molto prima o dopo" checked=${f.sleepIrregular} onChange=${(v) => set({ sleepIrregular: v })} />
          <${Switch} label="Riposino durante il giorno" checked=${f.nap} onChange=${(v) => set({ nap: v })} />
        </div>
      <//>

      <${Section} title="Caffeina" hint=${mg != null ? `Circa ${mg} mg di caffeina oggi` : 'Quante tazze o lattine oggi'}>
        <div class="stepper-list">
          <div class="stepper-line"><span>Caffè</span><${Stepper} label="Caffè" value=${f.coffee} onChange=${(v) => set({ coffee: v })} max=${15} /></div>
          <div class="stepper-line"><span>Tè</span><${Stepper} label="Tè" value=${f.tea} onChange=${(v) => set({ tea: v })} max=${15} /></div>
          <div class="stepper-line"><span>Cola o energy drink</span><${Stepper} label="Cola o energy drink" value=${f.energy} onChange=${(v) => set({ energy: v })} max=${10} /></div>
        </div>
        <div class="panel rows mt-s">
          <${Switch} label="Meno caffeina del solito" checked=${f.caffeineLess} onChange=${(v) => set({ caffeineLess: v })} />
        </div>
      <//>

      <${Section} title="Stress">
        <${Scale} label="Livello di stress" min=${0} max=${10} value=${f.stress} onChange=${(v) => set({ stress: v })}
          colorFor=${stressColor} describe=${(v) => `${v} su 10: ${stressWord(v)}`} />
        <div class="panel rows mt-s">
          <${Switch} label="Rilassamento dopo un periodo di stress" sub="Es. inizio del weekend o delle ferie" checked=${f.letdown} onChange=${(v) => set({ letdown: v })} />
          <${Switch} label="Emozioni intense" sub="Positive o negative" checked=${f.emotions} onChange=${(v) => set({ emotions: v })} />
        </div>
      <//>

      <${Section} title="Alimentazione">
        <div class="panel rows">
          <${Switch} label="Pasto saltato o digiuno lungo" checked=${f.skippedMeal} onChange=${(v) => set({ skippedMeal: v })} />
        </div>
        <${Field} label="Acqua bevuta">
          <${ChipGroup} multi=${false} label="Acqua" options=${C.WATER} value=${f.waterL} onChange=${(v) => set({ waterL: v })} />
        <//>
        <${Field} label="Hai mangiato…">
          <${ChipGroup} label="Cibi" options=${C.FOODS} value=${f.foods} onChange=${(v) => set({ foods: v })} />
        <//>
      <//>

      <${Section} title="Alcol">
        <${ChipGroup} label="Alcol" options=${C.ALCOHOL} value=${f.alcohol} onChange=${(v) => set({ alcohol: v })} />
        ${f.alcohol.length ? html`<${Field} label="Quanti bicchieri in tutto?">
          <${Stepper} label="Bicchieri" value=${f.alcoholUnits} onChange=${(v) => set({ alcoholUnits: v })} min=${0} max=${15} startAt=${1} />
        <//>` : null}
      <//>

      <${Section} title="Attività">
        <${Field} label="Attività fisica">
          <${Segmented} label="Attività fisica" options=${C.EXERCISE} value=${f.exercise} onChange=${(v) => set({ exercise: v })} />
        <//>
        <${Field} label="Ore davanti a schermi">
          <${Stepper} label="Ore di schermi" value=${f.screensH} onChange=${(v) => set({ screensH: v })} step=${1} min=${0} max=${18} startAt=${6} unit=" h" />
        <//>
      <//>

      <${Section} title="Ambiente">
        <${ChipGroup} label="Ambiente" options=${C.ENVIRONMENT} value=${f.environment} onChange=${(v) => set({ environment: v })} />
      <//>

      <${Section} title="Altro">
        <${ChipGroup} label="Altro" options=${C.OTHER} value=${f.other} onChange=${(v) => set({ other: v })} />
      <//>

      <${Section} title="Note">
        <textarea class="textarea" rows="3" placeholder="Qualcosa di diverso dal solito?" value=${f.notes} onInput=${(e) => set({ notes: e.currentTarget.value })}></textarea>
      <//>
      <p class="small muted">Il meteo (temperatura, umidità, pressione) viene aggiunto automaticamente al salvataggio usando la tua posizione.</p>
      ${error ? html`<${Notice} kind="danger">${error}<//>` : null}
    </main>
    <footer class="wizard-foot">
      <button type="button" class="btn" onClick=${back}>Annulla</button>
      <button type="button" class="btn btn-primary btn-grow" onClick=${save}>Salva fattori</button>
    </footer>
  </div>`;
}
