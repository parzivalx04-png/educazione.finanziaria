// =====================================================================
//  CONNESSIONE AL DATABASE
//  File nella repository: assets/js/supabase.js
//
//  Crea un unico collegamento a Supabase usato da tutte le pagine.
//  Non serve modificarlo: i dati del progetto stanno in config.js.
// =====================================================================

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config.js';

const url = SUPABASE_URL.trim();
const chiave = SUPABASE_PUBLISHABLE_KEY.trim();

// Motivo per cui il collegamento non può partire (null = tutto a posto).
export const problemaConfigurazione = (() => {
  if (chiave.startsWith('sb_secret_')) {
    return 'In assets/js/config.js è stata inserita la Secret key. Sostituiscila subito con la Publishable key e, su Supabase, genera una nuova Secret key (Settings → API Keys), perché quella attuale è da considerare esposta.';
  }
  if (url.includes('IL-TUO-PROGETTO') || chiave.includes('LA-TUA-CHIAVE')) {
    return 'Il sito non è ancora collegato al database: inserisci l\'URL del progetto e la Publishable key in assets/js/config.js.';
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)) {
    return 'L\'URL in assets/js/config.js non sembra corretto: deve avere la forma https://xxxxxxxx.supabase.co';
  }
  return null;
})();

export const configurato = problemaConfigurazione === null;

export const supabase = configurato ? createClient(url, chiave) : null;
