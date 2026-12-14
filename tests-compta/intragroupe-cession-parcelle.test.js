const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

/* Cession interne d'une parcelle en stock entre deux divisions (assistant « Opération intragroupe », nature cession_stock). */

const PREP = function () {
  DATA.divisions = [{ id: 'dS', nom: 'Menko SARL', num_ref: '1' }, { id: 'dB', nom: 'Menko Building', num_ref: '2' }];
  DATA.params.consolidation = { liaison: ['451'] };
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut, { terrain_stock: '3111', terrain_variation: '6031' });
  APP.planComptable = (APP.planComptable || []).filter(function (c) { return ['451', '4511', '4512', '3111', '6031', '7013', '6013', '4431', '4452'].indexOf(c.code) < 0; })
    .concat(['451', '4511', '4512', '3111', '6031', '7013', '6013', '4431', '4452'].map(function (c) { return { code: c, label: 'T ' + c, classe: c.charAt(0) }; }));
  DATA.parcelles = [
    { id: 'p1', ref: 'P-001', commune: 'Bingerville', superficie: 1000, traitement_compta: 'stock', prix_acq: 20000000, frais_mutation: 800000, frais_bornage: 200000, frais_notaire: 0 },
    { id: 'p2', ref: 'P-002', superficie: 500, traitement_compta: 'immobilisation', prix_acq: 5000000 },
    { id: 'p3', ref: 'P-003', superficie: 500, traitement_compta: 'stock' }
  ];
  DATA.ecritures = []; DATA.cessions_foncieres = [];
  window.F = function (o) {
    return Object.assign({ type: 'cession_stock', date: '2026-12-01', a: 'dS', b: 'dB', montant: '30000000', piece: '', lib: 'Cession P-001', la: '4511', lb: '4512', taux: '0', tca: '', tdb: '',
      parc: 'p1', surf: '500', cout: '10500000', cpa: '7013', cab: '6013', sa: '3111', sb: '3111', va: '6031', vb: '6031' }, o || {});
  };
  window.eq = function (L) { return L.reduce(function (a, l) { return a + (l.sens === 'D' ? l.montant : -l.montant); }, 0); };
};

test('igConstruire : pièces équilibrées, marge interne, ordre des lignes identique à la fonction serveur', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      const R = igConstruire(F());
      return { A: R.A.map(function (l) { return l.compte + l.sens + l.montant; }), B: R.B.map(function (l) { return l.compte + l.sens + l.montant; }), marge: R.marge, montant: R.montant, eA: eq(R.A), eB: eq(R.B) };
    });
    assert.deepEqual(r.A, ['4511D30000000', '7013C30000000', '6031D10500000', '3111C10500000']);
    assert.deepEqual(r.B, ['6013D30000000', '4512C30000000', '3111D30000000', '6031C30000000']);
    assert.equal(r.marge, 19500000); assert.equal(r.montant, 30000000); assert.equal(r.eA, 0); assert.equal(r.eB, 0);
  } finally { await app.fermer(); }
});

test('igConstruire avec TVA : collectée chez A, déductible chez B, montant = TTC', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      const R = igConstruire(F({ montant: '10000000', cout: '6000000', taux: '18', tca: '4431', tdb: '4452' }));
      return { montant: R.montant, A: R.A.map(function (l) { return l.compte + l.sens + l.montant; }), B: R.B.map(function (l) { return l.compte + l.sens + l.montant; }), eA: eq(R.A), eB: eq(R.B) };
    });
    assert.equal(r.montant, 11800000); assert.equal(r.eA, 0); assert.equal(r.eB, 0);
    assert.ok(r.A.includes('4431C1800000')); assert.ok(r.B.includes('4452D1800000'));
  } finally { await app.fermer(); }
});

test('igConstruire : refus (parcelle, coût, classes de comptes, TVA sans comptes)', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      const e = function (o) { return igConstruire(F(o)).erreur || null; };
      return { parc: e({ parc: '' }), cout: e({ cout: '0' }), stock: e({ sa: '2111' }), vari: e({ vb: '6011' }), prod: e({ cpa: '601' }), achat: e({ cab: '611' }), tva: e({ taux: '18' }), prix: e({ montant: '0' }) };
    });
    assert.match(r.parc, /bien/i); assert.match(r.cout, /Coût de revient/); assert.match(r.stock, /classe 3/); assert.match(r.vari, /603x/);
    assert.match(r.prod, /70x/); assert.match(r.achat, /60x/); assert.match(r.tva, /TVA/); assert.match(r.prix, /Montant invalide/);
  } finally { await app.fermer(); }
});

test('coût au prorata de la surface ; seules les parcelles en stock avec coût sont proposées', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      return { moitie: igCoutParcelle(DATA.parcelles[0], 500), tout: igCoutParcelle(DATA.parcelles[0], 5000), nul: igCoutParcelle(DATA.parcelles[0], 0), opt: _igParcellesOpt() };
    });
    assert.equal(r.moitie, 10500000); assert.equal(r.tout, 21000000); assert.equal(r.nul, 0);
    assert.ok(r.opt.includes('P-001')); assert.ok(!r.opt.includes('P-002'), 'immobilisation exclue'); assert.ok(!r.opt.includes('P-003'), 'sans coût exclue');
  } finally { await app.fermer(); }
});

test('assistant : formulaire, choix de la parcelle (surface et coût préremplis), deux pièces miroir en repli local', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      SB.url = '';   /* repli local : pas d'appel serveur */
      igOuvrir();
      const set = function (id, v) { document.getElementById(id).value = v; };
      set('ig-type', 'cession_stock'); igBascule();
      igBienToggle('p1');
      const pre = { surf: document.getElementById('ig-surf').value, cout: document.getElementById('ig-cout').value, lib: document.getElementById('ig-lib').value,
        visible: document.getElementById('ig-g-parc').style.display !== 'none', masque: document.getElementById('ig-g-ta').style.display === 'none' };
      igBienSurf(0, '500'); const cout500 = document.getElementById('ig-cout').value; set('ig-mt', '30000000'); set('ig-a', 'dS'); set('ig-b', 'dB'); set('ig-la', '4511'); set('ig-lb', '4512');
      await igEnregistrer();
      const p = DATA.ecritures.filter(function (e) { return e.source === 'intragroupe'; });
      return { toasts: window.__toasts, cout500: cout500, pre: pre, n: p.length, nat: p.map(function (e) { return e.intra_nature; }), div: p.map(function (e) { return e.division; }), marge: p.map(function (e) { return e.intra_marge; }),
        parc: p.map(function (e) { return e.parcelle_id; }), montant: p.map(function (e) { return e.montant; }), lien: p.length === 2 && p[0].intra_id === p[1].intra_id && p[0].intra_contrepartie === p[1].id,
        eq: p.map(function (e) { return eq(e.lignes); }), brouillon: p.every(function (e) { return !e.valide_le; }) };
    });
    assert.equal(r.pre.surf, '1000'); assert.equal(r.pre.cout, '21000000', 'prérempli au coût total (surface totale)'); assert.equal(r.cout500, '10500000', 'prorata sur 500 m²');
    assert.equal(r.n, 2, JSON.stringify(r.toasts)); assert.deepEqual(r.nat, ['cession_stock', 'cession_stock']); assert.deepEqual(r.div, ['dS', 'dB']);
    assert.deepEqual(r.marge, [19500000, 19500000]); assert.deepEqual(r.parc, ['p1', 'p1']); assert.deepEqual(r.montant, [30000000, 30000000]);
    assert.ok(r.lien); assert.deepEqual(r.eq, [0, 0]); assert.ok(r.brouillon);
    assert.ok(r.pre.visible && r.pre.masque);
  } finally { await app.fermer(); }
});

test('liste des biens en stock : parcelles + lots/îlots du cédant, rafraîchie au changement de division', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.params.division_fonciere = 'dS';
      DATA.programmes = [{ id: 'g1', nom: 'Lotissement X', division_id: 'dB' }, { id: 'g2', nom: 'Lotissement Y', division_id: 'dS' }];
      DATA.lots = [
        { id: 'l1', programme_id: 'g1', ilot: 'A', numero: '3', surface: 300, cout_revient: 6000000, statut: 'disponible' },
        { id: 'l2', programme_id: 'g1', ilot: 'A', numero: '4', surface: 300, statut: 'vendu' },
        { id: 'l3', programme_id: 'g2', ilot: 'B', numero: '1', surface: 400, cout_revient: 8000000, statut: 'disponible' }
      ];
      var ids = function (d) { return _igBiensStock(d).map(function (b) { return b.id; }); };
      igOuvrir();
      document.getElementById('ig-a').value = 'dB'; igParcellesMaj();
      var optsB = document.querySelectorAll('#ig-biens-liste input[type=checkbox]').length;
      igBienToggle('lot:l1');
      var cout = document.getElementById('ig-cout').value, surf = document.getElementById('ig-surf').value;
      return { S: ids('dS'), B: ids('dB'), optsB: optsB, cout: cout, surf: surf };
    });
    assert.deepEqual(r.S, ['p1', 'lot:l3']);
    assert.deepEqual(r.B, ['lot:l1']);
    assert.equal(r.optsB, 1); assert.equal(r.surf, '300'); assert.equal(r.cout, '6000000');
  } finally { await app.fermer(); }
});

test('après cession : parcelle marquée cédée, surface restante en liste, sortie de liste si totalement cédée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      SB.url = ''; DATA.params.division_fonciere = 'dS';
      const set = function (id, v) { document.getElementById(id).value = v; };
      const passer = async function (surf, mt) {
        igOuvrir(); set('ig-type', 'cession_stock'); igBascule(); set('ig-a', 'dS'); igParcellesMaj();
        igBienToggle('p1'); igBienSurf(0, surf);
        set('ig-b', 'dB'); set('ig-mt', mt); set('ig-la', '4511'); set('ig-lb', '4512'); await igEnregistrer();
      };
      await passer('400', '9000000');
      const apres1 = _igBiensStock('dS').filter(function (b) { return b.id === 'p1'; })[0];
      const flag1 = DATA.parcelles.filter(function (p) { return p.id === 'p1'; })[0].cession_interne;
      await passer('600', '13000000');
      return { apres1: apres1, flag1: flag1, ids: _igBiensStock('dS').map(function (b) { return b.id; }),
        flag2: DATA.parcelles.filter(function (p) { return p.id === 'p1'; })[0].cession_interne, cedee: igSurfaceCedee('p1'),
        n: DATA.ecritures.filter(function (e) { return e.source === 'intragroupe'; }).length };
    });
    assert.equal(r.apres1.surf, 600); assert.equal(r.apres1.cout, 12600000);
    assert.equal(r.flag1.surface_cedee, 400); assert.equal(r.flag1.vers, 'Menko Building');
    assert.deepEqual(r.ids, []); assert.equal(r.flag2.surface_cedee, 1000); assert.equal(r.cedee, 1000); assert.equal(r.n, 4);
  } finally { await app.fermer(); }
});

test('plusieurs biens (lots, îlots, parcelle non morcelée) en une opération : totaux, deux pièces, tous marqués cédés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      SB.url = ''; DATA.params.division_fonciere = 'dS';
      DATA.programmes = [{ id: 'g2', nom: 'Lotissement Y', division_id: 'dS' }];
      DATA.lots = [{ id: 'l1', programme_id: 'g2', ilot: 'B', numero: '1', surface: 400, cout_revient: 8000000, statut: 'disponible' },
                   { id: 'l2', programme_id: 'g2', ilot: 'B', numero: '2', surface: 300, cout_revient: 6000000, statut: 'disponible' }];
      const set = function (id, v) { document.getElementById(id).value = v; };
      igOuvrir(); set('ig-type', 'cession_stock'); igBascule(); set('ig-a', 'dS'); igParcellesMaj();
      igBienToggle('lot:l1'); igBienToggle('lot:l2'); igBienToggle('p1'); igBienSurf(2, '500');
      const tot = { surf: document.getElementById('ig-surf').value, cout: document.getElementById('ig-cout').value, lib: document.getElementById('ig-lib').value, n: IG_SEL.length };
      igBienToggle('lot:l2');   /* retrait */
      const apresRetrait = IG_SEL.length;
      igBienToggle('lot:l2');
      const manque = igConstruire(F({ parc: 'lot:l1', biens: [{ id: 'lot:l1', lib: 'x', surf: 400, cout: 0 }, { id: 'p1', lib: 'y', surf: 500, cout: 10500000 }], cout: '10500000' })).erreur;
      const incoh = igConstruire(F({ parc: 'lot:l1', biens: [{ id: 'lot:l1', lib: 'x', surf: 400, cout: 8000000 }], cout: '9000000' })).erreur;
      set('ig-b', 'dB'); set('ig-mt', '40000000'); set('ig-la', '4511'); set('ig-lb', '4512'); await igEnregistrer();
      const p = DATA.ecritures.filter(function (e) { return e.source === 'intragroupe'; });
      return { tot: tot, apresRetrait: apresRetrait, manque: manque, incoh: incoh, n: p.length, biens: p[0] && p[0].biens, marge: p.map(function (e) { return e.intra_marge; }), surf: p.map(function (e) { return e.surface; }),
        cedes: ['lot:l1', 'lot:l2', 'p1'].map(igSurfaceCedee), liste: _igBiensStock('dS').map(function (b) { return b.id; }),
        flagLot: DATA.lots[0].cession_interne && DATA.lots[0].cession_interne.surface_cedee, flagP: DATA.parcelles.filter(function (x) { return x.id === 'p1'; })[0].cession_interne.surface_cedee };
    });
    assert.deepEqual(r.tot, { surf: '1200', cout: '24500000', lib: 'Cession interne de 3 biens', n: 3 });
    assert.equal(r.apresRetrait, 2); assert.match(r.manque, /Coût de revient requis/); assert.match(r.incoh, /somme des coûts/);
    assert.equal(r.n, 2); assert.deepEqual(r.marge, [15500000, 15500000]); assert.deepEqual(r.surf, [1200, 1200]);
    assert.deepEqual(r.biens.map(function (b) { return [b.id, b.surface, b.cout]; }), [['lot:l1', 400, 8000000], ['p1', 500, 10500000], ['lot:l2', 300, 6000000]]);
    assert.deepEqual(r.cedes, [400, 300, 500]); assert.deepEqual(r.liste, ['p1']); assert.equal(r.flagLot, 400); assert.equal(r.flagP, 500);
  } finally { await app.fermer(); }
});
