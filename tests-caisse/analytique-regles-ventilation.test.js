/* Règles de ventilation de caisse avec rattachement analytique par défaut. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

async function preparer(page) {
  return page.evaluate(() => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.dbPut = async function () { return true; }; window.syncToSupabase = function () {}; window.caisseSyncEtAlerter = async function () {};
    window.userPeut = function () { return true; }; window.__L = []; window.logAction = function (a, d) { window.__L.push(a + '|' + d); }; window.confirm = function () { return true; };
    window.buildBalance = function () {}; window.buildGrandLivre = function () {}; window.exerciceEstClos = function () { return false; }; APP.currentUser = { id: 'u1', nom: 'Compta', role: 'admin' };
    DATA.programmes = [{ id: 'g1', nom: 'Programme A' }]; DATA.af_operations = [{ id: 'o1', nom: 'Opération Z' }]; DATA.caisses = [{ id: 'c1', nom: 'Caisse', compte: '571' }];
    DATA.params = { sections_analytiques: 'Chantier;Commercial', caisse_ventilation_map: { 'géomètre': '632', 'carburant': '6051' }, caisse_ventilation_ana: { 'géomètre': { programme_id: 'g1', operation_id: '', section_analytique: 'Chantier' } } };
    DATA.ecritures = []; DATA.caisse_mouvements = [];
    window.__mvt = function (id, motif, extra) { return Object.assign({ id: id, caisse_id: 'c1', type: 'sortie', montant: 10000, motif: motif, date: '2026-06-10', numero: 'S-' + id, valide: true, requiert_validation: true }, extra || {}); };
    return true;
  });
}

test('règle avec rattachement : appliquée seulement sur le compte de la règle ; règle sans rattachement : rien', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => ({ ok: _caisseRuleAna('Frais Géomètre dossier 12', '632'), autreCompte: _caisseRuleAna('Frais géomètre', '605'), sansAna: _caisseRuleAna('carburant véhicule', '6051'), aucune: _caisseRuleAna('autre chose', '632'), cle: _caisseRuleCle('FRAIS GÉOMÈTRE'), legacy: _caisseRuleMatch('carburant') }));
  assert.deepEqual(r.ok, { programme_id: 'g1', operation_id: '', section_analytique: 'Chantier' }); assert.equal(r.autreCompte, null); assert.equal(r.sansAna, null); assert.equal(r.aucune, null); assert.equal(r.cle, 'géomètre'); assert.equal(r.legacy, '6051', 'les règles existantes {mot: compte} fonctionnent comme avant');
});

test('ventilation : le rattachement de la règle est posé sur l\'écriture ET sur le bon ; un choix explicite l\'emporte', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var a = __mvt('a', 'Géomètre dossier 1'), b = __mvt('b', 'Géomètre dossier 2', { operation_id: 'o1' }), c = __mvt('c', 'Géomètre dossier 3', { analytique_manuel: true }), d = __mvt('d', 'Géomètre dossier 4'), e = __mvt('e', 'Carburant');
    DATA.caisse_mouvements = [a, b, c, d, e];
    var ea = await genererEcritureCaisseMouvement(a, '632', true), eb = await genererEcritureCaisseMouvement(b, '632', true), ec = await genererEcritureCaisseMouvement(c, '632', true), ed = await genererEcritureCaisseMouvement(d, '605', false), ee = await genererEcritureCaisseMouvement(e, '6051', true);
    return { ea: [ea.programme_id, ea.section_analytique, a.programme_id, a.analytique_auto], eb: [eb.operation_id, eb.programme_id, eb.section_analytique, b.analytique_auto], ec: [ec.programme_id, ec.section_analytique], ed: [ed.programme_id], ee: [ee.programme_id, ee.section_analytique] };
  });
  assert.deepEqual(r.ea, ['g1', 'Chantier', 'g1', true]); assert.deepEqual(r.eb, ['o1', undefined, undefined, undefined], 'bon déjà rattaché : la règle n\'écrase rien');
  assert.deepEqual(r.ec, [undefined, undefined], 'bon marqué manuel'); assert.deepEqual(r.ed, [undefined], 'autre compte choisi à la main'); assert.deepEqual(r.ee, [undefined, undefined], 'règle sans rattachement');
});

test('modifier le rattachement d\'un bon le rend « manuel » ; ne rien changer ne le rend pas manuel', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(() => {
    var m = { programme_id: 'g1', section_analytique: 'Chantier', analytique_auto: true }, ident = { programme_id: 'g1', operation_id: '', section_analytique: 'Chantier', dossier_id: '', parcelle_id: '' };
    cbAnalytiqueSaisie(m, ident); var a = [m.analytique_manuel, m.analytique_auto];
    cbAnalytiqueSaisie(m, { programme_id: '', operation_id: 'o1', section_analytique: '', dossier_id: '', parcelle_id: '' }); var b = [m.analytique_manuel, m.analytique_auto, m.operation_id, m.programme_id];
    return { a: a, b: b };
  });
  assert.deepEqual(r.a, [undefined, true]); assert.deepEqual(r.b, [true, undefined, 'o1', undefined]);
});

test('configuration : la règle mémorise son rattachement, la liste l\'affiche, la suppression l\'efface', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    caisseRegleAnaRemplir(); var cpt = document.getElementById('cvc-compte'); cpt.innerHTML = '<option value="6132">6132</option>'; cpt.value = '6132';
    document.getElementById('cvc-motcle').value = 'Transport'; document.getElementById('cvc-ana-aff').value = 'AF:o1'; document.getElementById('cvc-ana-section').value = 'Commercial'; await caisseAddVentilationRule();
    var cree = DATA.params.caisse_ventilation_ana['transport'], liste = (function () { var d = document.getElementById('cvc-liste'); return d ? d.textContent : ''; })();
    cpt.innerHTML = '<option value="6051">6051</option>'; cpt.value = '6051'; document.getElementById('cvc-motcle').value = 'papier'; await caisseAddVentilationRule();   /* sans rattachement */
    var papier = DATA.params.caisse_ventilation_ana['papier'];
    await caisseDeleteVentilationRule('transport'); return { cree: cree, liste: liste, papier: papier, supprime: DATA.params.caisse_ventilation_ana['transport'], libelle: _caisseRegleAnaLibelle('géomètre') };
  });
  assert.deepEqual(r.cree, { programme_id: '', operation_id: 'o1', section_analytique: 'Commercial' }); assert.match(r.liste, /Opération Z/); assert.match(r.liste, /section Commercial/); assert.equal(r.papier, undefined); assert.equal(r.supprime, undefined);
  assert.match(r.libelle, /Programme A/); assert.match(r.libelle, /section Chantier/);
});

test('rattrapage par les règles : écritures de caisse sans axe, hors manuelles et visées ; bon mis à jour', async () => {
  const app = await ouvrirApp(); await preparer(app.page);
  const r = await app.page.evaluate(async () => {
    var L = function (c, s, m) { return { compte: c, sens: s, montant: m }; }, ecr = function (id, extra) { return Object.assign({ id: id, date: '2026-03-01', libelle: 'x', lignes: [L('632', 'D', 10000), L('571', 'C', 10000)] }, extra || {}); };
    DATA.caisse_mouvements = [__mvt('m1', 'Géomètre 1', { statut: 'ventile', compte_ventile: '632' }), __mvt('m2', 'Géomètre 2', { statut: 'ventile', compte_ventile: '632', analytique_manuel: true }), __mvt('m3', 'Géomètre 3', { statut: 'ventile', compte_ventile: '632' }), __mvt('m4', 'Géomètre 4', { statut: 'ventile', compte_ventile: '605' }), __mvt('m5', 'Carburant', { statut: 'ventile', compte_ventile: '6051' })];
    DATA.ecritures = [ecr('ecr_cse_m1'), ecr('ecr_cse_m2'), ecr('ecr_cse_m3', { valide_le: '2026-04-01' }), ecr('ecr_cse_m4'), ecr('ecr_cse_m5'), ecr('autre', { lignes: [L('632', 'D', 5), L('401', 'C', 5)] })];
    anaRattrapageOuvrir(); ANA_RAT.year = 2026; anaRattrapageRendre(); var bouton = /règles de ventilation \(1\)/.test(document.getElementById('ana-rattrapage').textContent);
    var candidats = anaParRegles(2026).map(x => x.e.id); await anaRattrapageParRegles();
    var g = function (id) { return DATA.ecritures.find(x => x.id === id); };
    return { bouton: bouton, candidats: candidats, m1: [g('ecr_cse_m1').programme_id, g('ecr_cse_m1').section_analytique, DATA.caisse_mouvements[0].programme_id, DATA.caisse_mouvements[0].analytique_auto], m2: g('ecr_cse_m2').programme_id, m3: g('ecr_cse_m3').programme_id, m4: g('ecr_cse_m4').programme_id, m5: g('ecr_cse_m5').programme_id, log: window.__L.filter(x => /RATTACHEMENT_REGLES/.test(x)).length, toast: window.__T.slice(-1)[0] };
  });
  assert.equal(r.bouton, true); assert.deepEqual(r.candidats, ['ecr_cse_m1']); assert.deepEqual(r.m1, ['g1', 'Chantier', 'g1', true]);
  assert.deepEqual([r.m2, r.m3, r.m4, r.m5], [undefined, undefined, undefined, undefined]); assert.equal(r.log, 1); assert.match(r.toast, /1 écriture\(s\) rattachée\(s\) par les règles/);
});

test('plan comptable par défaut : aucun trou ni entrée vide (une virgule en trop faisait planter les recherches par .find)', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => { var P = APP.planComptable || [], trous = 0; for (var i = 0; i < P.length; i++) if (!(i in P) || !P[i] || !P[i].code) trous++; return { n: P.length, trous: trous, find: (function () { try { return !!P.find(function (c) { return c.code === '932'; }); } catch (e) { return 'ERREUR ' + e.message; } })() }; });
  assert.equal(r.trous, 0); assert.equal(r.find, true); assert.ok(r.n > 100);
});
