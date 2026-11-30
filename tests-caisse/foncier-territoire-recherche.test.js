/* Recherche de secteurs : retenu / écarté avec raison, distance à l'infrastructure, parcelles MENCO, critère non évaluable. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

/* ~0,01° de latitude ≈ 1,1 km ; un carré de 0,03° × 0,03° (≈ 3,3 km × 3,3 km) ≈ 1 100 ha : on prend des carrés d'environ 2,2 km × 2,2 km ≈ 480 ha → trop gros ;
   les secteurs de test font 0,0045° × 0,0045° ≈ 500 m × 500 m ≈ 25 ha, ajustés par les bornes de surface. */
const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];

async function preparer(page, avecInfra) {
  return page.evaluate(async function (a) {
    window.toast = function () {};
    var src = { source: 'Décret test', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'cs', reference: 'C1', nom: 'SDUGA zonage', type: 'sduga', version: '1', statut: 'indicatif' }, src), Object.assign({ id: 'cp', reference: 'C2', nom: 'Forêts', type: 'protegee', version: '1', statut: 'officiel' }, src)];
    if (a.infra) DATA.couches_territoriales.push(Object.assign({ id: 'ci', reference: 'C3', nom: 'Infrastructures', type: 'infrastructure', version: '1', statut: 'indicatif' }, src));
    var z = function (id, c, nom, cat, rg) { return { id: id, couche_id: c, nom: nom, categorie: cat, anneaux: [rg], bbox: [5.0, -4.2, 5.6, -3.6] }; };
    DATA.zones_territoriales = [z('s1', 'cs', 'Habitat libre', 'info', a.libre), z('s2', 'cs', 'Habitat en forêt', 'info', a.foret), z('s3', 'cs', 'Habitat éloigné', 'info', a.loin), z('s4', 'cs', 'Trop petit', 'info', a.petit),
      z('f1', 'cp', 'Forêt classée', 'interdit', a.forethors)];
    if (a.infra) DATA.zones_territoriales.push(z('i1', 'ci', 'Autoroute du Nord', 'info', a.route));
    DATA.parcelles = [{ id: 'p1', ref: 'P-DANS-S1', geo_polygon: a.p1 }];
    return true;
  }, { infra: avecInfra, libre: carre(5.300, -4.000, 0.0045), foret: carre(5.300, -3.950, 0.0045), loin: carre(5.500, -3.700, 0.0045), petit: carre(5.300, -3.900, 0.0009),
    forethors: carre(5.2995, -3.9505, 0.0055), route: [[5.2990, -4.100], [5.2990, -3.800], [5.2994, -3.800], [5.2994, -4.100]], p1: carre(5.3015, -3.9985, 0.0005) });
}

test('retenu, écarté par l\'inconstructible, hors fourchette de surface ignoré', async () => {
  const app = await ouvrirApp(); await preparer(app.page, true);
  const r = await app.page.evaluate(async () => { var o = await fonTerritoireRechercher({ surface_min_ha: 10, surface_max_ha: 40, interdit_max_pct: 5 }); return { ret: o.retenus.map(x => x.nom), ec: o.ecartes.map(x => [x.nom, x.interdit_pct]), cand: o.candidats, parc: o.retenus.filter(x => x.nom === 'Habitat libre')[0].parcelles, raisons: o.ecartes[0].raisons }; });
  assert.ok(r.ret.includes('Habitat libre') && r.ret.includes('Habitat éloigné')); assert.ok(!r.ret.includes('Trop petit'));
  assert.equal(r.ec[0][0], 'Habitat en forêt'); assert.ok(r.ec[0][1] >= 90);
  assert.deepEqual(r.parc, ['P-DANS-S1']); assert.match(r.raisons[0], /inconstructible/);
  assert.equal(r.cand, 4);
});

test('distance à l\'infrastructure : secteur proche retenu, secteur éloigné écarté avec sa raison', async () => {
  const app = await ouvrirApp(); await preparer(app.page, true);
  const r = await app.page.evaluate(async () => { var o = await fonTerritoireRechercher({ surface_min_ha: 10, surface_max_ha: 40, interdit_max_pct: 5, distance_max_km: 5 });
    var g = function (n) { return o.retenus.concat(o.ecartes).filter(x => x.nom === n)[0]; }; return { libre: g('Habitat libre'), loin: g('Habitat éloigné'), ret: o.retenus.map(x => x.nom) }; });
  assert.ok(r.libre.retenu !== false && r.ret.includes('Habitat libre')); assert.ok(r.libre.distance_m < 1500 && r.libre.infra === 'Autoroute du Nord');
  assert.ok(!r.ret.includes('Habitat éloigné')); assert.match(r.loin.raisons.join(' '), /au-delà de 5 km/);
});

test('sans couche d\'infrastructure : critère de distance non évaluable, jamais appliqué ni « conforme »', async () => {
  const app = await ouvrirApp(); await preparer(app.page, false);
  const r = await app.page.evaluate(async () => { var o = await fonTerritoireRechercher({ surface_min_ha: 10, surface_max_ha: 40, distance_max_km: 1 }); return { ret: o.retenus.map(x => x.nom), ne: o.non_evaluable, d: o.retenus[0].distance_m, rais: o.retenus[0].raisons.join(' '), html: (FON_TER.rech = o, fonTerritoireRechercheHtml()) }; });
  assert.equal(r.ne, true); assert.equal(r.d, null); assert.match(r.rais, /non évaluable/); assert.ok(r.ret.includes('Habitat éloigné'));
  assert.match(r.html, /non évaluable/); assert.match(r.html, /secteur\(s\) retenu\(s\)/);
});

test('rendu dans l\'onglet et lancement depuis le formulaire', async () => {
  const app = await ouvrirApp(); await preparer(app.page, true);
  const r = await app.page.evaluate(async () => {
    var z = document.createElement('div'); z.id = 'fon-ter-recherche-zone'; document.body.appendChild(z); fonTerritoireRechercheMaj();
    document.getElementById('fon-rech-min').value = '10'; document.getElementById('fon-rech-max').value = '40';
    await fonTerritoireRechercheLancer(); return z.textContent; });
  assert.match(r, /Recherche de secteurs/); assert.match(r, /Habitat libre/); assert.match(r, /P-DANS-S1/);
  assert.deepEqual(app.etat.erreursPage, []);
});
