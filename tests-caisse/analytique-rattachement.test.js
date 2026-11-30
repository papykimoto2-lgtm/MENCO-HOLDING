/* Comptabilité analytique : rattachement à la saisie (bon de caisse, frais du titre) et rattrapage de l'existant. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function preparer(page) {
  return page.evaluate(() => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {}; window.caisseSyncEtAlerter = async function () {};
    window.userPeut = function () { return true; }; window.__L = []; window.logAction = function (a, d) { window.__L.push(a + '|' + d); };
    window.buildBalance = function () {}; window.buildGrandLivre = function () {}; APP.currentUser = { id: 'u1', nom: 'Compta', role: 'admin' };
    DATA.programmes = [{ id: 'g1', nom: 'Programme A', parcelle_id: 'p1' }]; DATA.af_operations = [{ id: 'o1', nom: 'Opération Z' }];
    DATA.parcelles = [{ id: 'p1', ref: 'PARC-1', programme_id: 'g1' }]; DATA.dossiers_fonciers = [{ id: 'd1', reference: 'DOS-1', parcelle_id: 'p1', statut: 'ouvert', niveau: 'individuel' }];
    DATA.params = { sections_analytiques: 'Chantier;Commercial' }; DATA.caisses = [{ id: 'c1', nom: 'Caisse', compte: '571', division_id: 'dv1' }];
    DATA.ecritures = []; DATA.caisse_mouvements = [];
    return true;
  });
}

test('bon de caisse : le rattachement saisi est lu, le dossier désigne la parcelle et le programme', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    cbAnalytiqueRemplir(null); var opts = Array.prototype.map.call(document.getElementById('cb-ana-aff').options, o => o.value);
    document.getElementById('cb-ana-aff').value = 'AF:o1'; document.getElementById('cb-ana-section').value = 'Chantier'; var a = cbAnalytiqueLire();
    document.getElementById('cb-ana-aff').value = ''; document.getElementById('cb-ana-dossier').value = 'd1'; document.getElementById('cb-ana-section').value = ''; var b = cbAnalytiqueLire();
    var m = {}; cbAnalytiqueAppliquer(m, a); var m2 = { programme_id: 'x', section_analytique: 'y' }; cbAnalytiqueAppliquer(m2, { programme_id: '', operation_id: '', section_analytique: '', dossier_id: '', parcelle_id: '' });
    return { opts: opts, a: a, b: b, m: m, m2: m2 };
  });
  assert.deepEqual(r.opts, ['', 'P:g1', 'AF:o1']); assert.equal(r.a.operation_id, 'o1'); assert.equal(r.a.section_analytique, 'Chantier');
  assert.deepEqual([r.b.dossier_id, r.b.parcelle_id, r.b.programme_id], ['d1', 'p1', 'g1']);
  assert.deepEqual(r.m, { operation_id: 'o1', section_analytique: 'Chantier' }); assert.deepEqual(r.m2, {}, 'champs vides : rien n\'est conservé');
});

test('ventilation de caisse : l\'écriture reprend le rattachement et l\'analytique la range sous le bon axe', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var mvt = { id: 'm1', caisse_id: 'c1', type: 'sortie', montant: 100000, motif: 'Géomètre', date: '2026-06-10', numero: 'S-1', valide: true, requiert_validation: true, operation_id: 'o1', section_analytique: 'Chantier', dossier_id: 'd1', parcelle_id: 'p1' };
    DATA.caisse_mouvements = [mvt]; var e = await genererEcritureCaisseMouvement(mvt, '632');
    var sans = { id: 'm2', caisse_id: 'c1', type: 'sortie', montant: 5000, motif: 'Divers', date: '2026-06-11', numero: 'S-2', valide: true, requiert_validation: true }; DATA.caisse_mouvements.push(sans); var e2 = await genererEcritureCaisseMouvement(sans, '632');
    var d = _anaCollecte(2026); return { e: [e.operation_id, e.section_analytique, e.dossier_id, e.parcelle_id, e.programme_id], e2: [e2.operation_id, e2.section_analytique, e2.programme_id], prog: Object.keys(d.programme).sort(), sect: Object.keys(d.section).sort(), af: d.programme['AF:o1'] && d.programme['AF:o1'].charges };
  });
  assert.deepEqual(r.e, ['o1', 'Chantier', 'd1', 'p1', undefined]); assert.deepEqual(r.e2, [undefined, undefined, undefined]);
  assert.deepEqual(r.prog, ['', 'AF:o1']); assert.deepEqual(r.sect, ['', 'Chantier']); assert.equal(r.af, 100000);
});

test('frais du titre : l\'écriture porte le dossier, la parcelle et le programme', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    window.requireCompteDefaut = function (k) { return k === 'tva_deductible' ? '4452' : (k === 'titre_fournisseurs' ? '401' : '632'); }; window.fcClient = function () { return { id: 'cl1', nom: 'X' }; };
    window._resolveDivisionEcriture = function () { return 'dv1'; };
    var d = DATA.dossiers_fonciers[0], f = { id: 'f1abcd', nature: 'honoraires_notaire', montant_ht: 300000, tva: 54000, date: '2026-06-01', piece: 'FAC-1', charge: 'promoteur', statut: 'saisi' };
    var e = fcEcritureFrais(d, f, 'constat'); d.parcelle_id = ''; var e2 = fcEcritureFrais(d, f, 'constat');
    return { e: [e.dossier_id, e.parcelle_id, e.programme_id], e2: [e2.dossier_id, e2.parcelle_id, e2.programme_id] };
  });
  assert.deepEqual(r.e, ['d1', 'p1', 'g1']); assert.deepEqual(r.e2, ['d1', undefined, undefined], 'sans parcelle, rien n\'est inventé');
});

test('couverture : écritures sans axe comptées, visées et clôturées signalées', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    window.exerciceEstClos = function () { return false; };
    var L = function (c, s, m) { return { compte: c, sens: s, montant: m }; };
    DATA.ecritures = [
      { id: 'ecr_cse_a', date: '2026-03-01', libelle: 'Sans axe', lignes: [L('632', 'D', 100000), L('571', 'C', 100000)] },
      { id: 'e2', date: '2026-03-02', libelle: 'Visée', valide_le: '2026-04-01', lignes: [L('605', 'D', 50000), L('401', 'C', 50000)] },
      { id: 'e3', date: '2026-03-03', libelle: 'Avec programme', programme_id: 'g1', lignes: [L('632', 'D', 200000), L('571', 'C', 200000)] },
      { id: 'e4', date: '2026-03-04', libelle: 'Avec cession', cession_id: 'c1', lignes: [L('601', 'D', 10000), L('31', 'C', 10000)] },
      { id: 'e5', date: '2026-03-05', libelle: 'Produit', lignes: [L('571', 'D', 30000), L('706', 'C', 30000)] },
      { id: 'e6', date: '2026-03-06', libelle: 'Classe 4 seulement', lignes: [L('411', 'D', 9000), L('571', 'C', 9000)] },
      { id: 'e7', date: '2025-03-06', libelle: 'Autre exercice', lignes: [L('632', 'D', 9000), L('571', 'C', 9000)] }];
    var a = anaSansAxe(2026); return { n: a.liste.length, ch: a.charges, pr: a.produits, tot: a.totalCharges, verr: a.liste.filter(x => x.verrou).map(x => x.e.id), html: anaCouvertureHtml(2026) };
  });
  assert.equal(r.n, 3); assert.equal(r.ch, 150000); assert.equal(r.pr, 30000); assert.equal(r.tot, 360000); assert.deepEqual(r.verr, ['e2']);
  assert.match(r.html, /3 écriture\(s\)/); assert.match(r.html, /42 %/); assert.match(r.html, /Rattacher/);
});

test('rattrapage : applique aux écritures cochées, met à jour le bon, refuse la visée, journalise', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    window.exerciceEstClos = function () { return false; };
    var L = function (c, s, m) { return { compte: c, sens: s, montant: m }; };
    DATA.caisse_mouvements = [{ id: 'mvt1', caisse_id: 'c1', type: 'sortie', montant: 100000 }];
    DATA.ecritures = [{ id: 'ecr_cse_mvt1', date: '2026-03-01', libelle: 'Caisse', lignes: [L('632', 'D', 100000), L('571', 'C', 100000)] },
      { id: 'e2', date: '2026-03-02', libelle: 'Visée', valide_le: '2026-04-01', lignes: [L('605', 'D', 50000), L('401', 'C', 50000)] },
      { id: 'e3', date: '2026-03-03', libelle: 'Autre', lignes: [L('632', 'D', 7000), L('571', 'C', 7000)] }];
    anaRattrapageOuvrir(); ANA_RAT.year = 2026; anaRattrapageRendre(); var ouvertes = document.querySelectorAll('#ana-rattrapage tbody tr').length, desactivee = document.querySelectorAll('#ana-rattrapage input[type=checkbox][disabled]').length;
    anaRattrapageCocher(true); var coches = Object.keys(ANA_RAT.sel).sort(); ANA_RAT.sel['e2'] = 1;   /* même si on force la visée */
    document.getElementById('ana-rat-aff').value = 'P:g1'; document.getElementById('ana-rat-section').value = 'Chantier'; await anaRattrapageAppliquer();
    var g = function (id) { return DATA.ecritures.find(x => x.id === id); };
    return { ouvertes: ouvertes, desactivee: desactivee, coches: coches, e1: [g('ecr_cse_mvt1').programme_id, g('ecr_cse_mvt1').section_analytique], e2: [g('e2').programme_id, g('e2').section_analytique], e3: g('e3').programme_id, mvt: [DATA.caisse_mouvements[0].programme_id, DATA.caisse_mouvements[0].section_analytique], toast: window.__T.slice(-1)[0], log: window.__L.filter(x => /ANALYTIQUE_RATTACHEMENT/.test(x)), reste: anaSansAxe(2026).liste.map(x => x.e.id) };
  });
  assert.equal(r.ouvertes, 3); assert.equal(r.desactivee, 1); assert.deepEqual(r.coches, ['e3', 'ecr_cse_mvt1']);
  assert.deepEqual(r.e1, ['g1', 'Chantier']); assert.equal(r.e3, 'g1'); assert.deepEqual(r.e2, [undefined, undefined], 'écriture visée intacte'); assert.deepEqual(r.mvt, ['g1', 'Chantier']);
  assert.match(r.toast, /2 écriture\(s\) rattachée\(s\) \(1 bon\(s\) de caisse mis à jour\) · 1 refusée\(s\)/); assert.equal(r.log.length, 1); assert.deepEqual(r.reste, ['e2']);
});
