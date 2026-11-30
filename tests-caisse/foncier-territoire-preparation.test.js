/* Territoire : état de préparation des données avant toute projection (aucune projection produite). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const L = (o) => Object.assign({ sans_contour: false, sans_superficie: false, datum_a_confirmer: false }, o);
const COUCHE = (o) => Object.assign({ id: 'c', nom: 'C', type: 'sduga', statut: 'officiel', source: 'Décret', date_source: '2023-01-01', version: '1' }, o);

test('rien de chargé : projection non recommandée, critères bloquants nommés avec leur remède', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => { DATA.lots = []; DATA.cessions_foncieres = []; var R = fonTerritoirePreparation([], { n: 0, valeur: {} }, [], [], []); return { v: R.verdict, b: R.bloquants, ids: R.criteres.filter((c) => c.etat === 'bloquant').map((c) => c.id), act: R.criteres.every((c) => c.etat === 'ok' || (c.pourquoi && c.action)) }; });
  assert.equal(r.v, 'non_recommandee'); assert.ok(r.ids.includes('couches') && r.ids.includes('officiel') && r.ids.includes('routes') && r.ids.includes('comparables')); assert.equal(r.act, true);
});

test('seuils : ≥ 80 % = partiel, en dessous = bloquant ; datum à confirmer et zones en doublon détectés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(([c]) => {
    var mk = function (o) { return Object.assign({ sans_contour: false, sans_superficie: false, datum_a_confirmer: false }, o); }; 
    DATA.lots = []; DATA.cessions_foncieres = [];
    var lignes = []; for (var i = 0; i < 10; i++) lignes.push(mk({ datum_a_confirmer: i < 3, sans_contour: i < 1 }));      /* datum : 7/10 = 70 % → bloquant ; contour : 9/10 → partiel */
    var z = { id: 'z1', couche_id: 'c', nom: 'Zone B', bbox: [5.0, -4.0, 5.2, -3.8] }, zones = [z, Object.assign({}, z, { id: 'z2' }), { id: 'z3', couche_id: 'c', nom: 'Autre', bbox: [5.0, -4.0, 5.2, -3.8] }];
    var R = fonTerritoirePreparation(lignes, { n: 10, valeur: { nb_cout: 10 } }, [c], zones, []), g = function (id) { return R.criteres.filter((x) => x.id === id)[0]; };
    return { contour: g('contour').etat, datum: g('datum').etat, datumPct: g('datum').pct, dbl: g('doublons').etat, dblTxt: g('doublons').pourquoi, cout: g('cout').etat, doublonsFn: fonTerritoireZonesDoublons(zones) };
  }, [COUCHE()]);
  assert.equal(r.contour, 'partiel'); assert.equal(r.datum, 'bloquant'); assert.equal(r.datumPct, 70); assert.equal(r.dbl, 'partiel'); assert.match(r.dblTxt, /1 zone\(s\) en doublon/); assert.equal(r.doublonsFn, 1); assert.equal(r.cout, 'ok');
});

test('verdict : « avec réserves » quand il ne reste que du partiel ; « possible » quand tout est ok', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(([c, route, pop]) => {
    var mk = function (o) { return Object.assign({ sans_contour: false, sans_superficie: false, datum_a_confirmer: false }, o); }; 
    DATA.cessions_foncieres = []; DATA.lots = []; for (var i = 0; i < 6; i++) DATA.lots.push({ id: 'l' + i, type: 'terrain', surface: 100, prix: 2000000, prix_m2: 20000 });
    var bon = []; for (var j = 0; j < 10; j++) bon.push(mk({}));
    var tout = fonTerritoirePreparation(bon, { n: 10, valeur: { nb_cout: 10 } }, [c, route, pop], [{ id: 'z', couche_id: 'c', nom: 'A', bbox: [5, -4, 5.1, -3.9] }], DATA.lots);
    var res = fonTerritoirePreparation(bon.map((l, i) => mk({ sans_contour: i === 0 })), { n: 10, valeur: { nb_cout: 10 } }, [c, route, pop], [], DATA.lots);
    var html = fonTerritoirePreparationHtml(tout), html2 = fonTerritoirePreparationHtml(res);
    return { tout: tout.verdict, res: res.verdict, html: html, html2: html2, blo: res.bloquants };
  }, [COUCHE(), COUCHE({ id: 'r', type: 'infrastructure', nom: 'Routes' }), COUCHE({ id: 'pp', type: 'population', statut: 'indicatif', nom: 'Densité' })]);
  assert.equal(r.tout, 'possible'); assert.equal(r.res, 'reserves'); assert.equal(r.blo, 0);
  assert.match(r.html, /Données suffisantes pour une projection/); assert.match(r.html2, /Projection possible avec réserves/); assert.match(r.html2, /Parcelles avec contour/); assert.match(r.html, /Aucune projection n'est produite/);
});

test('comparables : moins de 5 = bloquant sous 40 %, partiel au-delà ; lots sans prix signalés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(([c]) => {
    var mk = function (o) { return Object.assign({ sans_contour: false, sans_superficie: false, datum_a_confirmer: false }, o); }; 
    DATA.cessions_foncieres = []; DATA.lots = [{ id: 'a', type: 'terrain', surface: 100, prix: 1, prix_m2: 20000 }, { id: 'b', type: 'terrain', surface: 100, prix: 1, prix_m2: 21000 }, { id: 'c', type: 'terrain', surface: 100, prix: 1, prix_m2: 22000 }, { id: 'd', type: 'terrain', surface: 100 }];
    var R = fonTerritoirePreparation([mk({})], { n: 1, valeur: { nb_cout: 1 } }, [c], [], DATA.lots), g = function (id) { return R.criteres.filter((x) => x.id === id)[0]; };
    return { comp: g('comparables'), lots: g('prix_lots') };
  }, [COUCHE()]);
  assert.equal(r.comp.ok, 3); assert.equal(r.comp.etat, 'partiel'); assert.equal(r.lots.ok, 3); assert.equal(r.lots.total, 4); assert.equal(r.lots.etat, 'bloquant', '75 % < 80 %');
});

test('compléter depuis l\'interface : chaque manque mène à l\'écran qui le corrige (fiche sur le bon onglet, couches, lots)', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(([c]) => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; };
    DATA.parcelles = [{ id: 'pa1', ref: 'P-A', statut: 'acquis', superficie: 0 }, { id: 'pa2', ref: 'P-B', statut: 'acquis', superficie: 500, prix_acq: 1000000, bornes: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }] }]; DATA.lots = []; DATA.cessions_foncieres = [];
    var lignes = [{ id: 'pa1', ref: 'P-A', sans_contour: true, sans_superficie: true, datum_a_confirmer: false }, { id: 'pa2', ref: 'P-B', sans_contour: false, sans_superficie: false, datum_a_confirmer: true }];
    var P = fonTerritoirePatrimoine(DATA.parcelles), R = fonTerritoirePreparation(lignes, P, [c], [], DATA.lots), g = function (id) { return R.criteres.filter((x) => x.id === id)[0]; };
    var html = fonTerritoirePreparationHtml(R), ouvert = []; window.openParcelle = function (id) { ouvert.push('ouvre:' + id); }; window.switchTab = function (m, t) { ouvert.push('onglet:' + t); };
    fonTerritoireCompleter('pa1', 'financier'); fonTerritoireCompleter('inconnu', 'financier');
    return { cout: g('cout').manquants.map((m) => m.ref), contour: g('contour').manquants.map((m) => m.ref), contourOnglet: g('contour').onglet, datumOnglet: g('datum').onglet, supOnglet: g('superficie').onglet, coutOnglet: g('cout').onglet, couches: g('officiel').aller.js, lots: g('prix_lots').aller && g('prix_lots').aller.js, html: html, ouvert: ouvert, toast: (window.__T || []).join('|') };
  }, [{ id: 'c', nom: 'C', type: 'sduga', statut: 'indicatif', source: 'x', date_source: '2023-01-01', version: '1' }]);
  assert.deepEqual(r.cout, ['P-A']); assert.deepEqual(r.contour, ['P-A']); assert.equal(r.contourOnglet, 'bornage'); assert.equal(r.datumOnglet, 'identification'); assert.equal(r.supOnglet, 'identification'); assert.equal(r.coutOnglet, 'financier');
  assert.match(r.couches, /tab:territoire/); assert.match(r.lots, /goTo\('lots'\)/);
  assert.match(r.html, /fonTerritoireCompleter\('pa1','financier'\)/); assert.match(r.html, /✏️ P-A/); assert.match(r.html, /Ouvrir les couches/); assert.match(r.html, /Ouvrir les lots/);
  assert.deepEqual(r.ouvert, ['ouvre:pa1', 'onglet:financier']); assert.match(r.toast, /Parcelle introuvable/);
});

test('file de saisie : « Compléter une par une » enchaîne les fiches, une par enregistrement, sans contourner l\'enregistrement habituel', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; }; window.fonTerritoireTableauMaj = function () { window.__maj = 1; };
    DATA.parcelles = ['a', 'b', 'c'].map((id) => ({ id: id, ref: 'P-' + id, statut: 'acquis' })); var ouv = []; window.openParcelle = function (id) { ouv.push(id); }; window.switchTab = function (m, t) { ouv.push('@' + t); };
    var html = fonTerritoirePreparationHtml(fonTerritoirePreparation(DATA.parcelles.map((p) => ({ id: p.id, ref: p.ref, sans_contour: false, sans_superficie: false, datum_a_confirmer: false })), { n: 3, sans_cout: DATA.parcelles.map((p) => ({ id: p.id, ref: p.ref })), valeur: { nb_cout: 0 } }, [], [], []));
    fonTerritoireCompleterFile(['a', 'b', 'c'], 'financier'); var apres0 = ouv.slice();
    fonTerritoireCompleterSuite('zzz'); var horsFile = ouv.length;                         /* enregistrement d'une parcelle hors file : rien */
    fonTerritoireCompleterSuite('a'); await new Promise((r) => setTimeout(r, 300)); var apresA = ouv.slice();
    fonTerritoireCompleterSuite('b'); await new Promise((r) => setTimeout(r, 300)); fonTerritoireCompleterSuite('c');
    return { html: html, apres0: apres0, horsFile: horsFile, apresA: apresA, fin: FON_TER.fileCompl, maj: window.__maj, t: (window.__T || []).join('|') };
  });
  assert.match(r.html, /Compléter une par une \(3\)/); assert.match(r.html, /fonTerritoireCompleterFile\(\[/);
  assert.deepEqual(r.apres0, ['a', '@financier']); assert.equal(r.horsFile, 2); assert.deepEqual(r.apresA.slice(2), ['b', '@financier']);
  assert.equal(r.fin, null); assert.equal(r.maj, 1); assert.match(r.t, /2 restante\(s\) sur 3/); assert.match(r.t, /1 restante\(s\) sur 3/); assert.match(r.t, /Toutes les fiches de la file sont saisies/);
});
