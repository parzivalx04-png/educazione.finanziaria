// =====================================================================
//  INDICATORI MACROECONOMICI
//  File nella repository: assets/js/macro.js
//
//  Usato da macro.html. Mostra gli indicatori divisi per area
//  geografica, con la variazione rispetto al dato precedente,
//  la spiegazione e la fonte. In fondo, le guide di macroeconomia.
// =====================================================================

import { supabase, problemaConfigurazione } from './supabase.js';
import { mostraLayout, escapeHtml, formatNumero, formatData, percorso } from './layout.js';

mostraLayout('macro');

const ORDINE_AREE = ['Italia', 'Eurozona', 'Stati Uniti', 'Mondo'];

const elenco = document.getElementById('elenco-macro');
const schedeAree = document.getElementById('schede-aree');

let indicatori = [];
let areaScelta = '';

// ---------------------------------------------------------------------
// Utilità
// ---------------------------------------------------------------------

function urlSicuro(indirizzo) {
  return typeof indirizzo === 'string' && /^https?:\/\/\S+$/i.test(indirizzo.trim()) ? indirizzo.trim() : null;
}

function valoreConUnita(valore, unita) {
  const numero = formatNumero(valore, unita === '%' ? 1 : 0, 2);
  if (numero === '—') return numero;
  return unita === '%' ? `${numero}%` : `${numero} ${escapeHtml(unita)}`;
}

function confrontaAree(x, y) {
  const px = ORDINE_AREE.indexOf(x);
  const py = ORDINE_AREE.indexOf(y);
  if (px !== -1 || py !== -1) return (px === -1 ? 99 : px) - (py === -1 ? 99 : py);
  return x.localeCompare(y, 'it');
}

function variazioneHtml(m) {
  if (m.valore_precedente === null || m.valore_precedente === undefined) return '';
  const differenza = Math.round((Number(m.valore) - Number(m.valore_precedente)) * 10000) / 10000;
  const precedente = valoreConUnita(m.valore_precedente, m.unita);
  if (differenza === 0) {
    return `<p class="mt-1 text-sm text-slate-600"><span aria-hidden="true">=</span> Invariato rispetto al dato precedente (${precedente})</p>`;
  }
  const sale = differenza > 0;
  const quantita = m.unita === '%'
    ? `${formatNumero(Math.abs(differenza), 1, 2)} ${Math.abs(differenza) === 1 ? 'punto' : 'punti'}`
    : `${formatNumero(Math.abs(differenza), 0, 2)} ${escapeHtml(m.unita)}`;
  return `
    <p class="cifre mt-1 text-sm text-slate-600">
      <span aria-hidden="true">${sale ? '▲' : '▼'}</span>
      <span class="sr-only">${sale ? 'In aumento' : 'In calo'}:</span>
      ${sale ? '+' : '−'}${quantita} rispetto al dato precedente (${precedente})
    </p>`;
}

// ---------------------------------------------------------------------
// Schede delle aree
// ---------------------------------------------------------------------

function mostraSchede(aree) {
  const voci = [{ valore: '', etichetta: 'Tutte le aree' }, ...aree.map((a) => ({ valore: a, etichetta: a }))];
  schedeAree.innerHTML = voci.map((voce) => {
    const scelta = voce.valore === areaScelta;
    return `
      <li>
        <button type="button" data-area="${escapeHtml(voce.valore)}" aria-pressed="${scelta}"
          class="block border-b-2 px-3 py-3 ${scelta ? 'border-slate-900 font-semibold text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'}">${escapeHtml(voce.etichetta)}</button>
      </li>`;
  }).join('');
}

schedeAree.addEventListener('click', (evento) => {
  const pulsante = evento.target.closest('[data-area]');
  if (!pulsante) return;
  areaScelta = pulsante.dataset.area;
  const parametri = new URLSearchParams();
  if (areaScelta) parametri.set('area', areaScelta);
  history.replaceState(null, '', parametri.toString() ? `?${parametri}` : location.pathname);
  mostraIndicatori();
});

// ---------------------------------------------------------------------
// Indicatori
// ---------------------------------------------------------------------

function schedaHtml(m) {
  const fonteUrl = urlSicuro(m.fonte_url);
  let fonte = '';
  if (m.fonte) {
    fonte = fonteUrl
      ? `, fonte <a href="${escapeHtml(fonteUrl)}" target="_blank" rel="noopener nofollow" class="text-blue-800 hover:underline">${escapeHtml(m.fonte)}</a>`
      : `, fonte ${escapeHtml(m.fonte)}`;
  } else if (fonteUrl) {
    fonte = `, <a href="${escapeHtml(fonteUrl)}" target="_blank" rel="noopener nofollow" class="text-blue-800 hover:underline">vedi la fonte</a>`;
  }

  return `
    <article class="flex flex-col rounded-lg border border-slate-200 bg-white p-5" aria-labelledby="indicatore-${escapeHtml(m.id)}">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <h3 id="indicatore-${escapeHtml(m.id)}" class="font-semibold text-slate-900">${escapeHtml(m.nome)}</h3>
          <p class="text-sm text-slate-500">${escapeHtml(m.area)}</p>
        </div>
        ${m.pubblicato ? '' : '<span class="shrink-0 rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">Bozza</span>'}
      </div>
      <p class="cifre mt-4 font-titolo text-4xl font-semibold text-slate-900">${valoreConUnita(m.valore, m.unita)}</p>
      ${variazioneHtml(m)}
      ${m.descrizione ? `<p class="mt-4 text-sm leading-relaxed text-slate-700">${escapeHtml(m.descrizione)}</p>` : ''}
      <p class="mt-auto pt-5 text-xs text-slate-500">Dato al ${formatData(m.data_riferimento)}${fonte}</p>
    </article>`;
}

function mostraIndicatori() {
  const aree = [...new Set(indicatori.map((m) => m.area))].sort(confrontaAree);
  if (areaScelta && !aree.includes(areaScelta)) areaScelta = '';
  mostraSchede(aree);

  if (!indicatori.length) {
    elenco.innerHTML = '<p class="text-slate-600">Gli indicatori saranno pubblicati a breve. Nel frattempo puoi leggere le guide di macroeconomia.</p>';
    return;
  }

  const areeMostrate = areaScelta ? [areaScelta] : aree;
  elenco.innerHTML = areeMostrate.map((area, posizione) => {
    const schede = indicatori.filter((m) => m.area === area);
    return `
      <section aria-labelledby="area-${posizione}">
        <h2 id="area-${posizione}" class="font-titolo text-2xl font-semibold text-slate-900">${escapeHtml(area)}</h2>
        <div class="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">${schede.map(schedaHtml).join('')}</div>
      </section>`;
  }).join('');
}

function mostraErrore(testo) {
  elenco.innerHTML = `
    <div class="rounded-md border border-red-200 bg-red-50 p-4 text-sm leading-relaxed text-red-800" role="alert">
      <p class="font-semibold">Impossibile caricare gli indicatori.</p>
      <p class="mt-1">${escapeHtml(testo)}</p>
    </div>`;
}

// ---------------------------------------------------------------------
// Guide collegate
// ---------------------------------------------------------------------

async function caricaGuideMacro() {
  const { data, error } = await supabase
    .from('guide')
    .select('titolo, slug, sommario, ordine, data_pubblicazione')
    .eq('categoria', 'macro')
    .eq('pubblicato', true)
    .order('ordine', { ascending: true })
    .order('data_pubblicazione', { ascending: true })
    .limit(4);
  if (error || !data?.length) return;

  document.getElementById('lista-guide-macro').innerHTML = data.map((g) => `
    <li>
      <a href="${percorso(`guida.html?slug=${encodeURIComponent(g.slug)}`)}" class="group block rounded-md px-2 py-4 hover:bg-white">
        <p class="font-semibold text-slate-900 group-hover:text-blue-800">${escapeHtml(g.titolo)}</p>
        ${g.sommario ? `<p class="mt-1 line-clamp-2 max-w-[68ch] text-sm leading-relaxed text-slate-600">${escapeHtml(g.sommario)}</p>` : ''}
      </a>
    </li>`).join('');
  document.getElementById('sezione-guide-macro').classList.remove('hidden');
}

// ---------------------------------------------------------------------
// Avvio
// ---------------------------------------------------------------------

async function avvia() {
  areaScelta = new URLSearchParams(location.search).get('area') ?? '';

  if (problemaConfigurazione) {
    mostraSchede([]);
    mostraErrore(problemaConfigurazione);
    return;
  }

  try {
    // Senza filtro su "pubblicato": le regole del database mostrano le bozze
    // solo agli amministratori collegati, che così le vedono in anteprima.
    const { data, error } = await supabase
      .from('indicatori_macro')
      .select('id, nome, area, valore, valore_precedente, unita, data_riferimento, fonte, fonte_url, descrizione, ordine, pubblicato')
      .order('ordine', { ascending: true })
      .order('nome', { ascending: true });

    if (error) {
      mostraSchede([]);
      mostraErrore(error.message);
      return;
    }
    indicatori = data ?? [];
    mostraIndicatori();
  } catch (errore) {
    console.error(errore);
    mostraSchede([]);
    mostraErrore('Il database non risponde. Controlla la connessione e riprova.');
    return;
  }

  caricaGuideMacro().catch((errore) => console.error(errore));
}

avvia();
