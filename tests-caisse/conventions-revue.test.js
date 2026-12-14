/* Revue conventions et chantiers : avenants idempotents, workflow, garde-fous comptables, 0 % valide, validation, échappement. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

const PREP = () => {
  window.toast = function () { window.__T = (window.__T || []).concat([].slice.call(arguments).slice(0, 1)); };
  window.userPeutSurStore = function () { return true; }; window.userPeut = function () { return true; };
  window.confirm = function () { return true; }; window.alert = function () {};
  APP.currentUser = { nom: 'Admin', role: 'admin' };
  window.__set = function (id, v) { var e = document.getElementById(id); if (!e) throw new Error('champ absent ' + id); if (e.tagName === 'SELECT' && !Array.prototype.some.call(e.options, (o) => o.value === v)) { var o = document.createElement('option'); o.value = v; o.textContent = v; e.appendChild(o); } e.value = v; };
};

test('CV1 : avenant signé enregistré deux fois = appliqué une fois ; suppression retranche', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.conventions = [{ id: 'c1', numero: 'C1', montant_ht: 1000, montant_ttc: 1180, montant_tva: 180 }]; DATA.avenants = []; DATA.situations = [];
    APP.editingId = null;
    __set('av-convention', 'c1'); __set('av-numero', 'AV1'); __set('av-date', '2026-01-01'); __set('av-objet', 'x'); __set('av-montant-ht', '100'); __set('av-tva', '18'); __set('av-montant-ttc', '118');
    __set('av-delai-supp', '0'); __set('av-nouvelle-date-fin', ''); __set('av-motif', ''); __set('av-statut', 'signe'); __set('av-justification', '');
    await saveAvenant(); var apres1 = DATA.conventions[0].montant_ht;
    APP.editingId = DATA.avenants[0].id; await saveAvenant(); var apres2 = DATA.conventions[0].montant_ht;
    await deleteAvenant(DATA.avenants[0].id);
    var c = DATA.conventions[0];
    return { apres1: apres1, apres2: apres2, final: c.montant_ht, ttc: c.montant_ttc, tva: c.montant_tva, nb: DATA.avenants.length };
  }, PREP.toString());
  assert.equal(r.apres1, 1100); assert.equal(r.apres2, 1100); assert.equal(r.final, 1000); assert.equal(r.ttc, 1180); assert.equal(r.tva, 180); assert.equal(r.nb, 0);
});

test('CV1/CV7 : suppression refusée si le marché passerait sous le facturé', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.conventions = [{ id: 'c1', numero: 'C1', montant_ht: 1100, montant_ttc: 1298, montant_tva: 198 }];
    DATA.avenants = [{ id: 'a1', convention_id: 'c1', statut: 'signe', montant_ht: 100, montant_ttc: 118, _applique: { ht: 100, ttc: 118 } }];
    DATA.situations = [{ id: 's1', convention_id: 'c1', statut: 'validee', montant_ht: 1050 }];
    await deleteAvenant('a1');
    return { ht: DATA.conventions[0].montant_ht, nb: DATA.avenants.length };
  }, PREP.toString());
  assert.equal(r.ht, 1100); assert.equal(r.nb, 1);
});

test('CV5 : 0 reste 0, champ vide prend le défaut', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    __set('cv-tva', '0'); var a = numChamp('cv-tva', 18); __set('cv-tva', ''); var b = numChamp('cv-tva', 18); __set('cv-tva', '5,5'); var c = numChamp('cv-tva', 18);
    return [a, b, c, valOuDef(0, 10), valOuDef(undefined, 10), valOuDef('', 20)];
  }, PREP.toString());
  assert.deepEqual(r, [0, 18, 5.5, 0, 10, 20]);
});

test('CV7 : modifier une convention garde les champs hors formulaire ; HT sous le facturé refusé', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.constructeurs = [{ id: 'k1', raison_sociale: 'K' }]; DATA.programmes = [{ id: 'p1', nom: 'P' }]; DATA.situations = [];
    DATA.conventions = [{ id: 'c1', numero: 'C1', constructeur_id: 'k1', programme_id: 'p1', montant_ht: 1000, statut: 'signe', champ_externe: 'garde', created_at: '2026-01-01' }];
    openConvention('c1');
    __set('cv-numero', 'C1'); __set('cv-constructeur', 'k1'); __set('cv-montant-ht', '1000'); __set('cv-tva', '0'); __set('cv-retenue-pct', '0'); __set('cv-statut', 'signe');
    await saveConvention('enregistrer');
    var c = DATA.conventions[0]; var gardes = { ext: c.champ_externe, cr: c.created_at, tva: c.tva_pct, ret: c.retenue_pct };
    DATA.situations = [{ id: 's1', convention_id: 'c1', statut: 'validee', montant_ht: 900 }];
    openConvention('c1'); __set('cv-numero', 'C1'); __set('cv-constructeur', 'k1'); __set('cv-montant-ht', '800'); __set('cv-statut', 'signe');
    await saveConvention('enregistrer');
    return { gardes: gardes, ht: DATA.conventions[0].montant_ht };
  }, PREP.toString());
  assert.deepEqual(r.gardes, { ext: 'garde', cr: '2026-01-01', tva: 0, ret: 0 }); assert.equal(r.ht, 1000);
});

test('CV7 : changement interne/externe refusé dès qu\'une situation existe', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.constructeurs = [{ id: 'k1', raison_sociale: 'K', interne: false }]; DATA.conventions = [{ id: 'c1', constructeur_id: 'k1' }]; DATA.situations = [{ id: 's1', convention_id: 'c1' }];
    openConstructeur('k1'); document.getElementById('con-interne').checked = true; await saveConstructeur();
    return DATA.constructeurs[0].interne;
  }, PREP.toString());
  assert.equal(r, false);
});

test('CV3 : situation non modifiable si une écriture est lettrée ; purge refusée = aucune recréation', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.ecritures = [{ id: 'ecr_situ_s1', ref: 'SIT-1', lettrage: 'A', date: '2026-01-01' }];
    var motif = situBloquee({ id: 's1', statut: 'validee', date: null }, null);
    window.requireCompteDefaut = function (k) { return '6' + k.length; };
    window.deleteRecord = async function () { return false; };
    var n0 = DATA.ecritures.length;
    DATA.ecritures = [{ id: 'ecr_situ_s2', ref: 'SIT-2', date: '2026-01-01' }];
    var ok = await situComptabiliser({ id: 's2', numero: 'N2', statut: 'validee', montant_ht: 100, montant_ttc: 118, net: 118, date: '2026-01-02', convention_id: 'c1' }, { id: 'c1', constructeur_id: 'k1' });
    return { motif: motif, ok: ok, nb: DATA.ecritures.length };
  }, PREP.toString());
  assert.match(r.motif, /lettrée/); assert.equal(r.ok, false); assert.equal(r.nb, 1);
});

test('CV4 : net incohérent refusé à l\'enregistrement d\'une situation validée', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    DATA.constructeurs = [{ id: 'k1', raison_sociale: 'K' }]; DATA.conventions = [{ id: 'c1', numero: 'C1', constructeur_id: 'k1', montant_ht: 10000 }]; DATA.situations = []; DATA.ecritures = [];
    APP.editingId = null;
    __set('situ-convention', 'c1'); __set('situ-numero', 'S1'); __set('situ-date', '2026-01-02'); __set('situ-mode-decompte', 'direct'); __set('situ-montant-ht', '1000');
    __set('situ-tva', '18'); __set('situ-montant-ttc', '1180'); __set('situ-avance-recup', '0'); __set('situ-retenue', '100'); __set('situ-net', '999'); __set('situ-avancement', '10'); __set('situ-mode', 'virement'); __set('situ-statut', 'validee');
    await saveSituationAndCompta();
    return { nb: DATA.situations.length, t: (window.__T || []).join('|') };
  }, PREP.toString());
  assert.equal(r.nb, 0); assert.match(r.t, /Net à payer incohérent/);
});

test('CV2 : approuver un avenant l\'applique, approuver une situation la comptabilise', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    window.requireCompteDefaut = function (k) { return '6' + k.length; }; window.notifierTitre = function () {}; window.ajouterHistorique = async function () {};
    DATA.constructeurs = [{ id: 'k1', raison_sociale: 'K' }]; DATA.ecritures = [];
    DATA.conventions = [{ id: 'c1', numero: 'C1', constructeur_id: 'k1', montant_ht: 1000, montant_ttc: 1180, montant_tva: 180 }];
    DATA.avenants = [{ id: 'a1', numero: 'A1', convention_id: 'c1', statut: 'en_attente_validation', montant_ht: 100, montant_ttc: 118 }];
    DATA.situations = [{ id: 's1', numero: 'S1', convention_id: 'c1', statut: 'soumise', montant_ht: 500, montant_ttc: 590, retenue: 50, avance_recup: 0, net: 540, date: '2026-01-02', mode: 'virement' }];
    __set('validation-decision', 'approuve'); __set('validation-commentaire', '');
    window._currentValidationItem = { type: 'avenant', id: 'a1' }; _currentValidationItem = window._currentValidationItem;
    await soumettreValidation(); var ht = DATA.conventions[0].montant_ht;
    _currentValidationItem = { type: 'situation', id: 's1' };
    await soumettreValidation();
    return { ht: ht, stA: DATA.avenants[0].statut, stS: DATA.situations[0].statut, ecr: DATA.ecritures.map((e) => e.id).sort() };
  }, PREP.toString());
  assert.equal(r.ht, 1100); assert.equal(r.stA, 'signe'); assert.equal(r.stS, 'validee'); assert.ok(r.ecr.indexOf('ecr_situ_s1') >= 0, JSON.stringify(r.ecr));
});

test('CV6 : droits et auto-validation contrôlés dans la fonction', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async (prep) => {
    new Function('return (' + prep + ')')()();
    window.notifierTitre = function () {}; window.ajouterHistorique = async function () {};
    DATA.conventions = [{ id: 'c1', numero: 'C1', statut: 'en_attente_validation', soumis_par: 'Val' }];
    __set('validation-decision', 'approuve'); _currentValidationItem = { type: 'convention', id: 'c1' };
    APP.currentUser = { nom: 'Simple', role: 'comptable' }; await soumettreValidation(); var a = DATA.conventions[0].statut;
    APP.currentUser = { nom: 'Val', role: 'validateur' }; await soumettreValidation(); var b = DATA.conventions[0].statut;
    APP.currentUser = { nom: 'Autre', role: 'validateur' }; await soumettreValidation(); var c = DATA.conventions[0].statut;
    return [a, b, c];
  }, PREP.toString());
  assert.deepEqual(r, ['en_attente_validation', 'en_attente_validation', 'signe']);
});

test('CV8 : listes et impressions échappent les valeurs saisies', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate((prep) => {
    new Function('return (' + prep + ')')()();
    var X = '<img src=x onerror=window.__xss=1>';
    DATA.constructeurs = [{ id: 'k1', raison_sociale: X, rccm: X, statut: 'actif' }]; DATA.programmes = [{ id: 'p1', nom: X }];
    DATA.conventions = [{ id: 'c1', numero: X, constructeur_id: 'k1', programme_id: 'p1', objet: X, description: X, conditions_reception: X, statut: 'signe', valide_par: X }];
    DATA.situations = [{ id: 's1', numero: X, convention_id: 'c1', date: X, statut: 'soumise', travaux: X }]; DATA.avenants = [{ id: 'a1', numero: X, convention_id: 'c1', objet: X, date: X, statut: 'projet' }];
    ['tbody-conventions', 'tbody-constructeurs', 'tbody-situations', 'tbody-avenants', 'situ-synthese-conv'].forEach((id) => { if (!document.getElementById(id)) { var e = document.createElement(id.indexOf('tbody') === 0 ? 'tbody' : 'div'); e.id = id; document.body.appendChild(e); } });
    renderConventions(); renderConstructeurs(); renderSituations(); renderAvenants();
    var html = ''; window.open = function () { return { document: { write: function (h) { html += h; }, close: function () {}, body: null, querySelector: function () { return null; } }, print: function () {} }; };
    printConventionId('c1'); printSituation('s1');
    var liste = ['tbody-conventions', 'tbody-constructeurs', 'tbody-situations', 'tbody-avenants', 'situ-synthese-conv'].map((id) => document.getElementById(id).querySelectorAll('img').length);
    return { xss: !!window.__xss, imgs: liste, impr: html.indexOf('<img src=x') >= 0, imprEsc: html.indexOf('&lt;img') >= 0 };
  }, PREP.toString());
  assert.equal(r.xss, false); assert.deepEqual(r.imgs, [0, 0, 0, 0, 0]); assert.equal(r.impr, false); assert.equal(r.imprEsc, true);
});
