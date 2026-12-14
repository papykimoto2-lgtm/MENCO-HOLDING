const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

/* Parcelle acquise par convention : contrepartie en nature (lots rétrocédés, viabilisation) incluse au coût d'acquisition. */
const PREP = function () {
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { terrain_stock: '3111', terrain_variation: '6031', terrain_achat: '6011', terrain_contrepartie: '401', parcelle_immo: '2211' });
  window.L = function (e) { return e.lignes.map(function (l) { return l.compte + l.sens + l.montant; }); };
};

test('coût = prix + frais + contrepartie en nature ; part en nature isolée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      const c = fonCoutAcquisition({ prix_acq: 0, frais_bornage: 500000, frais_notaire: 300000, contrep_viab: 55000000 });
      const s = fonCoutAcquisition({ prix_acq: 2000000 });
      return { total: c.total, nature: c.nature, n: c.composantes.length, sTotal: s.total, sNature: s.nature };
    });
    assert.equal(r.total, 55800000); assert.equal(r.nature, 55000000); assert.equal(r.n, 3); assert.equal(r.sTotal, 2000000); assert.equal(r.sNature, 0);
  } finally { await app.fermer(); }
});

test('écriture d\'acquisition en stock : crédit contrepartie en nature séparé, pièce équilibrée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.params.comptes_defaut.terrain_contrepartie_nature = '4711';
      DATA.parcelles = []; DATA.ecritures = [];
      const p = { id: 'pc1', ref: 'P-CONV', superficie: 10000, traitement_compta: 'stock', date_acquisition: '2026-03-12', frais_bornage: 500000, contrep_viab: 55000000, contrep_justif: 'Convention' };
      DATA.parcelles.push(p);
      const res = await comptabiliserAcquisitionParcelle(p);
      const e = res.ecriture;
      // sans compte dédié : repli sur la contrepartie acquisition
      DATA.params.comptes_defaut.terrain_contrepartie_nature = '';
      const p2 = Object.assign({}, p, { id: 'pc2', ref: 'P-CONV2' }); DATA.parcelles.push(p2);
      const res2 = await comptabiliserAcquisitionParcelle(p2);
      return { ok: res.ok, L: L(e), eq: e.lignes.reduce(function (a, l) { return a + (l.sens === 'D' ? l.montant : -l.montant); }, 0), L2: L(res2.ecriture) };
    });
    assert.ok(r.ok); assert.equal(r.eq, 0);
    assert.deepEqual(r.L, ['6011D55500000', '401C500000', '4711C55000000', '3111D55500000', '6031C55500000']);
    assert.deepEqual(r.L2, ['6011D55500000', '401C500000', '401C55000000', '3111D55500000', '6031C55500000']);
  } finally { await app.fermer(); }
});

test('parcelle tout en nature : pas de contrepartie monétaire ; immobilisation ; compte de classe 4 exigé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.params.comptes_defaut.terrain_contrepartie_nature = '4711'; DATA.params.comptes_defaut.terrain_contrepartie = '';
      DATA.ecritures = [];
      const p = { id: 'pc3', ref: 'P-N', superficie: 5000, traitement_compta: 'immobilisation', contrep_viab: 20000000, contrep_justif: 'x' };
      DATA.parcelles = [p];
      const res = await comptabiliserAcquisitionParcelle(p);
      DATA.params.comptes_defaut.terrain_contrepartie_nature = '5211';
      let err = '';
      try { await comptabiliserAcquisitionParcelle(Object.assign({}, p, { id: 'pc4' })); } catch (e) { err = String(e.message); }
      return { L: L(res.ecriture), err: err };
    });
    assert.deepEqual(r.L, ['2211D20000000', '4711C20000000']);
    assert.match(r.err, /COMPTE_NON_CONFORME/);
  } finally { await app.fermer(); }
});

test('formulaire : coût total inclut la contrepartie ; justificatif obligatoire ; valeurs enregistrées', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.parcelles = []; APP.editingId = null;
      openModal('modal-parcelle');
      const set = function (id, v) { document.getElementById(id).value = v; };
      set('parc-ref', 'P-FORM'); set('parc-regime', 'rural'); set('parc-frais-bornage', '500000'); set('parc-contrep-viab', '40000000'); calcParcelleTotal();
      const total = document.getElementById('parc-cout-total').value;
      window.__toasts = []; await saveParcelle(); const sans = DATA.parcelles.length;
      set('parc-contrep-justif', 'Convention art. 4'); await saveParcelle();
      const p = DATA.parcelles[0] || {};
      return { total: total, sans: sans, n: DATA.parcelles.length, lots: p.contrep_viab, justif: p.contrep_justif, cout: p.cout_total };
    });
    assert.equal(r.total, '40500000'); assert.equal(r.sans, 0); assert.equal(r.n, 1); assert.equal(r.lots, 40000000); assert.equal(r.justif, 'Convention art. 4'); assert.equal(r.cout, 40500000);
  } finally { await app.fermer(); }
});

test('surface reçue par l\'opérateur : base du prorata (liste de cession interne, sortie de stock), validée au formulaire', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.params.division_fonciere = 'dS'; DATA.ecritures = [];
      DATA.params.comptes_defaut.cession_produit_stock = '7011';
      const p = { id: 'ps1', ref: 'P-REC', superficie: 10000, superficie_recue: 4000, traitement_compta: 'stock', prix_acq: 8000000 };
      DATA.parcelles = [p];
      const b = _igBiensStock('').filter(function (x) { return x.id === 'ps1'; })[0];
      const c = { id: 'c1', source_key: 'parcelle:ps1', superficie: 1000, date: '2026-06-30', dossier: 'D1', acquereur: 'X' };
      const m = await comptabiliserSortieCessionParcelle(c);
      DATA.parcelles = []; APP.editingId = null; openModal('modal-parcelle');
      const set = function (id, v) { document.getElementById(id).value = v; };
      set('parc-ref', 'P-F'); set('parc-regime', 'rural'); set('parc-sf-totale', '5000'); set('parc-sf-recue', '6000'); await saveParcelle(); const refus = DATA.parcelles.length;
      set('parc-sf-recue', '2000'); await saveParcelle();
      return { surf: b.surf, cout: b.cout, sortie: m, refus: refus, recue: (DATA.parcelles[0] || {}).superficie_recue, base: fonSuperficieStock({ superficie: 5000 }), plafonne: fonSuperficieStock({ superficie: 3000, superficie_recue: 9000 }) };
    });
    assert.equal(r.surf, 4000); assert.equal(r.cout, 8000000); assert.equal(r.sortie, 2000000);
    assert.equal(r.refus, 0); assert.equal(r.recue, 2000); assert.equal(r.base, 5000); assert.equal(r.plafonne, 3000);
  } finally { await app.fermer(); }
});
