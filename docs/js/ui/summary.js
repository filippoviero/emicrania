// Testi di riepilogo per giornate, attacchi, fattori e meteo.
import * as C from '../catalog.js';
import { factorsSummary as registrySummary } from '../factors.js';
import { state } from '../store.js';
import { fmtNum, signed } from './common.js';

const lower = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const joinIt = (arr) => {
  const a = arr.filter(Boolean);
  if (a.length <= 1) return a.join('');
  return `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}`;
};

export function headacheSummary(h) {
  if (!h) return '';
  const parts = [];
  const side = h.side === 'sx' ? 'a sinistra' : h.side === 'dx' ? 'a destra' : h.side === 'bil' ? 'su entrambi i lati' : '';
  const zones = C.labelsOf(C.HEAD_ZONES, h.zones).map((z) => lower(z.replace(/ \(.*\)/, '')));
  if (side || zones.length) parts.push(`Dolore ${[side, zones.length ? `zona ${joinIt(zones)}` : ''].filter(Boolean).join(', ')}`);
  if (h.quality && h.quality.length) parts.push(joinIt(C.labelsOf(C.PAIN_QUALITY, h.quality).map((q) => lower(q.split(',')[0]))));
  if (h.intensity != null) parts.push(`intensità ${h.intensity} su 10`);
  if (h.durationH != null) parts.push(`${fmtNum(h.durationH)} ${h.durationH === 1 ? 'ora' : 'ore'}${h.ongoing ? ' (in corso)' : ''}`);
  else if (h.ongoing) parts.push('ancora in corso');
  return parts.join(', ');
}

export function auraSummary(a) {
  if (!a) return '';
  const groups = [];
  if (a.visual && a.visual.length) groups.push('visiva');
  if (a.sensory && a.sensory.length) groups.push('sensitiva');
  if (a.motor && a.motor.length) groups.push('motoria');
  if (a.language && a.language.length) groups.push('del linguaggio');
  const base = groups.length ? `Aura ${joinIt(groups)}` : 'Aura';
  return a.durationMin != null ? `${base}, ${a.durationMin} minuti` : base;
}

export function attackLines(attack) {
  if (!attack) return [];
  const lines = [];
  if (attack.aura) lines.push(auraSummary(attack.auraData));
  if (attack.headache) {
    const h = headacheSummary(attack.headacheData);
    if (h) lines.push(h);
  }
  const meds = (attack.meds || []).filter((m) => m.drug).map((m) => {
    const name = C.medInfo(m.drug).label;
    return m.effect ? `${name} (${C.labelOf(C.MED_EFFECT, m.effect).toLowerCase()})` : name;
  });
  if (meds.length) lines.push(`Farmaci: ${meds.join(', ')}`);
  if (attack.prodrome && attack.prodrome.length) lines.push(`Prodromi: ${joinIt(C.labelsOf(C.PRODROME, attack.prodrome).map((p) => lower(p.split(',')[0])))}`);
  return lines;
}

/** Riassunto breve per gli elenchi: tipo, intensità e durata. */
export function attackShort(attack) {
  if (!attack) return '';
  const parts = [C.attackTypeLabel(attack)];
  const h = attack.headache ? attack.headacheData : null;
  const a = attack.aura ? attack.auraData : null;
  if (h && h.intensity != null) parts.push(`intensità ${h.intensity} su 10`);
  if (h && h.durationH != null) parts.push(`${fmtNum(h.durationH)} ${h.durationH === 1 ? 'ora' : 'ore'}`);
  else if (a && a.durationMin != null) parts.push(`aura di ${a.durationMin} minuti`);
  return parts.join(', ');
}

export function factorsSummary(f) {
  return registrySummary(f, state.settings.factors);
}

export function weatherSummary(w) {
  if (!w) return '';
  const parts = [];
  if (w.tMean != null) parts.push(`${fmtNum(w.tMean)} °C`);
  if (w.rhMean != null) parts.push(`umidità ${w.rhMean}%`);
  if (w.pMean != null) parts.push(`pressione ${Math.round(w.pMean)} hPa${w.pDelta != null ? ` (${signed(w.pDelta)})` : ''}`);
  return parts.join(', ');
}
