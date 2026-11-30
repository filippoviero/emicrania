# Diario emicrania

Web app per il telefono (PWA) per tenere il diario dell'emicrania con aura e scoprire i possibili fattori scatenanti.
Funziona anche offline, si installa sulla schermata Home e **tutti i dati restano sul telefono**.

## Cosa fa

**Ogni giorno** la schermata *Oggi* chiede: **“Oggi sei stata male?”**

- **No** → la giornata è registrata, fine. (Facoltativo: compilare i fattori del giorno, utili per l’analisi.)
- **Sì** → si sceglie **Aura**, **Cefalea** o entrambe, poi un breve questionario a passi:
  - **Aura**: disturbi visivi (scotoma scintillante, linee a zig-zag, visione a tunnel, emianopsia…) e parte del campo visivo;
    sintomi sensitivi (parestesie: dove, da che lato, se si spostano), motori, del linguaggio e altri (vertigine, diplopia…);
    ora di inizio, durata, sviluppo graduale, successione dei sintomi, tempo prima della cefalea.
  - **Cefalea**: lato (destra, sinistra, entrambi) e zone su una mappa della testa da toccare
    (frontale, temporale, orbitale, sommità, parietale, occipitale, nuca); tipo di dolore; intensità da 1 a 10;
    sintomi associati (nausea, fotofobia, fonofobia…); durata e quanto ha limitato la giornata.
  - **Prodromi** (irritabilità, tristezza, difficoltà di concentrazione, sbadigli, voglia di cibo…) e quanto tempo prima.
  - **Farmaci** presi, con ora ed efficacia.
  - **Dopo l’attacco** (postdromo) e note.
  - Se il giorno prima c’era già un attacco, chiede se è lo stesso che continua.

**Fattori del giorno** (sezione a parte), divisi in gruppi che si aprono uno alla volta, ciascuno con il riepilogo
di ciò che hai segnato: *Sonno*, *Ciclo*, *Cibo e bevande* (caffeina, acqua e pasti, alcol, cibi), *Attività*,
*Stress ed emozioni*, *Ambiente*, *Corpo e salute* e *I miei fattori*. In ogni gruppo prima i valori (ore, quantità,
livelli), poi le voci sì/no da toccare solo se sono successe.

**Personalizzazione** (*Fattori del giorno → Personalizza*, oppure *Impostazioni → Fattori del giorno*): chi usa l’app
sceglie quali voci vengono chieste, cambia l’ordine di gruppi e voci e aggiunge fattori propri (sì/no, quantità o
livello da 0 a 10) in qualsiasi gruppo. I fattori personali entrano nell’analisi e nel file Excel come gli altri.

**Meteo automatico**: al salvataggio l’app usa la posizione (o una città scelta nelle impostazioni) e scarica da
[Open-Meteo](https://open-meteo.com) temperatura, umidità, pressione, variazioni rispetto al giorno prima, pioggia,
vento, polveri sottili e pollini. La posizione resta sul telefono: vedi *Dati e privacy*.

**Diario**: calendario mensile con intensità, aura e mestruazioni; tocca un giorno per i dettagli.

**Analisi**: frequenza mensile, possibili fattori scatenanti (stesso giorno e giorno prima) con rischio relativo,
intervallo di confidenza e test esatto di Fisher; meteo, sonno, caffeina e stress per fasce; attacchi rispetto alle
mestruazioni (finestra perimestruale ICHD-3); sintomi più frequenti; farmaci ed efficacia con avviso di uso eccessivo;
giorno della settimana e ora di inizio.

**Excel**: *Analisi → Esporta tutto in Excel* (o *Impostazioni → I tuoi dati*) crea un file .xlsx con:
`Diario`, `Analisi trigger` (con formule), `Trigger giorno prima`, `Riepilogo mensile` (con formule), `Ciclo`,
`Farmaci`, `Meteo e valori`, `Dati analisi` (ogni fattore codificato 0/1, pronto per tabelle pivot) e `Legenda`.

**Promemoria serale**: una notifica ogni sera all’ora scelta (19–23).

**Account e sincronizzazione** (facoltativi, *Impostazioni → Account e sincronizzazione*): con un account il diario è
lo stesso su telefono e computer. I dati vengono cifrati sul dispositivo con la password (cifratura end-to-end):
al servizio arrivano solo dati illeggibili e la password non viene mai inviata, per questo non si può recuperare.
Senza account tutto resta solo sul dispositivo, come prima.

## 1. Pubblicare l’app (una volta sola)

L’app è la cartella [`docs/`](docs/): file statici, nessun server.

1. Unisci questo branch in `main`.
2. Su GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch **`main`**, cartella **`/docs`** → *Save*.
3. Dopo un minuto l’app è su `https://filippoviero.github.io/emicrania/`.

> GitHub Pages su un repository **privato** richiede un piano a pagamento. In alternativa puoi rendere pubblico il
> repository (contiene solo il codice: i dati restano sul telefono) oppure pubblicare la cartella `docs` gratis con
> Cloudflare Pages o Netlify collegando il repository (nessun comando di build, cartella di output `docs`).

## 2. Installarla sul telefono

- **iPhone** (Safari): apri il link → **Condividi** → **Aggiungi alla schermata Home**. Aprila sempre dall’icona.
- **Android** (Chrome): apri il link → menu ⋮ → **Installa app**.

Al primo salvataggio il telefono chiede il permesso di usare la posizione (serve solo per il meteo).

## 3. Attivare il promemoria serale

Le notifiche arrivano anche ad app chiusa grazie a un workflow GitHub programmato
([`.github/workflows/promemoria.yml`](.github/workflows/promemoria.yml)).

1. Nell’app installata: **Impostazioni → Promemoria serale** → scegli l’orario → **Attiva le notifiche** e consenti.
2. Tocca **Copia** per copiare il *codice promemoria*.
3. Apri la pagina dei segreti del repository (il link è nell’app):
   **Settings → Secrets and variables → Actions → New repository secret**.
   Name: `PROMEMORIA`, Secret: incolla il codice → *Add secret*.
4. Prova: **Actions → Promemoria serale → Run workflow**. Deve arrivare una notifica di prova.

Note:
- Su iPhone serve iOS 16.4 o successivo e l’app aggiunta alla schermata Home.
- Se cambi orario o reinstalli l’app, genera un nuovo codice e aggiorna il segreto (l’app lo segnala).
- Più telefoni: metti più codici nello stesso segreto, separati da un a capo.
- Il workflow gira ogni ora tra le 17 e le 22 UTC e invia solo quando nel tuo fuso è l’ora scelta
  (gestisce da solo ora legale e solare). GitHub può ritardare le esecuzioni programmate di qualche minuto.
- Nei repository pubblici GitHub sospende i workflow programmati dopo 60 giorni senza attività: il workflow prova
  a mantenersi attivo; se ricevi un’email da GitHub sulla sospensione, riattivalo dalla scheda *Actions*.
- Alternativa senza GitHub: **Impostazioni → Promemoria serale → Alternativa: promemoria nel calendario**
  (evento giornaliero con avviso nel calendario del telefono).

## Dati e privacy

- **Con un account**: il servizio (un Cloudflare Worker con database D1, cartella [`server/`](server/)) riceve solo
  record cifrati con AES-GCM e identificativi opachi. Dalla password il dispositivo ricava, con PBKDF2 (600.000
  iterazioni) e HKDF, una chiave di accesso (l’unica inviata, conservata come impronta) e le chiavi di cifratura, che
  non lasciano mai il dispositivo. Per ogni giornata vince la versione modificata più di recente.

- I dati sono salvati nel telefono (IndexedDB del browser). Nessun account e nessun server: il repository contiene
  solo il codice, e chi apre il link dell’app vede un diario vuoto con i propri dati, mai quelli di altri.
- **Posizione**: viene letta solo quando salvi una giornata, per scaricare il meteo. A Open-Meteo arrivano coordinate
  arrotondate (circa 1 km), senza nome, account o altri dati; le coordinate non vengono salvate nelle giornate né
  incluse nella copia di sicurezza o nel file Excel. Si può togliere il permesso dalle impostazioni del telefono
  oppure usare una *Città fissa* (*Impostazioni → Posizione e meteo*), così il GPS non viene mai usato.
- Il codice del promemoria è salvato come segreto di GitHub: non è visibile nemmeno con il repository pubblico.
- **Fai ogni tanto una copia di sicurezza** (*Impostazioni → I tuoi dati → Copia di sicurezza*, file .json):
  serve per non perdere il diario se cambi telefono o cancelli i dati del browser. Si ripristina con *Ripristina*.

## Come vengono analizzati i dati

- Un **attacco** inizia il primo giorno con sintomi; i giorni successivi dello stesso attacco non contano come nuovi
  esordi e sono esclusi dall’analisi dei fattori.
- Per ogni fattore si confronta la frequenza di esordio nei giorni con e senza il fattore: **rischio relativo** con
  IC 95% (correzione di Haldane–Anscombe se una cella è zero) e **test esatto di Fisher**.
  *Associazione probabile*: p < 0,05 e intervallo sopra 1. *Da tenere d’occhio*: RR ≥ 1,5 e p < 0,25.
- Le voci sì/no non mostrate quel giorno contano come “non registrate”, non come “no”. I fattori personali di tipo
  quantità sono analizzati come “almeno 1”, quelli di tipo livello come “7 o più”, e confrontati anche come valori medi.
- **Finestra perimestruale**: dai 2 giorni prima al 3° giorno delle mestruazioni (ICHD-3). L’inizio delle mestruazioni
  è il primo giorno di flusso senza flusso nei 10 giorni precedenti.
- Servono almeno 1–2 mesi di registrazioni quotidiane (anche dei giorni senza sintomi) per risultati utili.
  Un’associazione non prova una causa: portare il file Excel al neurologo è il modo migliore per usarlo.

## Sviluppo

```
docs/                  l'app (HTML, CSS, moduli JS senza build, service worker)
  js/factors.js        fattori del giorno: gruppi, voci, personalizzazione, lettura dei dati
  js/analysis.js       dataset giornaliero, fattori analizzati, statistiche aggregate
  js/stats.js          Fisher, rischio relativo, Mann–Whitney
  js/export.js         costruzione del file Excel; js/xlsx.js scrive il formato .xlsx
  js/weather.js        posizione e Open-Meteo
  js/reminder.js       notifiche push e promemoria nel calendario
  js/sync.js           account e sincronizzazione cifrata tra dispositivi
  js/ui/               schermate e componenti (Preact + htm)
server/                servizio di account e sincronizzazione (Cloudflare Worker + D1)
.github/workflows/     promemoria serale e pubblicazione del servizio
tests/                 test unitari e test end-to-end nel browser
tools/                 aggiornamento del service worker e generazione icone
```

- Avvio in locale: `npm run serve` e apri `http://localhost:8080`.
- Servizio account (`server/`): `cd server && npm install`, poi `npx wrangler d1 execute emicrania --local --file schema.sql`
  e `npx wrangler dev --local --port 8799 --var ALLOWED_ORIGINS:http://localhost:5555`. Test: `API=http://127.0.0.1:8799 node --test server/test/api.test.mjs`
  e `node tests/sync-e2e.mjs` (due dispositivi simulati). L’app usa il servizio locale se in `localStorage` c’è
  `emicrania:api` con il suo indirizzo.
- Pubblicazione del servizio: automatica a ogni modifica di `server/` su `main` (workflow *Pubblica servizio account*),
  con il segreto `CLOUDFLARE_API_TOKEN` (token Cloudflare dal modello *Edit Cloudflare Workers* più il permesso *D1 Edit*).
- Test: `npm test` (unitari) e `npm run e2e` (richiede Playwright con Chromium).
- **Dopo ogni modifica ai file in `docs/` esegui `npm run sw`**, che aggiorna la lista dei file offline e la versione
  del service worker: così i telefoni ricevono l’aggiornamento (l’app mostra “È pronta una nuova versione”).

Librerie incluse: [Preact](https://preactjs.com) + [htm](https://github.com/developit/htm) (licenza MIT/Apache-2.0),
font [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) (SIL OFL), scelto per la
leggibilità anche quando la vista è disturbata.

---

Questo diario aiuta a riconoscere possibili associazioni ma non sostituisce il parere del medico.
