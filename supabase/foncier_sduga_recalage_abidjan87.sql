-- ═══════════════════════════════════════════════════════════════════════════
-- SDUGA 2014 : recalage en base (Abidjan 1987 / UTM 30N) — corrige le décalage de ≈ 468 m.
-- EXÉCUTÉ le 30/11/2026 sur MENCO HOLDING (pxwgefdxgrskusjbzrxz) : 6 couches, 797 zones, 2 plans ; décalage moyen 468,6 m (468,5 à 468,8) ; 805 lignes sauvegardées ;
-- aucune catégorie ni correction modifiée (49 corrections conservées) ; 23 742 points avant et après. À exécuter sur tout autre projet qui a chargé le SDUGA avant le recalage.
--
-- CONTEXTE. Le DWG déclarait WGS 1984 / UTM 30N ; des mesures sur fond OpenStreetMap (30/11/2026 : 459,8 m et 532,2 m) montrent un dessin
-- établi en Abidjan 1987 / UTM 30N (EPSG:2041). Le fichier donnees/sduga-2014.json a été recalé (PR #296). Ce script applique la même correction
-- aux lignes DÉJÀ chargées, EN PLACE : identifiants, catégories, corrections et qualifications sont conservés (un rechargement les perdrait).
--
-- MÉTHODE (identique à la reprojection du fichier) : (lat, lon) lus comme WGS84 → UTM 30N (EPSG:32630) → mêmes mètres relus comme
-- Abidjan 1987 / UTM 30N (EPSG:2041, +towgs84 = -124.76, 53, 466.79) → WGS84. PostGIS 3.3 (schéma extensions). Précision ≈ 2 m. Arrondi à 6 décimales.
-- Vérifié le 30/11/2026 : PostGIS et pyproj donnent les mêmes valeurs à 6 décimales sur 4 points (écart attendu : 468,3 à 468,8 m).
--
-- PORTÉE : couches dont origine_donnees = 'sduga-2014:*' (6), leurs zones (794 ou 797), plans dont origine_donnees = 'sduga-2014:*' (2). Rien d'autre.
-- SÉCURITÉS : transaction unique (tout ou rien) ; comptes attendus contrôlés ; sauvegarde des lignes avant modification dans
-- public.zz_sauvegarde_sduga_recalage ; idempotent (marqueur recale_abidjan87 : un second passage ne fait rien) ; décalage moyen contrôlé
-- (460 à 475 m) avant validation.
-- ESSAI À BLANC du 30/11/2026 sur MENCO HOLDING (sans écriture) : 797 zones, 23 742 points, décalage 468,5 à 468,8 m (moyen 468,6), aucun contour ouvert ;
-- plans : 172 + 961 tracés, décalage moyen 468,6 m.
-- ATTENTION : recharger l'ERP sur chaque poste après le recalage, AVANT toute modification d'une zone : un poste qui réécrit une zone depuis
-- son stockage local avec d'anciennes coordonnées l'emporterait (« le plus récent gagne »).
-- ═══════════════════════════════════════════════════════════════════════════

create or replace function pg_temp.sduga_pt(lat double precision, lon double precision) returns double precision[]
language sql immutable as $$
  select array[round(extensions.st_y(g)::numeric, 6)::double precision, round(extensions.st_x(g)::numeric, 6)::double precision]
  from (select extensions.st_transform(extensions.st_setsrid(extensions.st_transform(extensions.st_setsrid(extensions.st_makepoint(lon, lat), 4326), 32630), 2041), 4326) g) s
$$;

-- anneaux d'une zone : tableau d'anneaux, chaque point [lat, lon]
create or replace function pg_temp.sduga_anneaux(a jsonb) returns jsonb
language sql as $$
  select coalesce(jsonb_agg(ring order by ri), '[]'::jsonb) from (
    select w.ri, (select jsonb_agg(to_jsonb(pg_temp.sduga_pt((q.pt ->> 0)::double precision, (q.pt ->> 1)::double precision)) order by q.pi)
                    from jsonb_array_elements(w.r) with ordinality q(pt, pi)) ring
      from jsonb_array_elements(a) with ordinality w(r, ri)) s
$$;

-- coordonnées GeoJSON d'un plan (récursif), chaque point [lon, lat]
create or replace function pg_temp.sduga_coords(c jsonb) returns jsonb
language plpgsql as $$
declare r jsonb; p double precision[];
begin
  if jsonb_typeof(c -> 0) = 'number' then
    p := pg_temp.sduga_pt((c ->> 1)::double precision, (c ->> 0)::double precision);
    return jsonb_build_array(p[2], p[1]);
  end if;
  select coalesce(jsonb_agg(pg_temp.sduga_coords(e.v) order by e.o), '[]'::jsonb) into r from jsonb_array_elements(c) with ordinality e(v, o);
  return r;
end $$;

do $recalage$
declare
  n_c int; n_z int; n_p int; moyen numeric; mini numeric; maxi numeric;
  v_date text := '2026-11-30';
  v_now  text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_version text := 'SDUGA_2014.dwg, extraction du 2026-11-30, recalé en Abidjan 1987 le 2026-11-30';
begin
  select count(*) into n_c from public.pi_couches_territoriales c where c.data ->> 'origine_donnees' like 'sduga-2014:%' and not (c.data ? 'recale_abidjan87');
  select count(*) into n_p from public.pi_plans_fonciers p where p.data ->> 'origine_donnees' like 'sduga-2014:%' and not (p.data ? 'recale_abidjan87');
  select count(*) into n_z from public.pi_zones_territoriales z join public.pi_couches_territoriales c on c.id = z.data ->> 'couche_id'
   where c.data ->> 'origine_donnees' like 'sduga-2014:%' and not (c.data ? 'recale_abidjan87');
  if n_c = 0 and n_p = 0 then raise notice 'SDUGA déjà recalé : rien à faire.'; return; end if;
  -- 794 zones, ou 797 si les 3 doublons d'aires protégées (AIRES PROTEGEES 54, 86, 87) sont toujours présents
  if n_c <> 6 or n_p <> 2 or n_z not in (794, 797) then
    raise exception 'Comptes inattendus (couches %, plans %, zones %) ; attendus 6 / 2 / 794 ou 797. Aucune modification.', n_c, n_p, n_z;
  end if;

  -- 1. Sauvegarde (retour arrière : voir le bas du fichier)
  create table if not exists public.zz_sauvegarde_sduga_recalage (tbl text not null, id text not null, data jsonb not null, sauvegarde_le timestamptz not null default now(), primary key (tbl, id));
  alter table public.zz_sauvegarde_sduga_recalage enable row level security;   -- aucune politique : inaccessible aux clés publiques
  insert into public.zz_sauvegarde_sduga_recalage (tbl, id, data)
    select 'pi_couches_territoriales', c.id, c.data from public.pi_couches_territoriales c where c.data ->> 'origine_donnees' like 'sduga-2014:%'
    union all select 'pi_zones_territoriales', z.id, z.data from public.pi_zones_territoriales z join public.pi_couches_territoriales c on c.id = z.data ->> 'couche_id' where c.data ->> 'origine_donnees' like 'sduga-2014:%'
    union all select 'pi_plans_fonciers', p.id, p.data from public.pi_plans_fonciers p where p.data ->> 'origine_donnees' like 'sduga-2014:%'
  on conflict do nothing;

  -- 2. Zones : anneaux et emprise recalculés ; catégorie, correction, qualification, proprietes conservées
  with n as (
    select z.id, pg_temp.sduga_anneaux(z.data -> 'anneaux') an
      from public.pi_zones_territoriales z join public.pi_couches_territoriales c on c.id = z.data ->> 'couche_id'
     where c.data ->> 'origine_donnees' like 'sduga-2014:%' and not (c.data ? 'recale_abidjan87')
  ), b as (
    select n.id, n.an, (select jsonb_build_array(min((pt ->> 0)::double precision), min((pt ->> 1)::double precision), max((pt ->> 0)::double precision), max((pt ->> 1)::double precision))
                          from jsonb_array_elements(n.an) r, jsonb_array_elements(r) pt) bb
      from n
  )
  update public.pi_zones_territoriales z
     set data = z.data || jsonb_build_object('anneaux', b.an, 'bbox', b.bb, '_modifie', v_now, 'recale_abidjan87', v_date)
    from b where z.id = b.id;

  -- 3. Plans (voirie, plan de masse)
  update public.pi_plans_fonciers p
     set data = p.data || jsonb_build_object(
           'geo', jsonb_set(p.data -> 'geo', '{features}',
                   (select coalesce(jsonb_agg(jsonb_set(f.v, '{geometry,coordinates}', pg_temp.sduga_coords(f.v -> 'geometry' -> 'coordinates')) order by f.o), '[]'::jsonb)
                      from jsonb_array_elements(p.data -> 'geo' -> 'features') with ordinality f(v, o))),
           '_modifie', v_now, 'recale_abidjan87', v_date)
   where p.data ->> 'origine_donnees' like 'sduga-2014:%' and not (p.data ? 'recale_abidjan87');

  -- 4. Contrôle : décalage du premier point de chaque zone par rapport à la sauvegarde (attendu ≈ 468 m)
  select round(avg(d)::numeric, 1), round(min(d)::numeric, 1), round(max(d)::numeric, 1) into moyen, mini, maxi from (
    select extensions.st_distance(
             extensions.st_setsrid(extensions.st_makepoint((s.data -> 'anneaux' -> 0 -> 0 ->> 1)::double precision, (s.data -> 'anneaux' -> 0 -> 0 ->> 0)::double precision), 4326)::extensions.geography,
             extensions.st_setsrid(extensions.st_makepoint((z.data -> 'anneaux' -> 0 -> 0 ->> 1)::double precision, (z.data -> 'anneaux' -> 0 -> 0 ->> 0)::double precision), 4326)::extensions.geography) d
      from public.zz_sauvegarde_sduga_recalage s join public.pi_zones_territoriales z on z.id = s.id
     where s.tbl = 'pi_zones_territoriales') t;
  if moyen is null or mini < 460 or maxi > 475 then
    raise exception 'Décalage hors tolérance (moyen %, min %, max % m) : tout est annulé.', moyen, mini, maxi;
  end if;

  -- 5. Couches : marqueur et version (un rechargement ultérieur depuis le fichier recalé ne sera pas décalé une seconde fois : voir meta.version)
  update public.pi_couches_territoriales c
     set data = c.data || jsonb_build_object('version', v_version, '_modifie', v_now, 'recale_abidjan87', v_date)
   where c.data ->> 'origine_donnees' like 'sduga-2014:%' and not (c.data ? 'recale_abidjan87');

  insert into public.pi_audit_log (id, data) values ('sduga-recalage-' || to_char(now(), 'YYYYMMDDHH24MISS'),
    jsonb_build_object('id', 'sduga-recalage-' || to_char(now(), 'YYYYMMDDHH24MISS'), 'date', v_now, 'user', 'script SQL',
      'action', 'FONCIER_SDUGA_RECALAGE — Abidjan 1987 / UTM 30N : ' || n_c || ' couche(s), ' || n_z || ' zone(s), ' || n_p || ' plan(s), décalage moyen ' || moyen || ' m'));
  raise notice 'SDUGA recalé : % couches, % zones, % plans ; décalage moyen % m (min %, max %).', n_c, n_z, n_p, moyen, mini, maxi;
end
$recalage$;

-- Vérification
select (select count(*) from public.pi_zones_territoriales where data ? 'recale_abidjan87') zones_recalees,
       (select count(*) from public.pi_couches_territoriales where data ? 'recale_abidjan87') couches_recalees,
       (select count(*) from public.pi_plans_fonciers where data ? 'recale_abidjan87') plans_recales,
       (select count(*) from public.pi_zones_territoriales where data ? 'correction') corrections_conservees;

-- ── RETOUR ARRIÈRE (restaure les lignes d'avant le recalage, y compris leur marqueur absent) ──────────────────
--   update public.pi_zones_territoriales z set data = s.data from public.zz_sauvegarde_sduga_recalage s where s.tbl = 'pi_zones_territoriales' and s.id = z.id;
--   update public.pi_couches_territoriales c set data = s.data from public.zz_sauvegarde_sduga_recalage s where s.tbl = 'pi_couches_territoriales' and s.id = c.id;
--   update public.pi_plans_fonciers p set data = s.data from public.zz_sauvegarde_sduga_recalage s where s.tbl = 'pi_plans_fonciers' and s.id = p.id;
-- Après validation (GPS sur une borne), supprimer la sauvegarde : drop table public.zz_sauvegarde_sduga_recalage;
-- Les postes de l'ERP reçoivent les lignes modifiées par la synchronisation (_modifie plus récent) ; un poste hors ligne les recevra à sa reconnexion.
