const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('cartographie des flux : regroupe par préfixe de référence, comptes 3 chiffres, debit = crédit, filtre année/division', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function () {
      DATA.ecritures = [
        { id: 'a', ref: 'BS-00001', date: '2026-03-01', division: 'd1', compte_debit: '60500000', compte_credit: '57110001', montant: 1000 },
        { id: 'b', ref: 'BS-00002', date: '2026-03-02', division: 'd1', compte_debit: '61400000', compte_credit: '57110001', montant: 500 },
        { id: 'c', ref: 'CARB-ABC-001', date: '2026-03-03', division: 'd2', compte_debit: '605', compte_credit: '521', montant: 200 },
        { id: 'd', ref: 'MAPH20260301_V_MAPH1R_1', date: '2026-04-01', division: 'd2', lignes: [{ compte: '411', sens: 'D', montant: 300 }, { compte: '702', sens: 'C', montant: 300 }] },
        { id: 'e', ref: 'BS-00003', date: '2025-01-01', division: 'd1', compte_debit: '605', compte_credit: '571', montant: 9 }
      ];
      const tout = _cartoCalcul('2026', '');
      const d1 = _cartoCalcul('2026', 'd1');
      const bs = tout.filter(function (x) { return x.flux === 'BS'; })[0];
      return { flux: tout.map(function (x) { return x.flux; }), bs: bs, d1flux: d1.map(function (x) { return x.flux; }) };
    });
    assert.deepEqual(r.flux, ['BS', 'CARB', 'MAPH']);
    assert.equal(r.bs.pieces, 2);
    assert.equal(r.bs.total, 1500);
    assert.deepEqual(r.bs.D.map(function (x) { return x.compte; }), ['605', '614']);
    assert.deepEqual(r.bs.C.map(function (x) { return x.compte + ':' + x.n; }), ['571:2']);
    assert.deepEqual(r.d1flux, ['BS']);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});

test('cartographie des flux : le bouton de l\'onglet remplit le panneau', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(function () {
      DATA.ecritures = [{ id: 'a', ref: 'BS-1', date: new Date().getFullYear() + '-03-01', division: 'd1', compte_debit: '605', compte_credit: '571', montant: 10 }];
      var b = document.querySelector('button[onclick*="\'cartographie\'"]');
      b.click();
      return document.getElementById('tab-compta-cartographie').innerHTML;
    });
    assert.ok(r.indexOf('BS') !== -1 && r.indexOf('Comptes débités') !== -1);
  } finally { await app.fermer(); }
});
