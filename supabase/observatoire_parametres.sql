-- ═══════════════════════════════════════════════════════════════════════════
-- ONVF — seuil de comparables VERSIONNÉ.   NON APPLIQUÉ
-- Ordre : … → observatoire_correctifs.sql → observatoire_pont_erp.sql → CE FICHIER. Additif et rejouable.
-- Le seuil de publication d'une estimation de marché n'est plus codé en dur : c'est un paramètre décidé par le comité technique,
-- versionné, jamais modifié ni supprimé (correction = nouvelle version avec motif et référence de décision).
--   min_observations : nombre minimal de transactions vérifiées retenues (3 à 50)
--   periode_mois     : ancienneté maximale des transactions (6 à 60)
--   ecart_max_pct    : écart maximal à la médiane brute, en % (5 à 100) ; absent = aucun filtre
-- Version 1 = valeurs en vigueur avant ce fichier (3 transactions, 24 mois, aucun filtre) : PROVISOIRE. Le cahier des charges vise 5 / 24 mois / ±15 % :
--   à publier en version 2 par un validateur, sur décision du comité (référence obligatoire).
-- Chaque estimation renvoie les paramètres utilisés (« parametres ») : calcul rejouable et opposable.
-- Droits : lecture = droit de lecture foncier ; création = rôle validateur (manager, admin) ; aucune modification, aucune suppression.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

create table if not exists public.pi_parametres_onvf (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  scope_id text
);
alter table public.pi_parametres_onvf enable row level security;
alter table public.pi_parametres_onvf force row level security;
revoke all on table public.pi_parametres_onvf from anon, public, authenticated;
grant select, insert on table public.pi_parametres_onvf to authenticated;
create unique index if not exists pi_parametres_onvf_version on public.pi_parametres_onvf ((data ->> 'code'), ((data ->> 'version')::int));

alter table public.pi_parametres_onvf drop constraint if exists pi_parametres_onvf_chk;
alter table public.pi_parametres_onvf add constraint pi_parametres_onvf_chk check (
  data ->> 'code' = 'seuil_comparables'
  and coalesce(data ->> 'version', '') ~ '^[1-9]\d*$'
  and coalesce(data ->> 'min_observations', '') ~ '^\d+$' and (data ->> 'min_observations')::int between 3 and 50
  and coalesce(data ->> 'periode_mois', '') ~ '^\d+$' and (data ->> 'periode_mois')::int between 6 and 60
  and (coalesce(data ->> 'ecart_max_pct', '') = '' or ((data ->> 'ecart_max_pct') ~ '^\d+(\.\d+)?$' and (data ->> 'ecart_max_pct')::numeric between 5 and 100))
  and coalesce(data ->> 'date_effet', '') ~ '^\d{4}-\d{2}-\d{2}$'
  and length(trim(coalesce(data ->> 'motif', ''))) > 0
);

drop policy if exists pi_parametres_onvf_lecture on public.pi_parametres_onvf;
create policy pi_parametres_onvf_lecture on public.pi_parametres_onvf for select to authenticated using (public.foncier_acces('lecture'));
drop policy if exists pi_parametres_onvf_ecriture on public.pi_parametres_onvf;
create policy pi_parametres_onvf_ecriture on public.pi_parametres_onvf for insert to authenticated with check (public.observatoire_valideur());

-- Garde : version = précédente + 1 (posée par le serveur), date d'effet jamais antérieure à aujourd'hui ni à la version précédente,
-- décision du comité obligatoire (hors amorçage SQL), auteur posé par le serveur, aucune modification, aucune suppression.
create or replace function public.pi_parametres_onvf_garde() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare prec jsonb; me text := public.observatoire_identite(); jeton boolean := nullif(auth.jwt() ->> 'app_role', '') is not null;
begin
  if TG_OP <> 'INSERT' then raise exception 'Paramètre versionné : aucune modification ni suppression, publier une nouvelle version' using errcode = '23514'; end if;
  perform pg_advisory_xact_lock(hashtext('pi_parametres_onvf'));
  select data into prec from public.pi_parametres_onvf where data ->> 'code' = new.data ->> 'code' order by (data ->> 'version')::int desc limit 1;
  if jeton then
    if me is null then raise exception 'Identité du jeton requise (sub ou email)' using errcode = '42501'; end if;
    if length(trim(coalesce(new.data ->> 'reference_decision', ''))) = 0 then raise exception 'Référence de la décision du comité obligatoire' using errcode = '23514'; end if;
    if (new.data ->> 'date_effet')::date < current_date then raise exception 'Date d''effet antérieure à aujourd''hui : pas de rétroactivité' using errcode = '23514'; end if;
    if prec is not null and (new.data ->> 'date_effet')::date < (prec ->> 'date_effet')::date then raise exception 'Date d''effet antérieure à la version précédente' using errcode = '23514'; end if;
  end if;
  new.data := (new.data - 'version' - 'cree_par' - 'cree_le')
    || jsonb_build_object('version', coalesce((prec ->> 'version')::int, 0) + 1, 'cree_par', coalesce(me, 'systeme:' || current_user), 'cree_le', to_char(now(), 'YYYY-MM-DD'));
  return new;
end $$;
drop trigger if exists pi_parametres_onvf_garde on public.pi_parametres_onvf;
create trigger pi_parametres_onvf_garde before insert or update or delete on public.pi_parametres_onvf
  for each row execute function public.pi_parametres_onvf_garde();

-- Amorçage : version 1 provisoire = comportement antérieur (une seule fois).
insert into public.pi_parametres_onvf(id, data)
select 'seuil_comparables_v1', jsonb_build_object('code', 'seuil_comparables', 'min_observations', 3, 'periode_mois', 24, 'date_effet', '2000-01-01',
  'motif', 'Version provisoire = valeurs codées avant le versionnement ; à remplacer sur décision du comité technique.', 'reference_decision', 'provisoire')
where not exists (select 1 from public.pi_parametres_onvf where data ->> 'code' = 'seuil_comparables');

-- Paramètre en vigueur à une date (défaut : aujourd'hui) ; repli sûr si la table est vide.
create or replace function public.onvf_parametres_comparables(p_date date default current_date) returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select coalesce(
    (select jsonb_build_object('version', (data ->> 'version')::int, 'min_observations', (data ->> 'min_observations')::int, 'periode_mois', (data ->> 'periode_mois')::int,
            'ecart_max_pct', nullif(data ->> 'ecart_max_pct', '')::numeric, 'date_effet', data ->> 'date_effet', 'reference_decision', data ->> 'reference_decision')
       from public.pi_parametres_onvf where data ->> 'code' = 'seuil_comparables' and (data ->> 'date_effet')::date <= p_date
      order by (data ->> 'version')::int desc limit 1),
    jsonb_build_object('version', 0, 'min_observations', 5, 'periode_mois', 24, 'ecart_max_pct', null, 'date_effet', null, 'reference_decision', 'repli'))
$$;
revoke all on function public.onvf_parametres_comparables(date) from public, anon;
grant execute on function public.onvf_parametres_comparables(date) to authenticated;

-- Estimation : mêmes règles que observatoire_valeurs_foncieres.sql, seuil / période / filtre lus dans le paramètre en vigueur.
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
begin
  if coalesce(auth.jwt() ->> 'app_role','') = '' then
    return jsonb_build_object('erreur','acces_personnel_requis');
  end if;
  if coalesce(trim(p_code_zone),'') = '' or p_surface_m2 is null or p_surface_m2 <= 0 then
    return jsonb_build_object('erreur','parametres_invalides');
  end if;

  v_min_date := (current_date - make_interval(months => v_mois))::date;
  -- Comparables : transactions actées vérifiées de la zone dans la période du paramètre en vigueur.
  -- Filtre d'écart (si le paramètre est défini) : on écarte ce qui s'éloigne de plus de ecart_max_pct de la médiane brute.
  with obs as (
    select (data ->> 'prix_m2_fcfa')::numeric as p
      from public.pi_observations_marche_foncier
     where data ->> 'code_zone' = p_code_zone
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

  if v_n >= v_seuil then
    return jsonb_build_object(
      'statut','estimation_marche_indicative',
      'methode','comparables_transactions_verifiees',
      'echantillon',v_n,
      'ecartes',v_total - v_n,
      'periode_mois',v_mois,
      'parametres',v_par,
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
revoke all on function public.fc_valeur_fonciere_zone(text,numeric) from public, anon;
grant execute on function public.fc_valeur_fonciere_zone(text,numeric) to authenticated;

commit;

-- RETOUR ARRIÈRE : réexécuter la définition de fc_valeur_fonciere_zone de observatoire_valeurs_foncieres.sql, puis
--   drop function public.onvf_parametres_comparables(date); drop table public.pi_parametres_onvf; drop function public.pi_parametres_onvf_garde();
