const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

/* Vente comptabilisée au montant du contrat (client.montant_total), répartie entre les lots au prorata des prix catalogue. */
const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { client_lots: '4111', vente_lot_produit: '7011', terrain_produit: '7021', terrain_tva_collectee: '4431', terrain_stock: '3111', terrain_variation: '6031' });
  DATA.ecritures = []; DATA.versements = [];
  DATA.programmes = [{ id: 'g1', nom: 'Prog' }];
  window.eq = function (e) { return e.lignes.reduce(function (a, l) { return a + (l.sens === 'D' ? l.montant : -l.montant); }, 0); };
  window.LOT = function (id, prix, extra) { return Object.assign({ id: id, programme_id: 'g1', numero: id, nature: 'maison', prix: prix, statut: 'vendu', client_id: 'c1' }, extra || {}); };
  window.setup = function (montant, lots) {
    DATA.lots = lots;
    DATA.clients = [{ id: 'c1', nom: 'Kouassi', prenoms: 'Ama', lot_id: lots[0].id, lot_ids: lots.map(function (l) { return l.id; }), montant_total: montant }];
  };
};

test('un lot : vente au montant du contrat ; prix catalogue tracé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(18000000, [LOT('l1', 20000000)]);
      const e = await comptabiliserVenteLogement(DATA.lots[0]);
      return { m: e.montant, src: e.prix_source, cat: e.prix_catalogue, eq: eq(e), ht: e.ht_vente };
    });
    assert.equal(r.m, 18000000); assert.equal(r.ht, 18000000); assert.equal(r.src, 'contrat'); assert.equal(r.cat, 20000000); assert.equal(r.eq, 0);
  } finally { await app.fermer(); }
});

test('plusieurs lots : contrat réparti au prorata, somme exacte', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(33000000, [LOT('l1', 20000000), LOT('l2', 15000000)]);
      const a = await comptabiliserVenteLogement(DATA.lots[0]), b = await comptabiliserVenteLogement(DATA.lots[1]);
      return { a: a.montant, b: b.montant, somme: a.montant + b.montant, tiersB: b.lignes[0].tiers_id };
    });
    assert.equal(r.a, 18857143); assert.equal(r.b, 14142857); assert.equal(r.somme, 33000000); assert.equal(r.tiersB, 'c1');
  } finally { await app.fermer(); }
});

test('contrat non chiffré : prix catalogue', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(0, [LOT('l1', 20000000)]);
      const e = await comptabiliserVenteLogement(DATA.lots[0]);
      return { m: e.montant, src: e.prix_source };
    });
    assert.equal(r.m, 20000000); assert.equal(r.src, 'catalogue');
  } finally { await app.fermer(); }
});

test('TVA : base = montant du contrat, pièce équilibrée (logement et terrain)', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(11800000, [LOT('l1', 20000000, { logement_tva: true })]);
      const l = await comptabiliserVenteLogement(DATA.lots[0]);
      setup(5900000, [LOT('t1', 8000000, { nature: 'terrain', terrain_tva: true, cout_revient: 3000000 })]);
      const t = await comptabiliserVenteTerrain(DATA.lots[0]);
      return { lm: l.montant, leq: eq(l), lht: l.ht_vente, ltva: l.lignes.filter(function (x) { return x.compte !== '4111' && x.compte !== '7011'; }).reduce(function (a, x) { return a + x.montant; }, 0), tm: t.montant, teq: eq(t) };
    });
    assert.equal(r.lm, 11800000); assert.equal(r.leq, 0); assert.ok(r.lht < 11800000 && r.ltva > 0);
    assert.equal(r.tm, 5900000); assert.equal(r.teq, 0);
  } finally { await app.fermer(); }
});

test('vente visée : non réécrite, écart signalé', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(18000000, [LOT('l1', 20000000)]);
      await comptabiliserVenteLogement(DATA.lots[0]);
      DATA.ecritures[0].valide_le = '2026-07-01';
      DATA.clients[0].montant_total = 16000000; TOASTS.length = 0;
      const e = await comptabiliserVenteLogement(DATA.lots[0]);
      return { m: e.montant, n: DATA.ecritures.length, t: TOASTS.join('|') };
    });
    assert.equal(r.m, 18000000); assert.equal(r.n, 1); assert.match(r.t, /verrouillée/); assert.match(r.t, /écart/);
  } finally { await app.fermer(); }
});

test('contrat modifié avant visa : la vente suit', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      setup(18000000, [LOT('l1', 20000000)]);
      await comptabiliserVenteLogement(DATA.lots[0]);
      DATA.clients[0].montant_total = 19000000;
      const e = await comptabiliserVenteLogement(DATA.lots[0]);
      return { m: e.montant, n: DATA.ecritures.length };
    });
    assert.equal(r.m, 19000000); assert.equal(r.n, 1);
  } finally { await app.fermer(); }
});
