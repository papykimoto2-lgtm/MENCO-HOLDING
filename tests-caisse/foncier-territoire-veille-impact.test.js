/* Veille élargie : impact d'un import / d'une activation / d'un repositionnement sur les parcelles MENCO, justifié par la source. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const carre = (lat, lng, d) => [[lat, lng], [lat, lng + d], [lat + d, lng + d], [lat + d, lng]];
const poly = (lat0, lng0, lat1, lng1) => [[lng0, lat0], [lng1, lat0], [lng1, lat1], [lng0, lat1], [lng0, lat0]];
const gj = (items) => JSON.stringify({ type: 'FeatureCollection', features: items.map(([nom, ring]) => ({ type: 'Feature', properties: { nom: nom, categorie: 'interdit' }, geometry: { type: 'Polygon', coordinates: [ring] } })) });

async function preparer(page, type) {
  return page.evaluate(async function (a) {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.userPeutSurStore = function () { return true; }; window.fcDroitEcriture = function () { return true; };
    window.fcDb = async function () { return true; }; window.dbPut = async function () { return true; }; window.dbDelete = async function () { return true; }; window.deleteFromSupabase = function () {}; window.syncToSupabase = function () {};
    window.confirm = function () { return true; }; window.fcEstAdmin = function () { return true; }; window.__L = []; window.logAction = function (x, y) { window.__L.push(x + '|' + y); };
    APP.currentUser = { id: 'u1', nom: 'Admin' };
    DATA.couches_territoriales = [{ id: 'cx', reference: 'C1', nom: 'Couche test', type: a.type, version: '1', statut: 'officiel', source: 'Arrêté 2023-14', date_source: '2023-05-01' }];
    DATA.zones_territoriales = []; DATA.secteurs_veille = []; DATA.audits_fonciers = [];
    DATA.parcelles = [{ id: 'p1', ref: 'P-TOUCHEE', geo_polygon: a.p1 }, { id: 'p2', ref: 'P-LIBRE', geo_polygon: a.p2 }, { id: 'p3', ref: 'P-SANS-CONTOUR' }];
    return true;
  }, { type: type, p1: carre(5.3500, -4.0000, 0.0005), p2: carre(5.4000, -4.0000, 0.0005) });
}

test('impact pur : plus exposée / allégée / non comparable', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => fonTerritoireImpact(
    { a: { ref: 'A', niveau: 'aucun', pct: 0 }, b: { ref: 'B', niveau: 'critique', pct: 50, zone: 'Z', couche: 'C' }, c: { ref: 'C', niveau: 'contour' }, d: { ref: 'D', niveau: 'info' } },
    { a: { ref: 'A', niveau: 'critique', pct: 80, zone: 'Forêt', couche: 'Protégées' }, b: { ref: 'B', niveau: 'info', pct: 0 }, c: { ref: 'C', niveau: 'critique', pct: 10 }, d: { ref: 'D', niveau: 'info' } }));
  assert.deepEqual(r.aggravees.map(x => [x.ref, x.de, x.a, x.zone]), [['A', 'aucun', 'critique', 'Forêt']]); assert.deepEqual(r.ameliorees.map(x => x.ref), ['B']);
  assert.equal(r.compares, 3, 'la parcelle sans contour (C) n\'est pas comparée'); assert.equal(r.nb_aggravees, 1);
});

test('lecture des changements selon le type de couche, avec la source', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    var cmp = { ajoutees: ['Autoroute du Nord'], supprimees: [], modifiees: [], nb_ajoutees: 1, nb_supprimees: 0, nb_modifiees: 0 }, src = { source: 'Décret 12', version: '2', date_source: '2024-01-01' };
    return [fonTerritoireLectureChangements(Object.assign({ type: 'infrastructure' }, src), cmp), fonTerritoireLectureChangements(Object.assign({ type: 'protegee' }, src), { ajoutees: [], supprimees: [], modifiees: ['Forêt'], nb_ajoutees: 0, nb_supprimees: 0, nb_modifiees: 1 }), fonTerritoireLectureChangements({ type: 'sduga' }, null)];
  });
  assert.match(r[0][0], /Nouvelles infrastructures : 1 \(Autoroute du Nord\) — source : Décret 12, version 2 du 2024-01-01/); assert.match(r[1][0], /Périmètres protégés/); assert.deepEqual(r[2], []);
});

test('import d\'une nouvelle version : la parcelle devenue exposée est signalée avec zone, couche, source', async () => {
  const app = await ouvrirApp(); await preparer(app.page, 'protegee');
  const r = await app.page.evaluate(async (A) => {
    await fonTerritoireImporter('cx', A.v1, { sansConfirmation: true });                                   /* v1 : forêt loin des parcelles */
    DATA.couches_territoriales[0].version = '2'; await fonTerritoireImporter('cx', A.v2, { sansConfirmation: true });   /* v2 : forêt qui recouvre P-TOUCHEE */
    var c = DATA.couches_territoriales[0], j = c.journal_veille[0];
    return { n: c.journal_veille.length, cause: j.cause, ag: j.impact.aggravees.map(x => [x.ref, x.de, x.a, x.zone, x.couche]), cmp: j.impact.compares, lecture: j.lecture, src: [j.source, j.version], html: fonTerritoireHistoriqueHtml(c), toast: window.__T.join(' | '), log: window.__L.filter(x => /IMPACT/.test(x)).length };
  }, { v1: gj([['Forêt', poly(5.30, -4.10, 5.31, -4.09)]]), v2: gj([['Forêt', poly(5.349, -4.001, 5.352, -3.998)]]) });
  assert.equal(r.n, 2); assert.equal(r.cause, 'Nouvelle version importée'); assert.deepEqual(r.ag, [['P-TOUCHEE', 'aucun', 'critique', 'Forêt', 'Couche test']]); assert.equal(r.cmp, 2, 'P-LIBRE et P-TOUCHEE comparées, pas la parcelle sans contour');
  assert.match(r.lecture.join(' '), /Périmètres protégés/); assert.deepEqual(r.src, ['Arrêté 2023-14', '2']); assert.match(r.html, /Évolutions et impact sur le portefeuille/); assert.match(r.html, /P-TOUCHEE/); assert.match(r.html, /Arrêté 2023-14/);
  assert.match(r.toast, /1 parcelle\(s\) MENCO plus exposée\(s\)/); assert.equal(r.log, 2);
});

test('activation d\'une couche : parcelle exposée à l\'activation, allégée à la désactivation', async () => {
  const app = await ouvrirApp(); await preparer(app.page, 'protegee');
  const r = await app.page.evaluate(async (A) => {
    /* une autre couche active, loin des parcelles : sans couche active le niveau est « non contrôlable », donc non comparable */
    DATA.couches_territoriales.push({ id: 'cy', reference: 'C2', nom: 'Autre couche', type: 'sduga', version: '1', statut: 'officiel', source: 'X', date_source: '2023-01-01', actif: true });
    DATA.zones_territoriales.push({ id: 'zy', couche_id: 'cy', nom: 'Loin', categorie: 'info', anneaux: [[[5.9, -4.5], [5.9, -4.49], [5.91, -4.49], [5.91, -4.5]]], bbox: [5.9, -4.5, 5.91, -4.49] });
    await fonTerritoireImporter('cx', A.v, { sansConfirmation: true }); var c = DATA.couches_territoriales[0];
    c.actif = false; await fonTerritoireBasculer('cx'); var on = c.journal_veille[0];
    await fonTerritoireBasculer('cx'); var off = c.journal_veille[0];
    return { on: [on.cause, on.impact.nb_aggravees, on.impact.nb_ameliorees], off: [off.cause, off.impact.nb_aggravees, off.impact.nb_ameliorees] };
  }, { v: gj([['Forêt', poly(5.349, -4.001, 5.352, -3.998)]]) });
  assert.deepEqual(r.on, ['Couche activée', 1, 0]); assert.deepEqual(r.off, ['Couche désactivée', 0, 1]);
});

test('repositionnement : la parcelle sortie de la zone est signalée comme allégée', async () => {
  const app = await ouvrirApp(); await preparer(app.page, 'protegee');
  const r = await app.page.evaluate(async (A) => {
    window.fonTerritoireVeille = async function () { return { changes: 0 }; }; window.fonTerritoireRender = function () {}; window.fonTerritoireDonnees = function () {};
    await fonTerritoireImporter('cx', A.v, { sansConfirmation: true }); var c = DATA.couches_territoriales[0];
    fonTerritoireRepositionOuvrir('cx'); document.getElementById('fon-rep-dy').value = '3000'; fonTerritoireRepositionLire(); document.getElementById('fon-rep-motif').value = 'test';
    await fonTerritoireRepositionAppliquer(); var j = c.journal_veille[0];
    return { cause: j.cause, am: j.impact.ameliorees.map(x => [x.ref, x.de, x.a]), dec: !!c.decalage };
  }, { v: gj([['Forêt', poly(5.349, -4.001, 5.352, -3.998)]]) });
  assert.match(r.cause, /Couche repositionnée/); assert.deepEqual(r.am, [['P-TOUCHEE', 'critique', 'aucun']]); assert.equal(r.dec, true);
});
