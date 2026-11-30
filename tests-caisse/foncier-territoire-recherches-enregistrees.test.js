/* Recherches enregistrées : comparaison, enregistrement, ré-évaluation après import, alerte « devenu plus intéressant ». */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];
const poly = (lat0, lng0, lat1, lng1) => [[lng0, lat0], [lng1, lat0], [lng1, lat1], [lng0, lat1], [lng0, lat0]];
const gj = (items, cat) => JSON.stringify({ type: 'FeatureCollection', features: items.map(([nom, ring]) => ({ type: 'Feature', properties: { nom: nom, categorie: cat || 'info' }, geometry: { type: 'Polygon', coordinates: [ring] } })) });

async function preparer(page) {
  return page.evaluate(async function (A) {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; };
    window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.dbDelete = async function () { return true; }; window.deleteFromSupabase = function () {}; window.syncToSupabase = function () {};
    window.confirm = function () { return true; }; window.fcEstAdmin = function () { return true; }; window.__L = []; window.logAction = function (x, y) { window.__L.push(x + '|' + y); };
    APP.currentUser = { id: 'u1', nom: 'Admin' }; var src = { source: 'Décret test', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'cs', reference: 'C1', nom: 'Zonage', type: 'sduga', version: '1', statut: 'indicatif' }, src), Object.assign({ id: 'ci', reference: 'C2', nom: 'Infra', type: 'infrastructure', version: '1', statut: 'indicatif', actif: true }, src)];
    DATA.zones_territoriales = [{ id: 's1', couche_id: 'cs', nom: 'Habitat A', categorie: 'info', anneaux: [A.a], bbox: [5.3, -4.0, 5.305, -3.995] },
      { id: 'i1', couche_id: 'ci', nom: 'Route lointaine', categorie: 'info', anneaux: [A.loin], bbox: [5.7, -4.0, 5.71, -3.99] }];
    DATA.parcelles = []; DATA.secteurs_veille = []; DATA.recherches_territoriales = []; DATA.audits_fonciers = [];
    return true;
  }, { a: carre(5.300, -4.000, 0.0045), loin: carre(5.700, -4.000, 0.001) });
}
const CRIT = { surface_min_ha: 10, surface_max_ha: 40, interdit_max_pct: 5, couches: ['cs'], poids: {} };

test('comparaison pure : nouveau, perdu, plus intéressant, dégradé', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var s = function (nom, score, classe) { return { cle: nom, nom: nom, couche: 'Z', ha: 10, score: score, classe: classe, lat: 5, lng: -4 }; };
    var avant = { a: s('A', 50, 'intermediaire'), b: s('B', 80, 'eleve'), c: s('C', 60, 'intermediaire'), d: s('D', 70, 'eleve') }, apres = { a: s('A', 75, 'eleve'), b: s('B', 60, 'intermediaire'), c: s('C', 62, 'intermediaire'), e: s('E', 70, 'eleve') };
    return { d: fonTerritoireRechercheDiff(avant, apres), sans: fonTerritoireRechercheDiff(null, apres), vide: fonTerritoireRechercheDiff(avant, avant).vide };
  });
  assert.deepEqual(r.d.ameliores.map(x => x.nom), ['A']); assert.deepEqual(r.d.degrades.map(x => x.nom), ['B']); assert.deepEqual(r.d.nouveaux.map(x => x.nom), ['E']); assert.deepEqual(r.d.perdus.map(x => x.nom), ['D']);
  assert.equal(r.sans, null, 'pas d\'évaluation précédente : état de départ, aucune alerte'); assert.equal(r.vide, true);
});

test('enregistrer une recherche : nom obligatoire, critères propres, dernière évaluation', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async (C) => {
    var o = await fonTerritoireRechercher(C); FON_TER.rech = o; FON_TER.rechCrit = o.crit; FON_TER.rechCrit.couches = C.couches;
    var z = document.createElement('div'); z.id = 'fon-ter-recherche-zone'; document.body.appendChild(z); fonTerritoireRechercheMaj();
    await fonTerritoireRechercheEnregistrer(); var sans = DATA.recherches_territoriales.length, t1 = window.__T.slice(-1)[0];
    document.getElementById('fon-rech-nom').value = '10–40 ha'; await fonTerritoireRechercheEnregistrer(); var rec = DATA.recherches_territoriales[0];
    return { sans: sans, t1: t1, n: DATA.recherches_territoriales.length, ref: rec.reference, crit: Object.keys(rec.criteres).sort(), nb: rec.dernier.nb, secteurs: Object.keys(rec.dernier.secteurs).length, html: z.textContent };
  }, CRIT);
  assert.equal(r.sans, 0); assert.match(r.t1, /Donnez un nom/); assert.equal(r.n, 1); assert.match(r.ref, /^REC-\d{4}-001$/); assert.deepEqual(r.crit, ['couches', 'densite_max', 'densite_min', 'distance_max_km', 'interdit_max_pct', 'poids', 'surface_max_ha', 'surface_min_ha']);
  assert.equal(r.nb, 1); assert.equal(r.secteurs, 1); assert.match(r.html, /Recherches enregistrées/); assert.match(r.html, /10–40 ha/);
});

test('import d\'une nouvelle version de l\'infrastructure : le secteur devient plus intéressant, alerte et journal', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async (A) => {
    var o = await fonTerritoireRechercher(A.crit); FON_TER.rech = o; FON_TER.rechCrit = o.crit; FON_TER.rechCrit.couches = A.crit.couches;
    document.body.insertAdjacentHTML('beforeend', '<input id="fon-rech-nom" value="Près de la route">'); await fonTerritoireRechercheEnregistrer();
    var avant = DATA.recherches_territoriales[0].dernier.secteurs, k = Object.keys(avant)[0], sAvant = avant[k].score;
    DATA.couches_territoriales[1].version = '2'; window.__T = [];
    await fonTerritoireImporter('ci', A.v2, { sansConfirmation: true });   /* route à ~100 m du secteur */
    var rec = DATA.recherches_territoriales[0], a = rec.alertes[0];
    return { sAvant: sAvant, sApres: rec.dernier.secteurs[k].score, nonLu: rec.non_lu, ame: a.ameliores.map(x => [x.nom, x.de, x.a]), cause: a.cause, toast: window.__T.join(' | '), log: window.__L.filter(x => /RECHERCHE_VEILLE/.test(x)).length, html: fonTerritoireRecherchesHtml() };
  }, { crit: CRIT, v2: gj([['Route proche', poly(5.2985, -4.0, 5.2990, -3.99)]]) });
  assert.ok(r.sApres - r.sAvant >= 10, r.sAvant + ' → ' + r.sApres); assert.equal(r.nonLu, true); assert.equal(r.ame[0][0], 'Habitat A'); assert.match(r.cause, /Import de la couche « Infra » v2/);
  assert.match(r.toast, /1 recherche\(s\) enregistrée\(s\) avec évolution/); assert.equal(r.log, 1); assert.match(r.html, /plus intéressant/); assert.match(r.html, /1 à examiner/);
});

test('recherche suspendue : pas de ré-évaluation ; marquer comme lu', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async (A) => {
    var o = await fonTerritoireRechercher(A.crit); FON_TER.rech = o; FON_TER.rechCrit = o.crit; FON_TER.rechCrit.couches = A.crit.couches;
    document.body.insertAdjacentHTML('beforeend', '<input id="fon-rech-nom" value="R">'); await fonTerritoireRechercheEnregistrer(); var rec = DATA.recherches_territoriales[0];
    await fonTerritoireRechercheBasculer(rec.id); var n1 = await fonTerritoireRecherchesVeille('test'), le1 = rec.dernier.le;
    await fonTerritoireRechercheBasculer(rec.id); rec.dernier.secteurs = {}; var n2 = await fonTerritoireRecherchesVeille('test');   /* tout est « nouveau » */
    var lu = rec.non_lu; await fonTerritoireRechercheLu(rec.id); return { n1: n1, actif: rec.actif, n2: n2, lu: lu, apres: rec.non_lu };
  }, { crit: CRIT });
  assert.equal(r.n1, 0); assert.equal(r.n2, 1); assert.equal(r.lu, true); assert.equal(r.apres, false);
});

test('le magasin existe côté ERP et le script SQL est prêt', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => ({ data: Array.isArray(DATA.recherches_territoriales), dbv: DB_VERSION >= 180 }));
  assert.deepEqual(r, { data: true, dbv: true });
  assert.ok(require('fs').readFileSync(require('path').join(__dirname, '..', 'supabase', 'foncier_recherches_territoriales.sql'), 'utf8').includes('pi_recherches_territoriales'));
});
