/* Tests ciblés des nouveaux flux bancaires et VEFA. Exécution sur menko-immo.html via ERP_PAGE absolu. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('moteur bancaire : VEFA par jalons, tirages datés et apport historique hors trésorerie', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.hyp.lots_par_an = 0; s.hyp.lots_max = 0; // Isoler les encaissements VEFA des ventes de lots du scénario par défaut.
      s.hyp.apport = 0; // Aucun acompte générique : seuls les jalons VEFA alimentent le test.
      s.hyp.logements_par_an = 12; s.hyp.logements_max = 1; // Une seule vente au mois 0, sans cohortes mensuelles superposées.
      s.hyp.logements_types = [{nom:'Villa',cle:100,prix:100000000,cout:40000000,logements:1}];
      s.hyp.vefa_actif = true;
      s.hyp.vefa_echeancier = [
        {libelle:'Réservation',pct:25,mois:0},
        {libelle:'Hors eau',pct:30,mois:3},
        {libelle:'Finitions',pct:30,mois:6},
        {libelle:'Clés',pct:15,mois:12}
      ];
      s.fin.emp_montant = 500000000; s.fin.emp_taux = 0;
      s.fin.apports = 0; s.fin.apport_historique = 150000000;
      s.fin.echeancier_actif = true;
      s.fin.echeancier = [
        {type:'tirage',mois:1,montant:350000000},
        {type:'tirage',mois:4,montant:150000000},
        {type:'remboursement',mois:9,montant:250000000},
        {type:'remboursement',mois:12,montant:250000000}
      ];
      const c = _prevCompute(s);
      return {
        vefa: [c.treso[0].enc, c.treso[3].enc, c.treso[6].enc, c.treso[12].enc],
        draws: [c.treso[0].financement,c.treso[3].financement],
        repayments: [c.treso[8].dette,c.treso[11].dette],
        debtEnd: c.detteEncoursFin,
        plan: [c.plan[0].emprunt,c.plan[0].apportsHistorique,c.plan[0].ressources],
        historicNotCash: c.treso[0].financement === 350000000,
        errors: c.erreursEcheancier
      };
    });
    assert.deepEqual(r.vefa, [25000000,30000000,30000000,15000000]);
    assert.deepEqual(r.draws, [350000000,150000000]);
    assert.deepEqual(r.repayments, [250000000,250000000]);
    assert.equal(r.debtEnd, 0);
    assert.deepEqual(r.plan, [500000000,150000000,500000000]); // L'apport historique est informatif, pas une trésorerie nouvelle.
    assert.equal(r.historicNotCash, true);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});
