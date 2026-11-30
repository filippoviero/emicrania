// Azioni che combinano salvataggio dei dati e recupero del meteo.
import { state, saveEntry, getEntry, updateSettings, setWeatherStatus } from './store.js';
import { resolvePosition, fetchWeather, weatherNeedsUpdate } from './weather.js';
import { diffDays, todayStr } from './dates.js';

const pending = new Set();

/** Aggiunge (o aggiorna) il meteo di una giornata. Non blocca l'interfaccia. */
export async function attachWeather(date, { force = false, quiet = false } = {}) {
  const entry = getEntry(date);
  if (!entry) return false;
  if (diffDays(date, todayStr()) < 0) return false;
  if (!force && !weatherNeedsUpdate(entry)) return false;
  if (pending.has(date)) return false;
  pending.add(date);
  if (!quiet) setWeatherStatus(date, 'loading');
  try {
    const pos = await resolvePosition(state.settings);
    const weather = await fetchWeather(date, pos);
    await saveEntry(date, { weather });
    if (pos.source === 'gps') {
      await updateSettings({
        location: { ...state.settings.location, last: { lat: pos.lat, lon: pos.lon, place: pos.place || null, at: new Date().toISOString() } },
      });
    }
    setWeatherStatus(date, 'ok');
    return true;
  } catch (e) {
    setWeatherStatus(date, e && e.message ? e.message : 'Meteo non disponibile');
    return false;
  } finally {
    pending.delete(date);
  }
}

/** Salva la risposta "No" (giornata senza sintomi). */
export async function saveNoSymptoms(date) {
  await saveEntry(date, { sick: false, attack: null });
  attachWeather(date);
}

export async function saveAttack(date, attack) {
  await saveEntry(date, { sick: true, attack });
  attachWeather(date);
}

export async function saveFactors(date, factors) {
  await saveEntry(date, { factors });
  attachWeather(date);
}

/** Recupera il meteo delle giornate che non lo hanno ancora. */
export async function backfillWeather(onProgress) {
  const missing = [...state.entries.values()]
    .filter((e) => !e.weather && diffDays(e.date, todayStr()) >= 0)
    .map((e) => e.date)
    .sort();
  let done = 0;
  let ok = 0;
  for (const d of missing) {
    // eslint-disable-next-line no-await-in-loop
    if (await attachWeather(d, { force: true, quiet: true })) ok++;
    done++;
    if (onProgress) onProgress(done, missing.length);
  }
  return { total: missing.length, ok };
}
