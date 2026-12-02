// =====================================================================
//  ELEMENTI COMUNI A TUTTE LE PAGINE
//  File nella repository: assets/js/layout.js
//
//  - intestazione con menu (anche su smartphone)
//  - piè di pagina con l'avvertenza legale
//  - piccole funzioni per mostrare testi, numeri, date e voti
// =====================================================================

export const NOME_SITO = 'Educazione Finanziaria';

// Radice del sito, calcolata dalla posizione di questo file (assets/js/).
// Così i link funzionano sia su GitHub Pages (che usa una sottocartella)
// sia su Vercel o su un dominio personale.
const RADICE = new URL('../../', import.meta.url);

export function percorso(pagina = '') {
  return new URL(pagina, RADICE).href;
}

export const CATEGORIE = {
  azionario: 'Azionario',
  crypto: 'Crypto',
  forex: 'Forex',
  macro: 'Macro e finanza personale',
};

export const LIVELLI = {
  base: 'base',
  intermedio: 'intermedio',
  avanzato: 'avanzato',
};

export const PARTI_METODO = {
  a: 'Bilancio e numeri',
  b: 'Modello di business e rischi',
  c: 'Mercato e catalizzatori',
};

const VOCI_MENU = [
  { id: 'aziende', etichetta: 'Aziende analizzate', pagina: 'aziende.html' },
  { id: 'mercati', etichetta: 'Crypto e Forex', pagina: 'mercati.html' },
  { id: 'guide', etichetta: 'Guide', pagina: 'guide.html' },
  { id: 'macro', etichetta: 'Macroeconomia', pagina: 'macro.html' },
];

// ---------------------------------------------------------------------
// Funzioni di formattazione
// ---------------------------------------------------------------------

// Rende sicuro un testo prima di inserirlo nella pagina.
export function escapeHtml(valore) {
  return String(valore ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// 1234.5 → "1.234,5". Valore mancante → "—".
export function formatNumero(valore, minimoDecimali = 0, massimoDecimali = 2) {
  if (valore === null || valore === undefined || valore === '') return '—';
  const numero = Number(valore);
  if (!Number.isFinite(numero)) return '—';
  return numero.toLocaleString('it-IT', {
    minimumFractionDigits: minimoDecimali,
    maximumFractionDigits: massimoDecimali,
  });
}

// "2026-11-12" oppure "2026-11-12T10:00:00Z" → "12 nov 2026".
export function formatData(valore) {
  if (!valore) return '';
  const testo = String(valore);
  let data;
  const soloGiorno = /^(\d{4})-(\d{2})-(\d{2})$/.exec(testo);
  if (soloGiorno) {
    data = new Date(Number(soloGiorno[1]), Number(soloGiorno[2]) - 1, Number(soloGiorno[3]));
  } else {
    data = new Date(testo);
  }
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Indicatore grafico di un voto da 1 a 5 (es. per le parti A, B, C).
export function votoHtml(lettera, voto, descrizione) {
  const lettereHtml = `<span class="text-sm font-semibold text-slate-700" aria-hidden="true">${escapeHtml(lettera)}</span>`;
  if (voto === null || voto === undefined) {
    return `<span class="inline-flex items-center gap-1.5">${lettereHtml}<span class="text-sm text-slate-400" aria-hidden="true">n.d.</span><span class="sr-only">${escapeHtml(descrizione)}: voto non disponibile</span></span>`;
  }
  const valore = Math.max(0, Math.min(5, Number(voto)));
  let segmenti = '';
  for (let i = 1; i <= 5; i += 1) {
    segmenti += `<span class="${i <= valore ? 'pieno' : ''}"></span>`;
  }
  return `<span class="inline-flex items-center gap-1.5" title="${escapeHtml(descrizione)}: ${valore} su 5">${lettereHtml}<span class="voto" aria-hidden="true">${segmenti}</span><span class="sr-only">${escapeHtml(descrizione)}: ${valore} su 5</span></span>`;
}

// I tre voti del metodo per una scheda azienda.
export function votiAziendaHtml(azienda) {
  return [
    votoHtml('A', azienda.voto_a, PARTI_METODO.a),
    votoHtml('B', azienda.voto_b, PARTI_METODO.b),
    votoHtml('C', azienda.voto_c, PARTI_METODO.c),
  ].join('');
}

// ---------------------------------------------------------------------
// Intestazione e piè di pagina
// ---------------------------------------------------------------------

const SEGNO_LOGO = `
  <svg class="h-6 w-6 shrink-0" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <rect x="3" y="11" width="4.5" height="10" rx="1" fill="#1e3a5f"></rect>
    <rect x="9.75" y="4" width="4.5" height="17" rx="1" fill="#1e3a5f"></rect>
    <rect x="16.5" y="8" width="4.5" height="13" rx="1" fill="#1e3a5f"></rect>
  </svg>`;

function linkMenu(voce, paginaAttiva, mobile) {
  const attivo = voce.id === paginaAttiva;
  const base = mobile
    ? 'block rounded-md px-3 py-3 text-base'
    : 'rounded-md px-3 py-2 text-sm';
  const stato = attivo
    ? 'font-semibold text-slate-900 bg-slate-100'
    : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50';
  return `<li><a href="${percorso(voce.pagina)}" class="${base} ${stato}"${attivo ? ' aria-current="page"' : ''}>${voce.etichetta}</a></li>`;
}

function intestazioneHtml(paginaAttiva) {
  const vociDesktop = VOCI_MENU.map((v) => linkMenu(v, paginaAttiva, false)).join('');
  const vociMobile = VOCI_MENU.map((v) => linkMenu(v, paginaAttiva, true)).join('');
  return `
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <a href="${percorso('index.html')}" class="flex items-center gap-2.5 rounded-md py-1">
          ${SEGNO_LOGO}
          <span class="font-titolo text-lg font-semibold text-slate-900">${NOME_SITO}</span>
        </a>
        <nav class="hidden lg:block" aria-label="Menu principale">
          <ul class="flex items-center gap-1">${vociDesktop}</ul>
        </nav>
        <button type="button" id="pulsante-menu"
          class="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 lg:hidden"
          aria-expanded="false" aria-controls="menu-mobile">
          <svg class="h-4 w-4" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path>
          </svg>
          Menu
        </button>
      </div>
      <nav id="menu-mobile" class="hidden border-t border-slate-200 px-4 pb-4 pt-2 lg:hidden" aria-label="Menu principale">
        <ul class="space-y-1">${vociMobile}</ul>
      </nav>
    </header>`;
}

function piedeHtml() {
  const anno = new Date().getFullYear();
  const linkPiede = VOCI_MENU
    .map((v) => `<li><a href="${percorso(v.pagina)}" class="hover:text-white hover:underline">${v.etichetta}</a></li>`)
    .join('');
  return `
    <footer class="mt-20 bg-slate-900 text-slate-300">
      <div class="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div class="grid gap-10 md:grid-cols-[1fr_2fr]">
          <div>
            <p class="font-titolo text-lg font-semibold text-white">${NOME_SITO}</p>
            <p class="mt-2 max-w-xs text-sm leading-relaxed text-slate-400">Guide e analisi per capire i mercati e gestire i propri soldi con più consapevolezza.</p>
            <ul class="mt-5 space-y-2 text-sm">${linkPiede}</ul>
          </div>
          <div role="note" aria-labelledby="titolo-avvertenza" class="border-l-2 border-slate-600 pl-5">
            <h2 id="titolo-avvertenza" class="font-titolo text-base font-semibold text-white">Avvertenza</h2>
            <div class="mt-3 max-w-prose space-y-3 text-sm leading-relaxed text-slate-300">
              <p>I contenuti di questo sito hanno esclusivamente scopo educativo e informativo e non costituiscono consulenza finanziaria personalizzata, né sollecitazione all'acquisto o alla vendita di strumenti finanziari.</p>
              <p>Investire comporta rischi, inclusa la perdita del capitale investito. I risultati passati non sono indicativi di quelli futuri. Prima di ogni decisione valuta la tua situazione personale e, se necessario, rivolgiti a un consulente finanziario abilitato.</p>
              <p>Gli autori potrebbero detenere posizioni sugli strumenti finanziari trattati.</p>
            </div>
          </div>
        </div>
        <div class="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-700 pt-6 text-sm text-slate-400">
          <p>© ${anno} ${NOME_SITO}</p>
          <a href="${percorso('admin/index.html')}" class="hover:text-white hover:underline">Area riservata</a>
        </div>
      </div>
    </footer>`;
}

// Da chiamare all'inizio di ogni pagina: mostraLayout('home'), mostraLayout('aziende'), ...
export function mostraLayout(paginaAttiva = '') {
  const contenitoreIntestazione = document.getElementById('intestazione');
  const contenitorePiede = document.getElementById('piede');
  if (contenitoreIntestazione) contenitoreIntestazione.innerHTML = intestazioneHtml(paginaAttiva);
  if (contenitorePiede) contenitorePiede.innerHTML = piedeHtml();

  const pulsante = document.getElementById('pulsante-menu');
  const menu = document.getElementById('menu-mobile');
  if (pulsante && menu) {
    pulsante.addEventListener('click', () => {
      const aperto = pulsante.getAttribute('aria-expanded') === 'true';
      pulsante.setAttribute('aria-expanded', String(!aperto));
      menu.classList.toggle('hidden', aperto);
    });
  }
}
