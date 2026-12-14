const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

/* Garde de disponibilité des biens : cession tiers, souscription, cession intragroupe. */
const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.exigerDroit = function () { return true; };
  window.cesRender = function () {}; window.closeModal = function () {}; window.filiereLiveRefresh = function () {};
  window.cesGenererEcriture = async function (c) { c.ecriture_vente_id = 'e_' + c.id; };
  window.cesGenererCommissions = async function () {};
  DATA.cessions_foncieres = []; DATA.ecritures = [];
  DATA.parcelles = [{ id: 'p1', ref: 'P1', superficie: 1000 }];
  DATA.programmes = [{ id: 'g1', nom: 'Prog' }];
  DATA.lots = [
    { id: 'l1', programme_id: 'g1', ilot: 'A', numero: '1', surface: 300, statut: 'disponible' },
    { id: 'l2', programme_id: 'g1', ilot: 'A', numero: '2', surface: 200, statut: 'disponible' },
    { id: 'l3', programme_id: 'g1', ilot: 'B', numero: '3', surface: 250, statut: 'disponible', litige: true },
    { id: 'l4', programme_id: 'g1', ilot: 'B', numero: '4', surface: 250, statut: 'disponible', cession_interne: true },
    { id: 'l5', programme_id: 'g1', ilot: 'B', numero: '5', surface: 250, statut: 'vendu' },
  ];
  window.saisie = function (o) {
    const d = Object.assign({ 'ces-type': 'physique', 'ces-nom': 'Fonds Partenaire', 'ces-prix': 1000000, 'ces-encaisse': 0, 'ces-date': '2026-12-01', 'ces-superficie': 0, 'ces-nblots': 0 }, o);
    window._cesGet = function (k) { return d[k] == null ? '' : String(d[k]); };
  };
  window.cesFillSources = function () {};
  _cesId = null;
};

test('fonLotIndispo : litige, cédé interne, cédé tiers, souscripteur', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      const g = function (l, a, b) { return fonLotIndispo(l, a, b); };
      return [g({}), g({ litige: true }), g({ cession_interne: true }), g({ cession_tiers: 'c1' }), g({ cession_tiers: 'c1' }, 'c1'), g({ client_id: 'x' }), g({ client_id: 'x' }, null, 'x')];
    });
    assert.equal(r[0], ''); assert.match(r[1], /litige/); assert.match(r[2], /interne/); assert.match(r[3], /tiers/);
    assert.equal(r[4], ''); assert.match(r[5], /souscripteur/); assert.equal(r[6], '');
  } finally { await app.fermer(); }
});

test('sources : lots disponibles et îlots seulement', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const k = await app.page.evaluate(function () { return cesSourceList().map(function (x) { return x.key; }); });
    assert.deepEqual(k.filter(function (x) { return x.indexOf('parcelle') !== 0; }).sort(), ['ilot:g1|A', 'lot:l1', 'lot:l2']);
  } finally { await app.fermer(); }
});

test('cesSave : prix, encaissé, surface disponible (cessions tiers + intragroupe déduites)', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const out = {};
      const essai = async function (o) { TOASTS.length = 0; const n = DATA.cessions_foncieres.length; await cesSave(); return { ajoutee: DATA.cessions_foncieres.length > n, t: TOASTS.join('|') }; };
      saisie({ 'ces-source': 'parcelle:p1', 'ces-prix': 0 }); out.prix0 = await essai();
      saisie({ 'ces-source': 'parcelle:p1', 'ces-encaisse': 2000000 }); out.enc = await essai();
      saisie({ 'ces-source': 'parcelle:p1', 'ces-superficie': 600 }); out.ok1 = await essai();
      saisie({ 'ces-source': 'parcelle:p1', 'ces-superficie': 500 }); out.trop = await essai();
      DATA.ecritures.push({ source: 'intragroupe', intra_nature: 'cession_stock', intra_role: 'A', parcelle_id: 'p1', surface: 300 });
      saisie({ 'ces-source': 'parcelle:p1', 'ces-superficie': 150 }); out.interne = await essai();
      saisie({ 'ces-source': 'parcelle:p1', 'ces-superficie': 100 }); out.ok2 = await essai();
      out.cedee = DATA.parcelles[0].superficie_cedee; out.dossiers = DATA.cessions_foncieres.map(function (c) { return c.dossier; });
      return out;
    });
    assert.equal(r.prix0.ajoutee, false); assert.match(r.prix0.t, /Prix/);
    assert.equal(r.enc.ajoutee, false); assert.match(r.enc.t, /encaiss/i);
    assert.equal(r.ok1.ajoutee, true);
    assert.equal(r.trop.ajoutee, false); assert.match(r.trop.t, /disponible/);
    assert.equal(r.interne.ajoutee, false);
    assert.equal(r.ok2.ajoutee, true);
    assert.equal(r.cedee, 700);
    assert.deepEqual(r.dossiers, ['CF0001', 'CF0002']);
  } finally { await app.fermer(); }
});

test('cession d\'un îlot : lots marqués, surface calculée, indisponibles ensuite, libérés à la suppression', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      saisie({ 'ces-source': 'ilot:g1|A', 'ces-superficie': 9999 });
      await cesSave();
      const c = DATA.cessions_foncieres[0];
      const apres = { lots: c.lot_ids.slice(), sup: c.superficie, nb: c.nb_lots, f1: DATA.lots[0].cession_tiers === c.id, f2: DATA.lots[1].cession_tiers === c.id };
      apres.indispo = fonLotIndispo(DATA.lots[0], null);
      apres.listeApres = cesSourceList().map(function (x) { return x.key; }).filter(function (x) { return x.indexOf('parcelle') !== 0; });
      // 2e cession sur lot l1 : refusée
      TOASTS.length = 0; saisie({ 'ces-source': 'lot:l1' }); const n = DATA.cessions_foncieres.length; await cesSave();
      apres.doublon = DATA.cessions_foncieres.length === n; apres.msg = TOASTS.join('|');
      // résiliation : libère
      c.resiliation = { date: '2026-12-02' }; await cesResynchroniserBiens([], c.lot_ids);
      apres.libere = DATA.lots[0].cession_tiers === undefined && DATA.lots[1].cession_tiers === undefined;
      return apres;
    });
    assert.deepEqual(r.lots, ['l1', 'l2']); assert.equal(r.sup, 500); assert.equal(r.nb, 2); assert.ok(r.f1 && r.f2);
    assert.match(r.indispo, /tiers/);
    assert.deepEqual(r.listeApres, []);
    assert.ok(r.doublon); assert.match(r.msg, /Aucun lot|non cessible/);
    assert.ok(r.libere);
  } finally { await app.fermer(); }
});

test('cession interne : parcelle cédée à un tiers déduite, lot cédé à un tiers exclu', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.cessions_foncieres = [{ id: 'c9', source_key: 'parcelle:p1', superficie: 1000 }];
      DATA.lots[0].cession_tiers = 'c9';
      return { reste: fonParcelleResteCessible(DATA.parcelles[0]), exceptSoi: fonParcelleResteCessible(DATA.parcelles[0], 'c9') };
    });
    assert.equal(r.reste, 0); assert.equal(r.exceptSoi, 1000);
  } finally { await app.fermer(); }
});
