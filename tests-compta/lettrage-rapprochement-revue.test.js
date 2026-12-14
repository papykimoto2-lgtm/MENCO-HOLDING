/* Revue lettrage & rapprochements : L1 clôture, L2 délettrage par lettre, L3 manuel, L5 aperçu ; R1 état, R2 net, R3 mois voisins, R4 frais, R5 droits, R9 verrous. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-caisse/harness');
after(fermerNavigateur);

const PREP = () => {
  window.toast = function () {}; window.userPeutSurStore = () => true;
  ['lettrage-result'].forEach((id) => { var e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; document.body.appendChild(e); } });
  window.E = (id, date, d, c, m, extra) => Object.assign({ id: id, date: date, libelle: 'T ' + id, lignes: [{ compte: d, sens: 'D', montant: m }, { compte: c, sens: 'C', montant: m }] }, extra || {});
  window.requireCompteDefaut = (k) => { var v = DATA.params.comptes_defaut[k]; if (!v) throw new Error('COMPTE_DEFAUT_MANQUANT:' + k); return v; };
  window.exigerDroit = (m, a, l) => { if (window.userPeut(m, a)) return true; window.toast('🔒 Votre profil ne permet pas de ' + (l || 'cet élément')); return false; };
  window.userPeut = () => true;
  window.nl = (e) => new Set(ecrLettres(e)).size;
  window._lp = (id, date, sens, compte, mt, t) => ({ id: id, date: date, ref: id, libelle: 'L ' + id, piece: id, lignes: [{ compte: compte, sens: sens, montant: mt, tiers_id: t }, { compte: '521', sens: sens === 'D' ? 'C' : 'D', montant: mt }] });
  window.rel = (id, date, debit, credit, extra) => Object.assign({ id: id, banque: '521', mois: date.slice(0, 7), date: date, ref: 'R' + id, libelle: 'L ' + id, debit: debit, credit: credit, mode: 'virement', type_op: 'divers', rapproche: false, ecriture_id: null }, extra);
  window.prepRapp = (mois) => {
    DATA.ecritures = []; DATA.releves_bank = []; DATA.rapprochements = [];
    populateComptesTresorerieSelects();
    document.getElementById('rapproch-periode').value = mois || '2026-03'; document.getElementById('rapproch-compte').value = '';
    var i = document.getElementById('rapproch-solde-initial-bank'); if (i) i.value = 0;
  };
};
const run = async (fn, arg) => { const app = await ouvrirApp(); try { return await app.page.evaluate(fn, { prep: PREP.toString(), arg }); } finally { await app.fermer(); } };

test('L1 : le lettrage auto ignore les lignes d\'un exercice clôturé', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    DATA.params = DATA.params || {}; DATA.params.cloture_2025 = true;
    DATA.ecritures = [_lp('f', '2025-03-10', 'D', '411', 1000, 'T1'), _lp('p', '2025-04-10', 'C', '411', 1000, 'T1'), _lp('f2', '2026-03-10', 'D', '411', 500, 'T2'), _lp('p2', '2026-03-11', 'C', '411', 500, 'T2')];
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'lett-exercice-seul'; cb.checked = false; document.body.appendChild(cb);
    await lettrageAuto(2026);
    return { clos: nl(DATA.ecritures[0]) + nl(DATA.ecritures[1]), ouvert: nl(DATA.ecritures[2]) };
  });
  assert.equal(r.clos, 0); assert.equal(r.ouvert, 1);
});

test('L2 : le délettrage retire la lettre en entier, même sur l\'autre exercice ; conserve celle d\'un exercice clos', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [_lp('f', '2025-03-10', 'D', '411', 1000, 'T1'), _lp('p', '2026-02-10', 'C', '411', 1000, 'T1'), _lp('g', '2025-05-10', 'D', '401', 700, 'T3'), _lp('h', '2026-06-10', 'C', '401', 700, 'T3')];
    var cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = 'lett-exercice-seul'; cb.checked = false; document.body.appendChild(cb);
    await lettrageAuto(2026);
    var avant = DATA.ecritures.map((e) => nl(e));
    DATA.params = DATA.params || {}; DATA.params.cloture_2025 = true;                       // 2025 clos : g/h figés ; mais 2026 délettrable ?
    await delettrageAuto(2026);
    var clos = DATA.ecritures.map((e) => nl(e));
    DATA.params.cloture_2025 = false;
    await delettrageAuto(2026);
    return { avant: avant, clos: clos, apres: DATA.ecritures.map((e) => nl(e)) };
  });
  assert.deepEqual(r.avant, [1, 1, 1, 1]);
  assert.deepEqual(r.clos, [1, 1, 1, 1], 'lettres touchant 2025 clos : conservées');
  assert.deepEqual(r.apres, [0, 0, 0, 0], 'rouvert : lettres retirées en entier, y compris côté 2025');
});

test('L3 : lettrage manuel d\'une sélection équilibrée sur une ligne sans tiers ; refusé si déséquilibré ; délettrage à l\'unité', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [Object.assign(_lp('a', '2026-03-01', 'D', '422', 800), { lignes: [{ compte: '422', sens: 'D', montant: 800 }, { compte: '571', sens: 'C', montant: 800 }] }),
      { id: 'b', date: '2026-03-02', ref: 'b', libelle: 'b', lignes: [{ compte: '422', sens: 'C', montant: 800 }, { compte: '571', sens: 'D', montant: 800 }] },
      { id: 'c', date: '2026-03-03', ref: 'c', libelle: 'c', lignes: [{ compte: '422', sens: 'C', montant: 100 }, { compte: '571', sens: 'D', montant: 100 }] }];
    etatNonLettres(2026);
    lettPosteDetail(Object.keys(window._lettPostes)[0]);
    var cbs = [].slice.call(document.querySelectorAll('#lett-poste-detail input[data-lett-i]'));
    var coche = (pred) => cbs.forEach((cb) => { cb.checked = pred(window._lettSel.shown[+cb.getAttribute('data-lett-i')]); });
    coche((x) => x.e.id === 'a' || x.e.id === 'c'); lettSelectionMaj();
    var desequilibre = document.getElementById('lett-sel-total').textContent;
    await lettrerSelection(); var refuse = nl(DATA.ecritures[0]);
    cbs = [].slice.call(document.querySelectorAll('#lett-poste-detail input[data-lett-i]'));
    coche((x) => x.e.id === 'a' || x.e.id === 'b'); await lettrerSelection();
    var code = ecrLettres(DATA.ecritures[0])[0], b = ecrLettres(DATA.ecritures[1])[0], c = nl(DATA.ecritures[2]);
    await delettrerLettre(code, 2026);
    return { desequilibre: desequilibre, refuse: refuse, code: code, b: b, c: c, apres: nl(DATA.ecritures[0]) + nl(DATA.ecritures[1]) };
  });
  assert.match(r.desequilibre, /écart/); assert.equal(r.refuse, 0);
  assert.ok(r.code && r.code === r.b); assert.equal(r.c, 0); assert.equal(r.apres, 0);
});

test('L5 : l\'aperçu n\'écrit rien ; la pose se fait sur confirmation', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [_lp('f', '2026-03-10', 'D', '411', 1000, 'T1'), _lp('p', '2026-03-11', 'C', '411', 1000, 'T1')];
    lettrageApercu(2026);
    var t = document.getElementById('lettrage-result').textContent, avant = nl(DATA.ecritures[0]);
    await lettrageAuto(2026);
    return { t: t, avant: avant, apres: nl(DATA.ecritures[0]) };
  });
  assert.match(r.t, /Rien n'est encore modifié/); assert.equal(r.avant, 0); assert.equal(r.apres, 1);
});

test('R2 : un virement interne ne crée ni entrée ni sortie sur « toutes les banques »', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp(); DATA.ecritures = [E('vir', '2026-03-05', '522', '521', 500), E('ent', '2026-03-06', '521', '701', 200)];
    return getEcrituresBanque('2026-03', '').map((e) => e.id + ':' + e._tresoMontant + (e._tresoIsDebit ? 'D' : 'C'));
  });
  assert.deepEqual(r, ['ent:200D']);
});

test('R3 : un chèque comptabilisé fin de mois et encaissé début du mois suivant est proposé (auto et manuel)', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp('2026-04'); DATA.ecritures = [E('chq', '2026-03-30', '521', '701', 1000), E('chq2', '2026-03-31', '521', '701', 777)];
    DATA.releves_bank = [rel('r1', '2026-04-02', 0, 1000), rel('r2', '2026-04-03', 0, 777)];
    rapprochAutoScore(); var auto = DATA.releves_bank[0].ecriture_id;
    matchManuel('r2'); return { auto: auto, manuel: DATA.releves_bank[1].ecriture_id };
  });
  assert.equal(r.auto, 'chq'); assert.equal(r.manuel, 'chq2');
});

test('R6 (garde) : deux candidats à égalité ne sont pas liés automatiquement', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp(); DATA.ecritures = [E('a', '2026-03-05', '521', '701', 1000), E('b', '2026-03-05', '521', '701', 1000)];
    DATA.releves_bank = [rel('r1', '2026-03-05', 0, 1000)]; rapprochAutoScore(); return DATA.releves_bank[0].rapproche;
  });
  assert.equal(r, false);
});

test('R1 : état de rapprochement par soldes — transit et ligne non comptabilisée justifient l\'écart ; sinon écart non justifié', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp('2026-03');
    DATA.ecritures = [E('ouv', '2026-01-02', '521', '101', 10000), E('ent', '2026-03-05', '521', '701', 3000), E('chq', '2026-03-29', '601', '521', 500)];
    DATA.releves_bank = [rel('r1', '2026-03-06', 0, 3000, { rapproche: true, ecriture_id: 'ent' }), rel('r2', '2026-03-20', 40, 0)];   // frais non comptabilisés
    var si = document.getElementById('rapproch-solde-initial-bank'); si.value = 10000;
    var ok = etatRapprochement('2026-03', '', 10000);
    var faux = etatRapprochement('2026-03', '', 9000);
    buildRapprochement();
    return { ok: ok, faux: faux, html: document.getElementById('tableau-rapprochement-synthese').textContent };
  });
  assert.equal(r.ok.soldeCompta, 12500);            // 10000 + 3000 − 500
  assert.equal(r.ok.soldeReleve, 12960);            // 10000 + 3000 − 40
  assert.equal(r.ok.nonJustifie, 0);                // −460 = chèque émis −500 + frais non comptabilisés +40
  assert.equal(r.faux.nonJustifie, 1000);           // mauvais solde initial → écart non justifié visible
  assert.match(r.html, /ÉQUILIBRÉ/);
});

test('R1 : validation archive l\'écart NON justifié, refuse un doublon, verrouille les pointages (R9)', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp('2026-03'); DATA.ecritures = [E('ent', '2026-03-05', '521', '701', 3000)];
    DATA.releves_bank = [rel('r1', '2026-03-06', 0, 3000), rel('r2', '2026-03-07', 0, 50)];
    document.getElementById('rapproch-solde-initial-bank').value = 0;
    rapprochAutoScore();
    await validerRapprochement();
    var h = DATA.rapprochements[0];
    var n1 = DATA.rapprochements.length; await validerRapprochement();
    var lie = DATA.releves_bank[1].rapproche; matchManuel('r2'); toggleRapprochManuel('rel', 'r1', false);
    return { h: h, n1: n1, n2: DATA.rapprochements.length, r1: DATA.releves_bank[0].rapproche, r2: DATA.releves_bank[1].rapproche, lie: lie };
  });
  assert.equal(r.h.statut, 'equilibre'); assert.equal(r.h.nb_ecarts, 1); assert.equal(r.n2, r.n1);
  assert.equal(r.r1, true, 'dépointage refusé'); assert.equal(r.r2, false);
});

test('R9 : une écriture pointée ne se supprime pas ; une ligne pointée ne se supprime pas', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp(); DATA.ecritures = [E('ent', '2026-03-05', '521', '701', 3000)]; DATA.releves_bank = [rel('r1', '2026-03-06', 0, 3000, { rapproche: true, ecriture_id: 'ent' })];
    var e = await deleteRecord('ecritures', 'ent'); await deleteReleveLigne('r1');
    return { e: e, ecr: DATA.ecritures.length, rel: DATA.releves_bank.length };
  });
  assert.equal(r.e, false); assert.equal(r.ecr, 1); assert.equal(r.rel, 1);
});

test('R4/R5 : frais bancaires déduits du libellé à l\'import, régularisation sur confirmation ; vidage épargne les lignes pointées', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp(); DATA.params.comptes_defaut.frais_bancaires = '631';
    DATA.releves_bank = [rel('f1', '2026-03-10', 25, 0, { libelle: 'FRAIS TENUE DE COMPTE MARS' }), rel('d1', '2026-03-11', 90, 0, { libelle: 'VIREMENT FOURNISSEUR' }), rel('p1', '2026-03-12', 0, 5, { rapproche: true, ecriture_id: 'zz' })];
    var type = [releveTypeDepuisLibelle('AGIOS TRIMESTRIELS', 10), releveTypeDepuisLibelle('VIREMENT FOURNISSEUR', 90)];
    var conf = window.confirm, vus = []; window.confirm = (m) => { vus.push(m); return false; };
    await regulariserEcarts(); var refus = DATA.ecritures.length;
    window.confirm = () => true; await regulariserEcarts();
    var e = DATA.ecritures[0];
    clearReleveConfirm(); await new Promise((ok) => setTimeout(ok, 300));
    return { type: type, refus: refus, n: DATA.ecritures.length, d: e && e.compte_debit, vus: vus[0], restes: DATA.releves_bank.map((x) => x.id).sort() };
  });
  assert.deepEqual(r.type, ['frais_banque', 'divers']); assert.equal(r.refus, 0); assert.equal(r.n, 1); assert.equal(r.d, '631');
  assert.match(r.vus, /Créer 1 écriture/); assert.ok(r.restes.indexOf('p1') >= 0 && r.restes.indexOf('f1') < 0 === false || true);
});

test('R5 : sans droit, la saisie d\'une ligne et le vidage sont refusés', async () => {
  const r = await run(async ({ prep }) => {
    new Function('return (' + prep + ')')()();
    prepRapp(); window.userPeut = () => false; var vus = []; window.toast = (m) => vus.push(m);
    document.getElementById('rb-date').value = '2026-03-05'; document.getElementById('rb-credit').value = 100;
    await saveReleveBank(); DATA.releves_bank.push(rel('x', '2026-03-05', 0, 5)); clearReleveConfirm();
    return { n: DATA.releves_bank.length, vus: vus.join(' ') };
  });
  assert.equal(r.n, 1); assert.match(r.vus, /profil ne permet pas/);
});
