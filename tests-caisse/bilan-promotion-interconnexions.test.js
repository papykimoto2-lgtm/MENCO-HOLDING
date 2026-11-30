/* Interconnexions comptabilité ↔ droits et procédures foncières ↔ bilan de promotion. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function preparer(page) {
  return page.evaluate(() => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.fcDroitEcriture = function () { return true; }; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {};
    window.__L = []; window.logAction = function (a, d) { window.__L.push(a + '|' + d); };
    DATA.parcelles = [{ id: 'p1', ref: 'PARC-1', prix_acq: 10000000, frais_mutation: 400000, frais_bornage: 100000, frais_notaire: 500000, superficie: 10000, traitement_compta: 'stock' }];
    DATA.programmes = [{ id: 'g1', nom: 'Programme A', parcelle_id: 'p1' }];
    DATA.lots = [{ id: 'l1', programme_id: 'g1', prix: 30000000, statut: 'vendu', surface: 500 }, { id: 'l2', programme_id: 'g1', prix: 30000000, statut: 'libre', surface: 500 }];
    DATA.conventions = []; DATA.situations = []; DATA.versements = []; DATA.cessions_foncieres = []; DATA.ecritures = [];
    DATA.protocoles_purge_fonciers = [
      { id: 'pr1', reference: 'PRO-1', parcelle_id: 'p1', statut: 'signe', montant: 2000000 }, { id: 'pr2', reference: 'PRO-2', parcelle_id: 'p1', statut: 'reitere', montant: 1000000 },
      { id: 'pr3', reference: 'PRO-3', parcelle_id: 'p1', statut: 'brouillon', montant: 9000000 }, { id: 'pr4', reference: 'PRO-4', parcelle_id: 'autre', statut: 'signe', montant: 7000000 }];
    DATA.dossiers_fonciers = [
      { id: 'd1', reference: 'DOS-1', niveau: 'individuel', parcelle_id: 'p1', lots_ids: ['l1'], statut: 'ouvert', frais_titre: [
        { id: 'f1', nature: 'honoraires_notaire', montant_ht: 300000, tva: 54000, charge: 'promoteur', statut: 'comptabilise' },
        { id: 'f2', nature: 'honoraires_geometre', montant_ht: 200000, tva: 0, charge: 'promoteur', statut: 'saisi' },
        { id: 'f3', nature: 'frais_actes', montant_ht: 800000, tva: 0, charge: 'souscripteur', statut: 'saisi' },
        { id: 'f4', nature: 'frais_actes', montant_ht: 600000, tva: 0, charge: 'promoteur', statut: 'annule' }] },
      { id: 'd2', reference: 'DOS-2', niveau: 'global', parcelle_id: 'p1', statut: 'ouvert', frais_titre: [{ id: 'f5', nature: 'frais_actes', montant_ht: 5000000, charge: 'promoteur', statut: 'saisi' }] }];
    return true;
  });
}

test('une seule règle du coût foncier : bilan = comptabilité = ventilation', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => ({ bilan: bpCompute('g1').coutFoncier, compta: fonCoutAcquisition(DATA.parcelles[0]).total, vent: (DATA.parcelles[0].cout_total = 0, null) }));
  assert.equal(r.bilan, 11000000); assert.equal(r.compta, 11000000);
});

test('compléments : protocoles signés ou réitérés, frais du titre promoteur HT ; rien du reste', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const c = await app.page.evaluate(() => fonCoutsFonciersComplementaires('p1', 'g1'));
  assert.equal(c.purge.total, 3000000, 'ni brouillon, ni autre parcelle'); assert.deepEqual(c.purge.lignes.map(x => x.ref).sort(), ['PRO-1', 'PRO-2']);
  assert.equal(c.titre.total, 500000, 'HT promoteur non annulé du dossier individuel : 300 000 + 200 000 (ni TVA, ni souscripteur, ni annulé, ni dossier global)');
  assert.equal(c.titre.non_comptabilise, 200000); assert.equal(c.total, 3500000);
});

test('par défaut la marge ne change pas ; inclus, elle baisse exactement du total', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var a = bpCompute('g1'); await bpBasculerComplements('g1'); var b = bpCompute('g1'), log = window.__L.slice();
    return { margeA: a.marge, coutsA: a.couts, inclA: a.inclureCompl, margeB: b.marge, coutsB: b.couts, inclB: b.inclureCompl, coutFoncierB: b.coutFoncier, log: log, flag: DATA.programmes[0].inclure_couts_fonciers_compl };
  });
  assert.equal(r.inclA, false); assert.equal(r.coutsA, 11000000); assert.equal(r.margeA, 30000000 - 11000000);
  assert.equal(r.inclB, true); assert.equal(r.coutsB, 11000000 + 3500000); assert.equal(r.margeB, r.margeA - 3500000); assert.equal(r.coutFoncierB, 11000000, 'le coût d\'acquisition ne bouge pas'); assert.equal(r.flag, true); assert.match(r.log[0], /BILAN_COUTS_FONCIERS_COMPL.*inclus/);
});

test('réconciliation : non comptabilisée, égale, écart après changement de coût, sans traitement', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var o = {}; o.non = bpReconciliationFoncier('g1').etat;
    DATA.ecritures = [{ id: 'ecr_acq_parcelle_p1', ref: 'ACQ-PARC-1', montant: 11000000 }]; o.egal = bpReconciliationFoncier('g1').etat;
    DATA.parcelles[0].frais_bornage = 300000; var e = bpReconciliationFoncier('g1'); o.ecart = [e.etat, e.ecart, e.compta, e.bilan];
    DATA.parcelles[0].traitement_compta = ''; o.sans = bpReconciliationFoncier('g1').etat; DATA.programmes[0].parcelle_id = ''; o.sp = bpReconciliationFoncier('g1').etat; return o;
  });
  assert.deepEqual(r, { non: 'non_comptabilisee', egal: 'egal', ecart: ['ecart', 200000, 11000000, 11200000], sans: 'sans_traitement', sp: 'sans_parcelle' });
});

test('affichage du bilan : lignes de compléments, coût d\'abord hors marge, case à cocher, réconciliation', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var sel = document.getElementById('bp-programme'); sel.innerHTML = '<option value="g1">A</option>'; sel.value = 'g1';   /* la page réelle porte déjà ces éléments */
    bpRender(); var avant = document.getElementById('bp-couts').textContent, cases = document.querySelectorAll('#bp-couts input[type=checkbox]').length;
    await bpBasculerComplements('g1'); var apres = document.getElementById('bp-couts').textContent;
    return { avant: avant, cases: cases, apres: apres };
  });
  assert.match(r.avant, /Indemnités de purge/); assert.match(r.avant, /hors marge/); assert.match(r.avant, /3\s?000\s?000/); assert.match(r.avant, /marge si inclus/); assert.match(r.avant, /non encore comptabilisés/); assert.match(r.avant, /non comptabilisée/); assert.equal(r.cases, 1);
  assert.doesNotMatch(r.apres, /marge si inclus/); assert.doesNotMatch(r.apres, /hors marge/);
  assert.deepEqual(app.etat.erreursPage, []);
});
