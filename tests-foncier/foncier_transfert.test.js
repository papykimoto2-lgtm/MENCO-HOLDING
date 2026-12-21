/* Foncier — transfert stock ↔ immobilisation : écriture neutre au coût, conditions, annulation, enchaînement avec dépréciation et sortie. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

async function amorcer(page, mode) {
  await page.evaluate(function (mode) {
    DATA.params.comptes_defaut = Object.assign({}, DATA.params.comptes_defaut, { terrain_contrepartie: '401', parcelle_immo: '221', cession_vnc: '812', terrain_stock: '335', terrain_achat: '601', terrain_variation: '6031',
      client_foncier: '4111', cession_produit: '822', cession_produit_immo: '822', cession_produit_stock: '701', deprec_terrain_immo: '2921', deprec_terrain_stock: '3911', deprec_dotation: '6913', deprec_reprise: '7913',
      apport_titres: '2611', apport_capital: '1013', apport_prime: '1052', transfert_production_immo: '722' });
    DATA.ecritures = []; DATA.cessions_foncieres = []; DATA.af_operations = []; DATA.valeurs_venales_fonciers = []; DATA.apports_capital_fonciers = [];
    DATA.divisions = [{ id: 'dA', nom: 'A' }]; DATA.programmes = [{ id: 'pg1', nom: 'P', division_id: 'dA' }];
    DATA.parcelles = [{ id: 'pc1', ref: 'PARC-1', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 10000, prix_acq: 10000000, traitement_compta: mode || 'stock', date_acquisition: '2025-03-10', programme_id: 'pg1' }];
    window.__l = function (e) { return e.lignes.map(function (l) { return l.sens + l.compte + ':' + l.montant; }); };
  }, mode);
  await page.evaluate(async function () { await comptabiliserAcquisitionParcelle(DATA.parcelles[0]); });
}
const O = (extra) => Object.assign({ parcelle_id: 'pc1', date: '2026-03-01' }, extra || {});

test('stock → immobilisation : écriture neutre au coût, traitement basculé, historique', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function (o) {
      const x = await fonTrComptabiliser(Object.assign(o, { vers: 'immobilisation' })), p = DATA.parcelles[0];
      return { ok: x.ok, l: __l(x.ecriture), auto: x.ecriture._auto, div: x.ecriture.division, mode: p.traitement_compta, h: p.transferts_compta.length, d: x.ecriture.lignes.reduce(function (s, l) { return s + (l.sens === 'D' ? l.montant : 0); }, 0) };
    }, O());
    assert.equal(r.ok, true); assert.deepEqual(r.l, ['D221:10000000', 'D6031:10000000', 'C335:10000000', 'C722:10000000']);
    assert.equal(r.auto, 'transfert_stk_immo'); assert.equal(r.div, 'dA'); assert.equal(r.mode, 'immobilisation'); assert.equal(r.h, 1); assert.equal(r.d, 20000000);
  } finally { await app.fermer(); }
});

test('immobilisation → stock puis cession-sortie dans le nouveau mode : plafond serveur = coût', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'immobilisation');
    const r = await app.page.evaluate(async function (o) {
      const x = await fonTrComptabiliser(Object.assign(o, { vers: 'stock' }));
      return { l: __l(x.ecriture), auto: x.ecriture._auto, mode: DATA.parcelles[0].traitement_compta, cout: fonTrCout(DATA.parcelles[0]) };
    }, O());
    assert.deepEqual(r.l, ['D335:10000000', 'D812:10000000', 'C221:10000000', 'C6031:10000000']); assert.equal(r.auto, 'transfert_immo_stk'); assert.equal(r.mode, 'stock'); assert.equal(r.cout, 10000000);
  } finally { await app.fermer(); }
});

test('refus : même destination, dépréciation, apport, cession active, sortie, date antérieure, compte non conforme', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'immobilisation');
    const r = await app.page.evaluate(async function (o) {
      const p = DATA.parcelles[0], e = [], n0 = DATA.ecritures.length;
      e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'immobilisation' }))).erreur);
      e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'stock', date: '2025-01-01' }))).erreur);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 }); await fonDepComptabiliser(p, 2025);
      e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'stock' }))).erreur);
      DATA.ecritures = DATA.ecritures.filter(function (z) { return !/deprec/.test(z.id); });
      p.apport_capital_id = 'x'; e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'stock' }))).erreur); delete p.apport_capital_id;
      DATA.ecritures.push({ id: 's1', parcelle_id: 'pc1', _auto: 'sortie_parcelle_immobilisation', date: '2025-06-01', montant: 1 }); e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'stock' }))).erreur);
      DATA.ecritures = DATA.ecritures.filter(function (z) { return z.id !== 's1'; });
      DATA.params.comptes_defaut.transfert_production_immo = '4111'; p.traitement_compta = 'stock';
      e.push((await fonTrComptabiliser(Object.assign({}, o, { vers: 'immobilisation' }))).erreur);
      return { e: e, rien: DATA.ecritures.filter(function (z) { return z.source === 'transfert_foncier'; }).length === 0, mode: p.traitement_compta };
    }, O());
    assert.match(r.e[0], /déjà/); assert.match(r.e[1], /antérieure/); assert.match(r.e[2], /Dépréciation/); assert.match(r.e[3], /apportée/); assert.match(r.e[4], /sortie/); assert.match(r.e[5], /non conforme/);
    assert.equal(r.rien, true); assert.equal(r.mode, 'stock');
  } finally { await app.fermer(); }
});

test('annulation : dernier transfert seulement, refusée si visé, mode restauré', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function (o) {
      const p = DATA.parcelles[0], x = await fonTrComptabiliser(Object.assign({}, o, { vers: 'immobilisation' }));
      x.ecriture.valide_le = '2026-03-05'; const refus = await fonTrAnnuler('pc1'); delete x.ecriture.valide_le;
      const an = await fonTrAnnuler('pc1'), rien = await fonTrAnnuler('pc1');
      const nb = DATA.ecritures.filter(function (z) { return z.source === 'transfert_foncier'; }).length;
      const y = await fonTrComptabiliser(Object.assign({}, o, { vers: 'immobilisation' }));
      return { refus: refus.erreur, an: an.ok, rien: rien.erreur, nb: nb, mode: p.traitement_compta, y: y.ok };
    }, O());
    assert.match(r.refus, /visée/); assert.equal(r.an, true); assert.match(r.rien, /Aucun/); assert.equal(r.nb, 0); assert.equal(r.mode, 'immobilisation'); assert.equal(r.y, true);
  } finally { await app.fermer(); }
});

test('après transfert : dépréciation en clôture sur le nouveau compte, apport possible', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function (o) {
      await fonTrComptabiliser(Object.assign({}, o, { vers: 'immobilisation' }));
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 800 });
      const d = await fonDepComptabiliser(DATA.parcelles[0], 2026), e = DATA.ecritures.filter(function (z) { return z.id === 'ecr_deprec_pc1_2026'; })[0];
      return { ok: d && d.ok !== false, l: e && __l(e) };
    }, O());
    assert.deepEqual(r.l, ['D6913:2000000', 'C2921:2000000']);
  } finally { await app.fermer(); }
});

test('écran : formulaire et historique', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function () {
      fonTrOuvrir(); document.getElementById('tr-parc').value = 'pc1'; fonTrRendre();
      const avant = document.getElementById('modal-transfert').textContent;
      await fonTrEnregistrerUI(); return { avant: avant, apres: document.getElementById('modal-transfert').textContent, mode: DATA.parcelles[0].traitement_compta };
    });
    assert.match(r.avant, /stock → immobilisation/); assert.equal(r.mode, 'immobilisation'); assert.match(r.apres, /Transferts enregistrés \(1\)/);
  } finally { await app.fermer(); }
});

test('modal : parcelles exclues listées avec motif, sans rien modifier', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(function () {
      DATA.parcelles.push({ id: 'pc2', ref: 'SANS-TRAIT' }, { id: 'pc3', ref: 'SANS-ACQ', traitement_compta: 'stock' }, { id: 'pc4', ref: 'FUSION', fusionnee_dans: 'pc1', traitement_compta: 'stock' });
      var avant = JSON.stringify(DATA.parcelles) + DATA.ecritures.length;
      fonTrOuvrir();
      var m = document.getElementById('modal-transfert'), opts = Array.prototype.map.call(m.querySelectorAll('#tr-parc option'), function (o) { return o.value; });
      return { opts: opts, txt: m.textContent, inchange: avant === JSON.stringify(DATA.parcelles) + DATA.ecritures.length, mot: fonTrExclues().map(function (x) { return x[0].id; }) };
    });
    assert.deepEqual(r.opts, ['', 'pc1']); assert.deepEqual(r.mot, ['pc2', 'pc3', 'pc4']);
    assert.match(r.txt, /3 parcelle\(s\) non proposée\(s\)/); assert.match(r.txt, /Traitement comptable non défini/); assert.match(r.txt, /Acquisition non comptabilisée/); assert.match(r.txt, /Fusionnée/);
    assert.equal(r.inchange, true);
  } finally { await app.fermer(); }
});
