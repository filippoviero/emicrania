import { html } from '../vendor/preact-htm.js';

// Icone a tratto, 24×24.
const P = {
  today: html`<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>`,
  diary: html`<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>`,
  chart: html`<path d="M5 20v-8M12 20V5M19 20v-5M3.5 20h17"/>`,
  settings: html`<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>`,
  check: html`<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  right: html`<path d="M9.5 5.5L16 12l-6.5 6.5"/>`,
  left: html`<path d="M14.5 5.5L8 12l6.5 6.5"/>`,
  x: html`<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>`,
  plus: html`<path d="M12 5.5v13M5.5 12h13"/>`,
  minus: html`<path d="M5.5 12h13"/>`,
  alert: html`<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10v4.2M12 16.8v.2"/>`,
  info: html`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.8v.2"/>`,
  drop: html`<path d="M12 3.8c2.9 3.8 5.8 6.9 5.8 10.1a5.8 5.8 0 0 1-11.6 0c0-3.2 2.9-6.3 5.8-10.1z"/>`,
  spark: html`<path d="M12 3.5l1.9 6.6 6.6 1.9-6.6 1.9-1.9 6.6-1.9-6.6L3.5 12l6.6-1.9z"/>`,
  cloud: html`<path d="M7.2 18.5h9.6a4 4 0 0 0 .6-7.95A5.8 5.8 0 0 0 6.3 11a3.8 3.8 0 0 0 .9 7.5z"/>`,
  bell: html`<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>`,
  download: html`<path d="M12 4.5v10.5M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>`,
  upload: html`<path d="M12 15V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14"/>`,
  share: html`<path d="M12 14.5V4.5M8.5 8L12 4.5 15.5 8M6.5 11.5v8h11v-8"/>`,
  trash: html`<path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/>`,
  edit: html`<path d="M5 19l1-4.2L15.8 5l3.2 3.2L9.2 18z"/>`,
  pin: html`<path d="M12 20.5s6.5-6 6.5-11.2a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11.2 6.5 11.2z"/><circle cx="12" cy="9.3" r="2.3"/>`,
  refresh: html`<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.5H15"/>`,
  copy: html`<rect x="9" y="9" width="10.5" height="10.5" rx="2"/><path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15"/>`,
  moon: html`<path d="M19.5 14.3A7.8 7.8 0 1 1 9.7 4.5a6.2 6.2 0 0 0 9.8 9.8z"/>`,
  external: html`<path d="M13.5 5h5.5v5.5M19 5l-8 8M17.5 14v5h-12.5V6.5h5"/>`,
  clock: html`<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>`,
  calendarPlus: html`<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M12 12.5v5M9.5 15h5"/>`,
  file: html`<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 13h6M9 16.5h6"/>`,
  sun: html`<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>`,
  cup: html`<path d="M5 9h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.2a2.5 2.5 0 0 1 0 5H16M8.5 3.8v2.4M12 3.8v2.4"/>`,
  pulse: html`<path d="M3 12.5h4l2.5-6 4 11 2.5-5H21"/>`,
  face: html`<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01M9 15h6"/>`,
  heart: html`<path d="M12 19.5s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.2a4 4 0 0 1 7.5 2.3c0 5.4-7.5 10-7.5 10z"/>`,
  star: html`<path d="M12 4l2.4 5 5.4.7-3.9 3.8 1 5.4L12 16.3l-4.9 2.6 1-5.4-3.9-3.8 5.4-.7z"/>`,
  up: html`<path d="M6.5 14.5L12 9l5.5 5.5"/>`,
  down: html`<path d="M6.5 9.5L12 15l5.5-5.5"/>`,
};

export function Icon({ name, size = 22, label, class: cls }) {
  const body = P[name] || P.info;
  return html`<svg class=${`icon ${cls || ''}`} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden=${label ? undefined : 'true'}
    role=${label ? 'img' : undefined} aria-label=${label}>${body}</svg>`;
}
