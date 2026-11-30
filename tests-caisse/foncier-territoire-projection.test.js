/* Territoire : projections à 5, 10 et 20 ans — calculées avec des données de test, hypothèses modifiables, fiabilité et manques affichés. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const BASE = { valeur_estimee: 1000000000, nb_estimees: 10, cout: 600000000, nb_parcelles: 10, nb_lots: 100, nb_lots_tarifes: 100, prix_lot_moyen: 10000000 };

test('mathématique : absorption décroissante, prix indexés, portage linéaire, solde = recette − portage', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => {
    var R = fonTerritoireProjeter(b, { a: { lib: 'A', g: 0, abs: 10, portage: 1 }, b: { lib: 'B', g: 10, abs: 100, portage: 0 } }), x = R.a[5], y = R.b[5], z = R.a[20];
    return { vendus5: x.lots_vendus, rest5: x.lots_restants, rec5: x.recette, port5: x.portage, solde5: x.solde, val5: x.valeur, tout: y.lots_vendus, rec1: R.b[5].recette, val20: R.b[20].valeur, vendus20: z.lots_vendus };
  }, BASE);
  const vendus5 = 100 * (1 - Math.pow(0.9, 5)); assert.ok(Math.abs(r.vendus5 - vendus5) < 1e-6); assert.ok(Math.abs(r.rest5 - (100 - vendus5)) < 1e-6);
  assert.ok(Math.abs(r.rec5 - vendus5 * 10000000) < 1, 'sans hausse : recette = lots vendus × prix moyen'); assert.equal(r.port5, 600000000 * 0.01 * 5); assert.ok(Math.abs(r.solde5 - (r.rec5 - r.port5)) < 1e-6);
  assert.equal(r.val5, 1000000000, 'hausse 0 % : valeur inchangée'); assert.ok(Math.abs(r.val20 - 1000000000 * Math.pow(1.1, 20)) < 1);
  assert.ok(Math.abs(r.tout - 100) < 1e-6, '100 % vendus la première année : tout le stock'); assert.ok(Math.abs(r.rec1 - 100 * 10000000 * 1.1) < 1, 'vente en année 1 : prix indexé une fois');
  assert.ok(r.vendus20 > r.vendus5 && r.vendus20 < 100);
});

test('données manquantes : lignes « non évaluable » plutôt que des zéros inventés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((b) => { var R = fonTerritoireProjeter(Object.assign({}, b, { valeur_estimee: null, prix_lot_moyen: null }), { a: { lib: 'A', g: 5, abs: 10, portage: 1 } })['a'][10]; return R; }, BASE);
  assert.equal(r.valeur, null); assert.equal(r.recette, null); assert.equal(r.solde, null); assert.ok(r.lots_vendus > 0); assert.ok(r.portage > 0);
});

test('base à partir du patrimoine et des lots : seuls les lots disponibles non rattachés, prix moyen des lots tarifés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var lots = [{ statut: 'disponible', prix: 2000000 }, { statut: 'disponible', prix: 4000000 }, { statut: 'disponible', prix: 0 }, { statut: 'disponible', client_id: 'c', prix: 9e9 }, { statut: 'vendu', prix: 9e9 }, { statut: 'reserve', prix: 9e9 }];
    return fonTerritoireProjectionBase({ n: 3, valeur: { cout: 5e6, nb_cout: 3, estimee: 8e6, nb_estimees: 3 } }, lots);
  });
  assert.equal(r.nb_lots, 3); assert.equal(r.nb_lots_tarifes, 2); assert.equal(r.prix_lot_moyen, 3000000); assert.equal(r.valeur_estimee, 8000000); assert.equal(r.cout, 5000000);
  const vide = await app.page.evaluate(() => fonTerritoireProjectionBase({ n: 0, valeur: {} }, []));
  assert.equal(vide.valeur_estimee, null); assert.equal(vide.prix_lot_moyen, null); assert.equal(vide.nb_lots, 0);
});

test('fiabilité et manques : « signal » tant que la préparation n\'est pas « possible » ; jamais « confirmée » ; le calcul n\'est jamais bloqué', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    DATA.params = { id: 'main' }; var patri = { n: 2, valeur: { cout: 1e8, nb_cout: 2, estimee: 2e8, nb_estimees: 2 } }, lots = [{ statut: 'disponible', prix: 1e7 }];
    var prep = { verdict: 'non_recommandee', criteres: [{ etat: 'bloquant', lib: 'Couche officielle' }, { etat: 'ok', lib: 'Superficie' }] };
    var a = fonTerritoireProjection(patri, lots, prep), b = fonTerritoireProjection(patri, lots, { verdict: 'possible', criteres: [] }), c = fonTerritoireProjection(patri, lots, null);
    return { fa: a.fiab, ma: a.manques, fb: b.fiab, fc: c.fiab, vc: c.verdict, calc: a.res.central[10].lots_vendus > 0, html: fonTerritoireProjectionHtml(a) };
  });
  assert.equal(r.fa, 'signal'); assert.deepEqual(r.ma, ['Couche officielle']); assert.equal(r.fb, 'probable'); assert.equal(r.fc, 'signal'); assert.equal(r.vc, 'non_recommandee'); assert.equal(r.calc, true);
  assert.match(r.html, /Projection non recommandée : données insuffisantes/); assert.match(r.html, /Couche officielle/); assert.match(r.html, /10 ans/); assert.match(r.html, /ne les additionnez pas/); assert.match(r.html, /Calculée quand même/);
});

test('hypothèses : valeurs de départ, enregistrement validé et journalisé, aperçu non enregistré, réinitialisation', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.logAction = async function (a, b) { (window.__L = window.__L || []).push(a + ' ' + b); };
    window.dbPut = async function (s, x) { window.__W = (window.__W || 0) + 1; }; window.syncToSupabase = function () {}; window.fcDroitEcriture = function () { return true; };
    DATA.params = { id: 'main' }; DATA.parcelles = []; DATA.lots = [{ statut: 'disponible', prix: 1e7 }, { statut: 'disponible', prix: 1e7 }];
    var root = document.createElement('div'); root.id = 'fon-ter-projection-zone'; document.body.appendChild(root); fonTerritoireProjectionMaj(false);
    var def = fonTerritoireProjectionHyp().central, n = root.querySelectorAll('input[data-proj]').length;
    root.querySelector('input[data-proj="central.g"]').value = 7; fonTerritoireProjectionMaj(true);
    var apercu = FON_TER.projection.hyp.central.g, horsAperçu = (DATA.params.territoire_projection_hyp || {}).central; var champ = root.querySelector('input[data-proj="central.g"]').value;
    root.querySelector('input[data-proj="prudent.abs"]').value = 150; await fonTerritoireProjectionEnregistrer(); var refus = !(DATA.params.territoire_projection_hyp); var t1 = (window.__T || []).join('|');
    root.querySelector('input[data-proj="prudent.abs"]').value = 9; root.querySelector('input[data-proj="central.g"]').value = 7; await fonTerritoireProjectionEnregistrer();
    var sauve = fonTerritoireProjectionHyp(); var log = (window.__L || []).join('|');
    await fonTerritoireProjectionReinitialiser(); var apres = fonTerritoireProjectionHyp();
    return { def: def, n: n, apercu: apercu, horsAperçu: horsAperçu, champ: champ, refus: refus, t1: t1, sauve: [sauve.central.g, sauve.prudent.abs], log: log, apres: [apres.central.g, apres.prudent.abs] };
  });
  assert.deepEqual(r.def, { lib: 'Central', g: 5, abs: 15, portage: 1 }); assert.equal(r.n, 9); assert.equal(r.apercu, 7); assert.equal(r.horsAperçu, undefined, 'l\'aperçu n\'enregistre rien'); assert.equal(r.champ, '7');
  assert.equal(r.refus, true); assert.match(r.t1, /Hypothèses invalides/); assert.deepEqual(r.sauve, [7, 9]); assert.match(r.log, /FONCIER_PROJECTION_HYPOTHESES/); assert.deepEqual(r.apres, [5, 8]);
});

test('hypothèses corrompues dans les paramètres : retour aux valeurs de départ, pas de calcul faux', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => { DATA.params = { territoire_projection_hyp: { central: { g: -5, abs: 'abc', portage: 999 }, prudent: { g: 3 } } }; var h = fonTerritoireProjectionHyp(); return { c: h.central, p: h.prudent }; });
  assert.deepEqual(r.c, { lib: 'Central', g: 5, abs: 15, portage: 1 }); assert.equal(r.p.g, 3); assert.equal(r.p.abs, 8);
});
