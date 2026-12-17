-- Tests de supabase/foncier_apports_capital.sql. Usage : psql -U postgres -v ON_ERROR_STOP=1 -f supabase/tests/foncier_apports_capital_test.sql (depuis la racine du dépôt)
\set ON_ERROR_STOP on
drop schema if exists auth cascade;
drop table if exists public.pi_parcelles, public.pi_apports_capital_fonciers cascade;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create table public.pi_parcelles (id text primary key, data jsonb not null default '{}');
create or replace function public.pi_foncier_touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
insert into public.pi_parcelles values ('P1','{}'), ('P2','{}');
\i supabase/foncier_apports_capital.sql
create function pg_temp.verifie(p_nom text, p_ok boolean) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'ÉCHEC : %', p_nom; end if; raise notice 'ok  — %', p_nom; end$$;
-- ins renvoie le code SQLSTATE du refus, ou 'ok'.
create function pg_temp.ins(p_id text, p_data jsonb) returns text language plpgsql as $$
begin insert into public.pi_apports_capital_fonciers (id, data) values (p_id, p_data); return 'ok'; exception when others then return sqlstate; end$$;
create function pg_temp.a(p jsonb) returns jsonb language sql as $$
  select jsonb_build_object('parcelle_id','P1','date','2026-06-30','statut','comptabilise','valeur_apport',15000000,'capital_nominal',12000000,'rapport_ref','CAA-1','beneficiaire_division','dB') || p $$;
do $$
begin
  perform pg_temp.verifie('apport conforme accepté', pg_temp.ins('a1', pg_temp.a('{}')) = 'ok');
  perform pg_temp.verifie('second apport actif sur la parcelle refusé (23505)', pg_temp.ins('a2', pg_temp.a('{}')) = '23505');
  perform pg_temp.verifie('capital > valeur refusé', pg_temp.ins('a3', pg_temp.a('{"parcelle_id":"P2","capital_nominal":16000000}')) = '23514');
  perform pg_temp.verifie('valeur ≤ 0 refusée', pg_temp.ins('a4', pg_temp.a('{"parcelle_id":"P2","valeur_apport":0}')) = '23514');
  perform pg_temp.verifie('rapport vide refusé', pg_temp.ins('a5', pg_temp.a('{"parcelle_id":"P2","rapport_ref":" "}')) = '23514');
  perform pg_temp.verifie('bénéficiaire absent refusé', pg_temp.ins('a6', pg_temp.a('{"parcelle_id":"P2","beneficiaire_division":""}')) = '23514');
  perform pg_temp.verifie('société tierce acceptée', pg_temp.ins('a7', pg_temp.a('{"parcelle_id":"P2","beneficiaire_division":"","beneficiaire_nom":"SCI X"}')) = 'ok');
  perform pg_temp.verifie('statut inconnu refusé', pg_temp.ins('a8', pg_temp.a('{"parcelle_id":"P2","statut":"zz"}')) = '23514');
  perform pg_temp.verifie('parcelle inconnue refusée', pg_temp.ins('a9', pg_temp.a('{"parcelle_id":"PX"}')) = '23514');
  update public.pi_apports_capital_fonciers set data = data || '{"statut":"annule"}' where id = 'a1';
  perform pg_temp.verifie('nouvel apport accepté après annulation', pg_temp.ins('a10', pg_temp.a('{}')) = 'ok');
  perform pg_temp.verifie('aucun droit anon', (select count(*) from information_schema.role_table_grants where table_name = 'pi_apports_capital_fonciers' and grantee = 'anon') = 0);
end $$;
