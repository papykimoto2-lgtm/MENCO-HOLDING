-- ═══════════════════════════════════════════════════════════════════════════
-- ONVF — tableau de bord de l'observatoire.   NON APPLIQUÉ
-- Ordre : … → observatoire_parametres.sql → observatoire_repli_zone.sql → CE FICHIER. Additif, lecture seule, rejouable.
-- Une seule fonction (un seul appel réseau, agrégats calculés dans PostgreSQL, aucune limite de 300 lignes côté client) :
--   referentiel  : total, répartition par statut, zones et communes publiées, barèmes qui expirent sous 90 jours, barèmes périmés non expirés
--   observations : total, répartition par statut, transactions retenues sur la période du seuil en vigueur, vérifiées devenues trop anciennes
--   zones        : par zone, comparables retenus / seuil, présence d'une référence DGI publiée, état (pret, partiel, aucun) ; 200 zones au plus
--   parametres   : seuil en vigueur ; alertes : liste priorisée (critique, attention, info)
-- Mêmes filtres que fc_valeur_fonciere_zone (transactions actées vérifiées, période du seuil) ; le filtre d'écart n'est pas appliqué ici.
-- Sécurité : security invoker (RLS des tables) + droit de lecture foncier ; aucun accès anon ; aucune donnée personnelle.
-- ═══════════════════════════════════════════════════════════════════════════
create or replace function public.onvf_tableau_de_bord()
returns jsonb
language plpgsql stable security invoker set search_path = public, pg_temp as $$
declare
  v_par jsonb := public.onvf_parametres_comparables();
  v_seuil integer := (v_par ->> 'min_observations')::int;
  v_mois integer := (v_par ->> 'periode_mois')::int;
  v_min date := (current_date - make_interval(months => (v_par ->> 'periode_mois')::int))::date;
  v_ref jsonb; v_obs jsonb; v_zones jsonb; v_al jsonb := '[]'::jsonb;
  v_pub integer; v_exp90 integer; v_perime integer; v_attente_pub integer; v_attente_ver integer; v_obs_av integer;
  v_pretes integer; v_partielles integer; v_vides integer; v_sans_rien integer; v_total_zones integer;
begin
  if public.app_role() is null or not public.foncier_acces('lecture') then
    return jsonb_build_object('erreur', 'acces_personnel_requis');
  end if;

  select jsonb_build_object(
      'total', (select count(*) from public.pi_referentiel_valeurs_foncieres),
      'par_statut', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (select coalesce(data ->> 'statut', '?') s, count(*) n from public.pi_referentiel_valeurs_foncieres group by 1) x),
      'zones_publiees', (select count(distinct data ->> 'code_zone') from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie'),
      'communes_publiees', (select count(distinct lower(trim(data ->> 'commune'))) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie' and length(trim(coalesce(data ->> 'commune', ''))) > 0)),
    (select count(*) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie'),
    (select count(*) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie' and coalesce(data ->> 'date_fin', '') ~ '^\d{4}-\d{2}-\d{2}$' and (data ->> 'date_fin')::date between current_date and current_date + 90),
    (select count(*) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie' and coalesce(data ->> 'date_fin', '') ~ '^\d{4}-\d{2}-\d{2}$' and (data ->> 'date_fin')::date < current_date),
    (select count(*) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'verifie'),
    (select count(*) from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'a_verifier')
  into v_ref, v_pub, v_exp90, v_perime, v_attente_pub, v_attente_ver;

  select (select count(*) from public.pi_observations_marche_foncier where data ->> 'statut_verification' = 'a_verifier') into v_obs_av;
  select jsonb_build_object(
      'total', (select count(*) from public.pi_observations_marche_foncier),
      'par_statut', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (select coalesce(data ->> 'statut_verification', '?') s, count(*) n from public.pi_observations_marche_foncier group by 1) x),
      'transactions_retenues', (select count(*) from public.pi_observations_marche_foncier where data ->> 'nature_observation' = 'transaction_actee' and data ->> 'statut_verification' = 'verifie'
          and (data ->> 'date_observation')::date >= v_min and (data ->> 'date_observation')::date <= current_date),
      'verifiees_trop_anciennes', (select count(*) from public.pi_observations_marche_foncier where data ->> 'statut_verification' = 'verifie' and (data ->> 'date_observation')::date < v_min))
  into v_obs;

  with refz as (
    select distinct on (data ->> 'code_zone') data ->> 'code_zone' as code, data ->> 'nom_zone' as nom, data ->> 'commune' as commune
      from public.pi_referentiel_valeurs_foncieres
     where data ->> 'statut' in ('verifie', 'publie', 'expire') and length(coalesce(data ->> 'code_zone', '')) > 0
     order by data ->> 'code_zone', coalesce(data ->> 'date_debut', '') desc, id desc),
  pub as (select distinct data ->> 'code_zone' as code from public.pi_referentiel_valeurs_foncieres where data ->> 'statut' = 'publie' and coalesce(data ->> 'valeur_dgi_m2', '') <> ''),
  obsz as (
    select data ->> 'code_zone' as code, count(*) as n from public.pi_observations_marche_foncier
     where data ->> 'nature_observation' = 'transaction_actee' and data ->> 'statut_verification' = 'verifie'
       and (data ->> 'date_observation')::date >= v_min and (data ->> 'date_observation')::date <= current_date and length(coalesce(data ->> 'code_zone', '')) > 0
     group by 1),
  tout as (select code from refz union select code from obsz),
  z as (
    select t.code, r.nom, r.commune, coalesce(o.n, 0)::int as n, (p.code is not null) as reference_dgi,
           case when coalesce(o.n, 0) >= v_seuil then 'pret' when coalesce(o.n, 0) > 0 then 'partiel' else 'aucun' end as etat
      from tout t left join refz r on r.code = t.code left join obsz o on o.code = t.code left join pub p on p.code = t.code)
  select (select count(*) from z), count(*) filter (where etat = 'pret'), count(*) filter (where etat = 'partiel'), count(*) filter (where etat = 'aucun'),
         count(*) filter (where etat <> 'pret' and not reference_dgi),
         coalesce((select jsonb_agg(jsonb_build_object('code_zone', code, 'nom_zone', nom, 'commune', commune, 'comparables', n, 'manque', greatest(v_seuil - n, 0), 'reference_dgi', reference_dgi, 'etat', etat)
                   order by case etat when 'partiel' then 0 when 'aucun' then 1 else 2 end, greatest(v_seuil - n, 0), code)
                    from (select * from z order by case etat when 'partiel' then 0 when 'aucun' then 1 else 2 end, greatest(v_seuil - n, 0), code limit 200) l), '[]'::jsonb)
    into v_total_zones, v_pretes, v_partielles, v_vides, v_sans_rien, v_zones from z;

  if v_perime > 0 then v_al := v_al || jsonb_build_object('code', 'bareme_perime', 'niveau', 'critique', 'n', v_perime, 'message', 'Barème publié dont la date de fin est dépassée : publier la nouvelle version ou l''expirer avec motif.'); end if;
  if v_exp90 > 0 then v_al := v_al || jsonb_build_object('code', 'bareme_expire_90j', 'niveau', 'attention', 'n', v_exp90, 'message', 'Barème qui expire sous 90 jours : préparer la version suivante.'); end if;
  if v_attente_pub > 0 then v_al := v_al || jsonb_build_object('code', 'bareme_a_publier', 'niveau', 'attention', 'n', v_attente_pub, 'message', 'Barème vérifié en attente de publication.'); end if;
  if v_attente_ver > 0 then v_al := v_al || jsonb_build_object('code', 'bareme_a_verifier', 'niveau', 'attention', 'n', v_attente_ver, 'message', 'Barème soumis en attente de vérification.'); end if;
  if v_obs_av > 0 then v_al := v_al || jsonb_build_object('code', 'observation_a_verifier', 'niveau', 'attention', 'n', v_obs_av, 'message', 'Observation de marché en attente de vérification.'); end if;
  if v_pub = 0 then v_al := v_al || jsonb_build_object('code', 'referentiel_vide', 'niveau', 'info', 'n', 0, 'message', 'Aucun barème publié : le pont vers l''ERP est vide.'); end if;
  if v_sans_rien > 0 then v_al := v_al || jsonb_build_object('code', 'zones_sans_donnees', 'niveau', 'info', 'n', v_sans_rien, 'message', 'Zones sans référence DGI publiée ni comparables suffisants : aucune estimation possible.'); end if;
  if coalesce(v_par ->> 'reference_decision', '') in ('provisoire', 'repli') then v_al := v_al || jsonb_build_object('code', 'seuil_provisoire', 'niveau', 'info', 'n', 1, 'message', 'Seuil de comparables provisoire : à remplacer sur décision du comité.'); end if;

  return jsonb_build_object('genere_le', to_char(now(), 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'referentiel', v_ref || jsonb_build_object('publies', v_pub, 'expirent_90j', v_exp90, 'perimes', v_perime, 'en_attente_publication', v_attente_pub, 'en_attente_verification', v_attente_ver),
    'observations', v_obs || jsonb_build_object('a_verifier', v_obs_av, 'periode_mois', v_mois), 'parametres', v_par,
    'zones_resume', jsonb_build_object('total', v_total_zones, 'pretes', v_pretes, 'partielles', v_partielles, 'sans_comparables', v_vides, 'sans_donnees', v_sans_rien, 'seuil', v_seuil, 'tronque', v_total_zones > 200),
    'zones', v_zones, 'alertes', v_al);
end $$;
revoke all on function public.onvf_tableau_de_bord() from public, anon;
grant execute on function public.onvf_tableau_de_bord() to authenticated;

-- RETOUR ARRIÈRE :  drop function public.onvf_tableau_de_bord();
