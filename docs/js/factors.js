// Fattori del giorno: gruppi, voci, personalizzazione e lettura dei dati salvati.
//
// Ogni voce ha un "kind":
//   flag   → sì/no (chip da selezionare)          salvato in factors.flags
//   choice → una scelta tra opzioni               salvato in factors.values[id]
//   count  → quantità intera (stepper)            salvato in factors.values[id]
//   hours  → ore (stepper)                        salvato in factors.values[id]
//   scale  → livello 0–10                         salvato in factors.values[id]
// factors.asked elenca le voci mostrate quando la giornata è stata salvata:
// una voce sì/no non mostrata vale "non registrato", non "no".
// Gli "id" vengono salvati nei dati: non cambiarli.
import { FLOW, SLEEP_QUALITY, WATER, EXERCISE, CAFFEINE_MG, isBleeding } from './catalog.js';

export const GROUPS = [
  { id: 'sonno', label: 'Sonno', icon: 'moon' },
  { id: 'ciclo', label: 'Ciclo', icon: 'drop' },
  { id: 'cibo', label: 'Cibo e bevande', icon: 'cup' },
  { id: 'attivita', label: 'Attività', icon: 'pulse' },
  { id: 'stress', label: 'Stress ed emozioni', icon: 'face' },
  { id: 'ambiente', label: 'Ambiente', icon: 'sun' },
  { id: 'corpo', label: 'Corpo e salute', icon: 'heart' },
  { id: 'personali', label: 'I miei fattori', icon: 'star' },
];

const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const optLabel = (options, v) => {
  const o = options.find((x) => x.id === v);
  return o ? o.label : String(v);
};
const num = (v) => String(v).replace('.', ',');

const flag = (id, group, label, def = true, extra = {}) => ({ id, group, kind: 'flag', label, def, ...extra });

export const ITEMS = [
  // ---- Sonno ----
  {
    id: 'sleepH', group: 'sonno', kind: 'hours', label: 'Ore dormite la notte scorsa', short: 'Sonno (ore)', unit: 'h', step: 0.5, max: 16, start: 7, def: true,
    say: (v) => `${num(v)} h di sonno`,
    tests: [
      { id: 'sonno_poco', label: 'Meno di 6 ore di sonno', test: (v) => v < 6 },
      { id: 'sonno_tanto', label: '9 ore di sonno o più', test: (v) => v >= 9 },
    ],
    numeric: { label: 'Ore di sonno', unit: 'h', digits: 1 },
  },
  {
    id: 'sleepQ', group: 'sonno', kind: 'choice', label: 'Qualità del sonno', options: SLEEP_QUALITY, def: true,
    say: (v) => `qualità ${lowerFirst(optLabel(SLEEP_QUALITY, v))}`,
    tests: [{ id: 'sonno_scarso', label: 'Sonno di cattiva qualità', test: (v) => v <= 2 }],
    numeric: { label: 'Qualità del sonno (1–5)', unit: '', digits: 1 },
  },
  flag('sonno_irregolare', 'sonno', 'Orari diversi dal solito'),
  flag('riposino', 'sonno', 'Riposino durante il giorno', false),

  // ---- Ciclo ----
  {
    id: 'flow', group: 'ciclo', kind: 'choice', label: 'Mestruazioni oggi', options: FLOW, initial: 'no', def: true,
    say: (v) => (v === 'no' ? 'nessuna mestruazione' : lowerFirst(optLabel(FLOW, v))),
    tests: [{ id: 'mestruazioni', label: 'Mestruazioni in corso', test: isBleeding }],
  },
  flag('pausa_pillola', 'ciclo', 'Pausa della pillola', false, { hint: 'Se usi un contraccettivo con settimana di pausa' }),

  // ---- Cibo e bevande ----
  { id: 'coffee', group: 'cibo', sub: 'Caffeina', kind: 'count', label: 'Caffè', unit: '', max: 15, def: true, say: (v) => `${v} caffè` },
  { id: 'tea', group: 'cibo', sub: 'Caffeina', kind: 'count', label: 'Tè', unit: '', max: 15, def: true, say: (v) => `${v} tè` },
  { id: 'energy', group: 'cibo', sub: 'Caffeina', kind: 'count', label: 'Cola o energy drink', unit: '', max: 10, def: false, say: (v) => `${v} cola o energy` },
  flag('caffeina_meno', 'cibo', 'Meno caffeina del solito', true, { sub: 'Caffeina' }),
  {
    id: 'waterL', group: 'cibo', sub: 'Acqua e pasti', kind: 'choice', label: 'Acqua bevuta', options: WATER, def: true,
    say: (v) => `acqua ${lowerFirst(optLabel(WATER, v))}`,
    tests: [{ id: 'poca_acqua', label: 'Meno di 1 litro d’acqua', test: (v) => v < 1 }],
    numeric: { label: 'Acqua', unit: 'L', digits: 1 },
  },
  flag('digiuno', 'cibo', 'Pasto saltato o digiuno lungo', true, { sub: 'Acqua e pasti' }),
  flag('alcol_vino_rosso', 'cibo', 'Vino rosso', true, { sub: 'Alcol' }),
  flag('alcol_vino_bianco', 'cibo', 'Vino bianco o bollicine', true, { sub: 'Alcol' }),
  flag('alcol_birra', 'cibo', 'Birra', true, { sub: 'Alcol' }),
  flag('alcol_superalcolici', 'cibo', 'Superalcolici, cocktail', true, { sub: 'Alcol' }),
  {
    id: 'alcoholUnits', group: 'cibo', sub: 'Alcol', kind: 'count', label: 'Bicchieri in tutto', short: 'Bicchieri di alcol', unit: '', max: 15, start: 1, def: true,
    showIf: (fx) => fx.flags.some((f) => f.startsWith('alcol_')),
    say: (v) => `${v} ${v === 1 ? 'bicchiere' : 'bicchieri'}`,
  },
  flag('cibo_cioccolato', 'cibo', 'Cioccolato', true, { sub: 'Cibi' }),
  flag('cibo_formaggi', 'cibo', 'Formaggi stagionati', true, { sub: 'Cibi' }),
  flag('cibo_salumi', 'cibo', 'Salumi, insaccati', true, { sub: 'Cibi' }),
  flag('cibo_agrumi', 'cibo', 'Agrumi', false, { sub: 'Cibi' }),
  flag('cibo_glutammato', 'cibo', 'Glutammato, dado, cibi pronti', false, { sub: 'Cibi' }),
  flag('cibo_dolcificanti', 'cibo', 'Dolcificanti (aspartame)', false, { sub: 'Cibi' }),
  flag('cibo_frutta_secca', 'cibo', 'Frutta secca', false, { sub: 'Cibi' }),
  flag('cibo_fermentati', 'cibo', 'Cibi fermentati o sottaceto', false, { sub: 'Cibi' }),
  flag('cibo_zuccheri', 'cibo', 'Molti dolci', false, { sub: 'Cibi' }),
  flag('cibo_fritti', 'cibo', 'Fritti, cibi molto grassi', false, { sub: 'Cibi' }),

  // ---- Attività ----
  {
    id: 'exercise', group: 'attivita', kind: 'choice', label: 'Attività fisica', options: EXERCISE, def: true,
    say: (v) => (v === 'nessuna' ? 'nessuna attività fisica' : `attività ${lowerFirst(optLabel(EXERCISE, v))}`),
    tests: [{ id: 'sport_intenso', label: 'Attività fisica intensa', test: (v) => v === 'intensa' }],
  },
  {
    id: 'screensH', group: 'attivita', kind: 'hours', label: 'Ore davanti a schermi', short: 'Schermi (ore)', unit: 'h', step: 1, max: 18, start: 6, def: true,
    say: (v) => `${num(v)} h di schermi`,
    tests: [{ id: 'schermi', label: '8 ore di schermi o più', test: (v) => v >= 8 }],
    numeric: { label: 'Schermi', unit: 'h', digits: 1 },
  },

  // ---- Stress ed emozioni ----
  {
    id: 'stress', group: 'stress', kind: 'scale', label: 'Livello di stress', short: 'Stress (0-10)', min: 0, max: 10, def: true,
    say: (v) => `stress ${v}/10`,
    tests: [{ id: 'stress_alto', label: 'Stress alto (7 su 10 o più)', test: (v) => v >= 7 }],
    numeric: { label: 'Stress (0–10)', unit: '', digits: 1 },
  },
  flag('rilassamento', 'stress', 'Rilassamento dopo un periodo di stress', true, { hint: 'Es. inizio del weekend o delle ferie' }),
  flag('emozioni', 'stress', 'Emozioni intense', true, { hint: 'Positive o negative' }),

  // ---- Ambiente ----
  flag('amb_luci', 'ambiente', 'Luci intense o sfarfallanti'),
  flag('amb_sole', 'ambiente', 'Sole forte, riverbero'),
  flag('amb_odori', 'ambiente', 'Odori forti, profumi'),
  flag('amb_rumore', 'ambiente', 'Rumore forte'),
  flag('amb_fumo', 'ambiente', 'Fumo'),
  flag('amb_viaggio', 'ambiente', 'Viaggio'),
  flag('amb_caldo', 'ambiente', 'Ambiente molto caldo', false),
  flag('amb_freddo', 'ambiente', 'Freddo o vento', false),
  flag('amb_fuso', 'ambiente', 'Cambio di fuso orario', false),
  flag('amb_altitudine', 'ambiente', 'Alta quota', false),

  // ---- Corpo e salute ----
  flag('corpo_collo', 'corpo', 'Tensione a collo e spalle'),
  flag('corpo_malattia', 'corpo', 'Malattia o febbre'),
  flag('corpo_occhi', 'corpo', 'Occhi affaticati'),
  flag('corpo_mandibola', 'corpo', 'Denti serrati, mandibola', false),
  flag('corpo_farmaco', 'corpo', 'Nuovo farmaco', false),
];

export const KIND_LABEL = {
  flag: 'Sì / no',
  choice: 'Scelta',
  count: 'Quantità',
  hours: 'Ore',
  scale: 'Livello da 0 a 10',
};

// ---------------------------------------------------------------------------
// Personalizzazione (settings.factors = { vis, order, groupOrder, custom })
// ---------------------------------------------------------------------------

export function customItems(cfg) {
  return ((cfg && cfg.custom) || []).map((c) => ({
    id: c.id,
    group: GROUPS.some((g) => g.id === c.group) ? c.group : 'personali',
    kind: ['flag', 'count', 'scale'].includes(c.kind) ? c.kind : 'flag',
    label: c.label,
    unit: c.unit || '',
    max: c.kind === 'count' ? 50 : undefined,
    min: c.kind === 'scale' ? 0 : undefined,
    def: true,
    custom: true,
    say: c.kind === 'count' ? (v) => `${c.label} ${v}${c.unit ? ` ${c.unit}` : ''}` : c.kind === 'scale' ? (v) => `${c.label} ${v}/10` : undefined,
  }));
}

export function allItems(cfg) {
  return [...ITEMS, ...customItems(cfg)];
}

export function isVisible(item, cfg) {
  const o = cfg && cfg.vis ? cfg.vis[item.id] : undefined;
  return o == null ? item.def !== false : !!o;
}

export function orderedGroups(cfg) {
  const order = (cfg && cfg.groupOrder) || [];
  const known = order.map((id) => GROUPS.find((g) => g.id === id)).filter(Boolean);
  return [...known, ...GROUPS.filter((g) => !order.includes(g.id))];
}

export function groupItems(groupId, cfg, { visibleOnly = false } = {}) {
  const items = allItems(cfg).filter((it) => it.group === groupId);
  const order = (cfg && cfg.order && cfg.order[groupId]) || [];
  const sorted = [
    ...order.map((id) => items.find((it) => it.id === id)).filter(Boolean),
    ...items.filter((it) => !order.includes(it.id)),
  ];
  return visibleOnly ? sorted.filter((it) => isVisible(it, cfg)) : sorted;
}

export function visibleItemIds(cfg) {
  return allItems(cfg).filter((it) => isVisible(it, cfg)).map((it) => it.id);
}

/** Usa la pillola? (serve per non stimare l'ovulazione) */
export function usesPill(cfg) {
  return isVisible(ITEMS.find((it) => it.id === 'pausa_pillola'), cfg);
}

export function newCustomId() {
  return `u_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------------------
// Dati salvati: conversione dal primo formato e lettura
// ---------------------------------------------------------------------------

const V1_VALUES = ['flow', 'sleepH', 'sleepQ', 'coffee', 'tea', 'energy', 'waterL', 'alcoholUnits', 'exercise', 'screensH', 'stress'];
const V1_FLAGS = { sleepIrregular: 'sonno_irregolare', nap: 'riposino', caffeineLess: 'caffeina_meno', letdown: 'rilassamento', emotions: 'emozioni', skippedMeal: 'digiuno' };
const V1_LISTS = {
  foods: (id) => `cibo_${id}`,
  alcohol: (id) => `alcol_${id}`,
  environment: (id) => `amb_${id}`,
  other: (id) => ({ collo: 'corpo_collo', malattia: 'corpo_malattia', nuovo_farmaco: 'corpo_farmaco', mandibola: 'corpo_mandibola', occhi: 'corpo_occhi' }[id] || `corpo_${id}`),
};
const V1_LIST_IDS = {
  foods: ['cioccolato', 'formaggi', 'salumi', 'agrumi', 'glutammato', 'dolcificanti', 'frutta_secca', 'fermentati', 'zuccheri', 'fritti'],
  alcohol: ['vino_rosso', 'vino_bianco', 'birra', 'superalcolici'],
  environment: ['luci', 'sole', 'odori', 'rumore', 'fumo', 'caldo', 'freddo', 'viaggio', 'fuso', 'altitudine'],
  other: ['collo', 'malattia', 'nuovo_farmaco', 'mandibola', 'occhi'],
};

/** Restituisce i fattori nel formato attuale ({ v: 2, values, flags, asked, notes }). */
export function normalizeFactors(f) {
  if (!f) return null;
  if (f.v === 2) {
    return { v: 2, values: { ...(f.values || {}) }, flags: [...(f.flags || [])], asked: [...(f.asked || [])], notes: f.notes || '' };
  }
  const values = {};
  const flags = [];
  const asked = new Set();
  V1_VALUES.forEach((k) => {
    asked.add(k);
    if (f[k] != null) values[k] = f[k];
  });
  Object.entries(V1_FLAGS).forEach(([k, id]) => {
    asked.add(id);
    if (f[k]) flags.push(id);
  });
  if (f.pillBreak != null) {
    asked.add('pausa_pillola');
    if (f.pillBreak) flags.push('pausa_pillola');
  }
  Object.entries(V1_LISTS).forEach(([k, map]) => {
    V1_LIST_IDS[k].forEach((id) => asked.add(map(id)));
    (f[k] || []).forEach((id) => flags.push(map(id)));
  });
  return { v: 2, values, flags, asked: [...asked], notes: f.notes || '' };
}

/** Versione per l'analisi: insiemi per ricerche veloci. */
export function prepareFactors(f) {
  const n = normalizeFactors(f);
  if (!n) return null;
  return { values: n.values, flags: new Set(n.flags), asked: new Set(n.asked), notes: n.notes };
}

export function factorValue(f, id) {
  const n = f && f.v === 2 ? f : normalizeFactors(f);
  return n && n.values[id] != null ? n.values[id] : null;
}

/** Valore di una voce sì/no per un giorno dell'analisi: 1, 0 oppure null (non registrata). */
export function flagOf(day, id) {
  if (!day || !day.fx) return null;
  if (!day.fx.asked.has(id)) return null;
  return day.fx.flags.has(id) ? 1 : 0;
}

export function valueOf(day, id) {
  if (!day || !day.fx) return null;
  const v = day.fx.values[id];
  return v == null ? null : v;
}

export function caffeineFromValues(values) {
  if (!values) return null;
  const { coffee, tea, energy } = values;
  if (coffee == null && tea == null && energy == null) return null;
  return (coffee || 0) * CAFFEINE_MG.coffee + (tea || 0) * CAFFEINE_MG.tea + (energy || 0) * CAFFEINE_MG.energy;
}

// ---------------------------------------------------------------------------
// Riassunti testuali
// ---------------------------------------------------------------------------

function valueText(item, v) {
  if (item.say) return item.say(v);
  if (item.kind === 'choice') return lowerFirst(optLabel(item.options, v));
  return `${lowerFirst(item.label)} ${num(v)}`;
}

/** Riassunto di un gruppo nel modulo (es. "7 h di sonno, qualità buona"). */
export function groupSummary(items, fx) {
  const parts = [];
  for (const it of items) {
    if (it.kind === 'flag') {
      if (fx.flags.includes(it.id)) parts.push(lowerFirst(it.label));
    } else if (fx.values[it.id] != null && (!it.showIf || it.showIf(fx))) {
      parts.push(valueText(it, fx.values[it.id]));
    }
  }
  if (!parts.length) return null;
  const s = parts.join(', ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Riassunto breve per la schermata "Oggi" e il diario. */
export function factorsSummary(f, cfg) {
  const n = normalizeFactors(f);
  if (!n) return '';
  const parts = [];
  if (n.values.sleepH != null) parts.push(`sonno ${num(n.values.sleepH)} h`);
  const mg = caffeineFromValues(n.values);
  if (mg != null) parts.push(`caffeina ${mg} mg`);
  if (n.values.stress != null) parts.push(`stress ${n.values.stress}/10`);
  if (isBleeding(n.values.flow)) parts.push('mestruazioni');
  const items = allItems(cfg);
  const flagged = n.flags.map((id) => items.find((it) => it.id === id)).filter(Boolean).map((it) => lowerFirst(it.label));
  parts.push(...flagged.slice(0, 3));
  if (flagged.length > 3) parts.push(`altri ${flagged.length - 3}`);
  const s = parts.join(', ');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Niente di particolare';
}
