/* Territoire : tarification en lot des lots sans prix — jamais de prix inventé, jamais de lot réservé/vendu touché, aperçu puis application journalisée. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function jeu(page) {
  await page.evaluate(() => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.logAction = async function (a, b) { (window.__L = window.__L || []).push(a + ' ' + b); };
    window.dbPut = async function (s, r) { (window.__W = window.__W || []).push(s + ':' + r.id); }; window.syncToSupabase = function () {}; window.userCanAccess = function () { return true; }; window.confirm = function () { return true; };
    DATA.programmes = [{ id: 'g1', nom: 'Programme Un' }, { id: 'g2', nom: 'Programme Deux' }];
    var L = function (id, o) { return Object.assign({ id: id, numero: id, programme_id: 'g1', statut: 'disponible', surface: 300, prix: 0, prix_m2: 0, type: 'terrain', notes: 'garde-moi' }, o); };
    DATA.lots = [L('a'), L('b', { surface: 500 }), L('c', { prix: 5000000 }), L('d', { statut: 'reserve' }), L('e', { client_id: 'cl1' }), L('f', { statut: 'vendu' }), L('g', { surface: 0 }), L('h', { programme_id: 'g2' }), L('i', { programme_id: 'g2', prix_m2: 18000 })];
  });
}

test('plan : seuls les lots disponibles, sans prix, avec surface ; réservés, vendus, rattachés exclus et comptés ; sans prix saisi : rien', async () => {
  const app = await ouvrirApp(); await jeu(app.page);
  const r = await app.page.evaluate(() => { var sans = fonTerritoireTarifLotsPlan(DATA.lots, DATA.programmes, {}), avec = fonTerritoireTarifLotsPlan(DATA.lots, DATA.programmes, { g1: 20000 }); return { sans: sans.nb, sansG: sans.programmes.map((g) => [g.nom, g.n, g.m2, g.sans_surface]), ign: sans.ignores, avec: avec.nb, props: avec.programmes[0].propositions.map((x) => [x.id, x.prix]), total: avec.total }; });
  assert.equal(r.sans, 0, 'aucun prix inventé'); assert.deepEqual(r.sansG, [['Programme Un', 2, 800, 1], ['Programme Deux', 1, 300, 0]]);
  assert.deepEqual(r.ign, { reserves: 2, vendus: 1, sans_surface: 1 }); assert.equal(r.avec, 2); assert.deepEqual(r.props, [['a', 6000000], ['b', 10000000]]); assert.equal(r.total, 16000000);
});

test('application : seuls les lots du plan sont tarifés, autres champs conservés, journal ; rien d\'autre ne bouge', async () => {
  const app = await ouvrirApp(); await jeu(app.page);
  const r = await app.page.evaluate(async () => {
    var avant = JSON.parse(JSON.stringify(DATA.lots)), n = await fonTerritoireTarifLotsAppliquer({ g1: 20000, g2: 15000 }), get = (id) => DATA.lots.filter((l) => l.id === id)[0];
    var chg = DATA.lots.filter((l, i) => JSON.stringify(l) !== JSON.stringify(avant[i])).map((l) => l.id);
    return { n: n, chg: chg, a: [get('a').prix, get('a').prix_m2, get('a').prix_mode, get('a').notes], h: get('h').prix, c: get('c').prix, i: get('i').prix_m2, w: (window.__W || []).join(','), log: (window.__L || []).join('|') };
  });
  assert.equal(r.n, 3); assert.deepEqual(r.chg.sort(), ['a', 'b', 'h']); assert.deepEqual(r.a, [6000000, 20000, 'm2', 'garde-moi']); assert.equal(r.h, 4500000); assert.equal(r.c, 5000000); assert.equal(r.i, 18000);
  assert.equal(r.w, 'lots:a,lots:b,lots:h'); assert.match(r.log, /LOTS_TARIFICATION_GROUPEE 3 lot\(s\)/); assert.match(r.log, /Programme Un 20000 F\/m² \(2\)/);
});

test('droit : sans accès aux lots, rien n\'est écrit ; sans prix saisi, message', async () => {
  const app = await ouvrirApp(); await jeu(app.page);
  const r = await app.page.evaluate(async () => { window.userCanAccess = function () { return false; }; var n1 = await fonTerritoireTarifLotsAppliquer({ g1: 1 }); window.userCanAccess = function () { return true; }; var n2 = await fonTerritoireTarifLotsAppliquer({}); return { n1: n1, n2: n2, w: (window.__W || []).length, t: (window.__T || []).join('|') }; });
  assert.equal(r.n1, 0); assert.equal(r.n2, 0); assert.equal(r.w, 0); assert.match(r.t, /ne permet pas/); assert.match(r.t, /Aucun lot à tarifer/);
});

test('interface : fenêtre avec saisie par programme, aperçu en direct, application ; bouton dans la préparation', async () => {
  const app = await ouvrirApp(); await jeu(app.page);
  const r = await app.page.evaluate(async () => {
    fonTerritoireTarifLotsOuvrir(); var el = document.getElementById('fon-tarif-lots'), sans = el.innerHTML;
    var inp = el.querySelector('input[data-prog="g1"]'); inp.value = 20000; fonTerritoireTarifLotsRender(fonTerritoireTarifLotsPrix()); var apercu = document.getElementById('fon-tarif-lots').innerHTML;
    await fonTerritoireTarifLotsConfirmer(); var ferme = !document.getElementById('fon-tarif-lots');
    var prep = fonTerritoirePreparationHtml(fonTerritoirePreparation([], { n: 0, valeur: {} }, [], [], [{ id: 'z', statut: 'disponible' }]));
    return { sans: sans, apercu: apercu, ferme: ferme, prep: prep, prix: DATA.lots.filter((l) => l.id === 'a')[0].prix };
  });
  assert.match(r.sans, /Programme Un/); assert.match(r.sans, /Aucun prix n'est inventé/); assert.match(r.sans, /0 lot\(s\) seront tarifés/); assert.match(r.apercu, /2 lot\(s\) seront tarifés pour <b>16\D000\D000 FCFA/);
  assert.match(r.apercu, /2 réservé\(s\)\/rattaché\(s\), 1 vendu\(s\)/); assert.equal(r.ferme, true); assert.equal(r.prix, 6000000); assert.match(r.prep, /Tarifer les lots sans prix/);
});
