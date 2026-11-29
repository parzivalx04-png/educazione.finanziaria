-- =====================================================================
--  EDUCAZIONE FINANZIARIA — Registrazione degli amministratori
--  File nella repository: supabase/02_admin.sql
--
--  PRIMA crea i due utenti in Supabase → Authentication → Users → Add user.
--  POI: SQL Editor → New query → incolla questo file → sostituisci le
--  due email qui sotto (SOLO nel SQL Editor, non su GitHub) → Run
--
--  Si può rieseguire: chi è già amministratore non viene duplicato.
-- =====================================================================

insert into public.amministratori (user_id, email)
select u.id, u.email
from auth.users u
where lower(u.email) in (
  lower('la-tua-email@esempio.it'),
  lower('email-del-socio@esempio.it')
)
on conflict (user_id) do nothing;

-- Verifica: devono comparire 2 righe (le vostre email).
select a.email, a.creato_il
from public.amministratori a
order by a.creato_il;
