#!/usr/bin/env python3
"""Schéma directeur de Yamoussoukro / Attiégouakro (DWG, août 2023) → donnees/schema-directeur-yamoussoukro-2023.json

Usage : dwg2dxf -y -o schema.dxf "<fichier>.dwg"   (LibreDWG)
        python3 tools/extraire_schema_directeur_yamoussoukro.py schema.dxf donnees/schema-directeur-yamoussoukro-2023.json

Dépendances : ezdxf, shapely, pyproj.
Coordonnées du DWG : UTM zone 30N, datum NON DÉCLARÉ. Hypothèse retenue : Abidjan 1987 (EPSG:2041), comme le SDUGA (même autorité, cartouche de la
Direction de la topographie et de la cartographie). À confirmer par un point GPS. Pour changer d'hypothèse : DATUM_EPSG = 32630 (WGS84).
Règles : seuls les éléments de la carte principale sont retenus (X entre 215 000 et 285 000 m : les légendes et la carte de synthèse en sont exclues) ;
les recouvrements (hachure + contour) sont fusionnés ; les trous sont ignorés ; au plus 1 500 zones par couche et 800 points par contour (limites de l'ERP).
"""
import sys, json, math
import ezdxf
from shapely.geometry import Polygon, LineString, MultiLineString, mapping
from shapely.ops import unary_union, linemerge
from pyproj import Transformer

DATUM_EPSG = 2041            # Abidjan 1987 / UTM 30N ; 32630 = WGS84 / UTM 30N
X_MIN, X_MAX = 215000, 285000
MAX_ZONES, MAX_PTS = 1500, 800
AIRE_MIN = 25.0              # m² : en dessous, éclats de dessin
T = Transformer.from_crs(DATUM_EPSG, 4326, always_xy=True)

# (clé, nom, type ERP, catégorie, description, calques DXF)
COUCHES = [
 ('habitat_etendu', "Schéma directeur Yamoussoukro 2023 — zones d'habitat (extension)", 'sduga', 'info', "Zones d'habitat prévues par le schéma directeur (extension urbaine).", ['Zone_habitat_ETENDU_area']),
 ('habitat_existant', 'Schéma directeur Yamoussoukro 2023 — habitat existant et noyaux villageois', 'sduga', 'info', "Habitat existant, noyaux villageois et extensions, habitat par standing.", ['HABITAT EXISTANT 3AU', 'NOYAU VILLAGEOIS ET EXTENSION', 'HABITAT DE MOYEN STANDING ET ECONOMIQUE', 'Habitat de Haut Standing', 'HABITAT EVOLUTIF ET ECONOMIQUE', 'habitat']),
 ('reserves', 'Schéma directeur Yamoussoukro 2023 — réserves foncières pour équipements', 'sduga', 'alerte', "Réserves foncières pour équipements publics : à surveiller (usage réservé).", ['reserve_fonciere_equipement_area']),
 ('equipements_existants', 'Schéma directeur Yamoussoukro 2023 — équipements existants', 'sduga', 'info', "Équipements existants.", ['Equipements_existants_area 1']),
 ('equipements_prevus', 'Schéma directeur Yamoussoukro 2023 — équipements prévus', 'sduga', 'alerte', "Équipements en projet : à surveiller.", ['EQUIPEMENTPROKETE 3AU']),
 ('espaces_verts', 'Schéma directeur Yamoussoukro 2023 — espaces verts, forêt urbaine et parcs', 'sduga', 'sous_condition', "Espaces verts et naturels, forêt urbaine, parcs : constructibilité limitée.", ['Espaces_verts_et_naturels_area', 'FORET URBAINE PARC ET ESOACE VERT']),
 ('bas_fonds', 'Schéma directeur Yamoussoukro 2023 — bas-fonds et lacs', 'hydrologie', 'sous_condition', "Bas-fonds (zones basses, inondables) et lacs.", ['BAS-FOND 3AU', 'LAC']),
]
# plans de lecture : (clé, nom, calques surfaciques, calques linéaires)
PLANS = [
 ('voirie', 'Schéma directeur Yamoussoukro 2023 — voirie, lignes électriques et talus', [], ['Voirie_SDU_V2_ETENDU_line', 'VOIRIE___', 'SECOND. ET T', 'Ligne_electrique', 'Talus']),
 ('lots', 'Schéma directeur Yamoussoukro 2023 — lotissement existant d\'Attiégouakro (lots et îlots)', ['Lotissement existant', 'LOT', 'ILOT_EUE', 'ILOTS 3AU'], []),
]

def anneaux(e):
    t = e.dxftype(); out = []
    try:
        if t == 'LWPOLYLINE':
            pts = [(p[0], p[1]) for p in e.get_points()]
            if (e.closed or (len(pts) > 2 and math.hypot(pts[0][0]-pts[-1][0], pts[0][1]-pts[-1][1]) < 0.01)) and len(pts) >= 3: out.append(pts)
        elif t == 'POLYLINE':
            pts = [(v.dxf.location.x, v.dxf.location.y) for v in e.vertices]
            if (e.is_closed or (len(pts) > 2 and math.hypot(pts[0][0]-pts[-1][0], pts[0][1]-pts[-1][1]) < 0.01)) and len(pts) >= 3: out.append(pts)
        elif t == 'HATCH':
            for path in e.paths:
                pts = []
                if hasattr(path, 'vertices'):
                    pts = [(v[0], v[1]) for v in path.vertices]
                else:
                    for edge in path.edges:
                        if hasattr(edge, 'center'):
                            c, r = edge.center, edge.radius; a0, a1 = math.radians(edge.start_angle), math.radians(edge.end_angle)
                            if getattr(edge, 'ccw', True) is False: a0, a1 = a1, a0
                            while a1 < a0: a1 += 2 * math.pi
                            n = max(4, int((a1 - a0) / (math.pi / 18)))
                            pts += [(c[0] + r*math.cos(a0 + (a1-a0)*i/n), c[1] + r*math.sin(a0 + (a1-a0)*i/n)) for i in range(n + 1)]
                        elif hasattr(edge, 'start') and hasattr(edge, 'end'):
                            pts += [(edge.start[0], edge.start[1]), (edge.end[0], edge.end[1])]
                        elif hasattr(edge, 'control_points'):
                            pts += [(p[0], p[1]) for p in edge.control_points]
                if len(pts) >= 3: out.append(pts)
        elif t == 'CIRCLE':
            c, r = e.dxf.center, e.dxf.radius
            out.append([(c.x + r*math.cos(2*math.pi*i/24), c.y + r*math.sin(2*math.pi*i/24)) for i in range(24)])
    except Exception:
        return []
    return out

def lignes(e):
    t = e.dxftype()
    try:
        if t == 'LINE': return [[(e.dxf.start.x, e.dxf.start.y), (e.dxf.end.x, e.dxf.end.y)]]
        if t == 'LWPOLYLINE': return [[(p[0], p[1]) for p in e.get_points()]]
        if t == 'POLYLINE': return [[(v.dxf.location.x, v.dxf.location.y) for v in e.vertices]]
    except Exception:
        return []
    return []

def valide(pg):
    if not pg.is_valid: pg = pg.buffer(0)
    return pg

def dans_carte(g):
    c = g.centroid
    return X_MIN <= c.x <= X_MAX

def ll(coords):
    return [[round(x, 6), round(y, 6)] for x, y in (T.transform(a, b) for a, b in coords)]

def polygones(geom):
    if geom.is_empty: return []
    if geom.geom_type == 'Polygon': return [geom]
    return [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon'] + [p for g in getattr(geom, 'geoms', []) if g.geom_type == 'MultiPolygon' for p in g.geoms]

def zones_couche(msp, calques):
    brut = []
    for e in msp:
        if e.dxf.layer in calques:
            for r in anneaux(e):
                pg = valide(Polygon(r))
                if pg.is_empty or pg.area < AIRE_MIN: continue
                for p in polygones(pg):
                    if dans_carte(p): brut.append((e.dxf.layer, p))
    par = {}
    for l, p in brut: par.setdefault(l, []).append(p)
    res = []
    for l, ps in par.items():
        for p in polygones(unary_union(ps)):
            p = Polygon(p.exterior)                       # trous ignorés (l'ERP additionne les anneaux)
            if p.area >= AIRE_MIN: res.append((l, p))
    tol = 1.0
    while True:
        sortie = []
        for l, p in res:
            q = p.simplify(tol, preserve_topology=True)
            t2 = tol
            while len(q.exterior.coords) > MAX_PTS and t2 < 400: t2 *= 1.6; q = p.simplify(t2, preserve_topology=True)
            q = valide(q)
            for z in polygones(q):
                z = Polygon(z.exterior)
                if z.area >= AIRE_MIN and len(z.exterior.coords) - 1 <= MAX_PTS: sortie.append((l, z))
        if len(sortie) <= MAX_ZONES: return sortie
        res = sorted(res, key=lambda t: -t[1].area)[:MAX_ZONES] if tol > 6 else res
        tol *= 1.8

def feature_zone(nom, l, cat, p):
    c = list(p.exterior.coords)
    if c[0] != c[-1]: c.append(c[0])
    return {'type': 'Feature', 'properties': {'nom': nom, 'couche_dxf': l, 'categorie': cat}, 'geometry': {'type': 'Polygon', 'coordinates': [ll(c)]}}

def plan_geo(msp, surf, lin, tol_l=2.0, tol_s=0.3):
    feats = []
    for l in surf:
        for e in msp:
            if e.dxf.layer != l: continue
            for r in anneaux(e):
                p = valide(Polygon(r))
                for q in polygones(p):
                    if not dans_carte(q) or q.area < 1: continue
                    q = Polygon(q.exterior).simplify(tol_s, preserve_topology=True)
                    c = list(q.exterior.coords)
                    if len(c) >= 4: feats.append({'type': 'Feature', 'properties': {'couche': l}, 'geometry': {'type': 'Polygon', 'coordinates': [ll(c)]}})
    for l in lin:
        seg = []
        for e in msp:
            if e.dxf.layer != l: continue
            for pts in lignes(e):
                if len(pts) >= 2:
                    g = LineString(pts)
                    if g.length > 0 and X_MIN <= g.centroid.x <= X_MAX: seg.append(g)
        if not seg: continue
        m = linemerge(unary_union(seg))
        for g in (m.geoms if hasattr(m, 'geoms') else [m]):
            g = g.simplify(tol_l, preserve_topology=True)
            if g.length >= 3 and len(g.coords) >= 2: feats.append({'type': 'Feature', 'properties': {'couche': l}, 'geometry': {'type': 'LineString', 'coordinates': ll(list(g.coords))}})
    return {'type': 'FeatureCollection', 'features': feats}

def main(src, dst):
    d = ezdxf.readfile(src); msp = d.modelspace(); ents = list(msp)
    class M:  # itérable réutilisable
        def __iter__(self): return iter(ents)
    m = M()
    couches = []
    for cle, nom, typ, cat, desc, calques in COUCHES:
        zs = zones_couche(m, calques); feats = []; cpt = {}
        for l, p in sorted(zs, key=lambda t: (t[0], -t[1].area)):
            cpt[l] = cpt.get(l, 0) + 1
            feats.append(feature_zone('%s %d' % (l.title() if l.isupper() else l, cpt[l]), l, cat, p))
        couches.append({'cle': cle, 'nom': nom, 'type': typ, 'categorie': cat, 'description': desc, 'calques': calques, 'geojson': {'type': 'FeatureCollection', 'features': feats}})
        print(cle, len(feats), 'zones', sum(len(f['geometry']['coordinates'][0]) for f in feats), 'points')
    plans = []
    for cle, nom, surf, lin in PLANS:
        g = plan_geo(m, surf, lin); plans.append({'cle': cle, 'nom': nom, 'calques': surf + lin, 'geo': g})
        print('plan', cle, len(g['features']), 'tracés', sum(len(f['geometry']['coordinates'][0]) if f['geometry']['type'] == 'Polygon' else len(f['geometry']['coordinates']) for f in g['features']), 'points')
    meta = {
        'source': "Schéma directeur de Yamoussoukro et d'Attiégouakro (révision du SDU du Grand Yamoussoukro), fichier SCHEMA DIRECTEUR YAKRO-ATTIEGOUAKRO SANS EDL DU 08 2023.dwg",
        'date_source': '2023-08-01',
        'date_source_note': "Date lue dans le nom du fichier (août 2023) ; le cartouche porte « ABIDJAN, LE 26-07-2023 » et la mention « Approuvé par arrêté » non complétée : remplacer par la date officielle.",
        'version': 'SCHEMA DIRECTEUR YAKRO-ATTIEGOUAKRO 08-2023, extraction du 2026-11-30',
        'statut': 'indicatif',
        'crs': "UTM zone 30N ; datum NON DÉCLARÉ dans le DWG. Hypothèse retenue : Abidjan 1987 (EPSG:2041), comme le SDUGA (même autorité), reprojeté en WGS84 (≈ 470 m d'écart avec une lecture WGS84). À confirmer par un point GPS sur une borne.",
        'genere_le': '2026-11-30',
        'regles': "Carte principale seule (X entre 215 000 et 285 000 m) ; recouvrements fusionnés ; trous ignorés ; simplification ≈ 1 m ; au plus 1 500 zones par couche.",
    }
    json.dump({'meta': meta, 'couches': couches, 'plans': plans}, open(dst, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
