/* Foncier — dépréciation des terrains à la clôture : dotation / reprise plafonnée, base nette des sorties, idempotence, verrous, classes de comptes. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

async function amorcer(page, mode) {
  await page.evaluate(function (mode) {
    DATA.params.comptes_defaut = Object.assign({}, DATA.params.comptes_defaut, { terrain_contrepartie: '401', parcelle_immo: '221', cession_vnc: '812', terrain_stock: '335', terrain_achat: '601', terrain_variation: '6031',
      client_foncier: '4111', cession_produit: '822', cession_produit_immo: '822', cession_produit_stock: '701', deprec_terrain_immo: '2921', deprec_terrain_stock: '3911', deprec_dotation: '6913', deprec_reprise: '7913' });
    DATA.ecritures = []; DATA.cessions_foncieres = []; DATA.af_operations = []; DATA.valeurs_venales_fonciers = [];
    DATA.parcelles = [{ id: 'pc1', ref: 'PARC-1', commune: 'Grand-Lahou', zone_venale: 'Centre', superficie: 10000, prix_acq: 10000000, traitement_compta: mode || 'immobilisation', date_acquisition: '2025-03-10' }];
  }, mode);
  await page.evaluate(async function () { await comptabiliserAcquisitionParcelle(DATA.parcelles[0]); });
}
const bar = (m2, an) => `fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: ${an}, valeur_m2: ${m2} })`;

test('dotation : valeur vénale sous le coût → D 6913 / C 2921, écriture équilibrée et idempotente', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      const avant = fonDepCalculer(DATA.parcelles[0], 2025), a = await fonDepComptabiliser(DATA.parcelles[0], 2025), n1 = DATA.ecritures.length;
      const b = await fonDepComptabiliser(DATA.parcelles[0], 2025), e = DATA.ecritures.filter(function (x) { return x.id === 'ecr_deprec_pc1_2025'; })[0];
      return { statut: avant.statut, delta: avant.delta, ok: a.ok, n1: n1, n2: DATA.ecritures.length, apres: fonDepCalculer(DATA.parcelles[0], 2025).statut, lignes: e.lignes.map(function (l) { return l.sens + l.compte + ':' + l.montant; }), date: e.date, auto: e._auto, visa: !!e.valide_le };
    });
    assert.equal(r.statut, 'a_comptabiliser'); assert.equal(r.delta, 2000000); assert.equal(r.ok, true); assert.equal(r.n2, r.n1);
    assert.equal(r.apres, 'a_jour'); assert.deepEqual(r.lignes, ['D6913:2000000', 'C2921:2000000']); assert.equal(r.date, '2025-12-31'); assert.equal(r.auto, 'depreciation_parcelle_immobilisation'); assert.equal(r.visa, false);
  } finally { await app.fermer(); }
});

test('stock : dépréciation en 39x ; valeur ≥ coût : rien, jamais de réévaluation', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page, 'stock');
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 1500 });
      const haut = fonDepCalculer(DATA.parcelles[0], 2025);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 900 });
      await fonDepComptabiliser(DATA.parcelles[0], 2026);
      const e = DATA.ecritures.filter(function (x) { return x.id === 'ecr_deprec_pc1_2026'; })[0];
      return { haut: [haut.statut, haut.delta, haut.cible], lignes: e.lignes.map(function (l) { return l.sens + l.compte + ':' + l.montant; }), auto: e._auto };
    });
    assert.deepEqual(r.haut, ['a_jour', 0, 0]); assert.deepEqual(r.lignes, ['D6913:1000000', 'C3911:1000000']); assert.equal(r.auto, 'depreciation_parcelle_stock');
  } finally { await app.fermer(); }
});

test('reprise : valeur qui remonte → D 2921 / C 7913 plafonnée à la dépréciation existante', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      await fonDepComptabiliser(DATA.parcelles[0], 2025);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2026, valeur_m2: 900 });
      const partielle = fonDepCalculer(DATA.parcelles[0], 2026); await fonDepComptabiliser(DATA.parcelles[0], 2026);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2027, valeur_m2: 5000 });
      const totale = fonDepCalculer(DATA.parcelles[0], 2027); await fonDepComptabiliser(DATA.parcelles[0], 2027);
      const e = DATA.ecritures.filter(function (x) { return x.id === 'ecr_deprec_pc1_2027'; })[0];
      return { partielle: [partielle.sens, partielle.delta, partielle.existante], totale: [totale.sens, totale.delta, totale.existante], lignes: e.lignes.map(function (l) { return l.sens + l.compte + ':' + l.montant; }), auto: e._auto, apres: fonDepCalculer(DATA.parcelles[0], 2028).existante };
    });
    assert.deepEqual(r.partielle, ['reprise', -1000000, 2000000]); assert.deepEqual(r.totale, ['reprise', -1000000, 1000000]);
    assert.deepEqual(r.lignes, ['D2921:1000000', 'C7913:1000000']); assert.equal(r.auto, 'reprise_depreciation_parcelle_immobilisation'); assert.equal(r.apres, 0);
  } finally { await app.fermer(); }
});

test('cession partielle : la base est la valeur comptable nette et la surface restante', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      DATA.cessions_foncieres = [{ id: 'c1', source_key: 'parcelle:pc1', superficie: 4000, date: '2025-06-01', prix_cession: 5000000 }];
      await comptabiliserSortieCessionParcelle(DATA.cessions_foncieres[0]);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      const x = fonDepCalculer(DATA.parcelles[0], 2025);
      return { vnc: x.vnc, surface: x.surface, valeur: x.valeur, delta: x.delta };
    });
    assert.deepEqual(r, { vnc: 6000000, surface: 6000, valeur: 4800000, delta: 1200000 });
  } finally { await app.fermer(); }
});

test('sans barème / sans zone : non évaluée, aucune écriture ; exercice sans écart : écriture retirée', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      const nu = fonDepCalculer(DATA.parcelles[0], 2025), res = await fonDepComptabiliser(DATA.parcelles[0], 2025);
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 }); await fonDepComptabiliser(DATA.parcelles[0], 2025);
      const n1 = DATA.ecritures.length; await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800, id: DATA.valeurs_venales_fonciers[0].id }); 
      DATA.valeurs_venales_fonciers[0].valeur_m2 = 2000;
      const apres = fonDepCalculer(DATA.parcelles[0], 2025); await fonDepComptabiliser(DATA.parcelles[0], 2025);
      return { nu: nu.statut, res: [res.ok, res.raison], n1: n1, apres: apres.statut, n2: DATA.ecritures.length };
    });
    assert.equal(r.nu, 'non_evaluee'); assert.deepEqual(r.res, [false, 'non_evaluee']); assert.equal(r.apres, 'a_comptabiliser'); assert.equal(r.n2, r.n1 - 1);
  } finally { await app.fermer(); }
});

test('verrous : pièce visée intacte, compte de mauvaise classe refusé', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      await fonDepComptabiliser(DATA.parcelles[0], 2025);
      const e = DATA.ecritures.filter(function (x) { return x.id === 'ecr_deprec_pc1_2025'; })[0]; e.valide_le = '2026-01-15'; e.valide_par = 'x';
      DATA.valeurs_venales_fonciers[0].valeur_m2 = 500;
      const v = await fonDepComptabiliser(DATA.parcelles[0], 2025);
      DATA.params.comptes_defaut.deprec_terrain_immo = '2411'; delete e.valide_le;
      let err = ''; try { await fonDepComptabiliser(DATA.parcelles[0], 2025); } catch (x) { err = String(x.message); }
      return { visa: [v.ok, !!v.verrou], montant: e.montant, err: err };
    });
    assert.deepEqual(r.visa, [false, true]); assert.equal(r.montant, 2000000); assert.match(r.err, /COMPTE_NON_CONFORME/);
  } finally { await app.fermer(); }
});

test('écran : proposition affichée, sélection comptabilisée', async () => {
  const app = await ouvrirApp();
  try {
    await amorcer(app.page);
    const r = await app.page.evaluate(async function () {
      await fonVvEnregistrer({ commune: 'Grand-Lahou', zone: 'Centre', annee: 2025, valeur_m2: 800 });
      _fonDepAnnee = 2025; fonDepOuvrir();
      const avant = document.getElementById('modal-dep').textContent;
      await fonDepAppliquerUI();
      return { avant: avant, apres: document.getElementById('modal-dep').textContent, n: DATA.ecritures.filter(function (e) { return /depreciation_parcelle/.test(e._auto || ''); }).length, pend: fonDepNonTraitees(2025).length };
    });
    assert.match(r.avant, /À comptabiliser/); assert.match(r.avant, /Dotation/); assert.equal(r.n, 1); assert.equal(r.pend, 0); assert.match(r.apres, /À jour/);
  } finally { await app.fermer(); }
});
