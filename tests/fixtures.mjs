// Dati sintetici realistici per i test: ~4 mesi di diario con alcuni fattori scatenanti "veri".
import { addDays } from '../docs/js/dates.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeEntries({ days = 120, end = '2026-11-29', seed = 7 } = {}) {
  const rand = rng(seed);
  const start = addDays(end, -(days - 1));
  const entries = [];
  let pressure = 1015;
  let temp = 14;
  const periodStarts = new Set();
  for (let d = addDays(start, 3); d <= end; d = addDays(d, 28 + Math.floor(rand() * 3))) periodStarts.add(d);
  let prevSick = false;
  let prevPressure = pressure;
  let prevTemp = temp;
  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    if (rand() < 0.06) continue; // qualche giorno non registrato
    // meteo
    prevPressure = pressure;
    prevTemp = temp;
    pressure += (rand() - 0.5) * 9;
    pressure = Math.max(990, Math.min(1035, pressure));
    temp += (rand() - 0.5) * 5;
    const rh = Math.round(55 + rand() * 40);
    // ciclo
    let flow = 'no';
    let cycleRel = null;
    for (const s of periodStarts) {
      const k = Math.round((Date.parse(date) - Date.parse(s)) / 86400000);
      if (k >= 0 && k < 5) flow = k === 0 ? 'medio' : k < 3 ? 'abbondante' : 'leggero';
      if (k >= -2 && k <= 2) cycleRel = k;
    }
    const sleepH = Math.round((5 + rand() * 4) * 2) / 2;
    const stress = Math.floor(rand() * 11);
    const coffee = Math.floor(rand() * 4);
    const alcohol = rand() < 0.15 ? ['vino_rosso'] : [];
    const pDelta = Math.round((pressure - prevPressure) * 10) / 10;
    // probabilità di attacco con veri fattori
    let p = 0.08;
    if (sleepH < 6) p += 0.18;
    if (cycleRel != null) p += 0.3;
    if (pDelta <= -4) p += 0.12;
    if (stress >= 8) p += 0.08;
    const sick = rand() < (prevSick ? 0.35 : p);
    const aura = sick && rand() < 0.55;
    const headache = sick && (!aura || rand() < 0.8);
    const attack = sick ? {
      aura,
      headache: headache || !aura,
      continuation: prevSick ? true : null,
      auraData: aura ? {
        visual: rand() < 0.7 ? ['scintillante', 'zigzag'] : ['scotoma'],
        visualField: rand() < 0.5 ? 'sx' : 'dx',
        sensory: rand() < 0.3 ? ['formicolio'] : [],
        sensoryAreas: ['mano', 'viso'],
        sensorySide: 'dx',
        sensoryMarch: 'si',
        motor: [],
        motorSide: null,
        language: rand() < 0.2 ? ['trovare_parole'] : [],
        other: [],
        start: '09:30',
        durationMin: 20 + Math.floor(rand() * 40),
        gradual: 'si',
        succession: 'nonso',
        headacheAfter: 'lt30',
      } : null,
      headacheData: (headache || !aura) ? {
        side: rand() < 0.6 ? 'sx' : 'bil',
        sideShift: false,
        zones: rand() < 0.5 ? ['frontale', 'orbitale'] : ['temporale'],
        quality: ['pulsante'],
        intensity: 3 + Math.floor(rand() * 7),
        associated: ['nausea', 'fotofobia'],
        start: rand() < 0.5 ? '07:15' : '15:40',
        durationH: 2 + Math.floor(rand() * 20) / 2,
        ongoing: false,
        impact: 'interrotto',
      } : null,
      prodrome: rand() < 0.6 ? ['sbadigli', 'irritabilita'] : [],
      prodromeLead: '2_12',
      postdrome: ['stanchezza'],
      meds: rand() < 0.7 ? [{ drug: rand() < 0.5 ? 'ibuprofene' : 'sumatriptan', time: '10:00', effect: rand() < 0.6 ? 'completo' : 'parziale' }] : [],
      notes: i % 17 === 0 ? 'Nota & prova <xml> "virgolette"' : '',
    } : null;
    const factors = rand() < 0.9 ? {
      flow,
      sleepH,
      sleepQ: 1 + Math.floor(rand() * 5),
      sleepIrregular: rand() < 0.2,
      nap: false,
      coffee,
      tea: rand() < 0.3 ? 1 : 0,
      energy: 0,
      caffeineLess: false,
      stress,
      letdown: false,
      emotions: rand() < 0.1,
      skippedMeal: rand() < 0.15,
      waterL: [0.75, 1.25, 1.75, 2.25][Math.floor(rand() * 4)],
      foods: rand() < 0.2 ? ['cioccolato'] : [],
      alcohol,
      alcoholUnits: alcohol.length ? 1 + Math.floor(rand() * 2) : null,
      exercise: ['nessuna', 'leggera', 'moderata', 'intensa'][Math.floor(rand() * 4)],
      screensH: 4 + Math.floor(rand() * 6),
      environment: rand() < 0.1 ? ['luci'] : [],
      other: [],
      notes: '',
    } : null;
    entries.push({
      date,
      sick,
      attack,
      factors,
      weather: {
        tMean: Math.round(temp * 10) / 10,
        tMin: Math.round((temp - 4) * 10) / 10,
        tMax: Math.round((temp + 5) * 10) / 10,
        tDelta: Math.round((temp - prevTemp) * 10) / 10,
        rhMean: rh,
        pMean: Math.round(pressure * 10) / 10,
        pDelta,
        precip: rand() < 0.3 ? Math.round(rand() * 120) / 10 : 0,
        gustMax: Math.round(10 + rand() * 40),
        cloudMean: Math.round(rand() * 100),
        sunshineH: Math.round(rand() * 80) / 10,
        code: 3,
        pm25: Math.round(rand() * 40),
        pollenMax: 0,
        place: 'Milano',
        lat: 45.46,
        lon: 9.19,
        fetchedAt: `${date}T21:00:00.000Z`,
      },
      createdAt: `${date}T21:00:00.000Z`,
      updatedAt: `${date}T21:00:00.000Z`,
    });
    prevSick = sick;
  }
  return entries;
}
