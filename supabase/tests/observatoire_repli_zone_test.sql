-- Tests du repli hiérarchique. Ordre : … observatoire_parametres.sql, observatoire_repli_zone.sql. Transaction annulée.
begin;
create function public.t_as(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('app_role', p_role, 'sub', p_sub)::text, true) $$;
create function public.t_refuse(p_sql text, p_label text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then return; end; raise exception 'ATTENDU REFUS : %', p_label; end $$;
create function public.t_ok(p_sql text, p_label text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then raise exception 'ATTENDU OK : % (%)', p_label, sqlerrm; end; end $$;
grant execute on function public.t_as(text,text), public.t_refuse(text,text), public.t_ok(text,text) to authenticated;
set local role authenticated;

-- Zones : Z1 cible (localité L1, commune C1, district D1, urbaine) ; Z2 même localité ; Z3 même commune autre localité ;
-- Z4 autre commune même district ; Z5 même localité mais RURALE ; Z6 autre district.
select public.t_as('comptable','u-saisie');
insert into pi_referentiel_valeurs_foncieres(id,data)
select 'R'||z, jsonb_build_object('code_zone','Z'||z,'nom_zone','Zone '||z,'nature_zone',nat,'statut','a_verifier','unite','m2','valeur_dgi_m2',20000,
  'localite',loc,'commune',com,'district',dis,'source','DGI','source_code','DGI','version_source','V1','date_source','2024-09-23','justificatif','pdf','date_debut','2024-01-01')
from (values (1,'urbaine','L1','C1','D1'),(2,'urbaine','L1','C1','D1'),(3,'urbaine','L2','C1','D1'),(4,'urbaine','L3','C2','D1'),(5,'rurale','L1','C1','D1'),(6,'urbaine','L9','C9','D9')) t(z,nat,loc,com,dis);
-- Observations : Z1 en a 1 ; Z2 en a 2 ; Z3 en a 2 ; Z4 en a 2 ; Z5 (rurale) en a 5 ; Z6 en a 5.
insert into pi_observations_marche_foncier(id,data)
select 'O'||z||'_'||k, jsonb_build_object('code_zone','Z'||z,'nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',100,'prix_total_fcfa',p*100,'prix_m2_fcfa',p,
  'date_observation',(current_date - 30)::text,'source','acte','justificatif','j')
from (values (1,1,20000),(2,1,21000),(2,2,22000),(3,1,23000),(3,2,24000),(4,1,25000),(4,2,26000),(5,1,50000),(5,2,51000),(5,3,52000),(5,4,53000),(5,5,54000),(6,1,90000),(6,2,91000),(6,3,92000),(6,4,93000),(6,5,94000)) t(z,k,p);
select public.t_as('manager','u-valide');
update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}';
update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}';

-- Voisines par niveau.
do $$ begin
  if (select array_agg(z order by z) from onvf_zones_voisines('Z1',0) z) <> array['Z1'] then raise exception 'niveau 0'; end if;
  if (select array_agg(z order by z) from onvf_zones_voisines('Z1',1) z) <> array['Z1','Z2'] then raise exception 'niveau 1 : %', (select array_agg(z) from onvf_zones_voisines('Z1',1) z); end if;
  if (select array_agg(z order by z) from onvf_zones_voisines('Z1',2) z) <> array['Z1','Z2','Z3'] then raise exception 'niveau 2 (Z5 rurale exclue)'; end if;
  if (select array_agg(z order by z) from onvf_zones_voisines('Z1',3) z) <> array['Z1','Z2','Z3','Z4'] then raise exception 'niveau 3 (Z6 autre district exclue)'; end if;
  if (select array_agg(z) from onvf_zones_voisines('INCONNUE',3) z) <> array['INCONNUE'] then raise exception 'zone inconnue'; end if;
end $$;

-- Sans paramètre de repli (v1 : repli_max_niveau absent = 0) : Z1 n'a que 1 comparable → pas d'estimation de marché.
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z1', 100); begin
  if r ->> 'statut' = 'estimation_marche_indicative' then raise exception 'repli actif sans décision : %', r; end if;
  if (r -> 'parametres' ->> 'repli_max_niveau') <> '0' then raise exception 'repli_max_niveau : %', r; end if;
end $$;

-- Le comité active le repli niveau 1 (v2). Constantes inchangées (3 / 24 mois).
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',3,'periode_mois',24,'repli_max_niveau',4,'date_effet',current_date::text,'motif','m','reference_decision','PV'))$q$, 'niveau 4 invalide');
select public.t_ok($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',3,'periode_mois',24,'repli_max_niveau',1,'date_effet',current_date::text,'motif','Repli localité','reference_decision','PV-1'))$q$, 'v2 repli 1');
-- Niveau 1 : Z1 (1) + Z2 (2) = 3 → estimation, niveau 1, 2 zones.
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z1', 100); begin
  if r ->> 'statut' <> 'estimation_marche_indicative' or (r ->> 'echantillon')::int <> 3 or (r -> 'repli' ->> 'niveau') <> '1' or (r -> 'repli' ->> 'zones') <> '2' then raise exception 'repli 1 : %', r; end if;
  if r ->> 'avertissement' not like '%localité%' then raise exception 'avertissement : %', r; end if;
  if (r ->> 'prix_m2_central')::numeric <> 21000 then raise exception 'médiane : %', r; end if;
end $$;
-- Zone qui atteint seule le seuil : pas de repli.
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z6', 100); begin
  if (r -> 'repli' ->> 'niveau') <> '0' or (r ->> 'echantillon')::int <> 5 then raise exception 'Z6 : %', r; end if;
end $$;
-- La zone rurale Z5 ne profite pas des urbaines (nature différente) et ne tombe pas non plus sur Z1 : niveau max 1 → 5 propres.
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z5', 100); begin
  if (r -> 'repli' ->> 'niveau') <> '0' or (r ->> 'prix_m2_central')::numeric <> 52000 then raise exception 'Z5 : %', r; end if;
end $$;

-- v3 : repli niveau 0 → retour à la zone exacte ; v4 : niveau 3 avec seuil 5 → Z1 (1)+Z2 (2)+Z3 (2) = 5 au niveau 2.
select public.t_ok($q$insert into pi_parametres_onvf(id,data) values ('P3', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',24,'repli_max_niveau',3,'date_effet',current_date::text,'motif','Repli district','reference_decision','PV-2'))$q$, 'v3 repli 3');
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z1', 100); begin
  if r ->> 'statut' <> 'estimation_marche_indicative' or (r ->> 'echantillon')::int <> 5 or (r -> 'repli' ->> 'niveau') <> '2' or (r -> 'repli' ->> 'zones') <> '3' then raise exception 'repli 2 : %', r; end if;
  if r ->> 'avertissement' not like '%commune%' then raise exception 'avertissement commune : %', r; end if;
end $$;
-- Niveau max atteint sans seuil (seuil 9) : pas d'estimation, mais jamais de repli de la référence DGI vers une autre zone.
select public.t_ok($q$insert into pi_parametres_onvf(id,data) values ('P4', jsonb_build_object('code','seuil_comparables','min_observations',9,'periode_mois',24,'repli_max_niveau',3,'date_effet',current_date::text,'motif','Seuil strict','reference_decision','PV-3'))$q$, 'v4');
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('Z1', 100); begin
  if r ->> 'statut' = 'estimation_marche_indicative' then raise exception 'seuil 9 non respecté : %', r; end if;
  if r ->> 'statut' <> 'donnees_insuffisantes' and r ->> 'statut' <> 'reference_administrative_seule' then raise exception 'statut : %', r; end if;
end $$;
-- Droits : caissière refusée.
select public.t_as('caissiere','u-caisse');
do $$ begin if (public.fc_valeur_fonciere_zone('Z1',100) ->> 'erreur') <> 'acces_personnel_requis' then raise exception 'caissière'; end if; end $$;
reset role;
rollback;
select 'OK repli de zone' as resultat;
