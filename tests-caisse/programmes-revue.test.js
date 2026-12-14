/* Revue programmes : échappement, garde-fou suppression, cascade plans, alignement nb_lots, fusion à l'enregistrement. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

test('G1 : nom et localisation échappés dans la liste', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => {
    window.toast = function () {};
    var d = document.getElementById('programmes-list') || (function () { var x = document.createElement('div'); x.id = 'programmes-list'; document.body.appendChild(x); return x; })();
    DATA.programmes = [{ id: 'p1', nom: '<img src=x onerror=window.__xss=1>', localisation: '<b id=zz>L</b>', nb_lots: 0 }]; DATA.lots = [];
    renderProgrammes();
    return { xss: !!window.__xss, img: d.querySelectorAll('img').length, zz: !!document.getElementById('zz'), txt: d.textContent.indexOf('<img src=x') >= 0 };
  });
  assert.equal(r.xss, false); assert.equal(r.img, 0); assert.equal(r.zz, false); assert.equal(r.txt, true);
});

test('G2 : suppression refusée si un souscripteur est rattaché', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    var msg = ''; window.alert = function (m) { msg = m; }; window.confirm = function () { return true; };
    DATA.programmes = [{ id: 'p1', nom: 'P' }]; DATA.lots = [{ id: 'l1', programme_id: 'p1' }];
    DATA.clients = [{ id: 'c1', lot_id: 'l1' }]; DATA.conventions = []; DATA.versements = [];
    await deleteProgramme('p1');
    return { msg: msg, reste: DATA.programmes.length, lots: DATA.lots.length };
  });
  assert.match(r.msg, /1 souscripteur\(s\)/); assert.equal(r.reste, 1); assert.equal(r.lots, 1);
});

test('G3 : plans et DQE liés par conception_id trouvés et supprimés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; };
    DATA.plans_arch = [{ id: 'a1', conception_id: 'c1' }, { id: 'a2', conception_id: 'c2' }];
    DATA.nomenclatures = [{ id: 'n1', _plan_id: 'a1' }, { id: 'n2', _plan_id: 'a2' }];
    var l = plansDeConception('c1'); var avant = { plans: l.plans.length, dqe: l.dqe.length };
    await supprimerPlansDeConception('c1');
    return { avant: avant, plans: DATA.plans_arch.map((x) => x.id), dqe: DATA.nomenclatures.map((x) => x.id) };
  });
  assert.deepEqual(r.avant, { plans: 1, dqe: 1 }); assert.deepEqual(r.plans, ['a2']); assert.deepEqual(r.dqe, ['n2']);
});

test('G4/G6 : écart nb_lots et parcelle introuvable signalés, alignement après confirmation', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; var ok = false; window.confirm = function () { return ok; };
    DATA.parcelles = []; DATA.lots = [{ id: 'l1', programme_id: 'p1' }, { id: 'l2', programme_id: 'p1' }];
    DATA.programmes = [{ id: 'p1', nom: 'P', nb_lots: 5, parcelle_id: 'zz' }];
    var an = progAnomalies(DATA.programmes[0], 2).map((a) => a.texte.slice(0, 20));
    ok = false; await progAlignerNbLots('p1'); var refus = DATA.programmes[0].nb_lots;
    ok = true; await progAlignerNbLots('p1'); var apres = DATA.programmes[0].nb_lots;
    return { an: an, refus: refus, apres: apres, restant: progAnomalies(DATA.programmes[0], 2).length };
  });
  assert.equal(r.an.length, 2); assert.equal(r.refus, 5); assert.equal(r.apres, 2); assert.equal(r.restant, 1);
});

test('G5 : modification conserve les champs hors formulaire', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {};
    DATA.programmes = [{ id: 'p1', nom: 'Ancien', created_at: '2024-01-01', champ_externe: 'garde' }]; DATA.lots = [];
    openProgrammeModal('p1'); document.getElementById('p-nom').value = 'Nouveau'; await saveProgramme();
    var p = DATA.programmes.find((x) => x.id === 'p1');
    return { nom: p.nom, ext: p.champ_externe, cr: p.created_at };
  });
  assert.equal(r.nom, 'Nouveau'); assert.equal(r.ext, 'garde'); assert.equal(r.cr, '2024-01-01');
});
