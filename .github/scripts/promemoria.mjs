// Invia il promemoria serale come notifica push al telefono.
// Il segreto PROMEMORIA contiene uno o più "codici promemoria" generati dall'app
// (Impostazioni → Promemoria serale), separati da spazi o a capo.
import webpush from 'web-push';

export function decodeCode(code) {
  const m = String(code).trim().match(/^EMI1\.([A-Za-z0-9_-]+)$/);
  if (!m) throw new Error('codice non valido (deve iniziare con "EMI1.")');
  const data = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
  if (!data.s || !data.s.endpoint || !data.k || !data.p) throw new Error('codice incompleto');
  return data;
}

/** Ora UTC della programmazione che ha avviato il workflow (es. "0 19 * * *" → 19). */
export function scheduledUtcHour(cron) {
  const m = String(cron || '').match(/^\s*\d+\s+(\d+)\s/);
  return m ? Number(m[1]) : null;
}

/** Data/ora della corsa programmata più recente con quell'ora UTC. */
export function scheduledDate(hourUtc, now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc, 0, 0));
  if (d.getTime() > now.getTime() + 5 * 60 * 1000) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

export function localHour(date, timeZone) {
  const s = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(date);
  return Number(s);
}

/** Decide se questa corsa deve inviare il promemoria per il codice dato. */
export function shouldSend(code, schedule, force, now = new Date()) {
  if (force) return { send: true, reason: 'invio manuale' };
  const hUtc = scheduledUtcHour(schedule);
  if (hUtc == null) return { send: false, reason: 'esecuzione non programmata' };
  const tz = code.z || 'Europe/Rome';
  const wanted = Number.isInteger(code.h) ? code.h : 21;
  const local = localHour(scheduledDate(hUtc, now), tz);
  return local === wanted
    ? { send: true, reason: `sono le ${wanted}:00 (${tz})` }
    : { send: false, reason: `ora locale ${local}:00, promemoria impostato alle ${wanted}:00` };
}

export async function main(env = process.env) {
  const raw = (env.PROMEMORIA || '').trim();
  if (!raw) {
    console.log('Nessun segreto PROMEMORIA configurato: niente da inviare.');
    return 0;
  }
  const force = env.FORCE === 'true';
  const codes = raw.split(/\s+/).filter(Boolean);
  let sent = 0;
  let failed = 0;
  for (const [i, text] of codes.entries()) {
    const label = `Codice ${i + 1}`;
    let code;
    try {
      code = decodeCode(text);
    } catch (e) {
      console.error(`${label}: ${e.message}`);
      failed++;
      continue;
    }
    const decision = shouldSend(code, env.SCHEDULE, force);
    if (!decision.send) {
      console.log(`${label}: salto (${decision.reason}).`);
      continue;
    }
    const payload = JSON.stringify({
      type: 'promemoria',
      title: 'Diario emicrania',
      body: force ? 'Notifica di prova: il promemoria serale funziona.' : 'Com’è andata oggi? Registra la tua giornata.',
      url: code.a ? `${code.a}#/oggi` : './#/oggi',
      test: force,
    });
    try {
      await webpush.sendNotification(code.s, payload, {
        TTL: 4 * 3600,
        urgency: 'normal',
        topic: 'promemoria',
        vapidDetails: { subject: code.u || 'mailto:promemoria@diario-emicrania.app', publicKey: code.k, privateKey: code.p },
      });
      console.log(`${label}: notifica inviata (${decision.reason}).`);
      sent++;
    } catch (e) {
      failed++;
      if (e.statusCode === 404 || e.statusCode === 410) {
        console.error(`${label}: l’iscrizione alle notifiche non è più valida (HTTP ${e.statusCode}). ` +
          'Apri l’app → Impostazioni → Promemoria serale, genera un nuovo codice e aggiorna il segreto PROMEMORIA.');
      } else {
        console.error(`${label}: invio non riuscito (${e.statusCode || ''} ${e.body || e.message}).`);
      }
    }
  }
  return failed > 0 && sent === 0 ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().then((code) => process.exit(code));
}
