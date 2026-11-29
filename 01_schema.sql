-- =====================================================================
--  EDUCAZIONE FINANZIARIA — Schema del database (Supabase / PostgreSQL)
--  File nella repository: supabase/01_schema.sql
--
--  COME SI USA
--  Supabase → SQL Editor → New query → incolla TUTTO questo file → Run
--
--  Si può rieseguire senza perdere dati: crea solo ciò che manca e
--  riscrive funzioni, trigger, permessi e regole di sicurezza.
--
--  MODELLO DI SICUREZZA
--  - Visitatori (anon): leggono SOLO i contenuti pubblicati.
--  - Amministratori (le persone elencate nella tabella "amministratori"):
--    leggono tutto (anche le bozze) e possono creare/modificare/eliminare.
--  - Altri utenti loggati: stessi diritti dei visitatori, nessuna scrittura.
-- =====================================================================


-- =====================================================================
-- 1. AMMINISTRATORI
--    Elenco di chi può scrivere. Si popola SOLO dal SQL Editor
--    (vedi supabase/02_admin.sql), mai dal sito.
-- =====================================================================
create table if not exists public.amministratori (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  creato_il  timestamptz not null default now()
);

comment on table public.amministratori is
  'Utenti autorizzati a creare, modificare ed eliminare contenuti. Si popola solo dal SQL Editor.';


-- =====================================================================
-- 2. FUNZIONI DI SUPPORTO
-- =====================================================================

-- L'utente collegato è un amministratore? (true / false)
-- Usata dalle regole di sicurezza e, più avanti, dal pannello /admin.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.amministratori a
    where a.user_id = auth.uid()
  );
$$;

-- Trasforma un testo in "slug" per gli URL.
-- Esempio: 'Cos''è l''Inflazione?' → 'cos-e-l-inflazione'
create or replace function public.genera_slug(testo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      lower(
        translate(
          coalesce(testo, ''),
          'àáâãäåèéêëìíîïòóôõöùúûüçñÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜÇÑ',
          'aaaaaaeeeeiiiiooooouuuucnAAAAAAEEEEIIIIOOOOOUUUUCN'
        )
      ),
      '[^a-z0-9]+', '-', 'g'
    ),
    '-'
  );
$$;

-- Aggiorna in automatico la colonna "aggiornato_il" a ogni modifica.
create or replace function public.trg_aggiorna_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.aggiornato_il := now();
  return new;
end;
$$;


-- =====================================================================
-- 3. GUIDE / ARTICOLI
--    Categorie: azionario, crypto, forex, macro (= Macroeconomia e
--    Finanza personale). Il testo si scrive in Markdown.
-- =====================================================================
create table if not exists public.guide (
  id                  uuid primary key default gen_random_uuid(),
  titolo              text not null check (char_length(btrim(titolo)) between 3 and 200),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  categoria           text not null check (categoria in ('azionario', 'crypto', 'forex', 'macro')),
  livello             text not null default 'base' check (livello in ('base', 'intermedio', 'avanzato')),
  sommario            text check (char_length(sommario) <= 500),
  contenuto           text not null default '',
  immagine_url        text,
  tag                 text[] not null default '{}',
  ordine              integer not null default 0,
  in_evidenza         boolean not null default false,
  pubblicato          boolean not null default false,
  data_pubblicazione  timestamptz,
  autore_id           uuid default auth.uid() references auth.users (id) on delete set null,
  creato_il           timestamptz not null default now(),
  aggiornato_il       timestamptz not null default now()
);

comment on column public.guide.slug is
  'Parte finale dell''URL (es. cos-e-l-inflazione). Se lasciato vuoto viene generato dal titolo.';
comment on column public.guide.contenuto is 'Testo completo della guida in formato Markdown.';
comment on column public.guide.ordine is 'Ordine nei percorsi di studio: numeri più bassi compaiono prima.';
comment on column public.guide.pubblicato is 'false = bozza visibile solo agli amministratori.';

create index if not exists guide_categoria_idx on public.guide (categoria, pubblicato, ordine);

-- Prima di salvare: genera/pulisce lo slug e imposta la data di pubblicazione.
create or replace function public.trg_guide_prima_salvataggio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titolo := btrim(new.titolo);

  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.genera_slug(new.titolo);
  else
    new.slug := public.genera_slug(new.slug);
  end if;

  if new.pubblicato and new.data_pubblicazione is null then
    new.data_pubblicazione := now();
  end if;

  if tg_op = 'UPDATE' then
    new.aggiornato_il := now();
  end if;

  return new;
end;
$$;

drop trigger if exists guide_prima_salvataggio on public.guide;
create trigger guide_prima_salvataggio
  before insert or update on public.guide
  for each row execute function public.trg_guide_prima_salvataggio();


-- =====================================================================
-- 4. AZIENDE ANALIZZATE (cuore del progetto)
--    Rispecchia il vostro metodo:
--    Analisi A = quantitativa/bilancio, B = qualitativa, C = mercato.
--    Percentuali scritte come numero (12,5 = 12,5%).
--    Valori "_mld" in miliardi nella valuta indicata.
-- =====================================================================
create table if not exists public.aziende (
  id                         uuid primary key default gen_random_uuid(),

  -- Anagrafica
  nome                       text not null check (char_length(btrim(nome)) >= 1),
  ticker                     text not null check (char_length(btrim(ticker)) between 1 and 15),
  borsa                      text not null check (char_length(btrim(borsa)) between 1 and 20),
  simbolo_tradingview        text,
  slug                       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  settore                    text not null,
  industria                  text,
  paese                      text,
  valuta                     text not null default 'USD' check (valuta ~ '^[A-Z]{3}$'),
  sito_web                   text,
  logo_url                   text,
  descrizione_business       text,

  -- Prezzo di riferimento dell'analisi
  prezzo_riferimento         numeric(14,4) check (prezzo_riferimento >= 0),
  data_prezzo                date,
  minimo_52_sett             numeric(14,4) check (minimo_52_sett >= 0),
  massimo_52_sett            numeric(14,4) check (massimo_52_sett >= 0),
  capitalizzazione_mld       numeric(14,2),

  -- Analisi A — quantitativa e bilancio
  pe                         numeric(10,2),
  pe_forward                 numeric(10,2),
  ev_ebitda                  numeric(10,2),
  roe_pct                    numeric(8,2),
  roic_pct                   numeric(8,2),
  debito_equity              numeric(10,2),
  crescita_ricavi_pct        numeric(8,2),
  margine_lordo_pct          numeric(8,2),
  margine_operativo_pct      numeric(8,2),
  margine_netto_pct          numeric(8,2),
  fcf_mld                    numeric(14,2),
  dividend_yield_pct         numeric(6,2) check (dividend_yield_pct >= 0),
  analisi_fondamentale       text,
  voto_a                     smallint check (voto_a between 1 and 5),

  -- Analisi B — qualitativa, strategia e rischi
  analisi_qualitativa        text,
  moat                       text check (moat in ('Ampio', 'Stretto', 'Assente')),
  rischio_regolatorio        text check (rischio_regolatorio in ('Alto', 'Medio', 'Basso')),
  punti_di_forza             text[] not null default '{}',
  rischi                     text[] not null default '{}',
  voto_b                     smallint check (voto_b between 1 and 5),

  -- Analisi C — mercato e catalizzatori
  analisi_mercato            text,
  orizzonte                  text[] not null default '{}'
                             check (orizzonte <@ array['Intraday', 'Medio periodo', 'Lungo periodo']::text[]),
  kpi_da_monitorare          text,
  voto_c                     smallint check (voto_c between 1 and 5),

  -- Sintesi
  tesi_investimento          text,

  -- Gestione
  data_ultimo_aggiornamento  date not null default current_date,
  prossima_revisione         date,
  pubblicata                 boolean not null default false,
  in_evidenza                boolean not null default false,
  autore_id                  uuid default auth.uid() references auth.users (id) on delete set null,
  creato_il                  timestamptz not null default now(),
  aggiornato_il              timestamptz not null default now(),

  constraint aziende_ticker_borsa_unico unique (ticker, borsa),
  constraint aziende_range_52_sett check (
    minimo_52_sett is null or massimo_52_sett is null or minimo_52_sett <= massimo_52_sett
  )
);

comment on column public.aziende.borsa is 'Mercato di quotazione, es. NASDAQ, NYSE, MIL.';
comment on column public.aziende.simbolo_tradingview is
  'Simbolo per il grafico TradingView (es. NASDAQ:FSLR). Se vuoto viene creato da borsa + ticker.';
comment on column public.aziende.punti_di_forza is 'Pro della tesi: un elemento per ogni punto.';
comment on column public.aziende.rischi is 'Contro/rischi della tesi: un elemento per ogni punto.';
comment on column public.aziende.data_ultimo_aggiornamento is
  'Data dell''ultima revisione dell''analisi, mostrata sul sito.';
comment on column public.aziende.pubblicata is 'false = bozza visibile solo agli amministratori.';

create index if not exists aziende_settore_idx on public.aziende (settore);
create index if not exists aziende_pubblicata_idx on public.aziende (pubblicata, data_ultimo_aggiornamento desc);

-- Prima di salvare: pulisce ticker/borsa/valuta, genera slug e simbolo TradingView.
create or replace function public.trg_aziende_prima_salvataggio()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nome   := btrim(new.nome);
  new.ticker := upper(btrim(new.ticker));
  new.borsa  := upper(btrim(new.borsa));
  new.valuta := upper(btrim(new.valuta));

  if new.slug is null or btrim(new.slug) = '' then
    new.slug := public.genera_slug(new.nome);
  else
    new.slug := public.genera_slug(new.slug);
  end if;

  if new.simbolo_tradingview is null or btrim(new.simbolo_tradingview) = '' then
    new.simbolo_tradingview := new.borsa || ':' || new.ticker;
  else
    new.simbolo_tradingview := upper(btrim(new.simbolo_tradingview));
  end if;

  if tg_op = 'UPDATE' then
    new.aggiornato_il := now();
  end if;

  return new;
end;
$$;

drop trigger if exists aziende_prima_salvataggio on public.aziende;
create trigger aziende_prima_salvataggio
  before insert or update on public.aziende
  for each row execute function public.trg_aziende_prima_salvataggio();


-- =====================================================================
-- 5. NOTE DI AGGIORNAMENTO DELLE AZIENDE
--    Storico: trimestrali, notizie, catalizzatori, revisioni.
--    Se elimini un'azienda, le sue note vengono eliminate con lei.
-- =====================================================================
create table if not exists public.aziende_aggiornamenti (
  id           uuid primary key default gen_random_uuid(),
  azienda_id   uuid not null references public.aziende (id) on delete cascade,
  data_evento  date not null default current_date,
  tipo         text not null default 'revisione'
               check (tipo in ('trimestrale', 'notizia', 'catalizzatore', 'revisione', 'altro')),
  titolo       text not null check (char_length(btrim(titolo)) >= 3),
  contenuto    text,
  autore_id    uuid default auth.uid() references auth.users (id) on delete set null,
  creato_il    timestamptz not null default now()
);

create index if not exists aziende_aggiornamenti_azienda_idx
  on public.aziende_aggiornamenti (azienda_id, data_evento desc);


-- =====================================================================
-- 6. INDICATORI MACROECONOMICI
--    Una riga per indicatore (es. "Inflazione" - "Italia"), aggiornata
--    a mano quando esce il nuovo dato.
-- =====================================================================
create table if not exists public.indicatori_macro (
  id                 uuid primary key default gen_random_uuid(),
  nome               text not null,
  area               text not null default 'Italia',
  valore             numeric(14,4) not null,
  valore_precedente  numeric(14,4),
  unita              text not null default '%',
  data_riferimento   date not null,
  fonte              text,
  fonte_url          text,
  descrizione        text,
  ordine             integer not null default 0,
  pubblicato         boolean not null default false,
  creato_il          timestamptz not null default now(),
  aggiornato_il      timestamptz not null default now(),
  constraint indicatori_macro_unico unique (nome, area)
);

comment on column public.indicatori_macro.descrizione is
  'Spiegazione semplice: cosa misura l''indicatore e perché conta.';

drop trigger if exists indicatori_macro_timestamp on public.indicatori_macro;
create trigger indicatori_macro_timestamp
  before update on public.indicatori_macro
  for each row execute function public.trg_aggiorna_timestamp();


-- =====================================================================
-- 7. PERMESSI DI ACCESSO ALL'API
--    Dal 2026 Supabase non espone più le tabelle in automatico:
--    qui diciamo esplicitamente chi può fare cosa.
--    Le regole RLS (sezione 8) restringono poi riga per riga.
-- =====================================================================
revoke all on table
  public.amministratori,
  public.guide,
  public.aziende,
  public.aziende_aggiornamenti,
  public.indicatori_macro
from anon, authenticated;

-- Lettura (filtrata dalle regole RLS)
grant select on table
  public.guide,
  public.aziende,
  public.aziende_aggiornamenti,
  public.indicatori_macro
to anon, authenticated;

-- Scrittura: solo utenti loggati, e le regole RLS la limitano agli amministratori
grant insert, update, delete on table
  public.guide,
  public.aziende,
  public.aziende_aggiornamenti,
  public.indicatori_macro
to authenticated;

-- Ogni utente loggato può solo verificare se lui stesso è amministratore
grant select on table public.amministratori to authenticated;

-- Ruolo tecnico di servizio (non usato dal sito, utile per eventuali automazioni)
grant all on table
  public.amministratori,
  public.guide,
  public.aziende,
  public.aziende_aggiornamenti,
  public.indicatori_macro
to service_role;

grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.genera_slug(text) to anon, authenticated, service_role;


-- =====================================================================
-- 8. REGOLE DI SICUREZZA (Row Level Security)
-- =====================================================================
alter table public.amministratori        enable row level security;
alter table public.guide                 enable row level security;
alter table public.aziende               enable row level security;
alter table public.aziende_aggiornamenti enable row level security;
alter table public.indicatori_macro      enable row level security;

-- ---------- amministratori ----------
drop policy if exists "amministratori: vedo solo me stesso" on public.amministratori;
create policy "amministratori: vedo solo me stesso"
  on public.amministratori for select
  to authenticated
  using (user_id = (select auth.uid()));
-- Nessuna regola di scrittura: si modifica solo dal SQL Editor.

-- ---------- guide ----------
drop policy if exists "guide: lettura pubblicate o admin" on public.guide;
create policy "guide: lettura pubblicate o admin"
  on public.guide for select
  to anon, authenticated
  using (pubblicato or (select public.is_admin()));

drop policy if exists "guide: inserimento admin" on public.guide;
create policy "guide: inserimento admin"
  on public.guide for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "guide: modifica admin" on public.guide;
create policy "guide: modifica admin"
  on public.guide for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "guide: eliminazione admin" on public.guide;
create policy "guide: eliminazione admin"
  on public.guide for delete
  to authenticated
  using ((select public.is_admin()));

-- ---------- aziende ----------
drop policy if exists "aziende: lettura pubblicate o admin" on public.aziende;
create policy "aziende: lettura pubblicate o admin"
  on public.aziende for select
  to anon, authenticated
  using (pubblicata or (select public.is_admin()));

drop policy if exists "aziende: inserimento admin" on public.aziende;
create policy "aziende: inserimento admin"
  on public.aziende for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "aziende: modifica admin" on public.aziende;
create policy "aziende: modifica admin"
  on public.aziende for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "aziende: eliminazione admin" on public.aziende;
create policy "aziende: eliminazione admin"
  on public.aziende for delete
  to authenticated
  using ((select public.is_admin()));

-- ---------- aziende_aggiornamenti ----------
-- Visibili al pubblico solo se l'azienda collegata è pubblicata.
drop policy if exists "aggiornamenti: lettura se azienda pubblicata o admin" on public.aziende_aggiornamenti;
create policy "aggiornamenti: lettura se azienda pubblicata o admin"
  on public.aziende_aggiornamenti for select
  to anon, authenticated
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.aziende a
      where a.id = aziende_aggiornamenti.azienda_id
        and a.pubblicata
    )
  );

drop policy if exists "aggiornamenti: inserimento admin" on public.aziende_aggiornamenti;
create policy "aggiornamenti: inserimento admin"
  on public.aziende_aggiornamenti for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "aggiornamenti: modifica admin" on public.aziende_aggiornamenti;
create policy "aggiornamenti: modifica admin"
  on public.aziende_aggiornamenti for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "aggiornamenti: eliminazione admin" on public.aziende_aggiornamenti;
create policy "aggiornamenti: eliminazione admin"
  on public.aziende_aggiornamenti for delete
  to authenticated
  using ((select public.is_admin()));

-- ---------- indicatori_macro ----------
drop policy if exists "macro: lettura pubblicati o admin" on public.indicatori_macro;
create policy "macro: lettura pubblicati o admin"
  on public.indicatori_macro for select
  to anon, authenticated
  using (pubblicato or (select public.is_admin()));

drop policy if exists "macro: inserimento admin" on public.indicatori_macro;
create policy "macro: inserimento admin"
  on public.indicatori_macro for insert
  to authenticated
  with check ((select public.is_admin()));

drop policy if exists "macro: modifica admin" on public.indicatori_macro;
create policy "macro: modifica admin"
  on public.indicatori_macro for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "macro: eliminazione admin" on public.indicatori_macro;
create policy "macro: eliminazione admin"
  on public.indicatori_macro for delete
  to authenticated
  using ((select public.is_admin()));


-- =====================================================================
-- 9. VERIFICA FINALE
--    Devi vedere 5 righe, tutte con rls_attiva = true.
-- =====================================================================
select
  c.relname        as tabella,
  c.relrowsecurity as rls_attiva,
  (select count(*) from pg_policies p
    where p.schemaname = 'public' and p.tablename = c.relname) as numero_regole
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in ('amministratori', 'guide', 'aziende', 'aziende_aggiornamenti', 'indicatori_macro')
order by c.relname;
