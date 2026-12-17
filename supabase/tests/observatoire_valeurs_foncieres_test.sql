-- Tests d'intégration ONVF. Exécuter après observatoire_valeurs_foncieres.sql
-- Utilise une transaction annulée : aucune donnée de test n'est conservée.
begin;
-- Flux : saisie par un comptable, vérification et publication par un manager (personne différente).
select set_config('request.jwt.claims', '{"app_role":"comptable","sub":"u-saisie"}', true);
set local role authenticated;

insert into public.pi_referentiel_valeurs_foncieres(id,data) values
('TEST-ONVF-DGI', jsonb_build_object(
  'code_zone','TEST-ONVF-ZONE','nom_zone','Zone test ONVF','nature_zone','urbaine',
  'statut','a_verifier','source','DGI - fixture de test','justificatif','fixture-test','source_code','TEST',
  'version_source','TEST-1','date_source',current_date::text,
  'date_debut',(current_date - 30)::text,'date_fin',(current_date + 30)::text,
  'valeur_dgi_m2',25000
));

insert into public.pi_observations_marche_foncier(id,data) values
('TEST-ONVF-T1', jsonb_build_object('code_zone','TEST-ONVF-ZONE','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',400,'prix_total_fcfa',10000000,'prix_m2_fcfa',25000,'date_observation',current_date::text,'source','acte test','justificatif','acte-test')),
('TEST-ONVF-T2', jsonb_build_object('code_zone','TEST-ONVF-ZONE','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',500,'prix_total_fcfa',15000000,'prix_m2_fcfa',30000,'date_observation',current_date::text,'source','acte test','justificatif','acte-test'));

select set_config('request.jwt.claims', '{"app_role":"manager","sub":"u-valide"}', true);
update public.pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id = 'TEST-ONVF-DGI';
update public.pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id = 'TEST-ONVF-DGI';
update public.pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id in ('TEST-ONVF-T1','TEST-ONVF-T2');

do $$
declare r jsonb;
begin
  r := public.fc_valeur_fonciere_zone('TEST-ONVF-ZONE',400);
  if r ->> 'statut' <> 'reference_administrative_seule' then
    raise exception 'Deux comparables ne doivent pas produire une estimation de marché : %', r;
  end if;
end$$;

select set_config('request.jwt.claims', '{"app_role":"comptable","sub":"u-saisie"}', true);
insert into public.pi_observations_marche_foncier(id,data) values
('TEST-ONVF-T3', jsonb_build_object('code_zone','TEST-ONVF-ZONE','nature_observation','transaction_actee','statut_verification','a_verifier','surface_m2',600,'prix_total_fcfa',21000000,'prix_m2_fcfa',35000,'date_observation',current_date::text,'source','acte test','justificatif','acte-test'));

select set_config('request.jwt.claims', '{"app_role":"manager","sub":"u-valide"}', true);
update public.pi_observations_marche_foncier set data = data || '{"statut_verification":"verifie"}' where id = 'TEST-ONVF-T3';

do $$
declare r jsonb;
begin
  r := public.fc_valeur_fonciere_zone('TEST-ONVF-ZONE',400);
  if r ->> 'statut' <> 'estimation_marche_indicative' or (r ->> 'echantillon')::int <> 3 then
    raise exception 'Trois transactions vérifiées doivent activer la méthode des comparables : %', r;
  end if;
  if (r ->> 'valeur_totale_centrale_fcfa')::numeric <= 0 then
    raise exception 'La valeur totale centrale doit être positive : %', r;
  end if;
end$$;

insert into public.pi_evaluations_foncieres(id,data) values
('TEST-ONVF-EVAL', jsonb_build_object('parcelle_id','TEST-PARCELLE','date_evaluation',current_date::text,'methode','reference_administrative','reference_id','TEST-ONVF-DGI','version_moteur','test-1','surface_m2',400,'resultat',jsonb_build_object('valeur_totale_fcfa',10000000)));

do $$
declare bloque boolean := false;
begin
  begin
    update public.pi_evaluations_foncieres set data = '{}'::jsonb where id = 'TEST-ONVF-EVAL';
  exception when insufficient_privilege then
    bloque := true;
  end;
  if not bloque then raise exception 'Une évaluation existante doit être immuable'; end if;
end$$;

reset role;
rollback;
