// Indirizzo del servizio di account e sincronizzazione (cartella server/ del repository).
// Per le prove si può sostituire salvando un altro indirizzo in localStorage alla voce "emicrania:api".
const DEFAULT_API = 'https://emicrania.filippoviero.workers.dev';

export function syncApi() {
  try {
    const custom = localStorage.getItem('emicrania:api');
    if (custom && /^https?:\/\//.test(custom)) return custom.replace(/\/$/, '');
  } catch (e) { /* ignora */ }
  return DEFAULT_API;
}
