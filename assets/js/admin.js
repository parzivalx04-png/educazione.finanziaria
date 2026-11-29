// =====================================================================
//  PANNELLO DI AMMINISTRAZIONE
//  File nella repository: assets/js/admin.js
//
//  Usato da admin/dashboard.html. Controlla che chi entra sia un
//  amministratore, poi permette di creare, modificare ed eliminare:
//  - le schede delle aziende e le loro note di aggiornamento
//  - le guide
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { escapeHtml, formatData, percorso, CATEGORIE } from './layout.js';

const PAGINA_ACCESSO = percorso('admin/index.html');
const vista = document.getElementById('vista');

let modificheNonSalvate = false;
let uscitaInCorso = false;
let avvisoInSospeso = null;
let hashCorrente = location.hash;

// ---------------------------------------------------------------------
// Valori proposti nei menu
// ---------------------------------------------------------------------

const BORSE = ['NASDAQ', 'NYSE', 'AMEX', 'MIL', 'XETR', 'EURONEXT', 'LSE', 'SIX', 'TSX'];

const SETTORI = [
  'Solare', 'Energia', 'Tecnologia', 'Industria', 'Finanza', 'Salute', 'Beni di consumo',
  'Telecomunicazioni', 'Materie prime', 'Immobiliare', 'Utility', 'Altro',
];

const VALUTE = ['USD', 'EUR', 'GBP', 'CHF', 'CAD', 'JPY', 'SEK', 'DKK', 'NOK', 'HKD', 'CNY'];

const LIVELLI_GUIDA = [['base', 'Base'], ['intermedio', 'Intermedio'], ['avanzato', 'Avanzato']];

const TIPI_NOTA = {
  revisione: 'Revisione dell\'analisi',
  trimestrale: 'Trimestrale',
  notizia: 'Notizia',
  catalizzatore: 'Catalizzatore',
  altro: 'Altro',
};

const AIUTO_MARKDOWN = 'Puoi usare Markdown: ## titoletto, **grassetto**, - elenco puntato.';
const AIUTO_MARKDOWN_GUIDA = 'Markdown: ## titoletto, **grassetto**, - elenco puntato, [testo del link](https://...), ![descrizione](https://indirizzo-immagine).';

// ---------------------------------------------------------------------
// Campi della scheda azienda (stessi nomi delle colonne del database)
// ---------------------------------------------------------------------

const SEZIONI_AZIENDA = [
  {
    id: 'anagrafica',
    titolo: 'Anagrafica',
    campi: [
      { nome: 'nome', etichetta: 'Nome dell\'azienda', tipo: 'testo', obbligatorio: true, segnaposto: 'es. First Solar' },
      { nome: 'ticker', etichetta: 'Ticker', tipo: 'maiuscolo', obbligatorio: true, massimo: 15, segnaposto: 'es. FSLR' },
      { nome: 'borsa', etichetta: 'Borsa', tipo: 'maiuscolo', obbligatorio: true, massimo: 20, elenco: 'elenco-borse', aiuto: 'Codice TradingView: NASDAQ, NYSE, MIL, XETR…' },
      { nome: 'valuta', etichetta: 'Valuta', tipo: 'scelta', obbligatorio: true, opzioni: VALUTE.map((v) => [v, v]) },
      { nome: 'settore', etichetta: 'Settore', tipo: 'testo', obbligatorio: true, elenco: 'elenco-settori' },
      { nome: 'industria', etichetta: 'Industria', tipo: 'testo', segnaposto: 'es. Moduli fotovoltaici' },
      { nome: 'paese', etichetta: 'Paese', tipo: 'testo', segnaposto: 'es. Stati Uniti' },
      { nome: 'sito_web', etichetta: 'Sito ufficiale', tipo: 'url', segnaposto: 'https://' },
      { nome: 'logo_url', etichetta: 'Indirizzo del logo', tipo: 'url', pieno: true, segnaposto: 'https://', aiuto: 'Link a un\'immagine del logo. Facoltativo.' },
      { nome: 'descrizione_business', etichetta: 'Descrizione del business', tipo: 'area', righe: 5, pieno: true, aiuto: 'Cosa fa l\'azienda, come guadagna, chi sono i clienti.' },
    ],
  },
  {
    id: 'prezzo',
    titolo: 'Prezzo di riferimento',
    descrizione: 'Prezzi nella valuta indicata sopra. Usa la virgola per i decimali, senza punti per le migliaia (es. 1234,50). La capitalizzazione è in miliardi (mld).',
    griglia: 'numeri',
    campi: [
      { nome: 'prezzo_riferimento', etichetta: 'Prezzo', tipo: 'numero', minimo: 0 },
      { nome: 'data_prezzo', etichetta: 'Data del prezzo', tipo: 'data' },
      { nome: 'minimo_52_sett', etichetta: 'Min. 52 settimane', tipo: 'numero', minimo: 0 },
      { nome: 'massimo_52_sett', etichetta: 'Max. 52 settimane', tipo: 'numero', minimo: 0 },
      { nome: 'capitalizzazione_mld', etichetta: 'Capitalizzazione (mld)', tipo: 'numero' },
    ],
  },
  {
    id: 'analisi-a',
    titolo: 'Analisi A: bilancio e numeri',
    descrizione: 'Le percentuali si scrivono come numero: 12,5 significa 12,5%. Il free cash flow è in miliardi (mld).',
    griglia: 'numeri',
    campi: [
      { nome: 'pe', etichetta: 'P/E', tipo: 'numero' },
      { nome: 'pe_forward', etichetta: 'P/E forward', tipo: 'numero' },
      { nome: 'ev_ebitda', etichetta: 'EV/EBITDA', tipo: 'numero' },
      { nome: 'debito_equity', etichetta: 'Debito/Equity', tipo: 'numero' },
      { nome: 'roe_pct', etichetta: 'ROE %', tipo: 'numero' },
      { nome: 'roic_pct', etichetta: 'ROIC %', tipo: 'numero' },
      { nome: 'crescita_ricavi_pct', etichetta: 'Crescita ricavi %', tipo: 'numero' },
      { nome: 'dividend_yield_pct', etichetta: 'Dividend yield %', tipo: 'numero', minimo: 0 },
      { nome: 'margine_lordo_pct', etichetta: 'Margine lordo %', tipo: 'numero' },
      { nome: 'margine_operativo_pct', etichetta: 'Margine operativo %', tipo: 'numero' },
      { nome: 'margine_netto_pct', etichetta: 'Margine netto %', tipo: 'numero' },
      { nome: 'fcf_mld', etichetta: 'Free cash flow (mld)', tipo: 'numero' },
      { nome: 'voto_a', etichetta: 'Voto A', tipo: 'voto' },
      { nome: 'analisi_fondamentale', etichetta: 'Analisi del bilancio', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
    ],
  },
  {
    id: 'analisi-b',
    titolo: 'Analisi B: modello di business e rischi',
    campi: [
      { nome: 'moat', etichetta: 'Vantaggio competitivo (moat)', tipo: 'scelta', opzioni: [['', 'Non indicato'], ['Ampio', 'Ampio'], ['Stretto', 'Stretto'], ['Assente', 'Assente']] },
      { nome: 'rischio_regolatorio', etichetta: 'Rischio regolatorio', tipo: 'scelta', opzioni: [['', 'Non indicato'], ['Basso', 'Basso'], ['Medio', 'Medio'], ['Alto', 'Alto']] },
      { nome: 'voto_b', etichetta: 'Voto B', tipo: 'voto' },
      { nome: 'punti_di_forza', etichetta: 'Punti di forza', tipo: 'lista', righe: 5, aiuto: 'Un punto per riga.' },
      { nome: 'rischi', etichetta: 'Rischi', tipo: 'lista', righe: 5, aiuto: 'Un punto per riga.' },
      { nome: 'analisi_qualitativa', etichetta: 'Analisi qualitativa', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
    ],
  },
  {
    id: 'analisi-c',
    titolo: 'Analisi C: mercato e catalizzatori',
    campi: [
      { nome: 'orizzonte', etichetta: 'Orizzonte temporale', tipo: 'spunte', opzioni: ['Intraday', 'Medio periodo', 'Lungo periodo'] },
      { nome: 'voto_c', etichetta: 'Voto C', tipo: 'voto' },
      { nome: 'kpi_da_monitorare', etichetta: 'KPI da monitorare', tipo: 'area', righe: 3, pieno: true },
      { nome: 'analisi_mercato', etichetta: 'Analisi di mercato', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
    ],
  },
  {
    id: 'sintesi',
    titolo: 'Sintesi e pubblicazione',
    campi: [
      { nome: 'tesi_investimento', etichetta: 'Tesi di investimento', tipo: 'area', righe: 5, pieno: true, aiuto: 'In poche righe: perché l\'azienda è interessante e cosa smentirebbe la tesi.' },
      { nome: 'data_ultimo_aggiornamento', etichetta: 'Data ultimo aggiornamento', tipo: 'data', obbligatorio: true, aiuto: 'Mostrata ai visitatori sulla scheda.' },
      { nome: 'prossima_revisione', etichetta: 'Prossima revisione', tipo: 'data', aiuto: 'Promemoria interno, es. la prossima trimestrale.' },
      { nome: 'slug', etichetta: 'Indirizzo della pagina', tipo: 'testo', aiuto: 'Lascialo vuoto: viene creato dal nome (es. first-solar).' },
      { nome: 'simbolo_tradingview', etichetta: 'Simbolo TradingView', tipo: 'maiuscolo', aiuto: 'Lascialo vuoto: viene creato da borsa e ticker (es. NASDAQ:FSLR).' },
      { nome: 'in_evidenza', etichetta: 'In evidenza', tipo: 'interruttore', spiegazione: 'Mostra questa scheda per prima in homepage.' },
      { nome: 'pubblicata', etichetta: 'Pubblicata', tipo: 'interruttore', spiegazione: 'Visibile a tutti i visitatori. Se non è spuntata, la scheda resta una bozza.' },
    ],
  },
];

// ---------------------------------------------------------------------
// Campi della guida (stessi nomi delle colonne del database)
// ---------------------------------------------------------------------

const SEZIONI_GUIDA = [
  {
    id: 'guida-contenuto',
    titolo: 'Contenuto',
    campi: [
      { nome: 'titolo', etichetta: 'Titolo', tipo: 'testo', obbligatorio: true, minimoCaratteri: 3, massimo: 200, pieno: true, segnaposto: 'es. Che cos\'è l\'inflazione e perché ti riguarda' },
      { nome: 'categoria', etichetta: 'Categoria', tipo: 'scelta', obbligatorio: true, opzioni: Object.entries(CATEGORIE) },
      { nome: 'livello', etichetta: 'Livello', tipo: 'scelta', obbligatorio: true, opzioni: LIVELLI_GUIDA },
      { nome: 'sommario', etichetta: 'Sommario', tipo: 'area', righe: 3, pieno: true, massimo: 500, aiuto: 'Due o tre frasi mostrate negli elenchi e in cima alla guida. Massimo 500 caratteri.' },
      { nome: 'contenuto', etichetta: 'Testo della guida', tipo: 'area', righe: 22, pieno: true, seVuoto: '', aiuto: AIUTO_MARKDOWN_GUIDA },
    ],
  },
  {
    id: 'guida-pubblicazione',
    titolo: 'Organizzazione e pubblicazione',
    campi: [
      { nome: 'ordine', etichetta: 'Posizione nel percorso', tipo: 'numero', intero: true, minimo: 0, seVuoto: 0, aiuto: 'Nella stessa categoria i numeri più bassi vengono prima (1, 2, 3…). Lascia 0 se l\'ordine non conta.' },
      { nome: 'tag', etichetta: 'Parole chiave', tipo: 'etichette', aiuto: 'Separate da una virgola, es. risparmio, inflazione' },
      { nome: 'immagine_url', etichetta: 'Immagine di copertina', tipo: 'url', pieno: true, segnaposto: 'https://', aiuto: 'Link a un\'immagine. Facoltativo.' },
      { nome: 'slug', etichetta: 'Indirizzo della pagina', tipo: 'testo', pieno: true, aiuto: 'Lascialo vuoto: viene creato dal titolo (es. che-cos-e-l-inflazione).' },
      { nome: 'in_evidenza', etichetta: 'In evidenza', tipo: 'interruttore', spiegazione: 'Mostra questa guida per prima in homepage.' },
      { nome: 'pubblicato', etichetta: 'Pubblicata', tipo: 'interruttore', spiegazione: 'Visibile a tutti i visitatori. Se non è spuntata, la guida resta una bozza.' },
    ],
  },
];

// ---------------------------------------------------------------------
// Stili ricorrenti
// ---------------------------------------------------------------------

const CLASSE_CAMPO = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20';
const CLASSE_ETICHETTA = 'block text-sm font-semibold text-slate-700';
const CLASSE_PRIMARIO = 'inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60';
const CLASSE_SECONDARIO = 'inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60';
const CLASSE_PERICOLO = 'inline-flex items-center justify-center rounded-md border border-red-300 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-wait disabled:opacity-60';

// ---------------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------------

function oggi() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Numero dal database → testo nel campo (12.5 → "12,5")
function numeroPerCampo(valore) {
  if (valore === null || valore === undefined || valore === '') return '';
  const numero = Number(valore);
  if (!Number.isFinite(numero)) return '';
  return numero.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 4 });
}

// Testo del campo → numero ("12,5" → 12.5). Restituisce { valore } oppure { errore }.
function leggiNumero(testo) {
  let t = String(testo ?? '').trim().replace(/\s/g, '').replace(/%$/, '');
  if (t === '') return { valore: null };
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return { errore: 'Numero non valido. Esempio corretto: 12,5' };
  return { valore: Number(t) };
}

function avvisoHtml(testo, tipo = 'info') {
  const stili = {
    errore: 'border-red-200 bg-red-50 text-red-800',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    info: 'border-slate-200 bg-white text-slate-700',
  };
  return `<div class="mb-6 rounded-md border px-4 py-3 text-sm ${stili[tipo]}" role="${tipo === 'errore' ? 'alert' : 'status'}">${escapeHtml(testo)}</div>`;
}

function prendiAvvisoInSospeso() {
  const avviso = avvisoInSospeso;
  avvisoInSospeso = null;
  return avviso ? avvisoHtml(avviso.testo, avviso.tipo) : '';
}

function traduciErroreDb(errore) {
  const testo = String(errore?.message ?? '');
  const codice = errore?.code;
  if (codice === '23505') {
    if (testo.includes('ticker_borsa')) return 'Esiste già un\'azienda con questo ticker su questa borsa.';
    if (testo.includes('slug')) return 'Esiste già una pagina con questo indirizzo. Scrivi un indirizzo diverso nel campo «Indirizzo della pagina».';
    return 'Esiste già un elemento con questi dati.';
  }
  if (codice === '23514') {
    if (testo.includes('slug')) return 'Non si riesce a creare un indirizzo valido: scrivilo a mano nel campo «Indirizzo della pagina», usando solo lettere, numeri e trattini.';
    return `Un valore non rispetta le regole del database (${testo}).`;
  }
  if (codice === '22003') return 'Uno dei numeri è troppo grande per il campo in cui è stato inserito.';
  if (codice === '22P02') return 'Il link aperto non corrisponde a nessun contenuto valido.';
  if (codice === '42501' || testo.includes('row-level security')) return 'Il tuo account non ha i permessi da amministratore.';
  if (codice === 'PGRST116') return 'Il contenuto non esiste più oppure il tuo account non ha i permessi per modificarlo.';
  if (testo.toLowerCase().includes('fetch')) return 'Il database non risponde. Controlla la connessione a internet e riprova.';
  return `Errore del database: ${testo}`;
}

function badgeStato(pubblicato) {
  return pubblicato
    ? '<span class="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">Pubblicata</span>'
    : '<span class="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300">Bozza</span>';
}

function evidenziaSezione(sezione) {
  document.querySelectorAll('[data-sezione]').forEach((link) => {
    const attiva = link.dataset.sezione === sezione;
    link.classList.toggle('border-white', attiva);
    link.classList.toggle('font-semibold', attiva);
    link.classList.toggle('text-white', attiva);
    link.classList.toggle('border-transparent', !attiva);
    link.classList.toggle('text-slate-300', !attiva);
    if (attiva) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

// ---------------------------------------------------------------------
// Accesso e uscita
// ---------------------------------------------------------------------

async function esci(motivo = 'uscita') {
  uscitaInCorso = true;
  modificheNonSalvate = false;
  await supabase.auth.signOut();
  location.replace(`${PAGINA_ACCESSO}?motivo=${motivo}`);
}

async function controllaAccesso() {
  if (problemaConfigurazione) {
    vista.innerHTML = avvisoHtml(problemaConfigurazione, 'errore');
    return false;
  }
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    location.replace(PAGINA_ACCESSO);
    return false;
  }
  const { data: amministratore, error } = await supabase.rpc('is_admin');
  if (error) {
    vista.innerHTML = avvisoHtml(traduciErroreDb(error), 'errore');
    return false;
  }
  if (!amministratore) {
    await esci('non-autorizzato');
    return false;
  }
  document.getElementById('utente-email').textContent = data.session.user.email;
  return true;
}

// ---------------------------------------------------------------------
// Elenchi (parte comune)
// ---------------------------------------------------------------------

function intestazioneElencoHtml(titolo, descrizione, linkNuovo, testoNuovo) {
  return `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="font-titolo text-3xl font-semibold text-slate-900">${titolo}</h1>
        <p class="mt-1 text-slate-600">${descrizione}</p>
      </div>
      <a href="${linkNuovo}" class="${CLASSE_PRIMARIO}">${testoNuovo}</a>
    </div>
    ${prendiAvvisoInSospeso()}
    <div id="contenitore-elenco"><p class="text-slate-600">Caricamento…</p></div>`;
}

function elencoVuotoHtml(titolo, testo) {
  return `
    <div class="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p class="font-semibold text-slate-900">${titolo}</p>
      <p class="mt-1 text-sm text-slate-600">${testo}</p>
    </div>`;
}

// Casella di ricerca (e menu facoltativo) che nascondono le righe non corrispondenti.
function attivaRicerca(filtroSelect) {
  const campoCerca = document.getElementById('campo-cerca');
  const menu = filtroSelect ? document.getElementById('filtro-elenco') : null;
  const aggiorna = () => {
    const testo = campoCerca.value.trim().toLowerCase();
    const scelta = menu ? menu.value : '';
    let visibili = 0;
    document.querySelectorAll('#elenco-contenuti > li').forEach((riga) => {
      const corrisponde = riga.dataset.cerca.includes(testo) && (!scelta || riga.dataset.filtro === scelta);
      riga.classList.toggle('hidden', !corrisponde);
      if (corrisponde) visibili += 1;
    });
    document.getElementById('nessun-risultato').classList.toggle('hidden', visibili > 0);
  };
  campoCerca.addEventListener('input', aggiorna);
  if (menu) menu.addEventListener('change', aggiorna);
}

function barraRicercaHtml(segnaposto, riepilogo, opzioniFiltro) {
  const filtro = opzioniFiltro
    ? `<label class="w-full sm:w-56">
        <span class="sr-only">Filtra</span>
        <select id="filtro-elenco" class="${CLASSE_CAMPO} mt-0">${opzioniFiltro}</select>
      </label>`
    : '';
  return `
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex w-full flex-wrap gap-3 sm:w-auto">
        <label class="w-full sm:w-72">
          <span class="sr-only">${segnaposto}</span>
          <input id="campo-cerca" type="search" placeholder="${segnaposto}" class="${CLASSE_CAMPO} mt-0">
        </label>
        ${filtro}
      </div>
      <p class="text-sm text-slate-600">${riepilogo}</p>
    </div>`;
}

// ---------------------------------------------------------------------
// Vista: elenco aziende
// ---------------------------------------------------------------------

function rigaAziendaHtml(a) {
  const oggiTesto = oggi();
  let revisione = '';
  if (a.prossima_revisione) {
    revisione = a.prossima_revisione <= oggiTesto
      ? `<span class="font-medium text-red-700">Revisione prevista il ${formatData(a.prossima_revisione)}</span>`
      : `<span>Prossima revisione il ${formatData(a.prossima_revisione)}</span>`;
  }
  const cerca = `${a.nome} ${a.ticker} ${a.borsa} ${a.settore}`.toLowerCase();
  return `
    <li data-cerca="${escapeHtml(cerca)}">
      <a href="#/aziende/${encodeURIComponent(a.id)}"
        class="grid gap-2 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_auto_auto] sm:items-center sm:gap-6 sm:px-5">
        <div class="min-w-0">
          <p class="font-semibold text-slate-900">${escapeHtml(a.nome)}${a.in_evidenza ? ' <span class="text-xs font-medium text-slate-500">(in evidenza)</span>' : ''}</p>
          <p class="text-sm text-slate-500">${escapeHtml(a.ticker)}, ${escapeHtml(a.borsa)}, ${escapeHtml(a.settore)}</p>
        </div>
        <div class="text-sm text-slate-600">
          <p>Aggiornata il ${formatData(a.data_ultimo_aggiornamento)}</p>
          ${revisione ? `<p>${revisione}</p>` : ''}
        </div>
        <div>${badgeStato(a.pubblicata)}</div>
        <span class="text-sm font-semibold text-blue-800">Modifica</span>
      </a>
    </li>`;
}

async function vistaElencoAziende() {
  vista.innerHTML = intestazioneElencoHtml('Aziende', 'Tutte le schede, comprese le bozze non visibili al pubblico.', '#/aziende/nuova', 'Nuova azienda');
  const contenitore = document.getElementById('contenitore-elenco');

  const { data, error } = await supabase
    .from('aziende')
    .select('id, nome, ticker, borsa, settore, pubblicata, in_evidenza, data_ultimo_aggiornamento, prossima_revisione')
    .order('nome', { ascending: true });

  if (error) {
    contenitore.innerHTML = avvisoHtml(`Impossibile caricare le aziende. ${traduciErroreDb(error)}`, 'errore');
    return;
  }
  if (!data.length) {
    contenitore.innerHTML = elencoVuotoHtml('Non ci sono ancora schede.', 'Crea la prima con «Nuova azienda»: puoi salvarla come bozza e pubblicarla quando è pronta.');
    return;
  }

  const pubblicate = data.filter((a) => a.pubblicata).length;
  contenitore.innerHTML = `
    ${barraRicercaHtml('Cerca per nome, ticker o settore', `${data.length} ${data.length === 1 ? 'scheda' : 'schede'}, ${pubblicate} ${pubblicate === 1 ? 'pubblicata' : 'pubblicate'}`)}
    <ul id="elenco-contenuti" class="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
      ${data.map(rigaAziendaHtml).join('')}
    </ul>
    <p id="nessun-risultato" class="mt-4 hidden text-sm text-slate-600">Nessuna scheda corrisponde alla ricerca.</p>`;
  attivaRicerca(false);
}

// ---------------------------------------------------------------------
// Vista: elenco guide
// ---------------------------------------------------------------------

function rigaGuidaHtml(g) {
  const livello = (LIVELLI_GUIDA.find(([v]) => v === g.livello) ?? [g.livello, g.livello])[1].toLowerCase();
  const posizione = g.ordine ? `, posizione ${g.ordine}` : '';
  const data = g.pubblicato && g.data_pubblicazione
    ? `Pubblicata il ${formatData(g.data_pubblicazione)}`
    : `Modificata il ${formatData(g.aggiornato_il)}`;
  return `
    <li data-cerca="${escapeHtml(g.titolo.toLowerCase())}" data-filtro="${escapeHtml(g.categoria)}">
      <a href="#/guide/${encodeURIComponent(g.id)}"
        class="grid gap-2 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_auto_auto] sm:items-center sm:gap-6 sm:px-5">
        <div class="min-w-0">
          <p class="font-semibold text-slate-900">${escapeHtml(g.titolo)}${g.in_evidenza ? ' <span class="text-xs font-medium text-slate-500">(in evidenza)</span>' : ''}</p>
          <p class="text-sm text-slate-500">${escapeHtml(CATEGORIE[g.categoria] ?? g.categoria)}, livello ${escapeHtml(livello)}${posizione}</p>
        </div>
        <p class="text-sm text-slate-600">${data}</p>
        <div>${badgeStato(g.pubblicato)}</div>
        <span class="text-sm font-semibold text-blue-800">Modifica</span>
      </a>
    </li>`;
}

async function vistaElencoGuide() {
  vista.innerHTML = intestazioneElencoHtml('Guide', 'Tutte le guide, comprese le bozze non visibili al pubblico.', '#/guide/nuova', 'Nuova guida');
  const contenitore = document.getElementById('contenitore-elenco');

  const { data, error } = await supabase
    .from('guide')
    .select('id, titolo, categoria, livello, ordine, pubblicato, in_evidenza, data_pubblicazione, aggiornato_il')
    .order('categoria', { ascending: true })
    .order('ordine', { ascending: true })
    .order('titolo', { ascending: true });

  if (error) {
    contenitore.innerHTML = avvisoHtml(`Impossibile caricare le guide. ${traduciErroreDb(error)}`, 'errore');
    return;
  }
  if (!data.length) {
    contenitore.innerHTML = elencoVuotoHtml('Non ci sono ancora guide.', 'Scrivi la prima con «Nuova guida»: puoi salvarla come bozza e pubblicarla quando è pronta.');
    return;
  }

  const pubblicate = data.filter((g) => g.pubblicato).length;
  const opzioni = '<option value="">Tutte le categorie</option>'
    + Object.entries(CATEGORIE).map(([v, t]) => `<option value="${v}">${escapeHtml(t)}</option>`).join('');
  contenitore.innerHTML = `
    ${barraRicercaHtml('Cerca per titolo', `${data.length} ${data.length === 1 ? 'guida' : 'guide'}, ${pubblicate} ${pubblicate === 1 ? 'pubblicata' : 'pubblicate'}`, opzioni)}
    <ul id="elenco-contenuti" class="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
      ${data.map(rigaGuidaHtml).join('')}
    </ul>
    <p id="nessun-risultato" class="mt-4 hidden text-sm text-slate-600">Nessuna guida corrisponde alla ricerca.</p>`;
  attivaRicerca(true);
}

// ---------------------------------------------------------------------
// Moduli (parte comune ad aziende e guide)
// ---------------------------------------------------------------------

function campoHtml(campo, valore) {
  const id = `campo-${campo.nome}`;
  const larghezza = campo.pieno ? 'col-span-full' : 'flex flex-col';
  const asterisco = campo.obbligatorio ? ' <span class="text-red-700" aria-hidden="true">*</span>' : '';
  const aiuto = campo.aiuto ? `<p id="${id}-aiuto" class="mt-1 text-xs leading-relaxed text-slate-500">${escapeHtml(campo.aiuto)}</p>` : '';
  const errore = `<p id="${id}-errore" class="mt-1 hidden text-xs font-medium text-red-700"></p>`;
  const descrittori = `aria-describedby="${campo.aiuto ? `${id}-aiuto ` : ''}${id}-errore"`;
  const richiesto = campo.obbligatorio ? ' required aria-required="true"' : '';
  const segnaposto = campo.segnaposto ? ` placeholder="${escapeHtml(campo.segnaposto)}"` : '';
  const etichetta = `<label for="${id}" class="${CLASSE_ETICHETTA}${campo.pieno ? '' : ' flex-1'}">${escapeHtml(campo.etichetta)}${asterisco}</label>`;

  switch (campo.tipo) {
    case 'testo':
    case 'maiuscolo':
    case 'url':
    case 'etichette': {
      const tipoInput = campo.tipo === 'url' ? 'url' : 'text';
      const maiuscolo = campo.tipo === 'maiuscolo' ? ' uppercase' : '';
      const elenco = campo.elenco ? ` list="${campo.elenco}"` : '';
      const testo = campo.tipo === 'etichette' ? (valore ?? []).join(', ') : (valore ?? '');
      return `<div class="${larghezza}">${etichetta}
        <input id="${id}" name="${campo.nome}" type="${tipoInput}" value="${escapeHtml(testo)}" class="${CLASSE_CAMPO}${maiuscolo}"${elenco}${segnaposto}${richiesto} ${descrittori}>
        ${aiuto}${errore}</div>`;
    }
    case 'numero':
      return `<div class="${larghezza}">${etichetta}
        <input id="${id}" name="${campo.nome}" type="text" inputmode="${campo.intero ? 'numeric' : 'decimal'}" autocomplete="off" value="${escapeHtml(numeroPerCampo(valore))}" class="${CLASSE_CAMPO} cifre"${richiesto} ${descrittori}>
        ${aiuto}${errore}</div>`;
    case 'data':
      return `<div class="${larghezza}">${etichetta}
        <input id="${id}" name="${campo.nome}" type="date" value="${escapeHtml(valore ?? '')}" class="${CLASSE_CAMPO}"${richiesto} ${descrittori}>
        ${aiuto}${errore}</div>`;
    case 'area':
    case 'lista': {
      const testo = campo.tipo === 'lista' ? (valore ?? []).join('\n') : (valore ?? '');
      return `<div class="${larghezza}">${etichetta}
        <textarea id="${id}" name="${campo.nome}" rows="${campo.righe ?? 4}" class="${CLASSE_CAMPO} leading-relaxed"${richiesto} ${descrittori}>${escapeHtml(testo)}</textarea>
        ${aiuto}${errore}</div>`;
    }
    case 'scelta': {
      const opzioni = campo.opzioni
        .map(([v, testo]) => `<option value="${escapeHtml(v)}"${String(valore ?? '') === v ? ' selected' : ''}>${escapeHtml(testo)}</option>`)
        .join('');
      return `<div class="${larghezza}">${etichetta}
        <select id="${id}" name="${campo.nome}" class="${CLASSE_CAMPO}"${richiesto} ${descrittori}>${opzioni}</select>
        ${aiuto}${errore}</div>`;
    }
    case 'voto': {
      let opzioni = `<option value=""${valore == null ? ' selected' : ''}>Nessun voto</option>`;
      for (let i = 1; i <= 5; i += 1) {
        opzioni += `<option value="${i}"${Number(valore) === i ? ' selected' : ''}>${i} su 5</option>`;
      }
      return `<div class="${larghezza}">${etichetta}
        <select id="${id}" name="${campo.nome}" class="${CLASSE_CAMPO}" ${descrittori}>${opzioni}</select>
        <p class="mt-1 text-xs text-slate-500">1 = debole, 5 = eccellente</p>${errore}</div>`;
    }
    case 'spunte': {
      const scelti = valore ?? [];
      const caselle = campo.opzioni.map((opzione) => `
        <label class="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" name="${campo.nome}" value="${escapeHtml(opzione)}"${scelti.includes(opzione) ? ' checked' : ''} class="h-4 w-4 rounded border-slate-400">
          ${escapeHtml(opzione)}
        </label>`).join('');
      return `<fieldset class="${campo.pieno ? 'col-span-full' : ''}">
        <legend class="${CLASSE_ETICHETTA}">${escapeHtml(campo.etichetta)}</legend>
        <div class="mt-2 flex flex-wrap gap-x-5 gap-y-2">${caselle}</div>${errore}</fieldset>`;
    }
    case 'interruttore':
      return `<div class="col-span-full">
        <label class="flex items-start gap-3">
          <input id="${id}" name="${campo.nome}" type="checkbox"${valore ? ' checked' : ''} class="mt-1 h-4 w-4 rounded border-slate-400">
          <span><span class="block text-sm font-semibold text-slate-800">${escapeHtml(campo.etichetta)}</span>
          <span class="block text-sm text-slate-500">${escapeHtml(campo.spiegazione ?? '')}</span></span>
        </label></div>`;
    default:
      return '';
  }
}

function sezioneHtml(sezione, valori) {
  const griglia = sezione.griglia === 'numeri'
    ? 'grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4'
    : 'grid gap-x-4 gap-y-5 sm:grid-cols-2';
  return `
    <section class="rounded-lg border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="sezione-${sezione.id}">
      <h2 id="sezione-${sezione.id}" class="font-titolo text-xl font-semibold text-slate-900">${escapeHtml(sezione.titolo)}</h2>
      ${sezione.descrizione ? `<p class="mt-1 text-sm text-slate-600">${escapeHtml(sezione.descrizione)}</p>` : ''}
      <div class="mt-5 ${griglia}">
        ${sezione.campi.map((campo) => campoHtml(campo, valori[campo.nome])).join('')}
      </div>
    </section>`;
}

// Legge il modulo e restituisce { dati, errori } pronti per il database.
function leggiModulo(modulo, sezioni) {
  const dati = {};
  const errori = {};

  for (const sezione of sezioni) {
    for (const campo of sezione.campi) {
      const elemento = modulo.elements[campo.nome];
      switch (campo.tipo) {
        case 'testo':
        case 'maiuscolo':
        case 'url':
        case 'area': {
          let valore = elemento.value.trim();
          if (campo.tipo === 'maiuscolo') valore = valore.toUpperCase();
          dati[campo.nome] = valore === '' ? (campo.seVuoto ?? null) : valore;
          if (campo.obbligatorio && valore === '') errori[campo.nome] = 'Campo obbligatorio.';
          else if (campo.minimoCaratteri && valore && valore.length < campo.minimoCaratteri) errori[campo.nome] = `Almeno ${campo.minimoCaratteri} caratteri.`;
          else if (campo.massimo && valore.length > campo.massimo) errori[campo.nome] = `Massimo ${campo.massimo} caratteri (ora sono ${valore.length}).`;
          else if (campo.tipo === 'url' && valore && !/^https?:\/\/\S+$/i.test(valore)) errori[campo.nome] = 'L\'indirizzo deve iniziare con https://';
          break;
        }
        case 'etichette':
          dati[campo.nome] = [...new Set(elemento.value.split(',').map((t) => t.trim()).filter(Boolean))];
          break;
        case 'numero': {
          const risultato = leggiNumero(elemento.value);
          if (risultato.errore) errori[campo.nome] = risultato.errore;
          else if (campo.intero && risultato.valore !== null && !Number.isInteger(risultato.valore)) errori[campo.nome] = 'Serve un numero intero, senza decimali.';
          else if (campo.minimo !== undefined && risultato.valore !== null && risultato.valore < campo.minimo) errori[campo.nome] = 'Il valore non può essere negativo.';
          dati[campo.nome] = risultato.errore || risultato.valore === null ? (campo.seVuoto ?? null) : risultato.valore;
          break;
        }
        case 'data':
          dati[campo.nome] = elemento.value || null;
          if (campo.obbligatorio && !elemento.value) errori[campo.nome] = 'Campo obbligatorio.';
          break;
        case 'lista':
          dati[campo.nome] = elemento.value.split('\n').map((riga) => riga.trim()).filter(Boolean);
          break;
        case 'scelta':
          dati[campo.nome] = elemento.value || null;
          if (campo.obbligatorio && !elemento.value) errori[campo.nome] = 'Campo obbligatorio.';
          break;
        case 'voto':
          dati[campo.nome] = elemento.value ? Number(elemento.value) : null;
          break;
        case 'spunte':
          dati[campo.nome] = [...modulo.querySelectorAll(`input[name="${campo.nome}"]:checked`)].map((casella) => casella.value);
          break;
        case 'interruttore':
          dati[campo.nome] = elemento.checked;
          break;
        default:
          break;
      }
    }
  }

  if ('minimo_52_sett' in dati && dati.minimo_52_sett !== null && dati.massimo_52_sett !== null && dati.minimo_52_sett > dati.massimo_52_sett) {
    errori.massimo_52_sett = 'Il massimo deve essere maggiore o uguale al minimo.';
  }

  return { dati, errori };
}

function pulisciErrori(modulo) {
  modulo.querySelectorAll('[id$="-errore"]').forEach((p) => {
    p.textContent = '';
    p.classList.add('hidden');
  });
  modulo.querySelectorAll('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
    el.classList.remove('border-red-500');
  });
}

function mostraErroriCampi(errori) {
  let primo = null;
  for (const [nome, messaggio] of Object.entries(errori)) {
    const paragrafo = document.getElementById(`campo-${nome}-errore`);
    const elemento = document.getElementById(`campo-${nome}`);
    if (paragrafo) {
      paragrafo.textContent = messaggio;
      paragrafo.classList.remove('hidden');
    }
    if (elemento) {
      elemento.setAttribute('aria-invalid', 'true');
      elemento.classList.add('border-red-500');
      if (!primo) primo = elemento;
    }
  }
  if (primo) primo.focus();
}

function avvisoModulo(testo, tipo) {
  const paragrafo = document.getElementById('avviso-modulo');
  if (!paragrafo) return;
  const colori = { errore: 'text-red-700', ok: 'text-emerald-700', info: 'text-slate-600' };
  paragrafo.className = `min-w-0 flex-1 text-sm font-medium ${colori[tipo] ?? colori.info}`;
  paragrafo.textContent = testo;
}

// ---------------------------------------------------------------------
// Tipi di contenuto gestiti dal pannello
// ---------------------------------------------------------------------

const CONTENUTI = {
  aziende: {
    tabella: 'aziende',
    sezioni: SEZIONI_AZIENDA,
    campoNome: 'nome',
    campoPubblicato: 'pubblicata',
    paginaPubblica: 'azienda.html',
    elenco: vistaElencoAziende,
    testi: {
      nuovo: 'Nuova azienda',
      intro: 'I campi con * sono obbligatori. Tutto il resto si può completare in seguito.',
      crea: 'Crea scheda',
      salva: 'Salva scheda',
      elimina: 'Elimina azienda',
      creato: 'Scheda creata. Ora puoi aggiungere le note di aggiornamento in fondo alla pagina.',
      salvato: 'Scheda salvata.',
      confermaElimina: (nome) => `Eliminare definitivamente «${nome}» e tutte le sue note? L'operazione non si può annullare.`,
      eliminato: (nome) => `«${nome}» è stata eliminata.`,
      dopoCreazione: 'Le note di aggiornamento si aggiungono dopo aver creato la scheda.',
    },
    valoriIniziali: () => ({
      valuta: 'USD',
      data_ultimo_aggiornamento: oggi(),
      orizzonte: [],
      punti_di_forza: [],
      rischi: [],
      in_evidenza: false,
      pubblicata: false,
    }),
    sottotitolo: (v) => `${escapeHtml(v.simbolo_tradingview ?? '')}${v.aggiornato_il ? `, ultima modifica il ${formatData(v.aggiornato_il)}` : ''}`,
    elenchiSuggeriti: () => `
      <datalist id="elenco-borse">${BORSE.map((b) => `<option value="${b}"></option>`).join('')}</datalist>
      <datalist id="elenco-settori">${SETTORI.map((s) => `<option value="${escapeHtml(s)}"></option>`).join('')}</datalist>`,
    sezioneExtraHtml: () => noteSezioneHtml(),
    attivaExtra: (id) => attivaNote(id),
  },
  guide: {
    tabella: 'guide',
    sezioni: SEZIONI_GUIDA,
    campoNome: 'titolo',
    campoPubblicato: 'pubblicato',
    paginaPubblica: 'guida.html',
    elenco: vistaElencoGuide,
    testi: {
      nuovo: 'Nuova guida',
      intro: 'I campi con * sono obbligatori. Puoi salvare una bozza e completarla in seguito.',
      crea: 'Crea guida',
      salva: 'Salva guida',
      elimina: 'Elimina guida',
      creato: 'Guida creata.',
      salvato: 'Guida salvata.',
      confermaElimina: (titolo) => `Eliminare definitivamente la guida «${titolo}»? L'operazione non si può annullare.`,
      eliminato: (titolo) => `La guida «${titolo}» è stata eliminata.`,
      dopoCreazione: '',
    },
    valoriIniziali: () => ({
      categoria: 'macro',
      livello: 'base',
      ordine: 0,
      tag: [],
      in_evidenza: false,
      pubblicato: false,
    }),
    sottotitolo: (v) => {
      const parti = [escapeHtml(CATEGORIE[v.categoria] ?? v.categoria)];
      if (v.pubblicato && v.data_pubblicazione) parti.push(`pubblicata il ${formatData(v.data_pubblicazione)}`);
      if (v.aggiornato_il) parti.push(`ultima modifica il ${formatData(v.aggiornato_il)}`);
      return parti.join(', ');
    },
    elenchiSuggeriti: () => '',
    sezioneExtraHtml: () => '',
    attivaExtra: () => {},
  },
};

// ---------------------------------------------------------------------
// Vista: modulo (nuovo contenuto o da modificare)
// ---------------------------------------------------------------------

async function vistaModulo(tipo, id) {
  const conf = CONTENUTI[tipo];
  modificheNonSalvate = false;
  let valori = conf.valoriIniziali();

  if (id) {
    vista.innerHTML = '<p class="text-slate-600">Caricamento…</p>';
    const { data, error } = await supabase.from(conf.tabella).select('*').eq('id', id).single();
    if (error) {
      vista.innerHTML = `${avvisoHtml(traduciErroreDb(error), 'errore')}<a href="#/${tipo}" class="font-semibold text-blue-800 hover:underline">Torna all'elenco</a>`;
      return;
    }
    valori = data;
  }

  const pubblicato = Boolean(valori[conf.campoPubblicato]);
  const linkPubblico = id
    ? `<a href="${percorso(`${conf.paginaPubblica}?slug=${encodeURIComponent(valori.slug)}`)}" target="_blank" rel="noopener" class="mt-3 inline-flex text-sm font-semibold text-blue-800 hover:underline">${pubblicato ? 'Apri la pagina pubblica' : 'Anteprima della bozza'}</a>`
    : '';

  vista.innerHTML = `
    <div class="mb-6">
      <a href="#/${tipo}" class="text-sm font-semibold text-blue-800 hover:underline">Torna all'elenco</a>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <h1 class="font-titolo text-3xl font-semibold text-slate-900">${id ? escapeHtml(valori[conf.campoNome]) : conf.testi.nuovo}</h1>
        ${id ? badgeStato(pubblicato) : ''}
      </div>
      ${id ? `<p class="mt-1 text-sm text-slate-500">${conf.sottotitolo(valori)}</p>` : `<p class="mt-1 text-sm text-slate-600">${conf.testi.intro}</p>`}
      ${linkPubblico}
    </div>
    ${prendiAvvisoInSospeso()}
    <form id="modulo-contenuto" class="space-y-6" novalidate>
      ${conf.elenchiSuggeriti()}
      ${conf.sezioni.map((sezione) => sezioneHtml(sezione, valori)).join('')}
      <div class="sticky bottom-0 z-10 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div class="flex flex-wrap items-center gap-3">
          <button type="submit" id="pulsante-salva" class="${CLASSE_PRIMARIO}">${id ? conf.testi.salva : conf.testi.crea}</button>
          <p id="avviso-modulo" class="min-w-0 flex-1 text-sm text-slate-600" role="status" aria-live="polite"></p>
          ${id ? `<button type="button" id="pulsante-elimina" class="${CLASSE_PERICOLO}">${conf.testi.elimina}</button>` : ''}
        </div>
      </div>
    </form>
    ${id ? conf.sezioneExtraHtml() : (conf.testi.dopoCreazione ? `<p class="mt-6 text-sm text-slate-500">${conf.testi.dopoCreazione}</p>` : '')}`;

  const modulo = document.getElementById('modulo-contenuto');
  modulo.addEventListener('input', () => { modificheNonSalvate = true; });
  modulo.addEventListener('change', () => { modificheNonSalvate = true; });
  modulo.addEventListener('submit', (evento) => {
    evento.preventDefault();
    salva(tipo, modulo, id);
  });

  if (id) {
    document.getElementById('pulsante-elimina').addEventListener('click', () => elimina(tipo, id, valori[conf.campoNome]));
    conf.attivaExtra(id);
  }
}

async function salva(tipo, modulo, id) {
  const conf = CONTENUTI[tipo];
  pulisciErrori(modulo);
  const { dati, errori } = leggiModulo(modulo, conf.sezioni);
  if (Object.keys(errori).length) {
    avvisoModulo('Controlla i campi evidenziati in rosso.', 'errore');
    mostraErroriCampi(errori);
    return;
  }

  const pulsante = document.getElementById('pulsante-salva');
  const testoPulsante = pulsante.textContent;
  pulsante.disabled = true;
  pulsante.textContent = 'Salvataggio…';
  avvisoModulo('', 'info');

  try {
    const richiesta = id
      ? supabase.from(conf.tabella).update(dati).eq('id', id)
      : supabase.from(conf.tabella).insert(dati);
    const { data, error } = await richiesta.select().single();

    if (error) {
      avvisoModulo(traduciErroreDb(error), 'errore');
      return;
    }

    modificheNonSalvate = false;
    if (id) {
      avvisoInSospeso = { testo: conf.testi.salvato, tipo: 'ok' };
      await vistaModulo(tipo, id);
    } else {
      avvisoInSospeso = { testo: conf.testi.creato, tipo: 'ok' };
      location.hash = `#/${tipo}/${data.id}`;
    }
  } catch (errore) {
    console.error(errore);
    avvisoModulo(traduciErroreDb(errore), 'errore');
  } finally {
    if (document.body.contains(pulsante)) {
      pulsante.disabled = false;
      pulsante.textContent = testoPulsante;
    }
  }
}

async function elimina(tipo, id, nome) {
  const conf = CONTENUTI[tipo];
  if (!window.confirm(conf.testi.confermaElimina(nome))) return;

  const pulsante = document.getElementById('pulsante-elimina');
  pulsante.disabled = true;
  const { data, error } = await supabase.from(conf.tabella).delete().eq('id', id).select('id');

  if (error || !data?.length) {
    pulsante.disabled = false;
    avvisoModulo(error ? traduciErroreDb(error) : 'Eliminazione non riuscita: il tuo account non ha i permessi.', 'errore');
    return;
  }

  modificheNonSalvate = false;
  avvisoInSospeso = { testo: conf.testi.eliminato(nome), tipo: 'ok' };
  location.hash = `#/${tipo}`;
}

// ---------------------------------------------------------------------
// Note di aggiornamento (dentro la scheda azienda)
// ---------------------------------------------------------------------

function noteSezioneHtml() {
  const opzioniTipo = Object.entries(TIPI_NOTA)
    .map(([valore, testo]) => `<option value="${valore}">${escapeHtml(testo)}</option>`)
    .join('');
  return `
    <section class="mt-10 rounded-lg border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="titolo-note">
      <h2 id="titolo-note" class="font-titolo text-xl font-semibold text-slate-900">Note di aggiornamento</h2>
      <p class="mt-1 text-sm text-slate-600">Lo storico della scheda: trimestrali, notizie, catalizzatori e revisioni. I visitatori le vedono quando la scheda è pubblicata.</p>

      <form id="modulo-nota" class="mt-5 grid gap-x-4 gap-y-4 rounded-md border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[10rem_13rem_minmax(0,1fr)]" novalidate>
        <div>
          <label for="nota-data" class="${CLASSE_ETICHETTA}">Data</label>
          <input id="nota-data" name="data_evento" type="date" value="${oggi()}" required class="${CLASSE_CAMPO}">
        </div>
        <div>
          <label for="nota-tipo" class="${CLASSE_ETICHETTA}">Tipo</label>
          <select id="nota-tipo" name="tipo" class="${CLASSE_CAMPO}">${opzioniTipo}</select>
        </div>
        <div>
          <label for="nota-titolo" class="${CLASSE_ETICHETTA}">Titolo <span class="text-red-700" aria-hidden="true">*</span></label>
          <input id="nota-titolo" name="titolo" type="text" required placeholder="es. Risultati del terzo trimestre" class="${CLASSE_CAMPO}">
        </div>
        <div class="col-span-full">
          <label for="nota-contenuto" class="${CLASSE_ETICHETTA}">Testo</label>
          <textarea id="nota-contenuto" name="contenuto" rows="3" class="${CLASSE_CAMPO} leading-relaxed"></textarea>
        </div>
        <div class="col-span-full flex flex-wrap items-center gap-3">
          <button type="submit" id="pulsante-nota" class="${CLASSE_SECONDARIO}">Aggiungi nota</button>
          <p id="avviso-nota" class="text-sm" role="status" aria-live="polite"></p>
        </div>
      </form>

      <ul id="elenco-note" class="mt-5 divide-y divide-slate-200">
        <li class="py-3 text-sm text-slate-600">Caricamento delle note…</li>
      </ul>
    </section>`;
}

function notaHtml(nota) {
  return `
    <li class="flex flex-wrap items-start justify-between gap-3 py-4">
      <div class="min-w-0 flex-1">
        <p class="text-sm text-slate-500">${formatData(nota.data_evento)}, ${escapeHtml(TIPI_NOTA[nota.tipo] ?? nota.tipo)}</p>
        <p class="mt-0.5 font-semibold text-slate-900">${escapeHtml(nota.titolo)}</p>
        ${nota.contenuto ? `<p class="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">${escapeHtml(nota.contenuto)}</p>` : ''}
      </div>
      <button type="button" data-elimina-nota="${escapeHtml(nota.id)}" class="text-sm font-semibold text-red-700 hover:underline">Elimina</button>
    </li>`;
}

async function caricaNote(idAzienda) {
  const elenco = document.getElementById('elenco-note');
  if (!elenco) return;
  const { data, error } = await supabase
    .from('aziende_aggiornamenti')
    .select('id, data_evento, tipo, titolo, contenuto')
    .eq('azienda_id', idAzienda)
    .order('data_evento', { ascending: false })
    .order('creato_il', { ascending: false });

  if (error) {
    elenco.innerHTML = `<li class="py-3">${avvisoHtml(traduciErroreDb(error), 'errore')}</li>`;
    return;
  }
  elenco.innerHTML = data.length
    ? data.map(notaHtml).join('')
    : '<li class="py-3 text-sm text-slate-600">Nessuna nota per questa azienda.</li>';
}

function attivaNote(idAzienda) {
  const moduloNota = document.getElementById('modulo-nota');
  const avviso = document.getElementById('avviso-nota');
  const pulsante = document.getElementById('pulsante-nota');

  moduloNota.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const titolo = moduloNota.titolo.value.trim();
    if (!titolo || !moduloNota.data_evento.value) {
      avviso.className = 'text-sm font-medium text-red-700';
      avviso.textContent = 'Inserisci almeno la data e il titolo.';
      return;
    }
    pulsante.disabled = true;
    const { error } = await supabase.from('aziende_aggiornamenti').insert({
      azienda_id: idAzienda,
      data_evento: moduloNota.data_evento.value,
      tipo: moduloNota.tipo.value,
      titolo,
      contenuto: moduloNota.contenuto.value.trim() || null,
    });
    pulsante.disabled = false;

    if (error) {
      avviso.className = 'text-sm font-medium text-red-700';
      avviso.textContent = traduciErroreDb(error);
      return;
    }
    moduloNota.titolo.value = '';
    moduloNota.contenuto.value = '';
    avviso.className = 'text-sm font-medium text-emerald-700';
    avviso.textContent = 'Nota aggiunta.';
    caricaNote(idAzienda);
  });

  document.getElementById('elenco-note').addEventListener('click', async (evento) => {
    const pulsanteElimina = evento.target.closest('[data-elimina-nota]');
    if (!pulsanteElimina) return;
    if (!window.confirm('Eliminare questa nota? L\'operazione non si può annullare.')) return;
    pulsanteElimina.disabled = true;
    const { error } = await supabase.from('aziende_aggiornamenti').delete().eq('id', pulsanteElimina.dataset.eliminaNota);
    if (error) {
      pulsanteElimina.disabled = false;
      avviso.className = 'text-sm font-medium text-red-700';
      avviso.textContent = traduciErroreDb(error);
      return;
    }
    avviso.className = 'text-sm font-medium text-emerald-700';
    avviso.textContent = 'Nota eliminata.';
    caricaNote(idAzienda);
  });

  caricaNote(idAzienda);
}

// ---------------------------------------------------------------------
// Navigazione tra le viste
// #/aziende, #/aziende/nuova, #/aziende/<id>
// #/guide,   #/guide/nuova,   #/guide/<id>
// ---------------------------------------------------------------------

function mostraVista() {
  const parti = (location.hash || '#/aziende').replace(/^#\/?/, '').split('/');
  hashCorrente = location.hash;
  modificheNonSalvate = false;
  const tipo = CONTENUTI[parti[0]] ? parti[0] : 'aziende';
  evidenziaSezione(tipo);
  if (parti[1] === 'nuova') return vistaModulo(tipo, null);
  if (parti[1]) return vistaModulo(tipo, decodeURIComponent(parti[1]));
  return CONTENUTI[tipo].elenco();
}

function gestisciCambioVista() {
  if (location.hash === hashCorrente) return;
  if (modificheNonSalvate && !window.confirm('Ci sono modifiche non salvate. Vuoi uscire senza salvarle?')) {
    history.replaceState(null, '', hashCorrente || location.pathname);
    return;
  }
  modificheNonSalvate = false;
  mostraVista();
  window.scrollTo(0, 0);
}

window.addEventListener('beforeunload', (evento) => {
  if (modificheNonSalvate) {
    evento.preventDefault();
    evento.returnValue = '';
  }
});

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

document.getElementById('pulsante-esci').addEventListener('click', () => {
  if (modificheNonSalvate && !window.confirm('Ci sono modifiche non salvate. Vuoi uscire senza salvarle?')) return;
  esci('uscita');
});

if (supabase) {
  supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT' && !uscitaInCorso) {
      location.replace(PAGINA_ACCESSO);
    }
  });
}

if (await controllaAccesso()) {
  window.addEventListener('hashchange', gestisciCambioVista);
  mostraVista();
}
