const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.confirm = function () { return true; };
  DATA.params = DATA.params || {}; DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { client_lots: '41110000', client_acomptes: '41910000' });
  DATA.clients = [{ id: 'c1', nom: 'KONE', prenoms: 'A' }, { id: 'c2', nom: 'DIABY', prenoms: 'B' }];
  window.E = function (id, extra) { return Object.assign({ id: id, ref: 'R-' + id, piece: 'R-' + id, date: '2026-03-01', libelle: 'x', compte_debit: '57110001', compte_credit: '41110000', montant: 1000, client_id: 'c1', created_at: '2026-03-01' + id }, extra); };
};

test('A1-A6 diagnostic comptable : détection, cause et correction, rien modifié', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.ecritures = [E('a'), E('b', { ref: 'R-a' }), E('c', { client_id: 'c2', compte_debit: '57110001', compte_credit: '41110000', montant: 500 }), E('d', { journal: 'BQ', date: '2024-05-01' }),
        E('e', { client_id: 'c2', compte_debit: '41110000', compte_credit: '57110001', montant: 2000, date: '2026-04-01' })];
      const avant = JSON.stringify(DATA.ecritures);
      const D = ecrDiagnostic().filter(function (x) { return x.nb; });
      ecrCtlOuvrir();
      return { codes: D.map(function (x) { return x.code; }), tout: D.every(function (x) { return x.cause && x.corr; }), html: document.getElementById('ecrctl-corps').innerHTML,
        refs: ecrRefsDupliquees().length, cred: ecrClientsCrediteurs().map(function (x) { return x.id + ':' + x.solde; }), intact: avant === JSON.stringify(DATA.ecritures) };
    });
    ['A1', 'A2', 'A3', 'A6', 'A5'].forEach(function (c) { assert.ok(r.codes.includes(c), c); });
    assert.ok(r.tout); assert.ok(r.intact); assert.equal(r.refs, 1);
    assert.deepEqual(r.cred, ['c1:-3000']);
    assert.match(r.html, /Cause probable/); assert.match(r.html, /Correction proposée/);
  } finally { await app.fermer(); }
});

test('A2 renumérotation : la plus ancienne garde son numéro, pièce visée écartée ; A6 journal enregistré', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      window.exigerDroit = function () { return true; };
      DATA.ecritures = [E('a'), E('b', { ref: 'R-a' }), E('c', { ref: 'R-a', valide_le: '2026-03-02' })];
      await ecrRefsRenumeroter();
      const refs = DATA.ecritures.map(function (e) { return e.ref; });
      await ecrJournauxEnregistrer();
      return { refs: refs, journaux: DATA.ecritures.map(function (e) { return e.journal || ''; }) };
    });
    assert.deepEqual(r.refs, ['R-a', 'R-a/2', 'R-a']);
    assert.equal(r.journaux[0], 'CA'); assert.equal(r.journaux[1], 'CA'); assert.equal(r.journaux[2], '');
  } finally { await app.fermer(); }
});

test('A3 reclassement : D 411 / C 419 par souscripteur créditeur, une seule fois', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      window.exigerDroit = function () { return true; };
      DATA.ecritures = [E('a', { client_id: 'c1', compte_debit: '57110001', compte_credit: '41110000', montant: 3000 }), E('b', { client_id: 'c1', compte_debit: '41110000', compte_credit: '70100000', montant: 1000 })];
      const avant = ecrClientsCrediteurs();
      await ecrCrediteursReclasser();
      const apres = ecrClientsCrediteurs(); const n1 = DATA.ecritures.length;
      await ecrCrediteursReclasser();
      const e = DATA.ecritures.find(function (x) { return x._auto === 'reclass_crediteur'; });
      return { avant: avant.length, solde: avant[0] && avant[0].solde, apres: apres.length, n1: n1, n2: DATA.ecritures.length, d: e && e.compte_debit, c: e && e.compte_credit, m: e && e.montant, ok: e && ecrLignes(e).length };
    });
    assert.equal(r.avant, 1); assert.equal(r.solde, -2000); assert.equal(r.apres, 0); assert.equal(r.n1, r.n2);
    assert.equal(r.d, '41110000'); assert.equal(r.c, '41910000'); assert.equal(r.m, 2000); assert.equal(r.ok, 2);
  } finally { await app.fermer(); }
});
