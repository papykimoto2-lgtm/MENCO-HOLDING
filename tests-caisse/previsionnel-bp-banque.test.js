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
        plan: {emprunt:c.plan[0].emprunt, historique:c.plan[0].apportsHistorique, ressources:c.plan[0].ressources, caf:c.plan[0].caf, apports:c.plan[0].apports, subventions:c.plan[0].subventions, dDette:c.plan[0].dDette, dStock:c.plan[0].dStock, dCreances:c.plan[0].dCreances},
        historicNotCash: c.treso[0].financement === 350000000,
        errors: c.erreursEcheancier
      };
    });
    assert.deepEqual(r.vefa, [25000000,30000000,30000000,15000000]);
    assert.deepEqual(r.draws, [350000000,150000000]);
    assert.deepEqual(r.repayments, [250000000,250000000]);
    assert.equal(r.debtEnd, 0);
    assert.equal(r.plan.emprunt, 500000000); // Enveloppe de crédit autorisée, distincte des autres ressources.
    assert.equal(r.plan.historique, 150000000); // Apport historique affiché à titre informatif.
    const ressourcesCalculees = r.plan.caf + r.plan.emprunt + r.plan.apports + r.plan.subventions + Math.max(0,r.plan.dDette) + Math.max(0,-r.plan.dStock) + Math.max(0,-r.plan.dCreances);
    assert.equal(r.plan.ressources, ressourcesCalculees); // Reconciliation du plan de financement.
    assert.ok(r.plan.ressources < r.plan.emprunt + r.plan.historique, 'L’apport historique ne doit jamais être ajouté aux ressources nouvelles.');
    assert.equal(r.historicNotCash, true);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});

test('validation bancaire : horizon calculé sur horizon_annees (36 mois pour 3 ans)', async () => {
  const app = await ouvrirApp();
  try {
    const erreurs = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.horizon_annees = 3;
      s.fin.echeancier_actif = true;
      s.fin.emp_montant = 100000000;
      s.fin.echeancier = [
        {type:'tirage',mois:1,montant:50000000},
        {type:'remboursement',mois:37,montant:10000000}
      ];
      return _prevControleEcheanciers(s);
    });
    assert.ok(erreurs.some(x => x.includes('hors horizon') && x.includes('37')));
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});

test('frais de souscription : encaissement unique, distinct du CA de vente et effet sur résultat et trésorerie', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.hyp.lots_par_an = 0; s.hyp.lots_max = 0;
      s.hyp.logements_par_an = 0; s.hyp.logements_max = 0;
      const baseline = _prevCompute(JSON.parse(JSON.stringify(s))).totals.rNet;
      s.hyp.frais_souscription = [
        {type:'Villa basse 4 pièces',tarif:500000,dossiers:2,mois:1},
        {type:'Immeuble R+2',tarif:1000000,dossiers:1,mois:2}
      ];
      const c = _prevCompute(s);
      return {
        total:c.totals.fraisSouscription,
        month1:c.treso[0].fraisSouscription,
        month2:c.treso[1].fraisSouscription,
        totalSales:c.totals.CA,
        yearRevenue:c.years[0].produitsSouscription,
        net:c.totals.rNet, baselineNet:baseline,
        cash:c.treso[1].cumul,
        monthly:c.mensuel.fraisSouscription
      };
    });
    assert.equal(r.total,2000000);
    assert.equal(r.month1,1000000);
    assert.equal(r.month2,1000000);
    assert.equal(r.totalSales,0);
    assert.equal(r.yearRevenue,2000000);
    assert.equal(r.monthly.reduce((a,x)=>a+x,0),2000000);
    assert.ok(r.net>r.baselineNet, 'les frais augmentent le résultat sans supposer un résultat global positif');
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});



test('frais de souscription : ventilation sur 36 mois, cumul et encaissement au bon mois', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.hyp.lots_par_an = 0; s.hyp.lots_max = 0;
      s.hyp.logements_par_an = 0; s.hyp.logements_max = 0;
      s.hyp.frais_souscription = [{
        type:'Villa', tarif:500000,
        repartition:Array.from({length:36},(_,i)=>i===0?1:(i===35?2:0))
      }];
      const c = _prevCompute(s);
      const box = document.getElementById('prev-frais-souscription');
      prevAfficherFraisSouscription(s.hyp.frais_souscription);
      return {
        total:c.totals.fraisSouscription,
        mois1:c.treso[0].fraisSouscription,
        mois36:c.treso[35].fraisSouscription,
        totalMensuel:c.mensuel.fraisSouscription.reduce((a,x)=>a+x,0),
        inputs:box.querySelectorAll('input[data-frais^="m"]').length
      };
    });
    assert.equal(r.total,1500000);
    assert.equal(r.mois1,500000);
    assert.equal(r.mois36,1000000);
    assert.equal(r.totalMensuel,1500000);
    assert.equal(r.inputs,36);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});

test('HYSOPES 2027-2029 : hydrate les deux tirages, deux remboursements et sépare l’apport historique', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.id = 'hysope-bp-20261230-v2';
      s.fin.emp_montant = 500000000;
      s.fin.emp_duree = 24;
      s.fin.apports = 300000000;
      s.fin.apport_historique = 0;
      const changed = _prevHydraterHysopesDette(s);
      const c = _prevCompute(s);
      return {
        changed,
        actif:s.fin.echeancier_actif,
        mouvements:s.fin.echeancier,
        apportNouveau:s.fin.apports,
        apportHistorique:s.fin.apport_historique,
        enveloppe:s.fin.emp_montant,
        duree:s.fin.emp_duree,
        tirages:[c.treso[0].financement,c.treso[3].financement],
        remboursements:[c.treso[8].dette,c.treso[11].dette],
        encoursFin:c.detteEncoursFin,
        erreurs:c.erreursEcheancier
      };
    });
    assert.equal(r.changed,true);
    assert.equal(r.actif,true);
    assert.equal(r.enveloppe,500000000);
    assert.equal(r.duree,12);
    assert.equal(r.apportNouveau,0);
    assert.equal(r.apportHistorique,300000000);
    assert.deepEqual(r.mouvements.map(x=>[x.type,x.mois,x.montant]),[
      ['tirage',1,350000000],['tirage',4,150000000],
      ['remboursement',9,250000000],['remboursement',12,250000000]
    ]);
    assert.deepEqual(r.tirages,[350000000,150000000]);
    assert.deepEqual(r.remboursements,[250000000,250000000]);
    assert.equal(r.encoursFin,0);
    assert.deepEqual(r.erreurs,[]);
    assert.deepEqual(app.etat.erreursPage,[]);
  } finally { await app.fermer(); }
});


test('HYSOPES : objectifs de frais calculés sur 3 immeubles et séparés des encaissements mensuels', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const rows = [
        {type:'Villa basse 4 pièces',tarif:500000,volume_cible:44,repartition:Array(36).fill(0)},
        {type:'Villa duplex 4 pièces',tarif:500000,volume_cible:22,repartition:Array(36).fill(0)},
        {type:'Villa duplex 6 pièces',tarif:750000,volume_cible:18,repartition:Array(36).fill(0)},
        {type:'Villa duplex 7 pièces standard',tarif:750000,volume_cible:11,repartition:Array(36).fill(0)},
        {type:'Villa duplex 7 pièces piscine',tarif:750000,volume_cible:0,repartition:Array(36).fill(0)},
        {type:'Immeuble R+2 (3 appartements)',tarif:1000000,volume_cible:3,repartition:Array(36).fill(0)}
      ];
      prevAfficherFraisSouscription(rows);
      const box = document.getElementById('prev-frais-souscription');
      const targets = Array.from(box.querySelectorAll('[data-frais="objectif"]')).map(x=>+x.value);
      const scheduled = prevLireFraisSouscription().reduce((a,x)=>a+x.dossiers,0);
      return {
        rows:box.querySelectorAll('tr[data-prev-frais]').length,
        targets,
        targetTotal:targets.reduce((a,x)=>a+x,0),
        targetFees:rows.reduce((a,x)=>a+x.volume_cible*x.tarif,0),
        scheduled,
        scheduledFees:box.querySelector('[data-frais-total-ca]').textContent,
        months:box.querySelectorAll('input[data-frais^="m"]').length
      };
    });
    assert.equal(r.rows,6);
    assert.deepEqual(r.targets,[44,22,18,11,0,3]);
    assert.equal(r.targetTotal,98);
    assert.equal(r.targetFees,57750000);
    assert.equal(r.scheduled,0);
    assert.equal(r.scheduledFees,'0 F');
    assert.equal(r.months,216);
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});


test('HYSOPES : recalcul de référence sur 95 villas et 3 immeubles (98 lots)', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      const s = _prevDefaut();
      s.hyp.lots_par_an = 0; s.hyp.lots_max = 0;
      s.hyp.logements_par_an = 58; s.hyp.logements_max = 98;
      s.hyp.logements_types = [
        {nom:'Villa basse 4 pièces',cle:44/98*100,prix:48000000,cout:24500000,logements:1},
        {nom:'Villa duplex 4 pièces',cle:22/98*100,prix:78000000,cout:39000000,logements:1},
        {nom:'Villa duplex 6 pièces',cle:18/98*100,prix:105000000,cout:50000000,logements:1},
        {nom:'Villa duplex 7 pièces standard',cle:11/98*100,prix:130000000,cout:60500000,logements:1},
        {nom:'Immeuble R+2 (3 appartements)',cle:3/98*100,prix:175000000,cout:95000000,logements:3}
      ];
      s.hyp.frais_souscription = [];
      const c = _prevCompute(s);
      return {ca:c.totals.CA, caLogements:c.totals.CA_logements};
    });
    assert.ok(Math.abs(r.ca-7673000000)<1000, 'CA attendu sur 98 lots / 3 immeubles : 7 673 000 000 FCFA, obtenu '+r.ca);
    assert.ok(Math.abs(r.caLogements-7673000000)<1000, 'CA logements attendu : 7 673 000 000 FCFA');
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});


test('HYSOPES : le module affiche les réserves de conformité avant export bancaire', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      APP._prevCurrent = {
        id:'hysope-bp-20261230-v2',
        hyp:{frais_souscription:[
          {type:'Villa basse',tarif:500000,volume_cible:44},
          {type:'Immeuble R+2',tarif:1000000,volume_cible:3}
        ]},
        fin:{emp_montant:500000000,apport_historique:300000000,apports:0},
        _hysopes_reconciliation:{
          frais_souscription_cible_fcfa:57750000,
          encaissements_mensuels_programmes_fcfa:0
        }
      };
      _prevAuditHysopesRender();
      const box=document.getElementById('prev-hysopes-bank-audit');
      return {visible:!!box&&box.style.display!=='none',text:box?box.innerText:''};
    });
    assert.equal(r.visible,true);
    assert.ok(r.text.includes('À RÉGULARISER AVANT DÉPÔT'));
    assert.ok(r.text.includes('Volumes issus du scénario actif'));
    assert.ok(r.text.includes('Inventaire foncier'));
    assert.ok(r.text.includes('Le détail des lots'));
    assert.ok(!r.text.includes('21 immeubles'));
    assert.ok(!r.text.includes('95 villas'));
    assert.ok(r.text.replace(/\s+/g,' ').includes('57 750 000 FCFA'));
    assert.ok(r.text.replace(/\\s+/g,' ').includes('500 000 000 FCFA'));
    assert.ok(r.text.replace(/\\s+/g,' ').includes('300 000 000 FCFA'));
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});





test('HYSOPES : le contrôle bancaire affiche les données du scénario sans valeurs métier codées en dur', async () => {
  const app = await ouvrirApp();
  try {
    const r = await app.page.evaluate(() => {
      APP._prevCurrent = { id:'hysope-bp-20261230-v2', hyp:{logements_types:[{nom:'Typologie test',logements:7,prix:123,cout:0}],frais_souscription:[]}, fin:{emp_montant:123456,apport_historique:0,emp_taux:2,emp_duree:18}, _hysopes_reconciliation:{frais_souscription_cible_fcfa:0,encaissements_mensuels_programmes_fcfa:0} };
      _prevAuditHysopesRender();
      return document.getElementById('prev-hysopes-bank-audit').innerText.replace(/\s+/g,' ');
    });
    assert.ok(r.includes('7 unités'));
    assert.ok(r.includes('123 456 FCFA'));
    assert.ok(r.includes('2 % / 18 mois'));
    assert.ok(!r.includes('95 villas'));
    assert.ok(!r.includes('500 000 000 FCFA'));
    assert.deepEqual(app.etat.erreursPage, []);
  } finally { await app.fermer(); }
});
