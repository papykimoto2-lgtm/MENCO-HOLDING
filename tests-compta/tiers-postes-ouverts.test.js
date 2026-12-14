/* Postes ouverts : colonne Tiers (nom, tiers déduit des versements et commissions, sous-compte partagé, cause, détail, filtre). */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-caisse/harness');
after(fermerNavigateur);

const PREP = () => {
  window.toast = function () {};
  ['lettrage-result'].forEach((id) => { var e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; document.body.appendChild(e); } });
  DATA.clients = [{ id: 'c1', nom: 'DUPONT', prenoms: 'Jean' }, { id: 'c2', nom: 'KOUASSI', prenoms: 'Awa' }];
  DATA.apporteurs = [{ id: 'a1', nom: 'KONE', prenoms: 'Ali' }]; DATA.fournisseurs = []; DATA.employes = []; DATA.tiers_comptables = []; DATA.cessions_foncieres = [];
  DATA.versements = [{ id: 'v1', client_id: 'c1' }]; DATA.commissions = [{ id: 'cm1', apporteur_id: 'a1' }];
  window._lt = (id, d, c, mt, t) => ({ id: id, date: '2026-03-01', ref: id, libelle: 'L ' + id, montant: mt, lignes: [{ compte: d, sens: 'D', montant: mt, tiers_id: t }, { compte: c, sens: 'C', montant: mt, tiers_id: t }] });
  window._ligne = (id, d, c, mt, extra) => Object.assign({ id: id, date: '2026-03-01', ref: id, libelle: 'L ' + id, compte_debit: d, compte_credit: c, montant: mt }, extra || {});
};
const TXT = () => document.getElementById('lettrage-result').textContent;

test('TI1/TI2 : un versement client apparaît sous le nom du client sur le 419, plus d\'identifiant brut', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [_ligne('ecr_vrs_v1', '571', '41910000', 5000), _lt('x2', '571', '419', 700, 'zzzzzzzzzzzzz')];
    etatNonLettres(2026); var t = document.getElementById('lettrage-result').textContent;
    return { t: t, lt: _lettTiers(ecrLignes(DATA.ecritures[0])[1], DATA.ecritures[0]) };
  }, PREP.toString());
  assert.equal(r.lt, 'c1'); assert.match(r.t, /DUPONT Jean/); assert.match(r.t, /tiers introuvable : zzzzzzzzzzzzz/); assert.doesNotMatch(r.t, /ecr_vrs_v1/);
});

test('TI3 : la ligne 401 d\'une commission prend l\'apporteur', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [_ligne('e1', '6221', '401', 100, { commission_id: 'cm1', source: 'commission' })];
    etatNonLettres(2026);
    return document.getElementById('lettrage-result').textContent;
  }, PREP.toString());
  assert.match(r, /Ali KONE/); assert.doesNotMatch(r, /sans tiers auxiliaire/);
});

test('TI4 : sous-compte partagé par plusieurs tiers n\'identifie personne ; sous-compte propre reste identifié', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [
      _lt('a', '571', '41910000', 10, 'c1'), _lt('b', '571', '41910000', 20, 'c2'), _ligne('c', '571', '41910000', 30),
      _lt('d', '41110001', '701', 40, 'c1'), _ligne('e', '41110001', '701', 50)
    ];
    var L = function (i, k) { var e = DATA.ecritures[i]; return _lettTiersIdentifie(ecrLignes(e)[k], e, _lettRacine(ecrLignes(e)[k].compte)); };
    return { partage: L(2, 1), propre: L(4, 0), explicite: L(0, 1) };
  }, PREP.toString());
  assert.deepEqual(r, { partage: false, propre: true, explicite: true });
});

test('TI7 : cause affichée, détail au clic, filtre « sans tiers »', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [_ligne('ecr_cse_1', '422', '571', 900), _ligne('ecr_vrs_v1', '571', '419', 5000)];
    etatNonLettres(2026); var avant = document.getElementById('lettrage-result').querySelectorAll('tbody tr').length; var cause = document.getElementById('lettrage-result').textContent;
    var tr = Array.prototype.filter.call(document.querySelectorAll('#lettrage-result tbody tr'), (x) => x.textContent.indexOf('sans bénéficiaire') >= 0)[0]; tr.click();
    var det = document.getElementById('lett-poste-detail').textContent;
    var cb = document.getElementById('lett-sans-tiers'); cb.checked = true; cb.onchange(); cb = document.getElementById('lett-sans-tiers');
    var apres = document.getElementById('lettrage-result').querySelectorAll('tbody tr').length;
    return { avant: avant, apres: apres, cause: cause, det: det, coche: cb.checked };
  }, PREP.toString());
  assert.equal(r.avant, 2); assert.equal(r.apres, 1); assert.match(r.cause, /sans bénéficiaire/); assert.match(r.det, /Cause probable/); assert.match(r.det, /ecr_cse_1/); assert.equal(r.coche, true);
});
