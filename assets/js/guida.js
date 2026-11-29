// =====================================================================
//  SINGOLA GUIDA
//  File nella repository: assets/js/guida.js
//
//  Usato da guida.html?slug=titolo-della-guida. Mostra il testo
//  (scritto in Markdown), le parole chiave e i link alla guida
//  precedente e successiva dello stesso percorso.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { mostraLayout, escapeHtml, formatData, percorso, CATEGORIE, NOME_SITO } from './layout.js';

mostraLayout('guide');

const contenitore = document.getElementById('guida');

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

function minutiDiLettura(testo) {
  const parole = String(testo ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(parole / 200));
}

function stessoGiorno(a, b) {
  return String(a ?? '').slice(0, 10) === String(b ?? '').slice(0, 10);
}

function confrontaOrdine(x, y) {
  return (x.ordine ?? 0) - (y.ordine ?? 0)
    || String(x.data_pubblicazione ?? '').localeCompare(String(y.data_pubblicazione ?? ''))
    || x.titolo.localeCompare(y.titolo, 'it');
}

// ---------------------------------------------------------------------
// Blocchi della pagina
// ---------------------------------------------------------------------

function navigazioneHtml(precedente, successiva) {
  if (!precedente && !successiva) return '';
  const riquadro = (guida, etichetta, allineamento) => (guida
    ? `<a href="${percorso(`guida.html?slug=${encodeURIComponent(guida.slug)}`)}" class="group block rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400 ${allineamento}">
        <span class="block text-sm text-slate-500">${etichetta}</span>
        <span class="mt-1 block font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(guida.titolo)}</span>
      </a>`
    : '<div class="hidden sm:block"></div>');
  return `
    <nav aria-label="Altre guide del percorso" class="mt-12 grid gap-3 sm:grid-cols-2">
      ${riquadro(precedente, 'Guida precedente', '')}
      ${riquadro(successiva, 'Guida successiva', 'sm:text-right')}
    </nav>`;
}

function guidaHtml(g, precedente, successiva) {
  const categoria = CATEGORIE[g.categoria] ?? g.categoria;
  const immagine = urlSicuro(g.immagine_url);
  const tag = g.tag ?? [];

  const date = [];
  if (g.data_pubblicazione) date.push(`Pubblicata il ${formatData(g.data_pubblicazione)}`);
  if (g.aggiornato_il && g.data_pubblicazione && !stessoGiorno(g.aggiornato_il, g.data_pubblicazione)) {
    date.push(`aggiornata il ${formatData(g.aggiornato_il)}`);
  }
  date.push(`${minutiDiLettura(g.contenuto)} min di lettura`);

  const bozza = g.pubblicato ? '' : `
    <div class="bg-slate-900 text-white">
      <p class="mx-auto max-w-3xl px-4 py-2.5 text-sm sm:px-6"><span class="font-semibold">Anteprima della bozza.</span> Questa guida non è pubblicata: la vedono solo gli amministratori.</p>
    </div>`;

  return `
    ${bozza}
    <article class="mx-auto max-w-3xl px-4 pb-4 pt-8 sm:px-6">
      <a href="${percorso(`guide.html?categoria=${encodeURIComponent(g.categoria)}`)}" class="text-sm font-semibold text-blue-800 hover:underline">Guide: ${escapeHtml(categoria)}</a>

      <header class="mt-6">
        <p class="text-sm text-slate-500"><span class="font-medium text-slate-700">${escapeHtml(categoria)}</span>, livello ${escapeHtml(g.livello)}</p>
        <h1 class="mt-2 font-titolo text-4xl font-semibold leading-tight text-slate-900 sm:text-5xl">${escapeHtml(g.titolo)}</h1>
        ${g.sommario ? `<p class="mt-4 text-xl leading-relaxed text-slate-600">${escapeHtml(g.sommario)}</p>` : ''}
        <p class="mt-4 text-sm text-slate-500">${date.join(', ')}</p>
      </header>

      ${immagine ? `<img src="${escapeHtml(immagine)}" alt="" class="immagine-guida mt-8 w-full rounded-lg border border-slate-200 object-cover" loading="lazy">` : ''}

      <div class="mt-10 border-t border-slate-200 pt-8">
        ${g.contenuto
          ? `<div class="testo-analisi text-[1.0625rem]">${testoMarkdownHtml(g.contenuto)}</div>`
          : '<p class="text-slate-500">Il testo di questa guida è in preparazione.</p>'}
      </div>

      ${tag.length ? `
        <div class="mt-10 flex flex-wrap items-center gap-2">
          <span class="text-sm text-slate-500">Parole chiave:</span>
          ${tag.map((t) => `<a href="${percorso(`guide.html?q=${encodeURIComponent(t)}`)}" class="rounded-full bg-white px-3 py-1 text-sm text-slate-700 ring-1 ring-slate-300 hover:ring-slate-500">${escapeHtml(t)}</a>`).join('')}
        </div>` : ''}

      ${navigazioneHtml(precedente, successiva)}

      <p class="mt-12 border-t border-slate-200 pt-6 text-sm leading-relaxed text-slate-500">Questa guida ha scopo esclusivamente educativo e informativo e non costituisce consulenza finanziaria personalizzata.</p>
    </article>`;
}

function messaggioPagina(titolo, testo) {
  contenitore.innerHTML = `
    <div class="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
      <h1 class="font-titolo text-3xl font-semibold text-slate-900">${escapeHtml(titolo)}</h1>
      <p class="mt-3 leading-relaxed text-slate-600">${escapeHtml(testo)}</p>
      <a href="${percorso('guide.html')}" class="mt-6 inline-flex rounded-md bg-slate-900 px-5 py-3 font-semibold text-white hover:bg-slate-800">Vedi tutte le guide</a>
    </div>`;
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function avvia() {
  const slug = new URLSearchParams(location.search).get('slug');

  if (problemaConfigurazione) {
    messaggioPagina('Sito non collegato al database', problemaConfigurazione);
    return;
  }
  if (!slug) {
    messaggioPagina('Nessuna guida selezionata', 'Scegli una guida dall\'elenco per leggerla.');
    return;
  }

  try {
    const [, risultato] = await Promise.all([
      caricaMarkdown(),
      supabase.from('guide').select('*').eq('slug', slug).maybeSingle(),
    ]);

    if (risultato.error) {
      messaggioPagina('Impossibile caricare la guida', risultato.error.message);
      return;
    }
    const guida = risultato.data;
    if (!guida) {
      messaggioPagina('Guida non trovata', 'La guida che cerchi non esiste oppure non è ancora stata pubblicata.');
      return;
    }

    // Le altre guide della stessa categoria, per i link precedente/successiva
    const { data: percorsoGuide } = await supabase
      .from('guide')
      .select('titolo, slug, ordine, data_pubblicazione')
      .eq('categoria', guida.categoria)
      .eq('pubblicato', true);

    let precedente = null;
    let successiva = null;
    if (guida.pubblicato && percorsoGuide?.length) {
      const ordinate = [...percorsoGuide].sort(confrontaOrdine);
      const posizione = ordinate.findIndex((g) => g.slug === guida.slug);
      if (posizione > 0) precedente = ordinate[posizione - 1];
      if (posizione >= 0 && posizione < ordinate.length - 1) successiva = ordinate[posizione + 1];
    }

    document.title = `${guida.titolo} – ${NOME_SITO}`;
    const descrizione = document.querySelector('meta[name="description"]');
    if (descrizione && guida.sommario) descrizione.setAttribute('content', guida.sommario);

    contenitore.innerHTML = guidaHtml(guida, precedente, successiva);
    const immagine = contenitore.querySelector('.immagine-guida');
    if (immagine) immagine.addEventListener('error', () => immagine.remove());
  } catch (errore) {
    console.error(errore);
    messaggioPagina('Impossibile caricare la guida', 'Il database non risponde. Controlla la connessione e riprova.');
  }
}

avvia();
