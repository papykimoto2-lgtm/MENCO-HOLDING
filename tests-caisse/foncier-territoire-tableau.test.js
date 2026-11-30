/* Tableau de bord territorial : hectares, part exposée, actifs mal documentés, dossiers à approfondir. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat0, lng0, lat1, lng1) => [[lat0, lng0], [lat0, lng1], [lat1, lng1], [lat1, lng0]];

async function preparer(page) {
  return page.evaluate(async function (A) {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; };
    var src = { source: 'Décret test', date_source: '2023-01-01' };
    DATA.couches_territoriales = [Object.assign({ id: 'cp', reference: 'C1', nom: 'Forêts', type: 'protegee', version: '3', statut: 'officiel' }, src), Object.assign({ id: 'cz', reference: 'C2', nom: 'ZAD', type: 'zad', version: '1', statut: 'indicatif' }, src)];
    DATA.zones_territoriales = [
      { id: 'z1', couche_id: 'cp', nom: 'Réserve A', categorie: 'interdit', anneaux: [A.reserve], bbox: [5.3, -4.1, 5.5, -3.8] },
      { id: 'z2', couche_id: 'cz', nom: 'ZAD B', categorie: 'sous_condition', anneaux: [A.zad], bbox: [5.3, -4.1, 5.5, -3.8] }];
    DATA.parcelles = [
      { id: 'p1', ref: 'P-CRIT', statut: 'acquis', regime: 'rural', superficie: 100000, geo_polygon: A.p1 },
      { id: 'p2', ref: 'P-COND', statut: 'acquis', regime: 'urbain', superficie: 50000, geo_polygon: A.p2 },
      { id: 'p3', ref: 'P-LIBRE', statut: 'acquis', regime: 'urbain', superficie: 20000, geo_polygon: A.p3 },
      { id: 'p4', ref: 'P-SANS-CONTOUR', statut: 'prospection', regime: 'rural', superficie: 0 },
      { id: 'p5', ref: 'P-FUSIONNEE', statut: 'acquis', fusionnee_dans: 'p1', superficie: 999999 }];
    DATA.audits_fonciers = []; DATA.dossiers_fonciers = [{ id: 'd1', parcelle_id: 'p1', statut: 'ouvert' }, { id: 'd2', parcelle_id: 'p1', statut: 'cloture' }];
    return true;
  }, { reserve: carre(5.348, -4.004, 5.353, -3.998), zad: carre(5.356, -4.002, 5.360, -3.996), p1: carre(5.349, -4.002, 5.351, -4.000), p2: carre(5.357, -4.000, 5.359, -3.998), p3: carre(5.340, -3.990, 5.341, -3.989) });
}

test('tableau de bord : surfaces, niveaux, documentation et dossiers à approfondir', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const T = await app.page.evaluate(function () { return fonTerritoireTableauAgreger(_sigParcellesActives().map(fonTerritoireTableauLigne)); });
  assert.equal(T.n, 4, 'la parcelle fusionnée est exclue');
  assert.equal(T.m2, 170000);
  assert.equal(T.niveaux.critique.n, 1); assert.equal(T.niveaux.critique.m2, 100000);
  assert.equal(T.niveaux.majeur.n, 1); assert.equal(T.niveaux.aucun.n, 1); assert.equal(T.niveaux.contour.n, 1);
  assert.ok(T.interdit_m2 > 0 && T.cond_m2 > 0, 'surfaces touchées calculées');
  assert.deepEqual(T.doc.sans_contour, ['P-SANS-CONTOUR']); assert.deepEqual(T.doc.sans_superficie, ['P-SANS-CONTOUR']);
  assert.deepEqual(T.doc.sans_audit.sort(), ['P-CRIT', 'P-SANS-CONTOUR']);
  assert.deepEqual(T.approfondir.map(l => l.ref), ['P-CRIT', 'P-COND']);
  assert.equal(T.approfondir[0].dossiers_ouverts, 1, 'un dossier clôturé ne compte pas');
  assert.equal(T.couches.actives, 2); assert.equal(T.couches.provenance_incomplete, 0);
});

test('tableau de bord : rendu dans l\'onglet Territoire, sans couche active il le dit', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    var T = fonTerritoireTableauAgreger(_sigParcellesActives().map(fonTerritoireTableauLigne)), h = fonTerritoireTableauHtml(T);
    DATA.couches_territoriales.forEach(function (c) { c.actif = false; }); FON_TER_BADGE.cache = {};
    var T0 = fonTerritoireTableauAgreger(_sigParcellesActives().map(fonTerritoireTableauLigne));
    return { h: h, vide: fonTerritoireTableauHtml(T0), sans: T0.niveaux.sans.n };
  });
  assert.match(r.h, /Portefeuille/); assert.match(r.h, /17 ha/); assert.match(r.h, /P-CRIT/); assert.match(r.h, /Actifs insuffisamment documentés/);
  assert.match(r.vide, /Aucune couche territoriale active/); assert.ok(r.sans >= 1);
  assert.deepEqual(app.etat.erreursPage, []);
});

test('tableau de bord : calcul par tranches rempli dans la zone dédiée', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async function () {
    var z = document.createElement('div'); z.id = 'fon-ter-tableau-zone'; document.body.appendChild(z);
    await fonTerritoireTableauMaj(); return z.textContent;
  });
  assert.match(r, /Tableau de bord territorial/); assert.match(r, /4 parcelle\(s\) actives/);
});
