// Componenti di base dell'interfaccia.
import { html, useEffect, useRef } from '../vendor/preact-htm.js';
import { Icon } from './icons.js';

export function navigate(path) {
  const target = `#/${path.replace(/^#?\/?/, '')}`;
  if (window.location.hash === target) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else window.location.hash = target;
}

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

/** Chip selezionabile (multi o singola scelta). */
export function Chip({ on, onClick, children, role = 'checkbox' }) {
  const ariaAttr = role === 'radio' ? { 'aria-checked': on ? 'true' : 'false' } : { 'aria-pressed': on ? 'true' : 'false' };
  return html`<button type="button" class=${cx('chip', on && 'is-on')} role=${role === 'radio' ? 'radio' : undefined} ...${ariaAttr} onClick=${onClick}>
    ${on ? html`<${Icon} name="check" size=${16} />` : null}<span>${children}</span>
  </button>`;
}

export function ChipGroup({ options, value, onChange, multi = true, label }) {
  const isOn = (id) => (multi ? (value || []).includes(id) : value === id);
  const toggle = (id) => {
    if (multi) {
      const set = new Set(value || []);
      if (set.has(id)) set.delete(id); else set.add(id);
      onChange(options.map((o) => o.id).filter((x) => set.has(x)));
    } else {
      onChange(value === id ? null : id);
    }
  };
  return html`<div class="chips" role=${multi ? 'group' : 'radiogroup'} aria-label=${label}>
    ${options.map((o) => html`<${Chip} key=${String(o.id)} on=${isOn(o.id)} role=${multi ? 'checkbox' : 'radio'} onClick=${() => toggle(o.id)}>
      ${o.label}${o.hint ? html`<span class="chip-hint">${o.hint}</span>` : null}
    <//>`)}
  </div>`;
}

/** Controllo segmentato per 2–4 opzioni brevi. */
export function Segmented({ options, value, onChange, label, allowNone = true }) {
  return html`<div class="seg" role="radiogroup" aria-label=${label}>
    ${options.map((o) => html`<button type="button" key=${String(o.id)} role="radio" aria-checked=${value === o.id ? 'true' : 'false'}
      onClick=${() => onChange(value === o.id && allowNone ? null : o.id)}>${o.label}</button>`)}
  </div>`;
}

export function Stepper({ value, onChange, step = 1, min = 0, max = 99, startAt, unit = '', format, label }) {
  const fix = (v) => Math.round(v * 100) / 100;
  const dec = () => onChange(value == null ? (startAt ?? min) : Math.max(min, fix(value - step)));
  const inc = () => onChange(value == null ? (startAt ?? Math.min(max, min + step)) : Math.min(max, fix(value + step)));
  const shown = value == null ? '—' : (format ? format(value) : String(value).replace('.', ','));
  return html`<div class="stepper" role="group" aria-label=${label}>
    <button type="button" aria-label=${`Diminuisci ${label || ''}`} onClick=${dec} disabled=${value != null && value <= min}><${Icon} name="minus" /></button>
    <output aria-live="polite">${shown}${value != null && unit ? html`<span class="unit">${unit}</span>` : null}</output>
    <button type="button" aria-label=${`Aumenta ${label || ''}`} onClick=${inc} disabled=${value != null && value >= max}><${Icon} name="plus" /></button>
  </div>`;
}

export function Switch({ checked, onChange, label, sub }) {
  return html`<button type="button" class="switch-row" role="switch" aria-checked=${checked ? 'true' : 'false'} onClick=${() => onChange(!checked)}>
    <span class="switch-text"><span>${label}</span>${sub ? html`<span class="row-sub">${sub}</span>` : null}</span>
    <span class="switch" aria-hidden="true"></span>
  </button>`;
}

/** Scala numerica a bottoni (intensità 1–10, stress 0–10). */
export function Scale({ min = 1, max = 10, value, onChange, label, colorFor, describe }) {
  const values = [];
  for (let v = min; v <= max; v++) values.push(v);
  return html`<div>
    <div class="scale" role="radiogroup" aria-label=${label} style=${`grid-template-columns: repeat(${values.length}, 1fr)`}>
      ${values.map((v) => {
        const c = colorFor(v);
        return html`<button type="button" key=${v} role="radio" aria-checked=${value === v ? 'true' : 'false'}
          class=${cx(value === v && 'is-on')} style=${`--step: ${c.bg}; --step-ink: ${c.ink}`}
          onClick=${() => onChange(value === v ? null : v)}>${v}</button>`;
      })}
    </div>
    <p class="scale-caption" aria-live="polite">${value == null ? 'Tocca un numero' : describe(value)}</p>
  </div>`;
}

export function intensityColor(v) {
  const idx = Math.min(10, Math.max(1, Math.round(v)));
  return { bg: `var(--i${idx})`, ink: `var(--i${idx}-ink)` };
}

export function stressColor(v) {
  // 0–10 → stessa rampa (0 = più chiaro)
  return intensityColor(Math.max(1, v));
}

export function Field({ label, hint, children }) {
  return html`<div class="field">
    ${label ? html`<div class="field-label">${label}</div>` : null}
    ${hint ? html`<p class="field-hint">${hint}</p>` : null}
    ${children}
  </div>`;
}

export function Section({ title, hint, children, id }) {
  return html`<section class="group" id=${id}>
    ${title ? html`<h2 class="group-title">${title}</h2>` : null}
    ${hint ? html`<p class="group-hint">${hint}</p>` : null}
    ${children}
  </section>`;
}

export function Notice({ kind = 'warn', children, icon }) {
  const ic = icon || (kind === 'info' ? 'info' : 'alert');
  return html`<div class=${cx('notice', kind)} role=${kind === 'danger' ? 'alert' : 'note'}>
    <${Icon} name=${ic} size=${20} /><div>${children}</div>
  </div>`;
}

export function Sheet({ open, onClose, title, children }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.activeElement;
    setTimeout(() => { if (ref.current) ref.current.focus(); }, 30);
    document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('no-scroll');
      if (prev && prev.focus) prev.focus();
    };
  }, [open]);
  if (!open) return null;
  return html`<div class="sheet-backdrop" onClick=${(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div class="sheet" role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${ref}>
      <div class="sheet-handle" aria-hidden="true"></div>
      <div class="sheet-head">
        <h2 class="sheet-title">${title}</h2>
        <button type="button" class="icon-btn" aria-label="Chiudi" onClick=${onClose}><${Icon} name="x" /></button>
      </div>
      ${children}
    </div>
  </div>`;
}

export function TimeInput({ value, onChange, label }) {
  return html`<label class="time-input">
    <span class="sr-only">${label}</span>
    <input type="time" value=${value || ''} onInput=${(e) => onChange(e.currentTarget.value || null)} />
    ${value ? html`<button type="button" class="link-btn" onClick=${() => onChange(null)}>Cancella</button>` : null}
  </label>`;
}

export function fmtNum(v, digits = 1) {
  if (v == null || Number.isNaN(v)) return '—';
  return Number(v).toLocaleString('it-IT', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function fmtPct(v, digits = 0) {
  if (v == null || Number.isNaN(v)) return '—';
  return `${(v * 100).toLocaleString('it-IT', { maximumFractionDigits: digits })}%`;
}

export function signed(v, digits = 1) {
  if (v == null) return '—';
  const s = fmtNum(Math.abs(v), digits);
  return v > 0 ? `+${s}` : v < 0 ? `−${s}` : s;
}
