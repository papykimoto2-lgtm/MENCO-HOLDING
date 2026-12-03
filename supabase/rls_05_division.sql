-- ═════════════════════════════════════════════════════════════════
-- RLS — ÉTAPE 5 : CLOISONNEMENT PAR DIVISION (script PRÉPARÉ, NON APPLIQUÉ)
--
-- ⛔ NE RIEN EXÉCUTER avant : (1) la fermeture RLS (rls_03_fermeture.sql) est en production
--    et stable ; (2) staff-login déployé avec le claim « division » (voir
--    functions/staff-login/CONTRAT.md §Division) ; (3) le circuit de synchronisation envoie
--    toujours le jeton du personnel (le pilote de rls_02 a été retiré le 15/09/2026 parce que
--    sbFetch/Realtime partaient parfois sous la clé anon).
--
-- Objectif : chaque division est une entité juridique ; un utilisateur rattaché à une division
-- ne lit ni n'écrit les pièces des autres. Les rôles centraux (siège, comptable du groupe) voient tout.
--
-- Règles (table portant data->>'division')
--   · SELECT / UPDATE / DELETE : rôle central, OU division de la ligne = claim « division » du jeton.
--   · INSERT / UPDATE (with check) : idem, OU division vide (pièce « sans division », arbitrée ensuite
--     par le siège ; l'ERP rattache la division à l'enregistrement).
--   · Jeton sans app_role (portail) : aucun accès par cette politique.
--
-- Branchement : les politiques sont PERMISSIVES et s'additionnent ; « personnel_tout » (accès total
-- du personnel) doit donc être retirée sur la table pour que le cloisonnement joue. activer() le fait
-- en la sauvegardant ; desactiver() la restaure à l'identique.
--
-- Retour arrière : select rls_division.desactiver('pi_ecritures');
-- ═════════════════════════════════════════════════════════════════

create schema if not exists rls_division;

-- Rôles voyant toutes les divisions. Modifiable sans toucher aux politiques.
create table if not exists rls_division.roles_centraux (role text primary key);
insert into rls_division.roles_centraux(role) values ('admin'), ('comptable') on conflict do nothing;

create table if not exists rls_division.sauvegarde (
  id bigserial primary key, sauvegarde_le timestamptz not null default now(),
  tablename text not null, policyname text not null, roles text, cmd text, qual text, with_check text, restauree_le timestamptz);

create or replace function rls_division.est_central() returns boolean
language sql stable security definer set search_path = rls_division, public as $$
  select exists (select 1 from rls_division.roles_centraux where role = (auth.jwt() ->> 'app_role'))
$$;

-- Vrai si le jeton est celui du personnel ET (rôle central OU division de la ligne = division du jeton).
create or replace function rls_division.autorise(p_division text) returns boolean
language sql stable security definer set search_path = rls_division, public as $$
  select (auth.jwt() ->> 'app_role') is not null
     and ( rls_division.est_central()
           or (coalesce(p_division, '') <> '' and p_division = coalesce(auth.jwt() ->> 'division', '')) )
$$;

create or replace function rls_division.activer(p_table text, p_champ text default 'division') returns text
language plpgsql security definer set search_path = rls_division, public as $$
declare p record; n int := 0;
begin
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = p_table) then
    raise exception 'Table % absente', p_table; end if;
  if p_champ !~ '^[a-z_]+$' then raise exception 'Champ invalide'; end if;
  -- Sauvegarde puis retrait de personnel_tout.
  for p in select * from pg_policies where schemaname = 'public' and tablename = p_table and policyname = 'personnel_tout' loop
    insert into rls_division.sauvegarde(tablename, policyname, roles, cmd, qual, with_check)
    values (p_table, p.policyname, array_to_string(p.roles, ','), p.cmd, p.qual, p.with_check);
    execute format('drop policy %I on public.%I', p.policyname, p_table); n := n + 1;
  end loop;
  execute format('drop policy if exists personnel_division on public.%I', p_table);
  execute format('create policy personnel_division on public.%I for all to authenticated using (rls_division.autorise(data ->> %L)) with check (rls_division.autorise(data ->> %L) or coalesce(data ->> %L, '''') = '''' and (auth.jwt() ->> ''app_role'') is not null)',
                 p_table, p_champ, p_champ, p_champ);
  return format('%s : cloisonnement actif (%s politique(s) personnel_tout sauvegardée(s))', p_table, n);
end$$;

create or replace function rls_division.desactiver(p_table text) returns text
language plpgsql security definer set search_path = rls_division, public as $$
declare s record; n int := 0;
begin
  execute format('drop policy if exists personnel_division on public.%I', p_table);
  for s in select * from rls_division.sauvegarde where tablename = p_table and restauree_le is null order by id loop
    execute format('create policy %I on public.%I for %s to %s using (%s) with check (%s)',
      s.policyname, p_table, coalesce(s.cmd, 'ALL'), coalesce(nullif(s.roles, ''), 'authenticated'), coalesce(s.qual, 'true'), coalesce(s.with_check, s.qual, 'true'));
    update rls_division.sauvegarde set restauree_le = now() where id = s.id; n := n + 1;
  end loop;
  return format('%s : cloisonnement retiré, %s politique(s) restaurée(s)', p_table, n);
end$$;

-- Première table à cloisonner : le journal. Les autres tables portant une division (champ division_id :
-- pi_programmes, pi_caisses…) s'activent avec rls_division.activer('pi_programmes', 'division_id') après recette.
--   select rls_division.activer('pi_ecritures');

-- ─── RECETTE (à jouer sur une copie) ───────────────────────────
-- 1. Jeton central   : set local request.jwt.claims = '{"app_role":"comptable"}';            → toutes les pièces
-- 2. Jeton division  : set local request.jwt.claims = '{"app_role":"vendeur","division":"dA"}'; → seulement dA
-- 3. Jeton sans div. : set local request.jwt.claims = '{"app_role":"vendeur"}';              → aucune pièce
-- 4. Jeton portail   : set local request.jwt.claims = '{"kind":"client"}';                    → aucune pièce
-- 5. INSERT d'une pièce de dB par un jeton dA → refusé ; INSERT sans division → accepté.
