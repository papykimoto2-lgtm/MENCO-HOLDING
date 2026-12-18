-- ═══════════════════════════════════════════════════════════════════════════
-- ONVF — repli hiérarchique de zone.   NON APPLIQUÉ
-- Ordre : … → observatoire_parametres.sql → CE FICHIER. Additif et rejouable.
-- Quand une zone n'a pas assez de comparables, l'estimation peut s'élargir niveau par niveau, du plus fin au plus large :
--   0 zone exacte · 1 même localité · 2 même commune · 3 même district.
-- Garde-fous : nature de zone IDENTIQUE à chaque niveau (jamais de comparables urbains pour un terrain rural), attribut géographique renseigné
--   (un champ vide ne rapproche rien), seuil/période/filtre d'écart inchangés, niveau le plus fin possible, niveau et nombre de zones renvoyés
--   dans « repli », avertissement renforcé. La référence DGI, elle, ne se replie jamais : barème de la zone exacte seulement.
-- Paramètre versionné repli_max_niveau (0 à 3, défaut 0 = aucun repli) : comportement inchangé tant que le comité n'a pas publié une version
--   qui l'active (avec référence de décision, comme pour le seuil).
-- Zones voisines : établies depuis le référentiel (version vérifiée, publiée ou expirée la plus récente de chaque code_zone).
-- ═══════════════════════════════════════════════════════════════════════════
begin;

alter table public.pi_parametres_onvf drop constraint if exists pi_parametres_onvf_chk;
alter table public.pi_parametres_onvf add constraint pi_parametres_onvf_chk check (
  data ->> 'code' = 'seuil_comparables'
  and coalesce(data ->> 'version', '') ~ '^[1-9]\d*$'
  and coalesce(data ->> 'min_observations', '') ~ '^\d+$' and (data ->> 'min_observations')::int between 3 and 50
  and coalesce(data ->> 'periode_mois', '') ~ '^\d+$' and (data ->> 'periode_mois')::int between 6 and 60
  and (coalesce(data ->> 'ecart_max_pct', '') = '' or ((data ->> 'ecart_max_pct') ~ '^\d+(\.\d+)?$' and (data ->> 'ecart_max_pct')::numeric between 5 and 100))
  and (coalesce(data ->> 'repli_max_niveau', '') = '' or (data ->> 'repli_max_niveau') ~ '^[0-3]$')
  and coalesce(data ->> 'date_effet', '') ~ '^\d{4}-\d{2}-\d{2}$'
  and length(trim(coalesce(data ->> 'motif', ''))) > 0
);

create or replace function public.onvf_parametres_comparables(p_date date default current_date) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(
    (select jsonb_build_object('version', (data ->> 'version')::int, 'min_observations', (data ->> 'min_observations')::int, 'periode_mois', (data ->> 'periode_mois')::int,
            'ecart_max_pct', nullif(data ->> 'ecart_max_pct', '')::numeric, 'repli_max_niveau', coalesce(nullif(data ->> 'repli_max_niveau', '')::int, 0),
            'date_effet', data ->> 'date_effet', 'reference_decision', data ->> 'reference_decision')
       from public.pi_parametres_onvf where data ->> 'code' = 'seuil_comparables' and (data ->> 'date_effet')::date <= p_date
      order by (data ->> 'version')::int desc limit 1),
    jsonb_build_object('version', 0, 'min_observations', 5, 'periode_mois', 24, 'ecart_max_pct', null, 'repli_max_niveau', 0, 'date_effet', null, 'reference_decision', 'repli'))
$$;

-- Codes de zone du niveau demandé (la zone exacte est toujours incluse, même absente du référentiel).
create or replace function public.onvf_zones_voisines(p_code_zone text, p_niveau integer) returns setof text
language plpgsql stable set search_path = public, pg_temp as $$
declare r jsonb;
begin
  return next p_code_zone;
  if coalesce(p_niveau, 0) <= 0 or p_niveau > 3 then return; end if;
  select data into r from public.pi_referentiel_valeurs_foncieres
   where data ->> 'code_zone' = p_code_zone and data ->> 'statut' in ('verifie', 'publie', 'expire')
   order by coalesce(data ->> 'date_debut', '') desc, id desc limit 1;
  if r is null or length(trim(coalesce(r ->> 'nature_zone', ''))) = 0 then return; end if;
  return query
    select distinct d.data ->> 'code_zone'
      from public.pi_referentiel_valeurs_foncieres d
     where d.data ->> 'statut' in ('verifie', 'publie', 'expire')
       and coalesce(d.data ->> 'code_zone', '') <> '' and d.data ->> 'code_zone' <> p_code_zone
       and d.data ->> 'nature_zone' = r ->> 'nature_zone'
       and (
         (p_niveau = 1 and length(trim(coalesce(r ->> 'localite', ''))) > 0 and length(trim(coalesce(r ->> 'commune', ''))) > 0
            and lower(trim(d.data ->> 'localite')) = lower(trim(r ->> 'localite')) and lower(trim(d.data ->> 'commune')) = lower(trim(r ->> 'commune')))
         or (p_niveau = 2 and length(trim(coalesce(r ->> 'commune', ''))) > 0 and lower(trim(d.data ->> 'commune')) = lower(trim(r ->> 'commune')))
         or (p_niveau = 3 and length(trim(coalesce(r ->> 'district', ''))) > 0 and lower(trim(d.data ->> 'district')) = lower(trim(r ->> 'district')))
       );
end $$;
revoke all on function public.onvf_zones_voisines(text, integer) from public, anon;
grant execute on function public.onvf_zones_voisines(text, integer) to authenticated;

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
  v_min_date date;
  v_par jsonb := public.onvf_parametres_comparables();
  v_seuil integer := (v_par ->> 'min_observations')::int;
  v_mois integer := (v_par ->> 'periode_mois')::int;
  v_ecart numeric := nullif(v_par ->> 'ecart_max_pct', '')::numeric;
  v_med0 numeric;
  v_total integer := 0;
  v_max_niv integer := coalesce((v_par ->> 'repli_max_niveau')::int, 0);
  v_niv integer := 0;
  v_niv_ok integer := 0;
  v_zones text[];
  v_nzones integer := 1;
begin
  if coalesce(auth.jwt() ->> 'app_role','') = '' then
    return jsonb_build_object('erreur','acces_personnel_requis');
  end if;
  if coalesce(trim(p_code_zone),'') = '' or p_surface_m2 is null or p_surface_m2 <= 0 then
    return jsonb_build_object('erreur','parametres_invalides');
  end if;

  v_min_date := (current_date - make_interval(months => v_mois))::date;
  -- Repli hiérarchique : on part de la zone exacte ; si les comparables retenus n'atteignent pas le seuil, on élargit niveau par niveau
  -- (1 localité, 2 commune, 3 district), jamais au-delà de repli_max_niveau (paramètre versionné, 0 = aucun repli), toujours à nature de zone identique.
  -- Dès que le seuil est atteint, on s'arrête : le niveau le plus fin disponible l'emporte.
  loop
    select coalesce(array_agg(z), array[p_code_zone]) into v_zones from public.onvf_zones_voisines(p_code_zone, v_niv) z;
    v_nzones := coalesce(array_length(v_zones, 1), 1);
    with obs as (
      select (data ->> 'prix_m2_fcfa')::numeric as p
        from public.pi_observations_marche_foncier
       where data ->> 'code_zone' = any(v_zones)
         and data ->> 'nature_observation' = 'transaction_actee'
         and data ->> 'statut_verification' = 'verifie'
         and (data ->> 'date_observation')::date >= v_min_date
         and (data ->> 'date_observation')::date <= current_date
    ), med as (select percentile_cont(0.5) within group (order by p) as m, count(*) as n from obs),
    ret as (select o.p from obs o, med where v_ecart is null or abs(o.p - med.m) <= med.m * v_ecart / 100)
    select (select n from med), (select m from med), count(*),
           percentile_cont(0.25) within group (order by p),
           percentile_cont(0.50) within group (order by p),
           percentile_cont(0.75) within group (order by p)
      into v_total, v_med0, v_n, v_p25, v_mediane, v_p75
      from ret;
    v_niv_ok := v_niv;
    exit when v_n >= v_seuil or v_niv >= v_max_niv;
    v_niv := v_niv + 1;
  end loop;

  if v_n >= v_seuil then
    return jsonb_build_object(
      'statut','estimation_marche_indicative',
      'methode','comparables_transactions_verifiees',
      'echantillon',v_n,
      'ecartes',v_total - v_n,
      'repli',jsonb_build_object('niveau',v_niv_ok,'libelle',(array['zone exacte','localité','commune','district'])[v_niv_ok + 1],'zones',v_nzones),
      'periode_mois',v_mois,
      'parametres',v_par,
      'prix_m2_bas',round(v_p25),
      'prix_m2_central',round(v_mediane),
      'prix_m2_haut',round(v_p75),
      'valeur_totale_centrale_fcfa',round(v_mediane * p_surface_m2),
      'surface_m2',p_surface_m2,
      'avertissement',case when v_niv_ok > 0 then 'Estimation élargie à ' || (array['zone exacte','la localité','la commune','le district'])[v_niv_ok + 1] || ' faute de comparables suffisants dans la zone : à confirmer par expertise.' else 'Estimation indicative, à confirmer par expertise selon les caractéristiques propres de la parcelle.' end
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
      'parametres',v_par,
      'avertissement','Ce montant est une référence administrative, pas une valeur vénale ni un prix de vente.'
    );
  end if;

  return jsonb_build_object(
    'statut','donnees_insuffisantes',
    'methode','aucune',
    'echantillon_transactions',v_n,
    'parametres',v_par,
    'surface_m2',p_surface_m2,
    'avertissement','Aucune valeur ne peut être calculée sans référence vérifiée ou comparables suffisants. Ne pas extrapoler un barème urbain aux terrains ruraux.'
  );
end
$$;
revoke all on function public.fc_valeur_fonciere_zone(text,numeric) from public, anon;
grant execute on function public.fc_valeur_fonciere_zone(text,numeric) to authenticated;

commit;

-- RETOUR ARRIÈRE : réexécuter les définitions de onvf_parametres_comparables et fc_valeur_fonciere_zone de observatoire_parametres.sql,
--   drop function public.onvf_zones_voisines(text, integer); remettre la contrainte pi_parametres_onvf_chk de observatoire_parametres.sql.
