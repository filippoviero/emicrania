// Account e sincronizzazione tra i dispositivi (impostazioni).
import { html, useState } from '../vendor/preact-htm.js';
import { state, showToast } from '../store.js';
import { register, login, logout, syncNow, deleteAccount } from '../sync.js';
import { todayStr, addDays, toDateStr, fmtLong } from '../dates.js';
import { Icon } from './icons.js';
import { Section, Sheet, Field, Notice, Segmented } from './common.js';

function whenText(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const day = toDateStr(d);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (day === todayStr()) return `oggi alle ${hm}`;
  if (day === addDays(todayStr(), -1)) return `ieri alle ${hm}`;
  return `${fmtLong(day)} alle ${hm}`;
}

function AuthSheet({ initialMode, initialUser, onClose }) {
  const [mode, setMode] = useState(initialMode);
  const [user, setUser] = useState(initialUser || '');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const isNew = mode === 'registra';

  const submit = async (ev) => {
    ev.preventDefault();
    setErr(null);
    if (isNew && pass !== pass2) { setErr('Le due password non coincidono.'); return; }
    setBusy(true);
    try {
      if (isNew) await register(user, pass);
      else await login(user, pass);
      showToast(isNew ? 'Account creato: i dati vengono sincronizzati' : 'Accesso eseguito: dati sincronizzati');
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return html`<${Sheet} open=${true} onClose=${onClose} title=${isNew ? 'Crea un account' : 'Accedi'}>
    <${Segmented} label="Tipo" allowNone=${false} value=${mode} onChange=${(v) => { setMode(v); setErr(null); }}
      options=${[{ id: 'accedi', label: 'Ho già un account' }, { id: 'registra', label: 'Nuovo account' }]} />
    <form onSubmit=${submit}>
      <${Field} label="Nome utente" hint=${isNew ? 'Da 3 a 40 caratteri: lettere, numeri, punto o trattino. Non serve l’email.' : null}>
        <input class="input" type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required
          value=${user} onInput=${(e) => setUser(e.currentTarget.value)} placeholder="Es. ele.diario" />
      <//>
      <${Field} label="Password" hint=${isNew ? 'Almeno 8 caratteri. Scegline una che ricordi bene: non si può recuperare.' : null}>
        <input class="input" type="password" name="password" autocomplete=${isNew ? 'new-password' : 'current-password'} required minlength=${isNew ? 8 : 1}
          value=${pass} onInput=${(e) => setPass(e.currentTarget.value)} />
      <//>
      ${isNew ? html`<${Field} label="Ripeti la password">
        <input class="input" type="password" autocomplete="new-password" required value=${pass2} onInput=${(e) => setPass2(e.currentTarget.value)} />
      <//>` : null}
      ${err ? html`<${Notice} kind="danger">${err}<//>` : null}
      <div class="sheet-actions">
        <button type="submit" class="btn btn-primary btn-block" disabled=${busy}>
          ${busy ? 'Attendi, sto proteggendo i dati…' : isNew ? 'Crea account e sincronizza' : 'Accedi e sincronizza'}</button>
      </div>
      <p class="field-hint mt-s">Le giornate già presenti su questo dispositivo vengono unite a quelle dell’account: per lo stesso giorno resta la versione modificata più di recente.</p>
    </form>
  <//>`;
}

function LogoutSheet({ onClose }) {
  const [busy, setBusy] = useState(false);
  const out = async (wipeLocal) => {
    setBusy(true);
    await logout({ wipeLocal });
    showToast(wipeLocal ? 'Uscita eseguita, dati cancellati da questo dispositivo' : 'Uscita eseguita');
    onClose();
  };
  return html`<${Sheet} open=${true} onClose=${onClose} title="Esci dall’account">
    <p>I dati restano nel tuo account e sugli altri dispositivi. Cosa vuoi fare con quelli di questo dispositivo?</p>
    <div class="sheet-actions">
      <button type="button" class="btn btn-primary btn-block" disabled=${busy} onClick=${() => out(false)}>Esci e tienili qui</button>
      <button type="button" class="btn btn-quiet btn-block danger-text" disabled=${busy} onClick=${() => out(true)}>Esci e cancellali da questo dispositivo</button>
    </div>
  <//>`;
}

export function AccountSection() {
  const sy = state.sync;
  const [sheet, setSheet] = useState(null); // 'accedi' | 'registra' | 'esci'
  const [delPass, setDelPass] = useState('');
  const [delErr, setDelErr] = useState(null);
  const [delBusy, setDelBusy] = useState(false);

  const remove = async () => {
    setDelErr(null);
    if (!window.confirm('Eliminare l’account e tutti i dati salvati sul servizio? I dati restano su questo dispositivo.')) return;
    setDelBusy(true);
    try {
      await deleteAccount(delPass);
      setDelPass('');
      showToast('Account eliminato');
    } catch (e) {
      setDelErr(e.message);
    } finally {
      setDelBusy(false);
    }
  };

  const sheets = html`
    ${sheet === 'accedi' || sheet === 'registra' ? html`<${AuthSheet} initialMode=${sheet} initialUser=${sy.user || ''} onClose=${() => setSheet(null)} />` : null}
    ${sheet === 'esci' ? html`<${LogoutSheet} onClose=${() => setSheet(null)} />` : null}`;

  if (!sy.user) {
    return html`<${Section} id="account" title="Account e sincronizzazione" hint="Con un account il diario è lo stesso su telefono e computer, e non si perde se cambi dispositivo.">
      <div class="btn-row">
        <button type="button" class="btn btn-primary" onClick=${() => setSheet('registra')}><${Icon} name="plus" size=${18} /> Crea account</button>
        <button type="button" class="btn" onClick=${() => setSheet('accedi')}>Accedi</button>
      </div>
      <p class="field-hint mt-s">I dati vengono cifrati su questo dispositivo con la tua password prima di essere inviati: al servizio arrivano solo dati illeggibili, che nessun altro può aprire. Per questo la password non si può recuperare.</p>
      ${sheets}
    <//>`;
  }

  let status;
  if (sy.expired) status = html`<span class="sync-state warn"><${Icon} name="alert" size=${16} /> Sessione scaduta</span>`;
  else if (sy.status === 'syncing') status = html`<span class="sync-state"><${Icon} name="refresh" size=${16} /> Sincronizzazione in corso…</span>`;
  else if (sy.status === 'error') status = html`<span class="sync-state warn"><${Icon} name="alert" size=${16} /> ${sy.error}</span>`;
  else if (sy.status === 'offline') status = html`<span class="sync-state"><${Icon} name="cloud" size=${16} /> ${sy.error}</span>`;
  else status = html`<span class="sync-state ok"><${Icon} name="check" size=${16} /> ${sy.lastOk ? `Sincronizzato ${whenText(sy.lastOk)}` : 'Collegato'}</span>`;

  return html`<${Section} id="account" title="Account e sincronizzazione">
    <div class="panel account-card">
      <div class="account-user"><span class="account-avatar" aria-hidden="true">${(sy.user || '?').charAt(0).toUpperCase()}</span>
        <span><span class="row-title">${sy.user}</span><span class="row-sub">${status}</span></span></div>
    </div>
    ${sy.expired ? html`<button type="button" class="btn btn-primary btn-block mt-s" onClick=${() => setSheet('accedi')}>Accedi di nuovo</button>` : html`
      <div class="btn-row mt-s">
        <button type="button" class="btn" disabled=${sy.status === 'syncing'} onClick=${() => syncNow()}><${Icon} name="refresh" size=${18} /> Sincronizza</button>
        <button type="button" class="btn btn-quiet" onClick=${() => setSheet('esci')}>Esci</button>
      </div>`}
    <p class="field-hint mt-s">Le modifiche vengono inviate da sole pochi secondi dopo il salvataggio e scaricate quando apri l’app. Dati cifrati sul dispositivo: al servizio arrivano solo dati illeggibili.</p>
    <details class="disclosure">
      <summary>Elimina l’account</summary>
      <p class="field-hint">Cancella l’account e tutti i dati salvati sul servizio. I dati presenti su questo dispositivo restano.</p>
      <${Field} label="Password">
        <input class="input" type="password" autocomplete="current-password" value=${delPass} onInput=${(e) => setDelPass(e.currentTarget.value)} />
      <//>
      ${delErr ? html`<${Notice} kind="danger">${delErr}<//>` : null}
      <button type="button" class="btn btn-quiet btn-block danger-text mt-s" disabled=${delBusy || !delPass} onClick=${remove}><${Icon} name="trash" size=${18} /> Elimina account</button>
    </details>
    ${sheets}
  <//>`;
}

