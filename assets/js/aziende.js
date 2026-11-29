// =====================================================================
//  ELENCO DELLE AZIENDE ANALIZZATE
//  File nella repository: assets/js/aziende.js
//
//  Usato da aziende.html. Carica tutte le schede pubblicate e permette
//  di cercarle, filtrarle per settore e orizzonte e ordinarle.
//  I filtri scelti restano nell'indirizzo della pagina, così un link
//  condiviso mostra la stessa selezione.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import {
  mostraLayout,
  escapeHtml,
  formatNumero,
  formatData,
  percorso,
  votiAziendaHtml,
} from './layout.js';

mostraLayout('aziende');

const elenco = document.getElementById('lista-aziende');
const conteggio = document.getElementById('conteggio');
const campi = {
  testo: document.getElementById('filtro-testo'),
  settore: document.getElementById('filtro-settore'),
  orizzonte: document.getElementById('filtro-orizzonte'),
  ordine: document.getElementById('filtro-ordine'),
};

let aziende = [];

// ---------------------------------------------------------------------
// Messaggi
// ---------------------------------------------------------------------

function mostraErrore(testo) {
  conteggio.textContent = '';
  elenco.innerHTML = `
    <li class="py-6">
      <div class="rounded-md border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800" role="alert">
        <p class="font-semibold">Impossibile caricare le aziende.</p>
        <p class="mt-1">${escapeHtml(testo)}</p>
      </div>
    </li>`;
}

// ---------------------------------------------------------------------
// Righe dell'elenco
// ---------------------------------------------------------------------

function percentuale(valore) {
  const numero = formatNumero(valore, 1, 1);
  return numero === '—' ? numero : `${numero}%`;
}

function coloreSegno(valore) {
  if (valore === null || valore === undefined) return 'text-slate-400';
  if (Number(valore) > 0) return 'text-emerald-700';
  if (Number(valore) < 0) return 'text-red-700';
  return 'text-slate-900';
}

function metricaHtml(etichetta, valoreTesto, classeColore) {
  return `
    <p class="lg:text-right">
      <span class="text-slate-500 lg:sr-only">${etichetta} </span><span class="cifre font-medium ${classeColore}">${valoreTesto}</span>
    </p>`;
}

function rigaAzienda(a) {
  const link = percorso(`azienda.html?slug=${encodeURIComponent(a.slug)}`);
  const dettagli = [a.settore, a.borsa].filter(Boolean).map(escapeHtml).join(', ');
  const pe = formatNumero(a.pe, 1, 1);
  return `
    <li>
      <a href="${link}" class="group block rounded-md px-2 py-5 hover:bg-white lg:grid lg:grid-cols-[minmax(0,2.2fr)_4.5rem_5.5rem_6.5rem_minmax(0,1.9fr)_6.5rem] lg:items-center lg:gap-4">
        <div class="flex min-w-0 items-start gap-4">
          <span class="cifre min-w-[4.75rem] rounded border border-slate-300 bg-white px-2 py-1 text-center text-sm font-semibold text-slate-900">${escapeHtml(a.ticker)}</span>
          <div class="min-w-0">
            <p class="font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(a.nome)}</p>
            <p class="text-sm text-slate-600">${dettagli}</p>
          </div>
        </div>
        <div class="mt-3 flex flex-wrap gap-x-5 gap-y-1 pl-[5.75rem] text-sm lg:contents">
          ${metricaHtml('P/E', pe, pe === '—' ? 'text-slate-400' : 'text-slate-900')}
          ${metricaHtml('Dividend yield', percentuale(a.dividend_yield_pct), a.dividend_yield_pct == null ? 'text-slate-400' : 'text-slate-900')}
          ${metricaHtml('Margine netto', percentuale(a.margine_netto_pct), coloreSegno(a.margine_netto_pct))}
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 pl-[5.75rem] lg:mt-0 lg:pl-0">
          ${votiAziendaHtml(a)}
        </div>
        <p class="mt-2 pl-[5.75rem] text-sm text-slate-500 lg:mt-0 lg:pl-0 lg:text-right">
          <span class="lg:hidden">Aggiornata il </span>${formatData(a.data_ultimo_aggiornamento)}
        </p>
      </a>
    </li>`;
}

// ---------------------------------------------------------------------
// Filtri e ordinamento
// ---------------------------------------------------------------------

function votoMedio(a) {
  const voti = [a.voto_a, a.voto_b, a.voto_c].filter((v) => v !== null && v !== undefined).map(Number);
  return voti.length ? voti.reduce((s, v) => s + v, 0) / voti.length : -1;
}

function leggiFiltriDallIndirizzo() {
  const parametri = new URLSearchParams(location.search);
  campi.testo.value = parametri.get('q') ?? '';
  campi.orizzonte.value = parametri.get('orizzonte') ?? '';
  campi.ordine.value = parametri.get('ordine') ?? 'recenti';
  if (!campi.ordine.value) campi.ordine.value = 'recenti';
  return parametri.get('settore') ?? '';
}

function salvaFiltriNellIndirizzo() {
  const parametri = new URLSearchParams();
  if (campi.testo.value.trim()) parametri.set('q', campi.testo.value.trim());
  if (campi.settore.value) parametri.set('settore', campi.settore.value);
  if (campi.orizzonte.value) parametri.set('orizzonte', campi.orizzonte.value);
  if (campi.ordine.value !== 'recenti') parametri.set('ordine', campi.ordine.value);
  const query = parametri.toString();
  history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

function aggiornaElenco() {
  const testo = campi.testo.value.trim().toLowerCase();
  const settore = campi.settore.value;
  const orizzonte = campi.orizzonte.value;

  const filtrate = aziende.filter((a) => {
    if (testo && !`${a.nome} ${a.ticker}`.toLowerCase().includes(testo)) return false;
    if (settore && a.settore !== settore) return false;
    if (orizzonte && !(a.orizzonte ?? []).includes(orizzonte)) return false;
    return true;
  });

  const ordine = campi.ordine.value;
  filtrate.sort((x, y) => {
    if (ordine === 'nome') return x.nome.localeCompare(y.nome, 'it');
    if (ordine === 'voto') return votoMedio(y) - votoMedio(x) || x.nome.localeCompare(y.nome, 'it');
    return String(y.data_ultimo_aggiornamento).localeCompare(String(x.data_ultimo_aggiornamento));
  });

  salvaFiltriNellIndirizzo();

  if (!aziende.length) {
    conteggio.textContent = '';
    elenco.innerHTML = '<li class="py-8 text-slate-600">Le prime schede sono in preparazione. Nel frattempo puoi partire dalle guide.</li>';
    return;
  }

  conteggio.textContent = filtrate.length === aziende.length
    ? `${aziende.length} ${aziende.length === 1 ? 'azienda' : 'aziende'}`
    : `${filtrate.length} di ${aziende.length} aziende`;

  if (!filtrate.length) {
    elenco.innerHTML = `
      <li class="py-8">
        <p class="text-slate-700">Nessuna azienda corrisponde ai filtri scelti.</p>
        <button type="button" id="azzera-filtri" class="mt-3 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Azzera i filtri</button>
      </li>`;
    document.getElementById('azzera-filtri').addEventListener('click', () => {
      campi.testo.value = '';
      campi.settore.value = '';
      campi.orizzonte.value = '';
      campi.ordine.value = 'recenti';
      aggiornaElenco();
    });
    return;
  }

  elenco.innerHTML = filtrate.map(rigaAzienda).join('');
}

function riempiSettori(settoreScelto) {
  const settori = [...new Set(aziende.map((a) => a.settore).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'it'));
  campi.settore.innerHTML = '<option value="">Tutti i settori</option>'
    + settori.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('');
  if (settori.includes(settoreScelto)) campi.settore.value = settoreScelto;
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function avvia() {
  const settoreScelto = leggiFiltriDallIndirizzo();

  if (problemaConfigurazione) {
    mostraErrore(problemaConfigurazione);
    return;
  }

  try {
    const { data, error } = await supabase
      .from('aziende')
      .select('nome, ticker, borsa, slug, settore, orizzonte, pe, dividend_yield_pct, margine_netto_pct, voto_a, voto_b, voto_c, data_ultimo_aggiornamento')
      .eq('pubblicata', true);

    if (error) {
      mostraErrore(error.message);
      return;
    }
    aziende = data ?? [];
  } catch (errore) {
    console.error(errore);
    mostraErrore('Il database non risponde. Controlla la connessione e riprova.');
    return;
  }

  riempiSettori(settoreScelto);
  aggiornaElenco();

  campi.testo.addEventListener('input', aggiornaElenco);
  campi.settore.addEventListener('change', aggiornaElenco);
  campi.orizzonte.addEventListener('change', aggiornaElenco);
  campi.ordine.addEventListener('change', aggiornaElenco);
  document.getElementById('filtri').addEventListener('submit', (evento) => evento.preventDefault());
}

avvia();
