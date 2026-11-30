// Posizione e meteo (Open-Meteo, gratuito e senza chiave).
// Le coordinate vengono arrotondate a 2 decimali (circa 1 km) prima di essere inviate.
import { addDays, diffDays, todayStr } from './dates.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE = 'https://archive-api.open-meteo.com/v1/archive';
const AIR = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';
const REVERSE = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

const HOURLY = 'temperature_2m,relative_humidity_2m,pressure_msl,surface_pressure,precipitation,cloud_cover,wind_speed_10m,wind_gusts_10m';
const DAILY = 'weather_code,sunshine_duration';
const POLLEN = {
  alder_pollen: 'Ontano', birch_pollen: 'Betulla', grass_pollen: 'Graminacee',
  mugwort_pollen: 'Artemisia', olive_pollen: 'Olivo', ragweed_pollen: 'Ambrosia',
};

const r2 = (x) => Math.round(x * 100) / 100;

async function getJson(url, timeoutMs = 12000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function getGpsPosition(timeout = 12000) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Geolocalizzazione non disponibile'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: r2(pos.coords.latitude), lon: r2(pos.coords.longitude) }),
      (err) => reject(new Error(err && err.code === 1 ? 'Permesso di posizione negato' : 'Posizione non disponibile')),
      { enableHighAccuracy: false, timeout, maximumAge: 30 * 60 * 1000 },
    );
  });
}

/**
 * Restituisce la posizione da usare per il meteo secondo le impostazioni:
 * città scelta a mano, oppure GPS (con ripiego sull'ultima posizione nota).
 */
export async function resolvePosition(settings) {
  const loc = settings.location || {};
  if (loc.mode === 'manual' && loc.manual) return { ...loc.manual, source: 'manuale' };
  try {
    const p = await getGpsPosition();
    let place = null;
    if (loc.last && Math.abs(loc.last.lat - p.lat) < 0.03 && Math.abs(loc.last.lon - p.lon) < 0.03 && loc.last.place) {
      place = loc.last.place;
    } else {
      place = await reverseGeocode(p.lat, p.lon).catch(() => null);
    }
    return { ...p, place, source: 'gps' };
  } catch (err) {
    if (loc.last) return { ...loc.last, source: 'ultima' };
    if (loc.manual) return { ...loc.manual, source: 'manuale' };
    throw err;
  }
}

export async function reverseGeocode(lat, lon) {
  const j = await getJson(`${REVERSE}?latitude=${lat}&longitude=${lon}&localityLanguage=it`, 8000);
  return j.city || j.locality || j.principalSubdivision || null;
}

export async function searchCity(q) {
  const j = await getJson(`${GEOCODE}?name=${encodeURIComponent(q)}&count=6&language=it&format=json`);
  return (j.results || []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: r2(r.latitude),
    lon: r2(r.longitude),
  }));
}

function groupByDay(hourly) {
  const out = new Map();
  const t = hourly.time || [];
  for (let i = 0; i < t.length; i++) {
    const day = t[i].slice(0, 10);
    if (!out.has(day)) out.set(day, []);
    out.get(day).push(i);
  }
  return out;
}

function stat(hourly, key, idx) {
  const arr = hourly[key];
  if (!arr || !idx) return null;
  const v = idx.map((i) => arr[i]).filter((x) => x != null && !Number.isNaN(x));
  if (!v.length) return null;
  return {
    mean: v.reduce((s, x) => s + x, 0) / v.length,
    min: Math.min(...v),
    max: Math.max(...v),
    sum: v.reduce((s, x) => s + x, 0),
    n: v.length,
  };
}

/** Calcola gli aggregati giornalieri (con variazioni rispetto al giorno prima). */
export function aggregate(json, date) {
  const h = json.hourly || {};
  const days = groupByDay(h);
  const today = days.get(date);
  const prev = days.get(addDays(date, -1));
  const t = stat(h, 'temperature_2m', today);
  const rh = stat(h, 'relative_humidity_2m', today);
  const p = stat(h, 'pressure_msl', today);
  if (!t || !p || t.n < 12) return null; // dati incompleti
  const ps = stat(h, 'surface_pressure', today);
  const tPrev = stat(h, 'temperature_2m', prev);
  const pPrev = stat(h, 'pressure_msl', prev);
  const prec = stat(h, 'precipitation', today);
  const cloud = stat(h, 'cloud_cover', today);
  const wind = stat(h, 'wind_speed_10m', today);
  const gust = stat(h, 'wind_gusts_10m', today);
  let code = null;
  let sunshineH = null;
  if (json.daily && json.daily.time) {
    const i = json.daily.time.indexOf(date);
    if (i >= 0) {
      code = json.daily.weather_code ? json.daily.weather_code[i] : null;
      const s = json.daily.sunshine_duration ? json.daily.sunshine_duration[i] : null;
      sunshineH = s != null ? s / 3600 : null;
    }
  }
  const one = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return {
    tMean: one(t.mean),
    tMin: one(t.min),
    tMax: one(t.max),
    tDelta: tPrev ? one(t.mean - tPrev.mean) : null,
    rhMean: rh ? Math.round(rh.mean) : null,
    rhMin: rh ? Math.round(rh.min) : null,
    rhMax: rh ? Math.round(rh.max) : null,
    pMean: one(p.mean),
    pMin: one(p.min),
    pMax: one(p.max),
    pDelta: pPrev ? one(p.mean - pPrev.mean) : null,
    pSurface: ps ? one(ps.mean) : null,
    precip: prec ? one(prec.sum) : null,
    cloudMean: cloud ? Math.round(cloud.mean) : null,
    windMax: wind ? Math.round(wind.max) : null,
    gustMax: gust ? Math.round(gust.max) : null,
    code,
    sunshineH: one(sunshineH),
    tz: json.timezone || null,
  };
}

function weatherUrl(base, lat, lon, date, withDaily = true) {
  return `${base}?latitude=${lat}&longitude=${lon}&hourly=${HOURLY}${withDaily ? `&daily=${DAILY}` : ''}` +
    `&timezone=auto&start_date=${addDays(date, -1)}&end_date=${date}`;
}

async function fetchAir(lat, lon, date) {
  const age = diffDays(date, todayStr());
  if (age > 90 || age < 0) return {};
  try {
    const keys = ['pm2_5', 'european_aqi', ...Object.keys(POLLEN)].join(',');
    const j = await getJson(`${AIR}?latitude=${lat}&longitude=${lon}&hourly=${keys}&timezone=auto&start_date=${date}&end_date=${date}`, 10000);
    const h = j.hourly || {};
    const idx = groupByDay(h).get(date);
    const pm = stat(h, 'pm2_5', idx);
    const aqi = stat(h, 'european_aqi', idx);
    let pollenMax = null;
    let pollenType = null;
    for (const [k, name] of Object.entries(POLLEN)) {
      const s = stat(h, k, idx);
      if (s && (pollenMax == null || s.max > pollenMax)) {
        pollenMax = s.max;
        pollenType = s.max > 0 ? name : null;
      }
    }
    return {
      pm25: pm ? Math.round(pm.mean * 10) / 10 : null,
      aqiMax: aqi ? Math.round(aqi.max) : null,
      pollenMax: pollenMax != null ? Math.round(pollenMax) : null,
      pollenType,
    };
  } catch (e) {
    return {};
  }
}

/** Meteo del giorno `date` per la posizione indicata. */
export async function fetchWeather(date, pos) {
  const today = todayStr();
  const age = diffDays(date, today);
  if (age < 0) throw new Error('Data futura');
  const order = age <= 60 ? [FORECAST, ARCHIVE] : [ARCHIVE, FORECAST];
  let data = null;
  let lastErr = null;
  for (const base of order) {
    // Se il servizio rifiuta i dati giornalieri (codice meteo, ore di sole), riprova solo con i dati orari.
    for (const withDaily of [true, false]) {
      try {
        const json = await getJson(weatherUrl(base, pos.lat, pos.lon, date, withDaily));
        data = aggregate(json, date);
        break;
      } catch (e) {
        lastErr = e;
        if (!/HTTP 400/.test(e.message)) break;
      }
    }
    if (data) break;
  }
  if (!data) throw lastErr || new Error('Meteo non disponibile per questa data');
  const air = await fetchAir(pos.lat, pos.lon, date);
  return {
    ...data,
    ...air,
    lat: pos.lat,
    lon: pos.lon,
    place: pos.place || null,
    source: pos.source || null,
    fetchedAt: new Date().toISOString(),
  };
}

/** Il meteo salvato va aggiornato? (giornate recenti salvate presto vengono riprese più tardi) */
export function weatherNeedsUpdate(entry) {
  if (!entry) return false;
  const w = entry.weather;
  if (!w) return true;
  const age = diffDays(entry.date, todayStr());
  if (age > 1) return false;
  const fetched = new Date(w.fetchedAt).getTime();
  return Date.now() - fetched > 3 * 3600 * 1000;
}
