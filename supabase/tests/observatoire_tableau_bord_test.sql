-- Tests du tableau de bord ONVF. Ordre : … → observatoire_parametres → observatoire_repli_zone → observatoire_tableau_bord. Transaction annulée.
begin;
create function public.t_as(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('app_role', p_role, 'sub', p_sub)::text, true) $$;
create function public.t_refuse(p_sql text, p_label text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then return; end; raise exception 'ATTENDU REFUS : %', p_label; end $$;
grant execute on function public.t_as(text,text), public.t_refuse(text,text) to authenticated;
set local role authenticated;

-- Base vide : alertes info, aucune erreur.
select public.t_as('comptable','u-saisie');
do $$
declare r jsonb := public.onvf_tableau_de_bord();
begin
  if r ? 'erreur' then raise exception 'erreur : %', r; end if;
  if (r -> 'referentiel' ->> 'total')::int <> 0 or (r -> 'zones_resume' ->> 'total')::int <> 0 then raise exception 'vide : %', r; end if;
  if not exists (select 1 from jsonb_array_elements(r -> 'alertes') a where a ->> 'code' = 'referentiel_vide') then raise exception 'alerte référentiel vide : %', r; end if;
  if not exists (select 1 from jsonb_array_elements(r -> 'alertes') a where a ->> 'code' = 'seuil_provisoire') then raise exception 'alerte seuil provisoire : %', r; end if;
end $$;

-- Référentiel : ZA publiée (fin dans 30 jours), ZB publiée périmée (fin passée), ZC vérifiée, ZD à vérifier.
insert into pi_referentiel_valeurs_foncieres(id,data)
select 'R'||n, jsonb_build_object('code_zone',z,'nom_zone','Zone '||z,'nature_zone','urbaine','statut','a_verifier','unite','m2','valeur_dgi_m2',v,'commune',c,
  'source','DGI','source_code','DGI','version_source','2024-09-23','date_source','2024-09-23','justificatif','pdf','date_debut','2024-01-01','date_fin',f)
from (values (1,'ZA',25000,'Grand-Lahou',(current_date+30)::text),(2,'ZB',12000,'Dabou',(current_date-10)::text),(3,'ZC',9000,'Jacqueville','2026-12-31'),(4,'ZD',7000,'Jacqueville','2026-12-31')) t(n,z,v,c,f);
select public.t_as('manager','u-valide');
update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id in ('R1','R2','R3');
update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id in ('R1','R2');

-- Observations (seuil v1 = 3, 24 mois) : ZA 3 vérifiées (prête), ZE 1 vérifiée (partielle, sans référence), 1 trop ancienne vérifiée, 1 à vérifier.
select public.t_as('comptable','u-saisie');
insert into pi_observations_marche_foncier(id,data)
select 'O'||n, jsonb_build_object('code_zone',z,'nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',100,'prix_total_fcfa',p*100,'prix_m2_fcfa',p,
  'date_observation',(current_date - (m||' months')::interval)::date::text,'source','acte','justificatif','j')
from (values (1,'ZA',20000,1),(2,'ZA',21000,2),(3,'ZA',22000,3),(4,'ZE',30000,2),(5,'ZA',23000,40),(6,'ZE',31000,1)) t(n,z,p,m);
select public.t_as('manager','u-valide');
update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id in ('O1','O2','O3','O4','O5');

do $$
declare r jsonb := public.onvf_tableau_de_bord(); za jsonb; ze jsonb; codes text;
begin
  if r ? 'erreur' then raise exception 'erreur : %', r; end if;
  if (r -> 'referentiel' -> 'par_statut' ->> 'publie') <> '2' or (r -> 'referentiel' -> 'par_statut' ->> 'verifie') <> '1' or (r -> 'referentiel' -> 'par_statut' ->> 'a_verifier') <> '1' then raise exception 'statuts : %', r -> 'referentiel'; end if;
  if (r -> 'referentiel' ->> 'zones_publiees')::int <> 2 or (r -> 'referentiel' ->> 'communes_publiees')::int <> 2 then raise exception 'zones/communes : %', r -> 'referentiel'; end if;
  if (r -> 'referentiel' ->> 'expirent_90j')::int <> 1 or (r -> 'referentiel' ->> 'perimes')::int <> 1 then raise exception 'échéances : %', r -> 'referentiel'; end if;
  if (r -> 'referentiel' ->> 'en_attente_publication')::int <> 1 or (r -> 'referentiel' ->> 'en_attente_verification')::int <> 1 then raise exception 'attentes : %', r -> 'referentiel'; end if;
  if (r -> 'observations' ->> 'transactions_retenues')::int <> 4 or (r -> 'observations' ->> 'verifiees_trop_anciennes')::int <> 1 or (r -> 'observations' ->> 'a_verifier')::int <> 1 then raise exception 'observations : %', r -> 'observations'; end if;
  select z into za from jsonb_array_elements(r -> 'zones') z where z ->> 'code_zone' = 'ZA';
  select z into ze from jsonb_array_elements(r -> 'zones') z where z ->> 'code_zone' = 'ZE';
  if za ->> 'etat' <> 'pret' or (za ->> 'comparables')::int <> 3 or (za ->> 'reference_dgi')::boolean is not true or (za ->> 'manque')::int <> 0 then raise exception 'ZA : %', za; end if;
  if ze ->> 'etat' <> 'partiel' or (ze ->> 'comparables')::int <> 1 or (ze ->> 'reference_dgi')::boolean is not false or (ze ->> 'manque')::int <> 2 then raise exception 'ZE : %', ze; end if;
  if (r -> 'zones_resume' ->> 'pretes')::int <> 1 or (r -> 'zones_resume' ->> 'partielles')::int <> 1 then raise exception 'résumé : %', r -> 'zones_resume'; end if;
  select string_agg(a ->> 'code', ',' order by a ->> 'code') into codes from jsonb_array_elements(r -> 'alertes') a;
  if codes <> 'bareme_a_publier,bareme_a_verifier,bareme_expire_90j,bareme_perime,observation_a_verifier,seuil_provisoire,zones_sans_donnees' then raise exception 'alertes : %', codes; end if;
  if (select a ->> 'niveau' from jsonb_array_elements(r -> 'alertes') a where a ->> 'code' = 'bareme_perime') <> 'critique' then raise exception 'niveau critique'; end if;
end $$;

-- Droits : caissière (aucune lecture), jeton sans rôle, anon.
select public.t_as('caissiere','u-c');
do $$ begin if (public.onvf_tableau_de_bord() ->> 'erreur') is distinct from 'acces_personnel_requis' then raise exception 'caissière lit le tableau de bord'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"x"}', true);
do $$ begin if (public.onvf_tableau_de_bord() ->> 'erreur') is distinct from 'acces_personnel_requis' then raise exception 'jeton sans rôle'; end if; end $$;
reset role;
set local role anon;
select public.t_refuse($q$select public.onvf_tableau_de_bord()$q$, 'anon exécute le tableau de bord');
rollback;
select 'OK tableau_bord' as resultat;
