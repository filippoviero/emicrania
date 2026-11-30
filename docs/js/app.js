// Componente principale: navigazione a schede e instradamento con l'hash dell'URL.
import { html, useState, useEffect } from './vendor/preact-htm.js';
import { useStore, state, toast } from './store.js';
import { todayStr } from './dates.js';
import { Icon } from './ui/icons.js';
import { Home } from './ui/home.js';
import { Wizard } from './ui/wizard.js';
import { FactorsForm } from './ui/factors.js';
import { CustomizeFactors } from './ui/customize.js';
import { Diary } from './ui/diary.js';
import { AnalysisView } from './ui/analysis-view.js';
import { Settings } from './ui/settings.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [route, arg] = h.split('/');
  return { route: route || 'oggi', arg: arg || null };
}

const TABS = [
  { id: 'oggi', label: 'Oggi', icon: 'today' },
  { id: 'diario', label: 'Diario', icon: 'diary' },
  { id: 'analisi', label: 'Analisi', icon: 'chart' },
  { id: 'impostazioni', label: 'Impostazioni', icon: 'settings' },
];

function TabBar({ current }) {
  return html`<nav class="tabbar" aria-label="Sezioni principali">
    ${TABS.map((t) => html`<a class="tab" href=${`#/${t.id}`} aria-current=${current === t.id ? 'page' : undefined}>
      <${Icon} name=${t.icon} size=${24} /><span>${t.label}</span></a>`)}
  </nav>`;
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  else root.removeAttribute('data-theme');
  try { localStorage.setItem('emicrania:tema', theme || 'auto'); } catch (e) { /* ignora */ }
  const dark = theme === 'dark' || (theme !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  if (meta) meta.setAttribute('content', dark ? '#141019' : '#efecf3');
}

export function App() {
  useStore();
  const [loc, setLoc] = useState(parseHash());
  useEffect(() => {
    const onHash = () => setLoc(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => { applyTheme(state.settings.theme); }, [state.settings.theme]);
  useEffect(() => { window.scrollTo(0, 0); }, [loc.route]);

  if (!state.ready) return html`<div class="app-loading">Caricamento…</div>`;

  const validDate = loc.arg && DATE_RE.test(loc.arg) && loc.arg <= todayStr() ? loc.arg : null;
  let view;
  let tab = loc.route;
  switch (loc.route) {
    case 'attacco':
      view = html`<${Wizard} key=${`w-${validDate || todayStr()}`} date=${validDate || todayStr()} />`;
      tab = null;
      break;
    case 'fattori':
      view = html`<${FactorsForm} key=${`f-${validDate || todayStr()}`} date=${validDate || todayStr()} />`;
      tab = null;
      break;
    case 'personalizza':
      view = html`<${CustomizeFactors} date=${validDate} />`;
      tab = null;
      break;
    case 'diario':
      view = html`<${Diary} />`;
      break;
    case 'analisi':
      view = html`<${AnalysisView} />`;
      break;
    case 'impostazioni':
      view = html`<${Settings} section=${loc.arg} />`;
      break;
    default:
      view = html`<${Home} date=${validDate} />`;
      tab = 'oggi';
  }

  return html`
    ${state.updateReady ? html`<div class="update-bar" role="status"><span>È pronta una nuova versione dell’app</span>
      <button type="button" class="btn btn-small" onClick=${() => window.dispatchEvent(new Event('emicrania:aggiorna'))}>Aggiorna</button></div>` : null}
    ${view}
    ${tab ? html`<${TabBar} current=${tab} />` : null}
    ${toast.text ? html`<div class="toast" role="status">${toast.text}</div>` : null}
  `;
}
