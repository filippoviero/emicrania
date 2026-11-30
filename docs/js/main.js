// Avvio dell'app.
import { html, render } from './vendor/preact-htm.js';
import { App } from './app.js';
import { loadAll, setUpdateReady, state, showToast } from './store.js';
import { attachWeather } from './actions.js';
import { checkPushChanged } from './reminder.js';
import { initSync } from './sync.js';
import { todayStr, addDays } from './dates.js';

render(html`<${App} />`, document.getElementById('app'));

loadAll().then(() => {
  initSync().catch((e) => console.warn('Sincronizzazione non avviata', e));
  // Aggiorna il meteo di oggi e ieri se è stato salvato presto o manca.
  [todayStr(), addDays(todayStr(), -1)].forEach((d) => { if (state.entries.has(d)) attachWeather(d, { quiet: true }); });
  if ('serviceWorker' in navigator) checkPushChanged();
});

// ---------- Service worker e aggiornamenti ----------
if ('serviceWorker' in navigator && window.isSecureContext) {
  let waiting = null;
  let reloading = false;
  // Al primo avvio il service worker prende il controllo senza bisogno di ricaricare la pagina.
  const hadController = !!navigator.serviceWorker.controller;
  const offer = (worker) => {
    waiting = worker;
    setUpdateReady(true);
  };
  let registration = null;
  window.addEventListener('emicrania:controlla', async () => {
    if (!registration) { showToast('Aggiornamenti non disponibili in questo browser'); return; }
    try {
      await registration.update();
      if (registration.installing || registration.waiting) showToast('Scarico la nuova versione…');
      else showToast('Hai già l’ultima versione');
    } catch (e) {
      showToast('Controllo non riuscito: verifica la connessione');
    }
  });
  window.addEventListener('emicrania:aggiorna', () => {
    if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
    else window.location.reload();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      if (!reg) return;
      registration = reg;
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) offer(nw);
        });
      });
      // Controlla aggiornamenti quando l'app torna in primo piano.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    } catch (e) {
      console.warn('Service worker non registrato', e);
    }
  });
}

// Quando l'app torna in primo piano dopo la mezzanotte, la schermata "Oggi" deve mostrare il nuovo giorno.
let lastDay = todayStr();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && todayStr() !== lastDay) {
    lastDay = todayStr();
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
});
