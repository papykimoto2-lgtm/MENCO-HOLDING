-- S11 : app_role() lisait app_metadata.role puis jwt.role ('authenticated'), jamais la claim app_role
-- posée par staff-login. Conséquence : app_is_compta() était FAUX pour tout le personnel, y compris admin
-- et comptable (régularisation d'écart de caisse refusée à tous par guard_caisse_session).
-- Correctif : la claim app_role du jeton staff-login est prioritaire. Un jeton sans cette claim
-- (clé anon, jeton portail) ne reçoit AUCUN rôle métier : 'authenticated' n'est plus renvoyé.
-- Idempotent. Aucune donnée modifiée. Effet : seuls admin, manager, comptable régularisent un écart.
create or replace function public.app_role() returns text
language sql stable set search_path = public as $$
  select nullif(coalesce(auth.jwt() ->> 'app_role', auth.jwt() -> 'app_metadata' ->> 'role'), '');
$$;
create or replace function public.app_is_compta() returns boolean
language sql stable set search_path = public as $$
  select coalesce(public.app_role() in ('admin','manager','comptable'), false);
$$;
