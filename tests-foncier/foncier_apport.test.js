/* Foncier — apport d'un terrain au capital d'une société : écritures chez l'apporteur et le bénéficiaire, plus-value, prime, reprise de dépréciation, verrous, annulation. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

async function amorcer(page, mode) {
  await page.evaluate(function (mode) {
    DATA.params.comptes_defaut = Object.assign({}, DATA.params.comptes_defaut, { terrain_contrepartie: '401', parcelle_immo: '221', cession_vnc: '812', terrain_stock: '335', terrain_achat: '601', terrain_variation: '6031',
      client_foncier: '4111', cession_produit: '822', cession_produit_immo: '822', cession_produit_stock: '701', deprec_terrain_immo: '2921', deprec_terrain_stock: '3911', deprec_dotation: '6913', deprec_reprise: '7913',
      apport_titres: '2611', apport_capital: '1013', apport_prime: '1052' });
    DATA.ecritures = []; DATA.cessions_foncieres = []; DATA.af_operations = []; DATA.valeurs_venales_fonciers = []; DATA.apports_capital_fonciers = [];
    DATA.divisions = [{ id: 'dA', nom: 'Division A' }, { id: 'dB', nom: 'Société B' }];
    DATA.programmes = [{ id: 'pg1', nom: 'Prog', division_id: 'dA' }];
    DATA.parcelles = [{ id: 'pc1', ref: 'PARC-1', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 10000, prix_acq: 10000000, traitement_compta: mode || 'immobilisation', date_acquisition: '2025-03-10', programme_id: 'pg1' }];
    window.__l = function (e) { return e.lignes.map(function (l) { return l.sens + l.compte + ':' + l.montant; }); };
  }, mode);
  await page.evaluate(async function () { await comptabiliserAcquisitionParcelle(DATA.parcelles[0]); });
}
const O = (extra) => Object.assign({ parcelle_id: 'pc1', date: '2026-06-30', beneficiaire_division: 'dB', valeur_apport: 15000000, capital_nominal: 12000000, rapport_ref: 'CAA-2026-04' }, extra || {});

test('immobilisation : sortie à la valeur nette, titres à la valeur d\'apport, capital + prime chez le bénéficiaire', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function (o) {
      const x = await fonApComptabiliser(o), E = function (id) { return DATA.ecritures.filter(function (e) { return e.id === id + x.apport.id; })[0]; };
      const sortie = E('ecr_apport_sortie_'), titres = E('ecr_apport_titres_'), recu = E('ecr_apport_recu_');
      return { ok: x.ok, pv: x.plusvalue, s: [__l(sortie), sortie.division, sortie._auto], t: [__l(titres), titres.division], r: [__l(recu), recu.division, recu._auto], reprise: !!E('ecr_apport_reprise_'), visa: !!sortie.valide_le, pc: DATA.parcelles[0].apport_capital_id === x.apport.id, reste: fonParcelleResteCessible(DATA.parcelles[0]) };
    }, O());
    assert.equal(r.ok, true); assert.equal(r.pv, 5000000);
    assert.deepEqual(r.s, [['D812:10000000', 'C221:10000000'], 'dA', 'sortie_parcelle_immobilisation']); assert.deepEqual(r.t, [['D2611:15000000', 'C822:15000000'], 'dA']);
    assert.deepEqual(r.r, [['D221:15000000', 'C1013:12000000', 'C1052:3000000'], 'dB', 'apport_reception_immo']); assert.equal(r.reprise, false); assert.equal(r.visa, false); assert.equal(r.pc, true); assert.equal(r.reste, 0);
  } finally { await app.fermer(); }
});

test('stock : sortie D 6031 / C 335, produit 701, réception en stock chez le bénéficiaire', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function (o) {
      const x = await fonApComptabiliser(Object.assign(o, { valeur_apport: 10000000, capital_nominal: 10000000 }));
      const E = function (id) { return DATA.ecritures.filter(function (e) { return e.id === id + x.apport.id; })[0]; };
      return { s: __l(E('ecr_apport_sortie_')), t: __l(E('ecr_apport_titres_')), r: __l(E('ecr_apport_recu_')), pv: x.plusvalue };
    }, O());
    assert.deepEqual(r.s, ['D6031:10000000', 'C335:10000000']); assert.deepEqual(r.t, ['D2611:10000000', 'C701:10000000']);
    assert.deepEqual(r.r, ['D601:10000000', 'D335:10000000', 'C1013:10000000', 'C6031:10000000']); assert.equal(r.pv, 0);
  } finally { await app.fermer(); }
});

test('dépréciation constatée : reprise à l\'apport, plus-value sur la valeur nette, pas de double reprise à la clôture', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function (o) {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      await fonDepComptabiliser(DATA.parcelles[0], 2025);                   // dépréciation 2 000 000 au 31/12/2025
      const x = await fonApComptabiliser(o), rep = DATA.ecritures.filter(function (e) { return e.id === 'ecr_apport_reprise_' + x.apport.id; })[0];
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 100 });
      const cl = fonDepCalculer(DATA.parcelles[0], 2026);
      return { pv: x.plusvalue, rep: __l(rep), net: x.apport.valeur_nette, cl: [cl.statut, cl.delta, cl.existante, cl.surface] };
    }, O());
    assert.equal(r.net, 8000000); assert.equal(r.pv, 7000000); assert.deepEqual(r.rep, ['D2921:2000000', 'C7913:2000000']); assert.deepEqual(r.cl, ['a_jour', 0, 0, 0]);
  } finally { await app.fermer(); }
});

test('contrôles : capital > valeur, rapport manquant, bénéficiaire absent, parcelle déjà apportée, compte mal classé', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function (o) {
      const n0 = DATA.ecritures.length, e = [];
      e.push((await fonApComptabiliser(Object.assign({}, o, { capital_nominal: 16000000 }))).erreur);
      e.push((await fonApComptabiliser(Object.assign({}, o, { rapport_ref: ' ' }))).erreur);
      e.push((await fonApComptabiliser(Object.assign({}, o, { beneficiaire_division: '', beneficiaire_nom: '' }))).erreur);
      e.push((await fonApComptabiliser(Object.assign({}, o, { beneficiaire_division: 'dA' }))).erreur);
      DATA.params.comptes_defaut.apport_capital = '4111'; e.push((await fonApComptabiliser(o)).erreur);
      const nApres = DATA.ecritures.length; DATA.params.comptes_defaut.apport_capital = '1013';
      const ok = await fonApComptabiliser(o), dbl = await fonApComptabiliser(o);
      return { e: e, rien: nApres === n0, ok: ok.ok, dbl: dbl.erreur };
    }, O());
    assert.match(r.e[0], /Capital nominal/); assert.match(r.e[1], /commissaire aux apports/); assert.match(r.e[2], /bénéficiaire/); assert.match(r.e[3], /détient déjà/); assert.match(r.e[4], /non conforme/);
    assert.equal(r.rien, true); assert.equal(r.ok, true); assert.match(r.dbl, /déjà enregistré/);
  } finally { await app.fermer(); }
});

test('société tierce : écritures chez l\'apporteur seulement ; annulation retire les brouillons, refusée si une pièce est visée', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function (o) {
      const x = await fonApComptabiliser(Object.assign({}, o, { beneficiaire_division: '', beneficiaire_nom: 'SCI Externe' }));
      const n = DATA.ecritures.filter(function (e) { return e.apport_id === x.apport.id; }).length;
      const e = DATA.ecritures.filter(function (z) { return z.id === 'ecr_apport_titres_' + x.apport.id; })[0]; e.valide_le = '2026-07-01';
      const refus = await fonApAnnuler(x.apport.id); delete e.valide_le;
      const an = await fonApAnnuler(x.apport.id);
      const nApres = DATA.ecritures.filter(function (z) { return z.apport_id === x.apport.id; }).length;
      const nouveau = await fonApComptabiliser(o);
      return { n: n, refus: refus.erreur, an: an.ok, nApres: nApres, lib: DATA.parcelles[0].apport_capital_id === nouveau.apport.id, nouveau: nouveau.ok };
    }, O());
    assert.equal(r.n, 2); assert.match(r.refus, /visée/); assert.equal(r.an, true); assert.equal(r.nApres, 0); assert.equal(r.nouveau, true); assert.equal(r.lib, true);
  } finally { await app.fermer(); }
});

test('écran : formulaire, aperçu de la plus-value et de la prime', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      fonApOuvrir();
      document.getElementById('ap-parc').value = 'pc1'; fonApRendre();
      document.getElementById('ap-val').value = 15000000; document.getElementById('ap-cap').value = 12000000; fonApApercu();
      return document.getElementById('ap-apercu').textContent;
    });
    assert.match(r, /Prime d'apport/); assert.match(r, /Plus-value chez l'apporteur/); assert.match(r, /5[\s\u202f\u00a0]?000[\s\u202f\u00a0]?000/);
  } finally { await app.fermer(); }
});
