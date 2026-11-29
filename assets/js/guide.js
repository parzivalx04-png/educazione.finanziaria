// =====================================================================
//  ELENCO DELLE GUIDE
//  File nella repository: assets/js/guide.js
//
//  Usato da guide.html. Mostra le guide pubblicate divise per
//  categoria, in ordine di lettura. Si può scegliere un'area
//  (es. guide.html?categoria=crypto,forex), cercare e filtrare per livello.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { mostraLayout, escapeHtml, formatData, percorso, CATEGORIE } from './layout.js';

mostraLayout('guide');

const AREE = [
  { valore: '', etichetta: 'Tutte', categorie: [] },
  { valore: 'azionario', etichetta: 'Azionario', categorie: ['azionario'] },
  { valore: 'crypto,forex', etichetta: 'Crypto e Forex', categorie: ['crypto', 'forex'] },
  { valore: 'macro', etichetta: 'Macro e finanza personale', categorie: ['macro'] },
];

const DESCRIZIONI = {
  azionario: 'Leggere un bilancio, valutare un\'azienda e costruire una strategia sulle azioni.',
  crypto: 'Come funzionano blockchain e criptovalute, e quali rischi comportano.',
  forex: 'Il mercato delle valute: coppie, leva finanziaria e gestione del rischio.',
  macro: 'Inflazione, tassi d\'interesse, tasse di base e gestione del risparmio.',
};

const ORDINE_CATEGORIE = ['azionario', 'crypto', 'forex', 'macro'];

const elencoGuide = document.getElementById('elenco-guide');
const conteggio = document.getElementById('conteggio');
const schedeAree = document.getElementById('schede-aree');
const campoTesto = document.getElementById('filtro-testo');
const campoLivello = document.getElementById('filtro-livello');

let guide = [];
let categorieScelte = [];

// ---------------------------------------------------------------------
// Aree (schede in alto)
// ---------------------------------------------------------------------

function leggiCategorieDallIndirizzo() {
  const valore = new URLSearchParams(location.search).get('categoria') ?? '';
  return valore.split(',').map((c) => c.trim()).filter((c) => CATEGORIE[c]);
}

function areaAttiva() {
  if (!categorieScelte.length) return '';
  const area = AREE.find((a) => a.categorie.length && categorieScelte.every((c) => a.categorie.includes(c)));
  return area ? area.valore : '';
}

function mostraSchede() {
  const attiva = areaAttiva();
  schedeAree.innerHTML = AREE.map((area) => {
    const scelta = area.valore === attiva;
    return `
      <li>
        <button type="button" data-area="${area.valore}" aria-pressed="${scelta}"
          class="block border-b-2 px-3 py-3 ${scelta ? 'border-slate-900 font-semibold text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'}">${area.etichetta}</button>
      </li>`;
  }).join('');
}

schedeAree.addEventListener('click', (evento) => {
  const pulsante = evento.target.closest('[data-area]');
  if (!pulsante) return;
  const area = AREE.find((a) => a.valore === pulsante.dataset.area);
  categorieScelte = [...area.categorie];
  mostraSchede();
  aggiornaElenco();
});

// ---------------------------------------------------------------------
// Elenco
// ---------------------------------------------------------------------

function salvaFiltriNellIndirizzo() {
  const parametri = new URLSearchParams();
  if (categorieScelte.length) parametri.set('categoria', categorieScelte.join(','));
  if (campoLivello.value) parametri.set('livello', campoLivello.value);
  if (campoTesto.value.trim()) parametri.set('q', campoTesto.value.trim());
  const query = parametri.toString().replace(/%2C/g, ',');
  history.replaceState(null, '', query ? `?${query}` : location.pathname);
}

function confrontaOrdine(x, y) {
  return (x.ordine ?? 0) - (y.ordine ?? 0)
    || String(x.data_pubblicazione ?? '').localeCompare(String(y.data_pubblicazione ?? ''))
    || x.titolo.localeCompare(y.titolo, 'it');
}

function rigaGuida(g) {
  return `
    <li>
      <a href="${percorso(`guida.html?slug=${encodeURIComponent(g.slug)}`)}" class="group grid gap-1 rounded-md px-2 py-4 hover:bg-white sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-6">
        <div class="min-w-0">
          <p class="font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(g.titolo)}</p>
          ${g.sommario ? `<p class="mt-1 line-clamp-2 max-w-[68ch] text-sm leading-relaxed text-slate-600">${escapeHtml(g.sommario)}</p>` : ''}
        </div>
        <p class="text-sm text-slate-500 sm:text-right">
          Livello ${escapeHtml(g.livello)}
          ${g.data_pubblicazione ? `<span class="block">${formatData(g.data_pubblicazione)}</span>` : ''}
        </p>
      </a>
    </li>`;
}

function gruppoHtml(categoria, righe) {
  return `
    <section aria-labelledby="gruppo-${categoria}">
      <div class="border-b border-slate-200 pb-3">
        <h2 id="gruppo-${categoria}" class="font-titolo text-2xl font-semibold text-slate-900">${escapeHtml(CATEGORIE[categoria])}</h2>
        <p class="mt-1 text-sm text-slate-600">${DESCRIZIONI[categoria]}</p>
      </div>
      <ul class="divide-y divide-slate-200">${righe.map(rigaGuida).join('')}</ul>
    </section>`;
}

function aggiornaElenco() {
  salvaFiltriNellIndirizzo();

  if (!guide.length) {
    conteggio.textContent = '';
    elencoGuide.innerHTML = '<p class="text-slate-600">Le prime guide sono in preparazione.</p>';
    return;
  }

  const testo = campoTesto.value.trim().toLowerCase();
  const livello = campoLivello.value;
  const filtrate = guide.filter((g) => {
    if (categorieScelte.length && !categorieScelte.includes(g.categoria)) return false;
    if (livello && g.livello !== livello) return false;
    if (testo && !`${g.titolo} ${(g.tag ?? []).join(' ')}`.toLowerCase().includes(testo)) return false;
    return true;
  });

  conteggio.textContent = `${filtrate.length} ${filtrate.length === 1 ? 'guida' : 'guide'}`;

  if (!filtrate.length) {
    elencoGuide.innerHTML = `
      <div>
        <p class="text-slate-700">Nessuna guida corrisponde ai filtri scelti.</p>
        <button type="button" id="azzera-filtri" class="mt-3 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Mostra tutte le guide</button>
      </div>`;
    document.getElementById('azzera-filtri').addEventListener('click', () => {
      categorieScelte = [];
      campoTesto.value = '';
      campoLivello.value = '';
      mostraSchede();
      aggiornaElenco();
    });
    return;
  }

  elencoGuide.innerHTML = ORDINE_CATEGORIE
    .map((categoria) => {
      const righe = filtrate.filter((g) => g.categoria === categoria).sort(confrontaOrdine);
      return righe.length ? gruppoHtml(categoria, righe) : '';
    })
    .join('');
}

function mostraErrore(testo) {
  conteggio.textContent = '';
  elencoGuide.innerHTML = `
    <div class="rounded-md border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800" role="alert">
      <p class="font-semibold">Impossibile caricare le guide.</p>
      <p class="mt-1">${escapeHtml(testo)}</p>
    </div>`;
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function avvia() {
  categorieScelte = leggiCategorieDallIndirizzo();
  const parametri = new URLSearchParams(location.search);
  campoTesto.value = parametri.get('q') ?? '';
  campoLivello.value = ['base', 'intermedio', 'avanzato'].includes(parametri.get('livello')) ? parametri.get('livello') : '';
  mostraSchede();

  if (problemaConfigurazione) {
    mostraErrore(problemaConfigurazione);
    return;
  }

  try {
    const { data, error } = await supabase
      .from('guide')
      .select('titolo, slug, categoria, livello, sommario, tag, ordine, data_pubblicazione')
      .eq('pubblicato', true);
    if (error) {
      mostraErrore(error.message);
      return;
    }
    guide = data ?? [];
  } catch (errore) {
    console.error(errore);
    mostraErrore('Il database non risponde. Controlla la connessione e riprova.');
    return;
  }

  aggiornaElenco();
  campoTesto.addEventListener('input', aggiornaElenco);
  campoLivello.addEventListener('change', aggiornaElenco);
  document.getElementById('filtri').addEventListener('submit', (evento) => evento.preventDefault());
}

avvia();
