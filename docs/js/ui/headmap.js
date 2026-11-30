// Mappa della testa (profilo) con le zone del dolore toccabili.
import { html } from '../vendor/preact-htm.js';
import { HEAD_ZONES } from '../catalog.js';

const HEAD = 'M118 22 C160 22 190 50 192 92 C193 100 192 104 196 110 L210 134 Q212 140 204 141 ' +
  'C205 146 203 150 200 152 C203 155 202 160 198 163 C200 172 196 182 184 186 C170 190 152 186 146 178 ' +
  'C144 195 146 212 150 232 L84 232 C86 214 84 200 80 188 C60 178 40 156 36 124 C30 70 70 22 118 22 Z';

// Le zone sono poligoni semplici ritagliati dal profilo della testa.
const ZONES = {
  occipitale: 'M0 0 L84 0 L80 24 L66 112 L72 150 L0 150 Z',
  parietale: 'M84 0 L126 0 L150 70 L66 112 L80 24 Z',
  frontale: 'M126 0 L240 0 L240 90 L157 92 L150 70 Z',
  temporale: 'M150 70 L157 92 L160 126 L100 133 L66 112 Z',
  orbitale: 'M158 104 a18 13 0 1 0 36 0 a18 13 0 1 0 -36 0 Z',
  cervicale: 'M0 150 L72 150 L100 168 L112 240 L0 240 Z',
  vertice: 'M78 0 L158 0 L152 48 L84 48 Z',
};

const ORDER = ['occipitale', 'parietale', 'frontale', 'temporale', 'cervicale', 'orbitale', 'vertice'];

export function HeadMap({ zones = [], onToggle, side }) {
  const mirror = side === 'sx';
  const label = (id) => (HEAD_ZONES.find((z) => z.id === id) || {}).label || id;
  return html`<figure class="headmap-wrap">
    <svg class="headmap" viewBox="0 0 240 240" role="group" aria-label="Mappa della testa: tocca le zone del dolore">
      <defs><clipPath id="head-clip"><path d=${HEAD} /></clipPath></defs>
      <g transform=${mirror ? 'translate(240 0) scale(-1 1)' : undefined}>
        <path class="head-base" d=${HEAD} />
        <g clip-path="url(#head-clip)">
          ${ORDER.map((id) => {
            const on = zones.includes(id);
            return html`<path key=${id} class=${`zone${on ? ' is-on' : ''}`} d=${ZONES[id]} role="checkbox" tabindex="0"
              aria-checked=${on ? 'true' : 'false'} aria-label=${label(id)}
              onClick=${() => onToggle(id)}
              onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(id); } }} />`;
          })}
        </g>
        <path class="head-outline" d=${HEAD} />
        <path class="deco" d="M114 114 C124 106 137 113 135 128 C134 138 127 141 124 147 C121 152 114 152 112 146" />
        <path class="deco" d="M166 107 Q174 112 182 107" />
      </g>
    </svg>
    <figcaption class="headmap-caption">${side === 'sx' ? 'Lato sinistro' : side === 'dx' ? 'Lato destro' : side === 'bil' ? 'Entrambi i lati' : 'Tocca dove fa male'}</figcaption>
  </figure>`;
}

/** Piccola icona con il profilo della testa (stesso disegno della mappa). */
export function HeadIcon({ size = 28 }) {
  return html`<svg width=${size} height=${size} viewBox="20 14 200 224" fill="none" stroke="currentColor" stroke-width="16" stroke-linejoin="round" aria-hidden="true">
    <path d=${HEAD} />
    <path d="M118 62 C140 66 156 80 160 100" stroke-linecap="round" />
  </svg>`;
}
