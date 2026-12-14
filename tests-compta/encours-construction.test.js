const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('./harness');
after(fermerNavigateur);

/* Encours de construction (34/734) : stock final par programme au 31/12, extourne au 1er janvier, 36/736 si programme terminé. */

const PREP = function () {
  DATA.divisions = [{ id: 'dB', nom: 'Menko Building', num_ref: '2' }];
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut, { encours_stock: '341', encours_variation: '734', produits_finis_stock: '361', produits_finis_variation: '736' });
  DATA.programmes = [{ id: 'prog1', nom: 'Résidence A', division_id: 'dB', statut: 'en_cours' }, { id: 'prog2', nom: 'Résidence B', division_id: 'dB', statut: 'en_cours' }];
  const P = function (extra) { return Object.assign({ programme_id: 'prog1' }, extra || {}); };
  DATA.ecritures = [
    E('c1', '2026-03-01', '602', '401', 10000000, P()),                 // matériaux : incorporé
    E('c2', '2026-05-01', '622', '401', 2000000, P()),                  // sous-traitance : incorporé
    E('c3', '2026-06-01', '661', '421', 1000000, P()),                  // personnel : incorporé
    E('c4', '2026-02-01', '601', '401', 5000000, P()),                  // achat de terrain : exclu
    E('c5', '2026-04-01', '6031', '311', 700000, P()),                  // variation de stock : exclu
    E('c6', '2026-07-01', '671', '521', 900000, P()),                   // intérêts : exclu
    E('c7', '2026-08-01', '401', '602', 500000, P()),                   // avoir fournisseur : vient en déduction
    E('c8', '2026-09-01', '602', '401', 4000000, { programme_id: 'prog2' }),   // autre programme
    E('c9', '2027-02-01', '602', '401', 3000000, P()),                  // après l'arrêté 2026
    E('c10', '2026-10-01', '602', '401', 1234, P({ _auto: 'encours_cloture' }))   // pièce d'encours : jamais comptée
  ];
  DATA.lots = [
    { id: 'l1', programme_id: 'prog1', statut: 'vendu', cout_revient: 3000000, _coutBati: 2000000, _coutFoncier: 1000000 },   // coût bâti 2 M
    { id: 'l2', programme_id: 'prog1', statut: 'vendu', cout_revient: 1500000 },                                              // coût bâti = coût de revient 1,5 M
    { id: 'l3', programme_id: 'prog1', statut: 'vendu', nature: 'terrain', cout_revient: 9000000 },                          // terrain : ignoré
    { id: 'l4', programme_id: 'prog1', statut: 'disponible', cout_revient: 8000000 },
    { id: 'l5', programme_id: 'prog1', statut: 'vendu', cout_revient: 700000, date_vente: '2027-01-15' },                     // vendu après l'arrêté
    { id: 'l6', programme_id: 'prog1', statut: 'vendu' }                                                                     // vendu sans coût : signalé
  ];
  window.lignes = function (e) { return e.lignes.map(function (l) { return l.compte + l.sens + l.montant; }); };
  window.eq = function (e) { return e.lignes.reduce(function (a, l) { return a + (l.sens === 'D' ? l.montant : -l.montant); }, 0); };
  window.piecesEnc = function () { return DATA.ecritures.filter(function (e) { return String(e._auto || '').indexOf('encours_') === 0 && e.id.indexOf('ecr_encours_') === 0; }); };
};

test('calcul : charges incorporables (exclusions, avoir, date, autre programme), coût des lots vendus, lots sans coût', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () { const c = encoursCalculer('prog1', '2026-12-31'); return { couts: c.couts, sorties: c.sorties, encours: c.encours, vendus: c.lotsVendus, sansCout: c.lotsSansCout, pieces: c.nbPieces, finis: c.finis }; });
    assert.equal(r.couts, 12500000, '10 M + 2 M + 1 M − 0,5 M d\'avoir');
    assert.equal(r.sorties, 3500000, 'coût bâti de l1 (2 M) + l2 (1,5 M)');
    assert.equal(r.encours, 9000000); assert.equal(r.vendus, 3); assert.equal(r.sansCout, 1); assert.equal(r.finis, false);
  } finally { await app.fermer(); }
});

test('constatation : stock final D 341 / C 734 au 31/12, extourne D 734 / C 341 au 1er janvier, brouillon, équilibrées, division du programme', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const res = await encoursConstaterProgramme('prog1', '2026-12-31');
      const p = piecesEnc().sort(function (a, b) { return a.date.localeCompare(b.date); });
      return { res: res, n: p.length, dates: p.map(function (e) { return e.date; }), l: p.map(lignes), eq: p.map(eq), div: p.map(function (e) { return e.division; }), prog: p.map(function (e) { return e.programme_id; }),
        brouillon: p.every(function (e) { return !e.valide_le; }), journal: p.map(function (e) { return e.journal; }), refs: p.map(function (e) { return e.ref; }) };
    });
    assert.equal(r.res.ok, true); assert.equal(r.res.montant, 9000000);
    assert.equal(r.n, 2); assert.deepEqual(r.dates, ['2026-12-31', '2027-01-01']);
    assert.deepEqual(r.l, [['341D9000000', '734C9000000'], ['734D9000000', '341C9000000']]);
    assert.deepEqual(r.eq, [0, 0]); assert.deepEqual(r.div, ['dB', 'dB']); assert.deepEqual(r.prog, ['prog1', 'prog1']); assert.ok(r.brouillon); assert.deepEqual(r.journal, ['OD', 'OD']);
    assert.match(r.refs[0], /^ENC-2026-/); assert.match(r.refs[1], /^ENC-EXT-2027-/);
  } finally { await app.fermer(); }
});

test('idempotent : relancer met à jour sans doublon ; un coût de plus change le montant', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await encoursConstaterProgramme('prog1', '2026-12-31'); await encoursConstaterProgramme('prog1', '2026-12-31');
      const n1 = piecesEnc().length;
      DATA.ecritures.push(E('c11', '2026-11-01', '622', '401', 1000000, { programme_id: 'prog1' }));
      const res = await encoursConstaterProgramme('prog1', '2026-12-31');
      return { n1: n1, n2: piecesEnc().length, montant: res.montant, ids: piecesEnc().map(function (e) { return e.id; }).sort() };
    });
    assert.equal(r.n1, 2); assert.equal(r.n2, 2); assert.equal(r.montant, 10000000);
    assert.deepEqual(r.ids, ['ecr_encours_ext_prog1_2026', 'ecr_encours_prog1_2026']);
  } finally { await app.fermer(); }
});

test('exercice suivant : stock cumulé, extourne de l\'ouverture et nouveau stock final ; effet net sur 73x = variation', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await encoursConstaterProgramme('prog1', '2026-12-31');
      const res = await encoursConstaterProgramme('prog1', '2027-12-31');   // 2027 : + 3 M de charges (c9)
      const net = function (an) { return piecesEnc().filter(function (e) { return e.date.slice(0, 4) === an; }).reduce(function (a, e) { return a + e.lignes.filter(function (l) { return l.compte === '734'; }).reduce(function (s, l) { return s + (l.sens === 'C' ? l.montant : -l.montant); }, 0); }, 0); };
      return { res: res, n: piecesEnc().length, net2026: net('2026'), net2027: net('2027'), net2028: net('2028') };
    });
    assert.equal(r.res.montant, 11300000, '15,5 M de charges cumulées − 4,2 M de sorties (l1 2 M + l2 1,5 M + l5 0,7 M vendu en 2027)');
    assert.equal(r.n, 4);
    assert.equal(r.net2026, 9000000, 'produit de variation 2026 = stock final 9 M');
    assert.equal(r.net2027, -9000000 + 11300000, '2027 : extourne −9 M (au 01/01) + stock final 11,3 M (au 31/12)');
    assert.equal(r.net2028, -11300000, '2028 : extourne du stock 2027');
  } finally { await app.fermer(); }
});

test('programme terminé : le stock va en produits finis 36x / 736', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      DATA.programmes[0].statut = 'termine';
      const res = await encoursConstaterProgramme('prog1', '2026-12-31');
      return { res: res, l: piecesEnc().map(lignes).sort() };
    });
    assert.equal(r.res.finis, true);
    assert.deepEqual(r.l, [['361D9000000', '736C9000000'], ['736D9000000', '361C9000000']]);
  } finally { await app.fermer(); }
});

test('garde-fous : compte de la mauvaise classe (712 au lieu de 73x), compte non paramétré, date hors 31/12, exercice clos', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const essai = async function (f) { try { return await f(); } catch (e) { return { throw: String(e.message) }; } };
      DATA.params.comptes_defaut.encours_variation = '712';
      const a = await essai(function () { return encoursConstaterProgramme('prog1', '2026-12-31'); });
      DATA.params.comptes_defaut.encours_variation = '734';
      DATA.params.comptes_defaut.encours_stock = '231';
      const b = await essai(function () { return encoursConstaterProgramme('prog1', '2026-12-31'); });
      DATA.params.comptes_defaut.encours_stock = '';
      const c = await essai(function () { return encoursConstaterProgramme('prog1', '2026-12-31'); });
      DATA.params.comptes_defaut.encours_stock = '341';
      const d = await encoursConstaterProgramme('prog1', '2026-06-30');
      DATA.params['cloture_2026-dB'] = true;
      const e = await encoursConstaterProgramme('prog1', '2026-12-31');
      return { a: a, b: b, c: c, d: d, e: e, n: piecesEnc().length };
    });
    assert.match(r.a.throw, /COMPTE_NON_CONFORME/); assert.match(r.b.throw, /COMPTE_NON_CONFORME/); assert.match(r.c.throw, /COMPTE_DEFAUT_MANQUANT/);
    assert.match(r.d.erreur, /31 décembre/); assert.match(r.e.erreur, /clos/); assert.equal(r.n, 0, 'rien n\'est écrit en cas de refus');
  } finally { await app.fermer(); }
});

test('pièce visée intacte ; extourne non passée si l\'exercice suivant est clos ; encours nul retire les pièces non visées', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await encoursConstaterProgramme('prog1', '2026-12-31');
      DATA.ecritures.find(function (e) { return e.id === 'ecr_encours_prog1_2026'; }).valide_le = '2027-01-10';
      DATA.ecritures.push(E('c12', '2026-11-05', '622', '401', 500000, { programme_id: 'prog1' }));
      const visee = await encoursConstaterProgramme('prog1', '2026-12-31');
      const montantVisee = DATA.ecritures.find(function (e) { return e.id === 'ecr_encours_prog1_2026'; }).montant;
      // programme 2 : exercice 2027 clos → pas d'extourne
      DATA.ecritures.push(E('d1', '2026-09-01', '602', '401', 800000, { programme_id: 'prog2' }));
      DATA.params['cloture_2027-dB'] = true;
      const cloture = await encoursConstaterProgramme('prog2', '2026-12-31');
      DATA.params['cloture_2027-dB'] = false;
      // encours nul : tous les coûts de prog2 sont absorbés par des lots vendus
      DATA.lots.push({ id: 'l9', programme_id: 'prog2', statut: 'vendu', cout_revient: 5000000 });
      const nul = await encoursConstaterProgramme('prog2', '2026-12-31');
      return { visee: visee, montantVisee: montantVisee, cloture: cloture, nul: nul, restePg2: piecesEnc().filter(function (e) { return e.programme_id === 'prog2'; }).length };
    });
    assert.match(r.visee.erreur, /visée/); assert.equal(r.montantVisee, 9000000);
    assert.equal(r.cloture.ok, true); assert.equal(r.cloture.extourne, false); assert.match(r.cloture.msg, /Extourne/);
    assert.equal(r.nul.ok, true); assert.equal(r.nul.montant, 0); assert.equal(r.restePg2, 0);
  } finally { await app.fermer(); }
});

test('assistant : fenêtre, ligne du programme, bouton « Constater » crée les deux pièces', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      annee(2026);
      encoursOuvrir();
      const lignesTab = document.querySelectorAll('#enc-corps tbody tr').length, texte = document.getElementById('enc-corps').textContent;
      await encoursConstaterUn('prog1');
      return { lignesTab: lignesTab, texte: texte, n: piecesEnc().length, apres: document.getElementById('enc-corps').textContent };
    });
    assert.equal(r.lignesTab, 2, 'les deux programmes ayant des charges'); assert.match(r.texte, /Résidence A/); assert.match(r.texte, /Résidence B/);
    assert.equal(r.n, 2); assert.match(r.apres, /✔/);
  } finally { await app.fermer(); }
});
