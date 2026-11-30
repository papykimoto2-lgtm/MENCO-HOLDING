/* Indice de potentiel : score explicable, critères sans donnée sortis du calcul, couverture, classes, éliminatoire hors score. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const base = { ha: 20, interdit_pct: 0, pcts: { sous_condition: 0, alerte: 0, hydro: 0 }, distance_m: 500, infra: 'Autoroute', parcelles: [], parcelles_m2: 0, equip_m: 1000 };

test('score pondéré : 6 critères, détail et note par critère', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => {
    var p = fonTerritoirePotentiel(Object.assign({}, b, { parcelles: ['P1'], parcelles_m2: 200000 }), {}, { equip: true, hydro: true });
    return p;
  }, base);
  /* accès 100, urba 100, dispo 100 (20 ha tous à MENCO), équipements 100, risque 100 ; économique non évaluable → poids 90/100 → couverture 90 */
  assert.equal(r.score, 100); assert.equal(r.couverture, 90); assert.equal(r.classe, 'eleve');
  assert.equal(r.details.length, 6); assert.equal(r.details.find(d => d.id === 'eco').score, null); assert.match(r.details.find(d => d.id === 'acces').note, /0.5 km de Autoroute/);
});

test('contraintes et éloignement dégradent le score ; poids modifiables', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => {
    var s = Object.assign({}, b, { distance_m: 10000, interdit_pct: 4, pcts: { sous_condition: 40, alerte: 0, hydro: 0 }, equip_m: 8000 });
    var a = fonTerritoirePotentiel(s, {}, { equip: true, hydro: true }), c = fonTerritoirePotentiel(s, { acces: 0, equip: 0, dispo: 0 }, { equip: true, hydro: true });
    return { acces: a.details.find(d => d.id === 'acces').score, urba: a.details.find(d => d.id === 'urba').score, a: a.score, ac: a.classe, c: c.score };
  }, base);
  assert.equal(r.acces, 0); assert.equal(r.urba, 76); assert.ok(r.a < 45); assert.equal(r.ac, 'faible'); assert.ok(r.c > r.a, 'sans accès/équipements/disponibilité, l\'urbanisme domine');
});

test('critères sans donnée : renormalisation, couverture affichée, non évaluable sous 60 %', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => {
    var sans = Object.assign({}, b, { distance_m: null, infra: '' });
    var p1 = fonTerritoirePotentiel(sans, {}, { equip: false, hydro: false });    /* accès, équipements, risque, éco manquants : reste urba 25 + dispo 20 = 45/100 */
    var p2 = fonTerritoirePotentiel(sans, {}, { equip: true, hydro: true });      /* reste accès manquant + éco : 70/100 */
    return { p1: [p1.score, p1.couverture, p1.classe], p2: [p2.couverture, p2.classe] };
  }, base);
  assert.deepEqual(r.p1.slice(1), [45, 'non_evaluable']); assert.equal(r.p2[0], 70); assert.notEqual(r.p2[1], 'non_evaluable');
});

test('secteur à risque : zone d\'eau importante, même avec un bon score ailleurs', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => fonTerritoirePotentiel(Object.assign({}, b, { pcts: { sous_condition: 0, alerte: 0, hydro: 80 } }), {}, { equip: true, hydro: true }).classe, base);
  assert.equal(r, 'risque');
});

test('recherche de bout en bout : score dans le résultat et dans le tableau ; l\'éliminatoire reste hors score', async () => {
  const app = await ouvrirApp();
  const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];
  const r = await app.page.evaluate(async (A) => {
    window.toast = function () {}; var src = { source: 'X', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'cs', reference: 'C1', nom: 'Zonage', type: 'sduga', version: '1', statut: 'indicatif' }, src), Object.assign({ id: 'cp', reference: 'C2', nom: 'Forêts', type: 'protegee', version: '1', statut: 'officiel' }, src),
      Object.assign({ id: 'ci', reference: 'C3', nom: 'Infra', type: 'infrastructure', version: '1', statut: 'indicatif' }, src), Object.assign({ id: 'ce', reference: 'C4', nom: 'Équipements', type: 'sduga', origine_donnees: 'sduga-2014:equipements', version: '1', statut: 'indicatif' }, src)];
    var z = function (id, c, nom, cat, rg) { return { id: id, couche_id: c, nom: nom, categorie: cat, anneaux: [rg], bbox: [5.0, -4.2, 5.6, -3.6] }; };
    DATA.zones_territoriales = [z('s1', 'cs', 'Bien placé', 'info', A.bien), z('s2', 'cs', 'Écarté forêt', 'info', A.foret), z('f1', 'cp', 'Forêt', 'interdit', A.foret), z('i1', 'ci', 'Route', 'info', A.route), z('e1', 'ce', 'École', 'info', A.ecole)];
    DATA.parcelles = [];
    var o = await fonTerritoireRechercher({ surface_min_ha: 10, surface_max_ha: 40, couches: ['cs'], poids: { acces: 50 } });
    FON_TER.rech = o; return { ret: o.retenus.map(x => [x.nom, x.potentiel.score, x.potentiel.classe, x.potentiel.couverture]), ec: o.ecartes.map(x => [x.nom, !!x.potentiel]), poids: o.crit.poids.acces, html: fonTerritoireRechercheHtml() };
  }, { bien: carre(5.300, -4.000, 0.0045), foret: carre(5.300, -3.950, 0.0045), route: [[5.2990, -4.100], [5.2990, -3.800], [5.2994, -3.800], [5.2994, -4.100]], ecole: carre(5.3040, -3.9990, 0.0009) });
  assert.equal(r.ret.length, 1); assert.equal(r.ret[0][0], 'Bien placé'); assert.ok(r.ret[0][1] >= 70); assert.equal(r.ret[0][3], 85, 'évaluables : accès 50 + urba 25 + dispo 20 + équipements 15 = 110 sur 130 ; risque et éco non'); assert.equal(r.poids, 50);
  assert.deepEqual(r.ec, [['Écarté forêt', false]], 'l\'éliminatoire écarte, il ne note pas');
  assert.match(r.html, /Potentiel/); assert.match(r.html, /couverture 85 %/); assert.match(r.html, /non évaluable/); assert.match(r.html, /Pondérations de l'indice de potentiel/);
});
