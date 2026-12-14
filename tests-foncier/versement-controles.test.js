const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

/* Saisie d'un versement : montant > 0, date non future, trop-perçu confirmé, rattachement lot au changement de client, ventilation multi-lots. */
const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.CONF = []; window.ANS = true; window.confirm = function (m) { CONF.push(m); return ANS; };
  window.renderVersements = function(){}; window.refreshDashboard = function(){}; window.renderComptaVersements = function(){};
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { client_lots: '4111', client_acomptes: '419', vente_lot_produit: '7011', terrain_produit: '7021', terrain_tva_collectee: '4431' });
  DATA.ecritures = []; DATA.versements = []; DATA.commissions = [];
  DATA.programmes = [{ id: 'g1', nom: 'P1' }, { id: 'g2', nom: 'P2' }];
  DATA.lots = [
    { id: 'l1', programme_id: 'g1', numero: '1', nature: 'maison', prix: 20000000, statut: 'reserve', client_id: 'c1' },
    { id: 'l2', programme_id: 'g1', numero: '2', nature: 'maison', prix: 10000000, statut: 'reserve', client_id: 'c1' },
    { id: 'l3', programme_id: 'g2', numero: '3', nature: 'maison', prix: 15000000, statut: 'reserve', client_id: 'c2' }];
  DATA.clients = [
    { id: 'c1', nom: 'A', prenoms: 'a', lot_id: 'l1', lot_ids: ['l1', 'l2'], montant_total: 30000000 },
    { id: 'c2', nom: 'B', prenoms: 'b', lot_id: 'l3', lot_ids: ['l3'], montant_total: 15000000 }];
  window.saisir = async function (o) {
    populateClientSelects(); APP._editVersementId = o.edit || null;
    const set = function (id, v) { document.getElementById(id).value = v; };
    set('v-client', o.cid); updateClientSolde(); if (o.lot !== undefined) set('v-lot', o.lot);
    set('v-date', o.date || today()); set('v-type', o.type || 'apport'); set('v-montant', o.montant); set('v-mode', 'virement');
    TOASTS.length = 0; CONF.length = 0;
    await savePaiement();
  };
};
const vrs = () => DATA.versements.map(v => ({ id: v.id, c: v.client_id, l: v.lot_id, p: v.programme_id, m: v.montant }));

test('V1 montant négatif ou nul refusé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await saisir({ cid: 'c2', montant: -500000 }); const a = DATA.versements.length, ta = TOASTS.join('|');
      await saisir({ cid: 'c2', montant: 0 }); return { a, ta, b: DATA.versements.length };
    });
    assert.equal(r.a, 0); assert.equal(r.b, 0); assert.match(r.ta, /strictement positif/);
  } finally { await app.fermer(); }
});

test('V6 date future refusée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const d = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
      await saisir({ cid: 'c2', montant: 1000000, date: d }); return { n: DATA.versements.length, t: TOASTS.join('|') };
    });
    assert.equal(r.n, 0); assert.match(r.t, /Date future/);
  } finally { await app.fermer(); }
});

test('V2 trop-perçu : confirmation ; refus = rien enregistré ; edition exclut le versement lui-même', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      ANS = false; await saisir({ cid: 'c2', montant: 16000000 });
      const refuse = DATA.versements.length, msg = CONF.join('|');
      ANS = true; await saisir({ cid: 'c2', montant: 15000000 }); const plein = DATA.versements.length, confPlein = CONF.length;
      const id = DATA.versements[0].id; ANS = false;
      await saisir({ cid: 'c2', montant: 15000000, edit: id }); const confEdit = CONF.filter(function (m) { return /dépasse/.test(m); }).length;
      return { refuse, msg, plein, confPlein, confEdit };
    });
    assert.equal(r.refuse, 0); assert.match(r.msg, /dépasse le reste dû/); assert.match(r.msg, /excédent 1/);
    assert.equal(r.plein, 1); assert.equal(r.confPlein, 0); assert.equal(r.confEdit, 0);
  } finally { await app.fermer(); }
});

test('V5 multi-lots : sans lot désigné = ventilé prorata ; lot désigné = 100 % sur ce lot', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await saisir({ cid: 'c1', montant: 3000000 });
      const v1 = DATA.versements[0], e1 = DATA.ecritures.find(function (e) { return e.id === 'ecr_vrs_' + v1.id; });
      await saisir({ cid: 'c1', montant: 1000000, lot: 'l2' });
      const v2 = DATA.versements[1], e2 = DATA.ecritures.find(function (e) { return e.id === 'ecr_vrs_' + v2.id; });
      const cr = function (e) { return e.lignes.filter(function (l) { return l.sens === 'C'; }).map(function (l) { return [l.lot_id, l.montant]; }); };
      return { l1: v1.lot_id || '', rep: e1.repartition, cr1: cr(e1), l2: v2.lot_id, e2rep: e2.repartition || null, e2lot: e2.lot_id, cr2: cr(e2) };
    });
    assert.equal(r.l1, ''); assert.deepEqual(r.rep.map(x => x.montant), [2000000, 1000000]); assert.deepEqual(r.cr1, [['l1', 2000000], ['l2', 1000000]]);
    assert.equal(r.l2, 'l2'); assert.equal(r.e2rep, null); assert.equal(r.e2lot, 'l2'); assert.deepEqual(r.cr2, [[undefined, 1000000]]);
  } finally { await app.fermer(); }
});

test('V3 édition : changement de client → lot/programme/écriture suivent le nouveau client', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await saisir({ cid: 'c2', montant: 2000000 }); const id = DATA.versements[0].id;
      const avant = { l: DATA.versements[0].lot_id, p: DATA.versements[0].programme_id };
      await saisir({ cid: 'c1', montant: 2000000, edit: id });
      const v = DATA.versements[0], e = DATA.ecritures.find(function (x) { return x.id === 'ecr_vrs_' + id; });
      return { avant, l: v.lot_id || '', p: v.programme_id, ec: e.client_id, ep: e.programme_id, rep: (e.repartition || []).length, t: TOASTS.join('|') };
    });
    assert.deepEqual(r.avant, { l: 'l3', p: 'g2' }); assert.equal(r.l, ''); assert.equal(r.p, 'g1'); assert.equal(r.ec, 'c1'); assert.equal(r.ep, 'g1'); assert.equal(r.rep, 2);
  } finally { await app.fermer(); }
});

test('V4 édition : ancien client recalculé (lot vendu repasse réservé sous le seuil)', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await saisir({ cid: 'c2', montant: 12000000 });   /* 80 % ≥ 70 % → vendu */
      const apres1 = DATA.lots.find(function (l) { return l.id === 'l3'; }).statut, id = DATA.versements[0].id;
      await saisir({ cid: 'c1', montant: 12000000, edit: id });
      return { apres1, l3: DATA.lots.find(function (l) { return l.id === 'l3'; }).statut, vente: DATA.ecritures.some(function (e) { return /vente.*l3/.test(e.id); }) };
    });
    assert.equal(r.apres1, 'vendu'); assert.equal(r.l3, 'reserve'); assert.equal(r.vente, false);
  } finally { await app.fermer(); }
});
