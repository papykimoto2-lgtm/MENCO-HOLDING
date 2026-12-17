-- Tests de supabase/foncier_valeurs_venales.sql (barème versionné). Usage : psql -U postgres -v ON_ERROR_STOP=1 -f supabase/tests/foncier_valeurs_venales_test.sql (depuis la racine du dépôt)
\set ON_ERROR_STOP on
drop schema if exists auth cascade;
drop table if exists public.pi_valeurs_venales_fonciers cascade;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
end $$;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create or replace function public.pi_foncier_touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
\i supabase/foncier_valeurs_venales.sql
create function pg_temp.verifie(p_nom text, p_ok boolean) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'ÉCHEC : %', p_nom; end if; raise notice 'ok  — %', p_nom; end$$;
create function pg_temp.sql(p text) returns text language plpgsql as $$ begin execute p; return 'ok'; exception when others then return sqlstate; end$$;
create function pg_temp.v(p jsonb) returns jsonb language sql as $$
  select jsonb_build_object('commune','Grand-Lahou','zone','Centre','annee',2026,'valeur_m2',12000,'source','Arrêté 1','version',1,'statut','en_vigueur') || p $$;
do $$
begin
  perform pg_temp.verifie('barème v1 accepté', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''v1'', %L)', pg_temp.v('{}'))) = 'ok');
  perform pg_temp.verifie('ligne ancienne sans version ni statut acceptée', pg_temp.sql($q$insert into public.pi_valeurs_venales_fonciers(id,data) values ('old','{"commune":"Dabou","zone":"Nord","annee":2025,"valeur_m2":5000}')$q$) = 'ok');
  perform pg_temp.verifie('même version en vigueur refusée (23505)', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''v1b'', %L)', pg_temp.v('{}'))) = '23505');
  perform pg_temp.verifie('version inférieure en vigueur refusée (23505)', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''v0'', %L)', pg_temp.v('{"annee":2026,"version":1,"valeur_m2":1}'))) = '23505');
  perform pg_temp.verifie('valeur ou version modifiée refusée (23514)', pg_temp.sql($q$update public.pi_valeurs_venales_fonciers set data = data || '{"valeur_m2":99999}' where id='v1'$q$) = '23514');
  perform pg_temp.verifie('acte modifié refusé (23514)', pg_temp.sql($q$update public.pi_valeurs_venales_fonciers set data = data || '{"source":"autre"}' where id='v1'$q$) = '23514');
  perform pg_temp.verifie('version 2 en vigueur acceptée', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''v2'', %L)', pg_temp.v('{"version":2,"valeur_m2":13000,"motif":"Correction"}'))) = 'ok');
  perform pg_temp.verifie('serveur : v1 passée « remplace » par l''insertion de v2', (select data ->> 'statut' from public.pi_valeurs_venales_fonciers where id = 'v1') = 'remplace' and (select data ->> 'remplace_par' from public.pi_valeurs_venales_fonciers where id = 'v1') = 'v2');
  perform pg_temp.verifie('envoi client tardif de v1 « remplace » : accepté (idempotent)', pg_temp.sql($q$update public.pi_valeurs_venales_fonciers set data = data || '{"statut":"remplace","remplace_par":"v2"}' where id='v1'$q$) = 'ok');
  perform pg_temp.verifie('même version deux fois refusée', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''v2z'', %L)', pg_temp.v('{"version":2,"statut":"remplace"}'))) = '23505');
  perform pg_temp.verifie('annulation sans motif refusée (23514)', pg_temp.sql($q$update public.pi_valeurs_venales_fonciers set data = data || '{"statut":"annule"}' where id='v2'$q$) = '23514');
  perform pg_temp.verifie('annulation avec motif acceptée', pg_temp.sql($q$update public.pi_valeurs_venales_fonciers set data = data || '{"statut":"annule","annule_le":"2026-12-17","motif_annulation":"Acte abrogé"}' where id='v2'$q$) = 'ok');
  perform pg_temp.verifie('serveur : annulation de v2 rétablit v1', (select data ->> 'statut' from public.pi_valeurs_venales_fonciers where id = 'v1') = 'en_vigueur' and (select data ? 'remplace_par' from public.pi_valeurs_venales_fonciers where id = 'v1') = false);
  perform pg_temp.verifie('suppression interdite (23514)', pg_temp.sql($q$delete from public.pi_valeurs_venales_fonciers where id='v1'$q$) = '23514');
  perform pg_temp.verifie('statut inconnu refusé', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''bad1'', %L)', pg_temp.v('{"zone":"Z","statut":"zz"}'))) = '23514');
  perform pg_temp.verifie('version 0 refusée', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''bad2'', %L)', pg_temp.v('{"zone":"Z2","version":0}'))) = '23514');
  perform pg_temp.verifie('valeur ≤ 0 refusée', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''bad3'', %L)', pg_temp.v('{"zone":"Z3","valeur_m2":0}'))) = '23514');
  perform pg_temp.verifie('autre année acceptée', pg_temp.sql(format('insert into public.pi_valeurs_venales_fonciers(id,data) values (''a27'', %L)', pg_temp.v('{"annee":2027}'))) = 'ok');
  perform pg_temp.verifie('aucun droit anon', (select count(*) from information_schema.role_table_grants where table_name = 'pi_valeurs_venales_fonciers' and grantee = 'anon') = 0);
end $$;
