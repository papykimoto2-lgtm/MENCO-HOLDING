-- Tests de supabase/foncier_garde_serveur.sql sur un PostgreSQL de test (jeton simulé par le paramètre app.jwt).
-- Usage : psql -U postgres -v ON_ERROR_STOP=1 -f supabase/tests/foncier_garde_serveur_test.sql   (depuis la racine du dépôt)
\set ON_ERROR_STOP on
drop schema if exists auth cascade;
drop table if exists public.pi_ecritures, public.pi_parcelles, public.pi_charges_fonciers, public.foncier_acces_roles cascade;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('app.jwt', true), ''), '{}')::jsonb $$;
create table public.pi_ecritures (id text primary key, data jsonb not null default '{}');
create table public.pi_parcelles (id text primary key, data jsonb not null default '{}');
create table public.pi_charges_fonciers (id text primary key, data jsonb not null default '{}');
alter table public.pi_charges_fonciers enable row level security;
grant select, insert, update, delete on public.pi_charges_fonciers to authenticated;
create policy pi_charges_fonciers_staff on public.pi_charges_fonciers for all to authenticated using ((auth.jwt() ->> 'app_role') is not null) with check ((auth.jwt() ->> 'app_role') is not null);
\i supabase/foncier_garde_serveur.sql

insert into public.pi_parcelles values ('P1','{"traitement_compta":"immobilisation"}'), ('P2','{"traitement_compta":"stock"}'), ('P3','{}');
create function pg_temp.verifie(p_nom text, p_ok boolean) returns void language plpgsql as $$
begin if not coalesce(p_ok, false) then raise exception 'ÉCHEC : %', p_nom; end if; raise notice 'ok  — %', p_nom; end$$;
-- ins renvoie vrai si la base REFUSE (P0001).
create function pg_temp.ins(p_id text, p_data jsonb) returns boolean language plpgsql as $$
begin insert into public.pi_ecritures values (p_id, p_data); return false; exception when sqlstate 'P0001' then return true; end$$;
create function pg_temp.l(c text, s text, m numeric) returns jsonb language sql as $$ select jsonb_build_object('compte',c,'sens',s,'montant',m) $$;
create function pg_temp.e(auto text, pid text, lignes jsonb, montant numeric default 1000) returns jsonb language sql as $$
  select jsonb_build_object('_auto',auto,'parcelle_id',pid,'lignes',lignes,'montant',montant,'journal','OD','date','2026-12-01') $$;

do $$
begin
  perform pg_temp.verifie('pièce non foncière ignorée', not pg_temp.ins('x0', '{"montant":5,"lignes":[]}'));
  perform pg_temp.verifie('acquisition immobilisation conforme', not pg_temp.ins('ecr_acq_parcelle_P1', pg_temp.e('acquisition_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('481','C',1000)))));
  perform pg_temp.verifie('acquisition : compte 22 hors classe refusé', pg_temp.ins('a2', pg_temp.e('acquisition_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('241','D',1000), pg_temp.l('481','C',1000)))));
  perform pg_temp.verifie('acquisition déséquilibrée refusée', pg_temp.ins('a3', pg_temp.e('acquisition_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('481','C',900)))));
  perform pg_temp.verifie('parcelle inconnue refusée', pg_temp.ins('a4', pg_temp.e('acquisition_parcelle_immobilisation','PX', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('481','C',1000)))));
  perform pg_temp.verifie('parcelle sans traitement : écriture refusée', pg_temp.ins('a5', pg_temp.e('acquisition_parcelle_immobilisation','P3', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('481','C',1000)))));
  perform pg_temp.verifie('mode stock sur parcelle immobilisée refusé', pg_temp.ins('a6', pg_temp.e('acquisition_parcelle_stock','P1', jsonb_build_array(pg_temp.l('601','D',1000), pg_temp.l('401','C',1000), pg_temp.l('31','D',1000), pg_temp.l('6031','C',1000)))));
  perform pg_temp.verifie('acquisition stock conforme', not pg_temp.ins('ecr_acq_parcelle_P2', pg_temp.e('acquisition_parcelle_stock','P2', jsonb_build_array(pg_temp.l('601','D',1000), pg_temp.l('401','C',1000), pg_temp.l('31','D',1000), pg_temp.l('6031','C',1000)))));
  perform pg_temp.verifie('montant de ligne négatif refusé', pg_temp.ins('a7', pg_temp.e('acquisition_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('221','D',-5), pg_temp.l('481','C',-5)))));
  perform pg_temp.verifie('lignes absentes refusées', pg_temp.ins('a8', jsonb_build_object('_auto','acquisition_parcelle_immobilisation','parcelle_id','P1','montant',5)));
  perform pg_temp.verifie('sortie immobilisation (400 sur 1000) conforme', not pg_temp.ins('s1', pg_temp.e('sortie_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('81','D',400), pg_temp.l('221','C',400)), 400)));
  perform pg_temp.verifie('sortie : mauvais compte 81 refusé', pg_temp.ins('s2', pg_temp.e('sortie_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('651','D',100), pg_temp.l('221','C',100)), 100)));
  perform pg_temp.verifie('sorties cumulées > coût refusées', pg_temp.ins('s3', pg_temp.e('sortie_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('81','D',700), pg_temp.l('221','C',700)), 700)));
  perform pg_temp.verifie('solde exact de la parcelle accepté', not pg_temp.ins('s4', pg_temp.e('sortie_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('81','D',600), pg_temp.l('221','C',600)), 600)));
  perform pg_temp.verifie('annulation de sortie acceptée', not pg_temp.ins('s5', pg_temp.e('annul_sortie_parcelle','P1', jsonb_build_array(pg_temp.l('221','D',400), pg_temp.l('81','C',400)), 400)));
  perform pg_temp.verifie('sortie après annulation (cumul libéré) acceptée', not pg_temp.ins('s6', pg_temp.e('sortie_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('81','D',400), pg_temp.l('221','C',400)), 400)));
  perform pg_temp.verifie('sortie stock conforme', not pg_temp.ins('s7', pg_temp.e('sortie_parcelle_stock','P2', jsonb_build_array(pg_temp.l('6031','D',300), pg_temp.l('31','C',300)), 300)));
  perform pg_temp.verifie('contrepartie en nature conforme', not pg_temp.ins('c1', pg_temp.e('contrepartie_nature_viab','P1', jsonb_build_array(pg_temp.l('4711','D',100), pg_temp.l('706','C',100)), 100)));
  perform pg_temp.verifie('contrepartie : produit hors classe 70 refusé', pg_temp.ins('c2', pg_temp.e('contrepartie_nature_viab','P1', jsonb_build_array(pg_temp.l('4711','D',100), pg_temp.l('758','C',100)), 100)));
  update public.pi_ecritures set data = data || '{"valide_le":"2026-12-02"}' where id = 's1';
  perform pg_temp.verifie('mise à jour neutre (visa) acceptée', true);
  perform pg_temp.verifie('dépréciation immobilisation conforme (D 6913 / C 2921)', not pg_temp.ins('d1', pg_temp.e('depreciation_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('6913','D',50), pg_temp.l('2921','C',50)), 50)));
  perform pg_temp.verifie('dépréciation immobilisation : 39 au lieu de 29 refusé', pg_temp.ins('d2', pg_temp.e('depreciation_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('6913','D',50), pg_temp.l('3911','C',50)), 50)));
  perform pg_temp.verifie('dépréciation stock conforme (D 6914 / C 3911)', not pg_temp.ins('d3', pg_temp.e('depreciation_parcelle_stock','P2', jsonb_build_array(pg_temp.l('6914','D',50), pg_temp.l('3911','C',50)), 50)));
  perform pg_temp.verifie('dotation hors classe 69 refusée', pg_temp.ins('d4', pg_temp.e('depreciation_parcelle_stock','P2', jsonb_build_array(pg_temp.l('601','D',50), pg_temp.l('3911','C',50)), 50)));
  perform pg_temp.verifie('reprise conforme (D 2921 / C 7913)', not pg_temp.ins('d5', pg_temp.e('reprise_depreciation_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('2921','D',20), pg_temp.l('7913','C',20)), 20)));
  perform pg_temp.verifie('reprise : produit hors classe 79 refusé', pg_temp.ins('d6', pg_temp.e('reprise_depreciation_parcelle_immobilisation','P1', jsonb_build_array(pg_temp.l('2921','D',20), pg_temp.l('758','C',20)), 20)));
  perform pg_temp.verifie('dépréciation sur parcelle en stock avec mode immobilisation refusée', pg_temp.ins('d7', pg_temp.e('depreciation_parcelle_immobilisation','P2', jsonb_build_array(pg_temp.l('6913','D',50), pg_temp.l('2921','C',50)), 50)));
  perform pg_temp.verifie('journal AN exempté', not pg_temp.ins('an1', pg_temp.e('acquisition_parcelle_immobilisation','PX','[]'::jsonb) || '{"journal":"AN"}'));
end $$;

-- Apport au capital : classes de comptes des trois familles.
do $$
begin
  perform pg_temp.verifie('apport titres conforme (D 26 / C 82)', not pg_temp.ins('ap1', pg_temp.e('apport_titres','P1', jsonb_build_array(pg_temp.l('2611','D',1500), pg_temp.l('822','C',1500)), 1500)));
  perform pg_temp.verifie('apport titres : débit hors classe 26 refusé', pg_temp.ins('ap2', pg_temp.e('apport_titres','P1', jsonb_build_array(pg_temp.l('271','D',1500), pg_temp.l('822','C',1500)), 1500)));
  perform pg_temp.verifie('apport titres : produit hors 82/70 refusé', pg_temp.ins('ap3', pg_temp.e('apport_titres','P1', jsonb_build_array(pg_temp.l('2611','D',1500), pg_temp.l('758','C',1500)), 1500)));
  perform pg_temp.verifie('réception immo conforme (D 22 / C 1013 + 1052)', not pg_temp.ins('ap4', pg_temp.e('apport_reception_immo','P1', jsonb_build_array(pg_temp.l('221','D',1500), pg_temp.l('1013','C',1200), pg_temp.l('1052','C',300)), 1500)));
  perform pg_temp.verifie('réception immo : capital hors 101/105 refusé', pg_temp.ins('ap5', pg_temp.e('apport_reception_immo','P1', jsonb_build_array(pg_temp.l('221','D',1500), pg_temp.l('111','C',1500)), 1500)));
  perform pg_temp.verifie('réception immo déséquilibrée refusée', pg_temp.ins('ap6', pg_temp.e('apport_reception_immo','P1', jsonb_build_array(pg_temp.l('221','D',1500), pg_temp.l('1013','C',1200)), 1500)));
  perform pg_temp.verifie('réception stock conforme', not pg_temp.ins('ap7', pg_temp.e('apport_reception_stk','P2', jsonb_build_array(pg_temp.l('601','D',1000), pg_temp.l('335','D',1000), pg_temp.l('1013','C',2000)), 2000)));
  perform pg_temp.verifie('réception stock : débit hors 60/3 refusé', pg_temp.ins('ap8', pg_temp.e('apport_reception_stk','P2', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('1013','C',1000)), 1000)));
  perform pg_temp.verifie('apport sur parcelle inconnue refusé', pg_temp.ins('ap9', pg_temp.e('apport_titres','PX', jsonb_build_array(pg_temp.l('2611','D',10), pg_temp.l('822','C',10)), 10)));
end $$;

-- Transfert stock ↔ immobilisation.
do $$
begin
  perform pg_temp.verifie('transfert stock→immo conforme (sur parcelle immobilisée : pas de contrôle de mode)', not pg_temp.ins('tr1', pg_temp.e('transfert_stk_immo','P1', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('6031','D',1000), pg_temp.l('335','C',1000), pg_temp.l('722','C',1000)), 2000)));
  perform pg_temp.verifie('transfert stock→immo : produit hors 72 refusé', pg_temp.ins('tr2', pg_temp.e('transfert_stk_immo','P1', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('6031','D',1000), pg_temp.l('335','C',1000), pg_temp.l('758','C',1000)), 2000)));
  perform pg_temp.verifie('transfert stock→immo déséquilibré refusé', pg_temp.ins('tr3', pg_temp.e('transfert_stk_immo','P1', jsonb_build_array(pg_temp.l('221','D',1000), pg_temp.l('335','C',900)), 1000)));
  perform pg_temp.verifie('transfert immo→stock conforme', not pg_temp.ins('tr4', pg_temp.e('transfert_immo_stk','P2', jsonb_build_array(pg_temp.l('335','D',1000), pg_temp.l('812','D',1000), pg_temp.l('221','C',1000), pg_temp.l('6031','C',1000)), 2000)));
  perform pg_temp.verifie('transfert immo→stock : débit hors 3/81 refusé', pg_temp.ins('tr5', pg_temp.e('transfert_immo_stk','P2', jsonb_build_array(pg_temp.l('601','D',1000), pg_temp.l('221','C',1000)), 1000)));
  perform pg_temp.verifie('transfert sur parcelle inconnue refusé', pg_temp.ins('tr6', pg_temp.e('transfert_immo_stk','PX', jsonb_build_array(pg_temp.l('335','D',10), pg_temp.l('221','C',10)), 10)));
end $$;

-- RLS : bascule de rôle + jeton simulé.
grant usage on schema auth to authenticated; grant execute on function auth.jwt() to authenticated;
insert into public.pi_charges_fonciers values ('c1','{}');
create schema if not exists t_rls; grant usage on schema t_rls to public;
create or replace function t_rls.comme(p_role text, p_sql text) returns text language plpgsql as $$
declare n int;
begin
  perform set_config('app.jwt', case when p_role = '' then '{}' else jsonb_build_object('app_role', p_role)::text end, false);
  set local role authenticated;
  begin execute p_sql; get diagnostics n = row_count; reset role; return 'ok:' || n;
  exception when others then reset role; return 'refus:' || sqlstate; end;
end$$;
do $$
begin
  perform pg_temp.verifie('admin lit',            t_rls.comme('admin',      'select 1 from public.pi_charges_fonciers') = 'ok:1');
  perform pg_temp.verifie('admin écrit',          t_rls.comme('admin',      'insert into public.pi_charges_fonciers values (''c2'',''{}'')') = 'ok:1');
  perform pg_temp.verifie('comptable écrit',      t_rls.comme('comptable',  'insert into public.pi_charges_fonciers values (''c3'',''{}'')') = 'ok:1');
  perform pg_temp.verifie('comptable ne supprime pas', t_rls.comme('comptable', 'delete from public.pi_charges_fonciers where id=''c3''') = 'ok:0');
  perform pg_temp.verifie('manager supprime',     t_rls.comme('manager',    'delete from public.pi_charges_fonciers where id=''c3''') = 'ok:1');
  perform pg_temp.verifie('commercial lit',       t_rls.comme('commercial', 'select 1 from public.pi_charges_fonciers') like 'ok:%');
  perform pg_temp.verifie('commercial n''écrit pas', t_rls.comme('commercial', 'insert into public.pi_charges_fonciers values (''c4'',''{}'')') = 'refus:42501');
  perform pg_temp.verifie('caissière ne lit pas', t_rls.comme('caissiere', 'select 1 from public.pi_charges_fonciers') = 'ok:0');
  perform pg_temp.verifie('rôle inconnu : lecture seule', t_rls.comme('rh_custom', 'insert into public.pi_charges_fonciers values (''c5'',''{}'')') = 'refus:42501');
  perform pg_temp.verifie('jeton sans rôle : refus', t_rls.comme('', 'insert into public.pi_charges_fonciers values (''c6'',''{}'')') = 'refus:42501');
end $$;
