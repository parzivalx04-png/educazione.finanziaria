// =====================================================================
//  PANNELLO DI AMMINISTRAZIONE
//  File nella repository: assets/js/admin.js
//
//  Usato da admin/dashboard.html. Controlla che chi entra sia un
//  amministratore, poi permette di creare, modificare ed eliminare:
//  - le schede delle aziende e le loro note di aggiornamento
//  - le guide
//  - gli indicatori macroeconomici
//  - le immagini (loghi, copertine, immagini nei testi)
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { escapeHtml, formatData, formatNumero, percorso, CATEGORIE } from './layout.js';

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
      { nome: 'logo_url', etichetta: 'Logo', tipo: 'immagine', cartella: 'aziende', anteprima: 'quadrata', pieno: true, segnaposto: 'https://', aiuto: 'Caricalo dal dispositivo oppure incolla un link. Meglio un\'immagine quadrata su sfondo bianco o trasparente. Facoltativo.' },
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
      { nome: 'analisi_fondamentale', immaginiNelTesto: 'aziende', etichetta: 'Analisi del bilancio', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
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
      { nome: 'analisi_qualitativa', immaginiNelTesto: 'aziende', etichetta: 'Analisi qualitativa', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
    ],
  },
  {
    id: 'analisi-c',
    titolo: 'Analisi C: mercato e catalizzatori',
    campi: [
      { nome: 'orizzonte', etichetta: 'Orizzonte temporale', tipo: 'spunte', opzioni: ['Intraday', 'Medio periodo', 'Lungo periodo'] },
      { nome: 'voto_c', etichetta: 'Voto C', tipo: 'voto' },
      { nome: 'kpi_da_monitorare', etichetta: 'KPI da monitorare', tipo: 'area', righe: 3, pieno: true },
      { nome: 'analisi_mercato', immaginiNelTesto: 'aziende', etichetta: 'Analisi di mercato', tipo: 'area', righe: 8, pieno: true, aiuto: AIUTO_MARKDOWN },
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
      { nome: 'contenuto', immaginiNelTesto: 'guide', etichetta: 'Testo della guida', tipo: 'area', righe: 22, pieno: true, seVuoto: '', aiuto: AIUTO_MARKDOWN_GUIDA },
    ],
  },
  {
    id: 'guida-pubblicazione',
    titolo: 'Organizzazione e pubblicazione',
    campi: [
      { nome: 'ordine', etichetta: 'Posizione nel percorso', tipo: 'numero', intero: true, minimo: 0, seVuoto: 0, aiuto: 'Nella stessa categoria i numeri più bassi vengono prima (1, 2, 3…). Lascia 0 se l\'ordine non conta.' },
      { nome: 'tag', etichetta: 'Parole chiave', tipo: 'etichette', aiuto: 'Separate da una virgola, es. risparmio, inflazione' },
      { nome: 'immagine_url', etichetta: 'Immagine di copertina', tipo: 'immagine', cartella: 'guide', anteprima: 'larga', pieno: true, segnaposto: 'https://', aiuto: 'Caricala dal dispositivo oppure incolla un link. Ideale in orizzontale, ad esempio 1600×900. Facoltativa.' },
      { nome: 'slug', etichetta: 'Indirizzo della pagina', tipo: 'testo', pieno: true, aiuto: 'Lascialo vuoto: viene creato dal titolo (es. che-cos-e-l-inflazione).' },
      { nome: 'in_evidenza', etichetta: 'In evidenza', tipo: 'interruttore', spiegazione: 'Mostra questa guida per prima in homepage.' },
      { nome: 'pubblicato', etichetta: 'Pubblicata', tipo: 'interruttore', spiegazione: 'Visibile a tutti i visitatori. Se non è spuntata, la guida resta una bozza.' },
    ],
  },
];

// ---------------------------------------------------------------------
// Campi dell'indicatore macro (stessi nomi delle colonne del database)
// ---------------------------------------------------------------------

const NOMI_INDICATORI = [
  'Inflazione', 'Inflazione di fondo', 'Tasso BCE sui depositi', 'Tasso di disoccupazione',
  'Crescita del PIL', 'Rendimento BTP 10 anni', 'Spread BTP-Bund', 'Tasso Fed', 'Cambio EUR/USD', 'Petrolio Brent',
];
const AREE_MACRO = ['Italia', 'Eurozona', 'Stati Uniti', 'Mondo'];
const UNITA_MACRO = ['%', 'punti base', 'EUR', 'USD', 'punti'];
const FONTI_MACRO = ['ISTAT', 'Eurostat', 'BCE', 'Banca d\'Italia', 'Federal Reserve', 'U.S. Bureau of Labor Statistics'];

const SEZIONI_MACRO = [
  {
    id: 'macro-indicatore',
    titolo: 'Indicatore',
    campi: [
      { nome: 'nome', etichetta: 'Nome', tipo: 'testo', obbligatorio: true, elenco: 'elenco-nomi-macro', segnaposto: 'es. Inflazione' },
      { nome: 'area', etichetta: 'Area geografica', tipo: 'testo', obbligatorio: true, elenco: 'elenco-aree-macro', aiuto: 'Lo stesso indicatore può esistere per aree diverse (es. Inflazione Italia e Inflazione Eurozona).' },
      { nome: 'descrizione', etichetta: 'Spiegazione', tipo: 'area', righe: 3, pieno: true, aiuto: 'In due o tre frasi semplici: cosa misura e perché conta per chi risparmia o investe.' },
    ],
  },
  {
    id: 'macro-dato',
    titolo: 'Dato attuale',
    descrizione: 'Usa la virgola per i decimali (es. 1,2). Per le percentuali scrivi solo il numero e scegli % come unità.',
    azione: { id: 'pulsante-nuovo-dato', testo: 'Inserisci il nuovo dato', spiegazione: 'Quando esce un dato nuovo: il valore attuale passa in «Valore precedente» e puoi scrivere quello nuovo.' },
    campi: [
      { nome: 'valore', etichetta: 'Valore', tipo: 'numero', obbligatorio: true },
      { nome: 'unita', etichetta: 'Unità', tipo: 'testo', obbligatorio: true, massimo: 20, elenco: 'elenco-unita-macro' },
      { nome: 'data_riferimento', etichetta: 'Data del dato', tipo: 'data', obbligatorio: true, aiuto: 'Il periodo a cui si riferisce, es. l\'ultimo giorno del mese.' },
      { nome: 'valore_precedente', etichetta: 'Valore precedente', tipo: 'numero', aiuto: 'Serve a mostrare se il dato sale o scende.' },
    ],
  },
  {
    id: 'macro-pubblicazione',
    titolo: 'Fonte e pubblicazione',
    campi: [
      { nome: 'fonte', etichetta: 'Fonte', tipo: 'testo', elenco: 'elenco-fonti-macro', segnaposto: 'es. ISTAT' },
      { nome: 'fonte_url', etichetta: 'Link alla fonte', tipo: 'url', segnaposto: 'https://' },
      { nome: 'ordine', etichetta: 'Posizione nella pagina', tipo: 'numero', intero: true, minimo: 0, seVuoto: 0, aiuto: 'I numeri più bassi compaiono per primi, anche in homepage.' },
      { nome: 'pubblicato', etichetta: 'Pubblicato', tipo: 'interruttore', spiegazione: 'Visibile a tutti i visitatori. Se non è spuntato, l\'indicatore resta una bozza.' },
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
const CLASSE_CARICA = 'inline-flex cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-within:ring-2 focus-within:ring-blue-700/30';

// ---------------------------------------------------------------------
// Immagini: caricamento nello spazio "immagini" di Supabase Storage
// ---------------------------------------------------------------------

const BUCKET_IMMAGINI = 'immagini';
const TIPI_IMMAGINE = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const ESTENSIONI = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const LIMITE_BYTE = 2 * 1024 * 1024;   // 2 MB, come nel bucket
const LATO_MASSIMO = 1600;             // pixel: le foto più grandi vengono ridotte
let caricamentiInCorso = 0;

function leggiImmagine(file) {
  return new Promise((risolvi, rifiuta) => {
    const indirizzo = URL.createObjectURL(file);
    const immagine = new Image();
    immagine.onload = () => { URL.revokeObjectURL(indirizzo); risolvi(immagine); };
    immagine.onerror = () => { URL.revokeObjectURL(indirizzo); rifiuta(new Error('Il file non sembra un\'immagine valida.')); };
    immagine.src = indirizzo;
  });
}

function canvasInBlob(canvas, tipo, qualita) {
  return new Promise((risolvi) => canvas.toBlob(risolvi, tipo, qualita));
}

// Controlla il file e, se serve, lo riduce a 1600 px e lo comprime.
async function preparaImmagine(file) {
  if (!TIPI_IMMAGINE.includes(file.type)) {
    throw new Error('Formato non supportato: usa un\'immagine PNG, JPEG, WebP o GIF.');
  }
  if (file.type === 'image/gif') {
    if (file.size > LIMITE_BYTE) throw new Error('La GIF supera 2 MB: usa un file più leggero.');
    return { blob: file, tipo: file.type };
  }
  const immagine = await leggiImmagine(file);
  const larghezza = immagine.naturalWidth;
  const altezza = immagine.naturalHeight;
  const scala = Math.min(1, LATO_MASSIMO / Math.max(larghezza, altezza));
  if (scala === 1 && file.size <= LIMITE_BYTE * 0.75) return { blob: file, tipo: file.type };

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(larghezza * scala));
  canvas.height = Math.max(1, Math.round(altezza * scala));
  const contesto = canvas.getContext('2d');
  let tipo = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  if (tipo === 'image/jpeg') {
    contesto.fillStyle = '#ffffff';
    contesto.fillRect(0, 0, canvas.width, canvas.height);
  }
  contesto.drawImage(immagine, 0, 0, canvas.width, canvas.height);
  let blob = await canvasInBlob(canvas, tipo, 0.85);

  if (blob && blob.size > LIMITE_BYTE && tipo === 'image/png') {
    // PNG ancora troppo pesante: si passa a JPEG su sfondo bianco
    contesto.globalCompositeOperation = 'destination-over';
    contesto.fillStyle = '#ffffff';
    contesto.fillRect(0, 0, canvas.width, canvas.height);
    tipo = 'image/jpeg';
    blob = await canvasInBlob(canvas, tipo, 0.85);
  }
  if (!blob) throw new Error('Non è stato possibile elaborare l\'immagine.');
  if (blob.size > LIMITE_BYTE) throw new Error('L\'immagine supera 2 MB anche dopo la riduzione: usa un file più leggero.');
  return { blob, tipo };
}

function nomeFile(file, tipo) {
  const base = String(file.name || 'immagine').replace(/\.[^.]+$/, '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'immagine';
  const casuale = Math.random().toString(36).slice(2, 6);
  return `${Date.now().toString(36)}-${casuale}-${base}.${ESTENSIONI[tipo]}`;
}

function traduciErroreStorage(errore) {
  const testo = String(errore?.message ?? '').toLowerCase();
  const stato = Number(errore?.statusCode ?? errore?.status ?? 0);
  if (testo.includes('bucket not found')) return 'Lo spazio immagini non esiste ancora: esegui lo script 06_immagini.sql su Supabase.';
  if (testo.includes('row-level security') || testo.includes('unauthorized') || stato === 403) return 'Il tuo account non ha i permessi per caricare immagini.';
  if (testo.includes('maximum allowed size') || testo.includes('too large') || stato === 413) return 'L\'immagine supera il limite di 2 MB.';
  if (testo.includes('mime type') || testo.includes('not supported')) return 'Formato non accettato: usa PNG, JPEG, WebP o GIF.';
  if (testo.includes('fetch') || testo.includes('network')) return 'Il caricamento non è riuscito per un problema di connessione: riprova.';
  return `Caricamento non riuscito: ${errore?.message ?? 'errore sconosciuto'}`;
}

// Carica il file e restituisce il suo indirizzo pubblico.
async function caricaImmagine(file, cartella) {
  const { blob, tipo } = await preparaImmagine(file);
  const oggi = new Date();
  const percorsoFile = `${cartella}/${oggi.getFullYear()}-${String(oggi.getMonth() + 1).padStart(2, '0')}/${nomeFile(file, tipo)}`;
  const { error } = await supabase.storage.from(BUCKET_IMMAGINI).upload(percorsoFile, blob, {
    contentType: tipo,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error(traduciErroreStorage(error));
  const { data } = supabase.storage.from(BUCKET_IMMAGINI).getPublicUrl(percorsoFile);
  return data.publicUrl;
}

function indirizzoImmagineValido(testo) {
  return /^https?:\/\/\S+$/i.test(String(testo ?? '').trim());
}

function aggiornaAnteprima(nomeCampo) {
  const campo = document.getElementById(`campo-${nomeCampo}`);
  const riquadro = document.getElementById(`campo-${nomeCampo}-anteprima`);
  if (!campo || !riquadro) return;
  const indirizzo = campo.value.trim();
  document.querySelector(`[data-rimuovi-immagine="${nomeCampo}"]`)?.classList.toggle('hidden', !indirizzo);
  if (!indirizzoImmagineValido(indirizzo)) {
    riquadro.innerHTML = '<span class="px-2 text-center text-xs text-slate-400">Nessuna immagine</span>';
    return;
  }
  riquadro.innerHTML = `<img src="${escapeHtml(indirizzo)}" alt="Anteprima" class="h-full w-full ${riquadro.dataset.adatta}">`;
  riquadro.querySelector('img').addEventListener('error', () => {
    riquadro.innerHTML = '<span class="px-2 text-center text-xs text-red-700">Anteprima non disponibile: controlla il link</span>';
  });
}

function statoCaricamento(elemento, testo, tipo) {
  if (!elemento) return;
  const colori = { errore: 'text-red-700', ok: 'text-emerald-700', info: 'text-slate-600' };
  elemento.className = `text-sm font-medium ${colori[tipo] ?? colori.info}`;
  elemento.textContent = testo;
}

// Collega i pulsanti di caricamento del modulo aperto.
function attivaImmagini(modulo) {
  // Campi "logo" e "copertina"
  modulo.querySelectorAll('input[data-carica-immagine]').forEach((selettore) => {
    const nomeCampo = selettore.dataset.caricaImmagine;
    const campo = document.getElementById(`campo-${nomeCampo}`);
    const stato = document.getElementById(`campo-${nomeCampo}-stato`);
    campo.addEventListener('input', () => aggiornaAnteprima(nomeCampo));
    aggiornaAnteprima(nomeCampo);

    selettore.addEventListener('change', async () => {
      const file = selettore.files?.[0];
      selettore.value = '';
      if (!file) return;
      caricamentiInCorso += 1;
      statoCaricamento(stato, 'Caricamento in corso…', 'info');
      try {
        campo.value = await caricaImmagine(file, selettore.dataset.cartella);
        modificheNonSalvate = true;
        aggiornaAnteprima(nomeCampo);
        statoCaricamento(stato, 'Immagine caricata. Ricordati di salvare.', 'ok');
      } catch (errore) {
        console.error(errore);
        statoCaricamento(stato, errore.message, 'errore');
      } finally {
        caricamentiInCorso -= 1;
      }
    });
  });

  modulo.querySelectorAll('button[data-rimuovi-immagine]').forEach((pulsante) => {
    pulsante.addEventListener('click', () => {
      const nomeCampo = pulsante.dataset.rimuoviImmagine;
      document.getElementById(`campo-${nomeCampo}`).value = '';
      modificheNonSalvate = true;
      aggiornaAnteprima(nomeCampo);
      statoCaricamento(document.getElementById(`campo-${nomeCampo}-stato`), 'Immagine tolta. Ricordati di salvare.', 'info');
    });
  });

  // Immagini dentro i testi in Markdown
  modulo.querySelectorAll('input[data-inserisci-immagine]').forEach((selettore) => {
    const nomeCampo = selettore.dataset.inserisciImmagine;
    const area = document.getElementById(`campo-${nomeCampo}`);
    const stato = document.getElementById(`campo-${nomeCampo}-stato`);
    selettore.addEventListener('change', async () => {
      const file = selettore.files?.[0];
      selettore.value = '';
      if (!file) return;
      const inizio = area.selectionStart ?? area.value.length;
      const fine = area.selectionEnd ?? inizio;
      caricamentiInCorso += 1;
      statoCaricamento(stato, 'Caricamento in corso…', 'info');
      try {
        const indirizzo = await caricaImmagine(file, selettore.dataset.cartella);
        const descrizione = 'Descrizione dell\'immagine';
        const prima = area.value.slice(0, inizio);
        const dopo = area.value.slice(fine);
        const aCapoPrima = prima && !prima.endsWith('\n\n') ? (prima.endsWith('\n') ? '\n' : '\n\n') : '';
        const aCapoDopo = dopo.startsWith('\n') ? '\n' : '\n\n';
        const testo = `${aCapoPrima}![${descrizione}](${indirizzo})${aCapoDopo}`;
        area.value = prima + testo + dopo;
        const posizione = prima.length + aCapoPrima.length + 2;
        area.focus();
        area.setSelectionRange(posizione, posizione + descrizione.length);
        modificheNonSalvate = true;
        statoCaricamento(stato, 'Immagine inserita: scrivi una breve descrizione al posto del testo selezionato.', 'ok');
      } catch (errore) {
        console.error(errore);
        statoCaricamento(stato, errore.message, 'errore');
      } finally {
        caricamentiInCorso -= 1;
      }
    });
  });
}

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
    if (testo.includes('indicatori_macro_unico')) return 'Esiste già un indicatore con questo nome per questa area. Aprilo dall\'elenco e aggiorna il dato.';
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

function badgeStato(pubblicato, etichetta = 'Pubblicata') {
  return pubblicato
    ? `<span class="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">${etichetta}</span>`
    : '<span class="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-300">Bozza</span>';
}

// Giorni trascorsi da una data "AAAA-MM-GG"
function giorniDa(dataTesto) {
  const parti = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dataTesto ?? ''));
  if (!parti) return 0;
  const data = new Date(Number(parti[1]), Number(parti[2]) - 1, Number(parti[3]));
  return Math.floor((Date.now() - data.getTime()) / 86400000);
}

function valoreMacroTesto(valore, unita) {
  const numero = formatNumero(valore, unita === '%' ? 1 : 0, 2);
  if (numero === '—') return numero;
  return unita === '%' ? `${numero}%` : `${numero} ${escapeHtml(unita)}`;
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
// Vista: elenco indicatori macro
// ---------------------------------------------------------------------

function rigaMacroHtml(m) {
  const vecchio = giorniDa(m.data_riferimento) > 75;
  const precedente = m.valore_precedente !== null && m.valore_precedente !== undefined
    ? ` <span class="font-normal text-slate-500">(prima ${valoreMacroTesto(m.valore_precedente, m.unita)})</span>`
    : '';
  return `
    <li data-cerca="${escapeHtml(`${m.nome} ${m.area}`.toLowerCase())}" data-filtro="${escapeHtml(m.area)}">
      <a href="#/macro/${encodeURIComponent(m.id)}"
        class="grid gap-2 px-4 py-4 hover:bg-slate-50 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.6fr)_auto_auto] sm:items-center sm:gap-6 sm:px-5">
        <div class="min-w-0">
          <p class="font-semibold text-slate-900">${escapeHtml(m.nome)}</p>
          <p class="text-sm text-slate-500">${escapeHtml(m.area)}${m.ordine ? `, posizione ${m.ordine}` : ''}</p>
        </div>
        <div class="text-sm">
          <p class="cifre font-semibold text-slate-900">${valoreMacroTesto(m.valore, m.unita)}${precedente}</p>
          <p class="${vecchio ? 'font-medium text-red-700' : 'text-slate-600'}">Dato al ${formatData(m.data_riferimento)}${vecchio ? ': da aggiornare?' : ''}</p>
        </div>
        <div>${badgeStato(m.pubblicato, 'Pubblicato')}</div>
        <span class="text-sm font-semibold text-blue-800">Modifica</span>
      </a>
    </li>`;
}

async function vistaElencoMacro() {
  vista.innerHTML = intestazioneElencoHtml('Indicatori macro', 'Tutti gli indicatori, comprese le bozze non visibili al pubblico.', '#/macro/nuova', 'Nuovo indicatore');
  const contenitore = document.getElementById('contenitore-elenco');

  const { data, error } = await supabase
    .from('indicatori_macro')
    .select('id, nome, area, valore, valore_precedente, unita, data_riferimento, ordine, pubblicato')
    .order('ordine', { ascending: true })
    .order('nome', { ascending: true });

  if (error) {
    contenitore.innerHTML = avvisoHtml(`Impossibile caricare gli indicatori. ${traduciErroreDb(error)}`, 'errore');
    return;
  }
  if (!data.length) {
    contenitore.innerHTML = elencoVuotoHtml('Non ci sono ancora indicatori.', 'Aggiungi il primo con «Nuovo indicatore», ad esempio l\'inflazione in Italia.');
    return;
  }

  const pubblicati = data.filter((m) => m.pubblicato).length;
  const aree = [...new Set(data.map((m) => m.area))].sort((x, y) => x.localeCompare(y, 'it'));
  const opzioni = '<option value="">Tutte le aree</option>'
    + aree.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join('');
  contenitore.innerHTML = `
    ${barraRicercaHtml('Cerca per nome', `${data.length} ${data.length === 1 ? 'indicatore' : 'indicatori'}, ${pubblicati} ${pubblicati === 1 ? 'pubblicato' : 'pubblicati'}`, opzioni)}
    <ul id="elenco-contenuti" class="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
      ${data.map(rigaMacroHtml).join('')}
    </ul>
    <p id="nessun-risultato" class="mt-4 hidden text-sm text-slate-600">Nessun indicatore corrisponde alla ricerca.</p>`;
  attivaRicerca(true);
}

// Pulsante «Inserisci il nuovo dato»: sposta il valore attuale in «Valore precedente».
function attivaNuovoDato() {
  const pulsante = document.getElementById('pulsante-nuovo-dato');
  if (!pulsante) return;
  pulsante.addEventListener('click', () => {
    const valore = document.getElementById('campo-valore');
    const precedente = document.getElementById('campo-valore_precedente');
    const data = document.getElementById('campo-data_riferimento');
    if (valore.value.trim()) precedente.value = valore.value.trim();
    valore.value = '';
    data.value = '';
    modificheNonSalvate = true;
    avvisoModulo('Scrivi il nuovo valore e la nuova data, poi premi «Salva indicatore».', 'info');
    valore.focus();
  });
}

// ---------------------------------------------------------------------
// Moduli (parte comune)
// ---------------------------------------------------------------------

// allineaInBasso: nelle griglie di numeri le caselle restano allineate anche se un'etichetta va a capo.
function campoHtml(campo, valore, allineaInBasso = false) {
  const id = `campo-${campo.nome}`;
  const inBasso = allineaInBasso && !campo.pieno;
  const larghezza = campo.pieno ? 'col-span-full' : (inBasso ? 'flex flex-col' : '');
  const asterisco = campo.obbligatorio ? ' <span class="text-red-700" aria-hidden="true">*</span>' : '';
  const aiuto = campo.aiuto ? `<p id="${id}-aiuto" class="mt-1 text-xs leading-relaxed text-slate-500">${escapeHtml(campo.aiuto)}</p>` : '';
  const errore = `<p id="${id}-errore" class="mt-1 hidden text-xs font-medium text-red-700"></p>`;
  const descrittori = `aria-describedby="${campo.aiuto ? `${id}-aiuto ` : ''}${id}-errore"`;
  const richiesto = campo.obbligatorio ? ' required aria-required="true"' : '';
  const segnaposto = campo.segnaposto ? ` placeholder="${escapeHtml(campo.segnaposto)}"` : '';
  const etichetta = `<label for="${id}" class="${CLASSE_ETICHETTA}${inBasso ? ' flex-1' : ''}">${escapeHtml(campo.etichetta)}${asterisco}</label>`;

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
    case 'immagine': {
      const formato = campo.anteprima === 'larga'
        ? { riquadro: 'h-24 w-40', adatta: 'object-cover' }
        : { riquadro: 'h-24 w-24', adatta: 'object-contain p-1' };
      return `<div class="col-span-full">${etichetta}
        <div class="mt-1 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
          <div id="${id}-anteprima" data-adatta="${formato.adatta}" class="${formato.riquadro} flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50"></div>
          <div class="min-w-0 flex-1">
            <input id="${id}" name="${campo.nome}" type="url" value="${escapeHtml(valore ?? '')}" class="${CLASSE_CAMPO} mt-0"${segnaposto} ${descrittori}>
            <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <label class="${CLASSE_CARICA}">Carica dal dispositivo<input type="file" accept="${TIPI_IMMAGINE.join(',')}" class="sr-only" data-carica-immagine="${campo.nome}" data-cartella="${campo.cartella}"></label>
              <button type="button" data-rimuovi-immagine="${campo.nome}" class="text-sm font-semibold text-red-700 hover:underline${valore ? '' : ' hidden'}">Rimuovi</button>
              <span id="${id}-stato" class="text-sm" role="status" aria-live="polite"></span>
            </div>
            ${aiuto}${errore}
          </div>
        </div></div>`;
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
      const strumenti = campo.immaginiNelTesto
        ? `<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label class="${CLASSE_CARICA}">Inserisci un'immagine nel testo<input type="file" accept="${TIPI_IMMAGINE.join(',')}" class="sr-only" data-inserisci-immagine="${campo.nome}" data-cartella="${campo.immaginiNelTesto}"></label>
            <span id="${id}-stato" class="text-sm" role="status" aria-live="polite"></span>
          </div>`
        : '';
      return `<div class="${larghezza}">${etichetta}
        <textarea id="${id}" name="${campo.nome}" rows="${campo.righe ?? 4}" class="${CLASSE_CAMPO} leading-relaxed"${richiesto} ${descrittori}>${escapeHtml(testo)}</textarea>
        ${strumenti}${aiuto}${errore}</div>`;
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

function sezioneHtml(sezione, valori, inModifica) {
  const griglia = sezione.griglia === 'numeri'
    ? 'grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4'
    : 'grid gap-x-4 gap-y-5 sm:grid-cols-2';
  const azione = sezione.azione && inModifica
    ? `<div class="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50 p-3">
        <button type="button" id="${sezione.azione.id}" class="${CLASSE_SECONDARIO}">${escapeHtml(sezione.azione.testo)}</button>
        <p class="min-w-0 flex-1 text-sm text-slate-600">${escapeHtml(sezione.azione.spiegazione)}</p>
      </div>`
    : '';
  return `
    <section class="rounded-lg border border-slate-200 bg-white p-5 sm:p-6" aria-labelledby="sezione-${sezione.id}">
      <h2 id="sezione-${sezione.id}" class="font-titolo text-xl font-semibold text-slate-900">${escapeHtml(sezione.titolo)}</h2>
      ${sezione.descrizione ? `<p class="mt-1 text-sm text-slate-600">${escapeHtml(sezione.descrizione)}</p>` : ''}
      ${azione}
      <div class="mt-5 ${griglia}">
        ${sezione.campi.map((campo) => campoHtml(campo, valori[campo.nome], sezione.griglia === 'numeri')).join('')}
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
        case 'immagine':
        case 'area': {
          let valore = elemento.value.trim();
          if (campo.tipo === 'maiuscolo') valore = valore.toUpperCase();
          dati[campo.nome] = valore === '' ? (campo.seVuoto ?? null) : valore;
          if (campo.obbligatorio && valore === '') errori[campo.nome] = 'Campo obbligatorio.';
          else if (campo.minimoCaratteri && valore && valore.length < campo.minimoCaratteri) errori[campo.nome] = `Almeno ${campo.minimoCaratteri} caratteri.`;
          else if (campo.massimo && valore.length > campo.massimo) errori[campo.nome] = `Massimo ${campo.massimo} caratteri (ora sono ${valore.length}).`;
          else if ((campo.tipo === 'url' || campo.tipo === 'immagine') && valore && !/^https?:\/\/\S+$/i.test(valore)) errori[campo.nome] = 'L\'indirizzo deve iniziare con https://';
          break;
        }
        case 'etichette':
          dati[campo.nome] = [...new Set(elemento.value.split(',').map((t) => t.trim()).filter(Boolean))];
          break;
        case 'numero': {
          const risultato = leggiNumero(elemento.value);
          if (risultato.errore) errori[campo.nome] = risultato.errore;
          else if (campo.obbligatorio && risultato.valore === null) errori[campo.nome] = 'Campo obbligatorio.';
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
    etichettaPubblicato: 'Pubblicata',
    indirizzoPubblico: (v) => percorso(`azienda.html?slug=${encodeURIComponent(v.slug)}`),
    testoLinkPubblico: (pubblicato) => (pubblicato ? 'Apri la pagina pubblica' : 'Anteprima della bozza'),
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
    etichettaPubblicato: 'Pubblicata',
    indirizzoPubblico: (v) => percorso(`guida.html?slug=${encodeURIComponent(v.slug)}`),
    testoLinkPubblico: (pubblicato) => (pubblicato ? 'Apri la pagina pubblica' : 'Anteprima della bozza'),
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
  macro: {
    tabella: 'indicatori_macro',
    sezioni: SEZIONI_MACRO,
    campoNome: 'nome',
    campoPubblicato: 'pubblicato',
    etichettaPubblicato: 'Pubblicato',
    indirizzoPubblico: () => percorso('macro.html'),
    testoLinkPubblico: (pubblicato) => (pubblicato ? 'Apri la pagina Macroeconomia' : 'Anteprima nella pagina Macroeconomia'),
    elenco: vistaElencoMacro,
    testi: {
      nuovo: 'Nuovo indicatore',
      intro: 'I campi con * sono obbligatori. Puoi salvarlo come bozza e pubblicarlo in seguito.',
      crea: 'Crea indicatore',
      salva: 'Salva indicatore',
      elimina: 'Elimina indicatore',
      creato: 'Indicatore creato.',
      salvato: 'Indicatore salvato.',
      confermaElimina: (nome) => `Eliminare definitivamente l'indicatore «${nome}»? L'operazione non si può annullare.`,
      eliminato: (nome) => `L'indicatore «${nome}» è stato eliminato.`,
      dopoCreazione: '',
    },
    valoriIniziali: () => ({
      area: 'Italia',
      unita: '%',
      ordine: 0,
      pubblicato: false,
    }),
    sottotitolo: (v) => `${escapeHtml(v.area)}${v.aggiornato_il ? `, ultima modifica il ${formatData(v.aggiornato_il)}` : ''}`,
    elenchiSuggeriti: () => `
      <datalist id="elenco-nomi-macro">${NOMI_INDICATORI.map((n) => `<option value="${escapeHtml(n)}"></option>`).join('')}</datalist>
      <datalist id="elenco-aree-macro">${AREE_MACRO.map((a) => `<option value="${escapeHtml(a)}"></option>`).join('')}</datalist>
      <datalist id="elenco-unita-macro">${UNITA_MACRO.map((u) => `<option value="${escapeHtml(u)}"></option>`).join('')}</datalist>
      <datalist id="elenco-fonti-macro">${FONTI_MACRO.map((f) => `<option value="${escapeHtml(f)}"></option>`).join('')}</datalist>`,
    sezioneExtraHtml: () => '',
    attivaExtra: () => attivaNuovoDato(),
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
    ? `<a href="${conf.indirizzoPubblico(valori)}" target="_blank" rel="noopener" class="mt-3 inline-flex text-sm font-semibold text-blue-800 hover:underline">${conf.testoLinkPubblico(pubblicato)}</a>`
    : '';

  vista.innerHTML = `
    <div class="mb-6">
      <a href="#/${tipo}" class="text-sm font-semibold text-blue-800 hover:underline">Torna all'elenco</a>
      <div class="mt-3 flex flex-wrap items-center gap-3">
        <h1 class="font-titolo text-3xl font-semibold text-slate-900">${id ? escapeHtml(valori[conf.campoNome]) : conf.testi.nuovo}</h1>
        ${id ? badgeStato(pubblicato, conf.etichettaPubblicato) : ''}
      </div>
      ${id ? `<p class="mt-1 text-sm text-slate-500">${conf.sottotitolo(valori)}</p>` : `<p class="mt-1 text-sm text-slate-600">${conf.testi.intro}</p>`}
      ${linkPubblico}
    </div>
    ${prendiAvvisoInSospeso()}
    <form id="modulo-contenuto" class="space-y-6" novalidate>
      ${conf.elenchiSuggeriti()}
      ${conf.sezioni.map((sezione) => sezioneHtml(sezione, valori, Boolean(id))).join('')}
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
  attivaImmagini(modulo);

  if (id) {
    document.getElementById('pulsante-elimina').addEventListener('click', () => elimina(tipo, id, valori[conf.campoNome]));
    conf.attivaExtra(id);
  }
}

async function salva(tipo, modulo, id) {
  const conf = CONTENUTI[tipo];
  if (caricamentiInCorso > 0) {
    avvisoModulo('Attendi la fine del caricamento dell\'immagine, poi salva.', 'info');
    return;
  }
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
// #/macro,   #/macro/nuova,   #/macro/<id>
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
