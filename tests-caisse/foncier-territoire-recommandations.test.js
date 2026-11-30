/* Territoire : moteur de recommandations — règles explicites, justifiées, fiabilité affichée ; la direction décide (motif obligatoire). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const L = (o) => Object.assign({ id: 'x', ref: 'X', statut: 'acquis', regime: 'urbain', m2: 1000, niveau: 'aucun', zone: '', couche: '', pct: 0, nb: 0, fiab: '', m2_interdit: 0, m2_cond: 0, sans_contour: false, sans_superficie: false, datum_a_confirmer: false, sans_audit: false, dossiers_ouverts: 0 }, o);

async function prep(page) {
  await page.evaluate(() => {
    window.toast = function (m) { (window.__T = window.__T || []).push(m); }; window.logAction = async function (a, b) { (window.__L = window.__L || []).push(a + ' ' + b); };
    DATA.couches_territoriales = [{ id: 'c1', reference: 'C1', nom: 'SDUGA', type: 'sduga', version: '1', statut: 'officiel', source: 'Décret', date_source: '2023-01-01' }];
    DATA.zones_territoriales = [{ id: 'z', couche_id: 'c1', nom: 'Z', categorie: 'interdit', anneaux: [[[5, -4], [5, -3.9], [5.1, -3.9]]], bbox: [5, -4, 5.1, -3.9] }];
    DATA.params = { id: 'main' }; DATA.recherches_territoriales = [];
    APP.currentUser = APP.currentUser || { nom: 'Direction' }; window.fcDroitEcriture = function () { return true; };
    window.dbPut = async function () {}; window.syncToSupabase = function () {};
  });
}

test('sans couche active : aucune recommandation territoriale, et on le dit', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((l) => { DATA.couches_territoriales = []; return fonTerritoireRecommandations([l], []); }, L({ ref: 'A', sans_contour: true }));
  assert.equal(r.recos.length, 0); assert.match(r.bloque, /Aucune couche/);
});

test('règles : régulariser, expertiser, réévaluer — chacune justifiée, sourcée, avec sa fiabilité', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate((ls) => fonTerritoireRecommandations(ls, []).recos.map((x) => ({ id: x.id, regle: x.regle, fiab: x.fiab, prio: x.priorite, j: x.justification, s: x.source, a: x.action, h: x.hypotheses.length })),
    [L({ id: '1', ref: 'P1', datum_a_confirmer: true, sans_superficie: true }), L({ id: '2', ref: 'P2', regime: 'rural', sans_audit: true }),
     L({ id: '3', ref: 'P3', niveau: 'critique', fiab: 'confirme', zone: 'Forêt', couche: 'SDUGA', pct: 42.33, dossiers_ouverts: 2 }), L({ id: '4', ref: 'P4', niveau: 'critique', fiab: 'signal', zone: 'Route', couche: 'Projet', pct: 10, dossiers_ouverts: 1 }),
     L({ id: '5', ref: 'P5', niveau: 'critique', fiab: 'confirme', dossiers_ouverts: 0 }), L({ id: '6', ref: 'P6' })]);
  const ids = r.map((x) => x.id);
  assert.deepEqual(ids.sort(), ['expertiser:P2', 'reevaluer:P3', 'reevaluer:P4', 'regulariser:P1']);   /* P5 sans dossier ouvert, P6 sans rien : aucune reco */
  const p3 = r.find((x) => x.id === 'reevaluer:P3'), p4 = r.find((x) => x.id === 'reevaluer:P4'), p1 = r.find((x) => x.id === 'regulariser:P1');
  assert.equal(p3.fiab, 'confirme'); assert.match(p3.j, /42,3|42\.3/); assert.match(p3.a, /Suspendre/);
  assert.equal(p4.fiab, 'signal'); assert.match(p4.a, /Vérifier la donnée/, 'un signal appelle une vérification, pas un blocage');
  assert.match(p1.j, /superficie/); assert.match(p1.j, /système géodésique/); assert.equal(p1.h, 1); assert.ok(r.every((x) => x.s && x.a && x.j));
  const ordre = await app.page.evaluate((ls) => fonTerritoireRecommandations(ls, []).recos.map((x) => x.id), [L({ ref: 'A', sans_contour: true }), L({ id: '3', ref: 'P3', niveau: 'critique', fiab: 'confirme', dossiers_ouverts: 1 })]);
  assert.equal(ordre[0], 'reevaluer:P3', 'le plus grave d\'abord');
});

test('recherches enregistrées : à surveiller (probable) et opportunité (jamais plus que « signal »)', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(() => {
    DATA.recherches_territoriales = [{ id: 'r1', reference: 'REC-2026-001', nom: 'Grands secteurs', actif: true, non_lu: true,
      alertes: [{ le: '2026-11-30T10:00:00Z', cause: 'Import', nb: { nouveaux: 1, ameliores: 0, degrades: 2, perdus: 0 } }], dernier: { secteurs: { k1: { nom: 'Bingerville Nord', couche: 'SDUGA', classe: 'eleve', score: 78 }, k2: { nom: 'Autre', couche: 'SDUGA', classe: 'faible', score: 30 } } } },
      { id: 'r2', reference: 'REC-2026-002', nom: 'Suspendue', actif: false, non_lu: true, alertes: [{ nb: { nouveaux: 1, ameliores: 0, degrades: 0, perdus: 0 } }], dernier: { secteurs: { k3: { nom: 'X', couche: 'C', classe: 'eleve', score: 90 } } } }];
    return fonTerritoireRecommandations([], DATA.recherches_territoriales).recos.map((x) => ({ id: x.id, fiab: x.fiab, j: x.justification, h: x.hypotheses.join(' ') }));
  });
  assert.deepEqual(r.map((x) => x.id).sort(), ['opportunite:k1', 'surveiller:REC-2026-001']);
  assert.equal(r.find((x) => x.id === 'opportunite:k1').fiab, 'signal'); assert.match(r.find((x) => x.id === 'opportunite:k1').h, /calibrées/); assert.match(r.find((x) => x.id === 'opportunite:k1').h, /avis de valeur/);
  assert.equal(r.find((x) => x.id === 'surveiller:REC-2026-001').fiab, 'probable'); assert.match(r.find((x) => x.id === 'surveiller:REC-2026-001').j, /2 dégradé/);
});

test('décision de la direction : motif obligatoire, conservée, journalisée ; reportée reste ouverte ; nouvelle version de règle : à reconsidérer', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const r = await app.page.evaluate(async () => {
    FON_TER.tableau = { lignes: [{ id: '1', ref: 'P1', sans_contour: true, niveau: 'aucun', dossiers_ouverts: 0, m2: 1 }] };
    FON_TER.recos = fonTerritoireRecommandations(FON_TER.tableau.lignes, []);
    var host = document.createElement('div'); host.id = 'fon-ter-reco-zone'; document.body.appendChild(host);
    window.prompt = function () { return ''; }; await fonTerritoireRecoDecider(0, 'ecartee'); var sansMotif = !DATA.params.territoire_reco_decisions && (window.__T || []).join('|');
    window.prompt = function () { return 'Régularisé par le géomètre'; }; await fonTerritoireRecoDecider(0, 'ecartee');
    var d = DATA.params.territoire_reco_decisions['regulariser:P1'], sep1 = fonTerritoireRecoSepare(FON_TER.recos.recos), html = host.innerHTML;
    window.prompt = function () { return 'On attend le géomètre'; }; await fonTerritoireRecoDecider(0, 'reportee'); var sep2 = fonTerritoireRecoSepare(FON_TER.recos.recos);
    DATA.params.territoire_reco_decisions['regulariser:P1'] = { decision: 'ecartee', motif: 'ancien', par: 'A', le: '2026-01-01T00:00:00Z', v: 0 }; var sep3 = fonTerritoireRecoSepare(FON_TER.recos.recos);
    return { sansMotif: sansMotif, d: d, dec1: sep1.decidees.length, ouv1: sep1.ouvertes.length, html: html, ouv2: sep2.ouvertes.length, ouv3: sep3.ouvertes.length, log: (window.__L || []).join(' | '), partage: PARAMS_PARTAGES.indexOf('territoire_reco_decisions') >= 0 };
  });
  assert.match(r.sansMotif, /motif est obligatoire/); assert.equal(r.d.decision, 'ecartee'); assert.equal(r.d.motif, 'Régularisé par le géomètre'); assert.ok(r.d.par && r.d.le);
  assert.equal(r.dec1, 1); assert.equal(r.ouv1, 0); assert.match(r.html, /Aucune recommandation en attente/); assert.equal(r.ouv2, 1, 'reportée : reste à décider'); assert.equal(r.ouv3, 1, 'règle modifiée depuis : à reconsidérer');
  assert.match(r.log, /FONCIER_RECOMMANDATION ÉCARTER regulariser:P1 — Régularisé/); assert.equal(r.partage, true);
});

test('affichage : tableau de recommandations lisible (justification, source, hypothèses, certitude, action, boutons)', async () => {
  const app = await ouvrirApp(); await prep(app.page);
  const h = await app.page.evaluate(() => fonTerritoireRecoHtml(fonTerritoireRecommandations([{ id: '3', ref: "P'3", niveau: 'critique', fiab: 'probable', zone: 'Z', couche: 'SDUGA', pct: 20, dossiers_ouverts: 1, m2: 1 }], [])));
  assert.match(h, /Projet à réévaluer/); assert.match(h, /Source :/); assert.match(h, /Hypothèses :/); assert.match(h, /Probable/); assert.match(h, /fonTerritoireRecoDecider\(0,'retenue'\)/); assert.match(h, /Retenir/); assert.match(h, /Écarter/); assert.match(h, /Reporter/);
});
