// Personalizzazione dei fattori del giorno: cosa chiedere, in che ordine, fattori personali.
import { html, useState } from '../vendor/preact-htm.js';
import { useStore, state, updateSettings, showToast } from '../store.js';
import {
  GROUPS, orderedGroups, groupItems, isVisible, KIND_LABEL, newCustomId,
} from '../factors.js';
import { Icon } from './icons.js';
import { navigate, cx, Sheet, Segmented, ChipGroup, Field, Notice } from './common.js';

const cfgOf = () => {
  const c = state.settings.factors || {};
  return { vis: { ...(c.vis || {}) }, order: { ...(c.order || {}) }, groupOrder: [...(c.groupOrder || [])], custom: [...(c.custom || [])] };
};
const saveCfg = (cfg) => updateSettings({ factors: cfg });

const CUSTOM_KINDS = [
  { id: 'flag', label: 'Sì / no' },
  { id: 'count', label: 'Quantità' },
  { id: 'scale', label: 'Livello 0–10' },
];

function CustomEditor({ item, onClose }) {
  const isNew = !item.id;
  const [label, setLabel] = useState(item.label || '');
  const [kind, setKind] = useState(item.kind || 'flag');
  const [unit, setUnit] = useState(item.unit || '');
  const [group, setGroup] = useState(item.group || 'personali');
  const [err, setErr] = useState(null);

  const save = async () => {
    const name = label.trim().replace(/\s+/g, ' ');
    if (!name) { setErr('Scrivi un nome per il fattore.'); return; }
    if (name.length > 40) { setErr('Il nome è troppo lungo (massimo 40 caratteri).'); return; }
    const cfg = cfgOf();
    if (isNew) {
      const id = newCustomId();
      cfg.custom.push({ id, label: name, kind, unit: kind === 'count' ? unit.trim() : '', group });
      cfg.vis[id] = true;
      showToast(`Aggiunto: ${name}`);
    } else {
      cfg.custom = cfg.custom.map((c) => (c.id === item.id ? { ...c, label: name, unit: c.kind === 'count' ? unit.trim() : '', group } : c));
      showToast('Fattore aggiornato');
    }
    await saveCfg(cfg);
    onClose();
  };
  const remove = async () => {
    if (!window.confirm(`Eliminare “${item.label}”? Non verrà più chiesto né analizzato.`)) return;
    const cfg = cfgOf();
    cfg.custom = cfg.custom.filter((c) => c.id !== item.id);
    delete cfg.vis[item.id];
    Object.keys(cfg.order).forEach((g) => { cfg.order[g] = cfg.order[g].filter((id) => id !== item.id); });
    await saveCfg(cfg);
    showToast('Fattore eliminato');
    onClose();
  };

  return html`<${Sheet} open=${true} onClose=${onClose} title=${isNew ? 'Nuovo fattore' : 'Modifica fattore'}>
    <${Field} label="Nome">
      <input class="input" type="text" maxlength="40" value=${label} placeholder="Es. Pilates, Lavoro al PC dopo le 22"
        onInput=${(e) => { setLabel(e.currentTarget.value); setErr(null); }} />
    <//>
    <${Field} label="Tipo di risposta" hint=${isNew ? null : 'Il tipo non si può cambiare dopo la creazione.'}>
      ${isNew
        ? html`<${Segmented} label="Tipo di risposta" allowNone=${false} value=${kind} options=${CUSTOM_KINDS} onChange=${setKind} />`
        : html`<p class="kind-fixed">${KIND_LABEL[kind]}</p>`}
    <//>
    ${kind === 'count' ? html`<${Field} label="Unità (facoltativa)">
      <input class="input" type="text" maxlength="20" value=${unit} placeholder="Es. bicchieri, sigarette, km" onInput=${(e) => setUnit(e.currentTarget.value)} />
    <//>` : null}
    <${Field} label="Gruppo">
      <${ChipGroup} multi=${false} label="Gruppo" options=${GROUPS} value=${group} onChange=${(v) => setGroup(v || 'personali')} />
    <//>
    ${err ? html`<${Notice} kind="danger">${err}<//>` : null}
    <div class="sheet-actions">
      <button type="button" class="btn btn-primary btn-block" onClick=${save}>${isNew ? 'Aggiungi fattore' : 'Salva'}</button>
      ${!isNew ? html`<button type="button" class="btn btn-quiet btn-block danger-text" onClick=${remove}><${Icon} name="trash" size=${18} /> Elimina fattore</button>` : null}
    </div>
  <//>`;
}

export function CustomizeFactors({ date }) {
  useStore();
  const cfg = state.settings.factors || {};
  const [reorder, setReorder] = useState(false);
  const [editing, setEditing] = useState(null);
  const groups = orderedGroups(cfg);
  const back = () => navigate(date ? `fattori/${date}` : 'impostazioni');

  const toggle = async (item) => {
    const c = cfgOf();
    c.vis[item.id] = !isVisible(item, cfg);
    await saveCfg(c);
  };
  const moveItem = async (groupId, id, dir) => {
    const c = cfgOf();
    const ids = groupItems(groupId, cfg).map((it) => it.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    c.order[groupId] = ids;
    await saveCfg(c);
  };
  const moveGroup = async (groupId, dir) => {
    const c = cfgOf();
    const ids = orderedGroups(cfg).map((g) => g.id);
    const i = ids.indexOf(groupId);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    c.groupOrder = ids;
    await saveCfg(c);
  };
  const reset = async () => {
    if (!window.confirm('Ripristinare le voci e l’ordine iniziali? I tuoi fattori personali restano.')) return;
    const c = cfgOf();
    await saveCfg({ vis: Object.fromEntries(c.custom.map((x) => [x.id, true])), order: {}, groupOrder: [], custom: c.custom });
    showToast('Impostazioni iniziali ripristinate');
  };

  const shownCount = groups.reduce((n, g) => n + groupItems(g.id, cfg, { visibleOnly: true }).length, 0);

  return html`<div class="wizard">
    <header class="wizard-top">
      <div class="wizard-bar bar3">
        <button type="button" class="icon-btn" aria-label="Indietro" onClick=${back}><${Icon} name="left" /></button>
        <div class="wizard-step"><span class="wizard-section">Personalizza i fattori</span><span class="wizard-count">${shownCount} voci attive</span></div>
        <span></span>
      </div>
    </header>
    <main class="wizard-body" id="main">
      <p class="lead">Scegli cosa ti viene chiesto ogni giorno e aggiungi i fattori che vuoi tenere d’occhio. Le voci spente non vengono chieste; i dati già registrati restano.</p>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" onClick=${() => setEditing({})}><${Icon} name="plus" size=${18} /> Nuovo fattore</button>
        <button type="button" class="btn" aria-pressed=${reorder ? 'true' : 'false'} onClick=${() => setReorder(!reorder)}>
          <${Icon} name=${reorder ? 'check' : 'up'} size=${18} /> ${reorder ? 'Fine' : 'Riordina'}</button>
      </div>
      ${reorder ? html`<p class="small muted mt-s">Usa le frecce per spostare gruppi e voci. L’ordine vale anche nella schermata dei fattori.</p>` : null}

      ${groups.map((g, gi) => {
        const items = groupItems(g.id, cfg);
        return html`<section class="group" key=${g.id}>
          <div class="cgroup-head">
            <span class="fgroup-icon small" aria-hidden="true"><${Icon} name=${g.icon} size=${18} /></span>
            <h2 class="group-title">${g.label}</h2>
            ${reorder ? html`<span class="move-btns">
              <button type="button" class="icon-btn" aria-label=${`Sposta su il gruppo ${g.label}`} disabled=${gi === 0} onClick=${() => moveGroup(g.id, -1)}><${Icon} name="up" /></button>
              <button type="button" class="icon-btn" aria-label=${`Sposta giù il gruppo ${g.label}`} disabled=${gi === groups.length - 1} onClick=${() => moveGroup(g.id, 1)}><${Icon} name="down" /></button>
            </span>` : null}
          </div>
          <div class="panel rows">
            ${!items.length ? html`<p class="crow-empty">Nessun fattore personale. Aggiungine uno, ad esempio “Pilates” o “Lavoro al PC dopo le 22”.</p>` : null}
            ${items.map((it, ii) => {
              const on = isVisible(it, cfg);
              return html`<div class=${cx('crow', !on && 'is-off')} key=${it.id}>
                <div class="crow-text">
                  <span class="crow-label">${it.label}</span>
                  <span class="crow-sub">${[it.sub, KIND_LABEL[it.kind], it.custom ? 'personale' : null].filter(Boolean).join(', ')}</span>
                </div>
                ${reorder ? html`<span class="move-btns">
                  <button type="button" class="icon-btn" aria-label=${`Sposta su ${it.label}`} disabled=${ii === 0} onClick=${() => moveItem(g.id, it.id, -1)}><${Icon} name="up" /></button>
                  <button type="button" class="icon-btn" aria-label=${`Sposta giù ${it.label}`} disabled=${ii === items.length - 1} onClick=${() => moveItem(g.id, it.id, 1)}><${Icon} name="down" /></button>
                </span>` : html`
                  ${it.custom ? html`<button type="button" class="icon-btn" aria-label=${`Modifica ${it.label}`} onClick=${() => setEditing(state.settings.factors.custom.find((c) => c.id === it.id))}><${Icon} name="edit" size=${20} /></button>` : null}
                  <button type="button" class="switch-btn" role="switch" aria-checked=${on ? 'true' : 'false'} aria-label=${`Chiedi: ${it.label}`} onClick=${() => toggle(it)}>
                    <span class="switch" aria-hidden="true"></span>
                  </button>`}
              </div>`;
            })}
          </div>
        </section>`;
      })}
      <button type="button" class="btn btn-quiet btn-block" onClick=${reset}>Ripristina voci e ordine iniziali</button>
    </main>
    <footer class="wizard-foot">
      <button type="button" class="btn btn-primary btn-grow" onClick=${back}>${date ? 'Torna ai fattori del giorno' : 'Fatto'}</button>
    </footer>
    ${editing ? html`<${CustomEditor} item=${editing} onClose=${() => setEditing(null)} />` : null}
  </div>`;
}

