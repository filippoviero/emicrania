// Utility per le date. Le date dei giorni sono stringhe locali 'YYYY-MM-DD'.

const pad = (n) => String(n).padStart(2, '0');

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayStr() {
  return toDateStr(new Date());
}

/** Data locale a mezzogiorno: evita problemi con il cambio dell'ora legale. */
export function parseDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(str, n) {
  const d = parseDate(str);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Numero di giorni da a → b (b - a). */
export function diffDays(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/** 0 = lunedì … 6 = domenica */
export function weekdayIdx(str) {
  return (parseDate(str).getDay() + 6) % 7;
}

export const WEEKDAYS = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
export const WEEKDAYS_SHORT = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
export const WEEKDAYS_LETTER = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

export function monthKey(str) {
  return str.slice(0, 7);
}

export function monthLabel(key, short = false) {
  const [y, m] = key.split('-').map(Number);
  return short ? `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}` : `${MONTHS[m - 1]} ${y}`;
}

/** "lunedì 30 novembre" (+ anno se diverso da quello corrente) */
export function fmtLong(str, withYear) {
  const d = parseDate(str);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  const base = `${WEEKDAYS[weekdayIdx(str)]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return withYear || !sameYear ? `${base} ${d.getFullYear()}` : base;
}

/** "30 nov" */
export function fmtShort(str, withYear = false) {
  const d = parseDate(str);
  const base = `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

/** "30/11/2026" */
export function fmtNumeric(str) {
  const [y, m, d] = str.split('-');
  return `${d}/${m}/${y}`;
}

/** Etichetta relativa: oggi, ieri, oppure data lunga. */
export function relativeLabel(str) {
  const delta = diffDays(str, todayStr());
  if (delta === 0) return 'oggi';
  if (delta === 1) return 'ieri';
  if (delta === -1) return 'domani';
  return fmtLong(str);
}

export function daysInMonth(year, month1) {
  return new Date(year, month1, 0).getDate();
}

/** Elenco di date tra from e to inclusi. */
export function dateRange(from, to) {
  const out = [];
  if (!from || !to || from > to) return out;
  let d = from;
  while (d <= to) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export function nowTimeStr() {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function hourOf(time) {
  if (!time || !/^\d{1,2}:\d{2}$/.test(time)) return null;
  return Number(time.split(':')[0]);
}
