// Catalogo di tutte le opzioni mostrate nell'app.
// Gli "id" vengono salvati nei dati: non cambiarli, al massimo aggiungerne di nuovi.

// ---------- Aura ----------
export const AURA_VISUAL = [
  { id: 'scintillante', label: 'Luci tremolanti o scintillanti' },
  { id: 'zigzag', label: 'Linee a zig-zag (spettro di fortificazione)' },
  { id: 'scotoma', label: 'Macchia cieca (scotoma)' },
  { id: 'lampi', label: 'Lampi di luce (fotopsie)' },
  { id: 'offuscata', label: 'Vista offuscata' },
  { id: 'tunnel', label: 'Visione a tunnel' },
  { id: 'emianopsia', label: 'Metà del campo visivo mancante' },
  { id: 'distorsioni', label: 'Immagini distorte (forme, dimensioni)' },
  { id: 'mosaico', label: 'Visione frammentata, a mosaico' },
  { id: 'ondulazioni', label: 'Ondulazioni, come aria calda' },
  { id: 'puntini', label: 'Puntini o macchie colorate' },
];

export const VISUAL_FIELD = [
  { id: 'sx', label: 'A sinistra' },
  { id: 'dx', label: 'A destra' },
  { id: 'centro', label: 'Al centro' },
  { id: 'tutto', label: 'In tutto il campo visivo' },
  { id: 'occhio', label: 'In un occhio solo' },
];

export const AURA_SENSORY = [
  { id: 'formicolio', label: 'Formicolio, spilli (parestesie)' },
  { id: 'intorpidimento', label: 'Intorpidimento, poca sensibilità' },
];

export const BODY_AREAS = [
  { id: 'dita', label: 'Dita' },
  { id: 'mano', label: 'Mano' },
  { id: 'braccio', label: 'Braccio' },
  { id: 'viso', label: 'Viso' },
  { id: 'labbra', label: 'Labbra' },
  { id: 'lingua', label: 'Lingua' },
  { id: 'gamba', label: 'Gamba' },
  { id: 'piede', label: 'Piede' },
];

export const SIDES = [
  { id: 'sx', label: 'Sinistra' },
  { id: 'dx', label: 'Destra' },
  { id: 'bil', label: 'Entrambi i lati' },
];

export const AURA_MOTOR = [
  { id: 'debolezza_braccio', label: 'Debolezza a braccio o mano' },
  { id: 'debolezza_gamba', label: 'Debolezza a una gamba' },
  { id: 'debolezza_viso', label: 'Debolezza del viso' },
  { id: 'goffaggine', label: 'Movimenti goffi, poco coordinati' },
];

export const AURA_LANGUAGE = [
  { id: 'trovare_parole', label: 'Difficoltà a trovare le parole' },
  { id: 'parole_sbagliate', label: 'Parole sbagliate o senza senso' },
  { id: 'capire', label: 'Difficoltà a capire gli altri' },
  { id: 'leggere_scrivere', label: 'Difficoltà a leggere o scrivere' },
  { id: 'impastata', label: 'Parola impastata' },
];

export const AURA_OTHER = [
  { id: 'vertigine', label: 'Vertigine' },
  { id: 'acufeni', label: 'Ronzii o fischi alle orecchie' },
  { id: 'udito', label: 'Calo dell’udito' },
  { id: 'diplopia', label: 'Visione doppia' },
  { id: 'instabilita', label: 'Instabilità nel camminare' },
  { id: 'confusione', label: 'Confusione, coscienza ridotta' },
];

export const YES_NO_UNK = [
  { id: 'si', label: 'Sì' },
  { id: 'no', label: 'No' },
  { id: 'nonso', label: 'Non so' },
];

export const AURA_TO_HEADACHE = [
  { id: 'durante', label: 'Già durante l’aura' },
  { id: 'lt30', label: 'Entro 30 minuti' },
  { id: '30_60', label: 'Tra 30 e 60 minuti' },
  { id: 'gt60', label: 'Dopo più di un’ora' },
];

// ---------- Cefalea ----------
export const HEAD_ZONES = [
  { id: 'frontale', label: 'Frontale (fronte)' },
  { id: 'temporale', label: 'Temporale (tempia)' },
  { id: 'orbitale', label: 'Attorno o dietro l’occhio' },
  { id: 'vertice', label: 'Sommità della testa' },
  { id: 'parietale', label: 'Parietale' },
  { id: 'occipitale', label: 'Occipitale' },
  { id: 'cervicale', label: 'Nuca e collo' },
];

export const PAIN_QUALITY = [
  { id: 'pulsante', label: 'Pulsante, martellante' },
  { id: 'oppressivo', label: 'Oppressivo, a cerchio' },
  { id: 'trafittivo', label: 'A fitte, trafittivo' },
  { id: 'sordo', label: 'Sordo, pesante' },
  { id: 'bruciante', label: 'Bruciante' },
  { id: 'scossa', label: 'A scossa' },
];

export function intensityWord(v) {
  if (v == null) return '';
  if (v <= 3) return 'lieve';
  if (v <= 6) return 'moderato';
  if (v <= 8) return 'forte';
  return 'fortissimo';
}

export const ASSOCIATED = [
  { id: 'nausea', label: 'Nausea' },
  { id: 'vomito', label: 'Vomito' },
  { id: 'fotofobia', label: 'Fastidio per la luce' },
  { id: 'fonofobia', label: 'Fastidio per i rumori' },
  { id: 'osmofobia', label: 'Fastidio per gli odori' },
  { id: 'movimento', label: 'Peggiora con il movimento' },
  { id: 'allodinia', label: 'Pelle o capelli dolenti al tatto' },
  { id: 'capogiri', label: 'Capogiri' },
  { id: 'collo', label: 'Dolore al collo' },
  { id: 'autonomici', label: 'Occhio che lacrima o naso chiuso' },
  { id: 'pallore', label: 'Pallore, sudorazione' },
];

export const IMPACT = [
  { id: 'nessuno', label: 'Ho fatto tutto come sempre' },
  { id: 'ridotto', label: 'Ho rallentato' },
  { id: 'interrotto', label: 'Ho dovuto interrompere' },
  { id: 'letto', label: 'Sono rimasta a letto' },
];

// ---------- Prodromi e postdromo ----------
export const PRODROME = [
  { id: 'irritabilita', label: 'Irritabilità' },
  { id: 'tristezza', label: 'Tristezza, umore basso' },
  { id: 'euforia', label: 'Euforia, iperattività' },
  { id: 'ansia', label: 'Ansia, agitazione' },
  { id: 'concentrazione', label: 'Difficoltà a concentrarsi' },
  { id: 'sbadigli', label: 'Sbadigli frequenti' },
  { id: 'stanchezza', label: 'Stanchezza, sonnolenza' },
  { id: 'voglia_cibo', label: 'Voglia di cibi particolari' },
  { id: 'fame', label: 'Più fame del solito' },
  { id: 'inappetenza', label: 'Poco appetito' },
  { id: 'sete', label: 'Sete' },
  { id: 'urinare', label: 'Bisogno di urinare spesso' },
  { id: 'collo_rigido', label: 'Collo rigido' },
  { id: 'sensibilita', label: 'Fastidio per luce, rumori o odori' },
  { id: 'nausea', label: 'Nausea' },
  { id: 'parlare_leggere', label: 'Fatica a parlare o leggere' },
  { id: 'gonfiore', label: 'Gonfiore, ritenzione' },
  { id: 'freddo', label: 'Sensazione di freddo' },
];

export const PRODROME_LEAD = [
  { id: 'lt2', label: 'Meno di 2 ore' },
  { id: '2_12', label: '2–12 ore' },
  { id: '12_24', label: '12–24 ore' },
  { id: '24_48', label: '1–2 giorni' },
];

export const POSTDROME = [
  { id: 'stanchezza', label: 'Stanchezza' },
  { id: 'concentrazione', label: 'Difficoltà a concentrarsi' },
  { id: 'collo_rigido', label: 'Collo rigido' },
  { id: 'luce', label: 'Fastidio per la luce' },
  { id: 'umore_basso', label: 'Umore basso' },
  { id: 'euforia', label: 'Euforia' },
  { id: 'capogiri', label: 'Capogiri' },
  { id: 'testa_dolente', label: 'Testa dolente nei movimenti' },
  { id: 'sbornia', label: 'Sensazione di “post-sbornia”' },
  { id: 'fame', label: 'Fame o sete' },
];

// ---------- Farmaci ----------
// cls: classe usata per la soglia di uso eccessivo (ICHD-3, 8.2)
export const MED_CLASSES = {
  fans: { label: 'Antinfiammatori (FANS)', moh: 15 },
  analgesico: { label: 'Analgesici semplici', moh: 15 },
  combinazione: { label: 'Analgesici combinati', moh: 10 },
  triptano: { label: 'Triptani', moh: 10 },
  gepante: { label: 'Gepanti', moh: null },
  antiemetico: { label: 'Antinausea', moh: null },
  altro: { label: 'Altro', moh: null },
};

export const MEDS = [
  { id: 'ibuprofene', label: 'Ibuprofene', hint: 'Brufen, Moment', cls: 'fans' },
  { id: 'ketoprofene', label: 'Ketoprofene', hint: 'Oki', cls: 'fans' },
  { id: 'naprossene', label: 'Naprossene', hint: 'Momendol', cls: 'fans' },
  { id: 'aspirina', label: 'Acido acetilsalicilico', hint: 'Aspirina', cls: 'fans' },
  { id: 'diclofenac', label: 'Diclofenac', hint: 'Voltaren', cls: 'fans' },
  { id: 'nimesulide', label: 'Nimesulide', hint: 'Aulin', cls: 'fans' },
  { id: 'indometacina', label: 'Indometacina', hint: 'Indoxen', cls: 'fans' },
  { id: 'paracetamolo', label: 'Paracetamolo', hint: 'Tachipirina', cls: 'analgesico' },
  { id: 'combinato', label: 'Analgesico con caffeina', hint: 'es. Neonisidina', cls: 'combinazione' },
  { id: 'sumatriptan', label: 'Sumatriptan', hint: 'Imigran', cls: 'triptano' },
  { id: 'rizatriptan', label: 'Rizatriptan', hint: 'Maxalt', cls: 'triptano' },
  { id: 'zolmitriptan', label: 'Zolmitriptan', hint: 'Zomig', cls: 'triptano' },
  { id: 'eletriptan', label: 'Eletriptan', hint: 'Relpax', cls: 'triptano' },
  { id: 'almotriptan', label: 'Almotriptan', hint: 'Almogran', cls: 'triptano' },
  { id: 'frovatriptan', label: 'Frovatriptan', hint: 'Auradol', cls: 'triptano' },
  { id: 'rimegepant', label: 'Rimegepant', hint: 'Vydura', cls: 'gepante' },
  { id: 'metoclopramide', label: 'Metoclopramide', hint: 'Plasil', cls: 'antiemetico' },
  { id: 'domperidone', label: 'Domperidone', hint: 'Peridon', cls: 'antiemetico' },
];

export const MED_EFFECT = [
  { id: 'nessuno', label: 'Nessun effetto' },
  { id: 'parziale', label: 'Parziale' },
  { id: 'completo', label: 'Passato' },
];

export function medInfo(drug) {
  const known = MEDS.find((m) => m.id === drug);
  if (known) return known;
  return { id: drug, label: drug, cls: 'altro' };
}

// ---------- Fattori del giorno ----------
export const FLOW = [
  { id: 'no', label: 'No' },
  { id: 'spotting', label: 'Spotting' },
  { id: 'leggero', label: 'Flusso leggero' },
  { id: 'medio', label: 'Flusso medio' },
  { id: 'abbondante', label: 'Flusso abbondante' },
];

export const isBleeding = (flow) => flow === 'leggero' || flow === 'medio' || flow === 'abbondante';

export const SLEEP_QUALITY = [
  { id: 1, label: 'Pessima' },
  { id: 2, label: 'Scarsa' },
  { id: 3, label: 'Discreta' },
  { id: 4, label: 'Buona' },
  { id: 5, label: 'Ottima' },
];

export const WATER = [
  { id: 0.75, label: 'Meno di 1 litro' },
  { id: 1.25, label: '1–1,5 litri' },
  { id: 1.75, label: '1,5–2 litri' },
  { id: 2.25, label: 'Più di 2 litri' },
];

export const FOODS = [
  { id: 'cioccolato', label: 'Cioccolato' },
  { id: 'formaggi', label: 'Formaggi stagionati' },
  { id: 'salumi', label: 'Salumi, insaccati' },
  { id: 'agrumi', label: 'Agrumi' },
  { id: 'glutammato', label: 'Glutammato, dado, cibi pronti' },
  { id: 'dolcificanti', label: 'Dolcificanti (aspartame)' },
  { id: 'frutta_secca', label: 'Frutta secca' },
  { id: 'fermentati', label: 'Cibi fermentati o sottaceto' },
  { id: 'zuccheri', label: 'Molti dolci' },
  { id: 'fritti', label: 'Fritti, cibi molto grassi' },
];

export const ALCOHOL = [
  { id: 'vino_rosso', label: 'Vino rosso' },
  { id: 'vino_bianco', label: 'Vino bianco o bollicine' },
  { id: 'birra', label: 'Birra' },
  { id: 'superalcolici', label: 'Superalcolici, cocktail' },
];

export const EXERCISE = [
  { id: 'nessuna', label: 'Nessuna' },
  { id: 'leggera', label: 'Leggera' },
  { id: 'moderata', label: 'Moderata' },
  { id: 'intensa', label: 'Intensa' },
];

export const ENVIRONMENT = [
  { id: 'luci', label: 'Luci intense o sfarfallanti' },
  { id: 'sole', label: 'Sole forte, riverbero' },
  { id: 'odori', label: 'Odori forti, profumi' },
  { id: 'rumore', label: 'Rumore forte' },
  { id: 'fumo', label: 'Fumo' },
  { id: 'caldo', label: 'Ambiente molto caldo' },
  { id: 'freddo', label: 'Freddo o vento' },
  { id: 'viaggio', label: 'Viaggio' },
  { id: 'fuso', label: 'Cambio di fuso orario' },
  { id: 'altitudine', label: 'Alta quota' },
];

export const OTHER = [
  { id: 'collo', label: 'Tensione a collo e spalle' },
  { id: 'malattia', label: 'Malattia o febbre' },
  { id: 'nuovo_farmaco', label: 'Nuovo farmaco' },
  { id: 'mandibola', label: 'Denti serrati, mandibola' },
  { id: 'occhi', label: 'Occhi affaticati' },
];

export const CAFFEINE_MG = { coffee: 80, tea: 40, energy: 80 };

export function caffeineMg(f) {
  if (!f) return null;
  const { coffee, tea, energy } = f;
  if (coffee == null && tea == null && energy == null) return null;
  return (coffee || 0) * CAFFEINE_MG.coffee + (tea || 0) * CAFFEINE_MG.tea + (energy || 0) * CAFFEINE_MG.energy;
}

// ---------- Utilità ----------
export function labelOf(list, id) {
  const o = list.find((x) => x.id === id);
  return o ? o.label : id;
}

export function labelsOf(list, ids) {
  return (ids || []).map((id) => labelOf(list, id));
}

export function attackTypeLabel(attack) {
  if (!attack) return '';
  if (attack.aura && attack.headache) return 'Aura e cefalea';
  if (attack.aura) return 'Aura';
  if (attack.headache) return 'Cefalea';
  return 'Attacco';
}

// Codici meteo WMO → descrizione
const WMO = {
  0: 'Sereno', 1: 'Poco nuvoloso', 2: 'Parzialmente nuvoloso', 3: 'Coperto',
  45: 'Nebbia', 48: 'Nebbia con brina',
  51: 'Pioviggine debole', 53: 'Pioviggine', 55: 'Pioviggine intensa',
  56: 'Pioviggine gelata', 57: 'Pioviggine gelata intensa',
  61: 'Pioggia debole', 63: 'Pioggia', 65: 'Pioggia forte',
  66: 'Pioggia gelata', 67: 'Pioggia gelata forte',
  71: 'Neve debole', 73: 'Neve', 75: 'Neve forte', 77: 'Nevischio',
  80: 'Rovesci deboli', 81: 'Rovesci', 82: 'Rovesci violenti',
  85: 'Rovesci di neve', 86: 'Forti rovesci di neve',
  95: 'Temporale', 96: 'Temporale con grandine', 99: 'Temporale con grandine forte',
};

export function weatherText(code) {
  if (code == null) return '';
  return WMO[code] || 'Variabile';
}
