-- Tests du seuil de comparables versionné. Ordre : garde_serveur, observatoire_valeurs_foncieres, observatoire_correctifs, observatoire_parametres. Transaction annulée.
begin;
create function public.t_as(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('app_role', p_role, 'sub', p_sub)::text, true) $$;
create function public.t_refuse(p_sql text, p_label text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then return; end; raise exception 'ATTENDU REFUS : %', p_label; end $$;
create function public.t_ok(p_sql text, p_label text) returns void language plpgsql as $$
begin begin execute p_sql; exception when others then raise exception 'ATTENDU OK : % (%)', p_label, sqlerrm; end; end $$;
grant execute on function public.t_as(text,text), public.t_refuse(text,text), public.t_ok(text,text) to authenticated;
set local role authenticated;

-- v1 provisoire en place, lisible.
select public.t_as('comptable','u-saisie');
do $$ begin
  if (public.onvf_parametres_comparables() ->> 'version') <> '1' or (public.onvf_parametres_comparables() ->> 'min_observations') <> '3' then raise exception 'v1 : %', public.onvf_parametres_comparables(); end if;
end $$;
-- Données : 1 zone, 5 transactions vérifiées dont 1 aberrante (prix très élevé).
insert into pi_observations_marche_foncier(id,data)
select 'O'||n, jsonb_build_object('code_zone','ZP','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',100,'prix_total_fcfa',p*100,'prix_m2_fcfa',p,
  'date_observation',(current_date - (m||' months')::interval)::date::text,'source','acte','justificatif','j')
from (values (1,20000,1),(2,21000,2),(3,22000,3),(4,23000,4),(5,90000,5),(6,21500,40)) t(n,p,m);
select public.t_as('manager','u-valide');
update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id like 'O%';

-- v1 : seuil 3, 24 mois, sans filtre → O1..O5 (O6 trop ancienne) ; échantillon 5, médiane 22000.
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('ZP', 100); begin
  if r ->> 'statut' <> 'estimation_marche_indicative' or (r ->> 'echantillon')::int <> 5 or (r ->> 'prix_m2_central')::numeric <> 22000 then raise exception 'v1 : %', r; end if;
  if (r -> 'parametres' ->> 'version') <> '1' then raise exception 'parametres non tracés : %', r; end if;
end $$;

-- Droits : comptable ne publie pas ; aucune modification ni suppression ; sans décision refusé.
select public.t_as('comptable','u-saisie');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',24,'date_effet',current_date::text,'motif','m','reference_decision','PV1'))$q$, 'comptable publie un paramètre');
select public.t_as('manager','u-valide');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',24,'date_effet',current_date::text,'motif','m'))$q$, 'sans référence de décision');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',24,'date_effet',(current_date-1)::text,'motif','m','reference_decision','PV1'))$q$, 'rétroactif');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',2,'periode_mois',24,'date_effet',current_date::text,'motif','m','reference_decision','PV1'))$q$, 'seuil < 3');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',3,'date_effet',current_date::text,'motif','m','reference_decision','PV1'))$q$, 'période < 6 mois');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','min_observations',5,'periode_mois',24,'ecart_max_pct',2,'date_effet',current_date::text,'motif','m','reference_decision','PV1'))$q$, 'écart < 5 %');
select public.t_refuse($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','autre','min_observations',5,'periode_mois',24,'date_effet',current_date::text,'motif','m','reference_decision','PV1'))$q$, 'code inconnu');

-- Version 2 : 5 observations, 24 mois, ±15 % ; la version est posée par le serveur (même si le client en impose une).
select public.t_ok($q$insert into pi_parametres_onvf(id,data) values ('P2', jsonb_build_object('code','seuil_comparables','version',99,'min_observations',5,'periode_mois',24,'ecart_max_pct',15,'date_effet',current_date::text,'motif','Décision du comité','reference_decision','PV-2026-01','cree_par','usurpé'))$q$, 'version 2');
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('ZP', 100); begin
  if (select (data ->> 'version') from pi_parametres_onvf where id='P2') <> '2' then raise exception 'version non posée par le serveur'; end if;
  if (select data ->> 'cree_par' from pi_parametres_onvf where id='P2') <> 'u-valide' then raise exception 'cree_par falsifiable'; end if;
  -- médiane brute 22000, ±15 % → [18700 ; 25300] : O5 (90000) écartée → 4 retenues ≥ ... seuil 5 non atteint → repli
  if r ->> 'statut' = 'estimation_marche_indicative' then raise exception 'seuil 5 non respecté avec 4 retenues : %', r; end if;
  if (r -> 'parametres' ->> 'version') <> '2' or (r ->> 'echantillon_transactions')::int <> 4 then raise exception 'v2 : %', r; end if;
end $$;
select public.t_refuse($q$update pi_parametres_onvf set data = data || '{"min_observations":3}' where id='P2'$q$, 'modifier une version');
select public.t_refuse($q$delete from pi_parametres_onvf where id='P2'$q$, 'supprimer une version');
select public.t_refuse($q$update pi_parametres_onvf set data = data || '{"min_observations":3}' where id='seuil_comparables_v1'$q$, 'modifier la v1');

-- Version 3 : seuil 4 avec filtre → estimation sur 4 retenues, 1 écartée, médiane 21750.
select public.t_ok($q$insert into pi_parametres_onvf(id,data) values ('P3', jsonb_build_object('code','seuil_comparables','min_observations',4,'periode_mois',24,'ecart_max_pct',15,'date_effet',current_date::text,'motif','Ajustement','reference_decision','PV-2026-02'))$q$, 'version 3');
do $$ declare r jsonb := public.fc_valeur_fonciere_zone('ZP', 100); begin
  if r ->> 'statut' <> 'estimation_marche_indicative' or (r ->> 'echantillon')::int <> 4 or (r ->> 'ecartes')::int <> 1 or (r ->> 'prix_m2_central')::numeric <> 21500 then raise exception 'v3 : %', r; end if;
  if (r -> 'parametres' ->> 'version') <> '3' then raise exception 'v3 non tracée : %', r; end if;
end $$;


reset role;
rollback;
select 'OK paramètres ONVF' as resultat;
