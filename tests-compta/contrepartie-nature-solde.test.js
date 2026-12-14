const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

/* Solde de la contrepartie en nature : viabilisation réalisée (4xx / 706), lots remis (4xx / produit + sortie de stock). */
const PREP = function () {
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { terrain_stock: '3111', terrain_variation: '6031', terrain_achat: '6011', terrain_contrepartie: '401',
    terrain_contrepartie_nature: '4711', parcelle_immo: '2211', cession_produit_stock: '7011', cession_vnc: '811', cession_produit_immo: '821' });
  DATA.ecritures = []; DATA.parcelles = [];
  window.L = function (e) { return e.lignes.map(function (l) { return l.compte + l.sens + l.montant; }); };
  window.P = function (o) { const p = Object.assign({ id: 'pc1', ref: 'P-CONV', superficie: 10000, traitement_compta: 'stock', date_acquisition: '2026-03-12', contrep_viab: 15000000, contrep_lots: 5000000, contrep_justif: 'Convention' }, o || {}); DATA.parcelles.push(p); return p; };
};

test('viabilisation : D 4711 / C 706, règlement partiel puis solde, refus au-delà du reste', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const p = P();
      const a = await fonContrepRegler(p, { type: 'viab', date: '2026-06-30', montant: 12000000 });
      const e1 = DATA.ecritures[0];
      const trop = await fonContrepRegler(p, { type: 'viab', date: '2026-07-01', montant: 9000000 });
      const b = await fonContrepRegler(p, { type: 'viab', date: '2026-09-30', montant: 8000000 });
      return { aOk: a.ok, reste1: a.reste, L1: L(e1), brouillon: !e1.valide_le, trop: trop.erreur, bOk: b.ok, reste2: b.reste, n: DATA.ecritures.length, nr: p.contrep_reglements.length };
    });
    assert.ok(r.aOk); assert.equal(r.reste1, 8000000); assert.deepEqual(r.L1, ['4711D12000000', '706C12000000']); assert.ok(r.brouillon);
    assert.match(r.trop, /supérieur au reste/); assert.ok(r.bOk); assert.equal(r.reste2, 0); assert.equal(r.n, 2); assert.equal(r.nr, 2);
  } finally { await app.fermer(); }
});

test('lots remis : produit + sortie de stock au coût de revient ; immobilisation : 81 / 82', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const p = P();
      await fonContrepRegler(p, { type: 'lots', date: '2026-06-30', montant: 5000000, cout: 3000000 });
      const defaut = await fonContrepRegler(p, { type: 'lots', date: '2026-07-30', montant: 1000000, cout: '' });
      const q = P({ id: 'pc2', ref: 'P-IMMO', traitement_compta: 'immobilisation' });
      await fonContrepRegler(q, { type: 'lots', date: '2026-06-30', montant: 2000000, cout: 1500000 });
      return { L1: L(DATA.ecritures[0]), L2: L(DATA.ecritures[1]), L3: L(DATA.ecritures[2]), defautOk: defaut.ok };
    });
    assert.deepEqual(r.L1, ['4711D5000000', '7011C5000000', '6031D3000000', '3111C3000000']);
    assert.deepEqual(r.L2, ['4711D1000000', '7011C1000000', '6031D1000000', '3111C1000000']);
    assert.deepEqual(r.L3, ['4711D2000000', '821C2000000', '811D1500000', '2211C1500000']);
  } finally { await app.fermer(); }
});

test('refus : sans contrepartie, sans compte ; annulation supprime écriture et règlement', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const sans = await fonContrepRegler(P({ id: 'x', contrep_viab: 0, contrep_lots: 0 }), { type: 'viab', date: '2026-06-30', montant: 1 });
      const p = P({ id: 'y' });
      DATA.params.comptes_defaut.terrain_contrepartie_nature = ''; DATA.params.comptes_defaut.terrain_contrepartie = '';
      const nocpt = await fonContrepRegler(p, { type: 'viab', date: '2026-06-30', montant: 1000 });
      DATA.params.comptes_defaut.terrain_contrepartie_nature = '4711';
      const ok = await fonContrepRegler(p, { type: 'viab', date: '2026-06-30', montant: 4000000 });
      const id = p.contrep_reglements[0].id, avant = DATA.ecritures.length;
      const an = await fonContrepAnnuler(p, id);
      return { sans: sans.erreur, nocpt: nocpt.erreur, ok: ok.ok, avant: avant, apres: DATA.ecritures.length, an: an.ok, reste: fonContrepEtat(p).reste };
    });
    assert.match(r.sans, /Aucune contrepartie/); assert.match(r.nocpt, /non paramétré/); assert.ok(r.ok);
    assert.equal(r.avant, 1); assert.equal(r.apres, 0); assert.ok(r.an); assert.equal(r.reste, 20000000);
  } finally { await app.fermer(); }
});

test('fiche parcelle : panneau de solde (dû / exécuté / reste) et modal d\'exécution', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const p = P(); await fonContrepRegler(p, { type: 'viab', date: '2026-06-30', montant: 12000000 });
      openParcelle('pc1');
      const html = document.getElementById('parc-contrep-solde').textContent;
      parcContrepOuvrir();
      return { html: html, modal: !!document.getElementById('ctp-mt'), val: document.getElementById('ctp-mt').value };
    });
    assert.match(r.html, /dû/); assert.match(r.html, /Constater/); assert.ok(r.modal); assert.equal(r.val, '8000000');
  } finally { await app.fermer(); }
});
