-- Tests des correctifs ONVF 1 à 3 (revue PR #403). Ordre : foncier_garde_serveur.sql, observatoire_valeurs_foncieres.sql, observatoire_correctifs.sql.
-- Transaction annulée. Chaque cas « doit échouer » est une assertion ; un échec lève une exception.
begin;

create function public.t_as(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('app_role', p_role, 'sub', p_sub)::text, true) $$;
-- Doit être refusé (n'importe quelle exception) ; les cas attendus nommés ci-dessous.
create function public.t_refuse(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then return; end;
  raise exception 'ATTENDU REFUS : %', p_label;
end $$;
create function public.t_ok(p_sql text, p_label text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then raise exception 'ATTENDU OK : % (%)', p_label, sqlerrm; end;
end $$;
grant execute on function public.t_as(text,text), public.t_refuse(text,text), public.t_ok(text,text) to authenticated;
grant usage on schema public to authenticated;

set local role authenticated;

-- ═══ #2 droits par rôle ═══════════════════════════════════════════════════
select public.t_as('caissiere','u-caisse');
select public.t_refuse($q$insert into pi_referentiel_valeurs_foncieres(id,data) values ('X1','{"statut":"brouillon"}')$q$, 'caissière écrit le barème');
do $$ begin if exists (select 1 from pi_referentiel_valeurs_foncieres) or exists (select 1 from pi_observations_marche_foncier) then raise exception 'caissière lit'; end if; end $$;
select public.t_as('commercial','u-com');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('X2','{}')$q$, 'commercial écrit une observation');

-- ═══ #1 immutabilité du référentiel ═══════════════════════════════════════
select public.t_as('comptable','u-saisie');
select public.t_refuse($q$insert into pi_referentiel_valeurs_foncieres(id,data) values ('R-PUB', jsonb_build_object('code_zone','Z1','nom_zone','Zone','nature_zone','urbaine','statut','publie','unite','m2','valeur_dgi_m2',25000,'source','DGI','source_code','DGI','version_source','V1','date_source','2024-09-23','justificatif','pdf','date_debut','2024-01-01'))$q$, 'insertion directe en publié');
select public.t_ok($q$insert into pi_referentiel_valeurs_foncieres(id,data) values ('R1', jsonb_build_object('code_zone','Z1','nom_zone','Zone','nature_zone','urbaine','statut','a_verifier','unite','m2','valeur_dgi_m2',25000,'source','DGI','source_code','DGI','version_source','V1','date_source','2024-09-23','justificatif','pdf','date_debut','2024-01-01'))$q$, 'saisie à vérifier');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id='R1'$q$, 'comptable vérifie');
select public.t_as('manager','u-saisie');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id='R1'$q$, 'même personne vérifie sa saisie');
select public.t_as('manager','u-valide');
select public.t_ok($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id='R1'$q$, 'validateur vérifie');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"valeur_dgi_m2":99999}' where id='R1'$q$, 'modifier la valeur d''une version vérifiée');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"a_verifier"}' where id='R1'$q$, 'retour arrière de statut');
select public.t_refuse($q$delete from pi_referentiel_valeurs_foncieres where id='R1'$q$, 'suppression d''une version vérifiée');
select public.t_ok($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id='R1'$q$, 'publication');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"valeur_dgi_m2":1}' where id='R1'$q$, 'modifier la valeur d''une version publiée');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"expire"}' where id='R1'$q$, 'expiration sans motif');
select public.t_as('comptable','u-saisie');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"expire","motif_expiration":"x"}' where id='R1'$q$, 'comptable expire');
select public.t_as('manager','u-valide');
select public.t_ok($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"expire","motif_expiration":"Nouveau manuel"}' where id='R1'$q$, 'expiration motivée');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id='R1'$q$, 'republication d''une version expirée');
do $$ begin
  if (select data ->> 'verifie_par' from pi_referentiel_valeurs_foncieres where id='R1') <> 'u-valide' then raise exception 'verifie_par non posé par le serveur'; end if;
  if (select data ->> 'saisi_par' from pi_referentiel_valeurs_foncieres where id='R1') <> 'u-saisie' then raise exception 'saisi_par non posé par le serveur'; end if;
end $$;
-- publication sans justificatif
select public.t_as('comptable','u-saisie');
select public.t_ok($q$insert into pi_referentiel_valeurs_foncieres(id,data) values ('R2', jsonb_build_object('code_zone','Z2','nom_zone','Zone 2','nature_zone','urbaine','statut','a_verifier','unite','m2','valeur_dgi_m2',20000,'source','DGI','source_code','DGI','version_source','V1','date_source','2024-09-23','date_debut','2024-01-01'))$q$, 'saisie sans justificatif');
select public.t_as('manager','u-valide');
select public.t_ok($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id='R2'$q$, 'vérification');
select public.t_refuse($q$update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id='R2'$q$, 'publication sans justificatif');

-- ═══ #2 / #3 observations ═════════════════════════════════════════════════
select public.t_as('comptable','u-saisie');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O0', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','verifie','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text,'source','acte','justificatif','j'))$q$, 'insertion directe en vérifié');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O1', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',90000,'date_observation',current_date::text))$q$, 'prix/m² incohérent');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O2', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',(current_date+10)::text))$q$, 'date future');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O3', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text,'vendeur','M. X'))$q$, 'donnée personnelle (vendeur)');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O3b', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text,'telephone','0102030405'))$q$, 'donnée personnelle (téléphone)');
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O3c', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',0,'prix_total_fcfa',0,'prix_m2_fcfa',0,'date_observation',current_date::text))$q$, 'surface et prix nuls');
select public.t_ok($q$insert into pi_observations_marche_foncier(id,data) values ('O4', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text,'source','acte','justificatif','j','saisi_par','usurpé','verifie_par','usurpé'))$q$, 'observation cohérente');
do $$ begin
  if (select data ->> 'saisi_par' from pi_observations_marche_foncier where id='O4') <> 'u-saisie' then raise exception 'saisi_par falsifiable'; end if;
  if (select data ? 'verifie_par' from pi_observations_marche_foncier where id='O4') then raise exception 'verifie_par falsifiable'; end if;
end $$;
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id='O4'$q$, 'comptable vérifie');
select public.t_as('manager','u-saisie');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id='O4'$q$, 'saisisseur vérifie sa propre observation');
select public.t_as('manager','u-valide');
select public.t_as('comptable','u-saisie');
select public.t_ok($q$insert into pi_observations_marche_foncier(id,data) values ('O6', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text))$q$, 'observation sans justificatif');
select public.t_as('manager','u-valide');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id='O6'$q$, 'vérification sans justificatif ni source');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie","prix_m2_fcfa":1,"prix_total_fcfa":400}' where id='O4'$q$, 'validateur modifie les valeurs');
select public.t_ok($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id='O4'$q$, 'vérification correcte');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"prix_m2_fcfa":1,"prix_total_fcfa":400}' where id='O4'$q$, 'modifier une observation vérifiée');
select public.t_refuse($q$delete from pi_observations_marche_foncier where id='O4'$q$, 'supprimer une observation vérifiée');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"rejete"}' where id='O4'$q$, 'rejet sans motif');
select public.t_ok($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"rejete","motif_rejet":"Acte contesté"}' where id='O4'$q$, 'rejet motivé');
select public.t_refuse($q$update pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id='O4'$q$, 'réhabiliter une observation rejetée');
select public.t_as('comptable','u-saisie');
select public.t_ok($q$insert into pi_observations_marche_foncier(id,data) values ('O5', jsonb_build_object('code_zone','Z1','nature_observation','offre_annoncee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text))$q$, 'observation à supprimer');
delete from pi_observations_marche_foncier where id='O5';
do $$ begin if not exists (select 1 from pi_observations_marche_foncier where id='O5') then raise exception 'comptable supprime sans droit'; end if; end $$;
select public.t_as('manager','u-valide');
select public.t_ok($q$delete from pi_observations_marche_foncier where id='O5'$q$, 'suppression d''une observation à vérifier');

-- ═══ #3 évaluations ═══════════════════════════════════════════════════════
select public.t_as('comptable','u-saisie');
select public.t_refuse($q$insert into pi_evaluations_foncieres(id,data) values ('E0','{}')$q$, 'évaluation vide');
select public.t_refuse($q$insert into pi_evaluations_foncieres(id,data) values ('E1', jsonb_build_object('parcelle_id','P1','date_evaluation',current_date::text))$q$, 'évaluation sans méthode ni moteur');
select public.t_refuse($q$insert into pi_evaluations_foncieres(id,data) values ('E2', jsonb_build_object('parcelle_id','P1','methode','comparables_transactions_verifiees','version_moteur','v1','surface_m2',400,'date_evaluation',current_date::text,'resultat','{}'::jsonb))$q$, 'comparables sans liste');
select public.t_ok($q$insert into pi_evaluations_foncieres(id,data) values ('E3', jsonb_build_object('parcelle_id','P1','methode','comparables_transactions_verifiees','version_moteur','v1','surface_m2',400,'date_evaluation',current_date::text,'resultat','{"valeur":1}'::jsonb,'comparables','["O1","O2","O3"]'::jsonb,'auteur','usurpé'))$q$, 'évaluation complète');
do $$ begin if (select data ->> 'auteur' from pi_evaluations_foncieres where id='E3') <> 'u-saisie' then raise exception 'auteur falsifiable'; end if; end $$;
select public.t_refuse($q$update pi_evaluations_foncieres set data = '{}' where id='E3'$q$, 'modifier une évaluation');
select public.t_refuse($q$delete from pi_evaluations_foncieres where id='E3'$q$, 'supprimer une évaluation');

-- ═══ Sans identité : refus ════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"app_role":"manager"}', true);
select public.t_refuse($q$insert into pi_observations_marche_foncier(id,data) values ('O9', jsonb_build_object('code_zone','Z1','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text))$q$, 'jeton sans sub ni email');

reset role;
rollback;
select 'OK correctifs ONVF' as resultat;
