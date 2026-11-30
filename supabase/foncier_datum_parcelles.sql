-- ═══════════════════════════════════════════════════════════════════════════
-- Foncier — système géodésique des bornes (WGS84 ou Abidjan 1987) : contrôle de chevauchement côté serveur. NON EXÉCUTÉ.
-- À exécuter APRÈS foncier_chevauchement_postgis.sql et foncier_correctifs_l15.sql, EN MÊME TEMPS que le déploiement de l'ERP qui porte le réglage « datum ».
-- Idempotent. Aucune donnée modifiée : seules deux fonctions sont remplacées.
--
-- Pourquoi : l'ERP lit désormais les bornes d'une parcelle dans son système (champ data.datum = 'wgs84' | 'abidjan87' ; à défaut, déduit du texte de
-- data.systeme_geodesique ; à défaut WGS84, comme avant). Le serveur doit reconstruire le contour de la même façon, sinon le contrôle de chevauchement
-- compare des contours décalés de ≈ 468 m. Abidjan 1987 / UTM 30N = EPSG:2041 ; zone 29 = EPSG:2043 (translation -124,76 ; 53 ; 466,79 m).
-- Aucun effet sur les parcelles sans datum ni système : même résultat qu'avant.
-- ═══════════════════════════════════════════════════════════════════════════
create or replace function public.fonc_parcelle_geom(d jsonb)
returns extensions.geometry language plpgsql stable set search_path = public, extensions, pg_temp as $$
declare
  pts geometry[]; zone int; g geometry; best geometry; r record; datum text; srid int;
begin
  if jsonb_typeof(d -> 'geo_polygon') = 'array' and jsonb_array_length(d -> 'geo_polygon') >= 3 then
    select array_agg(st_setsrid(st_makepoint((e ->> 1)::float8, (e ->> 0)::float8), 4326) order by o)
      into pts from jsonb_array_elements(d -> 'geo_polygon') with ordinality t(e, o)
     where e ->> 0 ~ '^-?[0-9]+(\.[0-9]+)?$' and e ->> 1 ~ '^-?[0-9]+(\.[0-9]+)?$';
    zone := null;
  elsif jsonb_typeof(d -> 'bornes') = 'array' then
    zone := case when d ->> 'utm_zone' = '29' then 29 else 30 end;
    -- même règle que l'ERP (fonDatumParcelle) : datum explicite, sinon texte du système géodésique, sinon WGS84
    datum := case when d ->> 'datum' in ('wgs84', 'abidjan87') then d ->> 'datum'
                  when coalesce(d ->> 'systeme_geodesique', '') ~* 'abidjan|clarke|locodjo|\m87\M' then 'abidjan87'
                  else 'wgs84' end;
    srid := case when datum = 'abidjan87' then 2041 + (case when zone = 29 then 2 else 0 end) else 32600 + zone end;
    select array_agg(st_setsrid(st_makepoint((b ->> 'x')::float8, (b ->> 'y')::float8), srid) order by o)
      into pts from jsonb_array_elements(d -> 'bornes') with ordinality t(b, o)
     where b ->> 'x' ~ '^-?[0-9]+(\.[0-9]+)?$' and b ->> 'y' ~ '^-?[0-9]+(\.[0-9]+)?$'
       and (b ->> 'x')::float8 <> 0 and (b ->> 'y')::float8 <> 0;
  end if;
  if pts is null or array_length(pts, 1) < 3 then return null; end if;
  g := st_makepolygon(st_makeline(pts || pts[1]));
  g := st_makevalid(g);
  if zone is not null then g := st_transform(g, 4326); end if;
  if st_geometrytype(g) = 'ST_Polygon' then return g; end if;
  best := null;                                  -- MakeValid peut rendre plusieurs morceaux : on garde le plus grand polygone
  for r in select (st_dump(st_collectionextract(g, 3))).geom as p loop
    if best is null or st_area(r.p::geography) > st_area(best::geography) then best := r.p; end if;
  end loop;
  return best;
end$$;

-- Le garde ne doit plus ignorer un changement de système (datum ou texte) : la géométrie change alors même si les bornes sont identiques.
-- Corps = fonction en place (L8/L15) + 2 lignes de comparaison.
create or replace function public.fonc_parcelles_geom_garde()
returns trigger language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  actif boolean; g geometry; chev record; ids text[] := '{}'; txt text := ''; deroge boolean;
begin
  -- upsert : phase UPDATE (lot L15) : une ligne existante est contrôlée à la phase UPDATE, après le garde « dernier écrit gagne ».
  if tg_op = 'INSERT' and exists (select 1 from public.pi_parcelles p where p.id = new.id) then return new; end if;
  actif := coalesce(new.data ->> 'fusionnee_dans', '') = '' and coalesce(new.data ->> 'decoupee_dans', '') = '';
  if tg_op = 'UPDATE'
     and new.data -> 'bornes' is not distinct from old.data -> 'bornes'
     and new.data -> 'geo_polygon' is not distinct from old.data -> 'geo_polygon'
     and new.data -> 'utm_zone' is not distinct from old.data -> 'utm_zone'
     and new.data -> 'datum' is not distinct from old.data -> 'datum'
     and new.data -> 'systeme_geodesique' is not distinct from old.data -> 'systeme_geodesique'
     and actif = (coalesce(old.data ->> 'fusionnee_dans', '') = '' and coalesce(old.data ->> 'decoupee_dans', '') = '') then
    return new;
  end if;
  g := case when actif then public.fonc_parcelle_geom(new.data) else null end;
  if g is null then
    delete from public.pi_parcelles_geom where parcelle_id = new.id;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('parcelles_geom'));
  for chev in select * from public.fonc_parcelles_chevauchantes(new.id, g) loop
    ids := ids || chev.parcelle_id;
    txt := txt || case when txt = '' then '' else ', ' end
           || coalesce((select p.data ->> 'ref' from public.pi_parcelles p where p.id = chev.parcelle_id), chev.parcelle_id) || ' (≈ ' || chev.aire_m2 || ' m²)';
  end loop;
  if array_length(ids, 1) > 0 then
    deroge := length(trim(coalesce(new.data -> 'derogation_chevauchement' ->> 'motif', ''))) > 0
              and not exists (select 1 from unnest(ids) i
                               where not (coalesce(new.data -> 'derogation_chevauchement' -> 'avec', '[]'::jsonb) ? i));
    if not deroge then
      raise exception 'Chevauchement de contour avec : %. Corrigez les bornes ou renseignez une dérogation motivée.', txt using errcode = '23514';
    end if;
  end if;
  insert into public.pi_parcelles_geom (parcelle_id, geom) values (new.id, g)
  on conflict (parcelle_id) do update set geom = excluded.geom, updated_at = now();
  return new;
end$$;
revoke all on function public.fonc_parcelles_geom_garde() from public, anon, authenticated;

-- ── RECETTE (sur la copie) ─────────────────────────────────────────────────
--  1. Parcelle de bornes (427140.456 ; 577893.618 ; 427240.456 ; 577993.618, zone 30) sans datum : contour en WGS84 (lat ≈ 5.2279).
--  2. Même parcelle avec data.datum = 'abidjan87' : contour ≈ 468 m plus au nord (lat ≈ 5.2321), mêmes valeurs que l'ERP (fonUtmVersLatLng).
--       select extensions.st_y(extensions.st_centroid(public.fonc_parcelle_geom(jsonb_build_object('utm_zone','30','datum','abidjan87','bornes',
--         jsonb_build_array(jsonb_build_object('x',427140.456,'y',577893.618),jsonb_build_object('x',427240.456,'y',577893.618),jsonb_build_object('x',427240.456,'y',577993.618),jsonb_build_object('x',427140.456,'y',577993.618))))));
--  3. Passer le datum d'une parcelle de '' à 'abidjan87' sans toucher aux bornes : le garde recalcule le contour (et contrôle le chevauchement).
-- ── RETOUR ARRIÈRE : rejouer foncier_chevauchement_postgis.sql puis foncier_correctifs_l15.sql (restaure les deux fonctions d'origine).
