/* Bilan de promotion : versements et contrats des souscripteurs rattachés au programme par le souscripteur. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function preparer(page) {
  return page.evaluate(() => {
    window.toast = function () {}; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {}; window.buildBalance = function () {}; window.buildGrandLivre = function () {};
    DATA.divisions = [{ id: 'dv1', nom: 'Div' }];
    DATA.programmes = [{ id: 'g1', nom: 'Programme A', division_id: 'dv1' }, { id: 'g2', nom: 'Programme B' }];
    DATA.lots = [{ id: 'l1', programme_id: 'g1', prix: 0, statut: 'vendu', surface: 500 }, { id: 'l2', programme_id: 'g1', prix: 0, statut: 'reserve', surface: 500 },
      { id: 'l3', programme_id: 'g1', prix: 9000000, statut: 'vendu', surface: 500, client_id: 'c3' }, { id: 'l4', programme_id: 'g1', prix: 8000000, statut: 'disponible', surface: 500 }, { id: 'l5', programme_id: 'g1', prix: 0, statut: 'vendu', surface: 500 },
      { id: 'l6', programme_id: 'g2', prix: 5000000, statut: 'vendu', surface: 500 }];
    DATA.clients = [
      { id: 'c1', nom: 'Un', statut: 'actif', programme_id: 'g1', lot_id: 'l1', montant_total: 20000000 },
      { id: 'c2', nom: 'Deux', statut: 'actif', programme_id: 'g1', montant_total: 10000000 },                      /* sans lot : par le programme du souscripteur */
      { id: 'c3', nom: 'Trois', statut: 'actif', programme_id: 'g1', lot_id: 'l3', montant_total: 12000000 },         /* contrat 12 M ≠ prix du lot 9 M : le contrat l'emporte */
      { id: 'c4', nom: 'Quatre', statut: 'resilie', programme_id: 'g1', montant_total: 99000000 },                  /* résilié : ignoré */
      { id: 'c5', nom: 'Cinq', statut: 'actif', programme_id: 'g1' },                                                /* sans montant : signalé, versements comptés */
      { id: 'c6', nom: 'Six', statut: 'actif', lot_ids: ['l6'], montant_total: 5000000 }];                          /* pas de programme_id : lot supplémentaire → programme B */
    DATA.versements = [
      { id: 'v1', client_id: 'c1', montant: 6000000, type: 'apport', date: '2026-05-01' }, { id: 'v2', client_id: 'c2', montant: 1000000, type: 'mensualite', date: '2026-05-02' },
      { id: 'v3', client_id: 'c3', montant: 3000000, type: 'mensualite', date: '2026-05-03' }, { id: 'v4', client_id: 'c5', montant: 500000, type: 'mensualite', date: '2026-05-04' },
      { id: 'v5', client_id: 'c1', montant: 50000, type: 'frais_souscription', date: '2026-05-05' },        /* frais : pas sur le prix */
      { id: 'v6', client_id: 'c1', montant: 7000000, type: 'mensualite', date: '2026-05-06', statut: 'annule' }, /* annulé */
      { id: 'v7', client_id: 'c6', montant: 2000000, type: 'apport', date: '2026-05-07' }, { id: 'v8', client_id: 'inconnu', montant: 111, type: 'apport', date: '2026-05-08' }];
    DATA.conventions = []; DATA.situations = []; DATA.cessions_foncieres = []; DATA.ecritures = []; DATA.parcelles = [];
    return true;
  });
}

test('versement et lot d\'un versement : par le souscripteur, l\'enregistrement prime', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => ({ v1: programmeDuVersement(DATA.versements[0]), v2: programmeDuVersement(DATA.versements[1]), v7: programmeDuVersement(DATA.versements[6]), v8: programmeDuVersement(DATA.versements[7]),
    porte: programmeDuVersement({ client_id: 'c1', programme_id: 'gX' }), lot1: lotDuVersement(DATA.versements[0]), lot2: lotDuVersement(DATA.versements[1]), lot7: lotDuVersement(DATA.versements[6]), rattache: _vrsRattacher({ client_id: 'c1' }), vide: _vrsRattacher({ client_id: 'inconnu' }) }));
  assert.deepEqual([r.v1, r.v2, r.v7, r.v8, r.porte], ['g1', 'g1', 'g2', '', 'gX']); assert.deepEqual([r.lot1, r.lot2, r.lot7], ['l1', '', 'l6']);
  assert.deepEqual(r.rattache, { client_id: 'c1', programme_id: 'g1', lot_id: 'l1' }); assert.deepEqual(r.vide, { client_id: 'inconnu' }, 'rien n\'est inventé');
});

test('encaissé du bilan : versements du programme via le souscripteur, hors frais et annulés', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => ({ a: bpCompute('g1').encaisse, b: bpCompute('g2').encaisse }));
  assert.equal(r.a, 6000000 + 1000000 + 3000000 + 500000); assert.equal(r.b, 2000000);
});

test('produits du bilan : contrats des souscripteurs, lots non couverts, jamais deux fois', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const b = await app.page.evaluate(() => { var x = bpCompute('g1'); return { produits: x.produits, caContrats: x.caContrats, ajust: x.ajustContrats, pot: x.produitsPotentiel, qualite: x.qualite, caLotsVendus: x.caLotsVendus }; });
  /* contrats actifs avec montant : c1 20 M + c2 10 M + c3 12 M = 42 M (c4 résilié ignoré, c5 sans montant). Lots couverts : l1 (c1, prix 0) et l3 (c3, prix 9 M). */
  assert.equal(b.caContrats, 42000000); assert.equal(b.caLotsVendus, 9000000); assert.equal(b.ajust, 42000000 - 9000000);
  assert.equal(b.produits, 42000000, '9 M du lot l3 remplacés par le contrat de 12 M : 20 + 10 + 12 ; l2 et l5 n\'ont ni prix ni contrat');
  assert.equal(b.pot, 42000000 + 8000000, 'potentiel : contrats + lot disponible l4');
  assert.deepEqual(b.qualite, { lotsSansPrix: 2, clientsSansMontant: 1, ecarts: 1, nbContrats: 3 });
});

test('programme B : lot couvert par un contrat à 5 M égal au prix du lot, aucun écart', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const b = await app.page.evaluate(() => { var x = bpCompute('g2'); return { produits: x.produits, ajust: x.ajustContrats, q: x.qualite }; });
  assert.equal(b.produits, 5000000); assert.equal(b.ajust, 0); assert.deepEqual(b.q, { lotsSansPrix: 0, clientsSansMontant: 0, ecarts: 0, nbContrats: 1 });
});

test('affichage : ligne « contrats souscripteurs » et alertes de qualité de données', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var sel = document.getElementById('bp-programme'); sel.innerHTML = '<option value="g1">A</option>'; sel.value = 'g1'; bpRender();
    return { produits: document.getElementById('bp-produits').textContent, alertes: document.getElementById('bp-alertes').textContent };
  });
  assert.match(r.produits, /Contrats souscripteurs \(3\)/); assert.match(r.alertes, /2 lot\(s\) vendu\(s\) ou réservé\(s\) sans prix ni contrat/); assert.match(r.alertes, /1 souscripteur\(s\) du programme sans montant de contrat/); assert.match(r.alertes, /1 lot\(s\) dont le prix diffère/);
});

test('création d\'un versement : programme et lot portés par l\'enregistrement et par l\'écriture', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    window.requireCompteDefaut = function (k) { return k === 'client_lots' ? '4111' : '571'; }; window._compteCaisseSouscripteurs = function () { return '571'; };
    var v = _vrsRattacher({ id: 'vn', client_id: 'c1', montant: 1000, mode: 'especes', type: 'apport', date: '2026-06-01', ref: 'VRS-1' }); var e = await genererEcritureVersement(v);
    var h = { id: 'vh', client_id: 'c6', montant: 1000, mode: 'especes', type: 'apport', date: '2026-06-01', ref: 'VRS-2' }; var e2 = await genererEcritureVersement(h);   /* ancien versement sans champs : l'écriture les déduit */
    return { v: [v.programme_id, v.lot_id], e: [e.programme_id, e.lot_id, e.division], e2: [e2.programme_id, e2.lot_id], h: [h.programme_id, h.lot_id] };
  });
  assert.deepEqual(r.v, ['g1', 'l1']); assert.deepEqual(r.e, ['g1', 'l1', 'dv1']); assert.deepEqual(r.e2, ['g2', 'l6']); assert.deepEqual(r.h, [undefined, undefined], 'l\'écriture ne modifie pas le versement');
});
