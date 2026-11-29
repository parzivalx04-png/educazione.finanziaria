// =====================================================================
//  SCHEDA DI UN'AZIENDA
//  File nella repository: assets/js/azienda.js
//
//  Usato da azienda.html?slug=nome-azienda. Mostra prezzo di
//  riferimento, voti A/B/C, grafico TradingView, metriche, tesi con
//  punti di forza e rischi, le tre analisi e le note di aggiornamento.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import {
  mostraLayout,
  escapeHtml,
  formatNumero,
  formatData,
  percorso,
  PARTI_METODO,
  NOME_SITO,
} from './layout.js';

mostraLayout('aziende');

const contenitore = document.getElementById('scheda');

const TIPI_NOTA = {
  revisione: 'Revisione dell\'analisi',
  trimestrale: 'Trimestrale',
  notizia: 'Notizia',
  catalizzatore: 'Catalizzatore',
  altro: 'Altro',
};

// Metriche mostrate nel riquadro laterale, divise per gruppo.
// segno: true = verde se positivo, rosso se negativo.
const GRUPPI_METRICHE = [
  {
    titolo: 'Valutazione',
    metriche: [
      { campo: 'pe', etichetta: 'P/E', formato: 'multiplo', spiegazione: 'Quanto si paga in borsa per ogni unità di utile annuo.' },
      { campo: 'pe_forward', etichetta: 'P/E forward', formato: 'multiplo', spiegazione: 'Come il P/E, ma sugli utili attesi nei prossimi 12 mesi.' },
      { campo: 'ev_ebitda', etichetta: 'EV/EBITDA', formato: 'multiplo', spiegazione: 'Valore dell\'impresa, debito compreso, rispetto al margine operativo lordo.' },
      { campo: 'capitalizzazione_mld', etichetta: 'Capitalizzazione', formato: 'miliardi', spiegazione: 'Valore di borsa di tutte le azioni.' },
    ],
  },
  {
    titolo: 'Redditività',
    metriche: [
      { campo: 'roe_pct', etichetta: 'ROE', formato: 'percentuale', segno: true, spiegazione: 'Utile prodotto ogni 100 di capitale dei soci.' },
      { campo: 'roic_pct', etichetta: 'ROIC', formato: 'percentuale', segno: true, spiegazione: 'Rendimento di tutto il capitale investito, debito compreso.' },
      { campo: 'margine_lordo_pct', etichetta: 'Margine lordo', formato: 'percentuale', segno: true, spiegazione: 'Quota dei ricavi che resta dopo i costi di produzione.' },
      { campo: 'margine_operativo_pct', etichetta: 'Margine operativo', formato: 'percentuale', segno: true, spiegazione: 'Quota dei ricavi che resta dopo tutti i costi della gestione.' },
      { campo: 'margine_netto_pct', etichetta: 'Margine netto', formato: 'percentuale', segno: true, spiegazione: 'Quota dei ricavi che diventa utile, dopo interessi e tasse.' },
    ],
  },
  {
    titolo: 'Crescita, cassa e debito',
    metriche: [
      { campo: 'crescita_ricavi_pct', etichetta: 'Crescita dei ricavi', formato: 'percentuale', segno: true, spiegazione: 'Variazione dei ricavi rispetto all\'anno precedente.' },
      { campo: 'fcf_mld', etichetta: 'Free cash flow', formato: 'miliardi', segno: true, spiegazione: 'Cassa generata dopo gli investimenti necessari all\'attività.' },
      { campo: 'debito_equity', etichetta: 'Debito/Equity', formato: 'rapporto', spiegazione: 'Debito finanziario rispetto al capitale dei soci.' },
      { campo: 'dividend_yield_pct', etichetta: 'Dividend yield', formato: 'percentuale', spiegazione: 'Dividendo annuo in percentuale del prezzo.' },
    ],
  },
];

const COLORI_GIUDIZIO = {
  verde: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  neutro: 'bg-slate-100 text-slate-700 ring-slate-300',
  rosso: 'bg-red-50 text-red-800 ring-red-200',
};
const GIUDIZIO_MOAT = { Ampio: 'verde', Stretto: 'neutro', Assente: 'rosso' };
const GIUDIZIO_RISCHIO = { Basso: 'verde', Medio: 'neutro', Alto: 'rosso' };

// ---------------------------------------------------------------------
// Markdown (caricato a parte: se non arriva, il testo resta leggibile)
// ---------------------------------------------------------------------

let convertiMarkdown = null;

async function caricaMarkdown() {
  try {
    const [{ marked }, moduloPurify] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/marked@18/+esm'),
      import('https://cdn.jsdelivr.net/npm/dompurify@3/+esm'),
    ]);
    const DOMPurify = moduloPurify.default;
    convertiMarkdown = (testo) => DOMPurify.sanitize(marked.parse(testo, { gfm: true, breaks: true }));
  } catch (errore) {
    console.warn('Markdown non disponibile, mostro il testo semplice.', errore);
  }
}

function testoMarkdownHtml(testo) {
  if (!testo) return '';
  if (convertiMarkdown) return convertiMarkdown(testo);
  return `<p class="whitespace-pre-line">${escapeHtml(testo)}</p>`;
}

// ---------------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------------

function urlSicuro(indirizzo) {
  return typeof indirizzo === 'string' && /^https?:\/\/\S+$/i.test(indirizzo.trim()) ? indirizzo.trim() : null;
}

function valoreMetrica(valore, formato, valuta) {
  if (valore === null || valore === undefined) return null;
  switch (formato) {
    case 'multiplo': return `${formatNumero(valore, 1, 1)}x`;
    case 'percentuale': return `${formatNumero(valore, 1, 1)}%`;
    case 'miliardi': return `${formatNumero(valore, 1, 2)} mld ${escapeHtml(valuta)}`;
    default: return formatNumero(valore, 2, 2);
  }
}

function coloreSegno(valore) {
  if (Number(valore) > 0) return 'text-emerald-700';
  if (Number(valore) < 0) return 'text-red-700';
  return 'text-slate-900';
}

function etichettaGiudizio(testo, colore) {
  return `<span class="inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ring-1 ${COLORI_GIUDIZIO[colore] ?? COLORI_GIUDIZIO.neutro}">${testo}</span>`;
}

function votoGrandeHtml(voto) {
  if (voto === null || voto === undefined) {
    return '<p class="mt-1 text-sm text-slate-500">Voto non ancora assegnato</p>';
  }
  const valore = Math.max(0, Math.min(5, Number(voto)));
  let segmenti = '';
  for (let i = 1; i <= 5; i += 1) segmenti += `<span class="${i <= valore ? 'pieno' : ''}"></span>`;
  return `<div class="mt-1.5 flex items-center gap-2"><span class="voto voto-grande" aria-hidden="true">${segmenti}</span><span class="cifre text-sm text-slate-600">${valore} su 5</span></div>`;
}

function simboloPaginaTradingView(simbolo) {
  return `https://it.tradingview.com/symbols/${encodeURIComponent(simbolo.replace(':', '-'))}/`;
}

// ---------------------------------------------------------------------
// Blocchi della scheda
// ---------------------------------------------------------------------

function intestazioneHtml(a) {
  const dettagli = [a.settore, a.industria, a.paese].filter(Boolean).map(escapeHtml).join(', ');
  const sito = urlSicuro(a.sito_web);
  const logo = urlSicuro(a.logo_url);
  const dataAnalisi = formatData(a.data_ultimo_aggiornamento);

  const bozza = a.pubblicata ? '' : `
    <div class="bg-slate-900 text-white">
      <p class="mx-auto max-w-6xl px-4 py-2.5 text-sm sm:px-6"><span class="font-semibold">Anteprima della bozza.</span> Questa scheda non è pubblicata: la vedono solo gli amministratori.</p>
    </div>`;

  return `
    ${bozza}
    <section class="border-b border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 md:pb-10">
        <a href="${percorso('aziende.html')}" class="text-sm font-semibold text-blue-800 hover:underline">Tutte le aziende</a>

        <div class="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-end">
          <div class="min-w-0">
            <div class="flex items-center gap-3">
              ${logo ? `<img src="${escapeHtml(logo)}" alt="" width="40" height="40" class="logo-azienda h-10 w-10 rounded border border-slate-200 bg-white object-contain p-1" loading="lazy">` : ''}
              <span class="cifre rounded border border-slate-300 px-2 py-1 text-sm font-semibold text-slate-900">${escapeHtml(a.simbolo_tradingview ?? `${a.borsa}:${a.ticker}`)}</span>
            </div>
            <h1 class="mt-3 font-titolo text-4xl font-semibold leading-tight text-slate-900 sm:text-5xl">${escapeHtml(a.nome)}</h1>
            <p class="mt-2 text-slate-600">${dettagli}</p>
            ${sito ? `<p class="mt-2"><a href="${escapeHtml(sito)}" target="_blank" rel="noopener nofollow" class="text-sm font-semibold text-blue-800 hover:underline">Sito ufficiale dell'azienda</a></p>` : ''}
          </div>
          ${prezzoHtml(a)}
        </div>

        <div class="mt-8 grid gap-3 sm:grid-cols-3">
          ${['a', 'b', 'c'].map((lettera) => `
            <div class="flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <span class="lettera-metodo text-slate-900" aria-hidden="true">${lettera.toUpperCase()}</span>
              <div class="min-w-0">
                <p class="text-sm font-semibold text-slate-800"><span class="sr-only">Parte ${lettera.toUpperCase()}: </span>${PARTI_METODO[lettera]}</p>
                ${votoGrandeHtml(a[`voto_${lettera}`])}
              </div>
            </div>`).join('')}
        </div>

        <p class="mt-6 max-w-3xl text-sm leading-relaxed text-slate-500">
          ${dataAnalisi ? `Analisi aggiornata il ${dataAnalisi}. ` : ''}I dati sono inseriti a mano dagli autori e possono non riflettere l'ultimo bilancio. Questa scheda ha scopo educativo: non è una raccomandazione di acquisto o di vendita.
        </p>
      </div>
    </section>`;
}

function prezzoHtml(a) {
  const haPrezzo = a.prezzo_riferimento !== null && a.prezzo_riferimento !== undefined;
  const haIntervallo = a.minimo_52_sett !== null && a.minimo_52_sett !== undefined
    && a.massimo_52_sett !== null && a.massimo_52_sett !== undefined;
  if (!haPrezzo && !haIntervallo) return '';

  let intervallo = '';
  if (haIntervallo) {
    const minimo = Number(a.minimo_52_sett);
    const massimo = Number(a.massimo_52_sett);
    let indicatore = '';
    let descrizione = '';
    if (haPrezzo && massimo > minimo) {
      const posizione = Math.max(0, Math.min(100, ((Number(a.prezzo_riferimento) - minimo) / (massimo - minimo)) * 100));
      indicatore = `<span class="intervallo-indicatore" style="left: ${posizione.toFixed(1)}%"></span>`;
      descrizione = `Il prezzo di riferimento si trova al ${Math.round(posizione)}% dell'intervallo tra minimo e massimo.`;
    }
    intervallo = `
      <div class="mt-5">
        <p class="text-sm text-slate-500">Intervallo 52 settimane</p>
        <div class="intervallo mt-3" role="img" aria-label="${escapeHtml(descrizione || 'Intervallo di prezzo a 52 settimane')}">${indicatore}</div>
        <div class="cifre mt-2 flex justify-between text-sm text-slate-600">
          <span>Min ${formatNumero(minimo, 2, 4)}</span>
          <span>Max ${formatNumero(massimo, 2, 4)}</span>
        </div>
      </div>`;
  }

  return `
    <div class="rounded-lg border border-slate-200 p-5">
      ${haPrezzo ? `
        <p class="text-sm text-slate-500">Prezzo di riferimento dell'analisi</p>
        <p class="mt-1 flex items-baseline gap-2">
          <span class="cifre font-titolo text-3xl font-semibold text-slate-900">${formatNumero(a.prezzo_riferimento, 2, 4)}</span>
          <span class="text-sm font-semibold text-slate-500">${escapeHtml(a.valuta)}</span>
        </p>
        ${a.data_prezzo ? `<p class="text-sm text-slate-500">al ${formatData(a.data_prezzo)}</p>` : ''}` : ''}
      ${intervallo}
    </div>`;
}

function graficoHtml(a) {
  const simbolo = a.simbolo_tradingview ?? `${a.borsa}:${a.ticker}`;
  return `
    <section aria-labelledby="titolo-grafico" class="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titolo-grafico" class="font-titolo text-xl font-semibold text-slate-900">Grafico</h2>
        <a href="${simboloPaginaTradingView(simbolo)}" target="_blank" rel="noopener nofollow" class="text-sm font-semibold text-blue-800 hover:underline">Apri ${escapeHtml(simbolo)} su TradingView</a>
      </div>
      <div id="grafico" class="mt-4 h-[360px] sm:h-[460px]"></div>
      <p class="mt-2 text-xs leading-relaxed text-slate-500">Grafico e quotazioni di TradingView. Le quotazioni azionarie possono essere in ritardo rispetto al mercato; se il grafico non compare, il titolo non è disponibile nei widget gratuiti.</p>
    </section>`;
}

function metricheHtml(a) {
  const gruppi = GRUPPI_METRICHE.map((gruppo) => {
    const righe = gruppo.metriche
      .map((m) => {
        const testo = valoreMetrica(a[m.campo], m.formato, a.valuta);
        if (testo === null) return '';
        const colore = m.segno ? coloreSegno(a[m.campo]) : 'text-slate-900';
        return `
          <div class="flex items-baseline justify-between gap-4 py-3">
            <dt class="min-w-0">
              <span class="text-sm font-semibold text-slate-800">${m.etichetta}</span>
              <span class="mt-0.5 block text-xs leading-snug text-slate-500">${m.spiegazione}</span>
            </dt>
            <dd class="cifre shrink-0 text-right font-semibold ${colore}">${testo}</dd>
          </div>`;
      })
      .join('');
    if (!righe) return '';
    return `
      <div class="pt-4 first:pt-0">
        <h3 class="text-sm font-semibold text-slate-500">${gruppo.titolo}</h3>
        <dl class="divide-y divide-slate-100">${righe}</dl>
      </div>`;
  }).join('');

  return `
    <aside aria-labelledby="titolo-metriche" class="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
      <div class="rounded-lg border border-slate-200 bg-white p-5 lg:sticky lg:top-6">
        <h2 id="titolo-metriche" class="font-titolo text-xl font-semibold text-slate-900">Metriche fondamentali</h2>
        <div class="mt-4 space-y-2 divide-y divide-slate-200">
          ${gruppi || '<p class="text-sm text-slate-600">Le metriche non sono ancora state inserite.</p>'}
        </div>
        ${gruppi ? '<p class="mt-4 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-500">Verde e rosso indicano valori positivi o negativi, non un giudizio sull\'azienda.</p>' : ''}
      </div>
    </aside>`;
}

function businessHtml(a) {
  if (!a.descrizione_business) return '';
  return `
    <section aria-labelledby="titolo-business">
      <h2 id="titolo-business" class="font-titolo text-2xl font-semibold text-slate-900">Il business</h2>
      <p class="mt-3 max-w-[68ch] whitespace-pre-line leading-relaxed text-slate-700">${escapeHtml(a.descrizione_business)}</p>
    </section>`;
}

function elencoPuntiHtml(punti, colorePunto) {
  return `<ul class="mt-3 space-y-2.5">${punti.map((punto) => `
    <li class="flex gap-3 leading-relaxed text-slate-700">
      <span class="mt-2.5 h-2 w-2 shrink-0 rounded-full ${colorePunto}" aria-hidden="true"></span>
      <span>${escapeHtml(punto)}</span>
    </li>`).join('')}</ul>`;
}

function tesiHtml(a) {
  const punti = a.punti_di_forza ?? [];
  const rischi = a.rischi ?? [];
  if (!a.tesi_investimento && !punti.length && !rischi.length) return '';
  return `
    <section aria-labelledby="titolo-tesi">
      <h2 id="titolo-tesi" class="font-titolo text-2xl font-semibold text-slate-900">Tesi di investimento</h2>
      ${a.tesi_investimento ? `<p class="mt-3 max-w-[68ch] whitespace-pre-line leading-relaxed text-slate-700">${escapeHtml(a.tesi_investimento)}</p>` : ''}
      ${punti.length || rischi.length ? `
        <div class="mt-6 grid gap-4 md:grid-cols-2">
          <div class="rounded-lg border border-slate-200 bg-white p-5">
            <h3 class="font-semibold text-slate-900">Punti di forza</h3>
            ${punti.length ? elencoPuntiHtml(punti, 'bg-emerald-600') : '<p class="mt-3 text-sm text-slate-500">Non ancora indicati.</p>'}
          </div>
          <div class="rounded-lg border border-slate-200 bg-white p-5">
            <h3 class="font-semibold text-slate-900">Rischi</h3>
            ${rischi.length ? elencoPuntiHtml(rischi, 'bg-red-600') : '<p class="mt-3 text-sm text-slate-500">Non ancora indicati.</p>'}
          </div>
        </div>` : ''}
    </section>`;
}

function analisiHtml(lettera, a) {
  const testi = { a: a.analisi_fondamentale, b: a.analisi_qualitativa, c: a.analisi_mercato };
  let extra = '';

  if (lettera === 'b') {
    const etichette = [];
    if (a.moat) etichette.push(etichettaGiudizio(`Vantaggio competitivo: ${escapeHtml(a.moat.toLowerCase())}`, GIUDIZIO_MOAT[a.moat]));
    if (a.rischio_regolatorio) etichette.push(etichettaGiudizio(`Rischio regolatorio: ${escapeHtml(a.rischio_regolatorio.toLowerCase())}`, GIUDIZIO_RISCHIO[a.rischio_regolatorio]));
    if (etichette.length) extra = `<div class="mt-4 flex flex-wrap gap-2">${etichette.join('')}</div>`;
  }

  if (lettera === 'c') {
    const orizzonti = a.orizzonte ?? [];
    if (orizzonti.length) {
      extra += `<p class="mt-4 text-sm text-slate-600"><span class="font-semibold text-slate-800">Orizzonte temporale:</span> ${orizzonti.map(escapeHtml).join(', ').toLowerCase()}</p>`;
    }
    if (a.kpi_da_monitorare) {
      extra += `
        <div class="mt-4 rounded-lg border border-slate-200 bg-white p-4">
          <h3 class="text-sm font-semibold text-slate-800">KPI da monitorare</h3>
          <p class="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">${escapeHtml(a.kpi_da_monitorare)}</p>
        </div>`;
    }
  }

  const testo = testi[lettera];
  return `
    <section aria-labelledby="analisi-${lettera}" class="border-t border-slate-200 pt-8">
      <div class="flex items-start gap-4">
        <span class="lettera-metodo text-slate-900" aria-hidden="true">${lettera.toUpperCase()}</span>
        <div class="min-w-0">
          <h2 id="analisi-${lettera}" class="font-titolo text-2xl font-semibold text-slate-900"><span class="sr-only">Analisi ${lettera.toUpperCase()}: </span>${PARTI_METODO[lettera]}</h2>
          ${votoGrandeHtml(a[`voto_${lettera}`])}
        </div>
      </div>
      ${extra}
      ${testo
        ? `<div class="testo-analisi mt-5">${testoMarkdownHtml(testo)}</div>`
        : '<p class="mt-5 text-slate-500">Questa parte dell\'analisi è in preparazione.</p>'}
    </section>`;
}

function noteHtml(note) {
  const elenco = note.length
    ? `<ol class="mt-6 space-y-7 border-l border-slate-300 pl-6">${note.map((n) => `
        <li class="relative">
          <span class="absolute -left-[1.92rem] top-1.5 h-3 w-3 rounded-full border-2 border-slate-50 bg-slate-500" aria-hidden="true"></span>
          <p class="text-sm text-slate-500"><time datetime="${escapeHtml(n.data_evento)}">${formatData(n.data_evento)}</time>, ${escapeHtml(TIPI_NOTA[n.tipo] ?? n.tipo)}</p>
          <p class="mt-0.5 font-semibold text-slate-900">${escapeHtml(n.titolo)}</p>
          ${n.contenuto ? `<p class="mt-1 max-w-[68ch] whitespace-pre-line text-sm leading-relaxed text-slate-700">${escapeHtml(n.contenuto)}</p>` : ''}
        </li>`).join('')}</ol>`
    : '<p class="mt-3 text-slate-500">Non ci sono ancora note di aggiornamento.</p>';

  return `
    <section aria-labelledby="titolo-note" class="border-t border-slate-200 pt-8">
      <h2 id="titolo-note" class="font-titolo text-2xl font-semibold text-slate-900">Note di aggiornamento</h2>
      <p class="mt-1 text-sm text-slate-600">Trimestrali, notizie e revisioni dell'analisi, dalla più recente.</p>
      ${elenco}
    </section>`;
}

// ---------------------------------------------------------------------
// Grafico TradingView
// ---------------------------------------------------------------------

function mostraGrafico(a) {
  const area = document.getElementById('grafico');
  if (!area) return;
  const simbolo = a.simbolo_tradingview ?? `${a.borsa}:${a.ticker}`;

  area.innerHTML = `
    <div class="tradingview-widget-container" style="height:100%;width:100%">
      <div class="tradingview-widget-container__widget" style="height:calc(100% - 32px);width:100%"></div>
      <div class="tradingview-widget-copyright text-xs text-slate-500">
        <a href="${simboloPaginaTradingView(simbolo)}" rel="noopener nofollow" target="_blank" class="text-blue-800 hover:underline">Grafico ${escapeHtml(simbolo)}</a> di TradingView
      </div>
    </div>`;

  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
  script.async = true;
  script.textContent = JSON.stringify({
    autosize: true,
    symbol: simbolo,
    interval: 'D',
    timezone: 'exchange',
    theme: 'light',
    style: '1',
    locale: 'it',
    backgroundColor: 'rgba(255, 255, 255, 1)',
    withdateranges: true,
    hide_side_toolbar: true,
    allow_symbol_change: false,
    save_image: false,
    calendar: false,
    support_host: 'https://www.tradingview.com',
  });
  area.querySelector('.tradingview-widget-container').appendChild(script);
}

// ---------------------------------------------------------------------
// Pagina completa
// ---------------------------------------------------------------------

function messaggioPagina(titolo, testo) {
  contenitore.innerHTML = `
    <div class="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
      <h1 class="font-titolo text-3xl font-semibold text-slate-900">${escapeHtml(titolo)}</h1>
      <p class="mt-3 leading-relaxed text-slate-600">${escapeHtml(testo)}</p>
      <a href="${percorso('aziende.html')}" class="mt-6 inline-flex rounded-md bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-800">Vedi tutte le aziende</a>
    </div>`;
}

function mostraScheda(a, note) {
  document.title = `${a.nome} (${a.ticker}) – ${NOME_SITO}`;
  const descrizione = document.querySelector('meta[name="description"]');
  if (descrizione) descrizione.setAttribute('content', `Analisi di ${a.nome} (${a.ticker}): metriche, tesi di investimento, punti di forza e rischi.`);

  contenitore.innerHTML = `
    ${intestazioneHtml(a)}
    <div class="mx-auto grid max-w-6xl gap-8 px-4 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div class="lg:col-start-1 lg:row-start-1">${graficoHtml(a)}</div>
      ${metricheHtml(a)}
      <div class="space-y-10 lg:col-start-1 lg:row-start-2">
        ${businessHtml(a)}
        ${tesiHtml(a)}
        ${analisiHtml('a', a)}
        ${analisiHtml('b', a)}
        ${analisiHtml('c', a)}
        ${noteHtml(note)}
      </div>
    </div>`;

  const logo = contenitore.querySelector('.logo-azienda');
  if (logo) logo.addEventListener('error', () => logo.remove());

  mostraGrafico(a);
}

async function avvia() {
  const slug = new URLSearchParams(location.search).get('slug');

  if (problemaConfigurazione) {
    messaggioPagina('Sito non collegato al database', problemaConfigurazione);
    return;
  }
  if (!slug) {
    messaggioPagina('Nessuna azienda selezionata', 'Scegli un\'azienda dall\'elenco per vedere la sua scheda.');
    return;
  }

  try {
    const [, risultatoAzienda] = await Promise.all([
      caricaMarkdown(),
      supabase.from('aziende').select('*').eq('slug', slug).maybeSingle(),
    ]);

    if (risultatoAzienda.error) {
      messaggioPagina('Impossibile caricare la scheda', risultatoAzienda.error.message);
      return;
    }
    const azienda = risultatoAzienda.data;
    if (!azienda) {
      messaggioPagina('Scheda non trovata', 'L\'azienda che cerchi non esiste oppure non è ancora stata pubblicata.');
      return;
    }

    const { data: note, error: erroreNote } = await supabase
      .from('aziende_aggiornamenti')
      .select('id, data_evento, tipo, titolo, contenuto')
      .eq('azienda_id', azienda.id)
      .order('data_evento', { ascending: false })
      .order('creato_il', { ascending: false });
    if (erroreNote) console.error(erroreNote);

    mostraScheda(azienda, note ?? []);
  } catch (errore) {
    console.error(errore);
    messaggioPagina('Impossibile caricare la scheda', 'Il database non risponde. Controlla la connessione e riprova.');
  }
}

avvia();
