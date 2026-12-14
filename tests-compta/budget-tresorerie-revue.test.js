const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.confirm = function () { return true; }; window.exigerDroit = function () { return true; }; window.exigerPlafond = function () { return true; };
  APP.currentUser = { nom: 'KESSIE', login: 'kessie' };
  DATA.caisse_budgets = []; DATA.fiches_engagement_depense = []; DATA.caisse_mouvements = []; DATA.versements = []; DATA.ecritures = []; DATA.releves_bank = []; DATA.rapprochements = [];
};

test('T3 : on ne valide pas ce qu\'on a soumis (budget et fiche) ; un autre valideur passe', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.caisse_budgets = [{ id: 'b1', statut: 'soumis', soumis_par: 'kessie', compte: '6053', exercice: 2026, montant: 1000 }];
      DATA.fiches_engagement_depense = [{ id: 'f1', statut: 'soumise', soumis_par: 'KESSIE', compte: '6053', exercice: 2026, montant: 100, division_id: '' }];
      await budgetPrevisionnelValider('b1'); await daValider('f1');
      const refus = [DATA.caisse_budgets[0].statut, DATA.fiches_engagement_depense[0].statut, TOASTS.filter(function (t) { return /Séparation des tâches/.test(t); }).length];
      APP.currentUser = { nom: 'AUTRE', login: 'autre' };
      await budgetPrevisionnelValider('b1');
      return { refus: refus, apres: DATA.caisse_budgets[0].statut };
    });
    assert.deepEqual(r.refus, ['soumis', 'soumise', 2]); assert.equal(r.apres, 'valide');
  } finally { await app.fermer(); }
});

test('T1-T6 diagnostic : caisse, banque, séparation, dépassement, brouillons ; rien modifié', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.caisses = [{ id: 'k1', nom: 'CAISSE', compte: '571', actif: true }];
      DATA.versements = [{ id: 'v1', mode: 'especes', montant: 900000, date: '2026-01-01', client_id: 'x', ref: 'VRS-1' }];
      DATA.ecritures = [{ id: 'e1', date: '2026-02-01', compte_debit: '57110001', compte_credit: '41110000', montant: 900000, ref: 'R1' }, { id: 'e2', date: '2026-02-02', compte_debit: '52111000', compte_credit: '41110000', montant: 500000, ref: 'R2' },
        { id: 'e3', date: '2026-03-01', compte_debit: '60530000', compte_credit: '57110001', montant: 700000, ref: 'R3' }];
      DATA.caisse_budgets = [{ id: 'b1', statut: 'valide', soumis_par: 'KESSIE', valide_par: 'KESSIE', compte: '60530000', exercice: 2026, montant: 300000, libelle: 'carburant' }, { id: 'b2', statut: 'brouillon', compte: '6231', exercice: 2026, montant: 460000, created_at: '2026-08-31T00:00:00Z' }];
      const avant = JSON.stringify([DATA.caisse_budgets, DATA.ecritures]);
      const D = btDiagnostic(), codes = D.filter(function (x) { return x.nb; }).map(function (x) { return x.code; });
      btCtlOuvrir(); const html = document.getElementById('btctl-corps').innerHTML;
      return { codes: codes, tout: D.every(function (x) { return x.cause && x.corr; }), html: html, intact: avant === JSON.stringify([DATA.caisse_budgets, DATA.ecritures]), dep: btCtlDepassements()[0].taux, sans: btCtlCaisse().sans.length };
    });
    ['T1', 'T2', 'T3', 'T4', 'T6'].forEach(function (c) { assert.ok(r.codes.includes(c), c); });
    assert.ok(r.tout); assert.ok(r.intact); assert.equal(r.dep, 233); assert.equal(r.sans, 1);
    assert.match(r.html, /Cause probable/); assert.match(r.html, /Correction proposée/);
  } finally { await app.fermer(); }
});

test('T3 contre-validation par une autre personne ; pas par le valideur', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.caisse_budgets = [{ id: 'b1', statut: 'valide', soumis_par: 'KESSIE', valide_par: 'KESSIE', compte: '6053', exercice: 2026, montant: 1000 }];
      await btContreValider('budget', 'b1'); const a = DATA.caisse_budgets[0].contre_valide_par || '';
      APP.currentUser = { nom: 'AUTRE' }; await btContreValider('budget', 'b1');
      return { a: a, b: DATA.caisse_budgets[0].contre_valide_par, restant: btCtlSeparation().length };
    });
    assert.equal(r.a, ''); assert.equal(r.b, 'AUTRE'); assert.equal(r.restant, 0);
  } finally { await app.fermer(); }
});
