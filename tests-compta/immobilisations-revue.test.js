/* Revue immobilisations : IM1 véhicule en 245, IM2 dotations manquantes, IM3 terrain non amortissable, IM4 référentiel SYSCOHADA révisé. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-caisse/harness');
after(fermerNavigateur);

const PREP = () => {
  window.toast = function () {}; window.userPeutSurStore = () => true;
  window.requireCompteDefaut = (k) => { var v = DATA.params.comptes_defaut[k]; if (!v) throw new Error('COMPTE_DEFAUT_MANQUANT:' + k); return v; };
  DATA.params.comptes_defaut = Object.assign({}, DATA.params.comptes_defaut, { amort_dotation: '681', treso_banque: '521' });
  DATA.ecritures = []; DATA.immobilisations = []; DATA.biens_amort = []; DATA.vehicules = [];
  window.ids = () => DATA.ecritures.map((e) => e.id);
};
const run = async (fn) => { const app = await ouvrirApp(); try { return await app.page.evaluate(fn, PREP.toString()); } finally { await app.fermer(); } };

test('IM4 : référentiel révisé — amortissement 2xy → 28xy, terrains non amortissables, plan de base aligné', async () => {
  const r = await run(async (prep) => {
    new Function('return (' + prep + ')')()();
    return { a: [immoAmortCompte('245'), immoAmortCompte('231'), immoAmortCompte('21'), immoAmortCompte('24510000'), immoAmortCompte('224')],
      am: ['221', '222', '223', '228', '224', '226', '245', '21'].map(immoAmortissable),
      opt245: !!document.querySelector('#is-compte option[value="245"]'), opt222: !!document.querySelector('#is-compte option[value="222"]'),
      amortInput: document.getElementById('amort-compte-amort').tagName, optBat: !!document.querySelector('#amort-compte-immo option[value="231"]') };
  });
  assert.deepEqual(r.a, ['2845', '2831', '281', '2845', '2824']);
  assert.deepEqual(r.am, [false, false, false, false, true, true, true, true]);
  assert.ok(r.opt245 && !r.opt222 && r.optBat); assert.equal(r.amortInput, 'INPUT');
});

test('IM1 : un véhicule classé en 21 est signalé ; reclassement en 245 sur confirmation met à jour acquisition et amortissement', async () => {
  const r = await run(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.immobilisations = [{ id: 'immo_v1', designation: 'NISSAN HARBODY — 5685FU01', compte: '21', valeur_acquisition: 7000000, date_acquisition: '2021-07-01', duree_ans: 5, methode: 'lineaire', valeur_residuelle: 0 }];
    DATA.ecritures = [{ id: 'ecr_immosoc_immo_v1', date: '2021-07-01', libelle: 'Acq', compte: '21', compte_debit: '21', compte_credit: '521', montant: 7000000 }];
    var avant = amortAnomalies(2026).filter((a) => a.code === 'vehicule_compte').length;
    window._amortAnom = amortAnomalies(2026); var i = window._amortAnom.findIndex((a) => a.code === 'vehicule_compte');
    await amortCorriger(i);
    var im = DATA.immobilisations[0];
    return { avant: avant, compte: im.compte, acq: DATA.ecritures.find((e) => e.id === 'ecr_immosoc_immo_v1').compte_debit, apres: amortAnomalies(2026).filter((a) => a.code === 'vehicule_compte').length, amort: _amortAdapterImmo(im).compte_amort };
  });
  assert.equal(r.avant, 1); assert.equal(r.compte, '245'); assert.equal(r.acq, '245'); assert.equal(r.apres, 0); assert.equal(r.amort, '2845');
});

test('IM2 : dotations manquantes signalées avec cause ; comptabilisées sur confirmation ; l\'anomalie disparaît', async () => {
  const r = await run(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.immobilisations = [{ id: 'immo_a', designation: 'MAXUS T60', compte: '245', valeur_acquisition: 17500000, date_acquisition: '2025-03-25', duree_ans: 5, methode: 'lineaire', valeur_residuelle: 0 }];
    var l = amortAnomalies(2026).filter((a) => a.code === 'dotations_manquantes');
    var i = amortAnomalies(2026).findIndex((a) => a.code === 'dotations_manquantes'); window._amortAnom = amortAnomalies(2026);
    await amortCorriger(i);
    return { n: l.length, annees: l[0] && l[0].correction.annees, dots: ids().filter((x) => x.indexOf('ecr_immosoc_dot_') === 0).length, apres: amortAnomalies(2026).filter((a) => a.code === 'dotations_manquantes').length, cause: l[0] && l[0].cause };
  });
  assert.equal(r.n, 1); assert.deepEqual(r.annees, [2025, 2026]); assert.equal(r.dots, 2); assert.equal(r.apres, 0); assert.match(r.cause, /grand livre/);
});

test('IM3 : un terrain amorti est signalé ; retrait de l\'amortissement supprime la dotation et gèle le plan ; saisie refusée', async () => {
  const r = await run(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.biens_amort = [{ id: 'amort_t', designation: 'terrain — LOT-002', compte_immo: '221', compte_amort: '2812', valeur_origine: 6749971, date_debut: '2026-07-15', duree: 5, methode: 'lineaire', valeur_residuelle: 0 }];
    DATA.ecritures = [{ id: 'ecr_681_amort_t_2026', date: '2026-12-31', libelle: 'Dot', compte_debit: '681', compte_credit: '2812', montant: 549576 }];
    var avant = amortAnomalies(2026).filter((a) => a.code === 'terrain_amorti').length;
    window._amortAnom = amortAnomalies(2026); await amortCorriger(window._amortAnom.findIndex((a) => a.code === 'terrain_amorti'));
    var b = DATA.biens_amort[0];
    var plan = Object.keys(_amortPlan(_amortNormaliserBien(b))).length;
    /* saisie société sur un terrain nu : refusée */
    immoSelectValeur('is-compte', '222');
    ['is-designation', 'is-valeur', 'is-date', 'is-duree'].forEach((id, k) => { document.getElementById(id).value = ['Terrain test', '1000000', '2026-03-01', '5'][k]; });
    APP._immoSocEdit = null; await saveImmoSociete();
    return { avant: avant, flag: b.non_amortissable, plan: plan, dot: ids().length, apres: amortAnomalies(2026).filter((a) => a.code === 'terrain_amorti').length, soc: DATA.immobilisations.length };
  });
  assert.equal(r.avant, 1); assert.equal(r.flag, true); assert.equal(r.plan, 0); assert.equal(r.dot, 0); assert.equal(r.apres, 0); assert.equal(r.soc, 0);
});

test('IM4 : compte d\'amortissement incohérent (231 / 2812) aligné sur 2831 avec réalignement de la dotation', async () => {
  const r = await run(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.biens_amort = [{ id: 'amort_b', designation: 'Immeuble R+2', compte_immo: '231', compte_amort: '2812', valeur_origine: 100000000, date_debut: '2026-01-01', duree: 25, methode: 'lineaire', valeur_residuelle: 0 }];
    DATA.ecritures = [{ id: 'ecr_immo_amort_b', date: '2026-01-01', compte: '231', compte_debit: '231', compte_credit: '481', montant: 100000000 },
      { id: 'ecr_681_amort_b_2026', date: '2026-12-31', compte_debit: '681', compte_credit: '2812', montant: 4000000 }];
    window._amortAnom = amortAnomalies(2026); var i = window._amortAnom.findIndex((a) => a.code === 'amort_incoherent');
    await amortCorriger(i);
    return { i: i, ca: DATA.biens_amort[0].compte_amort, dot: DATA.ecritures.find((e) => e.id === 'ecr_681_amort_b_2026').compte_credit, apres: amortAnomalies(2026).filter((a) => a.code === 'amort_incoherent').length };
  });
  assert.ok(r.i >= 0); assert.equal(r.ca, '2831'); assert.equal(r.dot, '2831'); assert.equal(r.apres, 0);
});
