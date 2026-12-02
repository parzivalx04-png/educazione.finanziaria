// =====================================================================
//  CRYPTO E FOREX
//  File nella repository: assets/js/mercati.js
//
//  Usato da mercati.html. Inserisce i widget di TradingView
//  (quotazioni, grafico, calendario economico) e mostra le guide
//  delle categorie Crypto e Forex prese dal database.
//
//  Per cambiare i simboli mostrati basta modificare i due elenchi qui
//  sotto: il nome del simbolo è quello di TradingView (es. FX:EURUSD).
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { mostraLayout, escapeHtml, percorso } from './layout.js';

mostraLayout('mercati');

// Simboli selezionabili per il grafico (il primo è quello iniziale)
const SIMBOLI_GRAFICO = [
  { simbolo: 'FX:EURUSD', etichetta: 'EUR/USD' },
  { simbolo: 'FX:GBPUSD', etichetta: 'GBP/USD' },
  { simbolo: 'FX:USDJPY', etichetta: 'USD/JPY' },
  { simbolo: 'OANDA:XAUUSD', etichetta: 'Oro' },
  { simbolo: 'BITSTAMP:BTCUSD', etichetta: 'Bitcoin' },
  { simbolo: 'BITSTAMP:ETHUSD', etichetta: 'Ethereum' },
];

// Elenco delle quotazioni, diviso in gruppi
const GRUPPI_QUOTAZIONI = [
  {
    name: 'Forex',
    symbols: [
      { name: 'FX:EURUSD', displayName: 'EUR/USD' },
      { name: 'FX:GBPUSD', displayName: 'GBP/USD' },
      { name: 'FX:USDJPY', displayName: 'USD/JPY' },
      { name: 'FX:USDCHF', displayName: 'USD/CHF' },
      { name: 'FX:EURGBP', displayName: 'EUR/GBP' },
      { name: 'OANDA:XAUUSD', displayName: 'Oro (XAU/USD)' },
    ],
  },
  {
    name: 'Crypto',
    symbols: [
      { name: 'BITSTAMP:BTCUSD', displayName: 'Bitcoin (BTC/USD)' },
      { name: 'BITSTAMP:BTCEUR', displayName: 'Bitcoin (BTC/EUR)' },
      { name: 'BITSTAMP:ETHUSD', displayName: 'Ethereum (ETH/USD)' },
      { name: 'COINBASE:SOLUSD', displayName: 'Solana (SOL/USD)' },
    ],
  },
];

const URL_WIDGET = 'https://s3.tradingview.com/external-embedding/';

// ---------------------------------------------------------------------
// Inserimento di un widget TradingView in un contenitore della pagina
// ---------------------------------------------------------------------

function inserisciWidget(contenitore, nomeScript, opzioni, attribuzione) {
  contenitore.innerHTML = `
    <div class="tradingview-widget-container" style="height:100%;width:100%">
      <div class="tradingview-widget-container__widget" style="height:calc(100% - 24px);width:100%"></div>
      <div class="tradingview-widget-copyright pt-1 text-xs text-slate-500">
        <a href="https://it.tradingview.com/" rel="noopener nofollow" target="_blank" class="text-blue-800 hover:underline">${escapeHtml(attribuzione)}</a> di TradingView
      </div>
    </div>`;
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = URL_WIDGET + nomeScript;
  script.async = true;
  script.textContent = JSON.stringify(opzioni);
  contenitore.querySelector('.tradingview-widget-container').appendChild(script);
}

// ---------------------------------------------------------------------
// Quotazioni
// ---------------------------------------------------------------------

function mostraQuotazioni() {
  inserisciWidget(document.getElementById('widget-quotazioni'), 'embed-widget-market-quotes.js', {
    width: '100%',
    height: '100%',
    symbolsGroups: GRUPPI_QUOTAZIONI,
    showSymbolLogo: true,
    isTransparent: false,
    colorTheme: 'light',
    backgroundColor: '#ffffff',
    locale: 'it',
  }, 'Quotazioni');
}

// ---------------------------------------------------------------------
// Grafico con scelta del simbolo
// ---------------------------------------------------------------------

function mostraGrafico(simbolo) {
  inserisciWidget(document.getElementById('widget-grafico'), 'embed-widget-advanced-chart.js', {
    autosize: true,
    symbol: simbolo,
    interval: '60',
    timezone: 'Europe/Rome',
    theme: 'light',
    style: '1',
    locale: 'it',
    backgroundColor: 'rgba(255, 255, 255, 1)',
    withdateranges: true,
    hide_side_toolbar: true,
    allow_symbol_change: true,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com',
  }, `Grafico ${simbolo}`);

  document.querySelectorAll('#scelta-simbolo button').forEach((pulsante) => {
    const scelto = pulsante.dataset.simbolo === simbolo;
    pulsante.setAttribute('aria-pressed', String(scelto));
    pulsante.className = `rounded-md px-3 py-1.5 text-sm font-semibold ${scelto
      ? 'bg-slate-900 text-white'
      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`;
  });
}

function preparaSceltaSimbolo() {
  const gruppo = document.getElementById('scelta-simbolo');
  gruppo.innerHTML = SIMBOLI_GRAFICO
    .map((s) => `<button type="button" data-simbolo="${escapeHtml(s.simbolo)}" aria-pressed="false" class="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">${escapeHtml(s.etichetta)}</button>`)
    .join('');
  gruppo.addEventListener('click', (evento) => {
    const pulsante = evento.target.closest('button[data-simbolo]');
    if (pulsante && pulsante.getAttribute('aria-pressed') !== 'true') mostraGrafico(pulsante.dataset.simbolo);
  });
  mostraGrafico(SIMBOLI_GRAFICO[0].simbolo);
}

// ---------------------------------------------------------------------
// Calendario economico (caricato solo quando la sezione diventa visibile)
// ---------------------------------------------------------------------

function mostraCalendario() {
  inserisciWidget(document.getElementById('widget-calendario'), 'embed-widget-events.js', {
    width: '100%',
    height: '100%',
    colorTheme: 'light',
    isTransparent: false,
    locale: 'it',
    importanceFilter: '0,1',
    countryFilter: 'eu,it,de,us,gb,jp,cn',
  }, 'Calendario economico');
}

function preparaCalendario() {
  const sezione = document.getElementById('widget-calendario');
  if (!('IntersectionObserver' in window)) {
    mostraCalendario();
    return;
  }
  const osservatore = new IntersectionObserver((voci) => {
    if (voci.some((voce) => voce.isIntersecting)) {
      osservatore.disconnect();
      mostraCalendario();
    }
  }, { rootMargin: '300px 0px' });
  osservatore.observe(sezione);
}

// ---------------------------------------------------------------------
// Guide Crypto e Forex dal database
// ---------------------------------------------------------------------

function confrontaOrdine(x, y) {
  return (x.ordine ?? 0) - (y.ordine ?? 0)
    || String(x.data_pubblicazione ?? '').localeCompare(String(y.data_pubblicazione ?? ''))
    || x.titolo.localeCompare(y.titolo, 'it');
}

function colonnaGuideHtml(titolo, guide) {
  const elenco = guide.length
    ? `<ul class="mt-2 divide-y divide-slate-200">${guide.map((g) => `
        <li>
          <a href="${percorso(`guida.html?slug=${encodeURIComponent(g.slug)}`)}" class="group block rounded-md px-2 py-3 hover:bg-white">
            <p class="font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(g.titolo)}</p>
            <p class="text-sm text-slate-500">Livello ${escapeHtml(g.livello)}</p>
          </a>
        </li>`).join('')}</ul>`
    : '<p class="mt-3 text-sm text-slate-600">Le prime guide sono in preparazione.</p>';
  return `<div><h3 class="font-titolo text-xl font-semibold text-slate-900">${titolo}</h3>${elenco}</div>`;
}

async function caricaGuide() {
  const contenitore = document.getElementById('guide-mercati');
  if (problemaConfigurazione) {
    contenitore.innerHTML = `<p class="text-sm text-red-700">${escapeHtml(problemaConfigurazione)}</p>`;
    return;
  }
  try {
    const { data, error } = await supabase
      .from('guide')
      .select('titolo, slug, categoria, livello, ordine, data_pubblicazione')
      .in('categoria', ['forex', 'crypto'])
      .eq('pubblicato', true);
    if (error) throw error;
    const guide = data ?? [];
    contenitore.innerHTML = colonnaGuideHtml('Forex', guide.filter((g) => g.categoria === 'forex').sort(confrontaOrdine).slice(0, 6))
      + colonnaGuideHtml('Crypto', guide.filter((g) => g.categoria === 'crypto').sort(confrontaOrdine).slice(0, 6));
  } catch (errore) {
    console.error(errore);
    contenitore.innerHTML = '<p class="text-sm text-red-700">Impossibile caricare le guide in questo momento. Riprova tra poco.</p>';
  }
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

mostraQuotazioni();
preparaSceltaSimbolo();
preparaCalendario();
caricaGuide();
