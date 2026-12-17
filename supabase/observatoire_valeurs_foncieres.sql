-- MENKO — Observatoire national des valeurs foncières (ONVF)
-- Dépendances : pi_foncier_touch() (foncier_connect.sql), app_role dans le JWT.
-- Migration additive : ne modifie ni ne supprime les tables foncières existantes.
-- Appliquer sur le projet Supabase MENKO après revue et recette.

begin;

-- 1. Référentiel administratif et de marché par zone, version et période.
create table if not exists public.pi_referentiel_valeurs_foncieres (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  scope_id text
);
alter table public.pi_referentiel_valeurs_foncieres enable row level security;
alter table public.pi_referentiel_valeurs_foncieres force row level security;
revoke all on table public.pi_referentiel_valeurs_foncieres from public, anon;
drop policy if exists pi_rvf_staff on public.pi_referentiel_valeurs_foncieres;
create policy pi_rvf_staff on public.pi_referentiel_valeurs_foncieres
  for all to authenticated
  using ((auth.jwt() ->> 'app_role') is not null)
  with check ((auth.jwt() ->> 'app_role') is not null);
revoke all on table public.pi_referentiel_valeurs_foncieres from authenticated;
grant select, insert, update, delete on table public.pi_referentiel_valeurs_foncieres to authenticated;
drop trigger if exists pi_rvf_touch on public.pi_referentiel_valeurs_foncieres;
create trigger pi_rvf_touch before update on public.pi_referentiel_valeurs_foncieres
  for each row execute function public.pi_foncier_touch();

alter table public.pi_referentiel_valeurs_foncieres
  drop constraint if exists pi_rvf_data_chk;
alter table public.pi_referentiel_valeurs_foncieres
  add constraint pi_rvf_data_chk check (
    length(trim(coalesce(data ->> 'nom_zone',''))) > 0
    and coalesce(data ->> 'nature_zone','') in ('urbaine','periurbaine','rurale','agricole','industrielle','autre')
    and coalesce(data ->> 'statut','') in ('brouillon','a_verifier','verifie','publie','expire')
    and coalesce(data ->> 'unite','m2') in ('m2','ha')
    and (data ->> 'valeur_dgi_m2' is null or (data ->> 'valeur_dgi_m2')::numeric >= 0)
    and (data ->> 'valeur_marche_basse_m2' is null or (data ->> 'valeur_marche_basse_m2')::numeric >= 0)
    and (data ->> 'valeur_marche_mediane_m2' is null or (data ->> 'valeur_marche_mediane_m2')::numeric >= 0)
    and (data ->> 'valeur_marche_haute_m2' is null or (data ->> 'valeur_marche_haute_m2')::numeric >= 0)
  );
create index if not exists pi_rvf_zone on public.pi_referentiel_valeurs_foncieres
  ((lower(data ->> 'nom_zone')), (data ->> 'nature_zone'));
create index if not exists pi_rvf_geo on public.pi_referentiel_valeurs_foncieres
  ((data ->> 'district'), (data ->> 'region'), (data ->> 'commune'), (data ->> 'localite'));
create index if not exists pi_rvf_statut_periode on public.pi_referentiel_valeurs_foncieres
  ((data ->> 'statut'), (data ->> 'date_debut'), (data ->> 'date_fin'));
create unique index if not exists pi_rvf_source_version_unique
  on public.pi_referentiel_valeurs_foncieres
  ((coalesce(data ->> 'code_zone', lower(data ->> 'nom_zone'))),
   (data ->> 'source_code'), (data ->> 'version_source'))
  where coalesce(data ->> 'source_code','') <> '';

-- 2. Observations de marché : ventes réellement constatées ou offres séparées.
create table if not exists public.pi_observations_marche_foncier (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  scope_id text
);
alter table public.pi_observations_marche_foncier enable row level security;
alter table public.pi_observations_marche_foncier force row level security;
revoke all on table public.pi_observations_marche_foncier from public, anon;
drop policy if exists pi_omf_staff on public.pi_observations_marche_foncier;
create policy pi_omf_staff on public.pi_observations_marche_foncier
  for all to authenticated
  using ((auth.jwt() ->> 'app_role') is not null)
  with check ((auth.jwt() ->> 'app_role') is not null);
revoke all on table public.pi_observations_marche_foncier from authenticated;
grant select, insert, update, delete on table public.pi_observations_marche_foncier to authenticated;
drop trigger if exists pi_omf_touch on public.pi_observations_marche_foncier;
create trigger pi_omf_touch before update on public.pi_observations_marche_foncier
  for each row execute function public.pi_foncier_touch();

alter table public.pi_observations_marche_foncier
  drop constraint if exists pi_omf_data_chk;
alter table public.pi_observations_marche_foncier
  add constraint pi_omf_data_chk check (
    coalesce(data ->> 'nature_observation','') in ('transaction_actee','offre_annoncee','expertise','adjudication')
    and length(trim(coalesce(data ->> 'code_zone',''))) > 0
    and coalesce(data ->> 'statut_verification','') in ('a_verifier','verifie','rejete')
    and coalesce(data ->> 'surface_m2','') <> '' and (data ->> 'surface_m2')::numeric > 0
    and coalesce(data ->> 'prix_total_fcfa','') <> '' and (data ->> 'prix_total_fcfa')::numeric > 0
    and coalesce(data ->> 'prix_m2_fcfa','') <> '' and (data ->> 'prix_m2_fcfa')::numeric > 0
    and coalesce(data ->> 'date_observation','') ~ '^\\d{4}-\\d{2}-\\d{2}$'
  );
create index if not exists pi_omf_zone_date on public.pi_observations_marche_foncier
  ((data ->> 'code_zone'), (data ->> 'date_observation') desc);
create index if not exists pi_omf_qualite on public.pi_observations_marche_foncier
  ((data ->> 'nature_observation'), (data ->> 'statut_verification'));

-- 3. Rapports d'évaluation : instantanés traçables, non modifiables après création.
create table if not exists public.pi_evaluations_foncieres (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  scope_id text
);
alter table public.pi_evaluations_foncieres enable row level security;
alter table public.pi_evaluations_foncieres force row level security;
revoke all on table public.pi_evaluations_foncieres from public, anon;
drop policy if exists pi_ef_staff_select on public.pi_evaluations_foncieres;
drop policy if exists pi_ef_staff_insert on public.pi_evaluations_foncieres;
create policy pi_ef_staff_select on public.pi_evaluations_foncieres
  for select to authenticated using ((auth.jwt() ->> 'app_role') is not null);
create policy pi_ef_staff_insert on public.pi_evaluations_foncieres
  for insert to authenticated with check ((auth.jwt() ->> 'app_role') is not null);
revoke all on table public.pi_evaluations_foncieres from authenticated;
grant select, insert on table public.pi_evaluations_foncieres to authenticated;
create index if not exists pi_ef_parcelle_date on public.pi_evaluations_foncieres
  ((data ->> 'parcelle_id'), updated_at desc);

create or replace function public.pi_ef_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Une évaluation foncière est un instantané : % interdit. Créer une nouvelle version.', tg_op
    using errcode = '42501';
end$$;
drop trigger if exists pi_ef_immutable on public.pi_evaluations_foncieres;
create trigger pi_ef_immutable before update or delete on public.pi_evaluations_foncieres
  for each row execute function public.pi_ef_immutable();

-- 4. Moteur de calcul de référence : ne confond jamais barème fiscal et prix de marché.
-- Une médiane de marché n'est publiée que si >= 3 transactions actées, vérifiées,
-- dans la même zone, sur les 24 derniers mois. Les offres et expertises sont exclues.
create or replace function public.fc_valeur_fonciere_zone(p_code_zone text, p_surface_m2 numeric)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, pg_temp
as $$
declare
  v_n integer := 0;
  v_p25 numeric;
  v_mediane numeric;
  v_p75 numeric;
  v_dgi numeric;
  v_ref jsonb;
  v_min_date date := current_date - interval '24 months';
begin
  if coalesce(auth.jwt() ->> 'app_role','') = '' then
    return jsonb_build_object('erreur','acces_personnel_requis');
  end if;
  if coalesce(trim(p_code_zone),'') = '' or p_surface_m2 is null or p_surface_m2 <= 0 then
    return jsonb_build_object('erreur','parametres_invalides');
  end if;

  select count(*),
         percentile_cont(0.25) within group (order by (data ->> 'prix_m2_fcfa')::numeric),
         percentile_cont(0.50) within group (order by (data ->> 'prix_m2_fcfa')::numeric),
         percentile_cont(0.75) within group (order by (data ->> 'prix_m2_fcfa')::numeric)
    into v_n, v_p25, v_mediane, v_p75
    from public.pi_observations_marche_foncier
   where data ->> 'code_zone' = p_code_zone
     and data ->> 'nature_observation' = 'transaction_actee'
     and data ->> 'statut_verification' = 'verifie'
     and (data ->> 'date_observation')::date >= v_min_date
     and (data ->> 'date_observation')::date <= current_date;

  if v_n >= 3 then
    return jsonb_build_object(
      'statut','estimation_marche_indicative',
      'methode','comparables_transactions_verifiees',
      'echantillon',v_n,
      'periode_mois',24,
      'prix_m2_bas',round(v_p25),
      'prix_m2_central',round(v_mediane),
      'prix_m2_haut',round(v_p75),
      'valeur_totale_centrale_fcfa',round(v_mediane * p_surface_m2),
      'surface_m2',p_surface_m2,
      'avertissement','Estimation indicative, à confirmer par expertise selon les caractéristiques propres de la parcelle.'
    );
  end if;

  select data into v_ref
    from public.pi_referentiel_valeurs_foncieres
   where coalesce(data ->> 'code_zone', '') = p_code_zone
     and data ->> 'statut' = 'publie'
     and data ->> 'nature_zone' in ('urbaine','periurbaine')
     and coalesce(data ->> 'date_debut','1900-01-01') <= current_date::text
     and coalesce(data ->> 'date_fin','2999-12-31') >= current_date::text
     and coalesce(data ->> 'valeur_dgi_m2','') <> ''
   order by coalesce(data ->> 'date_debut','1900-01-01') desc
   limit 1;
  if v_ref is not null then
    v_dgi := (v_ref ->> 'valeur_dgi_m2')::numeric;
    return jsonb_build_object(
      'statut','reference_administrative_seule',
      'methode','bareme_dgi_minimum',
      'source',v_ref ->> 'source',
      'version',v_ref ->> 'version_source',
      'date_source',v_ref ->> 'date_source',
      'prix_m2_reference_fcfa',v_dgi,
      'valeur_totale_reference_fcfa',round(v_dgi * p_surface_m2),
      'surface_m2',p_surface_m2,
      'echantillon_transactions',v_n,
      'avertissement','Ce montant est une référence administrative, pas une valeur vénale ni un prix de vente.'
    );
  end if;

  return jsonb_build_object(
    'statut','donnees_insuffisantes',
    'methode','aucune',
    'echantillon_transactions',v_n,
    'surface_m2',p_surface_m2,
    'avertissement','Aucune valeur ne peut être calculée sans référence vérifiée ou comparables suffisants. Ne pas extrapoler un barème urbain aux terrains ruraux.'
  );
end
$$;
revoke all on function public.fc_valeur_fonciere_zone(text,numeric) from public, anon;
grant execute on function public.fc_valeur_fonciere_zone(text,numeric) to authenticated;

-- 5. Realtime : l'ERP peut suivre les mises à jour du référentiel.
do $$
begin
  begin alter publication supabase_realtime add table public.pi_referentiel_valeurs_foncieres;
  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.pi_observations_marche_foncier;
  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.pi_evaluations_foncieres;
  exception when duplicate_object then null; end;
end$$;

commit;

-- Recette après application :
-- 1) Les trois tables ont RLS + FORCE RLS ; aucun droit anon/public.
-- 2) Un JWT sans app_role ne peut ni lire les tables ni exécuter fc_valeur_fonciere_zone.
-- 3) 0 à 2 transactions vérifiées => jamais d'estimation de marché.
-- 4) >= 3 transactions vérifiées récentes => médiane + P25/P75.
-- 5) Sans comparables, le DGI n'est rendu que comme référence administrative urbaine/périurbaine.
-- 6) Une évaluation créée ne peut pas être modifiée/supprimée ; correction = nouvel instantané.
