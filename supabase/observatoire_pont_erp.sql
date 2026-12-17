-- ═══════════════════════════════════════════════════════════════════════════
-- ONVF → ERP : pont lecture seule entre le référentiel national et le barème de l'ERP.   NON APPLIQUÉ
-- Ordre : foncier_garde_serveur.sql → observatoire_valeurs_foncieres.sql → observatoire_correctifs.sql → CE FICHIER.
-- Principe : le référentiel national PROPOSE, l'ERP DÉCIDE. Aucune écriture dans pi_valeurs_venales_fonciers côté serveur :
--   l'ERP lit cette fonction, affiche l'écart, et le personnel crée lui-même une nouvelle version (motif tracé, sync normale).
-- Périmètre : barème administratif (valeur_dgi_m2) des versions PUBLIÉES, unité m². Les valeurs de marché (comparables) ne passent jamais ici :
--   elles ne sont pas une valeur vénale d'État (cinq types de valeur distincts, jamais fusionnés).
-- Sortie : { lignes: [{onvf_id, commune, zone, annee, valeur_m2, source, reference, version_source, date_effet}], exclus: [{onvf_id, motif}] }
--   reference = 'ONVF:<id>:<version_source>' : trace et clé d'idempotence côté ERP.
-- Sécurité : security invoker (RLS du référentiel + droit de lecture foncier) ; aucun accès anon.
-- ═══════════════════════════════════════════════════════════════════════════
create or replace function public.onvf_bareme_pour_erp(p_annee integer default null)
returns jsonb
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_lignes jsonb := '[]'::jsonb;
  v_exclus jsonb := '[]'::jsonb;
  r record;
  y integer;
  d0 date; d1 date; a0 integer; a1 integer;
begin
  if nullif(auth.jwt() ->> 'app_role', '') is null or not public.foncier_acces('lecture') then
    return jsonb_build_object('erreur', 'acces_personnel_requis');
  end if;
  if p_annee is not null and (p_annee < 1990 or p_annee > 2099) then
    return jsonb_build_object('erreur', 'annee_invalide');
  end if;
  for r in
    select id, data from public.pi_referentiel_valeurs_foncieres
     where data ->> 'statut' = 'publie' and coalesce(data ->> 'valeur_dgi_m2', '') <> ''
     order by id
  loop
    if coalesce(r.data ->> 'unite', 'm2') <> 'm2' then
      v_exclus := v_exclus || jsonb_build_object('onvf_id', r.id, 'motif', 'unite_non_m2'); continue;
    end if;
    if length(trim(coalesce(r.data ->> 'commune', ''))) = 0 then
      v_exclus := v_exclus || jsonb_build_object('onvf_id', r.id, 'motif', 'commune_absente'); continue;
    end if;
    if (r.data ->> 'valeur_dgi_m2')::numeric <= 0 then
      v_exclus := v_exclus || jsonb_build_object('onvf_id', r.id, 'motif', 'valeur_nulle'); continue;
    end if;
    if coalesce(r.data ->> 'date_debut', '') !~ '^\d{4}-\d{2}-\d{2}$' then
      v_exclus := v_exclus || jsonb_build_object('onvf_id', r.id, 'motif', 'date_debut_absente'); continue;
    end if;
    d0 := (r.data ->> 'date_debut')::date;
    d1 := case when coalesce(r.data ->> 'date_fin', '') ~ '^\d{4}-\d{2}-\d{2}$' then (r.data ->> 'date_fin')::date else current_date end;
    a0 := extract(year from d0)::int; a1 := least(extract(year from d1)::int, a0 + 9);
    for y in a0 .. a1 loop
      continue when p_annee is not null and y <> p_annee;
      v_lignes := v_lignes || jsonb_build_object(
        'onvf_id', r.id, 'commune', trim(r.data ->> 'commune'), 'zone', trim(r.data ->> 'nom_zone'), 'annee', y,
        'valeur_m2', (r.data ->> 'valeur_dgi_m2')::numeric,
        'source', coalesce(nullif(trim(r.data ->> 'source'), ''), 'Référentiel national ONVF'),
        'reference', 'ONVF:' || r.id || ':' || coalesce(r.data ->> 'version_source', ''),
        'version_source', coalesce(r.data ->> 'version_source', ''),
        'date_effet', case when y = a0 then d0::text else y || '-01-01' end);
    end loop;
  end loop;
  return jsonb_build_object('lignes', v_lignes, 'exclus', v_exclus);
end $$;
revoke all on function public.onvf_bareme_pour_erp(integer) from public, anon;
grant execute on function public.onvf_bareme_pour_erp(integer) to authenticated;

-- RETOUR ARRIÈRE :  drop function public.onvf_bareme_pour_erp(integer);
