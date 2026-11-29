// =====================================================================
//  ACCESSO ALL'AREA RISERVATA
//  File nella repository: assets/js/admin-accesso.js
//
//  Usato da admin/index.html. Fa entrare solo gli account presenti
//  nella tabella "amministratori" del database.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { percorso } from './layout.js';

const PAGINA_PANNELLO = percorso('admin/dashboard.html');

const modulo = document.getElementById('modulo-accesso');
const pulsante = document.getElementById('pulsante-accedi');
const riquadroMessaggio = document.getElementById('messaggio');

function mostraMessaggio(testo, tipo = 'errore') {
  riquadroMessaggio.className = tipo === 'errore'
    ? 'mt-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800'
    : 'mt-5 rounded-md border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700';
  riquadroMessaggio.setAttribute('role', tipo === 'errore' ? 'alert' : 'status');
  riquadroMessaggio.textContent = testo;
}

function traduciErrore(errore) {
  const testo = String(errore?.message ?? '').toLowerCase();
  if (testo.includes('invalid login credentials')) return 'Email o password non corretti.';
  if (testo.includes('email not confirmed')) return 'L\'email di questo account non è confermata. Confermala su Supabase in Authentication → Users.';
  if (testo.includes('rate limit') || testo.includes('too many')) return 'Troppi tentativi ravvicinati. Attendi qualche minuto e riprova.';
  if (testo.includes('fetch') || testo.includes('network')) return 'Il database non risponde. Controlla la connessione a internet e riprova.';
  return `Accesso non riuscito: ${errore?.message ?? 'errore sconosciuto'}`;
}

async function eAmministratore() {
  const { data, error } = await supabase.rpc('is_admin');
  if (error) throw error;
  return data === true;
}

// Messaggi in arrivo da altre pagine (es. dopo l'uscita)
const motivo = new URLSearchParams(location.search).get('motivo');
if (motivo === 'non-autorizzato') {
  mostraMessaggio('Questo account non è registrato come amministratore. Accedi con un account autorizzato.');
} else if (motivo === 'uscita') {
  mostraMessaggio('Sei uscito dall\'area riservata.', 'info');
}

if (problemaConfigurazione) {
  mostraMessaggio(problemaConfigurazione);
  pulsante.disabled = true;
} else {
  // Se sei già collegato come amministratore, vai direttamente al pannello.
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session && motivo !== 'non-autorizzato' && await eAmministratore()) {
      location.replace(PAGINA_PANNELLO);
    }
  } catch (errore) {
    console.error(errore);
  }
}

modulo.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  if (!supabase) return;

  const email = modulo.email.value.trim();
  const password = modulo.password.value;
  if (!email || !password) {
    mostraMessaggio('Inserisci email e password.');
    return;
  }

  pulsante.disabled = true;
  pulsante.textContent = 'Accesso in corso…';

  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      mostraMessaggio(traduciErrore(error));
      return;
    }
    if (!(await eAmministratore())) {
      await supabase.auth.signOut();
      mostraMessaggio('Questo account non è registrato come amministratore.');
      return;
    }
    location.replace(PAGINA_PANNELLO);
  } catch (errore) {
    console.error(errore);
    mostraMessaggio(traduciErrore(errore));
  } finally {
    pulsante.disabled = false;
    pulsante.textContent = 'Accedi';
  }
});
