/* Revue architecture : savePlan sans perte du dessin, version numérique, historique, DQE orphelins, programme du plan, surface, référence unique. */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);
const PIECE = (id) => ({ id, type: 'piece', niv: 0, w: 4, h: 5, x: 0, y: 0 });

test('AR1/AR2/AR7 : modifier un plan dessiné garde dessin, conception, version numérique, surface', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; };
    DATA.plans_arch = [{ id: 'a1', ref: 'P1', conception_id: 'c1', programme_id: 'g1', version: 3, surface: 0, dessin: { elements: [{ id: 'e1', type: 'piece', niv: 0, w: 4, h: 5, x: 0, y: 0 }], niveaux: [] }, created_at: '2026-01-01' }];
    openPlanModal('a1');
    document.getElementById('plan-surface').value = ''; document.getElementById('plan-version').value = 'V9';
    await savePlan();
    var p = DATA.plans_arch[0];
    return { dessin: !!(p.dessin && p.dessin.elements.length), conc: p.conception_id, version: p.version, surface: p.surface, lib: p.version_libelle, prog: p.programme_id, cr: p.created_at };
  });
  assert.equal(r.dessin, true); assert.equal(r.conc, 'c1'); assert.equal(r.version, 3); assert.equal(r.surface, 20); assert.equal(r.lib, 'V9'); assert.equal(r.prog, 'g1'); assert.equal(r.cr, '2026-01-01');
});

test('AR2 : planVersionNum lit V2, 2 et vide', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(() => [planVersionNum({ version: 'V2' }), planVersionNum({ version: 5 }), planVersionNum({}), planVersionNum({ version: '' })]);
  assert.deepEqual(r, [2, 5, 0, 0]);
});

test('AR3 : charger un plan vide l\'historique d\'annulation', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.confirm = function () { return true; };
    DATA.plans_arch = [{ id: 'a1', ref: 'P1', dessin: { elements: [{ id: 'e1', type: 'piece', niv: 0, w: 1, h: 1, x: 0, y: 0 }], niveaux: [{ id: 'nv0', nom: 'RDC', code: 'RDC', h: 3 }] } }];
    ED.history = ['{"e":[]}', '{"e":[]}']; ED._histFonds = [{}];
    await archiChargerDessin('a1');
    return { h: ED.history.length, f: ED._histFonds.length };
  });
  assert.equal(r.h, 0); assert.equal(r.f, 0);
});

test('AR4 : DQE orphelins détectés, suppression sur confirmation, DQE manuels épargnés', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; }; var ok = false; window.confirm = function () { return ok; };
    DATA.plans_arch = [{ id: 'a1' }];
    DATA.nomenclatures = [{ id: 'n1', _plan_id: 'a1' }, { id: 'n2', _plan_id: 'gone', _plan_ref: 'VIEUX' }, { id: 'n3', _plan_id: 'gone' }, { id: 'n4' }];
    var det = dqeOrphelinsPlan(); var html = dqeOrphelinsPlanHtml();
    await dqeSupprimerOrphelinsPlan('gone'); var refus = DATA.nomenclatures.length;
    ok = true; await dqeSupprimerOrphelinsPlan('gone');
    await dqeSupprimerOrphelinsPlan('a1');
    return { det: det, html: html.indexOf('VIEUX') >= 0, refus: refus, reste: DATA.nomenclatures.map((x) => x.id) };
  });
  assert.equal(r.det.length, 1); assert.equal(r.det[0].n, 2); assert.equal(r.html, true); assert.equal(r.refus, 4); assert.deepEqual(r.reste, ['n1', 'n4']);
});

test('AR5/AR6 : l\'éditeur rattache le plan au programme de sa conception', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; }; window.prompt = function () { return 'PLAN-X'; };
    DATA.plans_arch = []; DATA.conceptions = [{ id: 'c1', programme_id: 'g1' }]; window._archiPlanCourant = null;
    ED.elements = [{ id: 'e1', type: 'piece', niv: 0, w: 2, h: 3, x: 0, y: 0 }]; ED.niveaux = [{ id: 'nv0', nom: 'RDC', code: 'RDC', h: 3 }];
    var sel = document.getElementById('archi-conception-liee'); if (!sel) { sel = document.createElement('select'); sel.id = 'archi-conception-liee'; document.body.appendChild(sel); }
    sel.innerHTML = '<option value="c1">c1</option>'; sel.value = 'c1';
    await archiEnregistrerDessin();
    var p = DATA.plans_arch[0];
    return { prog: p && p.programme_id, v: p && p.version, surf: p && p.surface };
  });
  assert.equal(r.prog, 'g1'); assert.equal(r.v, 1); assert.equal(r.surf, 6);
});

test('AR8 : référence de plan unique', async () => {
  const app = await ouvrirApp();
  const r = await app.page.evaluate(async () => {
    window.toast = function () {}; window.userPeutSurStore = function () { return true; }; window.prompt = function () { return ' plan-a '; };
    DATA.plans_arch = [{ id: 'a1', ref: 'PLAN-A' }, { id: 'a2', ref: 'PLAN-B' }];
    var e1 = planRefExiste('plan-a', 'a2'), e2 = planRefExiste('PLAN-A', 'a1');
    await archiRenommerPlan('a2');
    return { e1: e1, e2: e2, ref: DATA.plans_arch[1].ref };
  });
  assert.equal(r.e1, true); assert.equal(r.e2, false); assert.equal(r.ref, 'PLAN-B');
});
