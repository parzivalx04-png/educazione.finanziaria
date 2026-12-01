// =====================================================================
//  HOMEPAGE
//  File nella repository: assets/js/home.js
//
//  Legge dal database le ultime aziende, guide e indicatori macro
//  pubblicati e li mostra nelle tre sezioni della homepage.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import {
  mostraLayout,
  escapeHtml,
  formatNumero,
  formatData,
  percorso,
  votiAziendaHtml,
  CATEGORIE,
  LIVELLI,
} from './layout.js';

mostraLayout('home');

const elenchi = {
  aziende: document.getElementById('lista-aziende'),
  guide: document.getElementById('lista-guide'),
  macro: document.getElementById('lista-macro'),
};

// ---------------------------------------------------------------------
// Messaggi
// ---------------------------------------------------------------------

function mostraMessaggio(elenco, testoHtml) {
  elenco.innerHTML = `<li class="py-6 text-slate-600">${testoHtml}</li>`;
}

function mostraErrore(elenco, cosa, dettaglio) {
  elenco.innerHTML = `
    <li class="py-6">
      <div class="rounded-md border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800" role="alert">
        <p class="font-semibold">Impossibile caricare ${escapeHtml(cosa)}.</p>
        <p class="mt-1">${escapeHtml(dettaglio)}</p>
      </div>
    </li>`;
}

// ---------------------------------------------------------------------
// Aziende
// ---------------------------------------------------------------------

function rigaAzienda(a) {
  const link = percorso(`azienda.html?slug=${encodeURIComponent(a.slug)}`);
  const dettagli = [a.settore, a.borsa].filter(Boolean).map(escapeHtml).join(', ');
  const data = formatData(a.data_ultimo_aggiornamento);
  return `
    <li>
      <a href="${link}" class="group grid gap-3 rounded-md px-2 py-5 hover:bg-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
        <div class="flex items-start gap-4">
          <span class="cifre min-w-[4.75rem] rounded border border-slate-300 bg-white px-2 py-1 text-center text-sm font-semibold text-slate-900">${escapeHtml(a.ticker)}</span>
          <div class="min-w-0">
            <p class="font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(a.nome)}</p>
            <p class="text-sm text-slate-600">${dettagli}</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 pl-[5.75rem] sm:justify-end sm:gap-x-5 sm:pl-0">
          ${votiAziendaHtml(a)}
          ${data ? `<span class="text-sm text-slate-500">Aggiornata il ${data}</span>` : ''}
        </div>
      </a>
    </li>`;
}

async function caricaAziende() {
  const { data, error } = await supabase
    .from('aziende')
    .select('nome, ticker, borsa, slug, settore, voto_a, voto_b, voto_c, data_ultimo_aggiornamento')
    .eq('pubblicata', true)
    .order('in_evidenza', { ascending: false })
    .order('data_ultimo_aggiornamento', { ascending: false })
    .limit(5);

  if (error) {
    mostraErrore(elenchi.aziende, 'le aziende', error.message);
    return;
  }
  if (!data.length) {
    mostraMessaggio(elenchi.aziende, 'Le prime schede sono in preparazione. Nel frattempo puoi partire dalle guide.');
    return;
  }
  elenchi.aziende.innerHTML = data.map(rigaAzienda).join('');
}

// ---------------------------------------------------------------------
// Guide
// ---------------------------------------------------------------------

function rigaGuida(g) {
  const link = percorso(`guida.html?slug=${encodeURIComponent(g.slug)}`);
  const categoria = CATEGORIE[g.categoria] ?? g.categoria;
  const livello = LIVELLI[g.livello] ?? g.livello;
  return `
    <li>
      <a href="${link}" class="group block rounded-md px-2 py-4 hover:bg-white">
        <p class="text-sm text-slate-500"><span class="font-medium text-slate-700">${escapeHtml(categoria)}</span>, livello ${escapeHtml(livello)}</p>
        <p class="mt-1 font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(g.titolo)}</p>
        ${g.sommario ? `<p class="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-600">${escapeHtml(g.sommario)}</p>` : ''}
      </a>
    </li>`;
}

async function caricaGuide() {
  const { data, error } = await supabase
    .from('guide')
    .select('titolo, slug, categoria, livello, sommario, data_pubblicazione')
    .eq('pubblicato', true)
    .order('in_evidenza', { ascending: false })
    .order('data_pubblicazione', { ascending: false })
    .limit(4);

  if (error) {
    mostraErrore(elenchi.guide, 'le guide', error.message);
    return;
  }
  if (!data.length) {
    mostraMessaggio(elenchi.guide, 'Le prime guide sono in preparazione.');
    return;
  }
  elenchi.guide.innerHTML = data.map(rigaGuida).join('');
}

// ---------------------------------------------------------------------
// Indicatori macro
// ---------------------------------------------------------------------

function valoreConUnita(valore, unita) {
  const numero = formatNumero(valore, unita === '%' ? 1 : 0, 2);
  if (numero === '—') return numero;
  return unita === '%' ? `${numero}%` : `${numero} ${escapeHtml(unita)}`;
}

function rigaMacro(m) {
  let variazione = '';
  if (m.valore_precedente !== null && m.valore_precedente !== undefined) {
    const differenza = Number(m.valore) - Number(m.valore_precedente);
    const freccia = differenza > 0 ? '▲' : differenza < 0 ? '▼' : '=';
    const parola = differenza > 0 ? 'In aumento' : differenza < 0 ? 'In calo' : 'Invariato';
    variazione = `<p class="cifre text-sm text-slate-500"><span aria-hidden="true">${freccia}</span><span class="sr-only">${parola},</span> da ${valoreConUnita(m.valore_precedente, m.unita)}</p>`;
  }
  const data = formatData(m.data_riferimento);
  return `
    <li class="flex items-baseline justify-between gap-4 px-2 py-4">
      <div class="min-w-0">
        <p class="font-semibold text-slate-900">${escapeHtml(m.nome)}</p>
        <p class="text-sm text-slate-500">${escapeHtml(m.area)}${data ? `, dato al ${data}` : ''}</p>
      </div>
      <div class="shrink-0 text-right">
        <p class="cifre text-xl font-semibold text-slate-900">${valoreConUnita(m.valore, m.unita)}</p>
        ${variazione}
      </div>
    </li>`;
}

async function caricaMacro() {
  const { data, error } = await supabase
    .from('indicatori_macro')
    .select('nome, area, valore, valore_precedente, unita, data_riferimento')
    .eq('pubblicato', true)
    .order('ordine', { ascending: true })
    .order('nome', { ascending: true })
    .limit(4);

  if (error) {
    mostraErrore(elenchi.macro, 'gli indicatori', error.message);
    return;
  }
  if (!data.length) {
    mostraMessaggio(elenchi.macro, 'Gli indicatori saranno pubblicati a breve.');
    return;
  }
  elenchi.macro.innerHTML = data.map(rigaMacro).join('');
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function esegui(funzione, elenco, cosa) {
  try {
    await funzione();
  } catch (errore) {
    console.error(errore);
    mostraErrore(elenco, cosa, 'Il database non risponde. Controlla la connessione e i dati in assets/js/config.js.');
  }
}

if (problemaConfigurazione) {
  mostraErrore(elenchi.aziende, 'le aziende', problemaConfigurazione);
  mostraErrore(elenchi.guide, 'le guide', problemaConfigurazione);
  mostraErrore(elenchi.macro, 'gli indicatori', problemaConfigurazione);
} else {
  esegui(caricaAziende, elenchi.aziende, 'le aziende');
  esegui(caricaGuide, elenchi.guide, 'le guide');
  esegui(caricaMacro, elenchi.macro, 'gli indicatori');
}
