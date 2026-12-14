const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { ouvrirApp, fermerNavigateur } = require('../tests-compta/harness');
after(fermerNavigateur);

const PREP = function () {
  window.TOASTS = []; window.toast = function (m) { TOASTS.push(m); };
  window.ALERTS = []; window.alert = function (m) { ALERTS.push(m); }; window.confirm = function () { return true; };
  window.exigerDroit = function () { return true; };
  DATA.params.comptes_defaut = Object.assign(DATA.params.comptes_defaut || {}, { client_lots: '4111', vente_lot_produit: '7011', terrain_tva_collectee: '4431' });
  DATA.ecritures = []; DATA.versements = []; DATA.commissions = [];
  DATA.programmes = [{ id: 'g1', nom: 'Prog' }];
  DATA.lots = [
    { id: 'l1', programme_id: 'g1', numero: '1', nature: 'maison', prix: 20000000, statut: 'vendu', client_id: 'c1', date_vente: '2026-06-01', date_reservation: '2026-05-01' },
    { id: 'l2', programme_id: 'g1', numero: '2', nature: 'maison', prix: 15000000, statut: 'vendu', client_id: 'c1', date_vente: '2026-06-01' },
  ];
  DATA.clients = [{ id: 'c1', nom: 'Kouassi', prenoms: 'Ama', dossier: 'SS001', lot_id: 'l1', lot_ids: ['l1', 'l2'], montant_total: 35000000 }];
};

test('tiers de la vente : lot secondaire rattaché à son souscripteur', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const e = await comptabiliserVenteLogement(DATA.lots[1]);
      return { cli: fonClientDuLot(DATA.lots[1]).id, tiers: e.lignes[0].tiers_id, lib: e.libelle };
    });
    assert.equal(r.cli, 'c1'); assert.equal(r.tiers, 'c1'); assert.match(r.lib, /Kouassi/);
  } finally { await app.fermer(); }
});

test('fonLibererLot : vente et reclassement supprimés, lot disponible, dates et client effacés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await comptabiliserVenteLogement(DATA.lots[0]);
      const avant = fonEcrituresVenteLot('l1').length;
      await fonLibererLot('l1', 'test');
      const l = DATA.lots[0];
      return { avant: avant, apres: fonEcrituresVenteLot('l1').length, st: l.statut, cl: l.client_id, dv: l.date_vente, dr: l.date_reservation, h: l.historique_statuts.length };
    });
    assert.equal(r.avant, 1); assert.equal(r.apres, 0); assert.equal(r.st, 'disponible'); assert.equal(r.cl, null);
    assert.equal(r.dv, undefined); assert.equal(r.dr, undefined); assert.equal(r.h, 1);
  } finally { await app.fermer(); }
});

test('deleteClient : refusé si la vente est visée ; sinon vente supprimée et lots libérés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await comptabiliserVenteLogement(DATA.lots[0]); await comptabiliserVenteLogement(DATA.lots[1]);
      const e = DATA.ecritures.find(function (x) { return x.id === 'ecr_vente_logement_l1'; }); e.valide_le = '2026-07-01';
      await deleteClient('c1');
      const refus = { clients: DATA.clients.length, alerte: ALERTS.join('|'), ventes: DATA.ecritures.length };
      delete e.valide_le;
      await deleteClient('c1');
      return { refus: refus, clients: DATA.clients.length, ventes: DATA.ecritures.filter(function (x) { return /vente_logement/.test(x.id); }).length, st: DATA.lots.map(function (l) { return l.statut + ':' + l.client_id; }) };
    });
    assert.equal(r.refus.clients, 1); assert.match(r.refus.alerte, /visée/); assert.equal(r.refus.ventes, 2);
    assert.equal(r.clients, 0); assert.equal(r.ventes, 0); assert.deepEqual(r.st, ['disponible:null', 'disponible:null']);
  } finally { await app.fermer(); }
});

test('majStatutLotClient : un lot vendu dans une pièce visée ne repasse pas « réservé »', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      await comptabiliserVenteLogement(DATA.lots[0]);
      DATA.ecritures[0].valide_le = '2026-07-01';
      DATA.clients[0].montant_total = 350000000; // % payé retombe sous le seuil
      TOASTS.length = 0; await majStatutLotClient('c1');
      return { st: DATA.lots[0].statut, vente: DATA.ecritures.length, t: TOASTS.join('|') };
    });
    assert.equal(r.st, 'vendu'); assert.equal(r.vente, 1); assert.match(r.t, /resté « vendu »/);
  } finally { await app.fermer(); }
});

test('garde de souscription : lot cédé signalé, date de souscription manquante signalée', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(function () {
      DATA.lots.push({ id: 'l3', programme_id: 'g1', numero: '3', prix: 1000000, statut: 'disponible', cession_tiers: 'c9' });
      return ventesGardeSouscription({ nom: 'Zadi', prenoms: '', tel: '', lotIds: ['l3'], montant: 1000000, dateSouscription: '' });
    });
    assert.ok(r.some(function (x) { return /cédé à un tiers/.test(x); })); assert.ok(r.some(function (x) { return /Date de souscription/.test(x); }));
  } finally { await app.fermer(); }
});

test('saveClient : apport > montant, durée et date de souscription invalides refusés', async () => {
  const app = await ouvrirApp();
  try {
    await app.page.evaluate(PREP);
    const r = await app.page.evaluate(async function () {
      const set = function (id, v) { const e = document.getElementById(id); if (e.tagName === 'SELECT' && !Array.from(e.options).some(function (o) { return o.value === v; })) e.add(new Option(v, v)); e.value = v; };
      DATA.clients = []; DATA.lots.forEach(function (l) { l.client_id = null; l.statut = 'disponible'; });
      APP.editingId = null; APP._clientLotsSupplementaires = [];
      set('c-nom', 'Zadi'); set('c-tel', '0707070707'); set('c-piece-num', 'CI0099887'); set('c-commercial', 'u1');
      const essai = async function (o) {
        set('c-montant-total', o.mt); set('c-apport', o.ap); set('c-duree', o.du); set('c-date-souscription', o.ds);
        TOASTS.length = 0; const n = DATA.clients.length; await saveClient(); return { ajoute: DATA.clients.length > n, t: TOASTS.join('|') };
      };
      return { ap: await essai({ mt: 1000000, ap: 2000000, du: 12, ds: '2026-01-01' }), du: await essai({ mt: 1000000, ap: 0, du: 0, ds: '2026-01-01' }), ds: await essai({ mt: 1000000, ap: 0, du: 12, ds: '2999-01-01' }) };
    });
    assert.equal(r.ap.ajoute, false); assert.match(r.ap.t, /Apport invalide/);
    assert.equal(r.du.ajoute, false); assert.match(r.du.t, /Durée invalide/);
    assert.equal(r.ds.ajoute, false); assert.match(r.ds.t, /Date de souscription invalide/);
  } finally { await app.fermer(); }
});
