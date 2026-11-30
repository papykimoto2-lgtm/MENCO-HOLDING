/* Territoire : comparaison de scénarios d'aménagement sur un même secteur (indicatif, hypothèses visibles, jamais « confirmé »). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const SECT = { zone_id: 'z1', nom: 'Bingerville Nord', ha: 10, interdit_pct: 0, pcts: { sous_condition: 0, alerte: 0, hydro: 0 }, parcelles: [] };

test('comparaison : mêmes calculs que le simulateur, classement par marge, écart vs référence, sensibilité', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((S) => {
    var c = fonTerritoireScenariosComparer(S, [{ nom: 'Lotissement 300', type: 'lotissement', prm: { prix: 20000, acq: 3000 } }, { nom: 'Lots 500', type: 'lotissement', prm: { lot: 500, prix: 22000, acq: 3000 } }, { nom: 'Collectif', type: 'collectif', prm: { acq: 3000 } }]);
    var seul = fonTerritoireSimuler(S, 'lotissement', { prix: 20000, acq: 3000 });
    return { n: c.scenarios.length, marge0: c.scenarios[0].m.marge, seul: seul.marge, rangs: c.scenarios.map(function (x) { return x.rang; }), meilleur: c.meilleur, ecart: c.scenarios.map(function (x) { return x.ecart_marge; }), sens: c.scenarios[0].sens, m0: c.scenarios[0].m.marge, notes: c.notes, fiab: c.scenarios.map(function (x) { return x.fiab; }), raisons: c.scenarios[2].raisons.join(' | ') };
  }, SECT);
  assert.equal(r.marge0, r.seul, 'le scénario est exactement le résultat du simulateur');
  assert.equal(r.n, 3); assert.equal(r.rangs[2], null, 'collectif sans prix : non classé'); assert.deepEqual(r.rangs.slice(0, 2).sort(), [1, 2]);
  assert.equal(r.ecart[0], null); assert.equal(r.ecart[2], null); assert.ok(r.sens.prix < r.m0 && r.sens.vrd < r.m0, 'sensibilité : prix −10 % et VRD +20 % dégradent la marge');
  assert.match(r.notes.join(' '), /exclus du classement/); assert.match(r.raisons, /prix de vente non renseigné/);
});

test('fiabilité : jamais « confirmé » ; « probable » seulement avec prix et acquisition saisis', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((S) => ['lotissement'].map(function () {
    var f = function (prm) { return fonTerritoireScenarioCalculer(S, { type: 'lotissement', prm: prm }).fiab; };
    return { saisi: f({ prix: 20000, acq: 3000 }), defaut: f({ acq: 3000 }), prixDefautExplicite: f({ prix: 15000, acq: 3000 }), sansAcq: f({ prix: 20000 }) };
  })[0], SECT);
  assert.deepEqual(r, { saisi: 'probable', defaut: 'signal', prixDefautExplicite: 'signal', sansAcq: 'signal' });
});

test('plafond de 4 scénarios, un seul scénario = invitation à en ajouter, typologie inconnue ignorée', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((S) => {
    var cinq = []; for (var i = 0; i < 5; i++) cinq.push({ nom: 'S' + i, type: 'lotissement', prm: { prix: 20000 + i, acq: 1 } });
    return { cinq: fonTerritoireScenariosComparer(S, cinq).scenarios.length, un: fonTerritoireScenariosComparer(S, [cinq[0]]).notes.join(' '), inconnu: fonTerritoireScenariosComparer(S, [{ type: 'tour', prm: {} }]).scenarios.length,
      equip: fonTerritoireScenariosComparer(S, [{ type: 'equipements', prm: { acq: 1 } }, cinq[0]]).notes.join(' ') };
  }, SECT);
  assert.equal(r.cinq, 4); assert.match(r.un, /au moins deux/); assert.equal(r.inconnu, 0); assert.match(r.equip, /équipements collectifs/);
});

test('affichage et interface : tableau comparatif, hypothèses, mémoriser / retirer', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((S) => {
    window.toast = function () {}; FON_TER.rech = { retenus: [S] };
    fonTerritoireSimuOuvrir('z1'); document.getElementById('fon-sim-prix').value = 20000; document.getElementById('fon-sim-acq').value = 3000; fonTerritoireSimuCalculer();
    window.prompt = function () { return 'Option A'; }; fonTerritoireScenarioAjouter();
    document.getElementById('fon-sim-lot').value = 500; fonTerritoireSimuCalculer(); window.prompt = function () { return 'Option B'; }; fonTerritoireScenarioAjouter();
    var html = document.getElementById('fon-sim-comp').innerHTML, larg = document.getElementById('fon-ter-simu').style.width, n2 = FON_TER.simu.scenarios.length;
    fonTerritoireScenarioRetirer(0); return { html: html, larg: larg, n2: n2, n1: FON_TER.simu.scenarios.length, restant: FON_TER.simu.scenarios[0].nom, apres: document.getElementById('fon-ter-simu').style.width };
  }, SECT);
  assert.equal(r.n2, 2); assert.equal(r.n1, 1); assert.equal(r.restant, 'Option B'); assert.equal(r.larg, '880px'); assert.equal(r.apres, '400px');
  assert.match(r.html, /Option A/); assert.match(r.html, /Option B/); assert.match(r.html, /Marge si prix −10 %/); assert.match(r.html, /Rang \(marge\)/); assert.match(r.html, /Hypothèses|Part constructible/); assert.match(r.html, /ne désigne pas/);
});
